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
        '#include <common>\n#ifdef BOD_SET\nattribute vec3 aQ;\n#endif\nattribute float aK;\nattribute vec4 aE;\nvarying float vK;\nvarying vec4 vE;\nvarying vec3 vQ;',
      )
      // (a body kept as it sat, cars.js, brings along where each point was before it was posed)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvK = aK;\nvE = aE;\n#ifdef BOD_SET\nvQ = aQ;\n#else\nvQ = position;\n#endif',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vK;
varying vec4 vE;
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
}
float bodG(float v, float s) {
  return exp(-(v * v) / (s * s));
}
// (noise too fine to matter on low graphics)
float bodT(vec3 x) {
  #ifdef BOD_DETAIL
  return bodN(x);
  #else
  return 0.5;
  #endif
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = vK < 0.5 ? 0.92 : vK < 1.5 ? 0.56 : vK < 2.35 ? 0.66 : vK < 2.6 ? 0.95 : vK < 3.5 ? 0.12 : vK < 4.5 ? 0.5 : 0.28;`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vK > 4.5 ? 0.55 : 0.0;`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
float bodS = 0.5; // the strand of hair (or eye glint) here, for the light further down
{
  float px = length(fwidth(vQ)); // how much of the body one point of the screen covers
  float bodHt = 0.0; // fine relief, as a height the light catches; gone by the time it would shimmer
  vec3 ex = vE.rgb * vE.rgb;
  if (vK < 0.5) {
    // cloth: what it is woven or printed as (body.js BOD_CLOTH)
    float ck = floor(vK * 20.0 + 0.05), fe = step(0.05, vK * 20.0 - ck);
    vec3 p = vQ;
    float ax = abs(p.x), slv = step(mix(0.19 - fe * 0.018, 0.16 - fe * 0.03, smoothstep(0.29, 0.34, p.y)), ax); // on a sleeve
    #ifdef BOD_DETAIL
    {
      // folds: long soft ones hanging from the shoulders and pulled across, sharper on their ridges
      vec3 q = vec3(p.x + p.y * 0.55, p.y - p.x * 0.35, p.z - p.y * 0.4) * vec3(9.0, 12.0, 9.0);
      q += 1.3 * vec3(bodN(q * 0.4 + 3.0), bodN(q * 0.4 + 9.0), 0.0);
      float r = 2.0 * bodN(q) - 1.0;
      r = 1.0 - sqrt(r * r + 0.04);
      bodHt = (r * r * 0.0034 + bodN(q * 0.5 + 5.0) * 0.0022) * (1.0 - smoothstep(0.006, 0.02, px));
    }
    #endif
    float nr = 1.0 - smoothstep(0.0005, 0.002, px), md = 1.0 - smoothstep(0.0016, 0.006, px);
    if (ck == 3.0) {
      // camouflage: big soft-edged shapes over smaller ones
      vec3 w = p + 0.02 * vec3(bodT(p * 30.0), bodT(p * 30.0 + 7.0), 0.0);
      float a = bodN(w * vec3(17.0, 26.0, 17.0)), b = bodN(w * vec3(21.0, 32.0, 21.0) + 11.0), c = bodN(w * vec3(27.0, 38.0, 27.0) + 23.0);
      float s = 0.012 + px * 6.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.105, 0.045) * 1.15, smoothstep(0.54 - s, 0.54 + s, a));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.18, 0.084), smoothstep(0.6 - s, 0.6 + s, b));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.072, 0.054, 0.03), smoothstep(0.66 - s, 0.66 + s, c));
    } else if (ck == 4.0) {
      // a print of flowers and leaves
      vec2 q = slv > 0.5 ? vec2(p.z * 1.1, p.y) : vec2(atan(p.x, p.z) * 0.15, p.y);
      for (int k = 0; k < 2; k++) {
        vec2 g = q / (k == 0 ? 0.082 : 0.058) + float(k) * 3.7;
        g.x += 0.5 * mod(floor(g.y), 2.0);
        vec2 id = floor(g), f = fract(g) - 0.5;
        float h = bodH(vec3(id, float(k) + 1.0));
        f += (vec2(h, fract(h * 7.0)) - 0.5) * 0.3;
        float a = atan(f.y, f.x) + h * 6.28, d = length(f), e = 0.02 + px * 9.0;
        if (k == 0) {
          float r = 0.3 * (0.66 + 0.34 * abs(cos(a * 2.5)));
          diffuseColor.rgb = mix(diffuseColor.rgb, h < 0.5 ? ex : vec3(0.8, 0.77, 0.7), 1.0 - smoothstep(r - e, r + e, d));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.42, 0.06), 1.0 - smoothstep(0.05, 0.05 + e, d));
        } else {
          float r = 0.34 * pow(abs(cos(a)), 5.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.4 + vec3(0.02, 0.07, 0.03), 0.8 * (1.0 - smoothstep(r - e, r + e, d)));
        }
      }
    } else if (ck == 5.0) {
      // stripes
      float t = abs(fract(p.y / 0.036) - 0.5) * 0.036, e = 0.0004 + px * 0.5;
      diffuseColor.rgb = mix(diffuseColor.rgb, ex, 1.0 - smoothstep(0.0062 - e, 0.0062 + e, t));
    } else if (ck == 6.0) {
      // a checked flannel: bands across and down, darker where they cross
      vec2 q = vec2(slv > 0.5 ? p.z : atan(p.x, p.z) * 0.15, p.y), e = vec2(0.0006 + px * 0.5);
      vec2 a = abs(fract(q / 0.064) - 0.5) * 0.064, t = 1.0 - smoothstep(vec2(0.0125) - e, vec2(0.0125) + e, a);
      vec2 l = 1.0 - smoothstep(vec2(0.0012), vec2(0.0012) + e, abs(a - 0.023));
      diffuseColor.rgb = mix(diffuseColor.rgb, ex, 0.55 * t.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, ex, 0.55 * t.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.66, 0.58), 0.4 * max(l.x, l.y) * md);
    }
    #ifdef BOD_DETAIL
    if (ck == 2.0 || ck == 7.0) {
      // trousers and jeans, sewn as they are: side seams, the fly, pocket mouths, back pockets, a hem
      float jean = ck == 2.0 ? 1.0 : 0.0, ln = 0.0, th = 0.0, L = -1.0;
      float out1 = smoothstep(0.09, 0.115, ax), up = smoothstep(-0.2, -0.16, p.y);
      ln = max(ln, (1.0 - smoothstep(0.0008, 0.0022, abs(p.z + 0.004))) * mix(1.0, out1, up));
      if (p.y > -0.075 && p.z > 0.0) {
        ln = max(ln, 1.0 - smoothstep(0.0006, 0.0018, ax)); // the fly's edge, and its stitching round to the bottom
        float j = p.y > -0.035 ? p.x - 0.03 : length(vec2(p.x, p.y + 0.035)) - 0.03;
        if (p.x > 0.0) th = max(th, 1.0 - smoothstep(0.0004, 0.0012, abs(j)));
      }
      if (p.z > 0.0 && p.y > -0.09) {
        float d = length(vec2(ax - 0.142, p.y - 0.045)) - 0.083; // the front pockets' mouths
        ln = max(ln, (1.0 - smoothstep(0.0006, 0.002, abs(d))) * step(ax, 0.142));
        th = max(th, (1.0 - smoothstep(0.0004, 0.0012, abs(d - 0.005))) * step(ax, 0.142));
      }
      if (p.z < 0.0) {
        vec2 c = vec2(ax - 0.076, p.y + 0.072), h = vec2(0.037, 0.047);
        float pt = 0.012 * max(0.0, 1.0 - abs(c.x) / 0.037);
        vec2 d2 = abs(vec2(c.x, c.y + (c.y < 0.0 ? pt : 0.0))) - h;
        float d = max(d2.x, d2.y);
        ln = max(ln, 1.0 - smoothstep(0.0006, 0.002, abs(d)));
        th = max(th, 1.0 - smoothstep(0.0004, 0.0012, min(abs(d + 0.004), abs(d + 0.009))));
        ln = max(ln, (1.0 - smoothstep(0.0006, 0.0018, ax)) * smoothstep(-0.1, -0.08, p.y));
        bodHt += 0.0012 * (1.0 - smoothstep(-0.002, 0.001, d));
      }
      th = max(th, 1.0 - smoothstep(0.0005, 0.0013, abs(p.y + 0.866)));
      th *= smoothstep(0.25, 0.45, abs(fract((p.x + p.y + p.z) * 210.0) - 0.5) + 0.12);
      if (jean > 0.5) {
        // denim: the twill, the blue worn off the thighs, the seat and the seams' edges
        float wr = 0.55 * exp(-pow((p.y + 0.25) / 0.15, 2.0)) * smoothstep(0.03, 0.085, abs(p.z)) + 0.25 * exp(-pow((p.y + 0.46) / 0.05, 2.0)) * smoothstep(0.02, 0.05, p.z);
        float wk = bodN(vec3(p.x * 16.0, p.y * 85.0 + ax * 60.0, 4.0)) * exp(-pow((p.y + 0.1) / 0.05, 2.0)) * smoothstep(0.02, 0.07, p.z);
        wr += wk * 0.5 + (bodN(p * 38.0) - 0.5) * 0.16;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + 0.055, clamp(wr, 0.0, 1.0) * 0.6);
        diffuseColor.rgb *= 1.0 + 0.24 * nr * (sin((p.x + p.y * 1.15 + p.z) * 4200.0) * 0.4 + bodN(p * 1300.0) - 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.17, 0.035), th * 0.85 * md);
      } else diffuseColor.rgb *= 1.0 - th * 0.16 * md;
      diffuseColor.rgb *= 1.0 - ln * 0.42 * md;
      bodHt -= ln * 0.0009 * md;
    } else if (ck == 8.0) {
      // ribbing
      bodHt += 0.0011 * sin((atan(p.x, p.z) + p.y * 0.0) * 150.0) * md;
    } else if (p.y > -0.2) {
      // a shirt's seams: the armholes, the shoulders, a double row of stitches above the hem
      float sx = (fe > 0.5 ? 0.139 : 0.168) - 0.05 * smoothstep(0.44, 0.3, p.y);
      float d = abs(ax - sx) + (p.y < 0.36 || p.y > 0.56 ? 1.0 : 0.0);
      float ln = 1.0 - smoothstep(0.0007, 0.0022, d);
      diffuseColor.rgb *= 1.0 - ln * 0.3 * md;
      bodHt -= ln * 0.0008 * md;
    }
    // the threads themselves
    if (nr > 0.0 && ck != 2.0) diffuseColor.rgb *= 1.0 + (bodN(p * 620.0) - 0.5) * 0.24 * nr;
    #endif
  } else if (vK < 1.05) {
    #ifdef BOD_DETAIL
    float n = 1.0 - smoothstep(0.0004, 0.0015, px);
    vec3 p = vQ;
    diffuseColor.rgb *= 1.0 + (bodN(p * 900.0) - 0.5) * 0.1 * n;
    diffuseColor.rgb *= 1.0 + (bodN(p * 42.0) - 0.5) * vec3(0.07, 0.15, 0.14);
    bodHt = (bodN(p * 1300.0) * 0.00003 + bodN(p * vec3(420.0, 230.0, 420.0)) * 0.00005) * n;
    #endif
  } else if (vK < 1.5) {
    // the face (metres on the head: X from the middle, e up from the eyes; see BOD_relief)
    float code = floor((vK - 1.0) * 1000.0 + 0.5), fe = code >= 200.0 ? 1.0 : 0.0;
    code -= 100.0 + 100.0 * fe;
    float bd = floor(code * 0.1), vr = (code - bd * 10.0) / 9.0;
    vec3 K = fe > 0.5 ? vec3(0.63, 0.825, 0.745) : vec3(0.655, 0.85, 0.77), p = vQ * K;
    float X = abs(p.x), e = p.y + 0.0105, F = smoothstep(0.02, 0.05, p.z), sw = px * 0.7;
    float nr = 1.0 - smoothstep(0.0003, 0.0011, sw), md = 1.0 - smoothstep(0.0009, 0.0035, sw);
    vec3 skin = diffuseColor.rgb;
    float li = dot(skin, vec3(0.3, 0.55, 0.15)); // how light their skin is
    // blood nearer the surface on the cheeks, the nose and the chin; the thin skin under the eyes is darker
    float bl = F * (0.8 * bodG(X - 0.043, 0.018) * bodG(e + 0.028, 0.016) + 0.75 * bodG(X, 0.011) * bodG(e + 0.036, 0.011) + 0.35 * bodG(X, 0.016) * bodG(e + 0.095, 0.01));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(1.1, 0.8, 0.77), bl * (fe > 0.5 ? 0.85 : 0.7));
    diffuseColor.rgb *= 1.0 - F * vec3(0.16, 0.2, 0.15) * bodG(X - 0.027, 0.013) * bodG(e + 0.0145, 0.0045);
    diffuseColor.rgb *= 1.0 - F * vec3(0.12, 0.16, 0.15) * bodG(X - 0.03, 0.017) * bodG(e - 0.0105, 0.005);
    #ifdef BOD_DETAIL
    // (turned, so the noise's own rows do not show)
    vec3 pr = vec3(p.x + p.y * 0.62 - p.z * 0.3, p.y - p.x * 0.55 + p.z * 0.41, p.z + p.x * 0.37 - p.y * 0.28);
    diffuseColor.rgb *= 1.0 + (bodN(p * 75.0) - 0.5) * vec3(0.08, 0.17, 0.15);
    diffuseColor.rgb *= 1.0 + (bodN(pr * 1400.0) - 0.5) * 0.12 * nr;
    if (vr > 0.6 && li > 0.3) {
      float fr = smoothstep(0.72, 0.83, bodN(pr * 330.0)) * F * bodG(e + 0.024, 0.02) * (1.0 - smoothstep(0.05, 0.065, X));
      diffuseColor.rgb *= 1.0 - fr * vec3(0.18, 0.36, 0.46) * md;
    }
    // pores, the forehead's lines and the creases beside the mouth
    bodHt = -(0.00013 * smoothstep(0.55, 0.9, bodN(pr * 1150.0)) * (0.45 + F * bodG(X, 0.04)) + 0.00004 * bodN(pr * 2100.0)) * nr;
    float ag = (0.15 + vr * 0.85) * (1.0 - 0.65 * fe), wv = 0.0038 * bodN(vec3(p.x * 34.0, 1.0, 2.0)) - 0.0019;
    bodHt -= ag * 0.0003 * md * F * smoothstep(0.3, 0.7, bodN(vec3(p.x * 70.0, e * 90.0, 5.0))) * (1.0 - smoothstep(0.012, 0.038, X)) * (bodG(e - 0.034 - wv, 0.0011) + 0.8 * bodG(e - 0.0425 - wv, 0.0011) + 0.6 * bodG(e - 0.051 - wv, 0.001));
    #endif
    // the wing of the nose stands clear of the cheek; the nostrils under it
    float wing = abs(length(vec2(X - 0.0112, (e + 0.0405) * 1.05)) - (fe > 0.5 ? 0.0062 : 0.007));
    float cr = F * smoothstep(0.0125, 0.0155, X) * step(e, -0.0335) * (1.0 - smoothstep(0.0004, 0.0016 + sw, wing));
    diffuseColor.rgb *= 1.0 - (fe > 0.5 ? 0.16 : 0.32) * cr;
    bodHt -= 0.0006 * cr * md;
    float ns = length(vec2((X - 0.0064) / 0.0034, (e + 0.0476 + (X - 0.0064) * 0.25) / 0.0021));
    diffuseColor.rgb = mix(diffuseColor.rgb, skin * vec3(0.1, 0.05, 0.045), F * 0.94 * (1.0 - smoothstep(0.55, 1.15 + sw * 300.0, ns)));
    // the lips: their own skin, finely creased, a little wet, with a real border; the dark line where they meet
    float lw = fe > 0.5 ? 0.0235 : 0.0255, u = X / lw, f = e + 0.0685 - 0.0019 * min(u * u, 1.2);
    float bow = 0.0009 * bodG(X - 0.006, 0.004) - 0.0008 * bodG(X, 0.003);
    float U = min(u, 1.0), upL = 0.0066 * (1.0 - pow(U, 1.7)) + bow, loL = 0.0092 * (1.0 - pow(U, 2.4)), ed = 0.0005 + sw;
    float lip = F * step(u, 1.0) * (1.0 - smoothstep(upL - ed, upL + ed, f)) * smoothstep(-loL - ed, -loL + ed, f);
    vec3 lc = mix(skin * 0.8, vec3(0.31, 0.05, 0.06) * (0.55 + li * 0.9), fe > 0.5 ? 0.55 : 0.3);
    lc *= f > 0.0 ? 0.78 : 1.0 + 0.16 * bodG(f + 0.0045, 0.002);
    #ifdef BOD_DETAIL
    float lcr = bodN(vec3(p.x * 1500.0, e * 130.0, 1.0));
    lc *= 1.0 + (lcr - 0.5) * 0.34 * nr;
    bodHt += lip * (lcr * 0.00016 * nr);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, lc, lip * 0.92);
    roughnessFactor = mix(0.6 - 0.12 * F * bodG(X, 0.022), 0.36, lip);
    float ml = f - 0.0006 * bodG(u - 0.35, 0.3);
    float mt = F * (1.0 - smoothstep(0.92, 1.08, u)) * (1.0 - smoothstep(0.0003, 0.0012 + sw * 0.7, abs(ml)));
    mt = max(mt, 0.6 * F * bodG(X - lw * 1.02, 0.0016) * bodG(f, 0.0014));
    diffuseColor.rgb = mix(diffuseColor.rgb, skin * vec3(0.13, 0.05, 0.05), mt * 0.9);
    // the beard: hairs coming through the skin of the jaw, or a shadow from further off
    if (fe < 0.5) {
      float cz = p.z / max(0.001, length(p.xz)), line = -0.03 - 0.022 * (1.0 - smoothstep(0.03, 0.062, X));
      float jw = (1.0 - smoothstep(line - 0.012, line + 0.006, e)) * smoothstep(-0.35, 0.05, cz) * (1.0 - lip) * (1.0 - bodG(X, 0.017) * bodG(e + 0.049, 0.008) * step(-0.0505, e)) * (e > -0.0455 && X < 0.022 ? 0.0 : 1.0);
      jw *= 1.0 - 0.55 * bodG(X, 0.013) * bodG(e + 0.0815, 0.0035);
      jw *= smoothstep(-0.128, -0.108, e);
      float gt = jw * (1.0 - smoothstep(0.024, 0.033, X)), mu = jw * (1.0 - smoothstep(0.026, 0.031, X)) * smoothstep(-0.066, -0.06, e);
      float k = bd < 0.5 ? 0.13 : bd < 1.5 ? 0.62 : bd < 2.5 ? 0.16 : bd < 3.5 ? 0.18 : 0.96;
      k = max(k * jw, bd > 1.5 && bd < 2.5 ? mu * 0.95 : bd > 2.5 ? max(gt, mu) * 0.92 : 0.0);
      float dt = mix(0.5, smoothstep(0.35, 0.72, bodT(p * vec3(1700.0, 900.0, 1700.0))), nr);
      vec3 sh = dot(ex, vec3(0.33)) > li ? mix(skin, ex, 0.35) : ex;
      diffuseColor.rgb = mix(diffuseColor.rgb, sh * 0.9, clamp(k * (0.35 + 0.95 * dt), 0.0, 0.94));
    }
    // the brows, hair by hair: up from the inside corner, then lying over towards the temple
    float rb = fe > 0.5 ? (X - 0.0125) / 0.035 : (X - 0.0095) / 0.041, b = clamp(rb, 0.0, 1.0);
    float bc = fe > 0.5 ? 0.0165 + 0.0235 * b - 0.0225 * b * b : 0.0125 + 0.017 * b - 0.0177 * b * b;
    float bh = (fe > 0.5 ? mix(0.003, 0.0008, smoothstep(0.35, 1.0, b)) : mix(0.0044, 0.001, smoothstep(0.35, 1.0, b))) * mix(0.72, 1.0, smoothstep(0.0, 0.18, b));
    float an = mix(1.25, 0.12, smoothstep(0.0, 0.5, b)), st = 0.5;
    vec2 bq = vec2(X, e - bc);
    #ifdef BOD_DETAIL
    st = mix(0.5, bodN(vec3(dot(bq, vec2(-sin(an), cos(an))) * 2700.0, dot(bq, vec2(cos(an), sin(an))) * 300.0, 3.0)), nr);
    #endif
    float bm = F * (1.0 - smoothstep(0.45, 1.25 + sw / bh * 0.5, abs(bq.y) / bh + (st - 0.5) * 0.9)) * smoothstep(-0.05, 0.05, rb) * (1.0 - smoothstep(0.93, 1.04, rb));
    diffuseColor.rgb = mix(diffuseColor.rgb, ex * 0.75, bm * (0.62 + 0.36 * st));
    // where the hair starts: finer and thinner towards the forehead, not a cut edge
    float hs = mix(bodT(vec3(p.x * 1500.0, p.y * 60.0, p.z * 90.0)), bodT(vec3(p.x * 60.0, p.y * 70.0, p.z * 1500.0)), smoothstep(0.045, 0.065, X));
    float hl = vE.a < 0.004 ? 0.0 : smoothstep(-0.045, 0.035, vE.a - 0.5 + (hs - 0.5) * 0.09 * nr);
    diffuseColor.rgb = mix(diffuseColor.rgb, ex * (0.75 + 0.4 * hs), hl * 0.96);
    roughnessFactor = mix(roughnessFactor, 0.72, max(hl, bm));
  } else if (vK < 2.5) {
    // hair in strands: back over the top of the head, and down the sides
    float nr = 1.0 - smoothstep(0.0012, 0.005, px);
    float sd = smoothstep(0.065, 0.1, abs(vQ.x));
    #ifdef BOD_DETAIL
    float a = bodN(vec3(vQ.x * 420.0, vQ.y * 14.0, vQ.z * 20.0)) + 0.8 * bodN(vec3(vQ.x * 110.0, vQ.y * 7.0, vQ.z * 8.0));
    float b = bodN(vec3(vQ.x * 18.0, vQ.y * 14.0, vQ.z * 420.0)) + 0.8 * bodN(vec3(vQ.x * 8.0, vQ.y * 8.0, vQ.z * 110.0));
    if (vK > 2.35 && vK < 2.45) {
      vec3 w = vQ + 0.006 * vec3(bodN(vec3(vQ.x * 60.0, vQ.y * 45.0, 1.0)), 0.0, bodN(vec3(vQ.z * 60.0, vQ.y * 45.0, 7.0)));
      a = b = bodN(vec3(w.x * 330.0, w.y * 38.0, w.z * 330.0)) + 0.8 * bodN(vec3(w.x * 90.0, w.y * 26.0, w.z * 90.0));
    } else if (vK > 2.45) {
      a = b = 0.9 * bodN(vQ * 190.0) + 0.9 * bodN(vQ * 75.0);
      if (abs(dot(normal, normalize(vViewPosition))) < (bodN(vQ * 230.0) - 0.3) * 0.62) discard;
    }
    bodS = mix(0.5, mix(a, b, sd) / 1.8, nr);
    // (at its edge the hairs end one by one)
    if (vK > 2.1 && vE.a < 0.6 && vE.a < (bodS - 0.22) * 1.05) discard;
    diffuseColor.rgb *= 1.0 + (bodS - 0.5) * 1.5;
    bodHt = bodS * 0.0017 * nr;
    #endif
  } else if (vK > 3.05 && vK < 3.5) {
    // the eye: a white that is not white, redder in the corners and shaded by the lid; the iris in fibres, lighter
    // round the pupil and dark at its rim
    float fe = step(3.15, vK), X = abs(vQ.x) * (fe > 0.5 ? 0.63 : 0.655), y = vQ.y * (fe > 0.5 ? 0.825 : 0.85) - (fe > 0.5 ? 0.00105 : 0.0014);
    vec2 q = vec2(X - 0.0319, y - 0.0003);
    float d = length(q), ed = 0.00025 + px * 0.4, a = atan(q.y, q.x);
    vec3 wh = mix(vec3(0.6, 0.55, 0.5), vec3(0.5, 0.2, 0.16), 0.75 * smoothstep(0.0075, 0.0135, abs(q.x)));
    #ifdef BOD_DETAIL
    wh *= 1.0 - vec3(0.0, 0.16, 0.15) * smoothstep(0.6, 0.75, bodN(vec3(q.x * 500.0, q.y * 2200.0, 1.0))) * smoothstep(0.004, 0.011, abs(q.x));
    #endif
    float fb = bodT(vec3(cos(a) * 9.0, sin(a) * 9.0, d * 500.0));
    vec3 ir = ex * (0.5 + 1.0 * fb) * mix(1.5, 0.75, smoothstep(0.0022, 0.005, d));
    ir *= 1.0 - 0.8 * smoothstep(0.0046, 0.0058, d);
    wh = mix(ir, wh, smoothstep(0.0057 - ed, 0.0057 + ed, d));
    wh *= smoothstep(0.0021 - ed, 0.0021 + ed, d) * 0.985 + 0.015;
    wh *= 1.0 - 0.62 * smoothstep(-0.0005, 0.0056, y) - 0.2 * smoothstep(-0.0035, -0.0065, y);
    diffuseColor.rgb = wh;
    roughnessFactor = 0.07;
    bodS = 1.0 - smoothstep(0.0006, 0.0011 + px * 0.4, length(q - vec2(vQ.x > 0.0 ? -0.0019 : 0.0019, 0.0019)));
  }
  #ifdef BOD_DETAIL
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 gr = sign(det) * (dFdx(bodHt) * r1 + dFdy(bodHt) * r2);
  normal = normalize(abs(det) * normal - gr);
  #endif
}`,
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
  } else if (vK > 1.5 && vK < 2.5) {
    // hair shines in a band across the strands, not in a spot
    vec3 upv = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, T = normalize(upv - normal * dot(upv, normal) + normal * (bodS - 0.5) * 0.5);
    vec3 H = normalize(directionalLights[0].direction + normalize(vViewPosition));
    float th = dot(T, H), sp = (vK > 2.45 ? 0.1 : vK > 2.35 ? 0.3 : 1.0) * pow(max(0.0, 1.0 - th * th), 45.0) * max(0.0, dot(normal, directionalLights[0].direction) + 0.15);
    reflectedLight.directSpecular += (diffuseColor.rgb * 0.7 + 0.035) * directionalLights[0].color * sp * 0.22 * (0.4 + 1.2 * bodS);
  } else if (vK > 3.05 && vK < 3.5) reflectedLight.directSpecular += directionalLights[0].color * bodS * 0.16;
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
  BOD_MATS = BOD_mat(THREE.FrontSide), // the body's skin (its own, so the renderer is not switching one to and fro)
  BOD_MAT2 = BOD_mat(THREE.DoubleSide); // skirts, open at the bottom
// the creases and strands are for the machines that can spare it (core.js applyQuality)
function BOD_quality() {
  const on = SET.quality !== 'low';
  for (const m of [BOD_MAT, BOD_MATS, BOD_MAT2]) {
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
  const n = o.n || 30,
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

/* a top, from its hem (y0) up to its neckline: y1 everywhere, or a height for each way round (top(a), a from the
   front). d: how far off the skin; the hem hangs a little further out, unevenly, and is turned in underneath */
const BOD_shirt = (b, key, y0, y1, d, hem, top, sleeve) =>
  geo(`bod:shirt${b}${key}:${y0},${y1},${d},${hem},${sleeve}${BOD_Q()}`, () => {
    const D = BUILD[b],
      fem = b === 'f',
      q = BOD_Q(),
      n = top ? (q ? 46 : 30) : q ? 34 : 24,
      N = q ? 22 : 15,
      rows = [];
    const ring = (t, dd, dark, up = 0) => {
      const R = [];
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2,
          Y1 = top ? top(a > Math.PI ? 2 * Math.PI - a : a) : y1,
          y = y0 + (Y1 - y0) * t,
          h = hem ? BOD_st(y0 + 0.12, y0, y) : 0,
          w = h * hem * (0.6 + 0.4 * Math.sin(a * 3 + 1) * Math.sin(a * 5)),
          // it lies in soft folds over the hem and under the arms
          f =
            q && hem > 0.0119
              ? 0.0028 * BOD_st(y0 + 0.2, y0 + 0.02, y) * Math.sin(a * 9 + Math.sin(a * 4) * 2) +
                0.0022 * BOD_g(y - 0.33, 0.07) * Math.abs(Math.sin(a)) * Math.sin(y * 95 + a * 3)
              : 0,
          [x, z] = BOD_at(D, fem, y, a, d + w + f + dd),
          sp = BOD_waist(y);
        R.push([
          x,
          y + up,
          z,
          dark,
          [
            [1, sp],
            [0, 1 - sp],
          ],
        ]);
      }
      return R;
    };
    if (top) rows.push(ring(1, -0.006, 0.55, -0.014));
    for (let i = 0; i <= N; i++) rows.push(ring(1 - i / N, 0, i === 0 && top ? 0.86 : i === N ? 0.86 : 1));
    rows.push(ring(0, -0.004, 0.6, -0.002), ring(0, -0.01, 0.32, 0.02));
    const g = BOD_mesh(rows, n, 1, { cap: !top });
    return sleeve === undefined ? g : BOD_weld(g, b, 0, d, sleeve);
  });

/* a turned-down collar: up round the neck, folded over and down, its two points at the front. open: how far apart
   (in radians either side of the middle); len: how long the points are */
const BOD_collar = (b, open, len, up = 0.012) =>
  geo(`bod:collar${b}${open},${len},${up}`, () => {
    const k = b === 'f' ? 0.86 : 1,
      D = BUILD[b],
      n = 26,
      pos = [],
      idx = [];
    // across it, from the bottom of the inside, over the fold and down the outside, and back under
    const R = [
      [0.0, -0.022, 0],
      [0.001, 0.0, 0],
      [0.003, 0.5, 0],
      [0.0055, 0.9, 0],
      [0.0085, 1, 0],
      [0.0118, 0.86, 0.12],
      [0.017, 0.2, 0.55],
      [0.0215, -0.5, 1],
      [0.0185, -0.5, 1],
    ];
    R.forEach(([out, h, tip], i) => {
      for (let j = 0; j <= n; j++) {
        const a = open + ((2 * Math.PI - 2 * open) * j) / n,
          c = Math.cos(a),
          s = Math.sin(a),
          front = BOD_st(0.2, 0.95, c),
          rx = 0.0565 * k + out + 0.004 * tip * front,
          rz = (c > 0 ? 0.052 : 0.06) * k + out + 0.011 * tip * front,
          base = D.topY - 0.012 - 0.014 * front,
          H = 0.03 - 0.008 * front + up * (1 - front),
          y = i === 0 ? base - 0.012 : base + (h > 0 ? h * H : h * (0.024 + 2 * len * front * front));
        pos.push(s * rx * (1 + 0.16 * tip * front), y, c * rz - 0.004 + 0.012 * front);
        if (i && j) {
          const q = i * (n + 1) + j,
            w = q - n - 1;
          idx.push(w - 1, q - 1, w, w, q - 1, q);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
/* a piece of cloth laid on the front of the torso (a pocket, a lapel, a tie, the shirt under an open jacket): rows
   of [height, left edge, right edge], in metres from the middle, d off the skin */
const BOD_strip = (key, D, fem, rows, d, back) =>
  geo(`bod:strip${key}${fem}${back ? 'b' : ''}`, () => {
    const n = 8,
      pos = [],
      idx = [],
      on = (y, x, e) => {
        let a = -Math.PI / 2,
          b = Math.PI / 2;
        const turn = back ? (v) => Math.PI - v : (v) => v;
        for (let i = 0; i < 18; i++) {
          const m = (a + b) / 2;
          if (BOD_at(D, fem, y, turn(m), e)[0] < x) a = m;
          else b = m;
        }
        return BOD_at(D, fem, y, turn((a + b) / 2), e);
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
    g.setIndex(rows[0][0] > rows[rows.length - 1][0] !== !!back ? idx : idx.reverse());
    g.computeVertexNormals();
    return g;
  });

/* a strap right over the shoulder, from yF on the front to yB on the back. x: how far out; w: half its width */
const BOD_strap = (key, D, fem, s, x, w, yF, yB, d) =>
  geo(`bod:over${key}${fem}${s}`, () => {
    const n = 4,
      K = 9,
      pos = [],
      idx = [],
      // the ridge of the shoulder above a point this far out
      ridge = (X, e) => {
        let a = 0.5,
          b = D.topY;
        for (let i = 0; i < 16; i++) {
          const m = (a + b) / 2;
          if (BOD_at(D, fem, m, Math.PI / 2, e)[0] > X) a = m;
          else b = m;
        }
        return a;
      },
      at = (X, y, back, e) => {
        let a = 0,
          b = Math.PI / 2;
        for (let i = 0; i < 16; i++) {
          const m = (a + b) / 2;
          if (BOD_at(D, fem, y, back ? Math.PI - m : m, e)[0] < X) a = m;
          else b = m;
        }
        return BOD_at(D, fem, y, back ? Math.PI - a : a, e)[1];
      };
    for (let i = -K; i <= K; i++)
      for (let j = 0; j <= n; j++) {
        const t = Math.abs(i) / K,
          e = d - (j === 0 || j === n ? 0.0045 : 0),
          wide = w * (1 + 0.3 * t * t),
          X = x + 0.006 * t + (j / n - 0.5) * 2 * wide,
          y1 = ridge(X, e),
          y = i === 0 ? y1 : y1 + ((i < 0 ? yF : yB) - y1) * (1 - Math.cos((t * Math.PI) / 2));
        pos.push(s * X, y, i === 0 ? BOD_at(D, fem, y1, Math.PI / 2, e)[1] : at(X, y, i > 0, e));
        if (i > -K && j) {
          const q = pos.length / 3 - 1,
            r = q - n - 1;
          if (s > 0) idx.push(r - 1, r, q - 1, r, q, q - 1);
          else idx.push(r - 1, q - 1, r, r, q - 1, q);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
/* a chain round the neck, lying on the chest or the shirt: links as swellings along it. drop: how low it hangs */
const BOD_chain = (b, d, drop, r) =>
  geo(`bod:chain${b}${d},${drop},${r}`, () => {
    const D = BUILD[b],
      n = BOD_Q() ? 120 : 60,
      m = 6,
      C = [],
      pos = [],
      idx = [],
      T = new V3(),
      O = new V3(),
      S = new V3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        f = 0.5 + 0.5 * Math.cos(a),
        y = D.topY - 0.017 + 0.003 * BOD_st(0.5, 0.1, f) - drop * Math.pow(f, 5) * (1 - 0.12 * f);
      const [x, z] = BOD_at(D, b === 'f', y, a, d + r * 0.7 + 0.007 * BOD_g(f - 0.62, 0.2)); // (over the zip and the shoulder)
      C.push(new V3(x * (1 - 0.3 * Math.pow(f, 5)), y, z));
    }
    C.forEach((p, i) => {
      T.subVectors(C[(i + 1) % n], C[(i + n - 1) % n]).normalize();
      O.set(p.x, 0.02, p.z).normalize();
      S.crossVectors(T, O).normalize();
      O.crossVectors(S, T);
      const k = r * (i % 2 ? 1.12 : 0.62);
      for (let j = 0; j < m; j++) {
        const a = (j / m) * Math.PI * 2,
          c = Math.cos(a) * k * 0.7,
          e = Math.sin(a) * k;
        pos.push(p.x + O.x * c + S.x * e, p.y + O.y * c + S.y * e, p.z + O.z * c + S.z * e);
        const q = i * m + j,
          w = i * m + ((j + 1) % m),
          Q = ((i + 1) % n) * m + j,
          W = ((i + 1) % n) * m + ((j + 1) % m);
        idx.push(q, w, Q, w, W, Q);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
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
        openTop: k === 'ankle',
        openEnd: k === 'thigh' || k === 'upper' || k === 'ankle',
        ao: k === 'thigh' || k === 'upper' ? (y) => 1 - 0.3 * BOD_st(-0.14, 0.0, y) : undefined,
      },
    ),
  );

/* ---------------- one skin over the joints ----------------
   Everybody was a dozen stiff pieces, one on each joint, and it showed: a line round every knee, elbow, hip and
   wrist. The body is one skin now, trouser legs cut as real ones are (each half of the seat runs on into its
   leg), and it bends: near a joint a point follows both bones, more of the one it is nearer. All of it is laid
   out in the hips' frame, standing, and one draw instead of ten. */
const BOD_J = {
  hips: 0,
  spine: 1,
  thighL: 2,
  shinL: 3,
  thighR: 4,
  shinR: 5,
  upperL: 6,
  foreL: 7,
  upperR: 8,
  foreR: 9,
  head: 10,
};
// after them, each hand's own: the hand, the row of knuckles, the fingers' middle joints, the thumb
const BOD_HJ = { L: 11, R: 15 };
// and each foot's: the ankle and the row of toe joints. They have no objects of their own: worked out below
const BOD_FJ = { L: 19, R: 21 },
  BOD_TOES = [-0.062, 0.1]; // the toe joints, down and ahead of the ankle
const _bodV = new V3();
const _bodA = new THREE.Matrix4(),
  _bodB = new THREE.Matrix4(),
  _bodC = new THREE.Matrix4(),
  _bodE = new THREE.Euler();
// the bones' places against the hips, worked out here in full precision: out at the edge of the map, single
// precision world positions would make the skin shiver
class BOD_Skeleton extends THREE.Skeleton {
  constructor(hips, bones, P) {
    bones = [...bones, P.legL.knee, P.legL.knee, P.legR.knee, P.legR.knee];
    super(
      bones,
      bones.map(() => new THREE.Matrix4()),
    );
    this.hips = hips;
    this.P = P;
  }
  update() {
    const M = this.boneMatrices;
    _bodA.copy(this.hips.matrixWorld).invert();
    for (let i = 0; i < BOD_FJ.L; i++)
      _bodB
        .multiplyMatrices(_bodA, this.bones[i].matrixWorld)
        .multiply(this.boneInverses[i])
        .toArray(M, i * 16);
    // the feet: as the stride has them, and otherwise level on the ground whatever the legs are doing, as far as an
    // ankle goes (so a crouch, a seat or a landing needs nothing said about them)
    const P = this.P,
      w = P.fw,
      px = P.body.rotation.x + P.hips.rotation.x,
      pz = P.body.rotation.z + P.hips.rotation.z;
    for (const [L, i] of [
      [P.legL, BOD_FJ.L],
      [P.legR, BOD_FJ.R],
    ]) {
      const F = L.foot,
        x = Math.min(0.75, Math.max(-0.6, -px - L.g.rotation.x - L.knee.rotation.x)),
        z = Math.min(0.35, Math.max(-0.35, -pz - L.g.rotation.z));
      _bodE.set(
        (x + (0.75 - x) * P.point) * (1 - w) + F.x * w,
        F.y * w,
        z * (1 - P.point) * (1 - w) + F.z * w,
      );
      _bodB
        .multiplyMatrices(_bodA, L.knee.matrixWorld)
        .multiply(_bodC.makeRotationFromEuler(_bodE).setPosition(0, -RIG.shin, 0));
      _bodC.multiplyMatrices(_bodB, this.boneInverses[i]).toArray(M, i * 16);
      _bodB
        .multiply(_bodC.makeRotationX(-F.toe * w).setPosition(0, BOD_TOES[0], BOD_TOES[1] * P.fk))
        .multiply(this.boneInverses[i + 1])
        .toArray(M, (i + 1) * 16);
    }
    if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
  }
}
// where each joint stands in the hips' frame when the skin is laid on (the pose the shapes are drawn in)
function BOD_bind(D) {
  const fk = D === BUILD.f ? 0.92 : 1;
  const T = (x, y, r = 0) => new THREE.Matrix4().makeRotationZ(r).setPosition(x, y, 0),
    up = (s) => T(s * D.shX, RIG.shY, s * 0.1),
    dn = new THREE.Matrix4().makeTranslation(0, -RIG.up, 0);
  const hand = (s) => {
    const J = HAND_joints(s, D === BUILD.f ? 0.9 : 1),
      at = (M, p) => M.clone().multiply(new THREE.Matrix4().makeTranslation(...p)),
      h = at(up(s).multiply(dn), J[0]),
      k = at(h, J[1]);
    return [h, k, at(k, J[2]), at(h, J[3])];
  };
  return [
    T(0, 0),
    T(0, 0),
    T(D.legX, 0),
    T(D.legX, -RIG.thigh),
    T(-D.legX, 0),
    T(-D.legX, -RIG.thigh),
    up(1),
    up(1).multiply(dn),
    up(-1),
    up(-1).multiply(dn),
    T(0, RIG.neckY),
    ...hand(1),
    ...hand(-1),
    ...[1, -1].flatMap((s) => {
      const a = T(s * D.legX, -RIG.thigh - RIG.shin);
      return [a, a.clone().multiply(new THREE.Matrix4().makeTranslation(0, BOD_TOES[0], BOD_TOES[1] * fk))];
    }),
  ];
}
// how much a point at this height of the trunk goes with the spine (the rest with the hips)
const BOD_waist = (y) => BOD_st(-0.03, 0.11, y);

// a limb's half width, front and back at a height, smoothly between its rings
function BOD_row(L, y) {
  let i = 1;
  while (i < L.length - 1 && L[i][0] > y) i++;
  const b = L[i - 1],
    c = L[i],
    a = L[Math.max(0, i - 2)],
    d = L[Math.min(L.length - 1, i + 1)],
    t = Math.min(1, Math.max(0, (y - b[0]) / (c[0] - b[0])));
  return [1, 2, 3].map((j) => {
    const v =
      0.5 *
      (2 * b[j] +
        (c[j] - a[j]) * t +
        (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
        (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    return Math.min(Math.max(b[j], c[j]) + 0.002, Math.max(Math.min(b[j], c[j]) - 0.002, v));
  });
}
// the whole leg, bare: thigh into shin, with the kneecap in front and the hollow behind it
function BOD_legR(b, y) {
  const k = BOD_st(-0.42, -0.48, y),
    A = BOD_row(BOD_LIMB[b].thigh, Math.min(y, -0.03)),
    C = BOD_row(BOD_LIMB[b].shin, Math.min(y + RIG.thigh, 0)),
    r = A.map((v, j) => v + (C[j] - v) * k);
  r[1] += 0.0045 * BOD_g(y + 0.445, 0.026) - 0.002 * BOD_g(y + 0.497, 0.016);
  r[2] -= 0.003 * BOD_g(y + 0.455, 0.03);
  return r;
}
// and the whole arm, from the shoulder: the point of the elbow behind
function BOD_armR(b, y) {
  const k = BOD_st(-0.235, -0.3, y),
    A = BOD_row(BOD_LIMB[b].upper, y),
    C = BOD_row(BOD_LIMB[b].fore, Math.min(y + RIG.up, 0)),
    r = A.map((v, j) => v + (C[j] - v) * k);
  r[2] += 0.003 * BOD_g(y + 0.278, 0.014);
  return r;
}
// a grid of rows (each n points round) as a shape, with what each point weighs on which bone
function BOD_mesh(rows, n, s, o) {
  const N = rows.length * n,
    pos = new Float32Array(N * 3),
    ao = new Float32Array(N),
    si = new Uint8Array(N * 4),
    sw = new Uint8Array(N * 4),
    idx = [];
  rows.forEach((R, i) =>
    R.forEach((p, j) => {
      const q = i * n + j;
      pos[q * 3] = p[0];
      pos[q * 3 + 1] = p[1];
      pos[q * 3 + 2] = p[2];
      ao[q] = p[3];
      let sum = 0;
      p[4].forEach(([b, w], k) => {
        si[q * 4 + k] = b;
        sum += sw[q * 4 + k] = Math.round(w * 255);
      });
      sw[q * 4] += 255 - sum;
      if (!i) return;
      const j1 = (j + 1) % n,
        a = q - n,
        c = (i - 1) * n + j1,
        d = i * n + j1;
      if (o.skip && o.skip(i, j)) return;
      if (s > 0) idx.push(a, q, c, q, d, c);
      else idx.push(a, c, q, q, c, d);
    }),
  );
  if (o.cap) {
    // closed over the top
    for (let j = 1; j < n - 1; j++) s > 0 ? idx.push(0, j, j + 1) : idx.push(0, j + 1, j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData = { ao, si, sw };
  return g;
}
const BOD_Q = () => (SET.quality === 'high' ? 2 : SET.quality === 'low' ? 0 : 1);
/* Where the arm meets the trunk. Two shapes pushed through each other meet in a hard crease; a shoulder has none.
   So near the join both are drawn out to the same rounded surface (a smooth union of the two) and lit as one.
   g: the arm (s: which side) or the trunk (s = 0, both arms); dT, dA: what cloth is on the trunk and on the arm */
const BOD_WELD = 0.05;
function BOD_weld(g, b, s, dT, dA) {
  const D = BUILD[b],
    fem = b === 'f',
    B = BOD_bind(D),
    // how far a point is from the trunk, straight out from its middle
    trunk = (x, y, z) => {
      const R = Math.hypot(x, z),
        aim = Math.atan2(Math.abs(x), z),
        yy = Math.min(y, D.topY - 0.001);
      let lo = 0,
        hi = Math.PI,
        q;
      for (let i = 0; i < 9; i++) {
        const m = (lo + hi) / 2;
        q = BOD_at(D, fem, yy, m, dT);
        if (Math.atan2(q[0], q[1]) < aim) lo = m;
        else hi = m;
      }
      return R - Math.hypot(q[0], q[1]);
    },
    top = BOD_LIMB[b].upper[0][0],
    arm = (sd) => {
      const I = B[sd > 0 ? 6 : 8].clone().invert(),
        v = new V3();
      return (x, y, z) => {
        v.set(x, y, z).applyMatrix4(I);
        const yy = Math.min(v.y, top - 0.004),
          r = BOD_armR(b, yy),
          X = (v.x + sd * 0.036 * BOD_st(-0.05, 0.02, yy)) * sd,
          R = Math.hypot(X, v.z) + 1e-6,
          rx = r[0] + dA,
          rz = (v.z > 0 ? r[1] : r[2]) + dA,
          F = R - 1 / Math.hypot(X / R / rx, v.z / R / rz);
        return v.y > yy ? Math.hypot(Math.max(0, F), v.y - yy) : F;
      };
    },
    p = g.attributes.position,
    N = g.attributes.normal,
    M = s ? B[s > 0 ? 6 : 8] : B[0],
    MI = M.clone().invert(),
    fs = s ? [trunk] : [arm(1), arm(-1)],
    P = new V3(),
    n = new V3(),
    G = new V3(),
    e = 0.004;
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i).applyMatrix4(M);
    if (P.y < 0.3) continue;
    for (let k = 0; k < fs.length; k++) {
      if (!s && P.x * (k ? -1 : 1) < 0.03) continue;
      const f = fs[k],
        f0 = f(P.x, P.y, P.z);
      if (Math.abs(f0) > 0.16) continue;
      G.set(f(P.x + e, P.y, P.z) - f0, f(P.x, P.y + e, P.z) - f0, f(P.x, P.y, P.z + e) - f0).multiplyScalar(
        1 / e,
      );
      const L = Math.max(0.6, G.length()),
        // (only at the shoulder: lower down the arm just hangs beside the ribs)
        h = (1 - Math.abs(f0 / L) / BOD_WELD) * BOD_st(0.35, 0.42, P.y);
      if (h <= 0) continue;
      G.normalize();
      n.fromBufferAttribute(N, i).transformDirection(M);
      // (what is well inside the other shape keeps its own light: a raised arm uncovers it)
      const show = BOD_st(-0.018, 0, f0);
      n.lerp(G, h * 0.5 * show).normalize();
      P.addScaledVector(n, h * h * BOD_WELD * 0.25 * show);
      N.setXYZ(i, ...n.clone().transformDirection(MI).toArray());
      p.setXYZ(i, ...P.clone().applyMatrix4(MI).toArray());
    }
  }
  return g;
}
/* one leg, from y0 (the waist) down to y1, in the hips' frame. d(y): how far the cloth hangs off the skin;
   straight: 0 follows the calf, 1 falls straight from the knee; hem: turned in at the end, dark inside */
const BOD_leg = (b, s, key, y0, y1, d, o = {}) =>
  geo(`bod:leg${b}${s}${key}${BOD_Q()}`, () => {
    const fem = b === 'f',
      D = BUILD[b],
      q = BOD_Q(),
      n = q ? 20 : 14,
      m = n / 2,
      wide = BOD_legR(b, -0.45),
      own = s > 0 ? BOD_J.thighL : BOD_J.thighR,
      oth = s > 0 ? BOD_J.thighR : BOD_J.thighL,
      shin = own + 1,
      ys = [y0],
      cloth = !!o.hem;
    for (let y = y0; y > y1 + 0.004;) {
      const step =
        y > -0.22
          ? 0.026
          : y > -0.39
            ? 0.045
            : y > -0.52
              ? q
                ? 0.013
                : 0.026
              : cloth && y < y1 + 0.09
                ? 0.013
                : 0.04;
      y = y - step < y1 + 0.006 ? y1 : y - step;
      ys.push(y);
    }
    const split = [];
    const ring = (y, dd, yp = y, dark = 1) => {
      const t = BOD_st(-0.05, -0.2, y),
        k = (o.straight || 0) * BOD_st(-0.47, -0.58, y),
        r = BOD_legR(b, y).map((v, i) => v * (1 - k) + wide[i] * k + dd),
        zf = BOD_at(D, fem, y, 0, dd)[1],
        zb = BOD_at(D, fem, y, Math.PI, dd)[1],
        th = BOD_st(0.03, -0.13, y),
        sh = BOD_st(-0.4, -0.5, y),
        out = [];
      split.push(t <= 0);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2,
          c = Math.cos(a),
          e = [D.legX + Math.sin(a) * r[0], c * (c > 0 ? r[1] : r[2])],
          T = j <= m ? BOD_at(D, fem, y, a, dd) : [0, zb + ((zf - zb) * (j - m)) / (n - m)];
        let x = T[0] + (e[0] - T[0]) * t,
          z = T[1] + (e[1] - T[1]) * t;
        if (j === 0 || j === m) x *= t;
        // cloth breaks into folds behind the knee and where it lands on the shoe
        if (cloth && q) {
          const f =
            (BOD_g(y + 0.45, 0.07) * 0.5 * (0.6 - 0.6 * c) +
              (y1 < -0.7 ? BOD_g(y - y1 - 0.03, 0.045) * 0.8 : 0) +
              0.3 * BOD_g(y + 0.1, 0.05)) *
            0.0046 *
            Math.sin(y * 150 + Math.sin(a * 2 + s) * 1.6);
          const l = Math.hypot(x - D.legX, z) || 1;
          x += ((x - D.legX) / l) * f * Math.min(1, x / 0.03);
          z += (z / l) * f;
        }
        // (the two legs lie against each other high up, they do not run through each other)
        x = Math.max(x, 0.0012 * t);
        const mine = Math.max(0.5 + 0.5 * BOD_st(0, 0.06, x), BOD_st(-0.06, -0.17, y)),
          sp = BOD_waist(y),
          inner = Math.max(0, -Math.sin(a));
        out.push([
          x * s,
          yp,
          z,
          (1 - 0.34 * BOD_st(-0.02, -0.09, y) * BOD_st(-0.3, -0.12, y) * inner) * dark,
          sh > 0
            ? [
                [own, 1 - sh],
                [shin, sh],
              ]
            : [
                [own, th * mine],
                [oth, th * (1 - mine)],
                [0, (1 - th) * (1 - sp)],
                [1, (1 - th) * sp],
              ],
        ]);
      }
      return out;
    };
    const rows = ys.map((y) => ring(y, d(y)));
    if (cloth) {
      rows[rows.length - 1].forEach((p) => (p[3] *= 0.84));
      rows.push(ring(y1, d(y1) - 0.0045, y1 - 0.002, 0.6), ring(y1, d(y1) - 0.01, y1 + 0.02, 0.34));
    }
    const g = BOD_mesh(rows, n, s, { skip: (i, j) => j >= m && split[i] });
    // down the middle the two halves are one surface: the light must not see the join
    const p = g.attributes.position,
      N = g.attributes.normal;
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getX(i)) < 1e-5 && split[Math.floor(i / n)]) {
        const l = Math.hypot(N.getY(i), N.getZ(i)) || 1;
        N.setXYZ(i, 0, N.getY(i) / l, N.getZ(i) / l);
      }
    return g;
  });
/* one arm in the shoulder joint's frame, down to y1 (the wrist is at -0.52), bare or with a sleeve over it */
const BOD_arm = (b, s, key, y1, d, o = {}) =>
  geo(`bod:arm${b}${s}${key}${o.trunk || 0}${BOD_Q()}`, () => {
    const q = BOD_Q(),
      n = q ? 16 : 12,
      cloth = !!o.hem,
      up = s > 0 ? BOD_J.upperL : BOD_J.upperR,
      top = BOD_LIMB[b].upper[0][0],
      ys = [],
      split = o.from || 0;
    if (!split) ys.push(top, top - 0.004, top - 0.011, top - 0.022, top - 0.036);
    for (let y = split || top - 0.036; y > y1 + 0.004;) {
      if (split && !ys.length) ys.push(y);
      const step = y > -0.2 ? 0.032 : y > -0.33 ? (q ? 0.013 : 0.024) : cloth && y < y1 + 0.05 ? 0.012 : 0.03;
      y = y - step < y1 + 0.006 ? y1 : y - step;
      ys.push(y);
    }
    const ring = (y, dd, yp, dark = 1) => {
      const r = BOD_armR(b, y),
        fo = BOD_st(-0.222, -0.318, y),
        lean = -s * 0.036 * BOD_st(-0.05, 0.02, y),
        out = [];
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2,
          S = Math.sin(a),
          c = Math.cos(a),
          f =
            cloth && q
              ? (BOD_g(y + 0.27, 0.05) * (0.5 + 0.5 * c) +
                  0.5 * BOD_g(y - y1 - 0.03, 0.04) +
                  0.35 * BOD_g(y + 0.05, 0.04)) *
                0.0042 *
                Math.sin(y * 165 + Math.sin(a * 2 + s) * 1.6)
              : 0,
          // the shoulder goes some of the way with the trunk, most on the side by the neck
          sp = 0.5 * BOD_st(-0.075, 0.012, y) * (0.65 - 0.35 * S);
        // the top of the arm spreads inwards, under the slope from the neck
        const inn = Math.max(0, -S) * BOD_st(-0.07, -0.005, y);
        out.push([
          s * S * (r[0] + dd + f) * (1 + 0.95 * inn) + lean,
          yp + 0.006 * inn,
          c * ((c > 0 ? r[1] : r[2]) + dd + f),
          (1 - 0.32 * BOD_st(-0.13, -0.03, y) * Math.max(0, -S)) * dark,
          fo > 0
            ? [
                [up, 1 - fo],
                [up + 1, fo],
              ]
            : [
                [up, 1 - sp],
                [1, sp],
              ],
        ]);
      }
      return out;
    };
    const rows = ys.map((y) =>
      ring(y, d(y) * (split ? 1 : BOD_st(top + 0.004, top - 0.03, y)), y + d(y) * BOD_st(-0.03, top, y)),
    );
    if (cloth) {
      rows[rows.length - 1].forEach((p) => (p[3] *= 0.84));
      rows.push(ring(y1, d(y1) - 0.004, y1 - 0.002, 0.6), ring(y1, d(y1) - 0.009, y1 + 0.016, 0.34));
    }
    const g = BOD_mesh(rows, n, s, { cap: !split });
    if (!split) BOD_weld(g, b, s, o.trunk || 0, d(-0.05));
    // a bare arm ends in the ring the hand begins with, lit the same: one skin
    if (!cloth)
      for (let j = 0, N = g.attributes.normal, at = N.count - n; j < n; j++)
        N.setXYZ(at + j, ...HAND_ringN(b, s, (j / n) * Math.PI * 2));
    return g;
  });
/* all of one person's body in one shape: bags of parts by joint. Parts that bend bring their own weights; what
   sits on the trunk goes with the waist; anything else (a shoe, a watch) is fixed to its joint */
function BOD_merge(bags, D) {
  const B = BOD_bind(D),
    M = new THREE.Matrix4(),
    N3 = new THREE.Matrix3(),
    v = new V3(),
    c = new THREE.Color();
  let nv = 0,
    ni = 0;
  for (const k in bags)
    for (const p of bags[k]) {
      nv += p.g.attributes.position.count;
      ni += p.g.index ? p.g.index.count : p.g.attributes.position.count;
    }
  const pos = new Float32Array(nv * 3),
    nor = new Float32Array(nv * 3),
    col = new Float32Array(nv * 3),
    kind = new Float32Array(nv),
    ex = new Uint8Array(nv * 4),
    si = new Uint8Array(nv * 4),
    sw = new Uint8Array(nv * 4),
    idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
  const FY = -RIG.thigh - RIG.shin, // the ankle
    fk = D === BUILD.f ? 0.92 : 1;
  let ov = 0,
    oi = 0;
  for (const k in bags) {
    const J = BOD_J[k] || 0,
      trunk = J < 2,
      shin = J === BOD_J.shinL || J === BOD_J.shinR;
    for (const p of bags[k]) {
      const P = p.g.attributes.position.array,
        Nn = p.g.attributes.normal.array,
        n = P.length / 3,
        { ao, mix, si: gi, sw: gw } = p.g.userData,
        nm = mix && p.mix ? p.mix.length : 0,
        E = M.multiplyMatrices(B[J], p.m).elements,
        e = N3.getNormalMatrix(M).elements;
      kind.fill(p.k || 0, ov, ov + n);
      for (let i = 0; i < n; i++) {
        const a = i * 3,
          o = (ov + i) * 3,
          w = (ov + i) * 4,
          x = P[a],
          y = P[a + 1],
          z = P[a + 2],
          nx = Nn[a],
          ny = Nn[a + 1],
          nz = Nn[a + 2];
        pos[o] = E[0] * x + E[4] * y + E[8] * z + E[12];
        const Y = (pos[o + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]);
        pos[o + 2] = E[2] * x + E[6] * y + E[10] * z + E[14];
        v.set(
          e[0] * nx + e[3] * ny + e[6] * nz,
          e[1] * nx + e[4] * ny + e[7] * nz,
          e[2] * nx + e[5] * ny + e[8] * nz,
        );
        const l = 1 / (Math.hypot(v.x, v.y, v.z) || 1);
        nor[o] = v.x * l;
        nor[o + 1] = v.y * l;
        nor[o + 2] = v.z * l;
        c.copy(p.c);
        for (let q = 0; q < nm; q++) {
          const t = mix[i * nm + q] * p.mix[q][1];
          if (t > 0.004) c.lerp(p.mix[q][0], t);
        }
        const f = ao ? ao[i] : 1;
        col[o] = c.r * f;
        col[o + 1] = c.g * f;
        col[o + 2] = c.b * f;
        if (p.e) for (let q = 0; q < 4; q++) ex[w + q] = p.e[q];
        if (gi)
          for (let q = 0; q < 4; q++) {
            si[w + q] = gi[i * 4 + q];
            sw[w + q] = gw[i * 4 + q];
          }
        else if (trunk) {
          const hd = p.neck ? BOD_st(0.62, 0.72, Y) : 0,
            t = BOD_waist(Y);
          si[w] = 1;
          si[w + 1] = hd > 0 ? BOD_J.head : 0;
          sw[w + 1] = Math.round(255 * (hd > 0 ? hd : 1 - t));
          sw[w] = 255 - sw[w + 1];
        } else {
          si[w] = J;
          sw[w] = 255;
        }
        // round the ankle it goes over from the shin to the foot, and past the ball of the foot to the toes; the hem of
        // a trouser leg stays with the shin, only lying on the shoe in front
        if (Y < FY + 0.085 && (gi || shin)) {
          const Z = pos[o + 2],
            f =
              (1 - BOD_st(FY + 0.03, FY + 0.085, Y)) *
              (gi && p.k !== BOD_KIND.skin ? (Z > 0 ? 0.3 : 0.1) : 1),
            t = f * BOD_st(0.078 * fk, 0.112 * fk, Z),
            left = shin ? J === BOD_J.shinL : pos[o] > 0,
            a = Math.round(255 * (f - t)),
            c2 = Math.round(255 * t);
          si[w] = left ? BOD_J.shinL : BOD_J.shinR;
          si[w + 1] = left ? BOD_FJ.L : BOD_FJ.R;
          si[w + 2] = si[w + 1] + 1;
          sw[w] = 255 - a - c2;
          sw[w + 1] = a;
          sw[w + 2] = c2;
          sw[w + 3] = 0;
        }
      }
      const I = p.g.index;
      if (I) {
        const A = I.array;
        for (let q = 0; q < A.length; q++) idx[oi + q] = A[q] + ov;
        oi += A.length;
      } else {
        for (let q = 0; q < n; q++) idx[oi + q] = ov + q;
        oi += n;
      }
      ov += n;
    }
  }
  const g = new THREE.BufferGeometry(),
    set = (name, a, n, u) => g.setAttribute(name, new THREE.BufferAttribute(a, n, u));
  set('position', pos, 3);
  set('normal', nor, 3);
  set('color', col, 3);
  set('aK', kind, 1);
  set('aE', ex, 4, true);
  set('skinIndex', si, 4);
  set('skinWeight', sw, 4, true);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  // (room for any pose: it is what decides whether they are in the picture at all)
  g.boundingSphere = new THREE.Sphere(new V3(0, 0.05, 0), 1.25);
  return g;
}
// the body's mesh on a person's joints (people.js setLook)
function BOD_body(P, bags, D) {
  if (!P.skel)
    P.skel = new BOD_Skeleton(P.hips, [
      P.hips,
      P.spine,
      P.legL.g,
      P.legL.knee,
      P.legR.g,
      P.legR.knee,
      P.armL.g,
      P.armL.elbow,
      P.armR.g,
      P.armR.elbow,
      P.head,
      ...P.armL.hand,
      ...P.armR.hand,
    ], P); // prettier-ignore
  BOD_bind(D).forEach((m, i) => P.skel.boneInverses[i].copy(m).invert());
  const me = new THREE.SkinnedMesh(BOD_merge(bags, D), BOD_MATS);
  me.bindMode = 'detached';
  me.skeleton = P.skel;
  return me;
}

/* ---------------- ears ----------------
   A real ear's relief, not a flat plate: the rolled rim (helix) running down from its root above the canal, the
   groove inside it, the second ridge (antihelix) that forks at the top, the deep bowl (concha) with the little
   flap (tragus) before it, and the soft lobe. Built in its own frame (u back, v up, w out from the head), then set
   on side s, leaning back and standing out at the back. In the head's units (BOD_HK) */
const BOD_ear = (s) =>
  geo('bod:ear' + s, () => {
    // the outline round the bowl: [angle in degrees from straight back, going up and over to the front, reach]
    const O = [
        [0, 0.0185],
        [30, 0.0215],
        [55, 0.0285],
        [80, 0.0365],
        [100, 0.037],
        [122, 0.0315],
        [145, 0.0215],
        [170, 0.0155],
        [200, 0.0145],
        [225, 0.0175],
        [248, 0.027],
        [270, 0.0345],
        [292, 0.0325],
        [318, 0.0235],
        [340, 0.019],
        [360, 0.0185],
      ],
      reach = (d) => {
        let i = 1;
        while (O[i][0] < d) i++;
        const a = O[i - 1],
          b = O[i],
          t = (d - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
      },
      R = [0.16, 0.34, 0.47, 0.56, 0.65, 0.74, 0.82, 0.89, 0.95, 1, 0.97, 0.8],
      n = 30,
      pos = [0.0165, -0.004, -0.0045],
      ao = [0.34],
      idx = [];
    R.forEach((r, i) => {
      for (let j = 0; j < n; j++) {
        const d = (j / n) * 360,
          a = (d * Math.PI) / 180,
          L = reach(d),
          u = 0.0165 + Math.cos(a) * r * L,
          v = -0.002 + Math.sin(a) * r * L * (r < 0.5 ? 0.9 : 1),
          lobe = BOD_st(-0.017, -0.026, v),
          front = BOD_st(130, 165, d) * BOD_st(250, 222, d), // where it joins the cheek
          rim = 1 - front;
        // the bowl, the inner ridge (strongest behind it, fading into the lobe), the groove, the rolled rim
        let w =
          -0.0045 * BOD_g(r, 0.42) +
          0.0072 * BOD_g(r - 0.6, 0.12) * rim * (0.35 + 0.65 * Math.max(0, Math.cos(a - 0.35))) +
          0.0088 * BOD_g(r - 0.92, 0.1) * rim +
          0.0016;
        w += 0.0085 * BOD_g(u - 0.0045, 0.0042) * BOD_g(v + 0.005, 0.0062); // the tragus
        w += 0.0045 * BOD_g(u - 0.0135, 0.004) * BOD_g(v + 0.0165, 0.004); // and its opposite number
        w += 0.0035 * BOD_g(v - 0.012, 0.0022) * BOD_g(u - 0.012, 0.009) * (r < 0.6 ? 1 : 0); // the rim's root
        w = w * (1 - lobe) + (0.0062 - 0.0035 * r * r) * lobe;
        if (i === 9) w -= 0.0026;
        if (i >= 10) w = i === 10 ? w - 0.0068 : -0.0075;
        pos.push(u, v, w);
        const deep = 0.66 * BOD_g(r, 0.4) + 0.34 * BOD_g(r - 0.76, 0.07) * rim;
        ao.push(
          i >= 10
            ? 0.7
            : 1 - deep * (1 - lobe) * (1 - 0.6 * BOD_g(u - 0.0045, 0.005) * BOD_g(v + 0.005, 0.007)),
        );
        const j1 = (j + 1) % n,
          q = 1 + i * n + j,
          e = 1 + i * n + j1;
        if (!i) idx.push(0, q, e);
        else idx.push(q - n, q, e - n, q, e, e - n);
      }
    });
    if (s < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.applyMatrix4(
      new THREE.Matrix4()
        .makeTranslation(s * 0.1085, -0.024, -0.014) // from the brow's level down to the nose's
        .multiply(new THREE.Matrix4().makeBasis(new V3(0, 0, -1), new V3(0, 1, 0), new V3(s, 0, 0)))
        .multiply(new THREE.Matrix4().makeRotationY(-0.5)) // stands out at the back
        .multiply(new THREE.Matrix4().makeRotationZ(-0.2)), // leans back
    );
    g.computeVertexNormals();
    g.userData.ao = new Float32Array(ao);
    return g;
  });

/* ---------------- hands ----------------
   A palm with its pads (the ball of the thumb, the heel), four fingers of three bones each, thicker at the
   knuckles and curled as a resting hand's are, a little more towards the little finger; the thumb from the wrist,
   and nails. The palm faces the thigh. In the elbow's frame, the wrist at -RIG.fo. mix: the palm's paler skin */
function BOD_tube(out, pts, n, dors, fl) {
  // pts: [[x, y, z, radius]...]; dors: which way the back of the finger faces
  const T = new V3(),
    S = new V3(),
    U = new V3(),
    base = out.pos.length / 3;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    S.crossVectors(T, dors).normalize();
    U.crossVectors(S, T).normalize();
    for (let j = 0; j < n; j++) {
      const k = (j / n) * Math.PI * 2,
        c = Math.cos(k) * p[3] * fl,
        e = Math.sin(k) * p[3];
      out.pos.push(p[0] + U.x * c + S.x * e, p[1] + U.y * c + S.y * e, p[2] + U.z * c + S.z * e);
      out.ao.push(p[4] === undefined ? 1 : 1 - p[4] * (0.5 + 0.5 * Math.cos(k)));
      out.mix.push(BOD_st(0.1, -0.7, Math.cos(k)));
      if (i) {
        const j1 = (j + 1) % n,
          q = base + i * n + j,
          r = base + i * n + j1;
        out.idx.push(q - n, r - n, q, q, r - n, r);
      }
    }
  });
  const l = pts[pts.length - 1],
    tip = out.pos.length / 3;
  out.pos.push(l[0] + T.x * l[3] * 0.6, l[1] + T.y * l[3] * 0.6, l[2] + T.z * l[3] * 0.6);
  out.ao.push(1);
  out.mix.push(0.4);
  for (let j = 0; j < n; j++) out.idx.push(tip, tip - n + j, tip - n + ((j + 1) % n));
}
const BOD_shape = (out, flip) => {
  if (flip)
    for (let k = 0; k < out.idx.length; k += 3)
      [out.idx[k + 1], out.idx[k + 2]] = [out.idx[k + 2], out.idx[k + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setIndex(out.idx);
  g.computeVertexNormals();
  g.userData = { ao: new Float32Array(out.ao), mix: new Float32Array(out.mix) };
  return g;
};
// how far along a finger its rings are (0 the knuckle, 1 the tip)
const HAND_T = () =>
  BOD_Q()
    ? [-0.17, -0.06, 0.04, 0.14, 0.3, 0.42, 0.5, 0.6, 0.7, 0.77, 0.84, 0.92, 0.975, 1]
    : [-0.17, 0, 0.14, 0.42, 0.5, 0.74, 0.92, 1];
// where the hand's joints are, each from the one before it: wrist, knuckles, middle joints; the thumb from the wrist
const HAND_joints = (s, hs) => [
  [0, -RIG.fo, 0],
  [s * 0.003 * hs, -0.076 * hs, 0],
  [-s * 0.01 * hs, -0.0325 * hs, 0],
  [0, 0, 0.01 * hs],
];
const BOD_FINGER = (b, s) => {
  // where each finger runs: from its knuckle, bending towards the palm at each joint
  const hs = b === 'f' ? 0.9 : 1,
    ky = -RIG.fo - 0.09 * hs;
  return [0, 1, 2, 3].map((f) => {
    const len = [0.074, 0.083, 0.077, 0.06][f] * hs,
      r = [0.0092, 0.0094, 0.009, 0.0079][f] * hs,
      z0 = [0.0275, 0.0092, -0.0092, -0.0262][f] * hs,
      fan = [0.05, 0.012, -0.03, -0.085][f],
      a0 = 0.24 + f * 0.05,
      a1 = 0.42 + f * 0.05,
      a2 = 0.3,
      pts = [];
    let x = s * 0.003 * hs,
      y = ky + 0.014 * hs,
      z = z0 - fan * 0.014,
      was = -0.17;
    for (const t of HAND_T()) {
      const m = (t + was) / 2,
        a = a0 * BOD_st(-0.1, 0.06, m) + a1 * BOD_st(0.4, 0.52, m) + a2 * BOD_st(0.7, 0.8, m),
        d = (t - was) * len;
      x -= s * Math.sin(a) * d;
      y -= Math.cos(a) * d;
      z += fan * d;
      was = t;
      const k =
        (1.04 -
          0.2 * Math.max(0, t) +
          0.02 * BOD_st(0.16, -0.05, t) +
          0.075 * BOD_g(t - 0.46, 0.05) +
          0.045 * BOD_g(t - 0.75, 0.04)) *
        (t > 0.9 ? Math.sqrt(Math.max(0.14, 1 - ((t - 0.9) / 0.112) ** 2)) : 1);
      pts.push([
        x,
        y,
        z,
        r * k,
        0.2 * BOD_g(t - 0.46, 0.035) + 0.16 * BOD_g(t - 0.75, 0.03) + (t < 0.1 ? 0.1 : 0),
        a,
      ]);
    }
    return pts;
  });
};
const BOD_THUMB = (b, s) => {
  const hs = b === 'f' ? 0.9 : 1;
  return [
    [0.0, -0.004, 0.009, 0.0125],
    [-0.0035, -0.022, 0.0185, 0.0165],
    [-0.0075, -0.041, 0.0285, 0.0158],
    [-0.0108, -0.057, 0.0372, 0.0122, 0.1],
    [-0.0135, -0.07, 0.043, 0.0104],
    [-0.0162, -0.082, 0.047, 0.0106, 0.2],
    [-0.0192, -0.092, 0.0492, 0.0104],
    [-0.0222, -0.101, 0.0502, 0.0096],
    [-0.0246, -0.108, 0.0504, 0.0074],
    [-0.026, -0.1115, 0.0503, 0.0045],
  ].map(([x, y, z, r, o]) => [s * x * hs, -RIG.fo + 0.004 + y * hs, z * hs, r * hs, o]);
};
/* The hand is one skin: the wrist's outline goes over into the palm's, and where the thumb and the fingers leave the
   palm both are drawn out to the same rounded surface (as at the shoulder, BOD_weld), lit and bent as one. */
const HAND_WRIST = 0.016; // how far above the wrist joint the forearm's skin becomes the hand's
// the palm: [below the wrist, half thickness, towards the thumb, towards the little finger]
const HAND_PALM = [
  [0.02, 0.0195, 0.0274, 0.0262],
  [0.004, 0.0188, 0.0274, 0.0262],
  [-0.012, 0.0172, 0.027, 0.0262],
  [-0.028, 0.0162, 0.0305, 0.03],
  [-0.044, 0.016, 0.034, 0.0335],
  [-0.06, 0.0152, 0.037, 0.035],
  [-0.075, 0.0136, 0.0382, 0.035],
  [-0.087, 0.0112, 0.037, 0.0335],
  [-0.0965, 0.0078, 0.035, 0.031],
  [-0.102, 0.004, 0.032, 0.028],
];
const HAND_size = (b) => (b === 'f' ? 0.9 : 1);
// the two pads of the palm, the knuckles and tendons on the back: how far the surface is moved (e: 1 the back, -1 the palm)
function HAND_relief(y, z, e) {
  if (e < 0)
    return (
      e *
      (0.0085 * BOD_g(z - 0.017, 0.014) * BOD_g(y + 0.036, 0.022) +
        0.005 * BOD_g(z + 0.018, 0.013) * BOD_g(y + 0.045, 0.026))
    );
  let x = 0;
  for (const kz of [0.027, 0.009, -0.009, -0.0255])
    x += e * BOD_g(z - kz, 0.0062) * (0.0026 * BOD_g(y + 0.087, 0.009) + 0.0009 * BOD_g(y + 0.06, 0.026));
  return x;
}
// the outline at y (metres from the wrist joint), at the angle a: [towards the back of the hand, towards the thumb]
function HAND_ring(b, y, a) {
  const hs = HAND_size(b),
    k = BOD_st(HAND_WRIST, -0.014, y),
    c = Math.cos(a),
    e = Math.sin(a),
    A = BOD_armR(b, -RIG.up - RIG.fo + y),
    r = BOD_row(HAND_PALM, y / hs),
    m = Math.pow(Math.abs(c) ** 2.5 + Math.abs(e) ** 2.5, -1 / 2.5),
    z = c * m * (c > 0 ? r[1] : r[2]),
    x = e * m * r[0] + HAND_relief(y / hs, z, e),
    X = e * A[0],
    Z = c * (c > 0 ? A[1] : A[2]);
  return [X + (x * hs - X) * k, Z + (z * hs - Z) * k];
}
// which way the skin faces at the ring the arm and the hand share
function HAND_ringN(b, s, a) {
  const at = (y, q) => HAND_ring(b, y, q),
    p = at(HAND_WRIST, a + 0.05),
    q = at(HAND_WRIST, a - 0.05),
    u = at(HAND_WRIST + 0.004, a),
    d = at(HAND_WRIST - 0.004, a),
    tx = p[0] - q[0],
    tz = p[1] - q[1],
    L = Math.hypot(tx, tz) || 1,
    nx = tz / L,
    nz = -tx / L,
    // (a runs from the thumb's side to the back of the hand: this is outwards or inwards)
    o = nx * Math.sin(a) + nz * Math.cos(a) < 0 ? -1 : 1,
    ny = (-((u[0] - d[0]) * nx + (u[1] - d[1]) * nz) * o) / 0.008,
    M = Math.hypot(1, ny);
  return [(s * nx * o) / M, ny / M, (nz * o) / M];
}
// how far a point (from the wrist joint, the back of the hand at +x) is from the palm
function HAND_palmD(b, x, y, z) {
  const hs = HAND_size(b),
    Y = Math.max(-0.102, Math.min(0.02, y / hs)),
    r = BOD_row(HAND_PALM, Y),
    q = z / hs,
    Z = q / (q > 0 ? r[1] : r[2]);
  let X = x / hs / r[0];
  const g = Math.pow(Math.abs(X) ** 2.5 + Math.abs(Z) ** 2.5, 0.4) || 1e-6;
  X = (x / hs - HAND_relief(Y, q, X / g)) / r[0];
  const rho = Math.pow(Math.abs(X) ** 2.5 + Math.abs(Z) ** 2.5, 0.4) || 1e-6,
    F = Math.hypot(x, z) * (1 - 1 / rho),
    below = Y * hs - y;
  return below > 0 ? Math.hypot(Math.max(0, F), below) : F;
}
// and from a finger or the thumb: [how far, how many rings along]
function HAND_tubeD(pts, x, y, z) {
  let best = 1e9,
    at = 0;
  for (let i = 1; i < pts.length; i++) {
    const A = pts[i - 1],
      B = pts[i],
      ux = B[0] - A[0],
      uy = B[1] - A[1],
      uz = B[2] - A[2],
      t = Math.max(
        0,
        Math.min(1, ((x - A[0]) * ux + (y - A[1]) * uy + (z - A[2]) * uz) / (ux * ux + uy * uy + uz * uz)),
      ),
      d = Math.hypot(x - A[0] - ux * t, y - A[1] - uy * t, z - A[2] - uz * t) - A[3] - (B[3] - A[3]) * t;
    if (d < best) ((best = d), (at = i - 1 + t));
  }
  return [best, at];
}
const BOD_hand = (b, s) =>
  geo(`bod:hand${b}${s}${BOD_Q()}`, () => {
    const hs = HAND_size(b),
      hi = BOD_Q() > 0,
      n = hi ? 16 : 12, // (as many as the arm has)
      m = hi ? 8 : 6,
      H0 = BOD_HJ[s > 0 ? 'L' : 'R'],
      fore = s > 0 ? BOD_J.foreL : BOD_J.foreR,
      W = [], // for each point: [how much with the forearm, the hand, the knuckles, the middle joints, the thumb]
      own = [], // and which part it belongs to: 0 the palm, 1-4 a finger, 5 the thumb
      out = { pos: [], idx: [], ao: [], mix: [] },
      pale = (e, y) => BOD_st(0.05, 0.75, -e) * BOD_st(-0.002, -0.02, y),
      ys = [HAND_WRIST / hs, 0.007, -0.003, -0.012, -0.02, -0.028, -0.036, -0.044, -0.052];
    if (!hi) ys.splice(0, 9, HAND_WRIST / hs, 0.004, -0.012, -0.028, -0.044);
    ys.push(-0.06, -0.068, -0.075, -0.082, -0.087, -0.092, -0.0965, -0.102);
    ys.forEach((yy, i) => {
      const y = yy * hs,
        w = BOD_st(0.012, -0.02, y);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2,
          e = Math.sin(a),
          [x, z] = HAND_ring(b, y, a);
        out.pos.push(s * x, -RIG.fo + y, z);
        out.ao.push(1 - 0.16 * Math.max(0, -e) * BOD_g(z / hs, 0.014) * BOD_g(yy + 0.055, 0.03));
        out.mix.push(pale(e, y));
        W.push([1 - w, w, 0, 0, 0]);
        own.push(0);
        if (i) {
          const j1 = (j + 1) % n,
            q = i * n + j,
            r = i * n + j1;
          out.idx.push(q - n, q, r - n, q, r, r - n);
        }
      }
      if (i === ys.length - 1) for (let j = 1; j < n - 1; j++) out.idx.push(i * n, i * n + j + 1, i * n + j);
    });
    if (s < 0)
      for (let k = 0; k < out.idx.length; k += 3)
        [out.idx[k + 1], out.idx[k + 2]] = [out.idx[k + 2], out.idx[k + 1]];
    const ts = HAND_T(),
      // how far along a finger or the thumb a ring is, and what it goes with there
      fingerW = (i) => {
        const k = Math.min(ts.length - 1, i),
          f = Math.floor(k),
          t = ts[f] + ((ts[f + 1] || 1) - ts[f]) * (k - f),
          a = BOD_st(-0.13, 0.12, t),
          c = BOD_st(0.34, 0.58, t);
        return [0, 1 - a, a * (1 - c), a * c, 0];
      },
      thumbW = (i) => {
        const a = BOD_st(0.2, 3.2, i);
        return [0, 1 - a, 0, 0, a];
      },
      tubes = BOD_FINGER(b, s).map((p) => ({ p, w: fingerW, k: 0.015 * hs }));
    tubes.push({ p: BOD_THUMB(b, s), w: thumbW, k: 0.022 * hs });
    tubes.forEach(({ p, w }, f) => {
      BOD_tube(
        out,
        p,
        m,
        f < 4 ? new V3(s, 0, 0) : new V3(s * 0.75, 0.1, 0.65).normalize(),
        f < 4 ? 0.97 : 1,
      );
      for (let i = 0; i <= p.length; i++)
        for (let j = 0; j < (i < p.length ? m : 1); j++)
          (W.push(w(Math.min(i, p.length - 1))), own.push(f + 1));
    });
    const g = BOD_shape(out),
      P = g.attributes.position,
      N = g.attributes.normal,
      { ao, mix } = g.userData,
      v = new V3(),
      nn = new V3(),
      G = new V3(),
      E = 0.0015,
      palm = (x, y, z) => HAND_palmD(b, s * x, y + RIG.fo, z);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      nn.fromBufferAttribute(N, i);
      if (i < n) {
        N.setXYZ(i, ...HAND_ringN(b, s, (i / n) * Math.PI * 2));
        continue;
      }
      for (let q = own[i] ? own[i] - 1 : 0; q < (own[i] || 5); q++) {
        const T = tubes[q],
          f = own[i] ? palm : (x, y, z) => HAND_tubeD(T.p, x, y, z)[0],
          f0 = f(v.x, v.y, v.z);
        if (Math.abs(f0) > T.k * 1.6) continue;
        G.set(f(v.x + E, v.y, v.z) - f0, f(v.x, v.y + E, v.z) - f0, f(v.x, v.y, v.z + E) - f0).multiplyScalar(
          1 / E,
        );
        const L = Math.max(0.6, G.length()),
          h = 1 - Math.abs(f0 / L) / T.k;
        if (h <= 0) continue;
        G.normalize();
        nn.lerp(G, h * 0.5).normalize();
        v.addScaledVector(nn, h * h * T.k * 0.25);
        const o = own[i] ? [0, 1, 0, 0, 0] : T.w(HAND_tubeD(T.p, v.x, v.y, v.z)[1]);
        W[i] = W[i].map((x, k) => x + (o[k] - x) * h * 0.5);
        ao[i] += (0.95 - ao[i]) * h;
        mix[i] += (pale(nn.x * s, v.y + RIG.fo) - mix[i]) * h;
      }
      P.setXYZ(i, v.x, v.y, v.z);
      N.setXYZ(i, nn.x, nn.y, nn.z);
    }
    // four joints a point at most: the ones that count
    const si = new Uint8Array(P.count * 4),
      sw = new Uint8Array(P.count * 4),
      J = [fore, H0, H0 + 1, H0 + 2, H0 + 3];
    W.forEach((w, i) => {
      const o = [0, 1, 2, 3, 4].sort((x, y) => w[y] - w[x]).slice(0, 4),
        t = o.reduce((x, k) => x + w[k], 0);
      let left = 255;
      for (let k = 3; k >= 0; k--) {
        const c = k ? Math.round((255 * w[o[k]]) / t) : left;
        si[i * 4 + k] = c ? J[o[k]] : 0;
        sw[i * 4 + k] = c;
        left -= c;
      }
    });
    g.userData.si = si;
    g.userData.sw = sw;
    return g;
  });
// the nails: small curved plates let into the ends of the fingers and the thumb
const BOD_nails = (b, s) =>
  geo(`bod:nails${b}${s}`, () => {
    const out = { pos: [], idx: [], ao: [], mix: [] },
      T = new V3(),
      S = new V3(),
      U = new V3(),
      plate = (p, k0, k1, dors) => {
        const A = p[k0],
          B = p[k1];
        T.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
        const len = T.length();
        T.normalize();
        S.crossVectors(T, dors).normalize();
        U.crossVectors(S, T).normalize();
        const base = out.pos.length / 3;
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 5; j++) {
            const t = i / 3,
              a = (j / 4 - 0.5) * 1.5,
              r = (A[3] + (B[3] - A[3]) * Math.pow(t, 3)) * (t > 0.9 ? 1.07 : 1.035),
              w = i === 0 || i === 3 ? 0.86 : 1,
              l = len * (0.08 + 1.0 * t);
            const c = Math.cos(a * w) * r * 0.99,
              e = Math.sin(a * w) * r;
            out.pos.push(
              A[0] + T.x * l + U.x * c + S.x * e,
              A[1] + T.y * l + U.y * c + S.y * e,
              A[2] + T.z * l + U.z * c + S.z * e,
            );
            out.ao.push(j === 0 || j === 4 || i === 0 ? 0.8 : 1);
            out.mix.push(i === 3 ? 1 : i === 0 && j > 0 && j < 4 ? 0.35 : 0);
            if (i && j) {
              const q = base + i * 5 + j;
              out.idx.push(q - 6, q - 5, q - 1, q - 1, q - 5, q);
            }
          }
      };
    for (const p of BOD_FINGER(b, s)) plate(p, p.length - 4, p.length - 2, new V3(s, 0, 0));
    const t = BOD_THUMB(b, s);
    plate(t, 6, 8, new V3(s * 0.75, 0.1, 0.65).normalize());
    // (a nail goes with the end of its finger)
    const g = BOD_shape(out),
      H0 = BOD_HJ[s > 0 ? 'L' : 'R'],
      n = out.pos.length / 3;
    g.userData.si = new Uint8Array(n * 4);
    g.userData.sw = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      g.userData.si[i * 4] = H0 + (i < 80 ? 2 : 3);
      g.userData.sw[i * 4] = 255;
    }
    return g;
  });

/* ---------------- hands that hold ----------------
   A hand closes round a bar: the fingers fold at the knuckles and again at their middle joints, the thumb comes
   round to meet them, and the wrist turns to whatever way the bar lies. */
// close a hand: 0 open and easy, 1 round a grip, 1.3 a fist
function HAND_curl(arm, g) {
  if (Math.abs(arm.grip - g) < 0.003) return;
  arm.grip = g;
  const [, k, m, t] = arm.hand;
  k.rotation.z = -arm.s * g;
  m.rotation.z = -arm.s * 1.25 * g;
  t.rotation.set(0.25 * Math.min(1, g), 0, -arm.s * 0.7 * g);
  k.updateMatrix();
  m.updateMatrix();
  t.updateMatrix();
}
const HAND_ID = new THREE.Quaternion(),
  // how closed a hand is when it holds nothing
  HAND_AT = {
    run: 0.6,
    crouch: 0.35,
    drive: 0.7,
    ride: 0.9,
    hands: 0,
    lie: 0.12,
    swim: 0,
    cheer: 1.2,
    rope: 1,
  };
// let go, by degrees: the wrist straightens and the fingers go back to how they hang
function HAND_rest(arm, k, mode) {
  if (arm.held) {
    const h = arm.hand[0];
    arm.elbow.rotation.y *= 1 - k;
    arm.elbow.rotation.z *= 1 - k;
    arm.g.rotation.y *= 1 - k;
    h.quaternion.slerp(HAND_ID, k);
    if (Math.abs(h.quaternion.w) > 0.99999 && Math.abs(arm.g.rotation.y) < 0.002) {
      h.quaternion.identity();
      arm.g.rotation.y = arm.elbow.rotation.y = arm.elbow.rotation.z = 0;
      arm.held = false;
    }
    h.updateMatrix();
  }
  // (keep: something small stays in it, a pistol, whatever the body does)
  const g = arm.keep || (HAND_AT[mode] === undefined ? 0.1 : HAND_AT[mode]);
  HAND_curl(arm, arm.grip + (g - arm.grip) * k);
}
const HND = {
  q: new THREE.Quaternion(),
  q2: new THREE.Quaternion(),
  m: new THREE.Matrix4(),
  f: new V3(),
  u: new V3(),
  w: new V3(),
  d: new V3(),
  p: new V3(),
  W: new V3(),
  X: new V3(),
  Y: new V3(),
  Z: new V3(),
  T: new V3(),
  A: new V3(),
};
/* reach out and hold a bar, all in the spine's space. T: the middle of the grip; A: along it, towards the thumb's
   side; H: which way the fingers point (null: on from the forearm, the wrist straight but for the turn the bar
   asks); pole: which way the elbow goes; w: how much of it to do; g: how closed the hand is on it */
function HAND_hold(arm, T, A, H, pole, w, g = 1) {
  const I = HND,
    s = arm.s,
    S = arm.g.position,
    a = RIG.up,
    b = RIG.fo;
  I.Z.copy(A).normalize();
  I.f.subVectors(T, S).normalize();
  let d = 0;
  for (let i = 0; i < 3; i++) {
    I.Y.copy(H || I.f).negate();
    I.Y.addScaledVector(I.Z, -I.Y.dot(I.Z));
    if (I.Y.lengthSq() < 1e-4) I.Y.set(0.01, 1, 0).addScaledVector(I.Z, -I.Z.y);
    I.Y.normalize();
    I.X.crossVectors(I.Y, I.Z);
    I.W.copy(T)
      .addScaledVector(I.X, s * 0.031)
      .addScaledVector(I.Y, 0.077);
    // from the shoulder to the wrist, over the elbow
    I.d.subVectors(I.W, S);
    d = Math.min(a + b - 0.002, Math.max(0.1, I.d.length()));
    I.d.normalize();
    const phi = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))));
    I.p.copy(pole).addScaledVector(I.d, -I.d.dot(pole));
    if (I.p.lengthSq() < 1e-6) I.p.set(0, -1, 0);
    I.p.normalize();
    I.u.copy(I.d).multiplyScalar(Math.cos(phi)).addScaledVector(I.p, Math.sin(phi));
    I.f.copy(I.d).multiplyScalar(d).addScaledVector(I.u, -a).normalize();
  }
  I.m.makeBasis(I.X, I.Y, I.Z);
  I.q2.setFromRotationMatrix(I.m); // the hand
  // the upper arm: its -y down the bone, its +z the side the elbow folds to
  I.w.copy(I.f).addScaledVector(I.u, -I.u.dot(I.f));
  if (I.w.lengthSq() < 1e-6) I.w.copy(I.p).negate();
  I.w.normalize();
  I.u.negate();
  I.X.crossVectors(I.u, I.w);
  I.m.makeBasis(I.X, I.u, I.w);
  I.q.setFromRotationMatrix(I.m);
  arm.g.quaternion.slerp(I.q, w);
  const bend = Math.PI - Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - d * d) / (2 * a * b))));
  // what is left for the wrist; the forearm rolls with it over half of its turn, as the two bones in it do
  I.q.multiply(HND_x.setFromAxisAngle(HND_ax, -bend)).invert();
  I.q.multiply(I.q2);
  let roll = 2 * Math.atan2(I.q.y, I.q.w);
  if (roll > Math.PI) roll -= Math.PI * 2;
  else if (roll < -Math.PI) roll += Math.PI * 2;
  roll *= 0.6;
  const e = arm.elbow.rotation;
  e.set(e.x + (-bend - e.x) * w, e.y + (roll - e.y) * w, e.z * (1 - w));
  I.q.premultiply(HND_x.setFromAxisAngle(HND_ay, -roll));
  arm.hand[0].quaternion.slerp(I.q, w);
  arm.hand[0].updateMatrix();
  arm.held = true;
  HAND_curl(arm, arm.grip + (g - arm.grip) * w);
}
const HND_x = new THREE.Quaternion(),
  HND_ax = new V3(1, 0, 0),
  HND_ay = new V3(0, 1, 0);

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
        [0.57, 0.074 * k, 0.054 * k, 0.07 * k, 0, -0.004],
        [0.54, 0.1 * k, 0.05 * k, 0.07 * k],
        [0.51, 0.11 * k, 0.045 * k, 0.06 * k],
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
    [0.081, 0.0465, 0.046],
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
    [0.081, 0.0475, 0.056],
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
    [0.084, 0.0425, 0.038],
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
    [0.065, 0.0405, 0.04],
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
  d += H * BOD_g(x, (fem ? 0.0054 : 0.006) + 0.0032 * t);
  d += (fem ? 0.0024 : 0.003) * BOD_g(x, 0.0072) * BOD_g(e + 0.0385, 0.0072); // its tip, a small ball
  d +=
    0.001 * BOD_g(x - 0.0042, 0.003) * BOD_g(e + 0.0575, 0.005) -
    0.0008 * BOD_g(x, 0.0024) * BOD_g(e + 0.0575, 0.005); // the groove above the lip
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
    [a, b, c, f, k] = hd === 2 ? [9, 42, 5, 42, 18] : hd ? [8, 32, 4, 34, 14] : [6, 24, 4, 26, 12];
  for (let i = 1; i <= a; i++) ys.push(Math.cos((i / a) * Math.acos(0.32)));
  for (let i = 1; i <= b; i++) ys.push(0.32 - (i / b) * 1.12);
  for (let i = 1; i < c; i++) ys.push(-Math.cos((1 - i / c) * Math.acos(0.8)));
  const F = 0.86;
  for (let i = 0; i < f; i++) {
    // (closest together down the middle, where the nose and the lips are)
    const u = (2 * i) / f - 1;
    az.push(F * (0.62 * u + 0.38 * u * u * u));
  }
  for (let i = 0; i < k; i++) az.push(F + ((2 * Math.PI - 2 * F) * i) / k);
  return [ys, az];
};
// how far above (+) or below their hairline each point of the head is, for the scalp's hair to fade in (0: bald)
const BOD_hairline = (fem, hd, line) =>
  geo(`bod:hl${fem}${hd}${line}`, () => {
    const [ys, az] = BOD_grid(hd),
      out = new Uint8Array(ys.length * az.length + 2),
      f = HAIR_LINE[line];
    ys.forEach((y, i) =>
      az.forEach((a0, j) => {
        const a = Math.atan2(Math.sin(a0), Math.cos(a0)),
          d = y - HAIR_yh(line, f, a);
        out[i * az.length + j] = Math.round(255 * Math.min(1, Math.max(0.01, 0.5 + d)));
      }),
    );
    out[out.length - 2] = 255;
    return out;
  });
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
          k * (0.0044 + 0.0066 * BOD_g(x, 0.03) * BOD_st(-0.075, -0.105, e)) +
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
      ea = [],
      out = [];
    for (let j = 0; j < idx.length; j++) {
      let q = map.get(idx[j]);
      if (q === undefined) {
        q = out.length / 3;
        map.set(idx[j], q);
        out.push(pos[idx[j] * 3], pos[idx[j] * 3 + 1], pos[idx[j] * 3 + 2]);
        ea.push(Math.round(255 * 0.75 * BOD_st(0.1, 0.8, w[idx[j] * 5 + 3])));
      }
      idx[j] = q;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.ea = new Uint8Array(ea);
    return g;
  });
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
const BOD_LIDS = (a, k) =>
  geo(`bod:lid${a},${k}`, () => {
    const g = BOD_LID().clone(),
      N = g.attributes.normal,
      v = new V3();
    for (let i = 0; i < N.count; i++) {
      v.fromBufferAttribute(N, i).multiplyScalar(1 - k);
      v.y += Math.sin(a) * k;
      v.z += Math.cos(a) * k;
      v.normalize();
      N.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  });
const BOD_BALL = () => geo('bod:ball', () => new THREE.SphereGeometry(1, 14, 10));
/* the eyes, on their own joint (they blink): a ball, the iris and pupil on its front, and two lids over it that
   meet at the corners, the way a real eye's shape comes about. add(geometry, colour, matrix, kind) */
function BOD_eyes(add, fem, SKIN, y0) {
  const K = fem ? BOD_HK.f : BOD_HK.m,
    r = BOD_EYE.r,
    base = new V3(),
    un = new THREE.Matrix4().makeScale(1 / K.x, 1 / K.y, 1 / K.z);
  BOD_headAt(Math.asin(BOD_EYE.x / 0.079), BOD_EY / (HS.y * K.y), fem, base);
  const z = base.z + 0.0042 - r;
  for (const s of [1, -1]) {
    const C = un.clone().multiply(TM(s * BOD_EYE.x, BOD_EY - y0 * K.y, z, 0, s * 0.1, s * 0.07));
    const E = (g, c, m, kind = BOD_KIND.eye) => add(g, c, C.clone().multiply(m), kind);
    E(BOD_BALL(), 0xffffff, TM(0, 0, 0, 0, 0, 0, [r * 1.16, r, r]), fem ? 3.2 : 3.1);
    const R = r * 1.075,
      sc = [R * 1.2, R, R],
      upA = fem ? 0.38 : 0.27,
      loA = 0.36;
    E(BOD_LIDS(-upA, 0.35), shadeHex(SKIN, 0.94), TM(0, 0, 0, -upA, 0, 0, sc), BOD_KIND.skin);
    E(BOD_LIDS(Math.PI + loA, 0.72), SKIN, TM(0, 0, 0, Math.PI + loA, 0, 0, sc), BOD_KIND.skin);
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
