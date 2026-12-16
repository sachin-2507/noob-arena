// Safe localStorage persistence for Rail Rush coins, unlocks, upgrades and missions.
import { MAX_UPGRADE_LVL, RUNNERS, BOARDS, MISSION_TEMPLATES } from './data.js';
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

    // Missions are rebuilt from the game's own templates (only the progress comes from the save), so
    // a damaged or old save can't show odd goals or rewards; missing ones are filled with new goals.
    const missions = [];
    for (const m of Array.isArray(raw.missions) ? raw.missions : []) {
      if (missions.length >= 3 || !m || typeof m.id !== 'string') continue;
      const tpl = MISSION_TEMPLATES.find((t) => t.event === m.event);
      const tier = Number(m.id.split('-').pop());
      if (!tpl || !Number.isInteger(tier) || !(tier >= 0 && tier < tpl.targets.length)) continue;
      if (missions.some((x) => x.event === tpl.event)) continue;
      const target = tpl.targets[tier];
      const progress = Math.min(target, cleanNum(m.progress, 0));
      if (progress >= target) continue; // finished: it gets replaced below
      missions.push({
        id: `${tpl.event}-${tier}`,
        event: tpl.event,
        label: tpl.label(target),
        target,
        progress,
        reward: tpl.reward + tier * 60,
        done: false,
      });
    }
    missions.push(
      ...createMissions(
        Math.random,
        3 - missions.length,
        missions.map((m) => m.event),
      ),
    );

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
