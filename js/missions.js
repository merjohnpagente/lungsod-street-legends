/* LUNGSOD — campaign missions, markers and objectives */
(function () {
  'use strict';
  const LG = window.LG = window.LG || {};
  const U = LG.U, World = LG.World;

  const Missions = {
    list: [],
    index: 0,
    active: false,
    step: 0,
    timeLeft: 0,
    cooldown: 0,

    buildList() {
      const P = World.pois;
      return [
        {
          id: 'halo-halo',
          title: 'Halo-Halo Run',
          contact: 'Lola Nena',
          tag: 'DELIVERY',
          desc: "Lola Nena's famous halo-halo is melting! Pick up the special order at her carinderia and bring it to the Barangay Hall across town.",
          reward: 250,
          start: P.lola,
          steps: [
            { type: 'goto', x: P.customer.x, y: P.customer.y, label: 'Deliver the halo-halo to the Barangay Hall' }
          ]
        },
        {
          id: 'jeepney',
          title: 'Jeepney Shift',
          contact: 'Mang Tino',
          tag: 'DRIVING',
          desc: 'Mang Tino needs a relief driver. Hop into any ride, scoop up two passengers, and drop them off at the jeepney terminal.',
          reward: 400,
          start: P.customer,
          steps: [
            { type: 'vehicle', label: 'Hop into any ride' },
            { type: 'goto', x: P.pickup.x, y: P.pickup.y, radius: 74, label: 'Pick up the passengers' },
            { type: 'goto', x: P.terminal.x, y: P.terminal.y, radius: 78, vehicle: true, label: 'Drop them at the jeepney terminal' }
          ]
        },
        {
          id: 'balut',
          title: 'Balut Express',
          contact: 'Aling Bebang',
          tag: 'TIMED',
          desc: 'Hot balut waits for no one. Grab a vehicle and race across the city before the order goes cold.',
          reward: 500,
          time: 55,
          start: P.balutStart,
          steps: [
            { type: 'vehicle', label: 'Get behind the wheel' },
            { type: 'goto', x: P.balutEnd.x, y: P.balutEnd.y, radius: 78, vehicle: true, label: "Deliver the balut while it's still warm" }
          ]
        },
        {
          id: 'market',
          title: 'Market Trouble',
          contact: 'Tindera Mila',
          tag: 'SHOWDOWN',
          desc: 'A gang is shaking down the market stalls. Head over and show these thugs that the neighborhood is not for sale.',
          reward: 800,
          start: World.safePoint(5, 4, 0),
          steps: [
            { type: 'goto', x: World.pois.market.x, y: World.pois.market.y, radius: 76, label: 'Head to the public market' },
            { type: 'fight', x: World.pois.market.x, y: World.pois.market.y, label: 'Take out the market thugs' }
          ]
        },
        {
          id: 'fiesta',
          title: 'Fiesta Escape',
          contact: 'Kapitan Ruel',
          tag: 'GETAWAY',
          desc: 'The fiesta is in full swing — until the cops crash the party. Roll up to the plaza, then shake the heat before the fireworks.',
          reward: 1500,
          start: World.safePoint(4, 2, 2),
          steps: [
            { type: 'goto', x: P.fiesta.x, y: P.fiesta.y, radius: 78, label: 'Roll up to the fiesta plaza' },
            { type: 'evade', label: "It's a shakedown! Lose the cops" }
          ]
        }
      ];
    },

    init(save) {
      this.list = this.buildList();
      this.index = (save && typeof save.mission === 'number') ? U.clamp(save.mission, 0, this.list.length) : 0;
      this.active = false;
      this.step = 0;
      this.timeLeft = 0;
      this.cooldown = 1;
    },

    current() { return this.list[this.index] || null; },
    currentStep() {
      const m = this.current();
      return m && this.active ? m.steps[this.step] : null;
    },

    accept(game) {
      const m = this.current();
      if (!m || this.active) return;
      this.active = true;
      this.step = 0;
      this.timeLeft = m.time || 0;
      this.enterStep(game);
      LG.Sound.play('mission');
      game.toast('Mission started: ' + m.title, 'mission');
    },

    enterStep(game) {
      const st = this.currentStep();
      if (!st) return;
      if (st.type === 'fight') {
        const offsets = [[-78, -46], [-56, 68], [66, -62], [80, 50]];
        const pts = offsets.map(o => {
          const r = World.resolveCircle(st.x + o[0], st.y + o[1], 12);
          return { x: r.x, y: r.y };
        });
        LG.Chars.spawnEnemies(game, pts);
        game.toast('Thugs incoming!', 'danger');
      } else if (st.type === 'evade') {
        game.setWanted(3, 'setup');
        if (!game.player.car && game.spawnGetaway) game.spawnGetaway(st.x, st.y);
        game.toast('The cops were waiting for you! Lose the heat!', 'danger');
      }
    },

    update(game, dt) {
      if (!this.active) {
        if (this.cooldown > 0) this.cooldown -= dt;
        return;
      }
      const m = this.current();
      if (!m) { this.active = false; return; }
      if (m.time) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.fail(game, 'The order went cold. Out of time!');
          return;
        }
      }
      const st = this.currentStep();
      if (!st) return;
      const p = game.player;
      const px = p.car ? p.car.x : p.x, py = p.car ? p.car.y : p.y;
      let done = false;
      if (st.type === 'vehicle') {
        done = !!p.car;
      } else if (st.type === 'goto') {
        const r = st.radius || 64;
        done = U.dist(px, py, st.x, st.y) < r && (!st.vehicle || !!p.car);
      } else if (st.type === 'fight') {
        done = LG.Chars.enemies.length === 0;
      } else if (st.type === 'evade') {
        done = game.wanted === 0;
      }
      if (done) {
        this.step++;
        if (this.step >= m.steps.length) {
          this.complete(game);
        } else {
          this.enterStep(game);
          LG.Sound.play('select');
          game.toast('Objective updated', 'info');
        }
      }
    },

    complete(game) {
      const m = this.current();
      if (!m) return;
      this.active = false;
      this.step = 0;
      this.cooldown = 2.4;
      game.addCash(m.reward, 'Mission reward');
      this.index++;
      LG.Sound.play('mission');
      game.save();
      game.showComplete(m, this.index >= this.list.length);
    },

    fail(game, reason) {
      const m = this.current();
      this.active = false;
      this.step = 0;
      this.cooldown = 1.6;
      LG.Chars.enemies = [];
      LG.Sound.play('fail');
      game.showFail(reason, m);
    },

    startTarget() {
      if (this.active || this.cooldown > 0) return null;
      const m = this.current();
      return m ? m.start : null;
    },

    target(game) {
      if (this.active) {
        const st = this.currentStep();
        if (st && (st.type === 'goto' || st.type === 'fight')) return { x: st.x, y: st.y };
        return null;
      }
      return this.startTarget();
    },

    objective(game) {
      const p = game.player;
      const px = p.car ? p.car.x : p.x, py = p.car ? p.car.y : p.y;
      if (this.active) {
        const m = this.current();
        const st = this.currentStep();
        if (!m || !st) return { text: 'Free roam', timer: 0, target: null };
        let text = st.label;
        if (st.type === 'vehicle' && p.car) text = st.label;
        let target = null, dist = 0;
        if (st.x !== undefined) {
          target = { x: st.x, y: st.y };
          dist = U.dist(px, py, st.x, st.y);
        }
        return {
          text, timer: m.time ? Math.max(0, this.timeLeft) : 0, target, dist,
          tag: m.tag, title: m.title, active: true, step: this.step + 1, steps: m.steps.length
        };
      }
      if (this.index >= this.list.length) {
        return { text: 'Free roam — the streets are yours', timer: 0, target: null, done: true };
      }
      const m = this.current();
      const t = this.startTarget();
      const dist = t ? U.dist(px, py, t.x, t.y) : 0;
      return {
        text: this.cooldown > 0 ? 'Mission complete!' : 'Meet ' + m.contact + ' at the gold marker',
        timer: 0, target: t, dist, idle: true, contact: m.contact, missionTitle: m.title
      };
    },

    // ---- marker rendering -------------------------------------------------
    drawMarker(ctx, x, y, time, color, icon) {
      const beat = (time % 1.5) / 1.5;
      ctx.save();
      // soft ground glow
      ctx.fillStyle = color + '22';
      ctx.beginPath(); ctx.arc(x, y, 60, 0, Math.PI * 2); ctx.fill();
      // pulsing rings
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.65 * (1 - beat);
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, y, 22 + beat * 46, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 28, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(18,26,42,0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.stroke();

      // light beam
      const grad = ctx.createLinearGradient(0, y - 150, 0, y);
      grad.addColorStop(0, color + '00');
      grad.addColorStop(0.8, color + '55');
      grad.addColorStop(1, color + '00');
      ctx.fillStyle = grad;
      ctx.fillRect(x - 11, y - 150, 22, 150);

      // floating diamond badge
      const by = y - 62 - Math.sin(time * 3.2) * 5;
      ctx.save();
      ctx.translate(x, by);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = color;
      U.roundRect(ctx, -15, -15, 30, 30, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(18,26,42,0.8)'; ctx.lineWidth = 3;
      U.roundRect(ctx, -15, -15, 30, 30, 7); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#1b2434';
      ctx.font = '900 22px "Lilita One", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon || '!', x, by + 1);
      ctx.restore();
    },

    draw(ctx, game, time) {
      const t = this.target(game);
      if (!t) return;
      if (this.active) {
        const st = this.currentStep();
        if (st && st.type === 'fight') {
          this.drawMarker(ctx, t.x, t.y, time, '#ff6b6b', '!');
        } else if (st) {
          this.drawMarker(ctx, t.x, t.y, time, '#ffd23f', '★');
        }
      } else {
        this.drawMarker(ctx, t.x, t.y, time, '#ffd23f', '★');
      }
    }
  };

  LG.Missions = Missions;
})();
