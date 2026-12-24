// How bots find their way: every spot a body can stand on, half a metre apart, and for each goal the way there
// from everywhere (worked out once, the first time somebody wants to go there).
import { BODY, STEP } from './world.js';
const G = 0.5;

export class Nav {
  constructor(world, start) {
    this.nodes = []; // { x, y, z, tight }
    this.links = []; // for each node, the nodes next to it
    this.cols = new Map();
    this.fields = new Map();
    const key = (i, k) => i * 1000 + k;
    const find = (i, k, y) =>
      (this.cols.get(key(i, k)) || []).find((n) => Math.abs(this.nodes[n].y - y) < 1.2);
    const p = { x: 0, y: 0, z: 0 };
    const stand = (i, k, y) => {
      p.x = i * G;
      p.z = k * G;
      const f = world.floor(p.x, p.z, y, 0.1, STEP);
      if (f < y - STEP - 0.05) return -1;
      p.y = f;
      if (world.push(p, BODY - 0.02)) {
        // a little to the side will do; more means something is in the way
        if (Math.hypot(p.x - i * G, p.z - k * G) > 0.2 || world.push(p, BODY - 0.04)) return -1;
      }
      const old = find(i, k, f);
      if (old !== undefined) return old;
      const n = this.nodes.length;
      this.nodes.push({ x: p.x, y: f, z: p.z, i, k, tight: 0 });
      this.links.push([]);
      const c = key(i, k);
      if (!this.cols.has(c)) this.cols.set(c, []);
      this.cols.get(c).push(n);
      return n;
    };
    const first = stand(Math.round(start.x / G), Math.round(start.z / G), start.y);
    const mid = { x: 0, y: 0, z: 0 };
    for (let n = first; n >= 0 && n < this.nodes.length; n++) {
      const a = this.nodes[n];
      const open = {};
      for (const [di, dk] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        // prettier-ignore
        if (di && dk && !(open[`${di},0`] && open[`0,${dk}`])) continue; // no cutting corners
        const m = stand(a.i + di, a.k + dk, a.y);
        if (m < 0) continue;
        const b = this.nodes[m];
        // (nothing thin in between)
        mid.x = (a.x + b.x) / 2;
        mid.z = (a.z + b.z) / 2;
        mid.y = Math.max(a.y, b.y);
        const [mx, mz] = [mid.x, mid.z];
        world.push(mid, BODY - 0.04);
        if (Math.hypot(mid.x - mx, mid.z - mz) > 0.12) continue;
        open[`${di},${dk}`] = true;
        this.links[n].push(m);
      }
      if (this.links[n].length < 8) a.tight = 1;
    }
    // the same links in flat arrays, with what each step costs: a goal's field is worked out often
    const N = this.nodes.length;
    this.off = new Int32Array(N + 1);
    for (let n = 0; n < N; n++) this.off[n + 1] = this.off[n] + this.links[n].length;
    this.to = new Int32Array(this.off[N]);
    this.cost = new Uint8Array(this.off[N]);
    for (let n = 0; n < N; n++)
      this.links[n].forEach((m, e) => {
        const [a, b] = [this.nodes[n], this.nodes[m]];
        this.to[this.off[n] + e] = m;
        this.cost[this.off[n] + e] = (a.i !== b.i && a.k !== b.k ? 14 : 10) + (b.tight ? 6 : 0);
      });
    this.rings = Array.from({ length: 32 }, () => []);
  }
  /** A node close by that many goals share, so that following somebody does not need a new field at every step. */
  coarse(n) {
    if (n < 0) return n;
    const even = (m) => !(this.nodes[m].i & 1) && !(this.nodes[m].k & 1);
    return even(n) ? n : (this.links[n].find(even) ?? n);
  }
  /** The nearest node to a point (within reach), or -1. */
  at(x, y, z, reach = 5) {
    const [i, k] = [Math.round(x / G), Math.round(z / G)];
    let [best, bd] = [-1, 1e9];
    for (let r = 0; r <= reach && best < 0; r++)
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          for (const n of this.cols.get((i + a) * 1000 + k + b) || []) {
            const q = this.nodes[n];
            const d = Math.hypot(q.x - x, q.z - z) + Math.abs(q.y - y) * 3;
            if (Math.abs(q.y - y) < 1.2 && d < bd) [best, bd] = [n, d];
          }
        }
    return best;
  }
  /** From every node, how far it is to goal (in tenths of a step). */
  field(goal) {
    let f = this.fields.get(goal);
    if (f) return f;
    f = new Uint16Array(this.nodes.length).fill(65535);
    f[goal] = 0;
    // (no step costs more than 20, so 32 rings used round and round are enough)
    const { rings, off, to, cost } = this;
    rings[0].push(goal);
    for (let d = 0, left = 1; left > 0; d++) {
      const ring = rings[d & 31];
      for (let q = 0; q < ring.length; q++) {
        const n = ring[q];
        if (f[n] !== d) continue;
        for (let e = off[n]; e < off[n + 1]; e++) {
          const v = d + cost[e];
          if (v < f[to[e]]) {
            f[to[e]] = v;
            rings[v & 31].push(to[e]);
            left++;
          }
        }
      }
      left -= ring.length;
      ring.length = 0;
    }
    if (this.fields.size > 300) this.fields.delete(this.fields.keys().next().value);
    this.fields.set(goal, f);
    return f;
  }
  /** Metres to walk from a point to a goal node (Infinity when there is no way). */
  far(x, y, z, goal) {
    const n = this.at(x, y, z);
    if (n < 0) return Infinity;
    const v = this.field(goal)[n];
    return v === 65535 ? Infinity : (v / 10) * G;
  }
  /** The point to walk to next on the way to goal: a few steps ahead, as long as the way there is straight. */
  next(x, y, z, goal, ahead = 3) {
    let n = this.at(x, y, z);
    if (n < 0) return null;
    const f = this.field(goal);
    if (f[n] === 65535) return null;
    let way = null;
    for (let s = 0; s < ahead && f[n] > 0; s++) {
      let best = n;
      for (const m of this.links[n]) if (f[m] < f[best]) best = m;
      if (best === n) break;
      const d = [this.nodes[best].i - this.nodes[n].i, this.nodes[best].k - this.nodes[n].k].join();
      if (way !== null && d !== way) break;
      way = d;
      n = best;
    }
    return this.nodes[n];
  }
}
