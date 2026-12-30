/* CINEMIX — Stage 3 foundation
   Loads data/catalogue.json into IndexedDB on first run, then reads from
   IndexedDB on every later run. Renders a searchable, filterable grid plus
   a title detail modal. No external API calls, no network dependency after
   first load.
*/

const DB_NAME = 'cinemix';
const DB_VERSION = 1;
const STORE_NAME = 'titles';

let db = null;
let allTitles = [];
let currentLang = 'en';

// ---------- IndexedDB helpers ----------

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}

function getAllFromStore() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function putAll(titles) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    titles.forEach((t) => store.put(t));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Data loading ----------

async function loadCatalogue() {
  db = await openDB();
  let stored = [];
  try {
    stored = await getAllFromStore();
  } catch (err) {
    console.error('IndexedDB read failed, falling back to seed file only.', err);
  }

  if (stored.length > 0) {
    allTitles = stored;
    return;
  }

  // First run: seed from the JSON file, then write into IndexedDB.
  try {
    const res = await fetch('data/catalogue.json');
    if (!res.ok) throw new Error('Could not fetch catalogue.json');
    const json = await res.json();
    allTitles = json.titles || [];
    await putAll(allTitles);
  } catch (err) {
    console.error('Seed load failed:', err);
    allTitles = [];
    showEmptyState(true);
  }
}

// ---------- Rendering ----------

function pickText(field) {
  if (!field) return '';
  return field[currentLang] || field.en || '';
}

function posterSrc(title) {
  if (title.poster && title.poster.ref) return title.poster.ref;
  return 'assets/posters/placeholder.svg';
}

function renderFeatured(title) {
  const section = document.getElementById('featured');
  if (!title) { section.hidden = true; return; }
  section.hidden = false;
  document.getElementById('featured-img').src = posterSrc(title);
  document.getElementById('featured-img').alt = pickText(title.titles);
  document.getElementById('featured-title').textContent = pickText(title.titles);
  document.getElementById('featured-meta').textContent =
    `${title.year || ''} · ${(title.genres || []).join(', ')}`;
  document.getElementById('featured-desc').textContent = pickText(title.description);
}

function renderGrid(titles) {
  const grid = document.getElementById('catalogue-grid');
  grid.innerHTML = '';
  showEmptyState(titles.length === 0);

  titles.forEach((title) => {
    const card = document.createElement('button');
    card.className = 'title-card';
    card.setAttribute('type', 'button');
    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${posterSrc(title)}" alt="${pickText(title.titles)}" loading="lazy">
      </div>
      <div class="card-info">
        <p class="card-title">${pickText(title.titles)}</p>
        <p class="card-year">${title.year || ''}</p>
      </div>
    `;
    card.addEventListener('click', () => openModal(title));
    grid.appendChild(card);
  });
}

function showEmptyState(show) {
  document.getElementById('empty-state').hidden = !show;
}

function applyLanguageDirection() {
  const rtl = currentLang === 'ku_sorani';
  document.body.dir = rtl ? 'rtl' : 'ltr';
}

// ---------- Modal ----------

function openModal(title) {
  document.getElementById('modal-img').src = posterSrc(title);
  document.getElementById('modal-img').alt = pickText(title.titles);
  document.getElementById('modal-title').textContent = pickText(title.titles);
  document.getElementById('modal-meta').textContent =
    `${title.year || ''} · ${(title.genres || []).join(', ')}`;
  document.getElementById('modal-desc').textContent = pickText(title.description);

  const castList = (title.cast || [])
    .map((c) => `${c.name}${c.role ? ' as ' + c.role : ''}`)
    .join(', ');
  document.getElementById('modal-cast').textContent = castList ? `Cast: ${castList}` : '';

  document.getElementById('detail-modal').hidden = false;
}

function closeModal() {
  document.getElementById('detail-modal').hidden = true;
}

// ---------- Search ----------

function filterTitles(query) {
  const q = query.trim().toLowerCase();
  if (!q) return allTitles;
  return allTitles.filter((t) => {
    const haystack = [
      t.titles?.en, t.titles?.ku_sorani, t.titles?.ku_kurmanji, t.titles?.original,
      ...(t.genres || []),
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

// ---------- Init ----------

async function init() {
  await loadCatalogue();

  if (allTitles.length > 0) {
    renderFeatured(allTitles[0]);
  }
  renderGrid(allTitles);

  document.getElementById('search-input').addEventListener('input', (e) => {
    renderGrid(filterTitles(e.target.value));
  });

  document.getElementById('lang-select').addEventListener('change', (e) => {
    currentLang = e.target.value;
    applyLanguageDirection();
    renderGrid(filterTitles(document.getElementById('search-input').value));
    if (allTitles.length > 0) renderFeatured(allTitles[0]);
  });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-backdrop').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

init();
