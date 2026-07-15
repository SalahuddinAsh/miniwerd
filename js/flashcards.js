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
// interactive=true adds data-word-idx + cursor so a click/drag handler can toggle them.
// Consecutive hidden words are grouped under one wrapper element so the underline is a
// single continuous border, instead of relying on adjacent elements' borders touching
// (which browsers render as visually separate segments regardless of spacing/radius).
function renderWordsHtml(text, hiddenIndices, interactive) {
  const words = splitWords(text || '');
  const hiddenSet = new Set(hiddenIndices || []);
  const attrFor = (i) => interactive ? ` data-word-idx="${i}"` : '';
  const spaceFor = (i) => i === words.length - 1 ? '' : ' ';

  let html = '';
  let i = 0;
  while (i < words.length) {
    if (!hiddenSet.has(i)) {
      html += `<span class="word-token"${attrFor(i)}>${escapeHtml(words[i])}</span>${spaceFor(i)}`;
      i++;
      continue;
    }
    let run = '';
    while (i < words.length && hiddenSet.has(i)) {
      run += `<span class="word-token word-hidden-text"${attrFor(i)}>${escapeHtml(words[i])}</span>${spaceFor(i)}`;
      i++;
    }
    html += `<span class="word-hidden-run">${run}</span>`;
  }
  return html;
}

function renderFlashcardsList() {
  const container = document.getElementById('flashcards-list');
  const cards = Flashcards.visibleCards().sort((a, b) =>
    a.surahNumber - b.surahNumber || a.ayahFrom - b.ayahFrom);

  if (cards.length === 0) {
    container.innerHTML = `<div class="empty-state">لا توجد بطاقات بعد. اضغط "+ بطاقة جديدة" لإضافة أول بطاقة.</div>`;
    return;
  }

  let html = '';

  if (Flashcards.groupBy === 'surah') {
    let currentSurah = null;
    for (const c of cards) {
      if (c.surahNumber !== currentSurah) {
        currentSurah = c.surahNumber;
        const s = SURAHS[currentSurah - 1];
        html += `<div class="fc-group-title">${s ? s.nameAr : currentSurah}</div>`;
      }
      html += renderCardHtml(c);
    }
  } else {
    for (const c of cards) html += renderCardHtml(c);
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

function firstNWordsPreview(text, n) {
  const words = splitWords(text);
  const preview = words.slice(0, n).join(' ');
  return words.length > n ? `${preview} …` : preview;
}

function renderCardHtml(c) {
  return `
    <div class="fc-card">
      <div class="fc-actions">
        <button data-fav="${c.id}" class="${c.favorite ? 'active' : ''}" title="مفضلة">${c.favorite ? '★' : '☆'}</button>
        <button data-archive="${c.id}" title="أرشفة">${c.archived ? '📤' : '🗄️'}</button>
        <button data-delete="${c.id}" title="حذف">🗑️</button>
      </div>
      <div class="fc-surah-label">${Flashcards.surahLabel(c)}</div>
      <div class="fc-text">${escapeHtml(firstNWordsPreview(c.text, 4))}</div>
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
