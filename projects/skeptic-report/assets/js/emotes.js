/* ============================================================
   EMOTES — эмодзи-набор станции (в духе Voices of the Void)
   + пикер для комментариев + короткие коды :boar: + реакции.
   ============================================================ */
(function () {
  const GROUPS = [
    {
      key: 'votv',
      title: 'VoTV',
      items: [
        { ch: '🐗', code: 'boar',     hint: 'кабан' },
        { ch: '🥕', code: 'carrot',   hint: 'морковь' },
        { ch: '🤖', code: 'kerfus',   hint: 'керфус' },
        { ch: '🛰', code: 'sat',      hint: 'спутник' },
        { ch: '📡', code: 'dish',     hint: 'антенна' },
        { ch: '👁', code: 'eye',      hint: 'наблюдение' },
        { ch: '🕳', code: 'void',     hint: 'пустота' },
        { ch: '🌌', code: 'deep',     hint: 'глубокий космос' },
        { ch: '🔭', code: 'scope',    hint: 'телескоп' },
        { ch: '📻', code: 'radio',    hint: 'рация' },
        { ch: '🍺', code: 'beer',     hint: 'пиво из автомата' },
        { ch: '🛸', code: 'ufo',      hint: 'нло' }
      ]
    },
    {
      key: 'station',
      title: 'Станция',
      items: [
        { ch: '💾', code: 'floppy',   hint: 'дискета' },
        { ch: '📼', code: 'tape',     hint: 'кассета' },
        { ch: '🔦', code: 'lamp',     hint: 'фонарь' },
        { ch: '🧯', code: 'ext',      hint: 'огнетушитель' },
        { ch: '☢', code: 'rad',       hint: 'радиация' },
        { ch: '⚡', code: 'volt',     hint: 'напряжение' },
        { ch: '🧪', code: 'chem',     hint: 'пробирка' },
        { ch: '📎', code: 'clip',     hint: 'скрепка' },
        { ch: '🗿', code: 'moai',     hint: 'моаи' },
        { ch: '🪦', code: 'grave',    hint: 'груз 200' },
        { ch: '🧲', code: 'magnet',   hint: 'аномалия' },
        { ch: '📄', code: 'doc',      hint: 'отчёт' }
      ]
    },
    {
      key: 'ariral',
      title: 'Арирал (анимация)',
      items: [
        { media: 'assets/img/games/ariral-1.webm', code: 'ariral',  hint: 'арирал крутится' },
        { media: 'assets/img/games/ariral-2.webp', code: 'ariral2', hint: 'арирал смотрит' },
        { media: 'assets/img/games/ariral-3.mp4',  code: 'ariral3', hint: 'арирал машет' }
      ]
    },
    {
      key: 'mood',
      title: 'Настроение',
      items: [
        { ch: '💀', code: 'skull',    hint: 'ну всё' },
        { ch: '😐', code: 'meh',      hint: 'скепсис' },
        { ch: '😱', code: 'panic',    hint: 'паника' },
        { ch: '🤨', code: 'huh',      hint: 'подозрительно' },
        { ch: '🫡', code: 'salute',   hint: 'на смене' },
        { ch: '🥴', code: 'tired',    hint: 'третьи сутки' },
        { ch: '🔥', code: 'fire',     hint: 'горит' },
        { ch: '❌', code: 'no',       hint: 'нет' },
        { ch: '✅', code: 'yes',      hint: 'подтверждено' },
        { ch: '⭐', code: 'star',     hint: 'канон' },
        { ch: '🫠', code: 'melt',     hint: 'всё поплыло' },
        { ch: '🚪', code: 'door',     hint: 'выход есть' }
      ]
    }
  ];

  const ALL = GROUPS.flatMap(g => g.items);
  const BY_CODE = Object.fromEntries(ALL.map(i => [i.code, i]));

  function isVideoMedia(src) {
    return /\.(webm|mp4|ogv)(\?|#|$)/i.test(String(src || ''));
  }

  // Анимированный эмодзи: видео или картинка вместо символа.
  function mediaHtml(item, cls = 'emoji-media') {
    const src = String(item && item.media || '');
    if (!src) return '';
    if (isVideoMedia(src)) {
      return `<video src="${src}" class="${cls}" autoplay loop muted playsinline preload="auto" aria-label="${item.hint || item.code}"></video>`;
    }
    return `<img src="${src}" class="${cls}" alt="${item.hint || item.code}">`;
  }

  function itemHtml(item, cls) {
    if (!item) return '';
    if (item.media) return mediaHtml(item, cls);
    return item.ch || '';
  }

  // Реакции, доступные под комментарием
  const REACTIONS = ['🐗', '🥕', '🤖', '👁', '💀', '⭐', '🔥', '😐'];

  const MEDIA_URL_RE = /(https?:\/\/[^\s"'<>]+?\.(?:gif|webp|png|jpe?g|mp4|webm)(?:\?[^\s"'<>]*)?)/gi;

  function parse(text) {
    let out = String(text || '').replace(/:([a-z0-9_]+):/gi, (m, code) => {
      const item = BY_CODE[code.toLowerCase()];
      if (!item) return m;
      return item.media ? mediaHtml(item) : item.ch;
    });
    // Любая ссылка на гифку/картинку/видео в тексте показывается как медиа.
    out = out.replace(MEDIA_URL_RE, (url) => {
      if (/\.(mp4|webm)(\?|$)/i.test(url)) {
        return `<video src="${url}" class="emoji-media" autoplay loop muted playsinline></video>`;
      }
      return `<img src="${url}" class="emoji-media" alt="">`;
    });
    return out;
  }

  function picker(targetInput, anchorEl) {
    const existing = document.getElementById('emojiPop');
    if (existing) {
      const sameAnchor = existing.dataset.anchor === (anchorEl.id || '');
      existing.remove();
      if (sameAnchor && existing.dataset.open === '1') return;
    }
    const pop = document.createElement('div');
    pop.id = 'emojiPop';
    pop.className = 'emoji-pop';
    pop.dataset.anchor = anchorEl.id || '';
    pop.dataset.open = '1';

    GROUPS.forEach(g => {
      const cap = document.createElement('div');
      cap.className = 'text-[9px] font-mono font-bold text-slate-700 px-1 pt-1 pb-0.5 uppercase tracking-wider';
      cap.textContent = g.title;
      pop.appendChild(cap);
      const grid = document.createElement('div');
      grid.className = 'emoji-grid';
      g.items.forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = `:${item.code}: — ${item.hint}`;
        if (item.media) b.innerHTML = mediaHtml(item, 'emoji-pick-media');
        else b.textContent = item.ch;
        b.addEventListener('click', (e) => {
          e.preventDefault();
          // в текст всегда вставляем код — так он переживёт копирование
          insertAtCursor(targetInput, ':' + item.code + ':');
          if (window.SFX) SFX.blip();
        });
        grid.appendChild(b);
      });
      pop.appendChild(grid);
    });

    const urlRow = document.createElement('div');
    urlRow.className = 'flex gap-1 pt-1';
    urlRow.innerHTML = `<input type="text" class="win-inset bg-white flex-1 px-1 py-0.5 text-[10px] font-mono"
      placeholder="вставь ссылку на гифку (.gif/.webp/.mp4)"><button type="button" class="win-btn text-[10px] px-1.5">Гифка</button>`;
    const urlInput = urlRow.querySelector('input');
    const urlBtn = urlRow.querySelector('button');
    urlBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const u = String(urlInput.value || '').trim();
      if (!/\.(gif|webp|png|jpe?g|mp4|webm)(\?|$)/i.test(u)) {
        urlInput.value = '';
        urlInput.placeholder = 'нужна прямая ссылка на .gif / .webp / .mp4';
        return;
      }
      insertAtCursor(targetInput, (targetInput.value && !/\s$/.test(targetInput.value) ? ' ' : '') + u + ' ');
      urlInput.value = '';
      if (window.SFX) SFX.blip();
    });
    pop.appendChild(urlRow);

    const foot = document.createElement('div');
    foot.className = 'flex justify-between items-center gap-1 pt-1';
    foot.innerHTML = `<span class="text-[9px] text-slate-600 font-mono leading-tight">Коды: :boar: :kerfus: :void: :ariral: :ariral2: :ariral3:</span>`;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'win-btn text-[10px] px-1.5 py-0.5';
    close.textContent = 'Закрыть';
    close.onclick = () => pop.remove();
    foot.appendChild(close);
    pop.appendChild(foot);

    document.body.appendChild(pop);
    const r = anchorEl.getBoundingClientRect();
    const width = Math.min(268, window.innerWidth - 16);
    pop.style.width = width + 'px';
    let left = Math.min(r.left, window.innerWidth - width - 12);
    pop.style.left = Math.max(8, left) + 'px';
    pop.style.top = (r.bottom + window.scrollY + 4) + 'px';

    setTimeout(() => {
      const closeOnOutside = (ev) => {
        if (!pop.contains(ev.target) && ev.target !== anchorEl) {
          pop.remove();
          document.removeEventListener('pointerdown', closeOnOutside);
        }
      };
      document.addEventListener('pointerdown', closeOnOutside);
    }, 0);
  }

  function insertAtCursor(input, text) {
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    const pos = start + text.length;
    try { input.setSelectionRange(pos, pos); } catch (e) {}
    input.focus();
  }

  // Разметка реакций под комментарием. state: {emoji: [names]}
  function reactionsMarkup(reportId, commentIdx, reactions, currentName) {
    const map = reactions && typeof reactions === 'object' ? reactions : {};
    const keys = Object.keys(map);
    // Базовый набор + всё, что уже кто-то поставил (в т.ч. :ariral: и другие коды).
    const shown = Array.from(new Set(REACTIONS.concat(keys)));
    const html = shown.map(raw => {
      const users = Array.isArray(map[raw]) ? map[raw] : [];
      const mine = users.some(u => String(u).toLowerCase() === String(currentName || '').toLowerCase());
      const count = users.length;
      const safe = String(raw).replace(/'/g, "\\'");
      return `<button type="button" class="reaction-btn ${mine ? 'mine' : ''}"
        onclick="event.stopPropagation();toggleCommentReaction('${reportId}',${commentIdx},'${safe}')"
        title="${count ? users.join(', ').replace(/"/g, '&quot;') : 'поставить реакцию'}">${parse(raw)}${count ? `<span>${count}</span>` : ''}</button>`;
    }).join('');
    // «＋» — выбрать любую реакцию станции (включая анимированные гифки).
    return html + `<button type="button" class="reaction-btn reaction-add"
      title="Выбрать реакцию"
      onclick="event.stopPropagation();EMOTES.reactionPicker(this,function(v){toggleCommentReaction('${reportId}',${commentIdx},v)})">＋</button>`;
  }

  // Мини-пикер «выбери реакцию» для комментария.
  function reactionPicker(anchor, onPick) {
    const old = document.getElementById('reactionPop');
    if (old) old.remove();
    const pop = document.createElement('div');
    pop.id = 'reactionPop';
    pop.className = 'emoji-pop reaction-pop';
    GROUPS.forEach(g => {
      const cap = document.createElement('div');
      cap.className = 'text-[9px] font-mono font-bold text-slate-700 px-1 pt-1 pb-0.5 uppercase tracking-wider';
      cap.textContent = g.title;
      pop.appendChild(cap);
      const grid = document.createElement('div');
      grid.className = 'emoji-grid';
      g.items.forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = `:${item.code}: — ${item.hint}`;
        if (item.media) b.innerHTML = mediaHtml(item, 'emoji-pick-media');
        else b.textContent = item.ch;
        b.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          pop.remove();
          if (typeof onPick === 'function') onPick(item.code ? ':' + item.code + ':' : item.ch);
        });
        grid.appendChild(b);
      });
      pop.appendChild(grid);
    });
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const width = Math.min(268, window.innerWidth - 16);
    pop.style.width = width + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - width - 12)) + 'px';
    pop.style.top = (r.bottom + window.scrollY + 4) + 'px';
    setTimeout(() => {
      const off = (ev) => {
        if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('pointerdown', off); }
      };
      document.addEventListener('pointerdown', off);
    }, 0);
  }

  window.EMOTES = { GROUPS, ALL, REACTIONS, parse, picker, reactionsMarkup, reactionPicker, insertAtCursor, mediaHtml, itemHtml };
})();
