/* ============================================================
   Выбор языка при первом заходе.
   Показывается один раз: выбор лежит в localStorage под ключом,
   который передаёт сайт (demorix_lang / hub_lang). Дальше язык
   берётся оттуда, а поменять его можно в шапке.
   ============================================================ */
(function () {
  "use strict";

  var KEY = {
    ru: { kicker: "язык", title: "На каком языке смотреть сайт?", sub: "Определили по браузеру: {lang}. Поменять можно в любой момент в шапке.", skip: "Оставить {lang}" },
    en: { kicker: "language", title: "Which language should the site use?", sub: "Detected from your browser: {lang}. You can change it any time in the header.", skip: "Keep {lang}" },
    es: { kicker: "idioma", title: "¿En qué idioma quieres ver el sitio?", sub: "Detectado por tu navegador: {lang}. Puedes cambiarlo cuando quieras en la cabecera.", skip: "Mantener {lang}" }
  };
  var NAMES = { ru: "Русский", en: "English", es: "Español" };
  var CODES = { ru: "RU", en: "EN", es: "ES" };

  function detect() {
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < list.length; i++) {
      var c = String(list[i] || "").toLowerCase();
      if (c.indexOf("es") === 0) return "es";
      if (c.indexOf("ru") === 0 || c.indexOf("be") === 0 || c.indexOf("uk") === 0 || c.indexOf("kk") === 0) return "ru";
      if (c.indexOf("en") === 0) return "en";
    }
    return "en";
  }

  function css(accent) {
    return [
      ".lc-wrap{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,8,10,.82);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}",
      ".lc-card{width:min(440px,100%);border-radius:18px;border:1px solid " + accent + "38;background:#14141a;padding:24px;box-shadow:0 40px 90px rgba(0,0,0,.6);font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
      ".lc-kicker{margin:0;font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:#8a8578}",
      ".lc-title{margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:23px;line-height:1.25;color:#ece8e2}",
      ".lc-sub{margin:8px 0 0;font-size:13px;line-height:1.55;color:#969188}",
      ".lc-opts{display:grid;gap:8px;margin-top:18px}",
      ".lc-opts button{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 15px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#d9d4ca;font-size:14px;font-family:inherit;text-align:left;cursor:pointer;transition:border-color .2s,background .2s,color .2s}",
      ".lc-opts button:hover{border-color:" + accent + "80;background:" + accent + "17}",
      ".lc-opts button.on{border-color:" + accent + "a6;background:" + accent + "21;color:" + accent + "}",
      ".lc-opts button i{font-style:normal;font-size:10px;letter-spacing:.14em;color:#8a8578}",
      ".lc-skip{margin-top:14px;padding:0;border:0;background:none;color:#8a8578;font-family:inherit;font-size:12px;text-decoration:underline;cursor:pointer}",
      ".lc-skip:hover{color:#c9c3b6}",
      "@media (max-width:420px){.lc-card{padding:20px}.lc-title{font-size:20px}}"
    ].join("");
  }

  function open(opts) {
    opts = opts || {};
    var key = opts.key || "site_lang";
    var accent = opts.accent || "#c8ff5e";
    var auto = detect();
    var tr = KEY[auto] || KEY.en;
    var pick = typeof opts.onPick === "function" ? opts.onPick : null;
    var save = function (code) {
      try { localStorage.setItem(key, code); } catch (e) {}
      if (pick) pick(code);
    };

    var style = document.createElement("style");
    style.textContent = css(accent);
    document.head.appendChild(style);

    var wrap = document.createElement("div");
    wrap.className = "lc-wrap";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.innerHTML =
      '<div class="lc-card">' +
        '<p class="lc-kicker">' + tr.kicker + '</p>' +
        '<h2 class="lc-title">' + tr.title + '</h2>' +
        '<p class="lc-sub">' + tr.sub.replace("{lang}", NAMES[auto]) + '</p>' +
        '<div class="lc-opts">' +
          Object.keys(NAMES).map(function (code) {
            return '<button type="button" data-l="' + code + '"' + (code === auto ? ' class="on"' : '') + '>' +
              '<span>' + NAMES[code] + '</span><i>' + CODES[code] + '</i></button>';
          }).join("") +
        '</div>' +
        '<button type="button" class="lc-skip">' + tr.skip.replace("{lang}", NAMES[auto]) + '</button>' +
      '</div>';
    document.body.appendChild(wrap);

    var close = function () {
      wrap.parentNode && wrap.parentNode.removeChild(wrap);
      document.removeEventListener("keydown", onKey);
    };
    var onKey = function (e) { if (e.key === "Escape") { save(auto); close(); } };

    wrap.querySelectorAll(".lc-opts button").forEach(function (b) {
      b.addEventListener("click", function () { save(b.dataset.l); close(); });
    });
    wrap.querySelector(".lc-skip").addEventListener("click", function () { save(auto); close(); });
    document.addEventListener("keydown", onKey);
    var first = wrap.querySelector(".lc-opts button.on") || wrap.querySelector(".lc-opts button");
    if (first) first.focus();
  }

  window.openLangChooser = open;
  window.detectSiteLang = detect;
})();
