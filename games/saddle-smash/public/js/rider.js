// The rider: a real jockey (body and clothes from human.js) moved by 17 points. In the saddle the points follow a
// riding pose (crouched flat at a gallop, poke with the padded lance, kick out, duck). Knocked off, the same points
// become a ragdoll: joined by sticks, thrown by the hit, tumbling over the real ground. Then they climb back on.
import { C } from './sim.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const PI = Math.PI;
const { kit, KIND } = HUMAN;
const { TM, SPH, CAPG, TOR, CYL } = kit;
const { LOW } = REAL;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const SILKS = [
  { name: 'Red', a: 0xb3222a, b: 0xf1ebdd, cut: 'hoops' },
  { name: 'Blue', a: 0x1f4a9c, b: 0xe0b23a, cut: 'sash' },
  { name: 'Yellow', a: 0xe0b23a, b: 0x1e1f22, cut: 'diamonds' },
  { name: 'Green', a: 0x1c6b41, b: 0xf1ebdd, cut: 'chevrons' },
  { name: 'Purple', a: 0x5b2f8f, b: 0xe0b23a, cut: 'spots' },
  { name: 'Orange', a: 0xd9621e, b: 0x1b2f5c, cut: 'halved' },
  { name: 'Pink', a: 0xd15a94, b: 0xf1ebdd, cut: 'belt' },
  { name: 'Teal', a: 0x16797b, b: 0x17181b, cut: 'cross' },
];

// joints
const HEAD = 0,
  CHEST = 1,
  PELVIS = 2,
  LSH = 3,
  RSH = 4,
  LEL = 5,
  REL = 6,
  LHA = 7,
  RHA = 8,
  LHIP = 9,
  RHIP = 10,
  LKN = 11,
  RKN = 12,
  LFT = 13,
  RFT = 14,
  GRIP = 15,
  TIP = 16;
const NJ = 17;
const STICKS = [
  [HEAD, CHEST],
  [CHEST, PELVIS],
  [CHEST, LSH],
  [CHEST, RSH],
  [LSH, RSH],
  [LSH, PELVIS],
  [RSH, PELVIS],
  [PELVIS, LHIP],
  [PELVIS, RHIP],
  [LHIP, RHIP],
  [LSH, LHIP],
  [RSH, RHIP],
  [LSH, RHIP],
  [RSH, LHIP],
  [HEAD, LSH],
  [HEAD, RSH],
  [LSH, LEL],
  [LEL, LHA],
  [RSH, REL],
  [REL, RHA],
  [LHIP, LKN],
  [LKN, LFT],
  [RHIP, RKN],
  [RKN, RFT],
  [GRIP, TIP],
];
const RAD = [
  0.13, 0.13, 0.13, 0.08, 0.08, 0.05, 0.05, 0.05, 0.05, 0.09, 0.09, 0.07, 0.07, 0.08, 0.08, 0.04, 0.1,
];
// the lengths of a person from human.js, as big as they stand in the world
const S = 0.93;
const { RIG } = HUMAN;
const SPINE = RIG.shY * S;
const SHW = 0.19 * S;
const HIPW = 0.08 * S;
const UPPER = RIG.up * S;
const FORE = (RIG.fo + 0.062) * S; // to the middle of the grip
const THIGH = RIG.thigh * S;
const SHIN = RIG.shin * S;

const _u = V(),
  _w = V();
function ik(a, t, l1, l2, pole, out) {
  _u.subVectors(t, a);
  let c = _u.length();
  const maxC = l1 + l2 - 0.002;
  if (c > maxC) {
    _u.multiplyScalar(maxC / c);
    t.copy(a).add(_u);
    c = maxC;
  }
  c = Math.max(c, 0.05);
  _u.normalize();
  _w.copy(pole).addScaledVector(_u, -pole.dot(_u)).normalize();
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + c * c - l2 * l2) / (2 * l1 * c)));
  return out
    .copy(a)
    .addScaledVector(_u, l1 * cosA)
    .addScaledVector(_w, l1 * Math.sqrt(1 - cosA * cosA));
}
const [_a, _b, _c, _d, _s, _t, _bx, _by, _bz] = Array.from({ length: 9 }, () => V());
const [_rd, _rs, _rn, _rp, _p1, _p2] = Array.from({ length: 6 }, () => V());
const [_Q, _Q2, _Qh, _Qt, _rq] = Array.from({ length: 5 }, () => new THREE.Quaternion());
const _m = new THREE.Matrix4();
/** The turn that puts x along `x` as near as may be, and y exactly along `y`. */
function basis(x, y, out) {
  _bz.crossVectors(x, y).normalize();
  _bx.crossVectors(y, _bz);
  return out.setFromRotationMatrix(_m.makeBasis(_bx, y, _bz));
}

/* ---------------- what a jockey wears ---------------- */
const B = (fem) => (fem ? 'f' : 'm');
function wear({ a, b, cut }) {
  return (add, k) => {
    const shell = (d, y0, y1, c) =>
      add(
        'spine',
        kit.geo(`ss:hoop${k.fem}${d},${y0},${y1}`, () =>
          kit.torso(k.D, k.fem, k.loose + d, y0, y1, { rows: 5 }),
        ),
        c,
        TM(),
      );
    const lay = (path, w, c, d = 0.003) => add('spine', k.band(path, w, 0.002, d), c, TM());
    const put = (y, ang, r, shape) => {
      const [x, yy, z] = k.onTorso(y, ang, k.loose + 0.0035);
      const [x2, , z2] = k.onTorso(y, ang, k.loose + 0.03);
      add('spine', shape, b, TM(x, yy, z, 0, Math.atan2(x2 - x, z2 - z), 0, r));
    };
    const disc = kit.geo('ss:disc', () => new THREE.SphereGeometry(1, LOW ? 8 : 14, LOW ? 5 : 8));
    /* the silks: every stable has its own pattern */
    if (cut === 'hoops') for (const y of [0.07, 0.21, 0.35]) shell(0.0025, y, y + 0.065, b);
    else if (cut === 'belt') {
      shell(0.0025, 0.13, 0.25, b);
      shell(0.0035, 0.18, 0.2, a);
    } else if (cut === 'halved') shell(0.0025, 0.0, 0.26, b);
    else if (cut === 'chevrons')
      for (const y of [0.1, 0.24, 0.38])
        for (const f of [0, 180])
          lay(
            [
              [y + 0.09, f - 80],
              [y, f],
              [y + 0.09, f + 80],
            ],
            0.026,
            b,
          );
    else if (cut === 'sash' || cut === 'cross')
      for (const s of cut === 'cross' ? [1, -1] : [1])
        for (const f of [0, 180])
          lay(
            [
              [0.47, f + s * 58],
              [0.26, f],
              [0.04, f - s * 62],
            ],
            cut === 'cross' ? 0.03 : 0.045,
            b,
            s > 0 ? 0.003 : 0.0036,
          );
    else
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 8; j++)
          put(
            0.07 + i * 0.12,
            ((j + (i % 2) * 0.5) / 8) * PI * 2,
            cut === 'spots' ? [0.026, 0.026, 0.004] : [0.023, 0.038, 0.003],
            disc,
          );
    // a collar band and the row of studs down the front
    add(
      'spine',
      TOR(k.fem ? 0.056 : 0.066, 0.0115),
      0xf2eee4,
      TM(0, k.D.topY - 0.004, 0.002, PI / 2 + 0.18, 0, 0, [1, 0.96, 1.7]),
    );
    // sleeves in the second colour, hooped or capped
    for (const [q, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      if (cut !== 'belt')
        add('upper' + q, kit.sleeve(B(k.fem), 'upper', 0.0135, 0.0135, -0.27, 0, s), b, TM());
      if (cut === 'hoops' || cut === 'sash' || cut === 'chevrons')
        add('fore' + q, kit.sleeve(B(k.fem), 'fore', 0.013, 0.0115, -0.12), b, TM());
      // a tall black boot with its brown top, fitted to the calf
      const boot = kit.geo('ss:boot', () =>
        kit.loft(
          [
            [0.0, 0.0625, 0.0605, 0.069],
            [-0.01, 0.0655, 0.063, 0.0715],
            [-0.05, 0.0665, 0.0595, 0.0795],
            [-0.12, 0.063, 0.056, 0.0765],
            [-0.21, 0.052, 0.052, 0.058],
            [-0.3, 0.0455, 0.0505, 0.0515],
            [-0.36, 0.047, 0.054, 0.054],
            [-0.42, 0.048, 0.061, 0.055],
          ],
          { n: 18, sub: 2 },
        ),
      );
      const top = kit.geo('ss:top', () =>
        kit.loft(
          [
            [0.0, 0.0635, 0.0615, 0.07],
            [-0.004, 0.0668, 0.0645, 0.073],
            [-0.03, 0.0683, 0.063, 0.0785],
            [-0.05, 0.068, 0.061, 0.081],
            [-0.053, 0.066, 0.059, 0.079],
          ],
          { n: 18, sub: 1 },
        ),
      );
      add('shin' + q, boot, 0x14110f, TM(0, -0.052, 0), KIND.leather);
      add('shin' + q, top, 0x6a3d1f, TM(0, -0.05, 0), KIND.leather);
      // the garter strap below its top
      add(
        'shin' + q,
        TOR(0.068, 0.0042),
        0x0c0a09,
        TM(0, -0.112, -0.0105, PI / 2, 0, 0, [1, 1.035, 1.6]),
        KIND.leather,
      );
    }
    /* the helmet under its silk cover, peak, bobble, harness and goggles */
    const shell2 = kit.geo('ss:cap', () =>
      kit.loft(
        [
          [0.174, 0.01, 0.01, 0.01],
          [0.1715, 0.04, 0.042, 0.045],
          [0.16, 0.074, 0.08, 0.084],
          [0.139, 0.1, 0.109, 0.114],
          [0.108, 0.121, 0.132, 0.138],
          [0.07, 0.1325, 0.1445, 0.151],
          [0.04, 0.136, 0.148, 0.156],
          [0.018, 0.136, 0.147, 0.157],
          [0.012, 0.133, 0.144, 0.154],
        ],
        { n: 28, sub: 2 },
      ),
    );
    add('head', shell2, a, TM(0, 0.004, -0.002, -0.06));
    add('head', TOR(0.139, 0.0055), b, TM(0, 0.024, -0.004, PI / 2 - 0.06, 0, 0, [1, 1.095, 2]));
    add('head', SPH(1), b, TM(0, 0.189, -0.012, 0, 0, 0, [0.023, 0.02, 0.023]));
    // a strut from one point to another, for the harness
    const strut = (p, q, r, c) => {
      const d = _a.set(...q).sub(_b.set(...p));
      const l = d.length();
      const m = new THREE.Matrix4().compose(
        _b.clone(),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()),
        new THREE.Vector3(1, 1, 1),
      );
      add('head', CAPG(r, l), c, m, KIND.leather);
    };
    const peak = kit.geo('ss:peak', () => {
      const [nu, nv] = [16, 5];
      const pos = [];
      const idx = [];
      for (const side of [1, -1])
        for (let j = 0; j <= nv; j++)
          for (let i = 0; i <= nu; i++) {
            const q = (i / nu - 0.5) * PI * 0.86;
            const r = j / nv;
            const out = 0.066 * Math.cos(q) ** 0.7 * r;
            pos.push(
              Math.sin(q) * (0.135 + out * 0.35),
              -0.022 * r * r - 0.02 * Math.sin(q) ** 2 + side * 0.0025,
              Math.cos(q) * 0.144 + out,
            );
          }
      const n = (nu + 1) * (nv + 1);
      for (let s = 0; s < 2; s++)
        for (let j = 0; j < nv; j++)
          for (let i = 0; i < nu; i++) {
            const e = s * n + j * (nu + 1) + i;
            const t = [e, e + nu + 1, e + 1, e + 1, e + nu + 1, e + nu + 2];
            if (s) t.reverse();
            idx.push(...t);
          }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    });
    add('head', peak, a, TM(0, 0.034, -0.002, 0.06));
    for (const s of [-1, 1]) {
      strut([s * 0.127, 0.02, 0.035], [s * 0.112, -0.062, 0.035], 0.0042, 0x17181a);
      strut([s * 0.125, 0.02, -0.055], [s * 0.112, -0.062, 0.035], 0.0042, 0x17181a);
      strut([s * 0.112, -0.062, 0.035], [s * 0.05, -0.142, 0.082], 0.0045, 0x17181a);
      strut([s * 0.05, -0.142, 0.082], [0, -0.151, 0.092], 0.0045, 0x17181a);
    }
    const lens = kit.geo('ss:lens', () =>
      kit.loft(
        [
          [0.036, 0.095, 0.122, 0.03],
          [0.03, 0.118, 0.139, 0.03],
          [0, 0.128, 0.146, 0.03],
          [-0.026, 0.119, 0.14, 0.03],
          [-0.034, 0.096, 0.124, 0.03],
        ],
        { n: 26, sub: 2 },
      ),
    );
    add('head', lens, 0x2a1a10, TM(0, -0.005, 0.002), KIND.eye);
    add(
      'head',
      TOR(0.128, 0.0062, PI),
      0x202226,
      TM(0, 0.028, 0.002, PI / 2, 0, 0, [1, 1.13, 1]),
      KIND.leather,
    );
    add(
      'head',
      TOR(0.126, 0.0062, PI),
      0x202226,
      TM(0, -0.037, 0.002, PI / 2, 0, 0, [1, 1.12, 1]),
      KIND.leather,
    );

    // white armbands with the number are the saddle cloth's job; a whip tucked in the boot
    add('shinR', CAPG(0.0045, 0.46), 0x1a1512, TM(-0.058, -0.02, 0.02, 0.1, 0, -0.06), KIND.leather);
    void CYL;
  };
}
const FACES = [
  { body: 'm', skin: 2, hairCol: 2 },
  { body: 'f', skin: 3, hairCol: 1 },
  { body: 'm', skin: 4, hairCol: 0, beard: 'stubble' },
  { body: 'f', skin: 1, hairCol: 3 },
  { body: 'm', skin: 5, hairCol: 0, beard: 'goatee' },
];
const gears = new Map();
function lookOf(silkIndex, face) {
  const silk = SILKS[silkIndex % SILKS.length];
  if (!gears.has(silk)) gears.set(silk, wear(silk));
  return {
    ...FACES[face % FACES.length],
    hair: 'bald',
    top: 'silks',
    topCol: silk.a,
    bottom: 'breeches',
    botCol: 0xe9e4d8,
    shoes: 'boots',
    shoeCol: 0x14110f,
    gloveCol: 0x1c1a19,
    grip: true,
    gear: gears.get(silk),
  };
}

/** human.js people have stiff ankles and wrists; a rider's heel goes down in the iron and the hands turn on what they
 *  hold. The points of the feet and hands get a joint of their own. */
const ANKLE = [
  [0.08, 0.085, 0],
  [-0.08, 0.085, 0],
];
const footed = new WeakMap();
function giveAnkles(P) {
  const g0 = P.mesh.geometry;
  let g = footed.get(g0);
  if (!g) {
    g = new THREE.BufferGeometry();
    for (const k of Object.keys(g0.attributes)) g.setAttribute(k, g0.attributes[k]);
    g.setIndex(g0.index);
    g.boundingSphere = g0.boundingSphere;
    g.boundingBox = g0.boundingBox;
    const p = g0.attributes.position;
    const si = g0.attributes.skinIndex.clone();
    const sw = g0.attributes.skinWeight.clone();
    const [toL, toR] = [P.skeleton.boneInverses[10], P.skeleton.boneInverses[12]];
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const arm = si.getX(i) === 9 || si.getX(i) === 10 ? 0 : si.getX(i) === 11 || si.getX(i) === 12 ? 1 : -1;
      if (arm >= 0) {
        const down = _a.fromBufferAttribute(p, i).applyMatrix4(arm ? toR : toL).y;
        const w = smooth(-RIG.fo + 0.018, -RIG.fo - 0.012, down);
        if (w > 0) {
          si.setXYZW(i, 15 + arm, arm ? 12 : 10, 0, 0);
          sw.setXYZW(i, w, 1 - w, 0, 0);
        }
        continue;
      }
      if (y > 0.15 || Math.abs(p.getX(i)) > 0.22) continue;
      const w = smooth(0.135, 0.085, y);
      const b = p.getX(i) > 0 ? 13 : 14;
      si.setXYZW(i, b, si.getY(i) || si.getX(i), 0, 0);
      sw.setXYZW(i, w, 1 - w, 0, 0);
    }
    g.setAttribute('skinIndex', si);
    g.setAttribute('skinWeight', sw);
    footed.set(g0, g);
  }
  const old = P.skeleton;
  P.ankle = [P.legL.knee, P.legR.knee].map((k) => {
    const o = new THREE.Group();
    o.position.y = -RIG.shin;
    k.add(o);
    return o;
  });
  P.wrist = [P.armL.elbow, P.armR.elbow].map((k) => {
    const o = new THREE.Group();
    o.position.y = -RIG.fo;
    k.add(o);
    return o;
  });
  const inv = [
    ...old.boneInverses,
    ...ANKLE.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -(y - 0.005), -z)),
    ...[10, 12].map((b) => new THREE.Matrix4().makeTranslation(0, RIG.fo, 0).multiply(old.boneInverses[b])),
  ];
  P.skeleton = new THREE.Skeleton([...old.bones, ...P.ankle, ...P.wrist], inv);
  P.mesh.geometry = g;
  P.mesh.bind(P.skeleton, new THREE.Matrix4());
  old.dispose();
}

/* ---------------- the lance, the irons, the reins ---------------- */
const LANCE = 2.45;
const lances = new Map();
/** A pole like a show-jumping rail, striped in the stable's colours, with a leather-bound grip and a stuffed leather
 *  head; 0 at the butt, 1 long. */
function lanceShape(silk) {
  if (lances.has(silk)) return lances.get(silk);
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  const n = LOW ? 9 : 16;
  const c = new THREE.Color();
  const wood = new THREE.Color(0x9a7244);
  const tones = [new THREE.Color(silk.a), new THREE.Color(0xece6d8)];
  const hide = new THREE.Color(0x5b1f18);
  const dark = new THREE.Color(0x1b1310);
  const row = (y, r, colour) => {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI * 2;
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
      nor.push(Math.sin(a), 0, Math.cos(a));
      c.copy(colour).multiplyScalar(0.9 + 0.1 * Math.sin(a * 5 + y * 31));
      col.push(c.r, c.g, c.b);
    }
  };
  const lathe = (list) => {
    const b = pos.length / 3;
    for (const [y, r, k] of list) row(y, r, k);
    for (let j = 0; j < list.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const e = b + j * (n + 1) + i;
        idx.push(e, e + 1, e + n + 1, e + 1, e + n + 2, e + n + 1);
      }
    // normals follow the profile
    for (let j = 0; j < list.length; j++) {
      const p = list[Math.max(0, j - 1)];
      const q = list[Math.min(list.length - 1, j + 1)];
      const [dr, dy] = [q[1] - p[1], q[0] - p[0]];
      const l = Math.hypot(dr, dy) || 1;
      for (let i = 0; i <= n; i++) {
        const e = (b + j * (n + 1) + i) * 3;
        nor[e] *= dy / l;
        nor[e + 2] *= dy / l;
        nor[e + 1] = -dr / l;
      }
    }
  };
  // the pole: bare wood at the butt, then bands of colour
  lathe([
    [0, 0, wood],
    [0.002, 0.02, wood],
    [0.3, 0.021, wood],
  ]);
  const N = 7;
  for (let i = 0; i < N; i++) {
    const y0 = 0.78 + (i * (LANCE - 1.1)) / N;
    const y1 = 0.78 + ((i + 1) * (LANCE - 1.1)) / N;
    lathe([
      [y0, 0.0205 - i * 0.0006, tones[i % 2]],
      [y1, 0.0199 - i * 0.0006, tones[i % 2]],
    ]);
  }
  // the grip: leather wound round and round, a guard in front of the hand
  const wind = [];
  for (let i = 0; i <= 30; i++) wind.push([0.3 + (i / 30) * 0.48, 0.0235 + (i % 2) * 0.0022, dark]);
  lathe(wind);
  lathe([
    [0.72, 0.022, hide],
    [0.735, 0.05, hide],
    [0.75, 0.054, hide],
    [0.762, 0.05, hide],
    [0.785, 0.022, hide],
  ]);
  // the head: a stuffed leather mitt, laced at the neck, seams round it
  const h = LANCE;
  lathe([
    [h - 0.34, 0.02, dark],
    [h - 0.33, 0.031, dark],
    [h - 0.29, 0.033, dark],
    [h - 0.28, 0.045, hide],
    [h - 0.25, 0.075, hide],
    [h - 0.2, 0.098, hide],
    [h - 0.145, 0.106, hide],
    [h - 0.14, 0.1025, dark],
    [h - 0.135, 0.106, hide],
    [h - 0.08, 0.103, hide],
    [h - 0.03, 0.082, hide],
    [h, 0.045, hide],
    [h + 0.012, 0, hide],
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  lances.set(silk, g);
  return g;
}
let shared = null;
/** Stirrup irons and everything else that is the same for all riders. */
function common() {
  if (shared) return shared;
  // an iron: a flat tread and an arch over the boot
  const arch = new THREE.TorusGeometry(0.058, 0.005, 6, 18, PI).scale(1, 1.35, 1);
  const tread = new THREE.BoxGeometry(0.118, 0.008, 0.036).translate(0, -0.002, 0);
  const pos = [];
  const nor = [];
  const idx = [];
  for (const g of [arch, tread]) {
    const b = pos.length / 3;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (const i of g.index.array) idx.push(i + b);
  }
  const iron = new THREE.BufferGeometry();
  iron.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  iron.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  iron.setIndex(idx);
  shared = {
    iron,
    steel: new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.28 }),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.8 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x24140b, roughness: 0.5, side: THREE.DoubleSide }),
  };
  return shared;
}
const REIN_N = 12; // pieces along each rein
const STRAPS = 4; // two reins, two stirrup leathers

export class Rider {
  constructor(silkIndex = 0, face = 0) {
    const silk = SILKS[silkIndex % SILKS.length];
    this.silk = silk;
    const K = common();
    const g = (this.group = new THREE.Group());
    const P = (this.P = HUMAN.make(lookOf(silkIndex, face), { keep: true, receive: true }));
    giveAnkles(P);
    P.mesh.frustumCulled = false;
    P.root.rotation.order = 'XYZ';
    g.add(P.root);
    this.lance = new THREE.Mesh(lanceShape(silk), K.paint);
    this.lance.castShadow = true;
    this.lance.frustumCulled = false;
    this.irons = [0, 1].map(() => {
      const m = new THREE.Mesh(K.iron, K.steel);
      m.castShadow = !LOW;
      return m;
    });
    g.add(this.lance, ...this.irons);
    // reins and stirrup leathers: flat straps, each a thin ribbon that sags between its two ends; all in one
    // mesh, laid out again every frame
    const n = STRAPS * (REIN_N + 1) * 2;
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    rg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const ri = [];
    for (let r = 0; r < STRAPS; r++)
      for (let i = 0; i < REIN_N; i++) {
        const a = (r * (REIN_N + 1) + i) * 2;
        ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    rg.setIndex(ri);
    this.reins = new THREE.Mesh(rg, K.leather);
    this.reins.frustumCulled = false;
    this.reins.castShadow = !LOW;
    g.add(this.reins);

    this.j = Array.from({ length: NJ }, () => V());
    this.o = Array.from({ length: NJ }, () => V()); // previous positions (ragdoll)
    this.pose = Array.from({ length: NJ }, () => V());
    this.rest = new Float32Array(STICKS.length);
    this.rag = false;
    this.ragT = 0;
    this.sway = 0;
    this.swayV = 0;
    this.lean = 0.3;
    this.up = 0; // how far out of the ragdoll and back in the saddle
    this.crouch = 0;
    this.lookX = 0;
  }

  dispose() {
    this.group.removeFromParent();
    this.reins.geometry.dispose();
    HUMAN.dispose(this.P);
  }

  flinch(amount) {
    this.swayV += amount;
  }

  /** The riding pose in saddle space (x = horse's left, y up, z forward), written to this.pose. */
  ridePose(r, horse, t, race) {
    const P = this.pose;
    const speed = Math.hypot(r.vx, r.vz);
    const gallop = Math.min(1, Math.max(0, (speed - 6) / 9));
    const duck = r.duckT > 0 ? 1 : 0;
    // sitting up at a walk; at a gallop up off the saddle in a jockey's crouch, back nearly flat
    let lean = 0.16 + gallop * 1.2 + duck * (0.45 - gallop * 0.3);
    if (r.air) lean += 0.1;
    this.lean += (lean - this.lean) * 0.25;
    lean = this.lean;
    this.crouch = gallop;
    // wobble when the seat is shaky
    const shaky =
      (1 - r.balance) * 0.22 * Math.sin(t * 9 + r.id) + (r.stagger > 0 ? Math.sin(t * 22) * 0.1 : 0);
    const sway = this.sway + shaky;
    // posting at the trot (up and down with the stride); at a gallop the legs are springs: the horse goes up and
    // down under a rider who hardly moves
    const cyc = horse.phase * PI * 2;
    const trot = speed > 3.2 && speed < 7.5 ? Math.max(0, Math.sin(cyc * 2)) * 0.07 : 0;
    const rise =
      gallop * (0.27 - 0.035 * Math.sin(cyc - PI * 1.04)) * (1 - duck * 0.4) +
      trot * (1 - gallop) +
      (r.air ? 0.06 : 0);
    P[PELVIS].set(0, 0.1 + rise, -0.06 - rise * 0.55);
    _t.set(-Math.cos(lean) * Math.sin(sway), Math.cos(lean) * Math.cos(sway), Math.sin(lean)).normalize();
    _s.set(Math.cos(sway), Math.sin(sway), 0); // to the rider's left
    P[CHEST].copy(P[PELVIS]).addScaledVector(_t, 0.48);
    P[LSH].copy(P[PELVIS]).addScaledVector(_t, SPINE).addScaledVector(_s, SHW);
    P[RSH].copy(P[PELVIS]).addScaledVector(_t, SPINE).addScaledVector(_s, -SHW);
    _a.copy(_t)
      .multiplyScalar(0.55)
      .add(_b.set(0, 0.5, 0.28))
      .normalize();
    P[HEAD].copy(P[CHEST]).addScaledVector(_a, 0.24);
    P[LHIP].copy(P[PELVIS]).addScaledVector(_s, HIPW);
    P[RHIP].copy(P[PELVIS]).addScaledVector(_s, -HIPW);
    // feet in the irons: long at a walk, hitched up short under the seat for the race; a kick swings one leg out
    const fy = -0.56 + gallop * 0.24;
    P[LFT].set(0.335, fy, -0.02 - gallop * 0.06);
    P[RFT].set(-0.335, fy, -0.02 - gallop * 0.06);
    this.kick = 0;
    if (r.kickT >= 0) {
      const k = r.kickT < 0.2 ? r.kickT / 0.2 : Math.max(0, 1 - (r.kickT - 0.2) / 0.3);
      const F = r.kickSide > 0 ? P[LFT] : P[RFT];
      F.lerp(_a.set(r.kickSide * 0.86, -0.1, 0.16), k);
      this.kick = k * r.kickSide;
    }
    // hands: left on the reins, right holds the lance. The rein hand rides low on the neck, pushing forward with
    // the stride at a gallop
    const push = gallop * Math.sin(cyc - 0.9) * 0.05;
    P[LHA].set(0.07, 0.12 + (1 - gallop) * 0.08 - duck * 0.05, 0.4 + gallop * 0.17 + push);
    P[RHA].set(-0.25, 0.25 + (1 - gallop) * 0.02, 0.26 + gallop * 0.18);
    // lance: carried forward and up; on a poke it pulls back, then thrusts at the target
    const dir = _b.set(-0.1, 0.36, 1).normalize();
    this.lookX *= 0.85;
    if (r.pokeT >= 0 && race) {
      const W = 0.3;
      const side = r.pokeSide;
      this.lookX += (side - this.lookX) * 0.25;
      if (r.pokeT < W) {
        const k = r.pokeT / W;
        P[RHA].lerp(_a.set(-0.3, 0.4, 0.04), k);
        dir.set(side * 0.35, 0.35 + k * 0.1, 1).normalize();
      } else {
        const k = Math.min(1, (r.pokeT - W) / 0.09);
        P[RHA].lerp(_a.set(side > 0 ? 0.2 : -0.5, 0.38, 0.58), k);
        const tgt = r.pokeTarget >= 0 ? race.riders[r.pokeTarget] : null;
        if (tgt) {
          // aim at the target's chest, in saddle space
          _a.set(tgt.x, tgt.y + 2.1, tgt.z);
          horse.saddle.worldToLocal(_a);
          dir.copy(_a).sub(P[RHA]).normalize();
        } else dir.set(side * 0.8, 0.1, 1).normalize();
      }
    }
    if (duck) P[HEAD].y -= 0.05;
    // elbows and knees
    ik(P[LSH], P[LHA], UPPER, FORE, _a.set(0.55, -1, -0.5).normalize(), P[LEL]);
    ik(P[RSH], P[RHA], UPPER, FORE, _a.set(-0.6, -1, -0.5).normalize(), P[REL]);
    ik(P[LHIP], P[LFT], THIGH, SHIN, _a.set(0.32, 0.2, 1).normalize(), P[LKN]);
    ik(P[RHIP], P[RFT], THIGH, SHIN, _a.set(-0.32, 0.2, 1).normalize(), P[RKN]);
    P[GRIP].copy(P[RHA]).addScaledVector(dir, -0.55);
    P[TIP].copy(P[RHA]).addScaledVector(dir, LANCE - 0.55);
    // saddle space to world
    horse.saddle.updateWorldMatrix(true, false);
    for (let i = 0; i < NJ; i++) P[i].applyMatrix4(horse.saddle.matrixWorld);
  }

  startRagdoll(r, dx, dz) {
    this.rag = true;
    this.ragT = 0;
    const kick = 3.2;
    const vx = r.vx * 0.9 + dx * kick,
      vz = r.vz * 0.9 + dz * kick,
      vy = 2.6;
    const dt = 1 / 60;
    for (let i = 0; i < NJ; i++) {
      this.o[i].copy(this.j[i]);
      // spin a little: the upper body goes faster than the legs
      const up = i <= RHA || i >= GRIP ? 1.25 : 0.8;
      this.o[i].x -= vx * dt * up;
      this.o[i].y -= vy * dt * (i === HEAD ? 1.3 : 1);
      this.o[i].z -= vz * dt * up;
    }
    for (let k = 0; k < STICKS.length; k++) {
      const [a, b] = STICKS[k];
      this.rest[k] = this.j[a].distanceTo(this.j[b]);
    }
  }

  stepRagdoll(dt, ground) {
    const J = this.j,
      O = this.o;
    const h = Math.min(dt, 1 / 30);
    const g = 9.8 * h * h;
    for (let i = 0; i < NJ; i++) {
      const p = J[i],
        o = O[i];
      const vx = (p.x - o.x) * 0.995,
        vy = (p.y - o.y) * 0.995,
        vz = (p.z - o.z) * 0.995;
      o.copy(p);
      p.x += vx;
      p.y += vy - g;
      p.z += vz;
    }
    for (let it = 0; it < 8; it++) {
      for (let k = 0; k < STICKS.length; k++) {
        const [a, b] = STICKS[k];
        const A = J[a],
          B2 = J[b];
        _d.subVectors(B2, A);
        const len = _d.length() || 1e-5;
        const diff = ((len - this.rest[k]) / len) * 0.5;
        A.addScaledVector(_d, diff);
        B2.addScaledVector(_d, -diff);
      }
      // knees and elbows can't fold flat
      for (const [a, b, min] of [
        [LHIP, LFT, 0.45],
        [RHIP, RFT, 0.45],
        [LSH, LHA, 0.25],
        [RSH, RHA, 0.25],
        [HEAD, PELVIS, 0.6],
      ]) {
        const A = J[a],
          B2 = J[b];
        _d.subVectors(B2, A);
        const len = _d.length() || 1e-5;
        if (len < min) {
          const diff = ((len - min) / len) * 0.5;
          A.addScaledVector(_d, diff);
          B2.addScaledVector(_d, -diff);
        }
      }
      for (let i = 0; i < NJ; i++) {
        const p = J[i];
        const gy = ground(p.x, p.z) + RAD[i];
        if (p.y < gy) {
          p.y = gy;
          // friction: the ground grabs whatever touches it
          const o = O[i];
          o.x += (p.x - o.x) * 0.35;
          o.z += (p.z - o.z) * 0.35;
          if (o.y < p.y - 0.001) o.y += (p.y - o.y) * 0.6;
        }
      }
    }
  } /** on: close enough to the camera to need every detail. */
  near(on) {
    HUMAN.near(this.P, on);
    this.P.mesh.castShadow = true;
  }

  update(r, horse, dt, t, ground, race) {
    // settle the sway spring
    this.swayV += -this.sway * 60 * dt - this.swayV * 8 * dt;
    this.sway += this.swayV * dt;
    this.sway = Math.max(-0.6, Math.min(0.6, this.sway));

    const fallen = r.state === 'fallen';
    if (fallen && !this.rag) this.startRagdoll(r, this.fallDX || 0, this.fallDZ || 0);
    if (!fallen && this.rag) this.rag = false;
    this.up = 1;
    if (this.rag) {
      this.ragT += dt;
      this.stepRagdoll(dt, ground);
      // the last moments: up off the ground and a vault back into the saddle
      const left = C.fallT - r.fallT;
      const T = 0.85;
      this.up = 0;
      if (left < T) {
        this.ridePose(r, horse, t, race);
        const e = Math.min(1, 1 - left / T);
        const k = e * e * (3 - 2 * e);
        this.up = e;
        for (let i = 0; i < NJ; i++) {
          this.j[i].lerp(this.pose[i], Math.min(1, k * 0.3 + (e > 0.93 ? 1 : 0)));
          this.j[i].y += Math.sin(PI * e) * 0.09;
          this.o[i].copy(this.j[i]);
        }
      }
    } else {
      this.ridePose(r, horse, t, race);
      for (let i = 0; i < NJ; i++) this.j[i].copy(this.pose[i]);
    }
    this.draw(horse);
  }

  /** Puts the body where the points are. */
  draw(horse) {
    const J = this.j;
    const P = this.P;
    const ride = this.rag ? smooth(0.5, 1, this.up) : 1;
    // the trunk: up from the hips to between the shoulders, x across them
    _by.addVectors(J[LSH], J[RSH]).multiplyScalar(0.5).sub(J[PELVIS]).normalize();
    _s.subVectors(J[LSH], J[RSH]).normalize();
    basis(_s, _t.copy(_by), _Qt);
    // the back is round, not a board: the seat stays more upright than the shoulders
    const bend = 0.12 + ride * this.crouch * 0.42;
    _Qh.copy(_Qt).multiply(_Q.setFromAxisAngle(_a.set(1, 0, 0), -bend));
    P.spine.quaternion.setFromAxisAngle(_a.set(1, 0, 0), bend);
    P.root.quaternion.copy(_Qh);
    _a.set(0, RIG.hipY * S, 0).applyQuaternion(_Qh);
    P.root.position.copy(J[PELVIS]).sub(_a);

    /* legs, in the frame of the hips */
    const legs = [
      [P.legL, LKN, LFT, 1, 0],
      [P.legR, RKN, RFT, -1, 1],
    ];
    const fwd = _c.set(0, 0, 1);
    if (horse) fwd.transformDirection(horse.saddle.matrixWorld);
    for (const [leg, kn, ft, s, i] of legs) {
      _a.set(s * HIPW, 0, 0)
        .applyQuaternion(_Qh)
        .add(J[PELVIS]);
      _d.subVectors(J[kn], _a).normalize(); // thigh
      _t.subVectors(J[ft], J[kn]).normalize(); // shin
      _s.crossVectors(_d, _t);
      const side = _rs.set(1, 0, 0).applyQuaternion(_Qh);
      if (_s.lengthSq() < 0.0025 || _s.dot(side) < 0) _s.copy(side);
      basis(_s.normalize(), _by.copy(_d).negate(), _Q);
      leg.g.quaternion.copy(_Q2.copy(_Qh).invert()).multiply(_Q);
      const ang = Math.acos(Math.max(-1, Math.min(1, _d.dot(_t))));
      leg.knee.rotation.set(ang, 0, 0);
      // the foot: level in the iron with the heel a little down and the toe a little out; loose when fallen
      const an = P.ankle[i];
      if (ride > 0) {
        _Q.multiply(_Q2.setFromAxisAngle(_rs.set(1, 0, 0), ang)).invert();
        const out = 0.3 * s + (this.kick * s > 0 ? this.kick * 1.1 : 0);
        _d.copy(fwd).applyAxisAngle(UP, out);
        _d.y += 0.16;
        _d.normalize();
        _s.crossVectors(UP, _d).normalize();
        _by.crossVectors(_d, _s);
        _Q2.setFromRotationMatrix(_m.makeBasis(_s, _by, _d));
        an.quaternion.copy(_Q.multiply(_Q2));
        if (ride < 1) an.quaternion.slerp(_Q2.identity(), 1 - ride);
      } else an.rotation.set(0.35, 0, 0);
    }
    /* arms, in the frame of the chest */
    const pole = _rp.subVectors(J[TIP], J[GRIP]).normalize();
    for (const [arm, el, ha, s] of [
      [P.armL, LEL, LHA, 1],
      [P.armR, REL, RHA, -1],
    ]) {
      _a.set(s * SHW, SPINE, 0)
        .applyQuaternion(_Qt)
        .add(J[PELVIS]);
      _d.subVectors(J[el], _a).normalize();
      _t.subVectors(J[ha], J[el]).normalize();
      _s.crossVectors(_t, _d);
      if (_s.lengthSq() < 0.0025) _s.set(1, 0, 0).applyQuaternion(_Qt);
      basis(_s.normalize(), _by.copy(_d).negate(), _Q);
      arm.g.quaternion.copy(_Q2.copy(_Qt).invert()).multiply(_Q);
      const ang = -Math.acos(Math.max(-1, Math.min(1, _d.dot(_t))));
      arm.elbow.rotation.set(ang, 0, 0);
      // the fist closes round the pole, or on the reins with the thumb on top
      const wrist = P.wrist[s > 0 ? 0 : 1];
      if (s < 0) _rs.copy(pole);
      else _rs.copy(UP).addScaledVector(fwd, 0.5).normalize();
      _d.copy(_t).addScaledVector(_rs, -_t.dot(_rs));
      const hold = (s > 0 ? ride : 1) * smooth(0.12, 0.45, _d.length());
      _by.copy(_d).normalize().negate();
      _s.crossVectors(_by, _rs).normalize();
      _Q2.setFromRotationMatrix(_m.makeBasis(_s, _by, _rs));
      _Q.multiply(_rq.setFromAxisAngle(_rn.set(1, 0, 0), ang)).invert();
      wrist.quaternion.identity().slerp(_Q.multiply(_Q2), hold);
    }
    /* the head looks where the horse is going, however flat the back */
    _s.set(1, 0, 0).applyQuaternion(_Qt);
    _by.set(0, 1, 0).applyQuaternion(_Qt);
    if (ride > 0) {
      const face = _d.copy(fwd);
      face.y -= 0.12;
      face.addScaledVector(_s, this.lookX * 0.55).normalize();
      _rs.crossVectors(UP, face).normalize();
      _t.crossVectors(face, _rs);
      _Q2.setFromRotationMatrix(_m.makeBasis(_rs, _t, face));
      _Q.copy(_Qt).invert().multiply(_Q2);
      // (a neck goes back about 60 degrees and no further)
      const a = 2 * Math.acos(Math.min(1, Math.abs(_Q.w)));
      P.head.quaternion.identity().slerp(_Q, Math.min(1, 1.02 / Math.max(a, 0.01)) * 0.96 * ride);
    } else P.head.rotation.set(0.1, 0, 0);

    /* lance, irons, reins and stirrup leathers */
    _d.subVectors(J[TIP], J[GRIP]).normalize();
    this.lance.position.copy(J[GRIP]);
    this.lance.quaternion.setFromUnitVectors(UP, _d);
    const pos = this.reins.geometry.attributes.position;
    const nor = this.reins.geometry.attributes.normal;
    this.reins.visible = !!horse;
    this.irons[0].visible = this.irons[1].visible = !!horse;
    if (!horse) return;
    const M = horse.saddle.matrixWorld;
    P.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      // an iron hangs straight down from its bar when there is no foot in it
      const s = i ? -1 : 1;
      const iron = this.irons[i];
      const an = P.ankle[i];
      _a.set(s * 0.3, -0.56, -0.02).applyMatrix4(M);
      const held = ride * (this.kick * s > 0.05 ? 0 : 1);
      if (held > 0) {
        _b.set(0, -0.082, 0.075).applyMatrix4(an.matrixWorld);
        _a.lerp(_b, held);
        an.getWorldQuaternion(iron.quaternion);
      } else iron.quaternion.setFromRotationMatrix(_m.extractRotation(M));
      iron.position.copy(_a);
      _b.set(0, 0.076, 0).applyQuaternion(iron.quaternion).add(_a);
      _a.set(s * 0.225, -0.12, 0.05).applyMatrix4(M);
      this.strap(2 + i, _a, _b, 0.014, 0, M);
    }
    for (let i = 0; i < 2; i++) {
      horse.bitWorld(i, _a);
      // (with nobody holding them they lie on the neck)
      _b.set(i ? -0.02 : 0.02, 0.03, 0.42).applyMatrix4(M);
      if (ride > 0) _b.lerp(_c.copy(J[LHA]).addScaledVector(UP, i ? 0.012 : -0.012), ride);
      // each runs down its own side of the neck and up over the crest to the hand
      horse.neckWorld(i, 0, _p1);
      horse.neckWorld(i, 1, _p2);
      this.strap(i, _a, _b, 0.0095, 0, null, _p1, _p2);
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  /** One flat strap from a to b, w half its width, hanging down by sag in the middle. */
  strap(r, a, b, w, sag, along, p1, p2) {
    const pos = this.reins.geometry.attributes.position;
    const nor = this.reins.geometry.attributes.normal;
    _rd.subVectors(b, a).normalize();
    // a rein stands on its edge; a stirrup leather is wide along the horse
    if (along) _rs.set(0, 0, 1).transformDirection(along);
    else _rs.copy(UP);
    _rs.addScaledVector(_rd, -_rs.dot(_rd)).normalize();
    _rn.crossVectors(_rs, _rd).normalize();
    for (let i = 0; i <= REIN_N; i++) {
      const t = i / REIN_N;
      if (p1) {
        // a curve from the first end past two points on the way
        const q = t * 3;
        const [A, B2, C2, D] = q < 1 ? [a, a, p1, p2] : q < 2 ? [a, p1, p2, b] : [p1, p2, b, b];
        const u = q - Math.min(2, Math.floor(q));
        const [u2, u3] = [u * u, u * u * u];
        _rp
          .set(0, 0, 0)
          .addScaledVector(A, -0.5 * u + u2 - 0.5 * u3)
          .addScaledVector(B2, 1 - 2.5 * u2 + 1.5 * u3)
          .addScaledVector(C2, 0.5 * u + 2 * u2 - 1.5 * u3)
          .addScaledVector(D, -0.5 * u2 + 0.5 * u3);
      } else _rp.lerpVectors(a, b, t);
      _rp.y -= sag * 4 * t * (1 - t);
      const k = (r * (REIN_N + 1) + i) * 2;
      pos.setXYZ(k, _rp.x - _rs.x * w, _rp.y - _rs.y * w, _rp.z - _rs.z * w);
      pos.setXYZ(k + 1, _rp.x + _rs.x * w, _rp.y + _rs.y * w, _rp.z + _rs.z * w);
      nor.setXYZ(k, _rn.x, _rn.y, _rn.z);
      nor.setXYZ(k + 1, _rn.x, _rn.y, _rn.z);
    }
  }
}
