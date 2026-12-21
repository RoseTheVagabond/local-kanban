const boardEl = document.getElementById('board');
let dragId = null; // id of the card currently being dragged

// Small helper around fetch: JSON in, JSON out, throw on HTTP errors
async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}`);
  return res.status === 204 ? null : res.json();
}

// Simple approach: after every change, re-fetch the board and redraw everything.
// The database stays the single source of truth.
async function load() {
  const board = await api('/api/board');
  boardEl.replaceChildren(...board.map(renderColumn));
}

function renderColumn(col) {
  const el = document.createElement('div');
  el.className = 'column';

  const h2 = document.createElement('h2');
  h2.textContent = col.name;          // textContent (not innerHTML) => no XSS from card titles
  el.append(h2);

  const list = document.createElement('div');
  list.className = 'cards';
  col.cards.forEach((c) => list.append(renderCard(c)));
  el.append(list);

  // A drop target needs dragover to call preventDefault(), otherwise "drop" never fires
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); });
  el.addEventListener('drop', async (e) => {
    e.preventDefault();
    el.classList.remove('over');
    if (dragId === null) return;
    // New index = number of cards (other than the dragged one) whose midpoint is above the cursor
    const others = [...list.querySelectorAll('.card:not(.dragging)')];
    const position = others.filter((c) => {
      const r = c.getBoundingClientRect();
      return e.clientY > r.top + r.height / 2;
    }).length;
    await api(`/api/cards/${dragId}/move`, 'PUT', { column_id: col.id, position });
    load();
  });

  const form = document.createElement('form');
  form.className = 'add';
  form.innerHTML = '<input placeholder="New card…" required><button>Add</button>'; // static markup only
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input');
    await api('/api/cards', 'POST', { column_id: col.id, title: input.value });
    load();
  });
  el.append(form);
  return el;
}

function renderCard(card) {
  const el = document.createElement('div');
  el.className = 'card';
  el.draggable = true;
  el.addEventListener('dragstart', () => { dragId = card.id; el.classList.add('dragging'); });
  el.addEventListener('dragend', () => { dragId = null; el.classList.remove('dragging'); });

  const title = document.createElement('span');
  title.textContent = card.title;
  // Double-click the title to edit it inline; Enter or blur saves, Escape cancels
  title.addEventListener('dblclick', () => {
    const input = document.createElement('input');
    input.value = card.title;
    let done = false;
    const finish = async (save) => {
      if (done) return;
      done = true;
      if (save && input.value.trim() && input.value !== card.title) {
        await api(`/api/cards/${card.id}`, 'PATCH', { title: input.value.trim() });
      }
      load();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
    el.draggable = false;               // otherwise you can't select text inside the input
    title.replaceWith(input);
    input.focus();
  });
  const del = document.createElement('button');
  del.textContent = '✕';
  del.title = 'Delete';
  del.addEventListener('click', async () => { await api(`/api/cards/${card.id}`, 'DELETE'); load(); });
  el.append(title, del);
  return el;
}

load();
