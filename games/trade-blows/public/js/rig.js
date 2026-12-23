/* global THREE, HUMAN */
// Turns a HUMAN (the shared people) into a dancer: a waist that bends in two places, ankles and wrists of their own,
// and a body that is placed by its hands and feet. A move says where those go; this works out every joint, keeps
// the soles on the floor and blends smoothly from whatever the body was doing before.
import { CH, rest, mirror } from './pose.js';
export { CH, rest, mirror };

const V3 = THREE.Vector3;
const Q4 = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const HIP = 0.95;
const THIGH = 0.45;
const SHIN = 0.42;
const UP = 0.27;
const FORE = 0.25;
const CHEST = 0.23; // the second bend of the back, above the hips
const NECK = 0.62;
const ANKLE = 0.08;
const BALL = 0.125; // the ball of the foot, ahead of the ankle
const HEEL = 0.05;
const REACH = THIGH + SHIN - 0.004;
const ARM = UP + FORE + 0.07; // shoulder to the heel of the hand on the floor

/* ---------------- the extra joints ---------------- */
/* Shares each vertex out to the new bones. Bones 0..12 are HUMAN's own (hips spine head eyes skirt, legs, arms); then
   13 chest, 14 15 ankles, 16 17 wrists, 18 the right eye (so that it can wink). */
function reskin(g, back) {
  if (g.userData.dance) return;
  g.userData.dance = true;
  const pos = g.attributes.position;
  const si = g.attributes.skinIndex;
  const sw = g.attributes.skinWeight;
  const v = new V3();
  const at = HIP + CHEST;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    let free = -1;
    for (let k = 0; k < 4; k++) if (!sw.array[i * 4 + k]) free = k;
    const give = (slot, bone, w) => {
      const n = i * 4 + slot;
      const all = sw.array[n];
      if (w >= 0.999) si.array[n] = bone;
      else if (w > 0.001 && free >= 0) {
        sw.array[n] = all * (1 - w);
        si.array[i * 4 + free] = bone;
        sw.array[i * 4 + free] = all * w;
        free = -1;
        for (let k = 0; k < 4; k++) if (!sw.array[i * 4 + k]) free = k;
      }
    };
    for (let k = 0; k < 4; k++) {
      if (!sw.array[i * 4 + k]) continue;
      const b = si.array[i * 4 + k];
      if (b === 1) give(k, 13, sstep(at - 0.11, at + 0.11, y));
      else if (b === 3 && pos.getX(i) < 0) si.array[i * 4 + k] = 18;
      else if (b === 6 || b === 8) give(k, b === 6 ? 14 : 15, sstep(ANKLE + 0.045, ANKLE - 0.005, y));
      else if (b === 10 || b === 12) {
        const l = v.fromBufferAttribute(pos, i).applyMatrix4(back[b === 10 ? 0 : 1]).y;
        give(k, b === 10 ? 16 : 17, sstep(-FORE + 0.028, -FORE - 0.02, l));
      }
    }
  }
  si.needsUpdate = sw.needsUpdate = true;
}

const _a = new V3();
const _b = new V3();
const _c = new V3();
const _d = new V3();
const _p = new V3();
const _u = new V3();
const _X = new V3();
const _Y = new V3();
const _Z = new V3();
const _m = new THREE.Matrix4();
const _q = new Q4();
const _q2 = new Q4();
const _q3 = new Q4();
const _e = new THREE.Euler();
const ID = new Q4();
const UPV = new V3(0, 1, 0);

/* Two bones from a joint to a target. at: the joint, to: the target, pole: which way the middle joint goes. bend +1
   for a knee, -1 for an elbow. Writes the upper bone's turn (in the parent's frame) and gives the bend. */
const lower = new Q4(); // the lower bone's turn in the root frame, after limb()
const [_hx, _hy, _hz, _hq] = [new V3(), new V3(), new V3(), new THREE.Quaternion()];
function limb(at, to, pole, parent, l1, l2, bend, out) {
  _d.subVectors(to, at);
  const L = clamp(_d.length(), Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.0015);
  _d.normalize();
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-6) _p.set(0, 0, bend).addScaledVector(_d, -bend * _d.z);
  _p.normalize();
  const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1);
  const k = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - L * L) / (2 * l1 * l2), -1, 1));
  _u.copy(_d)
    .multiplyScalar(ca)
    .addScaledVector(_p, Math.sqrt(1 - ca * ca));
  _Y.copy(_u).negate();
  _Z.copy(_p).addScaledVector(_u, -_p.dot(_u)).normalize().multiplyScalar(bend);
  _X.crossVectors(_Y, _Z);
  _m.makeBasis(_X, _Y, _Z);
  _q.setFromRotationMatrix(_m); // the upper bone, in the root frame
  out.copy(_q2.copy(parent).invert()).multiply(_q);
  lower.copy(_q).multiply(_q3.setFromAxisAngle(_a.set(1, 0, 0), k * bend));
  return k * bend;
}

const JOINTS = ['hips', 'spine', 'chest', 'neck', 'armL', 'elbL', 'handL', 'armR', 'elbR', 'handR', 'legL', 'kneeL', 'footL', 'legR', 'kneeR', 'footR']; // prettier-ignore

export class Dancer {
  constructor(look, o = {}) {
    const P = HUMAN.make(look, o);
    this.P = P;
    this.held = { L: null, R: null }; // the way a handle in that hand points, or nothing
    this.root = P.root;
    this.scale = o.scale || 0.95;
    P.root.scale.setScalar(this.scale);
    const G = () => new THREE.Group();
    const chest = G();
    chest.position.y = CHEST;
    P.spine.add(chest);
    for (const j of [P.head, P.armL.g, P.armR.g]) {
      j.position.y -= CHEST;
      chest.add(j);
    }
    const foot = (leg) => {
      const f = G();
      f.position.y = -SHIN;
      leg.knee.add(f);
      return f;
    };
    const hand = (arm) => {
      const h = G();
      h.position.y = -FORE;
      arm.elbow.add(h);
      return h;
    };
    const N = {
      hips: P.hips, spine: P.spine, chest, neck: P.head, armL: P.armL.g, elbL: P.armL.elbow, handL: hand(P.armL),
      armR: P.armR.g, elbR: P.armR.elbow, handR: hand(P.armR), legL: P.legL.g, kneeL: P.legL.knee,
      footL: foot(P.legL), legR: P.legR.g, kneeR: P.legR.knee, footR: foot(P.legR),
    }; // prettier-ignore
    this.N = N;
    this.eyeR = G();
    this.eyeR.position.copy(P.eyes.position);
    P.eyes.parent.add(this.eyeR);
    this.shX = N.armL.position.x;
    this.shY = N.armL.position.y;
    this.legX = N.legL.position.x;
    // bind again, with the new bones in the pose the skin was made in
    P.root.updateMatrixWorld(true);
    const inv = P.root.matrixWorld.clone().invert();
    const bones = [...P.skeleton.bones, chest, N.footL, N.footR, N.handL, N.handR, this.eyeR];
    const binds = bones.map((b) => new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert());
    P.skeleton.dispose();
    P.skeleton = new THREE.Skeleton(bones, binds);
    this.back = [binds[10], binds[12]];
    reskin(P.mesh.geometry, this.back);
    P.mesh.bind(P.skeleton, new THREE.Matrix4());
    // floor work throws arms and legs a long way out
    P.mesh.frustumCulled = false;
    this.c = rest();
    this.q = {}; // the turns the move asks for
    this.was = {}; // what is left of the pose before
    this.now = {}; // what was shown last
    for (const j of JOINTS) {
      this.q[j] = new Q4();
      this.was[j] = new Q4();
      this.now[j] = new Q4();
    }
    this.pos = new V3(0, HIP, 0);
    this.posWas = new V3();
    this.posNow = new V3(0, HIP, 0);
    this.shrug = [0, 0];
    this.mixT = 1;
    this.mixD = 0.3;
    this.blink = 1 + Math.random() * 3;
    this.low = 0;
    this.first = true;
  }
  near(on) {
    if (this.P.near === on) return;
    HUMAN.near(this.P, on);
    reskin(this.P.mesh.geometry, this.back);
  }
  dispose() {
    HUMAN.dispose(this.P);
  }
  /** Call when the move changes: the next poses start from where the body is now. */
  blend(sec = 0.28) {
    this.mixT = 0;
    this.mixD = sec;
    this.fresh = true;
  }
  /** Sets every joint from this.c. */
  pose(dt) {
    const { c, q, N } = this;
    const turn = _e;
    const eul = (o, p, w, r) => o.setFromEuler(turn.set(p, w, r, 'YXZ'));
    const spin = this.spin || (this.spin = new Q4());
    spin.setFromAxisAngle(UPV, c.ry);
    eul(q.hips, c.hp, c.hw, c.hr).premultiply(spin);
    if (c.hs) q.hips.multiply(_q.setFromAxisAngle(UPV, c.hs));
    eul(q.spine, c.sp, c.sw, c.sr);
    eul(q.chest, c.cp, c.cw, c.cr);
    eul(q.neck, c.np, c.nw, c.nr);
    const pos = this.pos.set(c.hx, HIP + c.hy, c.hz).applyQuaternion(spin);
    const qs = this.qs || (this.qs = new Q4());
    const qc = this.qc || (this.qc = new Q4());
    const qn = this.qn || (this.qn = new Q4());
    qs.copy(q.hips).multiply(q.spine);
    qc.copy(qs).multiply(q.chest);
    qn.copy(qc).multiply(q.neck);
    const chestAt = this.chestAt || (this.chestAt = new V3());
    const place = () => chestAt.set(0, CHEST, 0).applyQuaternion(qs).add(pos);
    place();
    /* lying, rolling, spinning on the head: whatever part of the body is lowest rests on the floor */
    if (c.gnd > 0) {
      let low = 9;
      const touch = (x, y, z, at, qq, r) => {
        low = Math.min(low, _a.set(x, y, z).applyQuaternion(qq).y + at.y - r);
      };
      for (const s of [-1, 1]) {
        touch(s * 0.09, -0.02, -0.03, pos, q.hips, 0.1);
        touch(s * 0.1, 0.18, 0, chestAt, qc, 0.105);
        touch(s * 0.15, 0.23, 0, chestAt, qc, 0.055);
      }
      touch(0, 0.02, 0.02, pos, q.hips, 0.1);
      touch(0, 0.1, 0.01, chestAt, qc, 0.11);
      _b.set(0, NECK - CHEST, 0)
        .applyQuaternion(qc)
        .add(chestAt);
      touch(0, 0.14, 0, _b, qn, 0.125);
      touch(0, 0.21, -0.02, _b, qn, 0.09);
      pos.y -= low * c.gnd;
      place();
    }
    /* feet planted out of reach pull the hips down; hands on the floor pull the shoulders to them */
    const foot = [this.foot('L', 1, spin, pos), this.foot('R', -1, spin, pos)];
    for (let i = 0; i < 2; i++) {
      const s = i ? 'R' : 'L';
      if (c[`f${s}b`] > 0.5) continue;
      _a.set((i ? -1 : 1) * this.legX, 0, 0)
        .applyQuaternion(q.hips)
        .add(pos);
      const flat = Math.hypot(foot[i].x - _a.x, foot[i].z - _a.z);
      const most = Math.sqrt(Math.max(0.01, REACH * REACH - flat * flat)) + foot[i].y;
      if (_a.y > most) pos.y -= (_a.y - most) * (1 - c[`f${s}b`] * 2);
    }
    place();
    const hand = [this.hand('L', 1, spin), this.hand('R', -1, spin)];
    for (let i = 0; i < 2; i++) {
      const w = c[i ? 'aRb' : 'aLb'];
      if (w < 0.5) continue;
      this.shoulder(i, _a);
      _b.subVectors(hand[i], _a);
      const far = _b.length() - (UP + FORE - 0.004);
      if (far > 0) {
        pos.addScaledVector(_b.normalize(), far * (w * 2 - 1) * 0.9);
        place();
      }
    }
    /* the limbs */
    for (let i = 0; i < 2; i++) {
      const S = i ? 'R' : 'L';
      const s = i ? -1 : 1;
      const b = c[`f${S}b`];
      const w = s * c[`f${S}w`];
      // hips to foot; the knee goes where the toes point
      _c.set((i ? -1 : 1) * this.legX, 0, 0)
        .applyQuaternion(q.hips)
        .add(pos);
      const out = c[`f${S}k`];
      _a.set(Math.sin(w + s * out), 0, Math.cos(w + s * out)).applyQuaternion(spin); // planted
      _b.set(s * Math.sin(out), 0.0, Math.cos(out)).applyQuaternion(q.hips); // in the air
      _b.lerp(_a, 0.62 * (1 - b)).y += 0.12 * (1 - b);
      const knee = limb(_c, foot[i], _b, q.hips, THIGH, SHIN, 1, q[`leg${S}`]);
      q[`knee${S}`].setFromAxisAngle(_a.set(1, 0, 0), knee);
      // the sole flat on the floor, or the foot simply hanging from the shin
      _q.setFromEuler(turn.set(c[`f${S}p`], w, 0, 'YXZ')).premultiply(spin);
      _q2.copy(lower).invert().multiply(_q);
      _q3.setFromEuler(turn.set(c[`f${S}f`] * 1.05, w * 0.5, 0, 'YXZ'));
      q[`foot${S}`].copy(_q2).slerp(_q3, b);
      // shoulder to hand
      const f = c[`a${S}b`];
      this.shoulder(i, _c);
      const e = c[`a${S}e`];
      const k = Math.abs(e);
      if (e >= 0) _b.set(s * (0.5 + 0.5 * k), -0.8 + 1.15 * k, -0.4 + 0.25 * k);
      else _b.set(s * (0.5 - 0.6 * k), -0.8, -0.4 + 0.3 * k);
      _b.normalize().applyQuaternion(qc);
      if (f > 0) {
        _a.set(_c.x - pos.x * 0.4 - hand[i].x * 0.6, 0.05, _c.z - pos.z * 0.4 - hand[i].z * 0.6);
        _a.add(_X.set(s * 0.25, 0, -0.25).applyQuaternion(qc)).normalize();
        _b.lerp(_a, f);
      }
      const held = f > 0.5 && this.held[S];
      if (held) {
        // a fist round a handle: the handle runs through the closed fingers, the knuckles in line with the forearm. First
        // as if the forearm went on into the fist, then once more to where that puts the wrist.
        limb(_c, hand[i], _b, qc, UP, FORE + 0.1, -1, q[`arm${S}`]);
        _hz.copy(held).applyQuaternion(spin).normalize();
        _hy.set(0, 1, 0).applyQuaternion(lower);
        _hy.addScaledVector(_hz, -_hy.dot(_hz));
        if (_hy.lengthSq() < 0.02) _hy.set(0, 1, 0).addScaledVector(_hz, -_hz.y);
        _hy.normalize();
        _hx.crossVectors(_hy, _hz);
        _hq.setFromRotationMatrix(_m.makeBasis(_hx, _hy, _hz));
        hand[i].addScaledVector(_hx, s * 0.024).addScaledVector(_hy, 0.1);
      }
      const el = limb(_c, hand[i], _b, qc, UP, FORE, -1, q[`arm${S}`]);
      q[`elb${S}`].setFromAxisAngle(_a.set(1, 0, 0), el);
      if (held) {
        q[`hand${S}`].copy(_q2.copy(lower).invert()).multiply(_hq);
        continue;
      }
      _q3.setFromEuler(turn.set(0, 0, -s * c[`a${S}h`], 'YXZ'));
      if (f > 0) {
        // the palm on the floor, fingers pointing away from the body
        _Y.set(hand[i].x - pos.x * 0.7, 0, hand[i].z - pos.z * 0.7);
        if (_Y.lengthSq() < 0.0004) _Y.set(0, 0, 1).applyQuaternion(spin);
        _Y.normalize().negate();
        _X.set(0, s, 0);
        _Z.crossVectors(_X, _Y);
        _m.makeBasis(_X, _Y, _Z);
        _q.setFromRotationMatrix(_m);
        _q2.copy(lower).invert().multiply(_q);
        q[`hand${S}`].copy(_q3).slerp(_q2, f);
      } else q[`hand${S}`].copy(_q3);
    }
    /* what is left of the last move fades out */
    if (this.first) {
      this.first = false;
      this.mixT = this.mixD;
    }
    if (this.fresh) {
      this.fresh = false;
      for (const j of JOINTS) this.was[j].copy(this.now[j]).multiply(_q.copy(q[j]).invert());
      this.posWas.subVectors(this.posNow, pos);
      if (this.posWas.length() > 1.2) this.posWas.set(0, 0, 0);
    }
    let left = 0;
    if (this.mixT < this.mixD) {
      this.mixT += dt;
      const t = clamp(this.mixT / this.mixD, 0, 1);
      left = 1 - t * t * t * (t * (t * 6 - 15) + 10);
    }
    for (const j of JOINTS) {
      const o = this.now[j];
      if (left > 0) o.copy(ID).slerp(this.was[j], left).multiply(q[j]);
      else o.copy(q[j]);
      N[j].quaternion.copy(o);
    }
    this.posNow.copy(pos).addScaledVector(this.posWas, left);
    N.hips.position.copy(this.posNow);
    for (let i = 0; i < 2; i++) {
      const v = c[i ? 'aRs' : 'aLs'];
      this.shrug[i] += (v - this.shrug[i]) * (1 - Math.exp(-24 * dt));
      N[i ? 'armR' : 'armL'].position.set((i ? -1 : 1) * this.shX, this.shY + this.shrug[i] * 0.05, 0);
    }
    /* never through the floor, whatever the blend made of it */
    this.low = this.lowest();
    if (this.low < 0) N.hips.position.y -= this.low;
    // eyes
    const P = this.P;
    this.blink -= dt;
    P.eyes.scale.y = this.blink < 0 ? Math.max(0.12, Math.abs(this.blink + 0.06) / 0.06) : 1;
    if (this.blink < -0.12) {
      this.blink = 1.5 + Math.random() * 3.5;
      P.eyes.scale.y = 1;
    }
    P.eyes.scale.y = Math.max(0.1, P.eyes.scale.y * (1 - c.ec));
    this.eyeR.scale.y = Math.max(0.1, P.eyes.scale.y * (1 - c.wk));
    P.skirtG.scale.z = 1.1;
  }
  shoulder(i, out) {
    const v = this.c[i ? 'aRs' : 'aLs'];
    return out
      .set((i ? -1 : 1) * this.shX, this.shY + v * 0.05, 0)
      .applyQuaternion(this.qc)
      .add(this.chestAt);
  }
  /** Where the ankle goes. */
  foot(S, s, spin, pos) {
    const c = this.c;
    const o = (this[`_f${S}`] ||= new V3());
    const p = c[`f${S}p`];
    const w = s * c[`f${S}w`];
    // it rolls over the ball of the foot, or back on the heel
    const d = p >= 0 ? BALL : -HEEL;
    o.set(0, ANKLE, -d).applyAxisAngle(_a.set(1, 0, 0), p);
    o.z += d;
    o.applyAxisAngle(UPV, w);
    o.x += s * c[`f${S}x`];
    o.y += c[`f${S}y`];
    o.z += c[`f${S}z`];
    o.applyQuaternion(spin);
    const b = c[`f${S}b`];
    if (b > 0) {
      _b.set(s * c[`f${S}x`], c[`f${S}y`], c[`f${S}z`])
        .applyQuaternion(this.q.hips)
        .add(pos);
      _b.y = Math.max(_b.y, 0.06);
      o.lerp(_b, b);
    }
    return o;
  }
  /** Where the wrist goes. */
  hand(S, s, spin) {
    const c = this.c;
    const o = (this[`_h${S}`] ||= new V3());
    const b = c[`a${S}b`];
    o.set(s * c[`a${S}x`], c[`a${S}y`], c[`a${S}z`]);
    if (b < 1) _b.copy(o).applyQuaternion(this.qc).add(this.chestAt);
    if (b > 0) {
      o.y = 0.03 + Math.max(0, o.y);
      o.applyQuaternion(spin);
      o.lerp(_b, 1 - b);
    } else o.copy(_b);
    o.y = Math.max(o.y, 0.03);
    return o;
  }
  /** The lowest point of the shown body, from its joints. */
  lowest() {
    const { N, now } = this;
    const at = N.hips.position;
    let low = 9;
    const hit = (v, r) => (low = Math.min(low, v.y - r));
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      _q.copy(now.hips);
      _c.set(s * this.legX, 0, 0)
        .applyQuaternion(_q)
        .add(at);
      _q.multiply(now[`leg${S}`]);
      _c.add(_a.set(0, -THIGH, 0).applyQuaternion(_q));
      hit(_c, 0.055); // knee
      _q.multiply(now[`knee${S}`]);
      _c.add(_a.set(0, -SHIN, 0).applyQuaternion(_q));
      _q.multiply(now[`foot${S}`]);
      hit(_b.set(0, -ANKLE, -HEEL).applyQuaternion(_q).add(_c), 0);
      hit(_b.set(0, -ANKLE, BALL).applyQuaternion(_q).add(_c), 0);
      hit(
        _b
          .set(0, -ANKLE + 0.03, BALL + 0.05)
          .applyQuaternion(_q)
          .add(_c),
        0.02,
      );
    }
    _q.copy(now.hips).multiply(now.spine);
    _d.set(0, CHEST, 0).applyQuaternion(_q).add(at);
    _q.multiply(now.chest);
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      _c.set(s * this.shX, this.shY, 0)
        .applyQuaternion(_q)
        .add(_d);
      _q2.copy(_q).multiply(now[`arm${S}`]);
      _c.add(_a.set(0, -UP, 0).applyQuaternion(_q2));
      hit(_c, 0.035); // elbow
      _q2.multiply(now[`elb${S}`]);
      _c.add(_a.set(0, -FORE, 0).applyQuaternion(_q2));
      hit(_c, 0.028); // wrist
    }
    hit(_b.set(0, NECK - CHEST, 0).applyQuaternion(_q).add(_d).add(_a.set(0, 0.17, 0).applyQuaternion(_q2.copy(_q).multiply(now.neck))), 0.11); // prettier-ignore
    hit(_a.copy(at), 0.09);
    return low;
  }
}
