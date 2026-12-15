// Coins, jets, upgrades, unlocked tracks, records and settings, saved on this device.
import { JETS, TRACKS, START_COINS, PAINTS, MAX_LVL, upgradeCost } from './data.js';

const KEY = 'jet-rush-save';

export const DEFAULT_SETTINGS = {
  quality: 'auto', // auto | low | medium | high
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
});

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
    name = save.name;
  Object.assign(save, fresh());
  save.settings = keepSettings;
  save.name = name;
  persist();
}
