// The light and air everything stands in: sun, sky, shadows and haze, as one piece of shader code that snow, rock,
// trees, ice, rider and spray all share. That is what makes them belong to the same picture.
const C = (r, g, b) => new THREE.Vector3(r, g, b);

/** The hour of the day. Colours are linear light, not screen colours. */
export const LOOKS = {
  // the low golden sun of a winter evening
  ember: {
    az: -33, // where the sun stands: degrees right of straight down the hill, and degrees up
    el: 15.5,
    sun: C(6.1, 4.75, 3.55),
    sky: C(0.33, 0.5, 0.84), // light from above
    side: C(0.98, 0.86, 0.92), // light from low in the sky on the sun's side
    back: C(0.28, 0.42, 0.78), // and from the other side
    haze: C(0.74, 0.84, 1.18),
    hazeSun: C(4.6, 3.5, 2.5),
    zenith: C(0.5, 0.68, 1.06),
    horizon: C(1.45, 1.32, 1.42),
    glow: C(6.6, 4.6, 2.3),
    disc: C(40, 30, 18),
    cloudLit: C(5.2, 3.7, 3.1),
    cloudDark: C(0.86, 1.02, 1.42),
    cloud: 0.86,
    mist: [0.00042, 0.0075, -150, 0.00006], // how thick, how fast it thins upwards, its floor below you, everywhere
    exposure: 1,
    rays: 0.16,
    stars: 0,
    flakes: 0.35,
  },
  // a clear cold morning, the sun well up
  dawn: {
    az: 34,
    el: 23,
    sun: C(6.4, 5.5, 4.4),
    sky: C(0.42, 0.72, 1.28),
    side: C(0.9, 0.98, 1.16),
    back: C(0.36, 0.6, 1.08),
    haze: C(0.8, 1.1, 1.62),
    hazeSun: C(3.4, 2.9, 2.2),
    zenith: C(0.2, 0.5, 1.3),
    horizon: C(1.3, 1.6, 2.05),
    glow: C(5.2, 4.3, 3),
    disc: C(60, 54, 44),
    cloudLit: C(5.6, 5.1, 4.7),
    cloudDark: C(1.3, 1.55, 2),
    cloud: 0.42, // how much of the sky they cover, 0..1
    mist: [0.0003, 0.0085, -170, 0.00004],
    exposure: 0.96,
    rays: 0.1,
    stars: 0,
    flakes: 0.2,
  },
  // full moon
  moon: {
    az: -24,
    el: 18,
    sun: C(1.05, 1.3, 1.74),
    sky: C(0.085, 0.14, 0.27),
    side: C(0.13, 0.18, 0.3),
    back: C(0.06, 0.1, 0.21),
    haze: C(0.1, 0.165, 0.31),
    hazeSun: C(0.42, 0.56, 0.8),
    zenith: C(0.012, 0.024, 0.066),
    horizon: C(0.1, 0.165, 0.31),
    glow: C(0.6, 0.78, 1.1),
    disc: C(22, 24, 26),
    cloudLit: C(0.7, 0.85, 1.1),
    cloudDark: C(0.05, 0.08, 0.15),
    cloud: 0.6,
    mist: [0.00036, 0.008, -150, 0.00005],
    exposure: 1.45,
    rays: 0.1,
    stars: 1.6,
    flakes: 0.8,
  },
};

const tex1 = (r, g, b, a) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
};
export const BLACK = tex1(0, 0, 0, 0);
export const GREY = tex1(128, 128, 128, 128);

/** Shared by every material: change a value here and the whole picture follows. */
export const U = {
  uTime: { value: 0 },
  uCam: { value: C(0, 0, 0) },
  uSunDir: { value: C(0, 1, 0) },
  uSun: { value: C(1, 1, 1) },
  uSky: { value: C(1, 1, 1) },
  uSide: { value: C(1, 1, 1) },
  uBack: { value: C(1, 1, 1) },
  uHaze: { value: C(1, 1, 1) },
  uHazeSun: { value: C(1, 1, 1) },
  uMist: { value: new THREE.Vector4() },
  // the shadows of the whole mountain: how high above the ground the shade reaches (see shade.js)
  uShade: { value: BLACK },
  uShadeBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  // the sharp shadows round the rider
  uShMap: { value: BLACK },
  uShM: { value: new THREE.Matrix4() },
  uShK: { value: new THREE.Vector4(1 / 2048, 0, 0, 30) }, // one dot, middle x, middle z, how far they reach
  uSnowT: { value: GREY },
  uRockT: { value: GREY },
  uNoiseT: { value: GREY },
};

export const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`;
/** For fragment shaders: lit(), sky light and haze. */
export const LIGHT = /* glsl */ `
uniform float uTime;
uniform vec3 uCam, uSunDir, uSun, uSky, uSide, uBack, uHaze, uHazeSun;
uniform vec4 uMist, uShadeBox, uShK;
uniform mat4 uShM;
uniform sampler2D uShade, uShMap, uSnowT, uRockT, uNoiseT;
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
/** 1 in the sun, 0 in the shade. up: metres above the ground; nl: how squarely the surface faces the sun. */
float lit( vec3 w, vec3 n, float up ) {
  vec2 uv = ( vec2( w.x, - w.z ) - uShadeBox.xy ) * uShadeBox.zw;
  float s = 1.0;
  float r = distance( w.xz, uShK.yz ) / uShK.w;
  float sharp = 1.0 - smoothstep( 0.82, 0.98, r );
  if ( uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ) {
    vec4 h = texture( uShade, uv );
    s = smoothstep( -0.7, 0.9, up - h.r );
    s *= mix( smoothstep( -0.8, 1.2, up - h.g + 0.4 ), 1.0, sharp );
  }
  if ( sharp > 0.0 && s > 0.01 ) {
    vec4 q = uShM * vec4( w + n * 0.05 + uSunDir * 0.03, 1.0 );
    vec3 p = q.xyz * 0.5 + 0.5;
    if ( p.z < 1.0 ) {
      float a = ign( gl_FragCoord.xy ) * 6.2832;
      vec2 e = vec2( cos( a ), sin( a ) ) * uShK.x * 1.7;
      float z = p.z - 0.0009;
      float k = step( z, texture( uShMap, p.xy + e ).r ) + step( z, texture( uShMap, p.xy - e ).r )
        + step( z, texture( uShMap, p.xy + vec2( - e.y, e.x ) * 0.6 ).r ) + step( z, texture( uShMap, p.xy + vec2( e.y, - e.x ) * 0.6 ).r );
      s *= mix( 1.0, k * 0.25, sharp );
    }
  }
  return s;
}
/** Light from the whole sky on a surface that faces n. */
vec3 skyLight( vec3 n ) {
  float up = n.y * 0.5 + 0.5;
  vec2 f = normalize( uSunDir.xz );
  float s = dot( n.xz, f );
  vec3 around = mix( uBack, uSide, smoothstep( -0.9, 0.9, s ) );
  return mix( around * 0.72, uSky + around * 0.4, up * up );
}
vec3 airCol( vec3 v ) {
  float g = max( 0.0, dot( v, uSunDir ) );
  float low = 1.0 - 0.35 * sat( v.y * 2.5 );
  return uHaze * low + uHazeSun * ( 0.07 * g * g * g + 0.42 * pow( g, 12.0 ) + 0.6 * pow( g, 48.0 ) );
}
float airThick( vec3 d, float dist ) {
  float k = uMist.y;
  float y = d.y * k;
  float e = abs( y ) > 0.001 ? ( 1.0 - exp( - y ) ) / y : 1.0 - y * 0.5;
  return dist * ( uMist.w + uMist.x * exp( - max( -400.0, uCam.y - uMist.z ) * k ) * e );
}
vec3 inAir( vec3 c, vec3 w ) {
  vec3 d = w - uCam; float l = length( d );
  return mix( airCol( d / l ), c, exp( - airThick( d, l ) ) );
}
/** Rock, seen from three sides. Gives its colour, and turns n by its grain. */
vec3 rockAt( vec3 w, inout vec3 n, float size, float k ) {
  vec3 a = pow( abs( n ), vec3( 4.0 ) ); a /= a.x + a.y + a.z;
  vec4 x = texture( uRockT, w.zy / size ), y = texture( uRockT, w.xz / size ), z = texture( uRockT, w.xy / size );
  vec3 sx = sign( n );
  vec3 g = vec3( 0.0, x.g - 0.5, x.r - 0.5 ) * a.x + vec3( y.r - 0.5, 0.0, y.g - 0.5 ) * a.y + vec3( z.r - 0.5, z.g - 0.5, 0.0 ) * a.z;
  n = normalize( n - g * k );
  vec2 c = x.ba * a.x + y.ba * a.y + z.ba * a.z;
  vec3 col = mix( vec3( 0.085, 0.086, 0.094 ), vec3( 0.3, 0.285, 0.27 ), c.x );
  col = mix( col, vec3( 0.25, 0.185, 0.14 ), sat( c.y * 2.2 - 1.25 ) * 0.5 );
  return col * ( 0.4 + 0.8 * c.x );
}
/** Snow that is lying about in small amounts: sparkle, softness, the blue of its shade. */
vec3 snowLit( vec3 n, vec3 v, float s, float ao, vec3 w, float dist ) {
  float nl = dot( n, uSunDir );
  // light goes into snow and comes out again a little further on
  float d = sat( ( nl + 0.16 ) / 1.16 ); d = mix( d, d * d * ( 3.0 - 2.0 * d ), 0.25 );
  vec3 c = uSun * d * s * vec3( 0.86, 0.87, 0.9 );
  // even in the shade one side of a ripple looks at the bright part of the sky
  c += skyLight( n ) * ( 1.0 + 0.85 * dot( n.xz, normalize( uSunDir.xz ) ) ) * ao * vec3( 0.88, 0.93, 1.0 );
  // a low sun skims off the crust towards you
  vec3 h = normalize( uSunDir - v );
  float nh = sat( dot( n, h ) );
  float f = pow( 1.0 - sat( dot( - v, h ) ), 4.0 );
  c += uSun * s * sat( nl * 4.0 ) * ( pow( nh, 26.0 ) * 0.11 + f * pow( nh, 9.0 ) * 0.34 );
  // single crystals that catch the sun for a moment
  if ( dist < 26.0 ) {
    vec2 q = w.xz * 2.1 + w.y * 0.7;
    float a = texture( uNoiseT, q ).r * texture( uNoiseT, q * 1.37 + v.xz * 0.35 + v.y * 0.2 ).g;
    c += uSun * s * smoothstep( 0.62, 0.72, a ) * 5.0 * ( 1.0 - smoothstep( 7.0, 26.0, dist ) );
  }
  return c;
}
`;

/** Puts an hour's light into the shared values. */
export function setLook(l) {
  const a = (l.az * Math.PI) / 180;
  const e = (l.el * Math.PI) / 180;
  U.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  for (const [k, v] of [
    ['uSun', l.sun],
    ['uSky', l.sky],
    ['uSide', l.side],
    ['uBack', l.back],
    ['uHaze', l.haze],
    ['uHazeSun', l.hazeSun],
  ])
    U[k].value.copy(v);
  U.uMist.value.set(...l.mist);
}

/** A material of our own: vertex and fragment code, its own values, and the shared ones. */
export function material(vertexShader, fragmentShader, uniforms = {}, o = {}) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: HEAD + vertexShader,
    fragmentShader: `${HEAD}out vec4 outC;\n${fragmentShader}`,
    uniforms: { ...U, ...uniforms },
    ...o,
  });
}
