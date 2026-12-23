// The rider: a real body (human.js) in racing leathers, moved by 17 points. On the bike the points follow a riding
// pose: flat behind the screen on a straight, bolt upright under braking with a leg hanging out, off the inside of
// the bike in a bend with knee and elbow on the tarmac. Thrown off, the same points slide and tumble over the real
// ground.
import { GRIPS, PEGS } from './bikes.js';
import { sharpAll } from './mask.js';
/* global REAL, HUMAN */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const PI = Math.PI;
const { kit, KIND, RIG } = HUMAN;
const { TM, SPH, CAPG, TOR } = kit;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const hex = (c) => (typeof c === 'number' ? c : parseInt(c.slice(1), 16));

// joints
const [HEAD, CHEST, PELVIS, LSH, RSH, LEL, REL, LHA, RHA, LHIP, RHIP, LKN, RKN, LFT, RFT] = Array.from(
  { length: 15 },
  (_, i) => i,
);
const NJ = 15;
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
];
const SIZE = [0.14, 0.13, 0.13, 0.08, 0.08, 0.05, 0.05, 0.05, 0.05, 0.1, 0.1, 0.07, 0.07, 0.07, 0.07];
// the lengths of a person from human.js, as big as they stand in the world
const S = 0.93;
const SPINE = RIG.shY * S;
const SHW = 0.19 * S;
const HIPW = 0.08 * S;
const UPPER = RIG.up * S;
const FORE = (RIG.fo + 0.062) * S; // to the middle of the grip
const THIGH = RIG.thigh * S;
const SHIN = RIG.shin * S;

const _u = V();
const _w = V();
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
  const k = clamp((l1 * l1 + c * c - l2 * l2) / (2 * l1 * c), -1, 1);
  return out
    .copy(a)
    .addScaledVector(_u, l1 * k)
    .addScaledVector(_w, l1 * Math.sqrt(1 - k * k));
}
const [_a, _b, _c, _d, _s, _t, _bx, _by, _bz] = Array.from({ length: 9 }, () => V());
const [_rs, _rn, _p1] = Array.from({ length: 3 }, () => V());
const [_Q, _Q2, _Qh, _Qt, _rq] = Array.from({ length: 5 }, () => new THREE.Quaternion());
const _m = new THREE.Matrix4();
/** The turn that puts x along `x` as near as may be, and y exactly along `y`. */
function basis(x, y, out) {
  _bz.crossVectors(x, y).normalize();
  _bx.crossVectors(y, _bz);
  return out.setFromRotationMatrix(_m.makeBasis(_bx, y, _bz));
}

/* ================================ leathers ================================ */
const HELMETS = [
  ['#f2f0ea', '#c8141c', '#14161a'],
  ['#14161a', '#e8590c', '#f2f0ea'],
  ['#c8141c', '#f2f0ea', '#14161a'],
  ['#1247b8', '#f2f0ea', '#e33b32'],
  ['#e9ecef', '#1d8a4e', '#14161a'],
  ['#1b1d21', '#19a7c4', '#f2f0ea'],
  ['#f2f0ea', '#14161a', '#c8141c'],
  ['#7d848b', '#c8141c', '#f2f0ea'],
];
const B = (fem) => (fem ? 'f' : 'm');
const KEVLAR = 0x141518;
/** What a racer wears, on top of a close-fitting suit. a: main colour, b: second, c: third; h: the helmet's three. */
function leathers({ a, b, h, cut }) {
  return (add, k) => {
    const L = KIND.leather;
    const shell = (d, y0, y1, c, kind = L) =>
      add(
        'spine',
        kit.geo(`kd:t${k.fem}${d},${y0},${y1}`, () =>
          kit.torso(k.D, k.fem, k.loose + d, y0, y1, { rows: 8 }),
        ),
        c,
        TM(),
        kind,
      );
    const lay = (path, w, c, d = 0.0105) => add('spine', k.band(path, w, 0.002, d), c, TM(), L);
    /* the trunk: panels of colour, stretch cloth down the sides */
    shell(0.002, 0.0, 0.3, cut === 1 ? KEVLAR : a);
    shell(0.0075, 0.22, k.D.topY, cut === 2 ? b : a);
    for (const f of [0, 180]) {
      lay(
        [
          [0.41, f - 62],
          [0.33, f],
          [0.41, f + 62],
        ],
        0.028,
        b,
      );
      lay(
        [
          [0.35, f - 62],
          [0.27, f],
          [0.35, f + 62],
        ],
        0.014,
        KEVLAR,
      );
    }
    for (const f of [90, -90])
      lay(
        [
          [0.36, f],
          [0.2, f],
          [0.04, f],
        ],
        0.034,
        KEVLAR,
        0.0115,
      );
    // the hump on the back that feeds the air over the shoulders
    const hump = kit.geo('kd:hump', () =>
      kit.loft(
        [
          [0.17, 0.012, 0.03, 0.01],
          [0.15, 0.036, 0.04, 0.034],
          [0.1, 0.056, 0.05, 0.062],
          [0.04, 0.064, 0.05, 0.07],
          [-0.04, 0.058, 0.05, 0.058],
          [-0.12, 0.044, 0.05, 0.036],
          [-0.18, 0.02, 0.05, 0.008],
        ],
        { n: 16, sub: 2 },
      ),
    );
    add('spine', hump, a, TM(0, 0.35, -0.105, -0.12), L);
    add(
      'spine',
      TOR(k.fem ? 0.056 : 0.066, 0.012),
      KEVLAR,
      TM(0, k.D.topY - 0.004, 0.002, PI / 2 + 0.18, 0, 0, [1, 0.96, 1.7]),
      L,
    );
    // zip
    add(
      'spine',
      k.band(
        [
          [0.44, 0],
          [0.24, 0],
          [0.02, 0],
        ],
        0.004,
        0.002,
        0.0135,
      ),
      0x9a9da2,
      TM(),
      KIND.metal,
    );
    for (const [q, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const fem = B(k.fem);
      /* arms */
      add('upper' + q, kit.sleeve(fem, 'upper', 0.0115, 0.0105, -0.3), cut === 2 ? a : b, TM(), L);
      add('fore' + q, kit.sleeve(fem, 'fore', 0.0105, 0.0085, -0.24), a, TM(), L);
      add('upper' + q, SPH(1), KEVLAR, TM(s * 0.018, -0.012, 0, 0, 0, s * 0.3, [0.046, 0.06, 0.058]), L);
      add(
        'upper' + q,
        SPH(1),
        0x8d9095,
        TM(s * 0.035, -0.012, 0, 0, 0, s * 0.3, [0.036, 0.042, 0.04]),
        KIND.metal,
      );
      // the slider on the elbow
      add('fore' + q, SPH(1), 0x2a2c30, TM(s * 0.016, -0.03, -0.022, 0.3, 0, 0, [0.036, 0.062, 0.036]), L);
      // gauntlet
      const cuff = kit.geo('kd:cuff', () =>
        kit.loft(
          [
            [0, 0.043, 0.047, 0.047],
            [-0.02, 0.045, 0.049, 0.049],
            [-0.07, 0.036, 0.041, 0.041],
            [-0.09, 0.034, 0.039, 0.039],
          ],
          { n: 16, sub: 1 },
        ),
      );
      add('fore' + q, cuff, cut === 1 ? b : KEVLAR, TM(0, -RIG.fo + 0.075, 0), L);
      add(
        'fore' + q,
        SPH(1),
        0x8d9095,
        TM(s * 0.017, -RIG.fo - 0.064, 0.002, 0, 0, 0, [0.012, 0.022, 0.034]),
        KIND.metal,
      ); // knuckles
      /* legs */
      add('thigh' + q, kit.sleeve(fem, 'thigh', 0.0105, 0.0115, -0.485), cut === 1 ? KEVLAR : a, TM(), L);
      const stripe = kit.geo('kd:thigh', () =>
        kit.loft(
          [
            [0, 0.012, 0.05, 0.05],
            [-0.1, 0.016, 0.056, 0.056],
            [-0.24, 0.014, 0.046, 0.046],
            [-0.34, 0.006, 0.03, 0.03],
          ],
          { n: 14, sub: 2 },
        ),
      );
      add('thigh' + q, stripe, b, TM(s * 0.082, -0.06, 0, 0, 0, s * -0.05), L);
      // the knee: a cup, and the puck that goes on the road
      add('shin' + q, SPH(1), KEVLAR, TM(0, -0.012, 0.034, 0, 0, 0, [0.058, 0.082, 0.046]), L);
      add(
        'shin' + q,
        SPH(1),
        0xe9e6df,
        TM(s * 0.054, -0.01, 0.036, 0, s * 0.75, 0, [0.05, 0.062, 0.024]),
        KIND.eye,
      );
      // race boots: shell, shin plate, buckles, toe slider
      const boot = kit.geo('kd:boot', () =>
        kit.loft(
          [
            [0.0, 0.0655, 0.0645, 0.072],
            [-0.012, 0.069, 0.067, 0.075],
            [-0.07, 0.069, 0.063, 0.08],
            [-0.15, 0.062, 0.057, 0.07],
            [-0.24, 0.052, 0.054, 0.056],
            [-0.3, 0.048, 0.056, 0.053],
          ],
          { n: 18, sub: 2 },
        ),
      );
      add('shin' + q, boot, cut === 2 ? KEVLAR : 0xe9e6df, TM(0, -0.1, 0), L);
      add('shin' + q, SPH(1), b, TM(0, -0.21, 0.052, 0, 0, 0, [0.036, 0.11, 0.016]), L);
      for (const y of [-0.16, -0.27])
        add('shin' + q, SPH(1), 0x9a9da2, TM(s * 0.06, y, 0.01, 0, 0, 0, [0.008, 0.012, 0.022]), KIND.metal);
    }
    /* the helmet: shell, chin, visor, spoiler */
    const [c1, c2, c3] = h.map(hex);
    const dome = kit.geo('kd:dome', () =>
      kit.loft(
        [
          [0.19, 0.01, 0.01, 0.01],
          [0.186, 0.046, 0.05, 0.056],
          [0.17, 0.082, 0.09, 0.1],
          [0.143, 0.109, 0.121, 0.134],
          [0.105, 0.128, 0.143, 0.157],
          [0.06, 0.138, 0.154, 0.168],
          [0.01, 0.1415, 0.158, 0.17],
          [-0.04, 0.1405, 0.162, 0.165],
          [-0.085, 0.134, 0.17, 0.152],
          [-0.125, 0.121, 0.168, 0.132],
          [-0.155, 0.103, 0.15, 0.112],
          [-0.168, 0.088, 0.128, 0.098],
          [-0.166, 0.07, 0.1, 0.08],
        ],
        { n: 30, sub: 2 },
      ),
    );
    add('head', dome, c1, TM(0, 0.004, -0.002), KIND.eye);
    const cap = kit.geo('kd:cap', () =>
      kit.loft(
        [
          [0.192, 0.01, 0.01, 0.01],
          [0.1885, 0.046, 0.05, 0.057],
          [0.1725, 0.0835, 0.0915, 0.1015],
          [0.145, 0.111, 0.123, 0.1355],
          [0.13, 0.118, 0.131, 0.1455],
        ],
        { n: 30, sub: 2 },
      ),
    );
    add('head', cap, c2, TM(0, 0.0045, -0.003, -0.32), KIND.eye);
    const belt = kit.geo('kd:belt', () =>
      kit.loft(
        [
          [0.0, 0.1412, 0.12, 0.1705],
          [-0.012, 0.1425, 0.12, 0.172],
          [-0.034, 0.142, 0.12, 0.171],
          [-0.046, 0.1398, 0.12, 0.167],
        ],
        { n: 30, sub: 1 },
      ),
    );
    add('head', belt, c3, TM(0, 0.0, -0.003, 0.16), KIND.eye);
    const visor = kit.geo('kd:visor', () =>
      kit.loft(
        [
          [0.062, 0.12, 0.146, 0.02],
          [0.056, 0.1365, 0.1575, 0.02],
          [0.01, 0.1432, 0.1632, 0.02],
          [-0.036, 0.1425, 0.1655, 0.02],
          [-0.046, 0.128, 0.1575, 0.02],
        ],
        { n: 34, sub: 2 },
      ),
    );
    add('head', visor, 0x0b0c0f, TM(0, 0.0, 0.0008), KIND.eye);
    for (const s of [-1, 1])
      add('head', SPH(1), 0x24262a, TM(s * 0.139, 0.012, 0.036, 0, 0, 0, [0.007, 0.02, 0.02]), KIND.metal);
    add('head', SPH(1), c1, TM(0, 0.075, -0.168, -0.5, 0, 0, [0.085, 0.036, 0.05]), KIND.eye); // spoiler
    add('head', SPH(1), 0x0c0d0f, TM(0, -0.118, 0.164, 0.1, 0, 0, [0.036, 0.011, 0.009]), L); // breath vent
    for (const s of [-1, 1])
      add('head', SPH(1), 0x0c0d0f, TM(s * 0.05, 0.122, 0.118, -0.7, s * 0.3, 0, [0.02, 0.007, 0.008]), L);
    // a dark collar and balaclava: no skin shows between helmet and suit
    add('head', SPH(1), KEVLAR, TM(0, -0.108, 0.022, 0, 0, 0, [0.106, 0.084, 0.138]), KIND.cloth);
    add('head', SPH(1), KEVLAR, TM(0, -0.17, -0.02, 0.1, 0, 0, [0.082, 0.1, 0.09]), KIND.cloth);
    add('spine', SPH(1), KEVLAR, TM(0, k.D.topY + 0.012, 0.004, 0.3, 0, 0, [0.088, 0.07, 0.084]), KIND.cloth);
    void CAPG;
  };
}
const gears = new Map();
function lookOf(o) {
  const a = hex(o.color);
  let b = hex(o.accent);
  const no = Number(o.no) || 0;
  const cut = no % 3;
  const h = HELMETS[(no * 7 + 3) % HELMETS.length];
  if (a === b) b = 0xf2f0ea;
  const key = `${a},${b},${cut},${h[0]}${h[1]}`;
  if (!gears.has(key)) gears.set(key, leathers({ a, b, h, cut }));
  return {
    body: 'm',
    skinHex: 0x15161a, // (a balaclava: nothing of the face shows round the visor)
    hairCol: no % 3,
    hair: 'bald',
    top: 'silks',
    topCol: a,
    bottom: 'breeches',
    botCol: a,
    shoes: 'boots',
    shoeCol: 0x17181b,
    gloveCol: 0x17181b,
    grip: true,
    gear: gears.get(key),
  };
}

/* human.js people have stiff ankles and wrists: feet and hands get a joint of their own (see saddle-smash) */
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
        const w = smooth(RIG.fo - 0.018, RIG.fo + 0.012, -down);
        if (w > 0) {
          si.setXYZW(i, 15 + arm, arm ? 12 : 10, 0, 0);
          sw.setXYZW(i, w, 1 - w, 0, 0);
        }
        continue;
      }
      if (y > 0.15 || Math.abs(p.getX(i)) > 0.22) continue;
      const w = 1 - smooth(0.085, 0.135, y);
      if (w <= 0) continue;
      si.setXYZW(i, p.getX(i) > 0 ? 13 : 14, si.getY(i) || si.getX(i), 0, 0);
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

/** A cloth laid over the back as it is, in the frame of the spine: made once for every kind of suit. */
const drapes = new Map();
function drape(P) {
  const G = P.mesh.geometry;
  if (drapes.has(G)) return drapes.get(G).clone();
  const [w, h, n, m, y0] = [0.27, 0.27, 12, 12, 0.225];
  const inv = P.skeleton.boneInverses[P.skeleton.bones.indexOf(P.spine)];
  const p = G.attributes.position;
  const ix = G.index;
  const tri = [];
  // (the skin of the back in its own frame)
  const v = Array.from({ length: p.count }, (_, i) => V().fromBufferAttribute(p, i).applyMatrix4(inv));
  for (let i = 0; i < ix.count; i += 3) {
    const [a, b, c] = [v[ix.getX(i)], v[ix.getX(i + 1)], v[ix.getX(i + 2)]];
    if (Math.max(a.z, b.z, c.z) > 0.02 || Math.max(a.y, b.y, c.y) < 0 || Math.min(a.y, b.y, c.y) > 0.5)
      continue;
    if (Math.min(Math.abs(a.x), Math.abs(b.x), Math.abs(c.x)) > 0.19) continue;
    tri.push([a, b, c]);
  }
  const g = new THREE.PlaneGeometry(w, h, n, m);
  const q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const [x, y] = [q.getX(i), q.getY(i) + y0];
    let z = 0;
    for (const [a, b, c] of tri) {
      const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(d) < 1e-9) continue;
      const l = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d;
      const k = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d;
      if (l < -0.001 || k < -0.001 || l + k > 1.001) continue;
      z = Math.min(z, l * a.z + k * b.z + (1 - l - k) * c.z);
    }
    q.setXYZ(i, x, y, z - 0.0035);
  }
  // seen from behind: left and right change places in the picture, and the front of it faces back
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  const id = g.index.array;
  for (let i = 0; i < id.length; i += 3) [id[i], id[i + 1]] = [id[i + 1], id[i]];
  g.computeVertexNormals();
  drapes.set(G, g);
  return g.clone();
}

/** Name and number across the back. */
function backPatch(o, P) {
  const t = REAL.canvas(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const word = (s, y, px, w) => {
      g.font = `italic 900 ${px}px "Exo 2", system-ui, sans-serif`;
      const k = Math.min(1, w / g.measureText(s).width);
      g.save();
      g.translate(128, y);
      g.scale(k, 1);
      g.strokeStyle = '#101114';
      g.lineWidth = px * 0.17;
      g.strokeText(s, 0, 0);
      g.fillStyle = '#f6f4ef';
      g.fillText(s, 0, 0);
      g.restore();
    };
    word(String(o.no), 160, 150, 220);
    word(String(o.code || ''), 48, 62, 220);
  });
  const g = drape(P);
  const m = REAL.patch(
    new THREE.MeshStandardMaterial({
      map: t,
      alphaTest: 0.5,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
    {},
  );
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.live = true;
  return { mesh, dispose: () => (t.dispose(), g.dispose(), m.dispose()) };
}

/**
 * o: { color, accent, no, code, near (every detail) }. The group goes into the bike's chassis; off the bike it goes
 * into the scene. Returns { group, P, update(body, dt, x), fall(...), tumble(dt, ground), mount(bike), knee, ... }.
 */
export function makeRider(o) {
  const def = o.def || {};
  const look = lookOf({
    color: o.color || def.color || '#c8141c',
    accent: o.accent || def.accent || '#f2f0ea',
    no: o.no,
  });
  const P = HUMAN.make(look, { keep: true, receive: true, far: !!o.far });
  giveAnkles(P);
  P.mesh.frustumCulled = false;
  P.mesh.userData.live = true;
  P.root.rotation.order = 'XYZ';
  P.head.position.y -= 0.042; // (hunched: no neck between helmet and collar)
  P.headC.scale.multiplyScalar(0.94);
  const group = new THREE.Group();
  group.add(P.root);
  let patch = null;
  if (!o.far) {
    patch = backPatch(o, P);
    P.spine.add(patch.mesh);
  }
  const pose = Array.from({ length: NJ }, () => V());
  const J = Array.from({ length: NJ }, () => V());
  const O = Array.from({ length: NJ }, () => V()); // where the points were (falling)
  const rest = new Float32Array(STICKS.length);
  // how far into each part of the pose, eased
  let [h, tk, br, dg, dgSide, lookX, cheer, sit, puff, down] = [0, 0, 0, 0, 1, 0, 0, 1, 0, 1]; // (down: a boot on the ground)
  let rag = false;
  const knee = V(); // the knee that is down, in the world
  const elbow = V();

  /** Writes the riding pose, in the bike's frame. */
  function ride(b, dt, x) {
    const lean = b.lean || 0;
    const t = x.t || 0;
    const u = b.u || 0;
    // off the inside early, back over the middle quickly
    const wantH = clamp((lean * 1.18) / 0.95, -1, 1) * smooth(5, 14, u);
    h = damp(h, wantH, 9, dt);
    const s = h < 0 ? 1 : -1; // the inside, as x: right lean goes to -x
    const a = Math.abs(h);
    tk = damp(tk, (b.tuck || 0) * (1 - a), 7, dt);
    br = damp(br, (b.brake || 0) * smooth(8, 25, u), 8, dt);
    sit = damp(sit, u < 3 && !x.set ? 1 : 0, 4, dt);
    down = damp(down, u < 5 ? 1 : 0, u < 5 ? 5 : 7, dt);
    cheer = damp(cheer, x.cheer || 0, 5, dt);
    // a leg hung out for balance on the way into a corner
    const wantD = br > 0.55 && u > 22 && a < 0.55 ? smooth(0.55, 0.8, br) : 0;
    if (wantD > 0.1 && dg < 0.15) dgSide = x.turn ? -Math.sign(x.turn) : s;
    dg = damp(dg, wantD, wantD ? 5 : 8, dt);
    puff = Math.sin(t * 2.1) * 0.004 * (1 + sit) + Math.sin(t * 31) * 0.0016 * clamp(u / 60);

    // how far the back leans forward from upright
    let fwd = 0.92 + tk * 0.54 - br * 0.22 * (1 - a) + a * 0.12;
    fwd += (0.42 - fwd) * sit;
    fwd += (0.34 - fwd) * cheer * 0.8;
    const px = s * a * 0.16;
    P_set(
      PELVIS,
      px,
      0.975 - a * 0.03 - tk * 0.03 + cheer * 0.12 + puff,
      -0.345 - tk * 0.045 + br * 0.075 * (1 - a) + a * 0.035,
    );
    const side = s * a * 0.5; // the trunk goes further over than the hips
    _t.set(Math.sin(side), Math.cos(fwd) * Math.cos(side), Math.sin(fwd) * Math.cos(side)).normalize();
    // the shoulders: dropped on the inside and turned into the bend
    _s.set(1, -s * a * 0.24, s * a * -0.3);
    _s.addScaledVector(_t, -_s.dot(_t)).normalize();
    pose[CHEST].copy(pose[PELVIS]).addScaledVector(_t, SPINE);
    pose[LSH].copy(pose[CHEST]).addScaledVector(_s, SHW);
    pose[RSH].copy(pose[CHEST]).addScaledVector(_s, -SHW);
    _a.copy(_t)
      .multiplyScalar(0.6)
      .add(_b.set(s * a * 0.2, 0.5, 0.2))
      .normalize();
    pose[HEAD].copy(pose[CHEST]).addScaledVector(_a, 0.24);
    // hips square to the bike, rolled a little into the bend
    _c.set(1, s * a * 0.1, s * a * -0.28).normalize();
    pose[LHIP].copy(pose[PELVIS]).addScaledVector(_c, HIPW);
    pose[RHIP].copy(pose[PELVIS]).addScaledVector(_c, -HIPW);
    // hands on the bars, feet on the pegs, balls of the feet
    const st = x.st || 0;
    for (const [ha, q] of [
      [LHA, 1],
      [RHA, -1],
    ])
      pose[ha].set(q * GRIPS.x, GRIPS.y, GRIPS.z - q * st * 0.2);
    for (const [ft, q] of [
      [LFT, 1],
      [RFT, -1],
    ]) {
      const inn = q === s ? a : 0;
      pose[ft].set(q * (PEGS.x + 0.012 + inn * 0.02), PEGS.y + 0.09, PEGS.z - 0.07);
      if (q === dgSide && dg > 0.01)
        pose[ft].lerp(_a.set(q * 0.43, 0.4, -0.06 + Math.sin(t * 9) * 0.015), dg);
      // standing still: a boot on the ground on the left, the other on the brake
      if (q === 1 && down > 0.01) pose[ft].lerp(_a.set(0.36, 0.09, -0.16), down);
    }
    if (cheer > 0.01) {
      // one fist to the sky, or a pat for the tank
      pose[RHA].lerp(
        _a.set(-0.34 + Math.sin(t * 9) * 0.05, 1.98 + Math.sin(t * 9) * 0.07, -0.1),
        smooth(0.1, 0.8, cheer),
      );
    } else if (sit > 0.6 && !x.hold) {
      // hands off the bars: one on the thigh, one on the tank
      const k = smooth(0.6, 1, sit);
      pose[LHA].lerp(_a.set(0.2, 0.93, -0.06), k);
      pose[RHA].lerp(_a.set(-0.13, 1.06, 0.08), k);
    }
    /* elbows and knees */
    for (const [sh, el, ha, q] of [
      [LSH, LEL, LHA, 1],
      [RSH, REL, RHA, -1],
    ]) {
      const inn = q === s ? a : 0;
      const out = q === s ? 0 : a;
      _a.set(
        q * (0.75 - tk * 0.35 + inn * 0.75 + out * 0.2),
        -0.95 + inn * 0.1 + out * 0.7,
        -0.35 - tk * 0.2,
      ).normalize();
      ik(pose[sh], pose[ha], UPPER, FORE, _a, pose[el]);
    }
    for (const [hp, kn, ft, q] of [
      [LHIP, LKN, LFT, 1],
      [RHIP, RKN, RFT, -1],
    ]) {
      const inn = q === s ? a : 0;
      _a.set(q * (0.24 + inn * 2.1 + (q === dgSide ? dg * 0.6 : 0)), 0.36 - inn * 0.28, 1).normalize();
      ik(pose[hp], pose[ft], THIGH, SHIN, _a, pose[kn]);
    }
    // whatever would go through the road stays on it (the bike leans about its tyres, on the ground)
    if (a > 0.35) {
      const [sn, cs] = [Math.sin(lean), Math.cos(lean)];
      const lift = 0.085 * (1 - cs);
      for (const [i, r, hp, l1, l2, end] of [
        [s > 0 ? LKN : RKN, 0.06, s > 0 ? LHIP : RHIP, THIGH, SHIN, s > 0 ? LFT : RFT],
        [s > 0 ? LEL : REL, 0.05, s > 0 ? LSH : RSH, UPPER, FORE, s > 0 ? LHA : RHA],
      ]) {
        const p = pose[i];
        const y = p.x * sn + p.y * cs + lift;
        if (y < r) {
          // turn it up about the line between its two ends until it just touches
          _a.copy(p);
          _a.x += sn * (r - y) * 1.6;
          _a.y += cs * (r - y) * 1.6;
          _b.lerpVectors(pose[hp], pose[end], 0.5);
          _a.sub(_b).normalize();
          ik(pose[hp], pose[end], l1, l2, _p1.copy(_a), p);
        }
      }
    }
    lookX = damp(lookX, s * a * 0.62 + (x.look || 0), 7, dt);
  }
  const P_set = (i, x, y, z) => pose[i].set(x, y, z);

  /** Puts the body where the points are. riding: 1 on the bike, 0 thrown off. */
  function draw(riding, lean) {
    // the trunk: up from the hips to between the shoulders, x across them
    _by.addVectors(J[LSH], J[RSH]).multiplyScalar(0.5).sub(J[PELVIS]).normalize();
    _s.subVectors(J[LSH], J[RSH]).normalize();
    basis(_s, _t.copy(_by), _Qt);
    // the back is round, not a board: the seat stays more upright than the shoulders
    const bend = riding ? 0.3 + tk * 0.28 - sit * 0.15 : 0.18;
    _Qh.copy(_Qt).multiply(_Q.setFromAxisAngle(_a.set(1, 0, 0), -bend));
    P.spine.quaternion.setFromAxisAngle(_a.set(1, 0, 0), bend);
    P.root.quaternion.copy(_Qh);
    _a.set(0, RIG.hipY * S, 0).applyQuaternion(_Qh);
    P.root.position.copy(J[PELVIS]).sub(_a);

    /* legs, in the frame of the hips */
    for (const [leg, kn, ft, s, i] of [
      [P.legL, LKN, LFT, 1, 0],
      [P.legR, RKN, RFT, -1, 1],
    ]) {
      _a.set(s * HIPW, 0, 0)
        .applyQuaternion(_Qh)
        .add(J[PELVIS]);
      _d.subVectors(J[kn], _a).normalize(); // thigh
      _t.subVectors(J[ft], J[kn]).normalize(); // shin
      _s.crossVectors(_d, _t);
      const side = _rs.set(1, 0, 0).applyQuaternion(_Qh);
      if (_s.lengthSq() < 0.0025 || (!riding && _s.dot(side) < 0)) _s.copy(side);
      basis(_s.normalize(), _by.copy(_d).negate(), _Q);
      leg.g.quaternion.copy(_Q2.copy(_Qh).invert()).multiply(_Q);
      const ang = Math.acos(clamp(_d.dot(_t), -1, 1));
      leg.knee.rotation.set(ang, 0, 0);
      const an = P.ankle[i];
      if (riding) {
        // toes on the peg, heels up and in; a leg that hangs out lets the toe drop
        const off = s === dgSide ? dg : 0;
        const inn = (h < 0 ? 1 : -1) === s ? Math.abs(h) : 0;
        _Q.multiply(_Q2.setFromAxisAngle(_rs.set(1, 0, 0), ang)).invert();
        _d.set(
          s * (0.1 + inn * 0.55),
          -0.5 + inn * 0.12 + off * 0.35 + (s > 0 ? down * 0.55 : 0),
          1,
        ).normalize();
        _s.crossVectors(UP, _d).normalize();
        _by.crossVectors(_d, _s);
        an.quaternion.copy(_Q.multiply(_Q2.setFromRotationMatrix(_m.makeBasis(_s, _by, _d))));
      } else an.rotation.set(0.35, 0, 0);
    }
    /* arms, in the frame of the chest */
    for (const [arm, el, ha, s, i] of [
      [P.armL, LEL, LHA, 1, 0],
      [P.armR, REL, RHA, -1, 1],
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
      const ang = -Math.acos(clamp(_d.dot(_t), -1, 1));
      arm.elbow.rotation.set(ang, 0, 0);
      const wrist = P.wrist[i];
      const free = s < 0 ? Math.max(cheer, sit) : sit;
      if (riding && free < 0.5) {
        // the fist closes round the grip, thumb on the inside; the bar runs a little back and down
        _rs.set(-s, 0.07, 0.42 * s * s * 0.45).normalize();
        _d.copy(_t).addScaledVector(_rs, -_t.dot(_rs));
        const hold = smooth(0.08, 0.35, _d.length()) * (1 - free * 2);
        _by.copy(_d).normalize().negate();
        _s.crossVectors(_by, _rs).normalize();
        _Q2.setFromRotationMatrix(_m.makeBasis(_s, _by, _rs));
        _Q.multiply(_rq.setFromAxisAngle(_rn.set(1, 0, 0), ang)).invert();
        wrist.quaternion.identity().slerp(_Q.multiply(_Q2), hold);
      } else wrist.quaternion.identity();
    }
    /* the head: eyes level and up the road, through the bend */
    if (riding) {
      _d.set(lookX, -0.06 - sit * 0.1 - tk * 0.62 + cheer * 0.1, 1).normalize();
      _by.set(Math.sin(lean) * 0.6, 1, 0).normalize(); // some way back towards the real upright
      _rs.crossVectors(_by, _d).normalize();
      _t.crossVectors(_d, _rs);
      _Q2.setFromRotationMatrix(_m.makeBasis(_rs, _t, _d));
      _Q.copy(_Qt).invert().multiply(_Q2);
      if (_Q.w < 0) _Q.set(-_Q.x, -_Q.y, -_Q.z, -_Q.w);
      const an = 2 * Math.acos(Math.min(1, _Q.w));
      P.head.quaternion.identity().slerp(_Q, Math.min(1, 1.18 / Math.max(an, 0.01)));
    } else P.head.rotation.set(0.1, 0, 0);
  }

  const rider = {
    group,
    P,
    J,
    knee,
    elbow,
    get rag() {
      return rag;
    },
    /** How far off the bike the rider hangs, -1..1 (+ = to the right). */
    get hang() {
      return h;
    },
    near(on) {
      HUMAN.near(P, on);
      P.mesh.castShadow = true;
      if (patch) patch.mesh.visible = on;
    },
    /** b: body of the bike (ride.js); x: { t, st (handlebar), turn (next corner), cheer, set (ready for the start), look } */
    update(b, dt, x = {}) {
      if (rag) return;
      ride(b, dt, x);
      for (let i = 0; i < NJ; i++) J[i].copy(pose[i]);
      draw(1, b.lean || 0);
    },
    /** Where the knee that is down touches, once the bike stands where it should. Returns how hard (0..1). */
    touching(b) {
      const a = Math.abs(h);
      if (rag || a < 0.8 || (b.u || 0) < 10) return 0;
      const s = h < 0 ? 1 : -1;
      group.updateWorldMatrix(true, false);
      knee.copy(J[s > 0 ? LKN : RKN]).applyMatrix4(group.matrixWorld);
      elbow.copy(J[s > 0 ? LEL : REL]).applyMatrix4(group.matrixWorld);
      return smooth(0.82, 0.97, Math.abs(b.lean || 0));
    },
    /**
     * Off the bike: v is the bike's speed (world, m/s), kind 'low' (slides away on the inside), 'high' (thrown over the
     * top) or 'wall'. up: which way the ground faces; side: unit vector to the outside of the lean.
     */
    fall(scene, v, kind, side) {
      if (rag) return;
      rag = true;
      group.updateWorldMatrix(true, false);
      for (let i = 0; i < NJ; i++) J[i].copy(pose[i]).applyMatrix4(group.matrixWorld);
      scene.add(group);
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      const dt = 1 / 60;
      const high = kind === 'high';
      for (let i = 0; i < NJ; i++) {
        const upper = i <= RHA;
        const j = 1 + (Math.random() - 0.5) * 0.05;
        _a.copy(v).multiplyScalar((high ? 0.9 : kind === 'wall' ? 0.55 : 0.94) * j);
        _a.y += high ? (upper ? 6.2 : 4.6) : kind === 'wall' ? 3 : 0.3;
        _a.addScaledVector(side, high ? (upper ? 3.4 : 0.6) : 0.8);
        if (high) _a.addScaledVector(v, upper ? 0.05 : -0.05);
        O[i].copy(J[i]).addScaledVector(_a, -dt);
      }
      for (let k = 0; k < STICKS.length; k++) rest[k] = J[STICKS[k][0]].distanceTo(J[STICKS[k][1]]);
    },
    /** Slides and rolls on. ground(x, z) → { y, mu }: height, and how much it grabs. */
    tumble(dt, ground) {
      if (!rag) return;
      const step = 1 / 60;
      let n = Math.min(4, Math.max(1, Math.round(dt / step)));
      while (n-- > 0) {
        for (let i = 0; i < NJ; i++) {
          const [p, q] = [J[i], O[i]];
          _a.subVectors(p, q).multiplyScalar(0.999);
          q.copy(p);
          p.add(_a);
          p.y -= 9.81 * step * step;
        }
        for (let it = 0; it < 7; it++) {
          for (let k = 0; k < STICKS.length; k++) {
            const [A, C] = [J[STICKS[k][0]], J[STICKS[k][1]]];
            _d.subVectors(C, A);
            const len = _d.length() || 1e-5;
            _d.multiplyScalar(((len - rest[k]) / len) * 0.5);
            A.add(_d);
            C.sub(_d);
          }
          // knees, elbows and back only fold so far
          for (const [a, b, min] of [
            [LHIP, LFT, 0.42],
            [RHIP, RFT, 0.42],
            [LSH, LHA, 0.24],
            [RSH, RHA, 0.24],
            [HEAD, PELVIS, 0.58],
            [LKN, RKN, 0.12],
            [LFT, RFT, 0.12],
          ]) {
            _d.subVectors(J[b], J[a]);
            const len = _d.length() || 1e-5;
            if (len < min) {
              _d.multiplyScalar(((len - min) / len) * 0.5);
              J[a].add(_d);
              J[b].sub(_d);
            }
          }
          for (let i = 0; i < NJ; i++) {
            const p = J[i];
            const g = ground(p.x, p.z);
            const y = g.y + SIZE[i];
            if (g.px || g.pz) {
              // (the air fence)
              p.x += g.px;
              p.z += g.pz;
              if (it === 6) O[i].lerp(p, 0.5);
            }
            if (p.y < y) {
              p.y = y;
              if (it === 6) {
                // leather on tarmac: it slows you down, grass a little more, gravel a lot
                const q = O[i];
                _a.set(p.x - q.x, 0, p.z - q.z);
                const l = _a.length();
                const cut = Math.min(l, g.mu * 9.81 * step * step * (1.4 + Math.random() * 0.8));
                if (l > 1e-6) {
                  q.x += (_a.x / l) * cut;
                  q.z += (_a.z / l) * cut;
                }
                if (q.y < p.y) q.y = p.y - Math.min(0.02, (p.y - q.y) * 0.25);
              }
            }
          }
        }
      }
      draw(0, 0);
    },
    /** Back on (a) bike. */
    mount(bike) {
      sharpAll(group);
      rag = false;
      h = tk = br = dg = 0;
      bike.chassis.add(group);
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
    },
    dispose() {
      if (patch) patch.dispose();
      HUMAN.dispose(P);
      group.removeFromParent();
    },
  };
  return rider;
}
