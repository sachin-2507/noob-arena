// The solid side of a map: what stops you, what a ray hits, where bots can walk and how light spreads.
// Pure (no DOM, no three.js), so Node tests can import it.
//
// A solid is a box { c: [x,y,z] middle, h: [hx,hy,hz] half sizes, yaw } or, with cyl: true, an upright cylinder of
// radius h[0]. alb is its average colour (linear light), used for the light it throws back.
import { clamp } from './logic.js';

const CELL = 1; // solids are looked up in squares this wide
const TRI = 0.5; // triangles in cubes this wide

export class World {
  /** parts: [{ pos, index }] drawn geometry; solids as above; lo / hi: the corners of the whole map. */
  constructor({ parts = [], solids, lo, hi }) {
    this.parts = parts;
    this.solids = solids;
    this.lo = lo;
    this.hi = hi;
    for (const s of solids) {
      s.cos = Math.cos(s.yaw || 0);
      s.sin = Math.sin(s.yaw || 0);
      const ex = s.cyl ? s.h[0] : Math.abs(s.cos) * s.h[0] + Math.abs(s.sin) * s.h[2];
      const ez = s.cyl ? s.h[0] : Math.abs(s.sin) * s.h[0] + Math.abs(s.cos) * s.h[2];
      s.x0 = s.c[0] - ex;
      s.x1 = s.c[0] + ex;
      s.z0 = s.c[2] - ez;
      s.z1 = s.c[2] + ez;
      s.y0 = s.c[1] - s.h[1];
      s.y1 = s.c[1] + s.h[1];
    }
    this.nx = Math.ceil((hi[0] - lo[0]) / CELL) + 1;
    this.nz = Math.ceil((hi[2] - lo[2]) / CELL) + 1;
    this.grid = Array.from({ length: this.nx * this.nz }, () => []);
    const PAD = 0.75; // so one cell holds everything a body in it can touch
    for (const s of solids)
      for (let k = this.iz(s.z0 - PAD); k <= this.iz(s.z1 + PAD); k++)
        for (let i = this.ix(s.x0 - PAD); i <= this.ix(s.x1 + PAD); i++) this.grid[i + k * this.nx].push(s);
    this.indexTriangles();
  }

  ix(x) {
    return clamp(Math.floor((x - this.lo[0]) / CELL), 0, this.nx - 1);
  }
  iz(z) {
    return clamp(Math.floor((z - this.lo[2]) / CELL), 0, this.nz - 1);
  }
  near(x, z) {
    return this.grid[this.ix(x) + this.iz(z) * this.nx];
  }

  /* ---------- standing, walking, bumping ---------- */

  /** Pushes an upright body (radius r, from feet y to y + tall) out of everything it cannot step on. */
  push(p, r, tall, step) {
    let touched = null;
    for (let n = 0; n < 4; n++) {
      let moved = false;
      for (const s of this.near(p[0], p[2])) {
        if (s.y1 <= p[1] + step || s.y0 >= p[1] + tall) continue;
        const hit = pushOut(s, p[0], p[2], r);
        if (!hit) continue;
        p[0] += hit[0];
        p[2] += hit[1];
        touched = s;
        moved = true;
      }
      if (!moved) break;
    }
    return touched;
  }

  /** The highest floor under the body that is not above y + step. */
  floor(x, z, y, r, step) {
    let best = -99;
    for (const s of this.near(x, z))
      if (s.y1 <= y + step + 1e-4 && s.y1 > best && gap(s, x, z) < r) best = s.y1;
    return best;
  }

  /** The lowest underside above y. */
  roof(x, z, y, r) {
    let best = 99;
    for (const s of this.near(x, z)) if (s.y0 >= y - 1e-4 && s.y0 < best && gap(s, x, z) < r) best = s.y0;
    return best;
  }

  inside(x, y, z, deep = 0.04) {
    for (const s of this.near(x, z))
      if (y > s.y0 + deep && y < s.y1 - deep && gap(s, x, z) < 1e-6 && depth(s, x, z) > deep) return s;
    return null;
  }

  /** Nearest solid along a ray: { t, n, s } or null. d must have length 1. */
  castSolid(o, d, max) {
    let best = null;
    const seen = new Set();
    const steps = Math.ceil(max / (CELL * 0.5));
    for (let i = 0; i <= steps; i++) {
      const t = Math.min(max, i * CELL * 0.5);
      if (best && best.t < t - CELL) break;
      for (const s of this.near(o[0] + d[0] * t, o[2] + d[2] * t)) {
        if (seen.has(s)) continue;
        seen.add(s);
        const hit = raySolid(s, o, d);
        if (hit && hit.t <= max && (!best || hit.t < best.t)) best = { ...hit, s };
      }
    }
    return best;
  }

  /* ---------- exact rays against the drawn triangles ---------- */

  indexTriangles() {
    const dim = [0, 1, 2].map((i) => Math.ceil((this.hi[i] - this.lo[i]) / TRI) + 2);
    this.tdim = dim;
    this.tlo = this.lo.map((v) => v - TRI * 0.5);
    let n = 0;
    for (const p of this.parts) n += p.index.length / 3;
    const V = new Float32Array(n * 9);
    this.triPart = new Uint16Array(n);
    this.triAt = new Int32Array(n);
    let t = 0;
    this.parts.forEach((p, pi) => {
      for (let i = 0; i < p.index.length; i += 3, t++) {
        for (let q = 0; q < 3; q++)
          for (let a = 0; a < 3; a++) V[t * 9 + q * 3 + a] = p.pos[p.index[i + q] * 3 + a];
        this.triPart[t] = pi;
        this.triAt[t] = i;
      }
    });
    this.V = V;
    const count = new Int32Array(dim[0] * dim[1] * dim[2] + 1);
    const each = (fn) => {
      const lo = [0, 0, 0];
      const hi = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const o = i * 9;
        for (let a = 0; a < 3; a++) {
          const [p, q, r] = [V[o + a], V[o + 3 + a], V[o + 6 + a]];
          lo[a] = clamp(Math.floor((Math.min(p, q, r) - 1e-3 - this.tlo[a]) / TRI), 0, dim[a] - 1);
          hi[a] = clamp(Math.floor((Math.max(p, q, r) + 1e-3 - this.tlo[a]) / TRI), 0, dim[a] - 1);
        }
        const many = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 8;
        const pl = many ? plane(V, o) : null;
        for (let k = lo[2]; k <= hi[2]; k++)
          for (let j = lo[1]; j <= hi[1]; j++)
            for (let x = lo[0]; x <= hi[0]; x++) {
              if (pl) {
                const d =
                  pl[0] * (this.tlo[0] + (x + 0.5) * TRI) +
                  pl[1] * (this.tlo[1] + (j + 0.5) * TRI) +
                  pl[2] * (this.tlo[2] + (k + 0.5) * TRI) -
                  pl[3];
                if (Math.abs(d) > pl[4]) continue;
              }
              fn(x + dim[0] * (j + dim[1] * k), i);
            }
      }
    };
    each((c) => count[c + 1]++);
    for (let i = 1; i < count.length; i++) count[i] += count[i - 1];
    const fill = count.slice();
    const list = new Int32Array(count[count.length - 1]);
    each((c, i) => (list[fill[c]++] = i));
    this.tstart = count;
    this.tlist = list;
    this.stamp = new Int32Array(n);
    this.stampNo = 0;
  }

  /** First drawn triangle a ray meets: { t, tri, u, v } or null. Backs of triangles count too. */
  cast(o, d, max = 60) {
    const { tdim: dim, tlo: lo, V, tstart, tlist, stamp } = this;
    const no = ++this.stampNo;
    let t0 = 0;
    let t1 = max;
    for (let a = 0; a < 3; a++) {
      const hi = lo[a] + dim[a] * TRI;
      if (Math.abs(d[a]) < 1e-9) {
        if (o[a] < lo[a] || o[a] > hi) return null;
        continue;
      }
      const p = (lo[a] - o[a]) / d[a];
      const q = (hi - o[a]) / d[a];
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
    }
    if (t0 > t1) return null;
    const c = [0, 0, 0];
    const st = [0, 0, 0];
    const next = [0, 0, 0];
    const dt = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const x = (o[a] + d[a] * (t0 + 1e-6) - lo[a]) / TRI;
      c[a] = clamp(Math.floor(x), 0, dim[a] - 1);
      st[a] = d[a] > 0 ? 1 : -1;
      dt[a] = Math.abs(d[a]) < 1e-9 ? 1e9 : TRI / Math.abs(d[a]);
      next[a] = Math.abs(d[a]) < 1e-9 ? 1e9 : (lo[a] + (c[a] + (d[a] > 0 ? 1 : 0)) * TRI - o[a]) / d[a];
    }
    let best = null;
    let bt = t1;
    for (;;) {
      const cell = c[0] + dim[0] * (c[1] + dim[1] * c[2]);
      for (let i = tstart[cell], e = tstart[cell + 1]; i < e; i++) {
        const tri = tlist[i];
        if (stamp[tri] === no) continue;
        stamp[tri] = no;
        const q = tri * 9;
        const e1x = V[q + 3] - V[q];
        const e1y = V[q + 4] - V[q + 1];
        const e1z = V[q + 5] - V[q + 2];
        const e2x = V[q + 6] - V[q];
        const e2y = V[q + 7] - V[q + 1];
        const e2z = V[q + 8] - V[q + 2];
        const hx = d[1] * e2z - d[2] * e2y;
        const hy = d[2] * e2x - d[0] * e2z;
        const hz = d[0] * e2y - d[1] * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (det > -1e-10 && det < 1e-10) continue;
        const f = 1 / det;
        const sx = o[0] - V[q];
        const sy = o[1] - V[q + 1];
        const sz = o[2] - V[q + 2];
        const u = f * (sx * hx + sy * hy + sz * hz);
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y;
        const qy = sz * e1x - sx * e1z;
        const qz = sx * e1y - sy * e1x;
        const v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
        if (v < 0 || u + v > 1) continue;
        const t = f * (e2x * qx + e2y * qy + e2z * qz);
        if (t > 1e-4 && t < bt) {
          bt = t;
          best = { t, tri, u, v };
        }
      }
      const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      if (next[a] > bt) break;
      c[a] += st[a];
      if (c[a] < 0 || c[a] >= dim[a]) break;
      next[a] += dt[a];
    }
    return best;
  }

  /** Can a sees b, with nothing drawn between them? slack: how far before b something may be. */
  sees(a, b, slack = 0.12) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = Math.hypot(...d);
    if (len < 1e-3) return true;
    const hit = this.cast(
      a,
      d.map((v) => v / len),
      len,
    );
    return !hit || hit.t > len - slack;
  }

  /* ---------- where bots can walk ---------- */

  buildNav(tall = 1.45, r = 0.2, step = 0.38) {
    const N = 0.4;
    const nx = Math.floor((this.hi[0] - this.lo[0]) / N);
    const nz = Math.floor((this.hi[2] - this.lo[2]) / N);
    const cells = Array.from({ length: nx * nz }, () => []);
    const nodes = [];
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const x = this.lo[0] + (i + 0.5) * N;
        const z = this.lo[2] + (k + 0.5) * N;
        const tops = new Set();
        for (const s of this.near(x, z)) if (gap(s, x, z) < 0.05) tops.add(Math.round(s.y1 * 1000) / 1000);
        for (const y of [...tops].sort((a, b) => a - b)) {
          if (y > this.hi[1] - tall) continue;
          let free = true;
          for (const s of this.near(x, z))
            if (s.y1 > y + step && s.y0 < y + tall && gap(s, x, z) < r) {
              free = false;
              break;
            }
          if (!free) continue;
          const node = { id: nodes.length, x, y, z, to: [], i, k, zone: -1 };
          nodes.push(node);
          cells[i + k * nx].push(node);
        }
      }
    for (const n of nodes)
      for (let dk = -1; dk <= 1; dk++)
        for (let di = -1; di <= 1; di++) {
          if ((!di && !dk) || n.i + di < 0 || n.i + di >= nx || n.k + dk < 0 || n.k + dk >= nz) continue;
          if (di && dk) {
            // no cutting corners
            const side = [cells[n.i + di + n.k * nx], cells[n.i + (n.k + dk) * nx]];
            if (side.some((l) => !l.some((m) => Math.abs(m.y - n.y) <= step))) continue;
          }
          for (const m of cells[n.i + di + (n.k + dk) * nx])
            if (m.y - n.y <= step && n.y - m.y <= 1.3) n.to.push(m.id);
        }
    this.nav = { N, nx, nz, cells, nodes };
    return this.nav;
  }

  /** Marks everything you can walk to and back from a place, and returns those nodes. */
  reachable(from) {
    const start = this.node(from);
    if (!start) return [];
    const { nodes } = this.nav;
    const seen = new Uint8Array(nodes.length);
    const out = [start];
    seen[start.id] = 1;
    for (let q = 0; q < out.length; q++)
      for (const m of out[q].to)
        if (!seen[m]) {
          seen[m] = 1;
          out.push(nodes[m]);
        }
    return out;
  }

  node([x, y, z]) {
    const { N, nx, nz, cells } = this.nav;
    const i = Math.floor((x - this.lo[0]) / N);
    const k = Math.floor((z - this.lo[2]) / N);
    let best = null;
    let bd = 1e9;
    for (let ring = 0; ring < 5 && !best; ring++)
      for (let dk = -ring; dk <= ring; dk++)
        for (let di = -ring; di <= ring; di++) {
          if (Math.max(Math.abs(di), Math.abs(dk)) !== ring) continue;
          if (i + di < 0 || i + di >= nx || k + dk < 0 || k + dk >= nz) continue;
          for (const n of cells[i + di + (k + dk) * nx]) {
            const d = (n.x - x) ** 2 + (n.z - z) ** 2 + (n.y - y) ** 2 * 4;
            if (d < bd) {
              bd = d;
              best = n;
            }
          }
        }
    return best;
  }

  /** A walking route as a list of places, or null. */
  path(from, to) {
    const a = this.node(from);
    const b = this.node(to);
    if (!a || !b) return null;
    const { nodes } = this.nav;
    const g = new Float32Array(nodes.length).fill(1e9);
    const prev = new Int32Array(nodes.length).fill(-1);
    const heap = new Heap();
    g[a.id] = 0;
    heap.push(a.id, 0);
    while (heap.size) {
      const id = heap.pop();
      if (id === b.id) break;
      const n = nodes[id];
      for (const m of n.to) {
        const e = nodes[m];
        const c = g[id] + Math.hypot(e.x - n.x, e.z - n.z) + Math.abs(e.y - n.y) * 0.7;
        if (c < g[m] - 1e-4) {
          g[m] = c;
          prev[m] = id;
          heap.push(m, c + Math.hypot(e.x - b.x, e.z - b.z));
        }
      }
    }
    if (g[b.id] > 1e8) return null;
    const out = [];
    for (let id = b.id; id >= 0; id = prev[id]) out.push([nodes[id].x, nodes[id].y, nodes[id].z]);
    return out.reverse();
  }
}

class Heap {
  constructor() {
    this.k = [];
    this.v = [];
  }
  get size() {
    return this.k.length;
  }
  push(v, k) {
    let i = this.k.length;
    this.k.push(k);
    this.v.push(v);
    while (i) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= k) break;
      this.k[i] = this.k[p];
      this.v[i] = this.v[p];
      i = p;
    }
    this.k[i] = k;
    this.v[i] = v;
  }
  pop() {
    const out = this.v[0];
    const k = this.k.pop();
    const v = this.v.pop();
    const n = this.k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && this.k[c + 1] < this.k[c]) c++;
        if (this.k[c] >= k) break;
        this.k[i] = this.k[c];
        this.v[i] = this.v[c];
        i = c;
      }
      this.k[i] = k;
      this.v[i] = v;
    }
    return out;
  }
}

/* ---------- one solid ---------- */

const toLocal = (s, x, z) => {
  const dx = x - s.c[0];
  const dz = z - s.c[2];
  return [dx * s.cos - dz * s.sin, dx * s.sin + dz * s.cos];
};

/** Level distance from a point to the solid's outline; 0 inside. */
export function gap(s, x, z) {
  if (s.cyl) return Math.max(0, Math.hypot(x - s.c[0], z - s.c[2]) - s.h[0]);
  const [lx, lz] = toLocal(s, x, z);
  return Math.hypot(Math.max(0, Math.abs(lx) - s.h[0]), Math.max(0, Math.abs(lz) - s.h[2]));
}

/** How deep a point inside the outline is. */
function depth(s, x, z) {
  if (s.cyl) return s.h[0] - Math.hypot(x - s.c[0], z - s.c[2]);
  const [lx, lz] = toLocal(s, x, z);
  return Math.min(s.h[0] - Math.abs(lx), s.h[2] - Math.abs(lz));
}

function pushOut(s, x, z, r) {
  if (s.cyl) {
    const dx = x - s.c[0];
    const dz = z - s.c[2];
    const d = Math.hypot(dx, dz);
    const over = s.h[0] + r - d;
    if (over <= 1e-6) return null;
    return d > 1e-6 ? [(dx / d) * over, (dz / d) * over] : [over, 0];
  }
  const [lx, lz] = toLocal(s, x, z);
  const cx = clamp(lx, -s.h[0], s.h[0]);
  const cz = clamp(lz, -s.h[2], s.h[2]);
  let dx = lx - cx;
  let dz = lz - cz;
  const d = Math.hypot(dx, dz);
  if (d >= r - 1e-6) return null;
  if (d > 1e-6) {
    dx *= (r - d) / d;
    dz *= (r - d) / d;
  } else if (s.h[0] - Math.abs(lx) < s.h[2] - Math.abs(lz)) {
    dx = (lx < 0 ? -1 : 1) * (s.h[0] - Math.abs(lx) + r);
    dz = 0;
  } else {
    dx = 0;
    dz = (lz < 0 ? -1 : 1) * (s.h[2] - Math.abs(lz) + r);
  }
  return [dx * s.cos + dz * s.sin, -dx * s.sin + dz * s.cos];
}

export function raySolid(s, o, d) {
  const [ox, oz] = toLocal(s, o[0], o[2]);
  const oy = o[1] - s.c[1];
  const dx = d[0] * s.cos - d[2] * s.sin;
  const dz = d[0] * s.sin + d[2] * s.cos;
  const dy = d[1];
  let t0 = -1e9;
  let t1 = 1e9;
  let n = null;
  const slab = (p, v, h, axis) => {
    if (Math.abs(v) < 1e-9) return Math.abs(p) <= h;
    const a = (-h - p) / v;
    const b = (h - p) / v;
    if (Math.min(a, b) > t0) {
      t0 = Math.min(a, b);
      n = [0, 0, 0];
      n[axis] = v > 0 ? -1 : 1;
    }
    t1 = Math.min(t1, Math.max(a, b));
    return t0 <= t1;
  };
  if (!slab(oy, dy, s.h[1], 1)) return null;
  if (s.cyl) {
    const a = dx * dx + dz * dz;
    const b = ox * dx + oz * dz;
    const c = ox * ox + oz * oz - s.h[0] * s.h[0];
    if (a < 1e-12) {
      if (c > 0) return null;
    } else {
      const q = b * b - a * c;
      if (q < 0) return null;
      const e = (-b - Math.sqrt(q)) / a;
      if (e > t0) {
        t0 = e;
        n = [(ox + dx * e) / s.h[0], 0, (oz + dz * e) / s.h[0]];
      }
      t1 = Math.min(t1, (-b + Math.sqrt(q)) / a);
    }
  } else if (!slab(ox, dx, s.h[0], 0) || !slab(oz, dz, s.h[2], 2)) return null;
  if (t0 > t1 || t0 < 1e-5 || !n) return null;
  return { t: t0, n: [n[0] * s.cos + n[2] * s.sin, n[1], -n[0] * s.sin + n[2] * s.cos] };
}

/** A triangle's plane (unit normal, offset) and how far a grid cube's corner reaches along it. */
function plane(V, o) {
  const a = [V[o + 3] - V[o], V[o + 4] - V[o + 1], V[o + 5] - V[o + 2]];
  const b = [V[o + 6] - V[o], V[o + 7] - V[o + 1], V[o + 8] - V[o + 2]];
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = Math.hypot(...n) || 1;
  const [x, y, z] = n.map((v) => v / l);
  const reach = (Math.abs(x) + Math.abs(y) + Math.abs(z)) * TRI * 0.5 + 2e-3;
  return [x, y, z, x * V[o] + y * V[o + 1] + z * V[o + 2], reach];
}

/* ---------- light ----------
 * The whole map's light is worked out once, on a coarse 3D grid: what each lamp sends there, blocked by solids, and
 * what the walls and furniture throw back (with their colour) twice. Bodies and walls are then lit by the same grid,
 * so paint copied from a wall looks like the wall.
 */
export function bakeLight(
  world,
  lights,
  { cell = 0.5, ambient = [0.02, 0.02, 0.02], rays = 32, bounces = 2 } = {},
) {
  const V = 0.25;
  const lo = world.lo;
  const vd = [0, 1, 2].map((i) => Math.ceil((world.hi[i] - lo[i]) / V));
  const solid = new Uint8Array(vd[0] * vd[1] * vd[2]);
  const alb = new Float32Array(solid.length * 3);
  const vat = (x, y, z) => x + vd[0] * (y + vd[1] * z);
  for (const s of world.solids) {
    if (s.clear) continue;
    const r = (a, i) => clamp(Math.floor((a - lo[i]) / V), 0, vd[i] - 1);
    for (let z = r(s.z0 - 0.06, 2); z <= r(s.z1 + 0.06, 2); z++)
      for (let y = r(s.y0 - 0.06, 1); y <= r(s.y1 + 0.06, 1); y++)
        for (let x = r(s.x0 - 0.06, 0); x <= r(s.x1 + 0.06, 0); x++) {
          const wx = lo[0] + (x + 0.5) * V;
          const wy = lo[1] + (y + 0.5) * V;
          const wz = lo[2] + (z + 0.5) * V;
          if (wy < s.y0 - 0.06 || wy > s.y1 + 0.06 || gap(s, wx, wz) > 0.06) continue;
          const i = vat(x, y, z);
          solid[i] = 1;
          alb.set(s.alb || [0.4, 0.4, 0.4], i * 3);
        }
  }
  const dim = [0, 1, 2].map((i) => Math.ceil((world.hi[i] - lo[i]) / cell));
  const n = dim[0] * dim[1] * dim[2];
  const at = (x, y, z) => x + dim[0] * (y + dim[1] * z);
  // four numbers per colour: plain, and how much more from +x, +y, +z
  const direct = [0, 1, 2].map(() => new Float32Array(n * 4));
  const open = new Uint8Array(n);

  const hitAt = { i: -1, px: 0, py: 0, pz: 0, axis: 0 };
  /** Walks the voxels; true when something solid is met before max. */
  const march = (ox, oy, oz, dx, dy, dz, max) => {
    let x = Math.floor((ox - lo[0]) / V);
    let y = Math.floor((oy - lo[1]) / V);
    let z = Math.floor((oz - lo[2]) / V);
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const tx = Math.abs(dx) < 1e-6 ? 1e9 : V / Math.abs(dx);
    const ty = Math.abs(dy) < 1e-6 ? 1e9 : V / Math.abs(dy);
    const tz = Math.abs(dz) < 1e-6 ? 1e9 : V / Math.abs(dz);
    let nx = tx > 1e8 ? 1e9 : (lo[0] + (x + (dx > 0 ? 1 : 0)) * V - ox) / dx;
    let ny = ty > 1e8 ? 1e9 : (lo[1] + (y + (dy > 0 ? 1 : 0)) * V - oy) / dy;
    let nz = tz > 1e8 ? 1e9 : (lo[2] + (z + (dz > 0 ? 1 : 0)) * V - oz) / dz;
    for (;;) {
      const px = x;
      const py = y;
      const pz = z;
      let axis;
      let t;
      if (nx < ny && nx < nz) {
        t = nx;
        x += sx;
        nx += tx;
        axis = 0;
      } else if (ny < nz) {
        t = ny;
        y += sy;
        ny += ty;
        axis = 1;
      } else {
        t = nz;
        z += sz;
        nz += tz;
        axis = 2;
      }
      if (t > max || x < 0 || y < 0 || z < 0 || x >= vd[0] || y >= vd[1] || z >= vd[2]) return false;
      const i = vat(x, y, z);
      if (solid[i]) {
        hitAt.i = i;
        hitAt.px = px;
        hitAt.py = py;
        hitAt.pz = pz;
        hitAt.axis = axis;
        return true;
      }
    }
  };

  for (let z = 0; z < dim[2]; z++)
    for (let y = 0; y < dim[1]; y++)
      for (let x = 0; x < dim[0]; x++) {
        const px = lo[0] + (x + 0.5) * cell;
        const py = lo[1] + (y + 0.5) * cell;
        const pz = lo[2] + (z + 0.5) * cell;
        const vx = Math.floor((px + 1e-3 - lo[0]) / V);
        const vy = Math.floor((py + 1e-3 - lo[1]) / V);
        const vz = Math.floor((pz + 1e-3 - lo[2]) / V);
        const c = at(x, y, z);
        if (vx >= vd[0] || vy >= vd[1] || vz >= vd[2] || solid[vat(vx, vy, vz)]) continue;
        open[c] = 1;
        for (const l of lights) {
          const dx = l.p[0] - px;
          const dy = l.p[1] - py;
          const dz = l.p[2] - pz;
          const d2 = dx * dx + dy * dy + dz * dz;
          const range = l.range || 9;
          if (d2 > range * range) continue;
          const d = Math.sqrt(d2) || 1e-3;
          if (march(px + 1e-3, py + 1e-3, pz + 1e-3, dx / d, dy / d, dz / d, d - 0.3)) continue;
          const win = (1 - (d2 / (range * range)) ** 2) ** 2;
          let e = (l.power * win) / (d2 + 0.35);
          if (l.down) e *= clamp((dy / d) * 1.4 + 0.25, 0, 1); // a panel or shade shines mostly down
          for (let k = 0; k < 3; k++) {
            const v = e * l.color[k];
            const o = direct[k];
            o[c * 4] += v * 0.25;
            o[c * 4 + 1] += (v * 0.5 * dx) / d;
            o[c * 4 + 2] += (v * 0.5 * dy) / d;
            o[c * 4 + 3] += (v * 0.5 * dz) / d;
          }
        }
      }

  const dirs = [];
  for (let i = 0; i < rays; i++) {
    const y = 1 - ((i + 0.5) * 2) / rays;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  const ratio = V / cell;
  let total = direct;
  for (let b = 0; b < bounces; b++) {
    const out = direct.map((d) => d.slice());
    for (let z = 0; z < dim[2]; z++)
      for (let y = 0; y < dim[1]; y++)
        for (let x = 0; x < dim[0]; x++) {
          const c = at(x, y, z);
          if (!open[c]) continue;
          const px = lo[0] + (x + 0.5) * cell + 1e-3;
          const py = lo[1] + (y + 0.5) * cell + 1e-3;
          const pz = lo[2] + (z + 0.5) * cell + 1e-3;
          for (const [dx, dy, dz] of dirs) {
            if (!march(px, py, pz, dx, dy, dz, 14)) continue;
            const q =
              at(
                Math.min(dim[0] - 1, Math.floor(hitAt.px * ratio)),
                Math.min(dim[1] - 1, Math.floor(hitAt.py * ratio)),
                Math.min(dim[2] - 1, Math.floor(hitAt.pz * ratio)),
              ) * 4;
            const sign = -Math.sign([dx, dy, dz][hitAt.axis]);
            for (let k = 0; k < 3; k++) {
              const e = Math.max(0, total[k][q] + sign * total[k][q + 1 + hitAt.axis]);
              const L = (e * alb[hitAt.i * 3 + k]) / rays;
              const o = out[k];
              o[c * 4] += L;
              o[c * 4 + 1] += 2 * L * dx;
              o[c * 4 + 2] += 2 * L * dy;
              o[c * 4 + 3] += 2 * L * dz;
            }
          }
        }
    total = out;
  }
  for (let c = 0; c < n; c++) if (open[c]) for (let k = 0; k < 3; k++) total[k][c * 4] += ambient[k];
  // cells inside walls take their neighbours' light, so nothing gets a dark edge
  for (let pass = 0; pass < 3; pass++) {
    const was = open.slice();
    for (let z = 0; z < dim[2]; z++)
      for (let y = 0; y < dim[1]; y++)
        for (let x = 0; x < dim[0]; x++) {
          const c = at(x, y, z);
          if (was[c]) continue;
          let m = 0;
          const sum = new Float32Array(12);
          for (const [i, j, k] of NEXT) {
            const [a, e, f] = [x + i, y + j, z + k];
            if (a < 0 || e < 0 || f < 0 || a >= dim[0] || e >= dim[1] || f >= dim[2]) continue;
            const o = at(a, e, f);
            if (!was[o]) continue;
            m++;
            for (let q = 0; q < 12; q++) sum[q] += total[(q / 4) | 0][o * 4 + (q % 4)];
          }
          if (!m) continue;
          open[c] = 1;
          for (let q = 0; q < 12; q++) total[(q / 4) | 0][c * 4 + (q % 4)] = sum[q] / m;
        }
  }
  return { lo, cell, dim, sh: total };
}
const NEXT = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** The light at a place on something facing n, as [r, g, b]: the same sum the graphics card does. */
export function lightAt(bake, p, n) {
  const { lo, cell, dim, sh } = bake;
  const f = [0, 1, 2].map((i) => clamp((p[i] + n[i] * 0.3 - lo[i]) / cell - 0.5, 0, dim[i] - 1.001));
  const b = f.map(Math.floor);
  const w = f.map((v, i) => v - b[i]);
  return [0, 1, 2].map((k) => {
    let v = 0;
    for (let q = 0; q < 8; q++) {
      const [x, y, z] = [q & 1, (q >> 1) & 1, (q >> 2) & 1];
      const m = (x ? w[0] : 1 - w[0]) * (y ? w[1] : 1 - w[1]) * (z ? w[2] : 1 - w[2]);
      if (!m) continue;
      const o =
        (Math.min(b[0] + x, dim[0] - 1) +
          dim[0] * (Math.min(b[1] + y, dim[1] - 1) + dim[1] * Math.min(b[2] + z, dim[2] - 1))) *
        4;
      v += m * (sh[k][o] + sh[k][o + 1] * n[0] + sh[k][o + 2] * n[1] + sh[k][o + 3] * n[2]);
    }
    return Math.max(0, v);
  });
}
