/* vhs.js — плёночный слой: эфир выглядит как кассета VHS, а не как цифровой поток.
   Берёт текущий кадр камеры (видео или фото) и перерисовывает его с полосами
   сопровождения, расщеплением цвета, выпадениями и зерном. Выключение: команда vhs. */
window.SIG = window.SIG || {};

SIG.vhs = (function () {
  'use strict';

  var KEY = 'sig.vhs.v1';
  var W = 480, H = 270;

  var canvas = null, ctx = null;
  var grain = null, gctx = null, gimg = null;

  var enabled = true;
  var level = 2;              // 1 — мягко, 2 — обычно, 3 — убитая кассета
  var last = 0, started = false;

  var band = { y: 0, h: 12, dx: 0, until: 0 };
  var sweep = { y: -20, speed: 0, next: 0 };   // редкая полоса автотрекинга
  var roll = 0;               // редкая «прокрутка» кадра по вертикали
  var rollTarget = 0;

  function load() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (v) {
        enabled = v.on !== false;
        if (v.level >= 1 && v.level <= 3) level = v.level;
      }
    } catch (e) { /* приватный режим — остаёмся на умолчаниях */ }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ on: enabled, level: level })); } catch (e) {}
  }

  function apply() {
    document.body.classList.toggle('vhs-on', !!enabled);
    document.body.setAttribute('data-vhs', 'l' + level);
  }

  function ready() {
    if (canvas) return true;
    canvas = document.getElementById('vhsCanvas');
    if (!canvas) return false;
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    grain = document.createElement('canvas');
    grain.width = 160;
    grain.height = 90;
    gctx = grain.getContext('2d');
    gimg = gctx.createImageData(160, 90);
    return true;
  }

  /* кадр, который сейчас в эфире: видео камеры или фото */
  function source() {
    var layer = document.getElementById('mediaLayer');
    if (!layer) return null;
    for (var i = 0; i < layer.children.length; i++) {
      var n = layer.children[i];
      if (n.tagName === 'VIDEO' && n.readyState >= 2) return n;
      if (n.tagName === 'IMG' && n.complete && n.naturalWidth > 0) return n;
    }
    return null;
  }

  function grainStep(k) {
    var d = gimg.data;
    for (var p = 0; p < d.length; p += 4) {
      var v = 80 + Math.random() * 110;
      d[p] = d[p + 1] = d[p + 2] = v;
      d[p + 3] = 255;
    }
    gctx.putImageData(gimg, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.05 * k;
    ctx.drawImage(grain, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(t) {
    var s = source();
    if (!ctx) return;
    if (!s) { ctx.clearRect(0, 0, W, H); return; }

    var k = level;

    // редкая прокрутка кадра: кассета «поймала» синхросигнал и отпустила
    if (Math.random() < 0.004) rollTarget = (Math.random() - 0.5) * 9;
    else if (Math.random() < 0.05) rollTarget = 0;
    roll = roll + (rollTarget - roll) * 0.35;

    // лёгкое дрожание всего кадра — у кассеты нет привязки к синхросигналу
    var jx = (Math.random() - 0.5) * 1.4 * k;
    var jy = (Math.random() - 0.5) * 0.9 * k;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#040606';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(s, jx, jy + roll, W, H);

    // расщепление цвета по каналам: красный уходит вправо, синий влево
    if (k >= 2) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.13 * k;
      ctx.filter = 'saturate(3) hue-rotate(-45deg) blur(.6px)';
      ctx.drawImage(s, jx + 1.8 * k, jy + roll, W, H);
      ctx.filter = 'saturate(3) hue-rotate(130deg) blur(.6px)';
      ctx.drawImage(s, jx - 1.8 * k, jy + roll, W, H);
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // полоса сопровождения: едет вниз и тянет за собой изображение
    if (t > band.until) {
      band.y = Math.random() * H * 0.85;
      band.h = 4 + Math.random() * 16 * k;
      band.dx = (Math.random() - 0.5) * 24 * k;
      band.until = t + 250 + Math.random() * 900;
    }
    band.y = (band.y + 0.5 + Math.random() * 0.8) % H;
    ctx.drawImage(s, band.dx, band.y, W, band.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, band.y, W, Math.max(1, band.h * 0.25));
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // выпадения сигнала — короткие белые штрихи
    var drops = Math.round(Math.random() * 2.2 * k);
    for (var i = 0; i < drops; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.12 + Math.random() * 0.32).toFixed(3) + ')';
      ctx.fillRect(Math.random() * W, Math.random() * H, 6 + Math.random() * 44, 1 + Math.random() * 1.6);
    }

    // полоса автотрекинга: раз в 6–11 секунд проходит сверху вниз
    if (t > sweep.next) {
      sweep.y = -16;
      sweep.speed = 2.2 + Math.random() * 1.8;
      sweep.next = t + 6000 + Math.random() * 5000;
    }
    if (sweep.y < H + 16) {
      sweep.y += sweep.speed;
      var sh = 10 + Math.random() * 6;
      ctx.drawImage(s, 0, sweep.y, W, sh);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, sweep.y, W, 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      for (var q = 0; q < 8; q++) {
        ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.25).toFixed(3) + ')';
        ctx.fillRect(Math.random() * W, sweep.y + Math.random() * sh, 4 + Math.random() * 22, 1);
      }
    }

    // шум в головке: мусорная строка внизу кадра
    var hs = 2 + k;
    ctx.fillStyle = 'rgba(6,8,8,.55)';
    ctx.fillRect(0, H - hs, W, hs);
    for (var j = 0; j < 26 * k; j++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.3).toFixed(3) + ')';
      ctx.fillRect(Math.random() * W, H - hs + Math.random() * hs, 2 + Math.random() * 7, 1);
    }

    grainStep(k);
  }

  function loop(t) {
    requestAnimationFrame(loop);
    if (document.hidden || !enabled) return;
    if (t - last < 40) return;      // ~25 кадров в секунду, как у кассеты
    last = t;
    if (!ready()) return;
    draw(t);
  }

  function start() {
    if (started) return;
    started = true;
    requestAnimationFrame(loop);
  }

  function set(on) {
    enabled = !!on;
    apply();
    save();
    if (enabled) { ready(); start(); }
    else if (ctx) ctx.clearRect(0, 0, W, H);
    return enabled;
  }

  function setLevel(n) {
    level = Math.max(1, Math.min(3, Number(n) || 2));
    apply();
    save();
    return level;
  }

  load();
  if (document.body) apply();
  else document.addEventListener('DOMContentLoaded', apply, { once: true });
  document.addEventListener('DOMContentLoaded', function () { ready(); start(); }, { once: true });

  return {
    init: function () { ready(); start(); apply(); },
    toggle: function () { return set(!enabled); },
    on: function () { return set(true); },
    off: function () { return set(false); },
    level: setLevel,
    get: function () { return { on: enabled, level: level }; }
  };
})();
