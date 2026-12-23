// A whole mountain from a short list of parts: its ground, jumps, ice, trees and rocks. Downhill is -z; `s` is the
// way down in metres from the start (s = -z), x is right. No graphics in here: the tests and the game share it.
import { clamp, lerp, makeNoise, rng, sm } from './noise.js';

/** The ground near the run: one height every metre. */
export const NEAR = { X0: -256, S0: -200, NX: 512, NS: 3840 };
/** The land around it: one height every eight metres. */
export const FAR = { X0: -2560, S0: -1200, NX: 640, NS: 1000, STEP: 8 };
/** Where the near ground hands over to the land around it (metres from the edge of the near map). */
export const SEAM = 48;

/** a, but never more than m, with a soft bend (r metres either side) instead of a corner. */
const cap = (a, m, r) => (a <= m - r ? a : a >= m + r ? m : a - (a - m + r) ** 2 / (4 * r));

/** What the ground does across the run, `t` metres right of the middle. */
const KINDS = ['bowl', 'gorge', 'pines', 'river', 'ridge', 'park'];

export function makeMountain(def) {
  const N = makeNoise(def.seed);
  const N2 = makeNoise(def.seed * 7 + 11);
  const R = rng(def.seed * 31 + 5);
  const L = def.parts.reduce((a, p) => a + p.len, 0);
  const n = NEAR.NS;
  const at = (s) => s - NEAR.S0;

  // ---- along the run: steepness, width, and how much of each kind of country
  const row = () => new Float32Array(n);
  const grade = row();
  const wide = row();
  const treeD = row();
  const rockD = row();
  const W = Object.fromEntries(KINDS.map((k) => [k, row()]));
  const spans = [];
  {
    let s0 = 0;
    const list = def.parts.map((p) => ({ ...p, from: s0, to: (s0 += p.len) }));
    spans.push(...list);
    for (let i = 0; i < n; i++) {
      const s = i + NEAR.S0;
      const p = s < 0 ? list[0] : list.find((q) => s < q.to) || list[list.length - 1];
      grade[i] = s > L ? lerp(p.grade, 0.05, sm(L, L + 90, s)) : p.grade;
      wide[i] = p.wide;
      treeD[i] = p.trees;
      rockD[i] = p.rocks;
      W[p.kind][i] = 1;
    }
  }
  const soften = (a, r, times = 2) => {
    for (let k = 0; k < times; k++) {
      const src = Float32Array.from(a);
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += src[clamp(i, 0, n - 1)];
      for (let i = 0; i < n; i++) {
        a[i] = sum / (2 * r + 1);
        sum += src[clamp(i + r + 1, 0, n - 1)] - src[clamp(i - r, 0, n - 1)];
      }
    }
  };
  soften(grade, 26);
  soften(wide, 24);
  soften(treeD, 14);
  soften(rockD, 14);
  for (const k of KINDS) soften(W[k], 26);

  // steps in the mountain you fly off: a short, much steeper bit
  const base = row();
  const drops = def.drops || [];
  for (let i = 1; i < n; i++) {
    const s = i + NEAR.S0;
    let g = grade[i] * (1 + 0.22 * N.n2(s / 95, 3.3));
    for (const d of drops) {
      const t = s - d.s;
      // it flattens out before the edge, falls away, and has a long steep landing
      g -= 0.16 * sm(-46, -16, t) * sm(2, -2, t) * (grade[i] / 0.28);
      g += (d.h / 9) * sm(-1, 1.5, t) * sm(10, 7, t);
      g += 0.12 * sm(8, 14, t) * sm(64, 26, t);
    }
    base[i] = base[i - 1] - g;
  }
  {
    const lift = def.bottom - base[at(L)];
    for (let i = 0; i < n; i++) base[i] += lift;
  }
  const col = (a, s) => {
    const u = clamp(s - NEAR.S0, 0, n - 1.001);
    const i = u | 0;
    return a[i] + (a[i + 1] - a[i]) * (u - i);
  };
  /** Remembers a function's last answer: the map is worked out row by row, and a row shares its s. */
  const keep = (f) => {
    let was = NaN;
    let v = 0;
    return (s) => (s === was ? v : ((was = s), (v = f(s))));
  };

  /** The middle of the run, and the line through it that always stays clear. */
  const cx = keep(
    (s) => (34 * Math.sin(s / 260 + def.seed) + 17 * Math.sin(s / 119 + def.seed * 2.1)) * sm(-20, 260, s),
  );
  const line = keep((s) => cx(s) + 0.42 * col(wide, s) * Math.sin(s / 71 + def.seed * 1.7) * sm(40, 200, s));
  /** The frozen river winds inside its bed. */
  const river = keep((s) => cx(s) + 9 * Math.sin(s / 47 + 1.3) + 5 * Math.sin(s / 23.7));
  const is = Object.fromEntries(KINDS.map((k) => [k, keep((s) => col(W[k], s))]));
  const wideAt = keep((s) => col(wide, s));

  // ---- the land around: a face that falls to a misty valley, higher to the right, open to the left (the sun)
  const top = base[0];
  const foot = base[n - 1];
  const wayDown = (s) => {
    if (s < NEAR.S0) return top + (NEAR.S0 - s) * 0.5;
    if (s <= NEAR.S0 + n - 1) return col(base, s);
    return foot - (s - NEAR.S0 - n + 1) * 0.16;
  };
  const floor = def.bottom - 210;
  const land = (x, s) => {
    const c = x - cx(clamp(s, -200, L + 200));
    const a = Math.abs(c);
    let y = wayDown(s);
    const wild = sm(130, 900, a);
    const ridge = N2.ridge2(x / 760 + 3.7, s / 820 + 1.9, 6);
    const lump = N2.fbm2(x / 210, s / 210, 5);
    if (c > 0) y += wild * (ridge * 470 - 60) + sm(110, 420, a) * (24 + 26 * lump);
    else y += wild * (ridge * 330 - 190) + sm(110, 420, a) * (-30 + 24 * lump);
    y += sm(60, 200, a) * 7 * lump;
    y += sm(300, 1400, a) * 60 * N2.fbm2(x / 900 + 9, s / 900, 3);
    // the valley floor: nothing goes below it, and it rolls a little
    const f = floor + 26 * N2.fbm2(x / 640, s / 640, 4) + 14 * N2.n2(x / 170, s / 170);
    const k = 60;
    const h = clamp(0.5 + (0.5 * (y - f)) / k);
    return lerp(f, y, h) + k * h * (1 - h);
  };

  // ---- the run itself
  const kicks = (def.kicks || []).map((k) => ({
    s: k.s,
    x: (k.lat || 0) + line(k.s),
    w: k.w || 9,
    h: k.h || 1.8,
    up: k.up || 15,
    down: k.down || 4.5,
  }));
  const kickAt = (x, s) => {
    let y = 0;
    for (const k of kicks) {
      const d = s - k.s;
      if (d < -k.up || d > k.down) continue;
      const u = Math.abs(x - k.x) / k.w;
      if (u >= 1) continue;
      const b = 1 - u * u;
      const a = d < 0 ? (1 + d / k.up) ** 2 : 0.5 + 0.5 * Math.cos((d / k.down) * Math.PI);
      y += k.h * a * b * b * (3 - 2 * b);
    }
    return y;
  };
  const iceMask = (x, s) => {
    const r = is.river(s);
    if (r < 0.02) return 0;
    const w = 7.5 + 3.4 * N.n2(s / 31, 7.7) + 2.2 * N.n2(s / 11, 1.2);
    const d = Math.abs(x - river(s)) + 1.6 * N.fbm2(x / 6, s / 9, 3);
    return sm(w + 0.7, w - 1.1, d) * sm(0.35, 0.8, r);
  };
  const cross = (x, s) => {
    const t = x - cx(s);
    const a = Math.abs(t);
    const w = wideAt(s);
    let y = 0;
    const g = (k) => is[k](s);
    const bowl = g('bowl');
    if (bowl > 0.001) {
      const dune = N.n2(x / 58 + 5, s / 74);
      y += bowl * (0.0011 * cap(a, 90, 50) ** 2 + 3.4 * dune + (t > 0 ? sm(w, w + 90, a) * 16 : 0));
    }
    const gorge = g('gorge');
    if (gorge > 0.001) {
      const ww = w + 5 * N.n2(s / 34, t > 0 ? 2 : 9) + 2.5 * N.n2(s / 13, t > 0 ? 5 : 1);
      const u = a - ww;
      const tall = 30 + 16 * N.n2(s / 60, t > 0 ? 20 : 30);
      // snow piled up at the foot, then the wall in steps
      const pile = 0.032 * Math.max(0, a - ww * 0.35) ** 2;
      const wall = sm(0, 15, u) * tall + sm(12, 60, u) * 11 * N.ridge2(x / 46, s / 46, 4);
      y += gorge * (Math.min(pile, 9) + wall);
    }
    const pines = g('pines');
    if (pines > 0.001)
      y += pines * (0.0016 * cap(a, 80, 45) ** 2 * (t > 0 ? 1.5 : 0.5) + 2.2 * N.n2(x / 34, s / 41));
    const park = g('park');
    if (park > 0.001) y += park * (0.0028 * cap(a, 70, 45) ** 2 + 1.4 * N.n2(x / 40, s / 47));
    const rv = g('river');
    if (rv > 0.001) {
      const d = Math.abs(x - river(s));
      const bed = 2.6 * sm(5, 21, d) + 0.05 * Math.max(0, Math.min(d, 60) - 16);
      const cliff = t > 0 ? sm(30, 44, t + 5 * N.n2(s / 26, 4)) * (24 + 12 * N.n2(s / 48, 6)) : 0;
      y += rv * (bed + cliff + sm(40, 90, a) * 5);
    }
    const ridge = g('ridge');
    if (ridge > 0.001) {
      const e = Math.max(0, a - 6);
      y -=
        ridge *
        (0.0075 * cap(e, 34, 22) ** 2 +
          0.42 * (cap(Math.max(a, 20), 130, 60) - cap(Math.max(a, 20), 34, 14)));
    }
    return y;
  };
  // edges and landings are never straight across: the way down is read a little earlier or later to the sides
  const wander = (x, s) => {
    const a = x - line(s);
    let near = 0;
    for (const d of drops) near = Math.max(near, sm(-90, -30, s - d.s) * sm(120, 50, s - d.s));
    if (!near) return 0;
    const bend = 7 * N.n2(x / 27, s / 160) + 2.4 * N.n2(x / 8.5, s / 60) - 0.004 * a * a * (a < 0 ? 0.6 : 1);
    return near * bend * sm(3, 26, Math.abs(a));
  };
  const drift = (x, s) => {
    // wind-packed snow: long low waves across the slope, broken up
    const q = N.n2(x / 19, s / 19);
    return (
      0.55 * N.n2(x / 21 + 40, s / 26) +
      0.16 * N.n2((x + 2.2 * q) / 9, s / 5.5) +
      0.055 * N.n2(x / 5.2 + q, s / 3.6)
    );
  };
  const height = (x, s) => {
    const t = Math.abs(x - cx(s));
    const out = sm(118, 205, t);
    const far = out > 0 || s < -100 ? land(x, s) : 0;
    if (out >= 1) return far;
    const ice = iceMask(x, s);
    const y = col(base, s + wander(x, s)) + cross(x, s) + kickAt(x, s) + drift(x, s) * (1 - 0.93 * ice);
    return out > 0 ? lerp(y, far, out) : y;
  };

  const { NX, NS, X0, S0 } = NEAR;
  const H = new Float32Array(NX * NS);
  const ICE = new Uint8Array(NX * NS);
  const fill = (j0, j1) => {
    for (let j = j0; j < j1; j++)
      for (let i = 0; i < NX; i++) {
        H[j * NX + i] = height(X0 + i, S0 + j);
        ICE[j * NX + i] = iceMask(X0 + i, S0 + j) * 255;
      }
  };
  const FH = new Float32Array(FAR.NX * FAR.NS);
  const fillFar = (j0, j1) => {
    for (let j = j0; j < j1; j++)
      for (let i = 0; i < FAR.NX; i++)
        FH[j * FAR.NX + i] = land(FAR.X0 + i * FAR.STEP, FAR.S0 + j * FAR.STEP);
  };

  // the same soft curve through the heights as the one the graphics card draws (see land.js)
  const w3 = [0, 0, 0];
  const w4 = [0, 0, 0];
  const d3 = [0, 0, 0];
  const d4 = [0, 0, 0];
  const bs = (t, w, d) => {
    w[0] = 0.5 * (0.5 - t) ** 2;
    w[1] = 0.75 - t * t;
    w[2] = 0.5 * (0.5 + t) ** 2;
    d[0] = t - 0.5;
    d[1] = -2 * t;
    d[2] = t + 0.5;
  };
  const farY = (x, s) => {
    const u = clamp((x - FAR.X0) / FAR.STEP, 0, FAR.NX - 1.001);
    const v = clamp((s - FAR.S0) / FAR.STEP, 0, FAR.NS - 1.001);
    const i = u | 0;
    const j = v | 0;
    const k = j * FAR.NX + i;
    const a = FH[k] + (FH[k + 1] - FH[k]) * (u - i);
    const b = FH[k + FAR.NX] + (FH[k + FAR.NX + 1] - FH[k + FAR.NX]) * (u - i);
    return a + (b - a) * (v - j);
  };
  const isNear = (x, s) => x > X0 + 2 && x < X0 + NX - 3 && s > S0 + 2 && s < S0 + NS - 3;
  /** The ground at a place: its height, and through `out` its slopes and how icy it is. */
  const ground = (x, z, out) => {
    const s = -z;
    if (!isNear(x, s)) {
      const y = farY(x, s);
      if (out) {
        out.dx = (farY(x + 4, s) - farY(x - 4, s)) / 8;
        out.dz = -(farY(x, s + 4) - farY(x, s - 4)) / 8;
        out.ice = 0;
      }
      return y;
    }
    const u = x - X0;
    const v = s - S0;
    const i = Math.round(u);
    const j = Math.round(v);
    bs(u - i, w3, d3);
    bs(v - j, w4, d4);
    let y = 0;
    let gx = 0;
    let gs = 0;
    let ice = 0;
    for (let b = 0; b < 3; b++) {
      const k = (j + b - 1) * NX + i - 1;
      const r = H[k] * w3[0] + H[k + 1] * w3[1] + H[k + 2] * w3[2];
      y += r * w4[b];
      gs += r * d4[b];
      gx += (H[k] * d3[0] + H[k + 1] * d3[1] + H[k + 2] * d3[2]) * w4[b];
      ice += (ICE[k] * w3[0] + ICE[k + 1] * w3[1] + ICE[k + 2] * w3[2]) * w4[b];
    }
    if (out) {
      out.dx = gx;
      out.dz = -gs;
      out.ice = ice / 255;
    }
    return y;
  };

  // ---- what stands on it
  const trees = [];
  const rocks = [];
  const falls = [];
  const plant = () => {
    const G = { dx: 0, dz: 0, ice: 0 };
    const steep = () => Math.hypot(G.dx, G.dz);
    const rock = (x, s, kind, size, sink = 0.2, ry = R() * 6.28, tall = 1) => {
      const y = ground(x, -s, G);
      const lift = kind === 'wall' ? 0.58 : kind === 'crag' ? 0.42 : 0.3;
      rocks.push({
        x,
        z: -s,
        y: y + size * (lift - sink),
        kind,
        size,
        tall,
        ry,
        v: (R() * 64) | 0,
        r: size * 0.46,
      });
    };
    // the gorge: slabs shoulder to shoulder on both sides, big ones behind small ones
    for (let s = 0; s < L; s += 1) {
      const g = col(W.gorge, s);
      if (g < 0.45) continue;
      for (const side of [-1, 1]) {
        if (R() > 0.125) continue;
        const w = col(wide, s) + 5 * N.n2(s / 34, side > 0 ? 2 : 9) + 2.5 * N.n2(s / 13, side > 0 ? 5 : 1);
        const big = R() < 0.55;
        const size = big ? 17 + R() * 15 : 5 + R() * 7;
        const back = big ? 6 + size * 0.3 + R() * 7 : 1 + R() * 3;
        const x = cx(s) + side * (w + back);
        // big walls stand along the run, not across it
        rock(
          x,
          s,
          big ? 'wall' : 'crag',
          size,
          big ? 0.16 : 0.2,
          (side > 0 ? -1 : 1) * 1.57 + (R() - 0.5) * 0.7,
        );
      }
    }
    // the cliff along the river, with frozen falls on it
    let lastFall = -99;
    for (let s = 0; s < L; s += 1) {
      const g = col(W.river, s);
      if (g < 0.6) continue;
      if (R() < 0.085) {
        const x = cx(s) + 37 - 5 * N.n2(s / 26, 4) + R() * 6;
        rock(x + 5, s, 'wall', 19 + R() * 14, 0.2, -1.57 + (R() - 0.5) * 0.6);
      }
      if (s - lastFall > 58 && R() < 0.03) {
        lastFall = s;
        const x = cx(s) + 33 - 5 * N.n2(s / 26, 4);
        falls.push({
          x,
          z: -s,
          y: ground(x - 3, -s, G) - 1.2,
          size: 15 + R() * 8,
          v: falls.length,
          ry: -1.57,
        });
      }
    }
    // loose rocks and outcrops everywhere, never on the clear line
    for (let s = 30; s < L + 120; s += 1.6) {
      const d = col(rockD, s);
      const x = cx(s) + (R() * 2 - 1) * 150;
      if (R() > d * 0.55 * (0.5 + 1.3 * Math.max(0, N.n2(x / 40, s / 40) + 0.35))) continue;
      const q = R();
      const size = q < 0.62 ? 0.7 + R() * 1.5 : q < 0.9 ? 2.4 + R() * 3.6 : 6 + R() * 8;
      if (Math.abs(x - line(s)) < 7.5 + size * 0.75) continue;
      if (kicks.some((k) => s > k.s - 34 && s < k.s + 70 && Math.abs(x - k.x) < k.w + 3 + size)) continue;
      ground(x, -s, G);
      if (G.ice > 0.05 || steep() > 1.1) continue;
      rock(x, s, size > 5 ? 'crag' : 'stone', size, 0.24);
      // a big one brings a few small ones along
      if (size > 3)
        for (let i = 0; i < 3 + R() * 4; i++) {
          const a = R() * 6.28;
          const e = size * (0.55 + R() * 0.7);
          const xx = x + Math.cos(a) * e;
          const ss = s + Math.sin(a) * e;
          if (Math.abs(xx - line(ss)) > 7.5) rock(xx, ss, 'stone', size * (0.1 + R() * 0.2), 0.25);
        }
    }
    // woods: thick beside the run, a few trees in it to ride round
    const step = 4.6;
    for (let s = -60; s < L + 420; s += step)
      for (let x = -250; x < 250; x += step) {
        const px = x + R() * step * 0.95;
        const ps = s + R() * step * 0.95;
        const q = R();
        const big = R();
        const t = px - cx(ps);
        const a = Math.abs(t);
        const w = col(wide, ps);
        const d = col(treeD, clamp(ps, 0, L + 60));
        if (d < 0.01) continue;
        const clump = clamp(0.5 + 1.25 * N.fbm2(px / 47, ps / 47, 2));
        const inside = sm(w + 9, w - 3, a);
        let p = d * lerp(0.7 * clump, 0.085 * clump, inside);
        if (a > 70) p *= 0.72;
        if (q > p) continue;
        const clear = lerp(5.5, 6.5, inside);
        if (Math.abs(px - line(ps)) < clear) continue;
        if (kicks.some((k) => ps > k.s - 36 && ps < k.s + 74 && Math.abs(px - k.x) < k.w + 4)) continue;
        ground(px, -ps, G);
        if (G.ice > 0.03 || steep() > 0.95) continue;
        if (rocks.some((o) => Math.abs(o.z + ps) < o.size && Math.abs(o.x - px) < o.size * 0.6)) continue;
        const h = (big < 0.14 ? 2.8 + R() * 3 : 8.5 + R() * 11) * (0.85 + 0.3 * clump);
        trees.push({
          x: px,
          z: -ps,
          y: ground(px, -ps) - 0.25,
          h,
          v: (R() * 64) | 0,
          ry: R() * 6.28,
          r: 0.16 + h * 0.022,
        });
      }
    trees.sort((a, b) => b.z - a.z);
    rocks.sort((a, b) => b.z - a.z);
  };
  /** Far woods, on the land around: pictures of trees only. */
  const farWoods = (max) => {
    const out = [];
    const r = rng(def.seed + 99);
    for (let tries = 0; tries < max * 9 && out.length < max; tries++) {
      const x = (r() * 2 - 1) * 1500;
      const s = 500 + r() * 4600;
      if (Math.abs(x - cx(clamp(s, 0, L))) < 246 && s < NEAR.S0 + NS - 30) continue;
      const y = farY(x, s);
      const g = Math.hypot(farY(x + 6, s) - farY(x - 6, s), farY(x, s + 6) - farY(x, s - 6)) / 12;
      if (g > 0.62 || N2.fbm2(x / 260, s / 260, 3) < -0.06) continue;
      if (s < def.woodsFrom - 200 + 300 * r()) continue;
      out.push({ x, z: -s, y: y - 0.6, h: 8 + r() * 9, v: (r() * 64) | 0 });
    }
    return out;
  };

  const M = {
    def,
    L,
    H,
    ICE,
    FH,
    base,
    spans,
    drops,
    kicks,
    trees,
    rocks,
    falls,
    cx,
    line,
    river,
    width: (s) => col(wide, s),
    grade: (s) => col(grade, s),
    is: (kind, s) => col(W[kind], s),
    baseY: (s) => wayDown(s),
    ground,
    farWoods,
    floor,
    fill,
    fillFar,
    plant,
    /** The work, in slices, so that a loading bar can move: call until it returns 1. */
    done: 0,
    step(ms = 12) {
      const t0 = globalThis.performance ? performance.now() : 0;
      const parts = NS / 40 + FAR.NS / 50 + 1;
      do {
        const k = M.done;
        if (k < NS / 40) fill(k * 40, k * 40 + 40);
        else if (k < NS / 40 + FAR.NS / 50) fillFar((k - NS / 40) * 50, (k - NS / 40) * 50 + 50);
        else if (k < parts) plant();
        else return 1;
        M.done++;
      } while (performance.now() - t0 < ms);
      return M.done / parts;
    },
    build() {
      while (M.step(1000) < 1);
      return M;
    },
  };
  return M;
}
