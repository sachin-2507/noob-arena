/* Palmora environment: sky (gradient, sun, moon, stars, clouds), light, sea, weather and the day/night cycle. */
'use strict';

/* ---- a tileable noise texture made once: R = soft large blobs, G = finer detail, B = cells ---- */
const FX_NOISE = (() => {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const img = g.createImageData(N, N);
  const rng = seeded(90210);
  // periodic value noise, summed in octaves so it tiles
  function octave(out, period, amp) {
    const grid = new Float32Array(period * period);
    for (let k = 0; k < grid.length; k++) grid[k] = rng();
    const s = N / period;
    for (let y = 0; y < N; y++) {
      const gy = y / s,
        y0 = Math.floor(gy),
        fy = gy - y0,
        ty = fy * fy * (3 - 2 * fy);
      const r0 = (y0 % period) * period,
        r1 = ((y0 + 1) % period) * period;
      for (let x = 0; x < N; x++) {
        const gx = x / s,
          x0 = Math.floor(gx),
          fx = gx - x0,
          tx = fx * fx * (3 - 2 * fx);
        const c0 = x0 % period,
          c1 = (x0 + 1) % period;
        const a = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * tx;
        const b = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * tx;
        out[y * N + x] += (a + (b - a) * ty) * amp;
      }
    }
  }
  const R = new Float32Array(N * N),
    G = new Float32Array(N * N);
  octave(R, 4, 0.5);
  octave(R, 8, 0.25);
  octave(R, 16, 0.13);
  octave(R, 32, 0.07);
  octave(R, 64, 0.05);
  octave(G, 16, 0.45);
  octave(G, 32, 0.3);
  octave(G, 64, 0.17);
  octave(G, 128, 0.08);
  // stretch to the full 0..1 range so thresholds behave the same everywhere
  const span = (a) => {
    let lo = 1e9,
      hi = -1e9;
    for (const v of a) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return [lo, hi - lo || 1];
  };
  const [rl, rs] = span(R),
    [gl, gs] = span(G);
  for (let k = 0; k < N * N; k++) {
    img.data[k * 4] = ((R[k] - rl) / rs) * 255;
    img.data[k * 4 + 1] = ((G[k] - gl) / gs) * 255;
    img.data[k * 4 + 2] = rng() * 255;
    img.data[k * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  return t;
})();

/* ---------------- sky ---------------- */
const SKY_U = {
  top: { value: new THREE.Color() },
  horizon: { value: new THREE.Color() },
  sunDir: { value: new V3(0, 1, 0) },
  sunCol: { value: new THREE.Color() },
  stars: { value: 0 },
  glow: { value: new THREE.Color() },
  moonDir: { value: new V3(0, -1, 0) },
  moonVis: { value: 0 },
  cloudLit: { value: new THREE.Color() },
  cloudDark: { value: new THREE.Color() },
  cov: { value: 0.4 },
  wind: { value: new THREE.Vector2() },
  time: { value: 0 },
  noiseT: { value: FX_NOISE },
  twi: { value: 0 },
  flash: { value: 0 },
};
const SKY_MAT = new THREE.ShaderMaterial({
  uniforms: SKY_U,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float stars;
    uniform vec3 glow; uniform vec3 moonDir; uniform float moonVis; uniform vec3 cloudLit; uniform vec3 cloudDark;
    uniform float cov; uniform vec2 wind; uniform float time; uniform sampler2D noiseT;
    uniform float twi; uniform float flash;
    varying vec3 vDir;
    float hash(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      float hp = clamp(h, 0.0, 1.0);
      vec3 sd = normalize(sunDir);
      float cs = dot(d, sd);
      float s = max(cs, 0.0);
      vec2 dxz = normalize(d.xz + vec2(1e-4));
      vec2 sxz = normalize(sd.xz + vec2(1e-4));
      float az = clamp(dot(dxz, sxz) * 0.5 + 0.5, 0.0, 1.0);
      // at dawn and dusk the horizon away from the sun turns cool blue-violet
      float anti = twi * pow(1.0 - az, 1.4);
      vec3 hz = mix(horizon, mix(horizon, top * 1.6, 0.55), anti);
      // base gradient: deep colour overhead, pale haze at the horizon
      vec3 col = mix(hz, top, pow(hp, 0.36));
      col = mix(col, hz * 0.8, clamp(-h * 5.0, 0.0, 1.0));
      // well below the horizon (only seen by reflections) the ground is much darker than the sky
      col = mix(col, hz * 0.3, smoothstep(0.15, 0.6, -h));
      // a pink band just above the horizon opposite the sun
      float bh = (h - 0.07) / 0.06;
      col += vec3(0.22, 0.09, 0.13) * anti * exp(-bh * bh);
      // warm glow along the horizon, strongest on the side of the sun
      float band = pow(1.0 - hp, 5.0);
      col += glow * band * (0.18 + 0.82 * az * az * az);
      // halo around the sun, wider when the sun is low
      float lowSun = 1.0 - smoothstep(0.0, 0.3, sd.y);
      col += sunCol * (pow(s, 7.0) * 0.16 + pow(s, 80.0) * 0.4 + pow(s, 22.0) * 0.3 * lowSun);
      // clouds: a flat layer projected onto the dome
      float cl = 0.0;
      if (h > 0.0 && cov > 0.02) {
        vec2 p = d.xz / (h + 0.1);
        vec2 uv = p * 0.16 + wind;
        float n = texture2D(noiseT, uv).r * 0.66 + texture2D(noiseT, uv * 3.1 - wind * 0.7).g * 0.34;
        float th = 1.0 - cov;
        cl = smoothstep(th, th + 0.22, n) * smoothstep(0.0, 0.16, h);
        float dens = smoothstep(th, th + 0.55, n);
        vec3 cc = mix(cloudLit, cloudDark, dens);
        cc += sunCol * pow(s, 4.0) * 0.55 * (1.0 - dens);
        // lightning lights the clouds from inside
        cc += vec3(0.75, 0.8, 1.0) * flash * (0.5 + 0.5 * dens);
        col = mix(col, cc, cl * 0.96);
      }
      col += vec3(0.5, 0.55, 0.7) * flash * 0.25;
      float clear = 1.0 - cl;
      // sun disc: white-hot at noon, a deep orange ball at sunset
      float disc = smoothstep(0.99955, 0.99978, cs) * smoothstep(-0.03, 0.01, sd.y);
      col = mix(col, sunCol * mix(9.0, 3.6, lowSun) + vec3(0.5, 0.12, 0.0) * lowSun, disc * clear);
      // moon with a soft halo
      vec3 md = normalize(moonDir);
      float cm = dot(d, md);
      if (moonVis > 0.0) {
        float mdisc = smoothstep(0.99962, 0.99978, cm);
        float mare = 0.62 + 0.38 * texture2D(noiseT, (d.xz - md.xz) * 55.0 + 0.3).r;
        col += vec3(0.82, 0.86, 0.95) * mdisc * mare * 1.7 * moonVis * (1.0 - cl * 0.85);
        float mh = max(cm, 0.0);
        col += vec3(0.25, 0.32, 0.5) * (pow(mh, 40.0) * 0.1 + pow(mh, 900.0) * 0.35) * moonVis * (1.0 - cl * 0.6);
      }
      // stars: sparse round points that twinkle, hidden by clouds and haze
      if (stars > 0.0 && h > 0.0) {
        float sv = stars * smoothstep(0.02, 0.25, h) * clear;
        vec3 q = d * 260.0;
        vec3 cell = floor(q);
        float r = hash(cell);
        if (r > 0.9965) {
          vec3 f = fract(q) - 0.5;
          float b = (r - 0.9965) / 0.0035;
          float tw = 0.65 + 0.35 * sin(time * (2.0 + b * 5.0) + r * 400.0);
          vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.8, 0.88, 1.0), fract(r * 731.0));
          col += tint * smoothstep(0.32, 0.05, length(f)) * (0.35 + b * 1.4) * tw * sv;
        }
        // a faint band of the galaxy: many tiny dim stars in a soft milky glow
        float mw = dot(d, vec3(0.42, 0.55, -0.72));
        float band = exp(-mw * mw * 28.0);
        vec3 q2 = d * 520.0;
        float r2 = hash(floor(q2) + 7.0);
        float dim = step(0.993 - band * 0.012, r2) * smoothstep(0.3, 0.1, length(fract(q2) - 0.5));
        float neb = texture2D(noiseT, d.xz / (h + 0.4) * 0.35 + 0.2).g;
        col += (vec3(0.5, 0.55, 0.7) * dim * 0.35 + vec3(0.03, 0.033, 0.045) * band * (0.4 + neb)) * sv;
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`,
});
const SKY = new THREE.Mesh(new THREE.SphereGeometry(2800, 32, 16), SKY_MAT);
SKY.renderOrder = -10;
SKY.frustumCulled = false;
scene.add(SKY);

const SUN = new THREE.DirectionalLight(0xffffff, 2.2);
SUN.castShadow = Q().shadows;
SUN.shadow.mapSize.set(Q().shadowSize, Q().shadowSize);
SUN.shadow.bias = -0.00009; // (over the box's depth: about 6 cm; more, and shadows come away from people's feet)
SUN.shadow.normalBias = 0.04;
const SH = 110;
Object.assign(SUN.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 150, far: 850 });
scene.add(SUN, SUN.target);

/* ---- where things touch the ground ----
   Light hardly reaches the ground under a shoe or a car, whatever the sun does. One soft dark patch each, all
   drawn in a single call, on every quality: it is what makes things stand on the ground and not hover */
const FXC_N = 110,
  FXC_s = new THREE.InstancedBufferAttribute(new Float32Array(FXC_N * 2), 2),
  FXC = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).setAttribute('aS', FXC_s),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      vertexShader: `
        attribute vec2 aS; varying vec2 vS; varying vec2 vP;
        void main() { vS = aS; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 vS; varying vec2 vP;
        void main() {
          // vS.y: 0 a pair of shoes, 1 a car
          float d = length(vP), man = (1.0 - smoothstep(0.0, 1.0, d));
          vec2 b = smoothstep(vec2(1.0), vec2(0.62, 0.8), abs(vP));
          gl_FragColor = vec4(0.0, 0.0, 0.0, vS.x * mix(man * man * (3.0 - 2.0 * man), b.x * b.y, vS.y));
        }`,
    }),
    FXC_N,
  );
FXC.frustumCulled = false;
FXC.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
FXC_s.setUsage(THREE.DynamicDrawUsage);
FXC.count = 0;
scene.add(FXC);
const FXC_lie = new THREE.Quaternion(),
  FXC_up = new THREE.Vector3(0, 1, 0);
const FXC_m = new THREE.Matrix4(),
  FXC_v = new V3(),
  FXC_k = new V3(),
  FXC_q = new THREE.Quaternion();
function FX_contacts(focus) {
  let n = 0;
  const put = (x, y, z, q, w, l, a, car) => {
    if (n >= FXC_N) return;
    FXC.setMatrixAt(n, FXC_m.compose(FXC_v.set(x, y, z), q, FXC_k.set(w, 1, l)));
    FXC_s.setXY(n++, a, car);
  };
  const cx = camera.position.x,
    cz = camera.position.z,
    foot = (r, gy) => {
      const p = r.position,
        d = Math.hypot(p.x - cx, p.z - cz);
      if (d > 60 || !r.visible) return;
      const up = p.y - gy;
      if (up > 0.9 || up < -0.4) return;
      const P = r.userData.feet;
      if (P.rag) {
        // fallen (ragdoll.js): under the hips; once it is down, from the head to wherever the feet are
        const q = P.rag,
          k = 0.6 * (1 - Math.max(0, up) / 0.9);
        if (Math.abs(q.py - gy) >= 0.45) return put(p.x, gy + 0.012, p.z, r.quaternion, 0.36, 0.36, k, 0);
        const x = q.x,
          fx = (x[24] + x[30]) / 2,
          fz = (x[26] + x[32]) / 2,
          dx = x[18] - fx,
          dz = x[20] - fz,
          // (pulled towards the hips, for someone curled up)
          mx = (x[18] + fx) * 0.35 + q.px * 0.3,
          mz = (x[20] + fz) * 0.35 + q.pz * 0.3;
        FXC_lie.setFromAxisAngle(FXC_up, Math.atan2(dx, dz));
        put(mx, gy + 0.012, mz, FXC_lie, 0.4, Math.max(0.42, Math.hypot(dx, dz) * 0.5 + 0.06), k, 0);
        return;
      }
      if (P.body.rotation.x < -0.8) {
        // flat on their back: the feet stay put and the body lies behind them
        const h = r.rotation.y;
        put(p.x - Math.sin(h) * 0.85, gy + 0.012, p.z - Math.cos(h) * 0.85, r.quaternion, 0.42, 1, 0.6, 0);
        return;
      }
      const k = Math.max(0, up);
      put(
        p.x,
        gy + 0.012,
        p.z,
        r.quaternion,
        0.33 + k * 0.2,
        0.3 + k * 0.2,
        0.62 * (1 - k / 0.9) * Math.min(1, (60 - d) / 15),
        0,
      );
    };
  if (!focus.indoor)
    for (const v of VEHICLES) {
      if (v.kind === 'boat' || !v.ground || v.sink || !v.root.visible) continue;
      const d = Math.hypot(v.pos.x - cx, v.pos.z - cz);
      if (d > 110) continue;
      const bike = v.kind === 'bike' ? 0.62 : 1,
        air = v.kind === 'plane' || v.kind === 'heli' ? 0.6 : 1;
      put(
        v.pos.x,
        v.pos.y + 0.014,
        v.pos.z,
        v.root.quaternion,
        ((v.def.wid || 1.8) / 2 + 0.16) * bike,
        ((v.def.len || 4.5) / 2 + 0.14) * air,
        0.72 * Math.min(1, (110 - d) / 25),
        1,
      );
    }
  if (typeof PL !== 'undefined' && PL.P && !PL.veh && !PL.swim && PL.P.root.parent === scene)
    foot(PL.P.root, groundAt(PL.x, PL.z, PL.y + 0.3));
  for (const r of PED_GROUP.children) if (r.userData.feet) foot(r, r.position.y);
  FXC.count = n;
  FXC.visible = n > 0;
  FXC.instanceMatrix.needsUpdate = true;
  FXC_s.needsUpdate = true;
}
const HEMI = new THREE.HemisphereLight(0xcfe6ff, 0x6b5a45, 0.6);
scene.add(HEMI);

/* ---------------- sea: two scrolling wave layers, turquoise shallows and foam at the shore ---------------- */
TX.waterN.repeat.set(220, 220);
const FX_WATER_U = {
  fxTime: { value: 0 },
  fxNoise: { value: FX_NOISE },
  fxWaveN: { value: TX.waterN },
  fxDeep: { value: new THREE.Color(0x0b4660) },
  fxShallow: { value: new THREE.Color(0x26a9a8) },
  fxSky: { value: new THREE.Color() },
  fxFres: { value: 0.5 },
  fxChop: { value: 0.2 },
  fxLand: { value: new THREE.Vector4(LAND.x0, LAND.z0, LAND.x1, LAND.z1) },
  fxIsle: { value: new THREE.Vector3(ISLAND.x, ISLAND.z, ISLAND.r + 1.8) },
  fxFort: { value: new THREE.Vector4(FORT.x0, FORT.z0, FORT.x1, FORT.z1) },
  fxSunK: { value: 1 },
  fxLDir: { value: new V3(0, 1, 0) },
  fxLCol: { value: new THREE.Color(0, 0, 0) },
};
const WATER_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b4660,
  roughness: 0.06,
  metalness: 0,
  envMapIntensity: 0.7,
});
WATER_MAT.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, FX_WATER_U);
  const mir = MIR_can();
  if (mir) Object.assign(sh.uniforms, MIR_U);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFxW;')
    .replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvFxW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
  sh.fragmentShader = sh.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      ${mir ? MIR_taps() + MIR_HEAD : ''}
      varying vec3 vFxW;
      uniform float fxTime; uniform sampler2D fxNoise; uniform sampler2D fxWaveN;
      uniform vec3 fxDeep; uniform vec3 fxShallow; uniform vec3 fxSky; uniform float fxFres; uniform float fxChop;
      uniform vec4 fxLand; uniform vec4 fxFort; uniform vec3 fxIsle; uniform float fxSunK; uniform vec3 fxLDir; uniform vec3 fxLCol;
      vec3 fxNWg = vec3(0.0, 1.0, 0.0);
      float fxShoreD(vec2 p){
        vec2 c = (fxLand.xy + fxLand.zw) * 0.5, hs = (fxLand.zw - fxLand.xy) * 0.5;
        vec2 q = abs(p - c) - hs;
        float db = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        vec2 c2 = (fxFort.xy + fxFort.zw) * 0.5, q2 = abs(p - c2) - (fxFort.zw - fxFort.xy) * 0.5;
        db = min(db, length(max(q2, 0.0)) + min(max(q2.x, q2.y), 0.0));
        return min(db, length(p - fxIsle.xy) - fxIsle.z);
      }`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float fxD = fxShoreD(vFxW.xz);
      float fxN2 = texture2D(fxNoise, vFxW.xz * 0.006).r;
      float fxN1 = texture2D(fxNoise, vFxW.xz * 0.05 + vec2(fxTime * 0.012, fxTime * 0.007)).g;
      float fxShal = 1.0 - smoothstep(0.0, 38.0 + fxN2 * 30.0, fxD);
      diffuseColor.rgb = mix(fxDeep * (0.8 + 0.4 * fxN2), fxShallow, fxShal * fxShal);
      diffuseColor.rgb = mix(diffuseColor.rgb, fxShallow * 1.5, (1.0 - smoothstep(0.0, 7.0, fxD)) * 0.5);
      // sunlight caustics dancing on the sandy bottom of the shallows
      if (fxSunK > 0.01 && fxShal > 0.05) {
        float fxCa = texture2D(fxNoise, vFxW.xz * 0.11 + vec2(fxTime * 0.011, fxTime * 0.006)).g;
        float fxCb = texture2D(fxNoise, vFxW.xz * 0.13 - vec2(fxTime * 0.009, -fxTime * 0.008)).g;
        float fxCs = pow(clamp(1.0 - abs(fxCa - fxCb) * 3.5, 0.0, 1.0), 4.0);
        diffuseColor.rgb += vec3(0.08, 0.11, 0.09) * fxCs * fxShal * fxShal * fxSunK
          * (1.0 - smoothstep(20.0, 90.0, length(vFxW - cameraPosition)));
      }
      float fxLap = sin(fxTime * 0.8 + fxN2 * 9.0) * 0.5 + 0.5;
      float fxEdge = 1.0 - smoothstep(0.0, 1.2 + fxLap * 2.6, fxD);
      float fxW = fract(fxTime * 0.06 - fxD / 15.0 + fxN2 * 0.8);
      float fxLine = smoothstep(0.84, 0.95, fxW) * (1.0 - smoothstep(0.96, 1.0, fxW)) * (1.0 - smoothstep(3.0, 26.0, fxD));
      float fxCaps = smoothstep(1.02 - fxChop * 0.22, 1.1, fxN1 * 0.6 + texture2D(fxNoise, vFxW.xz * 0.011 - vec2(fxTime * 0.004)).r * 0.6) * min(1.0, fxChop * 1.6);
      float fxFoam = clamp(fxEdge * 1.1 + fxLine * 0.9, 0.0, 1.0) * smoothstep(0.3, 0.62, fxN1 + fxEdge * 0.3);
      fxFoam = max(fxFoam, fxCaps * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.96), fxFoam);`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      // far away the waves are smaller than a pixel: a rougher surface stands in for them
      roughnessFactor = mix(roughnessFactor, 0.2, smoothstep(60.0, 700.0, length(vFxW - cameraPosition)));
      roughnessFactor = mix(roughnessFactor, 0.85, fxFoam);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `{
        float fxDist = length(vFxW - cameraPosition);
        vec2 fxA = texture2D(fxWaveN, vFxW.xz / 23.0 + vec2(fxTime * 0.011, fxTime * 0.006)).xy * 2.0 - 1.0;
        vec2 fxB = texture2D(fxWaveN, vFxW.xz / 71.0 - vec2(fxTime * 0.004, -fxTime * 0.007)).xy * 2.0 - 1.0;
        vec2 fxC = texture2D(fxWaveN, vFxW.xz / 9.0 + vec2(-fxTime * 0.02, fxTime * 0.015)).xy * 2.0 - 1.0;
        float fxS = mix(0.6 + fxChop * 0.6, 0.22, smoothstep(40.0, 700.0, fxDist)) * (1.0 - fxFoam * 0.6);
        vec2 fxD2 = texture2D(fxWaveN, vFxW.xz / 3.7 + vec2(fxTime * 0.03, -fxTime * 0.024)).xy * 2.0 - 1.0;
        vec2 fxG = (fxA * 0.5 + fxB * 0.7 + fxC * 0.35 * (1.0 - smoothstep(10.0, 90.0, fxDist))
          + fxD2 * 0.2 * (1.0 - smoothstep(4.0, 30.0, fxDist))) * fxS;
        vec3 fxNW = normalize(vec3(-fxG.x, 1.0, -fxG.y));
        fxNWg = fxNW;
        normal = normalize((viewMatrix * vec4(fxNW, 0.0)).xyz);
      }`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float fxF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
        totalEmissiveRadiance += fxSky * fxF * fxFres * (1.0 - fxFoam);
        // a glittering path of sun or moon light on the waves
        vec3 fxR = reflect(normalize(vFxW - cameraPosition), fxNWg);
        float fxGl = pow(max(dot(fxR, fxLDir), 0.0), 420.0);
        float fxSp = texture2D(fxNoise, vFxW.xz * 0.012 + vec2(fxTime * 0.0013, -fxTime * 0.001)).b;
        totalEmissiveRadiance += fxLCol * fxGl * smoothstep(0.35, 0.95, fxSp) * 2.6 * (1.0 - fxFoam);
        ${mir ? MIR_SEA : ''}
      }`,
    );
};
WATER_MAT.customProgramCacheKey = () => 'fx-sea-1' + MIR_key();
const SEA = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), WATER_MAT);
SEA.rotation.x = -Math.PI / 2;
SEA.position.y = WATER_Y;
SEA.receiveShadow = true;
scene.add(SEA);
const FOUNTAIN_N = TX.waterN.clone();
FOUNTAIN_N.repeat.set(3, 3);
FOUNTAIN_N.needsUpdate = true;

/* ---------------- wet streets: darker, glossier, with puddles in the dips ---------------- */
const FX_WET_U = { value: 0 };
/* how hard it is raining right now (ripples), and a clock for them */
const FX_RAININ_U = { value: 0 },
  FX_RTIME_U = { value: 0 };
function FX_wetPatch(m, puddles) {
  if (!m || m.userData.fxWet) return;
  m.userData.fxWet = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.fxWet = FX_WET_U;
    sh.uniforms.fxNoise = { value: FX_NOISE };
    sh.uniforms.fxRainI = FX_RAININ_U;
    sh.uniforms.fxRTime = FX_RTIME_U;
    const mir = MIR_can();
    if (mir) Object.assign(sh.uniforms, MIR_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFxP;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvFxP = (modelMatrix * vec4(transformed, 1.0)).xz;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vFxP; uniform float fxWet; uniform sampler2D fxNoise; uniform float fxRainI; uniform float fxRTime;' +
          (mir ? MIR_taps() + MIR_HEAD : ''),
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (mir ? MIR_CODE : ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + (mir ? MIR_LAMP : ''))
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float fxPud = 0.0;
        if (fxWet > 0.001) {
          ${puddles ? 'fxPud = smoothstep(0.67, 0.72, texture2D(fxNoise, vFxP * 0.021).r * 0.55 + texture2D(fxNoise, vFxP * 0.083).g * 0.42 + texture2D(fxNoise, vFxP * 0.31).r * 0.12 - (1.0 - fxWet) * 0.4) * fxWet;' : ''}
          diffuseColor.rgb *= 1.0 - fxWet * 0.45 - fxPud * 0.25;
          roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.32, fxWet);
          roughnessFactor = mix(roughnessFactor, 0.02, fxPud);
          #ifdef GRD_ON
          // water fills the hollows between the stones (ground.js), and a puddle lies flat
          grdN = normalize(mix(grdN, normalize(vGN), max(fxPud, fxWet * 0.55)));
          #endif
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (fxRainI > 0.01) {
          // rain rings: one ripple per 60cm cell, each starting at its own moment
          float fxRd = length(vViewPosition);
          if (fxRd < 30.0) {
            vec2 fxQ = vFxP * 1.7;
            vec2 fxC = floor(fxQ);
            float fxH = fract(sin(dot(fxC, vec2(127.1, 311.7))) * 43758.5453);
            float fxT = fxRTime * 1.3 + fxH;
            float fxPh = fract(fxT);
            // each cell rings only now and then, at a new random spot each time
            float fxH2 = fract(sin(dot(fxC, vec2(41.3, 289.1)) + floor(fxT) * 7.13) * 24634.63);
            vec2 fxV = fract(fxQ) - 0.5 - (vec2(fract(fxH2 * 13.7), fract(fxH2 * 7.3)) - 0.5) * 0.5;
            float fxR = length(fxV) + 1e-4;
            float fxK = (fxR - fxPh * 0.42) * 26.0;
            float fxAmp = sin(fxK * 3.1416) * exp(-fxK * fxK) * (1.0 - fxPh) * (1.0 - fxPh) * fxRainI
              * step(fxH2, 0.45 + 0.3 * fxPud) * (0.08 + 0.92 * fxPud) * (1.0 - smoothstep(10.0, 26.0, fxRd));
            normal = normalize(normal + (viewMatrix * vec4(fxV.x / fxR * fxAmp, 0.0, fxV.y / fxR * fxAmp, 0.0)).xyz * 0.35);
          }
        }`,
      );
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
  m.customProgramCacheKey = () => (key ? key() : '') + '|fx-wet' + (puddles ? 'p' : '') + MIR_key();
  m.needsUpdate = true;
}
function FX_patchStreets() {
  for (const k in WMAT) W_groundMat(k, WMAT[k]); // (close up: ground.js)
  for (const k of ['asphalt', 'lot', 'drive']) FX_wetPatch(WMAT[k], true);
  for (const k of ['sidewalk', 'plaza', 'path', 'pour', 'tiles', 'marks']) FX_wetPatch(WMAT[k], false);
}
FX_patchStreets();

/* ---------------- rain ----------------
   Streaks are thin camera-facing quads placed and moved entirely on the GPU: each drop has a fixed
   spot in a box that wraps around the camera, so no per-frame work on the CPU. */
const RAIN_N = MOBILE ? 1400 : 3200;
const FX_RAIN_BOX = 44,
  FX_RAIN_H = 26;
const rainGeo = new THREE.BufferGeometry();
{
  const seed = new Float32Array(RAIN_N * 4 * 3),
    corner = new Float32Array(RAIN_N * 4 * 2),
    idx = new (RAIN_N * 4 > 65535 ? Uint32Array : Uint16Array)(RAIN_N * 6);
  const CX = [-1, 1, 1, -1],
    CY = [0, 0, 1, 1];
  for (let k = 0; k < RAIN_N; k++) {
    const a = Math.random(),
      b = Math.random(),
      c = Math.random();
    for (let v = 0; v < 4; v++) {
      const i = k * 4 + v;
      seed[i * 3] = a;
      seed[i * 3 + 1] = b;
      seed[i * 3 + 2] = c;
      corner[i * 2] = CX[v];
      corner[i * 2 + 1] = CY[v];
    }
    idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  rainGeo.setAttribute('fxCorner', new THREE.BufferAttribute(corner, 2));
  rainGeo.setIndex(new THREE.BufferAttribute(idx, 1));
}
const FX_RAIN_U = {
  uCam: { value: new V3() },
  uFall: { value: 0 },
  uBox: { value: FX_RAIN_BOX },
  uH: { value: FX_RAIN_H },
  uStreak: { value: new V3(0, -1, 0) },
  uWidth: { value: 0.018 },
  uCol: { value: new THREE.Color(0xaec4d8) },
  uAlpha: { value: 0.5 },
};
const RAIN = new THREE.Mesh(
  rainGeo,
  new THREE.ShaderMaterial({
    uniforms: FX_RAIN_U,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec2 fxCorner;
      uniform vec3 uCam; uniform float uFall; uniform float uBox; uniform float uH; uniform vec3 uStreak;
      uniform float uWidth; uniform float uAlpha;
      varying float vA; varying vec2 vC;
      void main(){
        vec3 sd = position;
        float spd = 0.85 + 0.3 * sd.z;
        vec3 lo = uCam - vec3(uBox * 0.5, uH * 0.45, uBox * 0.5);
        vec3 p;
        p.x = lo.x + mod(sd.x * uBox - lo.x, uBox);
        p.z = lo.z + mod(sd.z * uBox * 7.31 - lo.z, uBox);
        p.y = lo.y + mod(sd.y * uH - uFall * spd - lo.y, uH);
        vec4 hv = viewMatrix * vec4(p, 1.0);
        vec4 tv = viewMatrix * vec4(p + uStreak * spd, 1.0);
        vec4 mv = mix(hv, tv, fxCorner.y);
        float dist = length(mv.xyz);
        vec3 side = normalize(cross(tv.xyz - hv.xyz, mv.xyz));
        mv.xyz += side * fxCorner.x * uWidth * (1.0 + dist * 0.05);
        vec2 rel = abs(p.xz - uCam.xz) / (uBox * 0.5);
        vA = uAlpha * smoothstep(0.6, 2.5, dist) * (1.0 - smoothstep(0.7, 1.0, max(rel.x, rel.y)))
          * (0.55 + 0.45 * sd.y);
        vC = fxCorner;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; varying vec2 vC;
      void main(){
        float a = vA * (1.0 - vC.x * vC.x) * (0.25 + 0.75 * vC.y);
        gl_FragColor = vec4(uCol, a);
      }`,
  }),
);
RAIN.frustumCulled = false;
RAIN.visible = false;
RAIN.renderOrder = 6;
scene.add(RAIN);
/* splashes where the drops hit the ground: little crowns that pop up and fade, also GPU only */
const FX_SPLASH_N = MOBILE ? 140 : 320;
const FX_SPLASH_U = {
  uCam: { value: new V3() },
  uTime: { value: 0 },
  uBox: { value: 26 },
  uGround: { value: 0 },
  uScale: { value: 500 },
  uCol: { value: new THREE.Color(0xdde8f0) },
  uAlpha: { value: 0.6 },
};
const FX_SPLASH = (() => {
  const g = new THREE.BufferGeometry();
  const sd = new Float32Array(FX_SPLASH_N * 3);
  for (let k = 0; k < sd.length; k++) sd[k] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(sd, 3));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: FX_SPLASH_U,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform vec3 uCam; uniform float uTime; uniform float uBox; uniform float uGround;
        uniform float uScale; uniform float uAlpha;
        varying float vA; varying float vT;
        void main(){
          vec3 sd = position;
          float ph = uTime * (2.2 + sd.y) + sd.x * 17.0;
          float cyc = floor(ph);
          float t = fract(ph) * 3.0;
          vec2 rnd = fract(sin(vec2(cyc * 12.9898 + sd.z * 78.233, cyc * 39.346 + sd.x * 11.135)) * 43758.5453);
          vec3 p = vec3(uCam.x + (rnd.x - 0.5) * uBox, uGround + 0.06, uCam.z + (rnd.y - 0.5) * uBox);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float z = -mv.z;
          vT = t;
          vA = t < 1.0 ? uAlpha * (1.0 - t) * smoothstep(1.0, 3.0, z) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, z)) : 0.0;
          gl_PointSize = (0.18 + 0.32 * t) * uScale / max(0.5, z);
          gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; varying float vT;
        void main(){
          // a flat ring spreading on the ground, with a little crown of drops early on
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float r = length(vec2(q.x, (q.y - 0.35) * 2.6));
          float ring = smoothstep(0.45 + vT * 0.3, 0.7 + vT * 0.25, r) * smoothstep(1.0, 0.85, r);
          float crown = smoothstep(0.22, 0.0, length(vec2(q.x * 1.6, q.y + 0.1 + vT * 0.4))) * (1.0 - vT);
          float a = vA * max(ring, crown);
          if (a < 0.01) discard;
          gl_FragColor = vec4(uCol, a);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 6;
  scene.add(m);
  return m;
})();
const FX_camPrev = new V3(),
  FX_camVel = new V3();
let FX_rainFall = 0;
/* lightning: a few quick flickers lighting the clouds, then thunder after the light, by distance */
const FX_LT = { next: 12, t: -1, pulses: [], thunder: -1, dist: 30 };

/* ---------------- helipad markings ---------------- */
const padTex = canvasTex(128, 128, (g, w) => {
  g.fillStyle = '#2f3438';
  g.beginPath();
  g.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#ffd23f';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(w / 2, w / 2, w / 2 - 10, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#fff';
  g.font = '900 64px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', w / 2, w / 2 + 4);
});
/* lighthouse beam: a soft rotating cone that only shows at night */
const FX_BEAM_MAT = new THREE.ShaderMaterial({
  uniforms: { amt: { value: 0 }, col: { value: new THREE.Color(0xfff0c0) } },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV;
    void main(){ vL = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float amt; uniform vec3 col; varying float vL; varying vec3 vN; varying vec3 vV;
    void main(){ float e = abs(dot(vN, vV)); float a = 1.0 - vL; gl_FragColor = vec4(col * amt * a * a * e * 0.5, 1.0); }`,
});
let FX_BEAM = null;
function buildPads() {
  if (PARK.fountain)
    PARK.fountain.material = new THREE.MeshStandardMaterial({
      color: 0x3f9fc0,
      roughness: 0.05,
      metalness: 0.1,
      normalMap: FOUNTAIN_N,
    });
  const m = new THREE.MeshStandardMaterial({
    map: padTex,
    transparent: true,
    roughness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  for (const p of HELIPADS) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), m);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(p.x, p.y + 0.03, p.z);
    WORLD.add(pad);
  }
  FX_patchStreets(); // in case the world swapped any street materials while building
  if (BEACH.lighthouse && !FX_BEAM) {
    // cone along +x from the lamp, wide end far away
    const g = new THREE.CylinderGeometry(9, 0.8, 140, 16, 1, true).rotateZ(-Math.PI / 2).translate(70, 0, 0);
    FX_BEAM = new THREE.Group();
    const a = new THREE.Mesh(g, FX_BEAM_MAT),
      b = new THREE.Mesh(g, FX_BEAM_MAT);
    b.rotation.y = Math.PI;
    a.frustumCulled = b.frustumCulled = false;
    FX_BEAM.add(a, b);
    BEACH.lighthouse.updateWorldMatrix(true, false);
    BEACH.lighthouse.getWorldPosition(FX_BEAM.position);
    FX_BEAM.visible = false;
    FX_BEAM.renderOrder = 4;
    scene.add(FX_BEAM);
  }
}

/* ---------------- environment map for reflections (paint, glass, water) ---------------- */
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), SKY_MAT));
// the ground below the horizon, as a real reflection has it: glossy paint and glass show bright sky above a
// line and the darker street and land below it (shaded from the horizon colour, so it follows the hour)
const ENV_GROUND = new THREE.MeshBasicMaterial({ color: 0x3a3936, fog: false });
envScene.add(
  new THREE.Mesh(new THREE.CircleGeometry(96, 24).rotateX(-Math.PI / 2).translate(0, -1.5, 0), ENV_GROUND),
);
let envRT = null,
  envT = -999;
function refreshEnv(force) {
  if (!Q().env) {
    if (scene.environment) {
      scene.environment = null;
      if (envRT) envRT.dispose();
      envRT = null;
    }
    return;
  }
  const now = performance.now() / 1000;
  if (!force && now - envT < 12) return;
  envT = now;
  const old = envRT;
  ENV_GROUND.color.copy(SKY_U.horizon.value).multiplyScalar(0.3);
  envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  if (old) old.dispose();
}

/* ---------------- time of day: colour keys by hour ----------------
   [hour, sky overhead, horizon, sunlight, daylight 0..1, horizon glow on the sun side] */
const SKY_KEYS = [
  [0, 0x040814, 0x0d1629, 0x000000, 0.0, 0x000000],
  [4.4, 0x050a1a, 0x121b33, 0x000000, 0.0, 0x05060c],
  [5.3, 0x14224a, 0x45405e, 0x000000, 0.06, 0x6a3a3a],
  [5.9, 0x2d4a86, 0xb98a86, 0xff7a3a, 0.3, 0xe0703a],
  [6.6, 0x4373bc, 0xeab89a, 0xffb070, 0.7, 0xff9a50],
  [7.6, 0x3f7cce, 0xcfdcea, 0xffe2bc, 0.95, 0x7a6048],
  [10, 0x2f72cf, 0xb4d3ee, 0xfff4e4, 1.0, 0x2a3038],
  [15, 0x3274cf, 0xb8d4ee, 0xfff1de, 1.0, 0x2e3036],
  [17.2, 0x3b76c6, 0xd6d6cc, 0xffdcaa, 0.95, 0x6a5038],
  [18.1, 0x3b62a6, 0xf0bf8c, 0xffb060, 0.78, 0xff9040],
  [18.7, 0x2c4482, 0xf09a6a, 0xff7a34, 0.5, 0xff6a28],
  [19.2, 0x1c2a5e, 0xb0626a, 0xff5020, 0.22, 0xc0403a],
  [19.8, 0x0d1638, 0x3a3150, 0x000000, 0.06, 0x3a1a2a],
  [20.6, 0x060c20, 0x141c36, 0x000000, 0.0, 0x0a0a14],
  [24, 0x040814, 0x0d1629, 0x000000, 0.0, 0x000000],
];
const _ca = new THREE.Color(),
  _cb = new THREE.Color();
function keyColor(t, idx, out) {
  let a = SKY_KEYS[0],
    b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let k = 0; k < SKY_KEYS.length - 1; k++)
    if (t >= SKY_KEYS[k][0] && t <= SKY_KEYS[k + 1][0]) {
      a = SKY_KEYS[k];
      b = SKY_KEYS[k + 1];
      break;
    }
  const f = (t - a[0]) / (b[0] - a[0] || 1);
  if (idx === 4) return lerp(a[4], b[4], f);
  _ca.setHex(a[idx]);
  _cb.setHex(b[idx]);
  return out.copy(_ca).lerp(_cb, f);
}
/* wet = how wet the world is (grip, puddles, grey skies), rain = how hard it is falling right now */
const WEATHER = { kind: 'clear', wet: 0, cloud: 0.3, next: 6, target: 'clear', rain: 0 };
let NIGHTF = 0;
/* light colour for things that are not lit by three.js lights (particles, rain): read by effects.js */
const FX_LIGHT = new THREE.Color(1, 1, 1);
const tmpC = new THREE.Color(),
  grey = new THREE.Color(0x8c96a0);
const FX_SD = new V3(),
  FX_LD = new V3(),
  FX_BR = new V3(),
  FX_BU = new V3(),
  FX_UP = new V3(0, 1, 0),
  FX_FOC = new V3();
const FX_SUNRISE = 6.1,
  FX_SUNSET = 18.9;
let FX_wetShown = -1;
function updateEnv(dt, gameHours, focus) {
  const t = ((gameHours % 24) + 24) % 24;
  const day = keyColor(t, 4);
  const rainy = WEATHER.wet;
  const overcast = clamp((WEATHER.cloud - 0.35) / 0.65, 0, 1);
  const U = SKY_U;
  keyColor(t, 1, U.top.value);
  keyColor(t, 2, U.horizon.value);
  keyColor(t, 3, U.sunCol.value);
  keyColor(t, 5, U.glow.value);
  // grey skies when it rains, and a little greyer when it is just cloudy
  const grey1 = rainy * 0.8 + overcast * 0.25;
  U.top.value.lerp(tmpC.copy(grey).multiplyScalar(0.3 + day * 0.55), grey1);
  U.horizon.value.lerp(tmpC.copy(grey).multiplyScalar(0.35 + day * 0.68), grey1);
  U.glow.value.multiplyScalar(1 - rainy * 0.85 - overcast * 0.3);
  U.sunCol.value.multiplyScalar(1 - rainy * 0.9);
  // the sun rises in the east (+x) over the sea and sets in the west
  const a = ((t - FX_SUNRISE) / (FX_SUNSET - FX_SUNRISE)) * Math.PI;
  const sd = FX_SD.set(Math.cos(a), Math.sin(a), 0.35).normalize();
  U.sunDir.value.copy(sd);
  U.moonDir.value.set(-sd.x * 0.9, -sd.y, -sd.z + 0.25).normalize();
  U.moonVis.value = sstep(0.0, 0.12, U.moonDir.value.y) * (1 - day) * (1 - rainy);
  // dawn and dusk: the sun is near the horizon
  U.twi.value =
    sstep(-0.22, -0.04, sd.y) * (1 - sstep(0.12, 0.3, sd.y)) * (1 - rainy * 0.8) * (1 - overcast * 0.5);
  NIGHTF = 1 - sstep(0.05, 0.45, day);
  U.stars.value = NIGHTF * (1 - rainy) * (1 - overcast * 0.6);
  U.time.value += dt;
  // clouds: coverage follows the weather, lit by the sun or the moon
  U.cov.value = 0.3 + WEATHER.cloud * 0.42 + rainy * 0.18;
  U.wind.value.x += dt * 0.0016;
  U.wind.value.y += dt * 0.0007;
  U.cloudLit.value
    .copy(U.horizon.value)
    .lerp(tmpC.setHex(0xffffff), day * 0.8 * (1 - rainy * 0.55))
    .add(tmpC.copy(U.glow.value).multiplyScalar(0.45));
  if (NIGHTF > 0) U.cloudLit.value.lerp(tmpC.setHex(0x2a3048), NIGHTF * 0.7);
  U.cloudDark.value.copy(U.cloudLit.value).multiplyScalar(0.62 - rainy * 0.18);
  U.cloudDark.value.lerp(U.top.value, 0.2);
  // sun or moon light
  const sunUp = sd.y > -0.03;
  const ld = sunUp ? sd : FX_LD.copy(U.moonDir.value);
  if (sunUp) {
    SUN.color.copy(U.sunCol.value).lerp(tmpC.setHex(0xffffff), 0.3);
    SUN.intensity = sstep(-0.03, 0.22, sd.y) * 2.5 * (1 - rainy * 0.72) * (1 - overcast * 0.3);
  } else {
    SUN.color.setHex(0x9fb2dc);
    SUN.intensity = sstep(-0.03, -0.15, sd.y) * 0.22 * (1 - rainy * 0.7) * (1 - overcast * 0.4);
  }
  // sky light: blue by day, warm at golden hour, dim blue at night with a little warm city bounce
  const env = Q().env;
  HEMI.color
    .setHex(0xcfe3ff)
    .lerp(U.horizon.value, 0.25 * (1 - NIGHTF) * (1 - U.twi.value * 0.6))
    .lerp(tmpC.setHex(0x323c58), NIGHTF);
  HEMI.groundColor
    .setHex(0x6b5a45)
    .lerp(tmpC.setHex(0x2c2218), NIGHTF)
    .lerp(tmpC.setHex(0x4a4a4c), rainy * 0.5);
  HEMI.intensity =
    ((env ? 0.22 : 0.4) + day * (env ? 0.28 : 0.42) + (rainy * 0.1 + overcast * 0.1) * day + NIGHTF * 0.08) *
    (1 - U.twi.value * (1 - NIGHTF) * 0.45);
  renderer.toneMappingExposure = 1.0 + NIGHTF * 0.12;
  // people keep a little of the city's glow after dark (body.js), so nobody is a black cut-out
  if (typeof BOD_U !== 'undefined') BOD_U.fill.value = focus.indoor ? 0.1 : 0.03 + NIGHTF * 0.055;
  // lightning
  const flash = FX_updateLightning(dt, WEATHER.rain, !focus.indoor);
  U.flash.value = flash;
  HEMI.intensity += flash * 1.1;
  HEMI.color.lerp(tmpC.setHex(0xdfe6ff), flash * 0.6);
  // what particles and rain should look like in this light
  FX_LIGHT.setRGB(1, 1, 1)
    .multiplyScalar(0.25 + 0.75 * day * (1 - rainy * 0.35))
    .lerp(U.sunCol.value, (1 - NIGHTF) * 0.15 * (1 - day * 0.5));
  if (NIGHTF > 0) FX_LIGHT.lerp(tmpC.setRGB(0.32, 0.33, 0.4), NIGHTF * 0.75);
  if (flash > 0) FX_LIGHT.lerp(tmpC.setRGB(0.9, 0.92, 1), flash * 0.8);
  if (focus.indoor) {
    // rooms are lit by their own lamps, not the sky
    SUN.intensity = 0;
    HEMI.intensity = 0.35;
    HEMI.color.setHex(0xfff4e6);
    HEMI.groundColor.setHex(0x6b5a45);
    renderer.toneMappingExposure = 0.9;
    FX_LIGHT.setRGB(0.9, 0.88, 0.82);
  }
  // fog matches the horizon haze, a touch of the sky above mixed in
  scene.fog.color.copy(U.horizon.value).lerp(U.top.value, 0.12);
  const far = Q().far * (1 - rainy * 0.5) * (focus.indoor ? 3 : 1);
  scene.fog.far = far;
  scene.fog.near = Math.min(160, far * 0.2) * (1 - rainy * 0.6);
  // keep the shadow box around the player, snapped to shadow texels so edges do not crawl
  FX_BR.crossVectors(FX_UP, ld);
  if (FX_BR.lengthSq() < 1e-4) FX_BR.set(1, 0, 0);
  FX_BR.normalize();
  FX_BU.crossVectors(ld, FX_BR).normalize();
  const tx = (2 * SH) / Q().shadowSize;
  FX_FOC.set(focus.x, focus.y, focus.z);
  const pr = Math.round(FX_FOC.dot(FX_BR) / tx) * tx,
    pu = Math.round(FX_FOC.dot(FX_BU) / tx) * tx,
    pf = FX_FOC.dot(ld);
  FX_FOC.copy(FX_BR).multiplyScalar(pr).addScaledVector(FX_BU, pu).addScaledVector(ld, pf);
  SUN.target.position.copy(FX_FOC);
  SUN.position.copy(FX_FOC).addScaledVector(ld, 400);
  SKY.position.copy(camera.position);
  FX_contacts(focus);
  // night lights
  const glow = NIGHTF;
  FAC_U.facSun.value.copy(ld);
  FAC_U.facDay.value = day * (1 - rainy * 0.45) + flash * 0.5;
  for (const k in FAC) FAC[k].emissiveIntensity = glow * (k === 'shop' ? 0.95 : 0.9) + rainy * day * 0.08;
  if (NIGHT.lampMat) {
    NIGHT.lampMat.emissiveIntensity = 0.05 + glow * 3;
    NIGHT.poolMat.opacity = glow * (0.7 + rainy * 0.25);
  }
  for (const m of NIGHT.signs) m.emissiveIntensity = 0.06 + glow * 0.9;
  if (BEACH.lighthouse) BEACH.lighthouse.material.emissiveIntensity = 0.3 + glow * 3;
  NLT_update(dt, glow, focus.indoor);
  if (FX_BEAM) {
    const b = glow * (focus.indoor ? 0 : 1) * (1 + rainy * 0.6);
    FX_BEAM.visible = b > 0.02;
    FX_BEAM.rotation.y += dt * 0.6;
    FX_BEAM_MAT.uniforms.amt.value = b * 0.55;
  }
  // sea
  const W = FX_WATER_U;
  W.fxTime.value += dt;
  W.fxChop.value += (0.18 + rainy * 0.55 + overcast * 0.12 - W.fxChop.value) * Math.min(1, dt * 0.5);
  W.fxSky.value.copy(U.horizon.value).lerp(U.top.value, 0.35);
  W.fxFres.value = Q().env ? 0.1 : 0.75;
  // glitter: the moon at night, the low sun in the evening (the material's own highlight covers midday)
  W.fxLDir.value.copy(ld);
  if (sunUp)
    W.fxLCol.value.copy(U.sunCol.value).multiplyScalar(1.4 * (1 - sstep(0.15, 0.5, sd.y)) * (1 - rainy));
  else W.fxLCol.value.setRGB(0.55, 0.62, 0.8).multiplyScalar(1.6 * U.moonVis.value * (1 - overcast * 0.5));
  W.fxSunK.value = focus.indoor ? 0 : sstep(0.05, 0.3, sd.y) * (1 - rainy) * (1 - overcast * 0.6);
  W.fxDeep.value
    .setHex(0x0b4660)
    .lerp(tmpC.setHex(0x22404a), rainy * 0.6)
    .multiplyScalar(1 - NIGHTF * 0.45);
  W.fxShallow.value
    .setHex(0x26a9a8)
    .lerp(tmpC.setHex(0x3f6e6a), rainy * 0.6)
    .multiplyScalar(1 - NIGHTF * 0.6);
  TX.waterN.offset.x += dt * 0.004;
  TX.waterN.offset.y += dt * 0.0025;
  FOUNTAIN_N.offset.x += dt * 0.05;
  // wet streets (shader patch reads FX_WET_U); fall back to plain roughness too
  FX_WET_U.value = focus.indoor ? 0 : rainy;
  MIR.out = !focus.indoor;
  FX_RAININ_U.value = focus.indoor ? 0 : WEATHER.rain;
  FX_RTIME_U.value = (FX_RTIME_U.value + dt) % 1000;
  if (Math.abs(FX_wetShown - rainy) > 0.01) {
    FX_wetShown = rainy;
    WMAT.asphalt.roughness = 0.92 - rainy * 0.25;
    WMAT.sidewalk.roughness = 0.9 - rainy * 0.2;
  }
  // rain streaks and splashes: all the work is in the shaders, here we only feed them the camera
  const outdoors = !focus.indoor;
  const falling = WEATHER.rain;
  RAIN.visible = falling > 0.05 && outdoors;
  FX_camVel.subVectors(camera.position, FX_camPrev).divideScalar(Math.max(dt, 1e-3));
  if (FX_camVel.lengthSq() > 2500) FX_camVel.setLength(50);
  FX_camPrev.copy(camera.position);
  if (RAIN.visible) {
    const qn = SET.quality === 'low' ? 0.45 : SET.quality === 'high' ? 1 : 0.7;
    const n = Math.floor(RAIN_N * qn * (0.3 + 0.7 * falling));
    rainGeo.setDrawRange(0, n * 6);
    FX_rainFall += dt * 11;
    const R = FX_RAIN_U;
    R.uCam.value.copy(camera.position);
    R.uFall.value = FX_rainFall % 10000;
    // the streak is how far a drop moves while the eye "sees" it, seen from the moving camera
    R.uStreak.value
      .set(3.5 - FX_camVel.x * 0.5, -11 - FX_camVel.y * 0.5, 1.5 - FX_camVel.z * 0.5)
      .multiplyScalar(0.075);
    R.uAlpha.value = (0.55 + 0.2 * NIGHTF) * Math.min(1, falling * 1.4);
    R.uCol.value.copy(FX_LIGHT).multiplyScalar(0.8).addScalar(0.14);
  }
  const ground = groundAt(camera.position.x, camera.position.z, camera.position.y);
  FX_SPLASH.visible = RAIN.visible && camera.position.y - ground < 22;
  if (FX_SPLASH.visible) {
    const P = FX_SPLASH_U;
    P.uCam.value.copy(camera.position);
    P.uTime.value = (P.uTime.value + dt) % 1000;
    P.uGround.value = ground;
    P.uScale.value = camera.projectionMatrix.elements[5] * renderer.domElement.height * 0.5;
    P.uAlpha.value = 0.55 * falling;
    P.uCol.value.copy(FX_LIGHT).multiplyScalar(0.85).addScalar(0.12);
    FX_SPLASH.geometry.setDrawRange(0, Math.floor(FX_SPLASH_N * Math.min(1, falling * 1.3)));
  }
}
/* lightning flashes and their thunder, only in heavy rain; light the sky and the street for a moment */
function FX_updateLightning(dt, rainy, outdoors) {
  const L = FX_LT;
  if (L.thunder > 0 && (L.thunder -= dt) <= 0 && typeof sfx === 'function') sfx('thunder', L.dist);
  let f = 0;
  if (L.t >= 0) {
    L.t += dt;
    for (const p of L.pulses) {
      const u = (L.t - p[0]) / p[1];
      if (u > 0 && u < 1) f = Math.max(f, p[2] * (1 - u) * (1 - u));
    }
    if (L.t > 0.9) L.t = -1;
  } else if (rainy > 0.75 && (L.next -= dt) <= 0) {
    L.next = rand(9, 28);
    L.t = 0;
    L.pulses.length = 0;
    const n = randi(1, 3);
    for (let i = 0; i < n; i++) L.pulses.push([i * rand(0.08, 0.18), rand(0.12, 0.3), rand(0.5, 1)]);
    // light travels instantly, sound at 343 m/s
    const km = rand(0.4, 3);
    L.thunder = km * 2.9;
    L.dist = 6 + km * 18;
  }
  return outdoors ? f : f * 0.25;
}
function updateWeather(gameHoursDelta) {
  WEATHER.next -= gameHoursDelta;
  if (WEATHER.next <= 0) {
    const r = Math.random();
    WEATHER.target = r < 0.55 ? 'clear' : r < 0.8 ? 'cloudy' : 'rain';
    WEATHER.next = rand(5, 12);
  }
  // clouds build up before the rain starts, and the rain stops before they clear
  const wantCloud = WEATHER.target === 'clear' ? 0.25 : WEATHER.target === 'cloudy' ? 0.75 : 1;
  const wantWet = WEATHER.target === 'rain' && WEATHER.cloud > 0.7 ? 1 : 0;
  WEATHER.wet = clamp(WEATHER.wet + Math.sign(wantWet - WEATHER.wet) * gameHoursDelta * 0.8, 0, 1);
  WEATHER.rain = clamp(
    WEATHER.rain + (wantWet ? 1.2 : -2.5) * gameHoursDelta,
    0,
    Math.max(wantWet, WEATHER.wet),
  );
  WEATHER.cloud += (wantCloud - WEATHER.cloud) * Math.min(1, gameHoursDelta * 0.8);
  WEATHER.kind = WEATHER.wet > 0.5 ? 'rain' : WEATHER.cloud > 0.6 ? 'cloudy' : 'clear';
}
