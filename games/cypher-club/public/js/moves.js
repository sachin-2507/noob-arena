// The moves. Each one writes a pose (see rig.js for the names) for a time t in counts, so everyone on the floor lands
// on the beat together. Loops go on until the dancer does something else; the others have a length in counts.
import { rest } from './pose.js';

const { sin, cos, PI, abs, floor, max, min, exp } = Math;
const TAU = PI * 2;
const fr = (x) => x - floor(x);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 1 on every count, 0 half way between. */
const down = (t) => (0.5 + 0.5 * cos(TAU * t)) ** 1.35;
/** A sharp hit on every count that rings off. */
const hit = (t, k = 7) => exp(-fr(t) * k) * ss(0, 0.05, fr(t));
const bump = (x, w) => exp(-((x / w) ** 2));

/* 'time value, time value ...' to a smooth curve that never overshoots its points. len: it repeats. */
function curve(text, len = 0) {
  const p = text
    .split(',')
    .map((q) => q.trim().split(/\s+/).map(Number))
    .sort((a, b) => a[0] - b[0]);
  if (p.some((q) => q.length !== 2 || q.some(Number.isNaN))) throw new Error(`bad curve ${text}`);
  if (len) {
    const n = p.length;
    const [a, b] = [p[n - 1], p[n - 2] || p[n - 1]];
    const [c, d] = [p[0], p[1] || p[0]];
    p.unshift([b[0] - len, b[1]], [a[0] - len, a[1]]);
    p.push([c[0] + len, c[1]], [d[0] + len, d[1]]);
    p.sort((x, y) => x[0] - y[0]);
  }
  const n = p.length;
  const m = p.map((q, i) => {
    if (!i || i === n - 1) return 0;
    const l = (q[1] - p[i - 1][1]) / (q[0] - p[i - 1][0] || 1e-6);
    const r = (p[i + 1][1] - q[1]) / (p[i + 1][0] - q[0] || 1e-6);
    if (l * r <= 0) return 0;
    const v = (l + r) / 2;
    return Math.sign(v) * min(abs(v), 3 * abs(l), 3 * abs(r));
  });
  return (t) => {
    if (len) t = t - floor(t / len) * len;
    if (t <= p[0][0]) return p[0][1];
    if (t >= p[n - 1][0]) return p[n - 1][1];
    let i = 0;
    while (t > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0];
    const u = (t - p[i][0]) / h;
    const [u2, u3] = [u * u, u * u * u];
    return (
      p[i][1] * (2 * u3 - 3 * u2 + 1) +
      m[i] * h * (u3 - 2 * u2 + u) +
      p[i + 1][1] * (3 * u2 - 2 * u3) +
      m[i + 1] * h * (u3 - u2)
    );
  };
}
/** Curves for many joints at once. A name without its side (f.x, a.y) sets both sides. */
function keys(o, len = 0) {
  const list = [];
  for (const [k, text] of Object.entries(o)) {
    const f = curve(String(text), len);
    if (k[1] === '.') list.push([`${k[0]}L${k[2]}`, f], [`${k[0]}R${k[2]}`, f]);
    else list.push([k, f]);
  }
  return (t, c) => {
    for (const [k, f] of list) c[k] = f(t);
  };
}
const loop = (len, o, more) => {
  const k = keys(o, len);
  return (t, c, x) => {
    k(t, c);
    more?.(t, c, x);
  };
};
const once = (o, more) => loop(0, o, more);

/** The knees give on every count, the chest and the head go with them: what every groove stands on. */
function bob(t, c, a = 1) {
  const d = down(t);
  const l = down(t - 0.09); // the head comes a touch later
  c.hy = -0.05 - 0.062 * a * d;
  c.sp = 0.05 + 0.07 * a * d;
  c.cp = 0.02 + 0.07 * a * d;
  c.np = -0.03 + 0.2 * a * l;
  c.aLs = c.aRs = 0.35 * a * (1 - d);
}
const hands = (c, x, y, z, e = 0) => {
  c.aLx = c.aRx = x;
  c.aLy = c.aRy = y;
  c.aLz = c.aRz = z;
  c.aLe = c.aRe = e;
};

/* ================================ grooves ================================ */
function nod(t, c) {
  bob(t, c, 0.55);
  const s = sin((PI * t) / 4);
  c.hx = 0.035 * s;
  c.hr = -0.05 * s;
  c.sr = 0.05 * s;
  hands(c, 0.27, -0.17, 0.09);
  c.aLz = 0.09 + 0.03 * sin(PI * t);
  c.aRz = 0.09 - 0.03 * sin(PI * t);
}
function bounce(t, c) {
  bob(t, c, 1.15);
  const w = sin((PI * t) / 2);
  const f = sin(PI * t);
  c.hx = 0.055 * w;
  c.hr = -0.09 * w;
  c.sr = 0.11 * w;
  c.cw = 0.24 * f;
  c.nw = -0.12 * f;
  c.nr = 0.07 * w;
  c.fLx = c.fRx = 0.19;
  c.fLw = c.fRw = 0.32;
  c.fLp = 0.42 * max(0, -w) * (1 - down(t));
  c.fRp = 0.42 * max(0, w) * (1 - down(t));
  hands(c, 0.27, -0.03, 0.24, 0.12);
  c.aLz = 0.23 + 0.11 * f;
  c.aRz = 0.23 - 0.11 * f;
  c.aLy = -0.02 + 0.07 * f - 0.06 * down(t - 0.06);
  c.aRy = -0.02 - 0.07 * f - 0.06 * down(t - 0.06);
  c.aLh = 0.3;
  c.aRh = 0.3;
}
const twoStep = loop(
  4,
  {
    fRx: '0 .36, 2.4 .36, 3 -.1, 3.5 -.1',
    fRy: '0 0, 2.4 0, 2.7 .06, 3 0, 3.5 0, 3.76 .07',
    fRp: '0 0, 2.35 0, 2.6 .5, 3 .45, 3.5 .4, 3.9 0',
    fRz: '0 0, 2.4 0, 3 .05, 3.5 .05',
    fLx: '0 .36, .4 .36, 1 -.1, 1.5 -.1, 2 .36',
    fLy: '0 0, .4 0, .7 .06, 1 0, 1.5 0, 1.76 .07, 2 0',
    fLp: '0 0, .35 0, .6 .5, 1 .45, 1.5 .4, 1.9 0',
    fLz: '0 0, .4 0, 1 .05, 1.5 .05, 2 0',
    hx: '.2 -.13, 1 -.2, 2.2 .13, 3 .2',
    hw: '0 .1, 1 -.22, 2 -.1, 3 .22',
    aLx: '0 .5, 1 .06, 2 .5, 3 .06',
    aRx: '0 .5, 1 .06, 2 .5, 3 .06',
    aLy: '0 .02, 1 .06, 2 .02, 3 .06',
    aRy: '0 .02, 1 .06, 2 .02, 3 .06',
    aLz: '0 .12, 1 .3, 2 .12, 3 .3',
    aRz: '0 .12, 1 .3, 2 .12, 3 .3',
  },
  (t, c) => {
    const k = [c.hx, c.hw];
    bob(t, c, 0.9);
    [c.hx, c.hw] = k;
    c.sr = 0.5 * c.hx;
    c.hr = -0.3 * c.hx;
    c.cw = -0.6 * c.hw;
    c.nw = -0.4 * c.hw;
    c.aLe = c.aRe = 0.25;
  },
);
function rock(t, c) {
  bob(t, c, 0.8);
  // sink into one side, hold it, roll through to the other
  const s = clamp(1.45 * sin((PI * t) / 2), -1, 1);
  const q = clamp(1.45 * sin((PI * (t - 0.18)) / 2), -1, 1);
  c.fLx = c.fRx = 0.25;
  c.fLw = c.fRw = 0.35;
  c.hx = 0.13 * s;
  c.hy -= 0.045;
  c.hr = 0.05 * s;
  c.sr = -0.17 * s;
  c.cr = -0.2 * q;
  c.cw = 0.3 * q;
  c.nr = 0.18 * q;
  c.nw = 0.18 * q;
  c.fLp = 0.55 * max(0, -s);
  c.fRp = 0.55 * max(0, s);
  c.aLx = 0.3 + 0.08 * q;
  c.aLy = -0.12 + 0.2 * max(0, q);
  c.aLz = 0.2 + 0.1 * q;
  c.aRx = 0.3 - 0.08 * q;
  c.aRy = -0.12 + 0.2 * max(0, -q);
  c.aRz = 0.2 - 0.1 * q;
  c.aLe = 0.35;
  c.aRe = 0.35;
}
const running = loop(
  2,
  {
    fLz: '0 .24, .5 .02, 1 -.24, 1.5 .16',
    fLy: '0 0, 1 0, 1.5 .34, 1.8 .14',
    fLp: '0 0, .5 0, 1 .7, 1.5 .35',
    fRz: '1 .24, 1.5 .02, 0 -.24, .5 .16',
    fRy: '1 0, 0 0, .5 .34, .8 .14',
    fRp: '1 0, 1.5 0, 0 .7, .5 .35',
    aLz: '0 -.02, .5 .32, 1 .1, 1.5 .3',
    aLy: '0 -.08, .5 .12, 1 -.06, 1.5 .1',
    aRz: '0 .1, .5 .3, 1 -.02, 1.5 .32',
    aRy: '0 -.06, .5 .1, 1 -.08, 1.5 .12',
  },
  (t, c) => {
    const d = down(t);
    c.hy = -0.075 - 0.06 * d;
    c.sp = 0.16 + 0.1 * d;
    c.cp = 0.04;
    c.np = -0.1 + 0.12 * down(t - 0.1);
    c.cw = -0.16 * sin(PI * t);
    c.aLx = c.aRx = 0.25;
    c.aLe = c.aRe = 0.3;
    c.fLw = c.fRw = 0.05;
  },
);
function cabbage(t, c) {
  bob(t, c, 1);
  const a = PI * t;
  const [x, z] = [0.15 * cos(a), 0.12 * sin(a)];
  c.fLx = c.fRx = 0.2;
  c.hx = -0.05 * cos(a - 0.5);
  c.hz = -0.03 * sin(a);
  c.hw = -0.14 * cos(a);
  c.cw = 0.3 * cos(a - 0.25);
  c.cr = 0.09 * sin(a);
  hands(c, 0.05, 0.05 + 0.03 * sin(a), 0.33, 0.75);
  c.aLx = 0.055 + x;
  c.aRx = 0.055 - x;
  c.aLz = c.aRz = 0.32 + z;
}
function wave(t, c) {
  bob(t, c, 0.45);
  const T = fr(t / 4) * 4;
  const g = (at, w = 0.34) => bump(((T - at + 6) % 4) - 2, w);
  hands(c, 0.63, 0.24, 0.1, 0.45);
  c.aLh = -0.95 * g(0.1) + 0.8 * g(0.45);
  c.aLy = 0.2 + 0.2 * g(0.42);
  c.aLx = 0.65 - 0.12 * g(0.6);
  c.aLe = 0.35 + 0.65 * g(0.75);
  c.aLs = 1.6 * g(1.1);
  c.cr = -0.16 * g(1.05) + 0.16 * g(1.75);
  c.sr = 0.08 * g(1.3) - 0.08 * g(1.6);
  c.cp = 0.02 - 0.18 * g(1.4, 0.3);
  c.aRs = 1.6 * g(1.7);
  c.aRe = 0.35 + 0.65 * g(2.05);
  c.aRx = 0.65 - 0.12 * g(2.2);
  c.aRy = 0.2 + 0.2 * g(2.4);
  c.aRh = 0.8 * g(2.4) - 0.95 * g(2.75);
  c.nw = curveWave(T);
  c.hx = 0.05 * sin((TAU * T) / 4 - 1.1);
}
const curveWave = curve('0 .75, .9 .5, 1.4 0, 1.9 -.5, 2.8 -.75, 3.4 -.2', 4);
/* Eight stops, one a count: quick to get there, a shiver, then dead still. */
const STOPS = [
  { aLx: 0.24, aLy: 0.02, aLz: 0.28, aRx: 0.24, aRy: 0.02, aRz: 0.28, nw: 0, cw: 0 },
  { aLx: 0.24, aLy: 0.3, aLz: 0.24, aRx: 0.24, aRy: 0.02, aRz: 0.28, nw: 0.7, cw: 0.35, aLe: 0.3 },
  { aLx: 0.24, aLy: 0.02, aLz: 0.28, aRx: 0.24, aRy: 0.3, aRz: 0.24, nw: -0.7, cw: -0.35, aRe: 0.3 },
  { aLx: 0.42, aLy: 0.0, aLz: 0.08, aRx: 0.42, aRy: 0.0, aRz: 0.08, nw: 0, cw: 0, aLe: 1, aRe: 1, sp: 0.5 },
  {
    aLx: 0.42,
    aLy: 0.0,
    aLz: 0.08,
    aRx: 0.42,
    aRy: 0.0,
    aRz: 0.08,
    nw: 0.5,
    cw: 0.5,
    aLe: 1,
    aRe: 1,
    sr: 0.25,
  },
  {
    aLx: 0.42,
    aLy: 0.0,
    aLz: 0.08,
    aRx: 0.42,
    aRy: 0.0,
    aRz: 0.08,
    nw: -0.5,
    cw: -0.5,
    aLe: 1,
    aRe: 1,
    sr: -0.25,
  },
  { aLx: 0.45, aLy: 0.46, aLz: 0.05, aRx: 0.45, aRy: 0.02, aRz: 0.05, nw: 0.4, cw: 0, aLe: 0.9, aRe: 0.9 },
  { aLx: 0.45, aLy: 0.02, aLz: 0.05, aRx: 0.45, aRy: 0.46, aRz: 0.05, nw: -0.4, cw: 0, aLe: 0.9, aRe: 0.9 },
];
function robot(t, c) {
  const n = floor(t);
  const [a, b] = [STOPS[(n + 7) % 8], STOPS[((n % 8) + 8) % 8]];
  const u = fr(t);
  const k = ss(0, 0.17, u);
  const shiver = 0.05 * exp(-max(0, u - 0.15) * 14) * sin(u * 75) * (u > 0.15 ? 1 : 0);
  for (const key of ['aLx', 'aLy', 'aLz', 'aRx', 'aRy', 'aRz', 'nw', 'cw', 'aLe', 'aRe', 'sp', 'sr'])
    c[key] = lerp(a[key] ?? 0, b[key] ?? 0, k) + shiver * (key[0] === 'a' ? 0.4 : 1);
  c.hy = -0.03 - 0.03 * exp(-u * 6);
  c.np = -0.05;
  c.fLx = c.fRx = 0.13;
  c.fLw = c.fRw = 0.05;
}
/* The T-step: the standing foot swivels along on heel and toe, the other kicks out and in. */
function shuffle(t, c) {
  const L = ((t % 8) + 8) % 8;
  const left = L < 4;
  const u = L % 4;
  const x = 0.42 * (left ? lerp(-1, 1, u / 4) : lerp(1, -1, u / 4));
  const d = down(t);
  const [A, B] = left ? ['L', 'R'] : ['R', 'L']; // A stands and swivels, B kicks
  const s = left ? 1 : -1;
  const sw = sin(TAU * t - 0.4);
  c.hx = x;
  c.hy = -0.06 - 0.04 * d;
  c.sp = 0.1;
  c[`f${A}x`] = 0.05 + s * x;
  c[`f${A}w`] = 0.1 + 0.55 * sw;
  c[`f${A}p`] = 0.22 * max(0, sw);
  c[`f${A}z`] = 0;
  const k = 1 - d;
  c[`f${B}x`] = 0.13 + 0.3 * k - s * x;
  c[`f${B}y`] = 0.17 * k;
  c[`f${B}p`] = 0.25 - 0.4 * k;
  c[`f${B}w`] = 0.35 * k;
  c[`f${B}z`] = 0.04 + 0.05 * k;
  c.sr = -0.08 * s + 0.07 * s * k;
  c.cw = 0.22 * sw * s;
  c.np = 0.08 * d;
  c.nw = -0.15 * sw * s;
  hands(c, 0.32, 0.0, 0.18, 0.4);
  c.aLx = 0.3 + 0.16 * k;
  c.aRx = 0.3 + 0.16 * k;
  c.aLy = 0.0 + 0.12 * k;
  c.aRy = 0.0 + 0.12 * k;
}
function bhangra(t, c) {
  const L = ((t % 4) + 4) % 4;
  const d = down(t);
  const up = (at) => bump(((L - at + 6) % 4) - 2, 0.42);
  const [l, r] = [up(0.5), up(2.5)]; // a knee comes up after the first and the third count
  c.hy = -0.03 - 0.07 * d + 0.035 * (l + r);
  c.hx = -0.07 * l + 0.07 * r;
  c.hw = 0.16 * (l - r);
  c.hr = 0.05 * (l - r);
  c.fLx = c.fRx = 0.15;
  c.fLw = c.fRw = 0.3;
  c.fLy = 0.34 * l;
  c.fLz = 0.2 * l;
  c.fLp = 0.35 * l;
  c.fRy = 0.34 * r;
  c.fRz = 0.2 * r;
  c.fRp = 0.35 * r;
  const sh = down(t * 2); // the shoulders go twice as fast
  hands(c, 0.33, 0.6 + 0.07 * sh, 0.13, 0.95);
  c.aLs = c.aRs = 1.3 * sh;
  c.aLh = 0.5 * sin(TAU * t);
  c.aRh = 0.5 * sin(TAU * t);
  c.sr = 0.07 * (r - l);
  c.cp = -0.06;
  c.np = -0.1 + 0.1 * d;
  c.nr = 0.12 * sin((PI * t) / 2);
}
function naagin(t, c) {
  const a = (PI * t) / 2;
  const sink = 0.5 - 0.5 * cos((PI * t) / 4); // down over four counts and up again
  c.hy = -0.1 - 0.2 * sink + 0.015 * down(t);
  c.fLx = c.fRx = 0.2;
  c.fLw = c.fRw = 0.45;
  c.fLk = c.fRk = 0.2;
  c.hx = 0.11 * sin(a);
  c.hr = 0.16 * sin(a);
  c.sr = -0.3 * sin(a - 0.35);
  c.cr = 0.28 * sin(a - 0.9);
  c.cw = 0.25 * sin(a - 0.5);
  c.sp = 0.05 - 0.1 * sink;
  c.nr = -0.2 * sin(a - 1.4);
  c.nw = 0.3 * sin(a - 0.9);
  c.np = -0.12;
  // both hands together over the head: the hood of the cobra
  const sway = 0.09 * sin(a - 1.4);
  c.aLx = 0.03 + sway;
  c.aRx = 0.03 - sway;
  c.aLy = c.aRy = 0.62 + 0.03 * sin(a * 2);
  c.aLz = c.aRz = 0.27;
  c.aLe = c.aRe = 0.75;
  c.aLh = -0.5;
  c.aRh = -0.5;
}
function handsUp(t, c) {
  bob(t, c, 1);
  const L = ((t % 8) + 8) % 8;
  const both = ss(3.6, 4, L) * (1 - ss(7.6, 8, L));
  const w = sin((PI * t) / 2);
  c.fLx = c.fRx = 0.17;
  // four counts pumping one hand at the stage, four waving both
  const d = down(t - 0.04);
  hands(c, 0.27, -0.08, 0.16, 0.1);
  c.aRx = lerp(0.2, 0.3 - 0.14 * w, both);
  c.aRy = lerp(0.72 - 0.17 * d, 0.7, both);
  c.aRz = lerp(0.12 + 0.24 * d, 0.1, both);
  c.aRe = 0.5;
  c.aRh = lerp(0.4 * d, 0, both);
  c.aLx = lerp(0.27, 0.3 + 0.14 * w, both);
  c.aLy = lerp(-0.08, 0.7, both);
  c.aLz = lerp(0.16, 0.1, both);
  c.aLe = lerp(0.1, 0.5, both);
  c.sr = -0.12 * w * both;
  c.cr = -0.1 * w * both;
  c.hx = 0.05 * w * both;
  c.cw = 0.22 * (1 - both);
  c.np -= 0.12;
}
const chest = loop(
  4,
  {
    fRy: '0 0, 2.3 0, 2.75 .2, 3 0, 3.4 0, 3.75 .24',
    fLy: '0 0, .4 0, .75 .22, 1 0, 1.4 0, 1.75 .22, 2 0',
    fRx: '0 .28, 3 .28',
    fLx: '0 .28, 2 .28',
    fRz: '0 .08, 2.5 .02',
    fLz: '0 -.02, 2 .08, 3 .02',
    aLx: '0 .48, .5 .3, 1 .14, 1.5 .3, 2 .5, 2.6 .3, 3 .2, 3.6 .3',
    aRx: '0 .5, .5 .3, 1 .2, 1.5 .3, 2 .48, 2.6 .3, 3 .14, 3.6 .3',
    aLy: '0 -.1, .5 .3, 1 .26, 1.5 .34, 2 -.1, 2.5 .32, 3 .2, 3.6 .44',
    aRy: '0 -.1, .5 .32, 1 .2, 1.5 .44, 2 -.1, 2.5 .3, 3 .26, 3.6 .34',
    aLz: '0 .02, .5 .2, 1 .4, 1.5 .16, 2 .02, 2.6 .2, 3 .26, 3.6 .14',
    aRz: '0 .02, .5 .2, 1 .26, 1.5 .14, 2 .02, 2.6 .2, 3 .4, 3.6 .16',
  },
  (t, c) => {
    const h = hit(t, 6);
    c.hy = -0.13 - 0.06 * h;
    c.fLw = c.fRw = 0.4;
    c.sp = 0.24 - 0.12 * h;
    c.cp = 0.2 - 0.55 * h; // the chest cracks out on the count
    c.np = 0.05 + 0.25 * h;
    c.cw = 0.28 * sin(PI * t);
    c.aLe = c.aRe = 0.75;
    c.aLs = c.aRs = 0.6 * h;
  },
);
const topRock = loop(
  4,
  {
    fRx: '0 -.13, .4 -.13, 1 .17, 3.55 .17',
    fRz: '0 .27, .4 .27, 1 -.03, 3.55 -.03',
    fRy: '0 0, .4 0, .7 .1, 1 0, 3.5 0, 3.78 .13',
    fRp: '0 -.25, .15 0, .4 .1, 1 .35, 1.5 0, 3.5 .2',
    fLx: '1.5 .17, 2 -.13, 2.4 -.13, 3 .17',
    fLz: '1.55 -.03, 2 .27, 2.4 .27, 3 -.03',
    fLy: '1.5 0, 1.78 .13, 2 0, 2.4 0, 2.7 .1, 3 0',
    fLp: '1.5 .2, 2 -.25, 2.15 0, 2.4 .1, 3 .35, 3.5 0',
    hw: '0 .42, 1 -.06, 2 -.42, 3 .06',
    hz: '0 .07, 1 -.03, 2 .07, 3 -.03',
    'a.x': '0 -.03, .3 -.03, 1 .52, 1.3 .52, 2 -.03, 2.3 -.03, 3 .52, 3.3 .52',
    'a.y': '0 .1, 1 .12, 2 .1, 3 .12',
    'a.z': '0 .27, 1 .16, 2 .27, 3 .16',
  },
  (t, c) => {
    const d = down(t);
    c.hy = -0.075 - 0.05 * d + 0.02 * down(t + 0.5);
    c.sp = 0.16 + 0.04 * d;
    c.cp = 0.05 - 0.12 * down((t - 1) / 2);
    c.cw = -0.5 * c.hw;
    c.nw = -0.4 * c.hw;
    c.np = 0.02;
    c.aLe = c.aRe = 0.55;
    c.aLy += 0.03;
    c.aRy -= 0.03;
  },
);
const tri = (t) => {
  const u = fr(t / 2) * 2;
  return u < 1 ? 1 - 2 * u : 2 * u - 3;
};
export const GLIDE = 0.36; // metres a count
function moonwalk(t, c) {
  const l = tri(t); // the flat foot is dragged back while the other stands on its toes
  const u = fr(t / 2) * 2;
  const toe = (a) => ss(0.9, 1.05, a) * (1 - ss(1.88, 2, a));
  const A = GLIDE / 2;
  c.fLz = A * l;
  c.fRz = -A * l;
  c.fLp = 0.85 * toe(u);
  c.fRp = 0.85 * toe((u + 1) % 2);
  c.fLx = c.fRx = 0.08;
  c.fLw = c.fRw = 0.04;
  c.hy = -0.055;
  c.hz = 0.02;
  c.sp = 0.1;
  c.np = 0.14 + 0.05 * down(t);
  c.cw = 0.09 * l;
  c.sw = -0.05 * l;
  hands(c, 0.25, -0.17, 0.06);
  c.aLz = 0.05 - 0.13 * l;
  // the other hand on the brim
  c.aRx = -0.02;
  c.aRy = 0.55;
  c.aRz = 0.2;
  c.aRe = 0.8;
}

/* ================================ footwork and floor ================================ */
const spin = once({
  hw: '0 0, .7 -.5, 1 0',
  ry: '0 0, .72 0, 1.05 1.6, 2.5 11.4, 3 12.566',
  hy: '0 -.03, .6 -.16, 1.1 -.03, 2.5 -.03, 3 -.17, 3.5 -.1, 4 -.05',
  cw: '0 0, .7 -.4, 1 .2, 3 0',
  sp: '0 .05, .6 .16, 1.1 0, 2.6 0, 3 -.12, 4 0',
  sr: '0 0, 2.7 0, 3 .16, 3.6 .14, 4 0',
  np: '0 0, 1.2 -.05, 2.7 -.05, 3.05 .22, 4 .05',
  fLx: '0 .12, 1 .05, 2.6 .05, 3 .24, 4 .2',
  fLp: '0 0, .8 0, 1.1 .55, 2.6 .5, 2.95 0',
  fRx: '0 .12, .7 .3, 1.1 .03, 2.6 .03, 3 .26, 4 .2',
  fRy: '0 0, .3 .05, .7 0, .95 .06, 1.2 .16, 2.6 .14, 2.95 0',
  fRz: '0 0, .7 .05, 1.2 .1, 2.6 .08, 3 .1',
  fRp: '0 0, 1.2 .5, 2.6 .5, 3 0',
  aLx: '0 .27, .7 .56, 1.15 -.03, 2.55 -.03, 3 .06, 3.6 .06, 4 .24',
  aLy: '0 -.1, .7 .1, 1.15 .12, 2.55 .12, 3 .13, 3.6 .13, 4 -.05',
  aLz: '0 .15, .7 -.05, 1.15 .24, 2.55 .24, 3 .24, 4 .18',
  aRx: '0 .27, .7 .1, 1.15 -.03, 2.55 -.03, 3 .6, 3.6 .58, 4 .24',
  aRy: '0 -.1, .7 .1, 1.15 .06, 2.55 .06, 3 .42, 3.6 .4, 4 -.05',
  aRz: '0 .15, .7 .34, 1.15 .24, 2.55 .24, 3 .2, 4 .18',
  'a.e': '0 .1, 1 .5, 3 .4, 4 .1',
});
/* Six steps round your own hands, half a count each. */
const sixStep = loop(
  3,
  {
    hy: '0 -.6, .5 -.66, 1 -.62, 1.5 -.5, 2 -.6, 2.5 -.66',
    hp: '0 .35, .5 -.35, 1 .35, 1.5 1.15, 2 .5, 2.5 -.3',
    hr: '0 0, .5 -.35, 1 -.2, 1.5 0, 2 .25, 2.5 .35',
    hz: '0 -.1, .5 -.12, 1 -.2, 1.5 -.32, 2 -.2, 2.5 -.12',
    sp: '0 .25, 1.5 .1',
    np: '0 -.3, .5 .1, 1.5 -.65, 2.5 .1',
    fLx: '0 .14, .5 -.3, 1 -.22, 1.5 .3, 2 .28, 2.5 .16',
    fLz: '0 .12, .5 .46, 1 .3, 1.5 -.95, 2 -.5, 2.5 .02',
    fLy: '0 0, .25 .07, .5 0, 1 0, 1.25 .09, 1.5 0, 1.75 .07, 2 0',
    fLp: '0 .5, .5 0, 1 .3, 1.5 1, 2 .8, 2.5 .5',
    fRx: '0 .14, .5 .16, 1 .3, 1.5 .3, 2 -.22, 2.5 -.3',
    fRz: '0 .12, .5 .02, 1 -.55, 1.5 -.95, 2 .3, 2.5 .46',
    fRy: '0 0, .5 0, .75 .08, 1 0, 1.25 0, 1.75 .1, 2 0, 2.75 .07',
    fRp: '0 .5, .5 .5, 1 .8, 1.5 1, 2 .3, 2.5 0',
    'f.k': '0 .3, 1.5 0',
    aLx: '0 .3, .5 .42, 1 .3, 1.5 .24, 2 .24, 2.5 .55',
    aLy: '0 0, 2 0, 2.5 .1',
    aLz: '0 .1, .5 -.34, 1 .1, 1.5 .3, 2 .28, 2.5 .1',
    aLb: '0 1, 1.9 1, 2.3 0, 2.6 0, 3 1',
    aRx: '0 .3, .5 .55, 1 .24, 1.5 .24, 2 .3, 2.5 .42',
    aRy: '0 0, .5 .1, 1 0',
    aRz: '0 .1, .5 .1, 1 .28, 1.5 .3, 2 .1, 2.5 -.34',
    aRb: '0 1, .3 0, .6 0, .95 1, 2.9 1',
  },
  (t, c) => {
    c.ry = (-TAU * t) / 3;
  },
);
/* Down on one hand, then round and round over the shoulders with the legs wide, and up again. */
const millIn = once({
  hy: '0 -.05, .6 -.35, 1.2 -.72, 1.6 -.78, 8.4 -.78, 9.1 -.6, 9.6 -.25, 10 -.05',
  gnd: '0 0, 1 0, 1.5 1, 8.3 1, 8.9 0',
  hz: '0 0, 1.3 -.1, 8.4 -.1, 9.4 0',
  'f.b': '0 0, .8 0, 1.4 1, 8.3 1, 9 0',
});
function windmill(t, c) {
  millIn(t, c);
  const a = clamp((t - 1.1) / 7.4) * 5; // turns
  const k = ss(0.7, 1.5, t) * (1 - ss(8.2, 9.2, t));
  const u = a * TAU;
  c.ry = -u * 1.0;
  c.hs = u * k + (t > 5 ? TAU * 5 * (1 - k) : 0);
  // tipped onto the shoulders so the legs swing clear of the floor
  c.hp = lerp(t < 5 ? 0.35 * ss(0, 1, t) : 0.5 * (1 - ss(9, 10, t)), -PI / 2 - 0.42 - 0.12 * cos(u), k);
  c.sp = 0.12 + 0.22 * k * cos(u);
  c.np = 0.35 * k * max(0, cos(u)) - 0.1;
  const v = 0.62;
  const kick = 0.1 * sin(u);
  c.fLx = lerp(0.18, v, k);
  c.fRx = lerp(0.18, v, k);
  c.fLy = lerp(0, -0.55 + kick, k);
  c.fRy = lerp(0, -0.55 - kick, k);
  c.fLz = lerp(0.05, 0.16 + 0.2 * sin(u + 0.6), k);
  c.fRz = lerp(0.05, 0.16 - 0.2 * sin(u - 0.6), k);
  c.fLf = c.fRf = 0.7 * k;
  c.fLp = c.fRp = 0.4 * ss(0.4, 1, t) * (1 - ss(9.2, 9.8, t));
  const early = bump(t - 1, 0.5) + bump(t - 8.9, 0.5);
  hands(c, lerp(0.27, 0.13, k), lerp(-0.1, -0.02, k), lerp(0.15, 0.24, k), 0.3 * k);
  c.aLb = min(1, early * 1.2);
  if (c.aLb > 0) {
    c.aLx = lerp(c.aLx, 0.3, c.aLb);
    c.aLy = lerp(c.aLy, 0, c.aLb);
    c.aLz = lerp(c.aLz, 0.25, c.aLb);
  }
}
/* Head and hands down, legs up, then let go and turn. */
const headIn = once({
  hp: '0 .1, .8 1.5, 1.5 2.3, 2.1 3.14159, 8.6 3.14159, 9.2 2.2, 9.8 1.2, 10.4 .3, 11 0',
  hy: '0 -.05, .7 -.5, 1.2 -.35, 9.4 -.35, 10 -.5, 10.6 -.2, 11 -.05',
  hz: '0 0, .8 -.12, 1.6 .05, 2.1 .16, 8.6 .16, 9.6 -.1, 10.6 0',
  gnd: '0 0, .9 0, 1.6 1, 9 1, 9.5 0',
  sp: '0 .1, .8 .5, 2.1 0, 8.6 0, 9.6 .4, 11 0',
  np: '0 0, .8 .2, 1.6 0',
  'a.b': '0 0, .5 .2, .9 1, 2.4 1, 2.8 0, 8 0, 8.4 1, 9.9 1, 10.4 0',
  'a.x': '0 .27, .9 .27, 2.4 .27, 2.9 .5, 7.8 .5, 8.4 .27, 10 .27, 11 .27',
  'a.y': '0 -.1, .9 0, 2.4 0, 2.9 .22, 7.8 .22, 8.3 0, 10 0, 11 -.17',
  'a.z': '0 .1, .9 .34, 2.4 .34, 2.9 .06, 7.8 .06, 8.4 .34, 10 .34, 11 .09',
  'f.b': '0 0, 1 0, 1.7 1, 8.9 1, 9.6 0',
  'f.p': '0 0, .8 .7, 9.6 .7, 10.6 0',
  'f.f': '0 0, 2 .8, 8.6 .8, 9.4 0',
  ry: '0 0, 2.3 0, 2.9 .8, 7.6 24.2, 8.4 25.1327',
});
const headLeg = {
  x: curve('0 .14, 1.7 .16, 2.3 .5, 4 .55, 5 .12, 6 .5, 7.4 .55, 8.6 .16, 9.6 .16'),
  y: curve('0 0, 1 0, 1.7 -.3, 2.3 -.62, 4 -.6, 5 -.8, 6 -.62, 7.4 -.6, 8.6 -.3, 9.6 0'),
  z: curve('0 0, .9 -.2, 1.7 .3, 2.3 .05, 4.6 .05, 5 .3, 6 .05, 8.6 .3, 9.6 -.15, 10.6 0'),
};
function headspin(t, c) {
  headIn(t, c);
  c.fLx = c.fRx = headLeg.x(t);
  c.fLy = c.fRy = headLeg.y(t);
  c.fLz = headLeg.z(t);
  // one leg forward, one back in the middle of it
  const s = bump(t - 5, 0.8);
  c.fRz = lerp(headLeg.z(t), -0.35, s);
  c.aLe = c.aRe = 0.5 * (1 - c.aLb);
}
const wormIn = once({
  hy: '0 -.05, .5 -.4, 1 -.6, 7.2 -.6, 7.7 -.45, 8.4 -.05',
  gnd: '0 0, .8 0, 1.2 1, 6.9 1, 7.3 0',
  'a.b': '0 0, .4 0, .8 1, 1.1 1, 1.4 0, 6.7 0, 7 1, 7.5 1, 8 0',
  'f.b': '0 0, .7 0, 1.15 1, 6.9 1, 7.3 0',
});
function worm(t, c) {
  wormIn(t, c);
  const k = ss(0.7, 1.2, t) * (1 - ss(6.9, 7.4, t));
  const a = TAU * (t - 1.25);
  c.hp = lerp(0.9 * ss(0, 0.8, t) * (1 - ss(7.4, 8.4, t)), PI / 2 + 0.3 * sin(a), k);
  c.sp = lerp(0.3 * bump(t - 0.6, 0.5), -0.34 * sin(a - 0.9), k);
  c.cp = lerp(0, -0.42 * sin(a - 1.9) - 0.12, k);
  c.np = lerp(-0.2, -0.42 + 0.25 * sin(a - 2.4), k);
  c.fLx = c.fRx = lerp(0.14, 0.09, k);
  c.fLy = c.fRy = lerp(0, -0.8, k);
  c.fLz = c.fRz = lerp(-0.35 * (bump(t - 0.7, 0.4) + bump(t - 7.4, 0.4)), -0.2 + 0.24 * sin(a + 1), k);
  c.fLf = c.fRf = 0.6;
  c.fLp = c.fRp = 0.7 * (ss(0.2, 0.7, t) - ss(7.6, 8.3, t));
  const b = c.aLb;
  hands(c, 0.27, lerp(0.1, 0, b), lerp(0.2 + 0.05 * sin(a), 0.34, b), 0.4 * (1 - b));
  if (t < 0.7 || t > 7.6) c.aLy = c.aRy = lerp(-0.12, 0, b);
}
/* Falls back flat, rolls up on the shoulders, then kicks out and lands on both feet. */
function kipUp(t, c, { sec }) {
  const T1 = 3;
  const T0 = T1 - 0.5 / sec; // off the floor half a second before it lands
  const k = keys2(T0, T1);
  const p = k(t);
  kipKeys(p, c);
  const u = clamp((t - T0) / (T1 - T0));
  if (t > T0 && t < T1) c.hy = lerp(-0.55, -0.42, u) + 1.05 * u * (1 - u);
}
/** Time bent so that take-off is always at 2 and landing at 3, however fast the song. */
const keys2 = (T0, T1) => (t) => (t < T0 ? (t / T0) * 2 : t < T1 ? 2 + (t - T0) / (T1 - T0) : 3 + (t - T1));
const kipKeys = once({
  hy: '0 -.05, .5 -.5, .8 -.75, 1.9 -.7, 2 -.55, 3 -.42, 3.2 -.5, 4 -.05',
  gnd: '0 0, .6 0, .85 1, 1.9 1, 2.05 0',
  hp: '0 0, .5 -.5, .95 -1.55, 1.5 -2.55, 1.85 -2.35, 2 -2, 2.5 -1.1, 3 -.1, 3.3 .35, 4 0',
  sp: '0 .1, .5 .5, 1 .2, 1.5 .6, 2 -.1, 2.5 -.4, 3 .1, 3.3 .2, 4 .05',
  np: '0 .1, .9 .5, 1.5 .4, 2.4 -.3, 3 0',
  hz: '0 0, .9 -.15, 2 -.1, 3 -.02, 4 0',
  'f.b': '0 0, .6 0, 1 1, 2.6 1, 2.95 0',
  'f.x': '0 .14, 1 .12, 2 .12, 3 .22, 4 .14',
  'f.y': '0 0, .7 0, 1 -.7, 1.5 -.55, 1.9 -.5, 2.15 -.84, 2.6 -.7, 3 0',
  'f.z': '0 .1, .7 .16, 1 .2, 1.5 .45, 1.9 .5, 2.15 .1, 2.6 -.35, 3 0',
  'f.f': '0 0, 1 .4, 2 .8, 2.6 0',
  'a.b': '0 0, .5 0, .75 .7, .95 0',
  'a.x': '0 .27, .75 .4, 1.3 .22, 2 .2, 2.5 .4, 3 .5, 4 .27',
  'a.y': '0 -.1, .75 0, 1.3 .46, 1.9 .46, 2.5 .5, 3 .1, 4 -.15',
  'a.z': '0 .1, .75 -.4, 1.3 .05, 2 .05, 2.5 .1, 3 .32, 4 .1',
  'a.e': '0 0, 1.3 .8, 2 .8, 3 .3, 4 0',
});

/* ================================ flips ================================ */
/* Off the floor just long enough to come down exactly on the third count. turns: how many times over; axis: hp for
   head over heels, hr for sideways; twist: turns about the body's own length on the way. */
function flip({ axis = 'hp', turns = -1, air = 0.7, rise = 0.56, twist = 0, tuck = 1 }) {
  const wind = once({
    hy: '0 -.04, .6 -.07, 1.35 -.33, 1.75 -.2, 2 .05, 3 -.1, 3.22 -.34, 3.7 -.12, 4 -.05',
    sp: '0 .05, 1.35 .42, 2 -.05, 3 .15, 3.22 .4, 4 .05',
    hp: '0 0, 1.35 .3, 2 0, 3 0, 3.22 .25, 4 0',
    np: '0 0, 1.35 -.35, 2 -.15, 3 .15, 3.4 -.1, 4 0',
    'f.p': '0 0, 1.4 0, 2 .95, 3 .3, 3.12 0',
    'f.x': '0 .13, 3 .17, 4 .14',
    'a.x': '0 .27, 1.3 .28, 2 .24, 3 .42, 3.3 .4, 4 .27',
    'a.y': '0 -.15, 1.3 -.12, 1.7 .1, 2 .66, 3 -.02, 4 -.17',
    'a.z': '0 .1, 1.3 -.36, 1.7 .3, 2 .2, 3 .26, 4 .09',
  });
  return (t, c, { sec }) => {
    const T1 = 3;
    const T0 = T1 - air / sec;
    wind(keys2(T0, T1)(t), c);
    if (t <= T0 || t >= T1) return;
    const u = (t - T0) / (T1 - T0);
    c.hy = lerp(0.05, -0.1, u) + 4 * rise * u * (1 - u);
    // slow off the floor, quick in the tuck, opening out to spot the landing
    const r = ss(0.03, 0.97, u) * 0.72 + u * 0.28;
    c[axis] = turns * TAU * r;
    if (twist) c.hs = twist * TAU * ss(0.12, 0.9, u);
    const k = ss(0.06, 0.32, u) * (1 - ss(0.66, 0.94, u)) * tuck;
    const f = ss(0, 0.14, u) * (1 - ss(0.86, 1, u));
    c.fLb = c.fRb = f;
    c.fLx = c.fRx = lerp(0.13, 0.12, f);
    c.fLy = c.fRy = lerp(lerp(0, -0.84, f), -0.24, k);
    c.fLz = c.fRz = lerp(0.0, 0.26, k);
    c.fLf = c.fRf = 0.8 * f;
    c.sp = lerp(-0.1, 0.55, k);
    c.np = lerp(-0.25, 0.3, k);
    const A = ss(0.02, 0.2, u) * (1 - ss(0.8, 1, u));
    const grab = tuck ? k : 0;
    c.aLx = c.aRx = lerp(lerp(0.24, 0.42, u), twist ? 0.02 : 0.19, twist ? A : grab);
    c.aLy = c.aRy = lerp(lerp(0.66, -0.02, u), twist ? 0.1 : -0.3, twist ? A : grab);
    c.aLz = c.aRz = lerp(lerp(0.2, 0.26, u), twist ? 0.24 : 0.34, twist ? A : grab);
  };
}
/** The seconds in the air, for the sounds and the crowd. */
const AIR = { backflip: 0.7, frontflip: 0.7, sideflip: 0.7, corkscrew: 0.78, double: 1.02, kipup: 0.5 };

/* ================================ freezes ================================ */
const babyFreeze = once({
  hy: '0 -.05, .6 -.5, 1 -.42, 3.1 -.42, 3.5 -.5, 4 -.06',
  hz: '0 0, .6 -.1, 1 .04, 3.1 .04, 3.6 -.08, 4 0',
  hp: '0 0, .6 1, 1 2.05, 3.1 2.05, 3.6 .9, 4 0',
  hr: '0 0, 1 .42, 3.1 .42, 3.7 0',
  hs: '0 0, 1 .5, 3.1 .5, 3.7 0',
  sp: '0 .1, .6 .3, 1 .28, 3.1 .28, 4 .05',
  np: '0 0, .6 -.3, 1 -.55, 3.1 -.55, 4 0',
  nw: '0 0, 1 .5, 3.1 .5, 3.7 0',
  'a.b': '0 0, .5 1, 3.3 1, 3.7 0',
  aLx: '0 .27, .6 .3, 3.3 .3, 4 .27',
  aLy: '0 -.15, .5 0, 3.3 0, 4 -.17',
  aLz: '0 .1, .6 .42, 3.3 .42, 4 .09',
  aRx: '0 .27, .6 .12, 3.3 .12, 4 .27',
  aRy: '0 -.15, .5 0, 3.3 0, 4 -.17',
  aRz: '0 .1, .6 .3, 3.3 .3, 4 .09',
  'f.b': '0 0, .5 0, .95 1, 3.1 1, 3.5 0',
  'f.p': '0 0, .5 .7, 3.6 .7, 4 0',
  fLx: '0 .14, .95 .3, 1.2 .34, 3.1 .34, 3.5 .16, 4 .13',
  fLy: '0 0, .5 0, .95 -.5, 1.2 -.62, 3.1 -.62, 3.5 0',
  fLz: '0 0, .5 -.15, .95 .1, 1.2 -.12, 3.1 -.12, 3.5 -.1, 4 0',
  fRx: '0 .14, .95 .16, 3.1 .16, 3.5 .16, 4 .13',
  fRy: '0 0, .5 0, .95 -.2, 3.1 -.2, 3.5 0',
  fRz: '0 0, .5 -.15, .95 .4, 1.2 .34, 3.1 .34, 3.5 -.1, 4 0',
  'f.f': '0 0, 1 .5, 3.1 .5, 3.6 0',
});
const airFreeze = once({
  hy: '0 -.05, .6 -.38, 1 -.2, 1.5 .12, 3.3 .12, 3.8 -.2, 4.4 -.42, 5 -.05',
  hz: '0 0, .6 -.05, 1 .16, 1.5 .3, 3.3 .3, 3.9 .1, 5 0',
  hp: '0 0, .6 1.15, 1 2, 1.5 3.14, 2 3.3, 3.2 3.3, 3.8 2, 4.3 1, 5 0',
  sp: '0 .1, .6 .4, 1.5 -.1, 2 -.34, 3.2 -.34, 3.9 .2, 5 .05',
  cp: '0 0, 1.5 0, 2 -.2, 3.2 -.2, 3.9 0',
  np: '0 0, .7 -.5, 1.5 -.55, 3.3 -.55, 4.4 -.2, 5 0',
  'a.b': '0 0, .5 1, 4.1 1, 4.6 0',
  'a.x': '0 .27, .55 .22, 4.2 .22, 5 .27',
  'a.y': '0 -.15, .5 0, 4.2 0, 5 -.17',
  'a.z': '0 .1, .55 .32, 4.2 .32, 5 .09',
  'f.b': '0 0, .85 0, 1.2 1, 3.4 1, 3.9 0',
  'f.p': '0 0, .8 .8, 4.2 .6, 5 0',
  'f.f': '0 0, 1.5 .9, 3.3 .9, 4 0',
  fLx: '0 .13, 1.2 .14, 2 .16, 3.2 .16, 4 .13',
  fLy: '0 0, .85 0, 1.2 -.7, 1.6 -.8, 2 -.52, 3.2 -.52, 3.9 0',
  fLz: '0 0, .85 -.3, 1.2 -.15, 1.6 0, 2 -.42, 3.2 -.42, 3.9 -.3, 5 0',
  fRx: '0 .13, 1.2 .14, 2 .22, 3.2 .22, 4 .13',
  fRy: '0 0, .75 0, 1.1 -.8, 2 -.76, 3.2 -.76, 3.9 0',
  fRz: '0 0, .75 -.2, 1.1 -.3, 1.6 0, 2 .3, 3.2 .3, 3.9 -.2, 5 0',
});
const split = once({
  hy: '0 -.05, .5 -.02, 1 -.84, 2.6 -.84, 3.6 -.1, 4 -.05',
  hz: '0 0, 1 .02, 3.5 0',
  fLz: '0 0, .5 .16, 1 .84, 2.6 .84, 3.5 .03, 4 0',
  fLp: '0 0, .8 -.35, 1 -.5, 2.6 -.5, 3.4 0',
  fRz: '0 0, .5 -.16, 1 -.88, 2.6 -.88, 3.5 -.03, 4 0',
  fRp: '0 0, .7 .8, 1 1.35, 2.6 1.35, 3.4 .4, 4 0',
  'f.x': '0 .12, 1 .07, 2.6 .07, 4 .12',
  'f.w': '0 .18, 1 0, 2.6 0, 4 .18',
  sp: '0 .05, 1 .05, 1.4 -.08, 2.6 -.05, 3 .25, 4 .05',
  np: '0 0, 1 .25, 1.4 -.2, 2.6 -.15, 4 0',
  aLx: '0 .27, .6 .5, 1 .55, 1.5 .3, 2.6 .3, 3.4 .3',
  aLy: '0 -.1, .6 .3, 1 .3, 1.5 .68, 2.6 .68, 3.4 0, 4 -.17',
  aLz: '0 .1, 1 .1, 1.5 .12, 4 .09',
  aRx: '0 .27, .6 .5, 1 .55, 1.5 .3, 2.6 .3, 3.4 .3',
  aRy: '0 -.1, .6 .3, 1 .3, 1.5 .68, 2.6 .68, 3.4 0, 4 -.17',
  aRz: '0 .1, 1 .1, 1.5 .12, 4 .09',
  'a.e': '0 .1, 1 .5, 2.6 .5, 4 0',
});
const stance = once(
  {
    'a.x': '0 .27, .3 .45, .6 -.1, 3.5 -.1, 4 .24',
    aLy: '0 -.1, .3 .1, .6 .15, 3.5 .15, 4 -.1',
    aRy: '0 -.1, .3 .1, .6 .07, 3.5 .07, 4 -.1',
    aLz: '0 .1, .3 .2, .6 .21, 3.5 .21, 4 .12',
    aRz: '0 .1, .3 .2, .6 .25, 3.5 .25, 4 .12',
    'a.e': '0 .1, .6 .55, 3.5 .55, 4 .1',
    sp: '0 .05, .7 -.17, 3.5 -.17, 4 .03',
    cp: '0 0, .7 -.1, 3.5 -.1, 4 0',
    hw: '0 0, .7 .35, 3.5 .35, 4 0',
    nr: '0 0, .7 .16, 3.5 .16, 4 0',
    fLx: '0 .12, .5 .2, 4 .15',
    fRx: '0 .12, .4 .22, 4 .15',
    fRz: '0 0, .4 -.1, 3.5 -.1, 4 0',
    fLz: '0 0, .5 .14, 3.5 .14, 4 0',
    fLy: '0 0, .3 .06, .5 0, 3.5 0, 3.75 .04, 4 0',
    fRy: '0 0, .2 .05, .4 0',
    'f.w': '0 .2, .6 .45, 4 .2',
  },
  (t, c) => {
    c.hy = -0.05 - 0.02 * down(t);
    c.np = 0.02 + 0.13 * down(t - 0.06);
    c.nw = -c.hw * 0.8;
    c.hz = -0.03 * ss(0, 0.7, t) * (1 - ss(3.5, 4, t));
  },
);

/* ================================ around the club ================================ */
function clapping(t, c) {
  bob(t, c, 0.7);
  const k = down(t - 0.02);
  hands(c, lerp(0.2, 0.03, k), 0.16, 0.3, 0.35);
  c.aLh = c.aRh = -0.2;
}
/** Sitting; the seat is seat metres up. */
const sitting = (seat, drink) => (t, c, x) => {
  const d = down(t);
  c.hy = seat - 0.95;
  c.hp = -0.06;
  c.sp = 0.08 + 0.03 * d;
  c.fLx = 0.16;
  c.fRx = 0.12;
  c.fLz = 0.4;
  c.fRz = 0.34;
  c.fLy = c.fRy = seat > 0.6 ? 0.24 : 0;
  c.fLp = 0.3 * (1 - d) * (x.seed > 0.5 ? 1 : 0);
  c.np = 0.02 + 0.12 * down(t - 0.08);
  c.nw = 0.45 * sin(t * 0.21 + x.seed * 9);
  c.cw = 0.12 * sin(t * 0.21 + x.seed * 9 - 0.4);
  c.aLx = 0.2;
  c.aLy = -0.2;
  c.aLz = 0.26;
  const sip = drink ? ss(0.8, 0.9, sin(t * 0.19 + x.seed * 20)) : 0;
  c.aRx = lerp(0.18, 0.02, sip);
  c.aRy = lerp(drink ? -0.03 : -0.2, 0.3, sip);
  c.aRz = lerp(0.32, 0.24, sip);
  c.aRe = 0.2 + 0.4 * sip;
  c.np -= 0.25 * sip;
};
function holding(t, c, x) {
  nod(t, c, x);
  const sip = ss(0.82, 0.92, sin(t * 0.17 + x.seed * 20));
  c.aRx = lerp(0.2, 0.02, sip);
  c.aRy = lerp(0.0, 0.33, sip);
  c.aRz = lerp(0.28, 0.24, sip);
  c.aRe = 0.15 + 0.4 * sip;
  c.np -= 0.22 * sip;
  c.nw = 0.5 * sin(t * 0.13 + x.seed * 9);
  c.cw = 0.15 * sin(t * 0.13 + x.seed * 9 - 0.3);
}
function dj(t, c) {
  bob(t, c, 0.8);
  const L = ((t % 16) + 16) % 16;
  const cue = ss(7.7, 8.2, L) * (1 - ss(11.7, 12.2, L)); // a hand to the headphones
  const up = ss(13.8, 14.1, L) * (1 - ss(15.6, 16, L)); // and one in the air
  c.fLx = c.fRx = 0.18;
  c.sp += 0.12;
  c.np += 0.12 * (1 - up);
  const sc = 0.045 * sin(TAU * t * 2) * (L > 2 && L < 4 ? 1 : 0.15);
  hands(c, 0.26, -0.02, 0.4, 0.3);
  c.aLz = 0.4 + sc;
  c.aRx = lerp(0.12 + 0.05 * sin(t * 0.9), 0.17, cue);
  c.aRy = lerp(-0.02, 0.5, cue);
  c.aRz = lerp(0.4, 0.05, cue);
  c.aRe = 0.3 + 0.5 * cue;
  c.aLx = lerp(0.26, 0.25, up);
  c.aLy = lerp(-0.02, 0.74 - 0.12 * down(t), up);
  c.aLz = lerp(c.aLz, 0.15 + 0.2 * down(t), up);
  c.nr = -0.22 * cue;
  c.nw = 0.2 * sin(t * 0.4);
}
/* Behind the bar: polishing a glass, then shaking one up. */
function bartend(t, c, x) {
  const L = ((t % 32) + 32) % 32;
  const shake = ss(15, 16, L) * (1 - ss(23.5, 24.5, L));
  bob(t, c, 0.4);
  c.hx = 0.05 * sin(t * 0.3);
  const a = t * 5;
  hands(c, 0.1, 0.02, 0.29, 0.1);
  c.aRx = lerp(0.07 + 0.03 * cos(a), 0.06, shake);
  c.aRy = lerp(0.05 + 0.02 * sin(a), 0.34 + 0.07 * sin(TAU * t * 2), shake);
  c.aRz = lerp(0.3, 0.25 + 0.07 * cos(TAU * t * 2), shake);
  c.aLx = lerp(0.06, 0.07, shake);
  c.aLy = lerp(-0.02, 0.26 + 0.07 * sin(TAU * t * 2), shake);
  c.aLz = lerp(0.3, 0.27 + 0.07 * cos(TAU * t * 2), shake);
  c.aLe = c.aRe = 0.7 * shake + 0.1;
  c.nw = 0.4 * sin(t * 0.22 + x.seed);
  c.np += 0.18 * (1 - shake);
}
function guard(t, c, x) {
  c.fLx = c.fRx = 0.18;
  c.hy = -0.02;
  c.sp = -0.03 + 0.012 * sin(t * 1.4);
  c.np = 0.05 * down(t);
  c.nw = 0.5 * sin(t * 0.17 + x.seed * 7);
  // one hand over the other in front
  c.aLx = -0.01;
  c.aRx = 0.02;
  c.aLy = -0.2;
  c.aRy = -0.17;
  c.aLz = 0.2;
  c.aRz = 0.23;
  c.aLe = c.aRe = 0.25;
}
function leaning(t, c, x) {
  // back against the wall, one sole up on it
  c.hz = -0.12;
  c.hy = -0.06;
  c.hp = -0.1;
  c.sp = 0.03;
  c.np = 0.04 + 0.14 * down(t - 0.05);
  c.nw = 0.4 * sin(t * 0.2 + x.seed * 8);
  c.fLz = 0.16;
  c.fRy = 0.34;
  c.fRz = -0.2;
  c.fRp = 1.15;
  c.fRk = 0.1;
  c.aLx = -0.07;
  c.aRx = -0.09;
  c.aLy = 0.1;
  c.aRy = 0.04;
  c.aLz = 0.21;
  c.aRz = 0.24;
  c.aLe = c.aRe = 0.45;
}
function sip(t, c) {
  bob(t, c, 0.5);
  const k = ss(0.3, 1.1, t) * (1 - ss(2.8, 3.5, t));
  const toast = bump(t - 4.3, 0.7);
  hands(c, 0.26, -0.15, 0.1);
  c.aRx = lerp(0.18, 0.0, k) + 0.1 * toast;
  c.aRy = lerp(0.0, 0.33, k) + 0.5 * toast;
  c.aRz = lerp(0.28, 0.23, k);
  c.aRe = 0.15 + 0.45 * k;
  c.np -= 0.34 * k + 0.15 * toast;
}
function point(t, c) {
  bob(t, c, 0.8);
  const k = ss(0, 0.35, t) * (1 - ss(1.7, 2, t));
  hands(c, 0.27, -0.12, 0.14);
  c.aRx = lerp(0.27, 0.1, k);
  c.aRy = lerp(-0.12, 0.26, k);
  c.aRz = lerp(0.14, 0.52, k);
  c.cw = 0.25 * k;
  c.nw = -0.2 * k;
  c.hz = 0.05 * k;
}
function bow(t, c) {
  const k = ss(0.1, 0.8, t) * (1 - ss(1.6, 2.4, t));
  c.sp = 0.65 * k;
  c.hp = 0.3 * k;
  c.hz = -0.1 * k;
  c.hy = -0.03 - 0.05 * k;
  c.np = 0.25 * k;
  c.aRx = lerp(0.27, -0.02, k);
  c.aRy = lerp(-0.2, 0.0, k);
  c.aRz = lerp(0.07, 0.24, k);
  c.aLx = lerp(0.27, 0.58, k);
  c.aLy = lerp(-0.2, 0.14, k);
  c.aLz = lerp(0.07, -0.12, k);
}

/* ---- saying it without words ---- */
/** The right hand goes from where it hangs to a place, k of the way. */
const reach = (c, k, x, y, z, e = 0, h = 0) => {
  c.aRx = lerp(c.aRx, x, k);
  c.aRy = lerp(c.aRy, y, k);
  c.aRz = lerp(c.aRz, z, k);
  c.aRe = lerp(c.aRe, e, k);
  c.aRh = lerp(c.aRh, h, k);
};
/** Fingers to the lips, eyes shut, and off it goes. */
function kiss(t, c) {
  bob(t, c, 0.45);
  hands(c, 0.27, -0.18, 0.09);
  const k = ss(0.05, 0.7, t) * (1 - ss(3.1, 3.9, t));
  const o = ss(1.45, 2.05, t);
  const lean = ss(0.4, 0.9, t) * (1 - o);
  reach(
    c,
    k,
    lerp(0.02, 0.12, o),
    lerp(0.42, 0.36, o),
    lerp(0.2, 0.5, o),
    lerp(0.3, 0.05, o),
    lerp(0.35, -0.9, o),
  );
  c.ec = ss(0.55, 0.75, t) * (1 - ss(1.4, 1.6, t));
  c.np += 0.12 * lean - 0.1 * o * k;
  c.nr = 0.12 * o * k;
  c.cw = 0.16 * o * k;
  c.hz = 0.05 * o * k;
  c.sp += 0.05 * o * k;
}
/** Two fingers off the brow, one eye shut. */
function wink(t, c) {
  bob(t, c, 0.55);
  hands(c, 0.27, -0.18, 0.09);
  const k = ss(0.05, 0.65, t) * (1 - ss(2.3, 3.1, t));
  const o = ss(1.0, 1.25, t);
  reach(c, k, lerp(0.13, 0.27, o), lerp(0.55, 0.58, o), lerp(0.14, 0.34, o), 0.35, lerp(0.1, -0.3, o));
  c.wk = ss(0.92, 1.02, t) * (1 - ss(1.75, 1.9, t));
  c.nr = 0.2 * k;
  c.nw = -0.14 * k;
  c.np -= 0.07 * k;
  c.hr = -0.05 * k;
  c.hx = 0.03 * k;
}
/** Both arms make a big heart over the head, and it sways. */
function bigHeart(t, c) {
  bob(t, c, 0.5);
  hands(c, 0.27, -0.18, 0.09);
  const k = ss(0.05, 0.75, t) * (1 - ss(3.1, 3.9, t));
  const sway = 0.09 * sin(PI * t) * k;
  for (const s of ['L', 'R']) {
    c[`a${s}x`] = lerp(c[`a${s}x`], 0.035, k);
    c[`a${s}y`] = lerp(c[`a${s}y`], 0.7, k);
    c[`a${s}z`] = lerp(c[`a${s}z`], 0.06, k);
    c[`a${s}e`] = 1 * k;
    c[`a${s}h`] = 0.7 * k;
    c[`a${s}s`] = 0.6 * k;
  }
  c.sr = sway;
  c.hx = -sway * 0.4;
  c.np -= 0.05 * k;
}
/** Hands to the cheeks, looking at the floor, one toe turning on the spot. */
function shy(t, c) {
  bob(t, c, 0.3);
  hands(c, 0.27, -0.18, 0.09);
  const k = ss(0.05, 0.75, t) * (1 - ss(3.1, 3.9, t));
  const sway = sin(PI * t) * k;
  for (const s of ['L', 'R']) {
    c[`a${s}x`] = lerp(c[`a${s}x`], 0.075, k);
    c[`a${s}y`] = lerp(c[`a${s}y`], 0.3, k);
    c[`a${s}z`] = lerp(c[`a${s}z`], 0.16, k);
    c[`a${s}e`] = 0.12 * k;
    c[`a${s}s`] = 0.7 * k;
  }
  c.np += 0.24 * k;
  c.nr = 0.17 * k;
  c.nw = 0.2 * k;
  c.ec = 0.35 * k;
  c.cw = 0.17 * sway;
  c.hw = 0.12 * sway;
  c.hx = 0.03 * k;
  c.fRw = lerp(c.fRw, -0.35 + 0.25 * sin(PI * t), k);
  c.fRp = 0.42 * k;
  c.fRz = 0.07 * k;
}
/** One foot forward, one hand behind the back, the other held out: may I? */
function mayI(t, c) {
  bob(t, c, 0.3);
  hands(c, 0.27, -0.18, 0.09);
  const k = ss(0.05, 0.9, t) * (1 - ss(4.9, 5.8, t));
  const low = k * (1 - 0.45 * ss(1.8, 2.5, t));
  reach(c, k, 0.08, 0.1 + 0.03 * down(t), 0.52, 0.05, -0.5);
  c.aLx = lerp(0.27, 0.05, k);
  c.aLy = lerp(-0.18, -0.24, k);
  c.aLz = lerp(0.09, -0.17, k);
  c.aLe = 0.4 * k;
  c.sp += 0.3 * low;
  c.hp = 0.14 * low;
  c.hz = -0.05 * low;
  c.np -= 0.26 * low;
  c.nr = 0.1 * k;
  c.fRz = 0.2 * k;
  c.hy -= 0.02 * k;
}
/** Not tonight, with a smile: a shake of the head and of the hand. */
function nope(t, c) {
  bob(t, c, 0.3);
  hands(c, 0.27, -0.18, 0.09);
  const k = ss(0.05, 0.5, t) * (1 - ss(2.3, 2.95, t));
  const w = sin(TAU * t) * k;
  reach(c, k, 0.17 + 0.075 * w, 0.2, 0.36, 0.2, -0.9);
  c.nw = 0.34 * w;
  c.np -= 0.04 * k;
  c.sp -= 0.04 * k;
}

/** Walking and running anywhere: p goes up by one each stride; way: the direction in the body's own frame. */
export function walk(c, p, v, t, wx = 0, wz = 1) {
  const j = ss(1.9, 3, v); // a jog from here
  const m = min(1, v / 0.9);
  const TO = lerp(0.6, 0.4, j);
  const L = stride(v) * TO * 0.5; // how far a planted foot goes back
  for (const [S, off] of [
    ['L', 0],
    ['R', 0.5],
  ]) {
    const u = fr(p + off);
    let [z, y, h] = [0, 0, 0];
    if (u < TO) {
      const k = u / TO;
      z = L * (1 - 2 * k);
      h = k < 0.14 ? -0.3 * (1 - k / 0.14) * (1 - j) : 0.62 * ss(0.6, 1, k);
    } else {
      const k = (u - TO) / (1 - TO);
      z = L * (-1 + 2 * ss(0, 1, k));
      y = sin(PI * k ** 0.8) * lerp(0.07, 0.24, j) * (1 - 0.35 * k);
      h = lerp(0.62, -0.3 * (1 - j), ss(0, 0.8, k)) + 0.5 * j * bump(k - 0.25, 0.25);
    }
    const s = S === 'L' ? 1 : -1;
    c[`f${S}x`] = 0.085 + s * z * m * wx;
    c[`f${S}z`] = z * m * wz;
    c[`f${S}y`] = y * m;
    c[`f${S}p`] = h * m * (wz < -0.3 ? 0.5 : 1);
    c[`f${S}w`] = 0.1;
  }
  const a = TAU * p;
  const w = cos(a - 0.35);
  c.hy = lerp(-0.035, -0.085, j) + lerp(0.018, 0.045, j) * cos(2 * a - lerp(2.2, 3.4, j)) * m;
  c.hx = 0.025 * sin(a) * (1 - j);
  c.hw = 0.1 * w * m;
  c.hr = 0.035 * sin(a);
  c.sp = lerp(0.04, 0.16, j) * wz;
  c.cw = -0.22 * w * m;
  c.nw = 0.1 * w * m;
  // a bit of swagger, and the head keeps nodding to the song
  c.sr = -0.05 * sin(a) * (1 - j);
  c.np = 0.0 + 0.1 * down(t - 0.06);
  const A = lerp(0.2, 0.27, j) * m;
  c.aLx = c.aRx = lerp(0.27, 0.24, j);
  c.aLz = lerp(0.06, 0.16, j) - A * w;
  c.aRz = lerp(0.06, 0.16, j) + A * w;
  c.aLy = lerp(-0.19, 0.0, j) + 0.05 * (1 - w) * m;
  c.aRy = lerp(-0.19, 0.0, j) + 0.05 * (1 + w) * m;
}
/** Metres covered in one stride (two steps). */
export const stride = (v) => (v < 1.9 ? 0.72 + 0.42 * v : 1.0 + 0.4 * v);

/* ================================ the list ================================ */
/* n: counts it lasts (0: a loop). page: where it sits in the menu. pts: what it is worth on the beat. vel: metres a
   count over the floor while it lasts, forward. fly: how long it is in the air. loud: how much the crowd likes it. */
export const MOVES = [
  { id: 'bounce', name: 'Bounce', page: 0, n: 0, pts: 40, fn: bounce },
  { id: 'twostep', name: 'Two Step', page: 0, n: 0, pts: 45, fn: twoStep },
  { id: 'rock', name: 'Side Rock', page: 0, n: 0, pts: 45, fn: rock },
  { id: 'running', name: 'Running Man', page: 0, n: 0, pts: 55, fn: running },
  { id: 'cabbage', name: 'Cabbage Patch', page: 0, n: 0, pts: 50, fn: cabbage },
  { id: 'handsup', name: 'Hands Up', page: 0, n: 0, pts: 45, fn: handsUp },
  { id: 'bhangra', name: 'Bhangra', page: 0, n: 0, pts: 60, fn: bhangra },
  { id: 'naagin', name: 'Naagin', page: 0, n: 0, pts: 60, fn: naagin },

  { id: 'toprock', name: 'Top Rock', page: 1, n: 0, pts: 60, fn: topRock },
  { id: 'moonwalk', name: 'Moonwalk', page: 1, n: 0, pts: 70, fn: moonwalk, vel: -GLIDE },
  { id: 'robot', name: 'Robot', page: 1, n: 0, pts: 65, fn: robot },
  { id: 'wave', name: 'Arm Wave', page: 1, n: 0, pts: 60, fn: wave },
  { id: 'shuffle', name: 'Shuffle', page: 1, n: 0, pts: 65, fn: shuffle },
  { id: 'chest', name: 'Krump', page: 1, n: 0, pts: 65, fn: chest },
  { id: 'spin', name: 'Spin', page: 1, n: 4, pts: 90, fn: spin, loud: 0.4 },
  { id: 'stance', name: 'B-Boy Stance', page: 1, n: 4, pts: 60, fn: stance, loud: 0.3 },

  { id: 'backflip', name: 'Backflip', page: 2, n: 4, pts: 150, fn: flip({}), fly: AIR.backflip, loud: 1 },
  {
    id: 'frontflip',
    name: 'Front Flip',
    page: 2,
    n: 4,
    pts: 140,
    fn: flip({ turns: 1 }),
    fly: AIR.frontflip,
    loud: 0.9,
  },
  {
    id: 'sideflip',
    name: 'Side Flip',
    page: 2,
    n: 4,
    pts: 140,
    fn: flip({ axis: 'hr', turns: 1 }),
    fly: AIR.sideflip,
    loud: 0.9,
  },
  {
    id: 'corkscrew',
    name: 'Corkscrew',
    page: 2,
    n: 4,
    pts: 180,
    fn: flip({ twist: 1, tuck: 0, air: AIR.corkscrew, rise: 0.7 }),
    fly: AIR.corkscrew,
    loud: 1,
  },
  { id: 'windmill', name: 'Windmill', page: 2, n: 10, pts: 220, fn: windmill, loud: 0.9 },
  { id: 'headspin', name: 'Headspin', page: 2, n: 11, pts: 240, fn: headspin, loud: 1 },
  { id: 'kipup', name: 'Kip-Up', page: 2, n: 4, pts: 130, fn: kipUp, fly: AIR.kipup, loud: 0.7 },
  {
    id: 'double',
    name: 'Double Backflip',
    page: 2,
    n: 4,
    pts: 400,
    fn: flip({ turns: -2, air: AIR.double, rise: 1.25 }),
    fly: AIR.double,
    loud: 1,
    fire: true,
  },

  { id: 'sixstep', name: 'Six Step', page: 3, n: 0, pts: 90, fn: sixStep },
  { id: 'worm', name: 'Worm', page: 3, n: 8.4, pts: 160, fn: worm, vel: 0.2, loud: 0.8 },
  { id: 'babyfreeze', name: 'Baby Freeze', page: 3, n: 4, pts: 130, fn: babyFreeze, loud: 0.7 },
  { id: 'airfreeze', name: 'Air Freeze', page: 3, n: 5, pts: 170, fn: airFreeze, loud: 0.9 },
  { id: 'split', name: 'Drop Split', page: 3, n: 4, pts: 140, fn: split, loud: 0.8 },
  { id: 'clap', name: 'Clap Along', page: 3, n: 0, pts: 30, fn: clapping },
  { id: 'point', name: 'Call Out', page: 3, n: 2, pts: 40, fn: point, loud: 0.2 },
  { id: 'bow', name: 'Take a Bow', page: 3, n: 3, pts: 40, fn: bow, loud: 0.4 },

  // only for people who work here or are having a rest
  { id: 'nod', name: 'Nod', page: -1, n: 0, pts: 0, fn: nod },
  { id: 'sit', page: -1, n: 0, pts: 0, fn: sitting(0.5, false) },
  { id: 'sitdrink', page: -1, n: 0, pts: 0, fn: sitting(0.5, true) },
  { id: 'stool', page: -1, n: 0, pts: 0, fn: sitting(0.8, true) },
  { id: 'hold', page: -1, n: 0, pts: 0, fn: holding },
  { id: 'dj', page: -1, n: 0, pts: 0, fn: dj },
  { id: 'bartend', page: -1, n: 0, pts: 0, fn: bartend },
  { id: 'guard', page: -1, n: 0, pts: 0, fn: guard },
  { id: 'lean', page: -1, n: 0, pts: 0, fn: leaning },
  { id: 'sip', page: -1, n: 6, pts: 0, fn: sip },
  // said to somebody (see FLIRTS in logic.js)
  { id: 'kiss', page: -1, n: 4, pts: 0, fn: kiss },
  { id: 'wink', page: -1, n: 3.2, pts: 0, fn: wink },
  { id: 'heart', page: -1, n: 4, pts: 0, fn: bigHeart },
  { id: 'shy', page: -1, n: 4, pts: 0, fn: shy },
  { id: 'mayi', page: -1, n: 6, pts: 0, fn: mayI },
  { id: 'nope', page: -1, n: 3, pts: 0, fn: nope },
];
export const MOVE = Object.fromEntries(MOVES.map((m) => [m.id, m]));
export const PAGES = ['Grooves', 'Old School', 'Power', 'Floor'];

/** Fills c with move m at t counts. sec: the length of a count. amp: how big this dancer dances. */
export function perform(m, t, c, o) {
  rest(c);
  m.fn(t, c, o);
  const a = o.amp ?? 1;
  if (a !== 1 && !m.n) {
    // a person's own size of movement, for the loops only: tricks have to land
    c.cw *= a;
    c.sr *= a;
    c.cr *= a;
    c.np *= a;
    c.hx *= m.id === 'shuffle' || m.id === 'twostep' ? 1 : a;
  }
  return c;
}
