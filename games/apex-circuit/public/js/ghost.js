// Your best lap so far, driven again beside you by a car of light.
import { HZ } from './store.js';
import { lerp, wrapA } from './track.js';

export function makeGhost(scene, fleet) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { k: { value: 0 } },
    vertexShader: `varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float k; varying vec3 vN, vV;
void main() { float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
  gl_FragColor = vec4( mix( vec3( 0.5, 0.72, 0.86 ), vec3( 1.0 ), f * f ), ( 0.08 + 0.62 * f * f ) * k );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
  const g = new THREE.Group();
  for (const geo of [fleet.cars[0].body.geometry, fleet.cars[0].cabin.geometry]) {
    const q = new THREE.Mesh(geo, m);
    q.renderOrder = 4;
    g.add(q);
  }
  g.visible = false;
  scene.add(g);
  return {
    g,
    /** lap: { rows }; t: seconds into the lap; me: where the player is, to fade it out when it is in the way. */
    update(lap, t, me) {
      g.visible = !!lap && t >= 0 && t < (lap.rows.length - 1) / HZ;
      if (!g.visible) return;
      const f = t * HZ;
      const i = Math.floor(f);
      const [a, b] = [lap.rows[i], lap.rows[i + 1]];
      const u = f - i;
      g.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u));
      g.rotation.y = a[3] + wrapA(b[3] - a[3]) * u;
      const d = g.position.distanceTo(me);
      m.uniforms.k.value = Math.min(1, Math.max(0, (d - 1.5) / 6));
    },
  };
}

/** How long the best lap had taken when it was as far round as this. */
export function timeAt(rows, dist) {
  let lo = 0;
  let hi = rows.length - 1;
  while (hi - lo > 1) {
    const q = (lo + hi) >> 1;
    if (rows[q][4] <= dist) lo = q;
    else hi = q;
  }
  const d = rows[hi][4] - rows[lo][4];
  return (lo + (d > 0 ? Math.min(1, Math.max(0, (dist - rows[lo][4]) / d)) : 0)) / HZ;
}
