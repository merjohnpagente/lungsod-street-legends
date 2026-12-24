/* LUNGSOD — shared constants & tiny helpers */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};

  const TILE = 64;
  const SPACING = 384;      // one block + one road width (6 tiles)
  const ROAD = 128;         // road width in px (2 tiles)
  const GRID = 56;          // tiles per side (roads at 54/55 close the loop)
  const BLOCKS = 9;         // 9 x 9 city blocks
  const CITY = BLOCKS * SPACING; // 3584 — edge of the street grid
  const OCEAN = 768;        // open water along the east & south sides
  const WORLD = CITY + OCEAN;
  const LANE = 32;          // lane offset from road centre line
  const SAVE_KEY = 'lungsod.save.v1';

  const CFG = { TILE, SPACING, ROAD, GRID, CITY, OCEAN, WORLD, BLOCKS, LANE, SAVE_KEY };

  const U = {
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    damp(a, b, k, dt) { return a + (b - a) * (1 - Math.exp(-k * dt)); },
    dist(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); },
    dist2(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; },
    angleDelta(from, to) {
      let d = (to - from) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    },
    angleLerp(a, b, t) { return a + U.angleDelta(a, b) * t; },
    approachAngle(a, target, step) {
      const d = U.angleDelta(a, target);
      if (Math.abs(d) <= step) return target;
      return a + Math.sign(d) * step;
    },
    mulberry32(seed) {
      let s = seed >>> 0;
      return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    pick(arr, rnd) { return arr[Math.floor((rnd ? rnd() : Math.random()) * arr.length)]; },
    formatPeso(n) { return '₱' + Math.round(n).toLocaleString('en-US'); },
    nowMs() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); },
    roundRect(ctx, x, y, w, h, r) {
      r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    },
    circleRect(cx, cy, cr, rx, ry, rw, rh) {
      const nx = U.clamp(cx, rx, rx + rw);
      const ny = U.clamp(cy, ry, ry + rh);
      const dx = cx - nx, dy = cy - ny;
      return dx * dx + dy * dy < cr * cr;
    }
  };

  LG.CFG = CFG;
  LG.U = U;
})();
