// The ground you ride on: one sheet of triangles that is fine round the rider and coarse far away, laid over the
// heights of mountain.js; the shade of the whole mountain; and the track that boards cut into the snow.
import { FAR, NEAR, SEAM } from './mountain.js';
import { LIGHT, U, material } from './light.js';

/** For vertex shaders: the height of the ground, the same curve that mountain.js rides on. */
export const GROUND = /* glsl */ `
uniform sampler2D uH, uFH;
const vec4 NB = vec4( ${NEAR.X0}.0, ${NEAR.S0}.0, ${NEAR.NX}.0, ${NEAR.NS}.0 );
const vec4 FB = vec4( ${FAR.X0}.0, ${FAR.S0}.0, ${FAR.NX}.0, ${FAR.NS}.0 );
float nearH( vec2 p ) {
  vec2 u = clamp( p - NB.xy, vec2( 1.5 ), NB.zw - 2.6 ); vec2 c = floor( u + 0.5 ), t = u - c; ivec2 i = ivec2( c );
  vec3 a = vec3( 0.5 * ( 0.5 - t.x ) * ( 0.5 - t.x ), 0.75 - t.x * t.x, 0.5 * ( 0.5 + t.x ) * ( 0.5 + t.x ) );
  vec3 b = vec3( 0.5 * ( 0.5 - t.y ) * ( 0.5 - t.y ), 0.75 - t.y * t.y, 0.5 * ( 0.5 + t.y ) * ( 0.5 + t.y ) );
  float y = 0.0;
  for ( int k = -1; k < 2; k ++ ) y += b[ k + 1 ] * ( a.x * texelFetch( uH, i + ivec2( -1, k ), 0 ).r + a.y * texelFetch( uH, i + ivec2( 0, k ), 0 ).r + a.z * texelFetch( uH, i + ivec2( 1, k ), 0 ).r );
  return y;
}
float farH( vec2 p ) {
  vec2 u = clamp( ( p - FB.xy ) / ${FAR.STEP}.0, vec2( 0.0 ), FB.zw - 1.01 ); vec2 c = floor( u ), t = u - c; ivec2 i = ivec2( c );
  return mix( mix( texelFetch( uFH, i, 0 ).r, texelFetch( uFH, i + ivec2( 1, 0 ), 0 ).r, t.x ), mix( texelFetch( uFH, i + ivec2( 0, 1 ), 0 ).r, texelFetch( uFH, i + ivec2( 1, 1 ), 0 ).r, t.x ), t.y );
}
/** 1 where the fine map holds, 0 where only the coarse one does. */
float nearK( vec2 p ) { vec2 e = min( p - NB.xy, NB.xy + NB.zw - p ); return smoothstep( 4.0, ${SEAM}.0, min( e.x, e.y ) ); }
float groundH( vec2 p ) { float k = nearK( p ); return k <= 0.0 ? farH( p ) : k >= 1.0 ? nearH( p ) : mix( farH( p ), nearH( p ), k ); }
`;

const floats = (a, w, h) => {
  const t = new THREE.DataTexture(a, w, h, THREE.RedFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};

/** Uploads a mountain, works out its slopes and its shade. */
export function layLand(P, M) {
  const uH = { value: floats(M.H, NEAR.NX, NEAR.NS) };
  const uFH = { value: floats(M.FH, FAR.NX, FAR.NS) };
  const ice = new THREE.DataTexture(M.ICE, NEAR.NX, NEAR.NS, THREE.RedFormat);
  ice.needsUpdate = true;
  const smooth = {
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    anisotropy: 8,
  };
  // slopes: red and green the way it leans, blue the ice, alpha hollow (below a half) or hump
  const nearN = P.target(NEAR.NX, NEAR.NS, smooth);
  P.run(
    nearN,
    `uniform sampler2D uH, uI;
float H( ivec2 p ) { return texelFetch( uH, clamp( p, ivec2( 0 ), ivec2( ${NEAR.NX - 1}, ${NEAR.NS - 1} ) ), 0 ).r; }
void main() { ivec2 p = ivec2( gl_FragCoord.xy ); float c = H( p ), a = H( p + ivec2( 1, 0 ) ), b = H( p - ivec2( 1, 0 ) ), d = H( p + ivec2( 0, 1 ) ), e = H( p - ivec2( 0, 1 ) );
  vec3 n = normalize( vec3( b - a, 2.0, d - e ) );
  float far = H( p + ivec2( 5, 0 ) ) + H( p - ivec2( 5, 0 ) ) + H( p + ivec2( 0, 5 ) ) + H( p - ivec2( 0, 5 ) ) - 4.0 * c;
  outC = vec4( n.xz * 0.5 + 0.5, texelFetch( uI, p, 0 ).r, clamp( 0.5 - far * 0.035, 0.0, 1.0 ) ); }`,
    { uH, uI: { value: ice } },
  );
  const { x: sx, y: sy, z: sz } = U.uSunDir.value;
  const flat = Math.hypot(sx, sz);
  const sun = { value: new THREE.Vector3(sx / flat, -sz / flat, sy / flat) }; // across, down the hill, rise per metre
  const farN = P.target(FAR.NX, FAR.NS, smooth);
  P.run(
    farN,
    `${GROUND}uniform vec3 sun;
void main() { vec2 p = gl_FragCoord.xy * ${FAR.STEP}.0 - ${FAR.STEP / 2}.0 + FB.xy; float e = ${FAR.STEP}.0; float c = farH( p );
  vec3 n = normalize( vec3( farH( p - vec2( e, 0 ) ) - farH( p + vec2( e, 0 ) ), 2.0 * e, farH( p + vec2( 0, e ) ) - farH( p - vec2( 0, e ) ) ) );
  float s = 1.0; for ( int i = 0; i < 60; i ++ ) { float t = 12.0 * pow( 1.085, float( i ) ); s = min( s, 0.5 + ( c + sun.z * t - farH( p + sun.xy * t ) ) / ( 2.0 + t * 0.05 ) ); }
  outC = vec4( n.xz * 0.5 + 0.5, clamp( s, 0.0, 1.0 ), 1.0 ); }`,
    { uH, uFH, sun },
  );
  // the shade: how far above the ground the sun begins, metres. Red: hills and cliffs. Green: trees and rocks.
  // Blue: how closed in a spot is by what stands on it.
  const shade = P.target(NEAR.NX, NEAR.NS, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  P.run(
    shade,
    `${GROUND}uniform vec3 sun;
void main() { vec2 p = gl_FragCoord.xy - 0.5 + NB.xy; float c = nearH( p ); float m = 0.0;
  for ( int i = 0; i < 88; i ++ ) { float t = 1.6 * pow( 1.066, float( i ) ); vec2 q = p + sun.xy * t; m = max( m, groundH( q ) - sun.z * t - c ); }
  outC = vec4( min( m, 90.0 ), 0.0, 0.0, 1.0 ); }`,
    { uH, uFH, sun },
  );
  const stand = [
    ...M.trees.map((t) => [t.x, -t.z, t.y, t.h, t.h * 0.19 + 0.5, 1]),
    ...M.rocks.map((r) => [
      r.x,
      -r.z,
      r.y,
      r.size * (r.kind === 'wall' ? 0.98 : 0.78) * r.tall,
      r.size * 0.5,
      0,
    ]),
  ];
  if (stand.length) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute(
      'aA',
      new THREE.InstancedBufferAttribute(Float32Array.from(stand.flatMap((s) => s.slice(0, 3))), 3),
    );
    g.setAttribute(
      'aB',
      new THREE.InstancedBufferAttribute(Float32Array.from(stand.flatMap((s) => s.slice(3))), 3),
    );
    g.instanceCount = stand.length;
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: `precision highp float; precision highp sampler2D; in vec3 position, aA, aB; uniform vec3 sun; uniform float blob; ${GROUND} out vec2 vP; out vec2 vQ; flat out vec3 vA, vB;
void main() { vec2 along = - sun.xy, side = vec2( - sun.y, sun.x ); vec2 p;
  if ( blob > 0.5 ) { p = aA.xy + ( position.xy * vec2( 1.0, 2.0 ) - vec2( 0.0, 1.0 ) ) * aB.y * 1.5; vQ = position.xy * vec2( 1.0, 2.0 ) - vec2( 0.0, 1.0 ); }
  else { float l = aB.x / ( sun.z + 0.12 ) + aB.y; vQ = vec2( position.x * aB.y, position.y * l ); p = aA.xy + side * vQ.x + along * vQ.y; }
  vP = p; vA = aA; vB = aB; gl_Position = vec4( ( p - NB.xy ) / NB.zw * 2.0 - 1.0, 0.0, 1.0 ); }`,
      fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vP, vQ; flat in vec3 vA, vB; uniform vec3 sun; uniform float blob; ${GROUND} out vec4 outC;
void main() { if ( blob > 0.5 ) { float d = 1.0 - min( 1.0, length( vQ ) ); outC = vec4( 0.0, 0.0, d * d * ( vB.z > 0.5 ? 0.85 : 1.0 ), 0.0 ); return; }
  float u = min( 1.0, abs( vQ.x ) / vB.y ); float top = vB.x * ( vB.z > 0.5 ? 1.0 - u : sqrt( 1.0 - u * u ) );
  float r = vA.z + top - vQ.y * sun.z - nearH( vP ); outC = vec4( 0.0, max( 0.0, r ), 0.0, 0.0 ); }`,
      uniforms: { uH, uFH, sun, blob: { value: 0 } },
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    P.draw(shade, g, [
      [m, () => (m.uniforms.blob.value = 0)],
      [m, () => (m.uniforms.blob.value = 1)],
    ]);
    g.dispose();
    m.dispose();
  }
  U.uShade.value = shade.texture;
  U.uShadeBox.value.set(NEAR.X0 - 0.5 + 0.5, NEAR.S0, 1 / NEAR.NX, 1 / NEAR.NS);
  return {
    uH,
    uFH,
    uNN: { value: nearN.texture },
    uFN: { value: farN.texture },
    dispose() {
      for (const t of [uH.value, uFH.value, ice, nearN, farN, shade]) t.dispose();
    },
  };
}

/* ---------------- the sheet ---------------- */
export const TRAIL = 42; // metres across the square round the rider in which tracks are kept
export function makeLand(P, land, { cells = 96, levels = 9, step = 0.22 } = {}) {
  const g = new THREE.InstancedBufferGeometry();
  const n = cells + 1;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) pos.set([i - cells / 2, j - cells / 2, 0], (j * n + i) * 3);
  const idx = new Uint16Array(cells * cells * 6);
  let o = 0;
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const a = j * n + i;
      // (the cut runs the other way in every second square: no grain in the snow)
      if ((i + j) & 1) idx.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], o);
      else idx.set([a, a + n + 1, a + n, a, a + 1, a + n + 1], o);
      o += 6;
    }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const lev = new THREE.InstancedBufferAttribute(new Float32Array(levels * 4), 4);
  const inn = new THREE.InstancedBufferAttribute(new Float32Array(levels * 4), 4);
  lev.setUsage(THREE.DynamicDrawUsage);
  inn.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aLev', lev);
  g.setAttribute('aIn', inn);
  g.instanceCount = levels;

  const trail = P.target(1024, 1024, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const own = {
    uH: land.uH,
    uFH: land.uFH,
    uNN: land.uNN,
    uFN: land.uFN,
    uTrail: { value: trail.texture },
    uTrBox: { value: new THREE.Vector4(0, 0, 1 / TRAIL, 0) },
    uIceT: { value: null },
  };
  const vert = /* glsl */ `
in vec3 position; in vec4 aLev, aIn;
uniform mat4 viewMatrix, projectionMatrix; uniform sampler2D uTrail; uniform vec4 uTrBox;
${GROUND}
out vec3 vW; out float vNear;
void main() {
  vec2 g = position.xy; float half_ = ${cells / 2}.0;
  // towards its rim every level turns into the next coarser one
  float m = smoothstep( 0.72, 0.94, max( abs( g.x ), abs( g.y ) ) / half_ );
  vec2 odd = mod( g + half_, 2.0 ); g -= odd * m;
  vec2 p = aLev.xy + g * aLev.z;
  float y = groundH( p ); vNear = nearK( p );
  vec2 t = ( p - uTrBox.xy ) * uTrBox.z + 0.5;
  if ( aLev.z < 1.0 && t.x > 0.0 && t.y > 0.0 && t.x < 1.0 && t.y < 1.0 ) y += texture( uTrail, t ).r;
  // what a finer level covers sinks out of sight
  if ( aIn.z > 0.0 && abs( p.x - aIn.x ) < aIn.z && abs( p.y - aIn.y ) < aIn.z ) y -= 3000.0;
  vW = vec3( p.x, y, - p.y );
  gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
}`;
  const frag = /* glsl */ `
in vec3 vW; in float vNear;
${LIGHT}
uniform sampler2D uNN, uFN, uTrail, uIceT; uniform vec4 uTrBox;
vec2 sl( vec4 t ) { return t.xy * 2.0 - 1.0; }
void main() {
  vec2 p = vec2( vW.x, - vW.z );
  vec3 d = vW - uCam; float dist = length( d ); vec3 v = d / dist;
  vec4 nt = texture( uNN, ( p - vec2( ${NEAR.X0}.0, ${NEAR.S0}.0 ) + 0.5 ) / vec2( ${NEAR.NX}.0, ${NEAR.NS}.0 ) );
  vec4 ft = texture( uFN, ( ( p - vec2( ${FAR.X0}.0, ${FAR.S0}.0 ) ) / ${FAR.STEP}.0 + 0.5 ) / vec2( ${FAR.NX}.0, ${FAR.NS}.0 ) );
  vec2 nx = mix( ft.xy, nt.xy, vNear ) * 2.0 - 1.0;
  vec3 n = vec3( nx.x, sqrt( max( 0.02, 1.0 - dot( nx, nx ) ) ), nx.y );
  // (at the foot of a cliff the grid would show as teeth: look a little to all sides there)
  if ( n.y < 0.93 && vNear > 0.5 ) {
    vec2 o = 1.6 / vec2( ${NEAR.NX}.0, ${NEAR.NS}.0 ), c0 = ( p - vec2( ${NEAR.X0}.0, ${NEAR.S0}.0 ) + 0.5 ) / vec2( ${NEAR.NX}.0, ${NEAR.NS}.0 );
    nx = mix( nx, 0.2 * nx + 0.2 * ( ( texture( uNN, c0 + o * vec2( 1.0, 0.4 ) ).xy + texture( uNN, c0 - o * vec2( 1.0, 0.4 ) ).xy + texture( uNN, c0 + o * vec2( -0.4, 1.0 ) ).xy + texture( uNN, c0 - o * vec2( -0.4, 1.0 ) ).xy ) * 2.0 - 4.0 ), smoothstep( 0.93, 0.84, n.y ) );
    n = vec3( nx.x, sqrt( max( 0.02, 1.0 - dot( nx, nx ) ) ), nx.y );
  }
  float ice = nt.b * vNear, hump = mix( 0.5, nt.a, vNear );
  vec3 flat_ = n;

  // the grain of the snow, at four sizes, each fading out where it gets too small to see
  vec2 q = p + 3.0 * ( texture( uNoiseT, p / 71.0 ).ba - 0.5 );
  vec4 a = texture( uSnowT, q / 8.3 ), b = vec4( 0.5 ), a2 = b, c = texture( uSnowT, q.yx * vec2( 0.4, 1.0 ) / 43.0 );
  float k2 = 1.0 - smoothstep( 14.0, 60.0, dist ), k1 = 1.0 - smoothstep( 90.0, 420.0, dist );
  // (seen from above only: on far steep faces it would be drawn out into stripes)
  float even = mix( 1.0, 1.0 - smoothstep( 0.12, 0.34, 1.0 - flat_.y ), smoothstep( 40.0, 160.0, dist ) ); k1 *= even;
  float wind = texture( uNoiseT, p / 160.0 ).b;
  float worn = smoothstep( 0.3, 0.75, wind + ( hump - 0.5 ) * 1.4 );
  if ( dist < 60.0 ) b = texture( uSnowT, vec2( q.x * 0.94 - q.y * 0.34, q.x * 0.34 + q.y * 0.94 ) / 2.3 );
  if ( dist < 420.0 ) a2 = texture( uSnowT, vec2( q.x * 0.98 + q.y * 0.17, q.y * 0.98 - q.x * 0.17 ) / 3.9 );
  vec2 s = sl( a ) * k1 * mix( 0.55, 1.25, worn ) + sl( a2 ) * k1 * mix( 0.35, 0.95, worn ) + sl( b ) * k2 * mix( 0.4, 0.8, worn ) + sl( c ) * 0.55 * even;
  if ( dist > 260.0 ) { vec4 e = texture( uSnowT, q / 210.0 ); s += sl( e ) * smoothstep( 260.0, 700.0, dist ) * 1.1 * even; }
  float cav = mix( 0.5, a.b, k1 ) * 0.4 + mix( 0.5, a2.b, k1 ) * 0.3 + mix( 0.5, b.b, k2 ) * 0.3;

  // the track
  float cut = 0.0, churn = 0.0;
  vec2 t = ( p - uTrBox.xy ) * uTrBox.z + 0.5;
  if ( t.x > 0.0 && t.y > 0.0 && t.x < 1.0 && t.y < 1.0 ) {
    float e = 1.0 / 1024.0; vec4 tr = texture( uTrail, t );
    vec2 g = vec2( texture( uTrail, t + vec2( e, 0.0 ) ).r - texture( uTrail, t - vec2( e, 0.0 ) ).r, texture( uTrail, t + vec2( 0.0, e ) ).r - texture( uTrail, t - vec2( 0.0, e ) ).r ) / ( 2.0 * e * ${TRAIL}.0 );
    s = s * ( 1.0 - 0.7 * tr.b ) + sl( texture( uSnowT, p / 0.9 ) ) * tr.g * 0.9;
    s += vec2( g.x, g.y ) * 0.9;
    cut = clamp( - tr.r * 4.5, 0.0, 1.0 ); churn = tr.g;
  }
  n = normalize( n - vec3( s.x, 0.0, - s.y ) * 0.78 );

  float steep = 1.0 - flat_.y;
  float up = dist < 60.0 ? ( cav - 0.5 ) * 0.1 : 0.0;
  float sh = vNear > 0.01 ? lit( vW, n, up ) : 1.0;
  sh = mix( mix( ft.b, 1.0, 0.0 ), sh, smoothstep( 0.2, 0.9, vNear ) );
  float blob = texture( uShade, ( p - uShadeBox.xy ) * uShadeBox.zw ).b * vNear;
  float ao = ( 0.42 + 1.16 * cav ) * ( 0.72 + 0.56 * hump ) * ( 1.0 - 0.62 * blob ) * ( 1.0 - 0.42 * cut );
  ao = min( ao, 1.15 );
  vec3 col = snowLit( n, v, sh, ao, vW, dist );
  // deep snow glows blue from inside
  col += ( uSky * 0.16 + uSun * 0.02 * sh ) * cut * vec3( 0.35, 0.75, 1.0 );

  // stone shows where it is too steep for snow to stay
  float bare = smoothstep( 0.27, 0.46, steep + ( texture( uNoiseT, p / 27.0 ).b - 0.5 ) * 0.34 + ( 0.5 - a.b ) * 0.22 * even );
  if ( bare > 0.003 ) {
    vec3 rn = normalize( flat_ + vec3( 0.0, -0.25, 0.0 ) ); float far = smoothstep( 90.0, 500.0, dist );
    // (grain for a wall: laid along it and up it, not dropped on it from above)
    vec2 cq = vec2( ( p.x + p.y ) * 0.8, vW.y ); float ab = texture( uSnowT, cq / 9.0 ).b, an = texture( uNoiseT, cq / 37.0 ).a;
    vec3 r = rockAt( ( vW + 2.0 * ( ab - 0.5 ) ) * vec3( 0.3, 1.0, 0.3 ), rn, mix( 11.0, 46.0, far ), 1.3 );
    r *= 0.45 + 1.1 * texture( uNoiseT, vec2( p.x + p.y, vW.y * 1.7 ) / 47.0 ).a;
    if ( dist < 70.0 ) r *= 0.75 + 0.5 * texture( uRockT, ( abs( rn.x ) > abs( rn.z ) ? vW.zy : vW.xy ) / 3.1 ).b;
    float wide = mix( 1.0, 0.16, far );
    float bed = texture( uNoiseT, vec2( ( p.x + p.y ) * 0.017, vW.y * 0.06 + 0.02 * ab ) * wide ).b, bed2 = texture( uNoiseT, vec2( ( p.x - p.y ) * 0.013 + 0.3, vW.y * 0.37 ) * wide ).a;
    r *= 0.62 + 0.8 * bed2;
    float dust = max( smoothstep( 0.5, 0.78, rn.y + ( ab - 0.5 ) * 0.5 ), smoothstep( 0.6, 0.7, bed * 0.55 + bed2 * 0.3 + rn.y * 0.3 + ( ab - 0.5 ) * 0.4 + ( an - 0.5 ) * 0.7 ) );
    vec3 rc = r * ( uSun * sat( dot( rn, uSunDir ) ) * sh + skyLight( rn ) * ao );
    col = mix( col, mix( rc, snowLit( normalize( rn + vec3( 0.0, 0.7, 0.0 ) ), v, sh, ao, vW, dist ), dust ), bare );
  }

  // river ice
  if ( ice > 0.01 ) {
    float cover = smoothstep( 0.32, 0.62, ice + ( a.b - 0.5 ) * 0.9 + ( texture( uNoiseT, p / 13.0 ).b - 0.5 ) * 0.9 - churn * 0.12 );
    if ( cover > 0.0 ) {
      vec2 sink = v.xz * vec2( 1.0, -1.0 ) / max( 0.16, - v.y );
      vec2 iq = p / 11.0 + 0.02 * ( texture( uNoiseT, p / 30.0 ).ba - 0.5 );
      vec4 i0 = texture( uIceT, iq ), i1 = texture( uIceT, iq * 1.6 + 0.31 + sink * 0.016 ), i2 = texture( uIceT, iq * 0.37 + sink * 0.02 );
      float fog = i0.b * 0.4 + i2.b * 0.6;
      vec3 in_ = normalize( flat_ + vec3( a.x - 0.5, 0.0, 0.5 - a.y ) * 0.09 + vec3( i0.r * 0.05, 0.0, 0.0 ) );
      vec3 light = uSun * sh * sat( dot( flat_, uSunDir ) + 0.1 ) + skyLight( flat_ ) * ao;
      vec3 deep = mix( vec3( 0.03, 0.125, 0.15 ), vec3( 0.17, 0.37, 0.41 ), fog * fog );
      vec3 ic = deep * light * 1.3;
      // cracks: bright at the surface, the same kind again deeper down and dimmer, seen through the ice
      ic += vec3( 0.6, 0.72, 0.76 ) * light * ( i0.g * 0.62 + i1.g * 0.16 * ( 1.0 - fog * 0.5 ) + i0.a * 0.1 );
      vec3 r = reflect( v, in_ ); float fr = 0.04 + 0.96 * pow( 1.0 - sat( dot( - v, in_ ) ), 5.0 );
      float g = max( 0.0, dot( r, uSunDir ) );
      vec3 env = mix( min( airCol( r ), uHaze * 1.5 ) * vec3( 0.72, 0.92, 1.0 ), uSky * 1.3, sat( r.y * 1.6 ) );
      ic = mix( ic, env, min( 0.5, fr * 0.6 ) );
      ic += uSun * sh * ( pow( g, 320.0 ) * 3.2 + pow( g, 36.0 ) * 0.22 ) * ( 0.4 + fr );
      ic += vec3( 0.75, 0.85, 0.9 ) * light * ( churn * 0.1 + cut * 0.3 ) * ( 0.4 + 1.2 * a2.b );
      col = mix( col, ic, cover * 0.96 );
    }
  }
  outC = vec4( inAir( col, vW ), 0.0 );
}`;
  const mat = material(vert, frag, own);
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;

  // ---- tracks: ribbons drawn from above into a picture of heights
  const PTS = 300;
  const MAX = 5;
  const tg = new THREE.BufferGeometry();
  const tp = new Float32Array(PTS * 2 * MAX * 3);
  const td = new Float32Array(PTS * 2 * MAX * 4);
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage));
  tg.setAttribute('aD', new THREE.BufferAttribute(td, 4).setUsage(THREE.DynamicDrawUsage));
  const ti = [];
  for (let r = 0; r < MAX; r++)
    for (let i = 0; i < PTS - 1; i++) {
      const a = (r * PTS + i) * 2;
      ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  tg.setIndex(ti);
  const REACH = 1.45; // metres from the middle of a track to where the snow is untouched
  const tm = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: `precision highp float; in vec3 position; in vec4 aD; uniform vec4 uTrBox; out vec4 vD; out vec3 vP;
void main() { vD = aD; vP = position; gl_Position = vec4( ( position.xy - uTrBox.xy ) * uTrBox.z * 2.0, 0.0, 1.0 ); }`,
    fragmentShader: `precision highp float; precision highp sampler2D; in vec4 vD; in vec3 vP; out vec4 outC; uniform sampler2D uSnowT, uNoiseT;
void main() { // vD: depth, half width, which side the snow is thrown to, there or not; vP.z: metres right of the middle
  float w = vD.y, t = vP.z; vec4 n = texture( uSnowT, vP.xy / 1.7 ), m = texture( uNoiseT, vP.xy / 3.1 );
  float e = abs( t + ( n.b - 0.5 ) * 0.16 ) - w;
  float in_ = smoothstep( 0.05, -0.09, e );
  float side = sign( t ) * vD.z;
  float pile = ( 0.5 + 0.75 * max( 0.0, side ) ) * exp( - ( e - 0.13 ) * ( e - 0.13 ) / 0.029 ) * smoothstep( 0.32, 0.72, m.b + n.b * 0.4 );
  float lumps = ( n.b - 0.5 ) * 0.5 + ( m.a - 0.5 ) * 0.4;
  float h = vD.x * ( - in_ * ( 0.86 + 0.26 * lumps ) + pile * ( 0.55 + 0.9 * lumps ) );
  float k = vD.w * smoothstep( 1.0, 0.7, abs( t ) / ${REACH} );
  float reach = smoothstep( 0.9, 0.0, e );
  outC = vec4( h, clamp( pile * 1.4 + reach * 0.35, 0.0, 1.0 ) * min( 1.0, vD.x * 7.0 ), in_, k * max( reach, in_ ) ); }`,
    uniforms: { uTrBox: own.uTrBox, uSnowT: U.uSnowT, uNoiseT: U.uNoiseT },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const lines = Array.from({ length: MAX }, () => ({ pts: [], last: null }));
  const fwd = new THREE.Vector3();
  return {
    mesh,
    own,
    trail,
    clear() {
      for (const l of lines) l.pts.length = 0;
    },
    /** A board was here: x, z, which way it moved, how deep, how wide, thrown to which side (-1..1), on snow or not. */
    mark(who, x, z, dx, dz, deep, wide, side, on) {
      const L = lines[who];
      if (!L) return;
      const a = L.pts[L.pts.length - 1];
      const l = Math.hypot(dx, dz) || 1;
      const p = { x, s: -z, nx: -dz / l, ns: -dx / l, deep, wide, side, on: on ? 1 : 0 };
      // (right of the way it goes: (-dz, dx) on the ground, and s counts the other way from z)
      if (a && Math.hypot(a.x - p.x, a.s - p.s) < 0.14 && a.on === p.on)
        L.pts[L.pts.length - 1] = L.pts.length > 1 ? { ...p, x: a.x, s: a.s } : p;
      else L.pts.push(p);
      if (L.pts.length > PTS) L.pts.shift();
    },
    /** Before each picture: lays the sheet round the eye and draws the tracks. */
    update(camera, rx, rz) {
      camera.getWorldDirection(fwd);
      const f = Math.hypot(fwd.x, fwd.z) || 1;
      const [fx, fs] = [fwd.x / f, -fwd.z / f];
      let prev = null;
      for (let i = 0; i < levels; i++) {
        const st = step * 2 ** i;
        const half = (cells / 2) * st;
        const snap = st * 2;
        // each level reaches further ahead than behind
        const x = Math.round((camera.position.x + fx * half * 0.55) / snap) * snap;
        const s = Math.round((-camera.position.z + fs * half * 0.55) / snap) * snap;
        lev.setXYZW(i, x, s, st, i);
        if (prev) inn.setXYZW(i, prev.x, prev.s, prev.half - st * 2.5, 0);
        else inn.setXYZW(i, 0, 0, 0, 0);
        prev = { x, s, half };
      }
      lev.needsUpdate = inn.needsUpdate = true;
      const px = TRAIL / 1024;
      own.uTrBox.value.set(Math.round(rx / px) * px, Math.round(-rz / px) * px, 1 / TRAIL, 0);
      lines.forEach((L, r) => {
        for (let i = 0; i < PTS; i++) {
          const p = L.pts[i];
          for (let k = 0; k < 2; k++) {
            const o = (r * PTS + i) * 2 + k;
            const t = k ? REACH : -REACH;
            if (!p) {
              tp.fill(0, o * 3, o * 3 + 3);
              td.fill(0, o * 4, o * 4 + 4);
              continue;
            }
            tp[o * 3] = p.x + p.nx * t;
            tp[o * 3 + 1] = p.s + p.ns * t;
            tp[o * 3 + 2] = t;
            td[o * 4] = p.deep;
            td[o * 4 + 1] = p.wide;
            td[o * 4 + 2] = p.side;
            td[o * 4 + 3] = p.on;
          }
        }
        // the unused end of a ribbon folds up on its last point
        const c = L.pts.length;
        if (c && c < PTS)
          for (let i = c; i < PTS; i++)
            for (let k = 0; k < 2; k++) {
              const o = (r * PTS + i) * 2 + k;
              const q = (r * PTS + c - 1) * 2 + k;
              tp.copyWithin(o * 3, q * 3, q * 3 + 3);
            }
      });
      tg.attributes.position.needsUpdate = tg.attributes.aD.needsUpdate = true;
      P.draw(trail, tg, [[tm]], true);
    },
    dispose() {
      g.dispose();
      tg.dispose();
      mat.dispose();
      tm.dispose();
      trail.dispose();
    },
  };
}
