/* global THREE, REAL */
// The tools of the eight trades, and what flies off them. x runs from the hand to the business end, minus y is the side
// that strikes first.
const { PI, sin, cos } = Math;
const V2 = (x, y) => new THREE.Vector2(x, y);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/* fore: where the other hand holds it (null: one hand), len: how far the end is from the hand, thick: how wide its trail is. */
export const TOOLS = {
  hammer: { fore: 0.42, len: 0.98, thick: 0.34 },
  pan: { fore: null, len: 0.62, thick: 0.3 },
  harpoon: { fore: 0.52, len: 1.36, thick: 0.4 },
  rake: { fore: 0.5, len: 1.2, thick: 0.3 },
  lamp: { fore: 0.5, len: 1.34, thick: 0.34 },
  satchel: { fore: null, len: 0.7, thick: 0.36 },
  mallet: { fore: 0.4, len: 0.98, thick: 0.38 },
  needle: { fore: null, len: 1.34, thick: 0.5 },
}; // prettier-ignore

const M = {
  iron: () => REAL.vm('steel', { rough: 0.42, metal: 0.8, local: true }),
  steel: () => REAL.vm('steel', { rough: 0.2, metal: 0.95, local: true, env: 1.4 }),
  brass: () => REAL.vm('steel', { rough: 0.24, metal: 0.92, local: true, env: 1.35 }),
  wood: () => REAL.vm('wood', { local: true, rough: 0.46, macro: 0.1 }),
  plain: () => REAL.vm('plain', { rough: 0.55 }),
  cloth: () => REAL.vm('fabric', { tile: 0.3 }),
  hide: () => REAL.vm('leather', { tile: 0.4 }),
};
const tube = (b, m, x0, x1, y, r0, r1, c, z = 0, seg = 14) => b.cyl(m, (x0 + x1) / 2, y, z, r0, r1, Math.abs(x1 - x0), c, seg, 0, -PI / 2); // prettier-ignore
function turned(b, m, prof, y, c, z = 0, seg = 20) {
  b.geo(
    m,
    new THREE.LatheGeometry(
      prof.map(([x, r]) => V2(Math.max(0.0005, r), x)),
      seg,
    ),
    c,
    0,
    y,
    z,
    0,
    0,
    -PI / 2,
  );
}
function slab(b, m, pts, w, color, z = 0, bevel = 0.007) {
  const s = new THREE.Shape(pts.map(([x, y]) => V2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelSegments: 2, curveSegments: 8 }); // prettier-ignore
  g.translate(0, 0, -(w - bevel * 2) / 2 + z);
  b.geo(m, g, color);
}
/** A shaft that swells a little in the middle, with a wrapped grip. */
function shaft(b, x0, x1, r, c, wrap) {
  const p = [];
  for (let i = 0; i <= 12; i++) p.push([x0 + ((x1 - x0) * i) / 12, r * (0.92 + 0.14 * sin((i / 12) * PI))]);
  turned(b, M.wood(), [[x0, 0], ...p, [x1, 0]], 0, c, 0, 14);
  if (wrap) for (let i = 0; i < 9; i++) turned(b, M.hide(), [[wrap + i * 0.021, r * 0.9], [wrap + i * 0.021 + 0.004, r * 1.2], [wrap + i * 0.021 + 0.017, r * 1.2], [wrap + i * 0.021 + 0.021, r * 0.9]], 0, i % 2 ? '#4a2c18' : '#553420', 0, 12); // prettier-ignore
}
const BUILD = {
  hammer(b) {
    shaft(b, -0.16, 0.92, 0.021, '#8a5a34', -0.1);
    turned(
      b,
      M.iron(),
      [
        [-0.17, 0],
        [-0.17, 0.026],
        [-0.14, 0.028],
        [-0.135, 0],
      ],
      0,
      '#55585e',
    );
    // a forge hammer: a square face, a cross peen, straps down the shaft
    slab(
      b,
      M.iron(),
      [
        [0.8, 0.16],
        [0.84, 0.21],
        [0.94, 0.21],
        [0.98, 0.16],
        [0.98, -0.13],
        [0.8, -0.13],
      ],
      0.16,
      '#5f646c',
      0,
      0.014,
    );
    slab(
      b,
      M.steel(),
      [
        [0.785, -0.12],
        [0.995, -0.12],
        [1.005, -0.2],
        [0.775, -0.2],
      ],
      0.185,
      '#a9afb8',
      0,
      0.012,
    );
    slab(
      b,
      M.steel(),
      [
        [0.84, 0.2],
        [0.94, 0.2],
        [0.9, 0.285],
        [0.88, 0.285],
      ],
      0.13,
      '#9aa0a8',
      0,
      0.008,
    );
    for (const z of [-0.088, 0.088]) {
      b.box(M.brass(), 0.89, 0.02, z, 0.07, 0.16, 0.008, '#cf9b45');
      for (const y of [-0.035, 0.075]) b.ball(M.brass(), 0.89, y, z * 1.05, 0.013, '#e8bd6c', 8);
    }
    for (const y of [-0.017, 0.017]) b.box(M.iron(), 0.67, y * 1.4, 0, 0.26, 0.006, 0.026, '#4b4e54');
    b.ball(REAL.glowMat(1.5), 0.89, -0.207, 0, [0.075, 0.005, 0.06], '#ff7a30', 12); // still hot from the fire
  },
  pan(b) {
    // black iron, a rim, a long handle with a ring
    shaft(b, -0.1, 0.12, 0.018, '#6a4128', 0);
    slab(
      b,
      M.iron(),
      [
        [0.1, 0.014],
        [0.33, 0.02],
        [0.33, -0.02],
        [0.1, -0.014],
      ],
      0.03,
      '#33363b',
    );
    b.geo(
      M.iron(),
      REAL.shape('tb:ring', () => new THREE.TorusGeometry(0.024, 0.005, 8, 18)),
      '#4a4d53',
      -0.125,
      0,
      0,
    );
    const g = REAL.shape('tb:pan', () => new THREE.LatheGeometry([[0.0005, 0], [0.145, 0], [0.165, 0.006], [0.2, 0.058], [0.205, 0.064], [0.198, 0.066], [0.158, 0.014], [0.14, 0.009], [0.0005, 0.009]].map(([x, y]) => V2(x, y)), 36)); // prettier-ignore
    b.geo(M.iron(), g, '#4a4d54', 0.5, -0.03, 0, 0, 0, 0);
    b.geo(
      M.steel(),
      REAL.shape('tb:panface', () => new THREE.CylinderGeometry(0.138, 0.138, 0.003, 30)),
      '#5c6067',
      0.5,
      -0.031,
      0,
    );
    for (const z of [-0.012, 0.012]) b.ball(M.steel(), 0.345, 0.004, z, 0.008, '#9aa0a8', 8);
  },
  harpoon(b) {
    shaft(b, -0.62, 0.92, 0.0185, '#9a7046', -0.09);
    for (let i = 0; i < 7; i++) turned(b, M.cloth(), [[0.62 + i * 0.026, 0.016], [0.626 + i * 0.026, 0.027], [0.64 + i * 0.026, 0.027], [0.646 + i * 0.026, 0.016]], 0, i % 2 ? '#d9c49a' : '#c4ab7c', 0, 12); // prettier-ignore
    turned(
      b,
      M.iron(),
      [
        [0.88, 0.024],
        [0.9, 0.03],
        [1.0, 0.021],
        [1.14, 0.013],
        [1.16, 0],
      ],
      0,
      '#6b7078',
    );
    slab(b, M.steel(), [[1.1, 0.012], [1.03, 0.095], [1.2, 0.05], [1.37, 0], [1.2, -0.05], [1.03, -0.095], [1.1, -0.012]], 0.022, '#c5cbd3', 0, 0.007); // prettier-ignore
    b.geo(
      M.iron(),
      REAL.shape('tb:eye', () => new THREE.TorusGeometry(0.026, 0.006, 8, 18)),
      '#565a61',
      -0.65,
      0,
      0,
    );
    // the line, coiled round the shaft
    for (let i = 0; i < 30; i++) {
      const a = i * 0.62;
      const c = (i + 1) * 0.62;
      b.bar(M.cloth(), [0.36 + i * 0.008, sin(a) * 0.026, cos(a) * 0.026], [0.368 + i * 0.008, sin(c) * 0.026, cos(c) * 0.026], 0.0065, '#e3d3ac', 5); // prettier-ignore
    }
  },
  rake(b) {
    shaft(b, -0.56, 1.08, 0.0185, '#a8804f', -0.09);
    turned(
      b,
      M.iron(),
      [
        [1.0, 0.021],
        [1.02, 0.026],
        [1.12, 0.023],
        [1.15, 0],
      ],
      0,
      '#4d6a4a',
    );
    b.box(M.iron(), 1.15, 0, 0, 0.034, 0.034, 0.46, '#4d6a4a');
    for (let i = 0; i < 9; i++) {
      const z = -0.21 + i * 0.0525;
      b.bar(M.steel(), [1.15, 0, z], [1.19, -0.09, z], 0.0095, '#a9b0a8', 6);
      b.geo(
        M.steel(),
        REAL.shape('tb:tine', () => new THREE.ConeGeometry(0.0095, 0.075, 6)),
        '#c5cbc4',
        1.195,
        -0.125,
        z,
        0,
        0,
        PI - 0.1,
      );
    }
    for (const s of [-1, 1]) b.bar(M.iron(), [1.04, 0, 0], [1.15, 0, s * 0.17], 0.008, '#4d6a4a', 6);
    // a green shoot that has made itself at home on it
    for (let i = 0; i < 24; i++) b.bar(M.plain(), [0.6 + i * 0.015, sin(i * 0.7) * 0.025, cos(i * 0.7) * 0.025], [0.615 + i * 0.015, sin(i * 0.7 + 0.7) * 0.025, cos(i * 0.7 + 0.7) * 0.025], 0.004, '#5f8f42', 5); // prettier-ignore
    for (let i = 0; i < 7; i++) b.ball(M.plain(), 0.62 + i * 0.05, sin(i * 2.3) * 0.045, cos(i * 2.3) * 0.045, [0.022, 0.006, 0.014], i % 2 ? '#7fb04f' : '#5f9a42', 8); // prettier-ignore
  },
  lamp(b) {
    shaft(b, -0.62, 0.98, 0.0175, '#4a4038', -0.09);
    for (const x of [-0.6, 0.2, 0.72]) turned(b, M.brass(), [[x, 0.016], [x + 0.004, 0.025], [x + 0.03, 0.025], [x + 0.034, 0.016]], 0, '#d9a441'); // prettier-ignore
    turned(
      b,
      M.brass(),
      [
        [0.96, 0.018],
        [1.0, 0.03],
        [1.02, 0.07],
        [1.04, 0.075],
        [1.05, 0],
      ],
      0,
      '#d9a441',
    );
    // four panes in a brass frame, a roof, a flame inside
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + PI / 4;
      const c = a + PI / 2;
      b.bar(
        M.brass(),
        [1.04, sin(a) * 0.07, cos(a) * 0.07],
        [1.25, sin(a) * 0.1, cos(a) * 0.1],
        0.0075,
        '#c9953c',
        6,
      );
      b.bar(
        M.brass(),
        [1.25, sin(a) * 0.1, cos(a) * 0.1],
        [1.25, sin(c) * 0.1, cos(c) * 0.1],
        0.008,
        '#c9953c',
        6,
      );
    }
    turned(b, M.brass(), [[1.25, 0.11], [1.262, 0.112], [1.33, 0.034], [1.345, 0.04], [1.36, 0.03], [1.385, 0.012], [1.39, 0]], 0, '#b98632', 0, 16); // prettier-ignore
    b.ball(REAL.glowMat(3), 1.13, 0, 0, [0.062, 0.03, 0.03], '#ffb24a', 12);
    b.ball(REAL.glowMat(1.1), 1.145, 0, 0, [0.088, 0.066, 0.066], '#ff9a3a', 12);
  },
  satchel(b) {
    // the strap in the fist, the bag at the end of it
    for (const z of [-0.055, 0.055]) {
      b.bar(M.hide(), [-0.04, 0, z * 0.2], [0.2, 0.012, z * 0.7], 0.012, '#6b4022', 6);
      b.bar(M.hide(), [0.2, 0.012, z * 0.7], [0.42, 0.06, z * 1.7], 0.012, '#6b4022', 6);
    }
    b.ball(M.hide(), -0.05, 0, 0, 0.026, '#6b4022', 10);
    slab(b, M.hide(), [[0.4, 0.17], [0.62, 0.17], [0.74, 0.15], [0.77, 0.1], [0.77, -0.13], [0.72, -0.18], [0.44, -0.18], [0.4, -0.13]], 0.17, '#9a5f30', 0, 0.02); // prettier-ignore
    slab(
      b,
      M.hide(),
      [
        [0.385, 0.175],
        [0.64, 0.175],
        [0.66, 0.1],
        [0.66, -0.1],
        [0.62, -0.185],
        [0.385, -0.185],
      ],
      0.19,
      '#84491f',
      0,
      0.012,
    );
    for (const y of [-0.09, 0.09]) {
      b.box(M.hide(), 0.6, y, 0, 0.2, 0.026, 0.2, '#5a3115');
      b.box(M.brass(), 0.67, y, 0.1, 0.034, 0.04, 0.012, '#e0b559');
    }
    // letters looking out
    b.box(M.plain(), 0.76, 0.02, 0.02, 0.07, 0.13, 0.012, '#f4ecd8');
    b.box(M.plain(), 0.77, -0.05, -0.02, 0.07, 0.11, 0.01, '#e8dcc0');
    b.ball(M.plain(), 0.62, 0, 0.1, [0.024, 0.024, 0.006], '#c23a2c', 14);
  },
  mallet(b) {
    shaft(b, -0.16, 0.9, 0.021, '#b98850', -0.1);
    // a joiner's beech mallet, iron rings on both ends
    turned(
      b,
      M.wood(),
      [
        [-0.17, 0],
        [-0.17, 0.018],
        [-0.15, 0.027],
        [-0.12, 0.02],
      ],
      0,
      '#8a5f36',
    );
    b.cyl(M.wood(), 0.9, 0, 0, 0.125, 0.125, 0.4, '#d3a469', 26);
    for (const y of [-0.17, 0.17]) b.cyl(M.iron(), 0.9, y, 0, 0.131, 0.131, 0.034, '#50545b', 26);
    for (const y of [-0.203, 0.203]) {
      b.cyl(M.wood(), 0.9, y, 0, 0.116, 0.116, 0.008, '#e6bf86', 24);
      for (const r of [0.05, 0.085]) b.geo(M.wood(), REAL.shape('tb:grain' + r, () => new THREE.TorusGeometry(r, 0.0025, 4, 30)), '#a9793f', 0.9, y * 1.02, 0, 0, PI / 2); // prettier-ignore
    }
    b.box(M.wood(), 1.03, 0, 0, 0.02, 0.05, 0.03, '#7a5230');
  },
  needle(b) {
    // a needle as long as a sword, thread in its eye, a thimble for a guard
    turned(
      b,
      M.brass(),
      [
        [-0.12, 0],
        [-0.12, 0.012],
        [-0.1, 0.019],
        [-0.06, 0.017],
        [0.02, 0.0155],
        [0.05, 0.017],
      ],
      0,
      '#c9953c',
    );
    const th = [];
    for (let i = 0; i <= 8; i++) th.push([0.045 + i * 0.012, 0.03 + 0.024 * cos((i / 8) * PI * 0.5) ** 0.7]);
    turned(b, M.steel(), [[0.04, 0.02], ...th, [0.142, 0]], 0, '#c9ced6', 0, 26);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 14; i++) { const a = (i + r * 0.5) * 0.449; b.ball(M.iron(), 0.06 + r * 0.018, sin(a) * (0.053 - r * 0.004), cos(a) * (0.053 - r * 0.004), 0.0042, '#7f858e', 6); } // prettier-ignore
    turned(
      b,
      M.steel(),
      [
        [0.12, 0.0135],
        [0.3, 0.014],
        [0.9, 0.011],
        [1.24, 0.006],
        [1.36, 0],
      ],
      0,
      '#dfe4ea',
      0,
      14,
    );
    b.geo(
      M.steel(),
      REAL.shape('tb:nib', () => new THREE.TorusGeometry(0.018, 0.0055, 8, 22)),
      '#dfe4ea',
      0.2,
      0,
      0,
      0,
      0,
      0,
      V3(3, 1, 1),
    );
    const way = [[0.2, 0, 0], [0.12, 0.05, 0.05], [0.02, 0.05, 0.07], [-0.1, -0.03, 0.06], [-0.18, -0.14, 0.03], [-0.3, -0.2, 0.02], [-0.42, -0.16, 0.04], [-0.5, -0.22, 0.05]]; // prettier-ignore
    const c = new THREE.CatmullRomCurve3(way.map((p) => V3(...p)));
    b.geo(M.cloth(), new THREE.TubeGeometry(c, 40, 0.0055, 6), '#c8325f');
  },
};
const cache = new Map();
const built = (k, fn) => {
  if (!cache.has(k)) {
    const b = new REAL.Batch();
    fn(b);
    cache.set(k, b.build());
  }
  const g = cache.get(k).clone();
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !o.material.userData.noShadow;
    o.frustumCulled = false;
  });
  return g;
};
export const toolMesh = (id) => built(id, BUILD[id]);

const SHOTS = {
  pancake(b) {
    b.geo(M.plain(), REAL.shape('tb:cake', () => new THREE.LatheGeometry([[0.0005, -0.02], [0.24, -0.022], [0.275, -0.005], [0.27, 0.014], [0.24, 0.024], [0.0005, 0.022]].map(([x, y]) => V2(x, y)), 30)), '#d99a4a'); // prettier-ignore
    b.cyl(M.plain(), 0, 0.024, 0, 0.215, 0.2, 0.008, '#b8712c', 26);
    b.box(M.plain(), 0.02, 0.045, 0.01, 0.09, 0.035, 0.09, '#ffe38a');
  },
  hook(b) {
    const c = new THREE.CatmullRomCurve3([V3(-0.3, 0, 0), V3(0, 0, 0), V3(0.17, -0.02, 0), V3(0.24, -0.12, 0), V3(0.15, -0.22, 0), V3(0.04, -0.18, 0), V3(0.03, -0.1, 0)]); // prettier-ignore
    b.geo(M.steel(), new THREE.TubeGeometry(c, 30, 0.017, 8), '#c5cbd3');
    b.geo(M.steel(), new THREE.ConeGeometry(0.035, 0.09, 8), '#dfe4ea', 0.035, -0.075, 0, 0, 0, 0.3);
    b.geo(
      M.iron(),
      REAL.shape('tb:eye2', () => new THREE.TorusGeometry(0.035, 0.011, 8, 18)),
      '#7a8088',
      -0.33,
      0,
      0,
    );
  },
  parcel(b) {
    b.box(M.plain(), 0, 0, 0, 0.46, 0.34, 0.36, '#c79a62');
    b.box(M.plain(), 0, 0, 0, 0.47, 0.35, 0.05, '#f1e6cc');
    b.box(M.plain(), 0, 0, 0, 0.05, 0.35, 0.37, '#f1e6cc');
    b.box(M.plain(), 0.13, 0.08, 0.182, 0.11, 0.08, 0.004, '#c23a2c');
    for (const s of [-1, 1]) b.ball(M.cloth(), s * 0.05, 0.195, 0, [0.055, 0.025, 0.03], '#f1e6cc', 10);
  },
  saw(b) {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * PI * 2;
      pts.push([cos(a) * 0.32, sin(a) * 0.32], [cos(a + 0.17) * 0.385, sin(a + 0.17) * 0.385]);
    }
    slab(b, M.steel(), pts, 0.02, '#c5cbd3', 0, 0.004);
    b.cyl(M.iron(), 0, 0, 0, 0.09, 0.09, 0.034, '#555a62', 20, PI / 2);
    b.cyl(M.brass(), 0, 0, 0, 0.035, 0.035, 0.044, '#d9a441', 14, PI / 2);
    for (let i = 0; i < 5; i++)
      b.cyl(
        M.plain(),
        cos(i * 1.257) * 0.19,
        sin(i * 1.257) * 0.19,
        0,
        0.026,
        0.026,
        0.022,
        '#3a3e45',
        12,
        PI / 2,
      );
  },
  button(b) {
    b.geo(M.plain(), REAL.shape('tb:button', () => new THREE.LatheGeometry([[0.0005, -0.02], [0.14, -0.02], [0.175, 0], [0.165, 0.026], [0.14, 0.026], [0.125, 0.012], [0.0005, 0.012]].map(([x, y]) => V2(x, y)), 28)), '#f0e2c8', 0, 0, 0, 0, PI / 2); // prettier-ignore
    for (let i = 0; i < 4; i++)
      b.cyl(
        M.plain(),
        cos(i * 1.571 + 0.78) * 0.05,
        sin(i * 1.571 + 0.78) * 0.05,
        0.005,
        0.017,
        0.017,
        0.034,
        '#5a2036',
        10,
        PI / 2,
      );
    b.bar(M.cloth(), [-0.035, -0.035, 0.02], [0.035, 0.035, 0.02], 0.008, '#c8325f', 5);
    b.bar(M.cloth(), [0.035, -0.035, 0.02], [-0.035, 0.035, 0.02], 0.008, '#c8325f', 5);
  },
};
/** What is thrown; null for those that are only fire or thorns (fx.js draws them). */
export const shotMesh = (kind) => (SHOTS[kind] ? built('shot:' + kind, SHOTS[kind]) : null);

/** The master's stamp: a brass seal with a turned handle. */
export const stampMesh = () =>
  built('stamp', (b) => {
    const up = (prof, m, c) =>
      b.geo(
        m,
        new THREE.LatheGeometry(
          prof.map(([r, y]) => V2(Math.max(0.0005, r), y)),
          26,
        ),
        c,
      );
    up([[0, 0], [0.17, 0], [0.185, 0.02], [0.185, 0.06], [0.16, 0.085], [0.07, 0.1], [0.05, 0.13], [0, 0.13]], M.brass(), '#e8b04a'); // prettier-ignore
    up([[0, 0.12], [0.045, 0.12], [0.036, 0.17], [0.06, 0.24], [0.085, 0.31], [0.08, 0.38], [0.045, 0.43], [0, 0.44]], M.wood(), '#a5432c'); // prettier-ignore
    up(
      [
        [0.04, 0.12],
        [0.056, 0.125],
        [0.056, 0.145],
        [0.04, 0.15],
      ],
      M.brass(),
      '#ffd98a',
    );
    for (let i = 0; i < 24; i++)
      b.ball(M.brass(), cos(i * 0.2618) * 0.187, 0.04, sin(i * 0.2618) * 0.187, 0.011, '#ffd98a', 6);
  });
