// Rocks and frozen falls. Every rock is layered like the real thing: beds of stone of different thickness, each set
// back or standing out a little, split by upright cracks, with snow lying in pillows on whatever faces up.
import { makeNoise, clamp, sm } from '../public/js/noise.js';
import { box, ball, mesh, openness, pack, smin, squeeze, tidy, parallel, len3 } from './lib.mjs';

/** The shapes. Each is about 1 across; `kind` says what the game uses it for. */
export const ROCKS = [
  { kind: 'stone', seed: 1, bed: 0.17, half: [0.42, 0.3, 0.36] },
  { kind: 'stone', seed: 2, bed: 0.13, half: [0.5, 0.22, 0.34] },
  { kind: 'stone', seed: 3, bed: 0.2, half: [0.34, 0.36, 0.38] },
  { kind: 'crag', seed: 4, bed: 0.1, half: [0.42, 0.5, 0.36], heap: 3 },
  { kind: 'crag', seed: 5, bed: 0.085, half: [0.46, 0.38, 0.4], heap: 4 },
  { kind: 'crag', seed: 6, bed: 0.11, half: [0.33, 0.62, 0.32], heap: 2 },
  { kind: 'wall', seed: 7, bed: 0.062, half: [0.62, 0.6, 0.25], heap: 4 },
  { kind: 'wall', seed: 8, bed: 0.055, half: [0.58, 0.74, 0.24], heap: 5 },
  { kind: 'wall', seed: 9, bed: 0.07, half: [0.7, 0.5, 0.27], heap: 5 },
];

export function rockShape(def) {
  const N = makeNoise(def.seed * 13 + 1);
  const [hx, hy, hz] = def.half;
  const lumps = [];
  for (let i = 0; i < (def.heap || 0); i++) {
    const a = N.n2(i * 3.7, 0.5) * 1.1;
    lumps.push([
      a * hx * 1.1,
      -hy * (0.25 + 0.4 * Math.abs(N.n2(i * 2.3, 4.5))),
      hz * (0.55 + 0.5 * Math.abs(N.n2(i * 1.9, 8.5))) * (def.kind === 'wall' ? 1 : i % 2 ? 1 : -1),
      hx * (0.36 + 0.2 * N.n2(i, 2.2)),
      hy * (0.42 + 0.24 * N.n2(i, 6.2)),
      hz * (0.55 + 0.2 * N.n2(i, 9.2)),
    ]);
  }
  const bed = def.bed;
  // the beds: where each starts and how far it stands out
  const layer = (v) => {
    const i = Math.floor(v);
    const f = v - i;
    const cut = 0.5 + 0.36 * N.n2(i * 7.31, 3.1);
    // some beds are split once more
    const two = f > cut && N.n2(i * 3.17, 9.4) > -0.15;
    const id = i * 2 + (two ? 1 : 0);
    const g = N.n2(i * 3.17, 9.4) > -0.15 ? Math.min(Math.abs(f - cut), f, 1 - f) : Math.min(f, 1 - f);
    return [id, g * bed];
  };
  const solid = (x, y, z, fine) => {
    const wx = x + 0.07 * N.n3(x * 2.2, y * 2.2, z * 2.2 + 5);
    const wz = z + 0.07 * N.n3(x * 2.2 + 9, y * 2.2, z * 2.2);
    let d = Math.max(
      box(wx, y, wz, hx, hy, hz, 0.11),
      ball(wx, y, wz, hx * 1.28, hy * 1.22, hz * 1.34) * 0.9,
    );
    for (const l of lumps) d = smin(d, box(wx - l[0], y - l[1], wz - l[2], l[3], l[4], l[5], 0.08), 0.05);
    d += 0.055 * N.fbm3(x * 2.6, y * 1.7, z * 2.6, 3);
    if (!fine) return d;
    // beds tilt and bend a little
    const v = (y + 0.13 * x + 0.05 * N.n3(x * 1.7, y * 1.1, z * 1.7)) / bed;
    const [id, gap] = layer(v);
    d += bed * 0.42 * N.n2(id * 5.13, 1.7) + bed * 0.3 * N.n3(x * 3.1 + id * 4.7, id * 2.9, z * 3.1);
    d += bed * 0.3 * Math.exp(-((gap / (bed * 0.11)) ** 2));
    // upright cracks, different in every bed: the edges of a net of cells
    const cs = 4.2;
    const cxx = wx * cs + id * 3.3;
    const czz = wz * cs + id * 7.1;
    let f1 = 9;
    let f2 = 9;
    const xi = Math.floor(cxx);
    const zi = Math.floor(czz);
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++) {
        const px = xi + a + 0.5 + 0.48 * N.n2((xi + a) * 1.37 + 0.3, (zi + b) * 1.71 + 0.7);
        const pz = zi + b + 0.5 + 0.48 * N.n2((xi + a) * 1.13 + 7.3, (zi + b) * 1.93 + 2.7);
        const q = (px - cxx) ** 2 + (pz - czz) ** 2;
        if (q < f1) {
          f2 = f1;
          f1 = q;
        } else if (q < f2) f2 = q;
      }
    const edge = Math.sqrt(f2) - Math.sqrt(f1);
    d += bed * 0.34 * Math.exp(-((edge / 0.09) ** 2)) * (0.5 + 0.5 * N.n3(x * 2, y * 2 + 30, z * 2));
    d += 0.013 * N.fbm3(x * 11, y * 15, z * 11, 3) + 0.006 * N.n3(x * 34, y * 42, z * 34);
    return d;
  };
  // snow: the rock's top moved up and drawn in, so that it lies on what faces the sky and rounds off at the edges
  const deep = def.kind === 'wall' ? 0.062 : def.kind === 'crag' ? 0.078 : 0.11;
  const snow = (x, y, z) => {
    const t = deep * (0.75 + 0.7 * N.n3(x * 2.7 + 3, y * 2.7, z * 2.7));
    const q = 0.5 * (solid(x, y - t, z, true) + solid(x, y - t * 0.55, z, true));
    return q + 0.52 * deep + 0.012 * N.n3(x * 7, y * 7, z * 7);
  };
  return { solid: (x, y, z) => solid(x, y, z, true), snow };
}

/** Frozen falls: hundreds of icicles and curtains grown into each other. */
export function fallShape(seed) {
  const N = makeNoise(seed * 17 + 3);
  const cols = [];
  for (let i = 0; i < 74; i++) {
    const u = N.n2(i * 1.91, 0.3) * 0.62;
    const topY = 0.5 - 0.5 * Math.abs(N.n2(i * 2.3, 5.5)) ** 1.5;
    const long = 0.35 + 0.85 * Math.abs(N.n2(i * 1.3, 11.5));
    cols.push([
      u,
      topY,
      Math.max(-0.56, topY - long),
      0.03 + 0.05 * Math.abs(N.n2(i * 3.1, 7.7)),
      0.05 + 0.1 * Math.abs(N.n2(i * 0.9, 17.7)),
    ]);
  }
  return (x, y, z) => {
    // the frozen body behind, bulging out in steps on the way down
    const step = 0.05 * Math.sin(y * 9 + 2.5 * N.n2(x * 2.4, 1.5)) + 0.1 * (0.5 - y);
    const edge = 0.5 + 0.12 * N.n2(y * 2.1, 3.3) - 0.1 * y;
    let d = box(x, y + 0.05, z + 0.12, edge, 0.56, 0.16 + step, 0.1);
    d += 0.05 * N.n3(x * 5, y * 1.2, z * 5);
    for (const c of cols) {
      const yy = clamp(y, c[2], c[1]);
      const t = (c[1] - yy) / (c[1] - c[2]);
      // thick at the top, a drip at the end; bent by the wind
      const r = c[3] * (1.25 - 0.95 * t) * (1 + 0.32 * N.n2(yy * 13, c[0] * 40));
      const px = c[0] + 0.025 * N.n2(yy * 3, c[0] * 9);
      const pz = c[4] + step * 0.9 - 0.02 * t;
      d = smin(d, len3(x - px, (y - yy) * 0.8, z - pz) - r, 0.02);
    }
    d += 0.0075 * Math.sin(x * 95 + 5 * N.n2(x * 6, y * 2.5)) * (0.5 + 0.5 * N.n2(x * 5, y * 3));
    return d + 0.005 * N.n3(x * 30, y * 8, z * 30);
  };
}

const LODS = { stone: [0.036, 0.075, 0.14], crag: [0.027, 0.055, 0.105], wall: [0.0235, 0.046, 0.09] };
/** One job: rock j or fall j at one level of detail; the result goes through `put` as a flat list. */
export function job(j, { jobs }, put) {
  const { what, i, cell } = jobs[j];
  let m;
  let look;
  if (what === 'rock') {
    const def = ROCKS[i];
    const s = rockShape(def);
    const f = (x, y, z) => Math.min(s.solid(x, y, z), s.snow(x, y, z));
    const [hx, hy, hz] = def.half;
    const r = def.heap ? 1.75 : 1.4;
    const deep = def.kind === 'wall' ? 1.6 : r;
    m = mesh(f, [-hx * r, -hy * 1.02, -hz * r * 1.3], [hx * r, hy * r, hz * deep * 1.35], cell);
    look = (x, y, z, nx, ny, nz) => [
      sm(-0.004, 0.004, s.solid(x, y, z) - s.snow(x, y, z)),
      openness(f, x, y, z, nx, ny, nz, 0.16),
    ];
  } else {
    const f = fallShape(i + 1);
    m = mesh(f, [-0.78, -0.64, -0.36], [0.78, 0.66, 0.44], cell);
    look = (x, y, z, nx, ny, nz) => [sm(0.62, 0.86, ny), openness(f, x, y, z, nx, ny, nz, 0.1)];
  }
  const n = m.pos.length / 3;
  const l = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) {
    const a = look(
      m.pos[k * 3],
      m.pos[k * 3 + 1],
      m.pos[k * 3 + 2],
      m.nor[k * 3],
      m.nor[k * 3 + 1],
      m.nor[k * 3 + 2],
    );
    l[k * 2] = a[0];
    l[k * 2 + 1] = a[1];
  }
  const t = tidy(m, { look: [l, 2] });
  const c = t.pos.length / 3;
  let o = 0;
  put(o++, c);
  put(o++, t.idx.length);
  for (let k = 0; k < c * 3; k++) put(o++, t.pos[k]);
  for (let k = 0; k < c * 3; k++) put(o++, t.nor[k]);
  for (let k = 0; k < c * 2; k++) put(o++, t.look[k]);
  for (let k = 0; k < t.idx.length; k++) put(o++, t.idx[k]);
}

export async function bakeRocks() {
  const jobs = [];
  ROCKS.forEach((d, i) => LODS[d.kind].forEach((cell, l) => jobs.push({ what: 'rock', i, l, cell })));
  for (let i = 0; i < 3; i++) [0.019, 0.036].forEach((cell, l) => jobs.push({ what: 'fall', i, l, cell }));
  // (big ones first, so that no core is left with one at the end)
  jobs.sort((a, b) => a.cell - b.cell);
  const per = 1200000;
  const out = await parallel(import.meta.url, 'job', jobs.length, per, { jobs });
  const items = [];
  jobs.forEach((q, j) => {
    const a = out.subarray(j * per);
    const [n, ni] = a;
    let o = 2;
    const { q: pos, lo, hi } = squeeze(a.slice(o, (o += n * 3)));
    const nl = new Int8Array(n * 4);
    const nor = a.slice(o, (o += n * 3));
    const look = a.slice(o, (o += n * 2));
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) nl[k * 4 + c] = Math.round(nor[k * 3 + c] * 127);
      nl[k * 4 + 3] = Math.round(look[k * 2] * 127);
    }
    const ao = Uint8Array.from({ length: n }, (_, k) => clamp(look[k * 2 + 1]) * 255);
    const idx = (n > 65535 ? Uint32Array : Uint16Array).from(a.slice(o, o + ni));
    const id = `${q.what}${q.i}.${q.l}`;
    const kind = q.what === 'rock' ? ROCKS[q.i].kind : 'fall';
    console.log(id, kind, n, 'corners', ni / 3, 'triangles');
    items.push(
      [`${id}.pos`, pos, { lo, hi, kind, step: 3 }],
      [`${id}.nor`, nl, { step: 4 }],
      [`${id}.ao`, ao, { step: 1 }],
      [`${id}.idx`, idx, { step: 1 }],
    );
  });
  pack('rocks.bin', items);
}
