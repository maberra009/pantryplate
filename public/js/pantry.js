document.addEventListener('DOMContentLoaded', () => {
  const {
    get,
    post,
    patch,
    del,
    escapeHtml,
    showToast,
    formatShortDate,
    openModal,
    closeModal,
    wireModalClose,
    renderRecipeDetailHtml,
  } = window.PantryAPI;

  let pantryItems = [];
  let editingId = null;
  let pantryChart = null;

  wireModalClose('recipe-modal');

  const form = document.getElementById('pantry-form');
  const formTitle = document.getElementById('pantry-form-title');
  const submitBtn = document.getElementById('pantry-submit-btn');
  const cancelEditBtn = document.getElementById('pantry-cancel-btn');

  const searchInput = document.getElementById('filter-search');
  const categoryFilter = document.getElementById('filter-category');
  const sortSelect = document.getElementById('filter-sort');
  const expiringToggle = document.getElementById('filter-expiring');

  const recipeSearchForm = document.getElementById('recipe-search-form');
  const recipeMode = document.getElementById('recipe-search-mode');
  const recipeQuery = document.getElementById('recipe-search-query');
  const recipeCategorySelect = document.getElementById('recipe-search-category');

  const CHART_COLORS = [
    '#2d5a43',
    '#d4653e',
    '#528a6c',
    '#c9822b',
    '#6c8c9e',
    '#8b6d5c',
    '#9db8a4',
    '#b43c3c',
    '#7b847e',
  ];

  function statusBadge(status) {
    if (status === 'expired') return '<span class="badge badge-expired">Expired</span>';
    if (status === 'expiring_soon') return '<span class="badge badge-expiring">Expiring Soon</span>';
    if (status === 'fresh') return '<span class="badge badge-fresh">Fresh</span>';
    return '<span class="badge badge-none">No Expiry</span>';
  }

  async function loadPantry() {
    const listEl = document.getElementById('pantry-list');
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (categoryFilter.value) params.set('category', categoryFilter.value);
    if (expiringToggle.checked) params.set('expiring', 'true');
    params.set('sort', sortSelect.value);

    try {
      const data = await get(`/api/pantry?${params.toString()}`);
      pantryItems = data.items || [];
      renderPantryList(pantryItems);
      renderQuickChips(pantryItems);
      renderPantryChart(pantryItems);
    } catch (err) {
      listEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderPantryList(items) {
    const listEl = document.getElementById('pantry-list');
    document.getElementById('pantry-count-label').textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;

    if (items.length === 0) {
      listEl.innerHTML = '<div class="empty-state">No pantry items match your filter. Add an ingredient on the left!</div>';
      return;
    }

    listEl.innerHTML = items
      .map(
        (item) => `
        <article class="pantry-item">
          <div>
            <div class="pantry-item-title">
              <span>${escapeHtml(item.name)}</span>
              <span class="badge badge-none">${escapeHtml(item.category)}</span>
              ${statusBadge(item.expiry_status)}
            </div>
            <div class="pantry-meta">
              Expiry: ${escapeHtml(formatShortDate(item.expiry_date))}${item.notes ? ` · ${escapeHtml(item.notes)}` : ''}
            </div>
          </div>
          <div class="pantry-actions">
            <div class="qty-control" aria-label="Quantity control">
              <button type="button" data-qty-step="-1" data-id="${escapeHtml(item.id)}" aria-label="Decrease quantity">−</button>
              <span>${escapeHtml(item.quantity)} ${escapeHtml(item.unit)}</span>
              <button type="button" data-qty-step="1" data-id="${escapeHtml(item.id)}" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="btn btn-sm btn-primary" data-find-recipe="${escapeHtml(item.name)}">Recipes</button>
            <button type="button" class="btn btn-sm btn-secondary" data-edit-id="${escapeHtml(item.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger" data-delete-id="${escapeHtml(item.id)}">Delete</button>
          </div>
        </article>`
      )
      .join('');
  }

  function renderQuickChips(items) {
    const chipsEl = document.getElementById('pantry-chips');
    const unique = [...new Set(items.slice(0, 10).map((i) => i.name))];
    if (unique.length === 0) {
      chipsEl.innerHTML = '';
      return;
    }
    chipsEl.innerHTML = unique
      .map(
        (name) =>
          `<button type="button" class="chip" data-chip-ingredient="${escapeHtml(name)}">${escapeHtml(name)}</button>`
      )
      .join('');
  }

  function renderPantryChart(items) {
    const canvas = document.getElementById('pantry-category-chart');
    if (!canvas || typeof Chart === 'undefined') return;
    const counts = {};
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    const labels = Object.keys(counts);
    const values = Object.values(counts);
    if (pantryChart) pantryChart.destroy();
    pantryChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels.length ? labels : ['Empty'],
        datasets: [
          {
            data: values.length ? values : [1],
            backgroundColor: labels.length ? CHART_COLORS : ['#e2dfd7'],
            borderWidth: 2,
            borderColor: '#fff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 11 } } },
      },
    });
  }

  function resetForm() {
    editingId = null;
    form.reset();
    document.getElementById('item-quantity').value = '1';
    document.getElementById('item-unit').value = 'pcs';
    formTitle.textContent = 'Add Pantry Item';
    submitBtn.textContent = 'Add Item';
    cancelEditBtn.hidden = true;
  }

  function startEdit(item) {
    editingId = item.id;
    document.getElementById('item-name').value = item.name;
    document.getElementById('item-quantity').value = item.quantity;
    document.getElementById('item-unit').value = item.unit;
    document.getElementById('item-category').value = item.category;
    document.getElementById('item-expiry').value = item.expiry_date || '';
    document.getElementById('item-notes').value = item.notes || '';
    formTitle.textContent = `Edit: ${item.name}`;
    submitBtn.textContent = 'Save Changes';
    cancelEditBtn.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById('item-name').value.trim(),
      quantity: Number(document.getElementById('item-quantity').value),
      unit: document.getElementById('item-unit').value,
      category: document.getElementById('item-category').value,
      expiry_date: document.getElementById('item-expiry').value || null,
      notes: document.getElementById('item-notes').value.trim(),
    };

    try {
      if (editingId) {
        await patch(`/api/pantry/${encodeURIComponent(editingId)}`, payload);
        showToast(`Updated "${payload.name}"`, 'success');
      } else {
        await post('/api/pantry', payload);
        showToast(`Added "${payload.name}" to your pantry`, 'success');
      }
      resetForm();
      loadPantry();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  cancelEditBtn.addEventListener('click', resetForm);

  document.getElementById('pantry-list').addEventListener('click', async (e) => {
    const qtyBtn = e.target.closest('[data-qty-step]');
    if (qtyBtn) {
      const id = qtyBtn.dataset.id;
      const step = Number(qtyBtn.dataset.qtyStep);
      const item = pantryItems.find((i) => i.id === id);
      if (!item) return;
      const nextQty = Math.round((Number(item.quantity) + step) * 100) / 100;
      if (nextQty <= 0) {
        showToast('Use Delete to remove the last unit of an item.', 'info');
        return;
      }
      try {
        await patch(`/api/pantry/${encodeURIComponent(id)}`, { quantity: nextQty });
        loadPantry();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const findBtn = e.target.closest('[data-find-recipe]');
    if (findBtn) {
      recipeMode.value = 'ingredient';
      syncRecipeModeUI();
      recipeQuery.value = findBtn.dataset.findRecipe;
      searchRecipes();
      document.getElementById('recipe-section').scrollIntoView({ behavior: 'smooth' });
      return;
    }

    const editBtn = e.target.closest('[data-edit-id]');
    if (editBtn) {
      const item = pantryItems.find((i) => i.id === editBtn.dataset.editId);
      if (item) startEdit(item);
      return;
    }

    const delBtn = e.target.closest('[data-delete-id]');
    if (delBtn) {
      const item = pantryItems.find((i) => i.id === delBtn.dataset.deleteId);
      if (!item) return;
      try {
        await del(`/api/pantry/${encodeURIComponent(item.id)}`);
        showToast(`Removed "${item.name}"`, 'success');
        if (editingId === item.id) resetForm();
        loadPantry();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('pantry-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip-ingredient]');
    if (!chip) return;
    recipeMode.value = 'ingredient';
    syncRecipeModeUI();
    recipeQuery.value = chip.dataset.chipIngredient;
    searchRecipes();
  });

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadPantry, 220);
  });
  categoryFilter.addEventListener('change', loadPantry);
  sortSelect.addEventListener('change', loadPantry);
  expiringToggle.addEventListener('change', loadPantry);

  function syncRecipeModeUI() {
    const isCat = recipeMode.value === 'category';
    recipeQuery.hidden = isCat;
    recipeCategorySelect.hidden = !isCat;
  }
  recipeMode.addEventListener('change', syncRecipeModeUI);

  async function loadCategories() {
    try {
      const data = await get('/api/recipes/categories');
      recipeCategorySelect.innerHTML = (data.categories || [])
        .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`)
        .join('');
    } catch {
      recipeCategorySelect.innerHTML = '<option value="Chicken">Chicken</option><option value="Vegetarian">Vegetarian</option>';
    }
  }

  async function searchRecipes() {
    const resultsEl = document.getElementById('recipe-results');
    const summaryEl = document.getElementById('recipe-summary');
    const mode = recipeMode.value;
    const value = mode === 'category' ? recipeCategorySelect.value : recipeQuery.value.trim();

    if (!value) {
      showToast('Enter an ingredient or recipe name to search.', 'info');
      return;
    }

    resultsEl.innerHTML = '<div class="loading-state"><span class="spinner"></span> Searching TheMealDB...</div>';
    try {
      const params = new URLSearchParams({ [mode]: value });
      const data = await get(`/api/recipes/search?${params.toString()}`);
      const recipes = data.recipes || [];
      summaryEl.textContent = `Showing ${recipes.length} result${recipes.length === 1 ? '' : 's'} for ${mode}: "${value}"`;

      if (recipes.length === 0) {
        resultsEl.innerHTML = `<div class="empty-state">No recipes found for "${escapeHtml(value)}". Try a simpler single ingredient like "chicken", "garlic", "salmon", or "pasta".</div>`;
        return;
      }

      resultsEl.innerHTML = recipes
        .map(
          (r) => `
          <article class="recipe-card">
            <img src="${escapeHtml(r.thumbnail)}" alt="${escapeHtml(r.title)}" loading="lazy">
            <div class="recipe-card-body">
              ${r.category ? `<span class="badge badge-fresh">${escapeHtml(r.category)}</span>` : ''}
              <h3>${escapeHtml(r.title)}</h3>
              <div class="recipe-card-footer">
                <button type="button" class="btn btn-sm btn-primary" data-view-recipe="${escapeHtml(r.id)}">Match &amp; Plan</button>
              </div>
            </div>
          </article>`
        )
        .join('');
    } catch (err) {
      summaryEl.textContent = '';
      resultsEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  recipeSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    searchRecipes();
  });

  document.getElementById('recipe-results').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view-recipe]');
    if (btn) openRecipeModal(btn.dataset.viewRecipe);
  });

  async function openRecipeModal(recipeId) {
    const titleEl = document.getElementById('recipe-modal-title');
    const bodyEl = document.getElementById('recipe-modal-body');
    titleEl.textContent = 'Loading recipe...';
    bodyEl.innerHTML = '<div class="loading-state"><span class="spinner"></span> Comparing recipe against your pantry...</div>';
    openModal('recipe-modal');

    try {
      const { recipe, pantryMatch } = await get(`/api/recipes/${encodeURIComponent(recipeId)}`);
      titleEl.textContent = recipe.title;
      bodyEl.innerHTML = renderRecipeDetailHtml(recipe, pantryMatch);

      const schedForm = document.getElementById('modal-schedule-form');
      schedForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await post('/api/meal-plans', {
            plan_date: document.getElementById('sched-date').value,
            meal_slot: document.getElementById('sched-slot').value,
            servings: Number(document.getElementById('sched-servings').value) || 2,
            recipe_id: recipe.id,
            recipe_title: recipe.title,
            recipe_thumb: recipe.thumbnail,
            ingredients_json: recipe.ingredients,
          });
          showToast(`Scheduled "${recipe.title}" in your Meal Planner!`, 'success');
          closeModal('recipe-modal');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } catch (err) {
      titleEl.textContent = 'Error';
      bodyEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  loadPantry();
  loadCategories();
  searchRecipes();
});