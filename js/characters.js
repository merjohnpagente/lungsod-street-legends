/* LUNGSOD — people, player, thugs, bullets and particles */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};
  const CFG = LG.CFG, U = LG.U, World = LG.World;

  const SKINS = ['#f4c7a1', '#e6a878', '#cf8d5c', '#9a6540', '#f8d6b8', '#b97848'];
  const SHIRTS = ['#ff8a5c', '#52b6e8', '#7ed47a', '#f2c14e', '#b08cf0', '#ff7fa8', '#5bc9c1', '#f6f1e6', '#e86565', '#90a4c8'];
  const HAIRS = ['#2b2320', '#3c2a21', '#1c1c24', '#5c3a22', '#6d4c33', '#2f2a3a'];
  const PED_TARGET = 34;

  function starPath(ctx, r, inner) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 === 0 ? r : r * (inner || 0.45);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  const Chars = {
    peds: [],
    enemies: [],
    bullets: [],
    particles: [],

    reset() {
      this.peds = [];
      this.enemies = [];
      this.bullets = [];
      this.particles = [];
    },

    init(game) {
      this.reset();
      for (let i = 0; i < PED_TARGET; i++) {
        const p = this.makePed();
        this.placePed(p, game);
        this.peds.push(p);
      }
    },

    makePed() {
      const r = Math.random;
      return {
        x: 0, y: 0, angle: r() * 6.28, phase: r() * 6.28,
        speed: 44 + r() * 22, state: 'walk',
        target: null, targetTimer: 0,
        skin: U.pick(SKINS), shirt: U.pick(SHIRTS), hair: U.pick(HAIRS),
        pants: '#3b4660', hat: r() < 0.22 ? U.pick(['#ff5a5f', '#2e9bd6', '#ffcc33', '#46b98d']) : null,
        variant: Math.floor(r() * 4),
        knockedTimer: 0, goneTimer: 0, spin: 0, fleeTimer: 0
      };
    },

    placePed(ped, game) {
      const player = game && game.player;
      for (let tries = 0; tries < 25; tries++) {
        const bx = Math.floor(Math.random() * CFG.BLOCKS);
        const by = Math.floor(Math.random() * CFG.BLOCKS);
        const c = Math.floor(Math.random() * 4);
        const pt = World.safePoint(bx, by, c);
        if (player && U.dist(pt.x, pt.y, player.x, player.y) < 380) continue;
        ped.x = pt.x + (Math.random() - 0.5) * 8;
        ped.y = pt.y + (Math.random() - 0.5) * 8;
        ped.state = 'walk';
        ped.target = null;
        ped.targetTimer = 0;
        return;
      }
      const pt = World.safePoint(6, 5, 2);
      ped.x = pt.x; ped.y = pt.y; ped.state = 'walk';
    },

    pickPedTarget(ped) {
      // mostly walk around the same block's sidewalk corners
      const bx = U.clamp(Math.floor(ped.x / CFG.SPACING), 0, CFG.BLOCKS - 1);
      const by = U.clamp(Math.floor(ped.y / CFG.SPACING), 0, CFG.BLOCKS - 1);
      const corners = [0, 1, 2, 3];
      const c = corners[Math.floor(Math.random() * corners.length)];
      const pt = World.safePoint(bx, by, c);
      ped.target = { x: pt.x + (Math.random() - 0.5) * 12, y: pt.y + (Math.random() - 0.5) * 12 };
      ped.targetTimer = 4 + Math.random() * 5;
    },

    panic(x, y, radius) {
      for (const p of this.peds) {
        if (p.state !== 'walk') continue;
        if (U.dist2(p.x, p.y, x, y) < radius * radius) {
          p.state = 'flee';
          p.fleeTimer = 3.2 + Math.random() * 2;
        }
      }
    },

    knockPed(ped, game, byPlayer) {
      if (ped.state === 'knocked' || ped.state === 'gone') return;
      ped.state = 'knocked';
      ped.knockedTimer = 1.35;
      ped.spin = (Math.random() - 0.5) * 7;
      this.sparks(ped.x, ped.y, 5, '#ffe27a');
      this.stars(ped.x, ped.y - 8, 3);
      LG.Sound.play('hit');
      this.panic(ped.x, ped.y, 180);
      if (byPlayer && game) game.crime('ped');
    },

    // ---- player -----------------------------------------------------------
    makePlayer() {
      return {
        x: 0, y: 0, angle: 0, vx: 0, vy: 0,
        hp: 100, maxHp: 100, armor: 0, hurtTimer: 0, invuln: 0, flash: 0,
        car: null, attackCd: 0, dashTime: 0, dashCd: 0, shootKick: 0, aimHold: 0,
        walkPhase: 0, moving: false, state: 'idle',
        skin: '#f2b98b', shirt: '#ffd23f', hair: '#2b2320', hat: '#ff5a5f'
      };
    },

    updatePlayer(game, dt, input) {
      const p = game.player;
      p.attackCd = Math.max(0, p.attackCd - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.invuln = Math.max(0, p.invuln - dt);
      p.flash = Math.max(0, p.flash - dt);
      p.aimHold = Math.max(0, (p.aimHold || 0) - dt);
      p.shootKick = Math.max(0, (p.shootKick || 0) - dt * 6.5);

      if (p.car) {
        LG.Vehicles.updatePlayerCar(game, dt, input);
      } else {
        let mx = input.x, my = input.y;
        const mag = Math.hypot(mx, my);
        if (mag > 1) { mx /= mag; my /= mag; }
        let speed = 178;
        if (p.dashTime > 0) {
          p.dashTime -= dt;
          speed = 355;
          if (Math.random() < dt * 30) this.dust(p.x - mx * 8, p.y - my * 8);
        }
        if (mag > 0.08) {
          p.angle = Math.atan2(my, mx);
          p.moving = true;
        } else {
          p.moving = false;
        }
        p.walkPhase += (mag > 0.08 ? (p.dashTime > 0 ? 17 : 11) : 0) * dt;
        const nx = p.x + mx * speed * dt;
        const ny = p.y + my * speed * dt;
        const res = World.resolveCircle(nx, ny, 10);
        p.x = res.x; p.y = res.y;
        p.vx = mx * speed; p.vy = my * speed;

        if (p.hurtTimer > 0) p.hurtTimer -= dt;
        else if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 3.4 * dt);
      }

      if (input.attack) this.playerShoot(game);
    },

    playerShoot(game) {
      const p = game.player;
      if (p.attackCd > 0) return;
      const ox = p.car ? p.car.x : p.x;
      const oy = p.car ? p.car.y : p.y;
      // auto-aim nearest hostile (can be turned off in Settings > Gameplay)
      let tx = null, ty = null, best = 540;
      if (!game.settings || game.settings.autoAim !== false) {
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const d = U.dist(ox, oy, e.x, e.y);
          if (d < best) { best = d; tx = e.x; ty = e.y; }
        }
        if (game.wanted >= 1) {
          for (const c of LG.Vehicles.police) {
            if (c.hp <= 0) continue;
            const d = U.dist(ox, oy, c.x, c.y);
            if (d < best) { best = d; tx = c.x; ty = c.y; }
          }
        }
      }
      let aim;
      if (tx !== null) aim = Math.atan2(ty - oy, tx - ox) + (Math.random() - 0.5) * 0.06;
      else aim = p.car ? p.car.angle : p.angle;
      if (!p.car) p.angle = aim;
      p.attackCd = 0.23;
      p.shootKick = 1; p.aimHold = 0.55; // 3D recoil + keep the pistol raised briefly
      const sx = ox + Math.cos(aim) * (p.car ? p.car.length * 0.52 : 16);
      const sy = oy + Math.sin(aim) * (p.car ? p.car.length * 0.52 : 16);
      this.bullets.push({
        x: sx, y: sy,
        vx: Math.cos(aim) * 680, vy: Math.sin(aim) * 680,
        life: 0.95, owner: 'player', dmg: 24, color: '#ffe27a'
      });
      this.sparks(sx, sy, 3, '#ffd66b');
      LG.Sound.play('shoot');
      game.shake = Math.max(game.shake, 2.1);
      this.panic(ox, oy, 460);
      if (game.crime) game.crime('gunfire');
    },

    updateDash(game) {
      const p = game.player;
      if (p.car) {
        if (p.car.nitroCd > 0 || p.car.nitroTime > 0) return;
        p.car.nitroTime = 1.35;
        p.car.nitroCd = 5.2;
        LG.Sound.play('dash');
        game.sparks(p.car.x - Math.cos(p.car.angle) * 24, p.car.y - Math.sin(p.car.angle) * 24, 8, '#7fe0ff');
        game.toast('NITRO!', 'boost');
      } else {
        if (p.dashCd > 0 || p.dashTime > 0) return;
        p.dashTime = 0.22;
        p.dashCd = 2.1;
        LG.Sound.play('dash');
        this.dust(p.x, p.y);
      }
    },

    // ---- pedestrians ------------------------------------------------------
    updatePeds(game, dt) {
      const pl = game.player;
      for (let i = 0; i < this.peds.length; i++) {
        const p = this.peds[i];
        if (p.state === 'gone') {
          p.goneTimer -= dt;
          if (p.goneTimer <= 0) this.placePed(p, game);
          continue;
        }
        const dPl = U.dist(p.x, p.y, pl.x, pl.y);
        if (p.state === 'knocked') {
          p.knockedTimer -= dt;
          p.angle += p.spin * dt;
          if (p.knockedTimer <= 0) {
            p.state = 'gone';
            p.goneTimer = 4 + Math.random() * 4;
          }
          continue;
        }
        if (dPl > 1500) continue;
        let speed = p.speed;
        let dx = 0, dy = 0;
        if (p.state === 'flee') {
          p.fleeTimer -= dt;
          speed = 118;
          const ax = p.x - pl.x, ay = p.y - pl.y;
          const ad = Math.hypot(ax, ay) || 1;
          dx = ax / ad; dy = ay / ad;
          // bias away from buildings
          if (World.hitsBuilding(p.x + dx * 26, p.y + dy * 26, 10)) {
            dx = -dy + (Math.random() - 0.5) * 0.5;
            dy = dx * 0.7;
          }
          if (p.fleeTimer <= 0) { p.state = 'walk'; p.target = null; }
        } else {
          if (!p.target) this.pickPedTarget(p);
          p.targetTimer -= dt;
          const tx = p.target.x - p.x, ty = p.target.y - p.y;
          const td = Math.hypot(tx, ty);
          if (td < 12 || p.targetTimer <= 0) { this.pickPedTarget(p); }
          else { dx = tx / td; dy = ty / td; }
          // react to speeding player car nearby
          if (pl.car && Math.abs(pl.car.speed) > 150 && U.dist(p.x, p.y, pl.car.x, pl.car.y) < 120) {
            p.state = 'flee'; p.fleeTimer = 2.4;
          }
        }
        p.moving = !!(dx || dy);
        if (dx || dy) {
          p.angle = Math.atan2(dy, dx);
          p.phase += dt * (p.state === 'flee' ? 11 : 6.2);
          const nx = p.x + dx * speed * dt;
          const ny = p.y + dy * speed * dt;
          const res = World.resolveCircle(nx, ny, 9);
          p.x = res.x; p.y = res.y;
          if (res.hit && p.state === 'walk') p.target = null;
        }
      }
    },

    // player/police car hits people & thugs
    updateCarHits(game, dt) {
      const cars = LG.Vehicles.list;
      for (const car of cars) {
        if (car.kind === 'parked') continue;
        if (car.kind === 'traffic') continue;
        if (car.alt > 18 || car.type === 'boat') continue;
        const sp = Math.abs(car.speed);
        if (sp < 45) continue;
        const isPlayer = car.kind === 'player';
        for (const p of this.peds) {
          if (p.state !== 'walk' && p.state !== 'flee') continue;
          if (U.dist2(car.x, car.y, p.x, p.y) < (car.radius + 10) * (car.radius + 10)) {
            this.knockPed(p, game, isPlayer);
            if (isPlayer) car.speed *= 0.82;
          }
        }
        if (isPlayer) {
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (U.dist2(car.x, car.y, e.x, e.y) < (car.radius + 12) * (car.radius + 12)) {
              this.damageEnemy(game, e, 26 + sp * 0.08, true);
              car.speed *= 0.86;
            }
          }
        }
      }
    },

    // ---- mission thugs ----------------------------------------------------
    spawnEnemies(game, points) {
      this.enemies = [];
      for (const pt of points) {
        this.enemies.push({
          x: pt.x, y: pt.y, angle: 0, hp: 46, maxHp: 46,
          phase: Math.random() * 6.28, shootCd: 0.8 + Math.random() * 0.8,
          speed: 88 + Math.random() * 20, strafe: Math.random() < 0.5 ? 1 : -1,
          skin: U.pick(SKINS), shirt: '#dc4350', hair: '#221b1b', hat: null,
          moving: false, aimHold: 0, shootKick: 0
        });
      }
      this.panic(points[0].x, points[0].y, 500);
    },

    updateEnemies(game, dt) {
      const pl = game.player;
      const px = pl.car ? pl.car.x : pl.x, py = pl.car ? pl.car.y : pl.y;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const dx = px - e.x, dy = py - e.y;
        const d = Math.hypot(dx, dy) || 1;
        e.angle = U.angleLerp(e.angle, Math.atan2(dy, dx), 1 - Math.exp(-8 * dt));
        e.shootCd -= dt;
        e.aimHold = Math.max(0, (e.aimHold || 0) - dt);
        e.shootKick = Math.max(0, (e.shootKick || 0) - dt * 6.5);
        if (d < 480) e.aimHold = Math.max(e.aimHold, 0.22); // keep the pistol trained on the player
        let vx = 0, vy = 0;
        if (d > 230) { vx = dx / d; vy = dy / d; }
        else if (d < 140) { vx = -dx / d; vy = -dy / d; }
        else {
          // strafe around the player
          vx = -dy / d * e.strafe; vy = dx / d * e.strafe;
        }
        e.moving = !!(vx || vy);
        if (d < 520) {
          e.phase += dt * 8.6;
          const res = World.resolveCircle(e.x + vx * e.speed * dt, e.y + vy * e.speed * dt, 10);
          e.x = res.x; e.y = res.y;
        }
        if (d < 440 && e.shootCd <= 0) {
          e.shootCd = 1.05 + Math.random() * 0.55;
          e.aimHold = 0.8; e.shootKick = 1; // 3D fire pose + recoil
          this.spawnBullet(e.x, e.y, px, py, 'enemy', 7, 470);
        }
      }
      this.enemies = this.enemies.filter(e => e.hp > 0);
    },

    damageEnemy(game, enemy, dmg, byCar) {
      if (enemy.hp <= 0) return;
      enemy.hp -= dmg;
      this.sparks(enemy.x, enemy.y, 4, '#ffb45e');
      if (enemy.hp <= 0) {
        this.burst(enemy.x, enemy.y, '#ff5a5f', 12);
        LG.Sound.play('hit');
        if (game && game.onEnemyKilled) game.onEnemyKilled(enemy);
      } else {
        LG.Sound.play('hit');
      }
    },

    // ---- police gunfire ---------------------------------------------------
    fireAtPlayer(game, fromX, fromY, owner, dmg, speed) {
      const p = game.player;
      const tx = p.car ? p.car.x : p.x;
      const ty = p.car ? p.car.y : p.y;
      this.spawnBullet(fromX, fromY, tx, ty, owner, dmg, speed || 430);
    },

    spawnBullet(x, y, tx, ty, owner, dmg, speed) {
      const a = Math.atan2(ty - y, tx - x) + (Math.random() - 0.5) * 0.11;
      const ox = x + Math.cos(a) * 12, oy = y + Math.sin(a) * 12;
      this.bullets.push({
        x: ox, y: oy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 1.25, owner, dmg,
        color: owner === 'player' ? '#ffe27a' : '#ff8b6b'
      });
    },

    updateBullets(game, dt) {
      const pl = game.player;
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        let dead = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > CFG.WORLD || b.y > CFG.WORLD;
        if (!dead && World.hitsBuilding(b.x, b.y, 2)) {
          dead = true;
          this.sparks(b.x, b.y, 2, '#d8dce8');
        }
        if (!dead && b.owner === 'player') {
          // thugs
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (U.dist2(b.x, b.y, e.x, e.y) < 16 * 16) {
              this.damageEnemy(game, e, b.dmg, false);
              dead = true;
              break;
            }
          }
          // civilians
          if (!dead) {
            for (const p of this.peds) {
              if (p.state !== 'walk' && p.state !== 'flee') continue;
              if (U.dist2(b.x, b.y, p.x, p.y) < 14 * 14) {
                this.knockPed(p, game, true);
                dead = true;
                break;
              }
            }
          }
          // cars
          if (!dead) {
            for (const c of LG.Vehicles.list) {
              if (c === LG.Vehicles.player) continue;
              if (U.dist2(b.x, b.y, c.x, c.y) < (c.radius + 3) * (c.radius + 3)) {
                game.damageCar(c, c.kind === 'police' ? 16 : 10, 'player');
                if (c.kind === 'police') { if (game.crime) game.crime('cop'); else game.addWanted(1, 'cop'); }
                this.sparks(b.x, b.y, 3, '#ffd66b');
                dead = true;
                break;
              }
            }
          }
        } else if (!dead) {
          // enemy / cop bullet
          if (pl.car) {
            if (pl.car.type === 'plane' && pl.car.alt > 18) { /* flying above the gunfire */ }
            else if (U.dist2(b.x, b.y, pl.car.x, pl.car.y) < (pl.car.radius + 4) * (pl.car.radius + 4)) {
              game.damageCar(pl.car, b.dmg, b.owner);
              this.sparks(b.x, b.y, 2, '#ffb45e');
              dead = true;
            }
          } else if (U.dist2(b.x, b.y, pl.x, pl.y) < 15 * 15) {
            game.hurtPlayer(b.dmg, b.owner);
            this.sparks(b.x, b.y, 2, '#ff8b6b');
            dead = true;
          }
        }
        if (dead) this.bullets.splice(i, 1);
      }
    },

    // ---- particles --------------------------------------------------------
    addParticle(p) {
      if (this.particles.length > 260) this.particles.shift();
      this.particles.push(p);
    },

    sparks(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 190;
        this.addParticle({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.24 + Math.random() * 0.22, maxLife: 0.46,
          size: 1.6 + Math.random() * 2.2, color: color || '#ffe27a', type: 'spark'
        });
      }
    },

    dust(x, y) {
      this.addParticle({
        x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 24,
        life: 0.45, maxLife: 0.45, size: 6 + Math.random() * 5,
        color: 'rgba(232,220,196,0.55)', type: 'dust'
      });
    },

    smoke(x, y) {
      this.addParticle({
        x, y, vx: (Math.random() - 0.5) * 18, vy: -20 - Math.random() * 20,
        life: 0.8, maxLife: 0.8, size: 5 + Math.random() * 5,
        color: 'rgba(80,86,102,0.5)', type: 'smoke'
      });
    },

    stars(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.addParticle({
          x, y, vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 40,
          life: 0.9, maxLife: 0.9, size: 5 + Math.random() * 2,
          color: '#ffe066', type: 'star'
        });
      }
    },

    burst(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 50 + Math.random() * 170;
        this.addParticle({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.5 + Math.random() * 0.3, maxLife: 0.8,
          size: 3 + Math.random() * 4, color: color || '#ffb45e', type: 'spark'
        });
      }
    },

    boomFx(x, y) {
      this.addParticle({ x, y, vx: 0, vy: 0, life: 0.45, maxLife: 0.45, size: 8, color: '#fff2a8', type: 'ring' });
      this.addParticle({ x, y, vx: 0, vy: 0, life: 0.55, maxLife: 0.55, size: 12, color: '#ff8b4f', type: 'ring' });
      this.burst(x, y, '#ffb45e', 18);
      for (let i = 0; i < 8; i++) this.smoke(x + (Math.random() - 0.5) * 28, y + (Math.random() - 0.5) * 28);
    },

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.type === 'spark') { p.vx *= Math.exp(-3.5 * dt); p.vy *= Math.exp(-3.5 * dt); }
        else if (p.type === 'dust' || p.type === 'smoke') { p.size += 10 * dt; p.vx *= 0.96; p.vy *= 0.96; }
        else if (p.type === 'ring') { p.size += 260 * dt; }
      }
    },

    // ---- drawing ----------------------------------------------------------
    drawPerson(ctx, p, kind, time) {
      const knocked = p.state === 'knocked';
      const ph = p.walkPhase !== undefined ? p.walkPhase : (p.phase || 0);
      const bob = p.moving ? Math.sin(ph) * 1.1 : 0;
      const skin = p.skin || '#f2b98b';
      const shirt = p.shirt || '#ffd23f';
      const hair = p.hair || '#2b2320';
      const swing = p.moving ? Math.sin(ph) * 3.6 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);
      // ground shadow
      ctx.fillStyle = 'rgba(8, 11, 22, 0.28)';
      ctx.beginPath(); ctx.ellipse(2, 7, 11, 7, 0, 0, Math.PI * 2); ctx.fill();

      if (knocked) {
        ctx.rotate(p.angle + (1.35 - Math.max(0, p.knockedTimer)) * (p.spin || 0));
        ctx.globalAlpha = U.clamp(p.knockedTimer / 1.35, 0.15, 1);
      } else {
        ctx.rotate(p.angle);
      }

      ctx.strokeStyle = 'rgba(15, 22, 36, 0.78)';
      ctx.lineWidth = 2;

      // arms
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(2 + swing, -9.2, 3.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(2 - swing, 9.2, 3.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // body
      ctx.fillStyle = shirt;
      U.roundRect(ctx, -8.5, -8 + bob, 17, 17, 7);
      ctx.fill(); ctx.stroke();
      // shirt detail
      if (kind === 'player') {
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        U.roundRect(ctx, -2, -5 + bob, 5, 10, 2); ctx.fill();
      } else if (kind === 'enemy') {
        ctx.fillStyle = 'rgba(30,20,28,0.32)';
        U.roundRect(ctx, -5, -8 + bob, 4, 17, 2); ctx.fill();
      } else if (p.variant === 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(-1, -8 + bob, 3, 17);
      }

      // head: hair back + skin face
      ctx.fillStyle = hair;
      ctx.beginPath(); ctx.arc(-0.8, bob, 7.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(1.8, bob, 6.2, 0, Math.PI * 2); ctx.fill();
      // eyes dots on forward side
      ctx.fillStyle = 'rgba(20,26,38,0.85)';
      ctx.beginPath(); ctx.arc(5.2, bob - 2.6, 1.25, 0, Math.PI * 2); ctx.arc(5.2, bob + 2.6, 1.25, 0, Math.PI * 2); ctx.fill();

      if (kind === 'player' || (kind === 'ped' && p.hat)) {
        const cap = kind === 'player' ? (p.hat || '#ff5a5f') : p.hat;
        // cap crown
        ctx.fillStyle = cap;
        ctx.beginPath(); ctx.arc(0, bob, 7.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // cap visor pointing forward
        ctx.fillStyle = cap;
        U.roundRect(ctx, 4.5, bob - 6.8, 9.4, 13.6, 4.5);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(-0.5, bob, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'enemy') {
        // red bandana
        ctx.fillStyle = '#e23c4a';
        U.roundRect(ctx, 0.5, bob - 8.2, 4.2, 16.4, 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(-3.4, bob - 8.4, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();

      if (knocked) {
        ctx.save();
        ctx.translate(p.x, p.y - 16);
        ctx.rotate(time * 4);
        ctx.fillStyle = '#ffe066';
        ctx.strokeStyle = 'rgba(40,32,20,0.5)'; ctx.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          const a = i * Math.PI * 2 / 3;
          ctx.save(); ctx.translate(Math.cos(a) * 11, Math.sin(a) * 5); ctx.rotate(a);
          starPath(ctx, 4.6, 0.45); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
    },

    draw(ctx, view, time) {
      // peds
      for (const p of this.peds) {
        if (p.state === 'gone') continue;
        if (p.x < view.x0 - 30 || p.x > view.x1 + 30 || p.y < view.y0 - 30 || p.y > view.y1 + 30) continue;
        this.drawPerson(ctx, p, 'ped', time);
      }
      // thugs
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (e.x < view.x0 - 30 || e.x > view.x1 + 30 || e.y < view.y0 - 30 || e.y > view.y1 + 30) continue;
        this.drawPerson(ctx, e, 'enemy', time);
        // health bar
        const w = 26, h = 5, bx = e.x - w / 2, by = e.y - 25;
        ctx.fillStyle = 'rgba(14,20,32,0.75)';
        U.roundRect(ctx, bx - 1.5, by - 1.5, w + 3, h + 3, 3); ctx.fill();
        ctx.fillStyle = e.hp / e.maxHp > 0.4 ? '#6fe07f' : '#ff6b6b';
        U.roundRect(ctx, bx, by, w * Math.max(0, e.hp / e.maxHp), h, 2.5); ctx.fill();
      }
      // player on foot
      const pl = window.LG.game && LG.game.player;
      if (pl && !pl.car) {
        const blink = pl.invuln > 0 && Math.floor(time * 20) % 2 === 0;
        ctx.save();
        if (blink) ctx.globalAlpha = 0.55;
        this.drawPerson(ctx, pl, 'player', time);
        if (pl.flash > 0) {
          ctx.fillStyle = 'rgba(255,80,80,0.35)';
          ctx.beginPath(); ctx.arc(pl.x, pl.y, 16, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      // bullets
      for (const b of this.bullets) {
        const nx = b.x - b.vx * 0.022, ny = b.y - b.vy * 0.022;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // particles
      for (const p of this.particles) {
        const a = U.clamp(p.life / p.maxLife, 0, 1);
        if (p.type === 'ring') {
          ctx.globalAlpha = a * 0.8;
          ctx.strokeStyle = p.color; ctx.lineWidth = 5 * a + 1;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.stroke();
        } else if (p.type === 'star') {
          ctx.globalAlpha = a;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 5);
          ctx.fillStyle = p.color; starPath(ctx, p.size, 0.45); ctx.fill();
          ctx.restore();
        } else if (p.type === 'spark') {
          ctx.globalAlpha = a;
          ctx.strokeStyle = p.color; ctx.lineWidth = p.size * 0.7; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
        } else {
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  };

  LG.Chars = Chars;
})();
