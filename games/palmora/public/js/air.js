/* Palmora's helicopters and its fighter, drawn from photographs of the real things. The helicopter is the light
   five-bladed kind that the police, the army and private owners all fly: an egg of a cabin with framed glass, a
   swept fairing under the mast, a thin boom with a T-tail, and slanted legs down to the skids. The windows are cut
   out of one smooth skin by the material itself (AIR_WIN), so their edges, rubber seals, door gaps and rivets stay
   sharp however near you stand. What they do in the air is in vehicles.js and tank.js */
'use strict';

/* ---- the helicopter's skin: its cross-section at z ---- */
const HELI_W = CAR_cv([[-5.6, 0.13], [-4, 0.185], [-2.6, 0.26], [-1.9, 0.41], [-1.3, 0.68], [-0.6, 0.93], [0.2, 1.06], [1, 1.08]]), // prettier-ignore
  HELI_T = CAR_cv([[-5.6, 2.34], [-4, 2.37], [-2.6, 2.41], [-1.9, 2.47], [-1.3, 2.57], [-0.6, 2.69], [0.2, 2.73], [1, 2.73]]), // prettier-ignore
  HELI_B = CAR_cv([[-5.6, 2.08], [-4, 1.99], [-2.6, 1.84], [-1.9, 1.57], [-1.3, 1.12], [-0.6, 0.78], [0.2, 0.66], [1, 0.64]]); // prettier-ignore
// [half width, middle, half height, squareness]
function HELI_sec(z) {
  if (z > 1) {
    const t = Math.min(1, (z - 1) / 1.53),
      k = (1 - t ** 2.35) ** 0.53;
    return [1.08 * k, 1.685 - 0.22 * t * t, 1.045 * k, 2.35 - 0.2 * t];
  }
  const a = HELI_T(z),
    b = HELI_B(z);
  return [HELI_W(z), (a + b) / 2, (a - b) / 2, 2 + 0.35 * clamp((z + 2.4) / 1.8, 0, 1)];
}
const HELI_ZS = [2.53, 2.526, 2.51, 2.475, 2.42, 2.34, 2.22, 2.05, 1.85, 1.6, 1.3, 1, 0.7, 0.4, 0.1, -0.2, -0.5, -0.8, -1.1, -1.4, -1.7, -2, -2.35, -2.8, -3.6, -4.6, -5.6]; // prettier-ignore
function HELI_skinAt(u, v) {
  const x = u * (HELI_ZS.length - 1),
    i = Math.min(HELI_ZS.length - 2, Math.floor(x)),
    z = HELI_ZS[i] + (HELI_ZS[i + 1] - HELI_ZS[i]) * (x - i),
    [w, c, h, p] = HELI_sec(z),
    a = (v - 0.25) * Math.PI * 2,
    f = (q) => Math.sign(q) * Math.abs(q) ** (2 / p);
  return [w * f(Math.cos(a)), c + h * f(Math.sin(a)), z];
}
// how far out the skin is at a height
function HELI_x(z, y) {
  const [w, c, h, p] = HELI_sec(z);
  return w * Math.max(0, 1 - Math.abs((y - c) / h) ** p) ** (1 / p);
}

/* ---- its materials ---- */
const AIR_WIN = `
float airBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// below 0 inside the glass: the door windows, the two big screens and the ones by the pilots' feet
float airGlass(vec3 p) {
  float x = abs(p.x), l = (p.y - 1.95) * 0.2;
  float d = airBox(vec2(p.z - 0.72 + l, p.y - 1.99), vec2(0.37, 0.43), 0.17);
  d = min(d, airBox(vec2(p.z + 0.34 - l * 0.6, p.y - 2.03), vec2(0.31, 0.36), 0.2));
  float s = max(1.29 - l * 1.9 - p.z, 1.33 + 0.05 * p.z * step(1.3, p.z) - p.y);
  s = max(max(s, 0.03 - x), p.y - 2.5);
  d = min(d, s);
  return min(d, max(airBox(vec2(p.z - 1.93, p.y - 1.13), vec2(0.4, 0.17), 0.09), 0.1 - x));
}
// 0 along the doors' edges
float airDoor(vec3 p) {
  float l = (p.y - 1.95) * 0.2;
  return min(abs(airBox(vec2(p.z - 0.72 + l, p.y - 1.7), vec2(0.45, 0.83), 0.2)),
    abs(airBox(vec2(p.z + 0.34 - l * 0.4, p.y - 1.72), vec2(0.41, 0.78), 0.24)));
}`;
/* kind: 'skin' the painted outside, 'in' the same skin's inside, 'glass' what fills its windows, 'burnt' both sides of
   a wreck. style: 0 private (the paint over white with a white line), 1 police, 2 army */
function AIR_mat(kind, m, style = 0) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uStyle = { value: style };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAirP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAirP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vAirP;\nuniform float uStyle;\nfloat airSeal;' + AIR_WIN,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 p = vAirP;
  float d = airGlass(p);
  airSeal = 0.0;
` +
          (kind === 'glass'
            ? 'if (d > 0.012) discard;'
            : 'if (d < 0.0) discard;' +
              (kind === 'skin'
                ? `
  // two colours, parted by a line that sweeps up from under the nose to the boom
  float cabin = step(p.y, 2.78) * step(-5.66, p.z), f = mix(1.02, 2.2, smoothstep(2.3, -2.6, p.z));
  float aa = max(fwidth(p.y), 0.002);
  vec3 white = vec3(0.86, 0.87, 0.86);
  if (uStyle < 1.5) {
    float lowr = (1.0 - smoothstep(f - aa, f + aa, p.y)) * cabin;
    float line = smoothstep(f + 0.05 - aa, f + 0.05 + aa, p.y) * (1.0 - smoothstep(f + 0.105 - aa, f + 0.105 + aa, p.y)) * cabin;
    float fin = step(2.62, p.y) * step(p.z, -5.3) * step(0.5, uStyle);
    diffuseColor.rgb = mix(diffuseColor.rgb, white, max(max(lowr, line), fin));
  } else {
    // flat drab, a little uneven, sooty below the exhaust
    float n = sin(p.x * 5.0 + p.z * 3.1) * sin(p.y * 4.3 - p.z * 2.3) * 0.5 + 0.5;
    diffuseColor.rgb *= 0.86 + 0.22 * n;
    diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(-1.5, -2.1, p.z) * smoothstep(-3.8, -2.4, p.z) * smoothstep(2.2, 1.9, p.y);
  }
  // the gaps round the doors, the frames' seams across the body, and rows of rivets beside them
  float s = airDoor(p), z = min(abs(p.z + 1.22), min(abs(p.z + 2.5), abs(p.z + 4.05)));
  z = p.y < 2.75 ? z : 1.0;
  float ws = max(fwidth(s), 0.001), wz = max(fwidth(z), 0.001);
  float seam = max(1.0 - smoothstep(0.004, 0.004 + ws * 1.5, s), 1.0 - smoothstep(0.003, 0.003 + wz * 1.5, z));
  diffuseColor.rgb *= 1.0 - 0.7 * seam;
  if (max(ws, wz) < 0.008) {
    vec2 r = abs(s - 0.03) < 0.02 ? vec2(s - 0.03, (fract((p.z + p.y * 0.9) * 13.0) - 0.5) / 13.0)
      : vec2(z - 0.028, (fract((p.y + abs(p.x) * 0.7) * 15.0) - 0.5) / 15.0);
    diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.004, 0.0065, length(r)));
  }
  // the black rubber round each window
  airSeal = 1.0 - smoothstep(0.02, 0.02 + max(fwidth(d), 0.001), d);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), airSeal);`
                : '')) +
          '\n}',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, airSeal);',
      );
  };
  m.customProgramCacheKey = () => 'air' + kind;
  return m;
}
const HELI_IN = AIR_mat('in', new THREE.MeshStandardMaterial({ color: 0x3a3c3a, roughness: 0.95, side: THREE.BackSide })), // prettier-ignore
  HELI_GLASS = AIR_mat(
    'glass',
    new THREE.MeshStandardMaterial({ color: 0x2c3a40, transparent: true, opacity: 0.42, roughness: 0.03, metalness: 0.6, depthWrite: false }), // prettier-ignore
  ),
  HELI_BURNT = AIR_mat('burnt', new THREE.MeshStandardMaterial({ color: 0x17140f, roughness: 0.96, side: THREE.DoubleSide })); // prettier-ignore

/* ---- what it is made of: q 2 in full, 1 less so, 0 from far off ---- */
function HELI_make(v, q) {
  BK_LV = q;
  const army = !!v.def.army,
    police = !!v.def.police,
    S = CAR_kit(), // the skin alone
    P = CAR_kit(), // everything painted
    B = CAR_kit(), // the fittings
    as = (k) => CAR_as(B, ARM_K[k] || CAR_K[k]),
    PI = Math.PI,
    LEG = army ? 0x2d3126 : 0x3a3d40,
    DK = 0x17191a,
    skin = { nu: q > 1 ? 52 : q ? 34 : 17, nv: q > 1 ? 44 : q ? 28 : 14, out: (p) => { const [, c] = HELI_sec(p[2]); return [p[0], p[1] - c, p[2] > 1 ? (p[2] - 1) * 0.6 : 0]; } }; // prettier-ignore
  BK_sheet(S, 0xffffff, HELI_skinAt, skin);
  const sk = CAR_bake(S);
  ARM_into(P, sk, new THREE.Matrix4());
  // the fairing under the mast, swept back over the engine
  BK_form(P, 0xffffff, [[1.12, 0.04, 2.76, 2.6], [0.95, 0.15, 2.9, 2.58], [0.62, 0.235, 3.04, 2.55], [0.2, 0.27, 3.1, 2.52], [-0.4, 0.27, 3.04, 2.5], [-1.0, 0.22, 2.88, 2.44], [-1.6, 0.13, 2.68, 2.38], [-2.05, 0.03, 2.53, 2.4]], 2.6, { n: 18, sub: 3 }); // prettier-ignore
  // the T-tail: a swept fin above the boom and a short one below, the tailplane across the top with its end plates
  ARM_plate(P, 0xffffff, [[-4.92, 2.32], [-5.56, 2.3], [-6.17, 3.44], [-5.74, 3.44]], -0.04, 0.04, 0.022); // prettier-ignore
  ARM_plate(P, 0xffffff, [[-5.12, 2.1], [-5.68, 2.1], [-6.0, 1.46], [-5.78, 1.42]], -0.032, 0.032, 0.018); // prettier-ignore
  ARM_box(P, 0xffffff, 1.76, 0.05, 0.36, 0, 3.44, -5.94, 0, 0, 0, 0.018);
  for (const s of [-1, 1]) ARM_plate(P, 0xffffff, [[-5.72, 3.3], [-6.12, 3.24], [-6.26, 3.7], [-5.98, 3.7]], s * 0.875, s * 0.905, 0.01); // prettier-ignore

  /* outside: legs in their fairings, skids, the exhaust, the mast */
  as('paint');
  CAR_both(B, () => {
    for (const [z, zf] of [
      [0.98, 1.16],
      [-0.42, -0.6],
    ]) {
      BK_pipe(B, LEG, [[0.42, 0.86, z], [0.66, 0.62, (z + zf) / 2], [0.93, 0.2, zf]], [0.075, 0.062, 0.05], { n: 12, sub: 4, flat: 0.55 }); // prettier-ignore
      BK_turn(B, LEG, [[-0.09, 0.045], [-0.08, 0.055], [0.08, 0.055], [0.09, 0.045]], BK_ax([0.95, 0.125, zf], [0, 0, 1]), 12); // prettier-ignore
    }
    as('steel');
    BK_pipe(B, 0x35383a, [[0.95, 0.115, -1.32], [0.95, 0.11, 0.2], [0.95, 0.11, 1.62], [0.95, 0.15, 1.95], [0.95, 0.33, 2.2]], 0.042, { n: 12, sub: 4, end: 0x1a1b1c }); // prettier-ignore
    if (q) {
      // the wearing shoes under the skids, a step on the front leg, the door handles
      for (const z of [-0.95, 0.3, 1.45])
        ARM_box(B, 0x55595b, 0.05, 0.014, 0.42, 0.95, 0.067, z, 0, 0, 0, 0.004);
      as('black');
      ARM_box(B, DK, 0.2, 0.022, 0.13, 0.86, 0.44, 1.08, 0, 0, 0, 0.006);
      as('steel');
      for (const [z, y] of [[0.42, 1.46], [-0.6, 1.48]]) BK_pipe(B, 0x6b6f70, [[HELI_x(z, y) - 0.005, y, z + 0.05], [HELI_x(z, y) + 0.022, y, z + 0.03], [HELI_x(z, y) + 0.022, y, z - 0.03], [HELI_x(z, y) - 0.005, y, z - 0.05]], 0.0075, { n: 6, sub: 2 }); // prettier-ignore
    }
  });
  as('steel');
  BK_turn(B, 0x3b332c, [[-0.25, 0.17], [0.2, 0.185], [0.21, 0.175], [0.2, 0.16], [-0.1, 0.155]], BK_ax([0, 1.6, -1.72], [0, -0.32, -1]), q ? 24 : 10); // prettier-ignore
  as('black');
  BK_turn(B, 0x070707, [[0, 0.158], [0.001, 0]], BK_ax([0, 1.62, -1.68], [0, -0.32, -1]), 14); // prettier-ignore
  ARM_box(B, 0x0a0b0c, 0.24, 0.13, 0.03, 0, 2.86, 1.015, -0.75, 0, 0, 0.03); // the engine's air intake
  as('steel');
  BK_turn(B, 0x4a4d50, [[2.95, 0.14], [3.06, 0.115], [3.1, 0.075], [3.36, 0.07]], BK_ax([0, 0, 0.5], [0, 1, 0]), q ? 18 : 8); // prettier-ignore
  BK_turn(B, 0x3c3f42, [[-0.16, 0.05], [-0.13, 0.11], [0.08, 0.12], [0.13, 0.07], [0.22, 0.045]], BK_ax([0, 2.2, -5.72], [1, 0, 0]), q ? 16 : 8); // prettier-ignore
  as('paint');
  BK_pipe(
    B,
    LEG,
    [
      [0, 1.5, -5.86],
      [0, 1.36, -5.95],
      [0, 1.33, -6.12],
    ],
    0.018,
    { n: 7, sub: 3 },
  ); // the tail's bumper
  if (q) {
    as('black');
    // aerials: a whip off the boom, a blade below, the wire cutters above and below the nose, probes, landing lamp
    BK_pipe(
      B,
      DK,
      [
        [0, 2.42, -2.9],
        [0.02, 3.1, -3.2],
      ],
      [0.008, 0.004],
      { n: 5, sub: 2 },
    );
    ARM_plate(
      B,
      DK,
      [
        [-0.72, 0.86],
        [-0.96, 0.95],
        [-1.0, 0.68],
        [-0.9, 0.68],
      ],
      -0.008,
      0.008,
      0.003,
    );
    ARM_plate(B, DK, [[1.12, 2.7], [1.52, 2.56], [1.4, 2.98], [1.34, 2.98]], -0.012, 0.012, 0.004); // prettier-ignore
    ARM_plate(B, DK, [[1.7, 0.86], [2.02, 0.94], [1.98, 0.6], [1.92, 0.6]], -0.012, 0.012, 0.004); // prettier-ignore
    as('steel');
    for (const s of [-1, 1]) BK_pipe(B, 0x75797b, [[s * 0.2, 0.93, 2.12], [s * 0.2, 0.86, 2.2], [s * 0.2, 0.86, 2.42]], 0.01, { n: 7, sub: 3 }); // prettier-ignore
    BK_turn(B, 0x2d3032, [[-0.08, 0.04], [-0.05, 0.085], [0.04, 0.095], [0.04, 0.08]], BK_ax([-0.34, 0.74, 1.62], [0, -0.25, 1]), 16); // prettier-ignore
    as('glass');
    BK_turn(
      B,
      0xd5dbdc,
      [
        [0.03, 0.082],
        [0.045, 0.05],
        [0.05, 0],
      ],
      BK_ax([-0.34, 0.74, 1.62], [0, -0.25, 1]),
      16,
    );
    // the rotor's swash plate and its rods
    as('steel');
    BK_turn(B, 0x6a6e70, [[3.13, 0.1], [3.14, 0.17], [3.18, 0.17], [3.19, 0.1]], BK_ax([0, 0, 0.5], [0, 1, 0]), 18); // prettier-ignore
    for (const a of [0.4, 2.5, 4.6]) BK_pipe(B, 0x5a5e60, [[Math.cos(a) * 0.1, 2.98, 0.5 + Math.sin(a) * 0.1], [Math.cos(a) * 0.15, 3.15, 0.5 + Math.sin(a) * 0.15]], 0.011, { n: 6, sub: 1 }); // prettier-ignore
  }

  /* inside: floor and seats, the panel on its pedestal, sticks and pedals */
  as('black');
  ARM_box(B, 0x26282a, 1.66, 0.05, 2.5, 0, 0.99, 0.5, 0, 0, 0, 0.01);
  as('cloth');
  const SEAT = army ? 0x33362a : 0x2b2d33;
  for (const s of [-1, 1]) {
    BK_box(B, SEAT, 0.46, 0.13, 0.46, 0.045, s * 0.35, 1.24, 0.88, -0.06);
    BK_box(B, SEAT, 0.44, 0.66, 0.1, 0.045, s * 0.35, 1.62, 0.6, -0.12);
    BK_box(B, SEAT, 0.24, 0.16, 0.08, 0.035, s * 0.35, 2.05, 0.54, -0.1);
    if (!q) continue;
    BK_box(B, 0x1c1e20, 0.38, 0.22, 0.4, 0.02, s * 0.35, 1.09, 0.88);
    for (const t of [-1, 1]) VH_box(B, 0x6d6a55, 0.045, 0.62, 0.012, s * 0.35 + t * 0.1, 1.62, 0.655, -0.12);
  }
  BK_box(B, SEAT, 1.3, 0.14, 0.42, 0.045, 0, 1.24, -0.42);
  BK_box(B, SEAT, 1.3, 0.6, 0.1, 0.045, 0, 1.6, -0.68, -0.12);
  as('black');
  ARM_box(B, 0x1a1c1e, 0.32, 0.62, 0.3, 0, 1.28, 1.86, -0.12, 0, 0, 0.02);
  ARM_box(B, 0x1d1f21, 0.86, 0.3, 0.09, 0, 1.66, 1.75, -0.14, 0, 0, 0.03);
  BK_form(B, 0x151718, [[2.02, 0.3, 1.8, 1.77], [1.88, 0.47, 1.87, 1.78], [1.7, 0.49, 1.86, 1.8]], 3, { n: 12, sub: 2 }); // prettier-ignore
  if (q) {
    for (const [x, y, r] of [
      [-0.35, 1.7, 0.05],
      [-0.23, 1.7, 0.05],
      [0.23, 1.7, 0.05],
      [0.35, 1.7, 0.05],
      [-0.35, 1.585, 0.042],
      [0.35, 1.585, 0.042],
    ]) {
      // prettier-ignore
      const A = BK_ax([x, y, 1.708 + (y - 1.66) * -0.14], [0, 0.14, -1]);
      as('steel');
      BK_turn(B, 0x44474a, [[0, r], [0.008, r], [0.008, r * 0.86]], A, 14); // prettier-ignore
      as('glass');
      BK_turn(
        B,
        0x0a0d0e,
        [
          [0.004, r * 0.88],
          [0.0045, 0],
        ],
        A,
        12,
      );
      as('black');
      VH_box(B, 0xe8e6da, 0.004, r * 0.8, 0.002, x, y + r * 0.3, 1.698 + (y - 1.66) * -0.14, 0, 0, x * 3);
    }
    as('glass');
    for (const [y, h] of [[1.7, 0.13], [1.56, 0.1]]) ARM_box(B, 0x123238, 0.2, h, 0.006, 0, y, 1.7 - (y - 1.66) * 0.14, -0.14, 0, 0, 0.002); // prettier-ignore
    as('black');
    for (const s of [-1, 1]) {
      // the stick between the knees, the lever by the seat, the pedals
      BK_pipe(B, 0x1c1e1f, [[s * 0.35, 1.02, 1.3], [s * 0.35, 1.2, 1.34], [s * 0.35, 1.42, 1.24]], 0.012, { n: 7, sub: 3 }); // prettier-ignore
      BK_box(B, 0x0e0f10, 0.034, 0.11, 0.036, 0.012, s * 0.35, 1.47, 1.225, -0.3);
      BK_pipe(
        B,
        0x1c1e1f,
        [
          [s * 0.35 + 0.27, 1.05, 0.62],
          [s * 0.35 + 0.27, 1.3, 1.02],
        ],
        0.014,
        { n: 7, sub: 1 },
      );
      for (const t of [-1, 1])
        ARM_box(B, 0x3b3e40, 0.09, 0.12, 0.02, s * 0.35 + t * 0.1, 1.14, 1.72, -0.4, 0, 0, 0.004);
    }
  }

  if (police) {
    // the searchlight and the camera ball under the nose, the loudspeaker on the leg
    as('black');
    BK_turn(B, 0x1c1e20, [[-0.16, 0.06], [-0.13, 0.13], [0.1, 0.16], [0.13, 0.16], [0.13, 0.14]], BK_ax([0, 0.55, 1.75], [0, -0.6, 1]), q ? 20 : 10); // prettier-ignore
    as('glass');
    BK_turn(
      B,
      0xf4f1df,
      [
        [0.12, 0.142],
        [0.13, 0.08],
        [0.132, 0],
      ],
      BK_ax([0, 0.55, 1.75], [0, -0.6, 1]),
      q ? 20 : 10,
    );
    as('steel');
    BK_pipe(
      B,
      DK,
      [
        [0, 0.62, 1.7],
        [0, 0.8, 1.68],
      ],
      0.03,
      { n: 8, sub: 1 },
    );
    as('black');
    ARM_box(B, 0x24272a, 0.2, 0.16, 0.24, -0.62, 0.52, -0.5, 0, 0, 0, 0.03);
  }
  if (army || police) {
    // the camera ball: a turning head with its windows
    const c = [army ? 0 : 0.42, army ? 0.72 : 0.62, army ? 2.12 : 1.4];
    as('black');
    BK_turn(B, 0x1c1e1d, [[0.08, 0.1], [0.2, 0.09]], BK_ax(c, [0, 1, 0]), 12); // prettier-ignore
    VH_ell(B, army ? 0x23261f : 0xd9dcdc, 0.155, 0.155, 0.155, ...c, 0, 0, 0, q > 1 ? 18 : q ? 12 : 7);
    as('glass');
    if (q) {
      BK_turn(B, 0x1b0f18, [[0.125, 0.07], [0.158, 0.066], [0.16, 0]], BK_ax([c[0] + 0.045, c[1], c[2]], [0, -0.1, 1]), 14); // prettier-ignore
      BK_turn(B, 0x0f1a22, [[0.11, 0.045], [0.146, 0.042], [0.148, 0]], BK_ax([c[0] - 0.075, c[1] + 0.02, c[2]], [0, -0.1, 1]), 12); // prettier-ignore
    }
  }
  if (army) {
    const OD = 0x3b4030;
    // the plank through the belly, a seven-tube rocket pod on each end, a six-barrelled gun inboard of it
    as('paint');
    ARM_box(B, OD, 2.0, 0.08, 0.3, 0, 0.95, -0.07, 0, 0, 0, 0.02);
    CAR_both(B, () => {
      as('paint');
      ARM_box(B, OD, 1.1, 0.075, 0.3, 1.5, 1.42, -0.07, 0, 0, 0, 0.02);
      BK_pipe(
        B,
        OD,
        [
          [0.9, 0.95, -0.07],
          [1.55, 1.39, -0.07],
        ],
        0.03,
        { n: 8, sub: 1 },
      );
      const A = BK_ax([1.95, 1.3, 0], [0, 0, 1]);
      ARM_box(B, OD, 0.09, 0.12, 0.6, 1.95, 1.47, -0.1, 0, 0, 0, 0.012);
      BK_turn(B, OD, [[-0.86, 0], [-0.86, 0.12], [-0.82, 0.165], [0.6, 0.165], [0.62, 0.155], [0.62, 0]], A, q ? 22 : 10); // prettier-ignore
      if (q) for (const z of [-0.55, 0.15, 0.45]) BK_turn(B, 0x2f3427, [[z - 0.014, 0.1665], [z - 0.01, 0.171], [z + 0.01, 0.171], [z + 0.014, 0.1665]], A, 22); // prettier-ignore
      for (let k = 0; k < 7; k++) {
        const a = (k / 6) * PI * 2,
          r = k < 6 ? 0.099 : 0;
        as('black');
        BK_turn(B, 0x060606, [[0.622, 0.039], [0.6225, 0]], BK_ax([1.95 + Math.cos(a) * r, 1.3 + Math.sin(a) * r, 0], [0, 0, 1]), q ? 12 : 6); // prettier-ignore
        as('paint');
        if (q) BK_turn(B, 0x787c64, [[0.6225, 0.026], [0.632, 0.02], [0.64, 0]], BK_ax([1.95 + Math.cos(a) * r, 1.3 + Math.sin(a) * r, 0], [0, 0, 1]), 8); // prettier-ignore
      }
      // the gun
      as('steel');
      const G = (z0, z1, r, hex = 0x2a2c2d, n = 14) => BK_turn(B, hex, [[z0, 0], [z0, r], [z1, r], [z1, 0]], BK_ax([1.42, 1.22, 0], [0, 0, 1]), n); // prettier-ignore
      G(-0.42, -0.08, 0.075);
      G(-0.08, 0.02, 0.095, 0x35383a);
      if (q) {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * PI * 2;
          BK_pipe(B, 0x232526, [[1.42 + Math.cos(a) * 0.042, 1.22 + Math.sin(a) * 0.042, 0], [1.42 + Math.cos(a) * 0.042, 1.22 + Math.sin(a) * 0.042, 0.78]], 0.0125, { n: 7, sub: 1, end: 0x050505 }); // prettier-ignore
        }
        G(0.3, 0.33, 0.062, 0x3a3d3f);
        G(0.62, 0.65, 0.062, 0x3a3d3f);
        ARM_box(B, OD, 0.13, 0.16, 0.42, 1.42, 1.32, -0.2, 0, 0, 0, 0.02);
        as('worn');
        BK_pipe(B, 0x8f7a42, [[1.36, 1.25, -0.2], [1.15, 1.3, -0.3], [0.98, 1.3, -0.3]], 0.03, { n: 8, sub: 4, flat: 0.4 }); // prettier-ignore
      } else G(0, 0.78, 0.055);
    });
    as('paint');
    // the number, low-key black
    for (const s of [-1, 1]) ARM_num(B, 0x14160f, '26-381', 0.15, ARM_m(s * 0.278, 2.84, -0.42, 0, s * (PI / 2 + 0.03), 0)); // prettier-ignore
  }
  const G = { skin: sk, paint: CAR_bake(P), trim: CAR_bake(B) };
  return Object.assign(G, HELI_rotors(army, q));
}
// the main rotor (turning about y) and the tail rotor (about x), each in its own frame
function HELI_rotors(army, q) {
  const B = CAR_kit(),
    N = 5,
    as = (K, k) => CAR_as(K, ARM_K[k] || CAR_K[k]),
    tip = army ? 0x9a8a3a : 0xe9e6dc,
    PI = Math.PI,
    // one blade along +z, bending down under its own weight
    row = (r, w = 0.125, t = 0.017) => [r, w, -0.0088 * r * r + t, -0.0088 * r * r - t, w * 0.25],
    K = CAR_kit();
  as(K, 'black');
  BK_form(K, 0x202224, [row(4.38), row(3.4), row(2.4), row(1.4), row(0.95), row(0.72, 0.1, 0.02), row(0.56, 0.055, 0.024)], 2.2, { n: 10, sub: 2 }); // prettier-ignore
  BK_form(K, tip, [row(4.56, 0.1255, 0.0175), row(4.38, 0.1255, 0.0175)], 2.2, { n: 10, sub: 1 });
  BK_form(K, 0x202224, [row(4.86, 0.1, 0.009), row(4.82, 0.122, 0.014), row(4.56)], 2.2, { n: 10, sub: 1 });
  // its grip, damper and pitch link
  as(K, 'steel');
  BK_turn(K, 0x5b5f61, [[0.12, 0.045], [0.16, 0.062], [0.3, 0.062], [0.34, 0.046], [0.5, 0.044], [0.52, 0.062], [0.66, 0.056], [0.68, 0]], BK_ax([0, 0, 0], [0, 0, 1]), 12); // prettier-ignore
  if (q) {
    BK_pipe(
      K,
      0x37393b,
      [
        [0.09, -0.005, 0.2],
        [0.09, -0.01, 0.56],
      ],
      [0.02, 0.013],
      { n: 7, sub: 1 },
    );
    BK_pipe(
      K,
      0x8a8e90,
      [
        [-0.09, -0.26, 0.16],
        [-0.09, -0.02, 0.27],
      ],
      0.0115,
      { n: 6, sub: 1 },
    );
    ARM_box(K, 0x44484a, 0.11, 0.03, 0.05, -0.05, -0.01, 0.27, 0, 0, 0, 0.006);
    for (const x of [-0.035, 0.035]) VH_cyl(K, 0x9a9ea0, 0.012, 0.012, 0.14, x, -0.003, 0.59, 0, 0, 0, 7);
  }
  const one = CAR_bake(K);
  for (let i = 0; i < N; i++) ARM_into(B, one, ARM_m(0, 0, 0, 0, (i / N) * PI * 2, 0));
  one.dispose();
  as(B, 'steel');
  BK_turn(B, 0x4c5052, [[-0.1, 0.06], [-0.08, 0.15], [-0.03, 0.2], [0.035, 0.2], [0.06, 0.13], [0.12, 0.11], [0.17, 0.09], [0.185, 0]], BK_ax([0, 0, 0], [0, 1, 0]), q ? 20 : 8); // prettier-ignore
  const T = CAR_kit(),
    TK = CAR_kit();
  as(TK, 'black');
  BK_form(TK, 0x202224, [[0.66, 0.062, 0.009, -0.009], [0.5, 0.066, 0.011, -0.011], [0.14, 0.05, 0.014, -0.014]], 2.2, { n: 8, sub: 1 }); // prettier-ignore
  BK_form(TK, army ? 0x3a3d2e : 0xc4312a, [[0.74, 0.06, 0.008, -0.008], [0.66, 0.0625, 0.0095, -0.0095]], 2.2, { n: 8, sub: 1 }); // prettier-ignore
  const tb = CAR_bake(TK),
    flat = new THREE.Matrix4().makeRotationZ(PI / 2 - 0.12); // (its flat side facing along the axle)
  for (const a of army ? [0, PI / 3, PI, (PI * 4) / 3] : [0, PI / 2, PI, (PI * 3) / 2]) ARM_into(T, tb, new THREE.Matrix4().makeRotationX(a).multiply(flat)); // prettier-ignore
  tb.dispose();
  as(T, 'steel');
  BK_turn(T, 0x55595b, [[-0.06, 0.035], [-0.03, 0.06], [0.03, 0.06], [0.05, 0.035], [0.07, 0]], BK_ax([0, 0, 0], [1, 0, 0]), 12); // prettier-ignore
  return { blades: CAR_bake(B), tail: CAR_bake(T) };
}
function HELI_geo(v) {
  const q = Math.max(1, BOD_Q()),
    id = v.def.army ? 'army' : v.def.police ? 'police' : 'civil',
    key = 'heli|' + id + q;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const near = HELI_make(v, q),
    far = (GEO_CACHE['heliF|' + id] = GEO_CACHE['heliF|' + id] || HELI_make(v, 0)),
    G = { near, far, crew: null, decal: null };
  BK_LV = 2;
  // a police or army machine flown by its own crew shows them: pilot and observer in helmets
  if (v.def.army || v.def.police) {
    const cb = VH_geo(),
      suit = v.def.army ? 0x5d6248 : 0x222a38;
    for (const s of [1, -1]) {
      VH_pilotAdd(cb, s * 0.35, 0.87, 0.92, suit, v.def.army ? 0x4f5640 : 0xdfe2e5);
      for (const t of [-1, 1]) {
        BK_pipe(cb, suit, [[s * 0.35 + t * 0.08, 1.37, 0.9], [s * 0.35 + t * 0.12, 1.44, 1.32], [s * 0.35 + t * 0.1, 1.12, 1.6]], [0.085, 0.07, 0.05], { n: 9, sub: 3 }); // prettier-ignore
        BK_box(cb, 0x17181a, 0.09, 0.09, 0.24, 0.03, s * 0.35 + t * 0.1, 1.08, 1.66);
        // hands to the stick and the lever
        BK_pipe(cb, suit, t < 0 ? [[s * 0.35 - 0.23, 1.66, 0.96], [s * 0.35 - 0.2, 1.44, 1.08], [s * 0.35 - 0.02, 1.47, 1.2]] : [[s * 0.35 + 0.23, 1.66, 0.96], [s * 0.35 + 0.29, 1.42, 0.94], [s * 0.35 + 0.27, 1.3, 1.0]], [0.055, 0.045, 0.036], { n: 8, sub: 3 }); // prettier-ignore
      }
    }
    G.crew = VH_build(cb);
  }
  if (v.def.police) {
    // POLICE along the doors, bent to the body
    const D = VH_geo(),
      U = VH_UV.police,
      z0 = 0.98,
      z1 = -0.62,
      at = (s, a, b) => {
        const z = z0 + (z1 - z0) * a,
          y = 1.02 + 0.37 * b,
          f = (zz, yy) => HELI_x(zz, yy) + 0.007,
          n = CAR_unit([
            1,
            -(f(z, y + 0.01) - f(z, y - 0.01)) / 0.02,
            -(f(z + 0.01, y) - f(z - 0.01, y)) / 0.02,
          ]);
        return [[s * f(z, y), y, z], [s * n[0], n[1], n[2]], [U[0] + (U[2] - U[0]) * (s > 0 ? a : 1 - a), U[1] + (U[3] - U[1]) * b]]; // prettier-ignore
      };
    for (const s of [-1, 1])
      for (let i = 0; i < 14; i++)
        for (let j = 0; j < 5; j++) {
          const c = [at(s, i / 14, j / 5), at(s, (i + 1) / 14, j / 5), at(s, (i + 1) / 14, (j + 1) / 5), at(s, i / 14, (j + 1) / 5)]; // prettier-ignore
          CAR_quad(D, c.map((k) => k[0]), c.map((k) => k[1]), 0x16254f, c.map((k) => k[2])); // prettier-ignore
        }
    G.decal = VH_build(D);
  }
  G.disc = new THREE.CircleGeometry(4.86, 40).rotateX(-Math.PI / 2);
  // lights: red and green on the tailplane's ends, a red beacon below and on top of the fin
  const nb = VH_geo(),
    sb = VH_geo();
  VH_quad(nb, { r: 1, g: 0.08, b: 0.05 }, 0.9, 0.9, 0.94, 3.46, -5.98, 's');
  VH_quad(nb, { r: 0.05, g: 1, b: 0.3 }, 0.9, 0.9, -0.94, 3.46, -5.98, 's');
  VH_quad(sb, { r: 1, g: 0.1, b: 0.05 }, 1.2, 1.2, 0, 0.58, 0.3, 'u');
  VH_quad(sb, { r: 1, g: 0.1, b: 0.05 }, 1.2, 1.2, 0, 3.52, -5.95, 'u');
  G.nav = VH_build(nb);
  G.strobe = VH_build(sb);
  return (GEO_CACHE[key] = G);
}
function buildHeli(v) {
  const army = !!v.def.army,
    G = (v.armG = HELI_geo(v)),
    N = G.near,
    // military paint is flat (it is made not to shine), civil paint glossy under its clear coat
    paint = AIR_mat(
      'skin',
      army || !Q().env
        ? new THREE.MeshStandardMaterial({ color: v.color, roughness: army ? 0.86 : 0.28, metalness: army ? 0.02 : 0.1 }) // prettier-ignore
        : new THREE.MeshPhysicalMaterial({ color: v.color, roughness: 0.42, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 }), // prettier-ignore
      army ? 2 : v.def.police ? 1 : 0,
    );
  v.paint = paint;
  v.lodCar = true;
  const M = (v.armM = {
    paint: VH_mesh(v.vis, N.paint, paint, true),
    trim: VH_mesh(v.vis, N.trim, CAR_TRIM, true),
  });
  v.heliIn = VH_mesh(v.vis, N.skin, HELI_IN);
  v.heliGlass = VH_mesh(v.vis, N.skin, HELI_GLASS);
  if (G.decal) v.decalMesh = VH_mesh(v.vis, G.decal, VH_MAT.decal);
  if (G.crew) {
    v.pilot = VH_mesh(v.vis, G.crew, VH_MAT.gear);
    v.pilot.visible = false;
  }
  v.rotor = new THREE.Group();
  v.rotor.position.set(0, 3.42, 0.5);
  M.blades = v.rotorBlades = VH_mesh(v.rotor, N.blades, CAR_TRIM, true);
  v.rotorDisc = new THREE.Mesh(
    G.disc,
    new THREE.MeshBasicMaterial({ color: 0x18191b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), // prettier-ignore
  );
  v.rotorDisc.position.y = -0.02;
  v.rotor.add(v.rotorDisc);
  v.vis.add(v.rotor);
  v.tailRotor = new THREE.Group();
  v.tailRotor.position.set(0.24, 2.2, -5.72);
  M.tail = VH_mesh(v.tailRotor, N.tail, CAR_TRIM, true);
  v.vis.add(v.tailRotor);
  v.navGlow = VH_mesh(v.vis, G.nav, VH_MAT.glowNav);
  v.navGlow.visible = false;
  v.strobe = VH_mesh(v.vis, G.strobe, VH_MAT.glowNav);
  v.strobe.visible = false;
  v.seat = { x: 0.35, y: 1.0, z: 0.9 };
  v.hold = { o: v.vis, at: [[0.62, 1.27, 0.98, 0, 0.55, 0.83], [0.35, 1.47, 1.225, 0, 0.95, -0.29]] }; // prettier-ignore
  v.radius = 1.4;
  v.half = 2.2;
}
// burnt out: the glass gone from its frames, the cabin black inside
function AIR_burn(v) {
  const M = v.armM;
  if (v.heliGlass) {
    v.heliGlass.visible = v.heliIn.visible = false;
    M.paint.material = HELI_BURNT;
  } else M.glass.visible = M.skin.visible = false;
  if (v.jetMsl) M.paint.material = M.trim.material = v.jetMsl.material = JET_BURNT;
}

/* ================ the fighter jet: Fort Palmora's, at the west end of the cross road ================
   A single-engine fighter after the real type's proportions: 15 m long and 9.8 m over the wingtip missiles, one
   big intake hung under the cockpit, a body that runs smoothly out into the wings, a one-piece bubble canopy with
   a gold tint, a swept wing thin as a knife, all-moving tailplanes, one tall fin. The cockpit is a real opening in
   the skin (jetHole). Its missiles leave the rails as they are fired, and its wheels go up once it is flying */
const JET_Y = 1.85, // the fuselage's axis above the ground, wheels down
  JET_OPEN = `
bool jetHole(vec3 p) {
  if (p.z < 1.96 || p.z > 4.56 || p.y < ${(JET_Y + 0.3).toFixed(2)}) return false;
  return abs(p.x) < 0.42 * sqrt(max(0.0, 1.0 - pow(abs((p.z - 2.95) / 1.62), 2.4)));
}`;
const JET_W = CAR_cv([[-6.95, 0.58], [-6, 0.66], [-4.5, 0.76], [-3, 0.8], [-1, 0.78], [1, 0.74], [2.5, 0.68], [3.5, 0.62], [4.6, 0.53]]), // prettier-ignore
  JET_T = CAR_cv([[-6.95, 0.56], [-5, 0.66], [-3, 0.7], [-1, 0.72], [1, 0.68], [2.4, 0.56], [3.4, 0.5], [4, 0.45], [4.6, 0.38]]), // prettier-ignore
  JET_B = CAR_cv([[-6.95, -0.6], [-6.2, -0.68], [-5, -0.82], [-3, -0.92], [-1, -0.92], [0.5, -0.82], [1.5, -0.6], [2.5, -0.47], [3.5, -0.45], [4.6, -0.44]]); // prettier-ignore
// [half width, top, middle, bottom, squareness] of the body at z, up and down from JET_Y
function JET_sec(z) {
  if (z > 4.6) {
    const t = Math.min(1, (z - 4.6) / 2.82),
      k = 1 - t ** 1.6,
      c = -0.02 - 0.09 * t;
    return [0.53 * k, c + 0.4 * k, c, c - 0.42 * k, 2.1];
  }
  const c = -0.02 - 0.04 * clamp((2 - z) / 3, 0, 1) * clamp((z + 7) / 2, 0, 1);
  return [JET_W(z), JET_T(z), c, JET_B(z), 2.1 + 0.35 * clamp((z + 7) / 3, 0, 1)];
}
const JET_ZS = [7.42, 7.4, 7.32, 7.15, 6.85, 6.45, 6, 5.55, 5.1, 4.75, 4.45, 4.15, 3.85, 3.55, 3.25, 2.95, 2.65, 2.35, 2.05, 1.7, 1.2, 0.6, -0.2, -1.2, -2.4, -3.7, -5, -6.1, -6.95]; // prettier-ignore
function JET_skinAt(u, v) {
  const x = u * (JET_ZS.length - 1),
    i = Math.min(JET_ZS.length - 2, Math.floor(x)),
    z = JET_ZS[i] + (JET_ZS[i + 1] - JET_ZS[i]) * (x - i),
    [w, t, c, b, p] = JET_sec(z),
    a = (v - 0.25) * Math.PI * 2,
    f = (q) => Math.sign(q) * Math.abs(q) ** (2 / p),
    s = Math.sin(a);
  return [w * f(Math.cos(a)), JET_Y + c + (s > 0 ? t - c : c - b) * f(s), z];
}
const JET_top = (z, x) => {
  const [w, t, c, , p] = JET_sec(z);
  return JET_Y + c + (t - c) * Math.max(0, 1 - Math.abs(x / w) ** p) ** (1 / p);
};
// the canopy's half width and height over the sill along its length
const JET_CW = CAR_cv([[1.85, 0.36], [2.2, 0.42], [2.6, 0.455], [3, 0.465], [3.4, 0.45], [3.8, 0.4], [4.2, 0.31], [4.5, 0.2], [4.72, 0.05]]), // prettier-ignore
  JET_CH = CAR_cv([[1.85, 0.5], [2.2, 0.59], [2.6, 0.67], [3, 0.69], [3.4, 0.62], [3.8, 0.47], [4.2, 0.28], [4.5, 0.12], [4.72, 0.01]]); // prettier-ignore
function JET_canAt(u, v, off = 0) {
  const z = 4.72 - 2.87 * u,
    w = JET_CW(z) + off,
    a = v * Math.PI;
  return [w * Math.cos(a), JET_top(z, w) - 0.012 + (JET_CH(z) + off) * Math.sin(a), z];
}

function JET_mat(kind, m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAirP;\nvarying vec3 vAirN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAirP = position;\nvAirN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAirP;\nvarying vec3 vAirN;' + JET_OPEN)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 p = vAirP;
  if (jetHole(p)) discard;
` +
          (kind === 'in'
            ? ''
            : `  p.y -= ${JET_Y.toFixed(2)};
  float n = normalize(vAirN).y, x = abs(p.x);
  // two greys and a pale belly: the darker one over the back and the wings, soft at its edges
  float wob = sin(p.x * 2.1 + 0.7) * 0.12 + sin(p.x * 5.3) * 0.04;
  float dark = smoothstep(-0.12, 0.3, n) * (1.0 - smoothstep(4.0, 4.14, p.z + wob)) * smoothstep(-4.5, -4.36, p.z + wob);
  dark *= 1.0 - smoothstep(0.86, 0.92, p.y);
  diffuseColor.rgb *= mix(1.0, 0.52, dark) * mix(1.3, 1.0, smoothstep(-0.65, -0.1, n));
  float nose = step(5.52, p.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.125, 0.135), nose);
  // hand-worn: a little uneven, streaks running back, soot round the nozzle
  float w = sin(p.x * 7.0 + p.z * 0.9) * sin(p.y * 6.0 + p.z * 1.7) * 0.5 + 0.5;
  float st = sin(p.x * 31.0 + p.y * 23.0) * sin(p.x * 13.0 - p.y * 17.0) * 0.5 + 0.5;
  diffuseColor.rgb *= 0.92 + 0.1 * w - 0.1 * st * smoothstep(0.1, -0.5, n);
  diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(-6.0, -7.1, p.z) * step(x, 1.1);
  // panel lines: frames round the body; ribs, flaps and leading edges on the wings; the rudder
  float s = 1.0;
  if (p.y > 0.86 && p.z < -1.0) {
    s = min(abs(p.z + 5.64 + (p.y - 0.72) * 0.508), min(abs(p.y - 2.72), abs(p.y - 1.75)));
  } else if (x > 1.12 && p.z > -4.4) {
    float le = 1.25 - (x - 1.2) * 0.836;
    s = min(abs(p.z - le + 0.42 - 0.05 * x), min(abs(x - 1.95), abs(x - 3.0)));
    s = min(s, max(abs(p.z + 1.92), x - 3.6));
    s = min(s, max(abs(x - 3.6), p.z + 1.92));
  } else if (x < 1.1) {
    s = min(min(abs(p.z - 5.52), abs(p.z - 4.84)), min(abs(p.z - 1.55), abs(p.z - 0.3)));
    s = min(s, min(min(abs(p.z + 1.1), abs(p.z + 2.5)), min(abs(p.z + 3.9), abs(p.z + 5.3))));
    s = min(s, abs(p.z + 6.5));
    s = min(s, max(abs(p.y - 0.3), max(p.z - 1.55, -5.3 - p.z)));
    s = min(s, max(abs(p.y + 0.24), max(p.z - 5.52, 1.55 - p.z)));
  }
  float ws = max(fwidth(s), 0.001);
  diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.003, 0.003 + ws * 1.3, s)) * (1.0 - smoothstep(0.02, 0.05, ws));
  // fasteners beside them
  if (ws < 0.006) {
    vec2 r = vec2(s - 0.032, (fract((x + p.y + p.z * 0.6) * 14.0) - 0.5) / 14.0);
    diffuseColor.rgb *= 1.0 - 0.28 * (1.0 - smoothstep(0.004, 0.0065, length(r)));
  }
  // the ring on the left wing's top and the right one's underside
  float q = length(vec2(x - 2.5, p.z + 0.95)), wq = max(fwidth(q), 0.002);
  float ring = (1.0 - smoothstep(0.03, 0.03 + wq, abs(q - 0.33))) + (1.0 - smoothstep(0.17, 0.17 + wq, q));
  diffuseColor.rgb *= 1.0 - 0.42 * min(1.0, ring) * step(0.8, abs(n)) * step(0.0, n * p.x) * step(abs(p.y), 0.2);`) +
          '\n}',
      );
  };
  m.customProgramCacheKey = () => 'jet' + kind;
  return m;
}
const JET_IN = JET_mat('in', new THREE.MeshStandardMaterial({ color: 0x2b2e30, roughness: 0.95, side: THREE.BackSide })), // prettier-ignore
  JET_BURNT = JET_mat('in', new THREE.MeshStandardMaterial({ color: 0x1b1814, roughness: 0.96, side: THREE.DoubleSide })), // prettier-ignore
  // clear with a faint gold tint (the real thing is coated against radar)
  JET_GLASS = new THREE.MeshStandardMaterial({
    color: 0xa8925f,
    transparent: true,
    opacity: 0.36,
    roughness: 0.03,
    metalness: 0.6,
    depthWrite: false,
  });

/* a wing, tail or fin lying flat, root to tip: [out, leading edge, trailing edge, height] at each, th its thickness
   for its length. The section is a real one, blunt in front and sharp behind */
function JET_foil(B, hex, a, b, th, q) {
  const U = q ? [0, 0.25, 0.5, 0.75, 0.965, 0.992, 1] : [0, 0.98, 1],
    mix = (k, t) => a[k] + (b[k] - a[k]) * t;
  BK_sheet(
    B,
    hex,
    (u, v) => {
      const e = u * (U.length - 1),
        i = Math.min(U.length - 2, Math.floor(e)),
        t = U[i] + (U[i + 1] - U[i]) * (e - i),
        s = 0.5 + 0.5 * Math.cos(v * Math.PI * 2),
        c = mix(1, t) - mix(2, t),
        k = i === U.length - 2 ? Math.sqrt(1 - (e - i) ** 2) : 1,
        y = 5 * th * c * k * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1036 * s ** 4); // prettier-ignore
      return [mix(0, t), mix(3, t) + (v < 0.5 ? y : -y), mix(1, t) - c * s];
    },
    {
      nu: U.length - 1,
      nv: q > 1 ? 24 : q ? 16 : 8,
      out: (p) => {
        const t = (p[0] - a[0]) / (b[0] - a[0]);
        return [t > 0.995 ? Math.sign(b[0] - a[0]) : 0, (p[1] - mix(3, t)) * 20, (p[2] - (mix(1, t) + mix(2, t)) / 2) * 0.3]; // prettier-ignore
      },
    },
  );
}
// a missile lying along +z, its middle at the origin. big: the radar-guided kind
function JET_missile(big, q) {
  const K = CAR_kit(),
    L = big ? 1.8 : 1.45,
    r = big ? 0.089 : 0.064,
    W = 0xb9bdbd,
    A = BK_ax([0, 0, 0], [0, 0, 1]);
  CAR_as(K, ARM_K.paint);
  BK_turn(K, 0x55595b, [[-L, 0], [-L, r * 0.8], [-L + 0.02, r]], A, 14); // prettier-ignore
  BK_turn(
    K,
    W,
    [
      [-L + 0.02, r],
      [L - (big ? 0.5 : 0.42), r],
    ],
    A,
    14,
  );
  if (big)
    BK_turn(K, 0xd8d6cb, [[L - 0.5, r], [L - 0.3, r * 0.86], [L - 0.14, r * 0.58], [L - 0.03, r * 0.22], [L, 0]], A, 14); // prettier-ignore
  else {
    BK_turn(K, 0x6d7274, [[L - 0.42, r], [L - 0.1, r * 0.92], [L - 0.07, r * 0.6]], A, 14); // prettier-ignore
    CAR_as(K, ARM_K.glass);
    BK_turn(K, 0x15181c, [[L - 0.07, r * 0.6], [L - 0.02, r * 0.42], [L, 0]], A, 12); // prettier-ignore
    CAR_as(K, ARM_K.paint);
  }
  if (q) {
    // the bands that say what is live inside: yellow the warhead, brown the motor
    for (const [z, c] of [
      [big ? 0.72 : 0.62, 0xb59a2c],
      [big ? -0.35 : -0.25, 0x6a4a2e],
    ]) BK_turn(K, c, [[z, r * 1.01], [z + 0.05, r * 1.01]], A, 14); // prettier-ignore
  }
  const F = CAR_kit();
  CAR_as(F, ARM_K.paint);
  const T = big ? [[-1.35, r], [-1.72, r + 0.21], [-1.79, r + 0.21], [-1.79, r]] : [[-0.98, r], [-1.32, r + 0.2], [-1.44, r + 0.2], [-1.44, r]], // prettier-ignore
    M = big ? [[0.2, r], [-0.06, r + 0.16], [-0.14, r + 0.16], [-0.14, r]] : [[0.98, r], [0.8, r + 0.15], [0.74, r + 0.15], [0.84, r]]; // prettier-ignore
  for (const pts of [T, M]) ARM_plate(F, 0xa9adae, pts, -0.006, 0.006, 0.003);
  const f = CAR_bake(F);
  for (let k = 0; k < 4; k++) ARM_into(K, f, ARM_m(0, 0, 0, 0, 0, Math.PI / 4 + (k * Math.PI) / 2));
  f.dispose();
  return CAR_bake(K);
}
function JET_make(q) {
  BK_LV = q;
  const Y = JET_Y,
    S = CAR_kit(),
    P = CAR_kit(),
    B = CAR_kit(), // fittings
    U = CAR_kit(), // the undercarriage
    C = CAR_kit(), // the canopy
    as = (k, K = B) => CAR_as(K, ARM_K[k] || CAR_K[k]),
    PI = Math.PI,
    W = 0xffffff,
    Z = [0, 0, 1],
    f = (x, p) => Math.sign(x) * Math.abs(x) ** (2 / p);
  BK_sheet(S, W, JET_skinAt, {
    nu: q > 1 ? 64 : q ? 42 : 20,
    nv: q > 1 ? 40 : q ? 26 : 12,
    out: (p) => [p[0], p[1] - Y - JET_sec(p[2])[2], Math.max(0, p[2] - 4.6) * 0.3],
  });
  const sk = CAR_bake(S);
  ARM_into(P, sk, new THREE.Matrix4());
  // the body runs out into the wings, its edges sharp in front (they throw the air over the wing) and back to the tail
  BK_form(P, W, [[3.78, 0.46, 0.16, 0.05], [3.1, 0.66, 0.2, -0.02], [2.3, 0.86, 0.23, -0.06], [1.6, 1.08, 0.25, -0.1], [1.0, 1.32, 0.25, -0.14], [0, 1.45, 0.25, -0.17], [-2, 1.42, 0.22, -0.17], [-3.2, 1.2, 0.17, -0.17], [-4.4, 1.08, 0.11, -0.15], [-6.98, 1.03, 0.045, -0.095]].map(([z, w, t, b]) => [z, w, Y + t, Y + b]), 1.22, { n: q ? 28 : 12, sub: q ? 3 : 1 }); // prettier-ignore
  // the spine behind the canopy, on into the fin's root and the housing over the nozzle
  BK_form(P, W, [[1.9, 0.34, 1.03, 0.4], [1.2, 0.32, 1.0, 0.4], [0, 0.28, 0.95, 0.4], [-2, 0.22, 0.88, 0.4], [-3.6, 0.17, 0.84, 0.4], [-5.6, 0.12, 0.82, 0.4], [-6.9, 0.1, 0.8, 0.45], [-7.3, 0.05, 0.76, 0.6]].map(([z, w, t, b]) => [z, w, Y + t, Y + b]), 2.5, { n: q ? 18 : 8, sub: q ? 3 : 1 }); // prettier-ignore
  CAR_both(P, () => {
    JET_foil(P, W, [1.0, 1.42, -2.62, Y + 0.02], [4.62, -1.61, -2.62, Y + 0.02], 0.042, q);
    JET_foil(P, W, [0.9, -5.15, -7.15, Y - 0.03], [2.8, -6.6, -7.42, Y - 0.3], 0.038, q);
    const K = CAR_kit();
    JET_foil(K, W, [0, -4.2, -5.6, 0], [0.78, -4.62, -5.5, 0], 0.035, q);
    const g = CAR_bake(K);
    ARM_into(P, g, ARM_m(0.44, Y - 0.68, 0, 0, 0, -PI / 2 + 0.27));
    g.dispose();
  });
  {
    const K = CAR_kit();
    JET_foil(K, W, [0.72, -3.35, -6.55, 0], [3.12, -5.98, -7.22, 0], 0.04, q);
    const g = CAR_bake(K);
    ARM_into(P, g, ARM_m(0, Y, 0, 0, 0, PI / 2));
    g.dispose();
  }
  /* the intake: its outside, a rounded lip, the bright throat and the dark behind it, standing off the belly on a
     splitter. The mouth leans, its upper edge ahead */
  const duct = (w, h, yc, z, v, p = 2.7) => {
      const a = (v - 0.25) * 2 * PI,
        y = h * f(Math.sin(a), p);
      return [w * f(Math.cos(a), p), Y + yc + y, z + y * 0.35];
    },
    nv = q > 1 ? 36 : q ? 24 : 12,
    o = (k, yc) => (p) => [p[0] * k, (p[1] - Y - yc) * k * 2, 0];
  BK_sheet(P, W, (u, v) => duct(0.6 + 0.1 * Math.min(1, u * 2), 0.255, -0.79 + 0.22 * u * u, 3.0 - 4.4 * u, v), { nu: q ? 12 : 4, nv, out: o(1, -0.75) }); // prettier-ignore
  if (q) BK_sheet(P, W, (u, v) => { const k = -0.0175 * (1 - Math.cos(u * PI)); return duct(0.6 + k, 0.255 + k, -0.79, 3.0 + 0.028 * Math.sin(u * PI), v); }, { nu: 4, nv, out: Z }); // prettier-ignore
  BK_sheet(P, 0xd6d9db, (u, v) => duct(0.565 - 0.03 * u, 0.22, -0.79, 3.0 - 0.6 * u, v), { nu: 2, nv, out: o(-1, -0.79) }); // prettier-ignore
  as('black');
  BK_sheet(B, 0x0b0c0d, (u, v) => duct((0.535 - 0.1 * u) * (1 - Math.max(0, u - 0.95) * 19.9), 0.22 * (1 - Math.max(0, u - 0.95) * 19.9), -0.79, 2.4 - 1.6 * u, v), { nu: 20, nv: q ? 16 : 8, out: (p) => [-p[0], (Y - 0.79 - p[1]) * 2, 0.3] }); // prettier-ignore
  ARM_box(P, 0xc4c8ca, 0.5, 0.16, 2.2, 0, Y - 0.49, 1.86, 0, 0, 0, 0.02);

  /* the nozzle: fifteen petals round a dark throat, the burner's rings deep inside */
  as('steel');
  const N = BK_ax([0, Y - 0.02, 0], [0, 0, -1]);
  BK_turn(B, 0x4d5053, [[6.9, 0.57], [6.94, 0.595], [7.1, 0.592], [7.13, 0.56]], N, q ? 30 : 12); // prettier-ignore
  BK_turn(B, 0x2b2826, [[7.08, 0.56], [7.45, 0.525], [7.84, 0.445], [7.86, 0.435], [7.5, 0.43], [7.05, 0.42], [6.5, 0.48]], N, q ? 30 : 12); // prettier-ignore
  if (q)
    for (let k = 0; k < 15; k++) {
      const pt = (e, z, r) => {
        const a = ((k + e) / 15) * 2 * PI;
        return [Math.cos(a) * r, Y - 0.02 + Math.sin(a) * r, -z];
      };
      const R = [[7.13, 0.577], [7.32, 0.562], [7.52, 0.535], [7.86, 0.462]]; // prettier-ignore
      for (let i = 0; i < 3; i++)
        for (const [e0, e1] of [
          [0.07, 0.5],
          [0.5, 0.93],
        ]) {
          const n = (e) => {
            const a = ((k + e) / 15) * 2 * PI;
            return CAR_unit([Math.cos(a), Math.sin(a), -0.15 - i * 0.05]);
          };
          CAR_quad(B, [pt(e0, ...R[i]), pt(e0, ...R[i + 1]), pt(e1, ...R[i + 1]), pt(e1, ...R[i])], [n(e0), n(e0), n(e1), n(e1)], i < 2 ? 0x56524e : 0x443f3b); // prettier-ignore
        }
    }
  as('black');
  BK_turn(
    B,
    0x080706,
    [
      [-6.52, 0.49],
      [-6.521, 0],
    ],
    BK_ax([0, Y - 0.02, 0], Z),
    16,
  );
  BK_turn(
    B,
    0x080706,
    [
      [6.52, 0.49],
      [6.519, 0],
    ],
    BK_ax([0, Y - 0.02, 0], [0, 0, -1]),
    16,
  );
  if (q) for (const r of [0.14, 0.3]) BK_turn(B, 0x3a2e25, [[6.6, r - 0.02], [6.64, r - 0.02], [6.64, r + 0.02], [6.6, r + 0.02]], N, 18); // prettier-ignore

  /* the cockpit: seat, panel under its hood, head-up display, stick and throttle */
  as('black');
  ARM_box(B, 0x141618, 0.8, 0.02, 2.6, 0, Y + 0.16, 3.2, 0, 0, 0, 0.004);
  as('cloth');
  BK_box(B, 0x3b4034, 0.4, 0.86, 0.13, 0.04, 0, Y + 0.55, 2.5, -0.3);
  as('black');
  BK_box(B, 0x24272a, 0.44, 0.24, 0.17, 0.03, 0, Y + 0.97, 2.32, -0.3);
  if (q) {
    CAR_both(B, () => {
      ARM_box(B, 0x2e3134, 0.035, 1.05, 0.12, 0.215, Y + 0.55, 2.42, -0.3, 0, 0, 0.01);
    });
    // the panel: two square screens, the keypad between them, the horizon ball and a row of dials below
    const at = (y) => 3.632 + (y - 0.36) * 0.12,
      face = (hex, w, h, x, y, d, c = 0.002) =>
        ARM_box(B, hex, w, h, 0.008, x, Y + y, at(y) - d, 0.12, 0, 0, c),
      dial = (x, y, r, hex) => {
        const A = BK_ax([x, Y + y, at(y)], [0, 0.12, -1]);
        as('steel');
        BK_turn(B, 0x3c3f42, [[0, r], [0.012, r], [0.012, r * 0.84]], A, 14); // prettier-ignore
        as('glass');
        BK_turn(B, hex, [[0.006, r * 0.86], [0.0065, 0]], A, 14); // prettier-ignore
        as('black');
      };
    ARM_box(B, 0x202326, 0.76, 0.46, 0.03, 0, Y + 0.36, 3.65, 0.12, 0, 0, 0.01);
    for (const x of [-0.2, 0.2]) {
      face(0x0c0d0e, 0.2, 0.2, x, 0.435, 0.002, 0.004);
      as('glass');
      face(0x0a2a20, 0.145, 0.145, x, 0.435, 0.0045);
      as('black');
      for (let k = 0; k < 5; k++)
        for (const [i, j] of [[k * 0.03 - 0.06, 0.086], [k * 0.03 - 0.06, -0.086], [0.086, k * 0.03 - 0.06], [-0.086, k * 0.03 - 0.06]]) face(0x55595b, 0.014, 0.012, x + i, 0.435 + j, 0.006); // prettier-ignore
      // what they show: a radar sweep's grid, a map's track
      for (const e of [-0.045, 0, 0.045]) {
        face(0x2c9c68, 0.13, 0.002, x, 0.435 + e, 0.0065, 0);
        face(0x2c9c68, 0.002, 0.13, x + e, 0.435, 0.0065, 0);
      }
      face(0xd8e07a, 0.012, 0.012, x + (x < 0 ? 0.02 : -0.03), 0.46, 0.0075, 0);
    }
    face(0x111314, 0.13, 0.13, 0, 0.5, 0.004, 0.004);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) face(0x6b7073, 0.026, 0.024, (i - 1) * 0.036, 0.5 + (j - 1) * 0.034, 0.011);
    dial(0, 0.355, 0.062, 0x3f6c8e);
    face(0x5a3d22, 0.088, 0.032, 0, 0.335, 0.0105, 0);
    face(0xf0f0e6, 0.09, 0.0035, 0, 0.353, 0.0115, 0);
    for (const x of [-0.29, -0.17, 0.17, 0.29]) {
      dial(x, 0.27, 0.042, 0x0b0d0e);
      face(0xe9e6da, 0.004, 0.034, x, 0.284, 0.0115, 0);
    }
    ARM_box(B, 0x1c1f21, 0.17, 0.24, 0.3, 0, Y + 0.2, 3.5, -0.2, 0, 0, 0.02);
    CAR_both(B, () => {
      // the shelves of switches down each side
      ARM_box(B, 0x24272a, 0.22, 0.05, 1.05, 0.37, Y + 0.36, 3.1, 0, 0, 0, 0.012);
      for (let i = 0; i < 6; i++)
        for (const x of [0.31, 0.37]) VH_box(B, i % 3 ? 0x7b8082 : 0xa33a2a, 0.012, 0.022, 0.012, x, Y + 0.39, 2.72 + i * 0.065); // prettier-ignore
    });
    as('paint');
    BK_pipe(
      B,
      0xc79a1e,
      [
        [-0.05, Y + 0.3, 2.93],
        [0, Y + 0.38, 2.96],
        [0.05, Y + 0.3, 2.93],
      ],
      0.012,
      { n: 6, sub: 3 },
    ); // the handle that fires the seat // prettier-ignore
    as('black');
    BK_box(B, 0x111213, 0.04, 0.13, 0.05, 0.012, -0.33, Y + 0.5, 3.3, 0.2);
    BK_box(B, 0x111213, 0.05, 0.07, 0.12, 0.015, 0.34, Y + 0.47, 3.25, 0.1);
    // the head-up display: its box on the hood, two posts and the glass they hold
    ARM_box(B, 0x1a1c1e, 0.17, 0.07, 0.24, 0, Y + 0.635, 3.76, 0, 0, 0, 0.012);
    for (const e of [-1, 1])
      ARM_box(B, 0x1d1f21, 0.008, 0.18, 0.02, e * 0.088, Y + 0.745, 3.835, 0.5, 0, 0, 0.003);
    const gl = (y, x) => [x, Y + y, 3.835 + (y - 0.745) * 0.546],
      gn = [0, 0.48, -0.877];
    CAR_quad(C, [gl(0.665, -0.084), gl(0.665, 0.084), gl(0.825, 0.084), gl(0.825, -0.084)], [gn, gn, gn, gn], W); // prettier-ignore
  }
  as('black');
  BK_form(B, 0x16181a, [[4.5, 0.16, 0.43, 0.36], [4.38, 0.24, 0.47, 0.36], [4.15, 0.315, 0.54, 0.36], [3.9, 0.365, 0.6, 0.4], [3.68, 0.39, 0.615, 0.565], [3.57, 0.385, 0.605, 0.588]].map(([z, w, t, b]) => [z, w, Y + t, Y + b]), 2.6, { n: 14, sub: 2 }); // prettier-ignore
  // the canopy, its sills and the frame between its two pieces of glass
  BK_sheet(C, W, (u, v) => JET_canAt(u, v), { nu: q ? 24 : 8, nv: q ? 20 : 8, out: (p) => [p[0], p[1] - Y - 0.4, 0.2] }); // prettier-ignore
  as('paint');
  const FR = 0x3c4146;
  if (q) {
    CAR_both(B, () => BK_pipe(B, FR, Array.from({ length: 12 }, (_, i) => JET_canAt(i / 11, 0, 0.004)), 0.02, { n: 7, sub: 1 })); // prettier-ignore
    for (const [u, r] of [[0.84, 0.024], [0.995, 0.026]]) BK_pipe(B, FR, Array.from({ length: 13 }, (_, i) => JET_canAt(u, i / 12, 0.003)), r, { n: 7, sub: 1 }); // prettier-ignore
  } else BK_pipe(B, FR, Array.from({ length: 7 }, (_, i) => JET_canAt(0.84, i / 6, 0.003)), 0.026, { n: 5, sub: 1 }); // prettier-ignore

  /* outside fittings */
  as('steel');
  BK_pipe(B, 0x9aa0a4, [[0, Y - 0.11, 7.36], [0, Y - 0.115, 7.7], [0, Y - 0.12, 8.02]], [0.026, 0.017, 0.009], { n: 8, sub: 1 }); // prettier-ignore
  if (q) {
    // the gun's port, its blackened trough; the small probes; fuel dump, tail light, aerials and strip lights
    BK_turn(B, 0x2a2b2c, [[-0.3, 0.05], [0.1, 0.05], [0.1, 0.036], [0.02, 0.034]], BK_ax([0.6, Y + 0.2, 3.05], Z), 12); // prettier-ignore
    as('black');
    ARM_box(B, 0x0e0e0e, 0.02, 0.07, 0.3, 0.635, Y + 0.2, 2.72, 0, 0.1, 0, 0.004);
    for (const z of [2.2, 2.32, 2.44])
      ARM_box(B, 0x0e0e0e, 0.014, 0.09, 0.05, 0.7, Y + 0.2, z, 0, 0.1, 0.35, 0.003);
    as('paint');
    for (const [y, z] of [[JET_top(5.3, 0) + 0.02, 5.3], [Y + 0.98, 0.35]]) ARM_plate(B, 0xb9bdbf, [[z + 0.12, y - 0.05], [z - 0.16, y - 0.05], [z - 0.18, y + 0.13], [z - 0.06, y + 0.13]], -0.008, 0.008, 0.003); // prettier-ignore
    const G = 0xa9b48a;
    for (const s of [-1, 1]) {
      ARM_box(B, G, 0.012, 0.045, 0.62, s * (JET_sec(4.95)[0] + 0.001), Y + 0.02, 4.95, 0, s * 0.1, 0, 0.004);
      ARM_box(B, G, 0.012, 0.045, 0.7, s * 0.034, Y + 2.52, -6.35, 0, 0, 0, 0.004);
    }
    // the intake's camera pod and the lights at its lip
    as('paint');
    const A = BK_ax([-0.76, Y - 0.86, 0], Z);
    BK_turn(B, 0x6e747a, [[0.55, 0], [0.6, 0.08], [0.85, 0.135], [2.3, 0.135], [2.42, 0.12]], A, 18); // prettier-ignore
    as('glass');
    BK_turn(B, 0x15100c, [[2.42, 0.12], [2.55, 0.085], [2.6, 0]], A, 16); // prettier-ignore
    as('paint');
    ARM_box(B, 0x6e747a, 0.16, 0.06, 1.3, -0.68, Y - 0.72, 1.55, 0, 0, 0.6, 0.015);
    as('glass');
    for (const s of [-1, 1])
      VH_ell(B, s > 0 ? 0xb02418 : 0x1d8f52, 0.02, 0.035, 0.06, s * 0.612, Y - 0.76, 2.72);
    VH_ell(B, 0xe6e2d6, 0.03, 0.03, 0.05, 0, Y + 0.8, -7.28);
  }
  // under the wings: a pylon with a missile, a fuel tank inboard of it, a rail on the tip
  as('paint');
  CAR_both(B, () => {
    ARM_box(B, 0x7d848a, 0.11, 0.1, 2.5, 4.68, Y + 0.02, -1.75, 0, 0, 0, 0.02);
    ARM_plate(B, 0x7d848a, [[-0.35, Y - 0.03], [-2.2, Y - 0.03], [-2.0, Y - 0.38], [-0.05, Y - 0.38]], 2.95, 3.05, 0.015); // prettier-ignore
    ARM_plate(B, 0x7d848a, [[0.55, Y - 0.05], [-1.9, Y - 0.05], [-1.6, Y - 0.36], [0.75, Y - 0.36]], 1.95, 2.07, 0.02); // prettier-ignore
    const A = BK_ax([2.01, Y - 0.64, 0], Z);
    BK_turn(B, 0x959ca1, [[-3.1, 0], [-3.05, 0.03], [-2.6, 0.14], [-1.9, 0.26], [-1.2, 0.315], [-0.4, 0.33], [0.9, 0.33], [1.5, 0.29], [2.0, 0.21], [2.35, 0.11], [2.52, 0.03], [2.54, 0]], A, q ? 22 : 9); // prettier-ignore
    if (q) {
      for (const z of [-1.1, 0.75])
        BK_turn(
          B,
          0x70777c,
          [
            [z, 0.331],
            [z + 0.012, 0.331],
          ],
          A,
          22,
        );
      for (const t of [-1, 1]) ARM_plate(B, 0x959ca1, [[-2.1, Y - 0.64], [-2.55, Y - 0.64 + t * 0.34], [-2.85, Y - 0.64 + t * 0.34], [-2.8, Y - 0.64]], 1.996, 2.024, 0.006); // prettier-ignore
    }
  });
  if (q) {
    // the number on the fin, and a small one by the nose
    for (const s of [-1, 1]) {
      ARM_num(B, 0x2b3034, '26-074', 0.26, ARM_m(s * 0.063, Y + 1.36, -5.35, 0, (s * PI) / 2, 0));
      ARM_num(B, 0x2b3034, '074', 0.17, ARM_m(s * (JET_sec(4.35)[0] + 0.012), Y + 0.1, 4.35, -0.1, s * (PI / 2 - 0.06), 0)); // prettier-ignore
    }
  }

  /* the undercarriage, as it stands on the ground: white legs, wells and doors as on the real one */
  const wheel = (r, w, x, y, z) => {
    as('rubber', U);
    BK_turn(U, 0x17181a, [[-w / 2, r * 0.6], [-w / 2, r * 0.86], [-w * 0.33, r * 0.98], [0, r], [w * 0.33, r * 0.98], [w / 2, r * 0.86], [w / 2, r * 0.6]], BK_ax([x, y, z]), q ? 26 : 10); // prettier-ignore
    as('paint', U);
    for (const s of [-1, 1]) BK_turn(U, 0xcfd2d3, [[w * 0.44, r * 0.61], [w * 0.36, r * 0.52], [w * 0.3, r * 0.3], [w * 0.52, r * 0.24], [w * 0.52, 0]], BK_ax([x, y, z], [s, 0, 0]), q ? 18 : 8); // prettier-ignore
  };
  const LG = 0xd5d8d8;
  as('paint', U);
  BK_pipe(U, LG, [[0, 0.85, 2.12], [0, 0.62, 2.22], [0, 0.42, 2.3]], [0.058, 0.055, 0.04], { n: 10, sub: 1, straight: 1 }); // prettier-ignore
  BK_pipe(
    U,
    LG,
    [
      [0, 0.44, 2.29],
      [0.075, 0.36, 2.33],
      [0.082, 0.23, 2.36],
    ],
    0.024,
    { n: 7, sub: 3 },
  );
  BK_pipe(
    U,
    LG,
    [
      [0, 0.44, 2.29],
      [-0.075, 0.36, 2.33],
      [-0.082, 0.23, 2.36],
    ],
    0.024,
    { n: 7, sub: 3 },
  );
  BK_pipe(
    U,
    LG,
    [
      [0, 0.84, 1.4],
      [0, 0.6, 2.2],
    ],
    0.026,
    { n: 7, sub: 1 },
  );
  ARM_box(U, LG, 0.03, 0.42, 0.95, -0.24, 0.66, 1.75, 0, 0, 0.12, 0.008);
  wheel(0.23, 0.13, 0, 0.23, 2.36);
  if (q) {
    as('steel', U);
    for (const s of [-1, 1]) BK_turn(U, 0x4a4d4f, [[-0.05, 0.03], [0.02, 0.065], [0.03, 0.06]], BK_ax([s * 0.1, 0.62, 2.27], Z), 12); // prettier-ignore
    as('glass', U);
    for (const s of [-1, 1])
      BK_turn(
        U,
        0xe9e7dc,
        [
          [0.025, 0.058],
          [0.035, 0],
        ],
        BK_ax([s * 0.1, 0.62, 2.27], Z),
        12,
      );
    as('black', U);
    ARM_box(U, 0x1b1d1e, 0.4, 0.02, 1.1, 0, 0.826, 1.8, 0, 0, 0, 0.004);
  }
  for (const s of [-1, 1]) {
    as('paint', U);
    BK_pipe(U, LG, [[s * 0.5, 1.02, -0.85], [s * 0.86, 0.7, -1.05], [s * 1.06, 0.4, -1.2]], [0.062, 0.058, 0.05], { n: 10, sub: 1, straight: 1 }); // prettier-ignore
    BK_pipe(
      U,
      LG,
      [
        [s * 0.45, 1.0, -1.75],
        [s * 0.98, 0.48, -1.22],
      ],
      0.032,
      { n: 8, sub: 1 },
    );
    BK_pipe(
      U,
      LG,
      [
        [s * 0.52, 1.0, -0.4],
        [s * 0.94, 0.54, -1.08],
      ],
      0.026,
      { n: 8, sub: 1 },
    );
    BK_pipe(
      U,
      LG,
      [
        [s * 1.02, 0.36, -1.2],
        [s * 1.16, 0.35, -1.2],
      ],
      0.05,
      { n: 8, sub: 1 },
    );
    ARM_box(U, LG, 0.03, 0.62, 1.35, s * 0.86, 0.86, -1.35, 0, 0, s * 0.75, 0.01);
    wheel(0.35, 0.2, s * 1.2, 0.35, -1.2);
    if (q) {
      as('black', U);
      BK_pipe(U, 0x1a1b1c, [[s * 0.56, 1.0, -0.95], [s * 0.86, 0.76, -1.0], [s * 1.08, 0.4, -1.12]], 0.01, { n: 5, sub: 3 }); // prettier-ignore
      ARM_box(U, 0x1b1d1e, 0.5, 0.02, 1.5, s * 0.42, 0.95, -1.2, 0, 0, s * 0.12, 0.004);
    }
  }
  /* what hangs on the rails, in one piece whose length says how many are left (the wingtips' go first) */
  const M = CAR_kit(),
    small = JET_missile(false, q),
    large = JET_missile(true, q);
  for (const [g, x, y, z] of [
    [large, -3.0, -0.48, -1.0],
    [large, 3.0, -0.48, -1.0],
    [small, -4.82, 0.02, -1.4],
    [small, 4.82, 0.02, -1.4],
  ]) ARM_into(M, g, ARM_m(x, Y + y, z, 0, 0, 0)); // prettier-ignore
  small.dispose();
  large.dispose();
  const all = CAR_bake(M),
    msl = [0, 1, 2, 3, 4].map((n) => {
      const g = new THREE.BufferGeometry(),
        c = all.attributes.position.count;
      for (const k in all.attributes) g.setAttribute(k, all.attributes[k]);
      g.boundingSphere = all.boundingSphere;
      g.setDrawRange(
        0,
        n < 3 ? n * large.attributes.position.count : c - (4 - n) * small.attributes.position.count,
      );
      return g;
    });
  BK_LV = 2;
  return { skin: sk, paint: CAR_bake(P), trim: CAR_bake(B), glass: CAR_bake(C), legs: CAR_bake(U), msl };
}
function JET_build() {
  const q = Math.max(1, BOD_Q()),
    key = 'jet|' + q;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const G = { near: JET_make(q), far: (GEO_CACHE['jetF'] = GEO_CACHE['jetF'] || JET_make(0)) },
    H = Math.PI / 2;
  // the afterburner: a pale core in a long orange flame, only at full power
  G.flame = new THREE.ConeGeometry(0.4, 2.6, 14, 1, true).rotateX(-H).translate(0, 0, -1.3);
  G.core = new THREE.ConeGeometry(0.26, 1.1, 12, 1, true).rotateX(-H).translate(0, 0, -0.55);
  // its pilot: helmet and visor, oxygen mask and hose, a sage flight suit and harness
  const B = VH_geo();
  VH_pilotAdd(B, 0, JET_Y - 0.22, 2.86, 0x6b6f55, 0xc4c8cb);
  G.pilot = VH_build(B);
  // red on the left (+x), green on the right, by the intake and on the wingtips; a strobe on the fin
  const nb = VH_geo(),
    sb = VH_geo();
  for (const [x, y, z] of [
    [0.66, -0.76, 2.72],
    [4.9, 0.02, -0.4],
  ]) {
    VH_quad(nb, { r: 1, g: 0.08, b: 0.05 }, 0.9, 0.9, x, JET_Y + y, z, 's');
    VH_quad(nb, { r: 0.05, g: 1, b: 0.3 }, 0.9, 0.9, -x, JET_Y + y, z, 's');
  }
  VH_quad(sb, 1, 1.4, 1.4, 0, JET_Y + 3.15, -6.7, 's');
  VH_quad(sb, 1, 1.4, 1.4, 0, JET_Y + 3.15, -6.7, 'b');
  G.nav = VH_build(nb);
  G.strobe = VH_build(sb);
  return (GEO_CACHE[key] = G);
}
// the plume a soft orange (blended normally: added on a bright sky it went to a white spike), the core hot
const JET_FLAME = new THREE.MeshBasicMaterial({
  color: 0xff8a36,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const JET_CORE = new THREE.MeshBasicMaterial({
  color: 0xffd9a0,
  transparent: true,
  opacity: 0.75,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
function buildJet(v) {
  const G = (v.armG = JET_build()),
    N = G.near,
    paint = JET_mat('skin', new THREE.MeshStandardMaterial({ color: v.color, vertexColors: true, roughness: 0.62, metalness: 0.15 })); // prettier-ignore
  v.paint = paint;
  v.lodCar = true;
  v.armM = {
    paint: VH_mesh(v.vis, N.paint, paint, true),
    trim: VH_mesh(v.vis, N.trim, CAR_TRIM, true),
    skin: VH_mesh(v.vis, N.skin, JET_IN),
    glass: VH_mesh(v.vis, N.glass, JET_GLASS),
    legs: VH_mesh(v.vis, N.legs, CAR_TRIM, true),
  };
  v.jetMsl = VH_mesh(v.vis, N.msl[4], CAR_TRIM, true);
  v.legsUp = 0;
  // an air force pilot in the seat, shown when one is flying it
  v.pilot = VH_mesh(v.vis, G.pilot, VH_MAT.gear);
  v.pilot.visible = false;
  v.ab = new THREE.Mesh(G.flame, JET_FLAME);
  v.ab.add(new THREE.Mesh(G.core, JET_CORE));
  v.ab.position.set(0, JET_Y, -7.9);
  v.ab.visible = false;
  v.vis.add(v.ab);
  v.navGlow = VH_mesh(v.vis, G.nav, VH_MAT.glowNav);
  v.navGlow.visible = false;
  v.strobe = VH_mesh(v.vis, G.strobe, VH_MAT.glowNav);
  v.strobe.visible = false;
  v.seat = { x: 0, y: JET_Y - 0.22, z: 2.88 };
  v.hold = { o: v.vis, at: [[0.34, JET_Y + 0.49, 3.25, -0.6, 0.8, 0], [-0.33, JET_Y + 0.51, 3.3, 0, 1, 0.2]] }; // prettier-ignore
  v.radius = 2;
  v.half = 6;
  v.gearH = 0;
}
function JET_tick(v, dt) {
  v.pilot.visible = v.driver === 'ai' && !v.dead;
  // the afterburner lights at full power, flickering and stretching out as the throttle goes to the stop
  const on = !v.dead && (v.thr || 0) > 0.88;
  v.ab.visible = on;
  if (on) {
    const k = 0.85 + Math.random() * 0.3;
    v.ab.scale.set(k, k, 0.7 + ((v.thr - 0.88) / 0.12) * 0.5 * k);
  }
  // the rails: bare where a missile has gone
  const left = v.jw ? v.jw.msl : v.ai && v.ai.fighter ? FTR.msl : 4,
    g = v.armG[v.lodCar ? 'near' : 'far'].msl[clamp(left, 0, 4)];
  if (v.jetMsl.geometry !== g) v.jetMsl.geometry = g;
  // the wheels fold up into the belly after take-off, and come down for a landing: low, slowing, the power back
  if (v.dead) return;
  let up = 0;
  if (!v.ground) {
    const agl = v.pos.y - (isWater(v.pos.x, v.pos.z) ? WATER_Y : groundAt(v.pos.x, v.pos.z, v.pos.y));
    up =
      agl > 6 && (v.legsUp > 0.5 ? !(agl < 45 && v.thr < 0.6 && v.vel.y < 1) : v.vel.y > 0 || agl > 60)
        ? 1
        : 0;
  }
  if (v.legsUp === up) return;
  v.legsUp = up > v.legsUp ? Math.min(1, v.legsUp + dt / 1.4) : Math.max(0, v.legsUp - dt / 1.1);
  if (v.ground) v.legsUp = 0;
  const m = v.armM.legs,
    s = 1 - v.legsUp;
  m.visible = s > 0.02;
  m.scale.y = Math.max(0.02, s);
  m.position.y = 0.95 * (1 - s);
}
