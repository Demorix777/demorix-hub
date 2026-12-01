/* global SIG */
// НАБЛЮДЕНИЕ: камеры игроков через relay, сообщения в игру, отчёты об аномалиях.
(function () {
  'use strict';

  var KEY_RELAY = 'sig.relay.v1';
  var EVENT_RU = {
    figure: 'ФИГУРА',
    shadow: 'СИЛУЭТ',
    whisper: 'ШЁПОТ',
    voice: 'ГОЛОС',
    glitch: 'СБОЙ',
    blackout: 'ПОТЕРЯ СИГНАЛА',
    extra: 'ЛИШНИЙ',
    door: 'ДВЕРЬ',
    steps: 'ШАГИ НАВЕРХУ',
    move: 'СДВИНУЛСЯ ПРЕДМЕТ',
    light: 'МИГАЕТ СВЕТ',
    camera_down: 'КАМЕРА ПОТЕРЯНА'
  };
  var KEY_REPORTS = 'sig.reports.v1';

  var el = {};
  var state = {
    relay: '',
    players: [],
    sid: '',
    lastFrame: 0,
    busy: false,
    seenAnomaly: {},
    cams: [],
    camId: 0,
    audioOn: false,
    devices: [],
    photo: ''
  };

  function $(id) { return document.getElementById(id); }
  function txt(node, value) { if (node) node.textContent = value; }

  function log(line, tag) {
    if (!el.log) return;
    var p = document.createElement('p');
    var time = new Date().toLocaleTimeString('ru-RU', { hour12: false });
    p.innerHTML = '<b>' + time + '</b> ' + (tag ? '<b>' + tag + '</b> ' : '') + escapeHtml(line);
    el.log.insertBefore(p, el.log.firstChild);
    while (el.log.children.length > 120) el.log.removeChild(el.log.lastChild);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function base() {
    return String(state.relay || '').replace(/\/+$/, '');
  }

  function visible() {
    var v = $('view-watch');
    return v && !v.hidden;
  }

  // ── игроки ─────────────────────────────────────────────────────────
  function pollPlayers() {
    if (!base()) return;
    fetch(base() + '/players', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        state.players = (data && data.players) || [];
        renderPlayers();
        txt(el.count, String(state.players.length));
        setState(state.players.length ? 'канал открыт' : 'никого на связи', !!state.players.length);
        if (!state.sid && state.players.length) pick(state.players[0].sid, false);
        if (state.sid && !state.players.some(function (p) { return p.sid === state.sid; })) {
          state.sid = '';
          showNoFrame();
        }
      })
      .catch(function () {
        setState('нет связи с сервером', false);
      });
  }

  function renderPlayers() {
    if (!el.players) return;
    el.players.innerHTML = '';
    if (!state.players.length) {
      el.players.innerHTML = '<p class="watch-empty">никого на связи</p>';
      return;
    }
    state.players.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'watch-player' + (p.sid === state.sid ? ' active' : '');
      b.innerHTML = '<span>' + escapeHtml(p.name) + '<br><small>' + escapeHtml(p.map) + '</small></span><small>' + p.age + ' c</small>';
      b.addEventListener('click', function () { pick(p.sid, true); });
      el.players.appendChild(b);
    });
  }

  function pick(sid, announce) {
    if (!sid) return;
    state.sid = sid;
    var p = state.players.filter(function (x) { return x.sid === sid; })[0];
    renderPlayers();
    txt(el.osdLeft, 'CAM · ' + (p ? p.name : sid));
    txt(el.osdRight, p ? p.map : '');
    if (announce) log('камера ' + (p ? p.name : sid) + ' подключена', 'КАМЕРА');
    refreshFrame(true);
  }

  function showNoFrame() {
    if (el.img) el.img.hidden = true;
    if (el.ph) el.ph.hidden = false;
    txt(el.osdLeft, '');
    txt(el.osdRight, '');
  }

  // ── кадр ───────────────────────────────────────────────────────────
  function refreshFrame(force) {
    if (!base() || !state.sid) { showNoFrame(); return; }
    var now = Date.now();
    if (!force && now - state.lastFrame < 900) return;
    state.lastFrame = now;
    var url = base() + '/frame/' + encodeURI(state.sid) + '?t=' + now;
    var pre = new Image();
    pre.crossOrigin = 'anonymous';
    pre.onload = function () {
      if (el.img) {
        el.img.src = url;
        el.img.hidden = false;
        el.ph.hidden = true;
      }
    };
    pre.onerror = function () { showNoFrame(); };
    pre.src = url;
  }

  // ── лента: аномалии и реплики из игры ───────────────────────────────
  var SND_MAP = [
    { re: /footstep/, fx: 'knock', label: 'ШАГИ', vol: 0.35 },
    { re: /door/, fx: 'knock', label: 'ДВЕРЬ', vol: 0.5 },
    { re: /glass|break/, fx: 'glitch', label: 'СТЕКЛО', vol: 0.5 },
    { re: /explosion|grenade|c4/, fx: 'alarm', label: 'ВЗРЫВ', vol: 0.6 },
    { re: /weapon|shot|gun|fire/, fx: 'ping', label: 'ВЫСТРЕЛ', vol: 0.45 },
    { re: /scream|pain|die/, fx: 'whisper', label: 'КРИК', vol: 0.6 },
    { re: /radio|static/, fx: 'static', label: 'ПОМЕХИ', vol: 0.3 }
  ];

  function handleSound(s) {
    var n = String(s.name || '').toLowerCase();
    if (n.indexOf('voice_end') === 0) return;
    if (n.indexOf('voice_start') === 0) {
      log('говорит: ' + (s.who || 'кто-то'), 'ГОЛОС');
      if (state.audioOn && window.SIG && SIG.audio) SIG.audio.play('whisper', 0.55);
      return;
    }
    var hit = null;
    for (var i = 0; i < SND_MAP.length; i++) {
      if (SND_MAP[i].re.test(n)) { hit = SND_MAP[i]; break; }
    }
    if (!hit) return;
    log(hit.label + (s.who ? ' · ' + s.who : ''), 'ЗВУК');
    if (state.audioOn && window.SIG && SIG.audio) SIG.audio.play(hit.fx, hit.vol);
  }

  function pollSounds() {
    if (!base()) return;
    fetch(base() + '/sounds', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        ((data && data.sounds) || []).forEach(function (s) {
          var key = 's' + s.ts + s.name;
          if (state.seenAnomaly[key]) return;
          state.seenAnomaly[key] = true;
          handleSound(s);
        });
      })
      .catch(function () {});
  }

  function pollFeed() {
    if (!base()) return;
    fetch(base() + '/anomalies', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        ((data && data.anomalies) || []).slice(0, 20).forEach(function (a) {
          if (state.seenAnomaly[a.id]) return;
          state.seenAnomaly[a.id] = true;
          log('аномалия «' + (EVENT_RU[a.event] || a.event) + '» · ' + a.name + ' · ' + a.map, 'СИГНАЛ');
        });
      })
      .catch(function () {});

    fetch(base() + '/feed', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        ((data && data.feed) || []).slice(-10).forEach(function (f) {
          var key = 'f' + f.ts + f.text;
          if (state.seenAnomaly[key]) return;
          state.seenAnomaly[key] = true;
          log(f.text, f.name);
        });
      })
      .catch(function () {});
  }

  // ── звук ────────────────────────────────────────────────────────────
  function loadDevices() {
    if (!base()) return;
    fetch(base() + '/audio/devices', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        state.devices = (data && data.devices) || [];
        el.dev.innerHTML = '';
        var sys = document.createElement('option');
        sys.value = '__system__';
        sys.textContent = 'Системный звук (без микшера)';
        el.dev.appendChild(sys);
        if (!state.devices.length) {
          el.dev.innerHTML = '<option>нет устройств захвата</option>';
          return;
        }
        state.devices.forEach(function (d) {
          var o = document.createElement('option');
          o.value = d;
          o.textContent = d;
          el.dev.appendChild(o);
        });
        var saved = '';
        try { saved = localStorage.getItem('sig.audiodev') || ''; } catch (e) {}
        if (saved === '__system__') el.dev.value = saved;
        else if (saved && state.devices.indexOf(saved) >= 0) el.dev.value = saved;
      })
      .catch(function () { log('список звуковых устройств недоступен', 'ЗВУК'); });
  }

  function toggleAudio() {
    if (!base()) { setState('укажи адрес сервера', false); return; }
    var audio = el.audio;
    if (state.audioOn) {
      try { audio.pause(); } catch (e) {}
      audio.removeAttribute('src');
      audio.load();
      state.audioOn = false;
      el.audioBtn.textContent = 'СЛУХ: ВЫКЛ';
      el.audioBtn.setAttribute('aria-pressed', 'false');
      log('звук выключен', 'ЗВУК');
      return;
    }
    var dev = el.dev.value;
    if (window.SIG && SIG.audio && !SIG.audio.isReady()) SIG.audio.init();
    try { localStorage.setItem('sig.audiodev', dev); } catch (e) {}
    audio.src = base() + '/live.mp3?' + (dev === '__system__' ? '' : 'dev=' + encodeURIComponent(dev) + '&') + 't=' + Date.now();
    audio.volume = Number(el.vol.value) / 100;
    var p = audio.play();
    if (p && p.catch) p.catch(function () { log('браузер не дал включить звук — нажми ещё раз', 'ЗВУК'); });
    state.audioOn = true;
    el.audioBtn.textContent = 'СЛУХ: ВКЛ';
    el.audioBtn.setAttribute('aria-pressed', 'true');
    log('слушаю: ' + dev, 'ЗВУК');
  }

  // ── камеры игрока (список с игры, выбор вручную) ────────────────────
  function pollCams() {
    if (!base() || !state.sid) return;
    fetch(base() + '/cams?sid=' + encodeURIComponent(state.sid), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        state.cams = (data && data.cams) || [];
        renderCams();
      })
      .catch(function () {});
  }

  function renderCams() {
    if (!el.cams) return;
    el.cams.innerHTML = '';
    txt(el.camCount, String(state.cams.length));
    if (!state.cams.length) {
      el.cams.innerHTML = '<p class="watch-empty">игра ещё не присылала список</p>';
      return;
    }
    state.cams.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'watch-player cam-row' + (c.id === state.camId ? ' active' : '') + (c.alive ? '' : ' dead');
      b.innerHTML = '<span>' + escapeHtml(c.name || ('CAM ' + c.id)) +
        '<br><small>' + Number(c.freq || 0).toFixed(2) + ' MHz</small></span>' +
        '<small class="st">' + (c.alive ? 'LIVE' : 'ОБОРВАНО') + '</small>';
      b.addEventListener('click', function () { selectCam(c); });
      el.cams.appendChild(b);
    });
  }

  function selectCam(c) {
    if (!c || !c.alive) { log('камера ' + (c && c.name || '') + ' не отвечает', 'КАМЕРА'); return; }
    state.camId = c.id;
    renderCams();
    log('выбрана камера ' + (c.name || c.id), 'КАМЕРА');
    if (!base() || !state.sid) return;
    fetch(base() + '/select?sid=' + encodeURIComponent(state.sid), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cam: c.id })
    }).catch(function () { log('не удалось переключить камеру', 'ОШИБКА'); });
  }

  // ── сообщение в игру ────────────────────────────────────────────────
  function sendMessage() {
    if (!base()) { setState('укажи адрес сервера', false); return; }
    var text = (el.msg.value || '').trim();
    if (!text) return;
    if (!state.sid) { log('сначала подключись к камере', 'ОШИБКА'); return; }
    fetch(base() + '/msg?sid=' + encodeURIComponent(state.sid), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, from: observerName() })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.ok) {
          log('→ ' + text, 'ОТПРАВЛЕНО');
          el.msg.value = '';
        } else {
          log('не ушло: ' + ((data && data.error) || 'ошибка'), 'ОШИБКА');
        }
      })
      .catch(function () { log('сервер не ответил', 'ОШИБКА'); });
  }

  // ── голос в игру ────────────────────────────────────────────────────
  var rec = null;
  var recChunks = [];
  var recTimer = null;

  function toggleTalk() {
    if (rec) { try { rec.stop(); } catch (e) {} return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      log('браузер не умеет запись голоса', 'ГОЛОС');
      return;
    }
    if (!base() || !state.sid) { log('сначала подключись к камере', 'ГОЛОС'); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      recChunks = [];
      try {
        rec = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      } catch (e) {
        rec = new MediaRecorder(stream);
      }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        clearTimeout(recTimer);
        var blob = new Blob(recChunks, { type: 'audio/webm' });
        rec = null;
        el.talk.textContent = 'ГОВОРИТЬ';
        el.talk.setAttribute('aria-pressed', 'false');
        if (blob.size < 1500) { log('слишком короткая запись', 'ГОЛОС'); return; }
        sendVoice(blob);
      };
      rec.start();
      el.talk.textContent = '■ СТОП';
      el.talk.setAttribute('aria-pressed', 'true');
      log('запись… говори', 'ГОЛОС');
      recTimer = setTimeout(function () { if (rec) rec.stop(); }, 20000);
    }).catch(function () { log('нет доступа к микрофону', 'ГОЛОС'); });
  }

  function sendVoice(blob) {
    fetch(base() + '/voice?sid=' + encodeURIComponent(state.sid) + '&from=' + encodeURIComponent(observerName()), {
      method: 'POST',
      headers: { 'Content-Type': 'audio/webm' },
      body: blob
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) log('голос ушёл ' + Math.round(blob.size / 1024) + ' КБ → mp3 ' + Math.round(d.size / 1024) + ' КБ', 'ГОЛОС');
        else log('голос не ушёл: ' + ((d && d.error) || 'ошибка'), 'ГОЛОС');
      })
      .catch(function () { log('посредник не ответил', 'ГОЛОС'); });
  }

  function observerName() {
    try {
      if (window.SIG && SIG.account && SIG.account.current) {
        var acc = SIG.account.current();
        if (acc && acc.callsign) return acc.callsign;
      }
    } catch (e) {}
    return 'наблюдатель';
  }

  function setState(text, open) {
    txt(el.state, text);
    if (el.state) el.state.classList.toggle('chip-live', !!open);
  }

  // ── отчёты ─────────────────────────────────────────────────────────
  function openReport() {
    if (!state.sid) { log('нет камеры для снимка', 'ОШИБКА'); return; }
    state.photo = '';
    var p = state.players.filter(function (x) { return x.sid === state.sid; })[0];
    el.repAnomaly.value = '';
    el.repBody.value = '';
    txt(el.repPhotoHint, 'кадр приложится автоматически');
    if (el.repPhoto) { el.repPhoto.classList.remove('on'); el.repPhoto.src = ''; }
    el.modal.hidden = false;
    el.repAnomaly.focus();

    // снимок текущего кадра
    try {
      var img = el.img;
      if (img && img.complete && img.naturalWidth) {
        var c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        state.photo = c.toDataURL('image/jpeg', 0.72);
        el.repPhoto.src = state.photo;
        el.repPhoto.classList.add('on');
        txt(el.repPhotoHint, (p ? p.name : '') + ' · ' + (p ? p.map : '') + ' · кадр приложен');
      }
    } catch (e) {
      txt(el.repPhotoHint, 'кадр не удалось снять (CORS)');
    }
  }

  function saveReport(download) {
    var anomaly = (el.repAnomaly.value || '').trim();
    var body = (el.repBody.value || '').trim();
    if (!anomaly) { el.repAnomaly.focus(); return; }
    var p = state.players.filter(function (x) { return x.sid === state.sid; })[0] || {};
    var rep = {
      observer: observerName(),
      anomaly: anomaly,
      body: body,
      sid: state.sid,
      name: p.name || '',
      map: p.map || '',
      frequency: (window.SIG && SIG.receiver && SIG.receiver.freq) ? Number(SIG.receiver.freq()).toFixed(2) : '',
      photo: state.photo || null,
      ts: Date.now()
    };

    if (download) {
      downloadDoc(rep);
      return;
    }

    // локальный архив (работает и без сервера)
    try {
      var list = JSON.parse(localStorage.getItem(KEY_REPORTS) || '[]');
      list.unshift(rep);
      localStorage.setItem(KEY_REPORTS, JSON.stringify(list.slice(0, 60)));
    } catch (e) {}

    if (base()) {
      fetch(base() + '/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rep)
      }).then(function () { log('отчёт сохранён на сервере', 'ОТЧЁТ'); }).catch(function () {});
    }
    log('отчёт «' + anomaly + '» сохранён', 'ОТЧЁТ');
    el.modal.hidden = true;
  }

  function downloadDoc(rep) {
    var when = new Date(rep.ts).toLocaleString('ru-RU');
    var html = '<html><head><meta charset="utf-8"><style>' +
      'body{font:12pt/1.5 Georgia,serif;color:#111;margin:40px}' +
      'h1{font:600 16pt Arial;letter-spacing:.08em;margin:0 0 4px}' +
      'h2{font:600 11pt Arial;color:#555;margin:0 0 24px}' +
      'table{border-collapse:collapse;margin:0 0 18px}td{padding:3px 14px 3px 0;vertical-align:top}' +
      'td.k{font:600 10pt Arial;color:#666;text-transform:uppercase;letter-spacing:.06em}' +
      'p.body{white-space:pre-wrap;margin:0 0 18px}' +
      'img{max-width:520px;border:1px solid #bbb}' +
      '.sig{margin-top:36px;font:10pt Arial;color:#777;border-top:1px solid #ccc;padding-top:8px}' +
      '</style></head><body>' +
      '<h1>ОТЧЁТ ОБ АНОМАЛИИ</h1><h2>SIGNAL//RECEIVER · канал наблюдения</h2>' +
      '<table>' +
      '<tr><td class="k">аномалия</td><td>' + escapeHtml(rep.anomaly) + '</td></tr>' +
      '<tr><td class="k">игрок</td><td>' + escapeHtml(rep.name || '—') + '</td></tr>' +
      '<tr><td class="k">карта</td><td>' + escapeHtml(rep.map || '—') + '</td></tr>' +
      '<tr><td class="k">частота</td><td>' + escapeHtml(rep.frequency || '—') + ' MHz</td></tr>' +
      '<tr><td class="k">наблюдатель</td><td>' + escapeHtml(rep.observer) + '</td></tr>' +
      '<tr><td class="k">время</td><td>' + escapeHtml(when) + '</td></tr>' +
      '</table>' +
      '<p class="body">' + escapeHtml(rep.body || '—') + '</p>' +
      (rep.photo ? '<img src="' + rep.photo + '" alt="кадр">' : '') +
      '<div class="sig">SIGNAL//RECEIVER · документ сформирован автоматически</div>' +
      '</body></html>';

    var blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'otchet-' + new Date(rep.ts).toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.doc';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    log('документ отчёта скачан', 'ОТЧЁТ');
    el.modal.hidden = true;
  }

  // ── инициализация ──────────────────────────────────────────────────
  function connect() {
    var url = (el.relay.value || '').trim().replace(/\/+$/, '');
    if (!url) return;
    state.relay = url;
    try { localStorage.setItem(KEY_RELAY, url); } catch (e) {}
    state.sid = '';
    pollPlayers();
    pollFeed();
    pollSounds();
    pollCams();
    loadDevices();
    log('подключение к ' + url, 'СВЯЗЬ');
  }

  function init() {
    el.log = $('watchLog');
    el.players = $('watchPlayers');
    el.count = $('watchCount');
    el.state = $('watchState');
    el.img = $('watchImg');
    el.ph = $('watchPlaceholder');
    el.osdLeft = $('watchOsd') && $('watchOsd').children[0];
    el.relay = $('watchRelay');
    el.msg = $('watchMsg');
    el.dev = $('watchDev');
    el.audio = $('watchAudioEl');
    el.audioBtn = $('watchAudio');
    el.vol = $('watchVol');
    el.talk = $('watchTalk');
    el.cams = $('watchCams');
    el.camCount = $('watchCamCount');
    el.modal = $('reportModal');
    el.repAnomaly = $('repAnomaly');
    el.repBody = $('repBody');
    el.repPhoto = $('repPhoto');
    el.repPhotoHint = $('repPhotoHint');
    if (!el.log) return;

    // OSD: две строки внутри плашки
    var osd = $('watchOsd');
    if (osd) {
      osd.innerHTML = '<span></span><span></span>';
      el.osdLeft = osd.children[0];
      el.osdRight = osd.children[1];
    }

    var saved = '';
    try { saved = localStorage.getItem(KEY_RELAY) || ''; } catch (e) {}
    if (saved) {
      el.relay.value = saved;
    } else if (location.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(location.hostname)) {
      el.relay.value = 'http://127.0.0.1:8787';
    } else {
      el.relay.value = '';
      el.relay.placeholder = 'адрес посредника: https://…trycloudflare.com';
    }

    $('watchConnect').addEventListener('click', connect);
    el.audioBtn.addEventListener('click', toggleAudio);
    el.talk.addEventListener('click', toggleTalk);
    el.vol.addEventListener('input', function () {
      if (el.audio) el.audio.volume = Number(el.vol.value) / 100;
    });
    $('watchSend').addEventListener('click', sendMessage);
    $('watchRandom').addEventListener('click', function () {
      if (!state.players.length) { log('нет камер', 'ОШИБКА'); return; }
      var p = state.players[Math.floor(Math.random() * state.players.length)];
      pick(p.sid, true);
    });
    $('watchReport').addEventListener('click', openReport);
    $('watchArchive').addEventListener('click', function () {
      var list = [];
      try { list = JSON.parse(localStorage.getItem(KEY_REPORTS) || '[]'); } catch (e) {}
      log('отчётов в архиве: ' + list.length, 'АРХИВ');
      list.slice(0, 6).forEach(function (r) {
        log(new Date(r.ts).toLocaleString('ru-RU') + ' · ' + r.anomaly + ' · ' + (r.name || '—'), 'АРХИВ');
      });
    });
    $('repCancel').addEventListener('click', function () { el.modal.hidden = true; });
    $('repSave').addEventListener('click', function () { saveReport(false); });
    $('repDoc').addEventListener('click', function () { saveReport(true); });
    el.msg.addEventListener('keydown', function (e) { if (e.key === 'Enter') sendMessage(); });
    el.relay.addEventListener('keydown', function (e) { if (e.key === 'Enter') connect(); });

    setInterval(function () { if (visible()) { pollPlayers(); pollFeed(); pollSounds(); pollCams(); } }, 3000);
    setInterval(function () { if (visible()) refreshFrame(false); }, 1000);

    if (el.relay.value) state.relay = el.relay.value;
    window.SIG = window.SIG || {};
    SIG.watch = {
      connect: connect,
      players: function () { return state.players.slice(); },
      pick: pick,
      send: function (text) { el.msg.value = text; sendMessage(); },
      openReport: openReport,
      reports: function () {
        try { return JSON.parse(localStorage.getItem(KEY_REPORTS) || '[]'); } catch (e) { return []; }
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
