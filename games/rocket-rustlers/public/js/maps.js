// The places to fight in. A map is a field: a number for every spot that says how far the nearest rock is (minus:
// inside it). Walking, bullets, bots and the picture are all worked out from that one field, so they always agree.
import { CANTEEN, TINVEST, BUNDLE, TANK } from './rules.js';

const { min, max, abs, floor, hypot, sin, cos, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const CELL = 0.5;
export const PAD = 16; // metres of rock drawn beyond the edges

/** A smooth line through points [x, y][] (monotone in between: it never bulges past them). */
export function curve(pts) {
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++)
      if (x <= pts[i][0]) {
        const [a, p] = pts[i - 1];
        const [b, q] = pts[i];
        const t = (x - a) / (b - a);
        return p + (q - p) * t * t * (3 - 2 * t);
      }
    return pts[pts.length - 1][1];
  };
}
const wob = (x, y, s) =>
  sin(x * 0.83 + s) * cos(y * 0.71 - s * 2) * 0.5 +
  sin(x * 1.9 + y * 1.3 + s * 3) * 0.28 +
  sin(x * 3.7 - y * 3.1 + s) * 0.13;
/** How deep inside a shape a point is: circle [c x y r], tunnel [s x1 y1 x2 y2 r], box [b x y halfW halfH round]. */
function inside(s, x, y) {
  if (s[0] === 'c') return s[3] - hypot(x - s[1], y - s[2]);
  if (s[0] === 's') {
    const [, ax, ay, bx, by, r] = s;
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return r - hypot(x - ax - dx * t, y - ay - dy * t);
  }
  const [, cx, cy, w, h, k = 0.6] = s;
  const qx = abs(x - cx) - w + k;
  const qy = abs(y - cy) - h + k;
  return k - hypot(max(qx, 0), max(qy, 0)) - min(max(qx, qy), 0);
}
const flip = (w) => (s) => {
  if (s[0] === 's') return ['s', w - s[1], s[2], w - s[3], s[4], s[5]];
  return [s[0], w - s[1], ...s.slice(2)];
};
/** The list and its mirror image (what stands on the middle line only once). */
const both = (w, L) => L.concat(L.filter((s) => s[0] === 's' || abs(s[1] - w / 2) > 0.01).map(flip(w)));
const spots = (w, L) => L.concat(L.filter((p) => abs(p[0] - w / 2) > 0.01).map(([x, ...r]) => [w - x, ...r]));

const DEFS = [
  {
    id: 'gulch',
    name: 'Dry Gulch',
    line: 'Red canyon, a dead river and a long way down.',
    look: 'desert',
    w: 92,
    h: 40,
    land: [[0, 30], [4, 29], [9, 20.5], [16, 19.5], [21, 13], [28, 12], [33, 8.6], [40, 8], [46, 9]],
    cliff: [[0, 38], [14, 33], [26, 25], [38, 21], [46, 23]],
    open: [
      ['s', 7, 14.5, 17, 13.8, 1.75], ['s', 17, 13.8, 24, 14.2, 1.7], ['c', 7.4, 14.8, 2.7],
      ['s', 7, 14.5, 12, 6.8, 1.6], ['c', 14, 6, 3.1], ['s', 14, 5, 29, 4.4, 1.6], ['s', 29, 4.4, 35, 8.4, 1.7],
      ['s', 29, 4.4, 46, 3.9, 1.6], ['c', 46, 4.4, 2.9],
    ],
    rock: [
      ['b', 32, 17.4, 4.2, 0.9, 0.8], ['b', 23.5, 23.6, 2.9, 0.8, 0.7], ['b', 46, 21.6, 5.4, 1, 0.9],
      ['b', 46, 14.4, 2.7, 0.75, 0.7], ['b', 37.5, 27, 2.5, 0.75, 0.7],
    ],
    plat: [[16.5, 24.3, 3.6], [27.6, 16.2, 3], [38.6, 13.1, 3.2], [40, 18.4, 2.6], [30.4, 22.6, 3]],
    spawn: [[3.2, 31, 0], [12, 20.6, 0], [7.4, 13, 0], [14, 3.6, 0], [23.5, 25, 0], [27, 12.8, 0], [32, 18.8, 0], [46, 23.2, 2], [46, 2.2, 2]],
    items: [[46, 2.3, 'g'], [46, 23.1, 'g'], [32, 18.7, 'g'], [14, 3.4, 'g'], [23.5, 24.8, CANTEEN], [46, 15.6, TINVEST], [35.6, 9, BUNDLE], [16.5, 24.9, 'g'], [11.5, 20.5, CANTEEN], [37.5, 28.2, TANK]],
    home: [11, 20.6],
    gold: [46, 9.4],
  },
  {
    id: 'mine',
    name: 'Lucky Strike',
    line: 'An old silver mine. Mind the lamps, they are all the light there is.',
    look: 'mine',
    w: 84,
    h: 38,
    land: null,
    cliff: [[0, 60], [42, 60]],
    open: [
      ['b', 10, 29, 6.4, 4.6, 2], ['b', 11, 17, 7, 4, 1.8], ['b', 12, 6.4, 8, 3.6, 1.6], ['b', 42, 28, 11, 6, 2.6],
      ['b', 42, 14.6, 9, 5, 2.4], ['b', 42, 4.6, 7, 2.6, 1.6], ['b', 27, 21.5, 5.2, 4.2, 1.8], ['b', 27, 9, 5, 3.8, 1.8],
      ['s', 6, 29, 5.6, 6, 1.7], ['s', 15, 28, 34, 29.5, 1.8], ['s', 16, 17, 25, 20.4, 1.75], ['s', 29, 21, 36, 15, 1.75],
      ['s', 18, 6, 26, 8, 1.7], ['s', 29, 8, 38, 4.4, 1.7], ['s', 27, 12, 27, 18, 1.75], ['s', 42, 10, 42, 5, 1.8],
      ['s', 42, 19, 42, 24, 1.9], ['s', 30, 24, 34, 26, 1.7], ['s', 31, 9.4, 36, 12, 1.6],
    ],
    rock: [['b', 42, 24.4, 3.6, 0.7, 0.65], ['b', 42, 13.6, 2.6, 0.7, 0.65], ['b', 11, 27.2, 2.2, 0.6, 0.55]],
    plat: [[35.4, 28, 3], [27, 20.2, 3.2], [35.4, 13.6, 2.6], [12, 16, 3.2], [27, 8.4, 2.8], [38, 31, 2.6]],
    spawn: [[8, 24.8, 0], [10, 13.4, 0], [8, 3.4, 0], [16, 3.4, 0], [25, 17.8, 0], [27, 5.6, 0], [36, 22.6, 0], [42, 25.4, 2], [42, 10.2, 2], [42, 2.6, 2]],
    items: [[42, 2.5, 'g'], [42, 25.6, 'g'], [42, 14.8, 'g'], [27, 5.7, 'g'], [11, 28.2, 'g'], [12, 3.3, CANTEEN], [27, 21, TINVEST], [6, 13.5, BUNDLE], [38, 31.7, TANK], [36.4, 10.4, CANTEEN]],
    home: [10, 13.4],
    gold: [42, 14.6],
  },
  {
    id: 'frost',
    name: 'Frostbite Pass',
    line: 'Snow up top, blue ice below, and slippery all over.',
    look: 'snow',
    w: 96,
    h: 42,
    slick: 0.32,
    land: [[0, 33], [5, 31], [13, 17], [21, 16], [27, 22], [33.6, 21.6], [39, 11], [48, 9.6]],
    cliff: [[0, 40], [20, 32], [34, 29], [48, 25]],
    open: [
      ['s', 13, 13, 24, 12, 1.8], ['c', 25, 12, 3.4], ['s', 25, 12, 36, 7, 1.7], ['s', 16, 18, 13, 13, 1.7],
      ['s', 25, 10, 20, 4.6, 1.7], ['b', 14, 4.8, 7, 2.6, 1.8], ['s', 20, 4.4, 34, 4, 1.6], ['b', 48, 4.4, 9, 2.6, 1.8],
      ['s', 34, 4, 40, 4.4, 1.7], ['s', 36, 7, 37, 12, 1.8], ['s', 29.6, 23, 29.6, 14, 1.6], ['s', 29.6, 14, 26, 12, 1.6], ['s', 48, 6, 48, 11, 1.8],
    ],
    rock: [['b', 42, 19.4, 3.4, 0.85, 0.8], ['b', 48, 26.6, 4.6, 0.95, 0.9], ['b', 20.5, 24.4, 3, 0.8, 0.75], ['b', 48, 13.6, 1.5, 0.6, 0.55]],
    plat: [[35.8, 25.6, 3], [14.4, 22.6, 2.8], [48, 20.4, 3.2], [40.4, 13.4, 2.4], [25, 11.2, 2.8]],
    spawn: [[6, 31.6, 0], [18, 17, 0], [32.6, 22.6, 0], [12, 2.6, 0], [25, 9, 0], [20.5, 25.8, 0], [42, 20.8, 0], [48, 28.2, 2], [43, 2.4, 0]],
    items: [[48, 28, 'g'], [48, 14.8, 'g'], [42, 20.7, 'g'], [13, 2.5, 'g'], [20.5, 25.6, 'g'], [25, 11.8, CANTEEN], [42, 2.3, TINVEST], [33, 22.4, BUNDLE], [48, 21, TANK], [18, 16.9, CANTEEN]],
    home: [18, 17],
    gold: [48, 2.4],
  },
  {
    id: 'cedar',
    name: 'Cedar Falls',
    line: 'Tall trees, wet rock and a sawmill nobody runs any more.',
    look: 'forest',
    w: 90,
    h: 40,
    land: [[0, 27], [5, 25], [11, 15], [19, 14], [24, 10], [31, 9.6], [36, 15], [41, 15.6], [45, 15.2]],
    cliff: [[0, 32], [16, 26], [30, 24], [45, 30]],
    open: [
      ['s', 8, 11, 20, 8.6, 1.75], ['c', 8, 11.2, 2.8], ['s', 8, 11, 7, 18, 1.6], ['s', 20, 8.6, 26, 11, 1.6],
      ['s', 10, 9, 16, 4.4, 1.6], ['b', 19, 4.4, 5, 2.4, 1.7], ['s', 23, 4, 38, 5.4, 1.65], ['b', 45, 7.6, 7.4, 4.6, 2.4],
      ['s', 38, 8, 29, 9.8, 1.7], ['s', 45, 10, 45, 16.4, 1.9],
    ],
    rock: [['b', 45, 23.4, 4.4, 0.9, 0.85], ['b', 28, 18.4, 3.6, 0.85, 0.8], ['b', 45, 6.6, 2.2, 0.65, 0.6], ['b', 16.5, 21.4, 2.6, 0.75, 0.7]],
    plat: [[36.8, 21, 3.4], [22, 15.4, 3], [45, 17.6, 3], [36.4, 26.6, 2.8], [24.4, 24, 2.8]],
    spawn: [[6, 25.6, 0], [16, 15, 0], [8, 9, 0], [19, 2.5, 0], [28, 19.8, 0], [30, 10.4, 0], [39, 3.6, 0], [45, 24.8, 2], [38.6, 16.4, 0]],
    items: [[45, 24.7, 'g'], [45, 7.8, 'g'], [28, 19.6, 'g'], [19, 2.4, 'g'], [16.5, 22.6, 'g'], [40, 3.5, CANTEEN], [30.4, 10.3, TINVEST], [13, 15.2, BUNDLE], [36.4, 27.2, TANK], [8, 9, CANTEEN]],
    home: [15.5, 15],
    gold: [45, 3.4],
  },
]; // prettier-ignore

const made = new Map();
/** Builds a map by its place in the list (once). */
export function mapAt(i) {
  i = clamp(i | 0, 0, DEFS.length - 1);
  if (!made.has(i)) made.set(i, build(DEFS[i], i));
  return made.get(i);
}
export const MAPS = DEFS.map(({ id, name, line, look }) => ({ id, name, line, look }));

function build(d, i) {
  const { w, h } = d;
  const land = d.land && curve(d.land.concat(d.land.map(([x, y]) => [w - x, y]).reverse().filter(([x]) => x > w / 2))); // prettier-ignore
  const cliff = curve(d.cliff.concat(d.cliff.map(([x, y]) => [w - x, y]).reverse().filter(([x]) => x > w / 2))); // prettier-ignore
  const open = both(w, d.open);
  const rock = both(w, d.rock);
  const seed = i * 1.7 + 0.6;
  // before anything was dug out: only the lie of the land
  const ground = (x, y) => (land ? (y - land(x)) * 0.72 : -9);
  const raw = (x, y) => {
    let v = ground(x, y);
    for (const s of open) v = max(v, inside(s, x, y));
    v += wob(x, y, seed) * 0.34;
    for (const s of rock) v = min(v, -inside(s, x, y) + wob(x * 1.4, y, seed + 2) * 0.16);
    // the edges of the world are rock (the sky is open)
    v = min(v, x - 1.2 + wob(y, 3, 1) * 0.4, w - 1.2 - x + wob(y, 5, 2) * 0.4, y - 0.9);
    if (!land) v = min(v, h - 1 - y);
    return v;
  };
  const nx = floor(w / CELL) + 1;
  const ny = floor((h + 10) / CELL) + 1;
  const f = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) f[j * nx + k] = raw(k * CELL, j * CELL);
  const M = {
    i,
    id: d.id,
    name: d.name,
    look: d.look,
    slick: d.slick || 0,
    w,
    h,
    top: h + 4, // nobody flies higher
    nx,
    ny,
    f,
    raw,
    land,
    cliff,
    ground,
    // wooden ledges you can jump up through: x, y, half their width
    plat: spots(w, d.plat).map(([x, y, l]) => ({ x, y, l: l / 2 + 0.3 })),
    /** How far the nearest rock is from here (minus: inside it). */
    at(x, y) {
      const u = clamp(x / CELL, 0, nx - 1.001);
      const v = clamp(y / CELL, 0, ny - 1.001);
      const a = u | 0;
      const b = v | 0;
      const s = u - a;
      const t = v - b;
      const k = b * nx + a;
      return (f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[k + nx] * (1 - s) + f[k + nx + 1] * s) * t;
    },
    /** Which way is out of the rock: writes a unit vector. */
    out(x, y, o) {
      const e = 0.22;
      const a = M.at(x + e, y) - M.at(x - e, y);
      const b = M.at(x, y + e) - M.at(x, y - e);
      const l = hypot(a, b) || 1;
      o.x = a / l;
      o.y = b / l;
      return o;
    },
    /** How far a straight line gets before it meets rock (up to its whole length). */
    ray(ax, ay, bx, by, r = 0) {
      const L = hypot(bx - ax, by - ay);
      if (L < 1e-6) return 0;
      const ux = (bx - ax) / L;
      const uy = (by - ay) / L;
      let t = 0;
      for (let n = 0; n < 160 && t < L; n++) {
        const q = M.at(ax + ux * t, ay + uy * t) - r;
        if (q < 0.03) return t;
        t += max(0.09, q * 0.62);
      }
      return min(t, L);
    },
    clear: (ax, ay, bx, by, r = 0) => M.ray(ax, ay, bx, by, r) >= hypot(bx - ax, by - ay) - 0.02,
    /** The first floor below a spot: rock or a wooden ledge. */
    floor(x, y) {
      let best = 0;
      for (let q = y; q > 0; q -= 0.1)
        if (M.at(x, q) < 0.02) {
          best = q;
          break;
        }
      for (const p of M.plat) if (abs(x - p.x) < p.l && p.y <= y + 0.05 && p.y > best) best = p.y;
      return best;
    },
  };
  const drop = ([x, y, ...r]) => [x, M.floor(x, y + 1.2) + 0.02, ...r];
  // spawn: x, y, team (0 left, 1 right, 2 either)
  M.spawn = spots(w, d.spawn).map(drop).map(([x, y, t]) => ({ x, y, team: t === 2 ? 2 : x < w / 2 ? 0 : 1 })); // prettier-ignore
  M.items = spots(w, d.items).map(drop).map(([x, y, what]) => ({ x, y: y + 0.05, gun: what === 'g', what })); // prettier-ignore
  M.home = [d.home, [w - d.home[0], d.home[1]]].map(drop).map(([x, y]) => ({ x, y }));
  const [gx, gy] = drop(d.gold);
  M.gold = { x: gx, y: gy };
  M.nav = navOf(M);
  return M;
}

/* ---------------- where a body can go: squares of one metre, and the ways between them ---------------- */
export const NAV = 1;
function navOf(M) {
  const w = floor(M.w / NAV);
  const h = floor(M.top / NAV);
  const ok = new Uint8Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * NAV;
      const y = (j + 0.5) * NAV;
      if (M.at(x, y) > 0.62) ok[j * w + i] = 1;
    }
  return { w, h, ok };
}
