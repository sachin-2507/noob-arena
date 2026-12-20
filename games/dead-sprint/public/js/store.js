// Local persistence for Dead Sprint under 'dead-sprint-save'.
const KEY = 'dead-sprint-save';

const defaults = () => ({
  name: 'Runner',
  settings: { sound: 0.7, sens: 1.0 },
  stats: { runs: 0, escapes: 0, kills: 0, infections: 0, bestScore: 0 },
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    const merged = {
      ...defaults(),
      ...parsed,
      settings: { ...defaults().settings, ...(parsed.settings || {}) },
      stats: { ...defaults().stats, ...(parsed.stats || {}) },
    };
    // Guard against legacy inflated saves from pre-fix round-end loops
    if (merged.stats.runs > 500 || merged.stats.kills > Math.max(500, merged.stats.runs * 150)) {
      merged.stats = defaults().stats;
      localStorage.setItem(KEY, JSON.stringify(merged));
    }
    return merged;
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
