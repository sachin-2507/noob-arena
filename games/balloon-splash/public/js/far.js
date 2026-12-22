/* The country beyond the map: the lake runs on to a far shore, and round it all go fields, woods, crags and snow.
   Its shape is worked out here for the few points of the mesh; its light, its shadows and every distant tree are
   worked out once on the graphics card and kept as a picture. */

const FAR = (() => {
  const { LOW, C } = REAL;
  const PI = Math.PI;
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
    return lerp(lerp(tv(i, j), tv(i + 1, j), u), lerp(tv(i, j + 1), tv(i + 1, j + 1), u), v);
  };
  const [R0, R1] = [168, 1800]; // the ring is square, like the map it goes round
  /** Metres inland from the lake, anywhere. */
  function shore(x, z) {
    if (x < QUAY && z < QUAY) return 999;
    const bay = (t, k) => (n2(t * 0.0052 + k, k) - 0.42) * 150 * sstep(180, 520, Math.abs(t));
    const near = Math.max(beachX(z) + bay(z, 3) - x, beachZ(x) + bay(x, 8) - z);
    const r = Math.hypot(x, z);
    return Math.max(near, r - 880 - 260 * n2(x * 0.0024 + 4, z * 0.0024));
  }
  function outside(x, z) {
    const r = Math.hypot(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) < 180) return terrainH(x, z);
    const s = shore(x, z);
    if (s < 0) return WATER_Y - 3 * (1 - Math.exp(s / 11));
    let ridge = 0;
    let a = 0.55;
    let f = 1 / 520;
    let w = 1;
    for (let o = 0; o < 6; o++) {
      const k = 1 - Math.abs(n2(x * f + o * 17.3, z * f - o * 9.1) * 2 - 1);
      ridge += k * k * a * w;
      w = clamp(k * k * 1.6, 0, 1);
      a *= 0.48;
      f *= 2.07;
    }
    const up = sstep(520, 1350, r);
    const e = Math.max(Math.abs(x), Math.abs(z)) - (EDGE + 2);
    const by = hills(x, z) + 14 * (1 - Math.exp(-(e * e * 0.006 + e * 0.22) / 14));
    const h = lerp(by, 26 + ridge * lerp(46, 520, up) + up * 20, sstep(230, 640, r));
    return lerp(WATER_Y + 1.35 * (1 - Math.exp(-s / 8)), h, sstep(6, 26 + 130 * sstep(200, 700, r), s));
  }
  function woods(x, z, h, slope) {
    const m = n2(x * 0.0075 + 5, z * 0.0075);
    const w = sstep(0.5, 0.6, m + sstep(24, 110, h) * 0.34);
    return w * (1 - sstep(0.8, 1.05, slope)) * (1 - sstep(235, 300, h)) * sstep(8, 20, shore(x, z));
  }

  const GLSL = `
uniform highp sampler2D uT;
float tv( ivec2 i ) { return texelFetch( uT, i & 255, 0 ).r; }
float n2( vec2 p ) { ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( tv( i ), tv( i + ivec2( 1, 0 ) ), f.x ), mix( tv( i + ivec2( 0, 1 ) ), tv( i + ivec2( 1, 1 ) ), f.x ), f.y ); }
float hills( vec2 p ) {
  float h = 1.9 * sin( p.x * 0.029 + 0.5 ) * cos( p.y * 0.025 ) + 0.9 * sin( p.x * 0.071 + 1.3 ) * sin( p.y * 0.066 + 0.4 ) + 0.25 * sin( p.x * 0.19 + p.y * 0.15 ) + 0.9;
  return h < 0.4 ? -0.3 + 0.7 * exp( ( h - 0.4 ) / 0.7 ) : h; }
float bay( float t, float k ) { return ( n2( vec2( t * 0.0052 + k, k ) ) - 0.42 ) * 150.0 * smoothstep( 180.0, 520.0, abs( t ) ); }
float shore( vec2 p ) {
  if ( p.x < ${QUAY}.0 && p.y < ${QUAY}.0 ) return 999.0;
  float bx = 12.0 + 3.0 * sin( p.y * 0.07 + 1.0 ) + 1.5 * sin( p.y * 0.19 ), bz = 12.0 + 3.0 * sin( p.x * 0.06 + 2.0 ) + 1.4 * sin( p.x * 0.17 + 0.5 );
  float d = max( bx + bay( p.y, 3.0 ) - p.x, bz + bay( p.x, 8.0 ) - p.y );
  return max( d, length( p ) - 880.0 - 260.0 * n2( p * 0.0024 + 4.0 * vec2( 1.0, 0.0 ) + vec2( 0.0, 4.0 ) ) ); }
float outside( vec2 p, int oct ) {
  float s = shore( p ); if ( s < 0.0 ) return -0.8 - 3.0 * ( 1.0 - exp( s / 11.0 ) );
  float r = length( p ), ridge = 0.0, a = 0.55, f = 1.0 / 520.0, w = 1.0;
  for ( int o = 0; o < oct; o ++ ) { float k = 1.0 - abs( n2( p * f + vec2( float( o ) * 17.3, - float( o ) * 9.1 ) ) * 2.0 - 1.0 );
    ridge += k * k * a * w; w = clamp( k * k * 1.6, 0.0, 1.0 ); a *= 0.48; f *= 2.07; }
  float up = smoothstep( 520.0, 1350.0, r ), e = max( abs( p.x ), abs( p.y ) ) - ${EDGE + 2}.0;
  float by = hills( p ) + 14.0 * ( 1.0 - exp( - ( e * e * 0.006 + e * 0.22 ) / 14.0 ) );
  float h = mix( by, 26.0 + ridge * mix( 46.0, 520.0, up ) + up * 20.0, smoothstep( 230.0, 640.0, r ) );
  return mix( -0.8 + 1.35 * ( 1.0 - exp( - s / 8.0 ) ), h, smoothstep( 6.0, 26.0 + 130.0 * smoothstep( 200.0, 700.0, r ), s ) );
}
vec2 field( vec2 p ) {
  vec2 a = p + vec2( n2( p * 0.006 + vec2( 3.1, 0.0 ) ), n2( p * 0.006 + vec2( 0.0, 11.7 ) ) ) * 60.0;
  float u = ( a.x * 0.906 - a.y * 0.423 ) / 118.0; float i = floor( u );
  float v = ( a.x * 0.423 + a.y * 0.906 ) / 82.0 + i * 0.37; float j = floor( v );
  return vec2( tv( ivec2( int( i ) * 7 + 13, int( j ) * 11 + 5 ) ), min( min( u - i, i + 1.0 - u ) * 118.0, min( v - j, j + 1.0 - v ) * 82.0 ) );
}
float woods( vec2 p, float h, float slope ) {
  float m = n2( p * 0.0075 + vec2( 5.0, 0.0 ) );
  float w = smoothstep( 0.5, 0.6, m + smoothstep( 24.0, 110.0, h ) * 0.34 );
  vec2 f = field( p );
  if ( f.y < 3.4 && h < 105.0 && n2( p * 0.05 + vec2( 40.0, 0.0 ) ) > 0.3 ) w = max( w, 0.85 );
  return w * ( 1.0 - smoothstep( 0.8, 1.05, slope ) ) * ( 1.0 - smoothstep( 235.0, 300.0, h ) ) * smoothstep( 8.0, 20.0, shore( p ) );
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

  /** How far out along direction a the square ring begins. */
  const rim = (a) => R0 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
  /** The mesh and its picture. */
  function range() {
    const A = LOW ? 208 : 480;
    const Q = LOW ? 40 : 84;
    const pos = [];
    const uv = [];
    const idx = [];
    const G = R1 / R0;
    for (let j = 0; j <= Q; j++)
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * PI * 2;
        const r = rim(a) * G ** (j / Q);
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
        // (its first row lies just under the edge of the land drawn in detail)
        pos.push(x, outside(x, z) - (j ? 0 : 0.7), z);
        uv.push(i / A, j / Q);
      }
    const W1 = A + 1;
    for (let j = 0; j < Q; j++)
      for (let i = 0; i < A; i++) {
        const p = j * W1 + i;
        idx.push(p, p + W1, p + 1, p + 1, p + W1, p + W1 + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));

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
    const lit = sun.color.clone().multiplyScalar(sun.intensity * 1.12);
    const amb = skyLight.color.clone().multiplyScalar(skyLight.intensity).add(C('#b9cde4', 0.55));
    const bake = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uT: { value: t }, uSun: { value: sunDir }, uLit: { value: lit }, uAmb: { value: amb } },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 vUv; uniform vec3 uSun, uLit, uAmb;
${GLSL}
vec4 ground( vec2 p ) { // height with the trees on it, how wooded, the bare height, which tree
  float h = outside( p, 8 ); float e = 9.0;
  float s = length( vec2( outside( p + vec2( e, 0.0 ), 5 ) - outside( p - vec2( e, 0.0 ), 5 ), outside( p + vec2( 0.0, e ), 5 ) - outside( p - vec2( 0.0, e ), 5 ) ) ) / ( 2.0 * e );
  float w = woods( p, h, s ); vec2 c = crowns( p );
  float in2 = step( 0.35, w );
  return vec4( h + in2 * c.x * 7.0, in2 * step( 0.02, c.x ), h, c.y );
}
void main() {
  float a = vUv.x * 6.2831853; vec2 way = vec2( sin( a ), cos( a ) );
  float r = ${R0.toFixed(1)} / max( abs( way.x ), abs( way.y ) ) * pow( ${G.toFixed(6)}, vUv.y );
  vec2 p = way * r;
  float e = max( 0.7, r * 0.0016 );
  vec4 g = ground( p );
  float hx = ground( p + vec2( e, 0.0 ) ).x, hz = ground( p + vec2( 0.0, e ) ).x;
  vec3 n = normalize( vec3( g.x - hx, e, g.x - hz ) );
  float slope = length( vec2( outside( p + vec2( 8.0, 0.0 ), 6 ) - outside( p - vec2( 8.0, 0.0 ), 6 ), outside( p + vec2( 0.0, 8.0 ), 6 ) - outside( p - vec2( 0.0, 8.0 ), 6 ) ) ) / 16.0;
  vec2 f = field( p );
  /* what grows there */
  vec3 green = vec3( 0.082, 0.125, 0.03 ), hay = vec3( 0.27, 0.215, 0.085 ), lush = vec3( 0.055, 0.112, 0.022 ), plough = vec3( 0.13, 0.088, 0.055 );
  vec3 c = f.x < 0.42 ? green : f.x < 0.68 ? lush : f.x < 0.84 ? hay : f.x < 0.9 ? plough : mix( green, hay, 0.45 );
  c = mix( green, c, smoothstep( 200.0, 300.0, r ) );
  // (rows across a field, faint)
  c *= 0.93 + 0.1 * sin( ( p.x * cos( f.x * 6.0 ) + p.y * sin( f.x * 6.0 ) ) * 0.9 );
  c = mix( c, vec3( 0.105, 0.115, 0.04 ), smoothstep( 85.0, 135.0, g.z ) );
  c *= 0.78 + 0.44 * n2( p * 0.035 );
  c = mix( c, vec3( 0.33, 0.28, 0.2 ), smoothstep( 12.0, 3.0, shore( p ) + 5.0 * n2( p * 0.08 ) ) );
  float crag = clamp( smoothstep( 0.62, 0.95, slope ) + smoothstep( 255.0, 325.0, g.z + n2( p * 0.013 ) * 50.0 ), 0.0, 1.0 );
  vec3 rock = mix( vec3( 0.115, 0.112, 0.108 ), vec3( 0.19, 0.182, 0.168 ), n2( p * vec2( 0.03, 0.09 ) ) ) * ( 0.7 + 0.6 * n2( p * 0.11 ) );
  c = mix( c, rock, crag );
  float white = smoothstep( 372.0, 455.0, g.z + n2( p * 0.017 + 7.0 ) * 80.0 - slope * 78.0 );
  c = mix( c, vec3( 0.8, 0.84, 0.9 ), white );
  if ( g.y > 0.5 ) c = mix( vec3( 0.03, 0.058, 0.018 ), vec3( 0.075, 0.1, 0.027 ), g.w ) * ( 0.8 + 0.4 * n2( p * 0.02 ) );
  /* the sun, with the shadows hills and trees throw */
  float sh = 1.0;
  float y0 = g.x + 0.4;
  float t = 3.0;
  for ( int i = 0; i < ${LOW ? 14 : 26}; i ++ ) {
    vec2 q = p + uSun.xz * t; float y = y0 + uSun.y * t;
    float hh = t < 26.0 ? ground( q ).x : outside( q, 5 );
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
    const board = new THREE.Scene();
    board.add(quad);
    const cam = new THREE.Camera();
    // in strips, so no one piece keeps the card busy for long
    const strips = LOW ? 8 : 16;
    rt.scissorTest = true;
    for (let i = 0; i < strips; i++) {
      rt.viewport.set(0, 0, w, h);
      rt.scissor.set((i * w) / strips, 0, w / strips, h);
      if (i === strips - 1) rt.texture.generateMipmaps = true;
      renderer.setRenderTarget(rt);
      renderer.render(board, cam);
      renderer.getContext().flush();
    }
    renderer.setRenderTarget(null);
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
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    return mesh;
  }
  return { range, outside, woods, shore };
})();
