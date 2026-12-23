// The sky, its clouds and the far range, on one sheet behind everything. The pictures hold light, not colour
// (see bake/range.mjs); the colours are the hour's.
import { LIGHT, material } from './light.js';

export function makeSky(pics) {
  const own = {
    uRange: { value: pics.range },
    uEdge: { value: pics.edge },
    uFar: { value: pics.far },
    uCloud: { value: pics.clouds },
    uInv: { value: new THREE.Matrix4() },
    uZenith: { value: new THREE.Vector3() },
    uHorizon: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Vector3() },
    uDisc: { value: new THREE.Vector3() },
    uCloudLit: { value: new THREE.Vector3() },
    uCloudDark: { value: new THREE.Vector3() },
    uLift: { value: 0 },
    uStars: { value: 0 },
    uCover: { value: 0.86 },
    uDiscR: { value: 1 },
  };
  for (const t of [pics.range, pics.edge, pics.far, pics.clouds]) {
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
  }
  const m = material(
    /* glsl */ `
in vec3 position; uniform mat4 uInv; out vec3 vDir; uniform vec3 uCam;
void main() { gl_Position = vec4( position.xy, 1.0, 1.0 ); vec4 a = uInv * vec4( position.xy, 1.0, 1.0 ); vDir = a.xyz / a.w - uCam; }`,
    /* glsl */ `
in vec3 vDir;
${LIGHT}
uniform sampler2D uRange, uEdge, uFar, uCloud;
uniform vec3 uZenith, uHorizon, uGlow, uDisc, uCloudLit, uCloudDark; uniform float uLift, uStars, uCover, uDiscR;
void main() {
  vec3 v = normalize( vDir );
  float el = degrees( asin( clamp( v.y, -1.0, 1.0 ) ) ), az = degrees( atan( v.x, - v.z ) );
  float g = max( 0.0, dot( v, uSunDir ) );
  float e = max( 0.0, el );
  vec3 c = mix( mix( uZenith * 1.45, uHorizon, g * g * g ), uZenith, 1.0 - exp( - e / 17.0 ) );
  float halo = 0.13 * pow( g, 5.0 ) + 0.42 * pow( g, 22.0 ) + 0.9 * pow( g, 220.0 );
  c += uGlow * halo;
  float sun = smoothstep( 1.0 - 0.00016 * uDiscR, 1.0 - 0.00007 * uDiscR * ( uDiscR > 1.5 ? 1.9 : 1.0 ), dot( v, uSunDir ) );
  if ( uStars > 0.0 && el > 0.0 ) {
    vec2 q = vec2( az, el ) * 1.5; vec2 i = floor( q ), f = fract( q ) - 0.5; float h = fract( sin( dot( i, vec2( 12.99, 78.23 ) ) ) * 43758.5 );
    c += uStars * step( 0.45, h ) * smoothstep( 0.075, 0.0, length( f - ( vec2( fract( h * 91.0 ), fract( h * 37.0 ) ) - 0.5 ) * 0.7 ) ) * ( 0.3 + 2.0 * fract( h * 7.0 ) );
  }
  // clouds
  vec2 cu = vec2( ( az + 90.0 ) / 180.0, ( el + 2.0 ) / 60.0 );
  vec3 k = texture( uCloud, cu ).rgb * step( cu.y, 1.0 );
  float a = smoothstep( 1.0 - uCover, 1.55 - uCover * 0.7, k.r ) * smoothstep( 62.0, 40.0, el ) * 0.92;
  vec3 cc = uCloudDark * ( 0.45 + 0.9 * k.b ) + uCloudLit * k.g * k.g * ( 0.12 + 0.55 * pow( g, 3.0 ) + 1.5 * pow( g, 14.0 ) ) + uGlow * halo * ( 0.35 + 0.5 * k.g );
  c = mix( c, cc, a );
  c += uDisc * sun * ( 1.0 - a * 0.85 );
  // the far range
  float re = el + uLift;
  vec2 ru = vec2( cu.x, ( re + 10.0 ) / 35.0 );
  if ( ru.y < 1.0 ) {
    ru.y = max( ru.y, 0.012 );
    float edge = texture( uEdge, ru ).r;
    if ( edge > 0.004 ) {
      vec3 r = texture( uRange, ru ).rgb; float far = texture( uFar, ru ).r;
      float snow = smoothstep( 0.16, 0.56, r.b );
      vec3 alb = mix( vec3( 0.17, 0.145, 0.14 ), vec3( 0.84, 0.86, 0.93 ), snow );
      vec3 rc = alb * ( uSun * r.r * 0.66 + ( uSky * 0.95 + uBack * 0.45 ) * r.g );
      // mist lies in the valley between: thick low down, thin at the peaks
      float t = 0.05 + far * 0.42 + 2.3 * exp( - max( 0.0, re + 1.0 ) / 3.0 ) * ( 0.8 + 0.5 * texture( uNoiseT, vec2( az * 0.012 + uTime * 0.0004, re * 0.05 ) ).b );
      t = t * ( 1.0 + 0.9 * pow( g, 7.0 ) ) + 3.0 * smoothstep( -1.0, -6.0, re );
      rc = mix( airCol( normalize( vec3( v.x, max( v.y, 0.0 ), v.z ) ) ), rc, exp( - t ) );
      c = mix( c, rc, edge );
    }
  }
  outC = vec4( min( c, vec3( 40.0 ) ), 0.0 );
}`,
    own,
    { depthWrite: false, depthFunc: THREE.LessEqualDepth },
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return {
    mesh,
    look(l) {
      own.uZenith.value.copy(l.zenith);
      own.uHorizon.value.copy(l.horizon);
      own.uGlow.value.copy(l.glow);
      own.uDisc.value.copy(l.disc);
      own.uCloudLit.value.copy(l.cloudLit);
      own.uCloudDark.value.copy(l.cloudDark);
      own.uStars.value = l.stars;
      own.uCover.value = l.cloud;
      own.uDiscR.value = l.stars ? 2.1 : 1;
    },
    /** `down`: how far down the mountain you are, 0..1: the peaks grow as you sink towards the valley. */
    update(camera, down) {
      own.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      own.uLift.value = -3.2 * down;
    },
  };
}
