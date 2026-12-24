/* Palmora core: helpers, device detection, settings, save data and the WebGL renderer.
   The game is plain scripts (no build step) that share one global scope, loaded in the order in index.html. */
'use strict';

if (!window.THREE) {
  document.getElementById('loadmsg').textContent =
    'The 3D engine failed to load. Check your connection and reload.';
  throw new Error('no three');
}
// colours written as hex are sRGB, like in CSS
THREE.ColorManagement.legacyMode = false;
const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
/* the one-time builds of the systems that make themselves the first time they are needed (the Skyline, the birds,
   the dogs and the rescue stand, the food carts, the beach): no more than one a frame. They all fell on the first
   frame of play, 74 ms of building at once on a fast computer and several times that on a phone. fn runs if no
   other has in the last 12 ms (one frame), and it says whether it did */
const LAZY = { t: -1e9 };
function LAZY_run(fn) {
  if (performance.now() - LAZY.t < 12) return false;
  fn();
  LAZY.t = performance.now();
  return true;
}
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// a pick weighted by w (by Math.random, never the world's seeded one)
function wpickR(a, w) {
  let t = 0;
  for (const x of w) t += x;
  let r = Math.random() * t;
  for (let i = 0; i < a.length; i++) if ((r -= w[i]) < 0) return a[i];
  return a[a.length - 1];
}
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrapA = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
const d2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
function seeded(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const GRAV = 19.6;
const MOBILE = matchMedia('(pointer:coarse)').matches;

/* ================= settings (kept between visits) ================= */
// qPicked: the player chose a quality in Settings (automatic step-downs never override that choice)
const SET = {
  quality: MOBILE ? 'low' : 'high',
  qPicked: false,
  sens: 1,
  invert: false,
  volume: 0.8,
  radio: 1,
  help: true,
};
(() => {
  // only values of the right kind: a volume of "x" would stop the sound from starting at all
  let j = {};
  try {
    j = JSON.parse(localStorage.getItem('palmora.settings') || '{}') || {};
  } catch (e) {}
  const n = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  if (['low', 'medium', 'high'].includes(j.quality)) SET.quality = j.quality;
  if (n(j.sens, 0.3, 2.5)) SET.sens = j.sens;
  if (typeof j.invert === 'boolean') SET.invert = j.invert;
  if (typeof j.help === 'boolean') SET.help = j.help;
  if (typeof j.qPicked === 'boolean') SET.qPicked = j.qPicked;
  for (const k of ['volume', 'vSfx', 'vMusic', 'vAmb']) if (n(j[k], 0, 1)) SET[k] = j[k];
  if (Number.isInteger(j.radio) && j.radio >= 0 && j.radio < 16) SET.radio = j.radio;
})();
function saveSettings() {
  try {
    localStorage.setItem('palmora.settings', JSON.stringify(SET));
  } catch (e) {}
}
const QUAL = {
  low: { pr: 1, shadows: false, shadowSize: 1024, peds: 10, traffic: 12, far: 750, env: false, aa: false },
  medium: {
    pr: 1.25,
    shadows: true,
    shadowSize: 1024,
    peds: 18,
    traffic: 20,
    far: 1000,
    env: true,
    aa: false,
    mir: 0.35, // the mirrored lights in wet streets (mirror.js): their picture's size against the screen's
  },
  high: {
    pr: 1.75,
    shadows: true,
    shadowSize: 2048,
    peds: 28,
    traffic: 30,
    far: 1400,
    env: true,
    aa: true,
    mir: 0.5,
  },
};
const Q = () => QUAL[SET.quality] || QUAL.medium;

/* ================= save game ================= */
const SAVE_KEY = 'palmora.save.v1';
function newSave() {
  return {
    v: 1,
    name: 'You',
    money: 2500,
    time: 9.5,
    day: 1,
    pos: null,
    health: 100,
    look: null,
    wardrobe: [],
    garage: [],
    homes: ['apt'],
    home: 'apt',
    done: {},
    story: 0,
    shells: [],
    jumps: [],
    turf: [], // the Dock Vipers' corners you have taken (fort.js TURF_key)
    frz: [], // the frenzies you have beaten (weapons.js FRZ_DEFS)
    guns: [],
    ammo: {},
    armour: 0,
    pet: null, // your dog, from Palm Paws Rescue: { name, coat }
    duo: null, // the other lead (crew.js DUO_new)
    biz: [], // the businesses you own (biz.js BIZ_DEFS)
    bizT: 0, // the day (with its fraction) up to which their takings have been collected
    cheat: false, // a cheat has been used in this game (cheats.js)
    stats: {
      driven: 0,
      flown: 0,
      walked: 0,
      missions: 0,
      spent: 0,
      earned: 0,
      busted: 0,
      wasted: 0,
      jobs: 0,
    },
  };
}
let S = newSave();
function hasSave() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch (e) {
    return false;
  }
}
// Rebuilds a save field by field: anything damaged or unknown falls back to the new-game value, so
// Continue always works (runs on the click, when the world, vehicles and missions are defined).
function cleanSave(d) {
  const f = newSave();
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, lo, hi, def) =>
    typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
  const nums = (a) =>
    Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'number' && isFinite(x)))] : [];
  if (typeof d.name === 'string') f.name = d.name.slice(0, 20);
  f.money = Math.round(num(d.money, 0, 1e12, f.money));
  f.time = num(d.time, 0, 23.99, f.time);
  f.day = Math.floor(num(d.day, 1, 1e6, 1));
  const p = d.pos;
  if (isObj(p) && [p.x, p.z].every((v) => typeof v === 'number' && isFinite(v) && Math.abs(v) < 5000))
    f.pos = { x: p.x, y: num(p.y, -20, 1500, undefined), z: p.z, h: num(p.h, -1e3, 1e3, 0) };
  f.health = d.health > 0 ? num(d.health, 1, 100, 100) : 100; // saved while down: wake up healthy
  if (isObj(d.look)) {
    const L = defaultLook(d.look.body === 'f');
    for (const k of Object.keys(L)) if (typeof d.look[k] === typeof L[k]) L[k] = d.look[k];
    f.look = L;
  }
  if (Array.isArray(d.wardrobe)) f.wardrobe = d.wardrobe.filter((x) => typeof x === 'string');
  if (Array.isArray(d.garage))
    f.garage = d.garage
      .filter((g) => isObj(g) && VDEFS[g.id] && typeof g.color === 'number' && isFinite(g.color))
      .map((g) => ({
        ...g,
        uid: typeof g.uid === 'number' && isFinite(g.uid) ? g.uid : Math.floor(Math.random() * 1e9),
      }));
  if (Array.isArray(d.homes)) f.homes = d.homes.filter((id) => PLACE[id] && PLACE[id].type === 'home');
  if (!f.homes.includes('apt')) f.homes.unshift('apt');
  f.home = f.homes.includes(d.home) ? d.home : 'apt';
  if (isObj(d.done)) for (const m of MISSIONS) if (d.done[m.id] === true) f.done[m.id] = true;
  f.story = MISSIONS.filter((m) => f.done[m.id]).length;
  f.shells = nums(d.shells);
  f.jumps = nums(d.jumps);
  f.turf = nums(d.turf);
  if (Array.isArray(d.frz))
    f.frz = [...new Set(d.frz.filter((id) => typeof id === 'string' && id.length < 20))];
  f.armour = Math.round(num(d.armour, 0, 100, 0));
  if (Array.isArray(d.guns))
    f.guns = [...new Set(d.guns.filter((id) => typeof id === 'string' && WPN_DEFS[id]))];
  if (isObj(d.ammo))
    for (const id of f.guns) f.ammo[id] = Math.floor(num(d.ammo[id], 0, WPN_DEFS[id].max, 0));
  if (isObj(d.stats)) for (const k of Object.keys(f.stats)) f.stats[k] = num(d.stats[k], 0, 1e12, 0);
  if (
    isObj(d.pet) &&
    typeof d.pet.name === 'string' &&
    d.pet.name &&
    typeof d.pet.coat === 'number' &&
    isFinite(d.pet.coat)
  )
    f.pet = { name: d.pet.name.slice(0, 16), coat: Math.floor(Math.abs(d.pet.coat)) % 0x1000000 };
  f.duo = DUO_clean(d.duo, num);
  if (Array.isArray(d.biz)) f.biz = BIZ_DEFS.map((b) => b.id).filter((id) => d.biz.includes(id));
  f.bizT = num(d.bizT, 0, 1e6 + 1, 0);
  f.cheat = d.cheat === true;
  return f;
}
function loadGame() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (d && d.v === 1) {
      S = cleanSave(d);
      return true;
    }
  } catch (e) {}
  return false;
}
function writeSave() {
  try {
    // (a frenzy's lent gun is never saved: weapons.js FRZ_saveView)
    localStorage.setItem(SAVE_KEY, JSON.stringify(typeof FRZ_saveView === 'function' ? FRZ_saveView() : S));
    return true;
  } catch (e) {
    return false;
  }
}
function earn(n, why) {
  S.money += n;
  S.stats.earned += n;
  if (typeof onMoney === 'function') onMoney(n, why);
}
function spend(n) {
  if (S.money < n) return false;
  S.money -= n;
  S.stats.spent += n;
  if (typeof onMoney === 'function') onMoney(-n);
  return true;
}

/* ================= renderer, scene, camera ================= */
const renderer = new THREE.WebGLRenderer({
  antialias: Q().aa,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: /shot/.test(location.search),
});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q().pr));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = Q().shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfd8ee, 180, Q().far);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 3200);
camera.position.set(0, 60, 120);
function applyQuality() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q().pr));
  renderer.shadowMap.enabled = Q().shadows;
  if (typeof BOD_quality === 'function') BOD_quality();
  if (typeof SUN !== 'undefined') {
    SUN.castShadow = Q().shadows;
    if (SUN.shadow.map && SUN.shadow.mapSize.x !== Q().shadowSize) {
      SUN.shadow.map.dispose();
      SUN.shadow.map = null;
    }
    SUN.shadow.mapSize.set(Q().shadowSize, Q().shadowSize);
  }
  scene.traverse((o) => {
    if (o.material) {
      const m = Array.isArray(o.material) ? o.material : [o.material];
      m.forEach((x) => (x.needsUpdate = true));
    }
  });
  onResize();
}
/* Automatic quality: when the player has not picked one, a computer that cannot keep up (below ~28 fps
   for two 3-second windows in a row while playing; a 30 fps battery-saver cap is not counted) steps down one level, at most once per level and
   never back up (no flip-flopping). Gaps over 200 ms (tab switches, loading) are not counted. */
const AUTOQ = { sum: 0, n: 0, slow: 0, skip: 5 };
function autoQualityTick(rdtMs) {
  if (SET.qPicked || SET.quality === 'low') return;
  if (AUTOQ.skip > 0) {
    AUTOQ.skip -= rdtMs / 1000; // settle first (shaders, textures)
    return;
  }
  if (!(rdtMs > 0 && rdtMs < 200)) return;
  AUTOQ.sum += rdtMs;
  if (++AUTOQ.n < 90 && AUTOQ.sum < 3000) return;
  const avg = AUTOQ.sum / AUTOQ.n;
  AUTOQ.sum = AUTOQ.n = 0;
  AUTOQ.slow = avg > 36 ? AUTOQ.slow + 1 : 0;
  if (AUTOQ.slow < 2) return;
  AUTOQ.slow = 0;
  AUTOQ.skip = 5;
  SET.quality = SET.quality === 'high' ? 'medium' : 'low';
  saveSettings();
  applyQuality();
  if (typeof refreshEnv === 'function') refreshEnv(true);
  if (typeof toast === 'function')
    toast(
      `Graphics set to ${SET.quality === 'medium' ? 'Medium' : 'Low'} for smoother play. Change it in Settings.`,
    );
}
function onResize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 75 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', onResize);

/* shared material cache: one material per colour keeps draw state small */
const MATS = new Map();
function mat(color, opts) {
  const key = color + (opts ? JSON.stringify(opts) : '');
  let m = MATS.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, opts || {}));
    MATS.set(key, m);
  }
  return m;
}

/* tiny UI helpers */
function toast(text, ms) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  $('toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), ms || 3200);
  setTimeout(() => t.remove(), (ms || 3200) + 500);
}
