// How a car moves: four tyres, each with its own load, grip and heat, an engine with six gears, wings that press
// harder the faster it goes, and the walls and other cars it can hit. Nothing here draws.
// Axes of a car: x to the left, z forward. Wheels: 0 front left, 1 front right, 2 rear left, 3 rear right.
import { clamp, lerp, wrapA, HALF, ROAD, KERB, GRASS, GRAVEL, APRON } from './track.js';

export const CAR = {
  m: 1320, // kg with the driver
  a: 1.36, // middle of the car to the front axle
  b: 1.34, // and to the rear one
  h: 0.44, // height of its weight
  tw: 1.68, // between left and right wheels
  I: 2150,
  WR: 0.345, // wheel radius
  roll: 0.56, // share of the roll the front axle takes: more makes it push wide, less makes it loose
  cl: 1.95, // downforce per (m/s)²
  aero: 0.42, // share of it on the front
  cd: 0.66,
  brake: 24000, // N, all four together
  bias: 0.6,
  len: 4.62,
  wid: 1.98,
};
const L = CAR.a + CAR.b;
export const GEARS = [-10.5, 11.6, 8.35, 6.45, 5.2, 4.32, 3.68]; // with the final drive
export const IDLE = 1100;
export const REDLINE = 8200;
const SHIFT_UP = 7950;
/** Engine torque in Nm at full throttle. */
export function torque(r) {
  if (r < 1000) return 260;
  if (r < 5200) return 260 + (290 * (r - 1000)) / 4200;
  if (r < 6800) return 550;
  return Math.max(0, 550 - (150 * (r - 6800)) / 1600);
}
// grip and drag of what lies under a wheel, by the kinds in track.js: road, kerb, grass, gravel, apron
export const GRIP = [1.36, 1.24, 0.62, 0.66, 1.3];
const WET = [0.74, 0.62, 0.7, 0.92, 0.74];
const DRAG = [0.013, 0.02, 0.07, 0.3, 0.014];
/** Side force of a tyre against how far it is turned from where it goes: rises, peaks near 7°, then lets go. */
const bite = (B, a) => Math.sin(1.4 * Math.atan(B * a));
const BF = 14.5;
const BR = 17;

export class Car {
  constructor(track, o = {}) {
    this.T = track;
    Object.assign(this, {
      name: '',
      color: '#b3121b',
      num: 1,
      player: false,
      ai: true,
      aids: true, // traction control, ABS and stability
      auto: true, // gears
      wet: 0,
      power: 1,
      wheels: [0, 1, 2, 3].map(() => ({
        surf: 0,
        load: 3200,
        slip: 0, // how fast it slides over the ground, m/s
        temp: 72,
        spin: 0, // turns, for the eye
        rate: 0,
        lock: false,
        lat: 0,
        y: 0,
      })),
      ...o,
    });
    this.reset(0, 0);
  }
  reset(s, lat) {
    const { T } = this;
    const i = T.at(s);
    Object.assign(this, {
      idx: i,
      i0: i,
      x: T.PX[i] + T.LX[i] * lat,
      z: T.PZ[i] + T.LZ[i] * lat,
      y: 0,
      yaw: T.yaw[i],
      vx: 0,
      vz: 0,
      w: 0,
      ax: 0,
      ay: 0,
      steer: 0,
      steerIn: 0, // -1..1 from the player, + left
      steerTo: 0, // radians, from the computer drivers
      thr: 0,
      brk: 0,
      hand: false,
      gear: 1,
      rpm: IDLE,
      shift: 0,
      ask: 0, // gear change asked for by hand
      backT: 0,
      over: 0, // wheelspin, m/s
      draft: 0,
      dist: s,
      lat,
      speed: 0,
      vF: 0,
      vL: 0,
      beta: 0,
      slide: 0,
      squeal: 0,
      esc: 0,
      hit: null,
      shifted: 0,
      cut: 0,
      fly: 0,
    });
    for (const w of this.wheels) Object.assign(w, { temp: 72, slip: 0, lock: false, rate: 0 });
    this.locate();
    this.stand();
  }
  /** Put back on the road where it is, pointing the right way. */
  rescue() {
    const { T, idx } = this;
    const { dist, wheels } = this;
    const temps = wheels.map((w) => w.temp);
    const lat = clamp(this.lat, -HALF + 2, HALF - 2);
    const keep = { gear: 1, dist };
    this.reset(idx * T.DS, lat);
    Object.assign(this, keep);
    wheels.forEach((w, i) => (w.temp = temps[i]));
  }
  /** Where on the circuit it is. */
  locate() {
    const { T } = this;
    const { N, PX, PZ, TX, TZ, LX, LZ, PY } = T;
    let best = this.idx;
    let bd = 1e12;
    for (let k = -20; k <= 20; k++) {
      const i = (this.idx + k + N) % N;
      const dx = this.x - PX[i];
      const dz = this.z - PZ[i];
      const d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    let step = best - this.idx;
    if (step > N / 2) step -= N;
    if (step < -N / 2) step += N;
    this.dist += step * T.DS;
    this.idx = best;
    const along = (this.x - PX[best]) * TX[best] + (this.z - PZ[best]) * TZ[best];
    const i0 = along >= 0 ? best : (best - 1 + N) % N;
    const i1 = (i0 + 1) % N;
    const ex = this.x - PX[i0];
    const ez = this.z - PZ[i0];
    const t = clamp((ex * TX[i0] + ez * TZ[i0]) / T.DS, 0, 1);
    this.i0 = i0;
    this.t = t;
    const lx = lerp(LX[i0], LX[i1], t);
    const lz = lerp(LZ[i0], LZ[i1], t);
    this.lat = (this.x - lerp(PX[i0], PX[i1], t)) * lx + (this.z - lerp(PZ[i0], PZ[i1], t)) * lz;
    this.roadY = lerp(PY[i0], PY[i1], t);
    this.bank = lerp(T.BANK[i0], T.BANK[i1], t);
    this.grade = (PY[i1] - PY[i0]) / T.DS;
    // the way the road goes, seen from the car
    this.dYaw = wrapA(this.yaw - T.yaw[i0]);
  }
  /** What each wheel stands on, and how high. */
  stand() {
    const { T, i0 } = this;
    const c = Math.cos(this.dYaw);
    const s = Math.sin(this.dYaw);
    for (let k = 0; k < 4; k++) {
      const w = this.wheels[k];
      const x = k % 2 ? -CAR.tw / 2 : CAR.tw / 2;
      const z = k < 2 ? CAR.a : -CAR.b;
      // sideways over the road, and along it
      const lat = this.lat + x * c + z * s;
      const i = (i0 + Math.round((z * c - x * s) / T.DS) + T.N) % T.N;
      w.lat = lat;
      w.surf = T.surface(i, lat);
      const d = Math.abs(lat) - HALF;
      w.y =
        this.roadY +
        this.grade * (z * c - x * s) +
        -this.bank * lat +
        (w.surf === KERB ? T.kerbH(d) : w.surf === ROAD || w.surf === APRON ? 0 : -0.03);
    }
    this.y = (this.wheels[0].y + this.wheels[1].y + this.wheels[2].y + this.wheels[3].y) / 4;
  }
  gearbox(dt, vF, throttle, back) {
    const wheel = ((Math.abs(vF) + this.over) / CAR.WR) * 9.549; // rpm of the wheels
    let rpm = wheel * Math.abs(back ? GEARS[0] : GEARS[this.gear]);
    // pulling away, the clutch slips and the engine stays in its power
    if (Math.abs(vF) < 16) rpm = Math.max(rpm, lerp(IDLE + throttle * 5000, rpm, Math.abs(vF) / 16));
    this.rpm += (clamp(rpm, IDLE, REDLINE + 60) - this.rpm) * Math.min(1, dt * 28);
    if (this.shift > 0) {
      this.shift -= dt;
      return;
    }
    if (back) return;
    const to = (g, t) => {
      this.shifted = g - this.gear;
      this.gear = g;
      this.shift = t;
    };
    if (this.auto) {
      if (this.rpm > SHIFT_UP && this.gear < 6 && this.over < 4) to(this.gear + 1, 0.075);
      else if (this.gear > 1) {
        const low = ((Math.abs(vF) / CAR.WR) * 9.549 * GEARS[this.gear - 1]) | 0;
        // braking: down as soon as the engine can take it; pulling: only when it has gone flat
        const want = this.brk > 0.2 ? 7000 : this.thr > 0.5 ? 6300 : 5200;
        if (low < want && (this.gear > 2 || this.speed < 16)) to(this.gear - 1, 0.09);
      }
    } else if (this.ask) {
      const g = clamp(this.gear + this.ask, 1, 6);
      const r = (Math.abs(vF) / CAR.WR) * 9.549 * GEARS[g];
      if (g !== this.gear && r < REDLINE + 350) to(g, this.ask > 0 ? 0.075 : 0.09);
    }
    this.ask = 0;
  }
  step(dt) {
    const { T, wheels } = this;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const lx = fz;
    const lz = -fx;
    let vF = this.vx * fx + this.vz * fz;
    let vL = this.vx * lx + this.vz * lz;
    const sp = Math.hypot(this.vx, this.vz);
    /* backwards: brake at a standstill */
    if (this.gear > 0) {
      if (this.brk > 0.5 && this.thr < 0.1 && vF < 0.6) {
        this.backT += dt;
        if (this.backT > 0.35) {
          this.gear = -1;
          this.backT = 0;
        }
      } else this.backT = 0;
    } else if (this.thr > 0.3 && vF > -0.8) this.gear = 1;
    const back = this.gear < 0;
    const throttle = back ? this.brk : this.thr;
    const braking = back ? this.thr : this.brk;

    /* steering: as far as the front tyres can use at this speed */
    const mu0 = (this.wet ? WET[wheels[0].surf] : 1) * GRIP[wheels[0].surf];
    if (this.ai) {
      this.steer += clamp(this.steerTo - this.steer, -4 * dt, 4 * dt);
    } else {
      const lock = Math.min(0.6, (L * 10.5 * mu0) / Math.max(sp * sp, 1) + 0.075 + 0.35 / (1 + sp * 0.35));
      let to = this.steerIn * lock;
      // the wheel turns into a slide by itself, as it does in a driver's hands
      if (sp > 5 && vF > 0) {
        const slip = Math.atan2(vL - this.w * CAR.b, Math.max(vF, 1));
        const k = this.aids ? 0.8 : 0.7;
        to += clamp(slip * k, -0.4, 0.4) * clamp((Math.abs(slip) - 0.04) / 0.08, 0, 1);
      }
      const rate = Math.abs(to) > Math.abs(this.steer) ? 2.4 : 4.2;
      this.steer += clamp(to - this.steer, -rate * dt, rate * dt);
    }
    this.steer = clamp(this.steer, -0.6, 0.6);

    this.gearbox(dt, vF, throttle, back);

    /* weight on each wheel */
    const g = Math.max(1.5, 9.81 + vF * vF * T.KV[this.i0]);
    const air = CAR.cl * sp * sp * (1 - this.draft * 0.12);
    const pitch = (CAR.h / L) * CAR.m * this.ax * 0.5;
    const rollF = ((CAR.h * CAR.m * this.ay) / CAR.tw) * CAR.roll;
    const rollR = ((CAR.h * CAR.m * this.ay) / CAR.tw) * (1 - CAR.roll);
    const f0 = (CAR.m * g * CAR.b) / L / 2 + (air * CAR.aero) / 2 - pitch;
    const r0 = (CAR.m * g * CAR.a) / L / 2 + (air * (1 - CAR.aero)) / 2 + pitch;
    // a kerb pushes its wheel up
    const N = [f0 - rollF, f0 + rollF, r0 - rollR, r0 + rollR];
    for (let k = 0; k < 2; k++) {
      // an axle whose inner wheel is in the air carries it all on the other
      const a = k * 2;
      if (N[a] < 0) [N[a], N[a + 1]] = [0, N[a + 1] + N[a]];
      if (N[a + 1] < 0) [N[a], N[a + 1]] = [N[a] + N[a + 1], 0];
    }

    /* engine */
    const ratio = back ? GEARS[0] : GEARS[this.gear];
    let pull = 0;
    this.cut = this.shift > 0 || this.rpm >= REDLINE ? 1 : 0;
    if (!this.cut) pull = (torque(this.rpm) * this.power * throttle * ratio * 0.9) / CAR.WR;
    if (back && vF < -11) pull = 0;
    if (throttle < 0.05 && Math.abs(vF) > 1 && this.shift <= 0)
      pull -= (Math.sign(vF) * (18 + this.rpm * 0.011) * Math.abs(ratio)) / CAR.WR;

    /* tyres */
    const cs = Math.cos(this.steer);
    const sn = Math.sin(this.steer);
    const sg = vF >= 0 ? 1 : -1;
    let Fx = 0;
    let Fy = 0;
    let Tq = 0;
    let drag = 0;
    let slide = 0;
    let squeal = 0;
    let spill = 0; // drive that one rear wheel cannot use and the limited-slip diff hands to the other
    let excess = 0;
    const F = [0, 0, 0, 0];
    const Y = [0, 0, 0, 0];
    const cap = [0, 0, 0, 0];
    const roll = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = wheels[k];
      const front = k < 2;
      const x = k % 2 ? -CAR.tw / 2 : CAR.tw / 2;
      const z = front ? CAR.a : -CAR.b;
      const P = N[k];
      w.load += (P - w.load) * Math.min(1, dt * 20);
      const vf = vF - this.w * x;
      const vl = vL + this.w * z;
      const turned = front ? this.steer * sg : 0;
      const alpha = Math.atan2(vl, Math.max(Math.abs(vf), 0.8)) - turned;
      let mu = GRIP[w.surf] * (this.wet ? lerp(1, WET[w.surf], this.wet) : 1);
      const warm = (w.temp - 92) / 115;
      mu *= Math.max(0.84, 1 - warm * warm);
      mu *= clamp(1.045 - 0.045 * (P / 3240), 0.8, 1.06); // twice the load is less than twice the grip
      if (!front) mu *= 1.035;
      if (!front && this.over > 1) mu *= 1 - Math.min(0.1, this.over * 0.008);
      if (!front && this.hand) mu *= 0.62;
      const max = mu * P;
      const soft = w.surf === GRASS || w.surf === GRAVEL ? 0.55 : 1;
      let fy = -max * bite((front ? BF : BR) * soft, alpha);
      /* along the wheel */
      let brake = braking * CAR.brake * (front ? CAR.bias : 1 - CAR.bias) * 0.5;
      if (this.hand && !front) brake += 2600;
      let fx = -clamp(vf * 3500, -brake, brake);
      if (!front) fx += pull / 2;
      w.lock = false;
      let free = 0;
      if (this.aids || this.ai) {
        // ABS and traction control: only what the corner leaves over, but always enough to stop
        const left = Math.sqrt(Math.max(0, (0.97 * max) ** 2 - fy * fy));
        const least = (fx * vf < 0 ? (front ? 0.55 : 0.25) : 0.12) * max;
        const lim = Math.max(left, least);
        if (Math.abs(fx) > lim) {
          free = Math.abs(fx) - lim;
          fx = Math.sign(fx) * lim;
        }
      } else if (Math.abs(fx) > max) {
        free = Math.abs(fx) - max;
        if (fx * vf < 0 && Math.abs(vf) > 2 && brake > max) w.lock = true;
        fx = Math.sign(fx) * max * (w.lock ? 0.86 : 0.84);
      }
      if (!front && fx * vf >= 0 && free > 0) excess += free;
      cap[k] = max;
      F[k] = fx;
      Y[k] = fy;
      roll[k] = vf;
      /* how much it slides */
      const locked = w.lock ? Math.abs(vf) : 0;
      const spun = !front && this.over > 0.3 ? this.over : 0;
      w.slip = Math.hypot(vl * cs, Math.max(locked, spun));
      const past = Math.abs(alpha) - (front ? 0.115 : 0.1);
      const s = sp > 3 ? clamp(past * 5, 0, 1) + (w.lock ? 0.8 : 0) + Math.min(1, spun * 0.12) : 0;
      if (w.surf === ROAD || w.surf === APRON || w.surf === KERB) squeal += s * Math.min(1, P / 3000);
      w.slide = s;
      slide = Math.max(slide, s);
      drag += DRAG[w.surf] * P;
      /* heat from rubbing, cooled by the air */
      const heat = (Math.abs(fy * vl) + Math.abs(fx) * (Math.abs(vf) * 0.012 + w.slip * 0.3)) * 0.00021;
      w.temp += (heat + 1.3 - (w.temp - 24) * (0.02 + sp * 0.0004)) * dt * (this.wet ? 0.7 : 1);
      w.temp = clamp(w.temp, 20, 160);
    }
    if (!(this.aids || this.ai)) {
      // the limited-slip differential
      const [a, b] = [Math.abs(F[2]), Math.abs(F[3])];
      if (pull * sg > 0 && Math.abs(a - b) > 50) {
        const k = a < b ? 3 : 2;
        spill = Math.min(cap[k] - Math.abs(F[k]), excess * 0.45);
        if (spill > 0) F[k] += Math.sign(pull) * spill;
      }
    }
    this.over +=
      ((excess > 200 && throttle > 0.05 && !(this.aids || this.ai) ? Math.min(16, excess * 0.0022) : 0) -
        this.over) *
      Math.min(1, dt * 6);
    for (let k = 0; k < 4; k++) {
      const max = cap[k];
      const fx = F[k];
      const fy = Y[k] * Math.sqrt(Math.max(0.02, 1 - (fx / (max || 1)) ** 2));
      const x = k % 2 ? -CAR.tw / 2 : CAR.tw / 2;
      const z = k < 2 ? CAR.a : -CAR.b;
      const X = k < 2 ? fx * cs - fy * sn : fx;
      const S = k < 2 ? fx * sn + fy * cs : fy;
      Fx += X;
      Fy += S;
      Tq += z * S - x * X;
      const w = wheels[k];
      const to = w.lock ? 0 : roll[k] + (k > 1 ? this.over * sg : 0);
      w.rate += (to - w.rate) * Math.min(1, dt * 40);
      w.spin += (w.rate / CAR.WR) * dt;
    }

    /* air, hills and the lean of the road */
    const wind = CAR.cd * (1 - this.draft * 0.34) * vF * Math.abs(vF);
    const up = fx * T.TX[this.i0] + fz * T.TZ[this.i0];
    const side = lx * T.LX[this.i0] + lz * T.LZ[this.i0];
    const across = fx * T.LX[this.i0] + fz * T.LZ[this.i0];
    const G = CAR.m * 9.81;
    Fx += -wind - clamp(vF * 2500, -drag, drag) - G * this.grade * up + G * this.bank * across;
    Fy +=
      -0.9 * vL * Math.abs(vL) +
      G * this.bank * side -
      G * this.grade * (lx * T.TX[this.i0] + lz * T.TZ[this.i0]);

    /* stability control brakes a single wheel */
    let esc = 0;
    if ((this.aids || this.ai) && sp > 4 && !this.hand) {
      const most = (mu0 * (g + air / CAR.m) * 1.02) / sp;
      const want = clamp((vF * Math.tan(this.steer)) / (L + 0.0012 * sp * sp), -most, most);
      const e = this.w - want;
      if (e * this.w > 0 && Math.abs(e) > 0.03) esc = -clamp(e * CAR.I * 13, -13000, 13000);
    }
    this.esc = Math.abs(esc);
    Tq += esc;
    const ax = Fx / CAR.m;
    const ay = Fy / CAR.m;
    const slow = (Math.min(this.esc * 0.18, 2500) * Math.sign(vF)) / CAR.m;
    this.vx += ((ax - slow) * fx + ay * lx) * dt;
    this.vz += ((ax - slow) * fz + ay * lz) * dt;
    this.w += (Tq / CAR.I) * dt;
    this.ax += (ax - this.ax) * Math.min(1, dt * 9);
    this.ay += (ay - this.ay) * Math.min(1, dt * 9);

    /* at a crawl tyres roll, they do not slide */
    const now = Math.hypot(this.vx, this.vz);
    if (now < 5) {
      const t = 1 - now / 5;
      vF = this.vx * fx + this.vz * fz;
      vL = this.vx * lx + this.vz * lz;
      this.w += ((vF * Math.tan(this.steer)) / L - this.w) * Math.min(1, t * dt * 30);
      vL *= 1 - Math.min(1, t * dt * 14);
      if (throttle < 0.05 && Math.abs(vF) < 0.4) vF *= 1 - Math.min(1, dt * 12);
      this.vx = vF * fx + vL * lx;
      this.vz = vF * fz + vL * lz;
    }
    this.yaw = wrapA(this.yaw + this.w * dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.speed = Math.hypot(this.vx, this.vz);
    this.vF = vF;
    this.vL = vL;
    this.beta = this.speed > 3 ? Math.atan2(vL, Math.abs(vF)) : 0;
    this.slide = slide;
    this.squeal += (clamp(squeal * 0.55, 0, 1) - this.squeal) * Math.min(1, dt * 14);
    this.locate();
    this.walls();
    this.stand();
  }
  /** A push at a point of the car (from its middle), in N s. */
  push(px, pz, rx, rz) {
    this.vx += px / CAR.m;
    this.vz += pz / CAR.m;
    this.w += (rz * px - rx * pz) / CAR.I;
  }
  walls() {
    const { T, i0 } = this;
    const c = Math.cos(this.dYaw);
    const s = Math.sin(this.dYaw);
    for (let k = 0; k < 4; k++) {
      const x = ((k % 2 ? -1 : 1) * CAR.wid) / 2;
      const z = ((k < 2 ? 1 : -1) * CAR.len) / 2;
      const lat = this.lat + x * c + z * s;
      const i = (i0 + Math.round((z * c - x * s) / T.DS) + T.N) % T.N;
      const side = lat >= 0 ? 0 : 1;
      const deep = Math.abs(lat) - T.wall[side][i];
      if (deep <= 0) continue;
      const sg = side ? -1 : 1;
      const nx = -T.LX[i] * sg;
      const nz = -T.LZ[i] * sg;
      this.x += nx * deep;
      this.z += nz * deep;
      this.lat -= sg * deep;
      // the corner that touches
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const rx = fz * x + fx * z;
      const rz = -fx * x + fz * z;
      const vx = this.vx + this.w * rz;
      const vz = this.vz - this.w * rx;
      const vn = vx * nx + vz * nz;
      if (vn >= 0) continue;
      const tx = -nz;
      const tz = nx;
      const rn = rz * nx - rx * nz;
      const J = (-vn * 1.18) / (1 / CAR.m + (rn * rn) / CAR.I);
      this.push(nx * J, nz * J, rx, rz);
      const vt = vx * tx + vz * tz;
      const rt = rz * tx - rx * tz;
      const Jt = clamp(-vt / (1 / CAR.m + (rt * rt) / CAR.I), -J * 0.22, J * 0.22);
      this.push(tx * Jt, tz * Jt, rx, rz);
      this.strike(-vn, x, z, 'wall');
    }
  }
  /** Remembers the hardest knock since somebody last looked. */
  strike(v, x, z, what) {
    if (v > 0.6 && (!this.hit || v > this.hit.v)) this.hit = { v, x, z, what };
  }
}

/** Two cars as boxes: pushed apart, with a knock where they touch. Returns how hard it was. */
export function bump(A, B) {
  const dx = B.x - A.x;
  const dz = B.z - A.z;
  if (dx * dx + dz * dz > 26) return 0;
  const [hl, hw] = [CAR.len / 2 - 0.06, CAR.wid / 2 - 0.05];
  const axes = [];
  for (const c of [A, B]) {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    axes.push([s, k], [k, -s]);
  }
  const reach = (c, nx, nz) =>
    Math.abs(Math.sin(c.yaw) * nx + Math.cos(c.yaw) * nz) * hl +
    Math.abs(Math.cos(c.yaw) * nx - Math.sin(c.yaw) * nz) * hw;
  let deep = 1e9;
  let n = null;
  for (const [ax, az] of axes) {
    const d = dx * ax + dz * az;
    const o = reach(A, ax, az) + reach(B, ax, az) - Math.abs(d);
    if (o <= 0) return 0;
    if (o < deep) {
      deep = o;
      n = d < 0 ? [-ax, -az] : [ax, az];
    }
  }
  const [nx, nz] = n; // from A to B
  A.x -= nx * deep * 0.5;
  A.z -= nz * deep * 0.5;
  B.x += nx * deep * 0.5;
  B.z += nz * deep * 0.5;
  // where they touch: the middle of the corners of each that lie in the other
  let px = 0;
  let pz = 0;
  let m = 0;
  for (const [c, o] of [
    [A, B],
    [B, A],
  ]) {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    const os = Math.sin(o.yaw);
    const ok = Math.cos(o.yaw);
    for (const [x, z] of [
      [hw, hl],
      [-hw, hl],
      [hw, -hl],
      [-hw, -hl],
    ]) {
      const wx = c.x + k * x + s * z;
      const wz = c.z - s * x + k * z;
      const ex = wx - o.x;
      const ez = wz - o.z;
      if (Math.abs(ex * os + ez * ok) < hl + 0.12 && Math.abs(ex * ok - ez * os) < hw + 0.12) {
        px += wx;
        pz += wz;
        m++;
      }
    }
  }
  if (m) {
    px /= m;
    pz /= m;
  } else {
    px = (A.x + B.x) / 2;
    pz = (A.z + B.z) / 2;
  }
  const [ax, az, bx, bz] = [px - A.x, pz - A.z, px - B.x, pz - B.z];
  const rvx = B.vx + B.w * bz - (A.vx + A.w * az);
  const rvz = B.vz - B.w * bx - (A.vz - A.w * ax);
  const vn = rvx * nx + rvz * nz;
  if (vn >= 0) return 0;
  const an = az * nx - ax * nz;
  const bn = bz * nx - bx * nz;
  const J = (-vn * 1.15) / (2 / CAR.m + (an * an + bn * bn) / CAR.I);
  A.push(-nx * J, -nz * J, ax, az);
  B.push(nx * J, nz * J, bx, bz);
  const tx = -nz;
  const tz = nx;
  const vt = rvx * tx + rvz * tz;
  const Jt = clamp((-vt * CAR.m) / 2.6, -J * 0.18, J * 0.18);
  A.push(-tx * Jt, -tz * Jt, ax, az);
  B.push(tx * Jt, tz * Jt, bx, bz);
  const local = (c, x, z) => [
    Math.cos(c.yaw) * x - Math.sin(c.yaw) * z,
    Math.sin(c.yaw) * x + Math.cos(c.yaw) * z,
  ];
  A.strike(-vn, ...local(A, ax, az), 'car');
  B.strike(-vn, ...local(B, bx, bz), 'car');
  return -vn;
}
