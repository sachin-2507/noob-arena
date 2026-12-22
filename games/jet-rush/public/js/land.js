// The country a track runs through: hills, valleys, rivers, cliffs, the sea and the mountains behind them.
// Its shape is one piece of GLSL per theme, worked out on the graphics card: once as heights (read back, so
// the ground mesh, trees and houses stand on the same ground) and once as pictures of what covers it. Near the
// track the ground is a mesh with real surfaces up close; round it goes a ring that is one picture, with its
// own light, shadows and every distant tree baked in.
import { HW, HOVER } from './data.js';
import { AIR, NO_FIELD, haze } from './air.js';
/* global REAL */

export const WALL_O = HW + 6.2; // lateral position of the barrier walls (m)
export const TUBE = 21; // half the width of the way that is kept clear for a tunnel
const PI = Math.PI;
const N = 256;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const FAR_R = 4200; // how far the country goes on
export const BANK = 45; // metres of ramp, next to the full height, that already stand on piers

/* ---------- the shape of the country, per theme ---------- */
const NOISE = /* glsl */ `
uniform highp sampler2D uT, uF, uE; uniform vec4 uBox; // middle x and z, 1 / size, half
float tv( ivec2 i ) { return texelFetch( uT, i & 255, 0 ).r; }
float n2( vec2 p ) { ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ); f = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  return mix( mix( tv( i ), tv( i + ivec2( 1, 0 ) ), f.x ), mix( tv( i + ivec2( 0, 1 ) ), tv( i + ivec2( 1, 1 ) ), f.x ), f.y ); }
float fb( vec2 p, int o ) { float s = 0.0, a = 0.5; for ( int k = 0; k < o; k ++ ) { s += a * n2( p ); p = mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 2.03 + 17.1; a *= 0.5; } return s; }
float ridge( vec2 p, int o ) { float s = 0.0, a = 0.55, w = 1.0;
  for ( int k = 0; k < o; k ++ ) { float q = 1.0 - abs( n2( p ) * 2.0 - 1.0 ); s += q * q * a * w; w = clamp( q * q * 1.6, 0.0, 1.0 ); a *= 0.48; p = mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 2.07 + 9.1; }
  return s; }
vec4 fieldAt( vec2 p ) { return textureLod( uF, clamp( ( p - uBox.xy ) * uBox.z + 0.5, 0.002, 0.998 ), 0.0 ); }
`;
const STEPS = /* glsl */ `
// flat ledges and cliffs, as layered rock wears
float steps( float h, float d ) { float q = h / d, k = floor( q ), f = q - k; return ( k + mix( f * 0.22, 1.0, smoothstep( 0.42, 0.86, f ) ) ) * d; }`;
const WILD = {
  valley: `
const float WATER = -4.4;
float wild( vec2 p, vec4 f, float r, int o ) {
  float roll = ( fb( p / 330.0 + 3.0, 3 ) - 0.40 ) * 74.0 * smoothstep( 24.0, 300.0, f.r ) + ( n2( p / 85.0 ) - 0.45 ) * 7.0 * smoothstep( 20.0, 110.0, f.r );
  float mt = ridge( p / 1150.0 + 2.7, o );
  return max( roll, -1.2 ) + smoothstep( 780.0, 1250.0, r ) * mt * 150.0 + smoothstep( 1150.0, 2500.0, r ) * ( mt * 820.0 - 60.0 );
}
float river( float R, vec2 p ) { return -7.4 + 3.4 * smoothstep( 4.0, 25.0, R ) + max( 0.0, R - 23.0 ) * 0.17 + ( n2( p / 26.0 ) - 0.5 ) * 1.4 * smoothstep( 24.0, 40.0, R ); }`,
  city: `
const float WATER = -30.0;
float wild( vec2 p, vec4 f, float r, int o ) {
  return smoothstep( 1500.0, 2600.0, r ) * ridge( p / 1300.0, o ) * 330.0;
}
float river( float R, vec2 p ) { return 0.0; }`,
  snow: `
const float WATER = -4.0;
float wild( vec2 p, vec4 f, float r, int o ) {
  float roll = ( fb( p / 260.0 + 5.0, 4 ) - 0.38 ) * 96.0 * smoothstep( 22.0, 260.0, f.r ) + ( n2( p / 40.0 ) - 0.4 ) * 3.5 * smoothstep( 20.0, 60.0, f.r );
  float mt = ridge( p / 1000.0 + 4.1, o );
  return max( roll, -1.0 ) + smoothstep( 620.0, 1150.0, r ) * mt * 230.0 + smoothstep( 950.0, 2100.0, r ) * ( mt * 1050.0 - 60.0 );
}
float river( float R, vec2 p ) { return -6.4 + 2.8 * smoothstep( 10.0, 44.0, R ) + max( 0.0, R - 44.0 ) * 0.2; }`,
  canyon: `
const float WATER = -33.0;
${STEPS}
float wild( vec2 p, vec4 f, float r, int o ) {
  float w = fb( p / 60.0 + 1.7, 3 ) - 0.45;
  float m = fb( p / 430.0 + 9.3, 4 ) + w * 0.09;
  float up = smoothstep( 0.475, 0.55, m ) * ( 34.0 + 92.0 * n2( p / 620.0 + 3.0 ) ) * smoothstep( 40.0, 120.0, f.r );
  float mm = fb( p / 900.0 + 2.2, o ) + w * 0.05;
  // far off: table mountains, a sheer wall on a slope of rubble
  float far = smoothstep( 820.0, 1300.0, r ) * ( smoothstep( 0.36, 0.5, mm ) * 0.34 + smoothstep( 0.492, 0.512, mm ) * 0.66 ) * ( 190.0 + 210.0 * n2( p / 1500.0 ) );
  float h = up;
  // broken rock heaped at the foot of the cliffs
  float foot = smoothstep( 0.40, 0.49, m ) * 14.0 * smoothstep( 40.0, 120.0, f.r );
  h = steps( h + w * 7.0 * step( 1.0, h ), r > 760.0 ? 74.0 : 27.0 );
  float dune = fb( p / 120.0, 3 ) * 9.0 * smoothstep( 20.0, 150.0, f.r );
  return max( max( h, foot ), far + w * 16.0 * step( 20.0, far ) ) + dune;
}
float river( float R, vec2 p ) { float w = fb( p / 34.0 + 4.0, 3 ) - 0.45; float q = max( 0.0, R - 17.0 + w * 26.0 );
  return -35.5 + 1.5 * smoothstep( 2.0, 14.0, R ) + steps( q * 1.05, 9.5 ); }`,
  coast: `
const float WATER = -0.9;
// metres inland from the sea
float inland( vec2 p, vec4 f ) { return 40.0 + 210.0 * smoothstep( 0.42, 0.78, n2( p / 330.0 + 7.3 ) ) + 22.0 * ( n2( p / 70.0 ) - 0.5 ) - f.r; }
float wild( vec2 p, vec4 f, float r, int o ) {
  float s = inland( p, f );
  float hill = smoothstep( 25.0, 150.0, s ) * smoothstep( 24.0, 110.0, f.r ) * ( 6.0 + 86.0 * smoothstep( 0.42, 0.75, fb( p / 240.0 + 1.0, 4 ) ) );
  float land = s > 0.0 ? 1.55 * ( 1.0 - exp( - s / 13.0 ) ) + hill : 0.0;
  float isle = smoothstep( 1000.0, 1350.0, r ) * ( fb( p / 620.0 + 12.0, 5 ) - 0.545 );
  float sea = -9.0 + 9.0 * exp( min( s, 0.0 ) / 36.0 );
  float far = isle > 0.0 ? min( 1.0, isle * 60.0 ) * 1.5 + ridge( p / 420.0, o ) * 190.0 * smoothstep( 0.0, 0.12, isle ) : max( -9.0, isle * 400.0 );
  sea = max( sea, smoothstep( 1000.0, 1350.0, r ) > 0.0 ? far : -9.0 );
  return s > 0.0 ? land : sea;
}
float river( float R, vec2 p ) { return -6.5 + 5.6 * smoothstep( 8.0, 46.0, R ) + max( 0.0, R - 46.0 ) * 0.045; }`,
};
const GROUND = /* glsl */ `
float ground( vec2 p, int o ) {
  vec4 f = fieldAt( p ); vec3 e = textureLod( uE, clamp( ( p - uBox.xy ) * uBox.z + 0.5, 0.002, 0.998 ), 0.0 ).rgb;
  float r = length( p - uBox.xy );
  float n = wild( p, f, r, o );
  // level by the road, then up or down to the country in a bank; a rock cutting on the way into a tunnel
  float inside = step( 0.0, f.b );
  float h = mix( e.r - 0.14, n, max( inside, smoothstep( 20.5 + 42.0 * e.b, 66.5 + 42.0 * e.b, f.r ) ) );
  float hill = smoothstep( -85.0, -4.0, f.b ) * ( 1.0 - smoothstep( 26.0, 175.0, f.r ) );
  float peak = 16.4 + HILL * smoothstep( 7.0, 60.0, f.b ) * ( 0.65 + 0.7 * n2( p / 52.0 ) ) + 2.0 * n2( p / 11.0 ) * smoothstep( 6.0, 16.0, f.b );
  float side = max( inside, smoothstep( 21.0, 46.0, f.r ) );
  h += hill * side * max( 0.0, peak - max( 0.0, h ) * 0.5 );
  #ifdef RIVER
  h = min( h, mix( 900.0, river( f.a, p ), max( e.g, smoothstep( 24.0, 40.0, f.r ) ) ) );
  #endif
  return h;
}
`;
/* what grows or lies there. a: the albedo; w: rock, second ground, wood, wet */
const COVER = {
  valley: `
vec2 plot( vec2 p ) {
  vec2 a = p + vec2( n2( p * 0.006 + vec2( 3.1, 0.0 ) ), n2( p * 0.006 + vec2( 0.0, 11.7 ) ) ) * 60.0;
  float u = ( a.x * 0.906 - a.y * 0.423 ) / 128.0, i = floor( u ), v = ( a.x * 0.423 + a.y * 0.906 ) / 92.0 + i * 0.37, j = floor( v );
  return vec2( tv( ivec2( int( i ) * 7 + 13, int( j ) * 11 + 5 ) ), min( min( u - i, i + 1.0 - u ) * 128.0, min( v - j, j + 1.0 - v ) * 92.0 ) );
}
float woods( vec2 p, float h, float s, vec4 f ) {
  float w = smoothstep( 0.52, 0.6, n2( p * 0.0078 + vec2( 5.0, 0.0 ) ) + smoothstep( 14.0, 90.0, h ) * 0.33 );
  vec2 q = plot( p );
  if ( q.y < 3.6 && h < 110.0 && n2( p * 0.05 + vec2( 40.0, 0.0 ) ) > 0.36 ) w = max( w, 0.8 );
  return w * ( 1.0 - smoothstep( 0.8, 1.05, s ) ) * ( 1.0 - smoothstep( 300.0, 380.0, h ) );
}
vec3 cover( vec2 p, float h, float s, vec4 f, out vec4 w ) {
  vec2 q = plot( p ); float r = length( p - uBox.xy );
  vec3 green = vec3( 0.105, 0.15, 0.036 ), hay = vec3( 0.36, 0.265, 0.095 ), lush = vec3( 0.068, 0.128, 0.026 ), plough = vec3( 0.155, 0.1, 0.06 );
  vec3 c = q.x < 0.34 ? green : q.x < 0.56 ? lush : q.x < 0.8 ? hay : q.x < 0.89 ? plough : mix( green, hay, 0.5 );
  float field = smoothstep( 30.0, 46.0, f.r ) * ( 1.0 - smoothstep( 0.35, 0.6, s ) );
  c = mix( green, c, field );
  c *= 1.0 - 0.16 * field * smoothstep( 0.2, 0.9, sin( ( p.x * cos( q.x * 6.0 ) + p.y * sin( q.x * 6.0 ) ) * 0.95 ) );
  c = mix( c, green * 1.15, smoothstep( 4.0, 1.5, q.y ) * field );
  c = mix( c, vec3( 0.135, 0.14, 0.05 ), smoothstep( 120.0, 210.0, h ) );
  c *= 0.74 + 0.52 * n2( p * 0.035 );
  w.g = field * ( step( 0.8, q.x ) * step( q.x, 0.89 ) );
  float bank = smoothstep( WATER + 1.5, WATER + 0.2, h ); c = mix( c, vec3( 0.3, 0.255, 0.18 ), bank ); w.g = max( w.g, bank );
  float crag = clamp( smoothstep( 0.62, 0.95, s + ( n2( p * 0.07 ) - 0.5 ) * 0.3 ) + smoothstep( 330.0, 430.0, h + n2( p * 0.013 ) * 60.0 ), 0.0, 1.0 );
  w.r = crag;
  c = mix( c, mix( vec3( 0.15, 0.14, 0.125 ), vec3( 0.26, 0.24, 0.21 ), n2( p * vec2( 0.03, 0.09 ) ) ) * ( 0.7 + 0.6 * n2( p * 0.11 ) ), crag );
  c = mix( c, vec3( 0.8, 0.82, 0.86 ), smoothstep( 470.0, 590.0, h + n2( p * 0.017 + 7.0 ) * 110.0 - s * 90.0 ) );
  return c;
}
const vec3 LEAF0 = vec3( 0.034, 0.062, 0.018 ), LEAF1 = vec3( 0.115, 0.125, 0.032 );`,
  city: `
float woods( vec2 p, float h, float s, vec4 f ) { return smoothstep( 30.0, 60.0, h ) * step( 0.4, n2( p * 0.01 ) ) * 0.8; }
vec3 cover( vec2 p, float h, float s, vec4 f, out vec4 w ) {
  // blocks and streets, seen from afar as a carpet of lights (land.js adds their glow)
  vec3 c = vec3( 0.045, 0.046, 0.05 ) * ( 0.7 + 0.6 * n2( p * 0.05 ) );
  w = vec4( 0.0 ); c = mix( c, vec3( 0.03, 0.034, 0.03 ), smoothstep( 6.0, 30.0, h ) );
  return c;
}
const vec3 LEAF0 = vec3( 0.016, 0.022, 0.016 ), LEAF1 = vec3( 0.03, 0.036, 0.022 );`,
  snow: `
float woods( vec2 p, float h, float s, vec4 f ) {
  float w = smoothstep( 0.42, 0.56, n2( p * 0.0085 + vec2( 2.0, 0.0 ) ) + smoothstep( 8.0, 60.0, h ) * 0.3 );
  return w * ( 1.0 - smoothstep( 0.85, 1.1, s ) ) * ( 1.0 - smoothstep( 260.0, 340.0, h + 50.0 * n2( p * 0.01 ) ) );
}
vec3 cover( vec2 p, float h, float s, vec4 f, out vec4 w ) {
  vec3 c = vec3( 0.70, 0.745, 0.81 ) * ( 0.88 + 0.16 * n2( p * 0.05 ) );
  float crag = smoothstep( 0.72, 0.98, s + ( n2( p * 0.05 ) - 0.5 ) * 0.5 );
  // snow lies along the ledges of a face
  crag *= 0.55 + 0.45 * smoothstep( 0.35, 0.6, fract( h * 0.055 + n2( p * 0.02 ) * 1.4 ) );
  w = vec4( crag, 0.0, 0.0, 0.0 );
  vec3 rock = mix( vec3( 0.105, 0.108, 0.118 ), vec3( 0.2, 0.195, 0.19 ), n2( p * vec2( 0.03, 0.09 ) ) ) * ( 0.7 + 0.6 * n2( p * 0.11 ) );
  return mix( c, rock, crag );
}
const vec3 LEAF0 = vec3( 0.04, 0.062, 0.05 ), LEAF1 = vec3( 0.3, 0.33, 0.36 );`,
  canyon: `
float woods( vec2 p, float h, float s, vec4 f ) { return ( 1.0 - smoothstep( 0.3, 0.6, s ) ) * ( 1.0 - smoothstep( 16.0, 30.0, h ) ) * step( -2.0, h ) * ( 0.35 + 0.65 * n2( p * 0.02 ) ); }
vec3 cover( vec2 p, float h, float s, vec4 f, out vec4 w ) {
  vec3 sand = mix( vec3( 0.34, 0.145, 0.062 ), vec3( 0.42, 0.215, 0.108 ), n2( p * 0.013 ) ) * ( 0.82 + 0.32 * n2( p * 0.06 ) );
  // sage and dry grass in the low ground
  float dry = smoothstep( 0.5, 0.75, n2( p * 0.022 + 4.0 ) ) * ( 1.0 - smoothstep( 0.2, 0.5, s ) );
  sand = mix( sand, vec3( 0.23, 0.185, 0.088 ), dry * 0.6 );
  float y = h + ( n2( p * 0.02 ) - 0.5 ) * 5.0 + ( n2( p * 0.11 ) - 0.5 ) * 1.5;
  float b = tv( ivec2( int( floor( y / 3.1 ) ) + 40, 7 ) ), b2 = tv( ivec2( int( floor( y / 1.05 ) ) + 90, 31 ) );
  vec3 rock = mix( vec3( 0.30, 0.092, 0.04 ), vec3( 0.43, 0.175, 0.08 ), b ); rock = mix( rock, vec3( 0.5, 0.31, 0.19 ), step( 0.88, b ) * 0.7 );
  rock *= 0.78 + 0.34 * b2;
  // dark streaks down the faces
  rock *= 0.8 + 0.32 * smoothstep( 0.25, 0.6, n2( vec2( p.x + p.y, p.x - p.y ) * 0.16 ) );
  float crag = smoothstep( 0.42, 0.8, s );
  w = vec4( crag, dry, 0.0, 0.0 );
  vec3 c = mix( sand, rock, crag );
  float bed = smoothstep( WATER + 1.4, WATER + 0.2, h ); return mix( c, vec3( 0.34, 0.22, 0.135 ), bed );
}
const vec3 LEAF0 = vec3( 0.12, 0.11, 0.055 ), LEAF1 = vec3( 0.2, 0.175, 0.09 );`,
  coast: `
float woods( vec2 p, float h, float s, vec4 f ) {
  float t = smoothstep( 1.3, 2.4, h );
  return t * ( 1.0 - smoothstep( 0.95, 1.25, s ) ) * max( smoothstep( 6.0, 16.0, h ), smoothstep( 0.45, 0.6, n2( p * 0.013 ) ) * 0.75 );
}
vec3 cover( vec2 p, float h, float s, vec4 f, out vec4 w ) {
  vec3 sand = vec3( 0.5, 0.39, 0.25 ) * ( 0.92 + 0.16 * n2( p * 0.05 ) );
  float wet = smoothstep( WATER + 0.75, WATER + 0.25, h ); sand *= mix( 1.0, 0.56, wet );
  // deep water swallows the colour of its floor
  float grass = smoothstep( 1.25, 1.55, h + ( n2( p * 0.07 ) - 0.5 ) * 0.7 ) * smoothstep( 23.0, 30.0, f.r + ( n2( p * 0.13 ) - 0.5 ) * 12.0 );
  vec3 g = mix( vec3( 0.10, 0.16, 0.036 ), vec3( 0.2, 0.21, 0.07 ), n2( p * 0.021 ) ) * ( 0.8 + 0.4 * n2( p * 0.06 ) );
  vec3 c = mix( sand, g, grass );
  float crag = smoothstep( 0.75, 1.05, s + ( n2( p * 0.06 ) - 0.5 ) * 0.35 );
  w = vec4( crag, grass, 0.0, wet );
  vec3 rock = mix( vec3( 0.2, 0.165, 0.125 ), vec3( 0.36, 0.31, 0.24 ), n2( p * vec2( 0.03, 0.09 ) ) ) * ( 0.7 + 0.6 * n2( p * 0.11 ) );
  return mix( c, rock, crag );
}
const vec3 LEAF0 = vec3( 0.026, 0.06, 0.016 ), LEAF1 = vec3( 0.085, 0.135, 0.03 );`,
};
const CROWNS = /* glsl */ `
/* one crown every few metres, each a dome of its own size and green */
vec2 crowns( vec2 p ) {
  float S = CROWN; vec2 q = p / S; ivec2 c = ivec2( floor( q ) ); float best = 0.0, tone = 0.5;
  for ( int a = -1; a <= 1; a ++ ) for ( int b = -1; b <= 1; b ++ ) {
    ivec2 i = c + ivec2( a, b ); float r1 = tv( i * 3 + 17 ), r2 = tv( i * 5 + 91 ), r3 = tv( i * 7 + 41 );
    float d = length( q - vec2( i ) - vec2( r1, r2 ) ) / ( 0.62 + r3 * 0.3 );
    float k = ( 1.0 - d * d ) * ( 0.65 + r3 * 0.5 );
    if ( k > best ) { best = k; tone = r1; } }
  return vec2( best, tone );
}
float slopeAt( vec2 p, float e, int o ) { return length( vec2( ground( p + vec2( e, 0.0 ), o ) - ground( p - vec2( e, 0.0 ), o ), ground( p + vec2( 0.0, e ), o ) - ground( p - vec2( 0.0, e ), o ) ) ) / ( 2.0 * e ); }
`;
const HILL = { valley: 15, city: 0, snow: 22, canyon: 30, coast: 17 };

/* ---------- where the road is, seen from above ---------- */
/** For every cell of a grid: the nearest piece of road (a distance transform that carries the index). */
function nearest(path, box, n) {
  const { M, X, Z } = path;
  const at = new Int32Array(n * n).fill(-1);
  const cs = (box.half * 2) / n;
  const px = (i) => box.x - box.half + (i + 0.5) * cs;
  const pz = (j) => box.z - box.half + (j + 0.5) * cs;
  const d2 = (i, j, k) => (px(i) - X[k]) ** 2 + (pz(j) - Z[k]) ** 2;
  for (let k = 0; k < M; k += 2) {
    const i = Math.floor((X[k] - box.x + box.half) / cs);
    const j = Math.floor((Z[k] - box.z + box.half) / cs);
    if (i >= 0 && j >= 0 && i < n && j < n) {
      const c = j * n + i;
      if (at[c] < 0 || d2(i, j, k) < d2(i, j, at[c])) at[c] = k;
    }
  }
  const tryIt = (i, j, a, b) => {
    if (a < 0 || b < 0 || a >= n || b >= n) return;
    const k = at[b * n + a];
    if (k < 0) return;
    const c = j * n + i;
    if (at[c] < 0 || d2(i, j, k) < d2(i, j, at[c])) at[c] = k;
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        tryIt(i, j, i - 1, j);
        tryIt(i, j, i, j - 1);
        tryIt(i, j, i - 1, j - 1);
        tryIt(i, j, i + 1, j - 1);
      }
      for (let i = n - 1; i >= 0; i--) tryIt(i, j, i + 1, j);
    }
    for (let j = n - 1; j >= 0; j--) {
      for (let i = n - 1; i >= 0; i--) {
        tryIt(i, j, i + 1, j);
        tryIt(i, j, i, j + 1);
        tryIt(i, j, i + 1, j + 1);
        tryIt(i, j, i - 1, j + 1);
      }
      for (let i = 0; i < n; i++) tryIt(i, j, i - 1, j);
    }
  }
  // to the very nearest sample, now that the neighbourhood is known
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = j * n + i;
      let k = at[c];
      let best = d2(i, j, k);
      for (const s of [-1, 1])
        for (let q = 1; q < 14; q++) {
          const m = (at[c] + s * q + M) % M;
          const d = d2(i, j, m);
          if (d < best) {
            best = d;
            k = m;
          }
        }
      at[c] = k;
    }
  return { at, px, pz, cs };
}

/**
 * The land of a track.
 * o: { renderer, path, theme (its key), low, sun (dir), lit, amb (light colours for the baked ring) }
 */
export function makeLand({ renderer, path, theme, low, seed = 1, sunDir, lit, amb, glow }) {
  const { M, L, ds, X, Y, Z, SX, SZ } = path;
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < M; i++) {
    x0 = Math.min(x0, X[i]);
    x1 = Math.max(x1, X[i]);
    z0 = Math.min(z0, Z[i]);
    z1 = Math.max(z1, Z[i]);
  }
  const half = Math.ceil(Math.max(x1 - x0, z1 - z0) / 2 + 330);
  const box = { x: Math.round((x0 + x1) / 2), z: Math.round((z0 + z1) / 2), half };
  const own = []; // what to free with the world
  const keep = (t) => {
    own.push(t);
    return t;
  };

  /* the river under each bridge: from a pool inside the loop, under the bridge and away */
  const rivers = [];
  const G = 256;
  const near = nearest(path, box, G);
  const distAt = (x, z) => {
    const i = clamp(Math.floor((x - box.x + half) / near.cs), 0, G - 1);
    const j = clamp(Math.floor((z - box.z + half) / near.cs), 0, G - 1);
    const k = near.at[j * G + i];
    return Math.hypot(x - X[k], z - Z[k]);
  };
  const hasRiver = theme !== 'city';
  if (hasRiver)
    for (const [a, b] of path.elev) {
      const i = path.idx((a + b) / 2);
      for (const side of [-1, 1]) {
        let x = X[i];
        let z = Z[i];
        let dx = SX[i] * side;
        let dz = SZ[i] * side;
        const line = [[x, z]];
        for (let n = 0; n < 130; n++) {
          // straight across under the road, then wherever there is most room, winding a little
          if (n > 4) {
            const e = 24;
            let gx = distAt(x + e, z) - distAt(x - e, z);
            let gz = distAt(x, z + e) - distAt(x, z - e);
            const l = Math.hypot(gx, gz) || 1;
            const w = Math.sin(n * 0.55 + seed) * 0.35;
            gx = gx / l - (dz * w || 0);
            gz = gz / l + (dx * w || 0);
            dx = dx * 0.72 + gx * 0.28;
            dz = dz * 0.72 + gz * 0.28;
            const m = Math.hypot(dx, dz) || 1;
            dx /= m;
            dz /= m;
          }
          const d0 = distAt(x, z);
          x += dx * 15;
          z += dz * 15;
          const d1 = distAt(x, z);
          if (n > 5 && d1 < d0 && d1 < 60) break;
          line.push([x, z]);
          if (n > 10 && d1 <= d0 + 0.5 && Math.abs(x - box.x) < half && Math.abs(z - box.z) < half) break; // a pool with no way out
          if (Math.abs(x - box.x) > half * 1.02 || Math.abs(z - box.z) > half * 1.02) break;
        }
        rivers.push(line);
      }
    }
  const riverAt = (x, z) => {
    let best = 1e9;
    for (const line of rivers) {
      for (let k = 1; k < line.length; k++) {
        const [ax, az] = line[k - 1];
        const [bx, bz] = line[k];
        const [ex, ez] = [bx - ax, bz - az];
        const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez));
        const d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2;
        if (d < best) best = d;
      }
      // the pool at its end, when it ends inside
      const [ex, ez] = line[line.length - 1];
      const room = distAt(ex, ez);
      if (Math.abs(ex - box.x) < half * 0.97 && Math.abs(ez - box.z) < half * 0.97) {
        const d = Math.max(0, Math.hypot(x - ex, z - ez) - Math.min(90, room * 0.45));
        best = Math.min(best, d * d);
      }
    }
    return Math.min(500, Math.sqrt(best));
  };

  /* the field: one picture for the shaders, one more for the shape of the ground */
  const onPiers = new Uint8Array(M + 1);
  for (let i = 0; i <= M; i++)
    for (const [a, b] of path.elev) if (i * ds > a - BANK && i * ds < b + BANK) onPiers[i] = 1;
  const F = new Float32Array(G * G * 4);
  const E = new Float32Array(G * G * 4);
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const c = j * G + i;
      const k = near.at[c];
      const x = near.px(i);
      const z = near.pz(j);
      // the distance to the line itself, not to its nearest point
      const dx = x - X[k];
      const dz = z - Z[k];
      const d = Math.hypot(dx, dz);
      const lat = Math.abs(dx * SX[k] + dz * SZ[k]);
      const s = k * ds;
      let t = -120;
      for (const [a, b] of path.tunnels) t = Math.max(t, Math.min(s - a, b - s));
      F[c * 4] = d < 40 ? lat : d;
      F[c * 4 + 1] = Y[k];
      F[c * 4 + 2] = Math.min(80, t);
      F[c * 4 + 3] = hasRiver ? riverAt(x, z) : 500;
      E[c * 4] = onPiers[k] ? Math.min(Y[k], 1.5) : Y[k];
      E[c * 4 + 1] = onPiers[k];
      E[c * 4 + 2] = 1 - sm(85, 130, Math.min(s, L - s)); // room for the stands by the start
    }
  const half16 = (src) => {
    const out = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = THREE.DataUtils.toHalfFloat(src[i]);
    const t = new THREE.DataTexture(out, G, G, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return keep(t);
  };
  const tF = half16(F);
  const tE = half16(E);
  AIR.field.value = tF;
  AIR.box.value.set(box.x, box.z, 1 / (half * 2));

  /* ---------- on the graphics card ---------- */
  const rnd = REAL.rng(97 + seed);
  const tT = new THREE.DataTexture(
    Float32Array.from({ length: N * N }, () => rnd()),
    N,
    N,
    THREE.RedFormat,
    THREE.FloatType,
  );
  tT.needsUpdate = true;
  const GLSL = `#define HILL ${HILL[theme].toFixed(1)}\n#define CROWN ${theme === 'snow' ? '5.4' : theme === 'canyon' ? '5.0' : '6.6'}
${hasRiver ? '#define RIVER\n' : ''}${NOISE}${WILD[theme]}${GROUND}${CROWNS}${COVER[theme]}`;
  const uni = {
    uT: { value: tT },
    uF: { value: tF },
    uE: { value: tE },
    uBox: { value: new THREE.Vector4(box.x, box.z, 1 / (half * 2), half) },
  };
  const R0 = half * 0.996;
  const GR = FAR_R / R0;
  const POLAR = `
vec2 spot( vec2 u ) { float a = u.x * 6.2831853; vec2 way = vec2( sin( a ), cos( a ) );
  return uBox.xy + way * ( ${R0.toFixed(2)} / max( abs( way.x ), abs( way.y ) ) * pow( ${GR.toFixed(6)}, u.y ) ); }`;
  const SQUARE = `
vec2 spot( vec2 u ) { return uBox.xy + ( u - 0.5 ) * uBox.w * 2.0; }`;
  const stage = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  stage.add(quad);
  const eye = new THREE.Camera();
  const draw = (rt, frag, more = {}, strips = 1) => {
    const m = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      uniforms: { ...uni, ...more },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 vUv;\n${GLSL}\n${frag}`,
    });
    quad.material = m;
    const mips = rt.texture.minFilter === THREE.LinearMipmapLinearFilter;
    rt.scissorTest = strips > 1;
    for (let i = 0; i < strips; i++) {
      // (in strips, so no one piece keeps the card busy for long)
      rt.viewport.set(0, 0, rt.width, rt.height);
      rt.scissor.set((i * rt.width) / strips, 0, rt.width / strips, rt.height);
      rt.texture.generateMipmaps = mips && i === strips - 1;
      renderer.setRenderTarget(rt);
      renderer.render(stage, eye);
      if (strips > 1) renderer.getContext().flush();
    }
    renderer.setRenderTarget(null);
    m.dispose();
  };
  const HEIGHTS = `
void main() {
  vec2 p = spot( ( gl_FragCoord.xy - 0.5 ) / uN );
  float h = ground( p, 7 ); float s = slopeAt( p, 3.5, 5 ); vec4 f = fieldAt( p );
  float w = woods( p, h, s, f );
  #ifdef RIVER
  w *= smoothstep( WATER + 0.8, WATER + 2.4, h );
  #endif
  // 24 bits of height, 8 of wood
  float q = clamp( ( h + 100.0 ) / 1500.0, 0.0, 0.99999 ) * 255.0;
  float a = floor( q ), b = floor( fract( q ) * 255.0 ), c = floor( fract( fract( q ) * 255.0 ) * 255.0 );
  gl_FragColor = vec4( a / 255.0, b / 255.0, c / 255.0, w );
}`;
  const heights = (w, h, spot) => {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    draw(rt, `uniform vec2 uN;\n${spot}\n${HEIGHTS}`, { uN: { value: new THREE.Vector2(w - 1, h - 1) } });
    const px = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    rt.dispose();
    const out = new Float32Array(w * h);
    const wood = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      out[i] = ((px[i * 4] + (px[i * 4 + 1] + px[i * 4 + 2] / 255) / 255) / 255) * 1500 - 100;
      wood[i] = px[i * 4 + 3] / 255;
    }
    return [out, wood];
  };
  const Q = low ? 257 : 513;
  const [H, WOOD] = heights(Q, Q, SQUARE);
  const cs = (half * 2) / (Q - 1);
  const pick = (A) => (x, z) => {
    const u = clamp((x - box.x + half) / cs, 0, Q - 1.001);
    const v = clamp((z - box.z + half) / cs, 0, Q - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const [f, g] = [u - i, v - j];
    const k = j * Q + i;
    return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + Q] * (1 - f) + A[k + Q + 1] * f) * g;
  };
  const height = pick(H);
  const wood = pick(WOOD);
  const cell = (x, z) => {
    const i = clamp(Math.floor((x - box.x + half) / near.cs), 0, G - 1);
    const j = clamp(Math.floor((z - box.z + half) / near.cs), 0, G - 1);
    return j * G + i;
  };
  /** { i: nearest sample, d: metres from the middle of the road, t: metres into a tunnel, r: from the river } */
  const about = (x, z) => {
    const c = cell(x, z);
    const i = near.at[c];
    return { i, d: Math.hypot(x - X[i], z - Z[i]), t: F[c * 4 + 2], r: F[c * 4 + 3] };
  };

  /* ---------- the ground near the track ---------- */
  const group = new THREE.Group();
  const blocks = [];
  {
    const B = low ? 32 : 64; // cells along the side of one mesh
    const S = B / 2; // and of a piece with one fineness
    const D = new Float32Array(Q * Q);
    const T = new Float32Array(Q * Q);
    for (let j = 0; j < Q; j++)
      for (let i = 0; i < Q; i++) {
        const x = box.x - half + i * cs;
        const z = box.z - half + j * cs;
        // (smooth between the cells of the field)
        const u = clamp((x - box.x + half) / near.cs - 0.5, 0, G - 1.001);
        const v = clamp((z - box.z + half) / near.cs - 0.5, 0, G - 1.001);
        const [a, b] = [Math.floor(u), Math.floor(v)];
        const [f, g] = [u - a, v - b];
        const k = (b * G + a) * 4;
        const mix = (o) =>
          (F[k + o] * (1 - f) + F[k + 4 + o] * f) * (1 - g) +
          (F[k + G * 4 + o] * (1 - f) + F[k + G * 4 + 4 + o] * f) * g;
        D[j * Q + i] = mix(0);
        T[j * Q + i] = mix(2);
      }
    const nrm = (i, j) => {
      const l = H[j * Q + Math.max(0, i - 1)];
      const r = H[j * Q + Math.min(Q - 1, i + 1)];
      const u = H[Math.max(0, j - 1) * Q + i];
      const d = H[Math.min(Q - 1, j + 1) * Q + i];
      const n = [l - r, 2 * cs, u - d];
      const m = 1 / Math.hypot(...n);
      return n.map((q) => q * m);
    };
    for (let bj = 0; bj < Q - 1; bj += B)
      for (let bi = 0; bi < Q - 1; bi += B) {
        const pos = [];
        const nor = [];
        const idx = [];
        let top = -1e9;
        let bot = 1e9;
        let close = 1e9;
        const put = (i, j, drop = 0) => {
          const h = H[j * Q + i];
          pos.push(box.x - half + i * cs, h - drop, box.z - half + j * cs);
          nor.push(...nrm(i, j));
          top = Math.max(top, h);
          bot = Math.min(bot, h);
          return pos.length / 3 - 1;
        };
        for (let sj = bj; sj < bj + B; sj += S)
          for (let si = bi; si < bi + B; si += S) {
            let d = 1e9;
            for (let j = sj; j <= sj + S; j += 2)
              for (let i = si; i <= si + S; i += 2) d = Math.min(d, D[j * Q + i]);
            close = Math.min(close, d);
            const st = low ? (d < 80 ? 1 : d < 200 ? 2 : 4) : d < 90 ? 1 : d < 210 ? 2 : 4;
            const n = S / st;
            const base = pos.length / 3;
            for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) put(si + i * st, sj + j * st);
            const at = (i, j) => (sj + j * st) * Q + si + i * st;
            for (let j = 0; j < n; j++)
              for (let i = 0; i < n; i++) {
                const a = base + j * (n + 1) + i;
                for (const [p, q, r, P, W, R] of [
                  [a, a + n + 1, a + 1, at(i, j), at(i, j + 1), at(i + 1, j)],
                  [a + 1, a + n + 1, a + n + 2, at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)],
                ]) {
                  // nothing under the road, and no curtain across the mouth of a tunnel
                  const dd = Math.max(D[P], D[W], D[R]);
                  const t0 = Math.min(T[P], T[W], T[R]);
                  const t1 = Math.max(T[P], T[W], T[R]);
                  const low3 = Math.min(D[P], D[W], D[R]);
                  if (dd < 14 && t1 < -6 && H[P] > -0.6) continue;
                  if (low3 < TUBE && t0 < 1.5 && t1 > -0.5) continue;
                  idx.push(p, q, r);
                }
              }
            // a skirt all round hides the seams between finer and coarser pieces
            const skirt = (list, flip) => {
              for (let k = 0; k < list.length - 1; k++) {
                const [i, j] = list[k];
                const [i2, j2] = list[k + 1];
                const p = at(i, j);
                if (D[p] < 26 && T[p] > -9) continue;
                const a = base + j * (n + 1) + i;
                const b = base + j2 * (n + 1) + i2;
                const c = put(si + i * st, sj + j * st, 3.5);
                const d2 = put(si + i2 * st, sj + j2 * st, 3.5);
                if (flip) idx.push(a, b, c, b, d2, c);
                else idx.push(a, c, b, b, c, d2);
              }
            };
            const row = [...Array(n + 1).keys()];
            skirt(
              row.map((i) => [i, 0]),
              true,
            );
            skirt(row.map((i) => [i, n]));
            skirt(row.map((j) => [0, j]));
            skirt(
              row.map((j) => [n, j]),
              true,
            );
          }
        if (!idx.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
        g.computeBoundingSphere();
        blocks.push({ g, close });
      }
  }
  /* its picture, and which surface is where */
  const picRT = (w, h) =>
    keep(
      new THREE.WebGLRenderTarget(w, h, {
        depthBuffer: false,
        magFilter: THREE.LinearFilter,
        minFilter: THREE.LinearMipmapLinearFilter,
        anisotropy: low ? 2 : 8,
      }),
    );
  const side = low ? 1024 : 2048;
  const pic = picRT(side, side);
  const what = picRT(side / 2, side / 2);
  const LOOKS = `
vec4 w; vec3 c; vec2 p; float h, s, sh;
void look() {
  p = spot( vUv ); h = ground( p, 8 ); s = slopeAt( p, 1.6, 7 ); vec4 f = fieldAt( p ); w = vec4( 0.0 );
  c = cover( p, h, s, f, w );
  float e = 26.0;
  float ao = clamp( 0.8 + ( h - ( ground( p + vec2( e, 0.0 ), 4 ) + ground( p - vec2( e, 0.0 ), 4 ) + ground( p + vec2( 0.0, e ), 4 ) + ground( p - vec2( 0.0, e ), 4 ) ) * 0.25 ) * 0.035, 0.45, 1.0 );
  // the floor of a wood, and the crowns of those too far off to stand as trees
  float wd = woods( p, h, s, f ) * smoothstep( 24.0, 32.0, f.r );
  #ifdef RIVER
  wd *= smoothstep( WATER + 0.8, WATER + 2.4, h );
  #endif
  w.b = wd;
  vec2 cr = crowns( p );
  float on = step( 0.35, wd ) * smoothstep( ${FADE0}.0, ${FADE1}.0, f.r ) * WOODY;
  c = mix( c, mix( c, LEAF0 * 2.2, 0.6 ), smoothstep( 0.25, 0.6, wd ) * WOODY * ( 1.0 - on ) );
  vec2 cx = crowns( p + uSun.xz * 1.1 );
  c = mix( c, mix( LEAF0, LEAF1, cr.y ) * ( 0.55 + 0.75 * clamp( 0.5 + ( cr.x - cx.x ) * 1.4, 0.0, 1.4 ) ), on * step( 0.02, cr.x ) );
  sh = ao * mix( 1.0, 0.45 + 0.55 * cr.x, on );
}`;
  const woody = `#define WOODY ${theme === 'canyon' ? '0.0' : '1.0'}\nuniform vec3 uSun;\n`;
  const uSun = { uSun: { value: sunDir } };
  const paint = () => {
    draw(
      pic,
      `${woody}${SQUARE}${LOOKS}\nvoid main() { look(); gl_FragColor = vec4( sqrt( clamp( c, 0.0, 1.0 ) ), sh ); }`,
      uSun,
      low ? 4 : 8,
    );
    draw(what, `${woody}${SQUARE}${LOOKS}\nvoid main() { look(); gl_FragColor = w; }`, uSun, low ? 2 : 4);
  };
  const painters = [paint];
  paint();

  const surface = landMat({ theme, pic: pic.texture, what: what.texture, box, half, low });
  for (const { g, close } of blocks) {
    const m = new THREE.Mesh(g, surface);
    m.receiveShadow = true;
    m.castShadow = close < 130; // (cuttings and the hills over tunnels; the rest is in the sun's picture)
    m.userData.shade = true;
    m.matrixAutoUpdate = false;
    group.add(m);
  }

  /* ---------- the ring beyond: one mesh, one picture ---------- */
  {
    const A = low ? 224 : 480;
    const J = low ? 40 : 84;
    const [h] = heights(A + 1, J + 1, POLAR);
    const pos = [];
    const uv = [];
    const idx = [];
    for (let j = 0; j <= J; j++)
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * PI * 2;
        const [wx, wz] = [Math.sin(a), Math.cos(a)];
        const r = (R0 / Math.max(Math.abs(wx), Math.abs(wz))) * GR ** (j / J);
        pos.push(box.x + wx * r, h[j * (A + 1) + i] - (j ? 0 : 1.6), box.z + wz * r);
        uv.push(i / A, j / J);
      }
    const W1 = A + 1;
    for (let j = 0; j < J; j++)
      for (let i = 0; i < A; i++) {
        const p = j * W1 + i;
        idx.push(p, p + W1, p + 1, p + 1, p + W1, p + W1 + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    const rt = picRT(...(low ? [2048, 512] : [4096, 1024]));
    rt.texture.wrapS = THREE.RepeatWrapping;
    const far = () =>
      draw(
        rt,
        `${woody}uniform vec3 uLit, uAmb, uGlow;
${POLAR}
vec4 full( vec2 p ) { // height with the trees on it, how wooded, the bare height, which tree
  float h = ground( p, 8 ); float s = slopeAt( p, 9.0, 5 ); float w = woods( p, h, s, fieldAt( p ) ) * WOODY; vec2 c = crowns( p ); float in2 = step( 0.35, w );
  #ifdef RIVER
  in2 *= step( WATER + 1.6, h );
  #endif
  return vec4( h + in2 * c.x * 7.0, in2 * step( 0.02, c.x ), h, c.y );
}
void main() {
  vec2 p = spot( vUv ); float r = length( p - uBox.xy ); float e = max( 0.8, r * 0.0015 );
  vec4 g = full( p );
  float hx = full( p + vec2( e, 0.0 ) ).x, hz = full( p + vec2( 0.0, e ) ).x;
  vec3 n = normalize( vec3( g.x - hx, e, g.x - hz ) );
  float s = slopeAt( p, 8.0, 6 ); vec4 w = vec4( 0.0 );
  vec3 c = cover( p, g.z, s, vec4( 500.0, 0.0, -120.0, 500.0 ), w );
  if ( g.y > 0.5 ) c = mix( LEAF0, LEAF1, g.w ) * ( 0.8 + 0.4 * n2( p * 0.02 ) );
  float sh = 1.0, y0 = g.x + 0.4, t = 3.0;
  for ( int i = 0; i < ${low ? 14 : 26}; i ++ ) {
    vec2 q = p + uSun.xz * t; float y = y0 + uSun.y * t;
    float hh = t < 26.0 ? full( q ).x : ground( q, 5 );
    sh = min( sh, clamp( ( y - hh ) / ( 0.6 + t * 0.035 ) + 0.5, 0.0, 1.0 ) );
    t *= ${low ? '1.6' : '1.29'};
  }
  float ao = clamp( 0.76 + ( g.z - ( ground( p + vec2( 40.0, 0.0 ), 5 ) + ground( p - vec2( 40.0, 0.0 ), 5 ) + ground( p + vec2( 0.0, 40.0 ), 5 ) + ground( p - vec2( 0.0, 40.0 ), 5 ) ) * 0.25 ) * 0.02, 0.45, 1.0 );
  if ( g.y > 0.5 ) ao *= 0.55 + 0.5 * clamp( ( g.x - g.z ) / 6.0, 0.0, 1.0 );
  vec3 o = c * ( uLit * max( 0.0, dot( n, uSun ) ) * sh + uAmb * ao * ( 0.62 + 0.38 * n.y ) );
  #ifdef TOWN
  {
    // a town at night: streets of lamps and lit windows, thinning out towards the hills
    vec2 q = mat2( 0.94, 0.34, -0.34, 0.94 ) * p; vec2 b = abs( fract( q / vec2( 118.0, 84.0 ) ) - 0.5 ) * vec2( 118.0, 84.0 );
    float street = smoothstep( 7.0, 2.0, min( 59.0 - b.x, 42.0 - b.y ) );
    float dots = pow( n2( q / 7.0 ), 6.0 ) * 5.0 + pow( n2( q / 3.3 + 9.0 ), 9.0 ) * 6.0;
    float dens = smoothstep( 40.0, 4.0, g.z ) * ( 0.35 + 0.65 * n2( p / 420.0 ) );
    o += mix( vec3( 1.0, 0.56, 0.22 ), vec3( 0.8, 0.86, 1.0 ), step( 0.74, tv( ivec2( q / 31.0 ) ) ) ) * ( street * 0.5 + dots * 0.55 ) * dens * uGlow;
  }
  #endif
  gl_FragColor = vec4( sqrt( clamp( o / 3.0, 0.0, 1.0 ) ), 1.0 );
}`.replace('uniform vec3 uLit', `${theme === 'city' ? '#define TOWN\n' : ''}uniform vec3 uLit`),
        {
          ...uSun,
          uLit: { value: lit },
          uAmb: { value: amb },
          uGlow: { value: glow || new THREE.Color(1, 1, 1) },
        },
        low ? 8 : 16,
      );
    painters.push(far);
    far();
    const m = haze(
      new THREE.ShaderMaterial({
        fog: true,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          uPic: { value: rt.texture },
        },
        vertexShader: `varying vec2 vUv;
#include <fog_pars_vertex>
void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
        fragmentShader: `varying vec2 vUv; uniform sampler2D uPic;
#include <common>
#include <fog_pars_fragment>
void main() { vec3 c = texture2D( uPic, vUv ).rgb; gl_FragColor = vec4( c * c * 3.0, 1.0 );
  #include <fog_fragment>
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
      }),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.name = 'ring';
    group.add(mesh);
  }
  own.push(quad.geometry, tT);

  /* heights for the water's shader: how deep it is */
  let deep = null;
  if (hasRiver) {
    const a = new Uint16Array(Q * Q);
    for (let i = 0; i < Q * Q; i++) a[i] = THREE.DataUtils.toHalfFloat(H[i]);
    deep = new THREE.DataTexture(a, Q, Q, THREE.RedFormat, THREE.HalfFloatType);
    deep.minFilter = deep.magFilter = THREE.LinearFilter;
    deep.needsUpdate = true;
    keep(deep);
  }
  return {
    group,
    box,
    height,
    wood,
    about,
    deep,
    onPiers,
    rivers,
    level: { valley: -4.4, snow: -4, canyon: -33, coast: -0.9 }[theme],
    cs,
    Q,
    /** Draws the pictures again (after the graphics card lost them). */
    paint: () => painters.forEach((f) => f()),
    dispose() {
      for (const t of own) t.dispose();
      surface.dispose();
      AIR.field.value = NO_FIELD;
    },
  };
}
// real trees stand up to here (metres from the road); from there on they are part of the picture
export const [FADE0, FADE1] = [215, 240];

/* ---------- the surface of the ground, up close ---------- */
const DETAIL = {
  valley: ['grass', 'dirt', 'rock'],
  city: ['dirt', 'dirt', 'rock'],
  snow: ['snow', 'snow', 'rock'],
  canyon: ['dirt', 'grass', 'rock'],
  coast: ['sand', 'grass', 'rock'],
};
function landMat({ theme, pic, what, box, half, low }) {
  const [a, b, r] = DETAIL[theme].map((k) => REAL.mat(k, {}));
  const m = new THREE.MeshStandardMaterial({
    map: a.map,
    normalMap: a.normalMap,
    roughness: 0.96,
    metalness: 0,
  });
  m.normalScale.set(0.9, 0.9);
  const U = {
    ldPic: { value: pic },
    ldWhat: { value: what },
    ldB: { value: b.map },
    ldR: { value: r.map },
    ldBox: { value: new THREE.Vector3(box.x, box.z, 1 / (half * 2)) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D ldPic, ldWhat, ldB, ldR; uniform vec3 ldBox; vec4 ldW; float ldBump;
vec3 even( vec3 c, vec3 avg ) { return clamp( c / avg, 0.0, 2.6 ); }`,
      )
      .replace(
        '#include <map_fragment>',
        `
  vec2 ldU = ( vRlW.xz - ldBox.xy ) * ldBox.z + 0.5;
  vec4 ldC = texture2D( ldPic, ldU ); ldW = texture2D( ldWhat, ldU );
  float ldD = distance( vRlW, cameraPosition );
  float ldK = 1.0 - smoothstep( 60.0, ${low ? '150.0' : '260.0'}, ldD ); // (seen from afar the tiles would show)
  // each picture twice, at two sizes, so no tile ever repeats plainly
  vec3 ldA = texture2D( map, vUv ).rgb * 0.62 + texture2D( map, vUv.yx * 0.173 + 0.31 ).rgb * 0.38;
  vec3 ldN = even( ldA, vec3( ${AVG[DETAIL[theme][0]]} ) );
  ${low ? '' : `vec3 ldG = even( texture2D( ldB, vUv * 0.9 ).rgb, vec3( ${AVG[DETAIL[theme][1]]} ) ); ldN = mix( ldN, ldG, ldW.g );`}
  vec3 ldF = normalize( cross( dFdx( vRlW ), dFdy( vRlW ) ) ); vec3 ldAb = abs( ldF );
  if ( ldW.r > 0.02 ) {
    vec2 q = ldAb.x > ldAb.z ? vRlW.zy : vRlW.xy;
    vec3 k = texture2D( ldR, q * vec2( 0.075, 0.1 ) ).rgb * 0.6 + texture2D( ldR, q * vec2( 0.31, 0.37 ) ).rgb * 0.4;
    ldN = mix( ldN, even( k, vec3( ${AVG.rock} ) ), ldW.r );
  }
  ldBump = dot( ldN, vec3( 0.33 ) );
  diffuseColor.rgb = ldC.rgb * ldC.rgb * mix( vec3( 1.0 ), ldN, 0.85 * ldK ) * ldC.a;
`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
    vec3 g = normal;
    #include <normal_fragment_maps>
    normal = normalize( mix( g, normal, ldK * ( 1.0 - ldW.r ) ) );
    if ( ldW.r > 0.02 ) { // rock: bumps from its own light and dark
      vec3 dpx = dFdx( - vViewPosition ), dpy = dFdy( - vViewPosition ); vec2 dh = vec2( dFdx( ldBump ), dFdy( ldBump ) ) * 0.55 * ldK * ldW.r;
      vec3 r1 = cross( dpy, normal ), r2 = cross( normal, dpx ); float det = dot( dpx, r1 );
      normal = normalize( abs( det ) * normal - sign( det ) * ( dh.x * r1 + dh.y * r2 ) );
    }
  }`,
      );
    if (theme === 'snow')
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  // light goes a little way into snow and comes back bluer; single crystals catch the sun
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.02, 0.045, 0.09 ) * ( 1.0 - ldW.r );
  { vec2 q = vRlW.xz * 9.0; vec2 i = floor( q ); float r = rlHash( i ); float tw = step( 0.985, r ) * step( 0.93, fract( r * 91.0 + dot( normalize( cameraPosition - vRlW ), vec3( 31.0, 17.0, 23.0 ) ) ) );
    reflectedLight.directSpecular += reflectedLight.directDiffuse * tw * 3.0 * smoothstep( 40.0, 10.0, ldD ); }`,
      );
  };
  m.customProgramCacheKey = () => `land${theme}${low}`;
  REAL.patch(m, { world: REAL.RECIPES[DETAIL[theme][0]].tile * 1.7, matte: true });
  return m;
}
// how bright each surface's picture is on the whole (linear light), so it can stand in for any colour
const AVG = {
  grass: '0.105, 0.122, 0.045',
  dirt: '0.15, 0.118, 0.084',
  rock: '0.36, 0.33, 0.28',
  sand: '0.6, 0.46, 0.27',
  snow: '0.78, 0.82, 0.88',
};

/* ---------- water ---------- */
/** Rivers, lakes and the sea: colour by depth, two trains of small waves, foam where it meets the land. */
export function makeWater(
  land,
  { theme, deepC, shallowC, foam = 0.6, waves = 0.45, size, ice = false, clear = 3.2 },
) {
  const C = REAL.C;
  const m = new THREE.MeshStandardMaterial({
    normalMap: REAL.mat('ripple').normalMap,
    roughness: ice ? 0.2 : 0.06,
    metalness: 0,
    envMapIntensity: ice ? 0.9 : 1.25,
    transparent: !ice,
  });
  const u = {
    wtH: { value: land.deep },
    wtBox: {
      value: new THREE.Vector4(land.box.x, land.box.z, 1 / (land.box.half * 2), (land.Q - 1) / land.Q),
    },
    wtDeep: { value: C(deepC) },
    wtShal: { value: C(shallowC) },
    wtK: { value: new THREE.Vector4(waves, foam, clear, land.level) },
  };
  m.userData.shiny = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform sampler2D wtH; uniform vec4 wtBox, wtK; uniform vec3 wtDeep, wtShal; uniform float rlTime; float wtD, wtFoam;`,
      )
      .replace(
        '#include <map_fragment>',
        `{
  vec2 q = ( vRlW.xz - wtBox.xy ) * wtBox.z + 0.5;
  float in1 = step( 0.0, q.x ) * step( 0.0, q.y ) * step( q.x, 1.0 ) * step( q.y, 1.0 );
  wtD = mix( 9.0, wtK.w - texture2D( wtH, ( q - 0.5 ) * wtBox.w + 0.5 ).r, in1 );
  float k = exp( - max( wtD, 0.0 ) / wtK.z );
  diffuseColor.rgb = mix( wtDeep, wtShal, k );
  ${
    ice
      ? `// ice: dark where it is clear, white where snow has blown over it, and long cracks
  float c1 = abs( rlNoise( vRlW.xz * 0.07 ) - 0.5 ), c2 = abs( rlNoise( vRlW.xz * 0.19 + 7.0 ) - 0.5 );
  float crack = max( smoothstep( 0.012, 0.002, c1 ), smoothstep( 0.02, 0.004, c2 ) * 0.6 );
  float blown = smoothstep( 0.45, 0.7, rlNoise( vRlW.xz * 0.045 + 3.0 ) * 0.7 + rlNoise( vRlW.xz * 0.4 ) * 0.3 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.8, 0.86 ), max( crack * 0.55, blown * 0.9 ) ); wtFoam = blown;`
      : `float n = rlNoise( vRlW.xz * 0.55 + rlTime * 0.25 ) * 0.6 + rlNoise( vRlW.xz * 1.7 - rlTime * 0.3 ) * 0.4;
  // lines of surf coming in, and froth along the edge
  float line = sin( wtD * 3.4 + rlTime * 0.9 + rlNoise( vRlW.xz * 0.06 ) * 5.0 );
  wtFoam = ( smoothstep( 0.55, 0.0, wtD + n * 0.35 ) * 0.8 + smoothstep( 0.72, 1.0, line ) * smoothstep( 2.4, 0.4, wtD ) * smoothstep( 0.3, 0.62, n ) ) * wtK.y;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.9, 0.9 ), clamp( wtFoam, 0.0, 1.0 ) );
  diffuseColor.a = clamp( max( 1.0 - k * 0.72, wtFoam ), 0.0, 1.0 ) * smoothstep( -0.02, 0.1, wtD );`
  }
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.8, clamp( wtFoam, 0.0, 1.0 ) );',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
  float far = 1.0 / ( 1.0 + vRlDist() * 0.006 );
  vec3 a = texture2D( normalMap, vRlW.xz * 0.085 + rlTime * vec2( 0.021, 0.013 ) ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( normalMap, vRlW.zx * 0.021 - rlTime * vec2( 0.006, 0.011 ) ).xyz * 2.0 - 1.0;
  vec3 c = texture2D( normalMap, vRlW.xz * 0.31 + rlTime * vec2( -0.04, 0.03 ) ).xyz * 2.0 - 1.0;
  vec2 n = ( a.xy + b.xy * 1.4 + c.xy * 0.6 ) * ${ice ? '0.05' : 'wtK.x'} * far;
  normal = normalize( ( viewMatrix * vec4( normalize( vec3( n.x, 1.0, n.y ) ), 0.0 ) ).xyz );
}`.replace('vRlDist()', 'distance( vRlW, cameraPosition )'),
      );
  };
  m.customProgramCacheKey = () => `water${theme}${ice}`;
  REAL.patch(m, {});
  const s = size || land.box.half * 2 - 2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-PI / 2), m);
  mesh.position.set(land.box.x, land.level, land.box.z);
  mesh.receiveShadow = true;
  mesh.renderOrder = -2;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}
export { sm, clamp, HOVER };
