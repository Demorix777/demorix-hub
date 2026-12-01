/* gate.js — раздел «Эфир» закрыт на переделку. Вход по коду доступа.
   Код не хранится открытым текстом (base64), но защита всё равно локальная:
   это арг-заглушка, а не пароль на сервере. */
window.SIG = window.SIG || {};

(function () {
  'use strict';

  var KEY = 'sig.gate.air.v1';
  var CODE = atob('NDMyMQ==');        // 4321
  var tries = 0;

  function el(id) { return document.getElementById(id); }

  function open() {
    document.body.classList.remove('air-locked');
    var g = el('airGate');
    if (g) g.hidden = true;
    blockNav(false);
    try { localStorage.setItem(KEY, 'open'); } catch (e) {}
  }

  function lock() {
    document.body.classList.add('air-locked');
    var g = el('airGate');
    if (g) g.hidden = false;
    blockNav(true);
    var input = el('gateCode');
    if (input) {
      input.value = '';
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 60);
    }
  }

  /* пока раздел закрыт, вкладки не переключаются: клик по навигации только
     напоминает про код */
  function blockNav(on) {
    var nav = el('mainNav');
    if (!nav) return;
    nav.classList.toggle('nav-locked', !!on);
    if (on && !nav.__gateBound) {
      nav.__gateBound = true;
      nav.addEventListener('click', function (e) {
        if (!document.body.classList.contains('air-locked')) return;
        e.preventDefault();
        e.stopPropagation();
        var msg = el('gateMsg');
        if (msg) {
          msg.style.color = '#d15a44';
          msg.textContent = 'сначала код доступа';
        }
        var input = el('gateCode');
        if (input) { try { input.focus(); } catch (err) {} }
      }, true);
    }
  }

  function submit() {
    var input = el('gateCode');
    var msg = el('gateMsg');
    if (!input) return;
    var val = String(input.value || '').trim();
    if (val === CODE) {
      if (msg) { msg.textContent = 'доступ разрешён'; msg.style.color = '#8fd08a'; }
      setTimeout(open, 320);
      return;
    }
    tries += 1;
    if (msg) {
      msg.style.color = '#d15a44';
      msg.textContent = tries >= 3
        ? 'код не подходит · попыток ' + tries
        : 'неверный код доступа';
    }
    input.value = '';
    input.classList.add('shake');
    setTimeout(function () { input.classList.remove('shake'); }, 420);
  }

  function init() {
    var stored = null;
    try { stored = localStorage.getItem(KEY); } catch (e) {}
    if (stored === 'open') open(); else lock();

    var go = el('gateGo');
    if (go) go.addEventListener('click', submit);

    var input = el('gateCode');
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
      });
      input.addEventListener('input', function () {
        input.value = input.value.replace(/\D/g, '').slice(0, 8);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  SIG.gate = { open: open, lock: lock };
})();
