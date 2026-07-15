// New-flashcard modal: searchable surah/ayah pickers, full-text ayah search,
// auto-filled text, and click-to-blur word tokens (word-hiding memorization aid).
let ceSelectedSurah = null;
let ceSelectedAyahFrom = null;
let ceSelectedAyahTo = null;
let ceHiddenWords = new Set();
let ceSurahMatches = [];
let ceAyahFromMatches = [];
let ceAyahToMatches = [];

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
  const toInput = document.getElementById('card-ayah-to-search');
  fromInput.disabled = false;
  toInput.disabled = false;
  fromInput.value = '';
  toInput.value = '';
}

function ceRenderAyahResults(which) {
  const matches = which === 'from' ? ceAyahFromMatches : ceAyahToMatches;
  const box = document.getElementById(`card-ayah-${which}-results`);
  box.innerHTML = matches.map(n => `<div class="combo-result-item" data-ayah-num="${n}">${n}</div>`).join('');
  box.querySelectorAll('[data-ayah-num]').forEach(el => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      ceSelectAyah(which, Number(el.dataset.ayahNum));
    });
  });
}

function ceSelectAyah(which, num) {
  const input = document.getElementById(`card-ayah-${which}-search`);
  input.value = String(num);
  ceCloseResults(document.getElementById(`card-ayah-${which}-results`));
  if (which === 'from') ceSelectedAyahFrom = num; else ceSelectedAyahTo = num;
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

function ceRebuildWordPreview() {
  const text = document.getElementById('card-text').value;
  const preview = document.getElementById('card-word-preview');
  preview.innerHTML = renderWordsHtml(text, [...ceHiddenWords], true);
  preview.querySelectorAll('.word-token').forEach(span => {
    span.addEventListener('click', () => {
      const idx = Number(span.dataset.wordIdx);
      if (ceHiddenWords.has(idx)) { ceHiddenWords.delete(idx); span.classList.remove('word-hidden'); }
      else { ceHiddenWords.add(idx); span.classList.add('word-hidden'); }
    });
  });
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
  const toInput = document.getElementById('card-ayah-to-search');
  fromInput.disabled = false;
  toInput.disabled = false;
  fromInput.value = String(ayahNumber);
  toInput.value = '';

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
  const toInput = document.getElementById('card-ayah-to-search');
  const toResults = document.getElementById('card-ayah-to-results');
  const textArea = document.getElementById('card-text');
  const textSearchInput = document.getElementById('card-text-search');

  document.getElementById('new-card-btn').addEventListener('click', () => {
    ceResetState();
    surahInput.value = '';
    fromInput.value = '';
    toInput.value = '';
    fromInput.disabled = true;
    toInput.disabled = true;
    textArea.value = '';
    textSearchInput.value = '';
    document.getElementById('card-text-search-results').innerHTML = '';
    document.getElementById('card-word-preview').innerHTML = '';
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
    ceRenderAyahResults('from');
    ceOpenResults(fromResults);
  });
  fromInput.addEventListener('focus', () => {
    if (!ceSelectedSurah) return;
    ceAyahFromMatches = ceFilterAyahNumbers(ceSelectedSurah, fromInput.value);
    ceRenderAyahResults('from');
    ceOpenResults(fromResults);
  });
  fromInput.addEventListener('blur', () => setTimeout(() => ceCloseResults(fromResults), 150));

  toInput.addEventListener('input', () => {
    if (!ceSelectedSurah) return;
    ceAyahToMatches = ceFilterAyahNumbers(ceSelectedSurah, toInput.value);
    ceRenderAyahResults('to');
    ceOpenResults(toResults);
  });
  toInput.addEventListener('focus', () => {
    if (!ceSelectedSurah) return;
    ceAyahToMatches = ceFilterAyahNumbers(ceSelectedSurah, toInput.value);
    ceRenderAyahResults('to');
    ceOpenResults(toResults);
  });
  toInput.addEventListener('blur', () => setTimeout(() => ceCloseResults(toResults), 150));

  textArea.addEventListener('input', () => {
    ceHiddenWords = new Set();
    ceRebuildWordPreview();
  });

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
    if (ceSelectedAyahTo && ceSelectedAyahTo < ceSelectedAyahFrom) {
      showToast('آية النهاية يجب أن تكون بعد آية البداية');
      return;
    }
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
