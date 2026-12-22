// The furniture library: every piece is a function that builds itself at the builder's current place, front to +z.
// Pure (no DOM, no three.js).
import { clamp, shuffle } from './logic.js';
import { WHITE } from './builder.js';

const PI = Math.PI;
export const WOODS = ['#8a5a34', '#6b4226', '#a06f42', '#59351f', '#b48a5a'];
export const BRIGHT = [
  '#c8322b',
  '#e0a021',
  '#2f7d4f',
  '#2b62a8',
  '#e8e2d2',
  '#7a4a98',
  '#d9682c',
  '#3aa0a6',
];
const BOOKS = [
  '#7c2320',
  '#23405f',
  '#2e5a3a',
  '#8a6a24',
  '#4a2d56',
  '#d8cfb8',
  '#1f2a30',
  '#9a4a22',
  '#5b6b72',
];

/* ---------- pictures on the art sheet (see art.js) ---------- */
export const PIC = {
  paintings: [0, 1, 2, 3, 4, 5, 6, 7],
  rugs: [8, 9, 10, 11],
  posters: [12, 13, 14, 15],
  signs: [16, 17, 18, 19, 20, 21, 22, 23],
  graffiti: [24, 25, 26, 27, 28, 29, 30, 31],
  chalk: 32,
  clock: 33,
  map: 34,
  calendar: 35,
  screens: [36, 37, 38],
  keyboard: 39,
  labels: [40, 41, 42, 43],
  hazard: 44,
  fragile: 45,
  dial: 46,
  window: 47,
  splats: [48, 49, 50, 51, 52, 53, 54, 55],
  strip: 56,
};

/* ---------- soft lumps ---------- */
const capD =
  (a, b, ra, rb = ra) =>
  (x, y, z) => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1), 0, 1);
    return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - (ra + (rb - ra) * t);
  };
const melt =
  (k, ...list) =>
  (x, y, z) => {
    let d = 9;
    for (const f of list) {
      const e = f(x, y, z);
      const h = clamp(0.5 + (0.5 * (e - d)) / k, 0, 1);
      d = e + (d - e) * h - k * h * (1 - h);
    }
    return d;
  };

/* ---------- seats ---------- */
export function chair(b, { wood = '#6b4226', seat = '#7d2b2b', solid = true } = {}) {
  for (const x of [-0.19, 0.19]) {
    b.box('wood', x, 0, 0.18, 0.045, 0.44, 0.045, { tint: wood });
    b.box('wood', x, 0, -0.2, 0.045, 0.98, 0.045, { tint: wood });
  }
  b.box('wood', 0, 0.4, 0, 0.46, 0.05, 0.44, { tint: wood });
  b.box('fabric', 0, 0.44, 0.01, 0.41, 0.06, 0.39, { tint: seat, r: 0.025 });
  for (const y of [0.62, 0.76, 0.9]) b.box('wood', 0, y, -0.2, 0.36, 0.07, 0.025, { tint: wood });
  if (solid) {
    b.solid(0, 0, 0, 0.44, 0.48, 0.42, { mat: 'wood', tint: wood });
    b.solid(0, 0.48, -0.2, 0.44, 0.5, 0.06, { mat: 'wood', tint: wood });
  }
}

export function armchair(b, { color = '#7a2f2a', w = 0.95 } = {}) {
  sofa(b, { color, w, seats: 1 });
}

export function sofa(b, { color = '#41586b', w = 2.1, seats = 2, legs = '#3a2416' } = {}) {
  const t = { tint: color, r: 0.05 };
  b.box('fabric', 0, 0.1, 0, w, 0.26, 0.86, { tint: color, r: 0.04 });
  b.box('fabric', 0, 0.3, -0.33, w, 0.56, 0.22, { tint: color, r: 0.08 });
  for (const s of [-1, 1]) {
    b.box('fabric', s * (w / 2 - 0.1), 0.2, 0.02, 0.2, 0.42, 0.84, { tint: color, r: 0.08 });
    for (const z of [-0.34, 0.34]) b.cyl('wood', s * (w / 2 - 0.09), 0, z, 0.03, 0.1, { tint: legs, seg: 8 });
  }
  const sw = (w - 0.42) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -w / 2 + 0.21 + sw * (i + 0.5);
    b.box('fabric', x, 0.35, 0.09, sw - 0.02, 0.13, 0.62, t);
    b.at(x, 0.46, -0.17, 0, () => b.box('fabric', 0, 0, 0, sw - 0.03, 0.38, 0.13, t), [-0.16, 0]);
  }
  b.solid(0, 0, 0, w, 0.47, 0.86, { mat: 'fabric', tint: color });
  b.solid(0, 0.47, -0.31, w, 0.4, 0.26, { mat: 'fabric', tint: color });
  for (const s of [-1, 1])
    b.solid(s * (w / 2 - 0.1), 0.47, 0.02, 0.2, 0.15, 0.84, { mat: 'fabric', tint: color });
  b.spot(0, 0.47, 0.12, 0, 'sit');
  if (w > 1.7) b.spot(0, 0.47, 0.12, 0, 'side');
}

export function bench(b, { w = 1.5, wood = '#5a3620', seat = '#2f5b43' } = {}) {
  for (const s of [-1, 1])
    for (const z of [-0.16, 0.16])
      b.lathe(
        'wood',
        s * (w / 2 - 0.1),
        0,
        z,
        [
          [0.02, 0],
          [0.035, 0.06],
          [0.02, 0.16],
          [0.038, 0.3],
          [0.03, 0.38],
        ],
        { tint: wood, seg: 10 },
      );
  b.box('wood', 0, 0.36, 0, w, 0.07, 0.42, { tint: wood });
  b.box('fabric', 0, 0.43, 0, w - 0.06, 0.08, 0.38, { tint: seat, r: 0.035 });
  b.solid(0, 0, 0, w, 0.5, 0.42, { mat: 'fabric', tint: seat });
}

/* ---------- tables and desks ---------- */
export function table(b, { w = 1.6, d = 0.85, h = 0.74, wood = '#7a4d2b' } = {}) {
  b.box('wood', 0, h - 0.05, 0, w, 0.05, d, { tint: wood });
  b.box('wood', 0, h - 0.13, 0, w - 0.16, 0.08, d - 0.16, { tint: wood });
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.box('wood', x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08), 0.07, h - 0.05, 0.07, { tint: wood });
  b.solid(0, h - 0.13, 0, w, 0.13, d, { mat: 'wood', tint: wood });
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.solid(x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08), 0.07, h - 0.13, 0.07, { mat: 'wood', tint: wood });
  b.spot(0, 0, 0, 0, 'curl', { under: true });
}

/** A round party table under a long cloth. */
export function clothTable(b, { r = 0.75, cloth = '#efe7d6', top = null } = {}) {
  const h = 0.76;
  b.sheet(
    'fabric',
    56,
    5,
    (u, v) => {
      const a = -u * PI * 2;
      const wave = 1 + 0.055 * v * Math.sin(a * 13) + 0.02 * v * Math.sin(a * 5 + 1);
      return [Math.cos(a) * (r + v * 0.05) * wave, h - v * (h - 0.03), Math.sin(a) * (r + v * 0.05) * wave];
    },
    { tint: cloth, size: [r * 6.28, h] },
  );
  b.cyl('fabric', 0, h - 0.012, 0, r, 0.02, { tint: cloth, seg: 40 });
  if (top) b.cyl('fabric', 0, h + 0.004, 0, r * 0.62, 0.012, { tint: top, seg: 40 });
  b.solid(0, 0, 0, r * 2, h + 0.01, 0, { cyl: true, mat: 'fabric', tint: cloth });
}

export function desk(b, { w = 1.4, wood = '#7d5230', d = 0.7 } = {}) {
  const h = 0.75;
  b.box('wood', 0, h - 0.04, 0, w, 0.04, d, { tint: wood });
  b.box('wood', 0, 0.3, -d / 2 + 0.03, w - 0.04, 0.4, 0.025, { tint: wood });
  for (const s of [-1, 1]) {
    b.box('wood', s * (w / 2 - 0.22), 0, 0, 0.42, h - 0.04, d - 0.06, { tint: wood });
    for (let i = 0; i < 3; i++) {
      b.box('wood', s * (w / 2 - 0.22), 0.05 + i * 0.22, d / 2 - 0.03, 0.38, 0.2, 0.02, { tint: wood });
      b.ball('metal', s * (w / 2 - 0.22), 0.15 + i * 0.22, d / 2, 0.016, 0.016, 0.016, {
        tint: '#c9a24a',
        seg: 8,
      });
    }
    b.solid(s * (w / 2 - 0.22), 0, 0, 0.42, h - 0.04, d, { mat: 'wood', tint: wood });
  }
  b.solid(0, h - 0.04, 0, w, 0.04, d, { mat: 'wood', tint: wood });
  b.solid(0, 0.3, -d / 2 + 0.03, w, 0.4, 0.03, { mat: 'wood', tint: wood });
}

/* ---------- storage ---------- */
export function bookshelf(b, { w = 1.6, h = 2.3, d = 0.34, wood = '#5a3620', fill = 0.94 } = {}) {
  const t = { tint: wood };
  for (const s of [-1, 1]) b.box('wood', s * (w / 2 - 0.02), 0, 0, 0.04, h, d, t);
  b.box('wood', 0, 0, -d / 2 + 0.01, w - 0.06, h, 0.02, t);
  const rows = Math.max(1, Math.round((h - 0.1) / 0.38));
  const step = (h - 0.1) / rows;
  for (let r = 0; r <= rows; r++)
    b.box('wood', 0, 0.06 + r * step - (r ? 0 : 0.06), 0, w - 0.06, r ? 0.03 : 0.09, d, t);
  for (let r = 0; r < rows; r++) {
    const y = 0.09 + r * step;
    let x = -w / 2 + 0.05;
    while (x < w / 2 - 0.1) {
      if (!b.chance(fill)) {
        x += b.range(0.1, 0.3);
        continue;
      }
      const bw = b.range(0.022, 0.06);
      const bh = Math.min(step - 0.06, b.range(0.2, 0.31));
      const bd = b.range(0.17, 0.24);
      b.box('leather', x + bw / 2, y, d / 2 - 0.05 - bd / 2, bw * 0.95, bh, bd, {
        tint: b.pick(BOOKS),
        r: 0,
        skip: ['y-', 'z-'],
      });
      x += bw;
    }
  }
  b.box('wood', 0, h - 0.02, 0.01, w + 0.06, 0.05, d + 0.06, t);
  b.solid(0, 0, 0, w, h + 0.03, d, { mat: 'wood', tint: wood });
}

export function cabinet(b, { w = 1.1, h = 1.9, d = 0.55, wood = '#6b4226', doors = 2 } = {}) {
  const t = { tint: wood };
  b.box('wood', 0, 0.08, 0, w, h - 0.08, d - 0.03, t);
  b.box('wood', 0, 0, 0, w - 0.06, 0.09, d - 0.08, t);
  b.box('wood', 0, h, 0, w + 0.08, 0.06, d + 0.06, t);
  const dw = (w - 0.04) / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + 0.02 + dw * (i + 0.5);
    b.box('wood', x, 0.12, d / 2 - 0.01, dw - 0.015, h - 0.17, 0.025, t);
    b.box('wood', x, 0.22, d / 2 + 0.006, dw - 0.16, h - 0.4, 0.018, t);
    b.ball('metal', x + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), h * 0.5, d / 2 + 0.025, 0.02, 0.02, 0.02, {
      tint: '#c9a24a',
      seg: 8,
    });
  }
  b.solid(0, 0, 0, w, h + 0.06, d, { mat: 'wood', tint: wood });
  if (h > 1.5 && h < 2.6) b.spot(0, h + 0.06, 0, PI / 2, 'curl', { high: true });
}

export function dresser(b, { w = 1.2, h = 0.85, d = 0.48, wood = '#8a5a34', rows = 3 } = {}) {
  b.box('wood', 0, 0.06, 0, w, h - 0.06, d - 0.03, { tint: wood });
  b.box('wood', 0, h, 0, w + 0.05, 0.035, d + 0.03, { tint: wood });
  for (const s of [-1, 1]) b.box('wood', s * (w / 2 - 0.06), 0, 0, 0.08, 0.08, d - 0.08, { tint: wood });
  const rh = (h - 0.12) / rows;
  for (let r = 0; r < rows; r++)
    for (const s of [-1, 1]) {
      b.box('wood', (s * w) / 4, 0.09 + r * rh, d / 2 - 0.012, w / 2 - 0.05, rh - 0.03, 0.025, {
        tint: wood,
      });
      b.ball('metal', (s * w) / 4, 0.09 + r * rh + rh / 2, d / 2 + 0.012, 0.018, 0.018, 0.018, {
        tint: '#c9a24a',
        seg: 8,
      });
    }
  b.solid(0, 0, 0, w, h + 0.035, d, { mat: 'wood', tint: wood });
}

export function crate(b, { s = 0.7, h = s, wood = '#a5793f', label = false } = {}) {
  const t = { tint: wood };
  b.box('wood', 0, 0.01, 0, s - 0.05, h - 0.02, s - 0.05, t);
  const e = s / 2 - 0.03;
  for (const y of [0, h - 0.09]) {
    for (const z of [-1, 1]) b.box('wood', 0, y, z * (s / 2 - 0.012), s, 0.09, 0.024, t);
    for (const x of [-1, 1]) b.box('wood', x * (s / 2 - 0.012), y, 0, 0.024, 0.09, s, t);
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      b.box('wood', x * e, 0.09, z * (s / 2 - 0.012), 0.08, h - 0.18, 0.024, t);
      b.box('wood', x * (s / 2 - 0.012), 0.09, z * e, 0.024, h - 0.18, 0.08, t);
    }
  if (label) b.picture(PIC.fragile, 0, h / 2, s / 2 - 0.022, s * 0.5, s * 0.5);
  b.solid(0, 0, 0, s, h, s, { mat: 'wood', tint: wood });
}

export function cardbox(b, { w = 0.5, h = 0.4, d = 0.4 } = {}) {
  const c = b.pick(['#b98d5a', '#a87c4b', '#c29a68']);
  b.box('paint', 0, 0, 0, w, h, d, { tint: c, r: 0.004 });
  b.box('gloss', 0, h - 0.001, 0, w + 0.002, 0.003, 0.05, { tint: '#d8c39a', r: 0 });
  b.box('gloss', 0, h - 0.12, d / 2, 0.05, 0.12, 0.003, { tint: '#d8c39a', r: 0 });
  b.solid(0, 0, 0, w, h, d, { tint: c });
}

export function trunk(b, { w = 0.95, wood = '#6d4a2c' } = {}) {
  b.box('leather', 0, 0, 0, w, 0.38, 0.5, { tint: wood });
  b.sheet('leather', 1, 10, (u, v) => [w / 2 - u * w, 0.38 + Math.sin(v * PI) * 0.16, -0.25 + v * 0.5], {
    tint: wood,
    size: [w, 0.65],
  });
  for (const s of [-1, 1])
    b.at(s * (w / 2), 0.38, 0, 0, () =>
      b.sheet('leather', 10, 1, (u, v) => [0, Math.sin(u * PI) * 0.16 * v, s * (0.25 - u * 0.5)], {
        tint: wood,
        two: true,
      }),
    );
  for (const x of [-0.3, 0.3]) {
    b.box('metal', x * w, 0, 0, 0.05, 0.385, 0.515, { tint: '#b08a3e', r: 0.004 });
  }
  b.box('metal', 0, 0.3, 0.25, 0.1, 0.12, 0.03, { tint: '#c9a24a' });
  b.solid(0, 0, 0, w, 0.52, 0.5, { mat: 'leather', tint: wood });
}

/* ---------- light and decoration ---------- */
export function chandelier(b, { drop = 1.2, arms = 8, r = 0.62, power = 9 } = {}) {
  const gold = '#c9a045';
  b.cyl('metal', 0, 0, 0, 0.015, drop, { tint: gold, seg: 6 });
  b.lathe(
    'metal',
    0,
    -0.42,
    0,
    [
      [0, 0],
      [0.05, 0.03],
      [0.09, 0.1],
      [0.04, 0.18],
      [0.03, 0.3],
      [0.07, 0.36],
      [0.02, 0.44],
    ],
    { tint: gold, seg: 14 },
  );
  for (let i = 0; i < arms; i++)
    b.at(0, -0.3, 0, (i / arms) * PI * 2, () => {
      b.tube(
        'metal',
        Array.from({ length: 9 }, (_, k) => [
          0,
          -Math.sin((k / 8) * PI) * 0.12 + (k / 8) * 0.08,
          (k / 8) * r,
        ]),
        0.012,
        {
          tint: gold,
          seg: 6,
        },
      );
      b.cyl('metal', 0, 0.08, r, 0.045, 0.02, { tint: gold, seg: 10 });
      b.cyl('paint', 0, 0.1, r, 0.014, 0.1, { tint: '#f4ecd8', seg: 8 });
      b.ball('bulb', 0, 0.235, r, 0.022, 0.045, 0.022, { tint: '#ffe0a0', seg: 8 });
      b.ball('gloss', 0, -0.02, r * 0.6, 0.02, 0.035, 0.02, { tint: '#dfe9ee', seg: 6 });
    });
  b.lamp(0, -0.55, 0, { power, range: 12, color: '#ffdca6' });
}

export function wallLamp(b, { power = 2.2, color = '#ffd9a0' } = {}) {
  b.box('metal', 0, 0, 0.02, 0.09, 0.2, 0.03, { tint: '#b48a3a' });
  b.tube(
    'metal',
    [
      [0, 0.08, 0.03],
      [0, 0.05, 0.1],
      [0, 0.12, 0.15],
    ],
    0.01,
    { tint: '#b48a3a', seg: 6 },
  );
  b.lathe(
    'bulb',
    0,
    0.12,
    0.15,
    [
      [0.05, 0],
      [0.085, 0.16],
    ],
    { tint: '#ffe9c4', seg: 14 },
  );
  b.lathe(
    'bulb',
    0,
    0.12,
    0.15,
    [
      [0, 0.06],
      [0.05, 0.05],
    ],
    { tint: '#ffe9c4', seg: 14 },
  );
  b.lamp(0, 0.32, 0.45, { power, range: 6, color });
}

export function floorLamp(b, { shade = '#e9d8b4', power = 3 } = {}) {
  b.cyl('metal', 0, 0, 0, 0.15, 0.03, { tint: '#5b4a30' });
  b.cyl('metal', 0, 0.03, 0, 0.014, 1.45, { tint: '#8d7444', seg: 8 });
  b.lathe(
    'bulb',
    0,
    1.36,
    0,
    [
      [0.24, 0],
      [0.13, 0.3],
    ],
    { tint: shade, seg: 24 },
  );
  b.solid(0, 0, 0, 0.12, 1.6, 0, { cyl: true, clear: true });
  b.lamp(0, 1.5, 0, { power, range: 6.5, color: '#ffd8a0' });
}

export function plant(b, { h = 1.3, pot = '#a65a3a' } = {}) {
  b.lathe(
    'paint',
    0,
    0,
    0,
    [
      [0, 0],
      [0.15, 0],
      [0.21, 0.32],
      [0.23, 0.32],
      [0.23, 0.37],
      [0.19, 0.37],
      [0.18, 0.32],
      [0, 0.31],
    ],
    { tint: pot, seg: 20 },
  );
  const greens = ['#3f7a35', '#4f8f3d', '#2f6430', '#5f9a48'];
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + b.range(-0.3, 0.3);
    const L = b.range(0.4, 0.72) * h * 0.85;
    const up = b.range(0.5, 1.15);
    b.at(0, 0.32, 0, a, () =>
      b.sheet(
        'leaf',
        2,
        6,
        (u, v) => {
          const w = Math.sin(Math.min(1, v * 1.05) * PI) * 0.09 + 0.008;
          return [
            (u - 0.5) * 2 * w,
            Math.sin(v * up * 1.5) * L * 0.95,
            v * L * (0.35 + v * 0.45) - Math.abs(u - 0.5) * 0.03,
          ];
        },
        { tint: greens[i % 4], two: true, uv: (u, v) => [u * 0.5 + 0.0, v] },
      ),
    );
  }
  b.solid(0, 0, 0, 0.46, 0.4, 0, { cyl: true, tint: pot });
}

export function vase(b, { color = '#2c5f8a', h = 0.7, flowers = true } = {}) {
  b.lathe(
    'gloss',
    0,
    0,
    0,
    [
      [0, 0],
      [0.09, 0],
      [0.15, 0.3],
      [0.17, 0.5],
      [0.11, 0.75],
      [0.06, 0.86],
      [0.08, 1],
      [0.06, 1],
      [0.045, 0.86],
    ].map(([r, y]) => [r * (h / 0.7), y * h]),
    { tint: (x, y) => (Math.abs(y / h - 0.5) < 0.09 ? '#e9e2cf' : color), seg: 24 },
  );
  if (flowers)
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const r = 0.05 + i * 0.022;
      const top = [Math.cos(a) * r * 1.6, h + b.range(0.16, 0.34), Math.sin(a) * r * 1.6];
      b.tube('leaf', [[0, h * 0.9, 0], [top[0] * 0.5, h + 0.1, top[2] * 0.5], top], 0.006, {
        tint: '#4f7f3a',
        seg: 5,
      });
      b.ball('paint', ...top, 0.045, 0.035, 0.045, {
        tint: b.pick(['#d9534f', '#e8b23a', '#e9e4da', '#c46a9a']),
        seg: 8,
      });
    }
}

export function pedestal(b, { h = 0.85, w = 0.42, mat = 'marble', color = '#e6e0d4' } = {}) {
  b.box(mat, 0, 0, 0, w, 0.1, w, { tint: color });
  b.box(mat, 0, 0.1, 0, w - 0.1, h - 0.18, w - 0.1, { tint: color });
  b.box(mat, 0, h - 0.08, 0, w, 0.08, w, { tint: color });
  b.solid(0, 0, 0, w, h, w, { mat, tint: color });
}

/** A framed picture on a wall: its middle at y. */
export function frame(b, n, w = 0.8, h = 0.8, { wood = '#8f6a2c', y = 1.75, mat = 'wood' } = {}) {
  const t = 0.07;
  b.picture(n, 0, y, 0.018, w, h);
  b.box(mat, 0, y + h / 2 - 0.01, 0.02, w + t * 2, t, 0.05, { tint: wood });
  b.box(mat, 0, y - h / 2 - t + 0.01, 0.02, w + t * 2, t, 0.05, { tint: wood });
  for (const s of [-1, 1])
    b.box(mat, s * (w / 2 + t / 2 - 0.01), y - h / 2, 0.02, t, h, 0.05, { tint: wood });
}
export function poster(b, n, w = 0.7, h = 0.7, y = 1.7) {
  b.picture(n, 0, y, 0.006, w, h);
}

export function rug(b, n, w, d) {
  b.box('fabric', 0, 0, 0, w, 0.012, d, { tint: '#6b2a24', r: 0 });
  b.flat(n, 0, 0.0135, 0, w, d);
}

export function curtain(b, { w = 1.6, h = 2.6, color = '#7a1f24' } = {}) {
  for (const s of [-1, 1])
    b.sheet(
      'fabric',
      36,
      4,
      (u, v) => {
        const x = s * (w * 0.5 - u * w * 0.34);
        return [x, v * h, 0.09 + Math.sin(u * PI * 9) * 0.035 * (1.15 - v * 0.5)];
      },
      { tint: color, size: [w * 0.6, h], two: true },
    );
  b.at(0, h, 0.09, 0, () =>
    b.tube(
      'metal',
      [
        [-w / 2 - 0.15, 0, 0],
        [w / 2 + 0.15, 0, 0],
      ],
      0.02,
      { tint: '#b48a3a', seg: 8 },
    ),
  );
}

export function windowFrame(b, { w = 1.3, h = 1.7, y = 0.9, night = true, power = 2 } = {}) {
  b.box('paint', 0, y - 0.06, 0.04, w + 0.24, 0.06, 0.14, { tint: '#e8e0d0' });
  b.box('paint', 0, y + h, 0.02, w + 0.2, 0.1, 0.08, { tint: '#e8e0d0' });
  for (const s of [-1, 0, 1])
    b.box('paint', (s * w) / 2, y, 0.02, s ? 0.09 : 0.05, h, 0.06, { tint: '#e8e0d0' });
  b.box('paint', 0, y + h * 0.55, 0.02, w, 0.05, 0.05, { tint: '#e8e0d0' });
  b.at(0, 0, 0, 0, () => b.picture(PIC.window, 0, y + h / 2, 0.006, w, h));
  if (!night) b.lamp(0, y + h / 2, 0.6, { power, range: 7, color: '#dfeaff' });
}

export function balloons(b, { n = 5, h = 1.9, colors = BRIGHT } = {}) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const r = 0.1 + (i % 3) * 0.13;
    const y = h + b.range(-0.25, 0.35);
    const p = [Math.cos(a) * r * 1.6, y, Math.sin(a) * r * 1.6];
    b.ball('gloss', ...p, 0.15, 0.18, 0.15, { tint: b.pick(colors), seg: 16 });
    b.tube(
      'paint',
      [
        [0, 0.02, 0],
        [p[0] * 0.6, y * 0.55, p[2] * 0.6],
        [p[0], y - 0.18, p[2]],
      ],
      0.0035,
      { tint: '#e8e8e8', seg: 4 },
    );
  }
  b.cyl('paint', 0, 0, 0, 0.07, 0.06, { tint: '#c8322b', seg: 12 });
}

/** A string of little flags between two points. */
export function bunting(b, from, to, { sag = 0.45, colors = BRIGHT } = {}) {
  const len = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const n = Math.max(6, Math.round(len / 0.34));
  const pt = (t) => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - Math.sin(t * PI) * sag,
    from[2] + (to[2] - from[2]) * t,
  ];
  b.tube(
    'paint',
    Array.from({ length: n + 1 }, (_, i) => pt(i / n)),
    0.006,
    { tint: '#efe9dc', seg: 4 },
  );
  const yaw = Math.atan2(-(to[2] - from[2]), to[0] - from[0]);
  for (let i = 0; i < n; i++) {
    const p = pt((i + 0.5) / n);
    b.at(...p, yaw, () => {
      const c = colors[i % colors.length];
      for (const s of [1, -1])
        b.mesh(
          'fabric',
          [
            [-0.11, 0, 0.002 * s, 0, 0, s, 0, 0.5],
            [0.11, 0, 0.002 * s, 0, 0, s, 0.4, 0.5],
            [0, -0.24, 0.002 * s, 0, 0, s, 0.2, 0],
          ],
          [[0, 1, 2]],
          c,
        );
    });
  }
}

export function grandClock(b, { wood = '#5a3018' } = {}) {
  b.box('wood', 0, 0, 0, 0.56, 0.42, 0.36, { tint: wood });
  b.box('wood', 0, 0.42, 0, 0.4, 1.1, 0.28, { tint: wood });
  b.box('wood', 0, 1.52, 0, 0.56, 0.6, 0.36, { tint: wood });
  b.box('wood', 0, 2.12, 0, 0.64, 0.07, 0.42, { tint: wood });
  b.picture(PIC.clock, 0, 1.82, 0.183, 0.42, 0.42);
  b.box('gloss', 0, 0.55, 0.142, 0.26, 0.85, 0.004, { tint: '#1d140d' });
  b.tube(
    'metal',
    [
      [0, 1.35, 0.15],
      [0.03, 0.8, 0.15],
    ],
    0.007,
    { tint: '#c9a24a', seg: 6 },
  );
  b.ball('metal', 0.03, 0.78, 0.155, 0.07, 0.07, 0.012, { tint: '#d8b050', seg: 14 });
  b.solid(0, 0, 0, 0.56, 2.15, 0.36, { mat: 'wood', tint: wood });
}

export function piano(b, { color = '#141012' } = {}) {
  const c = { tint: color, r: 0.02 };
  b.sheet(
    'gloss',
    40,
    1,
    (u, v) => {
      const p = grand(1 - u);
      return [p[0], 0.62 + v * 0.3, p[1]];
    },
    { tint: color },
  );
  lid(b, 0.92, color);
  lid(b, 0.62, color, true);
  b.box('gloss', 0, 0.6, 0.88, 1.5, 0.12, 0.36, c);
  b.box('paint', 0, 0.72, 0.93, 1.26, 0.025, 0.2, { tint: '#f2eee2', r: 0.003 });
  for (let i = 0; i < 25; i++) {
    if ([2, 6].includes(i % 7)) continue;
    b.box('gloss', -0.6 + i * 0.05, 0.745, 0.89, 0.024, 0.015, 0.11, { tint: '#111111', r: 0.002 });
  }
  b.box('gloss', 0, 0.72, 0.77, 1.5, 0.2, 0.05, c);
  for (const s of [-1, 1]) b.box('gloss', s * 0.71, 0.72, 0.9, 0.08, 0.1, 0.3, c);
  for (const [x, z] of [
    [-0.6, 0.75],
    [0.6, 0.75],
    [-0.25, -0.75],
  ])
    b.cyl('gloss', x, 0, z, 0.05, 0.62, { tint: color, top: 0.075 });
  b.at(-0.76, 0.93, -0.05, 0, () => {
    b.at(0, 0, 0, 0, () => lid(b, 0, color, false, 0.76), [0, 0.72]);
  });
  b.tube(
    'gloss',
    [
      [0.45, 0.93, 0.3],
      [0.32, 1.75, 0.3],
    ],
    0.012,
    { tint: color, seg: 6 },
  );
  b.box('leather', 0, 0.42, 1.5, 0.7, 0.09, 0.36, { tint: '#2a1a16', r: 0.03 });
  for (const s of [-1, 1]) b.box('gloss', s * 0.28, 0, 1.5, 0.05, 0.42, 0.28, c);
  b.solid(0, 0.55, 0.3, 1.5, 0.4, 1.5, { tint: color });
  b.solid(-0.25, 0.55, -0.7, 1, 0.4, 0.6, { tint: color });
  b.solid(0, 0, 1.5, 0.7, 0.51, 0.36, { mat: 'leather', tint: '#2a1a16' });
  b.spot(0, 0, -0.1, 0, 'faceup', { under: true });
}
const GRAND = [
  [-0.76, 0.78],
  [-0.76, -0.75],
  [-0.62, -1.02],
  [-0.3, -1.1],
  [0.02, -0.98],
  [0.16, -0.7],
  [0.24, -0.35],
  [0.48, -0.06],
  [0.72, 0.16],
  [0.76, 0.4],
  [0.76, 0.78],
];
const grand = (u) => {
  const f = u * (GRAND.length - 1);
  const i = Math.min(GRAND.length - 2, Math.floor(f));
  const t = f - i;
  return [0, 1].map((k) => GRAND[i][k] + (GRAND[i + 1][k] - GRAND[i][k]) * t);
};
function lid(b, y, color, down = false, dx = 0) {
  for (const s of down ? [-1] : [1, -1]) {
    const v = [[dx - 0.2, y + s * 0.01, 0, 0, s, 0, 0, 0]];
    const f = [];
    for (let i = 0; i <= 40; i++) {
      const p = grand(i / 40);
      v.push([dx + p[0], y + s * 0.01, p[1], 0, s, 0, p[0], p[1]]);
      if (i) f.push([0, i, i + 1]);
    }
    f.push([0, 41, 1]);
    b.mesh('gloss', v, f, color);
  }
}

export function fireplace(b, { stone = '#d8d0c2' } = {}) {
  for (const s of [-1, 1]) b.block('marble', s * 0.8, 0, 0.2, 0.34, 1.15, 0.4, { tint: stone });
  b.block('marble', 0, 1.15, 0.2, 2.1, 0.22, 0.46, { tint: stone });
  b.block('marble', 0, 1.37, 0.22, 2.3, 0.07, 0.56, { tint: stone });
  b.box('brick', 0, 0, 0.02, 1.26, 1.15, 0.03, { tint: '#6a5a50' });
  b.block('stone', 0, 0, 0.35, 2.3, 0.05, 0.9, { tint: '#8d857a' });
  for (let i = 0; i < 4; i++)
    b.at(-0.24 + i * 0.16, 0.1 + (i % 2) * 0.1, 0.18, 0.4 - i * 0.25, () =>
      b.tube(
        'wood',
        [
          [-0.28, 0, 0],
          [0.28, 0, 0],
        ],
        0.055,
        { tint: '#3c2414', seg: 8 },
      ),
    );
  for (let i = 0; i < 7; i++)
    b.ball('bulb', -0.27 + i * 0.09, 0.24 + (i % 3) * 0.05, 0.18, 0.05, 0.1 + (i % 3) * 0.05, 0.04, {
      tint: ['#ff9a2e', '#ffc65a', '#ff6a1e'][i % 3],
      seg: 8,
    });
  b.lamp(0, 0.45, 0.6, { power: 3.4, range: 6, color: '#ff9a4a' });
}

/* ---------- bedroom ---------- */
export function bed(b, { w = 1.5, sheet = '#3f6f9f', wood = '#7a4d2b' } = {}) {
  b.box('wood', 0, 0.12, 0, w + 0.08, 0.2, 2.1, { tint: wood });
  b.box('wood', 0, 0, -1.06, w + 0.12, 1.15, 0.07, { tint: wood });
  b.box('wood', 0, 0, 1.06, w + 0.12, 0.6, 0.06, { tint: wood });
  b.box('fabric', 0, 0.3, 0, w, 0.22, 2.02, { tint: '#efeae0', r: 0.05 });
  b.box('fabric', 0, 0.4, 0.28, w + 0.05, 0.17, 1.45, { tint: sheet, r: 0.07 });
  for (const s of [-1, 1])
    b.box('fabric', s * w * 0.24, 0.5, -0.76, w * 0.4, 0.15, 0.4, { tint: '#f4f0e8', r: 0.07 });
  b.solid(0, 0, 0, w + 0.06, 0.55, 2.1, { mat: 'fabric', tint: sheet });
  b.solid(0, 0.55, -1.06, w + 0.12, 0.6, 0.07, { mat: 'wood', tint: wood });
  b.spot(0, 0.55, 0.1, PI, 'faceup');
}

export function toyBlocks(b) {
  for (let i = 0; i < 6; i++) {
    const [x, z] = [b.range(-0.4, 0.4), b.range(-0.35, 0.35)];
    b.at(x, i > 3 ? 0.24 : 0, z, b.range(0, 3), () =>
      b.box('paint', 0, 0, 0, 0.24, 0.24, 0.24, { tint: b.pick(BRIGHT), r: 0.02 }),
    );
  }
}

export function teddy(b, { s = 1, color = '#9a6a3c' } = {}) {
  const d = melt(
    0.03,
    capD([0, 0.2, 0], [0, 0.3, 0], 0.16, 0.14),
    capD([0, 0.52, 0], [0, 0.53, 0.01], 0.13),
    capD([-0.1, 0.64, 0], [-0.1, 0.645, 0], 0.045),
    capD([0.1, 0.64, 0], [0.1, 0.645, 0], 0.045),
    capD([0, 0.49, 0.1], [0, 0.49, 0.12], 0.05),
    capD([-0.14, 0.36, 0], [-0.24, 0.22, 0.1], 0.055),
    capD([0.14, 0.36, 0], [0.24, 0.22, 0.1], 0.055),
    capD([-0.09, 0.1, 0.05], [-0.14, 0.07, 0.24], 0.07),
    capD([0.09, 0.1, 0.05], [0.14, 0.07, 0.24], 0.07),
  );
  const sd = (x, y, z) => d(x / s, y / s, z / s) * s;
  b.lump('carpet', sd, [-0.36 * s, -0.04 * s, -0.24 * s], [0.36 * s, 0.74 * s, 0.36 * s], 0.035 * s, {
    tint: color,
  });
  for (const e of [-1, 1])
    b.ball('gloss', e * 0.045 * s, 0.56 * s, 0.125 * s, 0.013 * s, undefined, undefined, {
      tint: '#111111',
      seg: 8,
    });
  b.ball('gloss', 0, 0.5 * s, 0.17 * s, 0.018 * s, undefined, undefined, { tint: '#1a1210', seg: 8 });
  if (s > 1) b.solid(0, 0, 0.02, 0.4 * s, 0.66 * s, 0.4 * s, { mat: 'carpet', tint: color });
}

/* ---------- laundry ---------- */
export function washer(b, { color = '#eceae4' } = {}) {
  b.box('enamel', 0, 0, 0, 0.64, 0.88, 0.62, { tint: color, r: 0.02 });
  b.box('gloss', 0, 0.74, 0.31, 0.6, 0.11, 0.012, { tint: '#b9bcc0' });
  b.at(
    0,
    0.4,
    0.31,
    0,
    () =>
      b.lathe(
        'metal',
        0,
        0,
        0,
        [
          [0.15, 0],
          [0.23, 0.0],
          [0.23, 0.04],
          [0.16, 0.05],
        ],
        { tint: '#d5d7da', seg: 28 },
      ),
    [PI / 2, 0],
  );
  b.at(0, 0.4, 0.32, 0, () => b.ball('gloss', 0, 0, 0, 0.165, 0.165, 0.035, { tint: '#2a3238', seg: 20 }));
  b.at(0.2, 0.795, 0.315, 0, () => b.cyl('metal', 0, 0, 0, 0.032, 0.03, { tint: '#8d9094', seg: 14 }), [
    PI / 2,
    0,
  ]);
  b.solid(0, 0, 0, 0.64, 0.88, 0.62, { mat: 'enamel', tint: color });
}

export function towels(b, { n = 4, w = 0.36, d = 0.28, colors = BRIGHT } = {}) {
  let y = 0;
  for (let i = 0; i < n; i++) {
    const h = b.range(0.055, 0.085);
    b.box('carpet', b.range(-0.01, 0.01), y, b.range(-0.01, 0.01), w, h, d, {
      tint: b.pick(colors),
      r: h * 0.42,
    });
    y += h;
  }
  return y;
}

export function towelShelf(b, { w = 1.8, h = 2, colors = BRIGHT, wood = '#d8c8a8' } = {}) {
  const d = 0.42;
  for (const s of [-1, 1]) b.box('wood', s * (w / 2 - 0.02), 0, 0, 0.04, h, d, { tint: wood });
  b.box('wood', 0, 0, -d / 2 + 0.01, w, h, 0.02, { tint: wood });
  const rows = 4;
  for (let r = 0; r <= rows; r++)
    b.box('wood', 0, 0.05 + (r * (h - 0.09)) / rows, 0, w, 0.03, d, { tint: wood });
  for (let r = 0; r < rows; r++) {
    const n = Math.floor(w / 0.42);
    for (let i = 0; i < n; i++)
      if (b.chance(0.88))
        b.at(-w / 2 + (w * (i + 0.5)) / n, 0.08 + (r * (h - 0.09)) / rows, 0.02, 0, () =>
          towels(b, { n: 3 + Math.floor(b.rnd() * 3), colors, w: Math.min(0.38, w / n - 0.05) }),
        );
  }
  b.solid(0, 0, 0, w, h, d, { mat: 'wood', tint: wood });
}

/** Washing hung on a line from -w/2 to w/2 at height y. */
export function clothesLine(b, { w = 4, y = 2.15, colors = BRIGHT } = {}) {
  b.tube(
    'paint',
    [
      [-w / 2, y + 0.04, 0],
      [0, y, 0],
      [w / 2, y + 0.04, 0],
    ],
    0.008,
    { tint: '#e6e2d8', seg: 5 },
  );
  let x = -w / 2 + 0.25;
  while (x < w / 2 - 0.3) {
    const cw = b.range(0.45, 0.95);
    const ch = b.range(0.65, 1.25);
    if (x + cw > w / 2) break;
    const c = b.pick(colors);
    const ph = b.range(0, 6);
    b.sheet(
      'fabric',
      14,
      6,
      (u, v) => [x + u * cw, y - 0.01 - (1 - v) * ch, Math.sin(u * 9 + ph) * 0.035 * (1.2 - v)],
      { tint: c, size: [cw, ch], two: true },
    );
    for (const e of [0.12, 0.88])
      b.box('wood', x + cw * e, y - 0.05, 0, 0.014, 0.08, 0.025, { tint: '#d3ab6e', r: 0.003 });
    x += cw + b.range(0.05, 0.3);
  }
}

export function basket(b, { color = '#b98d55', r = 0.27, fill = true } = {}) {
  b.lathe(
    'hay',
    0,
    0,
    0,
    [
      [0, 0],
      [r * 0.8, 0],
      [r, 0.42],
      [r * 0.93, 0.42],
      [r * 0.78, 0.05],
    ],
    { tint: color, seg: 22 },
  );
  if (fill)
    for (let i = 0; i < 5; i++)
      b.ball(
        'fabric',
        Math.cos(i * 2.4) * r * 0.45,
        0.38,
        Math.sin(i * 2.4) * r * 0.45,
        r * 0.42,
        0.1,
        r * 0.4,
        { tint: b.pick(BRIGHT), seg: 10 },
      );
  b.solid(0, 0, 0, r * 2, 0.45, 0, { cyl: true, mat: 'hay' });
}

/* ---------- kitchen ---------- */
export function counter(b, { w = 1.8, color = '#e4ddcc', top = '#3a3a3c', d = 0.62, sink = false } = {}) {
  b.box('paint', 0, 0.08, -0.01, w, 0.78, d - 0.04, { tint: color });
  b.box('paint', 0, 0, -0.05, w, 0.09, d - 0.12, { tint: '#4a4642' });
  b.box('marble', 0, 0.86, 0, w + 0.02, 0.045, d + 0.03, { tint: top });
  const n = Math.max(1, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n;
    b.box('paint', x, 0.12, d / 2 - 0.03, w / n - 0.02, 0.52, 0.022, { tint: color });
    b.box('paint', x, 0.66, d / 2 - 0.03, w / n - 0.02, 0.17, 0.022, { tint: color });
    b.box('metal', x, 0.745, d / 2 - 0.01, 0.13, 0.014, 0.022, { tint: '#a9a49a', r: 0.004 });
    b.box('metal', x + w / n / 2 - 0.06, 0.42, d / 2 - 0.01, 0.014, 0.13, 0.022, {
      tint: '#a9a49a',
      r: 0.004,
    });
  }
  if (sink) {
    b.box('metal', 0, 0.902, 0.02, 0.6, 0.012, 0.42, { tint: '#cfd3d6' });
    b.box('gloss', 0, 0.908, 0.03, 0.5, 0.01, 0.32, { tint: '#6d7478', r: 0.003 });
    b.tube(
      'metal',
      [
        [0, 0.9, -0.2],
        [0, 1.18, -0.2],
        [0, 1.22, -0.1],
        [0, 1.14, -0.02],
      ],
      0.014,
      { tint: '#d6dadd', seg: 8 },
    );
  }
  b.solid(0, 0, 0, w, 0.905, d, { tint: color });
}

export function fridge(b, { color = '#c9302c' } = {}) {
  b.box('gloss', 0, 0.04, 0, 0.78, 1.82, 0.7, { tint: color, r: 0.05 });
  b.box('gloss', 0, 1.24, 0.345, 0.76, 0.6, 0.05, { tint: color, r: 0.024 });
  b.box('gloss', 0, 0.08, 0.345, 0.76, 1.13, 0.05, { tint: color, r: 0.024 });
  for (const [y, h] of [
    [1.34, 0.26],
    [0.72, 0.36],
  ])
    b.box('metal', -0.3, y, 0.395, 0.025, h, 0.035, { tint: '#e2e4e6' });
  b.solid(0, 0, 0, 0.78, 1.86, 0.74, { mat: 'gloss', tint: color });
}

export function stove(b) {
  b.box('enamel', 0, 0, 0, 0.75, 0.9, 0.64, { tint: '#f0eee8', r: 0.02 });
  b.box('gloss', 0, 0.2, 0.322, 0.6, 0.42, 0.012, { tint: '#17191b' });
  b.box('metal', 0, 0.66, 0.35, 0.56, 0.02, 0.03, { tint: '#c9ccd0' });
  for (let i = 0; i < 5; i++)
    b.at(
      -0.26 + i * 0.13,
      0.8,
      0.32,
      0,
      () => b.cyl('paint', 0, 0, 0, 0.026, 0.03, { tint: '#1a1a1a', seg: 12 }),
      [PI / 2, 0],
    );
  b.box('gloss', 0, 0.9, 0, 0.73, 0.012, 0.62, { tint: '#22252a' });
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.lathe(
        'metal',
        x * 0.18,
        0.912,
        z * 0.15,
        [
          [0.06, 0],
          [0.09, 0.018],
          [0.075, 0.022],
        ],
        { tint: '#33363a', seg: 18 },
      );
  pot(b, -0.18, 0.93, -0.15, '#9aa0a6');
  b.box('enamel', 0, 0.9, -0.3, 0.75, 0.2, 0.04, { tint: '#f0eee8' });
  b.solid(0, 0, 0, 0.75, 0.92, 0.64, { mat: 'enamel' });
}
function pot(b, x, y, z, c = '#9aa0a6', r = 0.12) {
  b.lathe(
    'metal',
    x,
    y,
    z,
    [
      [0, 0],
      [r, 0],
      [r, 0.16],
      [r + 0.008, 0.165],
      [r - 0.006, 0.165],
      [r - 0.006, 0.02],
      [0, 0.02],
    ],
    { tint: c, seg: 22 },
  );
  b.box('metal', x + r + 0.09, y + 0.12, z, 0.18, 0.016, 0.03, { tint: c });
}

export function pans(b, { w = 1.4 } = {}) {
  b.tube(
    'metal',
    [
      [-w / 2, 0, 0.12],
      [w / 2, 0, 0.12],
    ],
    0.012,
    { tint: '#8d9094', seg: 8 },
  );
  for (const s of [-1, 1]) b.box('metal', s * (w / 2), -0.02, 0.06, 0.02, 0.04, 0.12, { tint: '#8d9094' });
  for (let x = -w / 2 + 0.16; x < w / 2 - 0.1; x += 0.27) {
    const r = b.range(0.08, 0.13);
    const c = b.pick(['#b8733a', '#9aa0a6', '#33363a']);
    b.box('metal', x, -0.24, 0.12, 0.022, 0.24, 0.012, { tint: c, r: 0.004 });
    b.at(
      x,
      -0.24 - r,
      0.12,
      0,
      () =>
        b.lathe(
          'metal',
          0,
          0,
          0,
          [
            [0, 0],
            [r * 0.85, 0],
            [r, 0.045],
            [r - 0.006, 0.045],
            [0, 0.008],
          ],
          { tint: c, seg: 18 },
        ),
      [PI / 2, 0],
    );
  }
}

const FOOD = ['#c8322b', '#e0a021', '#2f7d4f', '#d8d2c0', '#2b62a8', '#a5562a'];
/** An open rack: jars, tins, boxes and bags by default. */
export function rack(
  b,
  { w = 1.7, h = 2, d = 0.45, mat = 'metal', color = '#9ba0a4', rows = 4, things = food } = {},
) {
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.box(mat, x * (w / 2 - 0.02), 0, z * (d / 2 - 0.02), 0.035, h, 0.035, { tint: color, r: 0.005 });
  for (let r = 0; r < rows; r++) {
    const y = 0.12 + (r * (h - 0.2)) / (rows - 1 || 1);
    b.box(mat, 0, y - 0.025, 0, w, 0.025, d, { tint: color, r: 0.005 });
    if (y > h - 0.14) continue;
    let x = -w / 2 + 0.06;
    while (x < w / 2 - 0.12) {
      const used = b.chance(0.9) ? things(b, x, y, (h - 0.2) / (rows - 1) - 0.06, d) : 0.15;
      x += used + b.range(0.01, 0.05);
    }
  }
  b.solid(0, 0, 0, w, h, d, { mat, tint: color });
}
function food(b, x, y, room, d) {
  const k = b.rnd();
  const c = b.pick(FOOD);
  const z = b.range(-0.05, 0.05);
  if (k < 0.35) {
    const r = b.range(0.04, 0.055);
    const h = b.range(0.1, 0.16);
    for (const dz of [-0.11, 0.02, 0.13].filter((v) => Math.abs(v) < d / 2 - r)) {
      b.cyl('metal', x + r, y, dz, r, h, { tint: '#c9ccd0', seg: 14 });
      b.cyl('paint', x + r, y + 0.015, dz, r + 0.002, h - 0.03, { tint: c, seg: 14, r: 0.001 });
    }
    return r * 2;
  }
  if (k < 0.65) {
    const w = b.range(0.09, 0.2);
    const h = Math.min(room, b.range(0.16, 0.3));
    b.box('paint', x + w / 2, y, z, w, h, 0.24, { tint: c, r: 0.004 });
    if (h > 0.2) b.picture(b.pick(PIC.labels), x + w / 2, y + h / 2, z + 0.1215, w * 0.9, w * 0.9);
    return w;
  }
  if (k < 0.85) {
    const r = b.range(0.045, 0.07);
    const h = Math.min(room, b.range(0.16, 0.26));
    b.lathe(
      'gloss',
      x + r,
      y,
      z,
      [
        [0, 0],
        [r, 0],
        [r, h * 0.75],
        [r * 0.6, h * 0.86],
        [r * 0.6, h * 0.9],
      ],
      { tint: c, seg: 16 },
    );
    b.cyl('metal', x + r, y + h * 0.88, z, r * 0.68, h * 0.12, { tint: '#c9a24a', seg: 14 });
    return r * 2;
  }
  const r = 0.12;
  b.ball('fabric', x + r, y + 0.1, z, r, 0.13, 0.13, { tint: '#c9b48c', seg: 12 });
  return r * 2;
}

export function gasBottle(b, { color = '#c8322b' } = {}) {
  b.lathe(
    'enamel',
    0,
    0,
    0,
    [
      [0, 0.02],
      [0.14, 0],
      [0.16, 0.05],
      [0.16, 0.62],
      [0.12, 0.74],
      [0.05, 0.8],
      [0.04, 0.88],
      [0, 0.88],
    ],
    { tint: color, seg: 24 },
  );
  b.lathe(
    'enamel',
    0,
    0.74,
    0,
    [
      [0.1, 0],
      [0.1, 0.17],
      [0.092, 0.17],
      [0.092, 0],
    ],
    { tint: color, seg: 20, arc: 4.4 },
  );
  b.cyl('metal', 0, 0.86, 0, 0.022, 0.07, { tint: '#c9a24a', seg: 8 });
  b.solid(0, 0, 0, 0.32, 0.86, 0, { cyl: true, mat: 'enamel', tint: color });
}

/* ---------- attic and library ---------- */
export function horse(b, { s = 1.15, color = '#8a5a2a' } = {}) {
  b.block('wood', 0, 0, 0, 0.72 * s, 0.16, 1.9 * s, { tint: '#4a2c18' });
  const leg = (x, z, k, f) => [
    capD([x, 0.78, z], [x, 0.42, z + k], 0.085, 0.05),
    capD([x, 0.42, z + k], [x, 0.05, z + f], 0.05, 0.045),
  ];
  const d = melt(
    0.07,
    capD([0, 0.9, -0.42], [0, 0.92, 0.38], 0.2, 0.19),
    capD([0, 1.02, 0.45], [0, 1.42, 0.68], 0.15, 0.09),
    capD([0, 1.45, 0.7], [0, 1.27, 0.98], 0.095, 0.055),
    capD([-0.05, 1.52, 0.68], [-0.06, 1.62, 0.7], 0.03, 0.012),
    capD([0.05, 1.52, 0.68], [0.06, 1.62, 0.7], 0.03, 0.012),
    capD([0, 1, -0.6], [0, 0.62, -0.82], 0.055, 0.035),
    ...leg(-0.12, 0.38, 0.05, 0),
    ...leg(0.12, 0.4, 0.2, 0.05),
    ...leg(-0.12, -0.45, -0.06, 0.02),
    ...leg(0.12, -0.42, 0.04, -0.03),
  );
  b.at(0, 0.14, 0, 0, () =>
    b.lump(
      'metal',
      (x, y, z) => d(x / s, y / s, z / s) * s,
      [-0.42 * s, -0.04, -1 * s],
      [0.42 * s, 1.75 * s, 1.15 * s],
      0.055,
      { tint: color },
    ),
  );
  b.solid(0, 0.16, 0, 0.5 * s, 1.0 * s, 1.35 * s, { mat: 'metal', tint: color });
  b.solid(0, 1.0 * s, 0.72 * s, 0.24 * s, 0.75 * s, 0.6 * s, { mat: 'metal', tint: color });
}

export function globe(b) {
  b.lathe(
    'wood',
    0,
    0,
    0,
    [
      [0, 0],
      [0.2, 0],
      [0.2, 0.04],
      [0.05, 0.1],
      [0.04, 0.5],
      [0.07, 0.56],
      [0, 0.58],
    ],
    { tint: '#5a3018', seg: 18 },
  );
  b.ball('gloss', 0, 0.86, 0, 0.26, 0.26, 0.26, {
    tint: (x, y, z) =>
      Math.sin(x * 17 + y * 5) + Math.sin(z * 15 - y * 13) + Math.sin(x * 9 + z * 21) > 0.5
        ? '#a98b4e'
        : '#3f6f86',
    seg: 40,
  });
  b.at(
    0,
    0.86,
    0,
    0,
    () =>
      b.lathe(
        'metal',
        0,
        -0.012,
        0,
        [
          [0.29, 0],
          [0.31, 0],
          [0.31, 0.024],
          [0.29, 0.024],
          [0.29, 0],
        ],
        { tint: '#c9a24a', seg: 30 },
      ),
    [0, PI / 2 - 0.4],
  );
  b.solid(0, 0, 0, 0.56, 1.14, 0, { cyl: true, tint: '#5f7a70' });
}

export function ladder(b, { h = 2.4, wood = '#a5793f', lean = -0.2, solid = true } = {}) {
  b.at(
    0,
    0,
    0,
    0,
    () => {
      for (const s of [-1, 1]) b.box('wood', s * 0.22, 0, 0, 0.045, h, 0.07, { tint: wood });
      for (let y = 0.25; y < h - 0.1; y += 0.28) b.box('wood', 0, y, 0, 0.42, 0.035, 0.045, { tint: wood });
    },
    [lean, 0],
  );
  if (solid)
    b.solid(0, 0, Math.sin(lean) * h * 0.5, 0.48, h * 0.96, Math.abs(Math.sin(lean)) * h + 0.05, {
      mat: 'wood',
      tint: wood,
      clear: true,
    });
}

/** Stairs going up towards -z: n steps, each rise high and run deep. */
export function stairs(
  b,
  { w = 2.2, n = 15, rise = 0.2, run = 0.3, wood = '#6b3f22', carpet = '#7a1f24', rail = 'both' } = {},
) {
  for (let i = 0; i < n; i++) {
    const z = -run * (i + 0.5);
    const h = rise * (i + 1);
    b.box('wood', 0, 0, z, w, h - 0.03, run, { tint: wood, r: 0 });
    b.box('wood', 0, h - 0.035, z + 0.015, w + 0.03, 0.035, run + 0.03, { tint: wood, r: 0.008 });
    b.box('carpet', 0, h - 0.002, z + 0.012, w * 0.56, 0.012, run + 0.02, { tint: carpet, r: 0.004 });
    b.box('carpet', 0, h - rise, z + run / 2 + 0.012, w * 0.56, rise, 0.012, { tint: carpet, r: 0 });
    b.solid(0, 0, z, w, h, run, { mat: 'wood', tint: wood });
    for (const s of rail === 'both' ? [-1, 1] : rail === 'none' ? [] : [rail === 'left' ? -1 : 1])
      b.lathe('wood', s * (w / 2 - 0.05), h, z, BALUSTER, { tint: wood, seg: 8 });
  }
  for (const s of rail === 'both' ? [-1, 1] : rail === 'none' ? [] : [rail === 'left' ? -1 : 1]) {
    const x = s * (w / 2 - 0.05);
    b.tube(
      'wood',
      [
        [x, rise + 0.82, 0.05],
        [x, rise * n + 0.82, -run * (n - 0.5)],
      ],
      0.04,
      { tint: wood, seg: 10 },
    );
    post(b, x, 0.1, wood);
    b.solid(x, 0, 0.05, 0.12, 1.1, 0.12, { mat: 'wood', tint: wood });
  }
}
const BALUSTER = [
  [0.022, 0],
  [0.022, 0.12],
  [0.036, 0.2],
  [0.018, 0.42],
  [0.03, 0.62],
  [0.018, 0.82],
];
function post(b, x, z, wood) {
  b.box('wood', x, 0, z - 0.05, 0.12, 1.08, 0.12, { tint: wood });
  b.ball('wood', x, 1.15, z - 0.05, 0.08, 0.08, 0.08, { tint: wood, seg: 12 });
}
/** A railing along x. */
export function railing(b, { w = 4, wood = '#6b3f22' } = {}) {
  for (let x = -w / 2 + 0.1; x <= w / 2 - 0.05; x += 0.17)
    b.lathe('wood', x, 0, 0, BALUSTER, { tint: wood, seg: 8 });
  b.box('wood', 0, 0.82, 0, w, 0.07, 0.09, { tint: wood, r: 0.025 });
  for (const s of [-1, 1]) post(b, s * (w / 2 - 0.02), 0.05, wood);
  b.solid(0, 0, 0, w, 0.9, 0.08, { mat: 'wood', tint: wood });
}

/* ---------- sewer ---------- */
export function barrel(
  b,
  { color = '#2f5f8f', mat = 'enamel', h = 0.88, r = 0.29, hazard = false, lying = false } = {},
) {
  const body = () => {
    b.lathe(
      mat,
      0,
      0,
      0,
      [
        [0, 0.02],
        [r - 0.02, 0.02],
        [r - 0.01, 0],
        [r, 0.02],
        [r - 0.01, 0.04],
        [r - 0.012, h * 0.32],
        [r + 0.004, h * 0.34],
        [r - 0.012, h * 0.36],
        [r - 0.012, h * 0.64],
        [r + 0.004, h * 0.66],
        [r - 0.012, h * 0.68],
        [r - 0.01, h - 0.03],
        [r, h - 0.015],
        [r - 0.015, h],
        [r - 0.03, h - 0.025],
        [0, h - 0.025],
      ],
      { tint: color, seg: 26 },
    );
    b.cyl('metal', r * 0.5, h - 0.03, 0, 0.03, 0.02, { tint: '#777777', seg: 10 });
  };
  if (lying) {
    b.at(-h / 2, r, 0, 0, () => b.at(0, 0, 0, 0, body, [0, -PI / 2]));
    b.solid(0, 0, 0, h, r * 1.9, r * 1.9, { mat, tint: color });
    return;
  }
  body();
  if (hazard)
    b.sheet(
      'art',
      8,
      1,
      (u, v) => [
        Math.sin((u - 0.5) * 1.1) * (r + 0.002),
        h * 0.39 + v * h * 0.23,
        Math.cos((u - 0.5) * 1.1) * (r + 0.002),
      ],
      { uv: (u, v) => [(4 + 0.02 + u * 0.96) / 8, 1 - (5 + 0.98 - v * 0.96) / 8] },
    );
  b.solid(0, 0, 0, r * 2, h, 0, { cyl: true, mat, tint: color });
}

export function sandbags(b, { w = 1.8, rows = 3 } = {}) {
  for (let r = 0; r < rows; r++) {
    const n = Math.floor(w / 0.48) - (r % 2);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.48 + b.range(-0.02, 0.02);
      b.at(x, 0.09 + r * 0.165, b.range(-0.03, 0.03), b.range(-0.1, 0.1), () =>
        b.ball('fabric', 0, 0, 0, 0.27, 0.1, 0.18, {
          tint: b.pick(['#a8946a', '#9a8860', '#b3a078']),
          seg: 14,
        }),
      );
    }
  }
  b.solid(0, 0, 0, w - 0.1, rows * 0.165 + 0.02, 0.34, { mat: 'fabric', tint: '#a8946a' });
}

export function spool(b, { r = 0.55, w = 0.6, up = true, cable = '#1f2326' } = {}) {
  const all = () => {
    for (const y of [0, w - 0.05]) b.cyl('wood', 0, y, 0, r, 0.05, { tint: '#a5793f', seg: 28 });
    b.cyl('leather', 0, 0.05, 0, r * 0.68, w - 0.1, { tint: cable, seg: 24, r: 0.001 });
    for (let i = 0; i < 7; i++)
      b.lathe(
        'leather',
        0,
        0.05 + ((w - 0.1) * (i + 0.5)) / 7 - 0.02,
        0,
        [
          [r * 0.67, 0],
          [r * 0.72, 0.02],
          [r * 0.67, 0.04],
        ],
        { tint: cable, seg: 24 },
      );
  };
  if (up) {
    all();
    b.solid(0, 0, 0, r * 2, w, 0, { cyl: true, mat: 'wood', tint: '#a5793f' });
  } else {
    b.at(-w / 2, r, 0, 0, () => b.at(0, 0, 0, 0, all, [0, -PI / 2]));
    b.solid(0, 0, 0, w, r * 1.94, r * 1.5, { mat: 'wood', tint: '#a5793f' });
  }
}

export function pallet(b, { wood = '#a5793f' } = {}) {
  for (const x of [-0.5, 0, 0.5]) b.box('wood', x, 0, 0, 0.09, 0.09, 1, { tint: wood });
  for (let i = 0; i < 6; i++) b.box('wood', 0, 0.09, -0.42 + i * 0.168, 1.2, 0.022, 0.12, { tint: wood });
  b.solid(0, 0, 0, 1.2, 0.112, 1, { mat: 'wood', tint: wood });
}

export function valve(b, { color = '#b32a22', r = 0.2 } = {}) {
  b.tube(
    'metal',
    Array.from({ length: 21 }, (_, i) => [Math.cos((i / 10) * PI) * r, Math.sin((i / 10) * PI) * r, 0.1]),
    0.018,
    { tint: color, seg: 8 },
  );
  for (let i = 0; i < 3; i++)
    b.at(
      0,
      0,
      0.1,
      0,
      () =>
        b.tube(
          'metal',
          [
            [-r, 0, 0],
            [r, 0, 0],
          ],
          0.012,
          { tint: color, seg: 6 },
        ),
      [0, (i * PI) / 3],
    );
  b.tube(
    'metal',
    [
      [0, 0, -0.02],
      [0, 0, 0.13],
    ],
    0.022,
    { tint: '#6d6d6d', seg: 8 },
  );
}

export function cone(b) {
  b.box('paint', 0, 0, 0, 0.34, 0.03, 0.34, { tint: '#d9551e' });
  b.lathe(
    'paint',
    0,
    0.03,
    0,
    [
      [0.13, 0],
      [0.095, 0.17],
      [0.075, 0.3],
      [0.03, 0.52],
      [0, 0.52],
    ],
    { tint: '#e0601f', seg: 20 },
  );
  b.lathe(
    'gloss',
    0,
    0.2,
    0,
    [
      [0.098, 0],
      [0.078, 0.13],
    ],
    { tint: '#f2f2f2', seg: 20 },
  );
  b.solid(0, 0, 0, 0.26, 0.5, 0, { cyl: true, tint: '#e0601f' });
}

export function cageLamp(b, { color = '#ffd48a', power = 4.4, range = 8 } = {}) {
  b.box('rust', 0, 0, 0, 0.16, 0.05, 0.16);
  b.ball('bulb', 0, -0.1, 0, 0.06, 0.09, 0.06, { tint: color, seg: 12 });
  for (let i = 0; i < 4; i++)
    b.at(0, 0, 0, (i * PI) / 2, () =>
      b.tube(
        'metal',
        [
          [0, 0, 0.09],
          [0, -0.14, 0.095],
          [0, -0.22, 0],
        ],
        0.005,
        { tint: '#444444', seg: 4 },
      ),
    );
  b.lamp(0, -0.32, 0, { color, power, range });
}

/** A pipe along points, with rings where the pieces meet. */
export function pipe(b, pts, r = 0.12, { mat = 'rust', tint = WHITE, solid = true, rings = 1.6 } = {}) {
  const bent = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, c, d] = [pts[i - 1], pts[i], pts[i + 1]];
    const toward = (t) => {
      const l = Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2]);
      return c.map((v, q) => v + ((t[q] - v) / l) * r * 2);
    };
    const [p, q] = [toward(a), toward(d)];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      bent.push([0, 1, 2].map((e) => (1 - t) ** 2 * p[e] + 2 * t * (1 - t) * c[e] + t * t * q[e]));
    }
  }
  bent.push(pts[pts.length - 1]);
  b.tube(mat, bent, r, { tint, seg: 16 });
  for (let i = 1; i < pts.length; i++) {
    const [a, c] = [pts[i - 1], pts[i]];
    const l = Math.hypot(...a.map((v, q) => c[q] - v));
    for (let t = rings * 0.5; t < l; t += rings) {
      const at = (k) => a.map((v, q) => v + ((c[q] - v) * k) / l);
      b.tube(mat, [at(t - 0.035), at(t + 0.035)], r * 1.22, { tint, seg: 16 });
    }
    if (solid) {
      const lo = [0, 1, 2].map((q) => Math.min(a[q], c[q]) - r * 0.92);
      const hi = [0, 1, 2].map((q) => Math.max(a[q], c[q]) + r * 0.92);
      b.solid((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], {
        mat,
        tint,
      });
    }
  }
}

/* ---------- office ---------- */
export function officeDesk(b, { w = 1.5, color = '#cfc7b4', screen = true } = {}) {
  b.box('paint', 0, 0.71, 0, w, 0.035, 0.75, { tint: color });
  for (const s of [-1, 1]) b.box('metal', s * (w / 2 - 0.04), 0, 0, 0.04, 0.71, 0.66, { tint: '#8d8f92' });
  b.box('paint', 0, 0.3, -0.34, w - 0.1, 0.41, 0.02, { tint: color });
  if (screen) monitor(b, b.range(-0.25, 0.25), 0.745, -0.12, b.range(-0.3, 0.3));
  b.solid(0, 0.7, 0, w, 0.045, 0.75, { tint: color });
  for (const s of [-1, 1]) b.solid(s * (w / 2 - 0.04), 0, 0, 0.04, 0.7, 0.66, { tint: color });
  b.solid(0, 0.3, -0.34, w - 0.1, 0.41, 0.03, { tint: color });
  b.spot(0, 0, 0, PI / 2, 'curl', { under: true });
}
export function monitor(b, x, y, z, yaw) {
  b.at(x, y, z, yaw, () => {
    b.box('paint', 0, 0, 0, 0.26, 0.03, 0.22, { tint: '#c9c2ae' });
    b.box('paint', 0, 0.03, -0.02, 0.44, 0.38, 0.4, { tint: '#d3ccb8', r: 0.03 });
    b.box('gloss', 0, 0.075, 0.18, 0.36, 0.29, 0.01, { tint: '#22281f' });
    b.picture(b.pick(PIC.screens), 0, 0.22, 0.1865, 0.34, 0.27);
    b.box('paint', 0, 0, 0.36, 0.42, 0.025, 0.15, { tint: '#d3ccb8' });
    b.flat(PIC.keyboard, 0, 0.0265, 0.36, 0.4, 0.13);
  });
  const [px, , pz] = [x, 0, z];
  b.at(px, y, pz, yaw, () => b.solid(0, 0, -0.02, 0.44, 0.41, 0.4, { tint: '#d3ccb8' }));
}

export function officeChair(b, { color = '#2f4a63' } = {}) {
  for (let i = 0; i < 5; i++)
    b.at(0, 0, 0, (i * PI * 2) / 5, () => {
      b.box('paint', 0, 0.06, 0.15, 0.045, 0.035, 0.28, { tint: '#26282a' });
      b.ball('paint', 0, 0.03, 0.28, 0.03, 0.03, 0.03, { tint: '#1a1b1c', seg: 8 });
    });
  b.cyl('metal', 0, 0.08, 0, 0.025, 0.36, { tint: '#8d8f92', seg: 10 });
  b.box('fabric', 0, 0.42, 0, 0.48, 0.08, 0.46, { tint: color, r: 0.035 });
  b.box('paint', 0, 0.45, -0.24, 0.06, 0.32, 0.02, { tint: '#26282a' });
  b.box('fabric', 0, 0.62, -0.22, 0.42, 0.46, 0.07, { tint: color, r: 0.03 });
  b.solid(0, 0, 0, 0.44, 0.5, 0.44, { mat: 'fabric', tint: color });
  b.solid(0, 0.5, -0.22, 0.42, 0.58, 0.07, { mat: 'fabric', tint: color });
}

export function filing(b, { color = '#9c9a86', n = 4 } = {}) {
  const h = n * 0.33 + 0.04;
  b.box('enamel', 0, 0, 0, 0.47, h, 0.6, { tint: color });
  for (let i = 0; i < n; i++) {
    b.box('enamel', 0, 0.03 + i * 0.33, 0.302, 0.43, 0.3, 0.02, { tint: color, r: 0.006 });
    b.box('metal', 0, 0.2 + i * 0.33, 0.32, 0.12, 0.02, 0.025, { tint: '#c0c0c0' });
    b.box('paint', 0, 0.255 + i * 0.33, 0.314, 0.09, 0.04, 0.006, { tint: '#efe9d8', r: 0 });
  }
  b.solid(0, 0, 0, 0.47, h, 0.62, { mat: 'enamel', tint: color });
}

export function cooler(b) {
  b.box('enamel', 0, 0, 0, 0.32, 0.95, 0.32, { tint: '#e8e6de', r: 0.02 });
  b.box('gloss', 0, 0.62, 0.155, 0.22, 0.16, 0.02, { tint: '#3a3d40' });
  b.lathe(
    'gloss',
    0,
    0.95,
    0,
    [
      [0.06, 0],
      [0.135, 0.06],
      [0.135, 0.34],
      [0.12, 0.4],
      [0, 0.4],
    ],
    { tint: '#8fc4dc', seg: 20 },
  );
  b.solid(0, 0, 0, 0.32, 1.34, 0.32, { mat: 'enamel' });
}

export function copier(b) {
  b.box('enamel', 0, 0, 0, 0.85, 0.72, 0.62, { tint: '#d8d5c8', r: 0.02 });
  b.box('enamel', 0, 0.72, 0, 0.9, 0.2, 0.66, { tint: '#c4c1b2', r: 0.02 });
  b.box('gloss', 0, 0.92, 0, 0.7, 0.05, 0.55, { tint: '#4a4d50' });
  for (const y of [0.1, 0.32, 0.54]) b.box('paint', 0, y, 0.312, 0.72, 0.17, 0.015, { tint: '#bdbaa9' });
  b.box('paint', 0.52, 0.76, 0, 0.2, 0.02, 0.4, { tint: '#efece0' });
  b.solid(0, 0, 0, 0.9, 0.97, 0.66, { mat: 'enamel', tint: '#d8d5c8' });
}

export function roadSign(b, n, { h = 1.9, s = 0.6, lean = 0 } = {}) {
  b.at(
    0,
    0,
    0,
    0,
    () => {
      b.cyl('metal', 0, 0, 0, 0.025, h, { tint: '#a9adb0', seg: 10 });
      b.picture(n, 0, h - s * 0.55, 0.032, s, s);
      b.at(0, 0, 0, PI, () =>
        b.box('metal', 0, h - s * 0.95, -0.03, s * 0.62, s * 0.78, 0.006, { tint: '#9a9da0' }),
      );
    },
    [0, lean],
  );
  b.cyl('concrete', 0, 0, 0, 0.17, 0.1, { seg: 18 });
  b.solid(0, 0, 0, 0.3, 0.1, 0, { cyl: true, mat: 'concrete' });
  if (!lean) b.solid(0, 0.1, 0, 0.06, h - 0.1, 0, { cyl: true, mat: 'metal' });
}

/** A light panel set into the ceiling (y = the ceiling). */
export function tubePanel(b, { w = 1.2, d = 0.6, power = 5, color = '#fff4d0', on = true, range = 8 } = {}) {
  b.box('paint', 0, -0.035, 0, w + 0.06, 0.035, d + 0.06, { tint: '#f0eee4', r: 0.004 });
  b.box(on ? 'bulb' : 'gloss', 0, -0.045, 0, w, 0.012, d, { tint: on ? color : '#b9b5a4', r: 0 });
  if (on) b.lamp(0, -0.42, 0, { power, range, color, down: true });
}

/* ---------- farm ---------- */
export function hayBale(b, { w = 1, h = 0.46, d = 0.5 } = {}) {
  b.box('hay', 0, 0, 0, w, h, d, { r: 0.045, tint: b.pick(['#ffffff', '#f2e6c8', '#e8dcc0']) });
  for (const x of [-0.27, 0.27])
    b.box('paint', x * w, -0.002, 0, 0.014, h + 0.006, d + 0.008, { tint: '#8a5a2a', r: 0.003 });
  b.solid(0, 0, 0, w, h, d, { mat: 'hay' });
}
export function hayRoll(b, { r = 0.72, w = 1.05 } = {}) {
  b.at(-w / 2, r, 0, 0, () =>
    b.at(
      0,
      0,
      0,
      0,
      () => {
        b.lathe(
          'hay',
          0,
          0,
          0,
          [
            [0, 0.02],
            [r - 0.06, 0],
            [r, 0.05],
            [r, w - 0.05],
            [r - 0.06, w],
            [0, w - 0.02],
          ],
          { seg: 32 },
        );
        for (const y of [0.2, 0.5, 0.8])
          b.lathe(
            'paint',
            0,
            w * y - 0.01,
            0,
            [
              [r + 0.001, 0],
              [r + 0.006, 0.01],
              [r + 0.001, 0.02],
            ],
            { tint: '#d8d2c0', seg: 32 },
          );
      },
      [0, -PI / 2],
    ),
  );
  b.solid(0, 0, 0, w, r * 1.96, r * 1.35, { mat: 'hay' });
  b.solid(0, r * 0.45, 0, w, r * 1.1, r * 1.9, { mat: 'hay' });
}

export function fence(b, { w = 2, color = '#f2eee4' } = {}) {
  const n = Math.max(1, Math.round(w / 1));
  for (let i = 0; i <= n; i++) {
    b.box('paint', -w / 2 + (w * i) / n, 0, 0, 0.09, 1, 0.09, { tint: color });
    b.box('paint', -w / 2 + (w * i) / n, 1, 0, 0.12, 0.03, 0.12, { tint: color });
  }
  for (const y of [0.3, 0.68]) b.box('paint', 0, y, 0.055, w, 0.12, 0.028, { tint: color });
  b.solid(0, 0, 0, w, 0.95, 0.1, { tint: color, clear: true });
}

export function cow(b, { color = '#f1ece2', spots = '#2a211d', s = 1, seed = 1 } = {}) {
  const leg = (x, z) => capD([x, 0.6, z], [x * 1.05, 0.06, z], 0.1, 0.062);
  const d = melt(
    0.08,
    capD([0, 0.86, -0.5], [0, 0.88, 0.42], 0.31, 0.29),
    capD([0, 1.02, 0.58], [0, 1.18, 0.86], 0.18, 0.14),
    capD([0, 1.24, 0.92], [0, 1.08, 1.22], 0.15, 0.1),
    capD([-0.12, 1.3, 0.9], [-0.29, 1.27, 0.87], 0.045, 0.03),
    capD([0.12, 1.3, 0.9], [0.29, 1.27, 0.87], 0.045, 0.03),
    capD([0, 0.56, -0.24], [0, 0.55, -0.16], 0.13),
    leg(-0.18, 0.4),
    leg(0.18, 0.4),
    leg(-0.18, -0.56),
    leg(0.18, -0.56),
  );
  const f = (x, y, z) =>
    Math.sin(x * 5 + seed) +
    Math.sin(y * 6 + seed * 2.1) +
    Math.sin(z * 5.2 + seed * 3.3) +
    Math.sin((x + z) * 7);
  b.lump(
    'paint',
    (x, y, z) => d(x / s, y / s, z / s) * s,
    [-0.5 * s, -0.03, -1 * s],
    [0.5 * s, 1.5 * s, 1.42 * s],
    0.055 * s,
    {
      tint: (x, y, z) => {
        const [p, q, r] = [x / s, y / s, z / s];
        if (q < 0.1) return '#2b2522';
        if (r > 1.17) return '#e3a79a';
        if (q < 0.55 && Math.abs(p) < 0.1 && r < -0.05 && r > -0.4) return '#e3a79a';
        return f(p, q, r) > 0.75 ? spots : color;
      },
    },
  );
  for (const e of [-1, 1]) {
    b.ball('gloss', e * 0.12 * s, 1.25 * s, 1.03 * s, 0.022 * s, undefined, undefined, {
      tint: '#0d0b0a',
      seg: 8,
    });
    b.tube(
      'paint',
      [
        [e * 0.07 * s, 1.36 * s, 0.88 * s],
        [e * 0.13 * s, 1.45 * s, 0.88 * s],
        [e * 0.12 * s, 1.52 * s, 0.92 * s],
      ],
      [0.025 * s, 0.018 * s, 0.006 * s],
      { tint: '#d8c9a4', seg: 8 },
    );
  }
  b.tube(
    'paint',
    [
      [0, 0.98 * s, -0.78 * s],
      [0.02, 0.7 * s, -0.88 * s],
      [0, 0.42 * s, -0.86 * s],
    ],
    [0.025 * s, 0.018 * s, 0.03 * s],
    { tint: color, seg: 8 },
  );
  b.solid(0, 0, 0, 0.52 * s, 1.14 * s, 1.5 * s, { tint: color });
  b.solid(0, 0.95 * s, 0.98 * s, 0.32 * s, 0.42 * s, 0.6 * s, { tint: color });
}

export function pumpkin(b, { r = 0.26 } = {}) {
  const c = b.pick(['#d8701f', '#e08327', '#c55f1a']);
  b.sheet(
    'paint',
    40,
    14,
    (u, v) => {
      const a = -u * PI * 2;
      const p = v * PI;
      const rib = 1 - 0.09 * Math.abs(Math.cos(a * 5)) ** 3;
      return [
        Math.cos(a) * Math.sin(p) * r * rib,
        r * 0.74 - Math.cos(p) * r * 0.74 * (0.86 + 0.14 * Math.sin(p)),
        Math.sin(a) * Math.sin(p) * r * rib,
      ];
    },
    {
      tint: (x, y, z, q) => (Math.abs(Math.cos(Math.atan2(z, x) * 5)) > 0.96 ? '#b9581a' : c),
      size: [r * 6, r * 3],
    },
  );
  b.tube(
    'leaf',
    [
      [0, r * 1.32, 0],
      [0.01, r * 1.55, 0],
      [r * 0.2, r * 1.72, 0.02],
    ],
    [r * 0.12, r * 0.08, r * 0.09],
    { tint: '#6a7a35', seg: 7 },
  );
  b.solid(0, 0, 0, r * 1.8, r * 1.45, 0, { cyl: true, tint: c });
}

export function cabbage(b, { r = 0.17 } = {}) {
  b.ball('leaf', 0, r * 0.85, 0, r * 0.75, undefined, undefined, { tint: '#a9c878', seg: 12 });
  for (let i = 0; i < 7; i++)
    b.at(0, 0.02, 0, i * 0.9, () =>
      b.sheet(
        'leaf',
        5,
        5,
        (u, v) => {
          const a = (u - 0.5) * 1.5;
          const k = r * (0.55 + v * 0.75);
          return [
            Math.sin(a) * k,
            Math.sin(v * 1.5) * r * 1.2 + Math.sin(u * 20) * 0.008 * v,
            Math.cos(a) * k,
          ];
        },
        { tint: i % 2 ? '#7fae58' : '#6d9c4c', two: true },
      ),
    );
}
export function carrotTop(b) {
  b.lathe(
    'paint',
    0,
    -0.03,
    0,
    [
      [0.035, 0],
      [0.045, 0.05],
      [0.02, 0.075],
      [0, 0.075],
    ],
    { tint: '#df6f1d', seg: 10 },
  );
  for (let i = 0; i < 5; i++)
    b.at(0, 0.03, 0, i * 1.3, () =>
      b.sheet('leaf', 1, 3, (u, v) => [(u - 0.5) * 0.05 * (1 - v * 0.6), v * 0.26, v * v * 0.12], {
        tint: '#4f8f3d',
        two: true,
      }),
    );
}

/** Rows of vegetables in a raised bed. */
export function patch(b, { w = 3, d = 1.4, kind = 'carrot' } = {}) {
  for (const s of [-1, 1]) {
    b.box('wood', 0, 0, s * (d / 2), w + 0.06, 0.2, 0.05, { tint: '#8a6238' });
    b.box('wood', s * (w / 2), 0, 0, 0.05, 0.2, d, { tint: '#8a6238' });
  }
  b.box('dirt', 0, 0, 0, w - 0.03, 0.16, d - 0.03, { r: 0.004 });
  b.solid(0, 0, 0, w + 0.06, 0.18, d + 0.05, { mat: 'dirt' });
  const step = kind === 'carrot' ? 0.24 : 0.46;
  for (let x = -w / 2 + step * 0.7; x < w / 2 - step * 0.4; x += step)
    for (let z = -d / 2 + step * 0.7; z < d / 2 - step * 0.4; z += step)
      b.at(x + b.range(-0.03, 0.03), 0.16, z + b.range(-0.03, 0.03), b.range(0, 6), () =>
        kind === 'carrot'
          ? carrotTop(b)
          : kind === 'pumpkin'
            ? pumpkin(b, { r: b.range(0.13, 0.2) })
            : cabbage(b),
      );
}

export function vegCrate(b, { kind = 0 } = {}) {
  const [w, d] = [0.72, 0.5];
  const t = { tint: '#b98d55' };
  for (const y of [0.02, 0.15, 0.28]) {
    for (const s of [-1, 1]) {
      b.box('wood', 0, y, s * (d / 2), w, 0.09, 0.018, t);
      b.box('wood', s * (w / 2), y, 0, 0.018, 0.09, d, t);
    }
  }
  b.box('wood', 0, 0, 0, w, 0.02, d, t);
  const c = [
    ['#c8322b', 0.065],
    ['#e0a021', 0.06],
    ['#6a9a3a', 0.07],
    ['#b98a50', 0.06],
  ][kind % 4];
  for (let i = 0; i < 24; i++)
    b.ball(
      'paint',
      -w / 2 + 0.1 + (i % 6) * 0.105,
      0.28 + ((i * 7) % 5) * 0.012,
      -d / 2 + 0.1 + Math.floor(i / 6) * 0.1,
      c[1],
      undefined,
      undefined,
      { tint: c[0], seg: 9 },
    );
  b.box('dirt', 0, 0.02, 0, w - 0.03, 0.2, d - 0.03);
  b.solid(0, 0, 0, w, 0.37, d, { mat: 'wood', tint: '#b98d55' });
}

/** A small walk-in barn, open at the front. */
export function barn(b, { w = 4.2, d = 3.4, h = 2.3, color = '#a5281f' } = {}) {
  const wall = { tint: color };
  const trim = { tint: '#f0ece2' };
  const t = 0.12;
  b.block('planks', 0, 0, -d / 2, w, h, t, wall);
  for (const s of [-1, 1]) b.block('planks', s * (w / 2), 0, 0, t, h, d + t, wall);
  const door = 1.7;
  for (const s of [-1, 1])
    b.block('planks', s * (door / 2 + (w - door) / 4), 0, d / 2, (w - door) / 2, h, t, wall);
  b.block('planks', 0, 2.05, d / 2, door, h - 2.05, t, wall);
  const top = 1.35;
  for (const s of [-1, 1]) {
    // gable ends
    for (let i = 0; i < 9; i++) {
      const y = h + (i * top) / 9;
      b.box('planks', 0, y, s * (d / 2), w * (1 - (i + 0.5) / 9) + 0.12, top / 9 + 0.002, t, {
        ...wall,
        r: 0,
      });
    }
    // roof
    const L = Math.hypot(w / 2 + 0.25, top + 0.15);
    b.at(
      s * (w / 4 + 0.06),
      h + top / 2 + 0.02,
      0,
      0,
      () => b.box('planks', 0, 0, 0, L, 0.07, d + 0.5, { tint: '#54504c' }),
      [0, -s * Math.atan2(top, w / 2)],
    );
    b.box('paint', s * (door / 2 + 0.05), 0, d / 2 + 0.07, 0.1, 2.1, 0.03, trim);
    b.box('paint', s * (w / 2 + 0.02), 0, d / 2 + 0.07, 0.12, h, 0.03, trim);
  }
  for (let i = 0; i < 4; i++)
    b.solid(0, h + (i * top) / 4, 0, w * (1 - i / 4) + 0.2, top / 4, d + 0.4, {
      mat: 'planks',
      tint: '#54504c',
    });
  b.box('paint', 0, 2.05, d / 2 + 0.07, door + 0.2, 0.1, 0.03, trim);
  b.box('paint', 0, h + 0.35, d / 2 + 0.07, 0.7, 0.06, 0.02, trim);
  b.box('paint', 0, h + 0.95, d / 2 + 0.07, 0.7, 0.06, 0.02, trim);
  for (const s of [-1, 1]) b.box('paint', s * 0.35, h + 0.35, d / 2 + 0.07, 0.06, 0.66, 0.02, trim);
  // one door leaf standing open
  b.at(door / 2 + 0.1, 0, d / 2 + 0.08, -1.15, () => {
    b.box('planks', 0.42, 0.04, 0, 0.84, 1.98, 0.05, wall);
    for (const y of [0.1, 1.9]) b.box('paint', 0.42, y, 0.03, 0.84, 0.09, 0.02, trim);
    b.solid(0.42, 0.04, 0, 0.84, 1.98, 0.06, { mat: 'planks', tint: color });
  });
  b.lamp(0, h - 0.4, 0, { power: 2.2, range: 5, color: '#ffd8a0' });
  b.ball('bulb', 0, h - 0.18, 0, 0.05, 0.06, 0.05, { tint: '#ffe2a8', seg: 10 });
}

export function hangingCloud(b, { s = 1, up = 1.5 } = {}) {
  const d = melt(
    0.16,
    capD([-0.45, 0, 0], [0.45, 0, 0], 0.2),
    capD([-0.18, 0.16, 0], [-0.16, 0.17, 0], 0.25),
    capD([0.2, 0.12, 0.03], [0.22, 0.12, 0.03], 0.2),
    capD([0.02, 0.02, 0.14], [0.05, 0.02, 0.14], 0.2),
  );
  b.lump(
    'paint',
    (x, y, z) => d(x / s, y / s, z / s) * s,
    [-0.75 * s, -0.35 * s, -0.4 * s],
    [0.75 * s, 0.6 * s, 0.5 * s],
    0.075 * s,
    { tint: '#fbfbf8' },
  );
  for (const x of [-0.35, 0.35])
    b.tube(
      'paint',
      [
        [x * s, 0.1, 0],
        [x * s, up, 0],
      ],
      0.004,
      { tint: '#dddddd', seg: 4 },
    );
}

export function airBalloon(b, { s = 1, colors = ['#c8322b', '#f1ece2'], up = 2 } = {}) {
  b.sheet(
    'fabric',
    48,
    16,
    (u, v) => {
      const a = -u * PI * 2;
      const y = v < 0.35 ? (v / 0.35) * 0.62 : 0.62 + Math.sin(((v - 0.35) / 0.65) * (PI / 2)) * 0.62;
      const r =
        v < 0.35
          ? 0.16 + Math.sin((v / 0.35) * (PI / 2)) * 0.5
          : 0.66 * Math.cos(((v - 0.35) / 0.65) * (PI / 2));
      return [Math.cos(a) * r * s, (0.75 + y) * s, Math.sin(a) * r * s];
    },
    {
      tint: (x, y, z) => colors[Math.floor(((Math.atan2(z, x) + PI) / (PI * 2)) * 11.999) % colors.length],
      size: [4 * s, 2 * s],
    },
  );
  b.box('hay', 0, 0, 0, 0.42 * s, 0.32 * s, 0.42 * s, { tint: '#b98d55', r: 0.03 });
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.tube(
        'paint',
        [
          [x * 0.19 * s, 0.32 * s, z * 0.19 * s],
          [x * 0.12 * s, 0.78 * s, z * 0.12 * s],
        ],
        0.008 * s,
        { tint: '#8a6238', seg: 5 },
      );
  b.tube(
    'paint',
    [
      [0, 1.99 * s, 0],
      [0, 1.99 * s + up, 0],
    ],
    0.005,
    { tint: '#dddddd', seg: 4 },
  );
  b.solid(0, 0, 0, 0.42 * s, 0.32 * s, 0.42 * s, { mat: 'hay', clear: true });
}

export function tree(b, { h = 2.9, apples = true } = {}) {
  b.tube(
    'wood',
    [
      [0, 0, 0],
      [0.04, h * 0.25, 0.02],
      [-0.02, h * 0.5, 0],
    ],
    [0.19, 0.13, 0.11],
    { tint: '#6d4c30', seg: 14 },
  );
  const list = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4;
    const q = i ? 0.55 : 0;
    return capD(
      [Math.cos(a) * q, h * 0.62 + (i % 3) * 0.26, Math.sin(a) * q],
      [Math.cos(a) * q, h * 0.63 + (i % 3) * 0.26, Math.sin(a) * q],
      0.5 - (i % 3) * 0.04,
    );
  });
  const d = melt(0.14, ...list);
  b.lump(
    'grass',
    (x, y, z) => d(x, y, z) + Math.sin(x * 14) * Math.sin(y * 13) * Math.sin(z * 15) * 0.045,
    [-1.25, h * 0.4, -1.25],
    [1.25, h + 0.35, 1.25],
    0.11,
    { tint: '#b8d89a' },
  );
  if (apples)
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      b.ball(
        'gloss',
        Math.cos(a) * 1.0,
        h * 0.58 + (i % 5) * 0.16,
        Math.sin(a) * 1.0,
        0.06,
        undefined,
        undefined,
        { tint: '#c0281f', seg: 9 },
      );
    }
  b.solid(0, 0, 0, 0.36, h * 0.6, 0, { cyl: true, mat: 'wood', tint: '#6d4c30' });
}

export function scarecrow(b) {
  b.box('wood', 0, 0, 0, 0.07, 1.75, 0.07, { tint: '#8a6238' });
  b.box('wood', 0, 1.18, 0, 1.3, 0.06, 0.06, { tint: '#8a6238' });
  b.box('fabric', 0, 0.72, 0, 0.42, 0.56, 0.24, { tint: '#a5382c', r: 0.07 });
  for (const s of [-1, 1]) {
    b.tube(
      'fabric',
      [
        [s * 0.18, 1.2, 0],
        [s * 0.55, 1.18, 0],
      ],
      0.08,
      { tint: '#a5382c', seg: 10 },
    );
    b.ball('hay', s * 0.6, 1.18, 0, 0.09, 0.06, 0.07, { seg: 10 });
    b.tube(
      'fabric',
      [
        [s * 0.1, 0.75, 0],
        [s * 0.12, 0.22, 0.02],
      ],
      0.085,
      { tint: '#3f5a7a', seg: 10 },
    );
  }
  b.ball('fabric', 0, 1.45, 0, 0.15, 0.17, 0.15, { tint: '#d9c08a', seg: 14 });
  b.lathe(
    'hay',
    0,
    1.55,
    0,
    [
      [0.3, 0],
      [0.16, 0.05],
      [0.12, 0.2],
      [0, 0.22],
    ],
    { tint: '#d8b468', seg: 22 },
  );
  b.solid(0, 0, 0, 0.4, 1.75, 0.24, { mat: 'fabric', tint: '#a5382c' });
}

export function tractor(b, { color = '#b5291f' } = {}) {
  const wheel = (x, r, z, w) =>
    b.at(x - w / 2, r, z, 0, () =>
      b.at(
        0,
        0,
        0,
        0,
        () => {
          b.lathe(
            'leather',
            0,
            0,
            0,
            [
              [r * 0.55, 0],
              [r * 0.95, 0],
              [r, w * 0.2],
              [r, w * 0.8],
              [r * 0.95, w],
              [r * 0.55, w],
            ],
            { tint: '#1c1d1e', seg: 28 },
          );
          b.lathe(
            'enamel',
            0,
            w * 0.2,
            0,
            [
              [0, 0],
              [r * 0.56, 0],
              [r * 0.56, w * 0.6],
              [0, w * 0.6],
            ],
            { tint: '#e0b13a', seg: 20 },
          );
          for (let i = 0; i < 14; i++)
            b.at(0, 0, 0, (i / 14) * PI * 2, () =>
              b.box('leather', 0, w * 0.05, r, w * 0.14, w * 0.9, 0.05, { tint: '#161718', r: 0.004 }),
            );
        },
        [0, -PI / 2],
      ),
    );
  for (const s of [-1, 1]) {
    wheel(s * 0.62, 0.62, -0.5, 0.32);
    wheel(s * 0.52, 0.34, 0.95, 0.2);
    b.box('enamel', s * 0.55, 1.05, -0.5, 0.36, 0.05, 1, { tint: color, r: 0.02 });
  }
  b.box('enamel', 0, 0.5, 0.55, 0.52, 0.56, 1.3, { tint: color, r: 0.06 });
  b.box('enamel', 0, 0.4, -0.45, 0.7, 0.4, 0.95, { tint: '#3a3d40', r: 0.03 });
  b.box('gloss', 0, 0.58, 1.205, 0.4, 0.4, 0.02, { tint: '#22252a' });
  for (const s of [-1, 1])
    b.ball('bulb', s * 0.17, 0.95, 1.19, 0.06, 0.06, 0.03, { tint: '#fff4d0', seg: 10 });
  b.box('leather', 0, 0.8, -0.5, 0.44, 0.1, 0.42, { tint: '#26221f', r: 0.04 });
  b.box('leather', 0, 0.9, -0.72, 0.44, 0.34, 0.08, { tint: '#26221f', r: 0.03 });
  b.cyl('metal', 0.14, 1.05, 0.75, 0.03, 0.6, { tint: '#55585a', seg: 10 });
  b.at(
    0,
    1.2,
    -0.12,
    0,
    () =>
      b.lathe(
        'leather',
        0,
        0,
        0,
        [
          [0.15, 0],
          [0.17, 0.012],
          [0.15, 0.024],
          [0.14, 0.012],
          [0.15, 0],
        ],
        { tint: '#1a1a1a', seg: 22 },
      ),
    [0.7, 0],
  );
  b.tube(
    'metal',
    [
      [0, 1.0, 0.0],
      [0, 1.2, -0.12],
    ],
    0.018,
    { tint: '#444444', seg: 6 },
  );
  b.solid(0, 0, -0.5, 1.56, 1.1, 1.24, { mat: 'enamel', tint: color });
  b.solid(0, 0.3, 0.6, 0.56, 0.78, 1.25, { mat: 'enamel', tint: color });
  for (const s of [-1, 1]) b.solid(s * 0.52, 0, 0.95, 0.2, 0.68, 0.66, { mat: 'leather', tint: '#1c1d1e' });
}

export function milkCan(b, { color = '#c9ccd0' } = {}) {
  b.lathe(
    'metal',
    0,
    0,
    0,
    [
      [0, 0],
      [0.16, 0],
      [0.17, 0.03],
      [0.17, 0.4],
      [0.1, 0.5],
      [0.1, 0.56],
      [0.13, 0.58],
      [0.13, 0.62],
      [0, 0.64],
    ],
    { tint: color, seg: 22 },
  );
  b.solid(0, 0, 0, 0.34, 0.62, 0, { cyl: true, mat: 'metal' });
}

export function sunflower(b, { h = 1.5 } = {}) {
  b.tube(
    'leaf',
    [
      [0, 0, 0],
      [0.03, h * 0.5, 0],
      [0, h, 0.05],
    ],
    0.018,
    { tint: '#5a8a3a', seg: 7 },
  );
  for (const [y, a] of [
    [0.35, 0],
    [0.55, 2.4],
    [0.7, 4.5],
  ])
    b.at(0, h * y, 0, a, () =>
      b.sheet('leaf', 2, 4, (u, v) => [(u - 0.5) * 0.2 * Math.sin(v * PI * 0.95 + 0.1), v * 0.1, v * 0.3], {
        tint: '#4f8f3d',
        two: true,
      }),
    );
  b.at(
    0,
    h,
    0.07,
    0,
    () => {
      b.ball('carpet', 0, 0, 0.01, 0.11, 0.11, 0.035, { tint: '#4a2c14', seg: 16 });
      for (let i = 0; i < 16; i++)
        b.at(
          0,
          0,
          0,
          0,
          () =>
            b.sheet(
              'leaf',
              2,
              3,
              (u, v) => [(u - 0.5) * 0.09 * Math.sin(v * 2.6 + 0.4), 0.09 + v * 0.14, 0.01 + v * 0.02],
              { tint: '#eab020', two: true },
            ),
          [0, (i / 16) * PI * 2],
        );
    },
    [0.25, 0],
  );
}

/* ---------- start room ---------- */
export function chalkboard(b, { w = 2.4, h = 1.3 } = {}) {
  b.picture(PIC.chalk, 0, 1.35, 0.03, w, h, { span: [1, 1] });
  b.box('wood', 0, 1.35 - h / 2 - 0.06, 0, w + 0.12, 0.07, 0.07, { tint: '#8a6238' });
  b.box('wood', 0, 1.35 + h / 2 - 0.01, 0, w + 0.12, 0.07, 0.07, { tint: '#8a6238' });
  for (const s of [-1, 1]) {
    b.box('wood', s * (w / 2 + 0.02), 1.35 - h / 2, 0, 0.07, h, 0.07, { tint: '#8a6238' });
    b.box('wood', s * (w / 2 - 0.2), 0, -0.06, 0.07, 1.35 - h / 2, 0.07, { tint: '#8a6238' });
    b.box('wood', s * (w / 2 - 0.2), 0, -0.06, 0.09, 0.06, 0.6, { tint: '#8a6238' });
  }
  b.box('gloss', 0, 1.35 - h / 2, 0, w, h, 0.04, { tint: '#1f3a30' });
  b.solid(0, 1.35 - h / 2 - 0.06, 0, w + 0.12, h + 0.12, 0.08, { tint: '#1f3a30' });
}

/** Loose piles of the same few things, in a random order. */
export const mixed = (b, list) => shuffle(list, b.rnd);
