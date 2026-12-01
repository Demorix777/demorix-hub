/**
 * Админка архива: модерация отчётов, заявки на игры, пользователи.
 * Работает целиком на клиенте + RLS: отдельный сервер не нужен.
 * В DEMO MODE показывает предпросмотр на локальных данных (изменения не сохраняются).
 */
(function () {
  const A = {
    reports: [],
    users: [],
    proposals: [],
    universes: [],
    drafts: [],
    proposalEmoji: {},   // id заявки -> иконка, выбранная админом до одобрения
    tab: 'pending',
    demo: false,
    busy: false
  };

  const $ = id => document.getElementById(id);

  // Набор иконок для игр. Тот же список лежит в index.html (форма заявки);
  // здесь он нужен, чтобы админ мог поменять иконку до/после одобрения.
  const GAME_ICONS = ['🎮', '🛰', '⚛', '☣', '🌫', '🧩', '👁', '🕳', '🚪', '🧪',
    '🌑', '🏭', '🗿', '🔦', '📼', '🧬', '🛸', '🪐', '⚰', '🩸'];

  const isImgIcon = v => /^data:image\//i.test(String(v || '')) || /^https?:\/\//i.test(String(v || ''));

  const iconOptions = selected => {
    const img = isImgIcon(selected)
      ? `<option value="${esc(selected)}" selected>🖼 картинка</option>`
      : '';
    return img + GAME_ICONS.map(e => `<option value="${e}"${e === selected ? ' selected' : ''}>${e}</option>`).join('');
  };

  const iconPreview = value => isImgIcon(value)
    ? `<img src="${esc(value)}" alt="" class="univ-img">`
    : esc(value || '📁');

  // Файл картинки -> квадратный data URL (иконка 96x96).
  function iconFileToDataUrl(file, maxSide = 96) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Файл не выбран.'));
      if (!/^image\//.test(file.type)) return reject(new Error('Нужна картинка: png, jpg, webp или gif.'));
      if (file.size > 2 * 1024 * 1024) return reject(new Error('Картинка больше 2 МБ.'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Не удалось прочитать файл.'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Файл не похож на картинку.'));
        img.onload = () => {
          const side = Math.min(maxSide, Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = side; c.height = side;
          const ctx = c.getContext('2d');
          const sc = Math.min(side / img.width, side / img.height);
          const w = Math.round(img.width * sc), h = Math.round(img.height * sc);
          ctx.drawImage(img, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
          resolve(c.toDataURL('image/png'));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  async function uploadGameIcon(slug, file) {
    try {
      const dataUrl = await iconFileToDataUrl(file);
      await setGameIcon(slug, dataUrl);
    } catch (e) {
      toast(e.message, false);
    }
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const fmt = iso => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const EMPTY = text => `<div class="text-slate-500 italic font-console py-6 text-center">${esc(text)}</div>`;

  // Иконка + название игры по slug — чтобы в таблицах не было непонятного «votv».
  function universeOf(slug) {
    return A.universes.find(u => u.slug === slug) || null;
  }

  function uniBadge(slug) {
    const u = universeOf(slug);
    const icon = u ? (u.emoji || '📁') : '📁';
    const title = u ? u.title : String(slug || '');
    return `<span title="${esc(title)}">${esc(icon)}</span>
            <span class="text-[10px] uppercase text-slate-700">${esc(title)}</span>`;
  }

  // ------------------------------------------------------------------ ui utils
  function toast(text, ok = true) {
    const el = $('adminToast');
    if (!el) return;
    el.innerText = text;
    el.className = ok
      ? 'mb-2 text-[11px] font-bold px-2 py-1 border bg-emerald-100 border-emerald-500 text-emerald-900'
      : 'mb-2 text-[11px] font-bold px-2 py-1 border bg-red-100 border-red-500 text-red-900';
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 4000);
  }
  // Косметика (cosmetics.js) вызывает window.toast — отдаём ей панельный тост.
  window.toast = toast;

  function showGate(title, text, actionsHtml) {
    $('adminGate').classList.remove('hidden');
    $('adminApp').classList.add('hidden');
    $('gateTitle').innerText = title;
    $('gateText').innerHTML = text;
    $('gateActions').innerHTML = actionsHtml || '';
  }

  function showApp() {
    $('adminGate').classList.add('hidden');
    $('adminApp').classList.remove('hidden');
  }

  // --------------------------------------------------------------------- data
  async function loadDemoData() {
    const seed = await Store.loadReports();
    seed.forEach((r, i) => {
      r.isApproved = i >= 2;
      r.rejected = i === 1;
      r.moderationNote = i === 1 ? 'Демо-пример: недостаточно фотодокументов и нет подписи.' : '';
      if (!r.createdAt) r.createdAt = new Date(Date.now() - (seed.length - i) * 86400000).toISOString();
    });
    A.reports = seed;
    A.universes = JSON.parse(JSON.stringify(window.BUILTIN_UNIVERSES || []));
    A.users = [
      { id: 'demo-admin', username: 'Demor1313', role: 'admin', bio: 'полевой оператор', created_at: '2026-01-15T10:00:00Z' },
      { id: 'demo-1', username: 'Артур Грешный', role: 'researcher', bio: 'скептик с фонарём', created_at: '2026-02-02T10:00:00Z' },
      { id: 'demo-2', username: 'Гость-221', role: 'researcher', bio: '', created_at: '2026-03-11T10:00:00Z' }
    ];
    A.drafts = [{
      id: 'demo-draft-1',
      slug: 'demo-draft-chernovik',
      title: 'ЧЕРНОВИК: показания свидетеля из сектора C',
      excerpt: 'Демонстрационная статья, которую сотрудник прислал на модерацию.',
      body_md: 'Текст черновика для демонстрации очереди модерации статей.',
      author: 'Артур Грешный',
      created_at: new Date().toISOString()
    }];
    A.proposals = [{
      id: 'demo-proposal-1',
      game: 'Signalis',
      sector: 'Объект 23',
      emoji: '🌑',
      reason: 'Холодная космическая станция, андроиды и расхождение реальности с журналами — идеальный материал для скептического разбора.',
      status: 'pending',
      author: 'Гость-221',
      createdAt: new Date().toISOString()
    }];
  }

  async function loadLiveData() {
    const [reports, proposals, users, universes, drafts] = await Promise.all([
      Store.loadReports(),
      Store.loadProposals(),
      Store.loadUsers(),
      Store.loadUniverses(),
      Store.articleQueue().catch(() => [])
    ]);
    A.reports = reports;
    A.proposals = proposals;
    A.users = users;
    A.universes = universes || [];
    A.drafts = drafts || [];
  }

  async function refreshAdmin() {
    if (A.busy) return;
    A.busy = true;
    try {
      if (A.demo) await loadDemoData();
      else await loadLiveData();
      render();
      if (!A.demo) toast('Данные обновлены.', true);
    } catch (e) {
      toast('Ошибка загрузки: ' + e.message, false);
    } finally {
      A.busy = false;
    }
  }

  // ------------------------------------------------------------------ actions
  async function act(btn, status) {
    if (A.busy) return;
    const action = btn.dataset.act;
    const id = btn.dataset.id;

    if (A.demo) {
      demoAct(action, id, status);
      return;
    }

    A.busy = true;
    btn.disabled = true;
    try {
      if (action === 'approve') {
        await Store.approveReport(id);
        toast('Отчёт опубликован.');
      } else if (action === 'reject') {
        const reason = prompt('Причина отклонения (увидит автор):', 'Не соответствует регламенту архива.');
        if (reason === null) return;
        await Store.rejectReport(id, reason.trim());
        toast('Отчёт отклонён.');
      } else if (action === 'unpublish') {
        if (!confirm('Снять отчёт с публикации? Автор увидит его как черновик.')) return;
        await Store.unpublishReport(id);
        toast('Отчёт снят с публикации.');
      } else if (action === 'delete') {
        const r = A.reports.find(x => x.id === id);
        if (!confirm(`Удалить отчёт «${r ? r.title : id}» безвозвратно?`)) return;
        await Store.deleteReport(id);
        toast('Отчёт удалён.');
      } else if (action === 'role') {
        await Store.updateUserAsAdmin(id, { role: btn.value });
        toast('Роль обновлена.');
      } else if (action === 'rename') {
        const user = A.users.find(u => u.id === id);
        const name = prompt('Новый позывной:', user ? user.username : '');
        if (name === null) return;
        await Store.updateUserAsAdmin(id, { username: name.trim() });
        toast('Позывной обновлён.');
      } else if (action === 'proposal') {
        const proposal = A.proposals.find(p => p.id === id);
        const chosenEmoji = A.proposalEmoji[id] || (proposal && proposal.emoji) || '🎮';
        if (btn.dataset.status === 'approved' && proposal) {
          await Store.createUniverse({
            title: proposal.game,
            subtitle: proposal.sector,
            createdBy: proposal.userId,
            emoji: chosenEmoji
          });
        }
        await Store.setProposalStatus(id, btn.dataset.status);
        delete A.proposalEmoji[id];
        toast(btn.dataset.status === 'approved'
          ? `Принято: «${chosenEmoji} ${proposal ? proposal.game : 'игра'}» добавлена в папки архива.`
          : 'Заявка отклонена.');
      } else if (action === 'game-create') {
        const emoji = A.newGameIcon || ($('newGameEmoji') || {}).value || '🎮';
        const title = (($('newGameTitle') || {}).value || '').trim();
        const subtitle = (($('newGameSector') || {}).value || '').trim();
        if (title.length < 2) { toast('Название игры слишком короткое (минимум 2 символа).', false); return; }
        const slug = await Store.createUniverse({ title, subtitle, emoji });
        if ($('newGameTitle')) $('newGameTitle').value = '';
        if ($('newGameSector')) $('newGameSector').value = '';
        A.newGameIcon = '';
        const preview = $('newGameIconPreview');
        if (preview) preview.textContent = '🎮';
        toast(`Игра «${isImgIcon(emoji) ? 'картинка' : emoji} ${title}» создана — папка ${slug}.`);
      } else if (action === 'game-rename') {
        const u = universeOf(id);
        const title = prompt('Новое название игры:', u ? u.title : id);
        if (title === null) return;
        const subtitle = prompt('Сектор / подпись (можно оставить пустым):', u ? (u.subtitle || '') : '');
        if (subtitle === null) return;
        await Store.updateUniverse(id, { title: title.trim(), subtitle: subtitle.trim() });
        toast('Папка обновлена.');
      } else if (action === 'article-approve') {
        await Store.moderateArticle(id, true);
        toast('Статья опубликована — теперь она в архиве статей.');
      } else if (action === 'article-reject') {
        if (!confirm('Отклонить и удалить черновик? Автор сможет прислать статью заново.')) return;
        await Store.deleteArticle(id);
        toast('Черновик отклонён и удалён.');
      } else if (action === 'user-ban') {
        if (!confirm('Забанить сотрудника? Он не сможет писать отчёты и комментарии.')) return;
        await Store.updateUserAsAdmin(id, { role: 'banned' });
        toast('Пользователь забанен.');
      } else if (action === 'user-unban') {
        await Store.updateUserAsAdmin(id, { role: 'researcher' });
        toast('Бан снят, роль researcher.');
      } else if (action === 'user-delete') {
        const u = A.users.find(x => x.id === id);
        const name = u ? u.username : id;
        if (!confirm(`Удалить профиль «${name}» вместе со всеми отчётами, статьями, оценками и репостами?`)) return;
        if (prompt(`Для подтверждения введите позывной: ${name}`) !== name) { toast('Не совпало — отмена.', false); return; }
        await Store.deleteUserProfile(id);
        toast('Профиль и его материалы удалены.');
      }
      await loadLiveData();
      render();
    } catch (e) {
      toast(e.message, false);
    } finally {
      A.busy = false;
      btn.disabled = false;
    }
  }

  // DEMO: меняем только локальную копию, чтобы показать механику.
  function demoAct(action, id, status) {
    const report = A.reports.find(x => x.id === id);
    const proposal = A.proposals.find(p => p.id === id);

    if (action === 'approve' && report) {
      report.isApproved = true;
      report.rejected = false;
      report.moderationNote = '';
    } else if (action === 'reject' && report) {
      const reason = prompt('Причина отклонения (увидит автор):', 'Не соответствует регламенту архива.');
      if (reason === null) return;
      report.isApproved = false;
      report.rejected = true;
      report.moderationNote = reason.trim();
    } else if (action === 'unpublish' && report) {
      report.isApproved = false;
      report.rejected = false;
      report.moderationNote = '';
    } else if (action === 'delete' && report) {
      A.reports = A.reports.filter(x => x.id !== id);
    } else if (action === 'proposal' && proposal) {
      const emoji = A.proposalEmoji[id] || proposal.emoji || '🎮';
      proposal.status = status === 'rejected' ? 'rejected' : 'approved';
      if (proposal.status === 'approved') {
        const slug = Store.slugify(proposal.game).slice(0, 40);
        if (!universeOf(slug)) {
          A.universes.push({
            slug,
            title: proposal.game,
            subtitle: proposal.sector || '',
            folder_label: slug.toUpperCase().replace(/-/g, '_'),
            emoji,
            is_approved: true
          });
        }
      }
    } else if (action === 'game-create') {
      const emoji = A.newGameIcon || ($('newGameEmoji') || {}).value || '🎮';
      const title = (($('newGameTitle') || {}).value || '').trim();
      const subtitle = (($('newGameSector') || {}).value || '').trim();
      if (title.length < 2) { toast('Название игры слишком короткое (минимум 2 символа).', false); return; }
      const slug = Store.slugify(title).slice(0, 40);
      if (!universeOf(slug)) {
        A.universes.push({
          slug,
          title,
          subtitle: subtitle || 'Пользовательская вселенная',
          folder_label: slug.toUpperCase().replace(/-/g, '_'),
          emoji,
          is_approved: true
        });
      }
      if ($('newGameTitle')) $('newGameTitle').value = '';
      if ($('newGameSector')) $('newGameSector').value = '';
    } else if (action === 'game-rename') {
      const u = universeOf(id);
      const title = prompt('Новое название игры:', u ? u.title : id);
      if (title === null) return;
      if (u) u.title = title.trim();
    } else if (action === 'article-approve') {
      A.drafts = A.drafts.filter(d => d.id !== id);
    } else if (action === 'article-reject') {
      if (!confirm('Отклонить и удалить черновик?')) return;
      A.drafts = A.drafts.filter(d => d.id !== id);
    } else if (action === 'user-ban') {
      const u = A.users.find(x => x.id === id);
      if (u) u.role = 'banned';
    } else if (action === 'user-unban') {
      const u = A.users.find(x => x.id === id);
      if (u) u.role = 'researcher';
    } else if (action === 'user-delete') {
      const u = A.users.find(x => x.id === id);
      if (!confirm(`Удалить профиль «${u ? u.username : id}»?`)) return;
      A.users = A.users.filter(x => x.id !== id);
    } else if (action === 'rename') {
      toast('DEMO: позывной меняется на странице профиля в архиве.', false);
      return;
    }

    render();
    toast('DEMO: изменение не сохранится (нет базы).', false);
  }

  // Иконка игры: меняется прямо в строке «Игры и иконки».
  async function setGameIcon(slug, emoji) {
    if (!slug || !emoji) return;
    const label = isImgIcon(emoji) ? 'картинка' : emoji;
    if (A.demo) {
      const u = universeOf(slug);
      if (u) u.emoji = emoji;
      render();
      toast(`DEMO: иконка «${label}» стоит только в этом браузере.`, false);
      return;
    }
    try {
      await Store.updateUniverse(slug, { emoji });
      toast(`Иконка игры: ${label}`);
      await loadLiveData();
      render();
    } catch (e) {
      toast(e.message, false);
    }
  }

  // ------------------------------------------------------------------ render
  function statusBadge(status) {
    if (status === 'approved') return '<span class="text-[9px] bg-emerald-700 text-white px-1.5 py-0.5 font-mono">ПРИНЯТА</span>';
    if (status === 'rejected') return '<span class="text-[9px] bg-red-800 text-white px-1.5 py-0.5 font-mono">ОТКЛОНЕНА</span>';
    return '<span class="text-[9px] bg-amber-600 text-white px-1.5 py-0.5 font-mono">ОЖИДАЕТ</span>';
  }

  function reportRows(list, mode) {
    if (!list.length) {
      return EMPTY(mode === 'pending' ? 'Очередь пуста — все отчёты рассмотрены.'
        : mode === 'rejected' ? 'Отклонённых отчётов нет.'
        : 'Публикаций пока нет.');
    }

    const rows = list.map(r => {
      const actions = [];
      actions.push(`<a class="win-btn text-black no-underline px-1.5 py-0.5" target="_blank" rel="noopener" href="index.html?doc=${encodeURIComponent(r.id)}">👁 Открыть</a>`);

      if (mode !== 'published') {
        actions.push(`<button class="win-btn px-1.5 py-0.5 text-emerald-900 font-bold" data-act="approve" data-id="${esc(r.id)}">✅ Опубликовать</button>`);
        actions.push(`<button class="win-btn px-1.5 py-0.5 text-red-800 font-bold" data-act="reject" data-id="${esc(r.id)}">❌ Отклонить</button>`);
      } else {
        actions.push(`<button class="win-btn px-1.5 py-0.5 text-amber-900" data-act="unpublish" data-id="${esc(r.id)}">⏸ Снять</button>`);
      }
      actions.push(`<button class="win-btn px-1.5 py-0.5 text-red-800" data-act="delete" data-id="${esc(r.id)}">Удалить</button>`);

      const note = r.rejected && r.moderationNote
        ? `<div class="text-[10px] text-red-700 font-mono mt-0.5">причина: ${esc(r.moderationNote)}</div>`
        : '';

      return `
        <tr class="border-b border-slate-200 align-top hover:bg-blue-50">
          <td class="p-1.5 whitespace-nowrap font-mono text-[10px]">${fmt(r.createdAt)}</td>
          <td class="p-1.5 whitespace-nowrap">${uniBadge(r.universe)}</td>
          <td class="p-1.5">
            <div class="font-bold leading-tight">${esc(r.title)}</div>
            ${note}
          </td>
          <td class="p-1.5 whitespace-nowrap">${esc(r.author)}</td>
          <td class="p-1.5 text-center font-mono">${r.pages ? r.pages.length : 1}</td>
          <td class="p-1.5"><div class="flex flex-wrap gap-1">${actions.join('')}</div></td>
        </tr>`;
    }).join('');

    return `
      <table class="w-full border-collapse">
        <thead>
          <tr class="bg-[#e2dcce] text-[10px] uppercase font-mono text-slate-700">
            <th class="text-left p-1.5 border border-slate-300">Дата</th>
            <th class="text-left p-1.5 border border-slate-300">Игра</th>
            <th class="text-left p-1.5 border border-slate-300">Название</th>
            <th class="text-left p-1.5 border border-slate-300">Автор</th>
            <th class="text-center p-1.5 border border-slate-300">Стр.</th>
            <th class="text-left p-1.5 border border-slate-300">Действия</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  function proposalRows() {
    if (!A.proposals.length) return EMPTY('Заявок на новые игры нет. Своя игра заводится и вручную — вкладка «🎮 Игры и иконки».');
    return A.proposals.map(p => {
      const emoji = A.proposalEmoji[p.id] || p.emoji || '🎮';
      const slug = Store.slugify(p.game).slice(0, 40);
      const exists = Boolean(universeOf(slug));
      return `
      <div class="border border-slate-300 bg-white/70 p-2 mb-2">
        <div class="flex flex-wrap justify-between items-start gap-2">
          <div class="flex items-start gap-2">
            <span class="text-xl leading-none">${esc(emoji)}</span>
            <div>
              <div class="font-bold">${esc(p.game)} <span class="text-slate-500">// ${esc(p.sector || 'сектор не указан')}</span></div>
              <div class="text-[10px] text-slate-500 font-mono">${fmt(p.createdAt)} • автор: ${esc(p.author)} • папка: ${esc(slug)}</div>
              ${exists ? `<div class="text-[10px] text-amber-800 font-mono">⚠ такая папка уже есть — заявка ничего не изменит</div>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-1 flex-wrap">
            ${statusBadge(p.status)}
            ${p.status === 'pending' ? `
              <select class="win-inset bg-white text-base px-1 py-0.5" data-act="prop-emoji" data-id="${esc(p.id)}"
                      title="Иконка, с которой игра попадёт в архив">${iconOptions(emoji)}</select>
              <button class="win-btn px-1.5 py-0.5 text-emerald-900 font-bold" data-act="proposal" data-status="approved" data-id="${esc(p.id)}">✅ Принять</button>
              <button class="win-btn px-1.5 py-0.5 text-red-800 font-bold" data-act="proposal" data-status="rejected" data-id="${esc(p.id)}">❌ Отклонить</button>` : ''}
          </div>
        </div>
        <div class="text-[11px] mt-1 font-console text-slate-800">${esc(p.reason)}</div>
      </div>`;
    }).join('');
  }

  // Вкладка «Игры и иконки»: все папки-вселенные, иконка меняется на месте.
  function gameRows() {
    const createForm = `
      <div class="border border-slate-400 bg-[#f0ede4] p-2 mb-3">
        <div class="font-bold mb-1">＋ Завести игру вручную (без заявки)</div>
        <div class="text-[10px] text-slate-600 mb-1.5 font-mono">
          Создаёт папку во вселенной-архиве сразу: она появится у всех в левой колонке и в форме нового отчёта.
        </div>
        <div class="flex flex-wrap gap-1 items-center">
          <select id="newGameEmoji" class="win-inset bg-white text-lg px-1 py-0.5" title="Иконка игры">${iconOptions('🎮')}</select>
          <label class="win-btn cursor-pointer text-[10px] px-1 py-0.5" title="Своя картинка">
            🖼<input type="file" id="newGameIconFile" accept="image/*" class="hidden">
          </label>
          <span id="newGameIconPreview" class="inline-flex w-7 h-7 items-center justify-center bg-white border border-slate-400 icon-preview">🎮</span>
          <input id="newGameTitle" placeholder="Название игры" maxlength="60"
                 class="win-inset bg-white px-1.5 py-0.5 text-[11px] w-44">
          <input id="newGameSector" placeholder="Сектор / база (необязательно)" maxlength="120"
                 class="win-inset bg-white px-1.5 py-0.5 text-[11px] w-52">
          <button class="win-btn px-2 py-0.5 text-emerald-900 font-bold" data-act="game-create">Создать папку</button>
        </div>
      </div>`;

    if (!A.universes.length) return createForm + EMPTY('Вселенных в базе нет — создайте первую кнопкой выше.');

    const rows = A.universes.map(u => {
      const count = A.reports.filter(r => r.universe === u.slug).length;
      return `
        <tr class="border-b border-slate-200 align-middle hover:bg-blue-50">
          <td class="p-1.5 whitespace-nowrap">
            <div class="flex items-center gap-1">
              <span class="inline-flex w-7 h-7 items-center justify-center bg-white border border-slate-400 icon-preview">${iconPreview(u.emoji || '📁')}</span>
              <select class="win-inset bg-white text-lg px-1 py-0.5" data-act="game-icon" data-id="${esc(u.slug)}"
                      title="Иконка игры в архиве">${iconOptions(u.emoji || '📁')}</select>
              <label class="win-btn cursor-pointer text-[10px] px-1 py-0.5" title="Загрузить картинку">
                🖼<input type="file" accept="image/*" class="hidden" data-icon-for="${esc(u.slug)}">
              </label>
            </div>
          </td>
          <td class="p-1.5">
            <div class="font-bold">${esc(u.title)}</div>
            <div class="text-[10px] text-slate-500">${esc(u.subtitle || '—')}</div>
          </td>
          <td class="p-1.5 font-mono text-[10px] whitespace-nowrap">${esc(u.slug)}</td>
          <td class="p-1.5 text-center font-mono">${count}</td>
          <td class="p-1.5 whitespace-nowrap">${u.is_approved ? '<span class="text-[9px] bg-emerald-700 text-white px-1.5 py-0.5 font-mono">В АРХИВЕ</span>' : '<span class="text-[9px] bg-amber-600 text-white px-1.5 py-0.5 font-mono">ЖДЁТ</span>'}</td>
          <td class="p-1.5"><button class="win-btn px-1.5 py-0.5" data-act="game-rename" data-id="${esc(u.slug)}">✎ Название</button></td>
        </tr>`;
    }).join('');

    return createForm + `
      <table class="w-full border-collapse">
        <thead>
          <tr class="bg-[#e2dcce] text-[10px] uppercase font-mono text-slate-700">
            <th class="text-left p-1.5 border border-slate-300">Иконка</th>
            <th class="text-left p-1.5 border border-slate-300">Игра / вселенная</th>
            <th class="text-left p-1.5 border border-slate-300">Код папки</th>
            <th class="text-center p-1.5 border border-slate-300">Отчётов</th>
            <th class="text-left p-1.5 border border-slate-300">Статус</th>
            <th class="text-left p-1.5 border border-slate-300">Действия</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  // Вкладка «Статьи»: черновики сотрудников ждут публикации.
  function articleRows() {
    if (!A.drafts.length) return EMPTY('Очередь статей пуста — все материалы проверены.');
    return A.drafts.map(a => `
      <div class="border border-slate-300 bg-white/70 p-2 mb-2">
        <div class="flex flex-wrap justify-between items-start gap-2">
          <div>
            <div class="font-bold">${esc(a.title)}</div>
            <div class="text-[10px] text-slate-500 font-mono">${fmt(a.created_at)} • автор: ${esc(a.author)}</div>
            <div class="text-[11px] mt-1 font-console text-slate-800">${esc(a.excerpt || '')}</div>
          </div>
          <div class="flex gap-1 flex-wrap">
            <a class="win-btn text-black no-underline px-1.5 py-0.5" target="_blank" rel="noopener"
               href="article.html?slug=${encodeURIComponent(a.slug)}">👁 Открыть</a>
            <button class="win-btn px-1.5 py-0.5 text-emerald-900 font-bold" data-act="article-approve" data-id="${esc(a.id)}">✅ Опубликовать</button>
            <button class="win-btn px-1.5 py-0.5 text-red-800 font-bold" data-act="article-reject" data-id="${esc(a.id)}">❌ Отклонить</button>
          </div>
        </div>
      </div>`).join('');
  }

  function userRows() {
    if (!A.users.length) return EMPTY('Пользователей пока нет.');

    return `
      <table class="w-full border-collapse">
        <thead>
          <tr class="bg-[#e2dcce] text-[10px] uppercase font-mono text-slate-700">
            <th class="text-left p-1.5 border border-slate-300">Позывной</th>
            <th class="text-left p-1.5 border border-slate-300">Роль</th>
            <th class="text-left p-1.5 border border-slate-300">Создан</th>
            <th class="text-left p-1.5 border border-slate-300">Действия</th>
          </tr>
        </thead>
        <tbody>
          ${A.users.map(u => `
            <tr class="border-b border-slate-200 align-middle hover:bg-blue-50">
              <td class="p-1.5 font-bold">
                <a href="profile.html?u=${encodeURIComponent(u.id)}" target="_blank" rel="noopener" class="text-blue-900 underline">${esc(u.username)}</a>
                <div class="text-[10px] text-slate-500 font-normal">${esc(u.bio || '')}</div>
              </td>
              <td class="p-1.5">
                <select class="win-inset bg-white text-[11px] px-1 py-0.5" data-act="role" data-id="${esc(u.id)}">
                  <option value="researcher" ${u.role === 'researcher' ? 'selected' : ''}>researcher</option>
                  <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
                  <option value="banned" ${u.role === 'banned' ? 'selected' : ''}>banned</option>
                </select>
              </td>
              <td class="p-1.5 font-mono text-[10px] whitespace-nowrap">${fmt(u.created_at)}</td>
              <td class="p-1.5">
                <div class="flex flex-wrap gap-1">
                  <button class="win-btn px-1.5 py-0.5" data-act="rename" data-id="${esc(u.id)}">✎ Позывной</button>
                  ${u.role === 'banned'
                    ? `<button class="win-btn px-1.5 py-0.5 text-emerald-900 font-bold" data-act="user-unban" data-id="${esc(u.id)}">♻ Разбанить</button>`
                    : `<button class="win-btn px-1.5 py-0.5 text-red-800" data-act="user-ban" data-id="${esc(u.id)}">⛔ Бан</button>`}
                  ${u.id === 'demo-admin' || (Store.profile && u.id === Store.profile.id) ? ''
                    : `<button class="win-btn px-1.5 py-0.5 text-red-900 font-bold" data-act="user-delete" data-id="${esc(u.id)}">🗑 Удалить</button>`}
                </div>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  const TAB_HINTS = {
    pending: 'ОТЧЁТЫ НА МОДЕРАЦИИ. ✅ — опубликовать (увидят все), ❌ — отклонить (автор получит причину).',
    published: 'УЖЕ В АРХИВЕ. «⏸ Снять» вернёт отчёт в черновики автора.',
    rejected: 'ОТКЛОНЁННЫЕ ОТЧЁТЫ с причиной: автор видит их в «Моих материалах».',
    proposals: 'ЗАЯВКИ ИГР ОТ ПОЛЬЗОВАТЕЛЕЙ. Иконку можно поменять до одобрения — «✅ Принять» создаёт папку-вселенную.',
    articles: 'СТАТЬИ НА МОДЕРАЦИИ: сотрудник прислал черновик. ✅ — опубликовать в архив статей, ❌ — удалить.',
    games: 'ПАПКИ-ИГРЫ АРХИВА: иконка меняется тут же, «✎ Название» правит подпись, форма сверху заводит игру вручную.',
    cosmetics: 'ФОНЫ-НАГРАДЫ: выдача сотруднику, список редкости. Ивенты и призы — кнопка «Открыть ивенты».',
    users: 'РОЛИ: researcher — пишет отчёты и статьи, admin — модерирует и правит всё, banned — блокировка. Удаление стирает профиль и все его материалы.'
  };

  function render() {
    const pending = A.reports.filter(r => !r.isApproved && !r.rejected);
    const published = A.reports.filter(r => r.isApproved);
    const rejected = A.reports.filter(r => r.rejected);

    $('statPending').innerText = pending.length;
    $('statPublished').innerText = published.length;
    $('statProposals').innerText = A.proposals.filter(p => p.status === 'pending').length;
    $('statUsers').innerText = A.users.length;
    if ($('adminTabHint')) $('adminTabHint').innerText = TAB_HINTS[A.tab] || '';

    document.querySelectorAll('.admin-tab').forEach(btn => {
      const active = btn.dataset.tab === A.tab;
      btn.className = active
        ? 'win-btn admin-tab font-bold win-btn-primary'
        : 'win-btn admin-tab';
    });

    const list = $('adminList');
    if (A.tab === 'pending') list.innerHTML = reportRows(pending, 'pending');
    else if (A.tab === 'published') list.innerHTML = reportRows(published, 'published');
    else if (A.tab === 'rejected') list.innerHTML = reportRows(rejected, 'rejected');
    else if (A.tab === 'proposals') list.innerHTML = proposalRows();
    else if (A.tab === 'articles') list.innerHTML = articleRows();
    else if (A.tab === 'games') list.innerHTML = gameRows();
    else if (A.tab === 'cosmetics') list.innerHTML = (window.Cosmetics ? Cosmetics.adminHtml() : EMPTY('Модуль косметики не загрузился.'));
    else list.innerHTML = userRows();
  }

  // ------------------------------------------------------------------- events
  function bind() {
    document.querySelectorAll('.admin-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        A.tab = btn.dataset.tab;
        render();
      });
    });

    $('adminList').addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      // селекты обрабатываются в change-слушателе ниже
      if (['role', 'game-icon', 'prop-emoji'].includes(el.dataset.act)) return;
      act(el, el.dataset.status);
    });

    $('adminList').addEventListener('change', e => {
      const roleEl = e.target.closest('select[data-act="role"]');
      if (roleEl) { act(roleEl); return; }

      const iconEl = e.target.closest('select[data-act="game-icon"]');
      if (iconEl) { setGameIcon(iconEl.dataset.id, iconEl.value); return; }

      const iconFile = e.target.closest('input[data-icon-for]');
      if (iconFile && iconFile.files && iconFile.files[0]) {
        uploadGameIcon(iconFile.dataset.iconFor, iconFile.files[0]);
        return;
      }

      if (e.target.id === 'newGameIconFile' && e.target.files && e.target.files[0]) {
        iconFileToDataUrl(e.target.files[0])
          .then(url => {
            A.newGameIcon = url;
            const box = $('newGameIconPreview');
            if (box) box.innerHTML = `<img src="${url}" alt="" class="univ-img">`;
            toast('Иконка-картинка выбрана.');
          })
          .catch(err => toast(err.message, false));
        return;
      }

      const propEl = e.target.closest('select[data-act="prop-emoji"]');
      if (propEl) {
        A.proposalEmoji[propEl.dataset.id] = propEl.value;
        render();
      }
    });
  }

  // --------------------------------------------------------------------- boot
  async function boot() {
    try {
      await Store.init();
    } catch (e) {
      showGate('ОШИБКА', `Не удалось инициализировать Store: ${esc(e.message)}`, '<a href="index.html" class="win-btn">В архив</a>');
      return;
    }

    bind();

    if (!Store.isLive) {
      A.demo = true;
      await loadDemoData();
      $('adminModeBadge').innerText = 'DEMO';
      $('adminUserName').innerText = 'демо-режим';
      $('adminDemoNote').classList.remove('hidden');
      showApp();
      render();
      return;
    }

    if (!Store.session) {
      showGate(
        'ТРЕБУЕТСЯ АВТОРИЗАЦИЯ',
        'Админка открывается только для аккаунта с ролью <b>admin</b>. Войдите в архив, затем вернитесь сюда.',
        `<a href="index.html" class="win-btn win-btn-primary font-bold text-white">Войти в архив</a>
         <button onclick="location.reload()" class="win-btn">⟳ Повторить</button>`
      );
      return;
    }

    const role = String(Store.profile?.role || 'RESEARCHER').toUpperCase();
    if (role !== 'ADMIN') {
      showGate(
        'ДОСТУП ЗАПРЕЩЁН',
        `Вы вошли как <b>${esc(Store.profile?.username || '')}</b> с ролью <b>${esc(role)}</b>.<br>
         Модерация доступна только роли admin — роль назначается в SQL: <span class="font-mono">select public.bootstrap_admin('ваш@mail');</span>`,
        '<a href="index.html" class="win-btn">Вернуться в архив</a>'
      );
      return;
    }

    $('adminModeBadge').innerText = 'SUPABASE // LIVE';
    $('adminModeBadge').className = 'text-[9px] bg-emerald-800 text-white px-1.5 py-0.5 font-mono';
    $('adminUserName').innerText = Store.profile.username;
    showApp();

    try {
      await loadLiveData();
      render();
    } catch (e) {
      toast('Ошибка загрузки: ' + e.message, false);
    }
  }

  window.refreshAdmin = refreshAdmin;
  document.addEventListener('DOMContentLoaded', boot);
})();
