// Local persistence for Chameleon Hide (stats, name, and settings).
import { BODY_TYPES, SIZES, cleanName, cleanRules } from './logic.js';

const KEY = 'chameleon-hide-save';

const defaults = () => ({
  name: '',
  settings: { sound: 0.75, sens: 1.0, invert: false, type: 'standard', size: 1 },
  rules: cleanRules(null),
  friends: { ...cleanRules(null), bots: 2 }, // the rules of an online room
  recent: [], // colours used last
  stats: { rounds: 0, wins: 0, catches: 0, escapes: 0, points: 0 },
});

/** A save with every field checked: anything missing, old or damaged becomes its default. */
export function clean(j) {
  const out = defaults();
  if (!j || typeof j !== 'object') return out;
  const range = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  if (typeof j.name === 'string') out.name = cleanName(j.name);
  const st = j.settings || {};
  out.settings.sound = range(st.sound, 0, 1, out.settings.sound);
  out.settings.sens = range(st.sens, 0.4, 2.2, out.settings.sens);
  out.settings.invert = st.invert === true;
  if (BODY_TYPES.some((b) => b.id === st.type)) out.settings.type = st.type;
  if (SIZES.some((b) => b.id === st.size)) out.settings.size = st.size;
  if (j.rules) out.rules = cleanRules(j.rules);
  if (j.friends) out.friends = cleanRules(j.friends);
  if (Array.isArray(j.recent)) out.recent = j.recent.filter((c) => /^#[0-9a-f]{6}$/.test(c)).slice(0, 12);
  const s = j.stats || {};
  for (const k of Object.keys(out.stats)) out.stats[k] = Math.floor(range(s[k], 0, 1e9, 0));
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

export function recordRound({ won, catches = 0, escaped = false, points = 0 }) {
  save.stats.rounds++;
  if (won) save.stats.wins++;
  save.stats.catches += catches;
  if (escaped) save.stats.escapes++;
  save.stats.points = Math.max(save.stats.points, Math.floor(points));
  persist();
}
