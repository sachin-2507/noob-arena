/* The renderer, the camera, the sky and the light: a clear late afternoon by the lake, the sun out over the water. */

REAL.init({
  dir: 'assets/tex/',
  own: true,
  msaa: !LOWGFX,
  leaf: 1.5,
  coarse: ['paint', 'wood', 'steel', 'bark', 'roof', 'fabric', 'plaster', 'stone'],
});

const renderer = new THREE.WebGLRenderer({
  antialias: LOWGFX && !MOBILE,
  powerPreference: 'high-performance',
});
// the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LOWGFX ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 2600);

const SUN = { dir: [0.6, 0.5, 0.52], color: '#ffe0b8', power: 2.35 };
const dome = REAL.sky({
  top: '#2a5fa6',
  mid: '#7fb0dc',
  low: '#e6dccb',
  ground: '#7f8478',
  sun: { dir: SUN.dir, color: '#ffe2b4', power: 1.5, size: 0.02, halo: 0.45 },
  clouds: 0.46,
  cloud: '#fffaf0',
  shade: '#a2adbf',
});
scene.add(dome);
scene.fog = new THREE.FogExp2(0xc9d6de, 0.0009);
// (on High the haze is mixed in before the picture is graded, which makes it brighter)
scene.fog.color.copy(REAL.C(LOWGFX ? '#c9d6de' : '#98abb9'));
scene.environment = REAL.env(renderer, dome, { gain: 1.06 });
const skyLight = new THREE.HemisphereLight(REAL.C('#c4d8ee'), REAL.C('#a09478'), LOWGFX ? 0.82 : 1.15);
scene.add(skyLight);
const sun = REAL.sunLight({ ...SUN, span: LOWGFX ? 24 : 36 });
scene.add(sun, sun.target);
const sunDir = new V3(...SUN.dir).normalize();

/** Draws fewer pixels on a machine that cannot keep up. */
const pace = REAL.governor({
  max: LOWGFX ? (MOBILE ? 1.3 : 1.5) : MOBILE ? 1.5 : 2,
  min: 0.65,
  set: () => dispatchEvent(new Event('resize')),
});

/** A picture drawn by hand, for the small things that need one. */
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (rep) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
  }
  return t;
}
