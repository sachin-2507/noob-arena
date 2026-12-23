// Coins, bikes, upgrades, unlocked circuits, records, the championship and settings, saved on this device.
import {
  BIKES,
  TRACKS,
  START_COINS,
  PAINTS,
  MAX_LVL,
  PARTS,
  TYRES,
  DIFFS,
  MY_NO,
  upgradeCost,
} from './data.js';

const KEY = 'knee-down-save';
const [BIKE0, TRACK0] = [BIKES[0].id, TRACKS[0].id];

export const SAVE_VERSION = 1;
export const DEFAULT_SETTINGS = {
  quality: 'auto', // auto (adapts to the frame rate) | low | high
  shake: true, // the camera shakes with speed, kerbs and knocks
  blur: true, // the world streaks past at speed (not on Low)
  camera: 'chase', // chase | far | helmet
  tags: true, // names over the other riders
  line: true, // the line to ride, painted on the road
  units: 'kmh', // kmh | mph
  sound: 0.8,
  music: 0.35,
  vib: true,
  aids: 'full', // riding aids: full | sport | pro
  gears: 'auto', // auto | manual
  autogas: true, // on a touch screen the gas is open by itself
  steer: 'buttons', // touch steering: buttons | tilt | halves
  tiltSens: 1,
  tiltCentre: 0,
  tiltInvert: false,
  fps: false,
};
const CHOICES = {
  quality: ['auto', 'low', 'high'],
  camera: ['chase', 'far', 'helmet'],
  units: ['kmh', 'mph'],
  aids: ['full', 'sport', 'pro'],
  gears: ['auto', 'manual'],
  steer: ['buttons', 'tilt', 'halves'],
};
export const LAPS = [2, 3, 5, 8];

const fresh = () => ({
  coins: START_COINS,
  bikes: { [BIKE0]: { lv: {}, paint: BIKES[0].color } },
  bike: BIKE0,
  no: MY_NO,
  tracks: [TRACK0],
  best: {}, // track id -> best lap (s)
  name: '',
  race: { track: TRACK0, laps: 3, diff: 'easy', mode: 'race', tyre: 'medium' },
  season: null, // the championship under way: { round, diff, laps, pts: { id: points }, last: [ids] }
  stats: { races: 0, wins: 0, podiums: 0, titles: 0, falls: 0, coins: 0 },
  settings: { ...DEFAULT_SETTINGS },
  perf: {}, // what Auto graphics learned about this device: { level, dpr }
  v: SAVE_VERSION,
});

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d);

/** Settings from any older or hand-edited save: unknown values fall back to the defaults. */
function cleanSettings(s) {
  const out = { ...DEFAULT_SETTINGS };
  if (!isObj(s)) return out;
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    const v = s[k];
    if (
      typeof v === typeof DEFAULT_SETTINGS[k] &&
      (typeof v !== 'number' || isFinite(v)) &&
      (!CHOICES[k] || CHOICES[k].includes(v))
    )
      out[k] = v;
  }
  out.sound = Math.min(1, Math.max(0, out.sound));
  out.music = Math.min(1, Math.max(0, out.music));
  out.tiltSens = Math.min(3, Math.max(0.25, out.tiltSens));
  if (Math.abs(out.tiltCentre) > 90) out.tiltCentre = 0;
  return out;
}
function cleanSeason(s) {
  if (
    !isObj(s) ||
    !Number.isInteger(s.round) ||
    s.round < 0 ||
    s.round >= TRACKS.length ||
    !DIFFS[s.diff] ||
    !LAPS.includes(s.laps) ||
    !isObj(s.pts)
  )
    return null;
  const pts = {};
  for (const k of Object.keys(s.pts).slice(0, 20)) pts[k] = num(s.pts[k], 0);
  return {
    round: s.round,
    diff: s.diff,
    laps: s.laps,
    pts,
    last: Array.isArray(s.last) ? s.last.filter((x) => typeof x === 'string').slice(0, 20) : [],
  };
}

/** Rebuilds a save field by field: anything damaged or unknown falls back to its default. */
export function clean(j) {
  const d = fresh();
  if (!isObj(j)) j = {};
  d.coins = num(j.coins, START_COINS);
  if (isObj(j.bikes))
    for (const def of BIKES) {
      const o = j.bikes[def.id];
      if (!isObj(o)) continue;
      const lv = {};
      if (isObj(o.lv))
        for (const p of PARTS) {
          const n = o.lv[p.id];
          if (Number.isInteger(n) && n > 0) lv[p.id] = Math.min(MAX_LVL, n);
        }
      d.bikes[def.id] = {
        lv,
        paint: PAINTS.includes(o.paint) || o.paint === def.color ? o.paint : def.color,
      };
    }
  if (d.bikes[j.bike]) d.bike = j.bike;
  if (Number.isInteger(j.no) && j.no >= 1 && j.no <= 99) d.no = j.no;
  if (Array.isArray(j.tracks)) d.tracks = TRACKS.map((t) => t.id).filter((id) => j.tracks.includes(id));
  if (!d.tracks.includes(TRACK0)) d.tracks.unshift(TRACK0);
  if (isObj(j.best))
    for (const t of TRACKS)
      if (Number.isFinite(j.best[t.id]) && j.best[t.id] > 0) d.best[t.id] = j.best[t.id];
  if (typeof j.name === 'string') d.name = j.name.slice(0, 14);
  if (isObj(j.race)) {
    const r = j.race;
    if (TRACKS.some((t) => t.id === r.track)) d.race.track = r.track;
    if (LAPS.includes(r.laps)) d.race.laps = r.laps;
    if (DIFFS[r.diff]) d.race.diff = r.diff;
    if (['race', 'trial'].includes(r.mode)) d.race.mode = r.mode;
    if (TYRES.some((t) => t.id === r.tyre)) d.race.tyre = r.tyre;
  }
  d.season = cleanSeason(j.season);
  if (isObj(j.stats)) for (const k of Object.keys(d.stats)) d.stats[k] = num(j.stats[k], 0);
  if (isObj(j.perf)) d.perf = j.perf;
  d.settings = cleanSettings(j.settings);
  return d;
}
function load() {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return clean(null);
  }
}

export const save = load();
export const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
};
export const S = save.settings;

export const bikeDef = (id) => BIKES.find((j) => j.id === id) || BIKES[0];
export const owns = (id) => !!save.bikes[id];
export const levels = (id) => (save.bikes[id] && save.bikes[id].lv) || {};
export const paint = (id) => (save.bikes[id] && save.bikes[id].paint) || bikeDef(id).color;

export function buyBike(id) {
  const j = bikeDef(id);
  if (owns(id) || save.coins < j.cost) return false;
  save.coins -= j.cost;
  save.bikes[id] = { lv: {}, paint: j.color };
  save.bike = id;
  persist();
  return true;
}
export function buyUpgrade(id, part) {
  const idx = BIKES.findIndex((j) => j.id === id);
  if (!owns(id) || idx < 0) return false;
  const lv = save.bikes[id].lv;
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
  if (!owns(id) || !(PAINTS.includes(color) || color === bikeDef(id).color)) return;
  save.bikes[id].paint = color;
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
/** Your best lap of a circuit, as ridden: kept apart from the save, it is big. */
export function ghostOf(track) {
  try {
    const g = JSON.parse(localStorage.getItem(`knee-down-ghost-${track}`));
    if (
      Array.isArray(g) &&
      g.length > 30 &&
      g.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))
    )
      return g;
  } catch {}
  return null;
}
export function keepGhost(track, lap) {
  try {
    if (lap && lap.length > 30) localStorage.setItem(`knee-down-ghost-${track}`, JSON.stringify(lap));
  } catch {}
}
export function resetProgress() {
  const { settings, name, perf } = save; // (the same settings object, so `S` stays valid)
  Object.assign(save, fresh(), { settings, name, perf });
  for (const t of TRACKS)
    try {
      localStorage.removeItem(`knee-down-ghost-${t.id}`);
    } catch {}
  persist();
}
