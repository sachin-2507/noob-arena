/* PALMORA: bodies that fall. Someone shot, run down, thrown by a blast or knocked off their feet is let go of: from
   that moment they are fifteen weights joined up like a person (hips, chest, head, knees, ankles, elbows, hands),
   falling under gravity, with joints that bend only the ways joints bend, coming down on the ground, steps and
   walls and rolling over the bonnet of whatever hit them. Once still they cost nothing. Getting up starts from
   however they landed, on their back or on their front.
   people.js (the crowd) and player.js (you) start one with RAG_start and move it with RAG_step. */
const RAG_G = 11.5; // (nearer real gravity than the game's own: a limp fall at twice the speed looks like a toy's)
// hips L R, belly, shoulders L R, breastbone, head, knee and ankle L R, elbow and hand L R
const RAG_N = 15,
  RAG_R = [0.11, 0.11, 0.02, 0.085, 0.085, 0.02, 0.1, 0.055, 0.06, 0.055, 0.06, 0.045, 0.035, 0.045, 0.035],
  RAG_I = [11, 11, 7, 8, 8, 7, 5, 6, 3, 6, 3, 2.4, 1.4, 2.4, 1.4].map((m) => 1 / m),
  RAG_HAND = 0.31; // (elbow to the middle of the hand)
const RAG_floor = new Float64Array(RAG_N),
  RAG_near = [], // colliders and vehicles about the body, gathered once a step
  RAG_cars = [];
const RAG_m = new THREE.Matrix4(),
  RAG_v = new V3(),
  RAG_q1 = new THREE.Quaternion(),
  RAG_q2 = new THREE.Quaternion(),
  RAG_qp = new THREE.Quaternion(),
  RAG_qc = new THREE.Quaternion();
// working frames, each nine numbers: across (to their left), up, front
const RAG_P = new Float64Array(9),
  RAG_C = new Float64Array(9);

/* let go of someone, from the pose they are in.
   o: vx vy vz (how they are moving), how: 'hit' (knocked back off their feet), 'car', 'shot', 'blast' or 'fall';
   spin (radians a second, over backwards), at: {x, y, z, dx, dy, dz, f} (a blow or bullet at one place), limp */
function RAG_start(P, o) {
  P.root.updateMatrixWorld(true);
  const s = P.root.scale.x,
    x = new Float64Array(RAG_N * 3);
  const put = (i, M, a, b, c) => {
    RAG_v.set(a, b, c).applyMatrix4(M);
    x[i * 3] = RAG_v.x;
    x[i * 3 + 1] = RAG_v.y;
    x[i * 3 + 2] = RAG_v.z;
  };
  const lx = P.legL.g.position.x,
    sx = P.armL.g.position.x;
  const H = P.hips.matrixWorld,
    S = P.spine.matrixWorld;
  put(0, H, lx, 0, 0);
  put(1, H, -lx, 0, 0);
  put(2, H, 0, 0, 0.1);
  put(3, S, sx, RIG.shY, 0);
  put(4, S, -sx, RIG.shY, 0);
  put(5, S, 0, RIG.shY - 0.1, 0.11);
  put(6, P.headC.matrixWorld, 0, 0, 0);
  put(7, P.legL.knee.matrixWorld, 0, 0, 0);
  put(8, P.legL.knee.matrixWorld, 0, -RIG.shin, 0);
  put(9, P.legR.knee.matrixWorld, 0, 0, 0);
  put(10, P.legR.knee.matrixWorld, 0, -RIG.shin, 0);
  put(11, P.armL.elbow.matrixWorld, 0, 0, 0);
  put(12, P.armL.elbow.matrixWorld, 0, -RAG_HAND, 0);
  put(13, P.armR.elbow.matrixWorld, 0, 0, 0);
  put(14, P.armR.elbow.matrixWorld, 0, -RAG_HAND, 0);
  const R = RAG_make(x, s, lx, sx);
  R.limp = !!o.limp;
  // a skirt holds the knees together, and lets a thigh come up only so far
  if (P.skirtM) R.L.push(7, 9, 0.12 * s, 0.3 * s, 2, 7, 0.415 * s, 0.5 * s, 2, 9, 0.415 * s, 0.5 * s);
  R.h = P.root.rotation.y;
  P.rag = R;
  P.rb = null;
  // the arms, legs, back and neck ease out of the pose over the first moment
  R.from = RAG_joints(P).map((g) => g.quaternion.clone());
  RAG_shove(P, o);
  RAG_mid(R);
  return R;
}
// a body from its weights' places, for someone of scale s with hips and shoulders this far out
function RAG_make(x, s, lx, sx) {
  // what keeps the trunk's shape: pairs, and how near and far apart they may be (it bends forward, a little to the
  // sides and hardly at all backward)
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * s;
  const r = [
    [lx, 0, 0],
    [-lx, 0, 0],
    [0, 0, 0.1],
    [sx, RIG.shY, 0],
    [-sx, RIG.shY, 0],
    [0, RIG.shY - 0.1, 0.11],
  ];
  const links = [];
  for (const [i, j, lo, hi] of [
    [0, 1, 1, 1],
    [0, 2, 1, 1],
    [1, 2, 1, 1],
    [3, 4, 1, 1],
    [3, 5, 1, 1],
    [4, 5, 1, 1],
    [0, 3, 0.88, 1.01],
    [1, 4, 0.88, 1.01],
    [0, 4, 0.88, 1.01],
    [1, 3, 0.88, 1.01],
    [2, 5, 0.5, 1.12],
    [0, 5, 0.82, 1.04],
    [1, 5, 0.82, 1.04],
    [2, 3, 0.74, 1.06],
    [2, 4, 0.74, 1.06],
  ])
    links.push(i, j, d(r[i], r[j]) * lo, d(r[i], r[j]) * hi);
  for (const [i, j, l] of [
    [0, 7, RIG.thigh],
    [1, 9, RIG.thigh],
    [7, 8, RIG.shin],
    [9, 10, RIG.shin],
    [3, 11, RIG.up],
    [4, 13, RIG.up],
    [11, 12, RAG_HAND],
    [13, 14, RAG_HAND],
  ])
    links.push(i, j, l * s, l * s);
  // the legs do not go through each other
  links.push(7, 9, 0.12 * s, 9, 8, 10, 0.11 * s, 9);
  // a thigh swings up to the chest, about twenty degrees behind and fifty out to the side; knees and elbows fold
  // until the calf meets the thigh
  links.push(2, 7, 0, 0.5 * s, 2, 9, 0, 0.5 * s, 5, 7, 0.27 * s, 9, 5, 9, 0.27 * s, 9);
  // the head on its neck: about thirty-five degrees any way, a little more forward
  links.push(3, 6, 0.285 * s, 0.385 * s, 4, 6, 0.285 * s, 0.385 * s, 5, 6, 0.325 * s, 0.415 * s);
  links.push(0, 6, 0.6 * s, 0.81 * s, 1, 6, 0.6 * s, 0.81 * s);
  links.push(1, 7, 0.41 * s, 0.6 * s, 0, 9, 0.41 * s, 0.6 * s);
  links.push(0, 8, 0.32 * s, 9, 1, 10, 0.32 * s, 9, 3, 12, 0.17 * s, 9, 4, 14, 0.17 * s, 9);
  const R = {
    s,
    x,
    q: x.slice(),
    v: new Float64Array(RAG_N * 3),
    L: links,
    t: 0,
    still: 0,
    sleep: false,
    ground: false, // some of them is on the ground
    sea: false,
    hit: 0, // how hard they just landed (metres a second)
    limp: false,
    h: 0,
    px: 0,
    py: 0,
    pz: 0, // the hips
    vx: 0,
    vy: 0,
    vz: 0,
    prone: false,
    toe: [0, 0], // the way each foot points up or down, for its room above the ground
    fx: [0.2, 0.2],
    from: null,
  };
  return R;
}
// the joints that turn, in one order everywhere
function RAG_joints(P) {
  return [
    P.spine,
    P.head,
    P.legL.g,
    P.legL.knee,
    P.legR.g,
    P.legR.knee,
    P.armL.g,
    P.armL.elbow,
    P.armR.g,
    P.armR.elbow,
  ];
}
/* set a body moving (or thrown again, already down) */
function RAG_shove(P, o) {
  const R = P.rag,
    { x, v, s } = R;
  R.sleep = false;
  R.still = 0;
  const how = o.how || 'hit',
    vx = o.vx || 0,
    vy = o.vy || 0,
    vz = o.vz || 0;
  let lo = 1e9;
  for (let i = 0; i < RAG_N; i++) lo = Math.min(lo, x[i * 3 + 1]);
  RAG_mid(R);
  const l = Math.hypot(vx, vz) || 1,
    ux = vx / l,
    uz = vz / l,
    spin = o.spin || 0;
  for (let i = 0; i < RAG_N; i++) {
    const j = i * 3,
      up = clamp((x[j + 1] - lo) / (1.55 * s), 0, 1);
    // a blow or a shove takes them at the chest and the feet stay behind; anything else moves all of them
    const k = how === 'hit' ? 0.15 + 0.85 * up : how === 'car' ? 0.3 : 1;
    v[j] += vx * k + (Math.random() - 0.5) * 0.5;
    v[j + 1] += vy * (how === 'car' ? 0.25 : 1);
    v[j + 2] += vz * k + (Math.random() - 0.5) * 0.5;
    if (spin) {
      // over in the direction they are going, about the hips
      const ry = x[j + 1] - R.py,
        ra = (x[j] - R.px) * ux + (x[j + 2] - R.pz) * uz;
      v[j] += ux * ry * spin;
      v[j + 2] += uz * ry * spin;
      v[j + 1] -= ra * spin;
    }
  }
  const A = o.at;
  if (A)
    for (let i = 0; i < RAG_N; i++) {
      const j = i * 3,
        w = 1 - Math.hypot(x[j] - A.x, x[j + 1] - A.y, x[j + 2] - A.z) / 0.42;
      if (w <= 0) continue;
      v[j] += A.dx * A.f * w;
      v[j + 1] += A.dy * A.f * w * 0.5;
      v[j + 2] += A.dz * A.f * w;
    }
  if (R.t > 0) return;
  // legs with nothing holding them fold at the knee: without this they topple like a plank. Someone still awake
  // folds less, and throws their arms out for balance as they go
  RAG_frame(x, 0, 1, 2, RAG_P, true);
  const any = (k) => (Math.random() - 0.5) * k,
    fold = how === 'car' || how === 'blast' ? 0 : R.limp ? 1.1 : 0.9;
  for (const [i, side] of [
    [7, 1],
    [9, -1],
  ]) {
    const a = fold * (1 + Math.random() * 0.9),
      b = side * (0.2 + Math.random() * 0.5);
    for (let c = 0; c < 3; c++) v[i * 3 + c] += RAG_P[6 + c] * a + RAG_P[c] * b;
  }
  if (!R.limp)
    for (const [i, side] of [
      [11, 1],
      [12, 1],
      [13, -1],
      [14, -1],
    ]) {
      const k = i & 1 ? 1 : 1.7,
        a = (1.2 + any(1.6)) * k,
        b = (1.3 + any(1)) * side * k,
        c = (1.4 + any(1.4)) * k;
      for (let n = 0; n < 3; n++) v[i * 3 + n] += RAG_P[6 + n] * a + RAG_P[n] * b + RAG_P[3 + n] * c;
    }
}
function RAG_mid(R) {
  const { x, v } = R;
  R.px = (x[0] + x[3]) / 2;
  R.py = (x[1] + x[4]) / 2;
  R.pz = (x[2] + x[5]) / 2;
  R.vx = (v[0] + v[3] + v[9] + v[12]) / 4;
  R.vy = (v[1] + v[4] + v[10] + v[13]) / 4;
  R.vz = (v[2] + v[5] + v[11] + v[14]) / 4;
}
// a frame from two points across the body and a third, in front of them (or, for the chest, the hips below it)
function RAG_frame(x, a, b, c, F, front) {
  a *= 3;
  b *= 3;
  let X = x[a] - x[b],
    Y = x[a + 1] - x[b + 1],
    Z = x[a + 2] - x[b + 2],
    l = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1);
  X *= l;
  Y *= l;
  Z *= l;
  const mx = (x[a] + x[b]) / 2,
    my = (x[a + 1] + x[b + 1]) / 2,
    mz = (x[a + 2] + x[b + 2]) / 2;
  let p, q, r;
  if (front) {
    p = x[c * 3] - mx;
    q = x[c * 3 + 1] - my;
    r = x[c * 3 + 2] - mz;
  } else {
    p = mx - (x[0] + x[3]) / 2;
    q = my - (x[1] + x[4]) / 2;
    r = mz - (x[2] + x[5]) / 2;
  }
  const k = p * X + q * Y + r * Z;
  p -= k * X;
  q -= k * Y;
  r -= k * Z;
  l = 1 / (Math.sqrt(p * p + q * q + r * r) || 1);
  p *= l;
  q *= l;
  r *= l;
  F[0] = X;
  F[1] = Y;
  F[2] = Z;
  if (front) {
    F[6] = p;
    F[7] = q;
    F[8] = r;
    F[3] = q * Z - r * Y; // up = front x across
    F[4] = r * X - p * Z;
    F[5] = p * Y - q * X;
  } else {
    F[3] = p;
    F[4] = q;
    F[5] = r;
    F[6] = Y * r - Z * q; // front = across x up
    F[7] = Z * p - X * r;
    F[8] = X * q - Y * p;
  }
}
/* twist one group of weights about its own middle, and another the other way as hard: how every joint's limit
   acts. Nothing is gained by it, however long a joint stays pressed against its stop */
const RAG_ct = new Float64Array(8);
function RAG_turn(x, ga, gb, nx, ny, nz, th) {
  const n = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
  nx *= n;
  ny *= n;
  nz *= n;
  for (let g = 0; g < 2; g++) {
    const G = g ? gb : ga;
    let m = 0,
      cx = 0,
      cy = 0,
      cz = 0,
      I = 0;
    for (const i of G) {
      const w = 1 / RAG_I[i];
      m += w;
      cx += x[i * 3] * w;
      cy += x[i * 3 + 1] * w;
      cz += x[i * 3 + 2] * w;
    }
    cx /= m;
    cy /= m;
    cz /= m;
    for (const i of G) {
      const a = x[i * 3] - cx,
        b = x[i * 3 + 1] - cy,
        c = x[i * 3 + 2] - cz,
        k = a * nx + b * ny + c * nz;
      I += (a * a + b * b + c * c - k * k) / RAG_I[i];
    }
    RAG_ct[g * 4] = cx;
    RAG_ct[g * 4 + 1] = cy;
    RAG_ct[g * 4 + 2] = cz;
    RAG_ct[g * 4 + 3] = I + 1e-5;
  }
  const Ia = RAG_ct[3],
    Ib = RAG_ct[7];
  for (let g = 0; g < 2; g++) {
    const t = g ? (-th * Ia) / (Ia + Ib) : (th * Ib) / (Ia + Ib);
    for (const i of g ? gb : ga) {
      const j = i * 3,
        a = x[j] - RAG_ct[g * 4],
        b = x[j + 1] - RAG_ct[g * 4 + 1],
        c = x[j + 2] - RAG_ct[g * 4 + 2];
      x[j] += (ny * c - nz * b) * t;
      x[j + 1] += (nz * a - nx * c) * t;
      x[j + 2] += (nx * b - ny * a) * t;
    }
  }
}
// turn the bone pointing along e (group ga) towards the direction t by th at most, against group gb
function RAG_lean(x, ga, gb, ex, ey, ez, tx, ty, tz, th) {
  RAG_turn(x, ga, gb, ey * tz - ez * ty, ez * tx - ex * tz, ex * ty - ey * tx, Math.min(0.22, th));
}
// which way is forward for a limb whose upper half points along d (into RAG_f): straight ahead when it hangs, and
// carried round with it as it swings, without twisting (an arm's a little inwards)
const RAG_f = [0, 0, 0];
function RAG_front(F, dx, dy, dz, side, leg) {
  const l = dx * F[0] + dy * F[1] + dz * F[2],
    u = dx * F[3] + dy * F[4] + dz * F[5],
    f = dx * F[6] + dy * F[7] + dz * F[8];
  const k = f / Math.max(0.12, 1 - u);
  let a = -k * l - (leg ? 0 : side * 0.35),
    b = k * (1 - u),
    c = 1 - k * f;
  // square to the limb
  const e = a * l + b * u + c * f;
  a -= e * l;
  b -= e * u;
  c -= e * f;
  const n = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
  a *= n;
  b *= n;
  c *= n;
  RAG_f[0] = a * F[0] + b * F[3] + c * F[6];
  RAG_f[1] = a * F[1] + b * F[4] + c * F[7];
  RAG_f[2] = a * F[2] + b * F[5] + c * F[8];
}
/* a limb: its upper bone from joint a to b, its lower one b to c, hung from the body part `on`. A knee folds only
   backwards, and turned out or in about forty degrees with the hip; an elbow folds only forwards, and an upper arm
   goes nearly anywhere but far behind the back (how far a thigh swings: the links in RAG_make) */
const RAG_LEGL = [
    [0, 7],
    [7, 8],
  ],
  RAG_LEGR = [
    [1, 9],
    [9, 10],
  ],
  RAG_ARML = [
    [3, 11],
    [11, 12],
  ],
  RAG_ARMR = [
    [4, 13],
    [13, 14],
  ],
  RAG_HIPS = [0, 1, 2],
  RAG_CHEST = [3, 4, 5];
function RAG_limb(x, F, L, side, leg) {
  const [up, lo] = L,
    A = up[0] * 3,
    B = up[1] * 3,
    C = lo[1] * 3;
  let dx = x[B] - x[A],
    dy = x[B + 1] - x[A + 1],
    dz = x[B + 2] - x[A + 2],
    n = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1);
  dx *= n;
  dy *= n;
  dz *= n;
  if (!leg) {
    const u = dx * F[3] + dy * F[4] + dz * F[5],
      f = dx * F[6] + dy * F[7] + dz * F[8],
      l = (dx * F[0] + dy * F[1] + dz * F[2]) * side,
      b = u > 0.2 ? -0.3 : -0.6;
    if (f < b) RAG_lean(x, up, RAG_CHEST, dx, dy, dz, F[6], F[7], F[8], (b - f) * 0.7);
    if (l < -0.6)
      RAG_lean(x, up, RAG_CHEST, dx, dy, dz, F[0] * side, F[1] * side, F[2] * side, (-0.6 - l) * 0.7);
  }
  RAG_front(F, dx, dy, dz, side, leg);
  const p = RAG_f[0],
    q = RAG_f[1],
    r = RAG_f[2];
  let ex = x[C] - x[B],
    ey = x[C + 1] - x[B + 1],
    ez = x[C + 2] - x[B + 2];
  n = 1 / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1);
  ex *= n;
  ey *= n;
  ez *= n;
  const h = ex * p + ey * q + ez * r;
  if (!leg) {
    if (h < -0.06) RAG_lean(x, lo, up, ex, ey, ez, p, q, r, (-0.06 - h) * 0.7);
    return;
  }
  if (h > 0.01) RAG_lean(x, lo, up, ex, ey, ez, -p, -q, -r, (h - 0.01) * 0.7);
  const sx = q * dz - r * dy,
    sy = r * dx - p * dz,
    sz = p * dy - q * dx,
    w = ex * sx + ey * sy + ez * sz,
    m = 0.1 + 0.85 * Math.max(0, -h);
  if (w > m) RAG_lean(x, lo, RAG_HIPS, ex, ey, ez, -sx, -sy, -sz, (w - m) * 0.4);
  else if (w < -m) RAG_lean(x, lo, RAG_HIPS, ex, ey, ez, sx, sy, sz, (-m - w) * 0.4);
}
// the shoulders turn on the hips up to about forty-five degrees
function RAG_twist(x, A, B) {
  const c = A[0] * B[0] + A[1] * B[1] + A[2] * B[2];
  if (c < 0.72) RAG_lean(x, RAG_CHEST, RAG_HIPS, B[0], B[1], B[2], A[0], A[1], A[2], (0.72 - c) * 0.5);
}
// arms lie against the trunk, not in it
function RAG_trunk(x, s) {
  const ax = (x[0] + x[3]) / 2,
    ay = (x[1] + x[4]) / 2,
    az = (x[2] + x[5]) / 2,
    bx = (x[9] + x[12]) / 2 - ax,
    by = (x[10] + x[13]) / 2 - ay,
    bz = (x[11] + x[14]) / 2 - az,
    ll = bx * bx + by * by + bz * bz || 1;
  for (let i = 11; i < RAG_N; i++) {
    const j = i * 3,
      r = (i & 1 ? 0.165 : 0.15) * s;
    const t = clamp(((x[j] - ax) * bx + (x[j + 1] - ay) * by + (x[j + 2] - az) * bz) / ll, -0.25, 0.85);
    const dx = x[j] - ax - bx * t,
      dy = x[j + 1] - ay - by * t,
      dz = x[j + 2] - az - bz * t,
      d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= r || d < 1e-5) continue;
    // (and push it away as hard)
    const e = Math.max(0, t),
      wi = RAG_I[i],
      wh = RAG_I[0] * (1 - e) * 0.5,
      ws = RAG_I[3] * e * 0.5,
      k = (((r - d) / d) * 0.8) / (wi + wh * (1 - e) + ws * e);
    for (let c = 0; c < 3; c++) {
      const g = (c === 0 ? dx : c === 1 ? dy : dz) * k;
      x[j + c] += g * wi;
      x[c] -= g * wh;
      x[3 + c] -= g * wh;
      x[9 + c] -= g * ws;
      x[12 + c] -= g * ws;
    }
  }
}
/* the shape of a vehicle from the side: how high its top is at a place along it (-0.5 the tail .. 0.5 the nose),
   so someone run down goes over the bonnet and up the windscreen instead of into a box */
function RAG_carTop(v, u) {
  const H = v.def.hgt,
    b = v.def.body;
  if (v.kind === 'bike') return 0.75;
  if (b === 'van') return u > 0.4 ? H * 0.5 : u > 0.26 ? H * (0.5 + (0.4 - u) * 3.57) : H;
  if (!b) return H; // lorries, buses, the tank
  const nose = H * (H > 1.7 ? 0.58 : 0.585);
  if (u > 0.2) return nose - (u > 0.42 ? (u - 0.42) * 1.2 : 0);
  if (u > 0.02) return nose + (H - nose) * ((0.2 - u) / 0.18);
  if (b === 'pickup') return u > -0.1 ? H : H * 0.58;
  if (u > -0.24 || b === 'hatch' || b === 'suv') return H;
  return u > -0.42 ? H - (H * 0.36 * (-0.24 - u)) / 0.18 : H * 0.64;
}
// out of the ground, walls and vehicles. back: how long ago (s) the vehicles were where they are to be taken to be;
// quiet: put out without any speed coming of it (already inside when it started, or a door they fell out of)
function RAG_touch(R, back, h, quiet) {
  const { x, q, s } = R;
  for (let i = 0; i < RAG_N; i++) {
    const j = i * 3;
    let r = RAG_R[i] * s;
    // a foot pointing down stands its ankle off the ground
    if (i === 8 || i === 10) r += Math.max(0, -R.toe[i === 8 ? 0 : 1]) * 0.07 * s;
    const pen = RAG_floor[i] + r - x[j + 1];
    if (pen > 0) {
      if (quiet) q[j + 1] += pen;
      else {
        // rubbing along it: skin and cloth on paving
        const dx = x[j] - q[j],
          dz = x[j + 2] - q[j + 2],
          d = Math.sqrt(dx * dx + dz * dz),
          k = d > 1e-7 ? Math.min(1, (0.62 * pen) / d) : 0;
        x[j] -= dx * k;
        x[j + 2] -= dz * k;
        R.on++;
      }
      x[j + 1] += pen;
    }
    for (const c of RAG_near) {
      const y = x[j + 1];
      if (y - r >= c.y1 || y + r <= c.y0) continue;
      let nx = 0,
        ny = 0,
        nz = 0,
        e;
      if (c.r) {
        const dx = x[j] - c.cx,
          dz = x[j + 2] - c.cz,
          d = Math.hypot(dx, dz) || 1e-4;
        e = r + c.r - d;
        if (e <= 0) continue;
        nx = dx / d;
        nz = dz / d;
      } else {
        const a = x[j] - c.x0 + r,
          b = c.x1 + r - x[j],
          f = x[j + 2] - c.z0 + r,
          g = c.z1 + r - x[j + 2];
        e = Math.min(a, b, f, g);
        if (e <= 0) continue;
        if (e === a) nx = -1;
        else if (e === b) nx = 1;
        else if (e === f) nz = -1;
        else nz = 1;
      }
      const top = c.y1 + r - y;
      if (!c.noTop && top < e) {
        e = top;
        nx = nz = 0;
        ny = 1;
        R.on++;
      }
      x[j] += nx * e;
      x[j + 1] += ny * e;
      x[j + 2] += nz * e;
      if (quiet) {
        q[j] += nx * e;
        q[j + 1] += ny * e;
        q[j + 2] += nz * e;
      } else if (ny) {
        x[j] -= (x[j] - q[j]) * 0.12;
        x[j + 2] -= (x[j + 2] - q[j + 2]) * 0.12;
      }
    }
    for (const v of RAG_cars) {
      const f = Math.sin(v.h),
        c = Math.cos(v.h),
        dx = x[j] - (v.pos.x - v.vel.x * back),
        dz = x[j + 2] - (v.pos.z - v.vel.z * back),
        al = dx * f + dz * c,
        si = -dx * c + dz * f,
        hl = v.def.len / 2,
        hw = (v.def.wid > 3 ? 2 : v.def.wid) / 2;
      const y = x[j + 1] - (v.pos.y - (v.vel.y || 0) * back);
      if (Math.abs(al) >= hl + r || Math.abs(si) >= hw + r || y + r <= 0.27) continue;
      const u = clamp(al / v.def.len, -0.5, 0.5),
        T = RAG_carTop(v, u) + r;
      if (y >= T) continue;
      R.car = true;
      let g =
        (RAG_carTop(v, Math.min(0.5, u + 0.03)) - RAG_carTop(v, Math.max(-0.5, u - 0.03))) /
        (0.06 * v.def.len);
      if (Math.abs(g) > 2.5) g = 0; // (a step, such as a pickup's bed, is not a slope)
      const n = 1 / Math.sqrt(1 + g * g),
        top = (T - y) * n,
        fr = hl + r - al,
        re = hl + r + al,
        sd = hw + r - Math.abs(si);
      const e = Math.min(top, fr, re, sd);
      let ax = 0,
        ay = 0,
        az = 0;
      if (e === top) {
        ax = -g * n * f;
        az = -g * n * c;
        ay = n;
      } else if (e === fr) ((ax = f), (az = c));
      else if (e === re) ((ax = -f), (az = -c));
      else {
        const k = si > 0 ? 1 : -1;
        ax = -c * k;
        az = f * k;
      }
      x[j] += ax * e;
      x[j + 1] += ay * e;
      x[j + 2] += az * e;
      if (quiet) {
        q[j] += ax * e;
        q[j + 1] += ay * e;
        q[j + 2] += az * e;
      } else if (ay) {
        // smooth paint: it takes them along, but brake hard and they slide off the front
        const rx = x[j] - q[j] - v.vel.x * h,
          rz = x[j + 2] - q[j + 2] - v.vel.z * h,
          d = Math.sqrt(rx * rx + rz * rz),
          k = d > 1e-7 ? Math.min(1, (0.28 * e) / d) : 0;
        x[j] -= rx * k;
        x[j + 2] -= rz * k;
        R.on++;
      }
    }
  }
}
// how many are falling at once (this frame so far, and in the last): a crowd thrown by a blast is worked out more
// roughly than one person going down in front of you
const RAG_many = { n: 0, was: 0 };
/* one frame of falling: moves the weights, then sets the person's joints to match. Hips at R.px, R.py, R.pz */
function RAG_step(P, dt) {
  const R = P.rag;
  R.t += dt;
  R.hit = 0;
  const near = (v) =>
    v.kind !== 'plane' &&
    v.kind !== 'heli' &&
    v.kind !== 'boat' &&
    Math.abs(v.pos.x - R.px) < v.def.len / 2 + 2 + v.speed * 0.05 &&
    Math.abs(v.pos.z - R.pz) < v.def.len / 2 + 2 + v.speed * 0.05 &&
    Math.abs(v.pos.y - R.py) < 4;
  if (R.sleep) {
    // (lying still: only something driving into them moves them again)
    let hit = false;
    for (const v of VEHICLES) if (v.speed > 1 && near(v)) hit = true;
    if (!hit) return R;
    R.sleep = false;
    R.still = 0;
  }
  if (dt <= 0) return R;
  const { x, q, v, s, L } = R;
  RAG_cars.length = RAG_near.length = 0;
  for (const c of VEHICLES) if (near(c)) RAG_cars.push(c);
  for (const c of colsNear(R.px - 1.3, R.pz - 1.3, R.px + 1.3, R.pz + 1.3))
    if (c.y0 < R.py + 1.4 && c.y1 > R.py - 1.4) RAG_near.push(c);
  R.sea = isWater(R.px, R.pz) && R.py < WATER_Y + 0.6;
  for (let i = 0; i < RAG_N; i++) {
    let g = groundAt(x[i * 3], x[i * 3 + 2]);
    if (g > x[i * 3 + 1] + 0.7) g = R.sea ? WATER_Y - 3 : Math.min(g, R.py); // (under a pier, not on it)
    RAG_floor[i] = g;
  }
  RAG_many.n++;
  const rough = RAG_many.was > (MOBILE ? 2 : 6),
    loops = rough ? 4 : 7;
  const n = Math.min(5, Math.ceil(dt / (rough ? 0.017 : 0.0095))),
    h = dt / n,
    calm = 1 - Math.exp(-(R.limp ? 1.6 : 4.5) * h),
    drag = Math.exp(-(R.sea ? 2.6 : 0.25) * h),
    down = R.vy;
  for (let k = 0; k < n; k++) {
    const back = (n - 1 - k) * h;
    // the trunk's own speed: loose arms and legs settle towards it (muscle and skin, not string)
    let tx = 0,
      ty = 0,
      tz = 0;
    for (let i = 0; i < 6; i++) {
      tx += v[i * 3];
      ty += v[i * 3 + 1];
      tz += v[i * 3 + 2];
    }
    tx /= 6;
    ty /= 6;
    tz /= 6;
    if (k === 0) {
      q.set(x);
      R.on = 0;
      R.car = false;
      RAG_touch(R, back + h, h, true);
    }
    // hips with nothing holding them let the knees fall open (so nobody comes to rest with a leg balanced upright)
    RAG_frame(x, 0, 1, 2, RAG_P, true);
    for (let c = 0; c < 3; c++) {
      const a = RAG_P[c] * 2.2 * h;
      v[21 + c] += a;
      v[27 + c] -= a;
      v[c] -= a * 0.55;
      v[3 + c] += a * 0.55;
    }
    let E = 0; // what they have to spend this step: how fast they are going, and how high up
    for (let i = 0; i < RAG_N; i++) {
      const j = i * 3;
      E += (0.5 * (v[j] * v[j] + v[j + 1] * v[j + 1] + v[j + 2] * v[j + 2]) + RAG_G * x[j + 1]) / RAG_I[i];
      let g = RAG_G;
      if (R.sea) {
        // they float, the back just out of the water and the legs a little lower
        const dp = clamp((WATER_Y + 0.07 - x[j + 1]) / 0.2, 0, 1);
        g -= RAG_G * dp * (i === 6 ? 1.1 : i < 6 ? 1.45 : 1.15);
      }
      v[j] = (v[j] + (tx - v[j]) * calm) * drag;
      v[j + 1] = (v[j + 1] + (ty - v[j + 1]) * calm) * drag - g * h;
      v[j + 2] = (v[j + 2] + (tz - v[j + 2]) * calm) * drag;
      q[j] = x[j];
      q[j + 1] = x[j + 1];
      q[j + 2] = x[j + 2];
      x[j] += v[j] * h;
      x[j + 1] += v[j + 1] * h;
      x[j + 2] += v[j + 2] * h;
    }
    for (let it = 0; it < loops; it++) {
      for (let c = 0; c < L.length; c += 4) {
        const i = L[c] * 3,
          j = L[c + 1] * 3,
          dx = x[j] - x[i],
          dy = x[j + 1] - x[i + 1],
          dz = x[j + 2] - x[i + 2],
          d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
          e = d < L[c + 2] ? d - L[c + 2] : d > L[c + 3] ? d - L[c + 3] : 0;
        if (!e) continue;
        const wi = RAG_I[L[c]],
          wj = RAG_I[L[c + 1]],
          m = e / d / (wi + wj);
        x[i] += dx * m * wi;
        x[i + 1] += dy * m * wi;
        x[i + 2] += dz * m * wi;
        x[j] -= dx * m * wj;
        x[j + 1] -= dy * m * wj;
        x[j + 2] -= dz * m * wj;
      }
      RAG_frame(x, 0, 1, 2, RAG_P, true);
      RAG_frame(x, 3, 4, 0, RAG_C, false);
      RAG_twist(x, RAG_P, RAG_C);
      RAG_limb(x, RAG_P, RAG_LEGL, 1, true);
      RAG_limb(x, RAG_P, RAG_LEGR, -1, true);
      RAG_limb(x, RAG_C, RAG_ARML, 1, false);
      RAG_limb(x, RAG_C, RAG_ARMR, -1, false);
      RAG_trunk(x, s);
      RAG_touch(R, back, h, false);
    }
    let K = 0;
    for (let i = 0; i < RAG_N; i++) {
      const j = i * 3;
      let e = 0;
      for (let c = j; c < j + 3; c++) {
        v[c] = clamp((x[c] - q[c]) / h, -45, 45);
        e += v[c] * v[c];
      }
      K += (0.5 * e) / RAG_I[i];
      E -= (RAG_G * x[j + 1]) / RAG_I[i];
    }
    // joints and paving only ever take speed away: any the solving made up goes (a car or the sea may give some)
    const slow = !R.car && !R.sea && K > E ? Math.sqrt(Math.max(0, E) / K) : 1;
    let fast = 0;
    for (let j = 0; j < RAG_N * 3; j++) {
      v[j] *= slow;
      const a = Math.abs(v[j]);
      if (a > fast) fast = a;
    }
    R.fast = fast;
  }
  RAG_mid(R);
  const was = R.ground;
  R.ground = R.on > 0;
  if (R.ground && !was && down < -1.5) R.hit = -down;
  // settled: hold still, and stop costing anything
  if (R.ground && !R.sea) {
    const lim = R.t > 6 ? 0.5 : 0.16;
    R.still = R.fast < lim ? R.still + dt : 0;
    if (R.still > 0.15) for (let j = 0; j < v.length; j++) v[j] *= 0.9;
    if (R.still > 0.4) {
      R.sleep = true;
      v.fill(0);
      R.vx = R.vy = R.vz = 0;
    }
  }
  if (P.root) RAG_pose(P, R);
  return R;
}
const RAG_quat = (q, X, Y, Z) => {
  RAG_m.set(X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, 0, 0, 0, 1);
  return q.setFromRotationMatrix(RAG_m);
};
const RAG_a = [0, 0, 0],
  RAG_b = [0, 0, 0],
  RAG_c = [0, 0, 0];
/* the person's joints from the weights. at: put their root here instead of under the hips ({x, y, z, h}) */
function RAG_pose(P, R, at) {
  const { x, s } = R;
  RAG_frame(x, 0, 1, 2, RAG_P, true);
  RAG_frame(x, 3, 4, 0, RAG_C, false);
  const F = RAG_P,
    G = RAG_C;
  // which way they would face getting up: feet first off their back, head first off their front
  R.prone = F[7] + G[7] < 0;
  const hl = Math.hypot(G[3], G[5]);
  if (hl > 0.35 && R.t > 0.15) {
    const k = R.prone ? 1 : -1;
    R.h = Math.atan2(G[3] * k, G[5] * k);
  }
  const root = P.root;
  if (at) {
    root.position.set(at.x, at.y, at.z);
    root.rotation.set(0, at.h, 0);
  } else {
    root.position.set(R.px, R.py - 0.11 * s, R.pz);
    root.rotation.set(0, R.h, 0);
  }
  RAG_quat(RAG_qp, [F[0], F[1], F[2]], [F[3], F[4], F[5]], [F[6], F[7], F[8]]);
  RAG_quat(RAG_qc, [G[0], G[1], G[2]], [G[3], G[4], G[5]], [G[6], G[7], G[8]]);
  P.hips.rotation.set(0, 0, 0);
  RAG_q1.copy(root.quaternion).invert();
  P.body.quaternion.multiplyQuaternions(RAG_q1, RAG_qp);
  P.body.position.set(R.px, R.py, R.pz).sub(root.position).applyQuaternion(RAG_q1).divideScalar(s);
  P.body.position.sub(RAG_v.set(0, RIG.hipY, 0).applyQuaternion(P.body.quaternion));
  const ip = RAG_q1.copy(RAG_qp).invert();
  P.spine.quaternion.multiplyQuaternions(ip, RAG_qc);
  RAG_bend(R, P.legL, F, 0, 7, 8, 1, ip, true, 0);
  RAG_bend(R, P.legR, F, 1, 9, 10, -1, ip, true, 1);
  const ic = RAG_q1.copy(RAG_qc).invert();
  RAG_bend(R, P.armL, G, 3, 11, 12, 1, ic, false);
  RAG_bend(R, P.armR, G, 4, 13, 14, -1, ic, false);
  // the head, up its neck, its face the way the chest's front is
  const Y = RAG_b,
    X = RAG_a;
  let l = 0;
  for (let i = 0; i < 3; i++) {
    Y[i] = x[18 + i] - (x[9 + i] + x[12 + i]) / 2 - G[3 + i] * 0.12 * s;
    l += Y[i] * Y[i];
  }
  l = 1 / (Math.sqrt(l) || 1);
  for (let i = 0; i < 3; i++) Y[i] *= l;
  const k = G[0] * Y[0] + G[1] * Y[1] + G[2] * Y[2];
  for (let i = 0; i < 3; i++) X[i] = G[i] - k * Y[i];
  l = 1 / (Math.hypot(X[0], X[1], X[2]) || 1);
  for (let i = 0; i < 3; i++) X[i] *= l;
  RAG_c[0] = X[1] * Y[2] - X[2] * Y[1];
  RAG_c[1] = X[2] * Y[0] - X[0] * Y[2];
  RAG_c[2] = X[0] * Y[1] - X[1] * Y[0];
  P.head.quaternion.multiplyQuaternions(ic, RAG_quat(RAG_q2, X, Y, RAG_c));
  // out of the pose they were in, over the first tenth of a second
  if (R.from) {
    const e = clamp(R.t / 0.12, 0, 1);
    if (e >= 1) R.from = null;
    else
      RAG_joints(P).forEach((g, i) => g.quaternion.slerpQuaternions(R.from[i], RAG_q2.copy(g.quaternion), e));
  }
  P.fw = 1; // (the feet as set here, not levelled: body.js)
  P.point = 0;
  P.gw = 0;
  P.eyes.scale.y = 0.12;
  if (P.skirtM) SKT_drape(P, 0);
  const L = P.legL.g.quaternion,
    Q = P.legR.g.quaternion;
  // and lying down it falls flat, whichever side they are on
  P.skirtG.scale.z =
    (1 + Math.min(0.7, 1.8 * Math.max(Math.abs(L.x), Math.abs(Q.x))) * (1 - F[7] * F[7])) *
    (1 - 0.45 * F[7] * F[7]);
  P.skirtG.scale.x = 1 - 0.45 * F[1] * F[1];
}
// one limb's joints: the upper half turned to its direction with its hinge across the bend, and the bend
function RAG_bend(R, L, F, a, b, c, side, inv, leg, foot) {
  const { x, s } = R;
  const d = RAG_a,
    e = RAG_b;
  let l = 0,
    m = 0;
  for (let i = 0; i < 3; i++) {
    d[i] = x[b * 3 + i] - x[a * 3 + i];
    e[i] = x[c * 3 + i] - x[b * 3 + i];
    l += d[i] * d[i];
    m += e[i] * e[i];
  }
  l = 1 / (Math.sqrt(l) || 1);
  m = 1 / (Math.sqrt(m) || 1);
  let t = 0;
  for (let i = 0; i < 3; i++) {
    d[i] *= l;
    e[i] *= m;
    t += d[i] * e[i];
  }
  // forward for this limb, by the body and (once it is bent enough to tell) by the bend itself
  RAG_front(F, d[0], d[1], d[2], side, leg);
  let [p, q, r] = RAG_f,
    n;
  const sb = Math.sqrt(Math.max(0, 1 - t * t)),
    w = sstep(0.06, 0.32, sb),
    z = leg ? -1 : 1;
  if (w > 0) {
    p += (((e[0] - t * d[0]) * z) / sb - p) * w;
    q += (((e[1] - t * d[1]) * z) / sb - q) * w;
    r += (((e[2] - t * d[2]) * z) / sb - r) * w;
    n = 1 / (Math.sqrt(p * p + q * q + r * r) || 1);
    p *= n;
    q *= n;
    r *= n;
  }
  // across = front x down
  const X = [q * d[2] - r * d[1], r * d[0] - p * d[2], p * d[1] - q * d[0]];
  L.g.quaternion.multiplyQuaternions(inv, RAG_quat(RAG_q2, X, [-d[0], -d[1], -d[2]], [p, q, r]));
  const ang = Math.acos(clamp(t, -1, 1));
  (leg ? L.knee : L.elbow).rotation.set(ang * -z, 0, 0);
  if (!leg) return;
  // the foot hangs loose, toes a little down, or as far up or down as the ground leaves room for
  const fy = e[2] * X[0] - e[0] * X[2]; // (how much its front points up)
  R.toe[foot] = fy;
  const room = x[c * 3 + 1] - RAG_floor[c] - 0.045 * s;
  let best = 0.45;
  if (R.ground)
    for (const u of RAG_toes) {
      best = u;
      if (room + (fy * Math.cos(u) + e[1] * Math.sin(u)) * 0.15 * s > 0) break;
    }
  R.fx[foot] += (best - R.fx[foot]) * 0.25;
  L.foot.x = R.fx[foot];
  L.foot.y = L.foot.z = L.foot.toe = 0;
}
const RAG_toes = [0.45, 0.7, 0.2, 0.95, -0.05, -0.3, -0.5];

/* back in charge of their own body: getting up from where they lie. Gives the spot their feet will be under them
   (x, z), the way they will face (h) and whether they are on their front, and eases out of the fall into whatever
   pose comes next (RAG_ease before and after it is set) */
function RAG_rise(P) {
  const R = P.rag,
    s = R.s;
  RAG_pose(P, R);
  // feet first off their back (the hips behind the feet), or the feet behind the hips off their front
  const k = (R.prone ? -1 : 1) * RIG.hipY * s * 0.95;
  const o = { x: R.px + Math.sin(R.h) * k, y: 0, z: R.pz + Math.cos(R.h) * k, h: R.h, prone: R.prone };
  const g = groundAt(R.px, R.pz, R.py + 0.2);
  RAG_v.set(o.x, 0, o.z);
  collideCircle(RAG_v, 0.3, g, 1.7);
  o.x = RAG_v.x;
  o.z = RAG_v.z;
  o.y = groundAt(o.x, o.z, g + 0.5);
  RAG_pose(P, R, o);
  const J = [P.body, ...RAG_joints(P)];
  P.rb = {
    t: 0,
    J,
    q: J.map((j) => j.quaternion.clone()),
    p: P.body.position.clone(),
    own: J.map(() => new THREE.Euler()),
    op: new V3(),
  };
  P.rag = null;
  P.skirtG.scale.x = 1;
  RAG_ease(P, 0);
  return o;
}
// call with no time before the pose code runs (its own angles go back in), and with the frame's time after it
function RAG_ease(P, dt) {
  const B = P.rb;
  if (!B) return;
  if (dt === 0) {
    B.J.forEach((j, i) => j.rotation.copy(B.own[i]));
    P.body.position.copy(B.op);
    return;
  }
  B.t += dt;
  const k = sstep(0, 1, B.t / 0.38);
  if (k >= 1) {
    P.rb = null;
    return;
  }
  B.J.forEach((j, i) => {
    B.own[i].copy(j.rotation);
    j.quaternion.slerpQuaternions(B.q[i], RAG_q2.copy(j.quaternion), k);
  });
  B.op.copy(P.body.position);
  P.body.position.lerpVectors(B.p, B.op, k);
}
// up on their feet at once (put somewhere else, or into a seat)
function RAG_clear(P) {
  if (!P.rag && !P.rb) return;
  P.rag = P.rb = null;
  P.skirtG.scale.x = 1;
  for (const j of [P.body, P.hips, ...RAG_joints(P)]) j.rotation.set(0, 0, 0);
  P.body.position.set(0, 0, 0);
  P.fw = 0;
}

/* getting up, u 0..1. Off the back: sit up, pull the feet in, push up. Off the front: hands under the shoulders,
   push up on to hands and knees, then the hips back over the feet and up. Returns the head's nod */
const RAG_upT = (prone) => (prone ? 1.6 : 1.3); // (seconds)
function RAG_getup(P, u, prone) {
  const AL = P.armL,
    AR = P.armR;
  const arms = (x, z, e) => {
    AL.g.rotation.set(x, 0, z);
    AR.g.rotation.set(x, 0, -z);
    AL.elbow.rotation.x = AR.elbow.rotation.x = e;
  };
  if (!prone) {
    // sit up from lying flat (hips stay put), then pull the feet in and push up to standing
    if (u < 0.45) {
      const a = sstep(0, 1, u / 0.45),
        tilt = (-Math.PI / 2) * (1 - a);
      P.body.rotation.x = tilt;
      P.body.position.y = 0.12 - RIG.hipY * Math.cos(tilt);
      P.body.position.z = -RIG.hipY - RIG.hipY * Math.sin(tilt);
      P.legL.g.rotation.x = P.legR.g.rotation.x = -Math.PI / 2 - tilt;
      P.legL.knee.rotation.x = P.legR.knee.rotation.x = 0.12;
      arms(0.55 * a, 0.35, -0.15);
      P.spine.rotation.x = 0.15 * a;
      return 0.25 * (1 - a);
    }
    const b = sstep(0, 1, (u - 0.45) / 0.55);
    P.body.rotation.x = 0;
    // hips swing forward over the feet first, then rise
    const hz = -RIG.hipY * (1 - sstep(0, 0.55, b)),
      hy = 0.12 + (RIG.hipY - 0.12) * sstep(0.25, 1, b);
    TR_legIK(P, hy, hz, 1);
    const m = Math.sin(Math.PI * b);
    arms(0.55 * (1 - b) - 0.7 * m, 0.25, -0.15);
    P.spine.rotation.x = 0.15 + 0.45 * m - 0.15 * b;
    return 0.2 * m;
  }
  const a = sstep(0, 0.42, u), // up on to hands and knees
    b = sstep(0.42, 1, u); // and on to the feet
  const hz = lerp(lerp(RIG.hipY * 0.95, 0.47, a), 0, sstep(0, 0.62, b)),
    hy = lerp(lerp(0.12, 0.5, a), RIG.hipY, sstep(0.18, 1, b));
  TR_legIK(P, hy, hz, 1); // (thighs and knees for a level pelvis; then the pelvis tips, and they with it)
  const tip = lerp(lerp(Math.PI / 2, 1.15, a), 0, sstep(0.05, 0.9, b)),
    back = lerp(0.3, 0, b) * a + 0.25 * Math.sin(Math.PI * b);
  P.body.rotation.x = tip;
  P.body.position.y = hy - RIG.hipY * Math.cos(tip);
  P.body.position.z = hz - RIG.hipY * Math.sin(tip);
  P.legL.g.rotation.x -= tip;
  P.legR.g.rotation.x -= tip;
  P.spine.rotation.x = back;
  // the arms straight down to the ground while they carry the weight, bent beside the chest at first
  const press = 1 - sstep(0.1, 0.45, b);
  arms(-(tip + back) * press - 0.35 * Math.sin(Math.PI * b) * (1 - press) + 0.5 * (1 - a), 0.12 + 0.5 * (1 - a), -2 * (1 - a) - 0.15); // prettier-ignore
  return -0.5 * (1 - b) + 0.1 * Math.sin(Math.PI * b);
}
