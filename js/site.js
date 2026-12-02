/* Hub logic: language, filters, search, grid rendering. */

const I18N = {
  ru: {
    docTitle: "demorix.dev — каталог проектов",
    catalogue: "каталог проектов",
    coffee: "купи мне кофе",
    eyebrow: "{{n}} проектов · 2025—2026",
    h1a: "Всё, что я собрал.",
    h1b: "Нажми — откроется.",
    lead: "Игры, сайты, десктопные приложения и моды. Браузерные открываются сразу, остальные — с описанием, стеком и тем, где их взять.",
    search: "поиск по проектам…",
    empty: "Ничего не нашлось. Попробуй другое слово.",
    foot: "Сайт-каталог: всё остальное — по клику на карточку.",
    all: "все",
    chips: { game: "игры", site: "сайты", app: "приложения", mod: "моды" },
    nouns: {
      game: ["игра", "игры", "игр"],
      site: ["сайт", "сайта", "сайтов"],
      app: ["приложение", "приложения", "приложений"],
      mod: ["мод", "мода", "модов"]
    },
    open: "открыть",
    detail: "подробнее",
    projects: ["проект", "проекта", "проектов"],
    back: "← все проекты",
    about: "о проекте",
    what: "что внутри",
    stack: "стек",
    openProject: "открыть проект",
    live: "живая версия",
    repo: "исходники",
    download: "скачать",
    localNote: "Проект живёт локально: сборка не выложена в открытый доступ. Описание и скриншоты — здесь, подробности по запросу."
  },
  en: {
    docTitle: "demorix.dev — project catalogue",
    catalogue: "project catalogue",
    coffee: "buy me a coffee",
    eyebrow: "{{n}} projects · 2025—2026",
    h1a: "Everything I built.",
    h1b: "Click it — it opens.",
    lead: "Games, sites, desktop apps and mods. Browser ones open right away; the rest come with a description, stack and where to get them.",
    search: "search projects…",
    empty: "Nothing found. Try another word.",
    foot: "A catalogue site: everything else is one click away.",
    all: "all",
    chips: { game: "games", site: "sites", app: "apps", mod: "mods" },
    nouns: {
      game: ["game", "games", "games"],
      site: ["site", "sites", "sites"],
      app: ["app", "apps", "apps"],
      mod: ["mod", "mods", "mods"]
    },
    open: "open",
    detail: "details",
    projects: ["project", "projects", "projects"],
    back: "← all projects",
    about: "about",
    what: "what's inside",
    stack: "stack",
    openProject: "open project",
    live: "live version",
    repo: "source",
    download: "download",
    localNote: "This project lives locally: the build is not public. Description and screenshots are here; details on request."
  },
  es: {
    docTitle: "demorix.dev — catálogo de proyectos",
    catalogue: "catálogo de proyectos",
    coffee: "invítame un café",
    eyebrow: "{{n}} proyectos · 2025—2026",
    h1a: "Todo lo que construí.",
    h1b: "Pulsa y se abre.",
    lead: "Juegos, sitios, apps de escritorio y mods. Los de navegador se abren al instante; el resto trae descripción, stack y dónde conseguirlo.",
    search: "buscar proyectos…",
    empty: "No se encontró nada. Prueba otra palabra.",
    foot: "Un catálogo: todo lo demás está a un clic.",
    all: "todos",
    chips: { game: "juegos", site: "sitios", app: "apps", mod: "mods" },
    nouns: {
      game: ["juego", "juegos", "juegos"],
      site: ["sitio", "sitios", "sitios"],
      app: ["app", "apps", "apps"],
      mod: ["mod", "mods", "mods"]
    },
    open: "abrir",
    detail: "detalles",
    projects: ["proyecto", "proyectos", "proyectos"],
    back: "← todos los proyectos",
    about: "sobre el proyecto",
    what: "qué incluye",
    stack: "stack",
    openProject: "abrir proyecto",
    live: "versión en vivo",
    repo: "código",
    download: "descargar",
    localNote: "El proyecto vive en local: la build no es pública. Aquí están la descripción y las capturas; detalles a pedido."
  }
};

const LANGS = ["ru", "en", "es"];
const STORE_KEY = "hub_lang";

function detectLang() {
  const saved = localStorage.getItem(STORE_KEY);
  if (saved && LANGS.includes(saved)) return saved;
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || "ru";
  const low = nav.toLowerCase();
  if (low.startsWith("es")) return "es";
  if (low.startsWith("ru") || low.startsWith("be") || low.startsWith("uk")) return "ru";
  return "en";
}

let LANG = detectLang();
const t = (key) => (I18N[LANG] || I18N.ru)[key];

function plural(n, forms) {
  if (LANG === "ru") {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
    return forms[2];
  }
  return n === 1 ? forms[0] : forms[2];
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ── state ────────────────────────────────────────────────── */
let filter = "all";
let query = "";

const grid = document.getElementById("grid");
const emptyEl = document.getElementById("empty");
const chipsEl = document.getElementById("chips");
const qEl = document.getElementById("q");
const clearEl = document.getElementById("clear");
const statsEl = document.getElementById("stats");
const counterEl = document.getElementById("counter");

function kindLabel(kind) {
  return (KIND_LABEL[kind] && KIND_LABEL[kind][LANG]) || kind;
}
function statusLabel(st) {
  return (STATUS_LABEL[st] && STATUS_LABEL[st][LANG]) || st;
}

function matches(p) {
  if (filter !== "all" && p.kind !== filter) return false;
  if (!query) return true;
  const q = query.toLowerCase();
  const hay = [
    p.name, p.year, p.stack.join(" "),
    p[LANG] ? p[LANG].tag : "", p[LANG] ? p[LANG].desc : "",
    kindLabel(p.kind)
  ].join(" ").toLowerCase();
  return hay.includes(q);
}

function cardHTML(p) {
  const loc = p[LANG] || p.ru;
  const href = p.href || `project.html?p=${encodeURIComponent(p.slug)}`;
  const ext = /^https?:\/\//i.test(href);
  const dl = (typeof DOWNLOADS !== "undefined" && DOWNLOADS[p.slug]) || null;
  return `
    <article class="card" data-slug="${p.slug}">
      <a class="card-hit" href="${href}" aria-label="${esc(p.name)}"${ext ? ' target="_blank" rel="noopener"' : ""}></a>
      <div class="card-thumb">
        <img src="${p.thumb}" alt="${esc(p.name)}" loading="lazy" decoding="async">
        <span class="badge">${esc(kindLabel(p.kind))}</span>
        <span class="status ${p.status}">${esc(statusLabel(p.status))}</span>
      </div>
      <div class="card-body">
        <div class="card-head">
          <h3 class="card-title">${esc(p.name)}</h3>
          <span class="card-year">${esc(p.year)}</span>
        </div>
        <p class="card-tag">${esc(loc.tag)}</p>
        <div class="card-foot">
          <span>${esc(p.href ? t("open") : t("detail"))}</span>
          <span class="card-go">→</span>
        </div>
        ${dl ? `<a class="dl" href="${dl.url}" target="_blank" rel="noopener" download>⤓ ${esc(dl.size)}</a>` : ""}
      </div>
    </article>`;
}

function wireCoffee() {
  const a = document.getElementById("coffee");
  if (!a) return;
  const url = (window.SITE && window.SITE.donateUrl) || "";
  if (!url) { a.hidden = true; return; }
  a.href = url;
  a.hidden = false;
}

function applyStatic() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const val = t(el.dataset.i18n);
    if (typeof val === "string") el.textContent = val.replace("{{n}}", PROJECTS.length);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
}

function render() {
  const list = PROJECTS.filter(matches);
  grid.innerHTML = list.map(cardHTML).join("");
  emptyEl.hidden = list.length > 0;
  counterEl.textContent = `${list.length} ${plural(list.length, t("projects"))}`;
  document.documentElement.lang = LANG;
  document.title = t("docTitle");
  qEl.setAttribute("aria-label", t("search"));
  emptyEl.textContent = t("empty");
}

function renderStats() {
  const counts = { game: 0, site: 0, app: 0, mod: 0 };
  PROJECTS.forEach((p) => { counts[p.kind] = (counts[p.kind] || 0) + 1; });
  statsEl.innerHTML = Object.keys(counts)
    .filter((k) => counts[k] > 0)
    .map((k) => {
      const nouns = (I18N[LANG] || I18N.ru).nouns[k];
      return `<span class="stat"><b>${counts[k]}</b> ${esc(plural(counts[k], nouns))}</span>`;
    })
    .join("");
}

function renderChips() {
  const kinds = ["all", "game", "site", "app", "mod"];
  chipsEl.innerHTML = kinds.map((k) => {
    const n = k === "all" ? PROJECTS.length : PROJECTS.filter((p) => p.kind === k).length;
    const label = k === "all" ? t("all") : (t("chips")[k] || k);
    return `<button type="button" class="chip${filter === k ? " on" : ""}" data-filter="${k}" role="tab" aria-selected="${filter === k}">${esc(label)}<i>${n}</i></button>`;
  }).join("");
}

function setLang(lang) {
  if (!LANGS.includes(lang)) return;
  LANG = lang;
  localStorage.setItem(STORE_KEY, lang);
  document.querySelectorAll(".lang button").forEach((b) => {
    b.classList.toggle("on", b.dataset.lang === lang);
  });
  applyStatic();
  wireCoffee();
  renderStats();
  renderChips();
  render();
}

/* ── events ───────────────────────────────────────────────── */
chipsEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  filter = btn.dataset.filter;
  renderChips();
  render();
});

qEl.addEventListener("input", () => {
  query = qEl.value.trim();
  clearEl.hidden = !query;
  render();
});

clearEl.addEventListener("click", () => {
  qEl.value = "";
  query = "";
  clearEl.hidden = true;
  qEl.focus();
  render();
});

document.querySelectorAll(".lang button").forEach((b) => {
  b.addEventListener("click", () => setLang(b.dataset.lang));
});

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== qEl) {
    e.preventDefault();
    qEl.focus();
  }
  if (e.key === "Escape" && document.activeElement === qEl) {
    qEl.value = "";
    query = "";
    clearEl.hidden = true;
    render();
    qEl.blur();
  }
});

/* easter egg: five clicks on the logo toggle the VHS scanlines */
(function easterEgg() {
  const logo = document.querySelector("[data-logo]");
  if (!logo) return;
  let hits = 0, timer = null;
  if (localStorage.getItem("hub_scan") === "1") document.body.classList.add("scan-on");
  logo.addEventListener("click", (e) => {
    hits += 1;
    clearTimeout(timer);
    timer = setTimeout(() => { hits = 0; }, 1200);
    if (hits >= 5) {
      hits = 0;
      e.preventDefault();
      const on = document.body.classList.toggle("scan-on");
      localStorage.setItem("hub_scan", on ? "1" : "0");
    }
  });
})();

/* boot */
document.querySelectorAll(".lang button").forEach((b) => {
  b.classList.toggle("on", b.dataset.lang === LANG);
});
setLang(LANG);
