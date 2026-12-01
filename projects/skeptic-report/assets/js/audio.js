/* ============================================================
   SFX — весь звук сайта процедурный (Web Audio), без внешних файлов.
   Стиль: GoldSrc/Windows 2000 клики + Voices of the Void (сирена,
   рация, гейгер, дрон обсерватории, писк керфуса).

   Хочешь настоящие звуки из игры? Положи mp3 в assets/audio/
   с именем из списка (siren, alarm, static, drone, geiger, kerfus,
   click, blip, error, page, stamp, powerdown, unlock, signal) —
   модуль подхватит файл и будет использовать его вместо синтеза.
   ============================================================ */
(function () {
  const FILE_NAMES = ['siren', 'alarm', 'static', 'drone', 'geiger', 'kerfus', 'click', 'blip', 'error', 'page', 'stamp', 'powerdown', 'unlock', 'signal'];

  const SFX = {
    ctx: null,
    master: null,
    muted: false,
    volume: 0.55,
    buffers: {},        // name -> AudioBuffer (если найден файл)
    fileChecked: {},    // name -> true, чтобы не дёргать сеть повторно
    loops: {},          // name -> { nodes:[], gain }
    envEnabled: true,

    init() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);

      // Браузеры запускают звук только после жеста пользователя.
      const resume = () => {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      };
      ['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
        document.addEventListener(ev, resume, { passive: true })
      );
      return this.ctx;
    },

    setMuted(flag) {
      this.muted = Boolean(flag);
      if (this.master) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
      }
      if (this.muted) this.stopAll();
    },

    // ---------------------------------------------------------- helpers
    _now() { return this.ctx.currentTime; },

    _noise(duration = 0.4) {
      const ctx = this.ctx;
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      return src;
    },

    _gain(value = 0.1) {
      const g = this.ctx.createGain();
      g.gain.value = value;
      return g;
    },

    _osc(type, freq, detune = 0) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      if (detune) o.detune.value = detune;
      return o;
    },

    _connect(node, gain) {
      // gain -> master
      gain.connect(this.master);
      node.connect(gain);
    },

    _tryFile(name) {
      const ctx = this.ctx;
      if (this.buffers[name]) return this.buffers[name];
      if (this.fileChecked[name]) return null;
      this.fileChecked[name] = true;
      if (!FILE_NAMES.includes(name)) return null;
      fetch(`assets/audio/${name}.mp3`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('404'))))
        .then(arr => new Promise((res, rej) => ctx.decodeAudioData(arr, res, rej)))
        .then(buf => { this.buffers[name] = buf; })
        .catch(() => {});
      return null;
    },

    playFile(name, { loop = false, gain = 0.7 } = {}) {
      const buf = this.buffers[name];
      if (!buf) return null;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = loop;
      const g = this._gain(gain);
      src.connect(g); g.connect(this.master);
      src.start();
      return { src, gain: g };
    },

    // Пользовательские звуки из «Настроек сайта»: name -> data URL / URL.
    overrides() {
      try { return JSON.parse(localStorage.getItem('aso_sound_overrides_v1') || '{}') || {}; }
      catch (e) { return {}; }
    },

    _playOverride(name, { loop = false, gain = 1 } = {}) {
      const url = this.overrides()[name];
      if (!url || this.muted) return null;
      try {
        const audio = new Audio(url);
        audio.volume = Math.max(0, Math.min(1, this.volume * gain));
        audio.loop = loop;
        audio.play().catch(() => {});
        return { audio, stop: () => { try { audio.pause(); audio.currentTime = 0; } catch (e) {} } };
      } catch (e) { return null; }
    },

    // Звук запуска Windows (файл лежит в assets/audio/win-startup.mp3).
    chime(volume = 0.55) {
      const ov = this._playOverride('winStartup', { gain: 1 });
      if (ov) { try { ov.audio.volume = Math.min(1, volume / 0.55 * 0.9); } catch (e) {} return ov.audio; }
      try {
        const audio = new Audio('assets/audio/win-startup.mp3');
        audio.volume = Math.max(0, Math.min(1, this.muted ? 0 : volume * (this.volume / 0.55)));
        audio.play().catch(() => {});
        return audio;
      } catch (e) { return null; }
    },

    // Кулер стартует: шум с поднимающейся частотой.
    fanStart(duration = 4.2, gain = 0.05) {
      if (this.muted || !this.init()) return;
      const ctx = this.ctx, t = this._now();
      const n = this._noise(duration);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(220, t);
      bp.frequency.exponentialRampToValueAtTime(880, t + 1.6);
      bp.frequency.exponentialRampToValueAtTime(520, t + duration);
      const g = this._gain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 1.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      n.connect(bp); bp.connect(g); g.connect(this.master);
      n.start(t); n.stop(t + duration);
    },

    // Жёсткий диск щёлкает при загрузке.
    hddSeek(count = 7, gain = 0.09) {
      if (this.muted || !this.init()) return;
      const ctx = this.ctx;
      for (let i = 0; i < count; i++) {
        const at = ctx.currentTime + 0.12 + i * (0.11 + Math.random() * 0.09);
        const n = this._noise(0.02);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 1600 + Math.random() * 900; bp.Q.value = 6;
        const g = this._gain(gain);
        n.connect(bp); bp.connect(g); g.connect(this.master);
        n.start(at); n.stop(at + 0.02);
      }
    },

    // ---------------------------------------------------------- one-shots
    click() {
      if (this.muted || !this.init()) return;
      const f = this.playFile('click', { gain: 0.5 });
      if (f) return;
      const t = this._now();
      const o = this._osc('triangle', 1250);
      o.frequency.exponentialRampToValueAtTime(320, t + 0.035);
      const g = this._gain(0.001);
      g.gain.setValueAtTime(0.10, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.04);
      const n = this._noise(0.03);
      const ng = this._gain(0.03);
      n.connect(ng); ng.connect(this.master);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.05);
      n.start(t); n.stop(t + 0.03);
    },

    blip() {
      if (this.muted || !this.init()) return;
      if (this.playFile('blip', { gain: 0.5 })) return;
      const t = this._now();
      const o = this._osc('sine', 880);
      o.frequency.setValueAtTime(880, t);
      o.frequency.setValueAtTime(1320, t + 0.03);
      const g = this._gain(0.001);
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.1);
    },

    error() {
      if (this.muted || !this.init()) return;
      if (this.playFile('error', { gain: 0.6 })) return;
      const t = this._now();
      [0, 0.14].forEach((delay, i) => {
        const o = this._osc('sawtooth', i ? 196 : 226);
        const g = this._gain(0.001);
        g.gain.setValueAtTime(0.001, t + delay);
        g.gain.linearRampToValueAtTime(0.075, t + delay + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + delay + 0.14);
        o.connect(g); g.connect(this.master);
        o.start(t + delay); o.stop(t + delay + 0.16);
      });
    },

    page() {
      if (this.muted || !this.init()) return;
      if (this.playFile('page', { gain: 0.6 })) return;
      const t = this._now();
      const n = this._noise(0.22);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.8;
      const g = this._gain(0.001);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      n.connect(bp); bp.connect(g); g.connect(this.master);
      n.start(t); n.stop(t + 0.22);
    },

    stamp() {
      if (this.muted || !this.init()) return;
      if (this.playFile('stamp', { gain: 0.6 })) return;
      const t = this._now();
      const o = this._osc('sine', 140);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
      const g = this._gain(0.001);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.2);
      const n = this._noise(0.09);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 900;
      const ng = this._gain(0.05);
      n.connect(lp); lp.connect(ng); ng.connect(this.master);
      n.start(t); n.stop(t + 0.1);
    },

    static(duration = 0.7, gain = 0.06) {
      if (this.muted || !this.init()) return null;
      const file = this.playFile('static', { gain });
      if (file) return file;
      const t = this._now();
      const n = this._noise(duration);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.6;
      const g = this._gain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.04);
      g.gain.setValueAtTime(gain, t + duration * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      n.connect(bp); bp.connect(g); g.connect(this.master);
      n.start(t); n.stop(t + duration + 0.02);
      return { stop: () => { try { n.stop(); } catch (e) {} } };
    },

    geiger(count = 14) {
      if (this.muted || !this.init()) return;
      if (this.playFile('geiger', { gain: 0.5 })) return;
      const t0 = this._now();
      for (let i = 0; i < count; i++) {
        const t = t0 + Math.random() * 0.7;
        const n = this._noise(0.012);
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 2400;
        const g = this._gain(0.05 + Math.random() * 0.05);
        n.connect(hp); hp.connect(g); g.connect(this.master);
        n.start(t); n.stop(t + 0.014);
      }
    },

    kerfus() {
      if (this.muted || !this.init()) return;
      if (this.playFile('kerfus', { gain: 0.5 })) return;
      const t = this._now();
      const seq = [
        { f: 1046, d: 0.08, at: 0 },
        { f: 1568, d: 0.07, at: 0.10 },
        { f: 784, d: 0.12, at: 0.20 }
      ];
      seq.forEach(s => {
        const o = this._osc('square', s.f);
        const g = this._gain(0.0001);
        g.gain.setValueAtTime(0.0001, t + s.at);
        g.gain.linearRampToValueAtTime(0.05, t + s.at + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0005, t + s.at + s.d);
        o.connect(g); g.connect(this.master);
        o.start(t + s.at); o.stop(t + s.at + s.d + 0.02);
      });
    },

    unlock() {
      if (this.muted || !this.init()) return;
      if (this.playFile('unlock', { gain: 0.6 })) return;
      const t = this._now();
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const at = t + i * 0.11;
        const o = this._osc('sine', f);
        const g = this._gain(0.0001);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.07, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0006, at + 0.3);
        o.connect(g); g.connect(this.master);
        o.start(at); o.stop(at + 0.32);
      });
    },

    signal() {
      if (this.muted || !this.init()) return;
      if (this.playFile('signal', { gain: 0.6 })) return;
      const t = this._now();
      [880, 660, 440, 990].forEach((f, i) => {
        const at = t + i * 0.13;
        const o = this._osc('triangle', f);
        const g = this._gain(0.0001);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.06, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0005, at + 0.16);
        o.connect(g); g.connect(this.master);
        o.start(at); o.stop(at + 0.18);
      });
    },

    powerdown() {
      if (this.muted || !this.init()) return null;
      const file = this.playFile('powerdown', { gain: 0.8 });
      if (file) return file;
      const t = this._now();
      const o = this._osc('sine', 420);
      o.frequency.exponentialRampToValueAtTime(28, t + 1.5);
      const g = this._gain(0.0001);
      g.gain.setValueAtTime(0.12, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 1.6);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 1.65);

      const n = this._noise(1.3);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t);
      lp.frequency.exponentialRampToValueAtTime(120, t + 1.3);
      const ng = this._gain(0.0001);
      ng.gain.setValueAtTime(0.05, t);
      ng.gain.exponentialRampToValueAtTime(0.0004, t + 1.2);
      n.connect(lp); lp.connect(ng); ng.connect(this.master);
      n.start(t); n.stop(t + 1.3);
      return { stop: () => {} };
    },

    // ---------------------------------------------------------- loops
    start(name, opts = {}) {
      if (this.muted || !this.init()) return null;
      if (this.loops[name]) return this.loops[name];
      const ov = this._playOverride(name, { loop: true, gain: opts.gain ?? 0.7 });
      if (ov) { this.loops[name] = ov; return ov; }
      const file = this.playFile(name, { loop: true, gain: opts.gain ?? 0.35 });
      if (file) {
        this.loops[name] = { file, stop: () => { try { file.src.stop(); } catch (e) {} } };
        return this.loops[name];
      }
      const builders = {
        siren: () => this._sirenLoop(opts),
        alarm: () => this._alarmLoop(opts),
        drone: () => this._droneLoop(opts),
        geiger: () => this._geigerLoop(opts)
      };
      if (!builders[name]) return null;
      this.loops[name] = builders[name]();
      return this.loops[name];
    },

    stop(name) {
      const l = this.loops[name];
      if (!l) return;
      try { l.stop(); } catch (e) {}
      delete this.loops[name];
    },

    stopAll() { Object.keys(this.loops).forEach(n => this.stop(n)); },

    _sirenLoop({ gain = 0.25 } = {}) {
      const ctx = this.ctx, t = this._now();
      const out = this._gain(0.0001);
      out.gain.setTargetAtTime(gain, t, 0.6);
      out.connect(this.master);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.7;
      lp.connect(out);

      const osc = this._osc('sawtooth', 420);
      const osc2 = this._osc('sine', 210);
      const lfo = this._osc('sine', 0.32);
      const lfoGain = this._gain(260);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfoGain.connect(osc2.frequency);

      const mod = this._gain(0.5);
      osc.connect(mod); mod.connect(lp);
      const mod2 = this._gain(0.25);
      osc2.connect(mod2); mod2.connect(lp);

      // лёгкая «дрожь» удалённого динамика
      const trem = this._osc('sine', 7.5);
      const tremGain = this._gain(gain * 0.22);
      trem.connect(tremGain);
      tremGain.connect(out.gain);

      [osc, osc2, lfo, trem].forEach(o => o.start(t));
      return {
        stop: () => {
          try {
            out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
            [osc, osc2, lfo, trem].forEach(o => { try { o.stop(ctx.currentTime + 0.6); } catch (e) {} });
          } catch (e) {}
        }
      };
    },

    _alarmLoop({ gain = 0.18 } = {}) {
      const ctx = this.ctx, t = this._now();
      const out = this._gain(gain);
      out.connect(this.master);
      const o = this._osc('square', 660);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2;
      o.connect(f); f.connect(out);

      // двухтональный сигнал: 660/990 каждые 0.45с
      const setTone = () => {
        const now = ctx.currentTime;
        o.frequency.setValueAtTime(990, now);
        o.frequency.setValueAtTime(660, now + 0.22);
      };
      setTone();
      const timer = setInterval(setTone, 440);
      o.start(t);
      return {
        stop: () => {
          clearInterval(timer);
          try { o.stop(ctx.currentTime + 0.1); } catch (e) {}
        }
      };
    },

    _droneLoop({ gain = 0.1 } = {}) {
      const ctx = this.ctx, t = this._now();
      const out = this._gain(0.0001);
      out.gain.setTargetAtTime(gain, t, 1.5);
      out.connect(this.master);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 260;
      lp.connect(out);

      const a = this._osc('sawtooth', 55);
      const b = this._osc('sawtooth', 55.6);
      const c = this._osc('sine', 82.5);
      const ga = this._gain(0.4), gb = this._gain(0.4), gc = this._gain(0.22);
      a.connect(ga); ga.connect(lp);
      b.connect(gb); gb.connect(lp);
      c.connect(gc); gc.connect(lp);

      // шумовая подложка (ветер/вентиляция)
      const noise = this._noise(6);
      noise.loop = true;
      const nlp = ctx.createBiquadFilter();
      nlp.type = 'lowpass'; nlp.frequency.value = 700;
      const ng = this._gain(0.06);
      noise.connect(nlp); nlp.connect(ng); ng.connect(this.master);

      [a, b, c, noise].forEach(o => o.start(t));
      return {
        stop: () => {
          try {
            out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8);
            ng.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8);
            [a, b, c, noise].forEach(o => { try { o.stop(ctx.currentTime + 2.4); } catch (e) {} });
          } catch (e) {}
        }
      };
    },

    _geigerLoop({ gain = 0.5 } = {}) {
      const ctx = this.ctx;
      let stopped = false;
      const tick = () => {
        if (stopped) return;
        if (!this.muted) {
          const n = this._noise(0.012);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass'; hp.frequency.value = 2400;
          const g = this._gain(0.06 * gain);
          n.connect(hp); hp.connect(g); g.connect(this.master);
          const t = ctx.currentTime;
          n.start(t); n.stop(t + 0.014);
        }
        setTimeout(tick, 220 + Math.random() * 1300);
      };
      tick();
      return { stop: () => { stopped = true; } };
    }
  };

  // Пользовательский файл для звука должен играть раньше синтеза.
  ['click', 'blip', 'error', 'page', 'stamp', 'static', 'geiger', 'kerfus',
   'unlock', 'signal', 'powerdown', 'fanStart', 'hddSeek'].forEach(name => {
    const orig = SFX[name].bind(SFX);
    SFX[name] = (...args) => SFX._playOverride(name, { gain: 0.9 }) || orig(...args);
  });

  window.SFX = SFX;
})();
