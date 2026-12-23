// The cars you see. All ten share one set of shapes, drawn together (instanced), only the paint is each car's own:
// a full car near you, a lighter one farther off. Wheels, brake glow and lamps follow the physics.
import { AXLE, NOSE, TAIL, CUTS, skin, shell2, bodyShell, cabinShell, arches, patchOf } from './body.js';
import { livery } from './livery.js';
/* global REAL */
const V3 = THREE.Vector3;
const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const { C } = REAL;
const V = (x, y, z) => new V3(x, y, z);
const plain = (rough = 0.7, metal = 0, side = false) =>
  REAL.vm('plain', side ? { rough, metal, side } : { rough, metal });

/* ---------------- materials ---------------- */
/** Cars never blur with the world that rushes past: they leave a mark (alpha 0) that post.js reads. */
export const MARK = { value: 0 }; // 1 when the picture goes straight to the screen, where alpha means see-through
export function sharp(m) {
  if (m.userData.sharp) return m;
  m.userData.sharp = true;
  const before = m.onBeforeCompile;
  const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (own) before.call(this, sh, r);
    if (m.transparent) return;
    sh.uniforms.gtMark = MARK;
    sh.fragmentShader = `uniform float gtMark;\n${sh.fragmentShader.replace(/}\s*$/, '\n  gl_FragColor.a = gtMark;\n}')}`;
  };
  m.customProgramCacheKey = function () {
    return `${own ? key.call(this) : ''}sharp`;
  };
  if (m.transparent) {
    // see-through things leave the mark of what lies behind them alone
    const add = m.blending === THREE.AdditiveBlending;
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor;
    m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
  }
  return m;
}
/** Black stays black in a low sun: dark plastic gives back less of the light than its shine says. */
function deep(m) {
  const was = m.onBeforeCompile;
  const key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = function (sh, r) {
    was.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.specularColor *= mix( 0.38, 1.0, max( metalnessFactor, smoothstep( 0.01, 0.12, dot( diffuseColor.rgb, vec3( 0.3333 ) ) ) ) );',
    );
  };
  m.customProgramCacheKey = () => `${key}deep`;
  return m;
}
/** The plain paints of a car: like those of real.js, but kept apart so that they can carry the mark. */
const ours = new Map();
function carPlain(src) {
  if (!ours.has(src)) {
    const m = src.clone();
    m.onBeforeCompile = src.onBeforeCompile;
    m.customProgramCacheKey = src.customProgramCacheKey;
    m.userData = { ...src.userData };
    ours.set(src, sharp(deep(m)));
  }
  return ours.get(src);
}
const once = new Map();
const made = (k, f) => {
  if (!once.has(k)) once.set(k, f());
  return once.get(k);
};
const SKIN_VERT = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGP; varying vec3 vGN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position; vGN = normal;');
};
/** Paint: the livery, the holes and joints, road dirt low down, under clear lacquer. */
function paintMat(map, cabin) {
  const m = new THREE.MeshPhysicalMaterial({
    map,
    metalness: 0.3,
    roughness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    envMapIntensity: 0.66,
  });
  m.name = 'paint';
  m.userData.dirt = { value: 0 };
  if (cabin) m.defines = { ...m.defines, GT_CABIN: 1 };
  m.onBeforeCompile = (sh) => {
    SKIN_VERT(sh);
    sh.uniforms.gtDirt = m.userData.dirt;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vGP; varying vec3 vGN; uniform float gtDirt; float gtMatt = 0.0;\n${CUTS}`,
      )
      .replace(
        '#include <map_fragment>',
        `{
  vec3 gN = normalize( vGN );
  float gH = gtHoles( vGP, gN );
  if ( gH < 0.0 ) discard;
  vec3 gX = dFdx( vGP ), gY = dFdy( vGP );
  vec2 gU, gA, gB;
  if ( gN.y > 0.72 ) { gU = vec2( vGP.z + 2.4, vGP.x + 1.0 ); gA = gX.zx; gB = gY.zx; }
  else if ( vGP.x > 0.0 ) { gU = vec2( 2.4 - vGP.z, 3.3 + vGP.y ); gA = vec2( - gX.z, gX.y ); gB = vec2( - gY.z, gY.y ); }
  else { gU = vec2( vGP.z + 2.4, 2.0 + vGP.y ); gA = gX.zy; gB = gY.zy; }
  const vec2 gS = vec2( 1.0 / 4.8, 1.0 / 4.6 );
  vec4 sampledDiffuseColor = textureGrad( map, gU * gS, gA * gS, gB * gS );
  // (sun and sky are bright: paint chips are darker than they look on a screen)
  diffuseColor.rgb *= sampledDiffuseColor.rgb * ( 0.45 + 0.35 * sampledDiffuseColor.rgb );
  float gPx = max( length( gX ), length( gY ) );
  // joints between the panels
  float gL = gtLines( vGP, gN );
  diffuseColor.rgb *= 1.0 - 0.9 * ( 1.0 - smoothstep( 0.0022, 0.0022 + gPx * 1.2, gL ) ) * min( 1.0, 0.0044 / gPx );
  #ifdef GT_CABIN
    // the black band round the glass
    float gK = 1.0 - smoothstep( 0.02, 0.02 + gPx, gH );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.006 ), gK );
  #else
    diffuseColor.rgb *= smoothstep( 0.0, 0.007 + gPx, gH ) * 0.94 + 0.06;
    // carbon below the doors and round the mouth
    float gC = max( smoothstep( 0.178, 0.172, vGP.y ), 0.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), gC );
  #endif
  // dust and rubber, most behind the wheels and low down
  float gW = max( exp( - pow( ( vGP.z - 0.72 ) * 2.2, 2.0 ) ), exp( - pow( ( vGP.z + 2.0 ) * 2.0, 2.0 ) ) );
  float gD = gtDirt * smoothstep( 0.75, 0.12, vGP.y - gW * 0.25 ) * ( 0.35 + 0.65 * rlNoise( vGP.zy * vec2( 9.0, 22.0 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.066, 0.054 ), gD * 0.75 );
  gtMatt = gD;
}
/*map*/`,
      )
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>')
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.95, gtMatt );',
      )
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - gtMatt * 0.9;',
      );
  };
  m.customProgramCacheKey = () => `gtpaint${cabin ? 1 : 0}`;
  return sharp(REAL.patch(m, {}));
}
/** The dark inside of the cabin shell, with the same windows cut out of it. */
const liningMat = () =>
  made('lining', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.85, side: THREE.BackSide });
    m.defines = { ...m.defines, GT_CABIN: 1 };
    m.onBeforeCompile = (sh) => {
      SKIN_VERT(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vGP; varying vec3 vGN;\n${CUTS}`)
        .replace(
          '#include <map_fragment>',
          'if ( gtHoles( vGP, normalize( vGN ) ) < 0.0 ) discard;\n/*map*/',
        );
    };
    m.customProgramCacheKey = () => 'gtlining';
    return sharp(REAL.patch(m, {}));
  });
const glassMat = () =>
  made('glass', () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0x0a0d10,
      roughness: 0.03,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      envMapIntensity: 1.25,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    m.name = 'glass';
    // it reflects more the flatter you look along it, and then hides what is behind
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <output_fragment>',
        `{ float gF = pow( 1.0 - saturate( dot( normalize( vViewPosition ), normal ) ), 3.0 );
diffuseColor.a = clamp( mix( diffuseColor.a, 1.0, gF ) + dot( reflectedLight.directSpecular + clearcoatSpecular, vec3( 0.33 ) ), 0.0, 1.0 ); }
#include <output_fragment>`,
      );
    };
    m.customProgramCacheKey = () => 'gtglass';
    return sharp(REAL.patch(m, {}));
  });
const lampGlass = () =>
  made('lampglass', () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      transparent: true,
      opacity: 0.1,
      envMapIntensity: 1.2,
      depthWrite: false,
    });
    m.name = 'glass';
    return sharp(REAL.patch(m, {}));
  });
const carbonMat = () =>
  made('carbon', () => {
    const map = REAL.canvas(
      64,
      64,
      (g) => {
        // a two-by-two twill
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const over = (x + y) % 4 < 2;
            const l = g.createLinearGradient(
              x * 8,
              y * 8,
              over ? x * 8 + 8 : x * 8,
              over ? y * 8 : y * 8 + 8,
            );
            const [d, u] = over ? ['#15161a', '#2c2e33'] : ['#0b0c0e', '#17181c'];
            l.addColorStop(0, d);
            l.addColorStop(0.5, u);
            l.addColorStop(1, d);
            g.fillStyle = l;
            g.fillRect(x * 8, y * 8, 8, 8);
          }
      },
      { repeat: true },
    );
    const m = new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.55,
      metalness: 0.1,
      specularIntensity: 0.55,
      clearcoat: 0.22,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.55,
      side: THREE.DoubleSide,
    });
    m.name = 'carbon';
    return sharp(REAL.patch(m, { world: 0.055, own: true }));
  });
/** Lamps: how bright is each car's own (the instance colour). */
const lampMat = () =>
  made('lamp', () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.name = 'lamp';
    return sharp(m);
  });

/* ---------------- shapes ---------------- */
/** A thin plate through [x, z] corners (seen from above), y0..y1, both sides mirrored when asked. */
function plate(b, m, pts, y0, y1, color, mirror = false) {
  const go = (P) => {
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const [a, c] = [P[i], P[(i + 1) % n]];
      b.quad(m, [a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [c[0], y0, c[1]], color);
    }
    for (let i = 1; i < n - 1; i++) {
      const [p, q, r] = [P[0], P[i], P[i + 1]];
      b.quad(m, [p[0], y1, p[1]], [r[0], y1, r[1]], [q[0], y1, q[1]], [q[0], y1, q[1]], color);
      b.quad(m, [p[0], y0, p[1]], [q[0], y0, q[1]], [r[0], y0, r[1]], [r[0], y0, r[1]], color);
    }
  };
  // clockwise seen from above
  const area = pts.reduce((s, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const P = area > 0 ? pts : pts.slice().reverse();
  go(P);
  if (mirror) go(P.map(([x, z]) => [-x, z]).reverse());
}
/** A wing section swept across the car: chord c, at (y, z), tilted, with a little curve. */
function wing(b, m, half, y, z, c, tilt, color, camber = 0.09, thick = 0.1) {
  const n = 12;
  const P = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const yc = -camber * 4 * t * (1 - t) * c;
    const th = thick * c * (1.5 * Math.sqrt(t) * (1 - t) + 0.02);
    P.push([t, yc + th / 2, yc - th / 2]);
  }
  const at = (t, h) => {
    // t from the front edge back; the back edge stands higher
    const zz = (0.5 - t) * c;
    return [y + h * Math.cos(tilt) - zz * Math.sin(tilt), z + zz * Math.cos(tilt) + h * Math.sin(tilt)];
  };
  for (const k of [1, 2]) {
    for (let i = 0; i < n; i++) {
      const a = at(P[i][0], P[i][k]);
      const d = at(P[i + 1][0], P[i + 1][k]);
      const q = [
        [half, a[0], a[1]],
        [-half, a[0], a[1]],
        [-half, d[0], d[1]],
        [half, d[0], d[1]],
      ];
      if (k === 1) b.quad(m, q[3], q[0], q[1], q[2], color);
      else b.quad(m, q[2], q[1], q[0], q[3], color);
    }
  }
}
/** A sheet that follows the lower skin a little way inside it, for what shows through the holes. */
function behind(b, m, zs, ys, depth, color, front) {
  for (let i = 0; i < zs.length - 1; i++)
    for (let j = 0; j < ys.length - 1; j++) {
      const p = (x, y) => [x, y, front(x, y) - depth];
      b.quad(m, p(zs[i], ys[j]), p(zs[i + 1], ys[j]), p(zs[i + 1], ys[j + 1]), p(zs[i], ys[j + 1]), color);
    }
}

/** Everything but the paint, the glass and the lamps. */
function trim(hi) {
  const b = new REAL.Batch();
  const K = carbonMat();
  const black = plain(0.8);
  const dark = plain(0.55, 0.2);
  const metal = plain(0.35, 0.9);
  /* floor, splitter, skirts, diffuser */
  b.box(black, 0, 0.15, 0, 1.5, 0.06, 3.9, '#0a0a0b');
  const nose = [];
  for (let i = 0; i <= 14; i++) {
    const x = lerp(-0.99, 0.99, i / 14);
    nose.push([x, 2.395 - 0.34 * Math.abs(x / 0.99) ** 2.6]);
  }
  plate(b, K, [...nose, [0.99, 1.78], [-0.99, 1.78]], 0.075, 0.092, '#ffffff');
  for (const s of [1, -1]) {
    // the ends of the splitter turn up
    b.quad(
      K,
      [0.99 * s, 0.075, 2.07],
      [0.99 * s, 0.075, 1.8],
      [0.975 * s, 0.17, 1.8],
      [0.975 * s, 0.15, 1.98],
      '#ffffff',
    );
    // side skirts
    b.at(0, 0, 0);
    plate(
      b,
      K,
      [
        [0.86 * s, 0.94],
        [0.965 * s, 0.9],
        [0.985 * s, -0.88],
        [0.86 * s, -0.92],
      ],
      0.1,
      0.115,
      '#ffffff',
    );
    b.quad(
      K,
      [0.985 * s, 0.1, -0.88],
      [0.965 * s, 0.1, 0.5],
      [0.965 * s, 0.12, 0.5],
      [0.985 * s, 0.155, -0.88],
      '#ffffff',
    );
    b.pop();
    // little wings on the corners of the nose
    if (hi)
      for (const [y, z0, z1, w] of [
        [0.33, 1.78, 2.08, 0.1],
        [0.455, 1.78, 2.0, 0.075],
      ]) {
        const x0 = (z, yy) => {
          let t = 0;
          for (let q = 0, a = 0, c = 0.7; q < 16; q++) {
            t = (a + c) / 2;
            if (skin(z, t)[1] < yy) a = t;
            else c = t;
          }
          return skin(z, t)[0];
        };
        const A = [(x0(z1, y) - 0.02) * s, y - 0.02, z1 - 0.12];
        const B = [(x0(z0, y + 0.06) - 0.01) * s, y + 0.07, z0];
        b.quad(
          K,
          A,
          B,
          [(Math.abs(B[0]) + w) * s, y + 0.075, z0],
          [(Math.abs(A[0]) + w * 0.6) * s, y - 0.02, z1 - 0.16],
          '#ffffff',
        );
        b.quad(
          K,
          [(Math.abs(B[0]) + w) * s, y + 0.075, z0],
          [(Math.abs(B[0]) + w) * s, y + 0.115, z0 + 0.01],
          [(Math.abs(A[0]) + w * 0.6) * s, y + 0.02, z1 - 0.17],
          [(Math.abs(A[0]) + w * 0.6) * s, y - 0.02, z1 - 0.16],
          '#ffffff',
        );
      }
  }
  // the diffuser rises under the tail, with fins; dark behind it
  b.quad(K, [0.74, 0.12, -1.66], [-0.74, 0.12, -1.66], [-0.8, 0.31, -2.235], [0.8, 0.31, -2.235], '#ffffff');
  b.box(black, 0, 0.38, -2.06, 1.62, 0.17, 0.2, '#070708');
  for (const x of [-0.8, -0.48, -0.16, 0.16, 0.48, 0.8]) {
    const P = [
      [x, 0.1, -1.72],
      [x, 0.135, -2.225],
      [x, 0.32, -2.225],
      [x, 0.14, -1.72],
    ];
    b.quad(K, ...P, '#ffffff');
  }
  b.box(K, 0, 0.318, -2.225, 1.62, 0.018, 0.035, '#ffffff');
  /* tail pipes */
  for (const s of [1, -1]) {
    b.cyl(metal, 0.2 * s, 0.42, -2.24, 0.052, 0.052, 0.16, '#8d8a86', hi ? 18 : 8, PI / 2);
    b.cyl(black, 0.2 * s, 0.42, -2.323, 0.043, 0.043, 0.004, '#050505', hi ? 18 : 8, PI / 2);
  }
  /* behind the holes */
  const front = (x, y) => 2.33 - 0.38 * (Math.abs(x) / 0.95) ** 2.6 - 0.15 * Math.abs((y - 0.31) / 0.24) ** 3;
  behind(b, black, [-0.86, -0.6, -0.3, 0, 0.3, 0.6, 0.86], [0.15, 0.3, 0.45], 0.17, '#050506', front);
  if (hi) {
    // slats and a mesh in the mouth, brake ducts at its sides
    for (let i = 0; i < 6; i++) {
      const y = 0.2 + i * 0.037;
      for (let k = 0; k < 6; k++) {
        const x0 = lerp(-0.47, 0.47, k / 6);
        const x1 = lerp(-0.47, 0.47, (k + 1) / 6);
        b.bar(dark, [x0, y, front(x0, y) - 0.06], [x1, y, front(x1, y) - 0.06], 0.006, '#1b1c1f', 5);
      }
    }
    for (let k = 0; k <= 16; k++) {
      const x = lerp(-0.46, 0.46, k / 16);
      b.bar(dark, [x, 0.19, front(x, 0.19) - 0.065], [x, 0.4, front(x, 0.4) - 0.065], 0.003, '#141518', 4);
    }
    // a radiator far inside
    b.box(dark, 0, 0.3, 2.02, 0.95, 0.24, 0.03, '#26282b');
    for (const s of [1, -1]) {
      b.cyl(black, 0.68 * s, 0.3, 2.0, 0.075, 0.09, 0.16, '#101113', 14, PI / 2);
      // tow hook
    }
    b.box(plain(0.5), 0.3, 0.17, 2.3, 0.025, 0.028, 0.06, '#c81a1f');
  }
  // bonnet vents: a dark box with blades in it
  for (const s of [1, -1]) {
    b.box(black, 0.31 * s, 0.6, 1.34, 0.42, 0.02, 0.42, '#060607');
    if (hi)
      for (let i = 0; i < 4; i++) {
        b.at(0.31 * s, 0.722 - i * 0.012, 1.25 + i * 0.062, 0, -0.5);
        b.box(K, 0, 0, 0, 0.4, 0.006, 0.07, '#ffffff');
        b.pop();
      }
    // wing slots, flank slots
    b.box(black, 0.785 * s, 0.745, 1.3, 0.2, 0.012, 0.42, '#070708');
    b.box(black, 0.76 * s, 0.48, 0.865, 0.2, 0.42, 0.19, '#050506');
    b.box(black, 0.76 * s, 0.63, -0.8, 0.2, 0.32, 0.4, '#050506');
    if (hi)
      for (let i = 0; i < 4; i++)
        b.box(dark, 0.885 * s, 0.37 + i * 0.075, 0.865, 0.03, 0.012, 0.13, '#17181a');
  }
  // the tail behind its holes
  b.box(black, 0, 0.56, -2.13, 1.3, 0.2, 0.02, '#060607');
  if (hi)
    for (let i = 0; i < 26; i++)
      b.box(dark, lerp(-0.58, 0.58, i / 25), 0.565, -2.165, 0.005, 0.15, 0.006, '#17181b');
  if (hi) for (let i = 0; i < 4; i++) b.box(dark, 0, 0.51 + i * 0.037, -2.165, 1.18, 0.005, 0.006, '#17181b');
  for (const s of [1, -1]) {
    b.at(0.615 * s, 0.73, tailZ(0.62, 0.73) + 0.075, -s * 0.17);
    b.box(black, 0, 0, 0, 0.52, 0.12, 0.02, '#140506');
    b.pop();
  }
  /* the big wing on two swan necks */
  wing(b, K, 0.93, 1.165, -2.12, 0.31, 0.16, '#ffffff', 0.1, 0.11);
  b.box(K, 0, 1.205, -2.275, 1.86, 0.03, 0.008, '#ffffff');
  for (const s of [1, -1]) {
    // end plates, cut back at the lower front corner
    const E = [
      [1.06, -1.98],
      [1.215, -1.935],
      [1.235, -2.29],
      [1.03, -2.3],
      [1.0, -2.2],
    ];
    for (const x of [0.93, 0.942])
      for (let i = 1; i < E.length - 1; i++) {
        const q = [E[0], E[i], E[i + 1]].map(([y, z]) => [x * s, y, z]);
        const P = [q[0], q[1], q[2], q[2]];
        b.quad(K, ...P, '#ffffff');
      }
    // swan necks: up from the deck, over, and down to the top of the wing
    const N = 14;
    const at = (t) => {
      const u = 1 - t;
      const mix = (a, c, d, f) => u * u * u * a + 3 * u * u * t * c + 3 * u * t * t * d + t * t * t * f;
      return [mix(0.85, 1.06, 1.36, 1.165), mix(-1.66, -1.7, -1.9, -2.1)];
    };
    const ring = [];
    for (let i = 0; i <= N; i++) {
      const [y0, z0] = at(Math.max(0, i / N - 0.02));
      const [y1, z1] = at(Math.min(1, i / N + 0.02));
      const [y, z] = at(i / N);
      const l = Math.hypot(y1 - y0, z1 - z0);
      const w = lerp(0.075, 0.035, i / N);
      const [ny, nz] = [((z1 - z0) / l) * w, (-(y1 - y0) / l) * w];
      ring.push([
        [y + ny, z + nz],
        [y - ny, z - nz],
      ]);
    }
    for (let i = 0; i < N; i++)
      for (const x of [0.335 * s - 0.006, 0.335 * s + 0.006]) {
        const [a, c] = [ring[i], ring[i + 1]];
        b.quad(K, [x, ...a[0]], [x, ...a[1]], [x, ...c[1]], [x, ...c[0]], '#ffffff');
      }
  }
  /* mirrors on thin stalks */
  for (const s of [1, -1]) {
    b.bar(K, [0.82 * s, 0.84, 0.62], [0.985 * s, 0.93, 0.56], 0.012, '#ffffff', 5);
    b.at(1.03 * s, 0.955, 0.55, s * 0.1);
    b.geo(
      K,
      REAL.shape('mirror', () => {
        const g = new THREE.SphereGeometry(1, 14, 10, 0, PI * 2, 0, PI);
        g.scale(0.105, 0.062, 0.07);
        // flat where the glass sits
        const a = g.attributes.position;
        for (let i = 0; i < a.count; i++) if (a.getZ(i) < -0.034) a.setZ(i, -0.034);
        g.computeVertexNormals();
        return g;
      }),
      '#ffffff',
    );
    b.geo(
      plain(0.05, 1),
      REAL.shape('mirrorGlass', () =>
        new THREE.CircleGeometry(1, 24).scale(0.084, 0.048, 1).rotateY(PI).translate(0, 0, -0.0355),
      ),
      '#6f7981',
    );
    b.pop();
  }
  /* on the roof: an aerial, on the tail: the rain lamp's housing; on the screen: one long wiper */
  if (hi) {
    b.bar(black, [0.2, 1.2, -0.75], [0.2, 1.36, -0.84], 0.004, '#101010', 5);
    b.box(black, 0, 0.45, -2.27, 0.12, 0.09, 0.04, '#0b0b0c');
    b.bar(black, [0.06, 0.885, 0.79], [-0.1, 1.1, 0.33], 0.007, '#0d0d0e', 5);
    b.bar(black, [-0.02, 0.96, 0.655], [-0.115, 1.12, 0.285], 0.011, '#0d0d0e', 5);
    // bonnet pins
    for (const s of [1, -1]) b.cyl(metal, 0.45 * s, 0.61, 2.0, 0.014, 0.014, 0.012, '#b9bcc0', 10);
  }
  /* inside: a floor, the dash, a cage, the seat */
  b.box(black, 0, 0.32, -0.3, 1.5, 0.02, 1.9, '#0b0b0c');
  b.box(black, 0, 0.55, -1.22, 1.35, 0.5, 0.03, '#0c0c0d');
  b.box(plain(0.9), 0, 0.72, 0.6, 1.4, 0.2, 0.34, '#0f1012');
  const tube = (a, c) => b.bar(plain(0.45, 0.1), a, c, 0.02, '#c9ccce', hi ? 7 : 4);
  for (const s of [1, -1]) {
    tube([0.63 * s, 0.4, -0.52], [0.5 * s, 1.12, -0.5]);
    tube([0.7 * s, 0.4, 0.66], [0.63 * s, 0.86, 0.58]);
    tube([0.63 * s, 0.86, 0.58], [0.49 * s, 1.13, 0.05]);
    tube([0.49 * s, 1.13, 0.05], [0.5 * s, 1.12, -0.5]);
    tube([0.5 * s, 1.12, -0.5], [0.45 * s, 0.88, -1.3]);
    tube([0.68 * s, 0.42, 0.6], [0.63 * s, 0.72, -0.5]);
    tube([0.68 * s, 0.7, 0.6], [0.63 * s, 0.42, -0.5]);
  }
  tube([-0.5, 1.12, -0.5], [0.5, 1.12, -0.5]);
  tube([-0.49, 1.13, 0.05], [0.49, 1.13, 0.05]);
  tube([-0.62, 0.45, -0.52], [0.5, 1.1, -0.5]);
  seat(b, hi);
  return b;
}
function seat(b, hi) {
  const m = plain(0.9);
  b.at(0.36, 0, 0);
  b.box(m, 0, 0.42, -0.12, 0.44, 0.1, 0.5, '#101114');
  b.at(0, 0.7, -0.42, 0, -0.2);
  b.box(m, 0, 0, 0, 0.44, 0.62, 0.09, '#101114');
  if (hi) for (const s of [1, -1]) b.box(m, 0.215 * s, 0.24, 0.1, 0.05, 0.2, 0.22, '#101114');
  for (const s of [1, -1]) b.box(m, 0.225 * s, -0.12, 0.08, 0.05, 0.3, 0.16, '#101114');
  b.pop();
  b.pop();
}
/** The driver, in the seat; the helmet is white so that each car can tint its own. */
function driver(b, hi) {
  const suit = plain(0.85);
  b.at(0.36, 0, 0);
  b.at(0, 0.7, -0.26, 0, -0.16);
  b.ball(suit, 0, 0, 0, [0.2, 0.27, 0.13], '#23262c', hi ? 14 : 8);
  b.pop();
  for (const s of [1, -1]) {
    b.ball(suit, 0.19 * s, 0.83, -0.22, 0.08, '#23262c', 8);
    b.bar(suit, [0.2 * s, 0.82, -0.21], [0.26 * s, 0.66, 0.02], 0.048, '#23262c', 7);
    b.bar(suit, [0.26 * s, 0.66, 0.02], [0.15 * s, 0.76, 0.23], 0.04, '#23262c', 7);
    b.ball(suit, 0.15 * s, 0.77, 0.25, 0.045, '#c9cbcf', 8);
    if (hi) b.box(suit, 0.07 * s, 0.74, -0.135, 0.045, 0.3, 0.012, '#a3171c');
  }
  // the wheel
  b.at(0, 0.77, 0.27, 0, -0.42);
  b.geo(
    suit,
    REAL.shape('rim', () => new THREE.TorusGeometry(0.15, 0.016, 6, hi ? 22 : 10)),
    '#0c0c0d',
  );
  b.box(suit, 0, 0, 0, 0.26, 0.05, 0.02, '#131416');
  b.pop();
  b.pop();
}
function helmet(b, hi) {
  b.at(0.36, 0.985, -0.23, 0, 0.06);
  b.ball(plain(0.22), 0, 0, 0, [0.128, 0.142, 0.155], '#ffffff', hi ? 24 : 10);
  b.ball(plain(0.22), 0, -0.06, 0.03, [0.105, 0.085, 0.125], '#ffffff', hi ? 18 : 8);
  // the dark visor
  b.geo(
    plain(0.08, 0.6),
    REAL.shape(`visor${hi}`, () => {
      const g = new THREE.SphereGeometry(1, hi ? 20 : 8, 6, 0.42, PI - 0.84, 1.18, 0.56);
      g.scale(0.134, 0.146, 0.161);
      return g;
    }),
    '#16181d',
  );
  b.pop();
}
const EYES = [
  [0.625, 1.952],
  [0.715, 1.895],
];
/** Height of the skin at x, z (on top). */
function topAt(x, z) {
  let zp = z;
  let t = 0.6;
  for (let k = 0; k < 4; k++) {
    let [a, c] = [0.35, 1];
    for (let q = 0; q < 18; q++) {
      t = (a + c) / 2;
      if (skin(zp, t)[0] > x) a = t;
      else c = t;
    }
    zp += z - skin(zp, t)[2];
  }
  return skin(zp, t)[1];
}
/** Where the tail is, at x and y. */
const tailZ = (x, y) => TAIL + 0.12 * (Math.abs(x) / 0.95) ** 3 + 0.09 * clamp((0.75 - y) / 0.45, 0, 1);
/** Head lamps and tail lamps, in vertex colours; `red` for the tail. */
function lampGeo(tail) {
  const b = new REAL.Batch();
  const m = lampMat();
  if (tail) {
    for (const s of [1, -1]) {
      for (let i = 0; i < 10; i++) {
        const x = 0.405 + i * 0.048;
        const z = tailZ(x, 0.73) + 0.035;
        b.box(m, x * s, 0.742 - i * 0.0008, z, 0.04, 0.016, 0.004, '#ff0300');
        b.box(m, x * s, 0.718 - i * 0.0018, z, 0.04, 0.007, 0.004, '#a00200');
      }
    }
    b.box(m, 0, 0.45, -2.294, 0.09, 0.06, 0.004, '#ff0300');
  } else {
    for (const s of [1, -1]) {
      // two projectors and a line of light along the outer edge, a little under the glass
      for (const [x, z] of EYES)
        b.geo(
          m,
          REAL.shape('eye', () => new THREE.SphereGeometry(1, 14, 10)),
          '#dfe9ff',
          x * s,
          topAt(x, z) - 0.045,
          z,
          0,
          0,
          0,
          0.021,
        );
      for (let i = 0; i < 12; i++) {
        const t = i / 11;
        const [x, z] = [lerp(0.575, 0.815, t), lerp(2.03, 1.868, t)];
        b.box(m, x * s, topAt(x, z) - 0.02, z, 0.02, 0.005, 0.012, '#cfe0ff');
      }
    }
  }
  return b.build({ cast: false, receive: false }).children[0].geometry;
}
/** The dark bowls the head lamps sit in. */
function lampBowl(b) {
  b.geo(plain(0.3, 0.4, true), patchOf(1.79, 2.14, 0.44, 0.78, -0.06), '#0b0c0f');
  for (const s of [1, -1])
    for (const [x, z] of EYES)
      b.geo(
        plain(0.12, 1),
        REAL.shape('ring', () => new THREE.TorusGeometry(0.028, 0.008, 8, 20)),
        '#aab0b8',
        x * s,
        topAt(x, z) - 0.05,
        z - 0.006,
        s * 0.35,
        -0.4,
      );
}

/* ---------------- wheels ---------------- */
const WALL = () =>
  made('tyreTex', () => {
    // u round the tyre, v from the rim out and over the tread
    const t = REAL.canvas(
      1024,
      128,
      (g, w, h) => {
        g.fillStyle = '#1b1b1c';
        g.fillRect(0, 0, w, h);
        // the tread: worn, with small bits of rubber picked up
        g.fillStyle = '#222223';
        g.fillRect(0, 0, w, h * 0.36);
        const r = REAL.rng(4);
        for (let i = 0; i < 1600; i++) {
          g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '90,88,86'},${0.08 + r() * 0.16})`;
          g.fillRect(r() * w, r() * h * 0.36, 4 + r() * 26, 1);
        }
        g.fillStyle = '#e9c21b';
        g.font = `italic 800 40px "Barlow Condensed", "Arial Narrow", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const x of [0.25, 0.75]) {
          g.fillText('VELOCE', x * w, h * 0.7);
          g.fillRect((x - 0.25) * w + 130, h * 0.685, 130, 4);
        }
      },
      { srgb: true, repeat: true },
    );
    return t;
  });
function wheelShapes(hi) {
  const seg = hi ? 48 : 18;
  const R = AXLE.R;
  /* tyre: x is the axle, +x the outer face */
  const prof = [
    // [x, r, v]
    [-0.13, 0.235, 0.9],
    [-0.152, 0.27, 0.8],
    [-0.158, 0.305, 0.6],
    [-0.146, 0.332, 0.4],
    [-0.118, R, 0.34],
    [0, R + 0.0015, 0.15],
    [0.118, R, 0.02],
    [0.146, 0.332, 0.4],
    [0.158, 0.305, 0.55],
    [0.152, 0.27, 0.85],
    [0.13, 0.235, 0.98],
  ];
  const lathe = (P, n) => {
    const pos = [];
    const uv = [];
    const idx = [];
    const m = P.length;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI * 2;
      for (const [x, r, v] of P) {
        pos.push(x, Math.cos(a) * r, Math.sin(a) * r);
        uv.push(-i / n, 1 - (v ?? 0));
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m - 1; j++) {
        const q = i * m + j;
        idx.push(q, q + m, q + 1, q + m, q + m + 1, q + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const tyre = lathe(prof, seg);
  /* the rim: a deep barrel, ten spokes in pairs, a centre lock */
  const b = new REAL.Batch();
  const m = plain(0.32, 0.85);
  const col = '#3b3e43';
  b.geo(
    m,
    lathe(
      [
        [0.134, 0.247],
        [0.142, 0.243],
        [0.138, 0.232],
        [0.1, 0.225],
        [-0.02, 0.212],
        [-0.12, 0.222],
        [-0.135, 0.24],
      ],
      seg,
    ),
    '#8c9197',
  );
  if (hi) {
    for (let i = 0; i < 10; i++) {
      const a = (Math.floor(i / 2) / 5) * PI * 2 + (i % 2 ? 0.2 : -0.2);
      const a0 = (Math.floor(i / 2) / 5) * PI * 2 + (i % 2 ? 0.1 : -0.1);
      const p = (r, an, x, w) => {
        const [c, s] = [Math.cos(an), Math.sin(an)];
        return [
          [x, c * r - s * w, s * r + c * w],
          [x, c * r + s * w, s * r - c * w],
        ];
      };
      const [A, B] = p(0.05, a0, 0.075, 0.018);
      const [Cc, D] = p(0.236, a, 0.118, 0.012);
      const [E, F] = p(0.05, a0, 0.03, 0.022);
      const [G, H] = p(0.23, a, 0.07, 0.018);
      const both = (P, color) => {
        b.quad(m, ...P, color);
        b.quad(m, ...P.slice().reverse(), color);
      };
      both([B, A, Cc, D], '#a4a9af');
      both([A, E, G, Cc], col);
      both([F, B, D, H], col);
    }
  }
  b.cyl(m, 0.055, 0, 0, 0.062, 0.05, 0.06, '#8c9197', 20, 0, PI / 2);
  b.cyl(plain(0.35, 0.6), 0.095, 0, 0, 0.034, 0.028, 0.045, '#b3151b', 6, 0, PI / 2);
  const rim = b.build().children[0].geometry;
  /* what does not turn: disc and calliper */
  const s = new REAL.Batch();
  const steel = plain(0.38, 0.9);
  s.cyl(steel, 0.005, 0, 0, 0.19, 0.19, 0.03, '#6f7072', hi ? 36 : 12, 0, PI / 2);
  s.cyl(plain(0.6, 0.5), 0.022, 0, 0, 0.1, 0.1, 0.012, '#26282b', 20, 0, PI / 2);
  if (hi)
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * PI * 2;
      const r = 0.125 + (i % 3) * 0.022;
      s.cyl(
        plain(0.8),
        0.0205,
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.005,
        0.005,
        0.001,
        '#17181a',
        6,
        0,
        PI / 2,
      );
    }
  for (let i = -2; i <= 2; i++) {
    const a = PI + i * 0.17;
    s.at(0.005, Math.sin(a + PI / 2) * 0.165 * 0 + Math.sin(a) * 0.165, Math.cos(a) * 0.165, 0, -a);
    s.box(plain(0.4, 0.2), 0, 0, 0, 0.095, 0.05, 0.075, '#c9a012');
    s.pop();
  }
  const hub = s.build().children[0].geometry;
  return { tyre, rim, hub };
}

/**
 * All the cars. list: [{ paint: { a, b, c, look, num, name }, helmet }]. The first is the player's.
 * update(states, eye): states[i] = { m: body matrix, wheels: [matrix (hub), turn][4], heat [4], brake, lights, glow, hide }.
 */
export function makeFleet(scene, list, { low = false, size = 1024, playerSize = 2048 } = {}) {
  const n = list.length;
  const group = new THREE.Group();
  scene.add(group);
  const geos = made('geos', () => {
    const [edge, tub] = arches(true);
    const [edge2, tub2] = arches(false);
    const near = trim(true);
    lampBowl(near);
    near.geo(plain(0.95, 0, true), tub, '#0a0a0b');
    near.geo(plain(0.5), edge, '#0c0c0d');
    const far = trim(false);
    far.geo(plain(0.95, 0, true), tub2, '#0a0a0b');
    far.geo(plain(0.5), edge2, '#0c0c0d');
    const [d1, d2] = [new REAL.Batch(), new REAL.Batch()];
    driver(d1, true);
    driver(d2, false);
    const [h1, h2] = [new REAL.Batch(), new REAL.Batch()];
    helmet(h1, true);
    helmet(h2, false);
    const parts = (b) => b.build().children.map((o) => [o.geometry, carPlain(o.material)]);
    return {
      body: [bodyShell(true), bodyShell(false)],
      cabin: [cabinShell(true), cabinShell(false)],
      trim: [parts(near), parts(far)],
      helmet: [parts(h1)[0], parts(h2)[0]],
      driver: [parts(d1)[0], parts(d2)[0]],
      glass: [cabinShell(true, 0.006), cabinShell(false, 0.006)],
      lining: cabinShell(false, 0.022),
      lampGlass: patchOf(1.79, 2.13, 0.44, 0.78, -0.004),
      head: lampGeo(false),
      tail: lampGeo(true),
      wheel: [wheelShapes(true), wheelShapes(false)],
    };
  });
  const many = (geo, material, count, { cast = true, tint = false, order } = {}) => {
    const m = new THREE.InstancedMesh(geo, material, count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = cast;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    if (tint) for (let i = 0; i < count; i++) m.setColorAt(i, new THREE.Color(1, 1, 1));
    if (order) m.renderOrder = order;
    group.add(m);
    return m;
  };
  const LV = low ? [1] : [0, 1];
  const tyreM = made('tyre', () =>
    sharp(REAL.patch(new THREE.MeshStandardMaterial({ map: WALL(), roughness: 0.82 }), {})),
  );
  const sets = [0, 1].map((lv) =>
    LV.includes(lv)
      ? {
          trim: geos.trim[lv].map(([g, m]) => many(g, m, n)),
          helmet: many(...geos.helmet[lv], n, { tint: true }),
          driver: many(...geos.driver[lv], n),
          glass: many(geos.glass[lv], glassMat(), n, { cast: false, order: 3 }),
          tyre: many(geos.wheel[lv].tyre, tyreM, n * 4),
          rim: many(geos.wheel[lv].rim, carPlain(plain(0.32, 0.85).userData.into), n * 4),
          hub: many(geos.wheel[lv].hub, carPlain(plain(0.38, 0.9).userData.into), n * 4, { cast: false }),
        }
      : null,
  );
  const lining = many(geos.lining, liningMat(), n, { cast: false });
  const lampG = many(geos.lampGlass, lampGlass(), n, { cast: false, order: 3 });
  const head = many(geos.head, lampMat(), n, { cast: false, tint: true });
  const tail = many(geos.tail, lampMat(), n, { cast: false, tint: true });
  /* spokes at speed: a blurred disc over the wheel */
  const blur = many(
    made('blurG', () => {
      const g = new THREE.CircleGeometry(0.238, 40);
      g.rotateY(PI / 2);
      return g;
    }),
    made('blurM', () => {
      const t = REAL.canvas(256, 256, (g, w) => {
        const k = w / 2;
        const q = g.createRadialGradient(k, k, 0, k, k, k);
        for (const [o, c] of [
          [0, 'rgba(150,20,26,1)'],
          [0.13, 'rgba(150,20,26,1)'],
          [0.16, 'rgba(78,81,86,1)'],
          [0.25, 'rgba(72,75,80,.96)'],
          [0.36, 'rgba(52,54,58,.8)'],
          [0.9, 'rgba(44,46,50,.62)'],
          [0.935, 'rgba(120,124,130,.95)'],
          [1, 'rgba(120,124,130,1)'],
        ])
          q.addColorStop(o, c);
        g.fillStyle = q;
        g.beginPath();
        g.arc(k, k, k, 0, 7);
        g.fill();
      });
      const m = new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        roughness: 0.4,
        metalness: 0.45,
        depthWrite: false,
      });
      return sharp(REAL.patch(m, {}));
    }),
    n * 4,
    { cast: false, order: 2 },
  );
  /* discs that glow */
  const glow = many(
    made('glowG', () => {
      const g = new THREE.RingGeometry(0.1, 0.188, 36);
      g.rotateY(PI / 2);
      g.translate(0.0245, 0, 0);
      return g;
    }),
    made('glowM', () =>
      sharp(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      ),
    ),
    n * 4,
    { cast: false, tint: true, order: 1 },
  );
  /* the dark that always lies under a car, whatever the light */
  const under = many(
    made('underG', () => new THREE.PlaneGeometry(2.9, 5.7).rotateX(-PI / 2)),
    made('underM', () => {
      const t = REAL.canvas(128, 256, (g, w, h) => {
        g.filter = 'blur(11px)';
        g.fillStyle = 'rgba(0,0,0,.78)';
        g.fillRect(w * 0.2, h * 0.11, w * 0.6, h * 0.78);
      });
      const m = new THREE.MeshBasicMaterial({
        map: t,
        color: 0x000000,
        transparent: true,
        depthWrite: false,
        fog: false,
      });
      m.polygonOffset = true;
      m.polygonOffsetFactor = -4;
      m.polygonOffsetUnits = -4;
      return m;
    }),
    n,
    { cast: false, order: 1 },
  );
  under.receiveShadow = false;
  /* the paint, each its own */
  const cars = list.map((o, i) => {
    const map = livery(i ? size : playerSize, { ...o.paint, seed: i + 1 });
    map.anisotropy = low ? 2 : 8;
    const [m1, m2] = [paintMat(map, false), paintMat(map, true)];
    m2.userData.dirt = m1.userData.dirt;
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    const mesh = (geo, m) => {
      const q = new THREE.Mesh(geo, m);
      q.castShadow = q.receiveShadow = true;
      g.add(q);
      return q;
    };
    const lv = low ? 1 : 0;
    const body = mesh(geos.body[lv], m1);
    const cabin = mesh(geos.cabin[lv], m2);
    group.add(g);
    return { g, body, cabin, m1, m2, map, helmet: C(o.helmet || o.paint.b), dent: null, lv };
  });
  const tmp = new THREE.Matrix4();
  const q = new THREE.Matrix4();
  const tint = new THREE.Color();
  const p = V(0, 0, 0);
  const fleet = {
    group,
    cars,
    near: low ? 0 : 42,
    /** Paint a car anew (the garage). */
    repaint(i, paint) {
      const c = cars[i];
      const map = livery(i ? size : playerSize, { ...paint, seed: i + 1 });
      map.anisotropy = low ? 2 : 8;
      c.map.dispose();
      c.map = c.m1.map = c.m2.map = map;
      c.helmet = C(paint.b);
    },
    update(states, eye) {
      const at = [0, 0];
      const aw = [0, 0];
      let all = 0;
      let wh = 0;
      let bl = 0;
      let gl = 0;
      states.forEach((s, i) => {
        const c = cars[i];
        c.g.visible = !s.gone;
        if (s.gone) return;
        c.g.matrix.copy(s.m);
        c.g.matrixWorldNeedsUpdate = true;
        c.m1.userData.dirt.value = s.dirt || 0;
        p.setFromMatrixPosition(s.m);
        const lv = low || p.distanceTo(eye) > fleet.near ? 1 : 0;
        if (lv !== c.lv && !c.dent) {
          c.body.geometry = geos.body[lv];
          c.cabin.geometry = geos.cabin[lv];
          c.lv = lv;
        }
        c.cabin.visible = !s.inside;
        const S = sets[lv];
        const k = at[lv]++;
        for (const m of S.trim) m.setMatrixAt(k, s.m);
        if (s.inside) q.makeScale(0, 0, 0);
        S.helmet.setMatrixAt(k, s.inside ? q : s.m);
        S.driver.setMatrixAt(k, s.inside ? q : s.m);
        S.helmet.setColorAt(k, c.helmet);
        S.glass.setMatrixAt(k, s.inside ? q : s.m);
        lining.setMatrixAt(all, s.m);
        under.setMatrixAt(all, s.floor || s.m);
        lampG.setMatrixAt(all, s.m);
        head.setMatrixAt(all, s.m);
        tail.setMatrixAt(all, s.m);
        head.setColorAt(all, tint.setScalar(0.35 + (s.lights || 0) * 5));
        tail.setColorAt(all, tint.setScalar(0.1 + (s.lights || 0) * 0.22 + (s.brake > 0.05 ? 1.1 : 0)));
        all++;
        s.wheels.forEach(([hub, turn], w) => {
          const j = aw[lv]++;
          S.hub.setMatrixAt(j, hub);
          tmp.makeRotationX(turn).premultiply(hub);
          S.tyre.setMatrixAt(j, tmp);
          const fast = Math.abs(s.rate[w]) > 17;
          S.rim.setMatrixAt(j, fast ? q.makeScale(0, 0, 0) : tmp);
          if (fast) {
            tmp.makeTranslation(0.112, 0, 0).premultiply(hub);
            blur.setMatrixAt(bl++, tmp);
          }
          const h = s.heat[w];
          if (h > 0.03) {
            glow.setMatrixAt(gl, hub);
            glow.setColorAt(gl++, tint.setRGB(h * 3.2, h * h * 0.75, h * h * h * 0.12));
          }
          wh++;
        });
      });
      const set = (m, k) => {
        m.count = k;
        m.visible = k > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      };
      sets.forEach((S, lv) => {
        if (!S) return;
        for (const m of [...S.trim, S.helmet, S.driver, S.glass]) set(m, at[lv]);
        for (const m of [S.tyre, S.rim, S.hub]) set(m, aw[lv]);
      });
      for (const m of [lining, lampG, head, tail, under]) set(m, all);
      set(blur, bl);
      set(glow, gl);
    },
    /** A knock at x, z (in the car): the skin gives way there. */
    dent(i, x, z, force) {
      const c = cars[i];
      if (!c.dent) {
        c.dent = c.body.geometry = geos.body[low ? 1 : 0].clone();
      }
      const a = c.dent.attributes.position;
      const y = 0.45;
      const deep = clamp(force * 0.009, 0, 0.09);
      const R = 0.34 + force * 0.018;
      const inn = V(-x, 0, -z * 0.55).normalize();
      for (let k = 0; k < a.count; k++) {
        const dx = a.getX(k) - x;
        const dy = (a.getY(k) - y) * 0.8;
        const dz = a.getZ(k) - z;
        const d = Math.hypot(dx, dy, dz) / R;
        if (d >= 1) continue;
        const f = (1 - d * d) ** 2 * deep * (0.7 + 0.6 * REAL.hash(k % 97, 3));
        a.setXYZ(k, a.getX(k) + inn.x * f, a.getY(k) - f * 0.18, a.getZ(k) + inn.z * f);
      }
      a.needsUpdate = true;
      c.dent.computeVertexNormals();
    },
    /** As new again. */
    heal(i) {
      const c = cars[i];
      if (!c.dent) return;
      c.body.geometry = geos.body[c.lv];
      c.dent.dispose();
      c.dent = null;
    },
    dispose() {
      for (const c of cars) {
        c.map.dispose();
        c.m1.dispose();
        c.m2.dispose();
        if (c.dent) c.dent.dispose();
      }
      group.traverse((o) => o.isInstancedMesh && o.dispose());
      scene.remove(group);
    },
  };
  return fleet;
}

/* ================================ the driver's seat ================================ */
/**
 * What you see from inside: hands on a wheel that turns, a screen with revs, gear and lap time, the dash, a mirror.
 * Its frame is the car's.
 */
export function makeCockpit() {
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  const K = carbonMat();
  const matt = plain(0.92);
  const b = new REAL.Batch();
  // the dash: a hood that curves over, the binnacle behind the wheel, a panel of switches in the middle
  const rows = [
    [0.86, 0.74],
    [0.885, 0.62],
    [0.87, 0.5],
    [0.82, 0.42],
    [0.7, 0.4],
  ];
  const n = 14;
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < n; k++) {
      const P = (r, q) => {
        const x = lerp(0.72, -0.72, q / n);
        const hood = Math.exp(-(((x - 0.36) / 0.19) ** 2)) * 0.028;
        return [
          x,
          rows[r][0] - 0.018 + hood * (r < 4 ? 1 : 0) - x * x * 0.035,
          rows[r][1] - 0.02 * Math.cos(x * 3),
        ];
      };
      b.quad(matt, P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), i > 2 ? '#1a1b1e' : '#202226');
    }
  for (let i = 0; i < 6; i++) {
    b.cyl(
      plain(0.4, 0.5),
      0.02 - (i % 3) * 0.055,
      0.77 - Math.floor(i / 3) * 0.05,
      0.408,
      0.011,
      0.011,
      0.03,
      ['#c3151c', '#c9ccce', '#2f7d57'][i % 3],
      10,
      PI / 2,
    );
  }
  // the middle tunnel with the brake balance and gear lever, and the door bars
  b.box(matt, 0, 0.5, 0.1, 0.16, 0.2, 0.7, '#1b1c1f');
  b.cyl(plain(0.3, 0.7), 0.0, 0.68, 0.14, 0.013, 0.01, 0.2, '#a4a9ae', 8, 0.2);
  b.ball(plain(0.5), 0, 0.79, 0.16, 0.022, '#15161a', 10);
  // seat sides and belts at the edge of sight
  b.bar(plain(0.8), [0.24, 0.83, -0.2], [0.29, 0.6, -0.08], 0.03, '#a3171c', 6);
  b.bar(plain(0.8), [0.48, 0.83, -0.2], [0.43, 0.6, -0.08], 0.03, '#a3171c', 6);
  // the mirror's frame
  b.at(0.0, 1.075, 0.24, 0.24);
  b.box(matt, 0, 0, 0.012, 0.3, 0.082, 0.02, '#0a0a0b');
  b.bar(matt, [0, 0.03, 0.02], [0, 0.08, 0.05], 0.008, '#0a0a0b', 5);
  b.pop();
  for (const o of b.build({ cast: false }).children) {
    o.material = o.material === K ? K : carPlain(o.material);
    g.add(o);
  }
  /* mirror glass: shows what a small camera sees (main.js) */
  const mirrorM = new THREE.MeshBasicMaterial({ color: 0x9aa3ab });
  sharp(mirrorM);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.285, 0.068), mirrorM);
  mirror.position.set(0, 1.075, 0.238);
  mirror.rotation.y = PI + 0.24;
  g.add(mirror);
  /* the wheel: flat at the bottom, grips, buttons, a row of lights and a screen */
  const wheel = new THREE.Group();
  wheel.position.set(0.36, 0.765, 0.275);
  wheel.rotation.order = 'YXZ';
  const w = new REAL.Batch();
  const grip = plain(0.75);
  const N = 26;
  const ring = (a) => {
    const flat = Math.max(0, -Math.sin(a) - 0.72);
    const r = 0.148 - flat * 0.1;
    return [Math.cos(a) * r * 1.02, Math.sin(a) * r, 0];
  };
  for (let i = 0; i < N; i++) {
    const [a, c] = [(i / N) * PI * 2, ((i + 1) / N) * PI * 2];
    const side = Math.abs(Math.cos((a + c) / 2)) > 0.55;
    w.bar(grip, ring(a), ring(c), side ? 0.0175 : 0.013, side ? '#25272b' : '#1a1b1e', 8);
    w.ball(grip, ...ring(a), side ? 0.0175 : 0.013, side ? '#25272b' : '#1a1b1e', 8);
  }
  w.box(K, 0, 0.004, 0.012, 0.2, 0.108, 0.018, '#ffffff');
  for (const s of [1, -1]) {
    w.box(K, 0.115 * s, 0.012, 0.012, 0.06, 0.034, 0.012, '#ffffff');
    for (let i = 0; i < 3; i++)
      w.cyl(
        plain(0.35),
        0.083 * s,
        0.035 - i * 0.028,
        0.001,
        0.0062,
        0.0062,
        0.008,
        ['#c3151c', '#e9b21a', '#2f7d57', '#1f5fae', '#e9e8e4', '#d97a1e'][i + (s > 0 ? 0 : 3)],
        10,
        PI / 2,
      );
    w.box(plain(0.4, 0.6), 0.1 * s, 0.004, 0.036, 0.07, 0.03, 0.004, '#8d9295');
    /* gloves: the heel of the hand outside the rim, four fingers round it, a thumb along it, a cuff */
    const red = '#4f0b0f';
    const skin = '#17181b';
    const G2 = plain(0.88);
    const X = 0.151;
    const at = (x, y, z) => [x * s, y, z];
    w.ball(G2, ...at(X + 0.021, 0.004, -0.014), [0.021, 0.043, 0.025], red, 14);
    w.ball(G2, ...at(X + 0.006, 0.02, -0.024), [0.02, 0.026, 0.014], red, 12); // the ball of the thumb
    for (let f = 0; f < 4; f++) {
      const y = 0.037 - f * 0.0205;
      const r = f === 3 ? 0.0088 : 0.0102;
      const P = [
        at(X + 0.03, y, -0.004),
        at(X + 0.025, y, 0.022),
        at(X + 0.001, y + 0.001, 0.029),
        at(X - 0.022, y + 0.002, 0.012),
        at(X - 0.022, y + 0.002, -0.002),
      ];
      for (let k = 0; k < 4; k++) {
        w.bar(G2, P[k], P[k + 1], r, k > 2 ? skin : red, 9);
        w.ball(G2, ...P[k + 1], r * 1.01, k > 1 ? skin : red, 9);
      }
      w.ball(G2, ...P[0], r * 1.12, red, 9);
    }
    const Th = [at(X + 0.008, 0.028, -0.03), at(X - 0.006, 0.05, -0.0275), at(X - 0.013, 0.072, -0.019)];
    w.bar(G2, Th[0], Th[1], 0.0122, red, 9);
    w.ball(G2, ...Th[1], 0.0124, red, 9);
    w.bar(G2, Th[1], Th[2], 0.011, skin, 9);
    w.ball(G2, ...Th[2], 0.0111, skin, 9);
    w.bar(G2, at(X + 0.022, -0.018, -0.022), at(X + 0.034, -0.052, -0.052), 0.0305, red, 14);
    w.bar(G2, at(X + 0.0335, -0.05, -0.05), at(X + 0.036, -0.058, -0.057), 0.0345, skin, 14);
  }
  for (const o of w.build({ cast: false }).children) {
    o.material = o.material === K ? K : carPlain(o.material);
    wheel.add(o);
  }
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const tex = new THREE.CanvasTexture(cv);
  tex.encoding = THREE.sRGBEncoding;
  const scrM = new THREE.MeshBasicMaterial({ map: tex });
  scrM.color.setScalar(1.25);
  sharp(scrM);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.124, 0.062), scrM);
  scr.position.set(0, 0.012, 0.002);
  scr.rotation.y = PI;
  wheel.add(scr);
  g.add(wheel);
  /* forearms, which follow the hands */
  const arms = [1, -1].map((s) => {
    const m = new THREE.Mesh(
      REAL.shape('forearm', () => new THREE.CylinderGeometry(0.0335, 0.052, 1, 14)),
      made('sleeve', () =>
        sharp(REAL.patch(new THREE.MeshStandardMaterial({ color: REAL.C('#1b1e24'), roughness: 0.9 }), {})),
      ),
    );
    m.receiveShadow = true;
    g.add(m);
    return [s, m];
  });
  const a = new V3();
  const e = new V3();
  const d = new V3();
  const Y = V(0, 1, 0);
  let last = '';
  const paint = (o) => {
    const c = cv.getContext('2d');
    const key = `${o.gear}|${Math.round(o.rpm / 60)}|${Math.round(o.kmh)}|${o.time}|${o.delta}`;
    if (key === last) return;
    last = key;
    c.fillStyle = '#05070a';
    c.fillRect(0, 0, 256, 128);
    const k = clamp((o.rpm - 1000) / 7200, 0, 1);
    for (let i = 0; i < 24; i++) {
      c.fillStyle =
        i / 24 < k ? (i > 20 ? '#4b7bff' : i > 16 ? '#ff2b1f' : i > 9 ? '#ffd21c' : '#33d06a') : '#171c22';
      c.fillRect(6 + i * 10.2, 6, 8, 17);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    c.font = `800 86px ${'"Barlow Condensed", "Arial Narrow", sans-serif'}`;
    c.fillText(o.gear, 128, 80);
    c.font = `700 38px ${'"Barlow Condensed", "Arial Narrow", sans-serif'}`;
    c.fillText(String(Math.round(o.kmh)), 48, 60);
    c.fillText(o.time, 208, 60);
    c.font = `600 18px ${'"Barlow Condensed", "Arial Narrow", sans-serif'}`;
    c.fillStyle = '#8fa0ad';
    c.fillText('KM/H', 48, 88);
    c.fillText('LAP', 208, 88);
    c.font = `700 24px ${'"Barlow Condensed", "Arial Narrow", sans-serif'}`;
    c.fillStyle = o.delta[0] === '-' ? '#3ddc78' : '#ff7a52';
    c.fillText(o.delta, 208, 112);
    tex.needsUpdate = true;
  };
  return {
    g,
    mirror: mirrorM,
    /** steer in radians at the road wheels; o: what the screen shows. */
    update(m, steer, o) {
      g.matrix.copy(m);
      g.matrixWorldNeedsUpdate = true;
      wheel.rotation.set(-0.36, 0, -clamp(steer * 5.6, -2, 2));
      wheel.updateMatrix();
      for (const [s, arm] of arms) {
        a.set(0.186 * s, -0.054, -0.054).applyMatrix4(wheel.matrix);
        e.set(0.36 + 0.265 * s, 0.56, -0.16);
        d.copy(a).sub(e);
        const l = d.length();
        arm.scale.set(1, l, 1);
        arm.position.copy(a).add(e).multiplyScalar(0.5);
        arm.quaternion.setFromUnitVectors(Y, d.normalize());
      }
      if (o) paint(o);
    },
    dispose() {
      tex.dispose();
    },
  };
}
export { NOSE, TAIL, shell2 };
