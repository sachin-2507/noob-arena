// Coins, jets, upgrades, unlocked tracks, records and settings, saved on this device.
import { JETS, TRACKS, START_COINS, PAINTS, MAX_LVL, PARTS, upgradeCost } from './data.js';

const KEY = 'jet-rush-save';

export const SAVE_VERSION = 2;
export const QUALITIES = ['auto', 'low', 'high'];
export const DEFAULT_SETTINGS = {
  quality: 'auto', // auto (adapts to the frame rate) | low | high
  shake: true, // camera shake on hits and boosts
  blur: true, // the world streaks past at speed (not on Low)
  camera: 'chase', // chase | far | cockpit
  units: 'kmh', // kmh | mph
  sound: 0.8,
  music: 0.5,
  vib: true,
  steer: 'buttons', // touch steering: buttons | tilt | halves
  tiltSens: 1,
  tiltCentre: 0,
  tiltInvert: false,
  fps: false,
};

const fresh = () => ({
  coins: START_COINS,
  jets: { falcon: { lv: {}, paint: JETS[0].color } },
  jet: 'falcon',
  tracks: ['valley'],
  best: {}, // track id -> best lap (s)
  name: '',
  race: { track: 'valley', laps: 3, diff: 'normal', mode: 'race' },
  stats: { races: 0, wins: 0, podiums: 0, coins: 0 },
  settings: { ...DEFAULT_SETTINGS },
  perf: {}, // what Auto graphics learned about this device: { level, dpr }
  v: SAVE_VERSION,
});

/** Settings from any older or hand-edited save: unknown values fall back to the defaults. */
function cleanSettings(s) {
  const out = { ...DEFAULT_SETTINGS };
  if (!s || typeof s !== 'object') return out;
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    let v = s[k];
    // numbers saved as text ("0.6") by old versions still count
    if (typeof DEFAULT_SETTINGS[k] === 'number' && typeof v === 'string' && v.trim() !== '') v = +v;
    if (typeof v === typeof DEFAULT_SETTINGS[k] && (typeof v !== 'number' || isFinite(v))) out[k] = v;
  }
  // 'medium' was a choice in v1 saves; Auto now starts there on phones and adapts
  if (!QUALITIES.includes(out.quality)) out.quality = 'auto';
  if (!['chase', 'far', 'cockpit'].includes(out.camera)) out.camera = 'chase';
  if (!['kmh', 'mph'].includes(out.units)) out.units = 'kmh';
  if (!['buttons', 'tilt', 'halves'].includes(out.steer)) out.steer = 'buttons';
  out.sound = Math.min(1, Math.max(0, out.sound));
  out.music = Math.min(1, Math.max(0, out.music));
  out.tiltSens = Math.min(3, Math.max(0.25, out.tiltSens));
  if (Math.abs(out.tiltCentre) > 90) out.tiltCentre = 0;
  return out;
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d);

/** Rebuilds a save field by field: anything damaged or unknown falls back to its default. */
function load() {
  const d = fresh();
  let j = null;
  try {
    j = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  if (!isObj(j)) j = {};
  d.coins = num(j.coins, START_COINS);
  if (isObj(j.jets))
    for (const def of JETS) {
      const o = j.jets[def.id];
      if (!isObj(o)) continue;
      const lv = {};
      if (isObj(o.lv))
        for (const p of PARTS) {
          const n = o.lv[p.id];
          if (Number.isInteger(n) && n > 0) lv[p.id] = Math.min(MAX_LVL, n);
        }
      d.jets[def.id] = { lv, paint: PAINTS.includes(o.paint) || o.paint === def.color ? o.paint : def.color };
    }
  if (!d.jets.falcon) d.jets.falcon = { lv: {}, paint: JETS[0].color };
  if (d.jets[j.jet]) d.jet = j.jet;
  if (Array.isArray(j.tracks)) d.tracks = TRACKS.map((t) => t.id).filter((id) => j.tracks.includes(id));
  if (!d.tracks.includes('valley')) d.tracks.unshift('valley');
  if (isObj(j.best))
    for (const t of TRACKS)
      if (Number.isFinite(j.best[t.id]) && j.best[t.id] > 0) d.best[t.id] = j.best[t.id];
  if (typeof j.name === 'string') d.name = j.name.slice(0, 14);
  if (isObj(j.race)) {
    const r = j.race;
    if (TRACKS.some((t) => t.id === r.track)) d.race.track = r.track;
    if ([1, 2, 3, 5].includes(r.laps)) d.race.laps = r.laps;
    if (['easy', 'normal', 'hard'].includes(r.diff)) d.race.diff = r.diff;
    if (['race', 'trial'].includes(r.mode)) d.race.mode = r.mode;
  }
  if (isObj(j.stats)) for (const k of Object.keys(d.stats)) d.stats[k] = num(j.stats[k], 0);
  if (isObj(j.perf)) d.perf = j.perf;
  d.settings = j.settings;
  // v1 saves had no shake setting and could hold strings for numbers; v2 cleans every setting
  d.settings = cleanSettings(d.settings);
  d.v = SAVE_VERSION;
  return d;
}

export const save = load();
export const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
};
export const S = save.settings;

export const jetDef = (id) => JETS.find((j) => j.id === id) || JETS[0];
export const ownsJet = (id) => !!save.jets[id];
export const jetLevels = (id) => (save.jets[id] && save.jets[id].lv) || {};
export const jetPaint = (id) => (save.jets[id] && save.jets[id].paint) || jetDef(id).color;

export function buyJet(id) {
  const j = jetDef(id);
  if (ownsJet(id) || save.coins < j.cost) return false;
  save.coins -= j.cost;
  save.jets[id] = { lv: {}, paint: j.color };
  save.jet = id;
  persist();
  return true;
}

export function buyUpgrade(id, part) {
  const idx = JETS.findIndex((j) => j.id === id);
  if (!ownsJet(id) || idx < 0) return false;
  const lv = save.jets[id].lv;
  const cur = lv[part] || 0;
  if (cur >= MAX_LVL) return false;
  const cost = upgradeCost(idx, cur);
  if (save.coins < cost) return false;
  save.coins -= cost;
  lv[part] = cur + 1;
  persist();
  return true;
}

export function setPaint(id, color) {
  if (!ownsJet(id) || !PAINTS.includes(color)) return;
  save.jets[id].paint = color;
  persist();
}

export function buyTrack(id) {
  const t = TRACKS.find((x) => x.id === id);
  if (!t || save.tracks.includes(id) || save.coins < t.cost) return false;
  save.coins -= t.cost;
  save.tracks.push(id);
  persist();
  return true;
}

export function addCoins(n) {
  save.coins += n;
  save.stats.coins += n;
  persist();
}

export function resetProgress() {
  const keepSettings = save.settings, // same object, so `S` stays valid
    name = save.name,
    perf = save.perf;
  Object.assign(save, fresh());
  save.settings = keepSettings;
  save.name = name;
  save.perf = perf;
  persist();
}
