/* ============================================================
   НАСТРОЙКИ САЙТА — название везде + свои звуки.

   Что здесь можно менять:
     • название архива (заголовок окна, шапка, title вкладки, BIOS в интро);
     • путь .exe в заголовке окна;
     • включать/выключать интро и повторять его;
     • каждый звук заменить своим mp3/wav/ogg (кнопка «Заменить»).

   Свои звуки лежат в localStorage (aso_sound_overrides_v1) как data URL,
   поэтому работают и в DEMO, и на GitHub Pages без сервера.
   Ограничение одного файла — 1,5 МБ (localStorage общий ~5 МБ).
   ============================================================ */
(function () {
  const SKEY = 'aso_site_settings_v1';
  const OKEY = 'aso_sound_overrides_v1';
  const INTRO_KEY = 'aso_intro_enabled_v1';
  const MAX_FILE = 1.5 * 1024 * 1024;

  const DEFAULTS = {
    name: 'THE SKEPTIC REPORT',
    exe: 'C:\\ARCHIVE\\SKEPTIC_REPORT_EXPLORER.EXE'
  };

  // id → что делает звук. id совпадает с методом SFX / именем файла.
  const SOUNDS = [
    { id: 'click', title: 'Клики интерфейса', desc: 'Кнопки, меню, «Сохранить», переключатели.' },
    { id: 'blip', title: 'Наведение и мелочи', desc: 'Лёгкий писк при выборе, смене фильтра, подсказках.' },
    { id: 'error', title: 'Ошибка', desc: 'Неверный код, запрет, пустая форма.' },
    { id: 'page', title: 'Перелистывание', desc: 'Смена отчёта, вкладки, страницы статьи.' },
    { id: 'stamp', title: 'Печать «ПРИНЯТО»', desc: 'Штамп при публикации отчёта.' },
    { id: 'static', title: 'Радиопомехи', desc: 'Интро и пасхалка: шипение эфира.' },
    { id: 'siren', title: 'Сирена', desc: 'Пасхалка (авария на станции), тревожные ивенты.' },
    { id: 'alarm', title: 'Тревога', desc: 'Двухтональная сирена тревоги.' },
    { id: 'drone', title: 'Гул станции', desc: 'Фоновый низкий гул обсерватории.' },
    { id: 'geiger', title: 'Счётчик Гейгера', desc: 'Щелчки радиации (пасхалка, бета-функции).' },
    { id: 'kerfus', title: 'Керфус', desc: 'Писк керфуса в пасхалке.' },
    { id: 'powerdown', title: 'Выключение питания', desc: 'Свет гаснет / ПК выключается.' },
    { id: 'unlock', title: 'Разблокировка', desc: 'Успешный вход в секретный терминал.' },
    { id: 'signal', title: 'Сигнал рации', desc: 'Уведомление, входящий сигнал.' },
    { id: 'fanStart', title: 'Кулер ПК', desc: 'Интро: вентилятор раскручивается при включении.' },
    { id: 'hddSeek', title: 'Жёсткий диск', desc: 'Интро: щелчки винчестера при загрузке.' },
    { id: 'winStartup', title: 'Звук запуска Windows', desc: 'Интро и меню «Вид» — фирменный аккорд.' }
  ];

  function readSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SKEY) || '{}') || {};
      return Object.assign({}, DEFAULTS, raw);
    } catch (e) { return Object.assign({}, DEFAULTS); }
  }

  function saveSettings(patch) {
    const next = Object.assign(readSettings(), patch);
    try { localStorage.setItem(SKEY, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  function readOverrides() {
    try { return JSON.parse(localStorage.getItem(OKEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  function saveOverrides(obj) {
    try { localStorage.setItem(OKEY, JSON.stringify(obj)); return true; }
    catch (e) { return false; }
  }

  // ------------------------------------------------------------- название
  function applySiteName() {
    const s = readSettings();

    if (!document.documentElement.dataset.baseTitle) {
      document.documentElement.dataset.baseTitle = document.title;
    }
    const base = document.documentElement.dataset.baseTitle;
    document.title = base.replace(/^THE SKEPTIC REPORT/, s.name);

    const og = document.querySelector('meta[property="og:title"]');
    if (og) og.setAttribute('content', (og.getAttribute('content') || '').replace(/^THE SKEPTIC REPORT/, s.name));

    document.querySelectorAll('.title-chip').forEach(n => { n.textContent = s.name; });
    document.querySelectorAll('.exe-name').forEach(n => { n.textContent = s.exe; });

    // «THE SKEPTIC REPORT v2.0 // ...» в шапках profile/admin/article
    document.querySelectorAll('header span, footer span, .statusbar span').forEach(n => {
      if (!n.children.length && /THE SKEPTIC REPORT/.test(n.textContent)) {
        n.textContent = n.textContent.replace(/THE SKEPTIC REPORT/g, s.name);
      }
    });
  }

  function introEnabled() {
    try { return localStorage.getItem(INTRO_KEY) !== '0'; } catch (e) { return true; }
  }

  // ------------------------------------------------------------- окно
  let modal = null;

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  function soundState(id) {
    const src = readOverrides()[id];
    if (!src) return 'синтез';
    return src.startsWith('data:') ? 'свой файл' : src;
  }

  function render() {
    if (!modal) return;
    const s = readSettings();
    modal.querySelector('#setName').value = s.name;
    modal.querySelector('#setExe').value = s.exe;
    modal.querySelector('#setIntro').checked = introEnabled();

    modal.querySelector('#setSoundList').innerHTML = SOUNDS.map(item => `
      <div class="snd-row" data-snd="${item.id}">
        <div class="snd-info">
          <b>${item.title}</b>
          <span>${item.desc}</span>
        </div>
        <span class="snd-state ${soundState(item.id) === 'синтез' ? 'is-synth' : 'is-custom'}">${soundState(item.id)}</span>
        <button type="button" class="snd-btn" data-act="play" title="Прослушать">▶</button>
        <label class="snd-btn snd-upload" title="Заменить своим файлом">
          Заменить
          <input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" data-act="file" hidden>
        </label>
        <button type="button" class="snd-btn" data-act="reset" title="Вернуть синтез">Сброс</button>
      </div>`).join('');
  }

  function toast(msg, ok = true) {
    if (window.toast) { window.toast(msg, ok); return; }
    const t = el('div', 'settings-toast', msg);
    t.style.background = ok ? '#1d3a24' : '#3a1d1d';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  function preview(id) {
    if (!window.SFX) return;
    if (id === 'winStartup') { SFX.chime(0.6); return; }
    const loops = ['siren', 'alarm', 'drone', 'geiger'];
    if (loops.includes(id)) {
      SFX.start(id, { gain: 0.28 });
      setTimeout(() => SFX.stop(id), 2600);
      return;
    }
    if (typeof SFX[id] === 'function') SFX[id]();
  }

  function handleFile(input) {
    const file = input.files && input.files[0];
    const row = input.closest('.snd-row');
    const id = row && row.dataset.snd;
    if (!file || !id) return;
    if (file.size > MAX_FILE) {
      toast('Файл больше 1,5 МБ — не влезет в localStorage. Сожми mp3.', false);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const overrides = readOverrides();
      overrides[id] = String(reader.result);
      if (!saveOverrides(overrides)) {
        toast('Не хватило места в localStorage. Удали другие звуки.', false);
        return;
      }
      SFX.fileChecked = {};
      render();
      toast('Звук заменён: ' + id);
      preview(id);
    };
    reader.onerror = () => toast('Не получилось прочитать файл.', false);
    reader.readAsDataURL(file);
  }

  function build() {
    if (modal) return modal;
    modal = el('div', 'settings-modal hidden');
    modal.id = 'siteSettings';
    modal.innerHTML = `
      <div class="settings-window win-outset">
        <div class="settings-title">
          <span>НАСТРОЙКИ САЙТА</span>
          <button type="button" class="settings-x" data-act="close" aria-label="Закрыть">✕</button>
        </div>

        <div class="settings-body">
          <section class="set-block">
            <div class="set-head">НАЗВАНИЕ</div>
            <label class="set-row">
              <span>Название архива</span>
              <input id="setName" class="win-inset" maxlength="40" placeholder="THE SKEPTIC REPORT">
            </label>
            <label class="set-row">
              <span>Путь .exe в заголовке</span>
              <input id="setExe" class="win-inset" maxlength="80">
            </label>
            <div class="set-actions">
              <button type="button" class="win-btn win-btn-primary font-bold" data-act="saveName">Сохранить название</button>
              <span class="set-hint">Применится сразу: шапка, вкладка браузера, BIOS в интро.</span>
            </div>
          </section>

          <section class="set-block">
            <div class="set-head">ИНТРО</div>
            <label class="set-check">
              <input type="checkbox" id="setIntro">
              <span>Показывать раскадровку при входе (глаза → комната → ПК → сайт)</span>
            </label>
            <div class="set-actions">
              <button type="button" class="win-btn" data-act="replay">Повторить интро</button>
              <span class="set-hint">Отключить совсем можно и ссылкой: index.html?nointro=1</span>
            </div>
          </section>

          <section class="set-block">
            <div class="set-head">ЗВУКИ<span class="set-sub">замени любой на свой файл</span></div>
            <div id="setSoundList" class="snd-list"></div>
            <div class="set-actions">
              <button type="button" class="win-btn" data-act="resetSounds">Все звуки — по умолчанию</button>
              <span class="set-hint">Кнопка «▶» проигрывает звук, «Заменить» — твой mp3/wav/ogg.</span>
            </div>
          </section>
        </div>

        <div class="settings-foot">
          <span id="setStatus" class="settings-status">DEMO: настройки хранятся в этом браузере</span>
          <button type="button" class="win-btn" data-act="close">Закрыть</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) {
        if (e.target === modal) close();
        return;
      }
      const act = btn.dataset.act;
      if (act === 'close') return close();
      if (act === 'saveName') {
        const name = (modal.querySelector('#setName').value || '').trim() || DEFAULTS.name;
        const exe = (modal.querySelector('#setExe').value || '').trim() || DEFAULTS.exe;
        saveSettings({ name, exe });
        applySiteName();
        toast('Название обновлено');
        return;
      }
      if (act === 'replay') {
        try { sessionStorage.removeItem('aso_intro_seen_v1'); } catch (e) {}
        location.href = 'index.html?intro=1';
        return;
      }
      if (act === 'resetSounds') {
        saveOverrides({});
        if (window.SFX) SFX.fileChecked = {};
        render();
        toast('Все звуки вернулись к синтезу');
        return;
      }
      const row = btn.closest('.snd-row');
      const id = row && row.dataset.snd;
      if (!id) return;
      if (act === 'play') return preview(id);
      if (act === 'reset') {
        const overrides = readOverrides();
        delete overrides[id];
        saveOverrides(overrides);
        if (window.SFX) SFX.fileChecked = {};
        render();
        toast('Сброшено: ' + id);
        return;
      }
    });

    modal.addEventListener('change', (e) => {
      if (e.target.matches('input[data-act="file"]')) handleFile(e.target);
      if (e.target.id === 'setIntro') {
        try { localStorage.setItem(INTRO_KEY, e.target.checked ? '1' : '0'); } catch (err) {}
        toast(e.target.checked ? 'Интро включено' : 'Интро выключено');
      }
    });

    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });

    render();
    return modal;
  }

  function open() {
    build().classList.remove('hidden');
    render();
  }

  function close() {
    if (modal) modal.classList.add('hidden');
  }

  window.SITE = {
    read: readSettings,
    save: saveSettings,
    name() { return readSettings().name; },
    exe() { return readSettings().exe; },
    apply: applySiteName,
    introEnabled,
    sounds: SOUNDS,
    overrides: readOverrides
  };

  window.openSiteSettings = open;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applySiteName);
  } else {
    applySiteName();
  }
})();
