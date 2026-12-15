// The racing line of a track: a smooth closed curve through the track's corner points, sampled
// every ~1.2 m. Everything else (road meshes, jets, AI, camera) works in "distance along the lap"
// (d, metres) and "lateral offset" (x, in road half-widths, + is to the right).
// Pure maths, no Three.js, so `npm test` can check every track in Node.

const RAMP = 150; // metres to climb up to (or down from) a bridge

// Centripetal Catmull-Rom between p1 and p2 (no loops or cusps, even with uneven corner spacing).
function catmull(p0, p1, p2, p3, t) {
  const kn = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5));
  const t0 = 0,
    t1 = t0 + kn(p0, p1),
    t2 = t1 + kn(p1, p2),
    t3 = t2 + kn(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => {
    const w = (tt - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  };
  const a1 = mix(p0, p1, t0, t1),
    a2 = mix(p1, p2, t1, t2),
    a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, t0, t2), mix(a2, a3, t1, t3), t1, t2);
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function buildPath(def, spacing = 1.2) {
  const pts = def.pts,
    n = pts.length;
  // 1. dense polyline along the curve
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n],
      p1 = pts[i],
      p2 = pts[(i + 1) % n],
      p3 = pts[(i + 2) % n];
    for (let j = 0; j < 80; j++) dense.push(catmull(p0, p1, p2, p3, j / 80));
  }
  dense.push(dense[0]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++)
    cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = cum[cum.length - 1];
  const M = Math.round(L / spacing),
    ds = L / M;

  // 2. resample at equal spacing
  const X = new Float32Array(M + 1),
    Y = new Float32Array(M + 1),
    Z = new Float32Array(M + 1);
  let j = 0;
  for (let i = 0; i <= M; i++) {
    const s = i * ds;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    X[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f;
    Z[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
  }
  X[M] = X[0];
  Z[M] = Z[0];

  // 3. height (bridges) and tunnels
  const elev = (def.elev || []).map(([u0, u1, h]) => [u0 * L, u1 * L, h]);
  const tunnels = (def.tunnels || []).map(([u0, u1]) => [u0 * L, u1 * L]);
  const TUN = new Uint8Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const s = i * ds;
    let y = 0;
    for (const [a, b, h] of elev) y += h * smooth(a - RAMP, a, s) * (1 - smooth(b, b + RAMP, s));
    Y[i] = y;
    for (const [a, b] of tunnels) if (s >= a && s <= b) TUN[i] = 1;
  }

  // 4. direction (tangent), right-hand side vector and signed curvature (+ = turning right)
  const TX = new Float32Array(M + 1),
    TY = new Float32Array(M + 1),
    TZ = new Float32Array(M + 1),
    SX = new Float32Array(M + 1),
    SZ = new Float32Array(M + 1),
    K = new Float32Array(M + 1);
  const wrap = (i) => ((i % M) + M) % M;
  for (let i = 0; i <= M; i++) {
    const a = wrap(i - 1),
      b = wrap(i + 1);
    let tx = X[b] - X[a],
      ty = Y[b] - Y[a],
      tz = Z[b] - Z[a];
    const l = Math.hypot(tx, ty, tz) || 1;
    TX[i] = tx / l;
    TY[i] = ty / l;
    TZ[i] = tz / l;
    const h = Math.hypot(tx, tz) || 1;
    SX[i] = -tz / h;
    SZ[i] = tx / h;
  }
  const K0 = new Float32Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const a = wrap(i - 1),
      b = wrap(i + 1);
    K0[i] = ((TX[b] - TX[a]) * SX[i] + (TZ[b] - TZ[a]) * SZ[i]) / (2 * ds);
  }
  const W = Math.round(12 / ds);
  for (let i = 0; i <= M; i++) {
    let s = 0;
    for (let k = -W; k <= W; k++) s += K0[wrap(i + k)];
    K[i] = s / (2 * W + 1);
  }

  // 5. crests: where the road drops away faster than gravity at speed v (v² · curvature > g) a hovering jet
  // leaves the road. Over a crest that leads into a bend that is a crash (no grip in the air), so VC is
  // the speed (m/s) a careful driver keeps to there; 999 where it doesn't matter.
  const VC = crestLimits(Y, K, M, ds);

  const path = { def, L, M, ds, X, Y, Z, TX, TY, TZ, SX, SZ, K, TUN, VC, elev, tunnels };

  /** Interpolated frame at distance d (any lap). Fills and returns `o`. */
  path.at = (d, o = {}) => {
    const u = ((((d % L) + L) % L) / L) * M;
    const i = Math.min(M - 1, Math.floor(u)),
      f = u - i,
      i2 = i + 1;
    o.x = X[i] + (X[i2] - X[i]) * f;
    o.y = Y[i] + (Y[i2] - Y[i]) * f;
    o.z = Z[i] + (Z[i2] - Z[i]) * f;
    o.tx = TX[i] + (TX[i2] - TX[i]) * f;
    o.ty = TY[i] + (TY[i2] - TY[i]) * f;
    o.tz = TZ[i] + (TZ[i2] - TZ[i]) * f;
    o.sx = SX[i] + (SX[i2] - SX[i]) * f;
    o.sz = SZ[i] + (SZ[i2] - SZ[i]) * f;
    o.k = K[i] + (K[i2] - K[i]) * f;
    o.tun = TUN[i] || TUN[i2];
    o.vc = Math.min(VC[i], VC[i2]);
    o.i = i;
    return o;
  };
  /** Sample index for a distance (any lap). */
  path.idx = (d) => Math.round(((((d % L) + L) % L) / L) * M) % M;
  /** How far (metres) into a tunnel a distance is, 0 outside: used to darken the light inside. */
  path.tunnelDepth = (d) => {
    const s = ((d % L) + L) % L;
    let best = 0;
    for (const [a, b] of tunnels) best = Math.max(best, Math.min(s - a, b - s));
    return best;
  };
  path.pads = (def.pads || []).map(([u, lane]) => ({ s: u * L, lane }));
  path.coins = [];
  for (const [u, lane, count] of def.coins || [])
    for (let c = 0; c < count; c++) path.coins.push({ s: u * L + c * 9, lane });
  return path;
}

/** Speed limits over crests that lead into bends (see buildPath). Exported for the tests. */
export function crestLimits(Y, K, M, ds, g = 9.81) {
  const VC = new Float32Array(M + 1).fill(999);
  const wrap = (i) => ((i % M) + M) % M,
    ahead = Math.round(120 / ds);
  for (let i = 0; i < M; i++) {
    const kv = (Y[wrap(i + 1)] - 2 * Y[i] + Y[wrap(i - 1)]) / (ds * ds); // vertical curvature, < 0 on a crest
    if (kv > -2e-4) continue;
    let bend = 0;
    for (let j = 0; j < ahead; j += 2) bend = Math.max(bend, Math.abs(K[wrap(i + j)]));
    if (bend < 0.002) continue; // a crest on a straight: enjoy the air
    VC[i] = Math.sqrt(g / -kv) * 1.12;
  }
  VC[M] = VC[0];
  return VC;
}

/**
 * Problems with a track's shape, as strings (empty = fine). Used by the tests.
 * Checks the road never comes near another part of itself (unless one passes over the other on a
 * bridge), corners aren't too tight, and tunnels and bridges sit on flat ground away from the rest.
 */
export function trackProblems(path, clearance = 40) {
  const out = [];
  const { M, ds, X, Y, Z, K, TUN } = path;
  const near = Math.round(250 / ds);
  for (let i = 0; i < M; i += 4) {
    for (let j = i + near; j < M; j += 4) {
      if (M - (j - i) < near) continue;
      const d = Math.hypot(X[i] - X[j], Z[i] - Z[j]);
      const need = TUN[i] || TUN[j] ? clearance + 60 : clearance;
      if (d < need && Math.abs(Y[i] - Y[j]) < 6)
        out.push(
          `road at ${Math.round(i * ds)} m is ${Math.round(d)} m from road at ${Math.round(j * ds)} m`,
        );
    }
    if (Math.abs(K[i]) > 1 / 45)
      out.push(`corner at ${Math.round(i * ds)} m is too tight (r=${Math.round(1 / Math.abs(K[i]))} m)`);
    if (TUN[i] && Math.abs(K[i]) > 1 / 60)
      out.push(`tunnel at ${Math.round(i * ds)} m curves too much for the hill over it`);
    if (TUN[i] && Y[i] > 0.05) out.push(`tunnel at ${Math.round(i * ds)} m is not on the ground`);
  }
  return out.slice(0, 12);
}
