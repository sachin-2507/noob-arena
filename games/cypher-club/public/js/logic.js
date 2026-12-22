// The rules, with nothing to draw: how a move is judged and scored, the hype, battles, what the regulars dance and
// when, and the checking of whatever arrives from other players.
import { MOVE, MOVES } from './moves.js';
import { SONGS, EPOCH, at, timeOf } from './songs.js';
import { unpack, pack } from './wardrobe.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const hash = (n) => {
  let h = (Math.floor(n) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const pickBy = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

/* ================================ on the beat ================================ */
export const PERFECT = 0.085; // seconds either side of the beat
export const GOOD = 0.17;
/** How a press at count (a fraction is between beats) was, and when the move starts. sec: one count. */
export function judge(count, sec) {
  const near = Math.round(count);
  const off = (count - near) * sec; // + is late
  const a = Math.abs(off);
  const grade = a <= PERFECT ? 'perfect' : a <= GOOD ? 'good' : 'off';
  // a hair late still starts on the beat just gone; anything else waits for the next
  const start = off >= 0 && off <= GOOD ? near : Math.ceil(count);
  return { grade, off, start };
}
const GRADE = { perfect: 1.5, good: 1.15, off: 0.7 };
const LIFT = { perfect: 10, good: 7, off: 2 };
export const FIRE_COUNTS = 32;

/** One dancer's night: points, the run of moves on the beat, and the hype. */
export class Score {
  constructor() {
    this.total = 0;
    this.combo = 0;
    this.best = 0;
    this.hype = 0;
    this.fireUntil = -1;
    this.last = []; // the moves done lately
    this.perfect = 0;
    this.moves = 0;
  }
  onFire(count) {
    return count < this.fireUntil;
  }
  /** A move begun. o: {circle, routine}. Gives {points, grade, stale, fire (it just caught)}. */
  move(id, grade, count, o = {}) {
    const m = MOVE[id];
    if (!m || !m.pts) return { points: 0, grade };
    const seen = this.last.filter((x) => x === id).length;
    const stale = o.routine ? 1 : seen === 0 ? 1 : seen === 1 ? 0.55 : 0.2;
    this.combo = grade === 'off' ? 0 : this.combo + 1;
    this.best = Math.max(this.best, this.combo);
    if (grade === 'perfect') this.perfect++;
    this.moves++;
    const fire = this.onFire(count);
    let p = m.pts * GRADE[grade] * stale * (1 + Math.min(this.combo, 20) * 0.03);
    if (o.circle) p *= 1.5;
    if (o.routine) p *= 1.25;
    if (fire) p *= 2;
    p = Math.round(p / 5) * 5;
    this.total += p;
    this.last.push(id);
    if (this.last.length > 4) this.last.shift();
    let caught = false;
    if (!fire) {
      this.hype = clamp(
        this.hype + LIFT[grade] * stale * (o.circle ? 1.4 : 1) * (m.pts >= 130 ? 1.35 : 1),
        0,
        100,
      );
      if (this.hype >= 100) {
        this.fireUntil = count + FIRE_COUNTS;
        caught = true;
      }
    }
    return { points: p, grade, stale: stale < 1, fire: caught };
  }
  /** Keeping a groove going: called every four counts of the same one; it pays less and less. */
  hold(id, bars) {
    const m = MOVE[id];
    if (!m || !m.pts || bars > 4) return 0;
    const p = Math.round((m.pts * 0.25) / bars / 5) * 5;
    this.total += p;
    this.hype = clamp(this.hype + 3 / bars, 0, 99);
    return p;
  }
  /** Somebody cheered. */
  cheer() {
    this.hype = clamp(this.hype + 2, 0, 99);
  }
  tick(count, was, dancing) {
    const d = Math.max(0, count - was);
    if (this.fireUntil > 0) {
      if (count < this.fireUntil)
        this.hype = Math.max(30, 100 * ((this.fireUntil - count) / FIRE_COUNTS) ** 0.6);
      else {
        this.fireUntil = -1;
        this.hype = 30;
      }
    } else this.hype = Math.max(0, this.hype - d * (dancing ? 0.35 : 1.1));
  }
}

/* ================================ your own routine ================================ */
export const ROUTINE = 4;
export const WORDS = [
  [
    'Desi',
    'Midnight',
    'Gully',
    'Golden',
    'Street',
    'Royal',
    'Neon',
    'Savage',
    'Bombay',
    'Delhi',
    'Cosmic',
    'Smooth',
  ],
  [
    'Thunder',
    'Cyclone',
    'Tiger',
    'Remix',
    'Express',
    'Swag',
    'Tadka',
    'Storm',
    'Cobra',
    'Combo',
    'Magic',
    'Dhamaka',
  ],
];
/** A routine made whole: {a, b: the two words of its name, q: [[move, mirrored]]}. */
export function cleanRoutine(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.q)) return null;
  const q = r.q
    .slice(0, ROUTINE)
    .filter((s) => Array.isArray(s) && MOVE[s[0]] && MOVE[s[0]].page >= 0 && !MOVE[s[0]].fire)
    .map((s) => [s[0], s[1] ? 1 : 0]);
  if (!q.length) return null;
  const w = (v, k) => (Number.isInteger(v) && v >= 0 && v < WORDS[k].length ? v : 0);
  return { a: w(r.a, 0), b: w(r.b, 1), q };
}
export const routineName = (r) => `${WORDS[0][r.a]} ${WORDS[1][r.b]}`;
/** When each part of it starts, in counts from the first: a groove is given one bar. */
export function routineParts(r) {
  let t = 0;
  const parts = r.q.map(([id, mirror]) => {
    const p = { id, mirror, at: t };
    t += Math.ceil(MOVE[id].n || 4);
    return p;
  });
  return { parts, n: t };
}

/* ================================ battles ================================ */
export const BATTLE = { lead: 4, turn: 16, rounds: 2 };
/** Where a battle is: begun at count s, a goes first. */
export function battleAt(s, count) {
  const t = count - s;
  if (t < BATTLE.lead) return { phase: 'ready', left: BATTLE.lead - t };
  const k = t - BATTLE.lead;
  const turns = BATTLE.rounds * 2;
  const i = Math.floor(k / BATTLE.turn);
  if (i >= turns) return { phase: 'over', since: k - turns * BATTLE.turn };
  return {
    phase: 'turn',
    turn: i,
    who: i % 2,
    round: Math.floor(i / 2),
    left: BATTLE.turn - (k % BATTLE.turn),
    into: k % BATTLE.turn,
  };
}
/** What a bot does in its turn: [{id, at, grade}], at in counts from the turn's start. level 0..1. */
export function botTurn(seed, level) {
  const out = [];
  let t = 0;
  let k = 0;
  const big = [
    'backflip',
    'sideflip',
    'corkscrew',
    'kipup',
    'babyfreeze',
    'airfreeze',
    'split',
    'frontflip',
    'spin',
  ];
  const small = ['toprock', 'running', 'shuffle', 'chest', 'wave', 'robot', 'bhangra', 'naagin', 'cabbage'];
  while (t < BATTLE.turn - 3) {
    const r = hash(seed * 61 + k * 7);
    const id = k % 2 ? pickBy(big, r) : pickBy(small, r);
    const g = hash(seed * 17 + k * 13);
    out.push({
      id,
      at: t,
      grade: g < 0.2 + level * 0.45 ? 'perfect' : g < 0.75 + level * 0.2 ? 'good' : 'off',
    });
    t += Math.ceil(MOVE[id].n || 3 - (level > 0.6 ? 1 : 0));
    k++;
  }
  return out;
}

/* ================================ the regulars ================================ */
/* All worked out from the count, so everybody in a room sees the same people doing the same things. */
const EASY = ['bounce', 'twostep', 'rock', 'wave', 'twostep', 'bounce'];
const MID = ['twostep', 'rock', 'cabbage', 'running', 'toprock', 'wave', 'shuffle', 'robot', 'chest'];
const HIGH = [
  'handsup',
  'running',
  'cabbage',
  'bhangra',
  'shuffle',
  'handsup',
  'chest',
  'toprock',
  'naagin',
  'clap',
];
const TRICKS = ['backflip', 'sideflip', 'windmill', 'headspin', 'corkscrew', 'kipup', 'airfreeze', 'babyfreeze', 'split', 'worm', 'sixstep', 'spin']; // prettier-ignore
export const powerAt = (count, epoch) => at(timeOf(count, epoch) + 1, epoch).section.power;

export const RING = 2.05; // the cypher circle
/** Homes on the dance floor for n people: round the circle, none in it, room left at the door side. */
export function homes(n) {
  const out = [];
  for (let k = 0; out.length < n && k < 400; k++) {
    const a = k * 2.39996 + 0.7;
    const r = 2.95 + 1.9 * hash(k * 5 + 1);
    const [x, z] = [Math.cos(a) * r * 1.05, Math.sin(a) * r - 0.1];
    if (Math.abs(x) > 4.35 || z < -4.15 || z > 4.0) continue;
    if (z > 1.9 && Math.abs(x) < 1.35) continue; // the way in
    if (out.some((h) => Math.hypot(h.x - x, h.z - z) < 1.02)) continue;
    out.push({ x, z });
  }
  return out;
}
/** What regular i is dancing at a count: {id, start, mirror}. */
export function groove(i, count, epoch) {
  const len = 8 + 8 * (i % 2);
  const k = Math.floor((count + i * 3) / len);
  const start = k * len - i * 3;
  const r = hash(k * 131 + i * 977);
  const p = powerAt(Math.max(start, count - (count % 4)), epoch);
  const list = p < 0.4 ? EASY : p < 0.8 ? MID : HIGH;
  return { id: pickBy(list, r), start, mirror: hash(k * 7 + i * 31) < 0.5 ? 1 : 0 };
}
export const SLOT = 24;
/** Whose turn it is in the circle: a regular steps in now and then. null, or {i, from, tricks: [{id, at}], out}. */
export function starOf(count, n) {
  const k = Math.floor(count / SLOT);
  if (hash(k * 271 + 5) > 0.72 || !n) return null;
  const i = Math.floor(hash(k * 97 + 11) * n);
  const from = k * SLOT;
  const tricks = [];
  let t = 4;
  let j = 0;
  while (t < 15) {
    let id = pickBy(TRICKS, hash(k * 53 + j * 19));
    if (tricks.some((q) => q.id === id)) id = TRICKS[(TRICKS.indexOf(id) + 5) % TRICKS.length];
    const n2 = Math.ceil(MOVE[id].n || 4);
    if (t + n2 > 19) break;
    tricks.push({ id, at: t });
    t += n2;
    j++;
  }
  return { i, from, tricks, out: t };
}

/* ================================ what other players send ================================ */
export const EMOTES = ['🔥', '👏', '🙌', '😂', '❤️', '💯', '🤝', '👑'];
/* Said to one person. hit: the count on which it leaves; told: what they read; one: one hand is enough; sweet: something
   to smile about. */
export const FLIRTS = [
  { id: 'kiss', name: 'Flying kiss', icon: '😘', hit: 1.8, told: 'blew you a kiss', one: true, sweet: true },
  { id: 'wink', name: 'Wink', icon: '😉', hit: 1.05, told: 'winked at you', one: true, sweet: true },
  { id: 'heart', name: 'Big heart', icon: '❤️', hit: 1.1, told: 'made you a heart', sweet: true },
  { id: 'shy', name: 'Go shy', icon: '🙈', hit: 0.9, told: 'is going all shy', sweet: true },
  {
    id: 'mayi',
    name: 'Dance with me?',
    icon: '💃',
    hit: 1,
    told: 'wants to dance with you',
    one: true,
    ask: true,
  },
  { id: 'nope', name: 'Not tonight', icon: '🙅', hit: 0.8, told: 'says not tonight', one: true, no: true },
];
/** What a regular answers to flirt k: a number in FLIRTS, or null for a smile. seed: the same on every screen. */
export function flirtBack(k, seed) {
  const f = FLIRTS[k];
  const r = hash(seed);
  if (!f || f.no) return null;
  if (f.ask) return r < 0.82 ? 'yes' : 5;
  return r < 0.28 ? 0 : r < 0.48 ? 2 : r < 0.7 ? 3 : r < 0.9 ? 1 : 5;
}
/* A dance for two: each part and for how long. The second dancer does everything the other way round, so that face to
   face they go the same way. */
const DUET = [['twostep', 8], ['spin', 4], ['bhangra', 8], ['cabbage', 4], ['spin', 4], ['bow', 3]]; // prettier-ignore
export const DUET_LEN = DUET.reduce((n, d) => n + d[1], 0);
export function duetParts(other) {
  let t = 0;
  return DUET.map(([id, n]) => {
    const p = { id, mirror: other ? 1 : 0, at: t };
    t += n;
    return p;
  });
}
const APART = 0.62;
/** Where two people stand for it: face to face in the circle when it is free, else half way between them. */
export function duetSpots(a, b, circle) {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const [ux, uz] = d > 0.05 ? [(b.x - a.x) / d, (b.z - a.z) / d] : [1, 0];
  const [x, z] = circle ? [0, 0.1] : [clamp((a.x + b.x) / 2, -5, 5), clamp((a.z + b.z) / 2, -4.6, 5.2)];
  const s = (k) => ({ x: x + ux * APART * k, z: z + uz * APART * k, r: Math.atan2(-ux * k, -uz * k) });
  return [s(-1), s(1)];
}
/** Where the other one stands, seen from the first. */
export const facingSpot = (s) => ({
  x: s.x + 2 * APART * Math.sin(s.r),
  z: s.z + 2 * APART * Math.cos(s.r),
  r: s.r + Math.PI,
});
export const cleanName = (s) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
const num = (v, lo, hi, d = 0) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
export const AREA = { x0: -9.8, x1: 9.8, z0: -6, z1: 7.8 };
/** Makes a message safe to use, or gives null. count: now. */
export function clean(m, count) {
  if (!m || typeof m !== 'object') return null;
  const spot = { x: num(m.x, AREA.x0, AREA.x1), z: num(m.z, AREA.z0, AREA.z1), r: num(m.r, -10, 10) };
  switch (m.t) {
    case 'hi':
      return {
        t: 'hi',
        n: cleanName(m.n) || 'Dancer',
        l: pack(unpack(m.l)),
        s: Math.floor(num(m.s, 0, 1e9)),
        b: !!m.b,
        ...spot,
      };
    case 'p':
      return { t: 'p', v: num(m.v, 0, 5), ...spot };
    case 'm': {
      if (m.i !== null && (typeof m.i !== 'string' || !Object.hasOwn(MOVE, m.i))) return null;
      const s = num(m.s, count - 400, count + 12, NaN);
      if (!Number.isFinite(s)) return null;
      return { t: 'm', i: m.i, s, k: m.k ? 1 : 0, f: m.f ? 1 : 0, ...spot };
    }
    case 'r': {
      const q = cleanRoutine(m.q);
      const s = num(m.s, count - 100, count + 12, NaN);
      return q && Number.isFinite(s) ? { t: 'r', q, s, ...spot } : null;
    }
    case 'e':
      return Number.isInteger(m.e) && EMOTES[m.e] ? { t: 'e', e: m.e } : null;
    case 'f': {
      const s = num(m.s, count - 60, count + 12, NaN);
      if (!Number.isInteger(m.k) || !FLIRTS[m.k] || !Number.isFinite(s)) return null;
      return { t: 'f', k: m.k, s, g: m.g ? 1 : 0, w: String(m.w ?? '').slice(0, 12), ...spot };
    }
    case 'd': {
      if (!['yes', 'no', 'go'].includes(m.k)) return null;
      return {
        t: 'd',
        k: m.k,
        s: num(m.s, count - 60, count + 24, 0),
        g: m.g ? 1 : 0,
        w: String(m.w ?? '').slice(0, 12),
        ...spot,
      };
    }
    case 's':
      return { t: 's', s: Math.floor(num(m.s, 0, 1e9)), f: m.f ? 1 : 0 };
    case 'b': {
      if (!['ask', 'yes', 'no', 'go', 'pts', 'quit'].includes(m.k)) return null;
      const s = num(m.s, count - 100, count + 24, 0);
      return {
        t: 'b',
        k: m.k,
        s,
        p: Math.floor(num(m.p, 0, 99999)),
        a: String(m.a ?? '').slice(0, 12),
        b: String(m.b ?? '').slice(0, 12),
      };
    }
    default:
      return null;
  }
}
/** An epoch from the server or a friend: a moment already past, not longer ago than a very long night; or the club's own. */
export const cleanEpoch = (e, now) =>
  Number.isFinite(e) && now - e > -5000 && now - e < 14 * 864e5 ? e : EPOCH;
export const PLAYABLE = MOVES.filter((m) => m.page >= 0);
export const songCount = SONGS.length;
