// Reading progress tracker: log entries (by surah or juz), pace math,
// calendar, and khatma (target range + duration) settings. Ported from quran_tracker_cubit
// and all_trackings_screen.dart, simplified to Surah + Juz units (no rub/raw-pages).

const Tracker = {
  data() { return Store.getTracker(); },
  save(t) { Store.saveTracker(t); },

  pagesForSurah(num) {
    const s = SURAHS[num - 1];
    if (!s) return [];
    const pages = [];
    for (let p = s.startPage; p <= s.endPage; p++) pages.push(p);
    return pages;
  },

  pagesForJuz(num) {
    const j = JUZ_RANGES[num - 1];
    if (!j) return [];
    const pages = [];
    for (let p = j.startPage; p <= j.endPage; p++) pages.push(p);
    return pages;
  },

  pagesForTarget(config) {
    const set = new Set();
    (config.targetSurahs || []).forEach(n => Tracker.pagesForSurah(n).forEach(p => set.add(p)));
    (config.targetJuzs || []).forEach(n => Tracker.pagesForJuz(n).forEach(p => set.add(p)));
    return set;
  },

  pagesForGoal(config) {
    if ((config.targetSurahs || []).length || (config.targetJuzs || []).length) {
      return Tracker.pagesForTarget(config);
    }
    const set = new Set();
    for (let n = config.goalFromSurah; n <= config.goalToSurah; n++) {
      Tracker.pagesForSurah(n).forEach(p => set.add(p));
    }
    return set;
  },

  // Pages read up to and including `throughKey` (default today), so future-dated entries never count.
  readPages(t, throughKey = dateKey(todayDateOnly())) {
    const set = new Set();
    t.log.forEach(entry => { if (entry.date <= throughKey) entry.pages.forEach(p => set.add(p)); });
    return set;
  },

  addEntry({ type, unitNumber, date }) {
    const t = Tracker.data();
    const pages = type === 'surah' ? Tracker.pagesForSurah(unitNumber) : Tracker.pagesForJuz(unitNumber);
    const label = type === 'surah' ? SURAHS[unitNumber - 1].nameAr : `الجزء ${toArabicDigits(unitNumber)}`;
    t.log.push({ id: newId(), date: dateKey(date), type, label, pages });
    if (!t.config.startDate || dateKey(date) < t.config.startDate) {
      t.config.startDate = dateKey(date);
    }
    Tracker.save(t);
  },

  deleteEntry(id) {
    const t = Tracker.data();
    t.log = t.log.filter(e => e.id !== id);
    Tracker.save(t);
  },

  startNewRound() {
    const t = Tracker.data();
    const prog = Tracker.progress(t);
    t.rounds = t.rounds || [];
    t.rounds.push({
      startDate: t.config.startDate,
      endDate: dateKey(todayDateOnly()),
      targetDays: t.config.durationDays,
      pagesRead: prog.done,
      totalPages: prog.total
    });
    t.log = [];
    t.config.startDate = dateKey(todayDateOnly());
    Tracker.save(t);
  },

  // `today` = goal pages read for the first time today; `beforeToday` = everything earlier.
  progress(t) {
    const goalPages = Tracker.pagesForGoal(t.config);
    const yesterday = todayDateOnly();
    yesterday.setDate(yesterday.getDate() - 1);
    const readNow = Tracker.readPages(t);
    const readBefore = Tracker.readPages(t, dateKey(yesterday));
    let done = 0, beforeToday = 0;
    goalPages.forEach(p => {
      if (readNow.has(p)) done++;
      if (readBefore.has(p)) beforeToday++;
    });
    const total = goalPages.size;
    return {
      done, beforeToday, today: done - beforeToday, total,
      complete: total > 0 && done === total,
      fraction: total === 0 ? 0 : done / total
    };
  },

  // `remaining` counts today, so it is 1 on the last day and 0 or less once overdue.
  countdown(t) {
    if (!t.config.startDate || !t.config.durationDays) return null;
    const start = parseDateKey(t.config.startDate);
    const today = todayDateOnly();
    const elapsed = Math.round((today - start) / 86400000);
    const remaining = t.config.durationDays - elapsed;
    return { elapsed, remaining, overdue: remaining <= 0, daysLate: Math.max(0, 1 - remaining) };
  },

  // Position against the original schedule, today's share included.
  // status: 'ahead' | 'onTime' | 'today' (only today's share is left) | 'behind' (short from earlier days too)
  schedule(t) {
    const cd = Tracker.countdown(t);
    const prog = Tracker.progress(t);
    if (!cd || prog.total === 0) return null;
    const expectedAfter = days =>
      Math.min(prog.total, Math.max(0, days * prog.total / t.config.durationDays));
    const expectedTonight = expectedAfter(cd.elapsed + 1);
    const diff = prog.done - expectedTonight;
    let status, pages;
    if (diff >= 0) {
      pages = Math.floor(diff);
      status = pages > 0 ? 'ahead' : 'onTime';
    } else {
      pages = Math.ceil(-diff);
      status = prog.done >= expectedAfter(cd.elapsed) ? 'today' : 'behind';
    }
    return { status, pages, expectedTonight };
  },

  // Today's target is fixed at the start of the day, so it doesn't shrink as pages are logged.
  todayProgress(t) {
    const prog = Tracker.progress(t);
    const cd = Tracker.countdown(t);
    if (!cd) return { done: prog.today, target: null };
    const daysLeft = Math.min(t.config.durationDays, Math.max(1, cd.remaining));
    return { done: prog.today, target: Math.ceil((prog.total - prog.beforeToday) / daysLeft) };
  },

  loggedDays(t) {
    return new Set(t.log.map(e => e.date));
  }
};

let calendarViewDate = todayDateOnly();
let entryUnit = 'surah';
let entrySelection = new Set();

function renderTrackingTab() {
  const t = Tracker.data();
  renderDailyTargetBox(t);
  renderProgressCard(t);
  renderHijriBox();
  renderEntryGrid(t);
  renderCalendar(t);
  renderLogHistoryRecent(t);
}

function renderDailyTargetBox(t) {
  const { done, target } = Tracker.todayProgress(t);
  const complete = Tracker.progress(t).complete;
  const reached = complete || (target !== null && done >= target);
  const box = document.getElementById('daily-target-box');
  box.classList.toggle('done', reached);

  if (complete) {
    box.innerHTML = `<div class="dt-num">🎉</div><div class="dt-label">اكتملت الختمة</div>`;
  } else if (target === null) {
    box.innerHTML = `<div class="dt-num">${toArabicDigits(done)}</div><div class="dt-label">صفحات اليوم — حدّد مدة الختمة من ⚙️ ليظهر هدف يومي</div>`;
  } else {
    box.innerHTML = `
      <div class="dt-num">${toArabicDigits(done)} من ${toArabicDigits(target)}</div>
      <div class="dt-label">هدف اليوم (صفحات)</div>
      <div class="dt-label">${reached ? '✅ تم هدف اليوم' : `باقي ${toArabicDigits(target - done)}`}</div>`;
  }
}

function scheduleText({ status, pages }) {
  const n = toArabicDigits(pages);
  switch (status) {
    case 'ahead': return `متقدم بـ ${n} صفحة عن موعد نهاية اليوم`;
    case 'onTime': return 'على الموعد';
    case 'today': return `باقي ${n} صفحة لتكون على الموعد بنهاية اليوم`;
    default: return `متأخر — اقرأ ${n} صفحة لتلحق بالموعد بنهاية اليوم`;
  }
}

function renderProgressCard(t) {
  const prog = Tracker.progress(t);
  const cd = Tracker.countdown(t);
  const sched = prog.complete ? null : Tracker.schedule(t);
  const pct = n => prog.total ? n / prog.total * 100 : 0;

  let chip = '';
  if (prog.complete) chip = '<span class="pc-chip">مكتملة</span>';
  else if (cd) {
    chip = `<span class="pc-chip">${cd.overdue
      ? `متأخر ${toArabicDigits(cd.daysLate)} يوم`
      : `${toArabicDigits(cd.remaining)} يوم متبقي`}</span>`;
  }

  const marker = sched
    ? `<div class="pc-marker" style="inset-inline-start:${pct(sched.expectedTonight)}%" title="الموعد بنهاية اليوم: صفحة ${toArabicDigits(Math.ceil(sched.expectedTonight))}"><span>🚩</span></div>`
    : '';

  document.getElementById('progress-card').innerHTML = `
    <div class="pc-header">
      <span class="pc-title">تقدم القراءة — ${toArabicDigits(Math.floor(pct(prog.done)))}٪</span>
      ${chip}
    </div>
    <div class="progress-bar-wrap ${sched ? 'has-marker' : ''}">
      <div class="progress-bar-track">
        <div class="progress-bar-fill" style="width:${pct(prog.beforeToday)}%"></div>
        <div class="progress-bar-fill today" style="width:${pct(prog.today)}%"></div>
      </div>
      ${marker}
    </div>
    ${sched ? `<div class="pc-delta ${sched.status}">${scheduleText(sched)}</div>` : ''}
    <div class="pc-done-total">${toArabicDigits(prog.done)} من ${toArabicDigits(prog.total)} صفحة</div>
    <div class="pc-legend">
      <span><i class="dot dot-before"></i> قبل اليوم: ${toArabicDigits(prog.beforeToday)}</span>
      <span><i class="dot dot-today"></i> اليوم: ${toArabicDigits(prog.today)}</span>
      ${sched ? '<span>🚩 الموعد بنهاية اليوم</span>' : ''}
    </div>
  `;
}

function renderHijriBox() {
  const h = formatHijriToday();
  document.getElementById('hijri-box').innerHTML = `
    <div class="hb-day">${h.day}</div>
    <div class="hb-month-year">${h.month} ${h.year} هـ</div>
  `;
}

function effectiveUnitList(t, unit) {
  if (unit === 'surah') {
    if (t.config.targetSurahs && t.config.targetSurahs.length) return [...t.config.targetSurahs].sort((a, b) => a - b);
    return SURAHS.map(s => s.number);
  } else {
    if (t.config.targetJuzs && t.config.targetJuzs.length) return [...t.config.targetJuzs].sort((a, b) => a - b);
    return JUZ_RANGES.map(j => j.number);
  }
}

function updateEntrySaveBtn() {
  document.getElementById('entry-save-btn').disabled = entrySelection.size === 0;
}

function resetEntryDate() {
  const input = document.getElementById('entry-date');
  input.max = input.value = dateKey(todayDateOnly());
}

function renderEntryGrid(t) {
  const readPages = Tracker.readPages(t);
  const grid = document.getElementById('entry-grid');
  const list = effectiveUnitList(t, entryUnit);

  grid.innerHTML = list.map(num => {
    const pages = entryUnit === 'surah' ? Tracker.pagesForSurah(num) : Tracker.pagesForJuz(num);
    const readCount = pages.filter(p => readPages.has(p)).length;
    const frac = pages.length ? readCount / pages.length : 0;
    const cls = frac >= 1 ? 'gc-full' : frac > 0 ? 'gc-partial' : '';
    const selected = entrySelection.has(num) ? 'gc-selected' : '';
    const label = entryUnit === 'surah' ? SURAHS[num - 1].nameAr : `الجزء ${toArabicDigits(num)}`;
    const badge = frac >= 1 ? '✓' : frac > 0 ? `${toArabicDigits(Math.round(frac * 100))}٪` : '';
    return `<div class="grid-cell ${cls} ${selected}" data-unit-num="${num}">
      ${badge ? `<span class="gc-frac">${badge}</span>` : ''}${label}
    </div>`;
  }).join('');

  grid.querySelectorAll('[data-unit-num]').forEach(el => {
    el.addEventListener('click', () => {
      const num = Number(el.dataset.unitNum);
      if (entrySelection.has(num)) entrySelection.delete(num); else entrySelection.add(num);
      el.classList.toggle('gc-selected');
      updateEntrySaveBtn();
    });
  });

  updateEntrySaveBtn();
}

function initEntryGrid() {
  resetEntryDate();

  // A page left open overnight would keep showing (and logging to) yesterday.
  let renderedDay = dateKey(todayDateOnly());
  document.addEventListener('visibilitychange', () => {
    const today = dateKey(todayDateOnly());
    if (document.hidden || today === renderedDay) return;
    renderedDay = today;
    resetEntryDate();
    renderTrackingTab();
  });

  document.querySelectorAll('#entry-unit-segmented .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#entry-unit-segmented .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      entryUnit = btn.dataset.unit;
      entrySelection = new Set();
      renderEntryGrid(Tracker.data());
    });
  });

  document.getElementById('entry-save-btn').addEventListener('click', () => {
    const dateVal = document.getElementById('entry-date').value;
    const date = dateVal ? parseDateKey(dateVal) : todayDateOnly();
    if (date > todayDateOnly()) {
      showToast('لا يمكن تسجيل قراءة بتاريخ لاحق');
      return;
    }
    entrySelection.forEach(num => Tracker.addEntry({ type: entryUnit, unitNumber: num, date }));
    entrySelection = new Set();
    renderTrackingTab();
    showToast('تمت الإضافة إلى السجل');
  });
}

function renderCalendar(t) {
  const year = calendarViewDate.getFullYear();
  const month = calendarViewDate.getMonth();
  const monthNames = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  document.getElementById('calendar-title').textContent = `${monthNames[month]} ${toArabicDigits(year)}`;

  const weekdayLabels = ['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
  document.getElementById('calendar-weekdays').innerHTML = weekdayLabels.map(d => `<div>${d}</div>`).join('');

  const firstDay = new Date(year, month, 1);
  const offset = firstDay.getDay(); // Sunday-first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayDateOnly();

  const quranDays = Tracker.loggedDays(t);
  const quizDays = new Set(Store.getQuizTestedDates());

  let html = '';
  for (let i = 0; i < offset; i++) html += `<div class="cal-day future"></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const dayDate = new Date(year, month, d);
    const key = dateKey(dayDate);
    if (dayDate > today) { html += `<div class="cal-day future"></div>`; continue; }
    const hasQuran = quranDays.has(key);
    const hasQuiz = quizDays.has(key);
    let cls = 'none';
    if (hasQuran && hasQuiz) cls = 'both';
    else if (hasQuran) cls = 'quran';
    else if (hasQuiz) cls = 'quiz';
    html += `<div class="cal-day ${cls}">${toArabicDigits(d)}</div>`;
  }
  document.getElementById('calendar-grid').innerHTML = html;
}

function initCalendarNav() {
  document.getElementById('cal-prev').addEventListener('click', () => {
    calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1);
    renderCalendar(Tracker.data());
  });
  document.getElementById('cal-next').addEventListener('click', () => {
    calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1);
    renderCalendar(Tracker.data());
  });
}

function renderLogHistoryRecent(t) {
  const container = document.getElementById('log-history-recent');
  if (t.log.length === 0) {
    container.innerHTML = `<div class="empty-state">لا يوجد سجل بعد</div>`;
    return;
  }
  const lastDate = [...t.log].map(e => e.date).sort().pop();
  const entries = t.log.filter(e => e.date === lastDate);
  container.innerHTML = `<div class="log-day-group">
    <div class="ldg-title">${formatArabicDayLabel(parseDateKey(lastDate))}</div>
    ${entries.map(e => logChipHtml(e)).join('')}
  </div>`;
  wireLogChipDeletes(container);
}

function formatArabicDayLabel(date) {
  const weekdayNames = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${weekdayNames[date.getDay()]} ${toArabicDigits(`${d}/${m}/${date.getFullYear()}`)}`;
}

function logChipHtml(entry) {
  return `<span class="log-chip">${entry.label}<button data-del-entry="${entry.id}">✕</button></span>`;
}

function wireLogChipDeletes(container) {
  container.querySelectorAll('[data-del-entry]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!confirm('حذف هذه القراءة من السجل؟')) return;
      Tracker.deleteEntry(btn.dataset.delEntry);
      renderTrackingTab();
      if (document.getElementById('log-history-modal').classList.contains('open')) renderLogHistoryFull();
    });
  });
}

function initLogHistoryModal() {
  document.getElementById('open-log-history').addEventListener('click', () => {
    renderLogHistoryFull();
    openModal('log-history-modal');
  });
}

function renderLogHistoryFull() {
  const t = Tracker.data();
  const container = document.getElementById('log-history-full');
  const byDay = {};
  t.log.forEach(e => { (byDay[e.date] ??= []).push(e); });
  const days = Object.keys(byDay).sort().reverse();

  if (days.length === 0) {
    container.innerHTML = `<div class="empty-state">لا يوجد سجل بعد</div>`;
    return;
  }

  container.innerHTML = days.map(day => `
    <div class="log-day-group">
      <div class="ldg-title">${formatArabicDayLabel(parseDateKey(day))}</div>
      ${byDay[day].map(e => logChipHtml(e)).join('')}
    </div>
  `).join('');
  wireLogChipDeletes(container);
}

// ---- Khatma settings modal ----
let khatmaTargetUnit = 'surah';
let khatmaSelection = { surah: new Set(), juz: new Set() };

function initKhatmaModal() {
  document.getElementById('open-khatma-settings').addEventListener('click', () => {
    const t = Tracker.data();
    document.getElementById('khatma-duration').value = t.config.durationDays || '';
    document.getElementById('khatma-start-date').value = t.config.startDate || dateKey(todayDateOnly());
    khatmaTargetUnit = 'surah';
    khatmaSelection = {
      surah: new Set(t.config.targetSurahs || []),
      juz: new Set(t.config.targetJuzs || [])
    };
    document.querySelectorAll('#khatma-target-segmented .seg-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('#khatma-target-segmented .seg-btn[data-target="surah"]').classList.add('active');
    renderKhatmaTargetGrid();
    renderKhatmaSummary();
    renderKhatmaHistory(t);
    openModal('khatma-modal');
  });

  document.querySelectorAll('#khatma-target-segmented .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#khatma-target-segmented .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      khatmaTargetUnit = btn.dataset.target;
      renderKhatmaTargetGrid();
    });
  });

  document.getElementById('khatma-clear-btn').addEventListener('click', () => {
    khatmaSelection = { surah: new Set(), juz: new Set() };
    renderKhatmaTargetGrid();
    renderKhatmaSummary();
  });

  document.getElementById('khatma-new-round-btn').addEventListener('click', () => {
    if (confirm('سيتم أرشفة التقدم الحالي والبدء بختمة جديدة. متابعة؟')) {
      Tracker.startNewRound();
      closeModal('khatma-modal');
      renderTrackingTab();
      showToast('تم بدء ختمة جديدة');
    }
  });

  document.getElementById('khatma-save-btn').addEventListener('click', () => {
    const t = Tracker.data();
    const duration = Number(document.getElementById('khatma-duration').value) || null;
    const startDate = document.getElementById('khatma-start-date').value || dateKey(todayDateOnly());
    t.config.durationDays = duration;
    t.config.startDate = startDate;
    t.config.targetSurahs = [...khatmaSelection.surah];
    t.config.targetJuzs = [...khatmaSelection.juz];
    Tracker.save(t);
    closeModal('khatma-modal');
    entrySelection = new Set();
    renderTrackingTab();
    showToast('تم حفظ إعدادات الختمة');
  });
}

function renderKhatmaTargetGrid() {
  const grid = document.getElementById('khatma-target-grid');
  const list = khatmaTargetUnit === 'surah' ? SURAHS.map(s => s.number) : JUZ_RANGES.map(j => j.number);
  grid.innerHTML = list.map(num => {
    const label = khatmaTargetUnit === 'surah' ? SURAHS[num - 1].nameAr : `الجزء ${toArabicDigits(num)}`;
    const selected = khatmaSelection[khatmaTargetUnit].has(num) ? 'gc-selected' : '';
    return `<div class="grid-cell ${selected}" data-khatma-num="${num}">${label}</div>`;
  }).join('');

  grid.querySelectorAll('[data-khatma-num]').forEach(el => {
    el.addEventListener('click', () => {
      const num = Number(el.dataset.khatmaNum);
      const set = khatmaSelection[khatmaTargetUnit];
      if (set.has(num)) set.delete(num); else set.add(num);
      el.classList.toggle('gc-selected');
      renderKhatmaSummary();
    });
  });
}

function renderKhatmaSummary() {
  const hasTarget = khatmaSelection.surah.size > 0 || khatmaSelection.juz.size > 0;
  const config = {
    goalFromSurah: 1, goalToSurah: 114,
    targetSurahs: [...khatmaSelection.surah], targetJuzs: [...khatmaSelection.juz]
  };
  const pages = Tracker.pagesForGoal(config);
  document.getElementById('khatma-summary').textContent = hasTarget
    ? `الهدف: ${khatmaSelection.surah.size} سورة، ${khatmaSelection.juz.size} جزء — ${pages.size} صفحة إجمالاً`
    : `لا يوجد تحديد — الهدف الافتراضي هو القرآن كاملاً (${TOTAL_PAGES} صفحة)`;
}

function renderKhatmaHistory(t) {
  const list = document.getElementById('khatma-history-list');
  const rounds = t.rounds || [];
  if (rounds.length === 0) {
    list.innerHTML = `<div class="empty-state">لا يوجد ختمات سابقة</div>`;
    return;
  }
  list.innerHTML = [...rounds].reverse().map(r => {
    const pct = r.totalPages ? Math.round((r.pagesRead / r.totalPages) * 100) : 0;
    return `<div class="round-item">${r.startDate} → ${r.endDate} — ${r.pagesRead}/${r.totalPages} صفحة (${pct}%)</div>`;
  }).join('');
}
