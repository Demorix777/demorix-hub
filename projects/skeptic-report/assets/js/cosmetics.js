/* ============================================================
   COSMETICS — фоны-награды, библиотека, ивенты, обмен.
   Хранение: demo — localStorage (ключи aso_cosmetics_v1 / aso_events_v1),
   привязано к id аккаунта из ASO_ACCOUNTS (или Store.profile в live).

   Фон = CSS-градиент/паттерн или картинка. Выдаётся админом, за ивент
   или через обмен. Надетый фон красит шапку профиля, «на витрину» —
   добавляет карточку в витрину личного дела.
   ============================================================ */
(function () {
  const INV_KEY = 'aso_cosmetics_v1';
  const EV_KEY = 'aso_events_v1';
  const MAX_PINNED = 3;

  // ------------------------------------------------------------- каталог фонов
  const BACKGROUNDS = [
    {
      id: 'concrete', title: 'Бетон станции', rarity: 'common', kind: 'css',
      css: 'linear-gradient(135deg,#2a2f26 0%,#4a5040 60%,#6b7364 100%)'
    },
    {
      id: 'static', title: 'Помехи в эфире', rarity: 'common', kind: 'css',
      css: 'repeating-linear-gradient(0deg,#151a12 0 2px,#232b1e 2px 4px), radial-gradient(circle at 30% 30%, rgba(123,216,143,.25), transparent 60%)'
    },
    {
      id: 'void', title: 'Пустота', rarity: 'rare', kind: 'css',
      css: 'linear-gradient(135deg,#05060a 0%,#1a2233 60%,#2c3f5a 100%)'
    },
    {
      id: 'mesa', title: 'Чёрная Меза', rarity: 'rare', kind: 'css',
      css: 'linear-gradient(135deg,#3a1f00 0%,#8a4a00 70%,#c07a00 100%)'
    },
    {
      id: 'zone', title: 'Зона', rarity: 'rare', kind: 'css',
      css: 'linear-gradient(135deg,#151d12 0%,#2f3d25 60%,#5a6b3a 100%)'
    },
    {
      id: 'lethal', title: 'Квота', rarity: 'epic', kind: 'css',
      css: 'linear-gradient(135deg,#2a0000 0%,#5c0e0e 60%,#8a1a1a 100%)'
    },
    {
      id: 'starfield', title: 'Звёздное небо', rarity: 'legendary', kind: 'image',
      css: 'url("assets/img/starfield.jpg")'
    },
    {
      id: 'ariral', title: 'Арирал', rarity: 'legendary', kind: 'image',
      css: 'url("assets/img/games/ariral-2.webp")'
    },
    {
      id: 'kerfus', title: 'Керфус на смене', rarity: 'epic', kind: 'css',
      css: 'radial-gradient(circle at 50% 38%, #7bd88f 0%, #1d5c36 46%, #0b0f0a 100%)'
    }
  ];

  const RARITY = {
    common:    { label: 'обычный',   cls: 'bg-slate-300 text-slate-900' },
    rare:      { label: 'редкий',    cls: 'bg-sky-800 text-white' },
    epic:      { label: 'эпический', cls: 'bg-violet-900 text-violet-100' },
    legendary: { label: 'легендарный', cls: 'bg-amber-600 text-black' }
  };

  const bgById = id => BACKGROUNDS.find(b => b.id === id) || null;

  function bgStyle(bg) {
    if (!bg) return '';
    return bg.kind === 'image'
      ? `background-image:${bg.css};background-size:cover;background-position:center;`
      : `background:${bg.css};`;
  }

  // ------------------------------------------------------------- storage
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const v = raw ? JSON.parse(raw) : null;
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function readInv() {
    const all = readJSON(INV_KEY, {});
    return (all && typeof all === 'object') ? all : {};
  }

  function writeInv(all) { writeJSON(INV_KEY, all); }

  function liveUserId() {
    try {
      if (window.Store && Store.isLive && Store.userId) return String(Store.userId);
      if (window.ASO_ACCOUNTS) {
        const s = ASO_ACCOUNTS.session();
        if (s) return String(s.id);
      }
    } catch (e) {}
    return '';
  }

  function currentUserName() {
    try {
      if (window.Store && Store.isLive && Store.profile) return Store.profile.username;
      if (window.ASO_ACCOUNTS) {
        const s = ASO_ACCOUNTS.session();
        if (s) return s.username;
      }
    } catch (e) {}
    return '';
  }

  function isAdmin() {
    try {
      if (window.Store && Store.isLive && Store.profile) {
        return String(Store.profile.role || '').toUpperCase() === 'ADMIN';
      }
      if (window.ASO_ACCOUNTS) {
        const s = ASO_ACCOUNTS.session();
        return String(s && s.role || '').toUpperCase() === 'ADMIN';
      }
    } catch (e) {}
    return false;
  }

  function invFor(userId) {
    if (!userId) return { owned: [], equipped: '', pinned: [], history: [] };
    const all = readInv();
    const rec = all[userId] || {};
    return {
      owned: Array.isArray(rec.owned) ? rec.owned : [],
      equipped: rec.equipped || '',
      pinned: Array.isArray(rec.pinned) ? rec.pinned : [],
      history: Array.isArray(rec.history) ? rec.history : []
    };
  }

  function saveInvFor(userId, inv) {
    if (!userId) return;
    const all = readInv();
    all[userId] = inv;
    writeInv(all);
  }

  function ensureStarter(userId) {
    if (!userId) return;
    const inv = invFor(userId);
    if (!inv.owned.length) {
      inv.owned = ['concrete', 'static', 'void'];
      inv.equipped = inv.equipped || 'void';
      inv.history.push({ at: Date.now(), action: 'starter', bg: 'void' });
      saveInvFor(userId, inv);
    }
  }

  // ------------------------------------------------------------- API: фон
  function inventory() {
    const uid = liveUserId();
    ensureStarter(uid);
    return invFor(uid);
  }

  function ownedBackgrounds() {
    const inv = inventory();
    return inv.owned.map(bgById).filter(Boolean);
  }

  function equippedBackground() {
    const inv = inventory();
    return bgById(inv.equipped) || null;
  }

  function equip(bgId) {
    const uid = liveUserId();
    if (!uid) throw new Error('Сначала войдите в аккаунт.');
    const inv = invFor(uid);
    if (!inv.owned.includes(bgId)) throw new Error('Этот фон ещё не получен.');
    inv.equipped = bgId;
    saveInvFor(uid, inv);
    // Дублируем в аккаунт: так фон видно и на чужом профиле (demo).
    try {
      if (window.ASO_ACCOUNTS && ASO_ACCOUNTS.readAccounts) {
        const list = ASO_ACCOUNTS.readAccounts();
        const acc = list.find(a => String(a.id) === String(uid));
        if (acc) {
          acc.background = bgId;
          localStorage.setItem('aso_accounts_v2', JSON.stringify(list));
        }
      }
    } catch (e) {}
    return bgById(bgId);
  }

  function togglePin(bgId) {
    const uid = liveUserId();
    if (!uid) throw new Error('Сначала войдите в аккаунт.');
    const inv = invFor(uid);
    if (!inv.owned.includes(bgId)) throw new Error('Этот фон ещё не получен.');
    const i = inv.pinned.indexOf(bgId);
    if (i >= 0) inv.pinned.splice(i, 1);
    else {
      if (inv.pinned.length >= MAX_PINNED) throw new Error(`На витрину можно повесить не больше ${MAX_PINNED} фонов.`);
      inv.pinned.push(bgId);
    }
    saveInvFor(uid, inv);
    return inv.pinned.slice();
  }

  function pinnedBackgrounds() {
    return inventory().pinned.map(bgById).filter(Boolean);
  }

  function grant(username, bgId, opts = {}) {
    const bg = bgById(bgId);
    if (!bg) throw new Error('Неизвестный фон.');
    const acc = (window.ASO_ACCOUNTS ? ASO_ACCOUNTS.readAccounts() : [])
      .find(a => String(a.username).toLowerCase() === String(username || '').trim().toLowerCase());
    if (!acc) throw new Error('Аккаунт с таким позывным не найден.');
    const inv = invFor(acc.id);
    if (!inv.owned.includes(bgId)) {
      inv.owned.push(bgId);
      inv.history.push({ at: Date.now(), action: opts.reason || 'grant', bg: bgId, by: currentUserName() });
      saveInvFor(acc.id, inv);
    }
    return bg;
  }

  function gift(bgId, toUsername) {
    const uid = liveUserId();
    if (!uid) throw new Error('Сначала войдите в аккаунт.');
    const target = (window.ASO_ACCOUNTS ? ASO_ACCOUNTS.readAccounts() : [])
      .find(a => String(a.username).toLowerCase() === String(toUsername || '').trim().toLowerCase());
    if (!target) throw new Error('Аккаунт получателя не найден.');
    if (String(target.id) === String(uid)) throw new Error('Себе передавать смысла нет.');
    const inv = invFor(uid);
    if (!inv.owned.includes(bgId)) throw new Error('У вас нет этого фона.');
    if (inv.equipped === bgId) throw new Error('Сначала снимите фон с профиля, потом передавайте.');
    inv.owned = inv.owned.filter(x => x !== bgId);
    inv.pinned = inv.pinned.filter(x => x !== bgId);
    inv.history.push({ at: Date.now(), action: 'gift-out', bg: bgId, to: target.username });
    saveInvFor(uid, inv);

    const tinv = invFor(target.id);
    if (!tinv.owned.includes(bgId)) tinv.owned.push(bgId);
    tinv.history.push({ at: Date.now(), action: 'gift-in', bg: bgId, from: currentUserName() });
    saveInvFor(target.id, tinv);
    return target.username;
  }

  // ------------------------------------------------------------- ивенты
  const DEFAULT_EVENTS = [{
    id: 'ev-best-report',
    title: 'Лучший отчёт месяца',
    desc: 'Смена выбирает самый убедительный скептический разбор. Приз — фон «Звёздное небо».',
    prize: 'starfield',
    status: 'open',
    createdBy: 'СТАНЦИЯ',
    createdAt: Date.now(),
    entries: []
  }, {
    id: 'ev-ariral',
    title: 'Арирал на связи',
    desc: 'Поймай сигнал и опиши его в отчёте. Приз — фон «Арирал».',
    prize: 'ariral',
    status: 'open',
    createdBy: 'СТАНЦИЯ',
    createdAt: Date.now(),
    entries: []
  }];

  function readEvents() {
    const list = readJSON(EV_KEY, null);
    if (!Array.isArray(list) || !list.length) {
      writeJSON(EV_KEY, DEFAULT_EVENTS);
      return JSON.parse(JSON.stringify(DEFAULT_EVENTS));
    }
    return list;
  }

  function writeEvents(list) { writeJSON(EV_KEY, list); }

  function joinEvent(eventId, reportId, note) {
    const uid = liveUserId();
    if (!uid) throw new Error('Сначала войдите в аккаунт.');
    const events = readEvents();
    const ev = events.find(e => e.id === eventId);
    if (!ev) throw new Error('Ивент не найден.');
    if (ev.status !== 'open') throw new Error('Ивент уже закрыт.');
    if ((ev.entries || []).some(x => String(x.userId) === String(uid))) {
      throw new Error('Вы уже участвуете в этом ивенте.');
    }
    ev.entries = ev.entries || [];
    ev.entries.push({
      userId: uid,
      username: currentUserName(),
      reportId: reportId || '',
      note: String(note || '').slice(0, 160),
      at: Date.now()
    });
    writeEvents(events);
    return ev;
  }

  function finishEvent(eventId, winnerUsername) {
    if (!isAdmin()) throw new Error('Только админ может закрыть ивент.');
    const events = readEvents();
    const ev = events.find(e => e.id === eventId);
    if (!ev) throw new Error('Ивент не найден.');
    const winner = (ev.entries || []).find(x => String(x.username).toLowerCase() === String(winnerUsername || '').toLowerCase());
    if (!winner) throw new Error('Победитель не найден среди участников.');
    ev.status = 'closed';
    ev.winner = winner.username;
    ev.finishedAt = Date.now();
    writeEvents(events);
    grant(winner.username, ev.prize, { reason: 'event-prize' });
    return ev;
  }

  function createEvent({ title, desc, prize }) {
    if (!isAdmin()) throw new Error('Только админ может создавать ивенты.');
    const t = String(title || '').trim();
    if (t.length < 3) throw new Error('Название ивента слишком короткое.');
    if (!bgById(prize)) throw new Error('Выберите фон-приз.');
    const events = readEvents();
    const ev = {
      id: 'ev-' + Date.now().toString(36),
      title: t.slice(0, 80),
      desc: String(desc || '').slice(0, 240),
      prize,
      status: 'open',
      createdBy: currentUserName() || 'ADMIN',
      createdAt: Date.now(),
      entries: []
    };
    events.unshift(ev);
    writeEvents(events);
    return ev;
  }

  // ------------------------------------------------------------- helpers UI
  // Для <option> DOM-перевод не работает на составные подписи — переводим на месте.
  const tr = s => (window.t ? window.t(s) : s);

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function rarityBadge(r) {
    const x = RARITY[r] || RARITY.common;
    return `<span class="rank-badge ${x.cls}">${esc(x.label)}</span>`;
  }

  function bgCard(bg, opts = {}) {
    const owned = opts.owned;
    const equipped = opts.equipped;
    return `
      <div class="border border-slate-400 bg-white p-1.5 flex flex-col gap-1">
        <div class="h-16 border border-slate-600 relative" style="${bgStyle(bg)}">
          ${equipped ? '<span class="absolute top-0 right-0 text-[8px] bg-emerald-700 text-white px-1 font-mono">НА ПРОФИЛЕ</span>' : ''}
        </div>
        <div class="flex items-center justify-between gap-1">
          <span class="font-bold text-[11px]">${esc(bg.title)}</span>
          ${rarityBadge(bg.rarity)}
        </div>
        <div class="flex flex-wrap gap-1">
          ${owned
            ? `<button type="button" class="win-btn text-[10px] px-1.5 py-0.5 font-bold ${equipped ? 'text-emerald-900' : ''}" onclick="Cosmetics.equipUI('${bg.id}')">${equipped ? 'Надет' : 'Использовать'}</button>
               <button type="button" class="win-btn text-[10px] px-1.5 py-0.5" onclick="Cosmetics.pinUI('${bg.id}')">${opts.pinned ? '★ на витрине' : '☆ на витрину'}</button>
               <button type="button" class="win-btn text-[10px] px-1.5 py-0.5 text-red-800" onclick="Cosmetics.giftUI('${bg.id}')">Передать</button>`
            : `<span class="text-[10px] text-slate-500 font-mono">не получен — спросите админа или выиграйте в ивенте</span>`}
        </div>
      </div>`;
  }

  // ------------------------------------------------------------- UI: библиотека
  function modalShell(id, title, bodyHtml) {
    let el = document.getElementById(id);
    if (el) el.remove();
    el = document.createElement('div');
    el.id = id;
    el.className = 'fixed inset-0 bg-black/75 z-[70] flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
    el.innerHTML = `
      <div class="win-outset bg-[#c3c6bd] max-w-3xl w-full p-1 text-xs max-h-[92vh] flex flex-col">
        <div class="title-bar-active px-2 py-1 flex justify-between items-center font-bold text-xs select-none">
          <span>${esc(title)}</span>
          <button type="button" class="w-4 h-4 win-btn flex items-center justify-center text-[10px] font-bold text-black leading-none" onclick="document.getElementById('${id}').remove()">✕</button>
        </div>
        <div class="p-3 overflow-y-auto space-y-3">${bodyHtml}</div>
      </div>`;
    document.body.appendChild(el);
    if (window.SFX) SFX.blip();
    return el;
  }

  function openLibrary() {
    const uid = liveUserId();
    if (!uid) {
      if (window.openProfileModal) openProfileModal();
      if (window.authMsg) authMsg('Войдите в аккаунт, чтобы открыть библиотеку фонов.');
      return;
    }
    renderLibrary();
  }

  function renderLibrary() {
    const inv = inventory();
    const equipped = inv.equipped;
    const user = currentUserName();

    const ownedCards = BACKGROUNDS.filter(b => inv.owned.includes(b.id))
      .map(b => bgCard(b, { owned: true, equipped: b.id === equipped, pinned: inv.pinned.includes(b.id) })).join('');

    const lockedCards = BACKGROUNDS.filter(b => !inv.owned.includes(b.id))
      .map(b => bgCard(b, { owned: false })).join('');

    const body = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="font-bold text-slate-900">Библиотека фонов: <span class="font-mono">${esc(user)}</span></div>
        <div class="text-[10px] text-slate-600 font-mono">получено ${inv.owned.length} / ${BACKGROUNDS.length}</div>
      </div>
      <div class="text-[10px] text-slate-600">Фон можно надеть на профиль (шапка личного дела) или повесить на витрину — до ${MAX_PINNED} штук. Фоны выдаёт админ, они падают за ивенты или передаются другому сотруднику.</div>
      <div class="border-t border-slate-400 pt-2">
        <div class="font-bold text-[11px] uppercase mb-1">Полученные</div>
        <div class="grid gap-2 sm:grid-cols-3">${ownedCards || '<div class="text-slate-500 italic">Пока пусто.</div>'}</div>
      </div>
      <div class="border-t border-slate-400 pt-2">
        <div class="font-bold text-[11px] uppercase mb-1">Ещё не получены</div>
        <div class="grid gap-2 sm:grid-cols-3">${lockedCards || '<div class="text-slate-500 italic">Все фоны собраны.</div>'}</div>
      </div>
      <div class="flex flex-wrap gap-2 justify-between border-t border-slate-400 pt-2">
        <button type="button" class="win-btn font-bold" onclick="Cosmetics.openEvents()">Ивенты и призы</button>
        <button type="button" class="win-btn" onclick="Cosmetics.openLibrary()">Обновить</button>
      </div>`;
    modalShell('cosmeticsLibrary', 'БИБЛИОТЕКА ФОНОВ // ЛИЧНАЯ КОЛЛЕКЦИЯ', body);
  }

  function refreshOpenModals() {
    if (document.getElementById('cosmeticsLibrary')) renderLibrary();
    if (document.getElementById('cosmeticsEvents')) renderEvents();
  }

  function equipUI(bgId) {
    try {
      equip(bgId);
      if (window.SFX) SFX.signal();
      refreshOpenModals();
      if (window.updateAccountBgUI) window.updateAccountBgUI();
      if (window.profileRefresh) window.profileRefresh();
      if (window.toast) toast('Фон надет на профиль.');
    } catch (e) { alert(e.message); }
  }

  function pinUI(bgId) {
    try {
      togglePin(bgId);
      if (window.SFX) SFX.blip();
      refreshOpenModals();
    } catch (e) { alert(e.message); }
  }

  function giftUI(bgId) {
    const to = prompt('Кому передать фон? Введите позывной получателя:');
    if (!to) return;
    try {
      const name = gift(bgId, to);
      if (window.SFX) SFX.blip();
      refreshOpenModals();
      alert(`Фон передан сотруднику ${name}.`);
    } catch (e) { alert(e.message); }
  }

  // ------------------------------------------------------------- UI: ивенты
  function openEvents() {
    renderEvents();
  }

  function renderEvents() {
    const events = readEvents();
    const me = currentUserName();
    const admin = isAdmin();
    const reports = (window.reports || []).filter(r => String(r.author || '').toLowerCase() === String(me).toLowerCase());

    const adminCreate = admin ? `
      <div class="border-2 border-slate-500 p-2 bg-[#dfe3d8] space-y-1">
        <div class="font-bold text-[11px] uppercase">Новый ивент (админ)</div>
        <div class="flex flex-wrap gap-1">
          <input id="evTitle" placeholder="Название ивента" maxlength="80" class="win-inset p-1 bg-white text-[11px] flex-1 min-w-[150px]">
          <select id="evPrize" class="win-inset p-1 bg-white text-[11px]">
            ${BACKGROUNDS.map(b => `<option value="${b.id}">${esc(tr(b.title))} (${esc(tr((RARITY[b.rarity] || RARITY.common).label))})</option>`).join('')}
          </select>
        </div>
        <input id="evDesc" placeholder="Условия / описание" maxlength="240" class="win-inset p-1 bg-white text-[11px] w-full">
        <button type="button" class="win-btn font-bold text-emerald-900" onclick="Cosmetics.createEventUI()">Создать ивент</button>
      </div>` : '';

    const cards = events.map(ev => {
      const prize = bgById(ev.prize);
      const joined = (ev.entries || []).some(x => String(x.username).toLowerCase() === String(me).toLowerCase());
      const winnerIsMe = ev.winner && String(ev.winner).toLowerCase() === String(me).toLowerCase();
      const adminFinish = admin && ev.status === 'open' && (ev.entries || []).length
        ? `<div class="flex flex-wrap gap-1 items-center border-t border-slate-300 pt-1">
             <span class="text-[10px] font-mono">Закрыть и выдать приз:</span>
             <select id="evWinner-${ev.id}" class="win-inset p-0.5 bg-white text-[10px]">
               ${(ev.entries || []).map(x => `<option value="${esc(x.username)}">${esc(x.username)}${x.reportId ? ' — ' + esc(x.reportId) : ''}</option>`).join('')}
             </select>
             <button type="button" class="win-btn text-[10px] px-1.5 py-0.5 font-bold" onclick="Cosmetics.finishUI('${ev.id}')">Завершить</button>
           </div>` : '';

      const joinForm = ev.status === 'open' && !joined ? `
        <div class="border-t border-slate-300 pt-1 space-y-1">
          <div class="text-[10px] text-slate-600">Заявка: выберите свой отчёт (или оставьте пустым и напишите заметку).</div>
          <div class="flex flex-wrap gap-1">
            <select id="evReport-${ev.id}" class="win-inset p-0.5 bg-white text-[10px] flex-1 min-w-[140px]">
              <option value="">— без отчёта —</option>
              ${reports.map(r => `<option value="${esc(r.id)}">${esc(r.title).slice(0, 46)}</option>`).join('')}
            </select>
            <input id="evNote-${ev.id}" maxlength="160" placeholder="комментарий" class="win-inset p-0.5 bg-white text-[10px] flex-1 min-w-[120px]">
            <button type="button" class="win-btn text-[10px] px-1.5 py-0.5 font-bold text-emerald-900" onclick="Cosmetics.joinUI('${ev.id}')">Участвовать</button>
          </div>
        </div>` : (joined ? '<div class="text-[10px] font-bold text-emerald-800 border-t border-slate-300 pt-1">Вы участвуете.</div>' : '');

      return `
        <div class="border border-slate-400 bg-white p-2 space-y-1">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div class="font-bold text-sm">${esc(ev.title)}</div>
              <div class="text-[11px] text-slate-700">${esc(ev.desc || '')}</div>
              <div class="text-[10px] text-slate-500 font-mono mt-0.5">
                <span>${ev.status === 'open' ? 'ИДЁТ' : 'ЗАВЕРШЁН'}</span> • <span>участников:</span> <span>${(ev.entries || []).length}</span>
                ${ev.winner ? ' • ' + 'победитель: ' + esc(ev.winner) : ''}
              </div>
            </div>
            <div class="w-28 shrink-0">
              <div class="h-12 border border-slate-600" style="${bgStyle(prize)}"></div>
              <div class="text-[9px] text-center font-mono mt-0.5"><span>ПРИЗ:</span> <span>${esc(prize ? prize.title : ev.prize)}</span></div>
            </div>
          </div>
          ${winnerIsMe ? '<div class="text-[11px] font-bold text-amber-800">Приз ваш — фон уже в библиотеке.</div>' : ''}
          ${joinForm}
          ${adminFinish}
          ${admin && ev.status === 'open' ? `<div class="text-[9px] text-slate-500 font-mono">участники: ${(ev.entries || []).map(x => esc(x.username)).join(', ') || '—'}</div>` : ''}
        </div>`;
    }).join('');

    const body = `
      <div class="text-[10px] text-slate-600">Ивенты станции: заявка — голосование/выбор админа — приз-фон. Полученные фоны живут в библиотеке, их можно надеть, повесить на витрину или передать коллеге.</div>
      ${adminCreate}
      <div class="grid gap-2">${cards || '<div class="text-slate-500 italic">Ивентов пока нет.</div>'}</div>
      <div class="flex flex-wrap gap-2 justify-between border-t border-slate-400 pt-2">
        <button type="button" class="win-btn font-bold" onclick="Cosmetics.openLibrary()">Библиотека фонов</button>
        <button type="button" class="win-btn" onclick="Cosmetics.openEvents()">Обновить</button>
      </div>`;
    modalShell('cosmeticsEvents', 'ИВЕНТЫ СТАНЦИИ // НАГРАДЫ И ОБМЕН', body);
  }

  function joinUI(eventId) {
    const rep = (document.getElementById('evReport-' + eventId) || {}).value || '';
    const note = (document.getElementById('evNote-' + eventId) || {}).value || '';
    try {
      joinEvent(eventId, rep, note);
      if (window.SFX) SFX.signal();
      renderEvents();
    } catch (e) { alert(e.message); }
  }

  function finishUI(eventId) {
    const sel = document.getElementById('evWinner-' + eventId);
    if (!sel) return;
    try {
      const ev = finishEvent(eventId, sel.value);
      if (window.SFX) SFX.unlock();
      renderEvents();
      alert(`Ивент завершён. Приз «${ev.prize}» выдан: ${ev.winner}.`);
    } catch (e) { alert(e.message); }
  }

  function createEventUI() {
    try {
      createEvent({
        title: (document.getElementById('evTitle') || {}).value,
        desc: (document.getElementById('evDesc') || {}).value,
        prize: (document.getElementById('evPrize') || {}).value
      });
      if (window.SFX) SFX.unlock();
      renderEvents();
    } catch (e) { alert(e.message); }
  }

  // ------------------------------------------------------------- админ-панель
  // Возвращает HTML для вкладки «Фоны и ивенты» в admin.html.
  function adminHtml() {
    const accounts = (window.ASO_ACCOUNTS ? ASO_ACCOUNTS.readAccounts() : [])
      .map(a => ({ username: a.username, role: a.role || 'RESEARCHER' }));
    const users = accounts.length ? accounts : [{ username: '— нет локальных аккаунтов —', role: '' }];
    return `
      <div class="border border-slate-400 bg-[#f0ede4] p-2 mb-3">
        <div class="font-bold mb-1">Выдать фон сотруднику</div>
        <div class="text-[10px] text-slate-600 mb-1.5 font-mono">
          Фон появится в его библиотеке. В live-режиме список придёт из базы (пока — локальные аккаунты).
        </div>
        <div class="flex flex-wrap gap-1 items-center">
          <select id="grantUser" class="win-inset p-1 bg-white text-[11px]">
            ${users.map(u => `<option value="${esc(u.username)}">${esc(u.username)}${u.role ? ' • ' + esc(u.role) : ''}</option>`).join('')}
          </select>
          <select id="grantBg" class="win-inset p-1 bg-white text-[11px]">
            ${BACKGROUNDS.map(b => `<option value="${b.id}">${esc(tr(b.title))} (${esc(tr((RARITY[b.rarity] || RARITY.common).label))})</option>`).join('')}
          </select>
          <button type="button" class="win-btn px-2 py-0.5 text-emerald-900 font-bold" onclick="Cosmetics.grantUI()">Выдать</button>
        </div>
      </div>
      <div class="border border-slate-400 bg-[#f0ede4] p-2 mb-3">
        <div class="font-bold mb-1">Ивенты</div>
        <div class="text-[10px] text-slate-600 mb-1.5 font-mono">Создание и закрытие с выдачей приза — в окне ивентов.</div>
        <button type="button" class="win-btn px-2 py-0.5 font-bold" onclick="Cosmetics.openEvents()">Открыть ивенты</button>
      </div>
      <table class="w-full border-collapse text-[11px]">
        <thead><tr class="bg-[#e2dcce] text-[10px] uppercase font-mono text-slate-700">
          <th class="text-left p-1.5 border border-slate-300">Фон</th>
          <th class="text-left p-1.5 border border-slate-300">Редкость</th>
          <th class="text-left p-1.5 border border-slate-300">Как получить</th>
        </tr></thead>
        <tbody>
          ${BACKGROUNDS.map(b => `
            <tr class="border-b border-slate-200">
              <td class="p-1.5"><div class="flex items-center gap-2">
                <span class="inline-block w-10 h-6 border border-slate-500" style="${bgStyle(b)}"></span>
                <span class="font-bold">${esc(b.title)}</span>
              </div></td>
              <td class="p-1.5">${rarityBadge(b.rarity)}</td>
              <td class="p-1.5 text-slate-600">выдача админом, ивент или обмен</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function grantUI() {
    const user = (document.getElementById('grantUser') || {}).value;
    const bg = (document.getElementById('grantBg') || {}).value;
    try {
      const b = grant(user, bg, { reason: 'admin-grant' });
      if (window.toast) toast(`Фон «${b.title}» выдан: ${user}`);
      else alert(`Фон «${b.title}» выдан: ${user}`);
    } catch (e) {
      if (window.toast) toast(e.message, false); else alert(e.message);
    }
  }

  // ------------------------------------------------------------- секретная вкладка
  function openSecretTab() {
    const body = `
      <div class="text-center py-4 font-mono">
        <div class="text-[10px] tracking-[.3em] text-slate-600 mb-2">TSR://CORE // SEALED SECTION</div>
        <div class="text-lg font-bold text-slate-900 mb-2">СЕКРЕТНЫЙ СЕКТОР</div>
        <p class="text-[11px] text-slate-700 max-w-md mx-auto">
          Доступ выдан. Внутри будет игра, которую придумывает оператор станции.
          Пока здесь только пустой слот и журнал доступа.
        </p>
        <div class="mt-3 inline-block bg-black text-[#9ef7a6] px-3 py-2 text-[10px] text-left">
          > слот игры ......... ПУСТ<br>
          > автор ............. DEMORIX777<br>
          > статус ............ В РАЗРАБОТКЕ
        </div>
      </div>`;
    modalShell('cosmeticsSecret', 'СЕКРЕТНЫЙ СЕКТОР // ДОСТУП ПО КОДУ', body);
  }

  window.Cosmetics = {
    BACKGROUNDS, RARITY, bgById, bgStyle, rarityBadge,
    inventory, ownedBackgrounds, equippedBackground, pinnedBackgrounds,
    equip, togglePin, grant, gift,
    readEvents, joinEvent, finishEvent, createEvent,
    openLibrary, openEvents, openSecretTab,
    equipUI, pinUI, giftUI, joinUI, finishUI, createEventUI, grantUI,
    adminHtml,
    currentUserName, liveUserId, isAdmin
  };
})();
