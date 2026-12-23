// The light and air every surface of a track shares, added to the materials of real.js (see REAL.init):
//   - the sun's shadow of the whole country, drawn once into one big depth picture (sunMap), so a hill or a
//     wood a kilometre away throws its shadow at no cost per frame; near the rider the usual sharp shadow
//     map takes over
//   - the dark of the tunnels, worked out per pixel from the track's field (see land.js), so riders, road and
//     walls go dark inside while the world outside stays bright
//   - haze that glows towards the sun
/* global REAL */

const V3 = THREE.Vector3;
const blank = (r, g, b, a) => {
  const t = new THREE.DataTexture(new Float32Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};
export const NO_FIELD = blank(500, 0, -200, 500);

export const AIR = {
  // distance to the middle of the road, height of the road, metres into a tunnel (negative outside),
  // distance to the river; seen from above
  field: { value: NO_FIELD },
  box: { value: new V3(0, 0, 0) }, // its middle (x, z) and 1 / its size
  sun: { value: null },
  sunM: { value: new THREE.Matrix4() },
  sunK: { value: new THREE.Vector4(0, 0, 0, 0) }, // width, height, on, how far the sharp shadows reach
  sunAt: { value: new V3() }, // the middle of the sharp shadows
  sunDir: { value: new V3(0, 1, 0) },
  hazeSun: { value: new THREE.Color(0, 0, 0) },
  tube: { value: new THREE.Vector4(0.1, 0.1, 0.11, 0) }, // light left deep in a tunnel; how lit its lamps look in shiny things
};
{
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  AIR.sun.value = t;
}

const HEAD = /* glsl */ `
uniform highp sampler2D jrField; uniform vec3 jrBox;
uniform highp sampler2D jrSun; uniform mat4 jrSunM; uniform vec4 jrSunK; uniform vec3 jrSunAt, jrSunDir, jrHazeSun; uniform vec4 jrTube;
vec4 jrF; float jrCov;
void jrLook() {
  jrF = texture2D( jrField, ( vRlW.xz - jrBox.xy ) * jrBox.z + 0.5 );
  jrCov = smoothstep( -3.0, 24.0, jrF.b ) * step( jrF.r, 19.4 ) * step( vRlW.y - jrF.g, 14.6 );
}
float jrSunlit( vec3 n ) {
  if ( jrSunK.z < 0.5 ) return 1.0;
  float nd = max( 0.0, dot( n, jrSunDir ) );
  // where the sharp shadows are, only what is far off counts here (its shadow has gone soft by then)
  float nearBy = 1.0 - smoothstep( jrSunK.w * 0.72, jrSunK.w * 0.95, distance( vRlW, jrSunAt ) );
  vec3 w = vRlW + n * ( 0.9 - 0.5 * nd ) + jrSunDir * ( nearBy * 9.0 );
  vec3 q = ( jrSunM * vec4( w, 1.0 ) ).xyz;
  if ( q.x < 0.001 || q.y < 0.001 || q.x > 0.999 || q.y > 0.999 || q.z > 1.0 ) return 1.0;
  vec2 t = q.xy * jrSunK.xy - 0.5; vec2 f = fract( t ); ivec2 i = ivec2( floor( t ) );
  float z = q.z - 0.0006;
  vec4 d = vec4( texelFetch( jrSun, i, 0 ).r, texelFetch( jrSun, i + ivec2( 1, 0 ), 0 ).r, texelFetch( jrSun, i + ivec2( 0, 1 ), 0 ).r, texelFetch( jrSun, i + ivec2( 1, 1 ), 0 ).r );
  d = step( vec4( z ), d );
  return mix( mix( d.x, d.y, f.x ), mix( d.z, d.w, f.x ), f.y );
}
`;
const LIGHT = /* glsl */ `
{
  float jrS = jrCov > 0.99 ? 0.0 : jrSunlit( inverseTransformDirection( geometry.normal, viewMatrix ) );
  jrS *= 1.0 - jrCov;
  reflectedLight.directDiffuse *= jrS; reflectedLight.directSpecular *= jrS;
  vec3 jrK = mix( vec3( 1.0 ), jrTube.rgb, jrCov );
  #if defined( RE_IndirectDiffuse )
    irradiance *= jrK;
  #endif
  #if defined( RE_IndirectSpecular )
    iblIrradiance *= jrK; radiance *= jrK * mix( 1.0, 0.7, jrCov );
    #ifdef JR_SHINY
    if ( jrTube.a > 0.0 && rlLampBox.w > 0.0 ) {
      // lamps overhead seen again in whatever is shiny: where the reflected line of sight meets their height
      vec3 jrR = reflect( normalize( vRlW - cameraPosition ), inverseTransformDirection( normal, viewMatrix ) );
      float jrT = ( jrF.g + mix( 9.5, 11.5, step( 0.5, jrCov ) ) - vRlW.y ) / max( 0.02, jrR.y );
      if ( jrR.y > 0.02 && jrT < 220.0 ) {
        vec3 jrL = rlLampAt( vRlW.xz + jrR.xz * jrT );
        radiance += jrL * jrL * jrTube.a * ( 1.0 - material.roughness ) * exp( - jrT * 0.012 );
      }
    }
    #endif
  #endif
}
`;
const FOG = /* glsl */ `
#ifdef FOG_EXP2
{
  float jrD = 1.0 - exp( - pow( vFogDepth * fogDensity, 1.35 ) );
  #ifdef JR_OWN_HAZE
  vec3 jrV = JR_OWN_HAZE;
  #else
  jrD *= 1.0 - 0.93 * jrCov;
  vec3 jrV = normalize( vRlW - cameraPosition );
  #endif
  float jrG = max( 0.0, dot( jrV, jrSunDir ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + jrHazeSun * ( jrG * jrG * jrG * 0.35 + pow( jrG, 24.0 ) * 0.65 ), jrD );
}
#endif
`;
const give = (sh) => {
  const u = sh.uniforms;
  u.jrField = AIR.field;
  u.jrBox = AIR.box;
  u.jrSun = AIR.sun;
  u.jrSunM = AIR.sunM;
  u.jrSunK = AIR.sunK;
  u.jrSunAt = AIR.sunAt;
  u.jrSunDir = AIR.sunDir;
  u.jrHazeSun = AIR.hazeSun;
  u.jrTube = AIR.tube;
};
/** What REAL.patch adds to every material here (REAL.init({ more })). */
export function more(sh, o, m) {
  give(sh);
  const shiny = o.wet || o.puddles || m.userData.shiny;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>\n', `#include <common>\n${shiny ? '#define JR_SHINY\n' : ''}`)
    .replace('void main() {', `${HEAD}\nvoid main() {\n  jrLook();`)
    .replace('#include <lights_fragment_end>', `${LIGHT}\n#include <lights_fragment_end>`)
    .replace('#include <fog_fragment>', FOG);
}
/** The same haze for a shader of your own (one that has `fog: true` and the fog chunks). `way`: GLSL for the
 *  direction from the eye to the point, in the world. */
export function haze(m, way) {
  give(m);
  m.vertexShader = m.vertexShader
    .replace('void main()', 'varying vec3 vJrW;\nvoid main()')
    .replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>\nvJrW = ${way || 'transpose( mat3( viewMatrix ) ) * mvPosition.xyz'};`,
    );
  m.fragmentShader = m.fragmentShader
    .replace(
      'void main()',
      'varying vec3 vJrW; uniform vec3 jrSunDir, jrHazeSun;\n#define JR_OWN_HAZE normalize( vJrW )\nvoid main()',
    )
    .replace('#include <fog_fragment>', FOG);
  return m;
}

/**
 * Draws the sun's view of everything under `roots` into the big picture. Things with userData.live (jets,
 * people that move) stay out of it. centre: x, z; half: metres from there to its edge; top: how high things reach.
 */
export function sunMap(renderer, scene, dir, { x, z, half, top = 160, low = -40, size = [4096, 2048] }) {
  dropSun();
  const [w, h] = size;
  const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  depth.minFilter = depth.magFilter = THREE.NearestFilter;
  const rt = new THREE.WebGLRenderTarget(w, h, { depthTexture: depth, type: THREE.UnsignedByteType });
  rt.texture.minFilter = rt.texture.magFilter = THREE.NearestFilter;
  rt.texture.generateMipmaps = false;
  // the box lying on the ground, as the sun sees it
  const s = Math.max(0.12, dir.y);
  const flat = Math.hypot(dir.x, dir.z);
  const cam = new THREE.OrthographicCamera(-half * 1.25, half * 1.25, 1, -1, 1, 1);
  const tall = half * 1.25 * s + ((top - low) * flat) / 2;
  Object.assign(cam, { top: tall, bottom: -tall });
  const reach = half * 1.3 * flat + (top - low) * s + 100;
  cam.position.set(x, (top + low) / 2, z).addScaledVector(dir, reach);
  cam.up.set(0, 1, 0);
  cam.lookAt(x, (top + low) / 2, z);
  cam.near = 1;
  cam.far = reach * 2;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const hidden = [];
  const solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const own = [];
  scene.traverse((o) => {
    if (!o.visible || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    const m = o.material;
    const picture = o.userData.sunPicture; // draws its own outline (woods)
    if (
      o.isMesh &&
      !o.userData.live &&
      (picture || o.userData.shade || (o.castShadow && !Array.isArray(m) && !m.alphaTest))
    ) {
      if (!picture) {
        own.push([o, m]);
        o.material = solid;
      }
    } else {
      hidden.push(o);
    }
  });
  const layer = new Map();
  for (const o of hidden) {
    layer.set(o, o.layers.mask);
    o.layers.mask = 0;
  }
  const bg = scene.background;
  const env = scene.environment;
  scene.background = null;
  scene.environment = null;
  const auto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = auto;
  scene.background = bg;
  scene.environment = env;
  for (const [o, m] of own) o.material = m;
  for (const [o, k] of layer) o.layers.mask = k;
  solid.dispose();
  AIR.sun.value = depth;
  AIR.sunK.value.set(w, h, 1, AIR.sunK.value.w);
  AIR.sunM.value
    .makeScale(0.5, 0.5, 0.5)
    .setPosition(0.5, 0.5, 0.5)
    .multiply(cam.projectionMatrix)
    .multiply(cam.matrixWorldInverse);
  dropSun.rt = rt;
}
export function dropSun() {
  if (dropSun.rt) {
    dropSun.rt.depthTexture.dispose();
    dropSun.rt.dispose();
  }
  dropSun.rt = null;
  AIR.sunK.value.z = 0;
}
