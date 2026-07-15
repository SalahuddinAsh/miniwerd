// localStorage-backed data layer. All state lives under a handful of namespaced keys
// so export/import can bundle everything into one JSON backup file.
const STORAGE_KEYS = {
  flashcards: 'miniwerd.flashcards',
  cardWeights: 'miniwerd.cardWeights',
  quizTestedDates: 'miniwerd.quizTestedDates',
  tracker: 'miniwerd.tracker'
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse', key, e);
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayDateOnly() {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}

function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const Store = {
  getFlashcards() { return loadJson(STORAGE_KEYS.flashcards, []); },
  saveFlashcards(cards) { saveJson(STORAGE_KEYS.flashcards, cards); },

  getCardWeights() { return loadJson(STORAGE_KEYS.cardWeights, {}); },
  saveCardWeights(weights) { saveJson(STORAGE_KEYS.cardWeights, weights); },

  getQuizTestedDates() { return loadJson(STORAGE_KEYS.quizTestedDates, []); },
  saveQuizTestedDates(dates) { saveJson(STORAGE_KEYS.quizTestedDates, dates); },

  getTracker() {
    return loadJson(STORAGE_KEYS.tracker, {
      config: {
        goalFromSurah: 1,
        goalToSurah: 114,
        startDate: null,
        durationDays: null,
        targetSurahs: [],
        targetJuzs: []
      },
      log: [],
      rounds: []
    });
  },
  saveTracker(tracker) { saveJson(STORAGE_KEYS.tracker, tracker); },

  markQuizTestedToday() {
    const dates = new Set(Store.getQuizTestedDates());
    dates.add(dateKey(todayDateOnly()));
    Store.saveQuizTestedDates([...dates].sort());
  },

  exportAll() {
    return {
      schema: 'miniwerd/v1',
      exportedAt: new Date().toISOString(),
      flashcards: Store.getFlashcards(),
      cardWeights: Store.getCardWeights(),
      quizTestedDates: Store.getQuizTestedDates(),
      tracker: Store.getTracker()
    };
  },

  importAll(data) {
    if (data.flashcards) Store.saveFlashcards(data.flashcards);
    if (data.cardWeights) Store.saveCardWeights(data.cardWeights);
    if (data.quizTestedDates) Store.saveQuizTestedDates(data.quizTestedDates);
    if (data.tracker) Store.saveTracker(data.tracker);
  }
};

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), 2200);
}

function newId() {
  return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}
