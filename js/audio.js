/* LUNGSOD — tiny WebAudio synth: UI, guns, crashes, engine, siren and a chill city loop */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};

  const Sound = {
    ctx: null,
    master: null,
    sfxBus: null,
    musicBus: null,
    sfxOn: true,
    musicOn: true,
    musicVol: 0.8,
    engine: null,
    siren: null,
    musicTimer: null,
    nextStep: 0,
    stepIndex: 0,
    musicPaused: false,
    musicDucked: false,
    started: false,
    stationIndex: 0,
    stations: [
      {
        id: 'barangay', name: 'BARANGAY BEATS', freq: '98.7', tag: 'OPM CHILL',
        desc: 'Warm city-pop grooves for slow afternoons and long drives.',
        dj: 'DJ Marisol', art: 'sun', hue: '#ffd23f', hue2: '#ff7a45'
      },
      {
        id: 'adobe', name: 'ADOBE FM', freq: '102.3', tag: 'FUNK & SOUL',
        desc: 'Brass stabs, walking bass and bangka-sized beats.',
        dj: 'Kuya Bass', art: 'wave', hue: '#ff9d5c', hue2: '#e2413f'
      },
      {
        id: 'pulse', name: 'PULSE FM', freq: '104.5', tag: 'ELECTRO POP',
        desc: 'Neon synths for fast nights and faster cars.',
        dj: 'Miss Vela', art: 'bolt', hue: '#ff7ab8', hue2: '#7a5cff'
      },
      {
        id: 'radyo', name: 'RADYO LUNGSOD', freq: '105.9', tag: 'GARAGE ROCK',
        desc: 'Raw riffs straight from the streets of Lungsod.',
        dj: 'The Titos', art: 'radio', hue: '#6fe0ff', hue2: '#1e7fc2'
      }
    ],

    applyMusicGain(smooth) {
      if (!this.musicBus || !this.ctx) return;
      const target = this.musicOn && !this.musicPaused ? 0.55 * this.musicVol * (this.musicDucked ? 0.34 : 1) : 0;
      if (smooth) this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
      else this.musicBus.gain.value = target;
    },

    currentStation() { return this.stations[this.stationIndex] || this.stations[0]; },

    setStation(i) {
      i = Math.max(0, Math.min(this.stations.length - 1, i | 0));
      if (i === this.stationIndex) return;
      this.stationIndex = i;
      this.stepIndex = 0;
      if (this.ctx) this.nextStep = this.ctx.currentTime + 0.06;
    },

    cycleStation(dir) {
      const n = this.stations.length;
      this.setStation((this.stationIndex + (dir || 1) + n) % n);
      return this.currentStation();
    },

    setMusicVol(v) {
      this.musicVol = Math.max(0.1, Math.min(1, Number(v) || 0.8));
      this.applyMusicGain(true);
    },

    setMusicDucked(ducked) {
      this.musicDucked = !!ducked;
      this.applyMusicGain(true);
    },

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        const ctx = this.ctx = new AC();
        this.master = ctx.createGain();
        this.master.gain.value = 0.75;
        this.master.connect(ctx.destination);
        this.sfxBus = ctx.createGain();
        this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
        this.sfxBus.connect(this.master);
        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = this.musicOn && !this.musicPaused ? 0.55 * this.musicVol * (this.musicDucked ? 0.34 : 1) : 0;
        this.musicBus.connect(this.master);
        return ctx;
      } catch (e) {
        return null;
      }
    },

    unlock() {
      const ctx = this.ensure();
      if (!ctx) return;
      if (!this.started) {
        this.started = true;
        this.startMusic();
      }
    },

    setSfx(on) {
      this.sfxOn = !!on;
      if (this.sfxBus) this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
      if (!on) this.stopEngine(true);
    },

    setMusic(on) {
      this.musicOn = !!on;
      this.applyMusicGain(true);
      if (this.musicOn && this.ctx) this.startMusic();
    },

    setMusicPaused(paused) {
      this.musicPaused = !!paused;
      this.applyMusicGain(true);
    },

    // ---- primitive voices -------------------------------------------------
    tone(freq, dur, type, vol, opts) {
      if (!this.sfxOn) return;
      const ctx = this.ensure();
      if (!ctx) return;
      opts = opts || {};
      const t0 = ctx.currentTime + (opts.delay || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },

    noise(dur, vol, freq, type, opts) {
      if (!this.sfxOn) return;
      const ctx = this.ensure();
      if (!ctx) return;
      opts = opts || {};
      const t0 = ctx.currentTime + (opts.delay || 0);
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = type || 'lowpass';
      f.frequency.value = freq || 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol || 0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.sfxBus);
      src.start(t0);
    },

    // ---- named sound effects ---------------------------------------------
    play(name) {
      switch (name) {
        case 'click':
          this.tone(520, 0.07, 'triangle', 0.12, { to: 700 });
          break;
        case 'select':
          this.tone(440, 0.08, 'triangle', 0.1);
          this.tone(660, 0.11, 'triangle', 0.1, { delay: 0.06 });
          break;
        case 'shoot':
          this.noise(0.09, 0.22, 1800, 'highpass');
          this.tone(190, 0.09, 'square', 0.12, { to: 55 });
          break;
        case 'hit':
          this.tone(150, 0.09, 'sawtooth', 0.12, { to: 60 });
          this.noise(0.08, 0.14, 600);
          break;
        case 'crash':
          this.noise(0.22, 0.26, 420, 'lowpass');
          this.tone(90, 0.18, 'sawtooth', 0.14, { to: 40 });
          break;
        case 'boom':
          this.noise(0.55, 0.36, 220, 'lowpass');
          this.tone(70, 0.5, 'sawtooth', 0.22, { to: 28 });
          break;
        case 'pickup':
          this.tone(660, 0.1, 'triangle', 0.12);
          this.tone(880, 0.12, 'triangle', 0.12, { delay: 0.08 });
          this.tone(1320, 0.16, 'triangle', 0.1, { delay: 0.16 });
          break;
        case 'cash':
          this.tone(988, 0.08, 'square', 0.07);
          this.tone(1319, 0.14, 'square', 0.07, { delay: 0.07 });
          break;
        case 'star':
          this.tone(392, 0.12, 'sawtooth', 0.08, { to: 523 });
          this.tone(523, 0.14, 'sawtooth', 0.08, { to: 659, delay: 0.1 });
          break;
        case 'mission':
          [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.13, { delay: i * 0.11 }));
          break;
        case 'fail':
          [392, 330, 262].forEach((f, i) => this.tone(f, 0.28, 'sawtooth', 0.09, { delay: i * 0.14 }));
          break;
        case 'dash':
          this.noise(0.16, 0.12, 1200, 'bandpass');
          break;
        case 'horn':
          this.tone(370, 0.18, 'square', 0.07);
          this.tone(466, 0.18, 'square', 0.06);
          break;
        case 'heal':
          this.tone(700, 0.12, 'sine', 0.09, { to: 1100 });
          break;
        default:
          break;
      }
    },

    // ---- car engine -------------------------------------------------------
    updateEngine(active, speedRatio) {
      if (!this.sfxOn || !this.ctx) return;
      const ctx = this.ctx;
      if (!this.engine) {
        if (!active) return;
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth'; osc2.type = 'square';
        filter.type = 'lowpass'; filter.frequency.value = 380; filter.Q.value = 1.2;
        gain.gain.value = 0;
        osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(this.sfxBus);
        osc.start(); osc2.start();
        this.engine = { osc, osc2, filter, gain };
      }
      const e = this.engine;
      const now = ctx.currentTime;
      const ratio = Math.max(0, Math.min(1.6, speedRatio || 0));
      const targetGain = active ? (0.022 + 0.05 * ratio) : 0;
      e.gain.gain.setTargetAtTime(targetGain, now, 0.08);
      e.osc.frequency.setTargetAtTime(46 + 90 * ratio, now, 0.07);
      e.osc2.frequency.setTargetAtTime(92 + 180 * ratio, now, 0.07);
      e.filter.frequency.setTargetAtTime(260 + 520 * ratio, now, 0.1);
    },

    stopEngine(instant) {
      if (!this.engine || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.engine.gain.gain.setTargetAtTime(0, now, instant ? 0.01 : 0.1);
    },

    // ---- police siren -----------------------------------------------------
    updateSiren(active) {
      if (!this.ctx) return;
      if (!active) {
        if (this.siren) {
          this.siren.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
        }
        return;
      }
      if (!this.musicOn) return;
      if (!this.siren) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sawtooth'; osc2.type = 'sawtooth';
        filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 1.5;
        gain.gain.value = 0;
        osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(this.sfxBus);
        osc.start(); osc2.start();
        this.siren = { osc, osc2, gain, phase: 0 };
      }
      const now = this.ctx.currentTime;
      const s = this.siren;
      s.phase = (s.phase + 0.016) % 0.72;
      const f = s.phase < 0.36 ? 620 : 840;
      s.osc.frequency.setTargetAtTime(f, now, 0.03);
      s.osc2.frequency.setTargetAtTime(f * 1.01, now, 0.03);
      s.gain.gain.setTargetAtTime(this.sfxOn ? 0.028 : 0, now, 0.1);
    },

    // ---- radio stations: four original procedural loops --------------------
    startMusic() {
      if (this.musicTimer || !this.ctx) return;
      const ctx = this.ctx;
      this.nextStep = ctx.currentTime + 0.1;
      this.stepIndex = 0;
      const PATTERNS = [
        { // BARANGAY BEATS 98.7 — OPM chill
          stepDur: 0.28,
          bass: [null, 55, null, 55, null, 65.4, null, 49, null, 55, null, 55, 73.4, null, 65.4, null],
          lead: [329.6, null, 392, null, 440, null, 392, 329.6, 293.7, null, 329.6, null, 392, 440, null, 392],
          leadWave: 'sine', leadVol: 0.04, leadDur: 0.24, bassWave: 'triangle', bassVol: 0.14, bassCut: 420,
          kick: [0, 8], snare: [], hat: [4, 12], wave: 'chill'
        },
        { // ADOBE FM 102.3 — funk & soul
          stepDur: 0.215,
          bass: [65.4, null, 65.4, 98, null, 65.4, 73.4, null, 65.4, null, 65.4, 110, null, 98, 73.4, null],
          lead: [523.3, null, 659.3, 784, null, 659.3, 523.3, null, 587.3, null, 698.5, 880, null, 784, 659.3, 523.3],
          stab: [329.6, 392, 493.9],
          leadWave: 'triangle', leadVol: 0.055, leadDur: 0.16, bassWave: 'sawtooth', bassVol: 0.11, bassCut: 360,
          kick: [0, 6, 8, 14], snare: [4, 12], hat: [2, 6, 10, 14], wave: 'funk'
        },
        { // PULSE FM 104.5 — electro pop
          stepDur: 0.18,
          bass: [82.4, 82.4, null, 82.4, 98, 98, 82.4, null, 65.4, 65.4, null, 65.4, 110, 110, 98, null],
          lead: [659.3, 784, 987.8, 784, 880, 1046.5, 1318.5, 1046.5, 784, 659.3, 784, 987.8, 880, 987.8, 1174.7, 987.8],
          leadWave: 'square', leadVol: 0.032, leadDur: 0.11, bassWave: 'sawtooth', bassVol: 0.1, bassCut: 460,
          kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], wave: 'electro'
        },
        { // RADYO LUNGSOD 105.9 — garage rock
          stepDur: 0.2,
          bass: [55, 55, 82.4, 55, 65.4, 65.4, 98, 65.4, 73.4, 73.4, 110, 73.4, 61.7, 61.7, 92.5, 98],
          lead: [220, 329.6, 440, 329.6, 261.6, 392, 523.3, 392, 293.7, 440, 587.3, 440, 246.9, 370, 493.9, 440],
          leadWave: 'sawtooth', leadVol: 0.04, leadDur: 0.15, bassWave: 'sawtooth', bassVol: 0.12, bassCut: 520,
          kick: [0, 3, 8, 11], snare: [4, 12], hat: [2, 6, 10, 14], wave: 'rock'
        }
      ];

      const voice = (freq, type, vol, dur, t0, cut) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t0);
        let out = o;
        if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); out = f; }
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        out.connect(g); g.connect(this.musicBus);
        o.start(t0); o.stop(t0 + dur + 0.03);
      };
      const drum = (kind, t0) => {
        if (kind === 'kick') {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(46, t0 + 0.13);
          g.gain.setValueAtTime(0.16, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
          o.connect(g); g.connect(this.musicBus); o.start(t0); o.stop(t0 + 0.18);
        } else {
          const len = Math.floor(ctx.sampleRate * (kind === 'snare' ? 0.14 : 0.045));
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const d = buf.getChannelData(0);
          for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len);
          const src = ctx.createBufferSource(); src.buffer = buf;
          const f = ctx.createBiquadFilter();
          f.type = kind === 'snare' ? 'bandpass' : 'highpass';
          f.frequency.value = kind === 'snare' ? 1700 : 5200;
          const g = ctx.createGain(); g.gain.value = kind === 'snare' ? 0.075 : 0.028;
          src.connect(f); f.connect(g); g.connect(this.musicBus);
          src.start(t0);
        }
      };

      const schedule = () => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        if (this.nextStep < ctx.currentTime - 0.25) this.nextStep = ctx.currentTime + 0.06;
        while (this.nextStep < ctx.currentTime + 0.35) {
          if (this.musicOn && !this.musicPaused) {
            const pat = PATTERNS[this.stationIndex] || PATTERNS[0];
            const i = this.stepIndex % 16;
            const t0 = this.nextStep;
            if (pat.bass[i]) voice(pat.bass[i], pat.bassWave, pat.bassVol, pat.stepDur * 0.92, t0, pat.bassCut);
            if (pat.lead[i]) voice(pat.lead[i], pat.leadWave, pat.leadVol, pat.leadDur, t0, pat.wave === 'rock' ? 1100 : 0);
            if (pat.stab && i % 4 === 2) for (const f of pat.stab) voice(f, 'triangle', 0.028, 0.13, t0, 0);
            if (pat.kick.includes(i)) drum('kick', t0);
            if (pat.snare.includes(i)) drum('snare', t0);
            if (pat.hat.includes(i)) drum('hat', t0);
          }
          this.nextStep += (PATTERNS[this.stationIndex] || PATTERNS[0]).stepDur;
          this.stepIndex++;
        }
      };
      this.musicTimer = setInterval(schedule, 80);
      schedule();
    },

    stopMusic() {
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
      if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  };

  LG.Sound = Sound;
})();
