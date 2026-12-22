/* Post-processing: bloom (glowing lava, energy and eyes), colour grading and a soft vignette.
   main.js calls renderFrame() once per frame. On 'low' quality (default on phones) the scene is drawn straight to the screen. */

const gfxPost = (() => {
  if (!HQ) return null;
  const gl2 = renderer.capabilities.isWebGL2;
  const half =
    gl2 || renderer.extensions.has('EXT_color_buffer_half_float')
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType;
  const rt = (w, h, depth) => {
    const t = new THREE.WebGLRenderTarget(w, h, { type: half, depthBuffer: depth });
    t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    return t;
  };
  const main = rt(1, 1, true);
  if (gl2) main.samples = 4; // smooth edges (the canvas itself has antialiasing off on High)
  const bright = rt(1, 1, false),
    blurA = [rt(1, 1, false), rt(1, 1, false)],
    blurB = [rt(1, 1, false), rt(1, 1, false)];

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const fsScene = new THREE.Scene();
  fsScene.add(quad);
  const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const mat = (frag, uniforms, screen = false) =>
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: frag,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: screen,
    });

  // keep only the bright parts (soft threshold)
  const brightM = mat(
    `uniform sampler2D tex; uniform float thr; varying vec2 vUv;
     void main(){ vec3 c = clamp(texture2D(tex, vUv).rgb, 0.0, 40.0); float l = max(c.r, max(c.g, c.b));
       float k = clamp((l - thr) / (l + 0.0001), 0.0, 1.0); gl_FragColor = vec4(c * k * k, 1.0); }`,
    { tex: { value: null }, thr: { value: 1.35 } },
  );
  // 9-tap gaussian blur in one direction
  const blurM = mat(
    `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
     void main(){ vec3 c = texture2D(tex, vUv).rgb * 0.227;
       c += texture2D(tex, vUv + dir * 1.385).rgb * 0.316; c += texture2D(tex, vUv - dir * 1.385).rgb * 0.316;
       c += texture2D(tex, vUv + dir * 3.231).rgb * 0.070; c += texture2D(tex, vUv - dir * 3.231).rgb * 0.070;
       gl_FragColor = vec4(c, 1.0); }`,
    { tex: { value: null }, dir: { value: new THREE.Vector2() } },
  );
  // scene + bloom, colour grade, vignette, then the renderer's tone mapping and sRGB output
  const finalM = mat(
    `uniform sampler2D tex, b1, b2; uniform float strength, vig; varying vec2 vUv;
     void main(){
       vec3 c = texture2D(tex, vUv).rgb + (texture2D(b1, vUv).rgb * 0.6 + texture2D(b2, vUv).rgb * 0.9) * strength;
       float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
       c = mix(vec3(l), c, 1.04);                                  // a touch more colour
       c *= mix(vec3(0.97, 0.99, 1.04), vec3(1.03, 1.0, 0.96), clamp(l, 0.0, 1.0)); // cool shadows, warm highlights
       vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * vig;
       gl_FragColor = vec4(c, 1.0);
       #include <tonemapping_fragment>
       #include <encodings_fragment>
     }`,
    {
      tex: { value: null },
      b1: { value: null },
      b2: { value: null },
      strength: { value: 0.4 },
      vig: { value: 0.5 },
    },
    true,
  );

  let W = 0,
    H = 0;
  function size() {
    const pr = renderer.getPixelRatio();
    W = Math.floor(innerWidth * pr);
    H = Math.floor(innerHeight * pr);
    main.setSize(W, H);
    bright.setSize(W >> 1, H >> 1);
    blurA.forEach((t) => t.setSize(W >> 1, H >> 1));
    blurB.forEach((t) => t.setSize(W >> 2, H >> 2));
  }
  addEventListener('resize', size);
  size();

  const pass = (m, target) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(fsScene, cam);
  };
  function blur(src, pair, w, h) {
    blurM.uniforms.tex.value = src.texture;
    blurM.uniforms.dir.value.set(1 / w, 0);
    pass(blurM, pair[0]);
    blurM.uniforms.tex.value = pair[0].texture;
    blurM.uniforms.dir.value.set(0, 1 / h);
    pass(blurM, pair[1]);
    return pair[1];
  }
  return {
    target: main,
    render() {
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      brightM.uniforms.tex.value = main.texture;
      pass(brightM, bright);
      const b1 = blur(bright, blurA, W >> 1, H >> 1);
      const b2 = blur(b1, blurB, W >> 2, H >> 2);
      finalM.uniforms.tex.value = main.texture;
      finalM.uniforms.b1.value = b1.texture;
      finalM.uniforms.b2.value = b2.texture;
      pass(finalM, null);
    },
  };
})();

function renderFrame() {
  if (gfxPost) return gfxPost.render();
  renderer.render(scene, camera);
}
/** Orders the shaders of all that stands in the scene; the browser makes them while the game goes on loading. */
function orderShaders() {
  renderer.setRenderTarget(gfxPost ? gfxPost.target : null);
  REAL.order(renderer, scene, camera);
  renderer.setRenderTarget(null);
}
