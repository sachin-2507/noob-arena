// One race: jets, physics, computer drivers, collisions, pickups, laps, the camera and effects.
// Positions are "distance along the lap" (d, m) and "lateral offset" (x, road half-widths).
import { HW, XEDGE, XWALL, HOVER, DIFFS, STYLES } from './data.js';
import {
  clamp,
  damp,
  standings,
  mulberry,
  placeOf,
  spring,
  yawCap,
  startGrade,
  wobble,
  passSide,
  aiYawLimit,
  closingDecel,
  lapGap,
} from './logic.js';
import { makeJet } from './jets.js';
import { sfx, createEngine, buzz } from './audio.js';

const V3 = THREE.Vector3;
const G = 9.81;
const STEP = 1 / 60; // longest physics step: slower frames are split so the handling is the same at 30 and 144 fps
const CAM_WALL = HW + 6.2 - 1.3; // the camera stays this far (m) inside the barrier walls
const BRAKE = 24; // air brakes, m/s² (on top of the drag; the engine idles while braking)
const NEUTRAL = STYLES[2];
const AI_LOOK = 0.75,
  AI_GAIN = 3,
  AI_WD = 0.0;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Race {
  /**
   * o: { renderer, camera, def, path, world, entries: [{ id, name, jet, color, ph, kind: 'player'|'bot'|'remote' }],
   *      laps, diff, mode: 'race'|'trial'|'online', simBots, settings, assist (0..1, optional),
   *      ownSfx / ownEngine / ownFx (default true: set false once audio.js / fx.js handle the race events),
   *      on: { msg, finish, lap, coin, send, flash, fx(type, data) } }
   * Race events go to on.fx(type, data): 'boost' {r, on}, 'pad' {r}, 'wall' {r, hit, pos}, 'bump' {a, b, hit, pos},
   * 'takeoff' {r}, 'land' {r, air, hit}, 'lap' {r, lap}, 'finish' {r, place}, 'countdown' {n}, 'start' {r, grade},
   * 'overtake' {r, place, gained}.
   */
  constructor(o) {
    Object.assign(this, o);
    this.on = this.on || {};
    this.ownSfx = o.ownSfx !== false;
    this.ownEngine = o.ownEngine !== false;
    this.ownFx = o.ownFx !== false;
    this.L = this.path.L;
    this.state = 'intro';
    this.introT = 0;
    this.held = !!o.hold; // online: the countdown waits until every player has loaded
    this.cd = 3;
    this.t = 0; // race clock (s since GO)
    this.clock = 0;
    this.h = STEP;
    this.paused = false;
    this.shake = 0; // camera trauma 0..1
    this.camMode = this.settings.camera;
    this.pickups = 0;
    this.perfect = false;
    this.slow = 0;
    this.rnd = mulberry(Date.now() % 100000);
    this.D = DIFFS[this.diff] || DIFFS.normal;
    this.aiTop = 96 * this.D.ai;
    this.aiGrip = this.D.grip;
    this.tmp = {};
    this.tmp2 = {};
    this.tmp3 = {};
    this.racers = [];
    this.entries.forEach((e, k) => this.addRacer(e, k));
    this.player = this.racers.find((r) => r.kind === 'player');
    this.focus = this.player || this.racers[0];
    this.engine = this.ownEngine ? createEngine() : { set() {}, scrape() {}, stop() {} };
    this.lastSend = 0;
    this.msgCool = {};
    this.boostWasHeld = false;
    this.camera.fov = 66;
    this.world.scene.add(this.camera);
    this.initCam();
    if (this.ownFx) this.initFx();
    this.world.setStartLights(0, false);
  }

  get assistLevel() {
    if (this.assist !== undefined) return this.assist;
    const s = this.settings.assist;
    return s === undefined ? 0.5 : +s;
  }

  addRacer(e, k) {
    const n = this.entries.length,
      slot = k; // grid slot: 0 is pole position
    const row = Math.floor(slot / 2),
      col = slot % 2 ? 1 : -1;
    const jet = makeJet(e.jet, e.color, {
      label: e.kind === 'player' ? null : e.name,
      seed: k * 1.7,
      quality: this.quality && this.quality.tier === 'low' ? 'low' : 'high',
      show: e.kind === 'player',
    });
    this.world.scene.add(jet.group);
    const D = this.D;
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
      // each bot has its own pace and style, so the field spreads out and races differently
      sp: 0.98 + (this.rnd() - 0.5) * 2 * D.spread,
      bias: (this.rnd() - 0.5) * 0.5,
      pers: e.kind === 'bot' ? STYLES[Math.floor(this.rnd() * STYLES.length)] : NEUTRAL,
      react: D.react[0] + this.rnd() * (D.react[1] - D.react[0]),
      wob: 0,
      padAt: -1,
      net: null,
      pos: new V3(),
      fwd: new V3(0, 0, 1),
      side: new V3(1, 0, 0),
      hv: HOVER,
      gone: false,
      scrape: 0,
      thr: 0,
      wasBoost: false,
      passT: 0,
      defT: -3,
      err: 0,
      errKind: 0,
      ctl: { steer: 0, throttle: 0, brake: false, top: 0 },
    };
    if (n === 1) r.x = 0;
    r.x0 = r.x;
    this.initBody(r, e);
    this.racers.push(r);
    return r;
  }

  removeRacer(id) {
    const r = this.racers.find((x) => x.id === id);
    if (!r) return;
    r.gone = true;
    this.world.scene.remove(r.jet.group);
    r.jet.dispose();
    this.racers = this.racers.filter((x) => x !== r);
    if (this.focus === r) this.focus = this.player || this.racers[0];
  }

  /** Sends a race event to whoever listens (sound, effects). */
  emit(type, data) {
    if (this.on.fx) this.on.fx(type, data);
  }

  /* ---------- effects (sparks and speed lines; off when fx.js draws them) ---------- */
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
  spark(p, dx, dz) {
    if (!this.ownFx) return;
    const P = this.sparkPos,
      Vv = this.sparkVel;
    for (let k = 0; k < 3; k++) {
      const i = this.sparkI++ % this.sparkLife.length,
        j = i * 3;
      P[j] = p.x;
      P[j + 1] = p.y;
      P[j + 2] = p.z;
      Vv[j] = dx * 8 + (this.rnd() - 0.5) * 6;
      Vv[j + 1] = 2 + this.rnd() * 5;
      Vv[j + 2] = dz * 8 + (this.rnd() - 0.5) * 6;
      this.sparkLife[i] = 0.4 + this.rnd() * 0.3;
    }
  }
  updateFx(dt) {
    if (!this.ownFx) return;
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
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i],
        j = i * 6;
      l.z += sp * dt;
      if (l.z > -2) l.z -= 60;
      a[j] = a[j + 3] = l.x;
      a[j + 1] = a[j + 4] = l.y;
      a[j + 2] = l.z;
      a[j + 5] = l.z - 2 - sp * 0.03;
    }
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
    // a moment of slow motion as you cross the line (solo races only: online clocks must agree)
    let sdt = dt;
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - dt);
      sdt = dt * (1 - 0.7 * smooth(0, 0.6, this.slow));
    }
    if (this.state === 'intro') {
      // online: hold the opening shot until the host says go, then everyone plays the intro together
      if (!this.held) this.introT += dt;
      if (this.clock > 1.2 && this.held && !this.waitSaid) {
        this.waitSaid = true;
        this.say('Waiting for players…', 'draft');
      }
      if (this.introT > 2.4 && !this.held) {
        this.state = 'count';
        this.lastN = 0;
      }
    } else if (this.state === 'count') {
      // 3, 2, 1 a second apart (lights 1, 3, 5), then all green
      this.cd -= dt;
      const n = Math.max(0, Math.ceil(this.cd));
      if (n !== this.lastN && n > 0) {
        this.lastN = n;
        this.world.setStartLights(7 - 2 * n, false);
        if (this.ownSfx) sfx.count();
        this.emit('countdown', { n });
      }
      // boost held as the lights go green is a jump start
      this.boostWasHeld = !!(inp && inp.boost) && this.cd < 0.45;
      if (this.cd <= 0) {
        this.state = 'race';
        this.lightsOn = true;
        this.world.setStartLights(5, true);
        if (this.ownSfx) sfx.go();
        this.emit('countdown', { n: 0 });
        this.say('GO!', 'go');
        if (this.player && this.boostWasHeld) {
          this.startChecked = true;
          this.player.bog = 0.6;
          this.say('Too early!', 'lap');
          this.emit('start', { r: this.player, grade: 'early' });
        }
      }
    }
    const racing = this.state === 'race' || this.state === 'finished';
    if (racing) {
      if (this.lightsOn && this.t > 2.5) {
        this.lightsOn = false;
        this.world.setStartLights(0, false);
      }
      const n = Math.max(1, Math.ceil(sdt / STEP - 1e-3)),
        h = sdt / n;
      this.h = h;
      for (let i = 0; i < n; i++) {
        this.t += h;
        for (const r of this.racers) {
          if (r.kind === 'player') this.drivePlayer(r, h, inp);
          else if (r.kind === 'bot' && this.simBots) this.driveBot(r, h);
          else this.followNet(r, h);
        }
        this.collide();
        for (const r of this.racers) {
          this.hover(r, h);
          if (r.kind === 'player' || (r.kind === 'bot' && this.simBots)) this.countLaps(r);
        }
      }
      for (const r of this.racers)
        if (r.boosting !== r.wasBoost) {
          r.wasBoost = r.boosting;
          this.emit('boost', { r, on: r.boosting });
        }
      this.trackPlace(dt);
      this.sendNet();
    }
    this.render(dt);
  }

  /** Lets an online race start its countdown. */
  release() {
    this.held = false;
  }

  /** The player's place: an 'overtake' event when it changes and holds for a moment (no flicker side by side). */
  trackPlace(dt) {
    const p = this.player;
    if (!p || p.done || this.state !== 'race' || this.racers.length < 2) return;
    const pl = placeOf(this.racers, p);
    if (this.place0 === undefined) this.place0 = pl;
    if (pl !== this.placeCand) {
      this.placeCand = pl;
      this.placeT = 0;
    } else this.placeT += dt;
    if (pl !== this.place0 && this.placeT > 0.3) {
      const gained = this.place0 - pl;
      this.place0 = pl;
      this.emit('overtake', { r: p, place: pl, gained });
    }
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
    r.airSaid = false;
    r.stuck = 0;
    r.bog = 0;
    r.trav = new V3(0, 0, 1);
  }

  /** Boost pads and slipstream (shared by players and bots). */
  stats(r, dt) {
    const s = ((r.d % this.L) + this.L) % this.L,
      pads = this.path.pads;
    for (let k = 0; k < pads.length; k++) {
      const p = pads[k];
      if (Math.abs(s - p.s) < 5 && Math.abs(r.x - p.lane) < 0.32 && r.padAt !== k && !r.air) {
        r.padAt = k;
        r.bt = Math.max(r.bt, 1.3);
        this.emit('pad', { r });
        if (r.kind === 'player') {
          if (this.ownSfx) sfx.pad();
          this.say('Boost pad!', 'pad');
          this.on.flash && this.on.flash();
          this.shake = Math.max(this.shake, 0.18);
        }
      }
    }
    if (r.padAt >= 0 && Math.abs(s - pads[r.padAt].s) > 20) r.padAt = -1;
    // slipstream: in the still air right behind another jet (strongest close up)
    let drafting = 0;
    for (const o of this.racers)
      if (o !== r) {
        const dz = lapGap(o.d - r.d, this.L);
        if (dz > 5 && dz < 36 && Math.abs(o.x - r.x) < 0.32) drafting = Math.max(drafting, dz < 22 ? 1 : 0.6);
      }
    r.draft = clamp(r.draft + (drafting ? dt * 1.6 * drafting : -dt * 2), 0, 1);
    if (r.draft > 0.7 && r.kind === 'player') this.say('Slipstream', 'draft', 3);
  }

  /** One physics step. c: { steer -1..1, throttle 0..1, brake, top (m/s the engine is tuned for), assist 0..1 } */
  integrate(r, dt, c) {
    const P = r.P,
      a = this.path.at(r.d, this.tmp);
    const k = a.k,
      n = r.x * HW,
      gravel = Math.abs(r.x) > XEDGE,
      inAir = r.air > 0;
    let throttle = c.throttle;
    if (r.bog > 0) {
      // jumped the start: the engine bogs down for a moment
      r.bog -= dt;
      throttle *= 0.35;
    }
    const braking = c.brake && r.u > 4;
    // braking cuts the engine (and any boost) and opens the air brakes: about 5 g at top speed with the
    // drag, still 2.5 g slow, whatever the jet (a strong engine used to outpull its own brakes)
    if (braking) throttle = 0;
    r.thr = throttle;
    // along the nose: thrust, drag, air brakes, gravity on slopes
    const cd = (P.A / (c.top * c.top)) * (1 - 0.22 * r.draft) * (gravel ? 1.9 : 1);
    let fu = P.A * throttle * (r.boosting ? 1.9 : 1) - cd * r.u * Math.abs(r.u);
    if (c.brake && r.u > 0) fu -= BRAKE;
    if (!inAir) fu -= G * this.slope(r.d) * Math.cos(r.psi);
    // sideways: the hover pads grip the road up to a limit, then the jet slides
    const lat = P.lat * (gravel ? 0.7 : 1);
    const cap = lat * (inAir ? 0.25 : 1); // in the air only the trim thrusters push sideways
    const fw = -clamp(8 * r.w, -cap, cap);
    // yaw: thrusters chase the steering (capped near the grip limit at speed, a little more on the
    // brakes so you can brake into a drift), fins turn the nose into a slide
    let rCmd = c.steer * yawCap(r.u, P.rMax * (braking ? 1.12 : 1), lat, braking ? 1.5 : 1.3);
    if (!inAir) {
      const ap = Math.abs(r.psi);
      // steering assist: with the stick near centre the nose follows part of the bend and lines up with the road
      if (c.assist && ap < 1.2) {
        const free = 1 - Math.min(1, Math.abs(c.steer) * 1.6);
        rCmd += free * c.assist * clamp(0.45 * k * r.sd - 0.9 * r.psi, -0.45, 0.45);
      }
      // spun round and slow: the thrusters swing the nose back to the right way
      if (ap > 1.05 && Math.abs(r.u) < 32) rCmd -= Math.sign(r.psi) * Math.min(2.2, (ap - 0.9) * 3);
    }
    const fin = 0.05 * r.w * Math.min(1, Math.abs(r.u) / 40);
    r.yr += ((rCmd - r.yr) * (inAir ? 3 : 7) + fin) * dt;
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
    // a jet that is stuck (wedged or spun and stopped) gets put back facing the right way
    r.stuck = this.state === 'race' && r.sd < 4 && !r.done ? r.stuck + dt : 0;
    if (r.stuck > 3) {
      r.stuck = 0;
      r.psi = r.yr = r.w = 0;
      r.x = clamp(r.x, -0.8, 0.8);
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
      if (hit > 4) {
        r.u *= 0.97;
        if (this.clock - (r.landAt || -1) > 0.4) {
          r.landAt = this.clock;
          this.emit('land', { r, air: 0, hit });
        }
        if (r.kind === 'player') {
          this.shake = Math.max(this.shake, Math.min(0.8, hit * 0.07));
          if (this.ownSfx) sfx.thud();
        }
      }
    }
    const wasAir = r.air;
    r.air = h > HOVER + 0.9 ? r.air + dt : 0;
    if (r.air > 0.1 && !r.airSaid) {
      r.airSaid = true;
      this.emit('takeoff', { r });
    }
    if (wasAir > 0 && !r.air && r.airSaid) {
      r.airSaid = false;
      const hit = Math.max(0, vRoad - r.vy);
      r.landAt = this.clock;
      this.emit('land', { r, air: wasAir, hit });
      if (r === this.focus) this.landJolt(wasAir, hit);
      if (r.kind === 'player' && wasAir > 0.45) this.say(`Air ${wasAir.toFixed(1)}s!`, 'pad', 2);
    }
    r.hv = h;
  }

  /** What a computer driver does: follow a racing line, slow for corners, draft, overtake and defend.
   *  Returns (and reuses) r.ctl: { steer, throttle, brake, top }. */
  aiInput(r, top, grip = r.grip || this.aiGrip) {
    const P = r.P,
      u = Math.max(8, r.u),
      pe = r.pers || NEUTRAL,
      path = this.path,
      aggro = this.D.aggro;
    const kA = path.at(r.d + 20 + u * 0.45, this.tmp2).k;
    const kB = path.at(r.d + 55 + u * 1.0, this.tmp2).k;
    const straight = Math.abs(kA) < 0.004 && Math.abs(kB) < 0.005;
    // racing line: out wide before a bend, clip the inside at the apex
    let tx = clamp(kA * 46 - kB * 18, -0.68, 0.68) + r.bias * (1 - Math.min(1, Math.abs(kA) * 60));
    // traffic: the jet ahead in our lane, the one chasing us, and anyone alongside
    let ahead = null,
      adz = 1e9,
      behind = null,
      bdz = 1e9,
      lo = -0.86,
      hi = 0.86;
    for (const o of this.racers) {
      if (o === r || o.gone) continue;
      const dz = lapGap(o.d - r.d, this.L),
        dx = o.x - r.x;
      // closing fast on a jet in the next lane (or it on us) counts as "alongside" already: neither
      // swerves across the other's nose
      const ax = Math.abs(dx),
        reachB = dz < 0 && ax > 0.3 ? Math.min(20, Math.max(0, o.u - r.u) * 0.8) : 0,
        reachF = dz > 0 && ax >= 0.5 ? Math.min(20, Math.max(0, r.u - o.u) * 0.8) : 0;
      if (dz < 6.5 + reachF && dz > -6.5 - reachB && ax < 1.25) {
        // leave a wing's width of air between us (the jets touch at 2 × 2.7 m)
        if (dx > 0) hi = Math.min(hi, o.x - 0.6);
        else lo = Math.max(lo, o.x + 0.6);
      } else if (dz > 0 && dz < 48 && Math.abs(dx) < 0.5 && dz < adz) {
        ahead = o;
        adz = dz;
      } else if (dz < 0 && -dz < 24 && -dz < bdz && Math.abs(dx) < 0.9) {
        behind = o;
        bdz = -dz;
      }
    }
    let lift = false,
      brake = false;
    r.passT = (r.passT || 0) - this.h;
    if (ahead) {
      const closing = r.u - ahead.u;
      if (r.passT <= 0 || r.passOn !== ahead) {
        r.passSide = passSide(ahead.x, kB);
        r.passOn = ahead;
        r.passT = 2.5;
      }
      const go = pe.attack * (0.4 + aggro);
      if (straight && pe.draft > 0.6 && adz > 12 && closing < 5 && go > 0.5)
        tx = ahead.x; // tuck into the slipstream
      else if (adz < 32) tx = ahead.x + r.passSide * (0.58 + 0.08 * go);
    } else if (behind && r.defT < -2.5 && pe.defend * aggro > 0.35 && behind.u > r.u + 1 && bdz < 18) {
      // defend once (no weaving): cover the side the attacker is going for, then hold that line
      r.defX = clamp(r.x + clamp(behind.x - r.x, -0.5, 0.5) * pe.defend, -0.8, 0.8);
      r.defT = 1.6;
    }
    r.defT = Math.max(-5, r.defT - this.h);
    if (r.defT > 0 && !ahead) tx = r.defX;
    if (r.err > 0 && r.errKind === 0) tx += Math.sign(kB || r.x || 1) * -0.3; // run a little wide
    // off the grid: hold your lane while the pack spreads out, then move over to the racing line
    if (r.lapsDone === 0 && this.t < 3.5) tx = r.x0 + (tx - r.x0) * smooth(1.2, 3.5, this.t);
    tx = lo > hi ? (lo + hi) / 2 : clamp(tx, lo, hi);
    if (ahead && Math.abs(r.x - ahead.x) < 0.48) {
      // still right behind it: don't ram it (time to contact)
      const closing = r.u - ahead.u + 1.5,
        need = closingDecel(closing, adz - 5.8);
      if (need > 5) lift = true;
      if (need > 16) brake = true;
    }
    r.aiTx = r.aiTx === undefined ? tx : damp(r.aiTx, tx, 4, this.h);
    if (lo <= hi) r.aiTx = clamp(r.aiTx, lo, hi); // never aim into a jet alongside, even while easing over
    // fastest speed that still makes every corner in braking distance
    const latUse = P.lat * grip,
      dec = 26 * pe.brake;
    let vmax = top * (r.boosting ? 1.38 : 1);
    for (let s = 0; s <= 170; s += 10) {
      const kk = Math.abs(path.at(r.d + s, this.tmp2).k);
      const vc = Math.min(Math.sqrt(latUse / Math.max(kk, 1e-4)), this.tmp2.vc * (0.95 + grip * 0.1));
      vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * dec * s));
    }
    // steer: hold the track's curve, plus correct heading towards the line
    // aim the direction of travel (not the nose: it may be sliding) at a point on the line ahead
    const ak = path.at(r.d, this.tmp2).k,
      cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    const beta = Math.atan2(r.u * sn + r.w * cs, Math.max(5, r.u * cs - r.w * sn));
    const betaDes = Math.atan2((r.aiTx - r.x) * HW, Math.max(18, u * AI_LOOK));
    let rDes = ak * r.sd + AI_GAIN * (betaDes - beta) - AI_WD * r.w;
    // a turn tighter than the pads can hold only slides wider: hold the most they grip, scrub speed instead
    const gripYaw = aiYawLimit(r.u, P.lat * (Math.abs(r.x) > 1.02 ? 0.7 : 1));
    if (Math.abs(rDes) > gripYaw * 1.08) {
      if (Math.abs(rDes) > gripYaw * 1.3 && r.u > 30) brake = true;
      lift = true;
      rDes = Math.sign(rDes) * gripYaw * 1.08;
    }
    // in the air steering can't change the way the jet goes: line the nose up with it, to land clean
    if (r.air > 0) rDes = ak * r.sd + 3 * Math.atan2(r.w, Math.max(5, r.u));
    const auth = yawCap(r.u, P.rMax, P.lat, 1.3);
    const c = r.ctl;
    c.steer = clamp(rDes / auth + (0.3 * (rDes - r.yr)) / auth, -1, 1);
    c.throttle = r.u > vmax || lift ? 0 : 1;
    c.brake = r.u > vmax + 3 || brake;
    c.top = top;
    c.assist = 0;
    return c;
  }

  drivePlayer(r, dt, inp) {
    const ph = r.ph;
    if (r.done) return this.driveBot(r, dt, 0.8);
    this.stats(r, dt);
    // a perfect start: press boost right as the lights go green (not before)
    if (!this.startChecked && inp.boost) {
      this.startChecked = true;
      const grade = startGrade(this.t, false);
      if (grade === 'perfect') {
        r.bt = 1.6;
        this.perfect = true;
        if (this.ownSfx) sfx.perfect();
        this.say('Perfect start!', 'perfect');
        this.shake = Math.max(this.shake, 0.25);
      } else if (grade === 'good') {
        r.bt = 0.7;
        this.say('Good start', 'pad');
      }
      if (grade) this.emit('start', { r, grade });
    }
    if (this.t >= 0.6) this.startChecked = true;
    const was = r.boosting;
    if (r.bt > 0) {
      r.bt -= dt;
      r.boosting = true;
    } else if (inp.boost && r.boost > (r.boosting ? 0 : 0.08)) {
      r.boosting = true;
      r.boost = Math.max(0, r.boost - dt / ph.boostCap);
    } else r.boosting = false;
    if (!r.boosting || r.bt > 0) r.boost = Math.min(1, r.boost + dt * (ph.boostRefill + r.draft * 0.12));
    if (r.boosting && !was && this.ownSfx) sfx.boost();
    const c = r.ctl;
    c.steer = clamp(inp.steer || 0, -1, 1);
    c.throttle = 1;
    c.brake = !!inp.brake;
    c.top = ph.top;
    c.assist = this.assistLevel;
    this.integrate(r, dt, c);
    // facing the wrong way
    r.wrong = Math.abs(r.psi) > 1.9 && !r.air ? (r.wrong || 0) + dt : 0;
    if (r.wrong > 1) this.say('Wrong way!', 'lap', 2.5);
    this.pickCoins(r);
  }

  driveBot(r, dt, mult) {
    const ph = r.ph,
      D = this.D,
      pe = r.pers || NEUTRAL,
      own = mult === undefined; // a real bot (not a finished player cruising home)
    this.stats(r, dt);
    let top;
    if (own) {
      top = this.aiTop * r.sp * pe.pace * (1 + r.wob);
      // keep the race close: a little faster when far behind the humans, a little slower when far ahead
      const ref = this.refD();
      if (ref !== null) {
        const gap = ref - r.d;
        // only past 80 m, and gently, so places still mean something
        const g = Math.max(0, Math.abs(gap) - 80);
        top *= gap > 0 ? 1 + Math.min(0.035, g / 4000) : 1 - Math.min(0.03, g / 4000);
      }
      if (r.lapsDone === this.laps - 1) top *= 1 + 0.012 * pe.attack; // last lap: everything left
    } else top = ph.top * mult;
    const kAhead = this.path.at(r.d + 60, this.tmp2).k,
      straight =
        Math.abs(kAhead) < 0.004 &&
        Math.abs(this.path.at(r.d, this.tmp2).k) < 0.004 &&
        Math.abs(r.psi) < 0.12;
    // small mistakes (more on easy): run wide, lift, or brake too late
    if (own && this.state === 'race') {
      if (r.err > 0) r.err -= dt;
      else if (this.rnd() < ((dt * D.mistakes) / 60) * (2 - pe.steady) * (straight ? 0.4 : 3)) {
        r.err = 0.5 + this.rnd() * 0.7;
        r.errKind = Math.floor(this.rnd() * 3);
      }
    }
    // boost: on straights, more when attacking, defending or on the last lap
    if (r.bt > 0) r.bt -= dt;
    else if (own && this.t > r.react && r.boost > 0.45 && straight) {
      const near = r.passOn && r.passT > 0 && r.passOn.d - r.d < 40,
        last = r.lapsDone === this.laps - 1;
      const want =
        D.boost * (0.25 + (near ? 1.2 * pe.attack : 0) + (last ? 0.8 : 0) + (r.defT > 0 ? 0.6 : 0));
      if (this.rnd() < dt * want) {
        r.bt = 0.9 + this.rnd() * 0.5;
        r.boost -= 0.4;
      }
    }
    r.boost = Math.min(1, r.boost + dt * (ph.boostRefill + r.draft * 0.12));
    r.boosting = r.bt > 0;
    const late = r.err > 0 && r.errKind === 2;
    const c = this.aiInput(r, top, (own ? this.aiGrip * pe.grip : 0.92) * (late ? 1.12 : 1));
    if (own && this.t < r.react) c.throttle = 0; // reaction time off the line
    if (r.err > 0 && r.errKind === 1) c.throttle *= 0.4;
    this.integrate(r, dt, c);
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

  /** The barriers: bounce off, lose some speed to friction, get the nose turned along the wall. */
  walls(r, dt, a) {
    r.scrape = Math.max(0, r.scrape - dt);
    if (Math.abs(r.x) <= XWALL) return;
    const s = Math.sign(r.x);
    r.x = s * XWALL;
    const cs = Math.cos(r.psi),
      sn = Math.sin(r.psi);
    let vs = r.u * cs - r.w * sn,
      vn = r.u * sn + r.w * cs;
    const hit = vn * s; // m/s into the wall
    if (hit > 0) {
      vn = -s * hit * 0.3; // bounce
      vs = Math.max(0, vs - hit * 0.22); // friction while hitting
      if (r.psi * s > 0) r.yr -= s * (0.4 + hit * 0.03); // the wall turns the nose away
    }
    vs -= vs * 0.4 * dt; // scraping along it
    this.setVel(r, vs, vn);
    if (r.psi * s > 0.05) r.yr = damp(r.yr, -s * 0.6, 8, dt); // nose into the wall: swing it along
    r.scrape = 0.15;
    const now = this.clock;
    if (hit > 2 && now - (r.wallAt || -1) > 0.12) {
      r.wallAt = now;
      const pos = new V3(
        a.x + a.sx * (s * XWALL * HW + s * 2.6),
        r.y - 0.3,
        a.z + a.sz * (s * XWALL * HW + s * 2.6),
      );
      this.emit('wall', { r, hit, pos });
    }
    if (r.kind === 'player') {
      this.shake = Math.max(this.shake, 0.12 + Math.min(0.7, Math.max(0, hit) * 0.045));
      if (hit > 7 && this.clock - (this.lastHit || 0) > 0.3) {
        this.lastHit = this.clock;
        if (this.ownSfx) sfx.thud();
        buzz(Math.min(120, 20 + hit * 5), this.settings.vib);
      }
      if (this.ownFx) {
        const nS = 1 + Math.min(4, Math.floor(Math.max(0, hit) / 5)),
          tmp = this.tmpV || (this.tmpV = new V3());
        for (let i = 0; i < nS; i++)
          if (this.rnd() < 0.7) {
            tmp.set(r.pos.x + a.sx * s * 3.4, r.pos.y - 0.2, r.pos.z + a.sz * s * 3.4);
            this.spark(tmp, -r.fwd.x * 0.5, -r.fwd.z * 0.5);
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
    // n.ip: main.js already smoothed it (SnapBuffer), so no second damping (that only adds lag)
    r.d = n.ip ? pd : Math.abs(pd - r.d) > 60 ? pd : damp(r.d, pd, 10, dt);
    r.x = n.ip ? n.x : damp(r.x, n.x, 10, dt);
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
        const ds = lapGap(B.d - A.d, this.L); // a lapped jet is still solid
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
        if (hit > 2 && this.clock - (A.bumpAt || -1) > 0.15 && this.clock - (B.bumpAt || -1) > 0.15) {
          A.bumpAt = B.bumpAt = this.clock;
          const pos = new V3().copy(A.pos).add(B.pos).multiplyScalar(0.5);
          this.emit('bump', { a: A, b: B, hit, pos });
        }
        if (
          hit > 3 &&
          (A.kind === 'player' || B.kind === 'player') &&
          this.clock - (this.lastHit || 0) > 0.3
        ) {
          this.lastHit = this.clock;
          if (this.ownSfx) sfx.thud();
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
      if (r.kind === 'bot') r.wob = (this.rnd() - 0.5) * 0.03 * (1.6 - (r.pers || NEUTRAL).steady);
      if (r.lapsDone >= this.laps) {
        r.done = true;
        r.finishTime = at;
        this.emit('finish', { r, place: placeOf(this.racers, r) });
        if (r.kind === 'player') this.playerFinished();
      } else {
        this.emit('lap', { r, lap: r.lapsDone });
        if (r.kind === 'player') {
          this.world.coins.showAll();
          if (this.on.lap) this.on.lap(r.lapsDone, lt);
          if (r.lapsDone === this.laps - 1) {
            if (this.ownSfx) sfx.final();
            this.say('Final lap!', 'lap');
          } else {
            if (this.ownSfx) sfx.lap();
            this.say(`Lap ${r.lapsDone + 1}`, 'lap');
          }
        }
      }
    }
  }

  playerFinished() {
    this.state = 'finished';
    this.finishedAt = this.clock;
    if (this.mode !== 'online') this.slow = 1.1;
    if (this.ownSfx) sfx.finish();
    const place = standings(this.racers).indexOf(this.player) + 1;
    this.say(
      this.mode === 'trial' ? 'Finished!' : `Finished ${place}${['th', 'st', 'nd', 'rd'][place] || 'th'}!`,
      'finish',
    );
    if (this.on.finish) this.finishTimer = setTimeout(() => this.on.finish(), 3200);
  }

  sendNet() {
    if (!this.on.send || this.clock - this.lastSend < 1 / 12) return;
    this.lastSend = this.clock;
    const p = this.player;
    if (p)
      this.on.send({
        t: 's',
        tm: +this.clock.toFixed(3),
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
          tm: +this.clock.toFixed(3),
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
    Object.assign(r.net || (r.net = {}), n);
    r.net.at = performance.now();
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
    const vs = r.u * cs - r.w * sn,
      vn = r.u * sn + r.w * cs,
      sp = Math.hypot(vs, vn);
    if (sp > 3) r.trav.set((a.tx * vs + a.sx * vn) / sp, a.ty, (a.tz * vs + a.sz * vn) / sp).normalize();
    else r.trav.copy(r.fwd);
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
      thrust: this.state === 'race' || this.state === 'finished' ? r.thr : 0.15,
      t: this.clock,
      dt,
    });
    return a;
  }

  render(dt) {
    for (const r of this.racers) this.place(r, dt);
    const f = this.focus;
    this.updateCamera(dt);
    this.unblock();
    // (tunnels are dark by themselves, see air.js; your eyes take a moment to get used to it)
    const tun = smooth(2, 30, this.path.tunnelDepth(f.d - 6));
    this.world.inside = tun;
    this.world.follow(f.pos);
    this.world.update(dt, this.camera);
    this.updateFx(dt);
    if (this.player && !this.paused) {
      const p = this.player;
      this.engine.set(clamp(p.v / 115, 0, 1), p.boosting, tun);
      this.engine.scrape(p.scrape > 0 ? 1 : 0);
    }
  }

  /* ---------- camera ---------- */
  initCam() {
    this.cam = {
      dir: new V3(),
      off: new V3(),
      pos: new V3(),
      want: new V3(),
      look: new V3(),
      from: new V3(),
      side: new V3(),
      y: 0,
      jolt: { x: 0, v: 0 },
      pull: 0,
      lead: 0,
      boostF: 0,
      blend: 1,
      init: false,
      mode: '',
    };
    this.camUp = new V3(0, 1, 0);
  }

  /** A landing pushes the camera down and lets it spring back. */
  landJolt(air, hit) {
    this.cam.jolt.v -= Math.min(7, hit * 0.45 + air * 2.5);
    if (hit > 3) this.shake = Math.max(this.shake, Math.min(0.6, hit * 0.05));
  }

  updateCamera(dt) {
    const cam = this.camera,
      f = this.focus,
      C = this.cam,
      up = this.camUp,
      want = C.want,
      look = C.look;
    let snap = !C.init,
      roll = 0,
      far = this.camMode === 'far',
      cockpit = false;
    if (this.state === 'intro') {
      // a slow swing round the jet on the grid
      const a = 1.9 - this.introT * 0.5;
      want.set(f.pos.x + Math.cos(a) * 24, f.pos.y + 6.5 + this.introT * 1.3, f.pos.z + Math.sin(a) * 24);
      look.copy(f.pos);
      snap = true;
      C.blend = 0;
    } else if (this.state === 'finished' && this.clock - this.finishedAt > 1.0) {
      // victory lap: circle the jet as it cruises home
      const a = (this.clock - this.finishedAt - 1) * 0.35;
      want
        .copy(f.pos)
        .addScaledVector(f.fwd, -9 * Math.cos(a))
        .addScaledVector(f.side, 12 * Math.sin(a));
      want.y += 3.5;
      look.copy(f.pos);
      snap = C.mode !== 'orbit';
      C.mode = 'orbit';
      if (snap) C.from.copy(C.pos);
      if (snap) C.blend = 0;
    } else if (this.camMode === 'cockpit') {
      cockpit = true;
      want.copy(f.pos).addScaledVector(f.fwd, 1.0).addScaledVector(up, 0.72);
      look.copy(want).addScaledVector(f.fwd, 20);
      roll = -f.roll * 0.55;
      C.mode = 'cockpit';
    } else {
      // a chase camera on a boom: it trails the way the jet is moving, so a drift shows the nose angled in
      const first = C.mode !== 'chase' || C.dir.lengthSq() < 0.5;
      if (first) {
        C.dir.copy(f.trav);
        C.y = f.y + (far ? 6.3 : 4.2);
        C.mode = 'chase';
      } else C.dir.lerp(f.trav, 1 - Math.exp(-dt * 4.5)).normalize();
      const dir = C.dir,
        sp = clamp(f.v / 110, 0, 1.3);
      // boost: the camera falls back a touch as the jet leaps away, then catches up
      C.pull = damp(C.pull, f.boosting ? 1.9 : 0, f.boosting ? 2.2 : 1.4, dt);
      const dist = (far ? 18 : 12) + sp * 1.3 + C.pull,
        height = (far ? 6.3 : 4.2) - sp * 0.45;
      // look into the bend ahead
      const kAhead = this.path.at(f.d + 18 + f.v * 0.35, this.tmp3).k;
      C.lead = damp(C.lead, clamp(kAhead * 480, -3.2, 3.2) + clamp(f.yr * 1.1, -1.4, 1.4), 3, dt);
      C.side.set(-dir.z, 0, dir.x).normalize(); // right of the camera direction
      // the offset from the jet is smoothed, not the world position, so speed itself adds no lag
      want.copy(dir).multiplyScalar(-dist);
      if (first) C.off.copy(want);
      else C.off.lerp(want, 1 - Math.exp(-dt * 11));
      // height follows the jet with a little lag (crests, landings), plus the landing spring
      C.y = damp(C.y, f.y + height, 7, dt);
      spring(C.jolt, 0, 110, 0.45, dt);
      want.copy(f.pos).add(C.off);
      want.y = Math.max(C.y + C.jolt.x, f.y + 1.2);
      // keep the camera inside the barrier walls (tunnels!)
      const at = this.path.at(f.d - dist * 0.9, this.tmp3),
        lat = (want.x - at.x) * at.sx + (want.z - at.z) * at.sz;
      if (Math.abs(lat) > CAM_WALL) {
        const fix = Math.sign(lat) * CAM_WALL - lat;
        want.x += at.sx * fix;
        want.z += at.sz * fix;
      }
      look
        .copy(f.pos)
        .addScaledVector(dir, 16)
        .addScaledVector(C.side, C.lead)
        .addScaledVector(up, 1.2 + C.jolt.x * 0.35);
      roll = -f.roll * 0.18;
    }
    // swoop from the intro shot (or into the finish orbit) instead of cutting
    if (snap && this.state === 'intro') C.pos.copy(want);
    else if (C.blend < 1) {
      C.blend = Math.min(1, C.blend + dt / (this.state === 'finished' ? 1.4 : 1.1));
      const e = C.blend * C.blend * (3 - 2 * C.blend);
      C.pos.copy(C.from).lerp(want, e);
    } else C.pos.copy(want);
    if (this.state === 'intro') {
      C.mode = 'intro';
      C.from.copy(C.pos);
    }
    C.init = true;
    cam.position.copy(C.pos);
    // shake: trauma that fades, shaped by smooth noise so it reads the same at 30 or 144 fps
    const g = !f.air && Math.abs(f.x) > XEDGE ? clamp(f.v / 60, 0, 1) * 0.22 : 0; // gravel rumble
    this.shake = Math.max(0, this.shake - dt * 1.7);
    const tr = Math.max(this.shake, g, f.boosting ? 0.14 : 0);
    if (tr > 0 && this.settings.shake !== false && dt > 0) {
      const s = tr * tr * (cockpit ? 0.35 : 0.6),
        t = this.clock;
      cam.position.x += wobble(t, 1) * s;
      cam.position.y += wobble(t, 2) * s * 0.8;
      cam.position.z += wobble(t, 3) * s * 0.5;
      roll += wobble(t, 4) * tr * tr * 0.025;
    }
    cam.lookAt(look);
    if (roll) cam.rotateZ(roll);
    // field of view: a little wider at speed, more on boost
    C.boostF = damp(C.boostF, f.boosting ? 1 : 0, f.boosting ? 5 : 2, dt);
    const fov =
      (cockpit ? 74 : far ? 60 : 64) +
      smooth(30, 115, f.v) * 6 +
      C.boostF * 6 +
      f.draft * 1.5 -
      (this.slow > 0 ? 4 * smooth(0, 0.6, this.slow) : 0);
    if (dt > 0) {
      cam.fov = damp(cam.fov, fov, 4, dt);
      cam.updateProjectionMatrix();
    }
  }

  /** The air shaking behind the nearest engines: [{ pos, size, k }], at most three (see post.js). */
  heat(camera) {
    const H = this.hot || (this.hot = [0, 1, 2].map(() => ({ pos: new V3(), size: 2.3, k: 0, d: 0 })));
    for (const h of H) {
      h.k = 0;
      h.d = 80 * 80;
    }
    for (const r of this.racers) {
      if (!r.jet.group.visible) continue;
      const d = r.pos.distanceToSquared(camera.position);
      const h = H.reduce((a, b) => (b.d > a.d ? b : a)); // the farthest one so far makes room
      if (d >= h.d) continue;
      h.d = d;
      h.k = r.jet.heat * 0.4;
      h.pos.copy(r.pos).addScaledVector(r.fwd, -(3 * r.jet.len + 2));
      h.size = 1.5 + r.jet.heat * 1.2;
    }
    return H;
  }

  /** A jet sitting right between the chase camera and yours would fill the screen: hide it while it does. */
  unblock() {
    const cam = this.camera.position,
      f = this.focus,
      chase = this.cam.mode === 'chase';
    const fx = f.pos.x - cam.x,
      fy = f.pos.y - cam.y,
      fz = f.pos.z - cam.z,
      fl = Math.hypot(fx, fy, fz) || 1;
    for (const r of this.racers) {
      if (r === f) continue;
      let hide = false;
      const vx = r.pos.x - cam.x,
        vy = r.pos.y - cam.y,
        vz = r.pos.z - cam.z;
      // name tags are sized in metres: fade them out up close (they would fill the screen) and far away
      const lab = r.jet.label;
      if (lab) {
        const dist = Math.hypot(vx, vy, vz),
          a = clamp((dist - 11) / 10, 0, 1) * clamp((220 - dist) / 60, 0, 1);
        lab.material.opacity = a;
        lab.visible = a > 0.02;
      }
      if (chase) {
        const along = (vx * fx + vy * fy + vz * fz) / fl,
          off = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - along * along));
        // hysteresis, so a jet on the edge doesn't flicker
        hide = along > -1 && along < fl - 5 && off < (r.camHid ? 4.4 : 3.4);
      }
      if (hide !== !!r.camHid) {
        r.camHid = hide;
        r.jet.group.visible = !hide;
      }
    }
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
    clearTimeout(this.finishTimer);
    this.engine.stop();
    if (this.ownFx) {
      this.camera.remove(this.lineObj);
      this.lineGeo.dispose();
      this.lineMat.dispose();
    }
    this.world.dispose();
  }
}
