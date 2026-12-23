// One race: the grid and the five red lights, every rider (you, the computer's, your friends'), contact, crashes and
// getting back on, track limits, yellow flags, lap and sector times, the cameras and the numbers for the screen.
// How a bike moves is in ride.js; how it looks in bikes.js and rider.js.
import { HW, DIFFS, TYRES, MY_NO } from './data.js';
import { clamp, damp, standings, mulberry, placeOf, startGrade, wobble, lapGap } from './logic.js';
import { gridSlot } from './track.js';
import { AIDS, newBody, rideStep, botStep, wake, pace, safeSpeeds } from './ride.js';
import { G, bestGear, rpmAt } from './phys.js';
import { makeBike } from './bikes.js';
import { makeRider } from './rider.js';

const V3 = THREE.Vector3;
const STEP = 1 / 60; // the longest step of the physics: the riding is the same at 30 and at 144 pictures a second
const MARKS = 24; // places round the lap where everyone's time is taken (gaps, sectors: every eighth)
const PENALTY = 3; // seconds for leaving the track too often
const LIMITS = [5, 6, 10]; // how often is too often: on Pro, Sport and Full aids
const OFF_FOR = [0.22, 0.3, 0.55]; // s outside before it counts
const SCRAMBLE = 10; // s after the lights in which nobody counts
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
/** What a picture between two steps of the physics is worked out from. */
const BLEND = ['d', 'x', 'psi', 'lean', 'wh', 'stop', 'slide', 'u'];

export class Race {
  /**
   * o: { camera, def, path, world, entries: [{ id, name, code, no, bike, color, ph, tyre, pace, kind: 'player' | 'bot' |
   *      'remote' }] in the order of the grid, laps, diff, mode: 'race' | 'trial' | 'champ' | 'online', simBots, settings,
   *      quality, seed (the same for everyone online), hold (wait for release()), ghost (a lap to ride against),
   *      on: { msg(text, kind), finish(), send(packet), fx(type, data) } }
   * What happens goes to on.fx(type, data): 'lights' {n}, 'go', 'launch' {r, grade}, 'shift' {r, up}, 'fall' {r, kind},
   * 'remount' {r}, 'wall' {r, hit, pos}, 'bump' {a, b, hit, pos}, 'limit' {r, n}, 'sector' {r, n, time, best, col},
   * 'lap' {r, lap, time, best}, 'finish' {r, place}, 'overtake' {r, place, gained}.
   */
  constructor(o) {
    Object.assign(this, o);
    this.on = this.on || {};
    this.L = this.path.L;
    this.state = 'intro';
    this.introT = 0;
    this.held = !!o.hold;
    this.t = 0; // seconds since the lights went out
    this.clock = 0; // seconds since it all began
    this.lights = 0;
    this.lightT = 0;
    this.acc = 0;
    this.paused = false;
    this.camMode = this.settings.camera;
    this.passes = 0;
    this.perfect = false;
    this.slow = 0;
    this.shake = 0;
    this.fade = 0; // black, 0..1 (getting back on the bike)
    this.rnd = mulberry(o.seed ?? Date.now() % 100000);
    this.hush = 0.7 + mulberry((o.seed ?? Date.now() % 9973) + 5)() * 1.5; // how long all five stay on
    this.D = DIFFS[this.diff] || DIFFS.normal;
    this.pace = pace(this.path, this.diff);
    this.safe = safeSpeeds(this.path);
    this.best = { lap: 0, sec: [0, 0, 0] }; // the fastest of everyone
    this.racers = [];
    this.tmp = {};
    this.tmp2 = {};
    this.entries.forEach((e, k) => this.add(e, k));
    this.player = this.racers.find((r) => r.kind === 'player') || null;
    this.focus = this.player || this.racers[0];
    this.bw = {
      path: this.path,
      pace: this.pace,
      D: this.D,
      riders: this.racers,
      rnd: this.rnd,
      t: 0,
      slow: false,
    };
    this.pw = { path: this.path, safe: this.safe, aids: 2, digital: true, manual: false };
    this.engine = { set() {}, stop() {} };
    this.lastSend = 0;
    this.camera.fov = 60;
    this.cam = {
      pos: new V3(),
      look: new V3(),
      dir: new V3(0, 0, 1),
      up: new V3(),
      mode: '',
      roll: 0,
      lead: 0,
      y: 0,
      tv: null,
      tvT: 0,
      in: 0,
    };
    this.tvs = tvCameras(this.path);
    if (this.player) this.guide = makeGuide(this.world.scene);
    if (o.ghost && o.ghost.length > 30) this.addGhost(o.ghost);
    this.rec = []; // this lap, for the ghost: [d, x, lean] ten times a second
    this.world.setStartLights(0);
    this.draw(0, 1);
  }

  /* ---------- who races ---------- */
  add(e, k) {
    const trial = this.mode === 'trial';
    const slot = trial ? { d: -60, x: 0 } : gridSlot(k);
    const mine = e.kind === 'player';
    const tier = this.quality ? this.quality.tier : 'high';
    const tyre = TYRES.find((t) => t.id === e.tyre) || TYRES[1];
    const bike = makeBike(e.bike, {
      color: e.color,
      no: e.no,
      code: e.code,
      tyre: tyre.color,
      quality: tier,
      mine,
      dash: mine,
    });
    const rider = makeRider({ def: e.bike, color: e.color, no: e.no, code: e.code });
    rider.mount(bike);
    this.world.scene.add(bike.group);
    const r = newBody({
      id: e.id,
      name: e.name,
      code: e.code,
      no: e.no,
      kind: e.kind,
      color: e.color,
      def: e.bike,
      ph: e.ph,
      tyre,
      bike,
      rider,
      d: slot.d,
      x: slot.x,
      react: this.D.react[0] + this.rnd() * (this.D.react[1] - this.D.react[0]),
      pace: (e.pace || 1) * (0.996 + this.rnd() * 0.008),
      nerve: 0.6 + this.rnd() * 0.8,
      bias: (this.rnd() - 0.5) * 0.5,
      lane: slot.x,
      cn: 0,
      heat: trial ? 0.8 : 0.55,
      done: false,
      out: false,
      finishTime: 0,
      pen: 0,
      limits: 0,
      offT: 0,
      falls: 0,
      ghost: 0,
      lapsDone: 0,
      lapStart: 0,
      lapTimes: [],
      best: 0,
      sec: [0, 0, 0], // best sectors
      mk: -1,
      T: [], // time at every mark passed
      bad: false, // this lap does not count
      net: null,
      pos: new V3(),
      fwd: new V3(0, 0, 1),
      side: new V3(-1, 0, 0),
      vel: new V3(),
      was: {},
      v: {}, // the body as it is drawn
      x1: { t: 0, steer: 0 },
      gone: false,
    });
    r.off = r.x - this.path.line[this.path.idx(r.d)];
    r.gear = 0;
    r.lat = 0;
    this.keep(r);
    if (!mine) r.tag = nameTag(r);
    if (r.tag) this.world.scene.add(r.tag);
    this.racers.push(r);
    return r;
  }

  removeRacer(id) {
    const r = this.racers.find((q) => q.id === id);
    if (!r || r.gone) return;
    r.gone = true;
    if (this.focus === r) this.focus = this.player || this.racers[0];
    if (r.done) {
      // over the line and home: the result stands, only the bike goes
      r.bike.group.visible = false;
      if (r.tag) r.tag.visible = false;
      return;
    }
    this.drop(r);
    this.racers = this.racers.filter((q) => q !== r);
    this.bw.riders = this.racers;
  }
  drop(r) {
    r.rider.dispose();
    r.bike.dispose();
    if (r.tag) {
      r.tag.removeFromParent();
      r.tag.material.map.dispose();
      r.tag.material.dispose();
    }
  }

  addGhost(lap) {
    const p = this.player;
    const bike = makeBike(p.def, { color: '#dfe3e6', no: p.no, code: 'BEST', quality: 'low' });
    bike.setFar(true);
    bike.mat.transparent = true;
    bike.mat.opacity = 0.32;
    bike.mat.depthWrite = false;
    bike.group.traverse((o) => (o.castShadow = false));
    this.world.scene.add(bike.group);
    this.shadow = { bike, lap, body: newBody() };
  }

  emit(type, data = {}) {
    if (this.on.fx) this.on.fx(type, data);
  }
  say(text, kind, cool = 0) {
    this.saidAt = this.saidAt || {};
    if (cool) {
      if (this.clock - (this.saidAt[kind] ?? -99) < cool) return;
      this.saidAt[kind] = this.clock;
    }
    if (this.on.msg) this.on.msg(text, kind);
  }

  /* ---------- time ---------- */
  /** One picture: as many steps of the physics as real time asks for, then everything where it is by then. */
  frame(dt, inp) {
    if (this.paused) return this.draw(0, 1);
    // a moment of slow motion when it goes wrong or as you cross the line (not online: the clocks must agree)
    let sdt = dt;
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - dt);
      sdt = dt * mix(1, 0.32, smooth(0, 0.35, this.slow));
    }
    this.acc = Math.min(this.acc + sdt, 0.25 * Math.max(1, this.rush || 1));
    const n = Math.floor(this.acc / STEP + 1e-6);
    for (let i = 0; i < n; i++) {
      this.step(STEP, inp);
      this.acc -= STEP;
    }
    this.draw(sdt, clamp(this.acc / STEP, 0, 1), dt);
  }

  keep(r) {
    for (const k of BLEND) r.was[k] = r[k];
  }

  step(h, inp) {
    this.clock += h;
    if (this.state === 'intro') this.intro(h, inp);
    else if (this.state === 'count') this.count(h, inp);
    const racing = this.state === 'race' || this.state === 'finished';
    if (!racing) {
      const p = this.player;
      if (p) {
        // on the grid: the engine sits on the limiter of the launch control while you hold the gas
        p.gas = damp(p.gas, inp.gas > 0.3 ? 1 : 0, 9, h);
        p.brake = 1 - p.gas * 0.6;
        p.rpm = damp(p.rpm, p.gas > 0.5 ? 12800 + 350 * Math.sin(this.clock * 40) : 5200, 7, h);
      }
      for (const r of this.racers)
        if (r !== p)
          r.rpm = damp(
            r.rpm,
            this.lights > 2
              ? 12500 + 400 * Math.sin(this.clock * 37 + r.no)
              : 5200 + 900 * Math.max(0, Math.sin(this.clock * 2 + r.no)) ** 6,
            6,
            h,
          );
      return;
    }
    this.t += h;
    this.bw.t = this.t;
    for (const r of this.racers) {
      if (r.gone) continue;
      this.keep(r);
      let fall = null;
      const sim = r.kind === 'player' || (r.kind === 'bot' && this.simBots);
      if (r.ghost > 0) r.ghost -= h;
      if (r.crash) this.sliding(r, h);
      else if (!sim) this.followNet(r, h);
      else {
        r.draft = damp(r.draft, wake(r, this.racers, this.L), 3.5, h);
        const g = r.gear;
        if (r.kind === 'player' && !r.done) fall = this.ride(r, h, inp);
        else if (this.t > r.react || r.kind === 'player') {
          this.bw.slow = r.done;
          fall = botStep(r, h, this.bw);
          this.bw.slow = false;
        }
        if (r.gear !== g) this.emit('shift', { r, up: r.gear > g });
        if (r.hitWall) {
          this.emit('wall', { r, hit: r.hitWall, pos: this.wallPos(r) });
          if (r === this.focus) this.shake = Math.max(this.shake, 0.3 + r.hitWall * 0.05);
          r.hitWall = 0;
        }
        if (fall) this.goDown(r, fall);
      }
    }
    this.contact();
    for (const r of this.racers)
      if (r.kind === 'player' || (r.kind === 'bot' && this.simBots)) this.timing(r);
    this.flags(h);
    this.places(h);
    this.record(h);
    this.sendNet();
  }

  intro(h, inp) {
    if (!this.held) this.introT += h;
    else if (this.clock > 1.2 && !this.waitSaid) {
      this.waitSaid = true;
      this.say('Waiting for the others…', 'info');
    }
    const solo = this.mode !== 'online';
    const any = inp.gas > 0.5 || inp.brake > 0.5 || inp.low;
    if (!any) this.letGo = true;
    if (
      this.held ||
      (this.introT < (this.mode === 'trial' ? 1.6 : 5.4) && !(solo && this.introT > 0.7 && any && this.letGo))
    )
      return;
    if (this.mode === 'trial') {
      // a flying lap: rolling out of the last corner
      this.state = 'race';
      const p = this.player;
      p.d = -150;
      p.x = this.path.line[this.path.idx(p.d)];
      p.u = Math.min(62, this.safe[this.path.idx(p.d)]);
      p.gear = bestGear(p.u, 2);
      this.keep(p);
      this.say('Flying lap', 'go');
      this.emit('go');
      return;
    }
    this.state = 'count';
    this.lightT = -0.5;
  }

  /** Five red lights, one after another; they go out together, and nobody knows when. */
  count(h, inp) {
    this.lightT += h;
    const n = clamp(Math.floor(this.lightT / 0.75) + (this.lightT >= 0 ? 1 : 0), 0, 5);
    if (n !== this.lights) {
      this.lights = n;
      this.world.setStartLights(n);
      this.emit('lights', { n });
    }
    if (this.lightT < 0.75 * 4 + this.hush) return;
    this.lights = 0;
    this.world.setStartLights(0);
    this.state = 'race';
    this.emit('go');
    this.gasHeld = inp.gas > 0.3;
    this.launch = this.gasHeld ? 'done' : null;
  }

  /* ---------- you ---------- */
  ride(r, h, inp) {
    const w = this.pw;
    const s = this.settings;
    w.aids = AIDS.findIndex((a) => a.id === s.aids);
    if (w.aids < 0) w.aids = 2;
    r.aids = w.aids;
    w.digital = inp.digital !== false;
    w.manual = s.gears === 'manual';
    if (!this.launch && inp.gas > 0.3) {
      // the gas opened just as the lights went out: that is worth a bike length or two
      const g = startGrade(this.t, false);
      this.launch = g || 'late';
      if (g === 'perfect' || g === 'good') {
        r.kick = g === 'perfect' ? 1.5 : 0.8;
        r.lowOn = true;
        this.perfect = g === 'perfect';
        this.say(g === 'perfect' ? 'Perfect start' : 'Good start', g === 'perfect' ? 'gold' : 'good');
      }
      this.emit('launch', { r, grade: this.launch });
    }
    const out = this.autopilot ? this.autopilot(r, w) : inp;
    const fall = rideStep(r, h, out, w);
    if (r.kick > 0) {
      r.kick -= h;
      if (r.u < 45) r.u += 1.9 * h * r.gas;
    }
    // wheels off the track (over the kerb): it counts once each time
    const off = r.under >= 2 && r.u > 14 && (this.mode === 'trial' || this.t > SCRAMBLE);
    const most = LIMITS[w.aids];
    if (off) {
      r.offT += h;
      if (r.offT > (this.mode === 'trial' ? 0.22 : OFF_FOR[w.aids]) && !r.offSaid) {
        r.offSaid = true;
        r.bad = true;
        if (this.mode === 'trial') this.say('Lap cancelled: track limits', 'bad');
        else {
          r.limits++;
          if (r.limits >= most) {
            r.pen += PENALTY;
            this.say(`Track limits: +${PENALTY} s`, 'bad');
          } else
            this.say(
              r.limits === most - 1 ? 'Track limits: last warning' : `Track limits ${r.limits}/${most - 1}`,
              'warn',
            );
        }
        this.emit('limit', { r, n: r.limits });
      }
    } else if (r.under === 0) {
      r.offT = 0;
      r.offSaid = false;
    }
    // the wrong way round
    r.wrong = Math.abs(r.psi) > 1.9 ? (r.wrong || 0) + h : 0;
    // stuck against something or facing the wrong way at a standstill: put back on the road
    r.stuck =
      (r.u < 2.5 && this.t > 6 && r.gas > 0.5) ||
      r.wrong > 2 ||
      (r.u < 7 && r.under >= 3 && r.gas > 0.5 && this.t > 6)
        ? (r.stuck || 0) + h
        : 0;
    if (r.stuck > 2.5) this.remount(r);
    return fall;
  }

  wallPos(r) {
    const f = Math.sign(r.x) || 1;
    return new V3()
      .copy(r.pos)
      .addScaledVector(r.side, f * 0.6)
      .setY(r.pos.y + 0.5);
  }

  /* ---------- crashes ---------- */
  /** Off: the bike goes its way, the rider theirs. kind: 'low' (washed out), 'high' (thrown), 'wall'. */
  goDown(r, kind) {
    if (r.crash || r.ghost > 0.6) return;
    this.pose(r, 1);
    const s = Math.sign(r.lean) || Math.sign(r.x) || 1;
    r.crash = {
      kind,
      t: 0,
      s,
      roll: r.lean,
      rollV: kind === 'high' ? -s * 7.5 : kind === 'wall' ? s * 3 : s * 2.2,
      yaw: 0,
      yawV: kind === 'low' ? s * (0.7 + this.rnd() * 1.6) : (this.rnd() - 0.5) * 7,
      y: 0,
      vy: kind === 'high' ? 2.6 : kind === 'wall' ? 2.2 : 0,
      hits: 0,
      stop: 0,
    };
    r.bike.setFar(false);
    r.bike.group.visible = true;
    r.rider.near(true);
    r.vel.copy(r.fwd).multiplyScalar(r.u);
    const out = new V3().copy(r.side).multiplyScalar(-s);
    r.rider.fall(this.world.scene, r.vel, kind, out);
    r.falls++;
    r.bad = true;
    r.risk = r.slide = r.slideV = r.shake = r.wh = r.whV = r.stop = r.leanV = 0;
    r.lowOn = false;
    if (kind === 'wall') r.u *= 0.35;
    this.emit('fall', { r, kind, u: r.u });
    if (r === this.player) {
      this.shake = 1;
      if (this.mode !== 'online') this.slow = 1.5;
      this.say(kind === 'high' ? 'Highside!' : kind === 'wall' ? 'Into the wall!' : 'Lost the front!', 'bad');
    }
  }

  /** The bike on its side (or cartwheeling) until it stops, and its rider over the same ground. */
  sliding(r, h) {
    const c = r.crash;
    const path = this.path;
    c.t += h;
    const at = path.at(r.d, this.tmp);
    const i = path.idx(r.d);
    r.under = path.under(i, r.x);
    const mu = [0.44, 0.44, 0.44, 0.55, 1.05][r.under];
    const u0 = r.u;
    if (c.y <= 0.01) r.u = Math.max(0, r.u - mu * G * h);
    const sp = Math.max(0.3, 1 - at.k * r.x);
    r.sd = (r.u * Math.cos(r.psi)) / sp;
    r.d += r.sd * h;
    r.x += r.u * Math.sin(r.psi) * h;
    r.psi -= at.k * r.sd * h;
    r.gas = r.brake = r.tuck = r.spin = 0;
    r.aLat = r.aLong = 0;
    r.rpm = damp(r.rpm, c.t < 1 ? 9000 : 0, 2, h);
    // the air fence catches it
    const f = Math.sign(r.x) || 1;
    const face = path.face(i, f) - 0.8;
    if (Math.abs(r.x) > face) {
      const vn = r.u * Math.sin(r.psi) * f;
      r.x = f * face;
      if (vn > 0.5) {
        const vs = r.u * Math.cos(r.psi) * 0.45;
        const back = -vn * 0.16;
        r.u = Math.hypot(vs, back);
        r.psi = Math.atan2(back * f, Math.max(0.01, vs));
        c.yawV += (this.rnd() - 0.5) * 9;
        c.vy = Math.min(3.4, vn * 0.2);
        this.emit('wall', { r, hit: vn, pos: this.wallPos(r), soft: path.soft(i, f) });
        if (r === this.focus) this.shake = Math.max(this.shake, Math.min(0.9, vn * 0.05));
      }
    }
    // up in the air, down again, over and over in the gravel
    c.vy -= G * h;
    c.y += c.vy * h;
    if (c.y < 0) {
      const hit = -c.vy;
      c.y = 0;
      c.vy = hit > 1.4 && c.hits < 5 ? hit * 0.42 : 0;
      if (hit > 1.4) {
        c.hits++;
        c.yawV += (this.rnd() - 0.5) * hit * 1.4;
        this.emit('scrape', { r, hit });
      }
    }
    if (r.under === 4 && u0 > 17 && c.y === 0 && this.rnd() < h * 5) {
      // it digs in and flips
      c.vy = 1.6 + this.rnd() * 2.2;
      c.rollV = c.s * (5 + this.rnd() * 6);
      this.emit('scrape', { r, hit: 4 });
    }
    c.yaw += c.yawV * h;
    c.yawV *= Math.exp(-(c.y > 0 ? 0.1 : r.u < 6 ? 3.5 : 0.7) * h);
    if (c.y > 0.02) c.roll += c.rollV * h;
    else {
      // lying down: on whichever side is nearer
      const TWO = Math.PI * 2;
      const near = (a) => a + Math.round((c.roll - a) / TWO) * TWO;
      const [p, q] = [near(1.4), near(-1.4)];
      const goal = Math.abs(p - c.roll) < Math.abs(q - c.roll) ? p : q;
      c.rollV += ((goal - c.roll) * 60 - c.rollV * 9) * h;
      c.roll += c.rollV * h;
    }
    const long = r === this.player ? 3.1 : 4.2;
    if (r.kind !== 'remote' && c.t > long && (r.u < 6 || c.t > long + 1.6)) this.remount(r);
  }

  /** Back on the bike and back on the road, rolling. */
  remount(r) {
    const path = this.path;
    if (r.crash) r.rider.mount(r.bike);
    r.crash = null;
    const i = path.idx(r.d);
    r.x = clamp(path.line[i], -HW + 1.5, HW - 1.5);
    r.off = r.x - path.line[i];
    r.offV = 0;
    delete r.lane;
    r.pass = 0;
    r.wide = null;
    r.fallAt = 0;
    const s = ((r.d % this.L) + this.L) % this.L;
    const nx = path.corners.findIndex((c) => c.a * path.ds > s);
    r.cn = nx < 0 ? 0 : nx;
    r.cnWas = undefined;
    Object.assign(r, {
      psi: 0,
      lean: 0,
      leanV: 0,
      slide: 0,
      slideV: 0,
      risk: 0,
      shake: 0,
      wh: 0,
      whV: 0,
      stop: 0,
      stuck: 0,
      wrong: 0,
      spin: 0,
      aLat: 0,
    });
    r.u = Math.min(24, this.safe[i]);
    r.gear = bestGear(r.u, 0);
    r.rpm = rpmAt(r.u, r.gear);
    r.heat = Math.min(r.heat, 0.6);
    r.ghost = 2.4;
    this.keep(r);
    if (r === this.focus) {
      this.fade = 1;
      this.cam.mode = '';
      this.slow = 0;
    }
    this.emit('remount', { r });
  }

  /** What a falling rider meets at a place: { y, mu } and, past the air fence, a push back (px, pz). */
  ground(r) {
    const path = this.path;
    const o = r.gr || (r.gr = { at: {}, d: r.d, out: { y: 0, mu: 0.6, px: 0, pz: 0 } });
    return (x, z) => {
      let a = path.at(o.d, o.at);
      for (let k = 0; k < 3; k++) {
        o.d += clamp((x - a.x) * a.tx + (z - a.z) * a.tz, -30, 30);
        a = path.at(o.d, o.at);
      }
      const lat = (x - a.x) * a.sx + (z - a.z) * a.sz;
      const i = path.idx(o.d);
      const g = o.out;
      g.y = a.y;
      g.mu = [0.5, 0.5, 0.5, 0.62, 1.15][path.under(i, lat)];
      const f = Math.sign(lat) || 1;
      const over = Math.abs(lat) - (path.face(i, f) - 0.15);
      g.px = over > 0 ? -a.sx * f * over : 0;
      g.pz = over > 0 ? -a.sz * f * over : 0;
      return g;
    };
  }

  /* ---------- elbows ---------- */
  contact() {
    const rs = this.racers;
    const me = (r) => r.kind === 'player' || (r.kind === 'bot' && this.simBots);
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const [A, B] = [rs[i], rs[j]];
        if (A.gone || B.gone || A.crash || B.crash || A.ghost > 0 || B.ghost > 0 || (!me(A) && !me(B)))
          continue;
        const ds = lapGap(B.d - A.d, this.L);
        const dx = B.x - A.x;
        if (Math.abs(ds) > 1.95 || Math.abs(dx) > 0.74) continue;
        const [back, front] = ds > 0 ? [A, B] : [B, A];
        const shut = back.u - front.u;
        let hit;
        if (Math.abs(ds) > 1.25 && Math.abs(dx) < 0.45) {
          // into the back of someone
          hit = Math.max(0, shut);
          if (me(back)) {
            back.u = Math.min(back.u, front.u - 0.4);
            back.d -= (1.95 - Math.abs(ds)) * 0.5;
          }
          if (hit > 6.5) {
            const aids = back.kind === 'player' && !back.done ? this.pw.aids : 1;
            if (me(back) && (back.kind === 'player' ? hit > [6.5, 11, 99][aids] : this.rnd() < 0.3))
              this.goDown(back, 'low');
            if (me(front) && front.kind === 'bot' && this.rnd() < 0.4) this.goDown(front, 'low');
          }
        } else {
          // side by side: shoulders
          const pen = 0.74 - Math.abs(dx);
          const f = Math.sign(dx) || 1;
          const [va, vb] = [this.sideways(A), this.sideways(B)];
          hit = Math.max(0, (va - vb) * f) + Math.abs(shut) * 0.1;
          const share = me(A) && me(B) ? 0.5 : 1;
          if (me(A)) this.shove(A, -f * pen * share, hit);
          if (me(B)) this.shove(B, f * pen * share, hit);
        }
        if (hit > 0.7 && this.clock - (A.bumpAt ?? -1) > 0.25 && this.clock - (B.bumpAt ?? -1) > 0.25) {
          A.bumpAt = B.bumpAt = this.clock;
          this.emit('bump', {
            a: A,
            b: B,
            hit,
            pos: new V3()
              .addVectors(A.pos, B.pos)
              .multiplyScalar(0.5)
              .setY(A.pos.y + 0.7),
          });
          if (A === this.focus || B === this.focus)
            this.shake = Math.max(this.shake, Math.min(0.8, 0.16 + hit * 0.06));
        }
      }
  }
  sideways(r) {
    return r.kind === 'player' ? r.u * Math.sin(r.psi) : r.offV || 0;
  }
  shove(r, m, hit) {
    r.x += m;
    if (r.kind === 'player' && !r.done) {
      r.psi += Math.sign(m) * Math.min(0.012, 0.25 / Math.max(10, r.u));
      r.shake = Math.max(r.shake, Math.min(0.8, 0.2 + hit * 0.1));
    } else {
      r.off += m;
      r.offV = (r.offV || 0) + Math.sign(m) * 0.5;
    }
  }

  /* ---------- the clock ---------- */
  timing(r) {
    const L = this.L;
    const part = L / MARKS;
    if (r.done) return;
    while (r.d >= (r.mk + 1) * part) {
      r.mk++;
      const at = this.t - (r.d - r.mk * part) / Math.max(1, r.sd || r.u);
      r.T[r.mk] = at;
      if (r.mk > 0 && r.mk % 8 === 0) this.sector(r, r.mk / 8 - 1, at);
      if (r.mk > 0 && r.mk % MARKS === 0) this.lapDone(r, at);
      else if (r.mk === 0 && this.mode === 'trial') {
        r.lapStart = at;
        r.bad = false;
        this.rec.length = 0;
        this.recT = 0;
      }
      if (r.done) return;
    }
  }
  /** Where the clock of this lap started. */
  sector(r, k, at) {
    const n = k % 3;
    const from = k % 3 === 0 ? r.lapStart : r.T[r.mk - 8];
    const time = at - from;
    const own = r.sec[n];
    const all = this.best.sec[n];
    // purple: the fastest of anyone; green: your own best; yellow: neither
    const col =
      !r.bad && (!all || time < all) ? 'purple' : !r.bad && (!own || time < own) ? 'green' : 'yellow';
    if (!r.bad) {
      if (!own || time < own) r.sec[n] = time;
      if (!all || time < all) this.best.sec[n] = time;
    }
    this.emit('sector', { r, n, time, own, col });
  }
  lapDone(r, at) {
    const time = at - r.lapStart;
    r.lapsDone++;
    r.lapTimes.push(time);
    r.lapStart = at;
    const first = this.mode !== 'trial' && r.lapsDone === 1;
    const counts = !r.bad;
    const was = r.best;
    if (counts && (!r.best || time < r.best)) {
      r.best = time;
      if (r === this.player) this.keepGhost();
    }
    const fastest = counts && !first && (!this.best.lap || time < this.best.lap);
    if (counts && (!this.best.lap || time < this.best.lap)) this.best = { ...this.best, lap: time, who: r };
    if (r === this.player) {
      this.rec = [];
      this.recT = 0;
    }
    r.bad = false;
    if (r.lapsDone >= this.laps) {
      r.done = true;
      r.finishTime = at + r.pen;
      this.emit('lap', { r, lap: r.lapsDone, time, was, fastest, counts });
      const place = placeOf(this.racers, r);
      this.emit('finish', { r, place });
      if (r === this.player) this.over(place);
      return;
    }
    this.emit('lap', { r, lap: r.lapsDone, time, was, fastest, counts });
    if (r === this.player) {
      if (r.lapsDone === this.laps - 1 && this.mode !== 'trial') this.say('Last lap', 'last');
      else if (fastest) this.say('Fastest lap', 'purple');
    }
  }
  over(place) {
    this.state = 'finished';
    this.finishedAt = this.clock;
    if (this.mode !== 'online') this.slow = 1.3;
    this.say(this.mode === 'trial' ? 'Chequered flag' : place === 1 ? 'You win!' : `P${place}`, 'finish');
    const p = this.player;
    p.off = p.x - this.path.line[this.path.idx(p.d)];
    p.offV = 0;
    const s = ((p.d % this.L) + this.L) % this.L;
    p.cn = Math.max(
      0,
      this.path.corners.findIndex((c) => c.a * this.path.ds > s),
    );
    this.finishTimer = setTimeout(() => this.on.finish && this.on.finish(), 4200);
  }

  /** Ten times a second where you are: your best lap comes back as a ghost. */
  record(h) {
    const p = this.player;
    if (!p || p.done || p.d < 0) return;
    this.recT = (this.recT || 0) + h;
    if (this.recT < this.rec.length * 0.1) return;
    this.rec.push([+(((p.d % this.L) + this.L) % this.L).toFixed(1), +p.x.toFixed(2), +p.lean.toFixed(2)]);
  }
  keepGhost() {
    this.bestLap = this.rec.slice();
  }

  /** Yellow panels before a fallen rider, green for a moment when it is clear. */
  flags(h) {
    const P = this.world.panels;
    if (!P) return;
    this.flagT = (this.flagT || 0) - h;
    if (this.flagT > 0) return;
    this.flagT = 0.15;
    this.panel = this.panel || P.at.map(() => '');
    this.clearT = this.clearT || P.at.map(() => 0);
    const down = this.racers.filter((r) => r.crash);
    const p = this.player;
    let yellow = false;
    P.at.forEach((s, i) => {
      let want = this.t < 7 ? 'green' : 'off';
      for (const r of down) {
        const gap = lapGap(r.d - s, this.L);
        if (gap > -40 && gap < 300) want = Math.floor(this.t / 0.3) % 2 ? 'yellow' : 'off';
        if (gap > -40 && gap < 300) this.clearT[i] = this.t + 3;
      }
      if (want === 'off' && !down.length && this.t < this.clearT[i]) want = 'green';
      if (want !== this.panel[i]) {
        this.panel[i] = want;
        P.set(i, want);
      }
    });
    if (p && !p.done && !p.crash)
      for (const r of down)
        if (r !== p && lapGap(r.d - p.d, this.L) > 0 && lapGap(r.d - p.d, this.L) < 380) yellow = true;
    this.yellow = yellow;
  }

  /** Your place: said when it changes and holds for a moment (no flicker side by side). */
  places(h) {
    const p = this.player;
    if (!p || p.done || this.state !== 'race' || this.racers.length < 2) return;
    const pl = placeOf(this.racers, p);
    if (this.place0 === undefined) {
      this.place0 = this.startPlace = pl;
      this.placeCand = pl;
    }
    if (pl !== this.placeCand) {
      this.placeCand = pl;
      this.placeT = 0;
    } else this.placeT += h;
    if (pl !== this.place0 && this.placeT > 0.45) {
      const gained = this.place0 - pl;
      this.place0 = pl;
      if (gained > 0) this.passes += gained;
      this.emit('overtake', { r: p, place: pl, gained });
    }
  }

  /* ---------- friends ---------- */
  followNet(r, h) {
    const n = r.net;
    if (!n) return;
    const was = r.d;
    const age = Math.min(0.5, (performance.now() - n.at) / 1000);
    const pd = n.d + n.v * age;
    r.d = n.ip || Math.abs(pd - r.d) > 60 ? pd : damp(r.d, pd, 10, h);
    r.x = n.ip ? n.x : damp(r.x, n.x, 10, h);
    r.psi = damp(r.psi, n.h || 0, 10, h);
    r.lean = damp(r.lean, n.l || 0, 16, h);
    const u0 = r.u;
    r.u = n.v;
    r.sd = clamp((r.d - was) / h, 0, 130);
    // hands and gears are worked out from the way it moves
    r.aLong = damp(r.aLong, (r.u - u0) / h, 4, h);
    r.gas = damp(r.gas, r.aLong > -1 && r.u > 3 ? 1 : 0, 8, h);
    r.brake = damp(r.brake, clamp(-r.aLong / 11, 0, 1), 8, h);
    r.aLat = G * Math.tan(r.lean);
    r.tuck = damp(r.tuck, r.gas > 0.6 && Math.abs(r.lean) < 0.4 && r.u > 32 ? 1 : 0, 3, h);
    r.gear = bestGear(r.u, r.gear, r.brake > 0.1);
    r.rpm = damp(r.rpm, rpmAt(r.u, r.gear), 24, h);
    r.under = this.path.under(this.path.idx(r.d), r.x);
    if (n.c && !r.crash) this.goDown(r, n.c === 2 ? 'high' : 'low');
    if (n.fin && !r.done) {
      r.done = true;
      r.finishTime = n.fin;
    }
  }
  applyNet(id, n) {
    const r = this.racers.find((q) => q.id === id);
    if (!r || r.kind === 'player' || (r.kind === 'bot' && this.simBots)) return;
    Object.assign(r.net || (r.net = {}), n);
    r.net.at = performance.now();
    if (r.crash && !n.c && r.crash.t > 1) this.remount(r);
  }
  sendNet() {
    if (!this.on.send || this.clock - this.lastSend < 1 / 12) return;
    this.lastSend = this.clock;
    const down = (r) => (r.crash ? (r.crash.kind === 'high' ? 2 : 1) : 0);
    const p = this.player;
    if (p)
      this.on.send({
        t: 's',
        tm: +this.clock.toFixed(3),
        d: +p.d.toFixed(2),
        x: +p.x.toFixed(2),
        h: +p.psi.toFixed(3),
        v: +(p.crash ? p.u : p.sd || p.u).toFixed(2),
        l: +p.lean.toFixed(3),
        c: down(p),
        fin: p.done ? +p.finishTime.toFixed(3) : 0,
        bl: p.best ? +p.best.toFixed(3) : 0,
      });
    if (this.simBots) {
      const l = this.racers
        .filter((r) => r.kind === 'bot')
        .map((r) => [
          r.id,
          +r.d.toFixed(2),
          +r.x.toFixed(2),
          +(r.sd || r.u).toFixed(2),
          +r.lean.toFixed(2),
          r.done ? +r.finishTime.toFixed(3) : 0,
          +r.psi.toFixed(3),
          down(r),
        ]);
      if (l.length) this.on.send({ t: 'b', tm: +this.clock.toFixed(3), l });
    }
  }
  /** Lets an online race begin. */
  release() {
    this.held = false;
  }

  /* ================================ pictures ================================ */
  /** Where a rider is between the last two steps (a: 0..1), and the bike there. */
  pose(r, a) {
    const v = r.v;
    Object.assign(v, r);
    for (const k of BLEND) v[k] = mix(r.was[k], r[k], a);
    if (Math.abs(r.psi - r.was.psi) > 3) v.psi = r.psi;
    if (Math.abs(r.d - r.was.d) > 12) Object.assign(v, { d: r.d, x: r.x });
    const at = this.path.at(v.d, this.tmp);
    r.pos.set(at.x + at.sx * v.x, at.y, at.z + at.sz * v.x);
    const [cs, sn] = [Math.cos(v.psi), Math.sin(v.psi)];
    r.fwd.set(at.tx * cs + at.sx * sn, at.ty * cs, at.tz * cs + at.sz * sn).normalize();
    r.side.set(at.sx * cs - at.tx * sn, 0, at.sz * cs - at.tz * sn).normalize();
    r.dirY = Math.atan2(at.tx, at.tz);
    r.vel.copy(r.fwd).multiplyScalar(v.u);
    const g = r.bike.group;
    g.position.copy(r.pos);
    g.up.set(0, 1, 0);
    g.lookAt(r.pos.x + r.fwd.x, r.pos.y + r.fwd.y, r.pos.z + r.fwd.z);
    return at;
  }

  /** dt: seconds of the race, a: how far between two steps, real: seconds of real time (cameras in slow motion). */
  draw(dt, a, real = dt) {
    const eye = this.camera.position;
    const zoom = Math.tan((this.camera.fov * Math.PI) / 360) / 0.577;
    const set = this.state === 'count' && this.lights > 1;
    for (const r of this.racers) {
      if (r.gone) continue;
      const at = this.pose(r, a);
      const c = r.crash;
      const v = r.v;
      const X = r.x1;
      X.t = this.clock;
      if (c) {
        v.lean = c.roll;
        r.bike.group.rotateY(-c.yaw);
        X.steer = 0.35 * c.s;
        r.bike.update(v, dt, X);
        // whatever would stick into the road lifts the rest
        const [s, k] = [Math.sin(c.roll), Math.cos(c.roll)];
        const low = Math.min(-0.3 * Math.abs(s), 1.12 * k - 0.24 * Math.abs(s));
        r.bike.lean.position.y = Math.max(0, -low - 0.2) + c.y;
        if (dt > 0) r.rider.tumble(dt, this.ground(r));
        r.dist = eye.distanceTo(r.pos) * zoom;
        continue;
      }
      // the handlebar: into the bend when slow, hardly at all at speed
      const turn = clamp((2.2 * v.aLat) / Math.max(30, v.u * v.u), -0.35, 0.35);
      X.steer = turn;
      if (r === this.player) {
        X.lapText = r.lapTimes.length ? r.lapTimes[r.lapTimes.length - 1].toFixed(1) : '--';
        X.warn = this.yellow
          ? 'YELLOW FLAG'
          : r.limits >= LIMITS[r.aids ?? 2] - 1 && r.offT > 0
            ? 'TRACK LIMITS'
            : '';
        X.note = this.state === 'count' ? 'LAUNCH CONTROL' : '';
      }
      r.dist = eye.distanceTo(r.pos) * zoom;
      const far = r.bike.far ? r.dist > 38 : r.dist > 44;
      const mine = r === this.focus;
      if (!mine) r.bike.setFar(far);
      if (r.dist < 400 || mine) r.bike.update(v, dt, X);
      if (!r.bike.far) {
        const near = mine || r.dist < 8;
        if (near !== r.nearOn) r.rider.near((r.nearOn = near));
        const ahead = this.path.at(v.d + 40 + v.u, this.tmp2).k;
        r.rider.update(v, dt, {
          t: this.clock,
          st: turn,
          turn: ahead,
          set: set || this.state === 'race',
          hold: this.state === 'count' || v.u > 3,
          cheer:
            this.state === 'finished' &&
            r.done &&
            r.finishTime + 2.5 < this.t &&
            placeOf(this.racers, r) <= 3 &&
            Math.abs(v.lean) < 0.25 &&
            this.t % 9 < 5.5
              ? 1
              : 0,
        });
      }
      if (r.tag) this.tag(r, at);
    }
    if (this.shadow) this.haunt(dt);
    if (this.guide) this.paint();
    this.fade = Math.max(0, this.fade - real * 2.6);
    this.view(real);
    this.clearView();
    if (this.tyreFx) this.tyreFx();
    this.world.follow(this.focus.pos);
    this.world.update(real, this.camera);
  }

  /** Your best lap, riding along. */
  haunt(dt) {
    const S = this.shadow;
    const p = this.player;
    const on = this.state === 'race' && p.d >= 0 && !p.done;
    S.bike.group.visible = on;
    if (!on) return;
    const u = ((this.t - p.lapStart) * 10) | 0;
    const f = (this.t - p.lapStart) * 10 - u;
    const [A, B] = [S.lap[u], S.lap[u + 1]];
    if (!A || !B) return (S.bike.group.visible = false);
    const db = B[0] < A[0] - 100 ? B[0] + this.L : B[0];
    const at = this.path.at(mix(A[0], db, f), this.tmp2);
    const x = mix(A[1], B[1], f);
    const g = S.bike.group;
    g.position.set(at.x + at.sx * x, at.y, at.z + at.sz * x);
    g.lookAt(g.position.x + at.tx, g.position.y + at.ty, g.position.z + at.tz);
    S.body.lean = mix(A[2], B[2], f);
    S.body.u = (db - A[0]) * 10;
    S.bike.update(S.body, dt, { t: this.clock });
    S.bike.mat.opacity = 0.34 * smooth(2.5, 9, g.position.distanceTo(this.camera.position));
  }

  /** The line to ride, on the road ahead: green to go, amber to ease off, red to brake. */
  paint() {
    const g = this.guide;
    const p = this.player;
    const on =
      this.settings.line !== false &&
      (this.state === 'race' || this.state === 'count') &&
      !p.crash &&
      !p.done &&
      !this.watch;
    g.mesh.visible = on;
    if (!on) return;
    const u = p.v.u;
    const first = Math.ceil((p.v.d + 7) / GAP);
    const [P, C] = [g.pos.array, g.col.array];
    for (let k = 0; k < ARROWS; k++) {
      const d = (first + k) * GAP;
      const s = d - p.v.d;
      const i = this.path.idx(d);
      const v = this.safe[i];
      const need = (u * u - v * v) / (2 * Math.max(5, s - u * 0.12));
      const red = smooth(4.5, 8, need);
      const amber = smooth(1.5, 4, need);
      const a = 0.8 * smooth(5, 16, s) * smooth(ARROWS * GAP, ARROWS * GAP * 0.6, s);
      const at = this.path.at(d, this.tmp);
      const j = this.path.idx(d + 2);
      const q = (this.path.line[j] - this.path.line[i]) / 2;
      const [tx, tz] = [at.tx + at.sx * q, at.tz + at.sz * q];
      const [x, y, z] = [at.x + at.sx * at.line, at.y + 0.075, at.z + at.sz * at.line];
      for (let n = 0; n < 6; n++) {
        const [r, f] = ARROW[n];
        const o = (k * 6 + n) * 3;
        P[o] = x + at.sx * r + tx * f;
        P[o + 1] = y + at.ty * f;
        P[o + 2] = z + at.sz * r + tz * f;
        const c = (k * 6 + n) * 4;
        C[c] = mix(mix(0.05, 1.3, amber), 1.5, red);
        C[c + 1] = mix(mix(0.85, 0.62, amber), 0.04, red);
        C[c + 2] = mix(0.22, 0.02, Math.max(amber, red));
        C[c + 3] = a;
      }
    }
    g.pos.needsUpdate = g.col.needsUpdate = true;
  }

  tag(r) {
    const t = r.tag;
    const d = r.pos.distanceTo(this.camera.position);
    const on = this.state !== 'intro' && this.camMode !== 'tv' && !r.crash && this.settings.tags !== false;
    const a = on
      ? smooth(9, 15, d) * smooth(this.mode === 'online' && r.kind === 'remote' ? 320 : 95, 60, d)
      : 0;
    t.visible = a > 0.02;
    if (!t.visible) return;
    t.material.opacity = a * 0.92;
    const k = clamp(d * 0.021, 0.3, 1.6);
    t.scale.set(k * 2.56, k * 0.8, 1);
    t.position.copy(r.pos);
    t.position.y += 1.62 + k * 0.62;
  }

  /* ---------- cameras ---------- */
  view(dt) {
    const cam = this.camera;
    const f = this.focus;
    const C = this.cam;
    const v = f.v;
    const u = v.u || 0;
    const sp = clamp(u / 95, 0, 1.1);
    let roll = 0;
    let fov = 60;
    let mode = this.camMode;
    let own = true; // your own head is in the picture
    if (this.state === 'intro') mode = this.introT < 2.5 && this.mode !== 'trial' ? 'crane' : 'walk';
    else if (this.state === 'finished' && this.clock - this.finishedAt > 1.6) mode = 'tv';
    else if (f.crash) mode = 'crash';
    if (this.watch) mode = this.watch;
    const cut = mode !== C.mode;
    const pos = C.pos;
    const look = C.look;
    if (mode === 'crane') {
      // down over the grid from high above the first row
      const k = smooth(0, 2.6, this.introT);
      const a = this.path.at(mix(26, -4, k), this.tmp);
      const s = mix(7.5, 3.4, k);
      pos.set(a.x + a.sx * -s, a.y + mix(10, 1.7, k), a.z + a.sz * -s);
      const b = this.path.at(-32, this.tmp2);
      look.set(b.x, b.y + 0.7, b.z);
      fov = mix(58, 42, k);
    } else if (mode === 'walk') {
      // round your bike, low
      const k = this.introT - (this.mode === 'trial' ? 0 : 2.5);
      const q = 0.55 + k * 0.42;
      pos
        .copy(f.pos)
        .addScaledVector(f.fwd, Math.cos(q) * 3.1)
        .addScaledVector(f.side, -Math.sin(q) * 3.1);
      pos.y += 0.62 + k * 0.16;
      look.copy(f.pos).addScaledVector(f.fwd, 0.1);
      look.y += 0.72;
      fov = 44;
    } else if (mode === 'crash') {
      // it stays with whoever is sliding, and slows down with them
      const J = f.rider.J[2];
      if (cut) {
        C.at = (C.at || new V3()).copy(f.pos);
        C.up.copy(cam.position).sub(f.pos);
        C.fov0 = cam.fov;
      }
      const w = f.crash.t;
      _p.copy(J).lerp(f.pos, 0.35);
      C.at.lerp(_p, 1 - Math.exp(-dt * 7));
      _q.copy(C.up)
        .setY(0)
        .normalize()
        .multiplyScalar(mix(Math.max(4.2, C.up.length() * 0.9), 6.4, smooth(0, 1.6, w)));
      pos.copy(C.at).add(_q);
      pos.y = C.at.y + mix(1.5, 2.3, smooth(0, 1.6, w));
      look.copy(C.at);
      look.y += 0.25;
      fov = 58;
    } else if (mode === 'tv') {
      if (cut || !C.tv || lapGap(v.d - C.tv.d, this.L) > C.tv.keep || lapGap(C.tv.d - v.d, this.L) > 420) {
        let best = null;
        let bs = 1e9;
        for (const t of this.tvs) {
          const g = lapGap(t.d - v.d, this.L);
          if (g < 25) continue;
          if (g < bs) [bs, best] = [g, t];
        }
        C.tv = best || this.tvs[0];
        C.look.copy(f.pos);
      }
      pos.copy(C.tv.pos);
      _p.copy(f.pos)
        .addScaledVector(f.fwd, u * 0.02)
        .setY(f.pos.y + 0.7);
      look.copy(_p);
      const d = pos.distanceTo(look);
      fov = clamp((Math.atan(3.1 / d) * 360) / Math.PI, 4.5, 48);
    } else if (mode === 'helmet') {
      // through the visor: the head turns into the bend, and stays part of the way upright
      own = false;
      const g = f.bike.chassis;
      g.updateWorldMatrix(true, false);
      const h = f.rider.J[0];
      // (under the chin when sitting up, so the screen, the dash and the hands are always in view)
      _p.set(h.x * 0.22, clamp(h.y - 0.1, 1.13, 1.2), 0.25).applyMatrix4(g.matrixWorld);
      if (cut) C.head = (C.head || new V3()).copy(_p).sub(f.pos);
      else C.head.lerp(_q.copy(_p).sub(f.pos), 1 - Math.exp(-dt * 22));
      pos.copy(f.pos).add(C.head);
      C.lead = damp(
        C.lead,
        clamp(this.path.at(v.d + 14 + u * 0.55, this.tmp2).k * 26, -0.42, 0.42) * smooth(4, 20, u),
        4,
        dt,
      );
      look
        .copy(pos)
        .addScaledVector(f.fwd, 10 * Math.cos(C.lead))
        .addScaledVector(f.side, 10 * Math.sin(C.lead));
      look.y -= 1.35 - (v.wh || 0) * 6 + (v.stop || 0) * 9;
      roll = -v.lean * 0.82;
      fov = 74 + sp * sp * 14;
    } else {
      // behind the bike on a short boom, low, leaning a little with it
      const far = mode === 'far';
      _q.copy(f.fwd);
      if (cut) {
        C.dir.copy(_q);
        C.y = 0;
        C.lead = 0;
      } else C.dir.lerp(_q, 1 - Math.exp(-dt * (5 + sp * 5))).normalize();
      _s.set(-C.dir.z, 0, C.dir.x).normalize(); // to its right
      const push = clamp((v.aLong || 0) / 12, -1, 1);
      C.pull = damp(C.pull || 0, push, 3, dt);
      const dist = (far ? 6.6 : 3.95) + sp * (far ? 0.9 : 0.55) + C.pull * 0.38;
      const high = (far ? 2.5 : 1.62) - sp * 0.16;
      const k = this.path.at(v.d + 12 + u * 0.5, this.tmp2).k;
      C.lead = damp(C.lead, clamp(k * 170, -2.8, 2.8) * smooth(3, 25, u), 3.2, dt);
      C.lx = damp(C.lx || 0, v.lean * (far ? 0.5 : 0.62), 5, dt);
      pos.copy(f.pos).addScaledVector(C.dir, -dist).addScaledVector(_s, C.lx);
      pos.y = f.pos.y + high - Math.abs(v.lean) * 0.14;
      // never under the road on the way over a crest
      const b = this.path.at(v.d - dist, this.tmp);
      pos.y = Math.max(pos.y, b.y + 0.75);
      look
        .copy(f.pos)
        .addScaledVector(C.dir, 9)
        .addScaledVector(_s, C.lead + C.lx * 0.5);
      look.y += far ? 0.5 : 0.66;
      roll = -v.lean * (far ? 0.14 : 0.24);
      fov = (far ? 56 : 60) + sp * sp * 17 + (v.draft || 0) * 2.5;
    }
    C.mode = mode;
    cam.position.copy(pos);
    // the shaking of speed, kerbs and knocks
    this.shake = Math.max(0, this.shake - dt * 1.9);
    if (this.settings.shake !== false && dt > 0 && mode !== 'tv' && mode !== 'crane' && mode !== 'walk') {
      const rough = [0, 0.5, 0.12, 0.6, 0.85][f.crash ? 0 : v.under || 0] * smooth(4, 40, u);
      const wind = sp ** 3 * 0.16 + (v.draft || 0) * 0.14 * sp;
      const tr = Math.max(this.shake, rough * 0.55, (v.shake || 0) * 0.5, wind);
      const s = tr * tr * (mode === 'helmet' ? 0.1 : 0.17);
      const t = this.clock * (0.7 + sp * 0.6);
      cam.position.x += wobble(t, 1) * s;
      cam.position.y += wobble(t, 2) * s;
      cam.position.z += wobble(t, 3) * s;
      roll += wobble(t, 4) * tr * tr * 0.03;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    if (roll) cam.rotateZ(roll);
    if (cut || mode === 'tv') cam.fov = mode === 'crash' && C.fov0 ? C.fov0 : fov;
    else if (dt > 0) cam.fov = damp(cam.fov, fov, 5, dt);
    cam.updateProjectionMatrix();
    const hd = f.rider.P.headC;
    if (hd) hd.visible = own;
    this.own = own;
  }

  /** Someone right in front of the lens would fill the picture: they are left out while they are there. */
  clearView() {
    const eye = this.camera.position;
    const f = this.focus;
    const boom = this.cam.mode === 'chase' || this.cam.mode === 'far';
    _p.copy(f.pos)
      .setY(f.pos.y + 0.8)
      .sub(eye);
    const len = _p.length() || 1;
    for (const r of this.racers) {
      if (r === f || r.crash || r.gone) continue;
      _q.copy(r.pos)
        .setY(r.pos.y + 0.8)
        .sub(eye);
      const along = _q.dot(_p) / len;
      const off = Math.sqrt(Math.max(0, _q.lengthSq() - along * along));
      const lim = r.hid ? 1.15 : 0.85;
      const hide = boom && along > -1.6 && along < len - 1.4 && off < lim;
      if (hide !== !!r.hid) {
        r.hid = hide;
        r.bike.group.visible = !hide;
      }
    }
  }

  cycleCamera() {
    const m = ['chase', 'far', 'helmet'];
    this.camMode = m[(m.indexOf(this.camMode) + 1) % m.length];
    return this.camMode;
  }

  /** The air shaking behind the exhausts: [{ pos, size, k }], at most three (see post.js). */
  heat(camera) {
    const H = this.hot || (this.hot = [0, 1, 2].map(() => ({ pos: new V3(), size: 0.7, k: 0, d: 0 })));
    for (const h of H) {
      h.k = 0;
      h.d = 24 * 24;
    }
    for (const r of this.racers) {
      if (r.crash || !r.bike.group.visible || r.gas < 0.2) continue;
      const d = r.pos.distanceToSquared(camera.position);
      const h = H.reduce((a, b) => (b.d > a.d ? b : a));
      if (d >= h.d) continue;
      h.d = d;
      h.k = r.gas * 0.16;
      h.pos.copy(r.pos).addScaledVector(r.fwd, -1.15);
      h.pos.y += 0.62;
    }
    return H;
  }

  /* ---------- numbers ---------- */
  /** Seconds behind another rider, from the last place both have passed (null: not known yet). */
  gap(r, to) {
    if (r.done && to.done) return r.finishTime - to.finishTime;
    for (let k = Math.min(r.mk, to.mk); k >= Math.max(0, r.mk - 2); k--)
      if (r.T[k] !== undefined && to.T[k] !== undefined) return r.T[k] - to.T[k];
    return this.t > 4 ? Math.max(0, (to.d - r.d) / Math.max(20, r.u)) : null;
  }
  hud() {
    const p = this.player || this.focus;
    const order = standings(this.racers);
    const running = this.state === 'race' || this.state === 'finished';
    return {
      order,
      pos: order.indexOf(p) + 1,
      of: this.racers.length,
      lap: clamp(p.lapsDone + 1, 1, this.laps),
      laps: this.laps,
      lapTime: running
        ? p.done
          ? p.lapTimes[p.lapTimes.length - 1]
          : p.d < 0 && this.mode === 'trial'
            ? 0
            : this.t - p.lapStart
        : 0,
      last: p.lapTimes[p.lapTimes.length - 1] || 0,
      best: p.best,
      total: p.done ? p.finishTime : this.t,
      gap: (r, to) => this.gap(r, to),
    };
  }
  /** Final order with times (whoever is still riding gets an estimate). */
  results() {
    return standings(this.racers)
      .map((r) => ({
        id: r.id,
        name: r.name,
        code: r.code,
        no: r.no,
        kind: r.kind,
        color: r.color,
        bike: r.def.name,
        done: r.done,
        falls: r.falls,
        pen: r.pen,
        time: r.done
          ? r.finishTime
          : this.t +
            (this.laps * this.L - r.d) / Math.max(35, (this.L / (this.best.lap || 90)) * 0.98) +
            r.pen,
        best: r.best,
      }))
      .sort((a, b) => a.time - b.time);
  }

  destroy() {
    clearTimeout(this.finishTimer);
    this.engine.stop();
    for (const r of this.racers) this.drop(r);
    if (this.shadow) this.shadow.bike.dispose();
    if (this.guide) {
      this.guide.mesh.removeFromParent();
      this.guide.mesh.geometry.dispose();
      this.guide.mesh.material.dispose();
    }
    this.world.dispose();
  }
}
const _p = new V3();
const _q = new V3();
const _s = new V3();

/* arrows on the road: right and forward of their middle, in metres */
const [ARROWS, GAP] = [36, 6];
const ARROW = [
  [-0.72, -1.5],
  [0, 0.2],
  [0.72, -1.5],
  [-0.72, -0.1],
  [0, 1.6],
  [0.72, -0.1],
];
function makeGuide(scene) {
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(ARROWS * 18), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.BufferAttribute(new Float32Array(ARROWS * 24), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos);
  g.setAttribute('color', col);
  const ix = [];
  for (let k = 0; k < ARROWS; k++)
    for (const [a, b, c] of [
      [0, 1, 4],
      [0, 4, 3],
      [1, 2, 5],
      [1, 5, 4],
    ])
      ix.push(k * 6 + a, k * 6 + b, k * 6 + c);
  g.setIndex(ix);
  const m = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.userData.live = true;
  scene.add(mesh);
  return { mesh, pos, col };
}

/** Where the television stands: outside the corners and along the straights, on platforms behind the barrier. */
function tvCameras(path) {
  const out = [];
  const put = (d, f, h, keep) => {
    const i = path.idx(d);
    const a = path.at(d, {});
    const w = path.wall(i, f) + 1.7;
    out.push({ d: i * path.ds, keep, pos: new V3(a.x + a.sx * w * f, a.y + h, a.z + a.sz * w * f) });
  };
  for (const c of path.corners) if (c.turn > 0.35) put((c.a + c.len * 0.75) * path.ds, -c.side, 3.6, 45);
  put(35, -1, 2.6, 60);
  for (let d = 0; d < path.L; d += 90) {
    let near = 1e9;
    for (const t of out) near = Math.min(near, Math.abs(lapGap(t.d - d, path.L)));
    if (near > 230) put(d, out.length % 2 ? 1 : -1, 2.9, 90);
  }
  return out.sort((a, b) => a.d - b.d);
}

/** Three letters and a number over someone's head. */
function nameTag(r) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const g = c.getContext('2d');
  const friend = r.kind === 'remote';
  const text = friend ? r.name.slice(0, 10) : r.code;
  g.font = 'italic 800 42px "Exo 2", sans-serif';
  const w = Math.min(236, g.measureText(text).width + (friend ? 44 : 104));
  const x = 128 - w / 2;
  g.fillStyle = 'rgba(16,17,19,0.82)';
  g.fillRect(x, 8, w, 52);
  g.fillStyle = r.color;
  g.fillRect(x, 8, 9, 52);
  g.textBaseline = 'middle';
  g.fillStyle = friend ? '#ffffff' : '#f6f2ec';
  g.fillText(text, x + 22, 36, 200);
  if (!friend) {
    g.fillStyle = '#a5a19a';
    g.font = '700 32px "Exo 2", sans-serif';
    g.textAlign = 'right';
    g.fillText(String(r.no), x + w - 12, 37);
  }
  g.fillStyle = 'rgba(16,17,19,0.82)';
  g.beginPath();
  g.moveTo(118, 60);
  g.lineTo(138, 60);
  g.lineTo(128, 74);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false }),
  );
  s.renderOrder = 5;
  s.userData.live = true;
  s.visible = false;
  return s;
}
export { MY_NO };
