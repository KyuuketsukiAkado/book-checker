(() => {
  const STORAGE_KEY = 'king-tracker-v1';

  const state = {
    books: {},
    filter: 'all',
    sort: 'year',
    query: ''
  };

  const TYPE_LABEL = { novel: 'роман', collection: 'сборник', nonfiction: 'нон-фикшн' };
  const STATUS_LABEL = { unread: 'Не читал', reading: 'Читаю', read: 'Прочитал' };

  const grid = document.getElementById('grid');
  const empty = document.getElementById('empty');
  const searchInput = document.getElementById('search');
  const sortSelect = document.getElementById('sort');
  const filtersEl = document.getElementById('filters');

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') state.books = parsed;
      }
    } catch (e) {
      console.warn('Не удалось загрузить прогресс', e);
    }
  }

  function serialize() {
    const clean = {};
    Object.keys(state.books).forEach(id => {
      const e = state.books[id];
      if (e && (e.status !== 'unread' || e.liked || e.times > 0)) clean[id] = e;
    });
    return clean;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize()));
    } catch (e) {
      console.warn('Не удалось сохранить прогресс', e);
    }
  }

  function entry(id) {
    if (!state.books[id]) state.books[id] = { status: 'unread', liked: false, times: 0 };
    const e = state.books[id];
    if (typeof e.times !== 'number' || e.times < 0) e.times = 0;
    return e;
  }

  function normalize(str) {
    return String(str).toLowerCase().replace(/ё/g, 'е').trim();
  }

  function visibleBooks() {
    const q = normalize(state.query);
    let list = BOOKS.filter(b => {
      if (q) {
        const hay = normalize(b.ru + ' ' + b.orig + ' ' + b.year + ' ' + (b.alias || ''));
        if (!hay.includes(q)) return false;
      }
      const e = entry(b.id);
      switch (state.filter) {
        case 'read': return e.status === 'read';
        case 'unread': return e.status !== 'read';
        case 'reading': return e.status === 'reading';
        case 'liked': return e.liked;
        default: return true;
      }
    });

    list.sort((a, b) => {
      switch (state.sort) {
        case 'year-desc': return b.year - a.year;
        case 'title': return a.ru.localeCompare(b.ru, 'ru');
        case 'reads': {
          const d = entry(b.id).times - entry(a.id).times;
          return d !== 0 ? d : a.year - b.year;
        }
        default: return a.year - b.year;
      }
    });
    return list;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function cardHTML(b) {
    const e = entry(b.id);
    const statuses = ['unread', 'reading', 'read']
      .map(s => `<button class="seg ${e.status === s ? 'is-active' : ''}" data-act="status" data-status="${s}" aria-pressed="${e.status === s}">${STATUS_LABEL[s]}</button>`)
      .join('');

    return `
      <article class="card ${e.status === 'read' ? 'is-read' : ''} ${e.liked ? 'is-liked' : ''}" data-id="${b.id}">
        <div class="card-head">
          <span class="year">${b.year}</span>
          <button class="like" data-act="like" aria-label="Понравилась" aria-pressed="${e.liked}">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M12 21s-7.5-4.7-9.5-9A5.3 5.3 0 0 1 12 6.5 5.3 5.3 0 0 1 21.5 12c-2 4.3-9.5 9-9.5 9z"/>
            </svg>
          </button>
        </div>
        <h2 class="title">${esc(b.ru)}</h2>
        <p class="orig">${esc(b.orig)}</p>
        ${b.alias ? `<p class="alias">${esc(b.alias)}</p>` : ''}
        <span class="badge">${TYPE_LABEL[b.type] || b.type}</span>
        <div class="segmented" role="group" aria-label="Статус чтения">${statuses}</div>
        <div class="counter">
          <span class="counter-label">Прочитано раз</span>
          <div class="counter-controls">
            <button data-act="dec" aria-label="Уменьшить">−</button>
            <span class="count" data-count>${e.times}</span>
            <button data-act="inc" aria-label="Увеличить">+</button>
          </div>
        </div>
      </article>`;
  }

  function render() {
    const list = visibleBooks();
    grid.innerHTML = list.map(cardHTML).join('');
    empty.hidden = list.length > 0;
    updateStats();
  }

  function updateCard(id) {
    const el = grid.querySelector(`.card[data-id="${id}"]`);
    if (!el) { updateStats(); return; }
    const e = entry(id);
    el.classList.toggle('is-read', e.status === 'read');
    el.classList.toggle('is-liked', e.liked);
    el.querySelectorAll('.seg').forEach(btn => {
      const active = btn.dataset.status === e.status;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    el.querySelector('.like').setAttribute('aria-pressed', String(e.liked));
    el.querySelector('[data-count]').textContent = e.times;
    updateStats();
  }

  function updateStats() {
    let read = 0, liked = 0, times = 0;
    BOOKS.forEach(b => {
      const e = entry(b.id);
      if (e.status === 'read') read++;
      if (e.liked) liked++;
      if (e.status === 'read') times += e.times;
    });
    document.getElementById('statRead').textContent = read;
    document.getElementById('statLiked').textContent = liked;
    document.getElementById('statReads').textContent = times;
    document.getElementById('statTotal').textContent = BOOKS.length;

    const pct = Math.round((read / BOOKS.length) * 100);
    document.getElementById('progressFill').style.width = pct + '%';
    document.getElementById('progressText').textContent = `${read} из ${BOOKS.length} книг · ${pct}%`;
  }

  function setStatus(id, status) {
    const e = entry(id);
    e.status = status;
    if (status === 'read') {
      if (e.times < 1) e.times = 1;
    } else if (status === 'unread') {
      e.times = 0;
      e.liked = false;
    }
    save();
    updateCard(id);
  }

  grid.addEventListener('click', ev => {
    const card = ev.target.closest('.card');
    if (!card) return;
    const id = card.dataset.id;
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const e = entry(id);

    switch (btn.dataset.act) {
      case 'status':
        setStatus(id, btn.dataset.status);
        break;
      case 'like':
        e.liked = !e.liked;
        if (e.liked) {
          e.status = 'read';
          if (e.times < 1) e.times = 1;
        }
        save();
        updateCard(id);
        break;
      case 'inc':
        e.times = Math.min(999, e.times + 1);
        e.status = 'read';
        save();
        updateCard(id);
        break;
      case 'dec':
        e.times = Math.max(0, e.times - 1);
        if (e.times === 0) {
          e.status = 'unread';
          e.liked = false;
        }
        save();
        updateCard(id);
        break;
    }
  });

  filtersEl.addEventListener('click', ev => {
    const btn = ev.target.closest('.filter-btn');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    filtersEl.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = searchInput.value;
      render();
    }, 120);
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    render();
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    if (!confirm('Точно сбросить весь прогресс? Это действие нельзя отменить.')) return;
    state.books = {};
    save();
    render();
  });

  const exportBtn = document.getElementById('exportBtn');
  if (exportBtn) exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(serialize(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'king-tracker.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  const importInput = document.getElementById('importInput');
  const importBtn = document.getElementById('importBtn');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (data && typeof data === 'object') {
          state.books = data;
          save();
          render();
        }
      } catch (err) {
        alert('Не удалось прочитать файл прогресса.');
      }
      importInput.value = '';
    });
  }

  load();
  render();
})();
