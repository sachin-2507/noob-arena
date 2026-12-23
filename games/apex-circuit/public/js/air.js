// The light and air every surface here shares, added to the materials of real.js (see REAL.init):
//   - the sun's shadow of the whole circuit, drawn once into one big depth picture (sunMap), so a wood or a stand
//     half a kilometre away throws its shadow at no cost per frame; near the car the usual sharp shadows take over
//   - haze that glows towards the sun
/* global REAL */

const V3 = THREE.Vector3;

export const AIR = {
  sun: { value: null },
  sunM: { value: new THREE.Matrix4() },
  sunK: { value: new THREE.Vector4(0, 0, 0, 0) }, // width, height, on, how far the sharp shadows reach
  sunAt: { value: new V3() }, // the middle of the sharp shadows
  sunDir: { value: new V3(0, 1, 0) },
  hazeSun: { value: new THREE.Color(0, 0, 0) },
};
{
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  AIR.sun.value = t;
}

const HEAD = /* glsl */ `
uniform highp sampler2D acSun; uniform mat4 acSunM; uniform vec4 acSunK; uniform vec3 acSunAt, acSunDir, acHazeSun;
float acSunlit( vec3 n ) {
  if ( acSunK.z < 0.5 ) return 1.0;
  float nd = max( 0.0, dot( n, acSunDir ) );
  // where the sharp shadows are, only what is far off counts here (its shadow has gone soft by then)
  float nearBy = 1.0 - smoothstep( acSunK.w * 0.72, acSunK.w * 0.95, distance( vRlW, acSunAt ) );
  vec3 w = vRlW + n * ( 0.9 - 0.5 * nd ) + acSunDir * ( nearBy * 9.0 );
  vec3 q = ( acSunM * vec4( w, 1.0 ) ).xyz;
  if ( q.x < 0.001 || q.y < 0.001 || q.x > 0.999 || q.y > 0.999 || q.z > 1.0 ) return 1.0;
  vec2 t = q.xy * acSunK.xy - 0.5; vec2 f = fract( t ); ivec2 i = ivec2( floor( t ) );
  float z = q.z - 0.0006;
  vec4 d = vec4( texelFetch( acSun, i, 0 ).r, texelFetch( acSun, i + ivec2( 1, 0 ), 0 ).r, texelFetch( acSun, i + ivec2( 0, 1 ), 0 ).r, texelFetch( acSun, i + ivec2( 1, 1 ), 0 ).r );
  d = step( vec4( z ), d );
  return mix( mix( d.x, d.y, f.x ), mix( d.z, d.w, f.x ), f.y );
}
`;
const LIGHT = /* glsl */ `
{
  float acS = acSunlit( inverseTransformDirection( geometry.normal, viewMatrix ) );
  reflectedLight.directDiffuse *= acS; reflectedLight.directSpecular *= acS;
}
`;
const FOG = /* glsl */ `
#ifdef FOG_EXP2
{
  float acD = 1.0 - exp( - pow( vFogDepth * fogDensity, 1.35 ) );
  #ifdef AC_OWN_HAZE
  vec3 acV = AC_OWN_HAZE;
  #else
  vec3 acV = normalize( vRlW - cameraPosition );
  #endif
  float acG = max( 0.0, dot( acV, acSunDir ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + acHazeSun * ( acG * acG * acG * 0.35 + pow( acG, 24.0 ) * 0.65 ), acD );
}
#endif
`;
const give = (sh) => {
  const u = sh.uniforms;
  u.acSun = AIR.sun;
  u.acSunM = AIR.sunM;
  u.acSunK = AIR.sunK;
  u.acSunAt = AIR.sunAt;
  u.acSunDir = AIR.sunDir;
  u.acHazeSun = AIR.hazeSun;
};
/** What REAL.patch adds to every material here (REAL.init({ more })). */
export function more(sh) {
  give(sh);
  sh.fragmentShader = sh.fragmentShader
    .replace('void main() {', `${HEAD}\nvoid main() {`)
    .replace('#include <lights_fragment_end>', `${LIGHT}\n#include <lights_fragment_end>`)
    .replace('#include <fog_fragment>', FOG);
}
/** The same haze for a shader of your own (one that has `fog: true` and the fog chunks). `way`: GLSL for the
 *  direction from the eye to the point, in the world. */
export function haze(m, way) {
  give(m);
  m.vertexShader = m.vertexShader
    .replace('void main()', 'varying vec3 vAcW;\nvoid main()')
    .replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>\nvAcW = ${way || 'transpose( mat3( viewMatrix ) ) * mvPosition.xyz'};`,
    );
  m.fragmentShader = m.fragmentShader
    .replace(
      'void main()',
      'varying vec3 vAcW; uniform vec3 acSunDir, acHazeSun;\n#define AC_OWN_HAZE normalize( vAcW )\nvoid main()',
    )
    .replace('#include <fog_fragment>', FOG);
  return m;
}

/**
 * Draws the sun's view of everything under `roots` into the big picture. Things with userData.live (cars,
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
