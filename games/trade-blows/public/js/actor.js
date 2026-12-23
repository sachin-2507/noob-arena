/* global THREE */
// A craftsperson you can see: the shared people (human.js) with the tool of their trade in hand. Every swing is a few
// poses of the tool (drawn back, struck, carried through); the hands follow the tool, the body follows the hands.
import { Dancer, rest } from './rig.js';
import { FIGHTERS } from './rules.js';
import { LOOK } from './looks.js';
import { toolMesh, TOOLS } from './tools.js';

const { min, max, abs, sin, cos, sign, PI } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sst = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const TAU = PI * 2;
export const TURN = PI / 2 - 0.5; // turned a little to the camera, so you see their face
const V3 = THREE.Vector3;
const _v = new V3();
const _q = new THREE.Quaternion();
const _y = new V3(0, 1, 0);

/* A pose of the tool: ang (0 ahead, up is plus), side (turned to the camera), x and y of the hand from between the
   shoulders, tw the chest's turn, lean forward, down (knees bent), step (front foot ahead). */
const K = (ang, side, x, y, tw = 0, lean = 0, down = 0, step = 0) => [ang, side, x, y, tw, lean, down, step];
const GUARD = {
  hammer: K(2.25, 0.25, 0.1, -0.2, -0.3, 0.1, 0.05, 0),
  pan: K(1.15, 0.3, 0.3, -0.12, -0.2, 0.08, 0.05, 0),
  harpoon: K(0.18, 0.12, 0.02, -0.24, -0.45, 0.1, 0.06, 0),
  rake: K(0.95, 0.2, 0.2, -0.34, -0.35, 0.08, 0.05, 0),
  lamp: K(1.2, 0.1, 0.26, -0.36, -0.25, 0.05, 0.03, 0),
  satchel: K(-1.9, 0.3, 0.02, -0.3, -0.2, 0.08, 0.05, 0),
  mallet: K(2.1, 0.25, 0.1, -0.24, -0.3, 0.1, 0.05, 0),
  needle: K(0.3, 0.1, 0.36, -0.14, -0.5, 0.02, 0.06, 0),
};
/* back: drawn back; hit: [from, to] while it strikes; out: carried through. spin: whole turns of the body. */
const MOVES = {
  jabA: { back: K(1.75, 0.5, 0.08, 0.0, -0.55, 0, 0.02, 0), hit: [K(1.0, 0.25, 0.34, 0.02, 0.1, 0.12, 0.03, 0.1), K(-0.42, -0.1, 0.42, -0.12, 0.45, 0.2, 0.05, 0.14)], out: K(-0.75, -0.3, 0.34, -0.24, 0.5, 0.2, 0.06, 0.12) },
  jabB: { back: K(-1.0, -0.4, 0.2, -0.3, 0.5, 0.2, 0.08, 0.1), hit: [K(-0.5, -0.15, 0.36, -0.2, 0.2, 0.15, 0.05, 0.16), K(0.95, 0.2, 0.44, 0.08, -0.25, 0.02, 0, 0.2)], out: K(1.5, 0.4, 0.3, 0.14, -0.4, -0.05, 0, 0.16) },
  over: { back: K(2.75, 0.3, -0.05, 0.16, -0.7, -0.22, 0.06, -0.1), hit: [K(1.5, 0.12, 0.3, 0.24, -0.1, 0.1, 0.02, 0.2), K(-0.5, -0.05, 0.42, -0.2, 0.5, 0.42, 0.14, 0.32)], out: K(-0.95, -0.15, 0.32, -0.34, 0.6, 0.5, 0.18, 0.32) },
  thrust: { back: K(0.05, 0.12, -0.3, -0.1, -0.8, -0.1, 0.14, -0.14), hit: [K(0.02, 0.03, 0.2, -0.06, 0, 0.2, 0.12, 0.26), K(0, 0, 0.5, -0.06, 0.45, 0.32, 0.16, 0.42)], out: K(0.02, 0.04, 0.36, -0.1, 0.25, 0.26, 0.15, 0.38) },
  sweep: { back: K(-0.6, 1.4, 0.1, -0.38, -0.8, 0.4, 0.2, 0.05), hit: [K(-0.58, 0.8, 0.28, -0.38, -0.3, 0.5, 0.23, 0.16), K(-0.52, -0.6, 0.34, -0.38, 0.7, 0.5, 0.23, 0.2)], out: K(-0.4, -1.1, 0.24, -0.36, 0.9, 0.4, 0.18, 0.16) },
  spin: { back: K(0.15, 0.5, 0.1, -0.12, -0.6, 0.05, 0.08, 0), hit: [K(0.05, 0, 0.4, -0.1, 0, 0.12, 0.05, 0.05), K(0.0, 0, 0.44, -0.1, 0.1, 0.12, 0.05, 0.05)], out: K(0.1, 0, 0.36, -0.14, 0.2, 0.08, 0.05, 0.04), spin: 1 },
  down: { back: K(1.9, 0.3, 0.05, 0.25, -0.3, -0.1, 0, 0), hit: [K(0.3, 0.1, 0.38, 0.0, 0, 0.4, 0.05, 0), K(-1.65, 0, 0.16, -0.36, 0.3, 0.75, 0.1, 0)], out: K(-1.9, -0.1, 0.05, -0.38, 0.4, 0.7, 0.1, 0) },
  slam: { back: K(2.5, 0.1, -0.02, 0.36, -0.35, -0.3, 0, -0.06), hit: [K(1.2, 0.05, 0.3, 0.26, 0, 0.2, 0.05, 0.16), K(-0.7, 0, 0.38, -0.3, 0.25, 0.58, 0.18, 0.26)], out: K(-0.76, 0, 0.38, -0.34, 0.3, 0.62, 0.21, 0.26) },
  toss: { back: K(2.3, 0.5, -0.16, 0.06, -0.8, -0.15, 0.08, -0.06), hit: [K(1.1, 0.2, 0.3, 0.16, 0.1, 0.1, 0.03, 0.18), K(0.1, 0, 0.5, 0.02, 0.5, 0.26, 0.06, 0.26)], out: K(-0.25, -0.1, 0.46, -0.1, 0.55, 0.3, 0.08, 0.24) },
  rise: { back: K(-1.1, 0.2, 0.2, -0.4, 0.3, 0.4, 0.3, 0), hit: [K(0.2, 0.1, 0.42, 0.0, 0, 0, 0, 0.1), K(1.6, 0, 0.12, 0.42, -0.1, -0.12, 0, 0.1)], out: K(1.85, 0, 0.05, 0.36, -0.2, -0.1, 0, 0.05), spin: 1 },
  plunge: { back: K(1.75, 0, 0.12, 0.42, 0, -0.1, 0, 0), hit: [K(-1.3, 0, 0.18, -0.02, 0, 0.35, 0.1, 0), K(-1.5, 0, 0.16, -0.14, 0, 0.35, 0.1, 0)], out: K(-1.2, 0, 0.26, -0.4, 0.1, 0.6, 0.4, 0.2) },
}; // prettier-ignore
const mix = (a, b, t, o) => {
  for (let i = 0; i < 8; i++) o[i] = a[i] + (b[i] - a[i]) * t;
  return o;
};

export class Actor {
  constructor(who, alt = 0) {
    this.who = who;
    this.F = FIGHTERS[who];
    this.id = this.F.tool;
    this.T = TOOLS[this.id];
    const L = LOOK(who, alt);
    this.d = new Dancer(L, { own: true, scale: 0.95 * L.tall });
    this.root = this.d.root;
    this.root.scale.x *= L.wide;
    this.root.scale.z *= L.wide;
    this.wide = L.wide;
    this.wrap = new THREE.Group();
    this.wrap.add(this.root);
    this.c = this.d.c;
    this.hold = new THREE.Group();
    this.hold.add((this.tool = toolMesh(this.id)));
    this.wrap.add(this.hold);
    this.face = 1;
    this.yaw = TURN;
    this.ph = Math.random();
    this.t = Math.random() * 9;
    this.now = GUARD[this.id].slice();
    this.k = this.now.slice();
    this.lean =
      this.fly =
      this.flip =
      this.roll =
      this.hurt =
      this.flash =
      this.land =
      this.airT =
      this.tilt =
        0;
    this.spin = 0;
    this.pose = null; // 'win', 'lose', 'show'
    this.safe = false;
    this.key = '';
  }
  /** Something happened: 'flip' (second jump), 'hit' (how hard), 'dash'. */
  hit(v) {
    this.hurt = min(1.5, 0.5 + v / 20);
    this.flash = 1;
  }
  jumped(kind) {
    if (kind === 2) this.flip = 1;
  }
  /**
   * b: what to show { x, y, vx, vy, face, ground, wall, stun, tumble, dash, stop }, m: { M, t (seconds), charge } or null
   */
  tick(dt, b, m) {
    const { c, d } = this;
    if (b.stop > 0) dt *= 0.08; // a blow has just landed: everything holds still for a blink
    this.t += dt;
    const t = this.t;
    rest(c);
    const run = abs(b.vx);
    this.fly += ((b.ground ? 0 : 1) - this.fly) * min(1, dt * 16);
    if (b.ground) {
      if (this.airT > 0.25) this.land = min(1, this.airT * 1.4);
      this.airT = 0;
      this.flip = 0;
    } else this.airT += dt;
    this.land = max(0, this.land - dt * 5.5);
    this.hurt = max(0, this.hurt - dt * 3.4);
    this.flash = max(0, this.flash - dt * 7);
    this.flip = max(0, this.flip - dt * 2.7);

    this.face = b.face;
    const F = b.face;
    const base = this.turn ?? TURN;
    let want = base * F;
    if (this.pose === 'win' || this.pose === 'show') want = 0.5 * F;
    this.yaw += (want - this.yaw) * min(1, dt * 20);
    const G = GUARD[this.id];
    const along = (b.vx * F) / 7;
    const moving = b.ground && run > 0.6 && !m && !(b.stun > 0) && !(b.dash > 0);

    /* where the tool wants to be */
    let to = G;
    let quick = 14;
    let spin = 0;
    this.trail = 0;
    if (m) {
      const M = m.M;
      const A = MOVES[M.anim];
      const f = m.t * 60;
      if (f < M.s) {
        const k = sst(0, M.s * 0.72, f);
        to = mix(G, A.back, k, this.k);
        if (m.charge > 0) {
          // held back, trembling with it
          to[0] += sin(t * 60) * 0.02 * m.charge;
          to[2] -= 0.08 * m.charge;
          to[6] += 0.08 * m.charge;
        }
        // the last few moments of the wind-up already run into the blow
        const e = sst(M.s - 3.2, M.s, f);
        if (e > 0) to = mix(to, A.hit[0], e, this.k);
        quick = 40;
        if (A.spin) spin = 0;
      } else if (f < M.s + M.a) {
        const k = (f - M.s) / M.a;
        to = mix(A.hit[0], A.hit[1], M.dive ? min(1, k * 4) : sst(0, 0.92, k), this.k);
        quick = 60;
        spin = A.spin ? sst(0, 1, k) * TAU * A.spin : 0;
        this.trail = 1;
      } else {
        const k = (f - M.s - M.a) / M.r;
        to =
          k < 0.35 ? mix(A.hit[1], A.out, sst(0, 0.35, k), this.k) : mix(A.out, G, sst(0.35, 1, k), this.k);
        quick = 40;
        this.trail = k < 0.16 ? 1 - k / 0.16 : 0;
      }
    } else if (b.stun > 0) {
      to = mix(G, K(-0.6 + sin(t * 9) * 0.8, 0.8, 0.1, -0.1, 0.2, -0.3, 0, 0), 1, this.k);
      quick = 12;
    } else if (b.dash > 0) {
      to = mix(G, K(2.6, 0.2, -0.1, -0.2, 0.3, 0.3, 0.2, 0), 1, this.k);
      quick = 24;
    } else if (moving) {
      to = mix(G, G, 0, this.k);
      to[2] += 0.03 * sin(TAU * this.ph * 2);
      to[0] += 0.1 * sin(TAU * this.ph * 2 + 1);
    } else if (this.pose === 'win') {
      to = K(1.45 + sin(t * 5) * 0.12, 0.1, 0.12, 0.42 + abs(sin(t * 5)) * 0.05, 0.1, -0.1, 0, 0);
      quick = 6;
    } else if (this.pose === 'lose') {
      to = K(-1.2, 0.2, 0.16, -0.5, 0, 0.5, 0.05, 0);
      quick = 5;
    }
    const n = this.now;
    const q = 1 - Math.exp(-dt * quick);
    for (let i = 0; i < 8; i++) n[i] += (to[i] - n[i]) * q;
    this.spin = spin;

    /* the legs and the way the body hangs */
    if (moving) {
      const v = run * 0.86;
      const st = v < 1.9 ? 0.72 + 0.42 * v : 1.0 + 0.4 * v;
      this.ph = (this.ph + (dt * run * (sign(along) || 1)) / st + 1) % 1;
      this.legs(c, this.ph, v);
    } else {
      const br = sin(t * 2.4);
      const step = n[7];
      c.fLz = 0.2 + step * 0.9;
      c.fRz = -0.2 - max(0, step) * 0.25;
      c.fLx = 0.1;
      c.fRx = 0.13;
      c.fRp = 0.3 + max(0, step) * 1.1;
      c.hy = -0.07 + br * 0.008 - n[6] - abs(step) * 0.16;
      c.hz = step * 0.34;
      c.cp = br * 0.012;
      if (this.pose === 'win') c.hy = -0.03 + abs(sin(t * 5)) * 0.03;
      if (this.pose === 'show') {
        c.fLz = 0.05;
        c.fRz = -0.07;
        c.fRp = 0;
        c.hy = -0.02 + br * 0.006;
      }
    }
    if (this.fly > 0.02) this.air(c, b, t, this.fly, m);
    if (this.land > 0) {
      c.hy -= 0.26 * this.land;
      c.sp += 0.26 * this.land;
    }
    c.sp += n[5] * 0.6;
    c.cp += n[5] * 0.4;
    c.cw += n[4] * 0.75;
    c.hw += n[4] * 0.3;
    c.nw -= n[4] * 0.7; // eyes on the other one
    c.np -= n[5] * 0.75;
    c.nw += 0.28;
    if (b.stun > 0 || this.hurt > 0) {
      const h = max(this.hurt, b.stun > 0 ? 0.7 : 0);
      c.sp -= 0.42 * h;
      c.cp -= 0.26 * h;
      c.np -= 0.4 * h;
      if (b.stun > 0) c.ec = 1;
    }
    if (b.dash > 0) {
      c.sp += 0.5;
      c.hy -= 0.2;
      c.np -= 0.3;
    }
    if (b.wall && !b.ground && b.vy <= 0.5 && !m && !(b.stun > 0)) this.cling(c);
    if (this.pose === 'lose') c.np += 0.5;

    d.root.rotation.y = this.yaw + F * spin;
    // tumbling when thrown hard, turning over on a second jump, leaning into a run
    if (b.stun > 0 && b.tumble) this.roll += (b.vx > 0 ? -1 : 1) * dt * 13;
    else this.roll += (Math.round(this.roll / TAU) * TAU - this.roll) * min(1, dt * 14);
    const lean = moving
      ? clamp(-b.vx * 0.016, -0.14, 0.14)
      : b.dash > 0
        ? -F * 0.3
        : !b.ground
          ? clamp(-b.vx * 0.022, -0.2, 0.2)
          : 0;
    this.lean += (lean - this.lean) * min(1, dt * 12);
    const over = this.flip > 0 && !m ? -F * TAU * sst(1, 0, this.flip) : 0;
    const a = this.roll + over;
    // about the middle of the body, not the feet
    const mid = 0.92;
    this.wrap.rotation.z = a + this.lean;
    this.wrap.position.set(b.x + sin(a) * mid, b.y - 0.02 + (1 - cos(a)) * mid, 0);
    c.hy = max(c.hy, -0.4);
    this.grip(c, n, spin, b.ground);
    d.pose(dt);
    this.tint(b, m);
  }
  /** Puts the tool where it should be and sends the hands to it. */
  grip(c, n, spin, ground) {
    const F = this.face;
    const S = this.d.scale;
    const sh = (1.27 - (this.pose === 'show' ? 0 : 0.08)) * S;
    const h = this.hold;
    let ang = n[0];
    const side = n[1] - spin;
    // the hand goes round with the body
    const cs = cos(-spin);
    const sn = sin(-spin);
    const z0 = 0.16 + (TURN - (this.turn ?? TURN)) * 0.3;
    const lx = n[2] + n[7] * 0.45 + 0.03;
    const px = lx * cs - z0 * sn;
    const pz = lx * sn + z0 * cs;
    const py = sh + n[3] + (c.hy + 0.06) * S;
    // it comes down on the floor, not through it
    if (ground && sin(ang) < 0) {
      const low = (0.1 - py) / this.T.len;
      if (sin(ang) < low) ang = cos(ang) >= 0 ? Math.asin(max(-1, low)) : -PI - Math.asin(max(-1, low));
    }
    h.position.set(F * px, py, pz);
    h.rotation.set(0, F > 0 ? -side : PI + side, ang);
    const dx = cos(ang) * cos(side);
    const dy = sin(ang);
    const dz = cos(ang) * sin(side);
    const inv = _q.setFromAxisAngle(_y, -this.d.root.rotation.y);
    const send = (H, u, off) => {
      const p = _v.set(F * (px + dx * u), py + dy * u - 0.02, pz + dz * u + off).applyQuaternion(inv);
      const s = H === 'L' ? 1 : -1;
      c[`a${H}x`] = (s * p.x) / S / this.wide;
      c[`a${H}y`] = p.y / S - 0.03;
      c[`a${H}z`] = p.z / S / this.wide;
      c[`a${H}b`] = 1;
      c[`a${H}e`] = 0.18;
      this.d.held[H] = (this[`_d${H}`] ||= new THREE.Vector3()).set(F * dx, dy, dz).applyQuaternion(inv);
    };
    const near = F > 0 ? 'R' : 'L';
    const far = F > 0 ? 'L' : 'R';
    send(near, 0, 0);
    if (this.T.fore !== null) send(far, this.T.fore, -0.01);
    else {
      // the free hand: up in front as a guard, thrown back in a lunge
      this.d.held[far] = null;
      const back = max(0, n[4]);
      c[`a${far}x`] = 0.24 + 0.16 * back;
      c[`a${far}y`] = lerp(-0.06, 0.12, back) + sin(this.t * 2.4) * 0.01;
      c[`a${far}z`] = lerp(0.34, -0.3, back);
      c[`a${far}e`] = 0.2;
      if (this.pose === 'show') [c[`a${far}x`], c[`a${far}y`], c[`a${far}z`]] = [0.25, -0.3, 0.06];
    }
  }
  legs(c, p, v) {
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
    c.hy = lerp(-0.05, -0.1, j) + 0.045 * cos(2 * a - 3.2);
    c.hw = 0.12 * cos(a - 0.35);
    c.hr = 0.04 * sin(a);
    c.sp = 0.2 * j;
    c.cw = -0.14 * cos(a - 0.35);
  } // prettier-ignore
  air(c, b, t, k, m) {
    // going up: one knee high; coming down: legs reaching for the floor
    const up = clamp(b.vy / 11, -1, 1);
    const w = sin(t * 6.1) * 0.03;
    const set = (key, v) => (c[key] = lerp(c[key], v, k));
    const tuck = this.flip > 0 && !m ? 1 : 0;
    const dive = m && m.M.dive && m.t * 60 > m.M.s ? 1 : 0;
    const ball = max(tuck, dive * 0.8);
    set('hy', 0);
    set('hz', 0);
    set('fLb', 1);
    set('fRb', 1);
    set('fLx', 0.03);
    set('fRx', 0.05);
    set('fLy', lerp(-0.74 + 0.26 * max(0, up) + w, -0.4, ball));
    set('fRy', lerp(-0.82 + 0.1 * max(0, -up) - w, -0.42, ball));
    set('fLz', lerp(0.3 * max(0, up) + 0.14, 0.3, ball));
    set('fRz', lerp(-0.26 - 0.1 * up, 0.16, ball));
    set('fRp', 0);
    set('fLf', 0.45);
    set('fRf', 0.8);
    set('fLk', 0.1);
    set('fRk', 0.12);
    set('hp', 0.06 + 0.5 * tuck);
    if (b.stun > 0) {
      set('fLy', -0.68 + sin(t * 11) * 0.08);
      set('fRy', -0.72 + cos(t * 9.5) * 0.08);
      set('fLz', 0.34);
      set('fRz', 0.06);
      set('fLx', 0.16);
      set('fRx', 0.14);
    }
  }
  cling(c) {
    // back to the wall, one foot and the free hand against it
    c.fLb = c.fRb = 1;
    c.fLy = -0.5;
    c.fRy = -0.72;
    c.fLz = 0.16;
    c.fRz = -0.24;
    c.sp += 0.18;
  }
  tint(b, m) {
    const e = this.d.P.mat.emissive;
    e.setRGB(1, 0.86, 0.7).multiplyScalar(this.flash * 0.32);
    if (m && m.charge > 0) {
      const k = m.charge * (0.12 + 0.1 * sin(this.t * 40)) * (m.t * 60 < m.M.s ? 1 : 0);
      e.r += k * 1.3;
      e.g += k * 0.8;
      e.b += k * 0.3;
    }
    if (this.safe) {
      const k = 0.16 + 0.12 * sin(this.t * 16);
      e.r += k;
      e.g += k;
      e.b += k * 1.15;
    }
    if (b.dash > 0) e.addScalar(0.1);
  }
  /** Two spots on the tool, in the world: near the end and at the end (the trail runs between them). */
  edge(a, z) {
    this.hold.updateWorldMatrix(true, false);
    this.hold.localToWorld(a.set(this.T.len - this.T.thick, 0, 0));
    this.hold.localToWorld(z.set(this.T.len + 0.06, 0, 0));
  }
  dispose() {
    this.d.dispose();
    this.wrap.parent?.remove(this.wrap);
  }
}
