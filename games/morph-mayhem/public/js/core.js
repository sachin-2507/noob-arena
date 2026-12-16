/* Shared helpers, device detection, the renderer, scene, camera and lights. */

if (!window.THREE) {
  document.getElementById('bootMsg').textContent =
    'The 3D engine failed to load. Check your internet and reload.';
  throw new Error('no three');
}
// Treat colours like '#ff7a1a' as normal sRGB colours (three.js r149 needs this switched on).
if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const turnTo = (a, b, k) => a + angDiff(a, b) * k;
const GRAV = 26;
const MOBILE = matchMedia('(pointer:coarse)').matches;
const LOWFX = MOBILE;

/* ================= saved data and settings ================= */
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('mm-' + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('mm-' + k, JSON.stringify(v));
    } catch {}
  },
};

/* Player settings (edited in the pause menu, read by the camera, controls and graphics). */
const SETTINGS = {
  sens: 1,
  invertY: false,
  shake: 1,
  quality: MOBILE ? 'low' : 'high',
  haptics: true,
  music: 0.7,
};
{
  // only choices the settings menu offers: a damaged save must not stop the sound or the camera
  const j = store.get('settings', {}) || {};
  const pick = (k, vals) => vals.includes(j[k]) && (SETTINGS[k] = j[k]);
  pick('sens', [0.5, 0.75, 1, 1.25, 1.5, 2]);
  pick('invertY', [false, true]);
  pick('shake', [0, 0.5, 1, 1.5]);
  pick('music', [0, 0.35, 0.7, 1]);
  pick('quality', ['low', 'high']);
  pick('haptics', [true, false]);
}
function saveSettings() {
  store.set('settings', SETTINGS);
  dispatchEvent(new Event('settings'));
}
const HQ = SETTINGS.quality === 'high';

/* ================= renderer ================= */
const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE && !HQ, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 500);

/* ---------- sky: a gradient dome with a warm afternoon sun ---------- */
const SUN_DIR = new V3(0.62, 0.5, 0.6).normalize();
const SKY = { top: '#2f7fe0', horizon: '#bfe0ff', ground: '#c9b79c', sun: '#fff1c8' };
function makeSkyMesh() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(SKY.top) },
        hor: { value: new THREE.Color(SKY.horizon) },
        gnd: { value: new THREE.Color(SKY.ground) },
        sunC: { value: new THREE.Color(SKY.sun) },
        sunD: { value: SUN_DIR },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform vec3 top, hor, gnd, sunC, sunD; varying vec3 vDir;
        void main(){
          float h = vDir.y;
          vec3 c = h > 0.0 ? mix(hor, top, pow(clamp(h,0.0,1.0), 0.55)) : mix(hor, gnd, clamp(-h*4.0,0.0,1.0));
          float s = max(dot(normalize(vDir), sunD), 0.0);
          c += sunC * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.08);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}
const sky = makeSkyMesh();
scene.add(sky);
scene.fog = new THREE.Fog(SKY.horizon, 80, 260);
// Reflections and soft sky light for shiny materials come from a blurred copy of the sky.
{
  const pm = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(makeSkyMesh());
  const g = new THREE.Mesh(
    new THREE.PlaneGeometry(800, 800),
    new THREE.MeshBasicMaterial({ color: '#8f8070' }),
  );
  g.rotation.x = -Math.PI / 2;
  g.position.y = -2;
  env.add(g);
  scene.environment = pm.fromScene(env, 0.04).texture;
  pm.dispose();
}

const hemi = new THREE.HemisphereLight('#d6ebff', '#7a6450', 0.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe9c4', 1.9);
sun.position.copy(SUN_DIR).multiplyScalar(70);
sun.castShadow = true;
sun.shadow.mapSize.set(HQ ? 2048 : 1024, HQ ? 2048 : 1024);
const SC = sun.shadow.camera;
SC.left = SC.bottom = -30;
SC.right = SC.top = 30;
SC.near = 1;
SC.far = 160;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// Kept for older effect code: a three-step light ramp.
const toonRamp = (() => {
  const d = new Uint8Array([110, 185, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const matCache = {};
// The everyday material: physically based, slightly rough, so things sit naturally in the sunlit scene.
function toon(color, { unique, ...opts } = {}) {
  const key = color + JSON.stringify(opts);
  if (!unique && matCache[key]) return matCache[key];
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...opts });
  if (!unique) matCache[key] = m;
  return m;
}
// Realistic (physically based) material: rough = 0 shiny .. 1 matte, metal = 0 .. 1.
function pbr(color, { rough = 0.7, metal = 0, unique, ...opts } = {}) {
  const key = 'pbr' + color + rough + metal + JSON.stringify(opts);
  if (!unique && matCache[key]) return matCache[key];
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...opts });
  if (!unique) matCache[key] = m;
  return m;
}
function glow(color, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: intensity });
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPHERE = new THREE.SphereGeometry(1, 16, 12);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const CONE = new THREE.ConeGeometry(1, 1, 12);

// A mesh from a shared geometry, scaled and placed. Casts and gets shadows.
function part(geo, mat, sx, sy, sz, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
};

const BASE_FOV = () => (camera.aspect < 1 ? 78 : 60);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // keep the view wide enough in portrait
  camera.fov = BASE_FOV();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

/* Adaptive resolution: when frames come too slowly while playing (under ~28 fps for two 2-second
   windows in a row), draw at a lower resolution (down to 70% of the screen's pixel density); after
   10 smooth seconds (over ~50 fps) step back up, never past the starting sharpness. A 30 fps battery
   cap is left alone, and gaps over 200 ms (tab switches, loading) are not counted. */
const ADAPT = { top: renderer.getPixelRatio(), sum: 0, n: 0, slow: 0, fast: 0 };
ADAPT.min = Math.min(ADAPT.top, 0.7);
function adaptTick(ms) {
  if (!(ms > 0 && ms < 200)) return;
  ADAPT.sum += ms;
  if (++ADAPT.n < 60 && ADAPT.sum < 2000) return;
  const avg = ADAPT.sum / ADAPT.n;
  ADAPT.sum = ADAPT.n = 0;
  ADAPT.slow = avg > 36 ? ADAPT.slow + 1 : 0;
  ADAPT.fast = avg < 20 ? ADAPT.fast + 1 : 0;
  const pr = renderer.getPixelRatio();
  let next = pr;
  if (ADAPT.slow >= 2) next = Math.max(ADAPT.min, pr * 0.85);
  else if (ADAPT.fast >= 5) next = Math.min(ADAPT.top, pr / 0.85);
  if (Math.abs(next - pr) < 0.01) return;
  ADAPT.slow = ADAPT.fast = 0;
  renderer.setPixelRatio(next);
  dispatchEvent(new Event('resize')); // the canvas and the bloom buffers follow the new size
}
