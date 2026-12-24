// The solid side of the ship: what stops a body, what it stands on and what blocks a look.
// Pure (no DOM, no three.js): the server, the browser and the tests all use it.
const CELL = 2;
export const BODY = 0.28; // how wide a person is (radius)
export const TALL = 1.7;
export const STEP = 0.45; // the highest step taken without a jump

/** A box: middle, half sizes, turned by yaw. see: you can look over or through it. */
export function solid(x, y, z, w, h, d, o = {}) {
  const yaw = o.yaw || 0;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const [hx, hz] = [w / 2, d / 2];
  const ex = Math.abs(c) * hx + Math.abs(s) * hz;
  const ez = Math.abs(s) * hx + Math.abs(c) * hz;
  return { x, z, hx, hz, c, s, flat: !yaw, y0: y, y1: y + h, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, see: !!o.see, door: o.door ?? -1 }; // prettier-ignore
}

export class World {
  constructor(solids, doors = 0) {
    this.solids = solids;
    this.shut = new Uint8Array(doors); // 1 while a door is closed; its solid counts only then
    let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
    for (const s of solids) {
      x0 = Math.min(x0, s.x0);
      x1 = Math.max(x1, s.x1);
      z0 = Math.min(z0, s.z0);
      z1 = Math.max(z1, s.z1);
    }
    this.x0 = x0 - 2;
    this.z0 = z0 - 2;
    this.nx = Math.ceil((x1 - x0 + 4) / CELL);
    this.nz = Math.ceil((z1 - z0 + 4) / CELL);
    this.grid = Array.from({ length: this.nx * this.nz }, () => []);
    const PAD = 0.6;
    for (const s of solids)
      for (let k = this.iz(s.z0 - PAD); k <= this.iz(s.z1 + PAD); k++)
        for (let i = this.ix(s.x0 - PAD); i <= this.ix(s.x1 + PAD); i++) this.grid[i + k * this.nx].push(s);
  }
  ix(x) {
    return Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / CELL)));
  }
  iz(z) {
    return Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.z0) / CELL)));
  }
  near(x, z) {
    return this.grid[this.ix(x) + this.iz(z) * this.nx];
  }
  gone(s) {
    return s.door >= 0 && !this.shut[s.door];
  }

  /** Moves an upright body out of whatever it cannot step on. p = {x, y, z}. */
  push(p, r = BODY, tall = TALL, step = STEP) {
    let hit = false;
    for (let n = 0; n < 4; n++) {
      let moved = false;
      for (const s of this.near(p.x, p.z)) {
        if (s.y1 <= p.y + step || s.y0 >= p.y + tall || this.gone(s)) continue;
        const [dx, dz] = [p.x - s.x, p.z - s.z];
        const lx = s.flat ? dx : dx * s.c - dz * s.s;
        const lz = s.flat ? dz : dx * s.s + dz * s.c;
        const qx = Math.min(s.hx, Math.max(-s.hx, lx));
        const qz = Math.min(s.hz, Math.max(-s.hz, lz));
        let [ox, oz] = [lx - qx, lz - qz];
        const d2 = ox * ox + oz * oz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          const k = (r - d) / d;
          ox *= k;
          oz *= k;
        } else if (s.hx - Math.abs(lx) < s.hz - Math.abs(lz)) {
          ox = (lx < 0 ? -1 : 1) * (s.hx - Math.abs(lx) + r);
          oz = 0;
        } else {
          ox = 0;
          oz = (lz < 0 ? -1 : 1) * (s.hz - Math.abs(lz) + r);
        }
        p.x += s.flat ? ox : ox * s.c + oz * s.s;
        p.z += s.flat ? oz : -ox * s.s + oz * s.c;
        moved = hit = true;
      }
      if (!moved) break;
    }
    return hit;
  }

  /** The highest floor under a body at height y (not above y + step); -99 when there is none. */
  floor(x, z, y, r = BODY * 0.6, step = STEP) {
    let best = -99;
    for (const s of this.near(x, z)) {
      if (s.y1 > y + step + 1e-4 || s.y1 <= best || this.gone(s)) continue;
      const [dx, dz] = [x - s.x, z - s.z];
      const lx = Math.abs(s.flat ? dx : dx * s.c - dz * s.s) - s.hx;
      const lz = Math.abs(s.flat ? dz : dx * s.s + dz * s.c) - s.hz;
      if (lx < r && lz < r) best = s.y1;
    }
    return best;
  }

  /** One step of walking: the wished way (vx, vz in m/s) for dt seconds. Keeps p on the floor. */
  walk(p, vx, vz, dt) {
    const n = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.12));
    for (let i = 0; i < n; i++) {
      const old = [p.x, p.z];
      p.x += (vx * dt) / n;
      p.z += (vz * dt) / n;
      this.push(p);
      const f = this.floor(p.x, p.z, p.y);
      if (f < p.y - 1.2) [p.x, p.z] = old; // never off an edge
    }
    const f = this.floor(p.x, p.z, p.y);
    if (f > -50) p.y = f > p.y ? Math.min(f, p.y + dt * 4.5) : Math.max(f, p.y - dt * 5.5);
  }

  /** How far a ray gets (0..max) before something you cannot see through. d has length 1. */
  ray(o, d, max, all = false) {
    let best = max;
    const mark = (this.mark = (this.mark || 0) + 1);
    const flat = Math.hypot(d.x, d.z);
    const n = Math.ceil((max * flat) / (CELL * 0.4)) + 1;
    let last = null;
    for (let i = 0; i <= n; i++) {
      const t = (max * i) / n;
      if (t > best + CELL) break;
      const list = this.near(o.x + d.x * t, o.z + d.z * t);
      if (list === last) continue;
      last = list;
      for (let q = 0; q < list.length; q++) {
        const s = list[q];
        if (s.mark === mark) continue;
        s.mark = mark;
        if ((s.see && !all) || this.gone(s)) continue;
        // the three pairs of sides, one after the other: in by a, out by b
        let a = 0;
        let b = best;
        if (d.y > 1e-9 || d.y < -1e-9) {
          const u = (s.y0 - o.y) / d.y;
          const w = (s.y1 - o.y) / d.y;
          a = Math.max(a, u < w ? u : w);
          b = Math.min(b, u < w ? w : u);
          if (a > b) continue;
        } else if (o.y < s.y0 || o.y > s.y1) continue;
        const dx = o.x - s.x;
        const dz = o.z - s.z;
        const lx = s.flat ? dx : dx * s.c - dz * s.s;
        const lz = s.flat ? dz : dx * s.s + dz * s.c;
        const ex = s.flat ? d.x : d.x * s.c - d.z * s.s;
        const ez = s.flat ? d.z : d.x * s.s + d.z * s.c;
        if (ex > 1e-9 || ex < -1e-9) {
          const u = (-s.hx - lx) / ex;
          const w = (s.hx - lx) / ex;
          a = Math.max(a, u < w ? u : w);
          b = Math.min(b, u < w ? w : u);
          if (a > b) continue;
        } else if (lx < -s.hx || lx > s.hx) continue;
        if (ez > 1e-9 || ez < -1e-9) {
          const u = (-s.hz - lz) / ez;
          const w = (s.hz - lz) / ez;
          a = Math.max(a, u < w ? u : w);
          b = Math.min(b, u < w ? w : u);
          if (a > b) continue;
        } else if (lz < -s.hz || lz > s.hz) continue;
        if (a < best) best = a;
      }
    }
    return best;
  }
  /** Can someone at a (eye point) see b? */
  clear(a, b) {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const l = Math.hypot(d.x, d.y, d.z);
    if (l < 0.05) return true;
    d.x /= l;
    d.y /= l;
    d.z /= l;
    return this.ray(a, d, l) >= l - 0.02;
  }
}
