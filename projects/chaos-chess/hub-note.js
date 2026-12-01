/* Оффлайн-плашка для копии CHAOS CHESS в каталоге:
   онлайн-режимы требуют Node-сервер игры, которого здесь нет. */
(function () {
  if (window.top !== window.self) return;
  var lang = (localStorage.getItem("hub_lang") || "ru").slice(0, 2);
  var texts = {
    ru: "Онлайн здесь отключён — в каталоге нет сервера игры. Работают «Играть с ботом» и «Играть вдвоём на одном ПК».",
    en: "Online is off here — the catalogue has no game server. Use \u201cPlay vs bot\u201d or \u201ctwo players, one PC\u201d.",
    es: "El modo online está apagado: el catálogo no tiene servidor. Usa \u201cjugar contra el bot\u201d o \u201cdos jugadores en un PC\u201d."
  };
  var css = document.createElement("style");
  css.textContent = [
    "#hub-note{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483000;",
    "max-width:min(520px,calc(100vw - 40px));padding:8px 30px 8px 12px;",
    "border:1px solid rgba(255,204,102,.45);border-radius:10px;",
    "background:rgba(12,12,10,.94);backdrop-filter:blur(6px);",
    "color:#e7e3d6;font:500 10.5px/1.45 ui-monospace,Consolas,monospace;letter-spacing:.01em;",
    "opacity:.96;transition:opacity .5s}",
    "#hub-note button{position:absolute;right:6px;top:6px;width:20px;height:20px;border:0;border-radius:5px;",
    "background:transparent;color:#8b938a;font:700 13px/1 ui-monospace,monospace;cursor:pointer}",
    "#hub-note button:hover{background:#1b1c18;color:#fff}"
  ].join("");
  document.head.appendChild(css);
  var el = document.createElement("div");
  el.id = "hub-note";
  el.setAttribute("role", "status");
  el.innerHTML = '<button aria-label="close">\u00d7</button><span></span>';
  el.querySelector("span").textContent = texts[lang] || texts.ru;
  el.querySelector("button").addEventListener("click", function () { el.remove(); });
  setTimeout(function () { el.style.opacity = "0"; }, 26000);
  setTimeout(function () { el.remove(); }, 27000);
  document.body.appendChild(el);
})();
