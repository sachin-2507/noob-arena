/* global THREE */
// The ship's light: every lamp's light, worked out beforehand for each bit of air on board (scripts/bake.mjs), looked
// up by everything that is drawn. Walls, tables and people are lit alike, and the lamps can fail all at once.
import { GRID, FULL } from './lightgrid.js';

const flat = () => {
  const t = new THREE.Data3DTexture(
    new Uint8Array([120, 116, 108, 60, 128, 200, 128, 0]).slice(0, 4),
    1,
    1,
    1,
  );
  t.needsUpdate = true;
  return t;
};
export const U = {
  volA: { value: flat() },
  volB: { value: flat() },
  volLo: { value: new THREE.Vector3(GRID.x, GRID.y, GRID.z) },
  volN: { value: new THREE.Vector3(GRID.nx, GRID.ny, GRID.nz) },
  volStep: { value: new THREE.Vector3(GRID.step, GRID.up, GRID.step) },
  volPow: { value: 1 }, // the lamps
  volRed: { value: 0 }, // the emergency lamps
  volMoon: { value: new THREE.Color(0.05, 0.075, 0.12) },
  volFlash: { value: 0 }, // lightning
};
export async function loadLight(dir = 'assets/') {
  const r = await fetch(dir + 'light.bin.gz');
  if (!r.ok || !window.DecompressionStream) return false;
  let raw = await r.arrayBuffer();
  const head = new Uint8Array(raw, 0, 2);
  // (some servers unpack it on the way)
  if (head[0] === 0x1f && head[1] === 0x8b) raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); // prettier-ignore
  const n = GRID.nx * GRID.ny * GRID.nz * 4;
  if (raw.byteLength !== n * 2) return false;
  [U.volA, U.volB].forEach((u, i) => {
    const t = new THREE.Data3DTexture(new Uint8Array(raw, i * n, n), GRID.nx, GRID.ny, GRID.nz);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    u.value.dispose();
    u.value = t;
  });
  return true;
}

const HEAD = `
varying vec3 vVolW;
uniform highp sampler3D volA, volB;
uniform vec3 volLo, volN, volStep, volMoon;
uniform float volPow, volRed, volFlash;
`;
const LIGHT = `
{
  vec3 vwN = inverseTransformDirection( normal, viewMatrix );
  vec3 vwG = inverseTransformDirection( geometryNormal, viewMatrix );
  // looked up a little off the surface, on the side it faces, so that no light comes through from behind it
  vec3 vq = ( ( vVolW + vwG * vec3( 0.42, 0.34, 0.42 ) - volLo ) / volStep + 0.5 ) / volN;
  vec4 va = texture( volA, vq ), vb = texture( volB, vq );
  vec3 vE = va.rgb * va.rgb * ${FULL.toFixed(1)} * volPow + vec3( 1.0, 0.055, 0.03 ) * va.a * va.a * ${FULL.toFixed(1)} * volRed;
  vec3 vD = vb.xyz * 2.0 - 1.0;
  float vL = clamp( length( vD ), 0.0, 1.0 );
  vD = vL > 0.02 ? vD / vL : vec3( 0.0, 1.0, 0.0 );
  // part of it comes from one side, the rest from all round
  float vS = mix( 1.0, 0.34 + 1.05 * max( dot( vwN, vD ), 0.0 ), vL * 0.85 );
  #ifdef VOL_OUT
    vb.w = 1.0;
  #endif
  vec3 vM = ( volMoon * ( 0.45 + 0.75 * max( dot( vwN, normalize( vec3( -0.45, 0.72, -0.5 ) ) ), 0.0 ) ) + vec3( 0.7, 0.8, 1.0 ) * volFlash ) * vb.w;
  reflectedLight.indirectDiffuse += ( vE * vS + vM ) * material.diffuseColor;
  // and a shine where the lamp's light meets the eye
  vec3 vV = normalize( cameraPosition - vVolW );
  vec3 vH = normalize( vV + vD );
  float vA = max( material.roughness * material.roughness, 0.02 );
  float vNH = max( dot( vwN, vH ), 0.0 );
  float vQ = vNH * vNH * ( vA * vA - 1.0 ) + 1.0;
  float vF = pow( 1.0 - max( dot( vH, vV ), 0.0 ), 5.0 );
  vec3 vSp = material.specularColor + ( 1.0 - material.specularColor ) * vF;
  reflectedLight.directSpecular += min( vE * vL * vSp * ( vA * vA / ( 3.1416 * vQ * vQ ) ) * max( dot( vwN, vD ), 0.0 ) * 0.5, vec3( 2.5 ) );
  // what the sky picture gives as reflections belongs to the lamps: no lamps, no shine
  volSeen = clamp( dot( vE, vec3( 0.5 ) ) + vb.w * 0.25, 0.0, 1.3 );
}
`;
/** Gives a standard material the ship's light. out: something under the open sky, outside the block of air. */
export function lightUp(m, { out = false } = {}) {
  if (!m || !m.isMeshStandardMaterial || m.userData.vol) return m;
  m.userData.vol = true;
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  m.onBeforeCompile = function (sh, r) {
    if (own) before.call(this, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVolW;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{ vec4 vp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  vp = instanceMatrix * vp;
#endif
  vVolW = ( modelMatrix * vp ).xyz; }`,
      );
    sh.fragmentShader = ((out ? '#define VOL_OUT 1\n' : '') + sh.fragmentShader)
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <lights_fragment_begin>', 'float volSeen = 1.0;\n#include <lights_fragment_begin>')
      .replace('#include <lights_fragment_end>', `${LIGHT}\n#if defined( RE_IndirectSpecular )\n  radiance *= volSeen;\n  iblIrradiance *= 0.0;\n#endif\n#include <lights_fragment_end>`); // prettier-ignore
  };
  m.customProgramCacheKey = function () {
    return `vol${out ? 1 : 0}${ownKey ? key.call(this) : ''}`;
  };
  m.needsUpdate = true;
  return m;
}
export function lightAll(root, o) {
  root.traverse((q) => {
    for (const m of [].concat(q.material || [])) lightUp(m, o);
  });
  return root;
}
