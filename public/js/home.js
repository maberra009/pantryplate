const modal = document.getElementById('recipe-modal');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');

async function loadDashboard() {
  const breakdown = document.getElementById('breakdown');
  try {
    const res = await fetch('/api/dashboard');
    const data = await res.json();
    if (!res.ok) {
      breakdown.textContent = data.error || 'Database not connected.';
      return;
    }

    document.getElementById('stat-pantry').textContent = data.pantryCount;
    document.getElementById('stat-expiring').textContent = data.expiringSoonCount;
    document.getElementById('stat-meals').textContent = data.plannedMealsThisWeek;

    breakdown.innerHTML = '';
    const entries = Object.entries(data.categoryBreakdown);
    if (entries.length === 0) {
      breakdown.textContent = 'No pantry items yet.';
      return;
    }

    for (const [cat, count] of entries) {
      const pct = Math.round((count / data.pantryCount) * 100);
      const row = document.createElement('div');
      row.className = 'bar-row';
      row.innerHTML = `<div class="row"><span>${cat}</span><span>${count}</span></div><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>`;
      breakdown.append(row);
    }
  } catch {
    breakdown.textContent = 'Could not load dashboard.';
  }
}

async function loadRecipes() {
  const grid = document.getElementById('featured-grid');
  grid.textContent = 'Loading...';
  try {
    const res = await fetch('/api/recipes/featured');
    const data = await res.json();
    grid.innerHTML = '';

    for (const r of data.recipes || []) {
      const card = document.createElement('div');
      card.className = 'recipe-card';

      const img = document.createElement('img');
      img.src = r.thumbnail;
      img.alt = r.title;

      const body = document.createElement('div');
      const h3 = document.createElement('h3');
      h3.textContent = r.title;

      const btn = document.createElement('button');
      btn.className = 'btn-sm';
      btn.textContent = 'View Recipe';
      btn.addEventListener('click', () => openRecipe(r.id));

      body.append(h3, btn);
      card.append(img, body);
      grid.append(card);
    }
  } catch {
    grid.textContent = 'Could not load recipes.';
  }
}

async function openRecipe(id) {
  modalTitle.textContent = 'Loading...';
  modalBody.innerHTML = '';
  modal.style.display = 'flex';

  try {
    const res = await fetch(`/api/recipes/${id}`);
    const data = await res.json();
    if (!res.ok) {
      modalTitle.textContent = 'Error';
      modalBody.textContent = data.error || 'Could not load recipe.';
      return;
    }

    const r = data.recipe;
    modalTitle.textContent = r.title;

    const img = document.createElement('img');
    img.src = r.thumbnail;
    img.alt = r.title;
    modalBody.append(img);

    if (data.pantryMatch) {
      const p = document.createElement('p');
      p.textContent = `You have ${data.pantryMatch.matchPercent}% of the ingredients.`;
      p.style.fontWeight = 'bold';
      modalBody.append(p);
    }

    const ul = document.createElement('ul');
    for (const ing of r.ingredients) {
      const li = document.createElement('li');
      li.textContent = `${ing.measure} ${ing.name}`.trim();
      ul.append(li);
    }

    const inst = document.createElement('p');
    inst.style.whiteSpace = 'pre-line';
    inst.textContent = r.instructions || 'No instructions listed.';
    modalBody.append(ul, inst);
  } catch {
    modalTitle.textContent = 'Error';
    modalBody.textContent = 'Could not load recipe.';
  }
}

document.getElementById('refresh-btn').addEventListener('click', loadRecipes);
document.getElementById('modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });

loadDashboard();
loadRecipes();