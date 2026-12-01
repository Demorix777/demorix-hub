// UI-логика архива (адаптировано из прототипа). Данные — через Store (assets/js/store.js).
// Audio FX using Web Audio (Windows 2000 Click & Source Engine Beep)
    let audioCtx = null;
    let soundEnabled = true;

    function playWinClick() {
      if (window.SFX) { if (soundEnabled) SFX.click(); return; }
      if (!soundEnabled) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.03);
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + 0.03);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.03);
      } catch (e) {}
    }

    function playSourceBlip() {
      if (window.SFX) { if (soundEnabled) SFX.blip(); return; }
      if (!soundEnabled) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.setValueAtTime(1320, audioCtx.currentTime + 0.02);
        gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.06);
      } catch (e) {}
    }

    function toggleAudio() {
      soundEnabled = !soundEnabled;
      try { localStorage.setItem('aso_sound', soundEnabled ? '1' : '0'); } catch (e) {}
      if (window.SFX) SFX.setMuted(!soundEnabled);
      const b = document.getElementById('soundBadge');
      if (soundEnabled) {
        b.innerText = 'AUDIO: ON';
        b.className = 'px-1.5 py-0.5 border border-black bg-emerald-300 text-black font-mono text-[10px]';
        playSourceBlip();
      } else {
        b.innerText = 'AUDIO: OFF';
        b.className = 'px-1.5 py-0.5 border border-black bg-red-400 text-white font-mono text-[10px]';
      }
    }

    // AUTH / USER STATE
    // currentUser — проекция профиля Supabase (или гостя) для UI-слоя.
    // Реальные данные лежат в auth.users + public.users, пароли здесь не хранятся.
    let currentUser = {
      id: null,
      username: "Гость",
      platform: "guest",
      avatar: "👤",
      role: "GUEST",
      bio: "Анонимный посетитель станции. Войдите, чтобы писать отчёты, ставить оценки и комментировать.",
      motto: "",
      require2fa: false,
      has2fa: false
    };

    const GUEST_KEY = 'aso_guest_profile_v1';

    function applySession(profile) {
      if (profile) {
        currentUser = {
          id: profile.id,
          username: profile.username,
          platform: profile.platform || 'local',
          avatar: profile.avatar || '🎮',
          role: profile.role || 'RESEARCHER',
          bio: profile.bio || 'Научный сотрудник комплекса.',
          motto: profile.motto || '',
          email: profile.email || '',
          require2fa: Boolean(profile.require2fa),
          has2fa: Boolean(profile.has2fa)
        };
      } else {
        currentUser = {
          id: null,
          username: "Гость",
          platform: "guest",
          avatar: "👤",
          role: "GUEST",
          bio: "Анонимный посетитель станции. Войдите, чтобы писать отчёты, ставить оценки и комментировать.",
          motto: "",
          require2fa: false,
          has2fa: false
        };
      }
      updateUserHeaderUI();
      updateAccountUI();
    }


    // «Гость» — системная метка, её показываем на языке интерфейса.
    function uiName(name) {
      const n = String(name || '');
      if (n === 'Гость' && window.I18N) return I18N.t('Гость');
      return n;
    }

    // State Variables
    let currentUniverse = 'votv';
    // Список вселенных приходит из Store (таблица universes или BUILTIN_UNIVERSES в демо).
    let universes = [];
    let currentSelectedId = 'votv-01';
    let threatFilter = 'ALL';
    let onlyMyDocsFilter = false;
    let hoveredStarValue = 0;
    let reports = [];

    // Temporary pages array for builder modal
    let builderPages = [];

    // Rating labels map for hover tooltips
    const STAR_LABELS = {
      0: "Наведите на звёзды для выбора оценки",
      1: "1/5 — Ужасно / Бред и выдумка",
      2: "2/5 — Слабо / Неубедительно",
      3: "3/5 — Нормально / Обычный рапорт",
      4: "4/5 — Достоверно / Хороший скепсис",
      5: "5/5 — Эталонный скепсис / Канон станции"
    };

    // Calculation helper for average star rating
    function getReportRatingStats(r) {
      if (!r) return { avg: "0.0", count: 0, userScore: null };
      
      // Migration check from old array format
      if (Array.isArray(r.ratings) && !r.userRatings) {
        r.userRatings = {};
        r.ratings.forEach((val, idx) => {
          r.userRatings[`Сотрудник_${idx + 1}`] = val;
        });
        delete r.ratings;
      } else if (!r.userRatings) {
        r.userRatings = {};
      }

      const scores = Object.values(r.userRatings);
      const count = scores.length;
      const sum = scores.reduce((a, b) => a + Number(b), 0);
      const avg = count > 0 ? (sum / count).toFixed(1) : "0.0";
      const userKey = currentUser.username.trim();
      const userScore = r.userRatings[userKey] || null;

      return { avg, count, userScore };
    }

    function getAverageRating(r) {
      return Number(getReportRatingStats(r).avg);
    }

    async function bootApp() {
      // Битая ссылка на скриншот → аккуратная заглушка вместо иконки браузера
      document.addEventListener('error', (e) => {
        const el = e.target;
        if (!el || el.tagName !== 'IMG' || el.dataset.fallback) return;
        el.dataset.fallback = '1';
        el.style.display = 'none';
        const ph = document.createElement('div');
        ph.className = 'text-[10px] text-slate-600 font-mono p-2 text-center border border-dashed border-slate-400';
        ph.innerText = '[ ФОТОДОКУМЕНТ НЕДОСТУПЕН / ССЫЛКА УСТАРЕЛА ]';
        el.insertAdjacentElement('afterend', ph);
      }, true);

      const banner = document.getElementById('demoBanner');
      if (banner) banner.classList.toggle('hidden', Store.isLive);

      try {
        await Store.init();
      } catch (e) {
        console.error('[auth]', e);
        alert('Ошибка авторизации: ' + e.message);
      }

      // Если вернулись из Discord по второму фактору — отмечаем подтверждение.
      try {
        await Store.completeDiscord2fa();
      } catch (e) {
        console.error('[2fa]', e);
        alert(e.message);
      }

      // Аккаунт: live — Supabase, demo — локальный аккаунт (accounts.js).
      if (Store.isLive) applySession(Store.profile);
      else applySession(window.ASO_ACCOUNTS ? ASO_ACCOUNTS.session() : null);

      // Вселенные (папки): встроенные + одобренные пользовательские.
      try {
        universes = await Store.loadUniverses();
      } catch (e) {
        console.error('[universes]', e);
        universes = JSON.parse(JSON.stringify(window.BUILTIN_UNIVERSES || []));
      }
      if (!universes.length) universes = JSON.parse(JSON.stringify(window.BUILTIN_UNIVERSES || []));
      // DEMO: пользовательские папки и картинки-иконки живут между перезагрузками.
      const savedUniverses = loadSavedUniverses();
      if (savedUniverses) universes = savedUniverses;
      if (!universes.some(u => u.slug === currentUniverse)) {
        currentUniverse = universes[0]?.slug || 'custom';
      }
      renderUniverseFolders();
      populateUniverseSelect();

      // Гостевой ник больше не подставляется автоматически: показываем только реальный аккаунт.
      localStorage.removeItem(GUEST_KEY);

      try {
        reports = await Store.loadReports();
      } catch (e) {
        console.error('[reports]', e);
        reports = Store.mode === 'demo' ? JSON.parse(JSON.stringify(INITIAL_REPORTS)) : [];
        alert('Не удалось загрузить архив: ' + e.message);
      }

      setupCanvas();

      // Deep-link из админки: index.html?doc=<uuid>
      const wantedDoc = new URLSearchParams(location.search).get('doc');
      const target = wantedDoc ? reports.find(r => String(r.id) === wantedDoc) : null;
      if (target) {
        currentUniverse = target.universe;
        onlyMyDocsFilter = false;
        paintUniverse(target.universe);
      }

      renderIncidentList();
      if (reports.length) selectIncident(target ? target.id : reports[0].id);
      else renderEmptyDossier();
      // Счётчики отчётов в папках: нужны уже после загрузки reports.
      renderUniverseFolders();
      renderAuthPanels();
      updateAccountUI();
      if (window.EGG) EGG.init();
      if (window.PRESENCE) {
        PRESENCE.setReport(currentSelectedId || '');
        PRESENCE.onChange(updatePresenceUI);
      }

      if (Store.needsDiscord2fa()) showDiscord2faGate();

      // profile.html?login=1 → сразу открываем кабинет (вход/регистрация)
      if (new URLSearchParams(location.search).get('login') === '1' && !currentUser.id) {
        setTimeout(() => openProfileModal(), 250);
      }

      Store.onAuthChange(async () => {
        applySession(Store.profile);
        renderAuthPanels();
        try {
          reports = await Store.loadReports();
          renderIncidentList();
          if (reports.length) selectIncident(reports[0].id); else renderEmptyDossier();
        } catch (e) {
          console.error('[auth:reload]', e);
        }
      });
    }

    function saveDatabase() {
      // В live-режиме источник правды — Postgres; локально кэшируем только демо-песочницу.
      if (!Store.isLive) {
        localStorage.setItem('multiverse_win2k_reports_v3', JSON.stringify(reports));
      }
      const inSector = reports.filter(r => r.universe === currentUniverse).length;
      const badge = document.getElementById('docsCountBadge');
      if (badge) badge.innerText = inSector;
    }

    async function resetToDefault() {
      if (Store.isLive) {
        if (!confirm('Перезагрузить архив из базы данных?')) return;
        playWinClick();
        try {
          reports = await Store.loadReports();
          renderIncidentList();
          if (reports.length) selectIncident(reports[0].id); else renderEmptyDossier();
        } catch (e) {
          alert(e.message);
        }
        return;
      }
      if (confirm('Сбросить локальную демо-базу до оригинальных записей?')) {
        playWinClick();
        reports = JSON.parse(JSON.stringify(INITIAL_REPORTS));
        saveDatabase();
        renderIncidentList();
        selectIncident('votv-01');
      }
    }

    function exportDataJSON() {
      playSourceBlip();
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(reports, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `multiverse_reports_${currentUniverse}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    }

    // USER PROFILE & PERSONAL CABINET
    // Аватар: эмодзи/инициалы или URL (Discord/Steam отдают картинку).
    function paintAvatar(id, value, small) {
      const el = document.getElementById(id);
      if (!el) return;
      const v = String(value || '').trim();
      const isPic = /^(data:image\/|https?:\/\/|assets\/)/i.test(v);
      if (isPic) {
        const cls = small ? 'w-4 h-4 object-cover inline-block' : 'w-full h-full object-cover';
        el.innerHTML = `<img src="${v.replace(/"/g, '&quot;')}" alt="avatar" class="${cls}">`;
      } else {
        el.innerText = v || '👤';
      }
    }

    // ---------------------------------------------------- аватар в кабинете
    let pendingAvatarData = '';

    function paintCabinetAvatar(value) {
      const box = document.getElementById('editAvatarPreview');
      if (!box) return;
      const v = String(value || '').trim();
      if (/^(data:image\/|https?:\/\/|assets\/)/i.test(v)) {
        box.innerHTML = `<img src="${v.replace(/"/g, '&quot;')}" alt="avatar" class="w-full h-full object-cover">`;
      } else {
        box.innerHTML = '';
        box.innerText = v || '👤';
      }
    }

    async function handleCabinetAvatarFile(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await iconFileToDataUrl(file, 256);
        pendingAvatarData = dataUrl;
        paintCabinetAvatar(dataUrl);
        if (window.SFX) SFX.blip();
        authMsg('Фото выбрано. Нажмите «Сохранить», чтобы поставить его на профиль.', false);
      } catch (err) {
        authMsg(err.message);
      }
    }

    function setCabinetAvatarEmoji(value) {
      pendingAvatarData = '';
      paintCabinetAvatar(value);
    }

    function clearCabinetAvatar() {
      pendingAvatarData = '';
      const sel = document.getElementById('editAvatarInput');
      if (sel) sel.value = '👤';
      paintCabinetAvatar('👤');
      authMsg('Фото убрано (не забудьте сохранить).', false);
    }

    async function resolveAvatarForSave(avatar) {
      if (!Store.isLive || !/^data:image\//i.test(avatar)) return avatar;
      const blob = await (await fetch(avatar)).blob();
      const file = new File([blob], 'avatar.png', { type: blob.type || 'image/png' });
      return await Store.uploadProfileMedia(file, 'avatar');
    }

    function updateUserHeaderUI() {
      const set = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.innerText = text;
      };

      set('userNameLabel', uiName(currentUser.username));
      paintAvatar('userAvatarIco', currentUser.avatar, true);
      set('userRoleTag', currentUser.role);
      set('footerAuthUser', `${uiName(currentUser.username)} [${currentUser.role}]`);

      const roleTag = document.getElementById('userRoleTag');
      if (roleTag) {
        roleTag.className = currentUser.role === 'ADMIN'
          ? 'text-[9px] bg-red-800 text-white px-1 rounded font-mono'
          : currentUser.role === 'BANNED'
            ? 'text-[9px] bg-black text-red-400 px-1 rounded font-mono'
            : 'text-[9px] bg-emerald-800 text-white px-1 rounded font-mono';
      }

      // Profile modal sync
      set('profileNameDisplay', currentUser.username);
      paintAvatar('profileAvatarBig', currentUser.avatar, false);
      set('profileAuthTypeBadge', `${currentUser.platform.toUpperCase()} AUTH`);
      set('profileBioDisplay', currentUser.bio || "Научный сотрудник комплекса.");

      const myCount = reports.filter(r => isMine(r)).length;
      set('profileDocsCount', myCount);

      renderUserDocsListInModal();
    }

    // Автор === текущий пользователь (по id, а для гостя/демо — по нику).
    function isMine(report) {
      if (!report) return false;
      if (currentUser.id && report.authorId) return report.authorId === currentUser.id;
      return String(report.author || '').toLowerCase() === String(currentUser.username || '').toLowerCase();
    }

    function isAdmin() {
      return currentUser.role === 'ADMIN';
    }

    // --------------------------------------------------------------- AUTH UI
    function authMsg(text, isError = true) {
      const el = document.getElementById('authMessage');
      if (!el) { if (isError) alert(text); return; }
      el.innerText = text;
      el.className = isError
        ? 'text-[11px] font-bold text-red-800 bg-red-100 border border-red-400 px-2 py-1'
        : 'text-[11px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-500 px-2 py-1';
    }

    function setBusy(button, busy, busyLabel = 'СВЯЗЬ С СЕРВЕРОМ...') {
      if (!button) return;
      if (busy) {
        button.dataset.label = button.innerText;
        button.disabled = true;
        button.innerText = busyLabel;
      } else {
        button.disabled = false;
        if (button.dataset.label) button.innerText = button.dataset.label;
      }
    }

    function selectPlatformLogin(plat) {
      playWinClick();
      if (plat === 'steam') {
        if (window.ASO_CONFIG.STEAM_ENABLED && window.ASO_CONFIG.STEAM_LOGIN_URL) {
          location.href = window.ASO_CONFIG.STEAM_LOGIN_URL;
        } else {
          authMsg('Steam-вход требует своего OAuth-моста (Steam не поддерживает OIDC). Инструкция — в README, раздел «Steam OpenID». Пока используйте Discord или e-mail.');
        }
        return;
      }
      if (plat === 'discord') {
        if (!Store.isLive) {
          authMsg('DEMO MODE: Discord OAuth включится после подключения Supabase.');
          return;
        }
        authMsg('Перенаправление на Discord...', false);
        Store.signInWithDiscord().catch(e => authMsg(e.message));
      }
    }

    async function authSignIn() {
      playSourceBlip();
      const email = document.getElementById('loginEmailInput').value.trim();
      const password = document.getElementById('loginPasswordInput').value;
      const btn = document.getElementById('btnSignIn');
      if (!email || !password) { authMsg('Укажите e-mail (или позывной) и пароль.'); return; }
      setBusy(btn, true, 'ПРОВЕРКА...');
      try {
        if (!Store.isLive) {
          const res = await ASO_ACCOUNTS.signIn({ email, password });
          if (res.needs2fa) {
            pending2faUserId = res.userId;
            document.getElementById('loginPasswordInput').value = '';
            authMsg('Пароль верный. Введите код из приложения-аутентификатора.', false);
            showTotpGate(res.userId);
            return;
          }
          applySession(res.profile);
          authMsg('Доступ разрешён. Смена принята.', false);
          closeProfileModal();
          return;
        }
        await Store.signIn({ email, password });
        if (Store.needsDiscord2fa()) {
          authMsg('Пароль верный. Осталось подтвердить вход через Discord.', false);
          closeProfileModal();
          showDiscord2faGate();
          return;
        }
        applySession(Store.profile);
        authMsg('Доступ разрешён. Смена принята.', false);
        closeProfileModal();
      } catch (e) {
        authMsg(e.message);
      } finally {
        setBusy(btn, false);
      }
    }

    async function authSignUp() {
      playSourceBlip();
      const email = document.getElementById('loginEmailInput').value.trim();
      const password = document.getElementById('loginPasswordInput').value;
      const username = document.getElementById('loginUsernameInput').value.trim();
      const bio = document.getElementById('loginBioInput').value.trim();
      const btn = document.getElementById('btnSignUp');

      if (!Store.isLive) {
        if (!email || !password || !username) { authMsg('Для регистрации нужны e-mail, пароль и позывной.'); return; }
      } else {
        if (!email || !password) { authMsg('Для регистрации нужны e-mail и пароль.'); return; }
        if (password.length < 8) { authMsg('Пароль короче 8 символов.'); return; }
        if (!username) { authMsg('Придумайте позывной (username).'); return; }
      }

      setBusy(btn, true, 'СОЗДАНИЕ...');
      try {
        if (!Store.isLive) {
          const profile = await ASO_ACCOUNTS.register({ email, password, username, bio });
          applySession(profile);
          renderAuthPanels();
          const hint = document.getElementById('nickHint');
          if (hint) {
            hint.innerText = 'Аккаунт создан. Позывной закреплён за вами.';
            hint.className = 'text-[10px] font-mono mt-0.5 text-emerald-800 font-bold';
          }
          authMsg('Аккаунт создан. Добро пожаловать на станцию, ' + profile.username + '.', false);
          closeProfileModal();
          return;
        }
        const res = await Store.signUp({ email, password, username, bio });
        if (res.needsEmailConfirm) {
          authMsg('Аккаунт создан. Подтвердите e-mail по ссылке из письма — и входите.', false);
        } else {
          applySession(Store.profile);
          authMsg('Аккаунт создан и подтверждён. Добро пожаловать на станцию.', false);
          closeProfileModal();
        }
      } catch (e) {
        authMsg(e.message);
      } finally {
        setBusy(btn, false);
      }
    }

    async function saveUserProfile() {
      playSourceBlip();
      const username = document.getElementById('editUsernameInput').value.trim();
      const bio = document.getElementById('editBioInput').value.trim();
      const motto = (document.getElementById('editMottoInput')?.value || '').trim();
      const avatar = (pendingAvatarData || document.getElementById('editAvatarInput')?.value || '🎮').trim();
      const password = (document.getElementById('editPasswordInput')?.value || '');

      if (!accountLoggedIn()) { authMsg('Сначала войдите в аккаунт.'); return; }
      if (!username) { authMsg('Позывной не может быть пустым.'); return; }
      if (username.length < 4 || username.length > 32) {
        authMsg('Позывной: от 4 до 32 символов.');
        return;
      }

      if (!Store.isLive) {
        try {
          const oldName = currentUser.username;
          const profile = await ASO_ACCOUNTS.update({ username, bio, motto, avatar, password });
          pendingAvatarData = '';

          // Держим локальную базу согласованной: автор, голоса и комментарии.
          if (oldName !== profile.username) {
            reports.forEach(r => {
              if (String(r.author || '').toLowerCase() === oldName.toLowerCase()) r.author = profile.username;
              if (r.userRatings && Object.prototype.hasOwnProperty.call(r.userRatings, oldName)) {
                r.userRatings[profile.username] = r.userRatings[oldName];
                delete r.userRatings[oldName];
              }
              (r.comments || []).forEach(c => {
                if (String(c.author || '').toLowerCase() === oldName.toLowerCase()) c.author = profile.username;
              });
            });
            saveDatabase();
          }

          applySession(profile);
          renderAuthPanels();
          renderIncidentList();
          renderCurrentDossier();
          authMsg('Профиль сохранён.' + (password ? ' Пароль обновлён.' : ''), false);
        } catch (e) {
          authMsg(e.message);
        }
        return;
      }

      try {
        const avatarUrl = await resolveAvatarForSave(avatar);
        await Store.updateProfile({ username, bio, motto, avatar_url: avatarUrl });
        pendingAvatarData = '';
        applySession(Store.profile);
        reports = await Store.loadReports();
        renderAuthPanels();
        renderIncidentList();
        if (reports.some(r => r.id === currentSelectedId)) renderCurrentDossier();
        authMsg('Профиль обновлён.', false);
      } catch (e) {
        authMsg(e.message);
      }
    }

    async function logoutUser() {
      playWinClick();
      try {
        if (window.ASO_ACCOUNTS) ASO_ACCOUNTS.signOut();
        pending2faUserId = null;
        await Store.signOut();
        applySession(null);
        renderAuthPanels();
        renderIncidentList();
        authMsg('Сессия закрыта.', false);
      } catch (e) {
        authMsg(e.message);
      }
    }

    function loginAsGuest() {
      playWinClick();
      pending2faUserId = null;
      currentUser = {
        id: null,
        username: "Гость",
        platform: "guest",
        avatar: "👤",
        role: "GUEST",
        bio: "Анонимный посетитель станции. Войдите, чтобы писать отчёты, ставить оценки и комментировать.",
        motto: "",
        require2fa: false,
        has2fa: false
      };
      updateUserHeaderUI();
      updateAccountUI();
      closeProfileModal();
      renderIncidentList();
    }

    // Показывает либо формы входа, либо карточку управления аккаунтом.
    function renderAuthPanels() {
      const loggedIn = accountLoggedIn();
      const forms = document.getElementById('authFormsBlock');
      const profile = document.getElementById('profileBlock');

      if (forms) forms.classList.toggle('hidden', loggedIn);
      if (profile) profile.classList.toggle('hidden', !loggedIn);

      const logoutBtn = document.getElementById('btnLogout');
      if (logoutBtn) logoutBtn.classList.toggle('hidden', !loggedIn);

      const demoNote = document.getElementById('demoProfileNote');
      if (demoNote) demoNote.classList.toggle('hidden', Store.isLive);

      const badge = document.getElementById('authModeBadge');
      if (badge) {
        badge.innerText = Store.isLive ? 'SUPABASE // LIVE' : 'DEMO // LOCAL ACCOUNTS';
        badge.className = Store.isLive
          ? 'text-[9px] bg-emerald-800 text-white px-1.5 py-0.5 font-mono'
          : 'text-[9px] bg-amber-600 text-white px-1.5 py-0.5 font-mono';
      }

      const u = document.getElementById('editUsernameInput');
      const b = document.getElementById('editBioInput');
      const m = document.getElementById('editMottoInput');
      const a = document.getElementById('editAvatarInput');
      const pw = document.getElementById('editPasswordInput');
      if (u) u.value = currentUser.username === 'Гость' ? '' : currentUser.username;
      if (b) b.value = currentUser.bio || '';
      if (m) m.value = currentUser.motto || '';
      const avatarVal = String(currentUser.avatar || '🎮');
      const avatarIsPic = /^(data:image\/|https?:\/\/|assets\/)/i.test(avatarVal);
      if (a) a.value = avatarIsPic ? '🎮' : avatarVal;
      if (pw) pw.value = '';
      // если стоит фото — сохраняем его как pending, чтобы «Сохранить» его не стёрло
      pendingAvatarData = avatarIsPic ? avatarVal : '';
      paintCabinetAvatar(avatarVal);

      renderMyComments();
      updateAccountUI();
    }

    async function renderMyComments() {
      const list = document.getElementById('userCommentsListDisplay');
      if (!list) return;

      if (!Store.isLive) {
        const mine = [];
        (Array.isArray(reports) ? reports : []).forEach(r => {
          (r.comments || []).forEach(c => {
            if (String(c.author || '').toLowerCase() === String(currentUser.username || '').toLowerCase()) {
              mine.push({ time: c.time, text: c.text, reportTitle: r.title, reportId: r.id });
            }
          });
        });
        list.innerHTML = mine.length
          ? mine.map(c => `
            <li class="border-b border-slate-200 pb-1">
              <div class="text-[10px] text-slate-500 font-mono">${c.time} → ${c.reportTitle}</div>
              <div class="truncate" data-no-i18n>«${c.text}»</div>
              <button onclick="closeProfileModal(); selectIncident('${c.reportId}')" class="text-[10px] underline text-blue-800">к отчёту</button>
            </li>`).join('')
          : `<li class="text-slate-500 italic">Пока нет комментариев. В DEMO они хранятся в этом браузере.</li>`;
        return;
      }
      try {
        const items = await Store.myComments();
        if (!items.length) {
          list.innerHTML = `<li class="text-slate-500 italic">Вы ещё не комментировали отчёты.</li>`;
          return;
        }
        list.innerHTML = items.map(c => `
          <li class="border-b border-slate-200 pb-1">
            <div class="text-[10px] text-slate-500 font-mono">${c.time} → ${c.reportTitle}</div>
            <div class="truncate" data-no-i18n>«${c.text}»</div>
            <button onclick="closeProfileModal(); selectIncident('${c.reportId}')" class="text-[10px] underline text-blue-800">к отчёту</button>
          </li>
        `).join('');
      } catch (e) {
        list.innerHTML = `<li class="text-red-700">${e.message}</li>`;
      }
    }

    function renderUserDocsListInModal() {
      const listEl = document.getElementById('userDocsListDisplay');
      if (!listEl) return;
      const myDocs = reports.filter(r => isMine(r));
      if (myDocs.length === 0) {
        listEl.innerHTML = `<li class="text-slate-500 italic">У вас пока нет созданных отчётов. Нажмите «Добавить отчёт/книгу».</li>`;
        return;
      }
      listEl.innerHTML = myDocs.map(d => `
        <li class="flex justify-between items-center border-b border-slate-200 pb-1">
          <span class="truncate max-w-[280px]">
            📄 <strong data-no-i18n>${d.title}</strong> (${d.pages ? d.pages.length : 1} стр.)
            ${d.isApproved === false ? '<span class="text-[9px] bg-amber-500 text-white px-1 ml-1">НА МОДЕРАЦИИ</span>' : ''}
          </span>
          <button onclick="closeProfileModal(); selectIncident('${d.id}')" class="win-btn text-[10px]">Открыть</button>
        </li>
      `).join('');
    }

    function openProfileModal() {
      playWinClick();
      renderAuthPanels();
      updateUserHeaderUI();
      document.getElementById('profileModal').classList.remove('hidden');
    }
    function closeProfileModal() {
      playWinClick();
      document.getElementById('profileModal').classList.add('hidden');
    }

    // ------------------------------------------------- ВТОРОЙ ФАКТОР (Discord)
    function showDiscord2faGate() {
      let el = document.getElementById('discord2faGate');
      if (!el) {
        el = document.createElement('div');
        el.id = 'discord2faGate';
        el.className = 'fixed inset-0 bg-black/80 z-[80] flex items-center justify-center p-3';
        document.body.appendChild(el);
      }
      el.style.display = 'flex';
      el.innerHTML = `
        <div class="win-outset bg-[#c0c0c0] max-w-md w-full p-1">
          <div class="title-bar-active px-2 py-1 flex justify-between items-center font-bold text-xs select-none">
            <span>🔐 ВТОРОЙ ФАКТОР // DISCORD</span>
            <span class="font-mono text-[10px]">2FA</span>
          </div>
          <div class="p-3 text-xs space-y-2">
            <p>Позывной <b>${currentUser.username}</b> — пароль принят. Подтвердите вход через привязанный Discord.</p>
            <p class="text-[10px] text-slate-700 font-mono">Подтверждение действует 12 часов, дальше попросим снова.</p>
            <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-400">
              <button id="btn2faDiscord" class="win-btn win-btn-primary font-bold text-white px-2 py-1">Подтвердить через Discord</button>
              <button id="btn2faLogout" class="win-btn px-2 py-1 text-red-800">Выйти из аккаунта</button>
            </div>
            <div id="msg2fa" class="text-[10px] font-bold text-red-800"></div>
          </div>
        </div>`;
      document.getElementById('btn2faDiscord').onclick = async () => {
        const btn = document.getElementById('btn2faDiscord');
        btn.disabled = true;
        btn.innerText = 'ПЕРЕХОД В DISCORD...';
        try {
          await Store.startDiscord2fa();
        } catch (e) {
          document.getElementById('msg2fa').innerText = e.message;
          btn.disabled = false;
          btn.innerText = 'Подтвердить через Discord';
        }
      };
      document.getElementById('btn2faLogout').onclick = () => {
        logoutUser();
        location.reload();
      };
    }

    // Switch Universe Folder
    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[ch]));
    }

    function getUniverse(slug) {
      return universes.find(u => u.slug === slug) || null;
    }

    // ---- Иконка вселенной: эмодзи ИЛИ картинка (URL / data URL) --------------
    const UNIV_KEY = 'aso_universes_v1';
    const MAX_ICON_SIDE = 96;

    const MEDIA_RE = /\.(webm|mp4|ogv|webp|gif|png|jpe?g|svg|avif)(\?|#|$)/i;

    function isImageIcon(value) {
      const v = String(value || '').trim();
      if (!v) return false;
      if (/^data:(image|video)\//i.test(v)) return true;
      if (/^https?:\/\//i.test(v)) return true;
      // локальные файлы вида assets/img/games/ariral-1.webm
      return MEDIA_RE.test(v);
    }

    function isVideoIcon(value) {
      const v = String(value || '').trim();
      if (/^data:video\//i.test(v)) return true;
      return /\.(webm|mp4|ogv)(\?|#|$)/i.test(v);
    }

    // Постеры для локальных видео: если браузер не умеет декодировать кодек,
    // иконка всё равно показывает кадр, а не пустой квадрат.
    const ICON_POSTERS = {
      'assets/img/games/ariral-1.webm': 'assets/img/games/ariral-1-poster.png',
      'assets/img/games/ariral-3.mp4': 'assets/img/games/ariral-3-poster.png'
    };

    function mediaTag(value, cls) {
      const raw = String(value || '').trim();
      const v = escapeHtml(raw);
      if (isVideoIcon(raw)) {
        const poster = ICON_POSTERS[raw] ? ` poster="${escapeHtml(ICON_POSTERS[raw])}"` : '';
        return `<video src="${v}"${poster} class="univ-img ${cls}" autoplay loop muted playsinline preload="auto"
                  onerror="this.classList.add('univ-img-broken');this.removeAttribute('src')"></video>`;
      }
      return `<img src="${v}" alt="" class="univ-img ${cls}" loading="lazy"
                onerror="this.classList.add('univ-img-broken');this.removeAttribute('src')">`;
    }

    function universeIconHtml(value, cls = 'text-base') {
      const v = String(value || '📁').trim() || '📁';
      if (isImageIcon(v)) return mediaTag(v, cls);
      return `<span class="${cls} leading-none">${escapeHtml(v)}</span>`;
    }

    function universeIconText(u) {
      const v = u && u.emoji ? u.emoji : '📁';
      return isImageIcon(v) ? '🖼' : v;
    }

    function saveUniverses() {
      if (Store.isLive) return;
      try { localStorage.setItem(UNIV_KEY, JSON.stringify(universes)); } catch (e) {}
    }

    function loadSavedUniverses() {
      if (Store.isLive) return null;
      try {
        const raw = localStorage.getItem(UNIV_KEY);
        const arr = raw ? JSON.parse(raw) : null;
        return Array.isArray(arr) && arr.length ? arr : null;
      } catch (e) { return null; }
    }

    // Файл картинки -> квадратный data URL (иконка папки).
    function iconFileToDataUrl(file, maxSide = MAX_ICON_SIDE) {
      return new Promise((resolve, reject) => {
        if (!file) return reject(new Error('Файл не выбран.'));
        if (!/^image\//.test(file.type)) return reject(new Error('Нужна картинка: png, jpg, webp или gif.'));
        if (file.size > 2 * 1024 * 1024) return reject(new Error('Картинка больше 2 МБ — сожмите её.'));
        const fr = new FileReader();
        fr.onerror = () => reject(new Error('Не удалось прочитать файл.'));
        fr.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Файл не похож на картинку.'));
          img.onload = () => {
            const side = Math.min(maxSide, Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = side;
            canvas.height = side;
            const ctx = canvas.getContext('2d');
            const scale = Math.min(side / img.width, side / img.height);
            const w = Math.round(img.width * scale);
            const h = Math.round(img.height * scale);
            ctx.drawImage(img, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
            try { resolve(canvas.toDataURL('image/png')); }
            catch (e) { reject(new Error('Браузер не смог обработать картинку.')); }
          };
          img.src = fr.result;
        };
        fr.readAsDataURL(file);
      });
    }

    let proposalIconImage = '';

    async function handleGameIconFile(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        proposalIconImage = await iconFileToDataUrl(file);
        setProposalIconPreview(proposalIconImage);
        if (window.SFX) SFX.blip();
        authMsg('Картинка-иконка загружена: она попадёт в папки архива.', false);
      } catch (err) {
        alert(err.message);
      }
    }

    function setProposalIconPreview(value) {
      const box = document.getElementById('propGameIconPreview');
      if (!box) return;
      if (isImageIcon(value)) box.innerHTML = mediaTag(value, 'text-base');
      else box.textContent = value || '🎮';
    }

    function clearProposalIcon() {
      proposalIconImage = '';
      const file = document.getElementById('propGameIconFile');
      if (file) file.value = '';
      const url = document.getElementById('propGameIconUrl');
      if (url) url.value = '';
      setProposalIconPreview((document.getElementById('propGameEmoji') || {}).value || '🎮');
    }

    // Левая колонка «папок»: встроенные + одобренные пользовательские вселенные.
    function renderUniverseFolders() {
      const list = document.getElementById('universeFolderList');
      if (!list) return;

      list.innerHTML = universes.map(u => {
        const count = reports.filter(r => r.universe === u.slug).length;
        return `
        <li>
          <button onclick="switchUniverse('${u.slug}')" id="btn-univ-${u.slug}" data-univ="${u.slug}"
                  title="${escapeHtml(u.title)}${u.subtitle ? ' // ' + escapeHtml(u.subtitle) : ''}"
                  class="w-full text-left px-2 py-1 rounded hover:bg-slate-200 text-black flex items-center gap-1.5">
            ${universeIconHtml(u.emoji, 'text-base')}
            <div class="truncate flex-1">
              <div class="flex items-center justify-between gap-1">
                <span class="truncate">${escapeHtml(u.title)}</span>
                <span class="font-mono text-[9px] ${count ? 'text-slate-700' : 'text-slate-400'}" data-count-for="${escapeHtml(u.slug)}">${count}</span>
              </div>
              <div class="text-[10px] text-slate-500 truncate">${escapeHtml(u.subtitle || '')}</div>
            </div>
          </button>
        </li>`;
      }).join('') + `
        <li class="pt-1 border-t border-slate-300 mt-1">
          <button onclick="openGameProposalModal()" class="w-full text-left px-2 py-1 rounded hover:bg-slate-200 text-emerald-900 flex items-center gap-1.5">
            <span class="font-bold">＋</span>
            <div>
              <div>Предложить свою игру</div>
              <div class="text-[10px] text-slate-500">появится после одобрения</div>
            </div>
          </button>
        </li>`;

      paintUniverse(currentUniverse);
      kickIconVideos();
    }

    // Некоторые браузеры не запускают autoplay у <video>, вставленного через innerHTML.
    function kickIconVideos() {
      document.querySelectorAll('video.univ-img').forEach(v => {
        try { v.muted = true; const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      });
    }

    // Заполнение селекта «Вселенная» в форме нового отчёта.
    function populateUniverseSelect() {
      const sel = document.getElementById('formUniverse');
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = universes.map(u =>
        `<option value="${u.slug}">${escapeHtml(universeIconText(u) + ' ' + u.title)}</option>`
      ).join('');
      if (prev && universes.some(u => u.slug === prev)) sel.value = prev;
      else if (universes.some(u => u.slug === currentUniverse)) sel.value = currentUniverse;
    }

    // Подсветка адресной строки и папок, без рендера списка (нужно и при deep-link).
    function paintUniverse(univ) {
      const u = getUniverse(univ);
      const pathEl = document.getElementById('currentPathText');
      if (pathEl) pathEl.innerText = u
        ? `${universeIconText(u)} ${u.folder_label || u.title}`
        : String(univ || '').toUpperCase();

      document.querySelectorAll('[data-univ]').forEach(btn => {
        btn.className = btn.dataset.univ === univ
          ? "w-full text-left px-2 py-1 rounded bg-[#0a246a] text-white font-bold flex items-center gap-1.5"
          : "w-full text-left px-2 py-1 rounded hover:bg-slate-200 text-black flex items-center gap-1.5";
      });
    }

    function switchUniverse(univ) {
      playWinClick();
      currentUniverse = univ;
      onlyMyDocsFilter = false;
      paintUniverse(univ);
      renderIncidentList();
      const firstInUniv = reports.find(r => r.universe === currentUniverse);
      if (firstInUniv) {
        selectIncident(firstInUniv.id);
      } else {
        renderEmptyDossier();
      }
    }

    function filterByThreat(threat) {
      playWinClick();
      threatFilter = threat;
      renderIncidentList();
    }

    function filterOnlyMyDocs() {
      playWinClick();
      onlyMyDocsFilter = true;
      renderIncidentList();
      const myFirst = reports.find(r => isMine(r));
      if (myFirst) selectIncident(myFirst.id);
    }

    function clearMyDocsFilter() {
      playWinClick();
      onlyMyDocsFilter = false;
      renderIncidentList();
    }

    // Render Left Explorer Table
    function renderIncidentList() {
      const tbody = document.getElementById('incidentsTableBody');
      const searchQuery = document.getElementById('liveSearchInput').value.toLowerCase().trim();
      const sort = document.getElementById('sortSelect').value;

      let list = reports;
      if (!onlyMyDocsFilter) {
        list = list.filter(r => r.universe === currentUniverse);
      } else {
        list = list.filter(r => isMine(r));
      }

      if (threatFilter !== 'ALL') {
        list = list.filter(r => r.threat === threatFilter);
      }

      if (searchQuery) {
        list = list.filter(r => 
          r.title.toLowerCase().includes(searchQuery) ||
          r.author.toLowerCase().includes(searchQuery) ||
          (r.pages && r.pages.some(p => p.desc.toLowerCase().includes(searchQuery) || p.skeptic.toLowerCase().includes(searchQuery)))
        );
      }

      if (sort === 'newest') {
        list = [...list].reverse();
      } else if (sort === 'rating') {
        list = [...list].sort((a, b) => getAverageRating(b) - getAverageRating(a));
      }

      document.getElementById('docsCountBadge').innerText = list.length;

      // Счётчики в левой колонке всегда соответствуют текущему reports.
      document.querySelectorAll('[data-count-for]').forEach(el => {
        const n = reports.filter(r => r.universe === el.dataset.countFor).length;
        el.textContent = n;
        el.className = `font-mono text-[9px] ${n ? 'text-slate-700' : 'text-slate-400'}`;
      });

      if (list.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="3" class="p-3 text-center text-slate-500 font-mono text-xs">
              [Папка пуста или дела не найдены]
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = list.map(r => {
        const isSelected = r.id === currentSelectedId;
        const rowBg = isSelected ? 'bg-[#0a246a] text-white font-bold' : 'hover:bg-blue-50 text-slate-800';
        
        const { avg } = getReportRatingStats(r);
        const pagesCount = r.pages ? r.pages.length : 1;
        const uni = getUniverse(r.universe);
        const uniIcon = uni ? universeIconHtml(uni.emoji, 'folder-ico') : '<span>📄</span>';
        const uniTitle = uni ? uni.title : (r.universe || '');

        return `
          <tr onclick="selectIncident('${r.id}')" class="cursor-pointer border-b border-slate-200 select-none ${rowBg}">
            <td class="p-1.5 flex items-center gap-1.5 truncate max-w-[140px]">
              <span title="${escapeHtml(uniTitle)}">${uniIcon}</span>
              <span class="truncate" data-no-i18n>${r.title.replace(/^ЗАПИСЬ\s+#\d+\s+\/\/\s+/, '')}</span>
              <span class="text-[10px] shrink-0">${r.rejected ? '✖' : (r.isApproved === false ? '⏳' : (pagesCount > 1 ? '📖' : ''))}${r.sound && r.sound.type ? '<span title="есть звукозапись">🎧</span>' : ''}</span>
            </td>
            <td class="p-1.5 truncate max-w-[80px]"><span data-no-i18n>${r.author}</span></td>
            <td class="p-1.5 font-mono text-[11px] text-amber-600 font-bold">
              ${Number(avg) > 0 ? `★${avg}` : '—'}
            </td>
          </tr>
        `;
      }).join('');
    }

    // Multi-page page flip handlers
    function flipPage(delta) {
      playWinClick();
      const r = reports.find(x => x.id === currentSelectedId);
      if (!r || !r.pages) return;
      const total = r.pages.length;
      let nextIdx = (r.currentPageIndex || 0) + delta;
      if (nextIdx < 0) nextIdx = 0;
      if (nextIdx >= total) nextIdx = total - 1;
      r.currentPageIndex = nextIdx;
      renderCurrentDossier();
    }

    function goToPage(idx) {
      playWinClick();
      const r = reports.find(x => x.id === currentSelectedId);
      if (!r || !r.pages) return;
      r.currentPageIndex = idx;
      renderCurrentDossier();
    }

    // Select Incident
    function selectIncident(id) {
      if (!id) return;
      playSourceBlip();
      currentSelectedId = id;
      const r = reports.find(x => x.id === id);
      if (r) {
        if (typeof r.currentPageIndex === 'undefined') r.currentPageIndex = 0;
        document.getElementById('statusFileSelected').innerText = `Файл: ${r.id.toUpperCase()}.DOC`;
      }
      if (window.PRESENCE) PRESENCE.setReport(id);
      renderIncidentList();
      renderCurrentDossier();
    }

    // Render Full Dossier View
    function renderCurrentDossier() {
      const r = reports.find(x => x.id === currentSelectedId);
      const container = document.getElementById('dossierSheetContainer');
      if (!r) {
        renderEmptyDossier();
        return;
      }

      // Ensure pages array exists
      if (!r.pages || r.pages.length === 0) {
        r.pages = [{
          pageNumber: 1,
          title: "Страница 1 // Основной протокол",
          desc: r.desc || "",
          skeptic: r.skeptic || "",
          img: r.img || ""
        }];
      }

      const totalPages = r.pages.length;
      const pageIdx = r.currentPageIndex || 0;
      const pageData = r.pages[pageIdx] || r.pages[0];

      document.getElementById('pageIndicatorFooter').innerText = `СТРАНИЦА: ${pageIdx + 1}/${totalPages}`;

      // Stamp
      let stampMarkup = '';
      if (r.threat === 'LETHAL' || r.stamp === 'FATALITY') {
        stampMarkup = `<div class="stamp-red font-retro text-base px-2 py-0.5 font-bold tracking-widest uppercase">FATALITY // ГРУЗ 200</div>`;
      } else if (r.stamp === 'HOAX') {
        stampMarkup = `<div class="stamp-amber font-retro text-base px-2 py-0.5 font-bold tracking-widest uppercase">ШУТКА / ОБМАН</div>`;
      } else {
        stampMarkup = `<div class="stamp-green font-retro text-base px-2 py-0.5 font-bold tracking-widest uppercase">ПРОВЕРЕНО // СТАНЦИЯ</div>`;
      }

      // Signature Rendering
      let sigMarkup = '';
      if (r.signatureType === 'image' && r.signatureData) {
        sigMarkup = `<img src="${r.signatureData}" alt="Подпись" class="h-10 max-w-[170px] inline-block filter contrast-125">`;
      } else {
        sigMarkup = `<span class="font-console text-base font-bold italic tracking-wider border-b-2 border-black inline-block px-2" data-no-i18n>${r.signatureData || r.author}</span>`;
      }

      // Multi-page navigation tabs
      let pageTabsMarkup = '';
      if (totalPages > 1) {
        pageTabsMarkup = `
          <div class="flex items-center justify-between bg-[#e2dcce] border border-[#cfc6af] p-1.5 mb-2 select-none">
            <div class="flex items-center gap-1">
              <button onclick="flipPage(-1)" ${pageIdx === 0 ? 'disabled' : ''} class="win-btn text-xs font-bold ${pageIdx === 0 ? 'opacity-40' : ''}">◀ Предыдущая</button>
              <span class="text-xs font-bold font-console px-2">Лист ${pageIdx + 1} из ${totalPages}</span>
              <button onclick="flipPage(1)" ${pageIdx === totalPages - 1 ? 'disabled' : ''} class="win-btn text-xs font-bold ${pageIdx === totalPages - 1 ? 'opacity-40' : ''}">Следующая ▶</button>
            </div>
            <div class="flex gap-1">
              ${r.pages.map((p, idx) => `
                <button onclick="goToPage(${idx})" class="win-btn text-[10px] ${idx === pageIdx ? 'win-btn-primary font-bold' : ''}">
                  Стр.${idx + 1}
                </button>
              `).join('')}
            </div>
          </div>
        `;
      }

      // Rating Statistics
      const { avg, count: voteCount, userScore } = getReportRatingStats(r);

      // Comments list markup: эмодзи станции + реакции
      const commentsList = (r.comments || []).map((c, ci) => `
        <div class="border-b border-slate-300 pb-1.5 mb-1.5 text-xs">
          <div class="flex items-center justify-between text-[10px] text-slate-600 mb-0.5">
            <span class="font-bold text-slate-800 flex items-center gap-1">
              <span>${c.avatar || '👤'}</span> <span data-no-i18n>${escapeHtml(c.author)}</span>
            </span>
            <span class="font-mono" data-no-i18n>${escapeHtml(c.time)}</span>
          </div>
          <div class="text-slate-900 font-console emoji-comment" data-no-i18n>${window.EMOTES ? EMOTES.parse(escapeHtml(c.text)) : escapeHtml(c.text)}</div>
          <div class="reaction-bar">${window.EMOTES ? EMOTES.reactionsMarkup(r.id, ci, c.reactions, currentUser.username) : ''}</div>
        </div>
      `).join('');

      // Звук, приложенный к отчёту
      const soundMarkup = (r.sound && r.sound.type) ? `
        <div class="bg-[#e6ead9] border border-[#cfc6af] p-2 mb-3 flex flex-wrap items-center gap-2 font-console text-xs">
          <svg class="ico text-slate-700"><use href="#ico-sound"/></svg>
          <span class="font-bold text-slate-800">ЗВУКОЗАПИСЬ:</span>
          <span class="text-slate-700 flex-1 truncate"><span data-no-i18n>${escapeHtml(r.sound.caption || '')}</span>${r.sound.caption ? '' : 'без подписи'}</span>
          <button type="button" class="audio-chip" id="soundChip-${r.id}" onclick="playReportSound('${r.id}', this)">▶ слушать</button>
        </div>` : '';

      // Permissions check
      const canDelete = isAdmin() || isMine(r);
      const pendingBadge = r.rejected
        ? `<div class="stamp-red font-retro text-xs px-2 py-0.5 font-bold tracking-widest uppercase mt-1">ОТКЛОНЕНО</div>`
        : (r.isApproved === false
            ? `<div class="stamp-amber font-retro text-xs px-2 py-0.5 font-bold tracking-widest uppercase mt-1">НА МОДЕРАЦИИ</div>`
            : '');

      container.innerHTML = `
        <div class="relative">
          <div class="absolute -top-3 left-4 w-5 h-12 border-2 border-slate-500 rounded-full opacity-70 pointer-events-none transform -rotate-12"></div>

          <!-- Official Document Header -->
          <div class="border-b-2 border-black pb-2 mb-2 flex flex-wrap justify-between items-start gap-2">
            <div>
              <div class="text-[10px] tracking-widest uppercase font-mono text-slate-700">ASTROPHYSICAL RESEARCH OUTPOST // DOSSIER ARCHIVE</div>
              <h2 class="text-sm sm:text-base font-bold text-black uppercase font-console leading-tight mt-0.5" data-no-i18n>${r.title}</h2>
              <div class="text-[11px] text-slate-600 mt-1 font-mono"><span data-no-i18n>${r.date}</span> &bull; Автор: <strong data-no-i18n>${r.author}</strong></div>
            </div>
            <div>${stampMarkup}${pendingBadge}</div>
          </div>

          <!-- Multi-page controls -->
          ${pageTabsMarkup}

          <!-- Status Pill -->
          <div class="bg-[#ece7d5] border border-[#cfc6af] p-2 text-xs flex flex-wrap justify-between items-center gap-2 mb-3 font-console">
            <div><span class="text-slate-600">СТАТУС:</span> <span class="px-1.5 py-0.5 font-bold text-[10px] rounded border bg-blue-100 border-blue-400 text-blue-900">${r.status}</span></div>
            <div class="flex items-center gap-1">
              <span class="text-slate-600">РЕЙТИНГ ДЕЛА:</span>
              <span id="dossierAvgRatingDisplay" class="font-bold text-amber-600 font-mono text-sm">★ ${avg} / 5.0</span>
              <span id="dossierVoteCountDisplay" class="text-[10px] text-slate-500">(${voteCount} голосов)</span>
            </div>
            <div class="flex items-center gap-2 text-[10px] font-mono">
              <span class="presence-pill" id="dossierViewersPill"><span class="dot"></span>СЕЙЧАС СМОТРЯТ: <b id="dossierViewers">1</b></span>
              <span class="text-slate-600">ПРОСМОТРОВ: <b id="dossierViews">0</b></span>
            </div>
          </div>

          ${soundMarkup}

          ${r.rejected ? `
            <div class="bg-red-50 border-l-4 border-red-700 border border-red-200 p-2 text-[11px] font-console mb-3">
              <b class="text-red-800">ПРИЧИНА ОТКЛОНЕНИЯ:</b>
              ${r.moderationNote ? `<span class="text-slate-900" data-no-i18n>${r.moderationNote}</span>` : '<span class="text-slate-900">не указана</span>'}
            </div>` : ''}

          <!-- Active Page Content -->
          <div class="space-y-3 text-xs leading-relaxed font-console">
            
            <div class="text-xs font-bold text-slate-800 border-b border-dashed border-slate-400 pb-1">
              ${pageData.title ? `<span data-no-i18n>${pageData.title}</span>` : `Страница ${pageIdx + 1}`}
            </div>

            <!-- Page Image (if present) -->
            ${pageData.img ? `
              <div class="border-2 border-black p-1 bg-white shadow-sm inline-block w-full">
                <div class="relative overflow-hidden bg-black max-h-72 flex items-center justify-center">
                  <img src="${pageData.img}" alt="Фотодокумент" class="w-full h-auto max-h-72 object-contain">
                </div>
                <div class="text-[10px] text-slate-600 pt-1 text-center font-mono uppercase">
                  ФОТОДОКУМЕНТ К СТРАНИЦЕ #${pageIdx + 1}
                </div>
              </div>
            ` : ''}

            <!-- Narrative Description -->
            <div class="bg-white/85 p-2.5 border border-[#cfc6af]">
              <div class="font-bold text-slate-800 text-[11px] mb-1 uppercase tracking-wider">&gt; ФИКСАЦИЯ ОБСТОЯТЕЛЬСТВ:</div>
              <p class="text-slate-900 whitespace-pre-wrap" data-no-i18n>${pageData.desc}</p>
            </div>

            <!-- Skeptic Opinion Box -->
            <div class="bg-[#eeeade] p-2.5 border-l-4 border-slate-700 border border-[#cfc6af]">
              <div class="font-bold text-slate-900 text-[11px] mb-1 uppercase tracking-wider">&gt; ЗАКЛЮЧЕНИЕ СКЕПТИКА:</div>
              <p class="text-slate-800 italic whitespace-pre-wrap">${pageData.skeptic ? `<span data-no-i18n>${pageData.skeptic}</span>` : 'Рациональное объяснение: естественные причины, сквозняк или износ техники.'}</p>
            </div>

            <!-- Bottom Signature Block -->
            <div class="pt-2 border-t border-dashed border-slate-400 flex flex-wrap justify-between items-end gap-2">
              <div>
                <span class="text-[10px] text-slate-500 uppercase block font-mono">Личная подпись уполномоченного лица:</span>
                <div class="mt-1">${sigMarkup}</div>
              </div>
              <div class="flex gap-1.5 flex-wrap">
                <button onclick="window.print()" class="win-btn">Распечатать</button>
                ${isAdmin() && r.isApproved === false ? `<button onclick="moderateReport('${r.id}', true)" class="win-btn text-emerald-900 font-bold">✅ Опубликовать</button>` : ''}
                ${isAdmin() && r.isApproved === false && !r.rejected ? `<button onclick="moderateReport('${r.id}', false)" class="win-btn text-red-800 font-bold">❌ Отклонить</button>` : ''}
                ${isAdmin() && r.isApproved === true ? `<button onclick="moderateReport('${r.id}', false)" class="win-btn text-amber-900 font-bold">⏸ Снять с публикации</button>` : ''}
                ${canDelete ? `<button onclick="deleteCurrentReport('${r.id}')" class="win-btn text-red-800 font-bold">Удалить дело</button>` : ''}
              </div>
            </div>

            <!-- Interactive 5-Star Rating Widget (Strict One-User-One-Vote with Hover Feedback) -->
            <div class="bg-[#dfdbd0] border border-slate-400 p-2.5 mt-4 text-xs font-console">
              <div class="flex flex-wrap justify-between items-center gap-2 mb-1.5">
                <div>
                  <strong class="text-slate-900 uppercase">Оценка отчёта коллегами:</strong>
                  <span class="text-slate-600 block text-[10px]">Правило станции: 1 голос на сотрудника (${uiName(currentUser.username)}). Нажмите любую звезду для оценки или изменения.</span>
                </div>
                <div class="text-[11px] font-mono bg-white px-2 py-0.5 border border-slate-400 font-bold text-slate-800">
                  СРЕДНИЙ БАЛЛ: <span id="ratingAvgVal" class="text-amber-700 font-bold text-sm">★ ${avg}</span>
                </div>
              </div>

              <!-- Stars row & Tooltip -->
              <div class="flex flex-wrap items-center justify-between gap-2 bg-[#ffffff] p-2 border border-slate-400 win-inset">
                <div class="flex items-center gap-1" onmouseleave="onStarsMouseLeave('${r.id}')">
                  ${[1, 2, 3, 4, 5].map(starNum => `
                    <button 
                      type="button"
                      id="star-btn-${starNum}"
                      onmouseenter="onStarMouseEnter(${starNum})" 
                      onclick="submitUserRating('${r.id}', ${starNum})"
                      class="rating-star-btn font-mono"
                      title="Оценить на ${starNum} из 5">
                      ★
                    </button>
                  `).join('')}
                </div>
                <div id="starStatusTooltip" class="text-[11px] text-slate-700 italic flex-1 text-right truncate">
                  ${userScore ? `Ваша оценка: ${userScore}/5 ★ (кликните другую звезду, чтобы изменить)` : 'Наведите на звёзды для выбора оценки'}
                </div>
              </div>
            </div>

            <!-- Comments Section -->
            <div class="mt-4 border-t-2 border-black pt-3">
              <div class="font-bold text-xs uppercase mb-2 flex items-center justify-between">
                <span>💬 Обсуждение и комментарии коллег (${(r.comments || []).length}):</span>
                <span class="text-[10px] text-slate-500 font-normal">SKEPTIC-BOARD</span>
              </div>

              <!-- Comments feed -->
              <div class="win-inset p-2 bg-white max-h-48 overflow-y-auto mb-2">
                ${commentsList || '<div class="text-slate-500 italic text-center py-2">Комментариев пока нет. Будьте первым, кто выскажет своё мнение!</div>'}
              </div>

              <!-- New comment input form -->
              <div class="space-y-1">
                <div class="flex gap-1.5">
                  <input type="text" id="newCommentInput" placeholder="Оставить комментарий от лица ${uiName(currentUser.username)}..." class="flex-1 win-inset p-1.5 text-xs">
                  <button type="button" onclick="openCommentEmoji('${r.id}', this)" class="win-btn px-1.5" title="Эмодзи станции">
                    <svg class="ico"><use href="#ico-emoji"/></svg>
                  </button>
                  <button onclick="postComment('${r.id}')" class="win-btn font-bold win-btn-primary">Отправить</button>
                </div>
                <div class="text-[9px] text-slate-500 font-mono">
                  Эмодзи: кнопка справа или коды в тексте — :boar: :kerfus: :void: :carrot:
                </div>
                <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-600">
                  <span class="uppercase">Метка времени:</span>
                  <input type="text" id="newCommentStamp" maxlength="60"
                         placeholder="День 3 // 04:12 — или выберите реальную дату"
                         class="flex-1 min-w-[140px] win-inset p-1 text-[11px] bg-white">
                  <input type="date" id="newCommentDate" onchange="applyCommentDate(this.value)"
                         title="Вставить реальную дату" class="win-inset p-0.5 text-[10px] bg-white">
                  <button type="button" onclick="setCommentNow()" class="win-btn px-1.5 py-0.5 text-[10px]">Сейчас</button>
                </div>
              </div>
            </div>

          </div>
        </div>
      `;

      updateStarUI(r.id, userScore || 0);
      updatePresenceUI();
    }

    // Кто сейчас на сайте / кто читает этот отчёт. Без сервера считаем
    // открытые окна архива (BroadcastChannel + heartbeat).
    function updatePresenceUI() {
      if (!window.PRESENCE) return;
      // держим presence в курсе, какой отчёт открыт (даже если рендер вызван напрямую)
      if (currentSelectedId && PRESENCE.reportId !== currentSelectedId) {
        PRESENCE.setReport(currentSelectedId);
      }
      const online = PRESENCE.online();
      const onlineEl = document.getElementById('onlineCount');
      if (onlineEl) onlineEl.innerText = String(online);

      const viewersEl = document.getElementById('dossierViewers');
      const viewsEl = document.getElementById('dossierViews');
      const pill = document.getElementById('dossierViewersPill');
      if (viewersEl) {
        const v = PRESENCE.viewers(currentSelectedId);
        viewersEl.innerText = String(v);
        if (pill) pill.classList.toggle('hot', v > 1);
      }
      if (viewsEl) viewsEl.innerText = String(PRESENCE.viewsFor(currentSelectedId));
    }

    // Interactive Star Hover and Color Management
    function updateStarUI(reportId, activeValue, isHover = false) {
      const r = reports.find(x => x.id === reportId);
      const userScore = getReportRatingStats(r).userScore;

      for (let i = 1; i <= 5; i++) {
        const starBtn = document.getElementById(`star-btn-${i}`);
        if (!starBtn) continue;

        if (i <= activeValue) {
          // Source Engine Amber HUD glow
          starBtn.style.color = '#ff9900';
          starBtn.style.textShadow = '0 0 4px #ffb000';
        } else {
          starBtn.style.color = '#a39a83';
          starBtn.style.textShadow = 'none';
        }
      }

      const tooltip = document.getElementById('starStatusTooltip');
      if (tooltip) {
        if (isHover && activeValue > 0) {
          tooltip.innerText = STAR_LABELS[activeValue];
          tooltip.className = 'text-[11px] text-amber-800 font-bold flex-1 text-right truncate';
        } else if (userScore) {
          tooltip.innerText = `Ваша оценка: ${userScore}/5 ★ (кликните другую звезду, чтобы изменить)`;
          tooltip.className = 'text-[11px] text-emerald-800 font-bold flex-1 text-right truncate';
        } else {
          tooltip.innerText = 'Наведите на звёзды для выбора оценки';
          tooltip.className = 'text-[11px] text-slate-600 italic flex-1 text-right truncate';
        }
      }
    }

    function onStarMouseEnter(starNum) {
      hoveredStarValue = starNum;
      updateStarUI(currentSelectedId, starNum, true);
    }

    function onStarsMouseLeave(reportId) {
      hoveredStarValue = 0;
      const r = reports.find(x => x.id === reportId);
      const userScore = getReportRatingStats(r).userScore;
      updateStarUI(reportId, userScore || 0, false);
    }

    // Strict 1-User 1-Vote Rating Submission (в live-режиме — upsert в public.ratings)
    async function submitUserRating(reportId, starNum) {
      playSourceBlip();
      const r = reports.find(x => x.id === reportId);
      if (!r) return;

      if (!accountLoggedIn()) {
        alert('Войдите в аккаунт, чтобы оценивать отчёты. Голос — один на аккаунт.');
        openProfileModal();
        return;
      }

      if (!r.userRatings) {
        r.userRatings = {};
      }

      const userKey = currentUser.username.trim();
      const prevRating = r.userRatings[userKey];

      if (Store.isLive) {
        if (!Store.session) {
          alert('Войдите в аккаунт, чтобы оценивать отчёты. Голос — один на аккаунт.');
          openProfileModal();
          return;
        }
        try {
          const fresh = await Store.rate(reportId, starNum);
          r.userRatings = fresh.userRatings;
          r.ratingCount = fresh.ratingCount;
        } catch (e) {
          alert(e.message);
          return;
        }
      } else {
        // DEMO: один голос на ник, как в исходном прототипе
        r.userRatings[userKey] = starNum;
        saveDatabase();
      }

      // Recalculate stats
      const { avg, count } = getReportRatingStats(r);

      // Instantly update badge and table without reload flicker
      const avgBadge = document.getElementById('ratingAvgVal');
      if (avgBadge) avgBadge.innerText = `★ ${avg}`;

      const topAvg = document.getElementById('dossierAvgRatingDisplay');
      if (topAvg) topAvg.innerText = `★ ${avg} / 5.0`;

      const topCount = document.getElementById('dossierVoteCountDisplay');
      if (topCount) topCount.innerText = `(${count} голосов)`;

      updateStarUI(reportId, starNum, false);
      renderIncidentList();
      updateAccountUI();

      const tooltip = document.getElementById('starStatusTooltip');
      if (tooltip) {
        if (prevRating && prevRating !== starNum) {
          tooltip.innerText = `Оценка изменена: ${starNum}/5 ★ (было: ${prevRating})`;
        } else {
          tooltip.innerText = `Ваша оценка принята: ${starNum}/5 ★`;
        }
        tooltip.className = 'text-[11px] text-emerald-800 font-bold flex-1 text-right truncate';
      }
    }

    // Interactive Signature Canvas Setup
    let canvas, ctx;
    let isDrawing = false;

    function setupCanvas() {
      canvas = document.getElementById('signCanvas');
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';

      function startDraw(e) {
        isDrawing = true;
        ctx.beginPath();
        const pos = getCanvasPos(e);
        ctx.moveTo(pos.x, pos.y);
      }

      function draw(e) {
        if (!isDrawing) return;
        const pos = getCanvasPos(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
      }

      function stopDraw() {
        isDrawing = false;
      }

      function getCanvasPos(e) {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
          x: (clientX - rect.left) * (canvas.width / rect.width),
          y: (clientY - rect.top) * (canvas.height / rect.height)
        };
      }

      canvas.addEventListener('mousedown', startDraw);
      canvas.addEventListener('mousemove', draw);
      canvas.addEventListener('mouseup', stopDraw);
      canvas.addEventListener('mouseleave', stopDraw);

      canvas.addEventListener('touchstart', (e) => { e.preventDefault(); startDraw(e); }, { passive: false });
      canvas.addEventListener('touchmove', (e) => { e.preventDefault(); draw(e); }, { passive: false });
      canvas.addEventListener('touchend', stopDraw);
    }

    function clearSignCanvas() {
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function isCanvasEmpty() {
      if (!canvas || !ctx) return true;
      const pixels = new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
      return !pixels.some(p => p !== 0);
    }

    // Modal Add / Edit Page Controls
    function openNewModal() {
      playWinClick();
      document.getElementById('formAuthor').value = currentUser.username;
      const sPreset = document.getElementById('formSoundPreset'); if (sPreset) sPreset.value = '';
      const sUrl = document.getElementById('formSoundUrl'); if (sUrl) sUrl.value = '';
      const sCap = document.getElementById('formSoundCaption'); if (sCap) sCap.value = '';
      const sFile = document.getElementById('formSoundFile'); if (sFile) sFile.value = '';
      const sStatus = document.getElementById('formSoundStatus'); if (sStatus) sStatus.textContent = '';
      builderPages = [{
        title: "Страница 1 // Основной рапорт",
        desc: "",
        skeptic: "",
        img: ""
      }];
      renderBuilderPages();
      clearSignCanvas();
      document.getElementById('newReportModal').classList.remove('hidden');
    }

    function closeNewModal() {
      playWinClick();
      document.getElementById('newReportModal').classList.add('hidden');
    }

    function addPageToBuilder() {
      playWinClick();
      const pageNum = builderPages.length + 1;
      builderPages.push({
        title: `Страница ${pageNum} // Дополнительный осмотр`,
        desc: "",
        skeptic: "",
        img: ""
      });
      renderBuilderPages();
    }

    function removePageFromBuilder(idx) {
      playWinClick();
      if (builderPages.length <= 1) return;
      builderPages.splice(idx, 1);
      renderBuilderPages();
    }

    function renderBuilderPages() {
      const container = document.getElementById('pagesBuilderContainer');
      if (!container) return;
      container.innerHTML = builderPages.map((p, idx) => `
        <div class="border border-slate-400 bg-white p-2 text-xs space-y-1.5 win-inset">
          <div class="flex justify-between items-center font-bold text-slate-800 border-b border-slate-200 pb-1">
            <span>Лист #${idx + 1}</span>
            ${builderPages.length > 1 ? `<button type="button" onclick="removePageFromBuilder(${idx})" class="text-red-700 text-[10px] win-btn">Удалить страницу</button>` : ''}
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-0.5">Подзаголовок листа:</label>
            <input type="text" value="${p.title}" oninput="builderPages[${idx}].title = this.value" placeholder="напр. Страница ${idx + 1} // Осмотр шахты" class="w-full border border-slate-300 p-1 text-xs">
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-0.5">Скриншот / Фотодокумент (URL или выбор файла):</label>
            <div class="flex gap-1 items-center">
              <input type="text" value="${p.img || ''}" id="page-img-input-${idx}" oninput="builderPages[${idx}].img = this.value" placeholder="Вставьте прямую ссылку на фото" class="flex-1 border border-slate-300 p-1 text-xs">
              <label class="win-btn cursor-pointer whitespace-nowrap text-[10px] py-1">
                Обзор...
                <input type="file" accept="image/*" class="hidden" onchange="handleBuilderImageUpload(event, ${idx})">
              </label>
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-0.5">Фиксация обстоятельств (что произошло):</label>
            <textarea rows="2" oninput="builderPages[${idx}].desc = this.value" placeholder="Опишите увиденное..." class="w-full border border-slate-300 p-1 text-xs">${p.desc}</textarea>
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-0.5">Заключение скептика (рационализация):</label>
            <textarea rows="2" oninput="builderPages[${idx}].skeptic = this.value" placeholder="Рациональное научное объяснение без мистики..." class="w-full border border-slate-300 p-1 text-xs">${p.skeptic}</textarea>
          </div>
        </div>
      `).join('');
    }

    function handleBuilderImageUpload(e, idx) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function(evt) {
        builderPages[idx].img = evt.target.result;
        const input = document.getElementById(`page-img-input-${idx}`);
        if (input) input.value = evt.target.result;
      };
      reader.readAsDataURL(file);
    }

    // ---- Метки времени: «День N // чч:мм» или реальная дата -------------------
    function pad2(n) { return String(n).padStart(2, '0'); }

    function stampFromDate(value, withTime = true) {
      if (!value) return '';
      const [y, m, d] = String(value).split('-').map(Number);
      if (!y || !m || !d) return '';
      const now = new Date();
      const time = withTime ? ` // ${pad2(now.getHours())}:${pad2(now.getMinutes())}` : '';
      return `${pad2(d)}.${pad2(m)}.${y}${time}`;
    }

    function stampNow() {
      const now = new Date();
      return `${pad2(now.getDate())}.${pad2(now.getMonth() + 1)}.${now.getFullYear()} // ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    }

    function applyCommentDate(value) {
      const el = document.getElementById('newCommentStamp');
      if (el) el.value = stampFromDate(value);
    }

    function setCommentNow() {
      const el = document.getElementById('newCommentStamp');
      if (el) el.value = stampNow();
    }

    function applyReportDate(value) {
      const el = document.getElementById('formDate');
      if (el) el.value = stampFromDate(value);
    }

    async function postComment(reportId) {
      const input = document.getElementById('newCommentInput');
      if (!input) return;
      const text = input.value.trim();
      if (!text) return;
      if (!accountLoggedIn()) {
        alert('Комментарии доступны после входа в аккаунт.');
        openProfileModal();
        return;
      }
      playSourceBlip();

      const stampEl = document.getElementById('newCommentStamp');
      const stamp = stampEl ? stampEl.value.trim().slice(0, 60) : '';

      const r = reports.find(x => x.id === reportId);
      if (!r) return;
      if (!r.comments) r.comments = [];

      if (Store.isLive) {
        if (!Store.session) {
          alert('Комментарии доступны после входа в аккаунт.');
          openProfileModal();
          return;
        }
        try {
          const fresh = await Store.comment(reportId, text, stamp);
          r.comments = fresh.comments;
          input.value = '';
          renderCurrentDossier();
        } catch (e) {
          alert(e.message);
        }
        return;
      }

      const now = new Date();
      const timeStr = stamp || `Сегодня // ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      r.comments.push({
        author: currentUser.username,
        avatar: currentUser.avatar,
        time: timeStr,
        customStamp: Boolean(stamp),
        text: text,
        reactions: {}
      });

      if (stampEl) stampEl.value = '';
      saveDatabase();
      renderCurrentDossier();
      updateAccountUI();
    }

    function renderEmptyDossier() {
      const container = document.getElementById('dossierSheetContainer');
      if (!container) return;
      container.innerHTML = `
        <div class="h-full flex flex-col items-center justify-center p-8 text-center text-slate-500 font-console">
          <div class="text-4xl mb-2">📁</div>
          <div class="text-sm font-bold text-slate-700 uppercase">Сектор пуст или файл не выбран</div>
          <div class="text-xs text-slate-500 mt-1">Выберите дело из списка слева или добавьте новый отчёт через меню.</div>
        </div>
      `;
    }

    // Handle Form Submit (Multi-page Book / Report)
    async function handleFormSubmit(e) {
      e.preventDefault();
      playSourceBlip();

      if (!accountLoggedIn()) {
        alert('Создавать отчёты могут только сотрудники с аккаунтом. Регистрация занимает полминуты.');
        openProfileModal();
        return;
      }

      if (Store.isLive && !Store.session) {
        alert('Создавать отчёты могут только авторизованные сотрудники. Войдите или зарегистрируйтесь.');
        openProfileModal();
        return;
      }

      const univ = document.getElementById('formUniverse').value;
      const date = document.getElementById('formDate').value;
      const author = currentUser.username;
      const status = document.getElementById('formStatus').value;
      const statusColor = document.getElementById('formStatusColor').value;
      const title = document.getElementById('formTitle').value.trim();

      let signatureType = 'text';
      let signatureData = author;

      if (!isCanvasEmpty()) {
        signatureType = 'image';
        signatureData = canvas.toDataURL('image/png');
      }

      // Finalize pages
      const constructedPages = builderPages.map((p, idx) => ({
        pageNumber: idx + 1,
        title: p.title || `Страница ${idx + 1}`,
        desc: p.desc || "Описание не указано.",
        skeptic: p.skeptic || "Объяснение естественными причинами.",
        img: p.img || ""
      }));

      const threat = (status.toLowerCase().includes('смерт') || status.toLowerCase().includes('груз 200')) ? 'LETHAL' : 'SAFE';
      const stamp = statusColor === 'red' ? 'FATALITY' : 'VERIFIED';

      let sound = null;
      try {
        sound = await getFormSound();
      } catch (err) {
        alert(err.message);
        return;
      }

      if (Store.isLive) {
        const btn = document.getElementById('btnSubmitReport');
        setBusy(btn, true, 'ОТПРАВКА НА СЕРВЕР...');
        try {
          const newId = await Store.createReport({
            universe: univ,
            title: title.toUpperCase(),
            date,
            threat,
            status,
            statusColor,
            stamp,
            signatureType,
            signatureData,
            pages: constructedPages,
            sound
          });

          closeNewModal();
          clearSignCanvas();
          builderPages = [];
          reports = await Store.loadReports();

          if (currentUniverse !== univ) switchUniverse(univ);
          else { renderIncidentList(); selectIncident(newId); }

          alert('Отчёт сохранён и отправлен на модерацию. После одобрения он появится в общем архиве.');
        } catch (err) {
          alert(err.message);
        } finally {
          setBusy(btn, false);
        }
        return;
      }

      // DEMO MODE: локальная песочница
      const newRecord = {
        id: `${univ}-${Date.now().toString().slice(-5)}`,
        universe: univ,
        title: title.toUpperCase(),
        date: date,
        author: author,
        status: status,
        statusColor: statusColor,
        threat: threat,
        stamp: stamp,
        signatureType: signatureType,
        signatureData: signatureData,
        userRatings: {},
        ratingCount: 0,
        sound: sound,
        comments: [],
        isApproved: true,
        currentPageIndex: 0,
        pages: constructedPages
      };

      reports.unshift(newRecord);
      saveDatabase();
      closeNewModal();
      clearSignCanvas();

      if (currentUniverse !== univ) {
        switchUniverse(univ);
      } else {
        renderIncidentList();
        selectIncident(newRecord.id);
      }
    }

    async function deleteCurrentReport(id) {
      const r = reports.find(x => x.id === id);
      if (!r) return;

      const canDelete = isAdmin() || isMine(r);
      if (!canDelete) {
        alert('ОШИБКА ДОСТУПА: Вы можете удалять только собственные отчёты.');
        return;
      }

      if (!confirm(`Вы действительно хотите удалить дело "${r.title}"?`)) return;
      playWinClick();

      if (Store.isLive) {
        try {
          await Store.deleteReport(id);
        } catch (e) {
          alert(e.message);
          return;
        }
      }

      reports = reports.filter(x => x.id !== id);
      saveDatabase();
      renderIncidentList();
      const remaining = reports.filter(x => x.universe === currentUniverse);
      if (remaining.length) {
        selectIncident(remaining[0].id);
      } else {
        renderEmptyDossier();
      }
    }

    // Модерация доступна только роли admin (RLS + триггер на сервере это дублируют).
    async function moderateReport(id, approve) {
      playWinClick();
      if (!isAdmin()) { alert('Модерация доступна только администратору.'); return; }
      const r = reports.find(x => x.id === id);
      if (!r) return;

      let note = '';
      if (!approve) {
        const answer = prompt(
          'Причина отклонения (её увидит автор):',
          r.moderationNote || 'Не соответствует регламенту архива.'
        );
        if (answer === null) return;
        note = answer.trim().slice(0, 500);
      }

      if (!Store.isLive) {
        r.isApproved = approve;
        r.rejected = !approve;
        r.moderationNote = note;
        renderIncidentList();
        renderCurrentDossier();
        return;
      }

      try {
        if (approve) await Store.approveReport(id);
        else await Store.rejectReport(id, note);

        r.isApproved = approve;
        r.rejected = !approve;
        r.moderationNote = approve ? '' : note;
        renderIncidentList();
        renderCurrentDossier();
        alert(approve ? 'Отчёт опубликован.' : 'Отчёт отклонён — автор увидит причину.');
      } catch (e) {
        alert(e.message);
      }
    }

    // PROPOSE GAME MODAL
    function openGameProposalModal() {
      playWinClick();
      document.getElementById('gameProposalModal').classList.remove('hidden');
    }
    function closeGameProposalModal() {
      playWinClick();
      document.getElementById('gameProposalModal').classList.add('hidden');
    }
    async function handleGameProposalSubmit(e) {
      e.preventDefault();
      playSourceBlip();
      const title = document.getElementById('propGameTitle').value.trim();
      const sector = document.getElementById('propSectorTitle').value.trim();
      const reason = document.getElementById('propGameReason').value.trim();
      const emojiEl = document.getElementById('propGameEmoji');
      const stickerEl = document.getElementById('propGameSticker');
      const iconUrl = ((document.getElementById('propGameIconUrl') || {}).value || '').trim()
        || ((stickerEl && stickerEl.value) ? stickerEl.value : '');
      const emoji = proposalIconImage || (isImageIcon(iconUrl) ? iconUrl : '') || (emojiEl && emojiEl.value) || '🎮';

      if (Store.isLive && !Store.session) {
        alert('Предложить игру может только авторизованный сотрудник.');
        closeGameProposalModal();
        openProfileModal();
        return;
      }

      try {
        if (Store.isLive) {
          await Store.createProposal({ game: title, sector, reason, emoji });
          alert(`Заявка «${universeIconText({ emoji })} ${title}» отправлена администратору. После одобрения игра появится в папках архива и в форме нового отчёта.`);
          closeGameProposalModal();
          e.target.reset();
          return;
        }

        // DEMO: показываем весь путь сразу — папка появляется локально.
        const slug = (Store.slugify(title) || 'game-' + Date.now().toString(36)).slice(0, 40);
        if (!universes.some(u => u.slug === slug)) {
          universes.push({
            slug,
            title,
            subtitle: sector || 'Пользовательская вселенная',
            folder_label: slug.toUpperCase().replace(/-/g, '_'),
            emoji,
            is_approved: true
          });
        }
        renderUniverseFolders();
        populateUniverseSelect();
        saveUniverses();
        closeGameProposalModal();
        e.target.reset();
        clearProposalIcon();
        alert(`DEMO: вселенная «${title}» добавлена локально. В live-режиме её сначала одобряет админ в admin.html.`);
        switchUniverse(slug);
      } catch (err) {
        alert(err.message);
      }
    }

    // ---------------------------------------------------------------- ARTICLES
    let articlesCache = [];

    async function openArticlesModal() {
      playWinClick();
      const modal = document.getElementById('articlesModal');
      const list = document.getElementById('articlesList');
      if (!modal || !list) return;
      modal.classList.remove('hidden');
      list.innerHTML = `<li class="text-slate-500 italic">Загрузка архива статей...</li>`;
      try {
        articlesCache = await Store.loadArticles();
        if (!articlesCache.length) {
          list.innerHTML = `<li class="text-slate-500 italic">Статей пока нет. Админ может опубликовать первую.</li>`;
          return;
        }
        list.innerHTML = articlesCache.map(a => `
          <li class="border-b border-slate-300 pb-2">
            <a href="article.html?slug=${encodeURIComponent(a.slug)}" class="block hover:bg-blue-50 -mx-1 px-1 py-0.5">
              <div class="text-[10px] font-mono text-slate-500">${a.published_at ? String(a.published_at).slice(0, 10) : '—'} // ${a.author}</div>
              <div class="font-bold text-slate-900 text-xs uppercase">${a.title}</div>
              <div class="text-[11px] text-slate-700">${a.excerpt || ''}</div>
            </a>
          </li>
        `).join('');
      } catch (e) {
        list.innerHTML = `<li class="text-red-700">${e.message}</li>`;
      }
    }

    function closeArticlesModal() {
      playWinClick();
      document.getElementById('articlesModal').classList.add('hidden');
    }

    function openArticleEditor() {
      playWinClick();
      if (!isAdmin()) { alert('Публиковать статьи может только admin.'); return; }
      document.getElementById('articleEditor').classList.remove('hidden');
    }

    function closeArticleEditor() {
      playWinClick();
      document.getElementById('articleEditor').classList.add('hidden');
    }

    async function saveArticle() {
      playSourceBlip();
      const title = document.getElementById('articleTitleInput').value.trim();
      const excerpt = document.getElementById('articleExcerptInput').value.trim();
      const body = document.getElementById('articleBodyInput').value.trim();
      if (!title || !body) { alert('Нужны заголовок и текст статьи.'); return; }
      try {
        const slug = await Store.createArticle({ title, excerpt, body });
        closeArticleEditor();
        document.getElementById('articleTitleInput').value = '';
        document.getElementById('articleExcerptInput').value = '';
        document.getElementById('articleBodyInput').value = '';
        alert('Статья опубликована.');
        location.href = `article.html?slug=${encodeURIComponent(slug)}`;
      } catch (e) {
        alert(e.message);
      }
    }

    window.addEventListener('DOMContentLoaded', () => bootApp());


    // =====================================================================
    // 2.0: аккаунты, репутация, 2FA, звуки к отчётам, эмодзи-реакции
    // =====================================================================
    let pending2faUserId = null;
    let totpSetupSecret = '';

    function accountLoggedIn() {
      return Store.isLive ? Boolean(Store.session && Store.profile) : Boolean(currentUser.id);
    }

    function rankLabel(rank) {
      const l = (window.I18N && I18N.lang) || 'ru';
      return rank[l] || rank.ru || rank.en || '';
    }

    function updateAccountUI() {
      const emptyRank = { ru: 'НОВИЧОК', en: 'ROOKIE', es: 'NOVATO', cls: 'rank-rookie' };
      const rep = (window.ASO_ACCOUNTS && currentUser.id)
        ? ASO_ACCOUNTS.reputation(currentUser.username, reports)
        : { points: 0, reports: 0, votes: 0, avgReceived: '0.0', comments: 0, rank: emptyRank, next: window.ASO_ACCOUNTS ? ASO_ACCOUNTS.RANKS[1] : null };

      const set = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = String(val); };
      set('profileRepPoints', rep.points);
      set('profileAvgReceived', rep.avgReceived);
      set('profileVotesReceived', rep.votes);
      set('profileDocsCount', reports.filter(r => isMine(r)).length);

      const rankEl = document.getElementById('profileRankBadge');
      if (rankEl) {
        rankEl.className = 'rank-badge ' + (rep.rank.cls || 'rank-rookie');
        rankEl.innerText = rankLabel(rep.rank);
      }

      const roleTag = document.getElementById('userRoleTag');
      if (roleTag) {
        const adminRole = String(currentUser.role || '').toUpperCase() === 'ADMIN';
        roleTag.className = 'rank-badge ' + (adminRole ? 'rank-admin' : (rep.rank.cls || 'rank-rookie'));
        roleTag.innerText = adminRole ? 'ADMIN' : (currentUser.id ? rankLabel(rep.rank) : 'GUEST');
      }

      const bar = document.getElementById('profileRepBar');
      if (bar) {
        const cap = rep.next ? rep.next.min : Math.max(rep.points, 200);
        bar.style.width = Math.min(100, Math.round((rep.points / cap) * 100)) + '%';
      }

      const hint = document.getElementById('profileRankHint');
      if (hint) {
        hint.innerText = rep.next
          ? `До звания «${rep.next.ru}» осталось ${Math.max(0, rep.next.min - rep.points)} очк. репутации.`
          : 'Максимальное звание станции. Архив вам доверяет.';
      }
      render2faState();
      updateAccountBgUI();
    }

    // ------------------------------------------------------- аккаунт: фоны
    function updateAccountBgUI() {
      const box = document.getElementById('accountBgPreview');
      const label = document.getElementById('accountBgLabel');
      const rar = document.getElementById('accountBgRarity');
      const bg = (window.Cosmetics && currentUser.id) ? Cosmetics.equippedBackground() : null;

      if (box) {
        box.style.cssText = 'height:4rem;border:1px solid #4a4f42;' +
          (bg ? Cosmetics.bgStyle(bg) : 'background:linear-gradient(135deg,#05060a,#1a2233)');
      }
      if (label) {
        label.innerText = !currentUser.id
          ? 'Войдите, чтобы получить фоны.'
          : (bg ? `Надет: ${bg.title}` : 'Фон не выбран — откройте библиотеку.');
      }
      if (rar) {
        if (bg) {
          const meta = Cosmetics.RARITY[bg.rarity] || Cosmetics.RARITY.common;
          rar.className = 'rank-badge ' + meta.cls;
          rar.innerText = meta.label;
        } else {
          rar.className = 'rank-badge rank-rookie';
          rar.innerText = '—';
        }
      }
      updateSecretTabVisibility();
    }

    // Вкладка «Секрет» появляется после кода доступа из пасхалки.
    function updateSecretTabVisibility() {
      const btn = document.getElementById('secretTabBtn');
      if (!btn) return;
      let ok = false;
      try {
        ok = sessionStorage.getItem('aso_egg_auth') === '1' ||
             localStorage.getItem('aso_secret_unlocked') === '1';
      } catch (e) {}
      btn.classList.toggle('hidden', !ok);
    }
    function render2faState() {
      const badge = document.getElementById('tfaStateBadge');
      const startBtn = document.getElementById('btnTfaStart');
      const enabledBox = document.getElementById('tfaEnabledBox');
      const setupBox = document.getElementById('tfaSetupBox');
      const live = Store.isLive;
      const acc = (window.ASO_ACCOUNTS && !live) ? ASO_ACCOUNTS.session() : null;
      const on = Boolean((acc && acc.has2fa) || currentUser.has2fa);

      if (badge) {
        badge.innerText = live ? 'DISCORD' : (on ? 'ВКЛ' : 'ВЫКЛ');
        badge.className = on
          ? 'text-[9px] bg-emerald-800 text-white px-1.5 py-0.5 font-mono'
          : 'text-[9px] bg-slate-400 text-white px-1.5 py-0.5 font-mono';
      }
      if (startBtn) startBtn.classList.toggle('hidden', live || on || !accountLoggedIn());
      if (enabledBox) enabledBox.classList.toggle('hidden', !on || live);
      if (setupBox && !totpSetupSecret) setupBox.classList.add('hidden');
    }

    async function startTotpSetup() {
      playSourceBlip();
      if (Store.isLive) {
        authMsg('В live-режиме второй фактор — подтверждение через Discord (кнопка в этом же окне).');
        return;
      }
      if (!window.ASO_ACCOUNTS) { authMsg('Модуль аккаунтов не загрузился.'); return; }
      if (!accountLoggedIn()) { authMsg('Сначала войдите в аккаунт.'); return; }

      totpSetupSecret = ASO_ACCOUNTS.newSecret();
      const secretEl = document.getElementById('tfaSecretInput');
      const linkEl = document.getElementById('tfaOtpLink');
      const box = document.getElementById('tfaSetupBox');
      if (secretEl) secretEl.value = totpSetupSecret;
      if (linkEl) linkEl.textContent = ASO_ACCOUNTS.otpauthUrl(currentUser.username, totpSetupSecret);
      if (box) box.classList.remove('hidden');
      const code = document.getElementById('tfaCodeInput');
      if (code) { code.value = ''; code.focus(); }
    }

    function cancelTotpSetup() {
      playWinClick();
      totpSetupSecret = '';
      const box = document.getElementById('tfaSetupBox');
      if (box) box.classList.add('hidden');
      const secretEl = document.getElementById('tfaSecretInput');
      if (secretEl) secretEl.value = '';
    }

    async function confirmTotpSetup() {
      playSourceBlip();
      const code = (document.getElementById('tfaCodeInput')?.value || '').trim();
      if (!totpSetupSecret) { authMsg('Сначала нажмите «Включить 2FA».'); return; }
      try {
        const profile = await ASO_ACCOUNTS.enable2fa(totpSetupSecret, code);
        applySession(profile);
        totpSetupSecret = '';
        const box = document.getElementById('tfaSetupBox');
        if (box) box.classList.add('hidden');
        authMsg('2FA включён. Теперь вход требует код из приложения.', false);
      } catch (e) {
        authMsg(e.message);
      }
    }

    function disableTotp() {
      playWinClick();
      try {
        const profile = ASO_ACCOUNTS.disable2fa();
        applySession(profile);
        authMsg('2FA отключён.', false);
      } catch (e) {
        authMsg(e.message);
      }
    }

    async function copyTotpSecret() {
      const el = document.getElementById('tfaSecretInput');
      if (!el || !el.value) return;
      try {
        await navigator.clipboard.writeText(el.value);
        authMsg('Секрет скопирован. Вставьте его в приложение-аутентификатор.', false);
      } catch (e) {
        el.select();
        authMsg('Скопируйте секрет вручную (Ctrl+C).');
      }
    }

    function showTotpGate(userId) {
      let el = document.getElementById('totpGate');
      if (!el) {
        el = document.createElement('div');
        el.id = 'totpGate';
        el.className = 'fixed inset-0 bg-black/85 z-[85] flex items-center justify-center p-3';
        document.body.appendChild(el);
      }
      el.style.display = 'flex';
      el.innerHTML = `
        <div class="win-outset bg-[#c3c6bd] max-w-sm w-full p-1">
          <div class="title-bar-active px-2 py-1 flex justify-between items-center font-bold text-xs select-none">
            <span>ВТОРОЙ ФАКТОР // TOTP</span>
            <span class="font-mono text-[10px]">2FA</span>
          </div>
          <div class="p-3 text-xs space-y-2">
            <p>Позывной <b>${escapeHtml(currentUser.username === 'Гость' ? 'сотрудник' : currentUser.username)}</b> — пароль принят.</p>
            <p class="text-[10px] text-slate-700">Введите 6 цифр из приложения-аутентификатора.</p>
            <form id="totpGateForm" class="flex gap-1">
              <input id="totpGateCode" inputmode="numeric" maxlength="6" placeholder="000000" class="win-inset p-1 bg-white text-sm font-mono tracking-[.3em] w-32 text-center">
              <button type="submit" class="win-btn win-btn-primary font-bold">Войти</button>
            </form>
            <div id="totpGateMsg" class="text-[10px] font-bold text-red-800 min-h-[14px]"></div>
            <button id="totpGateCancel" class="win-btn text-[10px] text-red-800">Отмена</button>
          </div>
        </div>`;
      document.getElementById('totpGateForm').onsubmit = async (ev) => {
        ev.preventDefault();
        const code = (document.getElementById('totpGateCode').value || '').replace(/\D/g, '');
        const msg = document.getElementById('totpGateMsg');
        try {
          const profile = await ASO_ACCOUNTS.verify2fa(userId, code);
          applySession(profile);
          el.style.display = 'none';
          renderAuthPanels();
          authMsg('Доступ разрешён. Смена принята.', false);
        } catch (e) {
          msg.innerText = e.message;
          if (window.SFX) SFX.error();
        }
      };
      document.getElementById('totpGateCancel').onclick = () => {
        el.style.display = 'none';
        ASO_ACCOUNTS.signOut();
        updateAccountUI();
      };
      setTimeout(() => document.getElementById('totpGateCode')?.focus(), 50);
    }

    // ---------------------------------------------------------------- звуки
    const SOUND_PRESETS = {
      siren:  { loop: true,  gain: 0.25 },
      alarm:  { loop: true,  gain: 0.14 },
      drone:  { loop: true,  gain: 0.12 },
      geiger: { loop: true,  gain: 0.5 },
      static: { once: 'static' },
      kerfus: { once: 'kerfus' },
      signal: { once: 'signal' }
    };

    function playPreset(name, ms = 4200) {
      if (!window.SFX) return;
      const cfg = SOUND_PRESETS[name];
      if (!cfg) return;
      if (cfg.loop) {
        SFX.start(name, { gain: cfg.gain });
        setTimeout(() => SFX.stop(name), ms);
      } else if (SFX[cfg.once]) {
        SFX[cfg.once]();
      }
    }

    async function getFormSound() {
      const preset = (document.getElementById('formSoundPreset')?.value || '').trim();
      const url = (document.getElementById('formSoundUrl')?.value || '').trim();
      const caption = (document.getElementById('formSoundCaption')?.value || '').trim().slice(0, 80);
      const file = document.getElementById('formSoundFile')?.files?.[0];

      if (file) {
        if (file.size > 6 * 1024 * 1024) throw new Error('Аудиофайл больше 6 МБ — сожмите или дайте ссылку.');
        const dataUrl = await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = () => rej(new Error('Не удалось прочитать аудиофайл.'));
          fr.readAsDataURL(file);
        });
        return { type: 'data', value: dataUrl, caption: caption || file.name };
      }
      if (url) {
        if (!/^https?:\/\//i.test(url)) throw new Error('Ссылка на звук должна начинаться с http:// или https://');
        return { type: 'url', value: url, caption };
      }
      if (preset) return { type: 'preset', value: preset, caption };
      return null;
    }

    async function previewFormSound() {
      const status = document.getElementById('formSoundStatus');
      playSourceBlip();
      try {
        const s = await getFormSound();
        if (!s) { if (status) status.textContent = 'Звук не выбран.'; return; }
        if (status) status.textContent = s.type === 'preset' ? `Предпросмотр: ${s.value}` : 'Предпросмотр файла/ссылки...';
        if (s.type === 'preset') playPreset(s.value, 4200);
        else {
          const a = new Audio(s.value);
          a.volume = 0.85;
          a.play().catch(() => alert('Браузер не смог проиграть этот файл. Попробуйте mp3.'));
        }
      } catch (e) {
        alert(e.message);
      }
    }

    function playReportSound(reportId, btn) {
      const r = reports.find(x => x.id === reportId);
      if (!r || !r.sound || !r.sound.type) return;
      if (window.SFX) SFX.click();
      const s = r.sound;

      if (s.type === 'preset') {
        playPreset(s.value, 4200);
        flashSoundChip(btn, 4200);
        return;
      }
      try {
        const audio = new Audio(s.value);
        audio.volume = 0.85;
        audio.play().then(() => flashSoundChip(btn, 0, audio)).catch(() => {
          alert('Не удалось проиграть звук. Проверьте ссылку или формат файла.');
        });
      } catch (e) {
        alert('Не удалось проиграть звук: ' + e.message);
      }
    }

    function flashSoundChip(btn, ms, audio) {
      if (!btn) return;
      const original = btn.dataset.label || btn.textContent;
      btn.dataset.label = original;
      btn.classList.add('playing');
      btn.textContent = '■ играет';
      const done = () => {
        btn.classList.remove('playing');
        btn.textContent = btn.dataset.label || '▶ слушать';
      };
      if (audio) {
        audio.onended = done;
        setTimeout(done, 180000);
      } else {
        setTimeout(done, ms || 4200);
      }
    }

    // ---------------------------------------------------------------- реакции
    async function toggleCommentReaction(reportId, commentIdx, emoji) {
      const r = reports.find(x => x.id === reportId);
      if (!r) return;
      const c = (r.comments || [])[commentIdx];
      if (!c) return;
      if (!accountLoggedIn()) {
        alert('Реакции доступны после входа в аккаунт.');
        openProfileModal();
        return;
      }
      if (!c.reactions || typeof c.reactions !== 'object') c.reactions = {};
      if (!Array.isArray(c.reactions[emoji])) c.reactions[emoji] = [];

      const list = c.reactions[emoji];
      const me = currentUser.username;
      const at = list.findIndex(u => String(u).toLowerCase() === me.toLowerCase());
      if (at >= 0) list.splice(at, 1);
      else list.push(me);
      if (!list.length) delete c.reactions[emoji];

      if (window.SFX) SFX.blip();

      if (Store.isLive && c.id && Store.commentReaction) {
        try { await Store.commentReaction(c.id, c.reactions); }
        catch (e) { console.warn('[reaction]', e); }
      }
      saveDatabase();
      renderCurrentDossier();
    }

    function openCommentEmoji(reportId, btn) {
      const input = document.getElementById('newCommentInput');
      if (!input || !window.EMOTES) return;
      if (window.SFX) SFX.click();
      EMOTES.picker(input, btn);
    }

    // ---------------------------------------------------------------- ambience
    let ambienceOn = false;
    function toggleAmbience() {
      ambienceOn = !ambienceOn;
      const btn = document.getElementById('ambienceToggle');
      if (window.SFX) {
        if (ambienceOn) SFX.start('drone', { gain: 0.08 });
        else SFX.stop('drone');
      }
      if (btn) {
        btn.classList.toggle('win-btn-primary', ambienceOn);
        btn.textContent = ambienceOn ? 'AMBIENCE ON' : 'AMBIENCE';
      }
    }


    // =====================================================================
    // 2.2: меню-бар, повтор интро, звук запуска
    // =====================================================================
    function toggleMenu(btn) {
      const group = btn.closest('.menubar-group');
      if (!group) return;
      const isOpen = group.classList.contains('open');
      closeMenus();
      if (!isOpen) {
        group.classList.add('open');
        if (window.SFX) SFX.click();
      }
    }

    function closeMenus() {
      document.querySelectorAll('.menubar-group.open').forEach(g => g.classList.remove('open'));
    }

    function replayIntro() {
      try { sessionStorage.removeItem('aso_intro_seen_v1'); } catch (e) {}
      location.href = location.pathname + (location.pathname.endsWith('index.html') || location.pathname === '/' ? '?intro=1' : '');
    }

    function playIntroSound() {
      if (window.SFX) { SFX.chime(0.55); return; }
      const a = new Audio('assets/audio/win-startup.mp3');
      a.volume = 0.55;
      a.play().catch(() => alert('Браузер не дал проиграть звук — нажмите ещё раз.'));
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menubar-group')) closeMenus();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenus();
    });
