/* ============================================================
   AUTO TRANSLATE — машинный перевод текстов архива (статьи).
   Статьи пишутся по-русски, поэтому для EN/ES переводим на лету.
   Кэш в localStorage: одна и та же строка переводится один раз.
   Любая ошибка сети → показываем оригинал (сайт не ломается).
   ============================================================ */
(function () {
  'use strict';

  const CACHE_KEY = 'aso_tr_cache_v1';
  const MAX_CHUNK = 1400;

  function lang() {
    try {
      if (window.I18N && window.I18N.lang) return window.I18N.lang;
    } catch (e) {}
    return document.documentElement.lang || 'ru';
  }

  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '-' + s.length;
  }

  function readCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) { return {}; }
  }
  function writeCache(k, v) {
    const c = readCache();
    c[k] = v;
    try {
      const keys = Object.keys(c);
      if (keys.length > 600) keys.slice(0, 200).forEach(x => delete c[x]);
      localStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) {}
  }

  async function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))
    ]);
  }

  // Бесплатный публичный эндпоинт Google Translate (без ключа).
  async function google(text, tl) {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=ru&tl=' +
      encodeURIComponent(tl) + '&dt=t&q=' + encodeURIComponent(text);
    const r = await withTimeout(fetch(url, { cache: 'no-store' }), 9000);
    if (!r.ok) throw new Error('gtx ' + r.status);
    const j = await r.json();
    const out = (j && j[0] || []).map(p => p && p[0]).filter(Boolean).join('');
    if (!out) throw new Error('gtx empty');
    return out;
  }

  // Запасной вариант без ключа.
  async function myMemory(text, tl) {
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=ru|' + encodeURIComponent(tl);
    const r = await withTimeout(fetch(url, { cache: 'no-store' }), 9000);
    if (!r.ok) throw new Error('mymemory ' + r.status);
    const j = await r.json();
    const out = j && j.responseData && j.responseData.translatedText;
    if (!out) throw new Error('mymemory empty');
    return out;
  }

  function splitSentences(text) {
    const parts = String(text).match(/[^.!?…]+[.!?…]*\s*/g);
    return parts && parts.length ? parts : [String(text)];
  }

  function chunk(text) {
    const out = [];
    let cur = '';
    splitSentences(text).forEach(part => {
      if ((cur + part).length > MAX_CHUNK && cur) { out.push(cur); cur = ''; }
      if (part.length > MAX_CHUNK) {
        for (let i = 0; i < part.length; i += MAX_CHUNK) out.push(part.slice(i, i + MAX_CHUNK));
      } else {
        cur += part;
      }
    });
    if (cur) out.push(cur);
    return out;
  }

  let failures = 0;

  async function translateChunk(text, tl) {
    const key = tl + ':' + hash(text);
    const cache = readCache();
    if (cache[key]) return cache[key];
    if (failures >= 3) return text;
    let out = '';
    try {
      out = await google(text, tl);
    } catch (e) {
      try { out = await myMemory(text, tl); }
      catch (e2) { failures++; return text; }
    }
    failures = 0;
    if (out && out !== text) writeCache(key, out);
    return out || text;
  }

  // Перевод с сохранением разметки: строки обрабатываются по отдельности,
  // пустые строки и markdown-структура остаются на месте.
  async function translate(text, tl) {
    const src = String(text == null ? '' : text);
    if (!src.trim() || !tl || tl === 'ru') return src;
    const lines = src.split('\n');
    const result = [];
    for (const line of lines) {
      if (!line.trim()) { result.push(line); continue; }
      // строки без букв (таблицы, разделители) не трогаем
      if (!/[A-Za-zА-Яа-яЁё]/.test(line)) { result.push(line); continue; }
      const prefix = (line.match(/^\s*(?:#{1,6}\s*|[-*+]\s*|\d+\.\s*|>\s*)/) || [''])[0];
      const core = line.slice(prefix.length);
      const pieces = chunk(core);
      let translated = '';
      for (const piece of pieces) {
        translated += await translateChunk(piece, tl);
      }
      result.push(prefix + translated);
    }
    return result.join('\n');
  }

  async function article(art, tl) {
    const target = tl || lang();
    if (!art || !target || target === 'ru') return { ok: false, used: false };
    failures = 0;
    const before = (art.title || '') + (art.excerpt || '') + (art.body_md || '');
    const out = {
      title: await translate(art.title || '', target),
      excerpt: await translate(art.excerpt || '', target),
      body_md: await translate(art.body_md || '', target)
    };
    const after = (out.title || '') + (out.excerpt || '') + (out.body_md || '');
    return { ok: after.trim().length > 0 && after !== before, used: true, ...out };
  }

  const NOTES = {
    ru: 'Перевод автоматический — возможны ошибки.',
    en: 'Machine translation — inaccuracies are possible.',
    es: 'Traducción automática: puede haber imprecisiones.'
  };

  function note(tl) { return NOTES[tl || lang()] || NOTES.en; }

  window.ATranslate = { lang, translate, article, note };
})();
