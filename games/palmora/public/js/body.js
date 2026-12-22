/* Palmora bodies: the shapes everyone in the city is made of (people.js puts them together and dresses them).
   Heads, limbs, torsos and shoes in a real adult's proportions: a head is an eighth of the height and two thirds
   as wide as it is tall, with a sculpted brow, nose, lips and jaw and round eyes behind real lids; limbs taper
   and carry their muscle; cloth hangs a little off the body and creases. One lit material does it all: every
   vertex says what it is made of (BOD_KIND), and the shader gives it that sheen, the creases or the skin's glow. */
'use strict';

const BOD_KIND = { cloth: 0, skin: 1, hair: 2, eye: 3, leather: 4, metal: 5 };
const BOD_g = (v, s) => Math.exp(-(v / s) * (v / s));
const BOD_st = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------------- the material ---------------- */
const BOD_U = { fill: { value: 0 } }; // a little light of their own after dark, so nobody is a black cut-out
function BOD_mat(side) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side,
    envMapIntensity: 0.55,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFill = BOD_U.fill;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aK;\nvarying float vK;\nvarying vec3 vQ;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK;\nvQ = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vK;
varying vec3 vQ;
uniform float uFill;
float bodH(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float bodN(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bodH(i), bodH(i + vec3(1, 0, 0)), f.x), mix(bodH(i + vec3(0, 1, 0)), bodH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(bodH(i + vec3(0, 0, 1)), bodH(i + vec3(1, 0, 1)), f.x), mix(bodH(i + vec3(0, 1, 1)), bodH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = vK < 0.5 ? 0.92 : vK < 1.5 ? 0.56 : vK < 2.5 ? 0.7 : vK < 3.5 ? 0.12 : vK < 4.5 ? 0.5 : 0.28;`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vK > 4.5 ? 0.85 : 0.0;`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifdef BOD_DETAIL
{
  // creases in cloth and strands in hair, as a height the light catches; gone by the time they would shimmer
  float px = length(fwidth(vQ));
  float bodHt = 0.0;
  if (vK < 0.5) {
    vec3 q = vec3(vQ.x + vQ.y * 0.7, vQ.y - vQ.x * 0.5, vQ.z - vQ.y * 0.6) * vec3(11.0, 13.0, 11.0);
    q += 1.5 * vec3(bodN(q * 0.4 + 3.0), bodN(q * 0.4 + 9.0), 0.0);
    float r = 2.0 * bodN(q) - 1.0;
    r = 1.0 - sqrt(r * r + 0.03);
    bodHt = (r * r * 0.0036 + bodN(q * 0.5 + 5.0) * 0.005) * (1.0 - smoothstep(0.006, 0.02, px));
    float weave = bodN(vQ * vec3(620.0, 620.0, 620.0));
    diffuseColor.rgb *= 1.0 + (weave - 0.5) * 0.22 * (1.0 - smoothstep(0.0005, 0.002, px));
  } else if (vK > 1.5 && vK < 2.5) {
    // strands: back over the top of the head, and down the sides
    float top = bodN(vec3(vQ.x * 380.0, vQ.y * 16.0, vQ.z * 22.0)) + 0.5 * bodN(vec3(vQ.x * 120.0, vQ.y * 8.0, vQ.z * 9.0));
    float sid = bodN(vec3(vQ.x * 20.0, vQ.y * 18.0, vQ.z * 380.0)) + 0.5 * bodN(vec3(vQ.x * 9.0, vQ.y * 10.0, vQ.z * 120.0));
    float s = mix(top, sid, smoothstep(0.065, 0.1, abs(vQ.x))) / 1.5;
    float nr = 1.0 - smoothstep(0.0012, 0.006, px);
    diffuseColor.rgb *= 1.0 + (s - 0.5) * 1.1 * nr;
    bodHt = s * 0.0034 * nr;
  } else if (vK > 0.5 && vK < 1.5) {
    float s = bodN(vQ * 900.0);
    diffuseColor.rgb *= 1.0 + (s - 0.5) * 0.09 * (1.0 - smoothstep(0.0004, 0.0015, px));
    diffuseColor.rgb *= 1.0 + (bodN(vQ * 60.0) - 0.5) * vec3(0.05, 0.1, 0.09);
  }
  if (bodHt != 0.0) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection;
    vec3 gr = sign(det) * (dFdx(bodHt) * r1 + dFdy(bodHt) * r2);
    normal = normalize(abs(det) * normal - gr);
  }
}
#endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  // skin lets light through: the edge of a shadow on it is soft and red, not a hard line
  #if NUM_DIR_LIGHTS > 0
  if (vK > 0.5 && vK < 1.5) {
    float nl = dot(normal, directionalLights[0].direction);
    float wr = max(0.0, (nl + 0.4) / 1.4) - max(0.0, nl);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.5, 0.36) * directionalLights[0].color * wr * 0.17 * RECIPROCAL_PI;
  }
  #endif
  float up = 0.55 + 0.45 * normal.y;
  float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * (up + rim * 0.8);
}`,
      );
  };
  m.customProgramCacheKey = () => 'bod';
  return m;
}
const BOD_MAT = BOD_mat(THREE.FrontSide),
  BOD_MAT2 = BOD_mat(THREE.DoubleSide); // skirts, open at the bottom
// the creases and strands are for the machines that can spare it (core.js applyQuality)
function BOD_quality() {
  const on = SET.quality !== 'low';
  for (const m of [BOD_MAT, BOD_MAT2]) {
    if (!!(m.defines && m.defines.BOD_DETAIL) === on) continue;
    m.defines = Object.assign({}, m.defines);
    if (on) m.defines.BOD_DETAIL = 1;
    else delete m.defines.BOD_DETAIL;
    m.needsUpdate = true;
  }
}

/* ---------------- lofts: skins drawn over a row of rings ----------------
   Rings run down the shape: [y, half width, front, back, shift x, shift z]. sub: rows put in between them */
function BOD_loft(rings, o = {}) {
  const n = o.n || 14,
    sub = o.sub || 2,
    p = o.p || 2,
    R = [];
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < sub; k++) {
      const t = k / sub,
        a = rings[Math.max(0, i - 1)],
        b = rings[i],
        c = rings[i + 1],
        d = rings[Math.min(rings.length - 1, i + 2)];
      R.push(
        [0, 1, 2, 3, 4, 5].map((j) => {
          const [A, B, C, D] = [a[j] || 0, b[j] || 0, c[j] || 0, d[j] || 0];
          if (o.lin || j === 0) return B + (C - B) * t;
          const v =
            0.5 *
            (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t);
          // (never past the rings it runs between: the curve would bulge at a sharp turn)
          return Math.min(Math.max(B, C) + 0.002, Math.max(Math.min(B, C) - 0.002, v));
        }),
      );
    }
  R.push([0, 1, 2, 3, 4, 5].map((j) => rings[rings.length - 1][j] || 0));
  const rows = R.length,
    pos = new Float32Array((rows * n + 2) * 3),
    ao = o.ao ? new Float32Array(rows * n + 2).fill(1) : null,
    idx = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2,
        s = Math.sin(a),
        c = Math.cos(a),
        k = p === 2 ? 1 : Math.pow(Math.abs(s) ** p + Math.abs(c) ** p, -1 / p),
        [y, rx, f, b, ox, oz] = R[i],
        e = (i * n + j) * 3;
      pos[e] = ox + s * k * rx;
      pos[e + 1] = y;
      pos[e + 2] = oz + c * k * (c > 0 ? f : b);
      if (o.warp) o.warp(pos, e, a, y);
      if (ao) ao[i * n + j] = o.ao(y, a);
      if (i < rows - 1) {
        const j1 = (j + 1) % n,
          q = i * n + j,
          r = i * n + j1;
        idx.push(q, q + n, r, q + n, r + n, r);
      }
    }
  const top = rows * n,
    bot = top + 1,
    T = R[0],
    B = R[rows - 1];
  pos.set([T[4], T[0], T[5]], top * 3);
  pos.set([B[4], B[0], B[5]], bot * 3);
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n;
    if (!o.openTop) idx.push(top, j, j1);
    if (!o.openEnd) idx.push(bot, (rows - 1) * n + j1, (rows - 1) * n + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (ao) g.userData.ao = ao;
  return g;
}

/* ---------------- the torso ----------------
   The outline (people.js BUILD.prof) gives its half width at each height; this rounds it into a chest, not a
   tube: squarer than an ellipse, the chest forward, the small of the back hollow, the seat behind. (The clothes,
   and the body armour in weapons.js, are laid on the same surface.) */
const BOD_front = (fem, y, x) =>
  fem
    ? 0.034 *
        BOD_g(y - 0.362, 0.062) *
        (x === undefined ? 1 : Math.min(1, BOD_g(Math.abs(x) - 0.066, 0.056))) +
      0.006 * BOD_g(y - 0.08, 0.09)
    : 0.014 * BOD_g(y - 0.39, 0.075) * (x === undefined ? 1 : 0.7 + 0.3 * BOD_g(Math.abs(x) - 0.075, 0.06)) +
      0.01 * BOD_g(y - 0.1, 0.1);
const BOD_back = (fem, y, x) =>
  0.012 * BOD_g(y - 0.42, 0.09) -
  0.012 * BOD_g(y - 0.17, 0.08) +
  (fem ? 0.034 : 0.024) * BOD_g(y + 0.035, 0.075) * (0.45 + 0.55 * BOD_g(Math.abs(x) - 0.07, 0.055));
function BOD_at(D, fem, y, a, d = 0) {
  const r = D.prof(y),
    s = Math.sin(a),
    c = Math.cos(a),
    k = Math.pow(Math.abs(s) ** 2.4 + Math.abs(c) ** 2.4, -1 / 2.4),
    x = s * k * (r + d);
  // (at the neck it is round again)
  const nk = BOD_st(0.6, 0.545, y),
    z = c * k * (r * (RIG.zs * (1 - 0.3 * BOD_st(0.45, 0.55, y)) + (1 - nk) * 0.42) + d);
  return [x, z + (c > 0 ? c * BOD_front(fem, y, x) : c * BOD_back(fem, y, x)) * nk];
}
function BOD_torso(D, fem, d, y0, y1, o = {}) {
  const n = 30,
    rows = o.rows || 20,
    rings = [];
  for (let i = 0; i <= rows; i++) rings.push([y1 + ((y0 - y1) * i) / rows, 1, 1, 1]);
  return BOD_loft(rings, {
    n,
    sub: 1,
    openTop: o.openTop,
    openEnd: o.openEnd,
    ao: o.ao,
    warp(pos, e, a, y) {
      // a hem hangs off the body: it stands out a touch, unevenly
      const h = o.hem ? BOD_st(y0 + 0.12, y0, y) : 0,
        w = h * ((o.hem || 0) * (0.6 + 0.4 * Math.sin(a * 3 + 1) * Math.sin(a * 5))),
        [x, z] = BOD_at(D, fem, y, a, d + w);
      pos[e] = x;
      pos[e + 2] = z;
    },
  });
}

/* a piece of cloth laid on the front of the torso (a pocket, a lapel, a tie, the shirt under an open jacket): rows
   of [height, left edge, right edge], in metres from the middle, d off the skin */
const BOD_strip = (key, D, fem, rows, d) =>
  geo(`bod:strip${key}${fem}`, () => {
    const n = 8,
      pos = [],
      idx = [],
      on = (y, x, e) => {
        let a = -Math.PI / 2,
          b = Math.PI / 2;
        for (let i = 0; i < 18; i++) {
          const m = (a + b) / 2;
          if (BOD_at(D, fem, y, m, e)[0] < x) a = m;
          else b = m;
        }
        return BOD_at(D, fem, y, (a + b) / 2, e);
      },
      R = [];
    for (let i = 0; i < rows.length - 1; i++)
      for (let k = 0; k < 4; k++) R.push(rows[i].map((v, j) => v + ((rows[i + 1][j] - v) * k) / 4));
    R.push(rows[rows.length - 1]);
    R.forEach(([y, x0, x1], i) => {
      for (let j = 0; j <= n; j++) {
        const x = x0 + ((x1 - x0) * j) / n,
          rim = j === 0 || j === n || i === 0 || i === R.length - 1,
          [X, Z] = on(y, x, d - (rim ? 0.004 : 0));
        pos.push(X, y, Z);
      }
      if (i)
        for (let j = 0; j < n; j++) {
          const q = (i - 1) * (n + 1) + j,
            w = q + n + 1;
          idx.push(q, w, q + 1, w, w + 1, q + 1);
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(rows[0][0] > rows[rows.length - 1][0] ? idx : idx.reverse());
    g.computeVertexNormals();
    return g;
  });

/* ---------------- limbs ---------------- */
const BOD_LIMB = {
  m: {
    thigh: [
      [0.05, 0.045, 0.045, 0.045],
      [0.02, 0.076, 0.08, 0.086],
      [-0.06, 0.081, 0.088, 0.092],
      [-0.16, 0.076, 0.085, 0.082],
      [-0.28, 0.064, 0.073, 0.064],
      [-0.38, 0.055, 0.061, 0.055],
      [-0.45, 0.0515, 0.057, 0.052],
      [-0.475, 0.0505, 0.055, 0.051],
    ],
    shin: [
      [0.05, 0.02, 0.025, 0.02],
      [0.035, 0.043, 0.047, 0.042],
      [0, 0.0515, 0.0555, 0.0515],
      [-0.05, 0.0515, 0.049, 0.057],
      [-0.1, 0.054, 0.045, 0.067],
      [-0.17, 0.05, 0.043, 0.064],
      [-0.26, 0.039, 0.039, 0.045],
      [-0.35, 0.032, 0.036, 0.037],
      [-0.41, 0.034, 0.038, 0.04],
      [-0.44, 0.03, 0.036, 0.04],
    ],
    upper: [
      [0.02, 0.016, 0.016, 0.016],
      [0.01, 0.037, 0.04, 0.04],
      [-0.016, 0.0505, 0.054, 0.053],
      [-0.05, 0.052, 0.055, 0.053],
      [-0.12, 0.0465, 0.052, 0.049],
      [-0.2, 0.041, 0.045, 0.044],
      [-0.26, 0.0385, 0.0405, 0.041],
      [-0.28, 0.038, 0.04, 0.0405],
    ],
    fore: [
      [0.04, 0.014, 0.014, 0.014],
      [0.028, 0.033, 0.034, 0.034],
      [0, 0.0388, 0.0405, 0.0408],
      [-0.05, 0.0425, 0.042, 0.041],
      [-0.11, 0.038, 0.038, 0.036],
      [-0.18, 0.029, 0.031, 0.029],
      [-0.24, 0.022, 0.028, 0.027],
      [-0.262, 0.019, 0.028, 0.026],
      [-0.28, 0.016, 0.026, 0.024],
    ],
  },
  f: {
    thigh: [
      [0.05, 0.045, 0.045, 0.045],
      [0.02, 0.078, 0.08, 0.088],
      [-0.06, 0.083, 0.086, 0.092],
      [-0.16, 0.075, 0.08, 0.08],
      [-0.28, 0.06, 0.066, 0.061],
      [-0.38, 0.05, 0.055, 0.051],
      [-0.45, 0.0465, 0.051, 0.0475],
      [-0.475, 0.0455, 0.0495, 0.0465],
    ],
    shin: [
      [0.05, 0.018, 0.022, 0.018],
      [0.035, 0.038, 0.042, 0.038],
      [0, 0.0465, 0.05, 0.0465],
      [-0.05, 0.0455, 0.0445, 0.051],
      [-0.1, 0.047, 0.04, 0.059],
      [-0.17, 0.044, 0.038, 0.056],
      [-0.26, 0.034, 0.034, 0.04],
      [-0.35, 0.028, 0.031, 0.033],
      [-0.41, 0.03, 0.034, 0.036],
      [-0.44, 0.027, 0.032, 0.036],
    ],
    upper: [
      [0.016, 0.012, 0.012, 0.012],
      [0.007, 0.029, 0.032, 0.032],
      [-0.016, 0.04, 0.043, 0.043],
      [-0.05, 0.0405, 0.043, 0.042],
      [-0.12, 0.0365, 0.041, 0.0395],
      [-0.2, 0.033, 0.0365, 0.036],
      [-0.26, 0.0315, 0.0335, 0.034],
      [-0.28, 0.031, 0.033, 0.0335],
    ],
    fore: [
      [0.036, 0.012, 0.012, 0.012],
      [0.024, 0.027, 0.028, 0.028],
      [0, 0.0318, 0.0335, 0.0338],
      [-0.05, 0.0345, 0.034, 0.033],
      [-0.11, 0.031, 0.031, 0.03],
      [-0.18, 0.024, 0.026, 0.024],
      [-0.24, 0.018, 0.024, 0.022],
      [-0.262, 0.016, 0.024, 0.021],
      [-0.28, 0.014, 0.022, 0.02],
    ],
  },
};
// a sock, showing between a trouser leg and a low shoe
const BOD_ANKLE = [
  [-0.33, 0.034, 0.038, 0.041],
  [-0.4, 0.034, 0.038, 0.041],
  [-0.44, 0.032, 0.038, 0.042],
];
// a bare limb; the insides of the thighs and the armpits see less light
const BOD_limb = (b, k, s = 0) =>
  geo(`bod:${b}${k}${s}`, () =>
    BOD_loft(
      k === 'ankle' ? BOD_ANKLE : BOD_LIMB[b][k].map((r) => [...r, -s * 0.036 * BOD_st(-0.05, 0.02, r[0])]),
      {
        n: 16,
        sub: 2,
        // (left open where the next part comes out of it, so no ring of shade gives the joint away)
        openEnd: k === 'thigh' || k === 'upper',
        ao: k === 'thigh' || k === 'upper' ? (y) => 1 - 0.3 * BOD_st(-0.14, 0.0, y) : undefined,
      },
    ),
  );
/* the same limb with cloth over it: d is how far off the skin it hangs at the top, d1 at the end, stopping at y1
   with a hem you can see the thickness of. taper < 1 lets a trouser leg fall straight instead of hugging the calf */
const BOD_sleeve = (b, k, d, d1, y1, straight = 0, s = 0) =>
  geo(`bod:${b}${k}:${d},${d1},${y1},${straight},${s}`, () => {
    const L = BOD_LIMB[b][k],
      out = [],
      at = (y) => {
        let i = 1;
        while (i < L.length - 1 && L[i][0] > y) i++;
        const A = L[i - 1],
          B = L[i],
          t = Math.min(1, Math.max(0, (y - A[0]) / (B[0] - A[0])));
        return [1, 2, 3].map((j) => A[j] + (B[j] - A[j]) * t);
      },
      y0 = L[0][0] + d,
      wide = at(k === 'shin' ? 0 : -0.1);
    const ys = [];
    for (const r of L) if (r[0] > y1 + 0.02) ys.push(r[0]);
    ys.push(y1);
    ys.forEach((y, i) => {
      const t = BOD_st(0, y1, y),
        e = d + (d1 - d) * t,
        w = at(y),
        s = straight * BOD_st(-0.02, -0.12, y);
      const r = w.map((v, j) => v * (1 - s) + wide[j] * s + e);
      // (the top of the shoulder leans in to the neck, s: which side)
      out.push([i ? y : y0, ...r, s ? -s * 0.036 * BOD_st(-0.05, 0.02, i ? y : y0) : 0]);
    });
    // the hem: turned in, dark inside
    const e = out[out.length - 1];
    out.push([y1 - 0.002, e[1] - 0.004, e[2] - 0.004, e[3] - 0.004]);
    out.push([y1 + 0.012, e[1] - 0.009, e[2] - 0.009, e[3] - 0.009]);
    const seed = k.length + d * 90;
    return BOD_loft(out, {
      n: 16,
      sub: 2,
      ao: (y, a) =>
        (k === 'thigh' || k === 'upper' ? 1 - 0.3 * BOD_st(-0.14, 0.0, y) : 1) *
        (y < y1 + 0.004 && y > y1 - 0.0025 ? 0.82 : 1),
      warp(pos, q, a, y) {
        // it breaks into folds behind the knee, inside the elbow and where it lands on the shoe
        const bend =
            k === 'thigh'
              ? BOD_g(y + 0.42, 0.07)
              : k === 'shin'
                ? BOD_g(y - 0.0, 0.07)
                : k === 'upper'
                  ? BOD_g(y + 0.24, 0.05)
                  : BOD_g(y, 0.05),
          land = k === 'shin' ? BOD_g(y - y1 - 0.03, 0.05) : 0,
          f = (bend * 0.6 + land) * 0.0042 * Math.sin(y * 150 + Math.sin(a * 2 + seed) * 1.6);
        const l = Math.hypot(pos[q], pos[q + 2]) || 1;
        pos[q] += (pos[q] / l) * f;
        pos[q + 2] += (pos[q + 2] / l) * f;
      },
    });
  });

/* ---------------- the neck: out of the shoulders' slope, up behind the jaw ---------------- */
const BOD_neck = (fem) =>
  geo('bod:neck' + fem, () => {
    const k = fem ? 0.84 : 1;
    return BOD_loft(
      [
        [0.735, 0.05 * k, 0.03, 0.055 * k, 0, -0.026],
        [0.69, 0.054 * k, 0.046 * k, 0.058 * k, 0, -0.018],
        [0.64, 0.055 * k, 0.05 * k, 0.057 * k, 0, -0.01],
        [0.6, 0.06 * k, 0.053 * k, 0.062 * k, 0, -0.006],
        [0.57, 0.078 * k, 0.062 * k, 0.074 * k, 0, -0.004],
        [0.54, 0.12 * k, 0.075 * k, 0.085 * k],
        [0.51, 0.14 * k, 0.08 * k, 0.085 * k],
      ],
      { n: 16, sub: 2, ao: (y, a) => 1 - 0.42 * BOD_st(0.6, 0.67, y) * (0.5 + 0.5 * Math.cos(a)) },
    );
  });

/* ---------------- shoes: lofted from heel to toe ----------------
   [distance forward, half width, height above the sole's top] */
const BOD_SHOE = {
  sneakers: [
    [-0.082, 0.016, 0.04],
    [-0.074, 0.03, 0.07],
    [-0.05, 0.037, 0.084],
    [-0.012, 0.039, 0.084],
    [0.025, 0.041, 0.07],
    [0.062, 0.045, 0.053],
    [0.1, 0.047, 0.041],
    [0.13, 0.042, 0.034],
    [0.152, 0.029, 0.026],
    [0.162, 0.012, 0.016],
  ],
  boots: [
    [-0.084, 0.018, 0.05],
    [-0.075, 0.033, 0.09],
    [-0.05, 0.04, 0.1],
    [-0.01, 0.042, 0.1],
    [0.028, 0.043, 0.082],
    [0.062, 0.046, 0.062],
    [0.1, 0.048, 0.052],
    [0.132, 0.044, 0.047],
    [0.154, 0.031, 0.036],
    [0.164, 0.014, 0.02],
  ],
  loafers: [
    [-0.08, 0.014, 0.035],
    [-0.072, 0.028, 0.055],
    [-0.048, 0.034, 0.06],
    [-0.01, 0.036, 0.055],
    [0.03, 0.038, 0.05],
    [0.066, 0.042, 0.043],
    [0.104, 0.042, 0.033],
    [0.138, 0.034, 0.025],
    [0.164, 0.02, 0.018],
    [0.174, 0.008, 0.01],
  ],
  foot: [
    [-0.066, 0.016, 0.03],
    [-0.056, 0.027, 0.055],
    [-0.03, 0.031, 0.075],
    [0.005, 0.032, 0.072],
    [0.045, 0.037, 0.048],
    [0.085, 0.043, 0.032],
    [0.115, 0.042, 0.022],
    [0.138, 0.034, 0.016],
    [0.15, 0.018, 0.01],
  ],
};
const BOD_FORE = new THREE.Matrix4().makeRotationX(-Math.PI / 2); // down the loft is forward, its front is up
const BOD_shoe = (kind) =>
  geo('bod:shoe' + kind, () =>
    BOD_loft(
      BOD_SHOE[kind].map(([z, w, h]) => [-z, w, h, 0.012]),
      { n: 14, sub: 1, p: 2.5 },
    ).applyMatrix4(BOD_FORE),
  );
// its sole: the same outline a little wider, h thick
const BOD_sole = (kind, h, w = 0.0035) =>
  geo(`bod:sole${kind},${h},${w}`, () => {
    const r = BOD_SHOE[kind].map(([z, x], i, A) => [
      -(z + (i === 0 ? -w : i === A.length - 1 ? w : 0)),
      x + w,
      h / 2,
      h / 2,
    ]);
    return BOD_loft(r, { n: 14, sub: 1, p: 7 }).applyMatrix4(BOD_FORE);
  });

/* ---------------- the head ----------------
   The face features were drawn on a round head half as wide again as a real one. That head's shape is still the
   base (hair, hats, ears and glasses all sit on it), but the head joint is scaled to a real head's measurements,
   and the face is sculpted into it. Everything below is in metres on the finished head: X from the middle, e up
   from the line of the eyes */
const BOD_HK = { m: new V3(0.655, 0.85, 0.77), f: new V3(0.63, 0.825, 0.745) };
const BOD_EY = -0.0105;
const BOD_EYE = { x: 0.0312, r: 0.0119 };
// how far forward the face stands off the plain head at (X, e)
function BOD_relief(X, e, fem) {
  const x = Math.abs(X);
  let d = 0;
  d -= 0.0092 * BOD_g(x - 0.0315, 0.0145) * BOD_g(e, 0.0095); // the eye sockets,
  d -= 0.0045 * BOD_g(x - 0.0145, 0.006) * BOD_g(e - 0.001, 0.009); // deepest by the nose
  d += (fem ? 0.0016 : 0.0036) * BOD_g(x - 0.026, 0.018) * BOD_g(e - 0.0185, 0.0068); // the brow
  d += 0.002 * BOD_g(x, 0.011) * BOD_g(e - 0.017, 0.008);
  // the nose: a ridge from between the eyes, higher and wider down to the tip, then under it
  const t = Math.min(1, Math.max(0, (0.008 - e) / 0.047)),
    end = BOD_st(-0.0505, -0.0425, e),
    H = (0.0035 + (fem ? 0.0125 : 0.0152) * Math.pow(t, 1.1)) * BOD_st(0.016, 0.002, e) * end;
  d += H * BOD_g(x, (fem ? 0.0052 : 0.0058) + 0.0034 * t);
  d += (fem ? 0.0062 : 0.0076) * BOD_g(x - (fem ? 0.0118 : 0.0135), 0.0052) * BOD_g(e + 0.0405, 0.0062); // its wings
  d += 0.0035 * BOD_g(x - 0.046, 0.015) * BOD_g(e + 0.019, 0.012); // cheekbones
  d -= (fem ? 0.0016 : 0.003) * BOD_g(x - 0.047, 0.014) * BOD_g(e + 0.053, 0.014);
  d += 0.0045 * BOD_g(x, 0.024) * BOD_g(e + 0.068, 0.017); // the teeth behind the lips
  // the fold from the wing of the nose to the corner of the mouth
  const u = Math.min(
    1,
    Math.max(0, ((x - 0.018) * 0.012 + (-0.043 - e) * 0.026) / (0.012 ** 2 + 0.026 ** 2)),
  );
  d -= 0.0013 * BOD_g(Math.hypot(x - 0.018 - u * 0.012, e + 0.043 + u * 0.026), 0.0034);
  // lips
  const m = Math.max(0, 1 - (x / BOD_LIPW(fem)) ** 2),
    f = fem ? 1.25 : 1;
  d += 0.0026 * f * m * BOD_g(e + 0.0642, 0.0036);
  d += 0.0036 * f * Math.pow(m, 0.7) * BOD_g(e + 0.0732, 0.0044);
  d -= 0.0022 * Math.pow(m, 0.3) * BOD_g(e + 0.0685, 0.0016);
  d -= 0.0032 * BOD_g(x, 0.014) * BOD_g(e + 0.0825, 0.0048); // under the lower one
  d += (fem ? 0.003 : 0.0058) * BOD_g(x, fem ? 0.013 : 0.018) * BOD_g(e + 0.096, 0.012); // the chin
  return d;
}
const BOD_LIPW = (fem) => (fem ? 0.0235 : 0.0255);
// a point of the head: a direction on the unit sphere (azimuth from the front, height) to where it is, in metres
function BOD_headAt(az, y, fem, out) {
  const K = fem ? BOD_HK.f : BOD_HK.m,
    r = Math.sqrt(Math.max(0, 1 - y * y)),
    P = headShape(Math.sin(az) * r, y, Math.cos(az) * r);
  out.set(P[0] * K.x, P[1] * K.y, P[2] * K.z);
  // a man's jaw is squarer at the corners
  if (!fem) out.x *= 1 + 0.05 * BOD_g(out.y + 0.085, 0.022);
  else out.x *= 1 - 0.04 * BOD_g(out.y + 0.09, 0.025);
  const w = BOD_st(0.1, 0.55, Math.cos(az));
  if (w > 0) out.z += w * BOD_relief(out.x, out.y - BOD_EY, fem);
  return out;
}
// the rows and columns of it: close together over the face (hd: 0 for low graphics, 1, 2 for high)
const BOD_grid = (hd) => {
  const ys = [],
    az = [],
    [a, b, c, f, k] = hd === 2 ? [8, 38, 5, 38, 18] : hd ? [7, 30, 4, 32, 14] : [6, 24, 4, 26, 12];
  for (let i = 1; i <= a; i++) ys.push(Math.cos((i / a) * Math.acos(0.32)));
  for (let i = 1; i <= b; i++) ys.push(0.32 - (i / b) * 1.12);
  for (let i = 1; i < c; i++) ys.push(-Math.cos((1 - i / c) * Math.acos(0.8)));
  const F = 0.86;
  for (let i = 0; i < f; i++) az.push(-F + (2 * F * i) / f);
  for (let i = 0; i < k; i++) az.push(F + ((2 * Math.PI - 2 * F) * i) / k);
  return [ys, az];
};
/* mix: how much of the lips', the dark's (nostrils), the blush's, a beard's and a goatee's colour each point has */
const BOD_head = (fem, hd) =>
  geo(`bod:head${fem}${hd}`, () => {
    const K = fem ? BOD_HK.f : BOD_HK.m,
      [ys, az] = BOD_grid(hd),
      n = az.length,
      rows = ys.length,
      pos = new Float32Array((rows * n + 2) * 3),
      mix = new Float32Array((rows * n + 2) * 5),
      ao = new Float32Array(rows * n + 2).fill(1),
      idx = [],
      P = new V3();
    const put = (i, a, y) => {
      BOD_headAt(a, y, fem, P);
      pos.set([P.x / K.x, P.y / K.y, P.z / K.z], i * 3);
      const x = Math.abs(P.x),
        e = P.y - BOD_EY,
        ff = BOD_st(0.2, 0.5, Math.cos(a)),
        side = BOD_st(-0.35, 0.05, Math.cos(a)),
        u = Math.min(1, x / BOD_LIPW(fem)),
        bow = 0.0009 * BOD_g(x - 0.006, 0.004) - 0.0008 * BOD_g(x, 0.003),
        up = 0.0068 * (1 - u ** 1.7) + bow,
        lo = 0.0092 * (1 - u ** 2.4),
        lip =
          ff *
          (u < 1
            ? BOD_st(up + 0.0018, up - 0.0012, e + 0.0685) * BOD_st(-lo - 0.0018, -lo + 0.0012, e + 0.0685)
            : 0),
        M = i * 5;
      mix[M] = lip;
      mix[M + 1] = ff * BOD_g(x - 0.0068, 0.0032) * BOD_g(e + 0.0478, 0.0026);
      mix[M + 2] =
        ff *
        (0.8 * BOD_g(x - 0.043, 0.017) * BOD_g(e + 0.028, 0.014) +
          0.7 * BOD_g(x, 0.012) * BOD_g(e + 0.036, 0.01));
      // where a beard grows: under the cheeks from the sideburns, the jaw, the chin and the upper lip
      const line = -0.03 - 0.022 * BOD_st(0.062, 0.03, x),
        jaw =
          BOD_st(line + 0.006, line - 0.01, e) *
          side *
          (1 - lip) *
          (1 - BOD_g(x, 0.017) * BOD_g(e + 0.049, 0.008)),
        inb = jaw * (1 - 0.6 * BOD_g(x, 0.013) * BOD_g(e + 0.0815, 0.0035));
      mix[M + 3] = inb * (e > -0.0445 && x < 0.02 ? 0 : 1);
      mix[M + 4] = mix[M + 3] * BOD_st(0.034, 0.026, x) * ff;
      ao[i] =
        (1 - 0.28 * BOD_g(x - 0.031, 0.016) * BOD_g(e - 0.004, 0.011) * ff) *
        (1 - 0.22 * BOD_g(x - 0.0155, 0.005) * BOD_g(e + 0.032, 0.014) * ff) *
        (1 - 0.3 * BOD_g(x, 0.012) * BOD_g(e + 0.053, 0.004) * ff) *
        (1 - 0.2 * BOD_g(x, 0.014) * BOD_g(e + 0.083, 0.004) * ff) *
        (1 - 0.34 * BOD_st(-0.098, -0.113, e));
    };
    ys.forEach((y, i) =>
      az.forEach((a, j) => {
        put(i * n + j, a, y);
        if (i < rows - 1) {
          const j1 = (j + 1) % n,
            q = i * n + j,
            r = i * n + j1;
          idx.push(q, q + n, r, q + n, r + n, r);
        }
      }),
    );
    const top = rows * n,
      bot = top + 1;
    put(top, 0, 1);
    put(bot, 0, -1);
    for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n;
      idx.push(top, j, j1, bot, (rows - 1) * n + j1, (rows - 1) * n + j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.mix = mix;
    g.userData.ao = ao;
    return g;
  });
// a full beard: its own layer over the jaw, thick at the chin and fading out at its edge
const BOD_beard = () =>
  geo('bod:beard', () => {
    const K = BOD_HK.m,
      H = BOD_head(false, 2),
      hp = H.attributes.position,
      hn = H.attributes.normal,
      w = H.userData.mix,
      pos = new Float32Array(hp.count * 3),
      I = H.index.array,
      idx = [];
    for (let i = 0; i < hp.count; i++) {
      const k = w[i * 5 + 3],
        e = hp.getY(i) * K.y - BOD_EY,
        x = Math.abs(hp.getX(i) * K.x),
        t =
          -0.0012 +
          k * (0.0062 + 0.007 * BOD_g(x, 0.03) * BOD_st(-0.075, -0.105, e)) +
          k * 0.0016 * HAIR_noise(hp.getX(i) * 240, hp.getY(i) * 120, hp.getZ(i) * 240);
      _bodV.set(hn.getX(i) / K.x, hn.getY(i) / K.y, hn.getZ(i) / K.z).normalize();
      pos[i * 3] = hp.getX(i) + (_bodV.x * t) / K.x;
      pos[i * 3 + 1] = hp.getY(i) + (_bodV.y * t) / K.y;
      pos[i * 3 + 2] = hp.getZ(i) + (_bodV.z * t) / K.z;
    }
    for (let j = 0; j < I.length; j += 3)
      if (w[I[j] * 5 + 3] > 0.12 || w[I[j + 1] * 5 + 3] > 0.12 || w[I[j + 2] * 5 + 3] > 0.12)
        idx.push(I[j], I[j + 1], I[j + 2]);
    // only the points it uses
    const map = new Map(),
      out = [];
    for (let j = 0; j < idx.length; j++) {
      let q = map.get(idx[j]);
      if (q === undefined) {
        q = out.length / 3;
        map.set(idx[j], q);
        out.push(pos[idx[j] * 3], pos[idx[j] * 3 + 1], pos[idx[j] * 3 + 2]);
      }
      idx[j] = q;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
const _bodV = new V3();
// a band laid on the face (brows, a moustache, the line of the mouth): points of [X, e, half height], standing off by d
const BOD_band = (key, fem, pts, d) =>
  geo(`bod:band${key}${fem}`, () => {
    const K = fem ? BOD_HK.f : BOD_HK.m,
      M = new THREE.Mesh(BOD_head(fem, 2)),
      rc = new THREE.Raycaster(),
      pos = [],
      idx = [];
    M.updateMatrixWorld();
    for (const [X, e, h] of pts)
      for (const [k, off] of [
        [1, -0.0008],
        [0.5, d * 0.8],
        [-0.5, d * 0.8],
        [-1, -0.0008],
      ]) {
        rc.set(new V3(X / K.x, (e + h * k + BOD_EY) / K.y, 1), new V3(0, 0, -1));
        const H = rc.intersectObject(M)[0];
        const p = H ? H.point : new V3(X / K.x, 0, 0.1);
        pos.push(p.x, p.y, p.z + off / K.z);
      }
    const flip = pts[0][0] > pts[pts.length - 1][0];
    for (let i = 0; i < pts.length - 1; i++)
      for (let j = 0; j < 3; j++) {
        const a = i * 4 + j,
          b = a + 1,
          c = a + 4,
          q = a + 5;
        if (flip) idx.push(a, c, b, b, c, q);
        else idx.push(a, b, c, b, q, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
const BOD_brow = (s, fem) =>
  BOD_band(
    'brow' + s,
    fem,
    (fem
      ? [
          [0.0135, 0.0165, 0.0018],
          [0.02, 0.0195, 0.0024],
          [0.029, 0.0225, 0.0022],
          [0.038, 0.0225, 0.0016],
          [0.0465, 0.0175, 0.0007],
        ]
      : [
          [0.0105, 0.0125, 0.0032],
          [0.018, 0.0148, 0.0044],
          [0.029, 0.0168, 0.0042],
          [0.0395, 0.0166, 0.0032],
          [0.0495, 0.0118, 0.0012],
        ]
    ).map(([x, e, h]) => [x * s, e, h]),
    0.0016,
  );
const BOD_mouth = (fem) =>
  BOD_band(
    'mouth',
    fem,
    [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((u) => [
      u * BOD_LIPW(fem) * 1.02,
      -0.0685 + 0.0008 * BOD_g(Math.abs(u) - 0.35, 0.3) - (Math.abs(u) === 1 ? 0.0004 : 0),
      0.0011 - Math.abs(u) * 0.0005,
    ]),
    0.0007,
  );
const BOD_tache = () =>
  BOD_band(
    'tache',
    false,
    [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((u) => [
      u * 0.0265,
      -0.0556 - 0.0072 * u * u,
      0.0052 - 0.0024 * u * u,
    ]),
    0.003,
  );
// long hair: a curtain from the temples round the back of the head, down over the shoulders (in the head's frame)
const BOD_mane = (len) =>
  geo('bod:mane' + len, () => {
    const n = 34,
      rows = 12,
      pos = [],
      idx = [],
      A = 1.32; // from the front, where it starts on each side
    for (let i = 0; i <= rows; i++)
      for (let k = 0; k < 2; k++)
        for (let j = 0; j <= n; j++) {
          const t = i / rows,
            a = A + ((2 * Math.PI - 2 * A) * j) / n,
            side = Math.abs(Math.sin(a)),
            back = Math.max(0, -Math.cos(a)),
            edge = Math.min(1, Math.min(j, n - j) / 4),
            wave = Math.sin(j * 1.9 + Math.sin(t * 5) * 0.8) * 0.0035 * (0.4 + t),
            // it narrows into the neck, then spreads where it meets the shoulders and the back
            r =
              0.97 +
              0.07 * Math.min(1, t * 6) -
              0.1 * Math.sin(Math.min(1, t * 1.6) * Math.PI) +
              0.1 * Math.max(0, t - 0.6) +
              wave * 6,
            th = k ? -0.02 * (0.3 + 0.7 * edge) * (1 - 0.75 * t) : 0,
            q = r + th * 6;
          pos.push(
            Math.sin(a) * HS.x * q * (1 + 0.1 * side * t),
            0.05 - (len * (0.72 + 0.28 * back) + 0.012 * Math.sin(j * 2.7)) * t,
            Math.cos(a) * HS.z * q - 0.012 - 0.02 * t * back + 0.02 * t * (1 - back),
          );
        }
    const W = n + 1,
      at = (i, k, j) => (i * 2 + k) * W + j;
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < n; j++) {
        idx.push(
          at(i, 0, j),
          at(i + 1, 0, j),
          at(i, 0, j + 1),
          at(i + 1, 0, j),
          at(i + 1, 0, j + 1),
          at(i, 0, j + 1),
        );
        idx.push(
          at(i, 1, j),
          at(i, 1, j + 1),
          at(i + 1, 1, j),
          at(i + 1, 1, j),
          at(i, 1, j + 1),
          at(i + 1, 1, j + 1),
        );
      }
    for (let i = 0; i < rows; i++) {
      idx.push(at(i, 0, 0), at(i, 1, 0), at(i + 1, 0, 0), at(i + 1, 0, 0), at(i, 1, 0), at(i + 1, 1, 0));
      idx.push(at(i, 0, n), at(i + 1, 0, n), at(i, 1, n), at(i + 1, 0, n), at(i + 1, 1, n), at(i, 1, n));
    }
    for (let j = 0; j < n; j++)
      idx.push(
        at(rows, 0, j),
        at(rows, 1, j),
        at(rows, 0, j + 1),
        at(rows, 1, j),
        at(rows, 1, j + 1),
        at(rows, 0, j + 1),
      );
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
// half an eyelid's sphere: the rim is the lid's edge
const BOD_LID = () =>
  geo('bod:lid', () => new THREE.SphereGeometry(1, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2));
const BOD_BALL = () => geo('bod:ball', () => new THREE.SphereGeometry(1, 12, 8));
const BOD_IRIS = () =>
  geo('bod:iris', () =>
    new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
  );
/* the eyes, on their own joint (they blink): a ball, the iris and pupil on its front, and two lids over it that
   meet at the corners, the way a real eye's shape comes about. add(geometry, colour, matrix, kind) */
function BOD_eyes(add, fem, SKIN, iris, y0) {
  const K = fem ? BOD_HK.f : BOD_HK.m,
    r = BOD_EYE.r,
    base = new V3(),
    un = new THREE.Matrix4().makeScale(1 / K.x, 1 / K.y, 1 / K.z);
  BOD_headAt(Math.asin(BOD_EYE.x / 0.079), BOD_EY / (HS.y * K.y), fem, base);
  const z = base.z + 0.0042 - r;
  for (const s of [1, -1]) {
    const C = un.clone().multiply(TM(s * BOD_EYE.x, BOD_EY - y0 * K.y, z, 0, s * 0.1, s * 0.07));
    const E = (g, c, m, kind = BOD_KIND.eye) => add(g, c, C.clone().multiply(m), kind);
    E(BOD_BALL(), 0xcdc5bc, TM(0, 0, 0, 0, 0, 0, [r * 1.16, r, r]));
    const at = (rad, d, k) => TM(0, 0.0004, r - d, 0, -s * 0.1, 0, [rad, rad, k]);
    E(BOD_IRIS(), shadeHex(iris, 0.5), at(0.0064, 0.0012, 0.0018));
    E(BOD_IRIS(), iris, at(0.0055, 0.0011, 0.0019));
    E(BOD_IRIS(), 0x050506, at(0.0026, 0.0009, 0.002));
    const R = r * 1.075,
      sc = [R * 1.2, R, R],
      upA = fem ? 0.38 : 0.27,
      loA = 0.36;
    E(BOD_LID(), shadeHex(SKIN, 0.9), TM(0, 0, 0, -upA, 0, 0, sc), BOD_KIND.skin);
    E(BOD_LID(), shadeHex(SKIN, 0.95), TM(0, 0, 0, Math.PI + loA, 0, 0, sc), BOD_KIND.skin);
    E(
      TOR(R, fem ? 0.0011 : 0.0006, Math.PI),
      0x120d0c,
      TM(0, 0, 0, Math.PI / 2 - upA, 0, 0, [1.2, 1, 1]),
      BOD_KIND.hair,
    );
    E(
      TOR(R, 0.0005, Math.PI),
      shadeHex(SKIN, 0.55),
      TM(0, 0, 0, Math.PI / 2 + loA, 0, 0, [1.2, 1, 1]),
      BOD_KIND.skin,
    );
  }
}
// dyes real cloth comes in: a pure bright colour on screen looks like a toy, and black cloth is a dark grey. Denim
// is a faded indigo whatever was picked
function BOD_dye(hex, denim) {
  const c = new THREE.Color(hex),
    h = c.getHSL({ h: 0, s: 0, l: 0 });
  if (denim && h.s > 0.15 && h.h > 0.5 && h.h < 0.72)
    return c.setHSL(0.587, Math.min(h.s, 0.36), Math.min(h.l * 0.8 + 0.04, 0.4)).getHex();
  return c.setHSL(h.h, Math.min(h.s, 0.7), Math.min(Math.max(h.l, 0.16), 0.84)).getHex();
}
// and skin: less orange than the swatches, and never so dark that the face is lost
function BOD_skin(hex) {
  const c = new THREE.Color(hex),
    h = c.getHSL({ h: 0, s: 0, l: 0 });
  return c
    .setHSL(h.h, h.s * (h.l > 0.5 ? 0.56 : 0.46), h.l > 0.5 ? 0.525 + (h.l - 0.5) * 0.6 : h.l * 0.87 + 0.09)
    .getHex();
}
BOD_quality();
