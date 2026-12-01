/* shell.js — навигация между видами, финальная сцена. */
window.SIG = window.SIG || {};

SIG.shell = (function () {
  'use strict';

  var currentView = 'air';
  var endingOpen = false;

  var END_LINES = [
    { t: '0.00 MHz', dim: true, d: 700 },
    { t: 'несущая найдена', d: 900 },
    { t: 'здесь нет камер. здесь нет карты.', dim: true, d: 1000 },
    { t: 'есть только тот, кто держит сигнал.', d: 1100 },
    { t: 'ты слушал её сорок пять секунд.', d: 900 },
    { t: 'она слушала дольше.', d: 1300 },
    { t: 'канал 107.3 — это ты.', d: 1000 },
    { t: 'ЗАПИСЬ ДОБАВЛЕНА В КАТАЛОГ: НЕСУЩАЯ', dim: true, d: 1400 },
    { t: 'нажми «вернуться», если хочешь и дальше думать, что это просто сайт', dim: true, d: 1200 }
  ];

  function show(view) {
    if (view === 'operator' && !SIG.account.isOperator()) {
      SIG.account.openModal();
      return;
    }
    currentView = view;
    document.querySelectorAll('.view').forEach(function (v) {
      v.hidden = v.getAttribute('data-view') !== view;
    });
    document.querySelectorAll('.navtab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-view') === view);
    });
    if (view === 'catalog' && window.SIG.catalog) SIG.catalog.render();
    if (view === 'operator' && window.SIG.operator) {
      // присутствие обновится по таймеру, но дадим ему пинок
      SIG.bus.send({ type: 'hello', callsign: SIG.account.me().callsign || 'гость', role: SIG.account.me().role, freq: SIG.receiver.getState().freq.toFixed(2) });
    }
    try {
      if (view === 'air') history.replaceState(null, '', location.pathname + location.search);
      else history.replaceState(null, '', '#' + view);
    } catch (e) {}
  }

  function current() { return currentView; }

  function playEnding(force) {
    if (endingOpen) return;
    var p = SIG.state.get();
    if (!force && p.flags.ending) return;
    endingOpen = true;

    var root = document.getElementById('ending');
    var lines = document.getElementById('endingLines');
    var btn = document.getElementById('endingClose');
    if (!root || !lines) return;
    lines.innerHTML = '';
    btn.style.opacity = '0';
    root.hidden = false;
    document.body.style.overflow = 'hidden';

    var delay = 500;
    END_LINES.forEach(function (line) {
      var d = document.createElement('div');
      if (line.dim) d.className = 'dim';
      d.textContent = line.t;
      setTimeout(function () { lines.appendChild(d); }, delay);
      delay += line.d;
    });

    setTimeout(function () { btn.style.opacity = '1'; }, delay + 400);

    p.flags.ending = true;
    if (!p.cards.carrier) p.cards.carrier = { base: p.counters.total, layer: 2 };
    else p.cards.carrier.layer = 2;
    SIG.state.note('ФИНАЛ: несущая на 0.00', true);
    SIG.state.save();
    if (SIG.audio) SIG.audio.play('voice', 0.8);

    btn.onclick = function () {
      root.hidden = true;
      document.body.style.overflow = '';
      endingOpen = false;
      show('catalog');
      if (SIG.catalog) SIG.catalog.render();
    };
  }

  function init() {
    document.querySelectorAll('.navtab').forEach(function (tab) {
      tab.addEventListener('click', function () { show(tab.getAttribute('data-view')); });
    });

    var hash = (location.hash || '').replace('#', '');
    if (hash === 'catalog' || hash === 'operator') show(hash);

    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace('#', '');
      if (h === 'air') show('air');
      else if (h === 'catalog') show('catalog');
      else if (h === 'operator') show('operator');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var entity = document.querySelector('.entity');
      if (entity && entity.parentNode) {
        entity.parentNode.removeChild(entity);
        document.body.style.overflow = '';
        if (SIG.catalog) SIG.catalog.render();
        return;
      }
      var modal = document.getElementById('loginModal');
      if (modal && !modal.hidden) SIG.account.closeModal();
    });
  }

  return {
    init: init,
    show: show,
    current: current,
    playEnding: playEnding
  };
})();
