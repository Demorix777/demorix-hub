/* ============================================================
   ASO_ACCOUNTS — аккаунты сайта.
   Два режима:
     • demo (Supabase не подключён) — полноценные локальные аккаунты
       в localStorage: регистрация, вход, пароль, 2FA, уникальные ники.
     • live — обёртка над Store/Supabase (см. app.js), здесь только
       утилиты: ранги, репутация, проверки и TOTP.
   Пароли в demo хэшируются (SHA-256 + соль); plaintext не хранится.
   ============================================================ */
(function () {
  const AKEY = 'aso_accounts_v2';
  const SKEY = 'aso_session_v2';
  const MIN_NICK = 4;
  const MAX_NICK = 32;
  // В demo-режиме эти позывные получают роль ADMIN (для админки и выдачи фонов).
  // В live роль выдаётся в базе (supabase/promote_admin.sql).
  const DEMO_ADMINS = ['demor1313', 'demorix777', 'demorian', 'admin'];
  const isDemoAdmin = name => DEMO_ADMINS.includes(String(name || '').trim().toLowerCase());

  // ------------------------------------------------------------ TOTP (base32)
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function b32encode(bytes) {
    let bits = 0, value = 0, out = '';
    for (const b of bytes) {
      value = (value << 8) | b;
      bits += 8;
      while (bits >= 5) {
        out += B32[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
  }

  function b32decode(str) {
    const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0, value = 0;
    const out = [];
    for (const ch of clean) {
      const idx = B32.indexOf(ch);
      if (idx < 0) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        out.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return new Uint8Array(out);
  }

  function randomBytes(n) {
    const arr = new Uint8Array(n);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (let i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 256);
    return arr;
  }

  async function hmacSha1(keyBytes, msgBytes) {
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return null;
    const key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const sig = await subtle.sign('HMAC', key, msgBytes);
    return new Uint8Array(sig);
  }

  async function totpAt(secret, counter) {
    const key = b32decode(secret);
    const msg = new Uint8Array(8);
    let c = counter;
    for (let i = 7; i >= 0; i--) { msg[i] = c & 0xff; c = Math.floor(c / 256); }
    const mac = await hmacSha1(key, msg);
    if (!mac) return null;
    const off = mac[mac.length - 1] & 0x0f;
    const code = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
    return String(code % 1000000).padStart(6, '0');
  }

  // Простой fallback-хэш, если crypto.subtle недоступен (file://)
  function weakHash(str) {
    let h1 = 0x811c9dc5, h2 = 0x1000193;
    for (let i = 0; i < str.length; i++) {
      h1 ^= str.charCodeAt(i);
      h1 = Math.imul(h1, 16777619) >>> 0;
      h2 = (Math.imul(h2 ^ str.charCodeAt(i), 2654435761)) >>> 0;
    }
    return 'w' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  async function hashPassword(password, salt) {
    const data = `${salt}::${password}`;
    const subtle = window.crypto && window.crypto.subtle;
    if (subtle && window.TextEncoder) {
      const buf = await subtle.digest('SHA-256', new TextEncoder().encode(data));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return weakHash(data);
  }

  // ------------------------------------------------------------ storage
  function readAccounts() {
    try {
      const raw = localStorage.getItem(AKEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function writeAccounts(list) {
    try { localStorage.setItem(AKEY, JSON.stringify(list)); } catch (e) {}
  }

  function normalizeNick(name) {
    return String(name || '').trim().replace(/\s+/g, ' ');
  }

  const NICK_RE = /^[A-Za-zА-Яа-яЁё0-9 _.\-\[\]()]+$/u;

  function nickError(name) {
    const n = normalizeNick(name);
    if (!n) return 'Позывной не может быть пустым.';
    if (n.length < MIN_NICK) return `Позывной слишком короткий: минимум ${MIN_NICK} символа.`;
    if (n.length > MAX_NICK) return `Позывной слишком длинный: максимум ${MAX_NICK} символов.`;
    if (!NICK_RE.test(n)) return 'В позывном можно использовать буквы, цифры, пробел, точку, дефис и скобки.';
    if (/^(гость|guest|admin|админ|system|root)/i.test(n)) return 'Этот позывной зарезервирован станцией.';
    return '';
  }

  function pwError(pw) {
    const p = String(pw || '');
    if (p.length < 8) return 'Пароль короче 8 символов.';
    if (!/[A-Za-zА-Яа-я]/.test(p) || !/[0-9]/.test(p)) return 'Пароль должен содержать буквы и хотя бы одну цифру.';
    return '';
  }

  function nicknameTaken(name, exceptId) {
    const n = normalizeNick(name).toLowerCase();
    return readAccounts().some(a => a.id !== exceptId && String(a.username || '').toLowerCase() === n);
  }

  function publicProfile(acc) {
    if (!acc) return null;
    return {
      id: acc.id,
      username: acc.username,
      email: acc.email || '',
      avatar: acc.avatar || '🎮',
      bio: acc.bio || '',
      motto: acc.motto || '',
      role: acc.role || 'RESEARCHER',
      platform: 'local',
      createdAt: acc.createdAt,
      require2fa: Boolean(acc.require2fa),
      has2fa: Boolean(acc.totpSecret)
    };
  }

  // ------------------------------------------------------------ ranks
  const RANKS = [
    { key: 'rookie', min: 0,   ru: 'НОВИЧОК',          en: 'ROOKIE',          es: 'NOVATO',          cls: 'rank-rookie' },
    { key: 'intern', min: 12,  ru: 'СТАЖЁР',           en: 'INTERN',          es: 'BECARIO',         cls: 'rank-intern' },
    { key: 'skeptic', min: 35, ru: 'СКЕПТИК',          en: 'SKEPTIC',         es: 'ESCÉPTICO',       cls: 'rank-skeptic' },
    { key: 'senior', min: 90,  ru: 'СТАРШИЙ СКЕПТИК',  en: 'SENIOR SKEPTIC',  es: 'ESCÉPTICO MAYOR', cls: 'rank-senior' },
    { key: 'keeper', min: 200, ru: 'ХРАНИТЕЛЬ АРХИВА', en: 'ARCHIVE KEEPER',  es: 'GUARDIÁN DEL ARCHIVO', cls: 'rank-keeper' }
  ];

  function rankFor(points, role) {
    if (String(role || '').toUpperCase() === 'ADMIN') {
      return { key: 'admin', ru: 'АДМИН', en: 'ADMIN', es: 'ADMIN', cls: 'rank-admin' };
    }
    let cur = RANKS[0];
    for (const r of RANKS) if (points >= r.min) cur = r;
    return cur;
  }

  function nextRank(points) {
    return RANKS.find(r => r.min > points) || null;
  }

  // ------------------------------------------------------------ account API
  const ASO_ACCOUNTS = {
    MIN_NICK, MAX_NICK, RANKS,

    nicknameTaken, nickError, pwError, normalizeNick, rankFor, nextRank,
    readAccounts, publicProfile, isDemoAdmin, DEMO_ADMINS,

    session() {
      try {
        const raw = localStorage.getItem(SKEY);
        if (!raw) return null;
        const { userId } = JSON.parse(raw);
        const acc = readAccounts().find(a => a.id === userId);
        if (!acc) { localStorage.removeItem(SKEY); return null; }
        return publicProfile(acc);
      } catch (e) { return null; }
    },

    _setSession(id) {
      try {
        if (!id) localStorage.removeItem(SKEY);
        else localStorage.setItem(SKEY, JSON.stringify({ userId: id, at: Date.now() }));
      } catch (e) {}
    },

    async register({ email, password, username, bio }) {
      const nick = normalizeNick(username);
      const nErr = nickError(nick);
      if (nErr) throw new Error(nErr);
      if (nicknameTaken(nick)) throw new Error('Этот позывной уже занят на станции — выберите другой.');
      const pErr = pwError(password);
      if (pErr) throw new Error(pErr);
      const mail = String(email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
        throw new Error('Укажите корректный e-mail.');
      }
      const accounts = readAccounts();
      if (accounts.some(a => String(a.email || '').toLowerCase() === mail)) {
        throw new Error('На этот e-mail уже зарегистрирован аккаунт — войдите или возьмите другой адрес.');
      }
      const salt = Array.from(randomBytes(12)).map(b => b.toString(16).padStart(2, '0')).join('');
      const acc = {
        id: 'usr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        email: String(email).trim().toLowerCase(),
        salt,
        pass: await hashPassword(password, salt),
        username: nick,
        bio: String(bio || '').slice(0, 160),
        avatar: '🎮',
        motto: '',
        role: isDemoAdmin(nick) ? 'ADMIN' : 'RESEARCHER',
        createdAt: new Date().toISOString(),
        require2fa: false,
        totpSecret: ''
      };
      accounts.push(acc);
      writeAccounts(accounts);
      this._setSession(acc.id);
      return publicProfile(acc);
    },

    async signIn({ email, password }) {
      const login = String(email || '').trim().toLowerCase();
      const acc = readAccounts().find(a =>
        a.email === login || String(a.username || '').toLowerCase() === login
      );
      if (!acc) throw new Error('Аккаунт не найден. Проверьте e-mail или позывной.');
      const hash = await hashPassword(password, acc.salt);
      if (hash !== acc.pass) throw new Error('Неверный пароль.');
      if (isDemoAdmin(acc.username) && acc.role !== 'ADMIN') {
        acc.role = 'ADMIN';
        writeAccounts(readAccounts().map(a => (a.id === acc.id ? acc : a)));
      }
      if (acc.require2fa && acc.totpSecret) return { needs2fa: true, userId: acc.id };
      this._setSession(acc.id);
      return { profile: publicProfile(acc) };
    },

    signOut() { this._setSession(null); },

    async verify2fa(userId, code) {
      const acc = readAccounts().find(a => a.id === userId);
      if (!acc || !acc.totpSecret) throw new Error('Второй фактор не настроен.');
      const ok = await this.checkTotp(acc.totpSecret, code);
      if (!ok) throw new Error('Код неверный или истёк. Обновите код в приложении.');
      this._setSession(acc.id);
      return publicProfile(acc);
    },

    async update(patch) {
      const cur = this.session();
      if (!cur) throw new Error('Сначала войдите в аккаунт.');
      const accounts = readAccounts();
      const acc = accounts.find(a => a.id === cur.id);
      if (!acc) throw new Error('Аккаунт не найден.');

      if (patch.username != null) {
        const nick = normalizeNick(patch.username);
        const nErr = nickError(nick);
        if (nErr) throw new Error(nErr);
        if (nicknameTaken(nick, acc.id)) throw new Error('Этот позывной уже занят — выберите другой.');
        acc.username = nick;
      }
      if (patch.bio != null) acc.bio = String(patch.bio).slice(0, 160);
      if (patch.motto != null) acc.motto = String(patch.motto).slice(0, 80);
      if (patch.avatar != null) acc.avatar = String(patch.avatar).slice(0, 300);
      if (patch.password) {
        const pErr = pwError(patch.password);
        if (pErr) throw new Error(pErr);
        acc.salt = Array.from(randomBytes(12)).map(b => b.toString(16).padStart(2, '0')).join('');
        acc.pass = await hashPassword(patch.password, acc.salt);
      }
      writeAccounts(accounts);
      return publicProfile(acc);
    },

    // Смена пароля с проверкой текущего (demo-аккаунты в localStorage).
    async changePassword(current, next) {
      const cur = this.session();
      if (!cur) throw new Error('Сначала войдите в аккаунт.');
      const accounts = readAccounts();
      const acc = accounts.find(x => x.id === cur.id);
      if (!acc) throw new Error('Аккаунт не найден.');
      const hash = await hashPassword(String(current || ''), acc.salt);
      if (hash !== acc.pass) throw new Error('Текущий пароль неверный.');
      const nextPw = String(next || '');
      const pErr = pwError(nextPw);
      if (pErr) throw new Error(pErr);
      if (nextPw === String(current || '')) throw new Error('Новый пароль совпадает с текущим.');
      acc.salt = Array.from(randomBytes(12)).map(b => b.toString(16).padStart(2, '0')).join('');
      acc.pass = await hashPassword(nextPw, acc.salt);
      writeAccounts(accounts);
      return true;
    },

    // ---- 2FA
    async checkTotp(secret, code) {
      const c = String(code || '').replace(/\D/g, '');
      if (c.length !== 6) return false;
      const step = Math.floor(Date.now() / 30000);
      for (const delta of [-1, 0, 1]) {
        const expected = await totpAt(secret, step + delta);
        if (expected && expected === c) return true;
      }
      return false;
    },

    currentTotp(secret) {
      return totpAt(secret, Math.floor(Date.now() / 30000));
    },

    newSecret() {
      return b32encode(randomBytes(20));
    },

    otpauthUrl(username, secret) {
      const label = encodeURIComponent(`TheSkepticReport:${username}`);
      return `otpauth://totp/${label}?secret=${secret}&issuer=TheSkepticReport&algorithm=SHA1&digits=6&period=30`;
    },

    // Включает 2FA после проверки кода из приложения.
    async enable2fa(secret, code) {
      const cur = this.session();
      if (!cur) throw new Error('Сначала войдите в аккаунт.');
      const ok = await this.checkTotp(secret, code);
      if (!ok) throw new Error('Код не совпал. Проверьте время на телефоне и попробуйте снова.');
      const accounts = readAccounts();
      const acc = accounts.find(a => a.id === cur.id);
      acc.totpSecret = secret;
      acc.require2fa = true;
      writeAccounts(accounts);
      return publicProfile(acc);
    },

    disable2fa() {
      const cur = this.session();
      if (!cur) throw new Error('Сначала войдите в аккаунт.');
      const accounts = readAccounts();
      const acc = accounts.find(a => a.id === cur.id);
      acc.totpSecret = '';
      acc.require2fa = false;
      writeAccounts(accounts);
      return publicProfile(acc);
    },

    // ---- репутация аккаунта
    // Начисляем за принятые отчёты, полученные голоса и комментарии.
    reputation(username, reports) {
      const name = String(username || '').toLowerCase();
      const list = (reports || []).filter(r => String(r.author || '').toLowerCase() === name);
      let votes = 0, sum = 0, comments = 0;
      list.forEach(r => {
        const s = Object.values(r.userRatings || {}).map(Number).filter(n => n > 0);
        votes += s.length;
        sum += s.reduce((a, b) => a + b, 0);
        comments += (r.comments || []).filter(c => String(c.author || '').toLowerCase() === name).length;
      });
      const written = (reports || []).reduce((acc, r) =>
        acc + (r.comments || []).filter(c => String(c.author || '').toLowerCase() === name).length, 0);
      const commentsTotal = comments + written;
      const reportsTotal = list.length;
      const points = Math.round(reportsTotal * 8 + votes * 2 + sum * 1.5 + commentsTotal * 1);
      return {
        points,
        reports: reportsTotal,
        votes,
        avgReceived: votes ? (sum / votes).toFixed(1) : '0.0',
        comments: commentsTotal,
        rank: rankFor(points),
        next: nextRank(points)
      };
    }
  };

  window.ASO_ACCOUNTS = ASO_ACCOUNTS;
})();
