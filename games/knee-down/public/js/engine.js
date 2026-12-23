// The sound of a thousand-cc racing engine, worked out rather than recorded: every combustion is a pressure pulse sent
// down a pipe that rings, at the uneven intervals these engines fire at, driven hard. A few loops are made at fixed
// engine speeds, on the gas and off it; audio.js blends between them and bends their pitch.
// Pure maths (no Web Audio), so the tests can listen to it.

/** Crank angles (degrees out of 720) at which the four cylinders fire. */
export const FIRING = {
  v4: [0, 90, 290, 380], // 90° V4, pins 70° apart: two quick double beats, a growl
  i4: [0, 270, 450, 540], // inline four with a crossplane crank: a hollow drone
};
/** Engine speeds the loops are made at. */
export const LOOPS = [4800, 8200, 12000, 16600];

function rng(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One resonance (two-pole band pass). */
function ring(f, q, sr) {
  const w = (2 * Math.PI * f) / sr;
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al;
  const [b0, a1, a2] = [al / a0, (-2 * Math.cos(w)) / a0, (1 - al) / a0];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x) => {
    const y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/**
 * A loop of the engine at a steady speed. o: { kind 'v4' | 'i4', rpm, load 0 | 1, sr, len (about, s), seed }.
 * Returns a Float32Array whose end runs on into its start.
 */
export function engineLoop({ kind = 'v4', rpm = 12000, load = 1, sr = 44100, len = 0.62, seed = 7 }) {
  const cycle = (120 / rpm) * sr; // samples in two turns of the crank
  const cycles = Math.max(4, Math.round((len * sr) / cycle));
  const n = Math.round(cycles * cycle);
  const per = n / cycles;
  const rnd = rng(seed + rpm);
  const press = new Float32Array(n); // the pressure at the valves
  const hiss = new Float32Array(n); // and the noise that comes with it
  const cyl = [1, 0.86, 0.94, 0.8]; // no two cylinders are quite the same
  // a pulse is a sharp rise and a slower fall, shorter the faster it turns
  const rise = sr * 0.00016;
  const fall = Math.min(per * 0.085, sr * 0.0011) * (load ? 1 : 1.35);
  const put = (t0, a) => {
    const m = Math.ceil(fall * 6);
    const i0 = Math.floor(t0);
    for (let i = 0; i < m; i++) {
      const t = i + i0 + 1 - t0;
      const e = (1 - Math.exp(-t / rise)) * Math.exp(-t / fall);
      const j = (((i + i0 + 1) % n) + n) % n;
      press[j] += a * e;
      hiss[j] += a * e * (rnd() * 2 - 1);
    }
  };
  for (let c = 0; c < cycles; c++)
    FIRING[kind].forEach((deg, k) => {
      const wild = load ? 0.1 : 0.42; // off the gas it burns unevenly
      const a = cyl[k] * (1 - wild * rnd()) * (load ? 1 : 0.62);
      put((c + deg / 720) * per + (rnd() - 0.5) * per * 0.0035, a);
      if (!load && rnd() < 0.05) put((c + deg / 720 + 0.05) * per, 1.7); // and pops in the pipe
    });
  // the pipe: two lengths that throw the pulse back upside down, and the notes of the airbox and the can
  const [d1, d2] = [Math.round(sr / 590), Math.round(sr / 1010)];
  const p1 = new Float32Array(d1);
  const p2 = new Float32Array(d2);
  const F = (
    kind === 'v4'
      ? [
          [255, 1.3, 1.0],
          [520, 1.5, 1.2],
          [1080, 2, 1.05],
          [2300, 2.2, 0.75],
          [4300, 2, 0.4],
        ]
      : [
          [285, 1.3, 0.95],
          [610, 1.7, 1.25],
          [1350, 2.2, 1.0],
          [2700, 2.4, 0.65],
          [4700, 2, 0.35],
        ]
  ).map(([f, q, g]) => [ring(f, q, sr), g * (load ? 1 : f > 900 ? 0.45 : 1)]);
  const out = new Float32Array(n);
  let mean = 0;
  for (const v of press) mean += v / n;
  let dc = 0;
  let [k1, k2] = [0, 0];
  const drive = load ? 3.1 : 1.9;
  let lo = 0;
  const thin = 1 - Math.exp((-2 * Math.PI * (40 + rpm * 0.0125)) / sr);
  // twice round, so that the ringing at the start is that of the end
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < n; i++) {
      const p = press[i] - mean + hiss[i] * (load ? 0.34 : 0.5);
      // a short pipe has no bass: what is slower than it rings is thinned out
      lo += (p - lo) * thin;
      const x = p - lo * 0.8;
      const r1 = p1[k1];
      const r2 = p2[k2];
      const y = x - 0.52 * r1 - 0.3 * r2;
      p1[k1] = y;
      p2[k2] = y;
      k1 = (k1 + 1) % d1;
      k2 = (k2 + 1) % d2;
      let s = y * 0.5;
      for (const [f, g] of F) s += f(y) * g * 1.7;
      s = Math.tanh(s * drive);
      dc += (s - dc) * 0.0009;
      if (pass === 2) out[i] = s - dc;
    }
  // the seam, and an even loudness
  const seam = Math.min(64, n >> 3);
  const step = out[0] - out[n - 1];
  for (let i = 0; i < seam; i++) out[n - 1 - i] += step * 0.5 * (1 - i / seam) ** 2;
  for (let i = 0; i < seam; i++) out[i] -= step * 0.5 * (1 - i / seam) ** 2;
  let sq = 0;
  for (const v of out) sq += v * v;
  const g = 0.32 / Math.sqrt(sq / n || 1);
  for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}

/** How loud each loop is at an engine speed: [[index, level, playback rate]…], never more than two. */
export function blend(rpm) {
  const L = LOOPS;
  if (rpm <= L[0]) return [[0, 1, rpm / L[0]]];
  for (let k = 0; k < L.length - 1; k++) {
    if (rpm > L[k + 1]) continue;
    const f = (rpm - L[k]) / (L[k + 1] - L[k]);
    return [
      [k, Math.cos((f * Math.PI) / 2), rpm / L[k]],
      [k + 1, Math.sin((f * Math.PI) / 2), rpm / L[k + 1]],
    ];
  }
  return [[L.length - 1, 1, rpm / L[L.length - 1]]];
}
