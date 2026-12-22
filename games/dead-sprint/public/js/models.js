// Who and what you see in Dead Sprint: survivors in fighting gear, the infected (runner, brute, leaper), the guns in
// your hands and theirs, and the rescue helicopter. The people come from human.js, the machines from cars.js.
import { ZOMBIE_TYPES, clamp, lerp } from './logic.js';

const { kit, KIND } = HUMAN;
const { TM, SPH, CAPG, TOR, loft } = kit;
const V3 = THREE.Vector3;
const SMALL = REAL.LOW;

function makeNameTag(text, color = '#4ade80') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 52;
  const ctx = c.getContext('2d');
  // plain lettering with a soft dark edge, no plate
  const t = String(text || '').slice(0, 14);
  ctx.font = '700 25px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#eeeae1';
  ctx.fillText(t, 128, 24);
  ctx.fillText(t, 128, 24);
  ctx.fillStyle = color;
  const w = Math.min(200, ctx.measureText(t).width);
  ctx.fillRect(128 - w / 2, 41, w, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
  sp.scale.set(1.25, 0.255, 1);
  return sp;
}

/* ---------------- guns ---------------- */
const once = new Map();
const keep = (key, make) => {
  if (!once.has(key)) once.set(key, make());
  return once.get(key);
};
/** Close-up surfaces, worked out from the shape itself: steel rubbed bright on its edges and scratched, moulded
    grips with a fine grain, woven cloth with creases, dead skin. Gone by the time it would be too small to see. */
function worn(p, kind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
#define W_${kind.toUpperCase()}
varying vec3 vO;
float wH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float wN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( wH( i ), wH( i + vec3( 1, 0, 0 ) ), f.x ), mix( wH( i + vec3( 0, 1, 0 ) ), wH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( wH( i + vec3( 0, 0, 1 ) ), wH( i + vec3( 1, 0, 1 ) ), f.x ), mix( wH( i + vec3( 0, 1, 1 ) ), wH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float wBump() {
#if defined( W_CLOTH )
  float w = sin( ( vO.x + vO.y ) * 2600.0 ) * sin( vO.z * 2600.0 );
  return w * 0.00022 + ( wN( vO * vec3( 70.0, 70.0, 34.0 ) ) + wN( vO * 150.0 ) * 0.4 ) * 0.0042;
#elif defined( W_POLY )
  return wN( vO * 1500.0 ) * 0.00022;
#elif defined( W_SKIN )
  return wN( vO * vec3( 420.0, 420.0, 160.0 ) ) * 0.0006 + wN( vO * 90.0 ) * 0.0022;
#else
  return wN( vO * vec3( 900.0, 900.0, 120.0 ) ) * 0.00006;
#endif
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float wNear = 1.0 - smoothstep( 0.0009, 0.0028, length( fwidth( vO ) ) );
float wDirt = wN( vO * 46.0 ) * 0.6 + wN( vO * 170.0 ) * 0.4;
float wEdge = 0.0;
#if defined( W_CLOTH )
diffuseColor.rgb *= mix( 1.0, 0.62 + 0.6 * wDirt, 0.8 ) * ( 1.0 + 0.16 * wNear * sin( ( vO.x + vO.y ) * 2600.0 ) * sin( vO.z * 2600.0 ) );
#elif defined( W_SKIN )
diffuseColor.rgb *= mix( vec3( 1.05, 1.0, 0.9 ), vec3( 0.5, 0.42, 0.42 ), smoothstep( 0.42, 0.78, wDirt ) );
#else
vec3 gN = normalize( vNormal );
float cur = length( fwidth( gN ) ) / max( 1e-5, length( fwidth( vViewPosition ) ) );
wEdge = smoothstep( 60.0, 240.0, cur ) * smoothstep( 0.42, 0.74, wN( vO * 70.0 ) * 0.42 + wN( vO * 310.0 ) * 0.34 + wN( vO * 900.0 ) * 0.34 ) * wNear;
float scr = smoothstep( 0.8, 0.9, wN( vO * vec3( 60.0, 900.0, 34.0 ) + 5.0 ) ) * wNear;
diffuseColor.rgb *= 0.74 + 0.5 * wDirt;
#ifdef W_STEEL
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.33, 0.32, 0.3 ), clamp( wEdge * 0.42 + scr * 0.2, 0.0, 1.0 ) );
#else
diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 2.2 + 0.015, clamp( wEdge * 0.55 + scr * 0.18, 0.0, 1.0 ) );
#endif
#endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp( roughnessFactor + ( wDirt - 0.5 ) * 0.34 - wEdge * 0.14, 0.06, 1.0 );`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if ( wNear > 0.01 ) {
  float h0 = wBump();
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float dt = dot( sx, r1 );
  vec3 gr = sign( dt ) * ( dFdx( h0 ) * r1 + dFdy( h0 ) * r2 );
  normal = normalize( mix( normal, normalize( abs( dt ) * normal - gr ), wNear ) );
}`,
      );
  };
  m.customProgramCacheKey = () => `worn-${kind}`;
  return m;
}
const M = {
  steel: worn({ roughness: 0.44, metalness: 0.72, envMapIntensity: 1.6 }, 'steel'),
  poly: worn({ roughness: 0.66, metalness: 0.04 }, 'poly'),
  cloth: worn({ roughness: 0.95, metalness: 0 }, 'cloth'),
  skin: worn({ roughness: 0.62, metalness: 0 }, 'skin'),
  lens: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.04,
    metalness: 0.4,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
  dot: new THREE.MeshBasicMaterial({ color: 0xff2a18, toneMapped: false }),
  glass: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.05,
    metalness: 0.9,
    envMapIntensity: 1.6,
  }),
};
/** A box with rounded edges, r round. */
function rbox(b, m, x, y, z, w, h, d, color, r = 0.006, rx = 0, ry = 0, rz = 0) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const g = keep(`rb${w}|${h}|${d}|${r}`, () => {
    const q = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
    const p = q.attributes.position;
    const n = q.attributes.normal;
    const v = new V3();
    const inn = (t, s) => (Math.abs(t) > 0.4 ? Math.sign(t) * (s / 2) : Math.sign(t) * (s / 2 - r));
    for (let i = 0; i < p.count; i++) {
      v.set(inn(p.getX(i), w), inn(p.getY(i), h), inn(p.getZ(i), d));
      const c = new V3(
        clamp(v.x, r - w / 2, w / 2 - r),
        clamp(v.y, r - h / 2, h / 2 - r),
        clamp(v.z, r - d / 2, d / 2 - r),
      );
      const k = v.clone().sub(c).normalize();
      n.setXYZ(i, k.x, k.y, k.z);
      c.addScaledVector(k, r);
      p.setXYZ(i, c.x, c.y, c.z);
    }
    return q;
  });
  b.geo(m, g, color, x, y, z, ry, rx, rz);
}
/** A flat plate cut to an outline [z, y][] and w thick across x, with bevelled edges. */
function plate(b, m, pts, w, color, bevel = 0.004, x = 0) {
  const g = keep(`pl${JSON.stringify(pts)}${w}${bevel}`, () => {
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    s.closePath();
    const q = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.001, w - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      curveSegments: 1,
    });
    q.translate(0, 0, -w / 2 + bevel);
    q.rotateY(-Math.PI / 2); // the outline's first axis is z, its thickness x
    return q;
  });
  b.geo(m, g, color, x);
}
/** A tube along z from z0 (back) to z1 (front, negative). */
const tube = (b, m, x, y, z0, z1, r, color, seg = 16, r2 = r) =>
  b.cyl(m, x, y, (z0 + z1) / 2, r2, r, Math.abs(z1 - z0), color, seg, Math.PI / 2);

const INK = '#2a2d30';
const GUN = '#43474b';
const RUB = '#2a2b2d';
const TAN = '#6f6450';
/** A pistol grip under (y, z) and the guard round the trigger in front of it. */
function grip(b, y, z, color = RUB) {
  plate(
    b,
    M.poly,
    [
      [z - 0.018, y],
      [z + 0.03, y],
      [z + 0.055, y - 0.095],
      [z + 0.012, y - 0.108],
      [z - 0.01, y - 0.05],
    ],
    0.03,
    color,
    0.006,
  );
  b.bar(M.steel, [0, y - 0.034, z - 0.018], [0, y - 0.034, z - 0.075], 0.003, INK, 6);
  b.bar(M.steel, [0, y - 0.034, z - 0.075], [0, y, z - 0.085], 0.003, INK, 6);
  b.bar(M.steel, [0, y, z - 0.042], [0, y - 0.024, z - 0.05], 0.003, '#8a8d90', 6);
}
const rail = (b, y, z0, z1, w = 0.02) => {
  b.box(M.steel, 0, y, (z0 + z1) / 2, w, 0.006, Math.abs(z1 - z0), INK);
  const n = Math.round(Math.abs(z1 - z0) / 0.01);
  for (let i = 0; i < n; i += 2) b.box(M.steel, 0, y + 0.0045, z0 - (i + 0.5) * 0.01, w, 0.004, 0.0062, INK);
};
const labels = new Map();
/** Lettering cut into the metal, on the left (side -1) or right of a gun: white-filled, a little worn. */
function label(b, text, side, y, z, w, x) {
  if (!labels.has(text)) {
    const t = REAL.canvas(256, 48, (g, W, H) => {
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(206,203,194,.72)';
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      text.split('|').forEach((l, i, a) => {
        g.font = `600 ${a.length > 1 ? 18 : 26}px "Arial Narrow", Arial, sans-serif`;
        g.fillText(l, W / 2, (H * (i + 0.5)) / a.length, W - 8);
      });
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) {
        g.globalAlpha = REAL.hash(i, 3) * 0.8;
        g.fillRect(REAL.hash(i, 1) * W, REAL.hash(i, 2) * H, 1 + REAL.hash(i, 4) * 4, 1);
      }
    });
    labels.set(
      text,
      new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
  }
  const h = (w * 48) / 256;
  const q = side * x;
  const f = side < 0 ? -1 : 1; // reads left to right from its own side
  b.quad(
    labels.get(text),
    [q, y - h / 2, z + (f * w) / 2],
    [q, y - h / 2, z - (f * w) / 2],
    [q, y + h / 2, z - (f * w) / 2],
    [q, y + h / 2, z + (f * w) / 2],
    '#ffffff',
  );
}
/** A screw or pin head standing on the side of a gun. */
const pin = (b, side, x, y, z, r = 0.0042, color = '#5b5e61') => {
  b.cyl(M.steel, side * x, y, z, r, r, 0.0022, color, 14, 0, Math.PI / 2);
  b.box(M.steel, side * (x + 0.0012), y, z, 0.0004, r * 0.42, r * 1.5, '#0c0d0e');
};
/* Each gun has its grip at 0, points down -z and says where its muzzle and the other hand's place are. */
const GUNS = {
  smg(b) {
    plate(
      b,
      M.poly,
      [
        [0.13, 0.002],
        [0.13, 0.05],
        [-0.17, 0.05],
        [-0.17, 0.012],
        [-0.05, 0.004],
        [0.02, 0],
      ],
      0.036,
      RUB,
    );
    rbox(b, M.steel, 0, 0.066, -0.03, 0.036, 0.034, 0.33, GUN, 0.009);
    b.box(M.steel, 0.0185, 0.068, -0.03, 0.002, 0.014, 0.062, '#6d7174'); // ejection port
    b.bar(M.steel, [-0.018, 0.072, -0.12], [-0.034, 0.075, -0.12], 0.005, INK, 8);
    // round handguard with slots
    tube(b, M.poly, 0, 0.056, -0.17, -0.3, 0.026, RUB, 18);
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1])
        b.box(M.steel, s * 0.0255, 0.056, -0.19 - i * 0.028, 0.002, 0.012, 0.018, '#0b0c0d');
    tube(b, M.steel, 0, 0.06, -0.3, -0.4, 0.0085, INK);
    tube(b, M.steel, 0, 0.06, -0.385, -0.43, 0.0125, INK);
    // curved magazine
    for (let i = 0; i < 6; i++)
      rbox(
        b,
        M.steel,
        0,
        -0.012 - i * 0.03,
        -0.083 - i * i * 0.0014,
        0.024,
        0.036,
        0.044,
        '#202326',
        0.004,
        -0.02 - i * 0.045,
      );
    grip(b, 0, 0.03);
    // stock
    b.bar(M.steel, [-0.012, 0.045, 0.13], [-0.012, 0.035, 0.3], 0.005, INK, 8);
    b.bar(M.steel, [0.012, 0.045, 0.13], [0.012, 0.035, 0.3], 0.005, INK, 8);
    rbox(b, M.poly, 0, -0.01, 0.305, 0.03, 0.13, 0.02, RUB, 0.006);
    rail(b, 0.086, 0.09, -0.14);
    // red dot sight in its hood, with its two knobs
    rbox(b, M.steel, 0, 0.099, 0.012, 0.027, 0.012, 0.06, INK, 0.003);
    for (const r of [0.0195, -0.0172])
      b.geo(
        M.steel,
        keep(`hood${r}`, () => {
          const q = new THREE.CylinderGeometry(Math.abs(r), Math.abs(r), 0.034, 26, 1, true);
          return q.rotateX(Math.PI / 2).scale(Math.sign(r), 1, 1); // (mirrored: its inside shows)
        }),
        r > 0 ? INK : '#0b0c0d',
        0,
        0.124,
        0.004,
      );
    for (const z of [0.021, -0.013]) b.geo(M.steel, TORUS(0.0184, 0.0014), INK, 0, 0.124, z);
    b.geo(M.lens, DISC(0.0174), '#8c5a64', 0, 0.124, -0.008);
    b.geo(M.dot, DISC(0.0007), '#ffffff', 0, 0.124, -0.0075);
    b.cyl(M.steel, 0.021, 0.124, 0.004, 0.006, 0.006, 0.008, INK, 14, 0, Math.PI / 2);
    b.cyl(M.steel, 0, 0.1465, 0.004, 0.006, 0.006, 0.007, INK, 14);
    b.box(M.steel, 0, 0.092, -0.29, 0.004, 0.02, 0.006, INK);
    for (const q of [-1, 1]) b.box(M.steel, q * 0.007, 0.094, -0.29, 0.002, 0.018, 0.008, INK);
    // the back plate, pins, safety lever, sling loop and seams on the side you see
    rbox(b, M.steel, 0, 0.05, 0.137, 0.033, 0.06, 0.008, '#33373a', 0.003);
    b.cyl(M.steel, 0, 0.066, 0.142, 0.0075, 0.0075, 0.004, '#6a6e71', 16, Math.PI / 2);
    for (const q of [-1, 1]) {
      pin(b, q, 0.0182, 0.03, 0.105);
      pin(b, q, 0.0182, 0.022, -0.045);
      b.box(M.steel, q * 0.0181, 0.0485, -0.02, 0.0006, 0.0014, 0.3, '#08090a');
      for (let i = 0; i < 6; i++)
        b.box(M.poly, q * 0.0183, 0.04, -0.09 - i * 0.008, 0.0012, 0.012, 0.0028, '#1b1c1e');
    }
    b.cyl(M.steel, -0.0195, 0.02, 0.022, 0.0062, 0.0062, 0.004, '#4c5053', 16, 0, Math.PI / 2);
    b.bar(M.steel, [-0.0215, 0.02, 0.022], [-0.0215, 0.03, 0.042], 0.0026, '#4c5053', 8);
    b.geo(M.steel, TORUS(0.009, 0.0016), '#5b5e61', -0.021, 0.036, 0.122, 0.3);
    label(b, 'HOLT ARMS  MOD. 9|CAL. 9x19  NO. 40717', -1, 0.07, 0.035, 0.085, 0.0184);
    label(b, 'S   1   30', -1, 0.036, 0.03, 0.036, 0.0184);
    return { muzzle: [0, 0.06, -0.44], fore: [0, 0.035, -0.235] };
  },
  shotgun(b) {
    plate(
      b,
      M.steel,
      [
        [0.09, 0.0],
        [0.1, 0.05],
        [0.07, 0.066],
        [-0.13, 0.066],
        [-0.13, 0.002],
      ],
      0.038,
      GUN,
      0.006,
    );
    b.box(M.steel, 0.0195, 0.036, -0.045, 0.002, 0.02, 0.075, '#6d7174');
    tube(b, M.steel, 0, 0.048, -0.13, -0.62, 0.0125, '#26292c');
    tube(b, M.steel, 0, 0.018, -0.13, -0.56, 0.0125, '#26292c');
    tube(b, M.steel, 0, 0.018, -0.56, -0.575, 0.0145, INK);
    b.box(M.steel, 0, 0.034, -0.52, 0.02, 0.045, 0.016, INK);
    // the pump, grooved
    for (let i = 0; i < 9; i++)
      tube(
        b,
        M.poly,
        0,
        0.018,
        -0.245 - i * 0.017,
        -0.258 - i * 0.017,
        i % 2 ? 0.024 : 0.0265,
        '#3a2c20',
        16,
      );
    // heat shield
    rbox(b, M.steel, 0, 0.0635, -0.29, 0.024, 0.006, 0.28, INK, 0.002);
    for (let i = 0; i < 7; i++) b.box(M.steel, 0, 0.0672, -0.18 - i * 0.036, 0.008, 0.001, 0.02, '#050506');
    grip(b, 0, 0.03, '#3a2c20');
    plate(
      b,
      M.poly,
      [
        [0.095, 0.052],
        [0.095, 0.004],
        [0.17, -0.012],
        [0.36, -0.07],
        [0.365, 0.05],
      ],
      0.034,
      '#4a3727',
      0.008,
    );
    rbox(b, M.poly, 0, -0.01, 0.372, 0.036, 0.122, 0.02, RUB, 0.005);
    for (const q of [-1, 1]) {
      pin(b, q, 0.0194, 0.016, 0.055);
      pin(b, q, 0.0194, 0.014, -0.09);
    }
    b.cyl(M.steel, 0, 0.0675, 0.075, 0.006, 0.006, 0.004, '#6a6e71', 14); // safety on top
    label(b, 'HOLT ARMS|12 GA.  3 IN.  TACTICAL', -1, 0.04, -0.02, 0.095, 0.0196);
    // shells on the side
    for (let i = 0; i < 5; i++) {
      b.cyl(M.poly, -0.026, 0.03, 0.045 - i * 0.024, 0.009, 0.009, 0.045, '#8f1f18', 10);
      b.cyl(M.steel, -0.026, 0.004, 0.045 - i * 0.024, 0.0095, 0.0095, 0.012, '#b08d45', 10);
    }
    b.box(M.steel, 0, 0.069, -0.61, 0.003, 0.012, 0.006, '#c9c3a2');
    b.box(M.steel, 0, 0.071, 0.05, 0.02, 0.01, 0.012, INK);
    return { muzzle: [0, 0.048, -0.63], fore: [0, 0.018, -0.31] };
  },
  rifle(b) {
    plate(
      b,
      M.steel,
      [
        [0.11, 0.004],
        [0.12, 0.04],
        [-0.15, 0.04],
        [-0.15, 0.006],
        [-0.12, -0.012],
        [-0.055, -0.012],
        [-0.04, 0.0],
      ],
      0.03,
      TAN,
      0.005,
    );
    rbox(b, M.steel, 0, 0.056, -0.015, 0.032, 0.036, 0.27, TAN, 0.007);
    b.box(M.steel, 0.0165, 0.055, -0.035, 0.002, 0.016, 0.07, '#7e8285');
    // free-floating handguard with slots, barrel, brake
    rbox(b, M.steel, 0, 0.05, -0.31, 0.044, 0.05, 0.32, TAN, 0.013);
    for (let i = 0; i < 7; i++)
      for (const s of [-1, 1])
        b.box(M.steel, s * 0.0225, 0.05, -0.19 - i * 0.04, 0.001, 0.014, 0.026, '#0c0d0e');
    tube(b, M.steel, 0, 0.052, -0.47, -0.68, 0.0095, INK);
    tube(b, M.steel, 0, 0.052, -0.665, -0.72, 0.0135, INK);
    for (let i = 0; i < 3; i++) b.box(M.steel, 0, 0.052, -0.68 - i * 0.013, 0.028, 0.007, 0.006, '#050506');
    plate(
      b,
      M.poly,
      [
        [-0.062, -0.008],
        [-0.118, -0.008],
        [-0.128, -0.125],
        [-0.07, -0.132],
      ],
      0.024,
      '#2a2a28',
    );
    grip(b, 0, 0.035);
    // stock with cheek piece
    tube(b, M.steel, 0, 0.042, 0.12, 0.24, 0.014, INK);
    plate(
      b,
      M.poly,
      [
        [0.17, 0.062],
        [0.17, 0.02],
        [0.24, 0.004],
        [0.33, -0.075],
        [0.355, -0.075],
        [0.36, 0.066],
      ],
      0.034,
      TAN,
      0.008,
    );
    rbox(b, M.poly, 0, -0.004, 0.366, 0.034, 0.142, 0.016, RUB, 0.005);
    rail(b, 0.077, 0.1, -0.46);
    // scope on rings
    for (const z of [0.045, -0.075]) {
      b.geo(M.steel, TORUS(0.0165, 0.0045), INK, 0, 0.115, z);
      rbox(b, M.steel, 0, 0.09, z, 0.022, 0.024, 0.014, INK, 0.003);
    }
    tube(b, M.steel, 0, 0.115, 0.09, -0.12, 0.0145, INK, 20);
    tube(b, M.steel, 0, 0.115, -0.12, -0.2, 0.024, INK, 20, 0.0165);
    tube(b, M.steel, 0, 0.115, 0.14, 0.085, 0.017, INK, 20, 0.0205);
    b.geo(M.glass, DISC(0.022), '#3b4a78', 0, 0.115, -0.2005, Math.PI);
    b.geo(M.glass, DISC(0.018), '#1b2433', 0, 0.115, 0.1405);
    b.cyl(M.steel, 0, 0.138, -0.015, 0.011, 0.011, 0.018, INK, 14);
    b.cyl(M.steel, 0.024, 0.115, -0.015, 0.011, 0.011, 0.018, INK, 14, 0, Math.PI / 2);
    for (const q of [-1, 1]) {
      pin(b, q, 0.0154, 0.012, 0.09);
      pin(b, q, 0.0154, 0.012, -0.115);
      b.box(M.steel, q * 0.0162, 0.0405, -0.015, 0.0006, 0.0012, 0.26, '#14120e');
    }
    b.bar(M.steel, [-0.016, 0.062, 0.105], [-0.036, 0.064, 0.108], 0.0045, INK, 8); // charging handle
    b.cyl(M.steel, -0.0165, 0.016, 0.03, 0.006, 0.006, 0.004, INK, 16, 0, Math.PI / 2);
    b.bar(M.steel, [-0.0185, 0.016, 0.03], [-0.0185, 0.02, 0.05], 0.0025, INK, 8);
    label(b, 'HOLT ARMS  M7 DMR|CAL. 7.62x51', -1, 0.057, 0.045, 0.085, 0.0163);
    label(b, 'SAFE     FIRE', -1, 0.027, 0.036, 0.034, 0.0153);
    // folded bipod
    for (const s of [-1, 1])
      b.bar(M.steel, [s * 0.016, 0.018, -0.44], [s * 0.02, 0.012, -0.24], 0.0055, INK, 8);
    return { muzzle: [0, 0.052, -0.73], fore: [0, 0.025, -0.29] };
  },
};
function TORUS(r, t) {
  return keep(`t${r}${t}`, () => new THREE.TorusGeometry(r, t, 8, 24));
}
function DISC(r) {
  return keep(`d${r}`, () => new THREE.CircleGeometry(r, 24));
}

/* ---------------- hands seen close up ---------------- */
/** A finger: joints from the knuckle p, each [turn from the last, length], curling towards dn. */
function finger(b, m, p, fwd, dn, bends, r, color, nail) {
  const f = new V3(...fwd).normalize();
  const d = new V3(...dn).normalize();
  let a = 0;
  let q = new V3(...p);
  bends.forEach(([t, l], i) => {
    a += t;
    const e = q
      .clone()
      .addScaledVector(f, Math.cos(a) * l)
      .addScaledVector(d, Math.sin(a) * l);
    const R = r * (1 - i * 0.09);
    b.bar(m, q.toArray(), e.toArray(), R, color, 9);
    b.ball(m, q.x, q.y, q.z, R * 1.06, color, 10);
    if (i === bends.length - 1) {
      b.ball(m, e.x, e.y, e.z, R * 0.98, color, 10);
      if (nail) {
        const t2 = e
          .clone()
          .addScaledVector(f, Math.cos(a) * nail)
          .addScaledVector(d, Math.sin(a) * nail);
        b.geo(
          M.poly,
          keep('nail', () => new THREE.ConeGeometry(1, 1, 7)),
          '#4a4130',
          (e.x + t2.x) / 2,
          (e.y + t2.y) / 2,
          (e.z + t2.z) / 2,
          0,
          Math.atan2(t2.z - e.z, t2.y - e.y),
          0,
          new V3(R * 0.7, nail, R * 0.7),
        );
      }
    }
    q = e;
  });
}
const GLOVE = '#26282a';
const SLEEVE = '#3f4638';
/** The right hand round a pistol grip and the forearm going back out of the picture. */
function gripHand(b, glove = GLOVE, sleeve = SLEEVE) {
  rbox(b, M.cloth, 0.021, -0.052, 0.062, 0.036, 0.082, 0.075, glove, 0.017, -0.25);
  for (let i = 0; i < 3; i++)
    finger(
      b,
      M.cloth,
      [0.031, -0.036 - i * 0.021, 0.028 + i * 0.006],
      [0, 0, -1],
      [-1, 0, 0],
      [
        [0.1, 0.03],
        [1.15, 0.028],
        [0.95, 0.02],
      ],
      0.0105,
      glove,
    );
  finger(
    b,
    M.cloth,
    [0.03, -0.014, 0.022],
    [0, 0.05, -1],
    [-1, -0.1, 0],
    [
      [0.05, 0.04],
      [0.3, 0.03],
      [0.6, 0.018],
    ],
    0.0098,
    glove,
  );
  finger(
    b,
    M.cloth,
    [-0.005, -0.012, 0.075],
    [-0.5, 0.05, -1],
    [0, -1, 0],
    [
      [0, 0.036],
      [0.3, 0.03],
    ],
    0.0115,
    glove,
  );
  rbox(b, M.poly, 0.036, -0.03, 0.07, 0.012, 0.04, 0.05, '#17181a', 0.006, -0.25); // knuckle guard
  forearm(b, [0.022, -0.075, 0.1], [0.085, -0.25, 0.5], glove, sleeve);
}
/** The left hand under a fore-end at (0, y, z). */
function foreHand(b, y, z, r = 0.026, glove = GLOVE, sleeve = SLEEVE) {
  rbox(b, M.cloth, -0.012, y - r - 0.012, z + 0.012, 0.075, 0.03, 0.09, glove, 0.014, 0, 0, 0.12);
  for (let i = 0; i < 4; i++)
    finger(
      b,
      M.cloth,
      [0.026, y - r - 0.006, z - 0.028 + i * 0.022],
      [1, 0.35, 0],
      [-0.4, 1, 0],
      [
        [0.45, 0.022],
        [0.9, 0.024],
        [0.75, 0.018],
      ],
      0.0103,
      glove,
    );
  finger(
    b,
    M.cloth,
    [-0.045, y - r - 0.004, z + 0.02],
    [-0.2, 0.6, -0.8],
    [1, 0.4, 0],
    [
      [0, 0.034],
      [0.35, 0.028],
    ],
    0.0115,
    glove,
  );
  forearm(b, [-0.03, y - r - 0.03, z + 0.055], [-0.2, y - 0.24, z + 0.5], glove, sleeve);
}
function forearm(b, a, e, glove, sleeve) {
  const A = new V3(...a);
  const E = new V3(...e);
  const at = (t) => A.clone().lerp(E, t).toArray();
  const pts = (list) => list.map(([t, r]) => [...at(t), r]);
  REAL.limb(
    b,
    M.cloth,
    pts([
      [-0.05, 0.026],
      [0.06, 0.031],
      [0.12, 0.033],
    ]),
    glove,
    14,
  );
  REAL.limb(
    b,
    M.poly,
    pts([
      [0.09, 0.0345],
      [0.12, 0.035],
    ]),
    '#111213',
    14,
  ); // strap
  // the sleeve, rucked up at the cuff
  REAL.limb(
    b,
    M.cloth,
    pts([
      [0.12, 0.036],
      [0.14, 0.044],
      [0.17, 0.04],
      [0.21, 0.046],
      [0.26, 0.043],
      [0.34, 0.049],
      [0.6, 0.056],
      [1, 0.062],
    ]),
    sleeve,
    16,
  );
}
/** A dead hand, reaching: side -1 left, 1 right. */
function deadHand(b, s) {
  const skin = '#696955';
  const dark = '#4a4438';
  REAL.limb(
    b,
    M.skin,
    [
      [0, -0.035, 0.42, 0.056],
      [0, -0.02, 0.24, 0.05],
      [0, -0.008, 0.08, 0.034],
      [0, 0, 0, 0.029],
    ],
    skin,
    14,
  );
  REAL.limb(
    b,
    M.cloth,
    [
      // (on past the elbow to behind the eye: a slash swings the arm out, and its end must never show)
      [0, -0.3, 1.05, 0.085],
      [0, -0.16, 0.76, 0.078],
      [0, -0.045, 0.5, 0.066],
      [0, -0.034, 0.38, 0.061],
      [0, -0.03, 0.31, 0.062],
      [0, -0.026, 0.27, 0.066],
      [0, -0.024, 0.255, 0.06],
    ],
    '#3a3f45',
    14,
  );
  rbox(b, M.skin, 0, 0, -0.042, 0.078, 0.03, 0.09, skin, 0.014);
  for (let i = 0; i < 4; i++)
    finger(
      b,
      M.skin,
      [(-0.03 + i * 0.02) * 1, 0.002, -0.084 + Math.abs(i - 1.4) * 0.004],
      [(-0.09 + i * 0.06) * 1, 0.06, -1],
      [0, -1, 0],
      [
        [-0.1, 0.04],
        [0.55, 0.03],
        [0.5, 0.022],
      ],
      0.0094,
      i % 2 ? skin : '#62634f',
      0.022,
    );
  finger(
    b,
    M.skin,
    [-s * 0.036, -0.004, -0.02],
    [-s * 0.75, 0, -0.8],
    [0, -1, 0],
    [
      [0, 0.036],
      [0.4, 0.03],
    ],
    0.0108,
    skin,
    0.02,
  );
  // tendons, wounds and dried blood
  for (let i = 0; i < 4; i++)
    b.bar(
      M.skin,
      [-0.024 + i * 0.016, 0.0135, -0.075],
      [-0.008 + i * 0.006, 0.02, 0.03],
      0.0028,
      '#5c5d4a',
      5,
    );
  // bites and tears lie in the skin: a dried rim, raw flesh inside it, a wet line down the middle
  const onArm = (z, turn, draw) => {
    const k = clamp((z - 0.08) / 0.16, 0, 1);
    b.at(0, lerp(-0.008, -0.02, k), z, 0, 0, turn);
    draw(lerp(0.034, 0.05, k));
    b.pop();
  };
  for (const [z, turn, w, l] of [
    [0.13, -0.5, 0.011, 0.026],
    [0.2, 0.45, 0.009, 0.034],
    [0.09, 0.9, 0.006, 0.014],
  ])
    onArm(z, turn, (R) => {
      b.ball(M.skin, 0, R - 0.0012, 0, [w, 0.0024, l], '#3a2018', 18);
      b.ball(M.skin, w * 0.1, R - 0.0008, l * 0.08, [w * 0.68, 0.0026, l * 0.78], '#5c1610', 18);
      b.ball(M.glass, -w * 0.1, R, 0, [w * 0.26, 0.0022, l * 0.55], '#3d0a07', 8);
      // what ran out of it, dry by now
      b.ball(M.skin, w * 0.9, R - 0.0016, -l * 0.9, [w * 0.24, 0.002, l * 0.8], '#40180f', 8);
    });
  for (let i = 0; i < 7; i++)
    onArm(0.07 + i * 0.026, REAL.hash(i, s + 5) * 2.4 - 1.2, (R) =>
      b.ball(M.skin, 0, R - 0.0014, 0, [0.004 + REAL.hash(i, 9) * 0.005, 0.0018, 0.008], dark, 7),
    );
}

let flashTex = null;
/** Fire at the muzzle: two crossed star shapes. */
function muzzleFlash(size) {
  flashTex ||= REAL.canvas(128, 128, (g) => {
    g.translate(64, 64);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + REAL.hash(i, 1) * 0.4;
      const l = 24 + REAL.hash(i, 2) * 38;
      const q = g.createRadialGradient(0, 0, 0, 0, 0, l);
      q.addColorStop(0, 'rgba(255,244,214,.95)');
      q.addColorStop(0.4, 'rgba(255,176,84,.7)');
      q.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(Math.cos(a - 0.24) * 9, Math.sin(a - 0.24) * 9);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      g.lineTo(Math.cos(a + 0.24) * 9, Math.sin(a + 0.24) * 9);
      g.fill();
    }
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 26);
    q.addColorStop(0, 'rgba(255,252,240,1)');
    q.addColorStop(1, 'rgba(255,170,70,0)');
    g.fillStyle = q;
    g.fillRect(-64, -64, 128, 128);
  });
  const m = new THREE.MeshBasicMaterial({
    map: flashTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  m.color.setRGB(2, 1.5, 1);
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
  const a = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.5, size * 0.6), m);
  a.rotation.y = Math.PI / 2;
  a.position.z = -size * 0.42;
  const c = a.clone();
  c.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  g.add(face, a, c);
  g.visible = false;
  g.userData.own = m;
  return g;
}

/* ---------------- arms that hold things ---------------- */
const _d = new V3();
const _u = new V3();
const _f = new V3();
const _x = new V3();
const _z = new V3();
const _p = new V3();
const _bm = new THREE.Matrix4();
const UP = 0.27;
const FORE = 0.325; // elbow to the middle of the palm
/** Bend an arm so its palm is at t (in the chest's own space), the elbow towards pole. */
function reach(arm, t, pole) {
  const s = arm.g.position;
  _d.copy(t).sub(s);
  const l = clamp(_d.length(), 0.12, UP + FORE - 0.004);
  _d.normalize();
  const ca = clamp((UP * UP + l * l - FORE * FORE) / (2 * UP * l), -1, 1);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _u.copy(_d)
    .multiplyScalar(ca)
    .addScaledVector(_p, Math.sqrt(1 - ca * ca)); // the upper arm's way
  _f.copy(_d).multiplyScalar(l).addScaledVector(_u, -UP).normalize(); // the forearm's
  _z.copy(_f).addScaledVector(_u, -_f.dot(_u)).normalize();
  _u.negate();
  _x.crossVectors(_u, _z);
  arm.g.quaternion.setFromRotationMatrix(_bm.makeBasis(_x, _u, _z));
  arm.elbow.rotation.set(-Math.acos(clamp(-_f.dot(_u), -1, 1)), 0, 0);
}

/* ---------------- survivors ---------------- */
/** Fighting gear over the clothes. V: its colours. */
const gearOf = (V) => (add, k) => {
  const { onTorso, front, D, strip } = k;
  const soft = (n = 5) =>
    kit.geo(`ds:pad${n}`, () =>
      loft(
        [
          [1, 0.82, 0.8, 0],
          [0.82, 1, 1, 0],
          [-0.82, 1, 1, 0],
          [-1, 0.82, 0.8, 0],
        ],
        { sub: 1, n: 16, p: n },
      ),
    );
  const box = soft(7);
  // plate carrier: front and back plates, cummerbund, shoulder straps
  for (const [a, s] of [
    [0, 1],
    [Math.PI, -1],
  ]) {
    const [x, y, z] = onTorso(0.33, a, k.loose + 0.022);
    add('spine', box, V.vest, TM(x, y, z, s * 0.06, 0, 0, [0.128, 0.155, 0.026]), KIND.cloth);
  }
  add(
    'spine',
    kit.geo(`ds:cumm${k.fem}`, () => kit.torso(D, k.fem, k.loose + 0.012, 0.17, 0.33, { rows: 5 })),
    V.vest,
    TM(),
  );
  for (const s of [-1, 1])
    add(
      'spine',
      TOR(0.1, 0.021, Math.PI),
      V.vest,
      TM(s * 0.098, 0.47, -0.004, 0, Math.PI / 2, 0, [1.05, 0.98, 1]),
    );
  // magazine pouches, radio, first aid
  for (const x of [-0.072, 0, 0.072]) {
    const z = front(0.24, 0.056)[2];
    add('spine', box, V.pouch, TM(x, 0.235, z, 0.05, x * 1.4, 0, [0.032, 0.058, 0.02]));
    add(
      'spine',
      box,
      kit.shade(V.pouch, 0.8),
      TM(x, 0.272, z + 0.004, 0.05, x * 1.4, 0, [0.033, 0.022, 0.021]),
    );
  }
  add(
    'spine',
    box,
    0x17191b,
    TM(-0.085, 0.43, front(0.42, 0.045)[2] - 0.012, 0.06, 0.25, 0, [0.02, 0.045, 0.016]),
    KIND.leather,
  );
  add(
    'spine',
    CAPG(0.0035, 0.13),
    0x101112,
    TM(-0.095, 0.54, front(0.42, 0.04)[2] - 0.02, -0.1, 0, 0.06),
    KIND.leather,
  );
  add(
    'spine',
    box,
    V.mark,
    TM(0.075, 0.425, front(0.42, 0.05)[2] - 0.006, 0.02, 0.22, 0, [0.03, 0.02, 0.006]),
  );
  // pack with a bedroll
  add('spine', soft(4), V.pack, TM(0, 0.32, -0.225, -0.05, 0, 0, [0.145, 0.19, 0.075]));
  add('spine', soft(4), kit.shade(V.pack, 0.86), TM(0, 0.24, -0.308, 0, 0, 0, [0.1, 0.085, 0.035]));
  add('spine', CAPG(0.05, 0.24), V.roll, TM(-0.12, 0.53, -0.215, 0, 0, Math.PI / 2));
  for (const x of [-0.08, 0.08])
    add('spine', TOR(0.053, 0.007), 0x1a1a1a, TM(x, 0.53, -0.215, 0, Math.PI / 2, 0));
  // belt, holster and pouches
  add(
    'spine',
    kit.geo(`ds:belt${k.fem}`, () => kit.torso(D, k.fem, 0.024, 0.0, 0.045, { rows: 3 })),
    0x26231d,
    TM(),
    KIND.leather,
  );
  add('thighR', box, 0x1a1b1c, TM(-0.088, -0.13, 0.005, 0, 0, -0.05, [0.02, 0.075, 0.042]), KIND.leather);
  add('thighR', box, 0x0f1011, TM(-0.092, -0.05, 0.004, 0.12, 0, 0, [0.013, 0.035, 0.022]), KIND.leather);
  // knee and elbow pads
  for (const s of ['L', 'R']) {
    add('shin' + s, SPH(1), V.pad, TM(0, -0.015, 0.05, 0, 0, 0, [0.056, 0.075, 0.034]), KIND.leather);
    add('fore' + s, SPH(1), V.pad, TM(0, -0.005, -0.036, 0, 0, 0, [0.043, 0.056, 0.024]), KIND.leather);
  }
  void strip;
};
const VESTS = [
  { vest: 0x3b4034, pouch: 0x474d3e, pack: 0x39402f, roll: 0x5c5a45, pad: 0x1b1d1c, mark: 0x5a6149 },
  { vest: 0x6d6048, pouch: 0x7c6e54, pack: 0x5b4f3a, roll: 0x3f4a3a, pad: 0x2a2723, mark: 0x8a7a58 },
  { vest: 0x24272a, pouch: 0x2f3336, pack: 0x22252a, roll: 0x4d5358, pad: 0x141516, mark: 0x54595d },
].map((v) => gearOf(v));
const SQUAD = [
  {
    body: 'm',
    skin: 1,
    hair: 'short',
    hairCol: 1,
    beard: 'stubble',
    top: 'jacket',
    shut: true,
    topCol: 0x4a5040,
    bottom: 'cargo',
    botCol: 0x4a4a3c,
    shoes: 'boots',
    shoeCol: 0x3b2f24,
    hat: 'helmet',
    hatCol: 0x3f4437,
    gear: VESTS[0],
  },
  {
    body: 'f',
    skin: 3,
    hair: 'ponytail',
    hairCol: 0,
    top: 'jacket',
    shut: true,
    topCol: 0x5a5142,
    bottom: 'cargo',
    botCol: 0x57503f,
    shoes: 'boots',
    shoeCol: 0x2a2320,
    hat: 'cap',
    hatCol: 0x4b4636,
    gear: VESTS[1],
  },
  {
    body: 'm',
    skin: 4,
    hair: 'buzz',
    hairCol: 0,
    beard: 'full',
    top: 'tee',
    topCol: 0x3a3d40,
    bottom: 'cargo',
    botCol: 0x33363a,
    shoes: 'boots',
    shoeCol: 0x1d1f22,
    hat: 'none',
    gear: VESTS[2],
  },
  {
    body: 'f',
    skin: 2,
    hair: 'bob',
    hairCol: 1,
    top: 'jacket',
    shut: true,
    topCol: 0x2f3a44,
    bottom: 'jeans',
    botCol: 0x2a3f66,
    shoes: 'boots',
    shoeCol: 0x5a3e2b,
    hat: 'beanie',
    hatCol: 0x3a2e2a,
    gear: VESTS[2],
  },
  {
    body: 'm',
    skin: 2,
    hair: 'quiff',
    hairCol: 2,
    beard: 'goatee',
    top: 'jacket',
    shut: true,
    topCol: 0x5b4a35,
    bottom: 'jeans',
    botCol: 0x33415a,
    shoes: 'boots',
    shoeCol: 0x5a3e2b,
    hat: 'none',
    gear: VESTS[1],
  },
  {
    body: 'm',
    skin: 5,
    hair: 'short',
    hairCol: 0,
    top: 'jacket',
    shut: true,
    topCol: 0x3c4438,
    bottom: 'cargo',
    botCol: 0x3c4438,
    shoes: 'boots',
    shoeCol: 0x2a2320,
    hat: 'cap',
    hatCol: 0x2e332b,
    camo: [0x2f3529, 0x5a5a45, 0x4b4332],
    gear: VESTS[0],
  },
];
let squadN = 0;

function gunMesh(kind) {
  const p = keep(`gun3${kind}`, () => {
    const b = new REAL.Batch();
    const info = GUNS[kind](b);
    return { parts: b.build().children.map((o) => [o.geometry, o.material]), info };
  });
  const g = new THREE.Group();
  for (const [geo, m] of p.parts) {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    g.add(o);
  }
  return { g, info: p.info };
}

const _pos = new V3();
/** Speed over the ground, from where the figure was last frame. */
function pace(group, st, dt) {
  const d = Math.hypot(group.position.x - st.x, group.position.z - st.z);
  st.x = group.position.x;
  st.z = group.position.z;
  const v = dt > 0 && d < 3 ? d / dt : 0;
  st.v += (Math.min(v, 11) - st.v) * (1 - Math.exp(-9 * dt));
  return st.v;
}

export function createSurvivorModel({ name = 'Runner', accent = '#22d3ee', isLocal = false } = {}) {
  const group = new THREE.Group();
  const P = HUMAN.make(SQUAD[squadN++ % SQUAD.length], { own: true, keep: true, receive: true });
  REAL.patch(P.mat);
  group.add(P.root);
  const { g: gun, info } = gunMesh('rifle');
  P.spine.add(gun);
  let tag = null;
  if (name && !isLocal) {
    tag = makeNameTag(name, accent);
    tag.position.y = 2.12;
    group.add(tag);
  }
  const st = { x: 0, z: 0, v: 0 };
  const R = new V3();
  const L = new V3();
  const poleR = new V3(-0.75, -0.8, -0.2);
  const poleL = new V3(0.7, -0.9, 0.1);
  const grab = new V3();
  let hit = 0;
  const me = {
    group,
    body: P.root,
    tag,
    animate(dt, camPos) {
      const v = pace(group, st, dt);
      HUMAN.anim(P, dt, v < 0.35 ? 'idle' : 'run', Math.max(v, 1.2));
      const far = camPos ? camPos.distanceTo(group.getWorldPosition(_pos)) : 0;
      HUMAN.near(P, far < (SMALL ? 7 : 24));
      if (hit > 0) hit -= dt;
      // the rifle at the shoulder, muzzle a little down on the move, both hands on it
      const run = clamp((v - 5) / 4, 0, 1);
      P.spine.rotation.y = P.spine.rotation.y * 0.35 - 0.28;
      gun.position.set(-0.1 + run * 0.03, 0.37 - run * 0.07, 0.24);
      gun.rotation.set(0.05 + P.spine.rotation.x + run * 0.35, Math.PI + 0.28 + run * 0.4, 0);
      gun.updateMatrix();
      reach(P.armR, R.set(-0.012, -0.05, 0.05).applyMatrix4(gun.matrix), poleR);
      reach(
        P.armL,
        L.fromArray(info.fore)
          .add(grab.set(0, -0.03, 0.02))
          .applyMatrix4(gun.matrix),
        poleL,
      );
      P.head.rotation.y = 0.24;
      if (P.mat.emissive) P.mat.emissive.setRGB(hit > 0 ? 0.06 : 0, 0, 0);
    },
    setWalk() {},
    setHitFlash(on) {
      hit = on ? 0.12 : 0;
    },
    dispose() {
      HUMAN.dispose(P);
      if (tag) {
        tag.material.map.dispose();
        tag.material.dispose();
      }
    },
  };
  return me;
}

/* ---------------- the infected ---------------- */
/** A torn hole: a ragged outline, slightly sunk in the middle. */
const TEAR = (k) =>
  keep(`tear${k}`, () => {
    const q = new THREE.CircleGeometry(1, 26);
    const p = q.attributes.position;
    for (let i = 1; i < p.count; i++) {
      const a = ((i - 1) / 26) * Math.PI * 2;
      const r =
        0.72 +
        0.2 * Math.sin(a * 3 + k) +
        0.13 * Math.sin(a * 7 + k * 3) +
        (REAL.hash(i % 26, k) - 0.5) * 0.24;
      p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    return q;
  });
/** Wounds: raw patches, torn cloth, bare ribs and a bloody mouth. n varies them. */
const wounds = (n, hard) => {
  const f = (add, k) => {
    const { onTorso, loose } = k;
    const RAW = 0x380b08;
    const DARK = 0x1c0605;
    const r = REAL.rng(n * 13 + 5);
    for (let i = 0; i < 5 + hard; i++) {
      const a = (r() - 0.5) * (i % 2 ? 6.2 : 2);
      const [x, y, z] = onTorso(0.08 + r() * 0.42, a, loose + 0.004);
      const s = 0.022 + r() * 0.036;
      const cut = r() * 3;
      add('spine', TEAR(i % 4), DARK, TM(x, y, z, 0, a, cut, [s * 1.25, s * 1.7, 1]));
      const [x2, , z2] = onTorso(y, a, loose + 0.006);
      add('spine', TEAR(i % 4), RAW, TM(x2, y, z2, 0, a, cut, [s * 0.8, s * 1.15, 1]), KIND.leather);
    }
    // a torn side with the ribs showing
    if (n % 2 === 0) {
      const [x, y, z] = onTorso(0.27, 0.62, loose - 0.006);
      add('spine', SPH(1), DARK, TM(x, y, z, 0, 0.62, 0, [0.062, 0.085, 0.014]));
      for (let i = 0; i < 4; i++) {
        const [u, v, w] = onTorso(0.325 - i * 0.036, 0.62, loose + 0.002);
        add('spine', CAPG(0.0058, 0.075), 0x8d8268, TM(u, v, w, 0, 0.62, Math.PI / 2 + 0.18), KIND.leather);
      }
    }
    // blood down the chin and neck, a gaping dark mouth, a gash on the head
    add('head', SPH(1), 0x140404, TM(0, -0.083, 0.111, 0.1, 0, 0, [0.026, 0.017, 0.012]), KIND.leather);
    for (let i = 0; i < 5; i++)
      add(
        'head',
        SPH(0),
        0xb0a684,
        TM(-0.016 + i * 0.008, -0.073, 0.121, 0, 0, 0, [0.0034, 0.0052, 0.003]),
        KIND.leather,
      );
    add('head', SPH(1), RAW, TM(0.004, -0.112, 0.098, 0.5, 0, 0, [0.03, 0.022, 0.01]), KIND.leather);
    const s = n % 3 ? 1 : -1;
    add(
      'head',
      SPH(1),
      RAW,
      TM(s * 0.078, 0.035, 0.083, 0, s * 0.75, 0.4, [0.026, 0.012, 0.01]),
      KIND.leather,
    );
    add(
      'head',
      SPH(1),
      0x2a0806,
      TM(s * 0.088, 0.0, 0.066, 0, s * 0.95, 0.2, [0.014, 0.03, 0.008]),
      KIND.leather,
    );
    // sunken sockets
    for (const e of [-1, 1])
      add('head', SPH(1), 0x2b241f, TM(e * 0.043, -0.004, 0.102, 0, e * 0.3, 0, [0.026, 0.02, 0.01]));
    // arms bitten to the bone
    if (n % 3 !== 1) {
      add('foreL', SPH(1), RAW, TM(0.012, -0.11, 0.03, 0, 0, 0, [0.022, 0.05, 0.014]), KIND.leather);
      add('foreL', CAPG(0.0065, 0.07), 0x8d8268, TM(0.012, -0.075, 0.038), KIND.leather);
    }
    if (n % 3 !== 2)
      add('foreR', SPH(1), RAW, TM(-0.014, -0.08, 0.028, 0, 0, 0, [0.02, 0.042, 0.014]), KIND.leather);
    // a brute's back and shoulders: swollen, split growths
    if (hard)
      for (let i = 0; i < 12; i++) {
        const a = 2.1 + r() * 2.1;
        const [x, y, z] = onTorso(0.26 + r() * 0.27, a, 0.004);
        const q = 0.026 + r() * 0.038;
        add(
          'spine',
          SPH(1),
          i % 3 ? k.SKIN : 0x6b2a22,
          TM(x, y, z, 0, 0, 0, [q, q * 0.9, q]),
          i % 3 ? KIND.skin : KIND.leather,
        );
      }
  };
  return f;
};
const W = [0, 1, 2, 3, 4, 5].map((n) => wounds(n, 0));
const WB = [1, 2].map((n) => wounds(n, 5));
const MILK = 0xc9c4a4;
const DEAD = [0x6f705d, 0x6a6b58, 0x7a6d5a, 0x5e6455, 0x716957, 0x65685f];
const INFECTED = {
  runner: [
    {
      body: 'm',
      hair: 'short',
      hairCol: 0,
      top: 'tee',
      topCol: 0x6e7378,
      bottom: 'jeans',
      botCol: 0x2a3f66,
      shoes: 'sneakers',
      shoeCol: 0x4a4d52,
    },
    {
      body: 'f',
      hair: 'long',
      hairCol: 0,
      top: 'tank',
      topCol: 0x8a8272,
      bottom: 'jeans',
      botCol: 0x1f2b44,
      shoes: 'bare',
      shoeCol: 0x4a4d52,
    },
    {
      body: 'm',
      hair: 'buzz',
      hairCol: 0,
      beard: 'stubble',
      top: 'suit',
      topCol: 0x34373c,
      bottom: 'trousers',
      botCol: 0x2b2d31,
      shoes: 'loafers',
      shoeCol: 0x1d1f22,
      tieCol: 0x5b1719,
    },
    {
      body: 'm',
      hair: 'short',
      hairCol: 0,
      top: 'polo',
      topCol: 0x46555c,
      bottom: 'cargo',
      botCol: 0x6b6250,
      shoes: 'boots',
      shoeCol: 0x3b2a1e,
      beard: 'full',
    },
    {
      body: 'f',
      hair: 'bob',
      hairCol: 1,
      top: 'hoodie',
      topCol: 0x57423c,
      bottom: 'shorts',
      botCol: 0x3a4250,
      shoes: 'sneakers',
      shoeCol: 0x8b8b86,
    },
    {
      body: 'm',
      hair: 'bald',
      hairCol: 0,
      top: 'jacket',
      topCol: 0x5a4a35,
      bottom: 'jeans',
      botCol: 0x33415a,
      shoes: 'boots',
      shoeCol: 0x3b2a1e,
    },
  ].map((l, i) => ({ ...l, skinHex: DEAD[i], eyeCol: MILK, gear: W[i] })),
  brute: [
    {
      body: 'm',
      hair: 'bald',
      top: 'tank',
      topCol: 0x4b463c,
      bottom: 'cargo',
      botCol: 0x3a3a34,
      shoes: 'boots',
      shoeCol: 0x26211c,
      skinHex: 0x75644f,
      eyeCol: 0xb8b090,
      gear: WB[0],
    },
    {
      body: 'm',
      hair: 'buzz',
      hairCol: 0,
      beard: 'full',
      top: 'tank',
      topCol: 0x5a2f28,
      bottom: 'jeans',
      botCol: 0x2b3444,
      shoes: 'boots',
      shoeCol: 0x26211c,
      skinHex: 0x666253,
      eyeCol: 0xb8b090,
      gear: WB[1],
    },
  ],
  leaper: [
    {
      body: 'm',
      hair: 'bald',
      top: 'tee',
      topCol: 0x3a3f42,
      bottom: 'shorts',
      botCol: 0x2e3338,
      shoes: 'bare',
      skinHex: 0x716f67,
      eyeCol: 0xd6cfa0,
      gear: W[2],
    },
    {
      body: 'f',
      hair: 'long',
      hairCol: 0,
      top: 'tank',
      topCol: 0x5a5f58,
      bottom: 'shorts',
      botCol: 0x39404a,
      shoes: 'bare',
      skinHex: 0x6b6e67,
      eyeCol: 0xd6cfa0,
      gear: W[3],
    },
  ],
};
const SHAPE = {
  runner: { root: [0.95, 0.95, 0.95], arm: 1, head: 1 },
  brute: { root: [1.6, 1.32, 1.62], arm: 1.22, head: 0.8 },
  leaper: { root: [0.86, 1, 0.86], arm: 1.12, head: 1.02 },
};
const proxyMat = new THREE.MeshBasicMaterial();
const HEAD_G = new THREE.SphereGeometry(0.21, 10, 8);
const BODY_G = new THREE.CylinderGeometry(0.3, 0.26, 1.42, 10);
const barBack = new THREE.SpriteMaterial({
  color: 0x0a0a0a,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
const barFill = new THREE.SpriteMaterial({ color: 0xa32318, toneMapped: false, depthWrite: false });
let nextLook = 0;

const toWarm = Object.values(INFECTED).flat().concat(SQUAD);
/** Builds one more of the figures a match will need, ahead of time; call it now and then. */
export function warmModels() {
  const look = toWarm.shift();
  if (look) HUMAN.dispose(HUMAN.make(look, { own: true, keep: true }));
}

export function createZombieModel({ type = 'runner', name = '', isLocal = false } = {}) {
  const def = ZOMBIE_TYPES[type] || ZOMBIE_TYPES.runner;
  const looks = INFECTED[type] || INFECTED.runner;
  const shape = SHAPE[type] || SHAPE.runner;
  const group = new THREE.Group();
  const P = HUMAN.make(looks[nextLook++ % looks.length], { own: true, keep: true });
  REAL.patch(P.mat);
  P.mat.userData.gore.value = 0.34;
  P.mat.userData.goreC.value.setRGB(0.04, 0.0045, 0.0035);
  P.mat.userData.goreO.value.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
  P.root.scale.set(...shape.root).multiplyScalar(0.96);
  P.armL.g.scale.setScalar(shape.arm);
  P.armR.g.scale.setScalar(shape.arm);
  P.headC.scale.multiplyScalar(shape.head);
  group.add(P.root);

  // what bullets meet: a head and a body, moving with the figure but never drawn
  const headBox = new THREE.Mesh(HEAD_G, proxyMat);
  headBox.position.y = 0.17;
  headBox.visible = false;
  headBox.userData = { part: 'head', owner: group };
  P.head.add(headBox);
  const bodyBox = new THREE.Mesh(BODY_G, proxyMat);
  bodyBox.position.y = 0.76;
  bodyBox.visible = false;
  bodyBox.userData = { part: 'body', owner: group };
  P.root.add(bodyBox);

  const hpGroup = new THREE.Group();
  const top = 2.02 * shape.root[1];
  const back = new THREE.Sprite(barBack);
  const fill = new THREE.Sprite(barFill);
  fill.renderOrder = 1;
  hpGroup.add(back, fill);
  hpGroup.position.y = top;
  hpGroup.visible = false;
  group.add(hpGroup);

  let tag = null;
  if (name && !isLocal) {
    tag = makeNameTag(name, '#ff5a4a');
    tag.position.y = top + 0.22;
    group.add(tag);
  }
  const st = { x: 0, z: 0, v: 0 };
  const seed = Math.random() * 10;
  let t = seed;
  let hit = 0;
  let cold = false;
  let bite = 0;
  let side = 1;
  let gone = -1;
  const fall = { x: 1.45, z: (Math.random() - 0.5) * 0.7, arm: Math.random() };
  return {
    group,
    body: P.root,
    tag,
    hitMeshes: [headBox, bodyBox],
    hpGroup,
    setHpRatio(ratio, camPos) {
      const r = clamp(ratio, 0, 1);
      hpGroup.visible = r < 0.995 && gone < 0;
      if (!hpGroup.visible) return;
      // about as big on the screen from near as from far
      const w = clamp((camPos ? camPos.distanceTo(group.position) : 9) * 0.055, 0.12, 0.8);
      back.scale.set(w, w * 0.075, 1);
      fill.scale.set(w * 0.97 * r, w * 0.045, 1);
      fill.center.set(0.5 / Math.max(r, 0.01), 0.5);
    },
    attack() {
      bite = 0.5;
    },
    /** Shot down: it goes over backwards and lies there. */
    die() {
      gone = 0;
      hpGroup.visible = false;
      if (tag) tag.visible = false;
    },
    animate(dt, camPos, v0) {
      t += dt;
      const v = v0 ?? pace(group, st, dt);
      const slow = cold ? 0.35 : 1;
      const far = camPos ? camPos.distanceTo(group.getWorldPosition(_pos)) : 0;
      HUMAN.near(P, far < (SMALL ? 6 : 20));
      if (gone >= 0) {
        gone += dt;
        const k = clamp(gone / 0.55, 0, 1);
        const e = k * k * (3 - 2 * k);
        P.root.rotation.set(-fall.x * e, 0, fall.z * e);
        P.root.position.y = 0.13 * e * shape.root[2];
        const set = (o, x, z) => {
          o.rotation.x = lerp(o.rotation.x, x, 1 - Math.exp(-9 * dt));
          o.rotation.z = lerp(o.rotation.z, z, 1 - Math.exp(-9 * dt));
        };
        set(P.armL.g, -0.5 - fall.arm, 1.1);
        set(P.armR.g, 0.1 - fall.arm * 1.2, -0.9);
        set(P.armL.elbow, -0.5, 0);
        set(P.armR.elbow, -0.8, 0);
        set(P.legL.g, -0.25, 0.18);
        set(P.legR.g, -0.55, -0.12);
        set(P.legL.knee, 0.35, 0);
        set(P.legR.knee, 0.9, 0);
        set(P.spine, 0.06, 0.1);
        P.head.rotation.x = lerp(P.head.rotation.x, -0.35, 1 - Math.exp(-6 * dt));
        return;
      }
      HUMAN.anim(P, dt * slow, v < 0.3 ? 'idle' : v < 2.6 ? 'walk' : 'run', Math.max(v, 0.9) / shape.root[1]);
      if (bite > 0) bite = Math.max(0, bite - dt);
      const b = Math.sin((bite / 0.5) * Math.PI);
      const s = Math.sin(t * 3.1 + seed);
      const c = Math.cos(t * 2.3 + seed * 2);
      if (type === 'brute') {
        // heavy, shoulders rolling, fists swinging
        P.spine.rotation.x += 0.26 + b * 0.35;
        P.spine.rotation.z += s * 0.09;
        P.armL.g.rotation.set(-0.45 + s * 0.4 - b * 1.7, 0, 0.42);
        P.armR.g.rotation.set(-0.45 - s * 0.4 - b * 1.7, 0, -0.42);
        P.armL.elbow.rotation.x = -0.75 + b * 0.3;
        P.armR.elbow.rotation.x = -0.75 + b * 0.3;
        P.head.rotation.set(-0.3, s * 0.12, c * 0.08);
      } else if (type === 'leaper') {
        // bent low, long arms out in front like an animal
        P.spine.rotation.x += 0.44 - b * 0.15;
        P.armL.g.rotation.set(-1.15 + s * 0.45 - b * 0.7, 0, 0.3);
        P.armR.g.rotation.set(-1.15 - s * 0.45 - b * 0.7, 0, -0.3);
        P.armL.elbow.rotation.x = -0.9 + s * 0.2;
        P.armR.elbow.rotation.x = -0.9 - s * 0.2;
        P.head.rotation.set(-0.62, c * 0.2, s * 0.22);
      } else {
        // arms reaching for you, one higher, head lolling
        P.spine.rotation.x += 0.16 + b * 0.25;
        P.spine.rotation.z += 0.1 * c;
        P.armL.g.rotation.set(-1.5 + s * 0.16 - b * 0.35, -0.1, 0.16);
        P.armR.g.rotation.set(-1.2 - c * 0.2 - b * 0.55, 0.12, -0.2);
        P.armL.elbow.rotation.x = -0.32 - 0.16 * c;
        P.armR.elbow.rotation.x = -0.62 + 0.2 * s;
        P.head.rotation.set(-0.16, s * 0.16, 0.24 + c * 0.12);
      }
      // a bullet jerks it back and to one side
      if (hit > 0) {
        hit = Math.max(0, hit - dt * 5);
        const j = hit * hit * (type === 'brute' ? 0.4 : 1);
        P.spine.rotation.x -= j * 0.5;
        P.spine.rotation.y += j * 0.5 * side;
        P.head.rotation.x -= j * 0.45;
        P.armL.g.rotation.x += j * 0.7;
        P.armR.g.rotation.x += j * 0.5;
      }
      const m = P.mat;
      if (cold) {
        m.color.setRGB(0.55, 0.85, 1.05);
        m.emissive.setRGB(0.012, 0.05, 0.085);
      } else {
        m.color.setRGB(1, 1, 1);
        m.emissive.setRGB(0, 0, 0);
      }
    },
    setWalk() {},
    setFrozen(on) {
      cold = !!on;
    },
    setHitFlash(on) {
      if (!on) return;
      if (hit < 0.4) side = Math.random() < 0.5 ? -1 : 1;
      hit = 1;
    },
    dispose() {
      HUMAN.dispose(P);
      if (tag) {
        tag.material.map.dispose();
        tag.material.dispose();
      }
      void def;
    },
  };
}

/* ---------------- what you hold ---------------- */
export function createViewmodels() {
  const root = new THREE.Group();
  const make = (kind) => {
    const g = new THREE.Group();
    const b = new REAL.Batch();
    const info = GUNS[kind](b);
    gripHand(b);
    foreHand(b, info.fore[1], info.fore[2], kind === 'shotgun' ? 0.022 : 0.026);
    g.add(b.build({ cast: false, receive: false }));
    const flash = muzzleFlash({ smg: 0.17, shotgun: 0.3, rifle: 0.22 }[kind]);
    flash.position.set(...info.muzzle);
    g.add(flash);
    g.visible = false;
    root.add(g);
    return { g, flash };
  };
  const smg = make('smg');
  const shotgun = make('shotgun');
  const rifle = make('rifle');
  smg.g.visible = true;

  // a gas canister with its ring and lever
  const cryo = new THREE.Group();
  {
    const b = new REAL.Batch();
    b.cyl(M.steel, 0, 0, 0, 0.031, 0.031, 0.12, '#59636a', 22);
    b.cyl(M.steel, 0, 0.03, 0, 0.0316, 0.0316, 0.018, '#6fb4cf', 22);
    b.cyl(M.steel, 0, 0.066, 0, 0.03, 0.022, 0.014, '#33383c', 22);
    b.cyl(M.steel, 0, 0.082, 0, 0.012, 0.012, 0.022, '#8d9296', 12);
    b.bar(M.steel, [0.008, 0.09, 0], [0.036, 0.06, 0], 0.004, '#8d9296', 6);
    b.bar(M.steel, [0.036, 0.06, 0], [0.038, -0.03, 0], 0.004, '#8d9296', 6);
    b.geo(M.steel, TORUS(0.014, 0.0016), '#c2c6c8', -0.018, 0.088, 0, 0.6);
    b.at(0, -0.01, 0, 0, 0, 0);
    gripHand(b);
    b.pop();
    cryo.add(b.build({ cast: false, receive: false }));
  }
  cryo.visible = false;

  const claws = new THREE.Group();
  const paw = (s) => {
    const h = new THREE.Group();
    const b = new REAL.Batch();
    b.at(s * 0.24, -0.2, -0.42, s * 0.16, 0.16, s * -0.18);
    deadHand(b, s);
    b.pop();
    h.add(b.build({ cast: false, receive: false }));
    claws.add(h);
    return h;
  };
  const lHand = paw(-1);
  const rHand = paw(1);
  claws.visible = false;
  root.add(cryo, claws);

  let active = 'smg';
  const all = { smg, shotgun, rifle };
  return {
    root,
    setActive(kind) {
      active = kind;
      for (const k in all) all[k].g.visible = k === kind;
      cryo.visible = kind === 'cryo';
      claws.visible = kind === 'claws';
    },
    update({
      recoil = 0,
      flash = false,
      walkBob = 0,
      swing = 0,
      swayX = 0,
      swayY = 0,
      equipT = 0,
      ads = 0,
      reload = 0,
    }) {
      const bx = Math.sin(walkBob) * 0.009 * (1 - ads * 0.75) + swayX * 0.8;
      // reloading: the gun drops and tips over while the hands work, then comes back up
      const r = Math.sin(clamp(reload, 0, 1) * Math.PI);
      const by =
        Math.abs(Math.cos(walkBob)) * 0.011 * (1 - ads * 0.75) + swayY * 0.8 + equipT * 0.22 + r * 0.09;
      for (const k in all) {
        const f = all[k].flash;
        f.visible = flash && active === k && (k !== 'rifle' || ads < 0.75);
        if (f.visible) f.rotation.z = Math.random() * 6.28;
      }
      const tip = -equipT * 0.4 - r * 0.35;
      smg.g.position.set(0.115 + bx, -0.178 - by, -0.375 + recoil * 0.035);
      smg.g.rotation.set(recoil * 0.05 + tip, 0.05 + swayX * 1.4, r * 0.6);
      shotgun.g.position.set(0.12 + bx, -0.17 - by, -0.375 + recoil * 0.07);
      shotgun.g.rotation.set(recoil * 0.16 + tip, 0.05 + swayX * 1.4, r * 0.6);
      const x = lerp(0.12, 0, ads) + bx * (1 - ads * 0.6);
      const y = lerp(-0.17, -0.116, ads) - by * (1 - ads * 0.5);
      rifle.g.position.set(x, y, lerp(-0.375, -0.24, ads) + recoil * 0.05);
      rifle.g.rotation.set(recoil * 0.09 * (1 - ads * 0.6) + tip, lerp(0.05, 0, ads) + swayX * 1.1, r * 0.6);
      rifle.g.visible = active === 'rifle' && ads < 0.82;
      cryo.position.set(0.15 + bx, -0.15 - by, -0.42 + recoil * 0.12);
      const sw = Math.sin(clamp(swing, 0, 1) * Math.PI);
      const idle = Math.sin(walkBob * 0.5) * 0.012;
      rHand.position.set(-sw * 0.2 + bx, sw * 0.1 + idle - by * 0.6, -sw * 0.2);
      rHand.rotation.set(sw * 0.5, sw * 0.3, 0);
      lHand.position.set(sw * 0.08 + bx, -sw * 0.03 - idle - by * 0.6, 0);
    },
    dispose() {
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      for (const k in all) all[k].flash.userData.own.dispose();
    },
  };
}

/* ---------------- the helicopter ---------------- */
export function createRescueChopper() {
  const g = new THREE.Group();
  const H = CARS.heli({ color: '#4d5648', dull: true });
  H.root.scale.setScalar(1.28);
  g.add(H.root);
  // its searchlight, shining down on the pad
  const lampMat = new THREE.MeshBasicMaterial({
    map: REAL.canvas(4, 128, (q) => {
      const l = q.createLinearGradient(0, 0, 0, 128);
      l.addColorStop(0, 'rgba(255,255,255,.75)');
      l.addColorStop(0.5, 'rgba(255,255,255,.22)');
      l.addColorStop(1, 'rgba(255,255,255,0)');
      q.fillStyle = l;
      q.fillRect(0, 0, 4, 128);
    }),
    color: 0xeaf0ff,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 3.6, 13, 28, 1, true), lampMat);
  cone.position.set(0, -5.6, 1.6);
  g.add(cone);
  return {
    group: g,
    update(dt, targetY = 1.2) {
      H.spin(dt, 1);
      g.position.y = lerp(g.position.y, targetY, 1 - Math.exp(-dt * 1.8));
      cone.visible = g.position.y > 3;
      const sway = clamp((g.position.y - 2) / 6, 0, 1);
      H.root.rotation.z = Math.sin(performance.now() * 0.0011) * 0.03 * sway;
      H.root.rotation.x = Math.sin(performance.now() * 0.0008) * 0.025 * sway;
    },
    dispose() {
      H.dispose();
      cone.geometry.dispose();
      lampMat.map.dispose();
      lampMat.dispose();
    },
  };
}
