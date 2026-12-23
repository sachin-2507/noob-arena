// Tools for the bake scripts: work spread over all processor cores, a sculpting kit (solid shapes turned into
// meshes) and writers for the files the game loads. Run `node bake/all.mjs` in games/powder-hound; it needs ffmpeg.
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const OUT = join(HERE, '../public/assets');

/**
 * Fills a big array of numbers row by row on every core. `file` must export `fn(j, args, put)`, where put(k, v)
 * writes number k of row j.
 */
export async function parallel(file, fn, rows, perRow, args = {}) {
  const sab = new SharedArrayBuffer(rows * perRow * 4);
  const next = new SharedArrayBuffer(4);
  const cores = Number(process.env.CORES) || Math.max(1, availableParallelism() - 6);
  await Promise.all(
    Array.from(
      { length: cores },
      () =>
        new Promise((ok, bad) => {
          const w = new Worker(new URL('./worker.mjs', import.meta.url), {
            workerData: { file, fn, rows, perRow, args, sab, next },
          });
          w.on('error', bad);
          w.on('exit', ok);
        }),
    ),
  );
  return new Float32Array(sab);
}
/** Writes a picture (values 0..1, ch = 1, 3 or 4 per pixel) as WebP. */
export function picture(name, w, h, ch, data, quality = 86) {
  mkdirSync(OUT, { recursive: true });
  const raw = Buffer.alloc(w * h * ch);
  for (let i = 0; i < raw.length; i++) raw[i] = Math.max(0, Math.min(255, Math.round(data[i] * 255)));
  const tmp = join(OUT, `.${name}.raw`);
  writeFileSync(tmp, raw);
  const out = join(OUT, name);
  const fmt = { 1: 'gray', 3: 'rgb24', 4: 'rgba' }[ch];
  const cmd = [
    'ffmpeg',
    '-v',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    fmt,
    '-s',
    `${w}x${h}`,
    '-i',
    tmp,
  ];
  cmd.push('-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', out);
  if (existsSync('/usr/bin/distrobox-host-exec')) cmd.unshift('distrobox-host-exec');
  const r = spawnSync(cmd[0], cmd.slice(1), { encoding: 'utf8' });
  rmSync(tmp);
  if (r.status) throw new Error(r.stderr);
  console.log(`${name}  ${w}x${h}  ${(statSync(out).size / 1024) | 0} KB`);
}

/** Numbers as steps from the one `k` places before, low bytes first, then high bytes: packs far smaller. */
function steps(a, k) {
  const size = a.BYTES_PER_ELEMENT;
  const out = Buffer.alloc(a.length * size);
  for (let i = 0; i < a.length; i++) {
    const off = 32 - size * 8;
    const d = ((a[i] - (i < k ? 0 : a[i - k])) << off) >> off; // (wraps round, and wraps back when read)
    const z = ((d << 1) ^ (d >> 31)) >>> 0; // small steps up or down become small whole numbers
    for (let b = 0; b < size; b++) out[b * a.length + i] = (z >>> (8 * b)) & 255;
  }
  return out;
}

/** Writes a list of typed arrays as one packed file: a JSON head, then the numbers. Read by js/files.js. */
export function pack(name, items) {
  const head = [];
  const bufs = [];
  let at = 0;
  for (const [key, a, meta] of items) {
    const b = meta?.step ? steps(a, meta.step) : Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const pad = (4 - (b.length % 4)) % 4;
    head.push({ key, type: a.constructor.name, at, n: a.length, ...(meta || {}) });
    bufs.push(b, Buffer.alloc(pad));
    at += b.length + pad;
  }
  let h = Buffer.from(JSON.stringify(head));
  h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(h.length);
  const z = gzipSync(Buffer.concat([len, h, ...bufs]), { level: 9 });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, name), z);
  console.log(`${name}  ${(z.length / 1024) | 0} KB`);
}

/* ---------------- sculpting: a shape is a function, below 0 inside and above 0 outside ---------------- */
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);
export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
/** A rod with round ends from a to b, thick ra at a and rb at b. */
export const rod = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return len3(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
export const box = (x, y, z, hx, hy, hz, r = 0) => {
  const qx = Math.abs(x) - hx + r;
  const qy = Math.abs(y) - hy + r;
  const qz = Math.abs(z) - hz + r;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
export const ball = (x, y, z, hx, hy, hz) => {
  const k = len3(x / hx, y / hy, z / hz);
  const g = len3(x / (hx * hx), y / (hy * hy), z / (hz * hz));
  return g > 1e-9 ? (k * (k - 1)) / g : -Math.min(hx, hy, hz);
};

/**
 * Turns a shape into a mesh (surface nets: even, smooth quads). f(x, y, z) is the shape; lo and hi the box round
 * it; `cell` the size of its smallest detail. Gives { pos, nor, idx }.
 */
export function mesh(f, lo, hi, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const D = new Float32Array(nx * ny * nz);
  // coarse first: far from the skin there is nothing to look at
  const C = 4;
  const far = cell * C * 1.9;
  D.fill(NaN);
  const val = (i, j, k) => f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  for (let k = 0; k < nz; k += C)
    for (let j = 0; j < ny; j += C)
      for (let i = 0; i < nx; i += C) {
        const m = val(Math.min(i + 2, nx - 1), Math.min(j + 2, ny - 1), Math.min(k + 2, nz - 1));
        const skip = Math.abs(m) > far * 1.6;
        for (let c = k; c < Math.min(k + C, nz); c++)
          for (let b = j; b < Math.min(j + C, ny); b++)
            for (let a = i; a < Math.min(i + C, nx); a++) D[(c * ny + b) * nx + a] = skip ? m : val(a, b, c);
      }
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const c8 = new Float32Array(8);
  const E = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = (k * ny + j) * nx + i;
        let m = 0;
        for (let q = 0; q < 8; q++) {
          c8[q] = D[o + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * nx * ny];
          if (c8[q] < 0) m |= 1 << q;
        }
        if (m === 0 || m === 255) continue;
        let x = 0;
        let y = 0;
        let z = 0;
        let c = 0;
        for (const [a, b] of E) {
          if (c8[a] < 0 === c8[b] < 0) continue;
          const t = c8[a] / (c8[a] - c8[b]);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          c++;
        }
        id[o] = pos.length / 3;
        pos.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
      }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = (k * ny + j) * nx + i;
        const s = D[o] < 0;
        if (s !== D[o + 1] < 0) quad(id[o - nx - nx * ny], id[o - nx * ny], id[o], id[o - nx], !s);
        if (s !== D[o + nx] < 0) quad(id[o - 1 - nx * ny], id[o - 1], id[o], id[o - nx * ny], !s);
        if (s !== D[o + nx * ny] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], !s);
      }
  // pull every point onto the true skin and take the lie of the skin there
  const nor = new Float32Array(pos.length);
  const e = cell * 0.5;
  for (let i = 0; i < pos.length; i += 3) {
    for (let t = 0; t < 2; t++) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      let gx = f(x + e, y, z) - f(x - e, y, z);
      let gy = f(x, y + e, z) - f(x, y - e, z);
      let gz = f(x, y, z + e) - f(x, y, z - e);
      const l = len3(gx, gy, gz) || 1;
      gx /= l;
      gy /= l;
      gz /= l;
      nor[i] = gx;
      nor[i + 1] = gy;
      nor[i + 2] = gz;
      if (t) break;
      const d = Math.max(-e, Math.min(e, f(x, y, z)));
      pos[i] -= gx * d;
      pos[i + 1] -= gy * d;
      pos[i + 2] -= gz * d;
    }
  }
  return { pos: Float32Array.from(pos), nor, idx };
}

/** How open a point is to the sky and its surroundings, 0..1, felt along its normal and upwards. */
export function openness(f, x, y, z, nx, ny, nz, reach) {
  let a = 0;
  let w = 0;
  for (const [ux, uy, uz, k] of [
    [nx, ny, nz, 1],
    [nx * 0.6, ny * 0.6 + 0.6, nz * 0.6, 0.8],
    [nx * 0.7 + 0.5, ny * 0.7, nz * 0.7, 0.4],
    [nx * 0.7 - 0.5, ny * 0.7, nz * 0.7, 0.4],
    [nx * 0.7, ny * 0.7, nz * 0.7 + 0.5, 0.4],
    [nx * 0.7, ny * 0.7, nz * 0.7 - 0.5, 0.4],
  ]) {
    const l = len3(ux, uy, uz) || 1;
    for (const t of [0.12, 0.3, 0.6, 1]) {
      const d = t * reach;
      a += k * Math.max(0, Math.min(1, f(x + (ux / l) * d, y + (uy / l) * d, z + (uz / l) * d) / d + 0.12));
      w += k;
    }
  }
  return Math.min(1, a / w);
}

/** Orders the corners so that neighbours in the list are neighbours on the mesh: smaller files, faster drawing. */
export function tidy(m, extra = {}) {
  const n = m.pos.length / 3;
  const map = new Int32Array(n).fill(-1);
  let c = 0;
  const idx = m.idx.map((i) => (map[i] < 0 ? (map[i] = c++) : map[i]));
  const move = (a, k) => {
    const b = new a.constructor(c * k);
    for (let i = 0; i < n; i++) if (map[i] >= 0) for (let j = 0; j < k; j++) b[map[i] * k + j] = a[i * k + j];
    return b;
  };
  const out = { pos: move(m.pos, 3), nor: move(m.nor, 3), idx };
  for (const [key, [a, k]] of Object.entries(extra)) out[key] = move(a, k);
  return out;
}
/** Positions as whole numbers in a box: half the size on the wire. */
export function squeeze(pos) {
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < pos.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], pos[i]);
    hi[i % 3] = Math.max(hi[i % 3], pos[i]);
  }
  const q = new Uint16Array(pos.length);
  for (let i = 0; i < pos.length; i++)
    q[i] = Math.round(((pos[i] - lo[i % 3]) / (hi[i % 3] - lo[i % 3])) * 65535);
  return { q, lo, hi };
}
