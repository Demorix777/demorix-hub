/* Detail page: renders one project from ?p=<slug> */

const T = {
  ru: {
    back: "← все проекты", about: "о проекте", what: "что внутри", stack: "стек",
    openProject: "войти", live: "живая версия", repo: "исходники", download: "скачать",
    localNote: "Проект живёт локально: сборка не выложена в открытый доступ. Описание и скриншоты — здесь, подробности по запросу.",
    notFound: "Такого проекта нет. Вернись к каталогу.",
    catalogue: "каталог проектов", coffee: "купи мне кофе",
    year: "год", kind: "тип"
  },
  en: {
    back: "← all projects", about: "about", what: "what's inside", stack: "stack",
    openProject: "enter", live: "live version", repo: "source", download: "download",
    localNote: "This project lives locally: the build is not public. Description and screenshots are here; details on request.",
    notFound: "No such project. Go back to the catalogue.",
    catalogue: "project catalogue", coffee: "buy me a coffee",
    year: "year", kind: "kind"
  },
  es: {
    back: "← todos los proyectos", about: "sobre el proyecto", what: "qué incluye", stack: "stack",
    openProject: "entrar", live: "versión en vivo", repo: "código", download: "descargar",
    localNote: "El proyecto vive en local: la build no es pública. Aquí están la descripción y las capturas; detalles a pedido.",
    notFound: "Ese proyecto no existe. Vuelve al catálogo.",
    catalogue: "catálogo de proyectos", coffee: "invítame un café",
    year: "año", kind: "tipo"
  }
};

const EXTRA_LINKS = {
  completionist: [
    { key: "download", url: "https://github.com/Demorix777/completionist-releases/releases/latest" },
    { key: "live", url: "https://demorix777.github.io/completionist-site/" }
  ],
  grind: [
    { key: "live", url: "https://demorix777.github.io/demorix-grind/" },
    { key: "repo", url: "https://github.com/Demorix777/demorix-grind" }
  ],
  signal: [
    { key: "repo", url: "https://github.com/Demorix777/signal-receiver" }
  ]
};

const LANGS = ["ru", "en", "es"];

function pickLang() {
  const saved = localStorage.getItem("hub_lang");
  if (saved && LANGS.includes(saved)) return saved;
  const nav = ((navigator.languages && navigator.languages[0]) || navigator.language || "ru").toLowerCase();
  if (nav.startsWith("es")) return "es";
  if (nav.startsWith("ru") || nav.startsWith("be") || nav.startsWith("uk")) return "ru";
  return "en";
}

let LANG = pickLang();
const s = (k) => (T[LANG] || T.ru)[k];

function esc(v) {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const root = document.getElementById("detail");
const slug = new URLSearchParams(location.search).get("p");
const project = PROJECTS.find((p) => p.slug === slug);

function kindLabel(k) { return (KIND_LABEL[k] && KIND_LABEL[k][LANG]) || k; }
function statusLabel(k) { return (STATUS_LABEL[k] && STATUS_LABEL[k][LANG]) || k; }

function wireCoffee() {
  const a = document.getElementById("coffee");
  const sub = document.getElementById("wm-sub");
  if (sub) sub.textContent = s("catalogue");
  const span = a && a.querySelector("span");
  if (span) span.textContent = s("coffee");
  if (!a) return;
  const url = (window.SITE && window.SITE.donateUrl) || "";
  if (!url) { a.hidden = true; return; }
  a.href = url;
  a.hidden = false;
}

function paint() {
  document.documentElement.lang = LANG;
  wireCoffee();
  document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === LANG));
  if (localStorage.getItem("hub_scan") === "1") document.body.classList.add("scan-on");

  if (!project) {
    root.innerHTML = `<a class="back" href="./">${esc(s("back"))}</a><h1>404</h1><p class="detail-desc">${esc(s("notFound"))}</p>`;
    document.title = "404 — DEMORIX";
    return;
  }

  const loc = project[LANG] || project.ru;
  document.title = `${project.name} — DEMORIX`;

  const dl = (typeof DOWNLOADS !== "undefined" && DOWNLOADS[project.slug]) || null;
  const actions = [];
  if (dl) {
    actions.push(`<a class="btn" href="${dl.url}" target="_blank" rel="noopener" download>${esc(s("download"))} · ${esc(dl.size)}</a>`);
  }
  if (project.href) {
    const ext = /^https?:\/\//i.test(project.href);
    actions.push(`<a class="${dl ? "btn ghost" : "btn"}" href="${project.href}"${ext ? ' target="_blank" rel="noopener"' : ""}>${esc(s("openProject"))} →</a>`);
  }
  (EXTRA_LINKS[project.slug] || []).forEach((l) => {
    const cls = l.key === "download" ? "btn" : "btn ghost";
    actions.push(`<a class="${cls}" href="${l.url}" target="_blank" rel="noopener">${esc(s(l.key))}</a>`);
  });
  if (!project.href && !dl && !(EXTRA_LINKS[project.slug] || []).length) {
    actions.push(`<a class="btn ghost" href="./">${esc(s("back"))}</a>`);
  }

  root.innerHTML = `
    <a class="back" href="./">${esc(s("back"))}</a>
    <div class="detail-thumb"><img src="${project.thumb}" alt="${esc(project.name)}"></div>
    <h1>${esc(project.name)}</h1>
    <div class="detail-meta">
      <span class="pill accent">${esc(kindLabel(project.kind))}</span>
      <span class="pill">${esc(statusLabel(project.status))}</span>
      <span class="pill">${esc(project.year)}</span>
      ${dl ? `<span class="pill accent">${esc(dl.os)} · ${esc(dl.size)}</span>` : ""}
    </div>
    <p class="detail-desc">${esc(loc.desc)}</p>
    <h2>${esc(s("what"))}</h2>
    <ul class="features">${loc.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
    <h2>${esc(s("stack"))}</h2>
    <div class="stack">${project.stack.map((x) => `<span>${esc(x)}</span>`).join("")}</div>
    <div class="actions">${actions.join("")}</div>
    ${!dl && !project.href ? `<p class="note">${esc(s("localNote"))}</p>` : ""}
  `;
}

document.querySelectorAll(".lang button").forEach((b) => {
  b.addEventListener("click", () => {
    LANG = b.dataset.lang;
    localStorage.setItem("hub_lang", LANG);
    paint();
  });
});

paint();

if (!localStorage.getItem("hub_lang") && window.openLangChooser) {
  window.openLangChooser({
    key: "hub_lang",
    accent: "#c8ff5e",
    onPick: function (l) { LANG = l; paint(); }
  });
}
