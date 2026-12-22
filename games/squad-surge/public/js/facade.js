// The fronts of the buildings. Each wall is one flat face; everything on it is worked out by the line of sight: it
// goes into the window opening, along the stone at its side or on to the pane, through the pane into a room with a
// floor, a ceiling, walls, curtains and furniture. Along the street are shops with their names over the door.
import * as THREE from 'three';
import { KIND, shopInsides } from './shops.js';

const KINDS = { brick: 0, concrete: 1, office: 2, glass: 3, warehouse: 4 };

// tex: wall surface, tile: its size (m); win: the opening within its field (x0, x1, y0, y1); col: field width (m);
// deep: how far the pane sits back; lit: how many windows are lit; tints: wall colours to choose from
const STYLES = {
  brick: {
    tex: 'brick',
    tile: 2.2,
    win: [0.3, 0.7, 0.27, 0.8],
    col: 2.9,
    deep: 0.24,
    lit: 0.4,
    tints: [0xb98a72, 0xa5705a, 0xc9b49a, 0x8f5a48, 0x9a8a80, 0xd6cfc2],
  },
  concrete: {
    tex: 'concrete',
    tile: 4,
    win: [0.17, 0.83, 0.26, 0.84],
    col: 3.1,
    deep: 0.3,
    lit: 0.36,
    tints: [0xb8b2a6, 0xa39c90, 0xc7bda8, 0x8e8f90, 0xbcb09a],
  },
  office: {
    tex: 'concrete',
    tile: 3.5,
    win: [0.06, 0.94, 0.24, 0.9],
    col: 2.5,
    deep: 0.18,
    lit: 0.34,
    tints: [0x9da1a4, 0xb6b4ae, 0x7f858a, 0xa89f92],
  },
  glass: {
    tex: 'concrete',
    tile: 3,
    win: [0, 1, 0.17, 1],
    col: 1.5,
    deep: 0.05,
    lit: 0.26,
    tints: [0x3a4148, 0x2f3a40, 0x45423f],
  },
  warehouse: {
    tex: 'metalSheet',
    tile: 3,
    win: [0.2, 0.8, 0.68, 0.84],
    col: 6,
    deep: 0.12,
    lit: 0.15,
    tints: [0x8b9094, 0x6f7d80, 0x94876f, 0x74584a],
  },
};
// what the photographs are on average (in linear light)
const AVG = { brick: [0.148, 0.092, 0.076], concrete: [0.237, 1, 1], metalSheet: [0.045, 1, 1] };
export const styleOf = (b) => STYLES[b.style] || STYLES.concrete;

const SHOPS = [
  ['Kaiju Ramen', '#d43a2a', '#fff3df', 'ramen'],
  ['NOVA', '#101418', '#ff5a8a', 'clothes'],
  ['Corner Market', '#1f5a34', '#f6f0dc', 'grocery'],
  ['Halden & Sons', '#1c2430', '#d9b36a', 'clothes'],
  ['Pharmacy', '#0f5a4a', '#eafff5', 'pharmacy'],
  ['LUMEN', '#e8e4da', '#202326', 'lamps'],
  ['Blue Orbit', '#17305c', '#e4efff', 'screens'],
  ['Bakery', '#6a3a22', '#ffe7c0', 'bakery'],
  ['24H LAUNDRY', '#2a6a8a', '#ffffff', 'laundry'],
  ['Vega Books', '#4a1f2c', '#f2dcb8', 'books'],
  ['HELIX', '#0b0d10', '#6fe0ff', 'screens'],
  ['Cafe Orso', '#2b211a', '#f0d9b0', 'cafe'],
  ['Atlas Bank', '#d9dcdf', '#1d3557', 'bank'],
  ['Pizza Rosso', '#a8201c', '#fff6e6', 'pizza'],
  ['Fix-It Phones', '#f0f0ee', '#d0342c', 'screens'],
  ['Flowers', '#30463a', '#ffd9e0', 'flowers'],
];
/** The names over the shops: two columns of eight, each eight times as wide as high. */
function shopSigns() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  SHOPS.forEach(([name, back, ink], i) => {
    const x = (i % 2) * 512;
    const y = (i >> 1) * 64;
    g.save();
    g.beginPath();
    g.rect(x, y, 512, 64);
    g.clip();
    g.fillStyle = back;
    g.fillRect(x, y, 512, 64);
    const s = g.createLinearGradient(0, y, 0, y + 64);
    s.addColorStop(0, 'rgba(255,255,255,0.12)');
    s.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = s;
    g.fillRect(x, y, 512, 64);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const face = [
      'Georgia, serif',
      '"Helvetica Neue", Arial, sans-serif',
      '"Arial Narrow", Arial, sans-serif',
    ][i % 3];
    g.font = `${i % 3 === 1 ? 700 : 600} 42px ${face}`;
    if ('letterSpacing' in g) g.letterSpacing = name === name.toUpperCase() ? '8px' : '2px';
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillText(name, x + 258, y + 36);
    g.fillStyle = ink;
    g.fillText(name, x + 256, y + 34);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let signs = null;
let insides = null;

const HEAD = /* glsl */ `
float kindOf( int sign ) { const float K[ 17 ] = float[ 17 ]( ${SHOPS.map((s) => KIND.indexOf(s[3]).toFixed(1)).join(', ')}, ${KIND.indexOf('hall').toFixed(1)} ); return K[ clamp( sign, 0, 16 ) ]; }
uniform sampler2D tDiff; uniform sampler2D tNor; uniform sampler2D tArm; uniform sampler2D tShop; uniform sampler2D tInside; uniform float uSharp;
uniform vec4 uWin; uniform float uTile; uniform float uTime; uniform float uDeep; uniform vec3 uAvg; // (the photograph's own colour is taken out, the building's put in)
varying vec3 vWP; varying vec3 vWN; varying vec4 vTA; varying vec4 vTB; varying vec4 vInfo; varying vec3 vTint;
float fh( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float fn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( fh( i ), fh( i + vec2( 1, 0 ) ), f.x ), mix( fh( i + vec2( 0, 1 ) ), fh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
/** 1 between a and b, its edges as soft as a pixel (w). */
float band( float x, float a, float b, float w ) { return clamp( ( x - a ) / w + 0.5, 0.0, 1.0 ) * clamp( ( b - x ) / w + 0.5, 0.0, 1.0 ); }
vec3 warmth( float r ) { return r < 0.55 ? vec3( 1.0, 0.6, 0.29 ) : r < 0.8 ? vec3( 1.0, 0.77, 0.52 ) : vec3( 0.78, 0.9, 1.0 ); }
#ifndef PLAIN
/** A lived-in room, 4.4 m deep, seen from q (on the pane; x across, y up from its floor) along d (per metre inwards). */
vec3 room( vec3 q, vec3 d, vec2 S, vec4 r, float lamp, vec3 lc ) {
  float D = 4.4;
  float tx = ( d.x > 0.0 ? S.x - q.x : - q.x ) / ( d.x > 0.0 ? max( d.x, 0.0001 ) : min( d.x, - 0.0001 ) );
  float ty = ( d.y > 0.0 ? S.y - q.y : - q.y ) / ( d.y > 0.0 ? max( d.y, 0.0001 ) : min( d.y, - 0.0001 ) );
  float t = min( D, min( tx, ty ) );
  vec3 h = q + d * t;
  vec3 paint = mix( mix( vec3( 0.62, 0.55, 0.45 ), vec3( 0.42, 0.5, 0.52 ), step( 0.6, r.x ) ), vec3( 0.6, 0.36, 0.28 ), step( 0.86, r.x ) );
  vec3 c = paint; vec3 bulb = vec3( S.x * 0.5, S.y - 0.35, D * 0.5 );
  if ( t == D ) {
    // the wall facing us: a door, a picture, a shelf of books
    float dx = h.x - S.x * ( 0.12 + 0.5 * r.y );
    if ( r.z < 0.4 && dx > 0.0 && dx < 0.85 && h.y < 2.05 ) c = vec3( 0.2, 0.13, 0.08 ) * ( abs( dx - 0.42 ) > 0.37 || h.y > 1.98 ? 1.6 : 1.0 );
    else if ( r.z > 0.35 && abs( h.x - S.x * 0.68 ) < 0.42 && abs( h.y - 1.65 ) < 0.3 ) c = abs( h.x - S.x * 0.68 ) > 0.38 || abs( h.y - 1.65 ) > 0.26 ? vec3( 0.05 ) : mix( vec3( 0.5, 0.3, 0.15 ), vec3( 0.1, 0.25, 0.4 ), fn( h.xy * 5.0 + r.x * 40.0 ) );
    else if ( r.z > 0.7 && h.x < S.x * 0.42 && h.y < 2.0 ) { float n = floor( h.y / 0.34 ); c = fract( h.y / 0.34 ) < 0.1 ? vec3( 0.16, 0.1, 0.06 ) : vec3( 0.12, 0.08, 0.06 ) + 0.4 * vec3( fh( vec2( floor( h.x * 18.0 ), n ) ), fh( vec2( floor( h.x * 18.0 ), n + 3.0 ) ), fh( vec2( floor( h.x * 18.0 ), n + 7.0 ) ) ) * fh( vec2( floor( h.x * 18.0 ), n + 11.0 ) ); }
  } else if ( ty < tx ) c = d.y > 0.0 ? vec3( 0.72 ) : mix( vec3( 0.3, 0.18, 0.1 ), vec3( 0.34, 0.3, 0.27 ), step( 0.5, r.y ) ) * ( 0.85 + 0.3 * fn( vec2( h.x * 9.0, h.z * 1.2 ) ) );
  vec3 L = bulb - h; float l2 = dot( L, L );
  float lit = 0.32 + 1.15 / ( 1.0 + l2 * 0.5 );
  // furniture: a sofa or a table with a lamp, as shapes a little way in
  float tf = 1.5 + r.w * 1.4;
  if ( tf < t ) {
    vec3 f = q + d * tf; float x = f.x - S.x * ( 0.2 + 0.45 * r.z );
    float s = r.w < 0.5 ? step( abs( x ), 0.85 ) * step( f.y, 0.5 + 0.32 * step( 0.68, abs( x ) ) + 0.36 * step( abs( x ), 0.68 ) * step( 0.3, r.x ) )
      : max( step( abs( x ), 0.6 ) * step( abs( f.y - 0.74 ), 0.03 ), step( abs( abs( x ) - 0.55 ), 0.03 ) * step( f.y, 0.74 ) );
    if ( s > 0.5 ) { c = mix( vec3( 0.16, 0.14, 0.13 ), vec3( 0.32, 0.12, 0.08 ), step( 0.7, r.y ) ); lit *= 0.75; }
    float sx = abs( x - 1.1 ), sy = f.y - 1.45;
    if ( r.y > 0.55 && sx < 0.16 - sy * 0.25 && abs( sy ) < 0.14 ) return lc * lamp * 2.4; // a standing lamp
    if ( r.y > 0.55 && sx < 0.015 && f.y < 1.4 ) c = vec3( 0.04 );
  }
  return c * lit * lc * lamp + lc * lamp * 5.0 * smoothstep( 0.2, 0.12, length( vec2( length( ( q + d * ( bulb.z ) ).xz - vec2( bulb.x, bulb.z ) ), ( q + d * bulb.z ).y - bulb.y ) ) ) * step( bulb.z, t ) * step( r.w, 0.6 );
}
/** An office floor: rows of light panels over rows of desks. */
vec3 office( vec3 q, vec3 d, float H, vec4 r, float lamp, vec3 lc ) {
  float D = 7.0;
  float ty = ( d.y > 0.0 ? H - q.y : - q.y ) / ( d.y > 0.0 ? max( d.y, 0.0001 ) : min( d.y, - 0.0001 ) );
  float t = min( D, ty ); vec3 h = q + d * t; vec3 c;
  float td = 1.3 + floor( r.y * 2.0 ) * 0.8;
  vec3 k = q + d * td;
  if ( td < t && k.y < 1.15 ) {
    float u = fract( k.x / 1.7 + r.x ) - 0.5; float id = floor( k.x / 1.7 + r.x );
    if ( abs( k.y - 0.73 ) < 0.025 ) return vec3( 0.5 ) * lc * lamp;
    if ( abs( u ) < 0.17 && k.y > 0.82 && k.y < 1.13 ) return fh( vec2( id, r.z * 50.0 ) ) > 0.45 ? vec3( 0.2, 0.42, 0.75 ) * ( 0.25 + lamp ) * 0.8 : vec3( 0.02 );
    if ( abs( u + 0.05 ) < 0.14 && k.y < 1.02 && fh( vec2( id, r.w * 90.0 ) ) > 0.4 ) return vec3( 0.03, 0.035, 0.045 ) * lamp;
  }
  if ( t < D ) {
    if ( d.y > 0.0 ) { vec2 g = fract( vec2( h.x / 1.8 + r.x, h.z / 2.0 ) ); return ( g.x > 0.18 && g.x < 0.82 && g.y > 0.3 && g.y < 0.55 ? vec3( 3.2 ) : vec3( 0.5 ) ) * lc * lamp; }
    c = vec3( 0.16, 0.17, 0.19 );
  } else { c = mix( vec3( 0.6, 0.6, 0.58 ), vec3( 0.25, 0.34, 0.42 ), step( 0.6, r.z ) ); if ( fract( h.x / 3.4 + r.w ) < 0.27 && h.y < 2.1 ) c *= 0.35; }
  return c * lc * lamp * ( 0.55 + 0.45 * smoothstep( 0.0, H, h.y ) );
}
#endif
/** One of the pictures of a shop's inside. part: 0 the wall, 1 half way in, 2 in the window; u, v: 0 to 1, up from its foot. */
vec4 inside( float kind, float part, vec2 u, float lod ) {
  float high = part < 0.5 ? 256.0 : 128.0; vec2 pad = vec2( 1.0 ) * exp2( min( lod, 5.0 ) );
  vec2 at = clamp( vec2( u.x * 512.0, ( 1.0 - u.y ) * high ), pad, vec2( 512.0, high ) - pad );
  at += vec2( mod( kind, 4.0 ), floor( kind / 4.0 ) ) * 512.0; if ( part > 0.5 ) at.y += 128.0 + part * 128.0;
  return textureLod( tInside, vec2( at.x, 2048.0 - at.y ) / 2048.0, max( 0.0, lod + uSharp ) );
}
/** Inside a shop, W wide and 5 m deep. px: metres in one point of the screen. */
vec3 shop( vec3 q, vec3 d, float W, vec4 r, vec3 lc, float kind, float px ) {
  float lod = log2( max( px * 60.0, 0.001 ) );
#ifdef PLAIN
  vec3 p = inside( kind, 0.0, vec2( q.x / W, q.y / 3.1 ), lod ).rgb; vec4 m = inside( kind, 1.0, vec2( q.x / W, ( q.y - 0.2 ) / 1.92 ), lod );
  if ( q.y > 0.2 && q.y < 2.12 ) p = mix( p, m.rgb, m.a );
  return p * lc * 0.85;
#else
  float H = 3.1, D = 5.0;
  float tx = ( d.x > 0.0 ? W - q.x : - q.x ) / ( d.x > 0.0 ? max( d.x, 0.0001 ) : min( d.x, - 0.0001 ) );
  float ty = ( d.y > 0.0 ? H - q.y : - q.y ) / ( d.y > 0.0 ? max( d.y, 0.0001 ) : min( d.y, - 0.0001 ) );
  float t = min( D, min( tx, ty ) ); vec3 h = q + d * t; vec3 c;
  if ( ty == t ) c = d.y > 0.0 ? vec3( 0.5 ) + 3.0 * step( abs( fract( h.x / 1.6 + 0.2 ) - 0.5 ), 0.07 ) * step( abs( fract( h.z / 1.7 ) - 0.5 ), 0.36 )
    : mix( vec3( 0.36, 0.33, 0.29 ), vec3( 0.2, 0.12, 0.07 ), step( 0.5, r.y ) ) * ( 0.88 + 0.14 * step( 0.5, fract( ( floor( h.x / 0.6 ) + floor( h.z / 0.6 ) ) * 0.5 ) ) );
  else c = inside( kind, 0.0, vec2( t == D ? h.x / W : fract( ( d.x > 0.0 ? - 0.1 - h.z : 0.7 + h.z ) / 6.2 ), h.y / H ), lod ).rgb * ( t == D ? 1.0 : 0.8 );
  c *= 1.0 - 0.055 * t;
  float tc = 2.7; vec3 k = q + d * tc;
  if ( tc < t && k.y < 1.92 ) {
    // (where it stands it darkens the floor behind it a little)
    vec4 m = inside( kind, 1.0, vec2( k.x / W, k.y / 1.92 ), lod ); c = mix( c, m.rgb * 0.92, smoothstep( 0.3, 0.7, m.a ) );
  }
  float tw = 0.5; k = q + d * tw; float ground = 0.3;
  if ( tw < t && k.y > ground && k.y < ground + 1.55 ) { vec4 m = inside( kind, 2.0, vec2( k.x / W, ( k.y - ground ) / 1.55 ), lod ); c = mix( c, m.rgb * 1.05, smoothstep( 0.3, 0.7, m.a ) ); }
  return c * lc * ( 0.62 + 0.42 * smoothstep( 0.0, H, h.y ) );
#endif
}
`;

const MAIN = /* glsl */ `
vec3 fN = normalize( vWN );
bool roof = abs( fN.y ) > 0.5;
bool xFace = abs( fN.x ) > 0.5;
float faceW = xFace ? vTA.w : vTA.z;
float along = xFace ? vWP.z - vTA.y : vWP.x - vTA.x; // metres, left to right as you look at it
if ( xFace ? fN.x > 0.0 : fN.z < 0.0 ) along = faceW - along;
vec3 fT = roof ? vec3( 1.0, 0.0, 0.0 ) : cross( vec3( 0.0, 1.0, 0.0 ), fN );
vec3 fB = roof ? vec3( 0.0, 0.0, - 1.0 ) : vec3( 0.0, 1.0, 0.0 );
vec2 tuv = ( roof ? vWP.xz * 0.6 : vec2( along, vWP.y ) ) / uTile;
vec3 wall = texture2D( tDiff, tuv ).rgb;
#if STYLE == 0
wall *= uAvg * vTint;
#else
wall = dot( wall, vec3( 0.2126, 0.7152, 0.0722 ) ) * uAvg.x * vTint;
#endif
vec3 arm = texture2D( tArm, tuv ).rgb;
vec3 nm = texture2D( tNor, tuv ).xyz * 2.0 - 1.0;
vec3 alb = wall; vec3 fEmis = vec3( 0.0 ); vec3 flatN = fN;
float fRough = clamp( arm.g * 1.05, 0.35, 1.0 ), fMetal = 0.0, fNs = 1.0, fAo = arm.r;
float seed = vInfo.x;
if ( roof ) {
  // tar paper and gravel, its strips showing, rain standing here and there
  float g = fn( vWP.xz * 14.0 ) * 0.5 + fn( vWP.xz * 45.0 ) * 0.5;
  alb = mix( vec3( 0.055, 0.056, 0.06 ), vec3( 0.13, 0.125, 0.115 ), g * step( 0.4, fh( vec2( seed, 3.0 ) ) ) );
  alb *= 0.8 + 0.3 * fn( vWP.xz * 0.35 );
  alb *= 1.0 - 0.35 * band( fract( vWP.x / 1.1 ) * 1.1, 0.0, 0.05, 0.03 );
  float pool = smoothstep( 0.62, 0.68, fn( vWP.xz * 0.23 + seed ) );
  fRough = mix( 0.92, 0.06, pool ); fNs = 1.0 - pool; alb *= 1.0 - 0.45 * pool;
} else {
  vec3 ray = normalize( vWP - cameraPosition );
  vec3 d = vec3( dot( ray, fT ), ray.y, max( 0.03, - dot( ray, fN ) ) );
  vec2 dp = clamp( d.xy / d.z, - 9.0, 9.0 ); // metres sideways for each metre inwards
  float px = max( 0.004, 0.7 * ( fwidth( along ) + fwidth( vWP.y ) ) );
  float faceId = xFace ? ( fN.x > 0.0 ? 1.0 : 2.0 ) : ( fN.z > 0.0 ? 3.0 : 4.0 );
  float tall = vTB.y - vTB.x, y = vWP.y - vTB.x;
  bool street = vTB.x < 1.0 && STYLE != 4;
  float G = street ? min( 4.4, tall ) : 0.0; // the shops' share of the height
  float rows = max( 1.0, floor( ( tall - G - 0.7 ) / vTB.z ) ), fh1 = ( tall - G - 0.7 ) / rows;
#if STYLE == 3
  float edge = 0.12;
#else
  float edge = 0.55;
#endif
  float inner = faceW - edge * 2.0;
  bool on = false, pane = false; vec2 S = vec2( 1.0 ), p = vec2( - 1.0 ); vec4 r = vec4( 0.0 ); float sill = 0.0;
  bool low = street && y < G;
#if STYLE == 4
  // a shed: great doors that roll up, a strip of windows under the roof
  float cols = max( 1.0, floor( inner / vTB.w + 0.5 ) ), cw = inner / cols; vec2 cell = vec2( floor( ( along - edge ) / cw ), 0.0 );
  float fx = ( along - edge ) - cell.x * cw; float door = step( fh( cell + seed + faceId ), 0.6 );
  if ( door > 0.5 && fx > cw * 0.15 && fx < cw * 0.85 && y < min( 4.2, tall * 0.55 ) ) {
    float s = fract( y / 0.11 ); alb = mix( vec3( 0.22, 0.24, 0.25 ), vec3( 0.32, 0.17, 0.1 ), step( 0.6, fh( cell + 2.0 ) ) ) * ( 0.7 + 0.45 * smoothstep( 0.0, 0.5, s ) * smoothstep( 1.0, 0.8, s ) );
    alb *= 0.75 + 0.35 * fn( vec2( along * 3.0, y * 0.7 ) ); fRough = 0.5; fMetal = 0.4; fNs = 0.0; fAo = 1.0;
  }
  S = vec2( cw * ( uWin.y - uWin.x ), tall * ( uWin.w - uWin.z ) ); p = vec2( fx - cw * uWin.x, y - tall * uWin.z );
  if ( along < edge || along > faceW - edge ) p = vec2( - 1.0 );
#else
  float cols = max( 1.0, floor( inner / vTB.w + 0.5 ) ), cw = inner / cols;
  vec2 cell = vec2( floor( ( along - edge ) / cw ), floor( ( y - G ) / fh1 ) );
  if ( ! low && cell.x >= 0.0 && cell.x < cols && cell.y < rows ) {
    vec2 o = vec2( edge + cell.x * cw, G + cell.y * fh1 );
    S = vec2( cw * ( uWin.y - uWin.x ), fh1 * ( uWin.w - uWin.z ) ); p = vec2( along, y ) - o - vec2( cw * uWin.x, fh1 * uWin.z );
    sill = fh1 * uWin.z;
  }
#endif
  // rain has run down from the sills, and soot lies under them
  float run = fn( vec2( along * 5.0 + seed, y * 0.35 ) ) * fn( vec2( along * 1.3, y * 0.12 + seed ) );
  float grime = 1.0 - 0.45 * run - 0.28 * smoothstep( 5.0, 0.0, vWP.y ) - 0.22 * smoothstep( 1.6, 0.0, tall - y );
  if ( ! ( STYLE == 3 ) ) grime -= 0.25 * smoothstep( 0.9, 0.0, - p.y ) * step( p.y, 0.0 ) * step( 0.0, p.x ) * step( p.x, S.x ) * fn( vec2( along * 9.0, 1.0 ) );
#if STYLE == 0
  // lintel and sill of pale stone
  float stone = max( band( p.y, S.y, S.y + 0.2, px ) * band( p.x, - 0.14, S.x + 0.14, px ), band( p.y, - 0.1, 0.0, px ) * band( p.x, - 0.09, S.x + 0.09, px ) );
  if ( ! low ) { alb = mix( alb, vec3( 0.42, 0.39, 0.34 ) * ( 0.8 + 0.3 * fn( vec2( along, y ) * 6.0 ) ), stone ); fNs = 1.0 - stone * 0.8; }
#elif STYLE == 1
  // joints of the panels, floor by floor
  float jo = max( band( fract( ( y - G ) / fh1 ) * fh1, 0.0, 0.035, px ), band( fract( ( along - edge ) / ( cw * 2.0 ) ) * cw * 2.0, 0.0, 0.025, px ) );
  if ( ! low ) alb *= 1.0 - 0.5 * jo; alb *= 0.94 + 0.12 * fh( floor( vec2( ( along - edge ) / ( cw * 2.0 ), ( y - G ) / fh1 ) ) );
#elif STYLE == 2
  if ( ! low ) { float jo = band( fract( ( along - edge ) / cw + 0.5 / cw * 0.02 ) * cw, 0.0, 0.03, px ); alb *= 1.0 - 0.4 * jo; }
#endif
  alb *= max( 0.3, grime );
  if ( ! low && all( greaterThan( p, vec2( 0.0 ) ) ) && all( lessThan( p, S ) ) ) {
    r = vec4( fh( cell + seed * 13.7 + faceId * 7.1 ), fh( cell * 1.31 + seed + faceId ), fh( cell * 2.7 - seed * 3.3 ), fh( cell * 1.9 + seed * 5.0 + 2.0 ) );
    vec2 q = p + dp * uDeep; vec2 b = step( vec2( 0.0 ), dp ) * S;
#ifdef PLAIN
    q = p;
#endif
    if ( all( greaterThan( q, vec2( 0.0 ) ) ) && all( lessThan( q, S ) ) ) pane = true;
    else {
      // the side of the opening
      vec2 t2 = ( b - p ) / ( abs( dp ) + 0.0001 ) * sign( dp ); bool side = t2.x < t2.y; float t = min( t2.x, t2.y );
      flatN = side ? - sign( dp.x ) * fT : vec3( 0.0, - sign( dp.y ), 0.0 ); fNs = 0.0;
      alb = mix( wall, vec3( 0.36, 0.34, 0.3 ), STYLE == 0 ? 0.6 : 0.2 ) * ( side ? 0.7 : dp.y > 0.0 ? 0.45 : 1.15 ); fAo = 1.0 - 0.75 * t / uDeep;
    }
    if ( pane ) {
      vec2 e = min( q, S - q );
#if STYLE == 3
      float bars = 1.0 - band( q.x, 0.035, S.x - 0.035, px ) * band( q.y, 0.03, S.y - 0.03, px );
#elif STYLE == 2
      float bars = 1.0 - band( q.x, 0.06, S.x - 0.06, px ) * band( q.y, 0.06, S.y - 0.06, px );
#else
      float bars = 1.0 - band( e.x, 0.06, 9.0, px ) * band( e.y, 0.06, 9.0, px );
      float kind = fh( vec2( seed, 9.0 ) );
      if ( kind < 0.5 ) bars = max( bars, band( q.y, S.y * 0.5 - 0.025, S.y * 0.5 + 0.025, px ) ); // a sash that slides up
      else bars = max( bars, band( q.x, S.x * 0.5 - 0.03, S.x * 0.5 + 0.03, px ) );
      if ( kind > 0.75 ) bars = max( bars, band( q.y, S.y * 0.72 - 0.02, S.y * 0.72 + 0.02, px ) );
#endif
      // lights go on by the room, in offices by the floor
#if STYLE == 2 || STYLE == 3
      float g3 = fh( vec2( floor( cell.x / ( 4.0 + floor( seed * 0.05 ) ) ), cell.y ) + seed * 3.1 + faceId );
      on = g3 < vInfo.y; vec3 lc = mix( vec3( 1.0, 0.82, 0.6 ), vec3( 0.86, 0.94, 1.0 ), step( 0.45, fh( vec2( seed, cell.y ) ) ) ); float lamp = on ? 0.55 + 0.35 * g3 : 0.0;
#else
      on = r.x < vInfo.y; vec3 lc = warmth( r.y ); float lamp = on ? 0.5 + 0.7 * r.z : 0.0;
      bool tv = on && r.w > 0.93; if ( tv ) { lc = vec3( 0.35, 0.5, 1.0 ); lamp = 0.4 + 0.22 * sin( uTime * ( 5.0 + r.x * 20.0 ) ) * sin( uTime * 3.1 + r.y * 9.0 ); }
#endif
      vec3 see = vec3( 0.0 ); lamp += 0.018;
      if ( ! on ) lc = vec3( 0.6, 0.75, 1.0 );
#ifdef PLAIN
      see = vec3( 0.55, 0.5, 0.44 ) * lc * lamp * ( 0.5 + 0.6 * q.y / S.y );
#elif STYLE == 2 || STYLE == 3
      see = office( vec3( cell.x * cw + q.x, q.y + sill, 0.0 ), vec3( dp, 1.0 ), fh1 - 0.15, vec4( g3, fh( vec2( seed, cell.y ) ), g3 * 7.0 - floor( g3 * 7.0 ), r.w ), lamp, lc );
      if ( r.w < 0.3 ) { float len = S.y * ( 0.2 + r.z * 0.7 ); if ( S.y - q.y < len ) see = mix( see, vec3( 0.5 ) * lc * lamp * ( 0.55 + 0.45 * step( 0.45, fract( q.y / 0.06 ) ) ), 0.85 ); }
#else
      see = room( vec3( q.x + cw * uWin.x, q.y + sill, 0.0 ), vec3( dp, 1.0 ), vec2( cw, fh1 - 0.12 ), r, lamp, lc );
#endif
#if STYLE < 2
      // curtains, drawn more or less, or a blind part way down
      {
        vec2 k = q + dp * 0.1; float open = r.z * 1.5; float side = min( k.x, S.x - k.x ); vec3 cloth = mix( vec3( 0.75, 0.7, 0.62 ), vec3( fh( vec2( r.y, 1.0 ) ), fh( vec2( r.y, 2.0 ) ), fh( vec2( r.y, 3.0 ) ) ) * 0.6 + 0.15, 0.45 );
        float fold = 0.72 + 0.28 * sin( k.x * 46.0 + sin( k.x * 13.0 + r.x * 9.0 ) * 2.0 );
        if ( r.w < 0.62 ) { if ( side < S.x * 0.5 * ( 1.0 - min( 1.0, open ) ) + 0.1 ) see = cloth * fold * lc * lamp * 0.62; }
        else if ( r.w < 0.85 && S.y - k.y < S.y * open * 0.55 ) see = vec3( 0.68, 0.62, 0.52 ) * lc * lamp * 0.62;
      }
#endif
      float fre = pow( 1.0 - d.z, 5.0 );
      alb = vec3( 0.012 ); fRough = 0.05; fMetal = 0.0; fNs = 0.0; fAo = 1.0;
#if STYLE == 3
      alb = vec3( 0.19, 0.24, 0.28 ); fMetal = 0.75; see *= 0.75;
#endif
      fEmis = see * ( 1.0 - 0.8 * fre );
      flatN = normalize( fN + ( fT * ( r.x - 0.5 ) + vec3( 0.0, r.y - 0.5, 0.0 ) ) * 0.022 ); // no two panes hang quite alike
      vec3 trim = STYLE > 1 ? vec3( 0.05, 0.053, 0.057 ) : mix( vec3( 0.55, 0.53, 0.48 ), vec3( 0.06, 0.055, 0.05 ), step( 0.45, fh( vec2( seed, 4.0 ) ) ) );
      alb = mix( alb, trim, bars ); fEmis *= 1.0 - bars; fRough = mix( fRough, 0.45, bars ); fMetal *= 1.0 - bars * 0.6;
    }
  }
#if STYLE == 3
  else if ( ! low ) { // the band between two floors: dark glass
    float bars = 1.0 - band( fract( ( along - edge ) / cw ) * cw, 0.035, cw - 0.035, px ); alb = mix( vec3( 0.09, 0.11, 0.13 ), vec3( 0.05 ), bars ); fRough = 0.16; fMetal = 0.7; fNs = 0.0; fAo = 1.0;
  }
#endif
  if ( low ) {
    // along the street: shops, some shut for the night, and the way in to the floors above
    float n = max( 1.0, floor( inner / 6.2 + 0.5 ) ), uw = inner / n, id = floor( ( along - edge ) / uw ); float x = along - edge - id * uw;
    r = vec4( fh( vec2( id * 3.3 + faceId, seed ) ), fh( vec2( id + 4.0, seed * 1.7 + faceId ) ), fh( vec2( id * 7.0 + faceId * 2.0, seed + 6.0 ) ), fh( vec2( id + faceId * 5.0, seed * 2.3 ) ) );
    bool in1 = along > edge && along < faceW - edge;
    float shut = step( 0.74, r.x ), hall = step( r.x, 0.1 );
    vec3 fit = mix( mix( vec3( 0.045, 0.05, 0.055 ), vec3( 0.16, 0.05, 0.035 ), step( 0.6, r.y ) ), vec3( 0.03, 0.09, 0.07 ), step( 0.82, r.y ) ); // the paint of the shop front
    float w0 = 0.3, w1 = uw - 0.3, y1 = 2.95;
    fEmis = vec3( 0.0 );
    if ( in1 && x > w0 && x < w1 && y < y1 ) {
      vec2 q0 = vec2( x - w0, y ); float W = w1 - w0; float R = 0.16; vec2 q = q0 + dp * R;
#ifdef PLAIN
      q = q0;
#endif
      if ( q.x < 0.0 || q.x > W || q.y > y1 ) { flatN = q.y > y1 ? vec3( 0.0, - 1.0, 0.0 ) : - sign( dp.x ) * fT; alb = fit * 1.3; fNs = 0.0; fRough = 0.5; fAo = 0.6; }
      else if ( shut > 0.5 ) {
        // a shutter, let down
        float s = fract( q.y / 0.085 ); alb = mix( vec3( 0.3, 0.31, 0.32 ), vec3( 0.2, 0.26, 0.3 ), r.z ) * ( 0.62 + 0.5 * smoothstep( 0.0, 0.6, s ) * smoothstep( 1.0, 0.85, s ) ) * ( 0.7 + 0.4 * fn( vec2( q.x * 2.0, q.y * 0.6 ) + r.y * 9.0 ) );
        fRough = 0.48; fMetal = 0.35; fNs = 0.0; fAo = smoothstep( - 0.1, 0.4, y1 - q.y ) * 0.5 + 0.5;
      } else {
        float dw = 1.15, dx = r.z < 0.5 ? 0.15 : W - dw - 0.15; if ( hall > 0.5 ) dx = ( W - dw ) * 0.5;
        float isDoor = step( dx, q.x ) * step( q.x, dx + dw ); float rise = mix( 0.42, 0.02, isDoor );
        float bars = 1.0 - band( q.x, 0.05, W - 0.05, px ) * band( q.y, rise + 0.05, y1 - 0.05, px );
        bars = max( bars, max( band( q.x, dx - 0.05, dx + 0.05, px ), band( q.x, dx + dw - 0.05, dx + dw + 0.05, px ) ) );
        bars = max( bars, band( q.y, 2.28, 2.36, px ) );
        float wx = isDoor > 0.5 ? 0.5 : fract( ( q.x - ( dx < W * 0.5 ? dx + dw : 0.0 ) ) / ( ( W - dw - 0.15 ) * 0.5 ) ); bars = max( bars, band( wx, 0.985, 1.0, 0.012 ) * ( 1.0 - isDoor ) );
        bars = max( bars, isDoor * band( q.x - dx, dw - 0.24, dw - 0.2, px ) * band( q.y, 0.85, 1.35, px ) ); // the handle
        vec3 lc = r.y < 0.5 ? vec3( 1.0, 0.78, 0.52 ) : r.y < 0.75 ? vec3( 1.0, 0.9, 0.76 ) : vec3( 0.86, 0.95, 1.0 );
        vec3 see = shop( vec3( q, 0.0 ), vec3( dp, 1.0 ), W, r, lc, kindOf( hall > 0.5 ? 16 : int( r.w * 16.0 ) ), px ) * ( hall > 0.5 ? 0.6 : 1.0 );
        if ( q.y < rise ) { alb = fit; fRough = 0.4; fNs = 0.0; }
        else { alb = vec3( 0.012 ); fRough = 0.04; fNs = 0.0; fEmis = see * ( 1.0 - 0.8 * pow( 1.0 - d.z, 5.0 ) ); flatN = normalize( fN + fT * ( r.x - 0.5 ) * 0.02 ); }
        alb = mix( alb, fit * 1.2, bars ); fEmis *= 1.0 - bars; fRough = mix( fRough, 0.35, bars ); fAo = 1.0;
      }
    } else if ( in1 && y > 3.02 && y < 3.8 ) {
      // the name over the door, with small lamps turned on it
      float W = uw - 0.24, sx = x - 0.12; float sh = 0.78;
      if ( sx > 0.0 && sx < W && hall < 0.5 ) {
        float n2 = floor( r.w * 16.0 ); vec2 c2 = vec2( mod( n2, 2.0 ), floor( n2 / 2.0 ) );
        float sw = min( W, sh * 7.2 ); vec2 u = vec2( clamp( ( sx - ( W - sw ) * 0.5 ) / sw, 0.004, 0.996 ), clamp( ( y - 3.02 ) / sh, 0.02, 0.98 ) );
        vec3 s = texture2D( tShop, vec2( ( c2.x + u.x ) * 0.5, 1.0 - ( c2.y + 1.0 - u.y ) / 8.0 ) ).rgb;
        alb = s * 0.8; fNs = 0.0; fRough = 0.42; fAo = 1.0;
        float spot = 0.0; for ( int i = 0; i < 3; i ++ ) spot += exp( - pow( ( sx / W - ( 0.17 + 0.33 * float( i ) ) ) * W * 0.8, 2.0 ) ) ; 
        if ( shut < 0.5 ) fEmis = s * vec3( 1.0, 0.86, 0.66 ) * ( 0.25 + 0.75 * spot * smoothstep( 0.0, 0.9, u.y ) );
        float rim = 1.0 - band( sx, 0.03, W - 0.03, px ) * band( y - 3.02, 0.03, sh - 0.03, px ); alb = mix( alb, vec3( 0.03 ), rim ); fEmis *= 1.0 - rim;
      }
    } else {
      // piers of stone between the shops
      alb = mix( wall, vec3( 0.3, 0.285, 0.26 ), STYLE == 0 ? 0.35 : 0.5 ) * max( 0.35, grime ); fNs = 0.6;
      if ( y > 3.8 ) alb *= 0.75 + 0.4 * smoothstep( 3.8, 4.2, y );
      alb *= 1.0 - 0.5 * band( y, 0.0, 0.32, px );
    }
  }
  if ( vInfo.z > 0.5 && y > tall - 1.2 ) { fEmis += vec3( 0.6, 0.8, 1.0 ) * 2.0; }
}
vec4 diffuseColor = vec4( alb, 1.0 );
`;

/** The material of one kind of building. */
export function facadeMaterial(engine, style, uTime) {
  const { mats, quality } = engine;
  const st = STYLES[style] || STYLES.concrete;
  signs ||= shopSigns();
  const size = quality === 'low' ? 0.5 : 1;
  insides ||= shopInsides(size);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const uniforms = {
    tDiff: { value: mats.texture(st.tex, 'diff') },
    tNor: { value: mats.texture(st.tex, 'nor') },
    tArm: { value: mats.texture(st.tex, 'arm') },
    tShop: { value: signs },
    tInside: { value: insides },
    uSharp: { value: Math.log2(size) },
    uWin: { value: new THREE.Vector4(...st.win) },
    uTile: { value: st.tile },
    uDeep: { value: st.deep },
    uAvg: { value: new THREE.Vector3(...AVG[st.tex].map((v) => 1 / v)) },
    uTime,
  };
  const kind = KINDS[style] ?? 1;
  const plain = quality === 'low';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aTierA; attribute vec4 aTierB; attribute vec4 aInfo; attribute vec3 aTint;
varying vec3 vWP; varying vec3 vWN; varying vec4 vTA; varying vec4 vTB; varying vec4 vInfo; varying vec3 vTint;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vWP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vWN = objectNormal;
vTA = aTierA; vTB = aTierB; vInfo = aInfo; vTint = aTint;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#define STYLE ${kind}\n${plain ? '#define PLAIN\n' : ''}#include <common>\n${HEAD}`,
      )
      .replace('#include <map_fragment>', MAIN)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
      .replace(
        '#include <normal_fragment_maps>',
        `normal = normalize( ( viewMatrix * vec4( normalize( fT * nm.x * fNs + fB * nm.y * fNs + flatN * mix( 1.0, nm.z, fNs ) ), 0.0 ) ).xyz );`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fEmis;')
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse *= fAo; reflectedLight.indirectSpecular *= fAo;',
      );
  };
  m.customProgramCacheKey = () => `ss-facade-${kind}-${plain}`;
  return m;
}
