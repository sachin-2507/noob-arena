// What happens to every picture after the scene is drawn: corners and creases darken where little light gets in,
// the wet ground mirrors what stands on it, bright things glow, and the whole is developed like film.
// All of it reads one drawing of the scene and its depth, so nothing has to be drawn twice.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const IGN =
  'float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }';
// from the depth picture back to a place in front of the camera
const PLACE = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec4 uInv; uniform vec2 uNF;
float eyeZ( float d ) { return uNF.x * uNF.y / ( ( uNF.y - uNF.x ) * d - uNF.y ); }
vec3 place( vec2 uv ) { float z = eyeZ( texture2D( tDepth, uv ).x ); return vec3( ( uv * 2.0 - 1.0 ) * uInv.xy * -z, z ); }
`;

/** The shape of the puddles, the same wherever it is asked for (the ground is drawn with it too). */
export const PUDDLE = /* glsl */ `
float ssHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float ssNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( ssHash( i ), ssHash( i + vec2( 1, 0 ) ), u.x ), mix( ssHash( i + vec2( 0, 1 ) ), ssHash( i + vec2( 1, 1 ) ), u.x ), u.y );
}
float ssPool( vec2 p ) { return ssNoise( p * 0.09 ) * 0.6 + ssNoise( p * 0.31 + 7.1 ) * 0.28 + ssNoise( p * 1.7 + 3.3 ) * 0.12; }
`;

export function createPost(renderer) {
  const rt = (o = {}) => {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    t.texture.generateMipmaps = false;
    return t;
  };
  let tier = null;
  let main = null;
  let half = [];
  let ssr = null;
  let pairs = [];
  let [W, H] = [0, 0];

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const mat = (fragmentShader, uniforms, toneMapped = false) =>
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped,
    });
  const lens = {
    tDepth: { value: null },
    uInv: { value: new THREE.Vector4() },
    uNF: { value: new THREE.Vector2() },
  };

  // ---- how much of the sky each spot sees: half as fine as the picture, eight ways round, two steps each
  const aoM = mat(
    `${PLACE} ${IGN} varying vec2 vUv; uniform vec2 uPx; uniform float uScale;
void main() {
  vec3 p = place( vUv );
  if ( p.z < - 160.0 ) { gl_FragColor = vec4( 1.0 ); return; }
  vec3 l = place( vUv - vec2( uPx.x, 0.0 ) ), r = place( vUv + vec2( uPx.x, 0.0 ) );
  vec3 d = place( vUv - vec2( 0.0, uPx.y ) ), u = place( vUv + vec2( 0.0, uPx.y ) );
  vec3 dx = abs( l.z - p.z ) < abs( r.z - p.z ) ? p - l : r - p;
  vec3 dy = abs( d.z - p.z ) < abs( u.z - p.z ) ? p - d : u - p;
  vec3 n = normalize( cross( dx, dy ) );
  float reach = 0.35 + min( 2.2, - p.z * 0.035 );
  float rad = min( 0.16, reach * uScale / - p.z );
  float a = ign( gl_FragCoord.xy ) * 6.2832, j = ign( gl_FragCoord.xy + 5.0 );
  float dark = 0.0;
  for ( int i = 0; i < 12; i ++ ) {
    float k = ( float( i ) + j ) / 12.0;
    float an = a + float( i ) * 2.39996;
    vec2 o = vec2( cos( an ), sin( an ) ) * rad * ( 0.06 + 0.94 * k * k ) * vec2( uPx.x / uPx.y, 1.0 );
    vec3 v = place( vUv + o ) - p;
    float q = dot( v, v );
    dark += max( 0.0, dot( v, n ) - 0.012 * - p.z * 0.12 - 0.01 ) / ( sqrt( q ) + 0.0001 ) * max( 0.0, 1.0 - q / ( reach * reach ) );
  }
  gl_FragColor = vec4( pow( max( 0.0, 1.0 - dark / 12.0 * 2.6 ), 1.2 ), - p.z, 0.0, 1.0 );
}`,
    { ...lens, uPx: { value: new THREE.Vector2() }, uScale: { value: 1 } },
  );
  const smoothM = mat(
    `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
void main() { vec2 c = texture2D( tex, vUv ).xy; float s = c.x, w = 1.0;
  for ( int i = - 3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec2 q = texture2D( tex, vUv + dir * float( i ) ).xy; float k = max( 0.0, 1.0 - abs( q.y - c.y ) / ( 0.05 * c.y + 0.05 ) ); s += q.x * k; w += k; }
  gl_FragColor = vec4( s / w, c.y, 0.0, 1.0 ); }`,
    { tex: { value: null }, dir: { value: new THREE.Vector2() } },
  );

  // ---- the wet ground: from every puddle a line of sight goes up and on until it meets something in the picture
  const ssrM = mat(
    `${PLACE} ${IGN} ${PUDDLE} uniform sampler2D tex; uniform mat4 uView, uCam; uniform vec2 uProj; varying vec2 vUv; uniform float uTime;
void main() {
  gl_FragColor = vec4( 0.0 );
  float dz = texture2D( tDepth, vUv ).x;
  if ( dz >= 1.0 ) return;
  vec3 e = place( vUv ); if ( e.z < - 90.0 ) return;
  vec3 w = ( uCam * vec4( e, 1.0 ) ).xyz;
  if ( w.y > 0.2 || w.y < - 0.1 ) return;
  float pool = ssPool( w.xz );
  float at = w.y > 0.1 ? 0.67 : 0.6; float wet = smoothstep( at - 0.07, at + 0.035, pool );
  if ( wet < 0.02 ) return;
  vec3 v = normalize( w - uCam[ 3 ].xyz );
  if ( v.y > - 0.01 ) return;
  vec2 rip = ( vec2( ssNoise( w.xz * 9.0 + uTime ), ssNoise( w.zx * 9.0 - uTime ) ) - 0.5 ) * 0.012 + ( vec2( ssNoise( w.xz * 60.0 ), ssNoise( w.zx * 60.0 + 9.0 ) ) - 0.5 ) * 0.16 * ( 1.0 - smoothstep( at, at + 0.035, pool ) );
  vec3 r = reflect( v, normalize( vec3( rip.x, 1.0, rip.y ) ) );
  vec3 d = ( uView * vec4( r, 0.0 ) ).xyz;
  float t = 0.12, gap = 0.22; float j = ign( gl_FragCoord.xy );
  vec3 hit = vec3( 0.0 ); float ok = 0.0;
  for ( int i = 0; i < 26; i ++ ) {
    vec3 q = e + d * ( t + gap * j );
    if ( q.z > - 0.15 ) break;
    vec2 uv = q.xy * uProj / - q.z * 0.5 + 0.5;
    if ( uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0 ) break;
    float s = texture2D( tDepth, uv ).x; float z = eyeZ( s );
    if ( s < 1.0 && q.z < z - 0.02 && q.z > z - 0.35 - gap * 1.6 ) {
      vec3 a = texture2D( tex, uv ).rgb; a /= 1.0 + 0.3 * max( a.r, max( a.g, a.b ) ); 
      vec2 f = smoothstep( vec2( 0.0 ), vec2( 0.12 ), uv ) * smoothstep( vec2( 0.0 ), vec2( 0.12 ), 1.0 - uv );
      hit = a; ok = f.x * f.y; break;
    }
    t += gap; gap *= 1.17;
  }
  float fres = 0.04 + 0.96 * pow( 1.0 + v.y, 5.0 );
  gl_FragColor = vec4( hit, ok * wet * min( 1.0, fres * 1.25 ) * smoothstep( 90.0, 50.0, - e.z ) );
}`,
    {
      ...lens,
      tex: { value: null },
      uView: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Matrix4() },
      uProj: { value: new THREE.Vector2() },
      uTime: { value: 0 },
    },
  );

  // (softened a little, each spot by what its neighbours found)
  const softM = mat(
    `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
void main() { vec4 s = vec4( 0.0 ); float w = 0.0;
  for ( int i = 0; i < 9; i ++ ) { vec2 o = vec2( float( i % 3 ) - 1.0, float( i / 3 ) - 1.0 ); vec4 q = texture2D( tex, vUv + o * px * 1.4 ); float k = 1.0 - 0.28 * dot( o, o ); s += vec4( q.rgb * q.a, q.a ) * k; w += k; }
  gl_FragColor = vec4( s.rgb / max( s.a, 0.0001 ), s.a / w ); }`,
    { tex: { value: null }, px: { value: new THREE.Vector2() } },
  );

  // ---- glow: what is bright, blurred wider and wider
  const brightM = mat(
    `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
vec3 g( vec2 o ) { vec3 c = clamp( texture2D( tex, vUv + o * px ).rgb, 0.0, 40.0 ); float l = max( c.r, max( c.g, c.b ) ); return c * smoothstep( 0.9, 2.4, l ) / ( 1.0 + l * 0.04 ); }
void main() { gl_FragColor = vec4( ( g( vec2( -1.0 ) ) + g( vec2( 1.0, -1.0 ) ) + g( vec2( -1.0, 1.0 ) ) + g( vec2( 1.0 ) ) ) * 0.25, 1.0 ); }`,
    { tex: { value: null }, px: { value: new THREE.Vector2() } },
  );
  const blurM = mat(
    `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
void main() { vec3 c = texture2D( tex, vUv ).rgb * 0.227;
  c += ( texture2D( tex, vUv + dir * 1.385 ).rgb + texture2D( tex, vUv - dir * 1.385 ).rgb ) * 0.316;
  c += ( texture2D( tex, vUv + dir * 3.231 ).rgb + texture2D( tex, vUv - dir * 3.231 ).rgb ) * 0.07;
  gl_FragColor = vec4( c, 1.0 ); }`,
    { tex: { value: null }, dir: { value: new THREE.Vector2() } },
  );

  const F = {
    tex: { value: null },
    tAo: { value: null },
    tSsr: { value: null },
    b1: { value: null },
    b2: { value: null },
    b3: { value: null },
    b4: { value: null },
    uHalf: { value: new THREE.Vector2() },
    uGlow: { value: 1 },
    uTime: { value: 0 },
    uFlash: { value: new THREE.Vector3() },
    uFlashAmt: { value: 0 },
    uDesat: { value: 0 },
    ...lens,
  };
  const finalM = mat(
    `uniform sampler2D tex, tAo, tSsr, b1, b2, b3, b4; uniform float uGlow, uTime, uFlashAmt, uDesat; uniform vec3 uFlash; uniform vec2 uHalf; varying vec2 vUv;
${IGN} ${PLACE}
void main() {
  vec2 e = vUv - 0.5; float r2 = dot( e, e );
  vec3 c = texture2D( tex, vUv ).rgb;
#ifdef FINE
  c.r = texture2D( tex, vUv + e * r2 * 0.0035 ).r; c.b = texture2D( tex, vUv - e * r2 * 0.0035 ).b;
  // of the four nearest spots of the half-size pictures, those as far away as this one count
  float z = - eyeZ( texture2D( tDepth, vUv ).x );
  vec2 q = vUv / uHalf - 0.5, f = fract( q ); vec2 b = ( floor( q ) + 0.5 ) * uHalf;
  float s = 0.0, w = 0.0001;
  for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i % 2 ), float( i / 2 ) ); vec2 a = texture2D( tAo, b + o * uHalf ).xy; vec2 m = mix( 1.0 - f, f, o ); float k = m.x * m.y * max( 0.001, 1.0 - abs( a.y - z ) / ( 0.04 * z + 0.05 ) ); s += a.x * k; w += k; }
  float ao = s / w;
  float lum = max( c.r, max( c.g, c.b ) );
  c *= mix( ao, 1.0, smoothstep( 0.35, 1.6, lum ) );
  vec4 m = texture2D( tSsr, vUv );
  c = mix( c, m.rgb + c * 0.35, m.a );
#endif
  c += ( texture2D( b1, vUv ).rgb * 0.5 + texture2D( b2, vUv ).rgb * 0.6 + texture2D( b3, vUv ).rgb * 0.7 + texture2D( b4, vUv ).rgb * 0.75 ) * uGlow;
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c *= mix( vec3( 0.95, 1.0, 1.06 ), vec3( 1.05, 1.0, 0.94 ), smoothstep( 0.05, 1.2, l ) ); // cool in the dark, warm in the light
  c = mix( vec3( l ), c, 1.08 - uDesat );
  c += uFlash * uFlashAmt * smoothstep( 0.05, 0.5, r2 * 2.2 );
  c *= 1.0 - 0.3 * smoothstep( 0.12, 0.62, r2 * 1.6 );
  gl_FragColor = vec4( max( c, 0.0 ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float t = dot( gl_FragColor.rgb, vec3( 0.33 ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, gl_FragColor.rgb * gl_FragColor.rgb * ( 3.0 - 2.0 * gl_FragColor.rgb ), 0.22 ); // a little more bite
  gl_FragColor.rgb += ( ign( gl_FragCoord.xy + fract( uTime ) * 61.0 ) - 0.5 ) * ( 0.004 + 0.012 * t * ( 1.0 - t ) );
}`,
    F,
    true,
  );

  function setTier(t) {
    tier = t;
    main?.depthTexture?.dispose();
    for (const x of [main, ssr, ...half, ...pairs.flat()]) x?.dispose();
    main = rt({ depthBuffer: true, samples: t.msaa });
    if (t.fine) {
      main.depthTexture = new THREE.DepthTexture(4, 4);
      main.depthTexture.type = THREE.UnsignedIntType;
      half = [rt(), rt()];
      ssr = rt();
    } else {
      half = [];
      ssr = null;
    }
    pairs = [1, 2, 3, 4].map(() => [rt(), rt()]);
    finalM.defines = t.fine ? { FINE: 1 } : {};
    finalM.needsUpdate = true;
    [W, H] = [0, 0];
  }
  const v2 = new THREE.Vector2();
  function size() {
    renderer.getDrawingBufferSize(v2);
    if (v2.x === W && v2.y === H) return;
    [W, H] = [Math.max(8, v2.x), Math.max(8, v2.y)];
    main.setSize(W, H);
    for (const h of half) h.setSize(W >> 1, H >> 1);
    ssr?.setSize(W >> 1, H >> 1);
    pairs.forEach((p, i) =>
      p.forEach((t) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1)))),
    );
    F.uHalf.value.set(1 / (W >> 1), 1 / (H >> 1));
  }
  const pass = (m, target) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(stage, cam);
  };
  const two = (m, src, [a, b], k = 1) => {
    m.uniforms.tex.value = src.texture;
    m.uniforms.dir.value.set(k / a.width, 0);
    pass(m, a);
    m.uniforms.tex.value = a.texture;
    m.uniforms.dir.value.set(0, k / a.height);
    pass(m, b);
    return b;
  };

  return {
    F,
    setTier,
    get target() {
      return main;
    },
    /** tiny: the whole chain into one small corner, only to have every shader ready. */
    render(scene, camera, { tiny = false, time = 0 } = {}) {
      size();
      if (tiny) main.viewport.set(0, 0, 8, 8);
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      if (tiny) main.viewport.set(0, 0, W, H);
      const auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      if (tier.fine) {
        const P = camera.projectionMatrix.elements;
        lens.tDepth.value = main.depthTexture;
        lens.uInv.value.set(1 / P[0], 1 / P[5], 0, 0);
        lens.uNF.value.set(camera.near, camera.far);
        aoM.uniforms.uPx.value.copy(F.uHalf.value);
        aoM.uniforms.uScale.value = P[5] / 2;
        pass(aoM, half[0]);
        smoothM.uniforms.tex.value = half[0].texture;
        smoothM.uniforms.dir.value.set(F.uHalf.value.x, 0);
        pass(smoothM, half[1]);
        smoothM.uniforms.tex.value = half[1].texture;
        smoothM.uniforms.dir.value.set(0, F.uHalf.value.y);
        pass(smoothM, half[0]);
        const S = ssrM.uniforms;
        S.tex.value = main.texture;
        S.uView.value.copy(camera.matrixWorldInverse);
        S.uCam.value.copy(camera.matrixWorld);
        S.uProj.value.set(P[0], P[5]);
        S.uTime.value = time % 100;
        pass(ssrM, half[1]);
        softM.uniforms.tex.value = half[1].texture;
        softM.uniforms.px.value.copy(F.uHalf.value);
        pass(softM, ssr);
        F.tAo.value = half[0].texture;
        F.tSsr.value = ssr.texture;
      }
      brightM.uniforms.tex.value = main.texture;
      brightM.uniforms.px.value.set(1 / W, 1 / H);
      pass(brightM, pairs[0][1]);
      let b = two(blurM, pairs[0][1], pairs[0]);
      F.b1.value = b.texture;
      for (let i = 1; i < 4; i++) {
        b = two(blurM, b, pairs[i]);
        F['b' + (i + 1)].value = b.texture;
      }
      F.tex.value = main.texture;
      F.uTime.value = time;
      pass(finalM, null);
      renderer.shadowMap.autoUpdate = auto;
    },
    dispose() {
      for (const x of [main, ssr, ...half, ...pairs.flat()]) x?.dispose();
    },
  };
}
