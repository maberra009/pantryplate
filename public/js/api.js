(function () {
  async function request(path, options = {}) {
    const config = {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    };
    if (options.body !== undefined) {
      config.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    }

    const res = await fetch(path, config);
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;

    if (!res.ok) {
      const message = data?.error || `Request failed (HTTP ${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      err.code = data?.code;
      throw err;
    }
    return data;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDaysISO(dateStr, days) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }

  function getMondayISO(dateStr = getTodayISO()) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    dt.setUTCDate(dt.getUTCDate() + diff);
    return dt.toISOString().slice(0, 10);
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return 'No expiry';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  function formatWeekday(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  function wireModalClose(id) {
    const backdrop = document.getElementById(id);
    if (!backdrop) return;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(id);
    });
    backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(id));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.hidden) closeModal(id);
    });
  }

  function renderRecipeDetailHtml(recipe, pantryMatch, defaultDate) {
    const matchHtml = pantryMatch
      ? `
        <div style="margin: 14px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.9rem;font-weight:700;">
            <span>Pantry Ingredient Match</span>
            <span>${pantryMatch.matchPercent}% (${pantryMatch.matched.length}/${pantryMatch.matched.length + pantryMatch.missing.length})</span>
          </div>
          <div class="match-bar-track"><div class="match-bar-fill" style="width:${pantryMatch.matchPercent}%"></div></div>
          <div class="ingredient-columns">
            <div>
              <strong style="color:var(--primary);">You Have (${pantryMatch.matched.length})</strong>
              <ul class="ingredient-list">
                ${pantryMatch.matched.length
                  ? pantryMatch.matched.map((i) => `<li>${escapeHtml(i.measure ? `${i.measure} ` : '')}${escapeHtml(i.name)}</li>`).join('')
                  : '<li>None yet</li>'}
              </ul>
            </div>
            <div>
              <strong style="color:var(--accent);">Need to Buy (${pantryMatch.missing.length})</strong>
              <ul class="ingredient-list">
                ${pantryMatch.missing.length
                  ? pantryMatch.missing.map((i) => `<li>${escapeHtml(i.measure ? `${i.measure} ` : '')}${escapeHtml(i.name)}</li>`).join('')
                  : '<li>You have everything!</li>'}
              </ul>
            </div>
          </div>
        </div>`
      : `
        <div style="margin: 14px 0;">
          <strong>Ingredients (${recipe.ingredients.length})</strong>
          <ul class="ingredient-list">
            ${recipe.ingredients.map((i) => `<li>${escapeHtml(i.measure ? `${i.measure} ` : '')}${escapeHtml(i.name)}</li>`).join('')}
          </ul>
        </div>`;

    return `
      ${recipe.thumbnail ? `<img class="modal-recipe-hero" src="${escapeHtml(recipe.thumbnail)}" alt="${escapeHtml(recipe.title)}">` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <span class="badge badge-fresh">${escapeHtml(recipe.category || 'General')}</span>
        <span class="badge badge-none">${escapeHtml(recipe.area || 'Global')}</span>
        ${recipe.youtubeUrl ? `<a class="btn btn-sm btn-secondary" href="${escapeHtml(recipe.youtubeUrl)}" target="_blank" rel="noopener noreferrer">Watch Video</a>` : ''}
      </div>
      ${matchHtml}
      <form id="modal-schedule-form" class="card" style="background:var(--surface-alt);margin:14px 0;padding:14px;">
        <strong style="display:block;margin-bottom:8px;">Schedule in Weekly Meal Planner</strong>
        <div class="form-row">
          <div class="field">
            <label for="sched-date">Date</label>
            <input id="sched-date" type="date" value="${escapeHtml(defaultDate || getTodayISO())}" required>
          </div>
          <div class="field">
            <label for="sched-slot">Meal Slot</label>
            <select id="sched-slot">
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner" selected>Dinner</option>
              <option value="snack">Snack</option>
            </select>
          </div>
        </div>
        <div class="form-row" style="margin-top:8px;align-items:end;">
          <div class="field">
            <label for="sched-servings">Servings</label>
            <input id="sched-servings" type="number" min="1" max="20" value="2">
          </div>
          <button type="submit" class="btn btn-accent">Add to Meal Plan</button>
        </div>
      </form>
      <details open>
        <summary style="font-weight:700;cursor:pointer;">Preparation Instructions</summary>
        <div class="instructions-box">${escapeHtml(recipe.instructions || 'No instructions listed.')}</div>
      </details>
    `;
  }

  window.PantryAPI = {
    get: (path) => request(path),
    post: (path, body) => request(path, { method: 'POST', body }),
    patch: (path, body) => request(path, { method: 'PATCH', body }),
    del: (path) => request(path, { method: 'DELETE' }),
    escapeHtml,
    showToast,
    getTodayISO,
    addDaysISO,
    getMondayISO,
    formatShortDate,
    formatWeekday,
    openModal,
    closeModal,
    wireModalClose,
    renderRecipeDetailHtml,
  };
})();