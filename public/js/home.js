document.addEventListener('DOMContentLoaded', () => {
  const { get, post, escapeHtml, showToast, openModal, closeModal, wireModalClose, renderRecipeDetailHtml } =
    window.PantryAPI;

  let categoryChart = null;
  let weeklyChart = null;
  let swiperInstance = null;

  wireModalClose('recipe-modal');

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

  async function loadDashboard() {
    try {
      const data = await get('/api/dashboard');
      document.getElementById('kpi-pantry').textContent = data.pantryCount;
      document.getElementById('kpi-expiring').textContent = data.expiringSoonCount;
      document.getElementById('kpi-expired-sub').textContent =
        data.expiredCount > 0 ? `${data.expiredCount} expired` : 'Within next 5 days';
      document.getElementById('kpi-planned').textContent = data.plannedMealsThisWeek;
      document.getElementById('kpi-cooked-sub').textContent = `${data.cookedMealsThisWeek} cooked so far`;
      document.getElementById('kpi-categories').textContent = Object.keys(data.categoryBreakdown || {}).length;

      renderCategoryChart(data.categoryBreakdown || {});
      renderWeeklyChart(data.weeklyPlan || { labels: [], counts: [] });
    } catch (err) {
      document.getElementById('kpi-pantry').textContent = '—';
      document.getElementById('kpi-expiring').textContent = '—';
      document.getElementById('kpi-planned').textContent = '—';
      document.getElementById('kpi-categories').textContent = '—';
      if (err.code !== 'DB_NOT_CONFIGURED') {
        showToast(err.message, 'error');
      }
    }
  }

  function renderCategoryChart(breakdown) {
    const canvas = document.getElementById('home-category-chart');
    if (!canvas || typeof Chart === 'undefined') return;
    const labels = Object.keys(breakdown);
    const values = Object.values(breakdown);
    if (categoryChart) categoryChart.destroy();

    if (labels.length === 0) {
      canvas.parentElement.innerHTML =
        '<div class="empty-state">Add pantry items to see your category breakdown chart.</div>';
      return;
    }

    categoryChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data: values, backgroundColor: CHART_COLORS, borderWidth: 2, borderColor: '#fff' }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, padding: 12 } },
        },
      },
    });
  }

  function renderWeeklyChart(weeklyPlan) {
    const canvas = document.getElementById('home-weekly-chart');
    if (!canvas || typeof Chart === 'undefined') return;
    if (weeklyChart) weeklyChart.destroy();

    weeklyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: weeklyPlan.labels,
        datasets: [
          {
            label: 'Planned Meals',
            data: weeklyPlan.counts,
            backgroundColor: '#2d5a43',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
        plugins: {
          legend: { display: false },
        },
      },
    });
  }

  async function loadFeaturedCarousel() {
    const wrapper = document.getElementById('featured-slides');
    const statusEl = document.getElementById('featured-status');
    try {
      const data = await get('/api/recipes/featured?count=6');
      const recipes = data.recipes || [];
      if (recipes.length === 0) {
        statusEl.textContent = 'No featured recipes available right now.';
        return;
      }
      statusEl.hidden = true;
      wrapper.innerHTML = recipes
        .map(
          (r) => `
          <div class="swiper-slide">
            <article class="recipe-card">
              <img src="${escapeHtml(r.thumbnail)}" alt="${escapeHtml(r.title)}" loading="lazy">
              <div class="recipe-card-body">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <span class="badge badge-fresh">${escapeHtml(r.category || 'Meal')}</span>
                  <span class="badge badge-none">${escapeHtml(r.area || 'Global')}</span>
                </div>
                <h3>${escapeHtml(r.title)}</h3>
                <div class="recipe-card-footer">
                  <button class="btn btn-sm btn-primary" type="button" data-open-recipe="${escapeHtml(r.id)}">View Recipe</button>
                </div>
              </div>
            </article>
          </div>`
        )
        .join('');

      if (swiperInstance) swiperInstance.destroy(true, true);
      if (typeof Swiper !== 'undefined') {
        swiperInstance = new Swiper('#featured-swiper', {
          slidesPerView: 1,
          spaceBetween: 16,
          loop: recipes.length > 3,
          pagination: { el: '.swiper-pagination', clickable: true },
          navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' },
          breakpoints: {
            640: { slidesPerView: 2 },
            980: { slidesPerView: 3 },
          },
        });
      }

      wrapper.querySelectorAll('[data-open-recipe]').forEach((btn) => {
        btn.addEventListener('click', () => openRecipeModal(btn.dataset.openRecipe));
      });
    } catch (err) {
      statusEl.textContent = `Could not load featured recipes: ${err.message}`;
    }
  }

  async function openRecipeModal(recipeId) {
    const titleEl = document.getElementById('recipe-modal-title');
    const bodyEl = document.getElementById('recipe-modal-body');
    titleEl.textContent = 'Loading recipe...';
    bodyEl.innerHTML = '<div class="loading-state"><span class="spinner"></span> Fetching recipe details...</div>';
    openModal('recipe-modal');

    try {
      const { recipe, pantryMatch } = await get(`/api/recipes/${encodeURIComponent(recipeId)}`);
      titleEl.textContent = recipe.title;
      bodyEl.innerHTML = renderRecipeDetailHtml(recipe, pantryMatch);

      const schedForm = document.getElementById('modal-schedule-form');
      if (schedForm) {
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
            showToast(`Added "${recipe.title}" to your meal plan!`, 'success');
            closeModal('recipe-modal');
            loadDashboard();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    } catch (err) {
      titleEl.textContent = 'Error';
      bodyEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  const refreshBtn = document.getElementById('refresh-featured-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', loadFeaturedCarousel);
  }

  loadDashboard();
  loadFeaturedCarousel();
});