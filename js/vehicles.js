/* LUNGSOD — vehicles: arcade driving, traffic AI, police pursuit and car art */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};
  const CFG = LG.CFG, U = LG.U, World = LG.World;

  const SPECS = {
    sedan:   { len: 42, wid: 24, radius: 17, maxSpeed: 300, accel: 235, turn: 3.0, hp: 100 },
    hatch:   { len: 37, wid: 23, radius: 16, maxSpeed: 290, accel: 245, turn: 3.25, hp: 85 },
    taxi:    { len: 42, wid: 24, radius: 17, maxSpeed: 300, accel: 235, turn: 3.05, hp: 95 },
    van:     { len: 48, wid: 26, radius: 20, maxSpeed: 255, accel: 195, turn: 2.55, hp: 130 },
    jeepney: { len: 58, wid: 27, radius: 23, maxSpeed: 255, accel: 205, turn: 2.45, hp: 150 },
    sports:  { len: 47, wid: 23, radius: 18, maxSpeed: 365, accel: 300, turn: 3.45, hp: 85 },
    police:  { len: 45, wid: 24, radius: 18, maxSpeed: 330, accel: 270, turn: 3.35, hp: 120 },
    motorcycle: { len: 30, wid: 11, radius: 12, maxSpeed: 335, accel: 320, turn: 4.1, hp: 55 },
    plane:   { len: 104, wid: 88, radius: 38, maxSpeed: 500, accel: 175, turn: 1.25, hp: 190 },
    boat:    { len: 78, wid: 32, radius: 27, maxSpeed: 300, accel: 190, turn: 1.9, hp: 140 }
  };
  const TRAFFIC_COLORS = ['#e76a5c', '#4ea3d8', '#f3c64e', '#46b98d', '#df7eaa', '#f0a35e', '#7a6ee2', '#d8d4cb', '#5cb6b2', '#ff8a3d'];
  const TRAFFIC_TYPES = ['sedan', 'sedan', 'hatch', 'hatch', 'taxi', 'van', 'jeepney', 'jeepney', 'sports'];

  const Vehicles = {
    list: [],
    traffic: [],
    police: [],
    parked: [],
    player: null,
    trafficTarget: 15,

    reset() {
      this.list = [];
      this.traffic = [];
      this.police = [];
      this.parked = [];
      this.player = null;
    },

    init() {
      this.reset();
      // parked cars in parking-lot blocks
      for (const b of World.blocks) {
        if (b.type !== 'parking' || !b.parked) continue;
        for (let i = 0; i < b.parked.length; i++) {
          const p = b.parked[i];
          const specialStarter = (b.bx === 3 && b.by === 2 && i === 0);
          const type = p.moto ? 'motorcycle' : specialStarter ? 'sports' : (i === 0 ? 'sedan' : 'hatch');
          const color = p.moto ? '#ff5a5f' : specialStarter ? '#ffcc33' : (i === 0 ? p.color : '#46b98d');
          const car = this.makeCar('parked', type, color, p.x, p.y, p.a);
          this.list.push(car);
          this.parked.push(car);
        }
      }
      // The city's rideable plane at the airport.
      const ap = World.pois.airport;
      const plane = this.makeCar('parked', 'plane', '#f3f6fb', ap.x - 12, ap.y, 0);
      plane.alt = 0;
      this.list.push(plane);
      this.parked.push(plane);
      // The barko moored along the east harbor road.
      const dock = World.pois.dock;
      const boat = this.makeCar('parked', 'boat', '#ff8a3d', dock.x, dock.y, -Math.PI / 2);
      this.list.push(boat);
      this.parked.push(boat);
      // ambient traffic
      for (let i = 0; i < this.trafficTarget; i++) this.spawnTraffic();
    },

    makeCar(kind, type, color, x, y, angle) {
      const spec = SPECS[type] || SPECS.sedan;
      return {
        kind, type, color, spec,
        x, y, angle,
        speed: 0,
        steer: 0,
        hp: spec.hp, maxHp: spec.hp,
        radius: spec.radius,
        length: spec.len, width: spec.wid,
        occupied: kind === 'traffic',
        dir: { x: 1, y: 0 },
        ix: 0, iy: 0,
        node: null, target: null,
        aiSpeed: 105,
        nitroTime: 0, nitroCd: 0,
        hitCd: 0, shootCd: 0,
        avoidTimer: 0, avoidSign: 1,
        sirenPhase: Math.random() * 6,
        smokeT: 0,
        wobble: Math.random() * 6.28,
        alt: 0
      };
    },

    lanePoint(ix, iy, dx, dy) {
      // right-hand traffic lane: offset 32px to the right of travel direction
      return {
        x: ix * CFG.SPACING + 64 + (-dy) * CFG.LANE,
        y: iy * CFG.SPACING + 64 + dx * CFG.LANE
      };
    },

    chooseDirection(car) {
      const ix = car.ix, iy = car.iy;
      const d = car.dir;
      const cands = [
        { dx: d.x, dy: d.y, w: 0.56 },
        { dx: -d.y, dy: d.x, w: 0.24 },
        { dx: d.y, dy: -d.x, w: 0.20 }
      ].filter(c => ix + c.dx >= 0 && ix + c.dx <= CFG.BLOCKS && iy + c.dy >= 0 && iy + c.dy <= CFG.BLOCKS);
      if (!cands.length) return null;
      let sum = 0; for (const c of cands) sum += c.w;
      let r = Math.random() * sum;
      let pick = cands[0];
      for (const c of cands) { r -= c.w; if (r <= 0) { pick = c; break; } }
      return pick;
    },

    setupTrafficCar(car) {
      for (let tries = 0; tries < 40; tries++) {
        const ix = Math.floor(Math.random() * (CFG.BLOCKS + 1));
        const iy = Math.floor(Math.random() * (CFG.BLOCKS + 1));
        const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
        const d = dirs[Math.floor(Math.random() * dirs.length)];
        if (ix + d.x < 0 || ix + d.x > CFG.BLOCKS || iy + d.y < 0 || iy + d.y > CFG.BLOCKS) continue;
        const p = this.lanePoint(ix, iy, d.x, d.y);
        if (this._avoidX !== undefined && U.dist(p.x, p.y, this._avoidX, this._avoidY) < 420) continue;
        car.ix = ix; car.iy = iy; car.dir = { x: d.x, y: d.y };
        car.x = p.x; car.y = p.y;
        car.angle = Math.atan2(d.y, d.x);
        car.node = { ix: ix + d.x, iy: iy + d.y };
        const tp = this.lanePoint(car.node.ix, car.node.iy, d.x, d.y);
        car.target = { x: tp.x, y: tp.y };
        car.speed = car.aiSpeed;
        return true;
      }
      return false;
    },

    spawnTraffic(avoidX, avoidY) {
      if (avoidX !== undefined) { this._avoidX = avoidX; this._avoidY = avoidY; } else { this._avoidX = undefined; }
      const type = U.pick(TRAFFIC_TYPES);
      const color = U.pick(TRAFFIC_COLORS);
      const car = this.makeCar('traffic', type, color, 0, 0, 0);
      car.aiSpeed = 92 + Math.random() * 42 + (type === 'sports' ? 28 : 0);
      if (!this.setupTrafficCar(car)) return null;
      this._avoidX = undefined;
      this.list.push(car);
      this.traffic.push(car);
      return car;
    },

    spawnPolice(player, minDist) {
      let best = null;
      for (let tries = 0; tries < 30; tries++) {
        const ix = Math.floor(Math.random() * (CFG.BLOCKS + 1));
        const iy = Math.floor(Math.random() * (CFG.BLOCKS + 1));
        const p = this.lanePoint(ix, iy, 1, 0);
        const dd = U.dist(p.x, p.y, player.x, player.y);
        if (dd < (minDist || 560) || dd > 1400) continue;
        best = p;
        if (dd > 700) break;
      }
      if (!best) {
        const ix = Math.floor(Math.random() * (CFG.BLOCKS + 1));
        const iy = Math.floor(Math.random() * (CFG.BLOCKS + 1));
        best = this.lanePoint(ix, iy, 1, 0);
      }
      const car = this.makeCar('police', 'police', '#f5f8ff', best.x, best.y, Math.atan2(player.y - best.y, player.x - best.x));
      car.aiSpeed = 210;
      this.list.push(car);
      this.police.push(car);
      return car;
    },

    remove(car) {
      let i = this.list.indexOf(car); if (i >= 0) this.list.splice(i, 1);
      i = this.traffic.indexOf(car); if (i >= 0) this.traffic.splice(i, 1);
      i = this.police.indexOf(car); if (i >= 0) this.police.splice(i, 1);
      i = this.parked.indexOf(car); if (i >= 0) this.parked.splice(i, 1);
      if (this.player === car) this.player = null;
    },

    nearestCar(x, y, maxDist) {
      let best = null, bd = maxDist || 88;
      for (const c of this.list) {
        if (c.kind === 'police' && c.hp <= 0) continue;
        const d = U.dist(x, y, c.x, c.y);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    },

    // ---- updates ----------------------------------------------------------
    update(game, dt) {
      // traffic AI
      for (const car of this.traffic) {
        this.updateTrafficCar(car, dt);
      }
      // police pursuit
      for (const car of this.police) {
        this.updatePoliceCar(game, car, dt);
      }
    },

    updateTrafficCar(car, dt) {
      if (!car.target) { this.setupTrafficCar(car); return; }
      const tx = car.target.x, ty = car.target.y;
      const dx = tx - car.x, dy = ty - car.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) {
        car.ix = car.node.ix; car.iy = car.node.iy;
        const pick = this.chooseDirection(car);
        if (!pick) { this.setupTrafficCar(car); return; }
        car.dir = { x: pick.dx, y: pick.dy };
        car.node = { ix: car.ix + pick.dx, iy: car.iy + pick.dy };
        const np = this.lanePoint(car.node.ix, car.node.iy, pick.dx, pick.dy);
        car.target = { x: np.x, y: np.y };
        return;
      }
      const desired = Math.atan2(dy, dx);
      car.angle = U.approachAngle(car.angle, desired, 2.6 * dt);
      car.speed = U.damp(car.speed, car.aiSpeed, 1.4, dt);
      let nx = car.x + Math.cos(car.angle) * car.speed * dt;
      let ny = car.y + Math.sin(car.angle) * car.speed * dt;
      const res = World.resolveCircle(nx, ny, car.radius);
      if (res.hit) { car.speed *= 0.5; }
      car.x = res.x; car.y = res.y;
    },

    updatePoliceCar(game, car, dt) {
      const tgt = game.player.car || game.player;
      const dx = tgt.x - car.x, dy = tgt.y - car.y;
      const d = Math.hypot(dx, dy);
      if (car.avoidTimer > 0) car.avoidTimer -= dt;
      let desired = Math.atan2(dy, dx);
      if (car.avoidTimer > 0) desired += car.avoidSign * 1.15;
      car.angle = U.approachAngle(car.angle, desired, 3.4 * dt);
      const targetSpeed = (game.wanted >= 3 ? 240 : 205) * (car.hp < car.maxHp * 0.4 ? 0.85 : 1);
      car.speed = U.damp(car.speed, d < 70 ? targetSpeed * 0.75 : targetSpeed, 2.2, dt);
      let nx = car.x + Math.cos(car.angle) * car.speed * dt;
      let ny = car.y + Math.sin(car.angle) * car.speed * dt;
      const res = World.resolveCircle(nx, ny, car.radius);
      if (res.hit) {
        if (car.avoidTimer <= 0) {
          car.avoidTimer = 0.8 + Math.random() * 0.5;
          car.avoidSign = Math.random() < 0.5 ? -1 : 1;
        }
        car.speed *= 0.62;
      }
      car.x = res.x; car.y = res.y;
      car.sirenPhase += dt * 9;
    },

    updatePlayerCar(game, dt, input) {
      const car = this.player;
      if (!car) return;
      car.hitCd = Math.max(0, car.hitCd - dt);
      car.nitroCd = Math.max(0, car.nitroCd - dt);
      if (car.nitroTime > 0) car.nitroTime -= dt;

      const throttle = -input.y;
      const steerInput = input.x;
      car.steer = U.damp(car.steer, U.clamp(steerInput, -1, 1), 11, dt);

      const nitro = car.nitroTime > 0;
      const maxForward = car.spec.maxSpeed * (nitro ? 1.34 : 1);
      const accel = car.spec.accel * (nitro ? 1.65 : 1);

      if (throttle > 0.08) {
        car.speed += accel * throttle * dt;
      } else if (throttle < -0.08) {
        if (car.speed > 20) car.speed += accel * 1.25 * throttle * dt; // brake
        else car.speed += accel * 0.72 * throttle * dt;                // reverse
      } else {
        car.speed = U.damp(car.speed, 0, 1.5, dt);
      }
      car.speed *= Math.exp(-0.22 * dt);
      car.speed = U.clamp(car.speed, -car.spec.maxSpeed * 0.42, maxForward);

      const speedFactor = U.clamp(Math.abs(car.speed) / 130, 0, 1);
      const dirSign = car.speed >= 0 ? 1 : -1;
      // Planes bank gently and turn a little even at take-off speed.
      const turnScale = car.type === 'plane' ? (0.45 + 0.55 * speedFactor) : speedFactor;
      car.angle += car.steer * car.spec.turn * turnScale * dirSign * dt;

      let flying = false;
      if (car.type === 'plane') {
        const wasFlying = car.alt > 14;
        const wantLift = Math.abs(car.speed) > 138 && throttle > 0.05;
        const targetAlt = wantLift ? 125 : 0;
        car.alt = U.damp(car.alt, targetAlt, wantLift ? 0.9 : 0.7, dt);
        if (car.alt < 0.4) car.alt = 0;
        flying = car.alt > 14;
        if (flying && !wasFlying && car.alt > 22) {
          if (game.onPlaneTakeoff) game.onPlaneTakeoff();
        }
      }

      const nx = car.x + Math.cos(car.angle) * car.speed * dt;
      const ny = car.y + Math.sin(car.angle) * car.speed * dt;
      let res;
      if (flying) {
        const pad = 70;
        res = {
          x: U.clamp(nx, pad, CFG.WORLD - pad),
          y: U.clamp(ny, pad, CFG.WORLD - pad),
          hit: false
        };
      } else if (car.type === 'boat') {
        res = World.resolveCircle(nx, ny, car.radius, true);
        if (res.hit && Math.abs(car.speed) > 80 && car.hitCd <= 0) {
          car.hitCd = 0.35;
          LG.Sound.play('crash');
          game.shake = Math.max(game.shake, 4);
          game.dust(car.x, car.y);
        }
      } else {
        res = World.resolveCircle(nx, ny, car.radius);
      }
      if (res.hit) {
        if (Math.abs(car.speed) > 75 && car.hitCd <= 0) {
          car.hitCd = 0.28;
          LG.Sound.play('crash');
          game.shake = Math.max(game.shake, Math.min(10, Math.abs(car.speed) * 0.028));
          game.sparks(car.x + Math.cos(car.angle) * 16, car.y + Math.sin(car.angle) * 16, 7);
        }
        car.speed *= -0.26;
      }
      car.x = res.x; car.y = res.y;

      // sync player
      const p = game.player;
      p.x = car.x; p.y = car.y; p.angle = car.angle;
      p.vx = Math.cos(car.angle) * car.speed;
      p.vy = Math.sin(car.angle) * car.speed;

      // tyre dust while drifting / wake while boating
      car.smokeT -= dt;
      if (car.type === 'boat') {
        if (car.smokeT <= 0 && Math.abs(car.speed) > 70) {
          car.smokeT = 0.06;
          game.dust(car.x - Math.cos(car.angle) * 30, car.y - Math.sin(car.angle) * 30);
        }
      } else if (!flying) {
        if (car.smokeT <= 0 && Math.abs(car.speed) > 150 && Math.abs(car.steer) > 0.55) {
          car.smokeT = 0.08;
          game.dust(car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18);
        }
      }
      if (car.hp < car.maxHp * 0.32) {
        if (Math.random() < dt * 8) {
          game.smoke(car.x + (Math.random() - 0.5) * 14, car.y - 6 + (flying ? car.alt * 0.25 : 0));
        }
      }
    },

    // Separate player / police / traffic cars so nobody overlaps.
    resolveCollisions(game) {
      const pc = this.player;
      if (!pc) return;
      if (pc.type === 'boat' || pc.alt > 18) return;
      for (const c of this.list) {
        if (c === pc) continue;
        if (c.type === 'boat' || c.type === 'plane' || c.alt > 18) continue;
        if (Math.abs(c.x - pc.x) > 100 || Math.abs(c.y - pc.y) > 100) continue;
        const minD = pc.radius + c.radius;
        const dx = c.x - pc.x, dy = c.y - pc.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minD) {
          const push = (minD - d) * 0.5;
          const nx = dx / d, ny = dy / d;
          pc.x -= nx * push; pc.y -= ny * push;
          if (c.kind !== 'parked') { c.x += nx * push; c.y += ny * push; }
          if (pc.hitCd <= 0) {
            pc.hitCd = 0.32;
            const impact = Math.min(1, Math.abs(pc.speed) / 240);
            if (impact > 0.2) {
              LG.Sound.play('crash');
              game.shake = Math.max(game.shake, 4 + 6 * impact);
              game.sparks((pc.x + c.x) / 2, (pc.y + c.y) / 2, 6);
            }
            pc.speed *= 0.6;
            if (c.kind === 'police') c.hp -= 6;
          }
          game.player.x = pc.x; game.player.y = pc.y;
        }
      }
    },

    // ---- rendering --------------------------------------------------------
    draw(ctx, view, time) {
      // parked & traffic first, player vehicle last
      for (const c of this.list) {
        if (c === this.player) continue;
        if (c.x < view.x0 - 80 || c.x > view.x1 + 80 || c.y < view.y0 - 80 || c.y > view.y1 + 80) continue;
        this.drawCar(ctx, c, time);
      }
      if (this.player) this.drawCar(ctx, this.player, time);
    },

    drawCar(ctx, car, time) {
      const L = car.length, W = car.width;
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);

      if (car.type === 'motorcycle') {
        const L = car.length, W = car.width;
        ctx.fillStyle = 'rgba(8,11,22,0.28)';
        ctx.beginPath(); ctx.ellipse(3, 5, L * 0.55, W * 0.9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1a1f2c';
        U.roundRect(ctx, -L / 2, -4, 10, 8, 3); ctx.fill();
        U.roundRect(ctx, L / 2 - 10, -4, 10, 8, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(15,22,36,0.75)'; ctx.lineWidth = 2.2;
        ctx.fillStyle = car.color;
        U.roundRect(ctx, -L * 0.36, -W / 2 - 1, L * 0.72, W + 2, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#22344d';
        U.roundRect(ctx, -L * 0.12, -W / 2, L * 0.3, W, 4); ctx.fill();
        ctx.fillStyle = '#2b2320';
        ctx.beginPath(); ctx.arc(-L * 0.08, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff5a5f';
        ctx.beginPath(); ctx.arc(-L * 0.08, 0, 4.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return;
      }
      if (car.type === 'boat') {
        const L = car.length, W = car.width;
        ctx.fillStyle = 'rgba(255,255,255,0.38)';
        ctx.beginPath(); ctx.ellipse(-L * 0.5, 0, 10, W * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(8,11,22,0.22)';
        ctx.beginPath(); ctx.ellipse(4, 7, L * 0.55, W * 0.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(L * 0.56, 0); ctx.lineTo(L * 0.22, -W * 0.54); ctx.lineTo(-L * 0.42, -W * 0.48);
        ctx.lineTo(-L * 0.5, 0); ctx.lineTo(-L * 0.42, W * 0.48); ctx.lineTo(L * 0.22, W * 0.54);
        ctx.closePath();
        ctx.fillStyle = car.color; ctx.fill();
        ctx.strokeStyle = 'rgba(15,22,36,0.78)'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#fff6e5';
        U.roundRect(ctx, -L * 0.3, -W * 0.34, L * 0.42, W * 0.68, 7); ctx.fill();
        ctx.fillStyle = '#2e9bd6';
        U.roundRect(ctx, -L * 0.08, -W * 0.28, L * 0.16, W * 0.56, 4); ctx.fill();
        ctx.fillStyle = '#d83744';
        U.roundRect(ctx, -L * 0.3, -W * 0.36, L * 0.2, W * 0.72, 5); ctx.fill();
        ctx.restore();
        return;
      }
      if (car.type === 'plane') {
        const L = car.length, W = car.width;
        const lift = car.alt || 0;
        if (lift > 2) {
          ctx.fillStyle = 'rgba(8,11,22,0.22)';
          ctx.beginPath(); ctx.ellipse(10 + lift * 0.12, 14 + lift * 0.16, L * 0.5, W * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#f3f6fb';
        ctx.strokeStyle = 'rgba(15,22,36,0.75)'; ctx.lineWidth = 2.6;
        // wings
        ctx.beginPath();
        ctx.moveTo(-L * 0.08, -W * 0.5); ctx.lineTo(L * 0.13, -W * 0.5); ctx.lineTo(L * 0.22, -W * 0.08);
        ctx.lineTo(-L * 0.18, -W * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-L * 0.08, W * 0.5); ctx.lineTo(L * 0.13, W * 0.5); ctx.lineTo(L * 0.22, W * 0.08);
        ctx.lineTo(-L * 0.18, W * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
        // tail
        ctx.beginPath();
        ctx.moveTo(-L * 0.5, -W * 0.24); ctx.lineTo(-L * 0.36, -W * 0.24); ctx.lineTo(-L * 0.3, -W * 0.06);
        ctx.lineTo(-L * 0.3, W * 0.06); ctx.lineTo(-L * 0.36, W * 0.24); ctx.lineTo(-L * 0.5, W * 0.24); ctx.closePath();
        ctx.fill(); ctx.stroke();
        // fuselage
        U.roundRect(ctx, -L * 0.52, -W * 0.14, L * 0.98, W * 0.28, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff5a5f';
        ctx.fillRect(-L * 0.47, -3, L * 0.86, 6);
        ctx.fillStyle = '#22344d';
        U.roundRect(ctx, L * 0.28, -W * 0.09, L * 0.14, W * 0.18, 5); ctx.fill();
        ctx.fillStyle = '#2e9bd6';
        ctx.beginPath(); ctx.arc(-L * 0.15, -W * 0.28, 6, 0, Math.PI * 2); ctx.arc(-L * 0.15, W * 0.28, 6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return;
      }

      // shadow
      ctx.fillStyle = 'rgba(8, 11, 22, 0.32)';
      ctx.beginPath();
      ctx.ellipse(4, 6, L * 0.54, W * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // wheels
      ctx.fillStyle = '#1a1f2c';
      const wx = L * 0.27, wy = W / 2 - 1.5;
      const ww = L * 0.2, wh = 6;
      U.roundRect(ctx, wx - ww / 2, -wy - wh / 2, ww, wh, 3); ctx.fill();
      U.roundRect(ctx, wx - ww / 2, wy - wh / 2, ww, wh, 3); ctx.fill();
      U.roundRect(ctx, -wx - ww / 2, -wy - wh / 2, ww, wh, 3); ctx.fill();
      U.roundRect(ctx, -wx - ww / 2, wy - wh / 2, ww, wh, 3); ctx.fill();

      // body
      U.roundRect(ctx, -L / 2, -W / 2, L, W, car.type === 'jeepney' ? 7 : 9);
      ctx.fillStyle = car.color;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(15, 22, 36, 0.72)';
      ctx.stroke();

      // glossy top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      U.roundRect(ctx, -L / 2 + 4, -W / 2 + 3, L - 8, W * 0.3, 5); ctx.fill();

      if (car.type === 'police') {
        ctx.fillStyle = '#2467d6';
        ctx.fillRect(-L * 0.32, -W / 2 + 2, L * 0.16, W - 4);
        ctx.fillRect(L * 0.17, -W / 2 + 2, L * 0.15, W - 4);
      } else if (car.type === 'taxi') {
        ctx.fillStyle = 'rgba(20,25,35,0.35)';
        U.roundRect(ctx, -5, -W * 0.18, 12, W * 0.36, 3); ctx.fill();
        ctx.fillStyle = '#222a38';
        ctx.fillRect(-8, -7, 16, 7);
        ctx.fillStyle = '#ffe27a';
        ctx.fillRect(-6, -6, 12, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.26)';
        for (let i = 0; i < 4; i++) {
          ctx.beginPath(); ctx.arc(-L / 2 + 3 + i * (L - 6) / 3, 0, 2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (car.type === 'jeepney') {
        ctx.fillStyle = '#d8e0ec';
        ctx.fillRect(L / 2 - 6, -W / 2 + 2, 6, W - 4);
        ctx.fillStyle = '#ffcc33';
        ctx.fillRect(-L / 2 + 4, -W / 2 + 2, L - 12, 3);
        ctx.fillRect(-L / 2 + 4, W / 2 - 5, L - 12, 3);
        ctx.fillStyle = '#e9444f';
        ctx.fillRect(-L * 0.18, -W / 2 + 2, L * 0.36, W - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath(); ctx.arc(-L / 2 + 10 + i * (L - 20) / 5, -W / 2 + 8, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(20,25,35,0.25)';
        U.roundRect(ctx, -L * 0.12, -W * 0.2, L * 0.24, W * 0.4, 3); ctx.fill();
      } else if (car.type === 'sports') {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(-L * 0.45, -2, L * 0.9, 4);
      } else if (car.type === 'van') {
        ctx.fillStyle = 'rgba(20,25,35,0.25)';
        U.roundRect(ctx, -L * 0.28, -W * 0.3, L * 0.3, W * 0.6, 4); ctx.fill();
      }

      // cabin glass (front + rear) & roof
      ctx.fillStyle = '#22344d';
      U.roundRect(ctx, L * 0.1, -W * 0.36, L * 0.18, W * 0.72, 4); ctx.fill(); // windshield
      U.roundRect(ctx, -L * 0.33, -W * 0.34, L * 0.14, W * 0.68, 4); ctx.fill(); // rear glass
      ctx.fillStyle = 'rgba(130, 200, 255, 0.35)';
      U.roundRect(ctx, L * 0.13, -W * 0.3, L * 0.08, W * 0.22, 2); ctx.fill();
      // roof
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      U.roundRect(ctx, -L * 0.17, -W * 0.33, L * 0.25, W * 0.66, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(15,22,36,0.22)'; ctx.lineWidth = 1.5;
      U.roundRect(ctx, -L * 0.17, -W * 0.33, L * 0.25, W * 0.66, 4); ctx.stroke();

      // lights
      ctx.fillStyle = '#fff2a8';
      ctx.beginPath(); ctx.arc(L / 2 - 2, -W * 0.3, 2.6, 0, Math.PI * 2); ctx.arc(L / 2 - 2, W * 0.3, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5c5c';
      ctx.beginPath(); ctx.arc(-L / 2 + 2, -W * 0.3, 2.2, 0, Math.PI * 2); ctx.arc(-L / 2 + 2, W * 0.3, 2.2, 0, Math.PI * 2); ctx.fill();

      // police light bar
      if (car.type === 'police') {
        const flip = Math.sin(car.sirenPhase * 2) > 0;
        ctx.fillStyle = 'rgba(15,22,36,0.4)';
        U.roundRect(ctx, -8, -9, 18, 18, 4); ctx.fill();
        ctx.fillStyle = flip ? '#ff3b4f' : '#ffd0d5';
        U.roundRect(ctx, -7, -8, 8, 16, 3); ctx.fill();
        ctx.fillStyle = flip ? '#2f8cff' : '#b8d8ff';
        U.roundRect(ctx, 1, -8, 8, 16, 3); ctx.fill();
        if (car.kind === 'police') {
          ctx.fillStyle = flip ? 'rgba(255,59,79,0.16)' : 'rgba(47,140,255,0.16)';
          ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
  };

  LG.Vehicles = Vehicles;
})();
