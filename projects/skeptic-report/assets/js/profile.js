/**
 * The Skeptic Report — кабинет сотрудника (profile.html).
 *
 * ?u=<ник|uuid> — чужой профиль, без параметра — свой.
 * LIVE: данные из Supabase через Store (RLS: чужой профиль только читаем).
 * DEMO: локальный профиль в localStorage — можно всё потрогать без базы.
 */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const DEMO_KEY = 'vp_demo_profile_v1';

  // Фоны профиля. custom берёт cover_url пользователя.
  const THEMES = {
    default: 'linear-gradient(135deg,#0a246a 0%,#3a4334 100%)',
    void:    'linear-gradient(135deg,#05060a 0%,#1a2233 60%,#2c3f5a 100%)',
    mesa:    'linear-gradient(135deg,#3a1f00 0%,#8a4a00 70%,#c07a00 100%)',
    zone:    'linear-gradient(135deg,#151d12 0%,#2f3d25 60%,#5a6b3a 100%)',
    lethal:  'linear-gradient(135deg,#2a0000 0%,#5c0e0e 60%,#8a1a1a 100%)',
    custom:  'linear-gradient(135deg,#111 0%,#333 100%)'
  };

  const ROLE_LABEL = { ADMIN: 'ADMIN // МОДЕРАТОР', RESEARCHER: 'RESEARCHER', BANNED: 'BANNED', GUEST: 'ГОСТЬ' };
  const ROLE_CLASS = {
    ADMIN: 'bg-red-800 text-white',
    RESEARCHER: 'bg-emerald-800 text-white',
    BANNED: 'bg-black text-red-400',
    GUEST: 'bg-slate-600 text-white'
  };

  const S = {
    demo: false,
    me: null,
    target: null,
    isSelf: false,
    isAdmin: false,
    tab: 'showcase',
    reports: [],
    articles: [],
    reposts: [],
    showcase: [],
    users: [],
    demoData: null
  };

  const fmtDate = iso => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  };

  // ------------------------------------------------------------- demo store
  function demoBoot() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch (e) {}
    // DEMO: личное дело строится из реального локального аккаунта (accounts.js),
    // никакого «подставного» админского профиля без входа.
    const acc = window.ASO_ACCOUNTS ? ASO_ACCOUNTS.session() : null;
    const base = {
      profile: acc ? {
        id: acc.id,
        username: acc.username,
        avatar: acc.avatar || '🎮',
        motto: acc.motto || '',
        bio: acc.bio || '',
        coverTheme: 'void',
        coverUrl: '',
        background: acc.background || '',
        showRoleBadge: true,
        role: acc.role || 'RESEARCHER',
        createdAt: acc.createdAt || ''
      } : {
        id: 'guest',
        username: 'Гость',
        avatar: '👤',
        motto: '',
        bio: 'Анонимный посетитель станции.',
        coverTheme: 'default',
        coverUrl: '',
        showRoleBadge: false,
        role: 'GUEST',
        createdAt: ''
      },
      reposts: [],
      showcase: [],
      drafts: [],
      users: [
        { id: 'demo-admin', username: 'Demor1313', role: 'ADMIN', motto: 'полевой оператор' },
        { id: 'demo-1', username: 'Артур Грешный', role: 'RESEARCHER', motto: 'скептик с фонарём' },
        { id: 'demo-2', username: 'Гость-221', role: 'RESEARCHER', motto: '' }
      ]
    };
    S.demoData = Object.assign(base, saved || {});
    // Профиль всегда берём из аккаунта, а не из старого localStorage.
    S.demoData.profile = base.profile;
    return S.demoData;
  }

  function demoSave() {
    localStorage.setItem(DEMO_KEY, JSON.stringify(S.demoData));
  }

  // ------------------------------------------------------------------- boot
  async function boot() {
    await Store.init().catch(err => console.error('[store]', err));
    S.demo = !Store.isLive;

    const badge = $('modeBadge');
    if (badge) {
      badge.innerText = S.demo ? 'DEMO // ЛОКАЛЬНО' : 'SUPABASE // LIVE';
      badge.className = S.demo
        ? 'text-[9px] bg-amber-600 text-white px-1.5 py-0.5 font-mono'
        : 'text-[9px] bg-emerald-800 text-white px-1.5 py-0.5 font-mono';
    }

    const wanted = new URLSearchParams(location.search).get('u');

    // Возврат из Discord: либо подтверждение 2FA, либо привязка аккаунта.
    if (!S.demo && Store.session) {
      try {
        await Store.completeDiscord2fa();
      } catch (e) {
        alert(e.message);
      }
      const ids = Store.session?.user?.identities || [];
      if (ids.some(i => i.provider === 'discord') && !Store.profile?.discordId) {
        await Store.syncDiscordIdentity().catch(() => null);
      }
    }

    if (S.demo) {
      const acc = window.ASO_ACCOUNTS ? ASO_ACCOUNTS.session() : null;
      const wantedUser = new URLSearchParams(location.search).get('u');
      if (!acc && !wantedUser) { renderGuest(); return; }
      demoBoot();
      S.me = S.demoData.profile;
      const isMe = !wanted || wanted === S.me.id || String(wanted).toLowerCase() === String(S.me.username || '').toLowerCase();
      if (isMe) {
        S.target = S.me;
        S.isSelf = true;
      } else {
        // Чужое досье: ищем сотрудника среди локальных аккаунтов и демо-сотрудников,
        // иначе показывался СВОЙ профиль вместо выбранного человека.
        const w = String(wanted).toLowerCase();
        const locals = (window.ASO_ACCOUNTS ? ASO_ACCOUNTS.readAccounts().map(a => ASO_ACCOUNTS.publicProfile(a)) : []);
        const pool = locals.concat(S.demoData.users || []);
        const found = pool.find(u => String(u.id || '').toLowerCase() === w ||
          String(u.username || '').toLowerCase() === w);
        if (!found) { renderMissing(wanted); return; }
        S.target = {
          id: found.id || found.username,
          username: found.username,
          avatar: found.avatar || '🎮',
          motto: found.motto || '',
          bio: found.bio || '',
          coverTheme: 'void',
          coverUrl: '',
          background: found.background || '',
          showRoleBadge: true,
          role: found.role || 'RESEARCHER',
          createdAt: found.createdAt || ''
        };
        S.isSelf = false;
      }
      S.reports = JSON.parse(JSON.stringify(window.INITIAL_REPORTS || []));
      S.articles = JSON.parse(JSON.stringify(window.DEMO_ARTICLES || []));
      S.reposts = S.demoData.reposts || [];
      S.showcase = S.demoData.showcase || [];
      S.users = S.demoData.users || [];
      S.isAdmin = S.me.role === 'ADMIN';
    } else {
      S.me = Store.profile;
      S.isAdmin = String(Store.profile?.role || '') === 'ADMIN';
      if (!S.me && !wanted) {
        renderGuest();
        return;
      }
      if (wanted) {
        S.target = await Store.getProfile(wanted).catch(() => null);
        if (!S.target) { renderMissing(wanted); return; }
      } else {
        S.target = S.me;
      }
      S.isSelf = Boolean(S.me && S.target && S.me.id === S.target.id);
      const uid = S.target.id;
      const [reports, articles, reposts, showcase] = await Promise.all([
        Store.userReports(uid).catch(() => []),
        Store.userArticles(uid).catch(() => []),
        Store.loadReposts(uid).catch(() => []),
        Store.loadShowcase(uid).catch(() => [])
      ]);
      S.reports = reports;
      S.articles = articles;
      S.reposts = reposts;
      S.showcase = showcase;
      if (S.isAdmin) {
        S.users = await Store.loadUsers().catch(() => []);
        const adminLink = $('adminLink');
        if (adminLink) adminLink.classList.remove('hidden');
      }
      // Отмечаемся в сети (не критично, ошибку глотаем).
      if (S.isSelf) Store.updateProfile({}).catch(() => {});
    }

    if (S.isSelf && S.demo) {
      S.reports = (S.reports || []).map(r => ({ ...r, is_approved: r.is_approved !== false }));
    }

    // Второй фактор: пока не подтвердили через Discord — кабинет закрыт.
    if (!S.demo && Store.needsDiscord2fa()) {
      render2faGate();
      return;
    }

    bind();
    render();
  }

  function render2faGate() {
    $('profileRoot').innerHTML = `
      <div class="win-outset bg-[#c0c0c0] p-4 max-w-md mx-auto text-center">
        <div class="text-sm font-bold mb-1">🔐 ТРЕБУЕТСЯ ВТОРОЙ ФАКТОР</div>
        <div class="text-[11px] text-slate-700 mb-3">
          Пароль принят. Для доступа к кабинету подтвердите вход через привязанный Discord.
        </div>
        <div class="flex gap-2 justify-center">
          <button data-act="2fa-confirm" class="win-btn px-2 py-1 font-bold win-btn-primary">Подтвердить через Discord</button>
          <a href="index.html" class="win-btn text-black no-underline px-2 py-1">В архив</a>
        </div>
      </div>`;
    const btn = $('profileRoot').querySelector('[data-act="2fa-confirm"]');
    if (btn) btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.innerText = 'ПЕРЕХОД В DISCORD...';
      try { await Store.startDiscord2fa(); }
      catch (e) { alert(e.message); btn.disabled = false; btn.innerText = 'Подтвердить через Discord'; }
    });
  }

  // ---------------------------------------------------------------- helpers
  function coverStyle(p) {
    // Фон-награда из библиотеки (Cosmetics) важнее темы оформления.
    if (p && p.background && window.Cosmetics) {
      const bg = Cosmetics.bgById(p.background);
      if (bg) return Cosmetics.bgStyle(bg);
    }
    const theme = p.coverTheme || 'default';
    if (theme === 'custom' && p.coverUrl) {
      return `background-image:url('${esc(p.coverUrl)}');background-size:cover;background-position:center;`;
    }
    return `background-image:${THEMES[theme] || THEMES.default};`;
  }

  function roleBadge(p) {
    if (!p.showRoleBadge) return '';
    const role = p.role || 'RESEARCHER';
    if (role === 'BANNED') return `<span class="text-[9px] px-1.5 py-0.5 font-mono ${ROLE_CLASS.BANNED}">ЗАБЛОКИРОВАН</span>`;
    return `<span class="text-[9px] px-1.5 py-0.5 font-mono ${ROLE_CLASS[role] || ROLE_CLASS.RESEARCHER}">${ROLE_LABEL[role] || role}</span>`;
  }

  function avgRating() {
    const rated = S.reports.filter(r => Number(r.rating_avg) > 0);
    if (!rated.length) return null;
    const sum = rated.reduce((acc, r) => acc + Number(r.rating_avg), 0);
    return (sum / rated.length).toFixed(1);
  }

  function showcaseItem(entry) {
    if (entry.kind === 'report') {
      const r = S.reports.find(x => x.id === entry.ref_id);
      return r ? { title: r.title, href: `index.html?doc=${encodeURIComponent(r.id)}`, sub: r.universe } : null;
    }
    const a = S.articles.find(x => String(x.id) === String(entry.ref_id));
    return a ? { title: a.title, href: `article.html?slug=${encodeURIComponent(a.slug)}`, sub: 'статья' } : null;
  }

  // ----------------------------------------------------------------- render
  window.profileRefresh = () => render();

  function render() {
    const p = S.target;
    if (!p) return;

    const published = S.reports.filter(r => r.is_approved !== false);
    const drafts = S.articles.filter(a => a.is_published === false);

    const tabs = [
      ['showcase', `ВИТРИНА ${S.showcase.length}/6`],
      ['reports', `ОТЧЁТЫ ${published.length}`],
      ['articles', `СТАТЬИ ${S.articles.length}`],
      ['reposts', `РЕПОСТЫ ${S.reposts.length}`]
    ];
    if (S.isSelf) {
      tabs.push(['drafts', `ЧЕРНОВИКИ ${drafts.length}`]);
      tabs.push(['friends', `ДРУЗЬЯ ${(window.Social ? Social.friendsList().length : 0)}`]);
      tabs.push(['settings', 'НАСТРОЙКИ']);
    }

    $('profileRoot').innerHTML = `
      <!-- ШАПКА ПРОФИЛЯ -->
      <div class="win-outset bg-[#c0c0c0] mb-2 overflow-hidden">
        <div class="h-24 sm:h-28 relative" style="${coverStyle(p)}">
          <div class="absolute inset-0 bg-black/25"></div>
          <div class="absolute left-3 -bottom-7 flex items-end gap-2">
            <div class="w-16 h-16 bg-[#c0c0c0] win-outset flex items-center justify-center text-3xl overflow-hidden">
              ${/^(https?:|data:image\/|assets\/)/i.test(p.avatar || '') ? `<img src="${esc(p.avatar)}" class="w-full h-full object-cover" alt="avatar">` : esc(p.avatar || '👤')}
            </div>
            <div class="pb-1">
              <div class="text-base font-bold text-white drop-shadow">${esc(p.username)}</div>
              <div class="text-[10px] font-console text-white/90 drop-shadow">${esc(p.motto || '')}</div>
            </div>
          </div>
        </div>
        <div class="pt-8 px-3 pb-2">
          <div class="flex flex-wrap items-center gap-1.5">
            ${roleBadge(p)}
            <span class="text-[10px] font-mono text-slate-600">в архиве с ${fmtDate(p.createdAt)}</span>
            ${S.isSelf ? '<span class="text-[9px] bg-blue-800 text-white px-1.5 py-0.5 font-mono">ЭТО ВЫ</span>' : ''}
            <span class="ml-auto flex gap-1">
              ${S.isSelf ? `
                <button data-act="tab" data-tab="settings" class="win-btn px-2 py-0.5 text-[10px]">✎ Профиль</button>
                <button data-act="tab" data-tab="drafts" class="win-btn px-2 py-0.5 text-[10px]">📝 Новая статья</button>` : ''}
              ${!S.isSelf && window.Social ? `
                <button data-act="friend-toggle" class="win-btn px-2 py-0.5 text-[10px] profile-friend-btn ${Social.isFriend(p) ? 'social-friend-on' : ''}">
                  ${Social.isFriend(p) ? '✓ Друг' : '＋ В друзья'}
                </button>` : ''}
              ${S.isAdmin && !S.isSelf ? `
                <button data-act="admin-role" class="win-btn px-2 py-0.5 text-[10px]">🛡 Роли</button>
                <button data-act="admin-delete" class="win-btn px-2 py-0.5 text-[10px] text-red-800 font-bold">Удалить профиль</button>` : ''}
            </span>
          </div>
          <p class="text-[11px] text-slate-800 mt-1.5 max-w-2xl">${esc(p.bio || 'Описание не заполнено.')}</p>
          <div class="flex flex-wrap gap-2 mt-2 text-[10px] font-mono">
            <span class="win-inset bg-white px-2 py-0.5">ОТЧЁТОВ: <b>${published.length}</b></span>
            <span class="win-inset bg-white px-2 py-0.5">СТАТЕЙ: <b>${S.articles.filter(a => a.is_published !== false).length}</b></span>
            <span class="win-inset bg-white px-2 py-0.5">РЕПОСТОВ: <b>${S.reposts.length}</b></span>
            ${avgRating() ? `<span class="win-inset bg-white px-2 py-0.5">★ СРЕДНИЙ: <b>${avgRating()}</b></span>` : ''}
          </div>
        </div>
      </div>

      <!-- ВКЛАДКИ -->
      <div class="flex flex-wrap gap-1 mb-2">
        ${tabs.map(([id, label]) => `
          <button data-act="tab" data-tab="${id}" class="win-btn text-[10px] ${S.tab === id ? 'font-bold win-btn-primary' : ''}">${label}</button>
        `).join('')}
      </div>

      <div class="win-outset bg-[#c0c0c0] p-2 min-h-[280px]">
        <div class="paper-sheet p-3 text-black">${renderTab()}</div>
      </div>

      <div id="profileToast" class="hidden mt-2 text-[11px] font-bold px-2 py-1 border"></div>
    `;
    if (S.tab === 'friends') fillFriends();
  }

  async function fillFriends() {
    const host = $('friendsHost');
    if (!host || !window.Social) return;
    let list = Social.friendsList();
    if (!S.demo && Store.myFriends) list = await Store.myFriends().catch(() => []);
    host.innerHTML = list.length
      ? Social.rowsHtml(list)
      : '<div class="social-empty">Пока никого. Нажми «Поиск сотрудников» и добавь коллег.</div>';
    Social.bindFriendButtons(host, fillFriends);
  }

  function tabFriends() {
    return `
      <div class="text-[10px] font-mono text-slate-600 mb-2">ДРУЗЬЯ // коллеги, которых вы добавили</div>
      <div class="flex flex-wrap items-center gap-2 mb-2">
        <button data-act="open-search" class="win-btn px-2 py-1 text-[11px] win-btn-primary">🔍 Поиск сотрудников</button>
        <button data-act="open-friends" class="win-btn px-2 py-1 text-[11px]">Обновить</button>
      </div>
      <div id="friendsHost"><div class="social-empty">Загрузка…</div></div>`;
  }

  function renderTab() {
    if (S.tab === 'showcase') return tabShowcase();
    if (S.tab === 'reports') return tabReports();
    if (S.tab === 'articles') return tabArticles();
    if (S.tab === 'reposts') return tabReposts();
    if (S.tab === 'drafts') return tabDrafts();
    if (S.tab === 'friends') return tabFriends();
    return tabSettings();
  }

  function tabShowcase() {
    const pinned = (window.Cosmetics && S.isSelf) ? Cosmetics.pinnedBackgrounds() : [];
    const bgCards = pinned.map(b => `
      <div class="border border-slate-400 bg-white/80 p-2">
        <div class="h-14 border border-slate-500 mb-1" style="${Cosmetics.bgStyle(b)}"></div>
        <div class="font-bold text-[11px] uppercase">ФОН: ${esc(b.title)}</div>
        <div class="text-[10px] text-slate-500 font-mono">награда // ${esc((Cosmetics.RARITY[b.rarity] || {}).label || b.rarity)}</div>
        ${S.isSelf ? `<button data-act="bg-unpin" data-id="${esc(b.id)}" class="text-[10px] underline text-red-800 mt-1">снять с витрины</button>` : ''}
      </div>`).join('');

    const bgBlock = bgCards
      ? `<div class="mb-2">
           <div class="text-[10px] font-mono text-slate-600 mb-1">ФОНЫ-НАГРАДЫ (${pinned.length}/3)</div>
           <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${bgCards}</div>
           ${S.isSelf ? '<button data-act="open-library" class="win-btn text-[10px] mt-1">Библиотека фонов</button>' : ''}
         </div>`
      : (S.isSelf ? '<div class="mb-2"><button data-act="open-library" class="win-btn text-[10px]">Библиотека фонов и наград</button></div>' : '');

    const empty = `<div class="text-slate-500 italic text-xs py-6 text-center">
      Витрина пуста. ${S.isSelf ? 'Открой «ОТЧЁТЫ» или «СТАТЬИ» и нажми «＋ в витрину» — так посетитель сразу увидит лучшее.' : ''}
    </div>`;
    if (!S.showcase.length) return bgBlock + (pinned.length ? '' : empty);

    const cards = S.showcase.map(entry => {
      const item = showcaseItem(entry);
      const title = item ? item.title : 'работа снята с публикации';
      const href = item ? item.href : '#';
      return `
        <div class="border border-slate-400 bg-white/80 p-2">
          <a href="${href}" class="font-bold text-[11px] uppercase hover:underline block truncate">${esc(title)}</a>
          <div class="text-[10px] text-slate-500 font-mono">${esc(entry.kind === 'report' ? 'отчёт' : 'статья')} ${item ? '// ' + esc(item.sub || '') : ''}</div>
          ${entry.caption ? `<div class="text-[10px] mt-1">${esc(entry.caption)}</div>` : ''}
          ${S.isSelf ? `<button data-act="showcase-del" data-id="${esc(entry.id)}" class="text-[10px] underline text-red-800 mt-1">убрать</button>` : ''}
        </div>`;
    }).join('');

    return bgBlock + `
      <div class="text-[10px] font-mono text-slate-600 mb-1.5">ВИТРИНА // закреплённые работы (${S.showcase.length}/6)</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${cards}</div>`;
  }

  function tabReports() {
    const list = S.reports;
    if (!list.length) return `<div class="text-slate-500 italic text-xs py-6 text-center">Отчётов пока нет.</div>`;
    return list.map(r => {
      const hidden = r.is_approved === false;
      const pinned = S.showcase.some(s => s.kind === 'report' && String(s.ref_id) === String(r.id));
      return `
        <div class="flex flex-wrap items-center gap-2 border-b border-slate-300 py-1.5">
          <a href="index.html?doc=${encodeURIComponent(r.id)}" class="font-bold text-[11px] uppercase hover:underline truncate flex-1">${esc(r.title)}</a>
          <span class="text-[10px] font-mono text-slate-500">${esc(r.universe || '')}</span>
          ${Number(r.rating_avg) > 0 ? `<span class="text-[10px] font-mono text-amber-700">★${Number(r.rating_avg).toFixed(1)}</span>` : ''}
          ${hidden ? '<span class="text-[9px] bg-amber-600 text-white px-1 py-0.5 font-mono">НА МОДЕРАЦИИ</span>' : ''}
          ${S.isSelf ? (pinned
            ? '<span class="text-[9px] bg-slate-700 text-white px-1 py-0.5 font-mono">В ВИТРИНЕ</span>'
            : `<button data-act="showcase-add" data-kind="report" data-id="${esc(r.id)}" class="win-btn text-[9px] px-1.5 py-0.5">＋ в витрину</button>`) : ''}
        </div>`;
    }).join('');
  }

  function tabArticles() {
    if (!S.articles.length) return `<div class="text-slate-500 italic text-xs py-6 text-center">Статей пока нет.</div>`;
    return S.articles.map(a => {
      const draft = a.is_published === false;
      const pinned = S.showcase.some(s => s.kind === 'article' && String(s.ref_id) === String(a.id));
      return `
        <div class="flex flex-wrap items-center gap-2 border-b border-slate-300 py-1.5">
          ${draft
            ? `<span class="font-bold text-[11px] uppercase flex-1 truncate">${esc(a.title)}</span>`
            : `<a href="article.html?slug=${encodeURIComponent(a.slug)}" class="font-bold text-[11px] uppercase hover:underline truncate flex-1">${esc(a.title)}</a>`}
          ${a.persona ? `<span class="text-[10px] text-slate-500 font-mono">от лица: ${esc(a.persona)}</span>` : ''}
          <span class="text-[10px] font-mono text-slate-500">${fmtDate(a.published_at || a.created_at)}</span>
          ${draft ? '<span class="text-[9px] bg-amber-600 text-white px-1 py-0.5 font-mono">ЧЕРНОВИК</span>' : ''}
          ${S.isSelf && !draft ? (pinned
            ? '<span class="text-[9px] bg-slate-700 text-white px-1 py-0.5 font-mono">В ВИТРИНЕ</span>'
            : `<button data-act="showcase-add" data-kind="article" data-id="${esc(a.id)}" class="win-btn text-[9px] px-1.5 py-0.5">＋ в витрину</button>`) : ''}
        </div>`;
    }).join('');
  }

  function tabReposts() {
    if (!S.reposts.length) return `<div class="text-slate-500 italic text-xs py-6 text-center">Репостов нет. Открой любую статью и нажми «⇄ Репостить» — она появится здесь.</div>`;
    return S.reposts.map(rp => {
      const a = rp.article || S.articles.find(x => String(x.id) === String(rp.articleId));
      const title = a ? a.title : 'статья недоступна';
      const href = a ? `article.html?slug=${encodeURIComponent(a.slug)}` : '#';
      return `
        <div class="border-b border-slate-300 py-1.5">
          <a href="${href}" class="font-bold text-[11px] uppercase hover:underline">⇄ ${esc(title)}</a>
          <div class="text-[10px] text-slate-500 font-mono">${fmtDate(rp.createdAt)}</div>
          ${rp.note ? `<div class="text-[10px] italic">«${esc(rp.note)}»</div>` : ''}
          ${S.isSelf ? `<button data-act="repost-del" data-id="${esc(rp.id)}" data-article="${esc(rp.articleId || (a && a.id) || '')}" class="text-[10px] underline text-red-800">убрать репост</button>` : ''}
        </div>`;
    }).join('');
  }

  function tabDrafts() {
    const drafts = S.articles.filter(a => a.is_published === false);
    return `
      <div class="text-[10px] font-mono text-slate-600 mb-1">НОВАЯ СТАТЬЯ // уходит на модерацию, публикует админ</div>
      <div class="space-y-1.5 mb-3">
        <input id="artTitle" maxlength="160" placeholder="Заголовок" class="w-full win-inset bg-white px-1.5 py-1 text-[11px]">
        <input id="artExcerpt" maxlength="400" placeholder="Короткое описание (для списка)" class="w-full win-inset bg-white px-1.5 py-1 text-[11px]">
        <input id="artPersona" maxlength="80" placeholder="От чьего лица (персонаж/служба) — необязательно" class="w-full win-inset bg-white px-1.5 py-1 text-[11px]">
        <textarea id="artBody" rows="6" placeholder="Текст в markdown: ## заголовок, - список, **жирный**" class="w-full win-inset bg-white px-1.5 py-1 text-[11px]"></textarea>
        <button data-act="article-submit" class="win-btn px-2 py-1 text-[11px] font-bold win-btn-primary">Отправить на модерацию</button>
      </div>
      <div class="text-[10px] font-mono text-slate-600 mb-1">МОИ ЧЕРНОВИКИ И ОТКЛОНЁННЫЕ (${drafts.length})</div>
      ${drafts.length ? drafts.map(a => `
        <div class="flex items-center gap-2 border-b border-slate-300 py-1">
          <div class="flex-1 min-w-0">
            <div class="text-[11px] font-bold truncate">${esc(a.title)}</div>
            ${a.persona ? `<div class="text-[10px] text-slate-500 font-mono truncate">от лица: ${esc(a.persona)}</div>` : ''}
          </div>
          <a href="article.html?slug=${encodeURIComponent(a.slug)}" target="_blank" rel="noopener" class="text-[10px] underline text-blue-900">предпросмотр</a>
          <span class="text-[9px] bg-amber-600 text-white px-1 py-0.5 font-mono">ЖДЁТ МОДЕРАЦИИ</span>
          <button data-act="article-del" data-id="${esc(a.id)}" class="text-[10px] underline text-red-800">удалить</button>
        </div>`).join('')
        : '<div class="text-slate-500 italic text-xs py-3">Черновиков нет.</div>'}`;
  }

  function tabSettings() {
    const p = S.target;
    return `
      <div class="text-[10px] font-mono text-slate-600 mb-2">НАСТРОЙКИ ПРОФИЛЯ // видно всем в архиве</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <label class="block sm:col-span-1">
          <span class="font-bold">Позывной</span>
          <input id="setUsername" value="${esc(p.username)}" maxlength="32" class="w-full win-inset bg-white px-1.5 py-1">
        </label>
        <label class="block">
          <span class="font-bold">Девиз (одна строка)</span>
          <input id="setMotto" value="${esc(p.motto || '')}" maxlength="80" class="w-full win-inset bg-white px-1.5 py-1">
        </label>
        <label class="block sm:col-span-2">
          <span class="font-bold">Описание</span>
          <textarea id="setBio" rows="3" maxlength="500" class="w-full win-inset bg-white px-1.5 py-1">${esc(p.bio || '')}</textarea>
        </label>
        <div class="block">
          <span class="font-bold">Аватар — перетащи фото сюда</span>
          <div data-drop="avatar" data-act="pick-avatar" class="mt-0.5 p-2 text-center cursor-pointer">
            <div class="w-16 h-16 mx-auto flex items-center justify-center overflow-hidden text-2xl">
              ${/^(data:|https?:)/i.test(p.avatar || '')
                ? `<img src="${esc(p.avatar)}" alt="" class="w-full h-full object-cover">`
                : esc(p.avatar || '👤')}
            </div>
            <div class="text-[10px] text-slate-600 mt-1">drag &amp; drop · jpg/png/webp · до 8 МБ</div>
          </div>
          <input id="setAvatar" value="${/^data:/i.test(p.avatar || '') ? '' : esc(p.avatar || '')}"
                 placeholder="или эмодзи / ссылка на картинку" class="w-full win-inset bg-white px-1.5 py-1 mt-1 text-[10px]">
          <input id="setAvatarFile" type="file" accept="image/*" class="hidden">
        </div>
        <div class="block">
          <span class="font-bold">Фон профиля — перетащи фото сюда</span>
          <div data-drop="cover" data-act="pick-cover" class="mt-0.5 p-0.5 cursor-pointer">
            <div class="h-16 text-[10px] font-mono text-white flex items-end justify-start p-1"
                 style="${coverStyle(p)}background-size:cover;background-position:center;">
              ${p.coverTheme === 'custom' && p.coverUrl ? '' : `тема: ${esc(p.coverTheme || 'default')}`}
            </div>
            <div class="text-[10px] text-slate-600 text-center py-0.5">drag &amp; drop · тема ниже, если без своего фото</div>
          </div>
          <select id="setCover" class="w-full win-inset bg-white px-1.5 py-1 mt-1">
            ${Object.keys(THEMES).map(t => `<option value="${t}" ${p.coverTheme === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
          <input id="setCoverUrl" value="${/^data:/i.test(p.coverUrl || '') ? '' : esc(p.coverUrl || '')}"
                 placeholder="или ссылка на картинку (включит тему custom)" class="w-full win-inset bg-white px-1.5 py-1 mt-1 text-[10px]">
          <input id="setCoverFile" type="file" accept="image/*" class="hidden">
        </div>
        <label class="flex items-center gap-1.5 sm:col-span-2">
          <input id="setBadge" type="checkbox" ${p.showRoleBadge ? 'checked' : ''}>
          <span>Показывать бейдж роли (сняли роль — бейдж пропадает сам)</span>
        </label>

        <div class="sm:col-span-2 border-t border-slate-400 pt-2 mt-1">
          <div class="font-bold mb-1">БЕЗОПАСНОСТЬ // ПАРОЛЬ</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label class="block">
              <span class="text-[10px] font-mono">Текущий пароль</span>
              <input id="setPwCurrent" type="password" autocomplete="current-password" class="w-full win-inset bg-white px-1.5 py-1">
            </label>
            <label class="block">
              <span class="text-[10px] font-mono">Новый пароль</span>
              <input id="setPwNew" type="password" autocomplete="new-password" class="w-full win-inset bg-white px-1.5 py-1">
            </label>
            <label class="block">
              <span class="text-[10px] font-mono">Повтори новый</span>
              <input id="setPwRepeat" type="password" autocomplete="new-password" class="w-full win-inset bg-white px-1.5 py-1">
            </label>
          </div>
          <div class="flex items-center gap-2 mt-1">
            <button data-act="settings-password" class="win-btn px-2 py-0.5 text-[10px]">Сменить пароль</button>
            <span class="text-[10px] text-slate-600 font-mono">от 8 символов, буквы + цифра</span>
          </div>
        </div>

        <div class="sm:col-span-2 border-t border-slate-400 pt-2 mt-1">
          <div class="font-bold mb-1">БЕЗОПАСНОСТЬ // ВТОРОЙ ФАКТОР ЧЕРЕЗ DISCORD</div>
          <div class="text-[10px] font-mono mb-1">
            ${p.discordId
              ? `Discord привязан: <b>${esc(p.discordUsername || p.discordId)}</b>`
              : 'Discord не привязан — второй фактор недоступен'}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button data-act="discord-link" class="win-btn px-2 py-0.5">🔗 ${p.discordId ? 'Перепривязать' : 'Привязать Discord'}</button>
            ${p.discordId && !p.requireDiscord2fa
              ? '<button data-act="discord-unlink" class="win-btn px-2 py-0.5 text-red-800">Отвязать</button>'
              : ''}
            <label class="flex items-center gap-1.5 ${p.discordId ? '' : 'opacity-50'}">
              <input id="set2fa" type="checkbox" ${p.requireDiscord2fa ? 'checked' : ''} ${p.discordId ? '' : 'disabled'}>
              <span>Требовать подтверждение через Discord при входе</span>
            </label>
          </div>
          <div class="text-[10px] text-slate-600 mt-1 leading-tight">
            Как работает: вводишь пароль → сайт открывает Discord → если это тот же привязанный аккаунт,
            вход разрешён. Подтверждение живёт 12 часов. Галочка сохраняется кнопкой «Сохранить».
          </div>
        </div>
      </div>
      <div class="mt-2 flex gap-2">
        <button data-act="settings-save" class="win-btn px-2 py-1 text-[11px] font-bold win-btn-primary">Сохранить</button>
        <button data-act="preview" class="win-btn px-2 py-1 text-[11px]">Обновить предпросмотр</button>
      </div>`;
  }

  // ---------------------------------------------------------------- actions
  function toast(text, ok = true) {
    const el = $('profileToast');
    if (!el) return;
    el.innerText = text;
    el.className = ok
      ? 'mt-2 text-[11px] font-bold px-2 py-1 border bg-emerald-100 border-emerald-500 text-emerald-900'
      : 'mt-2 text-[11px] font-bold px-2 py-1 border bg-red-100 border-red-500 text-red-900';
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 4000);
  }

  async function addToShowcase(kind, refId) {
    const caption = prompt('Подпись к работе в витрине (необязательно):', '');
    if (caption === null) return;
    try {
      if (S.demo) {
        if (S.showcase.length >= 6) throw new Error('В витрине уже 6 работ');
        S.showcase.push({ id: 'sc-' + Date.now(), kind, ref_id: refId, caption, position: S.showcase.length });
        S.demoData.showcase = S.showcase;
        demoSave();
        toast('Добавлено в витрину (demo).');
        render();
        return;
      }
      await Store.addShowcase({ kind, refId, caption });
      S.showcase = await Store.loadShowcase(S.target.id);
      toast('Добавлено в витрину.');
      render();
    } catch (e) { toast(e.message, false); }
  }

  async function removeShowcase(id) {
    try {
      if (S.demo) {
        S.showcase = S.showcase.filter(x => x.id !== id);
        S.demoData.showcase = S.showcase;
        demoSave();
      } else {
        await Store.removeShowcase(id);
        S.showcase = await Store.loadShowcase(S.target.id);
      }
      render();
      toast('Убрано из витрины.');
    } catch (e) { toast(e.message, false); }
  }

  async function removeRepost(id, articleId) {
    try {
      if (S.demo) {
        S.reposts = S.reposts.filter(x => String(x.id) !== String(id));
        S.demoData.reposts = S.reposts;
        demoSave();
      } else {
        await Store.removeRepost(articleId);
        S.reposts = await Store.loadReposts(S.target.id);
      }
      render();
      toast('Репост убран.');
    } catch (e) { toast(e.message, false); }
  }

  async function savePassword() {
    const cur = $('setPwCurrent') ? $('setPwCurrent').value : '';
    const next = $('setPwNew') ? $('setPwNew').value : '';
    const again = $('setPwRepeat') ? $('setPwRepeat').value : '';
    if (!cur || !next) { toast('Заполни текущий и новый пароль', false); return; }
    if (next !== again) { toast('Новый пароль и повтор не совпадают', false); return; }
    try {
      if (S.demo) {
        if (!window.ASO_ACCOUNTS) throw new Error('Аккаунты не загружены');
        await ASO_ACCOUNTS.changePassword(cur, next);
      } else {
        await Store.changePassword(cur, next);
      }
      ['setPwCurrent', 'setPwNew', 'setPwRepeat'].forEach(id => { const el = $(id); if (el) el.value = ''; });
      toast('Пароль изменён — при следующем входе используй новый.');
    } catch (e) { toast(e.message, false); }
  }

  async function toggleFriend() {
    if (!window.Social) return;
    try {
      if (Social.isFriend(S.target)) await Social.removeFriend(S.target);
      else await Social.addFriend(S.target);
      render();
      toast(Social.isFriend(S.target) ? 'Добавлен в друзья.' : 'Удалён из друзей.');
    } catch (e) { toast(e.message, false); }
  }

  async function saveSettings() {
    const patch = {
      username: $('setUsername').value.trim(),
      motto: $('setMotto').value.trim(),
      bio: $('setBio').value.trim(),
      avatar_url: $('setAvatar').value.trim() || (/^data:/i.test(S.target.avatar || '') ? S.target.avatar : ''),
      cover_theme: $('setCover').value,
      cover_url: $('setCoverUrl').value.trim() || (/^data:/i.test(S.target.coverUrl || '') ? S.target.coverUrl : ''),
      show_role_badge: $('setBadge').checked,
      require_discord_2fa: $('set2fa') ? $('set2fa').checked : false
    };
    if (patch.username.length < 2) { toast('Позывной слишком короткий', false); return; }
    // Ссылка на картинку в поле фона = своя тема custom.
    if (patch.cover_url && patch.cover_theme !== 'custom') patch.cover_theme = 'custom';

    try {
      if (S.demo) {
        Object.assign(S.demoData.profile, {
          username: patch.username,
          motto: patch.motto,
          bio: patch.bio,
          avatar: patch.avatar_url,
          coverTheme: patch.cover_theme,
          coverUrl: patch.cover_url,
          showRoleBadge: patch.show_role_badge
        });
        demoSave();
        S.target = S.demoData.profile;
        if (window.ASO_ACCOUNTS && ASO_ACCOUNTS.session()) {
          // Раньше ошибку (занятый позывной) глотали → ник «не менялся».
          await ASO_ACCOUNTS.update({
            username: patch.username,
            bio: patch.bio,
            motto: patch.motto,
            avatar: patch.avatar_url
          });
        }
        S.me = ASO_ACCOUNTS.session() || S.me;
        toast('Сохранено: позывной и профиль обновлены.');
      } else {
        const updated = await Store.updateProfile(patch);
        S.target = updated;
        S.me = updated;
        toast('Профиль сохранён.');
      }
      render();
    } catch (e) { toast(e.message, false); }
  }

  // --------------------------------------------- фото: drag&drop и ресайз
  function downscale(file, maxSide, quality = 0.86) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('Не удалось сжать картинку')), 'image/jpeg', quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Это не похоже на картинку')); };
      img.src = url;
    });
  }

  const blobToDataUrl = blob => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Не удалось прочитать файл'));
    r.readAsDataURL(blob);
  });

  // Приняли фото (drop или выбор файла): сжать и сразу применить к профилю.
  async function applyImage(kind, file) {
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) { toast('Нужна картинка: jpg, png, webp или gif.', false); return; }
    if (file.size > 8 * 1024 * 1024) { toast('Файл больше 8 МБ — сожми или выбери другой.', false); return; }

    const zone = document.querySelector(`[data-drop="${kind}"]`);
    if (zone) zone.classList.add('is-busy');

    try {
      const blob = await downscale(file, kind === 'avatar' ? 512 : 1600);
      const fileName = `${kind}-${Date.now()}.jpg`;

      if (S.demo) {
        const dataUrl = await blobToDataUrl(blob);
        if (kind === 'avatar') {
          S.demoData.profile.avatar = dataUrl;
          S.demoData.profile.avatarUrl = dataUrl;
        } else {
          S.demoData.profile.coverTheme = 'custom';
          S.demoData.profile.coverUrl = dataUrl;
        }
        demoSave();
        S.target = S.demoData.profile;
        S.me = S.demoData.profile;
        if (kind === 'avatar' && window.ASO_ACCOUNTS && ASO_ACCOUNTS.session()) {
          ASO_ACCOUNTS.update({ avatar: dataUrl }).catch(() => {});
        }
        render();
        toast(kind === 'avatar' ? 'Аватар обновлён (demo).' : 'Фон обновлён (demo).');
        return;
      }

      const upFile = new File([blob], fileName, { type: 'image/jpeg' });
      const url = await Store.uploadProfileMedia(upFile, kind);
      const patch = kind === 'avatar'
        ? { avatar_url: url }
        : { cover_url: url, cover_theme: 'custom' };
      const updated = await Store.updateProfile(patch);
      S.target = updated;
      S.me = updated;
      render();
      toast(kind === 'avatar' ? 'Аватар обновлён.' : 'Фон профиля обновлён.');
    } catch (e) {
      toast(e.message, false);
      if (zone) zone.classList.remove('is-busy');
    }
  }

  async function submitArticle() {
    const title = $('artTitle').value.trim();
    const excerpt = $('artExcerpt').value.trim();
    const persona = ($('artPersona') ? $('artPersona').value.trim() : '').slice(0, 80);
    const body = $('artBody').value.trim();
    if (title.length < 3 || body.length < 20) { toast('Нужен заголовок и текст хотя бы 20 символов', false); return; }
    try {
      if (S.demo) {
        S.demoData.drafts = S.demoData.drafts || [];
        S.demoData.drafts.push({
          id: 'draft-' + Date.now(), title, excerpt, persona, body, body_md: body,
          is_published: false, created_at: new Date().toISOString(), slug: 'demo-' + Date.now()
        });
        demoSave();
        S.articles = S.articles.concat(S.demoData.drafts.filter(d => !S.articles.some(a => a.id === d.id)));
        toast('DEMO: статья легла в «Черновики». Открой её для предпросмотра.');
      } else {
        await Store.submitArticle({ title, excerpt, body, persona });
        S.articles = await Store.userArticles(S.target.id);
        toast('Статья отправлена на модерацию.');
      }
      S.tab = 'drafts';
      render();
    } catch (e) { toast(e.message, false); }
  }

  async function deleteArticle(id) {
    if (!confirm('Удалить эту статью из черновиков?')) return;
    try {
      if (S.demo) {
        S.demoData.drafts = (S.demoData.drafts || []).filter(d => d.id !== id);
        demoSave();
      } else {
        await Store.deleteArticle(id);
        S.articles = await Store.userArticles(S.target.id);
      }
      S.articles = S.articles.filter(a => a.id !== id);
      render();
      toast('Черновик удалён.');
    } catch (e) { toast(e.message, false); }
  }

  // ------------------------------------------------ Discord: привязка и 2FA
  async function linkDiscordAction() {
    if (S.demo) { toast('Привязка Discord работает на живой базе (Supabase), в демо недоступна.', false); return; }
    try {
      await Store.linkDiscord(); // дальше уйдёт редирект в Discord и обратно на эту страницу
    } catch (e) { toast(e.message, false); }
  }

  async function unlinkDiscordAction() {
    if (!confirm('Отвязать Discord? Второй фактор выключится, вход останется по паролю.')) return;
    try {
      await Store.unlinkDiscord();
      S.target = Store.profile;
      S.me = Store.profile;
      render();
      toast('Discord отвязан.');
    } catch (e) { toast(e.message, false); }
  }

  async function adminRole() {
    const role = prompt(`Новая роль для «${S.target.username}»:\nadmin / researcher / banned`, S.target.role.toLowerCase());
    if (!role) return;
    const clean = role.trim().toLowerCase();
    if (!['admin', 'researcher', 'banned'].includes(clean)) { toast('Нужно: admin, researcher или banned', false); return; }
    try {
      if (S.demo) {
        const u = S.users.find(x => x.id === S.target.id) || S.target;
        u.role = clean.toUpperCase();
        demoSave();
        S.target.role = clean.toUpperCase();
        toast(`DEMO: роль «${clean}». Бейдж на витрине обновится.`);
      } else {
        await Store.updateUserAsAdmin(S.target.id, { role: clean });
        S.target = await Store.getProfile(S.target.id);
        toast(`Роль обновлена: ${clean}.`);
      }
      render();
    } catch (e) { toast(e.message, false); }
  }

  async function adminDelete() {
    if (!confirm(`Удалить профиль «${S.target.username}» и ВСЕ его отчёты, статьи, оценки?`)) return;
    if (prompt(`Для подтверждения напишите позывной: ${S.target.username}`) !== S.target.username) {
      toast('Не совпало — отмена.', false);
      return;
    }
    try {
      if (S.demo) {
        S.users = S.users.filter(u => u.id !== S.target.id);
        S.demoData.users = S.users;
        demoSave();
        alert('DEMO: профиль удалён локально.');
        location.href = 'index.html';
        return;
      }
      await Store.deleteUserProfile(S.target.id);
      alert('Профиль и его материалы удалены.');
      location.href = 'index.html';
    } catch (e) { toast(e.message, false); }
  }

  // ----------------------------------------------------------------- events
  function bind() {
    document.body.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;

      if (act === 'tab') {
        S.tab = el.dataset.tab;
        render();
        return;
      }
      if (act === 'showcase-add') { addToShowcase(el.dataset.kind, el.dataset.id); return; }
      if (act === 'showcase-del') { removeShowcase(el.dataset.id); return; }
      if (act === 'bg-unpin') {
        try { Cosmetics.togglePin(el.dataset.id); render(); } catch (err) { toast(err.message, false); }
        return;
      }
      if (act === 'open-library') { Cosmetics.openLibrary(); return; }
      if (act === 'repost-del') { removeRepost(el.dataset.id, el.dataset.article); return; }
      if (act === 'settings-save') { saveSettings(); return; }
      if (act === 'settings-password') { savePassword(); return; }
      if (act === 'friend-toggle') { toggleFriend(); return; }
      if (act === 'open-search') { if (window.Social) Social.openSearch(); return; }
      if (act === 'open-friends') { if (window.Social) Social.openFriends(); return; }
      if (act === 'pick-avatar') { const i = $('setAvatarFile'); if (i) i.click(); return; }
      if (act === 'pick-cover') { const i = $('setCoverFile'); if (i) i.click(); return; }
      if (act === 'discord-link') { linkDiscordAction(); return; }
      if (act === 'discord-unlink') { unlinkDiscordAction(); return; }
      if (act === 'article-submit') { submitArticle(); return; }
      if (act === 'article-del') { deleteArticle(el.dataset.id); return; }
      if (act === 'admin-role') { adminRole(); return; }
      if (act === 'admin-delete') { adminDelete(); return; }
      if (act === 'preview') { render(); return; }
    });

    // Фото: выбор файла и drag&drop → сразу сжать и применить (аватар/фон).
    document.body.addEventListener('change', e => {
      const t = e.target;
      if (t && t.id === 'setAvatarFile' && t.files && t.files[0]) applyImage('avatar', t.files[0]);
      if (t && t.id === 'setCoverFile' && t.files && t.files[0]) applyImage('cover', t.files[0]);
    });

    // Чтобы браузер не открывал картинку вместо страницы при промахе мимо зоны.
    ['dragover', 'drop'].forEach(evt => document.addEventListener(evt, e => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
    }));

    ['dragenter', 'dragover'].forEach(evt => document.body.addEventListener(evt, e => {
      const zone = e.target.closest && e.target.closest('[data-drop]');
      if (!zone) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
      zone.classList.add('drop-active');
    }));

    document.body.addEventListener('dragleave', e => {
      const zone = e.target.closest && e.target.closest('[data-drop]');
      if (zone) zone.classList.remove('drop-active');
    });

    document.body.addEventListener('drop', e => {
      const zone = e.target.closest && e.target.closest('[data-drop]');
      if (!zone) return;
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove('drop-active');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) applyImage(zone.dataset.drop, file);
    });
  }

  // --------------------------------------------------------- fallback views
  function renderGuest() {
    $('profileRoot').innerHTML = `
      <div class="win-outset bg-[#c0c0c0] p-4 text-center">
        <div class="text-sm font-bold mb-1">ПРОФИЛЬ НЕДОСТУПЕН</div>
        <div class="text-[11px] text-slate-700 mb-3">Вы не вошли в аккаунт. Войдите или зарегистрируйтесь — и личное дело появится здесь.</div>
        <div class="flex gap-2 justify-center flex-wrap">
          <a href="index.html?login=1" class="win-btn win-btn-primary font-bold">Войти / регистрация</a>
          <a href="index.html" class="win-btn">В архив</a>
        </div>
      </div>`;
  }

  function renderMissing(name) {
    $('profileRoot').innerHTML = `
      <div class="win-outset bg-[#c0c0c0] p-4 text-center">
        <div class="text-sm font-bold mb-1">СОТРУДНИК НЕ НАЙДЕН</div>
        <div class="text-[11px] text-slate-700 mb-3">Позывной «${esc(name)}» в архиве не зарегистрирован.</div>
        <a href="index.html" class="win-btn">В архив</a>
      </div>`;
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
