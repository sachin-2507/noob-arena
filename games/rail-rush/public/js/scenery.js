// The way Rail Rush runs along, in pieces of 50 m laid end to end (z 0 to -50 in each): Sunset Yards in the golden
// hour, the Neon Subway deep under the harbour, the Sky Bridge over the bay and the tunnel back through the cliff.
// A piece is built once (REAL.Batch: one mesh per surface) and its copies share everything.
import { LINES, car, piece as graffiti } from './trains.js';
import { sign, neon, NEON_COL } from './signs.js';

export const SEG = 50;
export const CYCLE = 45; // pieces till the way repeats (2250 m, as the zones do)
export const TUNNEL = [750, 1500];
export const CLIFF = [2150, 2250];
const PI = Math.PI;
const LOW = REAL.LOW;
const { vm } = REAL;
const { props } = REAL;
const TRACKS = [-3.2, 0, 3.2];

/* ---------------- surfaces ---------------- */
const M = {
  steel: (o) => vm('steel', { rough: 0.5, metal: 0.6, macro: 0.15, ...o }),
  rail: () => vm('steel', { rough: 0.2, metal: 0.95 }),
  rust: (o) => vm('rust', { macro: 0.25, rough: 0.95, metal: 0.2, ...o }),
  paint: (o) => vm('paint', { rough: 0.5, metal: 0.05, macro: 0.2, ...o }),
  coat: (o) => vm('steel', { rough: 0.5, metal: 0.12, macro: 0.24, tile: 2.2, ...o }), // painted steelwork
  plain: (o) => vm('plain', { rough: 0.8, ...o }),
  concrete: (o) => vm('concrete', { macro: 0.24, ...o }),
  floor: (o) => vm('concreteFloor', { macro: 0.24, ...o }),
  brick: (o) => vm('brick', { macro: 0.24, ...o }),
  tiles: (o) => vm('tiles', { macro: 0.08, rough: 0.22, ...o }),
  wood: (o) => vm('planks', { macro: 0.22, ...o }),
};
const each = (step, from, f, to = -SEG) => {
  for (let z = from; z > to + 0.01; z -= step) f(z);
};

/* ---------------- the track ---------------- */
/** One rail along z: foot, web and a bright running edge. */
function rail(b, x, y, z0, z1) {
  const R = M.rust();
  const dk = '#7d6656';
  b.quad(
    M.rail(),
    [x - 0.034, y + 0.15, z0],
    [x + 0.034, y + 0.15, z0],
    [x + 0.034, y + 0.15, z1],
    [x - 0.034, y + 0.15, z1],
    '#c3c8cb',
  );
  for (const s of [-1, 1]) {
    const strip = (x0, y0, x1, y1, c, m = R) => {
      const [a, e] = [
        [x + s * x0, y + y0],
        [x + s * x1, y + y1],
      ];
      if (s > 0) b.quad(m, [...a, z0], [...a, z1], [...e, z1], [...e, z0], c);
      else b.quad(m, [...a, z1], [...a, z0], [...e, z0], [...e, z1], c);
    };
    strip(0.037, 0.112, 0.034, 0.15, s * x > 0 ? '#8b7768' : '#b4b3b0', s * x > 0 ? R : M.rail());
    strip(0.012, 0.03, 0.012, 0.115, '#5d4a3e');
    strip(0.072, 0.0, 0.012, 0.03, dk);
  }
}
/** kind: 'yard' (stone bed, concrete sleepers), 'under' (rails set on a wet slab), 'deck' (timber on steel). */
function track(b, kind, xs = TRACKS, z0 = 0, z1 = -SEG) {
  const rnd = REAL.rng(kind.length * 31 + xs.length);
  for (const x of xs) {
    for (const s of [-1, 1]) rail(b, x + s * 0.7175, 0, z0, z1);
    if (kind === 'yard') {
      const C = M.concrete({ foot: 0.2, tile: 1.4 });
      each(
        0.625,
        z0 - 0.3125,
        (z) => {
          const v = 0.8 + rnd() * 0.26;
          const c = REAL.C('#a8adb3', v);
          b.box(C, x, -0.09, z, 2.46, 0.18, 0.25, c, 'y');
          for (const s of [-1, 1]) {
            // the seat of the rail: a stain of rust, two spring clips
            b.box(M.rust(), x + s * 0.7175, 0.004, z, 0.3, 0.012, 0.17, '#6d5546', 'y');
            if (!LOW)
              for (const d of [-0.105, 0.105])
                b.box(M.rust(), x + s * 0.7175 + d, 0.028, z, 0.05, 0.045, 0.1, '#5f4a3d', 'y');
          }
        },
        z1,
      );
    } else if (kind === 'under') {
      const I = M.rust();
      each(
        0.75,
        z0 - 0.375,
        (z) => {
          for (const s of [-1, 1]) {
            b.box(I, x + s * 0.7175, 0.012, z, 0.36, 0.026, 0.19, '#54443a', 'y');
            for (const d of [-0.125, 0.125])
              b.box(I, x + s * 0.7175 + d, 0.04, z, 0.045, 0.05, 0.05, '#7a6353', 'y');
          }
        },
        z1,
      );
    } else {
      const W = vm('wood', { local: true, rough: 0.85, macro: 0.25, bump: 1.4 });
      each(
        0.5,
        z0 - 0.25,
        (z) => {
          // one balk of timber: the grain runs its whole length
          const c = REAL.C('#8c8074', 0.62 + rnd() * 0.42);
          const [X, Z, o] = [1.3 + rnd() * 0.05, z + (rnd() - 0.5) * 0.03, rnd() * 7];
          const uv = [o, o, o + 0.32, o + 1.3];
          b.quad(
            W,
            [x + X, 0, Z + 0.125],
            [x + X, 0, Z - 0.125],
            [x - X, 0, Z - 0.125],
            [x - X, 0, Z + 0.125],
            c,
            uv,
          );
          b.quad(
            W,
            [x + X, -0.2, Z + 0.125],
            [x + X, 0, Z + 0.125],
            [x - X, 0, Z + 0.125],
            [x - X, -0.2, Z + 0.125],
            c,
            uv,
          );
          for (const s of [-1, 1])
            b.box(
              W,
              x + s * (X - 0.01),
              -0.1,
              Z,
              0.02,
              0.2,
              0.25,
              REAL.C('#6a5f54', 0.9),
              `yYzZ${s > 0 ? 'x' : 'X'}`,
            );
          for (const s of [-1, 1])
            b.box(M.rust(), x + s * 0.7175, 0.006, z, 0.32, 0.014, 0.18, '#5f4c40', 'y');
        },
        z1,
      );
    }
  }
}
const flat = (b, m, x0, x1, y, c, z0 = 0, z1 = -SEG, y1 = y) =>
  b.quad(m, [x0, y, z0], [x1, y1, z0], [x1, y1, z1], [x0, y, z1], c);
/** A wall along the way at x, from y0 to y1, its face towards the track (or away, with out). */
function side(b, m, x, y0, y1, c, z0 = 0, z1 = -SEG, out = false) {
  if (x < 0 !== out) b.quad(m, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], c);
  else b.quad(m, [x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], c);
}
/** The bed of the main line in the open. */
function bed(b) {
  const B = vm('ballast', { macro: 0.16 });
  flat(b, B, -5.2, 5.2, -0.045, '#b5aba0');
  flat(b, B, -6.3, -5.2, -0.42, '#a79c90', 0, -SEG, -0.045);
  flat(b, B, 5.2, 6.3, -0.045, '#a79c90', 0, -SEG, -0.42);
  // cable trough with its lids
  const C = M.concrete({ tile: 1.2 });
  each(1, -0.5, (z) =>
    b.box(C, 6.15, -0.24, z, 0.42, 0.2, 0.975, REAL.C('#a8a398', 0.85 + REAL.hash(z * 2, 3) * 0.25), 'y'),
  );
}
/** The rail that carries the current, on its insulators, under a board. */
function live(b, x, z0 = 0, z1 = -SEG) {
  const s = Math.sign(x);
  b.box(M.rust(), x, 0.17, (z0 + z1) / 2, 0.08, 0.13, z0 - z1, '#6e5949', 'zZ');
  b.box(M.wood({ tile: 1 }), x + s * 0.03, 0.4, (z0 + z1) / 2, 0.26, 0.045, z0 - z1, '#b9a27c', 'zZ');
  each(
    2.5,
    z0 - 1.25,
    (z) => {
      b.box(M.rust(), x + s * 0.17, 0.2, z, 0.035, 0.42, 0.07, '#5c4b3f');
      b.box(M.rust(), x + s * 0.08, 0.37, z, 0.2, 0.03, 0.07, '#5c4b3f');
      b.cyl(M.plain({ rough: 0.35 }), x, 0.05, z, 0.055, 0.05, 0.11, '#7a4a34', 8);
    },
    z1,
  );
}

/* ---------------- Sunset Yards ---------------- */
/** The street side: a retaining wall with the old town on top of it. */
function town(b, extra, seed, { h = 4.3, street = true } = {}) {
  const rnd = REAL.rng(seed * 97 + 5);
  const X = -9.4;
  const W = seed % 2 ? M.concrete({ foot: 0.6 }) : M.brick({ foot: 0.6 });
  const col = seed % 2 ? '#aeb4bb' : '#b9a69a';
  const T = M.concrete({ tile: 2 });
  flat(b, vm('dirt', { macro: 0.24 }), X, -6.2, -0.4, '#a3917c');
  side(b, W, X, -0.45, h, col);
  each(6.25, -3.125, (z) => {
    b.box(W, X + 0.16, h / 2 - 0.3, z, 0.36, h + 0.3, 0.75, col, 'yx');
    b.box(T, X + 0.17, h - 0.32, z, 0.46, 0.16, 0.86, '#a9a294', 'x');
    b.cyl(M.rust(), X + 0.03, 0.7, z - 3.1, 0.06, 0.06, 0.16, '#6b5445', 8, 0, PI / 2); // a drain
  });
  b.box(T, X + 0.08, h + 0.09, -25, 0.62, 0.2, SEG, '#b5afa2', 'zZ');
  b.box(T, X + 0.05, 0.1, -25, 0.2, 0.9, SEG, '#9b9588', 'zZxy');
  // painted pieces between the piers
  for (const i of [1, 3, 4, 6]) {
    if (rnd() < 0.25) continue;
    graffiti(
      b,
      Math.floor(rnd() * 4),
      X + 0.02,
      1.75 + rnd() * 0.3,
      -6.25 * i - 0.05,
      PI / 2,
      5 + rnd() * 0.5,
      2.3,
      '#d6cfc2',
    );
  }
  for (let i = 0; i < 8; i++) props.fence(b, X - 0.1, h + 0.18, -3.125 - i * 6.25, PI / 2, 6.25, 1.5);
  if (!street) return;
  // the street on top: pavement, kerb, road, lamps, parked cars
  const S = M.floor({ tile: 2.4 });
  flat(b, S, X - 2.4, X, h, '#b3aea4');
  b.box(T, X - 2.45, h - 0.02, -25, 0.16, 0.14, SEG, '#a39d92', 'zZy');
  flat(b, vm('asphalt', { macro: 0.2 }), X - 8.4, X - 2.4, h - 0.1, '#9a9a9a');
  flat(b, S, X - 11.2, X - 8.4, h, '#b3aea4');
  each(12.5, -9, (z) => props.lamp(b, X - 2, h, z, PI, { h: 6.4, arm: 1.6, on: false }));
  const kinds = ['sedan', 'hatch', 'suv', 'van', 'pickup'];
  each(7.4, -4 - rnd() * 3, (z) => {
    if (rnd() < 0.7)
      CARS.add(b, kinds[Math.floor(rnd() * 5)], X - 3.6, h - 0.1, z, rnd() < 0.8 ? 0 : PI, {
        color: CARS.PAINTS[Math.floor(rnd() * CARS.PAINTS.length)],
      });
  });
  // the houses
  const st = ['brick', 'brick', 'stone', 'plaster', 'brick', 'office'];
  const cols = {
    brick: ['#ffffff', '#d9b9a4', '#c99a86', '#e8d6c4'],
    stone: ['#e6dccb', '#d2c6b2'],
    plaster: ['#e3cfae', '#d8b79a', '#cfd0c4'],
    office: ['#d9d3c8'],
  };
  let z = 0;
  let i = 0;
  while (z > -SEG + 0.1) {
    const left = SEG + z;
    const w = left < 22 ? left : 11 + Math.floor(rnd() * 4) * 1.5;
    const style = st[(seed * 3 + i) % st.length];
    const c = cols[style];
    const H = 13 + Math.floor(rnd() * 5) * 3.2;
    b.at(X - 11.2 - 6, h, z - w / 2);
    REAL.building(b, 12, H, w - 0.05, {
      style,
      color: c[Math.floor(rnd() * c.length)],
      lit: 0.22,
      light: 0.9,
      shop: 4,
      sideShop: true,
      seed: seed * 10 + i,
      escape: style === 'brick' && w > 12 ? 'e' : '',
      blank: 'nsw',
    });
    b.pop();
    z -= w;
    i++;
  }
  if (rnd() < 0.7)
    extra.forest.push(
      { kind: 'oak', x: X - 9.6, y: h, z: -14 - rnd() * 6, s: 0.72 },
      { kind: 'oak', x: X - 9.4, y: h, z: -38, s: 0.66 },
    );
}
/** The low side: poles with wires along the line, weeds, whatever lies about. */
function verge(b, extra, seed, { x0 = 6.3, x1 = 46, poles = true } = {}) {
  const rnd = REAL.rng(seed * 57 + 3);
  flat(b, vm('dirt', { macro: 0.28 }), x0 - 0.05, x1, -0.42, '#ab987f');
  if (poles) {
    for (const z of [-12.5, -37.5]) props.powerPole(b, 7.7, -0.42, z, 0, 8.4);
    const wire = M.plain({ rough: 0.6 });
    for (const [dx, y] of [
      [-0.85, 7.5],
      [0, 7.62],
      [0.85, 7.5],
      [0.1, 6.3],
    ])
      for (let i = 0; i < 2; i++)
        for (let k = 0; k < 6; k++) {
          // slack between two poles, 25 m apart; the pieces meet halfway
          const p = (t) => [7.7 + dx, y - 0.42 - 0.62 * Math.sin(((t + 0.5) % 1) * PI), -t * 25];
          b.bar(wire, p(i + k / 6), p(i + (k + 1) / 6), 0.014, '#1c1d1f', 4);
        }
  }
  for (let i = 0; i < (LOW ? 26 : 90); i++) {
    const x = x0 + 0.3 + rnd() ** 1.6 * 14;
    extra.tufts.push([x, -0.44, -rnd() * SEG, 0.7 + rnd() * 1.1]);
  }
  for (let i = 0; i < (LOW ? 10 : 34); i++)
    extra.tufts.push([-9.1 + rnd() * 2.4, -0.44, -rnd() * SEG, 0.6 + rnd() * 0.9]);
  if (rnd() < 0.8) {
    // spare rails and sleepers left by the line
    const z = -8 - rnd() * 30;
    for (let i = 0; i < 3; i++) b.box(M.rust(), 7 + i * 0.2, -0.33, z, 0.12, 0.14, 9, '#7c6353');
    for (let i = 0; i < 5; i++)
      b.box(M.wood(), -7.4, -0.3 + Math.floor(i / 3) * 0.2, z - 4 + (i % 3) * 0.3, 2.3, 0.2, 0.25, '#6f5f4e');
  }
  for (const z of [-4 - rnd() * 8, -30 - rnd() * 14])
    (sign(b, ['speed', 'km', 'danger'][Math.floor(rnd() * 3)], 6.95, 1.5, z, 0, 0.62),
      b.cyl(M.steel(), 6.95, 0.4, z - 0.09, 0.035, 0.035, 1.7, '#7e8386', 8));
}
/** A colour light signal with its ladder and boxes. */
function signal(b, x, z, go = 1) {
  const S = M.steel();
  const D = M.plain({ rough: 0.55 });
  b.box(M.concrete(), x, -0.25, z, 0.7, 0.5, 0.7, '#a9a498', 'y');
  b.cyl(S, x, 2.6, z, 0.075, 0.065, 5.2, '#8b9093', 12);
  b.box(D, x, 4.55, z + 0.1, 0.44, 1.35, 0.14, '#17181a');
  for (const [i, c] of [
    [1, '#3dff8e'],
    [0, '#ffb52e'],
    [-1, '#ff2f1f'],
  ]) {
    const on = i === go;
    b.cyl(
      on ? REAL.glowMat(4) : D,
      x,
      4.55 + i * 0.4,
      z + 0.18,
      0.1,
      0.1,
      0.03,
      on ? c : '#26282a',
      16,
      PI / 2,
    );
    b.geo(
      D,
      REAL.shape('rr:hood', () =>
        new THREE.CylinderGeometry(0.13, 0.13, 0.2, 14, 1, true, 0, PI)
          .rotateZ(PI / 2)
          .rotateY(PI / 2)
          .rotateX(0),
      ),
      '#17181a',
      x,
      4.55 + i * 0.4,
      z + 0.26,
      0,
      PI / 2,
      0,
    );
  }
  b.box(S, x + 0.32, 0.65, z, 0.4, 0.9, 0.32, '#8b9093');
  for (let i = 0; i < 12; i++) b.box(S, x, 0.4 + i * 0.32, z - 0.17, 0.34, 0.025, 0.025, '#6e7376');
  for (const s of [-1, 1]) b.box(S, x + s * 0.17, 2.2, z - 0.17, 0.03, 3.9, 0.03, '#6e7376');
}
/** Two side tracks with cars standing on them. */
function sidings(b, extra, seed, xs = [10.6, 14.4]) {
  flat(b, vm('ballast', { macro: 0.18 }), xs[0] - 2.1, xs[xs.length - 1] + 2.1, -0.045, '#a4988a');
  flat(b, vm('ballast', { macro: 0.18 }), xs[0] - 3, xs[0] - 2.1, -0.42, '#998d80', 0, -SEG, -0.045);
  track(b, 'yard', xs);
  const rnd = REAL.rng(seed * 11 + 1);
  xs.forEach((x, i) => {
    for (let k = 0; k < 2; k++) {
      if (i === 0 && k === (seed & 1)) continue;
      b.at(x, 0, -3 - k * 22 - rnd() * 3);
      car(b, { line: (seed + i + k) % 4, art: (seed + k * 2 + i) % 4 });
      b.pop();
    }
  });
}
/** A mast with a crown of floodlights. */
function tower(b, x, z, h = 19) {
  const S = M.steel();
  b.box(M.concrete(), x, -0.1, z, 1.5, 0.8, 1.5, '#a9a498', 'y');
  b.cyl(S, x, h / 2, z, 0.24, 0.12, h, '#8e9497', 14);
  b.box(S, x, h, z, 2.6, 0.12, 0.9, '#767c7f');
  for (let i = -2; i <= 2; i++) {
    b.at(x + i * 0.55, h + 0.28, z + 0.3, 0, 0.6);
    b.box(M.plain({ rough: 0.5 }), 0, 0, 0, 0.42, 0.34, 0.24, '#2c2f31');
    b.box(REAL.glowMat(1), 0, 0, 0.125, 0.36, 0.28, 0.01, '#e9e4d4');
    b.pop();
  }
}
/** A brick goods shed with painted lettering, a loading dock and roller doors. */
function shed(b, x, z, w, l, k, seed) {
  const B = M.brick({ foot: 0.6 });
  const T = M.concrete({ tile: 2 });
  const H = 8.5;
  const c = seed % 2 ? '#d2ab98' : '#ffffff';
  b.box(B, x, H / 2 - 0.4, z, w, H, l, c, 'yY');
  b.box(M.floor(), x, H - 0.35, z, w, 0.12, l, '#8f8a82', 'y');
  for (const [dx, dz, ww, ll] of [
    [-w / 2, 0, 0.36, l + 0.36],
    [w / 2, 0, 0.36, l + 0.36],
    [0, l / 2, w, 0.36],
    [0, -l / 2, w, 0.36],
  ])
    b.box(T, x + dx, H - 0.1, z + dz, ww, 0.34, ll, '#b1aa9c');
  const X = x - w / 2;
  b.box(T, X - 1.1, 0.15, z, 2.2, 1.1, l - 1, '#a7a196', 'y');
  const n = Math.floor(l / 6);
  for (let i = 0; i < n; i++) {
    const q = z - l / 2 + (i + 0.5) * (l / n);
    b.box(
      vm('shutter', { macro: 0.2 }),
      X - 0.03,
      2.2,
      q,
      0.1,
      3,
      3,
      ['#7e8f8a', '#8f6f55', '#6e7f90'][(seed + i) % 3],
      'X',
    );
    b.box(T, X - 0.08, 3.82, q, 0.24, 0.26, 3.4, '#b1aa9c');
    b.at(X - 1.1, 4.4, q, -PI / 2);
    b.quad(
      vm('metalSheet', { side: true, macro: 0.2 }),
      [-1.9, -0.35, 1.1],
      [1.9, -0.35, 1.1],
      [1.9, 0.15, -1.1],
      [-1.9, 0.15, -1.1],
      '#7f8a88',
    );
    b.pop();
  }
  sign(b, k, X - 0.03, 6.35, z, -PI / 2, Math.min(l - 3, 17), { back: false, color: '#e4d9cc' });
  REAL.acUnit(b, x, H - 0.3, z + 3, 0.2);
  if (l > 20) REAL.waterTank(b, x + 1, H - 0.3, z - l * 0.3, 1);
}
/** A platform: slab, edge, canopy on columns, seats, signs and a crowd waiting. s: which side; k: the station. */
function platform(
  b,
  extra,
  s,
  k,
  { x1 = 9.4, canopy = true, seed = 1, under = false, vend = [-12.5, -37.5] } = {},
) {
  const T = M.concrete({ tile: 2, foot: 0.3 });
  const E = 4.95;
  const w = x1 - E;
  const cx = s * (E + w / 2);
  b.box(
    under ? M.tiles({ tile: 2.4, rough: 0.35 }) : M.floor({ tile: 2.2 }),
    cx,
    1.0,
    -25,
    w,
    0.14,
    SEG,
    under ? '#a69c8c' : '#bdb7ab',
    'yzZ',
  );
  side(b, T, s * (E + 0.28), -0.4, 0.95, '#6f6a62');
  b.box(T, s * (E + 0.1), 0.98, -25, 0.24, 0.2, SEG, '#cbc5b8', 'zZ');
  // the warning strip: yellow, with its rows of studs
  b.box(M.paint({ rough: 0.7 }), s * (E + 0.52), 1.075, -25, 0.56, 0.014, SEG, '#d8a21c', 'yzZ');
  if (!LOW)
    each(0.5, -0.25, (z) => {
      for (const d of [0.36, 0.52, 0.68])
        b.box(M.paint({ rough: 0.7 }), s * (E + d), 1.09, z, 0.07, 0.016, 0.3, '#c69012', 'y');
    });
  // ends, for the pieces without a platform beyond
  for (const [z, d] of [
    [0, 1],
    [-SEG, -1],
  ]) {
    b.at(cx, 0.3, z, d > 0 ? 0 : PI);
    b.quad(T, [-w / 2, -0.8, 0], [w / 2, -0.8, 0], [w / 2, 0.77, 0], [-w / 2, 0.77, 0], '#9d978b');
    b.pop();
  }
  const S = M.coat({ rough: 0.42 });
  const green = under ? '#24453c' : '#2f4a40';
  const col = s * (E + 2.55);
  each(6.25, -3.125, (z) => {
    if (canopy) {
      // a riveted column with brackets, a beam across, the roof sheets on purlins
      b.box(S, col, 2.75, z, 0.24, 3.4, 0.24, green, 'yY');
      b.box(S, col, 1.2, z, 0.4, 0.3, 0.4, green, 'y');
      b.box(S, col, 4.4, z, 0.36, 0.12, 0.36, green);
      b.box(S, s * (E + w / 2 - 0.1), 4.62, z, w + 0.3, 0.26, 0.14, green);
      for (const d of [-1, 1]) b.bar(S, [col, 3.7, z], [col + d * 0.95, 4.5, z], 0.045, green, 6);
    }
  });
  if (canopy) {
    const R = vm('metalSheet', { side: true, macro: 0.22 });
    const [xa, xb] = [s * (E - 0.1), s * (x1 + 0.1)];
    const q = (y0, y1, c, x0, xx) => {
      if (s > 0) b.quad(R, [x0, y0, 0], [xx, y1, 0], [xx, y1, -SEG], [x0, y0, -SEG], c);
      else b.quad(R, [xx, y1, 0], [x0, y0, 0], [x0, y0, -SEG], [xx, y1, -SEG], c);
    };
    q(5.0, 4.8, '#8d9a94', xa, col);
    q(4.8, 5.05, '#8d9a94', col, xb);
    b.box(S, xa, 4.88, -25, 0.07, 0.34, SEG, green, 'zZ');
    for (const d of [0.5, 1.5, 3.4]) b.box(S, s * (E + d), 4.78, -25, 0.07, 0.1, SEG, '#4a5a54', 'zZ');
    each(12.5, -6.25, (z) => {
      b.box(M.plain({ rough: 0.5 }), s * (E + 1.3), 4.58, z, 0.2, 0.09, 1.5, '#d8d8d2');
      b.box(REAL.glowMat(1.7), s * (E + 1.3), 4.53, z, 0.13, 0.02, 1.4, '#fff0cf');
    });
    // name boards hanging along the edge and across it
    for (const z of [-12.5, -37.5]) {
      sign(b, k, s * (E + 0.9), 4.0, z, (-s * PI) / 2, 2.9);
      sign(b, k, s * (E + 0.93), 4.0, z, (s * PI) / 2, 2.9, { back: false });
      for (const d of [-1, 1])
        b.bar(S, [s * (E + 0.93), 4.2, z + d], [s * (E + 0.93), 4.75, z + d], 0.016, '#22302c', 5);
    }
    for (const z of [-24.9, -43.7]) {
      sign(b, z < -30 ? 'exit' : 'up', col, 3.75, z, 0, 1.7);
      sign(b, 'clock', s * (E + 1.6), 3.9, z + 6.4, 0, 0.6, { lit: 0.5 });
      b.bar(S, [s * (E + 1.6), 4.2, z + 6.35], [s * (E + 1.6), 4.7, z + 6.35], 0.02, '#22302c', 5);
    }
  }
  // furniture
  const rnd = REAL.rng(seed * 7 + (s > 0 ? 1 : 2));
  for (const z of [-7, -19.5, -32, -44.5]) {
    props.bench(b, col + s * 0.5, 1.07, z, (-s * PI) / 2, '#7a5636');
    if (rnd() < 0.7) props.bin(b, col + s * 0.3, 1.07, z - 1.7, '#33433c');
  }
  for (const z of vend) {
    b.box(
      M.paint({ rough: 0.35 }),
      s * (x1 - 0.55),
      2.0,
      z,
      0.8,
      1.9,
      1.05,
      z < -30 ? '#a3281f' : '#1f4a68',
      'y',
    );
    sign(b, 'vend', s * (x1 - 0.965), 2.1, z, (-s * PI) / 2, 0.8, { h: 1.3, lit: 0.75, back: false });
  }
  // people waiting: along the edge, on the seats, by the columns, looking at their phones
  const list = [];
  const n = LOW ? 7 : 12;
  for (let i = 0; i < n; i++) {
    const z = -2.5 - (i + rnd() * 0.7) * (45 / n);
    const at = rnd();
    const look = HUMAN.random(rnd() < 0.5);
    const face = (-s * PI) / 2 + (rnd() - 0.5) * 1.3;
    if (at < 0.25)
      list.push([
        look,
        sit,
        col + s * 0.42,
        0.62,
        [-7, -19.5, -32, -44.5][i % 4] + (rnd() - 0.5) * 0.9,
        (-s * PI) / 2,
      ]);
    else
      list.push([
        look,
        at < 0.55 ? phone : at < 0.75 ? hips : 'idle',
        s * (E + 1.05 + rnd() * 1.1),
        1.07,
        z,
        face,
      ]);
  }
  extra.crowd.push(...list);
}
/* how they stand */
const sit = (P) => {
  for (const l of [P.legL, P.legR]) {
    l.g.rotation.x = -1.5;
    l.knee.rotation.x = 1.45;
  }
  P.legL.g.rotation.z = 0.12;
  P.legR.g.rotation.z = -0.12;
  for (const [a, s] of [
    [P.armL, 1],
    [P.armR, -1],
  ]) {
    a.g.rotation.set(-0.5, 0, s * 0.12);
    a.elbow.rotation.x = -0.95;
  }
  P.spine.rotation.x = 0.06;
};
const phone = (P) => {
  P.armR.g.rotation.set(-0.62, 0.3, -0.08);
  P.armR.elbow.rotation.x = -1.65;
  P.head.rotation.x = 0.42;
  P.legL.g.rotation.x = -0.12;
  P.legL.knee.rotation.x = 0.2;
};
const hips = (P) => {
  for (const [a, s] of [
    [P.armL, 1],
    [P.armR, -1],
  ]) {
    a.g.rotation.set(0.25, 0, s * 0.75);
    a.elbow.rotation.x = -1.6;
  }
  P.head.rotation.y = 0.5;
};
const stroll = (P) => {
  P.legL.g.rotation.x = -0.42;
  P.legR.g.rotation.x = 0.36;
  P.legR.knee.rotation.x = 0.3;
  P.armL.g.rotation.x = 0.4;
  P.armR.g.rotation.x = -0.4;
  P.armL.elbow.rotation.x = P.armR.elbow.rotation.x = -0.4;
};

const yard = {
  /** Old town on the left, a yard with containers and sheds on the right. */
  street(b, x) {
    track(b, 'yard');
    bed(b);
    live(b, 5.05);
    town(b, x, 1);
    verge(b, x, 1);
    for (let i = 0; i < 8; i++) props.fence(b, 9.2, -0.42, -3.125 - i * 6.25, PI / 2, 6.25, 2.1);
    const c = ['#8a3b2c', '#2f5a73', '#7d7a70', '#a8752c', '#3f5d48', '#6c2f2a'];
    for (let i = 0; i < 6; i++) {
      const z = -5 - i * 7.2;
      props.container(b, 13 + (i % 2) * 0.3, -0.42, z, PI / 2 + (i % 3) * 0.02, c[i], { name: i });
      if (i % 3 !== 1) props.container(b, 13.1, 2.17, z + 0.3, PI / 2, c[(i + 3) % 6], { name: i + 2 });
      if (i % 2) props.container(b, 16.4, -0.42, z, PI / 2, c[(i + 2) % 6], { name: i + 1 });
    }
    signal(b, 7.1, -24);
    shed(b, 28, -25, 13, 40, 'board3', 1);
    x.forest.push(
      { kind: 'oak', x: 19.6, y: -0.4, z: -8, s: 0.8 },
      { kind: 'bush', x: 10.6, y: -0.4, z: -47, s: 1.2 },
      { kind: 'bush', x: 10.4, y: -0.4, z: -3, s: 1 },
    );
  },
  /** A stop: platforms on both sides. */
  station(b, x) {
    track(b, 'yard');
    bed(b);
    platform(b, x, -1, 'yard', { seed: 3 });
    platform(b, x, 1, 'yard', { seed: 5, x1: 9.8 });
    town(b, x, 2);
    flat(b, vm('asphalt', { macro: 0.2 }), 9.8, 46, -0.1, '#a5a29c');
    // the back of the right platform: a wall with posters, and the station house behind it
    const B = M.brick({ foot: 0.5 });
    side(b, B, 9.7, 1.05, 3.4, '#d8b8a6');
    side(b, B, 9.9, -0.4, 3.4, '#d8b8a6', 0, -SEG, true);
    b.box(M.concrete({ tile: 2 }), 9.8, 3.48, -25, 0.44, 0.18, SEG, '#b9b2a4', 'zZ');
    for (let i = 0; i < 8; i++) {
      const z = -3.4 - i * 6.25;
      if (i % 4 === 3) sign(b, 'yard', 9.68, 2.5, z, -PI / 2, 2.6);
      else {
        sign(b, `po${i % 4}`, 9.68, 2.2, z + 0.75, -PI / 2, 1.05);
        sign(b, `po${(i + 2) % 4}`, 9.68, 2.2, z - 0.75, -PI / 2, 1.05);
      }
    }
    b.at(18.5, -0.1, -25);
    REAL.building(b, 11, 11, 30, {
      style: 'stone',
      color: '#dccfb8',
      seed: 5,
      lit: 0.3,
      blank: 'e',
      tank: false,
    });
    b.pop();
    // its clock tower
    b.box(vm('stone', { macro: 0.2 }), 15.2, 9, -25, 4.2, 18.4, 4.2, '#dccfb8', 'y');
    b.box(M.concrete({ tile: 2 }), 15.2, 18.4, -25, 4.9, 0.5, 4.9, '#b9ad98');
    b.geo(
      vm('roof', { local: false }),
      REAL.shape('rr:pyr', () => new THREE.ConeGeometry(3.3, 4, 4, 1).rotateY(PI / 4)),
      '#56635a',
      15.2,
      20.6,
      -25,
    );
    for (const ry of [0, -PI / 2]) {
      const [dx, dz] = ry ? [-2.12, 0] : [0, 2.12];
      b.at(15.2 + dx, 15.6, -25 + dz, ry);
      b.cyl(M.steel(), 0, 0, 0, 1.5, 1.5, 0.12, '#3b3f3f', 28, PI / 2);
      b.pop();
      sign(b, 'clock', 15.2 + dx * 1.045, 15.6, -25 + dz * 1.045, ry, 2.1, { back: false, lit: 0.35 });
    }
    x.forest.push({ kind: 'oak', x: 27, y: 0, z: -9, s: 0.9 }, { kind: 'oak', x: 28, y: 0, z: -42, s: 1 });
  },
  /** The depot: cars on side tracks under floodlight masts, a signal cabin. */
  depot(b, x) {
    track(b, 'yard');
    bed(b);
    live(b, -5.05);
    town(b, x, 3);
    verge(b, x, 3, { poles: false });
    sidings(b, x, 1);
    tower(b, 7.2, -30);
    signal(b, 7.05, -5, -1);
    // the cabin: brick below, windows all round above, a stair up the side
    const [cx, cz] = [20.6, -14];
    b.box(M.brick({ foot: 0.5 }), cx, 1.6, cz, 4.4, 4, 9, '#d9b7a3', 'y');
    b.box(M.wood(), cx, 3.75, cz, 4.7, 0.3, 9.3, '#e2dac8');
    b.box(M.plain({ rough: 0.06, env: 1.4 }), cx, 4.9, cz, 4.3, 2, 8.9, '#20303a', 'yY');
    each(1.1, cz + 4.4, (z) => b.box(M.paint(), cx - 2.17, 4.9, z, 0.09, 2, 0.09, '#eee8da'), cz - 4.6);
    for (const y of [4.2, 5.2]) b.box(M.paint(), cx - 2.17, y, cz, 0.07, 0.07, 8.9, '#eee8da');
    b.box(vm('roof'), cx, 6.1, cz, 5.3, 0.3, 9.9, '#5b5148');
    shed(b, 31, -28, 12, 36, 'board2', 2);
    x.forest.push(
      { kind: 'oak', x: 21, y: -0.4, z: -44, s: 0.85 },
      { kind: 'bush', x: 18, y: -0.4, z: -30, s: 1.2 },
    );
  },
  /** A street bridge high over the line, traffic on it. */
  bridge(b, x) {
    track(b, 'yard');
    bed(b);
    live(b, 5.05);
    town(b, x, 4);
    verge(b, x, 4, { poles: false });
    for (let i = 0; i < 8; i++) props.fence(b, 9.2, -0.42, -3.125 - i * 6.25, PI / 2, 6.25, 2.1);
    const S = M.coat({ rough: 0.55, macro: 0.3 });
    const T = M.concrete({ tile: 2, foot: 0.4 });
    const Z = -26;
    const Y = 13.4;
    const g = '#48605a';
    for (const d of [-5.2, -1.75, 1.75, 5.2]) {
      // plate girders with stiffeners
      b.box(S, 14, Y + 0.75, Z + d, 80, 1.5, 0.06, g);
      for (const y of [Y, Y + 1.5]) b.box(S, 14, y, Z + d, 80, 0.07, 0.5, g);
      if (Math.abs(d) > 5)
        for (let q = -24; q < 50; q += 1.6) b.box(S, q, Y + 0.75, Z + d, 0.06, 1.44, 0.26, g, 'yY');
    }
    b.box(T, 14, Y + 1.72, Z, 80, 0.36, 12.4, '#a39d92');
    b.box(vm('asphalt', { macro: 0.2 }), 14, Y + 1.94, Z, 80, 0.08, 9, '#8d8d8d', 'yxXzZ');
    for (const s of [-1, 1]) {
      b.box(T, 14, Y + 2.35, Z + s * 6, 80, 0.95, 0.22, '#b3ada1');
      b.bar(M.steel(), [-26, Y + 3.15, Z + s * 6], [54, Y + 3.15, Z + s * 6], 0.045, '#8a8f92');
      for (let q = -25; q < 54; q += 2.5)
        b.box(M.steel(), q, Y + 2.95, Z + s * 6, 0.06, 0.4, 0.06, '#8a8f92', 'yY');
    }
    sign(b, 'board1', 0, Y + 0.76, Z + 5.52, 0, 3.6, { h: 1.35 });
    for (const px of [-7.6, 7.4, 24]) {
      // piers: three columns under a cap
      b.box(T, px, Y - 0.45, Z, 1.5, 0.9, 12.6, '#b0a99b');
      for (const d of [-4.6, 0, 4.6]) {
        b.cyl(T, px, (Y - 0.9) / 2 - 0.3, Z + d, 0.55, 0.55, Y - 0.6, '#b0a99b', 18);
        if (d > 0)
          graffiti(
            b,
            (px > 0 ? 1 : 2) % 4,
            px + (px > 0 ? -0.57 : 0.57),
            1.9,
            Z + d,
            px > 0 ? -PI / 2 : PI / 2,
            1.05,
            0.6,
          );
      }
      b.box(T, px, 0.1, Z, 1.6, 1.1, 11.4, '#a39d92', 'y');
    }
    CARS.add(b, 'van', -5, Y + 1.98, Z + 2.2, PI / 2, { color: '#e3e1da' });
    CARS.add(b, 'sedan', 6, Y + 1.98, Z + 2.2, PI / 2, { color: '#7a1f1c', lights: true });
    CARS.add(b, 'suv', 15, Y + 1.98, Z - 2.2, -PI / 2, { color: '#22282e' });
    CARS.add(b, 'hatch', -14, Y + 1.98, Z - 2.2, -PI / 2, { color: '#4b6a86' });
    for (const q of [-4, 10]) props.lamp(b, q, Y + 1.9, Z - 5.4, 0, { h: 6, on: false });
    shed(b, 30, -10, 12, 17, 'board3', 3);
    x.forest.push(
      { kind: 'oak', x: 13, y: -0.4, z: -7, s: 0.9 },
      { kind: 'oak', x: 14, y: -0.4, z: -43, s: 1.05 },
      { kind: 'bush', x: 11, y: -0.4, z: -13, s: 1.2 },
      { kind: 'bush', x: 11.4, y: -0.4, z: -37, s: 1 },
    );
  },
  /** Backs of the houses, a hoarding, an embankment with trees. */
  hoarding(b, x) {
    track(b, 'yard');
    bed(b);
    live(b, -5.05);
    town(b, x, 5);
    verge(b, x, 5);
    const G = vm('grass', { macro: 0.3 });
    flat(b, G, 8.6, 15.5, -0.42, '#a39a6c', 0, -SEG, 3.1);
    flat(b, G, 15.5, 46, 3.1, '#a39a6c');
    for (let i = 0; i < (LOW ? 30 : 110); i++) {
      const u = REAL.hash(i, 71);
      x.tufts.push([8.8 + u * 7, -0.44 + u * 3.45, -REAL.hash(i, 72) * SEG, 0.8 + REAL.hash(i, 73)]);
    }
    // a hoarding on steel legs, lamps along its foot
    const S = M.steel();
    const [hx, hy, hz] = [12.6, 6.6, -27];
    b.at(hx, 0, hz, -0.95);
    for (const d of [-3.6, 0, 3.6]) {
      b.box(S, d, 4, -0.3, 0.24, 8, 0.24, '#6e7477', 'y');
      b.bar(S, [d, 5.6, -0.4], [d, 1.4, -2.2], 0.07, '#6e7477');
    }
    b.box(S, 0, 4.35, 0.5, 10.4, 0.06, 0.9, '#5d6366');
    b.pop();
    sign(b, 'board0', hx, hy + 0.1, hz, -0.95, 10.2, { d: 0.25 });
    x.forest.push(
      ...[
        [17, -4, 1],
        [19, -14, 1.15],
        [16.6, -21, 0.85],
        [20, -34, 1.2],
        [17, -41, 0.95],
        [21, -48, 1.05],
      ].map(([q, z, s]) => ({ kind: 'oak', x: q, y: 3, z, s })),
      ...[-9, -18, -37, -46].map((z, i) => ({
        kind: 'bush',
        x: 10.6 + i * 0.7,
        y: 0.5 + i * 0.25,
        z,
        s: 1.1,
      })),
    );
  },
};

/* ---------------- the Neon Subway ---------------- */
const IRON = '#27463d';
const CREAM = '#cfc6af';
/** The wet slab the rails are set in, with gullies between the tracks. */
function slab(b, x1) {
  const F2 = M.floor({ wet: 0.5, puddles: 0.7, tile: 3 });
  flat(b, F2, -x1, x1, 0, '#b3b1ad');
  for (const x of [-1.6, 1.6]) {
    b.box(M.plain({ rough: 0.9 }), x, 0.004, -25, 0.24, 0.01, SEG, '#0f1011', 'yzZ');
    each(LOW ? 0.5 : 0.25, -0.125, (z) => b.box(M.rust(), x, 0.012, z, 0.24, 0.02, 0.05, '#6d5a4c', 'yzxX'));
  }
}
/** Strip lights hanging in two rows (the ones shiny things reflect: see REAL.U.rows). */
function tubes(b, top) {
  each(12.5, -6.25, (z) => {
    for (const s of [-1, 1]) {
      const x = s * 4.9;
      b.box(M.paint({ rough: 0.4 }), x, 7.29, z, 0.3, 0.07, 2.7, '#c9cbc4');
      b.box(M.paint({ rough: 0.4 }), x, 7.35, z, 0.12, 0.08, 2.5, '#9da09a');
      for (const d of [-0.075, 0.075])
        b.bar(REAL.glowMat(5), [x + d, 7.22, z - 1.2], [x + d, 7.22, z + 1.2], 0.022, '#fff1d2', 6);
      for (const d of [-1.05, 1.05]) b.bar(M.steel(), [x, 7.36, z + d], [x, top, z + d], 0.012, '#6a6e70', 5);
    }
  });
}
/** Pipes and cables along a wall. */
function pipes(b, s, x, y, n = 3) {
  const c = ['#7b3a2c', '#8b8f8c', '#3d5a50', '#a08a5c'];
  let q = y;
  for (let i = 0; i < n; i++) {
    const r = [0.13, 0.085, 0.06, 0.05][i % 4];
    q -= r;
    b.bar(
      M.paint({ rough: 0.5, macro: 0.3 }),
      [s * (x - r - 0.06), q, 0],
      [s * (x - r - 0.06), q, -SEG],
      r,
      c[i % 4],
      10,
    );
    each(3.125, -1.56, (z) => {
      b.cyl(M.steel(), s * (x - r - 0.06), q, z, r + 0.018, r + 0.018, 0.07, '#6d7274', 10, PI / 2);
      b.box(M.steel(), s * (x - 0.03), q, z, 0.06, 0.1, 0.07, '#5d6264');
    });
    if (i === 0)
      each(12.5, -9.4, (z) =>
        b.cyl(M.paint(), s * (x - r - 0.06), q, z, r + 0.07, r + 0.07, 0.1, c[i], 12, PI / 2),
      );
    q -= r + 0.09;
  }
}
/** A cross-section swept along the way: pts [x, y][] from the left foot over to the right one, seen from inside. */
function sweep(b, m, pts, color, z0 = 0, z1 = -SEG) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const c = typeof color === 'function' ? color((p[1] + q[1]) / 2, i) : color;
    b.quad(m, [...p, z0], [...p, z1], [...q, z1], [...q, z0], c);
  }
}
/** Points of an arch: half width a, springing at y0, crown at y1. */
const arch = (a, y0, y1, n, e = 1) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = PI - (i / n) * PI;
    return [Math.cos(t) * a, y0 + Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** e * (y1 - y0)];
  });

/** Closes the end of a hall round its opening: pts from the left foot over to the right one. */
function collar(b, m, pts, color) {
  const [X, Y] = [14, 17];
  const e = pts[pts.length - 1][0];
  b.quad(m, [-X, -0.2, 0], [pts[0][0], -0.2, 0], [pts[0][0], Y, 0], [-X, Y, 0], color);
  b.quad(m, [e, -0.2, 0], [X, -0.2, 0], [X, Y, 0], [e, Y, 0], color);
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    if (q[0] - p[0] > 0.001) b.quad(m, [...p, 0], [...q, 0], [q[0], Y, 0], [p[0], Y, 0], color);
  }
}
const mirror = (half) => [...half, ...half.map(([x, y]) => [-x, y]).reverse()];

const under = {
  /** Steel frames and brick arches, a gallery along each side, another track behind the columns. */
  frames(b, x, o = {}) {
    track(b, 'under');
    slab(b, 11.4);
    const S = M.coat({ rough: 0.45, foot: 0.4 });
    const B = M.brick();
    for (const s of [-1, 1]) {
      const wx = s * 11.4;
      side(b, M.concrete({ foot: 0.7 }), wx, 0, 6.3, '#b4b6b6');
      // cables on brackets, a pipe under them, a painted line to stand behind
      for (let i = 0; i < 4; i++)
        b.bar(
          M.plain(),
          [wx - s * 0.16, 3.5 + i * 0.17, 0],
          [wx - s * 0.16, 3.5 + i * 0.17, -SEG],
          0.045,
          ['#1b1c1d', '#1b1c1d', '#5a1f18', '#1b1c1d'][i],
          6,
        );
      b.bar(
        M.paint({ rough: 0.5, macro: 0.3 }),
        [wx - s * 0.2, 4.55, 0],
        [wx - s * 0.2, 4.55, -SEG],
        0.13,
        '#35564a',
        10,
      );
      each(3.125, -1.56, (z) => {
        b.box(M.steel(), wx - s * 0.08, 3.76, z, 0.16, 0.74, 0.05, '#4c5052');
        b.cyl(M.steel(), wx - s * 0.2, 4.55, z, 0.15, 0.15, 0.07, '#5d6264', 10, PI / 2);
      });
      side(b, M.paint({ foot: 0.8, macro: 0.4 }), wx - s * 0.01, 0.02, 1.35, '#5f6c68');
      each(12.5, -9.4, (z) => {
        b.box(M.paint(), wx - s * 0.09, 5.35, z, 0.18, 0.16, 1.3, '#8f948f');
        b.box(REAL.glowMat(3.2), wx - s * 0.2, 5.34, z, 0.05, 0.09, 1.2, '#ffe4bd');
        x.halos.push({ x: wx - s * 0.5, y: 5.3, z, r: 2.4, color: '#ffdca8', power: 0.3 });
      });
      track(b, 'under', [s * 8.45]);
      live(b, s * 10.2);
      each(6.25, -3.125, (z) => {
        // the column: two flanges and a web, plates and rivets, painted dark below and cream above
        for (const [y, h, c] of [
          [1.05, 2.1, IRON],
          [3.85, 3.5, CREAM],
        ]) {
          for (const d of [-0.17, 0.17]) b.box(S, s * 5.5, y, z + d, 0.36, h, 0.035, c, 'yY');
          b.box(S, s * 5.5, y, z, 0.035, h, 0.31, c, 'yYzZ');
        }
        b.box(S, s * 5.5, 0.09, z, 0.56, 0.18, 0.56, IRON, 'y');
        if (!LOW)
          for (const d of [-0.19, 0.19])
            for (let y = 0.4; y < 5.4; y += 0.32)
              for (const e of [-0.12, 0.12])
                b.box(
                  S,
                  s * 5.5 + e,
                  y,
                  z + d,
                  0.035,
                  0.035,
                  0.014,
                  y < 2.1 ? IRON : CREAM,
                  d > 0 ? 'zyY' : 'ZyY',
                );
        for (const d of [-1, 1]) b.bar(S, [s * 5.5, 4.75, z], [s * 5.5, 5.62, z + d * 0.9], 0.05, CREAM, 6);
        // the frame above: a post on the gallery and a deep beam across
        b.box(S, s * 8.95, 9.2, z, 0.24, 5.8, 0.34, CREAM, 'yY');
        b.box(S, s * 7.2, 6.12, z, 3.6, 0.3, 0.26, CREAM, 'xXY');
        // niches in the wall behind, with a lamp now and then
        b.box(
          M.plain({ rough: 0.95 }),
          wx - s * 0.02,
          1.6,
          z - 3.1,
          0.06,
          2.5,
          1.5,
          '#1a1917',
          s > 0 ? 'X' : 'x',
        );
        b.box(M.concrete(), wx - s * 0.08, 2.95, z - 3.1, 0.18, 0.22, 1.9, '#b2ab9d');
      });
      // the girder carrying the gallery
      for (const [y, h, w] of [
        [5.95, 0.62, 0.05],
        [5.66, 0.05, 0.42],
        [6.26, 0.05, 0.42],
      ])
        b.box(S, s * 5.5, y, -25, w, h, SEG, CREAM, 'z');
      each(1.5625, -0.78, (z) => b.box(S, s * 5.5, 5.95, z, 0.3, 0.56, 0.03, CREAM, 'yY'));
      const [ga, gb] = [s * 5.35, s * 11.5];
      b.box(M.floor(), (ga + gb) / 2, 6.36, -25, Math.abs(gb - ga), 0.16, SEG, '#938d82', 'z');
      // railing
      for (const y of [6.95, 7.45]) b.bar(S, [s * 5.42, y, 0], [s * 5.42, y, -SEG], 0.026, IRON, 6);
      each(LOW ? 1.5625 : 0.78125, -0.39, (z) => b.box(S, s * 5.42, 6.93, z, 0.03, 1.02, 0.03, IRON, 'yY'));
      // the wall of the gallery: tiles, a band of mosaic, brick above
      side(b, M.tiles(), s * 9.1, 6.44, 9.1, '#cfc8b6');
      sign(b, 'mosaic', s * 9.08, 9.25, -25, (-s * PI) / 2, SEG, { h: 0.4, repeat: 8, back: false });
      side(b, B, s * 9.1, 9.45, 12.95, '#a58d80');
      pipes(b, s, 9.1, 11.9, 4);
      each(12.5, -12.5, (z) => {
        b.box(M.paint({ foot: 0.3 }), s * 9.06, 7.5, z, 0.1, 2.1, 1.05, z < -30 ? '#6b2a22' : '#2f4a5a');
        b.box(M.steel(), s * 8.99, 7.45, z + 0.38, 0.05, 0.05, 0.12, '#b9bdbf');
        b.box(REAL.glowMat(2.2), s * 8.98, 8.85, z, 0.06, 0.16, 0.42, z < -30 ? '#ff4a2e' : '#6dffb0');
        sign(b, `po${((-z / 12.5) % 4) | 0}`, s * 9.06, 7.85, z + 3.4, (-s * PI) / 2, 1.1, { lit: 0.35 });
        b.box(M.paint(), s * 8.95, 7.6, z - 2.6, 0.3, 1.2, 0.8, '#7d837f');
        sign(b, 'live', s * 8.79, 7.75, z - 2.6, (-s * PI) / 2, 0.34, { back: false });
      });
    }
    // the roof: beams across, brick arches sprung between them
    const n = LOW ? 4 : 6;
    each(6.25, -3.125, (z) => {
      b.box(S, 0, 12.2, z, 18.2, 0.7, 0.05, CREAM, 'xX');
      for (const y of [11.86, 12.54]) b.box(S, 0, y, z, 18.2, 0.06, 0.42, CREAM, 'xX');
      if (!LOW) for (let q = -8.4; q <= 8.5; q += 1.4) b.box(S, q, 12.2, z, 0.04, 0.62, 0.3, CREAM, 'yYzZ');
      for (let i = 0; i < n; i++) {
        const p = (k) => {
          // (from the middle of one bay to the middle of the next, so that a piece ends as it begins)
          const t = k / n - 0.5;
          return [12.05 + Math.abs(Math.sin(t * PI)) * 0.75, z - t * 6.25];
        };
        const [[ya, za], [yb, zb]] = [p(i), p(i + 1)];
        b.quad(B, [-9.1, yb, zb], [9.1, yb, zb], [9.1, ya, za], [-9.1, ya, za], '#93796c');
      }
    });
    b.box(B, 0, 12.4, -0.02, 18.2, 0.9, 0.04, '#93796c');
    tubes(b, 12.1);
    if (o.open) return;
    collar(
      b,
      M.concrete({ tile: 2 }),
      mirror([
        [-11.4, 0],
        [-11.4, 6.3],
        [-9.1, 6.3],
        [-9.1, 12.3],
      ]),
      '#a49d90',
    );
    // a repair crew's things in the bay on the right
    props.drum(b, 6.6, 0, -19, '#8a5a1e');
    props.cone(b, 6.4, 0, -21.4);
    props.cone(b, 6.4, 0, -17.2);
  },
  /** A deep tube: rings of cast iron bolted together. */
  rings(b) {
    track(b, 'under');
    slab(b, 8.6);
    const I = M.coat({ rough: 0.55, macro: 0.3 });
    const K = vm('steel', { rough: 0.6, metal: 0.4, macro: 0.3 });
    const n = LOW ? 14 : 20;
    const P = arch(9.2, 2.4, 13, n, 0.92);
    const Q = arch(8.98, 2.4, 12.76, n, 0.92);
    const pts = [[-8.9, 0], ...P, [8.9, 0]];
    const qts = [[-8.68, 0], ...Q, [8.68, 0]];
    const shade = (y) => REAL.C('#8f8b80', 0.72 + 0.4 * Math.max(0, 1 - Math.abs(y - 5) / 9));
    sweep(b, K, pts, shade);
    collar(b, M.concrete({ tile: 2 }), qts, '#a49d90');
    each(LOW ? 2.5 : 1.25, 0, (z) => {
      for (let i = 0; i < pts.length - 1; i++) {
        // the ribs between two rings
        const [a, c, e, f] = [pts[i], pts[i + 1], qts[i + 1], qts[i]];
        const col = shade((a[1] + c[1]) / 2 + 1);
        const w = 0.09;
        b.quad(I, [...f, z], [...e, z], [...c, z], [...a, z], col);
        b.quad(I, [...f, z], [...f, z - w], [...e, z - w], [...e, z], col);
      }
    });
    // and between the plates of a ring
    for (let i = 2; i < pts.length - 2; i++) {
      const [a, f] = [pts[i], qts[i]];
      const t = 0.045;
      const [dx, dy] = [(-(a[1] - f[1]) / 0.24) * t, ((a[0] - f[0]) / 0.24) * t];
      b.quad(
        I,
        [a[0] + dx, a[1] + dy, 0],
        [f[0] + dx, f[1] + dy, 0],
        [f[0] + dx, f[1] + dy, -SEG],
        [a[0] + dx, a[1] + dy, -SEG],
        '#77736a',
      );
      b.quad(
        I,
        [f[0] - dx, f[1] - dy, 0],
        [a[0] - dx, a[1] - dy, 0],
        [a[0] - dx, a[1] - dy, -SEG],
        [f[0] - dx, f[1] - dy, -SEG],
        '#77736a',
      );
      b.quad(
        I,
        [f[0] + dx, f[1] + dy, 0],
        [f[0] - dx, f[1] - dy, 0],
        [f[0] - dx, f[1] - dy, -SEG],
        [f[0] + dx, f[1] + dy, -SEG],
        '#8f8b80',
      );
    }
    for (const s of [-1, 1]) {
      // a walkway on each side with a rail, cables on hooks
      b.box(M.concrete({ foot: 0.3 }), s * 7.4, 0.5, -25, 2.7, 1.0, SEG, '#9a948a', 'yzZ');
      b.box(M.paint({ rough: 0.7 }), s * 6.12, 1.005, -25, 0.12, 0.012, SEG, '#d8a21c', 'yzZ');
      for (const y of [1.55, 2.05]) b.bar(I, [s * 6.25, y, 0], [s * 6.25, y, -SEG], 0.024, '#c9971f', 6);
      each(3.125, -1.56, (z) => b.bar(I, [s * 6.25, 1, z], [s * 6.25, 2.06, z], 0.028, '#c9971f', 6));
      for (let i = 0; i < 5; i++)
        b.bar(
          M.plain(),
          [s * 8.62, 2.4 + i * 0.16, 0],
          [s * 8.62, 2.4 + i * 0.16, -SEG],
          0.035,
          ['#1b1c1e', '#2b2422', '#1b1c1e', '#5a2a1f', '#1b1c1e'][i],
          6,
        );
      each(1.5625, -0.78, (z) => b.box(M.steel(), s * 8.68, 2.7, z, 0.12, 0.95, 0.04, '#5f6466'));
      each(12.5, -12.5, (z) => {
        b.box(REAL.glowMat(2.2), s * 8.5, 3.6, z, 0.1, 0.16, 0.34, '#6dffb0');
        sign(b, 'exit', s * 8.45, 3.25, z, (-s * PI) / 2, 0.9, { lit: 0.6 });
        b.box(M.paint({ foot: 0.2 }), s * 8.4, 1.7, z + 4.5, 0.5, 1.4, 0.9, '#7d837f');
        sign(b, 'live', s * 8.13, 1.95, z + 4.5, (-s * PI) / 2, 0.36, { back: false });
      });
    }
    tubes(b, 11.6);
  },
  /** The great station: a coffered vault over platforms on both sides, lit from below. */
  vault(b, x) {
    track(b, 'under');
    slab(b, 6);
    for (const s of [-1, 1]) platform(b, x, s, 'lime', { x1: 11.4, canopy: false, under: true, seed: s + 9 });
    const V = M.concrete({ tile: 2.4, macro: 0.12 });
    collar(b, V, [[-11.2, 0], ...arch(11.15, 3.6, 13.2, 20, 0.86), [11.2, 0]], '#d8ccb4');
    const n = LOW ? 11 : 15;
    const P = arch(11.6, 3.6, 13.7, n, 0.86);
    const Q = arch(11.15, 3.6, 13.2, n, 0.86);
    // (washed with light from the trough along its foot)
    const warm = (y) => REAL.C('#efe7da', 0.95 + 1.9 * Math.exp(-Math.max(0, y - 3.6) / 3.2));
    const step = SEG / (LOW ? 12 : 16);
    const lerp = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    for (let j = 0; j < Math.round(SEG / step); j++) {
      const [za, zb] = [-j * step, -(j + 1) * step];
      const g = 0.24;
      for (let i = 0; i < n; i++) {
        // one coffer: the frame round it, four sloping sides, the panel at the back
        const [q0, q1] = [Q[i], Q[i + 1]];
        const [a, c] = [lerp(q0, q1, 0.11), lerp(q0, q1, 0.89)];
        const [p0, p1] = [lerp(P[i], P[i + 1], 0.2), lerp(P[i], P[i + 1], 0.8)];
        const col = warm((q0[1] + q1[1]) / 2);
        const dim = col.clone().multiplyScalar(0.8);
        const [z0, z1] = [za - g, zb + g];
        const [y0, y1] = [z0 - 0.22, z1 + 0.22];
        b.quad(V, [...q0, za], [...q0, z0], [...q1, z0], [...q1, za], col);
        b.quad(V, [...q0, z1], [...q0, zb], [...q1, zb], [...q1, z1], col);
        b.quad(V, [...q0, z0], [...q0, z1], [...a, z1], [...a, z0], col);
        b.quad(V, [...c, z0], [...c, z1], [...q1, z1], [...q1, z0], col);
        b.quad(V, [...a, z0], [...a, z1], [...p0, y1], [...p0, y0], dim);
        b.quad(V, [...p1, y0], [...p1, y1], [...c, z1], [...c, z0], dim);
        b.quad(V, [...a, z0], [...p0, y0], [...p1, y0], [...c, z0], dim);
        b.quad(V, [...p0, y1], [...a, z1], [...c, z1], [...p1, y1], dim);
        b.quad(V, [...p0, y0], [...p0, y1], [...p1, y1], [...p1, y0], col.clone().multiplyScalar(0.9));
      }
    }
    for (const s of [-1, 1]) {
      // the wall below the vault: tiles, mosaic, names, lit posters; a trough of light runs along the top of it
      side(b, M.tiles(), s * 11.25, 1.05, 3.5, '#d6cdb8');
      sign(b, 'mosaic', s * 11.2, 3.2, -25, (-s * PI) / 2, SEG, { h: 0.42, repeat: 8, back: false });
      b.box(M.concrete({ tile: 2 }), s * 11.02, 3.62, -25, 0.56, 0.16, SEG, '#cfc4ac', 'zZ');
      b.box(REAL.glowMat(3), s * 11.05, 3.715, -25, 0.3, 0.02, SEG, '#ffd9a0', 'yzZ');
      for (let i = 0; i < 8; i++) {
        const z = -3.125 - i * 6.25;
        if (i % 3 === 0) sign(b, 'lime', s * 11.2, 2.35, z, (-s * PI) / 2, 3.3, { lit: 0.3 });
        else sign(b, `ad${(i + (s > 0 ? 0 : 2)) % 4}`, s * 11.2, 2.15, z, (-s * PI) / 2, 2.5, { lit: 0.55 });
      }
      // signs on posts, a kiosk with neon
      for (const z of [-15, -35]) {
        b.cyl(M.steel(), s * 7.6, 2.4, z, 0.06, 0.05, 2.7, '#3b4043', 12);
        sign(b, 'lime', s * 7.6, 3.5, z + 0.07, 0, 2.1, { lit: 0.35 });
        sign(b, 'up', s * 7.6, 3.02, z + 0.07, 0, 1.3, { lit: 0.35 });
      }
      kiosk(
        b,
        s,
        9.7,
        s > 0 ? -25 : -27,
        s > 0 ? ['ramen', 'open'] : ['records', 'h24'],
        s > 0 ? '#5a2a22' : '#20404c',
      );
    }
    // lamps of white glass on brass arms
    each(12.5, -6.25, (z) => {
      for (const s of [-1, 1]) {
        const lx = s * 4.9;
        b.bar(M.steel({ rough: 0.3 }), [lx, 7.7, z], [lx, 12.3, z], 0.025, '#b08d4c', 8);
        b.cyl(M.steel({ rough: 0.3 }), lx, 7.62, z, 0.12, 0.2, 0.14, '#b08d4c', 16);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * PI * 2;
          const [gx, gz] = [lx + Math.cos(a) * 0.62, z + Math.sin(a) * 0.62];
          b.bar(M.steel({ rough: 0.3 }), [lx, 7.6, z], [gx, 7.45, gz], 0.018, '#b08d4c', 6);
          b.ball(REAL.glowMat(2.4), gx, 7.24, gz, 0.18, '#ffe9c2', 12);
        }
        b.ball(REAL.glowMat(2.4), lx, 7.2, z, 0.26, '#ffe9c2', 14);
        x.halos.push({ x: lx, y: 7.25, z, r: 3.4, color: '#ffdca6', power: 0.32 });
      }
    });
  },
  /** An old tiled stop with shops along the platform and neon over them. */
  tiled(b, x) {
    track(b, 'under');
    slab(b, 6);
    const S = M.coat({ rough: 0.45, foot: 0.3 });
    const T = M.tiles();
    collar(
      b,
      T,
      mirror([
        [-10.6, 0],
        [-10.6, 4.9],
        [-9.4, 4.9],
        [-9.4, 12.3],
      ]),
      '#c9c1ae',
    );
    for (const s of [-1, 1]) {
      platform(b, x, s, 'tunnel', {
        x1: 10.6,
        canopy: false,
        under: true,
        seed: s + 14,
        vend: [-14.4, -30.3],
      });
      side(b, T, s * 10.6, 1.05, 4.9, '#d3cbb8');
      sign(b, 'mosaic', s * 10.57, 4.55, -25, (-s * PI) / 2, SEG, { h: 0.5, repeat: 7, back: false });
      each(6.25, -3.125, (z) => {
        // round columns, tiled below, with a wide head
        b.cyl(T, s * 7.4, 2.4, z, 0.3, 0.3, 2.8, '#d8d0bd', LOW ? 12 : 20);
        b.cyl(M.paint({ rough: 0.3 }), s * 7.4, 1.35, z, 0.315, 0.315, 0.6, '#1f5346', LOW ? 12 : 20);
        b.cyl(M.concrete({ tile: 2 }), s * 7.4, 4.3, z, 0.3, 0.62, 1.0, '#c9c0ac', LOW ? 12 : 20);
        sign(b, 'mosaic', s * 7.4 - s * 0.32, 3.2, z, (-s * PI) / 2, 0.42, { h: 0.2, back: false });
      });
      // the upper floor: a parapet, a hall behind glass, brick to the roof
      b.box(M.concrete({ tile: 2 }), s * 8.1, 4.98, -25, 5.1, 0.3, SEG, '#b7ae9b', 'z');
      b.box(T, s * 5.65, 5.65, -25, 0.24, 1.1, SEG, '#d3cbb8', 'zy');
      b.box(M.paint({ rough: 0.3 }), s * 5.65, 6.25, -25, 0.34, 0.1, SEG, '#1f5346', 'z');
      sign(b, 'mosaic', s * 5.515, 5.62, -25, (-s * PI) / 2, SEG, { h: 0.42, repeat: 8, back: false });
      side(b, M.brick(), s * 9.4, 8.6, 12.5, '#a58d80');
      side(b, T, s * 9.4, 5.1, 8.6, '#c9c1ae');
      each(6.25, -3.125, (z) => {
        b.box(S, s * 9.3, 8.8, z, 0.3, 7.3, 0.36, CREAM, 'yY');
        b.box(M.plain({ rough: 0.08, env: 1.2 }), s * 9.36, 6.7, z - 3.1, 0.06, 2.3, 3.4, '#1b2226');
        b.box(REAL.glowMat(1), s * 9.33, 7.35, z - 3.1, 0.02, 0.7, 3.2, '#5a4224');
        for (const d of [-1.7, -0.57, 0.57, 1.7]) b.box(S, s * 9.31, 6.7, z - 3.1 + d, 0.07, 2.3, 0.07, IRON);
      });
      pipes(b, s, 9.4, 11.7, 4);
      // shop fronts let into the wall, with neon
      const shops = s > 0 ? ['tacos', 'jazz', 'hotel'] : ['bowl', 'records', 'bar'];
      shops.forEach((k, i) => {
        const z = -9.4 - i * 15.6;
        const m = ['#3a2420', '#1f343c', '#38302a'][i];
        b.box(M.paint({ rough: 0.4 }), s * 10.5, 2.45, z, 0.3, 2.8, 5.2, m, 'y');
        b.box(M.plain({ rough: 0.06, env: 1.3 }), s * 10.34, 2.25, z, 0.04, 1.9, 4.6, '#20262a');
        sign(b, 'shelf', s * 10.31, 2.0, z + 1.2, (-s * PI) / 2, 1.9, { h: 1.2, lit: 0.55, back: false });
        sign(b, 'shelf', s * 10.31, 2.0, z - 1.2, (-s * PI) / 2, 1.9, { h: 1.2, lit: 0.55, back: false });
        neon(
          b,
          k,
          s * 10.15,
          3.62,
          z,
          (-s * PI) / 2,
          k === 'bowl' || k === 'jazz' || k === 'bar' ? 1.9 : 3.4,
        );
        x.halos.push({ x: s * 10, y: 3.6, z, r: 5, color: NEON_COL[k], power: 0.22 });
      });
      neon(b, s > 0 ? 'hotel' : 'ramen', s * 5.5, 7.05, s > 0 ? -18 : -32, (-s * PI) / 2 + s * 0.55, 3.2);
      x.halos.push({ x: s * 5.4, y: 7, z: s > 0 ? -18 : -32, r: 6, color: '#ff4a2a', power: 0.2 });
      for (let i = 0; i < 4; i++)
        sign(b, `po${i}`, s * 10.55, 2.35, [-17, -19, -32.8, -34.8][i], (-s * PI) / 2, 1.1, { lit: 0.4 });
      for (const z of [-3, -47]) sign(b, 'tunnel', s * 10.55, 2.6, z, (-s * PI) / 2, 2.8, { lit: 0.3 });
    }
    // the roof
    each(6.25, -3.125, (z) => {
      b.box(S, 0, 12.1, z, 18.8, 0.7, 0.36, CREAM, 'xX');
      if (!LOW)
        for (let q = -8.4; q <= 8.5; q += 0.7)
          for (const d of [-0.185, 0.185])
            b.box(S, q, 11.85, z + d, 0.04, 0.04, 0.014, CREAM, d > 0 ? 'zyY' : 'ZyY');
    });
    flat(b, M.concrete({ tile: 2.4, side: true }), -9.4, 9.4, 12.42, '#a39b8b');
    tubes(b, 11.8);
  },
};
/** A little shop standing on a platform. */
function kiosk(b, s, x, z, [n0, n1], c) {
  const P = M.paint({ rough: 0.35, foot: 0.2 });
  b.box(P, s * x, 1.55, z, 1.7, 1.0, 5, c, 'y');
  b.box(M.steel({ rough: 0.25 }), s * x, 2.08, z, 1.95, 0.06, 5.2, '#c5c9ca');
  b.box(P, s * x, 3.85, z, 2.1, 0.42, 5.4, c);
  for (const d of [-2.45, 2.45]) b.box(P, s * (x + 0.75), 2.85, z + d, 0.14, 1.6, 0.14, c, 'yY');
  for (const d of [-2.45, 2.45]) b.box(P, s * (x - 0.75), 2.85, z + d, 0.1, 1.6, 0.1, c, 'yY');
  sign(b, 'shelf', s * (x + 0.8), 2.85, z, (-s * PI) / 2, 4.7, { h: 1.4, lit: 0.8, repeat: 2, back: false });
  neon(b, n0, s * (x - 1.1), 4.45, z + 0.4, (-s * PI) / 2, 3.4);
  neon(b, n1, s * (x - 0.4), 4.5, z + 2.78, 0, 1.6);
  for (const d of [-1.6, -0.5, 0.6, 1.7]) {
    b.cyl(M.steel({ rough: 0.25 }), s * (x - 1.35), 1.42, z + d, 0.03, 0.03, 0.7, '#c5c9ca', 8);
    b.cyl(M.plain({ rough: 0.4 }), s * (x - 1.35), 1.79, z + d, 0.17, 0.17, 0.07, '#8f2f26', 14);
  }
}
/** The mouth of a tunnel: a stone front with an arch, a the half width of the opening, h its height. */
function headwall(b, { a = 8.8, y0 = 5.4, h = 12.6, top = 17.5, wide = 70, name = true } = {}) {
  const W = vm('stone', { macro: 0.24, foot: 0.4 });
  const T = M.concrete({ tile: 2 });
  const c = '#cdbfa8';
  const n = LOW ? 14 : 24;
  const A = [[-a, -0.4], ...arch(a, y0, h, n), [a, -0.4]];
  for (let i = 0; i < A.length - 1; i++) {
    const [p, q] = [A[i], A[i + 1]];
    if (Math.abs(q[0] - p[0]) > 0.001)
      b.quad(W, [p[0], p[1], 0], [q[0], q[1], 0], [q[0], top, 0], [p[0], top, 0], c);
    b.quad(W, [...p, 0], [...p, -1.6], [...q, -1.6], [...q, 0], '#a89b86'); // inside of the arch
  }
  for (const s of [-1, 1]) {
    b.at(0, 0, 0);
    b.quad(
      W,
      [s > 0 ? a : -wide, -0.45, 0],
      [s > 0 ? wide : -a, -0.45, 0],
      [s > 0 ? wide : -a, top, 0],
      [s > 0 ? a : -wide, top, 0],
      c,
    );
    b.pop();
    // towers either side, with a cornice and a lantern
    const tx = s * (a + 2.6);
    b.box(W, tx, top / 2 + 0.6, 0.55, 3.2, top + 2, 1.5, '#d6c9b2', 'yz');
    b.box(T, tx, top + 1.75, 0.5, 3.9, 0.5, 2.1, '#c2b59d');
    b.box(T, tx, top + 1.35, 0.5, 3.6, 0.3, 1.8, '#c2b59d');
    b.box(T, tx, 2.2, 0.6, 3.5, 0.4, 1.7, '#c2b59d', 'z');
    b.box(W, tx, 0.8, 0.6, 3.5, 2.6, 1.7, '#bfb29b', 'yz');
    b.box(M.plain({ rough: 0.9 }), tx, 8.6, 1.31, 1.0, 3.6, 0.05, '#1c1b1a');
    b.box(T, tx, 6.7, 1.38, 1.4, 0.24, 0.3, '#c2b59d');
    b.box(M.steel(), tx, 5.0, 1.5, 0.3, 0.55, 0.3, '#2f3330');
    b.box(REAL.glowMat(2), tx, 4.98, 1.5, 0.22, 0.4, 0.32, '#ffcf8a');
  }
  // the ring of wedge stones
  const m = LOW ? 13 : 21;
  const R = arch(a + 0.45, y0, h + 0.45, m);
  for (let i = 0; i < m; i++) {
    const [p, q] = [R[i], R[i + 1]];
    const key = i === (m - 1) / 2;
    b.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.1, 0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]));
    b.box(
      T,
      0,
      key ? 0.12 : 0,
      0,
      Math.hypot(q[0] - p[0], q[1] - p[1]) - 0.045,
      key ? 1.35 : 1,
      key ? 0.55 : 0.3,
      REAL.C('#d3c6ae', 0.9 + REAL.hash(i, 5) * 0.2),
      'z',
    );
    b.pop();
  }
  b.box(T, 0, top - 0.3, 0.2, wide * 2, 0.5, 0.7, '#c2b59d', 'zxX');
  b.box(T, 0, top + 0.1, 0.28, wide * 2, 0.3, 0.95, '#cbbea6', 'zxX');
  b.box(W, 0, top + 0.9, -0.1, wide * 2, 1.4, 0.5, c, 'zxX');
  if (name) sign(b, 'stone', 0, h + 2.7, 0.14, 0, 15.5, { h: 1.45, back: false });
}

/* ---------------- the Sky Bridge ---------------- */
const RED = '#8e3a27';
const CX = 9.6; // the cables and legs, from the middle
/** Height of the cable at z metres from a tower. */
const cable = (d) => 6 + 39 * (Math.abs(100 - d) / 100) ** 2;
/** n: which quarter of the 200 m between towers (a tower stands in the first, 25 m along). */
function span(n) {
  return (b, x) => {
    const P = M.coat({ rough: 0.5, macro: 0.25 });
    const S = M.steel();
    const T = vm('grate', { tile: 1.1, macro: 0.2, rough: 0.9 });
    track(b, 'deck');
    // the steel under the sleepers, cross beams, side walks of steel plate
    for (const q of TRACKS)
      for (const s of [-1, 1]) b.box(P, q + s * 0.75, -0.5, -25, 0.34, 0.6, SEG, '#5e2a1e', 'zZy');
    flat(b, M.plain({ rough: 0.95 }), -5.4, 5.4, -0.62, '#241a17');
    for (const q of [-1.6, 1.6, -4.95, 4.95]) flat(b, T, q - 0.36, q + 0.36, -0.03, '#a59b91');
    each(6.25, -3.125, (z) => {
      b.box(P, 0, -1.3, z, CX * 2, 1.3, 0.3, RED);
      b.box(P, 0, -0.62, z, CX * 2, 0.05, 0.5, RED);
    });
    for (const s of [-1, 1]) {
      b.box(
        vm('metalPlate', { macro: 0.2, tile: 1.6 }),
        s * 6.95,
        0.28,
        -25,
        2.7,
        0.08,
        SEG,
        '#8f9291',
        'zZ',
      );
      b.box(P, s * 5.6, 0.12, -25, 0.1, 0.4, SEG, RED, 'zZ');
      // the stiffening truss: chords, posts, diagonals
      const tx = s * 8.55;
      for (const [y, h] of [
        [-1.5, 0.42],
        [2.75, 0.36],
      ])
        b.box(P, tx, y, -25, 0.36, h, SEG, RED, 'zZ');
      each(3.125, 0, (z) => {
        b.box(P, tx, 0.6, z, 0.22, 4, 0.2, RED, 'yY');
        const up = Math.round(-z / 3.125) % 2;
        b.at(tx, 0.6, z - 1.5625, 0, (up ? 1 : -1) * 0.93);
        b.box(P, 0, 0, 0, 0.14, 0.2, 4.9, RED, 'zZ');
        b.pop();
        if (!LOW) b.box(P, tx - s * 0.12, 2.5, z, 0.04, 0.6, 0.62, RED, 'yYzZ');
      });
      // railings of the walk
      for (const rx of [5.72, 8.2]) {
        for (const y of [0.75, 1.1, 1.42])
          b.bar(P, [s * rx, y, 0], [s * rx, y, -SEG], y > 1.4 ? 0.035 : 0.018, RED, 6);
        each(1.5625, 0, (z) => b.box(P, s * rx, 0.86, z, 0.05, 1.1, 0.05, RED, 'yY'));
      }
      // the cable and its hangers
      const at = (z) => {
        const g = -z + n * SEG; // from the start of the 200 m
        const d = Math.abs(g - 25) <= 100 ? Math.abs(g - 25) : 200 - Math.abs(g - 25);
        return [s * CX, cable(d), z];
      };
      const N = 8;
      for (let i = 0; i < N; i++) {
        const [p, q] = [at((-SEG * i) / N), at((-SEG * (i + 1)) / N)];
        // (a tower's saddle breaks the curve inside this piece: hit it exactly)
        b.bar(P, p, q, 0.3, '#a2503a', LOW ? 8 : 14);
      }
      each(6.25, -3.125, (z) => {
        const [, y] = at(z);
        if (n === 0 && Math.abs(z + 25) < 3) return;
        for (const d of [-0.12, 0.12])
          b.bar(S, [s * CX, 2.6, z + d], [s * CX, y, z + d], 0.026, '#6d3a2c', 5);
        b.at(s * CX, y, z);
        b.cyl(P, 0, 0, 0, 0.37, 0.37, 0.42, RED, 12, PI / 2);
        b.pop();
        b.box(P, s * 9.1, 2.6, z, 1.2, 0.2, 0.34, RED);
      });
      // lamps on the walk
      each(25, -12.5, (z) => {
        b.cyl(P, s * 8.0, 2.2, z, 0.1, 0.06, 3.9, '#3b2622', 10);
        b.box(P, s * 8.0, 0.55, z, 0.3, 0.5, 0.3, '#3b2622');
        b.box(P, s * 7.75, 4.15, z, 0.62, 0.06, 0.08, '#3b2622');
        b.cyl(M.plain({ rough: 0.2 }), s * 7.5, 3.95, z, 0.14, 0.2, 0.34, '#e9e4d2', 12);
        b.cyl(P, s * 7.5, 4.17, z, 0.24, 0.05, 0.14, '#3b2622', 12);
      });
    }
    if (n === 0) towerOver(b);
    const rnd = REAL.rng(n + 40);
    const m = LOW ? 2 : 4;
    for (let i = 0; i < m; i++) {
      const s = rnd() < 0.5 ? -1 : 1;
      x.crowd.push([
        HUMAN.random(rnd() < 0.5),
        rnd() < 0.6 ? stroll : 'idle',
        s * (6.5 + rnd() * 1.1),
        0.33,
        -6 - (i + rnd()) * 11,
        rnd() < 0.5 ? 0 : PI,
      ]);
    }
  };
}
/** A tower of the bridge, 25 m along the piece. */
function towerOver(b) {
  const P = M.coat({ rough: 0.5, macro: 0.25 });
  const Z = -25;
  const top = 46;
  const foot = -40;
  for (const s of [-1, 1]) {
    // the leg narrows upwards: panels with raised edges
    const L = [
      [foot, -6, 4.4, 5],
      [-6, 15, 3.3, 4],
      [15, 31, 2.9, 3.4],
      [31, top, 2.5, 2.9],
    ];
    for (const [y0, y1, w, d] of L) {
      const x = s * (CX + 1.1);
      b.box(
        y0 < -10 ? M.concrete() : P,
        x,
        (y0 + y1) / 2,
        Z,
        w,
        y1 - y0,
        d,
        y0 < -10 ? '#a59e92' : RED,
        'yY',
      );
      b.box(P, x, y1 - 0.2, Z, w + 0.3, 0.4, d + 0.3, RED);
      if (y0 > -10)
        for (const e of [-1, 1]) {
          b.box(P, x + e * (w / 2 - 0.15), (y0 + y1) / 2, Z + d / 2 + 0.05, 0.3, y1 - y0, 0.1, RED, 'yYz');
          b.box(P, x, (y0 + y1) / 2 + e * ((y1 - y0) / 2 - 0.6), Z + d / 2 + 0.05, w, 0.3, 0.1, RED, 'z');
          if (!LOW)
            for (let y = y0 + 0.4; y < y1; y += 0.5)
              b.box(P, x + e * (w / 2 - 0.15), y, Z + d / 2 + 0.11, 0.07, 0.07, 0.03, RED, 'z');
        }
    }
    b.box(P, s * (CX + 0.4), top + 0.7, Z, 3, 1.4, 4.4, RED, 'y');
    b.cyl(P, s * CX, top + 0.6, Z, 0.8, 0.8, 2.2, '#a2503a', 18, 0, PI / 2);
    b.cyl(M.steel(), s * (CX + 0.6), top + 2.6, Z, 0.06, 0.03, 2.6, '#8a8f92', 8);
    b.ball(REAL.glowMat(5), s * (CX + 0.6), top + 3.95, Z, 0.2, '#ff2a1a', 10);
  }
  // struts, the lowest one an arch over the track
  const w = CX * 2 - 0.4;
  for (const [y, h] of [
    [16.4, 2.2],
    [30.6, 1.8],
    [44.6, 2],
  ]) {
    b.box(P, 0, y, Z, w, h, 2, RED, 'xX');
    for (const e of [-1, 1]) {
      b.box(P, 0, y + (e * h) / 2, Z, w, 0.22, 2.4, RED, 'xX');
      for (const d of [-1.06, 1.06])
        for (let q = -8; q <= 8; q += 2) b.box(P, q, y, Z + d, 0.14, h, 0.14, RED, 'yY');
    }
  }
  const n = 14;
  for (let i = 0; i < n; i++) {
    // the curve under the lowest strut
    const f = (t) => [(t - 0.5) * w, 15.3 - 3.4 * Math.abs(t - 0.5) ** 3 * 8 * 0.9];
    const [p, q] = [f(i / n), f((i + 1) / n)];
    for (const d of [0.85, -0.85]) {
      if (d > 0) b.quad(P, [...p, Z + d], [...q, Z + d], [q[0], 15.4, Z + d], [p[0], 15.4, Z + d], RED);
      else b.quad(P, [...q, Z + d], [...p, Z + d], [p[0], 15.4, Z + d], [q[0], 15.4, Z + d], RED);
    }
    b.quad(P, [...q, Z + 0.95], [...p, Z + 0.95], [...p, Z - 0.95], [...q, Z - 0.95], RED);
  }
  // crosses between them
  for (const [y0, y1] of [
    [17.5, 29.7],
    [31.5, 43.6],
  ])
    for (const s of [-1, 1]) {
      const h = y1 - y0;
      b.at(0, (y0 + y1) / 2, Z + s * 0.25, 0, 0, s * Math.atan2(h, w));
      b.box(P, 0, 0, 0, Math.hypot(w, h), 0.75, 0.45, RED, 'xX');
      b.pop();
    }
  b.cyl(P, 0, 23.6, Z, 1.1, 1.1, 1.2, RED, 20, PI / 2);
  b.cyl(P, 0, 37.6, Z, 1.1, 1.1, 1.2, RED, 20, PI / 2);
  sign(b, 'bridge', 0, 16.4, Z + 1.03, 0, 13, { h: 1.15, back: false });
}
/** Rough rock: a sheet of points moved about. f(u, v) gives [x, y, z]; nu by nv patches, facing out of the sheet. */
function rock(b, f, nu, nv, seed, amp, color = '#a39482', { hole, tint, size: S6 = 6, warp = 0 } = {}) {
  const m = vm('rock', { macro: 0.3, local: true });
  const s = b.set(m);
  const base = s.pos.length / 3;
  const N = (x, y, z) =>
    Math.sin(x * 0.31 + seed) * Math.sin(y * 0.43 + 1.3) * 1.1 +
    Math.sin(x * 0.83 + y * 0.61 + seed * 2) * 0.55 +
    Math.sin(y * 1.7 + x * 0.4) * Math.sin(x * 1.5 + z * 1.9) * 0.4 +
    Math.abs(Math.sin(x * 0.5 + y * 0.9 + z * 0.7 + seed)) * 0.8;
  const p = [];
  const e = 0.01;
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [u, v] = [i / nu, j / nv];
      const o = f(u, v);
      const du = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v));
      const dv = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map((q) => q / l);
      const k = N(o[0], o[1], o[2]) * (typeof amp === 'function' ? amp(u, v) : amp);
      p.push([o[0] + n[0] * k, o[1] + n[1] * k, o[2] + n[2] * k]);
    }
  const at = (i, j) => p[Math.min(nv, Math.max(0, j)) * (nu + 1) + Math.min(nu, Math.max(0, i))];
  // the picture lies along the sheet, about 6 m of it at a time
  const size = (a, d) => Math.hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2]);
  const du0 = (size(f(0, 0.5), f(0.5, 0.5)) + size(f(0.5, 0.5), f(1, 0.5))) / S6 / nu;
  const dv0 = [0, 1, 2, 3].reduce((l, k) => l + size(f(0.5, k / 4), f(0.5, (k + 1) / 4)), 0) / S6 / nv;
  const c = new THREE.Color();
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const a = sub(at(i + 1, j), at(i - 1, j));
      const d = sub(at(i, j + 1), at(i, j - 1));
      const n = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
      const q = at(i, j);
      const v = 0.8 + 0.34 * REAL.hash(i * 3 + seed, j * 5);
      // (the picture is bent a little over a big face, so that it does not show its tiles)
      const wu = warp * (Math.sin(q[0] * 0.05 + q[1] * 0.09) + 0.6 * Math.sin(q[1] * 0.21 + q[0] * 0.13));
      const wv = warp * (Math.sin(q[0] * 0.07 - q[1] * 0.04 + 2) + 0.6 * Math.sin(q[0] * 0.19 + 1));
      if (tint) c.copy(tint(q, n[1] / (Math.hypot(...n) || 1), v));
      else c.copy(REAL.C(color, v));
      b._v(s, ...q, ...n, i * du0 + wu, j * dv0 + wv, c);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      if (hole?.(i, j)) continue;
      const a = base + j * (nu + 1) + i;
      s.idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
    }
}
/** The bore through the cliff: bare rock, steel ribs, lamps on a cable. */
function bore(front) {
  return (b, x) => {
    track(b, 'under');
    slab(b, 9);
    const R = [[-8.8, -0.2], ...arch(9.4, 3.4, 13.2, 14, 0.9), [8.8, -0.2]];
    const along = (t) => {
      const q = t * (R.length - 1);
      const i = Math.min(R.length - 2, Math.floor(q));
      const k = q - i;
      return [R[i][0] + (R[i + 1][0] - R[i][0]) * k, R[i][1] + (R[i + 1][1] - R[i][1]) * k];
    };
    // (still at both ends, so that two pieces meet)
    rock(
      b,
      (u, v) => [...along(v), -u * SEG],
      LOW ? 24 : 44,
      LOW ? 18 : 30,
      3,
      (u) => 0.42 * Math.min(1, Math.min(u, 1 - u) * 14),
      '#8d8172',
    );
    const S = M.rust();
    const A = arch(8.75, 3.4, 12.5, LOW ? 10 : 16, 0.9);
    each(6.25, -3.125, (z) => {
      const L = [[-8.45, 0], ...A, [8.45, 0]];
      for (let i = 0; i < L.length - 1; i++) {
        const [p, q] = [L[i], L[i + 1]];
        b.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z, 0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]));
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.05;
        b.box(S, 0, 0, 0, l, 0.05, 0.3, '#8a7261', 'xX');
        b.box(S, 0, 0.12, 0, l, 0.24, 0.05, '#75604f', 'xXyY');
        b.pop();
      }
      for (const s of [-1, 1]) b.box(M.concrete(), s * 8.4, 0.2, z, 0.8, 0.5, 0.7, '#a49d90', 'y');
    });
    each(12.5, -6.25, (z) => {
      for (const s of [-1, 1]) {
        b.bar(M.steel(), [s * 4.9, 7.4, z], [s * 4.9, 11.6, z], 0.014, '#55595b', 5);
        b.cyl(M.paint(), s * 4.9, 7.42, z, 0.36, 0.1, 0.26, '#2f4a40', 16);
        b.ball(REAL.glowMat(5), s * 4.9, 7.25, z, 0.13, '#ffe2ae', 10);
        x.halos.push({ x: s * 4.9, y: 7.2, z, r: 3.6, color: '#ffd294', power: 0.42 });
      }
    });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        b.bar(M.plain(), [s * 8.2, 2.7 + i * 0.16, 0], [s * 8.2, 2.7 + i * 0.16, -SEG], 0.04, '#1c1d1e', 6);
      for (let i = 0; i < (LOW ? 5 : 12); i++) {
        const k = 0.5 + REAL.hash(i, 9 + s) * 0.9;
        b.geo(
          vm('rock', { macro: 0.2 }),
          REAL.rock(1 + (i % 4)),
          '#8d8172',
          s * (7.1 + REAL.hash(i, 2) * 0.9),
          -0.1,
          -REAL.hash(i, 3 + s) * SEG,
          i,
          0,
          0,
          k,
        );
      }
    }
    if (!front) return;
    // outside: the cliff the bridge ends in, from the water up, with the arch set in it
    headwall(b, { a: 8.8, y0: 5, h: 12.6, top: 15.6, wide: 15, name: false });
    sign(b, 'bridge', 0, 14.35, 0.14, 0, 9, { h: 0.8, back: false });
    // the footing under the arch, down into the water
    b.quad(
      M.concrete({ tile: 3 }),
      [-13, -44, -0.5],
      [13, -44, -0.5],
      [13, 0.2, -0.5],
      [-13, 0.2, -0.5],
      '#a79f90',
    );
    /* One sheet of rock with a hole for the arch: up from the water, over the crest and back over the top. The
       headland is highest at the bridge and comes down to the sea on both sides; ribs and gullies run down it. */
    const k = LOW ? 0.5 : 1;
    const [nx, nm, n1, n2, n3] = [52 * k, 6, 24 * k, 14 * k, 10 * k];
    const nu = nx * 2 + nm;
    const nv = n1 + n2 + n3;
    const FOOT = -42;
    const ARCH = (15.4 - FOOT) / (44 - FOOT);
    const ease = (a, z, q) => {
      const t = Math.min(1, Math.max(0, (q - a) / (z - a)));
      return t * t * (3 - 2 * t);
    };
    const land = (u, v) => {
      const i = u * nu;
      const j = v * nv;
      const x =
        i < nx
          ? -11 - 190 * (1 - i / nx) ** 1.25
          : i > nx + nm
            ? 11 + 190 * ((i - nx - nm) / nx) ** 1.25
            : -11 + ((i - nx) / nm) * 22;
      const ax = Math.abs(x);
      const wild = ease(15, 44, ax);
      const H =
        44 -
        58 * ease(30, 200, ax) ** 1.2 -
        22 * ease(150, 201, ax) +
        wild * (4 * Math.sin(x * 0.075 + 0.6) + 2.4 * Math.sin(x * 0.19));
      const h = j <= n1 ? (j / n1) * ARCH : j <= n1 + n2 ? ARCH + ((j - n1) / n2) * (1 - ARCH) : 1;
      const back = Math.max(0, (j - n1 - n2) / n3);
      const rib =
        wild * (6 * Math.sin(x * 0.115 + 1) + 3.4 * Math.sin(x * 0.27 + h * 2) + 2 * Math.sin(x * 0.6));
      const y = FOOT + (H - FOOT) * h + back * 16 * (1 - ease(60, 201, ax)) - back ** 2 * 9;
      const ledge = 1.7 * wild * Math.sin(h * 21 + x * 0.045);
      return [
        x,
        y,
        -0.7 +
          rib * (1 - h * 0.55) -
          h * h * 7 -
          h ** 6 * 9 -
          ledge * (1 - back) -
          44 * ease(40, 230, ax) ** 1.6 +
          (1 - h) ** 3 * 6 * wild -
          back * 90,
      ];
    };
    const tone = new THREE.Color();
    rock(
      b,
      land,
      nu,
      nv,
      5,
      (u, v) => 1.5 + 0.9 * ease(0.1, 0.4, Math.abs(u - 0.5)) - 0.9 * ease((n1 + n2 - 1) / nv, 1, v),
      '',
      {
        hole: (i, j) => i >= nx && i < nx + nm && j < n1,
        size: 15,
        warp: 0.16,
        tint([x, y], up, v) {
          const bed = 0.5 + 0.5 * Math.sin(y * 0.55 + x * 0.035 + Math.sin(x * 0.11) * 1.4);
          tone.copy(REAL.C('#b3a186', v)).lerp(REAL.C('#8d8378', v), bed * 0.75);
          const green = ease(0.5, 0.8, up + 0.12 * Math.sin(x * 0.7 + y)) * ease(-30, -8, y);
          tone.lerp(REAL.C('#76804a', 0.72 + v * 0.3), green);
          return tone.lerp(REAL.C('#3a3a34'), 0.8 * (1 - ease(-40, -35.5, y + Math.sin(x * 0.4) * 0.8))); // wet
        },
      },
    );
    const spot = (n, sd, v0, v1) =>
      Array.from({ length: n }, (_, i) => {
        const u = 0.09 + 0.82 * ((i + REAL.hash(i, sd) * 0.9) / n);
        return land(u, v0 + (v1 - v0) * REAL.hash(i, sd + 1) ** 1.4);
      });
    const top = (n1 + n2) / nv;
    spot(LOW ? 44 : 96, 21, top + 0.006, top + 0.09).forEach(([px, y, z], i) => {
      if (y < -28) return;
      x.forest.push({
        kind: i % 5 === 4 ? 'oak' : 'pine',
        x: px,
        y: y - 0.7,
        z,
        s: 0.75 + REAL.hash(i, 3) * 0.65,
      });
    });
    // blocks that have come down, in the water's edge
    for (let i = 0; i < (LOW ? 26 : 64); i++) {
      const u = 0.12 + 0.76 * REAL.hash(i, 31);
      const [px, , z] = land(u, 0.02);
      if (Math.abs(px) < 17) continue;
      const q = 1.6 + REAL.hash(i, 33) ** 3 * 6;
      b.geo(
        vm('rock', { macro: 0.3 }),
        REAL.rock(1 + (i % 4)),
        i % 3 ? '#7d7468' : '#958a78',
        px,
        -40.6 + q * 0.1,
        z + 1.5 + REAL.hash(i, 34) * 5,
        i,
        i * 2,
        0,
        q,
      );
    }
  };
}

/* ---------------- the order they come in ---------------- */
const KINDS = {
  street: yard.street,
  station: yard.station,
  depot: yard.depot,
  bridge: yard.bridge,
  hoarding: yard.hoarding,
  mouth(b, x) {
    under.frames(b, x, { open: true });
    headwall(b);
  },
  frames: under.frames,
  rings: under.rings,
  vault: under.vault,
  tiled: under.tiled,
  span0: span(0),
  span1: span(1),
  span2: span(2),
  span3: span(3),
  cliff: bore(true),
  bore: bore(false),
};
const YARD =
  'street station depot hoarding bridge street depot station hoarding bridge depot street station bridge street'.split(
    ' ',
  );
const UNDER =
  'mouth vault frames tiled rings vault frames tiled rings vault frames tiled rings vault frames'.split(' ');
/** Which piece comes k-th. */
export function kindAt(k) {
  if (k < 0) return 'depot';
  const i = k % CYCLE;
  if (i < 15) return YARD[i];
  if (i < 30) return UNDER[i - 15];
  if (i < 43) return `span${(i - 30) % 4}`;
  return i === 43 ? 'cliff' : 'bore';
}
export const ALL = Object.keys(KINDS);

const protos = new Map();
/** A piece, built the first time it is asked for; later ones are copies. */
export function pieceOf(kind) {
  if (!protos.has(kind)) {
    const b = new REAL.Batch();
    const extra = { forest: [], tufts: [], crowd: [], halos: [] };
    KINDS[kind](b, extra);
    const g = b.build();
    if (extra.forest.length) g.add(REAL.forest(extra.forest, { variants: 2 }));
    if (extra.tufts.length) g.add(REAL.tufts(extra.tufts, { color: '#c9b878', w: 0.8, h: 0.5 }));
    if (extra.crowd.length) {
      const people = HUMAN.crowd(extra.crowd, { near: false });
      REAL.patch(people.material);
      g.add(people);
    }
    if (extra.halos.length) g.add(REAL.halos(extra.halos));
    g.updateMatrixWorld(true);
    protos.set(kind, g);
  }
  return protos.get(kind);
}
export const built = (kind) => protos.has(kind);

/* ---------------- light under cover ---------------- */
/** Where light falls on the ground, 100 m of it (two pieces), for REAL.lamps. */
export function tunnelLamps() {
  const list = [];
  for (let z = -6.25; z > -100; z -= 12.5)
    for (const x of [-4.9, 4.9]) list.push({ x, z, r: 9, color: '#ffe0b2', power: 4.2 });
  return list;
}
export { LINES };

/* ---------------- far away ---------------- */
/** One tower at angle a, d away: a broad foot, slimmer blocks standing up out of it, a mast on the tallest. */
function highRise(list, r, a, d, w, h, c) {
  const n = h > 60 ? 3 : h > 34 ? 2 : 1;
  const [sx, sz] = [Math.sin(a) * d, -Math.cos(a) * d];
  const style = n === 1 ? 0 : Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const k = 1 - i * 0.24;
    list.push([
      sx + (r() - 0.5) * 2 * i,
      sz,
      w * k,
      n === 1 ? h : h * (0.5 + (0.5 * i) / (n - 1)),
      w * 0.8 * k,
      -a,
      c,
      style,
    ]);
  }
  if (h > 84) list.push([sx, sz, 1.3, h * 1.22, 1.3, -a, '#6f6a6a']);
}
/** What stands on the horizon in the yards: the city behind the city. */
export function farTown() {
  const r = REAL.rng(8);
  const near = [];
  const far = [];
  for (let i = 0; i < 60; i++) {
    const a = -1.25 + (i / 59) * 2.75; // round the way ahead, further to the right
    highRise(
      near,
      r,
      a,
      250 + r() * 60,
      11 + r() * 13,
      12 + r() * r() * 34,
      ['#d9bda2', '#b98f7c', '#a59a94', '#cfae90', '#8f7f7a'][i % 5],
    );
  }
  for (let i = 0; i < 52; i++) {
    const a = -1.0 + (i / 51) * 2.3;
    const mid = Math.exp(-(((a - 0.36) / 0.26) ** 2)); // the towers downtown
    highRise(
      far,
      r,
      a,
      380 + r() * 110,
      11 + r() * 13,
      20 + r() * 26 + mid * (22 + r() * 96),
      ['#a99aa0', '#94909c', '#b9a596', '#8b8f9e'][i % 4],
    );
  }
  const g = new THREE.Group();
  g.add(REAL.farCity(far, { light: 0.1, haze: 0.8 }), REAL.farCity(near, { light: 0.25, haze: 0.6 }));
  return g;
}
/** Round the bay: water, hills on the left, the city on the right, an island, boats. */
export function farBay() {
  const g = new THREE.Group();
  const w = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400, 1, 1).rotateX(-PI / 2),
    REAL.water({ color: '#1d4a58', waves: 0.42, rough: 0.1 }),
  );
  w.position.set(0, -38, -500);
  g.add(w);
  const hill = (list, haze, color) => {
    // ridges: a strip with a jagged top, seen from one side
    const m = vm('forest', { tile: 40, haze, side: true });
    const b = new REAL.Batch();
    for (const [a0, a1, d, h, sd] of list) {
      const n = 46;
      const p = (i) => {
        const t = i / n;
        const a = a0 + (a1 - a0) * t;
        const y =
          h *
          Math.sin(t * PI) ** 0.6 *
          (0.62 +
            0.24 * Math.sin(t * 9 + sd) +
            0.12 * Math.sin(t * 23 + sd * 2) +
            0.05 * Math.sin(t * 61 + sd));
        return [Math.sin(a) * d, y - 38, -Math.cos(a) * d];
      };
      for (let i = 0; i < n; i++) {
        const [q, e] = [p(i), p(i + 1)];
        b.quad(m, [q[0], -40, q[2]], [e[0], -40, e[2]], e, q, color);
      }
    }
    g.add(b.build({ cast: false, receive: false }));
  };
  hill(
    [
      [-1.5, 0.35, 900, 150, 1],
      [0.1, 1.6, 980, 105, 4],
    ],
    0.84,
    '#7d8a78',
  );
  hill([[-1.35, -0.32, 640, 100, 2]], 0.66, '#76855f');
  hill([[-0.22, 0.02, 560, 40, 7]], 0.52, '#7a8a5c');
  const r = REAL.rng(19);
  const city = [];
  for (let i = 0; i < 74; i++) {
    const a = 0.27 + (i / 73) * 1.0;
    const mid = Math.exp(-(((a - 0.6) / 0.15) ** 2));
    highRise(
      city,
      r,
      a,
      420 + r() * 170,
      13 + r() * 14,
      26 + r() * 30 + mid * (24 + r() * 118),
      ['#c8cdd2', '#b9b4aa', '#d8d0c2', '#9fb0bd', '#b08f7c'][i % 5],
    );
  }
  const c = REAL.farCity(city, { light: 0, haze: 0.6 });
  c.position.y = -38;
  g.add(c);
  return g;
}
/** Ships and sails on the bay; each has its own place along the way (metres from the start of the round). */
export function boats() {
  const b = new REAL.Batch();
  const P = M.paint({ rough: 0.5, foot: 0.3 });
  const hull = (l, w, h, c, deck) => {
    const n = 12;
    const at = (t, y) => {
      const q = w * 0.5 * Math.min(1, (1 - Math.abs(t * 2 - 1) ** 3.2) * 1.25) * (0.78 + 0.22 * y);
      return [q, (t - 0.5) * l * (0.94 + 0.06 * y)];
    };
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const [a, d] = [at(i / n, 0), at((i + 1) / n, 0)];
        const [e, f] = [at(i / n, 1), at((i + 1) / n, 1)];
        const Q = [
          [s * a[0], -1, a[1]],
          [s * d[0], -1, d[1]],
          [s * f[0], h, f[1]],
          [s * e[0], h, e[1]],
        ];
        if (s > 0) b.quad(P, Q[1], Q[0], Q[3], Q[2], c);
        else b.quad(P, Q[0], Q[1], Q[2], Q[3], c);
        b.quad(P, [0, h, f[1]], [0, h, e[1]], [s * e[0], h, e[1]], [s * f[0], h, f[1]], deck);
        b.quad(P, [0, h, e[1]], [0, h, f[1]], [s * f[0], h, f[1]], [s * e[0], h, e[1]], deck);
      }
  };
  const out = [];
  const done = (x, z, ry, v) => {
    const g = b.build({ cast: false });
    g.userData = { x, z, v };
    g.rotation.y = ry;
    out.push(g);
  };
  // a container ship, a ferry, four sails
  hull(150, 24, 11, '#6f2a22', '#8d8a80');
  const cols = ['#8a3b2c', '#2f5a73', '#7d7a70', '#a8752c', '#3f5d48', '#b9b4a8'];
  const r = REAL.rng(6);
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < 7; k++) {
      const h = 2 + Math.floor(r() * 4);
      for (let y = 0; y < h; y++)
        b.box(
          M.paint({ rough: 0.6 }),
          -9 + k * 3,
          12.4 + y * 2.7,
          -48 + i * 11.6,
          2.8,
          2.6,
          11,
          cols[Math.floor(r() * 6)],
          'y',
        );
    }
  b.box(P, 0, 22, 62, 20, 23, 9, '#e6e3da', 'y');
  b.box(M.plain({ rough: 0.1 }), 0, 30, 57.4, 19, 2, 0.2, '#1c2830');
  b.box(P, 0, 37, 63, 5, 8, 5, '#a8752c', 'y');
  done(-190, 1880, 0.5, -3);
  hull(44, 12, 4, '#22303c', '#b7b3a8');
  b.box(P, 0, 6.6, 0, 10.5, 5, 33, '#ece8dd', 'y');
  b.box(P, 0, 10.6, 2, 8.5, 3, 24, '#ece8dd', 'y');
  for (const y of [6.6, 10.6])
    for (const s of [-1, 1])
      b.box(
        M.plain({ rough: 0.1 }),
        s * (y > 8 ? 4.27 : 5.27),
        y + 0.4,
        1,
        0.05,
        1.2,
        y > 8 ? 22 : 30,
        '#1c2830',
      );
  b.cyl(P, 0, 14.2, 6, 1.2, 1.1, 5, '#a3281f', 14);
  done(120, 1760, 1.2, 5);
  for (const [x, z, ry] of [
    [70, 1640, 0.7],
    [-95, 1720, 2.2],
    [150, 1960, 0.2],
    [-70, 2050, 1.1],
  ]) {
    hull(11, 3.2, 1.2, '#e8e4da', '#a98a62');
    b.cyl(M.steel(), 0, 8, 0.4, 0.09, 0.06, 14, '#d8d8d4', 8);
    const sail = vm('fabric', { side: true, tile: 1.4 });
    for (const [z0, z1, h] of [
      [0.6, 5, 13.6],
      [0.2, -4.6, 11],
    ])
      for (let i = 0; i < 6; i++) {
        const f = (t) => [Math.sin(t * PI) * 0.8, 1.9 + (h - 1.9) * t, z0 + (z1 - z0) * (1 - t)];
        const [p, q] = [f(i / 6), f((i + 1) / 6)];
        b.quad(sail, [0, p[1], z0], p, q, [0, q[1], z0], '#f1ede2');
      }
    done(x, z, ry, 1.2);
  }
  return out;
}
