/* LUNGSOD — game loop, input, HUD, saves, wanted system and mission flow */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};
  const CFG = LG.CFG, U = LG.U, World = LG.World, Sound = LG.Sound;
  const $ = (id) => document.getElementById(id);

  const DEFAULT_SETTINGS = {
    sfx: true, music: true, musicVol: 0.8, station: 0, quality: 'high', shake: true,
    units: 'kmh', autoAim: true, sensitivity: 'medium', vibrate: true, autoSave: true,
    camera: 'third'
  };

  const VEHICLE_NAMES = {
    sedan: 'SEDAN', hatch: 'HATCHBACK', taxi: 'TAXI', van: 'VAN', jeepney: 'JEEPNEY',
    sports: 'SPORTS CAR', police: 'CRUISER', motorcycle: 'MOTOR', plane: 'EROPLANO', boat: 'BARKO'
  };

  const ST_ART = {
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></g></svg>',
    wave: '<svg viewBox="0 0 24 24"><path d="M2 9c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 4-2 5.6-.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M2 14.5c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 4-2 5.6-.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M2 20c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 4-2 5.6-.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13.6 2 4.8 13.4h5.6l-1 8.6 8.8-11.6h-5.7l1.1-8.4z"/></svg>',
    radio: '<svg viewBox="0 0 24 24"><path d="M5 8.2h14a2 2 0 0 1 2 2v8.6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10.2a2 2 0 0 1 2-2zm8.2 2.2 5.6-6 1.2 1.1-4.4 4.9z"/><circle cx="8" cy="14.4" r="3.1" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="14.4" r="1" fill="currentColor"/><rect x="13.4" y="12.2" width="5.2" height="1.8" rx=".6"/><rect x="13.4" y="15.4" width="5.2" height="1.8" rx=".6"/></svg>'
  };

  const ICONS = {
    map: '<svg viewBox="0 0 24 24"><path d="M3 5.5 8.6 3.6v14.9L3 20.4zM10 4.1l4.2 1.6v14.4L10 18.5zM15.6 5.6 21 3.8v14.8l-5.4 2z"/></svg>',
    radio: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M3 8.5h18v11H3zM6.6 10.9v3h3v-3zM14.4 10.9v3h3v-3zM5.8 8.5 16 3.6l.7 1.5L7 8.5z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M10.3 2h3.4l.5 2.4 2 .8 2.1-1.2 2.4 2.4-1.2 2.1.8 2 2.4.5v3.4l-2.4.5-.8 2 1.2 2.1-2.4 2.4-2.1-1.2-2 .8-.5 2.4h-3.4l-.5-2.4-2-.8-2.1 1.2-2.4-2.4 1.2-2.1-.8-2L2 13.7v-3.4l2.4-.5.8-2L4 5.7l2.4-2.4 2.1 1.2 2-.8zM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z"/></svg>',
    pad: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M7 7h10a5 5 0 0 1 4.8 6.4l-1 3.2a2.2 2.2 0 0 1-3.8.8L15.4 16H8.6L7 17.4a2.2 2.2 0 0 1-3.8-.8l-1-3.2A5 5 0 0 1 7 7zm-.6 3v1.6H4.8v1.6h1.6v1.6h1.6v-1.6h1.6v-1.6H8V10zm9.4.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zm-2.2 2.4a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1z"/></svg>'
  };

  const PAUSE_TABS = {
    pause: { title: 'PAUSE', icon: ICONS.map, nav: [{ id: 'map', label: 'MAP' }, { id: 'brief', label: 'BRIEF' }, { id: 'stats', label: 'STATS' }] },
    radio: { title: 'RADIO', icon: ICONS.radio, nav: [{ id: 'vehicle', label: 'VEHICLE' }, { id: 'radio', label: 'RADIO' }, { id: 'ondemand', label: 'ON DEMAND' }] },
    settings: { title: 'SETTINGS', icon: ICONS.gear, nav: [{ id: 'audio', label: 'AUDIO' }, { id: 'display', label: 'DISPLAY' }, { id: 'gameplay', label: 'GAMEPLAY' }, { id: 'saving', label: 'SAVING & STARTUP' }] },
    controls: { title: 'CONTROLS', icon: ICONS.pad, nav: [{ id: 'onfoot', label: 'ON FOOT' }, { id: 'driving', label: 'DRIVING' }, { id: 'airsea', label: 'FLYING & SAILING' }] }
  };

  const PAUSE_HINTS = {
    pause: '<span class="hint"><i class="kbd">ESC</i> RESUME</span><span class="hint"><i class="kbd">P</i> CLOSE MENU</span>',
    radio: '<span class="hint"><i class="kbd">R</i> NEXT STATION</span><span class="hint"><i class="kbd">←</i><i class="kbd">→</i> TUNE WHILE BROWSING</span>',
    settings: '<span class="hint">CHANGES SAVE INSTANTLY</span><span class="hint"><i class="kbd">ESC</i> BACK TO STREETS</span>',
    controls: '<span class="hint"><i class="kbd">W</i><i class="kbd">A</i><i class="kbd">S</i><i class="kbd">D</i> MOVE</span><span class="hint"><i class="kbd">E</i> RIDE</span><span class="hint"><i class="kbd">SPACE</i> SHOOT</span>'
  };

  const SHOWS = [
    { station: 0, title: 'Sunset Drive', note: 'Chill OPM for the long way home' },
    { station: 1, title: 'Bangka Funk Hour', note: 'Brass, bass and slow-moving traffic' },
    { station: 2, title: 'Neon Kalsada', note: 'Synth-pop for midnight runs' },
    { station: 3, title: 'Tito Garage Sessions', note: 'Raw rock straight from the barangay' },
    { station: 1, title: 'Merienda Soul', note: 'Slow jams for the 3 PM break' }
  ];

  const Game = {
    state: 'title', started: false, use3D: false,
    canvas: null, ctx: null, w: 0, h: 0, dpr: 1,
    ui: {}, player: null,
    cash: 250, wanted: 0, collected: [],
    time: 0, played: 0, maxWanted: 0, last: 0, shake: 0, hurtFlash: 0,
    settings: null, pauseTab: 'pause', pauseSub: 'map', stationPreview: 0, savedLabel: '',
    copSpawnT: 0, coolTimer: 0, bustMeter: 0, gunCrimeT: 0, saveT: 2, hudT: 0, contextT: 0,
    cam: { x: 1792, y: 1792, w: 900, h: 600, zoom: 1 },
    input: { x: 0, y: 0, attack: false },
    joy: { id: null, ox: 0, oy: 0, max: 46 }, look: { id: null, x: 0, y: 0 },
    keys: {}, atkHeld: false, modal: null, fadeT: 0,

    init() {
      this.canvas = $('game');
      ['hud', 'titleScreen', 'modal', 'modalCard', 'modalBadge', 'modalIcon', 'modalTitle', 'modalDesc',
        'modalExtra', 'modalPrimary', 'modalSecondary', 'cash', 'hpFill', 'carRow', 'carFill', 'wantedStars',
        'objective', 'objBadge', 'objTitle', 'objText', 'objDist', 'objTimer', 'minimap', 'speedo', 'speedVal',
        'toasts', 'btnPause', 'btnAct', 'btnAtk', 'btnDash', 'actLabel', 'dashLabel', 'joyZone', 'joyBase',
        'joyKnob', 'joyRest', 'btnPlay', 'btnPlayText', 'btnContinue', 'btnHow', 'howPanel', 'btnHowClose', 'btnHowOk',
        'vignette', 'rotateGate', 'pauseMenu', 'pauseTitle', 'pauseIcons', 'pauseNav', 'pauseContent', 'pauseHints',
        'pauseResume', 'pauseCash', 'radioChip', 'radioFreq', 'radioName', 'hpNum', 'armorMeta', 'objExtra',
        'carName', 'speedUnit', 'armorFill', 'lookZone', 'btnPause'].forEach(id => { this.ui[id] = $(id); });

      World.init();
      const save = this.readSave();
      this.applySettings(save && save.settings ? save.settings : null, false);
      for (let i = 0; i < 5; i++) {
        const s = document.createElement('span'); s.textContent = '★';
        this.ui.wantedStars.appendChild(s);
      }
      this.cam.x = CFG.CITY / 2; this.cam.y = CFG.CITY / 2;
      this.resetWorld();
      this.cash = save && typeof save.cash === 'number' ? save.cash : 250;
      LG.Missions.init(save);
      if (save && save.collected) save.collected.forEach(id => { if (World.collectibles[id]) World.collectibles[id].taken = true; });
      this.cam.x = 1792; this.cam.y = 1792;
      this.state = 'title'; this.started = false;
      this.resize();
      window.addEventListener('resize', () => this.resize());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 180));
      this.bindUI();
      this.setupRenderer();
      this.refreshContinue();
      this.last = U.nowMs();
      requestAnimationFrame((t) => this.frame(t));
    },

    setupRenderer() {
      // Try WebGL on a brand-new canvas so the original 2D canvas is never
      // "poisoned" by a failed WebGL context (getContext('2d') would return null).
      const backup = this.canvas;
      const glCanvas = document.createElement('canvas');
      glCanvas.id = 'game';
      glCanvas.setAttribute('aria-label', backup.getAttribute('aria-label') || 'Lungsod 3D game view');
      backup.parentNode.insertBefore(glCanvas, backup);
      let ok = false;
      try {
        if (LG.Renderer && window.THREE && LG.Renderer.init(glCanvas, this)) {
          ok = true;
        }
      } catch (err) {
        console.warn('LUNGSOD: 3D renderer unavailable, using 2D fallback.', err);
        ok = false;
      }
      if (ok) {
        this.canvas2d = backup;
        backup.removeAttribute('id');
        backup.classList.add('hidden');
        this.canvas = glCanvas;
        this.use3D = true;
        LG.Renderer.resize(this.w, this.h, this.dpr);
        if (LG.Renderer.setQuality && this.settings) LG.Renderer.setQuality(this.settings.quality);
        glCanvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          this.fallback2D('WebGL context lost');
        }, false);
      } else {
        if (glCanvas.parentNode) glCanvas.parentNode.removeChild(glCanvas);
        this.canvas = backup;
        this.use3D = false;
        this.renderNote = '3D not available in this browser';
        this.ctx = null;
        try { this.ctx = backup.getContext('2d'); } catch (err) { this.ctx = null; }
        // resize AFTER the 2D context exists, or the canvas keeps its
        // default 300x150 buffer and the game shows a blurry zoomed corner.
        this.resize();
        if (!this.ctx) console.warn('LUNGSOD: 2D canvas fallback is unavailable too.');
      }
    },

    fallback2D(reason) {
      if (!this.use3D) return;
      this.renderNote = '3D stopped (' + (reason || 'unknown') + ')';
      console.warn('LUNGSOD: 3D renderer stopped, switching to 2D fallback.', reason || '');
      this.toast('3D view stopped here — switched to classic view.', 'warn');
      const glCanvas = this.canvas, backup = this.canvas2d;
      this.use3D = false;
      try { if (LG.Renderer && LG.Renderer.renderer) LG.Renderer.renderer.dispose(); } catch (err) {}
      if (glCanvas && glCanvas.parentNode) glCanvas.parentNode.removeChild(glCanvas);
      if (backup) {
        backup.id = 'game';
        backup.classList.remove('hidden');
        this.canvas = backup;
        this.ctx = null;
        try { this.ctx = backup.getContext('2d'); } catch (err) { this.ctx = null; }
        this.resize(); // must run once the 2D context is attached
      }
    },

    resetWorld() {
      World.collectibles.forEach(c => { c.taken = false; });
      LG.Vehicles.init();
      const sp = World.pois.spawn;
      const p = LG.Chars.makePlayer();
      p.x = sp.x; p.y = sp.y; p.angle = 0.4;
      this.player = p;
      LG.Chars.init(this);
      this.wanted = 0; this.coolTimer = 0; this.bustMeter = 0; this.copSpawnT = 0;
      this.gunCrimeT = 0; this.shake = 0; this.hurtFlash = 0; this.fadeT = 0;
      this.played = 0; this.maxWanted = 0; this.savedLabel = ''; this.topSpeed = 0;
      this.input = { x: 0, y: 0, attack: false };
      Sound.stopEngine(true); Sound.updateSiren(false); Sound.setMusicDucked(false); Sound.setMusicPaused(false);
    },

    resize() {
      this.w = window.innerWidth; this.h = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.use3D) {
        if (LG.Renderer.resize) LG.Renderer.resize(this.w, this.h, this.dpr);
      } else if (this.ctx) {
        this.canvas.width = Math.round(this.w * this.dpr);
        this.canvas.height = Math.round(this.h * this.dpr);
      }
      this.cam.w = this.w; this.cam.h = this.h;
    },

    // ---- saves -----------------------------------------------------------
    readSave() {
      try {
        const raw = localStorage.getItem(CFG.SAVE_KEY);
        if (!raw) return null;
        const d = JSON.parse(raw);
        return d && d.v === 1 ? d : null;
      } catch (e) { return null; }
    },

    save() {
      try {
        // persist the confirmed station, not a live preview in the radio tab
        const st = Object.assign({}, this.settings || {}, {
          sfx: Sound.sfxOn, music: Sound.musicOn, musicVol: Sound.musicVol,
          station: this.settings ? this.settings.station : Sound.stationIndex
        });
        localStorage.setItem(CFG.SAVE_KEY, JSON.stringify({
          v: 1, cash: Math.round(this.cash), mission: LG.Missions.index,
          collected: World.collectibles.filter(c => c.taken).map(c => c.id),
          settings: st, ts: Date.now()
        }));
      } catch (e) { /* storage may be unavailable */ }
      this.saveT = 4;
    },

    refreshContinue() {
      const has = !!this.readSave();
      this.ui.btnContinue.classList.toggle('hidden', !has);
      if (this.ui.btnPlayText) this.ui.btnPlayText.textContent = has ? 'NEW GAME' : 'PLAY';
    },

    applyJoySensitivity() {
      const s = this.settings && this.settings.sensitivity;
      this.joy.max = s === 'high' ? 38 : s === 'low' ? 56 : 46;
    },

    applySettings(src, persist) {
      const base = Object.assign({}, DEFAULT_SETTINGS, this.settings || {});
      if (src && typeof src === 'object') {
        ['sfx', 'music', 'musicVol', 'quality', 'shake', 'units', 'autoAim', 'sensitivity', 'vibrate', 'autoSave', 'camera']
          .forEach(k => { if (src[k] !== undefined) base[k] = src[k]; });
        if (src.station !== undefined) base.station = src.station | 0;
        else if (src.stationId) {
          const i = Sound.stations.findIndex(s => s.id === src.stationId);
          if (i >= 0) base.station = i;
        }
      }
      base.musicVol = U.clamp(Number(base.musicVol) || 0.8, 0.1, 1);
      base.station = U.clamp(base.station | 0, 0, Sound.stations.length - 1);
      if (['performance', 'balanced', 'high'].indexOf(base.quality) < 0) base.quality = 'high';
      if (['low', 'medium', 'high'].indexOf(base.sensitivity) < 0) base.sensitivity = 'medium';
      if (base.camera !== 'first') base.camera = 'third';
      if (base.units !== 'mph') base.units = 'kmh';
      ['sfx', 'music', 'shake', 'autoAim', 'vibrate', 'autoSave'].forEach(k => { base[k] = base[k] !== false; });
      this.settings = base;
      Sound.setSfx(base.sfx);
      Sound.setMusic(base.music);
      Sound.setMusicVol(base.musicVol);
      Sound.setStation(base.station);
      this.applyJoySensitivity();
      if (LG.Renderer && LG.Renderer.setQuality) LG.Renderer.setQuality(base.quality);
      if (persist) this.save();
      return base;
    },

    vibrate(ms) {
      if (!this.settings || !this.settings.vibrate) return;
      try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
    },

    startNew() {
      this.resetWorld();
      this.cash = 250;
      LG.Missions.init(null);
      this.beginPlay();
      this.save();
      this.toast('Welcome to Lungsod! Find the gold marker ★', 'mission');
    },

    startFromSave(data) {
      this.resetWorld();
      this.cash = data && typeof data.cash === 'number' ? data.cash : 250;
      this.applySettings(data && data.settings ? data.settings : null, false);
      if (data && data.collected) data.collected.forEach(id => { if (World.collectibles[id]) World.collectibles[id].taken = true; });
      LG.Missions.init(data || null);
      this.beginPlay();
      this.toast('Welcome back to the streets.', 'info');
    },

    beginPlay() {
      this.started = true; this.state = 'playing';
      this.modal = null;
      document.body.classList.add('playing');
      document.body.classList.remove('modal-open', 'paused');
      this.ui.titleScreen.classList.add('hidden');
      this.ui.modal.classList.add('hidden');
      this.ui.howPanel.classList.add('hidden');
      this.ui.pauseMenu.classList.add('hidden');
      this.ui.hud.classList.remove('hidden');
      Sound.unlock();
      Sound.setMusicPaused(false);
      Sound.setMusicDucked(false);
      this.updateStars();
      this.updateHud();
      if (!this.use3D && this.renderNote) this.toast(this.renderNote + ' — running classic view.', 'warn');
      if (LG.Renderer && LG.Renderer.snap) LG.Renderer.snap(this);
    },

    showTitle() {
      this.started = false; this.state = 'title';
      Sound.setMusicPaused(false); Sound.setMusicDucked(false); Sound.stopEngine(true); Sound.updateSiren(false);
      document.body.classList.remove('playing', 'modal-open', 'paused');
      this.ui.hud.classList.add('hidden');
      this.ui.modal.classList.add('hidden');
      this.ui.pauseMenu.classList.add('hidden');
      this.ui.howPanel.classList.add('hidden');
      this.ui.titleScreen.classList.remove('hidden');
      this.modal = null;
      this.clearPolice();
      this.refreshContinue();
      this.last = U.nowMs();
    },

    lockLandscape() {
      try {
        const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        const small = Math.min(window.innerWidth, window.innerHeight) < 900;
        if (!(coarse || small)) return;
        const el = document.documentElement;
        const lock = () => {
          try {
            if (screen.orientation && screen.orientation.lock) {
              const p = screen.orientation.lock('landscape');
              if (p && p.catch) p.catch(() => {});
            }
          } catch (e) {}
        };
        if (el.requestFullscreen && !document.fullscreenElement) {
          const req = el.requestFullscreen({ navigationUI: 'hide' });
          if (req && req.then) req.then(lock).catch(lock); else lock();
        } else lock();
      } catch (e) {}
    },

    // ---- input -----------------------------------------------------------
    bindUI() {
      const unlock = () => Sound.unlock();
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });

      this.ui.btnPlay.addEventListener('click', () => { Sound.unlock(); Sound.play('click'); this.lockLandscape(); this.startNew(); });
      this.ui.btnContinue.addEventListener('click', () => {
        Sound.unlock(); Sound.play('click'); this.lockLandscape();
        const d = this.readSave(); if (d) this.startFromSave(d); else this.startNew();
      });
      this.ui.btnHow.addEventListener('click', () => { Sound.play('click'); this.ui.howPanel.classList.remove('hidden'); });
      const closeHow = () => { Sound.play('click'); this.ui.howPanel.classList.add('hidden'); };
      this.ui.btnHowClose.addEventListener('click', closeHow);
      this.ui.btnHowOk.addEventListener('click', closeHow);
      this.ui.btnPause.addEventListener('click', () => { if (this.state === 'playing') { Sound.play('click'); this.openPause(); } });
      this.ui.radioChip.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.state === 'playing') { Sound.play('click'); this.openPause('radio', 'radio'); }
      });
      this.ui.pauseResume.addEventListener('click', () => { Sound.play('click'); this.closePause(); });
      this.ui.pauseMenu.addEventListener('click', (e) => this.onPauseClick(e));
      this.ui.pauseMenu.addEventListener('contextmenu', (e) => e.preventDefault());

      this.ui.btnDash.addEventListener('pointerdown', (e) => {
        e.preventDefault(); Sound.unlock();
        if (this.state !== 'playing') return;
        LG.Chars.updateDash(this);
      });
      this.ui.btnAct.addEventListener('pointerdown', (e) => {
        e.preventDefault(); Sound.unlock();
        if (this.state === 'playing') this.action();
      });
      this.ui.btnAtk.addEventListener('pointerdown', (e) => {
        e.preventDefault(); Sound.unlock();
        if (this.state !== 'playing') return;
        this.atkHeld = true; this.ui.btnAtk.classList.add('pressed');
        LG.Chars.playerShoot(this);
      });
      const stopAtk = () => { this.atkHeld = false; this.ui.btnAtk.classList.remove('pressed'); };
      this.ui.btnAtk.addEventListener('pointerup', stopAtk);
      this.ui.btnAtk.addEventListener('pointercancel', stopAtk);
      this.ui.btnAtk.addEventListener('pointerleave', stopAtk);

      // floating joystick on the left half of the screen
      const zone = this.ui.joyZone, base = this.ui.joyBase, knob = this.ui.joyKnob, rest = this.ui.joyRest;
      zone.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing' || this.joy.id !== null) return;
        e.preventDefault(); Sound.unlock();
        this.joy.id = e.pointerId; this.joy.ox = e.clientX; this.joy.oy = e.clientY;
        base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
        base.classList.remove('hidden'); rest.classList.add('dim');
        knob.style.transform = 'translate3d(0,0,0)';
        try { zone.setPointerCapture(e.pointerId); } catch (err) {}
      });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joy.id) return;
        e.preventDefault();
        let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
        const len = Math.hypot(dx, dy);
        const max = this.joy.max;
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        knob.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
        const dead = 0.14;
        let nx = dx / max, ny = dy / max;
        if (Math.hypot(nx, ny) < dead) { nx = 0; ny = 0; }
        this.joy.x = nx; this.joy.y = ny;
      });
      const endJoy = (e) => {
        if (e.pointerId !== undefined && e.pointerId !== this.joy.id) return;
        this.joy.id = null; this.joy.x = 0; this.joy.y = 0;
        base.classList.add('hidden'); rest.classList.remove('dim');
        knob.style.transform = 'translate3d(0,0,0)';
      };
      zone.addEventListener('pointerup', endJoy);
      zone.addEventListener('pointercancel', endJoy);
      window.addEventListener('pointerup', endJoy);
      window.addEventListener('blur', () => { endJoy({}); this.look.id = null; this.keys = {}; stopAtk(); });

      // drag on the right side of the screen to orbit the camera around the
      // character (front, back and both sides) and tilt it up or down
      const lookZone = $('lookZone');
      if (lookZone) {
        lookZone.addEventListener('pointerdown', (e) => {
          if (this.state !== 'playing') return;
          this.look.id = e.pointerId; this.look.x = e.clientX; this.look.y = e.clientY;
          try { lookZone.setPointerCapture(e.pointerId); } catch (err) {}
          e.preventDefault();
        });
        lookZone.addEventListener('pointermove', (e) => {
          if (e.pointerId !== this.look.id) return;
          const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
          this.look.x = e.clientX; this.look.y = e.clientY;
          if (LG.Renderer && LG.Renderer.look) LG.Renderer.look(dx * 0.0085, dy * 0.0035);
          e.preventDefault();
        });
        const endLook = (e) => { if (e.pointerId === this.look.id) this.look.id = null; };
        lookZone.addEventListener('pointerup', endLook);
        lookZone.addEventListener('pointercancel', endLook);
        lookZone.addEventListener('lostpointercapture', endLook);
      }

      window.addEventListener('keydown', (e) => {
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') e.preventDefault();
        if (e.repeat) return;
        this.keys[k] = true;
        if (this.state === 'paused') {
          if (k === 'p' || k === 'Escape') this.closePause();
          else if (k === 'r') this.cycleStation(1);
          else if (k === 'ArrowLeft' || k === 'ArrowRight') {
            if (this.pauseTab === 'radio') this.cycleStation(k === 'ArrowRight' ? 1 : -1);
          }
        } else if (this.state === 'playing') {
          if (k === 'e' || k === 'f') this.action();
          else if (k === 'Shift') LG.Chars.updateDash(this);
          else if (k === 'r') this.cycleStation(1);
          else if (k === 'p' || k === 'Escape') this.openPause();
        } else if (this.state === 'title' && k === 'Enter') {
          Sound.unlock(); this.lockLandscape(); this.startNew();
        } else if (this.state === 'title' && k === 'Escape') {
          this.ui.howPanel.classList.add('hidden');
        }
      });
      window.addEventListener('keyup', (e) => {
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        this.keys[k] = false;
      });
    },

    readInput(onFoot) {
      let x = 0, y = 0;
      if (this.joy.id !== null) { x = this.joy.x || 0; y = this.joy.y || 0; }
      else {
        const k = this.keys;
        // on foot the left/right arrows orbit the camera (GTA-style),
        // while WASD (and up/down) move the character
        if (k.a || (!onFoot && k.ArrowLeft)) x -= 1;
        if (k.d || (!onFoot && k.ArrowRight)) x += 1;
        if (k.w || k.ArrowUp) y -= 1;
        if (k.s || k.ArrowDown) y += 1;
        const len = Math.hypot(x, y);
        if (len > 1) { x /= len; y /= len; }
      }
      return { x, y, attack: this.atkHeld || !!this.keys[' '] };
    },

    // Lower the 3D resolution when a phone struggles, raise it again when it
    // recovers. The HUD stays sharp because only the WebGL canvas is scaled.
    autoResolution() {
      const now = performance.now(), gap = now - (this.fpsLast || now);
      this.fpsLast = now;
      const R = LG.Renderer;
      if (this.state !== 'playing' || gap > 250 || !R || !R.renderer) { this.fpsSum = this.fpsCount = 0; return; }
      this.fpsSum = (this.fpsSum || 0) + gap;
      this.fpsCount = (this.fpsCount || 0) + 1;
      if (this.fpsSum < 3000) return;
      const avg = this.fpsSum / this.fpsCount, cur = R.autoScale || 1;
      this.fpsSum = this.fpsCount = 0;
      const next = avg > 25 ? Math.max(0.6, cur - 0.1) : avg < 18 ? Math.min(1, cur + 0.1) : cur;
      if (next !== cur) { R.autoScale = next; R.resize(R.w, R.h, R.rawDpr); }
    },

    // ---- main loop -------------------------------------------------------
    frame(nowMs) {
      const dt = Math.min(0.04, Math.max(0.001, (nowMs - this.last) / 1000 || 0.016));
      this.last = nowMs;
      this.time += dt;
      this.autoResolution();
      if (this.state === 'playing') this.update(dt);
      else if (this.state === 'title') this.updateAttract(dt);
      else { LG.Chars.updateParticles(dt * 0.4); }
      this.render(dt);
      requestAnimationFrame((t) => this.frame(t));
    },

    updateAttract(dt) {
      const pl = this.player;
      LG.Vehicles.update(this, dt);
      LG.Chars.updatePeds(this, dt);
      LG.Chars.updateParticles(dt);
      if (pl) pl.angle += dt * 0.2;
      Sound.updateSiren(false); Sound.updateEngine(false, 0);
    },

    update(dt) {
      const p = this.player;
      this.input = this.readInput(!p.car);
      if (this.gunCrimeT > 0) this.gunCrimeT -= dt;
      this.shake = Math.max(0, this.shake - dt * 26);
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.9);

      LG.Missions.update(this, dt);
      if (this.state !== 'playing') return;

      // camera-relative movement while on foot, plus keyboard look (arrows / Q / C)
      if (!p.car) {
        if (this.use3D && LG.Renderer.look && this.joy.id === null) {
          const lr = (this.keys.ArrowRight || this.keys.c ? 1 : 0) - (this.keys.ArrowLeft || this.keys.q ? 1 : 0);
          if (lr) LG.Renderer.look(lr * 2.1 * dt);
        }
        const camYaw = this.use3D && LG.Renderer.footYaw ? LG.Renderer.footYaw() : -Math.PI / 2;
        const fx = Math.cos(camYaw), fy = Math.sin(camYaw);
        const rx = -fy, ry = fx;
        const ix = this.input.x, iy = this.input.y;
        this.input = {
          x: ix * rx - iy * fx, y: ix * ry - iy * fy, attack: this.input.attack
        };
      }

      LG.Chars.updatePlayer(this, dt, this.input);
      // in first person the character faces wherever you look, so shots follow the view
      if (!p.car && this.settings && this.settings.camera === 'first' && this.use3D && LG.Renderer.footYaw) {
        p.angle = LG.Renderer.footYaw();
      }
      LG.Vehicles.update(this, dt);
      this.updateWanted(dt);
      if (this.state !== 'playing') return;
      LG.Vehicles.resolveCollisions(this);
      LG.Chars.updateCarHits(this, dt);
      LG.Chars.updatePeds(this, dt);
      LG.Chars.updateEnemies(this, dt);
      LG.Chars.updateBullets(this, dt);
      LG.Chars.updateParticles(dt);
      this.updateCollectibles();
      this.tryMissionStart();

      // ambient traffic stays populated
      if (LG.Vehicles.traffic.length < LG.Vehicles.trafficTarget && Math.random() < dt * 0.45) {
        LG.Vehicles.spawnTraffic(p.x, p.y);
      }
      // engine + siren audio
      if (p.car) Sound.updateEngine(true, Math.abs(p.car.speed) / p.car.spec.maxSpeed);
      else Sound.updateEngine(false, 0);
      Sound.updateSiren(this.wanted > 0 && LG.Vehicles.police.length > 0);

      this.hudT -= dt;
      if (this.hudT <= 0) { this.hudT = 0.12; this.updateContext(); }
      this.updateHud();

      this.saveT -= dt;
      if (this.saveT <= 0) {
        if (this.settings && this.settings.autoSave === false) this.saveT = 4;
        else this.save();
      }
    },

    render(dt) {
      if (this.use3D && LG.Renderer) {
        try {
          LG.Renderer.sync(this, dt, this.time);
          return;
        } catch (err) {
          console.warn('LUNGSOD: 3D render error, switching to 2D fallback.', err);
          this.fallback2D(err && err.message);
        }
      }
      const ctx = this.ctx; if (!ctx) return;
      const w = this.w, h = this.h, dpr = this.dpr, cam = this.cam;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const p = this.player;
      let tx, ty, tz;
      if (this.state === 'title' || !this.started) {
        tx = CFG.CITY * 0.52 + Math.cos(this.time * 0.07) * 950;
        ty = CFG.CITY * 0.5 + Math.sin(this.time * 0.09) * 800;
        tz = 0.66;
      } else if (p && p.car && p.car.type === 'plane' && p.car.alt > 18) {
        tx = p.x; ty = p.y; tz = 0.68;
      } else {
        tx = p.x; ty = p.y; tz = 1.0;
      }
      cam.x = U.damp(cam.x, tx, 5.5, dt); cam.y = U.damp(cam.y, ty, 5.5, dt);
      cam.zoom = U.damp(cam.zoom, tz, 3, dt);
      const shk = this.settings && this.settings.shake === false ? 0 : this.shake;
      const sx = (Math.random() - 0.5) * shk, sy = (Math.random() - 0.5) * shk;
      const z = cam.zoom;
      const halfW = w / (2 * z) + 80, halfH = h / (2 * z) + 80;
      const view = { x0: cam.x - halfW, y0: cam.y - halfH, x1: cam.x + halfW, y1: cam.y + halfH };
      ctx.save();
      ctx.translate(w / 2 + sx, h / 2 + sy);
      ctx.scale(z, z);
      ctx.translate(-cam.x, -cam.y);
      World.draw(ctx, view);
      LG.Missions.draw(ctx, this, this.time);
      LG.Vehicles.draw(ctx, view, this.time);
      if (!(p && p.car && p.car.type === 'plane' && p.car.alt > 18)) LG.Chars.draw(ctx, view, this.time);
      else { /* draw particles & bullets while flying */ LG.Chars.draw(ctx, { x0: view.x0, y0: view.y0, x1: view.x1, y1: view.y1 }, this.time); }
      ctx.restore();
    },

    // ---- getting in and out of rides --------------------------------------
    action() {
      if (this.state !== 'playing') return;
      if (this.player.car) this.exitCar();
      else this.enterNearest();
    },

    findRide() {
      const p = this.player;
      let best = null, bestD = Infinity;
      for (const c of LG.Vehicles.list) {
        if (c === p.car || c.hp <= 0) continue;
        const r = c.type === 'boat' ? 152 : c.type === 'plane' ? 130 : 98;
        const d = U.dist(p.x, p.y, c.x, c.y);
        if (d < r && d < bestD) { bestD = d; best = c; }
      }
      return best;
    },

    enterNearest() {
      const car = this.findRide();
      if (!car) { this.toast('No ride nearby — get closer to a car.', 'info'); return; }
      this.enterCar(car);
    },

    enterCar(car) {
      if (!car || this.state !== 'playing') return;
      const p = this.player, was = car.kind;
      const pull = (arr) => { const i = arr.indexOf(car); if (i >= 0) arr.splice(i, 1); };
      if (was === 'traffic') pull(LG.Vehicles.traffic);
      if (was === 'police') pull(LG.Vehicles.police);
      if (was === 'parked') pull(LG.Vehicles.parked);
      car.kind = 'player'; car.speed = 0; car.steer = 0; car.nitroTime = 0; car.hitCd = 0;
      LG.Vehicles.player = car;
      p.car = car; p.x = car.x; p.y = car.y; p.angle = car.angle; p.vx = 0; p.vy = 0;
      if (car.type !== 'plane') car.alt = 0;
      this.bustMeter = 0; this._bustWarn = false;
      if (was === 'traffic') {
        this.crime('jack'); LG.Chars.panic(car.x, car.y, 420); Sound.play('horn');
        this.toast('Carjacked! Hold on tight.', 'warn');
      } else if (was === 'police') {
        this.crime('copcar'); LG.Chars.panic(car.x, car.y, 420); Sound.play('horn');
      } else {
        const msg = car.type === 'motorcycle' ? 'Motor started — lane split!' :
          car.type === 'plane' ? 'Eroplano ready. Hold gas to take off!' :
          car.type === 'boat' ? 'Barko untied. Sail the harbor!' :
          car.type === 'sports' ? 'Sports car acquired!' : 'Wheels acquired!';
        Sound.play('select');
        this.toast(msg, car.type === 'boat' || car.type === 'plane' ? 'mission' : 'info');
      }
      if (LG.Renderer && LG.Renderer.onEnter) LG.Renderer.onEnter(car);
      this.updateHud();
    },

    exitCar() {
      const p = this.player, car = p.car;
      if (!car) return;
      if (car.type === 'plane' && car.alt > 22) { this.toast('Land the plane before hopping out!', 'warn'); return; }
      let px, py;
      if (car.type === 'boat') {
        const offX = car.x - CFG.CITY, offY = car.y - CFG.CITY, lim = 102;
        if (offX > 0 && offY > 0) {
          if (Math.hypot(offX, offY) > lim) { this.toast('Dock near the shore first!', 'warn'); return; }
          px = CFG.CITY - 26; py = CFG.CITY - 26;
        } else if (offX > 0) {
          if (offX > lim) { this.toast('Steer closer to the harbor road!', 'warn'); return; }
          px = CFG.CITY - 26; py = U.clamp(car.y, 26, CFG.CITY - 26);
        } else {
          if (offY > lim) { this.toast('Steer closer to the shore road!', 'warn'); return; }
          py = CFG.CITY - 26; px = U.clamp(car.x, 26, CFG.CITY - 26);
        }
      } else {
        const side = car.radius + 15;
        px = car.x - Math.sin(car.angle) * side; py = car.y + Math.cos(car.angle) * side;
        const a = World.resolveCircle(px, py, 10);
        if (a.hit) { px = car.x + Math.sin(car.angle) * side; py = car.y - Math.cos(car.angle) * side; }
      }
      const res = World.resolveCircle(px, py, 10);
      px = res.x; py = res.y;
      const fast = Math.abs(car.speed) > 190 && car.type !== 'boat' && !(car.type === 'plane' && car.alt > 5);
      car.kind = 'parked'; car.speed = 0; car.steer = 0; car.nitroTime = 0; car.alt = 0;
      if (LG.Vehicles.parked.indexOf(car) < 0) LG.Vehicles.parked.push(car);
      LG.Vehicles.player = null;
      p.car = null; p.x = px; p.y = py; p.angle = car.angle; p.vx = 0; p.vy = 0; p.invuln = Math.max(p.invuln, 0.7);
      p.car = null;
      Sound.play('select');
      if (fast) this.hurtPlayer(6, 'bail');
    },

    spawnGetaway(x, y) {
      let pt = World.resolveCircle(x + 74, y + 26, 18);
      const car = LG.Vehicles.makeCar('parked', 'sports', '#ff5a5f', pt.x, pt.y, 0);
      if (World.hitsBuilding(car.x, car.y, car.radius)) {
        pt = World.resolveCircle(x + 20, y + 70, 18);
        car.x = pt.x; car.y = pt.y;
      }
      LG.Vehicles.list.push(car); LG.Vehicles.parked.push(car);
      this.toast('A getaway car is waiting nearby!', 'mission');
      return car;
    },

    onPlaneTakeoff() {
      this.toast('Cleared for takeoff! Fly over the city.', 'mission');
      this.shake = Math.max(this.shake, 5);
    },

    // ---- crimes, wanted stars & police ------------------------------------
    crime(type) {
      const table = {
        ped: [1, 'Citizen hurt! +★'], jack: [1, 'Carjacking! +★'], gunfire: [1, 'Shots fired! +★'],
        cop: [1, 'Cop attacked! +★'], copcar: [2, 'Cruiser stolen! +★★'], copcarhit: [1, 'Cop car damaged! +★']
      };
      const t = table[type] || [1, 'Crime committed! +★'];
      if (type === 'gunfire') {
        if (this.gunCrimeT > 0) return;
        this.gunCrimeT = 5;
      }
      const before = this.wanted;
      this.addWanted(t[0], type);
      if (this.wanted > before) this.toast(t[1], 'warn');
    },

    addWanted(n) { this.setWanted(this.wanted + n, 'crime'); },

    setWanted(n, reason) {
      n = U.clamp(Math.round(n), 0, 5);
      const old = this.wanted;
      this.wanted = n;
      if (n > old) { this.coolTimer = 0; Sound.play('star'); }
      if (n === 0) { this.clearPolice(); this.coolTimer = 0; this.bustMeter = 0; this._bustWarn = false; }
      if (n > old) this.copSpawnT = Math.min(this.copSpawnT, 0.15);
      this.updateStars();
    },

    clearPolice() {
      const list = LG.Vehicles.police.slice();
      for (const c of list) {
        if (this.state === 'playing' && c.x > 0) LG.Chars.smoke(c.x, c.y);
        LG.Vehicles.remove(c);
      }
      if (LG.Vehicles.police.length) LG.Vehicles.police.length = 0;
      Sound.updateSiren(false);
    },

    updateStars() {
      const spans = this.ui.wantedStars.children;
      for (let i = 0; i < spans.length; i++) spans[i].classList.toggle('on', i < this.wanted);
    },

    updateWanted(dt) {
      const pl = this.player;
      if (!pl) return;
      const px = pl.car ? pl.car.x : pl.x, py = pl.car ? pl.car.y : pl.y;
      if (this.wanted <= 0) {
        if (LG.Vehicles.police.length) this.clearPolice();
        this.coolTimer = 0; this.copSpawnT = 0; this.bustMeter = 0; this._bustWarn = false;
        return;
      }
      const airborne = !!(pl.car && pl.car.type === 'plane' && pl.car.alt > 18);
      let seen = false, close = false;
      this.copSpawnT -= dt;
      for (const c of LG.Vehicles.police) {
        if (c.hp <= 0) continue;
        c.shootCd -= dt;
        const d = U.dist(px, py, c.x, c.y);
        if (d < 520) seen = true;
        if (d < 400 && c.shootCd <= 0 && !airborne) {
          c.shootCd = 1.05 + Math.random() * 0.6 - Math.min(0.35, this.wanted * 0.05);
          const sx = c.x + Math.cos(c.angle) * 20, sy = c.y + Math.sin(c.angle) * 20;
          LG.Chars.fireAtPlayer(this, sx, sy, 'cop', 5 + this.wanted, 455);
          Sound.play('shoot');
        }
        if (pl.car && pl.car.type !== 'boat' && pl.car.type !== 'plane' && d < pl.car.radius + c.radius + 8 && Math.abs(c.speed) > 45) {
          this.damageCar(pl.car, (13 + this.wanted * 2.5) * dt, 'cop');
          if (this.state !== 'playing') return;
        }
        if (pl.invuln <= 0) {
          if (!pl.car && d < 62) close = true;
          if (pl.car && pl.car.type !== 'boat' && pl.car.type !== 'plane' && d < 86) close = true;
        }
      }
      // losing the heat: stay out of a cop's sight radius long enough
      if (!seen) {
        this.coolTimer += dt;
        if (this.coolTimer > 4.2) {
          this.coolTimer = 0;
          const before = this.wanted;
          this.setWanted(this.wanted - 1, 'cool');
          if (this.wanted === 0) this.toast('Heat cleared! You lost the cops.', 'boost');
          else if (this.wanted < before) this.toast('Heat dropping… keep out of sight.', 'info');
          if (this.wanted === 0) { this.bustMeter = 0; return; }
        }
      } else this.coolTimer = 0;

      // dispatch cruisers (stop dispatching while the player is lying low)
      const maxCops = Math.min(4, this.wanted);
      if (LG.Vehicles.police.length < maxCops && this.copSpawnT <= 0 && this.coolTimer < 0.9) {
        const c = LG.Vehicles.spawnPolice(pl, 620);
        if (c) { this.copSpawnT = 3.3; Sound.play('star'); }
        else this.copSpawnT = 1.5;
      }

      // bust meter when a cruiser corners the player
      if (close) {
        if (this.bustMeter <= 0 && !this._bustWarn) {
          this._bustWarn = true;
          this.toast(pl.car ? 'Cops are ramming you — shake them!' : 'Police are on you — move!', 'danger');
        }
        this.bustMeter += dt;
        if (this.bustMeter >= (pl.car ? 0.95 : 0.78)) { this.endRun('busted'); return; }
      } else {
        this.bustMeter = Math.max(0, this.bustMeter - dt * 2.4);
        if (this.bustMeter <= 0) this._bustWarn = false;
      }
    },

    damageCar(car, dmg, source) {
      if (!car || car.hp <= 0) return;
      if (car === this.player.car) {
        car.hp -= dmg;
        if (car.hp <= 0) {
          car.hp = 0;
          const cx = car.x, cy = car.y;
          LG.Chars.boomFx(cx, cy);
          LG.Vehicles.remove(car);
          this.player.car = null; LG.Vehicles.player = null;
          Sound.play('boom'); this.shake = Math.max(this.shake, 12);
          if (this.state !== 'playing') return;
          if (this.player.hp <= 30) { this.player.hp = 0; this.endRun('wasted'); return; }
          this.player.x = cx; this.player.y = cy;
          this.hurtPlayer(30, 'boom');
          this.toast(car.type === 'plane' ? 'Eroplano wrecked!' : car.type === 'boat' ? 'Barko wrecked!' : 'Ride wrecked!', 'danger');
        }
        return;
      }
      car.hp -= dmg;
      if (car.hp <= 0) {
        const wasPolice = car.kind === 'police';
        LG.Chars.boomFx(car.x, car.y);
        Sound.play('boom');
        this.shake = Math.max(this.shake, Math.min(9, U.dist(car.x, car.y, this.player.x, this.player.y) * 0.02));
        LG.Vehicles.remove(car);
        if (wasPolice && source === 'player') this.crime('copcarhit');
        const p = this.player;
        if (U.dist(car.x, car.y, p.x, p.y) < 120 && p.invuln <= 0) {
          if (p.car) this.damageCar(p.car, 16, 'boom');
          else this.hurtPlayer(12, 'boom');
        }
      }
    },

    hurtPlayer(dmg, source) {
      if (this.state !== 'playing') return;
      const p = this.player;
      if (p.invuln > 0 || p.hp <= 0) return;
      p.hp = Math.max(0, p.hp - dmg);
      p.hurtTimer = 2.8; p.flash = 0.28;
      this.hurtFlash = Math.min(1, this.hurtFlash + 0.55);
      this.shake = Math.max(this.shake, 7);
      this.vibrate(45);
      Sound.play('hit');
      if (p.hp <= 0) this.endRun('wasted');
    },

    // FX delegates used by vehicles & characters (sparks, tyre dust, smoke)
    sparks(x, y, n, color) { LG.Chars.sparks(x, y, n, color); },
    dust(x, y) { LG.Chars.dust(x, y); },
    smoke(x, y) { LG.Chars.smoke(x, y); },

    onEnemyKilled() {
      this.addCash(30, 'thug drop');
      this.toast('Thug down! Dropped ' + U.formatPeso(30), 'cash');
    },

    endRun(kind) {
      if (this.state !== 'playing') return;
      const p = this.player;
      LG.Missions.active = false; LG.Missions.step = 0; LG.Missions.cooldown = 2.2;
      LG.Chars.enemies = [];
      if (p.car) {
        const car = p.car;
        const i = LG.Vehicles.list.indexOf(car); if (i >= 0) LG.Vehicles.list.splice(i, 1);
        const j = LG.Vehicles.parked.indexOf(car); if (j >= 0) LG.Vehicles.parked.splice(j, 1);
        LG.Vehicles.player = null; p.car = null;
      }
      this.clearPolice(); this.setWanted(0, 'reset');
      this.coolTimer = 0; this.bustMeter = 0; this._bustWarn = false;
      Sound.stopEngine(true);
      const fee = Math.min(this.cash, Math.max(60, Math.round(this.cash * 0.25)));
      this.cash -= fee;
      this.save();
      if (kind === 'wasted') Sound.play('fail');
      const isW = kind === 'wasted';
      this.openModal({
        tone: isW ? 'coral' : 'blue',
        badge: isW ? 'WASTED' : 'BUSTED', badgeTone: isW ? 'coral' : 'blue',
        icon: isW ? '💀' : '🚓',
        title: isW ? 'Wasted!' : 'Busted!',
        desc: isW ? 'The streets of Lungsod got the better of you. You wake up at the hospital with a lighter wallet.'
          : 'The PNP caught up with you. You pay a fine at the station and walk free.',
        extra: '<span class="chip coral">Fee −' + U.formatPeso(fee) + '</span><span class="chip">Cash left ' + U.formatPeso(this.cash) + '</span>',
        primary: isW ? 'RESPAWN' : 'WALK FREE', secondary: '',
        onPrimary: () => { this.closeModal(); this.respawn(); }
      });
    },

    respawn() {
      const p = this.player;
      p.hp = p.maxHp; p.invuln = 2.8; p.hurtTimer = 0; p.flash = 0; p.dashTime = 0; p.dashCd = 0;
      p.x = World.pois.hospital.x; p.y = World.pois.hospital.y; p.angle = 0; p.vx = 0; p.vy = 0; p.car = null;
      LG.Chars.enemies = []; LG.Chars.bullets = [];
      LG.Vehicles.player = null;
      this.clearPolice(); this.setWanted(0, 'reset');
      this.coolTimer = 0; this.bustMeter = 0; this.hurtFlash = 0; this.shake = 0; this._bustWarn = false;
      this.input = { x: 0, y: 0, attack: false }; this.joy.id = null; this.atkHeld = false;
      this.ui.btnAtk.classList.remove('pressed');
      if (LG.Renderer && LG.Renderer.snap) LG.Renderer.snap(this);
      Sound.play('heal');
      this.toast('Patched up at the hospital. Back to work!', 'info');
      this.save();
    },

    // ---- modals -----------------------------------------------------------
    openModal(cfg) {
      this.modal = cfg;
      this.state = 'modal';
      document.body.classList.add('modal-open');
      const ui = this.ui;
      ui.modalCard.className = 'modal-card' + (cfg.tone ? ' ' + cfg.tone : '');
      ui.modalBadge.className = 'modal-badge ' + (cfg.badgeTone || 'gold');
      ui.modalBadge.textContent = cfg.badge || '';
      ui.modalIcon.textContent = cfg.icon || '★';
      ui.modalTitle.textContent = cfg.title || '';
      ui.modalDesc.textContent = cfg.desc || '';
      ui.modalExtra.innerHTML = cfg.extra || '';
      ui.modalPrimary.textContent = cfg.primary || 'CONTINUE';
      ui.modalSecondary.textContent = cfg.secondary || '';
      ui.modalSecondary.classList.toggle('hidden', !cfg.secondary);
      ui.modalPrimary.onclick = () => {
        Sound.play('click');
        if (cfg.onPrimary) cfg.onPrimary();
      };
      ui.modalSecondary.onclick = () => {
        Sound.play('click');
        if (cfg.onSecondary) cfg.onSecondary();
      };
      ui.modal.classList.remove('hidden');
      if (cfg.onMount) cfg.onMount(ui.modalExtra);
    },

    closeModal() {
      this.ui.modal.classList.add('hidden');
      this.modal = null;
      document.body.classList.remove('modal-open');
      this.state = this.started ? 'playing' : 'title';
      this.last = U.nowMs();
    },

    // ---- pause menu (classic San Andreas-style list + compact panels) ----
    openPause(tab, sub) {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.pauseTab = PAUSE_TABS[tab] ? tab : 'pause';
      const nav = PAUSE_TABS[this.pauseTab].nav;
      this.pauseSub = nav.some(n => n.id === sub) ? sub : nav[0].id;
      this.settings.station = U.clamp(Sound.stationIndex, 0, Sound.stations.length - 1);
      this.settings.music = !!Sound.musicOn;
      this.settings.sfx = !!Sound.sfxOn;
      this.stationPreview = this.settings.station;
      document.body.classList.add('paused');
      Sound.setMusicDucked(true);
      Sound.play('click');
      this.ui.pauseMenu.classList.remove('hidden');
      this.renderPause();
      this.last = U.nowMs();
    },

    closePause() {
      if (this.state !== 'paused') return;
      // any un-confirmed radio preview snaps back to the saved station
      if (this.settings && this.settings.station !== this.stationPreview) Sound.setStation(this.settings.station);
      this.ui.pauseMenu.classList.add('hidden');
      document.body.classList.remove('paused');
      this.state = 'playing';
      Sound.setMusicDucked(false);
      this.last = U.nowMs();
      this.updateHud();
    },

    saveNow(silent) {
      this.save();
      this.savedLabel = 'Saved at ' + new Date().toLocaleTimeString();
      if (!silent) { Sound.play('select'); this.renderPause(); }
    },

    quitToTitle() {
      this.save();
      this.ui.pauseMenu.classList.add('hidden');
      document.body.classList.remove('paused');
      Sound.setMusicDucked(false);
      this.showTitle();
    },

    // switch station out in the city (also used by R / arrow keys in pause)
    cycleStation(dir) {
      const n = Sound.stations.length;
      const i = ((Sound.stationIndex + (dir || 1)) % n + n) % n;
      if (!Sound.musicOn) Sound.setMusic(true);
      Sound.setStation(i);
      this.settings.music = true;
      this.settings.station = i;
      this.stationPreview = i;
      this.save();
      if (this.state === 'paused') {
        if (this.pauseTab === 'radio') this.renderPause();
      } else {
        const st = Sound.currentStation();
        this.toast(st.freq + ' FM · ' + st.name + ' — ' + st.tag, 'info');
      }
      this.updateHud();
    },

    previewStation(i) {
      const n = Sound.stations.length;
      this.stationPreview = ((i % n) + n) % n;
      Sound.setStation(this.stationPreview); // audible live preview (ducked under pause)
      Sound.play('select');
      this.renderPause();
    },

    tuneIn(i) {
      const n = Sound.stations.length;
      if (i !== undefined) this.stationPreview = ((i % n) + n) % n;
      this.settings.station = this.stationPreview;
      this.settings.music = true;
      Sound.setStation(this.stationPreview);
      Sound.setMusic(true);
      Sound.setMusicVol(this.settings.musicVol);
      Sound.play('select');
      this.save();
      this.updateHud();
      this.renderPause();
    },

    changeOption(key, dir) {
      const s = this.settings; if (!s) return;
      const step = dir >= 0 ? 1 : -1;
      const pick = (arr, cur) => arr[(((arr.indexOf(cur) + step) % arr.length) + arr.length) % arr.length];
      switch (key) {
        case 'sfx': s.sfx = !s.sfx; Sound.setSfx(s.sfx); break;
        case 'music': s.music = !s.music; Sound.setMusic(s.music); break;
        case 'musicVol': s.musicVol = U.clamp(Math.round((s.musicVol + step * 0.1) * 10) / 10, 0.1, 1); Sound.setMusicVol(s.musicVol); break;
        case 'quality': s.quality = pick(['performance', 'balanced', 'high'], s.quality); if (LG.Renderer && LG.Renderer.setQuality) LG.Renderer.setQuality(s.quality); break;
        case 'camera': s.camera = s.camera === 'first' ? 'third' : 'first'; if (LG.Renderer && LG.Renderer.snap) LG.Renderer.snap(this); break;
        case 'units': s.units = s.units === 'kmh' ? 'mph' : 'kmh'; break;
        case 'shake': s.shake = !s.shake; break;
        case 'autoAim': s.autoAim = !s.autoAim; break;
        case 'sensitivity': s.sensitivity = pick(['low', 'medium', 'high'], s.sensitivity); this.applyJoySensitivity(); break;
        case 'vibrate': s.vibrate = !s.vibrate; if (s.vibrate) this.vibrate(35); break;
        case 'autoSave': s.autoSave = !s.autoSave; break;
      }
      Sound.play('click');
      this.savedLabel = '';
      this.save();
      this.updateHud();
      this.renderPause();
    },

    onPauseClick(e) {
      const el = e.target.closest('[data-ptab],[data-psub],[data-opt],[data-act],[data-station],[data-show]');
      if (!el || !this.ui.pauseMenu.contains(el)) return;
      const d = el.dataset;
      if (d.ptab) {
        const tab = PAUSE_TABS[d.ptab]; if (!tab) return;
        this.pauseTab = d.ptab; this.pauseSub = tab.nav[0].id;
        if (d.ptab !== 'radio' && this.settings.station !== this.stationPreview) {
          this.stationPreview = this.settings.station; Sound.setStation(this.settings.station);
        }
        Sound.play('click'); this.renderPause(); return;
      }
      if (d.psub) {
        const tab = PAUSE_TABS[this.pauseTab];
        if (!tab || !tab.nav.some(n => n.id === d.psub)) return;
        this.pauseSub = d.psub;
        if (this.pauseTab === 'radio' && this.settings.station !== this.stationPreview) {
          this.stationPreview = this.settings.station; Sound.setStation(this.settings.station);
        }
        Sound.play('click'); this.renderPause(); return;
      }
      if (d.station !== undefined) { this.previewStation(+d.station); return; }
      if (d.show !== undefined) { const sh = SHOWS[+d.show]; if (sh) this.tuneIn(sh.station); return; }
      if (d.opt) { this.changeOption(d.opt, +d.dir || 1); return; }
      if (d.act) { this.pauseAction(d.act); return; }
    },

    pauseAction(act) {
      switch (act) {
        case 'resume': Sound.play('click'); this.closePause(); break;
        case 'quit': Sound.play('click'); this.quitToTitle(); break;
        case 'save': this.saveNow(false); break;
        case 'tunein': this.tuneIn(); break;
        case 'stprev': this.previewStation(this.stationPreview - 1); break;
        case 'stnext': this.previewStation(this.stationPreview + 1); break;
        case 'mute': {
          const on = !this.settings.music;
          this.settings.music = on; Sound.setMusic(on); Sound.play('click');
          this.save(); this.updateHud(); this.renderPause(); break;
        }
        case 'mapbrief': this.pauseSub = 'brief'; Sound.play('click'); this.renderPause(); break;
      }
    },

    renderPause() {
      const ui = this.ui; if (!ui.pauseMenu || !this.settings) return;
      const tab = PAUSE_TABS[this.pauseTab] || PAUSE_TABS.pause;
      ui.pauseTitle.textContent = tab.title;
      ui.pauseCash.textContent = U.formatPeso(this.cash);
      ui.pauseNav.innerHTML =
        '<div class="pause-tabs">' + Object.keys(PAUSE_TABS).map(k =>
          '<button class="pause-tab' + (k === this.pauseTab ? ' on' : '') + '" data-ptab="' + k + '">' + PAUSE_TABS[k].title + '</button>').join('') + '</div>' +
        tab.nav.map(n => '<button class="nav-btn' + (n.id === this.pauseSub ? ' on' : '') + '" data-psub="' + n.id + '">' + n.label + '</button>').join('');
      ui.pauseHints.innerHTML = PAUSE_HINTS[this.pauseTab] || '';
      ui.pauseContent.innerHTML = this.renderPauseBody();
      if (this.pauseTab === 'pause' && this.pauseSub === 'map') this.drawPauseMap();
    },

    renderPauseBody() {
      if (this.pauseTab === 'pause') {
        if (this.pauseSub === 'brief') return this.briefPanelHTML();
        if (this.pauseSub === 'stats') return this.statsPanelHTML();
        return this.mapPanelHTML();
      }
      if (this.pauseTab === 'radio') {
        if (this.pauseSub === 'ondemand') return this.onDemandPanelHTML();
        if (this.pauseSub === 'radio') return this.radioPanelHTML();
        return this.vehiclePanelHTML();
      }
      if (this.pauseTab === 'settings') return this.settingsPanelHTML();
      return this.controlsPanelHTML();
    },

    landmarks() {
      const P = World.pois;
      return [
        { name: 'Poblacion', x: P.spawn.x, y: P.spawn.y, note: 'Downtown Lungsod — most jobs start around here.' },
        { name: "Lola Nena's Carinderia", x: P.lola.x, y: P.lola.y, note: 'Home of the famous halo-halo.' },
        { name: 'Barangay Hall', x: P.customer.x, y: P.customer.y, note: 'Mang Tino and the jeepney terminal are close by.' },
        { name: 'Public Market', x: P.market.x, y: P.market.y, note: 'Crowded stalls and short alleyways.' },
        { name: 'Fiesta Plaza', x: P.fiesta.x, y: P.fiesta.y, note: 'Big park in the south-east corner of the city.' },
        { name: 'St. Lungsod Hospital', x: P.hospital.x, y: P.hospital.y, note: 'Get patched up here after a wipeout.' },
        { name: 'Lungsod Airfield', x: P.airport.x, y: P.airport.y, note: 'The eroplano waits on the apron.' },
        { name: 'East Harbor', x: P.dock.x, y: P.dock.y, note: 'The barko is moored along the east pier.' }
      ];
    },

    nearestLandmark(x, y) {
      let best = null, bd = Infinity;
      for (const l of this.landmarks()) {
        const d = U.dist(x, y, l.x, l.y);
        if (d < bd) { bd = d; best = l; }
      }
      return best;
    },

    mapPanelHTML() {
      const p = this.player, c = p.car;
      const px = c ? c.x : p.x, py = c ? c.y : p.y;
      const near = this.nearestLandmark(px, py);
      const found = World.collectibles.filter(k => k.taken).length;
      const target = LG.Missions.target(this);
      return '<div class="pause-panel map-panel">' +
        '<div class="panel-head"><h3>City Map</h3><span>LUNGSOD · COMPACT VIEW</span></div>' +
        '<div class="map-layout">' +
          '<div class="map-canvas-wrap"><canvas id="pauseMap" width="720" height="720"></canvas><div class="map-north">N</div></div>' +
          '<div class="map-side">' +
            '<div class="map-info"><span>You are near</span><b>' + near.name + '</b><small>' + near.note + '</small></div>' +
            '<div class="legend">' +
              '<div class="legend-row"><i class="white"></i>You</div>' +
              '<div class="legend-row"><i class="gold"></i>Job marker</div>' +
              '<div class="legend-row"><i class="gold"></i>Stashes ' + found + '/' + World.collectibles.length + '</div>' +
              '<div class="legend-row"><i class="red"></i>Thugs' + (this.wanted > 0 ? ' / cops' : '') + '</div>' +
              '<div class="legend-row"><i class="green"></i>Hospital</div>' +
              '<div class="legend-row"><i class="blue"></i>Airport &amp; harbor</div>' +
            '</div>' +
            '<div class="map-actions">' +
              '<button class="pbtn yellow sm" data-act="resume">Back to streets</button>' +
              '<button class="pbtn ghost sm" data-psub="brief">' + (target ? 'Job brief' : 'Next job') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    },

    drawPauseMap() {
      const cv = $('pauseMap'); if (!cv) return;
      const g = cv.getContext('2d'); if (!g) return;
      const S = cv.width, pad = 14, size = S - pad * 2, W = CFG.WORLD, s = size / W;
      const mx = (x) => pad + x * s, my = (y) => pad + y * s;
      g.clearRect(0, 0, S, S);
      // sea
      g.fillStyle = '#164b70'; g.fillRect(0, 0, S, S);
      g.fillStyle = 'rgba(255,255,255,0.045)';
      for (let y = 10; y < S; y += 34) g.fillRect(0, y, S, 9);
      // city slab
      g.fillStyle = '#2a3142'; g.fillRect(pad, pad, CFG.CITY * s, CFG.CITY * s);
      // blocks: sidewalk pad + lot colour
      for (const b of World.blocks) {
        const x = pad + b.x0 * s, y = pad + b.y0 * s, w = 256 * s, h = 256 * s;
        g.fillStyle = '#dfd3bd';
        U.roundRect(g, x - 11 * s, y - 11 * s, w + 22 * s, h + 22 * s, 8 * s); g.fill();
        if (b.type === 'park') g.fillStyle = '#5eb85b';
        else if (b.type === 'market') g.fillStyle = '#e0b972';
        else if (b.type === 'airport') g.fillStyle = '#8d95a9';
        else if (b.type === 'parking') g.fillStyle = '#5d667c';
        else g.fillStyle = b.color || '#98a4b8';
        U.roundRect(g, x, y, w, h, 5 * s); g.fill();
        if (b.type === 'building') {
          g.fillStyle = 'rgba(8,12,20,0.25)';
          g.fillRect(x + 22 * s, y + 22 * s, w - 44 * s, 7 * s);
        } else if (b.type === 'park') {
          g.fillStyle = '#ead8b2';
          g.fillRect(x + w / 2 - 4 * s, y + 8 * s, 8 * s, h - 16 * s);
          g.fillRect(x + 8 * s, y + h / 2 - 4 * s, w - 16 * s, 8 * s);
        }
      }
      // POI badges
      const P = World.pois;
      const poi = (pt, color, letter) => {
        const x = mx(pt.x), y = my(pt.y);
        g.fillStyle = '#0a0c0b'; g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill();
        g.fillStyle = color; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#0a0c0b'; g.font = '700 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(letter, x, y + 1);
      };
      poi(P.hospital, '#f4f1e8', 'H');
      poi(P.airport, '#8cc9f5', 'A');
      poi(P.dock, '#8cc9f5', 'B');
      poi(P.market, '#ffd84a', 'M');
      poi(P.fiesta, '#75d06a', 'F');
      // stash markers
      for (const c of World.collectibles) {
        const x = mx(c.x), y = my(c.y);
        g.lineWidth = 2.5; g.strokeStyle = '#0a0c0b';
        g.fillStyle = c.taken ? 'rgba(255,255,255,0.22)' : '#ffd23f';
        g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      const time = this.time || 0;
      // mission marker
      const target = LG.Missions.target(this);
      if (target) {
        const x = mx(target.x), y = my(target.y);
        const pulse = 1 + Math.sin(time * 5) * 0.18;
        g.strokeStyle = '#ffd23f'; g.lineWidth = 5;
        g.beginPath(); g.arc(x, y, 17 * pulse, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#ffd23f'; g.strokeStyle = '#0a0c0b'; g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x, y - 13); g.lineTo(x + 11, y); g.lineTo(x, y + 13); g.lineTo(x - 11, y); g.closePath();
        g.fill(); g.stroke();
      }
      // police & thugs
      for (const c of LG.Vehicles.police) {
        const x = mx(c.x), y = my(c.y);
        g.fillStyle = (Math.floor(time * 8) % 2) ? '#ff4d5a' : '#4da3ff';
        g.strokeStyle = '#0a0c0b'; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      for (const e of LG.Chars.enemies) {
        if (e.hp <= 0) continue;
        const x = mx(e.x), y = my(e.y);
        g.fillStyle = '#ff5a5f'; g.strokeStyle = '#0a0c0b'; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      // player arrow
      const p = this.player, c = p.car;
      const ppx = mx(c ? c.x : p.x), ppy = my(c ? c.y : p.y);
      const a = c ? c.angle : p.angle;
      g.save();
      g.translate(ppx, ppy); g.rotate(a + Math.PI / 2);
      g.fillStyle = '#ffffff'; g.strokeStyle = '#0a0c0b'; g.lineWidth = 4; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(0, -19); g.lineTo(13, 14); g.lineTo(0, 7); g.lineTo(-13, 14); g.closePath();
      g.fill(); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2;
      g.strokeRect(pad + 1, pad + 1, size - 2, size - 2);
    },

    briefPanelHTML() {
      const list = LG.Missions.list || [];
      const active = LG.Missions.active;
      const idx = active ? LG.Missions.index : Math.min(LG.Missions.index, list.length - 1);
      const m = list[idx];
      if (!m) {
        return '<div class="pause-panel brief-panel"><div class="panel-head"><h3>Job Board</h3><span>ALL CLEAR</span></div>' +
          '<span class="brief-kicker">CAMPAIGN COMPLETE</span><h3>The city is yours</h3>' +
          '<p>Every job on the board is done. Cruise the streets, hunt the ten gold stashes, or take the eroplano up for a spin.</p></div>';
      }
      const stepIdx = active ? LG.Missions.step : -1;
      const steps = m.steps.map((st, i) =>
        '<li class="' + (i < stepIdx ? 'done' : i === stepIdx ? 'cur' : '') + '">' + st.label + '</li>').join('');
      return '<div class="pause-panel brief-panel">' +
        '<div class="panel-head"><h3>Job Brief</h3><span>JOB ' + (idx + 1) + ' OF ' + list.length + (active ? ' · IN PROGRESS' : ' · NEXT UP') + '</span></div>' +
        '<span class="brief-kicker">' + m.tag + ' · ' + m.contact + '</span>' +
        '<h3>' + m.title + '</h3>' +
        '<p>' + m.desc + '</p>' +
        '<div class="chips">' +
          '<span class="chip gold">Reward ' + U.formatPeso(m.reward) + '</span>' +
          (m.time ? '<span class="chip coral">' + m.time + 's limit</span>' : '') +
          '<span class="chip">' + m.steps.length + ' objective' + (m.steps.length > 1 ? 's' : '') + '</span>' +
          (active ? '<span class="chip teal">Step ' + Math.min(LG.Missions.step + 1, m.steps.length) + ' live</span>' : '') +
        '</div>' +
        '<ol class="brief-steps">' + steps + '</ol>' +
        '<p class="st-note">' + (active ? 'Follow the gold marker on your radar. Open the map for a bigger look.' : 'Roll up to the gold marker on the map and tap RIDE / walk in to start the job.') + '</p>' +
      '</div>';
    },

    statsPanelHTML() {
      const total = World.collectibles.length;
      const found = World.collectibles.filter(c => c.taken).length;
      const totalJobs = LG.Missions.list.length;
      const done = Math.min(LG.Missions.index, totalJobs);
      const mins = Math.floor(this.played / 60), secs = Math.floor(this.played % 60);
      const p = this.player;
      const card = (label, val, cls) => '<div class="stat-card"><span>' + label + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + val + '</b></div>';
      const top = this.fmtSpeed((this.topSpeed || 0) * 0.6) + ' ' + (this.settings.units === 'mph' ? 'MPH' : 'KM/H');
      return '<div class="pause-panel">' +
        '<div class="panel-head"><h3>Street Record</h3><span>' + (done >= totalJobs ? 'CAMPAIGN COMPLETE' : 'JOB ' + (done + 1) + ' OF ' + totalJobs) + '</span></div>' +
        '<div class="stat-grid">' +
          card('Cash', U.formatPeso(this.cash), 'green') +
          card('Jobs done', done + ' / ' + totalJobs, 'gold') +
          card('Stashes', found + ' / ' + total, 'gold') +
          card('Max wanted', this.maxWanted + ' ★', this.maxWanted >= 3 ? 'red' : '') +
          card('Time on streets', mins + ':' + String(secs).padStart(2, '0')) +
          card('Health', Math.round(p.hp) + ' / ' + p.maxHp, p.hp < 30 ? 'red' : '') +
          card('Top speed', top, 'blue') +
          card('Rides in town', LG.Vehicles.list.length) +
          card('Current station', Sound.currentStation().freq + ' FM', 'gold') +
          card('View', this.use3D ? '3D' : 'Classic 2D', this.use3D ? 'green' : 'red') +
        '</div>' +
        '<p class="st-note">Progress saves to this browser automatically. Music, radio and map markers stay the same when you continue.</p>' +
      '</div>';
    },

    optRow(label, hint, key, value, off) {
      return '<div class="opt-row"><div class="opt-label"><b>' + label + '</b><small>' + hint + '</small></div>' +
        '<div class="opt-ctl">' +
          '<button class="arrow" data-opt="' + key + '" data-dir="-1" aria-label="Previous ' + label + '">‹</button>' +
          '<span class="opt-val' + (off ? ' off' : '') + '">' + value + '</span>' +
          '<button class="arrow" data-opt="' + key + '" data-dir="1" aria-label="Next ' + label + '">›</button>' +
        '</div></div>';
    },

    settingsPanelHTML() {
      const s = this.settings;
      const onOff = (v) => v ? 'ON' : 'OFF';
      let head = '', rows = '';
      if (this.pauseSub === 'audio') {
        head = 'Audio';
        rows = this.optRow('Sound Effects', 'Gunfire, engines, sirens and menu clicks', 'sfx', onOff(s.sfx), !s.sfx) +
          this.optRow('Radio &amp; Music', 'Stations play while you cruise the city', 'music', onOff(s.music), !s.music) +
          this.optRow('Music Volume', 'Loudness of the radio under the street noise', 'musicVol', Math.round(s.musicVol * 100) + '%');
        rows += '<p class="st-note">Want a different station? Open the RADIO tab and preview stations with the arrows, or press R in the city.</p>';
      } else if (this.pauseSub === 'display') {
        head = 'Display';
        const qLabel = { high: 'HIGH', balanced: 'BALANCED', performance: 'PERFORMANCE' }[s.quality] || 'HIGH';
        rows = this.optRow('Camera View', 'First-person FOV view or GTA-style chase camera', 'camera', s.camera === 'first' ? 'FIRST PERSON' : 'THIRD PERSON') +
          this.optRow('3D Graphics', 'Drop to Balanced or Performance if the city stutters', 'quality', qLabel) +
          this.optRow('Speed Units', 'Shown on the vehicle speedometer', 'units', s.units === 'mph' ? 'MPH' : 'KM/H') +
          this.optRow('Camera Shake', 'Rumble on crashes, gunfire and explosions', 'shake', onOff(s.shake), !s.shake);
      } else if (this.pauseSub === 'gameplay') {
        head = 'Gameplay';
        const sens = { low: 'LOW', medium: 'MEDIUM', high: 'HIGH' }[s.sensitivity] || 'MEDIUM';
        rows = this.optRow('Auto-Aim', 'Snap shots toward the nearest thug or cop', 'autoAim', onOff(s.autoAim), !s.autoAim) +
          this.optRow('Stick Sensitivity', 'How far the stick travels for full speed', 'sensitivity', sens) +
          this.optRow('Vibration', 'Short buzz on damage and payouts', 'vibrate', onOff(s.vibrate), !s.vibrate);
      } else {
        head = 'Saving &amp; Startup';
        rows = this.optRow('Auto Save', 'Saves cash, jobs and settings in the background', 'autoSave', onOff(s.autoSave), !s.autoSave) +
          '<div class="opt-row"><div class="opt-label"><b>Save Progress</b><small>' + (this.savedLabel || 'Cash, job, stashes and settings') + '</small></div>' +
            '<div class="opt-ctl"><button class="pbtn yellow sm" data-act="save">Save now</button></div></div>' +
          '<div class="opt-row"><div class="opt-label"><b>Quit to Title</b><small>The game is saved before returning to the main menu</small></div>' +
            '<div class="opt-ctl"><button class="pbtn ghost sm" data-act="quit">Quit</button></div></div>';
      }
      return '<div class="pause-panel"><div class="panel-head"><h3>' + head + '</h3><span>CHANGES SAVE INSTANTLY</span></div>' +
        '<div class="opt-list">' + rows + '</div></div>';
    },

    stationTile(st, i, on) {
      return '<button class="st-tile' + (on ? ' on' : '') + '" data-station="' + i + '">' +
        '<span class="st-ico">' + (ST_ART[st.art] || ST_ART.radio) + '</span>' +
        '<span class="st-txt"><b>' + st.name + '</b><small>' + st.tag + ' · ' + st.dj + '</small></span>' +
        '<span class="st-tile-freq">' + st.freq + '</span>' +
      '</button>';
    },

    nowPlayingHTML() {
      const st = Sound.stations[this.stationPreview] || Sound.stations[0];
      const muted = !this.settings.music;
      return '<div class="st-now' + (muted ? ' muted' : '') + '">' +
        '<div class="st-now-top">' +
          '<div class="st-now-badge">' + (ST_ART[st.art] || ST_ART.radio) + '</div>' +
          '<div class="st-now-t"><b>' + st.name + '</b><small>' + st.freq + ' FM · ' + st.tag + '</small></div>' +
        '</div>' +
        '<p>' + st.desc + '</p>' +
        '<div class="st-now-meta"><span class="chip gold">' + (this.player.car ? 'IN ' + (VEHICLE_NAMES[this.player.car.type] || 'RIDE') : 'ON FOOT') + '</span>' +
          '<span class="chip">DJ ' + st.dj + '</span>' + (muted ? '<span class="chip coral">MUTED</span>' : '') + '</div>' +
        '<button class="pbtn yellow" data-act="tunein">Tune in</button>' +
      '</div>';
    },

    vehiclePanelHTML() {
      const s = this.settings;
      const st = Sound.stations[this.stationPreview] || Sound.stations[0];
      return '<div class="pause-panel">' +
        '<div class="panel-head"><h3>Vehicle Radio</h3><span>' + (this.player.car ? (VEHICLE_NAMES[this.player.car.type] || 'RIDE') : 'ON FOOT') + '</span></div>' +
        '<div class="radio-layout">' + this.nowPlayingHTML() +
          '<div>' +
            '<div class="opt-list">' +
              '<div class="opt-row"><div class="opt-label"><b>Station</b><small>Preview with the arrows, then tune in</small></div>' +
                '<div class="opt-ctl">' +
                  '<button class="arrow" data-act="stprev" aria-label="Previous station">‹</button>' +
                  '<span class="opt-val">' + st.freq + '</span>' +
                  '<button class="arrow" data-act="stnext" aria-label="Next station">›</button>' +
                '</div></div>' +
              this.optRow('Radio Power', 'Mute or unmute the car radio', 'music', s.music ? 'ON' : 'OFF', !s.music) +
            '</div>' +
            '<p class="st-note">Playing ' + st.name + ' (' + st.freq + ' FM) once you tune in. The radio stays on when you hop out.</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    },

    radioPanelHTML() {
      return '<div class="pause-panel">' +
        '<div class="panel-head"><h3>Radio Stations</h3><span>' + Sound.stations.length + ' STATIONS · ALL ORIGINAL</span></div>' +
        '<div class="radio-layout">' +
          '<div class="st-list">' + Sound.stations.map((st, i) => this.stationTile(st, i, i === this.stationPreview)).join('') + '</div>' +
          this.nowPlayingHTML() +
        '</div>' +
      '</div>';
    },

    onDemandPanelHTML() {
      const rows = SHOWS.map((sh, i) => {
        const st = Sound.stations[sh.station] || Sound.stations[0];
        return '<button class="st-tile' + (Sound.stationIndex === sh.station && this.settings.music ? ' on' : '') + '" data-show="' + i + '">' +
          '<span class="st-ico">' + (ST_ART[st.art] || ST_ART.radio) + '</span>' +
          '<span class="st-txt"><b>' + sh.title + '</b><small>' + st.name + ' · ' + st.freq + ' FM</small></span>' +
          '<span class="st-tile-freq">PLAY</span>' +
        '</button>';
      }).join('');
      return '<div class="pause-panel">' +
        '<div class="panel-head"><h3>On Demand</h3><span>PICK A SHOW · JUMPS STRAIGHT TO ITS STATION</span></div>' +
        '<div class="st-list">' + rows + '</div>' +
        '<p class="st-note">' + SHOWS.map(sh => sh.title + ' — ' + sh.note).join(' · ') + '</p>' +
      '</div>';
    },

    controlsPanelHTML() {
      const row = (label, keys) => '<div class="ctl-row"><span>' + label + '</span><div class="ctl-keys">' +
        keys.map(k => '<i class="kbd">' + k + '</i>').join('') + '</div></div>';
      let head = '', rows = '', note = '';
      if (this.pauseSub === 'driving') {
        head = 'Driving';
        rows = row('Accelerate', ['W']) + row('Brake / Reverse', ['S']) + row('Steer', ['A', 'D']) +
          row('Nitro boost', ['SHIFT']) + row('Enter / Exit ride', ['E', 'F']) + row('Next radio station', ['R']) +
          row('Pause menu', ['ESC', 'P']) +
          '<div class="ctl-row"><span>Touch controls</span><small>Left stick drives · NITRO boosts · EXIT hops out</small></div>' +
          '<div class="ctl-row"><span>Carjack</span><small>Tap JACK beside any traffic car or cruiser</small></div>';
        note = 'Cars slide a little at speed — ease off the gas before tight corners. Nitro charges back up in about five seconds.';
      } else if (this.pauseSub === 'airsea') {
        head = 'Flying &amp; Sailing';
        rows = row('Eroplano throttle', ['W', 'S']) + row('Eroplano bank / steer', ['A', 'D']) +
          row('Take off', ['W']) + row('Land', ['S']) + row('Next radio station', ['R']) +
          '<div class="ctl-row"><span>Take off</span><small>Hold W until the plane passes 138 speed, then keep holding to climb</small></div>' +
          '<div class="ctl-row"><span>Barko throttle</span><div class="ctl-keys"><i class="kbd">W</i><i class="kbd">S</i></div></div>' +
          row('Barko steer', ['A', 'D']) +
          row('Dock / Exit', ['E', 'F']) +
          row('Motorcycle nitro', ['SHIFT']);
        note = 'The eroplano sits at the Lungsod Airfield apron; the barko is moored at the East Harbor pier. Press E only on the ground or at the dock.';
      } else {
        head = 'On Foot';
        rows = row('Move', ['W', 'A', 'S', 'D']) + row('Look around', ['←', '→', 'Q', 'C']) + row('Dash', ['SHIFT']) + row('Shoot', ['SPACE']) +
          row('Board / Carjack ride', ['E', 'F']) + row('Next radio station', ['R']) + row('Pause menu', ['ESC', 'P']) +
          '<div class="ctl-row"><span>Touch look</span><small>Drag the right side of the screen to turn the view</small></div>' +
          '<div class="ctl-row"><span>Touch actions</span><small>Left stick moves · DASH dodges · SHOOT fires · RIDE boards</small></div>';
        note = 'Switch between the first-person FOV view and the GTA-style chase camera in Settings > Display. Movement is camera-relative either way. Shots auto-aim at the nearest thug or cop when Auto-Aim is on.';
      }
      return '<div class="pause-panel"><div class="panel-head"><h3>' + head + '</h3><span>KEYBOARD &amp; TOUCH</span></div>' +
        '<div class="ctl-grid">' + rows + '</div>' +
        '<p class="st-note">' + note + '</p></div>';
    },

    openBrief(m) {
      this.openModal({
        tone: '', badge: 'MISSION · ' + m.tag, badgeTone: 'gold', icon: '★',
        title: m.title, desc: m.desc + ' Contact: ' + m.contact + '.',
        extra: '<span class="chip gold">Reward ' + U.formatPeso(m.reward) + '</span>' +
          (m.time ? '<span class="chip coral">⏱ ' + m.time + 's limit</span>' : '') +
          '<span class="chip teal">' + m.steps.length + ' objective' + (m.steps.length > 1 ? 's' : '') + '</span>',
        primary: 'ACCEPT JOB', secondary: 'NOT NOW',
        onPrimary: () => { this.closeModal(); LG.Missions.cooldown = 0; LG.Missions.accept(this); },
        onSecondary: () => { this.closeModal(); LG.Missions.cooldown = 8; }
      });
    },

    tryMissionStart() {
      if (this.state !== 'playing' || LG.Missions.active || LG.Missions.cooldown > 0) return;
      const m = LG.Missions.current();
      if (!m) return;
      const p = this.player, px = p.car ? p.car.x : p.x, py = p.car ? p.car.y : p.y;
      if (U.dist(px, py, m.start.x, m.start.y) < 68) this.openBrief(m);
    },

    showComplete(m, allDone) {
      this.openModal({
        tone: 'teal', badge: allDone ? 'CAMPAIGN COMPLETE' : 'MISSION COMPLETE', badgeTone: 'teal', icon: '🏆',
        title: m.title + ' — Done!',
        desc: allDone ? 'Every job on the board is finished. The fiesta is safe, the food is hot, and all of Lungsod knows your name. The whole 3D city is yours to roam.'
          : 'Word on the street is you get things done. ' + m.contact + ' slips you the reward and points you to the next job.',
        extra: '<span class="chip teal">+' + U.formatPeso(m.reward) + ' reward</span>' +
          '<span class="chip gold">Cash ' + U.formatPeso(this.cash) + '</span>' +
          (allDone ? '<span class="chip coral">Free roam unlocked</span>' : ''),
        primary: 'KEEP CRUISING', secondary: '',
        onPrimary: () => { this.closeModal(); }
      });
    },

    showFail(reason, m) {
      this.openModal({
        tone: 'coral', badge: 'MISSION FAILED', badgeTone: 'coral', icon: '😵',
        title: m ? m.title : 'Mission Failed', desc: reason,
        extra: '<span class="chip coral">No reward this time</span><span class="chip">Tip: steal a fast ride first</span>',
        primary: 'TRY AGAIN', secondary: 'LATER',
        onPrimary: () => { this.closeModal(); LG.Missions.accept(this); },
        onSecondary: () => { this.closeModal(); LG.Missions.cooldown = 6; }
      });
    },

    // ---- pickups & cash ---------------------------------------------------
    updateCollectibles() {
      for (const c of World.collectibles) {
        if (c.taken) continue;
        const p = this.player;
        const px = p.car ? p.car.x : p.x, py = p.car ? p.car.y : p.y;
        if (U.dist2(px, py, c.x, c.y) > 40 * 40) continue;
        c.taken = true;
        this.addCash(75, 'stash');
        Sound.play('pickup');
        const n = World.collectibles.filter(k => k.taken).length;
        this.toast('Stash found! +' + U.formatPeso(75) + '  (' + n + '/' + World.collectibles.length + ')', 'cash');
        if (n === World.collectibles.length) {
          this.addCash(500, 'explorer');
          this.toast('City Explorer bonus! +' + U.formatPeso(500), 'cash');
        }
        this.save();
      }
    },

    addCash(amount) {
      this.cash = Math.max(0, this.cash + Math.round(amount));
      if (amount > 0) Sound.play('cash');
      this.updateHud();
      this.saveT = Math.min(this.saveT, 1.5);
    },

    toast(msg, type) {
      const box = this.ui.toasts;
      if (!box) return;
      while (box.children.length >= 3) box.removeChild(box.firstChild);
      const el = document.createElement('div');
      el.className = 'toast ' + (type || 'info');
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => { el.classList.add('out'); }, 2300);
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
    },

    // ---- HUD --------------------------------------------------------------
    updateContext() {
      const p = this.player; if (!p) return;
      const ui = this.ui;
      if (p.car) {
        ui.actLabel.textContent = p.car.type === 'plane' ? 'LAND' : p.car.type === 'boat' ? 'DOCK' : 'EXIT';
        ui.btnAct.classList.remove('inactive');
        ui.dashLabel.textContent = 'NITRO';
        ui.btnDash.classList.toggle('inactive', p.car.nitroCd > 0 && p.car.nitroTime <= 0);
      } else {
        const c = this.findRide();
        let label = 'RIDE', clear = false;
        if (c) {
          clear = true;
          if (c.type === 'plane') label = 'FLY';
          else if (c.type === 'boat') label = 'SAIL';
          else if (c.type === 'motorcycle') label = 'RIDE';
          else if (c.kind === 'traffic' || c.kind === 'police') label = 'JACK';
        }
        ui.actLabel.textContent = label;
        ui.btnAct.classList.toggle('inactive', !clear);
        ui.dashLabel.textContent = p.car ? 'NITRO' : 'DASH';
        ui.btnDash.classList.toggle('inactive', p.dashCd > 0 && p.dashTime <= 0);
      }
    },

    fmtSpeed(kmh) {
      const v = this.settings && this.settings.units === 'mph' ? kmh * 0.621371 : kmh;
      return Math.max(0, Math.round(v));
    },

    updateHud() {
      const p = this.player, ui = this.ui; if (!p || !ui.cash) return;
      const s = this.settings || {};
      ui.cash.textContent = U.formatPeso(this.cash);
      const hp = U.clamp(p.hp / p.maxHp, 0, 1);
      ui.hpFill.style.width = (hp * 100).toFixed(1) + '%';
      ui.hpFill.parentNode.classList.toggle('low', hp < 0.3);
      const armor = U.clamp((p.armor || 0) / 100, 0, 1);
      if (ui.armorFill) ui.armorFill.style.width = (armor * 100).toFixed(1) + '%';
      if (ui.hpNum) ui.hpNum.textContent = String(Math.round(p.hp));
      if (ui.armorMeta) ui.armorMeta.textContent = 'ARMOR ' + Math.round(p.armor || 0);
      const c = p.car;
      ui.carRow.classList.toggle('hidden', !c);
      ui.speedo.classList.toggle('hidden', !c);
      if (c) {
        ui.carFill.style.width = (U.clamp(c.hp / c.maxHp, 0, 1) * 100).toFixed(1) + '%';
        const kmh = Math.abs(c.speed) * 0.6;
        if (kmh > (this.topSpeed || 0)) this.topSpeed = kmh;
        ui.speedVal.textContent = this.fmtSpeed(kmh);
        if (ui.carName) ui.carName.textContent = VEHICLE_NAMES[c.type] || 'RIDE';
      }
      if (ui.speedUnit) ui.speedUnit.textContent = s.units === 'mph' ? 'MPH' : 'KM/H';

      // radio chip (car radio only shows while riding)
      if (ui.radioChip) {
        ui.radioChip.classList.toggle('hidden', !c);
        if (c) {
          const st = Sound.currentStation();
          ui.radioFreq.textContent = st.freq + ' FM';
          ui.radioName.textContent = st.name;
          ui.radioChip.classList.toggle('muted', !Sound.musicOn);
        }
      }

      // red edge pulse when hurt or low HP
      const low = hp < 0.3 ? 0.22 + 0.1 * Math.sin(this.time * 6) : 0;
      ui.vignette.style.opacity = U.clamp(this.hurtFlash * 0.85 + low, 0, 0.95).toFixed(2);

      // classic top-left objective text
      const o = LG.Missions.objective(this);
      const total = (LG.Missions.list && LG.Missions.list.length) || 0;
      const danger = !!o.active && (o.tag === 'SHOWDOWN' || o.tag === 'GETAWAY' || (o.tag === 'TIMED' && o.timer > 0 && o.timer < 10.5));
      ui.objTitle.textContent = o.active ? (o.tag + ' · ' + Math.min(o.step, o.steps) + '/' + o.steps)
        : o.done ? 'FREE ROAM' : 'NEXT JOB';
      ui.objText.textContent = o.text;
      ui.objDist.textContent = o.target ? Math.max(0, Math.round(o.dist / 6)) + 'm' : '—';
      ui.objBadge.textContent = o.done ? '★' : o.active ? (o.tag === 'TIMED' ? '⏱' : danger ? '!' : '★') : '★';
      ui.objBadge.classList.toggle('danger', danger);
      ui.objective.classList.toggle('active', !!o.active);
      ui.objective.classList.toggle('danger', danger);
      if (ui.objExtra) ui.objExtra.textContent = o.active
        ? String(o.title || 'MISSION').toUpperCase()
        : o.done ? 'ALL JOBS DONE' : ('JOB ' + Math.min(LG.Missions.index + 1, total) + ' OF ' + total);
      if (o.timer > 0) {
        const sec = Math.ceil(o.timer);
        ui.objTimer.classList.remove('hidden');
        ui.objTimer.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        ui.objTimer.classList.toggle('danger', o.timer < 10.5);
      } else ui.objTimer.classList.add('hidden');

      this.updateMinimap();
    },

    updateMinimap() {
      const p = this.player; if (!p) return;
      if (!this.miniCtx) this.miniCtx = this.ui.minimap.getContext('2d');
      const px = p.car ? p.car.x : p.x, py = p.car ? p.car.y : p.y;
      const mcam = { x: px, y: py, w: this.w * 1.55, h: this.h * 2.1, zoom: 1 };
      const entities = LG.Vehicles.police.slice();
      entities.enemies = LG.Chars.enemies;
      World.drawMinimap(this.miniCtx, 144, mcam, p, entities, LG.Missions.target(this), this.time);
    }
  };

  LG.game = Game;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Game.init());
  else Game.init();
})();
