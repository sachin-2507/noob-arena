// Bodies as math: every body type is a handful of soft shapes melted together, turned into one seamless mesh
// with bones, and unfolded onto a paint sheet that knows which spot of the body each of its pixels is.
// Pure (no DOM, no three.js), so Node tests can build and check every body.
import { clamp, lerp, POSES } from './logic.js';

export const BONES = ['root', 'chest', 'head', 'la', 'lf', 'ra', 'rf', 'lt', 'ls', 'rt', 'rs'];
export const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9];
const [ROOT, CHEST, HEAD, LA, LF, RA, RF, LT, LS, RT, RS] = BONES.map((_, i) => i);

/* A soft shape: a tapered capsule from a to b (ra, rb = its radii, flat > 1 = thinner front to back) or a box. */
const cap = (bone, part, a, b, ra, rb = ra, flat = 1) => ({ bone, part, a, b, ra, rb, flat });
const box = (bone, part, c, h, r) => ({ bone, part, c, h, r });
const flip = (p) => [-p[0], p[1], p[2]];

/** Arms and legs for both sides from the left one's joints. */
function limbs(J, r) {
  const out = [];
  for (const s of [0, 1]) {
    const m = s ? flip : (p) => p;
    const [a, f, t, k] = s ? [RA, RF, RT, RS] : [LA, LF, LT, LS];
    out.push(
      cap(a, `arm${s}`, m(J.la), m(J.lf), r.arm, r.elbow),
      cap(f, `arm${s}`, m(J.lf), m(J.hand), r.elbow, r.hand),
      cap(t, `leg${s}`, m(J.lt), m(J.ls), r.thigh, r.knee),
      cap(k, `leg${s}`, m(J.ls), m(J.foot), r.knee, r.foot),
    );
  }
  return out;
}

const STD = {
  root: [0, 0.46, 0],
  chest: [0, 0.585, 0],
  head: [0, 0.775, 0],
  la: [0.112, 0.7, 0],
  lf: [0.18, 0.56, 0],
  hand: [0.248, 0.42, 0],
  lt: [0.062, 0.43, 0],
  ls: [0.07, 0.245, 0],
  foot: [0.076, 0.062, 0],
};
const stdShapes = (J) => [
  cap(ROOT, 'body', [0, 0.475, 0], [0, 0.575, 0], 0.104, 0.1, 1.16),
  cap(CHEST, 'body', [0, 0.575, 0], [0, 0.685, 0], 0.1, 0.1, 1.16),
  cap(CHEST, 'top', [-0.075, 0.698, 0], [0.075, 0.698, 0], 0.054),
  cap(HEAD, 'neck', [0, 0.75, 0], [0, 0.8, 0], 0.044),
  cap(HEAD, 'head', [0, 0.888, 0], [0, 0.898, 0], 0.106),
  ...limbs(J, { arm: 0.05, elbow: 0.049, hand: 0.055, thigh: 0.069, knee: 0.063, foot: 0.062 }),
];

const PLUMP = { ...STD, la: [0.15, 0.7, 0], lf: [0.24, 0.57, 0], hand: [0.315, 0.45, 0], lt: [0.09, 0.4, 0] };
Object.assign(PLUMP, { ls: [0.095, 0.23, 0], foot: [0.1, 0.066, 0] });
const MACHO = { ...STD, la: [0.2, 0.7, 0], lf: [0.29, 0.56, 0], hand: [0.35, 0.41, 0], chest: [0, 0.57, 0] };
const CUBE = {
  root: [0, 0.42, 0],
  chest: [0, 0.46, 0],
  head: [0, 0.8, 0],
  la: [0.25, 0.6, 0],
  lf: [0.32, 0.5, 0],
  hand: [0.38, 0.39, 0],
  lt: [0.11, 0.38, 0],
  ls: [0.11, 0.22, 0],
  foot: [0.11, 0.066, 0],
};
const OCTO = {
  root: [0, 0.5, 0],
  chest: [0, 0.56, 0],
  head: [0, 0.66, 0],
  la: [0.13, 0.48, 0],
  lf: [0.25, 0.27, 0],
  hand: [0.36, 0.06, 0],
  lt: [0.07, 0.46, 0],
  ls: [0.13, 0.25, 0],
  foot: [0.2, 0.05, 0],
};

function octoShapes(J) {
  const out = [
    cap(ROOT, 'body', [0, 0.5, 0], [0, 0.55, 0], 0.135, 0.14),
    cap(CHEST, 'body', [0, 0.55, 0], [0, 0.62, 0], 0.14, 0.16),
    cap(HEAD, 'head', [0, 0.72, 0], [0, 0.82, -0.02], 0.19, 0.17),
  ];
  // eight arms: two ride on each arm bone and two on each leg bone
  const set = (bone, low, x, z, k) => {
    const s = x < 0 ? -1 : 1;
    const [p, q, e] = bone === LA || bone === RA ? [J.la, J.lf, J.hand] : [J.lt, J.ls, J.foot];
    const at = (j, out) => [s * j[0] + x * out * 0.3, j[1], z * out];
    out.push(
      cap(bone, `t${k}`, at(p, 0.09), at(q, 0.2), 0.056, 0.044),
      cap(low, `t${k}`, at(q, 0.2), at(e, 0.3), 0.044, 0.026),
    );
  };
  set(LA, LF, 1, 0.3, 0);
  set(LA, LF, 1, -0.3, 1);
  set(RA, RF, -1, 0.3, 2);
  set(RA, RF, -1, -0.3, 3);
  set(LT, LS, 1, 1, 4);
  set(LT, LS, 1, -1, 5);
  set(RT, RS, -1, 1, 6);
  set(RT, RS, -1, -1, 7);
  return out;
}

export const BODY_DEFS = {
  standard: { J: STD, shapes: stdShapes(STD), cell: 0.02, k: 0.045 },
  cube: {
    J: CUBE,
    shapes: [
      box(CHEST, 'body', [0, 0.62, 0], [0.235, 0.235, 0.235], 0.03),
      cap(ROOT, 'body', [0, 0.42, 0], [0, 0.43, 0], 0.09),
      ...limbs(CUBE, { arm: 0.045, elbow: 0.045, hand: 0.05, thigh: 0.062, knee: 0.062, foot: 0.064 }),
    ],
    cell: 0.023,
    k: 0.02,
  },
  plump: {
    J: PLUMP,
    shapes: [
      cap(ROOT, 'belly', [0, 0.47, 0.012], [0, 0.53, 0.012], 0.19, 0.18, 1.05),
      cap(CHEST, 'body', [0, 0.6, 0], [0, 0.68, 0], 0.155, 0.115, 1.08),
      cap(HEAD, 'neck', [0, 0.76, 0], [0, 0.8, 0], 0.055),
      cap(HEAD, 'head', [0, 0.89, 0], [0, 0.9, 0], 0.108),
      ...limbs(PLUMP, { arm: 0.06, elbow: 0.058, hand: 0.062, thigh: 0.088, knee: 0.074, foot: 0.068 }),
    ],
    cell: 0.022,
    k: 0.04,
  },
  macho: {
    J: MACHO,
    shapes: [
      cap(ROOT, 'body', [0, 0.46, 0], [0, 0.55, 0], 0.092, 0.092, 1.1),
      cap(CHEST, 'body', [0, 0.55, 0], [0, 0.62, 0], 0.092, 0.115, 1.1),
      cap(CHEST, 'top', [-0.1, 0.675, 0.01], [0.1, 0.675, 0.01], 0.1, 0.1, 1.15),
      cap(CHEST, 'pecs', [-0.06, 0.66, 0.05], [0.06, 0.66, 0.05], 0.06),
      cap(HEAD, 'neck', [0, 0.76, 0], [0, 0.82, 0], 0.056),
      cap(HEAD, 'head', [0, 0.895, 0], [0, 0.905, 0], 0.092),
      ...limbs(MACHO, { arm: 0.078, elbow: 0.06, hand: 0.064, thigh: 0.08, knee: 0.062, foot: 0.06 }),
    ],
    cell: 0.022,
    k: 0.028,
  },
  octopus: { J: OCTO, shapes: octoShapes(OCTO), cell: 0.022, k: 0.035 },
  polygon: { J: STD, shapes: stdShapes(STD), cell: 0.068, k: 0.03, flat: true },
};

function shapeDist(s, x, y, z) {
  if (s.h) {
    const qx = Math.abs(x - s.c[0]) - s.h[0] + s.r;
    const qy = Math.abs(y - s.c[1]) - s.h[1] + s.r;
    const qz = Math.abs(z - s.c[2]) - s.h[2] + s.r;
    const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    return out + Math.min(Math.max(qx, qy, qz), 0) - s.r;
  }
  const { a, b, flat } = s;
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = (z - a[2]) * flat;
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(s.ra, s.rb, t);
}

/** Distance to the melted body: below zero is inside. Pieces of one part join as they are, parts melt together. */
export function bodyDist(def, x, y, z) {
  let d = 9;
  const k = def.k;
  const { shapes } = def;
  for (let i = 0; i < shapes.length;) {
    const { part } = shapes[i];
    let e = 9;
    for (; i < shapes.length && shapes[i].part === part; i++) e = Math.min(e, shapeDist(shapes[i], x, y, z));
    const h = clamp(0.5 + (0.5 * (e - d)) / k, 0, 1);
    d = e + (d - e) * h - k * h * (1 - h);
  }
  return d;
}

function bodyNormal(def, x, y, z, e = 0.004) {
  const nx = bodyDist(def, x + e, y, z) - bodyDist(def, x - e, y, z);
  const ny = bodyDist(def, x, y + e, z) - bodyDist(def, x, y - e, z);
  const nz = bodyDist(def, x, y, z + e) - bodyDist(def, x, y, z - e);
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

/** Any distance function turned into a mesh (surface nets): { pos: [[x,y,z]...], quads: [[a,b,c,d]...] }. */
export function netMesh(dist, lo, hi, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const f = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        f[at(i, j, k)] = dist(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const vert = new Int32Array(f.length).fill(-1);
  const pos = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let c = 0;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        const edge = (x0, y0, z0, x1, y1, z1) => {
          const a = f[at(i + x0, j + y0, k + z0)];
          const b = f[at(i + x1, j + y1, k + z1)];
          if (a < 0 === b < 0) return;
          const t = a / (a - b);
          sx += x0 + (x1 - x0) * t;
          sy += y0 + (y1 - y0) * t;
          sz += z0 + (z1 - z0) * t;
          c++;
        };
        for (let u = 0; u < 2; u++)
          for (let v = 0; v < 2; v++) {
            edge(0, u, v, 1, u, v);
            edge(u, 0, v, u, 1, v);
            edge(u, v, 0, u, v, 1);
          }
        if (!c) continue;
        vert[at(i, j, k)] = pos.length;
        pos.push([lo[0] + (i + sx / c) * cell, lo[1] + (j + sy / c) * cell, lo[2] + (k + sz / c) * cell]);
      }
  const quads = [];
  const quad = (inside, a, b, c, d) => quads.push(inside ? [a, b, c, d] : [d, c, b, a]);
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = f[at(i, j, k)] < 0;
        const V = (a, b, c) => vert[at(i - a, j - b, k - c)];
        if (f[at(i + 1, j, k)] < 0 !== s) quad(s, V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0));
        if (f[at(i, j + 1, k)] < 0 !== s) quad(s, V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1));
        if (f[at(i, j, k + 1)] < 0 !== s) quad(s, V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0));
      }
  return { pos, quads };
}

/** Puts rectangles [w, h] on a square of the given side, tallest first; null when they do not fit. */
function pack(rects, side) {
  const order = rects.map((_, i) => i).sort((a, b) => rects[b][1] - rects[a][1] || a - b);
  const out = [];
  let x = 0;
  let y = 0;
  let row = 0;
  for (const i of order) {
    const [w, h] = rects[i];
    if (w > side) return null;
    if (x + w > side) {
      x = 0;
      y += row;
      row = 0;
    }
    if (y + h > side) return null;
    out[i] = [x, y];
    x += w;
    row = Math.max(row, h);
  }
  return out;
}

const cache = new Map();

/**
 * One body type, ready to draw and to paint: positions, normals, uvs, bone weights and indices, the joints, and
 * for the paint sheet (side pixels wide) the list of its used pixels with their place and direction on the body.
 */
export function buildBody(type, side = 512) {
  const key = `${type}/${side}`;
  if (cache.has(key)) return cache.get(key);
  const def = BODY_DEFS[type] || BODY_DEFS.standard;
  const d = (x, y, z) => bodyDist(def, x, y, z);
  const wide = def.J.hand[0] + 0.12;
  const { pos, quads } = netMesh(d, [-wide, -0.05, -0.42], [wide, 1.1, 0.42], def.cell);
  const nor = [];
  for (const p of pos) {
    let n = bodyNormal(def, ...p);
    for (let s = 0; s < 3; s++) {
      const e = d(...p) * 0.9;
      for (let i = 0; i < 3; i++) p[i] -= n[i] * e;
      n = bodyNormal(def, ...p);
    }
    nor.push(n);
  }
  const tris = [];
  for (const [a, b, c, e] of quads) tris.push([a, b, c], [a, c, e]);

  // which shape each vertex belongs to, and how strongly each bone pulls on it
  const partOf = [];
  const bind = pos.map((p) => {
    const w = new Array(BONES.length).fill(0);
    const ds = def.shapes.map((s) => shapeDist(s, ...p));
    const min = Math.min(...ds);
    partOf.push(def.shapes[ds.indexOf(min)].part);
    ds.forEach((e, i) => {
      const b = def.shapes[i].bone;
      w[b] = Math.max(w[b], Math.exp(-(e - min) * 42));
    });
    const top = w
      .map((v, i) => [v, i])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 4);
    const sum = top.reduce((a, b) => a + b[0], 0);
    return top.map(([v, i]) => [v / sum, i]);
  });

  // unfold: pieces of one part that look the same way (front, back, left...) become one flat patch each
  const faceKey = tris.map(([a, b, c]) => {
    const u = [0, 1, 2].map((i) => pos[b][i] - pos[a][i]);
    const v = [0, 1, 2].map((i) => pos[c][i] - pos[a][i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = n.map(Math.abs);
    const ax = m[2] >= m[0] && m[2] >= m[1] ? 2 : m[0] >= m[1] ? 0 : 1;
    return `${partOf[a]}|${ax}|${n[ax] > 0 ? 1 : 0}`;
  });
  const patch = new Int32Array(tris.length).fill(-1);
  const edges = new Map();
  tris.forEach((t, i) => {
    for (let e = 0; e < 3; e++) {
      const a = t[e];
      const b = t[(e + 1) % 3];
      const k = a < b ? a * 1e5 + b : b * 1e5 + a;
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push(i);
    }
  });
  const near = tris.map(() => []);
  for (const l of edges.values()) if (l.length === 2) near[l[0]].push(l[1]) && near[l[1]].push(l[0]);
  const patches = [];
  tris.forEach((_, i) => {
    if (patch[i] >= 0) return;
    const id = patches.length;
    const list = [i];
    patch[i] = id;
    for (let q = 0; q < list.length; q++)
      for (const o of near[list[q]])
        if (patch[o] < 0 && faceKey[o] === faceKey[i]) {
          patch[o] = id;
          list.push(o);
        }
    patches.push({ tris: list, ax: +faceKey[i].split('|')[1] });
  });
  for (const p of patches) {
    const [ua, va] = p.ax === 2 ? [0, 1] : p.ax === 0 ? [2, 1] : [0, 2];
    p.ua = ua;
    p.va = va;
    p.lo = [9, 9];
    p.hi = [-9, -9];
    for (const t of p.tris)
      for (const v of tris[t]) {
        p.lo = [Math.min(p.lo[0], pos[v][ua]), Math.min(p.lo[1], pos[v][va])];
        p.hi = [Math.max(p.hi[0], pos[v][ua]), Math.max(p.hi[1], pos[v][va])];
      }
  }
  const PAD = 3;
  const sizeAt = (s) => patches.map((p) => [0, 1].map((i) => Math.ceil((p.hi[i] - p.lo[i]) * s) + PAD * 2));
  let scale = 100;
  let place = null;
  for (let step = side; step > 0.5; step /= 2) {
    const got = pack(sizeAt(scale + step), side);
    if (got) {
      place = got;
      scale += step;
    }
  }
  place ||= pack(sizeAt(scale), side);

  // the drawn mesh: a vertex once per patch it is in (or once per triangle, when the body is meant to look faceted)
  const P = [];
  const N = [];
  const UV = [];
  const SI = [];
  const SW = [];
  const index = [];
  const seen = new Map();
  tris.forEach((t, i) => {
    const p = patches[patch[i]];
    const [ox, oy] = place[patch[i]];
    let flatN = null;
    if (def.flat) {
      const [a, b, c] = t.map((v) => pos[v]);
      const u = [0, 1, 2].map((q) => b[q] - a[q]);
      const v = [0, 1, 2].map((q) => c[q] - a[q]);
      flatN = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...flatN) || 1;
      flatN = flatN.map((q) => q / l);
    }
    for (const v of t) {
      const k = def.flat ? `${i}/${v}` : v * 4096 + patch[i];
      if (!seen.has(k)) {
        seen.set(k, P.length / 3);
        P.push(...pos[v]);
        N.push(...(flatN || nor[v]));
        UV.push(
          (ox + PAD + (pos[v][p.ua] - p.lo[0]) * scale) / side,
          (oy + PAD + (pos[v][p.va] - p.lo[1]) * scale) / side,
        );
        for (let q = 0; q < 4; q++) {
          SI.push(bind[v][q][1]);
          SW.push(bind[v][q][0]);
        }
      }
      index.push(seen.get(k));
    }
  });

  // which place of the body every pixel of the sheet is (a little beyond each patch too, so no seams show)
  const far = new Float32Array(side * side).fill(9e9);
  const tp = new Float32Array(side * side * 3);
  const tn = new Float32Array(side * side * 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((v) => [UV[v * 2] * side, UV[v * 2 + 1] * side]);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) continue;
    const x1 = Math.min(side - 1, Math.ceil(Math.max(ax, bx, cx) + 2));
    const y1 = Math.min(side - 1, Math.ceil(Math.max(ay, by, cy) + 2));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - 3)); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 3)); x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
        let w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        let w0 = 1 - w1 - w2;
        let e = 0;
        if (w0 < 0 || w1 < 0 || w2 < 0) {
          w0 = Math.max(0, w0);
          w1 = Math.max(0, w1);
          w2 = Math.max(0, w2);
          const s = w0 + w1 + w2;
          w0 /= s;
          w1 /= s;
          w2 /= s;
          e = Math.hypot(w0 * ax + w1 * bx + w2 * cx - px, w0 * ay + w1 * by + w2 * cy - py);
          if (e > 2.6) continue;
        }
        const o = y * side + x;
        if (e >= far[o]) continue;
        far[o] = e;
        for (let q = 0; q < 3; q++) {
          tp[o * 3 + q] = w0 * P[a * 3 + q] + w1 * P[b * 3 + q] + w2 * P[c * 3 + q];
          tn[o * 3 + q] = w0 * N[a * 3 + q] + w1 * N[b * 3 + q] + w2 * N[c * 3 + q];
        }
      }
  }
  // the used pixels, sorted into little cubes so a brush only looks at the ones near it
  const C = 0.06;
  const lo = [-wide, -0.06, -0.45];
  const dim = [Math.ceil((wide * 2) / C) + 1, Math.ceil(1.2 / C) + 1, Math.ceil(0.9 / C) + 1];
  const cellAt = (x, y, z) =>
    clamp(Math.floor((x - lo[0]) / C), 0, dim[0] - 1) +
    dim[0] *
      (clamp(Math.floor((y - lo[1]) / C), 0, dim[1] - 1) +
        dim[1] * clamp(Math.floor((z - lo[2]) / C), 0, dim[2] - 1));
  const count = new Int32Array(dim[0] * dim[1] * dim[2] + 1);
  let used = 0;
  for (let o = 0; o < far.length; o++)
    if (far[o] < 9) {
      used++;
      count[cellAt(tp[o * 3], tp[o * 3 + 1], tp[o * 3 + 2]) + 1]++;
    }
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1];
  const fill = count.slice();
  const pix = new Int32Array(used);
  const pp = new Float32Array(used * 3);
  const pn = new Float32Array(used * 3);
  for (let o = 0; o < far.length; o++)
    if (far[o] < 9) {
      const i = fill[cellAt(tp[o * 3], tp[o * 3 + 1], tp[o * 3 + 2])]++;
      pix[i] = o;
      for (let q = 0; q < 3; q++) {
        pp[i * 3 + q] = tp[o * 3 + q];
        pn[i * 3 + q] = tn[o * 3 + q];
      }
    }

  // pixels outside every patch copy their nearest used neighbour, so no white edges show from far away
  const from = new Int32Array(side * side).fill(-1);
  let ring = [];
  for (let i = 0; i < used; i++) {
    from[pix[i]] = pix[i];
    ring.push(pix[i]);
  }
  while (ring.length) {
    const next = [];
    for (const o of ring) {
      const x = o % side;
      for (const q of [x ? o - 1 : -1, x < side - 1 ? o + 1 : -1, o - side, o + side])
        if (q >= 0 && q < from.length && from[q] < 0) {
          from[q] = from[o];
          next.push(q);
        }
    }
    ring = next;
  }
  const gapTo = [];
  const gapFrom = [];
  for (let o = 0; o < from.length; o++)
    if (from[o] !== o && from[o] >= 0) {
      gapTo.push(o);
      gapFrom.push(from[o]);
    }

  const J = def.J;
  const joints = [
    J.root,
    J.chest,
    J.head,
    J.la,
    J.lf,
    flip(J.la),
    flip(J.lf),
    J.lt,
    J.ls,
    flip(J.lt),
    flip(J.ls),
  ];
  const body = {
    type,
    side,
    joints,
    position: new Float32Array(P),
    normal: new Float32Array(N),
    uv: new Float32Array(UV),
    skinIndex: new Uint16Array(SI),
    skinWeight: new Float32Array(SW),
    index: new Uint32Array(index),
    patches: patches.length,
    scale,
    sheet: { pix, pos: pp, nor: pn, start: count, lo, dim, cell: C },
    gapTo: Int32Array.from(gapTo),
    gapFrom: Int32Array.from(gapFrom),
    poses: new Map(),
  };
  cache.set(key, body);
  return body;
}

/* ---------- painting ---------- */

/**
 * One stroke of the round brush from a to b (places on the resting body) onto a paint sheet:
 * color = RGBA bytes, mat = glow / roughness / metallic bytes. n is the direction the touched skin faces, so paint
 * on the front of an arm does not come out at its back. Returns how many pixels changed.
 */
export function paintStroke(body, color, mat, s) {
  const { pix, pos, nor, start, lo, dim, cell } = body.sheet;
  const { a, b, n, radius: r } = s;
  const soft = Math.max(0.003, r * 0.1);
  const R = Math.round(clamp(s.rgb[0], 0, 1) * 255);
  const G = Math.round(clamp(s.rgb[1], 0, 1) * 255);
  const B = Math.round(clamp(s.rgb[2], 0, 1) * 255);
  const M = [
    s.glow ? 255 : 0,
    Math.round(clamp(s.rough, 0, 1) * 255),
    Math.round(clamp(s.metal, 0, 1) * 255),
  ];
  const from = [0, 1, 2].map((i) =>
    clamp(Math.floor((Math.min(a[i], b[i]) - r - lo[i]) / cell), 0, dim[i] - 1),
  );
  const to = [0, 1, 2].map((i) =>
    clamp(Math.floor((Math.max(a[i], b[i]) + r - lo[i]) / cell), 0, dim[i] - 1),
  );
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const len = bx * bx + by * by + bz * bz || 1;
  let changed = 0;
  for (let cz = from[2]; cz <= to[2]; cz++)
    for (let cy = from[1]; cy <= to[1]; cy++) {
      const row = dim[0] * (cy + dim[1] * cz);
      for (let i = start[row + from[0]], e = start[row + to[0] + 1]; i < e; i++) {
        const j = i * 3;
        const x = pos[j] - a[0];
        const y = pos[j + 1] - a[1];
        const z = pos[j + 2] - a[2];
        const t = clamp((x * bx + y * by + z * bz) / len, 0, 1);
        const dx = x - bx * t;
        const dy = y - by * t;
        const dz = z - bz * t;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > r * r) continue;
        if (n && nor[j] * n[0] + nor[j + 1] * n[1] + nor[j + 2] * n[2] < -0.15) continue;
        const k = Math.min(1, (r - Math.sqrt(d2)) / soft) * s.alpha;
        const o = pix[i] * 4;
        color[o] += (R - color[o]) * k;
        color[o + 1] += (G - color[o + 1]) * k;
        color[o + 2] += (B - color[o + 2]) * k;
        mat[o] += (M[0] - mat[o]) * k;
        mat[o + 1] += (M[1] - mat[o + 1]) * k;
        mat[o + 2] += (M[2] - mat[o + 2]) * k;
        changed++;
      }
    }
  return changed;
}

/* A stroke as a short row of whole numbers, for sending to the other players, and back. */
const mm = (v) => Math.round(v * 1000);
export const packStroke = (s) => [
  ...s.a.map(mm),
  ...s.b.map(mm),
  ...(s.n || [0, 0, 0]).map((v) => Math.round(v * 9)),
  mm(s.radius),
  (Math.round(s.rgb[0] * 255) << 16) | (Math.round(s.rgb[1] * 255) << 8) | Math.round(s.rgb[2] * 255),
  Math.round(s.alpha * 100),
  Math.round(s.rough * 100),
  Math.round(s.metal * 100),
  s.glow ? 1 : 0,
];
export function unpackStroke(v) {
  if (!Array.isArray(v) || v.length !== 15 || !v.every(Number.isFinite)) return null;
  const m = v.map((x) => x / 1000);
  const n = [v[6] / 9, v[7] / 9, v[8] / 9];
  return {
    a: m.slice(0, 3),
    b: m.slice(3, 6),
    n: n[0] || n[1] || n[2] ? n : null,
    radius: clamp(m[9], 0.002, 0.4),
    rgb: [((v[10] >> 16) & 255) / 255, ((v[10] >> 8) & 255) / 255, (v[10] & 255) / 255],
    alpha: clamp(v[11] / 100, 0, 1),
    rough: clamp(v[12] / 100, 0, 1),
    metal: clamp(v[13] / 100, 0, 1),
    glow: v[14] === 1,
  };
}

/* ---------- poses ---------- */

const RAD = Math.PI / 180;

/** Rotation (3×3, by rows) from angles in degrees, in the X-Y-Z order three.js uses. */
export function eulerMat([x, y, z]) {
  const [a, b, c, d, e, f] = [
    Math.cos(x * RAD),
    Math.sin(x * RAD),
    Math.cos(y * RAD),
    Math.sin(y * RAD),
  ].concat([Math.cos(z * RAD), Math.sin(z * RAD)]);
  return [
    c * e,
    -c * f,
    d,
    a * f + b * e * d,
    a * e - b * f * d,
    -b * c,
    b * f - a * e * d,
    b * e + a * f * d,
    a * c,
  ];
}
const mulM = (p, q) =>
  [0, 1, 2].flatMap((r) =>
    [0, 1, 2].map((c) => p[r * 3] * q[c] + p[r * 3 + 1] * q[3 + c] + p[r * 3 + 2] * q[6 + c]),
  );

/** A body held in a pose: a few hundred of its points and how far it reaches, measured from its feet at rest. */
export function posed(body, poseIdx) {
  if (body.poses.has(poseIdx)) return body.poses.get(poseIdx);
  const pose = POSES[poseIdx] || POSES[0];
  const rot = [];
  const org = [];
  BONES.forEach((name, i) => {
    const m = eulerMat(pose[name]);
    const p = PARENT[i];
    if (p < 0) {
      rot.push(m);
      org.push(body.joints[0]);
      return;
    }
    const d = [0, 1, 2].map((q) => body.joints[i][q] - body.joints[p][q]);
    rot.push(mulM(rot[p], m));
    org.push(
      [0, 1, 2].map(
        (r) => org[p][r] + rot[p][r * 3] * d[0] + rot[p][r * 3 + 1] * d[1] + rot[p][r * 3 + 2] * d[2],
      ),
    );
  });
  const pts = [];
  const nors = [];
  const ids = [];
  const count = body.position.length / 3;
  const skip = Math.max(1, Math.floor(count / 360));
  for (let v = 0; v < count; v += skip) {
    const out = [0, 0, 0];
    const nn = [0, 0, 0];
    for (let q = 0; q < 4; q++) {
      const w = body.skinWeight[v * 4 + q];
      if (!w) continue;
      const b = body.skinIndex[v * 4 + q];
      const d = [0, 1, 2].map((i) => body.position[v * 3 + i] - body.joints[b][i]);
      const n = [0, 1, 2].map((i) => body.normal[v * 3 + i]);
      for (let r = 0; r < 3; r++) {
        const [x, y, z] = [rot[b][r * 3], rot[b][r * 3 + 1], rot[b][r * 3 + 2]];
        out[r] += w * (org[b][r] + x * d[0] + y * d[1] + z * d[2]);
        nn[r] += w * (x * n[0] + y * n[1] + z * n[2]);
      }
    }
    pts.push(out);
    nors.push(nn);
    ids.push(v);
  }
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
  const res = { pts, nors, ids, lo, hi };
  body.poses.set(poseIdx, res);
  return res;
}

/** How far a posed body, turned by the 3×3 matrix R around its hips, reaches along a direction: [least, most]. */
export function span(body, poseIdx, R, d) {
  const x = R[0] * d[0] + R[3] * d[1] + R[6] * d[2];
  const y = R[1] * d[0] + R[4] * d[1] + R[7] * d[2];
  const z = R[2] * d[0] + R[5] * d[1] + R[8] * d[2];
  const [cx, cy, cz] = body.joints[0];
  let lo = 9;
  let hi = -9;
  for (const p of posed(body, poseIdx).pts) {
    const v = (p[0] - cx) * x + (p[1] - cy) * y + (p[2] - cz) * z;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
}

/** Body turned by yaw, then tipped by pitch; on a ceiling it hangs upside down. Rows of a 3×3 matrix. */
export function bodyMatrix(yaw, pitch, ceiling) {
  const m = mulM(eulerMat([0, yaw / RAD, 0]), eulerMat([pitch / RAD, 0, 0]));
  return ceiling ? mulM([-1, 0, 0, 0, -1, 0, 0, 0, 1], m) : m;
}
