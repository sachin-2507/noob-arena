// How a grand prix motorcycle moves, in numbers. Pure maths (no DOM, no Three.js), shared by the player, the
// computer riders and the tests.
//
// A bike turns by leaning: at a steady lean a, the sideways pull is g·tan(a), so the lean and the speed give the
// radius. The tyres hold about 1.6 g sideways when warm. Speeding up is held back first by the front wheel coming
// off the ground, then by power; braking by the back wheel coming off, helped at speed by the air (at 350 km/h just
// sitting up slows you by almost 1 g). Grip is shared: what a tyre spends on braking it cannot spend on turning.
export const G = 9.81;
export const MASS = 242; // bike, fuel and rider (kg)
const RHO = 1.18;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** The bike every circuit's reference speeds are worked out with. */
export const REF = { power: 208e3, cda: 0.335, grip: 1.6, brake: 1, roll: 1 };

/** Gears: the speed (m/s) each one runs out at, first to sixth. */
export const GEARS = [31, 43, 56, 69, 83, 101];
export const RPM_MAX = 18600;
const RPM_LOW = 9200;
export const rpmAt = (u, gear) => clamp((u / GEARS[gear]) * RPM_MAX, 4200, RPM_MAX + 300);
/** Share of full power at an engine speed: peaky, as these engines are. */
export const torqueShape = (rpm) => {
  const q = rpm / RPM_MAX;
  return clamp(0.42 + 0.62 * Math.sin(clamp((q - 0.22) / 0.72, 0, 1.12) * Math.PI * 0.5), 0.3, 1.02);
};
/** The gear a good rider would be in at this speed (they change up near the limiter). */
export function bestGear(u, was = 0, brake = false) {
  let g = was;
  while (g < 5 && u > GEARS[g] * 0.965) g++;
  while (g > 0 && u < GEARS[g - 1] * (brake ? 0.86 : 0.74)) g--;
  return g;
}
export const LOWRPM = RPM_LOW;

/** Slowing from the air alone, m/s². tuck: 1 behind the screen, 0 sitting up. draft: 0..1 in another bike's wake. */
export const drag = (u, b = REF, tuck = 1, draft = 0) =>
  ((0.5 * RHO * b.cda * (1 + (1 - tuck) * 0.42) * (1 - 0.34 * draft)) / MASS) * u * u;
/** The most a bike can speed up, m/s², before drag: the front wheel coming up, then power. low: ride height device. */
export function thrust(u, b = REF, { gear = bestGear(u), low = 0 } = {}) {
  const lift = G * (0.98 + 0.12 * low) * (1 + (u / 95) ** 2 * 0.55); // wings hold the front down at speed
  const p = (b.power * torqueShape(rpmAt(u, gear))) / (MASS * Math.max(6, u));
  return Math.min(lift, p);
}
/** The hardest a bike can brake upright, m/s², before drag. */
export const braking = (u, b = REF) => 12.4 * b.brake * (1 + (u / 95) ** 2 * 0.28);
/** The most sideways pull the tyres hold, m/s². hold: tyre state (1 = warm and fresh). */
export const cornering = (u, b = REF, hold = 1) => G * b.grip * hold * (1 + (u / 95) ** 2 * 0.1);
/** What is left for speeding up or braking (0..1) while a share `lat` (0..1) of the grip holds the turn. */
export const left = (lat) => Math.sqrt(Math.max(0, 1 - Math.min(1, lat) ** 2));
/** Deepest lean the bike's own geometry and tyres allow at this speed (rad). */
export function leanLimit(u, b = REF, hold = 1) {
  const slow = Math.atan((u * u) / (5.5 * G)); // no bike turns tighter than some 5 m
  return Math.min(slow, Math.atan(cornering(u, b, hold) / G));
}

/* ---------- the racing line ---------- */
/**
 * The path round a lap that bends least (which is the fast one): each point slides across the road until the line is
 * as straight as the edges let it be. Worked out coarse first, then finer. Returns metres right of the middle and
 * the bend (1/m, + = right) at every sample.
 */
export function bestLine({ X, Z, SX, SZ, M, ds, half }) {
  let prev = null;
  let step = 0;
  for (const want of [30, 15, 7.5, 3.75]) {
    const n = Math.round((M * ds) / want);
    const at = (k) => Math.round((k * M) / n) % M;
    const o = new Float64Array(n);
    if (prev)
      for (let k = 0; k < n; k++) {
        const u = (k / n) * step;
        const i = Math.floor(u);
        o[k] = prev[i % step] + (prev[(i + 1) % step] - prev[i % step]) * (u - i);
      }
    const ix = Int32Array.from({ length: n }, (_, k) => at(k));
    const px = (k) => X[ix[k]] + SX[ix[k]] * o[k];
    const pz = (k) => Z[ix[k]] + SZ[ix[k]] * o[k];
    for (let pass = 0; pass < (prev ? 260 : 900); pass++)
      for (let q = 0; q < n; q++) {
        const k = pass % 2 ? n - 1 - q : q;
        const [a, b, c, d] = [(k - 2 + n) % n, (k - 1 + n) % n, (k + 1) % n, (k + 2) % n];
        // least bend: the point sits where the curve through its two neighbours either side would pass
        const tx = (4 * (px(b) + px(c)) - px(a) - px(d)) / 6;
        const tz = (4 * (pz(b) + pz(c)) - pz(a) - pz(d)) / 6;
        const i = ix[k];
        const w = (tx - X[i]) * SX[i] + (tz - Z[i]) * SZ[i];
        o[k] = clamp(o[k] + (w - o[k]) * 1.25, -half, half);
      }
    prev = o;
    step = n;
  }
  const line = new Float32Array(M + 1);
  for (let i = 0; i < M; i++) {
    const u = (i / M) * step;
    const k = Math.floor(u);
    const f = u - k;
    // cubic between the points, so the bend has no steps in it
    const p = [-1, 0, 1, 2].map((e) => prev[(k + e + step) % step]);
    line[i] = clamp(
      p[1] +
        0.5 *
          f *
          (p[2] - p[0] + f * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + f * (3 * (p[1] - p[2]) + p[3] - p[0]))),
      -half,
      half,
    );
  }
  line[M] = line[0];
  const w = Math.max(1, Math.round(4 / ds));
  const wrap = (i) => ((i % M) + M) % M;
  const qx = (i) => X[wrap(i)] + SX[wrap(i)] * line[wrap(i)];
  const qz = (i) => Z[wrap(i)] + SZ[wrap(i)] * line[wrap(i)];
  const k0 = Float32Array.from({ length: M }, (_, i) => {
    const [ax, az] = [qx(i) - qx(i - w), qz(i) - qz(i - w)];
    const [bx, bz] = [qx(i + w) - qx(i), qz(i + w) - qz(i)];
    const [la, lb] = [Math.hypot(ax, az), Math.hypot(bx, bz)];
    return (2 * (ax * bz - az * bx)) / (la * lb * (la + lb) || 1);
  });
  const k = new Float32Array(M + 1);
  for (let i = 0; i < M; i++) {
    let s = 0;
    for (let q = -w; q <= w; q++) s += k0[wrap(i + q)];
    k[i] = s / (2 * w + 1);
  }
  k[M] = k[0];
  return { line, k };
}

/** The fastest a bike can go at every sample of a line with bends LK. skill: share of the grip used (1 = all). */
export function speedProfile({ LK, M, ds, GR, bike = REF, skill = 1, brake = 1 }) {
  const V = new Float32Array(M + 1);
  for (let i = 0; i < M; i++) {
    const k = Math.abs(LK[i]);
    let v = 105;
    if (k > 1e-5) for (let q = 0; q < 4; q++) v = Math.min(105, Math.sqrt((cornering(v, bike) * skill) / k));
    V[i] = v;
  }
  const use = (v, i) => Math.min(1, (v * v * Math.abs(LK[i])) / (cornering(v, bike) * skill));
  for (let lap = 0; lap < 2; lap++) {
    for (let q = 0; q < M; q++) {
      const [i, j] = [q, (q + 1) % M];
      const v = V[i];
      const a = Math.min(thrust(v, bike), 11 * left(use(v, i))) - drag(v, bike) - G * (GR ? GR[i] : 0);
      V[j] = Math.min(V[j], Math.sqrt(Math.max(25, v * v + 2 * a * ds)));
    }
    for (let q = M - 1; q >= 0; q--) {
      const [i, j] = [(q + 1) % M, q];
      const v = V[i];
      const a = braking(v, bike) * brake * left(use(v, i)) * 0.94 + drag(v, bike, 0) + G * (GR ? GR[i] : 0);
      V[j] = Math.min(V[j], Math.sqrt(v * v + 2 * a * ds));
    }
  }
  V[M] = V[0];
  return V;
}
/** Seconds for a lap at these speeds. */
export const lapTime = (V, M, ds) => {
  let t = 0;
  for (let i = 0; i < M; i++) t += (2 * ds) / (V[i] + V[i + 1]);
  return t;
};
