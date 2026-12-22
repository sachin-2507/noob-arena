// What things are made of: every material as a small recipe that fills a tile with color and height.
// Pure (no DOM, no three.js). Most tiles are close to white, so one material can be tinted any color.
import { clamp, mulberry } from './logic.js';

/* ---------- repeating noise, made once and read by every recipe ---------- */
const S = 512;
const fields = {};
function noise(name, cx, cy, octaves, seed) {
  if (fields[name]) return fields[name];
  const out = new Float32Array(S * S);
  const rnd = mulberry(seed);
  let amp = 1;
  let sum = 0;
  for (let o = 0; o < octaves; o++) {
    const nx = Math.min(S, cx << o);
    const ny = Math.min(S, cy << o);
    const g = Float32Array.from({ length: nx * ny }, rnd);
    for (let y = 0; y < S; y++) {
      const fy = (y / S) * ny;
      const y0 = fy | 0;
      let ty = fy - y0;
      ty = ty * ty * (3 - 2 * ty);
      const a = y0 * nx;
      const b = ((y0 + 1) % ny) * nx;
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * nx;
        const x0 = fx | 0;
        let tx = fx - x0;
        tx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % nx;
        const p = g[a + x0] + (g[a + x1] - g[a + x0]) * tx;
        const q = g[b + x0] + (g[b + x1] - g[b + x0]) * tx;
        out[y * S + x] += (p + (q - p) * ty) * amp;
      }
    }
    sum += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return (fields[name] = out);
}
const cloud = () => noise('cloud', 4, 4, 5, 11); // soft blotches
const grain = () => noise('grain', 128, 128, 2, 12); // fine speckle
const streak = () => noise('streak', 64, 2, 4, 13); // long lines along v
const blob = () => noise('blob', 16, 16, 3, 14);

const at = (f, x, y) => f[(y & (S - 1)) * S + (x & (S - 1))];
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const hash = (a, b = 0) => {
  let h = Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/* A recipe gets the pixel (0..511 across the tile) and fills o: o.v = brightness, or o.r/g/b; o.h = height 0..1. */
const wood = (o, x, y, ring = 1) => {
  const bend = at(cloud(), x, y >> 1) * 26;
  const s = at(streak(), x * 2 + bend, y);
  const rings = 0.5 + 0.5 * Math.sin((x + bend * 3 * ring) * 0.0982 * 2 + at(blob(), x, y >> 2) * 5);
  const pore = at(grain(), x * 3, y >> 3) > 0.7 ? 0.09 : 0;
  o.v = 0.7 + s * 0.3 + rings * 0.09 - pore;
  o.h = 0.5 + s * 0.12 - pore;
};
/** Rows of blocks with gaps: which block, and how far from its edge (0 in the gap, 1 inside). */
const blocks = (x, y, w, h, shift, gapPx, soft = 4) => {
  const row = Math.floor(y / h);
  const xx = (x + (row % 2) * shift) % S;
  const col = Math.floor(xx / w);
  const ex = Math.min(xx - col * w, (col + 1) * w - xx);
  const ey = Math.min(y - row * h, (row + 1) * h - y);
  return { id: hash(col, row), e: smooth(gapPx * 0.5, gapPx * 0.5 + soft, Math.min(ex, ey)) };
};
const rgb = (o, r, g, b, v = 1) => {
  o.r = (r / 255) * v;
  o.g = (g / 255) * v;
  o.b = (b / 255) * v;
};

export const SURFACES = {
  paint: {
    tile: 1,
    rough: 0.55,
    bump: 0.15,
    px(o, x, y) {
      o.v = 0.96 + at(cloud(), x, y) * 0.05;
      o.h = at(grain(), x, y) * 0.3;
    },
  },
  gloss: { tile: 1, rough: 0.16, bump: 0, px: (o) => ((o.v = 1), (o.h = 0)) },
  bulb: { tile: 1, rough: 1, bump: 0, glow: 1, px: (o) => ((o.v = 1), (o.h = 0)) },
  plaster: {
    tile: 2.5,
    rough: 0.88,
    bump: 0.5,
    px(o, x, y) {
      const c = at(cloud(), x, y);
      o.v = 0.88 + c * 0.13 - (at(grain(), x, y) > 0.8 ? 0.02 : 0);
      o.h = c * 0.5 + at(grain(), x, y) * 0.25;
    },
  },
  wood: { tile: 0.8, rough: 0.5, bump: 0.5, grain: true, px: (o, x, y) => wood(o, x, y) },
  planks: {
    tile: 1.28,
    rough: 0.42,
    bump: 0.8,
    px(o, x, y) {
      const col = Math.floor(x / 64);
      const yy = (y + Math.floor(hash(col) * S)) % S;
      const ey = Math.min(yy, S - yy);
      const ex = Math.min(x - col * 64, (col + 1) * 64 - x);
      const e = smooth(0.5, 3, Math.min(ex, ey));
      wood(o, x + col * 97, y + col * 41);
      const t = 0.86 + hash(col, 5) * 0.2;
      o.v = o.v * t * (0.45 + 0.55 * e);
      o.h = o.h * 0.3 + e * 0.6;
    },
  },
  parquet: {
    tile: 1.2,
    rough: 0.3,
    bump: 0.5,
    px(o, x, y) {
      const cx = Math.floor(x / 128);
      const cy = Math.floor(y / 128);
      const across = (cx + cy) % 2;
      const [p, q] = across ? [y, x] : [x, y];
      const n = Math.floor(p / 32);
      const ex = Math.min(p - n * 32, (n + 1) * 32 - p);
      const e = smooth(0.4, 2.4, Math.min(ex, q % 128, 128 - (q % 128)));
      wood(o, p + hash(n, cx * 9 + cy) * 400, q + n * 77);
      o.v *= (0.8 + hash(n + cx * 31, cy * 17) * 0.26) * (0.55 + 0.45 * e);
      o.h = o.h * 0.25 + e * 0.6;
    },
  },
  // tall wooden wall boards with a raised frame; one tile is 1.2 m wide and 3.2 m high
  panel: {
    tile: [1.2, 3.2],
    rough: 0.42,
    bump: 1.6,
    px(o, x, y) {
      const u = (x / S) * 1.2;
      const v = (y / S) * 3.2;
      const band = v < 1.15 ? [0.22, 1.0] : v < 1.3 ? null : [1.42, 3.0];
      wood(o, x + (band ? band[0] * 200 : 300), y);
      let h = 0.5;
      if (band) {
        const d = Math.min(u - 0.13, 1.07 - u, v - band[0], band[1] - v);
        h =
          d < 0
            ? 0.6
            : d < 0.035
              ? 0.6 - (d / 0.035) * 0.55
              : d < 0.075
                ? 0.05 + ((d - 0.035) / 0.04) * 0.5
                : 0.55;
      } else h = 0.75;
      const line = v < 0.14 ? smooth(0.12, 0.14, v) : 1;
      o.v = o.v * (0.6 + h * 0.6) * (0.75 + 0.25 * line);
      o.h = o.h * 0.08 + h;
    },
  },
  damask: {
    tile: 1,
    rough: 0.75,
    bump: 0.35,
    px(o, x, y) {
      const m = motif(x, y, 256);
      o.v = 0.72 + m * 0.26 + at(grain(), x, y) * 0.05;
      o.h = m * 0.4 + at(grain(), x, y) * 0.15;
    },
  },
  stripe: {
    tile: 0.8,
    rough: 0.8,
    bump: 0.2,
    px(o, x, y) {
      const a = (x % 128) / 128;
      const s = smooth(0.02, 0.05, a) * (1 - smooth(0.45, 0.48, a));
      const thin = a > 0.7 && a < 0.73 ? 1 : 0;
      o.v = 0.78 + s * 0.16 + thin * 0.18 + at(grain(), x, y) * 0.04;
      o.h = at(grain(), x, y) * 0.2;
    },
  },
  marble: {
    tile: 2,
    rough: 0.14,
    bump: 0.1,
    px(o, x, y) {
      const n = at(cloud(), x, y) + at(blob(), x, y) * 0.35;
      const vein = Math.abs(Math.sin((x + y * 0.5) * 0.0245 + n * 9));
      const e = blocks(x, y, 256, 256, 0, 2, 2).e;
      o.v = (0.98 - (1 - smooth(0, 0.16, vein)) * 0.3 - n * 0.07) * (0.7 + 0.3 * e);
      o.h = e * 0.4;
    },
  },
  checker: {
    tile: 1.2,
    rough: 0.16,
    bump: 0.5,
    px(o, x, y) {
      const dark = (Math.floor(x / 256) + Math.floor(y / 256)) % 2;
      const n = at(cloud(), x, y);
      const vein = 1 - smooth(0, 0.12, Math.abs(Math.sin(x * 0.0245 + y * 0.0123 + n * 11)));
      const e = blocks(x, y, 256, 256, 0, 3, 3).e;
      o.v = (dark ? 0.12 + vein * 0.16 : 0.95 - vein * 0.18 - n * 0.06) * (0.6 + 0.4 * e);
      o.h = e * 0.6;
    },
  },
  tiles: {
    tile: 0.9,
    rough: 0.18,
    bump: 1,
    px(o, x, y) {
      const b = blocks(x, y, 128, 128, 0, 6, 5);
      o.v = (0.9 + b.id * 0.08) * (0.68 + 0.32 * b.e);
      o.h = b.e;
    },
  },
  carpet: {
    tile: 0.8,
    rough: 0.97,
    bump: 1,
    px(o, x, y) {
      const g = at(grain(), x, y);
      o.v = 0.74 + g * 0.3 + at(cloud(), x, y) * 0.08;
      o.h = g;
    },
  },
  brick: {
    tile: 1.04,
    rough: 0.9,
    bump: 1.7,
    px(o, x, y) {
      const b = blocks(x, y, 128, 42.6667, 64, 6, 6);
      const n = at(blob(), x, y);
      const g = at(grain(), x, y);
      const t = 0.72 + b.id * 0.36 + (n - 0.5) * 0.3 + (g - 0.5) * 0.12;
      const m = 0.6 + g * 0.16;
      o.r = m + (0.66 * t - m) * b.e;
      o.g = m * 0.94 + (0.35 * t - m * 0.94) * b.e;
      o.b = m * 0.86 + (0.27 * t - m * 0.86) * b.e;
      o.h = b.e * (0.75 + n * 0.25);
    },
  },
  stone: {
    tile: 2.2,
    rough: 0.86,
    bump: 1.6,
    px(o, x, y) {
      const wob = (at(blob(), x, y) - 0.5) * 16;
      const b = blocks((x + wob + S) % S, (y + wob * 0.6 + S) % S, 170.6667, 128, 85, 7, 10);
      const n = at(cloud(), x, y);
      o.v = (0.62 + b.id * 0.24 + (n - 0.5) * 0.34 + (at(grain(), x, y) - 0.5) * 0.12) * (0.5 + 0.5 * b.e);
      o.h = b.e * (0.7 + n * 0.3);
    },
  },
  concrete: {
    tile: 3,
    rough: 0.92,
    bump: 0.8,
    px(o, x, y) {
      const n = at(cloud(), x, y);
      const p = at(blob(), x, y) > 0.72 ? 0.1 : 0;
      o.v = 0.66 + n * 0.38 - p + (at(grain(), x, y) - 0.5) * 0.1;
      o.h = 0.5 - p * 2 + at(grain(), x, y) * 0.2;
    },
  },
  metal: {
    tile: 0.8,
    rough: 0.34,
    metal: 1,
    bump: 0.12,
    grain: true,
    px(o, x, y) {
      o.v = 0.86 + at(streak(), x * 4, y) * 0.16;
      o.h = at(streak(), x * 4, y) * 0.5;
    },
  },
  enamel: {
    tile: 1.6,
    rough: 0.3,
    bump: 0.2,
    px(o, x, y) {
      const n = at(blob(), x, y);
      o.v = 0.95 - (n > 0.76 ? 0.18 : 0) + at(cloud(), x, y) * 0.06;
      o.h = n > 0.76 ? 0 : 0.5;
    },
  },
  rust: {
    tile: 1.3,
    rough: 0.74,
    metal: 0.35,
    bump: 0.9,
    px(o, x, y) {
      const n = at(cloud(), x, y) * 0.65 + at(blob(), x, y) * 0.35;
      const k = smooth(0.42, 0.6, n);
      const g = at(grain(), x, y);
      o.r = 0.36 + (0.62 - 0.36) * k + (g - 0.5) * 0.14;
      o.g = 0.3 + (0.31 - 0.3) * k + (g - 0.5) * 0.1;
      o.b = 0.28 + (0.14 - 0.28) * k + (g - 0.5) * 0.07;
      o.h = 0.4 + k * 0.3 + g * 0.3;
    },
  },
  fabric: {
    tile: 0.5,
    rough: 0.93,
    bump: 0.7,
    px(o, x, y) {
      const a = Math.sin(x * 0.3927) * Math.cos(y * 0.3927);
      o.v = 0.84 + a * 0.08 + at(cloud(), x, y) * 0.14;
      o.h = 0.5 + a * 0.4;
    },
  },
  leather: {
    tile: 0.7,
    rough: 0.42,
    bump: 0.8,
    px(o, x, y) {
      const n = at(blob(), x * 3, y * 3);
      o.v = 0.82 + n * 0.12 + at(cloud(), x, y) * 0.12;
      o.h = n;
    },
  },
  hay: {
    tile: 0.9,
    rough: 0.98,
    bump: 1.8,
    px(o, x, y) {
      const a = at(streak(), y * 3 + (x >> 2), x);
      const b = at(streak(), y * 2 - (x >> 1) + 90, x + 200);
      const n = Math.max(a, b);
      const v = 0.5 + n * 0.62 + (at(grain(), x, y) - 0.5) * 0.12;
      rgb(o, 226, 184, 92, v);
      o.h = n;
    },
  },
  grass: {
    tile: 1.6,
    rough: 0.97,
    bump: 1.4,
    px(o, x, y) {
      const g = at(grain(), x, y);
      const n = at(cloud(), x, y);
      rgb(o, 96 + n * 50, 150 + n * 20, 52, 0.58 + g * 0.55);
      o.h = g;
    },
  },
  dirt: {
    tile: 1.8,
    rough: 0.97,
    bump: 1.5,
    px(o, x, y) {
      const n = at(cloud(), x, y) * 0.6 + at(blob(), x, y) * 0.4;
      rgb(o, 128, 88, 56, 0.62 + n * 0.6 + (at(grain(), x, y) - 0.5) * 0.24);
      o.h = n * 0.7 + at(grain(), x, y) * 0.3;
    },
  },
  ceil: {
    tile: 1.2,
    rough: 0.95,
    bump: 0.8,
    px(o, x, y) {
      const b = blocks(x, y, 256, 256, 0, 12, 3);
      const hole = at(grain(), x, y) > 0.83 ? 0.16 : 0;
      o.v = b.e * (0.86 - hole + at(cloud(), x, y) * 0.08) + (1 - b.e) * 0.97;
      o.h = b.e * 0.35 - hole + 0.4;
    },
  },
  // wallpaper of the yellow rooms: pale arrows pointing up between thin lines
  yellow: {
    tile: 0.64,
    rough: 0.82,
    bump: 0.25,
    px(o, x, y) {
      const a = (x % 128) / 128;
      const b = (((y + Math.abs((x % 128) - 64)) % 128) + 128) % 128;
      const chev = a > 0.12 && a < 0.88 && b < 26 ? 1 : 0;
      const line = a < 0.03 || a > 0.97 ? 1 : 0;
      const n = at(cloud(), x, y);
      rgb(o, 214, 190, 104, 0.9 + n * 0.16 - chev * 0.1 - line * 0.13);
      o.h = 0.5 - chev * 0.2 + at(grain(), x, y) * 0.2;
    },
  },
  leaf: {
    tile: 0.4,
    rough: 0.55,
    bump: 0.6,
    px(o, x, y) {
      const v = Math.abs((x % 256) - 128) < 5 ? 0.12 : 0;
      o.v = 0.78 + at(cloud(), x, y) * 0.26 + v;
      o.h = 0.5 + v * 2;
    },
  },
  // the painted walls of the indoor farm: 12 m of sky and hills, 5 m high
  mural: {
    tile: [12, 5],
    rough: 0.85,
    bump: 0.2,
    px(o, x, y) {
      const u = (x / S) * Math.PI * 2;
      const v = y / S;
      const n = at(blob(), x, y) - 0.5;
      const h1 = 0.3 + 0.07 * Math.sin(u + 1) + 0.03 * Math.sin(u * 3);
      const h2 = 0.19 + 0.05 * Math.sin(u * 2 + 2) + 0.02 * Math.sin(u * 5);
      const h3 = 0.08 + 0.03 * Math.sin(u * 3 + 4);
      if (v < h3) rgb(o, 92, 158, 62, 1 + n * 0.22);
      else if (v < h2) rgb(o, 118, 182, 74, 1 + n * 0.16 - (v > h2 - 0.012 ? 0.1 : 0));
      else if (v < h1) rgb(o, 150, 204, 112, 1 + n * 0.12);
      else {
        const c = at(cloud(), x + 90, y * 2);
        const k = smooth(0.54, 0.62, c) * smooth(0.4, 0.55, v);
        const f = smooth(0.25, 1, v);
        const mix = (a) => a + (251 - a) * k;
        rgb(o, mix(168 - f * 78), mix(224 - f * 24), mix(226 - f * 6), 1 + n * 0.03);
      }
      o.h = at(grain(), x, y) * 0.3;
    },
  },
  water: {
    tile: 3,
    rough: 0.06,
    bump: 0.8,
    px(o, x, y) {
      const n = at(cloud(), x, y);
      rgb(o, 58, 84, 66, 0.7 + n * 0.5);
      o.h = n;
    },
  },
  art: { tile: 1, rough: 0.6, bump: 0, art: true },
};

/** Our own wallpaper flower: a leafy oval with a little crown, mirrored left and right, every other one shifted. */
function motif(x, y, P) {
  const col = Math.floor(x / P);
  const px = ((x % P) / P) * 2 - 1;
  const yy = (y + (col % 2) * (P / 2)) % P;
  const py = (yy / P) * 2 - 1;
  const a = Math.abs(px);
  const oval = Math.hypot(a / 0.62, py / 0.92);
  const ring = 1 - smooth(0.03, 0.07, Math.abs(oval - 0.9) * 0.6);
  const petal = Math.cos(Math.atan2(py + 0.05, a) * 5) * 0.12 + 0.3;
  const flower = 1 - smooth(petal - 0.03, petal + 0.03, Math.hypot(a, py + 0.05));
  const eye = smooth(0.07, 0.1, Math.hypot(a, py + 0.05));
  const stem = a < 0.04 && py > 0.25 && py < 0.7 ? 1 : 0;
  const leaf =
    1 -
    smooth(
      0.09,
      0.12,
      Math.hypot((a - 0.2) * 0.7 + (py - 0.5) * 0.5, (py - 0.5) * 0.5 - (a - 0.2) * 0.3) * 1.5,
    );
  return clamp(Math.max(ring, flower * eye, stem, leaf), 0, 1);
}

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toLinear = lin;
export const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

const made = new Map();

/** A material's tile, side pixels wide: { color, normal } as RGBA bytes and its average colour (linear light). */
export function makeSurface(name, side = 512) {
  const key = `${name}/${side}`;
  if (made.has(key)) return made.get(key);
  const s = SURFACES[name];
  const color = new Uint8Array(side * side * 4);
  const normal = new Uint8Array(side * side * 4);
  const h = new Float32Array(side * side);
  const step = S / side;
  const o = { v: -1, r: 0, g: 0, b: 0, h: 0 };
  const avg = [0, 0, 0];
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      o.v = -1;
      s.px?.(o, x * step, y * step);
      const [r, g, b] = o.v >= 0 ? [o.v, o.v, o.v] : [o.r, o.g, o.b];
      color[i * 4] = clamp(r, 0, 1) * 255 + 0.5;
      color[i * 4 + 1] = clamp(g, 0, 1) * 255 + 0.5;
      color[i * 4 + 2] = clamp(b, 0, 1) * 255 + 0.5;
      color[i * 4 + 3] = 255;
      h[i] = o.h;
      if (!(x & 15) && !(y & 15)) {
        avg[0] += lin(color[i * 4] / 255);
        avg[1] += lin(color[i * 4 + 1] / 255);
        avg[2] += lin(color[i * 4 + 2] / 255);
      }
    }
  const n = (side / 16) ** 2;
  const k = (s.bump || 0) * 3 * (side / 512);
  const m = side - 1;
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      const dx = (h[y * side + ((x - 1) & m)] - h[y * side + ((x + 1) & m)]) * k;
      const dy = (h[((y - 1) & m) * side + x] - h[((y + 1) & m) * side + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      normal[i * 4] = (dx * l * 0.5 + 0.5) * 255;
      normal[i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255;
      normal[i * 4 + 2] = (l * 0.5 + 0.5) * 255;
      normal[i * 4 + 3] = 255;
    }
  const out = { side, color, normal, avg: avg.map((v) => v / n) };
  made.set(key, out);
  return out;
}

const averages = new Map();
/** A material's average colour in linear light (a tiny version of the tile is enough). */
export function surfaceAverage(name) {
  if (!averages.has(name))
    averages.set(name, SURFACES[name]?.px ? makeSurface(name, 64).avg : [0.4, 0.4, 0.4]);
  return averages.get(name);
}
