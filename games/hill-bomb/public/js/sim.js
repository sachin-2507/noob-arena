// The ride itself: one player, the rivals and the traffic, all measured along the road (s metres along, d metres
// right of the middle). No graphics and no Math.random, so test/ can ride whole roads.
import { HW, LANE, MPH, FT, RIVALS } from './data.js';
import { clamp, lerp, damp, sm, mulberry } from './road.js';

export const T = {
  pull: 3.0, // m/s² at a steepness of 8 per cent
  standTop: 21.5, // where air holds you standing up (m/s)
  tuckTop: 30.5,
  carve: 8.2, // sideways grip, m/s²
  carveTuck: 4.6,
  carveSlide: 14.5,
  brake: 6.1, // what a full slide takes off, m/s²
  assist: 0.66, // how much of a bend the board follows by itself
  wobble: 25.5, // m/s above which a standing rider starts to shake
};
export const CAR = { hw: 0.9, hl: 2.42 };
const BODY = 0.27;
const CHAIN = 7; // seconds a chain of points stays alive

const rider = (o) => ({
  s: 0,
  d: 0,
  v: 0,
  a: 0, // where it is going, against the line of the road (left is +)
  w: 0, // how fast that turns, rad/s in the world
  steer: 0, // -1 left .. 1 right, smoothed
  tuck: 0,
  slide: 0, // 0..1
  side: 1, // which way the slide goes: 1 left, -1 right
  push: 0, // 0..1, kicking along
  wob: 0,
  grip: 0, // sideways m/s² right now
  state: 'ride',
  t: 0, // seconds in this state
  ...o,
});

export class Sim {
  constructor(road, { seed = 1, traffic = true, rivals = true, warm = false } = {}) {
    this.road = road;
    this.rnd = mulberry(seed * 7919 + 13);
    this.time = 0;
    this.on = warm; // the clock runs
    this.events = [];
    this.me = rider({ s: road.start, d: LANE });
    this.score = 0;
    this.mult = 1;
    this.chain = 0;
    this.chainT = 0;
    this.slideFt = 0;
    this.slidePts = 0;
    this.slideT = 0;
    this.best = { slide: 0, speed: 0, close: 9, passes: 0, bails: 0 };
    this.tail = 0;
    this.cars = [];
    this.nid = 1;
    this.trafficOn = traffic;
    this.next = { same: 0, onc: 1.5 };
    this.lastPass = { t: -9, side: 0, gap: 9, pts: 0 };
    this.rivals = rivals
      ? RIVALS.map((r, i) =>
          rider({
            ...r,
            i,
            s: road.start + r.ahead,
            d: i % 2 ? 1.1 : 2.7,
            v: 4 + i * 0.6,
            lane: LANE,
            passed: false,
            seed: this.rnd() * 9,
          }),
        )
      : [];
    if (traffic)
      for (let s = road.start + 150; s < road.finish; s += 210 + this.rnd() * 120) this.addCar(1, s);
  }

  /* ---------- traffic ---------- */
  addCar(dir, s) {
    const clear = (c) => c.dir !== dir || Math.abs(c.s - s) > 46;
    if (!this.cars.every(clear) || s > this.road.len - 30) return null;
    const c = {
      id: this.nid++,
      dir,
      s,
      d: dir * LANE + (this.rnd() - 0.5) * 0.3,
      v: dir > 0 ? 11.5 + this.rnd() * 2 : 12.5 + this.rnd() * 3,
      look: Math.floor(this.rnd() * 1e6),
      done: false,
      honk: false,
    };
    c.want = c.v;
    this.cars.push(c);
    return c;
  }
  stepCars(dt) {
    const { me, road } = this;
    if (this.trafficOn) {
      const k = road.def.traffic || 1;
      this.next.same -= dt * k;
      this.next.onc -= dt * k;
      if (this.next.same <= 0) {
        this.next.same = 9 + this.rnd() * 7;
        if (me.s + 330 < road.finish) this.addCar(1, me.s + 330);
      }
      if (this.next.onc <= 0) {
        this.next.onc = 3.6 + this.rnd() * 4.6;
        this.addCar(-1, Math.min(me.s + 340, road.len - 34));
      }
    }
    for (const c of this.cars) {
      const slow = 1 - Math.min(0.42, Math.abs(road.k(c.s + c.dir * 8)) * 13);
      let want = c.want * slow;
      // never into the back of another car
      for (const o of this.cars)
        if (o !== c && o.dir === c.dir && (o.s - c.s) * c.dir > 0 && (o.s - c.s) * c.dir < 14)
          want = Math.min(want, o.v - 1);
      c.v = damp(c.v, want, 1.6, dt);
      c.s += c.v * c.dir * dt;
    }
    this.cars = this.cars.filter((c) => c.s > Math.max(6, me.s - 60) && c.s < road.len - 6);
  }

  /* ---------- how a board moves ---------- */
  ride(r, dt, { steer = 0, tuck = false, slide = false }) {
    const { road } = this;
    const K = road.k(r.s);
    r.steer = damp(r.steer, steer, tuck ? 7 : 10, dt);
    r.tuck = damp(r.tuck, tuck && !slide ? 1 : 0, tuck ? 5 : 8, dt);
    if (slide) {
      if (r.slide < 0.25) {
        // with the stick, or else with the bend
        const ahead = road.k(r.s + r.v * 0.35);
        r.side =
          Math.abs(steer) > 0.12 ? -Math.sign(steer) : Math.abs(ahead) > 0.004 ? Math.sign(ahead) : r.side;
      } else if (Math.abs(steer) > 0.6 && -Math.sign(steer) !== r.side) {
        r.slide = Math.max(0, r.slide - dt * 9); // over to the other side
      }
    }
    const sliding =
      slide && r.v > 5 && (-Math.sign(steer) === r.side || Math.abs(steer) < 0.6 || r.slide < 0.25);
    r.slide = clamp(r.slide + (sliding ? 4.6 : -4.2) * dt);
    const k = r.slide * r.slide * (3 - 2 * r.slide);
    const grip = lerp(lerp(T.carve, T.carveTuck, r.tuck), T.carveSlide, k);
    const cosA = Math.cos(r.a);
    const along = (r.v * cosA) / Math.max(0.4, 1 + K * r.d);
    const need = K * along; // how fast the road turns under us
    // what the rider asks for: a turn of its own on top of most of the bend
    let w = need * T.assist - r.steer * Math.min(grip / Math.max(r.v, 5), 1.15);
    w -= r.a * 1.5 * (1 - Math.abs(r.steer)) * (1 - k * 0.5);
    const most = (grip * 1.12) / Math.max(r.v, 4);
    w = clamp(w, -most, most);
    r.w = w;
    r.grip = w * r.v;
    r.a = clamp(r.a + (w - need) * dt, -0.95, 0.95);
    r.s += along * dt;
    r.d -= r.v * Math.sin(r.a) * dt;
    // downhill, against the air, the tarmac and the slide
    const top = lerp(T.standTop, T.tuckTop, r.tuck);
    let acc = (road.grade(r.s) / 0.08) * T.pull * (1 - (r.v / top) ** 2);
    acc -= k * T.brake + Math.abs(r.steer) * 0.7 * (1 - k);
    r.push = damp(r.push, r.v < 7.5 && k < 0.2 && !slide ? 1 : 0, 6, dt);
    acc += r.push * 3.6;
    r.v = Math.max(0, r.v + acc * dt);
  }

  step(dt, input = {}) {
    const n = Math.max(1, Math.ceil(dt / (1 / 60) - 0.01));
    for (let i = 0; i < n; i++) this.tick(dt / n, input);
  }

  tick(dt, input) {
    const { me, road } = this;
    const was = me.s;
    const before = this.cars.map((c) => c.s - me.s);
    if (this.on) this.time += dt;
    me.t += dt;
    if (me.state === 'ride') {
      this.ride(me, dt, input);
      this.dangers(dt);
    } else if (me.state === 'bail') {
      // sliding along on the seat of their trousers
      me.v = Math.max(0, me.v - 8.5 * dt);
      me.s += me.v * Math.cos(me.a) * dt;
      me.d = clamp(me.d - me.v * Math.sin(me.a) * dt, -HW - 2.6, HW + 2.6);
      if (me.t > 2.1) this.getUp();
    } else {
      // over the line: a long slide to a stop
      me.slide = clamp(me.slide + (me.v > 3 ? 2.4 : -3) * dt);
      me.tuck = damp(me.tuck, 0, 5, dt);
      me.steer = damp(me.steer, 0, 6, dt);
      me.a = damp(me.a, 0, 2, dt);
      me.v = Math.max(0, me.v - (3 + 3 * me.slide) * dt);
      me.s += me.v * dt;
      me.push = 0;
    }
    if (this.trafficOn) this.stepCars(dt);
    for (const r of this.rivals) this.stepRival(r, dt);
    if (me.state === 'ride') this.touch(dt, before);
    this.points(dt, me.s - was);
    if (me.state === 'ride' && me.s >= road.finish) {
      me.state = 'done';
      me.t = 0;
      this.on = false;
      this.bankSlide();
      this.events.push({ t: 'finish', time: this.time, place: this.place() });
    }
  }

  /* ---------- what can go wrong ---------- */
  dangers(dt) {
    const { me } = this;
    const out = Math.abs(me.d) - HW;
    let shake = Math.max(0, (me.v - T.wobble) / 6) * (0.25 + Math.abs(me.steer) * 1.5) * (1 - me.slide);
    shake *= 1 - me.tuck * (Math.abs(me.steer) < 0.5 ? 0.85 : 0.35);
    if (out > 0) {
      shake += 1.15 + out * 0.45;
      me.v = Math.max(3, me.v - (4 + me.v * 0.12) * dt);
    }
    me.wob = clamp(me.wob + (shake - 0.75) * dt, 0, 1.05);
    if (out > 2.3) this.bail('off');
    else if (me.wob > 1) this.bail(out > 0 ? 'off' : 'wobble');
  }
  bail(why, car) {
    const { me } = this;
    if (me.state !== 'ride') return;
    me.state = 'bail';
    me.t = 0;
    me.wob = 0;
    this.bankSlide();
    this.best.bails++;
    this.mult = 1;
    this.chain = 0;
    this.chainT = 0;
    this.events.push({ t: 'bail', why, v: me.v, car });
    if (why === 'car') me.v *= 0.45;
  }
  getUp() {
    const { me } = this;
    Object.assign(me, { state: 'ride', t: 0, a: 0, w: 0, steer: 0, slide: 0, tuck: 0, v: 7 });
    me.d = clamp(me.d, LANE - 0.5, LANE + 1.2);
    // a clear bit of road to stand up on
    for (let i = 0; i < 6; i++)
      if (
        this.cars.some(
          (c) => Math.abs(c.d - me.d) < 1.7 && c.s - me.s > -14 && c.s - me.s < (c.dir > 0 ? 16 : 34),
        )
      )
        me.d = me.d > 0 && i % 2 === 0 ? 3.5 : clamp(-me.d, -3.4, 3.4);
    this.safe = 1.4;
    this.events.push({ t: 'up' });
  }

  touch(dt, before) {
    const { me } = this;
    this.safe = Math.max(0, (this.safe || 0) - dt);
    this.cars.forEach((c, i) => {
      const ds = c.s - me.s;
      const dd = c.d - me.d;
      const gap = Math.abs(dd) - CAR.hw - BODY;
      if (Math.abs(ds) < CAR.hl + 0.35 && gap < 0 && !this.safe) {
        const rel = me.v - c.v * c.dir;
        if (rel < 4.5 && c.dir > 0) {
          if (ds > 0) me.v = Math.min(me.v, c.v * 0.92); // a hand on the bumper
        } else return this.bail('car', c.id);
      }
      if (c.dir < 0 && !c.honk && ds > 0 && ds < 62 && Math.abs(dd) < 1.6) {
        c.honk = true;
        this.events.push({ t: 'honk', id: c.id });
      }
      // level with it: how close was that?
      if (!c.done && ds <= 0 && ds > -12 && before[i] !== undefined) {
        c.done = true;
        this.events.push({ t: 'whoosh', id: c.id, gap, side: Math.sign(dd), dir: c.dir });
        const L = this.lastPass;
        const between =
          this.time - L.t < 1.1 && L.side && L.side !== Math.sign(dd) && gap < 2.4 && L.gap < 2.4;
        if (between) {
          this.award(460, 'Between them', 2);
          this.best.passes++;
          L.t = -9;
        } else {
          if (gap < 1.45) {
            const pts = Math.round((90 + (1.45 - Math.max(0, gap)) * 75 + (c.dir < 0 ? 25 : 0)) / 10) * 10;
            this.award(pts, 'Close pass', 1);
            this.best.passes++;
            this.best.close = Math.min(this.best.close, Math.max(0, gap));
          }
          Object.assign(L, { t: this.time, side: Math.sign(dd), gap });
        }
      }
    });
    for (const r of this.rivals) {
      const ds = r.s - me.s;
      const dd = r.d - me.d;
      if (Math.abs(ds) < 1.1 && Math.abs(dd) < 0.75) {
        // shoulders: each gives way
        const p = (0.75 - Math.abs(dd)) * (Math.sign(dd) || 1);
        r.d += p * 0.6;
        me.d -= p * 0.4;
        me.wob = Math.min(0.92, me.wob + dt * 0.9);
        if (!r.bumped || this.time - r.bumped > 1.2) {
          r.bumped = this.time;
          this.events.push({ t: 'bump' });
        }
      }
      if (ds < -0.6 && !r.behind) {
        r.behind = true;
        this.award(r.passed ? 100 : 300, `Past ${r.name}`, 1);
        r.passed = true;
      } else if (ds > 2.5 && r.behind) {
        r.behind = false;
        this.events.push({ t: 'lost', name: r.name });
      }
    }
  }

  /* ---------- points ---------- */
  award(pts, label, links = 1) {
    this.chain += links;
    this.chainT = CHAIN;
    const was = this.mult;
    this.mult = 1 + Math.min(4, Math.floor(this.chain / 3));
    this.score += pts * this.mult;
    this.events.push({ t: 'points', pts, label, mult: this.mult, up: this.mult > was });
  }
  points(dt, ds) {
    const { me } = this;
    if (this.chainT > 0 && (this.chainT -= dt) <= 0) {
      this.chain = 0;
      this.mult = 1;
    }
    this.best.speed = Math.max(this.best.speed, me.v * MPH);
    if (me.state === 'ride' && me.slide > 0.45 && me.v > 6) {
      const ft = ds * FT;
      this.slideFt += ft;
      const p = ft * Math.max(0.3, (me.v * MPH) / 30 - 0.2);
      this.slidePts += p;
      this.score += p * this.mult;
      this.slideT = 2.2;
      this.sliding = true;
      if (this.chainT > 0) this.chainT = Math.max(this.chainT, 3);
    } else {
      if (this.sliding) this.bankSlide();
      if (this.slideT > 0 && (this.slideT -= dt) <= 0) this.slideFt = this.slidePts = 0;
    }
  }
  /** The slide is over: a long one keeps the chain going. */
  bankSlide() {
    if (!this.sliding) return;
    this.sliding = false;
    this.best.slide = Math.max(this.best.slide, this.slideFt);
    if (this.slideFt > 60 && this.me.state === 'ride') {
      this.chain += 1;
      this.chainT = CHAIN;
      this.mult = 1 + Math.min(4, Math.floor(this.chain / 3));
    }
    this.events.push({ t: 'slide', ft: this.slideFt, pts: this.slidePts });
    this.fresh = true;
  }

  /* ---------- the others ---------- */
  stepRival(r, dt) {
    const { road, me } = this;
    if (r.s >= road.finish + 60 + r.i * 9) {
      r.v = Math.max(0, r.v - 7 * dt);
      r.slide = clamp(r.slide + (r.v > 2 ? 3 : -3) * dt);
      r.s += r.v * dt;
      if (!r.home) r.home = this.time || 0.01;
      return;
    }
    if (r.s >= road.finish && !r.home) r.home = this.time;
    const lead = r.s - me.s;
    // they wait a little for somebody who falls behind, and try harder when passed
    const pace = 0.79 + 0.05 * r.i; // the first is easy to catch, the last takes a clean run
    const band = clamp(pace - lead / 240, pace - 0.16, pace + 0.05);
    // how fast the bends ahead allow
    let most = 40;
    for (let q = 0; q < 60; q += 6) {
      const k = Math.abs(road.k(r.s + q));
      if (k > 0.002) most = Math.min(most, Math.sqrt((11.2 * r.skill * band) / k + 2 * 4.4 * q));
    }
    const k0 = road.k(r.s + 5);
    const wantTuck = most > r.v + 2 && Math.abs(k0) < 0.006;
    const top = (wantTuck ? 28.2 : 23.5) * r.skill * band;
    const goal = Math.min(most, top);
    r.v = clamp(damp(r.v, goal, goal < r.v ? 1.8 : 0.42, dt), 0, 40);
    if (r.v < 6) r.v += 2.4 * dt;
    const hard = Math.abs(k0) * r.v * r.v > 7.2 || r.v > most + 0.4;
    if (hard && Math.abs(k0) > 0.004) r.side = Math.sign(k0);
    r.slide = clamp(r.slide + (hard && Math.abs(k0) > 0.006 ? 3.4 : -2.8) * dt);
    r.tuck = damp(r.tuck, wantTuck && r.slide < 0.1 ? 1 : 0, 3, dt);
    r.push = damp(r.push, r.v < 7 ? 1 : 0, 5, dt);
    // the inside of the bend, their own side of the road on the straights, and never into a car
    let to = Math.abs(k0) > 0.006 ? -Math.sign(k0) * 2.1 + 0.7 : 1.7 + Math.sin(r.s * 0.013 + r.seed) * 1.1;
    for (const c of this.cars) {
      const ds = c.s - r.s;
      const close = r.v - c.v * c.dir;
      if (ds < -4 || ds > Math.max(16, close * 2.1)) continue;
      if (Math.abs(c.d - to) < 1.75) to = c.dir > 0 ? (c.d - 1.95 > -1 ? c.d - 1.9 : c.d + 1.9) : c.d + 1.95;
    }
    for (const o of this.rivals)
      if (o !== r && Math.abs(o.s - r.s) < 3 && Math.abs(o.d - r.d) < 0.9)
        to += Math.sign(r.d - o.d || r.i - o.i) * 0.9;
    to = clamp(to, -3.3, 3.6);
    const was = r.d;
    const rate = clamp((to - r.d) * 1.5, -3.4, 3.4);
    r.lat = damp(r.lat || 0, rate, 4, dt);
    r.d += r.lat * dt;
    r.a = -Math.atan2(r.d - was, Math.max(1, r.v) * dt);
    r.grip = damp(r.grip, k0 * r.v * r.v - (rate - r.lat) * 3, 6, dt);
    r.steer = clamp(-r.grip / 8, -1, 1);
    r.s += (r.v * dt) / Math.max(0.5, 1 + road.k(r.s) * r.d);
  }
  place() {
    return 1 + this.rivals.filter((r) => r.s > this.me.s).length;
  }
}

/** A rider that needs no hands: for the tests, the picture behind the menu and ?debug&auto. */
export function autopilot(sim, { skill = 1 } = {}) {
  const { me, road } = sim;
  const look = clamp(me.v * 0.75, 6, 22);
  const k = road.k(me.s + look * 0.6);
  let most = 40;
  for (let q = 0; q < 70; q += 5) {
    const kk = Math.abs(road.k(me.s + q));
    if (kk > 0.002) most = Math.min(most, Math.sqrt((9.5 * skill) / kk + 2 * 4 * q));
  }
  let to = clamp(-Math.sign(k) * sm(0.004, 0.02, Math.abs(k)) * 1.6 + 1.5, -0.6, 3);
  for (const c of sim.cars) {
    const ds = c.s - me.s;
    const close = me.v - c.v * c.dir;
    if (ds < -4 || ds > Math.max(18, close * 2.4)) continue;
    if (Math.abs(c.d - to) < 1.75) {
      const opts = [c.d - 1.95, c.d + 1.95].filter((x) => Math.abs(x) < 3.9);
      const free = opts.filter((x) =>
        sim.cars.every(
          (o) =>
            o === c ||
            Math.abs(o.d - x) > 1.6 ||
            o.s - me.s < -4 ||
            o.s - me.s > Math.max(20, (me.v - o.v * o.dir) * 2.4),
        ),
      );
      to = (free.length ? free : opts).sort((a, b) => Math.abs(a - me.d) - Math.abs(b - me.d))[0];
      if (!free.length && ds > 5) most = Math.min(most, Math.max(4, c.v * c.dir + 1));
    }
  }
  const slide = me.v > most + 0.6 || Math.abs(k) * me.v * me.v > T.carve * 1.15;
  // where we will be if we go on like this, and what the bend still needs from us
  const v = Math.max(me.v, 5);
  const wantA = clamp((me.d - to) * 0.16, -0.32, 0.32);
  const need = road.k(me.s + 2) * me.v * (1 - T.assist);
  const grip = lerp(T.carve, T.carveSlide, me.slide);
  const w = (wantA - me.a) * 4.2 + need;
  const steer = clamp((-w * v) / grip, -1, 1);
  return { steer, slide, tuck: !slide && most > me.v + 3 && Math.abs(k) < 0.007 && Math.abs(steer) < 0.6 };
}
