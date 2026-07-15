// Flashcard CRUD + list rendering. Card shape:
// { id, surahNumber, ayahFrom, ayahTo, text, hiddenWords, favorite, archived }
const Flashcards = {
  filter: 'all',   // all | favorite | archived
  groupBy: 'surah', // surah | none

  all() { return Store.getFlashcards(); },

  add({ surahNumber, ayahFrom, ayahTo, text, hiddenWords }) {
    const cards = Store.getFlashcards();
    cards.push({
      id: newId(),
      surahNumber,
      ayahFrom,
      ayahTo: ayahTo || ayahFrom,
      text: text.trim(),
      hiddenWords: hiddenWords || [],
      favorite: false,
      archived: false
    });
    Store.saveFlashcards(cards);
  },

  remove(id) {
    Store.saveFlashcards(Store.getFlashcards().filter(c => c.id !== id));
    const weights = Store.getCardWeights();
    delete weights[id];
    Store.saveCardWeights(weights);
  },

  toggleFavorite(id) {
    const cards = Store.getFlashcards();
    const c = cards.find(x => x.id === id);
    if (c) { c.favorite = !c.favorite; Store.saveFlashcards(cards); }
  },

  toggleArchived(id) {
    const cards = Store.getFlashcards();
    const c = cards.find(x => x.id === id);
    if (c) { c.archived = !c.archived; Store.saveFlashcards(cards); }
  },

  visibleCards() {
    const cards = Store.getFlashcards();
    switch (Flashcards.filter) {
      case 'favorite': return cards.filter(c => c.favorite && !c.archived);
      case 'archived': return cards.filter(c => c.archived);
      default: return cards.filter(c => !c.archived);
    }
  },

  surahLabel(card) {
    const s = SURAHS[card.surahNumber - 1];
    const name = s ? s.nameAr : card.surahNumber;
    if (card.ayahTo && card.ayahTo !== card.ayahFrom) {
      return `${name} ${toArabicDigits(card.ayahFrom)}-${toArabicDigits(card.ayahTo)}`;
    }
    return `${name} ${toArabicDigits(card.ayahFrom)}`;
  }
};

function splitWords(text) {
  return text.split(/\s+/).filter(Boolean);
}

// Renders `text` as word spans; indices in hiddenIndices are blanked (underline).
// interactive=true adds data-word-idx + cursor so a click handler can toggle them.
function renderWordsHtml(text, hiddenIndices, interactive) {
  const words = splitWords(text || '');
  const hiddenSet = new Set(hiddenIndices || []);
  return words.map((w, i) => {
    const hidden = hiddenSet.has(i);
    const cls = 'word-token' + (hidden ? ' word-hidden' : '');
    const attr = interactive ? ` data-word-idx="${i}"` : '';
    return `<span class="${cls}"${attr}>${escapeHtml(w)}</span>`;
  }).join(' ');
}

function renderFlashcardsList() {
  const container = document.getElementById('flashcards-list');
  const cards = Flashcards.visibleCards().sort((a, b) =>
    a.surahNumber - b.surahNumber || a.ayahFrom - b.ayahFrom);

  if (cards.length === 0) {
    container.innerHTML = `<div class="empty-state">لا توجد بطاقات بعد. اضغط "+ بطاقة جديدة" لإضافة أول بطاقة.</div>`;
    return;
  }

  const weights = Store.getCardWeights();
  let html = '';

  if (Flashcards.groupBy === 'surah') {
    let currentSurah = null;
    for (const c of cards) {
      if (c.surahNumber !== currentSurah) {
        currentSurah = c.surahNumber;
        const s = SURAHS[currentSurah - 1];
        html += `<div class="fc-group-title">${s ? s.nameAr : currentSurah}</div>`;
      }
      html += renderCardHtml(c, weights);
    }
  } else {
    for (const c of cards) html += renderCardHtml(c, weights);
  }

  container.innerHTML = html;

  container.querySelectorAll('[data-fav]').forEach(btn =>
    btn.addEventListener('click', () => { Flashcards.toggleFavorite(btn.dataset.fav); renderFlashcardsList(); }));
  container.querySelectorAll('[data-archive]').forEach(btn =>
    btn.addEventListener('click', () => { Flashcards.toggleArchived(btn.dataset.archive); renderFlashcardsList(); }));
  container.querySelectorAll('[data-delete]').forEach(btn =>
    btn.addEventListener('click', () => {
      if (confirm('حذف هذه البطاقة نهائياً؟')) { Flashcards.remove(btn.dataset.delete); renderFlashcardsList(); }
    }));
}

function renderCardHtml(c, weights) {
  const w = weights[c.id] ?? 1.0;
  return `
    <div class="fc-card">
      <div class="fc-card-top">
        <span class="fc-surah-label">${Flashcards.surahLabel(c)}</span>
        <div class="fc-actions">
          <button data-fav="${c.id}" class="${c.favorite ? 'active' : ''}" title="مفضلة">${c.favorite ? '★' : '☆'}</button>
          <button data-archive="${c.id}" title="أرشفة">${c.archived ? '📤' : '🗄️'}</button>
          <button data-delete="${c.id}" title="حذف">🗑️</button>
        </div>
      </div>
      <div class="fc-text">${renderWordsHtml(c.text, c.hiddenWords, false)}</div>
      <div class="fc-weight">وزن المراجعة: ${w.toFixed(2)}</div>
    </div>`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function initFlashcardsFilters() {
  document.querySelectorAll('#cards-filter-segmented .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#cards-filter-segmented .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      Flashcards.filter = btn.dataset.filter;
      renderFlashcardsList();
    });
  });
  document.querySelectorAll('#cards-groupby-segmented .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#cards-groupby-segmented .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      Flashcards.groupBy = btn.dataset.group;
      renderFlashcardsList();
    });
  });
}
