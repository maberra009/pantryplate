const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

const {
  computeExpiryStatus,
  normalizeRecipeDetail,
  matchIngredientsWithPantry,
  validatePantryPayload,
  validateMealPlanPayload,
  buildShoppingList,
} = require('../src/lib/helpers');
const app = require('../server');

describe('Pantry & Recipe Helpers', () => {
  test('computeExpiryStatus classifies dates accurately', () => {
    assert.equal(computeExpiryStatus(null, '2026-12-20'), 'none');
    assert.equal(computeExpiryStatus('2026-12-19', '2026-12-20'), 'expired');
    assert.equal(computeExpiryStatus('2026-12-23', '2026-12-20'), 'expiring_soon');
    assert.equal(computeExpiryStatus('2026-12-30', '2026-12-20'), 'fresh');
  });

  test('normalizeRecipeDetail extracts non-empty ingredients and measures', () => {
    const meal = normalizeRecipeDetail({
      idMeal: '52772',
      strMeal: 'Teriyaki Chicken',
      strCategory: 'Chicken',
      strArea: 'Japanese',
      strIngredient1: 'Soy Sauce',
      strMeasure1: '3/4 cup',
      strIngredient2: 'Garlic',
      strMeasure2: '2 cloves',
      strIngredient3: '   ',
      strMeasure3: '',
      strTags: 'Meat,Asian',
    });

    assert.equal(meal.id, '52772');
    assert.deepEqual(meal.tags, ['Meat', 'Asian']);
    assert.equal(meal.ingredients.length, 2);
    assert.deepEqual(meal.ingredients[0], { name: 'Soy Sauce', measure: '3/4 cup' });
  });

  test('matchIngredientsWithPantry matches singular/plural and substrings', () => {
    const pantry = [{ name: 'Chicken Breast' }, { name: 'Garlic' }, { name: 'Soy Sauce' }];
    const ingredients = [
      { name: 'chicken breasts', measure: '2' },
      { name: 'garlic cloves', measure: '3' },
      { name: 'sesame oil', measure: '1 tbsp' },
      { name: 'soy sauce', measure: '2 tbsp' },
    ];
    const result = matchIngredientsWithPantry(ingredients, pantry);
    assert.equal(result.matched.length, 3);
    assert.equal(result.missing.length, 1);
    assert.equal(result.matchPercent, 75);
  });

  test('validatePantryPayload validates required fields and rejects bad values', () => {
    const good = validatePantryPayload({
      name: 'Spinach',
      quantity: 2,
      unit: 'bag',
      category: 'Produce',
      expiry_date: '2026-12-28',
    });
    assert.equal(good.valid, true);

    const bad = validatePantryPayload({ name: '', quantity: -5, category: 'Invalid' });
    assert.equal(bad.valid, false);
    assert.equal(bad.errors.length >= 3, true);
  });

  test('validateMealPlanPayload validates meal slot and date', () => {
    const good = validateMealPlanPayload({
      plan_date: '2026-12-21',
      meal_slot: 'dinner',
      recipe_title: 'Pasta Bake',
      servings: 4,
    });
    assert.equal(good.valid, true);

    const bad = validateMealPlanPayload({
      plan_date: '20-12-2026',
      meal_slot: 'brunch',
      recipe_title: '',
    });
    assert.equal(bad.valid, false);
  });

  test('buildShoppingList skips cooked meals and separates pantry matches', () => {
    const plans = [
      {
        recipe_title: 'Garlic Chicken',
        is_cooked: false,
        ingredients_json: [
          { name: 'Garlic', measure: '3 cloves' },
          { name: 'Heavy Cream', measure: '1 cup' },
        ],
      },
      {
        recipe_title: 'Old Meal',
        is_cooked: true,
        ingredients_json: [{ name: 'Truffle Oil', measure: '1 tbsp' }],
      },
    ];
    const list = buildShoppingList(plans, [{ name: 'Garlic' }]);
    assert.equal(list.mealCount, 1);
    assert.equal(list.missing.length, 1);
    assert.equal(list.missing[0].name, 'Heavy Cream');
    assert.equal(list.inPantry.length, 1);
  });
});

describe('HTTP API Smoke Tests', () => {
  test('GET /api/health returns 200 JSON', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.status, 'ok');
      assert.equal(typeof body.supabaseConfigured, 'boolean');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('POST /api/pantry rejects invalid body with 400', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/pantry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '', quantity: 0 }),
      });
      assert.equal(res.status, 400);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});