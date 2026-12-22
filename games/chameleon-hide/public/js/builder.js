// Collects a map piece by piece: drawn geometry (one bundle per material and area), solids, lamps and hiding spots.
// Pure (no DOM, no three.js). Sizes are metres; x, y, z of a piece are the middle of its underside.
import { mulberry, hexToRgb, clamp } from './logic.js';
import { SURFACES, surfaceAverage, toLinear } from './surfaces.js';
import { netMesh } from './shape.js';

const CHUNK = 8;
const tints = new Map();
/** '#rrggbb' to linear light. */
export const tint = (hex) => {
  if (Array.isArray(hex)) return hex;
  if (!tints.has(hex)) tints.set(hex, (hexToRgb(hex) || [1, 1, 1]).map(toLinear));
  return tints.get(hex);
};
export const WHITE = '#ffffff';

/** A place in a grid of n × n pictures of the art sheet: { u, v, w, h }. */
export const ART_GRID = 8;

export class Builder {
  constructor(seed = 1) {
    this.rnd = mulberry(seed);
    this.parts = new Map();
    this.solids = [];
    this.lights = [];
    this.spots = [];
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // rotation by rows
    this.o = [0, 0, 0];
    this.yaw = 0;
    this.cast = true;
  }

  pick(list) {
    return list[Math.floor(this.rnd() * list.length)];
  }
  range(a, b) {
    return a + (b - a) * this.rnd();
  }
  chance(p) {
    return this.rnd() < p;
  }

  /** Builds something somewhere else: everything in fn is placed from (x, y, z), turned by yaw (then tilted). */
  at(x, y, z, yaw, fn, tilt = null) {
    const keep = [this.m, this.o, this.yaw];
    this.o = this.world(x, y, z);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    let r = [c, 0, s, 0, 1, 0, -s, 0, c];
    if (tilt) {
      const [cx, sx, cz, sz] = [Math.cos(tilt[0]), Math.sin(tilt[0]), Math.cos(tilt[1]), Math.sin(tilt[1])];
      r = mul(r, mul([1, 0, 0, 0, cx, -sx, 0, sx, cx], [cz, -sz, 0, sz, cz, 0, 0, 0, 1]));
    }
    this.m = mul(this.m, r);
    this.yaw += yaw;
    fn(this);
    [this.m, this.o, this.yaw] = keep;
    return this;
  }
  world(x, y, z) {
    const { m, o } = this;
    return [
      o[0] + m[0] * x + m[1] * y + m[2] * z,
      o[1] + m[3] * x + m[4] * y + m[5] * z,
      o[2] + m[6] * x + m[7] * y + m[8] * z,
    ];
  }
  dir(x, y, z) {
    const m = this.m;
    return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  }

  part(mat, p) {
    const k = `${mat}|${Math.floor(p[0] / CHUNK)}|${Math.floor(p[2] / CHUNK)}|${this.cast ? 1 : 0}`;
    let q = this.parts.get(k);
    if (!q) {
      q = { mat, cast: this.cast, pos: [], nor: [], uv: [], col: [], index: [] };
      this.parts.set(k, q);
    }
    return q;
  }

  /** Raw geometry in local coordinates: v = [[x,y,z, nx,ny,nz, u,w], ...], f = [[a,b,c], ...]. */
  mesh(mat, v, f, color = WHITE) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const q of v) {
      cx += q[0];
      cy += q[1];
      cz += q[2];
    }
    const part = this.part(mat, this.world(cx / v.length, cy / v.length, cz / v.length));
    const base = part.pos.length / 3;
    const c = typeof color === 'function' ? null : tint(color);
    for (const q of v) {
      part.pos.push(...this.world(q[0], q[1], q[2]));
      part.nor.push(...this.dir(q[3], q[4], q[5]));
      part.uv.push(q[6], q[7]);
      part.col.push(...(c || tint(color(q[0], q[1], q[2], q))));
    }
    for (const [a, b, d] of f) {
      const [p, q, r] = [v[a], v[b], v[d]];
      const nx = (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]);
      const ny = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
      const nz = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const same = nx * (p[3] + q[3] + r[3]) + ny * (p[4] + q[4] + r[4]) + nz * (p[5] + q[5] + r[5]);
      if (same >= 0) part.index.push(base + a, base + b, base + d);
      else part.index.push(base + a, base + d, base + b);
    }
    return this;
  }

  /**
   * A box standing on y. opt: tint, r (rounded edge), flush = 'world' keeps a pattern running on across pieces,
   * art = [col, row] of the art sheet on its front, skip = faces not drawn ('x+', 'y-'...).
   */
  box(mat, x, y, z, w, h, d, opt = {}) {
    const H = [w / 2, h / 2, d / 2];
    const c = [x, y + h / 2, z];
    const r = Math.min(opt.r ?? 0.012, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9);
    const s = SURFACES[mat];
    const [tw, th] = Array.isArray(s.tile) ? s.tile : [s.tile, s.tile];
    const ou = s.grain && !opt.world ? this.rnd() * 7 : 0;
    const ov = s.grain && !opt.world ? this.rnd() * 7 : 0;
    const wo = opt.world ? this.world(0, 0, 0) : [0, 0, 0];
    const v = [];
    const f = [];
    const idx = {};
    for (let a = 0; a < 3; a++)
      for (const sgn of [1, -1]) {
        const face = 'xyz'[a] + (sgn > 0 ? '+' : '-');
        const [p, q] = a === 1 ? [0, 2] : a === 0 ? [2, 1] : [0, 1];
        const turn = s.grain && H[p] > H[q]; // wood grain runs along the longer side
        const start = v.length;
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const pt = [0, 0, 0];
          pt[a] = sgn * H[a];
          pt[p] = i * (H[p] - r);
          pt[q] = j * (H[q] - r);
          const n = [0, 0, 0];
          n[a] = sgn;
          let u = pt[p] + c[p] + wo[p] + ou;
          let t = pt[q] + c[q] + wo[q] + ov;
          if (turn) [u, t] = [t, u];
          v.push([pt[0] + c[0], pt[1] + c[1], pt[2] + c[2], ...n, u / tw, t / th]);
          const key = [0, 0, 0];
          key[p] = i;
          key[q] = j;
          key[a] = sgn;
          idx[`${key}|${a}`] = v.length - 1;
        }
        if (!opt.skip?.includes(face)) f.push([start, start + 1, start + 2], [start, start + 2, start + 3]);
      }
    if (r > 0.001 && !opt.skip) {
      for (let a = 0; a < 3; a++) {
        const [p, q] = [(a + 1) % 3, (a + 2) % 3];
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            const g = (e, ax) => {
              const k = [0, 0, 0];
              k[a] = e;
              k[p] = i;
              k[q] = j;
              return idx[`${k}|${ax}`];
            };
            f.push([g(-1, p), g(1, p), g(1, q)], [g(-1, p), g(1, q), g(-1, q)]);
          }
      }
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          for (const k of [-1, 1]) f.push([0, 1, 2].map((ax) => idx[`${[i, j, k]}|${ax}`]));
    }
    return this.mesh(mat, v, f, opt.tint || WHITE);
  }

  /** The same box, and you cannot walk through it. */
  block(mat, x, y, z, w, h, d, opt = {}) {
    this.solid(x, y, z, w, h, d, { mat, tint: opt.tint });
    return this.box(mat, x, y, z, w, h, d, opt);
  }

  solid(x, y, z, w, h, d, { mat = 'paint', tint: t = '#9a9a9a', cyl = false, clear = false } = {}) {
    const avg = surfaceAverage(mat);
    const c = typeof t === 'function' ? [0.5, 0.5, 0.5] : tint(t);
    this.solids.push({
      c: this.world(x, y + h / 2, z),
      h: [w / 2, h / 2, d / 2],
      yaw: cyl ? 0 : this.yaw,
      cyl,
      clear,
      alb: [0, 1, 2].map((i) => clamp(avg[i] * c[i], 0, 0.9)),
    });
    return this;
  }

  /** A shape turned on a lathe: profile = [[radius, height], ...] from bottom to top. */
  lathe(mat, x, y, z, profile, { seg = 20, tint: t = WHITE, sharp = 0.75, arc = Math.PI * 2 } = {}) {
    const s = SURFACES[mat];
    const [tw, th] = Array.isArray(s.tile) ? s.tile : [s.tile, s.tile];
    const v = [];
    const f = [];
    let along = 0;
    const big = Math.max(...profile.map((p) => p[0]));
    const round = Math.max(1, Math.round((big * Math.PI * 2) / tw)); // a whole number of tiles, so no seam
    const slope = profile.slice(1).map((p, i) => {
      const [dr, dh] = [p[0] - profile[i][0], p[1] - profile[i][1]];
      const l = Math.hypot(dr, dh) || 1;
      return [dh / l, -dr / l, l];
    });
    slope.forEach((sl, i) => {
      const ends = [i, i + 1].map((k) => {
        const other = slope[k === i ? i - 1 : i + 1];
        if (!other || sl[0] * other[0] + sl[1] * other[1] < sharp) return sl;
        const n = [sl[0] + other[0], sl[1] + other[1]];
        const l = Math.hypot(...n) || 1;
        return [n[0] / l, n[1] / l];
      });
      const start = v.length;
      const flat = Math.abs(sl[1]) > 0.98;
      for (const k of [0, 1])
        for (let a = 0; a <= seg; a++) {
          const g = (a / seg) * arc;
          const [ca, sa] = [Math.cos(g), Math.sin(g)];
          const [pr, ph] = profile[i + k];
          const n = ends[k];
          v.push([
            x + ca * pr,
            y + ph,
            z + sa * pr,
            ca * n[0],
            n[1],
            sa * n[0],
            flat ? (ca * pr) / tw : (a / seg) * round,
            flat ? (sa * pr) / th : (along + k * sl[2]) / th,
          ]);
        }
      along += sl[2];
      for (let a = 0; a < seg; a++) {
        const [p, q, r, u] = [start + a, start + a + 1, start + seg + 1 + a, start + seg + 2 + a];
        if (profile[i][0] > 1e-5) f.push([p, q, u]);
        if (profile[i + 1][0] > 1e-5) f.push([p, u, r]);
      }
    });
    return this.mesh(mat, v, f, t);
  }

  cyl(mat, x, y, z, r, h, opt = {}) {
    const top = opt.top ?? r;
    const e = Math.min(opt.r ?? 0.01, r * 0.4, h * 0.3);
    if (opt.solid) this.solid(x, y, z, Math.max(r, top) * 2, h, 0, { cyl: true, mat, tint: opt.tint });
    return this.lathe(
      mat,
      x,
      y,
      z,
      [
        [0, 0],
        [r - e, 0],
        [r, e],
        [top, h - e],
        [Math.max(0, top - e), h],
        [0, h],
      ],
      opt,
    );
  }

  ball(mat, x, y, z, rx, ry = rx, rz = rx, opt = {}) {
    const seg = opt.seg || 18;
    const rows = Math.ceil(seg * 0.6);
    const s = SURFACES[mat];
    const tw = Array.isArray(s.tile) ? s.tile[0] : s.tile;
    const round = Math.max(1, Math.round((rx * 6.28) / tw));
    const v = [];
    const f = [];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const b = (j / rows) * Math.PI;
        const n = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)];
        const m = [n[0] / rx, n[1] / ry, n[2] / rz];
        const l = Math.hypot(...m);
        v.push([
          x + n[0] * rx,
          y + n[1] * ry,
          z + n[2] * rz,
          ...m.map((q) => q / l),
          (i / seg) * round,
          (j / rows) * ((ry * 3.14) / tw),
        ]);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < seg; i++) {
        const p = j * (seg + 1) + i;
        f.push([p, p + 1, p + seg + 2], [p, p + seg + 2, p + seg + 1]);
      }
    return this.mesh(mat, v, f, opt.tint || WHITE);
  }

  /** A tube through points, for pipes, rails and lamp arms. */
  tube(mat, pts, r, opt = {}) {
    const seg = opt.seg || 12;
    const s = SURFACES[mat];
    const tw = Array.isArray(s.tile) ? s.tile[0] : s.tile;
    const v = [];
    const f = [];
    let along = 0;
    let side = null;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      if (!side) side = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const t = d[0] * side[0] + d[1] * side[1] + d[2] * side[2];
      side = norm([side[0] - d[0] * t, side[1] - d[1] * t, side[2] - d[2] * t]);
      const up = cross(d, side);
      if (i) along += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      for (let k = 0; k <= seg; k++) {
        const g = (k / seg) * Math.PI * 2;
        const n = [0, 1, 2].map((q) => side[q] * Math.cos(g) + up[q] * Math.sin(g));
        const w = Array.isArray(r) ? r[i] : r;
        v.push([
          p[0] + n[0] * w,
          p[1] + n[1] * w,
          p[2] + n[2] * w,
          ...n,
          (k / seg) * Math.max(1, Math.round((w * 6.28) / tw)),
          along / tw,
        ]);
      }
      if (i)
        for (let k = 0; k < seg; k++) {
          const q = i * (seg + 1) + k;
          f.push([q, q + 1, q - seg], [q, q - seg, q - seg - 1]);
        }
    });
    this.mesh(mat, v, f, opt.tint || WHITE);
    if (opt.solid)
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        const w = Array.isArray(r) ? r[i] : r;
        const lo = [0, 1, 2].map((q) => Math.min(a[q], b[q]) - w);
        const hi = [0, 1, 2].map((q) => Math.max(a[q], b[q]) + w);
        this.solid(
          (lo[0] + hi[0]) / 2,
          lo[1],
          (lo[2] + hi[2]) / 2,
          hi[0] - lo[0],
          hi[1] - lo[1],
          hi[2] - lo[2],
          {
            mat,
            tint: opt.tint,
          },
        );
      }
    return this;
  }

  /** A curved sheet: at(u, v) gives a place for u, v in 0..1. two: seen from both sides. */
  sheet(mat, nu, nv, at, { tint: t = WHITE, size = [1, 1], two = false, uv = null } = {}) {
    const s = SURFACES[mat];
    const [tw, th] = Array.isArray(s.tile) ? s.tile : [s.tile, s.tile];
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i / nu, j / nv));
    const g = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)];
    for (const side of two ? [1, -1] : [1]) {
      const v = [];
      const f = [];
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const [a, b, c, d] = [g(i - 1, j), g(i + 1, j), g(i, j - 1), g(i, j + 1)];
          const n = norm(
            cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]),
          );
          const p = g(i, j);
          const [u, w] = uv ? uv(i / nu, j / nv) : [((i / nu) * size[0]) / tw, ((j / nv) * size[1]) / th];
          const e = two ? 0.0015 * side : 0;
          v.push([
            p[0] + n[0] * e,
            p[1] + n[1] * e,
            p[2] + n[2] * e,
            n[0] * side,
            n[1] * side,
            n[2] * side,
            u,
            w,
          ]);
        }
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const q = j * (nu + 1) + i;
          f.push([q, q + 1, q + nu + 2], [q, q + nu + 2, q + nu + 1]);
        }
      this.mesh(mat, v, f, t);
    }
    return this;
  }

  /** A smooth lump from a distance function (below zero = inside). */
  lump(mat, dist, lo, hi, cell, { tint: t = WHITE } = {}) {
    const { pos, quads } = netMesh(dist, lo, hi, cell);
    const s = SURFACES[mat];
    const tw = Array.isArray(s.tile) ? s.tile[0] : s.tile;
    const e = cell * 0.4;
    const v = pos.map((p) => {
      const n = norm([
        dist(p[0] + e, p[1], p[2]) - dist(p[0] - e, p[1], p[2]),
        dist(p[0], p[1] + e, p[2]) - dist(p[0], p[1] - e, p[2]),
        dist(p[0], p[1], p[2] + e) - dist(p[0], p[1], p[2] - e),
      ]);
      const top = Math.abs(n[1]) > 0.8;
      return [
        ...p,
        ...n,
        (top ? p[0] : p[0] * Math.abs(n[2]) + p[2] * Math.abs(n[0])) / tw,
        (top ? p[2] : p[1]) / tw,
      ];
    });
    return this.mesh(
      mat,
      v,
      quads.flatMap(([a, b, c, d]) => [
        [a, b, c],
        [a, c, d],
      ]),
      t,
    );
  }

  /** A picture from the art sheet as a flat card: its middle, width and height, facing local +z. n: which picture. */
  picture(n, x, y, z, w, h, { tint: t = WHITE, lift = 0, span = [1, 1] } = {}) {
    const [cx, cy] = [n % ART_GRID, Math.floor(n / ART_GRID)];
    const e = n >= 48 && n < 56 ? 0.035 : 0.004; // marks need room, or the picture next to them shines in
    const [u0, u1] = [(cx + e) / ART_GRID, (cx + span[0] - e) / ART_GRID];
    const [v0, v1] = [1 - (cy + span[1] - e) / ART_GRID, 1 - (cy + e) / ART_GRID];
    const zz = z + lift;
    return this.mesh(
      'art',
      [
        [x - w / 2, y - h / 2, zz, 0, 0, 1, u0, v0],
        [x + w / 2, y - h / 2, zz, 0, 0, 1, u1, v0],
        [x + w / 2, y + h / 2, zz, 0, 0, 1, u1, v1],
        [x - w / 2, y + h / 2, zz, 0, 0, 1, u0, v1],
      ],
      [
        [0, 1, 2],
        [0, 2, 3],
      ],
      t,
    );
  }
  /** The same, lying on the floor (rugs, marks): its top edge points to local -z. */
  flat(n, x, y, z, w, d, opt = {}) {
    return this.at(x, y, z, 0, () => this.picture(n, 0, 0, 0, w, d, opt), [-Math.PI / 2, 0]);
  }

  lamp(x, y, z, { color = '#ffe2b8', power = 5, range = 9, down = false } = {}) {
    this.lights.push({ p: this.world(x, y, z), color: tint(color), power, range, down });
    return this;
  }

  /** A good place for a bot: feet at (x, y, z), facing yaw, in a pose. */
  spot(x, y, z, yaw, pose, more = {}) {
    this.spots.push({ p: this.world(x, y, z), yaw: this.yaw + yaw, pose, ...more });
    return this;
  }

  /** Everything, as typed arrays. */
  finish() {
    return {
      parts: [...this.parts.values()].map((p) => ({
        mat: p.mat,
        cast: p.cast,
        pos: new Float32Array(p.pos),
        nor: new Float32Array(p.nor),
        uv: new Float32Array(p.uv),
        col: new Float32Array(p.col),
        index: new Uint32Array(p.index),
      })),
      solids: this.solids,
      lights: this.lights,
      spots: this.spots,
    };
  }
}

const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (p, q) =>
  [0, 1, 2].flatMap((r) =>
    [0, 1, 2].map((c) => p[r * 3] * q[c] + p[r * 3 + 1] * q[3 + c] + p[r * 3 + 2] * q[6 + c]),
  );
