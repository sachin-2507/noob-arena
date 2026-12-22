/* Shared helpers, random numbers, device detection and the WebGL renderer. */

if (!window.THREE) {
  document.getElementById('solo').textContent = '3D engine failed to load';
  throw new Error('no three');
}
const V3 = THREE.Vector3;
/* helpers */
const $ = (id) => document.getElementById(id);
function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry(20261215);
const rand = (a, b) => a + rng() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const ease = (t) => t * t * (3 - 2 * t);
const pick = (a) => a[Math.floor(rng() * a.length)];
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const UP = new V3(0, 1, 0),
  XA = new V3(1, 0, 0);
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const G = 15;
/* end of helpers */
const MOBILE = matchMedia('(pointer:coarse)').matches;
const IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let inputMode = MOBILE ? 'touch' : 'kb';
const isTouch = () => inputMode === 'touch';

/* ================= graphics: High or Low ================= */
/** What was picked in the settings; until then phones start on Low. (state.js keeps the settings themselves.) */
const GFX = (() => {
  try {
    const g = JSON.parse(localStorage.getItem('bs-settings') || '{}').gfx;
    if (g === 'high' || g === 'low') return g;
  } catch {}
  return MOBILE ? 'low' : 'high';
})();
const LOWGFX = GFX === 'low';
let LOWFX = LOWGFX; // fewer drops of water: also switched on when a machine cannot keep up
// real.js reads this as it loads: smaller pictures, simpler shapes
window.LOW_GRAPHICS = LOWGFX;
