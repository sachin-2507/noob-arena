// The mountain a road runs down: one height for every spot, worked out from the road itself, so that the road is
// always cut into the hill on one side and falls away on the other. +x is inland and up, -x is down to the sea.
import { HW } from './data.js';
import { clamp, lerp, sm, mulberry } from './road.js';
/* global REAL */

const N = 256;

/** Smooth random numbers over the plane, 0..1. */
export function makeNoise(seed) {
  const r = mulberry(seed);
  const t = new Float32Array(N * N);
  for (let i = 0; i < t.length; i++) t[i] = r();
  const n2 = (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    let u = x - i;
    let v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = i & 255;
    const b = (i + 1) & 255;
    const c = (j & 255) * N;
    const d = ((j + 1) & 255) * N;
    return (t[c + a] * (1 - u) + t[c + b] * u) * (1 - v) + (t[d + a] * (1 - u) + t[d + b] * u) * v;
  };
  const fb = (x, y, o) => {
    let s = 0;
    let a = 0.5;
    for (let k = 0; k < o; k++) {
      s += a * n2(x, y);
      const q = 0.8 * x + 0.6 * y;
      y = (-0.6 * x + 0.8 * y) * 2.03 + 17.1;
      x = q * 2.03 + 9.2;
      a *= 0.5;
    }
    return s;
  };
  // sharp crests with gullies between them, as rain cuts a hillside
  const ridge = (x, y, o) => {
    let s = 0;
    let a = 0.55;
    let w = 1;
    for (let k = 0; k < o; k++) {
      let q = 1 - Math.abs(n2(x, y) * 2 - 1);
      q *= q;
      s += q * a * w;
      w = clamp(q * 1.6);
      a *= 0.48;
      const p = 0.8 * x + 0.6 * y;
      y = (-0.6 * x + 0.8 * y) * 2.07 + 9.1;
      x = p * 2.07 + 3.3;
    }
    return s;
  };
  return { n2, fb, ridge };
}

/** The shape of the land round a road. look.land: see looks.js. */
export function makeField(road, look) {
  const L = look.land;
  const { n2, fb, ridge } = makeNoise(road.def.seed * 131 + 5);
  const STEP = 10;
  const M = Math.ceil(road.N / STEP);
  const [px, py, pz] = [new Float64Array(M), new Float64Array(M), new Float64Array(M)];
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  for (let j = 0; j < M; j++) {
    const i = Math.min(road.N - 1, j * STEP);
    px[j] = road.X[i];
    py[j] = road.Y[i];
    pz[j] = road.Z[i];
    x0 = Math.min(x0, px[j]);
    x1 = Math.max(x1, px[j]);
    z0 = Math.min(z0, pz[j]);
    z1 = Math.max(z1, pz[j]);
  }
  const q = { r: 0, d: 0, s: 0, ys: 0, xs: 0 }; // what the last look-up found
  /** Nearest spot of the road, and the road's own height and place averaged round here. */
  const look1 = (x, z) => {
    let best = 1e18;
    let bj = 0;
    let [W, A, B] = [0, 0, 0];
    for (let j = 0; j < M; j++) {
      const dx = x - px[j];
      const dz = z - pz[j];
      const d2 = dx * dx + dz * dz;
      if (d2 < best) {
        best = d2;
        bj = j;
      }
      const e = d2 + 1100;
      const w = 1 / (e * e);
      W += w;
      A += w * py[j];
      B += w * px[j];
    }
    q.ys = A / W;
    q.xs = B / W;
    let i = Math.min(road.N - 1, bj * STEP);
    q.r = Math.sqrt(best);
    if (q.r < 90) {
      const lo = Math.max(0, i - STEP);
      const hi = Math.min(road.N - 1, i + STEP);
      let b = 1e18;
      for (let k = lo; k <= hi; k++) {
        const d2 = (x - road.X[k]) ** 2 + (z - road.Z[k]) ** 2;
        if (d2 < b) {
          b = d2;
          i = k;
        }
      }
    }
    const th = road.TH[i];
    const dx = x - road.X[i];
    const dz = z - road.Z[i];
    const along = -dx * Math.sin(th) - dz * Math.cos(th);
    q.s = clamp(i + clamp(along, -0.6, 0.6), 0, road.N - 1);
    q.d = dx * Math.cos(th) - dz * Math.sin(th);
    if (q.r < 90) q.r = Math.max(Math.abs(q.d), Math.hypot(dx, dz) - 0.6);
    return q;
  };
  const zEnd = Math.min(road.Z[0], road.Z[road.N - 1]);

  /** The hill as it was before anybody built a road. */
  const wild = (x, z, ys, xs, o = 5) => {
    let u = x - xs;
    // far down the coast the land comes round and closes the bay
    const on = zEnd - 160 - z;
    if (on > 0) u += Math.min(L.bay ?? 1500, on * (L.turn ?? 0.95)) * sm(0, 500, on);
    u += (n2(x / 130 + 3, z / 130) - 0.5) * 34 * sm(20, 120, Math.abs(u));
    let h = ys;
    if (u > 0) {
      const f = sm(0, 16, u);
      h += L.lift + 2.4 * f + u * L.rise + (u * u * L.curve) / (1 + u / 900);
      h += f * (fb(x / 46, z / 46, 3) - 0.36) * L.knolls;
      const g = sm(20, 260, u);
      h += g * (ridge(x / 210 + 7, z / 210, 4) - 0.42) * L.gullies;
      if (u > 260) h += sm(260, 1300, u) * (ridge(x / 980 + 2, z / 980, o) - 0.3) * L.peaks;
    } else {
      const v = -u;
      h += L.lift - v * L.fall - v * v * L.drop;
      h += sm(6, 60, v) * (fb(x / 60 + 9, z / 60, 3) - 0.42) * L.rolls;
      if (L.sea) {
        // where the land nears the water it breaks off
        const edge = 13 + 16 * n2(x / 70, z / 70);
        if (h < edge) {
          const t = sm(-16, edge, h);
          h = lerp(-16, Math.max(edge * 0.9, h), t);
        }
      } else {
        const floor =
          L.floor +
          (fb(x / 330, z / 330, 4) - 0.45) * L.plain +
          ridge(x / 1500 + 4, z / 1500, 5) * L.across * sm(500, 1900, v);
        h = Math.max(h, floor) + 0.5 * Math.max(0, 14 - Math.abs(h - floor)) ** 2 * 0.02;
      }
    }
    return h;
  };
  /** How much the bank beside the road is rock (0 grass .. 1 cliff) and how far off it starts. */
  const cliff = (s, side) => sm(0.3, 0.46, n2(s * 0.0135 + side * 41, 7.3 + side)) * (side > 0 ? 1 : 0.5);
  const foot = (s, side) => 1.15 + 2.1 * n2(s * 0.045, 60 + side * 9);

  const at = { h: 0, wild: 0, cliff: 0, r: 0, d: 0, s: 0 };
  /** Height at x, z. Leaves more in field.at: the distance to the road and what its bank is made of. */
  const height = (x, z, o = 5) => {
    look1(x, z);
    const w = wild(x, z, q.ys, q.xs, o);
    at.r = q.r;
    at.d = q.d;
    at.s = q.s;
    at.cliff = 0;
    at.wild = w;
    let h = w;
    if (q.r < 150) {
      const side = Math.sign(q.d) || 1;
      const y = road.y(q.s) + road.bank(q.s) * clamp(q.d, -HW - 1, HW + 1);
      const e = q.r - HW;
      const c = cliff(q.s, side);
      at.cliff = c;
      if (e < 0.35) h = y - 0.36;
      else {
        const f = foot(q.s, side);
        // (behind a cliff's crags the hill starts to climb a little later: they are the wall)
        const e1 = Math.max(0, e - f - 2.3 * c);
        const wob = (n2(x / 5.3, z / 5.3) - 0.5) * 2;
        const up = e1 * lerp(0.5, 2.7, c) * (1 + wob * 0.25) + Math.max(0, e1 - 9) * 1.2;
        const down = e1 * 0.55 + Math.max(0, e1 - 14) * 1.4;
        const gutter = -0.09 - 0.13 * sm(0.35, 1.1, e) * (1 - sm(f, f + 1.4, e));
        h = clamp(w, y - down, y + up) + gutter * (1 - sm(4, 9, e)) + sm(1, 5, e) * wob * 0.22;
      }
    }
    at.h = h;
    return h;
  };
  return { height, wild, look1, at, n2, fb, ridge, cliff, foot, box: { x0, x1, z0, z1 }, zEnd };
}

/* ---------- what the ground is drawn with ---------- */
// Pictures laid from above and, where it is steep, from the sides; every surface here uses the same few lines.
// (the slopes are asked for once, up front, so that a picture nobody would see can be left out without a seam)
export const TRI = /* glsl */ `
vec3 hbX, hbY;
vec3 hbW() { vec3 a = abs( hbN ); a = pow( a, vec3( 5.0 ) ); a /= a.x + a.y + a.z; a = max( a - 0.04, 0.0 ); return a / ( a.x + a.y + a.z ); }
vec4 hbT( sampler2D t, vec2 p, vec2 x, vec2 y, float k ) { return textureGrad( t, p * k, x * k, y * k ); }
vec3 hbTri( sampler2D t, vec3 p, vec3 w, float k ) {
  vec3 c = vec3( 0.0 );
  if ( w.x > 0.0 ) c += hbT( t, p.zy, hbX.zy, hbY.zy, k ).rgb * w.x;
  if ( w.y > 0.0 ) c += hbT( t, p.xz, hbX.xz, hbY.xz, k ).rgb * w.y;
  if ( w.z > 0.0 ) c += hbT( t, p.xy, hbX.xy, hbY.xy, k ).rgb * w.z;
  return c; }
vec3 hbTriN( sampler2D t, vec3 p, vec3 w, float k, float g ) {
  vec3 c = vec3( 0.0 ); vec2 n;
  if ( w.x > 0.0 ) { n = hbT( t, p.zy, hbX.zy, hbY.zy, k ).xy * 2.0 - 1.0; c += vec3( 0.0, n.y, n.x ) * w.x; }
  if ( w.y > 0.0 ) { n = hbT( t, p.xz, hbX.xz, hbY.xz, k ).xy * 2.0 - 1.0; c += vec3( n.x, 0.0, n.y ) * w.y; }
  if ( w.z > 0.0 ) { n = hbT( t, p.xy, hbX.xy, hbY.xy, k ).xy * 2.0 - 1.0; c += vec3( n.x, n.y, 0.0 ) * w.z; }
  return c * g; }
`;
const own = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 hbN0;')
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
#ifdef USE_INSTANCING
  hbN0 = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * ( objectNormal / vec3( dot( instanceMatrix[ 0 ], instanceMatrix[ 0 ] ), dot( instanceMatrix[ 1 ], instanceMatrix[ 1 ] ), dot( instanceMatrix[ 2 ], instanceMatrix[ 2 ] ) ) ) );
#else
  hbN0 = normalize( mat3( modelMatrix ) * objectNormal );
#endif`,
    );
};
export function groundMat(look) {
  const { mat, C } = REAL;
  const [grass, dirt, rock] = ['grass', look.ground.soil || 'dirt', 'rock'].map((k) => mat(k));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, envMapIntensity: 0.6 });
  const u = {
    tG: { value: grass.map },
    tD: { value: dirt.map },
    tR: { value: rock.map },
    tRn: { value: rock.normalMap },
    tDn: { value: dirt.normalMap },
    cScrub: { value: C(look.ground.scrub) },
    kScrub: { value: look.ground.dots ?? 1 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    own(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aS;\nvarying vec3 vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vS, hbN0; vec3 hbN; vec3 hbBump; float hbFar;
uniform sampler2D tG, tD, tR, tRn, tDn; uniform vec3 cScrub; uniform float kScrub;
${TRI}
float hbHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }`,
      )
      .replace(
        '#include <map_fragment>',
        `
{
  hbN = normalize( hbN0 );
  vec3 w = hbW(); vec3 p = vRlW; hbX = dFdx( p ); hbY = dFdy( p );
  hbFar = length( vViewPosition );
  bool close = hbFar < 190.0;
  float fine = 1.0 - smoothstep( 110.0, 190.0, hbFar );
  vec2 x2 = hbX.xz, y2 = hbY.xz;
  vec3 g = hbT( tG, p.zx, x2.yx, y2.yx, 0.11 ).rgb;
  if ( close ) g = mix( g, hbT( tG, p.xz, x2, y2, 0.435 ).rgb, 0.6 * fine );
  float lg = dot( g, vec3( 0.33 ) ) / 0.105, ls = 1.0, lr = 1.0, kr = 0.0, kd = 0.0;
  // where soil and grass, or rock and soil, meet, the higher grain wins
  if ( vS.y > 0.02 ) {
    vec3 s = hbT( tD, p.zx, x2.yx, y2.yx, 0.091 ).rgb;
    if ( close ) s = mix( s, hbT( tD, p.xz, x2, y2, 0.385 ).rgb, 0.55 * fine );
    ls = dot( s, vec3( 0.33 ) ) / 0.155;
    kd = smoothstep( 0.3, 0.7, vS.y + ( ls - 1.0 ) * 0.4 );
  }
  vec3 nr = vec3( 0.0 );
  if ( vS.x > 0.08 ) {
    vec3 r = hbTri( tR, p, w, 0.077 );
    if ( close ) r = mix( r, hbTri( tR, p, w, 0.32 ), 0.55 * fine );
    lr = dot( r, vec3( 0.33 ) ) / 0.42;
    kr = smoothstep( 0.35, 0.65, vS.x + ( lr - 1.0 ) * 0.25 );
    nr = hbTriN( tRn, p, w, 0.077, 1.1 );
    if ( close ) nr += hbTriN( tRn, p, w, 0.32, 1.3 * fine );
  }
  float far = smoothstep( 30.0, 260.0, hbFar );
  float l = mix( mix( mix( 0.35, 1.0, lg ), ls, kd ), mix( lr, lr * lr, 0.6 ), kr );
  diffuseColor.rgb *= mix( l, 1.0, far * 0.45 );
  // brush on the far slopes: a dark round dot for every bush, with its shade on the ground beside it
  float scrub = vS.z * kScrub * smoothstep( 110.0, 230.0, hbFar );
  if ( scrub > 0.01 ) {
    float best = 0.0;
    for ( int o = 0; o < 2; o ++ ) {
      float S = o == 0 ? 8.5 : 17.0;
      vec2 q = p.xz / S + float( o ) * 7.7; vec2 c = floor( q - 0.5 );
      for ( int a = 0; a <= 1; a ++ ) for ( int b = 0; b <= 1; b ++ ) {
        vec2 i = c + vec2( float( a ), float( b ) ); float h1 = hbHash( i ), h2 = hbHash( i + 31.7 ), h3 = hbHash( i + 77.1 );
        if ( h3 > vS.z * 0.95 ) continue;
        float d = length( q - i - 0.5 - ( vec2( h1, h2 ) - 0.5 ) * 0.5 ) / ( 0.22 + h3 * 0.3 );
        best = max( best, smoothstep( 1.0, 0.55, d ) * ( 0.72 + 0.28 * h1 ) );
      }
    }
    diffuseColor.rgb = mix( diffuseColor.rgb, cScrub * ( 0.7 + 0.6 * lg ), min( 1.0, best * scrub * 1.3 ) );
  }
  vec2 nd = close ? ( hbT( tDn, p.xz, x2, y2, 0.385 ).xy * 2.0 - 1.0 ) * 0.9 * fine : vec2( 0.0 );
  hbBump = mix( vec3( nd.x, 0.0, nd.y ) * mix( 0.5, 1.0, kd ), nr, kr );
}
/*map*/`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize( normal + ( viewMatrix * vec4( hbBump * ( 1.0 - 0.6 * smoothstep( 60.0, 400.0, hbFar ) ), 0.0 ) ).xyz );`,
      );
  };
  m.customProgramCacheKey = () => 'hb-ground';
  return REAL.patch(m, { matte: true, macro: 0.16 });
}
/** Bare stone, for cliffs and boulders (instanced or not). */
export function rockMat(look) {
  const rock = REAL.mat('rock');
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.6 });
  m.color.copy(REAL.C(look.ground.crag));
  const u = {
    tR: { value: rock.map },
    tRn: { value: rock.normalMap },
    cT: { value: REAL.C(look.ground.cragTop) },
    kB: { value: look.ground.bands || 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    own(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 hbN0; vec3 hbN; vec3 hbBump; uniform sampler2D tR, tRn; uniform vec3 cT; uniform float kB;\n${TRI}`,
      )
      .replace(
        '#include <map_fragment>',
        `
{
  hbN = normalize( hbN0 );
  vec3 w = hbW(); vec3 p = vRlW; hbX = dFdx( p ); hbY = dFdy( p );
  float far = length( vViewPosition ), fine = 1.0 - smoothstep( 70.0, 120.0, far );
  vec3 r = hbTri( tR, p, w, 0.149 );
  if ( far < 120.0 ) r = mix( r, hbTri( tR, p, w, 0.526 ), 0.5 * fine );
  float l = dot( r, vec3( 0.33 ) ) / 0.42;
  vec3 c = diffuseColor.rgb * mix( vec3( l ), r / 0.42, 0.35 ) * mix( 0.75, 1.0, l );
  // rust and pale streaks run down the faces
  float st = rlNoise( vec2( ( p.x + p.z ) * 0.9, p.y * 0.16 ) );
  c *= 0.78 + 0.44 * st;
  float ba = rlNoise( vec2( p.y * 0.8 + rlNoise( p.xz * 0.11 ) * 2.4, 3.0 ) );
  c *= mix( vec3( 1.0 ), mix( vec3( 0.7, 0.6, 0.55 ), vec3( 1.25, 1.2, 1.12 ), smoothstep( 0.3, 0.7, ba ) ), kB );
  // dust and dry grass lie on whatever is flat
  float t = smoothstep( 0.62, 0.92, hbN.y + ( l - 1.0 ) * 0.2 );
  c = mix( c, cT * ( 0.6 + 0.4 * l ), t * 0.75 );
  diffuseColor.rgb = c;
  hbBump = hbTriN( tRn, p, w, 0.149, 1.5 );
  if ( far < 120.0 ) hbBump += hbTriN( tRn, p, w, 0.526, 1.2 * fine );
}
/*map*/`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize( normal + ( viewMatrix * vec4( hbBump, 0.0 ) ).xyz );',
      );
  };
  m.customProgramCacheKey = () => 'hb-rock';
  return REAL.patch(m, { matte: true, macro: 0.14 });
}

/* ---------- the ground as meshes ---------- */
/** A square of ground with only every `step`th point inside; its rim keeps them all, so it fits whatever lies beside it. */
function thinned(R, step) {
  const q = R + 1;
  const out = [];
  const tri = (a, b, c) => {
    const [ax, ay, bx, by, cx, cy] = [a % q, (a / q) | 0, b % q, (b / q) | 0, c % q, (c / q) | 0];
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0) out.push(a, b, c);
    else out.push(a, c, b);
  };
  for (let j = step; j < R - step; j += step)
    for (let i = step; i < R - step; i += step) {
      const a = j * q + i;
      tri(a, a + step * q, a + step * q + step);
      tri(a, a + step * q + step, a + step);
    }
  const last = R / step - 2;
  for (const [rim, inner] of [
    [(i) => i, (i) => step * q + i],
    [(i) => R * q + i, (i) => (R - step) * q + i],
    [(i) => i * q, (i) => i * q + step],
    [(i) => i * q + R, (i) => i * q + R - step],
  ]) {
    let u = 0;
    let w = 0;
    while (u < R || w < last) {
      if (w === last || (u < R && u + 1 <= (w + 1.5) * step)) tri(rim(u), rim(++u), inner((w + 1) * step));
      else tri(rim(u), inner((w + 1) * step), inner((++w + 1) * step));
    }
  }
  return out;
}

/** Squares of ground, small and fine by the road, big and coarse far away, with aprons that hide the seams. */
export function* buildGround(field, look, { low = false } = {}) {
  const group = new THREE.Group();
  const mat = groundMat(look);
  const { box, height, at, n2, fb } = field;
  const { C } = REAL;
  const G = look.ground;
  const cs = ['grass', 'grass2', 'dirt', 'rock', 'rock2', 'sand'].map((k) => C(G[k] || G.grass));
  const [cg, cg2, cd, cr, cr2, cw] = cs;
  const R = low ? 22 : 32;
  const S0 = 2560;
  const span = look.land.reach || { x0: 1300, x1: 3000, z0: 4200, z1: 900 };
  const x0 = box.x0 - span.x0;
  const z0 = box.z0 - span.z0;
  const nx = Math.ceil((box.x1 + span.x1 - x0) / S0);
  const nz = Math.ceil((box.z1 + span.z1 - z0) / S0);
  const leaves = [];
  const split = (x, z, s) => {
    const { r } = field.look1(x + s / 2, z + s / 2);
    const gap = Math.max(0, r - s * 0.71);
    if (s > 64 && s > gap * 0.66) {
      const h = s / 2;
      split(x, z, h);
      split(x + h, z, h);
      split(x, z + h, h);
      split(x + h, z + h, h);
    } else leaves.push([x, z, s, gap]);
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) split(x0 + i * S0, z0 + j * S0, S0);
  // [square, x, z, size, its triangles for far away] of every piece, by the bigger tile it belongs to
  const tiles = new Map();
  const mid = thinned(R, 2);
  const far = R % 4 ? mid : thinned(R, 4);
  const W = R + 3;
  const H = new Float32Array(W * W);
  const E = new Float32Array(W * W * 3); // cliff, distance to the road, height above the wild hill
  const c = new THREE.Color();
  const c2 = new THREE.Color();
  let done = 0;
  for (const [lx, lz, s, gap] of leaves) {
    const e = s / R;
    let top = -1e9;
    for (let j = 0; j < W; j++)
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        H[k] = height(lx + (i - 1) * e, lz + (j - 1) * e);
        E[k * 3] = at.cliff;
        E[k * 3 + 1] = at.r;
        top = Math.max(top, H[k]);
      }
    // where bigger squares lie next to this one, its rim follows their longer edges: no cracks
    const open = []; // sides that meet a square of another size, where the apron has to stay
    const seam = (ox, oz, set) => {
      const [mx, mz] = [lx + s / 2 + ox * (s / 2 + 1), lz + s / 2 + oz * (s / 2 + 1)];
      const n = leaves.find((l) => mx >= l[0] && mx < l[0] + l[2] && mz >= l[1] && mz < l[1] + l[2]);
      open.push(!n || n[2] !== s);
      if (!n || n[2] <= s) return;
      const E2 = n[2] / R;
      const flat = ox ? lz - n[1] : lx - n[0];
      const line = new Map();
      const hAt = (q) => {
        if (!line.has(q))
          line.set(
            q,
            ox ? height(ox > 0 ? lx + s : lx, n[1] + q * E2) : height(n[0] + q * E2, oz > 0 ? lz + s : lz),
          );
        return line.get(q);
      };
      for (let i = 0; i <= R; i++) {
        const t = (flat + i * e) / E2;
        const q = Math.floor(t + 1e-6);
        set(i, lerp(hAt(q), hAt(q + 1), clamp(t - q)));
      }
    };
    seam(-1, 0, (i, h) => (H[(i + 1) * W + 1] = h));
    seam(1, 0, (i, h) => (H[(i + 1) * W + R + 1] = h));
    seam(0, -1, (i, h) => (H[W + i + 1] = h));
    seam(0, 1, (i, h) => (H[(R + 1) * W + i + 1] = h));
    done++;
    if (look.land.sea && top < -3) continue; // nothing but sea bed
    const nv = (R + 1) * (R + 1) + (R + 1) * 4;
    const pos = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const sp = new Float32Array(nv * 3);
    const cx = lx + s / 2;
    const cz = lz + s / 2;
    let v = 0;
    const vert = (i, j, drop) => {
      const k = (j + 1) * W + i + 1;
      const x = lx + i * e;
      const z = lz + j * e;
      const h = H[k];
      const gx = (H[k + 1] - H[k - 1]) / (2 * e);
      const gz = (H[k + W] - H[k - W]) / (2 * e);
      const l = 1 / Math.hypot(gx, gz, 1);
      const slope = Math.hypot(gx, gz);
      pos.set([x - cx, h - drop, z - cz], v * 3);
      nor.set([-gx * l, l, -gz * l], v * 3);
      const r = E[k * 3 + 1];
      const nn = n2(x / 19, z / 19);
      const big = fb(x / 160 + 5, z / 160, 3);
      const rock = Math.max(sm(G.steep?.[0] ?? 0.72, G.steep?.[1] ?? 1.15, slope + (nn - 0.5) * 0.35), 0);
      const dirt = Math.max(
        1 - sm(HW + 1.2, HW + 3.4 + nn * 2.2, r),
        sm(0.52, 0.66, n2(x / 31 + 40, z / 31)) * 0.7 * (G.bare ?? 1),
        sm(0.42, 0.75, slope) * 0.6,
      );
      c.copy(cg).lerp(cg2, clamp((big - 0.25) * 2 + (nn - 0.5) * 0.7));
      c.lerp(cd, clamp(dirt) * 0.9);
      c2.copy(cr).lerp(cr2, clamp(n2(x / 23, h / 9 + z / 31) * 1.3 - 0.15));
      c.lerp(c2, rock);
      if (look.land.sea) c.lerp(cw, (1 - sm(1.2, 4.5, h)) * (1 - rock));
      const shade = 0.9 + 0.2 * n2(x / 7, z / 7);
      col.set([c.r * shade, c.g * shade, c.b * shade], v * 3);
      const wood =
        clamp((fb(x / 190 + 11, z / 190, 4) - (G.scrubAt ?? 0.4)) * 4.5 + sm(-0.1, 0.35, curve(k, e)) * 0.5) *
        (1 - rock * 0.8);
      sp.set([rock, clamp(dirt), look.land.sea ? wood * sm(8, 16, h) : wood], v * 3);
      v++;
    };
    // hollows, where bushes find water
    const curve = (k, d) => (H[k + 1] + H[k - 1] + H[k + W] + H[k - W] - 4 * H[k]) / d;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= R; i++) vert(i, j, 0);
    const apron = 0.3 + s * 0.004;
    const idx = [];
    const q = R + 1;
    for (let j = 0; j < R; j++)
      for (let i = 0; i < R; i++) {
        const a = j * q + i;
        // (the shorter of the two diagonals)
        const A = (j + 1) * W + i + 1;
        if (Math.abs(H[A] - H[A + W + 1]) < Math.abs(H[A + 1] - H[A + W]))
          idx.push(a, a + q, a + q + 1, a, a + q + 1, a + 1);
        else idx.push(a, a + q, a + 1, a + 1, a + q, a + q + 1);
      }
    const fine = idx.length;
    const skirts = [];
    const rim = (f, g, flip) => {
      const b = v;
      skirts.push(idx.length);
      for (let i = 0; i <= R; i++) vert(...f(i), apron);
      for (let i = 0; i < R; i++) {
        const [a0, a1, b0, b1] = [g(i), g(i + 1), b + i, b + i + 1];
        if (flip) idx.push(a0, a1, b0, a1, b1, b0);
        else idx.push(a0, b0, a1, a1, b0, b1);
      }
    };
    rim(
      (i) => [i, 0],
      (i) => i,
      true,
    );
    rim(
      (i) => [i, R],
      (i) => R * q + i,
      false,
    );
    rim(
      (i) => [0, i],
      (i) => i * q,
      false,
    );
    rim(
      (i) => [R, i],
      (i) => i * q + R,
      true,
    );
    skirts.push(idx.length);
    // seam() went west, east, north, south; the skirts are north, south, west, east
    const ends = [...far];
    [2, 3, 0, 1].forEach((k, i) => open[k] && ends.push(...idx.slice(skirts[i], skirts[i + 1])));
    const full = idx.length;
    idx.push(...mid); // (one list for both: [every point] [skirts] [every second point])
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(sp, 3));
    g.setIndex(idx);
    g.setDrawRange(0, full);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.userData.draw = [0, full, fine, idx.length - fine];
    m.position.set(cx, 0, cz);
    m.receiveShadow = gap < 90;
    m.castShadow = false;
    m.userData.shade = true; // in the sun's picture of the whole country (air.js)
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
    const key = [s, Math.floor((lx - x0) / (4 * s)), Math.floor((lz - z0) / (4 * s))].join();
    if (!tiles.has(key)) tiles.set(key, { s, list: [] });
    tiles.get(key).list.push([m, ends]);
    if (done % 14 === 0) yield done / leaves.length;
  }
  // far away sixteen squares are one: only the points that are left, in a single draw
  const all = [];
  for (const { s, list } of tiles.values()) {
    const mid = list.reduce((v, [m]) => v.add(m.position), new THREE.Vector3()).divideScalar(list.length);
    const parts = { position: [], normal: [], color: [], aS: [] };
    const idx = [];
    for (const [m, ends] of list) {
      const { attributes: A } = m.geometry;
      const map = new Map();
      for (const i of ends) {
        if (!map.has(i)) {
          map.set(i, parts.position.length / 3);
          parts.position.push(
            A.position.getX(i) + m.position.x - mid.x,
            A.position.getY(i),
            A.position.getZ(i) + m.position.z - mid.z,
          );
          for (const k of ['normal', 'color', 'aS']) parts[k].push(A[k].getX(i), A[k].getY(i), A[k].getZ(i));
        }
        idx.push(map.get(i));
      }
    }
    const g = new THREE.BufferGeometry();
    for (const k in parts) g.setAttribute(k, new THREE.Float32BufferAttribute(parts[k], 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const one = new THREE.Mesh(g, mat);
    one.position.copy(mid);
    one.matrixAutoUpdate = false;
    one.updateMatrix();
    one.visible = false;
    group.add(one);
    all.push({
      s,
      one,
      list: list.map(([m]) => m),
      at: g.boundingSphere.center.clone().add(mid),
      r: g.boundingSphere.radius,
    });
  }
  const spot = new THREE.Vector3();
  /** Every frame: how finely each piece is drawn. */
  const update = (camera) => {
    for (const { s, one, list, at, r } of all) {
      const far = at.distanceTo(camera.position) - r > s * 4;
      one.visible = far;
      for (const m of list) {
        m.visible = !far;
        if (far) continue;
        const [a, b, c, d] = m.userData.draw;
        const { center, radius } = m.geometry.boundingSphere;
        if (spot.copy(center).add(m.position).distanceTo(camera.position) - radius > s * 1.7)
          m.geometry.setDrawRange(c, d);
        else m.geometry.setDrawRange(a, b);
      }
    }
  };
  return { group, mat, update };
}
