/* ============================================================
   EGG — пасхалка станции.
   Три клика по названию в заголовке окна → авария, сирена,
   отключение питания, CRT-сворачивание, служебный терминал
   «СПАСИБО, ЧТО СИДИТЕ НА САЙТЕ» с наградами и бета-функциями.

   Секрет: набери где угодно ARGEMIA.
   ============================================================ */
(function () {
  const KEY = 'aso_unlocks_v2';
  const CLICKS_NEEDED = 3;
  const CLICK_WINDOW = 4000;
  // Код доступа к служебному терминалу (после аварии).
  const EGG_PASSWORD = 'betterariral';
  const AUTH_KEY = 'aso_egg_auth';
  const SECRET_KEY = 'aso_secret_unlocked';

  const DEFAULT_STATE = {
    starfield: false,
    secret: false,
    beta: { crt: true, drone: false, geiger: false, kerfus: false },
    foundSignal: false,
    visits: 0
  };

  let state = load();
  let clicks = 0;
  let clickTimer = null;
  let running = false;
  let eggEl = null;
  let fxEl = null;
  let kerfusTimer = null;
  let keystroke = '';

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Object.assign({}, DEFAULT_STATE, parsed || {}, {
        beta: Object.assign({}, DEFAULT_STATE.beta, (parsed && parsed.beta) || {})
      });
    } catch (e) { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function $(id) { return document.getElementById(id); }

  function layer() {
    if (!fxEl) {
      fxEl = document.createElement('div');
      fxEl.id = 'fx-layer';
      document.body.appendChild(fxEl);
    }
    return fxEl;
  }

  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ------------------------------------------------------------ public bits
  function isOn(key) {
    if (key === 'starfield') return !!state.starfield;
    if (key === 'secret') return !!state.secret;
    return !!state[key];
  }

  function unlock(key, opts = {}) {
    state[key] = true;
    save();
    applyUnlocks();
    if (opts.silent !== true && window.SFX) SFX.unlock();
  }

  function applyUnlocks() {
    document.body.classList.toggle('starfield-on', !!state.starfield);

    // Бета: интенсивность CRT
    const crt = document.body.style;
    crt.setProperty('--crt-opacity', state.beta.crt ? '' : '0');

    if (state.beta.drone) {
      if (window.SFX) SFX.start('drone', { gain: 0.09 });
    } else if (window.SFX) {
      SFX.stop('drone');
    }

    if (state.beta.kerfus) startKerfus(); else stopKerfus();

    const badge = $('secretBadge');
    if (badge) badge.classList.toggle('hidden', !state.secret);
  }

  function startKerfus() {
    if (kerfusTimer) return;
    const lines = [
      'КЕРФУС: морковь в инвентаре обнаружена. одобряю.',
      'КЕРФУС: в секторе тихо. слишком тихо.',
      'КЕРФУС: не смотри в небо, смотри в отчёт.',
      'КЕРФУС: кабан прошёл мимо датчика. я записал.',
      'КЕРФУС: советую сохранить досье. дважды.',
      'КЕРФУС: если слышишь сирену — это не учебная.'
    ];
    kerfusTimer = setInterval(() => {
      const el = $('vguiStatusText');
      if (el) el.innerText = lines[Math.floor(Math.random() * lines.length)];
    }, 14000);
  }

  function stopKerfus() {
    if (kerfusTimer) clearInterval(kerfusTimer);
    kerfusTimer = null;
  }

  // ------------------------------------------------------------ collapse FX
  async function collapse() {
    if (running) return;
    running = true;
    state.visits = (state.visits || 0) + 1;
    save();

    const win = document.querySelector('.win-outset');
    const body = document.body;
    if (window.SFX) { SFX.click(); SFX.start('siren', { gain: 0.32 }); }
    body.classList.add('fx-flicker', 'fx-shake');

    const fx = layer();
    fx.innerHTML = `<div class="fx-siren" style="position:absolute;inset:0"></div>`;
    await wait(900);
    body.classList.add('lights-out');

    // Терминальные строки поверх окна
    const log = document.createElement('div');
    log.id = 'eggLog';
    log.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8050;width:min(560px,92vw);background:rgba(3,8,5,.92);border:2px solid #3f7c52;padding:12px 14px;font-family:"Courier Prime",monospace;font-size:12px;color:#9ef7a6;line-height:1.55;box-shadow:0 0 40px rgba(0,0,0,.9)';
    log.innerHTML = `<div style="color:#ff5a5a;font-weight:bold;letter-spacing:.08em">!! СИГНАЛ ПОТЕРЯН // АВАРИЙНЫЙ ПРОТОКОЛ</div><div id="eggLogLines"></div>`;
    document.body.appendChild(log);
    const linesWrap = log.querySelector('#eggLogLines');
    const lines = [
      '> сканирование секторов ........... ОК',
      '> целостность архива .............. 61%',
      '> обнаружена аномалия в названии станции',
      '> переключение на резервный генератор',
      '> ВНИМАНИЕ: не смотрите в небо'
    ];
    for (const line of lines) {
      const p = document.createElement('div');
      p.textContent = line;
      linesWrap.appendChild(p);
      if (window.SFX) SFX.blip();
      await wait(430);
    }
    if (window.SFX) SFX.start('alarm', { gain: 0.15 });
    await wait(700);

    if (window.SFX) { SFX.stop('alarm'); SFX.powerdown(); SFX.static(1.4, 0.07); }
    if (win) win.classList.add('crt-off');
    log.remove();
    fx.innerHTML = '<div class="fx-blackout"></div>';
    await wait(1100);

    if (window.SFX) SFX.stop('siren');
    if (isAuthorized()) openEggScreen();
    else openCodeGate();
    running = false;
  }

  // ------------------------------------------------------------ code gate
  function isAuthorized() {
    try {
      return sessionStorage.getItem(AUTH_KEY) === '1' || localStorage.getItem(SECRET_KEY) === '1';
    } catch (e) { return false; }
  }

  function markAuthorized() {
    try { sessionStorage.setItem(AUTH_KEY, '1'); } catch (e) {}
    try { localStorage.setItem(SECRET_KEY, '1'); } catch (e) {}
    if (window.updateSecretTabVisibility) window.updateSecretTabVisibility();
  }

  function openCodeGate() {
    closeEggScreen(true);
    if (window.SFX) SFX.static(0.4, 0.05);
    let attempts = 0;

    eggEl = document.createElement('div');
    eggEl.id = 'eggScreen';
    eggEl.className = 'egg-screen';
    eggEl.innerHTML = `
      <div class="w-full max-w-md text-left">
        <div class="text-[10px] tracking-[.35em] text-[#4f9e63] mb-2 font-mono">TSR://CORE // ACCESS CONTROL</div>
        <div class="egg-title" style="font-size:clamp(18px,4vw,30px)">СИГНАЛ ЕСТЬ. НУЖЕН КОД.</div>
        <p class="text-[12px] text-[#9ad6a4] mt-2 leading-relaxed">
          Терминал служебный. Питание ушло, архив остался — но дальше только по коду доступа.
        </p>
        <form id="eggCodeForm" class="mt-4 flex gap-1">
          <input id="eggCodeInput" autocomplete="off" spellcheck="false" placeholder="код доступа"
                 class="win-inset flex-1 p-2 bg-[#0b1008] text-[#c9ffd1] font-mono text-sm">
          <button type="submit" class="egg-btn">ВОЙТИ</button>
        </form>
        <div id="eggCodeMsg" class="text-[11px] text-[#ff9a9a] mt-2 min-h-[18px] font-mono"></div>
        <div class="text-[9px] text-[#3f6b48] mt-4 font-mono">ESC — вернуться на станцию</div>
      </div>`;
    document.body.appendChild(eggEl);
    document.addEventListener('keydown', escHandler);

    const form = eggEl.querySelector('#eggCodeForm');
    const input = eggEl.querySelector('#eggCodeInput');
    const msg = eggEl.querySelector('#eggCodeMsg');
    setTimeout(() => input.focus(), 60);

    form.onsubmit = (e) => {
      e.preventDefault();
      const value = String(input.value || '').trim().toLowerCase().replace(/\s+/g, '');
      if (!value) return;
      if (value === EGG_PASSWORD) {
        markAuthorized();
        if (window.SFX) SFX.unlock();
        openEggScreen();
        return;
      }
      attempts += 1;
      if (window.SFX) { SFX.error(); SFX.static(0.3, 0.05); }
      input.value = '';
      input.focus();
      if (attempts >= 3) {
        msg.innerHTML = 'КОД НЕ ПОДХОДИТ. Подсказка: два слова латиницей без пробела — «лучше» и «арирал».';
      } else {
        msg.textContent = `КОД НЕ ПОДХОДИТ. ПОПЫТКА ${attempts}/3.`;
      }
    };
  }

  // ------------------------------------------------------------ egg screen
  function openEggScreen() {
    closeEggScreen(true);
    document.body.classList.remove('lights-out');
    if (window.SFX) SFX.static(0.35, 0.05);

    eggEl = document.createElement('div');
    eggEl.id = 'eggScreen';
    eggEl.className = 'egg-screen';
    eggEl.innerHTML = `
      <div class="relative w-full max-w-3xl">
        <div class="text-[10px] tracking-[.35em] text-[#4f9e63] mb-2 font-mono">TSR://CORE // SERVICE TERMINAL</div>
        <h1 class="egg-title">СПАСИБО, ЧТО СИДИТЕ НА САЙТЕ</h1>
        <p class="text-[12px] sm:text-sm text-[#7fbf8b] mt-2 max-w-xl mx-auto leading-relaxed">
          Ты всё ещё здесь. Значит, сигнал дошёл.<br>
          Питание ушло, архив остался. Копайся. Тут есть то, чего нет в обычном режиме.
        </p>
        <div class="text-[10px] text-[#4a7c55] mt-3 font-mono">СЕАНС #${String(state.visits).padStart(3, '0')} &bull; ДОСТУП: ГОСТЕВОЙ &bull; КАНАЛ: 87.9 МГЦ</div>
        <div id="eggBody" class="egg-grid"></div>
        <div class="text-[9px] text-[#3f6b48] mt-5 font-mono">ESC — вернуться на станцию &bull; всё, что откроешь, останется с тобой</div>
      </div>`;
    document.body.appendChild(eggEl);
    document.addEventListener('keydown', escHandler);
    if (window.updateSecretTabVisibility) window.updateSecretTabVisibility();
    renderMainMenu();
  }

  function escHandler(e) {
    if (e.key === 'Escape') returnToStation();
  }

  function closeEggScreen(silent) {
    document.removeEventListener('keydown', escHandler);
    if (eggEl) { eggEl.remove(); eggEl = null; }
    if (!silent) return;
  }

  function eggBtn(id, title, sub) {
    return `<button class="egg-btn" id="${id}">${title}<small>${sub}</small></button>`;
  }

  function renderMainMenu() {
    const body = $('eggBody');
    if (!body) return;
    body.innerHTML = [
      eggBtn('eggStarfield', state.starfield ? '★ ЗВЁЗДНОЕ НЕБО: ВКЛ' : '☆ ОТКРЫТЬ ЗВЁЗДНОЕ НЕБО',
        state.starfield ? 'снять фон и вернуть бетон' : 'награда за любопытство: ночное небо обсерватории'),
      eggBtn('eggSignal', state.foundSignal ? '📡 СИГНАЛ НАЙДЕН' : '📡 НАСТРОИТЬ АНТЕННУ',
        state.foundSignal ? 'частота 87.9 — уже в журнале' : 'поймай несущую в диапазоне 87.5–108.0'),
      eggBtn('eggBeta', '⚙ БЕТА-ФУНКЦИИ', 'CRT, дрон, гейгер, керфус-ассистент'),
      eggBtn('eggGames', '🎮 ПАСХАЛКИ ИГР', 'VoTV, STALKER, Half-Life, Lethal, Backrooms'),
      eggBtn('eggCosmetics', '🎨 БИБЛИОТЕКА ФОНОВ', 'награды, ивенты, обмен'),
      eggBtn('eggReturn', '⏏ ВЕРНУТЬСЯ НА СТАНЦИЮ', 'включить питание и делать вид, что ничего не было')
    ].join('');

    $('eggStarfield').onclick = () => {
      state.starfield = !state.starfield;
      save();
      applyUnlocks();
      if (window.SFX) state.starfield ? SFX.signal() : SFX.click();
      renderMainMenu();
    };
    $('eggSignal').onclick = renderSignalGame;
    $('eggBeta').onclick = renderBeta;
    $('eggGames').onclick = renderGames;
    $('eggCosmetics').onclick = () => { if (window.Cosmetics) Cosmetics.openLibrary(); };
    $('eggReturn').onclick = () => returnToStation();
  }

  // ------------------------------------------------------------ minigame
  function renderSignalGame() {
    const target = 87.9;
    const body = $('eggBody');
    body.innerHTML = `
      <div class="col-span-full text-left">
        <div class="text-[11px] text-[#9ef7a6] mb-2">АНТЕННА // ПОДБОР НЕСУЩЕЙ</div>
        <div class="border border-[#2f5c3c] p-3 bg-[rgba(10,25,15,.6)]">
          <input id="eggFreq" type="range" min="87.5" max="108" step="0.1" value="98" class="w-full accent-[#7bd88f]">
          <div class="flex justify-between text-[10px] text-[#4f9e63] font-mono mt-1">
            <span>87.5</span><span id="eggFreqVal">98.0 МГЦ</span><span>108.0</span>
          </div>
          <div id="eggScope" class="h-12 mt-2 border border-[#2f5c3c] bg-black relative overflow-hidden">
            <div id="eggScopeLine" class="absolute inset-y-0 w-px bg-[#9ef7a6]" style="left:50%"></div>
          </div>
          <div id="eggSignalMsg" class="text-[10px] text-[#7fbf8b] mt-2 min-h-[16px]">...</div>
          <div class="flex gap-2 mt-3">
            <button class="egg-btn" id="eggScan">СКАНИРОВАТЬ</button>
            <button class="egg-btn" id="eggBack">НАЗАД</button>
          </div>
        </div>
      </div>`;
    const freq = $('eggFreq'), val = $('eggFreqVal'), msg = $('eggSignalMsg'), scope = $('eggScope');
    freq.oninput = () => {
      val.textContent = Number(freq.value).toFixed(1) + ' МГЦ';
      const dist = Math.abs(Number(freq.value) - target);
      const near = Math.max(0, 1 - dist / 8);
      if (window.SFX && Math.random() < 0.5) SFX.static(0.12, 0.02 + near * 0.05);
      scope.style.background = `linear-gradient(90deg, rgba(10,25,15,1), rgba(123,216,143,${near * 0.35}), rgba(10,25,15,1))`;
    };
    $('eggScan').onclick = () => {
      const dist = Math.abs(Number(freq.value) - target);
      if (dist < 0.35) {
        state.foundSignal = true;
        save();
        if (window.SFX) SFX.signal();
        msg.innerHTML = '<span style="color:#eaffd9">НЕСУЩАЯ НАЙДЕНА. В канале голос: «...они не в небе. они в отчётах. пиши чаще.»</span>';
        setTimeout(renderMainMenu, 2600);
      } else if (dist < 3) {
        if (window.SFX) SFX.static(0.5, 0.05);
        msg.textContent = 'Рядом. Шум, обрывки слов, но не то.';
      } else {
        if (window.SFX) SFX.error();
        msg.textContent = 'Только шум. Крути дальше.';
      }
    };
    $('eggBack').onclick = renderMainMenu;
  }

  // ------------------------------------------------------------ beta
  function renderBeta() {
    const b = state.beta;
    const row = (key, title, sub) => `
      <label class="flex items-start gap-2 border border-[#2f5c3c] bg-[rgba(10,25,15,.6)] p-2 cursor-pointer">
        <input type="checkbox" data-beta="${key}" ${b[key] ? 'checked' : ''} class="mt-0.5 accent-[#7bd88f]">
        <span><span class="text-[11px] text-[#bff8c4]">${title}</span><small>${sub}</small></span>
      </label>`;
    const body = $('eggBody');
    body.innerHTML = `
      <div class="col-span-full text-left">
        <div class="text-[11px] text-[#9ef7a6] mb-2">БЕТА // НЕ ДЛЯ ОТЧЁТОВ</div>
        <div class="grid gap-2 sm:grid-cols-2">
          ${row('crt', 'CRT-развёртка', 'скан-линии и виньетка поверх архива')}
          ${row('drone', 'Дрон обсерватории', 'низкий гул генератора, как в игре')}
          ${row('geiger', 'Гейгер при открытии досье', 'щелчки на фоне чтения')}
          ${row('kerfus', 'Керфус-ассистент', 'пишет в статус-панель, что думает')}
        </div>
        <div class="flex gap-2 mt-3">
          <button class="egg-btn" id="eggBetaBack">НАЗАД</button>
          <button class="egg-btn" id="eggBetaReset">СБРОСИТЬ ВСЁ</button>
        </div>
      </div>`;
    body.querySelectorAll('[data-beta]').forEach(cb => {
      cb.onchange = () => {
        state.beta[cb.dataset.beta] = cb.checked;
        save();
        applyUnlocks();
        if (window.SFX) cb.checked ? SFX.blip() : SFX.click();
      };
    });
    $('eggBetaBack').onclick = renderMainMenu;
    $('eggBetaReset').onclick = () => {
      state = JSON.parse(JSON.stringify(DEFAULT_STATE));
      save();
      applyUnlocks();
      if (window.SFX) SFX.error();
      renderMainMenu();
    };
  }

  // ------------------------------------------------------------ game eggs
  const GAME_EGGS = [
    { id: 'votv', title: 'Voices of the Void', sub: 'не смотри в небо', text: 'НЕ СМОТРИ В НЕБО. Сигнал идёт с земли.', color: 'rgba(4,8,20,.92)', fx: () => window.SFX && SFX.start('siren', { gain: 0.2 }) },
    { id: 'stalker', title: 'S.T.A.L.K.E.R.', sub: 'выброс', text: 'ВЫБРОС. Укройся. Не смотри на вспышку.', color: 'rgba(60,40,10,.92)', fx: () => window.SFX && SFX.start('alarm', { gain: 0.2 }) },
    { id: 'hl', title: 'Half-Life', sub: 'каскадный резонанс', text: 'КАСКАДНЫЙ РЕЗОНАНС. Сектор C больше не отвечает.', color: 'rgba(5,25,10,.92)', fx: () => window.SFX && SFX.static(1.2, 0.08) },
    { id: 'lethal', title: 'Lethal Company', sub: 'квота', text: 'КВОТА ВЫПОЛНЕНА. Компания довольна. Возвращайтесь.', color: 'rgba(20,5,5,.92)', fx: () => window.SFX && SFX.powerdown() },
    { id: 'backrooms', title: 'Backrooms', sub: 'уровень 0', text: 'ВЫ НЕ ДОЛЖНЫ БЫЛИ ЭТО НАЙТИ. Жёлтые обои помнят вас.', color: 'rgba(70,60,10,.92)', fx: () => window.SFX && SFX.start('drone', { gain: 0.14 }) }
  ];

  function renderGames() {
    const body = $('eggBody');
    body.innerHTML = `
      <div class="col-span-full text-left">
        <div class="text-[11px] text-[#9ef7a6] mb-2">ПАСХАЛКИ // ЧУЖИЕ ВСЕЛЕННЫЕ</div>
        <div class="grid gap-2 sm:grid-cols-2">
          ${GAME_EGGS.map(g => `<button class="egg-btn" data-game="${g.id}">${g.title}<small>${g.sub}</small></button>`).join('')}
        </div>
        <div class="flex gap-2 mt-3"><button class="egg-btn" id="eggGamesBack">НАЗАД</button></div>
      </div>`;
    body.querySelectorAll('[data-game]').forEach(btn => {
      btn.onclick = () => playGameEgg(btn.dataset.game);
    });
    $('eggGamesBack').onclick = renderMainMenu;
  }

  function playGameEgg(id) {
    const g = GAME_EGGS.find(x => x.id === id);
    if (!g) return;
    if (g.fx) g.fx();
    const ov = document.createElement('div');
    ov.className = 'fixed inset-0 z-[8200] flex items-center justify-center p-4 text-center';
    ov.style.background = g.color;
    ov.style.transition = 'opacity .5s ease';
    ov.innerHTML = `
      <div>
        <div class="text-[10px] tracking-[.3em] text-[#7fbf8b] font-mono mb-2">${g.title}</div>
        <div class="egg-title" style="font-size:clamp(18px,4vw,34px)">${g.text}</div>
        <div class="text-[10px] text-[#4a7c55] mt-4 font-mono">клик — выйти</div>
      </div>`;
    document.body.appendChild(ov);
    ov.onclick = () => {
      ov.style.opacity = '0';
      setTimeout(() => ov.remove(), 500);
      if (window.SFX) { SFX.stopAll(); }
      applyUnlocks();
    };
    setTimeout(() => { if (ov.parentNode) { ov.style.opacity = '0'; setTimeout(() => ov.remove(), 500); SFX.stopAll(); applyUnlocks(); } }, 5200);
  }

  // ------------------------------------------------------------ return
  function returnToStation() {
    closeEggScreen();
    const win = document.querySelector('.win-outset');
    const fx = $('fx-layer');
    if (window.SFX) { SFX.stopAll(); SFX.static(0.5, 0.05); SFX.blip(); }
    document.body.classList.remove('lights-out', 'fx-flicker', 'fx-shake');
    if (win) win.classList.remove('crt-off');
    if (fx) fx.innerHTML = '';
    document.body.classList.remove('starfield-on');
    applyUnlocks();
    setTimeout(() => {
      if (window.SFX) SFX.unlock();
      toast('Питание восстановлено. Архив снова в сети.');
    }, 300);
  }

  function toast(text) {
    let el = $('eggToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'eggToast';
      el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:8300;background:rgba(6,14,9,.94);color:#bff8c4;border:1px solid #3f7c52;padding:7px 14px;font-family:"Courier Prime",monospace;font-size:11px;box-shadow:0 6px 24px rgba(0,0,0,.7)';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; }, 3200);
  }

  // ------------------------------------------------------------ title ritual
  function bindTitle() {
    const bar = $('topTitleBar');
    if (!bar) return;
    bar.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      clicks += 1;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { clicks = 0; }, CLICK_WINDOW);

      if (window.SFX) { clicks === 1 ? SFX.blip() : SFX.click(); }
      const nameEl = bar.querySelector('.exe-name') || bar;
      nameEl.classList.add('glitch-text');
      nameEl.dataset.text = nameEl.textContent;
      setTimeout(() => {
        nameEl.classList.remove('glitch-text');
        delete nameEl.dataset.text;
      }, 420);

      if (clicks === 2) {
        document.body.classList.add('fx-shake');
        setTimeout(() => document.body.classList.remove('fx-shake'), 500);
        if (window.SFX) SFX.error();
      }
      if (clicks >= CLICKS_NEEDED) {
        clicks = 0;
        collapse();
      }
    });
  }

  // ------------------------------------------------------------ secret word
  function bindTyping() {
    document.addEventListener('keydown', (e) => {
      if (e.key.length !== 1) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;
      keystroke = (keystroke + e.key.toLowerCase()).slice(-12);
      if (keystroke.includes('argemia')) {
        keystroke = '';
        if (!state.secret) {
          unlock('secret');
          toast('АРГЕМИЯ ПРОСНУЛАСЬ. Она будет присматривать за архивом.');
          if (window.SFX) SFX.signal();
        } else {
          toast('Аргемия уже здесь. Она никуда не уходит.');
        }
      }
    });
  }

  // ------------------------------------------------------------ init
  function init() {
    applyUnlocks();
    bindTitle();
    bindTyping();
  }

  window.EGG = { init, collapse, unlock, isOn, applyUnlocks, state: () => state };
})();
