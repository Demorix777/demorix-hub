/* media.js — манифест медиа. Пока src пустой, камера показывает демо-шум,
   как только впишешь путь к видео/фото — оно появится в эфире. */
window.SIG = window.SIG || {};

SIG.media = (function () {
  var manifest = window.SIG_MEDIA || { cameras: {}, sounds: {} };

  function load() {
    // Манифест уже в media-manifest.js — работает и по file://, и на GitHub Pages.
    // Если рядом лежит media.json, его содержимое аккуратно доклеивается сверху.
    return fetch('assets/media.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && typeof j === 'object') {
          if (j.cameras) Object.keys(j.cameras).forEach(function (k) { manifest.cameras[k] = j.cameras[k]; });
          if (j.sounds) Object.keys(j.sounds).forEach(function (k) { manifest.sounds[k] = j.sounds[k]; });
        }
      })
      .catch(function () { /* file:// — остаёмся на встроенном манифесте */ });
  }

  return {
    load: load,
    camera: function (id) {
      var c = manifest.cameras[id];
      return c && c.src ? c : null;
    },
    sound: function (name) {
      var s = manifest.sounds[name];
      return s || null;
    },
    all: function () { return manifest; }
  };
})();
