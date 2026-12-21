const express = require('express');
const { requireSupabase } = require('../lib/supabase');
const {
  VALID_CATEGORIES,
  isValidUuid,
  getTodayISO,
  getWeekBounds,
  computeExpiryStatus,
  validatePantryPayload,
} = require('../lib/helpers');

const router = express.Router();

function enrichPantryRow(row) {
  return {
    ...row,
    expiry_status: computeExpiryStatus(row.expiry_date),
  };
}

// GET /api/pantry
router.get('/', async (req, res, next) => {
  try {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const expiringOnly = req.query.expiring === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'expiry';

    let query = supabase.from('pantry_items').select('*');
    if (category && VALID_CATEGORIES.includes(category)) {
      query = query.eq('category', category);
    }

    const { data, error } = await query;
    if (error) throw error;

    let items = (data || []).map(enrichPantryRow);

    if (search) {
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(search) ||
          (item.notes || '').toLowerCase().includes(search) ||
          item.category.toLowerCase().includes(search)
      );
    }

    if (expiringOnly) {
      items = items.filter(
        (item) => item.expiry_status === 'expiring_soon' || item.expiry_status === 'expired'
      );
    }

    if (sort === 'name') {
      items.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'category') {
      items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    } else if (sort === 'created_at') {
      items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else {
      items.sort((a, b) => {
        if (!a.expiry_date && !b.expiry_date) return a.name.localeCompare(b.name);
        if (!a.expiry_date) return 1;
        if (!b.expiry_date) return -1;
        return a.expiry_date.localeCompare(b.expiry_date);
      });
    }

    res.json({ items, total: items.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/pantry/:id
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = requireSupabase(res);
    if (!supabase) return;
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid pantry item ID format.' });
    }

    const { data, error } = await supabase
      .from('pantry_items')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error && error.code === 'PGRST116') {
      return res.status(404).json({ error: 'Pantry item not found.' });
    }
    if (error) throw error;

    res.json({ item: enrichPantryRow(data) });
  } catch (err) {
    next(err);
  }
});

// POST /api/pantry
router.post('/', async (req, res, next) => {
  try {
    const { valid, errors, data: payload } = validatePantryPayload(req.body, false);
    if (!valid) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .insert([payload])
      .select('*')
      .single();

    if (error) throw error;
    res.status(201).json({ item: enrichPantryRow(data) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/pantry/:id
router.patch('/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid pantry item ID format.' });
    }

    const { valid, errors, data: updates } = validatePantryPayload(req.body, true);
    if (!valid) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();

    if (error && error.code === 'PGRST116') {
      return res.status(404).json({ error: 'Pantry item not found.' });
    }
    if (error) throw error;

    res.json({ item: enrichPantryRow(data) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/pantry/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid pantry item ID format.' });
    }

    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .delete()
      .eq('id', req.params.id)
      .select('id');

    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Pantry item not found.' });
    }

    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard
async function getDashboardHandler(req, res, next) {
  try {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const today = getTodayISO();
    const { start, end } = getWeekBounds(today);

    const [pantryRes, mealRes] = await Promise.all([
      supabase.from('pantry_items').select('id, name, category, expiry_date'),
      supabase
        .from('meal_plans')
        .select('id, plan_date, meal_slot, is_cooked')
        .gte('plan_date', start)
        .lte('plan_date', end),
    ]);

    if (pantryRes.error) throw pantryRes.error;
    if (mealRes.error) throw mealRes.error;

    const pantryItems = pantryRes.data || [];
    const weekMeals = mealRes.data || [];

    const categoryBreakdown = {};
    let expiringSoonCount = 0;
    let expiredCount = 0;

    for (const item of pantryItems) {
      categoryBreakdown[item.category] = (categoryBreakdown[item.category] || 0) + 1;
      const status = computeExpiryStatus(item.expiry_date, today);
      if (status === 'expiring_soon') expiringSoonCount += 1;
      if (status === 'expired') expiredCount += 1;
    }

    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weeklyCounts = [0, 0, 0, 0, 0, 0, 0];
    const [sy, sm, sd] = start.split('-').map(Number);

    for (const meal of weekMeals) {
      if (!meal.plan_date) continue;
      const [my, mm, md] = meal.plan_date.split('-').map(Number);
      const diff = Math.round((Date.UTC(my, mm - 1, md) - Date.UTC(sy, sm - 1, sd)) / 86400000);
      if (diff >= 0 && diff < 7) {
        weeklyCounts[diff] += 1;
      }
    }

    res.json({
      weekStart: start,
      weekEnd: end,
      pantryCount: pantryItems.length,
      expiringSoonCount,
      expiredCount,
      plannedMealsThisWeek: weekMeals.length,
      cookedMealsThisWeek: weekMeals.filter((m) => m.is_cooked).length,
      categoryBreakdown,
      weeklyPlan: {
        labels: dayLabels,
        counts: weeklyCounts,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { router, getDashboardHandler };