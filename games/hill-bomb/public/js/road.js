// A road from its pieces: a line through space, one sample every metre. No graphics in here, so the tests and the
// game share it. Forward at heading 0 is -z, right is +x; heading grows to the left, as rotation.y does.
import { HW, LEAD, OUT } from './data.js';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
/** The same row of numbers for the same seed. */
export function mulberry(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Averages an array over 2r+1 neighbours, `times` over (three times is nearly a bell curve). */
function soften(a, r, times = 3) {
  const n = a.length;
  let src = Float64Array.from(a);
  for (let k = 0; k < times; k++) {
    const out = new Float64Array(n);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += src[clamp(i, 0, n - 1)];
    for (let i = 0; i < n; i++) {
      out[i] = sum / (2 * r + 1);
      sum += src[clamp(i + r + 1, 0, n - 1)] - src[clamp(i - r, 0, n - 1)];
    }
    src = out;
  }
  return src;
}

export function makeRoad(def) {
  const rad = Math.PI / 180;
  const raw = [];
  const steep = [];
  const put = (m, deg, pc) => {
    for (let i = 0; i < m; i++) {
      raw.push((deg * rad) / m);
      steep.push(pc / 100);
    }
  };
  put(LEAD, 0, 6);
  for (const [m, deg, pc] of def.pieces) put(m, deg, pc);
  put(OUT, 0, 3);
  const N = raw.length + 1;
  const K = soften([...raw, 0], 6);
  const G = soften([...steep, 0.03], 14);
  const X = new Float64Array(N);
  const Y = new Float64Array(N);
  const Z = new Float64Array(N);
  const TH = new Float64Array(N);
  const B = new Float64Array(N); // how much higher the right edge lies, per metre across
  TH[0] = def.heading * rad;
  for (let i = 0; i < N; i++) {
    B[i] = clamp(K[i] * 1.7, -0.055, 0.055);
    if (!i) continue;
    const th = TH[i - 1] + K[i - 1] / 2;
    TH[i] = TH[i - 1] + K[i - 1];
    X[i] = X[i - 1] - Math.sin(th);
    Z[i] = Z[i - 1] - Math.cos(th);
    Y[i] = Y[i - 1] - G[i - 1];
  }
  const finish = N - 1 - OUT;
  const lift = def.top - Y[finish];
  for (let i = 0; i < N; i++) Y[i] += lift;

  const val = (a, s) => {
    const t = clamp(s, 0, N - 1.001);
    const i = t | 0;
    return a[i] + (a[i + 1] - a[i]) * (t - i);
  };
  const road = {
    def,
    N,
    len: N - 1,
    start: LEAD,
    finish,
    X,
    Y,
    Z,
    TH,
    K,
    G,
    B,
    k: (s) => val(K, s),
    th: (s) => val(TH, s),
    grade: (s) => val(G, s),
    bank: (s) => val(B, s),
    y: (s) => val(Y, s),
    /** A spot on the road: s metres along, d metres right of the middle. */
    pos(s, d, out = { x: 0, y: 0, z: 0 }) {
      const th = val(TH, s);
      out.x = val(X, s) + Math.cos(th) * d;
      out.z = val(Z, s) - Math.sin(th) * d;
      out.y = val(Y, s) + val(B, s) * d;
      return out;
    },
    /** The bends, for signs and for the map: {from, to, turn (rad, left +), r (tightest radius)}. */
    bends: [],
  };
  let open = null;
  for (let i = 0; i < N; i++) {
    const on = Math.abs(K[i]) > 0.0045;
    if (open && (!on || Math.sign(K[i]) !== open.side)) {
      open.to = i;
      if (Math.abs(open.turn) > 0.25) road.bends.push(open);
      open = null;
    }
    if (on && !open) open = { from: i, to: i, turn: 0, r: 1e9, side: Math.sign(K[i]), at: i };
    if (open) {
      open.turn += K[i];
      if (1 / Math.abs(K[i]) < open.r) {
        open.r = 1 / Math.abs(K[i]);
        open.at = i;
      }
    }
  }
  return road;
}
export { HW };
