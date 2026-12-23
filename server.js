require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const MEALDB = process.env.THEMEALDB_BASE_URL || 'https://www.themealdb.com/api/json/v1/1';
const CATEGORIES = [
  'Produce', 'Protein', 'Dairy', 'Grains',
  'Pantry Staples', 'Spices & Oils', 'Frozen', 'Beverages', 'Other'
];
const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

function needDb(res) {
  if (!supabase) {
    res.status(503).json({ error: 'Database keys are missing in .env or Vercel.' });
    return false;
  }
  return true;
}

function getExpiryStatus(expiryDate) {
  if (!expiryDate) return 'none';
  const today = new Date().toISOString().slice(0, 10);
  const days = Math.round((new Date(expiryDate) - new Date(today)) / 86400000);
  if (days < 0) return 'expired';
  if (days <= 5) return 'expiring_soon';
  return 'fresh';
}

function getMonday() {
  const now = new Date();
  const offset = now.getUTCDay() === 0 ? -6 : 1 - now.getUTCDay();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset))
    .toISOString()
    .slice(0, 10);
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function isDate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

// basic name overlap check (does not convert units or subtract quantities)
function inPantry(name, pantryItems) {
  const target = (name || '').toLowerCase().trim();
  if (!target) return false;
  return pantryItems.some((item) => {
    const owned = (item.name || '').toLowerCase().trim();
    return owned && (owned === target || target.includes(owned) || owned.includes(target));
  });
}

// mealdb stores ingredients in fields 1..20 instead of an array
function cleanMeal(meal) {
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const name = meal[`strIngredient${i}`];
    if (name && name.trim()) {
      ingredients.push({ name: name.trim(), measure: (meal[`strMeasure${i}`] || '').trim() });
    }
  }
  return {
    id: meal.idMeal,
    title: meal.strMeal,
    thumbnail: meal.strMealThumb || '',
    instructions: meal.strInstructions || '',
    ingredients
  };
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', supabaseConfigured: Boolean(supabase) });
});

app.get('/api/dashboard', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const start = getMonday();
    const end = addDays(start, 6);

    const { data: items, error: pErr } = await supabase.from('pantry_items').select('*');
    if (pErr) return res.status(500).json({ error: pErr.message });

    const { data: plans, error: mErr } = await supabase
      .from('meal_plans')
      .select('id')
      .gte('plan_date', start)
      .lte('plan_date', end);
    if (mErr) return res.status(500).json({ error: mErr.message });

    let expiringSoonCount = 0;
    const categoryBreakdown = {};
    for (const item of items) {
      const status = getExpiryStatus(item.expiry_date);
      if (status === 'expired' || status === 'expiring_soon') expiringSoonCount++;
      categoryBreakdown[item.category] = (categoryBreakdown[item.category] || 0) + 1;
    }

    res.json({
      pantryCount: items.length,
      expiringSoonCount,
      plannedMealsThisWeek: plans.length,
      categoryBreakdown
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load dashboard.' });
  }
});

app.get('/api/pantry', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const { data, error } = await supabase.from('pantry_items').select('*');
    if (error) return res.status(500).json({ error: error.message });

    let items = data.map((item) => ({ ...item, expiry_status: getExpiryStatus(item.expiry_date) }));

    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      items = items.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(q));
    }

    // soonest expiry first; blank dates at the bottom
    items.sort((a, b) => (a.expiry_date || '9999-99-99').localeCompare(b.expiry_date || '9999-99-99'));
    res.json({ items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load pantry.' });
  }
});

app.post('/api/pantry', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const body = req.body || {};
    const name = (body.name || '').trim();
    const quantity = Number(body.quantity);
    const category = body.category || 'Pantry Staples';
    const expiry_date = body.expiry_date || null;

    if (!name) return res.status(400).json({ error: 'Name is required.' });
    if (Number.isNaN(quantity) || quantity <= 0) return res.status(400).json({ error: 'Quantity must be above 0.' });
    if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Invalid category.' });
    if (expiry_date && !isDate(expiry_date)) return res.status(400).json({ error: 'Use YYYY-MM-DD for expiry date.' });

    const { data, error } = await supabase
      .from('pantry_items')
      .insert([{ name, quantity, unit: (body.unit || 'pcs').trim(), category, expiry_date, notes: '' }])
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    res.status(201).json({ item: { ...data, expiry_status: getExpiryStatus(data.expiry_date) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save item.' });
  }
});

app.patch('/api/pantry/:id', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const body = req.body || {};
    const updates = {};

    if (body.name !== undefined) {
      if (!String(body.name).trim()) return res.status(400).json({ error: 'Name cannot be empty.' });
      updates.name = String(body.name).trim();
    }
    if (body.quantity !== undefined) {
      const qty = Number(body.quantity);
      if (Number.isNaN(qty) || qty <= 0) return res.status(400).json({ error: 'Quantity must be above 0.' });
      updates.quantity = qty;
    }
    if (body.unit !== undefined) updates.unit = String(body.unit).trim() || 'pcs';
    if (body.category !== undefined) {
      if (!CATEGORIES.includes(body.category)) return res.status(400).json({ error: 'Invalid category.' });
      updates.category = body.category;
    }
    if (body.expiry_date !== undefined) {
      const dateVal = body.expiry_date || null;
      if (dateVal && !isDate(dateVal)) return res.status(400).json({ error: 'Use YYYY-MM-DD for expiry date.' });
      updates.expiry_date = dateVal;
    }

    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Nothing to update.' });

    const { data, error } = await supabase
      .from('pantry_items')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) {
      if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID.' });
      if (error.code === 'PGRST116') return res.status(404).json({ error: 'Item not found.' });
      return res.status(500).json({ error: error.message });
    }
    res.json({ item: { ...data, expiry_status: getExpiryStatus(data.expiry_date) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update item.' });
  }
});

app.delete('/api/pantry/:id', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const { data, error } = await supabase.from('pantry_items').delete().eq('id', req.params.id).select();
    if (error) {
      if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID.' });
      return res.status(500).json({ error: error.message });
    }
    if (!data || data.length === 0) return res.status(404).json({ error: 'Item not found.' });
    res.json({ deleted: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not delete item.' });
  }
});

app.get('/api/meal-plans', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const start = isDate(req.query.start) ? req.query.start : getMonday();
    const end = isDate(req.query.end) ? req.query.end : addDays(start, 6);

    const { data, error } = await supabase
      .from('meal_plans')
      .select('*')
      .gte('plan_date', start)
      .lte('plan_date', end)
      .order('plan_date', { ascending: true });
    if (error) return res.status(500).json({ error: error.message });

    data.sort((a, b) => a.plan_date.localeCompare(b.plan_date) || SLOTS.indexOf(a.meal_slot) - SLOTS.indexOf(b.meal_slot));
    res.json({ start, end, plans: data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load meal plans.' });
  }
});

app.post('/api/meal-plans', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const body = req.body || {};
    const recipe_title = (body.recipe_title || '').trim();
    if (!isDate(body.plan_date)) return res.status(400).json({ error: 'Valid plan_date required.' });
    if (!SLOTS.includes(body.meal_slot)) return res.status(400).json({ error: 'Invalid meal slot.' });
    if (!recipe_title) return res.status(400).json({ error: 'Meal name is required.' });

    const { data, error } = await supabase
      .from('meal_plans')
      .insert([{
        plan_date: body.plan_date,
        meal_slot: body.meal_slot,
        recipe_id: body.recipe_id || null,
        recipe_title,
        recipe_thumb: body.recipe_thumb || null,
        servings: 2,
        ingredients_json: Array.isArray(body.ingredients_json) ? body.ingredients_json : [],
        notes: '',
        is_cooked: false
      }])
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    res.status(201).json({ plan: data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save meal.' });
  }
});

app.patch('/api/meal-plans/:id', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const body = req.body || {};
    if (body.is_cooked === undefined) return res.status(400).json({ error: 'Missing is_cooked field.' });

    const { data, error } = await supabase
      .from('meal_plans')
      .update({ is_cooked: Boolean(body.is_cooked) })
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) {
      if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID.' });
      if (error.code === 'PGRST116') return res.status(404).json({ error: 'Meal not found.' });
      return res.status(500).json({ error: error.message });
    }
    res.json({ plan: data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update meal.' });
  }
});

app.delete('/api/meal-plans/:id', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const { data, error } = await supabase.from('meal_plans').delete().eq('id', req.params.id).select();
    if (error) {
      if (error.code === '22P02') return res.status(400).json({ error: 'Invalid ID.' });
      return res.status(500).json({ error: error.message });
    }
    if (!data || data.length === 0) return res.status(404).json({ error: 'Meal not found.' });
    res.json({ deleted: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not delete meal.' });
  }
});

app.get('/api/shopping-list', async (req, res) => {
  if (!needDb(res)) return;
  try {
    const start = isDate(req.query.start) ? req.query.start : getMonday();
    const end = isDate(req.query.end) ? req.query.end : addDays(start, 6);

    const { data: plans, error: mErr } = await supabase
      .from('meal_plans')
      .select('recipe_title, ingredients_json')
      .gte('plan_date', start)
      .lte('plan_date', end)
      .eq('is_cooked', false);
    if (mErr) return res.status(500).json({ error: mErr.message });

    const { data: pantryItems, error: pErr } = await supabase.from('pantry_items').select('name');
    if (pErr) return res.status(500).json({ error: pErr.message });

    const grouped = {};
    for (const meal of plans) {
      for (const ing of meal.ingredients_json || []) {
        const raw = (ing.name || '').trim();
        if (!raw) continue;
        const key = raw.toLowerCase();
        if (!grouped[key]) grouped[key] = { name: raw, measures: [] };
        if (ing.measure && !grouped[key].measures.includes(ing.measure)) {
          grouped[key].measures.push(ing.measure);
        }
      }
    }

    const missing = [];
    let haveCount = 0;
    for (const entry of Object.values(grouped)) {
      if (inPantry(entry.name, pantryItems)) haveCount++;
      else missing.push(entry);
    }

    res.json({ missing, haveCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not build shopping list.' });
  }
});

app.get('/api/recipes/featured', async (req, res) => {
  try {
    const recipes = [];
    const seen = new Set();
    let tries = 0;

    while (recipes.length < 4 && tries < 6) {
      tries++;
      const r = await fetch(`${MEALDB}/random.php`);
      if (!r.ok) return res.status(502).json({ error: 'TheMealDB request failed.' });
      const data = await r.json();
      const meal = data.meals && data.meals[0];
      if (meal && !seen.has(meal.idMeal)) {
        seen.add(meal.idMeal);
        recipes.push(cleanMeal(meal));
      }
    }
    res.json({ recipes });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Could not load recipes.' });
  }
});

app.get('/api/recipes/search', async (req, res) => {
  try {
    let url = '';
    if (req.query.ingredient) url = `${MEALDB}/filter.php?i=${encodeURIComponent(req.query.ingredient.trim())}`;
    else if (req.query.name) url = `${MEALDB}/search.php?s=${encodeURIComponent(req.query.name.trim())}`;
    else return res.status(400).json({ error: 'Provide ingredient or name.' });

    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: 'TheMealDB request failed.' });
    const data = await r.json();
    res.json({ recipes: (data.meals || []).slice(0, 12).map(cleanMeal) });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Could not search recipes.' });
  }
});

app.get('/api/recipes/:id', async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid recipe ID.' });
  try {
    const r = await fetch(`${MEALDB}/lookup.php?i=${req.params.id}`);
    if (!r.ok) return res.status(502).json({ error: 'TheMealDB request failed.' });
    const data = await r.json();
    if (!data.meals || !data.meals.length) return res.status(404).json({ error: 'Recipe not found.' });

    const recipe = cleanMeal(data.meals[0]);
    let pantryMatch = null;

    if (supabase) {
      const { data: pantryItems, error } = await supabase.from('pantry_items').select('name');
      if (!error) {
        const matched = [];
        const missing = [];
        for (const ing of recipe.ingredients) {
          if (inPantry(ing.name, pantryItems)) matched.push(ing);
          else missing.push(ing);
        }
        const total = recipe.ingredients.length;
        pantryMatch = {
          matched,
          missing,
          matchPercent: total > 0 ? Math.round((matched.length / total) * 100) : 0
        };
      }
    }

    res.json({ recipe, pantryMatch });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Could not load recipe.' });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`PantryPlate running on http://localhost:${PORT}`));
}

module.exports = app;