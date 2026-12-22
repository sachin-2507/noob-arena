// A horse: one skin (horse-shape.js) over a skeleton of 28 joints, moved with real gaits (walk, trot, canter,
// gallop). Every hoof is planted on the ground under it, rolls over its toe and folds up behind on the way forward;
// knees and hocks are solved from there, so the legs follow the slope of the course and nothing slides. The mane is
// hair laid over the crest, the tail hangs on its own chain of points.
import {
  BONES,
  BIT,
  COATS,
  FL,
  FR,
  HL,
  HR,
  coatColors,
  plainHorse,
  crest,
  follows,
  horseShape,
  mix,
  press,
  onHead,
  step,
} from './horse-shape.js';

export { COATS };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { LOW } = REAL;
const PI2 = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// gaits: leg order LF, RF, LH, RH; offsets in stride cycles, duty = share of the cycle a hoof is down.
// Walk: four beats, LH LF RH RF. Trot: diagonal pairs. Canter (right lead): LH, then RH with LF, then
// RF. Gallop (right lead): LH, RH, LF, RF, then all four off the ground.
const GAITS = {
  walk: {
    off: [0.25, 0.75, 0, 0.5],
    duty: 0.62,
    lift: [0.09, 0.08],
    bob: 0.016,
    rock: 0.012,
    low: 0.01,
    flex: 0,
  },
  trot: {
    off: [0, 0.5, 0.5, 0],
    duty: 0.4,
    lift: [0.15, 0.13],
    bob: 0.045,
    rock: 0.012,
    low: 0.035,
    flex: 0.01,
  },
  canter: {
    off: [0.3, 0.56, 0, 0.3],
    duty: 0.33,
    lift: [0.3, 0.27],
    bob: 0.06,
    rock: 0.055,
    low: 0.055,
    flex: 0.07,
  },
  gallop: {
    off: [0.45, 0.57, 0, 0.12],
    duty: 0.22,
    lift: [0.4, 0.36],
    bob: 0.055,
    rock: 0.06,
    low: 0.085,
    flex: 0.13,
  },
};

/* ---------------- materials ---------------- */
const NOISE = `
float hsH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float hsN( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( hsH( i ), hsH( i + vec3( 1, 0, 0 ) ), f.x ), mix( hsH( i + vec3( 0, 1, 0 ) ), hsH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( hsH( i + vec3( 0, 0, 1 ) ), hsH( i + vec3( 1, 0, 1 ) ), f.x ), mix( hsH( i + vec3( 0, 1, 1 ) ), hsH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;
/** The coat, the tack and the hooves, told apart by aKind. go: x mud, y sweat, z dapples. */
function coatMaterial(state) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.75 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uState = state;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aKind;\nvarying float vK;\nvarying vec3 vQ;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aKind;\nvQ = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vK;
varying vec3 vQ;
uniform vec4 uState;
${NOISE}
// the lie of the surface at p: veins and tendons under a thin coat, the grain of leather, wool
float hsHt( vec3 p ) {
  if ( vK < 0.5 ) {
    float v = abs( hsN( p * vec3( 17.0, 11.0, 13.0 ) + 1.5 * hsN( p * 9.0 ) ) - 0.5 );
    float where = max(smoothstep( 1.02, 0.8, p.y ), max( smoothstep( 1.45, 1.6, p.z ), 0.6 * smoothstep( 0.3, 0.55, p.z ) * smoothstep( 1.35, 1.1, p.y ) ) );
    return ( 1.0 - smoothstep( 0.0, 0.1, v ) ) * 0.0007 * where + hsN( p * 24.0 ) * 0.0012;
  }
  if ( vK > 3.5 && vK < 4.5 ) return hsN( p * 420.0 ) * 0.00035 + hsN( p * 60.0 ) * 0.0005;
  if ( vK > 6.5 ) return hsN( p * 170.0 ) * 0.005 + hsN( p * 420.0 ) * 0.002;
  return 0.0;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float hsPx = length( fwidth( vQ ) );
float hsMud = 0.0, hsWet = 0.0;
if ( vK < 0.5 ) {
  // colour is never even: large soft patches, and the fine lie of the hair up close
  diffuseColor.rgb *= 0.9 + 0.2 * hsN( vQ * 5.0 + 3.0 );
  float hair = hsN( vec3( vQ.x * 520.0, vQ.y * 90.0, vQ.z * 210.0 ) ) - 0.5;
  diffuseColor.rgb *= 1.0 + hair * 0.34 * ( 1.0 - smoothstep( 0.0007, 0.003, hsPx ) );
  if ( uState.z > 0.0 ) {
    // dapples: pale coins with a darker net between, over the barrel and quarters
    vec3 q = vQ * vec3( 13.0, 14.0, 13.0 ), i = floor( q );
    float d = 9.0;
    for ( int a = 0; a < 8; a ++ ) {
      vec3 o = vec3( float( a & 1 ), float( ( a >> 1 ) & 1 ), float( a >> 2 ) );
      vec3 c = i + floor( fract( q ) + 0.5 ) - 1.0 + o;
      d = min( d, length( c + 0.2 + 0.6 * vec3( hsH( c ), hsH( c + 7.7 ), hsH( c + 3.1 ) ) - q ) );
    }
    float on = smoothstep( 0.85, 1.05, vQ.y ) * smoothstep( 1.15, 0.7, vQ.z ) * ( 0.5 + 0.5 * hsN( vQ * 3.0 ) );
    diffuseColor.rgb *= mix( 1.0, mix( 1.14, 0.56, smoothstep( 0.22, 0.62, d ) ), on * uState.z );
  }
  // sweat: dark and shining on the neck, behind the girth and between the thighs
  float sw = hsN( vQ * vec3( 9.0, 6.0, 9.0 ) + 4.0 ) * 0.6 + hsN( vQ * 23.0 ) * 0.4;
  float at = max( smoothstep( 0.35, 0.7, vQ.z ) * smoothstep( 1.05, 1.3, vQ.y ), max( smoothstep( 0.25, 0.1, abs( vQ.z - 0.2 ) ) * smoothstep( 1.5, 1.1, vQ.y ), smoothstep( -0.45, -0.7, vQ.z ) * smoothstep( 1.4, 1.0, vQ.y ) ) );
  hsWet = smoothstep( 0.8 - 0.5 * uState.y * at, 1.0 - 0.5 * uState.y * at, sw ) * at * uState.y;
  diffuseColor.rgb *= 1.0 - 0.38 * hsWet;
}
if ( uState.x > 0.0 && vK < 7.5 ) {
  // dirt thrown up: solid round the feet, splashes on the belly, chest and girth
  float hi = smoothstep( 1.35, 0.15, vQ.y );
  float sp = hsN( vQ * 33.0 ) * 0.5 + hsN( vQ * 90.0 + 9.0 ) * 0.32 + hsN( vQ * 7.0 ) * 0.18;
  hsMud = smoothstep( 1.02 - 0.7 * uState.x * hi, 1.1 - 0.7 * uState.x * hi, sp + 0.22 * hi );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.105, 0.068, 0.042 ) * ( 0.7 + 0.6 * hsN( vQ * 50.0 ) ), hsMud * 0.9 );
}
if ( vK > 3.5 && vK < 4.5 ) diffuseColor.rgb *= 0.78 + 0.45 * hsN( vQ * 21.0 );
if ( vK > 5.5 && vK < 6.5 ) diffuseColor.rgb *= 0.85 + 0.3 * step( 0.5, fract( ( vQ.x + vQ.y + vQ.z ) * 160.0 ) ) * ( 1.0 - smoothstep( 0.001, 0.004, hsPx ) );`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = vK < 0.5 ? 0.47 : vK < 1.5 ? 0.6 : vK < 2.5 ? 0.62 : vK < 3.5 ? 0.06 : vK < 4.5 ? 0.42 : vK < 5.5 ? 0.24 : 0.95;
roughnessFactor = mix( mix( roughnessFactor, 0.3, hsWet ), 0.92, hsMud );`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = vK > 4.5 && vK < 5.5 ? 0.95 * ( 1.0 - hsMud ) : 0.0;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        LOW
          ? ''
          : `#include <normal_fragment_maps>
if ( hsPx < 0.02 ) {
  float h0 = hsHt( vQ );
  vec2 d = ( vec2( hsHt( vQ + dFdx( vQ ) ), hsHt( vQ + dFdy( vQ ) ) ) - h0 ) * ( 1.0 - smoothstep( 0.006, 0.02, hsPx ) );
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float det = dot( sx, r1 ) * faceDirection;
  normal = normalize( abs( det ) * normal - sign( det ) * ( d.x * r1 + d.y * r2 ) );
}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
if ( vK < 0.5 ) {
  // the bloom of a groomed coat: light caught at the edge
  float rim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 4.0 );
  reflectedLight.indirectDiffuse += ( diffuseColor.rgb * 0.5 + 0.03 ) * rim * ( 1.0 - hsMud ) * ambientLightColor;
}`,
      );
  };
  m.customProgramCacheKey = () => 'horse';
  return m;
}
/** Hair: strands painted on strips, each lit like the neck it lies on. wind: x how fast it goes, y the time, z bounce. */
let hairTex = null;
function hairMaterial(color, wind) {
  if (!hairTex)
    hairTex = REAL.cutout(
      LOW ? 256 : 512,
      LOW ? 256 : 512,
      (g, w, h) => {
        const r = REAL.rng(5);
        // four locks side by side; roots at the top
        for (let c = 0; c < 4; c++) {
          const x0 = (c * w) / 4;
          const n = 120;
          for (let i = 0; i < n; i++) {
            const t = r();
            const x = x0 + (0.1 + t * 0.8) * (w / 4);
            const l = h * (0.62 + r() * 0.36) * (1 - Math.abs(t - 0.5) * 0.35);
            const b = (r() - 0.5) * w * 0.045;
            const v = Math.round((0.45 + r() * 0.55) * 255);
            g.strokeStyle = `rgb(${v},${v},${v})`;
            g.lineWidth = (w / 512) * (1.6 + r() * 2.6);
            g.beginPath();
            g.moveTo(x, -2);
            g.bezierCurveTo(x + b, l * 0.3, x - b, l * 0.65, x + b * 1.3, l);
            g.stroke();
          }
        }
      },
      [120, 120, 120],
    );
  const m = new THREE.MeshStandardMaterial({
    map: hairTex,
    color,
    alphaTest: 0.35,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.52,
    envMapIntensity: 0.6,
    vertexColors: true,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLoose;\nuniform vec4 uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float k = aLoose.x * aLoose.x, s = aLoose.y * 6.28;
  float w = sin( uWind.y * ( 9.0 + aLoose.y * 5.0 ) + s + position.y * 9.0 );
  transformed += k * vec3( ( 0.05 * uWind.x + 0.006 ) * w - 0.05 * uWind.x, 0.13 * uWind.x + 0.05 * uWind.z + 0.03 * uWind.x * w, - 0.15 * uWind.x );
}`,
      );
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
normal = normalize( vNormal );
{ vec3 e = normalize( vViewPosition ); float q = dot( normal, e ); if ( q < 0.25 ) normal = normalize( normal + e * ( 0.3 - q ) ); }
geometryNormal = normal;`,
    );
  };
  m.customProgramCacheKey = () => 'mane';
  return m;
}

/* ---------------- mane, forelock and tail ---------------- */
const TAIL_N = 8; // joints down the tail
const TAIL_L = 0.118;
const TAIL0 = BONES.length;
const DOCK = [0, 1.475, -0.875];
let hairGeo = null;
function hairShape() {
  if (hairGeo) return hairGeo;
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const loose = [];
  const si = [];
  const sw = [];
  const idx = [];
  const r = REAL.rng(77);
  /** A lock: points down it, which way it is wide, which way it faces, bones for each point. */
  const lock = (pts, wide, face, width, tone, bones, let0 = 0) => {
    const b = pos.length / 3;
    const cell = Math.floor(r() * 4) / 4;
    const seed = r();
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1);
      const w = width(t) / 2;
      for (const s of [-1, 1]) {
        pos.push(p[0] + wide[0] * s * w, p[1] + wide[1] * s * w, p[2] + wide[2] * s * w);
        const n = face(i);
        // rounded across, so a flat strip does not look flat
        const q = [n[0] + wide[0] * s * 0.35, n[1] + wide[1] * s * 0.35, n[2] + wide[2] * s * 0.35];
        const l = Math.hypot(...q) || 1;
        nor.push(q[0] / l, q[1] / l, q[2] / l);
        uv.push(cell + (s < 0 ? 0.01 : 0.24), 1 - t);
        const v = tone * (0.62 + 0.38 * Math.min(1, t * 2.2));
        col.push(v, v, v);
        loose.push(Math.max(0, t - let0) / (1 - let0), seed);
        const [bi, bw] = bones(i, p);
        si.push(...bi);
        sw.push(...bw);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const a = b + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  /* the mane falls to the right */
  const out = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
  const n = LOW ? 22 : 44;
  for (let layer = 0; layer < 3; layer++)
    for (let i = 0; i < n; i++) {
      const t = (i + r() * 0.9 + layer * 0.3) / n;
      const c = crest(0.05 + t * 0.92);
      follows(c[0], c[1], c[2], out);
      const bone = [[...out.i], [...out.w]];
      const len = (0.17 + 0.05 * Math.sin(t * Math.PI) + r() * 0.05) * (layer === 2 ? 0.75 : 1);
      const back = (r() - 0.5) * 0.03 - 0.02;
      const pts = [];
      const faces = [];
      const K = LOW ? 4 : 6;
      // from just left of the crest, over it and down the right side, lying on the neck
      for (let k = 0; k <= K; k++) {
        const u = k / K;
        const d = -0.014 + u * len;
        const drop = Math.max(0, d - 0.02);
        const x = -Math.min(d, 0.03 + drop * 0.35);
        const q = press(
          [x, c[1] - drop * 0.93 + 0.004, c[2] + drop * 0.32 + back * u],
          0.005 + layer * 0.0035 + 0.013 * Math.sin(u * Math.PI) + u * 0.006,
          5,
        );
        pts.push([q[0], q[1], q[2]]);
        faces.push([q[3], q[4], q[5]]);
      }
      const along = [0, 0.75, 0.66];
      const wd = 0.055 + r() * 0.03;
      lock(
        pts,
        along,
        (k) => faces[k],
        (u) => wd * (1 - u * 0.35),
        0.72 + r() * 0.4,
        () => bone,
        0.12,
      );
    }
  // the forelock, between the ears and down the forehead
  for (let i = 0; i < (LOW ? 7 : 13); i++) {
    const x0 = (r() - 0.5) * 0.05;
    const len = 0.14 + r() * 0.09;
    const pts = [];
    const faces = [];
    for (let k = 0; k <= 4; k++) {
      const u = k / 4;
      const p = onHead([x0 * (1 + u * 1.6) + (r() - 0.5) * 0.004, 0.16, -0.035 + u * len]);
      const q = press(p, 0.005 + 0.012 * Math.sin(u * 3) + (i % 3) * 0.003, 6);
      pts.push([q[0], q[1], q[2]]);
      faces.push([q[3], q[4], q[5]]);
    }
    lock(
      pts,
      [1, 0, 0],
      (k) => faces[k],
      (u) => 0.032 * (1 - u * 0.4),
      0.75 + r() * 0.35,
      () => [
        [4, 0, 0, 0],
        [1, 0, 0, 0],
      ],
      0.2,
    );
  }
  /* the tail hangs straight down from the dock on the standing horse */
  const TN = LOW ? 16 : 34;
  for (let i = 0; i < TN; i++) {
    const a = (i / TN) * PI2 * 3.7;
    const inner = (i % 3) / 3;
    const start = r() < 0.45 ? 0 : r() * 0.4;
    const end = 0.8 + r() * 0.2;
    const pts = [];
    const K = LOW ? 7 : 11;
    const R = (t) => (0.018 + 0.052 * step(0, 0.4, t) - 0.03 * step(0.55, 1, t)) * (1 - inner * 0.45);
    const L = TAIL_L * TAIL_N;
    for (let k = 0; k <= K; k++) {
      const t = start + ((end - start) * k) / K;
      const q = a + t * 0.6;
      pts.push([DOCK[0] + Math.sin(q) * R(t), DOCK[1] - t * L, DOCK[2] + Math.cos(q) * R(t) * 0.8]);
    }
    const wide = [Math.cos(a + 0.3), 0, -Math.sin(a + 0.3)];
    lock(
      pts,
      wide,
      () => [Math.sin(a + 0.3), 0.15, Math.cos(a + 0.3)],
      (u) => 0.03 + 0.045 * Math.sin(Math.min(1, u * 1.3 + 0.15) * Math.PI * 0.6),
      0.6 + r() * 0.45,
      (k, p) => {
        const s = clamp((DOCK[1] - p[1]) / TAIL_L - 0.5, 0, TAIL_N - 1.001);
        const j = Math.floor(s);
        return [
          [TAIL0 + j, TAIL0 + Math.min(TAIL_N - 1, j + 1), 0, 0],
          [1 - (s - j), s - j, 0, 0],
        ];
      },
      0.35,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aLoose', new THREE.Float32BufferAttribute(loose, 2));
  g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(V(0, 1.1, 0), 2.4);
  hairGeo = g;
  return g;
}

/* ---------------- the number cloth ---------------- */
function clothTexture(number, a, b) {
  return REAL.canvas(512, 256, (g, w, h) => {
    const css = (c) => `#${c.toString(16).padStart(6, '0')}`;
    g.fillStyle = css(a);
    g.fillRect(0, 0, w, h);
    g.strokeStyle = css(b);
    g.lineWidth = 12;
    g.strokeRect(9, 9, w - 18, h - 18);
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.strokeRect(20, 20, w - 40, h - 40);
    g.setLineDash([]);
    g.fillStyle = css(b);
    g.font = "700 118px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // one on each side, behind the rider's leg, upright when the horse stands
    for (const [x, turn] of [
      [96, Math.PI / 2],
      [w - 96, -Math.PI / 2],
    ]) {
      g.save();
      g.translate(x, h * 0.62);
      g.rotate(turn);
      g.fillText(String(number), 0, 4);
      g.restore();
    }
    // weave
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(0,0,0,${0.03 + 0.05 * ((y >> 1) & 1)})`;
      g.fillRect(0, y, w, 1);
    }
  });
}

/* ---------------- moving it ---------------- */
const J = BONES.map((b) => V(...b[2]));
const NECKPTS = [press([0.2, 1.585, 0.76], 0.014), press([0.09, 1.7, 0.6], 0.016)];
const legRest = [FL, FR, HL, HR].map((b, k) => {
  const [S, E, K, F, P] = [0, 1, 2, 3, 4].map((i) => J[b + i]);
  const dir = (a, c) => c.clone().sub(a).normalize();
  return {
    b,
    front: k < 2,
    side: k % 2 ? -1 : 1,
    S,
    E,
    K,
    F,
    P,
    se: E.clone().sub(S),
    dSE: dir(S, E),
    dEK: dir(E, K),
    dKF: dir(K, F),
    dFP: dir(F, P),
    l1: E.distanceTo(K),
    l2: K.distanceTo(F),
    l3: F.distanceTo(P),
    lean: Math.atan2(P.z - F.z, F.y - P.y), // how far the pastern slopes forward
    can: Math.atan2(F.z - K.z, K.y - F.y), // and the cannon
  };
});
const COFFIN = J[FL + 4].y; // the last joint's height over the sole
const TOE = 0.088; // and how far behind the toe it is
const [_a, _b, _c, _d, _e, _f, _g, _h, _p, _q] = Array.from({ length: 10 }, () => V());
const [_Q, _Q2] = [new THREE.Quaternion(), new THREE.Quaternion()];
const _E = new THREE.Euler();
const _M = new THREE.Matrix4();
const ONE = V(1, 1, 1);
const XAX = V(1, 0, 0);
const DOWN = V(0, -1, 0);
const _u = V();
const _w = V();
/** Two-bone solve from a to t (moved within reach), bending towards pole; returns the middle joint. */
function solve2(a, t, l1, l2, pole, out) {
  _u.subVectors(t, a);
  let c = _u.length() || 1e-4;
  const lim = clamp(c, Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.0015);
  if (lim !== c) {
    t.copy(a).addScaledVector(_u, lim / c);
    c = lim;
  }
  _u.subVectors(t, a).normalize();
  _w.copy(pole).addScaledVector(_u, -pole.dot(_u)).normalize();
  const cos = clamp((l1 * l1 + c * c - l2 * l2) / (2 * l1 * c), -1, 1);
  return out
    .copy(a)
    .addScaledVector(_u, l1 * cos)
    .addScaledVector(_w, l1 * Math.sqrt(1 - cos * cos));
}
const POLE = [V(0, 0, 1), V(0, 0, -1)];

/** Where a planted foot is, p of the way through its time on the ground: [fetlock y, fetlock z, pastern angle, how
 *  far the hoof has rolled over its toe]; z from where the foot stands at rest. */
function planted(L, p, stride, k, out) {
  const roll = step(0.66, 1, p) * 0.95 * k;
  const sink = Math.sin(Math.PI * clamp(p * 1.15, 0, 1));
  const lean = L.lean + k * (0.42 * sink - 0.18 * (1 - p) ** 2 - 0.62 * step(0.6, 1, p));
  const s = Math.sin(roll);
  const c = Math.cos(roll);
  const y = COFFIN * c + TOE * s;
  const z = TOE + COFFIN * s - TOE * c + stride * ((L.front ? 0.44 : 0.5) - p);
  out[0] = y + L.l3 * Math.cos(lean);
  out[1] = L.P.z + z - L.l3 * Math.sin(lean);
  out[2] = lean;
  out[3] = roll;
  return out;
}
const [_s0, _s1] = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
];

// (draws nothing itself)
const SHADE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export class Horse {
  /** look: { number, a, b } for the saddle cloth. */
  constructor(coat = 0, look = {}) {
    const shape = horseShape();
    const C0 = COATS[coat];
    this.coat = coat;
    const root = (this.root = new THREE.Group());
    root.rotation.order = 'YXZ';
    this.bones = [];
    const all = BONES.map((b) => b[2]);
    for (let i = 0; i < TAIL_N; i++) all.push([DOCK[0], DOCK[1] - i * TAIL_L, DOCK[2]]);
    const inv = [];
    for (const p of all) {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      b.matrix.setPosition(...p);
      root.add(b);
      this.bones.push(b);
      inv.push(new THREE.Matrix4().setPosition(-p[0], -p[1], -p[2]));
    }
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    this.state = { value: new THREE.Vector4(0, 0, C0.dapple || 0, 0) };
    this.wind = { value: new THREE.Vector4(0, 0, 0, 0) };
    // shapes are shared; only the colour is this coat's own
    const g = (this.geo = new THREE.BufferGeometry());
    for (const k of Object.keys(shape.g.attributes)) g.setAttribute(k, shape.g.attributes[k]);
    g.setIndex(shape.g.index);
    g.setAttribute('color', coatColors(coat));
    g.boundingSphere = shape.g.boundingSphere;
    this.mats = [coatMaterial(this.state), hairMaterial(new THREE.Color(C0.mane), this.wind)];
    const far = plainHorse();
    const g2 = (this.geo2 = new THREE.BufferGeometry());
    for (const k of Object.keys(far.g.attributes)) g2.setAttribute(k, far.g.attributes[k]);
    g2.setIndex(far.g.index);
    g2.setAttribute('color', far.color(coat));
    g2.boundingSphere = far.g.boundingSphere;
    const body = new THREE.SkinnedMesh(g, this.mats[0]);
    // the shadow is thrown by the simple shape
    const shade = (this.shade = new THREE.SkinnedMesh(g2, SHADE));
    shade.bind(this.skeleton, new THREE.Matrix4());
    shade.castShadow = true;
    root.add(shade);
    const hair = new THREE.SkinnedMesh(hairShape(), this.mats[1]);
    for (const m of [body, hair]) {
      m.bind(this.skeleton, new THREE.Matrix4());
      m.castShadow = m.receiveShadow = true;
      root.add(m);
    }
    body.castShadow = false;
    hair.castShadow = !LOW;
    this.body = body;
    this.hair = hair;
    this.clothTex = clothTexture(look.number ?? 1, look.a ?? 0x8a1d22, look.b ?? 0xf0ead9);
    const cm = new THREE.MeshStandardMaterial({
      map: this.clothTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    this.mats.push(cm);
    const cloth = new THREE.Mesh(shape.cloth, cm);
    cloth.position.set(-J[0].x, -J[0].y, -J[0].z);
    cloth.castShadow = cloth.receiveShadow = true;
    this.bones[0].add(cloth);

    this.saddle = new THREE.Object3D(); // the rider sits here
    this.saddle.position.set(0, 1.66 - J[0].y, -0.07);
    this.bones[0].add(this.saddle);
    this.legs = legRest.map((L) => ({ L, world: V(), down: true }));
    this.bit = BIT.map((p) => {
      const o = new THREE.Object3D();
      o.position.set(p[0] - J[4].x, p[1] - J[4].y, p[2] - J[4].z);
      this.bones[4].add(o);
      return o;
    });
    this.tail = Array.from({ length: TAIL_N + 1 }, () => ({ p: V(), o: V() }));

    this.gait = 'walk';
    this.phase = Math.random();
    this.offs = [...GAITS.walk.off];
    this.g = { ...GAITS.walk, lift: [...GAITS.walk.lift] };
    this.go = 0; // moving at all (0 standing .. 1)
    this.fast = 0; // 0 at a walk .. 1 at a gallop
    this.airK = 0;
    this.airT = 0;
    this.pitch = 0;
    this.lean = 0;
    this.turn = 0;
    this.bounce = 0;
    this.bounceV = 0;
    this.ear = [0, 0];
    this.earTo = [0, 0];
    this.earT = 1;
    this.look = 0;
    this.toss = 0;
    this.mud = 0;
    this.sweat = 0;
    this.inited = false;
  }

  attach(scene) {
    this.scene = scene;
    scene.add(this.root);
  }
  detach() {
    this.root.removeFromParent();
  }
  dispose() {
    this.detach();
    this.skeleton.dispose();
    // (the shapes are everyone's: only what belongs to this horse goes)    this.geo.deleteAttribute('color');
    this.geo2.dispose();
    for (const m of this.mats) m.dispose();
    this.clothTex.dispose();
  } /** on: close enough to the camera to need every detail. */
  near(on) {
    this.body.geometry = on ? this.geo : this.geo2;
  }

  /** r: { x, y, z, yaw, vx, vz, vy, air, id } */
  update(r, dt, ground, t) {
    const root = this.root;
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    const v = r.vx * fx + r.vz * fz;
    const speed = Math.abs(v);
    const ease = (k) => 1 - Math.exp(-k * dt);

    // pick the gait (with a little hysteresis)
    let g = this.gait;
    if (g === 'walk' && speed > 3.4) g = 'trot';
    else if (g === 'trot' && speed > 7) g = 'canter';
    else if (g === 'canter' && speed > 11.5) g = 'gallop';
    else if (g === 'gallop' && speed < 10.6) g = 'canter';
    else if (g === 'canter' && speed < 6.2) g = 'trot';
    else if (g === 'trot' && speed < 2.8) g = 'walk';
    this.gait = g;
    const to = GAITS[g];
    const G = this.g;
    const e6 = ease(6);
    for (const k of ['duty', 'bob', 'rock', 'low', 'flex']) G[k] += (to[k] - G[k]) * e6;
    for (let k = 0; k < 2; k++) G.lift[k] += (to.lift[k] - G.lift[k]) * e6;
    for (let k = 0; k < 4; k++) {
      let d = to.off[k] - this.offs[k];
      d -= Math.round(d);
      this.offs[k] += d * e6;
    }
    const standing = speed < 0.15 && !r.air;
    this.go += ((standing ? 0 : 1) - this.go) * ease(7);
    const go = this.go;
    this.fast += (step(5, 14, speed) - this.fast) * ease(4);
    const fast = this.fast;

    // strides a second, and how far a planted hoof travels back under the body
    let freq;
    if (g === 'walk') freq = 0.5 + speed * 0.27;
    else if (g === 'trot') freq = 1.3 + speed * 0.035;
    else if (g === 'canter') freq = 1.62 + (speed - 7) * 0.05;
    else freq = 2.15 + (speed - 11) * 0.045;
    if (!standing) this.phase += freq * dt;
    const stride = Math.min(1.3, (speed * G.duty) / freq);
    const cyc = this.phase * PI2;
    const cg = step(6, 8.5, speed); // cantering or faster: one bound a stride instead of two steps

    /* the body: the slope of the ground, the bob and rock of the gait, up over a fence */
    const gF = ground(r.x + fx * 0.8, r.z + fz * 0.8);
    const gB = ground(r.x - fx * 0.8, r.z - fz * 0.8);
    let pitch = -Math.atan2(gF - gB, 1.6);
    if (r.air) {
      this.airT += dt;
      pitch = r.vy > 0 ? -0.3 : 0.24 * Math.min(1, -r.vy / 4);
    } else this.airT = 0;
    this.airK += ((r.air ? 1 : 0) - this.airK) * ease(r.air ? 14 : 16);
    const air = this.airK;
    this.pitch += (pitch - this.pitch) * ease(10);
    const on = go * (1 - air);
    // (at the walk and trot it rises twice a stride; at the gallop it is highest as the forelegs leave the ground)
    const bob =
      on * G.bob * (mix(Math.sin(cyc * 2 + 0.6), Math.sin(cyc - PI2 * 0.52), cg) - (g === 'walk' ? 0 : 0.3)) -
      on * G.low;
    const rock = on * G.rock * Math.sin(cyc + 1.2 - 0.5 * cg);
    const turn = this.lastYaw === undefined || dt <= 0 ? 0 : (r.yaw - this.lastYaw) / Math.max(dt, 1e-3);
    this.lastYaw = r.yaw;
    this.lean += (clamp(-turn * speed * 0.022, -0.26, 0.26) - this.lean) * ease(5);
    this.turn += (clamp(turn, -1.6, 1.6) - this.turn) * ease(5);
    const breath = Math.sin(t * (1.6 + fast * 6) + (r.id || 0)) * (0.004 + this.sweat * 0.004) * (1 - go);
    root.position.set(r.x, r.y, r.z);
    root.rotation.set(0, r.yaw, 0);
    const B = this.bones;
    // turn about the ground, rock about the middle of the barrel
    const T = B[0].matrix;
    T.makeRotationFromEuler(_E.set(this.pitch, 0, this.lean, 'XYZ'));
    T.setPosition(0, bob, 0);
    _M.makeRotationFromEuler(_E.set(rock, this.turn * -0.02, Math.sin(cyc) * 0.012 * on * (1 - cg)));
    _M.setPosition(0, J[0].y, 0);
    T.multiply(_M);
    /* the loins fold as the hind legs come under and open as they push */
    const flex = on * G.flex * Math.sin(cyc + 1.9) + air * (r.vy > 0 ? 0.08 : -0.12);
    this.joint(1, 0, flex, -this.turn * 0.05, Math.sin(cyc) * 0.03 * on * (1 - cg));

    /* neck and head: out and low at speed, nodding with every stride; looking about at rest */
    const nod =
      on *
      (cg * Math.sin(cyc - 0.9) * 0.1 + (1 - cg) * Math.sin(cyc * 2 - 0.4) * (g === 'walk' ? 0.05 : 0.018));
    this.earT -= dt;
    if (this.earT <= 0) {
      this.earT = 0.5 + Math.random() * 2.5;
      this.earTo = [(Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.3];
      if (go < 0.3 && Math.random() < 0.4) this.lookTo = (Math.random() - 0.5) * 0.7;
      if (go < 0.3 && Math.random() < 0.16) this.toss = 1;
    }
    this.look += ((go > 0.3 ? 0 : this.lookTo || 0) - this.look) * ease(1.6);
    this.toss = Math.max(0, this.toss - dt * 1.1);
    const toss = Math.sin(this.toss * Math.PI * 4) * this.toss * 0.16 * (1 - go);
    const idle = (1 - go) * Math.sin(t * 0.7 + (r.id || 0) * 2) * 0.025;
    const low = fast * 0.36 + go * (1 - fast) * 0.06 - air * (r.vy > 0 ? 0.16 : -0.05);
    const n1 = low * 0.75 + nod + idle + toss;
    const n2 = low * 0.35 + nod * 0.4 - toss * 0.4 + 0.03;
    this.joint(2, 0, n1 + breath, this.turn * 0.1 + this.look * 0.35, -this.lean * 0.3);
    this.joint(3, 2, n2, this.turn * 0.12 + this.look * 0.4, 0);
    // the nose pokes out at speed; the head itself stays much steadier than the neck
    this.joint(
      4,
      3,
      -(n1 + n2) * 0.86 - fast * 0.16 + toss * 0.5 + 0.02,
      this.turn * 0.06 + this.look * 0.3,
      this.lean * -0.3,
    );
    this.joint(5, 4, 0.03 + fast * 0.05 + Math.max(0, Math.sin(t * 1.3 + (r.id || 0))) * 0.02, 0, 0);
    for (let k = 0; k < 2; k++) {
      this.ear[k] += (this.earTo[k] - this.ear[k]) * ease(9);
      const back = fast * 0.62;
      this.joint(
        6 + k,
        4,
        -back + Math.min(0, this.ear[k]) * 0.2,
        this.ear[k] * (1 - fast * 0.7) + (k ? -1 : 1) * back * 0.7,
        0,
      );
    }
    root.updateMatrixWorld(true);

    /* legs */
    const swing = (1 - G.duty) / G.duty;
    const dropping = r.air && r.vy < 0 ? step(0.75, 0.12, r.y - ground(r.x, r.z)) : 0;
    for (let k = 0; k < 4; k++) {
      const leg = this.legs[k];
      const L = leg.L;
      const load = go * mix(0.35, 1, step(1.5, 11, speed));
      const ph = (((this.phase + this.offs[k]) % 1) + 1) % 1;
      const was = leg.down;
      leg.down = standing || ph < G.duty;
      let fy;
      let fzz;
      let slope;
      let roll;
      let free = 0; // how far the foot hangs loose from the cannon
      if (ph < G.duty) {
        planted(L, ph / G.duty, stride, load, _s0);
        [fy, fzz, slope, roll] = _s0;
      } else {
        const u = (ph - G.duty) / (1 - G.duty);
        planted(L, 1, stride, load, _s1);
        planted(L, 0, stride, load, _s0);
        const m = -stride * swing * 0.24;
        const [u2, u3] = [u * u, u * u * u];
        fzz =
          (2 * u3 - 3 * u2 + 1) * _s1[1] + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * _s0[1] + (u3 - u2) * m;
        const up = Math.sin(Math.PI * u ** (L.front ? 0.8 : 0.72));
        fy = mix(_s1[0], _s0[0], step(0, 0.7, u)) + up * G.lift[L.front ? 0 : 1];
        slope = mix(_s1[2], _s0[2], u);
        roll = mix(_s1[3], 0, step(0, 0.6, u));
        free = step(0, 0.22, u) * step(0.97, 0.66, u);
      }
      // at rest every foot goes back to where it stands
      fy = mix(L.F.y, fy, go);
      fzz = mix(L.F.z, fzz, go);
      slope = mix(L.lean, slope, go);
      roll *= go;
      free *= go;
      _f.set(L.F.x * (1 - 0.18 * fast), 0, fzz);
      _p.copy(_f).applyMatrix4(root.matrixWorld);
      _p.y = ground(_p.x, _p.z);
      _f.y = fy + (_p.y - r.y) * (1 - air);
      if (air > 0.01) {
        // over a fence: forelegs folded up tight, hind legs trailing and then snatched up; reaching for the ground
        if (L.front) _g.set(L.F.x * 0.85, mix(0.86, 0.4, dropping), mix(0.55, 0.86, dropping));
        else {
          const tuck = step(0.12, 0.42, this.airT) * (1 - dropping);
          _g.set(L.F.x * 0.9, mix(0.42, 0.7, tuck), mix(-1.12, -0.98, tuck));
        }
        if (k % 2) _g.y -= 0.05;
        _f.lerp(_g, air);
        slope = mix(slope, L.front ? 0.2 : -0.3, air);
        free = mix(free, 1 - dropping * 0.8, air);
        roll *= 1 - air;
      }
      // shoulder or hip, carried by the barrel or the croup; the upper arm or thigh swings after the foot
      const M = B[L.front ? 0 : 1].matrix;
      const base = J[L.front ? 0 : 1];
      _a.subVectors(L.S, base).applyMatrix4(M);
      const want = _f.z - _a.z - (L.F.z - L.S.z);
      const sw = clamp(want * (L.front ? 0.42 : 0.4), -0.34, 0.42) + (L.front ? 0.12 * free : 0.1 * free);
      _b.copy(L.se).applyAxisAngle(XAX, -sw).add(_a);
      // a leg at full stretch opens its shoulder too
      const over = _b.distanceTo(_f) - (L.l1 + L.l2 - 0.004);
      if (over > 0) {
        _d.subVectors(_f, _b).normalize();
        _b.addScaledVector(_d, Math.min(over, 0.09));
      }
      solve2(_b, _f, L.l1, L.l2, POLE[L.front ? 0 : 1], _c);
      const can = Math.atan2(_f.z - _c.z, _c.y - _f.y);
      const loose = can + (L.lean - L.can) - (L.front ? 0.95 : 0.8);
      const lean = mix(slope, loose, free);
      _h.set(L.P.x - L.F.x, -Math.cos(lean) * L.l3, Math.sin(lean) * L.l3);
      _e.copy(_f).add(_h);
      const b = L.b;
      this.limb(b, _a, L.dSE, _b);
      this.limb(b + 1, _b, L.dEK, _c);
      this.limb(b + 2, _c, L.dKF, _f);
      this.limb(b + 3, _f, L.dFP, _e);
      const hoof = mix(roll, L.lean - lean + 0.15, free) + (leg.down ? this.pitch * 0.9 * (1 - air) : 0);
      _Q.setFromAxisAngle(XAX, hoof);
      B[b + 4].matrix.compose(_e, _Q, ONE);
      leg.world.set(_e.x, 0, _e.z + 0.02).applyMatrix4(root.matrixWorld);
      leg.world.y = leg.down ? ground(leg.world.x, leg.world.z) : r.y + _e.y - COFFIN;
      if (leg.down && !was && !r.air && this.onStep && speed > 0.5) this.onStep(k, leg.world, speed, k);
    }
    this.moveTail(r, dt, ground, t, fx, fz);

    /* hair, dirt and sweat */
    this.bounceV +=
      (-this.bounce * 160 - this.bounceV * 9 - (bob - (this.lastBob || 0)) * 900) * Math.min(dt, 0.03);
    this.lastBob = bob;
    this.bounce = clamp(this.bounce + this.bounceV * Math.min(dt, 0.03), -1, 1);
    this.wind.value.set(clamp(speed / 15, 0, 1.1) + 0.03, t, this.bounce * go, 0);
    this.sweat = clamp(this.sweat + (fast > 0.5 ? dt / 70 : -dt / 90), 0, 1);
    this.state.value.x = this.mud;
    this.state.value.y = this.sweat;
  }
  /** Bone i turned (x, y, z) about its own joint, carried by its parent. */
  joint(i, parent, x, y, z) {
    const M = this.bones[i].matrix;
    M.makeRotationFromEuler(_E.set(x, y, z, 'YXZ'));
    M.setPosition(J[i].x - J[parent].x, J[i].y - J[parent].y, J[i].z - J[parent].z);
    M.premultiply(this.bones[parent].matrix);
  }
  /** Bone i at `from`, pointing at `to`; rest is the way it points on the standing horse. */
  limb(i, from, rest, to) {
    _d.subVectors(to, from).normalize();
    _Q2.setFromUnitVectors(rest, _d);
    this.bones[i].matrix.compose(from, _Q2, ONE);
  }
  moveTail(r, dt, ground, t, fx, fz) {
    const T = this.tail;
    const fast = this.fast;
    _p.set(DOCK[0] - J[1].x, DOCK[1] - J[1].y, DOCK[2] - J[1].z).applyMatrix4(this.bones[1].matrixWorld);
    if (!this.inited || T[0].p.distanceToSquared(_p) > 9) {
      for (let i = 0; i < T.length; i++) {
        T[i].p.set(_p.x - fx * i * 0.03, _p.y - i * TAIL_L, _p.z - fz * i * 0.03);
        T[i].o.copy(T[i].p);
      }
      this.inited = true;
    }
    T[0].p.copy(_p);
    T[0].o.copy(_p);
    // the dock itself is bone and muscle: it lifts when the horse goes on, and swishes at flies
    const sw =
      Math.sin(t * 2.3 + (r.id || 0)) * 0.03 +
      Math.max(0, Math.sin(t * 0.61 + (r.id || 0) * 3) - 0.8) * Math.sin(t * 9) * 0.5 * (1 - this.go);
    const up = 0.35 + 0.5 * fast + 0.25 * this.airK;
    _q.set(-fx * up + fz * sw, -0.9 + fast * 0.55, -fz * up - fx * sw)
      .normalize()
      .multiplyScalar(TAIL_L)
      .add(_p);
    T[1].p.lerp(_q, 1 - Math.exp(-28 * dt));
    T[1].o.copy(T[1].p);
    const h = Math.min(dt, 1 / 30);
    const keep = 0.93 ** (h * 60);
    for (let i = 2; i < T.length; i++) {
      const n = T[i];
      _d.subVectors(n.p, n.o).multiplyScalar(keep);
      n.o.copy(n.p);
      n.p.add(_d);
      n.p.y -= 9.8 * h * h * 1.15;
      n.p.x += fz * Math.sin(t * 7 + i * 0.7) * 0.0012 * fast;
      n.p.z -= fx * Math.sin(t * 7 + i * 0.7) * 0.0012 * fast;
    }
    for (let it = 0; it < 4; it++)
      for (let i = 1; i < T.length; i++) {
        const a = T[i - 1].p;
        const b = T[i].p;
        _d.subVectors(b, a);
        const l = _d.length() || 1e-4;
        const k = (l - TAIL_L) / l;
        if (i <= 2) b.addScaledVector(_d, -k);
        else {
          a.addScaledVector(_d, k * 0.5);
          b.addScaledVector(_d, -k * 0.5);
        }
      }
    // not through the hind legs or the ground, and never bent sharply
    for (let i = 2; i < T.length; i++) {
      const p = T[i].p;
      const behind = (p.x - _p.x) * fx + (p.z - _p.z) * fz;
      if (behind > -0.02 - i * 0.004) {
        const k = behind + 0.02 + i * 0.004;
        p.x -= fx * k;
        p.z -= fz * k;
      }
      const gnd = ground(p.x, p.z) + 0.04;
      if (p.y < gnd) p.y = gnd;
    }
    _M.copy(this.root.matrixWorld).invert();
    for (let i = 0; i < TAIL_N; i++) {
      _a.copy(T[i].p).applyMatrix4(_M);
      _b.copy(T[i + 1].p).applyMatrix4(_M);
      this.limb(TAIL0 + i, _a, DOWN, _b);
      this.bones[TAIL0 + i].matrixWorldNeedsUpdate = true;
    }
  }

  /** Where a rein touches the neck on its way back: k 0 on the side of it, 1 over the crest. */
  neckWorld(i, k, out) {
    const p = NECKPTS[k];
    out.set((i ? -1 : 1) * p[0] - J[2].x, p[1] - J[2].y, p[2] - J[2].z);
    return out.applyMatrix4(this.bones[2].matrixWorld);
  }
  /** World positions of the two ends of the bit, for the reins. */
  bitWorld(i, out) {
    return out.setFromMatrixPosition(this.bit[i].matrixWorld);
  }
}
