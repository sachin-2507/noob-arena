/* The last touch on every picture: light that glows round bright water, colour grading and a soft vignette.
   main.js calls renderFrame() once per frame. On Low (the start on phones) the scene is drawn straight to the screen. */

const gfxPost = (() => {
  if (LOWGFX) return null;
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
    { tex: { value: null }, thr: { value: 2.4 } },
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
  // drops of water on the glass: which way each bends the light (hud.js draws them)
  const lens = document.createElement('canvas');
  lens.width = 768;
  lens.height = 432;
  const lensT = new THREE.CanvasTexture(lens);
  lensT.generateMipmaps = false;
  lensT.minFilter = THREE.LinearFilter;
  // scene + bloom, colour grade, vignette, then the renderer's tone mapping and sRGB output
  const finalM = mat(
    `uniform sampler2D tex, b1, b2, lens; uniform float strength, vig, uDrops; varying vec2 vUv;
     void main(){
       vec4 w = uDrops > 0.0 ? texture2D(lens, vUv) : vec4(0.0);
       vec2 uv = vUv;
       float shine = 0.0;
       if (w.a > 0.02) {
         vec2 n = (w.xy * 2.0 - 1.0) * vec2(1.0, -1.0);
         uv = clamp(vUv - n * vec2(0.075, 0.13) * smoothstep(0.0, 0.5, w.a), 0.002, 0.998);
         shine = w.b * w.a;
       }
       vec3 c = texture2D(tex, uv).rgb * (1.0 - 0.16 * w.a) + shine * vec3(0.5, 0.52, 0.55) + (texture2D(b1, vUv).rgb * 0.6 + texture2D(b2, vUv).rgb * 0.9) * strength;
       float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
       c = mix(vec3(l), c, 1.04);                                  // a touch more colour
       c *= 1.0 + 0.55 * exp(-l * 7.0);                            // eyes open up in the shade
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
      lens: { value: lensT },
      uDrops: { value: 0 },
      strength: { value: 0.34 },
      vig: { value: 0.38 },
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
    lens,
    target: main,
    /** After the drops were drawn: n of them. */
    wet(n) {
      finalM.uniforms.uDrops.value = n;
      if (n) lensT.needsUpdate = true;
    },
    /** `tiny`: into one corner only, just to get everything ready. */
    render(tiny) {
      if (tiny) main.viewport.set(0, 0, 8, 8);
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      if (tiny) main.viewport.set(0, 0, W, H);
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

/** Orders the shaders of all that stands in the scene so far; the browser makes them while the rest is built. */
function orderShaders() {
  renderer.setRenderTarget(gfxPost ? gfxPost.target : null);
  REAL.order(renderer, scene, camera);
  renderer.setRenderTarget(null);
}
function renderFrame(tiny) {
  if (gfxPost) return gfxPost.render(tiny);
  if (tiny) renderer.setViewport(0, 0, 8, 8);
  renderer.render(scene, camera);
  if (tiny) renderer.setViewport(0, 0, innerWidth, innerHeight);
}
