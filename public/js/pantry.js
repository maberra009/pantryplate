let editingId = null;

const form = document.getElementById('pantry-form');
const modal = document.getElementById('recipe-modal');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');

function resetForm() {
  editingId = null;
  form.reset();
  document.getElementById('qty').value = 1;
  document.getElementById('unit').value = 'pcs';
  document.getElementById('category').value = 'Pantry Staples';
  document.getElementById('form-title').textContent = 'Add Item';
  document.getElementById('submit-btn').textContent = 'Add Item';
  document.getElementById('cancel-btn').style.display = 'none';
}

function editItem(item) {
  editingId = item.id;
  document.getElementById('name').value = item.name;
  document.getElementById('qty').value = item.quantity;
  document.getElementById('unit').value = item.unit;
  document.getElementById('category').value = item.category;
  document.getElementById('expiry').value = item.expiry_date || '';
  document.getElementById('form-title').textContent = 'Edit Item';
  document.getElementById('submit-btn').textContent = 'Save';
  document.getElementById('cancel-btn').style.display = 'inline-block';
}

async function loadPantry() {
  const listEl = document.getElementById('pantry-list');
  const q = document.getElementById('filter').value.trim();
  const url = q ? `/api/pantry?search=${encodeURIComponent(q)}` : '/api/pantry';

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) {
      listEl.textContent = data.error || 'Could not load pantry.';
      return;
    }

    const items = data.items || [];
    listEl.innerHTML = '';
    if (items.length === 0) {
      listEl.textContent = 'No items yet.';
      return;
    }

    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'pantry-item';

      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.name;
      info.append(title);

      if (item.expiry_status === 'expired' || item.expiry_status === 'expiring_soon') {
        const badge = document.createElement('span');
        badge.className = item.expiry_status === 'expired' ? 'badge expired' : 'badge soon';
        badge.textContent = item.expiry_status === 'expired' ? 'Expired' : 'Soon';
        info.append(badge);
      }

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = `${item.quantity} ${item.unit} · ${item.category}${item.expiry_date ? ` · Exp ${item.expiry_date}` : ''}`;
      info.append(meta);

      const btns = document.createElement('div');
      btns.className = 'inline';

      const findBtn = document.createElement('button');
      findBtn.className = 'btn-muted btn-sm';
      findBtn.textContent = 'Recipes';
      findBtn.addEventListener('click', () => {
        document.getElementById('search-input').value = item.name;
        searchRecipes();
      });

      const editBtn = document.createElement('button');
      editBtn.className = 'btn-muted btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => editItem(item));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-red btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        await fetch(`/api/pantry/${item.id}`, { method: 'DELETE' });
        if (editingId === item.id) resetForm();
        loadPantry();
      });

      btns.append(findBtn, editBtn, delBtn);
      row.append(info, btns);
      listEl.append(row);
    }
  } catch {
    listEl.textContent = 'Could not load pantry.';
  }
}

async function saveItem(e) {
  e.preventDefault();
  const payload = {
    name: document.getElementById('name').value.trim(),
    quantity: Number(document.getElementById('qty').value),
    unit: document.getElementById('unit').value.trim() || 'pcs',
    category: document.getElementById('category').value,
    expiry_date: document.getElementById('expiry').value || null
  };

  const res = await fetch(editingId ? `/api/pantry/${editingId}` : '/api/pantry', {
    method: editingId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const err = await res.json();
    alert(err.error || 'Could not save item.');
    return;
  }
  resetForm();
  loadPantry();
}

async function searchRecipes() {
  const results = document.getElementById('recipe-results');
  const ingredient = document.getElementById('search-input').value.trim();
  if (!ingredient) return;

  results.textContent = 'Searching...';
  try {
    const res = await fetch(`/api/recipes/search?ingredient=${encodeURIComponent(ingredient)}`);
    const data = await res.json();
    const recipes = data.recipes || [];
    results.innerHTML = '';

    if (recipes.length === 0) {
      results.textContent = 'No recipes found.';
      return;
    }

    for (const r of recipes) {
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
      results.append(card);
    }
  } catch {
    results.textContent = 'Search failed.';
  }
}

function addList(heading, items) {
  const h3 = document.createElement('h3');
  h3.textContent = heading;
  const ul = document.createElement('ul');
  for (const ing of items) {
    const li = document.createElement('li');
    li.textContent = `${ing.measure} ${ing.name}`.trim();
    ul.append(li);
  }
  modalBody.append(h3, ul);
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
      addList('Have', data.pantryMatch.matched);
      addList('Need to Buy', data.pantryMatch.missing);
    }

    const today = new Date().toISOString().slice(0, 10);
    const planForm = document.createElement('form');
    planForm.className = 'card';
    planForm.style.background = '#f5f7f5';
    planForm.innerHTML = `
      <strong>Add to Meal Plan</strong>
      <div class="inline" style="margin-top: 6px;">
        <input type="date" value="${today}" required>
        <select>
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner" selected>Dinner</option>
        </select>
        <button type="submit" class="btn-sm">Add</button>
      </div>
    `;
    planForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveRes = await fetch('/api/meal-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_date: planForm.querySelector('input').value,
          meal_slot: planForm.querySelector('select').value,
          recipe_id: r.id,
          recipe_title: r.title,
          recipe_thumb: r.thumbnail,
          ingredients_json: r.ingredients
        })
      });
      alert(saveRes.ok ? `Added "${r.title}" to your planner.` : 'Could not add meal.');
    });
    modalBody.append(planForm);

    const inst = document.createElement('p');
    inst.style.whiteSpace = 'pre-line';
    inst.textContent = r.instructions || 'No instructions listed.';
    modalBody.append(inst);
  } catch {
    modalTitle.textContent = 'Error';
    modalBody.textContent = 'Could not load recipe.';
  }
}

form.addEventListener('submit', saveItem);
document.getElementById('cancel-btn').addEventListener('click', resetForm);
document.getElementById('filter').addEventListener('input', loadPantry);
document.getElementById('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  searchRecipes();
});
document.getElementById('modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });

loadPantry();
searchRecipes();