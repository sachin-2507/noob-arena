/* global THREE, HUMAN, REAL */
// A rustler you can see: the shared people (human.js) with a rocket pack, a gun in both hands and a pose worked out
// afresh every frame from what the body is doing: running, flying, ducking, aiming, getting hit, going down.
import { Dancer, rest } from './rig.js';
import { GUNS } from './rules.js';
import { LOOK } from './looks.js';
import { gunMesh, GRIP } from './arms.js';

const { min, max, abs, sin, cos, hypot, PI } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sst = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const TAU = PI * 2;
const TURN = PI / 2 - 0.42; // turned a little to the camera, so you see their face
const V3 = THREE.Vector3;
const _v = new V3();
const _q = new THREE.Quaternion();

export class Actor {
  constructor(who, team) {
    this.who = who;
    this.team = team;
    this.d = new Dancer(LOOK(who, team), { own: true });
    this.root = this.d.root;
    this.wrap = new THREE.Group();
    this.wrap.add(this.root);
    this.c = this.d.c;
    this.face = 1;
    this.yaw = TURN;
    this.ph = Math.random();
    this.t = Math.random() * 9;
    this.lean = 0;
    this.kick = 0;
    this.hurt = 0;
    this.swing = 9;
    this.load = 0;
    this.land = 0;
    this.airT = 0;
    this.fly = 0;
    this.deadT = -1;
    this.gun = null;
    this.gunId = -1;
    this.hold = new THREE.Group();
    this.wrap.add(this.hold);
    this.flash = 0;
    // where the flames come out of the pack (in the chest's frame)
    this.noz = [new V3(-0.115, -0.27, -0.235), new V3(0.115, -0.27, -0.235)];
    this.tint = new THREE.Color(0, 0, 0);
  }
  setGun(id) {
    if (this.gunId === id) return;
    this.gunId = id;
    if (this.gun) this.hold.remove(this.gun);
    this.gun = gunMesh(id);
    this.hold.add(this.gun);
    this.draw = 0.25;
  }
  fired(power) {
    this.kick = min(1.4, this.kick + power * 0.55);
  }
  hit() {
    this.hurt = 1;
    this.flash = 1;
  }
  melee() {
    this.swing = 0;
  }
  die(kx, ky) {
    this.deadT = 0;
    this.roll = (kx || -this.face) > 0 ? -1 : 1;
    this.fling = clamp(hypot(kx, ky) / 12, 0.4, 1.6);
  }
  alive() {
    this.deadT = -1;
    this.wrap.rotation.set(0, 0, 0);
    this.d.first = true;
    this.tilt = 0;
  }
  /** b: the body (sim.js), s: { reload 0..1 or -1, spin, slow } */
  tick(dt, b, s = {}) {
    const { c, d } = this;
    this.t += dt;
    const t = this.t;
    rest(c);
    const G = GUNS[max(0, this.gunId)];
    const run = abs(b.vx);
    this.fly += ((b.ground ? 0 : 1) - this.fly) * min(1, dt * 12);
    if (b.ground) {
      if (this.airT > 0.28) this.land = min(1, this.airT * 1.3);
      this.airT = 0;
    } else this.airT += dt;
    this.land = max(0, this.land - dt * 4.5);
    this.kick = max(0, this.kick - dt * (5 + this.kick * 6));
    this.hurt = max(0, this.hurt - dt * 4);
    this.flash = max(0, this.flash - dt * 7);
    this.swing += dt;
    this.draw = max(0, (this.draw || 0) - dt);
    if (this.deadT >= 0) return this.fall(dt, b);

    /* turn round quickly, through the front */
    this.face = b.face;
    const want = (this.turn || TURN) * b.face;
    this.yaw += (want - this.yaw) * min(1, dt * 16);
    const along = (b.vx * b.face) / 7; // forwards or backing off
    const moving = b.ground && run > 0.5;
    const duck = b.duck;

    if (moving) {
      const v = run * (duck > 0.5 ? 1.2 : 0.86);
      const st = v < 1.9 ? 0.72 + 0.42 * v : 1.0 + 0.4 * v;
      this.ph = (this.ph + (dt * run * Math.sign(along || 1)) / st + 1) % 1;
      this.legs(c, this.ph, v, duck);
    } else {
      // standing: weight on both feet, breathing
      const br = sin(t * 2.1);
      c.fLz = 0.17;
      c.fRz = -0.17;
      c.fLx = 0.1;
      c.fRx = 0.12;
      c.hy = -0.05 + br * 0.006;
      c.cp = 0.02 + br * 0.012;
      if (duck > 0.02) {
        c.fLz = lerp(0.17, 0.26, duck);
        c.fRz = lerp(-0.17, -0.28, duck);
        c.fRp = 0.9 * duck;
        c.hy -= 0.43 * duck;
        c.sp += 0.42 * duck;
        c.hp += 0.18 * duck;
      }
    }
    if (this.fly > 0.02) this.air(c, b, t, this.fly);
    const hard = this.land;
    if (hard > 0) {
      c.hy -= 0.24 * hard;
      c.sp += 0.24 * hard;
    }

    /* the aim: chest and head follow it, the hands hold the gun along it */
    const a = b.face > 0 ? b.a : PI - b.a;
    let up = Math.atan2(sin(a), cos(a)); // up from level, whichever way they face
    up = clamp(up, -1.55, 1.55);
    c.sp -= up * 0.16;
    c.cp -= up * 0.2;
    c.np -= up * 0.34 + this.hurt * 0.3;
    c.nw += 0.3 * (1 - abs(up) * 0.3); // eyes along the barrel
    c.hr += this.hurt * 0.06;
    c.sp -= this.hurt * 0.2 + this.kick * 0.05;
    c.cw -= 0.16;
    d.root.rotation.y = this.yaw;
    // leaning into the flight
    const lean = (1 - (b.ground ? 1 : 0)) * clamp(-b.vx * 0.045, -0.42, 0.42) + (moving ? clamp(-b.vx * 0.014, -0.1, 0.1) : 0); // prettier-ignore
    this.lean += (lean - this.lean) * min(1, dt * 9);
    d.root.rotation.z = 0;
    this.wrap.rotation.z = this.lean;
    this.wrap.position.set(b.x, b.y - 0.02, 0);
    this.grip(c, b, G, up, s, dt);
    d.pose(dt);
    this.tintNow();
  }
  /** Both hands on the gun: works out where it is first, then sends the hands there. */
  grip(c, b, G, up, s, dt) {
    const g = GRIP[G.id];
    const shY = lerp(1.24, 0.8, b.duck) * this.d.scale;
    const kick = this.kick * 0.09;
    let ang = up + this.kick * 0.1 * (G.heavy ? 0.6 : 1);
    let ox = g.out - kick;
    let oy = g.drop;
    if (s.reload >= 0) {
      // the gun tips up, the free hand goes to the pouch and back
      const k = sin(min(1, s.reload) * PI);
      ang += k * 0.75;
      ox -= k * 0.12;
      oy -= k * 0.05;
    }
    if (this.draw > 0) ang -= sst(0, 0.25, this.draw) * 1.3;
    const F = this.face;
    // (turned to the camera, the gun is held further in front of the chest)
    const open = TURN - (this.turn || TURN);
    const z = 0.12 + open * 0.36;
    ox += open * 0.16;
    if (this.swing < 0.42) {
      // the shovel comes round from behind the shoulder
      const k = this.swing / 0.42;
      const w = k < 0.3 ? -k / 0.3 : lerp(-1, 1.25, sst(0.3, 0.62, k));
      ang = up - w * 1.45 + 0.3;
      c.cw += w * 0.5 * (k > 0.62 ? 1 - sst(0.62, 1, k) : 1);
    }
    // the hold in the wrap's frame (x along the way they face)
    const h = this.hold;
    const lx = cos(ang) * ox - sin(ang) * oy;
    const ly = sin(ang) * ox + cos(ang) * oy;
    h.position.set(F * (0.02 + lx), shY + ly, z);
    h.rotation.set(0, F > 0 ? 0 : PI, ang);
    // into the body's own frame, from the middle of the chest
    const R = this.d;
    const inv = _q.setFromAxisAngle(_v.set(0, 1, 0), -this.yaw);
    const send = (S, at, tilt) => {
      const p = new V3(F * (0.02 + lx + cos(ang) * at[0] - sin(ang) * at[1]), shY + ly + sin(ang) * at[0] + cos(ang) * at[1], z + at[2] * 1); // prettier-ignore
      p.applyQuaternion(inv).divideScalar(R.scale);
      // b: 1 places the hand from the floor of the body's own frame instead of the chest
      const s = S === 'L' ? 1 : -1;
      c[`a${S}x`] = s * p.x;
      c[`a${S}y`] = p.y - 0.03;
      c[`a${S}z`] = p.z;
      c[`a${S}b`] = 1;
      c[`a${S}e`] = 0.15;
      // tilt: how far the piece in that hand leans from the barrel
      R.held[S] = (this[`_d${S}`] ||= new V3())
        .set(F * cos(ang + tilt), sin(ang + tilt), 0)
        .applyQuaternion(inv);
    };
    // the hand away from the camera carries the back grip
    const near = F > 0 ? 'R' : 'L';
    const far = F > 0 ? 'L' : 'R';
    send(near, g.back, g.lean[0]);
    if (s.reload >= 0) {
      const k = sst(0.1, 0.4, s.reload) * (1 - sst(0.6, 0.9, s.reload));
      send(far, [lerp(g.fore[0], -0.1, k), lerp(g.fore[1], -0.42, k), g.fore[2]], g.lean[1]);
    } else send(far, g.fore, g.lean[1]);
    this.gunAng = ang;
  }
  legs(c, p, v, duck) {
    const j = sst(1.9, 3, v);
    const TO = lerp(0.6, 0.38, j);
    const st = v < 1.9 ? 0.72 + 0.42 * v : 1.0 + 0.4 * v;
    const L = min(0.62, st * TO * 0.5);
    for (const [S, off] of [['L', 0], ['R', 0.5]]) {
      const u = (p + off) % 1;
      let [z, y, h] = [0, 0, 0];
      if (u < TO) {
        const k = u / TO;
        z = L * (1 - 2 * k);
        h = 0.62 * sst(0.6, 1, k);
      } else {
        const k = (u - TO) / (1 - TO);
        z = L * (-1 + 2 * sst(0, 1, k));
        y = sin(PI * k ** 0.8) * lerp(0.09, 0.3, j) * (1 - 0.35 * k);
        h = lerp(0.62, 0, sst(0, 0.8, k)) + 0.5 * j * max(0, 1 - ((k - 0.25) / 0.25) ** 2);
      }
      c[`f${S}x`] = 0.08;
      c[`f${S}z`] = z;
      c[`f${S}y`] = y;
      c[`f${S}p`] = h;
    } // prettier-ignore
    const a = TAU * p;
    c.hy = lerp(-0.05, -0.1, j) + 0.045 * cos(2 * a - 3.2) - 0.4 * duck;
    c.hw = 0.12 * cos(a - 0.35);
    c.hr = 0.04 * sin(a);
    c.sp = 0.16 * j + 0.42 * duck;
    c.cw = -0.14 * cos(a - 0.35);
  } // prettier-ignore
  air(c, b, t, k) {
    // legs trail behind, knees bent, kicking a little; drawn up while falling
    const up = clamp(b.vy / 8, -1, 1);
    const w = sin(t * 7.3) * 0.045;
    const jet = b.jet ? 1 : 0;
    const set = (key, v) => (c[key] = lerp(c[key], v, k));
    const F = clamp((b.vx * b.face) / 8, -1, 1);
    set('hy', 0);
    set('fLb', 1);
    set('fRb', 1);
    set('fLx', 0.02);
    set('fRx', 0.02);
    set('fLy', -0.66 + 0.1 * jet + w - 0.12 * up);
    set('fRy', -0.72 + 0.04 * jet - w - 0.08 * up);
    set('fLz', 0.2 - 0.34 * F * jet - 0.1 * up + w);
    set('fRz', -0.22 - 0.3 * F * jet - 0.1 * up - w);
    set('fLf', 0.5 + 0.3 * up);
    set('fRf', 0.75);
    set('fLk', 0.12);
    set('fRk', 0.1);
    set('hp', 0.12 + 0.2 * F * jet);
    set('sp', 0.05);
  }
  fall(dt, b) {
    // thrown back, turning over, and then lying where they land
    this.deadT += dt;
    const { c, d } = this;
    const T = this.deadT;
    const k = sst(0, 0.5, T);
    c.fLz = 0.15 * k;
    c.fRz = -0.05;
    c.fLb = c.fRb = k;
    c.fLy = -0.72;
    c.fRy = -0.8;
    c.fLx = 0.12;
    c.fRx = 0.1;
    c.aLx = 0.5;
    c.aRx = 0.42;
    c.aLy = 0.12 - 0.1 * k;
    c.aRy = -0.02;
    c.aLz = -0.16;
    c.aRz = 0.1;
    c.np = -0.3;
    c.ec = 1;
    this.tilt = b.ground ? lerp(this.tilt || 0, 1.5 * this.roll, min(1, dt * 11)) : (this.tilt || 0) + this.roll * dt * 5.5 * this.fling; // prettier-ignore
    if (abs(this.tilt) > 1.5 && b.ground) this.tilt = 1.5 * Math.sign(this.tilt);
    this.wrap.rotation.z = this.tilt;
    const lie = abs(sin(this.tilt));
    this.wrap.position.set(b.x + sin(this.tilt) * 0.75, b.y + 0.12 * lie + (1 - cos(this.tilt)) * 0.75 * (b.ground ? 0 : 1), 0); // prettier-ignore
    d.root.rotation.y = this.yaw;
    this.hold.position.y = max(0.1, this.hold.position.y - dt * 2.4);
    d.pose(dt);
    this.tintNow();
  }
  tintNow() {
    const m = this.d.P.mat;
    m.emissive.setRGB(0.85, 0.16, 0.08).multiplyScalar(this.flash * 0.55);
    if (this.safe) m.emissive.setRGB(0.28, 0.32, 0.36).multiplyScalar(0.5 + 0.5 * sin(this.t * 14));
  }
  /** Where the muzzle is, and where the pack's nozzles are, in the world. */
  muzzle(out) {
    const g = GRIP[GUNS[max(0, this.gunId)].id];
    return this.hold.localToWorld(out.set(g.tip, g.rise || 0, 0));
  }
  nozzle(i, out) {
    return this.d.N.chest.localToWorld(out.copy(this.noz[i]));
  }
  dispose() {
    this.d.dispose();
    this.wrap.parent?.remove(this.wrap);
  }
}
