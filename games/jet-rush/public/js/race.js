// One race: jets, physics, computer drivers, collisions, pickups, laps, the camera and effects.
// Positions are "distance along the lap" (d, m) and "lateral offset" (x, road half-widths).
import { HW, XEDGE, XWALL, HOVER, DIFFS } from './data.js';
import { clamp, damp, standings, mulberry } from './logic.js';
import { makeJet } from './jets.js';
import { sfx, createEngine, buzz } from './audio.js';

const V3 = THREE.Vector3;
const G = 9.81;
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
    this.tmp3 = {};
    this.aiGrip = { easy: 0.78, normal: 0.88, hard: 0.95 }[this.diff] || 0.88;
    this.camDir = new V3();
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
    this.initBody(r, e);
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
      this.collide();
      for (const r of this.racers) {
        this.hover(r, dt);
        if (r.kind === 'player' || (r.kind === 'bot' && this.simBots)) this.countLaps(r);
      }
      this.sendNet();
    }
    this.render(dt);
  }

  /** Lets an online race start its countdown. */
  release() {
    this.held = false;
  }

  /* ---------- physics ----------
     Each jet is a rigid body sliding on a cushion of air, worked out in the track's own frame:
     d (metres along the lap), n = x·HW (metres right of the centre line) and psi (nose angle from the
     track direction, + = right). Body velocity: u forward, w sideways (+ = right), yaw rate yr.
     Forces: engine thrust, air drag (quadratic, so top speed is where thrust = drag; a slipstream
     cuts it), sideways grip from the hover pads that saturates (past it the jet slides: a drift),
     yaw thrusters for steering plus tail fins that turn the nose into the slide, gravity on slopes,
     and a hover spring that only pushes (go over a crest fast and the jet leaves the road). */
  initBody(r, e) {
    const ph = r.ph,
      sh = (e.jet && e.jet.shape) || {};
    r.m = 1 + ((sh.len || 1) - 1) * 1.5 + ((sh.engines || 2) - 2) * 0.12; // heavier jets win shoves
    r.P = {
      A: ph.accel, // thrust per mass at standstill, m/s²
      lat: G * (2.2 + ph.grip * 5), // most sideways grip, m/s² (≈ 6–8 g)
      rMax: ph.steer * 0.9, // fastest turn the yaw thrusters can hold, rad/s
    };
    r.u = r.w = r.yr = r.psi = 0;
    r.sd = 0;
    r.vy = 0;
    r.y = this.path.at(r.d, this.tmp).y + HOVER;
    r.air = 0;
    r.stuck = 0;
    r.trav = new V3(0, 0, 1);
  }

  /** Boost pads and slipstream (shared by players and bots). */
  stats(r, dt) {
    const s = ((r.d % this.L) + this.L) % this.L;
    this.path.pads.forEach((p, k) => {
      if (Math.abs(s - p.s) < 5 && Math.abs(r.x - p.lane) < 0.32 && r.padAt !== k && !r.air) {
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
    // slipstream: in the still air right behind another jet
    let drafting = false;
    for (const o of this.racers)
      if (o !== r) {
        const dz = o.d - r.d;
        if (dz > 6 && dz < 34 && Math.abs(o.x - r.x) < 0.3) drafting = true;
      }
    r.draft = clamp(r.draft + (drafting ? dt * 1.5 : -dt * 2), 0, 1);
    if (r.draft > 0.7 && r.kind === 'player') this.say('Slipstream', 'draft', 3);
  }

  /** One physics step. c: { steer -1..1, throttle 0..1, brake, top (m/s the engine is tuned for) } */
  integrate(r, dt, c) {
    const P = r.P,
      a = this.path.at(r.d, this.tmp);
    const k = a.k,
      n = r.x * HW,
      gravel = Math.abs(r.x) > XEDGE,
      inAir = r.air > 0;
    // along the nose: thrust, drag, air brakes, gravity on slopes
    const cd = (P.A / (c.top * c.top)) * (1 - 0.22 * r.draft) * (gravel ? 1.9 : 1);
    let fu = P.A * c.throttle * (r.boosting ? 1.9 : 1) - cd * r.u * Math.abs(r.u);
    if (c.brake && r.u > 0) fu -= 34;
    if (!inAir) fu -= G * this.slope(r.d) * Math.cos(r.psi);
    // sideways: the hover pads grip the road up to a limit, then the jet slides
    const cap = P.lat * (gravel ? 0.7 : 1) * (inAir ? 0.12 : 1);
    const fw = -clamp(8 * r.w, -cap, cap);
    // yaw: thrusters chase the steering, fins turn the nose into a slide
    const auth = 0.3 + 0.7 * Math.min(1, Math.abs(r.u) / 35);
    const rCmd = c.steer * P.rMax * auth;
    r.yr += ((rCmd - r.yr) * (inAir ? 2 : 7) + 0.05 * r.w * Math.min(1, Math.abs(r.u) / 40)) * dt;
    // body-frame equations of motion (the frame turns with the jet)
    r.u += (fu + r.w * r.yr) * dt;
    r.w += (fw - r.u * r.yr) * dt;
    if (r.u < -6) r.u = -6;
    if (c.brake && r.u < 0.5 && r.u > -0.5) r.u = 0;
    // move along the track frame
    const cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    const vs = r.u * cs - r.w * sn,
      vn = r.u * sn + r.w * cs;
    r.sd = vs / Math.max(0.3, 1 - n * k);
    r.d += r.sd * dt;
    r.x += (vn * dt) / HW;
    r.psi += (r.yr - k * r.sd) * dt;
    if (r.psi > Math.PI) r.psi -= 2 * Math.PI;
    if (r.psi < -Math.PI) r.psi += 2 * Math.PI;
    r.v = Math.hypot(r.u, r.w);
    this.walls(r, dt, a);
    // a jet that has spun round and stopped gets put back facing the right way
    r.stuck = this.state === 'race' && r.sd < 4 && !r.done ? r.stuck + dt : 0;
    if (r.stuck > 3.5) {
      r.stuck = 0;
      r.psi = r.yr = r.w = 0;
      r.u = 20;
      if (r.kind === 'player') this.say('Back on track', 'draft');
    }
  }

  /** Road slope (rise per metre) at a distance. */
  slope(d) {
    return (this.path.at(d + 2, this.tmp3).y - this.path.at(d - 2, this.tmp3).y) / 4;
  }

  /** The hover cushion: a spring-damper that can only push, against gravity. */
  hover(r, dt) {
    const road = this.path.at(r.d, this.tmp3).y,
      vRoad = this.slope(r.d) * r.sd;
    let h = r.y - road;
    let ay = -G;
    const push = G + 190 * (HOVER - h);
    if (push > 0 && h < HOVER * 2) ay += push - 9 * (r.vy - vRoad);
    r.vy += ay * dt;
    r.y += r.vy * dt;
    h = r.y - road;
    if (h < 0.4) {
      // hit the road: belly scrape
      const hit = vRoad - r.vy;
      r.y = road + 0.4;
      r.vy = vRoad + Math.max(0, hit) * 0.2;
      if (hit > 4 && r.kind === 'player') {
        this.shake = Math.max(this.shake, Math.min(0.8, hit * 0.06));
        sfx.thud();
        r.u *= 0.97;
      }
    }
    const wasAir = r.air;
    r.air = h > HOVER + 0.9 ? r.air + dt : 0;
    if (r.kind === 'player' && wasAir > 0.45 && !r.air) this.say(`Air ${wasAir.toFixed(1)}s!`, 'pad', 2);
    r.hv = h;
  }

  /** What a computer driver does: follow a racing line, slow for corners, overtake. */
  aiInput(r, top, grip = this.aiGrip) {
    const P = r.P,
      u = Math.max(8, r.u);
    const look = this.path.at(r.d + 25 + u * 0.5, this.tmp2);
    let tx = clamp(look.k * 46, -0.62, 0.62) + r.bias * (1 - Math.min(1, Math.abs(look.k) * 60));
    for (const o of this.racers) {
      if (o === r) continue;
      const dz = o.d - r.d;
      if (dz > 0 && dz < 26 && Math.abs(o.x - r.x) < 0.55) tx = o.x + (o.x > r.x || o.x > 0.6 ? -0.62 : 0.62);
    }
    tx = clamp(tx, -0.9, 0.9);
    // fastest speed that still makes every corner in braking distance
    const latUse = P.lat * grip;
    let vmax = top * (r.boosting ? 1.38 : 1);
    for (let s = 0; s <= 170; s += 10) {
      const kk = Math.abs(this.path.at(r.d + s, this.tmp2).k);
      const vc = Math.sqrt(latUse / Math.max(kk, 1e-4));
      vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * 26 * s));
    }
    // steer: hold the track's curve, plus correct heading towards the line
    const a = this.path.at(r.d, this.tmp2);
    const psiDes = Math.atan2((tx - r.x) * HW, Math.max(18, u * 0.75));
    const rDes = a.k * r.sd + 3 * (psiDes - r.psi) - 0.04 * r.w;
    const auth = (0.3 + 0.7 * Math.min(1, Math.abs(r.u) / 35)) * P.rMax;
    return {
      steer: clamp(rDes / auth + (0.3 * (rDes - r.yr)) / auth, -1, 1),
      throttle: r.u > vmax ? 0 : 1,
      brake: r.u > vmax + 3,
      top,
    };
  }

  drivePlayer(r, dt, inp) {
    const ph = r.ph;
    if (r.done) return this.driveBot(r, dt, 0.8);
    this.stats(r, dt);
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
    this.integrate(r, dt, { steer: inp.steer, throttle: 1, brake: inp.brake, top: ph.top });
    // facing the wrong way
    r.wrong = Math.abs(r.psi) > 1.9 && !r.air ? (r.wrong || 0) + dt : 0;
    if (r.wrong > 1) this.say('Wrong way!', 'lap', 2.5);
    this.pickCoins(r);
  }

  driveBot(r, dt, mult) {
    const ph = r.ph;
    this.stats(r, dt);
    let top;
    if (mult === undefined) {
      top = this.aiTop * r.sp;
      // keep the race close: a little faster when far behind the humans, a little slower when far ahead
      const ref = this.refD();
      if (ref !== null) {
        const gap = ref - r.d;
        // only past 80 m, and gently, so places still mean something
        const g = Math.max(0, Math.abs(gap) - 80);
        top *= gap > 0 ? 1 + Math.min(0.035, g / 4000) : 1 - Math.min(0.03, g / 4000);
      }
    } else top = ph.top * mult;
    const look = this.path.at(r.d + 60, this.tmp2);
    if (r.bt > 0) r.bt -= dt;
    else if (r.boost > 0.55 && Math.abs(look.k) < 0.004 && mult === undefined && this.rnd() < dt * 0.6) {
      r.bt = 1.1;
      r.boost -= 0.45;
    }
    r.boost = Math.min(1, r.boost + dt * (ph.boostRefill + r.draft * 0.12));
    r.boosting = r.bt > 0;
    this.integrate(r, dt, this.aiInput(r, top));
  }

  refD() {
    let best = null;
    for (const r of this.racers)
      if ((r.kind === 'player' || r.kind === 'remote') && !r.done)
        best = best === null ? r.d : Math.max(best, r.d);
    return best;
  }

  /** Track-frame velocity of a racer: [along, sideways]. */
  vel(r) {
    const cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    return [r.u * cs - r.w * sn, r.u * sn + r.w * cs];
  }
  setVel(r, vs, vn) {
    const cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    r.u = vs * cs + vn * sn;
    r.w = -vs * sn + vn * cs;
  }

  /** The barriers: bounce off, lose speed to friction, get the nose shoved straight. */
  walls(r, dt, a) {
    r.scrape = Math.max(0, r.scrape - dt);
    if (Math.abs(r.x) <= XWALL) return;
    const s = Math.sign(r.x);
    r.x = s * XWALL;
    let [vs, vn] = this.vel(r);
    const hit = vn * s; // m/s into the wall
    if (hit > 0) {
      vn = -s * hit * 0.3; // bounce
      vs = Math.max(0, vs - hit * 0.35); // friction while hitting
    }
    vs -= vs * 0.55 * dt; // scraping along it
    this.setVel(r, vs, vn);
    if (r.psi * s > 0) r.yr -= s * (0.8 + Math.max(0, hit) * 0.05); // the wall turns the nose away
    r.scrape = 0.15;
    if (r.kind === 'player') {
      this.shake = Math.max(this.shake, 0.2 + Math.min(0.8, Math.max(0, hit) * 0.05));
      if (hit > 7 && this.clock - (this.lastHit || 0) > 0.3) {
        this.lastHit = this.clock;
        sfx.thud();
        buzz(Math.min(120, 20 + hit * 5), this.settings.vib);
      }
      const n = 1 + Math.min(4, Math.floor(Math.max(0, hit) / 5));
      for (let i = 0; i < n; i++)
        if (this.rnd() < 0.7) {
          const tip = r.pos.clone().addScaledVector(new V3(a ? a.sx : 0, 0, a ? a.sz : 0), s * 3.4);
          tip.y -= 0.2;
          this.spark(tip, r.fwd.clone().multiplyScalar(-0.5));
        }
    }
  }

  pickCoins(r) {
    const s = ((r.d % this.L) + this.L) % this.L;
    const coins = this.world.coins.list;
    for (let k = 0; k < coins.length; k++) {
      const c = coins[k],
        pc = this.path.coins[k];
      if (!c.on || Math.abs(pc.s - s) > 2.6 || Math.abs(pc.lane - r.x) > 0.32 || r.air) continue;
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
    const was = r.d;
    r.d = Math.abs(pd - r.d) > 60 ? pd : damp(r.d, pd, 10, dt);
    r.x = damp(r.x, n.x, 10, dt);
    r.psi = damp(r.psi, n.h || 0, 10, dt);
    r.v = r.u = n.v;
    r.w = 0;
    r.yr = n.yr || 0;
    r.sd = dt > 0 ? clamp((r.d - was) / dt, 0, 200) : n.v;
    r.boosting = !!n.b;
    if (n.fin && !r.done) {
      r.done = true;
      r.finishTime = n.fin;
    }
  }

  /** Jets as discs that bump: momentum and mass, a little bounce, and spin from off-centre hits. */
  collide() {
    const rs = this.racers,
      R = 2.7,
      local = (r) => r.kind === 'player' || (r.kind === 'bot' && this.simBots);
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const A = rs[i],
          B = rs[j];
        const ds = B.d - A.d;
        if (Math.abs(ds) > 2 * R) continue;
        const dn = (B.x - A.x) * HW,
          dist = Math.hypot(ds, dn);
        if (dist >= 2 * R || dist < 1e-4) continue;
        const nx = ds / dist,
          ny = dn / dist; // from A to B, in (along, sideways)
        const la = local(A),
          lb = local(B);
        if (!la && !lb) continue;
        const ia = la ? 1 / A.m : 0,
          ib = lb ? 1 / B.m : 0;
        // push apart
        const pen = 2 * R - dist;
        A.d -= (pen * nx * ia) / (ia + ib);
        A.x -= (pen * ny * ia) / (ia + ib) / HW;
        B.d += (pen * nx * ib) / (ia + ib);
        B.x += (pen * ny * ib) / (ia + ib) / HW;
        const va = this.vel(A),
          vb = this.vel(B);
        const rel = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * ny;
        if (rel >= 0) continue;
        const J = (-(1 + 0.3) * rel) / (ia + ib);
        if (la) {
          this.setVel(A, va[0] - J * ia * nx, va[1] - J * ia * ny);
          A.yr += this.spin(A, nx, ny, -J * ia);
        }
        if (lb) {
          this.setVel(B, vb[0] + J * ib * nx, vb[1] + J * ib * ny);
          B.yr += this.spin(B, -nx, -ny, J * ib);
        }
        const hit = -rel;
        if (
          hit > 3 &&
          (A.kind === 'player' || B.kind === 'player') &&
          this.clock - (this.lastHit || 0) > 0.3
        ) {
          this.lastHit = this.clock;
          sfx.thud();
          this.shake = Math.max(this.shake, Math.min(0.9, 0.2 + hit * 0.06));
          buzz(Math.min(120, 20 + hit * 6), this.settings.vib);
        }
      }
  }

  /** Yaw kick from an impulse dv (per mass) along (nx, ny) hitting the contact point at (nx, ny)·R. */
  spin(r, nx, ny, dv) {
    const cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    // contact point and impulse in the jet's own frame (forward, right)
    const pf = 2.7 * (nx * cs + ny * sn),
      pr = 2.7 * (-nx * sn + ny * cs);
    const jf = dv * (nx * cs + ny * sn),
      jr = dv * (-nx * sn + ny * cs);
    return clamp(((pf * jr - pr * jf) / 14) * 1.2, -2.5, 2.5);
  }

  countLaps(r) {
    const L = this.L;
    while (!r.done && r.d >= (r.lapsDone + 1) * L) {
      r.lapsDone++;
      const over = (r.d - r.lapsDone * L) / Math.max(1, r.sd);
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
        h: +p.psi.toFixed(3),
        yr: +p.yr.toFixed(2),
        v: +p.sd.toFixed(2),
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
            +r.sd.toFixed(2),
            r.boosting ? 1 : 0,
            r.done ? +r.finishTime.toFixed(3) : 0,
            +r.psi.toFixed(3),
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
    // a faint shimmer on top of the hover physics
    const wob = 0.06 * Math.sin(this.clock * 4.2 + r.sp * 40);
    r.pos.set(a.x + a.sx * r.x * HW, r.y + wob, a.z + a.sz * r.x * HW);
    // nose: the track direction turned by psi; travel: the direction it is actually moving
    const cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    r.fwd.set(a.tx * cs + a.sx * sn, a.ty, a.tz * cs + a.sz * sn).normalize();
    const [vs, vn] = this.vel(r),
      sp = Math.hypot(vs, vn);
    if (sp > 3) r.trav.set((a.tx * vs + a.sx * vn) / sp, a.ty, (a.tz * vs + a.sz * vn) / sp).normalize();
    else r.trav.copy(r.fwd);
    r.side = r.side || new V3();
    r.side.set(a.sx, 0, a.sz);
    const g = r.jet.group;
    g.position.copy(r.pos);
    g.lookAt(r.pos.x + r.fwd.x, r.pos.y + r.fwd.y, r.pos.z + r.fwd.z);
    // bank into the turn like an aircraft (from sideways acceleration), nose up when rising off the road
    const bank = clamp((r.u * r.yr) / G, -6, 6) * 0.075 + r.w * 0.012;
    r.roll = damp(r.roll, clamp(bank, -0.6, 0.6), 8, dt);
    const lift = r.vy - this.slope(r.d) * r.sd;
    r.pitch = damp(r.pitch || 0, clamp(-lift * 0.03, -0.22, 0.18) + (r.boosting ? -0.035 : 0), 6, dt);
    r.jet.update({
      hv: r.hv + wob,
      tilt: r.roll,
      pitch: r.pitch,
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
      // a chase camera on a boom: it trails the way the jet is moving, so a drift shows the nose angled in
      if (!this.camInit || this.camDir.lengthSq() < 0.5) this.camDir.copy(f.trav);
      else this.camDir.lerp(f.trav, 1 - Math.exp(-(dt || 0.016) * 4)).normalize();
      const far = this.camMode === 'far',
        dir = this.camDir;
      want = f.pos
        .clone()
        .addScaledVector(dir, far ? -18 : -12.5)
        .addScaledVector(up, far ? 6.3 : 4.3);
      look = f.pos.clone().addScaledVector(dir, 16).addScaledVector(up, 1.2);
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
