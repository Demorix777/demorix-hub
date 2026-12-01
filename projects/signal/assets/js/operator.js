/* operator.js — пульт: эфир, сбои, события, запись, кто слушает, журнал. */
window.SIG = window.SIG || {};

SIG.operator = (function () {
  'use strict';

  var el = {};
  var peers = {};
  var recordings = [];
  var recording = false;
  var glitchTimer = null;
  var AUDIT_KEY = 'sig.audit.v2';
  var audit = [];
  var helloTimer = null;

  /* ---------- журнал действий ---------- */
  function loadAudit() {
    try { audit = JSON.parse(localStorage.getItem(AUDIT_KEY)) || []; } catch (e) { audit = []; }
  }
  function saveAudit() {
    try { localStorage.setItem(AUDIT_KEY, JSON.stringify(audit.slice(0, 60))); } catch (e) {}
  }
  function logAction(text) {
    var d = new Date();
    var t = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
    audit.unshift({ t: t, text: text });
    if (audit.length > 60) audit.length = 60;
    saveAudit();
    renderAudit();
  }

  function toast(msg, ms) { if (SIG.ui) SIG.ui.toast(msg, ms || 2000); }

  function exec(line, label) {
    if (!SIG.account.requireOperator()) return false;
    SIG.devconsole.run(line, false);
    logAction(label || line);
    return true;
  }

  /* ---------- глитч ---------- */
  function applyGlitch(power, dur, silent) {
    var layer = document.getElementById('glitchLayer');
    if (!layer) return;
    power = Math.max(1, Math.min(3, power || 2));
    layer.classList.remove('on', 'p2', 'p3');
    void layer.offsetWidth;
    layer.classList.add('on');
    if (power >= 2) layer.classList.add('p2');
    if (power >= 3) layer.classList.add('p3');
    if (power >= 3) document.body.classList.add('glitch-black');
    if (!silent && SIG.audio) SIG.audio.play(power >= 3 ? 'alarm' : 'static', 0.7);
    clearTimeout(glitchTimer);
    glitchTimer = setTimeout(function () {
      layer.classList.remove('on', 'p2', 'p3');
      document.body.classList.remove('glitch-black');
    }, Math.max(600, (dur || 3) * 1000));
  }

  function fireGlitch(power, dur) {
    if (!SIG.account.requireOperator()) return;
    applyGlitch(power, dur, false);
    SIG.bus.send({ type: 'fx', name: 'glitch', power: power, dur: dur });
    logAction('сбой · сила ' + power + ' · ' + dur + 'с');
    toast('СБОЙ ЗАПУЩЕН · ' + power + '/' + dur + 'с', 1600);
  }

  /* ---------- вкладки ---------- */
  function bindTabs() {
    var tabs = document.querySelectorAll('.optab');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        document.querySelectorAll('.op-pane').forEach(function (p) {
          p.hidden = p.getAttribute('data-pane') !== tab.getAttribute('data-pane');
        });
      });
    });
  }

  /* ---------- эфир ---------- */
  function bindAir() {
    var box = document.getElementById('opFx');
    if (box && SIG.audio) {
      SIG.audio.getFxNames().forEach(function (name) {
        var b = document.createElement('button');
        b.className = 'btn'; b.type = 'button'; b.textContent = name;
        b.addEventListener('click', function () { exec('play ' + name, 'звук: ' + name); });
        box.appendChild(b);
      });
    }
    if (el.sayGo) {
      el.sayGo.addEventListener('click', function () {
        var text = (el.say.value || '').trim();
        if (!text) return toast('ПУСТО', 1200);
        exec('say ' + text, 'передача: ' + text.slice(0, 60));
        el.say.value = '';
      });
    }
    if (el.say) {
      el.say.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); el.sayGo.click(); }
      });
    }
  }

  /* ---------- сбой ---------- */
  function bindGlitch() {
    function val() {
      var p = parseInt(el.gp.value, 10), d = parseInt(el.gd.value, 10);
      if (el.gv) el.gv.textContent = p + ' · ' + d + 'с';
      return { p: p, d: d };
    }
    if (el.gp) el.gp.addEventListener('input', val);
    if (el.gd) el.gd.addEventListener('input', val);
    if (el.ggo) el.ggo.addEventListener('click', function () {
      var v = val();
      fireGlitch(v.p, v.d);
    });
    document.querySelectorAll('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-preset');
        if (p === 'carrier') fireGlitch(2, 6);
        else if (p === 'intercept') fireGlitch(3, 3);
        else if (p === 'black') fireGlitch(3, 4);
      });
    });
  }

  /* ---------- события ---------- */
  function bindEvents() {
    if (el.cut) el.cut.addEventListener('click', function () { exec('cut', 'вброс квадрата времени'); });
    if (el.kill) el.kill.addEventListener('click', function () { exec('kill', 'камеры вырублены'); });
    if (el.revive) el.revive.addEventListener('click', function () { exec('revive', 'передача восстановлена'); });
    if (el.swap) el.swap.addEventListener('click', function () {
      if (!SIG.account.requireOperator()) return;
      SIG.receiver.nextCam();
      logAction('подмена потока');
      toast('ПОТОК ПОДМЕНЁН', 1400);
    });
    if (el.rename) el.rename.addEventListener('click', function () {
      if (!SIG.account.requireOperator()) return;
      var st = SIG.receiver.getState();
      if (!st.channel) return toast('НЕТ НЕСУЩЕЙ', 1400);
      var name = window.prompt('Новое имя канала', st.channel.name);
      if (!name) return;
      SIG.receiver.renameCurrent(name);
      SIG.bus.send({ type: 'rename', chId: st.channel.id, name: name });
      logAction('канал переименован: ' + name);
    });
    if (el.inject) el.inject.addEventListener('click', function () {
      if (!SIG.account.requireOperator()) return;
      var it = SIG.timecuts.addNow ? SIG.timecuts.addNow() : SIG.timecuts.spawn(true);
      logAction('вброшен фрагмент');
      toast(it ? 'ФРАГМЕНТ В АРХИВЕ · ' + it.label : 'НЕ ПОЛУЧИЛОСЬ', 1600);
    });
    if (el.unlockAll) el.unlockAll.addEventListener('click', function () {
      if (!SIG.account.requireOperator()) return;
      var p = SIG.state.get();
      SIG.catalog.entities.forEach(function (e) {
        p.cards[e.id] = { base: 0, layer: 2 };
      });
      p.bands.oob = p.bands.sw = p.bands.zero = true;
      SIG.state.note('оператор открыл весь каталог', true);
      SIG.state.saveSoon();
      SIG.receiver.refreshBands();
      SIG.catalog.render();
      logAction('тест: каталог открыт');
      toast('КАТАЛОГ ОТКРЫТ ЦЕЛИКОМ', 1800);
    });
    if (el.ending) el.ending.addEventListener('click', function () {
      if (!SIG.account.requireOperator()) return;
      if (SIG.shell) SIG.shell.playEnding(true);
      logAction('тест: финал');
    });
    if (el.reset) el.reset.addEventListener('click', function () {
      if (!SIG.account.requireOperator()) return;
      if (!window.confirm('Сбросить прогресс этого аккаунта?')) return;
      SIG.state.reset();
      SIG.catalog.render();
      SIG.receiver.refreshBands();
      logAction('прогресс сброшен');
      toast('ПРОГРЕСС СБРОШЕН', 1600);
    });
  }

  /* ---------- запись ---------- */
  function addRecording(blob, kind, label) {
    var url = URL.createObjectURL(blob);
    var item = { id: 'rec' + Date.now(), url: url, kind: kind, label: label, t: Date.now() };
    recordings.unshift(item);
    renderRecordings();
    return item;
  }

  function renderRecordings() {
    if (!el.recs) return;
    if (!recordings.length) {
      el.recs.innerHTML = '<p class="op-hint">Записей нет. Нажми «Записать 10 сек» — пишется текущий кадр эфира.</p>';
      return;
    }
    el.recs.innerHTML = '';
    recordings.forEach(function (r) {
      var card = document.createElement('div');
      card.className = 'rec-card';
      var v = document.createElement('video');
      v.src = r.url; v.controls = true; v.loop = true; v.muted = true; v.playsInline = true;
      var meta = document.createElement('div');
      meta.className = 'rec-meta';
      meta.textContent = r.label + ' · ' + Math.round(r.size / 1024) + ' KB';
      var actions = document.createElement('div');
      actions.className = 'rec-actions';
      var dl = document.createElement('a');
      dl.className = 'btn'; dl.textContent = 'Скачать'; dl.href = r.url; dl.download = 'signal_' + r.id + '.webm';
      var air = document.createElement('button');
      air.className = 'btn'; air.type = 'button'; air.textContent = 'В эфир';
      air.addEventListener('click', function () {
        if (!SIG.account.requireOperator()) return;
        var st = SIG.receiver.getState();
        var cam = st.channel && st.channel.cams[st.camIndex];
        if (!cam) return toast('СНАЧАЛА ПОЙМАЙ НЕСУЩУЮ', 1600);
        SIG.media.all().cameras[cam.id] = { kind: 'video', src: r.url };
        SIG.receiver.setCam(st.camIndex);
        SIG.bus.send({ type: 'media', camId: cam.id, kind: 'video', src: r.url });
        logAction('запись в эфире: ' + cam.name);
        toast('ЗАПИСЬ В ЭФИРЕ · ' + cam.name, 1800);
      });
      actions.appendChild(dl); actions.appendChild(air);
      card.appendChild(v); card.appendChild(meta); card.appendChild(actions);
      el.recs.appendChild(card);
    });
  }

  function record(seconds) {
    if (recording) return toast('УЖЕ ПИШУ', 1200);
    if (!SIG.account.requireOperator()) return;
    if (!window.MediaRecorder) return toast('БРАУЗЕР НЕ УМЕЕТ ЗАПИСЬ', 2000);

    var src = document.getElementById('noise');
    var live = document.querySelector('#mediaLayer video, #mediaLayer img');
    var c = document.createElement('canvas');
    c.width = 640; c.height = 360;
    var g = c.getContext('2d');
    var mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    var rec;
    try {
      rec = new MediaRecorder(c.captureStream(25), { mimeType: mime, videoBitsPerSecond: 1400000 });
    } catch (e) {
      return toast('НЕ УДАЛОСЬ НАЧАТЬ ЗАПИСЬ', 2000);
    }
    var chunks = [];
    var stopAt = Date.now() + seconds * 1000;
    var done = false;
    recording = true;
    if (el.rec) { el.rec.disabled = true; el.rec.textContent = '● ИДЁТ ЗАПИСЬ…'; }
    if (el.recHint) el.recHint.textContent = 'пишу ' + seconds + ' секунд';

    function draw() {
      if (done) return;
      g.fillStyle = '#050707'; g.fillRect(0, 0, 640, 360);
      try {
        if (live && live.tagName === 'VIDEO' && live.readyState >= 2) g.drawImage(live, 0, 0, 640, 360);
        else if (live && live.tagName === 'IMG') g.drawImage(live, 0, 0, 640, 360);
        else if (src) g.drawImage(src, 0, 0, 640, 360);
      } catch (e) { /* cross-origin */ }
      if (Date.now() >= stopAt) { finish(); return; }
      requestAnimationFrame(draw);
    }

    function finish() {
      if (done) return;
      done = true;
      try { rec.stop(); } catch (e) {}
    }

    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      recording = false;
      if (el.rec) { el.rec.disabled = false; el.rec.textContent = '● Записать 10 сек'; }
      if (el.recHint) el.recHint.textContent = 'пишется текущий кадр эфира';
      var blob = new Blob(chunks, { type: 'video/webm' });
      if (!blob.size) return toast('ПУСТАЯ ЗАПИСЬ', 1600);
      var d = new Date();
      var label = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
      var item = addRecording(blob, 'video', label);
      item.size = blob.size;
      renderRecordings();
      logAction('запись эфира · ' + Math.round(blob.size / 1024) + ' KB');
      toast('ЗАПИСЬ ГОТОВА', 1600);
    };

    rec.start();
    draw();
  }

  function bindRecord() {
    if (el.rec) el.rec.addEventListener('click', function () { record(10); });
    if (el.file) {
      el.file.addEventListener('change', function () {
        var f = el.file.files && el.file.files[0];
        if (!f) return;
        if (!SIG.account.requireOperator()) { el.file.value = ''; return; }
        var kind = f.type.indexOf('video') === 0 ? 'video' : 'image';
        var url = URL.createObjectURL(f);
        var item = { id: 'file' + Date.now(), url: url, kind: kind, label: f.name, size: f.size };
        recordings.unshift(item);
        renderRecordings();
        logAction('загружен файл: ' + f.name);
        toast('ФАЙЛ ГОТОВ · «В ЭФИР»', 2000);
        el.file.value = '';
      });
    }
  }

  /* ---------- присутствие ---------- */
  function sendHello() {
    var st = SIG.receiver && SIG.receiver.getState ? SIG.receiver.getState() : null;
    SIG.bus.send({
      type: 'hello',
      callsign: (SIG.account.me().callsign || 'гость'),
      role: SIG.account.me().role,
      freq: st ? st.freq.toFixed(2) : '—',
      view: (SIG.shell && SIG.shell.current) ? SIG.shell.current() : 'air'
    });
  }

  function renderPresence() {
    if (!el.presence) return;
    var now = Date.now();
    var rows = [];
    Object.keys(peers).forEach(function (id) {
      var p = peers[id];
      if (now - p.seen > 12000) { delete peers[id]; return; }
      rows.push(p);
    });
    el.presence.innerHTML = '';
    var self = {
      callsign: SIG.account.me().callsign || 'гость',
      freq: SIG.receiver.getState().freq.toFixed(2),
      role: SIG.account.me().role,
      self: true
    };
    var st = SIG.receiver.getState();
    self.freq = st.freq.toFixed(2);
    rows.unshift(self);
    rows.forEach(function (p) {
      var li = document.createElement('li');
      var left = document.createElement('div');
      left.innerHTML = '<b></b> <span class="dim"></span>';
      left.querySelector('b').textContent = p.callsign + (p.self ? ' (эта вкладка)' : '');
      left.querySelector('span').textContent = p.role === 'operator' ? 'оператор' : 'слушатель';
      var right = document.createElement('span');
      right.className = 'dim';
      right.textContent = p.freq + ' MHz';
      li.appendChild(left); li.appendChild(right);
      el.presence.appendChild(li);
    });
    if (el.presenceParentHint) {}
  }

  function renderAudit() {
    if (!el.auditList) return;
    el.auditList.innerHTML = '';
    if (!audit.length) {
      el.auditList.innerHTML = '<li><span class="dim">пока пусто</span></li>';
      return;
    }
    audit.forEach(function (a) {
      var li = document.createElement('li');
      var l = document.createElement('div');
      l.innerHTML = '<span class="dim"></span> <b></b>';
      l.querySelector('span').textContent = a.t;
      l.querySelector('b').textContent = a.text;
      li.appendChild(l);
      el.auditList.appendChild(li);
    });
  }

  /* ---------- приём команд из других вкладок ---------- */
  function bindBus() {
    SIG.bus.on(function (msg) {
      if (!msg) return;
      if (msg.type === 'hello') {
        peers[msg.from] = { callsign: msg.callsign, role: msg.role, freq: msg.freq, seen: Date.now() };
        renderPresence();
      } else if (msg.type === 'bye') {
        delete peers[msg.from];
        renderPresence();
      } else if (msg.type === 'fx' && msg.name === 'glitch') {
        applyGlitch(msg.power, msg.dur, true);
        toast('СБОЙ ОТ ОПЕРАТОРА', 1600);
      } else if (msg.type === 'rename') {
        SIG.receiver.renameChannel(msg.chId, msg.name);
      } else if (msg.type === 'media') {
        SIG.media.all().cameras[msg.camId] = { kind: msg.kind, src: msg.src };
        SIG.receiver.setCam(SIG.receiver.getState().camIndex);
      }
    });
  }

  function init() {
    el.say = document.getElementById('opSay');
    el.sayGo = document.getElementById('opSayGo');
    el.gp = document.getElementById('opGlitchPower');
    el.gd = document.getElementById('opGlitchDur');
    el.gv = document.getElementById('opGlitchVal');
    el.ggo = document.getElementById('opGlitchGo');
    el.cut = document.getElementById('opCut');
    el.kill = document.getElementById('opKill');
    el.revive = document.getElementById('opRevive');
    el.swap = document.getElementById('opSwap');
    el.rename = document.getElementById('opRename');
    el.inject = document.getElementById('opInject');
    el.unlockAll = document.getElementById('opUnlockAll');
    el.ending = document.getElementById('opEnding');
    el.reset = document.getElementById('opReset');
    el.rec = document.getElementById('opRec');
    el.recHint = document.getElementById('opRecHint');
    el.recs = document.getElementById('opRecs');
    el.file = document.getElementById('opFile');
    el.presence = document.getElementById('opPresence');
    el.auditList = document.getElementById('opAudit');

    loadAudit();
    renderAudit();
    bindTabs();
    bindAir();
    bindGlitch();
    bindEvents();
    bindRecord();
    bindBus();
    renderRecordings();
    renderPresence();

    helloTimer = setInterval(function () {
      sendHello();
      renderPresence();
    }, 5000);
    setTimeout(sendHello, 600);

    window.addEventListener('beforeunload', function () {
      try { SIG.bus.send({ type: 'bye' }); } catch (e) {}
    });
  }

  return {
    init: init,
    applyGlitch: applyGlitch,
    record: record,
    logAction: logAction
  };
})();
