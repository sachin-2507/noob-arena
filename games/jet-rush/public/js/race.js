// One race: jets, physics, computer drivers, collisions, pickups, laps, the camera and effects.
// Positions are "distance along the lap" (d, m) and "lateral offset" (x, road half-widths).
import { HW, XEDGE, XWALL, HOVER, DIFFS } from './data.js';
import { clamp, damp, standings, mulberry } from './logic.js';
import { makeJet } from './jets.js';
import { sfx, createEngine, buzz } from './audio.js';

const V3 = THREE.Vector3;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Race {
  /**
   * o: { renderer, camera, def, path, world, entries: [{ id, name, jet, color, ph, kind: 'player'|'bot'|'remote' }],
   *      laps, diff, mode: 'race'|'trial'|'online', simBots, settings, on: { msg, finish, lap, coin, send } }
   */
  constructor(o) {
    Object.assign(this, o);
    this.L = this.path.L;
    this.state = 'intro';
    this.introT = 0;
    this.held = !!o.hold; // online: the countdown waits until every player has loaded
    this.cd = 3;
    this.t = 0; // race clock (s since GO)
    this.clock = 0;
    this.paused = false;
    this.shake = 0;
    this.camMode = this.settings.camera;
    this.pickups = 0;
    this.perfect = false;
    this.rnd = mulberry(Date.now() % 100000);
    this.aiTop = 96 * (DIFFS[this.diff] || DIFFS.normal).ai;
    this.tmp = {};
    this.tmp2 = {};
    this.racers = [];
    this.entries.forEach((e, k) => this.addRacer(e, k));
    this.player = this.racers.find((r) => r.kind === 'player');
    this.focus = this.player || this.racers[0];
    this.engine = createEngine();
    this.lastSend = 0;
    this.msgCool = {};
    this.boostWasHeld = false;
    this.camera.fov = 66;
    this.world.scene.add(this.camera);
    this.camPos = new V3();
    this.camInit = false;
    this.initFx();
    this.world.setStartLights(0, false);
  }

  addRacer(e, k) {
    const n = this.entries.length,
      slot = k; // grid slot: 0 is pole position
    const row = Math.floor(slot / 2),
      col = slot % 2 ? 1 : -1;
    const jet = makeJet(e.jet, e.color, { label: e.kind === 'player' ? null : e.name, seed: k * 1.7 });
    this.world.scene.add(jet.group);
    const r = {
      id: e.id,
      name: e.name,
      kind: e.kind,
      color: e.color,
      jet,
      ph: e.ph,
      d: -8 - row * 11,
      x: col * 0.42,
      vx: 0,
      v: 0,
      roll: 0,
      boost: 1,
      bt: 0,
      boosting: false,
      draft: 0,
      done: false,
      finishTime: 0,
      lapsDone: 0,
      lapStart: 0,
      lapTimes: [],
      best: 0,
      sp: 0.9 + this.rnd() * 0.16, // each bot has its own pace, so the field spreads out
      bias: (this.rnd() - 0.5) * 0.5,
      padAt: -1,
      net: null,
      pos: new V3(),
      fwd: new V3(0, 0, 1),
      hv: HOVER,
      gone: false,
      scrape: 0,
    };
    if (n === 1) r.x = 0;
    this.racers.push(r);
    return r;
  }

  removeRacer(id) {
    const r = this.racers.find((x) => x.id === id);
    if (!r) return;
    r.gone = true;
    this.world.scene.remove(r.jet.group);
    this.racers = this.racers.filter((x) => x !== r);
  }

  /* ---------- effects ---------- */
  initFx() {
    const N = 160;
    this.sparkPos = new Float32Array(N * 3);
    this.sparkVel = new Float32Array(N * 3);
    this.sparkLife = new Float32Array(N);
    this.sparkI = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparks = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: 0xffb04a,
        size: 0.35,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.sparks.frustumCulled = false;
    this.world.scene.add(this.sparks);
    // speed lines, fixed to the camera
    const L = 60,
      p = new Float32Array(L * 6);
    this.lines = [];
    for (let i = 0; i < L; i++) {
      const a = this.rnd() * Math.PI * 2,
        rad = 3 + this.rnd() * 9;
      this.lines.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.6, z: -5 - this.rnd() * 60 });
    }
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.lineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ls = new THREE.LineSegments(this.lineGeo, this.lineMat);
    ls.frustumCulled = false;
    this.camera.add(ls);
    this.lineObj = ls;
  }
  spark(p, dir) {
    for (let k = 0; k < 3; k++) {
      const i = this.sparkI++ % this.sparkLife.length;
      this.sparkPos.set([p.x, p.y, p.z], i * 3);
      this.sparkVel.set(
        [dir.x * 8 + (this.rnd() - 0.5) * 6, 2 + this.rnd() * 5, dir.z * 8 + (this.rnd() - 0.5) * 6],
        i * 3,
      );
      this.sparkLife[i] = 0.4 + this.rnd() * 0.3;
    }
  }
  updateFx(dt) {
    const P = this.sparkPos,
      Vv = this.sparkVel;
    for (let i = 0; i < this.sparkLife.length; i++) {
      if (this.sparkLife[i] <= 0) {
        P[i * 3 + 1] = -999;
        continue;
      }
      this.sparkLife[i] -= dt;
      Vv[i * 3 + 1] -= 20 * dt;
      P[i * 3] += Vv[i * 3] * dt;
      P[i * 3 + 1] += Vv[i * 3 + 1] * dt;
      P[i * 3 + 2] += Vv[i * 3 + 2] * dt;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    const f = this.focus,
      fast = f ? (f.boosting ? 1 : 0) + f.draft * 0.5 : 0;
    this.lineMat.opacity = damp(this.lineMat.opacity, Math.min(0.55, fast * 0.45), 6, dt);
    const sp = f ? f.v * 1.6 : 0,
      a = this.lineGeo.attributes.position.array;
    this.lines.forEach((l, i) => {
      l.z += sp * dt;
      if (l.z > -2) l.z -= 60;
      a.set([l.x, l.y, l.z, l.x, l.y, l.z - 2 - sp * 0.03], i * 6);
    });
    this.lineGeo.attributes.position.needsUpdate = true;
  }

  /* ---------- main step ---------- */
  step(dt, inp) {
    if (this.paused) {
      this.engine.set(0, false, 0);
      this.engine.scrape(0);
      this.render(0);
      return;
    }
    this.clock += dt;
    if (this.state === 'intro') {
      // online: hold the opening shot until the host says go, then everyone plays the intro together
      if (!this.held) this.introT += dt;
      if (this.clock > 1.2 && this.held && !this.waitSaid) {
        this.waitSaid = true;
        this.say('Waiting for players…', 'draft');
      }
      if (this.introT > 2.6 && !this.held) {
        this.state = 'count';
        this.lastLight = -1;
      }
    } else if (this.state === 'count') {
      this.cd -= dt;
      const lit = clamp(Math.floor((3 - this.cd) / 0.6) + 1, 0, 5);
      if (lit !== this.lastLight) {
        this.lastLight = lit;
        this.world.setStartLights(lit, false);
        if (lit > 0) sfx.count();
      }
      if (inp && inp.boost) this.boostWasHeld = this.cd < 0.45;
      else this.boostWasHeld = false;
      if (this.cd <= 0) {
        this.state = 'race';
        this.world.setStartLights(5, true);
        sfx.go();
        this.say('GO!', 'go');
        setTimeout(() => this.world.setStartLights(0, false), 2500);
      }
    }
    const racing = this.state === 'race' || this.state === 'finished';
    if (racing) {
      this.t += dt;
      for (const r of this.racers) {
        if (r.kind === 'player') this.drivePlayer(r, dt, inp);
        else if (r.kind === 'bot' && this.simBots) this.driveBot(r, dt);
        else if (r.kind !== 'player') this.followNet(r, dt);
      }
      this.collide(dt);
      for (const r of this.racers)
        if (r.kind === 'player' || (r.kind === 'bot' && this.simBots)) this.countLaps(r);
      this.sendNet();
    }
    this.render(dt);
  }

  /** Lets an online race start its countdown. */
  release() {
    this.held = false;
  }

  stats(r, dt, mult = 1) {
    // boost tank, pads and drafting (shared by players and bots)
    const ph = r.ph,
      s = ((r.d % this.L) + this.L) % this.L;
    this.path.pads.forEach((p, k) => {
      if (Math.abs(s - p.s) < 5 && Math.abs(r.x - p.lane) < 0.32 && r.padAt !== k) {
        r.padAt = k;
        r.bt = Math.max(r.bt, 1.3);
        if (r.kind === 'player') {
          sfx.pad();
          this.say('Boost pad!', 'pad');
          this.on.flash && this.on.flash();
        }
      }
    });
    if (r.padAt >= 0 && Math.abs(s - this.path.pads[r.padAt].s) > 20) r.padAt = -1;
    // slipstream: right behind someone
    let drafting = false;
    for (const o of this.racers)
      if (o !== r) {
        const dz = o.d - r.d;
        if (dz > 6 && dz < 34 && Math.abs(o.x - r.x) < 0.3) drafting = true;
      }
    r.draft = clamp(r.draft + (drafting ? dt * 1.5 : -dt * 2), 0, 1);
    if (r.draft > 0.7 && r.kind === 'player') this.say('Slipstream', 'draft', 3);
    let top = ph.top * mult * (Math.abs(r.x) > XEDGE ? 0.72 : 1) * (1 + r.draft * 0.05);
    return { top, s };
  }

  drivePlayer(r, dt, inp) {
    const ph = r.ph;
    if (r.done) return this.driveBot(r, dt, 0.8);
    const a = this.path.at(r.d, this.tmp);
    let { top } = this.stats(r, dt);
    // perfect start: press boost right as the lights go green
    if (!this.startChecked && this.t < 0.4 && inp.boost) {
      this.startChecked = true;
      if (!this.boostWasHeld) {
        r.bt = 1.6;
        this.perfect = true;
        sfx.perfect();
        this.say('Perfect start!', 'perfect');
      }
    }
    if (this.t >= 0.4) this.startChecked = true;
    const was = r.boosting;
    if (r.bt > 0) {
      r.bt -= dt;
      r.boosting = true;
    } else if (inp.boost && r.boost > 0.01) {
      r.boosting = true;
      r.boost = Math.max(0, r.boost - dt / ph.boostCap);
    } else r.boosting = false;
    if (!r.boosting || r.bt > 0) r.boost = Math.min(1, r.boost + dt * (ph.boostRefill + r.draft * 0.12));
    if (r.boosting && !was) sfx.boost();
    if (r.boosting) top *= 1.38;
    if (inp.brake) r.v = Math.max(0, r.v - 75 * dt);
    else if (r.v < top) r.v += ph.accel * (1 - (0.55 * r.v) / top) * (r.boosting ? 1.9 : 1) * dt;
    else r.v = Math.max(top, r.v - ((r.v - top) * 1.4 + 3) * dt);
    const want = inp.steer * ph.steer * (0.35 + 0.65 * Math.min(1, r.v / 50));
    r.vx = damp(r.vx, want, 9, dt);
    r.x += r.vx * dt;
    r.x -= ((a.k * r.v * r.v * 0.0033) / ph.grip) * dt; // corners pull you outwards
    this.walls(r, dt, a);
    r.d += r.v * dt;
    this.pickCoins(r);
  }

  driveBot(r, dt, mult) {
    const ph = r.ph;
    const look = this.path.at(r.d + 30 + r.v * 0.45, this.tmp2);
    const kA = look.k;
    let { top } = this.stats(r, dt);
    let tx = clamp(kA * 46, -0.62, 0.62) + r.bias * (1 - Math.min(1, Math.abs(kA) * 60));
    for (const o of this.racers) {
      if (o === r) continue;
      const dz = o.d - r.d;
      if (dz > 0 && dz < 26 && Math.abs(o.x - r.x) < 0.55) tx = o.x + (o.x > r.x || o.x > 0.6 ? -0.62 : 0.62);
    }
    tx = clamp(tx, -0.92, 0.92);
    r.vx = damp(r.vx, clamp((tx - r.x) * 2.4, -ph.steer, ph.steer), 6, dt);
    r.x += r.vx * dt;
    const curve = 1 - clamp(Math.abs(kA) * 6 - 0.02, 0, 0.15);
    if (mult === undefined) {
      top = this.aiTop * r.sp * curve * (Math.abs(r.x) > XEDGE ? 0.72 : 1) * (1 + r.draft * 0.05);
      // keep the race close: a little faster when far behind the humans, a little slower when far ahead
      const ref = this.refD();
      if (ref !== null) {
        const gap = ref - r.d;
        // only past 80 m, and gently, so places still mean something
        const g = Math.max(0, Math.abs(gap) - 80);
        top *= gap > 0 ? 1 + Math.min(0.035, g / 4000) : 1 - Math.min(0.03, g / 4000);
      }
    } else top *= mult * curve;
    if (r.bt > 0) r.bt -= dt;
    else if (r.boost > 0.55 && Math.abs(kA) < 0.004 && this.rnd() < dt * 0.6) {
      r.bt = 1.1;
      r.boost -= 0.45;
    }
    r.boost = Math.min(1, r.boost + dt * (ph.boostRefill + r.draft * 0.12));
    r.boosting = r.bt > 0;
    if (r.boosting) top *= 1.32;
    r.v += clamp(top - r.v, -30 * dt, ph.accel * 0.95 * dt * (r.boosting ? 1.8 : 1));
    this.walls(r, dt, null);
    r.d += r.v * dt;
  }

  refD() {
    let best = null;
    for (const r of this.racers)
      if ((r.kind === 'player' || r.kind === 'remote') && !r.done)
        best = best === null ? r.d : Math.max(best, r.d);
    return best;
  }

  walls(r, dt, a) {
    r.scrape = Math.max(0, r.scrape - dt);
    if (Math.abs(r.x) > XWALL) {
      const s = Math.sign(r.x);
      r.x = s * XWALL;
      if (r.vx * s > 0) r.vx = -r.vx * 0.3;
      r.v -= r.v * 0.9 * dt;
      r.scrape = 0.15;
      if (r.kind === 'player') {
        this.shake = Math.max(this.shake, 0.25);
        if (this.rnd() < 0.7) {
          const tip = r.pos.clone().addScaledVector(new V3(a ? a.sx : 0, 0, a ? a.sz : 0), s * 3.4);
          tip.y -= 0.2;
          this.spark(tip, r.fwd.clone().multiplyScalar(-0.5));
        }
      }
    }
  }

  pickCoins(r) {
    const s = ((r.d % this.L) + this.L) % this.L;
    const coins = this.world.coins.list;
    for (let k = 0; k < coins.length; k++) {
      const c = coins[k],
        pc = this.path.coins[k];
      if (!c.on || Math.abs(pc.s - s) > 2.6 || Math.abs(pc.lane - r.x) > 0.32) continue;
      this.world.coins.hide(k);
      this.pickups++;
      sfx.coin();
      if (this.on.coin) this.on.coin(this.pickups);
    }
  }

  followNet(r, dt) {
    const n = r.net;
    if (!n) return;
    const age = Math.min(0.5, (performance.now() - n.at) / 1000);
    const pd = n.d + n.v * age;
    r.d = Math.abs(pd - r.d) > 60 ? pd : damp(r.d, pd, 10, dt);
    r.x = damp(r.x, n.x, 10, dt);
    r.v = n.v;
    r.vx = n.vx || 0;
    r.boosting = !!n.b;
    if (n.fin && !r.done) {
      r.done = true;
      r.finishTime = n.fin;
    }
  }

  collide(dt) {
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const A = rs[i],
          B = rs[j];
        const dz = B.d - A.d;
        if (Math.abs(dz) > 5.6) continue;
        const dx = (B.x - A.x) * HW;
        if (Math.abs(dx) > 6.4) continue;
        const local = (r) => r.kind === 'player' || (r.kind === 'bot' && this.simBots);
        let hit = 0;
        if (Math.abs(dz) > 2.4) {
          const back = dz > 0 ? A : B,
            front = dz > 0 ? B : A;
          if (back.v > front.v) {
            hit = back.v - front.v;
            if (local(back)) {
              back.v = front.v * 0.97;
              back.d = front.d - 5.6;
            }
            if (local(front)) front.v += hit * 0.25;
          }
        } else {
          const s = Math.sign(dx) || 1,
            push = ((6.4 - Math.abs(dx)) / HW) * 0.5;
          if (local(A)) {
            A.x -= push * s;
            A.vx = -s * 0.7;
            A.v *= 1 - 0.6 * dt;
          }
          if (local(B)) {
            B.x += push * s;
            B.vx = s * 0.7;
            B.v *= 1 - 0.6 * dt;
          }
          hit = 4;
        }
        if (
          hit > 2 &&
          (A.kind === 'player' || B.kind === 'player') &&
          this.clock - (this.lastHit || 0) > 0.35
        ) {
          this.lastHit = this.clock;
          sfx.thud();
          this.shake = Math.max(this.shake, 0.5);
          buzz(40, this.settings.vib);
        }
      }
  }

  countLaps(r) {
    const L = this.L;
    while (!r.done && r.d >= (r.lapsDone + 1) * L) {
      r.lapsDone++;
      const over = (r.d - r.lapsDone * L) / Math.max(1, r.v);
      const at = this.t - over;
      const lt = at - r.lapStart;
      r.lapTimes.push(lt);
      r.lapStart = at;
      if (!r.best || lt < r.best) r.best = lt;
      if (r.lapsDone >= this.laps) {
        r.done = true;
        r.finishTime = at;
        if (r.kind === 'player') this.playerFinished();
      } else if (r.kind === 'player') {
        this.world.coins.showAll();
        if (this.on.lap) this.on.lap(r.lapsDone, lt);
        if (r.lapsDone === this.laps - 1) {
          sfx.final();
          this.say('Final lap!', 'lap');
        } else {
          sfx.lap();
          this.say(`Lap ${r.lapsDone + 1}`, 'lap');
        }
      }
    }
  }

  playerFinished() {
    this.state = 'finished';
    this.finishedAt = this.clock;
    sfx.finish();
    const place = standings(this.racers).indexOf(this.player) + 1;
    this.say(
      this.mode === 'trial' ? 'Finished!' : `Finished ${place}${['th', 'st', 'nd', 'rd'][place] || 'th'}!`,
      'finish',
    );
    if (this.on.finish) setTimeout(() => this.on.finish(), 3800);
  }

  sendNet() {
    if (!this.on.send || this.clock - this.lastSend < 1 / 12) return;
    this.lastSend = this.clock;
    const p = this.player;
    if (p)
      this.on.send({
        t: 's',
        d: +p.d.toFixed(2),
        x: +p.x.toFixed(3),
        vx: +p.vx.toFixed(2),
        v: +p.v.toFixed(2),
        b: p.boosting ? 1 : 0,
        fin: p.done ? +p.finishTime.toFixed(3) : 0,
      });
    if (this.simBots) {
      const bots = this.racers.filter((r) => r.kind === 'bot');
      if (bots.length)
        this.on.send({
          t: 'b',
          l: bots.map((r) => [
            r.id,
            +r.d.toFixed(2),
            +r.x.toFixed(3),
            +r.v.toFixed(2),
            r.boosting ? 1 : 0,
            r.done ? +r.finishTime.toFixed(3) : 0,
          ]),
        });
    }
  }

  /** State from the network for a remote player or a bot run by the host. */
  applyNet(id, n) {
    const r = this.racers.find((x) => x.id === id);
    if (!r || r.kind === 'player' || (r.kind === 'bot' && this.simBots)) return;
    r.net = { ...n, at: performance.now() };
  }

  say(text, kind, cool = 0) {
    if (cool) {
      if (this.clock - (this.msgCool[kind] || -99) < cool) return;
      this.msgCool[kind] = this.clock;
    }
    if (this.on.msg) this.on.msg(text, kind);
  }

  /* ---------- drawing ---------- */
  place(r, dt) {
    const a = this.path.at(r.d, this.tmp);
    r.hv = HOVER + 0.1 * Math.sin(this.clock * 4.2 + r.sp * 40);
    r.pos.set(a.x + a.sx * r.x * HW, a.y + r.hv, a.z + a.sz * r.x * HW);
    r.fwd.set(a.tx, a.ty, a.tz).normalize();
    r.side = r.side || new V3();
    r.side.set(a.sx, 0, a.sz);
    const g = r.jet.group;
    g.position.copy(r.pos);
    g.lookAt(r.pos.x + a.tx, r.pos.y + a.ty, r.pos.z + a.tz);
    r.roll = damp(r.roll, clamp(r.vx * 0.3 + a.k * 6, -0.55, 0.55), 8, dt);
    r.jet.update({
      hv: r.hv,
      tilt: r.roll,
      pitch: r.boosting ? -0.035 : 0,
      v01: clamp(r.v / 110, 0, 1),
      boost: r.boosting,
      t: this.clock,
    });
    return a;
  }

  render(dt) {
    for (const r of this.racers) this.place(r, dt);
    const f = this.focus;
    this.updateCamera(dt);
    // darker inside tunnels, as if your eyes had to adjust
    const tun = smooth(2, 30, this.path.tunnelDepth(f.d - 6));
    this.world.hemi.intensity = this.world.base.hemi * (1 - 0.55 * tun);
    this.world.sun.intensity = this.world.base.sun * (1 - 0.85 * tun);
    this.world.follow(f.pos);
    this.world.update(dt, this.camera);
    this.updateFx(dt);
    if (this.player && !this.paused) {
      const p = this.player;
      this.engine.set(clamp(p.v / 115, 0, 1), p.boosting, tun);
      this.engine.scrape(p.scrape > 0 ? 1 : 0);
    }
  }

  updateCamera(dt) {
    const cam = this.camera,
      f = this.focus;
    const up = new V3(0, 1, 0);
    let want, look;
    if (this.state === 'intro') {
      const a = 1.9 - this.introT * 0.55;
      want = f.pos.clone().add(new V3(Math.cos(a) * 26, 7 + this.introT * 1.5, Math.sin(a) * 26));
      look = f.pos.clone();
    } else if (this.state === 'finished' && this.clock - this.finishedAt > 1.2) {
      const a = (this.clock - this.finishedAt) * 0.35;
      want = f.pos
        .clone()
        .addScaledVector(f.fwd, -9 * Math.cos(a))
        .addScaledVector(f.side, 12 * Math.sin(a))
        .add(new V3(0, 3.5, 0));
      look = f.pos.clone();
    } else if (this.camMode === 'cockpit') {
      want = f.pos.clone().addScaledVector(f.fwd, 1.0).addScaledVector(up, 0.72);
      look = want.clone().addScaledVector(f.fwd, 20);
    } else {
      const far = this.camMode === 'far';
      want = f.pos
        .clone()
        .addScaledVector(f.fwd, far ? -18 : -12.5)
        .addScaledVector(up, far ? 6.3 : 4.3);
      look = f.pos.clone().addScaledVector(f.fwd, 16).addScaledVector(up, 1.2);
    }
    const snap = !this.camInit || this.camMode === 'cockpit' || this.state === 'intro';
    if (snap) this.camPos.copy(want);
    else this.camPos.lerp(want, 1 - Math.exp(-dt * 10));
    this.camInit = true;
    cam.position.copy(this.camPos);
    this.shake = Math.max(0, this.shake - dt * 1.8) + (f.boosting ? 0.02 : 0);
    if (this.shake > 0 && this.settings.shake !== false) {
      const s = this.shake * 0.35;
      cam.position.x += (this.rnd() - 0.5) * s;
      cam.position.y += (this.rnd() - 0.5) * s;
    }
    cam.lookAt(look);
    const fov = (this.camMode === 'cockpit' ? 74 : 64) + clamp(f.v / 110, 0, 1.3) * 7 + (f.boosting ? 9 : 0);
    cam.fov = damp(cam.fov, fov, 4, dt || 0.016);
    cam.updateProjectionMatrix();
  }

  cycleCamera() {
    const m = ['chase', 'far', 'cockpit'];
    this.camMode = m[(m.indexOf(this.camMode) + 1) % m.length];
    return this.camMode;
  }

  /** Numbers for the HUD. */
  hud() {
    const p = this.player || this.focus,
      order = standings(this.racers);
    return {
      pos: order.indexOf(p) + 1,
      of: this.racers.length,
      lap: clamp(p.lapsDone + 1, 1, this.laps),
      laps: this.laps,
      lapTime:
        this.state === 'race' || this.state === 'finished'
          ? p.done
            ? p.lapTimes[p.lapTimes.length - 1]
            : this.t - p.lapStart
          : 0,
      best: p.best,
      total: p.done ? p.finishTime : this.t,
      v: p.v,
      boost: p.bt > 0 ? 1 : p.boost,
      boosting: p.boosting,
      coins: this.pickups,
      order,
    };
  }

  /** Final order with times (racers still going get an estimated time). */
  results() {
    return standings(this.racers).map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      color: r.color,
      done: r.done,
      time: r.done ? r.finishTime : this.t + (this.laps * this.L - r.d) / Math.max(30, r.v),
      best: r.best,
    }));
  }

  destroy() {
    this.engine.stop();
    this.camera.remove(this.lineObj);
    this.lineGeo.dispose();
    this.lineMat.dispose();
    this.world.dispose();
  }
}
