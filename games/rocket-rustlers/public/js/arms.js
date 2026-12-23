/* global THREE, REAL */
// The guns, built from turned brass, blued iron and walnut. x runs along the barrel, y up; the grip is near the middle.
// Also what lies about to be picked up.
import { GUNS, CANTEEN, TINVEST, BUNDLE, TANK } from './rules.js';

const { PI, sin, cos } = Math;
const V2 = (x, y) => new THREE.Vector2(x, y);
/* out, drop: where the gun sits from the middle of the shoulders. back, fore: the two hands. tip: the muzzle. */
export const GRIP = {
  shovel: { lean: [0, 0], out: 0.3, drop: -0.1, back: [-0.1, 0, 0.02], fore: [0.3, 0, -0.03], tip: 1 },
  sixgun: { lean: [1.25, 1.25], out: 0.44, drop: 0.0, back: [-0.03, -0.08, 0.02], fore: [-0.02, -0.11, -0.04], tip: 0.36, rise: 0.05 },
  pepper: { lean: [1.25, 1.25], out: 0.44, drop: 0.0, back: [-0.03, -0.08, 0.02], fore: [-0.01, -0.11, -0.04], tip: 0.33, rise: 0.05 },
  lever: { lean: [0.6, 0], out: 0.24, drop: -0.05, back: [-0.05, -0.06, 0.02], fore: [0.31, -0.02, -0.03], tip: 0.82, rise: 0.03 },
  coach: { lean: [0.6, 0], out: 0.24, drop: -0.05, back: [-0.06, -0.06, 0.02], fore: [0.28, -0.03, -0.03], tip: 0.66, rise: 0.02 },
  crank: { lean: [1.2, 1.2], out: 0.26, drop: -0.24, back: [-0.12, 0.02, 0.06], fore: [0.16, 0.15, -0.02], tip: 0.78 },
  longtom: { lean: [0.6, 0], out: 0.22, drop: -0.05, back: [-0.06, -0.06, 0.02], fore: [0.34, -0.02, -0.03], tip: 1.14, rise: 0.03 },
  whistler: { lean: [1.35, 1.35], out: 0.18, drop: 0.06, back: [0.06, -0.13, 0.02], fore: [0.36, -0.12, -0.03], tip: 0.74, rise: 0.02 },
  boiler: { lean: [1.1, 0], out: 0.26, drop: -0.14, back: [-0.1, -0.04, 0.03], fore: [0.24, -0.04, -0.03], tip: 0.74 },
  coil: { lean: [1.2, 0], out: 0.26, drop: -0.1, back: [-0.08, -0.07, 0.03], fore: [0.24, -0.05, -0.03], tip: 0.72 },
  harpoon: { lean: [0.6, 0], out: 0.24, drop: -0.07, back: [-0.06, -0.06, 0.02], fore: [0.32, -0.03, -0.03], tip: 0.96, rise: 0.02 },
}; // prettier-ignore

const M = {
  iron: () => REAL.vm('steel', { rough: 0.36, metal: 0.82, local: true }),
  brass: () => REAL.vm('steel', { rough: 0.26, metal: 0.92, local: true, env: 1.3 }),
  wood: () => REAL.vm('wood', { local: true, rough: 0.42, macro: 0.1 }),
  plain: () => REAL.vm('plain', { rough: 0.5 }),
};
const IRON = '#4c5058';
const DARK = '#2b2d31';
const BRASS = '#d9a441';
const COPPER = '#c8743c';
const NUT = '#7a4a28';

/** A stock or grip: an outline in the x-y plane, w thick, its edges rounded. */
function slab(b, m, pts, w, color, z = 0) {
  const s = new THREE.Shape(pts.map(([x, y]) => V2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.014, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 2, curveSegments: 6 }); // prettier-ignore
  g.translate(0, 0, -(w - 0.014) / 2 + z);
  b.geo(m, g, color);
}
const tube = (b, m, x0, x1, y, r0, r1, c, z = 0, seg = 14) => b.cyl(m, (x0 + x1) / 2, y, z, r0, r1, Math.abs(x1 - x0), c, seg, 0, -PI / 2); // prettier-ignore
/** Something turned on a lathe, lying along x: [[x, r], ...]. */
function turned(b, m, prof, y, c, z = 0, seg = 18) {
  const g = new THREE.LatheGeometry(prof.map(([x, r]) => V2(Math.max(0.0005, r), x)), seg); // prettier-ignore
  b.geo(m, g, c, 0, y, z, 0, 0, -PI / 2);
}
function trigger(b, x, y) {
  b.geo(M.brass(), REAL.shape('guard', () => new THREE.TorusGeometry(0.03, 0.0045, 6, 18, PI)), BRASS, x, y, 0, 0, 0, PI); // prettier-ignore
  b.box(M.iron(), x + 0.004, y - 0.012, 0, 0.006, 0.026, 0.007, DARK);
}
const BUILD = {
  shovel(b) {
    b.bar(M.wood(), [-0.42, 0, 0], [0.62, 0, 0], 0.018, '#94693f', 10);
    b.bar(M.wood(), [-0.42, -0.07, 0], [-0.42, 0.07, 0], 0.017, '#7f5732', 8);
    slab(b, M.iron(), [[0.58, -0.035], [0.66, -0.115], [0.84, -0.115], [0.97, 0], [0.84, 0.115], [0.66, 0.115], [0.58, 0.035]], 0.022, '#8d9298'); // prettier-ignore
    tube(b, M.iron(), 0.5, 0.74, 0, 0.026, 0.012, '#7c8187');
  },
  sixgun(b) {
    slab(b, M.wood(), [[-0.05, 0.03], [0.0, 0.02], [-0.02, -0.06], [-0.05, -0.14], [-0.1, -0.135], [-0.085, -0.05]], 0.038, NUT); // prettier-ignore
    slab(
      b,
      M.iron(),
      [
        [-0.06, 0.07],
        [0.1, 0.082],
        [0.1, 0.012],
        [-0.0, 0.005],
        [-0.055, 0.03],
      ],
      0.034,
      IRON,
    );
    // the cylinder with its six chambers
    tube(b, M.iron(), 0.012, 0.085, 0.045, 0.031, 0.031, '#5a5f68', 0, 18);
    for (let i = 0; i < 6; i++) tube(b, M.plain(), 0.02, 0.092, 0.045 + sin(i * 1.047) * 0.024, 0.0095, 0.0095, '#1b1c1f', cos(i * 1.047) * 0.024, 8); // prettier-ignore
    tube(b, M.iron(), 0.09, 0.36, 0.053, 0.0145, 0.0125, IRON);
    tube(b, M.iron(), 0.09, 0.27, 0.029, 0.007, 0.007, DARK, 0, 8);
    b.box(M.brass(), 0.35, 0.071, 0, 0.012, 0.014, 0.005, BRASS);
    b.box(M.iron(), -0.062, 0.088, 0, 0.018, 0.036, 0.009, DARK);
    trigger(b, 0.02, -0.002);
  },
  pepper(b) {
    slab(b, M.wood(), [[-0.05, 0.03], [0.0, 0.02], [-0.02, -0.06], [-0.05, -0.13], [-0.1, -0.12], [-0.085, -0.05]], 0.038, '#5c3019'); // prettier-ignore
    slab(
      b,
      M.brass(),
      [
        [-0.06, 0.075],
        [0.07, 0.085],
        [0.07, 0.01],
        [-0.0, 0.0],
        [-0.055, 0.03],
      ],
      0.036,
      BRASS,
    );
    // six barrels in a bundle
    for (let i = 0; i < 6; i++) {
      const [y, z] = [0.047 + sin(i * 1.047) * 0.022, cos(i * 1.047) * 0.022];
      tube(b, M.iron(), 0.06, 0.33, y, 0.011, 0.011, IRON, z, 10);
      tube(b, M.plain(), 0.326, 0.333, y, 0.007, 0.007, '#0d0d0f', z, 8);
    }
    for (const x of [0.1, 0.2, 0.3]) turned(b, M.brass(), [[x, 0.03], [x, 0.0355], [x + 0.014, 0.0355], [x + 0.014, 0.03]], 0.047, BRASS); // prettier-ignore
    b.ball(M.brass(), -0.052, 0.09, 0, 0.012, BRASS, 8);
    trigger(b, 0.02, -0.002);
  },
  lever(b) {
    slab(b, M.wood(), [[-0.02, 0.04], [-0.12, 0.035], [-0.37, 0.0], [-0.38, -0.12], [-0.33, -0.12], [-0.13, -0.035], [-0.02, -0.02]], 0.042, NUT); // prettier-ignore
    slab(
      b,
      M.brass(),
      [
        [-0.03, 0.05],
        [0.13, 0.055],
        [0.13, -0.025],
        [-0.03, -0.025],
      ],
      0.04,
      BRASS,
    );
    tube(b, M.iron(), 0.12, 0.82, 0.038, 0.0135, 0.0115, IRON);
    tube(b, M.iron(), 0.12, 0.74, 0.008, 0.011, 0.011, DARK, 0, 10);
    slab(
      b,
      M.wood(),
      [
        [0.14, 0.022],
        [0.42, 0.02],
        [0.42, -0.016],
        [0.14, -0.02],
      ],
      0.046,
      NUT,
    );
    b.geo(M.iron(), REAL.shape('lev', () => new THREE.TorusGeometry(0.036, 0.005, 6, 20)), DARK, -0.045, -0.06, 0, 0, 0, 0, new THREE.Vector3(1.5, 0.9, 1)); // prettier-ignore
    b.box(M.brass(), 0.8, 0.057, 0, 0.012, 0.014, 0.005, BRASS);
    for (const x of [0.44, 0.7]) b.box(M.iron(), x, 0.022, 0, 0.012, 0.062, 0.032, DARK);
  },
  coach(b) {
    slab(b, M.wood(), [[-0.02, 0.035], [-0.12, 0.03], [-0.34, -0.02], [-0.35, -0.13], [-0.3, -0.13], [-0.13, -0.045], [-0.02, -0.025]], 0.046, '#6a3b20'); // prettier-ignore
    slab(
      b,
      M.iron(),
      [
        [-0.03, 0.045],
        [0.08, 0.05],
        [0.08, -0.025],
        [-0.03, -0.025],
      ],
      0.058,
      '#6c6257',
    );
    for (const z of [-0.019, 0.019]) {
      tube(b, M.iron(), 0.07, 0.66, 0.026, 0.0195, 0.0175, IRON, z);
      tube(b, M.plain(), 0.655, 0.663, 0.026, 0.0135, 0.0135, '#0c0c0e', z, 12);
      b.box(M.iron(), -0.02, 0.06, z, 0.014, 0.034, 0.008, DARK);
    }
    slab(
      b,
      M.wood(),
      [
        [0.1, 0.012],
        [0.36, 0.01],
        [0.34, -0.03],
        [0.1, -0.032],
      ],
      0.056,
      '#6a3b20',
    );
    trigger(b, 0.0, -0.03);
  },
  crank(b) {
    // a ring of barrels turning in a brass housing, a drum on top, a crank at the side
    const G = new THREE.Group();
    b.turning = G;
    turned(b, M.brass(), [[-0.16, 0], [-0.16, 0.05], [-0.13, 0.068], [0.12, 0.07], [0.14, 0.055], [0.14, 0]], 0, BRASS); // prettier-ignore
    turned(
      b,
      M.iron(),
      [
        [0.52, 0.058],
        [0.52, 0.066],
        [0.56, 0.066],
        [0.56, 0.058],
      ],
      0,
      DARK,
    );
    b.cyl(M.iron(), -0.02, 0.125, 0, 0.085, 0.085, 0.07, '#5b5f56', 20, PI / 2);
    b.cyl(M.brass(), -0.02, 0.125, 0.038, 0.03, 0.03, 0.01, BRASS, 12, PI / 2);
    b.bar(M.iron(), [0.1, 0.08, 0], [0.2, 0.15, 0], 0.011, DARK);
    b.bar(M.wood(), [0.12, 0.15, 0], [0.23, 0.15, 0], 0.016, NUT, 8);
    slab(
      b,
      M.wood(),
      [
        [-0.15, 0.03],
        [-0.13, -0.03],
        [-0.2, -0.05],
        [-0.24, 0.05],
      ],
      0.034,
      NUT,
    );
    b.bar(M.iron(), [-0.08, 0, 0.07], [-0.08, 0, 0.11], 0.009, DARK);
    b.bar(M.iron(), [-0.08, 0, 0.105], [-0.08, -0.07, 0.105], 0.008, DARK);
    b.bar(M.wood(), [-0.08, -0.07, 0.1], [-0.08, -0.07, 0.15], 0.012, NUT, 8);
  },
  longtom(b) {
    slab(b, M.wood(), [[-0.02, 0.035], [-0.12, 0.03], [-0.4, 0.0], [-0.41, -0.13], [-0.35, -0.13], [-0.13, -0.045], [-0.02, -0.025]], 0.044, '#5f3a22'); // prettier-ignore
    slab(
      b,
      M.iron(),
      [
        [-0.03, 0.05],
        [0.15, 0.052],
        [0.15, -0.025],
        [-0.03, -0.025],
      ],
      0.04,
      IRON,
    );
    tube(b, M.iron(), 0.14, 1.14, 0.032, 0.0185, 0.0125, IRON);
    turned(
      b,
      M.iron(),
      [
        [1.08, 0.013],
        [1.08, 0.021],
        [1.14, 0.021],
        [1.14, 0.013],
      ],
      0.032,
      DARK,
    );
    slab(
      b,
      M.wood(),
      [
        [0.14, 0.016],
        [0.6, 0.016],
        [0.58, -0.02],
        [0.14, -0.026],
      ],
      0.044,
      '#5f3a22',
    );
    // a brass spyglass on top
    turned(b, M.brass(), [[-0.12, 0], [-0.12, 0.019], [-0.09, 0.019], [-0.085, 0.0135], [0.2, 0.0145], [0.21, 0.023], [0.31, 0.024], [0.31, 0]], 0.098, BRASS); // prettier-ignore
    b.ball(REAL.glowMat(0.5), 0.312, 0.098, 0, [0.004, 0.02, 0.02], '#8fd0e8', 12);
    for (const x of [-0.02, 0.15]) b.box(M.iron(), x, 0.07, 0, 0.018, 0.04, 0.016, DARK);
    trigger(b, 0.0, -0.028);
  },
  whistler(b) {
    // a stovepipe on the shoulder, a flared mouth
    turned(b, M.brass(), [[-0.34, 0.062], [-0.34, 0.072], [-0.28, 0.056], [0.6, 0.056], [0.74, 0.078], [0.74, 0.07], [0.6, 0.049]], 0.02, COPPER); // prettier-ignore
    for (const x of [-0.2, 0.08, 0.42]) turned(b, M.iron(), [[x, 0.055], [x, 0.063], [x + 0.03, 0.063], [x + 0.03, 0.055]], 0.02, DARK); // prettier-ignore
    b.ball(M.plain(), 0.5, 0.02, 0, [0.16, 0.045, 0.045], '#b8392b', 14);
    slab(
      b,
      M.wood(),
      [
        [0.04, -0.03],
        [0.09, -0.03],
        [0.075, -0.15],
        [0.03, -0.15],
      ],
      0.036,
      NUT,
    );
    b.bar(M.wood(), [0.36, -0.03, 0], [0.36, -0.13, 0], 0.017, NUT, 8);
    b.box(M.iron(), 0.16, 0.1, 0.03, 0.05, 0.05, 0.006, DARK);
    trigger(b, 0.115, -0.04);
  },
  boiler(b) {
    // a little boiler with a gauge, a hose of copper and a nozzle with a pilot flame
    turned(b, M.brass(), [[-0.2, 0], [-0.19, 0.055], [-0.15, 0.078], [0.1, 0.078], [0.15, 0.05], [0.18, 0.02], [0.18, 0]], 0, COPPER); // prettier-ignore
    for (const x of [-0.14, -0.03, 0.08]) turned(b, M.iron(), [[x, 0.076], [x, 0.084], [x + 0.016, 0.084], [x + 0.016, 0.076]], 0, DARK); // prettier-ignore
    tube(b, M.iron(), 0.16, 0.66, 0, 0.022, 0.02, IRON);
    turned(
      b,
      M.iron(),
      [
        [0.62, 0.02],
        [0.66, 0.038],
        [0.74, 0.03],
        [0.74, 0.024],
      ],
      0,
      DARK,
    );
    b.bar(M.brass(), [0.12, 0.062, 0], [0.66, 0.045, 0], 0.007, BRASS);
    b.cyl(M.brass(), -0.02, 0.1, 0, 0.034, 0.034, 0.02, BRASS, 16);
    b.cyl(M.plain(), -0.02, 0.112, 0, 0.028, 0.028, 0.004, '#f3ead4', 16);
    slab(
      b,
      M.wood(),
      [
        [-0.12, -0.06],
        [-0.07, -0.07],
        [-0.09, -0.17],
        [-0.14, -0.16],
      ],
      0.036,
      NUT,
    );
    b.bar(M.wood(), [0.24, -0.02, 0], [0.24, -0.1, 0], 0.016, NUT, 8);
    b.ball(REAL.glowMat(3), 0.75, 0.034, 0, 0.012, '#ffb04a', 8);
  },
  coil(b) {
    slab(b, M.wood(), [[-0.02, 0.05], [-0.14, 0.04], [-0.3, -0.0], [-0.31, -0.1], [-0.26, -0.1], [-0.1, -0.03], [-0.07, -0.13], [-0.03, -0.13], [0.02, -0.04]], 0.046, '#4e2c1a'); // prettier-ignore
    turned(
      b,
      M.brass(),
      [
        [-0.04, 0],
        [-0.04, 0.05],
        [0.12, 0.056],
        [0.14, 0.035],
        [0.14, 0],
      ],
      0,
      BRASS,
    );
    b.cyl(M.iron(), 0.34, 0, 0, 0.018, 0.018, 0.46, DARK, 10, 0, PI / 2);
    // windings of copper, and a glass jar with a spark in it
    for (let i = 0; i < 15; i++) b.geo(M.brass(), REAL.shape('wind', () => new THREE.TorusGeometry(1, 0.17, 6, 16)), COPPER, 0.17 + i * 0.022, 0, 0, PI / 2, 0, 0, 0.036 - i * 0.0008); // prettier-ignore
    b.ball(M.brass(), 0.64, 0, 0, 0.05, BRASS, 16);
    for (let i = 0; i < 3; i++)
      b.bar(M.iron(), [0.6, 0, 0], [0.72, sin(i * 2.09) * 0.055, cos(i * 2.09) * 0.055], 0.006, IRON, 6);
    b.ball(REAL.glowMat(1.8), 0.04, 0.09, 0, [0.028, 0.036, 0.028], '#8fd8ff', 12);
    b.cyl(M.brass(), 0.04, 0.056, 0, 0.032, 0.03, 0.022, BRASS, 12);
  },
  harpoon(b) {
    slab(b, M.wood(), [[-0.02, 0.035], [-0.12, 0.03], [-0.35, -0.01], [-0.36, -0.13], [-0.3, -0.13], [-0.13, -0.045], [-0.02, -0.025]], 0.05, '#55483a'); // prettier-ignore
    slab(
      b,
      M.iron(),
      [
        [-0.03, 0.05],
        [0.12, 0.05],
        [0.12, -0.025],
        [-0.03, -0.025],
      ],
      0.05,
      '#6b7075',
    );
    turned(
      b,
      M.iron(),
      [
        [0.1, 0.028],
        [0.6, 0.026],
        [0.62, 0.034],
        [0.68, 0.034],
        [0.68, 0.024],
      ],
      0.02,
      '#6b7075',
    );
    b.cyl(M.wood(), 0.28, -0.045, 0, 0.045, 0.045, 0.05, '#c9b48a', 16, PI / 2);
    b.cyl(M.iron(), 0.28, -0.045, 0, 0.05, 0.05, 0.012, DARK, 16, PI / 2);
    trigger(b, 0.0, -0.028);
    dart(b, 0.42);
  },
};
function dart(b, x) {
  tube(b, M.iron(), x, x + 0.46, 0.02, 0.009, 0.009, '#9aa0a5', 0, 8);
  slab(
    b,
    M.iron(),
    [
      [x + 0.42, 0.02],
      [x + 0.4, 0.062],
      [x + 0.55, 0.02],
      [x + 0.4, -0.022],
    ],
    0.018,
    '#c4c9cd',
  );
}

const cache = new Map();
const parts = (key, make) => {
  if (!cache.has(key)) {
    const b = new REAL.Batch();
    make(b);
    cache.set(
      key,
      b.build({ receive: false }).children.map((o) => [o.geometry, o.material]),
    );
  }
  const g = new THREE.Group();
  for (const [geo, mat] of cache.get(key)) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    g.add(m);
  }
  return g;
};
export function gunMesh(i) {
  const id = GUNS[i].id;
  const g = parts(id, BUILD[id]);
  if (id === 'crank') {
    // the barrels turn on their own
    const s = parts('crank-barrels', (b) => {
      for (let k = 0; k < 6; k++) tube(b, M.iron(), 0.1, 0.78, sin(k * 1.047) * 0.04, 0.0125, 0.0125, IRON, cos(k * 1.047) * 0.04, 10); // prettier-ignore
    });
    g.add(s);
    g.userData.spin = s;
  }
  g.scale.setScalar(1.12);
  return g;
}
export const dartMesh = () => parts('dart', (b) => dart(b, -0.4));
export const stickMesh = () =>
  parts('tnt', (b) => {
    b.cyl(M.plain(), 0, 0, 0, 0.05, 0.05, 0.3, '#c23a28', 12);
    b.cyl(M.plain(), 0, 0.02, 0, 0.0515, 0.0515, 0.07, '#e8d9b4', 12);
    b.bar(M.plain(), [0, 0.14, 0], [0.03, 0.23, 0], 0.008, '#d8c9a0', 5);
  });
const EXTRA = {
  [CANTEEN](b) {
    b.ball(M.iron(), 0, 0, 0, [0.2, 0.22, 0.1], '#6f8a6a', 20);
    b.geo(
      M.plain(),
      REAL.shape('strap', () => new THREE.TorusGeometry(0.215, 0.018, 6, 26)),
      '#7a4a28',
    );
    b.cyl(M.brass(), 0, 0.25, 0, 0.045, 0.04, 0.08, BRASS, 12);
    b.box(M.plain(), 0, 0, 0.1, 0.17, 0.05, 0.02, '#f4efe4');
    b.box(M.plain(), 0, 0, 0.1, 0.05, 0.17, 0.02, '#f4efe4');
  },
  [TINVEST](b) {
    slab(b, M.iron(), [[-0.17, -0.22], [0.17, -0.22], [0.2, 0.08], [0.15, 0.22], [0.08, 0.22], [0.05, 0.14], [-0.05, 0.14], [-0.08, 0.22], [-0.15, 0.22], [-0.2, 0.08]], 0.09, '#a9b2b8'); // prettier-ignore
    for (const [x, y] of [[-0.13, -0.17], [0.13, -0.17], [-0.15, 0.06], [0.15, 0.06], [0, -0.17]]) b.ball(M.brass(), x, y, 0.05, 0.018, BRASS, 8); // prettier-ignore
    slab(b, M.brass(), [[0, 0.07], [0.02, 0.02], [0.07, 0.015], [0.03, -0.02], [0.045, -0.075], [0, -0.04], [-0.045, -0.075], [-0.03, -0.02], [-0.07, 0.015], [-0.02, 0.02]], 0.03, BRASS, 0.05); // prettier-ignore
  },
  [BUNDLE](b) {
    for (const [x, z] of [[-0.06, 0], [0.06, 0], [0, 0.09]]) b.cyl(M.plain(), x, 0, z - 0.03, 0.052, 0.052, 0.34, '#c23a28', 12); // prettier-ignore
    b.box(M.plain(), 0, 0.02, 0.0, 0.25, 0.05, 0.19, '#e0cfa4');
    for (const x of [-0.06, 0.06, 0])
      b.bar(M.plain(), [x, 0.16, 0], [x * 1.5 + 0.02, 0.27, 0], 0.008, '#d8c9a0', 5);
  },
  [TANK](b) {
    b.cyl(M.brass(), 0, 0, 0, 0.13, 0.13, 0.32, BRASS, 20);
    b.ball(M.brass(), 0, 0.16, 0, [0.13, 0.08, 0.13], BRASS, 18);
    b.ball(M.iron(), 0, -0.16, 0, [0.13, 0.06, 0.13], DARK, 18);
    for (const y of [-0.1, 0.1]) b.geo(M.iron(), REAL.shape('tband', () => new THREE.TorusGeometry(0.132, 0.012, 6, 24)), DARK, 0, y, 0, 0, PI / 2); // prettier-ignore
    b.ball(REAL.glowMat(1.6), 0, 0, 0.128, [0.05, 0.075, 0.014], '#ffa640', 14);
  },
};
export const itemMesh = (what) => {
  if (what < 100) {
    const g = gunMesh(what);
    g.scale.setScalar(1.5);
    const w = new THREE.Group();
    g.position.x = -0.3 * 1.5;
    w.add(g);
    return w;
  }
  const g = parts('x' + what, EXTRA[what]);
  g.scale.setScalar(1.35);
  return g;
};
export const goldMesh = () =>
  parts('gold', (b) => {
    // a sack tied with rope, bars and nuggets spilling out
    const c = '#b08a58';
    b.ball(REAL.vm('fabric', { macro: 0.2, local: true }), 0, 0.2, 0, [0.3, 0.24, 0.24], c, 20);
    b.cyl(REAL.vm('fabric', { macro: 0.2, local: true }), 0, 0.44, 0, 0.13, 0.16, 0.12, c, 16);
    b.geo(
      M.plain(),
      REAL.shape('rope', () => new THREE.TorusGeometry(0.125, 0.022, 6, 18)),
      '#d9c59a',
      0,
      0.4,
      0,
      0,
      PI / 2,
    );
    const Au = REAL.vm('steel', { rough: 0.2, metal: 1, local: true, env: 1.6 });
    for (const [x, y, z, r] of [[-0.05, 0.52, 0.02, 0.3], [0.07, 0.53, -0.02, -0.5], [0.26, 0.05, 0.16, 0.2], [-0.27, 0.05, 0.14, -0.6]]) b.at(x, y, z, r, 0, r).box(Au, 0, 0, 0, 0.19, 0.075, 0.09, '#ffc23a').pop(); // prettier-ignore
  });
