/* audio.js — эфирный шум и звуковые эффекты целиком на Web Audio API.
   Никаких файлов: шум генерируется, поэтому сайт «звучит» сразу. */
window.SIG = window.SIG || {};

SIG.audio = (function () {
  var ctx = null, master = null, noiseGain = null, bp = null, humGain = null, hum = null;
  var started = false, muted = false;

  function init() {
    if (started) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);

    // розовый шум (похож на эфирный)
    var len = Math.floor(ctx.sampleRate * 2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
    var src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;

    bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.9;

    noiseGain = ctx.createGain(); noiseGain.gain.value = 0.18;

    src.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(master);
    src.start();

    // гул несущей
    hum = ctx.createOscillator();
    hum.type = 'sawtooth'; hum.frequency.value = 62;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    humGain = ctx.createGain(); humGain.gain.value = 0;
    hum.connect(lp); lp.connect(humGain); humGain.connect(master);
    hum.start();

    started = true;
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  /* detune 0..1 — насколько далеко от несущей; locked — точная настройка */
  function setSignal(detune, locked) {
    if (!started) return;
    var t = now();
    var target = 0.05 + 0.42 * Math.max(0, Math.min(1, detune));
    noiseGain.gain.setTargetAtTime(target, t, 0.08);
    bp.frequency.setTargetAtTime(700 + 2600 * detune, t, 0.1);
    bp.Q.setTargetAtTime(locked ? 2.2 : 0.7, t, 0.1);
    humGain.gain.setTargetAtTime(locked ? 0.05 : 0, t, 0.12);
  }

  function tone(o) {
    if (!started) return;
    o = o || {};
    var t0 = now() + (o.delay || 0);
    var dur = o.dur || 0.3;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 440, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, (o.gain || 0.18)), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur, cutoff) {
    if (!started) return;
    var t0 = now();
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = ctx.createBufferSource(); s.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 2400;
    var g = ctx.createGain(); g.gain.value = 0.35;
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0);
  }

  var FX = {
    ping: function () { tone({ freq: 1400, slide: 700, dur: 0.22, gain: 0.16 }); },
    tone: function () { tone({ freq: 330, dur: 1.1, gain: 0.12 }); tone({ freq: 660, dur: 1.1, gain: 0.06, delay: 0.05 }); },
    sweep: function () { tone({ freq: 90, slide: 1800, dur: 2.2, type: 'sawtooth', gain: 0.1 }); },
    chime: function () { tone({ freq: 880, dur: 0.7, gain: 0.1 }); tone({ freq: 1320, dur: 0.7, gain: 0.07, delay: 0.09 }); },
    alarm: function () {
      for (var i = 0; i < 4; i++) {
        tone({ freq: i % 2 ? 720 : 520, dur: 0.18, type: 'square', gain: 0.09, delay: i * 0.22 });
      }
    },
    knock: function () { noiseBurst(0.12, 400); tone({ freq: 90, dur: 0.12, type: 'square', gain: 0.12 }); },
    whisper: function () { noiseBurst(0.9, 900); },
    voice: function () {
      noiseBurst(1.6, 1100);
      tone({ freq: 140, dur: 1.5, type: 'sawtooth', gain: 0.05 });
      tone({ freq: 210, slide: 85, dur: 1.9, type: 'triangle', gain: 0.05, delay: 0.2 });
    },
    static: function () { noiseBurst(0.5, 6000); },
    heartbeat: function () {
      tone({ freq: 62, dur: 0.22, gain: 0.22 });
      tone({ freq: 55, dur: 0.2, gain: 0.18, delay: 0.3 });
    }
  };

  return {
    init: function () {
      var ok = init();
      if (ok) setSignal(0.9, false);
      return ok;
    },
    isReady: function () { return started; },
    setSignal: setSignal,
    play: function (name, vol) {
      if (!started) return false;
      var fn = FX[name] || FX[String(name || '').toLowerCase()] || null;
      if (!fn) return false;
      var old = master.gain.value;
      if (vol != null) master.gain.value = Math.max(0, Math.min(1, old * vol));
      try { fn(); } finally {
        if (vol != null) setTimeout(function () { if (master) master.gain.value = old; }, 40);
      }
      return true;
    },
    getFxNames: function () { return Object.keys(FX); },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, now(), 0.05);
      return muted;
    },
    isMuted: function () { return muted; },
    resume: function () { if (ctx && ctx.state === 'suspended') ctx.resume(); }
  };
})();
