// Local persistence for Dead Sprint under 'dead-sprint-save'.
import { cleanName } from './logic.js';

const KEY = 'dead-sprint-save';

const defaults = () => ({
  v: 1,
  name: 'Runner',
  settings: { sound: 0.7, sens: 1.0 },
  stats: { runs: 0, escapes: 0, kills: 0, infections: 0, bestScore: 0 },
});

/** A save with every field checked: anything missing, old or damaged becomes its default. */
export function clean(j) {
  const out = defaults();
  if (!j || typeof j !== 'object') return out;
  const range = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  if (typeof j.name === 'string') out.name = cleanName(j.name) || out.name;
  const st = j.settings || {};
  out.settings.sound = range(st.sound, 0, 1, out.settings.sound);
  out.settings.sens = range(st.sens, 0.4, 2.2, out.settings.sens);
  const s = j.stats || {};
  for (const k of Object.keys(out.stats)) out.stats[k] = Math.floor(range(s[k], 0, 1e9, 0));
  // saves from the first version counted one round hundreds of times over: those stats start again, once
  // (it was checked on every visit, so anyone past 500 honest runs lost theirs)
  if (!j.v && (out.stats.runs > 500 || out.stats.kills > Math.max(500, out.stats.runs * 150)))
    out.stats = defaults().stats;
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

export function recordRun({ escaped = false, kills = 0, infections = 0, points = 0 }) {
  save.stats.runs++;
  if (escaped) save.stats.escapes++;
  save.stats.kills += kills;
  save.stats.infections += infections;
  if (points > save.stats.bestScore) save.stats.bestScore = points;
  persist();
}
