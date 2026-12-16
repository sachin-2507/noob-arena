// The player's profile on this device (localStorage 'squad-surge/v1'): name, last hero, XP per hero,
// best stars per mission and settings. Anything missing, broken or from an older version is repaired
// with safe defaults on load, so a bad save can never stop the game from starting.
import { HERO_IDS, MISSIONS } from './data.js';
import { cleanName } from './logic.js';

export const KEY = 'squad-surge/v1';
export const VERSION = 1;
export const QUALITIES = ['auto', 'low', 'medium', 'high'];

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto', // auto | low | medium | high
  sens: 1, // look sensitivity multiplier
  invertY: false,
  master: 0.8,
  music: 0.5,
  sfx: 0.9,
  aimAssist: true,
  showFps: false,
});

export function defaults() {
  return {
    v: VERSION,
    name: '',
    heroId: HERO_IDS[0],
    xp: Object.fromEntries(HERO_IDS.map((id) => [id, 0])),
    stars: Object.fromEntries(MISSIONS.map((m) => [m.id, 0])),
    settings: { ...DEFAULT_SETTINGS },
  };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, d) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Repair any stored value into a valid profile (pure: exported for the tests). */
export function migrate(raw) {
  const p = defaults();
  if (!isObj(raw)) return p;
  if (typeof raw.name === 'string') p.name = cleanName(raw.name);
  if (HERO_IDS.includes(raw.heroId)) p.heroId = raw.heroId;
  if (isObj(raw.xp)) for (const id of HERO_IDS) p.xp[id] = Math.floor(num(raw.xp[id], 0, 1e9, 0));
  if (isObj(raw.stars)) for (const m of MISSIONS) p.stars[m.id] = Math.floor(num(raw.stars[m.id], 0, 3, 0));
  const s = isObj(raw.settings) ? raw.settings : {};
  const d = DEFAULT_SETTINGS;
  p.settings = {
    quality: QUALITIES.includes(s.quality) ? s.quality : d.quality,
    sens: num(s.sens, 0.2, 3, d.sens),
    invertY: bool(s.invertY, d.invertY),
    master: num(s.master, 0, 1, d.master),
    music: num(s.music, 0, 1, d.music),
    sfx: num(s.sfx, 0, 1, d.sfx),
    aimAssist: bool(s.aimAssist, d.aimAssist),
    showFps: bool(s.showFps, d.showFps),
  };
  return p;
}

const storage = () => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null; // Safari private mode / blocked storage throws on access
  }
};

let profile = null;
const listeners = new Set();

/** Read the profile from localStorage (repairing it). Returns the live profile object. */
export function load() {
  let raw = null;
  try {
    const s = storage()?.getItem(KEY);
    raw = s ? JSON.parse(s) : null;
  } catch {}
  if (profile) adopt(profile, migrate(raw));
  else profile = migrate(raw);
  return profile;
}

// Copy a repaired profile into the live one, keeping the same profile and settings objects so anyone
// holding `store.profile` / `store.settings` (input.js reads sens every frame) sees the new values.
function adopt(p, fixed) {
  const settings = isObj(p.settings) ? p.settings : {};
  for (const k of Object.keys(p)) if (!(k in fixed)) delete p[k];
  Object.assign(p, fixed);
  p.settings = Object.assign(settings, fixed.settings);
  for (const k of Object.keys(settings)) if (!(k in fixed.settings)) delete settings[k];
}

/** The live profile (loads it the first time). */
export const get = () => profile || load();

/** Write the profile to localStorage. Returns false if the browser refused (quota, private mode). */
export function save() {
  try {
    storage()?.setItem(KEY, JSON.stringify(get()));
    return true;
  } catch {
    return false;
  }
}

/** Change the profile: update(p => { p.settings.sens = 1.2 }). Repairs, saves, notifies, returns it. */
export function update(fn) {
  const p = get();
  if (fn) fn(p);
  adopt(p, migrate(p));
  save();
  for (const l of listeners) {
    try {
      l(p);
    } catch (e) {
      console.error(e);
    }
  }
  return p;
}

/** Listen for changes made through update(). Returns an unsubscribe function. */
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Add XP to a hero; returns the hero's new XP total. */
export function addXp(heroId, amount) {
  let total = 0;
  update((p) => {
    if (!HERO_IDS.includes(heroId)) return;
    p.xp[heroId] = (p.xp[heroId] || 0) + Math.max(0, Math.floor(amount || 0));
    total = p.xp[heroId];
  });
  return total;
}

/** Record stars for a mission, keeping the best. Returns true if it is a new best. */
export function recordStars(missionId, stars) {
  let better = false;
  update((p) => {
    if (!(missionId in p.stars)) return;
    if (stars > p.stars[missionId]) {
      p.stars[missionId] = stars;
      better = true;
    }
  });
  return better;
}

/** Forget everything (keeps nothing). */
export function reset() {
  try {
    storage()?.removeItem(KEY);
  } catch {}
  return update((p) => {
    const { settings, ...rest } = defaults();
    Object.assign(p, rest);
    p.settings = Object.assign(isObj(p.settings) ? p.settings : {}, settings);
  });
}

/** One object with everything, for modules that take a `store` (input.js, ui.js). */
export const store = {
  KEY,
  load,
  get,
  save,
  update,
  onChange,
  addXp,
  recordStars,
  reset,
  get profile() {
    return get();
  },
  get settings() {
    return get().settings;
  },
};
export default store;
