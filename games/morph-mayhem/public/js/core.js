/* Shared helpers, device detection, saved data and the player's settings. (The scene is in stage.js.) */

if (!window.THREE) {
  document.getElementById('bootMsg').textContent =
    'The 3D engine failed to load. Check your internet and reload.';
  throw new Error('no three');
}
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
// real.js reads this as it loads: smaller pictures, simpler shapes
window.LOW_GRAPHICS = !HQ;
