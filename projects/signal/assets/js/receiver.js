/* receiver.js — приёмник: частота, каналы (серверы), камеры, синтетический эфир.
   Видео/фото подхватываются из assets/media.json по id камеры. */
window.SIG = window.SIG || {};

SIG.receiver = (function () {
  'use strict';

  var MIN = 87, MAX = 108, STEP = 0.05;

  var CHANNELS = [
    {
      id: 'dust2', freq: 87.60, name: 'DUST2 // 24-7', map: 'de_dust2',
      server: 'srcds://91.211.4.17:27015', tag: 'PUB',
      cams: [
        { id: 'd2-a', name: 'CAM 01 · A-SITE', status: 'live' },
        { id: 'd2-long', name: 'CAM 02 · LONG A', status: 'live' },
        { id: 'd2-tun', name: 'CAM 03 · TUNNELS', status: 'empty' },
        { id: 'd2-ct', name: 'CAM 04 · CT SPAWN', status: 'offline' }
      ]
    },
    {
      id: 'flatgrass', freq: 91.20, name: 'GM_FLATGRASS', map: 'gm_flatgrass',
      server: 'gmod://sandbox.local:27015', tag: 'SANDBOX',
      cams: [
        { id: 'fg-spawn', name: 'CAM 01 · SPAWN', status: 'empty' },
        { id: 'fg-hills', name: 'CAM 02 · HILLS', status: 'empty' },
        { id: 'fg-under', name: 'CAM 03 · UNDERPASS', status: 'offline' }
      ]
    },
    {
      id: 'backrooms', freq: 96.40, name: 'LEVEL 0 // NO EXIT', map: 'backrooms_lvl0',
      server: 'rtsp://10.13.0.7/lvl0', tag: 'ARCHIVE',
      cams: [
        { id: 'bc-hall', name: 'CAM 01 · HALL A', status: 'live' },
        { id: 'bc-room', name: 'CAM 02 · ROOM 04', status: 'offline' },
        { id: 'bc-unknown', name: 'CAM 03 · ??', status: 'empty' }
      ]
    },
    {
      id: 'nuketown', freq: 101.70, name: 'NUKETOWN 24-7', map: 'mp_nuketown',
      server: 'srcds://nuketown.eu:27018', tag: 'DM',
      cams: [
        { id: 'nk-road', name: 'CAM 01 · ROAD', status: 'live' },
        { id: 'nk-yard', name: 'CAM 02 · YARD', status: 'live' },
        { id: 'nk-roof', name: 'CAM 03 · ROOF', status: 'empty' }
      ]
    },
    {
      id: 'void', freq: 104.90, name: 'TEST_MAP_VOID', map: 'test_void',
      server: 'localhost:27005', tag: 'NOMAP', note: 'геометрия отсутствует',
      cams: [
        { id: 'void-1', name: 'CAM 01 · VOID', status: 'offline' }
      ]
    },
    {
      id: 'mirror', freq: 107.30, name: 'SOURCE TV // MIRROR', map: '—',
      server: 'rtsp://loopback/self', tag: '?',
      cams: [
        { id: 'mirror-0', name: 'CAM 00 · ВЫ', status: 'live' }
      ],
      hidden: true
    },

    /* ---- вне сетки: 108.0—111.6 ---- */
    {
      id: 'oob1', band: 'oob', freq: 108.40, name: 'NO CARRIER / TEST', map: 'unknown',
      server: '—', tag: 'TEST',
      cams: [{ id: 'oob-1', name: 'CAM 01 · PATTERN', status: 'empty' }]
    },
    {
      id: 'oob2', band: 'oob', freq: 109.70, name: 'ВЫХОД', map: 'exit',
      server: 'rtsp://exit/0', tag: '?',
      cams: [{ id: 'oob-2', name: 'CAM 01 · ДВЕРЬ', status: 'live' }]
    },
    {
      id: 'oob3', band: 'oob', freq: 111.20, name: 'СЧЁТ', map: 'count',
      server: 'unknown', tag: '17/16',
      cams: [{ id: 'oob-3', name: 'CAM 01 · СЧЁТЧИК', status: 'live' }]
    },

    /* ---- короткие волны: 60—70 ---- */
    {
      id: 'sw1', band: 'sw', freq: 61.20, name: 'ДАЛЕКО', map: 'long_wave',
      server: 'sw://61.2', tag: 'SW',
      cams: [{ id: 'sw-1', name: 'CAM 01 · ГОРИЗОНТ', status: 'empty' }]
    },
    {
      id: 'sw2', band: 'sw', freq: 66.60, name: 'ПОВТОР', map: 'repeat',
      server: 'sw://66.6', tag: 'LOOP',
      cams: [{ id: 'sw-2', name: 'CAM 01 · ЭХО', status: 'live' }]
    },

    /* ---- 0.00 ---- */
    {
      id: 'carrier', band: 'zero', freq: 0, name: 'НЕСУЩАЯ', map: '—',
      server: '—', tag: '0.00',
      cams: [{ id: 'carrier-0', name: 'CAM 00 · ВЫ', status: 'live' }]
    }
  ];

  /* Диапазоны. Последний — не частота, а финал. */
  var BANDS = [
    { id: 'fm', label: 'FM', min: 87, max: 108, need: null },
    { id: 'oob', label: 'OOB', min: 108.0, max: 111.6, need: 'фрагментов: 4' },
    { id: 'sw', label: 'SW', min: 60, max: 70, need: 'фрагментов: 8 + запись' },
    { id: 'zero', label: '0.00', min: 0, max: 0, need: 'записей: 4' }
  ];

  var state = {
    freq: MIN,
    band: 'fm',
    channel: null,
    camIndex: 0,
    lastCam: {},
    camsOff: {},
    kill: false,
    coords: { x: 50, y: 70 },
    hasCoords: false,
    startedAt: Date.now(),
    scanning: false,
    mode: 'demo'
  };

  var el = {}, ctx2d = null, W = 320, H = 180;
  var img = null, buf32 = null;
  var walkers = {};
  var listeners = [];
  var lastDraw = 0, lastOsd = 0, glitchUntil = 0, scanTimer = null;
  var mediaEl = null;

  /* ---------- утилиты ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad(n, l) { n = String(n); while (n.length < l) n = '0' + n; return n; }
  function fmtFreq(f) { return pad(f.toFixed(2), 6); }
  function hhmmss(ms) {
    var s = Math.floor(ms / 1000);
    return pad(Math.floor(s / 3600), 2) + ':' + pad(Math.floor(s / 60) % 60, 2) + ':' + pad(s % 60, 2);
  }
  function nearestChannel(f) {
    var best = null, bestD = 1e9;
    for (var i = 0; i < CHANNELS.length; i++) {
      if ((CHANNELS[i].band || 'fm') !== state.band) continue;
      var d = Math.abs(CHANNELS[i].freq - f);
      if (d < bestD) { bestD = d; best = CHANNELS[i]; }
    }
    return { ch: best, diff: bestD };
  }
  function currentCam() {
    if (!state.channel) return null;
    return state.channel.cams[state.camIndex] || state.channel.cams[0] || null;
  }
  function camOff(cam) {
    return !!cam && (state.kill || cam.status === 'offline' || !!state.camsOff[cam.id]);
  }
  function channelStatus(ch) {
    var live = 0, empty = 0, off = 0;
    ch.cams.forEach(function (c) {
      var st = state.camsOff[c.id] ? 'offline' : c.status;
      if (st === 'live') live++; else if (st === 'empty') empty++; else off++;
    });
    if (live) return 'live';
    if (empty) return 'empty';
    return 'off';
  }
  function emit() {
    listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
  }

  /* ---------- настройка ---------- */
  function setFreq(f, silent) {
    f = clamp(Math.round(f / STEP) * STEP, MIN, MAX);
    state.freq = Math.round(f * 100) / 100;
    var n = nearestChannel(state.freq);
    var wasLocked = !!state.channel;
    state.channel = n.diff < 0.021 ? n.ch : null;
    if (state.channel && state.lastCam[state.channel.id] != null) {
      state.camIndex = clamp(state.lastCam[state.channel.id], 0, state.channel.cams.length - 1);
    }
    if (state.channel && !wasLocked) {
      // новый захват несущей
      state.camIndex = 0;
      mountMedia();
      if (window.SIG.audio) SIG.audio.play('ping', 0.5);
      var lockCh = state.channel;
      var pg = window.SIG.state && SIG.state.get();
      if (pg) {
        if (!pg.discovered) pg.discovered = {};
        if (!pg.discovered[lockCh.id]) {
          pg.discovered[lockCh.id] = 1;
          SIG.state.note('ПОЙМАНА НЕСУЩАЯ: ' + lockCh.name, false);
        }
      }
      if (lockCh.id === 'carrier' && window.SIG.shell) {
        setTimeout(function () { SIG.shell.playEnding(false); }, 800);
      }
    }
    if (!state.channel && wasLocked) {
      mountMedia();
    }
    renderFreq();
    renderChannels();
    renderCams();
    updateSignalAudio();
    if (!silent) emit();
  }

  function updateSignalAudio() {
    if (!window.SIG.audio || !SIG.audio.isReady()) return;
    if (!state.channel) {
      var n = nearestChannel(state.freq);
      SIG.audio.setSignal(clamp(n.diff / 0.6, 0.25, 1), false);
    } else {
      SIG.audio.setSignal(0, true);
    }
  }

  /* ---------- диапазоны ---------- */
  function bandById(id) {
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].id === id) return BANDS[i];
    return null;
  }
  function bandUnlocked(id) {
    if (id === 'fm') return true;
    var p = window.SIG.state && SIG.state.get();
    return !!(p && p.bands && p.bands[id]);
  }
  function renderBands() {
    if (!el.bands) return;
    el.bands.innerHTML = '';
    BANDS.forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'band' +
        (state.band === b.id ? ' active' : '') +
        (bandUnlocked(b.id) ? '' : ' locked') +
        (b.id === 'zero' ? ' zero' : '');
      btn.textContent = b.label;
      btn.title = bandUnlocked(b.id) ? 'диапазон ' + b.label : 'закрыто · ' + (b.need || '');
      btn.addEventListener('click', function () { setBand(b.id); });
      el.bands.appendChild(btn);
    });
  }
  function setBand(id) {
    var b = bandById(id);
    if (!b) return;
    if (!bandUnlocked(id)) {
      if (SIG.ui) SIG.ui.toast('ДИАПАЗОН ЗАКРЫТ · ' + (b.need || ''), 2400);
      return;
    }
    if (state.band === id) return;
    state.band = id;
    MIN = b.min; MAX = b.max;
    if (el.freqRange) {
      if (id === 'zero') {
        el.freqRange.min = 0; el.freqRange.max = 0.05; el.freqRange.step = 0.05; el.freqRange.value = 0;
      } else {
        el.freqRange.min = b.min; el.freqRange.max = b.max; el.freqRange.step = STEP;
      }
    }
    if (el.dialRange) el.dialRange.textContent = id === 'zero' ? '0.00' : b.min.toFixed(1) + ' — ' + b.max.toFixed(1);
    stopScan();
    setFreq(id === 'zero' ? 0 : b.min);
    if (window.SIG.state) SIG.state.note('диапазон: ' + b.label, false);
    renderBands();
  }
  function refreshBands() { renderBands(); }

  function renameChannel(id, name) {
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === id) {
        CHANNELS[i].name = String(name || '').slice(0, 40) || CHANNELS[i].name;
        renderChannels();
        updateOsd(true);
        emit();
        return true;
      }
    }
    return false;
  }
  function renameCurrent(name) {
    if (!state.channel) return false;
    return renameChannel(state.channel.id, name);
  }

  function step(dir) {
    stopScan();
    setFreq(state.freq + dir * STEP);
  }

  function jumpChannel(dir) {
    stopScan();
    var list = CHANNELS.slice().sort(function (a, b) { return a.freq - b.freq; });
    var idx = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].freq <= state.freq + 0.001) idx = i;
    }
    var next = list[(idx + (dir > 0 ? 1 : -1) + list.length) % list.length];
    setFreq(next.freq);
  }

  function tuneTo(chId) {
    stopScan();
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === chId) { setFreq(CHANNELS[i].freq); return true; }
    }
    return false;
  }

  function startScan() {
    if (state.scanning) return;
    state.scanning = true;
    if (el.btnScan) el.btnScan.classList.add('active');
    scanTimer = setInterval(function () {
      var f = state.freq + STEP;
      if (f > MAX + 0.001) f = MIN;
      setFreq(f);
      if (state.channel) {
        setTimeout(stopScan, 420);
      }
    }, 70);
  }
  function stopScan() {
    if (!state.scanning) return;
    state.scanning = false;
    clearInterval(scanTimer); scanTimer = null;
    if (el.btnScan) el.btnScan.classList.remove('active');
  }
  function toggleScan() { if (state.scanning) stopScan(); else startScan(); }

  function setCam(i) {
    if (!state.channel) return;
    var cams = state.channel.cams;
    state.camIndex = ((i % cams.length) + cams.length) % cams.length;
    state.lastCam[state.channel.id] = state.camIndex;
    mountMedia();
    renderCams();
    if (window.SIG.state) SIG.state.tick('cams', 1);
    if (window.SIG.audio) SIG.audio.play('knock', 0.5);
    emit();
  }

  function setCamOff(camId, off) {
    state.camsOff[camId] = !!off;
    if (off) state.kill = false;
    mountMedia(); renderChannels(); renderCams(); emit();
  }

  function killAll(on) {
    state.kill = !!on;
    mountMedia(); renderChannels(); renderCams(); updateSignalAudio(); emit();
  }

  function setCoords(x, y) {
    state.coords.x = clamp(Math.round(x), 0, 100);
    state.coords.y = clamp(Math.round(y), 0, 100);
    state.hasCoords = true;
    updateOsd(true);
    emit();
  }

  /* ---------- DOM ---------- */
  function mountMedia() {
    if (!el.media) return;
    if (mediaEl) {
      if (mediaEl.tagName === 'VIDEO') { try { mediaEl.pause(); } catch (e) {} }
      mediaEl = null;
    }
    el.media.innerHTML = '';
    var cam = currentCam();
    var m = cam && !camOff(cam) ? SIG.media.camera(cam.id) : null;
    if (m) {
      var node;
      if (m.kind === 'image') {
        node = document.createElement('img');
        node.alt = cam.name;
      } else {
        node = document.createElement('video');
        node.muted = true; node.loop = true; node.autoplay = true; node.playsInline = true;
      }
      node.src = m.src;
      el.media.appendChild(node);
      mediaEl = node;
      if (node.tagName === 'VIDEO') { node.play().catch(function () {}); }
      el.crt.classList.add('has-media');
      state.mode = 'media';
    } else {
      el.crt.classList.remove('has-media');
      state.mode = 'demo';
    }
  }

  function renderChannels() {
    if (!el.chanList) return;
    el.chanList.innerHTML = '';
    var shown = 0, total = 0;
    CHANNELS.forEach(function (ch) {
      if ((ch.band || 'fm') !== state.band) return;
      total++;
      var st = channelStatus(ch);
      var li = document.createElement('li');
      li.className = 'chan' + (state.channel && state.channel.id === ch.id ? ' active' : '');
      li.dataset.id = ch.id;
      li.innerHTML =
        '<span class="chan-freq">' + ch.freq.toFixed(2) + '</span>' +
        '<span class="chan-name">' + ch.name + '</span>' +
        '<span class="dot-' + (st === 'live' ? 'live' : st === 'empty' ? 'empty' : 'off') + '"></span>';
      li.addEventListener('click', function () { tuneTo(ch.id); });
      el.chanList.appendChild(li);
      shown++;
    });
    if (el.chanCount) el.chanCount.textContent = shown + '/' + total;
  }

  function renderCams() {
    if (!el.camTabs) return;
    el.camTabs.innerHTML = '';
    if (!state.channel) return;
    state.channel.cams.forEach(function (cam, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cam-tab' + (i === state.camIndex ? ' active' : '') + (camOff(cam) ? ' off' : '');
      b.textContent = cam.name;
      b.addEventListener('click', function () { setCam(i); });
      el.camTabs.appendChild(b);
    });
  }

  function renderFreq() {
    if (el.freqRead) el.freqRead.textContent = fmtFreq(state.freq);
    if (el.freqRange) el.freqRange.value = state.freq.toFixed(2);
    var span = MAX - MIN;
    var pct = span > 0 ? (state.freq - MIN) / span : 0;
    if (el.dialNeedle) el.dialNeedle.style.left = (pct * 100) + '%';
    if (el.lockLabel) {
      el.lockLabel.textContent = state.channel ? 'ЗАХВАТ' : 'ПОИСК';
      el.lockLabel.classList.toggle('locked', !!state.channel);
    }
    var n = nearestChannel(state.freq);
    var power = state.channel ? 0.97 : clamp(1 - n.diff / 0.5, 0, 0.94);
    renderSMeter(power);
    if (el.infoSig) el.infoSig.textContent = Math.round(power * 100) + '%';
    if (el.infoServer) el.infoServer.textContent = state.channel ? state.channel.server : '—';
    if (el.infoMap) el.infoMap.textContent = state.channel ? state.channel.map : '—';
    if (el.infoCoords) el.infoCoords.textContent = 'X ' + state.coords.x + ' Y ' + state.coords.y;
  }

  function renderSMeter(power) {
    if (!el.smeter) return;
    var bars = el.smeter.children;
    var level = Math.round(power * bars.length);
    for (var i = 0; i < bars.length; i++) {
      bars[i].className = i < level ? ('on' + (i > bars.length * 0.8 ? ' hot' : i > bars.length * 0.55 ? ' warm' : '')) : '';
    }
  }

  function updateOsd(force) {
    var now = performance.now();
    if (!force && now - lastOsd < 110) return;
    lastOsd = now;
    var cam = currentCam();
    var off = !cam || camOff(cam);
    var d = new Date();
    var tc = pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2) + ':' + pad(Math.floor(d.getMilliseconds() / 40), 2);

    if (el.osdTl) {
      el.osdTl.textContent = state.channel
        ? (cam ? cam.name : 'КАМЕРА —')
        : 'НЕТ НЕСУЩЕЙ · ' + fmtFreq(state.freq) + ' MHz';
    }
    if (el.feedTitle) {
      el.feedTitle.textContent = state.kill
        ? 'SOURCE TV — ПЕРЕДАЧА ОСТАНОВЛЕНА'
        : 'SOURCE TV — ' + (state.channel ? (cam ? cam.name : 'НЕТ КАМЕРЫ') : 'ПОИСК НЕСУЩЕЙ');
    }
    if (el.feedLive) {
      var liveNow = !!(cam && !off && cam.status === 'live' && !state.kill);
      el.feedLive.textContent = state.kill ? 'OFF' : !cam ? 'NO SIGNAL' : off ? 'OFFLINE' : (cam.status === 'live' ? 'LIVE' : 'ARCHIVE');
      el.feedLive.classList.toggle('off', !liveNow);
    }
    if (el.osdTr) el.osdTr.textContent = tc;
    if (el.osdBl) {
      el.osdBl.textContent = state.channel
        ? 'MAP ' + state.channel.map + ' · X ' + state.coords.x + ' Y ' + state.coords.y
        : 'SEARCHING ' + (MIN.toFixed(1)) + '—' + MAX.toFixed(1);
    }
    if (el.osdBr) {
      var mode = state.mode === 'media' ? 'MEDIA' : 'DEMO';
      el.osdBr.textContent = 'MODE: ' + mode + ' · ' + (state.channel ? state.channel.tag : 'NO CARRIER');
    }
    if (el.recDot) {
      el.recDot.style.visibility = (cam && !off && cam.status === 'live') ? 'visible' : 'hidden';
    }
    if (el.osdCenter) {
      var msg = '';
      if (state.kill) msg = 'ПЕРЕДАЧА ОСТАНОВЛЕНА';
      else if (!state.channel) msg = 'ПОИСК НЕСУЩЕЙ';
      else if (!cam) msg = 'КАМЕРА НЕДОСТУПНА';
      else if (off) msg = 'НЕТ СИГНАЛА';
      else if (cam.status === 'empty') msg = 'НИКОГО';
      el.osdCenter.innerHTML = msg ? '<span>' + msg + '</span>' : '';
    }
    if (el.infoCam) {
      el.infoCam.textContent = cam ? cam.name + (camOff(cam) ? ' (off)' : '') : '—';
    }
    if (el.infoUptime) el.infoUptime.textContent = hhmmss(Date.now() - state.startedAt);
  }

  /* ---------- отрисовка эфира ---------- */
  function walkerFor(id) {
    if (!walkers[id]) {
      walkers[id] = { x: 0.5, z: 0.55, tx: 0.5, tz: 0.55, next: 0 };
    }
    return walkers[id];
  }

  function stepWalker(w, t, active) {
    if (!active) return;
    if (t > w.next) {
      w.tx = 0.12 + Math.random() * 0.76;
      w.tz = 0.15 + Math.random() * 0.85;
      w.next = t + 1400 + Math.random() * 4200;
    }
    w.x += (w.tx - w.x) * 0.018;
    w.z += (w.tz - w.z) * 0.018;
  }

  function drawScene(t) {
    if (!ctx2d) return;
    var cam = currentCam();
    var locked = !!state.channel;
    var off = !locked || !cam || camOff(cam);
    var hasMedia = el.crt && el.crt.classList.contains('has-media');
    if (hasMedia) return;

    var amp = off ? (state.kill ? 24 : 130) : (cam.status === 'empty' ? 48 : 62);
    var base = off ? 6 : 16;
    var v, p = 0;
    for (var i = 0; i < buf32.length; i++) {
      v = base + Math.random() * amp;
      buf32[i] = 0xff000000 | ((v * 0.88) << 16) | ((v * 0.94) << 8) | (v * 0.80);
    }
    // катящаяся полоса
    var rollY = Math.floor((t / 22) % (H + 40)) - 20;
    for (var y = Math.max(0, rollY); y < Math.min(H, rollY + 14); y++) {
      var row = y * W;
      for (var x = 0; x < W; x++) {
        var c = buf32[row + x];
        var r0 = c & 0xff, g0 = (c >> 8) & 0xff, b0 = (c >> 16) & 0xff;
        buf32[row + x] = 0xff000000 | ((Math.min(255, b0 * 1.5)) << 16) | ((Math.min(255, g0 * 1.35)) << 8) | Math.min(255, r0 * 1.2);
      }
    }
    // редкий сбой строк
    if (t > glitchUntil && Math.random() < 0.012) glitchUntil = t + 90 + Math.random() * 160;
    if (t < glitchUntil) {
      var gy = Math.floor(Math.random() * H);
      var shift = Math.floor((Math.random() - 0.5) * 18);
      var copy = buf32.slice(gy * W, gy * W + W);
      for (var k = 0; k < W; k++) {
        buf32[gy * W + ((k + shift + W) % W)] = copy[k];
      }
    }
    ctx2d.putImageData(img, 0, 0);

    if (!locked) return;

    // схема помещения / сетка пола
    var horizon = H * 0.44;
    ctx2d.save();
    ctx2d.strokeStyle = 'rgba(206,216,210,0.13)';
    ctx2d.lineWidth = 1;
    var phase = (t / 3200) % 1;
    for (var fi = 0; fi < 10; fi++) {
      var tt = (fi / 10 + phase * 0.1) % 1;
      var fy = horizon + Math.pow(tt, 2.1) * (H - horizon);
      ctx2d.beginPath(); ctx2d.moveTo(0, fy); ctx2d.lineTo(W, fy); ctx2d.stroke();
      var cy = horizon - Math.pow(tt, 2.1) * horizon;
      ctx2d.beginPath(); ctx2d.moveTo(0, cy); ctx2d.lineTo(W, cy); ctx2d.stroke();
    }
    for (var ri = -7; ri <= 7; ri++) {
      ctx2d.beginPath(); ctx2d.moveTo(W / 2 + ri * 10, horizon); ctx2d.lineTo(W / 2 + ri * 86, H); ctx2d.stroke();
      ctx2d.beginPath(); ctx2d.moveTo(W / 2 + ri * 10, horizon); ctx2d.lineTo(W / 2 + ri * 86, 0); ctx2d.stroke();
    }
    ctx2d.strokeStyle = 'rgba(216,226,219,0.26)';
    ctx2d.beginPath(); ctx2d.moveTo(0, horizon); ctx2d.lineTo(W, horizon); ctx2d.stroke();

    // силуэт
    if (cam.status === 'live' && !off) {
      var w = walkerFor(cam.id);
      stepWalker(w, t, true);
      var sx = W / 2 + (w.x - 0.5) * W * 0.62 * w.z;
      var sy = horizon + Math.pow(w.z, 1.7) * (H - horizon - 6);
      var sc = 0.4 + w.z;
      var bw = 8 * sc, bh = 22 * sc;
      ctx2d.fillStyle = 'rgba(4,10,6,0.88)';
      ctx2d.fillRect(sx - bw / 2, sy - bh, bw, bh);
      ctx2d.beginPath(); ctx2d.arc(sx, sy - bh - bw * 0.45, bw * 0.34, 0, 6.2832); ctx2d.fill();
      ctx2d.fillStyle = 'rgba(220,230,224,0.08)';
      ctx2d.fillRect(sx - bw / 2 - 2, sy - bh - 2, bw + 4, bh + 2);
    }

    // метка координат оператора
    if (state.hasCoords && !off) {
      var mx = W * state.coords.x / 100;
      var my = H * state.coords.y / 100;
      ctx2d.strokeStyle = 'rgba(255,180,92,0.8)';
      ctx2d.beginPath();
      ctx2d.moveTo(mx - 7, my); ctx2d.lineTo(mx + 7, my);
      ctx2d.moveTo(mx, my - 7); ctx2d.lineTo(mx, my + 7);
      ctx2d.stroke();
      ctx2d.beginPath(); ctx2d.arc(mx, my, 4, 0, 6.2832); ctx2d.stroke();
    }
    ctx2d.restore();
  }

  function loop(t) {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    if (t - lastDraw < 33) return;
    lastDraw = t;
    drawScene(t);
    updateOsd(false);
  }

  /* ---------- снимок ---------- */
  function snapshot() {
    var c = document.createElement('canvas');
    c.width = 192; c.height = 108;
    var g = c.getContext('2d');
    g.fillStyle = '#04100a';
    g.fillRect(0, 0, c.width, c.height);
    try {
      // кадр в архив берём с плёночного слоя, если он включён — иначе архив
      // выглядит чище эфира и выбивается из записи
      var vc = document.getElementById('vhsCanvas');
      if (document.body.classList.contains('vhs-on') && vc && vc.width) {
        g.drawImage(vc, 0, 0, c.width, c.height);
      } else if (mediaEl) {
        if (mediaEl.tagName === 'VIDEO' && mediaEl.readyState >= 2) {
          g.drawImage(mediaEl, 0, 0, c.width, c.height);
        } else if (mediaEl.tagName === 'IMG') {
          g.drawImage(mediaEl, 0, 0, c.width, c.height);
        }
      } else if (el.canvas) {
        g.drawImage(el.canvas, 0, 0, c.width, c.height);
      }
    } catch (e) { /* tainted canvas — оставляем пустой кадр */ }
    try { return c.toDataURL('image/jpeg', 0.55); } catch (e) { return ''; }
  }

  function describe() {
    var cam = currentCam();
    return {
      freq: state.freq,
      channelId: state.channel ? state.channel.id : null,
      channel: state.channel ? state.channel.name : null,
      map: state.channel ? state.channel.map : null,
      cam: cam ? cam.name : null,
      coords: 'X ' + state.coords.x + ' Y ' + state.coords.y,
      mode: state.mode
    };
  }

  /* ---------- инициализация ---------- */
  function init() {
    el.crt = document.getElementById('crt');
    el.canvas = document.getElementById('noise');
    el.media = document.getElementById('mediaLayer');
    el.feedTitle = document.getElementById('feedTitle');
    el.feedLive = document.getElementById('feedLive');
    el.camTabs = document.getElementById('camTabs');
    el.chanList = document.getElementById('chanList');
    el.chanCount = document.getElementById('chanCount');
    el.bands = document.getElementById('bands');
    el.freqRead = document.getElementById('freqRead');
    el.freqRange = document.getElementById('freqRange');
    el.dialNeedle = document.getElementById('dialNeedle');
    el.dialRange = document.getElementById('dialRange');
    el.lockLabel = document.getElementById('lockLabel');
    el.smeter = document.getElementById('smeter');
    el.osdTl = document.getElementById('osdTl');
    el.osdTr = document.getElementById('osdTr');
    el.osdBl = document.getElementById('osdBl');
    el.osdBr = document.getElementById('osdBr');
    el.osdCenter = document.getElementById('osdCenter');
    el.recDot = document.getElementById('recDot');
    el.infoServer = document.getElementById('infoServer');
    el.infoMap = document.getElementById('infoMap');
    el.infoCam = document.getElementById('infoCam');
    el.infoCoords = document.getElementById('infoCoords');
    el.infoSig = document.getElementById('infoSig');
    el.infoUptime = document.getElementById('infoUptime');
    el.btnPrev = document.getElementById('btnPrev');
    el.btnNext = document.getElementById('btnNext');
    el.btnScan = document.getElementById('btnScan');

    if (el.canvas) {
      W = el.canvas.width; H = el.canvas.height;
      ctx2d = el.canvas.getContext('2d');
      img = ctx2d.createImageData(W, H);
      buf32 = new Uint32Array(img.data.buffer);
    }

    // шкала
    if (el.dialTicks) {
      for (var i = 0; i <= 42; i++) {
        var tick = document.createElement('i');
        if (i % 6 === 0) tick.className = 'major';
        el.dialTicks.appendChild(tick);
      }
    }
    // S-метр
    if (el.smeter) {
      for (var s = 0; s < 12; s++) el.smeter.appendChild(document.createElement('i'));
    }

    if (el.freqRange) {
      el.freqRange.min = MIN; el.freqRange.max = MAX; el.freqRange.step = STEP;
      el.freqRange.addEventListener('input', function () {
        stopScan();
        setFreq(parseFloat(el.freqRange.value), true);
        emit();
      });
    }
    if (el.btnPrev) el.btnPrev.addEventListener('click', function () { step(-1); });
    if (el.btnNext) el.btnNext.addEventListener('click', function () { step(1); });
    if (el.btnScan) el.btnScan.addEventListener('click', toggleScan);

    document.addEventListener('keydown', function (e) {
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      if (document.body.classList.contains('console-open')) return;
      if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { jumpChannel(1); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { jumpChannel(-1); e.preventDefault(); }
    });

    renderChannels();
    renderCams();
    renderBands();
    setFreq(MIN, true);
    updateOsd(true);
    requestAnimationFrame(loop);

    // счётчики для каталога: тишина и зеркало
    setInterval(function () {
      if (document.hidden || !window.SIG.state) return;
      if (!state.channel) SIG.state.tick('quiet', 1);
      else if (state.channel.id === 'mirror') SIG.state.tick('mirror', 1);
    }, 1000);
  }

  return {
    init: init,
    freq: function () { return state.freq; },
    tune: setFreq,
    tuneTo: tuneTo,
    setBand: setBand,
    refreshBands: refreshBands,
    renameChannel: renameChannel,
    renameCurrent: renameCurrent,
    step: step,
    jumpChannel: jumpChannel,
    toggleScan: toggleScan,
    setCam: setCam,
    nextCam: function () { setCam(state.camIndex + 1); },
    setCamOff: setCamOff,
    killAll: killAll,
    setCoords: setCoords,
    snapshot: snapshot,
    describe: describe,
    getState: function () { return state; },
    channels: CHANNELS,
    onUpdate: function (fn) { listeners.push(fn); }
  };
})();
