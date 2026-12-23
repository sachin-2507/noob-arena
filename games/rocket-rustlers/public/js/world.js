/* global THREE, REAL */
// The picture of a map: the rock cut open like a slice of cake, its floors running back to a cliff, wooden ledges,
// everything that stands about, the light and the sky. All of it is worked out from the map's field (maps.js).
import { CELL } from './maps.js';

const { min, max, abs, sin, cos, floor, hypot, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const { C, vm, Batch, rng, LOW } = REAL;
export const FRONT = 0.85; // how far the cut rock stands in front of the fighters
export const BACK = -5.2; // and where the cliff behind them is

export const LOOKS = {
  desert: {
    rock: '#c9784a', deep: '#3f2016', top: '#e0b07a', edge: '#e8a872', bands: ['#d98a58', '#b9643c', '#e6b083', '#a4512f'], cap: 0.55, floor: 'sand', wall: '#c98d68',
    sky: { top: '#2f6fb8', mid: '#8fbbe0', low: '#f3dcb4', ground: '#b98a5c', sun: { dir: [-0.42, 0.62, 0.66], color: '#fff0d0', size: 0.022 }, clouds: 0.34, cloud: '#fffaf0', shade: '#c9b7a6' },
    sun: { dir: [-0.42, 0.72, 0.62], color: '#ffe6bd', power: 3.1 }, hemi: [0xbfd6f2, 0xa8683e, 0.62], fog: ['#ecd3ae', 0.0052], env: 0.6, tuft: '#e0b45c', air: 'dust', airC: '#f3d9ae',
  },
  mine: {
    rock: '#8c8078', deep: '#2a231f', top: '#c2ab8f', edge: '#b3a18e', bands: ['#8f837a', '#766a63', '#9e9183', '#6b5f59'], cap: 0.2, floor: 'dirt', wall: '#a39589',
    sky: { top: '#0a0908', mid: '#120f0d', low: '#1c1612', ground: '#0d0b0a', sun: { dir: [0, 1, 0.2], color: '#000000' }, clouds: 0 },
    sun: { dir: [0.3, 0.9, 0.75], color: '#ffd9a8', power: 1.7 }, hemi: [0xc4b09a, 0x7d6448, 1.15], fog: ['#1a1411', 0.012], back: 1.15, env: 0.42, tuft: null, air: 'dust', airC: '#ffcf8f', lamps: 1,
  },
  snow: {
    rock: '#8f9db0', deep: '#26313f', top: '#f4f8fd', edge: '#dfeaf5', bands: ['#93a3b7', '#76889d', '#a8b8ca', '#66788e'], cap: 1.15, floor: 'plain', wall: '#7f90a6',
    sky: { top: '#3f76b8', mid: '#a9c6e4', low: '#f1e6e2', ground: '#c9d6e4', sun: { dir: [0.5, 0.34, 0.6], color: '#ffe9d2', size: 0.024 }, clouds: 0.5, cloud: '#ffffff', shade: '#a7b5c9' },
    sun: { dir: [0.52, 0.62, 0.6], color: '#fff0de', power: 2.5 }, hemi: [0xcfe2fa, 0x8ea2b8, 0.72], fog: ['#dbe6f1', 0.0068], env: 0.66, tuft: null, air: 'snow', airC: '#ffffff',
  },
  forest: {
    rock: '#7d7f72', deep: '#262c22', top: '#a9c25a', edge: '#8d9a5e', bands: ['#808273', '#6b6e60', '#92937f', '#5d6155'], cap: 0.8, floor: 'grass', wall: '#66705c',
    sky: { top: '#3a6d9c', mid: '#a5c2cf', low: '#ffe0ae', ground: '#6f7d5b', sun: { dir: [-0.6, 0.3, -0.5], color: '#ffd89a', size: 0.026 }, glow: { dir: [-1, -0.7], color: '#ff9a4a', power: 0.35, high: 0.3 }, clouds: 0.42, cloud: '#fff1dc', shade: '#a3a7ad' },
    sun: { dir: [-0.55, 0.6, 0.58], color: '#ffe0ac', power: 2.8 }, hemi: [0xcfe2ee, 0x7f8f55, 0.95], fog: ['#d3dcc9', 0.0072], env: 0.55, tuft: '#b4d267', air: 'dust', airC: '#fff2c4',
  },
}; // prettier-ignore

/* ---------------- the rock: outlines by marching squares, filled at the front, walled back to the cliff ---------------- */
function rockMesh(M, L) {
  const S = CELL;
  const PADX = 26;
  const PADY = 14;
  const i0 = -PADX / S;
  const i1 = M.w / S + PADX / S;
  const j0 = -PADY / S;
  const j1 = (M.top + 12) / S;
  const W = i1 - i0 + 1;
  const H = j1 - j0 + 1;
  const F = new Float32Array(W * H);
  // outside the map the land goes on: up to the height it had at the edge
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = (i + i0) * S;
      const y = (j + j0) * S;
      let v;
      if (x >= 0 && x <= M.w && y >= 0 && y <= M.h + 9.5) v = M.at(x, y);
      else if (!M.land || y < 0) v = -6;
      else {
        const e = x < 0 ? 0 : M.w;
        const d = x < 0 ? -x : x > M.w ? x - M.w : 0;
        v = d ? (y - M.land(e) - 9 * sst(0, 9, d) - sin(x * 0.5) * 0.7) * 0.6 : y - 1;
        if (d && y < M.land(e) + 9) v = min(v, -d * 0.8);
      }
      F[j * W + i] = v;
    }
  const at = (i, j) => F[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)];
  const front = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const side = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const top = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const rock = C(L.rock);
  const deep = C(L.deep);
  const edge = C(L.edge);
  const topC = C(L.top);
  const bands = L.bands.map((b) => C(b));
  const c = new THREE.Color();
  const tint = (x, y, d) => {
    // layers of stone, tilted a little, wavy, each its own colour
    const s = y * 0.62 + sin(x * 0.11) * 1.1 + sin(x * 0.37 + y * 0.2) * 0.35 + 40;
    const k = floor(s);
    const f = s - k;
    c.copy(bands[((k % 4) + 4) % 4]).lerp(bands[(((k + 1) % 4) + 4) % 4], sst(0.72, 1, f));
    c.multiplyScalar(0.92 + 0.13 * sin(k * 12.9 + x * 0.05));
    c.lerp(deep, sst(0.15, 2.7, d) * 0.9); // dark inside, so the way through is what is bright
    c.lerp(edge, (1 - sst(0.0, 0.42, d)) * 0.6);
    return c;
  };
  const put = (o, x, y, z, nx, ny, nz, k) => {
    o.pos.push(x, y, z);
    o.nor.push(nx, ny, nz);
    o.uv.push(x, y);
    o.col.push(k.r, k.g, k.b);
    return o.pos.length / 3 - 1;
  };
  const grad = (x, y, o) => {
    const u = x / S - i0;
    const v = y / S - j0;
    const a = floor(u);
    const b = floor(v);
    const s = u - a;
    const t = v - b;
    const f = (p, q) =>
      (at(p, q) * (1 - s) + at(p + 1, q) * s) * (1 - t) + (at(p, q + 1) * (1 - s) + at(p + 1, q + 1) * s) * t;
    o.x = f(a + 1, b) - f(a - 1, b);
    o.y = f(a, b + 1) - f(a, b - 1);
    const l = hypot(o.x, o.y) || 1;
    o.x /= l;
    o.y /= l;
    return o;
  };
  // the front face: whole squares share their corners, squares on the edge are cut along the outline
  const vid = new Int32Array(W * H).fill(-1);
  const corner = (i, j) => {
    const k = j * W + i;
    if (vid[k] < 0) {
      const x = (i + i0) * S;
      const y = (j + j0) * S;
      vid[k] = put(front, x, y, FRONT, 0, 0, 1, tint(x, y, -at(i, j)));
    }
    return vid[k];
  };
  const g = { x: 0, y: 0 };
  const zs = [FRONT, FRONT - 0.32, -0.6, -2.4, BACK - 0.6];
  const lines = [];
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const v = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const m = (v[0] < 0 ? 1 : 0) | (v[1] < 0 ? 2 : 0) | (v[2] < 0 ? 4 : 0) | (v[3] < 0 ? 8 : 0);
      if (!m) continue;
      if (m === 15) {
        const [a, b, d, e] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
        front.idx.push(a, b, d, a, d, e);
        continue;
      }
      const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; // prettier-ignore
      const poly = [];
      const cut = [];
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        if (v[k] < 0) poly.push(corner(...P[k]));
        if (v[k] < 0 !== v[n] < 0) {
          const t = v[k] / (v[k] - v[n]);
          const x = (lerp(P[k][0], P[n][0], t) + i0) * S;
          const y = (lerp(P[k][1], P[n][1], t) + j0) * S;
          poly.push(put(front, x, y, FRONT, 0, 0, 1, tint(x, y, 0)));
          cut.push([x, y, v[k] < 0]);
        }
      }
      if (cut.length === 2 || (m !== 5 && m !== 10))
        for (let k = 1; k < poly.length - 1; k++) front.idx.push(poly[0], poly[k], poly[k + 1]);
      else {
        // two corners across from each other: two separate triangles
        front.idx.push(poly[0], poly[1], poly[5 % poly.length], poly[2], poly[3], poly[4]);
      }
      for (let k = 0; k + 1 < cut.length; k += 2) {
        // from where the outline leaves the rock to where it goes back in
        const [a, b] = cut[k][2] ? [cut[k], cut[k + 1]] : [cut[k + 1], cut[k]];
        lines.push([a[0], a[1], b[0], b[1]]);
      }
    }
  // the walls: along the outline, back into the picture, pushed about so they are not ruled with a ruler
  const joint = new Map();
  const key = (x, y) => `${Math.round(x * 200)},${Math.round(y * 200)}`;
  const ring = (x, y) => {
    const k = key(x, y);
    let r = joint.get(k);
    if (r) return r;
    grad(x, y, g);
    const nx = g.x;
    const ny = g.y;
    const flat = sst(0.5, 0.8, ny);
    r = { s: [], t: flat };
    zs.forEach((z, n) => {
      const back = -(z - FRONT) / (FRONT - BACK);
      // floors rise a touch towards the cliff and roll; walls and ceilings bulge
      const roll = n < 2 ? 0 : (sin(x * 0.9 + z * 1.3) * 0.1 + sin(x * 2.3 - z) * 0.05) * (n > 2 ? 1 : 0.25);
      const bulge =
        n === 0 ? -0.07 : n < 3 ? 0 : -(0.1 + 0.28 * back) + sin(x * 1.7 + y * 2.1 + z * 2) * 0.16;
      const px = x - nx * (flat ? 0 : -bulge) * (1 - flat) + (n === 0 ? -nx * 0.07 : 0);
      const py =
        y + (flat ? roll + back * 0.22 * flat : 0) - ny * (1 - flat) * -bulge + (n === 0 ? -ny * 0.07 : 0);
      // round the front edge off
      const q = n === 0 ? 0.75 : n === 1 ? 0.18 : 0;
      const l = hypot(1, q);
      tint(px, py, 0.4 + back * 1.4);
      const shade = 1 - 0.34 * back;
      c.multiplyScalar(shade);
      const e = put(side, px, py, z, nx / l, ny / l, q / l, c);
      r.s.push(e);
    });
    joint.set(k, r);
    return r;
  };
  const tops = [];
  for (const [ax, ay, bx, by] of lines) {
    const A = ring(ax, ay);
    const B = ring(bx, by);
    for (let n = 0; n < zs.length - 1; n++) {
      const [a, b, d, e] = [A.s[n], B.s[n], B.s[n + 1], A.s[n + 1]];
      side.idx.push(a, d, b, a, e, d);
    }
    if (A.t > 0.2 || B.t > 0.2) tops.push([ax, ay, bx, by, A, B]);
  }
  /* what lies on the floors: sand, snow, grass; it hangs a little over the front edge */
  const tj = new Map();
  const lay = (x, y, R) => {
    const k = key(x, y);
    let r = tj.get(k);
    if (r) return r;
    r = [];
    const sky = M.land ? sst(-1.2, 0.8, M.ground(x, y) + 1.1) : 1;
    const thick =
      R.t * (0.05 + 0.1 * L.cap * lerp(0.45, 1, sky)) * (1 + 0.5 * sin(x * 1.3) * sin(x * 0.47 + 2));
    const hang =
      R.t * L.cap * lerp(0.4, 1, sky) * (0.17 + 0.13 * sin(x * 2.9) * sin(x * 1.1 + 1) + 0.08 * sin(x * 7.3));
    const dim = lerp(0.62, 1, sky);
    const at3 = (n) => [side.pos[R.s[n] * 3], side.pos[R.s[n] * 3 + 1], side.pos[R.s[n] * 3 + 2]];
    c.copy(topC).multiplyScalar(dim * (0.93 + 0.09 * sin(x * 3.1)));
    const f = at3(1);
    r.push(put(top, x, y - hang, FRONT + 0.015, 0, 0.15, 0.98, c));
    r.push(put(top, x, y + thick * 0.35, FRONT + 0.05, 0, 0.6, 0.8, c));
    r.push(put(top, f[0], f[1] + thick, FRONT - 0.3, 0, 0.98, 0.2, c));
    for (let n = 2; n < zs.length; n++) {
      const p = at3(n);
      c.multiplyScalar(n > 2 ? 0.9 : 1);
      r.push(put(top, p[0], p[1] + thick, p[2], side.nor[R.s[n] * 3], 1, 0, c));
    }
    tj.set(k, r);
    return r;
  };
  for (const [ax, ay, bx, by, A, B] of tops) {
    const a = lay(ax, ay, A);
    const b = lay(bx, by, B);
    for (let n = 0; n < a.length - 1; n++) top.idx.push(a[n], b[n + 1], b[n], a[n], a[n + 1], b[n + 1]);
  }
  const geo = (o) => {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    q.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
    q.setIndex(new THREE.Uint32BufferAttribute(o.idx, 1));
    return q;
  };
  return { front: geo(front), side: geo(side), top: geo(top), lines, joint, side0: side };
}

/** The cliff behind everything (and behind every cave), lumpy, up to where the sky begins. */
function backWall(M, L) {
  const step = 1;
  const x0 = -30;
  const x1 = M.w + 30;
  const nx = (x1 - x0) / step;
  const top = M.land ? 1 : 0;
  const ny = 46;
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  const c = new THREE.Color();
  const bands = L.bands.map((b) => C(b));
  const wall = C(L.wall);
  const deep = C(L.deep);
  const topC = C(L.top);
  const far = C(M.look === 'mine' ? '#6b5a4c' : L.fog[0]).multiplyScalar(0.55);
  const hill = (x) =>
    top ? M.cliff(clamp(x, 0, M.w)) + sin(x * 0.31) * 1.5 + sin(x * 0.83 + 1) * 0.7 : M.top + 14;
  const z = (x, y) =>
    BACK -
    0.35 -
    0.9 * (0.5 + 0.5 * sin(x * 0.42 + sin(y * 0.3) * 1.4)) -
    0.55 * sin(x * 1.1 + y * 0.6) * sin(y * 0.9 - x * 0.3) -
    0.22 * sin(x * 2.7 + y * 1.9);
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step;
      const h = hill(x);
      const y = -12 + ((h + 12) * j) / ny;
      const e = 0.3;
      const zz = z(x, y) - (j === ny ? 3 : 0) - (top ? sst(h - 5, h, y) * 2.6 : 0);
      pos.push(x, y, zz);
      const dx = (z(x + e, y) - z(x - e, y)) / (2 * e);
      const dy = (z(x, y + e) - z(x, y - e)) / (2 * e) - (top ? sst(h - 5, h, y) * 0.35 : 0);
      // (gentler than it is: the picture is laid on from the front wherever a face looks mostly at us)
      const l = hypot(dx * 0.6, dy * 0.6, 1);
      nor.push((-dx * 0.6) / l, (-dy * 0.6) / l, 1 / l);
      uv.push(x, y);
      const s = y * 0.62 + sin(x * 0.11) * 1.1 + 40;
      const k = floor(s);
      c.copy(bands[((k % 4) + 4) % 4]).lerp(wall, 0.8);
      // under the ground it is dark; out in the open the daylight reaches it
      const under = M.land ? sst(1.5, -2.5, M.ground(clamp(x, 0, M.w), y)) : 0.62;
      c.lerp(far, 0.3)
        .lerp(deep, under * 0.5)
        .multiplyScalar(L.back ?? 0.6); // further away: darker and duller
      if (top && j > ny - 2) c.lerp(topC, 0.8);
      col.push(c.r, c.g, c.b);
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Hills one behind the other, paler the farther they are. */
function farHills(M, L, look) {
  const g = new THREE.Group();
  const fog = C(L.fog[0]);
  const base = C(L.rock).lerp(C(L.top), look === 'forest' ? 0.75 : look === 'snow' ? 0.7 : 0.25);
  const rows = look === 'desert' ? [[-26, 16, 1], [-52, 24, 2], [-92, 34, 3]] : [[-24, 15, 1], [-46, 24, 2], [-86, 38, 3]]; // prettier-ignore
  for (const [z, h, n] of rows) {
    const x0 = -110 - n * 60;
    const x1 = M.w + 110 + n * 60;
    const N = 220;
    const pos = [];
    const nor = [];
    const col = [];
    const idx = [];
    const r = rng(n * 77 + M.i * 13);
    const ph = Array.from({ length: 6 }, () => r() * 9);
    const H = (x) => {
      if (look === 'desert') {
        // mesas: flat tops, steep sides
        let y = 4;
        for (let k = 0; k < 3; k++) {
          const s = sin(x * (0.021 + k * 0.013) + ph[k]) + 0.4 * sin(x * (0.06 + k * 0.02) + ph[k + 3]);
          y = max(y, h * (0.55 + k * 0.2) * sst(0.35, 0.62, s) + 3);
        }
        return y + sin(x * 0.7 + ph[1]) * 0.35;
      }
      const s =
        abs(sin(x * 0.026 + ph[0])) * 0.62 +
        abs(sin(x * 0.061 + ph[1])) * 0.28 +
        abs(sin(x * 0.15 + ph[2])) * 0.1;
      return (
        5 + h * s + (look === 'forest' ? abs(sin(x * 1.9)) * 1.5 + abs(sin(x * 3.1 + 1)) : sin(x * 0.9) * 0.5)
      );
    };
    const c = new THREE.Color();
    const haze = look === 'desert' ? [0, 0.12, 0.3, 0.5][n] : [0, 0.34, 0.56, 0.74][n];
    for (let i = 0; i <= N; i++) {
      const x = lerp(x0, x1, i / N);
      const y = H(x);
      const s = clamp((H(x + 1) - H(x - 1)) * 0.5, -1.4, 1.4);
      for (let q = 0; q < 6; q++) {
        const t = q / 5;
        const yy = lerp(-14, y, t);
        pos.push(x, yy, z - t * 7);
        const l = hypot(s, 0.6, 1);
        nor.push(-s / l, 0.6 / l, 1 / l);
        c.copy(base);
        if (look === 'snow') c.lerp(C('#ffffff'), sst(0.35, 0.95, t));
        if (look === 'desert')
          c.multiplyScalar(0.46 + 0.1 * sin(yy * 1.7 + sin(x * 0.1)) + 0.05 * sin(yy * 4.1));
        c.lerp(fog, haze + (1 - t) * 0.18);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < N; i++)
      for (let q = 0; q < 5; q++) {
        const a = i * 6 + q;
        idx.push(a, a + 6, a + 7, a, a + 7, a + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
    m.frustumCulled = false;
    g.add(m);
  }
  return g;
}

/* ---------------- things that stand about ---------------- */
const WOOD = () => vm('planks', { macro: 0.16, tile: 1.1 });
const BEAM = () => vm('wood', { macro: 0.18 });
const IRON = () => vm('steel', { rough: 0.55, metal: 0.55 });
const RUST = () => vm('rust', { macro: 0.25 });

function ledge(b, p, M, r) {
  const W = WOOD();
  const B = BEAM();
  const n = Math.round((p.l * 2) / 0.34);
  const w = (p.l * 2) / n;
  const shades = ['#a67c50', '#94693f', '#b58a5c', '#87603b'];
  // boards across, each cut a little differently, on two beams
  for (let i = 0; i < n; i++) {
    const x = p.x - p.l + (i + 0.5) * w;
    b.box(W, x, p.y - 0.045, -0.95 + (r() - 0.5) * 0.12, w - 0.02, 0.075 + r() * 0.02, 2.9 + r() * 0.24, shades[floor(r() * 4)]); // prettier-ignore
  }
  for (const z of [0.25, -2.1]) b.box(B, p.x, p.y - 0.17, z, p.l * 2 + 0.24, 0.16, 0.16, '#7a5636');
  // what holds it up: posts down to the floor if that is near, or braces into the cliff
  const f = M.floor(p.x, p.y - 0.5);
  const near = p.y - f;
  for (const s of [-1, 1]) {
    const x = p.x + s * (p.l - 0.25);
    const fy = M.floor(x, p.y - 0.4);
    if (near < 6 && p.y - fy < 7) {
      for (const z of [-2.1]) {
        b.box(B, x, (p.y + fy) / 2 - 0.1, z, 0.17, p.y - fy, 0.17, '#6e4d31');
        b.bar(B, [x - s * 0.9, p.y - 0.2, z], [x, p.y - 1.1, z], 0.055, '#6e4d31', 5);
      }
    } else {
      b.bar(B, [x, p.y - 0.2, 0.1], [x, p.y - 1.9, BACK - 0.5], 0.075, '#6e4d31', 6);
      b.box(B, x, p.y - 0.17, -2.6, 0.15, 0.15, 5.4, '#7a5636');
    }
  }
}
function lampPost(b, x, y, z, glow = '#ffb65c') {
  const B = BEAM();
  const I = IRON();
  b.box(B, x, y + 1.2, z, 0.14, 2.4, 0.14, '#5f452f');
  b.box(B, x + 0.28, y + 2.3, z, 0.7, 0.1, 0.1, '#5f452f');
  b.bar(I, [x + 0.52, y + 2.26, z], [x + 0.52, y + 2.08, z], 0.012, '#222222', 4);
  b.cyl(I, x + 0.52, y + 2.05, z, 0.12, 0.03, 0.1, '#2a2725', 8);
  b.cyl(REAL.glowMat(2.6), x + 0.52, y + 1.9, z, 0.07, 0.085, 0.2, glow, 8);
  b.cyl(I, x + 0.52, y + 1.78, z, 0.115, 0.1, 0.05, '#2a2725', 8);
  return [x + 0.52, y + 1.9, z];
}
const RIBS = () =>
  REAL.shape('cactus', () => {
    // a ribbed column with a round top, one unit high and wide
    const g = new THREE.CylinderGeometry(1, 0.86, 1, 60, 14, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.5;
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const top = y > 0.86 ? Math.sqrt(max(0.0004, 1 - ((y - 0.86) / 0.14) ** 2)) : 1;
      const k = (0.9 + 0.1 * Math.pow(abs(cos(a * 6)), 0.7) + 0.02 * sin(y * 9)) * top;
      p.setXYZ(i, cos(a) * k, y, sin(a) * k);
    }
    g.computeVertexNormals();
    return g;
  });
const SPINES = () =>
  REAL.shape('spines', () => {
    // tufts of thorns down every rib
    const pos = [];
    const nor = [];
    for (let r = 0; r < 12; r++)
      for (let n = 0; n < 15; n++) {
        const a = (r * PI) / 6;
        const y = 0.05 + n * 0.058;
        for (let q = -1; q <= 1; q++) {
          const b = a + q * 0.16;
          const [cx, cz] = [cos(a), sin(a)];
          pos.push(
            cx * 0.98,
            y - 0.004,
            cz * 0.98,
            cx * 0.98,
            y + 0.004,
            cz * 0.98,
            cos(b) * 1.3,
            y + 0.012 + q * 0.006,
            sin(b) * 1.3,
          );
          for (let k = 0; k < 3; k++) nor.push(cx, 0.4, cz);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
    return g;
  });
function cactus(b, x, y, z, s, r) {
  const m = vm('leaf', { rough: 0.7 });
  const t = vm('plain', { rough: 0.6, side: 2 });
  const piece = (px, py, rad, h, rz = 0) => {
    const at = new THREE.Vector3(rad, h, rad);
    const c = ['#6f9a58', '#7ba363', '#648f52'][floor(r() * 3)];
    b.geo(m, RIBS(), c, px, py, z, r() * 0.5, 0, rz, at);
    b.geo(t, SPINES(), '#f0e6c0', px, py, z, 0, 0, rz, at);
  };
  const h = 2.6 * s;
  piece(x, y - 0.1, 0.25 * s, h);
  for (const q of [-1, 1]) {
    if (r() < 0.22) continue;
    const at = y + h * (0.32 + r() * 0.2);
    const out = (0.55 + r() * 0.12) * s;
    piece(x + q * 0.14 * s, at, 0.13 * s, out, -q * 1.45);
    b.ball(m, x + q * (out + 0.1 * s), at + 0.06 * s, z, 0.15 * s, '#6f9a58', 14);
    piece(x + q * (out + 0.1 * s), at + 0.02, 0.15 * s, (0.8 + r() * 0.6) * s);
  }
}
function wagon(b, x, y, z, col) {
  const W = WOOD();
  const B = BEAM();
  const I = IRON();
  b.at(x, y, z);
  b.box(W, 0, 1.02, 0, 3.3, 0.1, 1.5, '#8f6a43');
  for (const s of [-1, 1]) b.box(W, 0, 1.36, s * 0.75, 3.3, 0.6, 0.07, '#9b7449');
  for (const s of [-1, 1]) b.box(W, s * 1.65, 1.36, 0, 0.07, 0.6, 1.5, '#8b6640');
  for (const X of [-1.05, 1.05])
    for (const Z of [-0.92, 0.92]) {
      const R = 0.62;
      b.geo(
        B,
        REAL.shape('tyreW', () => new THREE.TorusGeometry(0.62, 0.05, 8, 26)),
        '#6a4a2e',
        X,
        R,
        Z,
      );
      b.geo(
        I,
        REAL.shape('tyreI', () => new THREE.TorusGeometry(0.665, 0.02, 6, 26)),
        '#4a4644',
        X,
        R,
        Z,
      );
      b.cyl(B, X, R, Z, 0.1, 0.1, 0.2, '#5d4129', 10, PI / 2);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * PI * 2;
        b.bar(B, [X, R, Z], [X + cos(a) * 0.6, R + sin(a) * 0.6, Z], 0.02, '#76532f', 5);
      }
    }
  // the canvas on its hoops, in the posse's colour
  const cloth = REAL.mat('fabric', { vc: true, side: true, macro: 0.12 });
  const N = 12;
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < N; k++) {
      const P = (u, v) => {
        const a = (v / N) * PI;
        const sag = 1 - 0.05 * sin((u / 6) * PI * 6) ** 2;
        return [lerp(-1.7, 1.7, u / 6), 1.6 + sin(a) * 1.05 * sag, cos(a) * 0.8 * sag];
      };
      b.quad(cloth, P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), col);
    }
  b.bar(B, [1.7, 0.8, 0], [3.1, 0.35, 0], 0.05, '#6a4a2e');
  b.pop();
}
function flag(b, x, y, z, col) {
  b.cyl(BEAM(), x, y + 1.9, z, 0.05, 0.035, 3.8, '#77583a', 8);
  const cloth = REAL.mat('fabric', { vc: true, side: true, macro: 0.1 });
  for (let i = 0; i < 8; i++) {
    const w = (k) => [x + 0.05 + (k / 8) * 1.35, sin(k * 0.9) * 0.09, z + sin(k * 0.8) * 0.13 * (k / 8)];
    const [p, q] = [w(i), w(i + 1)];
    b.quad(cloth, [p[0], y + 2.95 + p[1], p[2]], [q[0], y + 2.95 + q[1], q[2]], [q[0], y + 3.7 + q[1], q[2]], [p[0], y + 3.7 + p[1], p[2]], col); // prettier-ignore
  }
}
function mineCart(b, x, y, z, ore) {
  const R = RUST();
  const I = IRON();
  b.at(x, y, z);
  for (const s of [-1, 1]) {
    b.quad(
      R,
      [-0.75, 0.42, s * 0.42],
      [0.75, 0.42, s * 0.42],
      [0.95, 1.12, s * 0.55],
      [-0.95, 1.12, s * 0.55],
      '#a0705a',
    );
    b.quad(
      R,
      [0.75, 0.42, s * 0.42],
      [-0.75, 0.42, s * 0.42],
      [-0.95, 1.12, s * 0.55],
      [0.95, 1.12, s * 0.55],
      '#8a5f4c',
    );
    b.box(I, 0, 1.13, s * 0.56, 1.98, 0.06, 0.06, '#55504c');
  }
  for (const s of [-1, 1]) {
    b.quad(
      R,
      [s * 0.75, 0.42, -0.42 * s],
      [s * 0.75, 0.42, 0.42 * s],
      [s * 0.95, 1.12, 0.55 * s],
      [s * 0.95, 1.12, -0.55 * s],
      '#96684f',
    );
    b.box(I, s * 0.96, 1.13, 0, 0.06, 0.06, 1.16, '#55504c');
  }
  b.box(I, 0, 0.36, 0, 1.5, 0.12, 0.7, '#3d3936');
  for (const X of [-0.5, 0.5])
    for (const Z of [-0.42, 0.42]) b.cyl(I, X, 0.2, Z, 0.2, 0.2, 0.08, '#5a5450', 14, PI / 2);
  for (let i = 0; i < 7; i++) b.geo(vm('rock', { macro: 0.2 }), REAL.rock(i + 2, 8), ore, -0.6 + i * 0.2, 0.86 + (i % 3) * 0.06, ((i % 2) - 0.5) * 0.4, i, 0, 0, 0.36); // prettier-ignore
  b.pop();
}
function rails(b, M, x0, x1, z) {
  // track that follows the floor
  const I = IRON();
  let last = null;
  for (let x = x0; x <= x1; x += 0.8) {
    const y = M.floor(x, M.floor(x0, 9) + 3) + 0.06;
    if (last && abs(y - last[1]) < 0.7)
      for (const s of [-0.36, 0.36])
        b.bar(I, [last[0], last[1] + 0.07, z + s], [x, y + 0.07, z + s], 0.032, '#8b8078', 4);
    b.box(BEAM(), x, y, z, 0.18, 0.09, 1.2, '#5b422c');
    last = [x, y];
  }
}
function barrel(b, x, y, z, c = '#8a6038', lie = false) {
  const g = REAL.shape('cask', () => {
    const p = [];
    for (let i = 0; i <= 10; i++) p.push(new THREE.Vector2(0.29 + 0.07 * sin((i / 10) * PI), i / 10 - 0.5));
    return new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.47),
        new THREE.Vector2(0.27, -0.47),
        ...p,
        new THREE.Vector2(0.27, 0.47),
        new THREE.Vector2(0.001, 0.47),
      ],
      18,
    );
  });
  b.at(x, y + (lie ? 0.35 : 0.5), z, 0, 0, lie ? PI / 2 : 0);
  b.geo(BEAM(), g, c);
  for (const h of [-0.33, -0.16, 0.16, 0.33]) b.geo(IRON(), REAL.shape('hoop', () => new THREE.TorusGeometry(1, 0.045, 5, 20)), '#4b4744', 0, h, 0, 0, PI / 2, 0, new THREE.Vector3(0.355 - abs(h) * 0.12, 0.355 - abs(h) * 0.12, 0.5)); // prettier-ignore
  b.pop();
}
function crystals(b, x, y, z, r, c) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, emissive: C(c), emissiveIntensity: 0.28, envMapIntensity: 1.6 }); // prettier-ignore
  const M2 = (crystals.m ||= new Map());
  if (!M2.has(c)) M2.set(c, m);
  for (let i = 0; i < 6; i++) {
    const h = 0.35 + r() * 0.8;
    b.geo(M2.get(c), REAL.shape('gem', () => new THREE.CylinderGeometry(0.02, 0.5, 1, 6, 1).translate(0, 0.5, 0)), c, x + (r() - 0.5) * 0.7, y - 0.05, z + (r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, new THREE.Vector3(0.26, h, 0.26)); // prettier-ignore
  }
}

/** Builds the scene of a map. Gives back what the game needs to run it. */
export async function buildWorld(scene, M, renderer, { colors, mode, step = async () => {} }) {
  const L = LOOKS[M.look];
  const root = new THREE.Group();
  scene.add(root);
  const r = rng(M.i * 31 + 5);
  const dome = REAL.sky(L.sky);
  scene.add(dome);
  scene.environment = REAL.env(renderer, dome, { gain: L.env, key: 'env' + M.id, panels: M.look === 'mine' ? [[-8, 6, 4, 6, 3, '#ffb15e', 2.4], [9, 4, 5, 5, 3, '#ff9c44', 2], [0, 10, -3, 9, 4, '#8f7a66', 1]] : [] }); // prettier-ignore
  scene.fog = new THREE.FogExp2(0xffffff, L.fog[1]);
  scene.fog.color.copy(C(L.fog[0]));
  const sun = REAL.sunLight({ ...L.sun, span: LOW ? 22 : 27 });
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(...L.hemi);
  scene.add(hemi);
  await step(0.1);

  const rockM = vm('rock', { macro: 0.24, tile: 3.4 });
  const wallM = vm('rock', { macro: 0.3, tile: 5.2, nrm: 0.6 });
  const topM = vm(L.floor, { macro: 0.16, matte: L.floor !== 'plain', rough: L.floor === 'plain' ? 0.62 : 1, tile: L.floor === 'plain' ? undefined : 2.2 }); // prettier-ignore
  const R = rockMesh(M, L);
  const add = (g, m, cast = true) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    o.frustumCulled = false;
    root.add(o);
    return o;
  };
  add(R.front, rockM, false);
  add(R.side, rockM);
  add(R.top, topM, false);
  add(backWall(M, L), wallM, false);
  if (M.land) root.add(farHills(M, L, M.look));
  await step(0.4);

  const b = new Batch();
  const glow = [];
  for (const p of M.plat) ledge(b, p, M, r);
  const free = (x, y) => M.at(x, y + 0.9) > 0.8;
  // where the floor is, open to the sky or in a cave: a list of places to put things
  const floors = [];
  for (let x = 2.5; x < M.w - 2.5; x += 0.5)
    for (let y = 1; y < M.h; y += 0.5)
      if (M.at(x, y) < 0 && M.at(x, y + 0.5) >= 0 && free(x, y + 0.5)) {
        const f = M.floor(x, y + 0.7);
        const slope = abs(M.floor(x + 0.6, y + 1.4) - M.floor(x - 0.6, y + 1.4));
        floors.push({ x, y: f, slope, sky: M.land ? M.ground(x, f) > -1.4 : false });
      }
  const busy = [];
  const room = (x, y, d) => {
    if (busy.some((q) => hypot(q[0] - x, q[1] - y) < d)) return false;
    busy.push([x, y]);
    return true;
  };
  for (const p of M.home) busy.push([p.x, p.y], [p.x - 2, p.y], [p.x + 2, p.y]);
  if (mode === 'gold') M.home.forEach((p, i) => (wagon(b, p.x, p.y, -2.5, colors[i]), flag(b, p.x - 1.9, p.y, -1.1, colors[i]))); // prettier-ignore
  const pickF = (test) => floors.filter(test);
  const some = (list, n, gap, put) => {
    let k = 0;
    for (let t = 0; t < 400 && k < n && list.length; t++) {
      const f = list[floor(r() * list.length)];
      if (!room(f.x, f.y, gap)) continue;
      put(f, k++);
    }
  };
  const flatF = pickF((f) => f.slope < 0.45);
  const cave = flatF.filter((f) => !f.sky);
  const open = flatF.filter((f) => f.sky);
  some(cave, M.look === 'mine' ? 17 : 9, 5, (f) => glow.push(lampPost(b, f.x, f.y, -2.6 - r() * 0.8)));
  some(flatF, 9, 3.2, (f, k) => {
    const z = -2.4 - r();
    if (k % 3 === 0) {
      REAL.props.crate(b, f.x, f.y, z, r() * 0.8, 0.8 + r() * 0.25);
      if (r() < 0.6) REAL.props.crate(b, f.x + 0.1, f.y + 0.9, z, r(), 0.6);
    } else barrel(b, f.x, f.y, z, ['#8a6038', '#7a5230', '#96693f'][k % 3], k % 3 === 2);
  });
  some(floors, 26, 1.5, (f) => b.geo(rockM, REAL.rock(1 + floor(r() * 5)), M.look === 'snow' ? '#a9b7c8' : L.rock, f.x, f.y - 0.1, -1.6 - r() * 2.8, r() * 6, 0, 0, 0.35 + r() * 0.9)); // prettier-ignore
  if (M.look === 'desert') {
    some(open, 11, 3, (f) => cactus(b, f.x, f.y, -2.4 - r() * 1.8, 0.7 + r() * 0.6, r));
    rails(b, M, 16, M.w - 16, -2.1);
    some(cave, 3, 8, (f) => mineCart(b, f.x, f.y, -2.1, '#c9a23a'));
  } else if (M.look === 'mine') {
    rails(b, M, 34.5, 49.5, -2.2);
    rails(b, M, 4.5, 19, -2.2);
    rails(b, M, M.w - 19, M.w - 4.5, -2.2);
    some(flatF, 5, 7, (f) => mineCart(b, f.x, f.y, -2.2, '#c3ccd6'));
    some(floors, 16, 3, (f) => crystals(b, f.x, f.y, -3.4 - r(), r, r() < 0.6 ? '#7fd0ff' : '#b8f0c8'));
    // props of the old galleries: posts and a beam under the roof
    some(flatF, 12, 4.4, (f) => {
      const up = M.ray(f.x, f.y + 0.6, f.x, f.y + 9) + 0.6;
      if (up > 6.2 || up < 2.6) return;
      for (const s of [-1, 1]) b.box(BEAM(), f.x + s * 1.2, f.y + up / 2, -3.4, 0.24, up, 0.24, '#5e4530');
      b.box(BEAM(), f.x, f.y + up - 0.16, -3.4, 3, 0.26, 0.28, '#6b4f37');
    });
  }
  const roof = [];
  for (let x = 3; x < M.w - 3; x += 0.5)
    for (let y = 2; y < M.h; y += 0.5) if (M.at(x, y) >= 0 && M.at(x, y + 0.5) < 0 && M.at(x, y - 1) > 0.6) roof.push([x, y + 0.5 - 0.5 * clamp(M.at(x, y + 0.5) / -0.5, 0, 1)]); // prettier-ignore
  if (M.look === 'snow') {
    // icicles under every overhang
    const ice = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, roughness: 0.06, transparent: true, opacity: 0.78, envMapIntensity: 1.5 }); // prettier-ignore
    const n = min(roof.length * 2, 420);
    const im = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.075, 1, 6).rotateX(PI).translate(0, -0.5, 0),
      ice,
      n,
    );
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const [x, y] = roof[floor(r() * roof.length)];
      const s = 0.25 + r() * r() * 1.1;
      m4.makeScale(0.6 + s * 0.7, s, 0.6 + s * 0.7).setPosition(x + r() * 0.5, y + 0.12, 0.6 - r() * 5);
      im.setMatrixAt(i, m4);
    }
    im.frustumCulled = false;
    root.add(im);
  }
  root.add(b.build());
  await step(0.62);

  /* green things */
  const trees = [];
  const rim = [];
  for (let x = -24; x < M.w + 24; x += 2.1) rim.push(x);
  if (M.look === 'forest' || M.look === 'snow') {
    for (const x of rim) trees.push({ kind: 'pine', x: x + r() * 1.6, y: M.cliff(clamp(x, 0, M.w)) - 1.2, z: BACK - 4 - r() * 5, s: 0.75 + r() * 0.5 }); // prettier-ignore
    some(open.filter((f) => f.x < M.w * 0.3 || f.x > M.w * 0.7 || M.look === 'forest'), M.look === 'forest' ? 9 : 6, 3.4, (f) => trees.push({ kind: 'pine', x: f.x, y: f.y - 0.1, z: -3.6 - r() * 1.1, s: 0.42 + r() * 0.3 })); // prettier-ignore
  }
  if (M.look === 'forest') some(open, 16, 1.8, (f) => trees.push({ kind: 'bush', x: f.x, y: f.y - 0.12, z: -2.7 - r() * 1.6, s: 0.6 + r() * 0.5 })); // prettier-ignore
  if (M.look === 'desert') some(open, 5, 6, (f) => trees.push({ kind: 'dead', x: f.x, y: f.y - 0.1, z: -3.6 - r(), s: 0.5 + r() * 0.2 })); // prettier-ignore
  if (trees.length) root.add(REAL.forest(trees, { variants: 2 }));
  if (L.tuft) {
    const spots = [];
    const src = open.length ? pickF((f) => f.sky && f.slope < 1) : [];
    const n = M.look === 'forest' ? (LOW ? 500 : 1000) : LOW ? 90 : 170;
    for (let i = 0; i < n && src.length; i++) {
      const f = src[floor(r() * src.length)];
      const x = f.x + r() * 0.5;
      const y = M.floor(x, f.y + 0.7);
      spots.push([x, y - 0.03, r() < 0.22 ? 0.45 + r() * 0.35 : -0.9 - r() * 4, 0.5 + r() * 0.75]);
    }
    if (spots.length) root.add(REAL.tufts(spots, { color: L.tuft, h: M.look === 'forest' ? 0.4 : 0.34 }));
  }
  let falls = null;
  if (M.look === 'forest') {
    falls = waterfall(M);
    root.add(falls.g);
  }
  if (glow.length) root.add(REAL.halos(glow.map(([x, y, z]) => ({ x, y, z, r: M.look === 'mine' ? 1.7 : 1.1, color: '#ffa94f', power: M.look === 'mine' ? 0.8 : 0.5 })))); // prettier-ignore
  const pool = lampPool(glow, M, L);
  if (pool) root.add(pool);
  const air = REAL.weather(L.air, { n: LOW ? 120 : M.look === 'snow' ? 520 : 260, box: 34, color: L.airC, power: M.look === 'snow' ? 1 : 0.5 }); // prettier-ignore
  scene.add(air);
  await step(0.8);
  return {
    L,
    sun,
    hemi,
    root,
    tick(dt, x, y) {
      REAL.tick(dt);
      sun.follow(x, 0, y);
      if (falls) falls.tick(dt);
    },
    dispose() {
      const keep = new Set([rockM, wallM, topM]);
      for (const o of [root, dome, sun, sun.target, hemi, air]) scene.remove(o);
      for (const g of [R.front, R.side, R.top]) g.dispose();
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose?.();
        else if (o.isMesh && !keep.has(o.material)) o.geometry.dispose();
      });
      sun.shadow.map?.dispose();
    },
  };
}
/** Warm light the lamps throw on the rock round them: soft discs added on the cliff and the cut face. */
function lampPool(list, M, L) {
  if (!list.length) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = [];
  for (const [x, y] of list) {
    at.push(x, y, BACK + 0.4, 4.6);
    at.push(x, y - 0.3, FRONT + 0.03, 3.4);
  }
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.instanceCount = at.length / 4;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { t: REAL.U.time, k: { value: L.lamps ? 0.36 : 0.15 } },
    vertexShader: `attribute vec4 at; varying vec2 q; varying float s; void main(){ q = position.xy; s = at.x; gl_Position = projectionMatrix * viewMatrix * vec4( at.xyz + position * at.w, 1.0 ); }`,
    fragmentShader: `varying vec2 q; varying float s; uniform float t, k; void main(){ float d = 1.0 - min( 1.0, length( q ) ); float f = 0.92 + 0.08 * sin( t * 9.0 + s * 7.0 ) * sin( t * 5.3 + s ); gl_FragColor = vec4( vec3( 1.0, 0.56, 0.22 ) * d * d * k * f, 1.0 ); }`,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 3;
  return o;
}
/** Water coming down the cliff on both sides of the sawmill. */
function waterfall(M) {
  const g = new THREE.Group();
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: REAL.U.time },
    vertexShader: `varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `varying vec2 q; uniform float t;
float h( vec2 p ){ return fract( sin( dot( p, vec2( 12.7, 78.2 ) ) ) * 43758.5 ); }
float n( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
void main(){ float y = q.y * 9.0 + t * 2.6; float s = n( vec2( q.x * 26.0, y * 0.5 ) ) * 0.6 + n( vec2( q.x * 60.0, y ) ) * 0.4;
 float e = smoothstep( 0.0, 0.14, q.x ) * smoothstep( 1.0, 0.86, q.x ); vec3 c = mix( vec3( 0.36, 0.52, 0.56 ), vec3( 0.95, 0.99, 1.0 ), smoothstep( 0.3, 0.8, s ) );
 gl_FragColor = vec4( c, e * ( 0.55 + 0.45 * s ) * smoothstep( 0.0, 0.08, q.y ) ); }`,
  });
  for (const x of [M.w / 2 - 14, M.w / 2 + 13]) {
    const top = M.cliff(x) + 0.6;
    const low = M.land(x) - 1.5;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, top - low, 6, 1), m);
    p.position.set(x, (top + low) / 2, BACK + 0.7);
    g.add(p);
  }
  return { g, tick() {} };
}
