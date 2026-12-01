/* devconsole.js — терминал разработчика.
   Пароль проверяется по SHA-256 (на localhost/https) с запасным FNV-хешем.
   Всё, что меняет эфир, уходит в SIG.bus → применяется во всех открытых вкладках. */
window.SIG = window.SIG || {};

SIG.devconsole = (function () {
  'use strict';

  var HASH = '366d5ad6b7af9b1a59fb95907d2b199eb7a34f86e0ca36a71cb6b2bc4437276a';
  var FNV = 3303157515; // 0xc4e22f0b — запасной хеш для file:// (crypto.subtle там недоступен)

  var authed = false;
  var history = [], histIdx = -1;
  var el = {};
  var sounds = [];
  var marqueeTimer = null;
  var booted = false;

  var BROADCAST = {
    tune: 1, map: 1, next: 1, prev: 1, scan: 1, cam: 1, go: 1,
    play: 1, sound: 1, say: 1, cut: 1, kill: 1, revive: 1, wipe: 1, glitch: 1
  };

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
  function checkPassword(pass) {
    return sha256hex(pass).then(function (hex) {
      if (hex) return hex === HASH;
      return fnv1a(pass) === FNV;
    });
  }

  /* ---------- лог ---------- */
  function log(text, cls) {
    if (!el.log) return;
    var lines = String(text).split('\n');
    lines.forEach(function (line) {
      var d = document.createElement('div');
      d.className = 'ln' + (cls ? ' ' + cls : '');
      d.textContent = line;
      el.log.appendChild(d);
    });
    el.log.scrollTop = el.log.scrollHeight;
  }

  function pushHistory(line) {
    if (!line) return;
    if (history[history.length - 1] !== line) history.push(line);
    if (history.length > 60) history.shift();
    histIdx = history.length;
  }

  function fmt(n, l) { n = String(n); while (n.length < l) n = '0' + n; return n; }

  /* ---------- команды ---------- */
  function status() {
    var R = SIG.receiver, S = R.getState();
    var cam = S.channel ? S.channel.cams[S.camIndex] : null;
    var frags = SIG.timecuts.list().length;
    var up = Math.floor((Date.now() - S.startedAt) / 1000);
    return [
      'ЧАСТОТА   ' + S.freq.toFixed(2) + ' MHz  ' + (S.channel ? 'ЗАХВАТ: ' + S.channel.name : 'НЕТ НЕСУЩЕЙ'),
      'КАМЕРА    ' + (cam ? cam.name + (S.kill ? ' [KILLED]' : cam.status === 'offline' ? ' [OFFLINE]' : '') : '—'),
      'РЕЖИМ     ' + (S.mode === 'media' ? 'MEDIA (реальные файлы)' : 'DEMO (шум/схема)'),
      'КООРД     X ' + S.coords.x + ' Y ' + S.coords.y,
      'КАНАЛЫ    ' + R.channels.length + '   ФРАГМЕНТЫ ' + frags,
      'СЕАНС     ' + Math.floor(up / 60) + 'м ' + (up % 60) + 'с',
      'ВКЛАДКА   ' + SIG.bus.id,
      'АУДИО     ' + (SIG.audio.isReady() ? (SIG.audio.isMuted() ? 'заглушено' : 'вкл') : 'не инициализировано')
    ].join('\n');
  }

  function chans() {
    var out = ['ID          ЧАСТОТА  СТАТУС   СЕРВЕР'];
    SIG.receiver.channels.forEach(function (ch) {
      var st = 'off';
      var live = 0, empty = 0;
      ch.cams.forEach(function (c) {
        var s = SIG.receiver.getState().camsOff[c.id] ? 'offline' : c.status;
        if (s === 'live') live++; else if (s === 'empty') empty++;
      });
      if (live) st = 'live'; else if (empty) st = 'empty';
      out.push('  ' + ch.id + '          ' + ch.freq.toFixed(2) + '    ' + st + '     ' + ch.name);
    });
    return out.join('\n');
  }

  function help() {
    return [
      'КОМАНДЫ:',
      '  help                      этот список',
      '  status                    состояние приёмника',
      '  chans                     список серверов',
      '  map <id>                  перейти на сервер (напр. map dust2)',
      '  tune <MHz>                частота вручную',
      '  next | prev               соседняя частота',
      '  scan                      автопоиск несущей',
      '  cam <n> | cam next        выбор камеры',
      '  cam off [n] | cam on [n]  погасить / вернуть камеру',
      '  go <x> <y>                метка на карте (0..100)',
      '  play <fx>                 звук всем открытым страницам',
      '  sound <url> | sound stop  проиграть / остановить файл у всех',
      '  say <текст>               бегущая строка в эфире',
      '  cut                       подбросить квадрат времени',
      '  kill | revive             остановить / вернуть передачу',
      '  archive | wipe            архив фрагментов / очистить',
      '  glitch                    короткий сбой сигнала',
      '  vhs [1|2|3]               плёночный слой: вкл/выкл, уровень 1..3',
      '  clear | exit | logout     консоль',
      '',
      'FX: ' + SIG.audio.getFxNames().join(' ')
    ].join('\n');
  }

  function listArchive() {
    var items = SIG.timecuts.list();
    if (!items.length) return 'архив пуст';
    return items.slice(0, 8).map(function (it) {
      return it.label + '  ' + it.kind.padEnd(5) + '  ' + it.freq.toFixed(2) + ' MHz  ' + (it.channel || '—');
    }).join('\n');
  }

  function glitchScreen() {
    document.body.classList.add('jackpot');
    if (SIG.audio) SIG.audio.play('alarm', 0.7);
    setTimeout(function () { document.body.classList.remove('jackpot'); }, 2600);
  }

  function run(line, remote) {
    line = String(line || '').trim();
    if (!line) return;
    if (!remote && !authed) { log('ДОСТУП ЗАПРЕЩЁН', 'err'); return; }
    if (!remote) { log('] ' + line, 'cmd'); pushHistory(line); }
    else { log('◀ REMOTE ' + line, 'sys'); }

    var parts = line.split(/\s+/);
    var cmd = parts[0].toLowerCase();
    var a = parts.slice(1);
    var R = SIG.receiver, S = R.getState();

    var broadcast = function () {
      if (!remote && BROADCAST[cmd]) SIG.bus.send({ type: 'cmd', line: line });
    };

    switch (cmd) {
      case 'help': log(help(), 'ok'); break;

      case 'status': log(status()); break;

      case 'chans': log(chans()); break;

      case 'map': {
        if (!a[0]) { log('map <id>\n' + chans(), 'sys'); break; }
        if (R.tuneTo(a[0].toLowerCase())) log('настроено: ' + a[0], 'ok');
        else log('нет такого сервера: ' + a[0], 'err');
        break;
      }

      case 'tune': {
        var f = parseFloat(a[0]);
        if (isNaN(f)) { log('tune <MHz>', 'err'); break; }
        var f2 = Math.max(87, Math.min(108, f));
        R.tune(f2);
        log('частота ' + f2.toFixed(2) + ' MHz' + (R.getState().channel ? ' · захват' : ' · пусто'), 'ok');
        break;
      }

      case 'next': R.step(1); log(R.getState().freq.toFixed(2) + ' MHz', 'ok'); break;
      case 'prev': R.step(-1); log(R.getState().freq.toFixed(2) + ' MHz', 'ok'); break;
      case 'scan': R.toggleScan(); log('автопоиск: ' + (R.getState().scanning ? 'вкл' : 'выкл'), 'ok'); break;

      case 'cam': {
        var ch = S.channel;
        if (!ch) { log('сначала поймай несущую', 'err'); break; }
        var sub = (a[0] || '').toLowerCase();
        if (!sub) {
          log('камера ' + (S.camIndex + 1) + '/' + ch.cams.length + ': ' + ch.cams[S.camIndex].name, 'ok');
        } else if (sub === 'next') {
          R.nextCam(); log('камера: ' + ch.cams[R.getState().camIndex].name, 'ok');
        } else if (sub === 'off' || sub === 'on') {
          var idx = a[1] ? parseInt(a[1], 10) - 1 : R.getState().camIndex;
          if (isNaN(idx) || !ch.cams[idx]) { log('нет такой камеры', 'err'); break; }
          R.setCamOff(ch.cams[idx].id, sub === 'off');
          log(ch.cams[idx].name + ' → ' + (sub === 'off' ? 'выключена' : 'включена'), 'ok');
        } else {
          var n = parseInt(sub, 10);
          if (isNaN(n)) { log('cam <n> | cam next | cam off [n] | cam on [n]', 'err'); break; }
          R.setCam(n - 1);
          log('камера: ' + ch.cams[R.getState().camIndex].name, 'ok');
        }
        break;
      }

      case 'go': {
        var x = parseFloat(a[0]), y = parseFloat(a[1]);
        if (isNaN(x) || isNaN(y)) { log('go <x> <y>   (0..100)', 'err'); break; }
        R.setCoords(x, y);
        log('метка: X ' + R.getState().coords.x + ' Y ' + R.getState().coords.y, 'ok');
        break;
      }

      case 'play': {
        var name = (a[0] || '').toLowerCase();
        if (!name) { log('play <fx>\n' + SIG.audio.getFxNames().join(' '), 'sys'); break; }
        if (SIG.audio.play(name, 1)) log('звук: ' + name + ' → все страницы', 'ok');
        else log('нет такого звука: ' + name, 'err');
        break;
      }

      case 'sound': {
        if ((a[0] || '').toLowerCase() === 'stop') {
          sounds.forEach(function (au) { try { au.pause(); } catch (e) {} });
          sounds = [];
          log('файлы остановлены', 'ok');
          break;
        }
        var url = a[0];
        if (!url && SIG.media.all().sounds) {
          var snd = SIG.media.all().sounds;
          for (var k in snd) { if (snd[k]) { url = snd[k]; break; } }
        }
        if (!url) { log('sound <url>   — путь к mp3/ogg', 'err'); break; }
        playUrl(url);
        break;
      }

      case 'say': {
        var text = a.join(' ');
        if (!text) { log('say <текст>', 'err'); break; }
        showMarquee(text, remote ? 12000 : 12000);
        log('эфир: ' + text, 'ok');
        break;
      }

      case 'cut': {
        var it = SIG.timecuts.spawn(true);
        log(it ? 'квадрат времени: ' + it.label : 'не удалось', it ? 'ok' : 'err');
        break;
      }

      case 'kill':
        R.killAll(true); log('передача остановлена (все камеры)', 'ok');
        break;

      case 'revive':
        R.killAll(false);
        Object.keys(S.camsOff).forEach(function (id) { S.camsOff[id] = false; });
        log('передача восстановлена', 'ok');
        break;

      case 'glitch':
        glitchScreen(); log('сбой сигнала', 'ok');
        break;

      case 'vhs': {
        if (!SIG.vhs) { log('плёночный слой не подключён', 'err'); break; }
        if (args[1]) {
          var n = Number(args[1]);
          if (n >= 1 && n <= 3) log('VHS уровень ' + SIG.vhs.level(n), 'ok');
          else log('VHS: ' + (SIG.vhs.toggle() ? 'вкл' : 'выкл'), 'ok');
        } else {
          log('VHS: ' + (SIG.vhs.toggle() ? 'вкл' : 'выкл'), 'ok');
        }
        break;
      }

      case 'archive': log(listArchive()); break;

      case 'wipe':
        SIG.timecuts.clear(); log('архив очищен', 'ok');
        break;

      case 'clear': if (el.log) el.log.innerHTML = ''; break;

      case 'exit': close(); break;

      case 'logout':
        authed = false;
        try { sessionStorage.removeItem('sig.auth'); } catch (e) {}
        showLogin(); log('доступ снят', 'sys');
        break;

      case 'debosher':
        log('> ты вызвал его по имени. он не любит, когда по имени.', 'sys');
        break;

      case '777':
        glitchScreen();
        log('> 777 // ТЫ ВЫИГРАЛ. НЕ РАССКАЗЫВАЙ НИКОМУ.', 'err');
        break;

      default:
        log('неизвестная команда: ' + cmd + '   (help)', 'err');
    }

    broadcast();
  }

  function playUrl(url) {
    try {
      var au = new Audio(url);
      au.volume = 0.9;
      au.addEventListener('ended', function () { sounds = sounds.filter(function (x) { return x !== au; }); });
      sounds.push(au);
      var p = au.play();
      if (p && p.catch) p.catch(function () { log('браузер заблокировал автоплей (нужен клик по странице)', 'err'); });
      log('файл: ' + url, 'ok');
    } catch (e) {
      log('не удалось проиграть: ' + e.message, 'err');
    }
  }

  function showMarquee(text, ms) {
    var m = document.getElementById('marquee');
    if (!m) return;
    var crt = document.getElementById('crt');
    m.innerHTML = '<span></span>';
    m.firstChild.textContent = text;
    m.classList.add('on');
    if (crt) crt.classList.add('marquee-on');
    clearTimeout(marqueeTimer);
    marqueeTimer = setTimeout(function () {
      m.classList.remove('on');
      if (crt) crt.classList.remove('marquee-on');
    }, ms || 12000);
  }

  /* ---------- авторизация ---------- */
  function showLogin() {
    el.login.hidden = false;
    el.console.hidden = true;
    el.authState.textContent = 'ЗАБЛОКИРОВАНО';
    el.err.textContent = '';
    setTimeout(function () { if (el.pass) el.pass.focus(); }, 60);
  }

  function showConsole() {
    el.login.hidden = true;
    el.console.hidden = false;
    el.authState.textContent = 'ОПЕРАТОР';
    if (!booted) {
      booted = true;
      log('SIGNAL//RECEIVER dev console 0.3', 'ok');
      log('оператор подтверждён. help — список команд.', 'sys');
      log('трансляция идёт на все открытые вкладки этого браузера.', 'sys');
    }
    setTimeout(function () { if (el.input) el.input.focus(); }, 60);
  }

  function tryLogin(pass) {
    el.err.textContent = 'ПРОВЕРКА…';
    checkPassword(pass || '').then(function (ok) {
      if (ok) {
        authed = true;
        try { sessionStorage.setItem('sig.auth', '1'); } catch (e) {}
        el.pass.value = '';
        showConsole();
        if (window.SIG.account && SIG.account.setRole) SIG.account.setRole('operator');
        else if (window.SIG.state) SIG.state.setRole('operator');
        if (window.SIG.ui) SIG.ui.toast('ДОСТУП ОПЕРАТОРА', 1800);
      } else {
        el.err.textContent = 'ДОСТУП ЗАПРЕЩЁН';
        el.pass.value = '';
        el.panel.classList.remove('shake');
        void el.panel.offsetWidth;
        el.panel.classList.add('shake');
        if (SIG.audio) SIG.audio.play('knock', 0.4);
      }
    });
  }

  /* ---------- открыть/закрыть ---------- */
  function open() {
    el.overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('console-open');
    if (authed) showConsole(); else showLogin();
  }
  function close() {
    el.overlay.hidden = true;
    document.body.style.overflow = '';
    document.body.classList.remove('console-open');
  }
  function toggle() {
    if (el.overlay.hidden) open(); else close();
  }

  function init() {
    el.overlay = document.getElementById('devOverlay');
    el.panel = el.overlay ? el.overlay.querySelector('.dev-panel') : null;
    el.login = document.getElementById('devLogin');
    el.console = document.getElementById('devConsole');
    el.log = document.getElementById('devLog');
    el.form = document.getElementById('devForm');
    el.input = document.getElementById('devInput');
    el.pass = document.getElementById('devPass');
    el.err = document.getElementById('devErr');
    el.authState = document.getElementById('devAuthState');
    if (!el.overlay) return;

    try { authed = sessionStorage.getItem('sig.auth') === '1'; } catch (e) {}
    if (window.SIG.state && SIG.state.get() && SIG.state.get().role === 'operator') authed = true;

    el.login.addEventListener('submit', function (e) {
      e.preventDefault();
      tryLogin(el.pass.value);
    });

    el.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var line = el.input.value;
      el.input.value = '';
      histIdx = history.length;
      run(line, false);
    });

    el.input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') {
        if (history.length) {
          histIdx = Math.max(0, histIdx - 1);
          el.input.value = history[histIdx] || '';
          e.preventDefault();
        }
      } else if (e.key === 'ArrowDown') {
        if (history.length) {
          histIdx = Math.min(history.length, histIdx + 1);
          el.input.value = history[histIdx] || '';
          e.preventDefault();
        }
      }
    });

    document.getElementById('devClose').addEventListener('click', close);
    document.getElementById('btnDev').addEventListener('click', toggle);
    el.overlay.addEventListener('click', function (e) {
      if (e.target === el.overlay) close();
    });

    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      var typing = tag === 'input' || tag === 'textarea';
      if (e.key === '`' || e.key === '~' || e.code === 'Backquote') {
        if (!el.overlay.hidden && typing) return; // бэктик внутри поля — обычный символ
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && !el.overlay.hidden) {
        close();
      }
    });

    SIG.bus.on(function (msg) {
      if (msg && msg.type === 'cmd' && msg.line) run(msg.line, true);
    });

    if (authed) showConsole();
  }

  return {
    init: init,
    open: open,
    close: close,
    toggle: toggle,
    run: run,
    isAuthed: function () { return authed; },
    setAuthorized: function (on) {
      authed = !!on;
      try {
        if (on) sessionStorage.setItem('sig.auth', '1');
        else sessionStorage.removeItem('sig.auth');
      } catch (e) {}
      if (!el.overlay) return;
      if (authed) { if (!el.overlay.hidden) showConsole(); }
      else if (!el.overlay.hidden) showLogin();
    }
  };
})();
