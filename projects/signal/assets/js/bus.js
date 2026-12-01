/* bus.js — шина между вкладками/страницами.
   Прототип: BroadcastChannel + localStorage fallback (работает в пределах одного браузера).
   Для настоящей трансляции ВСЕМ посетителям заменить send/on на WebSocket/Supabase/PartyKit —
   остальной код трогать не нужно. */
window.SIG = window.SIG || {};

SIG.bus = (function () {
  var NAME = 'signal-receiver-bus';
  var id = Math.random().toString(36).slice(2, 10);
  var handlers = [];
  var ch = null;

  function fire(msg) {
    if (!msg || msg.from === id) return;
    handlers.forEach(function (h) {
      try { h(msg); } catch (e) { console.error('[bus] handler', e); }
    });
  }

  try {
    if (typeof BroadcastChannel === 'function') {
      ch = new BroadcastChannel(NAME);
      ch.onmessage = function (e) { fire(e.data); };
    }
  } catch (e) { ch = null; }

  window.addEventListener('storage', function (e) {
    if (e.key !== NAME || !e.newValue) return;
    try { fire(JSON.parse(e.newValue)); } catch (_) {}
  });

  return {
    id: id,
    send: function (msg) {
      var m = Object.assign({}, msg, { from: id, t: Date.now() });
      try { if (ch) ch.postMessage(m); } catch (e) {}
      try { localStorage.setItem(NAME, JSON.stringify(m)); } catch (e) {}
      return m;
    },
    on: function (fn) { handlers.push(fn); }
  };
})();
