// Rendering foundation: renderer, quality tiers, HDR image lighting, the night sky and the endless
// skyline around the city, moonlight with shadows that follow the player, and the post chain
// (ambient occlusion, bloom on lights only, a filmic grade, anti-aliasing).

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createMaterials } from './mats.js';
import { loadAsset } from './assets.js';
import { createFx } from './fx.js';

export const FOG_COLOR = new THREE.Color(0x0b1119);
const BLOOM = 0.36; // resting bloom strength; ult flashes push it up for a moment

const TIERS = {
  low: { ratio: 1, shadow: 1024, ao: false, bloomScale: 0.5, msaa: 0, fxaa: true, skyline: 120 },
  medium: { ratio: 1.5, shadow: 2048, ao: false, bloomScale: 0.75, msaa: 4, fxaa: false, skyline: 220 },
  high: { ratio: 2, shadow: 4096, ao: true, bloomScale: 1, msaa: 4, fxaa: false, skyline: 320 },
};

function pickQuality() {
  const touch = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  if (touch && small) return 'low';
  if (touch) return 'medium';
  return 'high';
}

export async function createEngine(canvas, { quality = 'auto', onProgress = () => {} } = {}) {
  const auto = quality === 'auto';
  let tierName = auto ? pickQuality() : quality;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0042);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
  camera.position.set(0, 4, 10);
  scene.add(camera);

  // ---- lights: a cool moon with shadows, a faint sky fill; the city adds street lights ----
  const moon = new THREE.DirectionalLight(0xa9bcff, 0.55);
  moon.position.set(-60, 120, 40);
  moon.castShadow = true;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.04;
  const sc = moon.shadow.camera;
  sc.left = sc.bottom = -55;
  sc.right = sc.top = 55;
  sc.near = 1;
  sc.far = 400;
  scene.add(moon, moon.target);
  const hemi = new THREE.HemisphereLight(0x3a4a66, 0x1a130c, 0.25);
  scene.add(hemi);
  const moonDir = new THREE.Vector3().copy(moon.position).normalize();

  // ---- environment: real HDR for reflections and image lighting ----
  // The game waits for it a few seconds at most: on a slow connection it starts with a generated
  // environment and swaps the HDR in when it arrives (phones: the same size, so no shader recompiles).
  const pmrem = new THREE.PMREMGenerator(renderer);
  onProgress(0.02, 'Lighting');
  const hdrFile =
    tierName === 'low' ? 'assets/hdr/modern_buildings_night_1k.hdr' : 'assets/hdr/rooftop_night_2k.hdr';
  let envTarget = null;
  const hdrReady = loadAsset(new RGBELoader(), hdrFile, () => onProgress(0.03, 'Lighting'))
    .then((hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const rt = pmrem.fromEquirectangular(hdr);
      hdr.dispose();
      if (envTarget) envTarget.dispose();
      envTarget = rt;
      scene.environment = rt.texture;
      scene.environmentIntensity = 0.42;
    })
    .catch((e) => console.warn('HDR failed, keeping the generated environment', e));
  const got = await Promise.race([hdrReady.then(() => true), new Promise((r) => setTimeout(r, 4000, false))]);
  if (!got || !scene.environment) {
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.2; // a bright studio: dimmer, to sit closer to the night HDR
  }
  hdrReady.finally(() => pmrem.dispose());

  // ---- sky dome and distant skyline (follow the camera, never reached) ----
  const sky = makeSky(moonDir);
  scene.add(sky.mesh);
  const skyline = makeSkyline(TIERS[tierName].skyline);
  scene.add(skyline.mesh, skyline.blink);

  // ---- materials and effects ----
  const mats = createMaterials(renderer, {
    quality: tierName,
    onProgress: (f) => onProgress(0.05 + f * 0.6, 'Textures'),
  });
  const engine = {
    THREE,
    renderer,
    scene,
    camera,
    mats,
    fx: null,
    quality: tierName,
    timeScale: 1,
    time: 0,
    moon,
  };
  engine.fx = createFx(engine);

  // ---- post-processing ----
  let composer, renderPass, aoPass, bloomPass, gradePass, outputPass, fxaaPass;
  const grade = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uFlash: { value: new THREE.Vector3() },
      uFlashAmt: { value: 0 },
      uDesat: { value: 0 },
      uVignette: { value: 0.42 },
      uGrain: { value: 0.02 },
      uAberr: { value: 0.0016 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float uTime, uFlashAmt, uDesat, uVignette, uGrain, uAberr;
      uniform vec3 uFlash; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5; float r2 = dot(c,c);
        vec2 off = c * r2 * uAberr * 8.0;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        // filmic split-tone: cool shadows, warm highlights
        float l = dot(col, vec3(0.2126,0.7152,0.0722));
        col *= mix(vec3(0.93,1.0,1.08), vec3(1.07,1.0,0.92), smoothstep(0.05, 1.2, l));
        // a touch of contrast around mid-grey (linear HDR, before tone mapping)
        col = 0.18 * pow(max(col, 0.0) / 0.18, vec3(1.07));
        col = mix(col, vec3(l), uDesat);
        // impact flash hugs the screen edges
        col += uFlash * uFlashAmt * smoothstep(0.05, 0.5, r2 * 2.2);
        col *= 1.0 - uVignette * smoothstep(0.12, 0.62, r2 * 1.6);
        col += (h(vUv * 913.0 + fract(uTime) * 61.0) - 0.5) * uGrain * (0.35 + l);
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  };

  function buildComposer() {
    const t = TIERS[tierName];
    composer?.dispose();
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: t.msaa });
    composer = new EffectComposer(renderer, rt);
    renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    aoPass = null;
    if (t.ao) {
      aoPass = new GTAOPass(scene, camera, size.x, size.y);
      aoPass.output = GTAOPass.OUTPUT.Default;
      aoPass.blendIntensity = 0.85;
      aoPass.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 2, scale: 1, samples: 12 });
      aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      composer.addPass(aoPass);
    }
    const bs = new THREE.Vector2(size.x * t.bloomScale, size.y * t.bloomScale);
    bloomPass = new UnrealBloomPass(bs, BLOOM, 0.4, 1.5);
    composer.addPass(bloomPass);
    gradePass = new ShaderPass(grade);
    composer.addPass(gradePass);
    outputPass = new OutputPass();
    composer.addPass(outputPass);
    fxaaPass = null;
    if (t.fxaa) {
      fxaaPass = new ShaderPass(FXAAShader);
      composer.addPass(fxaaPass);
    }
  }

  function applyTier() {
    const t = TIERS[tierName];
    const ratio = Math.min(window.devicePixelRatio || 1, t.ratio);
    renderer.setPixelRatio(ratio);
    moon.shadow.mapSize.set(t.shadow, t.shadow);
    if (moon.shadow.map) {
      moon.shadow.map.dispose();
      moon.shadow.map = null;
    }
    resize();
    buildComposer();
    engine.quality = tierName;
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      if (fxaaPass) {
        const pr = renderer.getPixelRatio();
        fxaaPass.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
      }
    }
  }
  window.addEventListener('resize', () => resize());

  applyTier();

  // ---- frame stats and adaptive quality ----
  const fpsHist = [];
  let lastStep = 0;
  let stats = { fps: 60, calls: 0, tris: 0 };

  const focus = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  Object.assign(engine, {
    sky,
    setQuality(q) {
      if (q === 'auto') q = pickQuality();
      if (!TIERS[q] || q === tierName) return;
      tierName = q;
      applyTier();
    },
    resize,
    shadowFocus(p) {
      focus.set(p.x, p.y, p.z);
    },
    pulse(kind) {
      const u = grade.uniforms;
      if (kind === 'hit') {
        u.uFlash.value.set(0.9, 0.05, 0.02);
        u.uFlashAmt.value = Math.max(u.uFlashAmt.value, 0.55);
      } else if (kind === 'ult') {
        u.uFlash.value.set(0.5, 0.7, 1);
        u.uFlashAmt.value = 0.35;
        bloomPass.strength = 1.4;
      } else if (kind === 'down') {
        u.uDesat.value = 0.85;
      } else if (kind === 'boss') {
        u.uFlash.value.set(1, 0.25, 0.05);
        u.uFlashAmt.value = 0.45;
      } else if (kind === 'heal') {
        u.uFlash.value.set(0.1, 0.9, 0.4);
        u.uFlashAmt.value = 0.25;
      }
    },
    setDesat(v) {
      grade.uniforms.uDesat.value = v;
    },
    worldToScreen(v) {
      tmp.set(v.x, v.y, v.z).project(camera);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      return {
        x: (tmp.x * 0.5 + 0.5) * w,
        y: (-tmp.y * 0.5 + 0.5) * h,
        visible: tmp.z < 1 && tmp.z > -1,
        ndc: { x: tmp.x, y: tmp.y },
      };
    },
    render(dt) {
      const sdt = dt * engine.timeScale;
      engine.time += dt;
      renderer.info.reset();
      // shadow camera follows the hero, snapped to texels so shadows do not shimmer
      const texel = 110 / moon.shadow.mapSize.x;
      const fx = Math.round(focus.x / texel) * texel;
      const fz = Math.round(focus.z / texel) * texel;
      moon.target.position.set(fx, 0, fz);
      moon.position.set(fx + moonDir.x * 200, moonDir.y * 200, fz + moonDir.z * 200);
      sky.mesh.position.copy(camera.position);
      skyline.mesh.position.set(camera.position.x * 0.92, 0, camera.position.z * 0.92);
      skyline.blink.position.copy(skyline.mesh.position);
      sky.uniforms.uTime.value = engine.time;
      skyline.uniforms.uTime.value = engine.time;
      engine.fx.update(sdt, dt);
      // post uniforms decay
      const u = grade.uniforms;
      u.uTime.value = engine.time;
      u.uFlashAmt.value = Math.max(0, u.uFlashAmt.value - dt * 2.2);
      if (engine.keepDesat == null) u.uDesat.value = Math.max(0, u.uDesat.value - dt * 0.8);
      bloomPass.strength += (BLOOM - bloomPass.strength) * Math.min(1, dt * 4);
      composer.render(dt);
      // stats
      fpsHist.push(dt);
      if (fpsHist.length > 120) fpsHist.shift();
      const avg = fpsHist.reduce((a, b) => a + b, 0) / fpsHist.length;
      stats = {
        fps: Math.round(1 / Math.max(avg, 1e-3)),
        calls: renderer.info.render.calls,
        tris: renderer.info.render.triangles,
      };
      if (auto && engine.time - lastStep > 6 && fpsHist.length >= 120 && stats.fps < 42 && !document.hidden) {
        lastStep = engine.time;
        const order = ['high', 'medium', 'low'];
        const i = order.indexOf(tierName);
        if (i < order.length - 1) {
          console.info(`[engine] ${stats.fps} fps: quality ${tierName} → ${order[i + 1]}`);
          engine.setQuality(order[i + 1]);
          fpsHist.length = 0;
        }
      }
    },
    /** Compile every shader up front so the first lightning bolt does not hitch. */
    async warm() {
      // async where the browser can compile in parallel, so phones do not freeze for seconds here
      try {
        // compile for where the scene really draws: the composer's linear buffer, not the screen (sRGB).
        // Compiling for the screen built every material a second time on the first mission frame.
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(composer.readBuffer);
        let done = null;
        try {
          if (renderer.compileAsync)
            done = renderer.compileAsync(scene, camera); // programs are created now
          else renderer.compile(scene, camera);
        } finally {
          renderer.setRenderTarget(prev);
        }
        // never wait more than 8 s: whatever is left compiles on first use
        if (done) await Promise.race([done, new Promise((r) => setTimeout(r, 8000))]);
      } catch (e) {
        console.warn('[engine] shader warm-up skipped', e);
      }
    },
    stats: () => stats,
    dispose() {
      composer.dispose();
      renderer.dispose();
    },
  });
  return engine;
}

// ---------------------------------------------------------------------------------------------------------
// Night sky: deep blue-black zenith, sodium-orange light pollution on the horizon, slow clouds lit from
// below by the city, faint stars and a hazy moon. Rendered in linear HDR so the moon blooms.

function makeSky(moonDir) {
  const uniforms = { uTime: { value: 0 }, uMoon: { value: moonDir.clone() } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uMoon; varying vec3 vDir;
      float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
      float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 zenith = vec3(0.004, 0.007, 0.018);
        vec3 horizon = vec3(0.075, 0.06, 0.06);
        vec3 col = mix(horizon, zenith, smoothstep(-0.02, 0.45, h));
        col += vec3(0.32, 0.17, 0.08) * 0.22 * exp(-max(h,0.0) * 9.0);   // light pollution
        // clouds on a plane above the city
        float hh = max(h, 0.015);
        vec2 cp = d.xz / hh * 0.9 + vec2(uTime * 0.004, uTime * 0.0015);
        float cl = smoothstep(0.42, 0.85, fbm(cp));
        vec3 cloudCol = mix(vec3(0.05, 0.045, 0.05), vec3(0.16, 0.1, 0.07), exp(-hh * 5.0));
        float cfade = smoothstep(0.0, 0.08, h);
        // stars where the sky is clear
        vec2 sp = d.xz / (h + 1.0) * 380.0;
        float st = step(0.9965, hash(floor(sp))) * smoothstep(0.15, 0.5, h) * (0.6 + 0.4 * sin(uTime * 3.0 + hash(floor(sp)) * 40.0));
        col += vec3(0.6, 0.7, 1.0) * st * (1.0 - cl) * 0.5;
        // moon disc and halo
        float md = dot(d, normalize(uMoon));
        col += vec3(0.9, 0.95, 1.0) * smoothstep(0.99955, 0.9997, md) * 5.0;
        col += vec3(0.25, 0.3, 0.45) * pow(max(md, 0.0), 180.0) * 0.6 + vec3(0.06, 0.07, 0.1) * pow(max(md,0.0), 12.0) * 0.25;
        col = mix(col, cloudCol, cl * cfade * 0.92);
        // below the horizon: dark haze (hidden by the skyline anyway)
        col = mix(col, vec3(0.03, 0.035, 0.045), smoothstep(0.0, -0.05, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1300, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------------------------------------
// Distant skyline: hundreds of towers on a ring beyond the playable city, with procedural lit windows,
// haze at their feet and blinking red aircraft lights, so the city feels endless.

function makeSkyline(count) {
  const R = mulberry(77);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const uniforms = { uTime: { value: 0 }, uFog: { value: FOG_COLOR.clone() } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: false,
    vertexShader: /* glsl */ `
      attribute vec4 aInfo; // seed, window width, floor height, lit fraction
      varying vec3 vW; varying vec3 vN; varying vec4 vInfo; varying vec3 vScale; varying vec3 vLocal;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vInfo = aInfo;
        vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLocal = position * vScale;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uFog;
      varying vec3 vW; varying vec3 vN; varying vec4 vInfo; varying vec3 vScale; varying vec3 vLocal;
      float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec3 base = vec3(0.012, 0.014, 0.02);
        vec3 col = base;
        if (abs(vN.y) < 0.5) {
          float u = abs(vN.x) > 0.5 ? vLocal.z : vLocal.x;
          vec2 cell = floor(vec2(u / vInfo.y, vLocal.y / vInfo.z));
          vec2 f = fract(vec2(u / vInfo.y, vLocal.y / vInfo.z));
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.8);
          float r = hash(cell + vInfo.x * 31.7);
          float lit = step(1.0 - vInfo.w, r) * win;
          vec3 wc = mix(vec3(1.0, 0.62, 0.3), vec3(0.65, 0.8, 1.0), step(0.6, hash(cell * 1.7 + vInfo.x)));
          col += wc * lit * (0.6 + 1.6 * hash(cell + 3.1)) * 0.9;
          col += vec3(0.02, 0.025, 0.035) * win;
        }
        // atmospheric haze, thicker at the feet of the towers
        float d = length(vW.xz - cameraPosition.xz);
        float haze = clamp(1.0 - exp(-d * 0.0016), 0.0, 1.0) * mix(1.0, 0.55, smoothstep(0.0, 160.0, vW.y));
        col = mix(col, uFog * 1.3 + vec3(0.05, 0.03, 0.015) * exp(-vW.y * 0.02), haze);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const info = new Float32Array(count * 4);
  const m = new THREE.Matrix4();
  const tops = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + R() * 0.03;
    const r = 430 + R() * 520 + (i % 3) * 30;
    const w = 18 + R() * 40;
    const d = 18 + R() * 40;
    const near = r < 650;
    const h = (near ? 30 : 60) + Math.pow(R(), 2.2) * (near ? 160 : 260);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    m.compose(
      new THREE.Vector3(x, 0, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * Math.PI),
      new THREE.Vector3(w, h, d),
    );
    mesh.setMatrixAt(i, m);
    info.set([R() * 100, 2.6 + R() * 2.2, 3.4 + R() * 0.8, 0.08 + R() * 0.25], i * 4);
    if (h > 120) tops.push(new THREE.Vector3(x, h + 3, z));
  }
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;

  // blinking aircraft warning lights
  const bGeo = new THREE.BufferGeometry().setFromPoints(tops);
  const phase = new Float32Array(tops.length).map(() => R() * 6);
  bGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const blink = new THREE.Points(
    bGeo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aPhase; uniform float uTime; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          vA = step(0.82, fract(uTime * 0.5 + aPhase)); gl_PointSize = 900.0 / -mv.z; }`,
      fragmentShader: /* glsl */ `
        varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(4.0,0.2,0.1) * vA * smoothstep(0.5, 0.0, r), 1.0); }`,
    }),
  );
  blink.frustumCulled = false;
  return { mesh, blink, uniforms };
}

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
