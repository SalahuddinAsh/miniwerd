// Card weighting + quiz session logic, ported from CardWeightService / FlashcardQuizCubit.
const CardWeight = {
  get(cardId) {
    const weights = Store.getCardWeights();
    return weights[cardId] ?? 1.0;
  },
  update(cardId, correct) {
    const weights = Store.getCardWeights();
    const current = weights[cardId] ?? 1.0;
    const updated = correct ? current * 0.7 : current * 1.5;
    weights[cardId] = Math.min(5.0, Math.max(0.1, updated));
    Store.saveCardWeights(weights);
  }
};

const Quiz = {
  filterMode: 'all', // all | surah
  selectedSurahs: new Set(),

  eligibleCards() {
    return Flashcards.all().filter(c => !c.archived);
  },

  distinctSurahs(cards) {
    return [...new Set(cards.map(c => c.surahNumber))].sort((a, b) => a - b);
  },

  filteredCards() {
    const cards = Quiz.eligibleCards();
    if (Quiz.filterMode === 'all') return cards;
    if (Quiz.selectedSurahs.size === 0) return [];
    return cards.filter(c => Quiz.selectedSurahs.has(c.surahNumber));
  },

  // Active quiz session state
  session: null,

  start(cards, count) {
    const validCount = Math.min(Math.max(count, 1), cards.length);
    const sorted = [...cards].sort((a, b) => CardWeight.get(b.id) - CardWeight.get(a.id));
    const selected = sorted.slice(0, validCount);
    Quiz.session = {
      initialCards: selected,
      cards: selected,
      currentIndex: 0,
      correctCount: 0,
      wrongCount: 0,
      retryQueue: [],
      isInRetryPhase: false,
      resolvedAfterRetry: 0,
      unresolvedCards: [],
      flipped: false,
      done: false
    };
    return Quiz.session;
  },

  currentCard() {
    const s = Quiz.session;
    return s.cards[s.currentIndex];
  },

  progress() {
    const s = Quiz.session;
    if (s.isInRetryPhase) return 1.0;
    return Math.min(1, s.currentIndex / s.initialCards.length);
  },

  restart() {
    const s = Quiz.session;
    Quiz.session = {
      initialCards: s.initialCards,
      cards: s.initialCards,
      currentIndex: 0,
      correctCount: 0,
      wrongCount: 0,
      retryQueue: [],
      isInRetryPhase: false,
      resolvedAfterRetry: 0,
      unresolvedCards: [],
      flipped: false,
      done: false
    };
    return Quiz.session;
  },

  answer(correct) {
    const s = Quiz.session;
    const card = Quiz.currentCard();

    if (!s.isInRetryPhase || !correct) {
      CardWeight.update(card.id, correct);
    }

    const nextIndex = s.currentIndex + 1;
    const hasNext = nextIndex < s.cards.length;
    s.flipped = false;

    if (s.isInRetryPhase) {
      s.resolvedAfterRetry += correct ? 1 : 0;
      if (!correct) s.unresolvedCards = [...s.unresolvedCards, card];
      if (hasNext) {
        s.currentIndex = nextIndex;
      } else {
        Quiz._finish();
      }
    } else {
      if (correct) s.correctCount++; else s.wrongCount++;
      if (!correct) s.retryQueue = [...s.retryQueue, card];
      if (hasNext) {
        s.currentIndex = nextIndex;
      } else if (s.retryQueue.length > 0) {
        s.cards = s.retryQueue;
        s.currentIndex = 0;
        s.isInRetryPhase = true;
      } else {
        Quiz._finish();
      }
    }
    return s;
  },

  _finish() {
    Store.markQuizTestedToday();
    Quiz.session.done = true;
  },

  score() {
    const s = Quiz.session;
    const total = s.initialCards.length;
    return total === 0 ? 0 : (s.correctCount + s.resolvedAfterRetry) / total;
  }
};

function initQuizSetupModal() {
  document.getElementById('start-quiz-btn').addEventListener('click', () => {
    const eligible = Quiz.eligibleCards();
    if (eligible.length === 0) {
      showToast('لا توجد بطاقات لبدء اختبار');
      return;
    }
    Quiz.filterMode = 'all';
    Quiz.selectedSurahs = new Set();
    renderQuizFilterChips();
    updateQuizCountControls();
    document.querySelectorAll('#quiz-filter-segmented .seg-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('#quiz-filter-segmented .seg-btn[data-filter="all"]').classList.add('active');
    openModal('quiz-setup-modal');
  });

  document.querySelectorAll('#quiz-filter-segmented .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#quiz-filter-segmented .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      Quiz.filterMode = btn.dataset.filter;
      Quiz.selectedSurahs = new Set();
      renderQuizFilterChips();
      updateQuizCountControls();
    });
  });

  document.getElementById('quiz-count-slider').addEventListener('input', updateQuizCountLabel);

  document.getElementById('quiz-start-btn').addEventListener('click', () => {
    const filtered = Quiz.filteredCards();
    const count = Number(document.getElementById('quiz-count-slider').value);
    if (filtered.length === 0) { showToast('لا توجد بطاقات مطابقة'); return; }
    closeModal('quiz-setup-modal');
    Quiz.start(filtered, count);
    openModal('quiz-session-modal');
    renderQuizSession();
  });
}

function renderQuizFilterChips() {
  const container = document.getElementById('quiz-filter-chips');
  if (Quiz.filterMode === 'all') { container.innerHTML = ''; updateQuizCountControls(); return; }

  const cards = Quiz.eligibleCards();
  const surahs = Quiz.distinctSurahs(cards);
  container.innerHTML = surahs.map(num => {
    const s = SURAHS[num - 1];
    return `<div class="grid-cell" data-surah="${num}">${s ? s.nameAr : num}</div>`;
  }).join('');

  container.querySelectorAll('[data-surah]').forEach(el => {
    el.addEventListener('click', () => {
      const num = Number(el.dataset.surah);
      if (Quiz.selectedSurahs.has(num)) Quiz.selectedSurahs.delete(num);
      else Quiz.selectedSurahs.add(num);
      el.classList.toggle('gc-selected');
      updateQuizCountControls();
    });
  });
}

function updateQuizCountControls() {
  const filtered = Quiz.filteredCards();
  const max = filtered.length;
  const slider = document.getElementById('quiz-count-slider');
  slider.max = Math.max(1, max);
  slider.value = Math.min(10, max) || 1;
  document.getElementById('quiz-start-btn').disabled = max === 0;

  const quick = document.getElementById('quiz-count-quick');
  quick.innerHTML = [5, 10, 15, 20].map(n =>
    `<button class="seg-btn quick-count-btn" data-count="${n}" ${n > max ? 'disabled' : ''}>${n}</button>`).join('');
  quick.querySelectorAll('[data-count]').forEach(btn => {
    btn.addEventListener('click', () => {
      slider.value = btn.dataset.count;
      updateQuizCountLabel();
    });
  });
  updateQuizCountLabel();
}

function updateQuizCountLabel() {
  document.getElementById('quiz-count-label').textContent =
    `${document.getElementById('quiz-count-slider').value} بطاقة`;
}

function renderQuizSession() {
  const s = Quiz.session;
  const bar = document.getElementById('quiz-progress-fill');
  bar.style.width = `${Quiz.progress() * 100}%`;
  bar.classList.toggle('retry', s.isInRetryPhase);

  const body = document.getElementById('quiz-body');

  if (s.done) {
    renderQuizSummary(body);
    return;
  }

  const card = Quiz.currentCard();
  const retryBanner = s.isInRetryPhase
    ? `<div class="quiz-retry-banner">جولة المراجعة — ${s.cards.length - s.currentIndex} بطاقة متبقية</div>`
    : '';

  body.innerHTML = `
    ${retryBanner}
    <div class="quiz-counter-row">
      <span class="quiz-count-chip correct">✔ ${s.correctCount}</span>
      <span>${s.currentIndex + 1} / ${s.cards.length}</span>
      <span class="quiz-count-chip wrong">✘ ${s.wrongCount}</span>
    </div>
    <div class="quiz-flip-card" id="quiz-flip-card">
      ${s.flipped
        ? `<span class="qf-answer-label">الإجابة</span><div class="qf-content">${renderWordsHtml(card.text, [], false)}</div>`
        : (card.hiddenWords && card.hiddenWords.length > 0
            ? `<span class="qf-answer-label">اضغط للكشف</span><div class="qf-content">${renderWordsHtml(card.text, card.hiddenWords, false)}</div>`
            : `<span class="qf-answer-label">اضغط للكشف</span><div class="qf-content">${Flashcards.surahLabel(card)}</div>`)}
    </div>
    <div class="quiz-answer-buttons">
      <button class="qab-wrong" id="qab-wrong">لم أعرفها</button>
      <button class="qab-correct" id="qab-correct">عرفتها</button>
    </div>
  `;

  document.getElementById('quiz-flip-card').addEventListener('click', () => {
    s.flipped = !s.flipped;
    renderQuizSession();
  });
  document.getElementById('qab-correct').addEventListener('click', () => { Quiz.answer(true); renderQuizSession(); });
  document.getElementById('qab-wrong').addEventListener('click', () => { Quiz.answer(false); renderQuizSession(); });
}

function renderQuizSummary(body) {
  const s = Quiz.session;
  const score = Quiz.score();
  const pct = Math.round(score * 100);
  const ringClass = pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'bad';
  const hadRetries = s.retryQueue.length > 0;

  let statsHtml = `<div>إجابات صحيحة من أول محاولة: ${s.correctCount} / ${s.initialCards.length}</div>`;
  if (hadRetries) {
    statsHtml += `<div>تم حلها بعد المراجعة: ${s.resolvedAfterRetry}</div>`;
    statsHtml += `<div>لم تُحل بعد المراجعة: ${s.unresolvedCards.length}</div>`;
  } else {
    statsHtml += `<div>إجابات خاطئة: ${s.wrongCount}</div>`;
  }

  let unresolvedHtml = '';
  if (s.unresolvedCards.length > 0) {
    unresolvedHtml = `<div style="width:100%; text-align:right; margin-bottom:16px;">
      <div style="font-weight:bold; margin-bottom:6px;">بطاقات لم تُحل بعد:</div>
      ${s.unresolvedCards.map(c => `<div class="log-chip">${Flashcards.surahLabel(c)}</div>`).join('')}
    </div>`;
  }

  body.innerHTML = `
    <div class="quiz-score-ring ${ringClass}">${pct}%</div>
    <div class="quiz-stats">${statsHtml}</div>
    ${unresolvedHtml}
    <div class="quiz-summary-actions">
      <button class="primary-btn secondary" id="quiz-back-btn">العودة</button>
      <button class="primary-btn" id="quiz-restart-btn">إعادة</button>
    </div>
  `;

  document.getElementById('quiz-back-btn').addEventListener('click', () => {
    closeModal('quiz-session-modal');
    renderTrackingTab();
  });
  document.getElementById('quiz-restart-btn').addEventListener('click', () => {
    Quiz.restart();
    renderQuizSession();
  });
}
