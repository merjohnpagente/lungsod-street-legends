/* LUNGSOD — city generation, collision and top-down renderer for the world */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};
  const CFG = LG.CFG, U = LG.U;

  const ROOF_COLORS = ['#f0a35e', '#e76a5c', '#4ea3d8', '#7a6ee2', '#f3c64e', '#46b98d', '#df7eaa', '#d8d4cb', '#e88f4f', '#5cb6b2'];
  const WALL_COLORS = ['#f6d7a8', '#f2b8a0', '#b8dfe6', '#cfc7f2', '#f5e6a8', '#b9e6cf', '#f0c6d8', '#e3e1da'];
  const ACCENTS = ['#ff5a5f', '#18b6a4', '#ffcc33', '#6c5ce7', '#2e9bd6', '#ff8a3d', '#e84a8a'];

  function shade(hex, p) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (p >= 0) {
      r = Math.round(r + (255 - r) * p);
      g = Math.round(g + (255 - g) * p);
      b = Math.round(b + (255 - b) * p);
    } else {
      r = Math.round(r * (1 + p));
      g = Math.round(g * (1 + p));
      b = Math.round(b * (1 + p));
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  const World = {
    blocks: [],
    minimap: null,
    pois: {},
    collectibles: [],
    W: CFG.WORLD,

    init() {
      this.blocks = [];
      const SPECIAL = {
        '1,1': 'park',
        '7,7': 'park',
        '4,4': 'market',
        '2,2': 'building',
        '3,2': 'parking',
        '5,3': 'building',
        '3,5': 'building',
        '7,1': 'building',
        '1,5': 'building',
        '6,1': 'building',
        '6,4': 'airport',
        '3,3': 'building'
      };
      for (let by = 0; by < CFG.BLOCKS; by++) {
        for (let bx = 0; bx < CFG.BLOCKS; bx++) {
          const rng = U.mulberry32(9173 + bx * 131 + by * 977);
          let type = SPECIAL[bx + ',' + by];
          if (!type) {
            const r = rng();
            type = r < 0.08 ? 'park' : r < 0.17 ? 'parking' : r < 0.25 ? 'market' : 'building';
          }
          const x0 = bx * CFG.SPACING + 128;
          const y0 = by * CFG.SPACING + 128;
          const b = {
            bx, by, x0, y0, cx: x0 + 128, cy: y0 + 128, type,
            color: ROOF_COLORS[Math.floor(rng() * ROOF_COLORS.length)],
            wall: WALL_COLORS[Math.floor(rng() * WALL_COLORS.length)],
            accent: ACCENTS[Math.floor(rng() * ACCENTS.length)],
            variant: Math.floor(rng() * 4),
            seed: rng,
            rect: type === 'building' ? { x: x0 + 32, y: y0 + 32, w: 192, h: 192 } : null
          };
          b.trees = [];
          if (type === 'park') {
            const n = 5 + Math.floor(rng() * 3);
            for (let i = 0; i < n; i++) {
              let tx, ty, tries = 0;
              do {
                tx = x0 + 34 + rng() * 188;
                ty = y0 + 34 + rng() * 188;
                tries++;
              } while (tries < 12 && Math.abs(tx - (x0 + 128)) < 36 && Math.abs(ty - (y0 + 128)) < 36);
              b.trees.push({ x: tx, y: ty, r: 18 + rng() * 10 });
            }
          } else if (type === 'building') {
            if (rng() < 0.5) b.trees.push({ x: x0 + 16, y: y0 + 16, r: 14 });
            if (rng() < 0.4) b.trees.push({ x: x0 + 240, y: y0 + 240, r: 14 });
          }
          if (type === 'parking') {
            b.parked = [
              { x: x0 + 76, y: y0 + 78, a: 0, color: '#e76a5c' },
              { x: x0 + 178, y: y0 + 178, a: Math.PI, color: '#4ea3d8' },
              { x: x0 + 66, y: y0 + 194, a: -Math.PI / 2, color: '#ff5a5f', moto: true }
            ];
          }
          this.blocks.push(b);
        }
      }

      const sp = (bx, by, c) => this.safePoint(bx, by, c);
      this.pois = {
        lola: sp(2, 2, 0),
        customer: sp(5, 3, 2),
        pickup: sp(3, 5, 1),
        terminal: sp(7, 1, 2),
        balutStart: sp(1, 5, 3),
        balutEnd: sp(6, 1, 0),
        market: sp(4, 4, 0),
        fiesta: sp(7, 7, 2),
        hospital: sp(3, 3, 0),
        spawn: sp(2, 2, 1),
        airport: { x: 6 * CFG.SPACING + 128 + 128, y: 4 * CFG.SPACING + 128 + 150 },
        dock: { x: CFG.CITY + 92, y: 4 * CFG.SPACING + 64 }
      };

      const spots = [
        [1, 1, 1], [3, 2, 2], [6, 2, 0], [0, 4, 3], [2, 6, 0],
        [4, 5, 3], [8, 3, 2], [5, 7, 1], [7, 8, 0], [3, 8, 2]
      ];
      this.collectibles = spots.map((s, i) => {
        const p = sp(s[0], s[1], s[2]);
        return { id: i, x: p.x, y: p.y, taken: false };
      });
      this.buildMinimap();
    },

    safePoint(bx, by, corner) {
      const x0 = bx * CFG.SPACING + 128, y0 = by * CFG.SPACING + 128;
      const m = 17;
      if (corner === 0) return { x: x0 + m, y: y0 + m };
      if (corner === 1) return { x: x0 + 256 - m, y: y0 + m };
      if (corner === 2) return { x: x0 + 256 - m, y: y0 + 256 - m };
      return { x: x0 + m, y: y0 + 256 - m };
    },

    blockAt(bx, by) {
      if (bx < 0 || by < 0 || bx >= CFG.BLOCKS || by >= CFG.BLOCKS) return null;
      return this.blocks[bx + by * CFG.BLOCKS];
    },

    isRoad(x, y) {
      const mx = ((x % CFG.SPACING) + CFG.SPACING) % CFG.SPACING;
      const my = ((y % CFG.SPACING) + CFG.SPACING) % CFG.SPACING;
      return !(mx >= 128 && my >= 128);
    },

    roadCenter(ix) { return ix * CFG.SPACING + 64; },

    inOcean(x, y) {
      return x > CFG.CITY || y > CFG.CITY;
    },

    // Clamp a boat to the L-shaped sea around the east and south edges of the city.
    resolveBoat(x, y, r) {
      const C = CFG.CITY, W = CFG.WORLD, pad = 26 + r;
      const seaMin = C + 26 + r;
      let hit = false;
      // corner / outer bounds
      if (x < pad) { x = pad; hit = true; }
      if (y < pad) { y = pad; hit = true; }
      if (x > W - pad) { x = W - pad; hit = true; }
      if (y > W - pad) { y = W - pad; hit = true; }
      if (x < seaMin && y < seaMin) {
        // pushed back into the water from the city corner
        if (seaMin - x < seaMin - y) { x = seaMin; } else { y = seaMin; }
        hit = true;
      }
      return { x, y, hit };
    },

    // Push a circle out of buildings, water and city bounds. Pass true for boats/swimmers.
    resolveCircle(x, y, r, waterOK) {
      if (waterOK) return this.resolveBoat(x, y, r);
      const pad = 20 + r;
      const cityEdge = CFG.CITY - pad;
      let hit = false;
      if (x < pad) { x = pad; hit = true; }
      if (y < pad) { y = pad; hit = true; }
      if (x > cityEdge) { x = cityEdge; hit = true; }
      if (y > cityEdge) { y = cityEdge; hit = true; }
      const bx = Math.floor(x / CFG.SPACING);
      const by = Math.floor(y / CFG.SPACING);
      const b = this.blockAt(bx, by);
      if (b && b.rect) {
        const R = b.rect;
        if (U.circleRect(x, y, r, R.x, R.y, R.w, R.h)) {
          hit = true;
          const nx = U.clamp(x, R.x, R.x + R.w);
          const ny = U.clamp(y, R.y, R.y + R.h);
          let dx = x - nx, dy = y - ny;
          let d = Math.hypot(dx, dy);
          if (d < 0.001) {
            // centre is inside the building: push to closest edge
            const left = x - R.x, right = R.x + R.w - x, top = y - R.y, bottom = R.y + R.h - y;
            const m = Math.min(left, right, top, bottom);
            if (m === left) x = R.x - r;
            else if (m === right) x = R.x + R.w + r;
            else if (m === top) y = R.y - r;
            else y = R.y + R.h + r;
          } else {
            x = nx + (dx / d) * (r + 0.5);
            y = ny + (dy / d) * (r + 0.5);
          }
        }
      }
      return { x, y, hit };
    },

    hitsBuilding(x, y, r) {
      const bx = Math.floor(x / CFG.SPACING);
      const by = Math.floor(y / CFG.SPACING);
      const b = this.blockAt(bx, by);
      if (!b || !b.rect) return false;
      return U.circleRect(x, y, r, b.rect.x, b.rect.y, b.rect.w, b.rect.h);
    },

    // ---- drawing ---------------------------------------------------------
    draw(ctx, view) {
      const CITY = CFG.CITY;
      // ocean backdrop
      ctx.fillStyle = '#2b86c4';
      ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
      // wave streaks on the water
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let y = Math.floor(view.y0 / 130) * 130; y < view.y1; y += 130) {
        for (let x = Math.floor(view.x0 / 260) * 260; x < view.x1; x += 260) {
          const wx = x + (((y / 130) | 0) % 2) * 100, wy = y + 24;
          if (wx > CITY || wy > CITY) {
            ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 16, wy - 7, wx + 34, wy); ctx.stroke();
          }
        }
      }
      // asphalt city backdrop
      const cx0 = Math.max(view.x0, 0), cy0 = Math.max(view.y0, 0);
      const cx1 = Math.min(view.x1, CITY), cy1 = Math.min(view.y1, CITY);
      if (cx1 > cx0 && cy1 > cy0) {
        ctx.fillStyle = '#2c3245';
        ctx.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0);
        ctx.fillStyle = 'rgba(255,255,255,0.018)';
        const step = 96;
        for (let y = Math.floor(cy0 / step) * step; y < cy1; y += step) {
          ctx.fillRect(cx0, y, cx1 - cx0, 2);
        }
      }

      // blocks (sidewalk + contents)
      for (let by = 0; by < CFG.BLOCKS; by++) {
        for (let bx = 0; bx < CFG.BLOCKS; bx++) {
          const b = this.blocks[bx + by * CFG.BLOCKS];
          if (b.x0 + 270 < view.x0 || b.x0 - 20 > view.x1 || b.y0 + 270 < view.y0 || b.y0 - 20 > view.y1) continue;
          this.drawBlock(ctx, b);
        }
      }

      // road markings
      this.drawRoadMarkings(ctx, view);
    },

    drawBlock(ctx, b) {
      const x = b.x0, y = b.y0, s = 256;
      // curb / sidewalk shadow
      ctx.fillStyle = 'rgba(10, 14, 26, 0.30)';
      U.roundRect(ctx, x + 6, y + 8, s, s, 20); ctx.fill();
      // sidewalk slab
      ctx.fillStyle = '#ded2bc';
      U.roundRect(ctx, x, y, s, s, 18); ctx.fill();
      ctx.fillStyle = '#eee4d2';
      U.roundRect(ctx, x + 5, y + 5, s - 10, s - 10, 15); ctx.fill();
      // sidewalk seams
      ctx.strokeStyle = 'rgba(150,135,110,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 18); ctx.lineTo(x + s - 18, y + 18);
      ctx.moveTo(x + 18, y + s - 18); ctx.lineTo(x + s - 18, y + s - 18);
      ctx.moveTo(x + 18, y + 18); ctx.lineTo(x + 18, y + s - 18);
      ctx.moveTo(x + s - 18, y + 18); ctx.lineTo(x + s - 18, y + s - 18);
      ctx.stroke();

      if (b.type === 'building') this.drawBuilding(ctx, b);
      else if (b.type === 'park') this.drawPark(ctx, b);
      else if (b.type === 'parking') this.drawParking(ctx, b);
      else if (b.type === 'airport') this.drawAirport(ctx, b);
      else this.drawMarket(ctx, b);
    },

    drawAirport(ctx, b) {
      const x = b.x0, y = b.y0;
      ctx.fillStyle = '#59617a';
      U.roundRect(ctx, x + 8, y + 8, 240, 240, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(18,26,42,0.45)'; ctx.lineWidth = 3;
      U.roundRect(ctx, x + 8, y + 8, 240, 240, 14); ctx.stroke();
      // runway
      ctx.fillStyle = '#40475b';
      U.roundRect(ctx, x + 26, y + 74, 204, 108, 10); ctx.fill();
      ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 4;
      ctx.setLineDash([20, 16]);
      ctx.beginPath(); ctx.moveTo(x + 44, y + 128); ctx.lineTo(x + 212, y + 128); ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x + 40 + i * 42, y + 84, 20, 6);
        ctx.fillRect(x + 40 + i * 42, y + 166, 20, 6);
      }
      // little hangar
      ctx.fillStyle = '#f2c14e';
      U.roundRect(ctx, x + 34, y + 20, 88, 42, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(18,26,42,0.5)'; ctx.lineWidth = 2.5;
      U.roundRect(ctx, x + 34, y + 20, 88, 42, 8); ctx.stroke();
      ctx.fillStyle = '#2e9bd6';
      U.roundRect(ctx, x + 44, y + 30, 30, 22, 4); ctx.fill();
      U.roundRect(ctx, x + 82, y + 30, 30, 22, 4); ctx.fill();
      // windsock
      ctx.strokeStyle = '#d8d4cb'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + 196, y + 206); ctx.lineTo(x + 196, y + 54); ctx.stroke();
      ctx.fillStyle = '#ff5a5f';
      ctx.beginPath(); ctx.moveTo(x + 196, y + 56); ctx.lineTo(x + 232, y + 66); ctx.lineTo(x + 196, y + 78); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff6e5';
      ctx.font = '900 18px "Lilita One", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AIRPORT', x + 128, y + 216);
    },

    drawTree(ctx, x, y, r) {
      ctx.fillStyle = 'rgba(10,20,16,0.25)';
      ctx.beginPath(); ctx.ellipse(x + 5, y + 7, r * 1.02, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.beginPath(); ctx.arc(x, y, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2e8f50';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#43ab5f';
      ctx.beginPath(); ctx.arc(x - r * 0.22, y - r * 0.24, r * 0.68, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7bd67e';
      ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 0.42, r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(x - r * 0.45, y - r * 0.5, r * 0.1, 0, Math.PI * 2); ctx.fill();
    },

    drawLamp(ctx, x, y) {
      ctx.fillStyle = 'rgba(10,14,26,0.25)';
      ctx.beginPath(); ctx.ellipse(x + 4, y + 5, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a5468';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(x - 1, y - 1, 2.6, 0, Math.PI * 2); ctx.fill();
    },

    drawBuilding(ctx, b) {
      const R = b.rect, x = R.x, y = R.y, w = R.w, h = R.h;
      const col = b.color, accent = b.accent;
      // depth / wall side
      ctx.fillStyle = shade(col, -0.32);
      U.roundRect(ctx, x + 5, y + 12, w, h, 15); ctx.fill();
      ctx.fillStyle = b.wall;
      U.roundRect(ctx, x + 3, y + 8, w - 4, h - 2, 14); ctx.fill();
      // roof
      ctx.fillStyle = col;
      U.roundRect(ctx, x, y, w, h, 15); ctx.fill();
      ctx.strokeStyle = 'rgba(18,26,42,0.42)';
      ctx.lineWidth = 4;
      U.roundRect(ctx, x, y, w, h, 15); ctx.stroke();
      // inner roof
      ctx.fillStyle = shade(col, 0.16);
      U.roundRect(ctx, x + 14, y + 14, w - 28, h - 28, 11); ctx.fill();
      ctx.strokeStyle = shade(col, -0.16);
      ctx.lineWidth = 2.5;
      U.roundRect(ctx, x + 14, y + 14, w - 28, h - 28, 11); ctx.stroke();

      // variant details
      if (b.variant === 0) {
        // skylights
        for (let i = 0; i < 3; i++) {
          const sx = x + 34 + i * 46, sy = y + 30;
          ctx.fillStyle = 'rgba(12,20,38,0.25)';
          U.roundRect(ctx, sx + 2, sy + 3, 30, 20, 5); ctx.fill();
          ctx.fillStyle = '#9fdcf4';
          U.roundRect(ctx, sx, sy, 30, 20, 5); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          U.roundRect(ctx, sx + 4, sy + 4, 12, 5, 2.5); ctx.fill();
        }
      } else if (b.variant === 1) {
        // solar panels
        for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
          const sx = x + 30 + c * 46, sy = y + 32 + r * 42;
          ctx.fillStyle = '#2c4a7c';
          U.roundRect(ctx, sx, sy, 34, 30, 4); ctx.fill();
          ctx.strokeStyle = 'rgba(140,205,255,0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(sx + 17, sy + 2); ctx.lineTo(sx + 17, sy + 28); ctx.moveTo(sx + 2, sy + 15); ctx.lineTo(sx + 32, sy + 15); ctx.stroke();
        }
      } else if (b.variant === 2) {
        // rooftop garden
        ctx.fillStyle = '#66b95d';
        U.roundRect(ctx, x + 46, y + 42, 100, 76, 12); ctx.fill();
        ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 5;
        U.roundRect(ctx, x + 46, y + 42, 100, 76, 12); ctx.stroke();
        this.drawTree(ctx, x + 78, y + 78, 18);
        this.drawTree(ctx, x + 118, y + 86, 15);
        ctx.fillStyle = '#58b6e8';
        ctx.beginPath(); ctx.ellipse(x + 120, y + 64, 16, 9, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        // ribbed roof
        ctx.strokeStyle = shade(col, -0.14);
        ctx.lineWidth = 4;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(x + 32, y + 38 + i * 24);
          ctx.lineTo(x + w - 32, y + 38 + i * 24);
          ctx.stroke();
        }
      }

      // storefront awning along the bottom
      const ax = x + 22, ay = y + h - 34, aw = w - 44, ah = 18;
      ctx.fillStyle = 'rgba(10,14,26,0.25)';
      U.roundRect(ctx, ax + 2, ay + 4, aw, ah, 6); ctx.fill();
      const stripes = 8;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? accent : '#fff4dc';
        ctx.fillRect(ax + (aw / stripes) * i, ay, aw / stripes + 0.5, ah);
      }
      ctx.strokeStyle = 'rgba(18,26,42,0.45)';
      ctx.lineWidth = 2.5;
      U.roundRect(ctx, ax, ay, aw, ah, 6); ctx.stroke();

      // water tank + AC unit
      ctx.fillStyle = 'rgba(10,14,26,0.22)';
      ctx.beginPath(); ctx.arc(x + w - 40, y + 40, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cdd7e4';
      ctx.beginPath(); ctx.arc(x + w - 42, y + 37, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8b99ab'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x + w - 42, y + 37, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#a9b6c7';
      ctx.beginPath(); ctx.arc(x + w - 42, y + 37, 4.5, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#9aa7b8';
      U.roundRect(ctx, x + 22, y + 20, 18, 14, 4); ctx.fill();
      ctx.fillStyle = '#6d7a8c';
      ctx.beginPath(); ctx.arc(x + 31, y + 27, 4, 0, Math.PI * 2); ctx.fill();

      // trees on sidewalk corners
      if (b.trees && b.trees.length) for (const t of b.trees) this.drawTree(ctx, t.x, t.y, t.r);
      this.drawLamp(ctx, x + 22, y + 128);
      this.drawLamp(ctx, x + 234, y + 128);
    },

    drawPark(ctx, b) {
      const x = b.x0, y = b.y0;
      ctx.fillStyle = '#79c965';
      U.roundRect(ctx, x + 8, y + 8, 240, 240, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(36,92,54,0.45)'; ctx.lineWidth = 3;
      U.roundRect(ctx, x + 8, y + 8, 240, 240, 14); ctx.stroke();
      // lighter grass patches
      ctx.fillStyle = 'rgba(160,225,120,0.5)';
      ctx.beginPath(); ctx.ellipse(x + 80, y + 88, 48, 36, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 180, y + 190, 42, 30, 0, 0, Math.PI * 2); ctx.fill();
      // paths
      ctx.fillStyle = '#ecdab6';
      ctx.fillRect(x + 108, y + 14, 40, 228);
      ctx.fillRect(x + 14, y + 108, 228, 40);
      ctx.strokeStyle = 'rgba(150,120,80,0.35)'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 108, y + 14, 40, 228);
      ctx.strokeRect(x + 14, y + 108, 228, 40);
      // little fountain at the crossing
      ctx.fillStyle = '#c9b98f';
      ctx.beginPath(); ctx.arc(x + 128, y + 128, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5cc0ee';
      ctx.beginPath(); ctx.arc(x + 128, y + 128, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(x + 122, y + 121, 7, 0, Math.PI * 2); ctx.fill();
      for (const t of b.trees) this.drawTree(ctx, t.x, t.y, t.r);
      // flowers
      const rng = b.seed;
      for (let i = 0; i < 14; i++) {
        const fx = x + 24 + rng() * 208, fy = y + 24 + rng() * 208;
        if (Math.abs(fx - (x + 128)) < 24 || Math.abs(fy - (y + 128)) < 24) continue;
        ctx.fillStyle = i % 2 ? '#ffe066' : '#ff8fb2';
        ctx.beginPath(); ctx.arc(fx, fy, 3, 0, Math.PI * 2); ctx.fill();
      }
    },

    drawParking(ctx, b) {
      const x = b.x0, y = b.y0;
      ctx.fillStyle = '#4a5268';
      U.roundRect(ctx, x + 10, y + 10, 236, 236, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const px = x + 52 + i * 60;
        ctx.beginPath();
        ctx.moveTo(px, y + 30); ctx.lineTo(px, y + 100);
        ctx.moveTo(px, y + 156); ctx.lineTo(px, y + 226);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x + 52, y + 30); ctx.lineTo(x + 172, y + 30);
      ctx.moveTo(x + 52, y + 100); ctx.lineTo(x + 172, y + 100);
      ctx.moveTo(x + 52, y + 156); ctx.lineTo(x + 172, y + 156);
      ctx.moveTo(x + 52, y + 226); ctx.lineTo(x + 172, y + 226);
      ctx.stroke();
      // little booth
      ctx.fillStyle = '#f2c14e';
      U.roundRect(ctx, x + 182, y + 30, 42, 42, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(18,26,42,0.45)'; ctx.lineWidth = 2.5;
      U.roundRect(ctx, x + 182, y + 30, 42, 42, 8); ctx.stroke();
      ctx.fillStyle = '#2e9bd6';
      ctx.fillRect(x + 190, y + 40, 26, 10);
    },

    drawMarket(ctx, b) {
      const x = b.x0, y = b.y0;
      ctx.fillStyle = '#f0d7a4';
      U.roundRect(ctx, x + 8, y + 8, 240, 240, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(160,120,60,0.35)'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(x + 8, y + 8 + i * 60); ctx.lineTo(x + 248, y + 8 + i * 60);
        ctx.moveTo(x + 8 + i * 60, y + 8); ctx.lineTo(x + 8 + i * 60, y + 248); ctx.stroke();
      }
      // central plaza
      ctx.fillStyle = '#d9b77a';
      U.roundRect(ctx, x + 90, y + 90, 76, 76, 14); ctx.fill();
      // four colorful stalls
      const stalls = [
        [x + 34, y + 38, '#ff5a5f'], [x + 162, y + 38, '#18b6a4'],
        [x + 34, y + 162, '#6c5ce7'], [x + 162, y + 162, '#f3a52f']
      ];
      for (const st of stalls) {
        const sx = st[0], sy = st[1], c = st[2];
        ctx.fillStyle = 'rgba(20,20,30,0.22)';
        U.roundRect(ctx, sx + 4, sy + 6, 60, 56, 8); ctx.fill();
        ctx.fillStyle = '#fff4dc';
        U.roundRect(ctx, sx, sy, 60, 56, 8); ctx.fill();
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i % 2 ? c : '#fff4dc';
          ctx.fillRect(sx + 5 + i * 10, sy + 4, 10, 22);
        }
        ctx.strokeStyle = 'rgba(18,26,42,0.45)'; ctx.lineWidth = 2.5;
        U.roundRect(ctx, sx, sy, 60, 56, 8); ctx.stroke();
        ctx.fillStyle = '#c98a4c';
        U.roundRect(ctx, sx + 10, sy + 34, 16, 14, 3); ctx.fill();
        U.roundRect(ctx, sx + 34, sy + 36, 16, 12, 3); ctx.fill();
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(sx + 46, sy + 40, 5, 0, Math.PI * 2); ctx.fill();
      }
      // crates & fruit dots
      const rng = b.seed;
      for (let i = 0; i < 10; i++) {
        const fx = x + 100 + rng() * 56, fy = y + 100 + rng() * 56;
        ctx.fillStyle = ['#ffcc33', '#ff7a59', '#7ad66f'][i % 3];
        ctx.beginPath(); ctx.arc(fx, fy, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    },

    drawRoadMarkings(ctx, view) {
      const R = CFG.SPACING;
      const dash = [18, 16];
      ctx.lineCap = 'round';

      // lane dashes on vertical roads
      for (let ix = 0; ix <= CFG.BLOCKS; ix++) {
        const cx = ix * R + 64;
        if (cx < view.x0 - 20 || cx > view.x1 + 20) continue;
        for (let iy = 0; iy < CFG.BLOCKS; iy++) {
          const y1 = iy * R + 64 + 74, y2 = (iy + 1) * R + 64 - 74;
          if (y2 < view.y0 || y1 > view.y1) continue;
          ctx.strokeStyle = 'rgba(255,221,120,0.55)';
          ctx.lineWidth = 4;
          ctx.setLineDash(dash);
          ctx.beginPath(); ctx.moveTo(cx, y1); ctx.lineTo(cx, y2); ctx.stroke();
        }
      }
      // lane dashes on horizontal roads
      for (let iy = 0; iy <= CFG.BLOCKS; iy++) {
        const cy = iy * R + 64;
        if (cy < view.y0 - 20 || cy > view.y1 + 20) continue;
        for (let ix = 0; ix < CFG.BLOCKS; ix++) {
          const x1 = ix * R + 64 + 74, x2 = (ix + 1) * R + 64 - 74;
          if (x2 < view.x0 || x1 > view.x1) continue;
          ctx.strokeStyle = 'rgba(255,221,120,0.55)';
          ctx.lineWidth = 4;
          ctx.setLineDash(dash);
          ctx.beginPath(); ctx.moveTo(x1, cy); ctx.lineTo(x2, cy); ctx.stroke();
        }
      }
      ctx.setLineDash([]);

      // crosswalks at visible intersections
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      for (let iy = 0; iy <= CFG.BLOCKS; iy++) {
        const cy = iy * R + 64;
        if (cy < view.y0 - 120 || cy > view.y1 + 120) continue;
        for (let ix = 0; ix <= CFG.BLOCKS; ix++) {
          const cx = ix * R + 64;
          if (cx < view.x0 - 120 || cx > view.x1 + 120) continue;
          // north & south stripes (bars run left-right, stacked)
          for (let i = 0; i < 5; i++) {
            const off = -42 + i * 20;
            ctx.fillRect(cx + off, cy - 92, 12, 26);
            ctx.fillRect(cx + off, cy + 66, 12, 26);
            ctx.fillRect(cx - 92, cy + off, 26, 12);
            ctx.fillRect(cx + 66, cy + off, 26, 12);
          }
        }
      }
    },

    // ---- minimap ---------------------------------------------------------
    buildMinimap() {
      const S = 360;
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const g = c.getContext('2d');
      g.fillStyle = '#2f86c4';
      g.fillRect(0, 0, S, S);
      const s = S / this.W;
      g.fillStyle = '#252b3b';
      g.fillRect(0, 0, CFG.CITY * s, CFG.CITY * s);
      for (const b of this.blocks) {
        g.fillStyle = '#d8ccb6';
        U.roundRect(g, b.x0 * s, b.y0 * s, 256 * s, 256 * s, 3 * s); g.fill();
        if (b.type === 'building') {
          g.fillStyle = b.color;
          U.roundRect(g, (b.x0 + 32) * s, (b.y0 + 32) * s, 192 * s, 192 * s, 2 * s); g.fill();
        } else if (b.type === 'park') {
          g.fillStyle = '#66b95d';
          U.roundRect(g, (b.x0 + 12) * s, (b.y0 + 12) * s, 232 * s, 232 * s, 3 * s); g.fill();
        } else if (b.type === 'market') {
          g.fillStyle = '#e6bf78';
          U.roundRect(g, (b.x0 + 12) * s, (b.y0 + 12) * s, 232 * s, 232 * s, 3 * s); g.fill();
        } else if (b.type === 'airport') {
          g.fillStyle = '#7f879c';
          U.roundRect(g, (b.x0 + 12) * s, (b.y0 + 12) * s, 232 * s, 232 * s, 3 * s); g.fill();
        } else {
          g.fillStyle = '#4a5268';
          U.roundRect(g, (b.x0 + 12) * s, (b.y0 + 12) * s, 232 * s, 232 * s, 3 * s); g.fill();
        }
      }
      this.minimap = c;
    },

    // GTA-style radar: a zoomed slice of the world centered on the player,
    // rotated so "up" is always the direction the player faces.
    drawMinimap(ctx, size, cam, player, entities, missionTarget, time) {
      if (!this.minimap) return;
      const S = this.W;
      const c = player.car;
      const px = c ? c.x : player.x, py = c ? c.y : player.y;
      const ang = c ? c.angle : player.angle;
      const half = size / 2;
      // world units visible across the radar (follows the old camera hint,
      // clamped so the radar stays useful on both phones and desktop)
      const viewW = U.clamp((cam.w || 900) / (cam.zoom || 1) * 0.85, 620, 1500);
      const scale = size / viewW;
      const rot = -ang - Math.PI / 2;
      const ca = Math.cos(rot), sa = Math.sin(rot);
      const toRadar = (x, y) => {
        const dx = x - px, dy = y - py;
        return [half + (dx * ca - dy * sa) * scale, half + (dx * sa + dy * ca) * scale];
      };

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, size, size); ctx.clip();
      ctx.fillStyle = '#2f86c4'; ctx.fillRect(0, 0, size, size);
      // world image, rotated around the player
      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(rot);
      const k = this.minimap.width / S; // source px per world unit
      ctx.scale(scale / k, scale / k);
      ctx.drawImage(this.minimap, -px * k, -py * k);
      ctx.restore();

      // soft vignette so blips read over busy streets
      const vg = ctx.createRadialGradient(half, half, half * 0.45, half, half, half * 1.05);
      vg.addColorStop(0, 'rgba(4,8,12,0)');
      vg.addColorStop(1, 'rgba(4,8,12,0.5)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, size, size);

      // police / threats
      if (entities) {
        for (const p of entities) {
          if (p.kind !== 'police') continue;
          const [x, y] = toRadar(p.x, p.y);
          if (x < 4 || y < 4 || x > size - 4 || y > size - 4) continue;
          ctx.fillStyle = (Math.floor(time * 8) % 2) ? '#ff4d5a' : '#4da3ff';
          ctx.strokeStyle = '#0a0c0b'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        for (const e of (entities.enemies || [])) {
          if (e.hp <= 0) continue;
          const [x, y] = toRadar(e.x, e.y);
          if (x < 4 || y < 4 || x > size - 4 || y > size - 4) continue;
          ctx.fillStyle = '#ff5a5f'; ctx.strokeStyle = '#0a0c0b'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(x, y, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }

      // mission target: clamped to the rim with a pointer when out of range
      if (missionTarget) {
        let [x, y] = toRadar(missionTarget.x, missionTarget.y);
        const dx = x - half, dy = y - half, d = Math.hypot(dx, dy);
        const rim = half - 9;
        const out = d > rim;
        if (out && d > 0) { x = half + dx / d * rim; y = half + dy / d * rim; }
        const pulse = 1 + Math.sin(time * 5) * 0.18;
        ctx.save();
        ctx.translate(x, y);
        if (out) ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2);
        ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#0a0c0b'; ctx.lineWidth = 2;
        ctx.beginPath();
        if (out) { ctx.moveTo(0, -8); ctx.lineTo(6, 4); ctx.lineTo(-6, 4); }
        else { ctx.moveTo(0, -7.5 * pulse); ctx.lineTo(6.4 * pulse, 0); ctx.lineTo(0, 7.5 * pulse); ctx.lineTo(-6.4 * pulse, 0); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // player arrow, always centered pointing up
      ctx.save();
      ctx.translate(half, half);
      ctx.fillStyle = '#fff6df'; ctx.strokeStyle = '#182232'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -7.4); ctx.lineTo(5.4, 6); ctx.lineTo(0, 3.1); ctx.lineTo(-5.4, 6); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
  };

  LG.World = World;
})();
