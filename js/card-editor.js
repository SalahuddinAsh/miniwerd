// New-flashcard modal: searchable surah/ayah pickers, full-text ayah search,
// auto-filled text, +/- range stepper, and click/drag-to-blur word tokens.
let ceSelectedSurah = null;
let ceSelectedAyahFrom = null;
let ceSelectedAyahTo = null;
let ceHiddenWords = new Set();
let ceSurahMatches = [];
let ceAyahFromMatches = [];

function ceResetState() {
  ceSelectedSurah = null;
  ceSelectedAyahFrom = null;
  ceSelectedAyahTo = null;
  ceHiddenWords = new Set();
}

function ceOpenResults(el) { el.classList.add('open'); }
function ceCloseResults(el) { el.classList.remove('open'); }

function ceFilterSurahs(query) {
  const q = query.trim();
  if (!q) return SURAHS.slice(0, 30);
  const norm = QuranText.normalizeForSearch(q);
  return SURAHS.filter(s => s.nameAr.includes(q) || QuranText.normalizeForSearch(s.nameAr).includes(norm) || String(s.number) === q)
    .slice(0, 30);
}

function ceFilterAyahNumbers(surahNumber, query) {
  const s = SURAHS[surahNumber - 1];
  if (!s) return [];
  const all = Array.from({ length: s.ayahCount }, (_, i) => i + 1);
  const q = query.trim();
  if (!q) return all.slice(0, 40);
  return all.filter(n => String(n).includes(q)).slice(0, 40);
}

function ceRenderSurahResults() {
  const box = document.getElementById('card-surah-results');
  box.innerHTML = ceSurahMatches.map(s =>
    `<div class="combo-result-item" data-surah-num="${s.number}">${s.number}. ${s.nameAr}</div>`
  ).join('');
  box.querySelectorAll('[data-surah-num]').forEach(el => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      ceSelectSurah(Number(el.dataset.surahNum));
    });
  });
}

function ceSelectSurah(num) {
  const s = SURAHS[num - 1];
  ceSelectedSurah = num;
  ceSelectedAyahFrom = null;
  ceSelectedAyahTo = null;
  document.getElementById('card-surah-search').value = `${num}. ${s.nameAr}`;
  ceCloseResults(document.getElementById('card-surah-results'));

  const fromInput = document.getElementById('card-ayah-from-search');
  fromInput.disabled = false;
  fromInput.value = '';
  ceUpdateRangeStepper();
}

function ceRenderAyahResults() {
  const box = document.getElementById('card-ayah-from-results');
  box.innerHTML = ceAyahFromMatches.map(n => `<div class="combo-result-item" data-ayah-num="${n}">${n}</div>`).join('');
  box.querySelectorAll('[data-ayah-num]').forEach(el => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      ceSelectAyahFrom(Number(el.dataset.ayahNum));
    });
  });
}

function ceSelectAyahFrom(num) {
  document.getElementById('card-ayah-from-search').value = String(num);
  ceCloseResults(document.getElementById('card-ayah-from-results'));
  ceSelectedAyahFrom = num;
  ceSelectedAyahTo = null;
  ceUpdateRangeStepper();
  ceUpdateTextFromSelection();
}

// +/- stepper: extends/shrinks the range by one ayah at a time instead of a second dropdown.
function ceUpdateRangeStepper() {
  const label = document.getElementById('card-ayah-range-label');
  const minusBtn = document.getElementById('card-ayah-minus-btn');
  const plusBtn = document.getElementById('card-ayah-plus-btn');
  const s = ceSelectedSurah ? SURAHS[ceSelectedSurah - 1] : null;

  if (!ceSelectedAyahFrom || !s) {
    label.textContent = '—';
    minusBtn.disabled = true;
    plusBtn.disabled = true;
    return;
  }

  const to = ceSelectedAyahTo || ceSelectedAyahFrom;
  label.textContent = to === ceSelectedAyahFrom
    ? toArabicDigits(ceSelectedAyahFrom)
    : `${toArabicDigits(ceSelectedAyahFrom)} - ${toArabicDigits(to)}`;

  minusBtn.disabled = to <= ceSelectedAyahFrom;
  plusBtn.disabled = to >= s.ayahCount;
}

function ceIncrementRange() {
  const s = SURAHS[ceSelectedSurah - 1];
  const current = ceSelectedAyahTo || ceSelectedAyahFrom;
  if (current >= s.ayahCount) return;
  ceSelectedAyahTo = current + 1;
  ceUpdateRangeStepper();
  ceUpdateTextFromSelection();
}

function ceDecrementRange() {
  const current = ceSelectedAyahTo || ceSelectedAyahFrom;
  if (current <= ceSelectedAyahFrom) return;
  const next = current - 1;
  ceSelectedAyahTo = next === ceSelectedAyahFrom ? null : next;
  ceUpdateRangeStepper();
  ceUpdateTextFromSelection();
}

async function ceUpdateTextFromSelection() {
  if (!ceSelectedSurah || !ceSelectedAyahFrom) return;
  await QuranText.ensureLoaded();
  const text = QuranText.getAyahText(ceSelectedSurah, ceSelectedAyahFrom, ceSelectedAyahTo);
  document.getElementById('card-text').value = text;
  ceHiddenWords = new Set();
  ceRebuildWordPreview();
}

// Press-and-hold on a word then slide across others to hide/show a whole run at once.
let ceWordDragging = false;
let ceWordDragHide = true;   // true = dragging hides words, false = dragging un-hides
let ceWordDragVisited = new Set();

function ceApplyDragToToken(span) {
  const idx = Number(span.dataset.wordIdx);
  if (ceWordDragVisited.has(idx)) return;
  ceWordDragVisited.add(idx);
  if (ceWordDragHide) ceHiddenWords.add(idx); else ceHiddenWords.delete(idx);
  // Re-render so consecutive hidden words regroup under one underline wrapper live.
  ceRebuildWordPreview();
}

function ceRebuildWordPreview() {
  const text = document.getElementById('card-text').value;
  const preview = document.getElementById('card-word-preview');
  preview.innerHTML = renderWordsHtml(text, [...ceHiddenWords], true);
  preview.querySelectorAll('.word-token').forEach(span => {
    span.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ceWordDragging = true;
      ceWordDragVisited = new Set();
      const idx = Number(span.dataset.wordIdx);
      ceWordDragHide = !ceHiddenWords.has(idx);
      ceApplyDragToToken(span);
    });
  });
}

function ceInitWordDragGlobalListeners() {
  const preview = document.getElementById('card-word-preview');
  preview.addEventListener('pointermove', (e) => {
    if (!ceWordDragging) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el.classList && el.classList.contains('word-token') && preview.contains(el)) {
      ceApplyDragToToken(el);
    }
  });
  document.addEventListener('pointerup', () => { ceWordDragging = false; });
  document.addEventListener('pointercancel', () => { ceWordDragging = false; });
}

function ceRenderTextSearchResults(results) {
  const box = document.getElementById('card-text-search-results');
  if (results.length === 0) { box.innerHTML = ''; return; }
  box.innerHTML = results.map(r => {
    const s = SURAHS[r.surahNumber - 1];
    const snippet = r.text.length > 90 ? r.text.slice(0, 90) + '…' : r.text;
    return `<div class="combo-result-item" data-search-surah="${r.surahNumber}" data-search-ayah="${r.ayahNumber}">
      <div>${s ? s.nameAr : r.surahNumber} — ${toArabicDigits(r.ayahNumber)}</div>
      <div class="combo-result-snippet">${escapeHtml(snippet)}</div>
    </div>`;
  }).join('');
  box.querySelectorAll('[data-search-surah]').forEach(el => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      ceSelectFromTextSearch(Number(el.dataset.searchSurah), Number(el.dataset.searchAyah));
    });
  });
}

function ceSelectFromTextSearch(surahNumber, ayahNumber) {
  ceSelectedSurah = surahNumber;
  ceSelectedAyahFrom = ayahNumber;
  ceSelectedAyahTo = null;

  const s = SURAHS[surahNumber - 1];
  document.getElementById('card-surah-search').value = `${surahNumber}. ${s.nameAr}`;
  const fromInput = document.getElementById('card-ayah-from-search');
  fromInput.disabled = false;
  fromInput.value = String(ayahNumber);
  ceUpdateRangeStepper();

  const text = QuranText.getAyahText(surahNumber, ayahNumber, null);
  document.getElementById('card-text').value = text;
  ceHiddenWords = new Set();
  ceRebuildWordPreview();

  document.getElementById('card-text-search').value = '';
  document.getElementById('card-text-search-results').innerHTML = '';
  ceSetMode('browse');
}

function ceSetMode(mode) {
  document.querySelectorAll('#card-mode-segmented .seg-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.mode === mode));
  document.getElementById('card-browse-mode').style.display = mode === 'browse' ? '' : 'none';
  document.getElementById('card-search-mode').style.display = mode === 'search' ? '' : 'none';
}

function ceDebounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function initCardEditor() {
  const surahInput = document.getElementById('card-surah-search');
  const surahResults = document.getElementById('card-surah-results');
  const fromInput = document.getElementById('card-ayah-from-search');
  const fromResults = document.getElementById('card-ayah-from-results');
  const textArea = document.getElementById('card-text');
  const textSearchInput = document.getElementById('card-text-search');

  ceInitWordDragGlobalListeners();

  document.getElementById('new-card-btn').addEventListener('click', () => {
    ceResetState();
    surahInput.value = '';
    fromInput.value = '';
    fromInput.disabled = true;
    textArea.value = '';
    textSearchInput.value = '';
    document.getElementById('card-text-search-results').innerHTML = '';
    document.getElementById('card-word-preview').innerHTML = '';
    ceUpdateRangeStepper();
    ceSetMode('search');
    QuranText.ensureLoaded().catch(() => showToast('تعذر تحميل بيانات نص القرآن'));
    openModal('card-modal');
    textSearchInput.focus();
  });

  document.querySelectorAll('#card-mode-segmented .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => ceSetMode(btn.dataset.mode));
  });

  surahInput.addEventListener('input', () => {
    ceSurahMatches = ceFilterSurahs(surahInput.value);
    ceRenderSurahResults();
    ceOpenResults(surahResults);
  });
  surahInput.addEventListener('focus', () => {
    ceSurahMatches = ceFilterSurahs(surahInput.value);
    ceRenderSurahResults();
    ceOpenResults(surahResults);
  });
  surahInput.addEventListener('blur', () => setTimeout(() => ceCloseResults(surahResults), 150));

  fromInput.addEventListener('input', () => {
    if (!ceSelectedSurah) return;
    ceAyahFromMatches = ceFilterAyahNumbers(ceSelectedSurah, fromInput.value);
    ceRenderAyahResults();
    ceOpenResults(fromResults);
  });
  fromInput.addEventListener('focus', () => {
    if (!ceSelectedSurah) return;
    ceAyahFromMatches = ceFilterAyahNumbers(ceSelectedSurah, fromInput.value);
    ceRenderAyahResults();
    ceOpenResults(fromResults);
  });
  fromInput.addEventListener('blur', () => setTimeout(() => ceCloseResults(fromResults), 150));

  document.getElementById('card-ayah-plus-btn').addEventListener('click', ceIncrementRange);
  document.getElementById('card-ayah-minus-btn').addEventListener('click', ceDecrementRange);

  const runTextSearch = ceDebounce(async () => {
    const q = textSearchInput.value.trim();
    if (q.length < 2) { document.getElementById('card-text-search-results').innerHTML = ''; return; }
    await QuranText.ensureLoaded();
    ceRenderTextSearchResults(QuranText.search(q, 30));
  }, 200);
  textSearchInput.addEventListener('input', runTextSearch);

  document.getElementById('card-save-btn').addEventListener('click', () => {
    const text = textArea.value.trim();
    if (!ceSelectedSurah) { showToast('يرجى اختيار السورة'); return; }
    if (!ceSelectedAyahFrom) { showToast('يرجى اختيار رقم الآية'); return; }
    if (!text) { showToast('يرجى إدخال نص الآية'); return; }

    Flashcards.add({
      surahNumber: ceSelectedSurah,
      ayahFrom: ceSelectedAyahFrom,
      ayahTo: ceSelectedAyahTo,
      text,
      hiddenWords: [...ceHiddenWords]
    });
    closeModal('card-modal');
    renderFlashcardsList();
    showToast('تم حفظ البطاقة');
  });
}
