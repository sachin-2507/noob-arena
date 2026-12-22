// The shape of a thoroughbred, made once and shared by every horse. The animal is a solid: sections of the trunk,
// neck and head, and the muscles, joints and tendons laid over them, all melted together, with the skin drawn round
// the outside. So there are no seams at the shoulder or the thigh, however the legs move. Saddle, girth and bridle
// are pressed onto that same skin.
//
// Everything is in the horse's own frame, standing: x = its left, y = up from the ground, z = forward, in metres.

const PI = Math.PI;
const { LOW, C } = REAL;
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------------- the skeleton ---------------- */
/** name, parent, where the joint is. Front leg: shoulder blade and arm, forearm, cannon, pastern, hoof; hind leg:
 *  thigh, gaskin, cannon, pastern, hoof. */
const LEFT = {
  front: [
    [0.1, 1.45, 0.45],
    [0.158, 0.985, 0.465],
    [0.15, 0.56, 0.5],
    [0.148, 0.228, 0.482],
    [0.148, 0.1, 0.552],
  ],
  hind: [
    [0.11, 1.36, -0.6],
    [0.18, 1.02, -0.44],
    [0.138, 0.61, -0.8],
    [0.136, 0.238, -0.757],
    [0.136, 0.105, -0.686],
  ],
};
const flip = ([x, y, z]) => [-x, y, z];
export const BONES = [
  ['barrel', -1, [0, 1.3, 0]],
  ['croup', 0, [0, 1.42, -0.32]],
  ['neck1', 0, [0, 1.32, 0.55]],
  ['neck2', 2, [0, 1.6, 0.8]],
  ['head', 3, [0, 1.94, 1.08]],
  ['jaw', 4, [0, 1.8, 1.12]],
  ['earL', 4, [0.055, 1.985, 1.08]],
  ['earR', 4, [-0.055, 1.985, 1.08]],
  ...LEFT.front.map((p, i) => [`FL${i}`, i ? 7 + i : 0, p]),
  ...LEFT.front.map((p, i) => [`FR${i}`, i ? 12 + i : 0, flip(p)]),
  ...LEFT.hind.map((p, i) => [`HL${i}`, i ? 17 + i : 1, p]),
  ...LEFT.hind.map((p, i) => [`HR${i}`, i ? 22 + i : 1, flip(p)]),
];
export const FL = 8;
export const FR = 13;
export const HL = 18;
export const HR = 23;
/** The bone on the other side. */
const other = (b) =>
  b === 6
    ? 7
    : b === 7
      ? 6
      : b >= 8 && b < 13
        ? b + 5
        : b >= 13 && b < 18
          ? b - 5
          : b >= 18 && b < 23
            ? b + 5
            : b >= 23
              ? b - 5
              : b;

/* ---------------- solids ---------------- */
/** Sections [s, top, bottom, half width] along a line, smoothly joined, looked up fast. */
function sections(list, n = 160) {
  const [a, z] = [list[0][0], list[list.length - 1][0]];
  const t = new Float32Array((n + 1) * 3);
  // (monotone cubic: no overshoot between two sections)
  const slope = (i, c) => {
    const d = (j) => (list[j + 1][c] - list[j][c]) / (list[j + 1][0] - list[j][0]);
    if (i === 0) return d(0);
    if (i === list.length - 1) return d(i - 1);
    const [p, q] = [d(i - 1), d(i)];
    return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
  };
  let i = 0;
  for (let k = 0; k <= n; k++) {
    const s = a + ((z - a) * k) / n;
    while (i < list.length - 2 && s > list[i + 1][0]) i++;
    const h = list[i + 1][0] - list[i][0];
    const u = (s - list[i][0]) / h;
    for (let c = 1; c < 4; c++) {
      const [p, q, m, o] = [list[i][c], list[i + 1][c], slope(i, c) * h, slope(i + 1, c) * h];
      const [u2, u3] = [u * u, u * u * u];
      t[k * 3 + c - 1] =
        (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * q + (u3 - u2) * o;
    }
  }
  return { a, z, n, t };
}
/** How far (x, v) is outside the section at s; mid: where it is widest, up from the bottom; nu, nl: how square it is
 *  above and below that. */
function inSection(S, s, x, v, mid, nu, nl) {
  const k = ((s - S.a) / (S.z - S.a)) * S.n;
  const c = Math.min(S.n - 0.001, Math.max(0, k));
  const i = Math.floor(c);
  const f = c - i;
  const t = S.t;
  const top = mix(t[i * 3], t[i * 3 + 3], f);
  const bot = mix(t[i * 3 + 1], t[i * 3 + 4], f);
  const hw = mix(t[i * 3 + 2], t[i * 3 + 5], f);
  const cy = bot + (top - bot) * mid;
  const up = v > cy;
  const hh = up ? top - cy : cy - bot;
  const n = up ? nu : nl;
  const a = x / hw;
  const b = Math.abs(v - cy) / hh;
  const q = (a ** n + b ** n) ** (1 / n);
  let d;
  if (q < 0.05) d = -Math.min(hw, hh);
  else {
    const ga = (a / q) ** (n - 1) / hw;
    const gb = (b / q) ** (n - 1) / hh;
    d = Math.max(-Math.min(hw, hh), (q - 1) / Math.sqrt(ga * ga + gb * gb));
  }
  const over = Math.max(S.a - s, s - S.z);
  return over > 0 ? (d > 0 ? Math.hypot(d, over) : Math.max(d, over)) : d;
}
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);
/** A bone with flesh on it: from a (radius r) to c (radius q). */
const rod = (x, y, z, p) => {
  const [ax, ay, az, r, bx, by, bz, q] = p;
  const [vx, vy, vz] = [bx - ax, by - ay, bz - az];
  const t = Math.min(
    1,
    Math.max(0, ((x - ax) * vx + (y - ay) * vy + (z - az) * vz) / (vx * vx + vy * vy + vz * vz)),
  );
  return (
    Math.sqrt((x - ax - vx * t) ** 2 + (y - ay - vy * t) ** 2 + (z - az - vz * t) ** 2) - (r + (q - r) * t)
  );
};
/** An egg: centre, half sizes, turned about x. */
const egg = (x, y, z, p) => {
  const [cx, cy, cz, rx, ry, rz, sn, cs] = p;
  const dx = x - cx;
  const y1 = y - cy;
  const z1 = z - cz;
  const dy = y1 * cs + z1 * sn;
  const dz = z1 * cs - y1 * sn;
  const k = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2);
  if (k < 1e-4) return -Math.min(rx, ry, rz);
  const g = Math.sqrt((dx / (rx * rx)) ** 2 + (dy / (ry * ry)) ** 2 + (dz / (rz * rz)) ** 2);
  return (k * (k - 1)) / g;
};
const E = (cx, cy, cz, rx, ry, rz, turn = 0) => [cx, cy, cz, rx, ry, rz, Math.sin(turn), Math.cos(turn)];

/* ---------------- the horse ---------------- */
// the trunk from the buttocks to the breast: [z, back, underline, half width]
const TRUNK = sections([
  [-0.9, 1.415, 1.32, 0.04],
  [-0.87, 1.47, 1.22, 0.095],
  [-0.8, 1.53, 1.12, 0.165],
  [-0.68, 1.585, 1.05, 0.215],
  [-0.54, 1.612, 1.03, 0.238],
  [-0.4, 1.612, 1.035, 0.236],
  [-0.24, 1.578, 1.0, 0.245],
  [-0.06, 1.545, 0.95, 0.276],
  [0.1, 1.54, 0.912, 0.288],
  [0.24, 1.565, 0.886, 0.272],
  [0.36, 1.615, 0.88, 0.236],
  [0.45, 1.635, 0.893, 0.21],
  [0.55, 1.6, 0.935, 0.19],
  [0.65, 1.51, 0.99, 0.172],
  [0.73, 1.38, 1.05, 0.142],
  [0.78, 1.28, 1.12, 0.09],
]);
// the neck along its own line, from inside the breast to the poll: [along, crest, throat, half width]
const NECK0 = [1.28, 0.5];
const NECKU = [0.752, 0.659]; // (y, z) along it; the crest is towards (0.659, -0.752)
const NECK = sections([
  [-0.12, 0.33, -0.3, 0.17],
  [0, 0.3, -0.285, 0.168],
  [0.15, 0.247, -0.24, 0.142],
  [0.3, 0.202, -0.195, 0.114],
  [0.45, 0.17, -0.156, 0.092],
  [0.6, 0.147, -0.127, 0.078],
  [0.75, 0.125, -0.112, 0.071],
  [0.87, 0.092, -0.1, 0.064],
  [0.93, 0.05, -0.06, 0.045],
]);
// the head along its own line, from the poll to the lips: [along, face, jaw, half width]
export const POLL = [1.95, 1.09];
export const HEADU = [-0.735, 0.678]; // (y, z) along it; the forehead faces (0.678, 0.735)
const HEAD = sections([
  [-0.07, 0.03, -0.05, 0.04],
  [-0.02, 0.066, -0.09, 0.066],
  [0.06, 0.09, -0.13, 0.082],
  [0.14, 0.097, -0.168, 0.092],
  [0.21, 0.09, -0.168, 0.09],
  [0.28, 0.078, -0.138, 0.076],
  [0.36, 0.066, -0.102, 0.06],
  [0.44, 0.06, -0.083, 0.051],
  [0.51, 0.058, -0.078, 0.051],
  [0.57, 0.053, -0.078, 0.052],
  [0.61, 0.038, -0.07, 0.045],
  [0.64, 0.012, -0.05, 0.03],
]);
/** A point of the head's frame [side, up from its line, along] in the horse's. */
export const onHead = ([x, v, s]) => [
  x,
  POLL[0] + HEADU[0] * s + HEADU[1] * v,
  POLL[1] + HEADU[1] * s - HEADU[0] * v,
];
const inHead = (y, z) => [
  (y - POLL[0]) * HEADU[1] - (z - POLL[1]) * HEADU[0], // up from the line
  (y - POLL[0]) * HEADU[0] + (z - POLL[1]) * HEADU[1], // along
];
const H = (x, v, s, ...r) => [...onHead([x, v, s]), ...r];
const headRod = (a, ra, b, rb) => [...H(...a), ra, ...H(...b), rb];
const HEADTURN = Math.atan2(-HEADU[0], HEADU[1]); // turns z onto the head's line

// flesh: [kind, shape, how softly it joins, bones [bone, share, …], where it counts]
const [B, CR, N1, N2, HD, JW] = [0, 1, 2, 3, 4, 5];
const BODY = [
  // shoulder: the blade, the big muscle behind the arm, the point of the shoulder
  ['rod', [0.082, 1.5, 0.4, 0.062, 0.128, 1.19, 0.63, 0.088], 0.09, [FL, 0.6, B, 0.4]],
  ['rod', [0.135, 1.27, 0.4, 0.092, 0.158, 1.03, 0.445, 0.07], 0.07, [FL, 0.75, B, 0.25]],
  ['egg', E(0.118, 1.14, 0.665, 0.072, 0.105, 0.07), 0.05, [FL, 0.6, B, 0.4]],
  ['egg', E(0.066, 1.06, 0.69, 0.072, 0.105, 0.085), 0.05, [B, 0.8, FL, 0.2]],
  ['egg', E(0.06, 0.985, 0.56, 0.075, 0.085, 0.13), 0.06, [B, 0.7, FL, 0.3]],
  // hip, thigh, the two cords down the back of it, the stifle
  ['egg', E(0.135, 1.42, -0.56, 0.12, 0.175, 0.25, -0.15), 0.09, [CR, 0.75, HL, 0.25]],
  ['rod', [0.125, 1.33, -0.62, 0.142, 0.158, 1.06, -0.52, 0.112], 0.08, [HL, 0.75, CR, 0.25]],
  ['rod', [0.088, 1.37, -0.785, 0.082, 0.128, 1.0, -0.752, 0.068], 0.08, [HL, 0.7, CR, 0.3]],
  ['rod', [0.135, 1.06, -0.66, 0.098, 0.145, 0.84, -0.715, 0.05], 0.07, [HL, 0.5, HL + 1, 0.5]],
  ['rod', [0.155, 1.24, -0.45, 0.1, 0.172, 1.04, -0.45, 0.07], 0.09, [HL, 0.85, CR, 0.15]],
  ['egg', E(0.172, 1.005, -0.435, 0.048, 0.06, 0.05), 0.06, [HL, 0.5, HL + 1, 0.5]], // the point of the hip, the tail's root
  ['egg', E(0.165, 1.465, -0.4, 0.055, 0.045, 0.06), 0.09, [CR, 1]],
  ['rod', [0, 1.49, -0.8, 0.05, 0, 1.455, -0.9, 0.026], 0.06, [CR, 1]],
];
const FORE = [
  ['rod', [0.158, 0.995, 0.47, 0.073, 0.151, 0.73, 0.492, 0.049], 0.05, [FL + 1, 1]],
  ['egg', E(0.158, 0.9, 0.515, 0.05, 0.13, 0.042), 0.04, [FL + 1, 1]],
  ['egg', E(0.152, 0.975, 0.4, 0.038, 0.055, 0.045), 0.05, [FL + 1, 0.7, FL, 0.3]],
  ['rod', [0.151, 0.73, 0.492, 0.047, 0.15, 0.62, 0.498, 0.041], 0.03, [FL + 1, 1]],
  // the knee: a square box of small bones, a knob behind
  ['egg', E(0.15, 0.565, 0.507, 0.052, 0.072, 0.05), 0.03, [FL + 1, 0.5, FL + 2, 0.5]],
  ['egg', E(0.15, 0.592, 0.455, 0.024, 0.036, 0.026), 0.03, [FL + 1, 0.7, FL + 2, 0.3]],
  ['rod', [0.15, 0.53, 0.505, 0.036, 0.148, 0.285, 0.494, 0.028], 0.03, [FL + 2, 1]],
  ['rod', [0.15, 0.52, 0.464, 0.021, 0.148, 0.27, 0.45, 0.023], 0.022, [FL + 2, 1]],
  ['egg', E(0.148, 0.228, 0.478, 0.038, 0.044, 0.046), 0.03, [FL + 2, 0.5, FL + 3, 0.5]],
  ['egg', E(0.148, 0.205, 0.444, 0.024, 0.026, 0.024), 0.03, [FL + 2, 0.4, FL + 3, 0.6]],
  ['rod', [0.148, 0.205, 0.49, 0.032, 0.148, 0.115, 0.545, 0.036], 0.03, [FL + 3, 1]],
  ['egg', E(0.148, 0.092, 0.545, 0.05, 0.026, 0.056, -0.32), 0.02, [FL + 4, 1]],
];
const HIND = [
  ['rod', [0.172, 1.0, -0.475, 0.09, 0.152, 0.79, -0.635, 0.06], 0.06, [HL + 1, 1]],
  ['rod', [0.152, 0.79, -0.635, 0.056, 0.139, 0.665, -0.755, 0.037], 0.03, [HL + 1, 1]],
  ['rod', [0.145, 0.88, -0.735, 0.034, 0.137, 0.68, -0.868, 0.021], 0.045, [HL + 1, 1]],
  ['rod', [0.146, 0.85, -0.69, 0.034, 0.138, 0.68, -0.81, 0.02], 0.05, [HL + 1, 1]], // the hock and its point
  ['egg', E(0.138, 0.602, -0.795, 0.043, 0.078, 0.05, 0.12), 0.03, [HL + 1, 0.4, HL + 2, 0.6]],
  ['rod', [0.137, 0.67, -0.862, 0.026, 0.137, 0.585, -0.835, 0.024], 0.025, [HL + 2, 1]],
  ['rod', [0.137, 0.55, -0.79, 0.034, 0.136, 0.29, -0.762, 0.029], 0.03, [HL + 2, 1]],
  ['rod', [0.137, 0.56, -0.836, 0.021, 0.136, 0.28, -0.805, 0.023], 0.022, [HL + 2, 1]],
  ['egg', E(0.136, 0.238, -0.762, 0.038, 0.044, 0.047), 0.03, [HL + 2, 0.5, HL + 3, 0.5]],
  ['egg', E(0.136, 0.215, -0.797, 0.024, 0.026, 0.024), 0.03, [HL + 2, 0.4, HL + 3, 0.6]],
  ['rod', [0.136, 0.215, -0.75, 0.032, 0.136, 0.12, -0.695, 0.036], 0.03, [HL + 3, 1]],
  ['egg', E(0.136, 0.097, -0.695, 0.049, 0.026, 0.054, -0.3), 0.02, [HL + 4, 1]],
];
const SKULL = [
  // brow over the eye, the big jaw muscle, the ridge along the cheek, nostril rims, lips and chin
  [
    'egg',
    [...H(0.07, 0.052, 0.13), 0.034, 0.03, 0.05, Math.sin(HEADTURN), Math.cos(HEADTURN)],
    0.03,
    [HD, 1],
  ],
  [
    'egg',
    [...H(0.06, -0.075, 0.17), 0.038, 0.08, 0.085, Math.sin(HEADTURN), Math.cos(HEADTURN)],
    0.04,
    [HD, 1],
  ],
  ['rod', headRod([0.082, 0.004, 0.19], 0.014, [0.054, 0.0, 0.34], 0.008), 0.03, [HD, 1]],
  [
    'egg',
    [...H(0.042, 0.018, 0.545), 0.021, 0.034, 0.034, Math.sin(HEADTURN), Math.cos(HEADTURN)],
    0.022,
    [HD, 1],
  ],
  [
    'egg',
    [...H(0, -0.034, 0.605), 0.046, 0.03, 0.036, Math.sin(HEADTURN), Math.cos(HEADTURN)],
    0.03,
    [HD, 1],
  ],
  [
    'egg',
    [...H(0, -0.07, 0.568), 0.037, 0.024, 0.038, Math.sin(HEADTURN), Math.cos(HEADTURN)],
    0.022,
    [JW, 1],
  ],
];
// what is hollow: nostril, the line of the mouth, over the eye, the eye's socket
const HOLLOW = [
  [
    'egg',
    [...H(0.056, 0.02, 0.556), 0.017, 0.022, 0.0125, Math.sin(HEADTURN + 0.5), Math.cos(HEADTURN + 0.5)],
    0.01,
  ],
  ['rod', headRod([0.061, -0.034, 0.47], 0.0035, [0.05, -0.052, 0.6], 0.006), 0.012],
  ['egg', [...H(0.086, 0.085, 0.09), 0.02, 0.018, 0.026, Math.sin(HEADTURN), Math.cos(HEADTURN)], 0.03],
  ['egg', [...H(0.102, 0.03, 0.146), 0.024, 0.017, 0.024, Math.sin(HEADTURN), Math.cos(HEADTURN)], 0.012],
];
export const EYE = onHead([0.079, 0.03, 0.146]);

const each = { rod, egg };
/** How far outside the horse a point is (its left half; the right is the same). */
function solid(X, y, z, sum) {
  const x = Math.abs(X);
  let d = inSection(TRUNK, z, x, y, 0.45, 1.9, 2.3);
  let nk = 1;
  // the neck
  const ny = y - NECK0[0];
  const nz = z - NECK0[1];
  const along = ny * NECKU[0] + nz * NECKU[1];
  let neckD = 9;
  if (along > -0.25) {
    neckD = inSection(NECK, along, x, ny * NECKU[1] - nz * NECKU[0], 0.47, 1.75, 2.1);
    // the groove the windpipe leaves along its side
    if (along > 0 && along < 0.8) {
      const g = Math.hypot(x - 0.095 + along * 0.05, ny * NECKU[1] - nz * NECKU[0] + 0.135 - along * 0.09);
      neckD += 0.007 * Math.exp(-((g / 0.022) ** 2)) * step(0, 0.15, along) * step(0.8, 0.6, along);
    }
  }
  if (sum) sum(d, z > -0.2 ? [B, 1] : [B, step(-0.46, -0.2, z), CR, 1 - step(-0.46, -0.2, z)], 1);
  if (neckD < 0.4) {
    if (sum) {
      const t = step(0.18, 0.55, along);
      const h = step(0.74, 0.9, along);
      const b = step(0.2, -0.02, along);
      sum(neckD, [B, b, N1, (1 - t) * (1 - b), N2, t * (1 - h), HD, h], 1);
    }
    d = smin(d, neckD, 0.1);
  }
  const lay = (list, from) => {
    for (const [kind, p, k, bones] of list) {
      const e = each[kind](x, y, z, p);
      if (sum) sum(e, bones, from);
      if (e < d + k) d = smin(d, e, k);
    }
  };
  if (z < 1 && y < 1.75) lay(BODY, 1);
  if (y < 1.2) lay(z > 0 ? FORE : HIND, 2);
  if (y > 1.25 && z > 0.8) {
    const [v, s] = inHead(y, z);
    if (s > -0.2) {
      const h = inSection(HEAD, s, x, v, 0.52, 2.5, 1.9);
      if (sum) {
        const j = step(-0.045, -0.075, v) * step(0.42, 0.5, s);
        sum(h, [HD, 1 - j, JW, j], 1);
      }
      d = smin(d, h, 0.05);
      if (s > 0) lay(SKULL, 1);
      if (s > 0.03) for (const [kind, p, k] of HOLLOW) d = smax(d, -each[kind](x, y, z, p), k);
    }
  }
  return d * nk;
}
const _n = [0, 0, 0];
/** Which way the skin faces at a point. */
function facing(x, y, z, f = solid, e = 0.0025) {
  const a = f(x + e, y, z) - f(x - e, y, z);
  const b = f(x, y + e, z) - f(x, y - e, z);
  const c = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.hypot(a, b, c) || 1;
  _n[0] = a / l;
  _n[1] = b / l;
  _n[2] = c / l;
  return _n;
}
/** The nearest point of the skin, held `off` away from it, and which way it faces there. */
function press(p, off = 0, turns = 6) {
  let [x, y, z] = p;
  for (let i = 0; i < turns; i++) {
    const d = solid(x, y, z) - off;
    const n = facing(x, y, z);
    x -= n[0] * d;
    y -= n[1] * d;
    z -= n[2] * d;
  }
  const n = facing(x, y, z);
  return [x, y, z, n[0], n[1], n[2]];
}
const _w = new Float32Array(BONES.length);
/** The four bones a point of the skin goes with, and how much with each. */
function follows(x, y, z, out) {
  _w.fill(0);
  let near = 9;
  const got = [];
  solid(x, y, z, (d, bones, part) => {
    if (d < near) near = d;
    got.push([d, bones, part]);
  });
  for (const [d, bones, part] of got) {
    const s = part === 1 ? 0.034 : 0.014;
    const k = Math.exp(-Math.max(0, d - near) / s);
    if (k > 0.004) for (let i = 0; i < bones.length; i += 2) _w[bones[i]] += bones[i + 1] * k;
  }
  const best = [];
  for (let b = 0; b < _w.length; b++) if (_w[b] > 0.001) best.push([_w[b], x < 0 ? other(b) : b]);
  best.sort((a, b) => b[0] - a[0]);
  best.length = Math.min(4, best.length);
  const t = best.reduce((l, q) => l + q[0], 0) || 1;
  for (let i = 0; i < 4; i++) {
    out.i[i] = best[i] ? best[i][1] : 0;
    out.w[i] = best[i] ? best[i][0] / t : 0;
  }
  return out;
}

/* ---------------- skin drawn round a solid ---------------- */
/**
 * The surface of f in a box, in cells of size c: one point in every cell the surface passes through, joined up, then
 * moved exactly onto it. even: f is the same left and right, and the box is centred on x = 0.
 */
function skin(f, [x0, y0, z0], [x1, y1, z1], c, even) {
  const nx = even ? 2 * Math.ceil(x1 / c) + 1 : Math.ceil((x1 - x0) / c) + 1;
  if (even) x0 = -((nx - 1) / 2) * c;
  const ny = Math.ceil((y1 - y0) / c) + 1;
  const nz = Math.ceil((z1 - z0) / c) + 1;
  const F = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const half = even ? (nx - 1) / 2 : 0;
  // blocks of 4 x 4 x 4 points: one look at the middle says whether the surface can be anywhere near
  const Q = 4;
  const far = 1.5 * Math.sqrt(3) * c * 1.35;
  for (let k0 = 0; k0 < nz; k0 += Q)
    for (let j0 = 0; j0 < ny; j0 += Q)
      for (let i0 = half; i0 < nx; i0 += Q) {
        const d = f(x0 + (i0 + 1.5) * c, y0 + (j0 + 1.5) * c, z0 + (k0 + 1.5) * c);
        const skip = Math.abs(d) > far;
        for (let k = k0; k < Math.min(nz, k0 + Q); k++)
          for (let j = j0; j < Math.min(ny, j0 + Q); j++)
            for (let i = i0; i < Math.min(nx, i0 + Q); i++)
              F[at(i, j, k)] = skip ? d : f(x0 + i * c, y0 + j * c, z0 + k * c);
      }
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = half; i < nx - 1; i++) {
        let m = 0;
        for (let q = 0; q < 8; q++) if (F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))] < 0) m++;
        if (!m || m === 8) continue;
        let [sx, sy, sz, n] = [0, 0, 0, 0];
        for (let q = 0; q < 8; q++)
          for (let o = 1; o < 8; o <<= 1) {
            if (q & o) continue;
            const a = F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
            const r = q | o;
            const b = F[at(i + (r & 1), j + ((r >> 1) & 1), k + (r >> 2))];
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            sx += i + (q & 1) + (o === 1 ? t : 0);
            sy += j + ((q >> 1) & 1) + (o === 2 ? t : 0);
            sz += k + (q >> 2) + (o === 4 ? t : 0);
            n++;
          }
        id[at(i, j, k)] = pos.length / 3;
        pos.push(x0 + (sx / n) * c, y0 + (sy / n) * c, z0 + (sz / n) * c);
      }
  // onto the surface itself, and which way it faces there (four looks round the point are enough for both)
  const nor = [];
  const g = [0, 0, 0, 0];
  const four = (x, y, z, e) => {
    const a = f(x + e, y - e, z - e);
    const b = f(x - e, y - e, z + e);
    const d = f(x - e, y + e, z - e);
    const h = f(x + e, y + e, z + e);
    g[0] = a - b - d + h;
    g[1] = d + h - a - b;
    g[2] = b + h - a - d;
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    g[0] /= l;
    g[1] /= l;
    g[2] /= l;
    g[3] = (a + b + d + h) / 4;
  };
  for (let v = 0; v < pos.length; v += 3) {
    four(pos[v], pos[v + 1], pos[v + 2], 0.002);
    const d = Math.max(-c, Math.min(c, g[3]));
    pos[v] -= g[0] * d;
    pos[v + 1] -= g[1] * d;
    pos[v + 2] -= g[2] * d;
    four(pos[v], pos[v + 1], pos[v + 2], 0.0035);
    nor.push(g[0], g[1], g[2]);
  }
  if (even) {
    // the other half is the same, seen in a mirror
    const n = pos.length / 3;
    for (let v = 0; v < n; v++) {
      pos.push(-pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      nor.push(-nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
    }
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < half; i++) {
          F[at(i, j, k)] = F[at(nx - 1 - i, j, k)];
          const m = id[at(nx - 2 - i, j, k)];
          if (m >= 0) id[at(i, j, k)] = m + n;
        }
  }
  const idx = [];
  const quad = (a, b, d, e, turn) => {
    if (a < 0 || b < 0 || d < 0 || e < 0) return;
    if (turn) idx.push(a, d, b, a, e, d);
    else idx.push(a, b, d, a, d, e);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = F[at(i, j, k)] < 0;
        if (a !== F[at(i + 1, j, k)] < 0)
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
        if (a !== F[at(i, j + 1, k)] < 0)
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
        if (a !== F[at(i, j, k + 1)] < 0)
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
      }
  return { pos, nor, idx, half: even ? pos.length / 6 : 0 };
}

/* ---------------- one shape out of all the parts ---------------- */
// what a part is made of, told to the shader: how rough, how much of a metal, and what is drawn on it up close
export const KIND = { coat: 0, skin: 1, hoof: 2, eye: 3, leather: 4, metal: 5, cloth: 6, fleece: 7 };
class Shape {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.idx = [];
    this.si = [];
    this.sw = [];
    this.kind = [];
    this.col = [];
    this.tag = []; // the coat is painted later, for each colour of horse: only the skin's own points have a tag
  }
  get n() {
    return this.pos.length / 3;
  }
  /** bones: an [index, share, …] list for all of it, or null: whatever the skin there goes with. */
  add(
    { pos, nor, idx, half = 0 },
    { kind = 0, color = null, bones = null, tag = 0, keep = null, mirror = false },
  ) {
    const base = this.n;
    const n = pos.length / 3;
    const out = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
    const use = new Uint8Array(n);
    const map = new Int32Array(n).fill(-1);
    const tris = [];
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
      if (keep) {
        const ok = (v) => keep(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        if (!ok(a) && !ok(b) && !ok(c)) continue;
      }
      use[a] = use[b] = use[c] = 1;
      tris.push(a, b, c);
    }
    const S = mirror ? -1 : 1;
    let m = base;
    const tint = color && !Array.isArray(color) ? C(color) : null;
    for (let v = 0; v < n; v++) {
      if (!use[v]) continue;
      map[v] = m++;
      const [x, y, z] = [pos[v * 3] * S, pos[v * 3 + 1], pos[v * 3 + 2]];
      this.pos.push(x, y, z);
      this.nor.push(nor[v * 3] * S, nor[v * 3 + 1], nor[v * 3 + 2]);
      if (bones) {
        for (let q = 0; q < 4; q++) {
          const b = bones[q * 2] ?? 0;
          this.si.push(mirror ? other(b) : b);
          this.sw.push(bones[q * 2 + 1] ?? 0);
        }
      } else {
        // (the second half is the first in a mirror: the same bones on the other side)
        const twin = half && v >= half ? map[v - half] : -1;
        if (twin >= 0)
          for (let q = 0; q < 4; q++) {
            this.si.push(other(this.si[twin * 4 + q]));
            this.sw.push(this.sw[twin * 4 + q]);
          }
        else {
          follows(x, y, z, out);
          this.si.push(...out.i);
          this.sw.push(...out.w);
        }
      }
      this.kind.push(kind);
      this.tag.push(tag);
      if (tint) this.col.push(tint.r, tint.g, tint.b);
      else if (color) this.col.push(color[v * 3], color[v * 3 + 1], color[v * 3 + 2]);
      else this.col.push(1, 1, 1);
    }
    for (let t = 0; t < tris.length; t += 3)
      if (mirror) this.idx.push(map[tris[t]], map[tris[t + 2]], map[tris[t + 1]]);
      else this.idx.push(map[tris[t]], map[tris[t + 1]], map[tris[t + 2]]);
    return this;
  }
  both(part, o) {
    return this.add(part, o).add(part, { ...o, mirror: true });
  }
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
/** A Three.js shape as a part, placed. */
function solidPart(g, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, onto = null } = {}) {
  _q.setFromEuler(new THREE.Euler(...turn));
  _m.compose(
    new THREE.Vector3(...at),
    _q,
    Array.isArray(size) ? new THREE.Vector3(...size) : new THREE.Vector3(size, size, size),
  );
  if (onto) _m.premultiply(onto);
  const q = (g.index ? g : g.clone().setIndex([...Array(g.attributes.position.count).keys()])).clone();
  q.applyMatrix4(_m);
  return { pos: q.attributes.position.array, nor: q.attributes.normal.array, idx: [...q.index.array] };
}
/** The head's frame as a matrix: its x to the left, y up out of the forehead, z towards the lips. */
export const HEADM = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, HEADU[1], -HEADU[0]),
  new THREE.Vector3(0, HEADU[0], HEADU[1]),
);
HEADM.setPosition(0, POLL[0], POLL[1]);

/** A strap pressed onto the skin along a path of points: w wide, th thick, standing `off` clear of it. */
function strap(path, w, th, off = 0.001, { n = 0, closed = false, round = 0.3 } = {}) {
  const curve = new THREE.CatmullRomCurve3(
    path.map((p) => new THREE.Vector3(...p)),
    closed,
    'centripetal',
  );
  const len = curve.getLength();
  const N = n || Math.max(4, Math.round(len / (LOW ? 0.05 : 0.026)));
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const p = curve.getPointAt(i / N);
    pts.push(press([p.x, p.y, p.z], off));
  }
  const pos = [];
  const nor = [];
  const idx = [];
  const T = new THREE.Vector3();
  const U = new THREE.Vector3();
  const S = new THREE.Vector3();
  // across it: a flat strap with its edges rounded off
  const ring = [
    [-0.5, 0, -1, 0.2],
    [-0.5, 0.6, -1, 0.4],
    [-0.5 + round * 0.3, 1, -0.3, 1],
    [0.5 - round * 0.3, 1, 0.3, 1],
    [0.5, 0.6, 1, 0.4],
    [0.5, 0, 1, 0.2],
  ];
  for (let i = 0; i <= N; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(N, i + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    U.set(p[3], p[4], p[5]);
    S.crossVectors(T, U).normalize();
    U.crossVectors(S, T).normalize();
    for (const [s, u, ns, nu] of ring) {
      pos.push(
        p[0] + S.x * s * w + U.x * u * th,
        p[1] + S.y * s * w + U.y * u * th,
        p[2] + S.z * s * w + U.z * u * th,
      );
      const l = Math.hypot(ns, nu);
      nor.push((S.x * ns + U.x * nu) / l, (S.y * ns + U.y * nu) / l, (S.z * ns + U.z * nu) / l);
    }
  }
  const R = ring.length;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R - 1; j++) {
      const a = i * R + j;
      idx.push(a, a + 1, a + R, a + 1, a + R + 1, a + R);
    }
  // (S = T × U makes this winding face out)
  return { pos, nor, idx };
}
/** Points over the back from the left to the right (or only down one side), for a girth or a cloth. */
const ringAt = (z, y0, y1, n = 9) => {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([Math.sin(t * PI) * 0.42 + 0.02, mix(y0, y1, t), z]);
  }
  return out;
};

/* ---------------- the pieces ---------------- */
const K = LOW ? 1.55 : 1;
/** A hoof: the wall slopes at about 50 degrees in front, the heel is short and upright, with its growth rings. */
function hoof(cx, cz, tilt) {
  const nr = LOW ? 14 : 24;
  const rows = [
    [0, 0.99],
    [0.004, 1.02],
    [0.03, 0.965],
    [0.056, 0.9],
    [0.082, 0.83],
    [0.09, 0.8],
  ];
  const pos = [];
  const nor = [];
  const idx = [];
  const p = (a, h, r) => {
    const f = Math.cos(a); // 1 at the toe
    const up = h * (0.62 + 0.38 * (0.5 + 0.5 * f));
    const R = 0.066 * r * (1 + 0.1 * f);
    return [
      cx + Math.sin(a) * R * 0.96,
      up,
      cz + f * R - (h / 0.09) * 0.028 * (0.4 + 0.6 * (0.5 + 0.5 * f)) + tilt,
    ];
  };
  for (const [h, r] of rows)
    for (let i = 0; i <= nr; i++) {
      const a = (i / nr) * PI * 2;
      const q = p(a, h, r);
      pos.push(...q);
      const l = 1 / Math.hypot(1, 0.45);
      nor.push(Math.sin(a) * l, 0.45 * l, Math.cos(a) * l);
    }
  const W = nr + 1;
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < nr; i++) {
      const a = j * W + i;
      idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
    }
  // the sole, and the shoe under it seen as a thin bright rim when the foot is thrown up
  const b0 = pos.length / 3;
  for (let i = 0; i <= nr; i++) {
    pos.push(...p((i / nr) * PI * 2, 0, 0.97));
    nor.push(0, -1, 0);
  }
  pos.push(cx, 0.012, cz + tilt - 0.004);
  nor.push(0, -1, 0);
  for (let i = 0; i < nr; i++) idx.push(b0 + i, b0 + W, b0 + i + 1);
  return { pos, nor, idx };
}
/** An ear: a leaf rolled into an open cup. */
function ear() {
  const nu = LOW ? 7 : 12;
  const nv = LOW ? 6 : 10;
  const L = 0.165;
  const at = (u, v, out) => {
    // u -1..1 across, v 0..1 up
    const w = 0.041 * (Math.sin(PI * Math.min(1, 0.22 + v * 0.8)) ** 0.8 * (1 - v ** 6)) + 0.0015;
    const curl = mix(2.5, 1.0, v ** 0.8);
    const a = u * curl;
    const r = w / Math.min(1.1, Math.sin(Math.min(PI / 2, curl)) + 0.05);
    const q = r - (out ? 0 : 0.004);
    return [Math.sin(a) * q + v * v * 0.006, v * L, -Math.cos(a) * q + r * 0.6 + v * v * 0.018];
  };
  const pos = [];
  const nor = [];
  const idx = [];
  const inner = [];
  for (const out of [true, false]) {
    const b = pos.length / 3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [u, v] = [(i / nu) * 2 - 1, j / nv];
        const p = at(u, v, out);
        const e = 0.02;
        const pu = at(u + e, v, out);
        const pm = at(u - e, v, out);
        const vu = at(u, Math.min(1, v + e), out);
        const vm = at(u, Math.max(0, v - e), out);
        const a = [pu[0] - pm[0], pu[1] - pm[1], pu[2] - pm[2]];
        const c = [vu[0] - vm[0], vu[1] - vm[1], vu[2] - vm[2]];
        let n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
        const l = Math.hypot(...n) || 1;
        const s = out ? 1 : -1;
        pos.push(...p);
        nor.push((n[0] / l) * s, (n[1] / l) * s, (n[2] / l) * s);
        inner.push(out ? 0 : 1);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = b + j * (nu + 1) + i;
        const q = [a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1];
        if (!out) q.reverse();
        idx.push(...q);
      }
  }
  return { pos, nor, idx, inner };
}

let made = null;
/** The horse with its saddle and bridle: points, which bones they follow, what they are made of. */
export function horseShape() {
  if (made) return made;
  const S = new Shape();
  /* skin: the body in larger steps, the head and the lower legs in finer ones; each runs a little past the other */
  const CUT = 0.76;
  S.add(skin(solid, [-0.36, 0.62, -1.02], [0.36, 2.06, 1.24], 0.025 * K, true), {
    tag: 1,
    keep: (x, y, z) => {
      if (y <= CUT) return false;
      if (z < 0.9) return true;
      const [v, s] = inHead(y, z);
      return !(s > 0.075 && v > -0.225);
    },
  });
  // the head lies along its own frame
  const headF = (x, v, s) => {
    const p = onHead([x, v, s]);
    return solid(p[0], p[1], p[2]);
  };
  {
    const g = skin(headF, [-0.14, -0.285, 0.0], [0.14, 0.16, 0.68], LOW ? 0.0165 : 0.0115, true);
    const { pos, nor } = g;
    for (let v = 0; v < pos.length; v += 3) {
      const p = onHead([pos[v], pos[v + 1], pos[v + 2]]);
      const [y, z] = [nor[v + 1], nor[v + 2]];
      [pos[v], pos[v + 1], pos[v + 2]] = p;
      nor[v + 1] = HEADU[1] * y + HEADU[0] * z;
      nor[v + 2] = -HEADU[0] * y + HEADU[1] * z;
    }
    S.add(g, {
      tag: 2,
      keep: (x, y, z) => {
        const [v, s] = inHead(y, z);
        return s > 0.05 && v > -0.25;
      },
    });
  }
  const leg = (z0, z1) => skin(solid, [0.06, 0.06, z0], [0.24, CUT + 0.06, z1], LOW ? 0.019 : 0.0125, false);
  const low = (x, y) => y < CUT + 0.02 && x > 0.06;
  S.both(leg(0.38, 0.64), { tag: 3, keep: low });
  S.both(leg(-0.93, -0.52), { tag: 4, keep: low });
  S.both(hoof(0.148, 0.572, 0), { kind: KIND.hoof, tag: 5, bones: [FL + 4, 1] });
  S.both(hoof(0.136, -0.667, 0), { kind: KIND.hoof, tag: 5, bones: [HL + 4, 1] });
  // ears, pricked; the inside is skin and pale hair
  {
    const e = ear();
    const onto = new THREE.Matrix4().multiplyMatrices(
      HEADM,
      new THREE.Matrix4().compose(
        new THREE.Vector3(0.052, 0.045, -0.012),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0.35, -0.24)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    const nm = new THREE.Matrix3().getNormalMatrix(onto);
    const v = new THREE.Vector3();
    for (let i = 0; i < e.pos.length; i += 3) {
      v.fromArray(e.pos, i).applyMatrix4(onto).toArray(e.pos, i);
      v.fromArray(e.nor, i).applyMatrix3(nm).normalize().toArray(e.nor, i);
    }
    const cut = e.idx.length / 2;
    S.both({ ...e, idx: e.idx.slice(0, cut) }, { tag: 6, bones: [6, 1] });
    S.both({ ...e, idx: e.idx.slice(cut) }, { tag: 7, bones: [6, 1] });
  }
  // eyes: large, dark, set wide
  S.both(solidPart(new THREE.SphereGeometry(0.021, LOW ? 10 : 18, LOW ? 8 : 14), { at: EYE }), {
    kind: KIND.eye,
    color: '#1a0d07',
    bones: [HD, 1],
  });

  const coatEnd = S.n;
  tack(S);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(S.nor, 3));
  g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(S.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(S.sw, 4));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(S.kind, 1));
  // where it was on the standing horse: what is drawn on the coat stays put when the skin moves
  g.setIndex(S.n > 65535 ? new THREE.Uint32BufferAttribute(S.idx, 1) : S.idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.15, 0.15), 1.9);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.7, -0.5, -1.6), new THREE.Vector3(0.7, 2.5, 1.9));
  made = { g, tag: S.tag, col: S.col, coatEnd, n: S.n, cloth: saddleCloth() };
  return made;
}

/* ---------------- saddle and bridle ---------------- */
const LEATHER = '#2b170c';
const DARK = '#1a1110';
function tack(S) {
  const barrel = [B, 1];
  // the saddle: a seat with its pommel and cantle, and flaps cut forward that lie close to the horse
  const SEAT = sections(
    [
      [-0.3, 1.63, 1.5, 0.05],
      [-0.28, 1.688, 1.5, 0.098],
      [-0.24, 1.706, 1.5, 0.124],
      [-0.16, 1.672, 1.5, 0.132],
      [-0.05, 1.634, 1.5, 0.112],
      [0.06, 1.64, 1.5, 0.082],
      [0.15, 1.678, 1.5, 0.062],
      [0.2, 1.684, 1.5, 0.05],
      [0.225, 1.655, 1.5, 0.036],
    ],
    80,
  );
  const saddle = (X, y, z) => {
    const x = Math.abs(X);
    const d = solid(x, y, z);
    // the flap's outline, seen from the side
    const fy = (y - 1.38) / 0.24;
    const fz = (z - 0.045 - (1.5 - y) * 0.32) / 0.155;
    const out = ((Math.abs(fy) ** 3 + Math.abs(fz) ** 3) ** (1 / 3) - 1) * 0.15;
    let f = smax(smax(d - 0.03, 0.012 - d, 0.008), out, 0.012);
    // a roll in front of the knee
    const roll = Math.hypot(d - 0.03, z - 0.13 - (1.5 - y) * 0.42) - 0.019;
    f = smin(f, smax(roll, Math.abs(y - 1.36) - 0.11, 0.03), 0.02);
    const pad = smax(smax(d - 0.045, 0.012 - d, 0.02), Math.abs(z + 0.05) - 0.23, 0.03);
    f = smin(f, smax(pad, 1.45 - y, 0.03), 0.02);
    const s = smax(inSection(SEAT, z, x, y, 0.62, 2.1, 2), 0.012 - d, 0.01);
    return smin(f, s, 0.03);
  };
  const sg = skin(saddle, [-0.34, 1.1, -0.34], [0.34, 1.74, 0.36], LOW ? 0.021 : 0.0135, true);
  S.add(sg, { kind: KIND.leather, color: LEATHER, bones: barrel });
  // the girth, with its two buckles hidden by the flap; the surcingle that goes over everything
  const under = [];
  for (let i = 0; i <= 14; i++) {
    const a = PI * 0.06 + (i / 14) * PI * 0.88;
    under.push([Math.cos(a) * 0.36, 1.2 - Math.sin(a) * 0.38, 0.27 + 0.02 * Math.sin(a)]);
  }
  S.add(strap(under, 0.085, 0.011, 0.002, { round: 0.6 }), {
    kind: KIND.cloth,
    color: '#1d2126',
    bones: barrel,
  });
  // the breast girth: round the front of the chest, a strap over the neck
  const front = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * PI;
    front.push([Math.cos(a) * 0.3, 1.24 + 0.02 * Math.sin(a), 0.2 + Math.sin(a) ** 0.6 * 0.66]);
  }
  S.add(strap(front, 0.05, 0.008, 0.002, { round: 0.6 }), { kind: KIND.leather, color: LEATHER });

  /* the bridle, all of it placed on the head */
  const h = (list) => list.map((p) => onHead(p));
  const side = (list) => [
    ...list,
    ...list
      .slice(0, -1)
      .reverse()
      .map(([x, v, s]) => [-x, v, s]),
  ];
  const T = 0.0042;
  // headpiece behind the ears and down both cheeks to the bit
  const cheek = [
    [0.075, -0.052, 0.47],
    [0.085, -0.04, 0.34],
    [0.1, -0.03, 0.22],
    [0.1, -0.015, 0.1],
    [0.075, 0.02, 0.01],
    [0.04, 0.09, -0.04],
    [0, 0.12, -0.045],
  ];
  S.add(strap(h(side(cheek)), 0.018, T, 0.001), { kind: KIND.leather, color: DARK, bones: [HD, 1] });
  // the brow band, under the ears
  S.add(
    strap(
      h(
        side([
          [0.095, -0.01, 0.085],
          [0.09, 0.05, 0.07],
          [0.05, 0.12, 0.055],
          [0, 0.13, 0.055],
        ]),
      ),
      0.021,
      T,
      0.001,
    ),
    { kind: KIND.leather, color: DARK, bones: [HD, 1] },
  );
  // the throat lash
  S.add(
    strap(
      h(
        side([
          [0.09, -0.01, 0.06],
          [0.1, -0.1, 0.05],
          [0.06, -0.2, 0.07],
          [0, -0.22, 0.09],
        ]),
      ),
      0.012,
      T * 0.8,
      0.004,
    ),
    { kind: KIND.leather, color: DARK, bones: [HD, 1] },
  );
  // the noseband: a thick roll of sheepskin, as on a racehorse
  const ringOf = (s, a) => {
    const out = [];
    for (let i = 0; i < 16; i++) {
      const q = (i / 16) * PI * 2;
      out.push([Math.cos(q) * 0.11, Math.sin(q) * 0.13 - 0.02, s + a * Math.sin(q)]);
    }
    return h(out);
  };
  S.add(strap(ringOf(0.36, 0.012), 0.026, 0.005, 0.001, { closed: true }), {
    kind: KIND.leather,
    color: DARK,
    bones: [HD, 1],
  });
  S.add(
    strap(
      h(
        side([
          [0.09, -0.012, 0.35],
          [0.075, 0.04, 0.352],
          [0.045, 0.1, 0.355],
          [0, 0.11, 0.356],
        ]),
      ),
      0.05,
      0.026,
      0.002,
      { round: 1.4 },
    ),
    { kind: KIND.fleece, color: '#ddd6c6', bones: [HD, 1] },
  );
  // the bit: a ring each side
  S.both(
    solidPart(new THREE.TorusGeometry(0.034, 0.0042, 6, LOW ? 12 : 20), {
      at: [0.071, -0.055, 0.485],
      turn: [0, PI / 2 + 0.12, 0],
      onto: HEADM,
    }),
    { kind: KIND.metal, color: '#c9ccd0', bones: [HD, 1] },
  );
  for (const [x, v, s] of [
    [0.098, -0.028, 0.2],
    [0.066, -0.02, 0.36],
  ]) {
    const p = press(onHead([x, v, s]), 0.006);
    S.both(
      solidPart(new THREE.BoxGeometry(0.004, 0.02, 0.022), { at: p.slice(0, 3), turn: [HEADTURN, 0.1, 0] }),
      {
        kind: KIND.metal,
        color: '#c2a566',
        bones: [HD, 1],
      },
    );
  }
}
/** Where the reins start, on the head: left, right. */
export const BIT = [onHead([0.08, -0.075, 0.468]), onHead([-0.08, -0.075, 0.468])];

/** The cloth under the saddle, a sheet over the back: u across it (0 = the left edge), v from back to front. */
function saddleCloth() {
  const [nu, nv] = LOW ? [20, 8] : [40, 14];
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  // down each side from the spine, by the length of cloth
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const line = [];
    for (let i = 0; i <= nu / 2; i++) {
      const t = i / (nu / 2);
      const z = mix(-0.4, 0.3, v) + t * t * 0.06 * (v - 0.2);
      const a = t * PI * 0.5;
      line.push(press([Math.sin(a) * 0.4, 1.62 - (1 - Math.cos(a)) * 0.1 - t * 0.44, z], 0.0085));
    }
    // held up off the spine a little
    line[0][0] = 0;
    for (let i = 0; i <= nu; i++) {
      const left = i <= nu / 2;
      const p = line[left ? nu / 2 - i : i - nu / 2];
      const s = left ? 1 : -1;
      pos.push(p[0] * s, p[1], p[2]);
      nor.push(p[3] * s, p[4], p[5]);
      uv.push(i / nu, v);
    }
  }
  const W = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ---------------- colours ---------------- */
/** The coats. points: black legs; sock: [height of white on each leg LF RF LH RH]; face: a white mark. */
export const COATS = [
  {
    name: 'Bay',
    body: 0x4b2817,
    belly: 0x6b4129,
    dark: 0x29150c,
    mane: 0x120d0b,
    points: true,
    sock: [0, 0, 0.2, 0],
    face: 'star',
  },
  {
    name: 'Chestnut',
    body: 0x6b3419,
    belly: 0x86522f,
    dark: 0x452010,
    mane: 0x64321a,
    sock: [0.3, 0, 0.42, 0.34],
    face: 'blaze',
  },
  {
    name: 'Black',
    body: 0x1d1715,
    belly: 0x2b211d,
    dark: 0x100d0c,
    mane: 0x0b0a0a,
    sock: [0, 0, 0, 0.2],
    face: 'star',
  },
  {
    name: 'Grey',
    body: 0x8b8a88,
    belly: 0xaeaca7,
    dark: 0x565658,
    mane: 0xd6d3cc,
    dapple: 1,
    legs: 0x4d4c4e,
    sock: [0, 0, 0, 0],
  },
  {
    name: 'Palomino',
    body: 0x9c7143,
    belly: 0xb9956a,
    dark: 0x7a5530,
    mane: 0xd8ccb2,
    sock: [0.3, 0.26, 0.36, 0.3],
    face: 'blaze',
  },
  {
    name: 'Dun',
    body: 0x8a6d4a,
    belly: 0xa58d6c,
    dark: 0x675036,
    mane: 0x1d1613,
    points: true,
    sock: [0, 0, 0, 0],
    face: '',
  },
];
const n3 = (x, y, z) =>
  Math.sin(x * 9.1 + 1.3) * Math.sin(y * 7.7 + 0.4) * 0.5 +
  Math.sin(z * 8.3 + x * 5.1) * Math.sin(y * 11.9 + z * 3) * 0.5;
const painted = new Map();
/** The colour of every point of the shape for one coat. */
/** The same horse in far fewer pieces, for its shadow and for when it is a long way off: points close together are
 *  joined (never across two kinds of surface). from: which point of the full shape each one takes its colour from. */
let plain = null;
export function plainHorse() {
  if (plain) return plain;
  const { g } = horseShape();
  const A = g.attributes;
  const [P, N, K] = [A.position.array, A.normal.array, A.aKind.array];
  const cell = LOW ? 0.05 : 0.036;
  const at = new Map();
  const [to, from, sum] = [[], [], []];
  for (let i = 0; i < K.length; i++) {
    const key = `${Math.round(P[i * 3] / cell)},${Math.round(P[i * 3 + 1] / cell)},${Math.round(P[i * 3 + 2] / cell)},${Math.round(K[i])}`;
    let k = at.get(key);
    if (k === undefined) {
      at.set(key, (k = from.length));
      from.push(i);
      sum.push([0, 0, 0, 0, 0, 0, 0]);
    }
    const s = sum[k];
    for (let q = 0; q < 3; q++) {
      s[q] += P[i * 3 + q];
      s[q + 3] += N[i * 3 + q];
    }
    s[6]++;
    to.push(k);
  }
  const idx = [];
  const seen = new Set();
  const I = g.index.array;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [to[I[i]], to[I[i + 1]], to[I[i + 2]]];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join();
    if (seen.has(key)) continue;
    seen.add(key);
    idx.push(a, b, c);
  }
  const o = new THREE.BufferGeometry();
  const pick = (src, n) => {
    const out = new src.constructor(from.length * n);
    from.forEach((i, k) => {
      for (let q = 0; q < n; q++) out[k * n + q] = src[i * n + q];
    });
    return out;
  };
  o.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      sum.flatMap((s) => [s[0] / s[6], s[1] / s[6], s[2] / s[6]]),
      3,
    ),
  );
  o.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      sum.flatMap((s) => {
        const l = Math.hypot(s[3], s[4], s[5]) || 1;
        return [s[3] / l, s[4] / l, s[5] / l];
      }),
      3,
    ),
  );
  for (const k of Object.keys(A)) {
    if (k === 'position' || k === 'normal') continue;
    o.setAttribute(
      k,
      new THREE.BufferAttribute(pick(A[k].array, A[k].itemSize), A[k].itemSize, A[k].normalized),
    );
  }
  o.setIndex(idx);
  o.boundingSphere = g.boundingSphere;
  return (plain = { g: o, color: (k) => new THREE.BufferAttribute(pick(coatColors(k).array, 3), 3) });
}

export function coatColors(k) {
  if (painted.has(k)) return painted.get(k);
  const { g, tag, col, coatEnd, n } = horseShape();
  const coat = COATS[k];
  const P = g.attributes.position.array;
  const N = g.attributes.normal.array;
  const out = new Float32Array(n * 3);
  const c = new THREE.Color();
  const [body, belly, dark] = [coat.body, coat.belly, coat.dark].map((h) => new THREE.Color(h));
  const black = new THREE.Color(0x0f0c0b);
  const white = new THREE.Color(0xd9d3c8);
  const pink = new THREE.Color(0x8f6257);
  const muzzle = new THREE.Color(coat.dapple ? 0x2e2b2c : coat.points || k === 2 ? 0x15100f : 0x50281a);
  const legs = coat.legs ? new THREE.Color(coat.legs) : null;
  for (let v = 0; v < n; v++) {
    if (v >= coatEnd || !tag[v]) {
      out.set([col[v * 3], col[v * 3 + 1], col[v * 3 + 2]], v * 3);
      continue;
    }
    const [x, y, z] = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    const up = N[v * 3 + 1];
    const t = tag[v];
    const w = n3(x, y, z);
    // darker along the top, lighter underneath, in the flank and inside the legs
    c.copy(body)
      .lerp(dark, step(0.35, 1, up) * step(1.2, 1.6, y) * 0.5)
      .lerp(belly, step(0.15, -0.75, up) * 0.75)
      .lerp(belly, Math.exp(-(((z + 0.33) / 0.12) ** 2) - ((y - 1.12) / 0.14) ** 2) * 0.5);
    c.multiplyScalar(1 + w * 0.07);
    const [hv, hs] = z > 0.9 && y > 1.2 ? inHead(y, z) : [0, -1];
    // legs
    if (y < 1.2 && t !== 2) {
      const f = z > 0;
      const line = f ? 0.74 : 0.86;
      if (coat.points) c.lerp(black, step(line, line - 0.24, y + w * 0.04) * 0.96);
      else if (legs) c.lerp(legs, step(1.15, 0.6, y) * 0.85);
      else c.lerp(dark, step(0.8, 0.5, y) * 0.35);
      const s = coat.sock[(f ? 0 : 2) + (x > 0 ? 0 : 1)];
      if (s) {
        const e =
          s +
          0.03 * Math.sin(Math.atan2(x - Math.sign(x) * 0.14, z - (f ? 0.48 : -0.77)) * 2 + v * 0) +
          w * 0.02;
        c.lerp(white, step(e + 0.012, e - 0.012, y));
      }
    }
    // face
    if (hs > 0 && (t === 2 || t === 1)) {
      if (coat.dapple) c.lerp(belly, step(0, 0.2, hs) * 0.4);
      c.lerp(muzzle, step(0.4, 0.56, hs + w * 0.02) * (coat.dapple ? 0.9 : 0.75));
      // round the eye the skin is bare and dark
      const e = Math.hypot(Math.abs(x) - EYE[0], y - EYE[1], z - EYE[2]);
      c.lerp(black, step(0.036, 0.024, e) * 0.85);
      if (hv > 0) {
        const ax = Math.abs(x + 0.006 * Math.sin(hs * 14));
        if (coat.face === 'blaze') {
          const wd = 0.012 + 0.03 * Math.exp(-(((hs - 0.13) / 0.09) ** 2)) + 0.012 * step(0.35, 0.55, hs);
          const k2 = step(wd + 0.006, wd - 0.006, ax) * step(0.055, 0.085, hs) * step(0.6, 0.575, hs);
          c.lerp(hs > 0.5 ? white.clone().lerp(pink, step(0.5, 0.56, hs)) : white, k2 * step(0.02, 0.05, hv));
        } else if (coat.face === 'star') {
          const q =
            Math.hypot(x / 0.022, (hs - 0.13) / 0.032) + 0.25 * Math.sin(Math.atan2(x, hs - 0.13) * 4);
          c.lerp(white, step(1.15, 0.85, q) * step(0.04, 0.06, hv));
        }
      }
    }
    if (t === 5) {
      // horn, striped, pale under a white leg
      const f = z > 0;
      const pale = coat.sock[(f ? 0 : 2) + (x > 0 ? 0 : 1)] > 0;
      const a = Math.atan2(x - Math.sign(x) * (f ? 0.148 : 0.136), z - (f ? 0.572 : -0.667));
      c.set(pale ? 0x9a8468 : 0x2f2925).multiplyScalar(
        0.92 + 0.1 * Math.sin(a * 17 + Math.sin(a * 5) * 2) + 0.08 * Math.sin(y * 260),
      );
      if (up < -0.7) c.set(0x3a332c);
    }
    if (t === 6) c.lerp(coat.points || k === 2 ? black : dark, step(0.45, 1, (y - 2) / 0.11) * 0.8);
    if (t === 7) c.lerp(pink, 0.3).multiplyScalar(0.42);
    out.set([c.r, c.g, c.b], v * 3);
  }
  painted.set(k, new THREE.BufferAttribute(out, 3));
  return painted.get(k);
}

/** A point on the crest of the neck at t (0 = withers, 1 = poll), and which way is up there. */
export function crest(t) {
  const s = mix(0.12, 0.88, t);
  const [y, z] = [NECK0[0] + NECKU[0] * s, NECK0[1] + NECKU[1] * s];
  const p = press([0, y + NECKU[1] * 0.2, z - NECKU[0] * 0.2], 0, 8);
  return p;
}
export { press, follows, solid, mix, step };
