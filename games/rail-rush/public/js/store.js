// Safe localStorage persistence for Rail Rush coins, unlocks, upgrades and missions.
import { MAX_UPGRADE_LVL, RUNNERS, BOARDS } from './data.js';
import { clamp, createMissions } from './rules.js';

const KEY = 'rail-rush-save-v1';

function defaults() {
  return {
    bestScore: 0,
    bestDist: 0,
    coins: 0,
    runner: 'kai',
    ownedRunners: ['kai'],
    board: 'classic',
    ownedBoards: ['classic'],
    upgrades: { magnet: 1, jetpack: 1, sneakers: 1, mult: 1 },
    multBonus: 1,
    missions: createMissions(),
    sound: true,
  };
}

function cleanNum(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function loadSave() {
  const def = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return def;

    const runnerIds = new Set(RUNNERS.map((r) => r.id));
    const boardIds = new Set(BOARDS.map((b) => b.id));

    const ownedRunners = Array.isArray(raw.ownedRunners)
      ? raw.ownedRunners.filter((id) => runnerIds.has(id))
      : [];
    if (!ownedRunners.includes('kai')) ownedRunners.unshift('kai');

    const ownedBoards = Array.isArray(raw.ownedBoards)
      ? raw.ownedBoards.filter((id) => boardIds.has(id))
      : [];
    if (!ownedBoards.includes('classic')) ownedBoards.unshift('classic');

    const runner = ownedRunners.includes(raw.runner) ? raw.runner : 'kai';
    const board = ownedBoards.includes(raw.board) ? raw.board : 'classic';

    const upgrades = { ...def.upgrades };
    if (raw.upgrades && typeof raw.upgrades === 'object') {
      for (const k of Object.keys(upgrades)) {
        const lvl = Number(raw.upgrades[k]);
        upgrades[k] = Number.isFinite(lvl) ? clamp(Math.round(lvl), 1, MAX_UPGRADE_LVL) : 1;
      }
    }

    const validMissions = Array.isArray(raw.missions)
      ? raw.missions.filter(
          (m) =>
            m && typeof m.label === 'string' && typeof m.target === 'number' && typeof m.event === 'string',
        )
      : [];
    const missions =
      validMissions.length >= 3
        ? validMissions.slice(0, 3)
        : validMissions.concat(createMissions(Math.random, 3 - validMissions.length));

    return {
      bestScore: cleanNum(raw.bestScore, 0),
      bestDist: cleanNum(raw.bestDist, 0),
      coins: cleanNum(raw.coins, 0),
      runner,
      ownedRunners,
      board,
      ownedBoards,
      upgrades,
      multBonus: typeof raw.multBonus === 'number' && raw.multBonus >= 1 ? raw.multBonus : 1,
      missions,
      sound: typeof raw.sound === 'boolean' ? raw.sound : true,
    };
  } catch {
    return def;
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // ignore private-mode quota failures
  }
}
