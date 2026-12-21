document.addEventListener('DOMContentLoaded', () => {
  const {
    get,
    post,
    patch,
    del,
    escapeHtml,
    showToast,
    getTodayISO,
    getMondayISO,
    addDaysISO,
    formatShortDate,
    formatWeekday,
    openModal,
    closeModal,
    wireModalClose,
    renderRecipeDetailHtml,
  } = window.PantryAPI;

  const SLOTS = ['breakfast', 'lunch', 'dinner'];
  let weekStart = getMondayISO();
  let weekPlans = [];
  let coverageChart = null;
  let lastShoppingMissing = [];

  wireModalClose('add-meal-modal');
  wireModalClose('recipe-modal');

  const STORAGE_KEY = 'pantryplate_checked_shopping';

  function getCheckedSet() {
    try {
      return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
    } catch {
      return new Set();
    }
  }

  function saveCheckedSet(set) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  }

  async function loadWeek() {
    const weekEnd = addDaysISO(weekStart, 6);
    document.getElementById('week-range-label').textContent =
      `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}`;

    try {
      const [planData, shopData] = await Promise.all([
        get(`/api/meal-plans?start=${weekStart}&end=${weekEnd}`),
        get(`/api/shopping-list?start=${weekStart}&end=${weekEnd}`),
      ]);
      weekPlans = planData.plans || [];
      renderWeekGrid(weekStart, weekPlans);
      renderCoverageChart(weekStart, weekPlans);
      renderShoppingList(shopData);
    } catch (err) {
      document.getElementById('week-grid').innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
      document.getElementById('shopping-list').innerHTML = '';
    }
  }

  function renderWeekGrid(start, plans) {
    const grid = document.getElementById('week-grid');
    const today = getTodayISO();

    grid.innerHTML = Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDaysISO(start, i);
      const isToday = dateStr === today;

      const slotsHtml = SLOTS.map((slot) => {
        const entries = plans.filter((p) => p.plan_date === dateStr && p.meal_slot === slot);
        const cards = entries
          .map(
            (m) => `
            <div class="meal-chip ${m.is_cooked ? 'cooked' : ''}">
              <div class="meal-chip-title">${m.is_cooked ? '✓ ' : ''}${escapeHtml(m.recipe_title)}</div>
              <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px;">${m.servings} serv.</div>
              <div class="meal-chip-actions">
                ${m.recipe_id ? `<button type="button" data-view-id="${escapeHtml(m.recipe_id)}">Recipe</button>` : ''}
                <button type="button" data-toggle-cooked="${escapeHtml(m.id)}" data-current="${m.is_cooked}">${m.is_cooked ? 'Undo' : 'Cooked'}</button>
                <button type="button" data-remove-meal="${escapeHtml(m.id)}">Remove</button>
              </div>
            </div>`
          )
          .join('');

        return `
          <div class="slot-box">
            <span class="slot-label">${escapeHtml(slot)}</span>
            ${cards}
            <button type="button" class="btn btn-sm btn-ghost" data-add-slot="${escapeHtml(slot)}" data-add-date="${escapeHtml(dateStr)}">+ Add</button>
          </div>`;
      }).join('');

      return `
        <div class="day-col ${isToday ? 'today' : ''}">
          <div class="day-header">
            <strong>${escapeHtml(formatWeekday(dateStr))}${isToday ? ' (Today)' : ''}</strong>
            <span>${escapeHtml(formatShortDate(dateStr))}</span>
          </div>
          ${slotsHtml}
        </div>`;
    }).join('');
  }

  function renderCoverageChart(start, plans) {
    const canvas = document.getElementById('planner-coverage-chart');
    if (!canvas || typeof Chart === 'undefined') return;
    const labels = [];
    const breakfast = [];
    const lunch = [];
    const dinner = [];

    for (let i = 0; i < 7; i += 1) {
      const dateStr = addDaysISO(start, i);
      labels.push(formatWeekday(dateStr));
      breakfast.push(plans.filter((p) => p.plan_date === dateStr && p.meal_slot === 'breakfast').length);
      lunch.push(plans.filter((p) => p.plan_date === dateStr && p.meal_slot === 'lunch').length);
      dinner.push(plans.filter((p) => p.plan_date === dateStr && p.meal_slot === 'dinner').length);
    }

    if (coverageChart) coverageChart.destroy();
    coverageChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Breakfast', data: breakfast, backgroundColor: '#c9822b', borderRadius: 4 },
          { label: 'Lunch', data: lunch, backgroundColor: '#528a6c', borderRadius: 4 },
          { label: 'Dinner', data: dinner, backgroundColor: '#2d5a43', borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true },
          y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
        },
        plugins: { legend: { position: 'bottom' } },
      },
    });
  }

  function renderShoppingList(shopData) {
    const listEl = document.getElementById('shopping-list');
    const summaryEl = document.getElementById('shopping-summary');
    const inPantryEl = document.getElementById('in-pantry-count');
    const missing = shopData.missing || [];
    const inPantry = shopData.inPantry || [];
    lastShoppingMissing = missing;

    summaryEl.textContent =
      `${missing.length} missing ingredient${missing.length === 1 ? '' : 's'} across ${shopData.mealCount || 0} planned meal${shopData.mealCount === 1 ? '' : 's'}.`;
    inPantryEl.textContent = `${inPantry.length} ingredient${inPantry.length === 1 ? '' : 's'} already covered by your pantry.`;

    if (missing.length === 0) {
      listEl.innerHTML =
        '<li class="empty-state">Nothing to buy for this week! Schedule recipes with ingredients or restock missing items.</li>';
      return;
    }

    const checked = getCheckedSet();
    listEl.innerHTML = missing
      .map((item) => {
        const key = item.name.toLowerCase();
        const isChecked = checked.has(key);
        return `
          <li class="shopping-item ${isChecked ? 'checked' : ''}">
            <input type="checkbox" data-shop-key="${escapeHtml(key)}" ${isChecked ? 'checked' : ''}>
            <span class="item-text">
              <strong>${escapeHtml(item.name)}</strong>${item.measures?.length ? ` (${escapeHtml(item.measures.join(', '))})` : ''}
              <small>For: ${escapeHtml((item.usedIn || []).join(', '))}</small>
            </span>
          </li>`;
      })
      .join('');
  }

  document.getElementById('shopping-list').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-shop-key]');
    if (!cb) return;
    const set = getCheckedSet();
    if (cb.checked) set.add(cb.dataset.shopKey);
    else set.delete(cb.dataset.shopKey);
    saveCheckedSet(set);
    cb.closest('.shopping-item')?.classList.toggle('checked', cb.checked);
  });

  document.getElementById('copy-shopping-btn').addEventListener('click', async () => {
    if (lastShoppingMissing.length === 0) {
      showToast('Shopping list is empty.', 'info');
      return;
    }
    const text = lastShoppingMissing
      .map((i) => `- ${i.name}${i.measures?.length ? ` (${i.measures.join(', ')})` : ''}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Shopping list copied to clipboard!', 'success');
    } catch {
      showToast('Could not copy automatically — use Print instead.', 'info');
    }
  });

  document.getElementById('print-shopping-btn').addEventListener('click', () => window.print());

  document.getElementById('prev-week-btn').addEventListener('click', () => {
    weekStart = addDaysISO(weekStart, -7);
    loadWeek();
  });
  document.getElementById('this-week-btn').addEventListener('click', () => {
    weekStart = getMondayISO();
    loadWeek();
  });
  document.getElementById('next-week-btn').addEventListener('click', () => {
    weekStart = addDaysISO(weekStart, 7);
    loadWeek();
  });

  document.getElementById('week-grid').addEventListener('click', async (e) => {
    const addBtn = e.target.closest('[data-add-slot]');
    if (addBtn) {
      document.getElementById('add-meal-date').value = addBtn.dataset.addDate;
      document.getElementById('add-meal-slot').value = addBtn.dataset.addSlot;
      document.getElementById('modal-search-results').innerHTML = '';
      openModal('add-meal-modal');
      return;
    }

    const viewBtn = e.target.closest('[data-view-id]');
    if (viewBtn) {
      openRecipeDetailModal(viewBtn.dataset.viewId);
      return;
    }

    const cookBtn = e.target.closest('[data-toggle-cooked]');
    if (cookBtn) {
      const id = cookBtn.dataset.toggleCooked;
      const nextCooked = cookBtn.dataset.current !== 'true';
      try {
        await patch(`/api/meal-plans/${encodeURIComponent(id)}`, { is_cooked: nextCooked });
        loadWeek();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const delBtn = e.target.closest('[data-remove-meal]');
    if (delBtn) {
      try {
        await del(`/api/meal-plans/${encodeURIComponent(delBtn.dataset.removeMeal)}`);
        showToast('Removed meal from planner.', 'success');
        loadWeek();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  // Add custom meal form
  document.getElementById('custom-meal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawIng = document.getElementById('custom-meal-ingredients').value;
    const ingredients_json = rawIng
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name, measure: '' }));

    try {
      await post('/api/meal-plans', {
        plan_date: document.getElementById('add-meal-date').value,
        meal_slot: document.getElementById('add-meal-slot').value,
        recipe_title: document.getElementById('custom-meal-title').value.trim(),
        servings: Number(document.getElementById('add-meal-servings').value) || 2,
        ingredients_json,
      });
      showToast('Meal added to your week!', 'success');
      document.getElementById('custom-meal-form').reset();
      closeModal('add-meal-modal');
      loadWeek();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Search TheMealDB inside Add Meal modal
  document.getElementById('modal-recipe-search-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = document.getElementById('modal-recipe-query').value.trim();
    const resultsEl = document.getElementById('modal-search-results');
    if (!q) return;
    resultsEl.innerHTML = '<div class="loading-state"><span class="spinner"></span> Searching recipes...</div>';
    try {
      const data = await get(`/api/recipes/search?name=${encodeURIComponent(q)}`);
      const recipes = (data.recipes || []).slice(0, 6);
      if (recipes.length === 0) {
        resultsEl.innerHTML = '<div class="empty-state">No matches found. Try "pasta", "curry", or "chicken".</div>';
        return;
      }
      resultsEl.innerHTML = recipes
        .map(
          (r) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px;border:1px solid var(--border);border-radius:8px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <img src="${escapeHtml(r.thumbnail)}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:6px;">
              <strong style="font-size:0.9rem;">${escapeHtml(r.title)}</strong>
            </div>
            <button type="button" class="btn btn-sm btn-accent" data-pick-recipe="${escapeHtml(r.id)}">Select</button>
          </div>`
        )
        .join('');

      resultsEl.querySelectorAll('[data-pick-recipe]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const picked = recipes.find((x) => x.id === btn.dataset.pickRecipe);
          if (!picked) return;
          try {
            await post('/api/meal-plans', {
              plan_date: document.getElementById('add-meal-date').value,
              meal_slot: document.getElementById('add-meal-slot').value,
              servings: Number(document.getElementById('add-meal-servings').value) || 2,
              recipe_id: picked.id,
              recipe_title: picked.title,
              recipe_thumb: picked.thumbnail,
              ingredients_json: picked.ingredients || [],
            });
            showToast(`Added "${picked.title}"!`, 'success');
            closeModal('add-meal-modal');
            loadWeek();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      resultsEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  });

  async function openRecipeDetailModal(recipeId) {
    const titleEl = document.getElementById('recipe-modal-title');
    const bodyEl = document.getElementById('recipe-modal-body');
    titleEl.textContent = 'Loading recipe...';
    bodyEl.innerHTML = '<div class="loading-state"><span class="spinner"></span> Fetching recipe...</div>';
    openModal('recipe-modal');

    try {
      const { recipe, pantryMatch } = await get(`/api/recipes/${encodeURIComponent(recipeId)}`);
      titleEl.textContent = recipe.title;
      bodyEl.innerHTML = renderRecipeDetailHtml(recipe, pantryMatch, weekStart);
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
          showToast(`Added another slot for "${recipe.title}"!`, 'success');
          closeModal('recipe-modal');
          loadWeek();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } catch (err) {
      titleEl.textContent = 'Error';
      bodyEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  loadWeek();
});