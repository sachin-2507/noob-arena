/* Palmora's ground close up: the same idea as facade.js, for what you walk and drive on. From far off (and on Low)
   the ground is its painted pattern (textures.js), which repeats every few metres. Nearer, the material adds what
   the pattern is too coarse for, worked out from where on the map the spot is, so nothing repeats: the stones in
   the tarmac, cracks sealed with tar, patches where the road has been dug up, lanes polished by tyres and marked by
   oil, paint worn off the stones, concrete with its joints and broom marks, pavers with real edges, blades of
   grass, ripples in the sand */
'use strict';

const GRD_COMMON = `
#define GRD_ON
varying vec3 vGP;
varying vec3 vGN;
vec3 grdN = vec3(0.0);
float grdR = 1.0;
float gdH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float gdN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gdH(i), gdH(i + vec2(1.0, 0.0)), f.x), mix(gdH(i + vec2(0.0, 1.0)), gdH(i + vec2(1.0, 1.0)), f.x), f.y);
}
float gdL(float d, float w, float f) { return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f + 0.2); }
// stones packed together, s of them to the metre: x how near the middle of one, y a number of its own, zw its slope
vec4 gdStone(vec2 p, float s) {
  p *= s;
  vec2 i = floor(p), f = p - i, bd = vec2(0.0);
  float best = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    float h = gdH(i + g);
    vec2 d = g + 0.2 + 0.6 * vec2(h, fract(h * 57.3)) - f;
    float l = dot(d, d);
    if (l < best) { best = l; id = fract(h * 91.7); bd = d; }
  }
  return vec4(1.0 - sqrt(best), id, bd);
}
`;
/* tarmac. st: the stones; the road's own wear only on the streets (the grid of world.js) */
const GRD_TAR = (street) => `
  float big = gdN(p * 0.11), mid = gdN(p * 0.9 + 7.0);
  // (the pattern itself repeats, and its soft spots show: mostly its average, and a touch of brown in the grey)
  c = mix(c, textureLod(map, vUv, 9.0).rgb * diffuse, 0.8) * vec3(1.07, 1.0, 0.9);
  c *= 0.86 + 0.2 * big + 0.1 * (mid - 0.5);
  float tar = 0.0, iron = 0.0;
  ${
    street
      ? `
  // which street this is, if any: the way along it, and across it from its middle
  vec2 rd = mod(p + ${(720 + SPC / 2).toFixed(1)}, ${SPC.toFixed(1)}) - ${(SPC / 2).toFixed(1)};
  bool ns = abs(rd.x) < ${HW.toFixed(1)}, ew = abs(rd.y) < ${HW.toFixed(1)};
  if (ns != ew) {
    float ac = ns ? rd.x : rd.y, al = ns ? p.y : p.x, ln = mod(abs(ac), 3.5) - 1.75;
    // two polished tracks to a lane, and the drips of oil between them
    float tr = smoothstep(0.42, 0.1, abs(abs(ln) - 0.78)), oil = abs(ln) < 0.42 ? smoothstep(0.42, 0.0, abs(ln)) * smoothstep(0.35, 0.8, gdN(vec2(ac * 2.0, al * 0.35))) : 0.0;
    c *= 1.0 + 0.1 * tr - 0.24 * oil; r -= 0.07 * tr + 0.12 * oil;
    // dug up and filled in again: a darker, finer patch with a line of tar round it
    vec2 q = vec2(ac + 7.0, al), pc = floor(q / vec2(7.0, 23.0)), pq = q - pc * vec2(7.0, 23.0);
    float ph = gdH(pc + (ns ? 3.0 : 71.0) + floor(p / 90.0) * 7.0);
    if (ph < 0.4) {
      vec2 hs = vec2(0.6 + 1.1 * fract(ph * 31.0), 0.8 + 3.2 * fract(ph * 77.0)), ce = vec2(3.5 + (fract(ph * 13.0) - 0.5) * 2.4, 11.5 + (fract(ph * 57.0) - 0.5) * 12.0);
      vec2 e = hs - abs(pq - ce);
      float d = min(e.x, e.y);
      c *= mix(1.0, 0.74, clamp(d / f + 0.5, 0.0, 1.0));
      if (abs(d) < 0.1 + f) tar = max(tar, gdL(d + (gdN(p * 9.0) - 0.5) * 0.02, 0.022, f));
    }
    // dust and grit the tyres throw to the gutter
    float gu = smoothstep(5.9, 7.0, abs(ac));
    if (gu > 0.0) c = mix(c, vec3(0.17, 0.155, 0.13), gu * (0.3 + 0.5 * gdN(p * vec2(3.0) + 4.0)) * 0.6);
  }`
      : ''
  }
  // cracks: thin and open here, run over with a bead of tar there
  float cz = f < 0.12 ? gdN(p * 0.06 + 5.0) : 0.0;
  if (cz > 0.42) {
    vec2 cw = p + (vec2(gdN(p * 1.7), gdN(p * 1.7 + 31.0)) - 0.5) * 0.7;
    float cn = gdN(cw * 0.23 + 11.0);
    if (abs(cn - 0.5) < 0.03) {
      float cd = abs(cn - 0.5) / max(length(vec2(gdN(cw * 0.23 + vec2(11.02, 11.0)) - cn, gdN(cw * 0.23 + vec2(11.0, 11.02)) - cn)) / 0.02 * 0.23, 0.02),
        sealed = step(0.56, cz), lk = gdL(cd, sealed > 0.5 ? 0.035 : 0.006, f) * smoothstep(0.42, 0.47, cz) * smoothstep(0.12, 0.08, f);
      tar = max(tar, lk * sealed);
      c *= 1.0 - 0.6 * lk * (1.0 - sealed);
    }
  }
  c = mix(c, vec3(0.022, 0.022, 0.024), tar * 0.85); r = mix(r, 0.42, tar);
  if (near > 0.0) {
    vec4 st = gdStone(p, 62.0);
    float top = smoothstep(0.25, 0.75, st.x);
    vec3 sc = mix(vec3(0.045), mix(vec3(0.1, 0.1, 0.102), vec3(0.3, 0.285, 0.26), st.y * st.y), top);
    c = mix(c, c * sc / 0.115, near * 0.7 * (1.0 - tar));
    n.xz += st.zw * top * 0.75 * near * (1.0 - 0.8 * tar);
  }`;
// each kind of ground. c its colour (already the pattern's), n the way it faces, r its roughness, near 0..1
const GRD_KIND = {
  asphalt: () => GRD_TAR(true),
  lot: () => GRD_TAR(false),
  drive: () => GRD_TAR(false),
  /* concrete, cast in 2 m squares: a joint between them, the marks of the broom drawn across each while it was
     wet, a smooth margin at its edge, hairlines, old chewing gum */
  sidewalk: `
  vec2 sq = p / 2.0, si = floor(sq), sf = (sq - si) * 2.0;
  float sh = gdH(si + 9.0), ed = min(min(sf.x, 2.0 - sf.x), min(sf.y, 2.0 - sf.y));
  vec3 cc = mix(vec3(0.27, 0.253, 0.222), vec3(0.345, 0.326, 0.288), sh) * (0.88 + 0.22 * gdN(p * 0.7 + 3.0));
  float grit = gdN(p * 90.0);
  cc *= 1.0 + (grit - 0.5) * 0.24 * near;
  cc *= 1.0 - 0.13 * smoothstep(0.5, 0.75, gdN(p * 2.3 + sh * 40.0));
  float br = gdN(vec2(p.x * 3.0, p.y * 210.0)) - 0.5, plain = smoothstep(0.05, 0.08, ed);
  n.z += br * 0.35 * near * plain; cc *= 1.0 + br * 0.1 * near * plain;
  float jt = gdL(ed, 0.007, f);
  cc *= 1.0 - 0.62 * jt; n.xz += (step(ed, 0.02) * near * 0.35) * vec2(sf.x < 0.02 ? -1.0 : sf.x > 1.98 ? 1.0 : 0.0, sf.y < 0.02 ? -1.0 : sf.y > 1.98 ? 1.0 : 0.0);
  if (sh > 0.72) { float hl = abs(gdN(p * 1.3 + sh * 90.0) + (gdN(p * 7.0) - 0.5) * 0.16 + (gdN(p * 23.0) - 0.5) * 0.05 - 0.5) + 0.02 * smoothstep(0.35, 0.6, gdN(p * 0.9 + 60.0)); cc *= 1.0 - 0.42 * clamp((0.006 - hl) / (f * 1.3) + 0.5, 0.0, 1.0) * min(1.0, 0.012 / f); }
  vec2 gm = floor(p * 2.6), gq = fract(p * 2.6) - 0.5 - (vec2(gdH(gm), gdH(gm + 40.0)) - 0.5) * 0.7;
  if (gdH(gm + 80.0) < 0.16) cc *= 1.0 - 0.4 * clamp((0.045 - length(gq)) / (f * 2.6) + 0.5, 0.0, 1.0);
  c = mix(c, cc, up);`,
  /* a filling station's forecourt: concrete poured in bays of 3.5 m, black sealant in the joints, clouded, worn dark
     where tyres run up to the pumps (the lanes between the islands lie on every seventh metre) */
  pour: `
  vec2 sq = p / 3.5, si = floor(sq), sf = (sq - si) * 3.5;
  float sh = gdH(si + 21.0), ed = min(min(sf.x, 3.5 - sf.x), min(sf.y, 3.5 - sf.y));
  vec3 cc = mix(vec3(0.262, 0.249, 0.22), vec3(0.325, 0.311, 0.279), sh) * (0.84 + 0.28 * gdN(p * 0.55 + 7.0));
  cc *= 1.0 + (gdN(p * 95.0) - 0.5) * 0.24 * near;
  cc *= 1.0 - 0.12 * smoothstep(0.5, 0.78, gdN(p * 2.1 + sh * 30.0));
  float br = gdN(vec2(p.x * 170.0, p.y * 3.0)) - 0.5;
  n.x += br * 0.22 * near; cc *= 1.0 + br * 0.08 * near;
  float lx = abs(mod(p.x + 3.5, 7.0) - 3.5), ty = max(smoothstep(0.34, 0.05, abs(lx - 0.75)), smoothstep(0.34, 0.05, abs(lx - 2.25)));
  cc *= 1.0 - 0.2 * ty * (0.35 + 0.65 * gdN(vec2(p.x * 5.0, p.y * 0.5)));
  float hl = abs(gdN(p * 0.8 + sh * 90.0) + (gdN(p * 5.0) - 0.5) * 0.14 + (gdN(p * 19.0) - 0.5) * 0.05 - 0.5);
  if (sh > 0.66) cc *= 1.0 - 0.45 * clamp((0.004 - hl) / (f * 1.1) + 0.5, 0.0, 1.0) * min(1.0, 0.012 / f);
  float jt = gdL(ed, 0.011 + 0.004 * gdN(p * 9.0), f);
  cc = mix(cc, vec3(0.045, 0.043, 0.04), jt * 0.9); r -= 0.25 * jt;
  c = mix(c, cc, up);`,
  // pavers, a metre by a half, laid in running bond: rounded edges, sand in the joints, no two alike
  plaza: `
  vec2 pr = vec2(p.x, p.y / 0.5); float row = floor(pr.y); pr.x += mod(row, 2.0) * 0.5;
  vec2 pi = vec2(floor(pr.x), row), pf = vec2(fract(pr.x), fract(pr.y) * 0.5);
  float ph = gdH(pi + 5.0), px = min(pf.x, 1.0 - pf.x), py = min(pf.y, 0.5 - pf.y), pe = min(px, py);
  vec3 pc = mix(vec3(0.33, 0.275, 0.2), vec3(0.41, 0.365, 0.3), ph) * (0.88 + 0.2 * gdN(p * 0.5 + 3.0));
  pc *= 1.0 + (gdN(p * 110.0) - 0.5) * 0.3 * near + (gdN(p * 13.0 + ph * 30.0) - 0.5) * 0.12;
  pc = mix(pc, vec3(0.15, 0.125, 0.09), gdL(pe, 0.006, f) * 0.85);
  n.xz += near * 0.55 * smoothstep(0.022, 0.006, pe) * (px < py ? vec2(pf.x < 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, pf.y < 0.25 ? -1.0 : 1.0));
  n.xz += (vec2(ph, fract(ph * 17.0)) - 0.5) * 0.035;
  c = mix(c, pc, up);`,
  /* a lawn: broad patches of richer and drier grass, clover here and there, and close to the eye the blades
     themselves, each leaning its own way, dark down between them */
  grass: `
  float g1 = gdN(p * 0.045), g2 = gdN(p * 0.31 + 9.0), g3 = gdN(p * 1.9 + 3.0);
  c = mix(c, textureLod(map, vUv, 9.0).rgb * diffuse, 0.55);
  c *= mix(vec3(0.55, 0.68, 0.6), vec3(0.98, 0.93, 0.74), clamp(g1 * 0.7 + g2 * 0.45, 0.0, 1.0)) * (0.84 + 0.32 * g3);
  c = mix(c, c * vec3(1.35, 1.12, 0.8), smoothstep(0.66, 0.85, gdN(p * 0.17 + 51.0)) * 0.6);
  if (near > 0.0) {
    float deep = 0.0; vec2 lean = vec2(0.0); float tone = 0.5;
    for (int i = 0; i < 3; i++) {
      // three layers of blades, each its own direction in each small patch
      float fi = float(i);
      vec2 pp = p * (31.0 + fi * 9.0) + fi * 17.3, ci = floor(pp);
      float a = gdH(ci + fi * 31.0) * 6.283;
      vec2 dr = vec2(cos(a), sin(a)), l = fract(pp) - 0.5;
      float ac = dot(l, vec2(-dr.y, dr.x)) + (gdN(pp * 0.9) - 0.5) * 0.3, al = dot(l, dr), bl = abs(fract(ac * 1.7 + a) - 0.5) * 2.0, h = (1.0 - bl) * (0.55 + 0.45 * al) + fi * 0.08;
      if (h > deep) { deep = h; lean = dr * 0.55 + vec2(-dr.y, dr.x) * (fract(ac * 1.7 + a) - 0.5) * 0.9; tone = fract(a * 3.7 + floor(ac * 1.7 + a) * 0.37); }
    }
    vec3 bc = c * mix(0.5, 1.3, smoothstep(0.1, 0.85, deep)) * mix(vec3(0.85, 0.95, 0.8), vec3(1.22, 1.12, 0.95), tone);
    c = mix(c, bc, near); n.xz += lean * near * 0.7;
  }`,
  // sand: ripples blown across it, every grain its own shade, trodden into hollows
  sand: `
  float s1 = gdN(p * 0.07), s2 = gdN(p * 0.8 + 4.0);
  c *= 0.9 + 0.14 * s1 + 0.08 * (s2 - 0.5);
  float w = p.y * 34.0 + 5.0 * gdN(p * 0.9) + 9.0 * gdN(p * 0.21), rp = 1.0 - smoothstep(0.012, 0.05, f);
  float amt = smoothstep(0.3, 0.65, gdN(p * 0.13 + 8.0));
  n.z += cos(w) * 0.28 * rp * amt; c *= 1.0 + 0.05 * sin(w) * rp * amt;
  vec2 hv = vec2(gdN(p * 4.1), gdN(p * 4.1 + 33.0)) - 0.5; n.xz += hv * 0.55 * (1.0 - smoothstep(0.03, 0.12, f)) * (1.0 - amt * 0.7);
  c *= 1.0 + (gdH(floor(p * 260.0)) - 0.5) * 0.4 * near;`,
  // road paint: laid thick, but the stones it covered wear through it, most where the tyres go. (The light stone
  // edge along the kerbs is drawn with it, W_curbTop: granite, a joint every metre and a half)
  marks: () => `
  if (abs(vGP.y - 0.152) < 0.004) {
    vec2 rd = abs(mod(p + ${(720 + SPC / 2).toFixed(1)}, ${SPC.toFixed(1)}) - ${(SPC / 2).toFixed(1)});
    float al = abs(rd.x - 7.15) < 0.4 ? p.y : p.x;
    c *= 0.86 + (gdH(floor(p * 170.0)) - 0.5) * 0.5 * near + (gdN(p * 2.0) - 0.5) * 0.2 - 0.1 * gdN(p * 9.0);
    c *= 1.0 - 0.6 * gdL(abs(fract(al / 1.5) - 0.5) * 1.5 - 0.75, 0.006, f);
  } else if (vGP.y < 0.2) {
    float wn = gdN(p * 1.3 + 5.0) * 0.34 + gdN(p * 11.0) * 0.3 + gdN(p * 29.0 + 3.0) * 0.24 + gdN(p * 71.0) * 0.2,
      sm = 1.0 - smoothstep(0.012, 0.05, f), hole = mix(0.12, smoothstep(0.62, 0.7, wn), sm);
    if (near > 0.0) { vec4 st = gdStone(p, 62.0); hole = max(hole, near * smoothstep(0.62, 0.8, st.x) * smoothstep(0.5, 0.62, wn) * 0.7); n.xz += st.zw * smoothstep(0.25, 0.75, st.x) * 0.4 * near; }
    c = mix(c * (0.9 + 0.12 * gdN(p * 0.6)), vec3(0.085, 0.08, 0.073), hole * 0.85 * step(0.2, c.g));
  }`,
  // granite kerb stones: speckled, the front edge rubbed by tyres
  curb: `
  float ck = gdH(floor(vec3(vGP).xz * 160.0) + floor(vGP.y * 160.0) * 7.0);
  c *= 1.0 + (ck - 0.5) * 0.5 * near + (gdN(p * 2.0) - 0.5) * 0.16;
  c *= 1.0 - 0.45 * (1.0 - up) * smoothstep(0.12, 0.0, vGP.y) * (0.4 + 0.6 * gdN(p * 1.7));`,
};
GRD_KIND.path = GRD_KIND.plaza;
GRD_KIND.drygrass = GRD_KIND.grass;

function W_groundMat(name, m) {
  const code = GRD_KIND[name];
  if (!code || m.userData.grd) return m; // (once: the rain adds to it after, FX_wetPatch)
  m.userData.grd = true;
  const full = () => Q().env && renderer.capabilities.isWebGL2;
  m.onBeforeCompile = (sh) => {
    if (!full()) return;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGP;\nvarying vec3 vGN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = (modelMatrix * vec4(position, 1.0)).xyz;\nvGN = mat3(modelMatrix) * normal;'); // prettier-ignore
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GRD_COMMON)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  grdN = normalize(vGN);
  float up = step(0.9, grdN.y);
  vec2 p = vGP.xz;
  float f = max(length(dFdx(vGP)), length(dFdy(vGP))) + 1e-6, near = (1.0 - smoothstep(0.004, 0.016, f)) * ${name === 'curb' ? '1.0' : 'up'};
  if (${name === 'curb' ? 'true' : 'up > 0.5'}) {
    vec3 c = diffuseColor.rgb, n = grdN;
    float r = 0.0;
    ${typeof code === 'function' ? code() : code}
    diffuseColor.rgb = max(c, vec3(0.0));
    grdN = normalize(n);
    grdR = 1.0 + r;
  }
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * grdR, 0.02, 1.0);') // prettier-ignore
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(grdN, 0.0)).xyz) * (dot(grdN, normalize(vGN)) < 0.0 ? -1.0 : 1.0);'); // prettier-ignore
    // (grass has no sheen of its own at a low angle: that would whiten the far side of every lawn)
    if (name === 'grass' || name === 'drygrass')
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.1;',
      );
  };
  m.customProgramCacheKey = () => 'grd-' + (full() ? name : 'flat');
  return m;
}

/* ---------------- the lawn itself: blades of grass round you ---------------- */
/* one patch of blades, half a metre square, drawn again for every half metre of grass within a few metres of the
   eye. Where grass is comes from the world's own faces as they are built (GRS_learn): on a grass face, not under a
   path, a drive or anything else laid over it, and clear of whatever stands there */
const GRS = { faces: new Map(), blocks: new Map(), at: null, mesh: null, q: '', n: 0 };
const GRS_CELL = 10,
  GRS_B = 2.5, // a block: five patches by five, worked out once and kept
  GRS_LV = { high: { r: 10, n: 72 }, medium: { r: 7, n: 48 } };
const GRS_U = {
  grsMap: { value: null },
  grsT: { value: 0 },
  grsR: { value: 13 },
  grsEye: { value: new V3() },
  grsFeet: { value: new V3(0, -99, 0) },
};
const GRS_key = (a, b) => a * 4096 + b;
function GRS_learn(name, gb) {
  const kind = name === 'grass' ? 1 : name === 'drygrass' ? 2 : 0,
    P = gb.p.a,
    N = gb.n.a;
  for (let i = 0; i < gb.ix.length; i += 3) {
    const i0 = gb.ix.a[i] * 3;
    if (N[i0 + 1] < 0.9 || P[i0 + 1] > 0.8 || P[i0 + 1] < -0.2) continue;
    const q = { kind, y: P[i0 + 1], x: [], z: [] };
    for (let k = 0; k < 3; k++) {
      q.x.push(P[gb.ix.a[i + k] * 3]);
      q.z.push(P[gb.ix.a[i + k] * 3 + 2]);
    }
    const x0 = Math.floor(Math.min(...q.x) / GRS_CELL),
      x1 = Math.floor(Math.max(...q.x) / GRS_CELL),
      z0 = Math.floor(Math.min(...q.z) / GRS_CELL),
      z1 = Math.floor(Math.max(...q.z) / GRS_CELL);
    for (let a = x0; a <= x1; a++)
      for (let b = z0; b <= z1; b++) {
        const k = GRS_key(a, b),
          l = GRS.faces.get(k);
        if (l) l.push(q);
        else GRS.faces.set(k, [q]);
      }
  }
}
function GRS_in(q, x, z) {
  let s = 0;
  for (let k = 0; k < 3; k++) {
    const j = (k + 1) % 3,
      c = (q.x[j] - q.x[k]) * (z - q.z[k]) - (q.z[j] - q.z[k]) * (x - q.x[k]);
    if (Math.abs(c) < 1e-9) continue;
    if (s && Math.sign(c) !== s) return false;
    s = Math.sign(c);
  }
  return true;
}
// what grows at a spot: null, or the grass face there
function GRS_grows(x, z) {
  const l = GRS.faces.get(GRS_key(Math.floor(x / GRS_CELL), Math.floor(z / GRS_CELL)));
  if (!l) return null;
  let g = null;
  for (const q of l) if (q.kind && GRS_in(q, x, z) && (!g || q.y > g.y)) g = q;
  if (!g) return null;
  for (const q of l) if (!q.kind && q.y > g.y - 0.02 && GRS_in(q, x, z)) return null;
  for (const c of colsNear(x, z, x, z))
    if (
      c.y0 < g.y + 0.3 &&
      c.y1 > g.y + 0.03 &&
      (c.r ? d2(x, z, c.cx, c.cz) < c.r * c.r : x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1)
    )
      return null;
  return g;
}
function GRS_block(bi, bj) {
  const k = GRS_key(bi, bj);
  let a = GRS.blocks.get(k);
  if (a) return a;
  if (GRS.blocks.size > 3000) GRS.blocks.clear();
  a = [];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const x = bi * GRS_B + i * 0.5 + 0.25,
        z = bj * GRS_B + j * 0.5 + 0.25,
        g = GRS_grows(x, z);
      if (!g) continue;
      let ok = true;
      for (const [dx, dz] of [
        [-0.24, -0.24],
        [0.24, -0.24],
        [0.24, 0.24],
        [-0.24, 0.24],
      ])
        if (ok && !GRS_grows(x + dx, z + dz)) ok = false;
      // (a face's end, not a whole patch: thinner, and kept in)
      if (ok) a.push(x, g.y, z, W_hash(x, z) * 0.99 + (g.kind === 2 ? 2 : inCity(x, z) ? 0 : 1));
    }
  GRS.blocks.set(k, a);
  return a;
}
function GRS_make(q) {
  const L = GRS_LV[q],
    G = new THREE.InstancedBufferGeometry(),
    p = [],
    b = [];
  // a blade: x, z of its foot; aB which corner (-1, 1, 0 the tip), its height, the way it leans, a number of its own
  for (let i = 0; i < L.n; i++) {
    const x = W_hash(i, 3) * 0.54 - 0.27,
      z = W_hash(i, 17) * 0.54 - 0.27,
      a = W_hash(i, 29) * Math.PI * 2,
      h = 0.65 + 0.5 * W_hash(i, 41);
    for (const c of [-1, 1, 0]) {
      p.push(x, 0, z);
      b.push(c, h, a, W_hash(i, 53));
    }
  }
  G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  G.setAttribute('aB', new THREE.Float32BufferAttribute(b, 4));
  const cap = Math.ceil((Math.PI * (L.r + GRS_B * 1.5) ** 2) / 0.25);
  GRS.at4 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  GRS.at4.setUsage(THREE.DynamicDrawUsage);
  G.setAttribute('aI', GRS.at4);
  G.instanceCount = 0;
  if (GRS.mesh) {
    GRS.mesh.geometry.dispose();
    GRS.mesh.geometry = G;
  } else {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, GRS_U);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aB, aI;
uniform sampler2D grsMap;
uniform float grsT, grsR;
uniform vec3 grsEye, grsFeet;
varying vec3 vGC;
${GRD_COMMON.slice(GRD_COMMON.indexOf('float gdH'), GRD_COMMON.indexOf('float gdL'))}`,
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace(
          '#include <begin_vertex>',
          `float gk = floor(aI.w), gr = fract(aI.w) * 6.283, tip = 1.0 - abs(aB.x);
vec2 fo = mat2(cos(gr), sin(gr), -sin(gr), cos(gr)) * position.xz;
vec3 transformed = vec3(aI.x + fo.x, aI.y, aI.z + fo.y);
vec2 gp = transformed.xz;
float di = distance(gp, grsEye.xz), on = 1.0 - smoothstep(grsR * 0.6, grsR, di + aB.w * 1.5),
  hi = aB.y * (gk < 0.5 ? 0.062 : gk < 1.5 ? 0.12 : 0.085) * (0.7 + 0.6 * gdN(gp * 0.8)) * on, an = aB.z + gr;
vec2 le = vec2(cos(an), sin(an)), sd = vec2(-le.y, le.x);
// broad enough to be seen: a little broader the further off
transformed.xz += sd * aB.x * (0.0024 + 0.001 * di) * on;
transformed.y += tip * hi;
float sw = sin(grsT * 1.7 + gp.x * 0.7 + gp.y * 0.45) * 0.5 + sin(grsT * 3.9 + gp.x * 2.3 + aB.w * 4.0) * 0.25;
transformed.xz += tip * hi * (le * (0.2 + 1.1 * aB.w * aB.w) + vec2(0.8, 0.35) * sw * 0.35);
// trodden down where you stand
vec2 tf = transformed.xz - grsFeet.xz; float td = length(tf), tr = tip * smoothstep(0.42, 0.12, td) * step(abs(aI.y - grsFeet.y), 0.5);
transformed.xz += tf / max(td, 0.01) * tr * 0.07; transformed.y -= tr * hi * 0.65;
float g1 = gdN(gp * 0.045), g2 = gdN(gp * 0.31 + 9.0);
vGC = textureLod(grsMap, vec2(0.5), 9.0).rgb * (gk > 1.5 ? vec3(1.12, 0.94, 0.66) : vec3(1.0)) * mix(vec3(0.55, 0.68, 0.6), vec3(0.98, 0.93, 0.74), clamp(g1 * 0.7 + g2 * 0.45, 0.0, 1.0));
vGC *= mix(0.5, 1.35, tip) * mix(vec3(0.85, 0.95, 0.75), vec3(1.25, 1.12, 0.95), fract(aB.w * 7.0));
if (fract(aB.w * 13.0) > 0.95) vGC = mix(vGC, vec3(0.2, 0.16, 0.07), 0.6);`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGC;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vGC;')
        .replace(
          '#include <normal_fragment_begin>',
          THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.1;',
        );
    };
    m.customProgramCacheKey = () => 'grs';
    GRS.mesh = new THREE.Mesh(G, m);
    GRS.mesh.frustumCulled = false;
    GRS.mesh.receiveShadow = true;
    GRS.mesh.name = 'lawn';
    scene.add(GRS.mesh);
  }
  GRS.q = q;
  GRS.at = null;
  GRS_U.grsR.value = L.r;
  GRS_U.grsMap.value = TX.grass;
}
const GRS_V = new V3();
function GRS_update(dt) {
  const L = GRS_LV[SET.quality],
    full = L && Q().env && renderer.capabilities.isWebGL2;
  if (!full || camera.position.y > 14) {
    if (GRS.mesh) GRS.mesh.visible = false;
    return;
  }
  if (GRS.q !== SET.quality) GRS_make(SET.quality);
  GRS_U.grsT.value = (GRS_U.grsT.value + dt) % 3600;
  // round a point a few metres ahead of the eye: what lies behind it is not seen
  camera.getWorldDirection(GRS_V);
  const l = Math.hypot(GRS_V.x, GRS_V.z) || 1,
    cx = camera.position.x + (GRS_V.x / l) * L.r * 0.6,
    cz = camera.position.z + (GRS_V.z / l) * L.r * 0.6;
  GRS_U.grsEye.value.set(cx, camera.position.y, cz);
  if (!PL.veh) GRS_U.grsFeet.value.set(PL.x, PL.y, PL.z);
  else GRS_U.grsFeet.value.y = -99;
  if (!GRS.at || Math.hypot(cx - GRS.at.x, cz - GRS.at.z) > 1) {
    GRS.at = { x: cx, z: cz };
    const A = GRS.at4.array,
      r = L.r + 1,
      b0 = Math.floor((cx - r) / GRS_B),
      b1 = Math.floor((cx + r) / GRS_B),
      c0 = Math.floor((cz - r) / GRS_B),
      c1 = Math.floor((cz + r) / GRS_B);
    let n = 0;
    for (let i = b0; i <= b1; i++)
      for (let j = c0; j <= c1; j++) {
        if (Math.hypot((i + 0.5) * GRS_B - cx, (j + 0.5) * GRS_B - cz) > r + 1.2) continue;
        const a = GRS_block(i, j);
        if (n + a.length > A.length) break;
        A.set(a, n);
        n += a.length;
      }
    GRS.n = n / 4;
    GRS.at4.updateRange = { offset: 0, count: n };
    GRS.at4.needsUpdate = true;
    GRS.mesh.geometry.instanceCount = GRS.n;
  }
  GRS.mesh.visible = GRS.n > 0;
}
