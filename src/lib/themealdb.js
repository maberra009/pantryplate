const { normalizeRecipeSummary, normalizeRecipeDetail } = require('./helpers');

const BASE_URL = (process.env.THEMEALDB_BASE_URL || 'https://www.themealdb.com/api/json/v1/1').replace(
  /\/$/,
  ''
);

async function fetchJson(endpoint) {
  const url = `${BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const err = new Error(`TheMealDB responded with HTTP ${response.status}`);
    err.status = 502;
    throw err;
  }
  return response.json();
}

async function filterByIngredient(ingredient) {
  const formatted = encodeURIComponent(ingredient.trim().replace(/\s+/g, '_'));
  const data = await fetchJson(`/filter.php?i=${formatted}`);
  return (data.meals || []).map(normalizeRecipeSummary).filter(Boolean);
}

async function filterByCategory(category) {
  const formatted = encodeURIComponent(category.trim());
  const data = await fetchJson(`/filter.php?c=${formatted}`);
  return (data.meals || []).map(normalizeRecipeSummary).filter(Boolean);
}

async function searchByName(name) {
  const formatted = encodeURIComponent(name.trim());
  const data = await fetchJson(`/search.php?s=${formatted}`);
  return (data.meals || []).map(normalizeRecipeDetail).filter(Boolean);
}

async function lookupById(id) {
  const formatted = encodeURIComponent(String(id).trim());
  const data = await fetchJson(`/lookup.php?i=${formatted}`);
  const meal = data.meals?.[0];
  return meal ? normalizeRecipeDetail(meal) : null;
}

async function getRandomMeal() {
  const data = await fetchJson('/random.php');
  const meal = data.meals?.[0];
  return meal ? normalizeRecipeDetail(meal) : null;
}

async function getFeaturedMeals(count = 6) {
  const calls = Array.from({ length: count + 2 }, () => getRandomMeal());
  const results = await Promise.allSettled(calls);
  const unique = new Map();
  for (const res of results) {
    if (res.status === 'fulfilled' && res.value && !unique.has(res.value.id)) {
      unique.set(res.value.id, res.value);
      if (unique.size >= count) break;
    }
  }
  return [...unique.values()];
}

async function getCategories() {
  const data = await fetchJson('/categories.php');
  return (data.categories || []).map((c) => ({
    id: c.idCategory,
    name: c.strCategory,
    thumbnail: c.strCategoryThumb || '',
    description: c.strCategoryDescription || '',
  }));
}

module.exports = {
  filterByIngredient,
  filterByCategory,
  searchByName,
  lookupById,
  getRandomMeal,
  getFeaturedMeals,
  getCategories,
};