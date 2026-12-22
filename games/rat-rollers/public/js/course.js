// Courses: wooden decks in the sky, what moves on them and what tries to knock you off. Pure data and maths (no
// three.js), so the rat physics, the bots, the tests and the 3D scene all read the same course.
//
// Axes: y is up. A yaw of 0 faces +z, and a thing turned by yaw has its own x axis at (cos, -sin) and its own
// z axis (forward) at (sin, cos), the same as rotation.y in three.js. Looking forward, +x is on the LEFT, so the
// builder below takes positions as (right, forward) and flips them.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = (a) => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};
/** Small seeded random generator (mulberry32). */
export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CELL = 6;
const key = (ix, iz) => (ix + 2048) * 4096 + (iz + 2048);
const NONE = [];

/** How far a moving deck is from its middle, -1..1: like a sine, but it lingers at both ends. */
export function sway(mv, t) {
  const s = Math.sin(TAU * (t / mv.per + mv.ph));
  return s * (1.5 - 0.5 * s * s);
}
/** Where a piece is at time t, written into o. */
export function pose(p, t, o) {
  o.x = p.x;
  o.y = p.y;
  o.z = p.z;
  if (p.mv) {
    const s = sway(p.mv, t);
    o.x += (p.mv.x * p.cos + p.mv.z * p.sin) * s;
    o.y += p.mv.y * s;
    o.z += (-p.mv.x * p.sin + p.mv.z * p.cos) * s;
  }
  return o;
}
/** Where the cat's paw is in its swipe: 0 hidden .. 1 all the way out. `hot` while it can knock you. */
export function pawReach(h, t) {
  const u = (((t / h.per + h.ph) % 1) + 1) % 1;
  if (u < 0.5) return 0;
  if (u < 0.68) return 0.13 * Math.min(1, (u - 0.5) / 0.06); // it peeks out first: the warning
  if (u < 0.74) return 0.13 + 0.87 * ((u - 0.68) / 0.06);
  if (u < 0.84) return 1;
  return Math.max(0, 1 - (u - 0.84) / 0.14);
}
/** Swing angle of a hanging mallet. */
export const malletAngle = (h, t) => h.amp * Math.sin(TAU * (t / h.per + h.ph));
/** Angle of a spinning rolling pin. */
export const pinAngle = (h, t) => h.yaw + TAU * (t / h.per + h.ph) * h.dir;
/** A spout of water or fire from a hole in the deck, 0..1 high: it bubbles a little first. */
export function jetHeight(h, t) {
  const u = (((t / h.per + h.ph) % 1) + 1) % 1;
  if (u < 0.5) return 0;
  if (u < 0.66) return 0.1;
  if (u < 0.71) return 0.1 + (0.9 * (u - 0.66)) / 0.05;
  if (u < 0.9) return 1;
  return Math.max(0, 1 - (u - 0.9) / 0.06);
}
/** How hard a gust blows right now, 0..1: it swells up, holds, and dies down. */
export function gustForce(h, t) {
  const u = (((t / h.per + h.ph) % 1) + 1) % 1;
  if (u < 0.4) return 0;
  if (u < 0.52) return (u - 0.4) / 0.12;
  if (u < 0.86) return 1;
  return (1 - u) / 0.14;
}
/** How far along its run an orange is, 0..1. */
export const orangeRun = (h, t) => (((t / h.per + h.ph) % 1) + 1) % 1;

export class Course {
  constructor(meta = {}) {
    Object.assign(this, { id: 'course', name: '', sky: 'morning', mode: 'race' }, meta);
    this.pieces = [];
    this.haz = [];
    this.cheese = [];
    this.path = [];
    this.cps = [];
    this.signs = [];
    this.arches = [];
    this.len = 0;
    // builder cursor
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.yaw = 0;
    this.trim = 0;
    this.last = null;
  }

  // ---------------------------------------------------------------- building
  fwd(d) {
    this.x += Math.sin(this.yaw) * d;
    this.z += Math.cos(this.yaw) * d;
    return this;
  }
  /** Moves the next deck to the right (negative: left). */
  side(r) {
    this.x -= Math.cos(this.yaw) * r;
    this.z += Math.sin(this.yaw) * r;
    return this;
  }
  mark() {
    const p = this.path[this.path.length - 1];
    if (p && Math.hypot(p.x - this.x, p.z - this.z) < 0.01 && Math.abs(p.y - this.y) < 0.01) return this;
    this.path.push({ x: this.x, y: this.y, z: this.z });
    return this;
  }
  /** A gap to jump: `d` metres forward and `up` metres higher (or lower). */
  gap(d, up = 0) {
    this.fwd(d);
    this.y += up;
    return this;
  }
  piece(o) {
    const p = {
      id: this.pieces.length,
      k: 'deck',
      x: this.x,
      y: this.y,
      z: this.z,
      yaw: this.yaw,
      hw: 4,
      hd: 4,
      th: 0.62,
      slope: 0,
      rails: 0, // 1 left, 2 right, 4 at the start, 8 at the end
      mv: null,
      r: 0,
      spin: 0,
      trim: 0,
      surf: 'wood',
      ...o,
    };
    p.cos = Math.cos(p.yaw);
    p.sin = Math.sin(p.yaw);
    this.pieces.push(p);
    this.last = p;
    return p;
  }
  nextTrim() {
    return (this.trim = (this.trim + 1) % 4);
  }
  deck(len, w = 8, o = {}) {
    this.mark().fwd(len / 2);
    this.piece({ hw: w / 2, hd: len / 2, trim: this.nextTrim(), ...o });
    this.mark().fwd(len / 2);
    return this.mark();
  }
  ramp(len, w, rise, o = {}) {
    this.mark().fwd(len / 2);
    this.y += rise / 2;
    this.piece({ hw: w / 2, hd: len / 2, slope: rise / len, trim: this.nextTrim(), ...o });
    this.mark().fwd(len / 2);
    this.y += rise / 2;
    return this.mark();
  }
  /** A round deck, or a square one for quarter turns: the course leaves it turned by deg (right is positive). */
  corner(size, deg, o = {}) {
    const square = Math.abs(deg) % 90 === 0 && !o.round;
    this.mark().fwd(size / 2);
    if (square) this.piece({ hw: size / 2, hd: size / 2, trim: this.nextTrim(), ...o });
    else this.piece({ k: 'disc', r: size / 2, hw: size / 2, hd: size / 2, trim: this.nextTrim(), ...o });
    this.mark();
    this.yaw -= (deg * Math.PI) / 180;
    this.last.out = this.yaw; // the way on from here
    return this.fwd(size / 2).mark();
  }
  /** A deck that travels: side, up or ahead by amp metres either way. */
  mover(len, w, axis, amp, per, ph = 0, o = {}) {
    const mv = { x: 0, y: 0, z: 0, per, ph };
    mv[axis] = amp;
    return this.deck(len, w, { mv, th: 0.45, ...o });
  }
  /** Ice: the wheel hardly grips. */
  ice(len, w, o = {}) {
    return this.deck(len, w, { surf: 'ice', ...o });
  }
  /** Deep sand: slow going. */
  sand(len, w, o = {}) {
    return this.deck(len, w, { surf: 'sand', ...o });
  }
  /** Crackers that crumble soon after you roll on them. */
  crackers(rows, cols, size = 2.4, gap = 0.12) {
    this.mark();
    for (let i = 0; i < rows; i++) {
      this.fwd(size / 2);
      for (let c = 0; c < cols; c++) {
        const off = (c - (cols - 1) / 2) * (size + gap);
        this.side(off);
        this.piece({ k: 'cracker', hw: size / 2, hd: size / 2, th: 0.16 });
        this.side(-off);
      }
      this.fwd(size / 2 + gap);
    }
    this.fwd(-gap);
    return this.mark();
  }

  // things on the last deck: r metres right of its middle line, f metres from its start
  at(r, f, lift = 0, on = false) {
    const p = this.last;
    const lz = f - p.hd;
    const lx = -r;
    if (on && p.out !== undefined) {
      // on a corner deck, what throws you onwards has to point the way out, not the way in
      const sin = Math.sin(p.out),
        cos = Math.cos(p.out);
      return { x: p.x + lx * cos + lz * sin, y: p.y + lift, z: p.z - lx * sin + lz * cos, yaw: p.out };
    }
    return {
      x: p.x + lx * p.cos + lz * p.sin,
      y: p.y + p.slope * lz + lift,
      z: p.z - lx * p.sin + lz * p.cos,
      yaw: p.yaw,
    };
  }
  hazard(o) {
    const h = { id: this.haz.length, ph: 0, per: 3, ...o };
    h.cos = Math.cos(h.yaw);
    h.sin = Math.sin(h.yaw);
    this.haz.push(h);
    return this;
  }
  mallet(f, per = 2.6, ph = 0, o = {}) {
    return this.hazard({
      k: 'mallet',
      ...this.at(o.r || 0, f),
      H: 4.7,
      L: 3.95,
      amp: 1.12,
      per,
      ph,
      w: this.last.hw,
      ...o,
    });
  }
  pin(f, arm = 3.2, per = 3.4, dir = 1, o = {}) {
    return this.hazard({ k: 'pin', ...this.at(o.r || 0, f), arm, per, dir, ...o });
  }
  trap(r, f) {
    return this.hazard({ k: 'trap', ...this.at(r, f) });
  }
  /** A cat's paw that swipes in from one side (side 1: from the right, -1: from the left). */
  paw(f, side = 1, per = 3.2, ph = 0, o = {}) {
    const hw = this.last.hw;
    return this.hazard({ k: 'paw', ...this.at(0, f), side, per, ph, hw, reach: hw * 1.5, ...o });
  }
  /** Oranges rolling down the last ramp (it has to go up). */
  oranges(n, per = 5.2, lanes = [-1.6, 1.6, 0]) {
    const p = this.last;
    for (let i = 0; i < n; i++) {
      const top = this.at(lanes[i % lanes.length], p.hd * 2 - 0.4);
      this.hazard({
        k: 'orange',
        ...top,
        slope: p.slope,
        run: p.hd * 2 + 5,
        len: p.hd * 2 - 0.4,
        r: 0.78,
        per,
        ph: i / n,
      });
    }
    return this;
  }
  /** A hole that spouts water or fire now and then. */
  jet(r, f, per = 3.4, ph = 0) {
    return this.hazard({ k: 'jet', ...this.at(r, f), per, ph });
  }
  /** A side wind over len metres of the last deck (dir 1: it blows to the right). */
  gust(f, len = 6, dir = 1, per = 5, ph = 0, force = 17) {
    return this.hazard({
      k: 'gust',
      ...this.at(0, f),
      hw: this.last.hw + 1.5,
      hd: len / 2,
      dir,
      per,
      ph,
      force,
    });
  }
  boost(r, f) {
    return this.hazard({ k: 'boost', ...this.at(r, f, 0, true), slope: this.last.slope, on: this.last.id });
  }
  sponge(r, f, power = 14.5) {
    return this.hazard({ k: 'sponge', ...this.at(r, f, 0, true), power, on: this.last.id });
  }
  /** Cheese to collect: a line of n on the last deck. */
  bits(n, r0 = 0, f0 = 1.5, r1 = r0, f1 = this.last.hd * 2 - 1.5) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const a = this.at(lerp(r0, r1, t), lerp(f0, f1, t), 1.15);
      this.cheese.push({ id: this.cheese.length, x: a.x, y: a.y, z: a.z });
    }
    return this;
  }
  /** Cheese in an arc over a gap of d metres that starts here. Call it before gap(). */
  arc(n, d, up = 0) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const f = lerp(-0.6, d + 0.4, t);
      this.cheese.push({
        id: this.cheese.length,
        x: this.x + s * f,
        y: this.y + 1.2 + 1.35 * 4 * t * (1 - t) + up * t,
        z: this.z + c * f,
      });
    }
    return this;
  }
  sign(kind, r, f) {
    this.signs.push({ kind, ...this.at(r, f) });
    return this;
  }
  /** The rat comes back here after a fall. f metres into the last deck. */
  cp(f = 2) {
    const a = this.at(0, f);
    this.cps.push({ ...a, i: this.cps.length, on: this.last.id, f, out: this.last.out ?? a.yaw });
    if (this.cps.length > 1) this.arches.push({ kind: 'cp', cp: this.cps.length - 1, w: this.last.hw, ...a });
    return this;
  }
  start(len = 14, w = 11) {
    this.deck(len, w, { rails: 1 | 2 | 4, trim: 0 });
    this.cp(4.2);
    this.grid0 = this.at(0, 4.2);
    return this;
  }
  finish(len = 16, w = 11) {
    this.deck(len, w, { rails: 1 | 2 | 8, trim: 3 });
    const a = this.at(0, 5);
    this.arches.push({ kind: 'finish', w: this.last.hw, ...a });
    this.end = { ...a, trophy: this.at(0, len - 3.2) };
    return this.done();
  }

  // ---------------------------------------------------------------- finished: lookups
  done() {
    // distance along the course at every bend
    let s = 0;
    this.path.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - this.path[i - 1].x, p.y - this.path[i - 1].y, p.z - this.path[i - 1].z);
      p.s = s;
    });
    this.len = s;
    // Where a fallen rat comes back: at the checkpoint, but always with room for a run-up before a launch pad or a
    // sponge on the same deck. Without one, the jump behind it could never be made.
    for (const c of this.cps) {
      const fx = Math.sin(c.out ?? c.yaw),
        fz = Math.cos(c.out ?? c.yaw);
      let back = 0;
      for (const h of this.haz)
        if ((h.k === 'boost' || h.k === 'sponge') && h.on === c.on && c.on !== undefined)
          back = Math.max(back, 3.4 - ((h.x - c.x) * fx + (h.z - c.z) * fz));
      back = clamp(back, 0, Math.max(0, (c.f || 0) - 1.2));
      c.home = {
        x: c.x - fx * back,
        y: c.y - (back && this.pieces[c.on]?.id === c.on ? this.pieces[c.on].slope * back : 0),
        z: c.z - fz * back,
      };
    }
    this.low = Math.min(...this.path.map((p) => p.y), ...this.pieces.map((p) => p.y));
    for (const c of this.cps) {
      const at = this.locate(c.x, c.y, c.z, -1);
      c.s = at.s;
      c.pi = at.i;
    }
    if (this.end) this.end.s = this.locate(this.end.x, this.end.y, this.end.z, -1).s;
    this.gridP = new Map();
    this.gridH = new Map();
    const put = (g, v, x, z, r) => {
      for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
        for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
          const k = key(i, j);
          if (!g.has(k)) g.set(k, []);
          g.get(k).push(v);
        }
    };
    for (const p of this.pieces) {
      const m = p.mv ? Math.abs(p.mv.x) + Math.abs(p.mv.z) : 0;
      // long decks are put in as a row of circles, so far corners don't fill the grid with misses
      const long = Math.max(p.hd, p.hw),
        short = Math.min(p.hd, p.hw);
      const alongZ = p.hd >= p.hw;
      const n = Math.max(1, Math.ceil(long / Math.max(short, 1)));
      const seen = new Set();
      for (let i = 0; i < n; i++) {
        const q = -long + ((i + 0.5) * 2 * long) / n;
        const x = p.x + (alongZ ? p.sin : p.cos) * q,
          z = p.z + (alongZ ? p.cos : -p.sin) * q;
        const r = Math.hypot(short, long / n) + m + 0.7;
        for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++)
          for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) seen.add(key(a, b));
      }
      for (const k of seen) {
        if (!this.gridP.has(k)) this.gridP.set(k, []);
        this.gridP.get(k).push(p);
      }
    }
    for (const h of this.haz) {
      if (h.k === 'orange') {
        const mid = h.run / 2;
        put(this.gridH, h, h.x - h.sin * mid, h.z - h.cos * mid, mid + 1.6);
      } else {
        const r = {
          mallet: 4.6,
          pin: (h.arm || 0) + 0.8,
          trap: 1.4,
          paw: (h.hw || 0) + 2,
          boost: 2,
          sponge: 1.8,
          jet: 1.6,
          gust: Math.hypot(h.hw || 0, h.hd || 0) + 0.5,
        }[h.k];
        put(this.gridH, h, h.x, h.z, r);
      }
    }
    return this;
  }
  near(x, z) {
    return this.gridP.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE;
  }
  hazNear(x, z) {
    return this.gridH.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE;
  }
  /** The nearest point of the course line. Pass the last segment to search only around it (-1: everywhere). */
  locate(x, y, z, from, o = {}) {
    const P = this.path;
    let a = 0,
      b = P.length - 2;
    if (from >= 0) {
      a = Math.max(0, from - 2);
      b = Math.min(P.length - 2, from + 5);
    }
    let best = Infinity;
    o.i = a;
    o.s = P[a] ? P[a].s : 0;
    o.off = 0;
    for (let i = a; i <= b; i++) {
      const p = P[i],
        q = P[i + 1];
      const dx = q.x - p.x,
        dz = q.z - p.z,
        l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const t = clamp(((x - p.x) * dx + (z - p.z) * dz) / l2, 0, 1);
      const ex = x - p.x - dx * t,
        ez = z - p.z - dz * t,
        ey = (y - lerp(p.y, q.y, t)) * 0.5;
      const d = ex * ex + ez * ez + ey * ey;
      if (d < best) {
        best = d;
        o.i = i;
        o.s = lerp(p.s, q.s, t);
        const l = Math.sqrt(l2);
        o.off = (ex * -dz + ez * dx) / l; // + is right of the line
        o.dx = dx / l;
        o.dz = dz / l;
      }
    }
    return o;
  }
  /** The point s metres along the course. */
  point(s, o = {}, from = 0) {
    const P = this.path;
    let i = clamp(from, 0, P.length - 2);
    while (i > 0 && P[i].s > s) i--;
    while (i < P.length - 2 && P[i + 1].s < s) i++;
    const p = P[i],
      q = P[i + 1];
    const l = q.s - p.s || 1;
    const t = clamp((s - p.s) / l, 0, 1);
    o.x = lerp(p.x, q.x, t);
    o.y = lerp(p.y, q.y, t);
    o.z = lerp(p.z, q.z, t);
    const h = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    o.dx = (q.x - p.x) / h;
    o.dz = (q.z - p.z) / h;
    o.i = i;
    return o;
  }
  /** Where racer n of the starting grid stands. */
  grid(n) {
    const g = this.grid0,
      col = (n % 4) - 1.5,
      row = Math.floor(n / 4);
    const r = col * 2,
      f = -row * 2.1;
    return {
      x: g.x - Math.cos(g.yaw) * r + Math.sin(g.yaw) * f,
      y: g.y,
      z: g.z + Math.sin(g.yaw) * r + Math.cos(g.yaw) * f,
      yaw: g.yaw,
    };
  }
}
