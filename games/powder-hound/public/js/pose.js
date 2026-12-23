// How the rider's bones move. A pose is a short list of numbers (where the hips are, how the back turns, where the
// hands reach); solve() works out every bone from it: the legs always end in the bindings, the arms bend at the elbow.
// Pure maths, no drawing. Frame: standing sideways, facing +x (toe edge), nose at -z, the board's base at y = 0.
import { BONES, JOINTS as J } from './bones.js';

const V = (a) => new THREE.Vector3(...a);
const REST = Object.fromEntries(BONES.map((b) => [b, V(J[b])]));
const N = BONES.length;
const at = Object.fromEntries(BONES.map((b, i) => [b, i]));

/** Every number of a pose, standing relaxed. Angles in radians; hands from their shoulder, in the chest's frame. */
export const STAND = {
  hx: -0.02, // hips: towards the toes, up, towards the tail
  hy: 0.86,
  hz: 0.02,
  yaw: 0.35, // hips turned downhill
  pitch: 0.25, // bent forward
  roll: 0,
  sYaw: 0.55, // and the back on top of them
  sPitch: 0.25,
  sRoll: 0,
  nYaw: 0.55, // the head
  nPitch: -0.3,
  nRoll: 0,
  lx: 0.12, // front hand
  ly: -0.36,
  lz: -0.32,
  rx: 0.06, // back hand
  ry: -0.36,
  rz: 0.34,
  lg: 0, // front hand holds the board (0..1), and where: toe edge x, along z
  lgx: 0.13,
  lgz: 0,
  rg: 0,
  rgx: 0.13,
  rgz: 0,
  kneeL: 0.1, // knees pushed outwards
  kneeR: 0.1,
  tweak: 0, // the board pushed forward (+) or back in the air
  bone: 0, // the back leg straightened, the front one pulled up (+), or the other way
};
const KEYS = Object.keys(STAND);
export const POSE_KEYS = KEYS;
const p = (o, from = STAND) => ({ ...from, ...o });

const RIDE = p({ hy: 0.72, hx: -0.05, pitch: 0.42, sPitch: 0.34, nPitch: -0.52 });
export const POSES = {
  stand: STAND,
  ride: RIDE,
  // crouched small out of the wind
  tuck: p({
    hx: -0.13,
    hy: 0.53,
    hz: 0.03,
    yaw: 0.6,
    pitch: 0.85,
    sYaw: 0.6,
    sPitch: 0.5,
    nYaw: 0.35,
    nPitch: -1.05,
    lx: 0.34,
    ly: -0.24,
    lz: 0.02,
    rx: 0.3,
    ry: -0.3,
    rz: 0.02,
  }),
  // toe edge: hips over the edge, chest to the hill, the leading hand feeling for the snow
  toe: p({
    hx: 0.07,
    hy: 0.6,
    hz: 0.05,
    yaw: 0.55,
    pitch: 0.55,
    roll: 0.05,
    sYaw: 0.5,
    sPitch: 0.45,
    sRoll: -0.12,
    nYaw: 0.5,
    nPitch: -0.75,
    lx: 0.3,
    ly: -0.46,
    lz: -0.12,
    rx: 0.12,
    ry: -0.34,
    rz: 0.42,
    kneeL: 0.2,
  }),
  // heel edge: sitting back over it, arms forward
  heel: p({
    hx: -0.3,
    hy: 0.55,
    hz: 0.04,
    yaw: 0.55,
    pitch: 0.72,
    sYaw: 0.5,
    sPitch: 0.42,
    sRoll: 0.06,
    nYaw: 0.5,
    nPitch: -0.62,
    lx: 0.4,
    ly: -0.12,
    lz: -0.32,
    rx: 0.02,
    ry: -0.42,
    rz: 0.36,
  }),
  // skidding to slow down
  brake: p({
    hx: -0.32,
    hy: 0.6,
    yaw: 0.1,
    pitch: 0.7,
    sYaw: 0.15,
    sPitch: 0.35,
    nYaw: 0.9,
    nPitch: -0.55,
    lx: 0.4,
    ly: -0.05,
    lz: -0.38,
    rx: 0.38,
    ry: -0.08,
    rz: 0.4,
  }),
  // loading the board before a jump, and the pop itself
  load: p({
    hx: -0.12,
    hy: 0.5,
    hz: 0.09,
    pitch: 0.75,
    sPitch: 0.45,
    nPitch: -0.8,
    lx: 0.1,
    ly: -0.42,
    lz: -0.3,
    rx: -0.05,
    ry: -0.4,
    rz: 0.36,
  }),
  pop: p({
    hy: 0.88,
    hz: 0.06,
    pitch: 0.1,
    sPitch: 0.08,
    nPitch: -0.15,
    lx: 0.2,
    ly: 0.12,
    lz: -0.46,
    rx: 0.1,
    ry: 0.02,
    rz: 0.48,
  }),
  // flying: knees up, arms wide
  air: p({
    hx: -0.1,
    hy: 0.6,
    hz: 0.02,
    pitch: 0.55,
    sPitch: 0.4,
    nPitch: -0.45,
    lx: 0.12,
    ly: -0.02,
    lz: -0.5,
    rx: 0.02,
    ry: 0.04,
    rz: 0.5,
    kneeL: 0.25,
    kneeR: 0.25,
  }),
  ball: p({
    hx: -0.12,
    hy: 0.47,
    yaw: 0.2,
    pitch: 0.85,
    sYaw: 0.25,
    sPitch: 0.6,
    nYaw: 0.3,
    nPitch: 0.1,
    lx: 0.34,
    ly: -0.3,
    lz: 0.0,
    rx: 0.34,
    ry: -0.3,
    rz: 0.0,
    kneeL: 0.3,
    kneeR: 0.3,
  }),
  // grabs, by the hand and where it holds the board
  indy: p({
    hx: -0.1,
    hy: 0.45,
    yaw: 0.05,
    pitch: 0.8,
    sYaw: 0.1,
    sPitch: 0.5,
    sRoll: 0.12,
    nYaw: 0.7,
    nPitch: -0.55,
    lx: 0.05,
    ly: 0.34,
    lz: -0.42,
    rg: 1,
    rgx: 0.12,
    rgz: 0.03,
    kneeL: 0.35,
    kneeR: 0.35,
    bone: 0.35,
  }),
  melon: p({
    hx: 0.05,
    hy: 0.45,
    yaw: 0.35,
    pitch: 0.55,
    sYaw: 0.35,
    sPitch: 0.45,
    sRoll: -0.18,
    nYaw: 0.4,
    nPitch: -0.45,
    lg: 1,
    lgx: -0.13,
    lgz: -0.06,
    rx: 0.06,
    ry: 0.36,
    rz: 0.4,
    kneeL: 0.4,
    kneeR: 0.4,
    tweak: 0.25,
  }),
  method: p({
    hx: 0.2,
    hy: 0.5,
    yaw: 0.35,
    pitch: 0.1,
    sYaw: 0.4,
    sPitch: -0.05,
    sRoll: -0.2,
    nYaw: 0.5,
    nPitch: -0.3,
    lg: 1,
    lgx: -0.13,
    lgz: -0.1,
    rx: 0.02,
    ry: 0.42,
    rz: 0.36,
    kneeL: 0.3,
    kneeR: 0.3,
    tweak: -0.75,
  }),
  tail: p({
    hx: -0.05,
    hy: 0.47,
    hz: 0.12,
    yaw: -0.1,
    pitch: 0.6,
    sYaw: 0.0,
    sPitch: 0.4,
    sRoll: 0.4,
    nYaw: 0.95,
    nPitch: -0.35,
    lx: 0.06,
    ly: 0.28,
    lz: -0.46,
    rg: 1,
    rgx: 0.02,
    rgz: 0.7,
    kneeL: 0.3,
    kneeR: 0.4,
    bone: -0.5,
  }),
  nose: p({
    hx: -0.05,
    hy: 0.47,
    hz: -0.1,
    yaw: 0.45,
    pitch: 0.65,
    sYaw: 0.4,
    sPitch: 0.4,
    sRoll: -0.4,
    nYaw: 0.4,
    nPitch: -0.35,
    lg: 1,
    lgx: 0.02,
    lgz: -0.7,
    rx: 0.02,
    ry: 0.3,
    rz: 0.46,
    kneeL: 0.4,
    kneeR: 0.3,
    bone: 0.6,
  }),
  stale: p({
    hx: -0.02,
    hy: 0.45,
    yaw: -0.15,
    pitch: 0.55,
    sYaw: -0.1,
    sPitch: 0.45,
    sRoll: 0.25,
    nYaw: 1.0,
    nPitch: -0.4,
    lx: 0.1,
    ly: 0.36,
    lz: -0.4,
    rg: 1,
    rgx: -0.13,
    rgz: 0.02,
    kneeL: 0.5,
    kneeR: 0.3,
    tweak: 0.4,
    bone: 0.4,
  }),
  // coming down hard, and getting up again
  land: p({
    hx: -0.16,
    hy: 0.44,
    pitch: 0.8,
    sPitch: 0.45,
    nPitch: -0.75,
    lx: 0.24,
    ly: -0.12,
    lz: -0.46,
    rx: 0.12,
    ry: -0.1,
    rz: 0.48,
  }),
  flail: p({
    hx: 0.0,
    hy: 0.62,
    yaw: 0.2,
    pitch: 0.1,
    sYaw: 0.1,
    sPitch: -0.2,
    nPitch: 0.2,
    lx: 0.05,
    ly: 0.42,
    lz: -0.32,
    rx: 0.1,
    ry: 0.36,
    rz: 0.38,
    kneeL: 0.5,
    kneeR: 0.1,
  }),
  sit: p({
    hx: -0.42,
    hy: 0.2,
    yaw: 0.1,
    pitch: -0.1,
    sYaw: 0.1,
    sPitch: 0.35,
    nYaw: 0.6,
    nPitch: -0.2,
    lx: -0.12,
    ly: -0.42,
    lz: -0.3,
    rx: -0.1,
    ry: -0.42,
    rz: 0.3,
  }),
  cheer: p({
    hy: 0.82,
    yaw: 0.5,
    pitch: 0.05,
    sPitch: -0.05,
    nPitch: -0.1,
    lx: 0.06,
    ly: 0.5,
    lz: -0.2,
    rx: 0.06,
    ry: 0.5,
    rz: 0.2,
  }),
};

/** Moves a pose towards another one: `rate` a second, the same at any number of pictures a second. */
export function ease(pose, to, rate, dt) {
  const k = 1 - Math.exp(-rate * dt);
  for (const n of KEYS) pose[n] += (to[n] - pose[n]) * k;
  return pose;
}
export function mix(out, a, b, k) {
  for (const n of KEYS) out[n] = a[n] + (b[n] - a[n]) * k;
  return out;
}

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const dir = new THREE.Vector3();
const pole = new THREE.Vector3();
const mid = new THREE.Vector3();
const hand = new THREE.Vector3();
const e = new THREE.Euler();
const m4 = new THREE.Matrix4();
/** The turn that lays the y axis along d with the x axis as near as it can be to `side`. */
function frame(q, d, side) {
  v1.copy(d).normalize();
  v2.copy(side).addScaledVector(v1, -side.dot(v1));
  if (v2.lengthSq() < 1e-8) v2.set(v1.y, -v1.x, 0.001);
  v2.normalize();
  v3.crossVectors(v2, v1);
  return q.setFromRotationMatrix(m4.makeBasis(v2, v1, v3));
}
/** Two bones that reach from a to b: finds the joint between them, bent towards `to`. */
function bend(out, a, b, l1, l2, to) {
  dir.subVectors(b, a);
  let d = dir.length() || 1e-6;
  dir.divideScalar(d);
  d = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.02, d));
  const x = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  v4.copy(to).addScaledVector(dir, -to.dot(dir)).normalize();
  return out.copy(a).addScaledVector(dir, x).addScaledVector(v4, h);
}
const LIMB = {};
for (const s of ['L', 'R'])
  for (const [k, a, b, c, side] of [
    ['leg', `leg${s}`, `shin${s}`, `foot${s}`, V([1, 0, 0])],
    ['arm', `arm${s}`, `fore${s}`, `hand${s}`, V([-1, -0.6, 0])],
  ]) {
    const d1 = REST[b].clone().sub(REST[a]);
    const d2 = REST[c].clone().sub(REST[b]);
    LIMB[k + s] = {
      a: at[a],
      b: at[b],
      c: at[c],
      l1: d1.length(),
      l2: d2.length(),
      q1: frame(new THREE.Quaternion(), d1, side).clone().invert(),
      q2: frame(new THREE.Quaternion(), d2, side).clone().invert(),
      rest: REST[a],
    };
  }

export function makeBones() {
  return {
    pos: BONES.map(() => new THREE.Vector3()),
    rot: BONES.map(() => new THREE.Quaternion()),
    out: new Float32Array(N * 12), // three rows of four for each bone, ready for the shader
  };
}
const joint = (B, parent, child) => {
  const o = v1.copy(REST[BONES[child]]).sub(REST[BONES[parent]]).applyQuaternion(B.rot[parent]);
  return B.pos[child].copy(B.pos[parent]).add(o);
};
const qa = new THREE.Quaternion();
const bend2 = new THREE.Quaternion();

/** Places all bones for a pose. root: position and quaternion of the board in the world; lean: board tilt on its edge. */
export function solve(B, o, rootPos, rootRot) {
  const b = at.board;
  // (all worked out standing at the root, then carried into the world)
  B.pos[b].set(0, 0, 0);
  B.rot[b].setFromEuler(e.set(0, 0, 0));
  // in the air the legs can push the board about under the body
  if (o.tweak || o.bone) {
    B.rot[b].setFromEuler(e.set(-o.bone * 0.42, o.tweak * 0.35, -o.tweak * 0.95, 'YZX'));
    B.pos[b].set(-o.tweak * 0.12, Math.abs(o.tweak) * 0.05, 0);
  }
  const h = at.hips;
  B.pos[h].set(o.hx, o.hy, o.hz);
  // turn first, then bend forward over the way the hips face
  B.rot[h].setFromEuler(e.set(o.roll, o.yaw, -o.pitch, 'YZX'));
  const s = at.spine;
  joint(B, h, s);
  B.rot[s].setFromEuler(e.set(o.sRoll * 0.5, o.sYaw * 0.45, -o.sPitch * 0.5, 'YZX')).premultiply(B.rot[h]);
  const c = at.chest;
  joint(B, s, c);
  B.rot[c].setFromEuler(e.set(o.sRoll * 0.5, o.sYaw * 0.55, -o.sPitch * 0.5, 'YZX')).premultiply(B.rot[s]);
  const n = at.head;
  joint(B, c, n);
  B.rot[n].setFromEuler(e.set(o.nRoll, o.nYaw, -o.nPitch, 'YZX')).premultiply(B.rot[c]);
  for (const [side, k] of [
    ['L', -1],
    ['R', 1],
  ]) {
    // legs
    const l = LIMB[`leg${side}`];
    joint(B, h, l.a);
    B.pos[l.c].copy(REST[`foot${side}`]).applyQuaternion(B.rot[b]).add(B.pos[b]);
    B.rot[l.c].copy(B.rot[b]);
    pole.set(1, 0.12, k * (o[`knee${side}`] + 0.12)).applyQuaternion(B.rot[b]);
    limb(B, l, pole, 1);
    // arms
    const a = LIMB[`arm${side}`];
    joint(B, c, a.a);
    const L = side === 'L';
    hand
      .set(L ? o.lx : o.rx, L ? o.ly : o.ry, L ? o.lz : o.rz)
      .applyQuaternion(B.rot[c])
      .add(B.pos[a.a]);
    const g = L ? o.lg : o.rg;
    if (g > 0.001) {
      // (the glove closes round the edge: the wrist stays a hand's length above it)
      v4.set(L ? o.lgx : o.rgx, 0.05, L ? o.lgz : o.rgz);
      v4.applyQuaternion(B.rot[b]).add(B.pos[b]);
      v2.subVectors(B.pos[a.a], v4).normalize().multiplyScalar(0.1);
      hand.lerp(v4.add(v2), g);
    }
    B.pos[a.c].copy(hand);
    pole.set(-0.75, -0.75, k * 0.55).applyQuaternion(B.rot[c]);
    limb(B, a, pole, -1);
    // the wrist gives a little with the forearm
    B.rot[a.c].copy(B.rot[a.b]);
  }
  // into the world
  for (let i = 0; i < N; i++) {
    B.pos[i].applyQuaternion(rootRot).add(rootPos);
    B.rot[i].premultiply(rootRot);
    const { x, y, z, w } = B.rot[i];
    const r = REST[BONES[i]];
    const P = B.pos[i];
    const m = B.out;
    const k = i * 12;
    m[k] = 1 - 2 * (y * y + z * z);
    m[k + 1] = 2 * (x * y - w * z);
    m[k + 2] = 2 * (x * z + w * y);
    m[k + 4] = 2 * (x * y + w * z);
    m[k + 5] = 1 - 2 * (x * x + z * z);
    m[k + 6] = 2 * (y * z - w * x);
    m[k + 8] = 2 * (x * z - w * y);
    m[k + 9] = 2 * (y * z + w * x);
    m[k + 10] = 1 - 2 * (x * x + y * y);
    m[k + 3] = P.x - (m[k] * r.x + m[k + 1] * r.y + m[k + 2] * r.z);
    m[k + 7] = P.y - (m[k + 4] * r.x + m[k + 5] * r.y + m[k + 6] * r.z);
    m[k + 11] = P.z - (m[k + 8] * r.x + m[k + 9] * r.y + m[k + 10] * r.z);
  }
  return B;
}
function limb(B, l, to, sign) {
  const A = B.pos[l.a];
  const C = B.pos[l.c];
  bend(mid, A, C, l.l1, l.l2, to);
  B.pos[l.b].copy(mid);
  // too far to reach: the end comes along
  dir.subVectors(C, mid);
  if (sign < 0) C.copy(mid).addScaledVector(dir.normalize(), l.l2);
  hand.subVectors(mid, A);
  frame(qa, hand, to);
  B.rot[l.a].multiplyQuaternions(qa, l.q1);
  hand.subVectors(C, mid);
  frame(bend2, hand, to);
  B.rot[l.b].multiplyQuaternions(bend2, l.q2);
}
export const BONE = at;
