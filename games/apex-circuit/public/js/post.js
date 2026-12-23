// The last touch on every picture: light that glows round what is bright, shafts from a low sun, the world
// drawn out at speed (never the cars), air that shimmers over hot pipes, drops on the lens in the rain, a little
// grading and a vignette.
// On Low and on phones the scene is drawn straight to the screen instead.
/* global REAL */
const V3 = THREE.Vector3;

export function makePost(renderer, samples = 4) {
  if (!renderer.capabilities.isWebGL2) return null;
  const rt = (depth) => {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: depth });
    t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    t.texture.generateMipmaps = false;
    return t;
  };
  const main = rt(true);
  main.samples = samples;
  const bright = rt(false);
  const pairs = [0, 1, 2].map(() => [rt(false), rt(false)]);
  const rays = rt(false);
  const all = [main, bright, rays, ...pairs.flat()];

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const mat = (fragmentShader, uniforms, screen = false) =>
    new THREE.ShaderMaterial({
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: screen,
    });
  const brightM = mat(
    `uniform sampler2D tex; uniform float thr; varying vec2 vUv;
void main() { vec3 c = clamp( texture2D( tex, vUv ).rgb, 0.0, 30.0 ); float l = max( c.r, max( c.g, c.b ) );
  float k = clamp( ( l - thr ) / ( l + 0.0001 ), 0.0, 1.0 ); gl_FragColor = vec4( c * k * k, 1.0 ); }`,
    { tex: { value: null }, thr: { value: 1.6 } },
  );
  const blurM = mat(
    `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
void main() { vec3 c = texture2D( tex, vUv ).rgb * 0.227;
  c += ( texture2D( tex, vUv + dir * 1.385 ).rgb + texture2D( tex, vUv - dir * 1.385 ).rgb ) * 0.316;
  c += ( texture2D( tex, vUv + dir * 3.231 ).rgb + texture2D( tex, vUv - dir * 3.231 ).rgb ) * 0.07;
  gl_FragColor = vec4( c, 1.0 ); }`,
    { tex: { value: null }, dir: { value: new THREE.Vector2() } },
  );
  const NOISE =
    'float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }';
  // shafts: what is bright near the sun, drawn away from it
  const raysM = mat(
    `uniform sampler2D tex; uniform vec2 at; varying vec2 vUv; ${NOISE}
void main() { vec2 d = ( at - vUv ) / 22.0 * 0.92; vec2 p = vUv + d * ign( gl_FragCoord.xy ); vec3 c = vec3( 0.0 ); float w = 1.0;
  for ( int i = 0; i < 22; i ++ ) { vec2 q = clamp( p, 0.0, 1.0 ); vec3 s = min( texture2D( tex, q ).rgb, vec3( 6.0 ) ); float r = length( ( q - at ) * vec2( 1.6, 1.0 ) ); c += s * w * smoothstep( 0.5, 0.0, r ); w *= 0.955; p += d; }
  gl_FragColor = vec4( c / 22.0, 1.0 ); }`,
    { tex: { value: null }, at: { value: new THREE.Vector2() } },
  );
  const F = {
    tex: { value: null },
    b1: { value: null },
    b2: { value: null },
    b3: { value: null },
    rays: { value: null },
    glow: { value: 0.3 },
    ray: { value: 0 },
    rayC: { value: new THREE.Color(1, 1, 1) },
    vig: { value: 0.42 },
    flow: { value: new V3(0.5, 0.5, 0) }, // where everything streams from, and how fast
    heat: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, // x, y, size, strength
    time: { value: 0 },
    asp: { value: 1.78 },
    cool: { value: new THREE.Color(0.97, 0.99, 1.04) },
    warm: { value: new THREE.Color(1.03, 1, 0.96) },
    sat: { value: 1.05 },
    pan: { value: new THREE.Vector2() }, // the world sliding by when a camera follows a car
    rain: { value: 0 },
    glass: { value: 0 },
  };
  const finalM = mat(
    `uniform sampler2D tex, b1, b2, b3, rays; uniform float glow, ray, vig, time, asp, sat, rain, glass; uniform vec2 pan; uniform vec3 flow, cool, warm, rayC; uniform vec4 heat[ 3 ]; varying vec2 vUv;
${NOISE}
float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h( i + vec2( 0.0, 1.0 ) ), h( i + 1.0 ), f.x ), f.y ); }
// drops on the lens: where each bends the picture, and how much of it is drop
vec3 drops( vec2 p, float size, float t ) {
  vec2 g = p * size; vec2 id = floor( g ); float r = h( id ); float r2 = h( id + 7.7 );
  float life = fract( r * 13.0 + t * ( 0.12 + r2 * 0.2 ) );
  vec2 c = vec2( 0.3 + 0.4 * r2, 0.3 + 0.4 * h( id + 3.1 ) ) + vec2( 0.0, - life * life * 0.22 );
  vec2 d = fract( g ) - c; d.y *= 0.82; float q = length( d ); float R = ( 0.07 + 0.15 * r2 ) * smoothstep( 0.0, 0.06, life ) * smoothstep( 1.0, 0.7, life ) * step( 0.62, r );
  float m = smoothstep( R, R * 0.72, q ); return vec3( - d * m * 1.6 / size * step( 0.001, R ), m * step( 0.001, R ) );
}
void main() {
  vec2 uv = vUv;
  float wetGlass = 0.0;
  if ( rain > 0.0 ) {
    vec2 p = ( vUv - 0.5 ) * vec2( asp, 1.0 );
    vec3 d = drops( p, 9.0, time ) + drops( p + 3.7, 17.0, time * 1.3 );
    float on = rain; if ( glass > 0.5 ) on *= step( 0.5, texture2D( tex, vUv ).a ) * step( 0.5, texture2D( tex, vUv + d.xy * rain * 1.5 ).a );
    uv += d.xy * on * 1.5; wetGlass = d.z * on;
  }
  for ( int i = 0; i < 3; i ++ ) { vec4 q = heat[ i ]; if ( q.w <= 0.0 ) continue;
    vec2 d = ( vUv - q.xy ) * vec2( asp, 1.0 ) / q.z; float k = exp( - dot( d, d ) * 2.2 ) * q.w; if ( k < 0.02 ) continue;
    vec2 p = d * 3.4 + vec2( 0.0, - time * 5.0 ); uv += ( vec2( n( p ), n( p + 31.0 ) ) - 0.5 ) * k * q.z * 0.2; }
  vec4 s0 = texture2D( tex, uv ); vec3 c = s0.rgb; float own = clamp( s0.a, 0.0, 1.0 );
  if ( ( flow.z > 0.0 || pan != vec2( 0.0 ) ) && own > 0.02 ) {
    vec2 d = ( uv - flow.xy ); float r = length( d * vec2( asp, 1.0 ) );
    vec2 v = d * flow.z * smoothstep( 0.05, 0.75, r ) + pan;
    vec3 a = c * own; float w = own; float j = ign( gl_FragCoord.xy );
    for ( int i = 0; i < 9; i ++ ) { float t = ( float( i ) + j ) / 9.0 - 0.5; vec4 q = texture2D( tex, clamp( uv - v * t, 0.001, 0.999 ) ); float k = clamp( q.a, 0.0, 1.0 ); a += min( q.rgb, vec3( 12.0 ) ) * k; w += k; }
    c = mix( c, a / w, own );
  }
  c += ( texture2D( b1, vUv ).rgb * 0.5 + texture2D( b2, vUv ).rgb * 0.7 + texture2D( b3, vUv ).rgb * 0.9 ) * glow;
  c *= 1.0 + wetGlass * 0.22;
  if ( ray > 0.0 ) c += texture2D( rays, vUv ).rgb * rayC * ray;
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( vec3( 0.0 ), mix( vec3( l ), c, sat ) );
  c *= 1.0 + 0.6 * exp( - l * 6.0 ); // eyes open up in the shade
  c *= mix( cool, warm, clamp( l, 0.0, 1.0 ) );
  vec2 e = vUv - 0.5; c *= 1.0 - dot( e, e ) * vig;
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor.rgb += ( ign( gl_FragCoord.xy + 7.0 ) - 0.5 ) / 255.0; // (no bands in a smooth sky)
}`,
    F,
    main,
    true,
  );

  let [W, H] = [0, 0];
  const size = () => {
    const c = renderer.domElement;
    if (c.width === W && c.height === H) return;
    [W, H] = [Math.max(8, c.width), Math.max(8, c.height)];
    main.setSize(W, H);
    bright.setSize(W >> 1, H >> 1);
    pairs.forEach((p, i) =>
      p.forEach((t) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1)))),
    );
    rays.setSize(Math.max(1, W >> 2), Math.max(1, H >> 2));
    F.asp.value = W / H;
  };
  const pass = (m, target) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(stage, cam);
  };
  const blur = (src, [a, b]) => {
    blurM.uniforms.tex.value = src.texture;
    blurM.uniforms.dir.value.set(1 / a.width, 0);
    pass(blurM, a);
    blurM.uniforms.tex.value = a.texture;
    blurM.uniforms.dir.value.set(0, 1 / a.height);
    pass(blurM, b);
    return b;
  };
  const p = new V3();
  /** Where a direction from the eye lands on the screen (0..1); z < 0 when behind. */
  const onScreen = (dir, camera) => {
    p.copy(dir).multiplyScalar(500).add(camera.position).project(camera);
    return p;
  };
  const fwd = new V3();
  return {
    F,
    main,
    /**
     * o: { order (draw nothing: only have the shaders made), tiny (into one corner, to get everything ready), sun: { dir, color, power }, flow: { dir, k },
     *      heat: [{ pos, size, k }], time, grade: { cool, warm, sat, glow, vig } }
     */
    render(scene, camera, o = {}) {
      size();
      const auto = renderer.shadowMap.autoUpdate;
      if (o.tiny) main.viewport.set(0, 0, 8, 8);
      renderer.setRenderTarget(main);
      if (o.order) {
        REAL.order(renderer, scene, camera);
        return renderer.setRenderTarget(null);
      }
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      if (o.tiny) main.viewport.set(0, 0, W, H);
      renderer.shadowMap.autoUpdate = false;
      brightM.uniforms.tex.value = main.texture;
      pass(brightM, bright);
      const b1 = blur(bright, pairs[0]);
      const b2 = blur(b1, pairs[1]);
      const b3 = blur(b2, pairs[2]);
      camera.getWorldDirection(fwd);
      F.ray.value = 0;
      if (o.sun && o.sun.power > 0 && fwd.dot(o.sun.dir) > 0.1) {
        const s = onScreen(o.sun.dir, camera);
        const far = Math.max(Math.abs(s.x), Math.abs(s.y));
        const k = o.sun.power * Math.max(0, Math.min(1, (1.7 - far) / 0.8));
        if (k > 0.01) {
          raysM.uniforms.tex.value = b1.texture;
          raysM.uniforms.at.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
          pass(raysM, rays);
          F.ray.value = k;
          F.rayC.value.copy(o.sun.color);
        }
      }
      F.flow.value.z = 0;
      if (o.flow && o.flow.k > 0.003 && fwd.dot(o.flow.dir) > 0.25) {
        const s = onScreen(o.flow.dir, camera);
        F.flow.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, o.flow.k);
      }
      F.pan.value.set(o.pan ? o.pan.x : 0, o.pan ? o.pan.y : 0);
      F.rain.value = o.rain || 0;
      F.glass.value = o.glass ? 1 : 0;
      for (let i = 0; i < 3; i++) {
        const q = o.heat && o.heat[i];
        const v = F.heat.value[i];
        v.w = 0;
        if (!q || q.k <= 0) continue;
        p.copy(q.pos).project(camera);
        if (p.z > 1 || Math.abs(p.x) > 1.3 || Math.abs(p.y) > 1.3) continue;
        const d = q.pos.distanceTo(camera.position);
        v.set(
          p.x * 0.5 + 0.5,
          p.y * 0.5 + 0.5,
          (q.size * camera.projectionMatrix.elements[5]) / d / 2,
          q.k * Math.min(1, 45 / d),
        );
      }
      const g = o.grade || {};
      F.glow.value = g.glow ?? 0.3;
      F.vig.value = g.vig ?? 0.42;
      F.sat.value = g.sat ?? 1.05;
      F.cool.value.setRGB(...(g.cool || [0.97, 0.99, 1.04]));
      F.warm.value.setRGB(...(g.warm || [1.03, 1, 0.96]));
      F.time.value = (o.time || 0) % 1000;
      F.tex.value = main.texture;
      F.b1.value = b1.texture;
      F.b2.value = b2.texture;
      F.b3.value = b3.texture;
      F.rays.value = rays.texture;
      pass(finalM, null);
      renderer.shadowMap.autoUpdate = auto;
    },
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
