// What this browser remembers: your dancer, your routines, settings and records. Every field is checked on the way in.
import { cleanName, cleanRoutine } from './logic.js';
import { DEFAULT, pack, unpack } from './wardrobe.js';

const KEY = 'cypher-club-save';
export const SLOTS = 4;
const defaults = () => ({
  name: '',
  look: pack(DEFAULT),
  dressed: false, // has been to the mirror
  settings: {
    music: 0.8,
    fx: 0.8,
    sens: 1,
    invert: false,
    soft: false,
    quality: 'auto',
    guide: true,
    flirt: true,
  },
  routines: [
    { a: 0, b: 0, q: [['toprock', 0], ['sideflip', 0], ['spin', 0], ['stance', 0]] },
    null,
    null,
    null,
  ], // prettier-ignore
  stats: { best: 0, combo: 0, nights: 0, battles: 0, wins: 0, moves: 0, perfect: 0, drinks: 0, flips: 0 },
  seen: false, // knows the basics
});
export function clean(j) {
  const out = defaults();
  if (!j || typeof j !== 'object') return out;
  const range = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  out.name = cleanName(j.name);
  if (typeof j.look === 'string') out.look = pack(unpack(j.look));
  out.dressed = j.dressed === true;
  out.seen = j.seen === true;
  const s = j.settings && typeof j.settings === 'object' ? j.settings : {};
  const o = out.settings;
  o.music = range(s.music, 0, 1, o.music);
  o.fx = range(s.fx, 0, 1, o.fx);
  o.sens = range(s.sens, 0.3, 2.5, o.sens);
  o.invert = s.invert === true;
  o.soft = s.soft === true;
  o.guide = s.guide !== false;
  o.flirt = s.flirt !== false;
  if (['auto', 'high', 'low'].includes(s.quality)) o.quality = s.quality;
  if (Array.isArray(j.routines))
    for (let i = 0; i < SLOTS; i++) out.routines[i] = cleanRoutine(j.routines[i]);
  const t = j.stats && typeof j.stats === 'object' ? j.stats : {};
  for (const k of Object.keys(out.stats)) out.stats[k] = Math.floor(range(t[k], 0, 1e9, 0));
  return out;
}
function load() {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
}
export const save = load();
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
}
