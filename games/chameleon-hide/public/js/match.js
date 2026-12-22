// The course of a round, kept by the host and sent to everyone as one plain object. Pure, so Node tests can play it.
//
// phase: lobby → select → load → hide → search → answer → lobby
//        Reverse Chicken Race: hide → (show → search) for each disguise → answer
//        Team Battle: both halves run load → hide → search → answer
// role[id]: 'hider' (hidden), 'hunter' or 'out'. In Double and Chicken everyone's body stays where it hid (statues).
import {
  CHICKEN_LOOK,
  FIND_POINTS,
  SELECT_TIME,
  cleanRules,
  outcome,
  pickHunters,
  pickMap,
  shellsAfter,
  shuffle,
  splitTeams,
} from './logic.js';

export const LOAD_TIME = 5;
const solo = (m) => m === 'double' || m === 'chicken'; // everyone for themself

export function newMatch(rules) {
  return {
    phase: 'lobby',
    left: 0,
    rules: cleanRules(rules),
    round: 0,
    map: '',
    seed: 1,
    role: {},
    team: {},
    half: 0,
    order: [],
    turn: 0,
    target: '',
    found: {}, // who was found, and by whom
    points: {}, // Missed-Spot points
    finds: {},
    shells: {},
    likes: {},
    liked: {},
    votes: [],
    winner: null, // 'hunters', 'chameleons', 'draw' or a list of ids
    why: '',
  };
}

const idsWith = (s, role) => Object.keys(s.role).filter((id) => s.role[id] === role);
export const hidersOf = (s) => idsWith(s, 'hider');
export const huntersOf = (s) => idsWith(s, 'hunter');
export const isSolo = (s) => solo(s.rules.mode);
/** Bodies that can still be found now. */
export function hiddenBodies(s) {
  if (s.rules.mode === 'double') return Object.keys(s.role).filter((id) => !s.found[id]);
  if (s.rules.mode === 'chicken') return s.target && !s.found[s.target] ? [s.target] : [];
  return hidersOf(s);
}

export function begin(s, ids) {
  if (s.phase !== 'lobby' || ids.length < 2) return false;
  s.phase = 'select';
  s.left = solo(s.rules.mode) || s.rules.mode === 'team' ? 5 : SELECT_TIME;
  s.role = {};
  s.votes = [];
  return true;
}

function load(s, rnd) {
  s.phase = 'load';
  s.left = LOAD_TIME;
  s.map = pickMap(s.rules.map, s.map, rnd);
  s.seed = 1 + Math.floor(rnd() * 99999);
  s.found = {};
  s.votes = [];
  s.shells = {};
  s.winner = null;
  s.why = '';
}

/** Moves on when the time of a phase is over. on = ids standing on the hunter circle. */
export function advance(s, ids, on = [], rnd = Math.random) {
  const { mode } = s.rules;
  if (s.phase === 'select') {
    s.round++;
    s.points = {};
    s.finds = {};
    s.likes = {};
    s.liked = {};
    s.team = {};
    s.half = 0;
    s.turn = 0;
    s.target = '';
    s.order = [];
    s.role = Object.fromEntries(ids.map((id) => [id, 'hider']));
    if (mode === 'team') {
      const [a, b] = splitTeams(ids, rnd);
      a.forEach((id) => (s.team[id] = 0));
      b.forEach((id) => {
        s.team[id] = 1;
        s.role[id] = 'hunter';
      });
    } else if (!solo(mode))
      for (const id of pickHunters(ids, on, s.rules.hunters, rnd)) s.role[id] = 'hunter';
    load(s, rnd);
    if (mode === 'chicken') s.order = shuffle(ids, rnd);
    return;
  }
  if (s.phase === 'load') {
    s.phase = 'hide';
    s.left = s.rules.hide;
    s.votes = [];
    return;
  }
  if (s.phase === 'hide') {
    s.votes = [];
    if (mode === 'chicken') return nextTurn(s, -1);
    if (mode === 'double') for (const id of Object.keys(s.role)) s.role[id] = 'hunter';
    startSearch(s);
    return;
  }
  if (s.phase === 'show') return startSearch(s);
  if (s.phase === 'search') return finish(s);
  if (s.phase === 'answer') {
    if (mode === 'team' && s.half === 0) {
      s.half = 1;
      for (const id of Object.keys(s.role)) s.role[id] = s.team[id] === 1 ? 'hider' : 'hunter';
      load(s, rnd);
      return;
    }
    s.phase = 'lobby';
    s.left = 0;
    s.role = {};
    s.votes = [];
    s.target = '';
  }
}

function startSearch(s) {
  s.phase = 'search';
  s.left = s.rules.search;
  if (s.rules.ammo) for (const id of huntersOf(s)) s.shells[id] = s.rules.ammo;
}

/** Reverse Chicken Race: the next disguise goes on show. */
function nextTurn(s, from) {
  for (let i = from + 1; i < s.order.length; i++) {
    const id = s.order[i];
    if (!s.role[id]) continue; // left the room
    s.turn = i;
    s.target = id;
    for (const o of Object.keys(s.role)) s.role[o] = o === id ? 'hider' : 'hunter';
    s.phase = 'show';
    s.left = CHICKEN_LOOK;
    return;
  }
  s.target = '';
  answer(s);
}

/** Someone was shot. Returns what happened: null, 'out', 'infected' or 'found'. */
export function caught(s, by, id) {
  if (s.phase !== 'search' || s.role[by] !== 'hunter' || by === id || !hiddenBodies(s).includes(id))
    return null;
  const { mode } = s.rules;
  s.found[id] = by;
  s.finds[by] = (s.finds[by] || 0) + 1;
  if (solo(mode)) {
    if (mode === 'chicken') s.points[by] = (s.points[by] || 0) + FIND_POINTS;
    return 'found';
  }
  if (mode === 'infection') {
    s.role[id] = 'hunter';
    if (s.rules.ammo) s.shells[id] = s.rules.ammo;
    return 'infected';
  }
  s.role[id] = 'out';
  return 'out';
}

/** A shot was fired: shells go down (or up). */
export function fired(s, by, { hit = false, fleeing = false } = {}) {
  if (!s.rules.ammo) return;
  s.shells[by] = shellsAfter({ shells: s.shells[by] ?? s.rules.ammo, limit: s.rules.ammo, hit, fleeing });
}

/** Is the search over? Ends it and returns true. */
export function settle(s) {
  if (s.phase !== 'search') return false;
  const hunters = huntersOf(s);
  const o = outcome({
    mode: s.rules.mode,
    hiders: hiddenBodies(s).length,
    hunters: hunters.length,
    timeLeft: s.left,
    limit: s.rules.ammo,
    shells: s.rules.ammo ? hunters.map((id) => s.shells[id] ?? s.rules.ammo) : [],
  });
  if (!o.over && isSolo(s) && s.rules.ammo && hunters.length && hunters.every((id) => s.shells[id] <= 0)) {
    s.why = 'ammo';
    finish(s);
    return true;
  }
  if (!o.over) return false;
  s.why = o.why || '';
  finish(s, o.winner);
  return true;
}

function finish(s, winner = null) {
  if (s.rules.mode === 'chicken') return nextTurn(s, s.turn);
  s.winner = winner;
  answer(s);
}

function answer(s) {
  const { mode } = s.rules;
  s.phase = 'answer';
  s.left = s.rules.answer;
  s.votes = [];
  const ids = Object.keys(s.role);
  if (mode === 'double' || mode === 'chicken') {
    const score = (id) => (mode === 'double' ? s.finds[id] || 0 : Math.floor(s.points[id] || 0));
    const best = Math.max(0, ...ids.map(score));
    s.winner = best > 0 ? ids.filter((id) => score(id) === best) : 'draw';
  } else if (mode === 'team') {
    const [a, b] = teamPoints(s);
    s.winner = s.half === 0 ? null : a === b ? 'draw' : ids.filter((id) => s.team[id] === (a > b ? 0 : 1));
  } else s.winner ||= hidersOf(s).length ? 'chameleons' : 'hunters';
}

export const teamPoints = (s) =>
  [0, 1].map((t) =>
    Math.floor(
      Object.keys(s.team)
        .filter((id) => s.team[id] === t)
        .reduce((sum, id) => sum + (s.points[id] || 0), 0),
    ),
  );

/** "Enough already!": everyone has to agree. Returns true when the phase was cut short. */
export function vote(s, id, everyone) {
  if ((s.phase !== 'hide' && s.phase !== 'answer') || s.votes.includes(id)) return false;
  s.votes.push(id);
  if (!everyone.every((o) => s.votes.includes(o))) return false;
  s.left = Math.min(s.left, s.phase === 'hide' ? 3 : 0);
  return true;
}

export function like(s, from, to) {
  if (s.phase !== 'answer' || s.liked[from] || from === to || !s.role[to]) return false;
  s.liked[from] = to;
  s.likes[to] = (s.likes[to] || 0) + 1;
  return true;
}

export function gone(s, id) {
  delete s.role[id];
  delete s.team[id];
  s.votes = s.votes.filter((v) => v !== id);
  if (s.phase === 'show' && s.target === id) nextTurn(s, s.turn);
}

/** A state from another player with every field checked. */
export function readMatch(j) {
  if (!j || typeof j !== 'object') return null;
  const s = newMatch(j.rules);
  if (!['lobby', 'select', 'load', 'hide', 'show', 'search', 'answer'].includes(j.phase)) return null;
  s.phase = j.phase;
  for (const k of ['left', 'round', 'seed', 'half', 'turn']) if (Number.isFinite(j[k])) s[k] = j[k];
  for (const k of ['map', 'target', 'why']) if (typeof j[k] === 'string') s[k] = j[k];
  for (const k of ['role', 'team', 'found', 'points', 'finds', 'shells', 'likes', 'liked'])
    if (j[k] && typeof j[k] === 'object' && !Array.isArray(j[k])) s[k] = { ...j[k] };
  for (const k of ['order', 'votes'])
    if (Array.isArray(j[k])) s[k] = j[k].filter((v) => typeof v === 'string');
  if (typeof j.winner === 'string' || Array.isArray(j.winner)) s.winner = j.winner;
  return s;
}
