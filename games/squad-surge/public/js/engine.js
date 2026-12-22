// Rendering foundation: renderer, quality tiers, the sky after sunset and the endless skyline around the city, the
// light and the reflections they give (taken from the city itself), the last glow of the day with shadows that follow
// the player, and the picture's development (see post.js).

import * as THREE from 'three';
import { createMaterials } from './mats.js';
import { createPost } from './post.js';
import { lendLights } from './light.js';
import { dress } from './bodies.js';
import { createFx } from './fx.js';

export const FOG_COLOR = new THREE.Color().setRGB(0.05, 0.068, 0.115); // (linear light, as is all of the sky)

const TIERS = {
  low: { ratio: 1, shadow: 1024, fine: false, msaa: 2, skyline: 120, lights: 3 },
  medium: { ratio: 1.25, shadow: 2048, fine: false, msaa: 4, skyline: 220, lights: 4 },
  high: { ratio: 1.5, shadow: 2048, fine: true, msaa: 4, skyline: 320, lights: 4 },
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
  renderer.toneMappingExposure = 1.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // (shadows are cast by the light shapes; what the picture itself shows has been listed by then)
  const cast = renderer.shadowMap.render;
  renderer.shadowMap.render = (lights, sc, cam) => {
    if (!renderer.shadowMap.autoUpdate || !lights.length) return;
    dress('far');
    cast.call(renderer.shadowMap, lights, sc, cam);
    dress('back');
  };
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0042);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
  camera.position.set(0, 4, 10);
  scene.add(camera);

  // ---- lights: the glow left in the sky, from high up, with shadows; the city adds its lamps ----
  const moon = new THREE.DirectionalLight(0xb7c6ff, 0.85);
  moon.position.set(-60, 120, 40);
  moon.castShadow = true;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.04;
  moon.shadow.radius = 2.5;
  const REACH = 42;
  const sc = moon.shadow.camera;
  sc.left = sc.bottom = -REACH;
  sc.right = sc.top = REACH;
  sc.near = 1;
  sc.far = 400;
  scene.add(moon, moon.target);
  const moonDir = new THREE.Vector3().copy(moon.position).normalize();
  const lend = lendLights(scene, TIERS[tierName].lights);

  // ---- sky dome and distant skyline (follow the camera, never reached) ----
  onProgress(0.02, 'Lighting');
  const sky = makeSky(moonDir);
  scene.add(sky.mesh);
  const skyline = makeSkyline(TIERS[tierName].skyline);
  scene.add(skyline.mesh, skyline.blink);

  // ---- what lights and is mirrored in everything: first the sky alone, then the city as it stands ----
  let envTarget = null;
  const setEnv = (make) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const t = make(pmrem);
    envTarget?.dispose();
    envTarget = t;
    scene.environment = t.texture;
    pmrem.dispose();
  };
  {
    const dome = new THREE.Scene();
    dome.add(sky.mesh);
    setEnv((g) => g.fromScene(dome, 0, 1, 1500));
    scene.add(sky.mesh);
  }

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
    clock: { value: 0 }, // (the same time, as an input for shaders)
    moon,
  };
  engine.fx = createFx(engine);

  // ---- the picture's development ----
  const post = createPost(renderer);
  const grade = post.F;
  let glow = 1; // (a hero's great blow lights the whole picture for a moment)

  function applyTier() {
    const t = TIERS[tierName];
    const ratio = Math.min(window.devicePixelRatio || 1, t.ratio);
    renderer.setPixelRatio(ratio);
    moon.shadow.mapSize.set(t.shadow, t.shadow);
    if (moon.shadow.map) {
      moon.shadow.map.dispose();
      moon.shadow.map = null;
    }
    post.setTier(t);
    resize();
    engine.quality = tierName;
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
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
      const u = grade;
      if (kind === 'hit') {
        u.uFlash.value.set(0.9, 0.05, 0.02);
        u.uFlashAmt.value = Math.max(u.uFlashAmt.value, 0.55);
      } else if (kind === 'ult') {
        u.uFlash.value.set(0.5, 0.7, 1);
        u.uFlashAmt.value = 0.35;
        glow = 3;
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
      grade.uDesat.value = v;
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
      const texel = (REACH * 2) / moon.shadow.mapSize.x;
      const fx = Math.round(focus.x / texel) * texel;
      const fz = Math.round(focus.z / texel) * texel;
      moon.target.position.set(fx, 0, fz);
      moon.position.set(fx + moonDir.x * 200, moonDir.y * 200, fz + moonDir.z * 200);
      sky.mesh.position.copy(camera.position);
      skyline.mesh.position.set(camera.position.x * 0.92, 0, camera.position.z * 0.92);
      skyline.blink.position.copy(skyline.mesh.position);
      engine.clock.value = engine.time;
      sky.uniforms.uTime.value = engine.time;
      skyline.uniforms.uTime.value = engine.time;
      engine.fx.update(sdt, dt);
      // post uniforms decay
      const u = grade;
      u.uFlashAmt.value = Math.max(0, u.uFlashAmt.value - dt * 2.2);
      if (engine.keepDesat == null) u.uDesat.value = Math.max(0, u.uDesat.value - dt * 0.8);
      glow += (1 - glow) * Math.min(1, dt * 4);
      u.uGlow.value = glow * 0.14;
      lend(camera);
      dress(camera);
      post.render(scene, camera, { time: engine.time });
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
    /** Takes the city's picture all round from one spot: from now on it is what metal, glass and puddles mirror. */
    surroundings(x, y, z) {
      const t = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
      const eye = new THREE.CubeCamera(0.5, 1500, t);
      eye.position.set(x, y, z);
      sky.mesh.position.set(x, y, z);
      skyline.mesh.position.set(x * 0.92, 0, z * 0.92);
      const fog = scene.fog.density;
      scene.fog.density = fog * 0.5;
      eye.update(renderer, scene);
      scene.fog.density = fog;
      setEnv((g) => g.fromCubemap(t.texture));
      t.dispose();
    },
    /** Draws everything once, however far away, into one small corner: every shader, shape and picture is then ready,
     *  and the first bolt of lightning does not make the game stumble. */
    async warm() {
      const off = [];
      const hidden = [];
      scene.traverse((o) => {
        if (o.frustumCulled) {
          o.frustumCulled = false;
          off.push(o);
        }
        if (!o.visible) {
          o.visible = true;
          hidden.push(o);
        }
      });
      try {
        // (where the browser can prepare shaders side by side, the page stays alive meanwhile; 8 s at most)
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(post.target);
        const done = renderer.compileAsync(scene, camera);
        renderer.setRenderTarget(prev);
        await Promise.race([done, new Promise((r) => setTimeout(r, 8000))]);
        dress('fine'); // (the shadows take the light shapes, so both go to the graphics card)
        post.render(scene, camera, { tiny: true });
      } catch (e) {
        console.warn('[engine] shader warm-up skipped', e);
      }
      for (const o of off) o.frustumCulled = true;
      for (const o of hidden) o.visible = false;
    },
    stats: () => stats,
    dispose() {
      post.dispose();
      renderer.dispose();
    },
  });
  return engine;
}

// ---------------------------------------------------------------------------------------------------------
// The sky half an hour after sunset: deep blue overhead, a band of last light low in the west, slow clouds lit from
// below by both the west and the city, the first stars and a hazy moon. In linear light, so the moon glows.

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
        vec3 zenith = vec3(0.012, 0.03, 0.085);
        vec3 high = vec3(0.045, 0.085, 0.19);
        float up = max(h, 0.0);
        vec3 col = mix(high, zenith, smoothstep(0.0, 0.75, up));
        // the west: rose, then orange, then a rim of light at the very edge
        float west = dot(normalize(d.xz + 1e-5), normalize(vec2(-0.8, -0.6)));
        float w = 0.35 + 0.65 * smoothstep(-0.6, 1.0, west);
        col = mix(col, vec3(0.26, 0.17, 0.2), exp(-up * 5.5) * 0.75 * w);
        col += vec3(0.75, 0.29, 0.09) * exp(-up * 11.0) * pow(max(west * 0.5 + 0.5, 0.0), 3.0) * 0.75;
        col += vec3(0.1, 0.055, 0.03) * exp(-up * 9.0); // the city's own glow
        // clouds on a plane above the city
        float hh = max(h, 0.02);
        vec2 cp = d.xz / (hh + 0.06) * 0.75 + vec2(uTime * 0.004, uTime * 0.0015);
        float f1 = fbm(cp), f2 = fbm(cp + vec2(0.11, 0.07));
        float cl = smoothstep(0.46, 0.8, f1);
        float edge = clamp((f1 - f2) * 5.0 + 0.4, 0.0, 1.0); // the side turned to the west
        vec3 cloudCol = mix(vec3(0.035, 0.045, 0.08), mix(vec3(0.1, 0.09, 0.13), vec3(0.5, 0.23, 0.14), smoothstep(-0.2, 1.0, west) * exp(-up * 2.2)), edge);
        cloudCol += vec3(0.05, 0.03, 0.018) * exp(-up * 4.0);
        float cfade = smoothstep(0.0, 0.14, h);
        // the first stars, where the sky is clear
        vec2 sp = d.xz / (h + 1.0) * 380.0;
        float sr = hash(floor(sp));
        vec2 sc = fract(sp) - 0.5;
        float st = step(0.9972, sr) * smoothstep(0.3, 0.8, h) * smoothstep(0.35, 0.0, length(sc)) * (0.7 + 0.3 * sin(uTime * 3.0 + sr * 4000.0));
        col += vec3(0.7, 0.8, 1.0) * st * (1.0 - cl) * 0.7;
        // moon disc and halo
        float md = dot(d, normalize(uMoon));
        float disc = smoothstep(0.99972, 0.99984, md);
        col += vec3(1.0, 0.95, 0.86) * disc * (3.2 + 1.4 * noise(d.xz * 260.0));
        col += vec3(0.16, 0.18, 0.24) * pow(max(md, 0.0), 260.0) * 0.8 + vec3(0.03, 0.036, 0.05) * pow(max(md, 0.0), 14.0);
        col = mix(col, cloudCol, cl * cfade * 0.85);
        // below the horizon: haze (hidden by the skyline anyway)
        col = mix(col, vec3(0.05, 0.05, 0.065), smoothstep(0.0, -0.05, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1300, 48, 24), mat);
  mesh.renderOrder = 4; // (last, only where nothing stands before it)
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
      varying vec3 vW; varying vec3 vN; varying vec4 vInfo; varying vec3 vScale; varying vec3 vLocal; varying float vEnd;
      void main(){
        vEnd = abs(normal.x);
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vInfo = aInfo;
        vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLocal = position * vScale;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uFog;
      varying vec3 vW; varying vec3 vN; varying vec4 vInfo; varying vec3 vScale; varying vec3 vLocal; varying float vEnd;
      float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        // the side towards the west still has some light
        vec3 col = vec3(0.028, 0.034, 0.052) + vec3(0.1, 0.05, 0.03) * max(0.0, dot(vN.xz, vec2(-0.8, -0.6)));
        if (abs(vN.y) < 0.5) {
          float u = vEnd > 0.5 ? vLocal.z : vLocal.x;
          vec2 cell = floor(vec2(u / vInfo.y, vLocal.y / vInfo.z));
          vec2 f = fract(vec2(u / vInfo.y, vLocal.y / vInfo.z));
          vec2 fw = fwidth(vec2(u / vInfo.y, vLocal.y / vInfo.z));
          float win = mix(step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.8), 0.35, clamp(max(fw.x, fw.y) * 1.6 - 0.5, 0.0, 1.0));
          float r = hash(cell + vInfo.x * 31.7);
          float lit = step(1.0 - vInfo.w, r) * win;
          vec3 wc = mix(vec3(1.0, 0.62, 0.3), vec3(0.65, 0.8, 1.0), step(0.6, hash(cell * 1.7 + vInfo.x)));
          col += wc * lit * (0.6 + 1.6 * hash(cell + 3.1)) * 0.9;
          col += vec3(0.02, 0.025, 0.035) * win;
        }
        // atmospheric haze, thicker at the feet of the towers
        float d = length(vW.xz - cameraPosition.xz);
        float haze = clamp(1.0 - exp(-d * 0.0016), 0.0, 1.0) * mix(1.0, 0.55, smoothstep(0.0, 160.0, vW.y));
        col = mix(col, uFog * 1.15 + vec3(0.07, 0.045, 0.03) * exp(-vW.y * 0.02), haze);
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
  mesh.renderOrder = 3;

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
