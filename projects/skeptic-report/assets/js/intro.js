/* ============================================================
   INTRO — кинематографичный вход на сайт.
   Раскадровка:
     1) чёрный экран, в темноте открываются глаза;
     2) тёмная комната: настоящий старый ПК с фото на деревянном столе,
        плакат «I WANT TO BELIEVE», лампа, мусор;
     3) одно нажатие на кнопку питания — сразу звук Windows, кулер, HDD,
        монитор загорается и грузится BIOS со статистикой архива;
     4) внутри экрана появляется сам сайт, камера наезжает в монитор
        до полного экрана, вспышка — и мы на сайте.

   Один раз за сессию. Повторить: index.html?intro=1
   Отключить: index.html?nointro=1 (используется для iframe внутри интро).
   Настройки: «Вид → Настройки сайта».
   ============================================================ */
(function () {
  const SEEN_KEY = 'aso_intro_seen_v1';
  const ON_KEY = 'aso_intro_enabled_v1';
  const params = new URLSearchParams(location.search);
  if (params.has('nointro') || params.get('embed') === '1') return;

  let seen = false;
  try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch (e) {}
  const forced = params.get('intro') === '1';
  if (seen && !forced) return;
  try { if (localStorage.getItem(ON_KEY) === '0' && !forced) return; } catch (e) {}

  let root = null;
  let phase = 'eyes';
  let finished = false;
  let zoomTimer = null;

  function el(tag, cls, html) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function siteName() {
    try {
      if (window.SITE && typeof SITE.name === 'function') return SITE.name();
    } catch (e) {}
    return 'THE SKEPTIC REPORT';
  }

  // ------------------------------------------------------------ статистика
  // app.js объявляет reports/universes через `let` — это глобальные
  // лексические переменные, а не свойства window. Читаем осторожно.
  function globalList(name) {
    try {
      const v = eval(name); // eslint-disable-line no-eval
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  function collectStats() {
    const reportsList = globalList('reports');
    const articlesList = globalList('articlesCache');
    const universesList = globalList('universes');
    const users = (window.ASO_ACCOUNTS && ASO_ACCOUNTS.readAccounts) ? ASO_ACCOUNTS.readAccounts() : [];
    const views = (window.PRESENCE && PRESENCE.totalViews) ? PRESENCE.totalViews() : 0;
    const online = (window.PRESENCE && PRESENCE.online) ? PRESENCE.online() : 1;
    const comments = reportsList.reduce((n, r) => n + ((r.comments || []).length), 0);
    return [
      { label: 'ОТЧЁТОВ В АРХИВЕ', value: reportsList.length },
      { label: 'СТАТЕЙ', value: articlesList.length },
      { label: 'ВСЕЛЕННЫХ', value: universesList.length },
      { label: 'СОТРУДНИКОВ', value: users.length },
      { label: 'КОММЕНТАРИЕВ', value: comments },
      { label: 'ПРОСМОТРОВ', value: views },
      { label: 'СЕЙЧАС НА САЙТЕ', value: online }
    ];
  }

  // ------------------------------------------------------------ разметка
  function build() {
    root = el('div', 'tsr-intro phase-eyes');
    root.id = 'tsrIntro';
    root.innerHTML = `
      <div class="intro-camera">
        <div class="intro-room">
          <div class="room-wall"></div>
          <div class="room-floor"></div>
          <div class="room-glow"></div>

          <div class="room-poster" aria-hidden="true">
            <img src="assets/img/intro/poster.jpg" alt="">
            <span class="poster-tape t1"></span>
            <span class="poster-tape t2"></span>
          </div>

          <div class="room-lamp" aria-hidden="true">
            <div class="lamp-head"></div>
            <div class="lamp-arm"></div>
            <div class="lamp-cone"></div>
          </div>

          <div class="room-desk" aria-hidden="true">
            <div class="desk-top"></div>
            <div class="desk-front"></div>
            <div class="desk-grooves"></div>
            <div class="desk-props">
              <span class="prop-mug"></span>
              <span class="prop-papers"></span>
              <span class="prop-pen"></span>
            </div>
          </div>

          <div class="pc-stage" id="introPc">
            <div class="pc-halo" aria-hidden="true"></div>
            <img class="pc-img" src="assets/img/intro/pc-cutout-2x.png" alt="Старый компьютер на столе" draggable="false">
            <div class="pc-light" aria-hidden="true"></div>

            <div class="pc-screen" id="introScreen">
              <div class="crt-off" id="crtOff"></div>
              <div class="crt-content" id="crtContent">
                <div class="crt-head">
                  <span>ARCHIVE OS 2.1</span>
                  <span id="crtClock">00:00</span>
                </div>
                <div class="crt-boot" id="introBootLog"></div>
                <div class="crt-stats" id="introStats"></div>
                <div class="crt-iframe-wrap" id="introIframeWrap"></div>
              </div>
              <div class="crt-scan" aria-hidden="true"></div>
              <div class="crt-glare" aria-hidden="true"></div>
            </div>

            <button type="button" class="pc-power" id="introPower" aria-label="Кнопка питания"></button>
            <div class="pc-power-ring" id="powerRing" aria-hidden="true"></div>
            <div class="pc-power-hint" id="powerHint">
              <span class="hint-key">⏻</span> НАЖМИ ПИТАНИЕ
            </div>
          </div>

          <div class="room-trash" aria-hidden="true">
            <span class="paper p1"></span>
            <span class="paper p2"></span>
            <span class="paper p3"></span>
            <span class="can"></span>
            <span class="cable"></span>
          </div>

          <div class="room-dust" aria-hidden="true"></div>
        </div>
      </div>

      <div class="intro-eyelids">
        <span class="lid top"></span>
        <span class="lid bottom"></span>
        <span class="intro-eye-slits"><i class="eye-slit"></i><i class="eye-slit"></i></span>
        <span class="intro-eyes-hint">ОТКРОЙ ГЛАЗА</span>
      </div>

      <div class="intro-ui">
        <div class="intro-step" id="introStep">1 / 2 — ПРИВЕТ, ОПЕРАТОР</div>
        <div class="intro-actions">
          <button type="button" class="intro-skip" id="introSkip">ПРОПУСТИТЬ ▸▸</button>
        </div>
      </div>

      <div class="intro-flash" id="introFlash"></div>`;

    document.body.appendChild(root);
    document.body.classList.add('intro-lock');

    document.getElementById('introSkip').addEventListener('click', (e) => { e.stopPropagation(); finish(true); });

    // Одно нажатие = сразу включается. Клик по всему ПК, кнопке, клавиатуре.
    const pc = document.getElementById('introPc');
    const power = document.getElementById('introPower');
    power.addEventListener('click', (e) => { e.stopPropagation(); bootPc(); });
    pc.addEventListener('click', () => bootPc());

    // Enter / Space тоже включают
    document.addEventListener('keydown', function onKey(ev) {
      if (phase !== 'room') return;
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); bootPc(); }
    });
  }

  // ------------------------------------------------------------ стартовый экран
  // Интро больше не стартует само: сначала кнопка, и только после неё
  // открываются глаза, комната и начинается залёт камеры в монитор.
  function buildStart() {
    const s = el('div', 'intro-start');
    s.innerHTML = `
      <div class="is-frame">
        <div class="is-title">${esc(siteName())}</div>
        <div class="is-sub">ПОЛЕВОЙ АРХИВ АНОМАЛИЙ · АРХИВНЫЙ ТЕРМИНАЛ</div>
        <button type="button" class="is-go" id="introGo">▶ ВОЙТИ В АРХИВ</button>
        <div class="is-hint">дальше — комната оператора. нажми питание, и камера влетит в монитор</div>
      </div>`;
    root.appendChild(s);
    const go = s.querySelector('#introGo');
    const enter = (e) => {
      e.stopPropagation();
      s.classList.add('gone');
      setTimeout(() => s.remove(), 420);
      document.removeEventListener('keydown', onEnter);
      startEyes();
    };
    const onEnter = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(e); }
    };
    if (go) {
      go.addEventListener('click', enter);
      setTimeout(() => { try { go.focus(); } catch (e) {} }, 60);
    }
    document.addEventListener('keydown', onEnter);
  }

  function setStep(text) {
    const s = document.getElementById('introStep');
    if (s) s.textContent = text;
  }

  function isMuted() {
    try { return localStorage.getItem('aso_sound') === '0'; } catch (e) { return false; }
  }

  function reduced() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  // ------------------------------------------------------------ фаза 1: глаза
  function startEyes() {
    setStep('1 / 2 — ПРИВЕТ, ОПЕРАТОР');
    setTimeout(() => {
      if (finished) return;
      root.classList.remove('phase-eyes');
      root.classList.add('phase-room');
      phase = 'room';
      setStep('2 / 2 — НАЖМИ ПИТАНИЕ');
      if (window.SFX && !isMuted()) {
        SFX.static(0.3, 0.03);
        SFX.start('drone', { gain: 0.03 });
      }
    }, reduced() ? 500 : 3300);
  }

  // ------------------------------------------------------------ фаза 2: запуск
  function bootPc() {
    // если кликнули ещё во время «глаз» — сразу открываем комнату и включаем
    if (phase === 'eyes') {
      root.classList.remove('phase-eyes');
      root.classList.add('phase-room');
      phase = 'room';
    }
    if (phase !== 'room') return;
    phase = 'boot';
    root.classList.add('phase-boot');
    setStep('ЗАГРУЗКА АРХИВА...');

    const hint = document.getElementById('powerHint');
    if (hint) hint.remove();
    const ring = document.getElementById('powerRing');
    if (ring) ring.remove();

    if (window.SFX && !isMuted()) {
      SFX.click();
      SFX.stop('drone');
      SFX.chime(0.55);
      setTimeout(() => SFX.fanStart(), 80);
      setTimeout(() => SFX.hddSeek(), 650);
    }

    const scr = document.getElementById('introScreen');
    if (scr) scr.classList.add('on');

    const stats = collectStats();
    renderBootLog(stats);
    renderStats(stats);

    setTimeout(() => { if (scr) scr.classList.add('stats'); }, reduced() ? 500 : 1900);

    const clock = document.getElementById('crtClock');
    if (clock) {
      const d = new Date();
      clock.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }

    setTimeout(insertFrame, reduced() ? 400 : 3400);
  }

  function renderBootLog(stats) {
    const log = document.getElementById('introBootLog');
    if (!log) return;
    const lines = [
      'TSR BIOS v2.1 — ALPHA STATION',
      'CPU: K6-III 450 MHz ....... OK',
      'RAM: 64 MB ................ OK',
      'HDD: QUANTUM 4.3 GB ....... OK',
      'CRT: 15\" 1024x768 ......... OK',
      'MODEM: 56k ................ OK',
      'AUDIO: chime .............. OK',
      '',
      'ЗАГРУЗКА ' + siteName() + '...'
    ];
    log.innerHTML = '';
    lines.forEach((line, i) => {
      const row = el('div', 'boot-line', esc(line) || '&nbsp;');
      row.style.animationDelay = (i * 90) + 'ms';
      log.appendChild(row);
    });
  }

  function renderStats(stats) {
    const box = document.getElementById('introStats');
    if (!box) return;
    box.innerHTML = stats.map((s, i) => `
      <div class="stat-row" style="animation-delay:${800 + i * 110}ms">
        <span class="stat-label">${esc(s.label)}</span>
        <span class="stat-value" data-target="${Number(s.value) || 0}">0</span>
      </div>`).join('');

    box.querySelectorAll('.stat-value').forEach(node => {
      const target = Number(node.dataset.target) || 0;
      let current = 0;
      const step = Math.max(1, Math.round(target / 18));
      setTimeout(() => {
        const timer = setInterval(() => {
          current += step;
          if (current >= target) { current = target; clearInterval(timer); }
          node.textContent = String(current).padStart(2, '0');
        }, 60);
      }, 900);
    });
  }

  // ------------------------------------------------------------ сайт в мониторе
  function insertFrame() {
    if (finished) return;
    const wrap = document.getElementById('introIframeWrap');
    const screen = document.getElementById('introScreen');
    if (!wrap || !screen) return;

    const frame = document.createElement('iframe');
    frame.src = 'index.html?nointro=1&embed=1';
    frame.className = 'intro-iframe';
    frame.setAttribute('title', siteName());
    frame.setAttribute('tabindex', '-1');
    frame.setAttribute('scrolling', 'no');

    const DESIGN_W = 1440, DESIGN_H = 900;
    const fit = () => {
      const w = screen.clientWidth || 300;
      const scale = w / DESIGN_W;
      frame.style.width = DESIGN_W + 'px';
      frame.style.height = DESIGN_H + 'px';
      frame.style.transform = `scale(${scale})`;
    };
    fit();
    frame.addEventListener('load', () => {
      fit();
      frame.classList.add('ready');
      wrap.classList.add('ready');
      zoomTimer = setTimeout(zoomIn, reduced() ? 300 : 1700);
    });
    wrap.appendChild(frame);
  }

  // ------------------------------------------------------------ фаза 3: наезд
  function zoomIn() {
    if (finished) return;
    phase = 'zoom';
    root.classList.add('phase-zoom');
    setStep('');

    const stage = document.querySelector('.intro-camera');
    const screen = document.getElementById('introScreen');
    if (!stage || !screen) { finish(false); return; }

    // масштаб такой, чтобы экран монитора закрыл весь вьюпорт
    const r = screen.getBoundingClientRect();
    const scale = Math.max(window.innerWidth / r.width, window.innerHeight / r.height) * 1.03;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const tx = (s) => (window.innerWidth / 2) - cx * s;
    const ty = (s) => (window.innerHeight / 2) - cy * s;
    const mid = scale * 0.62;   // первый шаг: камера подлетает к монитору
    stage.style.transformOrigin = '0 0';
    stage.style.transition = reduced() ? 'none' : 'transform 900ms cubic-bezier(.42,0,.58,1)';
    stage.style.transform = `translate(${tx(mid)}px, ${ty(mid)}px) scale(${mid})`;

    // второй шаг: проходим сквозь рамку — экран закрывает весь вьюпорт
    setTimeout(() => {
      if (finished) return;
      stage.style.transition = reduced() ? 'none' : 'transform 1150ms cubic-bezier(.72,.02,.9,.55)';
      stage.style.transform = `translate(${tx(scale)}px, ${ty(scale)}px) scale(${scale})`;
      setTimeout(() => {
        const flash = document.getElementById('introFlash');
        if (flash) flash.classList.add('on');
        setTimeout(() => finish(false), reduced() ? 120 : 430);
      }, reduced() ? 120 : 1000);
    }, reduced() ? 100 : 900);
  }

  // ------------------------------------------------------------ финал
  function finish(skipped) {
    if (finished) return;
    finished = true;
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
    if (zoomTimer) clearTimeout(zoomTimer);
    document.body.classList.remove('intro-lock');
    const node = root;
    if (node) {
      node.classList.add('phase-out');
      setTimeout(() => node.remove(), 600);
    }
    if (window.SFX && !isMuted()) {
      SFX.stop('drone');
      if (skipped) SFX.click();
    }
    window.dispatchEvent(new Event('tsr:intro-done'));
  }

  // ------------------------------------------------------------ старт
  function boot() {
    // не мешаем, если пользователь зашёл на страницу-читалку статьи/профиль
    const page = location.pathname.split('/').pop() || 'index.html';
    if (page !== 'index.html' && page !== '') return;
    build();
    buildStart();
    // страховка: если что-то пошло не так — не держим сайт заложником
    setTimeout(() => { if (!finished && phase !== 'zoom') finish(true); }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 60));
  else setTimeout(boot, 60);
})();
