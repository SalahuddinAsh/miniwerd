// Lazy-loaded full Quran text (all 6236 ayahs), extracted from the werd Flutter app's
// custom_pkgs/quran_library/assets/jsons/quranV4.json.gz. data/quran-text.json shape:
// [[surahNumber, [[ayahNumberInSurah, fullText, plainText], ...]], ...]
const QuranText = (() => {
  let loadPromise = null;
  let bySurah = null;   // Map<surahNumber, [{n, text, norm}]>
  let flatList = null;  // [{surahNumber, ayahNumber, text, norm}]

  // Diacritics (tashkeel) + common letter-form normalization for lenient search.
  // Codepoint escapes used throughout to avoid Arabic-literal encoding issues.
  const DIACRITICS_RE = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
  const ALEF_RE = /[آأإ]/g; // alef-madda / alef-hamza-above / alef-hamza-below -> alef
  const ALEF = 'ا';
  const YA_MAQSURA_RE = /ى/g; // alef-maqsura -> ya
  const YA = 'ي';
  const TA_MARBUTA_RE = /ة/g; // ta-marbuta -> ha
  const HA = 'ه';

  function normalizeForSearch(str) {
    return str
      .replace(DIACRITICS_RE, '')
      .replace(ALEF_RE, ALEF)
      .replace(YA_MAQSURA_RE, YA)
      .replace(TA_MARBUTA_RE, HA)
      .trim();
  }

  function ensureLoaded() {
    if (loadPromise) return loadPromise;
    loadPromise = fetch('data/quran-text.json')
      .then(r => r.json())
      .then(raw => {
        bySurah = new Map();
        flatList = [];
        for (const [surahNumber, ayahs] of raw) {
          const list = ayahs.map(([n, text, plain]) => ({
            n, text, norm: normalizeForSearch(plain)
          }));
          bySurah.set(surahNumber, list);
          for (const a of list) {
            flatList.push({ surahNumber, ayahNumber: a.n, text: a.text, norm: a.norm });
          }
        }
        return true;
      })
      .catch(err => {
        loadPromise = null; // allow retry
        throw err;
      });
    return loadPromise;
  }

  function getSurahAyahs(surahNumber) {
    return bySurah ? (bySurah.get(surahNumber) || []) : [];
  }

  function getAyahText(surahNumber, ayahFrom, ayahTo) {
    const list = getSurahAyahs(surahNumber);
    const to = ayahTo || ayahFrom;
    return list
      .filter(a => a.n >= ayahFrom && a.n <= to)
      .map(a => `${a.text} ﴿${toArabicDigits(a.n)}﴾`) // ayah-end ornament: ﴿N﴾
      .join(' ');
  }

  function search(query, limit) {
    if (!flatList) return [];
    const q = normalizeForSearch(query);
    if (!q) return [];
    const results = [];
    for (const item of flatList) {
      if (item.norm.includes(q)) {
        results.push(item);
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  return { ensureLoaded, getSurahAyahs, getAyahText, search, normalizeForSearch };
})();
