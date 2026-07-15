const APP_VERSION = '1.1.0';

function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

function initModals() {
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.remove('open');
    });
  });
}

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'tracking') renderTrackingTab();
      if (btn.dataset.tab === 'flashcards') renderFlashcardsList();
    });
  });
}

function initBackup() {
  document.getElementById('export-backup-btn').addEventListener('click', () => {
    const data = Store.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `miniwerd-backup-${dateKey(todayDateOnly())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير النسخة الاحتياطية');
  });

  const fileInput = document.getElementById('import-backup-input');
  document.getElementById('import-backup-btn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!confirm('سيتم استبدال البيانات الحالية بالنسخة المستوردة. متابعة؟')) return;
        Store.importAll(data);
        renderTrackingTab();
        renderFlashcardsList();
        showToast('تم استيراد النسخة الاحتياطية');
      } catch (e) {
        showToast('ملف غير صالح');
      }
    };
    reader.readAsText(file);
    fileInput.value = '';
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('app-version').textContent = `v${APP_VERSION}`;
  initTabs();
  initModals();
  initEntryGrid();
  initCalendarNav();
  initLogHistoryModal();
  initKhatmaModal();
  initCardEditor();
  initFlashcardsFilters();
  initQuizSetupModal();
  initBackup();

  renderTrackingTab();
  renderFlashcardsList();
});
