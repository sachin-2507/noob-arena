// From the numbers of the physics to a car that stands, leans, dives and squats on its wheels. One car at one moment is
// FIELDS numbers in a row, so a whole race can be kept and looked at again.
import { AXLE } from './body.js';
import { clamp, lerp, wrapA } from './track.js';

export const F = {
  x: 0, y: 1, z: 2, yaw: 3, pitch: 4, roll: 5, steer: 6, rpm: 7, thr: 8, brk: 9, speed: 10, heatF: 11, heatR: 12,
  up0: 13, up1: 14, up2: 15, up3: 16, rate0: 17, rate1: 18, rate2: 19, rate3: 20,
  slide0: 21, slide1: 22, slide2: 23, slide3: 24, surf: 25, gear: 26, dirt: 27, cut: 28, vx: 29, vz: 30, squeal: 31, damage: 32, s: 33,
}; // prettier-ignore
export const FIELDS = 34;

const V3 = THREE.Vector3;
const TRACK = 0.84;

/** Springs and dampers for the eye: call once a picture for each car. */
export class Rig {
  constructor() {
    Object.assign(this, {
      pitch: 0,
      vp: 0,
      roll: 0,
      vr: 0,
      heave: 0,
      vh: 0,
      heatF: 0,
      heatR: 0,
      dirt: 0,
      damage: 0,
      shake: 0,
      up: [0, 0, 0, 0],
      y: null,
    });
  }
  /** Reads car c, `left` seconds after its last step, into out (from o on). */
  read(c, dt, left, out, o) {
    // how the ground lies under it
    const front = (c.wheels[0].y + c.wheels[1].y) / 2;
    const rear = (c.wheels[2].y + c.wheels[3].y) / 2;
    const l = (c.wheels[0].y + c.wheels[2].y) / 2;
    const r = (c.wheels[1].y + c.wheels[3].y) / 2;
    const gp = Math.atan2(front - rear, AXLE.f - AXLE.r);
    const gr = Math.atan2(l - r, TRACK * 2);
    // springs: a stiff race car, a couple of degrees at most
    const k = 210;
    const d = 17;
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    const wantP = clamp(-c.ax * 0.0016, -0.026, 0.028);
    const wantR = clamp(c.ay * 0.0019, -0.034, 0.034);
    const wantH = -clamp(c.speed * c.speed * 0.0000042, 0, 0.022);
    // the roughness of what it drives over
    let rough = 0;
    for (const w of c.wheels) rough += w.surf === 3 ? 1 : w.surf === 2 ? 0.6 : w.surf === 1 ? 0.55 : 0.05;
    const j = rough * Math.min(1, c.speed / 30);
    this.shake = j;
    for (let q = 0; q < n; q++) {
      const t = c.dist * 1.7 + q;
      const nz = (a) => Math.sin(t * a) * Math.sin(t * a * 0.37 + 2);
      this.vp += (-(this.pitch - wantP) * k - this.vp * d + nz(2.3) * j * 1.6) * h;
      this.vr += (-(this.roll - wantR) * k - this.vr * d + nz(1.9) * j * 2.2) * h;
      this.vh += (-(this.heave - wantH) * k * 1.4 - this.vh * d + nz(3.1) * j * 0.7) * h;
      this.pitch += this.vp * h;
      this.roll += this.vr * h;
      this.heave += this.vh * h;
    }
    const ground = (front + rear) / 2;
    // over kerbs the body follows softly, the wheels at once
    if (this.y === null || Math.abs(this.y - ground) > 0.8) this.y = ground;
    this.y += (ground - this.y) * Math.min(1, dt * 26);
    const hot = (x, want, up, down) => x + (want - x) * Math.min(1, dt * (want > x ? up : down));
    const work = c.brk * clamp(c.speed / 55, 0, 1.2);
    this.heatF = hot(this.heatF, work, 0.75, 0.3);
    this.heatR = hot(this.heatR, work * 0.7, 0.6, 0.3);
    if (c.wheels.some((w) => w.surf > 1 && w.surf < 4))
      this.dirt = Math.min(1, this.dirt + dt * c.speed * 0.006);
    this.dirt = Math.min(1, this.dirt + dt * 0.0006 * (c.wet ? 3 : 1));
    out[o + F.x] = c.x + c.vx * left;
    out[o + F.y] = this.y;
    out[o + F.z] = c.z + c.vz * left;
    out[o + F.yaw] = wrapA(c.yaw + c.w * left);
    out[o + F.pitch] = this.pitch - gp;
    out[o + F.roll] = this.roll - gr;
    out[o + F.steer] = c.steer;
    out[o + F.rpm] = c.rpm;
    out[o + F.thr] = c.thr;
    out[o + F.brk] = c.brk;
    out[o + F.speed] = c.speed;
    out[o + F.heatF] = this.heatF;
    out[o + F.heatR] = this.heatR;
    let surf = 0;
    for (let q = 0; q < 4; q++) {
      const w = c.wheels[q];
      this.up[q] += (w.y - this.up[q]) * Math.min(1, dt * 45);
      if (!(Math.abs(this.up[q] - w.y) < 0.5)) this.up[q] = w.y; // (also from nowhere, after settle())
      out[o + F.up0 + q] = this.up[q];
      out[o + F.rate0 + q] = w.rate / AXLE.R;
      out[o + F.slide0 + q] = w.slide;
      surf += w.surf * 8 ** q;
    }
    out[o + F.surf] = surf;
    out[o + F.gear] = c.gear;
    out[o + F.dirt] = this.dirt;
    out[o + F.cut] = c.shift > 0 ? 1 : 0;
    out[o + F.vx] = c.vx;
    out[o + F.vz] = c.vz;
    out[o + F.squeal] = c.squeal;
    out[o + F.damage] = this.damage;
    out[o + F.s] = c.dist;
  }
  /** Straight to rest, for a car that has been put somewhere else. */
  settle() {
    this.y = null;
    this.up.fill(NaN);
    this.pitch = this.vp = this.roll = this.vr = this.heave = this.vh = 0;
  }
}

/** What the renderer wants to know about one car (see makeFleet), kept from picture to picture. */
export class Stance {
  constructor() {
    this.m = new THREE.Matrix4();
    this.floor = new THREE.Matrix4();
    this.wheels = [0, 1, 2, 3].map(() => [new THREE.Matrix4(), 0]);
    this.rate = [0, 0, 0, 0];
    this.heat = [0, 0, 0, 0];
    this.pos = new V3();
    this.surf = [0, 0, 0, 0];
    this.slide = [0, 0, 0, 0];
    this.up = new V3(0, 1, 0);
    this.q = new THREE.Quaternion();
    this.spot = [0, 1, 2, 3].map(() => new V3());
    Object.assign(this, { brake: 0, lights: 0, dirt: 0, inside: false, gone: false, yaw: 0, speed: 0 });
  }
  /** a: numbers of Rig.read from o on; heave comes from the body's own height. */
  set(a, o, dt, heave = 0) {
    const g = (k) => a[o + F[k]];
    this.pos.set(g('x'), g('y'), g('z'));
    this.yaw = g('yaw');
    E.set(g('pitch'), this.yaw, g('roll'), 'YXZ');
    this.q.setFromEuler(E);
    this.m.compose(P.copy(this.pos).setY(this.pos.y + heave), this.q, ONE);
    this.up.set(0, 1, 0).applyQuaternion(this.q);
    // the wheels stand on the ground, whatever the body does
    const wy = [a[o + F.up0], a[o + F.up0 + 1], a[o + F.up0 + 2], a[o + F.up0 + 3]];
    const sn = Math.sin(this.yaw);
    const cs = Math.cos(this.yaw);
    const lean = Math.atan2((wy[0] + wy[2] - wy[1] - wy[3]) / 2, TRACK * 2);
    const slope = Math.atan2((wy[0] + wy[1] - wy[2] - wy[3]) / 2, AXLE.f - AXLE.r);
    for (let k = 0; k < 4; k++) {
      const left = k % 2 === 0;
      const x = (left ? 1 : -1) * (k < 2 ? AXLE.xf : AXLE.xr);
      const z = k < 2 ? AXLE.f : AXLE.r;
      const turn = k < 2 ? g('steer') : 0;
      const w = this.wheels[k];
      E.set(-slope, this.yaw + turn, lean * 0.6 + (left ? 0.028 : -0.028), 'YXZ');
      Q.setFromEuler(E);
      if (!left) Q.multiply(HALF_TURN);
      P.set(this.pos.x + cs * x + sn * z, wy[k] + AXLE.R - 0.004, this.pos.z - sn * x + cs * z);
      this.spot[k].copy(P).setY(wy[k]);
      w[0].compose(P, Q, ONE);
      this.rate[k] = a[o + F.rate0 + k];
      // (a wheel on the right is the same wheel turned round)
      w[1] = (w[1] + this.rate[k] * dt * (left ? 1 : -1)) % (Math.PI * 2);
      this.heat[k] = k < 2 ? g('heatF') : g('heatR');
      this.slide[k] = a[o + F.slide0 + k];
      this.surf[k] = Math.floor(g('surf') / 8 ** k) % 8;
    }
    E.set(-slope, this.yaw, lean, 'YXZ');
    this.floor.compose(
      P.copy(this.pos).setY((wy[0] + wy[1] + wy[2] + wy[3]) / 4 + 0.012),
      Q.setFromEuler(E),
      ONE,
    );
    this.brake = g('brk');
    this.dirt = g('dirt');
    this.speed = g('speed');
    return this;
  }
}
const E = new THREE.Euler();
const P = new V3();
const Q = new THREE.Quaternion();
const ONE = new V3(1, 1, 1);
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);

/** Keeps a race: the numbers of every car, twenty times a second. */
export class Tape {
  constructor(cars, { hz = 20, minutes = 12 } = {}) {
    Object.assign(this, {
      cars,
      hz,
      row: cars * FIELDS,
      max: Math.round(minutes * 60 * hz),
      n: 0,
      parts: [],
      due: 0,
    });
  }
  /** t: seconds since the start. */
  add(t, now) {
    if (t < this.due || this.n >= this.max) return;
    this.due = (this.n + 1) / this.hz;
    const CH = 600;
    if (this.n % CH === 0) this.parts.push(new Float32Array(CH * this.row));
    this.parts[this.parts.length - 1].set(now.subarray(0, this.row), (this.n % CH) * this.row);
    this.n++;
  }
  get length() {
    return Math.max(0, (this.n - 1) / this.hz);
  }
  /** The numbers at t seconds, into out. */
  at(t, out) {
    const f = clamp(t * this.hz, 0, this.n - 1.001);
    const i = Math.max(0, Math.floor(f));
    const u = clamp(f - i, 0, 1);
    const get = (k) =>
      this.parts[Math.floor(k / 600)].subarray((k % 600) * this.row, (k % 600) * this.row + this.row);
    const a = get(i);
    const b = get(Math.min(this.n - 1, i + 1));
    for (let k = 0; k < this.row; k++) {
      const j = k % FIELDS;
      if (j === F.yaw) out[k] = wrapA(a[k] + wrapA(b[k] - a[k]) * u);
      else if (j === F.surf || j === F.gear || j === F.cut) out[k] = a[k];
      else out[k] = lerp(a[k], b[k], u);
    }
  }
}
