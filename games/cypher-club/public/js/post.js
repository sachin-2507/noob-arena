/* global THREE */
// The camera's film: the picture is made in full brightness, what shines spreads, and it is then exposed, toned
// and printed. Also the dance floor's reflection.
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
TRI.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const NONE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
NONE.needsUpdate = true;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

export class Film {
  constructor(renderer, { samples = 4, levels = 5 } = {}) {
    this.r = renderer;
    this.ok = renderer.capabilities.isWebGL2 && !!renderer.extensions.get('EXT_color_buffer_float');
    if (!this.ok)
      this.ok = renderer.capabilities.isWebGL2 && !!renderer.extensions.get('EXT_color_buffer_half_float');
    this.exposure = 1;
    this.fade = 1; // 0 is black
    this.flash = 0;
    this.warm = 0;
    this.time = 0;
    if (!this.ok) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputEncoding = THREE.sRGBEncoding;
      return;
    }
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputEncoding = THREE.LinearEncoding;
    const opt = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples });
    this.chain = Array.from({ length: levels }, () => new THREE.WebGLRenderTarget(4, 4, opt));
    const mat = (uniforms, fragmentShader, more) =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VS,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        ...more,
      });
    this.down = mat(
      { map: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } },
      `varying vec2 vUv; uniform sampler2D map; uniform vec2 px; uniform float first;
vec3 s( vec2 o ) { vec3 c = min( texture2D( map, vUv + o * px ).rgb, vec3( 40.0 ) ); return c; }
void main() {
  vec3 a = s( vec2( -1.0, -1.0 ) ), b = s( vec2( 1.0, -1.0 ) ), c = s( vec2( -1.0, 1.0 ) ), d = s( vec2( 1.0, 1.0 ) ), e = s( vec2( 0.0 ) );
  vec3 k;
  if ( first > 0.5 ) {
    // weigh down lone bright specks, so they do not flicker; keep only what is brighter than paper
    vec4 w = 1.0 / ( 1.0 + vec4( max( a.r, max( a.g, a.b ) ), max( b.r, max( b.g, b.b ) ), max( c.r, max( c.g, c.b ) ), max( d.r, max( d.g, d.b ) ) ) );
    k = ( a * w.x + b * w.y + c * w.z + d * w.w ) / ( w.x + w.y + w.z + w.w );
    float l = max( k.r, max( k.g, k.b ) );
    k *= smoothstep( 0.55, 1.7, l );
  } else k = ( a + b + c + d ) * 0.2 + e * 0.2;
  gl_FragColor = vec4( k, 1.0 );
}`,
    );
    this.up = mat(
      { map: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } },
      `varying vec2 vUv; uniform sampler2D map; uniform vec2 px; uniform float k;
void main() {
  vec3 c = texture2D( map, vUv ).rgb * 4.0;
  c += ( texture2D( map, vUv + px * vec2( 1, 0 ) ).rgb + texture2D( map, vUv - px * vec2( 1, 0 ) ).rgb + texture2D( map, vUv + px * vec2( 0, 1 ) ).rgb + texture2D( map, vUv - px * vec2( 0, 1 ) ).rgb ) * 2.0;
  c += texture2D( map, vUv + px ).rgb + texture2D( map, vUv - px ).rgb + texture2D( map, vUv + px * vec2( 1, -1 ) ).rgb + texture2D( map, vUv + px * vec2( -1, 1 ) ).rgb;
  gl_FragColor = vec4( c / 16.0 * k, 1.0 );
}`,
      { blending: THREE.AdditiveBlending, transparent: true },
    );
    this.last = mat(
      {
        map: { value: null },
        glow: { value: null },
        exposure: { value: 1 },
        bloom: { value: 0.13 },
        fade: { value: 1 },
        flash: { value: 0 },
        time: { value: 0 },
        size: { value: new THREE.Vector2() },
      },
      `varying vec2 vUv; uniform sampler2D map, glow; uniform float exposure, bloom, fade, flash, time; uniform vec2 size;
vec3 aces( vec3 c ) {
  const mat3 A = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 );
  const mat3 B = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
  c = A * c; c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 );
  return clamp( B * c, 0.0, 1.0 );
}
float h( vec2 p ) { p = fract( p * vec2( 443.897, 441.423 ) ); p += dot( p, p.yx + 19.19 ); return fract( ( p.x + p.y ) * p.x ); }
#ifdef SMOOTH
// edges smoothed on the finished picture (after Lottes): cheaper than drawing everything four times over
vec3 f( vec2 uv ) { vec3 c = texture2D( map, uv ).rgb * exposure; return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
float lum( vec3 c ) { return dot( c, vec3( 0.35, 0.5, 0.15 ) ); }
vec3 clean( vec2 uv ) {
  vec2 px = 1.0 / size;
  vec3 m = f( uv );
  float a = lum( f( uv - px ) ), b = lum( f( uv + vec2( px.x, -px.y ) ) ), c = lum( f( uv + vec2( -px.x, px.y ) ) ), d = lum( f( uv + px ) ), e = lum( m );
  float lo = min( e, min( min( a, b ), min( c, d ) ) ), hi = max( e, max( max( a, b ), max( c, d ) ) );
  if ( hi - lo > max( 0.012, hi * 0.09 ) ) {
    vec2 dir = vec2( c + d - a - b, a + c - b - d );
    dir = clamp( dir / ( min( abs( dir.x ), abs( dir.y ) ) + max( ( a + b + c + d ) * 0.03, 0.004 ) ), -8.0, 8.0 ) * px;
    vec3 A = 0.5 * ( f( uv - dir * 0.1667 ) + f( uv + dir * 0.1667 ) );
    vec3 B = A * 0.5 + 0.25 * ( f( uv - dir * 0.5 ) + f( uv + dir * 0.5 ) );
    float l = lum( B );
    m = l < lo || l > hi ? A : B;
  }
  return m / max( 1.0 - max( m.r, max( m.g, m.b ) ), 0.004 ) / exposure;
}
#else
vec3 clean( vec2 uv ) { return texture2D( map, uv ).rgb; }
#endif
void main() {
  vec3 c = clean( vUv );
  c = mix( c, texture2D( glow, vUv ).rgb, bloom );
  vec2 q = vUv - 0.5; q.x *= mix( 1.0, size.x / size.y, 0.35 );
  c *= 1.0 - 0.95 * smoothstep( 0.25, 1.05, dot( q, q ) * 2.0 );
  c = aces( c * exposure / 0.6 * ( 1.0 + flash ) );
  // print: a little warmth in the lights, the darks never quite black
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.12 );
  c = c * vec3( 1.0, 0.985, 0.965 ) + vec3( 0.0045, 0.003, 0.004 ) * ( 1.0 - c );
  c = mix( c * 12.92, 1.055 * pow( max( c, 0.0 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  float n = h( floor( vUv * size ) + fract( time ) * 61.0 ) - 0.5;
  c += n * ( 0.018 + 0.022 * ( 1.0 - c ) );
  gl_FragColor = vec4( c * fade, 1.0 );
}`,
      samples ? {} : { defines: { SMOOTH: 1 } },
    );
    this.quad = new THREE.Mesh(TRI, this.last);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.Camera();
  }
  size(w, h, ratio) {
    this.r.setPixelRatio(ratio);
    this.r.setSize(w, h, false);
    if (!this.ok) return;
    let [x, y] = [Math.max(8, Math.floor(w * ratio)), Math.max(8, Math.floor(h * ratio))];
    this.main.setSize(x, y);
    this.last.uniforms.size.value.set(x, y);
    // the glow is worked out on a picture of fixed size, so it is as wide on every screen
    const k = Math.min(1, 540 / y);
    [x, y] = [x * k, y * k];
    for (const t of this.chain) {
      t.setSize(Math.max(2, Math.floor(x)), Math.max(2, Math.floor(y)));
      x /= 2;
      y /= 2;
    }
  }
  pass(m, to) {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.scene, this.cam);
  }
  draw(scene, cam, dt = 0.016) {
    const { r } = this;
    this.time += dt;
    if (!this.ok) {
      r.toneMappingExposure = this.exposure * this.fade * 1.05;
      r.setRenderTarget(null);
      return r.render(scene, cam);
    }
    r.setRenderTarget(this.main);
    r.clear();
    r.render(scene, cam);
    const auto = r.autoClear;
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    let src = this.main;
    this.chain.forEach((t, i) => {
      const u = this.down.uniforms;
      u.map.value = src.texture;
      u.px.value.set(1 / src.width, 1 / src.height).multiplyScalar(i ? 1 : 1);
      u.first.value = i ? 0 : 1;
      this.pass(this.down, t);
      src = t;
    });
    for (let i = this.chain.length - 1; i > 0; i--) {
      const u = this.up.uniforms;
      u.map.value = this.chain[i].texture;
      u.px.value.set(1 / this.chain[i].width, 1 / this.chain[i].height);
      u.k.value = 0.95;
      this.pass(this.up, this.chain[i - 1]);
    }
    const u = this.last.uniforms;
    u.map.value = this.main.texture;
    u.glow.value = this.chain[0].texture;
    u.exposure.value = this.exposure;
    u.fade.value = this.fade;
    u.flash.value = this.flash;
    u.time.value = this.time;
    this.pass(this.last, null);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }
}

/** The room seen again in the floor: drawn from under it at part of the size, softer the further it is from what it shows. */
export class Mirror {
  constructor(renderer, materials, { scale = 0.5 } = {}) {
    this.r = renderer;
    this.scale = scale;
    this.on = true;
    this.t = new THREE.WebGLRenderTarget(8, 8, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
    });
    this.cam = new THREE.PerspectiveCamera();
    this.u = {
      mirMap: { value: this.t.texture },
      mirMat: { value: new THREE.Matrix4() },
      mirK: { value: 0 },
    };
    for (const [m, k, blur] of materials) this.fit(m, k, blur);
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
  }
  /** Gives a floor's material the reflection: k how strong, blur how soft. */
  fit(m, k, blur) {
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      before.call(m, sh, r);
      Object.assign(sh.uniforms, this.u);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D mirMap; uniform mat4 mirMat; uniform float mirK;',
        )
        .replace(
          '#include <output_fragment>',
          `outgoingLight -= reflectedLight.directSpecular * 0.72;
if ( mirK > 0.0 && vRlW.y < 0.05 ) {
  vec3 mv = cameraPosition - vRlW; float md = length( mv );
  vec3 mn = inverseTransformDirection( normal, viewMatrix );
  vec4 mp = mirMat * vec4( vRlW + vec3( mn.x, 0.0, mn.z ) * 0.22, 1.0 );
  vec2 mq = mp.xy / mp.w;
  float mr = clamp( roughnessFactor * ${blur.toFixed(2)}, 0.0, 1.0 );
  float lod = 1.0 + mr * 5.0;
  vec3 mc = textureLod( mirMap, mq, lod ).rgb * 0.5 + textureLod( mirMap, mq + vec2( 0.0, 0.006 * mr ), lod ).rgb * 0.25 + textureLod( mirMap, mq - vec2( 0.0, 0.006 * mr ), lod ).rgb * 0.25;
  float mf = 0.045 + 0.95 * pow( 1.0 - clamp( mv.y / md, 0.0, 1.0 ), 4.0 );
  outgoingLight += min( mc, vec3( 6.0 ) ) * mf * mirK * ${k.toFixed(2)} * ( 1.0 - 0.6 * mr );
}
#include <output_fragment>`,
        );
    };
    m.customProgramCacheKey = () => `${key.call(m)}mir${k}${blur}`;
    m.needsUpdate = true;
  }
  size(w, h, ratio) {
    this.t.setSize(
      Math.max(8, Math.floor(w * ratio * this.scale)),
      Math.max(8, Math.floor(h * ratio * this.scale)),
    );
  }
  draw(scene, cam, hide, y = 0) {
    this.u.mirK.value = this.on && cam.position.y > 0.03 ? 1 : 0;
    if (!this.u.mirK.value) return;
    const { r, cam: c } = this;
    c.projectionMatrix.copy(cam.projectionMatrix);
    // the camera's twin below the floor
    const e = cam.matrixWorld.elements;
    const pos = new THREE.Vector3(e[12], 2 * y - e[13], e[14]);
    const f = new THREE.Vector3(-e[8], e[9], -e[10]);
    const up = new THREE.Vector3(e[4], -e[5], e[6]);
    c.position.copy(pos);
    c.up.copy(up);
    c.lookAt(pos.clone().add(f));
    c.updateMatrix();
    c.updateMatrixWorld(true);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    // cut away what is under the floor: tilt the near plane onto it
    const n = new THREE.Vector3(0, 1, 0);
    this.plane
      .setFromNormalAndCoplanarPoint(n, new THREE.Vector3(0, y + 0.005, 0))
      .applyMatrix4(c.matrixWorldInverse);
    const { normal: N, constant } = this.plane;
    const p = c.projectionMatrix.elements;
    const q = new THREE.Vector4(
      (Math.sign(N.x) + p[8]) / p[0],
      (Math.sign(N.y) + p[9]) / p[5],
      -1,
      (1 + p[10]) / p[14],
    );
    this.clip
      .set(N.x, N.y, N.z, constant)
      .multiplyScalar(2 / (N.x * q.x + N.y * q.y + N.z * q.z + constant * q.w));
    p[2] = this.clip.x;
    p[6] = this.clip.y;
    p[10] = this.clip.z + 1;
    p[14] = this.clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.u.mirMat.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);
    const was = hide.map((x) => x.visible);
    hide.forEach((x) => (x.visible = false));
    const k = this.u.mirK.value;
    this.u.mirK.value = 0;
    this.u.mirMap.value = NONE; // (a picture may not be read while it is being painted)
    const sh = r.shadowMap.autoUpdate;
    const target = r.getRenderTarget();
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.t);
    r.clear();
    r.render(scene, c);
    r.setRenderTarget(target);
    r.shadowMap.autoUpdate = sh;
    this.u.mirK.value = k;
    this.u.mirMap.value = this.t.texture;
    hide.forEach((x, i) => (x.visible = was[i]));
  }
}

/** What shiny things reflect: the room itself, taken from its middle. */
export function roomLight(renderer, scene, at) {
  const cube = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const cam = new THREE.CubeCamera(0.1, 40, cube);
  cam.position.copy(at);
  const [tone, enc] = [renderer.toneMapping, renderer.outputEncoding];
  renderer.toneMapping = THREE.NoToneMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  const old = scene.environment;
  let out;
  for (let i = 0; i < 2; i++) {
    cam.update(renderer, scene);
    out = pm.fromCubemap(cube.texture).texture;
    scene.environment = out;
  }
  scene.environment = old;
  renderer.toneMapping = tone;
  renderer.outputEncoding = enc;
  pm.dispose();
  cube.dispose();
  return out;
}
