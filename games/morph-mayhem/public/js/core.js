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

/* ================= renderer ================= */
const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#6fb4ff');
scene.fog = new THREE.Fog('#8cc4ff', 70, 170);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 400);

const hemi = new THREE.HemisphereLight('#cfe6ff', '#6a5a7a', 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d0', 1.5);
sun.position.set(30, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
const SC = sun.shadow.camera;
SC.left = SC.bottom = -34;
SC.right = SC.top = 34;
SC.near = 1;
SC.far = 140;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

// Cartoon shading: three flat light bands.
const toonRamp = (() => {
  const d = new Uint8Array([110, 185, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const matCache = {};
function toon(color, { unique, ...opts } = {}) {
  const key = color + JSON.stringify(opts);
  if (!unique && matCache[key]) return matCache[key];
  const m = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp, ...opts });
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

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // keep the view wide enough in portrait
  camera.fov = camera.aspect < 1 ? 78 : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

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
const SETTINGS = Object.assign(
  { sens: 1, invertY: false, shake: 1, quality: MOBILE ? 'low' : 'high', haptics: true },
  store.get('settings', {}),
);
function saveSettings() {
  store.set('settings', SETTINGS);
  dispatchEvent(new Event('settings'));
}
