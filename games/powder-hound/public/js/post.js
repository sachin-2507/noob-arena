// The last touch on every picture: glow round what is bright, shafts of light from the low sun, a little streaking
// towards the edges at speed, and the film the whole thing is printed on.
import { HEAD } from './light.js';

export function makePost(renderer) {
  const type = THREE.HalfFloatType;
  const rt = (o) => {
    const t = new THREE.WebGLRenderTarget(4, 4, {
      type,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      ...o,
    });
    return t;
  };
  const main = rt({ depthBuffer: true });
  main.samples = 4;
  const half = rt();
  const chain = [0, 1, 2, 3].map(() => [rt(), rt()]);
  const rays = [rt(), rt()];
  const cam = new THREE.Camera();
  const scene = new THREE.Scene();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(g);
  quad.frustumCulled = false;
  scene.add(quad);
  const mat = (frag, uniforms) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: `${HEAD}in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,
      fragmentShader: `${HEAD}in vec2 vUv; out vec4 outC; uniform sampler2D t;\nfloat ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }\n${frag}`,
      uniforms: { t: { value: null }, ...uniforms },
      depthTest: false,
      depthWrite: false,
    });
  const e = () => ({ value: new THREE.Vector2() });
  const down = mat(
    `uniform vec2 e; uniform float thr; void main() { vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( i & 1, i >> 1 ) * 2.0 - 1.0; vec3 s = min( texture( t, vUv + o * e ).rgb, vec3( 24.0 ) ); float l = max( s.r, max( s.g, s.b ) ); c += s * ( thr > 0.0 ? smoothstep( thr, thr * 2.6, l ) : 1.0 ); }
  outC = vec4( c * 0.25, 1.0 ); }`,
    { e: e(), thr: { value: 0 } },
  );
  const blur = mat(
    `uniform vec2 e; void main() { vec3 c = texture( t, vUv ).rgb * 0.227;
  c += ( texture( t, vUv + e * 1.385 ).rgb + texture( t, vUv - e * 1.385 ).rgb ) * 0.316; c += ( texture( t, vUv + e * 3.231 ).rgb + texture( t, vUv - e * 3.231 ).rgb ) * 0.07; outC = vec4( c, 1.0 ); }`,
    { e: e() },
  );
  const shafts = mat(
    `uniform vec2 at; uniform float asp, len; void main() { vec2 d = ( at - vUv ) * len / 14.0; vec2 p = vUv + d * ign( gl_FragCoord.xy ); vec3 c = vec3( 0.0 ); float w = 1.0, s = 0.0;
  for ( int i = 0; i < 14; i ++ ) { vec2 q = clamp( p, 0.001, 0.999 ); c += texture( t, q ).rgb * w; s += w; w *= 0.95; p += d; } outC = vec4( c / s, 1.0 ); }`,
    { at: e(), asp: { value: 1 }, len: { value: 0.8 } },
  );
  const F = {
    b0: { value: null },
    b1: { value: null },
    b2: { value: null },
    b3: { value: null },
    ray: { value: null },
    rayK: { value: 0 },
    glow: { value: 0.085 },
    flow: { value: new THREE.Vector3(0.5, 0.5, 0) },
    asp: { value: 1 },
    time: { value: 0 },
    exposure: { value: 1 },
    fade: { value: 0 },
    tint: { value: new THREE.Vector3(1, 1, 1) },
  };
  const last = mat(
    `uniform sampler2D b0, b1, b2, b3, ray; uniform float rayK, glow, asp, time, exposure, fade; uniform vec3 flow, tint;
/** Bright light bleaches towards white instead of clipping into a flat colour. */
vec3 film( vec3 c ) { c = mat3( 0.842, 0.0424, 0.0424, 0.0784, 0.878, 0.0784, 0.0792, 0.0792, 0.879 ) * c; c = clamp( log2( max( c, 1e-6 ) ), -10.5, 5.2 ); c = ( c + 10.5 ) / 15.7;
  vec3 x = c, x2 = x * x, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  c = pow( max( c, 0.0 ), vec3( 1.2 ) ); c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 1.32 );
  c = mat3( 1.1969, -0.0529, -0.0529, -0.098, 1.1519, -0.098, -0.099, -0.0989, 1.1511 ) * c; return clamp( c, 0.0, 1.0 ); }
void main() {
  vec3 c = texture( t, vUv ).rgb;
  if ( flow.z > 0.001 ) { vec2 d = vUv - flow.xy; float r = length( d * vec2( asp, 1.0 ) ); vec2 v = d * flow.z * smoothstep( 0.3, 0.95, r ); float j = ign( gl_FragCoord.xy );
    if ( dot( v, v ) > 1e-7 ) { vec3 a = min( c, vec3( 12.0 ) ); for ( int i = 0; i < 6; i ++ ) a += min( texture( t, clamp( vUv - v * ( ( float( i ) + j ) / 6.0 ), 0.001, 0.999 ) ).rgb, vec3( 12.0 ) ); c = a / 7.0; } }
  c += ( texture( b0, vUv ).rgb * 0.6 + texture( b1, vUv ).rgb * 0.8 + texture( b2, vUv ).rgb + texture( b3, vUv ).rgb * 1.3 ) * glow;
  if ( rayK > 0.0 ) c += texture( ray, vUv ).rgb * rayK;
  vec2 q = ( vUv - 0.5 ) * vec2( min( asp, 1.6 ), 1.0 ); c *= 1.0 - dot( q, q ) * 0.36;
  c = film( c * exposure * tint );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.22 );
  c = mix( c, vec3( 1.0 ), fade );
  c += ( ign( gl_FragCoord.xy + fract( time ) * 61.0 ) - 0.5 ) * ( 0.011 + 0.004 );
  outC = vec4( c, 1.0 ); }`,
    F,
  );
  let [W, H] = [0, 0];
  const pass = (m, to) => {
    quad.material = m;
    renderer.setRenderTarget(to);
    renderer.render(scene, cam);
  };
  const p = new THREE.Vector3();
  const f = new THREE.Vector3();
  return {
    F,
    main,
    /** How finely edges are smoothed: 0, 2 or 4 looks at every dot. */
    setSamples(n) {
      if (main.samples === n) return;
      main.dispose();
      main.samples = n;
    },
    size(w, h) {
      if (w === W && h === H) return;
      [W, H] = [w, h];
      main.setSize(w, h);
      half.setSize(w >> 1, h >> 1);
      chain.forEach((c, i) =>
        c.forEach((t) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))),
      );
      rays.forEach((t) => t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)));
      F.asp.value = w / h;
    },
    /** Everything after the scene is in `main`. sun: which way it is; o: { rays, speed, fade } */
    finish(camera, sun, o, to = null) {
      down.uniforms.t.value = main.texture;
      down.uniforms.e.value.set(0.5 / W, 0.5 / H);
      down.uniforms.thr.value = 0;
      pass(down, half);
      let src = half;
      chain.forEach(([a, b], i) => {
        down.uniforms.t.value = src.texture;
        down.uniforms.e.value.set(0.5 / src.width, 0.5 / src.height);
        down.uniforms.thr.value = i ? 0 : 1.05;
        pass(down, a);
        blur.uniforms.t.value = a.texture;
        blur.uniforms.e.value.set(1 / a.width, 0);
        pass(blur, b);
        blur.uniforms.t.value = b.texture;
        blur.uniforms.e.value.set(0, 1 / a.height);
        pass(blur, a);
        src = a;
        F[`b${i}`].value = a.texture;
      });
      camera.getWorldDirection(f);
      F.rayK.value = 0;
      const facing = f.dot(sun);
      if (facing > 0.15 && o.rays > 0) {
        p.copy(sun).multiplyScalar(1000).add(camera.position).project(camera);
        const off = Math.max(Math.abs(p.x), Math.abs(p.y));
        const k = Math.min(1, Math.max(0, (2.1 - off) / 1.1));
        if (k > 0) {
          shafts.uniforms.at.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
          shafts.uniforms.t.value = chain[0][0].texture;
          shafts.uniforms.len.value = 0.75;
          pass(shafts, rays[0]);
          shafts.uniforms.t.value = rays[0].texture;
          shafts.uniforms.len.value = 0.16;
          pass(shafts, rays[1]);
          F.ray.value = rays[1].texture;
          F.rayK.value = k * o.rays;
        }
      }
      F.flow.value.set(0.5, 0.52, o.speed || 0);
      F.fade.value = o.fade || 0;
      last.uniforms.t.value = main.texture;
      pass(last, to);
    },
  };
}
