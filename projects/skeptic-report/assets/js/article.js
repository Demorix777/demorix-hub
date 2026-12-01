/**
 * Читалка статей: article.html?slug=...
 * Текст хранится в markdown (articles.body_md), рендерится мини-парсером без зависимостей.
 */
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  function inline(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code class="bg-slate-200 px-1">$1</code>')
      .replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '<a class="underline text-blue-800" href="$2" target="_blank" rel="noopener">$1</a>');
  }

  function mdToHtml(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let list = null;
    let para = [];

    const flushPara = () => {
      if (para.length) {
        out.push(`<p class="mb-2 whitespace-pre-wrap">${inline(para.join(' '))}</p>`);
        para = [];
      }
    };
    const closeList = () => {
      if (list) { out.push(`</${list}>`); list = null; }
    };

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { flushPara(); closeList(); continue; }

      const h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); closeList();
        const level = h[1].length;
        const cls = level <= 2
          ? 'text-base font-bold uppercase mt-4 mb-2 border-b border-slate-400 pb-1'
          : 'text-sm font-bold mt-3 mb-1';
        out.push(`<h${level + 1} class="${cls}">${inline(h[2])}</h${level + 1}>`);
        continue;
      }

      const q = line.match(/^>\s+(.*)$/);
      if (q) {
        flushPara(); closeList();
        out.push(`<blockquote class="border-l-4 border-slate-600 pl-2 italic text-slate-700 my-2">${inline(q[1])}</blockquote>`);
        continue;
      }

      const ul = line.match(/^[-*]\s+(.*)$/);
      const ol = line.match(/^\d+\.\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        const want = ul ? 'ul' : 'ol';
        if (list !== want) { closeList(); list = want; out.push(want === 'ul' ? '<ul class="list-disc ml-5 mb-2">' : '<ol class="list-decimal ml-5 mb-2">'); }
        out.push(`<li class="mb-0.5">${inline((ul || ol)[1])}</li>`);
        continue;
      }

      if (/^---+$/.test(line)) {
        flushPara(); closeList();
        out.push('<hr class="my-3 border-slate-400">');
        continue;
      }

      closeList();
      para.push(line);
    }
    flushPara();
    closeList();
    return out.join('\n');
  }

  // Отрисовка статьи: tr === null → оригинал, иначе машинный перевод.
  function paint(art, tr) {
    const body = document.getElementById('articleBodyOuter');
    const title = tr ? tr.title : art.title;
    const excerpt = tr ? tr.excerpt : art.excerpt;
    const md = tr ? tr.body_md : art.body_md;
    document.getElementById('artWindowTitle').innerText =
      'TSR://ARTICLES/' + (art.slug || 'article') + '.TXT' + (tr ? ' // MT' : '');
    body.innerHTML = `
      <h1 class="text-lg sm:text-xl font-bold uppercase leading-tight mb-2">${esc(title)}</h1>
      ${tr ? `<div class="article-mt-note"><span>🜁 ${esc(window.ATranslate ? ATranslate.note(tr.lang) : '')}</span>
        <button type="button" onclick="window.__showArticleOriginal()">${esc(({ ru: 'показать оригинал', en: 'show original', es: 'ver original' })[tr.lang] || 'show original')}</button></div>` : ''}
      ${art.is_published === false ? '<div class="text-[10px] font-mono bg-amber-200 border border-amber-600 px-2 py-0.5 inline-block mb-2">ЧЕРНОВИК / НЕ ОПУБЛИКОВАНО — видно только автору и модератору</div>' : ''}
      ${art.persona ? `<div class="text-[11px] font-mono text-slate-700 mb-2">ОТ ЛИЦА: <b>${esc(art.persona)}</b></div>` : ''}
      ${excerpt ? `<div class="text-[12px] text-slate-700 italic border-l-4 border-slate-400 pl-2 mb-3">${esc(excerpt)}</div>` : ''}
      ${art.cover_url ? `<img src="${esc(art.cover_url)}" alt="" class="w-full border-2 border-black mb-3">` : ''}
      ${mdToHtml(md || '')}
    `;
    if (tr) document.title = `${title} // THE SKEPTIC REPORT`;
  }

  window.__showArticleOriginal = function () {
    if (window.__article) paint(window.__article, null);
  };

  // Машинный перевод статьи на язык интерфейса (EN/ES), с кэшем.
  async function autoTranslate(art) {
    const tl = (window.I18N && I18N.lang) || 'ru';
    if (!window.ATranslate || tl === 'ru' || !art) return;
    const body = document.getElementById('articleBodyOuter');
    if (body && !document.getElementById('articleMtLoading')) {
      const load = document.createElement('div');
      load.id = 'articleMtLoading';
      load.className = 'article-mt-loading';
      load.textContent = 'МАШИННЫЙ ПЕРЕВОД…';
      body.prepend(load);
    }
    try {
      const tr = await ATranslate.article(art, tl);
      const load = document.getElementById('articleMtLoading');
      if (load) load.remove();
      if (!tr.ok) return;         // не вышло — остаётся оригинал
      tr.lang = tl;
      paint(art, tr);
    } catch (e) {
      const load = document.getElementById('articleMtLoading');
      if (load) load.textContent = 'ПЕРЕВОД НЕДОСТУПЕН — ПОКАЗАН ОРИГИНАЛ';
    }
  }

  async function boot() {
    const slug = new URLSearchParams(location.search).get('slug');
    const body = document.getElementById('articleBodyOuter');
    const meta = document.getElementById('articleMeta');
    const sig = document.getElementById('articleSignature');

    if (!slug) {
      body.innerHTML = `<div class="text-red-700 font-bold">ОШИБКА: не указан slug статьи.</div>`;
      return;
    }

    try {
      await Store.init();
      const art = await Store.getArticle(slug);
      if (!art) {
        body.innerHTML = `<div class="text-red-700 font-bold">Документ не найден в архиве.</div>
          <p class="mt-2"><a class="underline" href="index.html">← вернуться в архив</a></p>`;
        return;
      }

      document.title = `${art.title} // THE SKEPTIC REPORT`;
      document.getElementById('artWindowTitle').innerText = `TSR://ARTICLES/${slug}.TXT`;
      window.__article = art;
      paint(art, null);
      meta.innerHTML = `Опубликовано: ${esc(String(art.published_at || '').slice(0, 10) || '—')}<br>Автор: ${esc(art.author || 'редакция')}`;
      sig.innerText = art.author || 'THE SKEPTIC REPORT // ARCHIVE';
      initRepost(art);
      autoTranslate(art);
    } catch (e) {
      body.innerHTML = `<div class="text-red-700 font-bold">Сбой чтения: ${esc(e.message)}</div>`;
    }
  }

  // ----------------------------------------------------------- репост статьи
  const DEMO_KEY = 'vp_demo_profile_v1';
  const demoProfile = () => {
    try { return JSON.parse(localStorage.getItem(DEMO_KEY) || 'null') || { reposts: [] }; }
    catch (e) { return { reposts: [] }; }
  };
  // В DEMO (без базы) считаем, что мы — демо-сотрудник из кабинета.
  const demoIdentity = () => {
    const p = demoProfile();
    if (!p.username) {
      p.username = 'Demor1313';
      p.role = 'ADMIN';
      p.reposts = p.reposts || [];
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(p)); } catch (e) {}
    }
    return p;
  };

  async function initRepost(art) {
    const btn = document.getElementById('btnRepost');
    const state = document.getElementById('repostState');
    const authorLink = document.getElementById('lnkAuthor');
    if (!btn) return;

    if (authorLink && art.author_id) {
      authorLink.href = `profile.html?u=${encodeURIComponent(art.author_id)}`;
      authorLink.classList.remove('hidden');
    }

    const me = Store.isLive ? Store.profile : demoIdentity();
    if (!me) {
      btn.disabled = true;
      btn.classList.add('opacity-50');
      if (state) state.innerText = 'войдите в аккаунт, чтобы репостить';
      return;
    }

    const isReposted = async () => {
      if (!Store.isLive) {
        return (demoIdentity().reposts || []).some(r => String(r.articleId) === String(art.id));
      }
      const list = await Store.loadReposts(Store.profile.id).catch(() => []);
      return list.some(r => String(r.article && r.article.id) === String(art.id));
    };

    const paint = async () => {
      const on = await isReposted();
      btn.innerText = on ? '⇄ Убрать репост' : '⇄ Репостить';
      btn.className = on
        ? 'win-btn px-2 py-0.5 font-bold text-red-800'
        : 'win-btn px-2 py-0.5 font-bold';
      if (state) state.innerText = on ? 'вы репостнули эту статью — она есть в профиле' : '';
    };

    window.__toggleRepost = async () => {
      try {
        const on = await isReposted();
        if (!Store.isLive) {
          const p = demoIdentity();
          p.reposts = p.reposts || [];
          if (on) p.reposts = p.reposts.filter(r => String(r.articleId) !== String(art.id));
          else {
            const note = prompt('Заметка к репосту (необязательно):', '') || '';
            p.reposts.unshift({ id: 'rp-' + Date.now(), articleId: art.id, note, createdAt: new Date().toISOString() });
          }
          localStorage.setItem(DEMO_KEY, JSON.stringify(p));
        } else if (on) {
          await Store.removeRepost(art.id);
        } else {
          await Store.addRepost(art.id, prompt('Заметка к репосту (необязательно):', '') || '');
        }
        await paint();
      } catch (e) {
        if (state) state.innerText = e.message;
      }
    };

    await paint();
  }

  boot();
})();
