// The country a course runs through: hills, peaks, islands, canyons and what flows between them. The heights are worked
// out once around the course (never in its way), and lit once by the sun; the rest is in the shaders below.
import * as THREE from 'three';
import { also } from './bake.js';
import { SKYFN } from './sky.js';
import { rngFrom, clamp, lerp } from './course.js';
import { SEA } from './worlds.js';

const C = (h) => new THREE.Color(h);
export const ss = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- noise
const LAT = new Float32Array(65536);
{
  const r = rngFrom(77);
  for (let i = 0; i < 65536; i++) LAT[i] = r();
}
export function vn(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  let u = x - i,
    v = z - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = ((i & 255) << 8) | (j & 255),
    b = (((i + 1) & 255) << 8) | (j & 255),
    c = ((i & 255) << 8) | ((j + 1) & 255),
    d = (((i + 1) & 255) << 8) | ((j + 1) & 255);
  return (LAT[a] * (1 - u) + LAT[b] * u) * (1 - v) + (LAT[c] * (1 - u) + LAT[d] * u) * v;
}
export function fbm(x, z, n = 4) {
  let s = 0,
    a = 0.5,
    t = 0;
  for (let i = 0; i < n; i++) {
    s += a * vn(x, z);
    t += a;
    a *= 0.5;
    const q = x * 1.62 + z * 1.18 + 13.7;
    z = z * 1.62 - x * 1.18 + 5.3;
    x = q;
  }
  return s / t;
}
/** Sharp crests: mountains. */
function ridged(x, z, n = 5) {
  let s = 0,
    a = 0.5,
    t = 0,
    w = 1;
  for (let i = 0; i < n; i++) {
    let v = 1 - Math.abs(vn(x, z) * 2 - 1);
    v *= v * w;
    w = clamp(v * 1.9, 0, 1);
    s += a * v;
    t += a;
    a *= 0.5;
    const q = x * 1.62 + z * 1.18 + 7.1;
    z = z * 1.62 - x * 1.18 + 3.9;
    x = q;
  }
  return s / t;
}
const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
};

// ---------------------------------------------------------------- what each world is made of
const LANDS = {
  jungle: {
    liquid: {
      kind: 'water',
      y: -25.5,
      deep: C(0x1d4a3c),
      shal: C(0x5b8f6a),
      sand: C(0x7d7a50),
      wave: 0.5,
      flow: 1,
    },
    rock: [C(0x3a3a30), C(0x8c8a74)],
    top: [C(0x1c3a12), C(0x4f7a26)],
    low: C(0x5a4a30),
    steep: [0.3, 0.52],
    strata: 0.25,
    ripple: 0,
    moss: 0.75,
    shape(g) {
      const L = g.low,
        T = g.towers(g.hi ? 17 : 12, 34, 165, [8, 19], (r, d) => 8 + r() * 26 + d * 0.16);
      const R = g.river(16);
      return (x, z, d, py) => {
        const rise = ss(26, 170, d);
        let h = L - 23 + 7 * fbm(x * 0.021, z * 0.021) + rise * (6 + 62 * fbm(x * 0.0085 + 3, z * 0.0085, 4));
        h = Math.min(h, py - 15 + ss(22, 60, d) * 90);
        const rd = R(x, z) + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 7;
        h = lerp(L - 29, h, ss(5, 17, rd));
        return Math.max(h, T(x, z));
      };
    },
  },
  snow: {
    rock: [C(0x3b3f4a), C(0x8d8f98)],
    top: [C(0xc9d8ee), C(0xffffff)],
    low: C(0xb9c8de),
    steep: [0.4, 0.66],
    strata: 0.35,
    ripple: 0.35,
    moss: 0,
    shape(g) {
      const L = g.low;
      return (x, z, d, py) => {
        const n = fbm(x * 0.045, z * 0.045, 4);
        // the ridge the course follows, close below the decks
        const near =
          py -
          7.5 -
          Math.max(0, d - 4) * (0.55 + 0.55 * n) -
          (1 - ridged(x * 0.03, z * 0.03, 4)) * 9 * ss(2, 14, d);
        // and the big ones all round
        const far = L - 62 + ss(38, 150, d) * (60 + 175 * ridged(x * 0.0062 + 1.7, z * 0.0062 + 4.1, 6));
        return Math.max(near, far, L - 60);
      };
    },
  },
  sea: {
    liquid: {
      kind: 'water',
      y: SEA,
      deep: C(0x04466e),
      shal: C(0x1fb3b0),
      sand: C(0xe8d9a8),
      wave: 1,
      flow: 0,
    },
    rock: [C(0x4a4238), C(0xa79d86)],
    top: [C(0x4c6b22), C(0x86a03c)],
    low: C(0xe9d6a4),
    steep: [0.34, 0.6],
    strata: 0.3,
    ripple: 0.16,
    moss: 0.35,
    shape(g) {
      const L = g.low;
      const T = g.towers(g.hi ? 11 : 8, 40, 200, [7, 15], (r, d) => 5 + r() * 20 + d * 0.08, 5);
      const I = g.islands(g.hi ? 13 : 9, 36, 230);
      return (x, z, d) => {
        let h = L - 13 + 4 * fbm(x * 0.03, z * 0.03, 3);
        const n = (fbm(x * 0.035, z * 0.035, 3) - 0.5) * 0.8;
        let far = 0;
        for (const q of I) {
          const k = Math.hypot(x - q.x, z - q.z) / q.r + n;
          if (k < 1.7) {
            const up = 1 - ss(0, 0.82, k),
              skirt = 1 - ss(0.55, 1.7, k);
            far = Math.max(far, skirt * 10.6 + up * q.h * (0.7 + 0.6 * fbm(x * 0.06, z * 0.06, 3)));
          }
        }
        h = Math.max(h, L - 13 + far);
        h = lerp(L - 9, h, ss(9, 24, d));
        return Math.max(h, T(x, z));
      };
    },
  },
  desert: {
    rock: [C(0x7a2f17), C(0xd9824a)],
    top: [C(0xb8653a), C(0xe8a466)],
    low: C(0xd98f58),
    steep: [0.2, 0.42],
    strata: 1,
    ripple: 0.9,
    moss: 0,
    shape(g) {
      const L = g.low;
      return (x, z, d, py) => {
        const w = (fbm(x * 0.022, z * 0.022, 4) - 0.5) * 26;
        const floor = L - 19 + 5 * fbm(x * 0.018, z * 0.018, 3);
        const open = ss(0.36, 0.56, fbm(x * 0.0075 + 9, z * 0.0075, 2)); // side valleys to look out through
        const wall = ss(27, 37, d + w) * open;
        const wall2 = ss(62, 74, d + w * 1.6) * open;
        const top = (py - L) * 0.8 + 6 + 26 * fbm(x * 0.009, z * 0.009 + 5, 2);
        let h = floor + wall * (19 + top * 0.55) + wall2 * (14 + top * 0.5);
        // layers: hard ones stand out as ledges, soft ones wear back
        const s = 5.4,
          k = h / s,
          f = k - Math.floor(k);
        const step = (Math.floor(k) + ss(0.5, 0.92, f)) * s;
        h = lerp(h, step, ss(0.02, 0.2, wall) * 0.85);
        return h;
      };
    },
  },
  lava: {
    liquid: { kind: 'lava', y: -17, wave: 1, flow: 1 },
    rock: [C(0x120e0e), C(0x55484a)],
    top: [C(0x1c1716), C(0x4a3f3d)],
    low: C(0x140f0e),
    steep: [0.2, 0.5],
    strata: 0.4,
    ripple: 0.15,
    moss: 0,
    shape(g) {
      const L = g.low;
      const T = g.towers(g.hi ? 15 : 10, 26, 130, [3.5, 9], (r) => 2 + r() * 22, 4);
      const e = g.ahead(235);
      g.cone = { x: e.x, z: e.z, r: 215, h: 150 };
      const c = g.cone;
      return (x, z, d) => {
        const n = fbm(x * 0.03, z * 0.03, 4);
        let h =
          L - 21.5 + ss(0.46, 0.75, n) * 9 + ss(40, 170, d) * (4 + 74 * ridged(x * 0.009, z * 0.009, 5));
        h = lerp(L - 22, h, ss(6, 20, d));
        const q = Math.hypot(x - c.x, z - c.z) / c.r;
        if (q < 1) {
          // the fire mountain, with a bitten-off top
          const up = Math.pow(1 - q, 1.7);
          const a = Math.atan2(x - c.x, z - c.z);
          h = Math.max(
            h,
            L -
              26 +
              Math.min(up, 0.79 + 0.03 * Math.sin(a * 5)) * c.h * (0.94 + 0.12 * fbm(a * 3 + 9, q * 5, 3)),
          );
        }
        return Math.max(h, T(x, z));
      };
    },
  },
};

export class Land {
  constructor(root, course, world, sky, tex, renderer, hi) {
    this.hi = hi;
    this.low = course.low;
    this.def = LANDS[world];
    this.world = world;
    this.course = course;
    this.own = [];
    this.root = new THREE.Group();
    root.add(this.root);
    this.rnd = rngFrom(Math.floor(course.len * 7) + 3 + (course.seed || 0));
    also(tex, renderer, hi, 'ground', 'ripple');
    this.tex = tex;
    this.sky = sky;
    // the course line every few metres: what the country has to keep away from
    const Q = (this.Q = []);
    if (course.mode === 'drop') {
      this.pad = 21;
      Q.push({ x: 0, y: -10, z: 0, dx: 0, dz: 1 });
    } else {
      this.pad = 0;
      const n = Math.max(2, Math.ceil(course.len / 3.4));
      for (let i = 0; i <= n; i++) {
        const p = course.point((course.len * i) / n, {});
        Q.push({ x: p.x, y: p.y, z: p.z, dx: p.dx, dz: p.dz });
      }
    }
    this.box = Q.reduce(
      (b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.z), Math.max(b[2], p.x), Math.max(b[3], p.z)],
      [1e9, 1e9, -1e9, -1e9],
    );
    if (this.pad) this.box = [-21, -21, 21, 21];
    this.liquid = this.def.liquid ? this.low + this.def.liquid.y : -1e9;
    this.shapeAt = this.def.shape(this);
    this.build();
    if (this.def.liquid) this.pour();
  }

  // ---- helpers for the shapes
  /** How far (x, z) is from the course, and about how high the course is there. */
  from(x, z, o) {
    let best = Infinity,
      w = 0,
      y = 0;
    for (const p of this.Q) {
      const a = x - p.x,
        b = z - p.z,
        d = a * a + b * b;
      if (d < best) best = d;
      const k = 1 / ((d + 30) * (d + 30));
      w += k;
      y += k * p.y;
    }
    o.d = Math.max(0, Math.sqrt(best) - this.pad);
    o.y = y / w;
    return o;
  }
  dist(x, z) {
    let best = Infinity;
    for (const p of this.Q) best = Math.min(best, (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z));
    return Math.max(0, Math.sqrt(best) - this.pad);
  }
  /** A spot beside the course, near..far metres away from it. */
  spot(near, far, o = {}) {
    for (let k = 0; k < 30; k++) {
      const p = this.Q[Math.floor(this.rnd() * this.Q.length)];
      const a = this.rnd() * Math.PI * 2,
        r = lerp(near, far, Math.pow(this.rnd(), 1.4)) + this.pad;
      o.x = p.x + Math.sin(a) * r;
      o.z = p.z + Math.cos(a) * r;
      o.d = this.dist(o.x, o.z);
      if (o.d >= near) return o;
    }
    return null;
  }
  ahead(m) {
    const p = this.Q[this.Q.length - 1];
    // out over the end of the course, but clear of all of it
    const a = this.Q[0];
    let dx = p.x - a.x,
      dz = p.z - a.z;
    const l = Math.hypot(dx, dz);
    if (l < 20) ((dx = 0.5), (dz = 0.86));
    else ((dx /= l), (dz /= l));
    let k = 0;
    while (k < 60 && this.dist(p.x + dx * k * 10, p.z + dz * k * 10) < m) k++;
    return { x: p.x + dx * k * 10, z: p.z + dz * k * 10 };
  }
  /** Rock towers with sheer sides. */
  towers(n, near, far, [r0, r1], high, k = 4) {
    const L = (this.stacks = []);
    for (let i = 0; i < n * 3 && L.length < n; i++) {
      const r = lerp(r0, r1, this.rnd());
      const s = this.spot(near + r - 12, far);
      if (!s || L.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < (q.r + r) * 0.9)) continue;
      const near0 = this.from(s.x, s.z, {});
      L.push({ x: s.x, z: s.z, r, h: near0.y - 6 + high(this.rnd, s.d), d: s.d, a: this.rnd() * 9 });
    }
    const low = this.low;
    return (x, z) => {
      let h = -1e9;
      for (const q of L) {
        const dx = x - q.x,
          dz = z - q.z,
          d2 = dx * dx + dz * dz;
        if (d2 > q.r * q.r * 6) continue;
        const a = Math.atan2(dx, dz);
        const rr =
          q.r *
          (0.78 + 0.5 * vn(Math.sin(a) * 1.6 + q.a * 7, Math.cos(a) * 1.6 + q.a)) *
          (0.94 + 0.12 * vn(x * 0.35, z * 0.35));
        const e = Math.sqrt(d2) / rr;
        const body = 1 / (1 + Math.pow(e, k * 2.4));
        const cap = 1 - 0.18 * e * e;
        h = Math.max(
          h,
          low - 40 + (q.h - low + 40) * body * cap + 2.6 * (fbm(x * 0.12, z * 0.12, 3) - 0.5) * body,
        );
      }
      return h;
    };
  }
  islands(n, near, far) {
    const L = (this.isles = []);
    for (let i = 0; i < n * 3 && L.length < n; i++) {
      const s = this.spot(near, far);
      if (!s) continue;
      const r = Math.min(52, (s.d - 20) * (0.55 + this.rnd() * 0.35));
      if (r < 9 || L.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < (q.r + r) * 0.75)) continue;
      L.push({ x: s.x, z: s.z, r, h: 3 + r * (0.12 + this.rnd() * 0.3), d: s.d });
    }
    return L;
  }
  /** A river along the course, winding wide metres to either side. */
  river(wide) {
    const P = [],
      Q = this.Q;
    const at = (p, i) => {
      const o = Math.sin(i * 0.21 + 1) * wide;
      return { x: p.x - p.dz * o, z: p.z + p.dx * o };
    };
    const a = Q[0],
      b = Q[Q.length - 1];
    for (let i = 60; i > 0; i--)
      P.push(at({ x: a.x - a.dx * i * 7, z: a.z - a.dz * i * 7, dx: a.dx, dz: a.dz }, -i));
    Q.forEach((p, i) => P.push(at(p, i)));
    for (let i = 1; i < 60; i++)
      P.push(at({ x: b.x + b.dx * i * 7, z: b.z + b.dz * i * 7, dx: b.dx, dz: b.dz }, Q.length + i));
    this.stream = P;
    return (x, z) => {
      let m = 1e9;
      for (const p of P) m = Math.min(m, (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z));
      return Math.sqrt(m);
    };
  }

  // ---- the ground
  axis(a, b, s, margin) {
    const out = [];
    for (let x = a; x <= b + s * 0.5; x += s) out.push(x);
    this.fine = this.fine || [];
    let lo = a,
      hi = out[out.length - 1],
      k = s;
    const L = [],
      R = [];
    while (hi - b < margin) {
      k *= this.hi ? 1.09 : 1.14;
      lo -= k;
      hi += k;
      L.push(lo);
      R.push(hi);
    }
    return Float64Array.from([...L.reverse(), ...out, ...R]);
  }
  build() {
    const { hi, box } = this;
    const wide = Math.max(box[2] - box[0], box[3] - box[1]) + 110;
    const s = hi ? Math.max(1.9, wide / 170) : Math.max(3, wide / 88);
    const X = (this.X = this.axis(box[0] - 55, box[2] + 55, s, 520)),
      Z = (this.Z = this.axis(box[1] - 55, box[3] + 55, s, 520));
    const nx = X.length,
      nz = Z.length,
      n = nx * nz;
    const H = (this.H = new Float32Array(n)),
      D = (this.D = new Float32Array(n));
    // the distance to the course changes slowly: every other point is enough
    const o = {};
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const q = i * nz + j;
        this.from(X[i], Z[j], o);
        D[q] = o.d;
        H[q] = this.shapeAt(X[i], Z[j], o.d, o.y);
      }
    const pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      lit = new Float32Array(n * 2);
    const sun = this.sky.dir;
    const steps = hi ? 15 : 9;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const q = i * nz + j,
          i0 = Math.max(0, i - 1),
          i1 = Math.min(nx - 1, i + 1),
          j0 = Math.max(0, j - 1),
          j1 = Math.min(nz - 1, j + 1);
        const a = -(H[i1 * nz + j] - H[i0 * nz + j]) / (X[i1] - X[i0]),
          b = -(H[i * nz + j1] - H[i * nz + j0]) / (Z[j1] - Z[j0]);
        const l = 1 / Math.sqrt(a * a + b * b + 1);
        pos[q * 3] = X[i];
        pos[q * 3 + 1] = H[q];
        pos[q * 3 + 2] = Z[j];
        nor[q * 3] = a * l;
        nor[q * 3 + 1] = l;
        nor[q * 3 + 2] = b * l;
        // is there a hill between here and the sun?
        let dark = 0;
        if (D[q] < 330)
          for (let k = 1, t = 3; k <= steps; k++, t *= 1.36) {
            const over = this.height(X[i] + sun.x * t, Z[j] + sun.z * t) - (H[q] + 0.4 + sun.y * t);
            if (over > 0) dark = Math.max(dark, clamp((over / t) * 9, 0, 1));
          }
        lit[q * 2] = 1 - dark;
        // hollows get less light from the sky
        const w = hi ? 4 : 2;
        const e =
          (H[Math.max(0, i - w) * nz + j] +
            H[Math.min(nx - 1, i + w) * nz + j] +
            H[i * nz + Math.max(0, j - w)] +
            H[i * nz + Math.min(nz - 1, j + w)]) /
            4 -
          H[q];
        lit[q * 2 + 1] = clamp(1 - e * 0.075, 0.38, 1.08);
      }
    this.lit = lit;
    const A = {
      position: new THREE.BufferAttribute(pos, 3),
      normal: new THREE.BufferAttribute(nor, 3),
      aL: new THREE.BufferAttribute(lit, 2),
    };
    this.A = A;
    this.mat = this.ground();
    // in tiles, so what is behind you isn't drawn
    const T = hi ? 6 : 4;
    this.tiles = [];
    for (let a = 0; a < T; a++)
      for (let b = 0; b < T; b++) {
        const i0 = Math.floor(((nx - 1) * a) / T),
          i1 = Math.floor(((nx - 1) * (a + 1)) / T),
          j0 = Math.floor(((nz - 1) * b) / T),
          j1 = Math.floor(((nz - 1) * (b + 1)) / T);
        const ix = [];
        let top = -1e9,
          bot = 1e9;
        const wet = this.liquid - 1.2;
        for (let i = i0; i < i1; i++)
          for (let j = j0; j < j1; j++) {
            const q = i * nz + j;
            const h = [H[q], H[q + 1], H[q + nz], H[q + nz + 1]];
            if (Math.max(...h) < wet) continue; // under water: never seen
            top = Math.max(top, ...h);
            bot = Math.min(bot, ...h);
            // split each square along its flatter diagonal
            if (Math.abs(h[0] - h[3]) < Math.abs(h[1] - h[2]))
              ix.push(q, q + 1, q + nz + 1, q, q + nz + 1, q + nz);
            else ix.push(q, q + 1, q + nz, q + 1, q + nz + 1, q + nz);
          }
        if (!ix.length) continue;
        const g = new THREE.BufferGeometry();
        for (const k in A) g.setAttribute(k, A[k]);
        g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(ix) : Uint16Array.from(ix), 1));
        const c = new THREE.Vector3((X[i0] + X[i1]) / 2, (top + bot) / 2, (Z[j0] + Z[j1]) / 2);
        g.boundingSphere = new THREE.Sphere(
          c,
          Math.hypot((X[i1] - X[i0]) / 2, (top - bot) / 2, (Z[j1] - Z[j0]) / 2),
        );
        const m = new THREE.Mesh(g, this.mat);
        m.receiveShadow = true;
        m.renderOrder = 1; // after the decks, which hide a good part of it
        m.matrixAutoUpdate = false;
        this.root.add(m);
        this.tiles.push(m);
        this.own.push(g);
      }
  }
  cellAt(A, v) {
    let a = 0,
      b = A.length - 1;
    if (v <= A[0]) return 0;
    if (v >= A[b]) return b - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (A[m] <= v) a = m;
      else b = m;
    }
    return a;
  }
  height(x, z) {
    const { X, Z, H } = this,
      i = this.cellAt(X, x),
      j = this.cellAt(Z, z),
      nz = Z.length;
    const u = clamp((x - X[i]) / (X[i + 1] - X[i]), 0, 1),
      v = clamp((z - Z[j]) / (Z[j + 1] - Z[j]), 0, 1),
      q = i * nz + j;
    return (H[q] * (1 - u) + H[q + nz] * u) * (1 - v) + (H[q + 1] * (1 - u) + H[q + nz + 1] * u) * v;
  }
  /** Up here: how much sun, and how steep (0 flat .. 1 sheer). */
  feel(x, z, o) {
    const i = this.cellAt(this.X, x),
      j = this.cellAt(this.Z, z),
      q = i * this.Z.length + j;
    o.sun = this.lit[q * 2];
    o.steep = 1 - this.A.normal.array[q * 3 + 1];
    o.h = this.height(x, z);
    return o;
  }
  /** Darkens the ground under something that stands on it. */
  shade(x, z, k) {
    const i = this.cellAt(this.X, x),
      j = this.cellAt(this.Z, z),
      nz = this.Z.length;
    for (const q of [i * nz + j, i * nz + j + 1, (i + 1) * nz + j, (i + 1) * nz + j + 1]) {
      this.lit[q * 2] *= k;
      this.lit[q * 2 + 1] *= 0.5 + k * 0.5;
    }
  }

  ground() {
    const d = this.def,
      liq = d.liquid;
    const u = (this.u = {
      uG: { value: this.tex.ground },
      uRockA: { value: d.rock[0] },
      uRockB: { value: d.rock[1] },
      uTopA: { value: d.top[0] },
      uTopB: { value: d.top[1] },
      uLowC: { value: d.low },
      uSteep: { value: new THREE.Vector2(...d.steep) },
      uKind: {
        value: new THREE.Vector4(d.strata, d.ripple, d.moss, liq ? (liq.kind === 'lava' ? 2 : 1) : 0),
      },
      uLiq: { value: this.liquid },
      uT: this.sky.u.uT,
      uCone: {
        value: this.cone
          ? new THREE.Vector4(this.cone.x, this.cone.z, this.cone.r, this.low - 26 + this.cone.h * 0.79)
          : new THREE.Vector4(0, 0, 0, 0),
      },
    });
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec2 aL; varying vec2 vL; varying vec3 vP, vWn;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aL; vP = position; vWn = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vL; varying vec3 vP, vWn;
uniform sampler2D uG; uniform vec3 uRockA, uRockB, uTopA, uTopB, uLowC; uniform vec2 uSteep; uniform vec4 uKind, uCone; uniform float uLiq, uT;
vec3 gN, gGlow;
vec3 bump(vec3 p, vec3 n, float h, float k) {
  vec3 a = dFdx(p), b = dFdy(p);
  float hx = dFdx(h) * k, hy = dFdy(h) * k;
  vec3 r1 = cross(b, n), r2 = cross(n, a);
  float det = dot(a, r1);
  return normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2));
}`,
        )
        .replace(
          '#include <map_fragment>',
          `{
  vec3 n = normalize(vWn);
  float dist = length(vP - cameraPosition);
  float wx = smoothstep(0.35, 0.65, abs(n.x) / (abs(n.x) + abs(n.z) + 1e-3));
  vec4 big = texture2D(uG, vP.xz * 0.0085);
  // sheer sides are looked up from the side, everything else from above
  vec2 sx = vP.zy, sz = vP.xy;
  float r1 = mix(texture2D(uG, sz * 0.052).r, texture2D(uG, sx * 0.052).r, wx);
  float r2 = mix(texture2D(uG, sz * 0.0137 + 0.3).r, texture2D(uG, sx * 0.0137 + 0.3).r, wx);
  float rock = r1 * 0.55 + r2 * 0.6;
  vec4 t1 = texture2D(uG, vP.xz * 0.093);
  vec4 t2 = texture2D(uG, vP.zx * 0.021 + 0.17);
  float turf = mix(t1.g * 0.6 + t2.g * 0.5, t1.b * 0.6 + t2.b * 0.35 + 0.1, uKind.y);
  float steep = smoothstep(uSteep.x, uSteep.y, 1.0 - n.y + (big.a - 0.5) * 0.26 + (r1 - 0.45) * 0.3);
  vec3 rc = mix(uRockA, uRockB, clamp(rock * 1.25 - 0.08, 0.0, 1.0));
  // layers in the rock
  float band = texture2D(uG, vec2(0.37, vP.y * 0.021 + (big.a - 0.5) * 0.05)).a * 0.6 + texture2D(uG, vec2(0.71, vP.y * 0.083)).a * 0.4;
  rc = mix(rc, rc * mix(vec3(0.62, 0.5, 0.47), vec3(1.42, 1.3, 1.16), smoothstep(0.32, 0.68, band)), uKind.x);
  // green creeping over ledges
  rc = mix(rc, uTopA * (0.7 + 0.8 * t1.g), uKind.z * smoothstep(0.42, 0.75, big.a * 0.5 + (1.0 - r1) * 0.35 + n.y * 0.55));
  vec3 tc = mix(uTopA, uTopB, clamp(turf * 0.95 + (big.a - 0.5) * 0.7, 0.0, 1.0));
  if (uKind.w > 0.5) {
    float wet = smoothstep(3.4, 0.4, vP.y - uLiq + (t2.a - 0.5) * 2.0);
    tc = mix(tc, uLowC * (0.82 + 0.3 * t1.b), wet);
    float edge = smoothstep(0.75, 0.1, vP.y - uLiq);
    tc *= 1.0 - 0.38 * edge;
    rc *= 1.0 - 0.45 * edge;
  }
  diffuseColor.rgb = mix(tc, rc, steep);
  float fade = 1.0 / (1.0 + dist * 0.012);
#ifdef FINE
  // real slopes from neighbouring points: the cheap way below shows its pixels up close
  const float E = 0.06;
  float ty = uKind.y;
#define TOPH(o) (mix(texture2D(uG, (vP.xz + o) * 0.093).g * 0.6, texture2D(uG, (vP.xz + o) * 0.093).b * 0.6, ty))
#define SZH(o) texture2D(uG, (sz + o) * 0.052).r
#define SXH(o) texture2D(uG, (sx + o) * 0.052).r
  float h0 = mix(t1.g * 0.6, t1.b * 0.6, ty);
  vec3 dt = vec3(TOPH(vec2(E, 0.0)) - h0, 0.0, TOPH(vec2(0.0, E)) - h0) * 0.34;
  float a0 = SZH(vec2(0.0)), b0 = SXH(vec2(0.0));
  vec3 dr = mix(vec3(SZH(vec2(E, 0.0)) - a0, SZH(vec2(0.0, E)) - a0, 0.0), vec3(0.0, SXH(vec2(0.0, E)) - b0, SXH(vec2(E, 0.0)) - b0), wx) * 0.95;
  gN = normalize(n - mix(dt, dr, steep) / E * fade);
#else
  gN = bump(vP, n, mix(turf * 0.34, rock * 1.5, steep), fade);
#endif
  gGlow = vec3(0.0);
  if (uKind.w > 1.5) {
    // the fire lights the rock from below, and runs down the mountain in streams
    gGlow = vec3(1.0, 0.2, 0.03) * exp(-max(0.0, vP.y - uLiq) * 0.17) * (0.55 - 0.45 * n.y) * (0.5 + r1) * 1.1;
    vec2 q = vP.xz - uCone.xy;
    float cr = length(q) / uCone.z;
    if (cr < 1.0) {
      float a = atan(q.x, q.y);
      // a few thin streams that wander and split on their way down
      float w1 = (texture2D(uG, vec2(cr * 1.1, a * 0.21)).a - 0.5) * 0.55 + (t2.a - 0.5) * 0.08;
      float run = 0.0;
      for (int i = 0; i < 6; i++) {
        float f = float(i);
        float at = -2.9 + f * 1.05 + sin(f * 12.9) * 0.35;
        float off = abs(a + w1 * (0.6 + cr) - at + sin(cr * 9.0 + f * 2.0) * 0.045);
        float len = 0.5 + 0.42 * fract(sin(f * 7.7) * 43.7);
        run = max(run, smoothstep(0.052, 0.018, off * (0.45 + cr)) * smoothstep(len, len - 0.16, cr));
      }
      rc *= 1.0;
      float hot = texture2D(uG, vec2(a * 3.0, cr * 5.0 - uT * 0.012)).r;
      gGlow += run * mix(vec3(1.4, 0.16, 0.01), vec3(4.2, 1.5, 0.2), smoothstep(0.35, 0.7, hot)) + vec3(2.6, 0.7, 0.1) * smoothstep(0.17, 0.1, cr);
    }
  }
}`,
        )
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
reflectedLight.directDiffuse *= vL.x;
reflectedLight.indirectDiffuse *= vL.y * 1.75;
totalEmissiveRadiance += gGlow;`,
        );
    };
    if (this.hi) m.defines = { FINE: 1 };
    m.customProgramCacheKey = () => 'land';
    return this.sky.hazy(m);
  }

  // ---- water and lava
  pour() {
    const L = this.def.liquid,
      { box } = this;
    // how deep it is where, for colour and foam
    const N = this.hi ? 384 : 256,
      pad = 170;
    const x0 = box[0] - pad,
      z0 = box[1] - pad,
      wx = box[2] - box[0] + pad * 2,
      wz = box[3] - box[1] + pad * 2;
    const dat = new Uint8Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const d = this.liquid - this.height(x0 + ((i + 0.5) / N) * wx, z0 + ((j + 0.5) / N) * wz);
        dat[j * N + i] = clamp(Math.sqrt(Math.max(0, d) / 12) * 255, 0, 255);
      }
    const t = new THREE.DataTexture(dat, N, N, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.own.push(t);
    const S = this.sky.u;
    const u = {
      uRip: { value: this.tex.ripple },
      uG: { value: this.tex.ground },
      uDep: { value: t },
      uBox: { value: new THREE.Vector4(x0, z0, wx, wz) },
      uDeepC: { value: L.deep || C(0) },
      uShal: { value: L.shal || C(0) },
      uSand: { value: L.sand || C(0) },
      uWave: { value: new THREE.Vector2(L.wave, L.flow) },
      uT: S.uT,
      uTop: S.uTop,
      uMid: S.uMid,
      uLow: S.uLow,
      uSun: S.uSun,
      uDir: S.uDir,
    };
    const m = new THREE.MeshLambertMaterial();
    const lava = L.kind === 'lava';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.0)).xyz;',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vP; uniform sampler2D uRip, uDep, uG; uniform vec4 uBox; uniform vec3 uDeepC, uShal, uSand; uniform vec2 uWave; uniform float uT;
${SKYFN}
vec3 wN; float wFoam;`,
        )
        .replace(
          '#include <map_fragment>',
          lava
            ? `{
  vec2 p = vP.xz, f = uT * vec2(0.006, 0.011);
  vec2 q = (p - uBox.xy) / uBox.zw;
  float dep = q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? texture2D(uDep, q).r : 1.0;
  // plates of crust drifting on the melt, glowing where they part
  vec2 w = (texture2D(uG, p * 0.011 - f * 0.5).rg - 0.5) * 0.22;
  float a = texture2D(uRip, p * 0.021 + w + f).b, b = texture2D(uRip, p * 0.058 - w * 1.6 + f * 1.7).b;
  float big = texture2D(uG, p * 0.0045 + f * 0.25).a;
  float crust = smoothstep(0.2, 0.62, a * 0.75 + b * 0.35 - big * 0.2 + 0.05);
  float heat = 1.0 - crust;
  heat = max(heat * heat * 1.15, smoothstep(0.2, 0.0, dep) * 0.8);
  float beat = 0.86 + 0.14 * sin(uT * 0.9 + big * 14.0);
  diffuseColor.rgb = vec3(0.028, 0.02, 0.018) * (0.5 + b);
  totalEmissiveRadiance += (mix(vec3(0.5, 0.028, 0.0), vec3(2.6, 0.5, 0.03), smoothstep(0.08, 0.5, heat)) + vec3(2.6, 1.7, 0.5) * smoothstep(0.55, 1.0, heat)) * smoothstep(0.02, 0.2, heat) * beat;
  wN = vec3(0.0, 1.0, 0.0);
}`
            : `{
  vec2 p = vP.xz;
  float dist = length(vP - cameraPosition);
  vec2 dr = uT * mix(vec2(0.012, 0.02), vec2(0.01, 0.055), uWave.y);
  vec4 a = texture2D(uRip, p * 0.105 + dr), b = texture2D(uRip, p.yx * 0.185 - dr.yx * 1.4), c = texture2D(uRip, p * 0.0215 + dr * 0.35);
  vec2 g = ((a.rg - 0.5) * 0.5 + (b.rg - 0.5) * 0.36) / (1.0 + dist * 0.012) + (c.rg - 0.5) * 0.42;
  wN = normalize(vec3(-g.x * uWave.x, 1.0, -g.y * uWave.x));
  vec2 q = (p - uBox.xy) / uBox.zw;
  float dep = 12.0;
  if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { dep = texture2D(uDep, q + g * 0.0016).r; dep = dep * dep * 12.0; }
  float swell = sin(uT * 0.8 + p.x * 0.13 + p.y * 0.09 + c.b * 5.0) * 0.5 + 0.5;
  vec3 body = mix(uShal, uDeepC, 1.0 - exp(-dep * 0.34));
  float net = pow(1.0 - abs(a.b - b.b) * 1.6, 9.0);
  body = mix(uSand * (0.72 + 0.6 * net), body, 1.0 - exp(-dep * 0.85));
  body *= 0.86 + 0.32 * (a.b * 0.5 + c.b * 0.6);
  // foam runs up the shore and back, and flecks the crests
  float line = dep - swell * 0.55 - (a.b - 0.4) * 0.6;
  wFoam = smoothstep(0.42, 0.05, line) * 0.9 + smoothstep(1.5, 0.3, dep - swell * 0.5) * smoothstep(0.42, 0.9, a.a + b.a * 0.5);
  wFoam += smoothstep(0.62, 0.95, c.b + a.b * 0.25) * a.a * 0.5 * uWave.x * (1.0 - uWave.y) + smoothstep(0.55, 0.9, b.a * a.a * 1.5) * uWave.y * 0.4;
  wFoam = clamp(wFoam, 0.0, 1.0);
  diffuseColor.rgb = mix(body, vec3(0.93), wFoam);
}`,
        )
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);')
        .replace(
          '#include <envmap_fragment>',
          lava
            ? ''
            : `{
  vec3 V = normalize(cameraPosition - vP);
  vec3 R = reflect(-V, wN);
  R.y = abs(R.y);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(wN, V), 0.0), 5.0);
  outgoingLight = mix(outgoingLight * 1.25, skyColor(R), F * (1.0 - wFoam) * 0.9);
  float s = max(dot(R, uDir), 0.0);
  outgoingLight += directLight.color * (pow(s, 900.0) * 9.0 + pow(s, 90.0) * 0.16) * (1.0 - wFoam);
}`,
        );
    };
    m.customProgramCacheKey = () => (lava ? 'lava' : 'water');
    this.sky.hazy(m);
    const g = new THREE.RingGeometry(0.01, 2600, 40, 10).rotateX(-Math.PI / 2);
    this.own.push(g);
    this.pool = new THREE.Mesh(g, m);
    this.pool.receiveShadow = true;
    this.pool.renderOrder = 2;
    this.pool.frustumCulled = false;
    this.root.add(this.pool);
  }

  update(t, cam) {
    if (this.pool) this.pool.position.set(cam.position.x, this.liquid, cam.position.z);
  }
  dispose() {
    this.root.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
