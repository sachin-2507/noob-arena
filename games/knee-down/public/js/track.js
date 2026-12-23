// A circuit: corners given as real corners (a point and a radius), joined by straights, eased in and out the way
// a road is laid out. Everything else works in "distance along the lap" (d, metres) and "lateral" (x, metres
// right of the middle of the road). Pure maths, no Three.js, so `npm test` can check every circuit in Node.
import { HW } from './data.js';
import { bestLine, speedProfile } from './phys.js';

export const KERB = 1.5; // width of a kerb (m)
export const PITLANE = 15; // from the pit wall to the garages (m)
/** Where rider k (0 = pole) waits: rows of three, each a bike's length behind the one beside. */
export const gridSlot = (k) => ({ d: -5 - k * 4.4, x: ((k % 3) - 1) * 4 });
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Corner points [[x, z, r], ...] to a dense closed polyline of straights and arcs. Returns { pts, tight }. */
function fillet(P, startAt) {
  const n = P.length;
  const V = P.map(([x, z, r], i) => {
    const [ax, az] = P[(i - 1 + n) % n];
    const [bx, bz] = P[(i + 1) % n];
    const [l0, l1] = [Math.hypot(x - ax, z - az), Math.hypot(bx - x, bz - z)];
    const d0 = [(x - ax) / l0, (z - az) / l0];
    const d1 = [(bx - x) / l1, (bz - z) / l1];
    const cross = d0[0] * d1[1] - d0[1] * d1[0];
    const turn = Math.atan2(cross, d0[0] * d1[0] + d0[1] * d1[1]);
    return { x, z, r, d0, d1, turn, l1, T: r * Math.tan(Math.abs(turn) / 2) };
  });
  const tight = [];
  V.forEach((v, i) => {
    const w = V[(i + 1) % n];
    if (v.T + w.T > v.l1)
      tight.push(`corners ${i} and ${(i + 1) % n} overlap by ${Math.round(v.T + w.T - v.l1)} m`);
  });
  const pts = [];
  const line = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.max(1, Math.round(l / 1.2));
    for (let k = 0; k < m; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]);
  };
  const out = (v) => [v.x + v.d1[0] * v.T, v.z + v.d1[1] * v.T];
  const into = (v) => [v.x - v.d0[0] * v.T, v.z - v.d0[1] * v.T];
  const s0 = out(V[0]);
  const from = [s0[0] + V[0].d1[0] * startAt, s0[1] + V[0].d1[1] * startAt];
  let at = from;
  for (let i = 1; i <= n; i++) {
    const v = V[i % n];
    const a = into(v);
    line(at, a);
    const sg = Math.sign(v.turn);
    // the arc's centre is square to the way in, on the side it turns to
    const c = [a[0] - v.d0[1] * sg * v.r, a[1] + v.d0[0] * sg * v.r];
    const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
    const m = Math.max(2, Math.round((Math.abs(v.turn) * v.r) / 1.2));
    for (let k = 0; k < m; k++) {
      const q = a0 + (v.turn * k) / m;
      pts.push([c[0] + Math.cos(q) * v.r, c[1] + Math.sin(q) * v.r]);
    }
    at = out(v);
  }
  line(at, from);
  return { pts, tight };
}
/** Evenly spaced points round a closed polyline. */
function resample(pts, spacing) {
  const n = pts.length;
  const cum = [0];
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % n]];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = cum[n];
  const M = Math.round(L / spacing);
  const out = [];
  let j = 0;
  for (let i = 0; i < M; i++) {
    const s = (i * L) / M;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const [a, b] = [pts[j], pts[(j + 1) % n]];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { pts: out, L };
}
/** Running mean round the lap, w samples either side. */
function blur(A, w) {
  const n = A.length;
  const out = new Float32Array(n);
  let s = 0;
  for (let k = -w; k <= w; k++) s += A[(k + n) % n];
  for (let i = 0; i < n; i++) {
    out[i] = s / (2 * w + 1);
    s += A[(i + w + 1) % n] - A[(i - w + n) % n];
  }
  return out;
}

export function buildPath(def, spacing = 1.25) {
  const { pts: raw, tight } = fillet(def.pts, def.start || 0);
  // ease the way into and out of every corner: the bend grows over some 20 m instead of all at once
  let r = resample(raw, spacing);
  for (let pass = 0; pass < 2; pass++) {
    const w = Math.round((def.ease || 9) / spacing);
    const bx = blur(
      Float32Array.from(r.pts, (p) => p[0]),
      w,
    );
    const bz = blur(
      Float32Array.from(r.pts, (p) => p[1]),
      w,
    );
    r = resample(
      r.pts.map((_, i) => [bx[i], bz[i]]),
      spacing,
    );
  }
  const L = r.L;
  const M = r.pts.length;
  const ds = L / M;
  const wrap = (i) => ((i % M) + M) % M;
  const F = () => new Float32Array(M + 1);
  const [X, Y, Z, TX, TY, TZ, SX, SZ, K, GR] = Array.from({ length: 10 }, F);
  for (let i = 0; i <= M; i++) [X[i], Z[i]] = r.pts[i % M];

  /* hills: heights at places round the lap, joined smoothly */
  const H = (def.hills || [[0, 0]]).map(([u, h]) => [u * L, h]).sort((a, b) => a[0] - b[0]);
  const h0 = Float32Array.from({ length: M }, (_, i) => {
    const s = i * ds;
    let k = H.length - 1;
    while (k > 0 && H[k][0] > s) k--;
    let [a, b] = [H[k], H[(k + 1) % H.length]];
    if (H[0][0] > s) [a, b] = [H[H.length - 1], H[0]];
    const a0 = a[0] > s ? a[0] - L : a[0];
    const b0 = b[0] <= a0 ? b[0] + L : b[0];
    return a[1] + (b[1] - a[1]) * smooth(a0, b0, s);
  });
  const hy = blur(blur(h0, Math.round(24 / ds)), Math.round(24 / ds));
  // level ground along the start straight, where the pits and the long stand are
  for (let i = 0; i <= M; i++) {
    const s = (i % M) * ds;
    const q = s > L / 2 ? s - L : s;
    const flat = smooth(-300, -165, q) * (1 - smooth(140, 290, q));
    Y[i] = hy[i % M] * (1 - flat) + hy[0] * flat;
  }

  /* direction, right-hand side, curvature (+ = turning right), slope */
  for (let i = 0; i <= M; i++) {
    const [a, b] = [wrap(i - 1), wrap(i + 1)];
    const [tx, ty, tz] = [X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]];
    const l = Math.hypot(tx, ty, tz) || 1;
    const h = Math.hypot(tx, tz) || 1;
    TX[i] = tx / l;
    TY[i] = ty / l;
    TZ[i] = tz / l;
    SX[i] = -tz / h;
    SZ[i] = tx / h;
    GR[i] = ty / l;
  }
  const K0 = Float32Array.from({ length: M }, (_, i) => {
    const [a, b] = [wrap(i - 1), wrap(i + 1)];
    return ((TX[b] - TX[a]) * SX[i] + (TZ[b] - TZ[a]) * SZ[i]) / (2 * ds);
  });
  const K1 = blur(K0, Math.round(5 / ds));
  for (let i = 0; i <= M; i++) K[i] = K1[i % M];

  /* the corners: where the road bends, how much, and the tightest spot of each */
  const corners = [];
  {
    const on = (i) => Math.abs(K[wrap(i)]) > 1 / 480;
    let i0 = 0;
    while (on(i0)) i0++;
    for (let q = 0; q < M; q++) {
      const i = i0 + q;
      if (!on(i) || (on(i - 1) && K[wrap(i)] * K[wrap(i - 1)] > 0)) continue;
      const side = Math.sign(K[wrap(i)]);
      let j = i;
      let turn = 0;
      let apex = i;
      while (on(j) && Math.sign(K[wrap(j)]) === side && j < i + M) {
        turn += Math.abs(K[wrap(j)]) * ds;
        if (Math.abs(K[wrap(j)]) > Math.abs(K[wrap(apex)])) apex = j;
        j++;
      }
      if (turn < 0.16) continue;
      const mid = Math.round((i + j) / 2);
      if (Math.abs(K[wrap(mid)]) > Math.abs(K[wrap(apex)]) * 0.93) apex = mid;
      corners.push({
        a: i % M,
        len: j - i,
        n: (j - i) * ds,
        apex: apex % M,
        side,
        turn,
        r: 1 / Math.abs(K[wrap(apex)]),
      });
    }
    corners.sort((a, b) => a.a - b.a);
    corners.forEach((c, k) => ((c.no = k + 1), (c.name = (def.names || [])[k] || '')));
  }

  /* the racing line and how fast it can be ridden (on the reference bike) */
  const { line, k: LK } = bestLine({ X, Z, SX, SZ, M, ds, half: HW - 0.75 });
  const VP = speedProfile({ LK, M, ds, GR });

  /* room beside the road: more where a rider who gets it wrong would end up, less where the lap passes near itself */
  const need = [new Float32Array(M).fill(def.verge || 13), new Float32Array(M).fill(def.verge || 13)]; // left, right
  const gravel = [new Float32Array(M), new Float32Array(M)]; // how much of the run-off is a gravel bed
  const paved = [new Float32Array(M).fill(0), new Float32Array(M).fill(0)]; // metres of asphalt beyond the kerb
  for (const c of corners) {
    const v = VP[c.a];
    const out = c.side > 0 ? 0 : 1; // a right-hander throws you to the left
    const room = clamp(15 + (v * v) / 85, 20, def.room || 46) * (c.turn < 0.35 ? 0.72 : 1);
    const from = -Math.round((20 + v * 0.35) / ds);
    const to = c.len + Math.round((30 + v * 0.55) / ds);
    for (let q = from; q <= to; q++) {
      const i = wrap(c.a + q);
      need[out][i] = Math.max(need[out][i], room);
      if (q > from / 2 && q < c.len + 24 / ds && c.turn > 0.35) gravel[out][i] = 1;
      paved[out][i] = Math.max(paved[out][i], def.tarmac || 5);
    }
  }
  // the pits: a lane and its wall on the right of the start straight
  const pit = { a: -(def.pit?.[0] ?? 190), b: def.pit?.[1] ?? 150 };
  const inPit = (s) => {
    const q = s > L / 2 ? s - L : s;
    return q > pit.a && q < pit.b;
  };
  for (let i = 0; i < M; i++) {
    const s = i * ds;
    const q = s > L / 2 ? s - L : s;
    if (q > pit.a - 90 && q < pit.b + 60) {
      need[1][i] = 10.5;
      need[0][i] = 11;
      gravel[0][i] = gravel[1][i] = 0;
      paved[0][i] = paved[1][i] = 3.4;
    }
  }
  // two pieces of road near each other share what lies between them
  const cap = [new Float32Array(M).fill(999), new Float32Array(M).fill(999)];
  const apart = Math.round(90 / ds);
  for (let i = 0; i < M; i += 2)
    for (let j = 0; j < M; j += 3) {
      const g = Math.min(wrap(i - j), wrap(j - i));
      if (g < apart) continue;
      const [dx, dz] = [X[j] - X[i], Z[j] - Z[i]];
      const e = Math.hypot(dx, dz);
      if (e > 110) continue;
      const lat = (dx * SX[i] + dz * SZ[i]) / e;
      if (Math.abs(lat) < 0.25) continue;
      const sd = lat > 0 ? 1 : 0;
      const free = Math.max(HW + 3.2, e / 2 - 2.4);
      for (const k of [i, wrap(i + 1)]) if (free < cap[sd][k]) cap[sd][k] = free;
    }
  const wide = (A, C) => {
    // widest nearby, then eased; the caps spread too, so nothing sticks out into the road next door
    const n = Math.round(10 / ds);
    const up = Float32Array.from(A, (_, i) => {
      let m = 0;
      for (let q = -n; q <= n; q += 2) m = Math.max(m, A[wrap(i + q)]);
      return m;
    });
    const dn = Float32Array.from(C, (_, i) => {
      let m = 999;
      for (let q = -n; q <= n; q++) m = Math.min(m, C[wrap(i + q)]);
      return m;
    });
    const e = blur(blur(up, Math.round(12 / ds)), Math.round(12 / ds));
    const g = blur(
      Float32Array.from(dn, (v) => Math.min(v, 60)),
      Math.round(8 / ds),
    );
    return Float32Array.from({ length: M + 1 }, (_, i) => Math.min(e[i % M], g[i % M], dn[i % M]));
  };
  // walls can't cut across the inside of a bend tighter than they are far away
  const curl = (sd) =>
    Float32Array.from({ length: M }, (_, i) => {
      const k = K[i] * (sd ? 1 : -1);
      return Math.min(cap[sd][i], k > 1 / 300 ? Math.max(HW + 3.2, 0.62 / k) : 999);
    });
  const WL = wide(need[0], curl(0));
  const WR = wide(need[1], curl(1));
  // the verge behind each barrier, as wide as the next stretch of road leaves room for
  const back = (sd, W) => {
    const n = Math.round(10 / ds);
    const v = Float32Array.from({ length: M }, (_, i) => {
      let m = 999;
      for (let q = -n; q <= n; q++) m = Math.min(m, cap[sd][wrap(i + q)]);
      return clamp(m + 2.4 - W[i], 1.6, 5.5);
    });
    const b = blur(v, Math.round(5 / ds));
    return Float32Array.from({ length: M + 1 }, (_, i) => Math.min(v[i % M], b[i % M]));
  };
  const VL = back(0, WL);
  const VR = back(1, WR);
  const ease2 = (A, w) => {
    const b = blur(blur(A, w), w);
    return Float32Array.from({ length: M + 1 }, (_, i) => b[i % M]);
  };
  const GL = ease2(gravel[0], Math.round(5 / ds));
  const GRV = ease2(gravel[1], Math.round(5 / ds));
  const PL = ease2(paved[0], Math.round(8 / ds));
  const PR = ease2(paved[1], Math.round(8 / ds));

  /* kerbs: at the apex on the inside, on the way out (and a little on the way in) on the outside */
  const KL = new Float32Array(M + 1);
  const KR = new Float32Array(M + 1);
  for (const c of corners) {
    const [inn, out] = c.side > 0 ? [KR, KL] : [KL, KR];
    const mark = (A, i0, i1) => {
      for (let q = Math.round(i0); q <= i1; q++) A[wrap(q)] = 1;
    };
    const len = Math.max(18 / ds, Math.min(c.len * 0.62, 90 / ds));
    mark(inn, c.apex - len / 2 - 4 / ds, c.apex + len / 2 + 4 / ds);
    mark(out, c.a + c.len - 10 / ds, c.a + c.len + clamp(VP[c.a] * 0.7, 18, 44) / ds);
    if (c.turn > 0.7) mark(out, c.a - 26 / ds, c.a + 4 / ds);
  }
  for (const A of [KL, KR]) {
    // no kerb across the pits, no gaps or crumbs shorter than a few metres
    for (let i = 0; i < M; i++) if (inPit(i * ds)) A[i] = 0;
    A[M] = A[0];
  }

  const path = {
    def,
    L,
    M,
    ds,
    X,
    Y,
    Z,
    TX,
    TY,
    TZ,
    SX,
    SZ,
    K,
    GR,
    WL,
    WR,
    KL,
    KR,
    PL,
    PR,
    GL,
    GRV,
    VL,
    VR,
    line,
    LK,
    VP,
    corners,
    pit,
    inPit,
    tight,
    TUN: new Uint8Array(M + 1),
    elev: [],
    tunnels: [],
  };
  /** Interpolated frame at distance d (any lap). Fills and returns `o`. */
  path.at = (d, o = {}) => {
    const u = ((((d % L) + L) % L) / L) * M;
    const i = Math.min(M - 1, Math.floor(u));
    const f = u - i;
    const e = i + 1;
    o.x = X[i] + (X[e] - X[i]) * f;
    o.y = Y[i] + (Y[e] - Y[i]) * f;
    o.z = Z[i] + (Z[e] - Z[i]) * f;
    o.tx = TX[i] + (TX[e] - TX[i]) * f;
    o.ty = TY[i] + (TY[e] - TY[i]) * f;
    o.tz = TZ[i] + (TZ[e] - TZ[i]) * f;
    o.sx = SX[i] + (SX[e] - SX[i]) * f;
    o.sz = SZ[i] + (SZ[e] - SZ[i]) * f;
    o.k = K[i] + (K[e] - K[i]) * f;
    o.wl = WL[i] + (WL[e] - WL[i]) * f;
    o.wr = WR[i] + (WR[e] - WR[i]) * f;
    o.line = line[i] + (line[e] - line[i]) * f;
    o.lk = LK[i] + (LK[e] - LK[i]) * f;
    o.i = i;
    return o;
  };
  /** Sample index for a distance (any lap). */
  path.idx = (d) => Math.round(((((d % L) + L) % L) / L) * M) % M;
  /** What is under a wheel: 0 road, 1 kerb, 2 asphalt run-off, 3 grass, 4 gravel. */
  path.under = (i, x) => {
    const a = Math.abs(x);
    if (a <= HW) return 0;
    const left = x < 0;
    if (a <= HW + KERB && (left ? KL : KR)[i]) return 1;
    const p = (left ? PL : PR)[i];
    if (a <= HW + p) return 2;
    return (left ? GL : GRV)[i] > 0.5 && a < (left ? WL : WR)[i] - 3 ? 4 : 3;
  };
  /** Metres from the middle of the road to the barrier: f = 1 on the right, -1 on the left. */
  path.wall = (i, f) => (f > 0 ? WR : WL)[i % M];
  /** How far a place is outside the barriers (negative: inside them); slow, for planning only. */
  path.outside = (x, z) => {
    let m = 1e9;
    for (let i = 0; i < M; i += 3) {
      const [dx, dz] = [x - X[i], z - Z[i]];
      const d = Math.hypot(dx, dz);
      if (d - 50 < m) m = Math.min(m, d - (dx * SX[i] + dz * SZ[i] > 0 ? WR[i] : WL[i]));
    }
    return m;
  };
  // air fences stand where a rider who falls will end up: outside the corners and just after them
  const soft = [new Uint8Array(M), new Uint8Array(M)];
  for (const c of corners) {
    if (c.turn < 0.4) continue;
    const A = soft[c.side > 0 ? 0 : 1];
    for (let q = Math.round(c.len * 0.12); q < c.len + 34 / ds; q++)
      if (!inPit(wrap(c.a + q) * ds)) A[wrap(c.a + q)] = 1;
  }
  /** Is the barrier on side f an air fence here? */
  path.soft = (i, f) => soft[f > 0 ? 1 : 0][i % M] === 1;
  /** Metres from the middle of the road to the first thing a rider hits on side f. */
  path.face = (i, f) => path.wall(i, f) - (path.soft(i, f) ? 1.4 : 0);
  planStands(path);
  return path;
}

export const STAND_D = 19; // how deep a grandstand is (m), its roof masts included
/** Where people sit: the long stand opposite the pits, and more outside the corners where most happens. */
function planStands(path) {
  const { M, ds, L, X, Y, Z, SX, SZ, VP, corners } = path;
  const wrap = (i) => ((i % M) + M) % M;
  // metres of level ground beyond the barrier, each side
  const [EL, ER] = [new Float32Array(M + 1).fill(7), new Float32Array(M + 1).fill(7)];
  const level = (f, s0, s1, m) => {
    const A = f > 0 ? ER : EL;
    for (let i = Math.round(s0 / ds); i <= s1 / ds; i++) A[wrap(i)] = Math.max(A[wrap(i)], m);
  };
  level(1, path.pit.a - 40, path.pit.b + 40, 92);
  level(-1, -140, 130, STAND_D + 16);
  const list = [];
  const pose = (s, f, len, gap) => {
    // a straight stand along a bending barrier: it stands clear of the barrier's furthest point
    const P = [];
    for (let q = -len / 2 - 3; q <= len / 2 + 3; q += 2.5) {
      const i = wrap(Math.round((s + q) / ds));
      const w = path.wall(i, f) * f;
      P.push([X[i] + SX[i] * w, Z[i] + SZ[i] * w]);
    }
    const [a, b] = [P[0], P[P.length - 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const n = [-t[1] * f, t[0] * f]; // away from the road
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let out = 0;
    for (const p of P) out = Math.max(out, (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1]);
    const i = wrap(Math.round(s / ds));
    return {
      s,
      f,
      len,
      i,
      y: Y[i],
      x: m[0] + n[0] * (out + gap),
      z: m[1] + n[1] * (out + gap),
      nx: n[0],
      nz: n[1],
      tx: t[0],
      tz: t[1],
    };
  };
  const fits = (p) => {
    for (const q of [-0.5, -0.17, 0.17, 0.5])
      for (const d of [0, STAND_D / 2, STAND_D]) {
        const [x, z] = [p.x + p.tx * p.len * q + p.nx * d, p.z + p.tz * p.len * q + p.nz * d];
        if (path.outside(x, z) < 2.4) return false;
        for (const o of list)
          if (Math.hypot(x - o.x - (o.nx * STAND_D) / 2, z - o.z - (o.nz * STAND_D) / 2) < o.len / 2 + 14)
            return false;
      }
    return true;
  };
  // the hardest braking first
  const drop = (c) => VP[wrap(c.a - Math.round(90 / ds))] - VP[c.apex];
  for (const c of corners.slice().sort((a, b) => drop(b) - drop(a))) {
    if (list.length >= 5) break;
    const f = -c.side;
    for (const [q, len] of [
      [c.len * 0.5, 62],
      [0, 62],
      [c.len, 50],
      [c.len * 0.5, 38],
      [c.len + 30 / ds, 38],
    ]) {
      const s = (c.a + q) * ds;
      if (path.inPit(((s % L) + L) % L) || s < 260 || s > L - 330) continue;
      const p = pose(s, f, len, 5);
      if (!fits(p)) continue;
      list.push({ ...p, corner: c.no });
      level(f, s - len / 2 - 12, s + len / 2 + 12, STAND_D + 12);
      break;
    }
  }
  const soft = (A) => {
    const w = Math.round(9 / ds);
    const up = Float32Array.from({ length: M }, (_, i) => {
      let m = 0;
      for (let q = -w; q <= w; q += 2) m = Math.max(m, A[wrap(i + q)]);
      return m;
    });
    const b = blur(blur(up, w), w);
    return Float32Array.from({ length: M + 1 }, (_, i) => b[i % M]);
  };
  path.stands = list;
  path.EL = soft(EL);
  path.ER = soft(ER);
  /** Level ground from the middle of the road out to here (m). */
  path.flat = (i, f) => path.wall(i, f) + (f > 0 ? path.ER : path.EL)[i % M];
}

/** Problems with a circuit's shape, as strings (empty = fine). Used by the tests. */
export function trackProblems(path) {
  const { M, ds, X, Z, K, WL, WR, tight } = path;
  const out = [...tight];
  const near = Math.round(120 / ds);
  for (let i = 0; i < M; i += 4) {
    for (let j = i + near; j < M; j += 4) {
      if (M - (j - i) < near) continue;
      const d = Math.hypot(X[i] - X[j], Z[i] - Z[j]);
      if (d < 2 * HW + 9)
        out.push(
          `road at ${Math.round(i * ds)} m is ${Math.round(d)} m from road at ${Math.round(j * ds)} m`,
        );
    }
    if (Math.abs(K[i]) > 1 / 17)
      out.push(`corner at ${Math.round(i * ds)} m is too tight (r=${Math.round(1 / Math.abs(K[i]))} m)`);
    if (WL[i] < HW + 2.5 || WR[i] < HW + 2.5) out.push(`no room beside the road at ${Math.round(i * ds)} m`);
  }
  return out.slice(0, 12);
}
