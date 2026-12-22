// The people of Rail Rush (bodies from human.js): the four runners with their packs, the railway guard who gives chase,
// everything a runner can do (sprint, leap, roll, ride a board, fly, trip, get caught), and what they ride and wear.
import { ROLL_DUR, JUMP_VEL } from './data.js';

const PI = Math.PI;
const { kit, KIND } = HUMAN;
const { TM, SPH, CAPG, TOR, DOME } = kit;
const { vm } = REAL;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ease = (t) => t * t * (3 - 2 * t);

/* ---------------- what they wear ---------------- */
const soft = (n = 5) =>
  kit.geo(`rr:pad${n}`, () =>
    kit.loft(
      [
        [1, 0.82, 0.8, 0.8],
        [0.82, 1, 1, 1],
        [-0.82, 1, 1, 1],
        [-1, 0.82, 0.8, 0.8],
      ],
      { sub: 1, n: 16, p: n },
    ),
  );
/** Straps: over each shoulder, down the chest, back under the arm. */
const straps = (add, k, color) => {
  for (const s of [-1, 1]) {
    const way = [
      [0.4, 158, 0.012],
      [0.49, 148],
      [0.545, 120],
      [0.553, 90],
      [0.54, 58],
      [0.47, 32],
      [0.36, 25],
      [0.26, 27],
      [0.2, 42],
      [0.165, 76],
      [0.14, 132],
      [0.13, 158, 0.012],
    ];
    const g = k.band(
      way.map(([y, a, e = 0]) => [y, a * s, e]),
      0.0215,
      0.007,
    );
    if (s < 0) (g.index.array.reverse(), g.computeVertexNormals());
    add('spine', g, color, TM(), KIND.leather);
    const [x, y, z] = k.onTorso(0.3, s * 0.52, k.loose + 0.014);
    add('spine', soft(7), 0x1b1c1e, TM(x, y, z, 0, s * 0.45, 0, [0.026, 0.012, 0.006]), KIND.leather); // the buckle
  }
};
/** A backpack: main bag, front pocket, lid, side bottle, straps over both shoulders. */
const pack = (V) => (add, k) => {
  const S = kit.shade;
  add('spine', soft(4), V.col, TM(0, 0.31, -0.205, -0.06, 0, 0, [0.14, 0.205, 0.085]));
  add('spine', soft(4), S(V.col, 0.82), TM(0, 0.235, -0.292, -0.02, 0, 0, [0.105, 0.095, 0.032]));
  add('spine', soft(5), V.trim, TM(0, 0.487, -0.2, -0.22, 0, 0, [0.136, 0.03, 0.09]));
  add('spine', CAPG(0.0035, 0.17), 0x8d9193, TM(-0.085, 0.325, -0.3245, 0, 0, PI / 2), KIND.metal); // zip
  add('spine', CAPG(0.0035, 0.23), 0x8d9193, TM(-0.115, 0.435, -0.2905, 0, 0, PI / 2), KIND.metal);
  add('spine', TOR(0.03, 0.007), S(V.col, 0.7), TM(0, 0.53, -0.15, 0, 0, 0)); // the loop to hang it by
  if (V.bottle) {
    add('spine', CAPG(0.033, 0.11), V.bottle, TM(0.158, 0.2, -0.2), KIND.metal);
    add('spine', CAPG(0.02, 0.02), 0x1a1b1d, TM(0.158, 0.297, -0.2), KIND.leather);
  }
  add('spine', soft(6), 0xdfe3e2, TM(0, 0.17, -0.326, 0, 0, 0, [0.07, 0.009, 0.004]), KIND.metal); // reflective strip
  straps(add, k, S(V.col, 0.62));
};
const wires = (add) => {
  // earphones round the neck
  add(
    'spine',
    TOR(0.076, 0.009, PI * 1.35),
    0x16171a,
    TM(0, 0.545, 0.012, PI / 2 + 0.35, 0, -PI * 0.175),
    KIND.leather,
  );
  for (const s of [-1, 1])
    add(
      'spine',
      SPH(1),
      0x24262a,
      TM(s * 0.07, 0.527, 0.06, 0.3, s * 0.7, 0, [0.017, 0.034, 0.034]),
      KIND.leather,
    );
};
const LOOKS = {
  kai: {
    look: {
      body: 'm',
      skin: 1,
      hair: 'curly',
      hairCol: 1,
      top: 'hoodie',
      topCol: 0xa83a35,
      bottom: 'jeans',
      botCol: 0x27395c,
      shoes: 'sneakers',
      shoeCol: 0xf0ede4,
      hat: 'cap',
      hatCol: 0x20252c,
      gear: (add, k) => {
        pack({ col: 0x262b31, trim: 0x2f6f7a, bottle: 0x9aa4a8 })(add, k);
        wires(add);
      },
    },
  },
  nova: {
    look: {
      body: 'f',
      skin: 0,
      hair: 'ponytail',
      hairCol: 0,
      top: 'jacket',
      shut: true,
      topCol: 0x23262b,
      bottom: 'trousers',
      botCol: 0x17191d,
      shoes: 'sneakers',
      shoeCol: 0x2f8f8a,
      gear: (add, k) => {
        pack({ col: 0x3a3f46, trim: 0x8f2f3a })(add, k);
        for (const s of ['L', 'R']) {
          add(
            'fore' + s,
            kit.geo('rr:cuff', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, true)),
            0xe2e6e6,
            TM(0, -0.12, 0, 0, 0, 0, [0.045, 0.02, 0.045]),
            KIND.metal,
          );
          add(
            'shin' + s,
            kit.geo('rr:cuff', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, true)),
            0xe2e6e6,
            TM(0, -0.2, -0.008, 0, 0, 0, [0.062, 0.022, 0.068]),
            KIND.metal,
          );
        }
        // a running mask pulled down round the neck
        add('spine', TOR(0.062, 0.022), 0x8f2f3a, TM(0, 0.545, 0.012, PI / 2 + 0.22, 0, 0, [1.05, 1.15, 1]));
      },
    },
  },
  blaze: {
    look: {
      body: 'm',
      skin: 3,
      hair: 'mohawk',
      hairCol: 11,
      beard: 'goatee',
      top: 'jacket',
      topCol: 0x231c1a,
      bottom: 'jeans',
      botCol: 0x33363c,
      shoes: 'boots',
      shoeCol: 0x201a17,
      jewel: 'chain',
      gear: (add, k) => {
        // studs along the shoulders, patches, a chain from belt to pocket, a slim courier bag on the back
        for (const s of [-1, 1])
          for (let i = 0; i < 5; i++)
            add(
              'spine',
              SPH(0),
              0xc9ccce,
              TM(s * (0.075 + i * 0.024), 0.538 - i * 0.012, -0.045, 0, 0, 0, 0.0075),
              KIND.metal,
            );
        add('spine', soft(5), 0x8a6a2c, TM(0, 0.36, -0.172, -0.08, 0, 0, [0.075, 0.055, 0.006]));
        add('spine', soft(5), 0xa12a22, TM(0, 0.25, -0.176, 0, 0, 0, [0.1, 0.022, 0.006]));
        for (let i = 0; i < 9; i++) {
          const t = i / 8;
          add(
            'thighR',
            TOR(0.0085, 0.0028),
            0xc9ccce,
            TM(-0.095, -0.03 - Math.sin(t * PI) * 0.09, 0.06 - t * 0.12, i % 2 ? 0.9 : -0.4, i, 0),
            KIND.metal,
          );
        }
        const [x, y, z] = k.front(0.42, 0.07);
        add('spine', soft(6), 0xd8d2c0, TM(x, y, z + 0.004, 0.05, 0.3, 0, [0.016, 0.016, 0.004]), KIND.metal);
      },
    },
  },
  bolt: {
    look: {
      body: 'm',
      skin: 2,
      hair: 'bald',
      top: 'jacket',
      shut: true,
      topCol: 0xd9dcdc,
      bottom: 'cargo',
      botCol: 0x3a4048,
      shoes: 'boots',
      shoeCol: 0x24272b,
      gear: (add, k) => {
        // a full-face helmet: shell, chin bar, dark visor, a vent and the strip round it
        const w = 0xe4e6e5;
        const shell = kit.geo('rr:helmet', () =>
          kit.loft(
            [
              [0.196, 0.02, 0.02, 0.02],
              [0.184, 0.075, 0.075, 0.085],
              [0.14, 0.126, 0.132, 0.145],
              [0.07, 0.149, 0.16, 0.17],
              [0, 0.154, 0.17, 0.176],
              [-0.05, 0.15, 0.178, 0.17],
              [-0.095, 0.141, 0.186, 0.152],
              [-0.135, 0.127, 0.176, 0.13],
              [-0.152, 0.112, 0.158, 0.112],
            ],
            { n: 30, sub: 3 },
          ),
        );
        // the opening for the face: a wrap of dark glass standing just proud of the shell
        const glass = kit.geo('rr:visor', () =>
          kit.loft(
            [
              [0.094, 0.13, 0.146, 0.05],
              [0.088, 0.146, 0.158, 0.05],
              [0.03, 0.158, 0.172, 0.05],
              [-0.03, 0.157, 0.18, 0.05],
              [-0.037, 0.144, 0.17, 0.05],
            ],
            { n: 30, sub: 3 },
          ),
        );
        add('head', shell, w, TM(0, 0.01, 0), KIND.eye);
        add('head', glass, 0x0d1113, TM(0, 0.01, 0), KIND.eye);
        add(
          'head',
          TOR(0.171, 0.011, PI * 0.8),
          0xc4511f,
          TM(0, 0.012, 0, 0, PI / 2, 0, [1, 1.07, 1.7]),
          KIND.eye,
        );
        add('head', soft(6), 0x23292e, TM(0, -0.09, 0.186, 0.12, 0, 0, [0.04, 0.012, 0.006]), KIND.leather);
        for (const s of [-1, 1])
          add(
            'head',
            SPH(1),
            0x2b3034,
            TM(s * 0.153, 0.03, 0.01, 0, 0, 0, [0.012, 0.026, 0.026]),
            KIND.leather,
          );
        // a hard case on the back with the lightning of the firm on it, armour at the joints
        add('spine', soft(7), 0x2b3138, TM(0, 0.31, -0.22, -0.05, 0, 0, [0.16, 0.2, 0.09]), KIND.leather);
        add('spine', soft(7), 0x2a6f8f, TM(0, 0.31, -0.313, -0.05, 0, 0, [0.135, 0.17, 0.006]), KIND.metal);
        add(
          'spine',
          soft(7),
          0xe9ebea,
          TM(0.012, 0.35, -0.322, -0.05, 0, -0.45, [0.018, 0.06, 0.004]),
          KIND.metal,
        );
        add(
          'spine',
          soft(7),
          0xe9ebea,
          TM(-0.012, 0.27, -0.318, -0.05, 0, -0.45, [0.018, 0.06, 0.004]),
          KIND.metal,
        );
        straps(add, k, 0x24282d);
        for (const s of ['L', 'R']) {
          add('shin' + s, SPH(1), 0x2a2f35, TM(0, -0.015, 0.05, 0, 0, 0, [0.056, 0.08, 0.034]), KIND.leather);
          add(
            'fore' + s,
            SPH(1),
            0x2a2f35,
            TM(0, -0.005, -0.036, 0, 0, 0, [0.043, 0.056, 0.024]),
            KIND.leather,
          );
        }
        add(
          'spine',
          kit.geo(`rr:band${k.fem}`, () => kit.torso(k.D, k.fem, k.loose + 0.016, 0.2, 0.235, { rows: 3 })),
          0x2a6f8f,
          TM(),
        );
        void DOME;
      },
    },
  },
};
const GUARD = {
  body: 'm',
  skin: 2,
  hair: 'short',
  hairCol: 0,
  beard: 'mustache',
  top: 'jacket',
  shut: true,
  topCol: 0x1e2a3a,
  bottom: 'trousers',
  botCol: 0x1a2230,
  shoes: 'boots',
  shoeCol: 0x15161a,
  hat: 'cap',
  hatCol: 0x1b2533,
  gear: (add, k) => {
    // an orange vest with silver bands, a belt with torch and radio, the badge
    const shell = (d, y0, y1, c, kind) =>
      add(
        'spine',
        kit.geo(`rr:vest${d}${y0}`, () => kit.torso(k.D, k.fem, k.loose + d, y0, y1, { rows: 6 })),
        c,
        TM(),
        kind,
      );
    shell(0.014, 0.03, 0.47, 0xd9601c);
    shell(0.019, 0.12, 0.16, 0xdfe4e4, KIND.metal);
    shell(0.0191, 0.25, 0.29, 0xdfe4e4, KIND.metal);
    for (const s of [-1, 1]) {
      const g = k.band(
        [
          [0.44, 32],
          [0.5, 42],
          [0.55, 70],
          [0.558, 95],
          [0.545, 125],
          [0.44, 148],
        ].map(([y, a]) => [y, a * s]),
        0.036,
        0.006,
        0.012,
      );
      if (s < 0) (g.index.array.reverse(), g.computeVertexNormals());
      add('spine', g, 0xd9601c, TM());
    }
    shell(0.022, 0.0, 0.035, 0x17181b, KIND.leather);
    add('spine', soft(7), 0x121316, TM(0.15, 0.06, 0.05, 0, 0, 0, [0.02, 0.05, 0.022]), KIND.leather);
    add('spine', CAPG(0.004, 0.09), 0x121316, TM(0.158, 0.15, 0.05), KIND.leather);
    add('spine', CAPG(0.016, 0.12), 0x1b1c1f, TM(-0.15, 0.02, 0.05, 0, 0, 0), KIND.metal);
    add('head', soft(6), 0xc9a95a, TM(0, 0.1, 0.142, -0.25, 0, 0, [0.022, 0.02, 0.006]), KIND.metal);
  },
};

/* ---------------- poses ---------------- */
// a leg is [forward (−) or back (+), out, knee], an arm [forward (−) or back, out, elbow (−), twist];
// S the spine [lean, turn, tip], H the head [nod, turn], y how far the hips drop, T the whole body's tilt
const POSES = {
  tuck: {
    LL: [-2.15, 0.12, 2.35],
    LR: [-2.05, -0.12, 2.3],
    AL: [-1.15, 0.32, -1.35],
    AR: [-1.15, -0.32, -1.35],
    S: [0.95, 0, 0],
    H: [0.75, 0],
    y: -0.5,
    T: 0,
  },
  leap: {
    LL: [-1.35, 0.05, 1.15],
    LR: [0.62, -0.06, 0.75],
    AL: [0.75, 0.32, -1.1],
    AR: [-1.35, -0.28, -0.9],
    S: [0.24, 0.16, 0],
    H: [-0.12, 0],
    y: 0,
    T: 0,
  },
  apex: {
    LL: [-1.5, 0.12, 1.75],
    LR: [-0.75, -0.14, 1.65],
    AL: [-0.35, 0.85, -0.6],
    AR: [-0.55, -0.85, -0.6],
    S: [0.34, 0, 0],
    H: [0.05, 0],
    y: 0,
    T: 0,
  },
  land: {
    LL: [-0.75, 0.08, 0.6],
    LR: [-0.2, -0.1, 0.75],
    AL: [0.15, 0.95, -0.55],
    AR: [0.05, -0.95, -0.55],
    S: [0.2, 0, 0],
    H: [0.22, 0],
    y: 0,
    T: 0,
  },
  ride: {
    LL: [-0.42, 0.34, 0.72],
    LR: [-0.34, -0.38, 0.66],
    AL: [-0.35, 1.0, -0.6],
    AR: [-0.1, -1.0, -0.7],
    S: [0.3, 0.42, 0],
    H: [-0.08, 0.68],
    y: -0.13,
    T: 0,
  },
  fly: {
    LL: [0.3, 0.06, 0.5],
    LR: [0.12, -0.08, 0.3],
    AL: [-0.25, 0.42, -1.15],
    AR: [-0.25, -0.42, -1.15],
    S: [0.1, 0, 0],
    H: [-0.42, 0],
    y: 0,
    T: 0.42,
  },
  trip: {
    LL: [-0.9, 0.1, 1.3],
    LR: [0.55, -0.1, 0.45],
    AL: [-1.5, 0.75, -0.35],
    AR: [-1.15, -0.95, -0.4],
    S: [0.62, 0, 0.12],
    H: [-0.3, 0],
    y: -0.08,
    T: 0,
  },
};
/** Moves a body towards a pose; k: how much of the way this time. */
function pose(P, p, k) {
  const to = (o, a, v) => (o.rotation[a] += (v - o.rotation[a]) * k);
  for (const [g, v] of [
    [P.legL, p.LL],
    [P.legR, p.LR],
  ]) {
    to(g.g, 'x', v[0]);
    to(g.g, 'z', v[1]);
    to(g.knee, 'x', v[2]);
  }
  for (const [g, v] of [
    [P.armL, p.AL],
    [P.armR, p.AR],
  ]) {
    to(g.g, 'x', v[0]);
    to(g.g, 'z', v[1]);
    to(g.g, 'y', v[3] || 0);
    to(g.elbow, 'x', v[2]);
  }
  to(P.spine, 'x', p.S[0]);
  to(P.spine, 'y', p.S[1]);
  to(P.spine, 'z', p.S[2]);
  to(P.head, 'x', p.H[0]);
  to(P.head, 'y', p.H[1]);
  to(P.hips, 'y', 0);
  to(P.hips, 'z', 0);
  to(P.body, 'x', p.T);
  P.body.position.y += (p.y - P.body.position.y) * k;
  P.body.position.x += -P.body.position.x * k;
  P.gw = 0; // the next stride starts gently
}

/* ---------------- what they ride and wear ---------------- */
const once = new Map();
const keep = (k, f) => {
  if (!once.has(k)) once.set(k, f());
  return once.get(k);
};
/** A soft round glow lying flat (under a board, in front of a lamp). */
export const glowDisc = (color, k = 1) => {
  const map = keep('disc', () =>
    REAL.canvas(128, 128, (g, W) => {
      const l = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      l.addColorStop(0, 'rgba(255,255,255,1)');
      l.addColorStop(0.3, 'rgba(255,255,255,.42)');
      l.addColorStop(0.65, 'rgba(255,255,255,.1)');
      l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l;
      g.fillRect(0, 0, W, W);
    }),
  );
  const m = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  m.color.copy(REAL.C(color, k));
  return m;
};

/** A hoverboard: a carbon deck with grip on top, two fans let into it, light strips round the rim. */
export function hoverboard(b, trim, strip) {
  const outline = [];
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    outline.push([Math.sign(c) * Math.abs(c) ** 0.42 * 0.235, Math.sign(s) * Math.abs(s) ** 0.62 * 0.76]);
  }
  const lift = (z) => 0.05 * Math.max(0, Math.abs(z) - 0.42) ** 1.4 * 5.2; // the nose and tail kick up
  const D = vm('fabric', { rough: 0.32, metal: 0.25, local: true });
  const G = vm('plain', { rough: 0.97 });
  const S = vm('steel', { rough: 0.28, metal: 0.9 });
  const rows = [
    [0.86, -0.075],
    [1, -0.045],
    [1, -0.012],
    [0.96, 0],
  ];
  for (let i = 0; i < n; i++) {
    const [p, q] = [outline[i], outline[(i + 1) % n]];
    for (let r = 0; r < rows.length - 1; r++) {
      const [a, c] = [rows[r], rows[r + 1]];
      const v = (o, w) => [o[0] * w[0], w[1] + lift(o[1]), o[1] * w[0]];
      b.quad(r === 1 ? strip : D, v(q, a), v(p, a), v(p, c), v(q, c), r === 1 ? trim : '#1d2024');
    }
    const c = (o, y, k) => [o[0] * k, y + lift(o[1] * k), o[1] * k];
    b.quad(G, c(p, 0, 0.96), c(q, 0, 0.96), c(q, 0.001, 0.35), c(p, 0.001, 0.35), '#2a2b2c');
    b.quad(D, c(q, -0.075, 0.86), c(p, -0.075, 0.86), c(p, -0.076, 0.3), c(q, -0.076, 0.3), '#15171a');
  }
  b.box(G, 0, -0.002, 0, 0.19, 0.008, 0.56, '#2a2b2c');
  // fans: a steel ring, blades, the guard over them, on both faces
  for (const z of [-0.36, 0.36]) {
    for (const y of [0.008, -0.08]) {
      b.geo(
        S,
        keep('ring', () => new THREE.TorusGeometry(0.125, 0.014, 8, 26).rotateX(PI / 2)),
        '#b9bdbf',
        0,
        y,
        z,
      );
      b.cyl(G, 0, y - 0.004, z, 0.118, 0.118, 0.006, '#0b0c0d', 20);
      for (let i = 0; i < 7; i++)
        b.geo(
          S,
          keep('fan', () => new THREE.BoxGeometry(0.1, 0.004, 0.034).rotateX(0.4).translate(0.062, 0, 0)),
          '#6d7275',
          0,
          y + 0.004,
          z,
          (i / 7) * PI * 2,
        );
      b.cyl(S, 0, y + 0.004, z, 0.026, 0.03, 0.016, '#c9cdcf', 12);
    }
  }
  for (const s of [-1, 1]) b.box(strip, s * 0.06, 0.006, 0, 0.012, 0.006, 0.3, trim);
  // foot straps
  for (const z of [-0.17, 0.17])
    b.geo(
      G,
      keep('strap', () => new THREE.TorusGeometry(0.09, 0.012, 6, 14, PI).scale(1, 0.6, 2.2)),
      '#1a1b1d',
      0,
      0.0,
      z,
    );
}
/** A jetpack: two small turbines on a frame, with intakes, nozzles, pipes and a harness plate. Back towards -z. */
export function jetpack(b) {
  const S = vm('steel', { rough: 0.26, metal: 0.92 });
  const P = vm('paint', { rough: 0.36, metal: 0.15 });
  const D = vm('plain', { rough: 0.7 });
  b.box(P, 0, 0.02, -0.03, 0.26, 0.4, 0.07, '#30363c');
  b.box(D, 0, 0.02, 0.02, 0.22, 0.36, 0.04, '#17181a');
  b.box(P, 0, 0.06, -0.09, 0.09, 0.26, 0.08, '#b5472a');
  b.cyl(S, 0, 0.23, -0.09, 0.034, 0.034, 0.05, '#c9cdcf', 14);
  for (const s of [-1, 1]) {
    const x = s * 0.15;
    b.geo(
      S,
      keep(
        'turbine',
        () =>
          new THREE.LatheGeometry(
            [
              [0.052, -0.33],
              [0.066, -0.31],
              [0.074, -0.24],
              [0.088, -0.18],
              [0.092, -0.05],
              [0.092, 0.12],
              [0.1, 0.15],
              [0.1, 0.17],
              [0.088, 0.19],
              [0.078, 0.18],
              [0.07, 0.1],
              [0.001, 0.09],
            ].map(([r, y]) => new THREE.Vector2(r, y)),
            24,
          ),
      ),
      '#c3c8ca',
      x,
      0,
      -0.1,
    );
    b.geo(
      S,
      keep('spike', () => new THREE.ConeGeometry(0.034, 0.11, 14)),
      '#7d8285',
      x,
      0.15,
      -0.1,
    );
    for (let i = 0; i < 8; i++)
      b.geo(
        D,
        keep('vane', () => new THREE.BoxGeometry(0.05, 0.004, 0.02).rotateX(0.7).translate(0.048, 0, 0)),
        '#33373a',
        x,
        0.115,
        -0.1,
        (i / 8) * PI * 2,
      );
    b.cyl(P, x, 0.03, -0.1, 0.0945, 0.0945, 0.05, '#b5472a', 22);
    b.cyl(vm('rust', { rough: 0.6, metal: 0.5 }), x, -0.28, -0.1, 0.07, 0.075, 0.08, '#8a6a55', 18);
    b.cyl(D, x, -0.325, -0.1, 0.05, 0.05, 0.01, '#0a0a0a', 16);
    b.bar(S, [s * 0.05, -0.1, -0.12], [s * 0.1, -0.16, -0.15], 0.009, '#a7acae');
    b.bar(S, [s * 0.05, 0.14, -0.13], [s * 0.1, 0.05, -0.16], 0.009, '#a7acae');
    // arms with the hand grips
    b.bar(S, [s * 0.13, -0.12, 0], [s * 0.27, -0.13, 0.26], 0.012, '#8b9092');
    b.cyl(D, s * 0.27, -0.09, 0.27, 0.017, 0.017, 0.11, '#141517', 10);
  }
}
// a jet: a short blue-white core inside a longer, thinner cone that fades away (colours are added to what is behind)
const flameGeo = () =>
  keep('flame', () => {
    const cone = (len, wide, col) => {
      const g = new THREE.LatheGeometry(
        [0, 0.06, 0.2, 0.4, 0.62, 0.82, 1].map(
          (t) =>
            new THREE.Vector2(
              Math.max(0.001, wide * Math.sin(Math.min(1, t * 3 + 0.35) * 1.57) * (1 - t ** 1.7)),
              -t * len,
            ),
        ),
        16,
      );
      const p = g.attributes.position;
      const c = [];
      for (let i = 0; i < p.count; i++) c.push(...col(-p.getY(i) / len));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      return g;
    };
    // both in one piece
    const parts = [
      cone(0.34, 0.036, (t) => [0.75 * (1 - t), 0.85 * (1 - t), 1.1 * (1 - t)]),
      cone(0.62, 0.052, (t) => [0.5 * (1 - t) ** 1.2, 0.22 * (1 - t) ** 1.8, 0.2 * (1 - t) ** 4]),
    ];
    const g = new THREE.BufferGeometry();
    const n = parts[0].attributes.position.count;
    for (const k of ['position', 'color'])
      g.setAttribute(
        k,
        new THREE.Float32BufferAttribute(
          parts.flatMap((q) => [...q.attributes[k].array]),
          3,
        ),
      );
    g.setIndex(parts.flatMap((q, j) => [...q.index.array].map((i) => i + j * n)));
    return g;
  });

/* ---------------- a runner ---------------- */
export function createRunner(id, board) {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  const spin = new THREE.Group(); // turns about the middle of a rolled-up body
  root.add(lean);
  lean.add(spin);
  const P = HUMAN.make((LOOKS[id] || LOOKS.kai).look, { own: true, keep: true, receive: true });
  REAL.patch(P.mat);
  P.root.rotation.y = PI;
  spin.add(P.root);

  // the board, its strips in the board's own colour, light under it
  const strip = new THREE.MeshBasicMaterial({ vertexColors: true });
  const ride = new THREE.Group();
  const deck = keep('boardGeo', () => {
    const b = new REAL.Batch();
    hoverboard(b, '#ffffff', strip);
    return b.build().children.map((m) => [m.geometry, m.material === strip ? null : m.material]);
  });
  for (const [g, m] of deck) {
    const o = new THREE.Mesh(g, m || strip);
    o.castShadow = !!m;
    ride.add(o);
  }
  const under = glowDisc('#ffffff');
  const pool = new THREE.Mesh(
    keep('flat', () => new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)),
    under,
  );
  pool.scale.set(1.5, 1, 2.6);
  pool.position.y = -0.14;
  ride.add(pool);
  ride.position.y = 0.24;
  lean.add(ride);

  // the jetpack, on the back
  const jet = new THREE.Group();
  const jb = keep('jetGeo', () => {
    const b = new REAL.Batch();
    jetpack(b);
    return b.build().children.map((m) => [m.geometry, m.material]);
  });
  for (const [g, m] of jb) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true;
    jet.add(o);
  }
  const fm = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  fm.color.setScalar(2.6);
  const flames = [-1, 1].map((s) => {
    const f = new THREE.Mesh(flameGeo(), fm);
    f.position.set(s * 0.15, -0.31, -0.1);
    jet.add(f);
    return f;
  });
  jet.position.set(0, 0.3, -0.2);
  P.spine.add(jet);

  // sneakers with some spring in them: glowing soles
  const soleM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  soleM.color.copy(REAL.C('#7dffd0', 2.4));
  const soles = [P.legL, P.legR].map((l) => {
    const m = new THREE.Mesh(
      keep('sole', () => new THREE.BoxGeometry(0.088, 0.016, 0.25)),
      soleM,
    );
    m.position.set(0, -0.462, 0.045);
    l.knee.add(m);
    return m;
  });

  const rig = {
    id,
    root,
    lean,
    spin,
    P,
    ride,
    jet,
    flames,
    soles,
    under,
    pool,
    rolled: 0,
    tripT: 9,
    yaw: 0,
    setBoardColors(b) {
      strip.color.copy(REAL.C(b.trim, 2.2));
      under.color.copy(REAL.C(b.trim, 0.8));
    },
    dispose() {
      HUMAN.dispose(P);
      for (const m of [strip, under, fm, soleM]) m.dispose();
    },
  };
  rig.setBoardColors(board);
  return rig;
}

const near = (k, dt) => 1 - Math.exp(-k * dt);
/**
 * s: the player's state (rolling, rollTimer, onGround, vy, jetpack, board, laneTilt, stumble), plus speed (m/s), shop,
 * shopBoard, sneakers, over ('caught' or 'crash').
 */
export function animateRunner(rig, dt, t, s) {
  const { P } = rig;
  rig.jet.visible = s.jetpack > 0;
  rig.ride.visible = (s.board > 0 || s.shopBoard) && !(s.jetpack > 0);
  for (const o of rig.soles) o.visible = s.sneakers;
  const tilt = s.laneTilt || 0;
  let turn = -tilt * 0.9;
  let roll = -tilt * 0.55;
  let up = 0;
  let ball = 0;

  if (s.shop) {
    HUMAN.anim(P, dt, 'idle', 0);
    if (s.shopBoard) {
      pose(P, { ...POSES.ride, S: [0.16, 0.1, 0], H: [0, 0.1] }, near(14, dt));
      up = 0.24 + Math.sin(t * 2.4) * 0.02;
      rig.ride.position.y = up;
      rig.ride.rotation.set(0, PI / 2, 0);
    }
    turn = roll = 0;
  } else if (s.over === 'crash') {
    HUMAN.anim(P, dt, 'lie', 0);
  } else if (s.over === 'caught') {
    HUMAN.anim(P, dt, 'hands', 0);
  } else if (s.jetpack > 0) {
    HUMAN.anim(P, dt, 'idle', 0);
    pose(P, POSES.fly, near(9, dt));
    P.legL.g.rotation.x += Math.sin(t * 4.1) * 0.012;
    P.legR.g.rotation.x += Math.sin(t * 3.3 + 1) * 0.014;
    up = Math.sin(t * 5) * 0.06;
    roll = -tilt * 1.1;
    for (const [i, f] of rig.flames.entries())
      f.scale.set(1, 0.8 + Math.sin(t * 61 + i * 2) * 0.12 + Math.random() * 0.28, 1);
  } else if (s.rolling) {
    if (!rig.rolling) rig.rolled = 0;
    rig.rolled = Math.min(1, rig.rolled + dt / (ROLL_DUR * 0.86));
    pose(P, POSES.tuck, near(30, dt));
    ball = 1;
  } else if (s.board > 0) {
    HUMAN.anim(P, dt, 'idle', 0);
    const air = s.onGround ? 0 : clamp(s.vy / JUMP_VEL, -1, 1);
    pose(P, POSES.ride, near(12, dt));
    P.armL.g.rotation.z += Math.sin(t * 2.7) * 0.012 + Math.abs(tilt) * 0.12;
    P.armR.g.rotation.z -= Math.sin(t * 2.3) * 0.012 + Math.abs(tilt) * 0.12;
    P.body.position.y += air * 0.02;
    up = 0.27 + Math.sin(t * 6) * 0.018;
    turn = -tilt * 0.5;
    roll = -tilt * 1.15;
    rig.ride.position.y = up;
    rig.ride.rotation.set(air * 0.22, 0, 0);
  } else if (!s.onGround) {
    // up with one knee driving, both feet gathered at the top, legs reaching for the ground on the way down
    const v = s.vy / JUMP_VEL;
    const p = v > 0.45 ? POSES.leap : v > -0.35 ? POSES.apex : POSES.land;
    HUMAN.anim(P, dt * 0.2, 'idle', 0);
    pose(P, p, near(v > 0.45 ? 20 : 11, dt));
  } else {
    HUMAN.anim(P, dt * (1.12 + clamp((s.speed - 24) / 34) * 0.34), 'run', 8.6);
    if (rig.tripT < 0.5) pose(P, POSES.trip, Math.sin((rig.tripT / 0.5) * PI) * 0.75);
  }
  rig.tripT += dt;
  if (s.stumble > (rig.wasStumble || 0) + 0.2) rig.tripT = 0;
  rig.wasStumble = s.stumble;
  rig.rolling = s.rolling;

  // riding sideways on
  const side =
    (s.board > 0 && !s.over && !(s.jetpack > 0)) || (s.shop && s.shopBoard) ? (s.shop ? 0.2 : 1.12) : 0;
  rig.yaw += (side - rig.yaw) * near(12, dt);
  P.root.rotation.y = PI + rig.yaw;
  const k = near(ball ? 40 : 18, dt);
  const c = 0.42 * ball;
  spin_(rig, ball ? -PI * 2 * ease(rig.rolled) : 0, c, up, k);
  rig.lean.rotation.y += (turn - rig.lean.rotation.y) * near(22, dt);
  rig.lean.rotation.z += (roll - rig.lean.rotation.z) * near(22, dt);
}
function spin_(rig, a, c, up, k) {
  rig.spin.rotation.x = a;
  rig.c = (rig.c || 0) + (c - (rig.c || 0)) * k;
  rig.spin.position.y = rig.c + up;
  rig.P.root.position.y = -rig.c;
}

/* ---------------- the guard ---------------- */
export function createGuard() {
  const P = HUMAN.make(GUARD, { own: true, keep: true });
  REAL.patch(P.mat);
  P.root.rotation.y = PI;
  const group = new THREE.Group();
  group.add(P.root);
  return {
    group,
    P,
    animate(dt, over) {
      if (over) HUMAN.anim(P, dt, 'idle', 0);
      else {
        HUMAN.anim(P, dt * 1.12, 'run', 8.2);
        // reaching for the runner's collar
        P.armR.g.rotation.x += (-1.45 - P.armR.g.rotation.x) * 0.55;
        P.armR.elbow.rotation.x += (-0.25 - P.armR.elbow.rotation.x) * 0.5;
      }
    },
  };
}
