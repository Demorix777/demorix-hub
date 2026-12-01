/* catalog.js — существа, слои карточек, поиск, журнал наблюдений. */
window.SIG = window.SIG || {};

SIG.catalog = (function () {
  'use strict';

  var ENTITIES = [
    {
      id: 'carrier', name: 'НЕСУЩАЯ', freq: '0.00 MHz', habitat: 'между станциями',
      img: 'assets/media/nk-yard.jpg', cue: 'voice',
      hint: 'прослушать пустую частоту 45 секунд',
      rule: function (p) { return p.counters.quiet >= 45; },
      brief: 'Её нет ни на одной частоте, и она есть на всех сразу. Когда приёмник не находит несущую, шум не совсем случаен: раз в сорок секунд в нём проступает ровный тон. Это она проверяет, слушают ли её.',
      protocol: 'Не отвечать. Не держать паузу дольше минуты. Если тон стал громче — выключить звук, но не закрывать вкладку: она считает закрытие ответом.'
    },
    {
      id: 'extra', name: 'ЛИШНИЙ', freq: '101.70 MHz', habitat: 'nuketown, счётчик игроков',
      img: 'assets/media/nk-road.jpg', cue: 'heartbeat',
      hint: 'поймать два фрагмента с nuketown',
      rule: function (p) { return (p.counters.chans.nuketown || 0) >= 2; },
      brief: 'На сервере 17 из 16. Камеры показывают пустой двор, счётчик показывает лишнего. Он не в кадре, он в цифре: появляется ровно тогда, когда в кадре никого нет.',
      protocol: 'Если счётчик больше числа игроков на кадре — сменить камеру, не отводя взгляда от счётчика. Он переходит вместе с камерой.'
    },
    {
      id: 'quiet', name: 'ТИХИЙ', freq: '96.40 MHz', habitat: 'звук под шумом',
      img: 'assets/media/d2-tun.jpg', cue: 'whisper',
      hint: 'собрать два аудио-фрагмента',
      rule: function (p) { return p.counters.audio >= 2; },
      brief: 'В записях эфира есть второй вдох. Он тише шума и всегда на полтакта позже вашего. На фото не фиксируется — только на слух, поэтому в каталоге он до сих пор без изображения.',
      protocol: 'Слушать в наушниках. Если вдох совпал с вашим — не дышать до конца записи.'
    },
    {
      id: 'watcher', name: 'СМОТРЯЩИЙ', freq: '91.20 MHz', habitat: 'пустые карты',
      img: 'assets/media/bc-unknown.jpg', cue: 'knock',
      hint: 'переключить камеры 8 раз',
      rule: function (p) { return p.counters.cams >= 8; },
      brief: 'Силуэт в углу пустой карты. Стоит неподвижно, пока камера включена. Двигается только в момент переключения — то есть ровно тогда, когда вы не смотрите.',
      protocol: 'Не переключать камеры подряд больше двух раз. Если силуэт ближе, чем был, — вернуться на предыдущую.'
    },
    {
      id: 'collector', name: 'СОБИРАТЕЛЬ', freq: '87.60 MHz', habitat: 'de_dust2, предметы',
      img: 'assets/media/bc-hall.jpg', cue: 'tone',
      hint: 'собрать четыре фрагмента',
      rule: function (p) { return p.counters.total >= 4; },
      brief: 'Забирает по одному предмету с карты между кадрами. Сравните два снимка одной камеры — на втором чего-то не хватает. Он не прячется: он уносит.',
      protocol: 'Ничего не подбирать в кадре. Если предмет вернулся — он вернулся не один.'
    },
    {
      id: 'door', name: 'ДВЕРЬ', freq: '107.30 MHz', habitat: 'backrooms, комната 04',
      img: 'assets/media/bc-room.jpg', cue: 'alarm',
      hint: 'продержаться на 107.3 пятнадцать секунд',
      rule: function (p) { return p.counters.mirror >= 15; },
      brief: 'Не существо. Объект. Дверь в комнате 04, которой нет на плане. На канале 107.3 поток переключается на источник «вы» — и в кадре появляется ваша комната.',
      protocol: 'Не входить. Если дверь открыта — закрыть вкладку. Не оборачиваться.'
    },
    {
      id: 'seven', name: '777', freq: '0.00 MHz', habitat: 'оператор',
      img: 'assets/media/d2-long.jpg', cue: 'ping',
      hint: 'только для оператора · семь фрагментов',
      rule: function (p) { return p.role === 'operator' && p.counters.total >= 7; },
      brief: 'В каталоге есть запись, которую видит только оператор: его собственный силуэт в эфире. Она появляется, когда он перестаёт быть наблюдателем и становится источником.',
      protocol: 'Не передавать в эфир то, что не хотел бы увидеть оттуда.'
    }
  ];

  var el = {};
  var search = '';
  var newIds = {};

  function unlockedCount(p) {
    return ENTITIES.reduce(function (n, e) { return n + (p.cards[e.id] ? 1 : 0); }, 0);
  }

  function layerOf(p, e) {
    var rec = p.cards[e.id];
    return rec ? rec.layer : -1;
  }

  /* ---------- правила и полосы ---------- */
  function evaluate() {
    var p = SIG.state.get();
    if (!p) return;
    var changed = false;

    ENTITIES.forEach(function (e) {
      var rec = p.cards[e.id];
      if (!rec) {
        if (!e.rule(p)) return;
        p.cards[e.id] = { base: p.counters.total, layer: 0 };
        newIds[e.id] = true;
        changed = true;
        SIG.state.note('ЗАФИКСИРОВАНО: ' + e.name, true);
        if (SIG.ui) SIG.ui.toast('НОВАЯ ЗАПИСЬ · ' + e.name, 2600);
        if (SIG.audio) SIG.audio.play('chime', 0.6);
        return;
      }
      var diff = p.counters.total - (rec.base || 0);
      var layer = diff >= 4 ? 2 : diff >= 2 ? 1 : 0;
      if (layer > rec.layer) {
        rec.layer = layer;
        newIds[e.id] = true;
        changed = true;
        SIG.state.note('РАСКРЫТ СЛОЙ ' + (layer + 1) + ': ' + e.name, true);
        if (SIG.ui) SIG.ui.toast('ЗАПИСЬ ОБНОВЛЕНА · ' + e.name, 2400);
      }
    });

    var unlocked = unlockedCount(p);
    var bands = p.bands;
    function setBand(name, on, msg) {
      if (bands[name] === on) return;
      bands[name] = on;
      changed = true;
      SIG.state.note(msg, true);
      if (SIG.ui) SIG.ui.toast(msg, 3000);
    }
    setBand('oob', p.counters.total >= 4, 'ОТКРЫТ ДИАПАЗОН 108.0—111.6');
    setBand('sw', p.counters.total >= 8 && unlocked >= 1, 'ОТКРЫТ ДИАПАЗОН 60—70');
    setBand('zero', unlocked >= 4, 'ОТКРЫТА ЧАСТОТА 0.00');

    if (changed) {
      SIG.state.saveSoon();
      if (window.SIG.receiver && SIG.receiver.refreshBands) SIG.receiver.refreshBands();
      if (!el.view || !el.view.hidden) render();
      updateDot();
    }
  }

  /* ---------- отрисовка ---------- */
  function cardNode(e, p) {
    var rec = p.cards[e.id];
    var unlocked = !!rec;
    var layer = unlocked ? rec.layer : -1;
    var q = search.toLowerCase();
    var hay = [e.name, e.freq, e.habitat, e.hint, unlocked ? e.brief : ''].join(' ').toLowerCase();
    if (q && hay.indexOf(q) === -1) return null;

    var card = document.createElement('article');
    card.className = 'card' + (unlocked ? '' : ' locked') + (unlocked && layer < 1 ? ' dim' : '');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');

    var img = document.createElement('div');
    img.className = 'card-img';
    var im = document.createElement('img');
    im.src = e.img; im.alt = unlocked ? e.name : '';
    im.loading = 'lazy';
    img.appendChild(im);
    if (!unlocked) {
      var lock = document.createElement('div');
      lock.className = 'card-lock';
      lock.innerHTML = '<span>не зафиксировано</span>';
      img.appendChild(lock);
    } else if (layer < 2) {
      var lock2 = document.createElement('div');
      lock2.className = 'card-lock';
      lock2.innerHTML = '<span>слой ' + (layer + 1) + ' / 3</span>';
      img.appendChild(lock2);
    }
    card.appendChild(img);

    var body = document.createElement('div');
    body.className = 'card-body';
    var name = document.createElement('div');
    name.className = 'card-name';
    name.textContent = unlocked ? e.name : 'ЗАПИСЬ ' + (ENTITIES.indexOf(e) + 1) + ' · ???';
    var meta = document.createElement('div');
    meta.className = 'card-meta';
    meta.textContent = unlocked ? e.freq + ' · ' + e.habitat : 'сигнал не пойман';
    body.appendChild(name);
    body.appendChild(meta);

    var badges = document.createElement('div');
    badges.className = 'card-badges';
    if (unlocked) {
      var b1 = document.createElement('span');
      b1.className = 'badge' + (newIds[e.id] ? ' new' : '');
      b1.textContent = newIds[e.id] ? 'новое' : 'зафиксировано';
      badges.appendChild(b1);
      if (layer >= 2) {
        var b2 = document.createElement('span');
        b2.className = 'badge full';
        b2.textContent = 'изучено';
        badges.appendChild(b2);
      }
    } else {
      var b3 = document.createElement('span');
      b3.className = 'badge';
      b3.textContent = e.hint;
      badges.appendChild(b3);
    }
    body.appendChild(badges);
    card.appendChild(body);

    function open() { openEntity(e); }
    card.addEventListener('click', open);
    card.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); }
    });
    return card;
  }

  function render() {
    var p = SIG.state.get();
    if (!p || !el.grid) return;
    el.grid.innerHTML = '';
    var shown = 0;
    ENTITIES.forEach(function (e) {
      var node = cardNode(e, p);
      if (node) { el.grid.appendChild(node); shown++; }
    });
    var total = unlockedCount(p);
    if (el.count) el.count.textContent = total + ' / ' + ENTITIES.length;
    if (el.sub) {
      el.sub.textContent = total === 0
        ? 'Записи открываются тем, кто поймал сигнал. Пока не поймал — видишь только контур.'
        : 'Зафиксировано ' + total + ' из ' + ENTITIES.length + '. Слои открываются новыми фрагментами.';
    }
    if (!shown) {
      var empty = document.createElement('p');
      empty.className = 'op-hint';
      empty.textContent = 'По запросу «' + search + '» ничего нет. Попробуй частоту, карту или слово из эфира.';
      el.grid.appendChild(empty);
    }
    renderJournal();
    updateDot();
  }

  function renderJournal() {
    var p = SIG.state.get();
    if (!p || !el.journal) return;
    el.journal.innerHTML = '';
    var items = p.journal.slice(0, 40);
    el.journalEmpty.hidden = items.length > 0;
    if (el.journalCount) el.journalCount.textContent = String(p.journal.length);
    items.forEach(function (it) {
      var li = document.createElement('li');
      if (it.hot) li.className = 'hot';
      var t = document.createElement('time');
      var d = new Date(it.t);
      t.textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      var s = document.createElement('span');
      s.textContent = it.text;
      li.appendChild(t); li.appendChild(s);
      el.journal.appendChild(li);
    });
  }

  function updateDot() {
    var p = SIG.state.get();
    if (!p || !el.dot) return;
    el.dot.hidden = !Object.keys(newIds).length;
  }

  /* ---------- карточка существа ---------- */
  function openEntity(e) {
    var p = SIG.state.get();
    var rec = p.cards[e.id];
    if (!rec) {
      if (SIG.ui) SIG.ui.toast('НУЖНО: ' + e.hint.toUpperCase(), 2600);
      if (SIG.audio) SIG.audio.play('knock', 0.4);
      return;
    }
    var layer = rec.layer;

    var root = document.createElement('div');
    root.className = 'entity';

    var card = document.createElement('div');
    card.className = 'entity-card';

    var head = document.createElement('div');
    head.className = 'entity-head';
    var h = document.createElement('div');
    var nm = document.createElement('div');
    nm.className = 'entity-name'; nm.textContent = e.name;
    var sb = document.createElement('div');
    sb.className = 'entity-sub'; sb.textContent = e.freq + ' · ' + e.habitat;
    h.appendChild(nm); h.appendChild(sb);
    var close = document.createElement('button');
    close.className = 'dev-x'; close.type = 'button'; close.textContent = '✕';
    close.setAttribute('aria-label', 'Закрыть');
    head.appendChild(h); head.appendChild(close);
    card.appendChild(head);

    var hero = document.createElement('div');
    hero.className = 'entity-hero' + (layer < 1 ? ' blur' : '');
    var him = document.createElement('img');
    him.src = e.img; him.alt = e.name;
    hero.appendChild(him);
    card.appendChild(hero);

    var bodyEl = document.createElement('div');
    bodyEl.className = 'entity-body';

    var grid = document.createElement('div');
    grid.className = 'entity-grid';
    [['частота', e.freq], ['среда', e.habitat], ['слой', (layer + 1) + ' / 3']].forEach(function (pair) {
      var d = document.createElement('div');
      var dt = document.createElement('dt'); dt.textContent = pair[0];
      var dd = document.createElement('dd'); dd.textContent = pair[1];
      d.appendChild(dt); d.appendChild(dd);
      grid.appendChild(d);
    });
    bodyEl.appendChild(grid);

    var txt = document.createElement('p');
    txt.className = 'entity-text';
    txt.textContent = layer >= 1 ? e.brief : 'Первая фиксация. Изображение не проявилось: сигнал слишком слабый. Нужны ещё фрагменты.';
    bodyEl.appendChild(txt);

    var proto = document.createElement('p');
    proto.className = 'entity-text' + (layer >= 2 ? '' : ' redacted');
    proto.textContent = layer >= 2
      ? 'ПРОТОКОЛ: ' + e.protocol
      : 'ПРОТОКОЛ закрыт. Открывается двумя новыми фрагментами после фиксации.';
    bodyEl.appendChild(proto);

    card.appendChild(bodyEl);

    var actions = document.createElement('div');
    actions.className = 'entity-actions';
    var listen = document.createElement('button');
    listen.className = 'btn'; listen.type = 'button';
    listen.textContent = layer >= 2 ? 'Прослушать запись' : 'Запись недоступна';
    listen.disabled = layer < 2;
    if (layer < 2) listen.style.opacity = '.5';
    listen.addEventListener('click', function () {
      if (SIG.audio) SIG.audio.play(e.cue || 'whisper', 0.9);
      SIG.state.note('прослушана запись: ' + e.name, false);
    });
    var close2 = document.createElement('button');
    close2.className = 'btn btn-ghost'; close2.type = 'button'; close2.textContent = 'Закрыть';
    actions.appendChild(listen); actions.appendChild(close2);
    card.appendChild(actions);

    root.appendChild(card);
    document.body.appendChild(root);
    document.body.style.overflow = 'hidden';

    function closeAll() {
      close2.removeEventListener('click', closeAll);
      if (root.parentNode) root.parentNode.removeChild(root);
      document.body.style.overflow = '';
      render();
    }
    close.addEventListener('click', closeAll);
    close2.addEventListener('click', closeAll);
    root.addEventListener('click', function (ev) { if (ev.target === root) closeAll(); });
    newIds[e.id] = false;
    updateDot();
  }

  /* ---------- API ---------- */
  function init() {
    el.view = document.getElementById('view-catalog');
    el.grid = document.getElementById('catGrid');
    el.count = document.getElementById('catCount');
    el.sub = document.getElementById('catSub');
    el.journal = document.getElementById('journal');
    el.journalEmpty = document.getElementById('journalEmpty');
    el.journalCount = document.getElementById('journalCount');
    el.dot = document.getElementById('catDot');
    el.search = document.getElementById('catSearch');

    if (el.search) {
      el.search.addEventListener('input', function () {
        search = el.search.value.trim();
        if (/несущ|тишин|carrier/i.test(search)) {
          var p = SIG.state.get();
          if (p && !p.flags.hintCarrier) {
            p.flags.hintCarrier = true;
            SIG.state.note('в каталоге есть запись без частоты. её ищи в тишине.', true);
            SIG.state.saveSoon();
          }
        }
        render();
      });
    }

    SIG.state.on(function (d, ev) {
      if (ev === 'load' || ev === 'reset' || ev === 'fragment' || ev === 'tick' || ev === 'role') evaluate();
      if (ev === 'note') renderJournal();
    });

    render();
    evaluate();
  }

  return {
    init: init,
    render: render,
    evaluate: evaluate,
    entities: ENTITIES,
    unlockedCount: function () { return unlockedCount(SIG.state.get()); }
  };
})();
