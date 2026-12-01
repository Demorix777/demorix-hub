/* Small "back to catalogue" pill injected into the copied projects.
   Relative path: sits two levels below the hub root. */
(function () {
  if (window.top !== window.self) return;
  var lang = localStorage.getItem("hub_lang") || "ru";
  var labels = { ru: "каталог", en: "catalogue", es: "catálogo" };
  var css = document.createElement("style");
  css.textContent = [
    "#hub-back{position:fixed;left:12px;bottom:12px;z-index:2147483000;",
    "display:inline-flex;align-items:center;gap:7px;padding:8px 12px;",
    "border:1px solid rgba(200,255,94,.35);border-radius:999px;",
    "background:rgba(10,11,12,.86);backdrop-filter:blur(6px);",
    "color:#dfe6d8;font:600 11px/1 ui-monospace,Consolas,monospace;",
    "letter-spacing:.1em;text-transform:uppercase;text-decoration:none;",
    "opacity:0;transform:translateY(6px);transition:opacity .3s,transform .3s}",
    "#hub-back.on{opacity:.85;transform:none}",
    "#hub-back:hover{opacity:1;border-color:#c8ff5e;color:#c8ff5e}",
    "#hub-back b{color:#c8ff5e;font-weight:700}"
  ].join("");
  document.head.appendChild(css);
  var a = document.createElement("a");
  a.id = "hub-back";
  a.href = "../../";
  a.innerHTML = "<b>←</b>" + (labels[lang] || labels.ru);
  a.setAttribute("aria-label", "Back to the project catalogue");
  document.body.appendChild(a);
  requestAnimationFrame(function () { a.classList.add("on"); });
  setTimeout(function () { a.classList.add("on"); }, 400);
})();
