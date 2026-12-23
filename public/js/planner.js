let weekStart = getMonday();
const addModal = document.getElementById('add-modal');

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

function getChecked() {
  return JSON.parse(localStorage.getItem('checkedShopping') || '{}');
}

async function loadWeek() {
  const weekEnd = addDays(weekStart, 6);
  document.getElementById('week-label').textContent = `${weekStart} – ${weekEnd}`;

  const grid = document.getElementById('week-grid');
  try {
    const planRes = await fetch(`/api/meal-plans?start=${weekStart}&end=${weekEnd}`);
    const planData = await planRes.json();
    const shopRes = await fetch(`/api/shopping-list?start=${weekStart}&end=${weekEnd}`);
    const shopData = await shopRes.json();

    if (!planRes.ok || !shopRes.ok) {
      grid.textContent = planData.error || 'Could not load meal plan.';
      return;
    }

    renderDays(planData.plans || []);
    renderShopping(shopData);
  } catch {
    grid.textContent = 'Could not load planner.';
  }
}

function renderDays(plans) {
  const grid = document.getElementById('week-grid');
  grid.innerHTML = '';
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  days.forEach((label, i) => {
    const dateStr = addDays(weekStart, i);
    const card = document.createElement('div');
    card.className = 'card';

    const top = document.createElement('div');
    top.className = 'row';
    top.innerHTML = `<strong>${label} · ${dateStr.slice(5)}</strong>`;

    const addBtn = document.createElement('button');
    addBtn.className = 'btn-muted btn-sm no-print';
    addBtn.textContent = '+ Add';
    addBtn.addEventListener('click', () => {
      document.getElementById('meal-date').value = dateStr;
      document.getElementById('modal-results').innerHTML = '';
      addModal.style.display = 'flex';
    });
    top.append(addBtn);
    card.append(top);

    const dayMeals = plans.filter((p) => p.plan_date === dateStr);
    if (dayMeals.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'meta';
      empty.textContent = 'No meals planned.';
      card.append(empty);
    }

    for (const plan of dayMeals) {
      const row = document.createElement('div');
      row.className = plan.is_cooked ? 'meal-row cooked' : 'meal-row';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(plan.is_cooked);
      cb.style.marginRight = '6px';
      cb.addEventListener('change', async () => {
        await fetch(`/api/meal-plans/${plan.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_cooked: cb.checked })
        });
        loadWeek();
      });

      const text = document.createElement('span');
      text.textContent = `${plan.meal_slot}: ${plan.recipe_title}`;

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-red btn-sm no-print';
      delBtn.textContent = 'Remove';
      delBtn.style.marginTop = '5px';
      delBtn.addEventListener('click', async () => {
        await fetch(`/api/meal-plans/${plan.id}`, { method: 'DELETE' });
        loadWeek();
      });

      const line = document.createElement('div');
      line.append(cb, text);
      row.append(line, delBtn);
      card.append(row);
    }

    grid.append(card);
  });
}

function renderShopping(data) {
  const missing = data.missing || [];
  const checked = getChecked();
  const listEl = document.getElementById('shop-list');

  document.getElementById('shop-summary').textContent =
    `${missing.length} to buy · ${data.haveCount || 0} already at home`;

  listEl.innerHTML = '';
  if (missing.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'Nothing to buy this week.';
    listEl.append(li);
    return;
  }

  for (const item of missing) {
    const key = item.name.toLowerCase();
    const li = document.createElement('li');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(checked[key]);

    const span = document.createElement('span');
    span.textContent = item.measures.length ? `${item.name} (${item.measures.join(', ')})` : item.name;
    if (cb.checked) span.style.textDecoration = 'line-through';

    cb.addEventListener('change', () => {
      const next = getChecked();
      next[key] = cb.checked;
      localStorage.setItem('checkedShopping', JSON.stringify(next));
      span.style.textDecoration = cb.checked ? 'line-through' : 'none';
    });

    li.append(cb, span);
    listEl.append(li);
  }
}

document.getElementById('prev-btn').addEventListener('click', () => {
  weekStart = addDays(weekStart, -7);
  loadWeek();
});
document.getElementById('next-btn').addEventListener('click', () => {
  weekStart = addDays(weekStart, 7);
  loadWeek();
});

document.getElementById('modal-search').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = document.getElementById('modal-query').value.trim();
  const out = document.getElementById('modal-results');
  if (!q) return;

  out.textContent = 'Searching...';
  const res = await fetch(`/api/recipes/search?name=${encodeURIComponent(q)}`);
  const data = await res.json();
  const recipes = (data.recipes || []).slice(0, 5);
  out.innerHTML = '';

  if (recipes.length === 0) {
    out.textContent = 'No recipes found.';
    return;
  }

  for (const r of recipes) {
    const row = document.createElement('div');
    row.className = 'row';
    row.style.padding = '4px 0';

    const span = document.createElement('span');
    span.textContent = r.title;

    const btn = document.createElement('button');
    btn.className = 'btn-sm';
    btn.type = 'button';
    btn.textContent = 'Add';
    btn.addEventListener('click', async () => {
      const save = await fetch('/api/meal-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_date: document.getElementById('meal-date').value,
          meal_slot: document.getElementById('meal-slot').value,
          recipe_id: r.id,
          recipe_title: r.title,
          recipe_thumb: r.thumbnail,
          ingredients_json: r.ingredients
        })
      });
      if (save.ok) {
        addModal.style.display = 'none';
        loadWeek();
      }
    });

    row.append(span, btn);
    out.append(row);
  }
});

document.getElementById('custom-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const save = await fetch('/api/meal-plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      plan_date: document.getElementById('meal-date').value,
      meal_slot: document.getElementById('meal-slot').value,
      recipe_title: document.getElementById('custom-name').value.trim(),
      ingredients_json: []
    })
  });
  if (save.ok) {
    document.getElementById('custom-form').reset();
    addModal.style.display = 'none';
    loadWeek();
  }
});

document.getElementById('add-close').addEventListener('click', () => { addModal.style.display = 'none'; });
addModal.addEventListener('click', (e) => { if (e.target === addModal) addModal.style.display = 'none'; });

loadWeek();