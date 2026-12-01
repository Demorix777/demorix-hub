/* ============================================================
   SOCIAL — сотрудники станции: поиск по позывному, список,
   друзья (добавить/удалить). Demo: localStorage, Live: Supabase.
   ============================================================ */
(function () {
  'use strict';

  const LS_FRIENDS = 'aso_friends_v1';

  function me() {
    if (window.ASO_ACCOUNTS && ASO_ACCOUNTS.session()) return ASO_ACCOUNTS.session();
    if (window.Store && Store.profile) return Store.profile;
    return null;
  }
  function isLive() { return !!(window.Store && Store.isLive); }
  function myKey() { const m = me(); return m ? String(m.id || m.username) : ''; }

  function readAll() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_FRIENDS) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) { return {}; }
  }
  function writeAll(obj) {
    try { localStorage.setItem(LS_FRIENDS, JSON.stringify(obj)); } catch (e) {}
  }
  function friendsList() {
    const k = myKey();
    if (!k) return [];
    const list = readAll()[k];
    return Array.isArray(list) ? list : [];
  }
  function same(a, b) {
    return String(a || '').toLowerCase() === String(b || '').toLowerCase();
  }
  function isFriend(user) {
    if (!user) return false;
    const id = user.id || user.username;
    return friendsList().some(f => same(f.id, id) || same(f.username, user.username));
  }

  /* ---------------------------------------------------------- directory */
  function normalize(u) {
    return {
      id: u.id || u.username,
      username: u.username || '',
      avatar: u.avatar || '🎮',
      role: u.role || 'RESEARCHER',
      motto: u.motto || '',
      bio: u.bio || '',
      createdAt: u.createdAt || ''
    };
  }

  function demoDirectory() {
    const out = [];
    const seen = {};
    const add = u => {
      const n = normalize(u);
      const key = String(n.username || '').toLowerCase();
      if (!n.username || seen[key]) return;
      seen[key] = 1;
      out.push(n);
    };
    if (window.ASO_ACCOUNTS) {
      ASO_ACCOUNTS.readAccounts().forEach(a => add(ASO_ACCOUNTS.publicProfile(a)));
    }
    // Демо-сотрудники станции, чтобы список не был пустым до регистрации других.
    [
      { id: 'demo-admin', username: 'Demor1313', role: 'ADMIN', motto: 'полевой оператор', avatar: '🎧' },
      { id: 'demo-1', username: 'Артур Грешный', role: 'RESEARCHER', motto: 'скептик с фонарём', avatar: '🔦' },
      { id: 'demo-2', username: 'Гость-221', role: 'RESEARCHER', motto: 'на смене', avatar: '👁' }
    ].forEach(add);
    return out;
  }

  async function directory(query) {
    const q = String(query || '').trim().toLowerCase();
    let list;
    if (isLive() && Store.searchProfiles) {
      list = await Store.searchProfiles(q).catch(() => []);
      list = (list || []).map(normalize);
    } else {
      list = demoDirectory();
    }
    const selfName = String((me() || {}).username || '').toLowerCase();
    return list
      .filter(u => String(u.username || '').toLowerCase() !== selfName)
      .filter(u => !q || String(u.username || '').toLowerCase().includes(q) || String(u.motto || '').toLowerCase().includes(q))
      .sort((a, b) => a.username.localeCompare(b.username));
  }

  /* ---------------------------------------------------------- mutations */
  async function addFriend(user) {
    const m = me();
    if (!m) throw new Error('Сначала войдите в аккаунт.');
    if (isLive() && Store.addFriend) {
      await Store.addFriend(user.id);
      return true;
    }
    const k = myKey();
    const all = readAll();
    const list = Array.isArray(all[k]) ? all[k] : [];
    if (list.some(f => same(f.id, user.id) || same(f.username, user.username))) return true;
    list.push({ id: user.id, username: user.username, avatar: user.avatar || '🎮', since: new Date().toISOString() });
    all[k] = list;
    writeAll(all);
    return true;
  }

  async function removeFriend(user) {
    if (isLive() && Store.removeFriend) {
      await Store.removeFriend(user.id);
      return true;
    }
    const k = myKey();
    const all = readAll();
    all[k] = (Array.isArray(all[k]) ? all[k] : [])
      .filter(f => !(same(f.id, user.id) || same(f.username, user.username)));
    writeAll(all);
    return true;
  }

  /* ---------------------------------------------------------- UI helpers */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function avatarHtml(a) {
    const v = String(a || '👤');
    if (/^(https?:|data:image\/|assets\/)/i.test(v)) return `<img src="${esc(v)}" alt="" class="w-full h-full object-cover">`;
    return esc(v);
  }
  function roleLabel(role) {
    const r = String(role || '').toUpperCase();
    if (r === 'ADMIN') return 'АДМИН';
    if (r === 'BANNED') return 'БЛОК';
    return 'ИССЛЕДОВАТЕЛЬ';
  }

  function ensureModal() {
    let m = document.getElementById('socialModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'socialModal';
    m.className = 'social-overlay';
    m.innerHTML = `
      <div class="social-win win-outset">
        <div class="social-head">
          <span class="social-title" id="socialTitle">ПЕРСОНАЛ СТАНЦИИ</span>
          <button type="button" class="win-btn social-x" id="socialClose">✕</button>
        </div>
        <div class="social-body" id="socialBody"></div>
        <div class="social-foot" id="socialFoot"></div>
      </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m) close(); });
    m.querySelector('#socialClose').onclick = () => close();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    return m;
  }

  function close() {
    const m = document.getElementById('socialModal');
    if (m) m.classList.remove('open');
  }

  function rowHtml(u) {
    const friend = isFriend(u);
    return `
      <div class="social-row" data-user="${esc(u.username)}">
        <span class="social-av">${avatarHtml(u.avatar)}</span>
        <span class="social-info">
          <b data-no-i18n>${esc(u.username)}</b>
          <i data-no-i18n>${esc(u.motto || roleLabel(u.role))}</i>
        </span>
        <span class="social-acts">
          <a class="win-btn social-btn" href="profile.html?u=${encodeURIComponent(u.username)}">Досье</a>
          <button type="button" class="win-btn social-btn ${friend ? 'social-friend-on' : ''}"
                  data-act="friend" data-id="${esc(u.id)}" data-name="${esc(u.username)}"
                  data-avatar="${esc(u.avatar)}">${friend ? '✓ Друг' : '＋ В друзья'}</button>
        </span>
      </div>`;
  }

  function bindFriendButtons(host, afterChange) {
    host.querySelectorAll('[data-act="friend"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const user = { id: btn.dataset.id, username: btn.dataset.name, avatar: btn.dataset.avatar };
        btn.disabled = true;
        try {
          if (isFriend(user)) await removeFriend(user);
          else await addFriend(user);
          if (window.SFX) SFX.blip();
          afterChange();
        } catch (e) {
          alert(e.message);
        } finally { btn.disabled = false; }
      });
    });
  }

  /* ---------------------------------------------------------- search */
  async function openSearch() {
    const m = ensureModal();
    m.classList.add('open');
    m.querySelector('#socialTitle').textContent = 'ПЕРСОНАЛ СТАНЦИИ // ПОИСК';
    const body = m.querySelector('#socialBody');
    const foot = m.querySelector('#socialFoot');
    foot.innerHTML = `<span class="social-hint" id="socialMode"></span>`;
    body.innerHTML = `
      <div class="social-search">
        <input type="text" id="socialQuery" placeholder="Позывной или девиз — начни печатать" autocomplete="off">
      </div>
      <div id="socialList" class="social-list"><div class="social-empty">Загрузка…</div></div>`;
    m.querySelector('#socialMode').textContent = isLive()
      ? 'LIVE // весь архив'
      : 'DEMO // видны аккаунты этого браузера и демо-сотрудники';

    const input = m.querySelector('#socialQuery');
    const list = m.querySelector('#socialList');

    const paint = async () => {
      const users = await directory(input.value);
      if (!users.length) {
        list.innerHTML = `<div class="social-empty">Никого не найдено${input.value ? ' по запросу «' + esc(input.value) + '»' : ''}.</div>`;
        return;
      }
      list.innerHTML = users.map(rowHtml).join('');
      bindFriendButtons(list, paint);
    };

    let timer = null;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(paint, 160);
    });
    input.focus();
    await paint();
  }

  /* ---------------------------------------------------------- friends */
  async function openFriends() {
    const m = ensureModal();
    m.classList.add('open');
    m.querySelector('#socialTitle').textContent = 'МОИ ДРУЗЬЯ';
    const body = m.querySelector('#socialBody');
    const foot = m.querySelector('#socialFoot');
    const paint = async () => {
      let list = friendsList();
      if (isLive() && Store.myFriends) {
        list = await Store.myFriends().catch(() => []);
      }
      body.innerHTML = list.length
        ? `<div class="social-list">${list.map(rowHtml).join('')}</div>`
        : `<div class="social-empty">Пока никого. Открой «Поиск сотрудников» и добавь коллег.</div>`;
      bindFriendButtons(body, paint);
      const n = list.length;
      foot.innerHTML = `<span class="social-hint">друзей: ${n}</span>
        <button type="button" class="win-btn" id="socialFind">🔍 Найти сотрудника</button>`;
      const f = foot.querySelector('#socialFind');
      if (f) f.onclick = () => openSearch();
    };
    await paint();
  }

  function rowsHtml(list) { return (list || []).map(rowHtml).join(''); }

  window.Social = {
    openSearch, openFriends, close, rowsHtml, bindFriendButtons,
    friendsList, isFriend, addFriend, removeFriend, directory
  };
})();
