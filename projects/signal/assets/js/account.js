/* account.js — позывной + пин, роль оператора, сессия на этом устройстве.
   Прогресс каждого аккаунта лежит отдельно (SIG.state). */
window.SIG = window.SIG || {};

SIG.account = (function () {
  'use strict';

  var ACC_KEY = 'sig.accounts.v2';
  var SES_KEY = 'sig.session.v2';
  var OP_HASH = '366d5ad6b7af9b1a59fb95907d2b199eb7a34f86e0ca36a71cb6b2bc4437276a';
  var OP_FNV = 3303157515;

  var me = { callsign: null, role: 'guest' };
  var el = {};
  var listeners = [];
  var logoutBtn = null;

  /* ---------- хеши ---------- */
  function sha256hex(str) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve(null);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    }).catch(function () { return null; });
  }
  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  function hashPin(pin, salt) {
    return sha256hex(salt + ':' + pin).then(function (h) {
      return h || ('fnv:' + fnv1a(salt + ':' + pin));
    });
  }
  function isOperatorPin(pin) {
    return sha256hex(pin).then(function (h) {
      if (h) return h === OP_HASH;
      return fnv1a(pin) === OP_FNV;
    });
  }

  /* ---------- хранилище ---------- */
  function accounts() {
    try { return JSON.parse(localStorage.getItem(ACC_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveAccounts(a) {
    try { localStorage.setItem(ACC_KEY, JSON.stringify(a)); } catch (e) {}
  }
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SES_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeSession(s) {
    try { if (s) localStorage.setItem(SES_KEY, JSON.stringify(s)); else localStorage.removeItem(SES_KEY); } catch (e) {}
  }

  function adoptGuest(callsign) {
    try {
      var dest = 'sig.save.v2.' + callsign.toLowerCase();
      if (localStorage.getItem(dest)) return;
      var guest = localStorage.getItem('sig.save.v2.guest');
      if (guest) localStorage.setItem(dest, guest);
    } catch (e) {}
  }

  /* ---------- состояние входа ---------- */
  function apply(callsign, role) {
    me.callsign = callsign || null;
    me.role = role || 'guest';
    adoptGuest(callsign);
    SIG.state.load(me.callsign);
    SIG.state.setRole(me.role);
    updateUI();
    listeners.forEach(function (fn) { try { fn(me); } catch (e) { console.error(e); } });
  }

  function updateUI() {
    if (el.btnAccount) {
      el.btnAccount.textContent = me.callsign || 'Войти';
      el.btnAccount.classList.toggle('warm', me.role === 'operator');
    }
    var isOp = me.role === 'operator';
    if (el.navOperator) el.navOperator.hidden = !isOp;
    if (el.btnDev) el.btnDev.hidden = !isOp;
    if (el.opStatus) el.opStatus.textContent = isOp ? ('оператор · ' + me.callsign) : 'гость';
    if (window.SIG.devconsole && SIG.devconsole.setAuthorized) SIG.devconsole.setAuthorized(isOp);
    if (!isOp && window.SIG.shell && SIG.shell.current && SIG.shell.current() === 'operator') {
      SIG.shell.show('air');
    }
  }

  /* ---------- модалка ---------- */
  function openModal() {
    if (!el.modal) return;
    el.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    renderModal();
    setTimeout(function () {
      if (!me.callsign) { if (el.name) el.name.focus(); }
    }, 60);
  }
  function closeModal() {
    if (!el.modal) return;
    el.modal.hidden = true;
    document.body.style.overflow = '';
    if (el.err) el.err.textContent = '';
  }
  function renderModal() {
    var logged = !!me.callsign;
    el.name.value = me.callsign || '';
    el.pin.value = '';
    el.err.textContent = '';
    [el.name, el.pin, el.labName, el.labPin, el.loginSubmit, el.loginCreate].forEach(function (n) {
      if (n) n.hidden = logged;
    });
    if (el.modalNote) {
      el.modalNote.textContent = logged
        ? 'Вы вошли как «' + me.callsign + '»' + (me.role === 'operator' ? ' · оператор' : '') + '. Прогресс сохраняется на этом устройстве.'
        : 'Прогресс хранится на этом устройстве. Позывной и пин — чтобы вернуться к нему позже.';
    }
    if (!logoutBtn) {
      logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'btn btn-ghost';
      logoutBtn.textContent = 'Выйти';
      logoutBtn.addEventListener('click', function () { logout(); closeModal(); });
      el.modal.querySelector('.modal-actions').insertBefore(logoutBtn, el.modal.querySelector('.modal-actions').lastChild);
    }
    logoutBtn.hidden = !logged;
    if (logged) el.modal.querySelector('.modal-actions .btn:not(.btn-ghost)').hidden = true;
    else el.modal.querySelector('.modal-actions .btn:not(.btn-ghost)').hidden = false;
  }

  function error(msg) { if (el.err) el.err.textContent = msg; }

  /* ---------- вход / создание ---------- */
  function submit(create) {
    var callsign = (el.name.value || '').trim();
    var pin = el.pin.value || '';
    if (callsign.length < 2) return error('Позывной — минимум 2 символа');
    if (pin.length < 4) return error('Пин — минимум 4 символа');

    isOperatorPin(pin).then(function (isOp) {
      var accs = accounts();
      var key = callsign.toLowerCase();
      var acc = accs[key];
      var salt = acc ? acc.salt : (Math.random().toString(16).slice(2) + Date.now().toString(16));

      if (isOp) {
        accs[key] = { callsign: callsign, salt: salt, hash: null, role: 'operator', created: (acc && acc.created) || Date.now() };
        return hashPin(pin, salt).then(function (h) {
          accs[key].hash = h;
          saveAccounts(accs);
          writeSession({ callsign: callsign });
          apply(callsign, 'operator');
          closeModal();
          if (SIG.ui) SIG.ui.toast('ДОСТУП ОПЕРАТОРА · ' + callsign, 2200);
          if (SIG.audio) SIG.audio.play('chime', 0.7);
          SIG.state.note('вошёл оператор: ' + callsign, true);
          if (SIG.shell) SIG.shell.show('operator');
        });
      }

      if (create) {
        if (acc) return error('Такой позывной уже есть');
        return hashPin(pin, salt).then(function (h) {
          accs[key] = { callsign: callsign, salt: salt, hash: h, role: 'player', created: Date.now() };
          saveAccounts(accs);
          writeSession({ callsign: callsign });
          apply(callsign, 'player');
          closeModal();
          if (SIG.ui) SIG.ui.toast('ПОЗЫВНОЙ СОЗДАН · ' + callsign, 2200);
          SIG.state.note('новый оператор: ' + callsign, false);
        });
      }

      if (!acc) return error('Нет такого позывного — нажми «Создать»');
      return hashPin(pin, acc.salt).then(function (h) {
        if (h !== acc.hash) return error('Неверный пин');
        writeSession({ callsign: acc.callsign });
        apply(acc.callsign, acc.role || 'player');
        closeModal();
        if (SIG.ui) SIG.ui.toast('С ВОЗВРАЩЕНИЕМ · ' + acc.callsign, 1800);
        SIG.state.note('вход: ' + acc.callsign, false);
      });
    }).catch(function (e) {
      error('Ошибка входа: ' + (e && e.message ? e.message : e));
    });
  }

  function logout() {
    writeSession(null);
    apply(null, 'guest');
    if (SIG.ui) SIG.ui.toast('ВЫ ВЫШЛИ · ГОСТЬ', 1600);
  }

  function setRole(role) {
    me.role = role || 'guest';
    if (window.SIG.state) SIG.state.setRole(me.role);
    updateUI();
    listeners.forEach(function (fn) { try { fn(me); } catch (e) {} });
  }

  function requireOperator() {
    if (me.role === 'operator') return true;
    if (SIG.ui) SIG.ui.toast('НУЖЕН ДОСТУП ОПЕРАТОРА', 2000);
    openModal();
    return false;
  }

  function init() {
    el.btnAccount = document.getElementById('btnAccount');
    el.navOperator = document.getElementById('navOperator');
    el.btnDev = document.getElementById('btnDev');
    el.opStatus = document.getElementById('opStatus');
    el.modal = document.getElementById('loginModal');
    el.name = document.getElementById('loginName');
    el.pin = document.getElementById('loginPin');
    el.err = document.getElementById('loginErr');
    el.modalNote = el.modal ? el.modal.querySelector('.modal-note') : null;
    el.labName = el.modal ? el.modal.querySelector('label[for="loginName"]') : null;
    el.labPin = el.modal ? el.modal.querySelector('label[for="loginPin"]') : null;
    el.loginSubmit = el.modal ? el.modal.querySelector('button[type="submit"]') : null;
    el.loginCreate = document.getElementById('loginCreate');

    if (el.btnAccount) el.btnAccount.addEventListener('click', openModal);
    if (el.modal) {
      el.modal.addEventListener('click', function (e) { if (e.target === el.modal) closeModal(); });
      el.modal.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault();
        submit(false);
      });
    }
    if (el.loginCreate) el.loginCreate.addEventListener('click', function () { submit(true); });
    var closeBtn = document.getElementById('loginClose');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    var sess = readSession();
    var accs = accounts();
    if (sess && sess.callsign && accs[sess.callsign.toLowerCase()]) {
      var acc = accs[sess.callsign.toLowerCase()];
      apply(acc.callsign, acc.role || 'player');
    } else {
      apply(null, 'guest');
    }
  }

  return {
    init: init,
    me: function () { return { callsign: me.callsign, role: me.role }; },
    isOperator: function () { return me.role === 'operator'; },
    requireOperator: requireOperator,
    openModal: openModal,
    closeModal: closeModal,
    logout: logout,
    setRole: setRole,
    on: function (fn) { listeners.push(fn); }
  };
})();
