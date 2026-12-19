// Local persistence for Chameleon Hide (stats, name, and settings).
const KEY = 'chameleon-hide-save';

const DEFAULTS = {
  name: '',
  settings: {
    sound: 0.75,
    sens: 1.0,
    quality: 'auto',
  },
  stats: {
    rounds: 0,
    wins: 0,
    catches: 0,
    escapes: 0,
    bestBlend: 0,
  },
};

function load() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  const data = raw && typeof raw === 'object' ? raw : {};
  return {
    name: typeof data.name === 'string' ? data.name.slice(0, 14) : DEFAULTS.name,
    settings: {
      sound: Number.isFinite(data.settings?.sound) ? data.settings.sound : DEFAULTS.settings.sound,
      sens: Number.isFinite(data.settings?.sens) ? data.settings.sens : DEFAULTS.settings.sens,
      quality: ['auto', 'low', 'high'].includes(data.settings?.quality)
        ? data.settings.quality
        : DEFAULTS.settings.quality,
    },
    stats: {
      rounds: Math.max(0, Math.floor(data.stats?.rounds || 0)),
      wins: Math.max(0, Math.floor(data.stats?.wins || 0)),
      catches: Math.max(0, Math.floor(data.stats?.catches || 0)),
      escapes: Math.max(0, Math.floor(data.stats?.escapes || 0)),
      bestBlend: Math.max(0, Math.min(100, Math.floor(data.stats?.bestBlend || 0))),
    },
  };
}

export const save = load();

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
}

export function recordRound({ won, catches = 0, escaped = false, maxBlend = 0 }) {
  save.stats.rounds++;
  if (won) save.stats.wins++;
  save.stats.catches += catches;
  if (escaped) save.stats.escapes++;
  if (maxBlend > save.stats.bestBlend) save.stats.bestBlend = Math.round(maxBlend);
  persist();
}
