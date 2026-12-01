/* timecuts.js — «квадраты времени»: сами появляются в эфире, фиксируют кадр/звук,
   складываются в архив (localStorage). */
window.SIG = window.SIG || {};

SIG.timecuts = (function () {
  'use strict';

  var MAX = 40;
  var items = [];
  var seq = 0;
  var timer = null;
  var active = [];

  function load() {
    var p = SIG.state && SIG.state.get();
    items = (p && p.frags) ? p.frags : [];
    seq = items.reduce(function (m, it) { return Math.max(m, it.n || 0); }, 0);
  }

  function save() { if (SIG.state) SIG.state.saveSoon(); }

  function pad(n, l) { n = String(n); while (n.length < l) n = '0' + n; return n; }
  function stamp(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2) + ' ' +
      pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2);
  }
  function shortTime(ts) {
    var d = new Date(ts);
    return pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2);
  }

  function render() {
    var list = document.getElementById('archList');
    var empty = document.getElementById('archEmpty');
    var count = document.getElementById('archCount');
    if (count) count.textContent = String(items.length);
    if (!list) return;
    list.innerHTML = '';
    if (empty) empty.hidden = items.length > 0;
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'arch-item';
      b.innerHTML =
        '<img alt="" src="' + (it.thumb || '') + '">' +
        '<span class="ai-meta">' +
        '<span class="ai-t">' + it.label + ' · ' + it.kind + '</span>' +
        '<span class="ai-s">' + shortTime(it.t) + ' · ' + (it.channel || 'без несущей') + '</span>' +
        '</span>';
      b.addEventListener('click', function () { open(it); });
      list.appendChild(b);
    });
  }

  function open(it) {
    var modal = document.getElementById('fragModal');
    if (!modal) return;
    document.getElementById('fragTitle').textContent = it.label + ' // ' + it.kind;
    var img = document.getElementById('fragImg');
    img.src = it.thumb || '';
    img.alt = it.label;
    document.getElementById('fragMeta').textContent =
      'ID     ' + it.label + '\n' +
      'TIME   ' + stamp(it.t) + '\n' +
      'TYPE   ' + it.kind + '\n' +
      'FREQ   ' + it.freq.toFixed(2) + ' MHz\n' +
      'CH     ' + (it.channel || '—') + '\n' +
      'MAP    ' + (it.map || '—') + '\n' +
      'CAM    ' + (it.cam || '—') + '\n' +
      'POS    ' + it.coords + '\n' +
      'MODE   ' + it.mode.toUpperCase();
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function close() {
    var modal = document.getElementById('fragModal');
    if (modal) modal.hidden = true;
    document.body.style.overflow = '';
  }

  function archive(it) {
    if (SIG.state) SIG.state.addFragment(it);
    load();
    render();
  }

  function makeItem(kindForced) {
    var rec = SIG.receiver;
    if (!rec) return null;
    var d = rec.describe();
    var kind = kindForced || (Math.random() < 0.72 ? 'FRAME' : 'AUDIO');
    seq += 1;
    return {
      n: seq,
      label: 'FRAG-' + pad(seq, 3),
      kind: kind,
      t: Date.now(),
      thumb: rec.snapshot(),
      freq: d.freq,
      channelId: d.channelId || null,
      channel: d.channel,
      map: d.map,
      cam: d.cam,
      coords: d.coords,
      mode: d.mode
    };
  }

  function addNow() {
    var item = makeItem();
    if (!item) return null;
    archive(item);
    return item;
  }

  function spawn(force) {
    var layer = document.getElementById('squares');
    if (!layer) return null;
    if (!force && active.length >= 3) return null;
    var item = makeItem();
    if (!item) return null;

    var size = 72 + Math.round(Math.random() * 68);
    var box = document.createElement('div');
    box.className = 'timesq';
    box.style.setProperty('--s', size + 'px');
    box.style.left = (6 + Math.random() * (94 - (size / 6))) + '%';
    box.style.top = (8 + Math.random() * (94 - (size / 6))) + '%';
    box.innerHTML = '<span class="sq-lab">' + item.label + '</span><span class="sq-t">' + shortTime(item.t) + '</span>';
    box.title = item.label + ' — ' + item.kind + ' (' + (item.channel || 'без несущей') + ')';

    var done = false;
    function finish(openIt) {
      if (done) return;
      done = true;
      archive(item);
      box.style.transition = 'opacity .35s, transform .35s';
      box.style.opacity = '0';
      box.style.transform = 'scale(.9)';
      setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 380);
      active = active.filter(function (x) { return x !== box; });
      if (openIt) open(item);
    }

    box.addEventListener('click', function (e) {
      e.stopPropagation();
      finish(true);
    });
    layer.appendChild(box);
    active.push(box);

    if (window.SIG.audio) SIG.audio.play(item.kind === 'AUDIO' ? 'whisper' : 'ping', 0.55);
    setTimeout(function () { finish(false); }, force ? 12000 : 7000 + Math.random() * 4000);
    return item;
  }

  function schedule() {
    clearTimeout(timer);
    var delay = 15000 + Math.random() * 17000;
    timer = setTimeout(function () {
      if (!document.hidden) spawn(false);
      schedule();
    }, delay);
  }

  function init() {
    load();
    render();
    if (SIG.state) {
      SIG.state.on(function (d, ev) {
        if (ev === 'fragment' || ev === 'load' || ev === 'reset') { load(); render(); }
      });
    }
    var modal = document.getElementById('fragModal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) close();
      });
    }
    var closeBtn = document.getElementById('fragClose');
    if (closeBtn) closeBtn.addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) close();
    });
    schedule();
  }

  function clear() {
    if (SIG.state) SIG.state.clearFrags();
    items = []; seq = 0; render();
  }

  return {
    init: init,
    spawn: spawn,
    addNow: addNow,
    open: open,
    close: close,
    clear: clear,
    render: render,
    list: function () { return items.slice(); }
  };
})();
