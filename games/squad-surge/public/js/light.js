// The light of street lamps and shop windows: one picture of the whole city from above says how much of it, and of
// what colour, falls on every spot. Every solid thing reads it, so any number of lamps costs the same.
// (Real lights are kept for the few lamps nearest to the hero, only for the glint they leave on metal and glass.)
import * as THREE from 'three';
import { CITY_SIZE } from './city-layout.js';

const tex = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
tex.minFilter = tex.magFilter = THREE.LinearFilter;
tex.needsUpdate = true;
tex.clone = () => tex; // (three.js copies the values of a material's inputs: all are to share this one)

const lamp = { value: tex };
for (const k of ['standard', 'physical', 'lambert', 'phong']) THREE.ShaderLib[k].uniforms.ssLamp = lamp;

THREE.ShaderChunk.lights_pars_begin += /* glsl */ `
uniform sampler2D ssLamp;
vec3 ssLampAt( vec2 p ) { return texture2D( ssLamp, p / ${CITY_SIZE.toFixed(1)} + 0.5 ).rgb; }
`;
THREE.ShaderChunk.lights_fragment_end += /* glsl */ `
{
  vec3 ssAt = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
  if ( ssAt.y < 11.0 ) {
    vec3 ssL = ssLampAt( ssAt.xz );
    const vec3 ssK = vec3( 0.4, 0.45, 0.15 );
    float ssC = dot( ssL, ssK );
    if ( ssC > 0.002 ) {
      // the light comes from above and from the brighter side
      vec2 ssG = vec2( dot( ssLampAt( ssAt.xz + vec2( 1.2, 0.0 ) ), ssK ) - ssC, dot( ssLampAt( ssAt.xz + vec2( 0.0, 1.2 ) ), ssK ) - ssC );
      vec3 ssDir = normalize( vec3( ssG.x * 5.0, ssC * 1.4 + 0.004, ssG.y * 5.0 ) );
      vec3 ssN2 = normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz );
      ssL *= ( 0.28 + 0.72 * max( dot( ssN2, ssDir ), 0.0 ) ) * smoothstep( 11.0, 5.0, ssAt.y );
      reflectedLight.indirectDiffuse += ssL * material.diffuseColor;
    }
  }
}
`;

// a lamp out of reach costs nothing
{
  const at = THREE.ShaderChunk.lights_fragment_begin;
  const i = at.indexOf('getPointLightInfo(');
  const j = at.indexOf('RE_Direct(', i);
  if (i > 0 && j > 0)
    THREE.ShaderChunk.lights_fragment_begin = `${at.slice(0, j)}if ( directLight.visible ) ${at.slice(j)}`;
}

/** Paints the picture. list: {x, z, r (reach, metres), color (THREE.Color), power}. */
export function paintLamps(list, side) {
  const f = new Float32Array(side * side * 3);
  const px = CITY_SIZE / side;
  for (const l of list) {
    const cx = l.x / px + side / 2;
    const cy = l.z / px + side / 2;
    const R = l.r / px;
    const j1 = Math.min(side, cy + R);
    const i1 = Math.min(side, cx + R);
    for (let j = Math.max(0, Math.floor(cy - R)); j < j1; j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i < i1; i++) {
        const d2 = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) / (R * R);
        if (d2 >= 1) continue;
        const k = (l.power * (1 - d2) ** 2) / (1 + d2 * 7);
        const n = (j * side + i) * 3;
        f[n] += l.color.r * k;
        f[n + 1] += l.color.g * k;
        f[n + 2] += l.color.b * k;
      }
  }
  const H = THREE.DataUtils.toHalfFloat;
  const data = new Uint16Array(side * side * 4);
  const one = H(1);
  for (let i = 0; i < side * side; i++) {
    for (let k = 0; k < 3; k++) if (f[i * 3 + k]) data[i * 4 + k] = H(f[i * 3 + k]);
    data[i * 4 + 3] = one;
  }
  tex.dispose();
  tex.image = { data, width: side, height: side };
  tex.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------- lights that move
const glows = new Set();
/** Something that gives light (a muzzle, a hero's suit, a blast). Used like a PointLight, but costs nothing itself:
 *  before every picture the few that matter most to it are lent a real light. */
export class Glow extends THREE.Object3D {
  constructor(color = 0xffffff, intensity = 1, distance = 10) {
    super();
    this.color = new THREE.Color(color);
    this.intensity = intensity;
    this.distance = distance;
    this.addEventListener('added', () => glows.add(this));
    this.addEventListener('removed', () => glows.delete(this));
  }
}
/** The real lights: always the same number, so no shader is ever built anew. Call the result before every picture. */
export function lendLights(scene, count) {
  const real = Array.from({ length: count }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 10, 2);
    scene.add(l);
    return l;
  });
  const see = new THREE.Frustum();
  const m = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  const best = [];
  return (camera) => {
    camera.updateMatrixWorld();
    see.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    best.length = 0;
    for (const g of glows) {
      if (!(g.intensity > 0.01) || !g.visible) continue;
      if (g.parent === scene) ball.center.copy(g.position);
      else g.getWorldPosition(ball.center);
      ball.radius = g.distance;
      if (!see.intersectsSphere(ball)) continue;
      const far = Math.max(0, ball.center.distanceTo(camera.position) - g.distance * 0.5);
      const worth = g.intensity / (10 + far * far);
      let k = best.length;
      while (k > 0 && best[k - 1].worth < worth) k--;
      if (k < count) {
        best.splice(k, 0, { g, worth, at: ball.center.clone() });
        if (best.length > count) best.pop();
      }
    }
    real.forEach((l, i) => {
      const b = best[i];
      l.intensity = b ? b.g.intensity : 0;
      if (!b) return;
      l.position.copy(b.at);
      l.color.copy(b.g.color);
      l.distance = b.g.distance;
    });
  };
}
