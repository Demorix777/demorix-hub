/* ============================================================
   PRESENCE — кто сейчас на сайте и кто читает конкретный отчёт.
   Без сервера: присутствие считается по открытым вкладкам/окнам
   (BroadcastChannel + localStorage-heartbeat). Это честные цифры
   для этого браузера/устройства; глобальный онлайн появится,
   когда подключим Supabase Realtime.

   Ещё считает просмотры: один просмотр на отчёт за сессию.
   ============================================================ */
(function () {
  const CHANNEL = 'aso_presence_v2';
  const STATE_KEY = 'aso_presence_state_v2';
  const VIEWS_KEY = 'aso_views_v2';
  const SESSION_VIEWED = 'aso_viewed_session_v2';
  const TTL = 13000;

  const tabId = (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'tab-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const peers = new Map(); // tabId -> { at, reportId }
  let myReport = '';
  let bc = null;
  let timer = null;
  const listeners = new Set();

  function now() { return Date.now(); }

  function readState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
  }

  function writeState(patch) {
    try {
      const all = readState();
      all[tabId] = { at: now(), reportId: myReport, ...patch };
      // чистим мёртвые вкладки
      Object.keys(all).forEach(id => {
        if (!all[id] || now() - Number(all[id].at || 0) > TTL) delete all[id];
      });
      localStorage.setItem(STATE_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  function prune() {
    const t = now();
    let changed = false;
    peers.forEach((v, k) => {
      if (t - v.at > TTL) { peers.delete(k); changed = true; }
    });
    const st = readState();
    Object.keys(st).forEach(id => {
      if (id === tabId) return;
      if (!st[id] || t - Number(st[id].at || 0) > TTL) {
        if (peers.delete(id)) changed = true;
      } else if (!peers.has(id)) {
        peers.set(id, { at: Number(st[id].at), reportId: st[id].reportId || '' });
        changed = true;
      }
    });
    if (changed) notify();
  }

  function notify() {
    listeners.forEach(cb => {
      try { cb({ online: online(), viewers: myReport ? viewers(myReport) : 0 }); } catch (e) {}
    });
  }

  function push() {
    const msg = { type: 'beat', tabId, reportId: myReport, at: now() };
    try { if (bc) bc.postMessage(msg); } catch (e) {}
    writeState({});
    prune();
    notify();
  }

  function handle(msg) {
    if (!msg || msg.type === 'bye') {
      if (msg && msg.tabId && peers.delete(msg.tabId)) notify();
      return;
    }
    if (msg.tabId === tabId) return;
    peers.set(msg.tabId, { at: Number(msg.at) || now(), reportId: msg.reportId || '' });
    notify();
  }

  function online() {
    const t = now();
    let n = 1; // я
    peers.forEach(v => { if (t - v.at <= TTL) n += 1; });
    return n;
  }

  function viewers(reportId) {
    if (!reportId) return 0;
    const t = now();
    let n = myReport === reportId ? 1 : 0;
    peers.forEach(v => {
      if (t - v.at <= TTL && v.reportId === reportId) n += 1;
    });
    return Math.max(n, 0);
  }

  function setReport(id) {
    const next = String(id || '');
    if (next === myReport) return;
    myReport = next;
    if (next) registerView(next);
    push();
  }

  // ------------------------------------------------------------- просмотры
  function readViews() {
    try {
      const raw = localStorage.getItem(VIEWS_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
  }

  function writeViews(obj) {
    try { localStorage.setItem(VIEWS_KEY, JSON.stringify(obj)); } catch (e) {}
  }

  function registerView(id) {
    if (!id) return;
    let seen = {};
    try {
      const raw = sessionStorage.getItem(SESSION_VIEWED);
      seen = raw ? JSON.parse(raw) : {};
    } catch (e) { seen = {}; }
    if (seen[id]) return;
    seen[id] = 1;
    try { sessionStorage.setItem(SESSION_VIEWED, JSON.stringify(seen)); } catch (e) {}
    const views = readViews();
    views[id] = Number(views[id] || 0) + 1;
    writeViews(views);
  }

  function viewsFor(id) {
    const views = readViews();
    return Number(views[id] || 0);
  }

  function totalViews() {
    const views = readViews();
    return Object.values(views).reduce((a, b) => a + Number(b || 0), 0);
  }

  // ------------------------------------------------------------- lifecycle
  function start() {
    // на всякий случай подчистим вкладки, которые «зависли» с прошлой сессии
    prune();
    if ('BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel(CHANNEL);
        bc.addEventListener('message', e => handle(e.data));
      } catch (e) { bc = null; }
    }
    window.addEventListener('storage', e => { if (e.key === STATE_KEY) prune(); });
    window.addEventListener('beforeunload', () => {
      try { if (bc) bc.postMessage({ type: 'bye', tabId }); } catch (e) {}
      try {
        const all = readState();
        delete all[tabId];
        localStorage.setItem(STATE_KEY, JSON.stringify(all));
      } catch (e) {}
    });
    if (!timer) timer = setInterval(push, 5000);
    push();
  }

  function onChange(cb) {
    listeners.add(cb);
    cb({ online: online(), viewers: myReport ? viewers(myReport) : 0 });
    return () => listeners.delete(cb);
  }

  window.PRESENCE = {
    start, onChange, setReport, viewers, online,
    viewsFor, totalViews, registerView,
    get tabId() { return tabId; },
    get reportId() { return myReport; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
