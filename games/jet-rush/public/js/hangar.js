// The team's hangar, where your jet hovers behind the menus: worn concrete, steel ribs, strip lights, the tools
// and spares of a racing team, two more jets up on jacks, and the big doors open on the airfield at dusk.
// Built once; the jet itself is put in by main.js.
import { AIR, NO_FIELD, dropSun } from './air.js';
import { crowd } from './course.js';
import { makeJet } from './jets.js';
import { JETS } from './data.js';
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
const [W, BACK, FRONT, EAVE, RIDGE] = [17, -27, 42, 7.6, 11.4]; // half width, far end, near end, heights
const DOOR = [11.5, 7]; // half width, height
const RIB = 5.75;

export function makeHangar(renderer, { low = false } = {}) {
  low = low || REAL.LOW;
  const scene = new THREE.Scene();
  const b = new REAL.Batch();
  const V = (n, o) => REAL.vm(n, o);
  const plain = V('plain', { rough: 0.62 });
  const gloss = V('plain', { rough: 0.3 });
  const steel = V('plain', { rough: 0.42, metal: 0.75 });
  const rubber = V('plain', { rough: 0.9 });
  const cloth = V('plain', { rough: 1 });
  const glow = REAL.glowMat(5);
  const roofY = (x) => RIDGE - (Math.abs(x) / W) * (RIDGE - EAVE);

  /* ---------- the shell ---------- */
  const floor = V('concreteFloor', { rough: 0.85, tile: 4.5 });
  for (let z = BACK; z < FRONT; z += RIB) {
    const e = Math.min(FRONT, z + RIB);
    b.quad(floor, [-W, 0, e], [W, 0, e], [W, 0, z], [-W, 0, z], '#b9b6ae');
  }
  const clad = V('shutter', { tile: 2.4, rough: 0.9 });
  const block = V('concrete', { tile: 3 });
  for (const s of [-1, 1]) {
    const q = (y0, y1, m, c) => {
      const [a, z] = s > 0 ? [FRONT, BACK] : [BACK, FRONT];
      // (facing inwards)
      b.quad(m, [W * s, y0, z], [W * s, y0, a], [W * s, y1, a], [W * s, y1, z], c);
    };
    q(0, 2.1, block, '#a7a59f');
    q(2.1, EAVE, clad, '#8d9499');
    const [l, r] = s > 0 ? [0, W] : [-W, 0];
    b.quad(
      clad,
      [l, roofY(l), BACK],
      [r, roofY(r), BACK],
      [r, roofY(r), FRONT],
      [l, roofY(l), FRONT],
      '#6f7579',
    );
    // a rail along the wall, pipes and a cable tray
    b.box(steel, (W - 0.06) * s, 2.14, (BACK + FRONT) / 2, 0.12, 0.1, FRONT - BACK, '#8f3a2c');
    b.cyl(steel, (W - 0.2) * s, 5.9, (BACK + FRONT) / 2, 0.07, 0.07, FRONT - BACK, '#a5a9ab', 8, PI / 2);
    b.cyl(steel, (W - 0.2) * s, 6.15, (BACK + FRONT) / 2, 0.05, 0.05, FRONT - BACK, '#8d2f25', 8, PI / 2);
    b.box(steel, (W - 0.24) * s, 5.5, (BACK + FRONT) / 2, 0.3, 0.05, FRONT - BACK, '#74797c');
  }
  // the end wall round the open doors, and the leaves of the doors slid aside
  const [dw, dh] = DOOR;
  const wall = (x0, x1, y0, y1) =>
    b.quad(clad, [x0, y0, BACK], [x1, y0, BACK], [x1, y1, BACK], [x0, y1, BACK], '#83898d');
  wall(-W, -dw, 0, EAVE);
  wall(dw, W, 0, EAVE);
  wall(-dw, dw, dh, EAVE);
  {
    // (the gable above, in strips)
    const n = 8;
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-W + (i / n) * 2 * W, -W + ((i + 1) / n) * 2 * W];
      b.quad(
        clad,
        [x0, EAVE, BACK],
        [x1, EAVE, BACK],
        [x1, roofY(x1), BACK],
        [x0, roofY(x0), BACK],
        '#7a8084',
      );
    }
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const x = s * (dw + 1.35 + i * 0.4);
      const z = BACK + 0.3 + i * 0.22;
      b.box(clad, x, dh / 2, z, 2.9, dh, 0.1, '#7e868b');
      for (const y of [0.15, dh / 2, dh - 0.15]) b.box(steel, x, y, z + 0.08, 2.9, 0.16, 0.08, '#4d5357');
      for (const f of [-1, 1]) b.box(steel, x + f * 1.4, dh / 2, z + 0.08, 0.14, dh, 0.08, '#4d5357');
    }
  b.box(steel, 0, dh + 0.14, BACK + 0.35, dw * 2 + 7, 0.28, 0.5, '#5b6165');
  for (let i = 0; i < 24; i++)
    b.box(
      gloss,
      -dw + 0.5 + i * 0.96,
      dh + 0.14,
      BACK + 0.61,
      0.48,
      0.2,
      0.02,
      i % 2 ? '#17181a' : '#c9352b',
    );

  /* ribs: columns, rafters with their lattice, purlins */
  const paint = '#5d666c';
  for (let z = BACK + RIB / 2; z < FRONT; z += RIB) {
    for (const s of [-1, 1]) {
      const x = s * (W - 0.32);
      b.box(steel, x, EAVE / 2, z, 0.05, EAVE, 0.34, paint);
      for (const f of [-1, 1]) b.box(steel, x + f * 0.2, EAVE / 2, z, 0.04, EAVE, 0.34, paint);
      b.box(plain, x, 0.1, z, 0.62, 0.2, 0.56, '#7b7a75');
      // the foot of each, striped so nobody drives into it
      for (let i = 0; i < 5; i++)
        b.box(gloss, x - s * 0.23, 0.35 + i * 0.24, z, 0.02, 0.12, 0.35, i % 2 ? '#d8d6cf' : '#b7281f');
      const A = [s * (W - 0.1), EAVE - 0.55, z];
      const B = [0, RIDGE - 0.95, z];
      b.bar(steel, A, B, 0.075, paint);
      b.bar(steel, [A[0], roofY(A[0]) - 0.1, z], [0, RIDGE - 0.1, z], 0.075, paint);
      const n = low ? 6 : 11;
      for (let i = 0; i < n; i++) {
        const x0 = lerp(A[0], 0, i / n);
        const x1 = lerp(A[0], 0, (i + 0.5) / n);
        const x2 = lerp(A[0], 0, (i + 1) / n);
        const lo = (v) => lerp(A[1], B[1], 1 - Math.abs(v / A[0]));
        b.bar(steel, [x0, lo(x0), z], [x1, roofY(x1) - 0.1, z], 0.03, paint, 5);
        b.bar(steel, [x1, roofY(x1) - 0.1, z], [x2, lo(x2), z], 0.03, paint, 5);
      }
      b.bar(steel, [s * (W - 0.3), EAVE - 1.7, z], [s * (W - 2), EAVE - 0.4, z], 0.05, paint);
    }
  }
  for (const x of [-14, -11, -8, -5, -2, 2, 5, 8, 11, 14])
    b.box(steel, x, roofY(x) - 0.09, (BACK + FRONT) / 2, 0.08, 0.14, FRONT - BACK, '#666d72');

  /* strip lights in their reflectors, hung in rows */
  for (const x of [-9.5, 0, 9.5])
    for (let z = BACK + 4; z < FRONT - 3; z += RIB) {
      const y = roofY(x) - 2.1;
      b.box(plain, x, y + 0.09, z, 0.62, 0.05, 2.5, '#d9dcdc');
      for (const f of [-1, 1]) {
        b.box(plain, x + f * 0.34, y + 0.02, z, 0.03, 0.16, 2.5, '#c5c9ca');
        b.box(glow, x + f * 0.12, y, z, 0.07, 0.05, 2.36, '#fff3e0');
        b.bar(
          steel,
          [x + f * 0.2, y + 0.1, z + f],
          [x + f * 0.05, roofY(x) - 0.2, z + f],
          0.008,
          '#888888',
          4,
        );
      }
    }

  /* ---------- the floor: the bay your jet hovers in ---------- */
  const mark = V('plain', { rough: 0.5 });
  const flat = (x0, z0, x1, z1, c, y = 0.012) =>
    b.quad(mark, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c);
  const ring = (r0, r1, c, from = 0, to = PI * 2, n = 72, y = 0.012) => {
    for (let i = 0; i < n; i++) {
      const [a, e] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
      const p = (r, t) => [Math.cos(t) * r, y, Math.sin(t) * r];
      b.quad(mark, p(r1, a), p(r0, a), p(r0, e), p(r1, e), c);
    }
  };
  const red = '#a8281f';
  const chalk = '#cfccc4';
  ring(5.7, 5.95, red);
  for (let i = 0; i < 36; i++)
    ring(5.98, 6.3, i % 2 ? '#1b1c1e' : chalk, (i / 36) * PI * 2, ((i + 1) / 36) * PI * 2, 3);
  for (const s of [-1, 1]) {
    for (const [x0, z0, x1, z1] of [
      [3.1, 3.4, 4.1, 3.52],
      [3.98, 2.4, 4.1, 3.52],
      [3.1, -3.52, 4.1, -3.4],
      [3.98, -3.52, 4.1, -2.4],
    ])
      flat(s > 0 ? x0 : -x1, z0, s > 0 ? x1 : -x0, z1, chalk);
    // walkways down both sides
    flat(s * 12.2 - 0.06, BACK, s * 12.2 + 0.06, FRONT, chalk);
    flat(s * 10.6 - 0.06, BACK, s * 10.6 + 0.06, FRONT, chalk);
  }
  // the way out to the airfield
  for (let z = -7; z > BACK; z -= 2.4) flat(-0.09, z - 1.4, 0.09, z, red);
  // gratings in the floor with light under the jet
  for (const s of [-1, 1]) {
    b.box(steel, s * 2.1, 0.005, 0, 0.5, 0.03, 5.4, '#24272a');
    for (let i = 0; i < 22; i++) b.box(steel, s * 2.1, 0.026, -2.6 + i * 0.247, 0.5, 0.012, 0.04, '#777d81');
  }

  /* ---------- the team's things ---------- */
  const chest = (x, z, ry, c = '#a3241d', h = 1.05, l = 1.5) => {
    b.at(x, 0, z, ry);
    b.box(gloss, 0, h / 2 + 0.12, 0, l, h, 0.62, c);
    b.box(rubber, 0, h + 0.14, 0, l + 0.02, 0.04, 0.64, '#1d1f21');
    const n = 5;
    for (const [x0, w] of [
      [-l / 4, l / 2],
      [l / 4, l / 2],
    ])
      for (let i = 0; i < n; i++) {
        const y = 0.22 + (i + 0.5) * ((h - 0.14) / n);
        b.box(gloss, x0, y, 0.315, w - 0.04, (h - 0.14) / n - 0.025, 0.02, c);
        b.box(steel, x0, y + 0.055, 0.335, w - 0.14, 0.022, 0.03, '#c3c6c8');
      }
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      b.cyl(rubber, i * (l / 2 - 0.12), 0.07, j * 0.22, 0.07, 0.07, 0.05, '#161616', 10, 0, PI / 2);
    // what lies on top
    b.box(plain, -l * 0.22, h + 0.22, 0.02, 0.36, 0.13, 0.2, '#2c4a5c');
    b.bar(steel, [0.1, h + 0.18, -0.1], [0.42, h + 0.18, 0.12], 0.014, '#c9cccd');
    b.bar(steel, [0.2, h + 0.18, 0.18], [0.5, h + 0.18, 0.1], 0.011, '#c9cccd');
    b.cyl(plain, l * 0.38, h + 0.27, -0.12, 0.045, 0.045, 0.22, '#d8d5cc', 10);
    b.pop();
  };
  const shelf = (x, z, ry, l = 3) => {
    b.at(x, 0, z, ry);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) b.box(steel, (i * l) / 2, 1.3, j * 0.28, 0.05, 2.6, 0.05, '#7d2a22');
    const r = REAL.rng(Math.round(Math.abs(x * 31 + z * 7)));
    for (const y of [0.25, 0.95, 1.65, 2.35]) {
      b.box(steel, 0, y, 0, l, 0.04, 0.6, '#8d9295');
      for (let q = -l / 2 + 0.3; q < l / 2 - 0.2;) {
        const w = 0.25 + r() * 0.4;
        const h = 0.18 + r() * 0.34;
        const c = ['#8a6a44', '#39444c', '#7e2b24', '#b8b3a6', '#4d5a50', '#23282c'][Math.floor(r() * 6)];
        if (r() < 0.25) b.cyl(plain, q + 0.13, y + h / 2 + 0.02, 0.02, 0.12, 0.12, h, c, 14);
        else b.box(r() < 0.5 ? plain : cloth, q + w / 2, y + h / 2 + 0.02, (r() - 0.5) * 0.1, w, h, 0.42, c);
        q += w + 0.05 + r() * 0.2;
      }
    }
    b.pop();
  };
  const bench = (x, z, ry, l = 3.4) => {
    b.at(x, 0, z, ry);
    b.box(V('planks'), 0, 0.9, 0, l, 0.07, 0.8, '#8c7355');
    for (const i of [-1, 1])
      for (const j of [-1, 1]) b.box(steel, i * (l / 2 - 0.1), 0.44, j * 0.32, 0.07, 0.88, 0.07, '#4a5054');
    b.box(steel, 0, 0.24, 0, l - 0.1, 0.04, 0.6, '#6a7074');
    // a vice, a lamp, a helmet, screens with the figures of the last run
    b.box(steel, -l * 0.4, 1.02, 0.2, 0.14, 0.18, 0.3, '#33506a');
    b.box(steel, -l * 0.4, 1.12, 0.42, 0.2, 0.14, 0.06, '#5a6064');
    b.ball(gloss, -0.5, 1.06, 0.1, [0.14, 0.14, 0.16], '#b9261d', 18);
    b.ball(gloss, -0.5, 1.07, 0.15, [0.12, 0.09, 0.13], '#0d0f12', 16);
    b.box(steel, 0.75, 1.0, -0.1, 0.3, 0.03, 0.2, '#22262a');
    b.box(steel, 0.75, 1.12, -0.14, 0.05, 0.22, 0.04, '#22262a');
    b.box(plain, 0.75, 1.38, -0.12, 0.78, 0.46, 0.04, '#141618');
    b.box(plain, 0.72, 0.945, 0.2, 0.42, 0.02, 0.15, '#2a2d30');
    // tools on a board behind
    b.box(plain, 0, 1.85, -0.42, l, 1.1, 0.05, '#4a5257');
    const r = REAL.rng(5);
    for (let i = 0; i < 16; i++) {
      const q = -l / 2 + 0.2 + (i / 16) * (l - 0.3);
      const h = 0.16 + r() * 0.3;
      b.box(steel, q, 2.18 - h / 2, -0.38, 0.03, h, 0.02, '#c4c8ca');
      b.box(i % 3 ? steel : gloss, q, 2.18 - h, -0.38, 0.06, 0.08, 0.03, i % 3 ? '#c4c8ca' : '#b7281f');
    }
    b.pop();
  };
  /** An engine out of its jet, on a trolley. */
  const engine = (x, z, ry) => {
    b.at(x, 0, z, ry);
    for (const j of [-1, 1]) {
      b.box(steel, 0, 0.32, j * 0.9, 1.1, 0.08, 0.1, '#9a2f26');
      for (const i of [-1, 1]) {
        b.bar(steel, [i * 0.5, 0.34, j * 0.9], [i * 0.3, 0.8, j * 0.9], 0.03, '#9a2f26');
        b.cyl(rubber, i * 0.55, 0.12, j * 0.9, 0.12, 0.12, 0.08, '#161616', 14, 0, PI / 2);
      }
    }
    for (const i of [-1, 1]) b.box(steel, i * 0.5, 0.32, 0, 0.08, 0.08, 1.9, '#9a2f26');
    const rings = [
      [-1.45, 0.43, '#5d6266'],
      [-1.2, 0.47, '#8d9296'],
      [-0.75, 0.47, '#a4a8ab'],
      [-0.7, 0.38, '#777c80'],
      [-0.2, 0.36, '#9ea2a4'],
      [-0.15, 0.41, '#6d5a48'],
      [0.35, 0.41, '#8a7360'],
      [0.4, 0.44, '#6e6864'],
      [0.95, 0.42, '#5b554f'],
      [1.4, 0.34, '#4a4643'],
    ];
    for (let i = 0; i < rings.length - 1; i++) {
      const [z0, r0, c] = rings[i];
      const [z1, r1] = rings[i + 1];
      b.geo(
        steel,
        new THREE.CylinderGeometry(r1, r0, Math.max(0.01, z1 - z0), 26, 1, true).rotateX(PI / 2),
        c,
        0,
        1.12,
        (z0 + z1) / 2,
      );
    }
    b.geo(steel, new THREE.CircleGeometry(0.42, 26).rotateY(PI), '#1b1d1f', 0, 1.12, -1.4);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2;
      b.bar(
        steel,
        [Math.cos(a) * 0.08, 1.12 + Math.sin(a) * 0.08, -1.42],
        [Math.cos(a + 0.2) * 0.41, 1.12 + Math.sin(a + 0.2) * 0.41, -1.41],
        0.016,
        '#a9adb0',
        4,
      );
    }
    b.ball(steel, 0, 1.12, -1.44, [0.1, 0.1, 0.16], '#c6c9cb', 14);
    // pipes and wires wrapped round it
    for (let i = 0; i < 9; i++) {
      const a = i * 0.72;
      const p = (t, zz, r) => [Math.cos(t) * r, 1.12 + Math.sin(t) * r, zz];
      b.bar(
        steel,
        p(a, -0.7, 0.44),
        p(a + 0.25, 0.1, 0.42),
        0.016,
        ['#c2c5c7', '#8a4a2a', '#2a2c2e'][i % 3],
        5,
      );
      b.bar(
        steel,
        p(a + 0.25, 0.1, 0.42),
        p(a + 0.3, 0.9, 0.46),
        0.016,
        ['#c2c5c7', '#8a4a2a', '#2a2c2e'][i % 3],
        5,
      );
    }
    b.box(gloss, 0.2, 0.78, -0.3, 0.3, 0.2, 0.5, '#3b4247');
    b.pop();
  };
  const jack = (x, z, h) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + 0.4;
      b.bar(steel, [x + Math.cos(a) * 0.5, 0.05, z + Math.sin(a) * 0.5], [x, h * 0.7, z], 0.035, '#9a2f26');
    }
    b.cyl(steel, x, h / 2, z, 0.06, 0.04, h, '#c0c3c5', 10);
  };
  /** Steps up to a cockpit. */
  const steps = (x, z, ry) => {
    b.at(x, 0, z, ry);
    for (let i = 0; i < 6; i++)
      b.box(steel, 0, 0.25 + i * 0.25, -0.75 + i * 0.25, 0.7, 0.04, 0.26, '#8f9497');
    b.box(steel, 0, 1.6, 0.95, 0.7, 0.04, 0.7, '#8f9497');
    for (const s of [-1, 1]) {
      b.bar(steel, [s * 0.36, 0.1, -0.9], [s * 0.36, 1.6, 0.6], 0.03, red);
      b.bar(steel, [s * 0.36, 1.0, -0.85], [s * 0.36, 2.5, 0.6], 0.02, red);
      b.bar(steel, [s * 0.36, 2.5, 0.6], [s * 0.36, 2.5, 1.3], 0.02, red);
      for (const [y, zz] of [
        [0, 1.25],
        [0, 0.6],
        [1.6, 1.3],
      ])
        b.bar(steel, [s * 0.36, y, zz], [s * 0.36, y ? 2.5 : 1.6, zz], 0.025, red);
      b.cyl(rubber, s * 0.4, 0.1, 0.9, 0.1, 0.1, 0.06, '#161616', 12, 0, PI / 2);
    }
    b.pop();
  };
  chest(-8.6, -8.2, 0.5);
  chest(-15.6, -2.4, PI / 2, '#a3241d', 1.5, 2.2);
  chest(8.9, -7.6, -0.45, '#26292d');
  chest(15.6, -5.4, -PI / 2, '#26292d', 1.5, 2.2);
  shelf(-15.9, -8.6, PI / 2, 3.4);
  shelf(-15.9, 4.2, PI / 2, 3.4);
  shelf(15.9, 2.6, -PI / 2, 3.4);
  shelf(15.9, -11.8, -PI / 2, 3.4);
  bench(-15.7, -14.4, PI / 2);
  bench(15.7, -18, -PI / 2);
  engine(-9.6, -13.6, 0.5);
  steps(6.6, -6.9, -0.7);
  for (const [x, z, c] of [
    [13.4, -1.2, '#7d2b22'],
    [14.1, -0.7, '#3f4a50'],
    [13.8, -1.9, '#7d2b22'],
    [-13.8, 0.8, '#3f4a50'],
  ])
    REAL.props.drum(b, x, 0, z, c, {});
  REAL.props.crate(b, 12.9, 0, -8.7, 0.3, 1.1);
  REAL.props.crate(b, 13.9, 0, -9.6, -0.1, 0.9);
  REAL.props.crate(b, 13.0, 1.1, -8.8, 0.6, 0.7);
  for (const [x, z] of [
    [-6.6, 2.6],
    [6.7, 1.9],
    [-6.2, -4.4],
    [6.4, -4.6],
  ])
    REAL.props.cone(b, x, 0, z);
  // a hoist on its beam, the hook hanging over the far bay
  b.box(steel, 0, EAVE - 0.9, -15.5, 2 * W - 1, 0.42, 0.22, '#a52a20');
  b.box(steel, -4.6, EAVE - 1.32, -15.5, 0.7, 0.42, 0.6, '#2a2d30');
  b.bar(steel, [-4.6, EAVE - 1.5, -15.5], [-4.6, 4.2, -15.5], 0.016, '#3a3d40', 5);
  b.box(gloss, -4.6, 4.1, -15.5, 0.2, 0.28, 0.14, red);
  b.geo(steel, new THREE.TorusGeometry(0.12, 0.028, 8, 16, PI * 1.5), '#9da1a4', -4.6, 3.83, -15.5);
  // hoses in coils, extinguishers, a cart that feeds the jet
  for (const s of [-1, 1])
    for (const z of [-0.2, -16.6]) {
      b.cyl(gloss, s * (W - 0.55), 1.0, z, 0.09, 0.09, 0.46, '#b3201a', 14);
      b.cyl(steel, s * (W - 0.55), 1.27, z, 0.03, 0.05, 0.1, '#1b1c1d', 8);
      for (let i = 0; i < 4; i++)
        b.geo(
          rubber,
          new THREE.TorusGeometry(0.34 - i * 0.03, 0.028, 6, 22).rotateY(PI / 2),
          i % 2 ? '#1a1b1c' : '#232425',
          s * (W - 0.42 - i * 0.05),
          3.2,
          z + 1.4,
        );
    }
  {
    b.at(-7.4, 0, -3.1, 0.9);
    b.box(gloss, 0, 0.62, 0, 1.7, 0.75, 0.95, '#d5d2ca');
    b.box(gloss, 0, 1.03, 0, 1.72, 0.07, 0.97, '#a3241d');
    b.box(plain, 0.5, 0.7, 0.485, 0.46, 0.34, 0.02, '#1b1f22');
    for (let i = 0; i < 6; i++) b.box(steel, -0.35, 0.42 + i * 0.07, 0.485, 0.7, 0.02, 0.02, '#75797b');
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        b.cyl(rubber, i * 0.6, 0.16, j * 0.42, 0.16, 0.16, 0.12, '#151515', 16, PI / 2);
    b.bar(steel, [-0.85, 0.5, 0], [-1.6, 0.9, 0], 0.025, '#2b2d2f');
    b.pop();
    // its cable across the floor to the bay
    const p = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      p.push(new V3(lerp(-6.4, -2.3, t), 0.03, lerp(-2.6, -0.6, t) + Math.sin(t * 6) * 0.5));
    }
    b.geo(rubber, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.035, 7), '#141516');
  }

  /* ---------- pictures: the team's banner, the big number on the floor, screens ---------- */
  const poster = (t, w, h, x, y, z, ry, rx = 0, lit = 0) => {
    const m = REAL.patch(
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, transparent: true, alphaTest: 0.02 }),
    );
    if (lit) Object.assign(m, { emissive: new THREE.Color(lit, lit, lit), emissiveMap: t, roughness: 0.3 });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(rx), m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.receiveShadow = true;
    scene.add(o);
    return o;
  };
  const font = (s, w = 900) => `italic ${w} ${s}px "Exo 2", system-ui, sans-serif`;
  const banner = REAL.canvas(1024, 256, (g) => {
    g.fillStyle = '#8f1f19';
    g.fillRect(0, 0, 1024, 256);
    g.fillStyle = '#15171a';
    g.beginPath();
    g.moveTo(700, 0);
    g.lineTo(1024, 0);
    g.lineTo(1024, 256);
    g.lineTo(620, 256);
    g.fill();
    g.fillStyle = '#eeebe3';
    g.font = font(150);
    g.textBaseline = 'middle';
    g.fillText('JET RUSH', 46, 118, 590);
    g.font = font(40, 700);
    g.fillText('RACING TEAM', 52, 212);
    g.font = font(58, 800);
    g.fillText('NOOB', 740, 98);
    g.fillText('ARENA', 740, 164);
  });
  poster(banner, 9.6, 2.4, -W + 0.42, 4.1, -5.6, PI / 2);
  poster(banner, 9.6, 2.4, W - 0.42, 4.1, 5.2, -PI / 2);
  const bay = REAL.canvas(512, 256, (g) => {
    g.clearRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(207,204,196,.86)';
    g.font = font(210);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('01', 256, 136);
    // trodden and driven over
    g.globalCompositeOperation = 'destination-out';
    const r = REAL.rng(3);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.6})`;
      g.beginPath();
      g.ellipse(r() * 512, r() * 256, 1 + r() * 7, 1 + r() * 2.5, r() * 3, 0, 7);
      g.fill();
    }
  });
  poster(bay, 3.4, 1.7, 0, 0.016, 7.9, 0, -PI / 2);
  const figures = REAL.canvas(512, 300, (g) => {
    g.fillStyle = '#0b1114';
    g.fillRect(0, 0, 512, 300);
    g.strokeStyle = 'rgba(255,255,255,.12)';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.moveTo(0, 30 + i * 32);
      g.lineTo(512, 30 + i * 32);
      g.stroke();
    }
    const r = REAL.rng(8);
    ['#ff5a45', '#e9e4d8', '#6fd0a8'].forEach((c, k) => {
      g.strokeStyle = c;
      g.lineWidth = 3;
      g.beginPath();
      let y = 80 + k * 70;
      for (let x = 0; x <= 350; x += 7) {
        y += (r() - 0.5) * 22 + (80 + k * 70 - y) * 0.12;
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    });
    g.fillStyle = '#e9e4d8';
    g.font = font(30, 700);
    ['1:02.4', '1:01.9', '1:01.7', '1:03.0'].forEach((s, i) => g.fillText(s, 378, 64 + i * 58));
  });
  poster(figures, 0.74, 0.43, -15.7 + 0.1, 1.38, -14.4 - 0.75, PI / 2, 0, 1.3);
  poster(figures, 0.74, 0.43, 15.7 - 0.1, 1.38, -18 + 0.75, -PI / 2, 0, 1.3);
  poster(figures, 3.2, 1.8, 11.9, 4.0, BACK + 0.62, 0, 0, 1.6);
  b.box(steel, 11.9, 4.0, BACK + 0.55, 3.4, 2.0, 0.1, '#1a1c1e');

  /* ---------- outside: the apron, the runway's lamps, trees and hills under the evening sky ---------- */
  const dir = new V3(-0.46, 0.1, -0.88).normalize();
  const dome = REAL.sky({
    top: '#24406f',
    mid: '#8a97b8',
    low: '#f0b083',
    ground: '#4c4a40',
    cloud: '#ffd2a6',
    shade: '#7f7288',
    clouds: 0.5,
    cloudSize: 0.9,
    glow: { dir: [dir.x, dir.z], color: '#ff9a4a', power: 0.7, high: 0.3 },
    sun: { dir: dir.toArray(), color: '#ffb066', size: 0.012, halo: 0.5, power: 1 },
  });
  scene.add(dome);
  const out = V('concrete', { tile: 5 });
  b.quad(out, [-60, -0.02, BACK], [60, -0.02, BACK], [60, -0.02, -58], [-60, -0.02, -58], '#77787a');
  b.quad(
    V('grass', { tile: 4 }),
    [-400, -0.05, BACK - 2],
    [400, -0.05, BACK - 2],
    [400, -0.05, -500],
    [-400, -0.05, -500],
    '#5f7a3c',
  );
  for (let i = 0; i < 26; i++)
    for (const z of [-59, -84])
      b.box(glow, -110 + i * 9, 0.3, z, 0.24, 0.24, 0.24, z < -70 ? '#ffd9a0' : '#e8f2ff');
  const far = REAL.canvas(2048, 256, (g) => {
    g.clearRect(0, 0, 2048, 256);
    const r = REAL.rng(12);
    // three rows of hills, each paler than the one before it
    for (const [base, c, f] of [
      [86, '#b39a98', 0.004],
      [118, '#87808a', 0.0065],
      [150, '#5d6266', 0.009],
    ]) {
      const v = g.createLinearGradient(0, base - 40, 0, 256);
      v.addColorStop(0, c);
      v.addColorStop(1, '#a08c80');
      g.fillStyle = v;
      g.beginPath();
      g.moveTo(0, 256);
      for (let x = 0; x <= 2048; x += 6)
        g.lineTo(
          x,
          base + Math.sin(x * f + base) * 24 + Math.sin(x * f * 2.7 + 1) * 9 + Math.sin(x * f * 9.1) * 2.5,
        );
      g.lineTo(2048, 256);
      g.fill();
    }
    // the edge of a wood: firs and round heads, many small leaves each, darker below
    const tree = (x, h, l) => {
      const fir = r() < 0.35;
      for (let i = 0; i < 46; i++) {
        const t = r();
        const w = fir ? (1 - t) * h * 0.24 + 1 : Math.sqrt(Math.max(0, 1 - (t * 1.5 - 0.72) ** 2)) * h * 0.34;
        const k = l * (0.62 + t * 0.55) + (r() - 0.5) * 9;
        g.fillStyle = `rgb(${k * 1.02},${k * 1.06},${k * 0.72})`;
        g.beginPath();
        g.ellipse(
          x + (r() - 0.5) * 2 * w,
          256 - h * (0.12 + t * 0.88),
          1.5 + r() * 3.4,
          1.2 + r() * 2.4,
          0,
          0,
          7,
        );
        g.fill();
      }
    };
    for (let i = 0; i < 560; i++) tree(r() * 2048, 34 + r() * 26, 66);
    for (let i = 0; i < 640; i++) tree(r() * 2048, 18 + r() * 24, 44);
  });
  const hills = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 58),
    new THREE.MeshBasicMaterial({ map: far, transparent: true, alphaTest: 0.4 }),
  );
  hills.position.set(0, 26, -330);
  scene.add(hills);

  const shell = b.build();
  scene.add(shell);

  /* ---------- people, and two more jets being worked on ---------- */
  const folk = [
    [-7.6, 0, -11.4, 2.4],
    [-11.2, 0, -12.2, 1.2],
    [8.7, 0, -11.6, -2.2],
    [10.1, 0, -10.9, -1.6],
    [3.4, 0, -22, 0.4],
    [-14.4, 0, -14.8, -1.7],
    [7.6, 0, -8.6, 2.6],
  ];
  scene.add(crowd(folk, { stand: true, seed: 21, low }));
  if (!low)
    for (const [k, c, x, z, ry] of [
      [1, '#d9dadc', -6.4, -19.2, 0.65],
      [4, '#23262c', 7.2, -17.4, -0.5],
    ]) {
      const j = makeJet(JETS[k], c, { seed: k * 3, label: null });
      j.group.position.set(x, 1.55, z);
      j.group.rotation.y = ry;
      j.flames.visible = false;
      j.group.children[1].visible = false; // (no light under it: its fans are off)
      scene.add(j.group);
      const f = new REAL.Batch();
      const old = b.sets;
      b.sets = f.sets;
      b.at(x, 0, z, ry);
      jack(0, 1.7, 1.2);
      jack(1.3, -1.2, 1.4);
      jack(-1.3, -1.2, 1.4);
      b.pop();
      b.sets = old;
      scene.add(f.build());
    }

  /* ---------- light ---------- */
  scene.add(new THREE.HemisphereLight(REAL.C('#dfe6ee'), REAL.C('#6d665c'), 0.16));
  const key = new THREE.DirectionalLight(REAL.C('#fff0dc'), 1.35);
  key.position.set(4.5, 11, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 16, bottom: -12, near: 1, far: 40 });
  // (the roof and its lamps are left out of the shadows, or it would be night in here)
  key.shadow.camera.near = 6.4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(REAL.C('#ffb27c'), 0.42);
  rim.position.copy(dir).multiplyScalar(30).setY(7);
  scene.add(rim);

  /** What shiny things see in here: the rows of lights, dim walls, the evening through the doors. */
  let env = null;
  const light = (rr = renderer) => {
    if (env) env.dispose();
    const room = new THREE.Scene();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2 * W, 10, 60),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    );
    box.material.color.setRGB(0.05, 0.053, 0.06);
    box.position.y = 3.6;
    room.add(box);
    const panel = (x, y, z, w, d, rx, c, k) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d).rotateX(rx),
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      );
      m.material.color.copy(REAL.C(c, k));
      m.position.set(x, y, z);
      room.add(m);
    };
    for (const x of [-9.5, 0, 9.5])
      for (let z = -24; z < 26; z += RIB) panel(x, 7.4, z, 0.7, 2.5, PI / 2, '#fff1dc', 9);
    panel(0, 2.6, -28, 23, 7, 0, '#ffb98a', 1.2);
    panel(0, -1.3, 0, 34, 56, PI / 2, '#8d8a84', 0.14);
    const pm = new THREE.PMREMGenerator(rr);
    env = pm.fromScene(room, 0.01, 0.1, 100);
    pm.dispose();
    room.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    scene.environment = env.texture;
  };
  light();
  return {
    scene,
    light,
    shafts: { dir, color: REAL.C('#ffb878'), power: 0.35 },
    grade: { glow: 0.26, vig: 0.7, sat: 1.03, cool: [0.97, 0.99, 1.03], warm: [1.03, 1, 0.97] },
    /** Surfaces go by the light of the last track until this says otherwise. */
    enter() {
      AIR.field.value = NO_FIELD;
      AIR.box.value.set(0, 0, 0);
      AIR.sunDir.value.copy(dir);
      dropSun();
      REAL.U.lampBox.value.w = 0;
    },
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
