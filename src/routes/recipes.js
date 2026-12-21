const express = require('express');
const { getSupabaseClient } = require('../lib/supabase');
const { matchIngredientsWithPantry } = require('../lib/helpers');
const mealDb = require('../lib/themealdb');

const router = express.Router();

// GET /api/recipes/featured
router.get('/featured', async (req, res, next) => {
  try {
    const rawCount = Number(req.query.count) || 6;
    const count = Math.min(Math.max(Math.round(rawCount), 1), 10);
    const recipes = await mealDb.getFeaturedMeals(count);
    res.json({ recipes });
  } catch (err) {
    next(err);
  }
});

// GET /api/recipes/categories
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await mealDb.getCategories();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

// GET /api/recipes/search?ingredient=... | ?name=... | ?category=...
router.get('/search', async (req, res, next) => {
  try {
    const ingredient = typeof req.query.ingredient === 'string' ? req.query.ingredient.trim() : '';
    const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    let recipes = [];
    let queryType = '';
    let queryValue = '';

    if (ingredient) {
      queryType = 'ingredient';
      queryValue = ingredient;
      recipes = await mealDb.filterByIngredient(ingredient);
    } else if (name) {
      queryType = 'name';
      queryValue = name;
      recipes = await mealDb.searchByName(name);
    } else if (category) {
      queryType = 'category';
      queryValue = category;
      recipes = await mealDb.filterByCategory(category);
    } else {
      return res.status(400).json({
        error: 'Provide at least one query parameter: ingredient, name, or category.',
      });
    }

    res.json({ queryType, queryValue, total: recipes.length, recipes: recipes.slice(0, 24) });
  } catch (err) {
    next(err);
  }
});

// GET /api/recipes/:id (enriched with live pantry match if Supabase is configured)
router.get('/:id', async (req, res, next) => {
  try {
    const id = req.params.id.trim();
    if (!/^\d{3,10}$/.test(id)) {
      return res.status(400).json({ error: 'Recipe ID must be numeric (e.g., 52772).' });
    }

    const recipe = await mealDb.lookupById(id);
    if (!recipe) {
      return res.status(404).json({ error: 'Recipe not found in TheMealDB.' });
    }

    let pantryMatch = null;
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: pantryItems, error } = await supabase
        .from('pantry_items')
        .select('id, name');
      if (!error && pantryItems) {
        pantryMatch = matchIngredientsWithPantry(recipe.ingredients, pantryItems);
      }
    }

    res.json({ recipe, pantryMatch });
  } catch (err) {
    next(err);
  }
});

module.exports = router;