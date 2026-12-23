// Where you watch from: behind the car, on its bonnet, in its seat, beside the circuit as on television, or walking
// round it before the start.
import { clamp, lerp, smooth, wrapA } from './track.js';

const V3 = THREE.Vector3;
const P = new V3();
const D = new V3();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const Q2 = new THREE.Quaternion();
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);
export const VIEWS = ['chase', 'close', 'hood', 'cockpit'];
export const VIEW_NAMES = { chase: 'Chase', close: 'Low chase', hood: 'Bonnet', cockpit: 'Cockpit' };

export class Cams {
  /** calm: less shaking, for people who would rather not. */
  constructor(G, camera, { calm = false } = {}) {
    Object.assign(this, { G, T: G.T, camera, calm });
    this.view = 'chase';
    this.back = false;
    this.yaw = null;
    this.kick = 0;
    this.t = 0;
    this.pan = new THREE.Vector2();
    this.head = { x: 0, y: 0, z: 0, yaw: 0 };
    this.zoom = 58;
    this.aim = new V3();
    this.post = null;
    this.inside = false;
    this.far = 6;
    this.spots = stands(G);
  }
  /** Start afresh: no gliding over from where it was. */
  cut() {
    this.yaw = null;
    this.post = null;
    this.head = { x: 0, y: 0, z: 0, yaw: 0 };
  }
  hit(v) {
    this.kick = Math.min(1, this.kick + v * 0.05);
  }
  lens(fov, near, dt, quick = 5) {
    const c = this.camera;
    this.zoom = dt ? this.zoom + (fov - this.zoom) * Math.min(1, dt * quick) : fov;
    // an upright phone needs a wider lens to see as much of the road
    const tall = c.aspect < 1 ? 1 + (1 - c.aspect) * 0.7 : 1;
    c.fov = Math.min(100, this.zoom * tall);
    c.near = near;
    c.updateProjectionMatrix();
  }
  shake(dt, k) {
    this.t += dt;
    this.kick = Math.max(0, this.kick - dt * 2.6);
    const s = (this.calm ? 0.25 : 1) * (k + this.kick * this.kick * 0.09);
    const t = this.t;
    this.sx = s * (Math.sin(t * 41) + Math.sin(t * 67.3 + 1)) * 0.5;
    this.sy = s * (Math.sin(t * 47.7 + 2) + Math.sin(t * 73.1)) * 0.5;
  }
  /**
   * With a car. st: its Stance; m: { speed, ax, ay, steer, rough, vx, vz, bend } (bend: how the road turns ahead, 1/m).
   */
  ride(st, m, dt) {
    const c = this.camera;
    const view = this.view;
    this.pan.set(0, 0);
    this.inside = false;
    const sp = m.speed;
    if (view === 'hood' || view === 'cockpit') {
      const seat = view === 'cockpit';
      this.inside = seat;
      this.shake(dt, (seat ? 0.0016 : 0.003) * (0.25 * Math.min(1, sp / 60) + m.rough * 1.6));
      const h = this.head;
      const k = Math.min(1, dt * 7);
      const g = this.calm ? 0.4 : 1;
      h.x += (clamp(-m.ay * 0.0017, -0.035, 0.035) * g - h.x) * k;
      h.z += (clamp(-m.ax * 0.0024, -0.03, 0.045) * g - h.z) * k;
      h.y += (clamp(-Math.abs(m.ay) * 0.0006, -0.012, 0) * g - h.y) * k;
      // eyes go to where the road goes
      const look = seat ? clamp(m.bend * 9 + m.steer * 0.35, -0.3, 0.3) * smooth(4, 20, sp) : 0;
      h.yaw += ((this.back ? 0 : look) - h.yaw) * Math.min(1, dt * 4);
      if (seat) P.set(0.36 + h.x + this.sx, 1.005 + h.y + this.sy, -0.16 + h.z);
      else P.set(this.sx, 0.965 + this.sy, 0.78);
      if (this.back) seat ? P.set(0, 1.0, -1.25) : P.set(0, 0.95, -2.0);
      P.applyMatrix4(st.m);
      c.position.copy(P);
      // the neck takes out part of what the body does
      E.set(0, st.yaw, 0, 'YXZ');
      Q.setFromEuler(E).slerp(st.q, seat ? 0.72 : 0.9);
      E.set(
        seat ? 0.045 : 0.035,
        h.yaw + (this.back ? Math.PI : 0),
        seat ? clamp(m.ay * 0.0011, -0.02, 0.02) * g : 0,
        'YXZ',
      );
      Q.multiply(Q2.setFromEuler(E));
      c.quaternion.copy(Q).multiply(HALF_TURN);
      this.lens((seat ? 60 : 62) + Math.min(9, sp * 0.1), seat ? 0.09 : 0.16, dt);
      this.far = 0;
      return;
    }
    /* behind it */
    const low = view === 'close';
    this.shake(dt, 0.02 * (0.22 * Math.min(1, sp / 65) ** 2 + m.rough * 0.7));
    // look where the car goes, not only where it points: a slide shows
    const way = sp > 4 ? Math.atan2(m.vx, m.vz) : st.yaw;
    const slip = clamp(wrapA(way - st.yaw), -0.6, 0.6) * smooth(4, 12, sp) * (m.vF < 0 ? 0 : 1);
    const want = wrapA(st.yaw + slip * 0.55);
    if (this.yaw === null) Object.assign(this, { yaw: want, y: st.pos.y, pull: 0, side: 0 });
    this.yaw = wrapA(this.yaw + wrapA(want - this.yaw) * (1 - Math.exp(-dt * (low ? 11 : 8.5))));
    this.y += (st.pos.y - this.y) * (1 - Math.exp(-dt * 14));
    this.pull += (clamp(m.ax * 0.045, -0.42, 0.5) - this.pull) * Math.min(1, dt * 4);
    this.side += (clamp(m.ay * 0.018, -0.3, 0.3) - this.side) * Math.min(1, dt * 3);
    const turn = this.back ? Math.PI : 0;
    const a = this.yaw + turn;
    const dist = (low ? 4.55 : 5.7) + this.pull * (this.back ? 0 : 1);
    const high = low ? 1.18 : 1.78;
    D.set(Math.sin(a), 0, Math.cos(a));
    P.copy(st.pos).setY(this.y).addScaledVector(D, -dist);
    P.x += D.z * this.side;
    P.z -= D.x * this.side;
    P.y += high;
    this.keepIn(P);
    c.position.copy(P);
    P.x += this.sx * 0.4;
    P.y += this.sy;
    const f = low ? 5 : 4.2;
    this.aim
      .copy(st.pos)
      .setY(this.y + (low ? 0.86 : 0.98))
      .addScaledVector(D, f);
    this.aim.x += this.sx;
    this.aim.y += this.sy;
    c.up.set(0, 1, 0);
    c.lookAt(this.aim);
    c.rotateZ(clamp(-m.ay * 0.0009, -0.02, 0.02) * (this.calm ? 0 : 1));
    this.lens((low ? 55 : 53) + Math.min(15, sp * 0.19), 0.3, dt);
    this.far = dist - 1.5;
  }
  /** Not through a wall or under the ground. */
  keepIn(p) {
    const { G, T } = this;
    const q = G.near(p.x, p.z);
    if (!q) return;
    const s = q.lat >= 0 ? 0 : 1;
    const most = T.wall[s][q.i] - 0.45;
    const over = Math.abs(q.lat) - most;
    if (over > 0) {
      const sg = s ? -1 : 1;
      p.x -= T.LX[q.i] * sg * over;
      p.z -= T.LZ[q.i] * sg * over;
      p.y += Math.min(0.5, over * 0.25);
    }
    p.y = Math.max(p.y, G.stand(p.x, p.z) + 0.45);
  }
  /** As on television: from posts round the circuit, now and then from the air or from the car. */
  tv(st, m, dt, dist) {
    const { T, camera: c } = this;
    this.inside = false;
    const s = ((dist % T.length) + T.length) % T.length;
    let post = this.post;
    const ahead = (q) => {
      let d = q.s - s;
      if (d > T.length / 2) d -= T.length;
      if (d < -T.length / 2) d += T.length;
      return d;
    };
    if (!post || ahead(post) < -post.past || ahead(post) > post.reach + 60) {
      let best = null;
      for (const q of this.spots) {
        const d = ahead(q);
        if (d > -10 && (!best || d < ahead(best))) best = q;
      }
      post = this.post = best;
      this.fresh = true;
    }
    this.shake(dt, 0);
    const before = this.fresh ? null : c.quaternion.clone();
    if (post.kind === 'air') {
      this.fly = (this.fly || 0) + dt;
      const a = st.yaw + 2.5 + Math.sin(this.fly * 0.25) * 0.35;
      P.set(st.pos.x - Math.sin(a) * 17, st.pos.y + 9.5, st.pos.z - Math.cos(a) * 17);
      if (this.fresh) c.position.copy(P);
      c.position.lerp(P, Math.min(1, dt * 2.6));
    } else c.position.set(post.x, post.y, post.z);
    P.copy(st.pos);
    P.y += 0.55;
    P.x += m.vx * 0.05;
    P.z += m.vz * 0.05;
    if (this.fresh) this.aim.copy(P);
    this.aim.lerp(P, 1 - Math.exp(-dt * 16));
    c.up.set(0, 1, 0);
    c.lookAt(this.aim);
    const d = c.position.distanceTo(st.pos);
    this.far = d;
    const fov = post.kind === 'air' ? 40 : clamp((2 * Math.atan(6.2 / d) * 180) / Math.PI, 7, 52);
    if (this.fresh) this.zoom = fov;
    this.lens(fov, 0.3, dt, 3);
    // how fast the picture slides by, for the blur of the background
    this.pan.set(0, 0);
    if (before && dt > 0) {
      D.set(0, 0, -1).applyQuaternion(before).multiplyScalar(100).add(c.position).project(c);
      const k = (0.42 / 60 / Math.max(dt, 1 / 240)) * 0.5;
      this.pan.set(clamp(D.x * k, -0.05, 0.05), clamp(D.y * k, -0.03, 0.03));
    }
    this.fresh = false;
  }
  /** Slowly round a car that stands still. free: [x, y] how far the middle of the free part of the screen lies from the middle (-1..1). */
  round(st, t, free = [0, 0], { from = 0, wide = 1 } = {}) {
    const c = this.camera;
    this.inside = false;
    this.pan.set(0, 0);
    const a = st.yaw + from + Math.sin(t * 0.11) * 0.75;
    const up = 1.02 + Math.sin(t * 0.073 + 1) * 0.42;
    const r = 6.3 * wide * Math.max(1, 1.25 / Math.max(0.6, c.aspect));
    P.set(st.pos.x + Math.sin(a) * r, st.pos.y + up, st.pos.z + Math.cos(a) * r);
    this.keepIn(P);
    c.position.copy(P);
    c.up.set(0, 1, 0);
    this.aim.copy(st.pos);
    this.aim.y += 0.56;
    c.lookAt(this.aim);
    this.lens(38, 0.3, 0);
    // the car stands in the middle of what the menu leaves free
    c.projectionMatrix.elements[8] = -free[0];
    c.projectionMatrix.elements[9] = -free[1];
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.far = r;
  }
  /** Along the grid before the lights come on; k 0..1. */
  grid(st, k) {
    const c = this.camera;
    this.inside = false;
    this.pan.set(0, 0);
    const u = k * k * (3 - 2 * k);
    const a = st.yaw;
    const f = lerp(9.5, 4.6, u);
    const l = lerp(4.1, 2.5, u);
    P.set(
      st.pos.x + Math.sin(a) * f + Math.cos(a) * l,
      st.pos.y + lerp(0.55, 0.95, u),
      st.pos.z + Math.cos(a) * f - Math.sin(a) * l,
    );
    this.keepIn(P);
    c.position.copy(P);
    c.up.set(0, 1, 0);
    this.aim.copy(st.pos);
    this.aim.y += 0.62;
    c.lookAt(this.aim);
    this.lens(lerp(44, 38, u), 0.3, 0);
    this.far = 6;
  }
}

/** Posts for the cameras round the circuit: outside the corners, and along the straights. */
function stands(G) {
  const { T } = G;
  const out = [];
  let n = 0;
  for (let s = 60; s < T.length - 60; s += 118, n++) {
    const i = T.at(s);
    // the outside of the bend, where cars come towards you
    const side = Math.abs(T.K[i]) > 0.002 ? (T.K[i] > 0 ? 1 : 0) : n % 2;
    const sg = side ? -1 : 1;
    if (n % 6 === 4) {
      out.push({ s, kind: 'air', past: 90, reach: 160 });
      continue;
    }
    const pit = !side && (s < 290 || s > T.length - 160);
    // (their lenses look through a gap in the fence: nothing hangs before them)
    const lat = sg * (T.wall[side][i] - 0.12);
    const p = G.spot(s, lat);
    const up = pit ? 1.9 : [2.3, 1.75, 4.4][n % 3];
    out.push({ s, kind: 'post', x: p.x, y: p.y + up, z: p.z, past: 46, reach: 150 });
  }
  return out;
}
