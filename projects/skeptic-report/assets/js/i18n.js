/* ============================================================
   I18N — русский / English / Español.
   Переводятся: текстовые узлы, placeholder/title/aria-label,
   заголовок страницы. Пользовательский контент (отчёты, ники,
   комментарии) не трогается: переводится только точное совпадение
   со словарём.

   Смена языка перезагружает страницу — так динамика всегда
   перерисовывается с нуля и не остаётся полупереводов.
   ============================================================ */
(function () {
  const SUPPORTED = ['ru', 'en', 'es'];
  const LANG_KEY = 'aso_lang_v1';

  function detect() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED.includes(saved)) return saved;
    } catch (e) {}
    const nav = (navigator.language || 'ru').slice(0, 2).toLowerCase();
    return SUPPORTED.includes(nav) ? nav : 'ru';
  }

  let lang = detect();
  const DICT = window.I18N_DICT || {};

  // Динамические строки: собираются из шаблонов в JS.
  const PATTERNS = [
    { re: /^СТРАНИЦА: (\d+)\/(\d+)$/i, en: 'PAGE: $1/$2', es: 'PÁGINA: $1/$2' },
    { re: /^Файл: (.*)$/i, en: 'File: $1', es: 'Archivo: $1' },
    { re: /^Файл: (.*)\.DOC$/i, en: 'File: $1.DOC', es: 'Archivo: $1.DOC' },
    { re: /^Лист (\d+) из (\d+)$/i, en: 'Sheet $1 of $2', es: 'Hoja $1 de $2' },
    { re: /^Стр\.(\d+)$/i, en: 'P.$1', es: 'Pág.$1' },
    { re: /^\((\d+) голосов?\)$/i, en: '($1 votes)', es: '($1 votos)' },
    { re: /^★ (\d+(?:\.\d+)?) \/ 5\.0$/, en: '★ $1 / 5.0', es: '★ $1 / 5.0' },
    { re: /^Ваша оценка: (\d)\/5 ★.*$/i, en: 'Your score: $1/5 ★ (click another star to change)', es: 'Tu nota: $1/5 ★ (pulsa otra estrella para cambiar)' },
    { re: /^Оценка изменена: (\d)\/5 ★ \(было: (\d)\)$/i, en: 'Score changed: $1/5 ★ (was $2)', es: 'Nota cambiada: $1/5 ★ (antes $2)' },
    { re: /^Ваша оценка принята: (\d)\/5 ★$/i, en: 'Score accepted: $1/5 ★', es: 'Nota aceptada: $1/5 ★' },
    { re: /^Обсуждение и комментарии коллег \((\d+)\):$/i, en: 'Discussion and colleague comments ($1):', es: 'Debate y comentarios de colegas ($1):' },
    { re: /^Оценка отчёта коллегами:$/i, en: 'Report rating by colleagues:', es: 'Valoración del informe por colegas:' },
    { re: /^IN SECTOR: (\d+) ДОК\.$/i, en: 'IN SECTOR: $1 DOCS.', es: 'EN SECTOR: $1 DOCS.' },
    { re: /^ОПУБЛИКОВАНО: (\d+)$/i, en: 'PUBLISHED: $1', es: 'PUBLICADOS: $1' },
    { re: /^SESSION #?(\d+)$/i, en: 'SESSION #$1', es: 'SESIÓN #$1' },
    { re: /^СЕАНС #(\d+) • ДОСТУП: ГОСТЕВОЙ • КАНАЛ: ([\d.]+) МГЦ$/i, en: 'SESSION #$1 • ACCESS: GUEST • CHANNEL: $2 MHz', es: 'SESIÓN #$1 • ACCESO: INVITADO • CANAL: $2 MHz' },
    { re: /^До звания «(.+)» осталось (\d+) очк\. репутации\.$/i, en: 'To rank “$1”: $2 reputation points left.', es: 'Para el rango «$1»: faltan $2 puntos de reputación.' },
    { re: /^Правило станции: 1 голос на сотрудника \((.+)\)\. Нажмите любую звезду для оценки или изменения\.$/i, en: 'Station rule: one vote per employee ($1). Click any star to rate or change.', es: 'Regla de la estación: un voto por empleado ($1). Pulsa cualquier estrella para valorar o cambiar.' },
    { re: /^Оставить комментарий от лица (.+)\.\.\.$/i, en: 'Leave a comment as $1...', es: 'Dejar un comentario como $1...' },
    { re: /^Лист #(\d+)$/i, en: 'Sheet #$1', es: 'Hoja #$1' },
    { re: /^Страница (\d+)$/i, en: 'Page $1', es: 'Página $1' },
    { re: /^Страница (\d+) \/\/ Дополнительный осмотр$/i, en: 'Page $1 // Additional inspection', es: 'Página $1 // Inspección adicional' },
    { re: /^напр\. Страница (\d+) \/\/ Осмотр шахты$/i, en: 'e.g. Page $1 // Shaft inspection', es: 'p. ej. Página $1 // Inspección del pozo' },
    { re: /^КОД НЕ ПОДХОДИТ\. ПОПЫТКА (\d+)\/3\.$/i, en: 'WRONG CODE. ATTEMPT $1/3.', es: 'CÓDIGO INCORRECTO. INTENTO $1/3.' },
    { re: /^На витрину можно повесить не больше (\d+) фонов\.$/i, en: 'The showcase holds up to $1 backgrounds.', es: 'La vitrina admite hasta $1 fondos.' },
    { re: /^Надет: (.+)$/i, en: 'Equipped: $1', es: 'Puesto: $1' },
    { re: /^получено (\d+) \/ (\d+)$/i, en: 'obtained $1 / $2', es: 'obtenidos $1 / $2' }
  ];

  function lookup(text) {
    if (!text) return null;
    if (lang === 'ru') return null;
    const entry = DICT[text];
    if (entry && entry[lang]) return entry[lang];
    for (const p of PATTERNS) {
      if (p.re.test(text)) return text.replace(p.re, p[lang]);
    }
    return null;
  }

  function t(text) {
    const hit = lookup(text);
    return hit == null ? text : hit;
  }

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);

  function shouldSkip(el) {
    if (!el) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.closest && el.closest('[data-no-i18n],.no-i18n')) return true;
    return false;
  }

  function translateTextNode(node) {
    const value = node.nodeValue;
    if (!value || !value.trim()) return;
    if (shouldSkip(node.parentElement)) return;
    const lead = value.match(/^\s*/)[0];
    const trail = value.match(/\s*$/)[0];
    // Внутренние переносы/отступы из HTML схлопываем: словарь хранит однострочные ключи.
    const core = value.trim().replace(/\s+/g, ' ');
    const hit = lookup(core);
    if (hit == null || hit === core) return;
    node.nodeValue = lead + hit + trail;
  }

  function attrSkipped(el) {
    if (!el) return true;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) return true;
    return Boolean(el.closest && el.closest('[data-no-i18n],.no-i18n'));
  }

  function translateAttributes(el) {
    if (!el || !el.getAttribute) return;
    // textarea пропускаем для текста, но placeholder у неё переводить нужно.
    if (attrSkipped(el)) return;
    ['placeholder', 'title', 'aria-label'].forEach(attr => {
      const val = el.getAttribute(attr);
      if (!val || !val.trim()) return;
      const hit = lookup(val.trim().replace(/\s+/g, ' '));
      if (hit != null) el.setAttribute(attr, hit);
    });
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) { translateTextNode(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === Node.ELEMENT_NODE) {
          if (SKIP_TAGS.has(n.tagName)) return NodeFilter.FILTER_REJECT;
          if (n.matches && n.matches('[data-no-i18n],.no-i18n')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(translateTextNode);

    const els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : [];
    els.forEach(translateAttributes);
  }

  let scheduled = false;
  let applying = false;

  function apply() {
    if (lang === 'ru' || applying) return;
    applying = true;
    try {
      walk(document.body);
      const titleEl = document.querySelector('title');
      if (titleEl) {
        const src = titleEl.dataset.i18nSrc || titleEl.textContent;
        titleEl.dataset.i18nSrc = src;
        const hit = lookup(src.trim());
        // ВАЖНО: писать только при реальном изменении, иначе textContent
        // каждый раз создаёт mutation → наблюдатель → бесконечный цикл.
        if (hit && titleEl.textContent !== hit) titleEl.textContent = hit;
      }
    } finally {
      applying = false;
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      apply();
    }, 60);
  }

  function setLang(next) {
    if (!SUPPORTED.includes(next) || next === lang) return;
    lang = next;
    try { localStorage.setItem(LANG_KEY, next); } catch (e) {}
    document.documentElement.lang = next;
    location.reload();
  }

  function bindSwitcher() {
    const box = document.getElementById('langSwitch');
    if (!box) return;
    box.querySelectorAll('[data-lang]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
      btn.addEventListener('click', () => {
        if (window.SFX) SFX.blip();
        setLang(btn.dataset.lang);
      });
    });
  }

  function boot() {
    document.documentElement.lang = lang;
    bindSwitcher();
    apply();
    if (lang !== 'ru') {
      const obs = new MutationObserver(schedule);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }

  window.I18N = {
    get lang() { return lang; },
    supported: SUPPORTED,
    t,
    setLang,
    apply,
    boot
  };
  window.t = t;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
