// Shared data storage (saved in this browser via localStorage)
const KEY = 'rankRentTracker_v1';
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

function loadDB() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.clients) return d;
  } catch (e) {}
  return { clients: [], keywords: [], notes: {} };
}
function saveDB(db) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { alert('Could not save — your browser may be blocking storage.'); }
}

function exportData() {
  const blob = new Blob([JSON.stringify(loadDB(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rank-rent-backup-' + today() + '.json';
  a.click();
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d.clients) throw 0;
      if (confirm('Replace all current data with this backup?')) { saveDB(d); location.reload(); }
    } catch (e) { alert('That file is not a valid backup.'); }
  };
  r.readAsText(file);
}
