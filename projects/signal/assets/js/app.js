/* app.js — заставка в стиле Source 2007/2009, запуск приёмника, часы, звук. */
window.SIG = window.SIG || {};

(function () {
  'use strict';

  var PHASES = [
    { at: 0, line: 'Инициализация ядра…', log: 'core.dll ................. OK' },
    { at: 14, line: 'Чтение манифеста ресурсов…', log: 'manifest.vpk ............. OK' },
    { at: 30, line: 'Пре-кэширование карт…', log: 'de_dust2.bsp ............. OK' },
    { at: 48, line: 'Калибровка тюнера 87.0—108.0…', log: 'tuner.cal ................ OK' },
    { at: 66, line: 'Подключение к ретрансляторам…', log: 'relay 1/4 ................ OK' },
    { at: 84, line: 'Поиск несущей…', log: 'carrier .................. FOUND' },
    { at: 97, line: 'Открытие эфира…', log: 'welcome.' }
  ];

  var TIPS = [
    'СОВЕТ: нажмите ~ чтобы открыть консоль разработчика',
    'СОВЕТ: камеры листаются вкладками под экраном',
    'СОВЕТ: частота 107.3 не входит в официальную сетку вещания',
    'СОВЕТ: квадраты времени фиксируют то, что вы не должны были видеть',
    'СОВЕТ: команда help — если у вас есть доступ'
  ];

  var p = 0, last = 0, phaseIdx = -1, ready = false, started = false, loading = false;
  var el = {}, tipIdx = 0, tipTimer = null, introTimer = null;

  function frame(t) {
    if (started) return;
    if (!loading) { last = t; requestAnimationFrame(frame); return; }
    if (!last) last = t;
    var dt = Math.min(140, t - last);
    last = t;

    if (!ready) {
      p = Math.min(100, p + dt / 30);
      if (el.fill) el.fill.style.width = p + '%';
      if (el.pct) el.pct.textContent = Math.round(p) + '%';
      if (el.speed) el.speed.textContent = (160 + Math.round(Math.random() * 480)) + ' KB/s';
      var idx = 0;
      for (var i = 0; i < PHASES.length; i++) if (p >= PHASES[i].at) idx = i;
      setPhase(idx);
      if (p >= 100) makeReady();
    }
    requestAnimationFrame(frame);
  }

  function setPhase(idx) {
    if (idx === phaseIdx) return;
    phaseIdx = idx;
    var ph = PHASES[idx];
    if (!ph) return;
    if (el.line) el.line.textContent = ph.line;
    if (el.log) {
      var d = document.createElement('div');
      d.innerHTML = '<b>&gt;</b> ' + ph.log;
      el.log.appendChild(d);
      while (el.log.children.length > 4) el.log.removeChild(el.log.firstChild);
    }
  }

  function startLoading() {
    if (loading || started) return;
    loading = true;
    el.intro.hidden = true;
    el.loadScreen.hidden = false;
    last = 0;
    rotateTip();
    tipTimer = setInterval(rotateTip, 3400);
  }

  function rotateTip() {
    if (!el.tip) return;
    el.tip.textContent = TIPS[tipIdx % TIPS.length];
    tipIdx++;
  }

  function makeReady() {
    ready = true;
    clearInterval(tipTimer);
    if (el.fill) el.fill.style.width = '100%';
    if (el.pct) el.pct.textContent = '100%';
    if (el.line) el.line.textContent = 'Готово.';
    if (el.tip) el.tip.textContent = 'СИГНАЛ НАЙДЕН · 87.6 MHz';
    if (el.foot) {
      el.foot.textContent = 'НАЖМИТЕ ЛЮБУЮ КЛАВИШУ';
      el.foot.classList.add('ready');
    }
  }

  function onKey(e) {
    if (started) return;
    if (e.key === 'Tab' || e.key === 'F5' || e.key === 'F12') return;
    if (!loading) { startLoading(); return; }
    if (ready) start();
  }

  function onClick(e) {
    if (started) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (!loading) { startLoading(); return; }
    if (ready) { start(); return; }
    p = Math.min(96, p + 18);
  }

  function start() {
    if (started) return;
    started = true;
    clearInterval(tipTimer);

    try { SIG.audio.init(); } catch (e) { /* без звука тоже работает */ }

    el.loader.classList.add('gone');
    setTimeout(function () { if (el.loader) el.loader.style.display = 'none'; }, 600);

    el.app.hidden = false;

    SIG.state.init();
    SIG.receiver.init();
    SIG.timecuts.init();
    SIG.catalog.init();
    SIG.operator.init();
    SIG.devconsole.init();
    SIG.account.init();
    SIG.shell.init();

    clock();
    setInterval(clock, 1000);

    toast('ЭФИР ОТКРЫТ · 87.0 — 108.0 MHz', 2400);
    document.body.classList.add('is-live');
  }

  function clock() {
    var d = new Date();
    var t = [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) {
      return ('0' + n).slice(-2);
    }).join(':');
    if (el.clock) el.clock.textContent = t;
  }

  var toastTimer = null;
  function toast(text, ms) {
    var node = document.getElementById('toast');
    if (!node) return;
    node.textContent = text;
    node.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.classList.remove('on'); }, ms || 2200);
  }
  SIG.ui = { toast: toast };

  function initSoundButton() {
    var b = document.getElementById('btnSound');
    if (!b) return;
    b.addEventListener('click', function () {
      if (!SIG.audio.isReady()) SIG.audio.init();
      var muted = SIG.audio.toggleMute();
      b.textContent = muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
      b.setAttribute('aria-pressed', String(!muted));
      toast(muted ? 'ЗВУК ВЫКЛЮЧЕН' : 'ЗВУК ВКЛЮЧЁН', 1400);
    });
  }

  function init() {
    el.loader = document.getElementById('loader');
    el.intro = document.getElementById('intro');
    el.loadScreen = document.getElementById('loadScreen');
    el.fill = document.getElementById('loadFill');
    el.line = document.getElementById('loadLine');
    el.pct = document.getElementById('loadPct');
    el.speed = document.getElementById('loadSpeed');
    el.log = document.getElementById('loadLog');
    el.foot = document.getElementById('loadFoot');
    el.tip = document.getElementById('loadTip');
    el.clock = document.getElementById('clock');
    el.app = document.getElementById('app');

    initSoundButton();

    el.loader.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);

    // короткая идентификация студии, потом экран загрузки
    introTimer = setTimeout(startLoading, 1700);

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && SIG.audio) SIG.audio.resume();
    });

    requestAnimationFrame(frame);
    SIG.media.load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
