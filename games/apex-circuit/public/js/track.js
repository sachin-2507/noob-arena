// The circuit as numbers: where the road runs, how it climbs and leans, kerbs, gravel, barriers, corners and the
// fastest way round. Nothing here draws, so the tests can use it too.
// Every array holds one value for each sample of the centre line. "lat" is metres from the middle, + to the left.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapA = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
export const mulberry = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x * f + i * 17.3, y * f - i * 9.1);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

/* x, height, z of the points the road goes through */
// prettier-ignore
const POINTS = [
  [-200, 1, -310], [0, 2, -320], [300, 6, -300], [420, 10, -220], [440, 8, -80], [360, 4, 20], [220, 0, 40],
  [160, 0, 140], [240, 4, 260], [380, 8, 320], [300, 10, 430], [80, 6, 420], [-120, 2, 330], [-260, 0, 380],
  [-420, 0, 300], [-470, 0, 100], [-380, 0, -20], [-480, -2, -160], [-400, 0, -300],
];
const RISE = 1.7;

export const HALF = 6.5; // half the road
export const KERB_W = 1.25;
export const ROAD = 0;
export const KERB = 1;
export const GRASS = 2;
export const GRAVEL = 3;
export const APRON = 4; // tarmac beside the road

/** A smooth closed curve through the points (centripetal Catmull-Rom), cut into equal steps. */
function centreLine(pts, step) {
  const n = pts.length;
  const fine = [];
  const at = (i) => pts[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const p = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t = [0];
    for (let k = 1; k < 4; k++)
      t[k] =
        t[k - 1] + Math.sqrt(Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1], p[k][2] - p[k - 1][2]));
    const N = 160;
    for (let j = 0; j < N; j++) {
      const u = lerp(t[1], t[2], j / N);
      const mix = (a, b, ta, tb) => a.map((v, k) => (v * (tb - u) + b[k] * (u - ta)) / (tb - ta));
      const a1 = mix(p[0], p[1], t[0], t[1]);
      const a2 = mix(p[1], p[2], t[1], t[2]);
      const a3 = mix(p[2], p[3], t[2], t[3]);
      const b1 = mix(a1, a2, t[0], t[2]);
      const b2 = mix(a2, a3, t[1], t[3]);
      fine.push(mix(b1, b2, t[1], t[2]));
    }
  }
  return evenly(rounded(evenly(fine, 1.5).out, 13), step);
}
/** Corners as road builders lay them: no kinks, the bend comes in and goes out gently. */
function rounded(pts, r) {
  const n = pts.length;
  let a = pts;
  for (let q = 0; q < 2; q++) {
    const s = [0, 0, 0];
    for (let k = -r; k <= r; k++) a[(k + n) % n].forEach((v, j) => (s[j] += v));
    const b = [];
    for (let i = 0; i < n; i++) {
      b.push(s.map((v) => v / (2 * r + 1)));
      a[(i + r + 1) % n].forEach((v, j) => (s[j] += v - a[(i - r + n) % n][j]));
    }
    a = b;
  }
  return a;
}
/** The same loop cut into equal steps. */
function evenly(fine, step) {
  const M = fine.length;
  const len = [0];
  for (let i = 0; i < M; i++) {
    const a = fine[i];
    const b = fine[(i + 1) % M];
    len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const total = len[M];
  const N = Math.round(total / step);
  const out = [];
  let k = 0;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * total;
    while (len[k + 1] < s) k++;
    const f = (s - len[k]) / (len[k + 1] - len[k]);
    const a = fine[k];
    const b = fine[(k + 1) % M];
    out.push(a.map((v, j) => lerp(v, b[j], f)));
  }
  return { out, total, N };
}

export function makeTrack() {
  const {
    out,
    total: length,
    N,
  } = centreLine(
    POINTS.map(([x, y, z]) => [x, y * RISE, z]),
    1.5,
  );
  const DS = length / N;
  const F = () => new Float32Array(N);
  const [PX, PY, PZ, TX, TZ, LX, LZ] = [F(), F(), F(), F(), F(), F(), F()];
  const soft = (a, r) => {
    const o = F();
    let s = 0;
    for (let k = -r; k <= r; k++) s += a[(k + N) % N];
    for (let i = 0; i < N; i++) {
      o[i] = s / (2 * r + 1);
      s += a[(i + r + 1) % N] - a[(i - r + N) % N];
    }
    return o;
  };
  out.forEach((p, i) => {
    PX[i] = p[0];
    PY[i] = p[1];
    PZ[i] = p[2];
  });
  PY.set(soft(PY, 9));
  const yaw = F();
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const h = (i - 1 + N) % N;
    const dx = PX[j] - PX[h];
    const dz = PZ[j] - PZ[h];
    const l = Math.hypot(dx, dz);
    TX[i] = dx / l;
    TZ[i] = dz / l;
    LX[i] = TZ[i];
    LZ[i] = -TX[i];
    yaw[i] = Math.atan2(TX[i], TZ[i]);
  }
  const raw = F();
  for (let i = 0; i < N; i++) raw[i] = wrapA(yaw[(i + 1) % N] - yaw[i]) / DS;
  const K = soft(raw, 6); // 1 / radius, + bends left
  const K2 = soft(raw, 14);
  // the road leans into its corners, up to about four degrees
  const BANK = soft(
    K2.map((k) => clamp(k * 3.4, -0.07, 0.07)),
    22,
  );
  // how fast the slope changes: + in a dip, - over a crest
  const KV = F();
  for (let i = 0; i < N; i++) KV[i] = (PY[(i + 6) % N] - 2 * PY[i] + PY[(i - 6 + N) % N]) / (36 * DS * DS);
  KV.set(soft(KV, 5));

  /* corners: where, which way, how tight */
  const corners = [];
  {
    let i0 = 0;
    while (Math.abs(K2[i0]) > 1 / 260) i0++;
    for (let k = 0; k < N; k++) {
      const i = (i0 + k) % N;
      if (Math.abs(K2[i]) <= 1 / 260) continue;
      const dir = Math.sign(K2[i]);
      let n = 0;
      let apex = i;
      while (Math.abs(K2[(i + n) % N]) > 1 / 260 && Math.sign(K2[(i + n) % N]) === dir) {
        if (Math.abs(K2[(i + n) % N]) > Math.abs(K2[apex])) apex = (i + n) % N;
        n++;
      }
      k += n - 1;
      if (n * DS < 18) continue;
      corners.push({ from: i, n, to: (i + n) % N, dir, apex, r: 1 / Math.abs(K2[apex]) });
    }
  }
  corners.sort((a, b) => a.from - b.from);

  /* what lies beside the road, [left, right] */
  const kerb = [new Uint8Array(N), new Uint8Array(N)];
  const gravel = [F(), F()]; // how far it reaches in from the barrier, 0..1
  const apron = [F(), F()]; // metres of tarmac past the kerb
  const wall = [F().fill(12.4), F().fill(12.4)]; // the barrier
  const paint = (a, i, n, v = 1) => {
    for (let k = 0; k < n; k++) a[(((i + k) % N) + N) % N] = v;
  };
  const m = (d) => Math.round(d / DS);
  for (const c of corners) {
    const inn = c.dir > 0 ? 0 : 1;
    const outer = 1 - inn;
    paint(kerb[inn], c.from + m(4), c.n - m(8));
    paint(kerb[outer], c.from - m(34), m(44));
    paint(kerb[outer], c.to - m(14), m(52));
    const fast = clamp((130 - c.r) / 90, 0, 1);
    paint(wall[outer], c.from - m(18), c.n + m(52), 17.5 + 7 * fast);
    paint(wall[inn], c.from, c.n, 14.5);
    paint(gravel[outer], c.from - m(6), c.n + m(34), 1);
  }
  // the first corner, at the end of the long straight, has tarmac to run on to before the gravel
  {
    const c = corners.find((q) => q.from > m(120)) || corners[0];
    const o = c.dir > 0 ? 1 : 0;
    paint(apron[o], c.from - m(20), c.n + m(48), 6.5);
    c.name = 'first';
  }
  // the pits lie to the left of the start
  const pit = { from: -m(150), to: m(270), side: 0, wall: 10.2 };
  paint(wall[0], pit.from, pit.to - pit.from, pit.wall);
  paint(gravel[0], pit.from - m(8), pit.to - pit.from + m(16), 0);
  paint(wall[1], -m(95), m(270), 11.4);

  /* which sample is nearest to a place */
  const CELL = 40;
  const cells = new Map();
  const key = (a, b) => (a + 2000) * 4096 + b + 2000;
  for (let i = 0; i < N; i++) {
    const k = key(Math.floor(PX[i] / CELL), Math.floor(PZ[i] / CELL));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  function nearest(x, z, skip) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    let bd = 1e12;
    let bi = -1;
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const arr = cells.get(key(cx + a, cz + b));
        if (!arr) continue;
        for (const i of arr) {
          if (skip && skip(i)) continue;
          const dx = x - PX[i];
          const dz = z - PZ[i];
          const d = dx * dx + dz * dz;
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
      }
    return bi < 0 ? null : { i: bi, d: Math.sqrt(bd) };
  }
  // barriers never reach another piece of the road, and never fold over in a tight bend
  for (const s of [0, 1]) {
    const sg = s ? -1 : 1;
    for (let i = 0; i < N; i++) {
      let w = wall[s][i];
      for (let d = 12; d <= w + 10; d += 2) {
        const q = nearest(PX[i] + LX[i] * sg * d, PZ[i] + LZ[i] * sg * d, (j) => {
          const g = Math.abs(j - i);
          return Math.min(g, N - g) * DS < 60;
        });
        if (q && q.d < d + 1) {
          w = Math.min(w, d - 4);
          break;
        }
      }
      const inside = sg * K2[i];
      if (inside > 0) w = Math.min(w, 0.72 / inside);
      wall[s][i] = Math.max(9.6, w);
    }
    wall[s].set(soft(soft(wall[s], 12), 9));
    gravel[s].set(soft(gravel[s], 9));
    apron[s].set(soft(apron[s], 9));
  }

  /* height of the ground beside and on the road */
  const lean = (i, lat) => -BANK[i] * clamp(lat, -26, 26);
  /** Height of the kerb over the road at d metres past the edge of the road. */
  const kerbH = (d) => (d <= 0 ? 0 : 0.012 + 0.052 * smooth(0, 0.8, d));
  /** Where the gravel begins, in metres from the middle of the road (it runs to 1.4 m before the barrier). */
  const gravelIn = (s, i) => {
    const out = wall[s][i] - 1.4;
    return lerp(out, HALF + Math.max(3.4, apron[s][i] + 0.6), smooth(0.3, 0.7, gravel[s][i]));
  };
  function surface(i, lat) {
    const s = lat >= 0 ? 0 : 1;
    const a = Math.abs(lat);
    const d = a - HALF;
    if (d <= 0) return ROAD;
    if (d <= KERB_W && kerb[s][i]) return KERB;
    if (d <= apron[s][i]) return APRON;
    if (a < wall[s][i] - 1.4 && a > gravelIn(s, i)) return GRAVEL;
    return GRASS;
  }

  /* ---------- the fastest way round: the line that bends least, using all of the road ---------- */
  const line = F();
  {
    const wide = HALF - 1.2; // (the middle of a car two metres wide, a touch of kerb left over)
    // first on every 12th sample, then finer: each point slides sideways to where the bend round it is least
    let o = null;
    for (const [gap, sweeps] of [
      [12, 5000],
      [6, 2500],
      [3, 1200],
    ]) {
      const n = Math.floor(N / gap);
      const idx = Array.from({ length: n }, (_, i) => Math.round((i * N) / n) % N);
      const was = o;
      o = new Float64Array(n);
      if (was)
        for (let i = 0; i < n; i++) {
          const f = (i / n) * was.length;
          const k = Math.floor(f);
          o[i] = lerp(was[k % was.length], was[(k + 1) % was.length], f - k);
        }
      const x = new Float64Array(n);
      const z = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        x[i] = PX[idx[i]] + LX[idx[i]] * o[i];
        z[i] = PZ[idx[i]] + LZ[idx[i]] * o[i];
      }
      for (let q = 0; q < sweeps; q++)
        for (let i = 0; i < n; i++) {
          const a = (i - 2 + n) % n;
          const b = (i - 1 + n) % n;
          const c = (i + 1) % n;
          const d = (i + 2) % n;
          const k = idx[i];
          const ex = (4 * x[b] + 4 * x[c] - x[a] - x[d]) / 6 - PX[k];
          const ez = (4 * z[b] + 4 * z[c] - z[a] - z[d]) / 6 - PZ[k];
          const want = ex * LX[k] + ez * LZ[k];
          o[i] = clamp(o[i] + (want - o[i]) * 1.4, -wide, wide);
          x[i] = PX[k] + LX[k] * o[i];
          z[i] = PZ[k] + LZ[k] * o[i];
        }
    }
    for (let i = 0; i < N; i++) {
      const f = (i / N) * o.length;
      const k = Math.floor(f);
      line[i] = lerp(o[k % o.length], o[(k + 1) % o.length], f - k);
    }
    line.set(soft(soft(line, 3), 3));
  }
  const LK = F(); // how much the line itself bends
  const lineDS = F();
  {
    const x = F();
    const z = F();
    for (let i = 0; i < N; i++) {
      x[i] = PX[i] + LX[i] * line[i];
      z[i] = PZ[i] + LZ[i] * line[i];
    }
    const h = F();
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      lineDS[i] = Math.hypot(x[j] - x[i], z[j] - z[i]);
      h[i] = Math.atan2(x[j] - x[i], z[j] - z[i]);
    }
    for (let i = 0; i < N; i++) LK[i] = wrapA(h[i] - h[(i - 1 + N) % N]) / lineDS[i];
    LK.set(soft(LK, 5));
  }
  /** The speed a car can carry at every sample. mu: grip, cl: downforce / mass, brake and pull in m/s². */
  function speeds({ mu = 1.3, cl = 0.0015, brake = 11, top = 80 } = {}) {
    const v = F();
    for (let i = 0; i < N; i++) {
      const k = Math.max(Math.abs(LK[i]), 1e-5);
      // m v² k = mu (m g + m cl v² + m v² KV) + lean
      const g = 9.81 * (mu + Math.sign(LK[i]) * BANK[i]);
      const q = k - mu * (cl + Math.min(0, KV[i]));
      v[i] = q <= 1e-5 ? top : Math.min(top, Math.sqrt(g / q));
    }
    for (let pass = 0; pass < 2; pass++)
      for (let i = N - 1; i >= 0; i--) {
        const j = (i + 1) % N;
        const slope = (PY[j] - PY[i]) / DS;
        const used = Math.min(1, (v[j] * v[j] * Math.abs(LK[j])) / (9.81 * mu + mu * cl * v[j] * v[j]));
        const b = brake * Math.sqrt(1 - used * used * 0.85) + 9.81 * slope + 0.0005 * v[j] * v[j];
        v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * Math.max(2, b) * lineDS[i]));
      }
    return v;
  }

  let cx = 0;
  let cz = 0;
  for (let i = 0; i < N; i++) {
    cx += PX[i] / N;
    cz += PZ[i] / N;
  }
  return {
    N,
    DS,
    length,
    PX,
    PY,
    PZ,
    TX,
    TZ,
    LX,
    LZ,
    yaw,
    K,
    K2,
    KV,
    BANK,
    corners,
    kerb,
    gravel,
    apron,
    wall,
    pit,
    line,
    LK,
    cx,
    cz,
    nearest,
    lean,
    kerbH,
    surface,
    gravelIn,
    speeds,
    soft,
    /** The sample s metres past the start. */
    at: (s) => ((Math.round(s / DS) % N) + N) % N,
  };
}
