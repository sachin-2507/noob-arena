/* Palmora motorbikes, drawn from photographs of each kind: a long, low cruiser round a finned V-twin, a faired sport
   bike and a pressed-steel scooter. Each is made in pieces that move on their own (the front end turns with the bars,
   lamp and mudguard and all), near to in full and further off as a plainer shape. What each part is made of (paint,
   chrome, cast alloy, rubber, leather) goes with its points: CAR_K and CAR_TRIM (cars.js) */
'use strict';

/* ---- tools ---- */
let BK_LV = 2; // how finely what is being made is cut: 2 in full, 1 less so, 0 seen from far off
const BK_seg = (n, far, mid) => (BK_LV > 1 ? n : Math.min(n, BK_LV ? mid : far));
// a rounded box (a plain one far off)
const BK_box = (B, hex, sx, sy, sz, r, x, y, z, rx = 0, ry = 0, rz = 0) =>
  BK_LV
    ? CAR_rb(B, hex, sx, sy, sz, r, x, y, z, rx, ry, rz)
    : VH_box(B, hex, sx, sy, sz, x, y, z, rx, ry, rz);
// a smooth surface stretched over rows of points: at(u, v), each 0..1, along the rows and across them
function BK_surf(rows) {
  const cr = (a, b, c, d, t) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
    along = (L, x) => {
      const i = Math.min(L.length - 2, Math.max(0, Math.floor(x))),
        t = x - i,
        b = L[i],
        c = L[i + 1],
        a = i ? L[i - 1] : b.map((q, k) => 2 * q - c[k]),
        d = i + 2 < L.length ? L[i + 2] : c.map((q, k) => 2 * q - b[k]);
      return b.map((_, k) => cr(a[k], b[k], c[k], d[k], t));
    };
  return (u, v) =>
    along(
      rows.map((r) => along(r, v * (r.length - 1))),
      u * (rows.length - 1),
    );
}
/* a skin over rows of points (or over a part of one: o.u, o.v), facing the way o.out says ([x, y, z], or a function of
   the point). o.back: its other side too, in that colour, o.th behind; o.off: how far it stands off */
function BK_sheet(B, hex, rows, o = {}) {
  const S = typeof rows === 'function' ? rows : BK_surf(rows),
    nu = o.nu || 8,
    nv = o.nv || 8,
    [u0, u1] = o.u || [0, 1],
    [v0, v1] = o.v || [0, 1],
    e = 0.004,
    P = [],
    N = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = u0 + ((u1 - u0) * i) / nu,
        v = v0 + ((v1 - v0) * j) / nv,
        p = S(u, v),
        uu = clamp(u, e, 1 - e),
        vv = clamp(v, e, 1 - e),
        d = (a, b) => a.map((q, k) => q - b[k]);
      let n = CAR_unit(CAR_x(d(S(uu + e, vv), S(uu - e, vv)), d(S(uu, vv + e), S(uu, vv - e))));
      const w = typeof o.out === 'function' ? o.out(p) : o.out || [0, 1, 0];
      if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) n = n.map((q) => -q);
      P.push(o.off ? CAR_out(p, n, o.off) : p);
      N.push(n);
    }
  const q = (i, j) => i * (nv + 1) + j,
    th = o.th || 0.004,
    Q = o.back !== undefined && P.map((p, k) => CAR_out(p, N[k], -th)),
    M = Q && N.map((n) => n.map((x) => -x));
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const k = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)];
      CAR_quad(B, k.map((a) => P[a]), k.map((a) => N[a]), hex); // prettier-ignore
      if (Q) CAR_quad(B, k.map((a) => Q[a]), k.map((a) => M[a]), o.back); // prettier-ignore
    }
  return S;
}
// a tube along a smooth line of points, its radius rs (one, or one to a point); o.ends: [colour] of its flat ends
function BK_pipe(B, hex, pts, rs, o = {}) {
  const q = BK_seg(o.n || 10, 5, 8),
    n = (pts.length - 1) * BK_seg(o.sub || 4, 1, 3),
    at = o.straight ? null : BK_surf(pts.map((p) => [p, p])),
    r = Array.isArray(rs) ? rs : pts.map(() => rs),
    C = [],
    R = [];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * (pts.length - 1),
      k = Math.min(pts.length - 2, Math.floor(x));
    C.push(at ? at(i / n, 0) : pts[k].map((a, j) => a + (pts[k + 1][j] - a) * (x - k)));
    R.push(r[k] + (r[k + 1] - r[k]) * (x - k));
  }
  let a = null;
  const rings = C.map((c, i) => {
    const t = CAR_unit(C[Math.min(n, i + 1)].map((p, k) => p - C[Math.max(0, i - 1)][k]));
    if (!a) a = Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const d = a[0] * t[0] + a[1] * t[1] + a[2] * t[2];
    a = CAR_unit(a.map((p, k) => p - d * t[k]));
    const b = CAR_x(t, a),
      row = [];
    for (let j = 0; j < q; j++) {
      const f = (j / q) * Math.PI * 2,
        m = a.map((p, k) => p * Math.cos(f) + b[k] * Math.sin(f) * (o.flat || 1));
      row.push([c.map((p, k) => p + m[k] * R[i]), CAR_unit(m)]);
    }
    return { row, t, c };
  });
  for (let i = 0; i < n; i++)
    for (let j = 0; j < q; j++) {
      const k = (j + 1) % q,
        v = [rings[i].row[j], rings[i].row[k], rings[i + 1].row[k], rings[i + 1].row[j]];
      CAR_quad(B, v.map((x) => x[0]), v.map((x) => x[1]), hex); // prettier-ignore
    }
  for (const [e, s] of [
    [0, -1],
    [n, 1],
  ]) {
    const { row, t, c } = rings[e],
      m = t.map((p) => p * s);
    for (let j = 0; j < q; j += 2)
      CAR_quad(B, [c, row[j][0], row[(j + 1) % q][0], row[(j + 2) % q][0]], [m, m, m, m], o.end === undefined ? hex : o.end); // prettier-ignore
  }
}
// a smooth body through sections (VH_form), here given from its front to its back
const BK_form = (B, hex, rows, p, o) =>
  VH_form(B, hex, rows.slice().reverse(), p, { n: BK_seg(o.n, 9, 16), sub: BK_seg(o.sub, 1, 3) });
// where a turned part stands: its axis from p along d
const BK_ax = (p, d = [1, 0, 0]) =>
  new THREE.Matrix4().compose(
    new V3(...p),
    new THREE.Quaternion().setFromUnitVectors(new V3(1, 0, 0), new V3(...d).normalize()),
    new V3(1, 1, 1),
  );
/* a turned part: [how far along, radius] points, drawn from its near end to its far one (over the outside). hex: one
   colour or a function of the piece's number. Corners sharper than about 40 degrees stay sharp */
function BK_turn(B, hex, pts, m, n = 18, o = {}) {
  if (!pts.some((p) => p[1] > 0.15)) n = BK_seg(n, 7, 16); // (a wheel stays round)
  const p = new V3(),
    d = pts.slice(1).map(([x, r], i) => CAR_unit([-(r - pts[i][1]), x - pts[i][0], 0])),
    nr = (i, e) => {
      const a = d[i],
        b = d[i + e];
      return b && a[0] * b[0] + a[1] * b[1] > 0.76 ? CAR_unit([a[0] + b[0], a[1] + b[1], 0]) : a;
    };
  for (let i = 0; i < d.length; i++) {
    const A = nr(i, -1),
      E = nr(i, 1),
      c = typeof hex === 'function' ? hex(i) : hex;
    for (let k = 0; k < n; k++) {
      const v = [
        [pts[i], A, k],
        [pts[i], A, k + 1],
        [pts[i + 1], E, k + 1],
        [pts[i + 1], E, k],
      ].map(([[x, r], w, j]) => {
        const f = (j / n) * Math.PI * 2,
          y = Math.cos(f),
          z = Math.sin(f);
        return [
          p
            .set(x, r * y, r * z)
            .applyMatrix4(m)
            .toArray(),
          p
            .set(w[0], w[1] * y, w[1] * z)
            .transformDirection(m)
            .toArray(),
        ];
      });
      const U = o.uv && VH_UV[o.uv];
      CAR_quad(
        B,
        v.map((x) => x[0]),
        v.map((x) => x[1]),
        c,
        U && [
          [
            U[0] + 0.01 + (U[2] - U[0] - 0.02) * ((k % 6) / 6),
            U[1] + 0.02 + (U[3] - U[1] - 0.04) * (i / d.length),
          ],
          [U[0] + 0.01 + (U[2] - U[0] - 0.02) * ((k % 6) / 6 + 1 / 6), U[1] + 0.02 + (U[3] - U[1] - 0.04) * (i / d.length)], // prettier-ignore
          [U[0] + 0.01 + (U[2] - U[0] - 0.02) * ((k % 6) / 6 + 1 / 6), U[1] + 0.02 + (U[3] - U[1] - 0.04) * ((i + 1) / d.length)], // prettier-ignore
          [U[0] + 0.01 + (U[2] - U[0] - 0.02) * ((k % 6) / 6), U[1] + 0.02 + (U[3] - U[1] - 0.04) * ((i + 1) / d.length)], // prettier-ignore
        ],
      );
    }
  }
}
// a disc or a short round boss on the side, x0 to x1
const BK_boss = (B, hex, r, x0, x1, y, z, n = 18, bev = 0.004) => {
  const s = Math.sign(x1 - x0) || 1,
    w = Math.abs(x1 - x0);
  BK_turn(B, hex, [[0, r], [w - bev, r], [w, r - bev], [w, 0]], BK_ax([x0, y, z], [s, 0, 0]), n); // prettier-ignore
};
/* a mudguard round a wheel: R to its underside, hw half as wide, from angle a0 (0 straight ahead, a quarter turn
   overhead) to a1, its sides drawn down by drop */
function BK_guard(B, hex, back, cy, cz, R, hw, a0, a1, drop, o = {}) {
  const rows = [],
    n = o.rows || 7;
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      a = a0 + (a1 - a0) * k,
      e = Math.min(1, Math.min(k, 1 - k) * 5 + (o.blunt || 0.35)),
      row = [];
    for (const [x, y] of [
      [-1, -1],
      [-0.985, -0.42],
      [-0.78, 0.02],
      [0, 0.24],
      [0.78, 0.02],
      [0.985, -0.42],
      [1, -1],
    ]) {
      const r = R + (y < 0 ? y * drop * e : y * 0.05);
      row.push([x * hw * (0.8 + 0.2 * e), cy + Math.sin(a) * r, cz + Math.cos(a) * r]);
    }
    rows.push(row);
  }
  return BK_sheet(B, hex, rows, {
    nu: o.nu || 16,
    nv: o.nv || 10,
    out: (p) => [p[0] * 3, p[1] - cy, p[2] - cz],
    back,
    th: 0.006,
  });
}
// a coil spring from a to b
function BK_coil(B, hex, a, b, R, r, turns, q) {
  const m = BK_ax(a, b.map((x, k) => x - a[k])), // prettier-ignore
    L = Math.hypot(...b.map((x, k) => x - a[k])),
    n = turns * (q > 1 ? 10 : 6),
    p = new V3(),
    pts = [];
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * turns * Math.PI * 2;
    pts.push(p.set((i / n) * L, Math.cos(f) * R, Math.sin(f) * R).applyMatrix4(m).toArray()); // prettier-ignore
  }
  BK_pipe(B, hex, pts, r, { n: 5, sub: 1, straight: true });
}

/* ---- wheels: turned about the axle, their brake discs with them ---- */
function BK_wheel(kind, r, w, q, rear) {
  const B = CAR_kit(),
    n = q > 1 ? 40 : q ? 26 : 14,
    h = w / 2,
    O = BK_ax([0, 0, 0]),
    as = (k) => CAR_as(B, CAR_K[k]),
    rr = r * (kind === 'scooter' ? 0.62 : kind === 'cruiser' ? 0.7 : 0.72),
    TY = 0x131415;
  // the tyre: round across its tread, tucked into the rim
  as('rubber');
  const prof = [];
  for (let i = 0; i <= (q ? 8 : 4); i++) {
    const a = -1.25 + (2.5 * i) / (q ? 8 : 4);
    prof.push([Math.sin(a) * h * 1.05, r - (1 - Math.cos(a)) * h * 0.62]);
  }
  BK_turn(B, TY, prof, O, n, q > 1 ? { uv: 'tread' } : {});
  const [xe, re] = prof[prof.length - 1];
  for (const s of [1, -1]) {
    const M = BK_ax([0, 0, 0], [s, 0, 0]);
    BK_turn(B, 0x17181a, [[xe, re], [h * 0.98, (re + rr) / 2 + 0.008], [h * 0.8, rr + 0.004]], M, n); // prettier-ignore
    if (kind !== 'sport' && q) {
      // a white wall
      as('poly');
      const y0 = rr + (re - rr) * 0.3,
        y1 = rr + (re - rr) * 0.62;
      BK_turn(B, 0xd9d6cc, [[h * 1.0 + 0.003, y1], [h * 0.92 + 0.004, y0]], M, n); // prettier-ignore
      as('rubber');
    }
  }
  const RIM = kind === 'cruiser' ? 'chrome' : 'gloss',
    RC = kind === 'cruiser' ? 0xc2c7cc : kind === 'scooter' ? 0xa9aeb3 : 0x1a1b1e;
  as(kind === 'scooter' ? 'alu' : RIM);
  for (const s of [1, -1])
    BK_turn(B, RC, [[h * 0.4, rr - 0.03], [h * 0.62, rr - 0.012], [h * 0.8, rr + 0.007], [h * 0.86, rr + 0.004]].reverse().map(([x, y]) => [h * 0.86 - x, y]), BK_ax([s * h * 0.86, 0, 0], [-s, 0, 0]), n); // prettier-ignore
  BK_turn(B, RC, [[-h * 0.42, rr - 0.03], [0, rr - 0.034], [h * 0.42, rr - 0.03]].reverse().map(([x, y]) => [-x, y]), O, n); // prettier-ignore
  // (its inner face, seen between the spokes)
  {
    const I = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2,
        b = ((k + 1) / n) * Math.PI * 2,
        R = rr - 0.036,
        v = (x, e) => [x, Math.cos(e) * R, Math.sin(e) * R],
        m = (e) => [0, -Math.cos(e), -Math.sin(e)];
      I.push([
        [v(-h * 0.5, a), v(-h * 0.5, b), v(h * 0.5, b), v(h * 0.5, a)],
        [m(a), m(b), m(b), m(a)],
      ]);
    }
    for (const [p, m] of I) CAR_quad(B, p, m, RC);
  }
  if (kind === 'cruiser') {
    // wire spokes, laced across one another from the hub's flanges
    as('chrome');
    const k = q > 1 ? 36 : q ? 24 : 12;
    for (let i = 0; i < k; i++) {
      const s = i % 2 ? 1 : -1,
        a = (i / k) * Math.PI * 2,
        b = a + (i % 4 < 2 ? 1 : -1) * 0.42;
      BK_pipe(
        B,
        0xc6cbd0,
        [
          [s * 0.036, Math.cos(b) * 0.045, Math.sin(b) * 0.045],
          [s * 0.006, Math.cos(a) * (rr - 0.03), Math.sin(a) * (rr - 0.03)],
        ],
        q ? 0.0028 : 0.005,
        { n: q > 1 ? 5 : 3, sub: 1, straight: true },
      );
    }
    BK_turn(B, 0xb4b9be, [[-0.055, 0.02], [-0.05, 0.034], [-0.038, 0.052], [-0.03, 0.052], [-0.022, 0.03], [0.022, 0.03], [0.03, 0.052], [0.038, 0.052], [0.05, 0.034], [0.055, 0.02]], O, q ? 18 : 8); // prettier-ignore
  } else {
    // cast spokes: five split pairs on the scooter, ten thin ones on the sport bike
    const k = kind === 'scooter' ? 5 : q ? 5 : 5,
      wide = kind === 'scooter' ? 0.17 : 0.2;
    as(kind === 'scooter' ? 'alu' : 'gloss');
    for (let i = 0; i < k; i++)
      for (const e of [-1, 1]) {
        const a = (i / k) * Math.PI * 2,
          b = a + e * wide,
          c = a + e * 0.05 * (kind === 'scooter' ? 2 : 1),
          at = (x, R, f) => [x, Math.cos(f) * R, Math.sin(f) * R];
        BK_pipe(B, RC, [at(0, 0.03, c), at(0, (rr + 0.03) * 0.5, (b * 1.1 + c * 0.9) / 2), at(0, rr - 0.03, b)], [0.014, 0.0105, 0.013], { n: q > 1 ? 8 : 5, sub: q > 1 ? 3 : 2 }); // prettier-ignore
      }
    BK_turn(B, RC, [[-0.05, 0], [-0.05, 0.026], [-0.03, 0.044], [0.03, 0.044], [0.05, 0.026], [0.05, 0]], O, q ? 18 : 8); // prettier-ignore
  }
  // the brake discs, drilled, on their dark carriers
  const discs =
    kind === 'sport' ? (rear ? [[-0.075, 0.36]] : [[0.07, 0.53], [-0.07, 0.53]]) : kind === 'cruiser' ? [[rear ? -0.08 : 0.07, 0.42]] : rear ? [] : [[0.058, 0.44]]; // prettier-ignore
  for (const [x, f] of discs) {
    const R = r * f,
      s = Math.sign(x);
    as('steel');
    BK_turn(B, 0xa2a6ab, [[0, R * 0.68], [0, R], [0.005, R], [0.005, R * 0.68]], BK_ax([x - s * 0.0025, 0, 0], [s, 0, 0]), q > 1 ? 36 : 18); // prettier-ignore
    as('gloss');
    BK_turn(B, 0x1c1d20, [[0, R * 0.3], [0, R * 0.7], [0.007, R * 0.7], [0.009, R * 0.3], [0.009, 0]], BK_ax([x - s * 0.0035, 0, 0], [s, 0, 0]), q ? 18 : 8); // prettier-ignore
    if (q > 1)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2,
          y = R * (0.76 + 0.075 * (i % 3));
        BK_boss(
          B,
          0x0c0c0d,
          0.0042,
          x + s * 0.002,
          x + s * 0.0032,
          Math.cos(a) * y,
          Math.sin(a) * y,
          6,
          0.0004,
        );
      }
  }
  // the back wheel's driving side
  if (rear && kind !== 'scooter') {
    const R = kind === 'cruiser' ? 0.135 : 0.105,
      x = 0.088;
    as('alu');
    BK_turn(B, 0x6a6e73, [[0, R * 0.5], [0, R], [0.012, R], [0.012, R * 0.62], [0.004, R * 0.5]], BK_ax([x - 0.006, 0, 0]), q ? 28 : 12); // prettier-ignore
  }
  return CAR_bake(B);
}

/* ---- what they have in common ---- */
// a mirror on its stalk: from a, bent through b, to its middle at c
function BK_mirror(T, as, a, b, c, o = {}) {
  as(o.bright ? 'chrome' : 'gloss');
  const hex = o.bright ? 0xb9bec4 : 0x141517;
  BK_pipe(T, hex, [a, b, c], 0.0055, { n: 7, sub: 4 });
  const w = o.w || 0.062,
    h = o.h || 0.04;
  VH_ell(T, hex, w, h, 0.02, c[0], c[1] + 0.006, c[2] + 0.006, 0, 0, 0, 14);
  as('chrome');
  // (its glass: tilted up a little, so it holds the sky)
  const N = CAR_unit([0, 0.25, -1]);
  const k = 10;
  for (let i = 0; i < k; i += 1) {
    const f = (j) => [c[0] + Math.cos((j / k) * Math.PI * 2) * w * 0.88, c[1] + 0.006 + Math.sin((j / k) * Math.PI * 2) * h * 0.86, c[2] - 0.0135]; // prettier-ignore
    const m = [c[0], c[1] + 0.006, c[2] - 0.0135];
    CAR_quad(T, [m, f(i), f(i + 0.5), f(i + 1)], [N, N, N, N], 0x9fb0bb);
  }
}
// a grip and the lever before it, on the side s: g is the middle of the grip
function BK_grip(T, as, s, g, bright) {
  as('rubber');
  BK_turn(T, 0x101011, [[-0.062, 0.017], [-0.058, 0.021], [0.05, 0.02], [0.056, 0.024], [0.062, 0.024], [0.064, 0]], BK_ax([s * g[0], g[1], g[2]], [s, 0, 0]), 12); // prettier-ignore
  as('chrome');
  BK_turn(T, 0xa9aeb3, [[0, 0.016], [0.012, 0.016], [0.014, 0.012], [0.014, 0]], BK_ax([s * (g[0] + 0.064), g[1], g[2]], [s, 0, 0]), 10); // prettier-ignore
  as(bright ? 'chrome' : 'gloss');
  const hex = bright ? 0xb9bec4 : 0x1b1c1f;
  // (the switches' housing, the lever's perch and the lever itself, with its ball end)
  BK_box(T, 0x17181a, 0.034, 0.04, 0.042, 0.009, s * (g[0] - 0.09), g[1], g[2] + 0.004);
  BK_pipe(T, hex, [[s * (g[0] - 0.1), g[1] + 0.003, g[2] + 0.018], [s * (g[0] - 0.075), g[1] + 0.002, g[2] + 0.046], [s * (g[0] - 0.01), g[1] - 0.004, g[2] + 0.056], [s * (g[0] + 0.07), g[1] - 0.008, g[2] + 0.05]], [0.0075, 0.0075, 0.0055, 0.0045], { n: 6, sub: 3, flat: 0.8 }); // prettier-ignore
  VH_ell(T, hex, 0.0075, 0.0075, 0.0075, s * (g[0] + 0.072), g[1] - 0.008, g[2] + 0.05, 0, 0, 0, 6);
}
function BK_plate(T, as, y, z, tilt = 0.2) {
  as('poly');
  VH_box(T, 0x141517, 0.21, 0.125, 0.008, 0, y, z + 0.008, tilt, 0, 0);
  as('gloss');
  VH_box(T, 0xffffff, 0.19, 0.1, 0.004, 0, y, z, tilt, 0, 0, VH_UV.plate, 5);
}
// a bullet indicator: its body on a stalk from a, its amber lens facing f (1 ahead, -1 behind)
function BK_blinker(T, SG, as, x, y, z, from, f, bright) {
  as(bright ? 'chrome' : 'gloss');
  const hex = bright ? 0xb9bec4 : 0x141517;
  CAR_both(T, () => {
    BK_pipe(T, hex, [[from, y, z], [x, y, z]], 0.007, { n: 6, sub: 1 }); // prettier-ignore
    BK_turn(T, hex, [[0, 0.004], [0.012, 0.018], [0.034, 0.024], [0.046, 0.0245]], BK_ax([x, y, z - f * 0.03], [0, 0, f]), 12); // prettier-ignore
    as('lens');
    BK_turn(T, 0xb8600e, [[0, 0.0235], [0.008, 0.019], [0.012, 0.008], [0.013, 0]], BK_ax([x, y, z + f * 0.016], [0, 0, f]), 12); // prettier-ignore
  });
  BK_turn(SG, 0xffffff, [[0, 0.0245], [0.009, 0.02], [0.0135, 0.009], [0.0145, 0]], BK_ax([x, y, z + f * 0.016], [0, 0, f]), 12); // prettier-ignore
}

/* ---- the cruiser ---- */
function BK_cruiser(K) {
  const { P, T, F, FP, H, TL, SG, q, r, zf, hb, rake, bw } = K,
    as = (k) => CAR_as(T, CAR_K[k]),
    fs = (k) => CAR_as(F, CAR_K[k]),
    CH = 0xc4c9ce,
    BLK = 0x121315,
    N = q > 1 ? 22 : q ? 14 : 8;
  // the tank: a teardrop, its console down the middle with the clock in it, a badge on each side
  BK_form(P, 0, [[0.4, 0.06, 0.975, 0.88], [0.35, 0.118, 1.015, 0.84], [0.24, 0.155, 1.04, 0.812], [0.1, 0.153, 1.02, 0.8], [-0.05, 0.12, 0.965, 0.79], [-0.17, 0.066, 0.895, 0.79]], 2.15, { n: q > 1 ? 26 : q ? 18 : 10, sub: q > 1 ? 5 : 3 }); // prettier-ignore
  as('chrome');
  BK_form(T, CH, [[0.33, 0.012, 1.034, 1.0], [0.27, 0.034, 1.052, 1.0], [0.13, 0.036, 1.043, 1.0], [-0.02, 0.026, 0.998, 0.95], [-0.12, 0.01, 0.94, 0.9]], 3, { n: 12, sub: 3 }); // prettier-ignore
  if (q) {
    BK_turn(T, (i) => (i > 2 ? 0x0c0d0f : CH), [[0, 0.046], [0.016, 0.046], [0.02, 0.041], [0.018, 0.038], [0.0185, 0]], BK_ax([0, 1.045, 0.2], [0, 1, 0.12]), N); // prettier-ignore
    BK_turn(T, CH, [[0, 0.026], [0.012, 0.027], [0.018, 0.02], [0.019, 0]], BK_ax([0, 1.033, 0.075], [0, 1, -0.2]), N); // prettier-ignore
    CAR_both(T, () => {
      as('chrome');
      VH_ell(T, CH, 0.006, 0.022, 0.07, 0.152, 0.925, 0.19, 0.06, 0, 0, 12);
      as('gloss');
      VH_ell(T, 0x8e1318, 0.006, 0.013, 0.055, 0.1545, 0.925, 0.19, 0.06, 0, 0, 10);
    });
  }
  // the frame: backbone, two down tubes under the engine and up to the saddle, the swinging arm's triangle
  as('gloss');
  BK_pipe(T, BLK, [[0, 1.02, 0.44], [0, 0.86, 0.02], [0, 0.72, -0.3]], 0.024, { n: 8 }); // prettier-ignore
  BK_turn(T, BLK, [[0, 0.036], [0.19, 0.036]], BK_ax([0, 0.925, 0.505], [0, 0.88, -0.47]), 14); // prettier-ignore
  CAR_both(T, () => {
    BK_pipe(T, BLK, [[0.012, 0.95, 0.47], [0.075, 0.7, 0.36], [0.11, 0.36, 0.3], [0.115, 0.245, 0.17], [0.115, 0.24, -0.2], [0.115, 0.36, -0.36], [0.115, 0.68, -0.44]], 0.0175, { n: q > 1 ? 9 : 6, sub: q ? 4 : 2 }); // prettier-ignore
    BK_pipe(T, BLK, [[0.115, 0.4, -0.34], [0.122, 0.35, -0.6], [0.122, 0.34, -zf]], 0.021, { n: 8 }); // prettier-ignore
    BK_pipe(T, BLK, [[0.115, 0.67, -0.42], [0.122, 0.5, -0.64], [0.122, 0.35, -zf + 0.01]], 0.016, { n: 7 }); // prettier-ignore
    if (q) {
      as('chrome');
      BK_boss(T, CH, 0.026, 0.12, 0.148, r, -zf, 12);
      as('gloss');
    }
  });
  // the V-twin: crankcase, two finned barrels 45 degrees apart, heads, rocker boxes, the push rods' tubes
  as('alu');
  BK_turn(T, 0x6d7176, [[-0.095, 0], [-0.095, 0.1], [-0.08, 0.135], [0.08, 0.135], [0.095, 0.1], [0.095, 0]], BK_ax([0, 0.42, 0.075]), N + 6); // prettier-ignore
  BK_box(T, 0x6d7176, 0.15, 0.06, 0.24, 0.012, 0, 0.545, 0.07);
  BK_box(T, 0x64686d, 0.17, 0.05, 0.42, 0.014, 0, 0.292, 0.0);
  // the gearbox behind, ribbed, its round end cover; the oil filter ahead
  BK_box(T, 0x64686d, 0.19, 0.2, 0.2, 0.026, 0, 0.425, -0.205);
  if (q)
    for (let i = 0; i < 5; i++)
      BK_box(T, 0x7a7e83, 0.012, 0.012, 0.17, 0.004, -0.097, 0.355 + i * 0.026, -0.205);
  BK_boss(T, 0x9da2a7, 0.05, -0.09, -0.118, 0.44, -0.235, N, 0.008);
  as('gloss');
  BK_turn(T, 0x141518, [[0, 0.034], [0.07, 0.036], [0.08, 0.028], [0.081, 0]], BK_ax([0, 0.37, 0.2], [0, 0.1, 1]), N); // prettier-ignore
  if (q) {
    // the horn on the frame's front, a finned regulator below it
    as('chrome');
    BK_turn(T, CH, [[0, 0.03], [0.02, 0.05], [0.026, 0.05], [0.03, 0.034], [0.034, 0]], BK_ax([0.135, 0.63, 0.02], [1, 0, 0]), N); // prettier-ignore
    as('gloss');
    for (let i = 0; i < 5; i++)
      BK_box(T, 0x17181b, 0.12, 0.009, 0.03, 0.003, 0, 0.47 + i * 0.018, 0.345 - i * 0.002);
  }
  const tilt = 0.39;
  for (const e of [1, -1]) {
    const d = [0, Math.cos(tilt), Math.sin(tilt) * e],
      m = (k, x = 0, z = 0) => BK_ax([x, 0.43 + d[1] * k - z * d[2], 0.07 + d[2] * k + z * d[1]], d),
      fins = [];
    as('gloss');
    const nf = q > 1 ? 8 : q ? 6 : 3;
    BK_turn(T, 0x17181b, [[0, 0.07], [0.15, 0.07]], m(0.12), N); // prettier-ignore
    for (let i = 0; i < nf; i++) fins.push(0.128 + (i * 0.118) / (nf - 1));
    for (const f of fins) {
      as('gloss');
      BK_turn(T, 0x1b1c1f, [[0, 0.06], [0, 0.094], [0.0045, 0.094], [0.0045, 0.06]], m(f), N); // prettier-ignore
      // (the fins' edges machined bright)
      as('alu');
      BK_turn(T, 0xb7bcc1, [[0.0003, 0.0945], [0.0042, 0.0945]], m(f), N); // prettier-ignore
    }
    as('gloss');
    for (const [k, w, hex] of [
      [0.262, 0.2, 0x1b1c1f],
      [0.276, 0.2, 0x1b1c1f],
      [0.29, 0.194, 0x1b1c1f],
    ]) {
      const c = [0, 0.43 + d[1] * k, 0.07 + d[2] * k];
      BK_box(T, hex, w, 0.007, 0.17, 0.003, ...c, tilt * e);
    }
    as('chrome');
    const h = (k) => [0, 0.43 + d[1] * k, 0.07 + d[2] * k];
    BK_box(T, CH, 0.165, 0.036, 0.135, 0.016, ...h(0.316), tilt * e);
    BK_box(T, CH, 0.13, 0.03, 0.105, 0.014, ...h(0.341), tilt * e);
    if (q)
      for (const z of [-0.022, 0.022]) BK_pipe(T, CH, [[-0.085, 0.5, 0.07 + e * 0.05 + z * 0.6], [-0.094, 0.43 + d[1] * 0.3 - z * d[2], 0.07 + d[2] * 0.3 + z * d[1]]], 0.0085, { n: 8, sub: 1 }); // prettier-ignore
  }
  // the air cleaner between the barrels, on the right
  as('chrome');
  BK_turn(T, (i) => (i > 3 && i < 6 ? 0x1a1b1e : CH), [[0, 0.05], [0.02, 0.092], [0.05, 0.095], [0.064, 0.086], [0.067, 0.07], [0.0675, 0.034], [0.072, 0.03], [0.073, 0]], BK_ax([-0.09, 0.665, 0.07], [-1, 0, 0]), q > 1 ? 30 : N); // prettier-ignore
  // the primary case on the left: a long oval cover, its two round ones proud of it
  BK_form(T, CH, [[0.19, 0.012, 0.46, 0.38, 0.128], [0.17, 0.03, 0.505, 0.33, 0.126], [0.07, 0.036, 0.52, 0.31, 0.126], [-0.16, 0.036, 0.52, 0.31, 0.126], [-0.28, 0.03, 0.5, 0.33, 0.126], [-0.305, 0.012, 0.455, 0.375, 0.128]], 3.2, { n: 16, sub: 3 }); // prettier-ignore
  BK_boss(T, CH, 0.068, 0.158, 0.172, 0.415, -0.16, N, 0.006);
  BK_boss(T, CH, 0.05, 0.158, 0.17, 0.415, 0.09, N, 0.006);
  BK_turn(T, CH, [[0, 0.062], [0.02, 0.064], [0.03, 0.054], [0.032, 0]], BK_ax([-0.1, 0.43, 0.08], [-1, 0, 0]), N); // prettier-ignore
  if (q > 1)
    for (const [y, z, x, R] of [
      [0.415, -0.16, 0.171, 0.055],
      [0.415, 0.09, 0.169, 0.039],
    ])
      for (let i = 0; i < 5; i++) BK_boss(T, 0x8d9298, 0.005, x, x + 0.004, y + Math.cos(i * 1.257) * R, z + Math.sin(i * 1.257) * R, 6, 0.001); // prettier-ignore
  // the oil tank under the saddle, wrapped round the frame, its cap and lines
  BK_form(P, 0, [[-0.14, 0.09, 0.69, 0.55], [-0.17, 0.13, 0.7, 0.525], [-0.29, 0.142, 0.695, 0.51], [-0.39, 0.128, 0.675, 0.525], [-0.42, 0.08, 0.65, 0.555]], 3.4, { n: q > 1 ? 24 : q ? 16 : 10, sub: 2 }); // prettier-ignore
  as('chrome');
  if (q) {
    BK_turn(T, CH, [[0, 0.022], [0.014, 0.022], [0.018, 0.016], [0.019, 0]], BK_ax([-0.1, 0.685, -0.25], [-0.5, 1, 0]), 12); // prettier-ignore
    CAR_both(T, () => BK_pipe(T, CH, [[0.143, 0.6, -0.17], [0.147, 0.6, -0.28], [0.134, 0.6, -0.38]], 0.004, { n: 5 })); // prettier-ignore
  }
  // two long pipes down the right side, slash cut at the back
  as('chrome');
  const pn = { n: q > 1 ? 16 : q ? 10 : 7, sub: q > 1 ? 5 : 3, end: 0x0b0b0c };
  BK_pipe(T, CH, [[-0.07, 0.7, 0.245], [-0.125, 0.655, 0.325], [-0.165, 0.5, 0.325], [-0.182, 0.345, 0.22], [-0.188, 0.295, 0.02], [-0.19, 0.29, -0.28], [-0.192, 0.292, -0.42], [-0.195, 0.3, -0.62], [-0.2, 0.315, -1.02], [-0.201, 0.319, -1.1]], [0.021, 0.0235, 0.0245, 0.0245, 0.0245, 0.0245, 0.034, 0.042, 0.042, 0.037], pn); // prettier-ignore
  BK_pipe(T, CH, [[-0.07, 0.7, -0.105], [-0.135, 0.66, -0.175], [-0.182, 0.53, -0.23], [-0.2, 0.43, -0.35], [-0.205, 0.4, -0.5], [-0.208, 0.4, -0.62], [-0.212, 0.408, -0.8], [-0.218, 0.424, -1.12], [-0.219, 0.428, -1.2]], [0.021, 0.0235, 0.0245, 0.0245, 0.0245, 0.034, 0.042, 0.042, 0.037], pn); // prettier-ignore
  // the saddle, scooped for the rider, a pad behind it, both stitched
  as('leather');
  const SEAT = 0x1c1714;
  BK_form(T, SEAT, [[-0.02, 0.06, 0.865, 0.82], [-0.09, 0.115, 0.85, 0.76], [-0.2, 0.165, 0.805, 0.715], [-0.33, 0.188, 0.785, 0.69], [-0.43, 0.178, 0.82, 0.7], [-0.5, 0.14, 0.88, 0.74], [-0.53, 0.08, 0.89, 0.78]], 2.7, { n: q > 1 ? 24 : 14, sub: q > 1 ? 4 : 2 }); // prettier-ignore
  BK_form(T, SEAT, [[-0.5, 0.07, 0.835, 0.755], [-0.55, 0.115, 0.862, 0.745], [-0.7, 0.12, 0.872, 0.745], [-0.86, 0.104, 0.865, 0.735], [-0.93, 0.05, 0.835, 0.745]], 2.8, { n: q > 1 ? 20 : 12, sub: q > 1 ? 4 : 2 }); // prettier-ignore
  if (q > 1) {
    as('chrome');
    for (let i = 0; i < 9; i++) {
      const a = 0.6 + (i / 8) * 1.94;
      CAR_both(T, () => VH_ell(T, CH, 0.0055, 0.0055, 0.0055, 0.004 + Math.sin(a) * 0.186, 0.735, -0.31 - Math.cos(a) * 0.17, 0, 0, 0, 6)); // prettier-ignore
    }
  }
  // the rear mudguard, wide and deep, on its struts; the lamp on it, the plate below
  BK_guard(P, 0, 0, r, -zf, r + 0.05, 0.118, 0.62, 2.72, 0.075, { nu: q > 1 ? 26 : 12, nv: q > 1 ? 14 : 8 });
  as('chrome');
  CAR_both(T, () => {
    BK_pipe(T, CH, [[0.122, 0.7, -0.4], [0.13, 0.725, -0.62], [0.13, 0.69, -0.86], [0.128, 0.6, -1.03]], 0.013, { n: 8, flat: 0.6 }); // prettier-ignore
  });
  const ty = r + 0.33,
    tz = -zf - 0.235;
  BK_turn(T, CH, [[-0.05, 0.02], [-0.02, 0.042], [0.012, 0.047], [0.016, 0.042]], BK_ax([0, ty, tz + 0.02], [0, 0.25, -1]), N); // prettier-ignore
  BK_turn(TL, 0xffffff, [[0, 0.042], [0.014, 0.036], [0.022, 0.02], [0.024, 0]], BK_ax([0, ty + 0.003, tz + 0.006], [0, 0.25, -1]), N); // prettier-ignore
  BK_plate(T, as, ty - 0.15, tz - 0.06, 0.42);
  BK_blinker(T, SG, as, 0.13, ty - 0.055, tz - 0.01, 0.0, -1, true);
  // forward pegs on their hangers, the pedals over them
  CAR_both(T, () => {
    as('gloss');
    BK_pipe(T, BLK, [[0.1, 0.33, 0.22], [0.15, 0.34, 0.35], [0.17, 0.34, 0.4]], 0.014, { n: 7 }); // prettier-ignore
    as('rubber');
    BK_turn(T, 0x0f0f10, [[0, 0.016], [0.01, 0.019], [0.1, 0.019], [0.108, 0.012], [0.109, 0]], BK_ax([0.17, 0.34, 0.4]), 10); // prettier-ignore
    if (!q) return;
    as('chrome');
    BK_pipe(T, CH, [[0.16, 0.335, 0.34], [0.18, 0.39, 0.43], [0.2, 0.42, 0.49]], 0.0065, { n: 6 }); // prettier-ignore
    BK_boss(T, 0x0f0f10, 0.013, 0.19, 0.245, 0.42, 0.49, 8);
  });
  // the belt to the back wheel
  as('rubber');
  for (const [a, b] of [
    [0.462, r + 0.13],
    [0.355, r - 0.13],
  ])
    BK_pipe(T, 0x0d0d0e, [[0.088, a, -0.2], [0.088, b, -zf]], 0.011, { n: 6, sub: 1, flat: 0.35 }); // prettier-ignore

  /* the front end (against the axle): legs, bridges, lamp, bars, mudguard */
  const fy = hb - r - 0.05;
  CAR_both(F, () => {
    fs('alu');
    BK_pipe(F, 0x9da2a7, [[0.097, -0.03, 0.016], [0.095, fy * 0.2, -rake * 0.2], [0.093, fy * 0.44, -rake * 0.44]], [0.03, 0.034, 0.032], { n: N > 14 ? 14 : 9 }); // prettier-ignore
    fs('chrome');
    BK_pipe(F, CH, [[0.093, fy * 0.42, -rake * 0.42], [0.088, fy, -rake]], 0.0235, { n: N > 14 ? 14 : 9, sub: 1 }); // prettier-ignore
    BK_boss(F, CH, 0.02, 0.06, 0.128, 0, 0, 12);
    if (q) BK_turn(F, CH, [[0, 0.029], [0.02, 0.031], [0.03, 0.022], [0.031, 0]], BK_ax([0.088, fy - 0.004, -rake + 0.002], [0, 0.88, -0.47]), 12); // prettier-ignore
  });
  fs('gloss');
  for (const k of [0.66, 0.95])
    BK_box(F, BLK, 0.24, 0.032, 0.075, 0.014, 0, fy * k, -rake * k - 0.012, -0.45);
  // caliper, brake hose
  if (q) {
    fs('chrome');
    BK_box(F, 0x9da2a7, 0.045, 0.11, 0.055, 0.014, 0.075, 0.105, -0.115, 0.55);
    fs('rubber');
    BK_pipe(F, 0x0d0d0e, [[0.085, 0.16, -0.13], [0.12, 0.4, -0.2], [0.09, 0.66, -0.33], [0.2, 0.84, -0.42]], 0.0045, { n: 5 }); // prettier-ignore
  }
  // the lamp in its bowl between the legs
  const hy = hb - 0.17 - r,
    hz = -rake + 0.2;
  fs('chrome');
  BK_turn(F, CH, [[-0.13, 0], [-0.125, 0.03], [-0.095, 0.066], [-0.045, 0.089], [0, 0.097], [0.018, 0.1], [0.026, 0.095], [0.024, 0.086]], BK_ax([0, hy, hz], [0, 0, 1]), N); // prettier-ignore
  BK_turn(H, 0xffffff, [[0, 0.088], [0.014, 0.074], [0.022, 0.045], [0.025, 0]], BK_ax([0, hy, hz + 0.018], [0, 0, 1]), N); // prettier-ignore
  BK_pipe(F, CH, [[-0.09, hy - 0.02, hz - 0.12], [0, hy - 0.05, hz - 0.08], [0.09, hy - 0.02, hz - 0.12]], 0.012, { n: 8 }); // prettier-ignore
  BK_blinker(F, K.SF, fs, 0.185, hy - 0.05, hz - 0.1, 0.08, 1, true);
  // risers and wide, swept bars
  const g = [bw - 0.02, hb - r, -rake - 0.24];
  fs('chrome');
  CAR_both(F, () => {
    BK_pipe(F, CH, [[0.045, fy - 0.01, -rake + 0.01], [0.045, fy + 0.055, -rake + 0.012]], 0.015, { n: 10, sub: 1 }); // prettier-ignore
    BK_pipe(F, CH, [[0, fy + 0.055, -rake + 0.012], [0.07, fy + 0.055, -rake + 0.012], [0.15, fy + 0.1, -rake + 0.02], [0.235, g[1] + 0.034, -rake - 0.02], [0.3, g[1] + 0.018, -rake - 0.14], [0.345, g[1], g[2] + 0.012], [g[0] + 0.05, g[1], g[2]]], 0.0128, { n: 10 }); // prettier-ignore
  });
  for (const s of [-1, 1]) {
    BK_grip(F, fs, s, g, true);
    if (q) BK_mirror(F, fs, [s * 0.29, g[1] + 0.01, g[2] + 0.01], [s * 0.31, g[1] + 0.09, g[2] + 0.045], [s * 0.37, g[1] + 0.15, g[2] + 0.02], { bright: true, w: 0.07, h: 0.046 }); // prettier-ignore
  }
  BK_guard(FP, 0, 0, 0, 0, r + 0.035, 0.088, 0.5, 2.55, 0.07, { nu: q > 1 ? 24 : 12, nv: q > 1 ? 14 : 8 });
  fs('chrome');
  if (q)
    CAR_both(F, () => {
      BK_pipe(F, CH, [[0.09, 0.02, -0.03], [0.092, 0.2, -0.19], [0.088, 0.24, -0.26]], 0.006, { n: 6 }); // prettier-ignore
      BK_pipe(F, CH, [[0.09, 0.02, 0.03], [0.09, 0.23, 0.16], [0.086, 0.27, 0.21]], 0.006, { n: 6 }); // prettier-ignore
    });
  K.dial = { p: [0, 1.0641, 0.2023], d: [0, 1, 0.12], round: 0.039 };
  Object.assign(K, { grip: g, lampF: [0, hy + r, hz + zf + 0.05], lampR: [0, ty, tz - 0.03], turns: true });
}

/* ---- the sport bike ---- */
function BK_sport(K) {
  const { P, T, F, FP, H, TL, SG, q, r, zf, hb, rake, bw } = K,
    as = (k) => CAR_as(T, CAR_K[k]),
    fs = (k) => CAR_as(F, CAR_K[k]),
    BLK = 0x111214,
    ALU = 0x8f949a,
    N = q > 1 ? 22 : q ? 14 : 8,
    nu = q > 1 ? 16 : q ? 9 : 5,
    nv = q > 1 ? 10 : q ? 6 : 4,
    nn = { n: q > 1 ? 24 : q ? 16 : 10, sub: q > 1 ? 5 : q ? 3 : 2 };
  // the nose: one shell over the lamps, pointed low, swept up into the screen
  const nose = [
    [0, 1, 2, 3, 4].map((k) => [0, 0.812 - k * 0.004, 1.006]),
    [[0, 0.845, 1.0], [0.03, 0.84, 0.992], [0.055, 0.815, 0.975], [0.05, 0.785, 0.962], [0, 0.765, 0.955]],
    [[0, 0.888, 0.945], [0.07, 0.872, 0.93], [0.125, 0.82, 0.892], [0.125, 0.76, 0.87], [0.09, 0.715, 0.865]],
    [[0, 0.935, 0.86], [0.09, 0.918, 0.842], [0.162, 0.85, 0.79], [0.17, 0.765, 0.765], [0.14, 0.7, 0.76]],
    [[0, 0.968, 0.76], [0.098, 0.95, 0.745], [0.178, 0.875, 0.69], [0.19, 0.775, 0.665], [0.165, 0.69, 0.66]],
    [[0, 0.985, 0.68], [0.1, 0.968, 0.665], [0.18, 0.9, 0.615], [0.197, 0.79, 0.59], [0.178, 0.69, 0.58]],
  ]; // prettier-ignore
  const out = (p) => [p[0] * 4, (p[1] - 0.8) * 1.2, 0.35];
  let NS;
  CAR_both(P, () => (NS = BK_sheet(P, 0, nose, { nu: nu, nv: nv + 2, out, back: 0, th: 0.006 })));
  // the side panel: from the nose down round the radiator to the belly, cut away over the engine
  const side = [
    [[0.176, 0.9, 0.63], [0.196, 0.8, 0.61], [0.19, 0.69, 0.6], [0.165, 0.6, 0.605]],
    [[0.174, 0.885, 0.53], [0.206, 0.76, 0.51], [0.206, 0.6, 0.5], [0.165, 0.46, 0.5]],
    [[0.17, 0.815, 0.4], [0.208, 0.68, 0.385], [0.206, 0.5, 0.375], [0.148, 0.34, 0.375]],
    [[0.17, 0.68, 0.26], [0.2, 0.565, 0.25], [0.192, 0.42, 0.245], [0.12, 0.262, 0.24]],
    [[0.166, 0.515, 0.1], [0.188, 0.445, 0.09], [0.172, 0.345, 0.085], [0.095, 0.222, 0.08]],
    [[0.15, 0.4, -0.08], [0.165, 0.36, -0.09], [0.148, 0.295, -0.095], [0.08, 0.212, -0.1]],
    [[0.118, 0.325, -0.26], [0.124, 0.31, -0.265], [0.112, 0.275, -0.27], [0.06, 0.232, -0.275]],
  ]; // prettier-ignore
  let SD;
  CAR_both(
    P,
    () => (SD = BK_sheet(P, 0, side, { nu: nu + 4, nv: nv + 2, out: [1, 0, 0.15], back: 0, th: 0.007 })),
  );
  // the belly pan closing it underneath
  BK_form(P, 0, [[0.4, 0.05, 0.42, 0.33], [0.34, 0.13, 0.37, 0.255], [0.1, 0.105, 0.31, 0.205], [-0.14, 0.085, 0.29, 0.2], [-0.28, 0.05, 0.27, 0.225]], 2.6, nn); // prettier-ignore
  // graphics and vents, laid on the panels
  CAR_both(T, () => {
    as('gloss');
    BK_sheet(T, 0xe9ecee, (u, v) => SD(0.1 + u * 0.72, 0.44 + v * 0.13 + u * 0.12), { nu: nu + 2, nv: 2, out: [1, 0, 0.15], off: 0.0025 }); // prettier-ignore
    BK_sheet(T, 0x16181b, (u, v) => SD(0.14 + u * 0.66, 0.6 + v * 0.04 + u * 0.12), { nu: nu + 2, nv: 1, out: [1, 0, 0.15], off: 0.0025 }); // prettier-ignore
    as('poly');
    for (let i = 0; i < 3; i++) BK_sheet(T, 0x08090a, (u, v) => SD(0.24 + i * 0.075 + u * 0.045, 0.1 + v * 0.27), { nu: 2, nv: 4, out: [1, 0, 0.15], off: 0.003 }); // prettier-ignore
    BK_sheet(T, 0x08090a, (u, v) => NS(0.03 + u * 0.12, 0.45 + v * 0.45), { nu: 2, nv: 4, out, off: 0.0025 });
    // the lamps' dark recess, its edge, the lens standing in it
    as('gloss');
    BK_sheet(T, 0x0a0b0d, (u, v) => NS(0.2 + u * 0.42, 0.4 + v * 0.25 - u * 0.08), { nu: 6, nv: 3, out, off: 0.003 }); // prettier-ignore
  });
  CAR_both(H, () => {
    BK_sheet(H, 0xffffff, (u, v) => NS(0.24 + u * 0.3, 0.45 + v * 0.1 - u * 0.055), { nu: 5, nv: 2, out, off: 0.0065 }); // prettier-ignore
    BK_sheet(H, 0xffffff, (u, v) => NS(0.21 + u * 0.4, 0.62 + v * 0.02 - u * 0.075), { nu: 5, nv: 1, out, off: 0.0065 }); // prettier-ignore
  });
  // the screen, smoked, and the clocks behind it
  as('lens');
  const scr = [
    [[-0.1, 0.915, 0.885], [-0.05, 0.94, 0.905], [0, 0.948, 0.912], [0.05, 0.94, 0.905], [0.1, 0.915, 0.885]],
    [[-0.125, 0.955, 0.77], [-0.065, 1.015, 0.79], [0, 1.034, 0.797], [0.065, 1.015, 0.79], [0.125, 0.955, 0.77]],
    [[-0.128, 0.995, 0.66], [-0.068, 1.08, 0.675], [0, 1.106, 0.68], [0.068, 1.08, 0.675], [0.128, 0.995, 0.66]],
    [[-0.105, 1.045, 0.575], [-0.058, 1.125, 0.59], [0, 1.148, 0.594], [0.058, 1.125, 0.59], [0.105, 1.045, 0.575]],
  ]; // prettier-ignore
  BK_sheet(T, 0x20272e, scr, { nu: nv, nv: nv + 2, out: [0, 1, 0.4], back: 0x20272e, th: 0.003 });
  as('poly');
  BK_box(T, 0x141517, 0.17, 0.085, 0.03, 0.012, 0, 1.0, 0.63, -0.75);
  as('lens');
  BK_box(T, 0x0d2233, 0.14, 0.062, 0.006, 0.003, 0, 1.01, 0.614, -0.75);
  // the tank: high in front, waisted where the knees go
  BK_form(P, 0, [[0.4, 0.05, 0.955, 0.86], [0.35, 0.115, 1.0, 0.82], [0.24, 0.162, 1.045, 0.79], [0.11, 0.16, 1.045, 0.775], [0, 0.118, 0.99, 0.77], [-0.09, 0.08, 0.915, 0.78], [-0.15, 0.05, 0.868, 0.795]], 2.5, nn); // prettier-ignore
  as('alu');
  BK_turn(T, 0x9ba0a5, [[0, 0.04], [0.006, 0.04], [0.01, 0.034], [0.009, 0.014], [0.012, 0.012], [0.012, 0]], BK_ax([0, 1.045, 0.19], [0, 1, -0.02]), N); // prettier-ignore
  // what is under it: the airbox and its covers between the beams, the battery box under the seat, the subframe
  as('poly');
  BK_form(T, BLK, [[0.42, 0.06, 0.88, 0.74], [0.34, 0.12, 0.86, 0.68], [0.1, 0.122, 0.82, 0.58], [-0.1, 0.105, 0.8, 0.56], [-0.2, 0.09, 0.81, 0.6], [-0.27, 0.05, 0.81, 0.7]], 4, { n: 14, sub: 2 }); // prettier-ignore
  CAR_both(P, () => BK_sheet(P, 0, [[[0.105, 0.86, 0.03], [0.142, 0.82, 0.02], [0.148, 0.765, 0.0], [0.138, 0.7, -0.03]], [[0.098, 0.85, -0.07], [0.132, 0.81, -0.08], [0.136, 0.755, -0.09], [0.124, 0.68, -0.1]], [[0.1, 0.835, -0.2], [0.122, 0.8, -0.21], [0.122, 0.755, -0.215], [0.108, 0.715, -0.215]], [[0.108, 0.83, -0.32], [0.118, 0.81, -0.32], [0.116, 0.785, -0.32], [0.106, 0.765, -0.32]]], { nu, nv, out: [1, 0, 0], back: 0 })); // prettier-ignore
  as('alu');
  if (q) CAR_both(T, () => BK_pipe(T, 0x5e6268, [[0.112, 0.58, -0.2], [0.1, 0.68, -0.38], [0.085, 0.8, -0.56]], 0.0125, { n: 7 })); // prettier-ignore
  // rider's seat, the tail behind it, the little pad on that
  as('leather');
  BK_form(T, 0x131314, [[-0.09, 0.055, 0.88, 0.83], [-0.17, 0.112, 0.872, 0.805], [-0.3, 0.142, 0.872, 0.8], [-0.41, 0.125, 0.89, 0.81], [-0.46, 0.08, 0.915, 0.83]], 3, nn); // prettier-ignore
  BK_form(T, 0x131314, [[-0.5, 0.05, 0.965, 0.92], [-0.56, 0.078, 0.995, 0.93], [-0.7, 0.07, 1.028, 0.96], [-0.78, 0.035, 1.038, 1.0]], 3, nn); // prettier-ignore
  BK_form(P, 0, [[-0.28, 0.115, 0.835, 0.775], [-0.42, 0.13, 0.91, 0.79], [-0.55, 0.118, 0.962, 0.83], [-0.7, 0.092, 1.005, 0.89], [-0.84, 0.056, 1.036, 0.955], [-0.94, 0.018, 1.048, 1.012]], 2.8, nn); // prettier-ignore
  as('poly');
  BK_form(T, BLK, [[-0.3, 0.09, 0.79, 0.735], [-0.5, 0.09, 0.85, 0.79], [-0.74, 0.066, 0.925, 0.885], [-0.88, 0.036, 0.985, 0.955]], 3.2, { n: 12, sub: 2 }); // prettier-ignore
  // the tail lamp across the tip, the plate and its lamps on a hanger
  CAR_both(TL, () => BK_sheet(TL, 0xffffff, [[[0, 1.03, -0.945], [0, 1.018, -0.947], [0, 1.004, -0.94]], [[0.022, 1.028, -0.932], [0.024, 1.014, -0.934], [0.021, 1.0, -0.926]], [[0.044, 1.02, -0.892], [0.047, 1.006, -0.894], [0.042, 0.992, -0.886]]], { nu: 5, nv: 2, out: [0.3, 0, -1], off: 0.006 })); // prettier-ignore
  as('poly');
  BK_pipe(T, BLK, [[0, 0.95, -0.82], [0, 0.86, -0.93], [0, 0.74, -0.975]], [0.022, 0.016, 0.012], { n: 8, flat: 0.5 }); // prettier-ignore
  BK_plate(T, as, 0.715, -0.985, 0.25);
  BK_blinker(T, SG, as, 0.115, 0.815, -0.945, 0, -1);
  // the frame's two alloy beams, wide round the engine
  CAR_both(T, () => {
    as('alu');
    BK_form(T, ALU, [[0.47, 0.018, 0.93, 0.83, 0.055], [0.38, 0.02, 0.915, 0.785, 0.098], [0.2, 0.021, 0.85, 0.705, 0.146], [-0.02, 0.021, 0.745, 0.57, 0.148], [-0.15, 0.021, 0.655, 0.45, 0.135], [-0.22, 0.017, 0.55, 0.38, 0.125]], 4.5, { n: 12, sub: q > 1 ? 4 : 2 }); // prettier-ignore
    // the swinging arm, deep and braced
    BK_form(T, ALU, [[-0.17, 0.02, 0.5, 0.4, 0.112], [-0.32, 0.021, 0.49, 0.37, 0.12], [-0.5, 0.019, 0.42, 0.33, 0.122], [-zf + 0.06, 0.017, r + 0.05, r - 0.045, 0.122], [-zf - 0.05, 0.014, r + 0.034, r - 0.034, 0.122]], 4.5, { n: 12, sub: q > 1 ? 4 : 2 }); // prettier-ignore
    if (!q) return;
    BK_pipe(T, 0x7d8288, [[0.118, 0.47, -0.26], [0.122, 0.52, -0.38], [0.122, 0.42, -0.54]], 0.014, { n: 7, flat: 0.7 }); // prettier-ignore
    as('steel');
    BK_boss(T, 0x5a5e64, 0.024, 0.132, 0.148, r, -zf, 6);
    BK_boss(T, 0x3a3c40, 0.022, 0.145, 0.158, 0.46, -0.2, 6);
  });
  // the engine in the gap: block, sloping cylinders, covers either side, the radiator before it
  as('alu');
  BK_form(T, 0x2f3135, [[0.24, 0.1, 0.5, 0.3], [0.16, 0.128, 0.57, 0.265], [-0.1, 0.128, 0.57, 0.265], [-0.22, 0.09, 0.5, 0.33]], 4.2, { n: 14, sub: 2 }); // prettier-ignore
  BK_box(T, 0x3b3e43, 0.27, 0.23, 0.2, 0.02, 0, 0.66, 0.17, 0.38);
  BK_box(T, 0x25272b, 0.25, 0.07, 0.17, 0.02, 0, 0.785, 0.225, 0.38);
  for (const s of [-1, 1]) {
    BK_boss(T, 0x4b4e54, 0.092, s * 0.12, s * 0.156, 0.42, s < 0 ? -0.03 : 0.08, N, 0.012);
    if (q > 1)
      for (let i = 0; i < 7; i++) BK_boss(T, 0x8d9298, 0.005, s * 0.15, s * 0.158, 0.42 + Math.cos(i * 0.898) * 0.08, (s < 0 ? -0.03 : 0.08) + Math.sin(i * 0.898) * 0.08, 6, 0.001); // prettier-ignore
  }
  as('poly');
  BK_box(T, 0x0b0c0d, 0.3, 0.27, 0.03, 0.006, 0, 0.62, 0.43, 0.24);
  if (q > 1) for (let i = 0; i < 12; i++) VH_box(T, 0x1d1f22, 0.28, 0.003, 0.004, 0, 0.51 + i * 0.0195, 0.42 + i * 0.0048 + 0.0165, 0.24); // prettier-ignore
  // four pipes down from the heads, into one, and out to a short can on the right
  as('steel');
  const TI = 0x9a8c78;
  if (q) for (const x of [-0.09, -0.03, 0.03, 0.09]) BK_pipe(T, TI, [[x, 0.62, 0.27], [x * 1.05, 0.54, 0.36], [x, 0.38, 0.345], [x * 0.75, 0.275, 0.24], [x * 0.45, 0.25, 0.06]], 0.0165, { n: 8, sub: 3 }); // prettier-ignore
  BK_pipe(T, TI, [[0, 0.255, 0.08], [-0.03, 0.25, -0.12], [-0.1, 0.3, -0.27], [-0.158, 0.42, -0.42]], [0.032, 0.032, 0.028, 0.028], { n: N > 14 ? 12 : 8, sub: 3 }); // prettier-ignore
  BK_pipe(T, 0xa7abb0, [[-0.158, 0.42, -0.42], [-0.166, 0.45, -0.47], [-0.178, 0.5, -0.58], [-0.19, 0.555, -0.7]], [0.03, 0.05, 0.054, 0.054], { n: N, sub: 3, flat: 1.25 }); // prettier-ignore
  as('gloss');
  BK_pipe(T, 0x17181a, [[-0.19, 0.555, -0.7], [-0.194, 0.572, -0.74], [-0.197, 0.586, -0.77]], [0.055, 0.052, 0.036], { n: N, sub: 2, flat: 1.25, end: 0x060606 }); // prettier-ignore
  // the chain, the shock's spring, rider's rests with their guards
  as('steel');
  for (const [a, b] of [
    [0.452, r + 0.1],
    [0.372, r - 0.1],
  ])
    BK_pipe(T, 0x4a4740, [[0.088, a, -0.18], [0.088, b, -zf]], 0.009, { n: 6, sub: 1, flat: 0.5 }); // prettier-ignore
  as('gloss');
  if (q) BK_coil(T, 0xb3202a, [0, 0.42, -0.27], [0, 0.7, -0.2], 0.034, 0.0065, 7, q);
  CAR_both(T, () => {
    as('alu');
    BK_pipe(T, 0x5e6268, [[0.13, 0.47, -0.16], [0.15, 0.43, -0.24], [0.15, 0.415, -0.28]], 0.011, { n: 7 }); // prettier-ignore
    BK_turn(T, 0x3a3c40, [[0, 0.011], [0.07, 0.01], [0.074, 0.014], [0.078, 0.01], [0.078, 0]], BK_ax([0.155, 0.415, -0.28]), 8); // prettier-ignore
    BK_box(T, 0x24262a, 0.007, 0.13, 0.075, 0.003, 0.152, 0.48, -0.285, -0.2);
    if (q) BK_pipe(T, 0x5e6268, [[0.165, 0.42, -0.24], [0.175, 0.405, -0.14], [0.19, 0.41, -0.11]], 0.006, { n: 6 }); // prettier-ignore
  });
  // the hugger over the back wheel
  as('poly');
  BK_guard(T, BLK, 0x0a0a0b, r, -zf, r + 0.026, 0.1, 0.55, 2.0, 0.03, { nu: q ? 10 : 6, nv: 6 });
  // the mirrors stand on the nose
  for (const s of [-1, 1]) BK_mirror(T, as, [s * 0.12, 0.95, 0.735], [s * 0.2, 1.02, 0.735], [s * 0.285, 1.085, 0.7], { w: 0.068, h: 0.036 }); // prettier-ignore
  // an indicator let into each side of the nose
  as('lens');
  CAR_both(T, () => BK_sheet(T, 0xb8600e, (u, v) => NS(0.7 + u * 0.16, 0.56 + v * 0.05), { nu: 3, nv: 1, out, off: 0.003 })); // prettier-ignore
  BK_sheet(SG, 0xffffff, (u, v) => NS(0.69 + u * 0.18, 0.555 + v * 0.06), { nu: 3, nv: 1, out, off: 0.0055 });

  /* the front end */
  const fy = hb - r - 0.05,
    g = [bw - 0.02, hb - r, -rake - 0.09];
  CAR_both(F, () => {
    // upside-down forks: bright sliders below, gold legs above
    fs('chrome');
    BK_pipe(F, 0xc4c9ce, [[0.1, 0.02, 0.012], [0.098, fy * 0.4, -rake * 0.38]], 0.0215, { n: N > 14 ? 14 : 9, sub: 1 }); // prettier-ignore
    BK_pipe(F, 0xb48a35, [[0.098, fy * 0.36, -rake * 0.34], [0.094, fy + 0.03, -rake - 0.012]], 0.0285, { n: N > 14 ? 14 : 9, sub: 1 }); // prettier-ignore
    fs('gloss');
    BK_box(F, BLK, 0.046, 0.1, 0.07, 0.014, 0.098, 0.012, 0.004, -0.2);
    BK_box(F, 0x9c2622, 0.04, 0.115, 0.052, 0.012, 0.098, 0.115, -0.1, 0.62); // the caliper
    if (q) {
      fs('rubber');
      BK_pipe(F, 0x0d0d0e, [[0.11, 0.17, -0.11], [0.125, 0.36, -0.13], [0.07, 0.56, -0.17]], 0.0045, { n: 5 }); // prettier-ignore
    }
    fs('steel');
    BK_boss(F, 0x5a5e64, 0.017, 0.115, 0.13, 0, 0, 8);
  });
  fs('gloss');
  BK_box(F, BLK, 0.25, 0.04, 0.085, 0.014, 0, fy * 0.7, -rake * 0.68 - 0.02, -0.25);
  fs('alu');
  BK_box(F, 0x3a3d42, 0.255, 0.024, 0.09, 0.01, 0, fy + 0.012, -rake - 0.03, -0.25);
  CAR_both(F, () => {
    fs('alu');
    BK_turn(
      F,
      0x4a4d52,
      [
        [-0.02, 0.036],
        [0.018, 0.036],
      ],
      BK_ax([0.094, fy - 0.02, -rake], [0, 0.94, -0.34]),
      12,
    );
    BK_pipe(F, 0x2a2c30, [[0.1, fy - 0.01, -rake - 0.02], [0.17, g[1], g[2] + 0.02], [g[0] + 0.05, g[1], g[2]]], 0.0125, { n: 9 }); // prettier-ignore
  });
  for (const s of [-1, 1]) BK_grip(F, fs, s, g, false);
  if (q) {
    fs('gloss');
    VH_cyl(F, 0x17181a, 0.017, 0.017, 0.035, -0.175, g[1] + 0.035, g[2] + 0.05, 0, 0, 0, 10);
  }
  BK_guard(FP, 0, 0, 0, 0, r + 0.022, 0.078, 0.62, 2.35, 0.055, { nu: q > 1 ? 22 : 10, nv: q > 1 ? 12 : 7, blunt: 0.2 }); // prettier-ignore
  K.dial = { p: [0, 1.0125, 0.6065], d: [0, Math.sin(0.75), -Math.cos(0.75)], w: 0.136, h: 0.04 };
  Object.assign(K, { grip: g, lampF: [0, 0.83, 0.98], lampR: [0, 1.01, -0.97] });
}

/* ---- the scooter ---- */
function BK_scooter(K) {
  const { P, T, F, FP, H, TL, SG, q, r, zf, hb, rake, bw } = K,
    as = (k) => CAR_as(T, CAR_K[k]),
    fs = (k) => CAR_as(F, CAR_K[k]),
    CH = 0xc4c9ce,
    N = q > 1 ? 22 : q ? 14 : 8,
    nn = { n: q > 1 ? 28 : q ? 18 : 10, sub: q > 1 ? 5 : q ? 3 : 2 };
  // the leg shield: a broad pressed-steel sheet, its middle standing out over the steering column
  const shield = [
    [0.94, 0.075, 0.425, 0.385],
    [0.87, 0.16, 0.462, 0.378],
    [0.76, 0.212, 0.495, 0.378],
    [0.62, 0.236, 0.522, 0.384],
    [0.48, 0.23, 0.538, 0.386],
    [0.36, 0.2, 0.53, 0.37],
    [0.275, 0.165, 0.49, 0.33],
  ].map(([y, w, c, e]) => [-1, -0.8, -0.42, 0, 0.42, 0.8, 1].map((k) => [k * w, y - (Math.abs(k) > 0.9 ? 0.004 : 0), e + (c - e) * [0, 0.08, 0.52, 1, 0.52, 0.08, 0][Math.round(k * 3 + 3)]])); // prettier-ignore
  shield.forEach((row) => row.forEach((p, i) => (p[2] = row[0][2] + (row[3][2] - row[0][2]) * [0, 0.1, 0.6, 1, 0.6, 0.1, 0][i]))); // prettier-ignore
  const SH = BK_sheet(P, 0, shield, { nu: q > 1 ? 18 : q ? 10 : 6, nv: q > 1 ? 24 : q ? 14 : 8, out: [0, 0, 1], back: 0, th: 0.012 }); // prettier-ignore
  as('chrome');
  const rim = [];
  for (let i = 0; i <= 12; i++) rim.push(SH(1 - i / 12, 0));
  for (let i = 1; i < 6; i++) rim.push(SH(0, i / 6));
  for (let i = 0; i <= 12; i++) rim.push(SH(i / 12, 1));
  BK_pipe(T, CH, rim, 0.0075, { n: 7, sub: q > 1 ? 3 : 1 });
  // down its middle: a slotted grille over a bright spine
  as('poly');
  if (q) for (let i = 0; i < 5; i++) BK_sheet(T, 0x0c0d0e, (u, v) => SH(0.56 + i * 0.045 + u * 0.022, 0.415 + v * 0.17), { nu: 1, nv: 6, out: [0, 0, 1], off: 0.003 }); // prettier-ignore
  as('chrome');
  BK_sheet(T, CH, (u, v) => SH(0.12 + u * 0.38, 0.488 + v * 0.024), {
    nu: 8,
    nv: 2,
    out: [0, 0, 1],
    off: 0.0045,
  });
  // the glovebox behind it
  as('poly');
  BK_box(T, 0x26282b, 0.3, 0.27, 0.08, 0.03, 0, 0.66, 0.365, -0.1);
  as('gloss');
  if (q) BK_box(T, 0x17181a, 0.24, 0.16, 0.008, 0.004, 0, 0.67, 0.321, -0.1);
  // the floor, ribbed with rubber, and the tunnel under it
  BK_form(P, 0, [[0.42, 0.15, 0.3, 0.27], [0.34, 0.19, 0.295, 0.235], [0.1, 0.2, 0.29, 0.225], [-0.08, 0.17, 0.3, 0.23]], 5, nn); // prettier-ignore
  as('rubber');
  for (const x of [-0.13, -0.078, 0.078, 0.13])
    BK_box(T, 0x141516, 0.026, 0.012, 0.36, 0.005, x, 0.297, 0.16, 0.02);
  if (q) BK_box(T, 0x141516, 0.09, 0.012, 0.33, 0.005, 0, 0.299, 0.17, 0.02);
  // the body: narrow at the knees, two full flanks over the engine and the wheel
  BK_form(P, 0, [[0.0, 0.075, 0.64, 0.27], [-0.03, 0.125, 0.69, 0.255], [-0.12, 0.17, 0.722, 0.25], [-0.28, 0.212, 0.735, 0.27], [-0.46, 0.224, 0.735, 0.325], [-0.62, 0.2, 0.72, 0.385], [-0.76, 0.145, 0.69, 0.45], [-0.85, 0.075, 0.645, 0.52], [-0.872, 0.02, 0.6, 0.56]], 2.5, nn); // prettier-ignore
  if (q) {
    // louvres in the flank, the panel's seam, a badge
    CAR_both(T, () => {
      as('poly');
      for (let i = 0; i < 6; i++)
        VH_ell(T, 0x0d0e0f, 0.006, 0.0055, 0.036, 0.2215, 0.51 + i * 0.024, -0.5, 0, 0.03, 0, 8);
      as('chrome');
      BK_pipe(T, CH, [[0.176, 0.345, -0.13], [0.214, 0.35, -0.3], [0.225, 0.385, -0.46], [0.196, 0.445, -0.65]], 0.0055, { n: 6 }); // prettier-ignore
      VH_ell(T, CH, 0.005, 0.012, 0.045, 0.211, 0.6, -0.27, 0, 0.14, 0, 10);
    });
  }
  // the saddle, stepped for two, its piping
  as('leather');
  const SEAT = K.seatHex || 0x3a2116;
  BK_form(T, SEAT, [[0.0, 0.055, 0.775, 0.715], [-0.06, 0.112, 0.79, 0.708], [-0.2, 0.152, 0.792, 0.708], [-0.36, 0.158, 0.795, 0.71], [-0.46, 0.15, 0.825, 0.712], [-0.6, 0.142, 0.84, 0.712], [-0.76, 0.115, 0.835, 0.708], [-0.84, 0.05, 0.8, 0.715]], 2.9, nn); // prettier-ignore
  if (q > 1)
    CAR_both(T, () => BK_pipe(T, 0xd8cdb8, [[0.03, 0.727, 0.008], [0.116, 0.727, -0.06], [0.157, 0.727, -0.2], [0.163, 0.729, -0.36], [0.148, 0.731, -0.6], [0.118, 0.728, -0.76], [0.03, 0.729, -0.85]], 0.0035, { n: 5 })); // prettier-ignore
  // the rail behind the seat, the lamp, the plate
  as('chrome');
  BK_pipe(T, CH, [[-0.13, 0.715, -0.62], [-0.135, 0.79, -0.8], [-0.075, 0.82, -0.915], [0.075, 0.82, -0.915], [0.135, 0.79, -0.8], [0.13, 0.715, -0.62]], 0.0095, { n: 8 }); // prettier-ignore
  BK_turn(T, CH, [[-0.03, 0.05], [0, 0.052], [0.012, 0.05], [0.014, 0.043]], BK_ax([0, 0.635, -0.86], [0, 0.18, -1]), N); // prettier-ignore
  BK_turn(TL, 0xffffff, [[0, 0.044], [0.016, 0.037], [0.024, 0.02], [0.026, 0]], BK_ax([0, 0.637, -0.872], [0, 0.18, -1]), N); // prettier-ignore
  as('poly');
  BK_pipe(T, 0x151618, [[0, 0.57, -0.82], [0, 0.5, -0.89], [0, 0.42, -0.925]], [0.03, 0.022, 0.016], { n: 8, flat: 0.45 }); // prettier-ignore
  BK_plate(T, as, 0.455, -0.935, 0.2);
  BK_blinker(T, SG, as, 0.115, 0.545, -0.845, 0.04, -1, true);
  // under the flanks: the belt case and swinging arm on the left, the silencer on the right, a shock each side
  as('alu');
  BK_form(T, 0x74787d, [[-0.2, 0.02, 0.36, 0.25, 0.1], [-0.24, 0.045, 0.385, 0.205, 0.105], [-0.42, 0.048, 0.345, 0.2, 0.11], [-0.62, 0.045, 0.325, 0.17, 0.112], [-0.73, 0.03, 0.29, 0.19, 0.112], [-0.755, 0.012, 0.26, 0.215, 0.112]], 3.4, { n: 14, sub: 3 }); // prettier-ignore
  if (q > 1) for (let i = 0; i < 6; i++) BK_box(T, 0x5f6368, 0.006, 0.075, 0.006, 0.002, 0.159, 0.265, -0.33 - i * 0.03, -0.1); // prettier-ignore
  as('chrome');
  BK_pipe(T, 0xaeb3b8, [[-0.1, 0.28, -0.25], [-0.13, 0.255, -0.36], [-0.145, 0.25, -0.43], [-0.15, 0.255, -0.55], [-0.152, 0.275, -0.76], [-0.152, 0.28, -0.8]], [0.018, 0.02, 0.045, 0.058, 0.056, 0.03], { n: N, sub: 3, end: 0x0b0b0c }); // prettier-ignore
  as('poly');
  if (q) BK_box(T, 0x1a1b1d, 0.012, 0.075, 0.2, 0.006, -0.21, 0.262, -0.6, 0.09);
  if (q) {
    as('gloss');
    CAR_both(T, () => BK_coil(T, 0x1a1b1e, [0.105, 0.3, -0.7], [0.1, 0.5, -0.63], 0.022, 0.0055, 6, q));
  }

  /* the front end: the column's leg, the mudguard, the headset with its lamp */
  const hub = -0.045;
  fs('alu');
  BK_pipe(F, 0x9a9ea3, [[0.062, 0, 0], [0.066, 0.09, hub], [0.05, 0.2, -0.045], [0, 0.3, -0.05]], [0.018, 0.022, 0.024, 0.026], { n: 9 }); // prettier-ignore
  fs('chrome');
  BK_boss(F, CH, 0.024, 0.055, 0.082, 0, 0, 12);
  if (q) BK_coil(F, 0xa9aeb3, [0.075, 0.03, -0.03], [0.06, 0.2, -0.06], 0.017, 0.0045, 6, q);
  fs('poly');
  BK_pipe(F, 0x1d1f22, [[0, 0.28, -0.045], [0, hb - r - 0.12, -rake + 0.012]], 0.024, { n: 10, sub: 1 }); // prettier-ignore
  BK_guard(FP, 0, 0, 0, 0, r + 0.045, 0.085, 0.12, 2.5, 0.085, { nu: q > 1 ? 24 : 12, nv: q > 1 ? 14 : 8, blunt: 0.45 }); // prettier-ignore
  fs('chrome');
  if (q) BK_pipe(F, CH, [[0, 0.03 + 0.045, r + 0.052], [0, 0.17, r + 0.012], [0, 0.25, 0.14]], 0.006, { n: 6, flat: 0.6 }); // prettier-ignore
  // (the column runs in a pressed cover, painted, down to the mudguard)
  BK_pipe(FP, 0, [[0, 0.262, -0.035], [0, 0.36, -0.075], [0, 0.52, -0.155], [0, hb - r - 0.09, -rake + 0.02]], [0.05, 0.046, 0.05, 0.062], { n: N, sub: 4, flat: 0.9 }); // prettier-ignore
  // the headset
  const y0 = hb - r,
    z0 = -rake,
    g = [bw - 0.02, hb - r, -rake - 0.05];
  BK_form(FP, 0, [[z0 + 0.105, 0.076, y0 + 0.056, y0 - 0.1], [z0 + 0.07, 0.094, y0 + 0.076, y0 - 0.115], [z0 - 0.01, 0.1, y0 + 0.074, y0 - 0.115], [z0 - 0.09, 0.078, y0 + 0.05, y0 - 0.085], [z0 - 0.12, 0.04, y0 + 0.02, y0 - 0.05]], 2.3, nn); // prettier-ignore
  CAR_both(FP, () => BK_pipe(FP, 0, [[0.06, y0 - 0.008, z0 - 0.012], [0.12, y0 + 0.002, z0 - 0.03], [0.19, y0, z0 - 0.049]], [0.052, 0.036, 0.024], { n: N, sub: 4 })); // prettier-ignore
  fs('chrome');
  const ly = y0 - 0.022,
    lz = z0 + 0.106;
  BK_turn(F, CH, [[-0.02, 0.078], [0.006, 0.081], [0.016, 0.077], [0.015, 0.069]], BK_ax([0, ly, lz], [0, 0.02, 1]), N); // prettier-ignore
  BK_turn(H, 0xffffff, [[0, 0.07], [0.012, 0.058], [0.019, 0.034], [0.021, 0]], BK_ax([0, ly, lz + 0.01], [0, 0.02, 1]), N); // prettier-ignore
  // the clock on top
  BK_turn(F, (i) => (i > 1 ? 0x0d0e10 : CH), [[0, 0.046], [0.01, 0.044], [0.0095, 0.038], [0.01, 0]], BK_ax([0, y0 + 0.068, z0 - 0.052], [0, 0.85, -0.5]), N); // prettier-ignore
  for (const s of [-1, 1]) {
    fs('chrome');
    BK_pipe(F, 0x8d9298, [[s * 0.17, g[1], g[2] + 0.002], [s * (g[0] + 0.05), g[1], g[2]]], 0.0125, { n: 8, sub: 1 }); // prettier-ignore
    BK_grip(F, fs, s, g, true);
    if (q) BK_mirror(F, fs, [s * 0.165, y0 + 0.02, g[2] + 0.015], [s * 0.2, y0 + 0.11, g[2] + 0.04], [s * 0.285, y0 + 0.18, g[2] + 0.02], { bright: true, w: 0.056, h: 0.056 }); // prettier-ignore
  }
  // indicators set into the shield's corners
  as('lens');
  CAR_both(T, () => BK_sheet(T, 0xb8600e, (u, v) => SH(0.2 + u * 0.13, 0.83 + v * 0.085), { nu: 3, nv: 2, out: [0, 0, 1], off: 0.005 })); // prettier-ignore
  BK_sheet(SG, 0xffffff, (u, v) => SH(0.195 + u * 0.14, 0.826 + v * 0.093), { nu: 3, nv: 2, out: [0, 0, 1], off: 0.0075 }); // prettier-ignore
  if (K.pizza) BK_pizzaBox(T, as);
  K.dial = {
    p: [0, y0 + 0.068 + 0.0092, z0 - 0.052 - 0.0054],
    d: [0, 0.85, -0.5],
    round: 0.0375,
    bars: true,
  };
  Object.assign(K, { grip: g, lampF: [0, ly + r, lz + zf + 0.04], lampR: [0, 0.637, -0.9], turns: true });
}
/* a delivery scooter's insulated box on a rear carrier: a square case with a lid hinged at the front, a latch at the
   back, a white band and the shop's round sign on it */
function BK_pizzaBox(T, as) {
  const RED = 0xb8262b,
    bz = -0.76,
    by = 1.1;
  as('gloss');
  for (const s of [-1, 1]) {
    BK_pipe(T, 0x1c1d20, [[s * 0.13, 0.7, -0.6], [s * 0.16, 0.8, -0.56], [s * 0.16, 0.88, -0.56]], 0.012, { n: 7 }); // prettier-ignore
    BK_pipe(T, 0x1c1d20, [[s * 0.1, 0.62, -0.84], [s * 0.16, 0.76, -0.94], [s * 0.16, 0.88, -0.94]], 0.012, { n: 7 }); // prettier-ignore
    BK_pipe(T, 0x1c1d20, [[s * 0.16, 0.88, -0.52], [s * 0.16, 0.88, -1.0]], 0.012, { n: 7, sub: 1 }); // prettier-ignore
  }
  as('cloth');
  BK_box(T, RED, 0.46, 0.4, 0.46, 0.02, 0, by, bz);
  as('poly');
  BK_box(T, 0xf1ece4, 0.466, 0.075, 0.466, 0.012, 0, by - 0.09, bz);
  BK_box(T, RED, 0.485, 0.055, 0.485, 0.02, 0, by + 0.215, bz);
  as('chrome');
  BK_box(T, 0xc4c9ce, 0.07, 0.06, 0.012, 0.004, 0, by + 0.175, bz - 0.243);
  as('poly');
  const sign = (p, d) => {
    BK_turn(T, 0xf1ece4, [[0, 0.092], [0.003, 0.092], [0.004, 0.09], [0.004, 0]], BK_ax(p, d), 20); // prettier-ignore
    BK_turn(T, 0xffc53a, [[0, 0.08], [0.0055, 0.08], [0.0055, 0]], BK_ax(p, d), 20); // prettier-ignore
  };
  sign([0, by + 0.06, bz - 0.229], [0, 0, -1]);
  for (const s of [-1, 1]) sign([s * 0.229, by + 0.06, bz], [s, 0, 0]);
}

/* ---- put together ---- */
const BK_KIND = { scooter: 'scooter', sport: 'sport' };
function BK_make(v, q) {
  BK_LV = q;
  const d = v.def,
    r = d.wr,
    kind = BK_KIND[d.body] || 'cruiser',
    sc = kind === 'scooter',
    sp = kind === 'sport',
    zf = d.len * 0.36,
    kit = CAR_kit,
    K = {
      P: kit(), // painted
      T: kit(), // everything else
      F: kit(), // the front end, against its axle
      FP: kit(), // the painted part of it
      H: kit(),
      TL: kit(),
      SG: kit(), // the indicators of the left side, lit: on the bike,
      SF: kit(), // and on the front end
      q,
      r,
      zf,
      hb: sc ? 1.02 : sp ? 1.0 : 1.18,
      rake: sc ? 0.27 : sp ? 0.22 : 0.42,
      bw: sc ? 0.3 : sp ? 0.28 : 0.42,
      pizza: v.pizza,
    };
  (sc ? BK_scooter : sp ? BK_sport : BK_cruiser)(K);
  // the side stand on the left, which a parked bike leans on (roll -0.14): its foot meets the ground at that lean
  const S = kit(),
    sy = sc ? 0.25 : 0.31;
  CAR_as(S, CAR_K.gloss);
  BK_pipe(S, 0x1b1c1f, [[0.12, sy, -0.02], [0.2, sy * 0.55, -0.1], [0.3, 0.03, -0.2]], 0.012, { n: 7 }); // prettier-ignore
  BK_box(S, 0x1b1c1f, 0.06, 0.014, 0.085, 0.006, 0.31, 0.022, -0.2, 0, 0.3, 0.14);
  for (const [a, b] of [[K.SG, K.SF]]) {
    // (the ones on the front end, laid where it stands when straight)
    for (let i = 0; i < b.pos.length; i += 3) a.pos.push(b.pos[i], b.pos[i + 1] + r, b.pos[i + 2] + zf);
    for (const k of ['nor', 'uv', 'col']) for (const x of b[k]) a[k].push(x);
  }
  const w = sc ? [0.105, 0.11] : sp ? [0.12, 0.185] : [0.125, 0.165];
  if (!q) {
    for (let i = 0; i < K.FP.pos.length; i += 3)
      K.P.pos.push(K.FP.pos[i], K.FP.pos[i + 1] + r, K.FP.pos[i + 2] + zf);
    for (const k of ['nor', 'uv', 'col']) for (const x of K.FP[k]) K.P[k].push(x);
  }
  return {
    kind,
    zf,
    paint: CAR_bake(K.P),
    trim: CAR_bake(K.T),
    fork: CAR_bake(K.F),
    forkPaint: CAR_bake(K.FP),
    head: CAR_bake(K.H),
    tail: CAR_bake(K.TL),
    sig: CAR_sides(K.SG),
    stand: CAR_bake(S),
    wheels: [BK_wheel(kind, r, w[0], q, false), BK_wheel(kind, r, w[1], q, true)],
    bar: K.grip,
    dial: K.dial,
    turns: !!K.turns,
    lampF: K.lampF,
    lampR: K.lampR,
  };
}
function BK_geo(v) {
  const q = BOD_Q(),
    key = 'bike2:' + v.def.body + v.def.len + (v.pizza ? 'p' : '') + q;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const near = BK_make(v, Math.max(1, q)),
    far = BK_make(v, 0),
    GF = VH_geo(),
    GR = VH_geo(),
    [, y, z] = near.lampF,
    [, ry, rz] = near.lampR;
  VH_quad(GF, 1, 0.5, 0.4, 0, y, z + 0.03, 'f');
  VH_quad(GF, 0.2, 2.6, 9, 0, 0.06, z + 5, 'u');
  VH_quad(GR, 1, 0.45, 0.35, 0, ry, rz - 0.03, 'b');
  const G = { near, far, glowF: VH_build(GF), glowR: VH_build(GR), zf: near.zf, bar: near.bar };
  // (a lamp that turns with the bars hangs on the front end, against its axle)
  if (near.turns) G.glowF.translate(0, -v.def.wr, -near.zf);
  return (GEO_CACHE[key] = G);
}
/* ---- riding ----
   How someone sits on each kind: how far they lean, where the hips are (height, and along the bike) and where each
   foot rests; the second set is whoever is behind them */
const BK_SIT = {
  cruiser: [
    { lean: 0.1, hip: [0.875, -0.25], foot: [0.235, 0.425, 0.33] },
    { lean: 0.12, hip: [0.955, -0.7], foot: [0.2, 0.47, -0.34] },
  ],
  sport: [
    { lean: 0.82, hip: [0.96, -0.21], foot: [0.2, 0.5, -0.29] },
    { lean: 0.5, hip: [1.115, -0.67], foot: [0.18, 0.62, -0.5] },
  ],
  scooter: [
    { lean: 0.12, hip: [0.875, -0.13], foot: [0.13, 0.38, 0.17] },
    { lean: 0.08, hip: [0.925, -0.52], foot: [0.225, 0.42, -0.16] },
  ],
};
// first person: how far the eye is above and behind the head's middle, and how far it looks down
const BK_EYE = { cruiser: [-0.02, 0.02, 0.2], sport: [0.02, 0, 0.23], scooter: [-0.03, 0, 0.3] };
const BK_T = new V3(),
  BK_A = new V3(),
  BK_P = new V3(),
  BK_I = new THREE.Matrix4();
// after the riding pose: onto this bike's own saddle, the feet on its pegs (or its floor), the eyes on the road
// a leg bent at the knee to put its ankle d away from its hip (in the pelvis's frame), the knee up and forward
function BK_leg(L, d) {
  const A = RIG.thigh,
    B = RIG.shin,
    m = Math.min(d.length(), (A + B) * 0.998),
    kn = Math.acos(clamp((m * m - A * A - B * B) / (2 * A * B), -1, 1)),
    ay = -A - B * Math.cos(kn),
    az = -B * Math.sin(kn),
    z = Math.asin(clamp(d.x / -ay, -0.9, 0.9)),
    x = Math.atan2(d.z, d.y) - Math.atan2(az, Math.cos(z) * ay);
  L.g.rotation.z = z;
  L.g.rotation.x = Math.atan2(Math.sin(x), Math.cos(x));
  L.knee.rotation.x = kn;
}
/* sat in a car: the legs out along the floor to the pedals (they hung straight down, through the floor of anything
   low), and in a low one the back leaning with the seat, so the hips are above the floor and the head still under
   the roof, where it was. The driver's right foot goes to the pedal it is pressing */
function CAR_seat(P, v, driver) {
  const G = v.carG || v.cab;
  if (!G || G.floor === undefined) return;
  const sc = P.root.scale.y,
    at = P.root.position,
    N = RIG.shY * sc,
    h0 = at.y + 0.42 * sc,
    a = Math.acos(clamp(1 - Math.max(0, G.floor + 0.1 - h0) / N, 0.77, 1)),
    hy = h0 + N * (1 - Math.cos(a)),
    hz = N * Math.sin(a);
  P.body.position.set(0, (hy - at.y) / sc - RIG.hipY, hz / sc);
  P.spine.rotation.x = -0.05 - a;
  P.head.rotation.x = a * 0.9;
  P.nod = true; // (people.js lifts it again once they are out)
  P.root.updateMatrixWorld(true);
  v.vis.updateWorldMatrix(true, false);
  BK_I.copy(P.hips.matrixWorld).invert().multiply(v.vis.matrixWorld);
  const C = v.ctl,
    push = driver ? Math.max(C.thr || 0, C.brk || 0) : 0,
    reach = (RIG.thigh + RIG.shin) * sc;
  for (const [L, s] of [
    [P.legL, 1],
    [P.legR, -1],
  ]) {
    const y = G.floor + 0.09 + (driver ? 0.03 : 0),
      far = reach * (0.86 + (s < 0 ? push * 0.05 : 0)),
      z = Math.min(Math.sqrt(Math.max(0.04, far * far - (hy - y) ** 2)), G.fire - 0.17 - at.z - hz),
      // (the brake is left of the throttle)
      x = driver && s < 0 ? (C.brk > 0 ? -0.05 : -0.13) : s * 0.11;
    BK_leg(
      L,
      BK_T.set(at.x + x, y, at.z + hz + z)
        .applyMatrix4(BK_I)
        .sub(L.g.position),
    );
    if (L.foot) {
      L.foot.x = clamp(
        (driver ? -0.75 + (s < 0 ? push * 0.25 : 0) : -0.35) - L.g.rotation.x - L.knee.rotation.x,
        -0.5,
        0.8,
      );
      L.foot.y = L.foot.z = L.foot.toe = 0;
    }
  }
}
function BK_sit(P, v, behind) {
  if (!v.bikeG) return;
  const S = BK_SIT[v.bikeG.near.kind][behind ? 1 : 0],
    sc = P.root.scale.y,
    at = P.root.position;
  P.body.position.set(0, (S.hip[0] - at.y) / sc - RIG.hipY, (S.hip[1] - at.z) / sc);
  const down = behind ? 0 : v.foot || 0,
    turn = behind ? 0 : v.steerPivots[0].rotation.y;
  // (on the fast one, down behind the screen at speed, and always in first person)
  const tuck =
      behind || v.bikeG.near.kind !== 'sport'
        ? 0
        : v === PL.veh && CAM.mode === 3
          ? 1
          : sstep(22, 42, v.speed || 0),
    lean = S.lean + tuck * 0.3;
  P.spine.rotation.x = lean + Math.abs(turn) * 0.35;
  P.spine.rotation.y = turn * 0.75; // the shoulders turn with the bars
  P.head.rotation.x = -lean * 0.78;
  P.head.rotation.z = -clamp(v.rollV || 0, -0.8, 0.8) * 0.55; // the head stays nearer level than the bike
  P.nod = true;
  v.vis.updateWorldMatrix(true, false);
  P.root.updateMatrixWorld(true);
  BK_I.copy(P.hips.matrixWorld).invert().multiply(v.vis.matrixWorld);
  for (const [L, s] of [
    [P.legL, 1],
    [P.legR, -1],
  ]) {
    // (the left foot comes down to the road at a stop)
    const f = s > 0 ? down : 0,
      d = BK_T.set(
        s * lerp(S.foot[0], 0.29, f),
        lerp(S.foot[1], 0.105, f),
        lerp(S.foot[2], S.hip[1] + 0.09, f),
      )
        .applyMatrix4(BK_I)
        .sub(L.g.position);
    BK_leg(L, d);
  }
  if (!behind) return;
  // (whoever is behind holds on round the rider's waist)
  const F = BK_SIT[v.bikeG.near.kind][0];
  BK_I.copy(P.spine.matrixWorld).invert().multiply(v.vis.matrixWorld);
  for (const arm of [P.armL, P.armR]) {
    BK_T.set(
      arm.s * 0.135,
      F.hip[0] + 0.17 * Math.cos(F.lean) + 0.05,
      F.hip[1] + 0.17 * Math.sin(F.lean) + 0.05,
    ).applyMatrix4(BK_I);
    BK_A.set(0, Math.cos(F.lean), Math.sin(F.lean)).transformDirection(BK_I);
    HAND_hold(arm, BK_T, BK_A, null, BK_P.set(arm.s, -0.7, -0.3), 1, 0.35);
  }
}
// a rider in the traffic: moved only when the bars, the lean or the foot have
function BK_ride(v) {
  const k = v.steerPivots[0].rotation.y + v.rollV * 0.7 + (v.foot || 0) * 3 + Math.round(v.speed / 4) * 0.02;
  if (Math.abs(k - (v.rideK === undefined ? 99 : v.rideK)) < 0.012) return;
  v.rideK = k;
  BK_sit(v.rider, v);
  VH_hands(v.rider, v);
}
/* in first person the bike's own clock is live: the round one on the tank or the headset, the panel behind the screen
   on the fast one (drawn by CAR_dials) */
const BK_CK = { v: null, m: null, tex: null, t: 0 };
function BK_cockpit(v, dt) {
  const K = BK_CK;
  if (v !== K.v) {
    if (K.v) K.m.removeFromParent();
    K.v = v;
    if (!v) return;
    if (!K.m) {
      K.tex = canvasTex(512, 512, (g) => ((g.fillStyle = '#05080c'), g.fillRect(0, 0, 512, 512)));
      K.m = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ map: K.tex, toneMapped: false }));
      K.m.matrixAutoUpdate = false;
    }
    const D = v.bikeG.near.dial;
    if (!D.geo) {
      const g = (D.geo = D.round ? new THREE.CircleGeometry(D.round, 28) : new THREE.PlaneGeometry(D.w, D.h)),
        uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const x = uv.getX(i),
          y = 1 - uv.getY(i);
        if (D.round) uv.setXY(i, (22 + x * 124) / 512, 1 - (9 + y * 124) / 512);
        else uv.setXY(i, x, 1 - (y * 136) / 512);
      }
      // (faces where d points, its top away from the rider)
      g.applyMatrix4(
        new THREE.Matrix4().lookAt(new V3(...D.d), new V3(), new V3(0, 0.2, 1)).setPosition(new V3(...D.p)),
      );
    }
    K.m.geometry = D.geo;
    (D.bars ? v.steerPivots[0] : v.vis).add(K.m);
    K.t = 0;
  }
  if (!v || (K.t -= dt) > 0) return;
  K.t = SET.quality === 'low' ? 0.2 : 0.1;
  CAR_dials(v, K.tex.image.getContext('2d'));
  K.tex.needsUpdate = true;
}
// someone out on a bike: in trousers, and most of them in a helmet (all of them on the fast one)
function BK_look(v) {
  let L = v.driverLook || randomLook();
  for (let i = 0; i < 30 && /skirt|swim/.test(L.bottom) | /dress|gown|bikini/.test(L.top); i++)
    L = randomLook();
  if (/skirt|swim/.test(L.bottom)) L.bottom = 'jeans';
  if (/dress|gown|bikini/.test(L.top)) L.top = 'tee';
  if (/fedora|cowboy|sunhat/.test(L.hat)) L.hat = 'none'; // (it would blow off)
  const kind = v.bikeG.near.kind;
  if (kind === 'sport' || Math.random() < 0.7) {
    L.hat = kind === 'sport' ? 'lid' : 'openlid';
    L.hatCol = pick([0x141517, 0x141517, 0xe8eaec, 0xa81c20, 0x1f3f86, 0x6c7176, v.color]);
    if (kind === 'sport') L.glasses = 'none';
  }
  return L;
}
function BK_lod(v, near) {
  const K = v.bikeG[near ? 'near' : 'far'];
  if (v.lodCar === near) return;
  v.lodCar = near;
  const M = v.bikeM;
  M.paint.geometry = K.paint;
  M.trim.geometry = K.trim;
  M.fork.geometry = K.fork;
  // (far off, the front mudguard is one with the rest of the paint)
  M.forkPaint.visible = near;
  v.wheels.forEach((w, i) => (w.geometry = K.wheels[i]));
  if (v.lamps) {
    v.lamps.head.geometry = K.head;
    v.lamps.tail.geometry = K.tail;
  }
  if (v.trSig) v.trSig.forEach((m, i) => (m.geometry = K.sig[i]));
}
