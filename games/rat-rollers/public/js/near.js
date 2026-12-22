// Other rats rolling between the camera and yours would fill the picture, so whatever comes too close to the camera
// dissolves, dot by dot.
import * as THREE from 'three';

/** x: gone completely, y: whole again, in metres from the camera. */
export const near = { value: new THREE.Vector2(2.9, 3.8) };

/** The same for posts, lamps and ropes: only when the camera is about to go through them. */
const posts = { value: new THREE.Vector2(0.8, 1.7) };
export const dissolvePost = (m) => dissolve(m, posts);

export function dissolve(m, u = near) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    old?.call(m, sh, r);
    sh.uniforms.uNear = u;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uNear;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
if (vViewPosition.z < uNear.y && smoothstep(uNear.x, uNear.y, vViewPosition.z) <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`,
      );
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => 'near' + (key ? key() : '') + (old || '');
  return m;
}
