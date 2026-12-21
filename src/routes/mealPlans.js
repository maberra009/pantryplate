const express = require('express');
const { requireSupabase } = require('../lib/supabase');
const {
  isValidUuid,
  isValidDateStr,
  getWeekBounds,
  validateMealPlanPayload,
  buildShoppingList,
} = require('../lib/helpers');

const router = express.Router();

// GET /api/meal-plans?start=YYYY-MM-DD&end=YYYY-MM-DD
router.get('/', async (req, res, next) => {
  try {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const defaults = getWeekBounds();
    const start = isValidDateStr(req.query.start) ? req.query.start : defaults.start;
    const end = isValidDateStr(req.query.end) ? req.query.end : defaults.end;

    const { data, error } = await supabase
      .from('meal_plans')
      .select('*')
      .gte('plan_date', start)
      .lte('plan_date', end)
      .order('plan_date', { ascending: true });

    if (error) throw error;

    const slotOrder = { breakfast: 1, lunch: 2, dinner: 3, snack: 4 };
    const plans = (data || []).sort(
      (a, b) =>
        a.plan_date.localeCompare(b.plan_date) ||
        (slotOrder[a.meal_slot] || 9) - (slotOrder[b.meal_slot] || 9)
    );

    res.json({ start, end, plans });
  } catch (err) {
    next(err);
  }
});

// POST /api/meal-plans
router.post('/', async (req, res, next) => {
  try {
    const { valid, errors, data: payload } = validateMealPlanPayload(req.body, false);
    if (!valid) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('meal_plans')
      .insert([payload])
      .select('*')
      .single();

    if (error) throw error;
    res.status(201).json({ plan: data });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/meal-plans/:id
router.patch('/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid meal plan ID format.' });
    }

    const { valid, errors, data: updates } = validateMealPlanPayload(req.body, true);
    if (!valid) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('meal_plans')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();

    if (error && error.code === 'PGRST116') {
      return res.status(404).json({ error: 'Meal plan entry not found.' });
    }
    if (error) throw error;

    res.json({ plan: data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/meal-plans/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid meal plan ID format.' });
    }

    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('meal_plans')
      .delete()
      .eq('id', req.params.id)
      .select('id');

    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Meal plan entry not found.' });
    }

    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// GET /api/shopping-list?start=YYYY-MM-DD&end=YYYY-MM-DD
async function getShoppingListHandler(req, res, next) {
  try {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const defaults = getWeekBounds();
    const start = isValidDateStr(req.query.start) ? req.query.start : defaults.start;
    const end = isValidDateStr(req.query.end) ? req.query.end : defaults.end;

    const [mealRes, pantryRes] = await Promise.all([
      supabase
        .from('meal_plans')
        .select('id, recipe_title, ingredients_json, is_cooked')
        .gte('plan_date', start)
        .lte('plan_date', end),
      supabase.from('pantry_items').select('id, name'),
    ]);

    if (mealRes.error) throw mealRes.error;
    if (pantryRes.error) throw pantryRes.error;

    const list = buildShoppingList(mealRes.data || [], pantryRes.data || []);
    res.json({ start, end, ...list });
  } catch (err) {
    next(err);
  }
}

module.exports = { router, getShoppingListHandler };