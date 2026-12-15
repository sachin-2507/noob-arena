// Coins, jets, upgrades, unlocked tracks, records and settings, saved on this device.
import { JETS, TRACKS, START_COINS, PAINTS, MAX_LVL, upgradeCost } from './data.js';

const KEY = 'jet-rush-save';

export const SAVE_VERSION = 2;
export const QUALITIES = ['auto', 'low', 'high'];
export const DEFAULT_SETTINGS = {
  quality: 'auto', // auto (adapts to the frame rate) | low | high
  shake: true, // camera shake on hits and boosts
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

function load() {
  const d = fresh();
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && typeof j === 'object')
      for (const k of Object.keys(d))
        if (j[k] !== undefined && j[k] !== null)
          d[k] = typeof d[k] === 'object' && !Array.isArray(d[k]) ? { ...d[k], ...j[k] } : j[k];
  } catch {}
  if (!d.jets.falcon) d.jets.falcon = { lv: {}, paint: JETS[0].color };
  if (!d.jets[d.jet]) d.jet = 'falcon';
  if (!d.tracks.includes('valley')) d.tracks.unshift('valley');
  if (!TRACKS.some((t) => t.id === d.race.track)) d.race.track = 'valley';
  if (typeof d.coins !== 'number' || !isFinite(d.coins)) d.coins = START_COINS;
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
