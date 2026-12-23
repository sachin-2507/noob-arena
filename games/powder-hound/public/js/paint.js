// Fine surfaces painted by the graphics card while the game loads: wind-packed snow, layered rock, cracked ice,
// puffs of powder and plain noise. All of them repeat without a seam.
import { HEAD } from './light.js';

const NOISE = /* glsl */ `
vec3 h3( vec2 p ) { uvec2 q = uvec2( ivec2( p ) ) * uvec2( 1597334673U, 3812015801U ); uint n = ( q.x ^ q.y ) * 1597334673U;
  uvec3 r = n * uvec3( 1597334673U, 3812015801U, 2798796415U ); return vec3( r >> 8U ) / 16777215.0; }
vec2 md( vec2 a, vec2 b ) { return a - b * floor( a / b ); }
/** Noise that repeats after per cells. */
float gn( vec2 p, vec2 per, float s ) { vec2 i = floor( p ), f = p - i; vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  float r[ 4 ]; for ( int k = 0; k < 4; k ++ ) { vec2 c = vec2( k & 1, k >> 1 ); float a = h3( md( i + c, per ) + s * 57.0 ).x * 6.2832; r[ k ] = dot( vec2( cos( a ), sin( a ) ), f - c ); }
  return mix( mix( r[ 0 ], r[ 1 ], u.x ), mix( r[ 2 ], r[ 3 ], u.x ), u.y ) * 1.5; }
float fb( vec2 p, vec2 per, int oct, float g, float s ) { float a = 1.0, t = 0.0, v = 0.0; for ( int i = 0; i < oct; i ++ ) { v += a * gn( p, per, s + float( i ) ); t += a; a *= g; p *= 2.0; per *= 2.0; } return v / t; }
/** Cells: distance to the nearest and second nearest point, and which one it is. */
vec3 cell( vec2 p, vec2 per, float s ) { vec2 i = floor( p ), f = p - i; vec3 r = vec3( 9.0, 9.0, 0.0 );
  for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec2 c = vec2( x, y ); vec3 h = h3( md( i + c, per ) + s * 31.0 ); float d = length( c + h.xy - f ); if ( d < r.x ) r = vec3( d, r.x, h.z ); else if ( d < r.y ) r.y = d; } return r; }
`;
const SHAPES = {
  // what the wind leaves: long scoured waves with sharp lips, soft lumps between them, grain on top
  snow: /* glsl */ `
vec4 make( vec2 p ) {
  vec2 w = vec2( fb( p * 4.0, vec2( 4.0 ), 3, 0.5, 1.0 ), fb( p * 4.0, vec2( 4.0 ), 3, 0.5, 9.0 ) );
  vec2 q = p + w * 0.045;
  float a = fb( q * vec2( 3.0, 11.0 ), vec2( 3.0, 11.0 ), 4, 0.5, 20.0 );
  float lip = 1.0 - abs( gn( q * vec2( 4.0, 13.0 ) + w * 0.6, vec2( 4.0, 13.0 ), 31.0 ) ); lip = pow( lip, 3.0 ) * smoothstep( -0.35, 0.3, gn( p * 5.0, vec2( 5.0 ), 40.0 ) );
  float lump = fb( p * 14.0, vec2( 14.0 ), 4, 0.55, 50.0 );
  float grain = fb( p * 96.0, vec2( 96.0 ), 3, 0.65, 60.0 );
  vec3 c = cell( p * 26.0, vec2( 26.0 ), 70.0 ); float clod = smoothstep( 0.34, 0.1, c.x ) * step( 0.8, c.z );
  float h = 0.5 + a * 0.2 + lip * 0.13 + lump * 0.12 + grain * 0.035 + clod * 0.045;
  return vec4( h, 0.0, h, 0.5 + 0.5 * fb( p * 40.0, vec2( 40.0 ), 3, 0.6, 80.0 ) );
}`,
  // stone: thin beds, split into blocks, chipped
  rock: /* glsl */ `
vec4 make( vec2 p ) {
  float w = fb( p * vec2( 3.0, 4.0 ), vec2( 3.0, 4.0 ), 4, 0.5, 3.0 );
  float y = p.y * 14.0 + w * 1.6;
  float i = floor( y ), f = y - i; float id = h3( vec2( mod( i, 14.0 ), 5.0 ) ).x;
  float bed = smoothstep( 0.0, 0.16, f ) * smoothstep( 1.0, 0.8, f );
  vec2 cp = vec2( p.x * 7.0 + id * 3.0, p.y * 9.0 ) + w * 0.5; vec3 c = cell( cp, vec2( 7.0, 9.0 ), 11.0 );
  float crack = smoothstep( 0.0, 0.09, c.y - c.x );
  float rough = fb( p * 16.0, vec2( 16.0 ), 6, 0.6, 22.0 );
  float chip = 1.0 - abs( fb( p * vec2( 11.0, 23.0 ), vec2( 11.0, 23.0 ), 4, 0.55, 33.0 ) ) * 2.0;
  float h = 0.42 + 0.16 * bed * ( 0.4 + id ) + 0.12 * crack + 0.2 * rough + 0.16 * chip * ( 0.4 + 0.6 * c.z );
  float tone = 0.4 + 0.5 * rough + 0.22 * ( id - 0.5 ) + 0.18 * ( c.z - 0.5 ) - 0.3 * ( 1.0 - bed ) - 0.28 * ( 1.0 - crack ) + 0.16 * chip;
  float rust = 0.5 + 0.55 * fb( p * vec2( 4.0, 7.0 ), vec2( 4.0, 7.0 ), 4, 0.6, 44.0 ) + 0.2 * ( id - 0.5 );
  return vec4( h, 0.0, tone, rust );
}`,
  // ice on a river: white cracks that run and fork, bubbles and old snow frozen in, scratches
  ice: /* glsl */ `
vec4 make( vec2 p ) {
  vec2 w = vec2( fb( p * 5.0, vec2( 5.0 ), 4, 0.5, 1.0 ), fb( p * 5.0, vec2( 5.0 ), 4, 0.5, 8.0 ) );
  vec3 a = cell( p * 3.0 + w * 0.5, vec2( 3.0 ), 2.0 ), b = cell( p * 8.0 + w * 0.6, vec2( 8.0 ), 4.0 ), c = cell( p * 19.0 + w, vec2( 19.0 ), 6.0 );
  float big = exp( - pow( ( a.y - a.x ) / 0.022, 2.0 ) ) + 0.35 * exp( - pow( ( a.y - a.x ) / 0.075, 2.0 ) );
  float mid = exp( - pow( ( b.y - b.x ) / 0.03, 2.0 ) ) * smoothstep( 0.0, 0.35, gn( p * 4.0, vec2( 4.0 ), 12.0 ) + 0.05 );
  float fine = exp( - pow( ( c.y - c.x ) / 0.05, 2.0 ) ) * smoothstep( 0.1, 0.5, gn( p * 6.0, vec2( 6.0 ), 15.0 ) );
  float vein = clamp( big + mid * 0.7 + fine * 0.4, 0.0, 1.0 );
  float fog = 0.5 + 0.6 * fb( p * 5.0 + w, vec2( 5.0 ), 5, 0.6, 20.0 );
  vec3 bub = cell( p * 44.0, vec2( 44.0 ), 25.0 ); fog += smoothstep( 0.2, 0.08, bub.x ) * step( 0.82, bub.z ) * 0.4;
  float scr = pow( 1.0 - abs( gn( ( p + w * 0.02 ) * vec2( 60.0, 7.0 ), vec2( 60.0, 7.0 ), 30.0 ) ), 14.0 );
  float h = 0.5 + 0.12 * fb( p * 9.0, vec2( 9.0 ), 4, 0.5, 33.0 ) - vein * 0.05 - scr * 0.03;
  return vec4( h, vein, fog, scr );
}`,
};

export function makePainter(renderer) {
  const cam = new THREE.Camera();
  const scene = new THREE.Scene();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const quad = new THREE.Mesh(tri);
  quad.frustumCulled = false;
  scene.add(quad);
  /** Runs a fragment shader over a whole target. */
  const run = (target, frag, uniforms = {}, o = {}) => {
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: `${HEAD}in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,
      fragmentShader: `${HEAD}in vec2 vUv; out vec4 outC;\n${frag}`,
      uniforms,
      depthTest: false,
      depthWrite: false,
      ...o,
    });
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    m.dispose();
  };
  const target = (w, h, o = {}) => {
    const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, ...o });
    return t;
  };
  const tiles = (size) =>
    target(size, size, {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    });
  /** A surface: heights first, then their slopes. Red and green: the slope; blue and alpha: what the shape says. */
  const surface = (name, size, k) => {
    const h = target(size, size, {
      type: THREE.HalfFloatType,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    run(h, `${NOISE}${SHAPES[name]}\nvoid main() { outC = make( vUv ); }`);
    const out = tiles(size);
    run(
      out,
      `uniform sampler2D t; uniform float k;
void main() { ivec2 s = textureSize( t, 0 ), p = ivec2( gl_FragCoord.xy );
  #define H( x, y ) texelFetch( t, ( p + ivec2( x, y ) + s ) % s, 0 ).r
  float dx = ( H( 1, 0 ) - H( -1, 0 ) ) * 0.5 + ( H( 1, 1 ) - H( -1, 1 ) + H( 1, -1 ) - H( -1, -1 ) ) * 0.25;
  float dy = ( H( 0, 1 ) - H( 0, -1 ) ) * 0.5 + ( H( 1, 1 ) - H( 1, -1 ) + H( -1, 1 ) - H( -1, -1 ) ) * 0.25;
  vec4 c = texelFetch( t, p, 0 ); vec2 g = vec2( dx, dy ) * k; g /= sqrt( 1.0 + dot( g, g ) );
  outC = ${name === 'ice' ? 'vec4( length( g ) + c.a * 0.5, c.g, c.b, c.a )' : 'vec4( g * 0.5 + 0.5, c.b, c.a )'}; }`,
      { t: { value: h.texture }, k: { value: k * (size / 1024) } },
    );
    h.dispose();
    return out.texture;
  };
  /** Draws a shape with a list of [material, before] into a target, from nothing if `clear`. */
  const draw = (t, geometry, passes, clear = false) => {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(t);
    if (clear) {
      renderer.setClearColor(0, 0);
      renderer.clear();
    }
    quad.geometry = geometry;
    for (const [m, before] of passes) {
      if (before) before();
      quad.material = m;
      renderer.render(scene, cam);
    }
    quad.geometry = tri;
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
  };
  return {
    run,
    draw,
    target,
    tiles,
    surface,
    noise(size = 256) {
      const t = tiles(size);
      run(
        t,
        `${NOISE}
void main() { vec2 p = vUv; outC = vec4( h3( floor( gl_FragCoord.xy ) ).x, h3( floor( gl_FragCoord.xy ) + 77.0 ).y,
  0.5 + 0.6 * fb( p * 5.0, vec2( 5.0 ), 5, 0.55, 3.0 ), 0.5 + 0.6 * fb( p * 9.0, vec2( 9.0 ), 5, 0.55, 13.0 ) ); }`,
      );
      return t.texture;
    },
    /** Puffs of powder, 4 x 4 of them: how thick, and which way each bit faces. */
    puffs(size = 1024) {
      const t = target(size, size, {
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
      });
      run(
        t,
        `${NOISE}
float puff( vec2 p, float id ) { vec2 s = vec2( id * 13.0, id * 7.0 ); vec2 w = vec2( fb( p * 2.2 + s, vec2( 512.0 ), 4, 0.55, id ), fb( p * 2.2 + s + 40.0, vec2( 512.0 ), 4, 0.55, id ) );
  float r = length( p * vec2( 1.0, 1.08 ) + w * 0.42 ); float b = 1.0 - smoothstep( 0.05, 0.86, r );
  float f = fb( p * 3.6 + s + w * 1.6, vec2( 512.0 ), 6, 0.6, id + 20.0 ); return max( 0.0, b * ( 0.72 + 1.15 * f ) - 0.07 ) * smoothstep( 1.0, 0.8, length( p ) ); }
void main() { vec2 g = vUv * 4.0; vec2 i = floor( g ); vec2 p = ( g - i ) * 2.0 - 1.0; float id = i.x + i.y * 4.0 + 1.0;
  float d = puff( p, id ); vec2 e = vec2( 0.045, 0.0 );
  vec2 n = vec2( puff( p - e.xy, id ) - puff( p + e.xy, id ), puff( p - e.yx, id ) - puff( p + e.yx, id ) ) * 3.2 + p * 0.55;
  outC = vec4( sqrt( clamp( d, 0.0, 1.0 ) ), clamp( n * 0.5 + 0.5, 0.0, 1.0 ), fb( p * 5.0 + id * 9.0, vec2( 512.0 ), 5, 0.6, id ) * 0.6 + 0.5 ); }`,
      );
      return t.texture;
    },
  };
}
