const VALID_CATEGORIES = [
  'Produce',
  'Protein',
  'Dairy',
  'Grains',
  'Pantry Staples',
  'Spices & Oils',
  'Frozen',
  'Beverages',
  'Other',
];

const VALID_UNITS = [
  'pcs',
  'lbs',
  'oz',
  'g',
  'kg',
  'cups',
  'tbsp',
  'tsp',
  'bottles',
  'cans',
  'bag',
  'box',
];

const VALID_MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function isValidDateStr(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function toISODateUTC(dateObj) {
  return dateObj.toISOString().slice(0, 10);
}

function getTodayISO() {
  return toISODateUTC(new Date());
}

function getWeekBounds(refDateStr) {
  const baseStr = isValidDateStr(refDateStr) ? refDateStr : getTodayISO();
  const [y, m, d] = baseStr.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  const day = base.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(base);
  start.setUTCDate(base.getUTCDate() + diffToMonday);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return { start: toISODateUTC(start), end: toISODateUTC(end) };
}

function computeExpiryStatus(expiryDate, refDateStr = getTodayISO()) {
  if (!expiryDate || !isValidDateStr(expiryDate)) return 'none';
  const [ey, em, ed] = expiryDate.split('-').map(Number);
  const [ry, rm, rd] = refDateStr.split('-').map(Number);
  const diffMs = Date.UTC(ey, em - 1, ed) - Date.UTC(ry, rm - 1, rd);
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'expired';
  if (diffDays <= 5) return 'expiring_soon';
  return 'fresh';
}

function normalizeIngredientToken(str) {
  if (typeof str !== 'string') return '';
  let cleaned = str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Simple trailing plural normalization per word for forgiving matching
  return cleaned
    .split(' ')
    .map((word) => {
      if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
      if (word.length > 4 && word.endsWith('oes')) return word.slice(0, -2);
      if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
      return word;
    })
    .join(' ');
}

function normalizeRecipeSummary(meal) {
  if (!meal || !meal.idMeal) return null;
  return {
    id: String(meal.idMeal),
    title: meal.strMeal || 'Untitled Recipe',
    thumbnail: meal.strMealThumb || '',
    category: meal.strCategory || '',
    area: meal.strArea || '',
  };
}

function normalizeRecipeDetail(meal) {
  if (!meal || !meal.idMeal) return null;
  const ingredients = [];
  for (let i = 1; i <= 20; i += 1) {
    const name = (meal[`strIngredient${i}`] || '').trim();
    const measure = (meal[`strMeasure${i}`] || '').trim();
    if (name) {
      ingredients.push({ name, measure });
    }
  }
  const tags = typeof meal.strTags === 'string' && meal.strTags.trim()
    ? meal.strTags.split(',').map((t) => t.trim()).filter(Boolean)
    : [];

  return {
    id: String(meal.idMeal),
    title: meal.strMeal || 'Untitled Recipe',
    category: meal.strCategory || 'General',
    area: meal.strArea || 'International',
    thumbnail: meal.strMealThumb || '',
    instructions: meal.strInstructions || '',
    youtubeUrl: meal.strYoutube || '',
    sourceUrl: meal.strSource || '',
    tags,
    ingredients,
  };
}

function isIngredientInPantry(ingredientName, pantryItems) {
  const ingNorm = normalizeIngredientToken(ingredientName);
  if (ingNorm.length < 2) return false;

  return pantryItems.some((item) => {
    const itemNorm = normalizeIngredientToken(item.name || '');
    if (itemNorm.length < 3) return false;
    return ingNorm === itemNorm || ingNorm.includes(itemNorm) || itemNorm.includes(ingNorm);
  });
}

function matchIngredientsWithPantry(ingredients, pantryItems) {
  const matched = [];
  const missing = [];
  const list = Array.isArray(ingredients) ? ingredients : [];
  const pantry = Array.isArray(pantryItems) ? pantryItems : [];

  for (const ing of list) {
    const name = typeof ing === 'string' ? ing : ing?.name || '';
    const measure = typeof ing === 'string' ? '' : ing?.measure || '';
    if (!name.trim()) continue;
    const entry = { name: name.trim(), measure: measure.trim() };
    if (isIngredientInPantry(entry.name, pantry)) {
      matched.push(entry);
    } else {
      missing.push(entry);
    }
  }

  const total = matched.length + missing.length;
  const matchPercent = total > 0 ? Math.round((matched.length / total) * 100) : 0;
  return { matched, missing, matchPercent };
}

function validatePantryPayload(rawBody, isPartial = false) {
  const body = rawBody && typeof rawBody === 'object' ? rawBody : {};
  const errors = [];
  const data = {};

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 100) {
      errors.push('Item name is required and must be 1–100 characters.');
    } else {
      data.name = name;
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'quantity')) {
    const qty = Number(body.quantity);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 10000) {
      errors.push('Quantity must be a positive number (up to 10,000).');
    } else {
      data.quantity = Math.round(qty * 100) / 100;
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'unit')) {
    const unit = typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim().toLowerCase() : 'pcs';
    if (unit.length > 20) {
      errors.push('Unit must be 20 characters or fewer.');
    } else {
      data.unit = unit;
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'category')) {
    const category = typeof body.category === 'string' ? body.category.trim() : 'Pantry Staples';
    if (!VALID_CATEGORIES.includes(category)) {
      errors.push(`Category must be one of: ${VALID_CATEGORIES.join(', ')}.`);
    } else {
      data.category = category;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'expiry_date')) {
    if (body.expiry_date === null || body.expiry_date === '') {
      data.expiry_date = null;
    } else if (!isValidDateStr(body.expiry_date)) {
      errors.push('Expiry date must use YYYY-MM-DD format.');
    } else {
      data.expiry_date = body.expiry_date;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'notes')) {
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    if (notes.length > 300) {
      errors.push('Notes must be 300 characters or fewer.');
    } else {
      data.notes = notes;
    }
  }

  if (isPartial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push('At least one valid field must be provided for update.');
  }

  return { valid: errors.length === 0, errors, data };
}

function validateMealPlanPayload(rawBody, isPartial = false) {
  const body = rawBody && typeof rawBody === 'object' ? rawBody : {};
  const errors = [];
  const data = {};

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'plan_date')) {
    if (!isValidDateStr(body.plan_date)) {
      errors.push('plan_date is required in YYYY-MM-DD format.');
    } else {
      data.plan_date = body.plan_date;
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'meal_slot')) {
    const slot = typeof body.meal_slot === 'string' ? body.meal_slot.trim().toLowerCase() : '';
    if (!VALID_MEAL_SLOTS.includes(slot)) {
      errors.push(`meal_slot must be one of: ${VALID_MEAL_SLOTS.join(', ')}.`);
    } else {
      data.meal_slot = slot;
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'recipe_title')) {
    const title = typeof body.recipe_title === 'string' ? body.recipe_title.trim() : '';
    if (!title || title.length > 140) {
      errors.push('recipe_title is required and must be 1–140 characters.');
    } else {
      data.recipe_title = title;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'recipe_id')) {
    data.recipe_id = body.recipe_id ? String(body.recipe_id).trim().slice(0, 40) : null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'recipe_thumb')) {
    const thumb = typeof body.recipe_thumb === 'string' ? body.recipe_thumb.trim() : '';
    if (thumb && !/^https?:\/\//i.test(thumb)) {
      errors.push('recipe_thumb must be a valid HTTP/HTTPS URL.');
    } else {
      data.recipe_thumb = thumb;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'servings')) {
    const servings = Number(body.servings);
    if (!Number.isInteger(servings) || servings < 1 || servings > 20) {
      errors.push('servings must be an integer between 1 and 20.');
    } else {
      data.servings = servings;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'ingredients_json')) {
    if (Array.isArray(body.ingredients_json)) {
      data.ingredients_json = body.ingredients_json
        .filter((i) => i && typeof i.name === 'string' && i.name.trim())
        .slice(0, 40)
        .map((i) => ({
          name: i.name.trim().slice(0, 100),
          measure: typeof i.measure === 'string' ? i.measure.trim().slice(0, 60) : '',
        }));
    } else {
      errors.push('ingredients_json must be an array of { name, measure } objects.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'notes')) {
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    if (notes.length > 300) {
      errors.push('notes must be 300 characters or fewer.');
    } else {
      data.notes = notes;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'is_cooked')) {
    data.is_cooked = Boolean(body.is_cooked);
  }

  if (isPartial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push('At least one valid field must be provided for update.');
  }

  return { valid: errors.length === 0, errors, data };
}

function buildShoppingList(mealPlans, pantryItems) {
  const meals = (Array.isArray(mealPlans) ? mealPlans : []).filter((m) => !m.is_cooked);
  const pantry = Array.isArray(pantryItems) ? pantryItems : [];
  const grouped = new Map();

  for (const meal of meals) {
    const ingredients = Array.isArray(meal.ingredients_json) ? meal.ingredients_json : [];
    for (const ing of ingredients) {
      const name = typeof ing?.name === 'string' ? ing.name.trim() : '';
      if (!name) continue;
      const key = normalizeIngredientToken(name);
      if (!key) continue;

      if (!grouped.has(key)) {
        grouped.set(key, {
          name,
          measures: [],
          usedIn: new Set(),
          inPantry: isIngredientInPantry(name, pantry),
        });
      }
      const entry = grouped.get(key);
      if (ing.measure && String(ing.measure).trim()) {
        entry.measures.push(String(ing.measure).trim());
      }
      if (meal.recipe_title) {
        entry.usedIn.add(meal.recipe_title);
      }
    }
  }

  const missing = [];
  const inPantry = [];

  for (const entry of grouped.values()) {
    const record = {
      name: entry.name,
      measures: [...new Set(entry.measures)],
      usedIn: [...entry.usedIn],
    };
    if (entry.inPantry) {
      inPantry.push(record);
    } else {
      missing.push(record);
    }
  }

  missing.sort((a, b) => a.name.localeCompare(b.name));
  inPantry.sort((a, b) => a.name.localeCompare(b.name));

  return {
    mealCount: meals.length,
    missing,
    inPantry,
  };
}

module.exports = {
  VALID_CATEGORIES,
  VALID_UNITS,
  VALID_MEAL_SLOTS,
  isValidUuid,
  isValidDateStr,
  getTodayISO,
  getWeekBounds,
  computeExpiryStatus,
  normalizeIngredientToken,
  normalizeRecipeSummary,
  normalizeRecipeDetail,
  isIngredientInPantry,
  matchIngredientsWithPantry,
  validatePantryPayload,
  validateMealPlanPayload,
  buildShoppingList,
};