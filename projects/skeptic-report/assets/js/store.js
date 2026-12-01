/**
 * The Skeptic Report — слой данных.
 *
 * Один и тот же API для двух режимов:
 *   live  — Supabase (Postgres + RLS + Storage), реальные аккаунты, модерация;
 *   demo  — локальные данные из seed.js (GitHub Pages без бэкенда).
 *
 * UI (assets/js/app.js) не знает, откуда пришли данные: он получает объекты
 * в форме, которую ожидает оригинальный прототип (pages/comments/userRatings).
 */
const Store = (() => {
  const cfg = window.ASO_CONFIG || {};
  const params = new URLSearchParams(location.search);
  const configured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

  let sb = null;
  const state = {
    mode: configured && !params.has('demo') ? 'live' : 'demo',
    session: null,
    profile: null,
    ready: false
  };

  const BUCKET = cfg.STORAGE_BUCKET || 'report-images';
  const MAX_UPLOAD = 8 * 1024 * 1024; // 8 MB, совпадает с лимитом бакета
  const authListeners = [];

  if (state.mode === 'live') {
    if (!window.supabase) {
      // CDN не загрузился (офлайн/блокировка) — не роняем сайт, показываем демо.
      console.error('[store] supabase-js не загрузился, включаю DEMO MODE');
      state.mode = 'demo';
    } else {
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
  }

  // ---------------------------------------------------------------- helpers
  function fail(error, fallback = 'Ошибка базы данных') {
    const msg = error?.message || error?.error_description || fallback;
    const err = new Error(msg);
    err.cause = error;
    return err;
  }

  function requireAuth() {
    if (state.mode === 'demo') throw new Error('DEMO MODE: подключите Supabase, чтобы сохранять данные.');
    if (!state.session) throw new Error('Нужно войти в аккаунт.');
    if (state.profile?.role === 'BANNED') throw new Error('Аккаунт заблокирован модератором.');
  }

  const TRANSLIT = {
    а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',
    н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',
    ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'
  };

  function slugify(text) {
    const base = String(text || '')
      .toLowerCase()
      .split('')
      .map(ch => (TRANSLIT[ch] !== undefined ? TRANSLIT[ch] : ch))
      .join('')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return base || 'document';
  }

  function formatTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)} // ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  // Иконка игры: одна эмодзи-пара, по умолчанию джойстик.
  const DEFAULT_GAME_EMOJI = '🎮';
  function normalizeEmoji(value) {
    const s = String(value || '').trim();
    if (!s) return DEFAULT_GAME_EMOJI;
    // Иконка может быть картинкой: URL или data URL (загруженная картинка).
    if (/^data:image\//i.test(s) || /^https?:\/\//i.test(s)) return s.slice(0, 400000);
    return Array.from(s).slice(0, 2).join('');
  }

  // Картинку-иконку из формы аплоадим в Storage и храним уже URL.
  async function resolveUniverseIcon(value) {
    const v = String(value || '').trim();
    if (/^data:image\//i.test(v)) return await uploadDataUrl(v, 'universe-icons');
    return v;
  }

  // ------------------------------------------------------------ row mapping
  const REPORT_SELECT = `
    id, universe, title, date_label, author_id, threat_level, status_badge, status_color,
    stamp, signature_type, signature_data, rating_avg, rating_count, is_approved, slug,
    rejected_at, moderation_note, created_at, sound_type, sound_url, sound_caption,
    author:users!reports_author_id_fkey(username, avatar_url),
    report_pages(page_number, subtitle, observations, verdict, image_url),
    ratings(stars, users!ratings_user_id_fkey(username)),
    comments(id, content, stamp_label, reactions, created_at, users!comments_user_id_fkey(username, avatar_url))
  `;

  function mapReport(row) {
    const pages = (row.report_pages || [])
      .slice()
      .sort((a, b) => a.page_number - b.page_number)
      .map(p => ({
        pageNumber: p.page_number,
        title: p.subtitle || `Страница ${p.page_number}`,
        desc: p.observations || '',
        skeptic: p.verdict || '',
        img: p.image_url || ''
      }));

    const userRatings = {};
    (row.ratings || []).forEach(r => {
      const name = r.users?.username;
      if (name) userRatings[name] = r.stars;
    });

    const comments = (row.comments || [])
      .slice()
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .map(c => ({
        id: c.id,
        author: c.users?.username || 'неизвестный',
        avatar: '💬',
        time: c.stamp_label || formatTime(c.created_at),
        customStamp: Boolean(c.stamp_label),
        text: c.content,
        reactions: (c.reactions && typeof c.reactions === 'object') ? c.reactions : {}
      }));

    return {
      id: row.id,
      universe: row.universe,
      title: row.title,
      date: row.date_label || '',
      author: row.author?.username || 'неизвестный',
      authorId: row.author_id,
      status: row.status_badge || 'НА СМЕНЕ',
      statusColor: row.status_color || 'blue',
      threat: row.threat_level || 'SAFE',
      stamp: row.stamp || 'VERIFIED',
      signatureType: row.signature_type || 'text',
      signatureData: row.signature_data || row.author?.username || '',
      userRatings,
      comments,
      sound: row.sound_type
        ? { type: row.sound_type, value: row.sound_url || '', caption: row.sound_caption || '' }
        : null,
      isApproved: row.is_approved,
      rejected: Boolean(row.rejected_at),
      moderationNote: row.moderation_note || '',
      ratingAvg: Number(row.rating_avg || 0),
      ratingCount: row.rating_count || 0,
      createdAt: row.created_at,
      currentPageIndex: 0,
      pages: pages.length ? pages : [{ pageNumber: 1, title: 'Страница 1', desc: '', skeptic: '', img: '' }]
    };
  }

  function mapProfile(user, row) {
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      avatar: row.avatar_url || '🎮',
      avatarUrl: row.avatar_url || '',
      bio: row.bio || '',
      motto: row.motto || '',
      coverTheme: row.cover_theme || 'default',
      coverUrl: row.cover_url || '',
      showRoleBadge: row.show_role_badge !== false,
      lastSeen: row.last_seen || '',
      createdAt: row.created_at || '',
      discordId: row.discord_id || '',
      discordUsername: row.discord_username || '',
      requireDiscord2fa: row.require_discord_2fa === true,
      role: String(row.role || 'researcher').toUpperCase(), // ADMIN | RESEARCHER | BANNED
      platform: row.discord_id ? 'discord' : (row.steam_id ? 'steam' : 'email'),
      email: user?.email || ''
    };
  }

  // ------------------------------------------------------------- auth part
  async function loadProfile() {
    if (state.mode === 'demo' || !state.session) {
      state.profile = null;
      return null;
    }
    const { data, error } = await sb
      .from('users')
      .select('id, username, avatar_url, bio, motto, cover_theme, cover_url, show_role_badge, last_seen, created_at, role, steam_id, discord_id, discord_username, require_discord_2fa')
      .eq('id', state.session.user.id)
      .maybeSingle();
    if (error) throw fail(error, 'Не удалось загрузить профиль');
    state.profile = mapProfile(state.session.user, data);
    return state.profile;
  }

  function notifyAuth() {
    authListeners.forEach(cb => {
      try { cb(state.session, state.profile); } catch (e) { console.error(e); }
    });
  }

  async function init() {
    if (state.mode === 'demo') {
      state.ready = true;
      return state;
    }
    const { data } = await sb.auth.getSession();
    state.session = data.session || null;
    if (state.session) await loadProfile();
    sb.auth.onAuthStateChange(async (_event, session) => {
      state.session = session;
      if (session) await loadProfile().catch(err => console.error(err));
      else state.profile = null;
      notifyAuth();
    });
    state.ready = true;
    return state;
  }

  async function signUp({ email, password, username, bio }) {
    if (state.mode === 'demo') throw new Error('DEMO MODE: регистрация доступна только с Supabase.');
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { username, bio: bio || '' },
        emailRedirectTo: location.origin + location.pathname
      }
    });
    if (error) throw fail(error, 'Не удалось зарегистрироваться');
    if (!data.session) {
      return { needsEmailConfirm: true, user: data.user };
    }
    state.session = data.session;
    await loadProfile();
    notifyAuth();
    return { needsEmailConfirm: false, user: data.user };
  }

  async function signIn({ email, password }) {
    if (state.mode === 'demo') throw new Error('DEMO MODE: вход доступен только с Supabase.');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw fail(error, 'Неверный email или пароль');
    state.session = data.session;
    await loadProfile();
    notifyAuth();
    return state.profile;
  }

  async function signInWithDiscord() {
    if (state.mode === 'demo') throw new Error('DEMO MODE: OAuth доступен только с Supabase.');
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: location.origin + location.pathname }
    });
    if (error) throw fail(error, 'Discord OAuth не настроен');
  }

  async function signOut() {
    if (state.mode === 'demo') return;
    await sb.auth.signOut();
    state.session = null;
    state.profile = null;
    notifyAuth();
  }

  async function updateProfile(patch = {}) {
    requireAuth();
    const row = {};
    if (patch.username != null) row.username = String(patch.username).trim();
    if (patch.bio != null) row.bio = String(patch.bio).slice(0, 500);
    if (patch.motto != null) row.motto = String(patch.motto).slice(0, 80);
    if (patch.avatar_url != null) row.avatar_url = String(patch.avatar_url).slice(0, 500);
    if (patch.cover_theme != null) row.cover_theme = String(patch.cover_theme).slice(0, 20);
    if (patch.cover_url != null) row.cover_url = String(patch.cover_url).slice(0, 500);
    if (patch.show_role_badge != null) row.show_role_badge = Boolean(patch.show_role_badge);
    if (patch.require_discord_2fa != null) {
      if (patch.require_discord_2fa && !(state.profile?.discordId || patch.discord_id)) {
        throw new Error('Сначала привяжите Discord — без привязки второй фактор не работает');
      }
      row.require_discord_2fa = Boolean(patch.require_discord_2fa);
    }
    row.last_seen = new Date().toISOString();

    const { data, error } = await sb.from('users').update(row).eq('id', state.session.user.id).select().single();
    if (error) {
      if (/duplicate key|users_username_key/i.test(error.message)) throw new Error('Этот позывной уже занят');
      throw fail(error, 'Не удалось сохранить профиль');
    }
    state.profile = mapProfile(state.session.user, data);
    notifyAuth();
    return state.profile;
  }

  async function myComments() {
    if (state.mode === 'demo') return [];
    requireAuth();
    const { data, error } = await sb
      .from('comments')
      .select('id, content, created_at, reports!inner(id, title, universe)')
      .eq('user_id', state.session.user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw fail(error);
    return (data || []).map(c => ({
      id: c.id,
      text: c.content,
      time: formatTime(c.created_at),
      reportId: c.reports?.id,
      reportTitle: c.reports?.title || 'отчёт удалён'
    }));
  }

  // ---------------------------------------------------------- reports part
  async function loadReports() {
    if (state.mode === 'demo') {
      // DEMO: архив живёт в localStorage между перезагрузками.
      try {
        const raw = localStorage.getItem('multiverse_win2k_reports_v3');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) return arr;
        }
      } catch (e) {}
      return JSON.parse(JSON.stringify(window.INITIAL_REPORTS || []));
    }
    const { data, error } = await sb.from('reports').select(REPORT_SELECT).order('created_at', { ascending: true });
    if (error) throw fail(error, 'Не удалось загрузить отчёты');
    return (data || []).map(mapReport);
  }

  async function uploadDataUrl(dataUrl, reportId) {
    requireAuth();
    if (!dataUrl || !String(dataUrl).startsWith('data:')) return dataUrl || '';
    const blob = await (await fetch(dataUrl)).blob();
    if (blob.size > MAX_UPLOAD) throw new Error('Картинка больше 8 МБ — сожмите её.');
    const mime = blob.type || 'image/png';
    const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
    const path = `${state.session.user.id}/${reportId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: mime, upsert: false });
    if (error) throw fail(error, 'Не удалось загрузить скриншот');
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function createReport(payload) {
    if (state.mode === 'demo') {
      throw new Error('DEMO MODE: отчёты сохраняются только при подключённом Supabase (или нажмите «Войти как Гость» для локальной песочницы).');
    }
    requireAuth();

    const signature = payload.signatureType === 'image'
      ? await uploadDataUrl(payload.signatureData, 'signatures')
      : payload.signatureData;

    let soundType = null, soundUrl = null, soundCaption = null;
    if (payload.sound && payload.sound.type) {
      soundType = payload.sound.type;
      soundCaption = String(payload.sound.caption || '').slice(0, 80);
      soundUrl = payload.sound.type === 'data'
        ? await uploadDataUrl(payload.sound.value, 'sounds')
        : String(payload.sound.value || '');
    }

    const { data: report, error } = await sb.from('reports').insert({
      universe: payload.universe,
      title: payload.title,
      date_label: payload.date,
      author_id: state.session.user.id,
      threat_level: payload.threat,
      status_badge: payload.status,
      status_color: payload.statusColor,
      stamp: payload.stamp,
      signature_type: payload.signatureType,
      signature_data: signature,
      sound_type: soundType,
      sound_url: soundUrl,
      sound_caption: soundCaption,
      slug: `${slugify(payload.title)}-${Date.now().toString(36)}`
    }).select('id').single();
    if (error) throw fail(error, 'Не удалось создать отчёт');

    const rows = [];
    for (let i = 0; i < payload.pages.length; i++) {
      const p = payload.pages[i];
      const imageUrl = p.img ? await uploadDataUrl(p.img, report.id) : '';
      rows.push({
        report_id: report.id,
        page_number: i + 1,
        subtitle: p.title || `Страница ${i + 1}`,
        observations: p.desc || '',
        verdict: p.skeptic || '',
        image_url: imageUrl
      });
    }
    if (rows.length) {
      const { error: pagesError } = await sb.from('report_pages').insert(rows);
      if (pagesError) throw fail(pagesError, 'Отчёт создан, но страницы не сохранились');
    }
    return report.id;
  }

  async function deleteReport(id) {
    if (state.mode === 'demo') return;
    requireAuth();
    const { error } = await sb.from('reports').delete().eq('id', id);
    if (error) throw fail(error, 'Удалить не удалось (RLS: только автор или админ)');
  }

  async function moderate(id, approve) {
    return approve ? approveReport(id) : rejectReport(id, '');
  }

  async function approveReport(id) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Модерация доступна только админу');
    const { error } = await sb.from('reports')
      .update({ is_approved: true, rejected_at: null, moderation_note: null })
      .eq('id', id);
    if (error) throw fail(error, 'Не удалось опубликовать отчёт');
  }

  async function rejectReport(id, note) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Модерация доступна только админу');
    const { error } = await sb.from('reports')
      .update({
        is_approved: false,
        rejected_at: new Date().toISOString(),
        moderation_note: String(note || '').slice(0, 500)
      })
      .eq('id', id);
    if (error) throw fail(error, 'Не удалось отклонить отчёт');
  }

  async function unpublishReport(id) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Модерация доступна только админу');
    const { error } = await sb.from('reports')
      .update({ is_approved: false, rejected_at: null, moderation_note: null })
      .eq('id', id);
    if (error) throw fail(error, 'Не удалось снять отчёт с публикации');
  }

  async function rate(reportId, stars) {
    if (state.mode === 'demo') return null;
    requireAuth();
    const { error } = await sb.from('ratings').upsert({
      report_id: reportId,
      user_id: state.session.user.id,
      stars
    }, { onConflict: 'report_id,user_id' });
    if (error) throw fail(error, 'Не удалось сохранить оценку');
    return fetchExtras(reportId);
  }

  async function comment(reportId, content, stampLabel) {
    if (state.mode === 'demo') return null;
    requireAuth();
    const text = String(content || '').trim();
    if (!text) return null;
    const stamp = String(stampLabel || '').trim().slice(0, 60);
    const { error } = await sb.from('comments').insert({
      report_id: reportId,
      user_id: state.session.user.id,
      content: text.slice(0, 2000),
      stamp_label: stamp || null
    });
    if (error) throw fail(error, 'Не удалось отправить комментарий');
    return fetchExtras(reportId);
  }

  // Реакции-эмодзи на комментарий (jsonb-колонка comments.reactions).
  async function commentReaction(commentId, reactions) {
    if (state.mode === 'demo') return;
    requireAuth();
    const { error } = await sb.from('comments').update({ reactions }).eq('id', commentId);
    if (error) throw fail(error, 'Не удалось сохранить реакцию');
  }

  async function fetchExtras(reportId) {
    if (state.mode === 'demo') return null;
    const { data, error } = await sb.from('reports').select(REPORT_SELECT).eq('id', reportId).single();
    if (error) throw fail(error);
    return mapReport(data);
  }

  // ----------------------------------------------------------- articles
  async function loadArticles() {
    if (state.mode === 'demo') return JSON.parse(JSON.stringify(window.DEMO_ARTICLES || []));
    const { data, error } = await sb.from('articles')
      .select('id, slug, title, excerpt, cover_url, published_at, author_id, author:users!articles_author_id_fkey(username)')
      .order('published_at', { ascending: false });
    if (error) throw fail(error, 'Не удалось загрузить статьи');
    return (data || []).map(a => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      excerpt: a.excerpt,
      cover_url: a.cover_url || '',
      published_at: a.published_at || '',
      author: a.author?.username || 'редакция'
    }));
  }

  async function getArticle(slug) {
    if (state.mode === 'demo') {
      const seeded = (window.DEMO_ARTICLES || []).find(a => a.slug === slug);
      if (seeded) return seeded;
      // Предпросмотр своих черновиков из кабинета (DEMO).
      try {
        const prof = JSON.parse(localStorage.getItem('vp_demo_profile_v1') || 'null') || {};
        const draft = (prof.drafts || []).find(d => d.slug === slug);
        if (draft) {
          return {
            id: draft.id,
            slug: draft.slug,
            title: draft.title,
            excerpt: draft.excerpt || '',
            body_md: draft.body || draft.body_md || '',
            persona: draft.persona || '',
            cover_url: '',
            published_at: '',
            author: prof.profile?.username || 'демо',
            is_published: false
          };
        }
      } catch (e) {}
      return null;
    }
    const { data, error } = await sb.from('articles')
      .select('id, slug, title, excerpt, body_md, persona, cover_url, published_at, author:users!articles_author_id_fkey(username)')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw fail(error, 'Статья не найдена');
    if (!data) return null;
    return { ...data, author: data.author?.username || 'редакция' };
  }

  async function createArticle({ title, excerpt, body, coverUrl }) {
    requireAuth();
    const { data, error } = await sb.from('articles').insert({
      slug: `${slugify(title)}-${Date.now().toString(36)}`,
      title,
      excerpt,
      body_md: body,
      cover_url: coverUrl || '',
      author_id: state.session.user.id,
      is_published: true,
      published_at: new Date().toISOString()
    }).select('slug').single();
    if (error) throw fail(error, 'Статьи может публиковать только админ');
    return data.slug;
  }

  // ------------------------------------------------------------- profiles
  const BUCKET_PROFILE = 'profile-media';
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // Публичный профиль по нику или id.
  async function getProfile(idOrName) {
    if (state.mode === 'demo') return null;
    const base = sb.from('users')
      .select('id, username, avatar_url, bio, motto, cover_theme, cover_url, show_role_badge, last_seen, created_at, role');
    const { data, error } = UUID_RE.test(String(idOrName))
      ? await base.eq('id', idOrName).maybeSingle()
      : await base.ilike('username', String(idOrName)).maybeSingle();
    if (error) throw fail(error, 'Профиль не найден');
    return data ? mapProfile(null, data) : null;
  }

  // Поиск сотрудников по позывному (пустой запрос = весь список).
  async function searchProfiles(query = '') {
    if (state.mode === 'demo') return [];
    let q = sb.from('users')
      .select('id, username, avatar_url, bio, motto, role, created_at')
      .order('username', { ascending: true })
      .limit(60);
    const term = String(query || '').trim();
    if (term) q = q.ilike('username', '%' + term + '%');
    const { data, error } = await q;
    if (error) throw fail(error, 'Не удалось получить список сотрудников');
    return (data || []).map(r => mapProfile(null, r));
  }

  // ------------------------------------------------------------- друзья
  async function myFriends() {
    if (state.mode === 'demo') return [];
    requireAuth();
    const { data, error } = await sb
      .from('friendships')
      .select('friend_id, created_at, users!friendships_friend_fkey(id, username, avatar_url, motto, role)')
      .eq('owner_id', state.session.user.id)
      .order('created_at', { ascending: false });
    if (error) throw fail(error, 'Не удалось загрузить друзей');
    return (data || []).map(row => {
      const u = row.users || {};
      return {
        id: u.id || row.friend_id,
        username: u.username || '—',
        avatar: u.avatar_url || '🎮',
        motto: u.motto || '',
        role: String(u.role || 'researcher').toUpperCase(),
        since: row.created_at
      };
    });
  }

  async function addFriend(friendId) {
    requireAuth();
    if (!friendId) throw new Error('Не выбран сотрудник');
    if (String(friendId) === String(state.session.user.id)) throw new Error('Себя в друзья добавлять не нужно');
    const { error } = await sb.from('friendships')
      .upsert({ owner_id: state.session.user.id, friend_id: friendId }, { onConflict: 'owner_id,friend_id', ignoreDuplicates: true });
    if (error) throw fail(error, 'Не удалось добавить в друзья');
    return true;
  }

  async function removeFriend(friendId) {
    requireAuth();
    const { error } = await sb.from('friendships')
      .delete()
      .eq('owner_id', state.session.user.id)
      .eq('friend_id', friendId);
    if (error) throw fail(error, 'Не удалось удалить из друзей');
    return true;
  }

  // Смена пароля: сначала проверяем текущий, потом обновляем.
  async function changePassword(current, next) {
    if (state.mode === 'demo') throw new Error('Смена пароля доступна на живой базе');
    requireAuth();
    const pw = String(current || '');
    const nextPw = String(next || '');
    if (nextPw.length < 8) throw new Error('Новый пароль короче 8 символов.');
    if (!/[A-Za-zА-Яа-я]/.test(nextPw) || !/[0-9]/.test(nextPw)) throw new Error('Пароль должен содержать буквы и хотя бы одну цифру.');
    const email = state.session.user.email;
    const reauth = await sb.auth.signInWithPassword({ email, password: pw });
    if (reauth.error) throw new Error('Текущий пароль неверный.');
    const { error } = await sb.auth.updateUser({ password: nextPw });
    if (error) throw fail(error, 'Не удалось сменить пароль');
    return true;
  }

  // Отчёты сотрудника (гостю видны только одобренные — это делает RLS).
  async function userReports(userId) {
    if (state.mode === 'demo') return [];
    const { data, error } = await sb.from('reports')
      .select('id, universe, title, threat_level, rating_avg, rating_count, is_approved, created_at')
      .eq('author_id', userId)
      .order('created_at', { ascending: false })
      .limit(60);
    if (error) throw fail(error, 'Не удалось загрузить отчёты');
    return data || [];
  }

  async function userArticles(userId) {
    if (state.mode === 'demo') return [];
    const { data, error } = await sb.from('articles')
      .select('id, slug, title, excerpt, persona, cover_url, published_at, is_published, created_at')
      .eq('author_id', userId)
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) throw fail(error, 'Не удалось загрузить статьи');
    return data || [];
  }

  async function loadReposts(userId) {
    if (state.mode === 'demo') return [];
    const { data, error } = await sb.from('article_reposts')
      .select('id, note, created_at, article:articles(id, slug, title, excerpt, published_at)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) throw fail(error, 'Не удалось загрузить репосты');
    return (data || []).map(r => ({
      id: r.id,
      note: r.note || '',
      createdAt: r.created_at,
      article: r.article || null
    }));
  }

  async function addRepost(articleId, note = '') {
    requireAuth();
    const { error } = await sb.from('article_reposts').upsert({
      article_id: articleId,
      user_id: state.session.user.id,
      note: String(note || '').slice(0, 280)
    }, { onConflict: 'article_id,user_id' });
    if (error) throw fail(error, 'Не удалось сделать репост');
  }

  async function removeRepost(articleId) {
    requireAuth();
    const { error } = await sb.from('article_reposts')
      .delete()
      .eq('article_id', articleId)
      .eq('user_id', state.session.user.id);
    if (error) throw fail(error, 'Не удалось убрать репост');
  }

  async function loadShowcase(userId) {
    if (state.mode === 'demo') return [];
    const { data, error } = await sb.from('profile_showcase')
      .select('id, kind, ref_id, caption, position, created_at')
      .eq('user_id', userId)
      .order('position', { ascending: true });
    if (error) throw fail(error, 'Не удалось загрузить витрину');
    return data || [];
  }

  async function addShowcase({ kind, refId, caption = '' }) {
    requireAuth();
    if (!['report', 'article'].includes(kind)) throw new Error('Неизвестный тип витрины');
    const existing = await loadShowcase(state.session.user.id);
    if (existing.length >= 6) throw new Error('В витрине уже 6 работ — уберите одну');
    const { error } = await sb.from('profile_showcase').insert({
      user_id: state.session.user.id,
      kind,
      ref_id: refId,
      caption: String(caption || '').slice(0, 120),
      position: existing.length
    });
    if (error) {
      if (/duplicate key/i.test(error.message)) throw new Error('Эта работа уже в витрине');
      throw fail(error, 'Не удалось добавить в витрину');
    }
  }

  async function removeShowcase(id) {
    requireAuth();
    const { error } = await sb.from('profile_showcase').delete().eq('id', id);
    if (error) throw fail(error, 'Не удалось убрать из витрины');
  }

  // Статья сотрудника: уходит черновиком, публикует админ (is_published = false).
  async function submitArticle({ title, excerpt, body, coverUrl, persona }) {
    requireAuth();
    const slug = `${slugify(title).slice(0, 48)}-${Date.now().toString(36).slice(-4)}`;
    const { data, error } = await sb.from('articles').insert({
      slug,
      title: String(title).slice(0, 160),
      excerpt: String(excerpt || '').slice(0, 400),
      body_md: String(body || ''),
      persona: String(persona || '').trim().slice(0, 80),
      cover_url: coverUrl || null,
      author_id: state.session.user.id,
      is_published: false
    }).select('id, slug').single();
    if (error) throw fail(error, 'Не удалось отправить статью на модерацию');
    return data;
  }

  async function myArticles() {
    requireAuth();
    return userArticles(state.session.user.id);
  }

  // Очередь статей на модерацию (admin).
  async function articleQueue() {
    if (state.mode === 'demo') return [];
    requireAuth();
    if (!isAdminProfile()) throw new Error('Только admin видит очередь статей');
    const { data, error } = await sb.from('articles')
      .select('id, slug, title, excerpt, body_md, persona, created_at, author:users!articles_author_id_fkey(username)')
      .eq('is_published', false)
      .order('created_at', { ascending: true });
    if (error) throw fail(error, 'Не удалось загрузить очередь статей');
    return (data || []).map(a => ({ ...a, author: a.author?.username || 'неизвестный' }));
  }

  async function moderateArticle(id, approve) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Публиковать статьи может только admin');
    const patch = approve
      ? { is_published: true, published_at: new Date().toISOString() }
      : { is_published: false };
    const { error } = await sb.from('articles').update(patch).eq('id', id);
    if (error) throw fail(error, 'Не удалось обновить статью');
  }

  async function deleteArticle(id) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Удалять статьи может только admin');
    const { error } = await sb.from('articles').delete().eq('id', id);
    if (error) throw fail(error, 'Не удалось удалить статью');
  }

  // Полное удаление профиля и его материалов (RPC, только admin).
  async function deleteUserProfile(id) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Удалять профили может только admin');
    const { error } = await sb.rpc('delete_user_profile', { p_id: id });
    if (error) throw fail(error, 'Не удалось удалить профиль');
  }

  // Загрузка аватара/фона в bucket profile-media: <uid>/<kind>-<ts>.<ext>
  async function uploadProfileMedia(file, kind = 'avatar') {
    requireAuth();
    if (!file) throw new Error('Файл не выбран');
    if (file.size > 4 * 1024 * 1024) throw new Error('Файл больше 4 МБ');
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Только png/jpeg/webp/gif');
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `${state.session.user.id}/${kind}-${Date.now()}.${ext}`;
    const { error } = await sb.storage.from(BUCKET_PROFILE).upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw fail(error, 'Не удалось загрузить файл');
    const { data } = sb.storage.from(BUCKET_PROFILE).getPublicUrl(path);
    return data.publicUrl;
  }

  // ------------------------------------------------------- Discord 2FA
  // Второй фактор: после пароля вход подтверждается ещё и Discord-аккаунтом.
  // Проверка чисто клиентская, но безопасна по смыслу: пройти её можно только
  // вернувшись из Discord под тем же user id, к которому привязан discord_id.
  const TFA_KEY = 'vp_discord_2fa_ok_v1';
  const TFA_INTENT = 'vp_discord_2fa_intent_v1';
  const TFA_WINDOW_MIN = 720; // подтверждение живёт 12 часов

  function tfaConfirmed(userId) {
    try {
      const o = JSON.parse(localStorage.getItem(TFA_KEY) || 'null');
      return Boolean(o && o.uid === userId && Number(o.until) > Date.now());
    } catch (e) { return false; }
  }

  function markTfaConfirmed(userId) {
    localStorage.setItem(TFA_KEY, JSON.stringify({ uid: userId, until: Date.now() + TFA_WINDOW_MIN * 60000 }));
  }

  function clearTfaConfirmed() {
    localStorage.removeItem(TFA_KEY);
  }

  function needsDiscord2fa() {
    if (state.mode === 'demo' || !state.session) return false;
    return Boolean(state.profile?.requireDiscord2fa) && !tfaConfirmed(state.session.user.id);
  }

  // Данные Discord-идентичности из текущей сессии (Supabase хранит их в identities).
  function discordIdentity() {
    const ids = state.session?.user?.identities || [];
    const d = ids.find(i => i.provider === 'discord');
    if (!d) return null;
    const data = d.identity_data || {};
    return {
      id: String(data.provider_id || data.sub || d.id || ''),
      name: String(data.user_name || data.username || data.global_name || data.full_name || '')
    };
  }

  // После OAuth: записать discord_id в профиль (нужно и при привязке, и при 2FA).
  async function syncDiscordIdentity() {
    const d = discordIdentity();
    if (!d || !d.id) return null;
    const { error } = await sb.from('users').update({
      discord_id: d.id,
      discord_username: d.name || null,
      discord_linked_at: new Date().toISOString()
    }).eq('id', state.session.user.id);
    if (error) {
      if (/duplicate key|users_discord_id_unique_idx/i.test(error.message)) {
        throw new Error('Этот Discord уже привязан к другому профилю');
      }
      throw fail(error, 'Не удалось сохранить привязку Discord');
    }
    await loadProfile();
    return d;
  }

  async function linkDiscord() {
    if (state.mode === 'demo') throw new Error('DEMO MODE: привязка Discord доступна только с Supabase.');
    requireAuth();
    const { error } = await sb.auth.linkIdentity({
      provider: 'discord',
      options: { redirectTo: location.origin + location.pathname }
    });
    if (error) throw fail(error, 'Не удалось привязать Discord (включено ли ручное связывание в Supabase?)');
  }

  async function startDiscord2fa() {
    if (state.mode === 'demo') throw new Error('DEMO MODE: 2FA включается на живой базе.');
    requireAuth();
    sessionStorage.setItem(TFA_INTENT, JSON.stringify({ uid: state.session.user.id, at: Date.now() }));
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: location.origin + location.pathname }
    });
    if (error) throw fail(error, 'Discord недоступен');
  }

  // Вызывается на старте страницы: если мы вернулись из Discord по 2FA — отметить.
  async function completeDiscord2fa() {
    const raw = sessionStorage.getItem(TFA_INTENT);
    if (!raw) return false;
    sessionStorage.removeItem(TFA_INTENT);
    let intent = null;
    try { intent = JSON.parse(raw); } catch (e) {}
    if (!intent || !state.session) return false;

    if (intent.uid !== state.session.user.id) {
      await sb.auth.signOut();
      state.session = null;
      state.profile = null;
      throw new Error('Этот Discord принадлежит другому аккаунту — вход отменён. Попробуйте снова.');
    }
    await syncDiscordIdentity().catch(() => null);
    markTfaConfirmed(state.session.user.id);
    return true;
  }

  async function unlinkDiscord() {
    requireAuth();
    if (state.profile?.requireDiscord2fa) throw new Error('Сначала выключите 2FA, потом отвязывайте Discord');
    const { error } = await sb.from('users').update({
      discord_id: null, discord_username: null, discord_linked_at: null
    }).eq('id', state.session.user.id);
    if (error) throw fail(error, 'Не удалось отвязать Discord');
    await loadProfile();
  }

  // ---------------------------------------------------------- proposals
  async function createProposal({ game, sector, reason, emoji }) {
    if (state.mode === 'demo') return { demo: true };
    requireAuth();
    const { error } = await sb.from('game_proposals').insert({
      user_id: state.session.user.id,
      game_title: game,
      sector,
      reason,
      emoji: normalizeEmoji(await resolveUniverseIcon(emoji))
    });
    if (error) throw fail(error, 'Не удалось отправить заявку');
    return { demo: false };
  }

  // ---------------------------------------------------------- universes
  async function loadUniverses() {
    if (state.mode === 'demo') {
      return JSON.parse(JSON.stringify(window.BUILTIN_UNIVERSES || []));
    }
    const { data, error } = await sb.from('universes')
      .select('slug, title, subtitle, folder_label, emoji, is_approved, created_at, created_by')
      .order('created_at', { ascending: true });
    if (error) throw fail(error, 'Не удалось загрузить вселенные');
    return data || [];
  }

  // Создаёт папку вселенной по одобренной заявке (только admin).
  async function createUniverse({ title, subtitle, createdBy, emoji, slug: wantedSlug }) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Только admin может добавлять вселенные');
    const slug = String(wantedSlug || slugify(title)).slice(0, 40);
    if (slug.length < 2) throw new Error('Название слишком короткое — добавьте хотя бы 2 буквы/цифры');

    const { error } = await sb.from('universes').upsert({
      slug,
      title: String(title).slice(0, 60),
      subtitle: String(subtitle || '').slice(0, 120),
      folder_label: slug.toUpperCase().replace(/-/g, '_'),
      emoji: normalizeEmoji(await resolveUniverseIcon(emoji)),
      is_approved: true,
      created_by: createdBy || null
    }, { onConflict: 'slug', ignoreDuplicates: true });

    if (error) throw fail(error, 'Не удалось создать вселенную');
    return slug;
  }

  // Правка папки: иконка, название, подпись. Только admin (RLS universes_admin_update).
  async function updateUniverse(slug, patch) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Только admin может менять вселенные');
    const clean = {};
    if (patch.title != null) clean.title = String(patch.title).trim().slice(0, 60);
    if (patch.subtitle != null) clean.subtitle = String(patch.subtitle).trim().slice(0, 120);
    if (patch.emoji != null) clean.emoji = normalizeEmoji(await resolveUniverseIcon(patch.emoji));
    if (!Object.keys(clean).length) return;
    if (clean.title != null && clean.title.length < 2) throw new Error('Название слишком короткое');
    const { error } = await sb.from('universes').update(clean).eq('slug', slug);
    if (error) throw fail(error, 'Не удалось обновить вселенную');
  }

  // ------------------------------------------------------- admin: users & proposals
  async function loadUsers() {
    if (state.mode === 'demo') return [];
    const { data, error } = await sb.from('users')
      .select('id, username, role, bio, avatar_url, created_at')
      .order('created_at', { ascending: true });
    if (error) throw fail(error, 'Не удалось загрузить пользователей');
    return data || [];
  }

  async function updateUserAsAdmin(id, patch) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Только admin может менять пользователей');
    const { error } = await sb.from('users').update(patch).eq('id', id);
    if (error) {
      if (/duplicate key|users_username_key/i.test(error.message)) throw new Error('Этот позывной уже занят');
      throw fail(error, 'Не удалось обновить пользователя');
    }
  }

  async function loadProposals() {
    if (state.mode === 'demo') return [];
    const { data, error } = await sb.from('game_proposals')
      .select('id, game_title, sector, reason, status, emoji, created_at, user_id, author:users!game_proposals_user_id_fkey(username)')
      .order('created_at', { ascending: false });
    if (error) throw fail(error, 'Не удалось загрузить заявки');
    return (data || []).map(p => ({
      id: p.id,
      game: p.game_title,
      sector: p.sector,
      reason: p.reason,
      status: p.status,
      emoji: normalizeEmoji(p.emoji),
      createdAt: p.created_at,
      userId: p.user_id,
      author: p.author?.username || 'неизвестный'
    }));
  }

  async function setProposalStatus(id, status) {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Только admin может рассматривать заявки');
    const { error } = await sb.from('game_proposals').update({ status }).eq('id', id);
    if (error) throw fail(error, 'Не удалось обновить заявку');
  }

  // ------------------------------------------------------------- stats
  async function testTelegram() {
    requireAuth();
    if (!isAdminProfile()) throw new Error('Тест доступен только admin.');
    const { data, error } = await sb.functions.invoke('telegram-notify', { body: { test: true } });
    if (error) throw fail(error, 'Edge Function telegram-notify недоступна');
    return data;
  }

  function isAdminProfile() {
    return String(state.profile?.role || '').toUpperCase() === 'ADMIN';
  }

  async function siteStats() {
    if (state.mode === 'demo') {
      const list = window.INITIAL_REPORTS || [];
      return { reports: list.length, researchers: 0, votes: 0, articles: (window.DEMO_ARTICLES || []).length };
    }
    const { data, error } = await sb.rpc('public_stats');
    if (error) return { reports: 0, researchers: 0, votes: 0, articles: 0 };
    return data?.[0] || { reports: 0, researchers: 0, votes: 0, articles: 0 };
  }

  return {
    get mode() { return state.mode; },
    get isLive() { return state.mode === 'live'; },
    get session() { return state.session; },
    get profile() { return state.profile; },
    get userId() { return state.session?.user?.id || null; },
    config: cfg,
    init, signUp, signIn, signInWithDiscord, signOut, updateProfile, loadProfile, myComments,
    loadReports, createReport, deleteReport, moderate, approveReport, rejectReport, unpublishReport,
    rate, comment, commentReaction, fetchExtras,
    loadArticles, getArticle, createArticle, createProposal, siteStats, testTelegram,
    getProfile, searchProfiles, myFriends, addFriend, removeFriend, changePassword,
    userReports, userArticles, loadReposts, addRepost, removeRepost,
    loadShowcase, addShowcase, removeShowcase, submitArticle, myArticles,
    articleQueue, moderateArticle, deleteArticle, deleteUserProfile, uploadProfileMedia,
    linkDiscord, unlinkDiscord, syncDiscordIdentity, needsDiscord2fa, startDiscord2fa,
    completeDiscord2fa, tfaConfirmed, clearTfaConfirmed, markTfaConfirmed,
    loadUniverses, createUniverse, updateUniverse,
    loadUsers, updateUserAsAdmin, loadProposals, setProposalStatus,
    onAuthChange(cb) { authListeners.push(cb); },
    slugify, normalizeEmoji
  };
})();
