// The country beyond the course: a patchwork of fields with hedges between them, woods on the slopes, crags and
// snow above. The shape is worked out here for the few points of the mesh; its light, shadows, fields and every
// distant tree are worked out once on the graphics card and kept as a picture.
import { hills } from './course.js';

const { LOW, C } = REAL;
const PI = Math.PI;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const N = 256;
const rnd = REAL.rng(97);
const table = Float32Array.from({ length: N * N }, () => rnd());
const tv = (i, j) => table[(j & 255) * N + (i & 255)];
const n2 = (x, y) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let u = x - i;
  let v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return mix(mix(tv(i, j), tv(i + 1, j), u), mix(tv(i, j + 1), tv(i + 1, j + 1), u), v);
};
const [MX, MZ] = [18, 96];
const [R0, R1] = [205, 1800];
/** How high the land is outside the course: it goes on as it was, then folds up into foothills and peaks. */
export function outside(x, z) {
  const r = Math.hypot(x - MX, z - MZ);
  const near = hills(x, z);
  if (r < 300) return near;
  let ridge = 0;
  let a = 0.55;
  let f = 1 / 520;
  let w = 1;
  for (let o = 0; o < 6; o++) {
    const k = 1 - Math.abs(n2(x * f + o * 17.3, z * f - o * 9.1) * 2 - 1);
    ridge += k * k * a * w;
    w = clamp(k * k * 1.6);
    a *= 0.48;
    f *= 2.07;
  }
  const up = smooth(560, 1450, r);
  const h = 26 + ridge * mix(46, 470, up) + up * 20;
  return mix(near, h, smooth(300, 680, r));
}
/** The fields: which one (a number 0..1 of its own) and how many metres it is to its edge. */
export function field(x, z) {
  const [a, b] = [x + n2(x * 0.006 + 3.1, z * 0.006) * 60, z + n2(x * 0.006, z * 0.006 + 11.7) * 60];
  const u = (a * 0.906 - b * 0.423) / 118;
  const i = Math.floor(u);
  const v = (a * 0.423 + b * 0.906) / 82 + i * 0.37;
  const j = Math.floor(v);
  return {
    id: tv(i * 7 + 13, j * 11 + 5),
    edge: Math.min(Math.min(u - i, i + 1 - u) * 118, Math.min(v - j, j + 1 - v) * 82),
  };
}
/** How thickly wooded it is out there, 0..1. */
export function woods(x, z, h, slope) {
  const m = n2(x * 0.0075 + 5, z * 0.0075);
  let w = smooth(0.56, 0.66, m + smooth(34, 130, h) * 0.34);
  const f = field(x, z);
  if (f.edge < 3.4 && h < 105 && n2(x * 0.05 + 40, z * 0.05) > 0.3) w = Math.max(w, 0.85);
  return w * (1 - smooth(0.75, 1.0, slope)) * (1 - smooth(200, 250, h));
}

const GLSL = `
uniform highp sampler2D uT;
float tv( ivec2 i ) { return texelFetch( uT, i & 255, 0 ).r; }
float n2( vec2 p ) { ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( tv( i ), tv( i + ivec2( 1, 0 ) ), f.x ), mix( tv( i + ivec2( 0, 1 ) ), tv( i + ivec2( 1, 1 ) ), f.x ), f.y ); }
float near( vec2 p ) { float r = length( p - vec2( 30.0, 100.0 ) );
  return 4.0 * sin( p.x * 0.013 + 0.7 ) * cos( p.y * 0.011 - 0.4 ) + 2.2 * sin( ( p.x + p.y ) * 0.021 + 1.9 ) + 1.2 * sin( p.x * 0.047 - p.y * 0.031 ) + max( 0.0, r - 230.0 ) * 0.22; }
float outside( vec2 p, int oct ) {
  float r = length( p - vec2( ${MX.toFixed(1)}, ${MZ.toFixed(1)} ) ); float n = near( p );
  float ridge = 0.0, a = 0.55, f = 1.0 / 520.0, w = 1.0;
  for ( int o = 0; o < oct; o ++ ) { float k = 1.0 - abs( n2( p * f + vec2( float( o ) * 17.3, - float( o ) * 9.1 ) ) * 2.0 - 1.0 );
    ridge += k * k * a * w; w = clamp( k * k * 1.6, 0.0, 1.0 ); a *= 0.48; f *= 2.07; }
  float up = smoothstep( 560.0, 1450.0, r );
  return mix( n, 26.0 + ridge * mix( 46.0, 470.0, up ) + up * 20.0, smoothstep( 300.0, 680.0, r ) );
}
vec2 field( vec2 p ) {
  vec2 a = p + vec2( n2( p * 0.006 + vec2( 3.1, 0.0 ) ), n2( p * 0.006 + vec2( 0.0, 11.7 ) ) ) * 60.0;
  float u = ( a.x * 0.906 - a.y * 0.423 ) / 118.0; float i = floor( u );
  float v = ( a.x * 0.423 + a.y * 0.906 ) / 82.0 + i * 0.37; float j = floor( v );
  return vec2( tv( ivec2( int( i ) * 7 + 13, int( j ) * 11 + 5 ) ), min( min( u - i, i + 1.0 - u ) * 118.0, min( v - j, j + 1.0 - v ) * 82.0 ) );
}
float woods( vec2 p, float h, float slope ) {
  float m = n2( p * 0.0075 + vec2( 5.0, 0.0 ) );
  float w = smoothstep( 0.56, 0.66, m + smoothstep( 34.0, 130.0, h ) * 0.34 );
  vec2 f = field( p );
  if ( f.y < 3.4 && h < 105.0 && n2( p * 0.05 + vec2( 40.0, 0.0 ) ) > 0.3 ) w = max( w, 0.85 );
  return w * ( 1.0 - smoothstep( 0.75, 1.0, slope ) ) * ( 1.0 - smoothstep( 200.0, 250.0, h ) );
}
/* one crown every few metres, each a dome of its own size and green */
vec2 crowns( vec2 p ) {
  float S = 6.2; vec2 q = p / S; ivec2 c = ivec2( floor( q ) ); float best = 0.0, tone = 0.5;
  for ( int a = -1; a <= 1; a ++ ) for ( int b = -1; b <= 1; b ++ ) {
    ivec2 i = c + ivec2( a, b ); float r1 = tv( i * 3 + 17 ), r2 = tv( i * 5 + 91 ), r3 = tv( i * 7 + 41 );
    float d = length( q - vec2( i ) - vec2( r1, r2 ) ) / ( 0.62 + r3 * 0.3 );
    float k = ( 1.0 - d * d ) * ( 0.65 + r3 * 0.5 );
    if ( k > best ) { best = k; tone = r1; } }
  return vec2( best, tone );
}`;

/** The mesh and its picture. */
export function range(renderer, sun, sky, keep) {
  const A = LOW ? 200 : 420;
  const Q = LOW ? 40 : 78;
  const pos = [];
  const uv = [];
  const idx = [];
  const G = R1 / R0;
  for (let j = 0; j <= Q; j++) {
    const r = R0 * G ** (j / Q);
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * PI * 2;
      const [x, z] = [MX + Math.sin(a) * r, MZ + Math.cos(a) * r];
      pos.push(x, outside(x, z), z);
      uv.push(i / A, j / Q);
    }
  }
  const W = A + 1;
  for (let j = 0; j < Q; j++)
    for (let i = 0; i < A; i++) {
      const p = j * W + i;
      idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
  keep(g);

  const t = new THREE.DataTexture(table, N, N, THREE.RedFormat, THREE.FloatType);
  t.needsUpdate = true;
  const [w, h] = LOW ? [2048, 512] : [4096, 1024];
  const rt = new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
    generateMipmaps: false,
    anisotropy: LOW ? 2 : 8,
  });
  keep(rt);
  const way = sun.position.clone().sub(sun.target.position).normalize();
  const lit = sun.color.clone().multiplyScalar(sun.intensity);
  const amb = sky.color.clone().multiplyScalar(sky.intensity).add(C('#b9cde4', 0.55));
  const bake = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uT: { value: t }, uSun: { value: way }, uLit: { value: lit }, uAmb: { value: amb } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uSun, uLit, uAmb;
${GLSL}
vec4 ground( vec2 p, float r ) { // height with the trees on it, how wooded, the bare height, which tree
  float h = outside( p, 8 ); float e = 9.0;
  float s = length( vec2( outside( p + vec2( e, 0.0 ), 5 ) - outside( p - vec2( e, 0.0 ), 5 ), outside( p + vec2( 0.0, e ), 5 ) - outside( p - vec2( 0.0, e ), 5 ) ) ) / ( 2.0 * e );
  float w = woods( p, h, s ); vec2 c = crowns( p );
  float in2 = step( 0.35, w );
  return vec4( h + in2 * c.x * 7.0, in2 * step( 0.02, c.x ), h, c.y );
}
void main() {
  float a = vUv.x * 6.2831853; float r = ${R0.toFixed(1)} * pow( ${G.toFixed(6)}, vUv.y );
  vec2 p = vec2( ${MX.toFixed(1)}, ${MZ.toFixed(1)} ) + vec2( sin( a ), cos( a ) ) * r;
  float e = max( 0.7, r * 0.0016 );
  vec4 g = ground( p, r );
  float hx = ground( p + vec2( e, 0.0 ), r ).x, hz = ground( p + vec2( 0.0, e ), r ).x;
  vec3 n = normalize( vec3( g.x - hx, e, g.x - hz ) );
  float slope = length( vec2( outside( p + vec2( 8.0, 0.0 ), 6 ) - outside( p - vec2( 8.0, 0.0 ), 6 ), outside( p + vec2( 0.0, 8.0 ), 6 ) - outside( p - vec2( 0.0, 8.0 ), 6 ) ) ) / 16.0;
  vec2 f = field( p );
  /* what grows there */
  vec3 green = vec3( 0.082, 0.125, 0.03 ), hay = vec3( 0.27, 0.215, 0.085 ), lush = vec3( 0.055, 0.112, 0.022 ), plough = vec3( 0.13, 0.088, 0.055 );
  vec3 c = f.x < 0.36 ? green : f.x < 0.58 ? lush : f.x < 0.8 ? hay : f.x < 0.9 ? plough : mix( green, hay, 0.45 );
  // (rows across a field, faint)
  c *= 0.93 + 0.1 * sin( ( p.x * cos( f.x * 6.0 ) + p.y * sin( f.x * 6.0 ) ) * 0.9 );
  c = mix( c, vec3( 0.105, 0.115, 0.04 ), smoothstep( 85.0, 135.0, g.z ) );
  c *= 0.78 + 0.44 * n2( p * 0.035 );
  float crag = clamp( smoothstep( 0.62, 0.95, slope ) + smoothstep( 215.0, 275.0, g.z + n2( p * 0.013 ) * 50.0 ), 0.0, 1.0 );
  vec3 rock = mix( vec3( 0.2, 0.19, 0.175 ), vec3( 0.31, 0.295, 0.27 ), n2( p * vec2( 0.03, 0.09 ) ) ) * ( 0.7 + 0.6 * n2( p * 0.11 ) );
  c = mix( c, rock, crag );
  float white = smoothstep( 318.0, 400.0, g.z + n2( p * 0.017 + 7.0 ) * 80.0 - slope * 78.0 );
  c = mix( c, vec3( 0.8, 0.84, 0.9 ), white );
  if ( g.y > 0.5 ) c = mix( vec3( 0.03, 0.058, 0.018 ), vec3( 0.075, 0.1, 0.027 ), g.w ) * ( 0.8 + 0.4 * n2( p * 0.02 ) );
  /* the sun, with the shadows hills and trees throw */
  float sh = 1.0;
  float y0 = g.x + 0.4;
  float t = 3.0;
  for ( int i = 0; i < ${LOW ? 14 : 26}; i ++ ) {
    vec2 q = p + uSun.xz * t; float y = y0 + uSun.y * t;
    float hh = t < 26.0 ? ground( q, r ).x : outside( q, 5 );
    sh = min( sh, clamp( ( y - hh ) / ( 0.6 + t * 0.035 ) + 0.5, 0.0, 1.0 ) );
    t *= ${LOW ? '1.5' : '1.26'};
  }
  float ao = clamp( 0.72 + ( g.z - ( outside( p + vec2( 40.0, 0.0 ), 5 ) + outside( p - vec2( 40.0, 0.0 ), 5 ) + outside( p + vec2( 0.0, 40.0 ), 5 ) + outside( p - vec2( 0.0, 40.0 ), 5 ) ) * 0.25 ) * 0.02, 0.4, 1.0 );
  if ( g.y > 0.5 ) ao *= 0.55 + 0.5 * clamp( ( g.x - g.z ) / 6.0, 0.0, 1.0 );
  vec3 o = c * ( uLit * max( 0.0, dot( n, uSun ) ) * sh + uAmb * ao * ( 0.62 + 0.38 * n.y ) );
  gl_FragColor = vec4( sqrt( clamp( o / 3.0, 0.0, 1.0 ) ), 1.0 );
}`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake);
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const cam = new THREE.Camera();
  const old = renderer.getRenderTarget();
  // in strips, so no one piece keeps the card busy for long
  const strips = LOW ? 8 : 16;
  rt.scissorTest = true;
  for (let i = 0; i < strips; i++) {
    rt.viewport.set(0, 0, w, h);
    rt.scissor.set((i * w) / strips, 0, w / strips, h);
    if (i === strips - 1) rt.texture.generateMipmaps = true;
    renderer.setRenderTarget(rt);
    renderer.render(stage, cam);
    renderer.getContext().flush();
  }
  renderer.setRenderTarget(old);
  bake.dispose();
  quad.geometry.dispose();
  t.dispose();

  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uPic: { value: rt.texture } },
    vertexShader: `varying vec2 vUv;
#include <fog_pars_vertex>
void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uPic;
#include <common>
#include <fog_pars_fragment>
void main() { vec3 c = texture2D( uPic, vUv ).rgb; gl_FragColor = vec4( c * c * 3.0, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`,
  });
  keep(m);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
