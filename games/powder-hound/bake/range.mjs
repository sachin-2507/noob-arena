// The far mountains and the clouds over them, as pictures of light rather than of colour: how much sun and how much
// sky each spot gets, how snowy and how far off it is. The game adds the colours of the hour (see sky.js).
import { makeNoise, clamp, lerp, rng, sm } from '../public/js/noise.js';
import { parallel, picture } from './lib.mjs';

const RAD = Math.PI / 180;
/** The picture spans -90..90 degrees across; `lo`..`hi` degrees up. */
export const RANGE = { w: 4096, h: 800, lo: -10, hi: 25 };
export const CLOUD = { w: 2048, h: 640, lo: -2, hi: 58 };
const GRID = { x0: -17000, z0: 1500, step: 8, nx: 4250, nz: 2100 };
// where the light on the range comes from (more from the side than the sun you see, so that the flanks show)
const SUN = (() => {
  const [a, e] = [-119 * RAD, 27 * RAD];
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
})();
// degrees right, kilometres off, metres high, kilometres wide
const PEAKS = [
  [-14, 8.2, 2820, 2.5],
  [-18.6, 8.5, 2050, 1.7],
  [-9.6, 8.7, 1720, 1.5],
  [4.4, 8.6, 2230, 1.25],
  [9.4, 8.4, 2260, 1.7],
  [13.4, 8.6, 1850, 1.4],
  [18.6, 8.7, 1780, 1.6],
  [22.6, 8.9, 1330, 1.5],
  [27.5, 9.4, 900, 2],
  [-27, 11.5, 1750, 2.1],
  [-33, 11, 2050, 2.3],
  [-40, 10.4, 1700, 2.4],
  [-50, 7, 2050, 2.6],
  [-61, 6.4, 2150, 2.8],
  [-76, 7, 1800, 3],
  [-89, 7.5, 1700, 3],
  [36, 14.5, 1150, 3.4],
  [44, 13, 1500, 3],
  [53, 12, 1350, 3],
  [63, 9.5, 1650, 3],
  [75, 8, 1800, 3],
  [89, 7.5, 1700, 3],
].map(([a, d, h, r]) => [Math.sin(a * RAD) * d * 1000, Math.cos(a * RAD) * d * 1000, h, r * 1000]);

const N = makeNoise(4242);
function land(x, z) {
  const wx = x + 260 * N.fbm2(x / 1500, z / 1500, 3) + 60 * N.n2(x / 330, z / 330);
  const wz = z + 260 * N.fbm2(x / 1500 + 31, z / 1500, 3) + 60 * N.n2(x / 330 + 9, z / 330);
  // the bodies of the mountains: steep cones that lean on each other
  let e = 0;
  for (const [px, pz, h, r] of PEAKS) {
    const d = Math.hypot(wx - px, wz - pz) / r;
    if (d > 2.2) continue;
    const v = h * (0.58 * Math.max(0, 1 - d) ** 1.5 + 0.42 * Math.max(0, 1 - d / 2.2) ** 1.35);
    const k = 420;
    const q = Math.max(k - Math.abs(e - v), 0) / k;
    e = Math.max(e, v) + q * q * k * 0.25;
  }
  // one long wall carries the peaks, lower towards the right
  {
    const [ax, az, bx, bz] = [-4300, 8300, 5200, 9900];
    const t = clamp(((wx - ax) * (bx - ax) + (wz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    const d = Math.hypot(wx - ax - (bx - ax) * t, wz - az - (bz - az) * t) / 2500;
    const v = lerp(1500, 720, t ** 0.8) * Math.max(0, 1 - d) ** 1.15;
    const q = Math.max(420 - Math.abs(e - v), 0) / 420;
    e = Math.max(e, v) + q * q * 420 * 0.25;
  }
  const up = clamp(e / 1300);
  // needles and ribs: sharp ridges, finer and finer, stronger the higher it gets
  const big = N.ridge2(wx / 1250 + 7, wz / 1250, 4, 0.5);
  const ribs = N.ridge2(wx / 330, wz / 330 + 5, 7, 0.52);
  const fine = N.fbm2(wx / 60, wz / 60, 3);
  return (
    -800 +
    e * (0.72 + 0.42 * big) +
    up * (330 * (ribs - 0.42) + 14 * fine) +
    (1 - up) * (45 * ribs + 330 * N.ridge2(wx / 3100 + 3, wz / 2300, 3, 0.42) + 3 * fine)
  );
}
export function roughRow(j, _, put) {
  for (let i = 0; i < GRID.nx / 2; i++)
    put(i, land(GRID.x0 + i * GRID.step * 2, GRID.z0 + j * GRID.step * 2));
}
/** Water and ice at work: drops run down, carry stone off where it is steep and drop it where it is flat. */
function erode(H, w, h, cell, drops) {
  const r = rng(88);
  for (let n = 0; n < drops; n++) {
    let x = 2 + r() * (w - 5);
    let y = 2 + r() * (h - 5);
    let dx = 0;
    let dy = 0;
    let load = 0;
    let v = 1;
    let water = 1;
    for (let k = 0; k < 44; k++) {
      const i = x | 0;
      const j = y | 0;
      const u = x - i;
      const t = y - j;
      const o = j * w + i;
      const [a, b, c, d] = [H[o], H[o + 1], H[o + w], H[o + w + 1]];
      const gx = (b - a) * (1 - t) + (d - c) * t;
      const gy = (c - a) * (1 - u) + (d - b) * u;
      const y0 = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + d * u * t;
      dx = dx * 0.22 - gx * 0.78;
      dy = dy * 0.22 - gy * 0.78;
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) break;
      dx /= l;
      dy /= l;
      x += dx;
      y += dy;
      if (x < 2 || y < 2 || x > w - 4 || y > h - 4) break;
      const i2 = x | 0;
      const j2 = y | 0;
      const u2 = x - i2;
      const t2 = y - j2;
      const o2 = j2 * w + i2;
      const y1 =
        H[o2] * (1 - u2) * (1 - t2) +
        H[o2 + 1] * u2 * (1 - t2) +
        H[o2 + w] * (1 - u2) * t2 +
        H[o2 + w + 1] * u2 * t2;
      const fall = y0 - y1;
      const hold = Math.max(fall / cell, 0.02) * v * water * 26;
      let m;
      if (load > hold || fall < 0) m = fall < 0 ? Math.min(load, -fall) : (load - hold) * 0.12;
      else m = -Math.min((hold - load) * 0.32, fall * 0.55);
      load -= m;
      H[o] += m * (1 - u) * (1 - t);
      H[o + 1] += m * u * (1 - t);
      H[o + w] += m * (1 - u) * t;
      H[o + w + 1] += m * u * t;
      v = Math.sqrt(Math.max(0.05, v * v * 0.8 + (fall / cell) * 1.2));
      water *= 0.975;
    }
  }
}
export function gridRow(j, { rough }, put) {
  const H = new Float32Array(rough);
  const w = GRID.nx / 2;
  const h = GRID.nz / 2;
  const at = (i, k) => H[clamp(k, 0, h - 1) * w + clamp(i, 0, w - 1)];
  const cub = (a, b, c, d, t) =>
    b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const v = j / 2;
  const k = Math.floor(v);
  for (let i = 0; i < GRID.nx; i++) {
    const u = i / 2;
    const q = Math.floor(u);
    const line = [-1, 0, 1, 2].map((e) =>
      cub(at(q - 1, k + e), at(q, k + e), at(q + 1, k + e), at(q + 2, k + e), u - q),
    );
    const y = cub(...line, v - k);
    const x = GRID.x0 + i * GRID.step;
    const z = GRID.z0 + j * GRID.step;
    const up = clamp((y + 700) / 900);
    put(i, y + up * (26 * (N.ridge2(x / 88, z / 88 + 5, 3, 0.55) - 0.4) + 7 * N.fbm2(x / 27, z / 27, 2)));
  }
}

export function rangeColumn(j, { sab }, put) {
  const H = new Float32Array(sab);
  const { x0, z0, step, nx, nz } = GRID;
  const get = (x, z) => {
    const u = clamp((x - x0) / step, 0, nx - 1.01);
    const v = clamp((z - z0) / step, 0, nz - 1.01);
    const i = u | 0;
    const k = v | 0;
    const o = k * nx + i;
    const a = H[o] + (H[o + 1] - H[o]) * (u - i);
    const b = H[o + nx] + (H[o + nx + 1] - H[o + nx]) * (u - i);
    return a + (b - a) * (v - k);
  };
  const { w, h, lo, hi } = RANGE;
  const SX = 2;
  const SY = 3;
  const sum = new Float32Array(h * 5);
  const rows = h * SY;
  for (let q = 0; q < SX; q++) {
    const az = (((j + (q + 0.5) / SX) / w) * 180 - 90) * RAD;
    const [sx, sz] = [Math.sin(az), Math.cos(az)];
    let row = 0; // counted from the bottom
    for (let r = 2600; r < 17600 && row < rows; r += 3 + r * 0.0004) {
      const x = sx * r;
      const z = sz * r;
      if (z < z0 + 40) continue;
      const y = get(x, z);
      const el = Math.atan2(y, r) / RAD;
      const top = Math.min(rows, Math.floor(((el - lo) / (hi - lo)) * rows));
      if (top <= row) continue;
      // light on this spot
      const e = 7;
      const dx = (get(x + e, z) - get(x - e, z)) / (2 * e);
      const dz = (get(x, z + e) - get(x, z - e)) / (2 * e);
      const l = Math.hypot(dx, 1, dz);
      const nl = Math.max(0, (-dx * SUN[0] + SUN[1] - dz * SUN[2]) / l);
      let lit = 1;
      for (let t = 24, k = 0; k < 46; k++, t *= 1.115) {
        const c = y + SUN[1] * t - get(x + SUN[0] * t, z + SUN[2] * t);
        lit = Math.min(lit, clamp(0.5 + c / (t * 0.09)));
        if (lit <= 0) break;
      }
      let ao = 0;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0.7, 0.7],
        [-0.7, 0.7],
        [0.7, -0.7],
        [-0.7, -0.7],
      ])
        for (const t of [45, 150])
          ao += clamp(1 - Math.max(0, (get(x + a * t, z + b * t) - y) / t) * 0.75) / 16;
      const steep = Math.hypot(dx, dz);
      const patch = 0.35 * N.fbm2(x / 95, z / 95, 3) + 0.22 * N.n2(x / 26, z / 26);
      const snow = sm(4.6, 2.1, steep + patch * 5.2);
      const fine = 0.82 + 0.36 * N.fbm2(x / 34, (y + z * 0.4) / 17, 3);
      const far = clamp((r - 2600) / 15000);
      for (let k = row; k < top; k++) {
        const o = (h - 1 - ((k / SY) | 0)) * 5;
        sum[o] += nl * lit * lerp(fine, 1, snow * 0.7);
        sum[o + 1] += ao * lerp(fine, 1, snow * 0.6);
        sum[o + 2] += snow;
        sum[o + 3] += far;
        sum[o + 4]++;
      }
      row = top;
    }
  }
  for (let k = 0; k < h; k++) {
    const c = sum[k * 5 + 4];
    for (let a = 0; a < 4; a++) put(k * 5 + a, c ? sum[k * 5 + a] / c : -1);
    put(k * 5 + 4, c / (SX * SY));
  }
}

const N3 = makeNoise(977);
const CSUN = (() => {
  const [a, e] = [-34 * RAD, 17 * RAD];
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
})();
const [LOW, HIGH] = [1500, 3100];
function cloud(x, y, z, oct) {
  // long banks across the sky, torn by the wind
  const u = x * 0.00024;
  const v = z * 0.00034;
  const bank = N3.fbm2(u * 1.3 + 0.35 * N3.n2(u * 2, v * 2) + 2.2, v * 1.6 + 4.1, 3);
  const h = (y - LOW) / (HIGH - LOW);
  const lens = 1 - Math.abs(h * 2 - 0.75) ** 2;
  const f = N3.fbm3(x * 0.0009 + 0.6 * bank, y * 0.0021, z * 0.0014, oct, 0.56);
  return clamp((bank * 1.5 + f * 1.5 + lens * 0.3 - 0.42) * 1.6) * clamp(lens * 3);
}
export function cloudRow(j, _, put) {
  const { w, h, lo, hi } = CLOUD;
  const el = (hi - ((j + 0.5) / h) * (hi - lo)) * RAD;
  const s = Math.sin(el);
  for (let i = 0; i < w; i++) {
    let a = 0;
    let lit = 0;
    let amb = 0;
    if (s > 0.012) {
      const az = (((i + 0.5) / w) * 180 - 90) * RAD;
      const d = [Math.sin(az) * Math.cos(el), s, Math.cos(az) * Math.cos(el)];
      // (the earth curves: the deck comes down to the horizon far away)
      const R = 90000;
      const hit = (alt) => -R * s + Math.sqrt(R * R * s * s + 2 * R * alt);
      const t0 = hit(LOW);
      const t1 = hit(HIGH);
      const n = 40;
      const dt = (t1 - t0) / n;
      let tr = 1;
      for (let k = 0; k < n && tr > 0.02; k++) {
        const t = t0 + (k + 0.5) * dt;
        const [x, z] = [d[0] * t, d[2] * t];
        const y = d[1] * t + (t * t) / (2 * R);
        const c = cloud(x, y, z, 5);
        if (c < 0.004) continue;
        let deep = 0;
        for (const q of [90, 260, 620])
          deep += cloud(x + CSUN[0] * q, y + CSUN[1] * q, z + CSUN[2] * q, 3) * q * 0.0021;
        const da = 1 - Math.exp(-c * Math.min(dt, 260) * 0.0062);
        lit += tr * da * (0.72 * Math.exp(-deep * 1.5) + 0.28 * Math.exp(-deep * 0.35));
        amb += tr * da * (0.35 + 0.65 * clamp((y - LOW) / (HIGH - LOW))) * (1 - 0.45 * c);
        tr *= 1 - da;
      }
      a = 1 - tr;
      if (a > 0.004) {
        lit /= a;
        amb /= a;
      } else {
        lit = 0.85;
        amb = 0.8;
      }
      a *= sm(0.012, 0.05, s);
    }
    put(i * 3, a);
    put(i * 3 + 1, lit);
    put(i * 3 + 2, amb);
  }
}

export async function bakeRange() {
  const me = import.meta.url;
  const rough = await parallel(me, 'roughRow', GRID.nz / 2, GRID.nx / 2);
  erode(rough, GRID.nx / 2, GRID.nz / 2, GRID.step * 2, 1500000);
  const grid = await parallel(me, 'gridRow', GRID.nz, GRID.nx, { rough: rough.buffer });
  const { w, h } = RANGE;
  const cols = await parallel(me, 'rangeColumn', w, h * 5, { sab: grid.buffer });
  const pic = new Float32Array(w * h * 3);
  const edge = new Float32Array(w * h);
  const far = new Float32Array((w / 2) * (h / 2));
  for (let i = 0; i < w; i++) {
    // the sky takes the values of the crest below it, so that no light edge shows round the mountains
    let last = [0.4, 0.8, 0.5, 0.5];
    for (let k = h - 1; k >= 0; k--) {
      const o = i * h * 5 + k * 5;
      const has = cols[o + 4] > 0;
      const v = has ? [cols[o], cols[o + 1], cols[o + 2], cols[o + 3]] : last;
      if (has) last = v;
      const p = k * w + i;
      for (let c = 0; c < 3; c++) pic[p * 3 + c] = v[c];
      edge[p] = cols[o + 4];
      if (!(i & 1) && !(k & 1)) far[(k >> 1) * (w / 2) + (i >> 1)] = v[3];
    }
  }
  picture('range.webp', w, h, 3, pic, 86);
  picture('range-edge.webp', w, h, 1, edge, 70);
  picture('range-far.webp', w / 2, h / 2, 1, far, 80);
}
export async function bakeClouds() {
  const { w, h } = CLOUD;
  picture('clouds.webp', w, h, 3, await parallel(import.meta.url, 'cloudRow', h, w * 3), 82);
}
