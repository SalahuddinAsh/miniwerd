// Tabular Islamic calendar (Umm al-Qura adjusted, +1 day), ported from the Flutter app's HijriDateBox.
const HIJRI_MONTHS = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
];

const AR_DIGITS = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];

function toArabicDigits(n) {
  return String(n).split('').map(ch => (ch >= '0' && ch <= '9') ? AR_DIGITS[+ch] : ch).join('');
}

function islamicToJd(y, m, d) {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + 1948439.5 - 1;
}

function gregorianToHijri(date) {
  let y = date.getFullYear();
  let m = date.getMonth() + 1;
  const d = date.getDate();
  if (m < 3) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + 2 - a + Math.floor(a / 4) - 1524;
  const jdf = jd - 0.5;
  let hy = Math.floor((30 * (jdf - 1948439.5) + 10646) / 10631);
  let hm = Math.ceil((jdf - (29 + islamicToJd(hy, 1, 1))) / 29.5) + 1;
  hm = Math.min(12, Math.max(1, hm));
  let hd = Math.round(jdf - islamicToJd(hy, hm, 1) + 1) + 1;
  const daysInMonth = (hm % 2 === 1) ? 30 : 29;
  if (hd > daysInMonth) {
    hd = 1;
    hm += 1;
    if (hm > 12) { hm = 1; hy += 1; }
  }
  return { year: hy, month: hm, day: hd };
}

function formatHijriToday() {
  const h = gregorianToHijri(new Date());
  return {
    day: toArabicDigits(h.day),
    month: HIJRI_MONTHS[h.month - 1],
    year: toArabicDigits(h.year)
  };
}
