// Small pure helpers: room codes, names, time formatting, XP and hero levels. No Three.js, no DOM
// (the tests run this in Node).
import { HERO_IDS, PAR_TIME } from './data.js';

// No 0/O, 1/I/L: codes are read out loud and typed on phones.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A fresh 5-character room code. */
export const newCode = (rnd = Math.random) =>
  Array.from({ length: 5 }, () => LETTERS[Math.floor(rnd() * LETTERS.length)]).join('');

/** A room code typed by a person or read from ?room=: upper case, letters and digits, 4..8 long. */
export const cleanCode = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);

/** True if `s` (already cleaned) is a code the server accepts. */
export const validCode = (s) => /^[A-Z0-9]{4,8}$/.test(s);

/** A player name: letters, digits, space, _ . - only (same rule as the server), max 14. */
export const cleanName = (s) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14)
    .trim();

/** 83.4 → "1:23"; 3725 → "1:02:05"; with `tenths` 83.46 → "1:23.4". */
export function fmtTime(s, tenths = false) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const whole = tenths ? Math.floor(s * 10) / 10 : Math.floor(s);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const sec = whole % 60;
  const ss = tenths ? sec.toFixed(1).padStart(4, '0') : String(Math.floor(sec)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// ---- XP and levels ----

export const MAX_LEVEL = 30;

/** Total XP needed to reach `level` (level 1 = 0). Gentle quadratic: ~2 missions per early level. */
export const xpForLevel = (level) => {
  const n = Math.max(0, Math.min(MAX_LEVEL, Math.floor(level)) - 1);
  return 200 * n + 25 * n * n;
};

/** XP → { level, xp, into (XP into this level), need (XP this level takes), frac 0..1, max } */
export function levelFromXp(xp) {
  xp = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  const max = level >= MAX_LEVEL;
  const base = xpForLevel(level);
  const need = max ? 0 : xpForLevel(level + 1) - base;
  const into = xp - base;
  return { level, xp, into, need, frac: max ? 1 : into / need, max };
}

const MISSION_XP = { nightfall: 220, blackout: 260, lastline: 280, titanfall: 380 };

/**
 * XP one hero earns for a mission.
 * r = { missionId, won, stars, time, stats: {dmg, kills, downs, revives} }
 * Losing still pays for the fight you put up (a third of the base), so nobody leaves empty-handed.
 */
export function xpForMission(r = {}) {
  const base = MISSION_XP[r.missionId] ?? 220;
  const st = r.stats || {};
  const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  let xp = r.won ? base : Math.round(base / 3);
  xp += Math.min(150, Math.round(num(st.dmg) / 40)); // damage dealt
  xp += Math.min(120, num(st.kills) * 4);
  xp += Math.min(90, num(st.revives) * 30); // picking people up is the team play we want
  if (r.won) {
    const stars = Math.max(0, Math.min(3, Math.floor(num(r.stars))));
    xp += stars * 40;
    const par = PAR_TIME[r.missionId] || 300;
    if (num(r.time) > 0 && r.time < par) xp += Math.round(60 * (1 - r.time / par)); // speed bonus
  }
  return Math.max(10, Math.round(xp));
}

// Rank titles (original): shown next to the hero level.
const RANKS = [
  [1, 'Recruit'],
  [5, 'Operative'],
  [10, 'Vanguard'],
  [15, 'Sentinel'],
  [20, 'Paragon'],
  [25, 'Apex'],
  [30, 'Legend'],
];

/**
 * Small, steady bonuses for a hero's level. Co-op balance: a level 30 hero is ~20% stronger than a
 * level 1, never a different game. Multipliers the hero controller applies:
 * { level, rank, hp, dmg, cd (cooldown multiplier, < 1 is faster), ult (ult charge rate), trim: 0..3 }
 * `trim` is a cosmetic tier for the suit (extra accent strips) at levels 10/20/30.
 */
export function heroLevelPerks(level) {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)));
  const k = (l - 1) / (MAX_LEVEL - 1);
  let rank = RANKS[0][1];
  for (const [at, name] of RANKS) if (l >= at) rank = name;
  return {
    level: l,
    rank,
    hp: 1 + 0.15 * k,
    dmg: 1 + 0.12 * k,
    cd: 1 - 0.1 * k,
    ult: 1 + 0.15 * k,
    trim: l >= 30 ? 3 : l >= 20 ? 2 : l >= 10 ? 1 : 0,
  };
}

/** A valid hero id or the first hero. */
export const cleanHeroId = (id) => (HERO_IDS.includes(id) ? id : HERO_IDS[0]);

/** Round-trip milliseconds as a label: 42.3 → "42 ms". */
export const fmtPing = (ms) => (Number.isFinite(ms) && ms >= 0 ? `${Math.round(ms)} ms` : '–');
