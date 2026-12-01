/* media-manifest.js — что показывают камеры.
   Ключ = id камеры из assets/js/receiver.js.
   kind: "video" | "image", src: путь к файлу (пусто = синтетический эфир). */
window.SIG_MEDIA = {
  cameras: {
    "d2-a":      { kind: "image", src: "assets/media/d2-a.jpg" },
    "d2-long":   { kind: "image", src: "assets/media/d2-long.jpg" },
    "d2-tun":    { kind: "image", src: "assets/media/d2-tun.jpg" },
    "d2-ct":     { kind: "video", src: "" },

    "fg-spawn":  { kind: "image", src: "assets/media/fg-spawn.jpg" },
    "fg-hills":  { kind: "image", src: "assets/media/fg-hills.jpg" },
    "fg-under":  { kind: "video", src: "" },

    "bc-hall":   { kind: "image", src: "assets/media/bc-hall.jpg" },
    "bc-room":   { kind: "image", src: "assets/media/bc-room.jpg" },
    "bc-unknown":{ kind: "image", src: "assets/media/bc-unknown.jpg" },

    "nk-road":   { kind: "image", src: "assets/media/nk-road.jpg" },
    "nk-yard":   { kind: "image", src: "assets/media/nk-yard.jpg" },
    "nk-roof":   { kind: "image", src: "assets/media/nk-roof.jpg" },

    "void-1":    { kind: "image", src: "" },
    "mirror-0":  { kind: "image", src: "" }
  },
  sounds: {
    "voice_01": "",
    "voice_02": "",
    "knock_01": ""
  }
};
