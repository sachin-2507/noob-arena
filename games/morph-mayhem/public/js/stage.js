/* The renderer, the camera, the sky and the light: a clear late afternoon in the city. */

REAL.init({
  dir: 'assets/tex/',
  own: true,
  msaa: HQ,
  seg: HQ ? 1 : 0.6,
  coarse: ['paint', 'wood', 'steel', 'bark', 'roof', 'fabric', 'plaster', 'stone'],
});

const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE && !HQ, powerPreference: 'high-performance' });
// the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = HQ ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.15, 900);
HUMAN.quality(HQ);

const SUN = { dir: [0.62, 0.46, 0.6], color: '#ffdcae', power: 2.4 };
const dome = REAL.sky({
  top: '#2f5f9f',
  mid: '#84aed6',
  low: '#ecdcc4',
  ground: '#7d766c',
  sun: { dir: SUN.dir, color: '#ffdfae', power: 1.5, size: 0.022, halo: 0.5 },
  clouds: 0.5,
  cloud: '#fff4e6',
  shade: '#a3a9b8',
});
scene.add(dome);
scene.fog = new THREE.Fog(REAL.C('#d3cdc4'), 60, 420);
scene.environment = REAL.env(renderer, dome, { gain: 0.95 });
scene.add(new THREE.HemisphereLight(REAL.C('#c4d6ee'), REAL.C('#9a8a76'), 0.62));
const sun = REAL.sunLight({ ...SUN, span: HQ ? 34 : 24 });
scene.add(sun, sun.target);

/** Draws fewer pixels on a machine that cannot keep up. */
const pace = REAL.governor({
  max: HQ ? (MOBILE ? 1.5 : 2) : MOBILE ? 1.3 : 1.5,
  min: 0.65,
  set: () => dispatchEvent(new Event('resize')),
});

const BASE_FOV = () => (camera.aspect < 1 ? 76 : 56);
function resize() {
  renderer.setPixelRatio(pace.ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // keep the view wide enough in portrait
  camera.fov = BASE_FOV();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
