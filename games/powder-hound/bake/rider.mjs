// The rider, sculpted in one piece: shell jacket with a hood, loose trousers, boots in their bindings, gloves,
// helmet and goggles, and a strapped pack. Standing on the board and facing +x; the nose of the board is at -z, so
// the left foot is in front. Every corner knows which bones it hangs on (see js/rider.js, which moves them).
import { makeNoise, clamp, lerp, sm } from '../public/js/noise.js';
import { ball, box, len3, mesh, openness, pack, parallel, rod, smax, smin, squeeze, tidy } from './lib.mjs';
import { BONES, JOINTS as J } from '../public/js/bones.js';

const N = makeNoise(31);
const B = 0.035; // the soles stand this far above the snow
const M = {
  jacket: 0,
  pants: 1,
  pack: 2,
  helmet: 3,
  lens: 4,
  strap: 5,
  cloth: 6,
  boot: 7,
  binding: 8,
  deck: 9,
};

/** A value along a list of [height, value...] pairs, eased between them. */
const along = (list, y, k) => {
  if (y <= list[0][0]) return list[0][k];
  for (let i = 1; i < list.length; i++)
    if (y < list[i][0]) return lerp(list[i - 1][k], list[i][k], sm(list[i - 1][0], list[i][0], y));
  return list[list.length - 1][k];
};
/** How far along the way from a to b a point lies, 0..1 inside. */
const part = (x, y, z, a, b) => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz);
};
// height, half depth, half width, how far forward
const TORSO = [
  [0.86, 0.172, 0.208, -0.004],
  [0.95, 0.163, 0.198, -0.004],
  [1.09, 0.141, 0.172, 0],
  [1.26, 0.148, 0.186, 0.004],
  [1.39, 0.146, 0.2, 0],
  [1.47, 0.118, 0.168, -0.006],
  [1.53, 0.088, 0.1, -0.002],
  [1.6, 0.084, 0.088, 0.012],
];
const turnY = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];

function torso(x, y, z) {
  const a = along(TORSO, y, 1);
  const b = along(TORSO, y, 2);
  const cx = along(TORSO, y, 3);
  const q = Math.hypot((x - cx) / a, z / b);
  // a body is not a tube: flatter in front and behind
  const p = (Math.abs((x - cx) / a) ** 2.5 + Math.abs(z / b) ** 2.5) ** (1 / 2.5);
  return (lerp(q, p, 0.6) - 1) * Math.min(a, b) * 0.95;
}
function jacket(x, y0, z) {
  const y = y0 - B;
  let d = torso(x, y, z);
  // folds: pulled round the waist, hanging above the hem
  const w = sm(1.42, 1.1, y);
  d += 0.0105 * w * N.n3(x * 5 + 2, y * 21 + 3 * N.n3(x * 6, y * 5, z * 6), z * 5);
  d += 0.0045 * N.n3(x * 13, y * 24, z * 13 + 7) * (0.4 + 0.6 * w);
  d -= 0.012 * Math.exp(-(((y - 0.885) / 0.017) ** 2)); // the drawn hem
  d = smax(d, 0.862 - y, 0.012);
  d = smax(d, y - 1.605, 0.012);
  // hollow collar
  d = smax(d, -(Math.hypot((x - 0.014) / 0.066, z / 0.07) - 1) * 0.066 - Math.max(0, 1.565 - y) * 3, 0.008);
  // the hood, folded down on the back
  const hx = x + 0.108;
  const hy = y - 1.515;
  let h = ball(hx, hy, z, 0.07, 0.072, 0.118);
  h = smax(h, -ball(hx - 0.022, hy - 0.052, z, 0.05, 0.05, 0.088), 0.02);
  h += 0.006 * N.n3(x * 16, y * 16, z * 11);
  d = smin(d, h, 0.03);
  for (const s of [-1, 1]) {
    const [sh, el, wr] = s < 0 ? [J.armL, J.foreL, J.handL] : [J.armR, J.foreR, J.handR];
    const t = part(x, y0, z, sh, el);
    const u = part(x, y0, z, el, wr);
    let a = smin(rod(x, y0, z, sh, el, 0.084, 0.073), rod(x, y0, z, el, wr, 0.073, 0.056), 0.03);
    // sleeves crease across the elbow and pile up at the cuff
    const c = N.n3(x * 9, y * 9, z * 9 + s);
    a += 0.0085 * Math.sin((t * 0.287 + c * 0.03) * 105) * sm(0.35, 0.8, t) * sm(1.5, 0.9, t);
    a += 0.0065 * Math.sin((u * 0.263 + c * 0.03) * 125) * sm(0.05, 0.25, u) * sm(1.1, 0.7, u);
    a += 0.006 * N.n3(x * 15, y * 15, z * 15);
    a -= 0.007 * Math.exp(-(((u - 0.9) / 0.045) ** 2));
    a = smax(a, (u - 0.99) * 0.26, 0.008);
    d = smin(d, a, 0.055);
  }
  // pocket flaps low on the front, a chest pocket, the storm flap over the zip
  for (const s of [-1, 1]) {
    const f = box(y - 1.02 - 0.12 * Math.abs(z), 0, z - s * 0.105, 0.021, 9, 0.052, 0.008);
    if (x > 0) d = Math.min(d, Math.max(f, torso(x, y, z) - 0.0085));
  }
  if (x > 0) d = smin(d, Math.max(Math.abs(z - 0.006) - 0.017, torso(x, y, z) - 0.0075, 0.89 - y), 0.004);
  return d;
}
function pants(x, y0, z) {
  const y = y0 - B;
  let d = Math.max((Math.hypot(x / 0.142, z / 0.178) - 1) * 0.135, Math.abs(y - 0.93) - 0.12);
  for (const s of [-1, 1]) {
    const [hip, knee, foot] = s < 0 ? [J.legL, J.shinL, J.footL] : [J.legR, J.shinR, J.footR];
    const cuff = [foot[0] - 0.012, foot[1] + 0.045, foot[2]];
    const t = part(x, y0, z, hip, knee);
    const u = part(x, y0, z, knee, cuff);
    let l = smin(rod(x, y0, z, hip, knee, 0.112, 0.093), rod(x, y0, z, knee, cuff, 0.094, 0.1), 0.035);
    const c = N.n3(x * 7 + s * 3, y * 7, z * 7);
    l += 0.0095 * Math.sin((t * 0.434 + c * 0.05 + x * 0.35) * 62) * sm(0.45, 0.95, t) * sm(1.5, 1.05, t);
    l += 0.012 * Math.sin((u * 0.4 + c * 0.055) * 78) * sm(0.4, 0.85, u);
    l += 0.0075 * N.n3(x * 9, y * 14, z * 9 + s) + 0.004 * N.n3(x * 21, y * 25, z * 21);
    // knee panel and side pocket
    l -= 0.006 * Math.exp(-(((t - 1) / 0.2) ** 2)) * sm(0.02, 0.08, x);
    l = smax(l, (cuff[1] - 0.012 - y0) * 0.95, 0.012);
    const [px, py, pz] = [
      lerp(hip[0], knee[0], 0.62),
      lerp(hip[1], knee[1], 0.62),
      lerp(hip[2], knee[2], 0.62),
    ];
    const q = box(x - px, y0 - py, z - pz - s * 0.098, 0.064, 0.082, 0.021, 0.014);
    const flap = box(x - px, y0 - py - 0.063, z - pz - s * 0.104, 0.067, 0.024, 0.022, 0.012);
    l = smin(l, Math.min(q, flap), 0.012);
    d = smin(d, l, 0.05);
  }
  return d;
}
/** A foot's own space: toes to +x. */
const FOOT = [
  [J.footL, 0.28],
  [J.footR, -0.12],
];
function boots(x, y, z) {
  let d = 9;
  for (const [f, a] of FOOT) {
    const [u, w] = turnY(x - f[0], z - f[2], a);
    const v = y - B;
    let b = box(u - 0.052, v - 0.052, w, 0.152, 0.052, 0.056 - 0.012 * sm(0.1, 0.2, u), 0.045);
    b = smin(b, rod(u, v, w, [-0.022, 0.07, 0], [-0.03, 0.26, 0], 0.068, 0.074), 0.045);
    // the sole: a welt with a tread
    b = Math.min(
      b,
      box(u - 0.05, v - 0.015, w, 0.158, 0.015, 0.06, 0.01) +
        (Math.abs(((u * 36) % 1) - 0.5) < 0.17 && v < 0.012 ? 0.004 : 0),
    );
    // laces and tongue
    b -= 0.004 * Math.exp(-((w / 0.018) ** 2)) * sm(0.02, 0.05, u) * sm(0.05, 0.1, v);
    d = Math.min(d, b);
  }
  return d;
}
function bindings(x, y, z) {
  let d = 9;
  for (const [f, a] of FOOT) {
    const [u, w] = turnY(x - f[0], z - f[2], a);
    const v = y - B;
    const boot = Math.min(
      box(u - 0.052, v - 0.052, w, 0.152, 0.052, 0.056, 0.045),
      rod(u, v, w, [-0.022, 0.07, 0], [-0.03, 0.26, 0], 0.07, 0.074),
    );
    d = Math.min(d, box(u - 0.02, v + 0.008, w, 0.135, 0.011, 0.066, 0.008));
    // side rails
    d = Math.min(d, Math.max(box(u + 0.01, v - 0.02, Math.abs(w) - 0.066, 0.115, 0.03, 0.006, 0.005), -0.1));
    // the high back, holed to save weight
    let h = Math.max(Math.abs(boot - 0.012) - 0.0075, u + 0.035 + 0.0, v - 0.285, 0.02 - v);
    h = Math.max(h, 0.021 - Math.hypot((v - 0.2) * 0.8, Math.abs(w) - 0.027));
    d = Math.min(d, h);
    // ankle strap and toe strap, with their buckles on the outside
    const ankle = Math.abs((v - 0.118) * 0.86 - (u - 0.02) * 0.5) - 0.021;
    d = Math.min(d, Math.max(Math.abs(boot - 0.009) - 0.007, ankle, -u - 0.03));
    const toe = Math.abs(u - 0.142 + (v - 0.06) * 0.3) - 0.017;
    d = Math.min(d, Math.max(Math.abs(boot - 0.007) - 0.0055, toe, 0.012 - v));
    const s = f[2] < 0 ? -1 : 1;
    d = Math.min(d, box(u - 0.045, v - 0.1, w - s * 0.083, 0.021, 0.013, 0.01, 0.004));
    d = Math.min(d, box(u - 0.138, v - 0.052, w - s * 0.066, 0.015, 0.011, 0.009, 0.004));
  }
  return d;
}
function packShape(x, y0, z) {
  const y = y0 - B;
  // follows the back, fuller at the bottom
  const lean = 0.025 * (y - 1.27);
  const px = x + 0.222 + lean;
  let d = box(px, y - 1.262, z, 0.082, 0.218, 0.146 - 0.018 * sm(1.3, 1.48, y), 0.055);
  d = smin(d, box(px + 0.075, y - 1.185, z, 0.034, 0.118, 0.112, 0.03), 0.012);
  d = smin(d, box(px + 0.01, y - 1.482, z, 0.086, 0.034, 0.122, 0.03), 0.01);
  for (const s of [-1, 1])
    d = smin(d, box(px + 0.01, y - 1.13, z - s * 0.148, 0.046, 0.075, 0.022, 0.02), 0.012);
  d += 0.0042 * N.n3(x * 17, y * 17, z * 17) + 0.0055 * N.n3(x * 7, y * 9, z * 7);
  const body = d;
  // seams sink in, straps stand out
  d += 0.004 * Math.exp(-(((y - 1.312) / 0.006) ** 2)) * sm(-0.27, -0.29, x);
  for (const h of [1.115, 1.352]) d = Math.min(d, Math.max(body - 0.0055, Math.abs(y - h) - 0.0095));
  for (const s of [-1, 1]) {
    d = Math.min(d, Math.max(body - 0.006, Math.abs(z - s * 0.07) - 0.0095, 1.21 - y));
    d = Math.min(d, box(px + 0.106, y - 1.352, z - s * 0.07, 0.009, 0.014, 0.017, 0.004));
  }
  // haul loop
  d = Math.min(d, Math.max(Math.abs(Math.hypot(y - 1.51, z) - 0.03) - 0.0055, Math.abs(px - 0.052) - 0.011));
  // straps over the shoulders, across the chest and round the hips, lying on the jacket
  const j = torso(x, y, z);
  const over = Math.min(Math.abs(Math.abs(z) - lerp(0.088, 0.116, sm(1.4, 1.12, y))) - 0.024, 9);
  if (y > 1.09) d = Math.min(d, Math.max(Math.abs(j - 0.014) - 0.0085, over, 1.1 - y, y - 1.52, -x - 0.12));
  d = Math.min(d, Math.max(Math.abs(j - 0.014) - 0.005, Math.abs(y - 1.345) - 0.0085, Math.abs(z) - 0.1, -x));
  d = Math.min(d, box(x - 0.166, y - 1.345, z, 0.008, 0.014, 0.018, 0.004));
  d = Math.min(d, Math.max(Math.abs(j - 0.015) - 0.007, Math.abs(y - 1.035) - 0.019));
  d = Math.min(d, box(x - 0.176, y - 1.035, z, 0.009, 0.02, 0.027, 0.005));
  return d;
}
const HEAD = [0.018, 1.692 + B, 0];
function helmet(x, y, z) {
  const [u, v] = [x - HEAD[0], y - HEAD[1]];
  let d = ball(u + 0.004, v, z, 0.143, 0.124, 0.119);
  d = smax(d, -(v + 0.032 - 0.28 * Math.max(0, u + 0.03) + 0.35 * Math.max(0, -u - 0.02) * 0.5), 0.012);
  // ribs and slots for air
  d -= 0.0035 * Math.exp(-((z / 0.02) ** 2)) * sm(0.03, 0.06, v);
  for (const s of [-1, 1])
    for (const [zz, a, b] of [
      [0.036, -0.082, -0.022],
      [0.036, 0.01, 0.07],
      [0.07, -0.062, -0.005],
      [0.066, 0.02, 0.062],
    ])
      d = smax(d, -rod(u, v * 0.25, z, [a, 0.024, s * zz], [b, 0.024, s * zz], 0.0085, 0.0085), 0.005);
  // brim
  return smin(
    d,
    Math.max(box(u - 0.13, v - 0.034 + (u - 0.13) * 0.25, z, 0.034, 0.0065, 0.078, 0.006)),
    0.014,
  );
}
function goggles(x, y, z) {
  const [u, v] = [x - HEAD[0], y - HEAD[1]];
  const round = Math.hypot(u, z * 1.02) - 0.122;
  const nose = 0.022 * Math.exp(-((z / 0.02) ** 2));
  const f = box(0, v + 0.026 - nose * 0.4, z, 9, 0.041 - nose * 0.55, 0.084, 0.022);
  const frame = Math.max(Math.abs(round - 0.014) - 0.016, f, -u + 0.02);
  const inner = box(0, v + 0.026 - nose * 0.4, z, 9, 0.033 - nose * 0.55, 0.076, 0.018);
  const lens = Math.max(Math.abs(round - 0.022) - 0.0125, inner, -u + 0.02);
  // the strap runs round the helmet
  const shell = ball(u + 0.004, v, z, 0.143, 0.124, 0.119);
  const strap = Math.max(Math.abs(shell - 0.003) - 0.0035, Math.abs(v + 0.004 + u * 0.12) - 0.0185, u - 0.1);
  return [Math.max(Math.min(frame, strap), -lens + 0.001), lens];
}
function cloth(x, y, z) {
  const [u, v] = [x - HEAD[0], y - HEAD[1]];
  // the head in its mask, down into the collar
  let d = ball(u - 0.008, v + 0.012, z, 0.107, 0.108, 0.092);
  d = smin(d, ball(u - 0.052, v + 0.072, z, 0.058, 0.052, 0.056), 0.03);
  d = smin(d, rod(x, y, z, [0.0, 1.48 + B, 0], [0.02, 1.63 + B, 0], 0.074, 0.07), 0.03);
  d += 0.004 * Math.sin(v * 170 + 4 * N.n3(x * 9, y * 9, z * 9)) * sm(-0.07, -0.1, v);
  // ear pads under the helmet
  for (const s of [-1, 1])
    d = Math.min(d, box(u + 0.012, v + 0.058, z - s * 0.094, 0.034, 0.036, 0.016, 0.014));
  // gloves: palm, four fingers a little bent, thumb, and a gauntlet over the cuff
  for (const s of [-1, 1]) {
    const [el, wr] = s < 0 ? [J.foreL, J.handL] : [J.foreR, J.handR];
    const l = len3(wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]);
    const f = [0, 1, 2].map((i) => (wr[i] - el[i]) / l); // out along the arm
    const fw = [1, 0, 0].map((c, i) => c - f[0] * f[i]); // to the front
    const fl = Math.hypot(...fw);
    const e = fw.map((c) => c / fl);
    const n = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]];
    const p = [x - wr[0], y - wr[1], z - wr[2]];
    const a = p[0] * f[0] + p[1] * f[1] + p[2] * f[2]; // along
    const b = p[0] * e[0] + p[1] * e[1] + p[2] * e[2]; // across the knuckles
    const c = (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) * s; // through the hand
    let h = box(a - 0.045, b, c, 0.046, 0.045, 0.023, 0.02);
    for (let i = 0; i < 4; i++) {
      const q = -0.033 + i * 0.022;
      const long = [0.052, 0.064, 0.06, 0.044][3 - i];
      const k = [0.085, q * 1.05, 0.002];
      const m = [0.085 + long * 0.62, q * 1.12, -0.012];
      const t = [0.085 + long * 1.02, q * 1.12, -0.036];
      h = smin(h, smin(rod(a, b, c, k, m, 0.0128, 0.0125), rod(a, b, c, m, t, 0.0125, 0.0112), 0.006), 0.006);
    }
    h = smin(
      h,
      smin(
        rod(a, b, c, [0.02, 0.036, -0.004], [0.055, 0.066, -0.012], 0.0155, 0.014),
        rod(a, b, c, [0.055, 0.066, -0.012], [0.085, 0.07, -0.022], 0.014, 0.0125),
        0.008,
      ),
      0.012,
    );
    h = smin(h, rod(a, b, c, [-0.052, 0, 0], [0.012, 0, 0], 0.046, 0.036), 0.012);
    h -= 0.005 * Math.exp(-(((a + 0.012) / 0.008) ** 2));
    d = Math.min(d, h);
  }
  return d;
}
const PARTS = [
  [M.jacket, jacket],
  [M.pants, pants],
  [M.pack, packShape],
  [M.helmet, helmet],
  [M.strap, (x, y, z) => goggles(x, y, z)[0]],
  [M.lens, (x, y, z) => goggles(x, y, z)[1]],
  [M.cloth, cloth],
  [M.boot, boots],
  [M.binding, bindings],
];
// where each part can be at all, so that far away nothing needs working out
const NEAR = {
  [M.jacket]: [0, 1.22, 0, 0.35, 0.5, 0.64],
  [M.pants]: [0, 0.58, 0, 0.25, 0.56, 0.42],
  [M.pack]: [-0.1, 1.28, 0, 0.32, 0.36, 0.26],
  [M.helmet]: [0.02, 1.74, 0, 0.21, 0.18, 0.15],
  [M.strap]: [0.02, 1.7, 0, 0.18, 0.09, 0.15],
  [M.lens]: [0.1, 1.7, 0, 0.1, 0.09, 0.12],
  [M.cloth]: [0.03, 1.36, 0, 0.18, 0.5, 0.78],
  [M.boot]: [0.04, 0.17, 0, 0.24, 0.19, 0.4],
  [M.binding]: [0.02, 0.17, 0, 0.24, 0.19, 0.42],
};
function body(x, y, z, which) {
  let d = 9;
  let id = 0;
  for (const [m, f] of PARTS) {
    const q = NEAR[m];
    const out = box(x - q[0], y - q[1], z - q[2], q[3], q[4], q[5]);
    if (out > 0.05) {
      if (out < d) {
        d = out;
        id = m;
      }
      continue;
    }
    const v = f(x, y, z);
    if (v < d) {
      d = v;
      id = m;
    }
  }
  return which ? id : d;
}

/** Which bones a corner hangs on, and how much on each: up to four [bone, share]. */
function hangs(x, y0, z, id) {
  const b = (n) => BONES.indexOf(n);
  const y = y0 - B;
  if (id === M.deck || id === M.binding) return [[b('board'), 1]];
  if (id === M.helmet || id === M.lens || id === M.strap) return [[b('head'), 1]];
  if (id === M.boot) {
    const s = z < 0 ? 'L' : 'R';
    const k = sm(0.14, 0.27, y) * 0.6;
    return [
      [b('foot' + s), 1 - k],
      [b('shin' + s), k],
    ];
  }
  const out = {};
  const add = (n, w) => w > 0.004 && (out[n] = (out[n] || 0) + w);
  const L = z < 0;
  const s = L ? 'L' : 'R';
  if (id === M.pants) {
    const [hip, knee] = [J['leg' + s], J['shin' + s]];
    const t = part(x, y0, z, hip, knee);
    const u = part(x, y0, z, knee, J['foot' + s]);
    const leg = sm(-0.12, 0.42, t);
    const low = sm(-0.17, 0.2, u);
    const foot = sm(0.88, 1.08, u) * 0.5;
    // between the legs both pull
    const other = 0.5 * sm(0.05, 0, Math.abs(z)) * leg;
    add('hips', 1 - leg);
    add('leg' + s, leg * (1 - low) * (1 - other));
    add('leg' + (L ? 'R' : 'L'), leg * (1 - low) * other);
    add('shin' + s, leg * low * (1 - foot));
    add('foot' + s, leg * low * foot);
  } else if (id === M.cloth && y > 1.4) {
    const k = sm(1.5, 1.6, y);
    add('chest', 1 - k);
    add('head', k);
  } else {
    const trunk = (w) => {
      const up = sm(1.02, 1.19, y);
      const top = sm(1.18, 1.36, y);
      const neck = id === M.jacket ? sm(1.53, 1.64, y) * 0.55 : 0;
      const skirt = id === M.jacket ? sm(1.02, 0.86, y) * 0.42 * sm(0.0, 0.09, Math.abs(z)) : 0;
      add('hips', w * (1 - up) * (1 - skirt));
      add('leg' + s, w * (1 - up) * skirt);
      add('spine', w * up * (1 - top));
      add('chest', w * top * (1 - neck));
      add('head', w * top * neck);
    };
    if (id === M.pack) {
      // the bag itself stays stiff; its straps go with the jacket
      const stiff = sm(-0.1, -0.15, x);
      add('chest', stiff * 0.8);
      add('spine', stiff * 0.2);
      trunk(1 - stiff);
    } else {
      const [sh, el, wr] = [J['arm' + s], J['fore' + s], J['hand' + s]];
      const t = part(x, y0, z, sh, el);
      const u = part(x, y0, z, el, wr);
      const near = Math.min(rod(x, y0, z, sh, el, 0.08, 0.07), rod(x, y0, z, el, wr, 0.07, 0.055));
      const arm = id === M.cloth ? 1 : sm(-0.1, 0.4, t) * sm(0.05, 0.012, near);
      const fore = sm(-0.2, 0.2, u);
      const hand = id === M.cloth ? sm(0.86, 1.03, u) : 0;
      trunk(1 - arm);
      add('arm' + s, arm * (1 - fore));
      add('fore' + s, arm * fore * (1 - hand));
      add('hand' + s, arm * fore * hand);
    }
  }
  const list = Object.entries(out)
    .sort((p, q) => q[1] - p[1])
    .slice(0, 4);
  const sum = list.reduce((a, q) => a + q[1], 0) || 1;
  return list.length ? list.map(([n, w]) => [b(n), w / sum]) : [[0, 1]];
}

/** The board: 1.56 m long, waisted, both ends turned up. */
function deck(cell) {
  const pos = [];
  const nor = [];
  const idx = [];
  const HL = 0.78;
  const n = Math.round((HL * 2) / (cell * 2.4));
  const m = 10;
  const shape = (t) => {
    const a = Math.abs(t) * HL;
    const flat = 0.585;
    const side = 0.124 + 0.024 * (Math.min(a, flat) / flat) ** 2;
    const tip = a > flat ? Math.sqrt(Math.max(0, 1 - ((a - flat) / (HL - flat)) ** 2.3)) : 1;
    const up =
      a > flat - 0.03
        ? 0.062 * ((a - flat + 0.03) / (HL - flat + 0.03)) ** 1.9
        : 0.004 * (1 - (a / flat) ** 2);
    return [side * tip, up];
  };
  for (const [side, th] of [
    [1, 0.0125],
    [-1, 0],
  ]) {
    const o = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      // closer together towards the ends, where it curves
      const t = Math.sin(((i / n) * 2 - 1) * 1.45) / Math.sin(1.45);
      const [w, y] = shape(t);
      const e = 0.002;
      const slope = (shape(Math.min(1, t + e))[1] - shape(Math.max(-1, t - e))[1]) / (2 * e * HL);
      for (let k = 0; k <= m; k++) {
        const c = (k / m) * 2 - 1;
        const x = Math.sign(c) * Math.abs(c) ** 0.72 * w;
        const roll = Math.abs(c) > 0.99 ? 1 : 0;
        pos.push(x, y + th - (side > 0 && roll ? 0.0035 : 0) + (side < 0 && roll ? 0.002 : 0), t * HL);
        const q = len3(roll * Math.sign(c) * 0.9, 1, slope);
        nor.push((roll * Math.sign(c) * 0.9) / q, side / q, (-slope * side) / q);
      }
    }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < m; k++) {
        const a = o + i * (m + 1) + k;
        const [b, c, d] = [a + 1, a + m + 2, a + m + 1];
        if (side > 0) idx.push(a, d, c, a, c, b);
        else idx.push(a, c, d, a, b, c);
      }
  }
  // the edge between top and base
  const half = pos.length / 6;
  for (let i = 0; i < n; i++)
    for (const k of [0, m]) {
      const a = i * (m + 1) + k;
      const b = a + m + 1;
      if (k) idx.push(a, b + half, a + half, a, b, b + half);
      else idx.push(a, a + half, b + half, a, b + half, b);
    }
  return { pos, nor, idx };
}

export function job(j, { cells }, put) {
  const cell = cells[j];
  const m = mesh((x, y, z) => body(x, y, z), [-0.42, 0.0, -0.78], [0.32, 1.9, 0.78], cell);
  const n0 = m.pos.length / 3;
  const d = deck(cell);
  const pos = Float32Array.from([...m.pos, ...d.pos]);
  const nor = Float32Array.from([...m.nor, ...d.nor]);
  const idx = [...m.idx, ...d.idx.map((i) => i + n0)];
  const n = pos.length / 3;
  const extra = new Float32Array(n * 10);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const id = i < n0 ? body(x, y, z, true) : M.deck;
    const open = openness(
      (a, b, c) => body(a, b, c),
      x,
      y,
      z,
      nor[i * 3],
      nor[i * 3 + 1],
      nor[i * 3 + 2],
      0.1,
    );
    extra[i * 10] = id;
    extra[i * 10 + 1] = i < n0 ? open : 1;
    hangs(x, y, z, id).forEach(([b, w], k) => {
      extra[i * 10 + 2 + k] = b;
      extra[i * 10 + 6 + k] = w;
    });
  }
  const t = tidy({ pos, nor, idx }, { extra: [extra, 10] });
  const c = t.pos.length / 3;
  let o = 0;
  put(o++, c);
  put(o++, t.idx.length);
  for (const a of [t.pos, t.nor, t.extra, t.idx]) for (let k = 0; k < a.length; k++) put(o++, a[k]);
}

export async function bakeRider() {
  const cells = [0.0118, 0.021];
  const per = 1400000;
  const out = await parallel(import.meta.url, 'job', cells.length, per, { cells });
  const items = [];
  cells.forEach((_, l) => {
    const a = out.subarray(l * per);
    const [n, ni] = a;
    let o = 2;
    const { q: pos, lo, hi } = squeeze(a.slice(o, (o += n * 3)));
    const nor = Int8Array.from(a.slice(o, (o += n * 3)), (v) => Math.round(v * 127));
    const x = a.slice(o, (o += n * 10));
    const idx = Uint16Array.from(a.slice(o, o + ni));
    if (n > 65535) throw new Error('too many corners');
    const what = new Uint8Array(n * 2);
    const bone = new Uint8Array(n * 4);
    const share = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      what[i * 2] = x[i * 10];
      what[i * 2 + 1] = clamp(x[i * 10 + 1]) * 255;
      let left = 255;
      for (let k = 3; k >= 0; k--) {
        bone[i * 4 + k] = x[i * 10 + 2 + k];
        share[i * 4 + k] = k ? Math.round(x[i * 10 + 6 + k] * 255) : left;
        left -= share[i * 4 + k];
      }
    }
    console.log(`rider ${l}: ${n} corners, ${ni / 3} triangles`);
    items.push(
      [`${l}.pos`, pos, { lo, hi, step: 3 }],
      [`${l}.nor`, nor, { step: 3 }],
      [`${l}.what`, what, { step: 2 }],
      [`${l}.bone`, bone, { step: 4 }],
      [`${l}.share`, share, { step: 4 }],
      [`${l}.idx`, idx, { step: 1 }],
    );
  });
  pack('rider.bin', items);
}
