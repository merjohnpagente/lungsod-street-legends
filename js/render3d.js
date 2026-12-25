/* LUNGSOD — 3D renderer (three.js): low-poly chibi city that syncs with the 2D game logic */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};
  const CFG = LG.CFG, U = LG.U, World = LG.World;

  const Renderer = {
    enabled: false, THREE: null, game: null,
    scene: null, camera: null, renderer: null,
    mats: {}, basics: {}, geos: {},
    v3: null, camPos: null, camLook: null, snapCam: true, camYaw: -Math.PI / 2,
    carMeshes: new Map(), pedMeshes: new Map(), enemyMeshes: new Map(),
    bulletPool: [], particlePool: [], collectibleMeshes: [], marker: null,
    playerMesh: null, clock: 0,
    w: 1, h: 1, dpr: 1,

    // ---- setup -------------------------------------------------------------
    init(canvas, game) {
      const THREE = window.THREE;
      if (!THREE) return false;
      this.THREE = THREE; this.game = game;
      // Phones and embedded WebViews vary a lot: try progressively lighter
      // WebGL settings before giving up on 3D.
      const attempts = [
        { antialias: true, powerPreference: 'high-performance' },
        { antialias: true, powerPreference: 'default' },
        { antialias: false, powerPreference: 'default' },
        { antialias: false, alpha: false, depth: true, stencil: false }
      ];
      let lastErr = null;
      this.renderer = null;
      for (const opt of attempts) {
        try {
          const o = Object.assign({ canvas }, opt);
          this.renderer = new THREE.WebGLRenderer(o);
          if (this.renderer && this.renderer.getContext()) break;
        } catch (e) { lastErr = e; this.renderer = null; }
      }
      if (!this.renderer) {
        console.warn('LUNGSOD: WebGL could not start on this browser.', lastErr || '');
        return false;
      }
      // ---- realistic render pipeline: filmic tone mapping, sRGB output ----
      if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
      if (THREE.sRGBEncoding !== undefined) this.renderer.outputEncoding = THREE.sRGBEncoding;
      if (THREE.ACESFilmicToneMapping !== undefined) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.04;
      }
      let maxAniso = 4;
      try {
        if (this.renderer.capabilities && this.renderer.capabilities.getMaxAnisotropy) {
          maxAniso = this.renderer.capabilities.getMaxAnisotropy();
        }
      } catch (e) {}
      this.maxAniso = Math.max(1, Math.min(8, maxAniso));
      this.renderer.setClearColor(0xcfe4f4, 1);
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#cfe4f4');
      this.scene.fog = new THREE.Fog(0xcfe4f4, 1250, 3300);
      this.camera = new THREE.PerspectiveCamera(56, 1, 2, 5400);
      this.v3 = new THREE.Vector3();
      this.camPos = new THREE.Vector3(1800, 300, 2100);
      this.camLook = new THREE.Vector3(1792, 30, 1792);

      // warm sun + cool sky fill; the sun casts soft shadows that follow the player
      const hemi = new THREE.HemisphereLight(0xd6ecff, 0x8f8672, 0.74);
      this.scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff0d0, 1.42);
      sun.position.set(620, 1030, 360);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -420; sun.shadow.camera.right = 420;
      sun.shadow.camera.top = 420; sun.shadow.camera.bottom = -420;
      sun.shadow.camera.near = 120; sun.shadow.camera.far = 2600;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.7;
      this.scene.add(sun); this.scene.add(sun.target);
      this.sun = sun; this.sunOffset = new THREE.Vector3(620, 1030, 360);
      const fill = new THREE.DirectionalLight(0xa9c8ff, 0.22);
      fill.position.set(-900, 800, -600);
      this.scene.add(fill);
      if (this.renderer.shadowMap) {
        this.renderer.shadowMap.enabled = true;
        if (THREE.PCFSoftShadowMap !== undefined) this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      this.quality = this.quality || 'high';
      this.initAssets();
      this.buildStaticWorld();
      this.buildDynamicAssets();

      this.resize(game.w, game.h, game.dpr);
      this.applyQuality();
      this.enabled = true;
      return true;
    },

    resize(w, h, dpr) {
      this.w = Math.max(1, w); this.h = Math.max(1, h);
      this.rawDpr = dpr || 1;
      this.qualityScale = this.qualityScale || 1;
      this.dpr = Math.max(0.5, Math.min(this.rawDpr, 1.75) * this.qualityScale * (this.autoScale || 1));
      if (!this.renderer) return;
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.setSize(this.w, this.h, false);
      if (this.camera) {
        this.camera.aspect = this.w / this.h;
        this.camera.updateProjectionMatrix();
      }
    },

    setQuality(q) {
      this.quality = q === 'performance' ? 'performance' : q === 'balanced' ? 'balanced' : 'high';
      this.applyQuality();
      if (this.renderer) this.resize(this.w, this.h, this.rawDpr || this.dpr);
    },

    // Resolution scale + shadow map budget per quality level. Shadows are the
    // single biggest realism win, so balanced keeps them at 1024px and only
    // Performance mode turns them off.
    applyQuality() {
      const q = this.quality || 'high';
      this.qualityScale = q === 'performance' ? 0.68 : q === 'balanced' ? 0.85 : 1;
      const r = this.renderer;
      if (!r) return;
      const shadows = q !== 'performance';
      if (r.shadowMap) {
        r.shadowMap.enabled = shadows;
        r.shadowMap.needsUpdate = true;
      }
      if (this.sun && this.sun.shadow) {
        const sh = this.sun.shadow;
        const size = q === 'high' ? 2048 : 1024;
        if (sh.mapSize.x !== size) {
          sh.mapSize.set(size, size);
          if (sh.map) { try { sh.map.dispose(); } catch (e) {} sh.map = null; }
        }
        sh.normalBias = q === 'high' ? 0.7 : 1.1;
        sh.needsUpdate = true;
      }
      // toggling shadow sampling needs the shaders recompiled
      if (this._shadowOn !== undefined && this._shadowOn !== shadows && this.scene) {
        this.scene.traverse(o => {
          const m = o.material;
          if (Array.isArray(m)) m.forEach(x => { if (x) x.needsUpdate = true; });
          else if (m) m.needsUpdate = true;
        });
      }
      this._shadowOn = shadows;
    },

    initAssets() {
      const T = this.THREE, THREE = T;
      this.geos.box = new THREE.BoxGeometry(1, 1, 1);
      this.geos.sphere = new THREE.SphereGeometry(1, 14, 10);
      this.geos.sphereLo = new THREE.SphereGeometry(1, 8, 6);
      this.geos.cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
      this.geos.cylLo = new THREE.CylinderGeometry(1, 1, 1, 7);
      this.geos.cone = new THREE.ConeGeometry(1, 1, 12);
      this.geos.torus = new THREE.TorusGeometry(1, 0.13, 8, 30);
      this.geos.plane = new THREE.PlaneGeometry(1, 1);
      this.geos.planeLeft = new THREE.PlaneGeometry(1, 1);
      this.geos.planeLeft.translate(0.5, 0.5, 0);
      this.geos.ico = new THREE.IcosahedronGeometry(1, 0);
      this.geos.ico1 = new THREE.IcosahedronGeometry(1, 1);
      this.geos.sky = new THREE.SphereGeometry(1, 32, 20);
      this.initTextures();
    },

    // Procedural canvas textures painted once at start-up (no external assets).
    initTextures() {
      this.tex = {};
      const R = () => Math.random();

      // asphalt: slate base, aggregate speckles, tar patches & hairline cracks
      this.tex.asphalt = this.canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#40485b'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 16; i++) {
          const x = R() * w, y = R() * h, r = 10 + R() * 26;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          const lite = R() < 0.5;
          gr.addColorStop(0, lite ? 'rgba(140,152,176,0.10)' : 'rgba(8,12,22,0.16)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        const tones = ['rgba(215,225,240,0.14)', 'rgba(8,10,18,0.28)', 'rgba(120,132,154,0.20)', 'rgba(72,82,102,0.35)'];
        for (let i = 0; i < 3200; i++) {
          g.fillStyle = tones[(R() * tones.length) | 0];
          const s = R() < 0.8 ? 1 : 1.8;
          g.fillRect(R() * w, R() * h, s, s);
        }
        g.strokeStyle = 'rgba(12,16,26,0.35)'; g.lineWidth = 0.8;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          let x = R() * w, y = 0;
          g.moveTo(x, y);
          for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 14; y += h / 6; g.lineTo(x, y); }
          g.stroke();
        }
      });

      // sidewalk / plaza paving: warm stone tiles with bevels and joints
      this.tex.pavement = this.canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#a99f8e'; g.fillRect(0, 0, w, h);
        const n = 4, s = w / n;
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
          const x = c * s + 1.1, y = r * s + 1.1, sz = s - 2.2;
          const v = 226 + ((R() * 14) | 0);
          g.fillStyle = 'rgb(' + (v + 6) + ',' + (v - 6) + ',' + (v - 24) + ')';
          g.fillRect(x, y, sz, sz);
          g.fillStyle = 'rgba(255,252,240,0.35)'; g.fillRect(x, y, sz, 1.1);
          g.fillStyle = 'rgba(90,80,66,0.22)'; g.fillRect(x, y + sz - 1.1, sz, 1.1);
          for (let k = 0; k < 20; k++) {
            g.fillStyle = R() < 0.5 ? 'rgba(90,82,70,0.10)' : 'rgba(255,250,238,0.12)';
            g.fillRect(x + R() * sz, y + R() * sz, 1, 1);
          }
        }
      });

      // park grass: mottled green with tiny blades
      this.tex.grass = this.canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#5ba94d'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 18; i++) {
          const x = R() * w, y = R() * h, r = 12 + R() * 26;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, R() < 0.5 ? 'rgba(140,205,96,0.20)' : 'rgba(34,88,46,0.22)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        for (let i = 0; i < 900; i++) {
          const x = R() * w, y = R() * h;
          g.strokeStyle = R() < 0.5 ? 'rgba(160,220,120,0.5)' : 'rgba(40,100,50,0.45)';
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y - 2 - R() * 3); g.stroke();
        }
      });

      // sea: deep blue with soft wave crests
      this.tex.water = this.canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#1e6fa8'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) {
          const x = R() * w, y = R() * h, r = 16 + R() * 28;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, R() < 0.5 ? 'rgba(120,200,235,0.22)' : 'rgba(10,50,90,0.25)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        for (let i = 0; i < 90; i++) {
          const x = R() * w, y = R() * h, len = 6 + R() * 18;
          g.strokeStyle = 'rgba(200,236,255,' + (0.10 + R() * 0.22).toFixed(3) + ')';
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(x, y);
          g.quadraticCurveTo(x + len * 0.5, y - 2.5, x + len, y);
          g.stroke();
        }
      });

      // sky dome: zenith-to-horizon gradient, low sun glow, soft cumulus
      this.tex.sky = this.canvasTex(1024, 512, (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0.00, '#1c4d94');
        grad.addColorStop(0.28, '#3f84cf');
        grad.addColorStop(0.44, '#93c6ee');
        grad.addColorStop(0.50, '#d9eaf7');
        grad.addColorStop(0.54, '#c4dcec');
        grad.addColorStop(1.00, '#7fa2bd');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        // warm halo where the directional sun sits (matches sunOffset)
        const sx = w * 0.416, sy = h * 0.195;
        let gr = g.createRadialGradient(sx, sy, 0, sx, sy, 250);
        gr.addColorStop(0, 'rgba(255,246,214,0.95)');
        gr.addColorStop(0.06, 'rgba(255,240,200,0.85)');
        gr.addColorStop(0.22, 'rgba(255,226,170,0.28)');
        gr.addColorStop(1, 'rgba(255,226,170,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        // soft horizon haze
        const haze = g.createLinearGradient(0, h * 0.40, 0, h * 0.52);
        haze.addColorStop(0, 'rgba(255,244,224,0)');
        haze.addColorStop(0.75, 'rgba(255,246,232,0.35)');
        haze.addColorStop(1, 'rgba(255,248,238,0)');
        g.fillStyle = haze; g.fillRect(0, h * 0.38, w, h * 0.16);
        // soft cumulus puffs kept away from the u=0/1 seam
        for (let i = 0; i < 24; i++) {
          const cx = w * (0.10 + R() * 0.80);
          const cy = h * (0.14 + R() * 0.26);
          const sc = 0.55 + R() * 0.9;
          const alpha = 0.16 + R() * 0.18;
          for (let k = 0; k < 5; k++) {
            const px = cx + (k - 2) * 26 * sc + (R() - 0.5) * 14;
            const py = cy + (R() - 0.5) * 8 * sc - (k % 2) * 5 * sc;
            const rr = (22 + R() * 16) * sc;
            const cg = g.createRadialGradient(px, py, 0, px, py, rr);
            cg.addColorStop(0, 'rgba(255,255,255,' + alpha.toFixed(3) + ')');
            cg.addColorStop(0.6, 'rgba(244,248,255,' + (alpha * 0.55).toFixed(3) + ')');
            cg.addColorStop(1, 'rgba(244,248,255,0)');
            g.fillStyle = cg; g.fillRect(px - rr, py - rr, rr * 2, rr * 2);
          }
        }
        // sun disc on top
        gr = g.createRadialGradient(sx, sy, 0, sx, sy, 34);
        gr.addColorStop(0, 'rgba(255,255,244,1)');
        gr.addColorStop(0.35, 'rgba(255,250,220,0.95)');
        gr.addColorStop(1, 'rgba(255,244,200,0)');
        g.fillStyle = gr; g.fillRect(sx - 40, sy - 40, 80, 80);
      }, 1, 1, true);
    },

    mat(color, opts) {
      const key = color + '|' + (opts ? JSON.stringify(opts) : '');
      if (!this.mats[key]) {
        const o = { color }; if (opts) Object.assign(o, opts);
        this.mats[key] = new this.THREE.MeshLambertMaterial(o);
      }
      return this.mats[key];
    },

    basic(color, opts) {
      const key = color + '|' + (opts ? JSON.stringify(opts) : '');
      if (!this.basics[key]) {
        const o = { color }; if (opts) Object.assign(o, opts);
        this.basics[key] = new this.THREE.MeshBasicMaterial(o);
      }
      return this.basics[key];
    },

    // glossy paint / metal / glass: Phong gives sun glints on cars & water
    paint(color, opts) {
      const key = 'p|' + color + '|' + (opts ? JSON.stringify(opts) : '');
      if (!this.mats[key]) {
        const o = { color, specular: 0xffffff, shininess: 80 };
        if (opts) Object.assign(o, opts);
        this.mats[key] = new this.THREE.MeshPhongMaterial(o);
      }
      return this.mats[key];
    },

    // lambert material driven by a colour map, cached per texture + options
    mapMat(tex, opts) {
      const o = opts ? Object.assign({}, opts) : {};
      const key = (tex.uuid || '') + '|' + JSON.stringify(o);
      if (!this.texMats) this.texMats = {};
      if (!this.texMats[key]) {
        o.map = tex;
        this.texMats[key] = new this.THREE.MeshLambertMaterial(o);
      }
      return this.texMats[key];
    },

    // canvas -> sRGB texture (repeating by default)
    canvasTex(w, h, paint, rx, ry, clamp) {
      const THREE = this.THREE;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      paint(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
      if (!clamp) {
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      }
      t.repeat.set(rx || 1, ry || 1);
      t.anisotropy = this.maxAniso || 4;
      return t;
    },

    texClone(tex, rx, ry) {
      const t = tex.clone();
      t.needsUpdate = true;
      t.repeat.set(rx || 1, ry || 1);
      return t;
    },

    // shared tiled material: tiledMat('asphalt', 12, 12, '#b9c3d6')
    tiledMat(texName, rx, ry, color) {
      const base = this.tex && this.tex[texName];
      if (!base) return this.mat(color || '#888888');
      const key = texName + '|' + rx + '|' + ry + '|' + (color || '#ffffff');
      if (!this.tileMats) this.tileMats = {};
      if (!this.tileMats[key]) {
        const t = this.texClone(base, rx, ry);
        const o = color && color !== '#ffffff' ? { color } : {};
        this.tileMats[key] = this.mapMat(t, o);
      }
      return this.tileMats[key];
    },

    // lit, non-basic materials receive shadows; opaque ones also cast them
    tagShadow(m) {
      const material = m.material;
      if (!material || material.isMeshBasicMaterial) return m;
      if (Array.isArray(material)) { m.castShadow = true; m.receiveShadow = true; return m; }
      if (material.transparent) { m.receiveShadow = true; return m; }
      m.castShadow = true; m.receiveShadow = true;
      return m;
    },

    // tiny props (fruit, flowers, bulbs) don't need to cast shadow-map shadows
    pruneShadowCasters(root) {
      root.traverse((o) => {
        if (!o.isMesh || !o.castShadow) return;
        const s = o.scale;
        const big = Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z));
        if (big < 8) o.castShadow = false;
      });
    },

    addBox(parent, w, h, d, x, y, z, material, ry) {
      const m = new this.THREE.Mesh(this.geos.box, material);
      m.scale.set(w, h, d); m.position.set(x, y, z);
      if (ry) m.rotation.y = ry;
      this.tagShadow(m);
      parent.add(m); return m;
    },

    addCyl(parent, r, h, x, y, z, material, rotX, rotZ, low) {
      const m = new this.THREE.Mesh(low ? this.geos.cylLo : this.geos.cyl, material);
      m.scale.set(r, h, r); m.position.set(x, y, z);
      if (rotX) m.rotation.x = rotX;
      if (rotZ) m.rotation.z = rotZ;
      this.tagShadow(m);
      parent.add(m); return m;
    },

    addCone(parent, r, h, x, y, z, material, rotZ) {
      const m = new this.THREE.Mesh(this.geos.cone, material);
      m.scale.set(r, h, r); m.position.set(x, y, z);
      if (rotZ) m.rotation.z = rotZ;
      this.tagShadow(m);
      parent.add(m); return m;
    },

    addSphere(parent, rx, ry, rz, x, y, z, material, low) {
      const m = new this.THREE.Mesh(low ? this.geos.sphereLo : this.geos.sphere, material);
      m.scale.set(rx, ry, rz); m.position.set(x, y, z);
      this.tagShadow(m);
      parent.add(m); return m;
    },

    addDisc(parent, r, x, y, z, material) {
      const m = new this.THREE.Mesh(this.geos.plane, material);
      m.rotation.x = -Math.PI / 2; m.scale.set(r * 2, r * 2, 1); m.position.set(x, y, z);
      this.tagShadow(m);
      parent.add(m); return m;
    },

    // Detailed curtain-wall texture: framed sky-reflecting glass, mullions,
    // sills, floor slab lines, blinds, the odd warm lit window and wall grain.
    facadeTex(wall, glass, accent, h) {
      const THREE = this.THREE;
      let seed = Math.round(h * 13) + wall.length * 71 + glass.length * 17;
      for (let i = 0; i < wall.length; i++) seed = (seed * 33 + wall.charCodeAt(i)) | 0;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536; };
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
      const wg = g.createLinearGradient(0, 0, 128, 0);
      wg.addColorStop(0, 'rgba(255,255,255,0.10)');
      wg.addColorStop(0.5, 'rgba(255,255,255,0)');
      wg.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = wg; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 420; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        g.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5);
      }
      const cols = 4, rows = 5, cw = 128 / cols, ch = 128 / rows;
      for (let r = 0; r < rows; r++) {
        g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, r * ch + ch - 2, 128, 2);
        g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, r * ch + ch - 4, 128, 1.4);
        for (let col = 0; col < cols; col++) {
          const wx = col * cw + 5, wy = r * ch + 4, ww = cw - 10, wh = ch - 9;
          g.fillStyle = 'rgba(16,22,36,0.42)'; g.fillRect(wx - 1.5, wy - 1.5, ww + 3, wh + 3.4);
          g.fillStyle = '#f4efe2'; g.fillRect(wx - 0.6, wy - 0.6, ww + 1.2, 1.4);
          g.fillStyle = '#b9b2a2'; g.fillRect(wx - 1.8, wy + wh, ww + 3.6, 2.2);
          const gg = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
          const tone = rnd();
          gg.addColorStop(0, glass);
          gg.addColorStop(0.45, tone < 0.5 ? '#c9ecfa' : '#9bd3f0');
          gg.addColorStop(1, tone > 0.75 ? '#2c5c86' : '#3a76a6');
          g.fillStyle = gg; g.fillRect(wx, wy, ww, wh);
          // diagonal sky reflection streak
          g.fillStyle = 'rgba(255,255,255,' + (0.14 + rnd() * 0.22).toFixed(3) + ')';
          g.beginPath();
          g.moveTo(wx + 2, wy + wh * (0.2 + rnd() * 0.3));
          g.lineTo(wx + ww * 0.7, wy);
          g.lineTo(wx + ww, wy);
          g.lineTo(wx + 2, wy + wh * 0.8);
          g.closePath(); g.fill();
          const br = rnd();
          if (br < 0.14) { g.fillStyle = 'rgba(255,236,178,0.55)'; g.fillRect(wx, wy, ww, wh); }
          else if (br < 0.31) { g.fillStyle = 'rgba(245,240,224,0.55)'; g.fillRect(wx, wy, ww, wh * (0.25 + rnd() * 0.35)); }
          g.fillStyle = 'rgba(236,232,222,0.85)';
          g.fillRect(wx + ww / 2 - 0.8, wy, 1.6, wh);
          g.fillRect(wx, wy + wh * 0.48, ww, 1.2);
          if (r === 1 && col % 2 === 0) { g.fillStyle = accent; g.fillRect(wx - 1, wy + wh + 2.6, ww + 2, 2.4); }
        }
      }
      const t = new THREE.CanvasTexture(c);
      if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, Math.max(1, Math.round(h / 70)));
      t.anisotropy = this.maxAniso || 4;
      return t;
    },

    // ---- static city -------------------------------------------------------
    buildStaticWorld() {
      const THREE = this.THREE, scene = this.scene, C = CFG.CITY, W = CFG.WORLD;
      const S = CFG.SPACING, B = CFG.BLOCKS;
      const shadow = this.basic('#0a1020', { transparent: true, opacity: 0.2, depthWrite: false });

      // gradient sky dome that travels with the camera (painted clouds + sun halo)
      const skyMat = new THREE.MeshBasicMaterial({ map: this.tex.sky, side: THREE.BackSide, fog: false, depthWrite: false });
      const sky = new THREE.Mesh(this.geos.sky, skyMat);
      sky.scale.set(4800, 4800, 4800);
      sky.renderOrder = -10;
      sky.frustumCulled = false;
      scene.add(sky);
      this.sky = sky;

      // open sea (rippled water with sun glints) + asphalt city slab
      const seaTex = this.texClone(this.tex.water, 78, 78);
      this.seaMat = new THREE.MeshPhongMaterial({
        map: seaTex, color: 0xffffff, specular: 0xbfe9ff, shininess: 90
      });
      const sea = this.addDisc(scene, W * 0.72, W / 2, -5, W / 2, this.seaMat);
      sea.renderOrder = -5; sea.castShadow = false;
      const ground = this.addDisc(scene, C * 0.72, C / 2, 0, C / 2, this.tiledMat('asphalt', 60, 60));
      ground.renderOrder = -4;
      ground.receiveShadow = true; ground.castShadow = false;
      // foam line along the city wharf edge
      this.addBox(scene, C, 1.2, 5, C / 2, 0.8, C + 2, this.basic('#e8f7ff', { transparent: true, opacity: 0.6 }));
      this.addBox(scene, 5, 1.2, C, C + 2, 0.8, C / 2, this.basic('#e8f7ff', { transparent: true, opacity: 0.6 }));

      // lane dashes via instancing
      const dummy = new THREE.Object3D();
      const makeInst = (geo, material, list) => {
        const inst = new THREE.InstancedMesh(geo, material, list.length);
        for (let i = 0; i < list.length; i++) {
          const q = list[i];
          dummy.position.set(q.x, q.y, q.z);
          dummy.rotation.set(q.rx || 0, q.ry || 0, q.rz || 0);
          dummy.scale.set(q.sx || 1, q.sy || 1, q.sz || 1);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.frustumCulled = false;
        scene.add(inst);
        return inst;
      };
      const dashes = [];
      for (let ix = 0; ix <= B; ix++) {
        const cx = ix * S + 64;
        for (let iy = 0; iy < B; iy++) {
          for (let y = iy * S + 64 + 108; y < (iy + 1) * S + 64 - 86; y += 38) {
            dashes.push({ x: cx, y: 0.45, z: y, sx: 3.6, sy: 0.5, sz: 17 });
          }
        }
      }
      for (let iy = 0; iy <= B; iy++) {
        const cz = iy * S + 64;
        for (let ix = 0; ix < B; ix++) {
          for (let x = ix * S + 64 + 108; x < (ix + 1) * S + 64 - 86; x += 38) {
            dashes.push({ x: x, y: 0.45, z: cz, sx: 17, sy: 0.5, sz: 3.6 });
          }
        }
      }
      makeInst(this.geos.box, this.basic('#ffd86b', { transparent: true, opacity: 0.82 }), dashes);

      // crosswalks
      const bars = [];
      for (let ix = 0; ix <= B; ix++) {
        for (let iy = 0; iy <= B; iy++) {
          const cx = ix * S + 64, cz = iy * S + 64;
          for (let i = 0; i < 4; i++) {
            const off = -33 + i * 22;
            bars.push({ x: cx + off, y: 0.4, z: cz - 88, sx: 10, sy: 0.4, sz: 23 });
            bars.push({ x: cx + off, y: 0.4, z: cz + 88, sx: 10, sy: 0.4, sz: 23 });
            bars.push({ x: cx - 88, y: 0.4, z: cz + off, sx: 23, sy: 0.4, sz: 10 });
            bars.push({ x: cx + 88, y: 0.4, z: cz + off, sx: 23, sy: 0.4, sz: 10 });
          }
        }
      }
      makeInst(this.geos.box, this.basic('#f4f8ff', { transparent: true, opacity: 0.6 }), bars);

      // 9 x 9 blocks
      const ROOF_GLOW = 0.16;
      const sidewalkMat = this.tiledMat('pavement', 5, 5);
      for (const b of World.blocks) {
        const cx = b.x0 + 128, cz = b.y0 + 128;
        // raised sidewalk slab (tiled concrete pavers, dark curb skirt)
        this.addBox(scene, 256, 6, 256, cx, 3, cz, sidewalkMat);
        this.addBox(scene, 248, 0.5, 248, cx, 6.15, cz, sidewalkMat);
        // inner lot surface
        if (b.type === 'park') {
          this.buildPark(b, cx, cz);
        } else if (b.type === 'parking') {
          this.buildParking(b, cx, cz);
        } else if (b.type === 'market') {
          this.buildMarket(b, cx, cz);
        } else if (b.type === 'airport') {
          this.buildAirport(b, cx, cz);
        } else {
          this.buildBuilding(b, cx, cz, shadow);
        }
      }

      // sidewalk trees for blocks that have them
      for (const b of World.blocks) {
        if (b.type === 'park') continue;
        if (b.trees && b.trees.length) {
          for (const t of b.trees) this.buildTree(t.x, t.y, 6, Math.max(13, t.r * 0.8));
        }
      }

      // street lamps along every road (instanced: 3 draw calls for the whole city)
      this.buildStreetLamps();

      // wooden pier at the harbor (east road, main dock)
      const dy = 4 * S + 64;
      const wood = this.mapMat(this.texClone(this.tex.pavement, 4, 2), { color: '#b98652' });
      const woodDark = this.mat('#8e6238');
      this.addBox(scene, 104, 5, 30, C + 46, 0.5, dy - 42, wood);
      this.addBox(scene, 6, 5, 60, C - 1, 0.5, dy - 42, woodDark);
      for (let i = 0; i < 5; i++) {
        this.addCyl(scene, 2.6, 18, C + 6 + i * 22, -4, dy - 30, woodDark, 0, 0, true);
        this.addCyl(scene, 2.6, 18, C + 6 + i * 22, -4, dy - 54, woodDark, 0, 0, true);
      }
      // a little harbor sign
      this.addBox(scene, 4, 34, 4, C + 92, 12, dy - 64, woodDark);
      this.addBox(scene, 42, 15, 3, C + 92, 31, dy - 64, this.mat('#ffd23f'));

      // drop shadow casters on tiny decorative bits (flowers, bulbs, fruit)
      this.pruneShadowCasters(scene);
    },

    // Warm street lamps on both sidewalks at every block front, instanced so
    // the whole city costs three draw calls.
    buildStreetLamps() {
      const THREE = this.THREE, scene = this.scene, S = CFG.SPACING, B = CFG.BLOCKS, C = CFG.CITY;
      const poles = [], arms = [], heads = [];
      const addLamp = (x, z, armDX, armDZ) => {
        poles.push({ x, y: 6 + 21, z, sx: 1.15, sy: 42, sz: 1.15 });
        arms.push({ x: x + armDX * 11, y: 48, z: z + armDZ * 11, sx: armDX ? 22 : 1.7, sy: 1.5, sz: armDZ ? 22 : 1.7 });
        heads.push({ x: x + armDX * 21, y: 46.6, z: z + armDZ * 21, sx: 4.4, sy: 1.9, sz: 4.4 });
      };
      for (let ix = 0; ix <= B; ix++) {
        const rx = ix * S + 64;
        for (let by = 0; by < B; by++) {
          const z = by * S + 64 + 192;
          // left / right sides of the road; arm points over the asphalt
          for (const side of [-1, 1]) {
            const x = rx + side * 72;
            if (x < 10 || x > C - 10) continue;
            addLamp(x, z, -side, 0);
          }
        }
      }
      for (let iy = 0; iy <= B; iy++) {
        const rz = iy * S + 64;
        for (let bx = 0; bx < B; bx++) {
          const x = bx * S + 64 + 192;
          for (const side of [-1, 1]) {
            const z = rz + side * 72;
            if (z < 10 || z > C - 10) continue;
            addLamp(x, z, 0, -side);
          }
        }
      }
      const dummy = new THREE.Object3D();
      const build = (geo, material, list) => {
        const inst = new THREE.InstancedMesh(geo, material, list.length);
        for (let i = 0; i < list.length; i++) {
          const q = list[i];
          dummy.position.set(q.x, q.y, q.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(q.sx, q.sy, q.sz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.frustumCulled = false;
        inst.castShadow = false; inst.receiveShadow = false;
        scene.add(inst);
        return inst;
      };
      build(this.geos.cylLo, this.mat('#2c3340'), poles);
      build(this.geos.box, this.mat('#2c3340'), arms);
      build(this.geos.sphereLo, this.basic('#fff1c2'), heads);
    },

    buildTree(x, z, baseY, r) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      g.position.set(x, baseY, z);
      const trunkMat = this.mat('#5c4128');
      const trunkH = r * 1.15;
      this.addCyl(g, r * 0.12, trunkH, 0, trunkH / 2, 0, trunkMat, 0, 0, true);
      // two stubby branches for a less lollipop silhouette
      this.addCyl(g, r * 0.05, r * 0.55, r * 0.15, trunkH * 0.88, r * 0.1, trunkMat, 0, 0.55, true);
      this.addCyl(g, r * 0.05, r * 0.5, -r * 0.14, trunkH * 0.9, -r * 0.1, trunkMat, 0.45, -0.4, true);
      // faceted, overlapping leaf clusters in several greens
      const leafA = this.mat('#2f8a4c', { flatShading: true });
      const leafB = this.mat('#3fa65c', { flatShading: true });
      const leafC = this.mat('#57bd6f', { flatShading: true });
      const leafD = this.mat('#246e3f', { flatShading: true });
      const cy = trunkH + r * 0.25;
      const blobs = [
        [0, 0.25, 0, 0.82, 0.68, 0.82, leafA],
        [-0.45, 0.42, 0.20, 0.58, 0.50, 0.56, leafB],
        [0.46, 0.38, -0.18, 0.55, 0.48, 0.54, leafD],
        [0.08, 0.78, 0.25, 0.50, 0.42, 0.48, leafB],
        [-0.12, 0.62, -0.40, 0.48, 0.42, 0.46, leafC],
        [0.30, 0.98, 0.05, 0.36, 0.30, 0.34, leafC]
      ];
      for (const bl of blobs) {
        const m = new THREE.Mesh(this.geos.ico1, bl[6]);
        m.position.set(bl[0] * r, cy + bl[1] * r, bl[2] * r);
        m.scale.set(bl[3] * r, bl[4] * r, bl[5] * r);
        m.rotation.set(bl[0] * 2.4 + 0.3, bl[1] * 3.1, bl[2] * 2.7 + 0.5);
        this.tagShadow(m);
        g.add(m);
      }
      this.scene.add(g);
      return g;
    },

    buildBuilding(b, cx, cz, shadowMat) {
      const THREE = this.THREE, scene = this.scene;
      const rng = b.seed;
      // most blocks are mid-rise, but every so often a real skyscraper
      // pokes above the skyline so the city reads as a city.
      const h = rng() < 0.16 ? 250 + Math.floor(rng() * 130) : 96 + Math.floor(rng() * 130);
      const wall = b.wall, roof = b.color, accent = b.accent;
      const glass = ['#7ec8e8', '#8fd4f2', '#6cb6df', '#a6e0f4'][b.variant % 4];
      // textured paved courtyard inside the sidewalk ring
      this.addBox(scene, 244, 0.5, 244, cx, 6.2, cz, this.tiledMat('pavement', 5, 5, '#f7ead2'));

      const facade = this.facadeTex(wall, glass, accent, h);
      const sideMat = new THREE.MeshLambertMaterial({ map: facade });
      const roofMat = this.mat(roof);
      const plainWall = this.mat(wall);
      const mats = [sideMat, sideMat, roofMat, plainWall, sideMat, sideMat];
      const body = new THREE.Mesh(this.geos.box, mats);
      body.scale.set(192, h, 192); body.position.set(cx, 6 + h / 2, cz);
      body.castShadow = true; body.receiveShadow = true;
      scene.add(body);
      // stone plinth around the base + corner piers for architectural depth
      this.addBox(scene, 196, 10, 196, cx, 11, cz, this.mat('#5a5f6e'));
      const pierMat = this.mat('#f0e8d7');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        this.addBox(scene, 9, h, 9, cx + sx * 94.5, 6 + h / 2, cz + sz * 94.5, pierMat);
      }
      // horizontal string courses every third of the tower height
      const bandMat = this.mat('#e9dfcc');
      for (let bi = 1; bi <= 2; bi++) {
        this.addBox(scene, 198, 4, 198, cx, 6 + h * (bi / 3), cz, bandMat);
      }
      // soft contact shade to imply depth
      const sh = this.addDisc(scene, 146, cx + 10, 6.4, cz + 12, shadowMat);
      sh.renderOrder = 1;

      // roof slab + inset
      this.addBox(scene, 198, 10, 198, cx, 6 + h + 5, cz, this.mat(roof));
      this.addBox(scene, 172, 5, 172, cx, 6 + h + 12, cz, this.mat('#fff6e5', { transparent: true, opacity: 0.28 }));
      this.addBox(scene, 168, 3, 168, cx, 6 + h + 12.5, cz, this.mat(roof));

      // rooftop details
      const top = 6 + h + 14;
      if (b.variant === 0) {
        for (let i = 0; i < 3; i++) {
          const sx = cx - 56 + i * 52;
          this.addBox(scene, 34, 6, 22, sx, top + 2, cz - 44, this.basic('#9fdcf4'));
          this.addBox(scene, 34, 2, 22, sx, top + 5.4, cz - 44, this.mat('#1b2a40'));
        }
        this.addBox(scene, 26, 15, 24, cx + 52, top + 7, cz + 46, this.mat('#aab7c8'));
      } else if (b.variant === 1) {
        for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
          const sx = cx - 52 + c * 46, sz = cz - 44 + r * 44;
          const p = this.addBox(scene, 36, 3, 32, sx, top + 2, sz, this.mat('#274d86'));
          p.rotation.x = -0.18;
        }
      } else if (b.variant === 2) {
        this.addBox(scene, 104, 5, 78, cx - 22, top + 2, cz - 22, this.mat('#66b95d'));
        this.addBox(scene, 108, 3, 82, cx - 22, top, cz - 22, this.mat('#e8dcc4'));
        this.buildTree(cx - 44, cz - 30, top + 4, 13);
        this.buildTree(cx - 2, cz - 14, top + 4, 11);
        this.addBox(scene, 30, 5, 22, cx + 38, top + 3, cz + 38, this.basic('#65c4ea'));
        this.addBox(scene, 26, 14, 24, cx + 54, top + 7, cz - 48, this.mat('#aab7c8'));
      } else {
        for (let i = 0; i < 4; i++) {
          this.addBox(scene, 108, 3, 6, cx + 8, top + 5, cz - 50 + i * 28, this.mat(roof === '#d8d4cb' ? '#b9b4a8' : '#f6e8c8', { transparent: true, opacity: 0.5 }));
        }
        this.addCyl(scene, 16, 26, cx - 54, top + 13, cz + 44, this.mat('#cfd9e6'));
        this.addCyl(scene, 17, 3, cx - 54, top + 27, cz + 44, this.mat('#8b99ab'));
        this.addBox(scene, 26, 15, 24, cx + 52, top + 7, cz - 42, this.mat('#aab7c8'));
      }

      // skyline landmark: spire + beacon on the tallest towers
      if (h > 240) {
        this.addBox(scene, 34, 5, 34, cx, top + 2, cz, this.mat(accent));
        this.addCyl(scene, 2.4, 44, cx, top + 24, cz - 30, this.mat('#cfd9e6'));
        this.addSphere(scene, 3.4, 3.4, 3.4, cx, top + 46, cz - 30, this.basic('#ff5a5f'), true);
        this.addBox(scene, 2, 18, 2, cx + 16, top + 11, cz + 30, this.mat('#8b99ab'));
      }

      // storefront awnings on the camera-facing sides
      const awW = 146, awY = 42;
      this.addBox(scene, awW, 4, 16, cx, awY, cz + 96 + 7, this.mat(accent));
      this.addBox(scene, awW, 3.2, 4, cx, awY - 7, cz + 96 + 14, this.mat('#fff4dc'));
      this.addBox(scene, 16, 4, awW, cx + 96 + 7, awY, cz, this.mat(accent));
      this.addBox(scene, 4, 3.2, awW, cx + 96 + 14, awY - 7, cz, this.mat('#fff4dc'));
      // shop windows
      const shopGlass = this.basic('#d8f2ff', { transparent: true, opacity: 0.72 });
      for (let i = -1; i <= 1; i++) {
        this.addBox(scene, 34, 20, 2, cx + i * 52, 24, cz + 96.6, shopGlass);
        this.addBox(scene, 2, 20, 34, cx + 96.6, 24, cz + i * 52, shopGlass);
      }
      // sidewalk trees are placed once for every block by buildStaticWorld()
    },

    buildPark(b, cx, cz) {
      const THREE = this.THREE, scene = this.scene;
      this.addBox(scene, 240, 0.6, 240, cx, 6.3, cz, this.tiledMat('grass', 11, 11));
      const rng = b.seed;
      // lighter grass blobs
      for (let i = 0; i < 4; i++) {
        const m = this.mat('#8fd473', { transparent: true, opacity: 0.35 });
        const d = this.addDisc(scene, 34 + rng() * 22, cx - 84 + rng() * 168, 6.65, cz - 84 + rng() * 168, m);
        d.renderOrder = 1;
      }
      // paved paths
      this.addBox(scene, 42, 0.5, 232, cx, 6.7, cz, this.tiledMat('pavement', 2, 10, '#f3e1bd'));
      this.addBox(scene, 232, 0.5, 42, cx, 6.72, cz, this.tiledMat('pavement', 10, 2, '#f3e1bd'));
      // fountain
      this.addCyl(scene, 30, 9, cx, 11, cz, this.mat('#c9b98f'));
      this.addCyl(scene, 23, 2.5, cx, 15.6, cz, this.basic('#5cc0ee'));
      this.addCyl(scene, 5, 18, cx, 24, cz, this.mat('#d8c9aa'));
      this.addSphere(scene, 10, 4, 10, cx, 34, cz, this.basic('#bdeeff', { transparent: true, opacity: 0.8 }));
      this.addCone(scene, 6, 12, cx, 22, cz, this.basic('#8fdcff', { transparent: true, opacity: 0.7 }));
      // trees & flowers
      for (const t of b.trees) this.buildTree(t.x, t.y, 6, Math.max(15, t.r * 0.86));
      for (let i = 0; i < 22; i++) {
        const fx = cx - 112 + Math.floor(rng() * 9) * 28, fz = cz - 112 + Math.floor(rng() * 9) * 28;
        if (Math.abs(fx - cx) < 28 || Math.abs(fz - cz) < 28) continue;
        const col = i % 3 === 0 ? '#ffe066' : i % 3 === 1 ? '#ff8fb2' : '#fff6e5';
        this.addSphere(scene, 3.4, 3.4, 3.4, fx, 10, fz, this.mat(col), true);
      }
    },

    buildParking(b, cx, cz) {
      const scene = this.scene;
      this.addBox(scene, 236, 0.5, 236, cx, 6.25, cz, this.tiledMat('pavement', 9, 9, '#9aa5b9'));
      const line = this.basic('#fff8e8', { transparent: true, opacity: 0.78 });
      // stall lines
      for (let i = 0; i < 3; i++) {
        const lx = cx - 76 + i * 54;
        this.addBox(scene, 3, 0.4, 70, lx, 6.6, cz - 76, line);
        this.addBox(scene, 3, 0.4, 70, lx, 6.6, cz + 38, line);
      }
      for (let i = 0; i < 2; i++) {
        this.addBox(scene, 112, 0.4, 3, cx - 22, 6.6, cz - 110 + i * 70, line);
        this.addBox(scene, 112, 0.4, 3, cx - 22, 6.6, cz + 38 + i * 70, line);
      }
      // booth
      this.addBox(scene, 44, 42, 42, cx + 74, 27, cz - 78, this.mat('#f2c14e'));
      this.addBox(scene, 48, 5, 46, cx + 74, 50, cz - 78, this.mat('#ff5a5f'));
      this.addBox(scene, 30, 5, 2, cx + 74, 39, cz - 56.5, this.basic('#2e9bd6'));
      this.addBox(scene, 30, 14, 2, cx + 74, 25, cz - 56.5, this.mat('#2b3c55'));
    },

    buildMarket(b, cx, cz) {
      const THREE = this.THREE, scene = this.scene;
      this.addBox(scene, 240, 0.6, 240, cx, 6.3, cz, this.tiledMat('pavement', 9, 9, '#f3d59e'));
      // plaza tiles
      this.addBox(scene, 86, 0.5, 86, cx, 6.65, cz, this.tiledMat('pavement', 3, 3, '#d9b176'));
      for (let i = -1; i <= 1; i++) {
        this.addBox(scene, 232, 0.35, 2.5, cx, 6.66, cz + i * 58, this.basic('#c79b5f', { transparent: true, opacity: 0.55 }));
        this.addBox(scene, 2.5, 0.35, 232, cx + i * 58, 6.66, cz, this.basic('#c79b5f', { transparent: true, opacity: 0.55 }));
      }
      const stalls = [
        [-64, -64, '#ff5a5f'], [64, -64, '#18b6a4'],
        [-64, 64, '#6c5ce7'], [64, 64, '#f3a52f']
      ];
      for (let si = 0; si < stalls.length; si++) {
        const st = stalls[si];
        const sx = cx + st[0], sz = cz + st[1], col = st[2];
        this.addBox(scene, 62, 28, 54, sx, 20, sz, this.mat('#fff4dc'));
        this.addBox(scene, 66, 6, 58, sx, 37, sz, this.mat(col));
        this.addBox(scene, 68, 2.5, 60, sx, 40.5, sz, this.mat('#fff4dc'));
        for (let i = 0; i < 4; i++) {
          this.addBox(scene, 8, 1.2, 20, sx - 24 + i * 16, 42, sz + 20, this.mat(i % 2 ? col : '#fff4dc'));
        }
        // crates & fruit bowls
        this.addBox(scene, 18, 12, 16, sx - 16, 40, sz + 12, this.mat('#c98a4c'));
        this.addBox(scene, 18, 12, 16, sx + 8, 40, sz + 12, this.mat('#a8713a'));
        this.addSphere(scene, 5.5, 4.5, 5.5, sx - 16, 47.5, sz + 12, this.mat(si % 2 ? '#ffcc33' : '#ff7a59'), true);
        this.addSphere(scene, 5.5, 4.5, 5.5, sx + 8, 47.5, sz + 12, this.mat('#7ad66f'), true);
      }
      // lantern string across the plaza
      this.addCyl(scene, 1.4, 104, cx - 90, 52, cz, this.mat('#6b4a2f'), 0, Math.PI / 2, true);
      this.addCyl(scene, 1.4, 104, cx + 90, 52, cz, this.mat('#6b4a2f'), 0, Math.PI / 2, true);
      for (let i = -2; i <= 2; i++) {
        this.addSphere(scene, 4.2, 5.2, 4.2, cx + i * 34, 55, cz, this.basic(i % 2 ? '#ffd23f' : '#ff7a6b'), true);
      }
    },

    buildAirport(b, cx, cz) {
      const scene = this.scene;
      this.addBox(scene, 240, 0.6, 240, cx, 6.3, cz, this.tiledMat('asphalt', 10, 10, '#c7cfdd'));
      // runway
      this.addBox(scene, 206, 0.5, 110, cx, 6.7, cz, this.tiledMat('asphalt', 9, 5, '#929cb2'));
      const paint = this.basic('#fff2c8');
      for (let i = -3; i <= 3; i++) this.addBox(scene, 18, 0.5, 4, cx + i * 28, 7.02, cz, paint);
      for (let i = 0; i < 5; i++) {
        this.addBox(scene, 18, 0.5, 4, cx - 88 + i * 44, 7.02, cz - 46, this.basic('#f4f8ff', { transparent: true, opacity: 0.6 }));
        this.addBox(scene, 18, 0.5, 4, cx - 88 + i * 44, 7.02, cz + 46, this.basic('#f4f8ff', { transparent: true, opacity: 0.6 }));
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        this.addSphere(scene, 3, 3, 3, cx + sx * 98, 9, cz + sz * 51, this.basic('#7dffb0'), true);
      }
      // hangar
      const hx = cx - 50, hz = cz - 88;
      this.addBox(scene, 88, 46, 42, hx, 29, hz, this.mat('#f2c14e'));
      this.addBox(scene, 94, 6, 48, hx, 54, hz, this.mat('#ff5a5f'));
      this.addBox(scene, 54, 30, 2.5, hx, 27, hz + 21.5, this.mat('#2b3c55'));
      this.addBox(scene, 24, 22, 2.5, hx - 24, 27, hz + 21.8, this.basic('#8fd8f5', { transparent: true, opacity: 0.8 }));
      this.addBox(scene, 24, 22, 2.5, hx + 24, 27, hz + 21.8, this.basic('#8fd8f5', { transparent: true, opacity: 0.8 }));
      // windsock
      this.addCyl(scene, 2, 66, cx + 72, 39, cz + 80, this.mat('#d8d4cb'), 0, 0, true);
      this.addCone(scene, 7, 24, cx + 88, 68, cz + 80, this.mat('#ff5a3c'), Math.PI / 2);
      // runway sign
      this.addBox(scene, 3, 22, 3, cx + 92, 17, cz - 84, this.mat('#6b4a2f'));
      this.addBox(scene, 54, 16, 3, cx + 92, 32, cz - 84, this.mat('#ffd23f'));
      this.addBox(scene, 38, 4, 3.4, cx + 92, 32, cz - 84, this.mat('#1b2434'));
    },

    // ---- dynamic meshes & pools -------------------------------------------
    buildDynamicAssets() {
      const THREE = this.THREE, scene = this.scene;
      this.geos.octa = new THREE.OctahedronGeometry(1, 0);
      this.playerMesh = this.makePersonMesh({ skin: '#f2b98b', shirt: '#ffd23f', hair: '#2b2320', pants: '#31415f', cap: '#ff5a5f' }, 'player');
      this.scene.add(this.playerMesh);

      // mission marker
      const g = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
      const beamMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
      const badgeMat = new THREE.MeshBasicMaterial({ color: '#ffd23f' });
      const makeRing = (scale, y) => {
        const m = new THREE.Mesh(this.geos.torus, ringMat);
        m.rotation.x = -Math.PI / 2; m.scale.set(scale, scale, scale); m.position.y = y;
        g.add(m); return m;
      };
      const ring = makeRing(30, 0.8);
      const ring2 = makeRing(44, 0.7);
      const beam = new THREE.Mesh(this.geos.cyl, beamMat);
      beam.scale.set(8, 150, 8); beam.position.y = 76; g.add(beam);
      const badge = new THREE.Mesh(this.geos.octa, badgeMat);
      badge.scale.set(13, 17, 13); badge.position.y = 118; g.add(badge);
      g.visible = false; scene.add(g);
      this.marker = { group: g, ring, ring2, beam, badge, ringMat, beamMat, badgeMat };

      // collectible coin stashes
      const goldMat = this.mat('#ffd23f', { emissive: '#7a5200' });
      const rimMat = this.mat('#ffb02e', { emissive: '#6b3c00' });
      const glowMat = this.basic('#ffe27a', { transparent: true, opacity: 0.22, depthWrite: false });
      World.collectibles.forEach((c, i) => {
        const cg = new THREE.Group();
        const gy = this.groundAt(c.x, c.y);
        cg.position.set(c.x, gy, c.y);
        const spin = new THREE.Group();
        spin.position.y = 24;
        const coin = new THREE.Mesh(this.geos.cyl, goldMat);
        coin.scale.set(7, 1.8, 7); coin.rotation.x = Math.PI / 2; spin.add(coin);
        const rim = new THREE.Mesh(this.geos.torus, rimMat);
        rim.scale.set(6.4, 6.4, 6.4); spin.add(rim);
        const inner = new THREE.Mesh(this.geos.box, this.basic('#fff2a8'));
        inner.scale.set(4.5, 4.5, 2.6); inner.rotation.z = Math.PI / 4; spin.add(inner);
        cg.add(spin);
        this.addDisc(cg, 18, 0, 0.4, 0, glowMat);
        scene.add(cg);
        this.collectibleMeshes.push({ group: cg, spin });
      });

      // pooled tracers & particles
      for (let i = 0; i < 36; i++) {
        const m = new THREE.Mesh(this.geos.box, new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.95 }));
        m.visible = false; scene.add(m); this.bulletPool.push(m);
      }
      for (let i = 0; i < 84; i++) {
        const m = new THREE.Mesh(this.geos.sphereLo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
        m.visible = false; scene.add(m); this.particlePool.push(m);
      }
      this.enemyBars = new Map();
    },

    groundAt(x, y) {
      return World.isRoad(x, y) ? 0 : 6.4;
    },

    makePersonMesh(o, kind) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const shadow = this.basic('#0a1020', { transparent: true, opacity: 0.32, depthWrite: false });
      this.addDisc(g, 8.5, 0, 0.35, 1.2, shadow);
      const pants = this.mat(o.pants || '#2f3a4e');
      const shirt = this.mat(o.shirt || '#ff8a5c');
      const skin = this.mat(o.skin || '#f4c7a1');
      const eye = this.mat('#141a26');
      const shoe = this.mat('#14171d');

      // ---- articulated legs: hip pivot -> thigh -> knee pivot -> shin + shoe
      const legL = new THREE.Group(); legL.position.set(0, 19, -2.7); g.add(legL);
      this.addBox(legL, 5.0, 9.4, 4.8, 0, -4.7, 0, pants);
      const kneeL = new THREE.Group(); kneeL.position.set(0, -9.4, 0); legL.add(kneeL);
      this.addBox(kneeL, 4.2, 7.8, 4.2, 0, -3.9, 0, pants);
      this.addBox(kneeL, 7.4, 2.4, 4.8, 1.3, -8.5, 0, shoe);
      const legR = new THREE.Group(); legR.position.set(0, 19, 2.7); g.add(legR);
      this.addBox(legR, 5.0, 9.4, 4.8, 0, -4.7, 0, pants);
      const kneeR = new THREE.Group(); kneeR.position.set(0, -9.4, 0); legR.add(kneeR);
      this.addBox(kneeR, 4.2, 7.8, 4.2, 0, -3.9, 0, pants);
      this.addBox(kneeR, 7.4, 2.4, 4.8, 1.3, -8.5, 0, shoe);

      // ---- upper body on its own pivot at the hips (lean, twist, recoil)
      const torso = new THREE.Group(); torso.position.set(0, 19, 0); g.add(torso);
      this.addBox(torso, 9.4, 3.8, 10.2, 0, 1.3, 0, pants);               // hips
      this.addBox(torso, 9.9, 1.6, 10.6, 0, 3.4, 0, this.mat('#22262e')); // belt
      this.addBox(torso, 9.6, 10.2, 10.6, 0, 8.9, 0, shirt);              // chest
      this.addBox(torso, 3.6, 2.6, 3.6, 0, 14.6, 0, skin);                // neck
      if (kind === 'player') {
        // red pack + yellow roll so the player reads clearly from behind
        this.addBox(torso, 3.6, 9.4, 7.0, -5.5, 7.4, 0, this.mat('#c8372f'));
        this.addBox(torso, 3.9, 2.2, 7.3, -5.6, 10.0, 0, this.mat('#ffd23f'));
        this.addBox(torso, 1.2, 7, 3.0, 5.0, 7.6, 0, this.mat('#fff6e5', { transparent: true, opacity: 0.55 }));
      } else if (kind === 'enemy') {
        this.addBox(torso, 1.2, 10.5, 3.6, 5.0, 8.0, 3.0, this.mat('#2b1a1d')); // bandolier strap
      }

      // ---- articulated arms: shoulder pivot -> upper arm -> elbow -> forearm + hand
      const armL = new THREE.Group(); armL.position.set(0.8, 12.6, -6.2); torso.add(armL);
      this.addBox(armL, 3.6, 6.4, 3.8, 0, -3.1, 0, shirt);
      const elbowL = new THREE.Group(); elbowL.position.set(0, -6.2, 0); armL.add(elbowL);
      this.addBox(elbowL, 3.0, 5.2, 3.2, 0, -2.5, 0, skin);
      this.addSphere(elbowL, 2.2, 2.4, 2.2, 0.2, -5.4, 0, skin, true);
      const armR = new THREE.Group(); armR.position.set(0.8, 12.6, 6.2); torso.add(armR);
      this.addBox(armR, 3.6, 6.4, 3.8, 0, -3.1, 0, shirt);
      const elbowR = new THREE.Group(); elbowR.position.set(0, -6.2, 0); armR.add(elbowR);
      this.addBox(elbowR, 3.0, 5.2, 3.2, 0, -2.5, 0, skin);
      this.addSphere(elbowR, 2.2, 2.4, 2.2, 0.2, -5.4, 0, skin, true);
      let gunR = null;
      if (kind === 'player' || kind === 'enemy') {
        // pistol in the right hand: barrel runs along the forearm so it points
        // straight ahead the moment the arm is raised to aim.
        gunR = new THREE.Group(); gunR.position.set(0.2, -5.2, 0); elbowR.add(gunR);
        const gunMetal = this.mat('#1d2330'), gunSteel = this.mat('#a9b6ca');
        this.addBox(gunR, 1.9, 5.8, 2.0, 0.6, -3.3, 0, gunSteel);  // slide / barrel
        this.addBox(gunR, 2.2, 2.8, 2.2, -0.9, -0.9, 0, gunMetal); // grip
        this.addBox(gunR, 1.0, 1.6, 1.6, 0.4, -0.9, 0, gunMetal);  // trigger guard
        gunR.visible = false;
      }

      // ---- head group on the neck so it can stay level and glance around
      const head = new THREE.Group(); head.position.set(0, 15.2, 0); torso.add(head);
      this.addSphere(head, 4.6, 5.0, 4.6, 0.9, 4.6, 0, skin);
      // chibi face: oversized head, big shiny eyes, rosy cheeks, small mouth
      head.scale.setScalar(1.5);
      for (const side of [-1, 1]) {
        this.addSphere(head, 0.8, 1.35, 1.05, 4.9, 4.8, side * 1.9, eye, true);
        this.addSphere(head, 0.3, 0.42, 0.42, 5.65, 5.4, side * 1.9 - 0.3, this.mat('#ffffff'), true);
        this.addSphere(head, 0.55, 0.65, 1.0, 4.0, 3.0, side * 3.0, this.mat('#ff8f9c'), true);
      }
      this.addBox(head, 0.7, 0.5, 1.4, 5.0, 2.4, 0, this.mat('#b8505a'));
      this.addSphere(head, 0.9, 1.3, 0.9, 0, 4.5, -4.5, skin, true);
      this.addSphere(head, 0.9, 1.3, 0.9, 0, 4.5, 4.5, skin, true);
      const headwear = o.cap || o.hat;
      if (headwear) {
        const cap = this.mat(headwear);
        this.addSphere(head, 4.9, 2.7, 4.9, 0.4, 7.2, 0, cap, true);
        this.addBox(head, 3.4, 0.9, 5.7, 4.4, 6.7, 0, cap);
        this.addBox(head, 1.1, 0.9, 3.2, -4.1, 6.8, 0, cap);
      } else {
        const hair = this.mat(o.hair || '#2b2320');
        this.addSphere(head, 4.8, 2.9, 4.8, 0.2, 6.9, 0, hair, true);
        this.addBox(head, 3.4, 3.6, 8.2, -3.2, 5.4, 0, hair);
      }
      if (kind === 'enemy') {
        const red = this.mat('#e23c4a');
        this.addBox(head, 1.4, 2.0, 9.5, 3.4, 6.0, 0, red);
        this.addBox(head, 2.6, 1.5, 1.6, -4.5, 6.0, 2.2, red);
      }
      g.userData.limbs = {
        legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, torso, head, gun: gunR,
        seed: kind === 'player' ? 0.6 : Math.random() * 6.28
      };
      return g;
    },

    // Full-body pose: speed-scaled walk/run cycle, idle breathing, panicked
    // flailing, pistol aim + recoil, dash burst and hurt flinch. Every joint is
    // written each frame so state changes blend cleanly.
    posePerson(g, o) {
      const L = g.userData && g.userData.limbs;
      if (!L) return;
      o = o || {};
      const t = o.time || 0, seed = L.seed || 0, ph = o.phase || 0;
      if (o.knocked) {
        // thrown off their feet: limbs flail while tumbling, then settle
        L.legL.rotation.set(0, 0, 0.55 + Math.sin(t * 10 + seed) * 0.2);
        L.legR.rotation.set(0, 0, -0.35 - Math.sin(t * 9 + seed) * 0.15);
        L.kneeL.rotation.z = -0.95; L.kneeR.rotation.z = -0.4;
        L.armL.rotation.set(0.55, 0, 2.25 + Math.sin(t * 11) * 0.22);
        L.armR.rotation.set(-0.55, 0, 2.05 + Math.cos(t * 10) * 0.22);
        L.elbowL.rotation.z = 0.5; L.elbowR.rotation.z = 0.6;
        L.torso.position.y = 19;
        L.torso.rotation.set(0, 0, 0.12 + Math.sin(t * 8) * 0.05);
        L.head.rotation.set(0, 0, 0.2);
        if (L.gun) L.gun.visible = false;
        return;
      }
      const moving = !!o.moving;
      const run = moving ? U.clamp(o.run || 0, 0, 1.3) : 0;
      const s = Math.sin(ph), c = Math.cos(ph);
      const breathe = Math.sin(t * 2.1 + seed);

      // ---- legs: hips swing, knees fold on the recovery swing
      const amp = moving ? 0.46 + 0.46 * run : 0;
      const lL = s * amp, lR = -s * amp;
      const kAmp = moving ? 0.30 + 1.12 * run : 0;
      const kL = -(0.07 + kAmp * Math.pow(Math.max(0, c), 1.5) + (moving ? run * 0.16 * Math.max(0, s) : 0));
      const kR = -(0.07 + kAmp * Math.pow(Math.max(0, -c), 1.5) + (moving ? run * 0.16 * Math.max(0, -s) : 0));

      // ---- torso: forward lean grows with speed, shoulders counter-rotate
      let lean = moving ? 0.05 + 0.21 * run : 0.015 + breathe * 0.006;
      let twist = moving ? -s * (0.05 + 0.10 * run) : Math.sin(t * 0.55 + seed) * 0.04;
      const roll = moving ? c * 0.03 * run : breathe * 0.008;
      const lift = moving ? -Math.abs(c) * 0.5 * run : breathe * 0.22;

      // ---- arms: swing opposite the legs, elbows fold more when sprinting
      let aLx = 0.10, aRx = -0.10, aLz, aRz, eL, eR;
      if (moving) {
        const aAmp = 0.36 + 0.52 * run;
        aLz = -s * aAmp + 0.06; aRz = s * aAmp + 0.06;
        eL = 0.22 + 0.92 * run + Math.max(0, -s) * 0.22 * run;
        eR = 0.22 + 0.92 * run + Math.max(0, s) * 0.22 * run;
      } else {
        aLz = 0.07 + breathe * 0.025; aRz = 0.06 - breathe * 0.02;
        eL = 0.17 + breathe * 0.03; eR = 0.15 - breathe * 0.02;
      }

      // ---- panic (fleeing pedestrians): arms thrown up, waving overhead
      if (o.panic) {
        aLz = 2.35 + Math.sin(ph * 2.05) * 0.28;
        aRz = 2.35 - Math.sin(ph * 2.05) * 0.28;
        aLx = 0.35; aRx = -0.35;
        eL = 0.38 + Math.sin(ph * 2.05 + 0.5) * 0.18;
        eR = 0.38 - Math.sin(ph * 2.05 + 0.5) * 0.18;
        lean += 0.05;
      }
      // ---- dash burst: deep forward lean, arms swept back like a sprint start
      if (o.dash) {
        lean += 0.20; aLx = 0.24; aRx = -0.24;
        aLz = -0.85; aRz = -0.85; eL = 0.35; eR = 0.35;
      }
      // ---- aim: right arm extended with the pistol, left hand braced under it
      const aiming = !!o.aiming && !!L.gun;
      const kick = aiming ? U.clamp(o.kick || 0, 0, 1.2) : 0;
      if (aiming) {
        twist += 0.05;
        lean -= 0.03;
        aRx = 0.20; aRz = 1.45 + kick * 0.34; eR = 0.08 - kick * 0.04;
        aLx = 0.22; aLz = 0.95 - kick * 0.10; eL = 1.16;
      }
      // ---- hurt flinch: snap backwards, arms fly out
      const hurt = U.clamp(o.hurt || 0, 0, 1);
      if (hurt > 0) {
        lean -= 0.27 * hurt; twist += 0.24 * hurt;
        aLx += 0.55 * hurt; aRx -= 0.55 * hurt;
        eL += 0.45 * hurt; eR += 0.45 * hurt;
        aLz -= 0.25 * hurt; aRz -= 0.25 * hurt;
      }

      L.legL.rotation.set(0, 0, lL); L.legR.rotation.set(0, 0, lR);
      L.kneeL.rotation.z = kL; L.kneeR.rotation.z = kR;
      L.torso.position.y = 19 + lift;
      L.torso.rotation.set(roll, twist, -lean);
      L.armL.rotation.set(aLx, 0, aLz); L.armR.rotation.set(aRx, 0, aRz);
      L.elbowL.rotation.z = eL; L.elbowR.rotation.z = eR;
      L.head.rotation.set(aiming ? -0.04 : -roll * 0.5, -twist * 0.62, lean * 0.8 - hurt * 0.2);
      if (L.gun) L.gun.visible = aiming;
    },

    personFor(store, key, opts, kind) {
      let g = store.get(key);
      if (!g) {
        g = this.makePersonMesh(opts, kind);
        this.scene.add(g); store.set(key, g);
      }
      return g;
    },

    // A wheel that can actually spin (and steer): pivot group -> spin group
    // with a tyre, bright hub and one cross-bar so rotation is easy to see.
    makeWheel(parent, x, z, r, w, steer, hubMat, darkMat) {
      const THREE = this.THREE;
      const pivot = new THREE.Group(); pivot.position.set(x, r + 1, z); parent.add(pivot);
      const spin = new THREE.Group(); pivot.add(spin);
      this.addCyl(spin, r, w, 0, 0, 0, darkMat, Math.PI / 2, 0, true);
      this.addCyl(spin, r * 0.5, w + 0.7, 0, 0, 0, hubMat, Math.PI / 2, 0, true);
      this.addBox(spin, r * 1.62, r * 0.26, w + 0.9, 0, 0, 0, hubMat);
      return { pivot, spin, r, steer: !!steer };
    },

    // Nitro exhaust flame: a cone laid on its side pointing backwards (-X).
    makeFlame(parent, x, y, z, r, h) {
      const THREE = this.THREE;
      const mat = this.basic('#63d6ff', { transparent: true, opacity: 0.82, depthWrite: false });
      const coreMat = this.basic('#fff3b0', { transparent: true, opacity: 0.9, depthWrite: false });
      const m = new THREE.Mesh(this.geos.cone, mat);
      m.rotation.z = Math.PI / 2; m.position.set(x, y, z);
      m.scale.set(r, h, r);
      const core = new THREE.Mesh(this.geos.cone, coreMat);
      core.rotation.z = Math.PI / 2; core.scale.set(0.55, 0.7, 0.55);
      m.add(core);
      m.userData.r = r; m.userData.h = h;
      m.visible = false;
      parent.add(m);
      return m;
    },

    makeCarMesh(car) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const info = { group: g, type: car.type };
      const L = car.length, W = car.width;
      const col = car.color || '#e76a5c';
      const glass = this.paint('#2a4d6e', { shininess: 140, specular: '#d6ecff' });
      const dark = this.mat('#171d2a');
      const hub = this.paint('#dfe6f2', { shininess: 120, specular: '#ffffff' });
      const shadow = this.basic('#0a1020', { transparent: true, opacity: 0.26, depthWrite: false });
      const lightMat = this.basic('#fff2a8'), redLight = this.basic('#ff4d4d');

      if (car.type === 'motorcycle') {
        this.addBox(g, L * 1.05, 0.25, 15, 1, 0.24, 2, shadow);
        // wheels on pivots so they spin; the front one also turns with steering
        info.wheels = [
          this.makeWheel(g, L * 0.36, 0, 6.6, 4.0, true, hub, dark),
          this.makeWheel(g, -L * 0.36, 0, 6.8, 5.0, false, hub, dark)
        ];
        info.wheelR = 6.7;
        const chassis = new THREE.Group(); g.add(chassis);
        info.chassis = chassis;
        const bikePaint = this.paint(col, { shininess: 95 });
        this.addBox(chassis, L * 0.62, 7, 7, 0, 12, 0, bikePaint);
        this.addSphere(chassis, 8, 5, 5, 3, 16, 0, bikePaint, true);
        this.addBox(chassis, 11, 3.5, 6, -6, 16.6, 0, dark);
        // fork, handlebars and lights
        this.addBox(chassis, 2.6, 15, 2.6, L * 0.31, 16.5, 0, this.paint('#c9d3e0', { shininess: 110 }));
        this.addBox(chassis, 2.4, 2.4, 19, L * 0.28, 23.5, 0, dark);
        this.addSphere(chassis, 3.4, 3.4, 3.4, L * 0.42, 21, 0, lightMat, true);
        this.addSphere(chassis, 2.2, 2.2, 2.2, -L * 0.43, 16, 0, redLight, true);
        // eager rider (shown when the player is on the bike)
        const rider = new THREE.Group();
        this.addBox(rider, 6, 11, 5.5, -2, 22, -5, this.mat('#2f3b55'));
        this.addBox(rider, 6, 11, 5.5, -2, 22, 5, this.mat('#2f3b55'));
        this.addBox(rider, 9, 15, 14, -3, 31, 0, this.mat('#ffd23f'));
        this.addBox(rider, 3.5, 3.5, 16, 4, 28, 0, this.mat('#f2b98b'));
        this.addBox(rider, 3.5, 3.5, 16, 6.5, 24, 0, this.mat('#f2b98b'));
        this.addSphere(rider, 6.6, 6.8, 6.6, -0.5, 45, 0, this.mat('#f2b98b'));
        this.addSphere(rider, 7.0, 3.6, 7.0, -0.8, 49, 0, this.mat('#ff5a5f'), true);
        this.addBox(rider, 6.5, 1.4, 10.5, 4.8, 48.2, 0, this.mat('#ff5a5f'));
        rider.visible = false; chassis.add(rider); info.rider = rider;
        info.flames = [this.makeFlame(chassis, -L * 0.5, 13, 0, 3.2, 18)];
        this.carMeshes.set(car, info);
        return info;
      }

      if (car.type === 'boat') {
        const hullMat = this.paint(col, { shininess: 65 });
        this.addBox(g, L * 0.8, 12, W * 0.82, -L * 0.04, 5, 0, hullMat);
        this.addCone(g, W * 0.41, L * 0.34, L * 0.43, 5, 0, hullMat, -Math.PI / 2);
        this.addCone(g, W * 0.41, L * 0.16, -L * 0.48, 5, 0, hullMat, Math.PI / 2);
        this.addBox(g, L * 0.78, 2.6, W * 0.86, -L * 0.02, 12, 0, this.paint('#fff6e5', { shininess: 55 }));
        this.addBox(g, L * 0.7, 1.6, W * 0.68, -L * 0.02, 14, 0, this.mat('#d9b77a'));
        // cabin
        this.addBox(g, L * 0.34, 15, W * 0.6, -L * 0.06, 22, 0, this.mat('#fff6e5'));
        this.addBox(g, L * 0.35, 4, W * 0.62, -L * 0.06, 27, 0, this.mat('#2e9bd6'));
        this.addBox(g, L * 0.44, 3, W * 0.86, -L * 0.06, 32, 0, this.mat('#ffd23f'));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          this.addCyl(g, 1.2, 17, -L * 0.06 + sx * L * 0.17, 23, sz * W * 0.3, this.mat('#fff6e5'), 0, 0, true);
        }
        // cargo crates & flag
        this.addBox(g, 12, 11, 14, -L * 0.33, 20, 2, this.mat('#c98a4c'));
        this.addBox(g, 9, 8, 10, L * 0.22, 18.5, 0, this.mat('#ffcc33'));
        this.addCyl(g, 1.2, 42, -L * 0.36, 35, -W * 0.24, this.mat('#fff6e5'), 0, 0, true);
        this.addBox(g, 14, 9, 1.6, -L * 0.36 + 7, 51, -W * 0.24, this.mat('#ff5a5f'));
        this.addBox(g, 7, 10, 8, -L * 0.47, 10, 0, dark);
        this.addSphere(g, 2.8, 2.8, 2.8, L * 0.52, 16, 0, lightMat, true);
        this.carMeshes.set(car, info);
        return info;
      }

      if (car.type === 'plane') {
        const white = this.paint('#f5f8ff', { shininess: 90 });
        const red = this.paint('#ff5a5f', { shininess: 85 });
        const blue = this.paint('#2e9bd6', { shininess: 85 });
        // wings
        this.addBox(g, 32, 3.4, W * 1.04, -3, 5, 0, white);
        this.addBox(g, 13, 3.8, W * 1.04, 7, 5.1, 0, red);
        // fuselage
        this.addCyl(g, 7.6, L * 0.82, 0, 6, 0, white, 0, Math.PI / 2);
        this.addCone(g, 7.6, L * 0.2, L * 0.48, 6, 0, white, -Math.PI / 2);
        this.addCone(g, 7.6, 16, -L * 0.5, 6, 0, white, Math.PI / 2);
        this.addBox(g, L * 0.66, 1.8, W * 0.185, -L * 0.04, 11.5, 0, red);
        this.addBox(g, L * 0.24, 1.7, W * 0.19, L * 0.3, 6, 0, blue);
        // tail
        this.addBox(g, 23, 25, 3.2, -L * 0.42, 23, 0, white);
        this.addBox(g, 9, 10, 3.6, -L * 0.4, 27, 0, red);
        this.addBox(g, 18, 3.2, W * 0.48, -L * 0.45, 9, 0, white);
        this.addBox(g, 5, 3.5, W * 0.5, -L * 0.4, 9.1, 0, red);
        // cockpit & engines
        this.addBox(g, 16, 5.2, 9.5, L * 0.19, 13.2, 0, glass);
        this.addSphere(g, 6, 4.5, 6, L * 0.25, 13.4, 0, glass);
        for (const sz of [-1, 1]) {
          this.addCyl(g, 4.2, 18, -2, 2.6, sz * W * 0.25, this.paint('#cfd6e2', { shininess: 110 }), 0, Math.PI / 2);
          this.addCyl(g, 4.5, 3, 7, 2.6, sz * W * 0.25, red, 0, Math.PI / 2);
        }
        // landing gear
        const gear = new THREE.Group();
        for (const gx of [24, -16]) for (const gz of [-18, 18]) {
          this.addCyl(gear, 1.3, 9, gx, -1, gz, this.mat('#8f9aab'), 0, 0, true);
          this.addCyl(gear, 5, 3.6, gx, -5.2, gz, dark, Math.PI / 2, 0, true);
        }
        g.add(gear); info.gear = gear;
        // propeller
        const prop = new THREE.Group(); prop.position.set(L * 0.59, 6, 0);
        this.addBox(prop, 2.6, 26, 4.6, 0, 0, 0, dark);
        this.addBox(prop, 2.6, 4.6, 26, 0, 0, 0, dark);
        this.addCone(prop, 4, 8, 4, 0, 0, red, -Math.PI / 2);
        g.add(prop); info.prop = prop;
        this.carMeshes.set(car, info);
        return info;
      }

      // ---- regular cars, jeepneys, taxis, vans, sports & police ------------
      // The flat contact shadow stays on the ground group; the body sits on a
      // chassis pivot so it can roll in corners, dive under braking and squat
      // under acceleration while the wheels stay planted.
      this.addBox(g, L * 1.06, 0.28, W * 1.24, 1.5, 0.23, 2, shadow);
      const chassis = new THREE.Group(); g.add(chassis);
      info.chassis = chassis;
      const B = chassis;
      const isJeep = car.type === 'jeepney', isVan = car.type === 'van', isSport = car.type === 'sports';
      const bodyH = isJeep ? 14 : isVan ? 15 : isSport ? 10 : 12;
      const bodyMat = this.paint(col, { shininess: isSport ? 115 : 78, specular: '#fff7e8' });
      this.addBox(B, L, bodyH, W, 0, 8 + bodyH / 2, 0, bodyMat);
      // bumpers
      const chrome = this.paint('#c9d3e0', { shininess: 120, specular: '#ffffff' });
      this.addBox(B, 4, 5, W * 0.94, L / 2 + 1, 9, 0, chrome);
      this.addBox(B, 4, 5, W * 0.94, -L / 2 - 1, 9, 0, chrome);
      const cLen = L * (isJeep ? 0.76 : isVan ? 0.62 : isSport ? 0.44 : 0.5);
      const cH = isJeep ? 15 : isVan ? 13 : isSport ? 8 : 11;
      const cX = isJeep ? -L * 0.02 : isVan ? -L * 0.1 : isSport ? -L * 0.05 : -L * 0.03;
      const cY = 8 + bodyH + cH / 2 - 1;
      this.addBox(B, cLen, cH, W * 0.82, cX, cY, 0, glass);
      // pillars & roof
      this.addBox(B, cLen * 0.86, 2.6, W * 0.74, cX, cY + cH / 2 + 0.9, 0, isJeep ? this.mat('#d8e0ec') : bodyMat);
      if (isJeep) {
        this.addBox(B, L * 0.84, 2.8, W * 1.02, -L * 0.04, cY + cH / 2 + 2.8, 0, this.mat('#d8e0ec'));
        this.addBox(B, L * 0.15, 5, W * 0.92, L * 0.43, 8 + bodyH + 2.5, 0, this.mat('#ffcc33'));
        this.addBox(B, L * 0.36, 3, W * 1.03, -L * 0.18, 8 + bodyH + 1, 0, this.mat('#e9444f'));
        this.addBox(B, 2, cH * 0.8, 2, cX + cLen * 0.26, cY, W * 0.4, this.mat('#d8e0ec'));
        this.addBox(B, 2, cH * 0.8, 2, cX + cLen * 0.26, cY, -W * 0.4, this.mat('#d8e0ec'));
        this.addBox(B, 2, cH * 0.8, 2, cX - cLen * 0.26, cY, W * 0.4, this.mat('#d8e0ec'));
        this.addBox(B, 2, cH * 0.8, 2, cX - cLen * 0.26, cY, -W * 0.4, this.mat('#d8e0ec'));
      } else if (isSport) {
        this.addBox(B, 7, 2.2, W * 0.92, -L * 0.47, 8 + bodyH + 8, 0, dark);
        this.addBox(B, 3, 8, 3, -L * 0.44, 8 + bodyH + 4, W * 0.3, dark);
        this.addBox(B, 3, 8, 3, -L * 0.44, 8 + bodyH + 4, -W * 0.3, dark);
        this.addBox(B, L * 0.82, 1.4, 4, 0, 8 + bodyH + 0.6, 0, this.mat('#fff6e5', { transparent: true, opacity: 0.7 }));
      } else if (car.type === 'taxi') {
        this.addBox(B, 9, 5.5, 13, cX, cY + cH / 2 + 5, 0, this.basic('#ffe27a'));
        this.addBox(B, 9.5, 2, 13.5, cX, cY + cH / 2 + 2.8, 0, dark);
      } else if (isVan) {
        this.addBox(B, L * 0.2, cH * 0.7, W * 0.86, -L * 0.3, 8 + bodyH + cH * 0.35, 0, bodyMat);
      }
      if (car.type === 'police') {
        const policeBlue = this.paint('#2467d6', { shininess: 80 });
        this.addBox(B, L * 0.2, bodyH * 0.8, W + 0.9, -L * 0.25, 8 + bodyH * 0.55, 0, policeBlue);
        this.addBox(B, L * 0.18, bodyH * 0.8, W + 0.9, L * 0.24, 8 + bodyH * 0.55, 0, policeBlue);
        this.addBox(B, 5, 3.2, W * 0.64, 0, cY + cH / 2 + 4, 0, dark);
        const redMat = new THREE.MeshBasicMaterial({ color: '#ff2d46' });
        const blueMat = new THREE.MeshBasicMaterial({ color: '#2f8cff' });
        this.addBox(B, 5.4, 3.8, W * 0.28, 0, cY + cH / 2 + 5.4, -W * 0.17, redMat);
        this.addBox(B, 5.4, 3.8, W * 0.28, 0, cY + cH / 2 + 5.4, W * 0.17, blueMat);
        info.redMat = redMat; info.blueMat = blueMat;
      }
      // wheels (front pair steers) and lights
      info.wheels = [
        this.makeWheel(g, L * 0.29, W / 2 - 2, 6.6, 5.2, true, hub, dark),
        this.makeWheel(g, L * 0.29, -W / 2 + 2, 6.6, 5.2, true, hub, dark),
        this.makeWheel(g, -L * 0.29, W / 2 - 2, 6.6, 5.2, false, hub, dark),
        this.makeWheel(g, -L * 0.29, -W / 2 + 2, 6.6, 5.2, false, hub, dark)
      ];
      info.wheelR = 6.6;
      this.addBox(B, 2, 3.2, 5, L / 2 + 0.5, 12, W * 0.29, lightMat);
      this.addBox(B, 2, 3.2, 5, L / 2 + 0.5, 12, -W * 0.29, lightMat);
      this.addBox(B, 2, 3, 4.6, -L / 2 - 0.5, 12, W * 0.29, redLight);
      this.addBox(B, 2, 3, 4.6, -L / 2 - 0.5, 12, -W * 0.29, redLight);
      // nitro flames out of the tailpipes
      info.flames = [
        this.makeFlame(B, -L / 2 - 3, 10.5, W * 0.24, 4.3, 24),
        this.makeFlame(B, -L / 2 - 3, 10.5, -W * 0.24, 4.3, 24)
      ];
      this.carMeshes.set(car, info);
      return info;
    },

    getCarInfo(car) {
      let info = this.carMeshes.get(car);
      if (!info) {
        info = this.makeCarMesh(car);
        this.scene.add(info.group);
      }
      return info;
    },

    // ---- per-frame sync ---------------------------------------------------
    snap() { this.snapCam = true; },
    footYaw() { return this.camYaw; },
    onEnter() { this.bobT = 0; },
    // drag-to-orbit (touch / mouse on the right side, or arrow keys).
    // Yaw spins fully around the character (front, back, both sides) and
    // pitch raises or lowers the chase camera.
    look(dYaw, dPitch) {
      const g = this.game;
      if (!g || !g.player) return;
      this.camYaw += dYaw || 0;
      if (dPitch) this.camPitch = U.clamp((this.camPitch || 0) + dPitch, -0.55, 1.0);
      this.lookHold = 1.4; // pause auto-centering briefly after a manual look
    },

    sync(game, dt, time) {
      if (!this.enabled) return;
      this.syncVehicles(game, dt, time);
      this.syncPeople(game, dt, time);
      this.syncPools(game, time);
      this.syncWorldObjects(game, time);
      this.updateCamera(game, dt, time);
      this.updateEnvironment(game, dt, time);
      this.renderer.render(this.scene, this.camera);
    },

    // Sky dome follows the camera, the sun's shadow frustum follows the
    // player, and the sea's wave texture drifts slowly.
    updateEnvironment(game, dt, time) {
      const cam = this.camera;
      if (this.sky && cam) this.sky.position.copy(cam.position);
      if (this.sun && this.sun.shadow) {
        let tx = CFG.CITY / 2, tz = CFG.CITY / 2;
        if (game && game.state !== 'title' && game.player) {
          const p = game.player, c = p.car;
          tx = c ? c.x : p.x; tz = c ? c.y : p.y;
        }
        tx = Math.round(tx / 8) * 8; tz = Math.round(tz / 8) * 8;
        this.sun.target.position.set(tx, 0, tz);
        this.sun.position.set(tx + this.sunOffset.x, this.sunOffset.y, tz + this.sunOffset.z);
        this.sun.target.updateMatrixWorld();
      }
      if (this.seaMat && this.seaMat.map) {
        this.seaMat.map.offset.x = (time * 0.006) % 1;
        this.seaMat.map.offset.y = (time * 0.0037) % 1;
      }
    },

    syncVehicles(game, dt, time) {
      const live = new Set(LG.Vehicles.list);
      for (const [car, info] of this.carMeshes) {
        if (!live.has(car)) { this.scene.remove(info.group); this.carMeshes.delete(car); }
      }
      const dtc = Math.min(Math.max(dt || 0.016, 0.001), 0.05);
      for (const car of LG.Vehicles.list) {
        const info = this.getCarInfo(car);
        const g = info.group;
        const alt = car.alt || 0;
        const t = car.type;
        let baseY;
        if (t === 'boat') baseY = -1.8 + Math.sin(time * 2.1 + car.wobble) * 1.3;
        else if (t === 'plane') baseY = alt > 14 ? alt + Math.sin(time * 2.4 + car.wobble) * 0.9 : this.groundAt(car.x, car.y) + alt;
        else baseY = this.groundAt(car.x, car.y);
        g.position.set(car.x, baseY, car.y);
        g.rotation.y = -car.angle;
        g.rotation.x = 0; g.rotation.z = 0;

        // acceleration drives the body squat / brake dive
        const acc = (car.speed - (info.lastSpeed === undefined ? car.speed : info.lastSpeed)) / dtc;
        info.lastSpeed = car.speed;

        if (t === 'motorcycle') {
          // bikes lean hard into the corner
          const sp = U.clamp(Math.abs(car.speed) / 150, 0, 1) * (car.speed >= 0 ? 1 : -1);
          const lean = U.clamp((car.steer || 0) * sp * 0.62, -0.62, 0.62);
          info.lean = U.damp(info.lean || 0, lean, 7, dtc);
          g.rotation.x = info.lean;
          if (info.rider) info.rider.visible = car.kind === 'player';
        }

        // wheels: spin with road speed, front pair follows the steering
        if (info.wheels) {
          info.wheelR = info.wheelR || 6.6;
          info.spin = (info.spin || 0) + (car.speed / info.wheelR) * dtc;
          info.steerVis = U.damp(info.steerVis || 0, car.steer || 0, 12, dtc);
          const steerMax = t === 'motorcycle' ? 0.42 : 0.46;
          for (const w of info.wheels) {
            w.spin.rotation.z = -info.spin * (info.wheelR / w.r);
            if (w.steer) w.pivot.rotation.y = -info.steerVis * steerMax;
          }
        }

        // chassis: roll out of corners, dive/squat on the throttle, light bob
        if (info.chassis) {
          const dirSign = car.speed >= 0 ? 1 : -1;
          const spd = U.clamp(Math.abs(car.speed) / 150, 0, 1);
          const tRoll = t === 'motorcycle' ? 0 : -U.clamp(car.steer || 0, -1, 1) * dirSign * spd * 0.105;
          const tPitch = U.clamp(acc * 0.00042, -0.07, 0.06);
          info.roll = U.damp(info.roll || 0, tRoll, 7, dtc);
          info.pitch = U.damp(info.pitch || 0, tPitch, 6, dtc);
          const ch = info.chassis;
          ch.rotation.x = info.roll; ch.rotation.z = info.pitch;
          ch.position.y = 0.28 * Math.sin(time * 11 + car.wobble) * spd;
        }

        if (t === 'boat') {
          // boats dig in, bow lifts with throttle and leans into turns
          const spd = U.clamp(Math.abs(car.speed) / 200, 0, 1);
          const tRoll = (car.steer || 0) * spd * 0.10;
          const tPitch = U.clamp(acc * 0.00035, -0.05, 0.05) + spd * 0.032;
          info.roll = U.damp(info.roll || 0, tRoll, 4, dtc);
          info.pitch = U.damp(info.pitch || 0, tPitch, 3, dtc);
          g.rotation.x = Math.sin(time * 1.7 + car.wobble) * 0.036 + info.roll;
          g.rotation.z = Math.sin(time * 1.3 + car.wobble * 2) * 0.024 + info.pitch;
        } else if (t === 'plane') {
          const flying = alt > 14;
          const prevAlt = info.lastAlt === undefined ? alt : info.lastAlt;
          info.lastAlt = alt;
          const climb = U.clamp(((alt - prevAlt) / dtc) * 0.0014, -0.20, 0.26);
          const bank = (car.steer || 0) * (flying ? 0.36 : 0.05);
          info.roll = U.damp(info.roll || 0, bank, 5, dtc);
          info.pitch = U.damp(info.pitch || 0, climb, 5, dtc);
          g.rotation.x = info.roll; g.rotation.z = info.pitch;
          if (info.gear) info.gear.visible = !flying;
          if (info.prop) info.prop.rotation.x += dtc * (10 + Math.abs(car.speed) * 0.1);
        }

        if (t === 'police' && info.redMat) {
          const flip = Math.sin(car.sirenPhase * 2) > 0;
          info.redMat.color.set(flip ? '#ff2d46' : '#5c1b25');
          info.blueMat.color.set(flip ? '#1e2a52' : '#2f8cff');
        }

        // nitro exhaust flames flicker while boosting
        if (info.flames) {
          const boosting = car.nitroTime > 0 && Math.abs(car.speed) > 2;
          for (const f of info.flames) {
            f.visible = boosting;
            if (boosting) {
              const fl = 0.75 + Math.random() * 0.6;
              f.scale.set(f.userData.r * (0.82 + Math.random() * 0.3), f.userData.h * fl, f.userData.r * (0.82 + Math.random() * 0.3));
            }
          }
        }
      }
    },

    syncPeople(game, dt, time) {
      const pl = game.player;
      // pedestrians
      for (const ped of LG.Chars.peds) {
        const g = this.personFor(this.pedMeshes, ped, ped, 'ped');
        if (ped.state === 'gone') { g.visible = false; continue; }
        g.visible = true;
        const base = this.groundAt(ped.x, ped.y);
        const knocked = ped.state === 'knocked';
        const panic = ped.state === 'flee';
        const run = panic ? 0.95 : 0.14;
        const bob = (ped.moving && !knocked) ? Math.abs(Math.sin(ped.phase || 0)) * (0.9 + 1.1 * run) : 0;
        g.position.set(ped.x, base + (knocked ? 5 : bob), ped.y);
        g.rotation.y = -ped.angle;
        if (knocked) {
          // tip over backwards as the knock timer runs, then lie flat
          const k = U.clamp(1 - (ped.knockedTimer || 0) / 1.35, 0, 1);
          const fall = Math.min(1, k * 3.4);
          g.rotation.x = 1.42 * fall; g.rotation.z = 0.15 * fall;
        } else { g.rotation.x = 0; g.rotation.z = 0; }
        this.posePerson(g, { phase: ped.phase, moving: ped.moving, run, panic, knocked, time });
      }
      // thugs + health bars
      const seen = new Set();
      for (const e of LG.Chars.enemies) {
        if (e.hp <= 0) continue;
        seen.add(e);
        const opts = { skin: e.skin, shirt: '#dc4350', hair: '#221b1b', pants: '#251c24', cap: null };
        const g = this.personFor(this.enemyMeshes, e, opts, 'enemy');
        const base = this.groundAt(e.x, e.y);
        const run = 0.72;
        const bob = e.moving ? Math.abs(Math.sin(e.phase || 0)) * (0.9 + 1.0 * run) : 0;
        g.visible = true;
        g.position.set(e.x, base + bob, e.y);
        g.rotation.y = -e.angle; g.rotation.x = 0; g.rotation.z = 0;
        const aiming = (e.aimHold || 0) > 0;
        this.posePerson(g, {
          phase: e.phase, moving: e.moving, run, aiming, armed: true,
          kick: e.shootKick || 0, time
        });
        let bar = this.enemyBars.get(e);
        if (!bar) {
          const THREE = this.THREE, bg = new THREE.Group();
          const bgMat = new THREE.MeshBasicMaterial({ color: '#0d1524', depthTest: false, transparent: true, opacity: 0.85 });
          const fgMat = new THREE.MeshBasicMaterial({ color: '#6fe07f', depthTest: false, transparent: true });
          const bgMesh = new THREE.Mesh(this.geos.plane, bgMat); bgMesh.scale.set(25, 4.2, 1); bgMesh.renderOrder = 20; bg.add(bgMesh);
          const fgMesh = new THREE.Mesh(this.geos.planeLeft, fgMat); fgMesh.position.set(-10.8, -1.4, 0.05); fgMesh.scale.set(21.6, 2.8, 1); fgMesh.renderOrder = 21; bg.add(fgMesh);
          this.scene.add(bg); bar = { group: bg, fill: fgMesh, mat: fgMat }; this.enemyBars.set(e, bar);
        }
        const frac = U.clamp(e.hp / e.maxHp, 0, 1);
        bar.group.visible = true;
        bar.group.position.set(e.x, base + 56, e.y);
        bar.group.quaternion.copy(this.camera.quaternion);
        bar.fill.scale.x = 21.6 * frac;
        bar.mat.color.set(frac > 0.4 ? '#6fe07f' : '#ff6b6b');
      }
      for (const [e, g] of this.enemyMeshes) {
        if (!seen.has(e)) { g.visible = false; }
      }
      for (const [e, bar] of this.enemyBars) {
        if (!seen.has(e)) bar.group.visible = false;
      }
      // player on foot (hidden in first-person so the camera is the eyes)
      const pm = this.playerMesh;
      const fpView = game.settings && game.settings.camera === 'first';
      if (pl && !pl.car) {
        pm.visible = true;
        const base = this.groundAt(pl.x, pl.y);
        const dash = (pl.dashTime || 0) > 0;
        const run = dash ? 1.25 : 0.78;
        const bob = pl.moving ? Math.abs(Math.sin(pl.walkPhase || 0)) * (0.9 + 1.0 * Math.min(run, 1.15)) : 0;
        pm.position.set(pl.x, base + bob, pl.y);
        pm.rotation.y = -pl.angle; pm.rotation.x = 0;
        pm.rotation.z = pl.moving ? Math.sin(pl.walkPhase * 0.5) * 0.03 : 0;
        const aiming = (pl.aimHold || 0) > 0 || (pl.attackCd || 0) > 0;
        const hurt = (pl.flash || 0) > 0 ? U.clamp(pl.flash / 0.28, 0, 1) : 0;
        this.posePerson(pm, {
          phase: pl.walkPhase, moving: pl.moving, run, dash, aiming, armed: true,
          kick: pl.shootKick || 0, hurt, time
        });
        pm.visible = !fpView && !(pl.invuln > 0 && Math.floor(time * 18) % 2 === 0 && pl.invuln > 0.9);
      } else pm.visible = false;
    },

    syncPools(game, time) {
      const bullets = LG.Chars.bullets, parts = LG.Chars.particles;
      for (const m of this.bulletPool) m.visible = false;
      const nb = Math.min(bullets.length, this.bulletPool.length);
      for (let i = 0; i < nb; i++) {
        const b = bullets[i], m = this.bulletPool[i];
        m.visible = true;
        m.material.color.set(b.color);
        m.position.set(b.x, 27, b.y);
        m.rotation.y = -Math.atan2(b.vy, b.vx);
        m.scale.set(22, 2.3, 2.3);
      }
      for (const m of this.particlePool) m.visible = false;
      const np = Math.min(parts.length, this.particlePool.length);
      for (let i = 0; i < np; i++) {
        const p = parts[i], m = this.particlePool[i];
        const a = U.clamp(p.life / p.maxLife, 0, 1);
        m.visible = true;
        m.material.color.set(p.color);
        m.material.opacity = a * 0.82;
        if (p.type === 'ring') {
          m.position.set(p.x, 9, p.y); m.scale.set(p.size, 1.4, p.size);
        } else if (p.type === 'spark' || p.type === 'star') {
          const s = (p.size || 2.4) * (p.type === 'star' ? 1.5 : 1.25);
          m.position.set(p.x, 24, p.y); m.scale.set(s, s, s);
        } else {
          const s = (p.size || 6) * 0.95;
          m.position.set(p.x, 12, p.y); m.scale.set(s, s, s);
        }
      }
    },

    syncWorldObjects(game, time) {
      // mission marker
      const mk = this.marker;
      const target = LG.Missions.target(game);
      if (target) {
        mk.group.visible = true;
        const gy = this.groundAt(target.x, target.y);
        mk.group.position.set(target.x, gy, target.y);
        const st = LG.Missions.currentStep ? LG.Missions.currentStep() : null;
        const col = (LG.Missions.active && st && st.type === 'fight') ? '#ff6b6b' : '#ffd23f';
        mk.ringMat.color.set(col); mk.beamMat.color.set(col); mk.badgeMat.color.set(col);
        const beat = (time % 1.5) / 1.5;
        mk.ring.scale.setScalar(30 + Math.sin(time * 3.1) * 2.5);
        mk.ring2.scale.setScalar(44 + beat * 16);
        mk.beam.scale.set(8, 145 + Math.sin(time * 2) * 12, 8);
        mk.badge.position.y = 116 + Math.sin(time * 3.2) * 6;
        mk.badge.rotation.y = time * 1.5;
      } else mk.group.visible = false;

      // collectible coins
      const cs = World.collectibles;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], m = this.collectibleMeshes[i];
        if (!m) continue;
        m.group.visible = !c.taken;
        if (!c.taken) {
          m.spin.rotation.y = time * 2.7 + i * 0.7;
          m.spin.position.y = 24 + Math.sin(time * 2.2 + i) * 4;
        }
      }
    },

    updateCamera(game, dt, time) {
      const cam = this.camera, pos = this.camPos, look = this.camLook;
      const T = this.THREE;
      if (!this.tmpA) { this.tmpA = new T.Vector3(); this.tmpB = new T.Vector3(); }
      const title = game.state === 'title' || !game.started || !game.player;
      if (title) {
        const C = CFG.CITY / 2;
        const a = time * 0.045;
        this.tmpA.set(C + Math.cos(a) * 1260, 760 + Math.sin(time * 0.13) * 70, C + Math.sin(a) * 1260);
        this.tmpB.set(C, 55, C);
        const k = 1 - Math.exp(-1.8 * dt);
        pos.lerp(this.tmpA, k); look.lerp(this.tmpB, k);
        cam.position.copy(pos); cam.lookAt(look);
        cam.fov = U.damp(cam.fov, 54, 2, dt); cam.updateProjectionMatrix();
        return;
      }
      // ---- GTA-style third-person chase rig --------------------------------
      // The camera sits BEHIND and slightly ABOVE the character or vehicle and
      // looks just past them. On foot it swings behind the direction of travel,
      // so you always see the 3D character's back instead of a top-down view.
      const p = game.player, car = p.car;
      const snap = this.snapCam;
      // In a vehicle the chase camera swings behind the vehicle. On foot it
      // stays where the player left it (GTA SA style) and can be orbited by
      // dragging the right side of the screen — no auto-spin, so moving
      // toward the camera simply turns the character to face you.
      this.lookHold = Math.max(0, (this.lookHold || 0) - dt);
      if (snap) this.camYaw = car ? car.angle : p.angle;
      else if (car) {
        // while driving, swing back behind the ride only once you let go
        // of the look drag and actually move
        if (this.lookHold <= 0 && Math.abs(car.speed) > 30) {
          const flyingPlane = car.type === 'plane' && (car.alt || 0) > 14;
          const rate = flyingPlane ? 2.6 : car.type === 'boat' ? 2.2 : 5.2;
          this.camYaw = U.angleLerp(this.camYaw, car.angle, 1 - Math.exp(-rate * dt));
        }
      } else if (p.moving && this.lookHold <= 0) {
        // GTA-style gentle auto-center behind the runner
        this.camYaw = U.angleLerp(this.camYaw, p.angle, 1 - Math.exp(-1.5 * dt));
      }
      const yaw = this.camYaw, fx = Math.cos(yaw), fz = Math.sin(yaw);

      // ---- first-person FOV camera ----------------------------------------
      if (game.settings && game.settings.camera === 'first') {
        let ex, ey, ez, lx, ly, lz, fovFP;
        if (car) {
          const t = car.type, alt = car.alt || 0;
          const gy = t === 'plane' ? (alt > 14 ? alt : this.groundAt(car.x, car.y) + alt)
            : t === 'boat' ? 2 : this.groundAt(car.x, car.y);
          // bumper / cockpit cam: sit ahead of the bodywork so nothing blocks the road
          const off = t === 'plane' ? car.length * 0.24 : t === 'boat' ? car.length * 0.34 : car.length * 0.55;
          const eyeH = t === 'plane' ? 15 : t === 'boat' ? 27 : t === 'motorcycle' ? 34 : t === 'jeepney' ? 40 : t === 'van' ? 36 : 30;
          ex = car.x + fx * off; ez = car.y + fz * off;
          ey = gy + eyeH;
          lx = car.x + fx * 280; lz = car.y + fz * 280;
          ly = ey - (t === 'plane' ? 2 : t === 'boat' ? 4 : 7);
          fovFP = t === 'plane' ? 74 : 70;
          if (car.nitroTime > 0) fovFP += 7;
        } else {
          const gy = this.groundAt(p.x, p.y);
          ex = p.x + fx * 7; ez = p.y + fz * 7;
          ey = gy + 39;
          lx = p.x + fx * 260; lz = p.y + fz * 260;
          ly = ey - 11;
          fovFP = 74;
        }
        this.tmpA.set(ex, ey, ez);
        this.tmpB.set(lx, ly, lz);
        if (snap) { pos.copy(this.tmpA); look.copy(this.tmpB); this.snapCam = false; }
        else {
          pos.lerp(this.tmpA, 1 - Math.exp(-18 * dt));
          look.lerp(this.tmpB, 1 - Math.exp(-18 * dt));
        }
        cam.position.copy(pos);
        if (game.shake > 0.05 && !(game.settings.shake === false)) {
          const s = game.shake * 0.5;
          cam.position.x += (Math.random() - 0.5) * s;
          cam.position.y += (Math.random() - 0.5) * s * 0.7;
        }
        cam.lookAt(look);
        cam.fov = U.damp(cam.fov, fovFP, 4, dt);
        cam.updateProjectionMatrix();
        return;
      }

      let back = 98, height = 58, focus = 32, ahead = 18, fov = 60;
      let tx = p.x, tz = p.y, baseY = this.groundAt(p.x, p.y);
      let noClip = true, chaseRate = 8.5;
      if (car) {
        tx = car.x; tz = car.y;
        const t = car.type, alt = car.alt || 0;
        if (t === 'plane') {
          const fly = alt > 14;
          baseY = fly ? alt : this.groundAt(car.x, car.y) + alt;
          if (fly) { back = 228; height = 88; focus = 26; ahead = 95; fov = 64; noClip = false; chaseRate = 4.2; }
          else { back = 168; height = 70; focus = 25; ahead = 46; fov = 60; chaseRate = 6.0; }
        } else if (t === 'boat') {
          baseY = 2;
          back = 176; height = 80; focus = 27; ahead = 52; fov = 60; noClip = false; chaseRate = 4.6;
        } else if (t === 'motorcycle') {
          back = 126; height = 55; focus = 28; ahead = 34; fov = 62;
        } else if (t === 'jeepney' || t === 'van') {
          back = 162; height = 72; focus = 29; ahead = 36;
        } else if (t === 'sports') {
          back = 150; height = 58; focus = 25; ahead = 42; fov = 63;
        } else {
          back = 152; height = 64; focus = 27; ahead = 36;
        }
        if (t !== 'plane' && t !== 'boat') {
          const sp = U.clamp(Math.abs(car.speed) / (car.spec ? car.spec.maxSpeed : 200), 0, 1);
          back += sp * 16; height += sp * 3; fov += sp * 3.5;
        }
        // nitro stretches the lens for a burst of speed
        if (car.nitroTime > 0) { fov += 6; back += 8; }
      } else {
        // on foot: camera trails the runner, easing wider while sprinting
        if (p.moving) ahead = 22;
        if (p.dashTime > 0) { back = 112; fov = 67; }
      }

      // manual orbit pitch (drag up/down) raises or lowers the chase camera
      const pitch = this.camPitch || 0;
      if (pitch) {
        height = Math.max(14, height + pitch * 170);
        ahead = Math.max(8, ahead - pitch * 14);
      }

      // ---- keep the lens out of buildings / city bounds ---------------------
      let allowed = back;
      if (noClip) {
        const steps = 8;
        for (let i = 1; i <= steps; i++) {
          const d = (back * i) / steps;
          const cx = tx - fx * d, cz = tz - fz * d;
          if (cx < 26 || cz < 26 || cx > CFG.CITY - 26 || cz > CFG.CITY - 26 || World.hitsBuilding(cx, cz, 16)) {
            allowed = Math.max(34, (back * (i - 1)) / steps - 8);
            break;
          }
        }
      }
      if (snap || this.camBack === undefined) this.camBack = allowed;
      else if (allowed < this.camBack) this.camBack = allowed; // snap in fast so walls never cover the view
      else this.camBack = U.damp(this.camBack, allowed, 3.2, dt);
      const useBack = Math.min(allowed, this.camBack);
      const lift = U.clamp((useBack / back) * 0.55 + 0.45, 0.45, 1);

      this.tmpB.set(tx + fx * ahead, baseY + focus, tz + fz * ahead);
      this.tmpA.set(tx - fx * useBack, baseY + focus + (height - focus) * lift, tz - fz * useBack);
      if (snap) {
        pos.copy(this.tmpA); look.copy(this.tmpB); this.snapCam = false;
      } else {
        look.lerp(this.tmpB, 1 - Math.exp(-9 * dt));
        pos.lerp(this.tmpA, 1 - Math.exp(-chaseRate * dt));
      }
      cam.position.copy(pos);
      if (game.shake > 0.05 && !(game.settings && game.settings.shake === false)) {
        const s = game.shake * 0.85;
        cam.position.x += (Math.random() - 0.5) * s;
        cam.position.y += (Math.random() - 0.5) * s * 0.7;
        cam.position.z += (Math.random() - 0.5) * s;
      }
      cam.lookAt(look);
      cam.fov = U.damp(cam.fov, fov, 3.2, dt);
      cam.updateProjectionMatrix();
    }
  };

  LG.Renderer = Renderer;
})();
