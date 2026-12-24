/* Palmora's army vehicles in detail, drawn from photographs of the real things. First the main battle tank: a low
   welded hull between two tracks of jointed shoes, seven dished road wheels a side under hinged armour skirts, a
   wedge-cheeked turret with its sights, hatches, machine guns, smoke launchers and a rack of the crew's kit, and a
   smooth-bore gun in a thermal sleeve. The paint is a three-colour camouflage worked out on the metal itself, with
   the dust, the mud and the rain streaks that go with it. What it does (aiming, firing, crushing) is in tank.js */
'use strict';

/* ---- surfaces: how rough and how metallic; 1 more on the roughness marks camouflage paint ---- */
const ARM_K = {
  camo: [1.82, 0.03],
  paint: [0.8, 0.05],
  steel: [0.5, 0.75],
  worn: [0.36, 0.9],
  rubber: [0.94, 0],
  glass: [0.06, 0.2],
  canvas: [0.97, 0],
  black: [0.72, 0.1],
  wood: [0.85, 0],
};
const ARM_C = {
  od: 0x4c5537,
  od2: 0x434b30,
  od3: 0x566040,
  steel: 0x4a4b49,
  dark: 0x1b1c1b,
  black: 0x0c0d0d,
  rubber: 0x18191a,
  glass: 0x10212c,
  tan: 0x8a7a55,
  sage: 0x5f6648,
  net: 0x4a4a32,
  white: 0xd9d8cc,
};
/* low: [clean above this height, thick with dust below that]; run: [the path the track follows, its length], for the
   running gear, whose links go round the wheels and whose wheels turn (uTrav: how far, in metres) */
function ARM_mat(low, run) {
  const m = new THREE.MeshStandardMaterial({ map: VH_ATLAS, vertexColors: true, roughness: 1, metalness: 1 }),
    U = (m.userData.u = { uLow: { value: new THREE.Vector2(...low) } });
  if (run) Object.assign(U, { uTrav: { value: 0 }, uPath: { value: run[0] }, uLen: { value: run[1] } });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aS;\nvarying vec2 vS;\nvarying vec3 vArmP;\nvarying vec3 vArmN;' +
          (run
            ? '\nattribute vec4 aT;\nattribute vec2 aL;\nuniform float uTrav;\nuniform float uLen;\nuniform sampler2D uPath;\nvec3 armP;'
            : ''),
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n' +
          (run
            ? `if (aT.w > 0.5) {
  float a = uTrav / aT.z, c = cos(a), s = sin(a);
  vec2 d = vec2(position.y - aT.y, position.z - aT.x);
  armP = vec3(position.x, aT.y + d.x * c - d.y * s, aT.x + d.x * s + d.y * c);
  objectNormal = vec3(objectNormal.x, objectNormal.y * c - objectNormal.z * s, objectNormal.y * s + objectNormal.z * c);
} else {
  vec4 q = texture2D(uPath, vec2(fract((aT.x - uTrav) / uLen), 0.5));
  vec2 t = normalize(q.zw);
  armP = vec3(position.x, q.y - t.x * aT.y, q.x + t.y * aT.y);
  objectNormal = vec3(objectNormal.x, t.y * aL.x - t.x * aL.y, t.x * aL.x + t.y * aL.y);
}
`
            : '') +
          'vArmN = objectNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvS = aS;\n${run ? 'transformed = armP;\nvArmP = position;' : 'vArmP = position;'}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vS;
varying vec3 vArmP;
varying vec3 vArmN;
uniform vec2 uLow;
float armDust;
float armH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float armN(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(armH(i), armH(i + vec3(1, 0, 0)), f.x), mix(armH(i + vec3(0, 1, 0)), armH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(armH(i + vec3(0, 0, 1)), armH(i + vec3(1, 0, 1)), f.x), mix(armH(i + vec3(0, 1, 1)), armH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 p = vArmP, n = normalize(vArmN);
  float fine = armN(p * 9.0), mid = armN(p * 2.6 + 5.0), up = max(0.0, n.y);
  if (vS.x > 1.0) {
    // the camouflage: broad brown patches and thinner black ones over the green, their edges sprayed
    float a = armN(p * vec3(0.8, 0.95, 0.62) + 3.7) * 0.72 + armN(p * 1.9 + 9.1) * 0.28;
    float b = armN(p * vec3(0.95, 1.1, 0.7) + 21.3) * 0.75 + armN(p * 2.3 + 1.7) * 0.25;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.108, 0.066, 0.038), smoothstep(0.55, 0.575, a));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.018, 0.016), smoothstep(0.605, 0.63, b));
    // grit in the paint where the crew walks, rain streaks down the sides, faded and rubbed patches
    diffuseColor.rgb *= 1.0 - 0.22 * up * step(0.55, armH(floor(p * 70.0)));
    diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - up) * smoothstep(0.55, 0.9, armN(vec3(p.x * 11.0, p.y * 0.9, p.z * 11.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.135, 0.1), 0.22 * mid);
  }
  float lo = 1.0 - smoothstep(uLow.y, uLow.x, p.y);
  armDust = clamp(lo * (0.3 + 0.75 * mid) * (0.6 + 0.6 * fine) + up * 0.34 * mid * fine, 0.0, 0.86);
  if (vS.x < 0.1) armDust *= 0.3;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.152, 0.092) * (0.75 + 0.4 * fine), armDust);
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = min(1.0, (vS.x > 1.0 ? vS.x - 1.0 : vS.x) + armDust * 0.35);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = vS.y * (1.0 - armDust);\n#ifndef USE_ENVMAP\nmetalnessFactor *= 0.3;\n#endif',
      );
  };
  m.customProgramCacheKey = () => (run ? 'armRun' : 'arm');
  return m;
}
const ARM_HULL = ARM_mat([1.35, 0.2]),
  ARM_TOP = ARM_mat([-1, -2]);

/* ---- plate work ---- */
// a flat outline [[u, v], ...] with its corners cut off by c
function ARM_cut(pts, c) {
  if (!c) return pts;
  const n = pts.length,
    out = [];
  pts.forEach((p, i) => {
    for (const q of [pts[(i + n - 1) % n], pts[(i + 1) % n]]) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        k = Math.min(0.4, c / l);
      out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
    }
  });
  return out;
}
// the same outline drawn in by c all round
function ARM_in(pts, c) {
  const n = pts.length,
    A = pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * p[1], 0) > 0 ? 1 : -1,
    L = pts.map((p, i) => {
      const q = pts[(i + 1) % n],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [p, [(q[0] - p[0]) / l, (q[1] - p[1]) / l]];
    });
  return pts.map((p, i) => {
    const [, a] = L[(i + n - 1) % n],
      [, b] = L[i],
      m = [-(a[1] + b[1]) * A, (a[0] + b[0]) * A],
      d = Math.max(0.35, (m[0] * -a[1] + m[1] * a[0]) * A);
    return [p[0] + (m[0] / d) * c, p[1] + (m[1] / d) * c];
  });
}
const ARM_v = new V3();
// flat faces between outlines standing at different depths: rings of [x, y, z] points, closed at both ends
function ARM_rings(B, hex, R, m, open) {
  const n = R[0].length,
    W = m ? R.map((r) => r.map((p) => ARM_v.set(...p).applyMatrix4(m).toArray())) : R, // prettier-ignore
    mean = (P) => P.reduce((a, p) => a.map((q, k) => q + p[k] / P.length), [0, 0, 0]),
    d = (a, b) => a.map((q, k) => q - b[k]),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    mid = W.map(mean),
    S = [];
  // the sides all turn the same way round: outwards is the way that gives them a volume
  let vol = 0;
  for (let i = 0; i + 1 < W.length; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n,
        w = [W[i][j], W[i][k], W[i + 1][k], W[i + 1][j]],
        c = CAR_x(d(w[2], w[0]), d(w[3], w[1]));
      vol += dot(c, d(mean(w), mean([mid[i], mid[i + 1]])));
      S.push([w, c]);
    }
  const put = (w, c, s) => {
    if (Math.hypot(...c) < 1e-9) return;
    const u = CAR_unit(c).map((q) => q * s);
    CAR_quad(B, w, [u, u, u, u], hex);
  };
  for (const [w, c] of S) put(w, c, vol < 0 ? -1 : 1);
  // the ends: as few faces as will do where the outline is convex, else cut into triangles
  for (const e of open ? [W.length - 1] : [0, W.length - 1]) {
    const P = W[e],
      cr = P.map((p, j) => CAR_x(d(P[(j + 1) % n], p), d(P[(j + 2) % n], P[(j + 1) % n]))),
      o = d(mid[e], mid[e ? e - 1 : 1]);
    let N = [0, 0, 0];
    P.forEach((p, j) => (N = N.map((q, k) => q + CAR_x(d(p, mid[e]), d(P[(j + 1) % n], mid[e]))[k])));
    const s = dot(N, o) < 0 ? -1 : 1;
    if (cr.every((c) => dot(c, N) > -1e-9))
      for (let j = 1; j + 1 < n; j += 2) put([P[0], P[j], P[j + 1], P[Math.min(j + 2, n - 1)]], N, s);
    else {
      const ax = [0, 1, 2].sort((a, b) => Math.abs(N[a]) - Math.abs(N[b]));
      for (const f of THREE.ShapeUtils.triangulateShape(
        P.map((p) => new THREE.Vector2(p[ax[0]], p[ax[1]])),
        [],
      ))
        // prettier-ignore
        put([P[f[0]], P[f[1]], P[f[2]], P[f[2]]], N, s);
    }
  }
}
// a plate: an outline of [z, y] standing from x0 to x1, its edges bevelled by c
function ARM_plate(B, hex, pts, x0, x1, c = 0.012, m) {
  const e = BK_LV ? c : 0,
    O = ARM_cut(pts, e),
    I = e ? ARM_in(O, e) : O,
    at = (P, x) => P.map(([z, y]) => [x, y, z]),
    s = Math.sign(x1 - x0);
  ARM_rings(
    B,
    hex,
    e ? [at(I, x0), at(O, x0 + s * e), at(O, x1 - s * e), at(I, x1)] : [at(O, x0), at(O, x1)],
    m,
  );
}
const ARM_m = (x, y, z, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
// a bevelled box by its size and middle
const ARM_box = (B, hex, sx, sy, sz, x, y, z, rx, ry, rz, c) =>
  ARM_plate(B, hex, [[-sz / 2, -sy / 2], [sz / 2, -sy / 2], [sz / 2, sy / 2], [-sz / 2, sy / 2]], -sx / 2, sx / 2, c, ARM_m(x, y, z, rx, ry, rz)); // prettier-ignore
// a row of bolt heads from a to b, standing out along d
function ARM_bolts(B, hex, a, b, n, d, r = 0.016) {
  if (BK_LV < 2) return;
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 0.5;
    BK_turn(B, hex, [[0, r], [r * 0.8, r * 0.9], [r * 0.9, 0]], BK_ax(a.map((q, j) => q + (b[j] - q) * k), d), 6); // prettier-ignore
  }
}
// stencilled figures and marks: s of '0'..'9', '-' and '>', h tall, on the plane m (x along it, y up it)
const ARM_SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function ARM_num(B, hex, str, h, m) {
  const w = h * 0.5,
    t = h * 0.15,
    p = new THREE.Matrix4(),
    bar = (x, y, sx, sy, r) => {
      const g = new THREE.PlaneGeometry(sx, sy).applyMatrix4(p.makeRotationZ(r || 0).setPosition(x, y, 0)).applyMatrix4(m); // prettier-ignore
      VH_add(B, g, hex);
      g.dispose();
    };
  [...str].forEach((c, i) => {
    const x = (i - (str.length - 1) / 2) * h * 0.72;
    if (c === '-') return bar(x, 0, w * 0.6, t);
    if (c === '>') return (bar(x, h * 0.22, h * 0.72, t, -0.65), bar(x, -h * 0.22, h * 0.72, t, 0.65));
    for (const s of ARM_SEG[+c]) {
      const k = 'abcdefg'.indexOf(s),
        q = [[0, 1], [1, 0.5], [1, -0.5], [0, -1], [-1, -0.5], [-1, 0.5], [0, 0]][k]; // prettier-ignore
      if (k === 0 || k === 3 || k === 6) bar(x, q[1] * (h / 2 - t / 2), w - t * 1.5, t);
      else
        bar(
          x + (c === '1' ? 0 : q[0]) * (w / 2 - t / 2),
          q[1] * (h / 2),
          t,
          h / 2 - t * (c === '1' ? 0 : 0.7),
        );
    }
  });
}
// a steel cable with an eye at either end
function ARM_cable(B, pts) {
  CAR_as(B, ARM_K.steel);
  BK_pipe(B, 0x3b3c3b, pts, 0.017, { n: 7, sub: 4 });
  for (const p of [pts[0], pts[pts.length - 1]])
    VH_tor(B, 0x4a4b49, 0.05, 0.016, p[0], p[1], p[2], Math.PI / 2, 0);
}
// a kit bag or a pack: soft, tied round with two straps
function ARM_bag(B, hex, sx, sy, sz, x, y, z, ry = 0, rz = 0) {
  CAR_as(B, ARM_K.canvas);
  const f = BK_seg(14, 7, 10);
  const m = ARM_m(x, y, z, 0, ry, rz),
    g = new THREE.SphereGeometry(1, f, Math.round(f * 0.7)),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)].map((k) => Math.sign(k) * Math.abs(k) ** 0.55),
      a =
        1 +
        0.05 * Math.sin(q[0] * 5 + q[2] * 4 + x * 9) -
        0.07 * Math.exp(-((Math.abs(q[0]) - 0.5) ** 2) * 160);
    p.setXYZ(i, (q[0] * sx) / 2, (q[1] * sy * a) / 2, (q[2] * sz * a) / 2);
  }
  g.computeVertexNormals();
  g.applyMatrix4(m);
  VH_add(B, g, hex);
  g.dispose();
  if (BK_LV)
    for (const s of [-1, 1]) VH_box(B, 0x2f2f22, 0.03, sy * 0.96, sz * 0.97, x + s * sx * 0.25 * Math.cos(ry), y, z - s * sx * 0.25 * Math.sin(ry), 0, ry, rz); // prettier-ignore
}
function ARM_jerry(B, hex, x, y, z, ry = 0) {
  CAR_as(B, ARM_K.paint);
  const m = ARM_m(x, y, z, 0, ry, 0);
  ARM_plate(B, hex, [[-0.17, -0.23], [0.17, -0.23], [0.17, 0.16], [0.08, 0.23], [-0.17, 0.23]], -0.08, 0.08, 0.025, m); // prettier-ignore
  if (BK_LV < 1) return;
  for (const s of [-1, 1]) ARM_plate(B, shadeHex(hex, 0.85), [[-0.1, -0.15], [0.1, -0.15], [0.1, 0.1], [-0.1, 0.1]], s * 0.08, s * 0.086, 0.01, m); // prettier-ignore
  for (const k of [-0.05, 0, 0.05]) {
    const a = ARM_v.set(k, 0.27, -0.1).applyMatrix4(m).toArray(),
      b = ARM_v.set(k, 0.27, 0.05).applyMatrix4(m).toArray();
    BK_pipe(B, hex, [a, b], 0.009, { n: 5, sub: 1 });
  }
}
/* a machine gun in its cradle, pointing along +z from the receiver at the origin of m. big: the heavy one, with its
   ventilated barrel support, spade grips and ammunition box */
function ARM_mgun(B, big, x, y, z) {
  const k = big ? 1 : 0.72,
    p = (a, b, c) => [x + a * k, y + b * k, z + c * k];
  CAR_as(B, ARM_K.steel);
  ARM_box(B, 0x26282a, 0.085 * k, 0.12 * k, 0.5 * k, ...p(0, 0, -0.05), 0, 0, 0, 0.008);
  ARM_box(B, 0x2d2f31, 0.075 * k, 0.03 * k, 0.4 * k, ...p(0, 0.07, -0.04), 0, 0, 0, 0.008);
  BK_turn(B, 0x222426, [[0, 0.036 * k], [0.24 * k, 0.036 * k], [0.25 * k, 0.026 * k], [0.26 * k, 0.017 * k], [(big ? 1.05 : 0.7) * k, 0.0155 * k], [(big ? 1.06 : 0.71) * k, 0.024 * k], [(big ? 1.14 : 0.8) * k, 0.024 * k], [(big ? 1.14 : 0.8) * k, 0.009 * k], [(big ? 1.05 : 0.72) * k, 0.008 * k]], BK_ax(p(0, 0.01, 0.2), [0, 0, 1]), 12); // prettier-ignore
  if (BK_LV > 1)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * 6.283;
        BK_boss(B, 0x08090a, 0.009 * k, x + Math.cos(a) * 0.036 * k, x + Math.cos(a) * 0.0368 * k, y + 0.01 * k + Math.sin(a) * 0.036 * k, z + (0.235 + i * 0.05) * k, 6, 0.0002); // prettier-ignore
      }
  if (BK_LV) {
    for (const s of [-1, 1]) BK_pipe(B, 0x1b1c1d, [p(s * 0.035, 0.06, -0.34), p(s * 0.07, 0.03, -0.38), p(s * 0.07, -0.06, -0.38), p(s * 0.035, -0.05, -0.32)], 0.012 * k, { n: 6, sub: 3 }); // prettier-ignore
    BK_pipe(B, 0x5e6063, [p(-0.045, 0.02, -0.1), p(-0.1, 0.02, -0.1)], 0.008 * k, { n: 6, sub: 1 });
    VH_box(B, 0x1b1c1d, 0.012 * k, 0.05 * k, 0.012 * k, ...p(0, 0.105, 0.12));
  }
  // the cradle and pintle
  ARM_box(B, 0x3a3f2c, 0.13 * k, 0.05 * k, 0.24 * k, ...p(0, -0.085, 0.02), 0, 0, 0, 0.008);
  BK_turn(
    B,
    0x3a3f2c,
    [
      [-0.3 * k, 0.03 * k],
      [-0.05 * k, 0.026 * k],
    ],
    BK_ax(p(0, -0.05, 0.02), [0, 1, 0]),
    10,
  );
  CAR_as(B, ARM_K.paint);
  ARM_box(B, ARM_C.od2, 0.11 * k, 0.19 * k, 0.3 * k, ...p(0.12, -0.03, 0.0), 0, 0, 0, 0.012);
  CAR_as(B, ARM_K.worn);
  if (BK_LV) for (let i = 0; i < 5; i++) VH_cyl(B, 0x9a7a35, 0.008 * k, 0.008 * k, 0.09 * k, ...p(0.075 - i * 0.012, 0.075 - Math.abs(i - 2) * 0.004, 0.0), Math.PI / 2, 0, 0, 5); // prettier-ignore
}

/* ---- the running gear: one shape a side, its shoes on their path and its wheels ---- */
const ARM_WHEELS = [...Array(7)].map((_, k) => [-2.62 + (5.32 * k) / 6, 0.46, 0.385]);
let ARM_path = null;
function ARM_track() {
  if (ARM_path) return ARM_path;
  const D = Math.PI / 180,
    P = [],
    arc = (cz, cy, R, a0, a1, n) => {
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        P.push([cz + Math.cos(a) * R, cy + Math.sin(a) * R]);
      }
    };
  for (let i = 0; i <= 24; i++) P.push([-2.62 + (5.32 * i) / 24, 0.05]);
  arc(3.25, 0.66, 0.36, -66 * D, 92 * D, 18);
  // back along the top, hanging a little between the return rollers
  for (let i = 1; i < 48; i++) P.push([3.25 - (6.55 * i) / 48, 1.02 - 0.028 * Math.abs(Math.sin((i / 48) * Math.PI * 4))]); // prettier-ignore
  arc(-3.3, 0.68, 0.34, 90 * D, 246 * D, 18);
  P.push(P[0]);
  const S = [0];
  for (let i = 1; i < P.length; i++)
    S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const len = S[S.length - 1],
    raw = (s) => {
      s = ((s % len) + len) % len;
      let i = 1;
      while (S[i] < s) i++;
      const k = (s - S[i - 1]) / (S[i] - S[i - 1]);
      return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k];
    },
    at = (s) => {
      const p = raw(s),
        a = raw(s - 0.05),
        b = raw(s + 0.05),
        t = CAR_unit([b[0] - a[0], b[1] - a[1], 0]);
      return [p[0], p[1], t[0], t[1]];
    },
    N = 512,
    data = new Uint16Array(N * 4);
  for (let i = 0; i < N; i++) at(((i + 0.5) / N) * len).forEach((q, k) => (data[i * 4 + k] = THREE.DataUtils.toHalfFloat(q))); // prettier-ignore
  const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return (ARM_path = { len, at, tex });
}
function ARM_run(xc, q) {
  const W = ARM_track(),
    out = Math.sign(xc),
    R = { pos: [], nor: [], uv: [], col: [], s: [], t: [], l: [] },
    n = q ? 78 : 40,
    pitch = W.len / n;
  // one shoe: x across the track, y out from it, z back along it
  const K = CAR_kit(),
    as = (k) => CAR_as(K, ARM_K[k]);
  as('steel');
  if (!q) VH_box(K, 0x353634, 0.62, 0.07, pitch * 0.8, 0, 0.005, 0);
  else {
    VH_box(K, 0x3d3e3b, 0.56, 0.038, pitch * 0.88, 0, 0, 0);
    for (const s of [-1, 1]) VH_box(K, 0x55574f, 0.045, 0.06, 0.135, s * 0.29, 0.004, pitch / 2); // the end connectors
    ARM_plate(
      K,
      0x4a4c46,
      [
        [-0.03, -0.02],
        [0.03, -0.02],
        [0.014, -0.115],
        [-0.014, -0.115],
      ],
      -0.028,
      0.028,
      0,
    ); // the guide horn
    as('rubber');
    for (const s of [-1, 1]) {
      const a = pitch * 0.4,
        b = pitch * 0.33,
        o = (x0, x1, y, e) => [[s * x0, y, -e], [s * x1, y, -e], [s * x1, y, e], [s * x0, y, e]]; // prettier-ignore
      ARM_rings(K, 0x1d1d1c, [o(0.022, 0.262, 0.018, a), o(0.034, 0.25, 0.05, b)], null, true);
    }
  }
  CAR_as(K, K.k);
  const link = K.pos.length / 3;
  for (let i = 0; i < n; i++)
    for (let v = 0; v < link; v++) {
      const [x, o, b] = [K.pos[v * 3], K.pos[v * 3 + 1], -K.pos[v * 3 + 2]],
        [nx, no, nb] = [K.nor[v * 3], K.nor[v * 3 + 1], -K.nor[v * 3 + 2]],
        s = i * pitch + b,
        [pz, py, tz, ty] = W.at(s);
      R.pos.push(xc + x, py - tz * o, pz + ty * o);
      R.nor.push(nx, ty * nb - tz * no, tz * nb + ty * no);
      R.t.push(s, o, 1, 0);
      R.l.push(nb, no);
      R.uv.push(K.uv[v * 2], K.uv[v * 2 + 1]);
      R.col.push(K.col[v * 3], K.col[v * 3 + 1], K.col[v * 3 + 2]);
      R.s.push(K.s[v * 2], K.s[v * 2 + 1]);
    }
  // a wheel, built at the origin and set down at each axle
  const put = (B, z, y, rad) => {
    CAR_as(B, B.k);
    for (let v = 0; v < B.pos.length / 3; v++) {
      R.pos.push(xc + B.pos[v * 3], y + B.pos[v * 3 + 1], z + B.pos[v * 3 + 2]);
      R.nor.push(B.nor[v * 3], B.nor[v * 3 + 1], B.nor[v * 3 + 2]);
      R.t.push(z, y, rad, 1);
      R.l.push(0, 0);
      R.uv.push(B.uv[v * 2], B.uv[v * 2 + 1]);
      R.col.push(B.col[v * 3], B.col[v * 3 + 1], B.col[v * 3 + 2]);
      R.s.push(B.s[v * 2], B.s[v * 2 + 1]);
    }
  };
  const seg = q > 1 ? 30 : q ? 20 : 12,
    OD = ARM_C.od,
    disc = (B, r, full) => {
      // the outer disc of a pair, dished in to a domed hub with its ring of nuts; the inner one is plain
      const A = BK_ax([out * 0.17, 0, 0], [out, 0, 0]);
      CAR_as(B, ARM_K.rubber);
      BK_turn(B, ARM_C.rubber, [[-0.075, r * 0.85], [-0.075, r * 0.97], [-0.062, r], [0.05, r], [0.062, r * 0.97], [0.062, r * 0.86]], A, seg); // prettier-ignore
      CAR_as(B, ARM_K.paint);
      BK_turn(B, OD, [[0.064, r * 0.86], [0.056, r * 0.8], [0.02, r * 0.74], [-0.03, r * 0.42], [-0.028, r * 0.36], [0.03, r * 0.32], [0.05, r * 0.26], [0.06, r * 0.14], [0.062, 0]], A, seg); // prettier-ignore
      if (full && q) {
        CAR_as(B, ARM_K.steel);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * 6.283;
          BK_boss(
            B,
            0x55574f,
            0.017,
            out * 0.14,
            out * 0.165,
            Math.cos(a) * r * 0.5,
            Math.sin(a) * r * 0.5,
            6,
            0.004,
          );
        }
        BK_boss(B, 0x3a3b39, 0.028, out * 0.23, out * 0.238, 0, 0, 8, 0.003);
      }
      CAR_as(B, ARM_K.rubber);
      BK_turn(B, ARM_C.rubber, [[-0.06, 0], [-0.06, r], [0.055, r], [0.055, r * 0.5]], BK_ax([-out * 0.17, 0, 0], [out, 0, 0]), q ? 18 : 10); // prettier-ignore
    };
  const RW = CAR_kit();
  disc(RW, 0.385, true);
  for (const [z, y, r] of ARM_WHEELS) put(RW, z, y, r);
  const ID = CAR_kit();
  disc(ID, 0.315, true);
  put(ID, 3.25, 0.66, 0.335);
  // the sprocket: two toothed rings bolted to its drum
  const SP = CAR_kit();
  CAR_as(SP, ARM_K.paint);
  BK_turn(SP, OD, [[-0.26, 0.2], [0.2, 0.2], [0.21, 0.265], [0.26, 0.265], [0.262, 0.2], [0.23, 0.16], [0.27, 0.13], [0.3, 0.1], [0.3, 0]], BK_ax([0, 0, 0], [out, 0, 0]), seg); // prettier-ignore
  CAR_as(SP, ARM_K.worn);
  for (const x of q ? [-0.25, 0.235] : [0.235]) {
    if (x < 0) BK_turn(SP, 0x5a5b57, [[-0.02, 0.18], [-0.02, 0.27], [0.02, 0.27], [0.02, 0.18]], BK_ax([out * x, 0, 0], [out, 0, 0]), seg); // prettier-ignore
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283;
      ARM_plate(SP, 0x6a6b66, [[-0.05, 0.25], [0.05, 0.25], [0.022, 0.345], [-0.022, 0.345]], out * x - 0.02, out * x + 0.02, q ? 0.006 : 0, new THREE.Matrix4().makeRotationX(a)); // prettier-ignore
    }
  }
  if (q > 1) {
    CAR_as(SP, ARM_K.steel);
    for (let i = 0; i < 11; i++) {
      const a = ((i + 0.5) / 11) * 6.283;
      BK_boss(
        SP,
        0x55574f,
        0.016,
        out * 0.255,
        out * 0.275,
        Math.cos(a) * 0.232,
        Math.sin(a) * 0.232,
        6,
        0.003,
      );
    }
  }
  put(SP, -3.3, 0.68, 0.34);
  const g = new THREE.BufferGeometry();
  for (const [k, a, z] of [
    ['position', R.pos, 3],
    ['normal', R.nor, 3],
    ['uv', R.uv, 2],
    ['color', R.col, 3],
    ['aS', R.s, 2],
    ['aT', R.t, 4],
    ['aL', R.l, 2],
  ])
    g.setAttribute(k, new THREE.Float32BufferAttribute(a, z));
  g.computeBoundingSphere();
  return g;
}

/* ---- the hull ---- */
function ARM_tankHull(q) {
  const B = CAR_kit(),
    as = (k) => CAR_as(B, ARM_K[k]),
    C = ARM_C,
    PI = Math.PI;
  as('camo');
  // the tub between the tracks, the body over them, its long shallow glacis
  ARM_plate(B, C.od2, [[-3.5, 0.52], [2.75, 0.46], [3.62, 1.16], [-3.62, 1.16]], -1.02, 1.02, 0.02); // prettier-ignore
  ARM_plate(B, C.od, [[-3.66, 1.12], [3.5, 1.12], [3.62, 1.2], [1.98, 1.73], [-3.42, 1.76], [-3.66, 1.62]], -1.74, 1.74, 0.022); // prettier-ignore
  CAR_both(B, () => {
    // the skirts: seven armoured plates hung on hinges, the front ones thicker, the last cut up round the sprocket
    for (let i = 0; i < 7; i++) {
      const z1 = 3.3 - i * 0.965,
        z0 = z1 - 0.95,
        th = i < 3 ? 0.075 : 0.045,
        low = i === 6 ? [[z0, 1.12], [z0 + 0.3, 0.72], [z1, 0.7]] : i === 0 ? [[z0, 0.7], [z1 - 0.34, 0.7], [z1, 0.98]] : [[z0, 0.7], [z1, 0.7]]; // prettier-ignore
      as('camo');
      ARM_plate(B, i % 2 ? C.od : C.od3, [...low, [z1, i ? 1.6 : 1.27], [i ? z0 : z0, i ? 1.6 : 1.57]], 1.755, 1.755 + th, 0.012); // prettier-ignore
      if (!q) continue;
      // its hinges and pins, a lifting step cut near the bottom
      as('paint');
      if (i)
        for (const z of [z0 + 0.2, z1 - 0.2]) {
          ARM_box(B, C.od2, 0.05, 0.07, 0.16, 1.78 + th, 1.545, z, 0, 0, 0, 0.008);
          as('steel');
          VH_cyl(B, C.steel, 0.014, 0.014, 0.19, 1.8 + th, 1.575, z, PI / 2, 0, 0, 7);
          as('paint');
        }
      ARM_bolts(B, C.steel, [1.757 + th, 1.42, z0 + 0.09], [1.757 + th, 1.42, z1 - 0.09], 5, [1, 0, 0]);
      if (i && i < 6) {
        as('black');
        ARM_box(B, C.black, 0.012, 0.05, 0.2, 1.756 + th, 0.82, (z0 + z1) / 2, 0, 0, 0, 0.004);
      }
    }
    // front mudguards over the idlers with rubber flaps, a flap behind the sprocket
    as('camo');
    ARM_plate(B, C.od, [[3.28, 1.13], [3.58, 1.13], [3.74, 1.02], [3.74, 1.05], [3.6, 1.2], [3.28, 1.29]], 1.06, 1.8, 0.008); // prettier-ignore
    as('rubber');
    ARM_plate(
      B,
      C.rubber,
      [
        [3.72, 0.62],
        [3.745, 0.62],
        [3.75, 1.04],
        [3.725, 1.04],
      ],
      1.08,
      1.79,
      0.006,
    );
    ARM_plate(
      B,
      C.rubber,
      [
        [-3.7, 0.55],
        [-3.675, 0.55],
        [-3.66, 1.13],
        [-3.685, 1.13],
      ],
      1.08,
      1.76,
      0.006,
    );
    // the lamps in their hooped guard, the horn beside them
    as('paint');
    ARM_box(B, C.od2, 0.42, 0.05, 0.16, 1.33, 1.455, 2.98, 0.32, 0, 0, 0.01);
    BK_turn(B, C.od2, [[-0.14, 0.05], [-0.1, 0.085], [0, 0.098], [0.02, 0.098], [0.02, 0.082]], BK_ax([1.43, 1.55, 3.02], [0, 0, 1]), 18); // prettier-ignore
    BK_turn(B, C.od2, [[-0.09, 0.03], [-0.06, 0.05], [0.02, 0.055], [0.02, 0.045]], BK_ax([1.25, 1.53, 3.02], [0, 0, 1]), 14); // prettier-ignore
    as('glass');
    BK_turn(B, 0xd9dccf, [[0, 0.082], [0.012, 0.07], [0.018, 0]], BK_ax([1.43, 1.55, 3.036], [0, 0, 1]), 18); // prettier-ignore
    BK_turn(B, 0xc06a14, [[0, 0.045], [0.008, 0.036], [0.012, 0]], BK_ax([1.25, 1.53, 3.036], [0, 0, 1]), 12); // prettier-ignore
    as('paint');
    if (q) {
      BK_pipe(B, C.od2, [[1.13, 1.42, 3.05], [1.13, 1.6, 3.12], [1.2, 1.68, 3.12], [1.48, 1.68, 3.12], [1.56, 1.6, 3.12], [1.56, 1.42, 3.05]], 0.0125, { n: 7, sub: 3 }); // prettier-ignore
      BK_pipe(
        B,
        C.od2,
        [
          [1.34, 1.42, 3.06],
          [1.34, 1.68, 3.12],
        ],
        0.0115,
        { n: 7, sub: 2 },
      );
      // a fuel filler's armoured cap, tie-down loops
      BK_turn(B, C.od2, [[0, 0.15], [0.03, 0.15], [0.045, 0.13], [0.046, 0]], BK_ax([1.42, 1.75, -1.0], [0, 1, 0]), 18); // prettier-ignore
      for (const z of [-3.1, -0.2, 1.3]) VH_tor(B, C.steel, 0.05, 0.012, 1.66, 1.77, z, 0, PI / 2);
    }
    // towing eyes with their shackles, front and back
    as('paint');
    for (const [z, y, s] of [
      [3.42, 0.9, 1],
      [-3.62, 0.86, -1],
    ]) {
      ARM_plate(B, C.od2, [[z - 0.12, y - 0.14], [z + 0.1 * s, y - 0.14], [z + 0.2 * s, y], [z + 0.1 * s, y + 0.12], [z - 0.12, y + 0.12]].sort((a, b) => 0), 0.6, 0.67, 0.012); // prettier-ignore
      if (!q) continue;
      as('worn');
      BK_pipe(B, 0x6a6b66, [[0.56, y, z + 0.13 * s], [0.56, y - 0.12, z + 0.22 * s], [0.635, y - 0.2, z + 0.26 * s], [0.71, y - 0.12, z + 0.22 * s], [0.71, y, z + 0.13 * s]], 0.024, { n: 8, sub: 4 }); // prettier-ignore
      VH_cyl(B, 0x55574f, 0.028, 0.028, 0.22, 0.635, y, z + 0.13 * s, 0, 0, PI / 2, 8);
      as('paint');
    }
    // the tail lamps in their boxes
    as('black');
    ARM_box(B, 0x1d1f1e, 0.3, 0.17, 0.08, 1.4, 1.5, -3.69, 0, 0, 0, 0.012);
  });
  // on the glacis: the driver's hatch and his three periscopes, a rail that keeps the rain off them
  as('camo');
  const gl = 0.313; // (the glacis's slope)
  ARM_plate(B, C.od3, [[-0.34, 0], [0.3, 0], [0.26, 0.06], [-0.3, 0.07]], -0.42, 0.42, 0.014, ARM_m(0, 1.7, 2.02, gl)); // prettier-ignore
  for (const [x, ry] of [
    [-0.25, -0.3],
    [0, 0],
    [0.25, 0.3],
  ]) {
    as('paint');
    ARM_box(B, C.od2, 0.2, 0.1, 0.12, x, 1.69, 2.4 - Math.abs(x) * 0.25, gl * 0.6, ry, 0, 0.012);
    as('glass');
    ARM_box(B, C.glass, 0.155, 0.055, 0.012, x + Math.sin(ry) * 0.062, 1.695, 2.463 - Math.abs(x) * 0.25, 0, ry, 0, 0.004); // prettier-ignore
  }
  as('camo');
  ARM_box(B, C.od2, 2.1, 0.05, 0.025, 0, 1.53, 2.68, gl, 0, 0, 0.006);
  if (q) {
    // spare shoes bolted across the nose, a tow cable looped over the glacis
    as('steel');
    for (let i = 0; i < 5; i++) {
      const x = -0.62 + i * 0.31;
      ARM_box(B, 0x44453f, 0.28, 0.05, 0.15, x, 1.385, 3.13, gl, 0, 0, 0.008);
      ARM_box(B, 0x44453f, 0.28, 0.05, 0.15, x, 1.335, 3.29, gl, 0, 0, 0.008);
      as('rubber');
      ARM_box(B, 0x1d1d1c, 0.22, 0.03, 0.1, x, 1.423, 3.142, gl, 0, 0, 0.008);
      ARM_box(B, 0x1d1d1c, 0.22, 0.03, 0.1, x, 1.373, 3.302, gl, 0, 0, 0.008);
      as('steel');
    }
    ARM_cable(B, [[-1.62, 1.78, -2.4], [-1.63, 1.78, -0.8], [-1.6, 1.775, 0.8], [-1.5, 1.74, 1.9], [-1.0, 1.6, 2.45]]); // prettier-ignore
    ARM_cable(B, [
      [1.62, 1.79, -2.4],
      [1.62, 1.79, -0.9],
      [1.57, 1.785, 0.7],
      [1.58, 1.75, 1.75],
    ]);
    // tools clamped to the deck: a shovel, a pick, a sledge and bolt cutters
    as('wood');
    BK_pipe(
      B,
      0x7a5a34,
      [
        [-1.36, 1.79, -1.9],
        [-1.36, 1.79, -0.9],
      ],
      0.018,
      { n: 8, sub: 1 },
    );
    BK_pipe(
      B,
      0x7a5a34,
      [
        [-1.24, 1.79, -1.95],
        [-1.24, 1.79, -1.05],
      ],
      0.019,
      { n: 8, sub: 1 },
    );
    as('steel');
    BK_form(B, 0x3a3d33, [[-0.62, 0.05, 1.8, 1.785, -1.36], [-0.7, 0.11, 1.812, 1.79, -1.36], [-0.86, 0.11, 1.812, 1.79, -1.36], [-0.92, 0.03, 1.805, 1.79, -1.36]], 3, { n: 12, sub: 2 }); // prettier-ignore
    ARM_box(B, 0x3a3d33, 0.17, 0.075, 0.075, -1.24, 1.8, -1.02, 0, 0, 0, 0.012);
    as('black');
    for (const z of [-1.75, -1.15]) ARM_box(B, 0x20221c, 0.3, 0.05, 0.04, -1.3, 1.785, z, 0, 0, 0, 0.006);
    // a fire extinguisher and a wooden block
    as('gloss' in ARM_K ? 'gloss' : 'paint');
    BK_turn(B, 0x8c1c18, [[0, 0], [0.01, 0.05], [0.04, 0.07], [0.36, 0.07], [0.4, 0.045], [0.45, 0.02], [0.46, 0]], BK_ax([1.4, 1.835, -2.35], [0, 0, 1]), 14); // prettier-ignore
    as('wood');
    ARM_box(B, 0x6f5432, 0.24, 0.16, 0.6, -1.42, 1.84, -2.75, 0, 0, 0, 0.012);
  }
  // the engine deck: two big louvred grilles, the filler caps, handles; the slatted exhaust across the back
  as('camo');
  ARM_plate(
    B,
    C.od,
    [
      [-3.4, 1.74],
      [-1.72, 1.74],
      [-1.76, 1.795],
      [-3.36, 1.795],
    ],
    -1.16,
    1.16,
    0.012,
  );
  as('black');
  for (const s of [-1, 1]) VH_box(B, C.black, 0.96, 0.012, 1.3, s * 0.56, 1.795, -2.62);
  as('paint');
  const ns = q > 1 ? 15 : q ? 10 : 6;
  for (const s of [-1, 1]) {
    for (let i = 0; i < ns; i++) VH_box(B, C.od2, 0.96, 0.05, 0.014, s * 0.56, 1.812, -3.24 + (1.26 * i) / (ns - 1), 0.75); // prettier-ignore
    for (const x of [0.07, 0.56, 1.05]) VH_box(B, C.od2, 0.03, 0.045, 1.33, s * x, 1.82, -2.62);
    for (const z of [-3.27, -1.97]) VH_box(B, C.od2, 1.0, 0.045, 0.03, s * 0.56, 1.82, z);
  }
  as('camo');
  ARM_plate(
    B,
    C.od2,
    [
      [-3.72, 1.2],
      [-3.64, 1.2],
      [-3.64, 1.66],
      [-3.7, 1.66],
    ],
    -1.18,
    1.18,
    0.012,
  );
  as('black');
  VH_box(B, C.black, 1.9, 0.32, 0.012, 0, 1.43, -3.722, -0.04);
  as('steel');
  for (let i = 0; i < (q ? 8 : 4); i++)
    VH_box(B, 0x34332f, 1.9, 0.014, 0.06, 0, 1.295 + i * (q ? 0.038 : 0.08), -3.735, 0.5);
  for (const x of [-0.96, -0.32, 0.32, 0.96]) VH_box(B, 0x34332f, 0.03, 0.34, 0.06, x, 1.43, -3.735);
  if (q) {
    // the infantry's telephone, the towing pintle
    as('paint');
    ARM_box(B, C.od3, 0.24, 0.3, 0.14, -1.05, 1.02, -3.66, 0, 0, 0, 0.014);
    as('worn');
    BK_pipe(B, 0x55574f, [[-0.05, 0.82, -3.66], [-0.05, 0.8, -3.8], [0, 0.78, -3.84], [0.05, 0.8, -3.8], [0.05, 0.82, -3.66]], 0.025, { n: 8, sub: 4 }); // prettier-ignore
  }
  // its marks: the number on the glacis and the back, a chevron on the skirts, the plate
  as('paint');
  ARM_num(B, C.white, '214', 0.17, ARM_m(0.78, 1.585, 2.48, gl - PI / 2 + 0.0, 0, 0));
  ARM_num(B, C.white, '214', 0.12, ARM_m(0.3, 0.98, -3.603, -0.185, PI, 0, 0));
  for (const s of [-1, 1]) ARM_num(B, C.white, '>', 0.34, ARM_m(s * 1.8315, 1.16, 0.85, 0, s * PI * 0.5, s > 0 ? PI : 0)); // prettier-ignore
  return CAR_bake(B);
}

/* ---- the turret, in its own frame on the ring; the commander is on the right (-x) ---- */
function ARM_tankTurret(q) {
  const B = CAR_kit(),
    as = (k) => CAR_as(B, ARM_K[k]),
    C = ARM_C,
    PI = Math.PI,
    // an outline from its left half [x, z], front to back
    loop = (h) => [...h, ...h.map(([x, z]) => [-x, z]).reverse()],
    e = q ? 0.03 : 0,
    lay = (P, y) => P.map(([x, z]) => [x, y, z]),
    // corners cut the same way on every outline, so the faces between them stay flat
    top = loop([[0.5, 1.5], [1.24, 0.72], [1.34, -0.35], [1.24, -2.3]]), // prettier-ignore
    bot = loop([[0.54, 2.04], [1.58, 1.12], [1.66, -0.3], [1.5, -2.42]]), // prettier-ignore
    foot = loop([[0.52, 1.9], [1.44, 1.0], [1.5, -0.3], [1.34, -2.3]]); // prettier-ignore
  as('steel');
  BK_turn(B, C.steel, [[-0.05, 1.2], [0.06, 1.2]], BK_ax([0, 0, 0], [0, 1, 0]), q ? 36 : 16); // prettier-ignore
  as('camo');
  const R = [lay(foot, 0.03), lay(bot, 0.13), lay(bot, 0.17), lay(top, 0.675)];
  if (e) R.push(lay(ARM_in(top, 0.035), 0.7));
  ARM_rings(B, C.od, R);
  // weld beads along the cheeks' edges, lifting eyes on the corners
  if (q) {
    CAR_both(B, () => {
      as('camo');
      for (const [a, b] of [
        [[0.54, 0.17, 2.04], [0.5, 0.675, 1.5]],
        [[1.58, 0.17, 1.12], [1.24, 0.675, 0.72]],
        [[1.66, 0.17, -0.3], [1.34, 0.675, -0.35]],
      ]) BK_pipe(B, C.od2, [a, b], 0.011, { n: 5, sub: 1 }); // prettier-ignore
      as('paint');
      for (const [x, z, r] of [
        [0.98, 0.72, 0.6],
        [1.13, -2.1, 0],
      ])
        BK_pipe(B, C.od2, [[x - 0.06, 0.69, z], [x - 0.05, 0.77, z], [x + 0.05, 0.77, z + r * 0.02], [x + 0.06, 0.69, z]], 0.017, { n: 7, sub: 3 }); // prettier-ignore
    });
  }
  CAR_both(B, () => {
    // the long bins down the sides, their lids, straps and latches
    as('camo');
    ARM_plate(B, C.od3, [[-2.28, 0.17], [-0.5, 0.17], [-0.42, 0.6], [-2.28, 0.6]], 1.36, 1.76, 0.016); // prettier-ignore
    ARM_plate(B, C.od, [[-2.3, 0.6], [-0.4, 0.6], [-0.4, 0.635], [-2.3, 0.635]], 1.34, 1.785, 0.01); // prettier-ignore
    if (q) {
      as('paint');
      for (const z of [-0.85, -1.4, -1.95]) {
        ARM_box(B, C.od2, 0.02, 0.38, 0.05, 1.765, 0.39, z, 0, 0, 0, 0.005);
        as('steel');
        ARM_box(B, C.steel, 0.025, 0.09, 0.055, 1.775, 0.57, z, 0, 0, 0, 0.008);
        as('paint');
      }
      // a rail to tie things to
      BK_pipe(B, C.od2, [[1.79, 0.25, -0.55], [1.83, 0.25, -0.6], [1.83, 0.25, -2.2], [1.79, 0.25, -2.25]], 0.011, { n: 6, sub: 2 }); // prettier-ignore
    }
    // smoke launchers: two rows of three tubes on a bracket
    as('paint');
    ARM_box(B, C.od2, 0.16, 0.3, 0.2, 1.57, 0.42, 0.28, 0, 0.35, 0, 0.012);
    for (let i = 0; i < 6; i++) {
      const c = i % 3,
        w = i > 2 ? 1 : 0,
        d = CAR_unit([0.5 + c * 0.22, 0.42, 0.95]),
        p = [1.56 + c * 0.075, 0.36 + w * 0.12, 0.42 - c * 0.085];
      BK_turn(B, C.od2, [[-0.1, 0.03], [-0.08, 0.043], [0.13, 0.043], [0.13, 0.034], [0.03, 0.033], [0.03, 0]], BK_ax(p, d), 12); // prettier-ignore
      as('black');
      BK_turn(B, 0x2b2c26, [[0, 0.034], [0.004, 0]], BK_ax(p.map((k, j) => k + d[j] * 0.105), d), 10); // prettier-ignore
      as('paint');
    }
    // the radio aerials on their springs at the back corners
    as('black');
    BK_turn(B, C.dark, [[0, 0.05], [0.04, 0.05], [0.06, 0.03], [0.16, 0.022], [0.2, 0.012]], BK_ax([1.1, 0.69, -2.12], [0, 1, 0]), 10); // prettier-ignore
    BK_pipe(B, 0x1d1e1b, [[1.1, 0.88, -2.12], [1.11, 1.8, -2.2], [1.14, 2.9, -2.42]], [0.009, 0.0065, 0.004], { n: 5, sub: 4 }); // prettier-ignore
  });
  // on the roof: the gunner's sight in its armoured box, doors open either side of the glass
  as('camo');
  ARM_plate(B, C.od, [[0.55, 0.68], [1.22, 0.62], [1.26, 0.98], [1.16, 1.03], [0.62, 1.03], [0.55, 0.95]], -0.92, -0.4, 0.016); // prettier-ignore
  as('glass');
  ARM_box(B, C.glass, 0.21, 0.2, 0.012, -0.78, 0.85, 1.247, 0.1, 0, 0, 0.004);
  ARM_box(B, 0x1d1210, 0.15, 0.15, 0.012, -0.52, 0.86, 1.25, 0.1, 0, 0, 0.004);
  as('paint');
  for (const x of [-0.95, -0.37])
    ARM_box(B, C.od2, 0.02, 0.26, 0.17, x, 0.85, 1.33, 0, x < -0.5 ? -0.3 : 0.3, 0, 0.005);
  // the commander's panoramic sight: a turning head on a drum
  BK_turn(B, C.od2, [[0, 0.19], [0.06, 0.19], [0.08, 0.15], [0.17, 0.15], [0.18, 0.165], [0.4, 0.165], [0.44, 0.14], [0.455, 0]], BK_ax([0.42, 0.69, 0.55], [0, 1, 0]), 22); // prettier-ignore
  as('glass');
  ARM_box(B, C.glass, 0.18, 0.16, 0.03, 0.42, 0.98, 0.705, 0, 0, 0, 0.006);
  // the loader's hatch on its ring, his machine gun on the rail round it
  as('camo');
  BK_turn(B, C.od2, [[0, 0.42], [0.05, 0.42], [0.07, 0.38], [0.075, 0.36], [0.1, 0.34], [0.115, 0.2], [0.12, 0]], BK_ax([0.7, 0.69, -0.5], [0, 1, 0]), q ? 28 : 14); // prettier-ignore
  as('paint');
  if (q) {
    ARM_box(B, C.od2, 0.2, 0.06, 0.09, 0.7, 0.8, -0.93, 0, 0, 0, 0.01);
    ARM_box(B, C.od2, 0.16, 0.09, 0.1, 0.58, 0.83, -0.32, 0, 0.3, 0, 0.012);
    as('glass');
    ARM_box(B, C.glass, 0.12, 0.05, 0.01, 0.595, 0.84, -0.266, 0, 0.3, 0, 0.003);
  }
  ARM_mgun(B, false, 0.82, 1.02, 0.02);
  // the commander's cupola: its vision blocks in a ring, the hatch standing open at its outer side
  const cx = -0.75,
    cz = -0.45;
  as('camo');
  BK_turn(B, C.od2, [[0, 0.52], [0.05, 0.52], [0.19, 0.46], [0.24, 0.44], [0.245, 0.37], [0.05, 0.35]], BK_ax([cx, 0.69, cz], [0, 1, 0]), q ? 30 : 14); // prettier-ignore
  as('black');
  BK_turn(B, 0x0a0a0a, [[0, 0.36], [0.01, 0]], BK_ax([cx, 0.6, cz], [0, 1, 0]), 16); // prettier-ignore
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2 + 0.39,
      s = Math.sin(a),
      c = Math.cos(a);
    as('paint');
    ARM_box(B, C.od3, 0.21, 0.12, 0.1, cx + s * 0.46, 0.83, cz + c * 0.46, 0, a, 0, 0.012);
    as('glass');
    ARM_box(B, C.glass, 0.16, 0.06, 0.012, cx + s * 0.513, 0.84, cz + c * 0.513, 0, a, 0, 0.003);
  }
  as('camo');
  BK_turn(B, C.od, [[-0.035, 0.38], [0.02, 0.38], [0.045, 0.34], [0.06, 0.2], [0.062, 0]], BK_ax([cx - 0.5, 1.27, cz], [-1, -0.12, 0]), q ? 26 : 12); // prettier-ignore
  as('canvas');
  BK_turn(B, 0x3b3a30, [[0, 0.3], [0.03, 0.28], [0.035, 0]], BK_ax([cx - 0.465, 1.275, cz], [1, 0.12, 0]), 18); // prettier-ignore
  as('paint');
  if (q) ARM_box(B, C.od2, 0.06, 0.12, 0.14, cx - 0.47, 0.94, cz, 0, 0, 0, 0.01);
  ARM_mgun(B, true, cx + 0.02, 1.2, cz + 0.62);
  // blow-off panels over the ammunition at the back of the roof, each held by its ring of bolts
  as('camo');
  for (const s of [-1, 1]) {
    ARM_plate(
      B,
      C.od3,
      [
        [-2.12, 0.7],
        [-1.12, 0.7],
        [-1.12, 0.722],
        [-2.12, 0.722],
      ],
      s * 0.05,
      s * 0.98,
      0.01,
    );
    ARM_bolts(B, C.steel, [s * 0.1, 0.722, -2.07], [s * 0.93, 0.722, -2.07], 6, [0, 1, 0]);
    ARM_bolts(B, C.steel, [s * 0.1, 0.722, -1.17], [s * 0.93, 0.722, -1.17], 6, [0, 1, 0]);
    ARM_bolts(B, C.steel, [s * 0.93, 0.722, -1.9], [s * 0.93, 0.722, -1.34], 3, [0, 1, 0]);
  }
  // the wind sensor on its mast
  as('paint');
  BK_pipe(
    B,
    C.od2,
    [
      [0, 0.7, -2.2],
      [0, 1.26, -2.2],
    ],
    [0.018, 0.012],
    { n: 7, sub: 1 },
  );
  BK_turn(B, C.od2, [[0, 0.02], [0.02, 0.035], [0.07, 0.035], [0.09, 0.02], [0.1, 0]], BK_ax([0, 1.24, -2.2], [0, 1, 0]), 10); // prettier-ignore
  // the rack round the back: rails and mesh, and all that the crew keeps in it
  as('paint');
  for (const y of [0.16, 0.38, 0.62]) BK_pipe(B, C.od2, [[-1.3, y, -2.36], [-1.32, y, -2.98], [-1.26, y, -3.04], [1.26, y, -3.04], [1.32, y, -2.98], [1.3, y, -2.36]], 0.015, { n: 6, sub: q ? 2 : 1, straight: !q }); // prettier-ignore
  for (let i = 0; i <= (q ? 8 : 4); i++) BK_pipe(B, C.od2, [[-1.28 + (2.56 * i) / (q ? 8 : 4), 0.16, -3.04], [-1.28 + (2.56 * i) / (q ? 8 : 4), 0.62, -3.04]], 0.011, { n: 5, sub: 1 }); // prettier-ignore
  VH_box(B, C.dark, 2.56, 0.015, 0.66, 0, 0.155, -2.7);
  ARM_bag(B, C.sage, 0.8, 0.36, 0.42, -0.85, 0.36, -2.72, 0.06);
  ARM_bag(B, C.tan, 0.66, 0.32, 0.4, -0.1, 0.33, -2.74, -0.08);
  ARM_bag(B, 0x4a5138, 0.56, 0.3, 0.36, -0.52, 0.66, -2.7, 0.2, 0.05);
  ARM_jerry(B, 0x5b5f42, 0.5, 0.4, -2.7, PI / 2);
  ARM_jerry(B, C.tan, 0.7, 0.4, -2.7, PI / 2);
  as('paint');
  ARM_box(B, C.od2, 0.34, 0.28, 0.44, 1.05, 0.31, -2.7, 0, 0.05, 0, 0.014);
  if (q) {
    ARM_box(B, 0x59502f, 0.3, 0.2, 0.4, 1.05, 0.56, -2.7, 0, -0.1, 0, 0.014);
    // the camouflage net, rolled and lashed along the top
    as('canvas');
    BK_pipe(
      B,
      C.net,
      [
        [0.15, 0.7, -2.82],
        [0.6, 0.72, -2.84],
        [1.2, 0.79, -2.8],
      ],
      [0.1, 0.12, 0.1],
      { n: 12, sub: 4 },
    );
    // a spare road wheel slung on the left of the rack
    const A = BK_ax([1.39, 0.42, -2.7], [1, 0, 0]);
    as('rubber');
    BK_turn(B, C.rubber, [[-0.05, 0.3], [-0.05, 0.385], [0.05, 0.385], [0.06, 0.37], [0.06, 0.33]], A, q > 1 ? 28 : 16); // prettier-ignore
    as('paint');
    BK_turn(B, C.od, [[0.062, 0.33], [0.05, 0.31], [0.02, 0.285], [-0.03, 0.16], [0.01, 0.13], [0.012, 0.05]], A, q > 1 ? 28 : 16); // prettier-ignore
    // rails on the roof to climb by
    CAR_both(B, () => BK_pipe(B, C.od2, [[1.16, 0.69, -0.62], [1.16, 0.76, -0.66], [1.14, 0.76, -1.02], [1.14, 0.69, -1.06]], 0.011, { n: 6, sub: 3 })); // prettier-ignore
  }
  // the number on the bins
  as('paint');
  for (const s of [-1, 1])
    ARM_num(B, C.white, '214', 0.24, ARM_m(s * 1.7635, 0.4, -1.12, 0, (s * PI) / 2, 0));
  return CAR_bake(B);
}

/* ---- the gun, in its own frame on the trunnions: the shield, and the barrel that slides back when it fires ---- */
function ARM_tankShield(q) {
  const B = CAR_kit(),
    as = (k) => CAR_as(B, ARM_K[k]),
    C = ARM_C;
  as('camo');
  ARM_plate(B, C.od, [[-0.5, -0.27], [0.12, -0.27], [0.3, -0.16], [0.32, 0.14], [0.16, 0.26], [-0.62, 0.26]], -0.49, 0.49, 0.03); // prettier-ignore
  BK_turn(B, C.od2, [[0.2, 0.25], [0.36, 0.24], [0.42, 0.21], [0.43, 0.15]], BK_ax([0, 0, 0], [0, 0, 1]), q ? 26 : 12); // prettier-ignore
  // the machine gun beside it, the bolts round the shield
  as('steel');
  BK_turn(B, 0x26282a, [[0.24, 0.045], [0.34, 0.045], [0.35, 0.02], [0.52, 0.018], [0.52, 0.009], [0.45, 0.008]], BK_ax([0.3, 0.1, 0], [0, 0, 1]), 12); // prettier-ignore
  for (const x of [-0.42, 0.42])
    ARM_bolts(B, C.steel, [x, -0.13, 0.31], [x, 0.11, 0.323], 4, [0, 0, 1], 0.02);
  return CAR_bake(B);
}
function ARM_tankBarrel(q) {
  const B = CAR_kit(),
    as = (k) => CAR_as(B, ARM_K[k]),
    C = ARM_C,
    Z = BK_ax([0, 0, 0], [0, 0, 1]),
    n = q > 1 ? 28 : q ? 18 : 10;
  as('camo');
  // the thermal sleeve in its sections, the fume extractor half way, bare steel at the muzzle and the bore inside
  BK_turn(B, C.od, [[0.3, 0.155], [0.85, 0.142], [0.9, 0.118], [1.72, 0.112], [2.72, 0.107], [2.86, 0.112], [2.96, 0.15], [3.04, 0.165], [3.74, 0.165], [3.82, 0.15], [3.92, 0.108], [4.0, 0.1], [4.98, 0.095], [5.0, 0.088]], Z, n); // prettier-ignore
  as('steel');
  BK_turn(B, 0x2c2d2c, [[5.0, 0.088], [5.26, 0.086], [5.28, 0.082], [5.28, 0.063], [5.26, 0.06], [4.75, 0.06]], Z, n); // prettier-ignore
  BK_turn(
    B,
    0x050505,
    [
      [4.75, 0.061],
      [4.751, 0],
    ],
    Z,
    12,
  );
  as('paint');
  if (q) {
    for (const [z, r] of [[0.92, 0.121], [1.7, 0.116], [2.68, 0.111], [4.06, 0.104], [4.92, 0.099]]) BK_turn(B, C.od2, [[z, r - 0.004], [z + 0.004, r + 0.004], [z + 0.046, r + 0.004], [z + 0.05, r - 0.004]], Z, n); // prettier-ignore
    for (const z of [3.1, 3.7]) BK_turn(B, C.od2, [[z - 0.02, 0.166], [z - 0.016, 0.171], [z + 0.016, 0.171], [z + 0.02, 0.166]], Z, n); // prettier-ignore
  }
  // the muzzle's reference mirror
  ARM_box(B, C.od2, 0.07, 0.06, 0.13, 0, 0.115, 5.16, 0, 0, 0, 0.01);
  return CAR_bake(B);
}

const ARM_GEO = {};
// everything the tank is made of, near to (q 1 or 2) and far off
function ARM_tank() {
  const q = Math.max(1, BOD_Q()),
    key = 'tank' + q;
  if (ARM_GEO[key]) return ARM_GEO[key];
  const make = (k) => {
      BK_LV = k;
      return {
        hull: ARM_tankHull(k),
        turret: ARM_tankTurret(k),
        shield: ARM_tankShield(k),
        barrel: ARM_tankBarrel(k),
        run: [ARM_run(1.42, k), ARM_run(-1.42, k)],
      };
    },
    near = make(q),
    far = ARM_GEO.tankFar || (ARM_GEO.tankFar = make(0));
  // the lamps that light, and what they throw
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const s of [-1, 1]) {
    VH_cyl(HB, 0xffffff, 0.08, 0.08, 0.01, s * 1.43, 1.55, 3.056, Math.PI / 2, 0, 0, 14);
    VH_box(TB, 0xffffff, 0.11, 0.09, 0.02, s * 1.34, 1.5, -3.735);
    VH_box(TB, 0xffffff, 0.06, 0.09, 0.02, s * 1.47, 1.5, -3.735);
    VH_quad(GF, 1, 0.5, 0.42, s * 1.43, 1.55, 3.09, 'f');
    VH_quad(GR, 1, 0.6, 0.45, s * 1.4, 1.5, -3.76, 'b');
  }
  VH_quad(GF, 0.22, 5.2, 12, 0, 0.06, 2.9 + 6, 'u');
  BK_LV = 2;
  return (ARM_GEO[key] = {
    near,
    far,
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
  });
}

/* ---- the cargo truck: five tons on six driven wheels, a long bonnet between high wings, a steel cab, and a bed under
   canvas stretched over hoops and lashed down ---- */
const TRUCK_R = 0.56,
  TRUCK_AX = [2.3, -1.3, -2.7], // axles: the front one, then the rear pair
  TRUCK_TRACK = 1.0,
  TRUCK_CAB = { seat: { x: 0.5, y: 1.17, z: 1.05 }, hold: [1.56, 1.94, 1.35], wheelAt: [0.5, 1.94, 1.35], drv: new Map(), floor: 1.2, fire: 1.72 }; // prettier-ignore
const ARM_WHEEL = ARM_mat([1.2, -2.2]);
// a finished shape set into another where m says
function ARM_into(B, g, m) {
  CAR_as(B, B.k);
  const A = g.attributes,
    nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < A.position.count; i++) {
    B.pos.push(...ARM_v.fromBufferAttribute(A.position, i).applyMatrix4(m).toArray());
    B.nor.push(...ARM_v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize().toArray());
    B.uv.push(A.uv.getX(i), A.uv.getY(i));
    B.col.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i));
    B.s.push(A.aS.getX(i), A.aS.getY(i));
  }
}
// its wheel, facing +x: a tall cross-country tyre with staggered lugs on a dished steel disc
function ARM_truckWheel(q) {
  const B = CAR_kit(),
    as = (k) => CAR_as(B, ARM_K[k]),
    A = BK_ax([0, 0, 0]),
    n = q > 1 ? 32 : q ? 22 : 12,
    C = ARM_C;
  as('rubber');
  BK_turn(B, 0x17181a, [[-0.13, 0.3], [-0.17, 0.36], [-0.18, 0.45], [-0.165, 0.525], [-0.14, q ? 0.538 : 0.56], [0.14, q ? 0.538 : 0.56], [0.165, 0.525], [0.18, 0.45], [0.17, 0.36], [0.13, 0.3]], A, n); // prettier-ignore
  if (q)
    for (const s of [-1, 1])
      for (let i = 0; i < 18; i++) {
        const a = ((i + (s > 0 ? 0.5 : 0)) / 18) * Math.PI * 2;
        VH_box(
          B,
          0x1c1d1e,
          0.155,
          0.05,
          0.082,
          s * 0.083,
          Math.cos(a) * 0.536,
          Math.sin(a) * 0.536,
          a,
          s * 0.32,
          0,
        );
        if (q > 1) VH_box(B, 0x1c1d1e, 0.025, 0.075, 0.07, s * 0.166, Math.cos(a) * 0.507, Math.sin(a) * 0.507, a, 0, -s * 0.2); // prettier-ignore
      }
  as('paint');
  // the back of it, the rim, the disc and the hub that stands out through it
  BK_turn(
    B,
    C.od2,
    [
      [-0.06, 0],
      [-0.06, 0.26],
      [-0.13, 0.3],
    ],
    A,
    q ? 20 : 10,
  );
  BK_turn(B, C.od, [[0.13, 0.312], [0.142, 0.306], [0.138, 0.292], [0.05, 0.28], [0.085, 0.18], [0.09, 0.125], [0.19, 0.115], [0.215, 0.085], [0.22, 0]], A, n); // prettier-ignore
  if (q) {
    as('black');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      BK_boss(
        B,
        C.black,
        0.034,
        0.05,
        0.0705,
        Math.cos(a) * 0.232,
        Math.sin(a) * 0.232,
        q > 1 ? 10 : 7,
        0.001,
      );
    }
    as('steel');
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * Math.PI * 2;
      BK_boss(B, 0x5b5d58, 0.0145, 0.08, 0.108, Math.cos(a) * 0.152, Math.sin(a) * 0.152, 6, 0.003);
    }
    if (q > 1)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        BK_boss(B, 0x5b5d58, 0.009, 0.2, 0.216, Math.cos(a) * 0.092, Math.sin(a) * 0.092, 6, 0.002);
      }
  }
  return CAR_bake(B);
}
// a steering wheel's rim, round enough to sit behind
function ARM_helm(B, hex, x, y, z) {
  const g = VH_place(new THREE.TorusGeometry(0.205, 0.0145, BK_LV > 1 ? 8 : 5, BK_LV > 1 ? 36 : 18), x, y, z, VH_WHEEL_TILT); // prettier-ignore
  VH_add(B, g, hex);
  g.dispose();
}
function ARM_truckBody(q) {
  const B = CAR_kit(),
    GL = VH_geo(),
    as = (k) => CAR_as(B, ARM_K[k]),
    C = ARM_C,
    PI = Math.PI,
    CANV = 0x4b4d36,
    F = 0x24261f; // the running gear's paint
  /* underneath: frame rails, springs, axles, shafts, the gearbox */
  as('paint');
  CAR_both(B, () => {
    ARM_plate(B, F, [[-3.45, 0.86], [3.36, 0.86], [3.36, 1.1], [-3.45, 1.1]], 0.38, 0.46, 0.008); // prettier-ignore
    if (!q) return;
    for (const k of [0, 1, 2]) BK_pipe(B, F, [[0.53, 0.98 - k * 0.012, 1.62 + k * 0.14], [0.53, 0.72 - k * 0.026, 2.3], [0.53, 0.98 - k * 0.012, 2.98 - k * 0.14]], 0.022, { n: 6, sub: 4, flat: 0.5 }); // prettier-ignore
    BK_pipe(
      B,
      F,
      [
        [0.55, 0.66, -2.78],
        [0.55, 0.9, -2.0],
        [0.55, 0.66, -1.22],
      ],
      0.055,
      { n: 8, sub: 4 },
    );
  });
  for (const z of TRUCK_AX) BK_turn(B, F, [[-0.84, 0.065], [-0.27, 0.075], [-0.18, 0.17], [-0.08, 0.225], [0.08, 0.225], [0.18, 0.17], [0.27, 0.075], [0.84, 0.065]], BK_ax([0, TRUCK_R, z]), q ? 14 : 6); // prettier-ignore
  if (q) {
    for (const p of [[[0, 0.62, 2.1], [0, 0.8, 0.6]], [[0, 0.8, 0.1], [0, 0.64, -1.1]], [[0, 0.64, -1.5], [0, 0.64, -2.5]]]) BK_pipe(B, F, p, 0.042, { n: 8, sub: 1 }); // prettier-ignore
    ARM_box(B, F, 0.46, 0.34, 0.6, 0, 0.84, 0.35, 0, 0, 0, 0.03);
  }
  as('black');
  ARM_box(B, C.dark, 0.8, 0.42, 1.4, 0, 1.12, 2.45, 0, 0, 0, 0.03);
  /* the front: bumper with its shackles and stencils, grille and lamps in their panel, bonnet, wings */
  as('camo');
  ARM_plate(
    B,
    C.od2,
    [
      [3.38, 0.86],
      [3.52, 0.86],
      [3.52, 1.13],
      [3.38, 1.13],
    ],
    -1.2,
    1.2,
    0.02,
  );
  const sec = (z, w, yt, c) => [[-w, 1.24], [-w, yt - c * 1.5], [-w + c, yt], [w - c, yt], [w, yt - c * 1.5], [w, 1.24]].map(([x, y]) => [x, y, z]); // prettier-ignore
  ARM_rings(B, C.od, [sec(1.74, 0.94, 2.0, 0.16), sec(2.5, 0.88, 1.945, 0.15), sec(3.2, 0.82, 1.86, 0.13), sec(3.3, 0.79, 1.8, 0.1)]); // prettier-ignore
  as('black');
  VH_box(B, C.black, 1.02, 0.42, 0.02, 0, 1.52, 3.305);
  as('camo');
  ARM_box(B, C.od, 1.58, 0.1, 0.09, 0, 1.76, 3.32, 0, 0, 0, 0.015);
  ARM_box(B, C.od, 1.58, 0.09, 0.09, 0, 1.27, 3.32, 0, 0, 0, 0.015);
  for (let k = 0; k < (q ? 10 : 5); k++) VH_box(B, C.od2, 0.026, 0.42, 0.05, -0.47 + (0.94 * k) / (q ? 9 : 4), 1.52, 3.335); // prettier-ignore
  for (const y of [1.45, 1.6]) VH_box(B, C.od2, 1.02, 0.026, 0.055, 0, y, 3.33);
  CAR_both(B, () => {
    as('camo');
    ARM_box(B, C.od, 0.28, 0.42, 0.09, 0.65, 1.52, 3.32, 0, 0, 0, 0.012);
    // the wing: flat over the wheel, then down in front of it
    ARM_plate(B, C.od, [[1.62, 1.44], [2.95, 1.44], [3.19, 1.28], [3.22, 1.1], [3.27, 1.1], [3.25, 1.32], [2.98, 1.5], [1.62, 1.5]], 0.76, 1.22, 0.01); // prettier-ignore
    ARM_plate(
      B,
      C.od,
      [
        [1.6, 0.86],
        [1.65, 0.86],
        [1.65, 1.5],
        [1.6, 1.5],
      ],
      0.8,
      1.2,
      0.008,
    );
    as('rubber');
    ARM_plate(
      B,
      C.rubber,
      [
        [1.61, 0.6],
        [1.63, 0.6],
        [1.63, 0.9],
        [1.61, 0.9],
      ],
      0.82,
      1.18,
      0.004,
    );
    // the headlamp: its deep bowl, bright ring and glass; the marker lamps out on the wing
    as('paint');
    BK_turn(B, C.od2, [[-0.04, 0.125], [0.03, 0.125], [0.035, 0.112]], BK_ax([0.65, 1.58, 3.355], [0, 0, 1]), q ? 24 : 10); // prettier-ignore
    as('worn');
    BK_turn(B, 0xb8bab6, [[0.02, 0.114], [0.045, 0.108], [0.04, 0.098]], BK_ax([0.65, 1.58, 3.355], [0, 0, 1]), q ? 24 : 10); // prettier-ignore
    as('paint');
    ARM_box(B, C.od2, 0.18, 0.12, 0.09, 1.08, 1.4, 3.21, 0, 0, 0, 0.012);
    as('glass');
    ARM_box(B, 0xd07818, 0.075, 0.07, 0.02, 1.12, 1.4, 3.258, 0, 0, 0, 0.004);
    ARM_box(B, 0x1a2024, 0.055, 0.07, 0.02, 1.035, 1.4, 3.258, 0, 0, 0, 0.004);
    if (!q) return;
    // towing shackles on the bumper
    as('paint');
    ARM_plate(B, F, [[3.5, 0.93], [3.6, 0.95], [3.62, 1.0], [3.6, 1.05], [3.5, 1.07]], 0.58, 0.64, 0.008); // prettier-ignore
    as('worn');
    BK_pipe(B, 0x6a6b66, [[0.545, 1.0, 3.58], [0.54, 0.9, 3.64], [0.61, 0.83, 3.67], [0.68, 0.9, 3.64], [0.675, 1.0, 3.58]], 0.018, { n: 8, sub: 4 }); // prettier-ignore
    BK_boss(B, 0x55574f, 0.02, 0.52, 0.7, 1.0, 3.58, 8, 0.003);
    // the slanted louvres pressed in the bonnet's sides, its rubber catches and grab handles
    as('camo');
    for (let k = 0; k < 7; k++) {
      const z = 2.0 + k * 0.145;
      ARM_box(B, C.od2, 0.03, 0.2, 0.045, 0.955 - (z - 1.74) * 0.081, 1.66, z, 0.55, 0, 0, 0.008);
    }
    as('rubber');
    for (const z of [1.9, 3.08]) ARM_box(B, C.rubber, 0.025, 0.15, 0.035, 0.955 - (z - 1.74) * 0.081, 1.58, z, 0, 0, 0, 0.006); // prettier-ignore
    as('paint');
    BK_pipe(B, C.od2, [[0.55, 1.92, 2.75], [0.55, 1.975, 2.78], [0.55, 1.965, 2.94], [0.55, 1.9, 2.97]], 0.01, { n: 6, sub: 3 }); // prettier-ignore
  });
  /* the cab */
  as('camo');
  ARM_box(B, C.od2, 2.2, 0.06, 1.28, 0, 1.17, 1.13, 0, 0, 0, 0.01);
  ARM_plate(
    B,
    C.od,
    [
      [1.68, 1.18],
      [1.77, 1.18],
      [1.77, 2.03],
      [1.68, 2.03],
    ],
    -1.12,
    1.12,
    0.012,
  );
  ARM_plate(
    B,
    C.od,
    [
      [0.48, 1.18],
      [0.53, 1.18],
      [0.53, 2.12],
      [0.48, 2.12],
    ],
    -1.13,
    1.13,
    0.012,
  );
  ARM_plate(
    B,
    C.od,
    [
      [0.48, 2.5],
      [0.53, 2.5],
      [0.53, 2.7],
      [0.48, 2.7],
    ],
    -1.13,
    1.13,
    0.012,
  );
  ARM_plate(B, C.od, [[0.42, 2.68], [1.93, 2.66], [1.92, 2.71], [1.72, 2.785], [0.56, 2.785], [0.44, 2.745]], -1.16, 1.16, 0.022); // prettier-ignore
  if (q) for (const x of [-0.7, 0, 0.7]) ARM_box(B, C.od3, 0.44, 0.022, 0.98, x, 2.79, 1.14, 0, 0, 0, 0.01);
  // the windscreen's frame: two flat panes with a post between
  ARM_box(B, C.od2, 2.26, 0.06, 0.06, 0, 2.05, 1.755, 0, 0, 0, 0.01);
  ARM_box(B, C.od2, 2.26, 0.06, 0.06, 0, 2.65, 1.755, 0, 0, 0, 0.01);
  ARM_box(B, C.od2, 0.055, 0.6, 0.055, 0, 2.35, 1.755, 0, 0, 0, 0.01);
  CAR_both(B, () => {
    as('camo');
    ARM_plate(
      B,
      C.od,
      [
        [0.48, 2.1],
        [0.53, 2.1],
        [0.53, 2.52],
        [0.48, 2.52],
      ],
      0.52,
      1.13,
      0.01,
    );
    ARM_box(B, C.od2, 0.06, 0.66, 0.07, 1.105, 2.36, 1.75, 0, 0, 0, 0.01);
    if (q) {
      // a rail behind the door to pull up by
      as('paint');
      BK_pipe(B, C.od2, [[1.13, 1.5, 0.49], [1.195, 1.52, 0.49], [1.195, 2.04, 0.49], [1.13, 2.06, 0.49]], 0.013, { n: 7, sub: 4 }); // prettier-ignore
      // the mirror on its hoop
      BK_pipe(B, C.od2, [[1.13, 2.6, 1.74], [1.38, 2.6, 1.84], [1.46, 2.55, 1.86], [1.46, 2.02, 1.86], [1.38, 1.97, 1.84], [1.13, 1.97, 1.76]], 0.012, { n: 7, sub: 3 }); // prettier-ignore
      // the wiper, hung from above
      as('black');
      BK_pipe(
        B,
        C.dark,
        [
          [0.55, 2.64, 1.79],
          [0.55, 2.62, 1.8],
          [0.4, 2.3, 1.795],
        ],
        0.007,
        { n: 5, sub: 1, straight: true },
      );
      BK_pipe(
        B,
        C.dark,
        [
          [0.5, 2.44, 1.79],
          [0.33, 2.12, 1.79],
        ],
        0.009,
        { n: 5, sub: 1 },
      );
    }
    as('paint');
    ARM_box(B, C.od2, 0.2, 0.38, 0.045, 1.46, 2.29, 1.85, 0, 0, 0, 0.012);
    as('worn');
    VH_box(B, 0x9aa6ad, 0.17, 0.34, 0.006, 1.46, 2.29, 1.824);
    // the step below the door
    as('paint');
    ARM_box(B, F, 0.36, 0.04, 0.42, 1.0, 0.72, 1.14, 0, 0, 0, 0.008);
    for (const z of [0.95, 1.33]) VH_box(B, F, 0.05, 0.44, 0.025, 0.92, 0.94, z);
    // glass
    VH_box(GL, 0xffffff, 1.04, 0.56, 0.02, 0.55, 2.35, 1.755);
  });
  for (const [x, y, z, sx, sy, sz] of [[-0.55, 2.35, 1.755, 1.04, 0.56, 0.02], [0, 2.31, 0.505, 1.04, 0.38, 0.015]]) VH_box(GL, 0xffffff, sx, sy, sz, x, y, z); // prettier-ignore
  // inside: the dash and its dials, the wheel on its column, two canvas seats, the levers
  as('paint');
  ARM_box(B, 0x2f3427, 2.16, 0.2, 0.2, 0, 1.92, 1.6, 0, 0, 0, 0.02);
  as('canvas');
  for (const x of [-0.5, 0.5]) {
    BK_box(B, 0x2c2e24, 0.52, 0.13, 0.48, 0.05, x, 1.46, 0.95);
    BK_box(B, 0x2c2e24, 0.5, 0.58, 0.11, 0.045, x, 1.82, 0.62, -0.1);
  }
  if (q) {
    as('black');
    const [wx, wy, wz] = TRUCK_CAB.wheelAt;
    ARM_helm(B, 0x141515, wx, wy, wz);
    for (const a of [0.52, 2.62, 4.71]) BK_pipe(B, 0x1c1d1d, [[wx, wy - 0.012, wz + 0.035], [wx + Math.cos(a) * 0.2, wy + Math.sin(a) * 0.2 * Math.cos(VH_WHEEL_TILT), wz + Math.sin(a) * 0.2 * Math.sin(VH_WHEEL_TILT)]], 0.009, { n: 5, sub: 1 }); // prettier-ignore
    BK_pipe(
      B,
      0x1c1d1d,
      [
        [wx, wy, wz + 0.02],
        [wx, wy - 0.13, wz + 0.36],
      ],
      0.024,
      { n: 8, sub: 1 },
    );
    for (const [x, r] of [
      [0.28, 0.045],
      [0.4, 0.045],
      [0.62, 0.045],
      [0.74, 0.045],
      [0.12, 0.03],
    ]) {
      // prettier-ignore
      as('steel');
      BK_turn(B, 0x3b3d38, [[0, r], [0.008, r], [0.008, r * 0.86]], BK_ax([x, 1.93, 1.5], [0, 0, -1]), 14); // prettier-ignore
      as('glass');
      BK_turn(B, 0x0b0d0e, [[0.004, r * 0.88], [0.0045, 0]], BK_ax([x, 1.93, 1.5], [0, 0, -1]), 12); // prettier-ignore
    }
    as('steel');
    BK_pipe(
      B,
      0x2a2b29,
      [
        [0.08, 1.2, 1.35],
        [0.1, 1.6, 1.22],
      ],
      0.012,
      { n: 6, sub: 1 },
    );
    VH_ell(B, 0x121312, 0.026, 0.026, 0.026, 0.1, 1.62, 1.215, 0, 0, 0, 8);
  }
  /* between cab and bed: the spare on its carrier, the stack with its guard, the air cleaner, tanks and boxes below */
  const sp = ARM_truckWheel(Math.min(q, 1));
  ARM_into(B, sp, ARM_m(-0.12, 1.86, 0.19, 0, -PI / 2, 0));
  sp.dispose();
  as('paint');
  ARM_box(B, F, 0.9, 0.08, 0.34, -0.12, 1.26, 0.2, 0, 0, 0, 0.01);
  as('steel');
  BK_pipe(B, 0x3a322a, [[-0.6, 0.86, 1.5], [-0.72, 0.84, 0.7], [-0.92, 0.95, 0.3], [-0.98, 1.3, 0.24], [-0.98, 2.86, 0.24], [-0.98, 2.98, 0.2], [-0.98, 3.03, 0.1]], 0.05, { n: 10, sub: 4, end: 0x0a0a0a }); // prettier-ignore
  as('paint');
  BK_turn(
    B,
    C.od2,
    [
      [1.55, 0.078],
      [2.55, 0.078],
    ],
    BK_ax([-0.98, 0, 0.24], [0, 1, 0]),
    q ? 14 : 8,
  );
  if (q > 1) {
    as('black');
    for (let i = 0; i < 9; i++) for (const k of [-0.7, 0, 0.7]) VH_box(B, C.black, 0.004, 0.05, 0.018, -0.98 - Math.cos(k) * 0.0775, 1.65 + i * 0.1, 0.24 + Math.sin(k) * 0.0775, 0, k, 0); // prettier-ignore
  }
  as('camo');
  BK_turn(B, C.od, [[1.3, 0.15], [1.32, 0.165], [2.0, 0.165], [2.02, 0.15], [2.04, 0.07], [2.14, 0.07], [2.15, 0.13], [2.2, 0.125], [2.24, 0.06], [2.245, 0]], BK_ax([0.92, 0, 0.24], [0, 1, 0]), q ? 20 : 8); // prettier-ignore
  as('paint');
  BK_turn(B, C.od2, [[-0.44, 0], [-0.44, 0.24], [-0.41, 0.265], [0.36, 0.265], [0.39, 0.24], [0.39, 0]], BK_ax([0.93, 0.86, 0], [0, 0, 1]), q ? 22 : 8); // prettier-ignore
  ARM_box(B, C.od2, 0.42, 0.4, 0.78, -0.94, 0.88, -0.02, 0, 0, 0, 0.02);
  if (q) {
    as('steel');
    for (const z of [-0.25, 0.22]) BK_turn(B, 0x3f423a, [[-0.02, 0.269], [0.02, 0.269]], BK_ax([0.93, 0.86, z], [0, 0, 1]), 22); // prettier-ignore
    BK_turn(B, 0x3f423a, [[0, 0.05], [0.05, 0.05], [0.055, 0.04], [0.056, 0]], BK_ax([0.93, 1.12, 0.05], [0, 1, 0]), 12); // prettier-ignore
    for (const z of [-0.22, 0.18]) ARM_box(B, C.steel, 0.02, 0.09, 0.05, -1.155, 0.98, z, 0, 0, 0, 0.006);
    ARM_jerry(B, 0x515738, 0.58, 1.58, 0.2, PI / 2);
  }
  /* the bed: its floor on cross-members, ribbed steel sides, the tailgate on its chains, benches down each side */
  as('camo');
  ARM_box(B, C.od2, 2.4, 0.08, 3.46, 0, 1.3, -1.77, 0, 0, 0, 0.01);
  ARM_box(B, C.od, 2.44, 0.6, 0.05, 0, 1.62, -0.06, 0, 0, 0, 0.012);
  ARM_box(B, C.od, 2.32, 0.56, 0.05, 0, 1.62, -3.5, 0, 0, 0, 0.012);
  as('paint');
  if (q) for (let i = 0; i < 7; i++) ARM_box(B, F, 2.3, 0.12, 0.08, 0, 1.2, -0.25 - i * 0.52, 0, 0, 0, 0.01);
  CAR_both(B, () => {
    as('camo');
    ARM_plate(B, C.od, [[-3.5, 1.32], [-0.04, 1.32], [-0.04, 1.9], [-3.5, 1.9]], 1.175, 1.215, 0.01); // prettier-ignore
    for (const y of [1.35, 1.9]) ARM_box(B, C.od2, 0.07, 0.06, 3.48, 1.205, y, -1.77, 0, 0, 0, 0.012);
    if (q) for (let i = 0; i < 9; i++) ARM_box(B, C.od2, 0.05, 0.52, 0.07, 1.225, 1.62, -0.14 - i * 0.408, 0, 0, 0, 0.012); // prettier-ignore
    if (q) {
      as('wood');
      for (const x of [0.72, 0.86, 1.0]) ARM_box(B, 0x6d5634, 0.1, 0.03, 3.3, x, 1.76, -1.77, 0, 0, 0, 0.006);
      as('steel');
      for (const z of [-0.4, -1.3, -2.2, -3.1]) VH_box(B, C.steel, 0.03, 0.42, 0.03, 0.72, 1.55, z);
      // the tailgate's chain, its ribs, hinges and the lamp cluster below
      BK_pipe(B, 0x55574f, [[1.1, 1.86, -3.53], [1.13, 1.78, -3.56], [1.17, 1.86, -3.53]], 0.011, { n: 5, sub: 4 }); // prettier-ignore
      as('camo');
      for (const x of [0.28, 0.82]) ARM_box(B, C.od2, 0.07, 0.5, 0.03, x, 1.62, -3.535, 0, 0, 0, 0.008);
      as('steel');
      for (const x of [0.28, 0.82]) VH_cyl(B, C.steel, 0.022, 0.022, 0.14, x, 1.34, -3.53, 0, 0, PI / 2, 8);
    }
    as('black');
    ARM_box(B, 0x1d1f1e, 0.3, 0.15, 0.08, 0.92, 1.06, -3.48, 0, 0, 0, 0.012);
    as('rubber');
    ARM_plate(
      B,
      C.rubber,
      [
        [-3.4, 0.42],
        [-3.38, 0.42],
        [-3.38, 1.2],
        [-3.4, 1.2],
      ],
      0.8,
      1.2,
      0.004,
    );
  });
  as('paint');
  ARM_box(B, F, 1.9, 0.2, 0.1, 0, 0.98, -3.45, 0, 0, 0, 0.012);
  if (q) {
    as('worn');
    BK_pipe(B, 0x55574f, [[-0.05, 1.0, -3.5], [-0.05, 0.98, -3.62], [0, 0.96, -3.66], [0.05, 0.98, -3.62], [0.05, 1.0, -3.5]], 0.022, { n: 8, sub: 4 }); // prettier-ignore
    // the shovel and the axe clamped along the right side
    as('wood');
    BK_pipe(
      B,
      0x7a5a34,
      [
        [-1.27, 1.72, -0.5],
        [-1.27, 1.72, -1.4],
      ],
      0.017,
      { n: 7, sub: 1 },
    );
    BK_pipe(
      B,
      0x7a5a34,
      [
        [-1.27, 1.55, -2.0],
        [-1.27, 1.55, -2.85],
      ],
      0.017,
      { n: 7, sub: 1 },
    );
    as('steel');
    ARM_plate(B, 0x34372f, [[-1.7, 1.66], [-1.62, 1.6], [-1.38, 1.6], [-1.38, 1.84], [-1.62, 1.84], [-1.7, 1.78]], -1.262, -1.278, 0.003); // prettier-ignore
    ARM_plate(B, 0x34372f, [[-2.92, 1.44], [-2.8, 1.5], [-2.8, 1.6], [-2.92, 1.62]], -1.255, -1.285, 0.004); // prettier-ignore
    as('black');
    for (const [y, z] of [[1.72, -0.7], [1.72, -1.25], [1.55, -2.2], [1.55, -2.65]]) ARM_box(B, 0x20221c, 0.04, 0.09, 0.05, -1.262, y, z, 0, 0, 0, 0.006); // prettier-ignore
  }
  /* the canvas: tight over the hoops and slack between them, open at the back with its flap rolled up */
  const end = (v) => {
      const t = v * 2 - 1,
        s = Math.sign(t) || 1,
        k = Math.abs(t);
      if (k > 0.62) return [s * 1.245, 1.92 + ((1 - k) / 0.38) * 0.6];
      const a = (k / 0.62) * (PI / 2);
      return [s * 1.245 * Math.sin(a) ** 0.72, 2.52 + 0.47 * Math.max(0, Math.cos(a)) ** 0.72];
    },
    cloth = (u, v) => {
      const [x, y] = end(v),
        s = Math.sin(u * PI * 4) ** 2,
        w = 0.006 * Math.sin(u * 47 + v * 21) + 0.005 * Math.sin(u * 23 - v * 37);
      return [x * (1 - (0.022 * s + w) * clamp((y - 1.9) * 3, 0, 1)), y - (y > 2.5 ? 0.05 * s : 0) + w, -0.05 - u * 3.46]; // prettier-ignore
    },
    around = (p) => [p[0], p[1] - 2.0, 0];
  as('canvas');
  BK_sheet(B, CANV, cloth, { nu: q > 1 ? 32 : q ? 18 : 8, nv: q > 1 ? 28 : q ? 18 : 10, out: around, back: q ? 0x23241b : undefined, th: 0.012 }); // prettier-ignore
  BK_sheet(B, CANV, (u, v) => { const [x, y] = end(v); return [x, y + (1.9 - y) * u, -0.05 + 0.02 * Math.sin(u * 3.1) * Math.cos(x * 2)]; }, { nu: q ? 4 : 1, nv: q ? 18 : 10, out: [0, 0, 1], back: 0x23241b }); // prettier-ignore
  BK_sheet(B, shadeHex(CANV, 0.92), (u, v) => { const [x, y] = end(0.21 + v * 0.58); return [x, y + (2.6 - y) * u, -3.51]; }, { nu: q ? 2 : 1, nv: q ? 14 : 6, out: [0, 0, -1], back: 0x23241b }); // prettier-ignore
  BK_pipe(B, shadeHex(CANV, 0.95), [[-1.12, 2.55, -3.52], [-0.5, 2.56, -3.53], [0.4, 2.545, -3.53], [1.12, 2.55, -3.52]], [0.07, 0.085, 0.08, 0.07], { n: 12, sub: 4 }); // prettier-ignore
  if (!q) VH_box(B, 0x101109, 2.3, 0.7, 0.02, 0, 2.2, -3.44);
  else {
    // the hoops seen from inside, straps round the rolled flap, the lashings along the bottom
    as('steel');
    for (const z of [-0.95, -1.8, -2.67, -3.46]) BK_pipe(B, 0x3a3d31, [0, 0.1, 0.19, 0.27, 0.36, 0.5, 0.64, 0.73, 0.81, 0.9, 1].map((v) => { const [x, y] = end(v); return [x * 0.978, y - 0.03, z]; }), 0.016, { n: 6, sub: 2 }); // prettier-ignore
    as('canvas');
    for (const x of [-0.75, 0, 0.75]) BK_turn(B, 0x77704f, [[-0.018, 0.09], [0.018, 0.09]], BK_ax([x, 2.55, -3.53]), 10); // prettier-ignore
    for (const s of [-1, 1]) {
      const Z = [];
      for (let i = 0; i <= 22; i++)
        Z.push([s * (i % 2 ? 1.252 : 1.258), i % 2 ? 2.0 : 1.8, -0.12 - i * 0.153]);
      BK_pipe(B, 0x8d8160, Z, 0.0075, { n: 5, sub: 1, straight: true });
    }
    as('steel');
    for (const s of [-1, 1]) for (let i = 0; i <= 11; i++) VH_box(B, 0x44463c, 0.03, 0.025, 0.05, s * 1.25, 1.795, -0.12 - i * 0.306); // prettier-ignore
  }
  // the marks
  as('paint');
  ARM_num(B, C.white, '214', 0.12, ARM_m(0.86, 0.995, 3.523));
  ARM_num(B, C.white, '38-5', 0.12, ARM_m(-0.82, 0.995, 3.523));
  ARM_num(B, C.white, '38-5', 0.13, ARM_m(0, 1.62, -3.5265, 0, PI, 0));
  // the doors last, so that they can be told from the rest (DOOR_split)
  const n = (K) => K.pos.length / 3,
    b = n(B),
    g = n(GL);
  as('camo');
  CAR_both(B, () => {
    // the door: its panel in the frame, the window's rails, hinges and handle
    ARM_plate(
      B,
      C.od,
      [
        [0.57, 1.2],
        [1.67, 1.2],
        [1.67, 2.04],
        [0.57, 2.04],
      ],
      1.1,
      1.15,
      0.012,
    );
    ARM_box(B, C.od, 0.05, 0.64, 0.07, 1.125, 2.36, 0.55, 0, 0, 0, 0.01);
    ARM_box(B, C.od, 0.045, 0.05, 1.2, 1.125, 2.655, 1.15, 0, 0, 0, 0.008);
    ARM_box(B, C.od, 0.035, 0.6, 0.026, 1.125, 2.35, 1.44, 0, 0, 0, 0.006);
    if (q) {
      ARM_plate(
        B,
        C.od3,
        [
          [0.7, 1.32],
          [1.54, 1.32],
          [1.54, 1.9],
          [0.7, 1.9],
        ],
        1.15,
        1.158,
        0.006,
      );
      as('black');
      for (const z of [0.555, 1.685]) VH_box(B, C.black, 0.012, 0.86, 0.012, 1.147, 1.61, z);
      as('steel');
      for (const y of [1.36, 1.88]) BK_boss(B, C.steel, 0.018, 1.14, 1.185, y, 1.67, 8, 0.003);
      as('worn');
      BK_pipe(B, 0x54564f, [[1.15, 1.95, 0.68], [1.185, 1.95, 0.7], [1.185, 1.95, 0.8], [1.15, 1.95, 0.82]], 0.0095, { n: 6, sub: 3 }); // prettier-ignore
      // the back of it: a plain lining, the pull and the strap that stops it
      as('paint');
      ARM_box(B, C.od2, 0.012, 0.74, 0.98, 1.094, 1.61, 1.12, 0, 0, 0, 0.004);
      as('worn');
      BK_pipe(B, 0x54564f, [[1.09, 1.72, 0.7], [1.06, 1.72, 0.7], [1.06, 1.72, 0.92], [1.09, 1.72, 0.92]], 0.011, { n: 6, sub: 3 }); // prettier-ignore
    }
  });
  const bm = (b + n(B)) / 2,
    at = { body: { 1: [[b, bm]], [-1]: [[bm, n(B)]] }, glass: {} };
  as('paint');
  for (const s of [1, -1]) {
    const c = n(B),
      e = n(GL);
    ARM_num(B, C.white, '214', 0.17, ARM_m(s * 1.16, 1.62, 1.12, 0, (s * PI) / 2, 0));
    VH_box(GL, 0xffffff, 0.02, 0.58, 0.84, s * 1.125, 2.34, 1.0);
    VH_box(GL, 0xffffff, 0.02, 0.58, 0.26, s * 1.125, 2.34, 1.59);
    at.body[s].push([c, n(B)]);
    at.glass[s] = [[e, n(GL)]];
  }
  const line = (z) => Array.from({ length: 9 }, (_, i) => [1.15, lerp(1.2, 2.04, i / 8), z]);
  return {
    body: CAR_bake(B),
    glass: VH_build(GL),
    door: {
      f: line(1.685),
      r: line(0.555),
      uf: [[1.14, 2.04, 1.64], [1.14, 2.65, 1.64]], // prettier-ignore
      ur: [[1.14, 2.04, 0.6], [1.14, 2.65, 0.6]], // prettier-ignore
      at,
      max: 1.25,
      tall: { step: [1.06, 0.74, 1.14], floor: 1.2, grab: [1.2, 1.78, 0.49], handle: [1.19, 1.95, 0.75], pull: [1.06, 1.72, 0.8] }, // prettier-ignore
    },
  };
}
function ARM_truck() {
  const q = Math.max(1, BOD_Q()),
    key = 'truck' + q;
  if (ARM_GEO[key]) return ARM_GEO[key];
  BK_LV = q;
  const near = { ...ARM_truckBody(q), wheel: ARM_truckWheel(q) };
  let far = ARM_GEO.truckFar;
  if (!far) {
    BK_LV = 0;
    far = ARM_GEO.truckFar = { ...ARM_truckBody(0), wheel: ARM_truckWheel(0) };
    // (further off still, the wheels are part of the body: one draw)
    const W = CAR_kit();
    ARM_into(W, far.body, new THREE.Matrix4());
    for (const z of TRUCK_AX)
      for (const s of [-1, 1])
        ARM_into(W, far.wheel, ARM_m(s * TRUCK_TRACK, TRUCK_R, z, 0, s < 0 ? Math.PI : 0, 0));
    W.k = ARM_K.paint;
    far.bodyW = VH_build(W);
    far.bodyW.setAttribute('aS', new THREE.Float32BufferAttribute(W.s, 2));
  }
  BK_LV = 2;
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const s of [-1, 1]) {
    VH_cyl(HB, 0xffffff, 0.1, 0.1, 0.012, s * 0.65, 1.58, 3.388, Math.PI / 2, 0, 0, 18);
    VH_box(TB, 0xffffff, 0.12, 0.09, 0.02, s * 0.86, 1.06, -3.525);
    VH_box(TB, 0xffffff, 0.07, 0.09, 0.02, s * 1.0, 1.06, -3.525);
    VH_quad(GF, 1, 0.6, 0.5, s * 0.65, 1.58, 3.42, 'f');
    VH_quad(GR, 1, 0.7, 0.55, s * 0.92, 1.06, -3.56, 'b');
  }
  VH_quad(GF, 0.22, 4.6, 12, 0, 0.06, 3.5 + 6, 'u');
  return (ARM_GEO[key] = { near, far, head: VH_build(HB), tail: VH_build(TB), glowF: VH_build(GF), glowR: VH_build(GR) }); // prettier-ignore
}

function ARM_lod(v, near) {
  if (v.lodCar === near) return;
  v.lodCar = near;
  DOOR_off(v);
  const G = v.armG[near ? 'near' : 'far'],
    M = v.armM;
  for (const k in M)
    if (k === 'run') M.run.forEach((m, i) => (m.geometry = G.run[i]));
    else if (k === 'wheels') for (const m of M.wheels) m.geometry = G[m.userData.g || 'wheel'];
    else M[k].geometry = G[k];
  if (v.heliIn) v.heliIn.geometry = v.heliGlass.geometry = G.skin;
}
