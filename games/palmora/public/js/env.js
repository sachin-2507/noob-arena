/* Palmora environment: sky, sun and moon, sea, clouds, weather and the day/night cycle. */
'use strict';

const SKY_U = {
  top: { value: new THREE.Color() },
  horizon: { value: new THREE.Color() },
  sunDir: { value: new V3(0, 1, 0) },
  sunCol: { value: new THREE.Color() },
  stars: { value: 0 },
};
const SKY_MAT = new THREE.ShaderMaterial({
  uniforms: SKY_U,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float stars;
    varying vec3 vDir;
    float hash(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(horizon, top, pow(clamp(h,0.0,1.0), 0.55));
      col = mix(col, horizon*0.75, clamp(-h*4.0,0.0,1.0));
      float s = max(dot(d, normalize(sunDir)), 0.0);
      col += sunCol * (pow(s, 900.0)*14.0 + pow(s, 12.0)*0.35 + pow(s,3.0)*0.08);
      if (stars > 0.0 && h > 0.0) {
        vec3 q = floor(d*420.0);
        float st = step(0.9975, hash(q));
        col += vec3(st) * stars * clamp(h*3.0,0.0,1.0);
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
SUN.shadow.bias = -0.0004;
SUN.shadow.normalBias = 0.04;
const SH = 110;
Object.assign(SUN.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 10, far: 900 });
scene.add(SUN, SUN.target);
const HEMI = new THREE.HemisphereLight(0xcfe6ff, 0x6b5a45, 0.6);
scene.add(HEMI);

/* sea */
TX.waterN.repeat.set(220, 220);
const WATER_MAT = new THREE.MeshStandardMaterial({
  color: 0x0d4f68,
  roughness: 0.1,
  metalness: 0.15,
  normalMap: TX.waterN,
  normalScale: new THREE.Vector2(0.55, 0.55),
});
const SEA = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), WATER_MAT);
SEA.rotation.x = -Math.PI / 2;
SEA.position.y = WATER_Y;
SEA.receiveShadow = true;
scene.add(SEA);
const FOUNTAIN_N = TX.waterN.clone();
FOUNTAIN_N.repeat.set(3, 3);
FOUNTAIN_N.needsUpdate = true;

/* clouds */
const CLOUDS = [];
const cloudMat = new THREE.SpriteMaterial({
  map: TX.cloud,
  transparent: true,
  depthWrite: false,
  fog: false,
  opacity: 0.9,
});
for (let k = 0; k < 46; k++) {
  const s = new THREE.Sprite(cloudMat);
  const sc = rand(180, 420);
  s.scale.set(sc, sc * 0.45, 1);
  s.position.set(rand(-2400, 2400), rand(320, 520), rand(-2400, 2400));
  CLOUDS.push(s);
  scene.add(s);
}

/* rain */
const RAIN_N = MOBILE ? 900 : 2200;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(RAIN_N * 6);
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const RAIN = new THREE.LineSegments(
  rainGeo,
  new THREE.LineBasicMaterial({ color: 0xaec4d8, transparent: true, opacity: 0.45 }),
);
RAIN.frustumCulled = false;
RAIN.visible = false;
scene.add(RAIN);
for (let k = 0; k < RAIN_N; k++) {
  const x = rand(-40, 40),
    y = rand(0, 40),
    z = rand(-40, 40);
  rainPos.set([x, y, z, x, y - 0.9, z], k * 6);
}

/* helipad markings */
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
}

/* environment map for reflections (paint, glass, water) */
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), SKY_MAT));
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
  envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  if (old) old.dispose();
}

/* time of day: colour keys by hour */
const SKY_KEYS = [
  [0, 0x040916, 0x111a33, 0x000000, 0.0],
  [4.8, 0x0b1530, 0x2a2c4a, 0x000000, 0.0],
  [6.0, 0x3b5f9e, 0xf0a17a, 0xff9a5a, 0.5],
  [7.5, 0x4d8bd6, 0xf3d2ae, 0xffd9a8, 0.9],
  [10, 0x3a7fd5, 0xbfdcf3, 0xfff3dd, 1.0],
  [16, 0x3a7fd5, 0xc6e0f3, 0xfff0d6, 1.0],
  [18.2, 0x4a73b8, 0xffc987, 0xffb46b, 0.8],
  [19.4, 0x283466, 0xf3795a, 0xff6d3d, 0.35],
  [20.6, 0x0c1530, 0x2b2b4c, 0x000000, 0.0],
  [24, 0x040916, 0x111a33, 0x000000, 0.0],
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
const WEATHER = { kind: 'clear', wet: 0, cloud: 0.3, next: 6, target: 'clear' };
let NIGHTF = 0;
const fogDay = new THREE.Color(),
  tmpC = new THREE.Color(),
  grey = new THREE.Color(0x8c96a0);
function updateEnv(dt, gameHours, focus) {
  const t = ((gameHours % 24) + 24) % 24;
  const day = keyColor(t, 4);
  const rainy = WEATHER.wet;
  keyColor(t, 1, SKY_U.top.value);
  keyColor(t, 2, SKY_U.horizon.value);
  keyColor(t, 3, SKY_U.sunCol.value);
  SKY_U.top.value.lerp(tmpC.copy(grey).multiplyScalar(0.35 + day * 0.5), rainy * 0.75);
  SKY_U.horizon.value.lerp(tmpC.copy(grey).multiplyScalar(0.4 + day * 0.6), rainy * 0.75);
  SKY_U.sunCol.value.multiplyScalar(1 - rainy * 0.85);
  // sun goes up in the east (+x) at 6:00 and sets in the west at 18:00
  const a = ((t - 6) / 12) * Math.PI;
  const sd = new V3(Math.cos(a), Math.sin(a), 0.35).normalize();
  SKY_U.sunDir.value.copy(sd);
  NIGHTF = 1 - sstep(0.05, 0.45, day);
  SKY_U.stars.value = NIGHTF * (1 - rainy) * 0.9;
  const lightDir = sd.y > -0.05 ? sd : new V3(-Math.cos(a), -Math.sin(a), -0.35).normalize(); // moon opposite the sun
  const sunUp = sd.y > -0.05;
  SUN.color.copy(sunUp ? SKY_U.sunCol.value : tmpC.setHex(0x9fb6ff));
  if (sunUp) SUN.color.lerp(tmpC.setHex(0xffffff), 0.35);
  SUN.intensity = sunUp ? clamp(sd.y * 3.5, 0, 1) * 2.4 * (1 - rainy * 0.6) : 0.22;
  HEMI.intensity = (Q().env ? 0.25 : 0.45) + day * (Q().env ? 0.25 : 0.4);
  HEMI.color.setHex(0xcfe6ff).lerp(tmpC.setHex(0x34406a), NIGHTF);
  HEMI.groundColor.setHex(0x6b5a45).lerp(tmpC.setHex(0x1a1a22), NIGHTF);
  renderer.toneMappingExposure = 1.0 + NIGHTF * 0.35;
  if (focus.indoor) {
    // rooms are lit by their own lamps, not the sky
    SUN.intensity = 0;
    HEMI.intensity = 0.35;
    HEMI.color.setHex(0xfff4e6);
    HEMI.groundColor.setHex(0x6b5a45);
    renderer.toneMappingExposure = 0.9;
  }
  // fog matches the horizon
  scene.fog.color.copy(SKY_U.horizon.value);
  const far = Q().far * (1 - rainy * 0.45) * (focus.indoor ? 3 : 1);
  scene.fog.far = far;
  scene.fog.near = Math.min(160, far * 0.2) * (1 - rainy * 0.5);
  // keep the shadow box around the player
  SUN.position.set(focus.x + lightDir.x * 400, focus.y + lightDir.y * 400, focus.z + lightDir.z * 400);
  SUN.target.position.set(focus.x, focus.y, focus.z);
  SKY.position.copy(camera.position);
  // night lights
  const glow = NIGHTF;
  for (const k in FAC) FAC[k].emissiveIntensity = glow * (k === 'shop' ? 1.2 : 0.95);
  if (NIGHT.lampMat) {
    NIGHT.lampMat.emissiveIntensity = glow * 3;
    NIGHT.poolMat.opacity = glow * 0.55;
  }
  for (const m of NIGHT.signs) m.emissiveIntensity = 0.06 + glow * 0.9;
  if (BEACH.lighthouse) BEACH.lighthouse.material.emissiveIntensity = 0.3 + glow * 3;
  // sea and clouds drift
  TX.waterN.offset.x += dt * 0.004;
  TX.waterN.offset.y += dt * 0.0025;
  FOUNTAIN_N.offset.x += dt * 0.05;
  cloudMat.opacity = 0.55 + WEATHER.cloud * 0.4;
  cloudMat.color.copy(SKY_U.horizon.value).lerp(tmpC.setHex(0xffffff), day * 0.7 * (1 - rainy * 0.6));
  for (const c of CLOUDS) {
    c.position.x += dt * 4;
    if (c.position.x > focus.x + 2500) c.position.x -= 5000;
    if (c.position.x < focus.x - 2500) c.position.x += 5000;
    if (c.position.z > focus.z + 2500) c.position.z -= 5000;
    if (c.position.z < focus.z - 2500) c.position.z += 5000;
  }
  // wet roads look shinier
  WMAT.asphalt.roughness = 0.92 - rainy * 0.6;
  WMAT.sidewalk.roughness = 0.9 - rainy * 0.5;
  // rain streaks around the camera
  RAIN.visible = rainy > 0.05 && !focus.indoor;
  if (RAIN.visible) {
    RAIN.material.opacity = 0.45 * rainy;
    RAIN.position.set(camera.position.x, camera.position.y - 20, camera.position.z);
    for (let k = 0; k < RAIN_N; k++) {
      const o = k * 6;
      rainPos[o + 1] -= dt * 38;
      rainPos[o + 4] -= dt * 38;
      if (rainPos[o + 4] < 0) {
        const x = rand(-40, 40),
          z = rand(-40, 40),
          y = rand(35, 42);
        rainPos.set([x, y, z, x + 0.1, y - 0.9, z], o);
      }
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
}
function updateWeather(gameHoursDelta) {
  WEATHER.next -= gameHoursDelta;
  if (WEATHER.next <= 0) {
    const r = Math.random();
    WEATHER.target = r < 0.55 ? 'clear' : r < 0.8 ? 'cloudy' : 'rain';
    WEATHER.next = rand(5, 12);
  }
  const wantWet = WEATHER.target === 'rain' ? 1 : 0;
  const wantCloud = WEATHER.target === 'clear' ? 0.25 : WEATHER.target === 'cloudy' ? 0.8 : 1;
  WEATHER.wet = clamp(WEATHER.wet + Math.sign(wantWet - WEATHER.wet) * gameHoursDelta * 0.8, 0, 1);
  WEATHER.cloud += (wantCloud - WEATHER.cloud) * Math.min(1, gameHoursDelta * 0.8);
  WEATHER.kind = WEATHER.wet > 0.5 ? 'rain' : WEATHER.cloud > 0.6 ? 'cloudy' : 'clear';
}
