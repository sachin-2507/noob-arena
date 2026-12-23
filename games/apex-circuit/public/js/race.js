// The rules of a race: the grid, the five lights, slipstream, contact, laps, sectors, gaps, track limits and the
// finish. No drawing and no sound: it only says what happened (see `events`), so the tests can run whole races.
import { clamp, GRASS, GRAVEL, KERB } from './track.js';
import { Car, bump } from './car.js';
import { makeRival, think } from './rivals.js';

export const STEP = 1 / 240;
export const LEVELS = { rookie: 0.885, club: 0.93, pro: 0.965, ace: 0.995 };
/** Three stretches of a lap, timed on their own. */
export const SECTORS = [0, 0.36, 0.69];
const MU = 1.24;

export class Race {
  /**
   * o: { mode: 'race' | 'lap', laps, wet 0..1, level, player: { color, num, name, aids, auto }, rivals: [{ name, color, num }],
   *      grid: the player's place on it (from 1), seed }
   */
  constructor(track, o) {
    this.T = track;
    this.o = o;
    this.wet = o.wet || 0;
    this.laps = o.mode === 'lap' ? Infinity : o.laps;
    this.V = track.speeds({
      mu: MU * (1 - this.wet * 0.29),
      cl: 0.0014,
      brake: 11 * (1 - this.wet * 0.3),
    });
    this.events = [];
    this.t = 0;
    this.clock = 0; // since the lights came on
    this.lit = 0;
    this.go = false;
    this.over = false;
    this.left = 0;
    const rnd = (n) => {
      const x = Math.sin((o.seed || 1) * 91.7 + n * 47.3) * 43758.5453;
      return x - Math.floor(x);
    };
    this.hold = 0.5 + rnd(1) * 1.4;
    const base = LEVELS[o.level] || LEVELS.club;
    const rivals = o.mode === 'lap' ? [] : o.rivals;
    this.cars = [];
    this.player = new Car(track, { ...o.player, player: true, ai: false, wet: this.wet });
    const n = rivals.length;
    const at = clamp((o.grid || n + 1) - 1, 0, n);
    rivals.forEach((r, i) => {
      if (i === at) this.cars.push(this.player);
      const c = new Car(track, { ...r, ai: true, wet: this.wet });
      // the front of the grid is quicker than the back, by a few tenths a lap each
      makeRival(c, {
        skill: base * (1 + 0.012 * (0.5 - i / Math.max(1, n - 1)) + (rnd(20 + i) - 0.5) * 0.006),
        bold: 0.25 + rnd(40 + i) * 0.7,
        seed: 3 + i + (o.seed || 1) * 13,
      });
      this.cars.push(c);
    });
    if (!this.cars.includes(this.player)) this.cars.push(this.player);
    this.cars.forEach((c, k) => {
      c.reset(o.mode === 'lap' ? -160 : -7 - k * 8, k % 2 ? -2.9 : 2.9);
      Object.assign(c, {
        lap: 0, // laps done
        lapT: 0, // when this lap began
        best: Infinity,
        last: 0,
        clean: true,
        sector: 0,
        secT: 0,
        secBest: [Infinity, Infinity, Infinity],
        done: false,
        total: 0,
        gap: 0,
        mark: 0,
        offT: 0,
        warned: 0,
        wrong: 0,
        grid: k + 1,
      });
    });
    if (o.mode === 'lap') {
      this.lit = 5;
      this.hold = 0;
    }
    this.marks = {};
    this.turn = 0;
  }
  say(type, o = {}) {
    this.events.push({ type, ...o });
  }
  /** One 240th of a second. */
  step() {
    const dt = STEP;
    const { cars, T } = this;
    if (!this.go) {
      this.clock += dt;
      const n = this.o.mode === 'lap' ? 5 : Math.min(5, Math.floor(this.clock / 0.95));
      if (n > this.lit) {
        this.lit = n;
        this.say('light', { n });
      }
      if (this.lit === 5 && this.clock >= (this.o.mode === 'lap' ? 0.8 : 5 * 0.95 + this.hold)) {
        this.go = true;
        this.say('go');
      }
      for (const c of cars) {
        // engines held at the ready
        const want = c.ai ? (this.lit > 2 ? 0.55 : 0.15) : c.thr;
        c.rpm += (1100 + want * 6000 - c.rpm) * Math.min(1, dt * 6);
      }
      return;
    }
    this.t += dt;
    this.turn++;
    if (this.turn % 4 === 0) {
      this.drafts();
      for (const c of cars) {
        if (!c.ai) continue;
        if (this.t < c.mind.react) c.thr = 0;
        else think(c, dt * 4, cars, this.V);
      }
      this.keepTogether();
    }
    for (const c of cars) if (!c.ai || this.t >= c.mind.react) c.step(dt);
    for (let i = 0; i < cars.length; i++)
      for (let j = i + 1; j < cars.length; j++) {
        if (Math.abs(cars[i].x - cars[j].x) > 5.2 || Math.abs(cars[i].z - cars[j].z) > 5.2) continue;
        const v = bump(cars[i], cars[j]);
        if (v > 1.2) this.say('touch', { a: cars[i], b: cars[j], v });
      }
    for (const c of cars) this.track(c, dt);
    if (this.turn % 12 === 0) this.gaps();
  }
  /** Behind another car the air is thinner: less drag, less grip from the wings. */
  drafts() {
    for (const c of this.cars) {
      let best = 0;
      if (c.speed > 25) {
        const fx = Math.sin(c.yaw);
        const fz = Math.cos(c.yaw);
        for (const o of this.cars) {
          if (o === c) continue;
          const dx = o.x - c.x;
          const dz = o.z - c.z;
          const f = dx * fx + dz * fz;
          if (f < 4 || f > 42) continue;
          const l = Math.abs(dx * fz - dz * fx);
          if (l > 2.4) continue;
          best = Math.max(best, (1 - (f - 4) / 38) * (1 - l / 2.4));
        }
      }
      c.draft += (best - c.draft) * 0.05;
    }
  }
  /** Far in front they save their tyres, far behind they push: a field, not a procession. */
  keepTogether() {
    const p = this.player;
    for (const c of this.cars) {
      if (!c.mind) continue;
      const d = c.dist - p.dist;
      c.mind.pace = c.done
        ? 0.8
        : d > 90
          ? 1 - clamp((d - 90) / 6000, 0, 0.03)
          : 1 + clamp((-90 - d) / 9000, 0, 0.018);
    }
  }
  track(c, dt) {
    const { T } = this;
    /* laps and sectors */
    const lap = Math.max(0, Math.floor(c.dist / T.length));
    const part = c.dist / T.length - lap;
    if (c.dist > 0) {
      const s = part >= SECTORS[2] ? 2 : part >= SECTORS[1] ? 1 : 0;
      if (lap > c.lap && !c.done) {
        const time = this.t - c.lapT;
        const first = c.lap === 0 && this.o.mode === 'lap' && !c.rolling;
        const sec = this.t - c.secT;
        if (!first) {
          const good = c.clean && time < c.best;
          this.say('sector', { car: c, n: 3, time: sec, best: c.clean && sec < c.secBest[2] });
          if (c.clean && sec < c.secBest[2]) c.secBest[2] = sec;
          c.last = time;
          if (good) c.best = time;
          this.say('lap', { car: c, n: lap, time, best: good, clean: c.clean });
        }
        c.rolling = true;
        c.lap = lap;
        c.lapT = c.secT = this.t;
        c.clean = true;
        c.sector = 0;
        if (lap >= this.laps) {
          c.done = true;
          c.total = this.t;
          this.say('finish', { car: c, place: this.order().indexOf(c) + 1 });
          if (c === this.player) this.over = true;
        }
      } else if (s === c.sector + 1 && lap === c.lap) {
        const sec = this.t - c.secT;
        const best = c.clean && sec < c.secBest[c.sector];
        if (this.o.mode !== 'lap' || c.rolling)
          this.say('sector', { car: c, n: c.sector + 1, time: sec, best });
        if (best) c.secBest[c.sector] = sec;
        c.sector = s;
        c.secT = this.t;
      }
    }
    if (c !== this.player || c.done) return;
    /* all four wheels past the white line */
    const out = c.wheels.every(
      (w) =>
        w.surf === GRASS || w.surf === GRAVEL || w.surf === 4 || (w.surf === KERB && Math.abs(w.lat) > 7.4),
    );
    if (out && c.speed > 12) {
      c.offT += dt;
      if (c.offT > 0.25 && c.clean) {
        c.clean = false;
        this.say('limits', { car: c });
      }
    } else c.offT = 0;
    const way = Math.cos(c.dYaw) * Math.sign(c.vF || 1);
    c.wrong = way < -0.3 && c.speed > 4 ? c.wrong + dt : 0;
  }
  /** Seconds behind the leader, from when each passed the same place. */
  gaps() {
    for (const c of this.cars) {
      const n = Math.floor(c.dist / 40);
      while (c.mark < n) {
        c.mark++;
        if (!(c.mark in this.marks)) this.marks[c.mark] = this.t;
        c.gap = this.t - this.marks[c.mark];
      }
    }
  }
  order() {
    return this.cars
      .slice()
      .sort((a, b) => (a.done && b.done ? a.total - b.total : a.done ? -1 : b.done ? 1 : b.dist - a.dist));
  }
  /** After the flag: a guess for those still out there. */
  results() {
    const o = this.order();
    const win = o[0].done ? o[0].total : this.t;
    return o.map((c, i) => {
      const total = c.done
        ? c.total
        : this.t + ((this.laps * this.T.length - c.dist) / this.T.length) * (c.best < 1e6 ? c.best : 78);
      return { car: c, place: i + 1, total, gap: total - win, best: c.best, up: c.grid - (i + 1) };
    });
  }
}
