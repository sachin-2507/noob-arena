/* Realistic people, one file for every Noob Arena game that has them (the same bodies as Palmora's townsfolk; keep
   the copies in each game's js folder identical). Sets the global HUMAN:

     const P = HUMAN.make({ ...HUMAN.look(female), top: 'hoodie', topCol: 0x3a5a40 });
     scene.add(P.root);                    // feet on the root's floor, facing +z, about 1.75 m tall
     HUMAN.anim(P, dt, 'run', 6);          // idle walk run crouch ride drive sit air swim lie cheer hands
     HUMAN.near(P, dist < 20);             // a simpler body, without a shadow, for far away
     HUMAN.dispose(P);

   Each person is a rig of joints (P.hips, P.spine, P.head, P.legL.g/.knee, P.armL.g/.elbow, left is +x) and one
   skinned mesh, so one draw call; people with the same look share it. look.gear(add, kit) adds a game's own parts
   on any joint (see setLook's add). Needs THREE r149 as a global; works in scripts and modules alike. */
'use strict';
(() => {
  // every colour in here is worked out by hand, whatever colour management the game uses
  const CM = THREE.ColorManagement,
    CM0 = CM && CM.legacyMode;
  if (CM) CM.legacyMode = true;
  let LOD = 0; // 1 while building the far body
  const V3 = THREE.Vector3;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // a pick weighted by w (by Math.random, never the world's seeded one)
  function wpickR(a, w) {
    let t = 0;
    for (const x of w) t += x;
    let r = Math.random() * t;
    for (let i = 0; i < a.length; i++) if ((r -= w[i]) < 0) return a[i];
    return a[a.length - 1];
  }
  const sstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const BOD_KIND = { cloth: 0, skin: 1, hair: 2, eye: 3, leather: 4, metal: 5 };
  const BOD_g = (v, s) => Math.exp(-(v / s) * (v / s));
  const BOD_st = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  /* ---------------- the material ---------------- */
  const BOD_U = { fill: { value: 0 } };
  // a little light of their own after dark, so nobody is a black cut-out
  function BOD_mat(side) {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      side,
      envMapIntensity: 0.55,
    });
    m.userData.gore = { value: 0 };
    m.userData.goreC = { value: new THREE.Color(0.1, 0.008, 0.006) };
    m.userData.goreO = { value: new THREE.Vector3() };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uFill = BOD_U.fill;
      sh.uniforms.uGore = m.userData.gore;
      sh.uniforms.uGoreC = m.userData.goreC;
      sh.uniforms.uGoreO = m.userData.goreO;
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
uniform float uGore;
uniform vec3 uGoreC;
uniform vec3 uGoreO;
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
}
#ifdef BOD_DETAIL
// cloth at p: its height, and how much light its folds let in
vec2 bodCloth(vec3 p) {
  vec3 q = vec3(p.x + p.y * 0.7, p.y - p.x * 0.5, p.z - p.y * 0.6) * vec3(11.0, 13.0, 11.0);
  q += 1.5 * vec3(bodN(q * 0.4 + 3.0), bodN(q * 0.4 + 9.0), 0.0);
  float r = 2.0 * bodN(q) - 1.0;
  r = 1.0 - sqrt(r * r + 0.03);
  // long folds hanging from the shoulders and drawn across the back
  float dr = bodN(vec3(p.x * 19.0 + p.y * 6.0, p.y * 3.2 + 4.0, p.z * 19.0 - p.y * 5.0));
  dr = 1.0 - sqrt(pow(2.0 * dr - 1.0, 2.0) + 0.012);
  // it bunches where the body bends: behind the knees, over the shoes, at the waist, inside the elbows
  float arm = smoothstep(0.2, 0.23, abs(p.x));
  vec3 jd = (vec3(p.y) - mix(vec3(0.5, 0.13, 0.99), vec3(1.13, 0.9, 1.36), arm)) / vec3(0.1, 0.07, 0.07);
  float bun = min(1.0, dot(exp(-jd * jd), vec3(1.0, 1.2, 0.8)));
  float fo = 0.5 + 0.5 * sin(p.y * 62.0 + 5.0 * bodN(vec3(p.x * 15.0, p.y * 9.0, p.z * 15.0)) + p.x * 14.0);
  fo *= bun * (0.35 + 0.65 * bodN(p * vec3(26.0, 12.0, 26.0) + 2.0));
  return vec2(r * r * 0.0055 + bodN(q * 0.5 + 5.0) * 0.008 + dr * dr * 0.0085 + fo * 0.0055,
    1.0 - (0.3 * (1.0 - r * r) * 0.6 + 0.3 * bun * (1.0 - fo) + 0.2 * (1.0 - dr)) * 0.7);
}
#endif`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = vK < 0.5 ? 0.92 : vK < 1.5 ? 0.56 : vK < 2.5 ? 0.7 : vK < 3.5 ? 0.12 : vK < 4.5 ? 0.5 : 0.28;
roughnessFactor = mix(roughnessFactor, 0.34, bodWet * 0.8);`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float bodWet = 0.0;
if (uGore > 0.0) {
  // soaked patches with ragged edges and runs below them, a thin brown stain round each, fine spatter
  vec3 gq = vQ + uGoreO;
  float g0 = bodN(gq * 6.5 + 7.0) * 0.5 + bodN(gq * vec3(21.0, 11.0, 21.0)) * 0.3;
  float g1 = g0 + bodN(gq * 58.0) * 0.12 + bodN(gq * vec3(74.0, 9.0, 74.0) + 5.0) * 0.12;
  // (not a mask of it: on the head it runs down from the mouth and one temple)
  g1 -= smoothstep(1.4, 1.5, vQ.y) * 0.1;
  float g2 = bodN(gq * 62.0 + 40.0) * smoothstep(0.42, 0.56, g0);
  float gT = 0.76 - uGore * 0.3;
  bodWet = max(smoothstep(gT, gT + 0.045, g1), smoothstep(0.8, 0.86, g2) * 0.85);
  float stain = smoothstep(gT - 0.09, gT + 0.02, g1);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.34, 0.27), stain * 0.8);
  float dirt = bodN(vQ * 7.0 + 20.0) * 0.6 + bodN(vQ * 26.0 + 3.0) * 0.4;
  diffuseColor.rgb *= 1.0 - uGore * 0.55 * smoothstep(0.35, 0.75, dirt);
  if (vK > 0.5 && vK < 1.5) {
    // dead skin: bruised and blotched, dark veins under it
    float m1 = bodN(gq * 11.0 + 3.0) * 0.6 + bodN(gq * 34.0) * 0.4;
    diffuseColor.rgb *= mix(vec3(1.06, 1.0, 0.9), vec3(0.5, 0.44, 0.46), smoothstep(0.4, 0.74, m1));
    float ve = abs(bodN(gq * vec3(24.0, 13.0, 24.0) + 11.0) - 0.5);
    diffuseColor.rgb *= mix(vec3(0.72, 0.74, 0.8), vec3(1.0), smoothstep(0.0, 0.05, ve + bodN(gq * 9.0) * 0.05));
  }
  if (vK < 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, uGoreC * (0.55 + 0.7 * bodN(vQ * 60.0)), bodWet * 0.92);
  else bodWet = 0.0;
}`,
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
  vec2 bodD = vec2(0.0);
  if (vK < 0.5) {
    if (px < 0.03) {
      float nearK = 1.0 - smoothstep(0.01, 0.03, px);
      vec2 h0 = bodCloth(vQ);
      bodD = (vec2(bodCloth(vQ + dFdx(vQ)).x, bodCloth(vQ + dFdy(vQ)).x) - h0.x) * nearK;
      diffuseColor.rgb *= mix(0.86, h0.y, nearK);
      diffuseColor.rgb *= 0.86 + 0.28 * bodN(vQ * 17.0 + 30.0);
      float weave = bodN(vQ * vec3(620.0, 620.0, 620.0));
      diffuseColor.rgb *= 1.0 + (weave - 0.5) * 0.22 * (1.0 - smoothstep(0.0005, 0.002, px));
    } else diffuseColor.rgb *= 0.86;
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
  if (vK > 0.5) bodD = vec2(dFdx(bodHt), dFdy(bodHt));
  if (bodD != vec2(0.0)) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection;
    vec3 gr = sign(det) * (bodD.x * r1 + bodD.y * r2);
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
  const BOD_MAT = BOD_mat(THREE.FrontSide);
  const BOD_MAT2 = BOD_mat(THREE.DoubleSide);
  // skirts, open at the bottom
  // the creases and strands are for the machines that can spare it (quality())
  /* ---------------- lofts: skins drawn over a row of rings ----------------
   Rings run down the shape: [y, half width, front, back, shift x, shift z]. sub: rows put in between them */
  function BOD_loft(rings, o = {}) {
    const n = LOD ? Math.max(6, Math.round((o.n || 14) * 0.55)) : o.n || 14,
      sub = LOD ? 1 : o.sub || 2,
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
              (2 * B +
                (C - A) * t +
                (2 * A - 5 * B + 4 * C - D) * t * t +
                (3 * B - A - 3 * C + D) * t * t * t);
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
      : 0.014 *
          BOD_g(y - 0.39, 0.075) *
          (x === undefined ? 1 : 0.7 + 0.3 * BOD_g(Math.abs(x) - 0.075, 0.06)) +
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
      rows = LOD ? Math.max(2, (o.rows || 20) >> 1) : o.rows || 20,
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
  const BOD_FORE = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  // down the loft is forward, its front is up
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
      [a, b, c, f, k] = LOD
        ? [4, 14, 3, 14, 8]
        : hd === 2
          ? [8, 38, 5, 38, 18]
          : hd
            ? [7, 30, 4, 32, 14]
            : [6, 24, 4, 26, 12];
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
    geo('bod:lid', () => new THREE.SphereGeometry(1, 14 >> LOD, 4 >> LOD, 0, Math.PI * 2, 0, Math.PI / 2));
  const BOD_BALL = () => geo('bod:ball', () => new THREE.SphereGeometry(1, 12 >> LOD, 8 >> LOD));
  const BOD_IRIS = () =>
    geo('bod:iris', () =>
      new THREE.SphereGeometry(1, 12 >> LOD, 4 >> LOD, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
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
  const SKINS = [0xf7dcc8, 0xedc3a3, 0xd9a47d, 0xb97c55, 0x8f5b3c, 0x5f3b27];
  const HAIR_COLS = [
    0x15100e, 0x3b2416, 0x6b4425, 0xa8743c, 0xd9b66f, 0xe9e2d3, 0x9a2b1f, 0xd94f8a, 0x3a6ff7, 0x35c18d,
    0x8e5cf2, 0xff8a3d,
  ];
  const LONG_SLEEVE = { hoodie: 1, jacket: 1, suit: 1, silks: 1 };
  const SHORT_SLEEVE = { tee: 1, polo: 1, hawaii: 1 };
  const FULL_LEG = { jeans: 1, trousers: 1, cargo: 1, breeches: 1 };
  function defaultLook(fem) {
    return {
      body: fem ? 'f' : 'm',
      skin: 2,
      hair: fem ? 'long' : 'short',
      hairCol: 1,
      beard: 'none',
      top: 'tee',
      topCol: 0xffffff,
      bottom: fem ? 'shorts' : 'jeans',
      botCol: 0x2d6cdf,
      shoes: 'sneakers',
      shoeCol: 0xffffff,
      hat: 'none',
      hatCol: 0x1d1f22,
      glasses: 'none',
      jewel: 'none',
      eyeCol: EYE_COLS[0],
    };
  }
  // the clothes colours townspeople wear (the shop's CLOTH_COLS stay for the player): neutrals, then the muted
  // colours real clothes come in, then what goes with each kind of trousers and shoes
  const PED_NEUTRALS = [
    0xffffff, 0xf2f0ea, 0x1d1f22, 0x2b2d31, 0x4a4d52, 0x6e7378, 0xa9adb1, 0x1f2a44, 0x2c3e5c, 0xd8cbb0,
    0xc8b894, 0x8b7d65, 0x4b5320, 0x5a3e2b,
  ];
  const PED_COLOURS = [
    0x8c1c2b, 0xb23a48, 0x2f6d4f, 0x3f7cac, 0x87b5d6, 0xd9a441, 0xc46a4f, 0xe8a0a8, 0x6b4f8a, 0x2a7f8a,
    0xe56b4e, 0xd62f3f, 0x2d6cdf, 0xffd23f,
  ];
  const PED_BOTTOMS = {
    jeans: [0x2a3f66, 0x3b5a8a, 0x5b7fae, 0x1f2b44, 0x2a3f66, 0x1d1f22, 0x4a4d52],
    trousers: [0x1d1f22, 0x2b2d31, 0x4a4d52, 0x1f2a44, 0xc8b894, 0x8b7d65],
    cargo: [0x4b5320, 0x6b6a4a, 0xc8b894, 0x4a4d52, 0x1d1f22],
    shorts: [0xc8b894, 0x3b5a8a, 0x1f2a44, 0x6e7378, 0x1d1f22, 0x4b5320, 0xf2f0ea, 0x87b5d6],
    skirt: [0x1d1f22, 0x1f2a44, 0x8c1c2b, 0xd8cbb0, 0x3b5a8a, 0x6e7378, 0x2f6d4f],
    swim: [0x2d6cdf, 0xd62f3f, 0x22a6b3, 0xf28b1d, 0x1d1f22, 0x2fa84f, 0x1f2a44],
  };
  const PED_SHOES = {
    sneakers: [0xffffff, 0xffffff, 0xf2f0ea, 0x1d1f22, 0x6e7378, 0x1f2a44, 0xd62f3f],
    boots: [0x5a3e2b, 0x1d1f22, 0x8b5a2b, 0x3b2a1e],
    sandals: [0x5a3e2b, 0x1d1f22, 0x8b5a2b, 0xd8cbb0],
    loafers: [0x5a3e2b, 0x1d1f22, 0x3b2a1e],
  };
  function randomLook() {
    const fem = Math.random() < 0.5;
    const L = defaultLook(fem);
    L.skin = randi(0, SKINS.length - 1);
    L.hair = pick(
      fem
        ? ['long', 'ponytail', 'bun', 'bob', 'curly', 'braids', 'afro']
        : ['short', 'buzz', 'quiff', 'spiky', 'bald', 'curly', 'afro', 'short'],
    );
    // hair and eye colours as they really go with the skin: dark skins with black or dark brown hair and brown
    // eyes, blonde, red and light eyes only among the lighter ones; a few grey heads, the odd dyed one
    const sk = L.skin,
      hr = Math.random();
    L.hairCol =
      hr < 0.08
        ? 5
        : hr < 0.105
          ? randi(7, HAIR_COLS.length - 1)
          : sk >= 4
            ? wpickR([0, 1], [5, 1])
            : sk === 3
              ? wpickR([0, 1, 2], [5, 4, 1])
              : sk === 2
                ? wpickR([0, 1, 2, 3], [4, 4, 2, 0.5])
                : wpickR([0, 1, 2, 3, 4, 6], [1.5, 3, 3, 2, 2, 0.8]);
    L.eyeCol =
      EYE_COLS[
        sk >= 3
          ? wpickR([0, 1], [4, 6])
          : sk === 2
            ? wpickR([0, 1, 2, 3, 4, 6], [5, 2, 1.5, 1, 0.5, 0.5])
            : wpickR([0, 1, 2, 3, 4, 5, 6, 7], [3, 1, 1.5, 0.5, 1, 0.5, 2.5, 1])
      ];
    if (!fem && Math.random() < 0.3) L.beard = pick(['stubble', 'full', 'goatee', 'mustache']);
    L.top = pick(
      fem
        ? ['tee', 'tank', 'dress', 'hawaii', 'hoodie', 'polo']
        : ['tee', 'tee', 'tank', 'polo', 'hawaii', 'hoodie', 'jacket', 'suit'],
    );
    // dressed like a real street crowd: mostly black, white, greys, navy, beige, olive and brown, some colour
    L.topCol =
      L.top === 'suit'
        ? pick([0x1d1f22, 0x2b2d31, 0x4a4d52, 0x1f2a44, 0x6e7378, 0xc8b894])
        : L.top === 'hawaii' || L.top === 'dress' || Math.random() < 0.38
          ? pick(PED_COLOURS)
          : pick(PED_NEUTRALS);
    L.bottom = pick(
      fem ? ['shorts', 'skirt', 'jeans', 'trousers'] : ['jeans', 'shorts', 'cargo', 'trousers', 'swim'],
    );
    if (L.top === 'suit') L.bottom = 'trousers';
    L.botCol = L.top === 'suit' ? L.topCol : pick(PED_BOTTOMS[L.bottom]);
    L.shoes = pick(['sneakers', 'sneakers', 'boots', 'sandals', 'loafers']);
    L.shoeCol = pick(PED_SHOES[L.shoes]);
    if (Math.random() < 0.25) L.hat = pick(['cap', 'beanie', 'sunhat', 'fedora']);
    L.hatCol =
      L.hat === 'sunhat'
        ? pick([0xe8dcc0, 0xd8c39a, 0xf2f0ea, 0x1d1f22])
        : L.hat === 'fedora'
          ? pick([0x2b2d31, 0x5a3e2b, 0x8b7d65, 0xc8b894])
          : Math.random() < 0.7
            ? pick(PED_NEUTRALS)
            : pick(PED_COLOURS);
    if (Math.random() < 0.3) L.glasses = pick(['shades', 'aviator', 'round']);
    return L;
  }
  /* ---------------- the characters ----------------
   Everyone is a small rig of joints (hips, spine, head, arms, legs). setLook() shapes the body, face, hair and
   clothes (body.js has the shapes and the material), then merges the parts on each joint into one mesh whose
   vertices carry their colour and what they are made of, so a whole crowd stays cheap to draw. */
  // real eye colours (they included pink, purple, orange and cyan, so townspeople had anime eyes): brown first,
  // as most people's are, then dark brown, hazel, amber, green, grey-green, blue and grey
  const EYE_COLS = [0x6b4426, 0x3b2414, 0x8a6a3a, 0xa8742c, 0x5b7f4a, 0x7d8a6a, 0x4f7fb8, 0x7d8b98];
  const PMAT_FLAT = new THREE.MeshBasicMaterial({ vertexColors: true });
  const GOLD_C = 0xd9a13a;
  const shadeHex = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();
  const mixHex = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
  /* shared shapes, built once */
  const GEO = {};
  const geo = (key, fn) => GEO[LOD + key] || (GEO[LOD + key] = fn());
  const SPH = (d = 1) =>
    geo(
      'sph' + d,
      () =>
        new THREE.SphereGeometry(
          1,
          LOD ? [6, 9, 14][d] : [10, 14, 28][d],
          LOD ? [4, 6, 9][d] : [7, 10, 18][d],
        ),
    );
  // capsules hang from their top; thin ones (lashes, thumbs, straps) get far fewer triangles
  const CAPG = (r, len) =>
    geo(`cap${r},${len}`, () =>
      new THREE.CapsuleGeometry(
        r,
        len,
        LOD ? 1 : r < 0.015 ? 2 : 4,
        LOD ? (r < 0.015 ? 4 : 6) : r < 0.015 ? 6 : 12,
      ).translate(0, -len / 2, 0),
    );
  const CONE = () => geo('cone', () => new THREE.ConeGeometry(1, 1, LOD ? 6 : 12).translate(0, 0.5, 0));
  // base at 0, tip at +y
  const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, LOD ? 9 : 20));
  const TOR = (r, t, arc) =>
    geo(
      `tor${r},${t},${arc}`,
      () => new THREE.TorusGeometry(r, t, LOD ? 3 : 4, (r < 0.05 ? 14 : 24) >> LOD, arc || Math.PI * 2),
    );
  /* A real ear (they were small blobs sunk in the skull, 4 mm proud of it): the auricle's outline, wide at the
   top and narrowing to the lobe, a thin plate with a rounded rim (the helix); it leans back and stands out from
   the head at the back as real ears do, with the shaded bowl (concha) inside it. Built in the ear's own frame
   (u back, v up, w out from the head) and put on side s; the right ear is the left one mirrored, which turns
   its triangles inside out, so their order is flipped back. */
  const EARG = (s, part) =>
    geo(`ear${s}${part}`, () => {
      let g;
      if (part === 'shell') {
        const sh = new THREE.Shape();
        sh.moveTo(0.004, 0.026);
        sh.quadraticCurveTo(0.008, 0.037, 0.022, 0.036); // over the top
        sh.quadraticCurveTo(0.037, 0.03, 0.034, 0.006); // down the back
        sh.quadraticCurveTo(0.031, -0.016, 0.02, -0.026);
        sh.quadraticCurveTo(0.015, -0.037, 0.007, -0.032); // round the lobe
        sh.quadraticCurveTo(0.0, -0.027, 0.002, -0.016);
        sh.lineTo(0.004, 0.026); // up the front, where it joins the head
        g = new THREE.ExtrudeGeometry(sh, {
          depth: 0.004,
          bevelEnabled: true,
          bevelThickness: 0.003,
          bevelSize: 0.0025,
          bevelSegments: 1,
          curveSegments: 3,
        });
      } else
        g = new THREE.CircleGeometry(1, 10)
          .scale(0.009, 0.013, 1)
          .translate(0.014, -0.003, 0.0075)
          .toNonIndexed();
      g.deleteAttribute('uv');
      g.applyMatrix4(
        new THREE.Matrix4()
          .makeTranslation(s * 0.108, -0.026, -0.012) // from the eyes' level down to the nose's, below the sideburns
          .multiply(new THREE.Matrix4().makeBasis(new V3(0, 0, -1), new V3(0, 1, 0), new V3(s, 0, 0)))
          .multiply(new THREE.Matrix4().makeRotationY(-0.6)) // stands out at the back
          .multiply(new THREE.Matrix4().makeRotationZ(-0.25)), // leans back
      );
      if (s < 0)
        for (const a of Object.values(g.attributes)) {
          const n = a.itemSize,
            arr = a.array;
          for (let t = 0; t < arr.length; t += 3 * n)
            for (let k = 0; k < n; k++) {
              const tmp = arr[t + n + k];
              arr[t + n + k] = arr[t + 2 * n + k];
              arr[t + 2 * n + k] = tmp;
            }
        }
      return g;
    });
  // a flat patch for a print laid over clothes (a camouflage blotch): seven triangles, facing out along +z
  const BLOT = () => geo('blot', () => new THREE.CircleGeometry(1, 7));
  const DOME = (k) =>
    geo('dome' + k, () => new THREE.SphereGeometry(1, 28 >> LOD, 12 >> LOD, 0, Math.PI * 2, 0, Math.PI * k));
  const prof = (pts) => (y) => {
    if (y <= pts[0][1]) return pts[0][0];
    for (let i = 1; i < pts.length; i++)
      if (y <= pts[i][1]) {
        const a = pts[i - 1],
          b = pts[i],
          t = (y - a[1]) / (b[1] - a[1]);
        return a[0] + (b[0] - a[0]) * t * t * (3 - 2 * t);
      }
    return pts[pts.length - 1][0];
  };
  function lathe(rf, y0, y1, n, zs, close0, close1) {
    const pts = [];
    if (close0) pts.push(new THREE.Vector2(0.0001, y0));
    for (let i = 0; i <= n; i++) {
      const y = y0 + ((y1 - y0) * i) / n;
      pts.push(new THREE.Vector2(Math.max(0.0001, rf(y)), y));
    }
    if (close1) pts.push(new THREE.Vector2(0.0001, y1 + 0.004));
    return new THREE.LatheGeometry(pts, 32 >> LOD).scale(1, 1, zs);
  }
  // the two builds: torso profile [radius, height] and limb sizes
  const BUILD = {
    m: {
      prof: prof([
        [0.14, -0.08],
        [0.155, 0.0],
        [0.145, 0.12],
        [0.135, 0.22],
        [0.155, 0.32],
        [0.185, 0.43],
        [0.199, 0.49],
        [0.184, 0.532],
        [0.11, 0.572],
        [0.06, 0.598],
      ]),
      topY: 0.598,
      legX: 0.08,
      shX: 0.195,
      thighR: 0.066,
      shinR: 0.048,
      upR: 0.043,
      foR: 0.037,
    },
    f: {
      prof: prof([
        [0.158, -0.08],
        [0.172, 0.0],
        [0.138, 0.14],
        [0.122, 0.24],
        [0.142, 0.33],
        [0.152, 0.4],
        [0.165, 0.48],
        [0.153, 0.522],
        [0.09, 0.565],
        [0.05, 0.59],
      ]),
      topY: 0.59,
      legX: 0.08,
      shX: 0.165,
      thighR: 0.064,
      shinR: 0.048,
      upR: 0.036,
      foR: 0.032,
    },
  };
  const RIG = {
    hipY: 0.95,
    thigh: 0.45,
    shin: 0.42,
    shY: 0.5,
    up: 0.27,
    fo: 0.25,
    neckY: 0.62,
    headUp: 0.165,
    zs: 0.68,
  };
  const HS = new V3(0.122, 0.142, 0.13);
  // head size

  // the head: a round skull (as before) over a lower face shaped after a real one.
  // A keyed curve through (s, v) points: cubic Hermite with finite-difference tangents, so it has no flat steps
  function HEAD_curve(pts) {
    const n = pts.length,
      m = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(n - 1, i + 1)];
        return (b[1] - a[1]) / (b[0] - a[0]);
      });
    m[0] = 0; // eases out of the round skull, so there is no crease where the shaping starts
    return (s) => {
      if (s <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < n; i++)
        if (s <= pts[i][0]) {
          const a = pts[i - 1],
            b = pts[i],
            h = b[0] - a[0],
            t = (s - a[0]) / h,
            t2 = t * t,
            t3 = t2 * t;
          return (
            (2 * t3 - 3 * t2 + 1) * a[1] +
            (t3 - 2 * t2 + t) * h * m[i - 1] +
            (-2 * t3 + 3 * t2) * b[1] +
            (t3 - t2) * h * m[i]
          );
        }
      return pts[n - 1][1];
    };
  }
  /* the lower head after a real one: the cheeks carry down to a jaw angle below the ears, the jawline runs
   from there forward and down to a rounded chin that sits a little forward, under the lower lip, and the
   underside of the jaw rises back to the neck. Each ring of the sphere below the eyes becomes a section of
   the face: its front edge follows the face's profile, its back edge the back of the skull and jaw, and it
   tilts (front low, back high) the further down it is. Offsets from the sphere, keyed by how far down it is */
  const HEAD_K = {
    fz: HEAD_curve([
      [0, 0],
      [0.2, -0.013],
      [0.4, 0.01],
      [0.55, 0.057],
      [0.7, 0.138],
      [0.82, 0.233],
      [0.92, 0.31],
      [1, 0.35],
    ]),
    fy: HEAD_curve([
      [0, 0],
      [0.2, 0],
      [0.4, -0.01],
      [0.55, -0.025],
      [0.7, -0.05],
      [0.82, -0.058],
      [0.92, -0.048],
      [1, 0.05],
    ]),
    bz: HEAD_curve([
      [0, 0],
      [0.2, 0.013],
      [0.4, 0.02],
      [0.55, 0.043],
      [0.7, 0.122],
      [0.82, 0.217],
      [0.92, 0.29],
      [1, 0.35],
    ]),
    by: HEAD_curve([
      [0, 0],
      [0.2, 0],
      [0.4, 0],
      [0.55, 0.005],
      [0.7, 0.03],
      [0.82, 0.08],
      [0.92, 0.13],
      [1, 0.05],
    ]),
    w: HEAD_curve([
      [0, 1],
      [0.2, 0.93],
      [0.4, 0.925],
      [0.55, 0.94],
      [0.7, 0.97],
      [0.82, 0.97],
      [0.92, 0.98],
      [1, 0.98],
    ]),
    nar: HEAD_curve([
      [0, 0],
      [0.4, 0],
      [0.55, 0.06],
      [0.7, 0.2],
      [0.82, 0.36],
      [0.92, 0.42],
      [1, 0.42],
    ]),
  };
  function headShape(x, y, z) {
    if (y < 0.1) {
      const s = Math.min(1, (0.1 - y) / 1.1),
        r = Math.hypot(x, z),
        cx = r > 1e-6 ? x / r : 0,
        cz = r > 1e-6 ? z / r : 0,
        K = HEAD_K;
      const zf = r + K.fz(s),
        zb = -r + K.bz(s),
        yf = y + K.fy(s),
        yb = y + K.by(s);
      const f = Math.max(0, cz);
      x = cx * r * K.w(s) * (1 - K.nar(s) * f * f);
      z = (zf + zb) / 2 + (cz * (zf - zb)) / 2;
      y = yf + ((yb - yf) * (1 - cz)) / 2;
    }
    return [x * HS.x, y * HS.y, z * HS.z];
  }
  function shapedSphere(g) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...headShape(pos.getX(i), pos.getY(i), pos.getZ(i)));
    g.computeVertexNormals();
    return g;
  }
  const HEADG = () => geo('head', () => shapedSphere(new THREE.SphereGeometry(1, 32, 24)));
  // glasses' arms (for the left side; the right is mirrored): hinge, over the ear's root, behind the ear
  const GLASS_ARM = [
    [new V3(0.096, -0.006, 0.112), new V3(0.122, -0.004, -0.015)],
    [new V3(0.122, -0.004, -0.015), new V3(0.109, -0.034, -0.038)],
  ];
  /* Hair after real hair. Each style's base is a shell grown on the head (the shaped head, so it fits the jaw and
   nape): it starts at a real hairline (forehead, temples, sideburns in front of the ear, over the ear, down
   behind it to the nape), thins to nothing at that edge as real hair does, and is fullest on top. It was one
   cap 1.2 cm thick all round, cut by a slanted plane, with cones for every fringe, sideburn and tuft.
   Hairlines: for each angle round from the front (degrees), the lowest point the hair reaches (unit head
   height: 1 is the crown, 0 the eyes' level) */
  const HAIR_LINE = {
    std: HEAD_curve([
      [0, 0.5],
      [26, 0.47],
      [50, 0.38],
      [68, 0.18],
      [77, -0.12],
      [86, -0.18],
      [92, 0.1],
      [112, 0.08],
      [124, -0.2],
      [150, -0.42],
      [180, -0.48],
    ]),
    // a bob: bangs cut straight above the brows, and the hair down over the ears to the jaw all round
    bangs: HEAD_curve([
      [0, 0.21],
      [30, 0.2],
      [52, 0.12],
      [66, -0.25],
      [80, -0.84],
      [180, -0.86],
    ]),
    // long hair parted in the middle: the forehead shows, the hair falls over the temples and the ears
    long: HEAD_curve([
      [0, 0.5],
      [22, 0.44],
      [44, 0.2],
      [64, -0.35],
      [84, -0.84],
      [180, -0.86],
    ]),
  };
  const HAIR_SHELLS = {
    buzz: { line: 'std', top: 0.004, edgeF: 0.002, edgeS: 0.0015 },
    short: { line: 'std', top: 0.024, edgeF: 0.01, edgeS: 0.003, lift: 0.009, comb: 0.0025, seg: [56, 30] },
    tight: { line: 'std', top: 0.008, edgeF: 0.004, edgeS: 0.002, comb: 0.0012, seg: [44, 26] }, // pulled into a tie
    spiky: { line: 'std', top: 0.014, edgeF: 0.007, edgeS: 0.003, comb: 0.002, seg: [48, 26] },
    curly: { line: 'std', top: 0.022, edgeF: 0.012, edgeS: 0.006, noise: 0.024, nf: 140, seg: [72, 44] },
    bob: { line: 'bangs', top: 0.016, edgeF: 0.007, edgeS: 0.009, hang: 0.014, comb: 0.002, seg: [48, 28] },
    long: { line: 'long', top: 0.014, edgeF: 0.005, edgeS: 0.007, hang: 0.011, comb: 0.002, seg: [48, 28] },
  };
  // cheap smooth noise for curls: three crossed waves
  const HAIR_noise = (x, y, z) =>
    Math.sin(x * 1.7 + Math.sin(y * 2.3)) * Math.sin(y * 1.9 + z * 1.3) * Math.sin(z * 2.1 + x * 0.7);
  // the sphere's seam and the squeezed hairline leave copies of a vertex with different normals: share them
  function HAIR_weld(g) {
    const p = g.attributes.position,
      n = g.attributes.normal,
      M = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
      (M.get(k) || M.set(k, []).get(k)).push(i);
    }
    const v = new V3();
    for (const list of M.values()) {
      if (list.length < 2) continue;
      v.set(0, 0, 0);
      for (const i of list) {
        v.x += n.getX(i);
        v.y += n.getY(i);
        v.z += n.getZ(i);
      }
      v.normalize();
      for (const i of list) n.setXYZ(i, v.x, v.y, v.z);
    }
  }
  const HAIRSHELL = (kind) =>
    geo('hair:' + kind, () => {
      const o = HAIR_SHELLS[kind],
        line = HAIR_LINE[o.line],
        [ws, hs] = (o.seg || [44, 28]).map((x) => (LOD ? x >> 1 : x));
      const g = new THREE.SphereGeometry(1, ws, hs, -Math.PI / 2),
        pos = g.attributes.position,
        clamped = new Uint8Array(pos.count),
        P = new V3(),
        N = new V3();
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        const az = Math.atan2(x, z),
          deg = (Math.abs(az) * 180) / Math.PI,
          // a real hairline is not a ruled curve (a cut fringe is)
          yh = line(deg) + (o.line === 'bangs' ? 0 : 0.018 * Math.sin(az * 11 + 1.3) * Math.sin(az * 5));
        if (y < yh) {
          const r = Math.sqrt(1 - yh * yh);
          x = Math.sin(az) * r;
          z = Math.cos(az) * r;
          y = yh;
          clamped[i] = 1;
        }
        P.set(...headShape(x, y, z));
        N.set(P.x / (HS.x * HS.x), P.y / (HS.y * HS.y), P.z / (HS.z * HS.z)).normalize();
        const edge = o.edgeS + (o.edgeF - o.edgeS) * Math.max(0, 1 - deg / 60),
          k = Math.min(1, Math.max(0, (y - yh) / 0.45)),
          kk = k * k * (3 - 2 * k);
        let t = edge + (o.top - edge) * kk;
        // combed clumps running from the front back over the top and down the sides (lines of longitude), and
        // a lift at the front where a short cut is pushed up off the forehead
        if (o.comb) t += o.comb * (0.5 + 0.5 * Math.sin(az * 18 + Math.sin(y * 6) * 1.2)) * k;
        if (o.lift)
          t += o.lift * Math.max(0, Math.cos(az)) ** 2 * Math.max(0, 1 - Math.abs(y - yh - 0.22) / 0.3);
        // curls: rounded bumps with creases between them (the noise's absolute value), two sizes
        if (o.noise) {
          const q = o.nf;
          t +=
            o.noise *
            (0.65 * Math.abs(HAIR_noise(P.x * q, P.y * q, P.z * q)) +
              0.35 * Math.abs(HAIR_noise(P.z * q * 2.1 + 1, P.x * q * 2.1, P.y * q * 2.1))) *
            (0.35 + 0.65 * kk);
        }
        P.addScaledVector(N, t);
        // hair below the widest part of the head hangs straight down, it does not follow the jaw in
        if (o.hang && y < 0) {
          const E = new V3(...headShape(Math.sin(az), 0, Math.cos(az))),
            q = Math.hypot(P.x / HS.x, P.z / HS.z),
            qe = Math.hypot(E.x / HS.x, E.z / HS.z) + o.hang / HS.x;
          if (q < qe) {
            P.x *= qe / q;
            P.z *= qe / q;
          }
        }
        pos.setXYZ(i, P.x, P.y, P.z);
      }
      // triangles with every corner on the hairline would close the shell across the face: drop them
      const idx = g.index.array,
        keep = [];
      for (let j = 0; j < idx.length; j += 3)
        if (!(clamped[idx[j]] && clamped[idx[j + 1]] && clamped[idx[j + 2]]))
          keep.push(idx[j], idx[j + 1], idx[j + 2]);
      g.setIndex(keep);
      g.deleteAttribute('uv');
      g.computeVertexNormals();
      HAIR_weld(g);
      return g;
    });
  // an afro: a round, slightly irregular volume with a fine bumpy surface (it was a ball ringed with balls)
  const AFROG = () =>
    geo('afro', () => {
      const g = new THREE.SphereGeometry(1, 46 >> LOD, 30 >> LOD),
        pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i),
          f = 1 + 0.045 * HAIR_noise(x * 9, y * 9, z * 9) + 0.03 * HAIR_noise(x * 3.1 + 2, y * 3.1, z * 3.1);
        pos.setXYZ(i, x * f, y * f, z * f);
      }
      g.deleteAttribute('uv');
      g.computeVertexNormals();
      HAIR_weld(g);
      return g;
    });
  // a ponytail: thick at the tie, full below it, tapering to the ends; hangs along -y from its root
  const PTAILG = () =>
    geo('ptail', () => {
      const pts = [
        [0.001, 0.0],
        [0.02, -0.004],
        [0.032, -0.04],
        [0.034, -0.11],
        [0.028, -0.2],
        [0.016, -0.28],
        [0.003, -0.32],
      ].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(pts, 12);
      g.deleteAttribute('uv');
      g.computeVertexNormals();
      HAIR_weld(g);
      return g;
    });
  // a spot on the face: position on the head surface and a facing, cached because every face uses the same head
  const FACE = {};
  function faceAt(x, y, push = 0, fwd = 0.7) {
    const key = `${x},${y},${push},${fwd}`;
    if (FACE[key]) return FACE[key];
    if (!FACE.probe) {
      FACE.probe = new THREE.Mesh(HEADG());
      FACE.probe.updateMatrixWorld();
      FACE.rc = new THREE.Raycaster();
    }
    FACE.rc.set(new V3(x, y, 1), new V3(0, 0, -1));
    const h = FACE.rc.intersectObject(FACE.probe)[0];
    const p = new V3(x, y, 0.1),
      q = new THREE.Quaternion();
    if (h) {
      p.copy(h.point).addScaledVector(h.face.normal, push);
      q.setFromUnitVectors(
        new V3(0, 0, 1),
        h.face.normal
          .clone()
          .add(new V3(0, 0, fwd))
          .normalize(),
      );
    }
    return (FACE[key] = new THREE.Matrix4().compose(p, q, new V3(1, 1, 1)));
  }
  /* building parts: each joint gets a bag of parts, merged at the end */
  const _ae = new THREE.Euler();
  const _aq = new THREE.Quaternion();
  const _ap = new V3();
  const _as = new V3();
  const _av = new V3();
  const _an3 = new THREE.Matrix3();
  const _ac = new THREE.Color();
  // a transform: position, rotation (Euler) and scale (number or [x, y, z])
  function TM(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    _aq.setFromEuler(_ae.set(rx, ry, rz));
    if (typeof s === 'number') _as.set(s, s, s);
    else _as.set(s[0], s[1], s[2]);
    return new THREE.Matrix4().compose(_ap.set(x, y, z), _aq, _as);
  }
  function mergeParts(list, colors) {
    let nv = 0,
      ni = 0;
    for (const p of list) {
      nv += p.g.attributes.position.count;
      ni += p.g.index ? p.g.index.count : p.g.attributes.position.count;
    }
    const pos = new Float32Array(nv * 3),
      nor = new Float32Array(nv * 3),
      col = colors ? new Float32Array(nv * 3) : null,
      // what each part is made of (body.js), when the parts say
      kind = colors && list.some((p) => p.k !== undefined) ? new Float32Array(nv) : null,
      sewn = list.some((p) => p.sewn) ? new Uint8Array(nv) : null,
      idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
    let ov = 0,
      oi = 0;
    for (const p of list) {
      const P = p.g.attributes.position,
        N = p.g.attributes.normal,
        n = P.count;
      _an3.getNormalMatrix(p.m);
      // shading baked into the shape, and the colours mixed over it (lips, a beard's shadow)
      const ao = p.g.userData.ao,
        mix = p.mix && p.g.userData.mix,
        nm = mix ? p.mix.length : 0;
      if (kind && p.k) kind.fill(p.k, ov, ov + n);
      if (sewn && p.sewn) sewn.fill(p.sewn, ov, ov + n);
      for (let i = 0; i < n; i++) {
        _av
          .fromBufferAttribute(P, i)
          .applyMatrix4(p.m)
          .toArray(pos, (ov + i) * 3);
        _av
          .fromBufferAttribute(N, i)
          .applyMatrix3(_an3)
          .normalize()
          .toArray(nor, (ov + i) * 3);
        if (!col) continue;
        let c = p.c;
        if (ao || mix) {
          c = _ac.copy(p.c);
          for (let q = 0; q < nm; q++) {
            const [mc, k] = p.mix[q],
              w = mix[i * nm + q] * k;
            if (w > 0.004) c.lerp(mc, w);
          }
          if (ao) c.multiplyScalar(ao[i]);
        }
        c.toArray(col, (ov + i) * 3);
      }
      if (p.g.index) {
        const I = p.g.index.array;
        for (let k = 0; k < I.length; k++) idx[oi + k] = I[k] + ov;
        oi += I.length;
      } else {
        for (let k = 0; k < n; k++) idx[oi + k] = ov + k;
        oi += n;
      }
      ov += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (kind) g.setAttribute('aK', new THREE.BufferAttribute(kind, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.userData.sewn = sewn;
    g.computeBoundingSphere();
    return g;
  }
  function makeRig() {
    const G = () => new THREE.Group();
    // ph: the stride (or stroke) phase; gw: how far into a walk or run, so it settles into the stride smoothly
    const P = {
      look: null,
      ph: Math.random() * 6,
      gw: 0,
      blinkT: 1 + Math.random() * 3,
    };
    P.meshes = [];
    const root = G(),
      body = G(),
      hips = G(),
      spine = G();
    root.add(body);
    hips.position.y = RIG.hipY;
    body.add(hips);
    hips.add(spine);
    const head = G();
    head.position.y = RIG.neckY;
    spine.add(head);
    const headC = G();
    headC.position.y = RIG.headUp;
    head.add(headC);
    const eyes = G();
    eyes.position.y = -0.014;
    headC.add(eyes);
    P.skirtG = G();
    hips.add(P.skirtG);
    const leg = (s) => {
      const g = G();
      g.position.set(s * 0.08, 0, 0);
      hips.add(g);
      const knee = G();
      knee.position.y = -RIG.thigh;
      g.add(knee);
      return { g, knee };
    };
    const arm = (s) => {
      const g = G();
      g.position.set(s * 0.19, RIG.shY, 0);
      g.rotation.z = s * 0.1;
      spine.add(g);
      const elbow = G();
      elbow.position.y = -RIG.up;
      g.add(elbow);
      return { g, elbow };
    };
    P.legL = leg(1);
    P.legR = leg(-1);
    P.armL = arm(1);
    P.armR = arm(-1);
    root.scale.setScalar(0.93);
    Object.assign(P, { root, body, hips, spine, head, headC, eyes });
    return P;
  }
  // far away people drop their eyes and shadow: too small to see, and it saves a lot of drawing
  function setLook(P, L) {
    P.look = Object.assign({}, L);
    const fem = L.body === 'f';
    const D = BUILD[fem ? 'f' : 'm'];
    const tp = D.prof,
      zs = RIG.zs;
    const SKIN =
      L.skinHex !== undefined ? L.skinHex : BOD_skin(SKINS[L.skin] !== undefined ? SKINS[L.skin] : SKINS[2]);
    const HAIR =
      L.hairHex !== undefined
        ? L.hairHex
        : HAIR_COLS[L.hairCol] !== undefined
          ? HAIR_COLS[L.hairCol]
          : HAIR_COLS[0];
    const TOP = BOD_dye(L.topCol),
      BOT = BOD_dye(L.botCol, L.bottom === 'jeans'),
      SHOE = BOD_dye(L.shoeCol),
      HAT = BOD_dye(L.hatCol),
      B = fem ? 'f' : 'm',
      KD = BOD_KIND;
    const dress = L.top === 'dress' || L.top === 'gown';
    const longSl = LONG_SLEEVE[L.top],
      shortSl = SHORT_SLEEVE[L.top],
      sleeveless = !longSl && !shortSl;
    const fullLeg = !dress && FULL_LEG[L.bottom];
    const hatOn = L.hat && L.hat !== 'none';

    const bags = {};
    // add(joint, geometry, colour, matrix, kind, mix): kind is what it is made of (BOD_KIND; skin by its colour,
    // cloth otherwise) or 'flat', unlit
    const add = (k, g, c, m, kind, mix) => {
      const b = bags[k] || (bags[k] = { solid: [], flat: [] });
      const part = { g, m, c: new THREE.Color(c).convertSRGBToLinear() };
      if (kind === 'flat') return b.flat.push(part);
      part.k = kind !== undefined ? kind : c === SKIN ? KD.skin : c === GOLD_C ? KD.metal : KD.cloth;
      if (mix) part.mix = mix;
      b.solid.push(part);
      return part;
    };
    // a spot on the torso surface at height y, angle a (0 = front), pushed out by d
    const onTorso = (y, a, d = 0) => {
      const [x, z] = BOD_at(D, fem, y, a, d);
      return [x, y, z];
    };

    /* torso and clothes */
    const shirt0 =
      { hoodie: -0.01, jacket: -0.03, suit: -0.06, hawaii: 0.0, dress: 0.19, gown: 0.19 }[L.top] ?? 0.04;
    const loose = { hoodie: 0.013, jacket: 0.015, suit: 0.011, hawaii: 0.01 }[L.top] ?? 0.008;
    const shirtTop = sleeveless ? 0.47 : D.topY;
    const shirt = add(
      'spine',
      geo(`bod:shirt${B}${loose},${shirt0},${shirtTop}${L.top === 'silks' ? 's' : ''}`, () =>
        BOD_torso(D, fem, loose, shirt0, shirtTop, {
          hem: { hoodie: 0.006, jacket: 0.004, suit: 0.014, dress: 0, gown: 0, silks: 0 }[L.top] ?? 0.012,
          openTop: false,
          rows: 30,
        }),
      ),
      TOP,
      TM(),
    );
    // (sewn: 1 = the outer cloth at the shoulder, 2 = what is under it; see SKN_sew)
    shirt.sewn = sleeveless ? 2 : 1;
    if (sleeveless) {
      // bare shoulders above a strappy top
      add(
        'spine',
        geo('bod:chest' + B, () => BOD_torso(D, fem, 0, 0.4, D.topY, { rows: 14, openEnd: true })),
        SKIN,
        TM(),
      ).sewn = 1;
      // straps go over the shoulders (a gown is strapless); tank tops have wide ones
      if (L.top !== 'gown')
        for (const s of [-1, 1])
          add(
            'spine',
            TOR(0.1, L.top === 'tank' ? 0.014 : 0.006, Math.PI),
            TOP,
            TM(s * (fem ? 0.085 : 0.1), 0.46, 0, 0, Math.PI / 2, 0, [zs * 1.3, 0.92, 1]),
          );
      if (L.top !== 'tank')
        add(
          'spine',
          TOR(tp(0.46) + 0.004, 0.006),
          shadeHex(TOP, 0.8),
          TM(0, 0.465, 0, Math.PI / 2, 0, 0, [1, zs, 1]),
        );
    }
    /* a flat band lying on the clothes (a strap, a sling, a sash): path is [height, angle in degrees from the
     front, + to the left][], w half its width, t its thickness, d how far off the cloth it lies */
    const band = (path, w, t = 0.006, d = 0.004, n = 44) => {
      const c = new THREE.CatmullRomCurve3(path.map(([y, a, e = 0]) => new V3(y, (a * Math.PI) / 180, e)));
      const at = (q, e) => {
        const p = c.getPoint(Math.min(1, Math.max(0, q)));
        return new V3(...onTorso(p.x, p.y, loose + e + p.z));
      };
      const pos = [];
      const idx = [];
      const [a, b, o, tan, side] = Array.from({ length: 5 }, () => new V3());
      const m = LOD ? n >> 2 : n;
      for (let i = 0; i <= m; i++) {
        const q = i / m;
        a.copy(at(q, d));
        o.copy(at(q, d + 0.02))
          .sub(a)
          .normalize();
        tan
          .copy(at(q + 0.01, d))
          .sub(at(q - 0.01, d))
          .normalize();
        side.crossVectors(tan, o).normalize();
        o.crossVectors(side, tan);
        for (const [s, h] of [
          [-1, -0.4],
          [-0.86, 1],
          [0.86, 1],
          [1, -0.4],
        ]) {
          b.copy(a)
            .addScaledVector(side, s * w)
            .addScaledVector(o, h * t);
          pos.push(b.x, b.y, b.z);
        }
        if (i)
          for (let j = 0; j < 3; j++) {
            const e = (i - 1) * 4 + j;
            idx.push(e, e + 1, e + 4, e + 1, e + 5, e + 4);
          }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const front = (y, d = 0.004) => onTorso(y, 0, loose + d);
    const strip = (key, rows, d) => BOD_strip(key + loose, D, fem, rows, loose + d);
    if (L.top === 'tee' || L.top === 'hawaii' || L.top === 'polo')
      add(
        'spine',
        TOR(fem ? 0.054 : 0.064, L.top === 'polo' ? 0.0125 : 0.006),
        shadeHex(TOP, 0.84),
        TM(0, D.topY - 0.008, 0.002, Math.PI / 2 + 0.16, 0, 0, [1, 0.96, 1.3]),
      );
    if (L.top === 'polo') {
      add(
        'spine',
        strip(
          'placket',
          [
            [0.57, -0.014, 0.014],
            [0.42, -0.014, 0.014],
          ],
          0.003,
        ),
        shadeHex(TOP, 0.88),
        TM(),
      );
      for (const y of [0.53, 0.485, 0.44])
        add('spine', SPH(0), 0xe9e7e2, TM(...front(y, 0.003), 0, 0, 0, [0.0045, 0.0045, 0.003]));
    }
    if (L.top === 'hawaii') {
      const pal = [0xffffff, new THREE.Color(TOP).offsetHSL(0.5, 0, 0).getHex()];
      for (let i = 0; i < 36; i++) {
        const a = i * 2.39996,
          y = 0.04 + (i / 36) * 0.46;
        const [x, yy, z] = onTorso(y, a, loose + 0.001);
        add('spine', SPH(0), pal[i % 2], TM(x, yy, z, 0, a, 0, [0.016, 0.016, 0.005]));
      }
    }
    // a camouflage uniform: irregular blotches of the pattern's colours (two overlapping patches each) over the
    // jacket, the sleeves and the trouser legs
    const camo = L.camo && Array.isArray(L.camo) ? L.camo : null;
    const blot = (k, x, y, z, a, sz, i, col) => {
      const sq = 0.55 + ((i * 0.37) % 0.4),
        r = (i * 1.3) % 3.1;
      add(k, BLOT(), col, TM(x, y, z, 0, a, r, [sz, sz * sq, 1]));
      add(
        k,
        BLOT(),
        col,
        TM(x + Math.cos(a) * sz * 0.6, y - sz * 0.35, z - Math.sin(a) * sz * 0.6, 0, a, r + 1.2, [
          sz * 0.7,
          sz * 0.5,
          1,
        ]),
      );
    };
    if (camo)
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996 + 0.4,
          y = 0.03 + ((i * 0.618) % 1) * 0.46;
        const [x, yy, z] = onTorso(y, a, loose + 0.0065);
        blot('spine', x, yy, z, a, 0.026 + (i % 3) * 0.008, i, camo[i % camo.length]);
      }
    if (L.top === 'hoodie') {
      add('spine', TOR(0.074, 0.028), TOP, TM(0, D.topY - 0.03, -0.012, Math.PI / 2 - 0.25));
      add('spine', SPH(1), TOP, TM(0, D.topY - 0.07, -0.105, 0, 0, 0, [0.1, 0.075, 0.05]));
      for (const s of [-1, 1])
        add('spine', CAPG(0.003, 0.1), 0xdedcd6, TM(s * 0.032, D.topY - 0.07, front(0.48)[2] + 0.01));
      add(
        'spine',
        strip(
          'pouch',
          [
            [0.2, -0.075, 0.075],
            [0.16, -0.1, 0.1],
            [0.12, -0.118, 0.118],
            [0.05, -0.118, 0.118],
          ],
          0.006,
        ),
        shadeHex(TOP, 0.92),
        TM(),
      );
    }
    if (L.top === 'jacket') {
      // worn open: a tee showing between the two halves, wider towards the collar, the zip's teeth down each edge,
      // ribbing round the hem and the neck
      const y0 = shirt0 + 0.035,
        y1 = D.topY - 0.03;
      if (!camo && !L.shut)
        add(
          'spine',
          strip(
            'open',
            [
              [y1, -0.05, 0.05],
              [0.44, -0.036, 0.036],
              [0.2, -0.024, 0.024],
              [y0, -0.02, 0.02],
            ],
            0.004,
          ),
          0xd9d6cf,
          TM(),
        );
      for (const s of [-1, 1])
        add(
          'spine',
          strip(
            'zip' + s,
            [
              [y1, 0.05],
              [0.44, 0.036],
              [0.2, 0.024],
              [y0, 0.02],
            ].map(([y, x]) => [y, s * x - 0.007, s * x + 0.007]),
            0.0065,
          ),
          shadeHex(TOP, camo || L.shut ? 0.85 : 0.62),
          TM(),
        );
      add(
        'spine',
        geo('bod:rib' + B, () =>
          BOD_torso(D, fem, loose + 0.004, shirt0 - 0.004, shirt0 + 0.042, { rows: 5 }),
        ),
        shadeHex(TOP, 0.78),
        TM(),
      );
      add(
        'spine',
        TOR(fem ? 0.062 : 0.072, 0.0135),
        shadeHex(TOP, 0.78),
        TM(0, D.topY - 0.012, -0.004, Math.PI / 2 + 0.2, 0, 0, [1, 0.95, 1.5]),
      );
    }
    if (L.top === 'suit') {
      // the shirt's V, the tie down it, the lapels folded back either side, two buttons and a pocket square
      add(
        'spine',
        strip(
          'vee',
          [
            [0.585, -0.062, 0.062],
            [0.5, -0.05, 0.05],
            [0.27, -0.004, 0.004],
          ],
          0.0045,
        ),
        0xf0eee9,
        TM(),
      );
      add(
        'spine',
        strip(
          'tie',
          [
            [0.565, -0.016, 0.016],
            [0.545, -0.011, 0.011],
            [0.4, -0.024, 0.024],
            [0.3, -0.012, 0.012],
          ],
          0.006,
        ),
        L.tieCol || 0x5a1f2b,
        TM(),
      );
      for (const s of [-1, 1]) {
        const e = (y, a, b) => (s > 0 ? [y, a, b] : [y, -b, -a]);
        add(
          'spine',
          strip(
            'lapel' + s,
            [e(0.572, 0.058, 0.085), e(0.5, 0.046, 0.108), e(0.47, 0.042, 0.088), e(0.262, 0.0, 0.016)],
            0.0075,
          ),
          shadeHex(TOP, 0.84),
          TM(),
        );
      }
      for (const y of [0.24, 0.16])
        add('spine', SPH(0), 0x17181a, TM(...front(y, 0.004), 0, 0, 0, [0.007, 0.007, 0.004]));
      add(
        'spine',
        strip(
          'hanky',
          [
            [0.425, 0.092, 0.118],
            [0.412, 0.09, 0.122],
          ],
          0.009,
        ),
        0xf0eee9,
        TM(),
      );
    }
    // on duty: a leather belt with a holster and pouches, a badge, a radio on the shoulder
    if (L.duty) {
      const LE = KD.leather,
        bx = (k) =>
          geo('bod:kit', () =>
            BOD_loft(
              [
                [1, 0.9, 1, 1],
                [0.85, 1, 1, 1],
                [-0.85, 1, 1, 1],
                [-1, 0.9, 1, 1],
              ],
              { sub: 1, n: 16, p: 7 },
            ),
          );
      add(
        'spine',
        geo('bod:belt' + B, () => BOD_torso(D, fem, 0.02, 0.03, 0.078, { rows: 3 })),
        0x141416,
        TM(),
        LE,
      );
      for (const [a, w, h, c] of [
        [-1.62, 0.03, 0.05, 0x141416],
        [-0.95, 0.018, 0.026, 0x1a1a1d],
        [0.9, 0.02, 0.026, 0x1a1a1d],
        [1.5, 0.018, 0.036, 0x101012],
        [2.3, 0.02, 0.03, 0x1a1a1d],
      ]) {
        const [x, y, z] = onTorso(h > 0.045 ? 0.02 : 0.05, a, 0.03);
        add('spine', bx(), c, TM(x, y, z, 0, a, 0, [w, h, 0.014]), LE);
      }
      add('spine', bx(), 0xb9bcc2, TM(...front(0.055, 0.017), 0, 0, 0, [0.024, 0.018, 0.004]), KD.metal);
      const [x, y, z] = onTorso(0.425, 0.55, loose + 0.003);
      add('spine', SPH(0), 0xd8b65c, TM(x, y, z, 0, 0.45, 0, [0.017, 0.022, 0.005]), LE);
      add('spine', bx(), 0x141416, TM(-0.1, 0.5, 0.1, -0.5, -0.3, 0, [0.014, 0.024, 0.01]), LE);
    }
    // bands that shine in headlights
    if (L.bands)
      for (const y of [0.14, 0.36])
        for (const [h, c] of [
          [0.026, 0xd8e04a],
          [0.011, 0xe8eaec],
        ])
          add(
            'spine',
            geo(`bod:band${B}${y}${h}`, () =>
              BOD_torso(D, fem, loose + (h > 0.02 ? 0.003 : 0.0045), y - h, y + h, { rows: 3 }),
            ),
            c,
            TM(),
          );
    // neck, jewellery
    // a real neck is most of the jaw's width and runs up into the skull behind the jaw, so no gap shows under it
    add('spine', BOD_neck(fem), SKIN, TM());
    if (L.jewel === 'chain' || L.jewel === 'both' || L.jewel === 'diamond') {
      const dia = L.jewel === 'diamond';
      add(
        'spine',
        TOR(0.078, dia ? 0.009 : 0.0075),
        dia ? 0xdff6ff : GOLD_C,
        TM(0, D.topY - 0.03, 0.022, Math.PI / 2 - 0.45, 0, 0, [1, 0.85, 1]),
      );
      add(
        'spine',
        SPH(0),
        dia ? 0xffffff : GOLD_C,
        TM(...front(0.45, 0.012), 0, 0, 0, dia ? [0.018, 0.024, 0.01] : 0.014),
      );
    }

    /* hips and legs */
    if (!dress) {
      const swim = L.bottom === 'swim';
      // trousers reach the waist, but stop just under a long top so they never poke through it
      const waist = swim ? 0.06 : shirt0 + 0.03;
      add(
        'hips',
        geo(`bod:hips${B}${waist}`, () => BOD_torso(D, fem, 0.007, -0.09, waist, { rows: 9 })),
        BOT,
        TM(),
      );
      if (L.bottom === 'skirt') {
        const yb = -0.36,
          rt = tp(0.1) + 0.02,
          rb = 0.25;
        add(
          'skirt',
          lathe(
            (y) => rt + (rb - rt) * Math.pow(Math.max(0, (0.1 - y) / (0.1 - yb)), 1.2),
            yb,
            0.1,
            10,
            zs + 0.1,
            false,
          ),
          BOT,
          TM(),
        );
        add('skirt', TOR(rb, 0.006), shadeHex(BOT, 0.75), TM(0, yb, 0, Math.PI / 2, 0, 0, [1, zs + 0.1, 1]));
      }
    } else {
      const long = L.top === 'gown';
      // the skirt starts a little above the bodice's hem and hugs it, so no gap shows at the waist
      const yb = long ? -0.9 : -0.44,
        yt = 0.23,
        rb = long ? 0.36 : 0.28,
        rt = tp(yt) + 0.026; // wider than the bodice
      add(
        'skirt',
        lathe(
          (y) => rt + (rb - rt) * Math.pow(Math.max(0, (yt - y) / (yt - yb)), 1.3),
          yb,
          yt,
          16,
          zs + 0.1,
          false,
        ),
        TOP,
        TM(),
      );
      add('skirt', TOR(rb, 0.007), shadeHex(TOP, 0.75), TM(0, yb, 0, Math.PI / 2, 0, 0, [1, zs + 0.1, 1]));
    }
    for (const [k, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const th = 'thigh' + k,
        sh = 'shin' + k;
      const pantsTop = !dress && L.bottom !== 'skirt' && L.bottom !== 'swim';
      if (fullLeg) {
        // jeans follow the leg, smart trousers and cargo pants hang straighter
        const st = L.bottom === 'jeans' ? 0.62 : 0.8,
          e = L.bottom === 'cargo' ? 0.013 : 0.008;
        if (L.bottom === 'breeches') {
          // riding breeches: close all the way, and gone into a tall boot below the knee
          add(th, BOD_sleeve(B, 'thigh', 0.007, 0.009, -0.485), BOT, TM());
          add(sh, BOD_sleeve(B, 'shin', 0.009, 0.006, -0.12), BOT, TM());
        } else {
          add(th, BOD_sleeve(B, 'thigh', e, e + 0.007, -0.485), BOT, TM());
          add(sh, BOD_sleeve(B, 'shin', e + 0.007, e + 0.001, -0.43, st), BOT, TM());
        }
        if (camo)
          for (let i = 0; i < 13; i++) {
            const onTh = i < 8,
              r = (onTh ? 0.0885 : 0.0665) * (fem ? 0.97 : 1),
              a = i * 2.39996 + (s > 0 ? 0.3 : 1.7),
              y = -(onTh
                ? RIG.thigh * (0.08 + (i / 8) * 0.85)
                : (RIG.shin - 0.05) * (0.1 + ((i - 8) / 5) * 0.7));
            blot(
              onTh ? th : sh,
              Math.sin(a) * r,
              y,
              Math.cos(a) * r,
              a,
              0.03 + (i % 3) * 0.008,
              i + 7,
              camo[i % camo.length],
            );
          }
        if (L.bottom === 'cargo')
          for (const [y, h] of [
            [-0.23, 0.062],
            [-0.175, 0.016],
          ])
            add(
              th,
              geo('bod:pocket', () =>
                BOD_loft(
                  [
                    [1, 0.9, 1, 1],
                    [0.9, 1, 1, 1],
                    [-0.9, 1, 1, 1],
                    [-1, 0.9, 1, 1],
                  ],
                  { sub: 1, n: 16, p: 6 },
                ),
              ),
              shadeHex(BOT, h < 0.02 ? 0.8 : 0.88),
              TM(s * (0.079 + (h < 0.02 ? 0.004 : 0)), y, 0, 0, 0, s * 0.06, [0.016, h, 0.052]),
            );
      } else {
        add(th, BOD_limb(B, 'thigh'), SKIN, TM());
        if (pantsTop)
          add(th, BOD_sleeve(B, 'thigh', 0.012, 0.024, L.bottom === 'shorts' ? -0.3 : -0.2), BOT, TM());
        else if (L.bottom === 'swim' && !dress) add(th, BOD_sleeve(B, 'thigh', 0.01, 0.026, -0.2), BOT, TM());
        add(sh, BOD_limb(B, 'shin'), SKIN, TM());
      }
      // feet hang below the shin; the ground is 8 cm under the ankle
      const gy = -RIG.shin - 0.08,
        LE = KD.leather,
        fk = fem ? 0.92 : 1,
        F = (y, z = 0) => TM(s * 0.004, gy + y, z, 0, s * 0.1, 0, [fk, 1, fk]);
      if (L.shoes === 'sandals' || L.shoes === 'bare') {
        const y0 = L.shoes === 'bare' ? 0.012 : 0.026;
        add(sh, BOD_shoe('foot'), SKIN, F(y0));
        for (let t = 0; t < 5; t++)
          add(
            sh,
            SPH(0),
            SKIN,
            F(y0, 0).multiply(
              TM(s * (-0.026 + t * 0.0135), 0.004, 0.147 - t * t * 0.0022, 0, 0, 0, [
                t ? 0.0068 : 0.0105,
                t ? 0.008 : 0.0105,
                0.014,
              ]),
            ),
          );
        if (L.shoes === 'sandals') {
          add(sh, BOD_sole('foot', 0.022, 0.007), 0x4a3526, F(0.011, 0.004), LE);
          for (const [z, r, ry] of [
            [0.09, 0.042, 0],
            [0.0, 0.036, 0],
          ])
            add(
              sh,
              TOR(r, 0.0055, Math.PI),
              SHOE,
              F(y0 - 0.004, z).multiply(TM(0, 0, 0, -0.25, ry, 0, [1, z ? 0.92 : 2.05, 1.6])),
              LE,
            );
        }
      } else if (L.shoes === 'boots') {
        add(sh, BOD_shoe('boots'), SHOE, F(0.026), LE);
        add(sh, BOD_sole('boots', 0.03, 0.004), 0x1c1815, F(0.015), LE);
        add(
          sh,
          geo('bod:shaft', () =>
            BOD_loft(
              [
                [0.17, 0.05, 0.053, 0.056],
                [0.1, 0.049, 0.051, 0.054],
                [0, 0.045, 0.05, 0.05],
                [-0.04, 0.042, 0.046, 0.05],
              ],
              { n: 14 },
            ),
          ),
          SHOE,
          TM(0, -RIG.shin + 0.045, 0, 0, 0, 0, [fk, 1, fk]),
          LE,
        );
        for (let k = 0; k < 4; k++)
          add(
            sh,
            CAPG(0.003, 0.03),
            0x15110f,
            F(0.1 - k * 0.012, 0.03 + k * 0.018).multiply(TM(0.015, 0.006, 0, 0.6, 0, -Math.PI / 2)),
          );
      } else if (L.shoes === 'loafers') {
        add(sh, BOD_limb(B, 'ankle'), fullLeg ? 0x16171a : SKIN, TM());
        add(sh, BOD_shoe('loafers'), SHOE, F(0.013), LE);
        add(sh, BOD_sole('loafers', 0.014, 0.003), 0x17110d, F(0.007), LE);
        add(
          sh,
          TOR(0.036, 0.0045, Math.PI),
          shadeHex(SHOE, 0.75),
          F(0.014, 0.055).multiply(TM(0, 0, 0, -0.35, 0, 0, [1.08, 1.32, 2])),
          LE,
        );
      } else {
        // sneakers: a white rubber sole, a sock, laces across the tongue and a flash down the side
        add(sh, BOD_limb(B, 'ankle'), 0xe9e7e2, TM());
        add(sh, BOD_shoe('sneakers'), SHOE, F(0.022), LE);
        add(sh, BOD_sole('sneakers', 0.026, 0.005), 0xe6e4df, F(0.013), LE);
        const pale = new THREE.Color(SHOE).getHSL({}).l > 0.6;
        for (let k = 0; k < 4; k++)
          add(
            sh,
            CAPG(0.0027, 0.03),
            pale ? 0xd9d7d2 : 0xe9e7e2,
            F(0.0935 - k * 0.0078, 0.03 + k * 0.0135).multiply(TM(0.015, 0.0025, 0, 0.6, 0, -Math.PI / 2)),
          );
        for (const q of [1, -1])
          add(
            sh,
            SPH(0),
            pale ? 0x3a3f46 : 0xe6e4df,
            F(0.056, 0.028).multiply(TM(q * 0.0405, 0, 0, 0.5, q * 0.12, q * -0.16, [0.0025, 0.0075, 0.03])),
            LE,
          );
      }
    }

    /* arms */
    for (const [k, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const up = 'upper' + k,
        fo = 'fore' + k;
      if (longSl) {
        const e = { hoodie: 0.014, jacket: 0.014 }[L.top] || 0.01;
        add(up, BOD_sleeve(B, 'upper', e, e, -0.288, 0, s), TOP, TM()).sewn = 1;
        add(fo, BOD_sleeve(B, 'fore', e, e * 0.75, -RIG.fo + 0.006), TOP, TM());
        // a cuff: ribbed on a hoodie or a bomber, a strip of shirt under a suit
        if (L.top === 'suit') add(fo, CYL(), 0xeceae4, TM(0, -RIG.fo, 0, 0, 0, 0, [0.026, 0.02, 0.034]));
        else
          add(
            fo,
            TOR(D.foR - 0.004, 0.0085),
            shadeHex(TOP, 0.8),
            TM(0, -RIG.fo + 0.008, 0, Math.PI / 2, 0, 0, [0.8, 1, 1.5]),
          );
      } else {
        add(up, BOD_limb(B, 'upper', s), SKIN, TM()).sewn = shortSl ? 2 : 1;
        if (shortSl)
          add(
            up,
            BOD_sleeve(
              B,
              'upper',
              0.009,
              L.top === 'hawaii' ? 0.021 : 0.015,
              L.top === 'polo' ? -0.13 : -0.155,
              0,
              s,
            ),
            TOP,
            TM(),
          ).sewn = 1;
        add(fo, BOD_limb(B, 'fore'), SKIN, TM());
      }
      if (camo && longSl)
        for (let i = 0; i < 11; i++) {
          const onUp = i < 6,
            r = (onUp ? 0.0565 : 0.0455) * (fem ? 0.84 : 1),
            a = i * 2.39996 + (s > 0 ? 0.9 : 2.1),
            y = -(onUp ? RIG.up * (0.12 + (i / 6) * 0.8) : RIG.fo * (0.1 + ((i - 6) / 5) * 0.75));
          blot(
            onUp ? up : fo,
            Math.sin(a) * r,
            y,
            Math.cos(a) * r,
            a,
            0.024 + (i % 2) * 0.008,
            i + 3,
            camo[i % camo.length],
          );
        }
      /* a real hand, in proportion (wrist to fingertip about a tenth of the height, a tenth smaller on a woman):
       the palm, which faces the thigh; four fingers, the middle one longest, each in two parts (the first
       phalanx, then the other two) curled as a resting hand is, a little more from the index to the little
       finger, so the same hand reads as relaxed hanging down and as gripping on a wheel, a handlebar or an
       umbrella; and the thumb forward of the palm. (It was a small anime mitten half that size.) */
      // (gloves are the hand in another colour)
      const HAND = L.gloveCol !== undefined ? BOD_dye(L.gloveCol) : SKIN,
        hs = fem ? 0.9 : 1,
        wy = -RIG.fo,
        ky = wy - 0.086 * hs;
      add(fo, SPH(0), HAND, TM(0, wy - 0.045 * hs, 0, 0, 0, 0, [0.016 * hs, 0.05 * hs, 0.038 * hs]));
      for (let f = 0; f < 4; f++) {
        const r = [0.0088, 0.009, 0.0086, 0.0076][f] * hs,
          len = [0.07, 0.078, 0.073, 0.056][f] * hs,
          p1 = len * 0.56,
          z = [0.027, 0.009, -0.009, -0.025][f] * hs,
          // (closed round something, or relaxed)
          a1 = -s * (L.grip ? 1.2 : 0.3 + f * 0.07),
          a2 = a1 - s * (L.grip ? 1.75 : 0.62 + f * 0.06);
        add(fo, CAPG(r, p1), HAND, TM(0, ky, z, 0, 0, a1));
        add(fo, CAPG(r * 0.92, len - p1), HAND, TM(p1 * Math.sin(a1), ky - p1 * Math.cos(a1), z, 0, 0, a2));
      }
      add(
        fo,
        CAPG(0.0095 * hs, 0.044 * hs),
        HAND,
        TM(-s * 0.004, wy - 0.026 * hs, 0.031 * hs, -0.36, 0, -s * 0.17),
      );
      if (s < 0 && (L.jewel === 'watch' || L.jewel === 'both')) {
        add(fo, CYL(), GOLD_C, TM(0, -RIG.fo + 0.04, 0, 0, 0, 0, [D.foR + 0.008, 0.025, D.foR + 0.008]));
        add(
          fo,
          CYL(),
          0x1d2f6f,
          TM(0, -RIG.fo + 0.04, D.foR + 0.008, Math.PI / 2, 0, 0, [0.014, 0.006, 0.014]),
        );
      }
    }

    /* head and face */
    P.headC.scale.copy(fem ? BOD_HK.f : BOD_HK.m);
    // no two faces the same width and length (steady for the same person)
    const who =
      (L.skin || 0) * 7 +
      (L.hairCol || 0) * 13 +
      ((L.eyeCol || 0) % 97) +
      String(L.hair).length * 5 +
      ((L.topCol || 0) % 31);
    const vary = (n) => ((who * n) % 11) / 11 - 0.5;
    P.headC.scale.x *= 1 + vary(3) * 0.05;
    P.headC.scale.y *= 1 + vary(5) * 0.035;
    P.headC.position.y = 0.012 + 0.136 * P.headC.scale.y; // the chin stays where the neck is
    const iris = L.eyeCol !== undefined ? L.eyeCol : EYE_COLS[0];
    // dyed hair doesn't dye the brows or the beard: those keep a natural tone when the hair colour isn't one
    const hsl = new THREE.Color(HAIR).getHSL({});
    const BODY_HAIR = hsl.s < 0.3 || (hsl.h > 0.02 && hsl.h < 0.16) ? HAIR : 0x2e2219;
    const lin = (c) => new THREE.Color(c).convertSRGBToLinear(),
      // stubble shades the skin; fair stubble on darker skin only greys it a little (it was a pale mask)
      lum = (c) => new THREE.Color(c).getHSL({}).l,
      shade = lum(BODY_HAIR) > lum(SKIN) ? 0.3 : 0.75,
      bk = { none: 0.07, stubble: 0.42, mustache: 0.16, goatee: 0.16, full: 0.9 }[L.beard || 'none'] || 0;
    // the face is one sculpted piece; the lips, nostrils, a little warmth in the cheeks and the beard's shadow are
    // colour laid into it (body.js BOD_head)
    add('head', BOD_head(fem, 1), SKIN, TM(), KD.skin, [
      [lin(mixHex(shadeHex(SKIN, 0.8), 0x9c3f45, fem ? 0.5 : 0.24)), fem ? 0.95 : 0.8],
      [lin(shadeHex(SKIN, 0.28)), 0.9],
      [lin(mixHex(SKIN, 0xc4503f, 0.5)), fem ? 0.36 : 0.26],
      [lin(BODY_HAIR), fem ? 0 : bk * shade],
      [lin(BODY_HAIR), L.beard === 'goatee' ? 0.8 : 0],
    ]);
    add('head', BOD_mouth(fem), shadeHex(SKIN, 0.4), TM(), KD.skin);
    BOD_eyes((g, c, m, kind) => add('eyes', g, c, m, kind), fem, SKIN, iris, -0.014);
    for (const s of [1, -1]) {
      add('head', BOD_brow(s, fem), mixHex(shadeHex(BODY_HAIR, 0.85), SKIN, 0.16), TM(), KD.hair);
      // the ears, unless long hair or a bob covers them
      if (L.hair !== 'long' && L.hair !== 'bob') {
        add('head', EARG(s, 'shell'), SKIN, TM());
        add('head', EARG(s, 'bowl'), shadeHex(SKIN, 0.74), TM(), KD.skin);
      }
    }
    if (L.beard === 'full') add('head', BOD_beard(), BODY_HAIR, TM(), KD.hair);
    if (L.beard === 'mustache' || L.beard === 'goatee' || L.beard === 'full')
      add('head', BOD_tache(), BODY_HAIR, TM(), KD.hair);
    buildHair(add, L.hair, HAIR, hatOn);
    if (hatOn) buildHat(add, L.hat, HAT);
    if (L.glasses && L.glasses !== 'none') {
      const armM = (a, b, s) => {
        const A = new V3(s * a.x, a.y, a.z),
          d = new V3(s * b.x, b.y, b.z).sub(A).normalize();
        return new THREE.Matrix4().compose(
          A,
          new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), d),
          _as.set(1, 1, 1),
        );
      };
      const fr = L.glasses === 'aviator' ? GOLD_C : 0x1d1f22;
      for (const s of [1, -1]) {
        const F = faceAt(s * 0.047, -0.012, 0.014, 0.9);
        if (L.glasses === 'round') add('head', TOR(0.034, 0.0045), fr, F);
        else {
          add(
            'head',
            SPH(1),
            0x16181d,
            F.clone().multiply(
              TM(
                0,
                0,
                0,
                0,
                0,
                L.glasses === 'aviator' ? -s * 0.15 : 0,
                L.glasses === 'aviator' ? [0.038, 0.034, 0.008] : [0.042, 0.026, 0.008],
              ),
            ),
          );
          add(
            'head',
            SPH(0),
            0x7d8fa8,
            F.clone().multiply(TM(-s * 0.012, 0.01, 0.007, 0, 0, 0.5, [0.012, 0.004, 0.002])),
            'flat',
          );
        }
        // the arms: from the hinge at the lens's outer edge back over the root of the ear, then down behind it
        // (they were straight rods inside the head, only a dash of them showing by the cheek)
        for (const [a, b] of GLASS_ARM) add('head', CAPG(0.0028, a.distanceTo(b)), fr, armM(a, b, s));
      }
      add(
        'head',
        CAPG(0.0035, 0.028),
        fr,
        faceAt(0, -0.008, 0.014, 0.6)
          .clone()
          .multiply(TM(-0.014, 0, 0, 0, 0, Math.PI / 2)), // the capsule runs towards +x from here: centred on the nose
      );
    }

    // a game's own gear, on any joint, merged in with the rest
    if (L.gear) L.gear(add, { D, fem, onTorso, front, strip, band, loose, TOP, BOT, SKIN, HAIR });

    /* swap in the new meshes */
    for (const me of P.meshes) {
      me.parent.remove(me);
      me.geometry.dispose();
    }
    P.meshes.length = 0;
    const host = {
      hips: P.hips,
      skirt: P.skirtG,
      spine: P.spine,
      head: P.headC,
      eyes: P.eyes,
      thighL: P.legL.g,
      shinL: P.legL.knee,
      thighR: P.legR.g,
      shinR: P.legR.knee,
      upperL: P.armL.g,
      foreL: P.armL.elbow,
      upperR: P.armR.g,
      foreR: P.armR.elbow,
    };
    for (const k in bags) {
      const b = bags[k],
        h = host[k];
      if (b.solid.length) {
        const me = new THREE.Mesh(mergeParts(b.solid, true), k === 'skirt' ? BOD_MAT2 : BOD_MAT);
        me.castShadow = k !== 'eyes' && P.near;
        if (k === 'eyes') me.visible = P.near;
        h.add(me);
        P.meshes.push(me);
      }
      if (b.flat.length) {
        const me = new THREE.Mesh(mergeParts(b.flat, true), PMAT_FLAT);
        if (k === 'eyes') me.visible = P.near;
        h.add(me);
        P.meshes.push(me);
      }
    }
    P.armL.g.position.x = D.shX;
    P.armR.g.position.x = -D.shX;
    P.legL.g.position.x = D.legX;
    P.legR.g.position.x = -D.legX;
  }
  function buildHair(add, style, col, hatOn) {
    const S = HS;
    const H = (g, m = TM(), c = col) => add('head', g, c, m, BOD_KIND.hair);
    const UP = new V3(0, 1, 0),
      DK = shadeHex(col, 0.72);
    // a tapered tuft: base point, direction, length, radius (and a flattening across x, for a mohawk's fin)
    const spike = (b, d, len, r, fx = 1) => {
      _aq.setFromUnitVectors(UP, d.normalize());
      H(CONE(), new THREE.Matrix4().compose(b, _aq, _as.set(r * fx, len, r)));
    };
    // a point on the top of the head (above the eyes the head is the plain ellipsoid); a runs round from the back
    const onTop = (a, e, k = 1.02) =>
      new V3(
        Math.sin(a) * Math.cos(e) * S.x * k,
        Math.sin(e) * S.y * k,
        -Math.cos(a) * Math.cos(e) * S.z * k,
      );
    // a lock of hair from a to b: a flattened capsule, the flat side against the head
    const lock = (a, b, r, flat = 0.4, c = col) => {
      const d = new V3().subVectors(b, a),
        len = d.length();
      _aq.setFromUnitVectors(new V3(0, -1, 0), d.normalize());
      H(CAPG(r, +len.toFixed(3)), new THREE.Matrix4().compose(a, _aq, _as.set(1, 1, flat)), c);
    };
    // a parting: a thin darker line from the hairline back over the top, on the hair's surface
    const part = (x, k0 = 1.075, k1 = 1.11) => {
      const a = Math.atan2(x, S.x) * 1.3,
        es = [0.62, 0.86, 1.1, 1.36];
      for (let i = 0; i < 3; i++)
        lock(
          onTop(Math.PI - a, es[i], k0 + ((k1 - k0) * i) / 3),
          onTop(Math.PI - a, es[i + 1], k0 + ((k1 - k0) * (i + 1)) / 3),
          0.0024,
          1,
          DK,
        );
    };
    switch (style) {
      case 'bald':
        break;
      case 'buzz':
        H(HAIRSHELL('buzz'));
        break;
      case 'mohawk':
        H(HAIRSHELL('buzz'));
        // a fin of stiff hair along the middle, tallest over the crown, the clumps overlapping into one crest
        if (!hatOn)
          for (let i = 0; i < 13; i++) {
            const t = 0.42 + i * 0.2,
              b = new V3(0, Math.sin(t) * S.y * 1.0, Math.cos(t) * S.z * 1.0);
            spike(
              b,
              b
                .clone()
                .normalize()
                .add(new V3(0, 0.35, -0.25)),
              0.08 - Math.abs(i - 5) * 0.005,
              0.04,
              0.3,
            );
          }
        break;
      case 'spiky':
        // short hair worked into small gelled points over the top, the front ones lifted forward
        H(HAIRSHELL('spiky'));
        if (!hatOn)
          for (const [e, n, len] of [
            [1.38, 1, 0.042],
            [1.12, 5, 0.044],
            [0.85, 7, 0.04],
            [0.62, 5, 0.032],
          ])
            for (let i = 0; i < n; i++) {
              // f: the angle round from the front (onTop's own angle runs from the back)
              const f = n === 1 ? 0 : (e < 0.7 ? 1.1 : 2.2) * (1 - (2 * i) / (n - 1)) + (e % 0.2),
                b = onTop(Math.PI - f, e, 0.99),
                d = b
                  .clone()
                  .normalize()
                  .add(new V3(0, 0.9, Math.cos(f) > 0.3 ? 0.25 : -0.2));
              spike(b, d, len * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.7))), 0.024);
            }
        break;
      case 'quiff':
        // short back and sides, the front swept up and back in one smooth roll
        H(HAIRSHELL('short'));
        if (!hatOn) {
          H(SPH(1), TM(0, 0.112, 0.082, -0.72, 0, 0, [0.104, 0.024, 0.07]));
          H(SPH(1), TM(0.006, 0.137, 0.028, -0.28, 0, 0.05, [0.1, 0.02, 0.07]));
        }
        part(0.04);
        break;
      case 'afro':
        H(HAIRSHELL('short')); // under the volume, only its hairline shows
        if (!hatOn) H(AFROG(), TM(0, 0.07, -0.062, 0, 0, 0, [0.19, 0.185, 0.178]));
        break;
      case 'curly':
        H(HAIRSHELL(hatOn ? 'short' : 'curly'));
        break;
      case 'bob':
        H(HAIRSHELL('bob'));
        break;
      case 'long': {
        H(HAIRSHELL('long'));
        // down over the shoulders and the back
        H(BOD_mane(0.36));
        part(0);
        break;
      }
      case 'ponytail':
        H(HAIRSHELL('tight'));
        // gathered at the back of the head in a tie, the tail hanging down the back
        H(TOR(0.022, 0.007), TM(0, 0.058, -0.136, -1.19, 0, 0), 0x1d1f22);
        H(PTAILG(), TM(0, 0.064, -0.132, 0.38, 0, 0));
        part(0.035);
        break;
      case 'bun':
        H(HAIRSHELL('tight'));
        if (!hatOn) {
          H(SPH(1), TM(0, 0.142, -0.085, 0, 0, 0, [0.056, 0.05, 0.056]));
          H(TOR(0.04, 0.008), TM(0, 0.123, -0.07, Math.PI / 2 + 0.7, 0, 0), 0x1d1f22);
        }
        part(0);
        break;
      case 'braids':
        H(HAIRSHELL('tight'));
        // two plaits behind the ears, their strands crossing left and right all the way down, tied at the end
        for (const s of [-1, 1]) {
          for (let i = 0; i < 7; i++)
            H(
              SPH(0),
              TM(s * 0.1, -0.035 - i * 0.04, -0.06 - i * 0.005, 0, 0, (i % 2 ? 0.5 : -0.5) * s, [
                0.018 - i * 0.001,
                0.029,
                0.015,
              ]),
            );
          H(SPH(0), TM(s * 0.1, -0.296, -0.093, 0, 0, 0, [0.011, 0.009, 0.011]), 0x1d1f22);
        }
        part(0);
        break;
      default:
        // short: a short crop, the forehead showing, parted on one side and a touch fuller at the front
        H(HAIRSHELL('short'));
        part(0.04);
    }
  }
  function buildHat(add, hat, col) {
    const T = (g, m, c = col, kind = BOD_KIND.cloth) => add('head', g, c, m, kind);
    const band = shadeHex(col, 0.55);
    if (hat === 'cap') {
      T(DOME(0.5), TM(0, 0.035, -0.004, -0.12, 0, 0, [0.15, 0.148, 0.158]));
      T(SPH(1), TM(0, 0.05, 0.158, 0.2, 0, 0, [0.132, 0.013, 0.1]));
      T(SPH(0), TM(0, 0.18, -0.02, 0, 0, 0, 0.012));
    } else if (hat === 'beanie') {
      T(DOME(0.55), TM(0, 0.02, -0.006, -0.15, 0, 0, [0.146, 0.175, 0.155]));
      T(TOR(0.143, 0.02), TM(0, 0.04, -0.012, Math.PI / 2 - 0.15, 0, 0, [1, 1.06, 1]), shadeHex(col, 0.85));
    } else if (hat === 'fedora') {
      T(CYL(), TM(0, 0.17, 0, 0, 0, 0, [0.112, 0.12, 0.122]));
      T(CYL(), TM(0, 0.11, 0, 0, 0, 0, [0.23, 0.012, 0.23]));
      T(CYL(), TM(0, 0.13, 0, 0, 0, 0, [0.124, 0.03, 0.124]), band);
    } else if (hat === 'cowboy') {
      T(CYL(), TM(0, 0.175, 0, 0, 0, 0, [0.118, 0.13, 0.135]));
      T(CYL(), TM(0, 0.11, 0, 0, 0, 0, [0.28, 0.012, 0.24]));
      for (const s of [-1, 1]) T(SPH(1), TM(s * 0.25, 0.13, 0, 0, 0, s * 0.5, [0.05, 0.012, 0.2]));
      T(CYL(), TM(0, 0.125, 0, 0, 0, 0, [0.128, 0.025, 0.142]), band);
    } else if (hat === 'helmet') {
      // a combat helmet: the shell comes down over the ears and the nape, a hair of flare at the rim, a mount for
      // night-vision goggles on the front and a chin strap either side
      T(DOME(0.6), TM(0, 0.03, -0.008, -0.1, 0, 0, [0.164, 0.158, 0.178]));
      T(TOR(0.156, 0.009), TM(0, -0.016, -0.004, Math.PI / 2 - 0.1, 0, 0, [1, 1.08, 1]), shadeHex(col, 0.8));
      T(CYL(), TM(0, 0.085, 0.158, 0.32, 0, 0, [0.024, 0.016, 0.014]), 0x1d1f22);
      for (const s of [-1, 1]) T(CAPG(0.005, 0.11), TM(s * 0.128, -0.03, 0.035, 0.32, 0, s * 0.12), 0x3a3528);
      // and as modern ones are: a rail down either side for lights and a headset, and the rubber band round the
      // crown, with the cover's velcro patch at the back
      for (const s of [-1, 1])
        T(
          CYL(),
          TM(s * 0.163, 0.018, -0.012, Math.PI / 2 - 0.1, 0, s * 0.14, [0.007, 0.1, 0.012]),
          shadeHex(col, 0.62),
        );
      T(TOR(0.156, 0.006), TM(0, 0.072, -0.008, Math.PI / 2 - 0.1, 0, 0, [1.02, 1.1, 1]), 0x2b2a22);
      T(CYL(), TM(0, 0.11, -0.148, -0.75, 0, 0, [0.04, 0.004, 0.028]), shadeHex(col, 0.75));
    } else if (hat === 'fire') {
      // a firefighter's helmet: the high crown with its comb, the brim swept long and low at the back to shed
      // water off the neck, and the leather front shield
      T(DOME(0.62), TM(0, 0.035, -0.006, -0.06, 0, 0, [0.162, 0.17, 0.182]));
      T(CYL(), TM(0, 0.005, -0.05, -0.2, 0, 0, [0.215, 0.012, 0.27]));
      T(CYL(), TM(0, 0.17, -0.01, Math.PI / 2 - 0.1, 0, 0, [0.014, 0.16, 0.022]), shadeHex(col, 0.85));
      T(CYL(), TM(0, 0.07, 0.17, -0.35, 0, 0, [0.055, 0.008, 0.075]), 0x3a2414);
    } else if (hat === 'sunhat') {
      T(DOME(0.5), TM(0, 0.05, 0, 0, 0, 0, [0.145, 0.13, 0.155]));
      T(CYL(), TM(0, 0.06, 0, 0, 0, 0, [0.3, 0.01, 0.3]));
      T(CYL(), TM(0, 0.075, 0, 0, 0, 0, [0.15, 0.03, 0.16]), 0xf3d2b3);
    }
  }
  /* animation: mode is idle, walk, run, swim, drive, ride, air, sit, lie; spd is ground speed */
  /* walking and running, after real gait data. One stride is two steps; u runs 0..1 through it from this
   leg's heel strike. thW/thR: the thigh's swing (in units of the stride's amplitude, + is forward); knW/knR:
   the knee's bend (radians). A walk keeps the foot down for 60% of the stride: it lands nearly straight, gives
   a little as it takes the weight, and bends most (about 60 degrees) just after toe-off. A run is on the ground
   for under half, lands with the knee already bent, sinks into it, and folds the heel up high behind */
  function GAIT_curve(K) {
    // periodic cubic Hermite through the keys (the last key is the first one a stride later)
    const n = K.length - 1,
      m = K.map((_, i) => {
        const a = i === 0 ? [K[n - 1][0] - 1, K[n - 1][1]] : K[i - 1],
          b = i === n ? [K[1][0] + 1, K[1][1]] : K[i + 1];
        return (b[1] - a[1]) / (b[0] - a[0]);
      });
    return (u) => {
      u -= Math.floor(u);
      let i = 1;
      while (i < n && u > K[i][0]) i++;
      const a = K[i - 1],
        b = K[i],
        h = b[0] - a[0],
        t = (u - a[0]) / h,
        t2 = t * t,
        t3 = t2 * t;
      return (
        (2 * t3 - 3 * t2 + 1) * a[1] +
        (t3 - 2 * t2 + t) * h * m[i - 1] +
        (3 * t2 - 2 * t3) * b[1] +
        (t3 - t2) * h * m[i]
      );
    };
  }
  const GAIT = {
    thW: GAIT_curve([
      [0, 1],
      [0.3, 0],
      [0.6, -1],
      [0.74, 0.12],
      [0.88, 1.08],
      [1, 1],
    ]),
    knW: GAIT_curve([
      [0, 0.07],
      [0.12, 0.3],
      [0.35, 0.09],
      [0.6, 0.62],
      [0.72, 1.05],
      [0.86, 0.45],
      [0.96, 0.07],
      [1, 0.07],
    ]),
    thR: GAIT_curve([
      [0, 0.9],
      [0.19, -0.05],
      [0.38, -1],
      [0.5, -0.65],
      [0.64, 0.45],
      [0.8, 1.45],
      [0.93, 1.1],
      [1, 0.9],
    ]),
    knR: GAIT_curve([
      [0, 0.35],
      [0.15, 0.72],
      [0.38, 0.4],
      [0.55, 1.35],
      [0.68, 1.85],
      [0.84, 1.05],
      [0.95, 0.45],
      [1, 0.35],
    ]),
  };
  // one stride's settings, shared by the helpers below (set for each person as they are animated)
  const GAIT_S = { j: 0, kr: 1, TO: 0.6, z0: 0, Dl: 0, A: 0, b: 0 };
  // the shoe's sole, in the shin's frame: an ellipse that rocks from heel to toe
  const GAIT_SOLE = { cy: -RIG.shin - 0.068, cz: 0.03, ay: 0.02, az: 0.115 };
  function GAIT_kn(u) {
    return Math.max(0.02, lerp(GAIT.knW(u), GAIT.knR(u) * GAIT_S.kr, GAIT_S.j));
  }
  // the thigh angle (forward +) that puts the ankle zA ahead of the hip, with the knee bent kn
  function GAIT_ik(zA, kn) {
    const x = RIG.thigh + RIG.shin * Math.cos(kn),
      y = RIG.shin * Math.sin(kn);
    return Math.atan2(y, x) + Math.asin(clamp(zA / Math.hypot(x, y), -0.98, 0.98));
  }
  // the thigh through the stride: while the foot is down, solved so the ankle moves back at the body's speed
  // (less the roll from heel to toe) and the shoe stays where it landed; in the air, the keyed swing,
  // stretched to meet the planted part at toe-off and at heel strike
  function GAIT_th(u) {
    const S = GAIT_S;
    if (u < S.TO) return GAIT_ik(S.z0 - (S.Dl * u) / S.TO, GAIT_kn(u));
    return S.b + S.A * lerp(GAIT.thW(u), GAIT.thR(u), S.j);
  }
  // how far below the hip the lowest point of the sole is, for a thigh swung th forward and a knee bent kn
  function GAIT_reach(th, kn) {
    const F = GAIT_SOLE,
      cb = Math.cos(kn - th),
      sb = Math.sin(kn - th);
    return (
      RIG.thigh * Math.cos(th) - (F.cy * cb - F.cz * sb) + Math.sqrt((F.ay * cb) ** 2 + (F.az * sb) ** 2)
    );
  }
  const GAIT_STAND = GAIT_reach(0, 0);
  // a leg's sideways lean that sets its foot down at x (the feet land near the midline), against the sway sx
  // of the body and the tilt ob of the pelvis
  function GAIT_fz(x, hx, sx, ob) {
    return Math.asin(clamp((x - hx - sx) / RIG.hipY, -0.3, 0.3)) - ob;
  }
  // the elbow: walking, nearly straight and bending as the arm comes forward; running, near a right angle,
  // closing in front and opening behind
  function GAIT_elbow(f, j, sp) {
    return -lerp(0.28 + 0.32 * Math.max(0, f), lerp(1.5, 1.45, sp) + lerp(0.12, 0.35, sp) * f, j);
  }
  function animPerson(P, dt, mode, spd) {
    const L = P.legL,
      R = P.legR,
      AL = P.armL,
      AR = P.armR;
    const k = 1 - Math.exp(-12 * dt);
    const set = (o, x, z) => {
      o.rotation.x += (x - o.rotation.x) * k;
      if (z !== undefined) o.rotation.z += (z - o.rotation.z) * k;
    };
    let bodyTilt = 0,
      bodyY = 0;
    let ky = k,
      gait = false;
    P.stepHit = false;
    if (mode === 'walk' || mode === 'run') {
      // stride and cadence follow speed as they do in people: a walk takes longer and quicker steps as it speeds
      // up, turns into a jog past about 2.5 m/s and into a sprint above 5. The leg swing is worked out from
      // how far the body travels while a foot is down, so the planted foot stays put instead of sliding
      gait = true;
      const S = GAIT_S,
        v = Math.max(0.3, spd),
        j = mode === 'run' ? 1 : sstep(2.3, 3.8, v),
        sp = sstep(5, 8, v),
        cad = lerp(1.08 * (1 + 0.6 * Math.min(v, 2.4)), 2.5 + 0.2 * v, j), // steps a second
        TO = lerp(0.6, lerp(0.36, 0.28, sp), j); // the part of a stride a foot is down
      S.j = j;
      S.kr = lerp(0.9, 1.15, sp);
      S.TO = TO;
      // how far the ankle travels back under the hip while the foot is down, in the body's own size
      S.Dl = Math.max(0.05, (2 * TO * v) / cad / (P.root.scale.y || 1) - lerp(0.18, 0.1, j));
      S.z0 = 0.5 * S.Dl + lerp(0.03, -0.02, j);
      const thTO = GAIT_ik(S.z0 - S.Dl, GAIT_kn(TO)),
        thHS = GAIT_ik(S.z0, GAIT_kn(0)),
        c0 = lerp(GAIT.thW(0), GAIT.thR(0), j),
        cT = lerp(GAIT.thW(TO), GAIT.thR(TO), j);
      S.A = (thHS - thTO) / (c0 - cT);
      S.b = thHS - S.A * c0;
      const u0 = P.ph / (Math.PI * 2);
      P.ph = (P.ph + dt * Math.PI * cad) % (Math.PI * 2);
      const uL = P.ph / (Math.PI * 2),
        uR = (uL + 0.5) % 1;
      P.stepHit = Math.floor(u0 * 2) !== Math.floor(uL * 2); // a heel has just come down
      P.gw += (1 - P.gw) * Math.min(1, dt * 8);
      const kg = lerp(k, 1 - Math.exp(-40 * dt), P.gw); // follow the stride closely once under way
      ky = kg;
      const knL = GAIT_kn(uL),
        knR = GAIT_kn(uR),
        thL = GAIT_th(uL),
        thR = GAIT_th(uR);
      // the hips: the pelvis turns with the swinging leg and the shoulders turn against it; the body sways over
      // the foot it stands on, the free side of the pelvis dips, and the feet land close to the midline
      const c2 = Math.cos(Math.PI * 2 * uL),
        cs = Math.cos(Math.PI * 2 * (uL - TO / 2)),
        rot = lerp(0.06, 0.1, j) * c2,
        sx = lerp(0.022, 0.01, j) * cs,
        ob = lerp(0.045, 0.03, j) * cs,
        w = lerp(0.05, 0.025, j);
      L.g.rotation.x += (-thL - L.g.rotation.x) * kg;
      R.g.rotation.x += (-thR - R.g.rotation.x) * kg;
      L.g.rotation.z += (GAIT_fz(w, L.g.position.x, sx, ob) - L.g.rotation.z) * kg;
      R.g.rotation.z += (GAIT_fz(-w, R.g.position.x, sx, ob) - R.g.rotation.z) * kg;
      L.knee.rotation.x += (knL - L.knee.rotation.x) * kg;
      R.knee.rotation.x += (knR - R.knee.rotation.x) * kg;
      P.hips.rotation.y += (-rot - P.hips.rotation.y) * kg;
      P.hips.rotation.z += (ob - P.hips.rotation.z) * kg;
      P.spine.rotation.y += (rot * lerp(1.7, 2.2, j) - P.spine.rotation.y) * kg;
      P.spine.rotation.z += (-ob - P.spine.rotation.z) * kg;
      P.body.position.x += (sx - P.body.position.x) * kg;
      // arms swing against the legs, a little more back than forward
      const aA = lerp(0.1 + 0.11 * Math.min(v, 2.4), lerp(0.5, 0.85, sp), j),
        aB = lerp(0.07, 0.04, j),
        fL = Math.cos(Math.PI * 2 * (uL - 0.5));
      AL.g.rotation.x += (aB - aA * fL - AL.g.rotation.x) * kg;
      AR.g.rotation.x += (aB + aA * fL - AR.g.rotation.x) * kg;
      AL.g.rotation.z += (lerp(0.1, 0.14, j) - AL.g.rotation.z) * k;
      AR.g.rotation.z += (-lerp(0.1, 0.14, j) - AR.g.rotation.z) * k;
      AL.elbow.rotation.x += (GAIT_elbow(fL, j, sp) - AL.elbow.rotation.x) * kg;
      AR.elbow.rotation.x += (GAIT_elbow(-fL, j, sp) - AR.elbow.rotation.x) * kg;
      set(P.spine, lerp(0.04 + 0.01 * v, lerp(0.12, 0.2, sp), j));
      // height: the foot that is down holds the hips up, on the lowest point of its sole (so a walk rises over
      // the planted leg and is lowest with both feet down, as a real one is); a run leaves the ground between steps
      const inL = uL < TO,
        inR = uR < TO;
      if (inL || inR)
        bodyY = Math.max(inL ? GAIT_reach(thL, knL) : 0, inR ? GAIT_reach(thR, knR) : 0) - GAIT_STAND;
      else {
        const f = uL < 0.5 ? (uL - TO) / (0.5 - TO) : (uR - TO) / (0.5 - TO);
        bodyY =
          lerp(GAIT_reach(thTO, GAIT_kn(TO)), GAIT_reach(thHS, GAIT_kn(0)), f) -
          GAIT_STAND +
          4 * f * (1 - f) * lerp(0.03, 0.05, sp);
      }
    } else if (mode === 'crouch') {
      /* crouched low, as anyone keeping out of sight is: the knees well bent, the weight forward over the feet,
       the back bent over them and the hands held ready in front; moving, short careful steps, the hips kept
       low and level (the foot that is down holds them up, so it stays on the ground) */
      const mv = sstep(0.12, 0.6, spd),
        v = Math.min(spd, 2);
      P.ph = (P.ph + dt * Math.PI * (1.3 + v * 0.8) * mv) % (Math.PI * 2);
      const s = Math.sin(P.ph) * mv,
        c = Math.cos(P.ph) * mv,
        // (the feet are fixed to the shins: a knee folded further would stand them on their toe tips)
        thL = 1.12 + s * 0.3,
        thR = 1.12 - s * 0.3,
        knL = 1.66 + Math.max(0, c) * 0.32,
        knR = 1.66 + Math.max(0, -c) * 0.32;
      set(L.g, -thL);
      set(R.g, -thR);
      set(L.knee, knL);
      set(R.knee, knR);
      set(AL.g, -0.42 - s * 0.12, 0.14);
      set(AR.g, -0.42 + s * 0.12, -0.14);
      set(AL.elbow, -0.95);
      set(AR.elbow, -0.95);
      set(P.spine, 0.74);
      bodyY = Math.max(GAIT_reach(thL, knL), GAIT_reach(thR, knR)) - GAIT_STAND;
    } else if (mode === 'swim' && spd < 0.9) {
      // treading water, as people really do: upright, the water at the collarbones and the head and neck
      // out, legs kicking slowly in turn and the hands sculling to and fro just under the surface (the crawl
      // pose was used even when still, so you floated face-down with one arm stuck up in the air)
      P.ph += dt * 3.2;
      const s = Math.sin(P.ph),
        c = Math.cos(P.ph);
      set(L.g, -0.45 + s * 0.35);
      set(R.g, -0.45 - s * 0.35);
      set(L.knee, 0.85 + c * 0.3);
      set(R.knee, 0.85 - c * 0.3);
      set(AL.g, -0.55 + s * 0.35, 0.95);
      set(AR.g, -0.55 - s * 0.35, -0.95);
      set(AL.elbow, -0.7);
      set(AR.elbow, -0.7);
      set(P.spine, 0.06);
      bodyTilt = 0.12;
      bodyY = -0.85 + c * 0.03;
    } else if (mode === 'swim') {
      P.ph += dt * 5;
      const s = Math.sin(P.ph);
      set(L.g, s * 0.4);
      set(R.g, -s * 0.4);
      set(L.knee, 0.3);
      set(R.knee, 0.3);
      AL.g.rotation.x = -Math.PI + ((P.ph % (Math.PI * 2)) - Math.PI);
      AR.g.rotation.x = -Math.PI + (((P.ph + Math.PI) % (Math.PI * 2)) - Math.PI);
      AL.g.rotation.z -= AL.g.rotation.z * k; // in from treading water's sculling
      AR.g.rotation.z -= AR.g.rotation.z * k;
      set(AL.elbow, -0.3);
      set(AR.elbow, -0.3);
      set(P.spine, 0);
      bodyTilt = 1.25;
    } else if (mode === 'drive' || mode === 'sit') {
      set(L.g, -1.45);
      set(R.g, -1.45);
      set(L.knee, 1.45);
      set(R.knee, 1.45);
      set(AL.g, mode === 'drive' ? -1.0 : -0.2, 0.15);
      set(AR.g, mode === 'drive' ? -1.0 : -0.2, -0.15);
      set(AL.elbow, mode === 'drive' ? -0.5 : -1.2);
      set(AR.elbow, mode === 'drive' ? -0.5 : -1.2);
      set(P.spine, -0.05);
      bodyY = -0.53; // hips drop onto the seat
    } else if (mode === 'ride') {
      set(L.g, -1.15, 0.25);
      set(R.g, -1.15, -0.25);
      set(L.knee, 1.6);
      set(R.knee, 1.6);
      set(AL.g, -1.25, 0.25);
      set(AR.g, -1.25, -0.25);
      set(AL.elbow, -0.3);
      set(AR.elbow, -0.3);
      set(P.spine, 0.45);
      bodyY = -0.3;
    } else if (mode === 'air') {
      set(L.g, -0.6);
      set(R.g, 0.3);
      set(L.knee, 1.1);
      set(R.knee, 0.6);
      set(AL.g, -0.4, 0.9);
      set(AR.g, -0.4, -0.9);
      set(P.spine, 0.1);
    } else if (mode === 'lie') {
      set(L.g, 0.1, 0.15);
      set(R.g, -0.1, -0.2);
      set(L.knee, 0.3);
      set(R.knee, 0.1);
      set(AL.g, -0.3, 1.2);
      set(AR.g, 0.2, -1.4);
      set(P.spine, 0);
      bodyTilt = -Math.PI / 2;
      bodyY = 0.12;
    } else if (mode === 'cheer') {
      P.ph += dt * 8;
      set(AL.g, -2.9 + Math.sin(P.ph) * 0.2, 0.3);
      set(AR.g, -2.9 - Math.sin(P.ph) * 0.2, -0.3);
      set(L.g, 0);
      set(R.g, 0);
      set(L.knee, 0);
      set(R.knee, 0);
      bodyY = Math.abs(Math.sin(P.ph)) * 0.12;
    } else if (mode === 'rope') {
      // fast-roping down from a helicopter: both gloved hands up on the rope in front of the face, one over the
      // other, the rope pinched between the boots, knees a little bent and the body upright
      set(AL.g, -2.8, 0.2);
      set(AR.g, -2.3, -0.2);
      set(AL.elbow, -0.6);
      set(AR.elbow, -0.9);
      set(L.g, -0.32, 0.05);
      set(R.g, -0.2, -0.05);
      set(L.knee, 0.55);
      set(R.knee, 0.4);
      set(P.spine, 0.04);
    } else if (mode === 'hands') {
      // hands up, palms out by the head, shaking a little, leaning back from the gun
      P.ph += dt * 21;
      const sh = Math.sin(P.ph) * 0.035;
      set(AL.g, -2.55 + sh, 0.62);
      set(AR.g, -2.55 - sh, -0.62);
      set(AL.elbow, -1.25);
      set(AR.elbow, -1.25);
      set(L.g, 0);
      set(R.g, 0);
      set(L.knee, 0.06);
      set(R.knee, 0.06);
      set(P.spine, -0.12);
    } else {
      // idle: weight shift and breathing
      P.ph += dt * 1.6;
      set(L.g, 0);
      set(R.g, 0);
      set(L.knee, 0.04);
      set(R.knee, 0.04);
      set(AL.g, Math.sin(P.ph) * 0.03, 0.08);
      set(AR.g, -Math.sin(P.ph) * 0.03, -0.08);
      set(AL.elbow, -0.12);
      set(AR.elbow, -0.12);
      set(P.spine, Math.sin(P.ph) * 0.015);
    }
    // only the bike and lying poses spread the legs sideways: every other pose brings them back
    // together, or they stay splayed after a ride or a fall
    if (mode !== 'ride' && mode !== 'lie' && !gait) {
      L.g.rotation.z -= L.g.rotation.z * k;
      R.g.rotation.z -= R.g.rotation.z * k;
    }
    if (!gait) {
      // the walk's hip turn, sway and shoulder twist settle out in every other pose
      P.gw = 0;
      P.hips.rotation.y -= P.hips.rotation.y * k;
      P.hips.rotation.z -= P.hips.rotation.z * k;
      P.spine.rotation.y -= P.spine.rotation.y * k;
      P.spine.rotation.z -= P.spine.rotation.z * k;
      P.body.position.x -= P.body.position.x * k;
    }
    // skirts flare with the legs, eyes blink now and then (and stay shut when knocked out)
    const swing = Math.max(Math.abs(L.g.rotation.x), Math.abs(R.g.rotation.x));
    P.skirtG.scale.z = 1 + Math.min(0.8, swing * 0.9);
    P.blinkT -= dt;
    if (mode === 'lie') P.eyes.scale.y = 0.12;
    else if (P.blinkT < 0) {
      P.eyes.scale.y = Math.max(0.12, Math.abs(P.blinkT + 0.06) / 0.06);
      if (P.blinkT < -0.12) ((P.blinkT = 1.5 + Math.random() * 3.5), (P.eyes.scale.y = 1));
    } else P.eyes.scale.y = 1;
    P.body.rotation.x += (bodyTilt - P.body.rotation.x) * k;
    P.body.position.y += (bodyY - P.body.position.y) * ky;
    // lying forward in the water (the crawl): the body tips over round the feet, so slide it back to keep the
    // hips over where you are (it was pushed 0.6 m further forward, the head 2 m ahead: a tiny swimmer far
    // off from the camera)
    if (bodyTilt > 0.6) P.body.position.z = -0.85;
    else P.body.position.z += (0 - P.body.position.z) * k;
  }
  /* ---------------- one skinned mesh a person ---------------- */
  const SKN_HOSTS = (P) => [
    P.hips,
    P.spine,
    P.headC,
    P.eyes,
    P.skirtG,
    P.legL.g,
    P.legL.knee,
    P.legR.g,
    P.legR.knee,
    P.armL.g,
    P.armL.elbow,
    P.armR.g,
    P.armR.elbow,
  ];
  // limbs that bend: [upper joint, lower joint, half the length the bend is spread over]
  const SKN_BENDS = [
    [5, 6, 0.055],
    [7, 8, 0.055],
    [9, 10, 0.04],
    [11, 12, 0.04],
  ];
  const _sm = new THREE.Matrix4(),
    _sm2 = new THREE.Matrix4(),
    _sn = new THREE.Matrix3(),
    _sv = new V3(),
    _sv2 = new V3();
  /* Sews the sleeves on. The arm and the body are two shapes that run through each other: where they meet, both are
     drawn out into one rounded surface with the same normals, and both follow the arm half way when it moves, so there
     is no step at the shoulder in any pose. */
  function SKN_sew(hosts, inv, pos, nor, si, sw, sewn) {
    const R = 0.05;
    const body = [];
    for (let v = 0; v < sewn.length; v++)
      if (sewn[v] && si[v * 4] === 1 && pos[v * 3 + 1] > 1.2) body.push(v);
    for (const arm of [9, 11]) {
      const m = _sm.multiplyMatrices(inv, hosts[arm].matrixWorld);
      const back = _sm2.copy(m).invert();
      const side = Math.sign(m.elements[12]);
      const high = (v) =>
        sstep(-0.105, -0.045, _sv.fromArray(pos, v * 3).applyMatrix4(back).y / hosts[arm].scale.y);
      const A = [];
      for (let v = 0; v < sewn.length; v++) if (sewn[v] && si[v * 4] === arm && high(v) > 0) A.push(v);
      const T = body.filter((v) => pos[v * 3] * side > 0.03);
      const [oa, ot] = [A.filter((v) => sewn[v] === 1), T.filter((v) => sewn[v] === 1)];
      if (!oa.length || !ot.length) continue;
      const p0 = Float32Array.from(pos);
      const n0 = Float32Array.from(nor);
      // how far p stands off the other shape, and which way that shape faces there (from its nearest few points)
      const off = (v, set) => {
        const [x, y, z] = [p0[v * 3], p0[v * 3 + 1], p0[v * 3 + 2]];
        const best = [];
        for (const u of set) {
          const d = (p0[u * 3] - x) ** 2 + (p0[u * 3 + 1] - y) ** 2 + (p0[u * 3 + 2] - z) ** 2;
          if (best.length < 4 || d < best[3][0]) {
            best.push([d, u]);
            best.sort((a, b) => a[0] - b[0]);
            if (best.length > 4) best.pop();
          }
        }
        let [W, D, X, Y, Z] = [0, 0, 0, 0, 0];
        for (const [d, u] of best) {
          const w = 1 / (d + 2e-5);
          const [a, b, c] = [n0[u * 3], n0[u * 3 + 1], n0[u * 3 + 2]];
          W += w;
          D += w * ((x - p0[u * 3]) * a + (y - p0[u * 3 + 1]) * b + (z - p0[u * 3 + 2]) * c);
          X += w * a;
          Y += w * b;
          Z += w * c;
        }
        const l = Math.hypot(X, Y, Z) || 1;
        return [D / W, X / l, Y / l, Z / l];
      };
      const sew = (list, other, isArm) => {
        for (const v of list) {
          const [d, X, Y, Z] = off(v, other);
          if (d > R) continue;
          const hi = high(v);
          const u = d <= 0 ? 1 : 1 - d / R;
          const k = u * u * (3 - 2 * u) * hi;
          // (what lies inside the other shape stays there, and goes with it)
          const w = 0.5 * k;
          si[v * 4] = isArm ? arm : 1;
          sw[v * 4] = 1 - w - (sw[v * 4 + 1] || 0);
          si[v * 4 + 2] = isArm ? 1 : arm;
          sw[v * 4 + 2] = w;
          if (sewn[v] !== 1 || d < -0.03) continue;
          const e = v * 3;
          const [a, b, c] = [n0[e], n0[e + 1], n0[e + 2]];
          const turn = 1 - Math.max(-0.2, a * X + b * Y + c * Z);
          const n = _sv2.set(a + X * k, b + Y * k, c + Z * k).normalize();
          const out = R * 0.3 * u * u * hi * Math.min(1, turn) * sstep(-0.03, 0, d);
          n.toArray(nor, e);
          pos[e] += n.x * out;
          pos[e + 1] += n.y * out;
          pos[e + 2] += n.z * out;
        }
      };
      sew(A, ot, true);
      sew(T, oa, false);
    }
  }
  function SKN_merge(P) {
    P.root.updateMatrixWorld(true);
    const hosts = SKN_HOSTS(P),
      inv = P.root.matrixWorld.clone().invert(),
      list = P.meshes.map((m) => ({
        g: m.geometry,
        m,
        j: hosts.indexOf(m.parent),
        flat: m.material === PMAT_FLAT,
      }));
    let nv = 0,
      ni = 0;
    for (const q of list) {
      nv += q.g.attributes.position.count;
      ni += q.g.index.count;
    }
    const pos = new Float32Array(nv * 3),
      nor = new Float32Array(nv * 3),
      col = new Float32Array(nv * 3),
      kind = new Float32Array(nv),
      si = new Uint8Array(nv * 4),
      sw = new Float32Array(nv * 4),
      sewn = new Uint8Array(nv),
      idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v0 = 0,
      i0 = 0;
    for (const { g, m, j, flat } of list) {
      const { position: gp, normal: gn, color: gc, aK } = g.attributes,
        n = gp.count,
        bend = SKN_BENDS.find((b) => b[0] === j || b[1] === j);
      _sm.multiplyMatrices(inv, m.matrixWorld);
      _sn.getNormalMatrix(_sm);
      // into the lower joint's own space, to know how far above or below the bend a point is
      if (bend) _sm2.copy(hosts[bend[1]].matrixWorld).invert().multiply(m.matrixWorld);
      for (let i = 0; i < n; i++) {
        const v = v0 + i;
        _sv.fromBufferAttribute(gp, i);
        if (bend) {
          const y = _sv2.copy(_sv).applyMatrix4(_sm2).y,
            w = sstep(bend[2], -bend[2], y);
          si[v * 4] = bend[0];
          si[v * 4 + 1] = bend[1];
          sw[v * 4] = 1 - w;
          sw[v * 4 + 1] = w;
        } else {
          si[v * 4] = j;
          sw[v * 4] = 1;
        }
        _sv.applyMatrix4(_sm).toArray(pos, v * 3);
        _sv
          .fromBufferAttribute(gn, i)
          .applyMatrix3(_sn)
          .normalize()
          .toArray(nor, v * 3);
        kind[v] = flat ? BOD_KIND.eye : aK ? aK.getX(i) : 0;
      }
      col.set(gc.array, v0 * 3);
      if (g.userData.sewn) sewn.set(g.userData.sewn, v0);
      for (let i = 0; i < g.index.count; i++) idx[i0 + i] = v0 + g.index.getX(i);
      v0 += n;
      i0 += g.index.count;
    }
    SKN_sew(hosts, inv, pos, nor, si, sw, sewn);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(kind, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    // big enough for any pose, so nobody is dropped at the edge of the screen with an arm out
    g.boundingSphere = new THREE.Sphere(new V3(0, 0.95, 0), 1.45);
    g.boundingBox = new THREE.Box3(new V3(-0.9, -0.3, -0.9), new V3(0.9, 2.3, 0.9));
    const two = P.meshes.some((m) => m.material === BOD_MAT2);
    for (const m of P.meshes) {
      m.parent.remove(m);
      m.geometry.dispose();
    }
    P.meshes.length = 0;
    return { g, two };
  }

  const SKN = new Map(); // look -> { geos: [near, far], refs, joints }
  let SKN_n = 0;
  const SKN_gid = new Map(); // gear functions, told apart in the key
  function SKN_key(L) {
    const { gear, ...rest } = L;
    if (gear && !SKN_gid.has(gear)) SKN_gid.set(gear, ++SKN_n);
    return JSON.stringify(rest) + (gear ? '#' + SKN_gid.get(gear) + (L.gearKey || '') : '');
  }
  const SKN_raw = (fn) => {
    const old = CM && CM.legacyMode;
    if (CM) CM.legacyMode = true;
    try {
      return fn();
    } finally {
      if (CM) CM.legacyMode = old;
    }
  };
  let SKN_detail = true;
  const SKN_MATS = new Set();
  function SKN_mat(two) {
    const m = BOD_mat(two ? THREE.DoubleSide : THREE.FrontSide);
    if (SKN_detail) m.defines = Object.assign({}, m.defines, { BOD_DETAIL: 1 });
    SKN_MATS.add(m);
    return m;
  }
  const SKN_shared = [null, null];

  /* look: see HUMAN.look(). o.own: a material of its own (to flash, freeze or bloody one person); o.keep: hold on to
   the shape when nobody wears it, for looks that come back often */
  function SKN_make(look, o = {}) {
    const L = Object.assign(defaultLook(look && look.body === 'f'), look), // (far: only ever seen from a way off, so the full body is never built)
      key = SKN_key(L) + (o.far ? '|far' : '');
    let e = SKN.get(key);
    const P = makeRig();
    if (!e) {
      if (o.far) LOD = 1;
      try {
        SKN_raw(() => setLook(P, L));
      } finally {
        LOD = 0;
      }
      const { g, two } = SKN_merge(P),
        js = SKN_HOSTS(P).concat(P.head);
      e = {
        key,
        geos: [g, o.far ? g : null],
        two,
        refs: 0,
        keep: false,
        joints: js.map((j) => [j.position.clone(), j.scale.clone()]),
      };
      SKN.set(key, e);
    } else {
      P.look = L;
      SKN_HOSTS(P)
        .concat(P.head)
        .forEach((j, i) => {
          j.position.copy(e.joints[i][0]);
          j.scale.copy(e.joints[i][1]);
        });
    }
    if (o.keep) e.keep = true;
    e.refs++;
    P.root.updateMatrixWorld(true);
    const inv = P.root.matrixWorld.clone().invert(),
      bones = SKN_HOSTS(P);
    P.skeleton = new THREE.Skeleton(
      bones,
      bones.map((b) => new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert()),
    );
    P.own = !!o.own;
    P.mat = o.own ? SKN_mat(e.two) : (SKN_shared[+e.two] ||= SKN_mat(e.two));
    P.mesh = new THREE.SkinnedMesh(e.geos[0], P.mat);
    P.mesh.bind(P.skeleton, new THREE.Matrix4());
    P.mesh.castShadow = true;
    P.mesh.receiveShadow = !!o.receive;
    P.root.add(P.mesh);
    P.entry = e;
    P.near = true;
    return P;
  }
  // the far body: built the first time anyone with this look is far away
  function SKN_near(P, on) {
    if (P.near === on) return;
    P.near = on;
    const e = P.entry;
    if (!on && !e.geos[1]) {
      const Q = makeRig();
      LOD = 1;
      try {
        SKN_raw(() => setLook(Q, P.look));
        e.geos[1] = SKN_merge(Q).g;
      } finally {
        LOD = 0;
      }
    }
    P.mesh.geometry = e.geos[on ? 0 : 1];
    P.mesh.castShadow = on;
  }
  function SKN_dispose(P) {
    if (P.gone) return;
    P.gone = true;
    if (P.root.parent) P.root.parent.remove(P.root);
    P.skeleton.dispose();
    if (P.own) {
      SKN_MATS.delete(P.mat);
      P.mat.dispose();
    }
    const e = P.entry;
    if (--e.refs <= 0 && !e.keep) {
      for (const g of e.geos) if (g) g.dispose();
      SKN.delete(e.key);
    }
  }
  /* A crowd that only stands about: people posed once and frozen into one ordinary mesh (one draw call for all).
     list: [look, pose, x, y, z, ry][]; pose is a mode of anim, or a function (P) that sets the joints itself. */ /** Points closer together than cell metres made one: a person for the back of a crowd. */
  function SKN_thin(d, cell) {
    const at = new Map(),
      to = [],
      out = { pos: [], nor: [], col: [], kind: [], idx: [] },
      n = [];
    for (let i = 0; i < d.kind.length; i++) {
      const p = [d.pos[i * 3], d.pos[i * 3 + 1], d.pos[i * 3 + 2]],
        c = [d.col[i * 3], d.col[i * 3 + 1], d.col[i * 3 + 2]],
        // (never joining skin to cloth, or one colour to another)
        key = `${p.map((v) => Math.round(v / cell))}|${Math.round(d.kind[i])}|${c.map((v) => Math.round(Math.sqrt(v) * 6))}`;
      let k = at.get(key);
      if (k === undefined) {
        at.set(key, (k = out.kind.length));
        out.pos.push(0, 0, 0);
        out.nor.push(0, 0, 0);
        out.col.push(...c);
        out.kind.push(d.kind[i]);
        n.push(0);
      }
      for (let q = 0; q < 3; q++) {
        out.pos[k * 3 + q] += p[q];
        out.nor[k * 3 + q] += d.nor[i * 3 + q];
      }
      n[k]++;
      to.push(k);
    }
    n.forEach((m, k) => {
      const l = Math.hypot(out.nor[k * 3], out.nor[k * 3 + 1], out.nor[k * 3 + 2]) || 1;
      for (let q = 0; q < 3; q++) {
        out.pos[k * 3 + q] /= m;
        out.nor[k * 3 + q] /= l;
      }
    });
    const seen = new Set();
    for (let i = 0; i < d.idx.length; i += 3) {
      const [a, b, c] = [to[d.idx[i]], to[d.idx[i + 1]], to[d.idx[i + 2]]];
      if (a === b || b === c || a === c) continue;
      const key = [a, b, c].sort((x, y) => x - y).join();
      if (seen.has(key)) continue;
      seen.add(key);
      out.idx.push(a, b, c);
    }
    return out;
  }
  function SKN_crowd(list, { near = true, receive = false, cell = 0 } = {}) {
    const pos = [],
      nor = [],
      col = [],
      kind = [],
      idx = [],
      v = new V3(),
      a = new V3(),
      q = new V3();
    let two = false;
    for (const [look, pose, x, y, z, ry] of list) {
      const P = SKN_make(look, { keep: true, far: !near });
      two = two || P.entry.two;
      for (let i = 0; i < 40; i++) animPerson(P, 0.05, typeof pose === 'string' ? pose : 'idle', 0);
      if (typeof pose === 'function') pose(P);
      P.root.position.set(x, y, z);
      P.root.rotation.y = ry;
      P.root.updateMatrixWorld(true);
      P.skeleton.update();
      const g = P.mesh.geometry,
        { position, normal, color, aK, skinIndex, skinWeight } = g.attributes,
        bones = P.skeleton.bones.map((b, i) =>
          new THREE.Matrix4().multiplyMatrices(b.matrixWorld, P.skeleton.boneInverses[i]),
        ),
        base = pos.length / 3;
      const norms = bones.map((m) => new THREE.Matrix3().setFromMatrix4(m));
      for (let i = 0; i < position.count; i++) {
        q.set(0, 0, 0);
        a.set(0, 0, 0);
        for (let k = 0; k < 3; k++) {
          const w = skinWeight.array[i * 4 + k];
          if (!w) continue;
          const j = skinIndex.array[i * 4 + k];
          q.addScaledVector(v.fromBufferAttribute(position, i).applyMatrix4(bones[j]), w);
          a.addScaledVector(v.fromBufferAttribute(normal, i).applyMatrix3(norms[j]), w);
        }
        a.normalize();
        pos.push(q.x, q.y, q.z);
        nor.push(a.x, a.y, a.z);
        col.push(color.getX(i), color.getY(i), color.getZ(i));
        kind.push(aK.getX(i));
      }
      for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
      SKN_dispose(P);
    } // (a list of cells: the same people at each of those levels of detail)
    if (Array.isArray(cell)) return cell.map((c) => made(SKN_thin({ pos, nor, col, kind, idx }, c)));
    return made(cell ? SKN_thin({ pos, nor, col, kind, idx }, cell) : { pos, nor, col, kind, idx });
    function made(d) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3));
      g.setAttribute('aK', new THREE.Float32BufferAttribute(d.kind, 1));
      g.setIndex(d.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(d.idx, 1) : d.idx);
      const m = new THREE.Mesh(g, (SKN_shared[+two] ||= SKN_mat(two)));
      m.castShadow = true;
      m.receiveShadow = receive;
      return m;
    }
  }
  // a place to hold things: the palm of a hand, its -y pointing on along the forearm, +z to the thumb side
  function SKN_hand(P, side) {
    const A = side === 'L' ? P.armL : P.armR;
    if (!A.palm) {
      A.palm = new THREE.Group();
      A.palm.position.set((side === 'L' ? -1 : 1) * 0.022, -RIG.fo - 0.075, 0.004);
      A.elbow.add(A.palm);
    }
    return A.palm;
  }

  globalThis.HUMAN = {
    make: SKN_make,
    dispose: SKN_dispose,
    anim: animPerson,
    near: SKN_near,
    hand: SKN_hand,
    crowd: SKN_crowd,
    /** The materials people are drawn with, for a game that adds something to them. */
    mats: SKN_MATS,
    look: defaultLook,
    random: randomLook,
    RIG,
    SKINS,
    HAIR_COLS,
    KIND: BOD_KIND,
    fill: BOD_U.fill,
    // creases, weave and strands: for machines that can spare it
    quality(on) {
      if (SKN_detail === on) return;
      SKN_detail = on;
      for (const m of SKN_MATS) {
        m.defines = Object.assign({}, m.defines);
        if (on) m.defines.BOD_DETAIL = 1;
        else delete m.defines.BOD_DETAIL;
        m.needsUpdate = true;
      }
    },
    // the shapes and helpers gear is made with
    kit: {
      TM,
      SPH,
      CAPG,
      CYL,
      CONE,
      TOR,
      DOME,
      BLOT,
      loft: BOD_loft,
      torso: BOD_torso,
      sleeve: BOD_sleeve,
      limb: BOD_limb,
      lathe,
      geo,
      shade: shadeHex,
      mix: mixHex,
      raw: SKN_raw,
      merge: mergeParts,
    },
  };
  if (CM) CM.legacyMode = CM0;
})();
