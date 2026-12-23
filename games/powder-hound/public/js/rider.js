// Draws the riders: the sculpted figure of bake/rider.mjs on the bones of pose.js, dressed from kit.js.
import { BONES } from './bones.js';
import { boardPicture, palette } from './kit.js';
import { GROUND } from './land.js';
import { LIGHT, material } from './light.js';
import { makeBones, solve } from './pose.js';

const NB = BONES.length;
const VERT = /* glsl */ `
in vec3 position; in vec3 normal; in vec2 what; in vec4 bone, share;
uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uBone[ ${NB * 3} ]; uniform vec3 uLo, uHi; uniform float uTime, uFlap;
${GROUND}
out vec3 vW, vN, vP, vM; out vec2 vK; out float vUp; flat out float vId;
void main() {
  vec3 p = mix( uLo, uHi, position ); vP = p; vM = normal;
  float id = floor( what.x + 0.5 );
  // the wind pulls at loose cloth
  float loose = id == 0.0 ? smoothstep( 1.2, 0.9, p.y ) * 0.8 + smoothstep( 0.25, 0.5, abs( p.z ) ) * 0.6 + 0.12 : id == 1.0 ? smoothstep( 0.85, 0.3, p.y ) * smoothstep( 0.2, 0.32, p.y ) + 0.15 : 0.0;
  if ( loose > 0.0 && uFlap > 0.0 ) {
    float t = uTime * 24.0;
    p += normal * uFlap * loose * ( sin( p.y * 34.0 + t + p.z * 9.0 ) * 0.5 + sin( p.y * 61.0 - t * 1.7 + p.x * 25.0 ) * 0.3 + sin( t * 0.43 + p.z * 13.0 ) * 0.35 ) * 0.0085;
  }
  vec4 a = vec4( 0.0 ), b = a, c = a; ivec4 q = ivec4( bone + 0.5 ) * 3;
  for ( int i = 0; i < 4; i ++ ) { a += uBone[ q[ i ] ] * share[ i ]; b += uBone[ q[ i ] + 1 ] * share[ i ]; c += uBone[ q[ i ] + 2 ] * share[ i ]; }
  vec4 h = vec4( p, 1.0 );
  vW = vec3( dot( a, h ), dot( b, h ), dot( c, h ) );
  vN = vec3( dot( a.xyz, normal ), dot( b.xyz, normal ), dot( c.xyz, normal ) );
  vK = what; vId = id; vUp = vW.y - groundH( vec2( vW.x, - vW.z ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
}`;
const FRAG = /* glsl */ `
in vec3 vW, vN, vP, vM; in vec2 vK; in float vUp; flat in float vId;
${LIGHT}
uniform vec3 uPal[ 12 ]; uniform float uDust, uGone; uniform sampler2D uBoard;
float line( float x, float w ) { float f = fwidth( x ); return smoothstep( w + f, w - f * 0.2, abs( x ) ); }
void main() {
  if ( uGone > 0.0 && ign( gl_FragCoord.xy + 9.0 ) < uGone ) discard;
  int id = int( vId + 0.5 );
  vec3 d = vW - uCam; float dist = length( d ); vec3 v = d / dist;
  vec3 g = normalize( vN ), n = g; if ( dot( n, v ) > 0.25 ) n = g = normalize( g - v * dot( g, v ) * 1.3 );
  float ao = vK.y / 255.0; ao = ao * ao * 0.5 + ao * 0.5;
  vec3 P = vP; float az = abs( P.z );
  vec3 alb = uPal[ 0 ], spec = vec3( 0.04 ); float gloss = 12.0, soft = 0.3, shine = 0.25, fine = 1.0, wrinkle = 0.0;
  // which way of looking at the cloth fits its surface
  vec3 w3 = abs( vM ); vec2 uv = w3.x > w3.z ? ( w3.x > w3.y ? P.zy : P.xz ) : ( w3.z > w3.y ? P.xy : P.xz );
  float seam = 0.0, trim = 0.0;
  if ( id == 0 ) { // the shell jacket
    float yoke = P.y - 1.415 - 0.05 * smoothstep( 0.05, 0.2, az ) + 0.03 * step( 0.0, P.x );
    float arm = smoothstep( 0.2, 0.24, az );
    float hood = smoothstep( -0.045, -0.06, P.x ) * step( 1.455, P.y ) * step( az, 0.16 );
    float top = max( step( 0.0, yoke ) * step( az, 0.34 ), max( hood, step( 1.52, P.y ) ) );
    alb = mix( uPal[ 0 ], uPal[ 1 ], top );
    seam = line( yoke, 0.0022 ) * step( az, 0.35 ) + line( az - 0.012, 0.0014 ) * step( 0.02, P.x ) * step( P.y, 1.5 );
    seam += line( P.y - 1.2 - 0.3 * abs( az - 0.1 ), 0.0014 ) * ( 1.0 - arm ) * 0.7 + line( P.x + 0.012, 0.0014 ) * ( 1.0 - arm ) * step( P.y, 1.4 ) * 0.7;
    trim = line( az - 0.485, 0.006 ) * arm;
    if ( P.x > 0.1 && abs( P.z - 0.006 ) < 0.0055 && P.y > 0.9 ) { alb = uPal[ 6 ] * 0.35; gloss = 60.0; }
    // a patch on the sleeve and one on the chest
    vec2 e = vec2( ( P.z + 0.085 ) / 0.034, ( P.y - 1.3 ) / 0.021 ); if ( P.x > 0.08 && max( abs( e.x ), abs( e.y ) ) < 1.0 ) { alb = max( abs( e.x ), abs( e.y ) ) > 0.86 ? uPal[ 6 ] * 0.8 : mix( uPal[ 3 ], uPal[ 11 ], step( 0.0, sin( e.x * 9.0 ) * 0.5 - e.y ) * step( -0.6, e.y ) ); }
    wrinkle = 1.0; shine = 0.5; gloss = 26.0;
  } else if ( id == 1 ) {
    alb = uPal[ 2 ]; wrinkle = 1.2; shine = 0.3; gloss = 16.0;
    float knee = smoothstep( 0.03, 0.07, P.x ) * smoothstep( 0.44, 0.47, P.y ) * smoothstep( 0.72, 0.69, P.y ); alb *= 1.0 - 0.3 * knee;
    seam = line( P.x + 0.01, 0.0014 ) + line( P.y - 0.455, 0.0014 ) * step( 0.03, P.x ) + line( P.y - 0.705, 0.0014 ) * step( 0.03, P.x );
  } else if ( id == 2 ) {
    alb = uPal[ 3 ]; gloss = 14.0; shine = 0.3; wrinkle = 0.7;
    float tape = max( line( P.y - 1.15 - ${0.035}, 0.0095 ), max( line( P.y - 1.387, 0.0095 ), line( az - 0.07, 0.0095 ) * step( P.y, 1.245 ) ) ) * step( P.x, -0.12 );
    alb = mix( alb, alb * 1.9 + 0.012, tape ); fine = 1.0 + tape;
    seam = line( P.y - 1.347, 0.0022 ) * step( P.x, -0.14 );
    trim = line( P.y - 1.29, 0.004 ) * step( P.x, -0.2 ) * step( az, 0.045 );
    vec2 e = vec2( P.z / 0.036, ( P.y - 1.235 ) / 0.02 ); if ( P.x < -0.28 && dot( e, e ) < 1.0 ) { alb = dot( e, e ) > 0.74 ? uPal[ 6 ] * 0.7 : uPal[ 1 ]; }
  } else if ( id == 3 ) { alb = uPal[ 4 ]; gloss = 90.0; shine = 0.9; spec = vec3( 0.045 ); soft = 0.12; fine = 0.0;
    float s = line( abs( az - 0.052 + 0.1 * ( P.x - 0.02 ) ) , 0.0035 ); alb = mix( alb, uPal[ 10 ], s * step( 1.74, P.y ) * 0.9 );
  } else if ( id == 4 ) { fine = 0.0; }
  else if ( id == 5 ) { alb = P.x > 0.075 ? uPal[ 3 ] * 0.8 : mix( uPal[ 1 ], uPal[ 3 ], step( 0.004, abs( P.y - 1.723 + P.x * 0.12 ) ) ); gloss = 30.0; }
  else if ( id == 6 ) { alb = P.y > 1.45 ? uPal[ 3 ] * 1.1 : uPal[ 7 ]; gloss = 20.0; shine = P.y > 1.45 ? 0.1 : 0.5; soft = 0.35; seam = P.y > 1.45 ? 0.0 : line( az - 0.575, 0.003 ); }
  else if ( id == 7 ) { alb = uPal[ 8 ]; gloss = 30.0; shine = 0.5; float lace = step( 0.0, P.x ) * step( min( abs( P.z - 0.27 ), abs( P.z + 0.27 ) ), 0.02 ); alb = mix( alb, uPal[ 6 ] * 0.5, lace * step( 0.55, fract( P.y * 55.0 ) ) ); if ( P.y < 0.066 ) alb *= 0.6; }
  else if ( id == 8 ) { alb = uPal[ 3 ] * 0.9 + 0.004; gloss = 50.0; shine = 0.7; fine = 0.4; }
  else { // the board: top, base and steel edge
    float side = sign( vM.y ); vec2 b = vec2( P.x / 0.152 * 0.5 + 0.5, P.z / 0.78 * 0.5 + 0.5 );
    float ink = texture( uBoard, vec2( ( b.x + ( side < 0.0 ? 1.0 : 0.0 ) ) * 0.5, b.y ) ).r;
    alb = side < 0.0 ? mix( uPal[ 10 ], uPal[ 11 ], ink ) : mix( uPal[ 9 ], uPal[ 10 ], ink * 0.85 );
    if ( abs( vM.y ) < 0.8 ) { alb = vec3( 0.35, 0.36, 0.38 ); spec = vec3( 0.5 ); }
    gloss = 120.0; shine = 1.0; fine = 0.0;
  }
  float near = 1.0 - smoothstep( 4.0, 16.0, dist );
  // creases too small for the sculpture, then the weave itself
  if ( wrinkle > 0.0 ) {
    vec4 a = texture( uNoiseT, uv * vec2( 1.1, 2.4 ) ), b = texture( uNoiseT, uv.yx * vec2( 3.7, 2.1 ) + 0.4 );
    vec3 t = normalize( cross( g, vec3( 0.13, 0.98, 0.2 ) ) ), u = cross( g, t );
    n = normalize( n + ( t * ( a.b - 0.5 ) + u * ( b.b - 0.5 ) * 1.2 ) * 0.62 * wrinkle );
    alb *= 0.86 + 0.28 * b.a; ao *= 0.86 + 0.28 * a.b;
  }
  if ( fine > 0.0 && near > 0.0 ) { vec2 q = uv * 640.0; float k = near * ( 1.0 - smoothstep( 0.5, 2.0, max( fwidth( q.x ), fwidth( q.y ) ) ) ); alb *= 1.0 + 0.2 * fine * k * ( sin( q.x * 3.1416 ) * sin( q.y * 3.1416 ) ); }
  alb = mix( alb, alb * 0.3, min( 1.0, seam ) * 0.8 ); alb = mix( alb, uPal[ 6 ], min( 1.0, trim ) );

  float s = lit( vW + g * 0.012, g, vUp );
  float nl = dot( n, uSunDir );
  vec3 sun = uSun * s * sat( ( nl + soft * 0.4 ) / ( 1.0 + soft * 0.4 ) );
  // the snow all round throws light back up
  vec3 up = ( uSun * 0.2 + uSky * 0.55 ) * sat( 0.55 - 0.45 * n.y );
  vec3 amb = skyLight( n ) * ao + up * ao;
  float nv = sat( - dot( n, v ) ); float rim = pow( 1.0 - nv, 4.0 );
  vec3 c;
  if ( id == 4 ) { // the mirrored lens: the whole sky in it
    vec3 r = reflect( v, normalize( mix( n, normalize( vec3( n.x, n.y * 0.5, n.z ) ), 0.3 ) ) );
    vec3 sky = r.y > 0.0 ? mix( airCol( r ), uSky * 1.7, sat( r.y * 1.4 ) ) : mix( airCol( r ), ( uSun * 0.3 + uSky ) * 0.7, sat( - r.y * 7.0 ) );
    c = sky * mix( uPal[ 5 ], vec3( 1.0 ), 0.15 + 0.85 * rim ) * 0.85 + uSun * s * pow( max( 0.0, dot( r, uSunDir ) ), 260.0 ) * 6.0 + 0.004;
  } else {
    c = alb * ( sun + amb );
    vec3 h = normalize( uSunDir - v ); float nh = sat( dot( n, h ) );
    c += uSun * s * sat( nl * 4.0 ) * pow( nh, gloss ) * shine * spec * ( gloss + 6.0 ) * 0.11;
    vec3 r = reflect( v, n ); c += mix( airCol( r ), uSky, sat( r.y ) ) * ( spec * 0.6 + rim * 0.2 ) * shine * ao * 0.8;
    // light through thin cloth and off its fuzz
    if ( id < 3 || id == 6 ) c += alb * uSun * s * rim * 0.7 + skyLight( - v ) * rim * 0.05;
  }
  // snow: packed round the feet, thrown over the trousers, a dusting on whatever faces up
  if ( id != 4 ) {
    vec4 f = texture( uSnowT, uv * 3.3 ), f2 = texture( uNoiseT, uv * 1.9 + 0.2 );
    float low = smoothstep( 0.98, 0.1, P.y ) * 0.56 + ( id == 7 || id == 8 ? 0.2 : 0.0 );
    if ( id == 9 ) low = vM.y > 0.0 ? 0.62 + 0.3 * smoothstep( 0.1, 0.5, abs( az - 0.25 ) ) : 0.16;
    float a = ( low + 0.24 * sat( g.y ) ) * uDust;
    float k = smoothstep( 0.0, 0.16, a - ( f.b * 0.55 + f2.b * 0.5 ) + 0.12 );
    float speck = step( 0.84 - 0.12 * uDust * low, texture( uNoiseT, uv * 9.0 ).r ) * uDust * 0.6;
    k = max( k, speck * step( float( id ), 3.5 ) );
    if ( k > 0.0 ) c = mix( c, snowLit( normalize( g + vec3( 0.0, 0.3, 0.0 ) ), v, s, ao, vW, max( dist, 14.0 ) ), k * 0.92 );
  }
  outC = vec4( inAir( c, vW ), 1.0 );
}`;

export function makeRiders(lay, files) {
  const ground = { uH: lay.uH, uFH: lay.uFH };
  const board = { value: boardPicture() };
  const shapes = [0, 1].map((l) => {
    const g = new THREE.BufferGeometry();
    const add = (n, k, size, norm) =>
      g.setAttribute(n, new THREE.BufferAttribute(files[`${l}.${k}`].data, size, norm));
    add('position', 'pos', 3, true);
    add('normal', 'nor', 3, true);
    add('what', 'what', 2, false);
    add('bone', 'bone', 4, false);
    add('share', 'share', 4, true);
    g.setIndex(new THREE.BufferAttribute(files[`${l}.idx`].data, 1));
    const p = files[`${l}.pos`];
    return { g, lo: new THREE.Vector3(...p.lo), hi: new THREE.Vector3(...p.hi) };
  });
  const cv = VERT.replace(
    'projectionMatrix * viewMatrix * vec4( vW, 1.0 )',
    'uShM * vec4( vW, 1.0 )',
  ).replace('uniform mat4 viewMatrix', 'uniform mat4 uShM, viewMatrix');
  return {
    shapes,
    /** A rider of their own: a mesh to look at, one that throws the shadow, and bones to move. */
    make(kit = 'hound', { fine = true } = {}) {
      const B = makeBones();
      const u = {
        ...ground,
        uBone: { value: B.out },
        uPal: { value: palette(kit) },
        uDust: { value: 0.5 },
        uFlap: { value: 0 },
        uGone: { value: 0 },
        uBoard: board,
      };
      const parts = shapes.map((s) => {
        const o = { ...u, uLo: { value: s.lo }, uHi: { value: s.hi } };
        const m = new THREE.Mesh(s.g, material(VERT, FRAG, o));
        m.frustumCulled = false;
        m.visible = false;
        return m;
      });
      const s = shapes[1];
      const cast = new THREE.Mesh(
        s.g,
        material(
          cv,
          `void main() { outC = vec4( 1.0 ); }`,
          { ...u, uLo: { value: s.lo }, uHi: { value: s.hi } },
          { side: THREE.DoubleSide },
        ),
      );
      cast.frustumCulled = false;
      parts[fine ? 0 : 1].visible = true;
      return {
        B,
        u,
        meshes: parts,
        cast,
        /** near: draw the finer sculpture. */
        near(yes, seen = true) {
          parts[0].visible = seen && yes;
          parts[1].visible = seen && !yes;
          cast.visible = seen;
        },
        dress: (id) => palette(id).forEach((c, i) => u.uPal.value[i].copy(c)),
        pose: (o, pos, rot) => solve(B, o, pos, rot),
        dispose() {
          for (const m of [...parts, cast]) m.material.dispose();
        },
      };
    },
    dispose() {
      for (const q of shapes) q.g.dispose();
      board.value.dispose();
    },
  };
}
