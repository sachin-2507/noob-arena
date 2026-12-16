// Network messages: builders for every message in SPEC.md, and encode/decode between those readable
// shapes and a compact wire form. net.js runs every message through encode() before sending and
// decode() on arrival, so game code only ever sees the SPEC shapes. decode() also cleans up anything
// that arrives (another player's browser is not trusted to send sane values). Pure: no DOM, no Three.js.
//
//   lobby   host → all   {t:'lobby', players:[{id, name, heroId, ready}], missionId, inMission, regroup?}
//           regroup: the host pressed Play again, so results screens go back to the room
//   pick    → host       {t:'pick', heroId}            ready → host {t:'ready', on}
//   start   host → all   {t:'start', missionId, seed, slots:[{id|null(bot), heroId, name, botId?}], time}
//   h       → all        {t:'h', s: heroSnapshot}      20 Hz, each client its own hero (host also its bots)
//   snap    host → all   {t:'snap', s: simSnapshot}    15 Hz
//   hit     → host       {t:'hit', ...hit}             hero events for the sim: 'hit','prop','barrier','zone'
//   ev      host → all   {t:'ev', e: [events]}         sim events everyone needs right away
//   fx      → all        {t:'fx', e: fxEvent}          cosmetic power fx
//   ally    → owner      {t:'ally', e}                 buffs/heals/revives for a hero someone else owns
//   end     host → all   {t:'end', won, stars, time, stats}
//   chat    → all        {t:'chat', text}              quick pings
//   req     → host       {t:'req', what: 'lobby'|'start'}   (extra) a late joiner asks for the state again
import { HERO_IDS, MISSIONS, MAX_PLAYERS } from './data.js';
import { cleanName } from './logic.js';

export const T = {
  LOBBY: 'lobby',
  PICK: 'pick',
  READY: 'ready',
  START: 'start',
  HERO: 'h',
  SNAP: 'snap',
  HIT: 'hit',
  EV: 'ev',
  FX: 'fx',
  ALLY: 'ally',
  END: 'end',
  CHAT: 'chat',
  REQ: 'req',
};

/** The quick pings the UI offers (chat accepts any short text, these are the defaults). */
export const CHAT_PINGS = ['Go!', 'Help!', 'Nice!', 'On me!', 'Regroup!', 'Thanks!'];

// ---- builders: the readable SPEC shapes ----

export const lobbyMsg = (players, missionId, inMission = false, regroup = false) => ({
  t: 'lobby',
  players: players.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId, ready: !!p.ready })),
  missionId,
  inMission: !!inMission,
  ...(regroup ? { regroup: true } : {}),
});
export const pickMsg = (heroId) => ({ t: 'pick', heroId });
export const readyMsg = (on) => ({ t: 'ready', on: !!on });
export const startMsg = ({ missionId, seed, slots, time }) => ({ t: 'start', missionId, seed, slots, time });
export const heroMsg = (s) => ({ t: 'h', s });
export const snapMsg = (s) => ({ t: 'snap', s });
export const hitMsg = (hit) => ({ t: 'hit', ...hit });
export const evMsg = (events) => ({ t: 'ev', e: events });
export const fxMsg = (e) => ({ t: 'fx', e });
export const allyMsg = (e) => ({ t: 'ally', e });
export const endMsg = ({ won, stars, time, stats }) => ({ t: 'end', won: !!won, stars, time, stats });
export const chatMsg = (text) => ({ t: 'chat', text });
export const reqMsg = (what = 'lobby') => ({ t: 'req', what });

// ---- value helpers ----

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clampN = (v, lo, hi, d = lo) => Math.min(hi, Math.max(lo, fin(v, d)));
const str = (v, max = 32) =>
  typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '';
const ID_RE = /^[\w-]{1,24}$/;
const cleanId = (v) => {
  const s = str(v, 24);
  return ID_RE.test(s) ? s : null;
};
const heroOk = (v) => (HERO_IDS.includes(v) ? v : null);
const missionOk = (v) => (MISSIONS.some((m) => m.id === v) ? v : MISSIONS[0].id);
const r = (v, k) => (Number.isInteger(v) ? v : Number.isFinite(v) ? Math.round(v * k) / k : 0);

/**
 * Round every number in a JSON-able value to 1/k (kills float noise like 0.30000000000000004 and
 * halves the size of snapshots), and drop anything not JSON-able. Depth/length capped so a hostile
 * message cannot make us chew forever.
 */
export function roundDeep(v, k = 1000, depth = 0) {
  if (typeof v === 'number') return r(v, k);
  if (typeof v === 'string') return v.length > 256 ? v.slice(0, 256) : v;
  if (typeof v === 'boolean' || v === null) return v;
  if (depth > 8) return null;
  if (Array.isArray(v)) {
    const n = Math.min(v.length, 8192);
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = roundDeep(v[i], k, depth + 1);
    return out;
  }
  if (typeof v === 'object') {
    const out = {};
    let n = 0;
    for (const key in v) {
      if (++n > 1024) break;
      if (key === '__proto__') continue;
      const x = v[key];
      if (x === undefined || typeof x === 'function') continue;
      out[key] = roundDeep(x, k, depth + 1);
    }
    return out;
  }
  return null;
}

// Event fields that hold a vector {x,y,z}: sent as [x, y, z] (half the bytes). Only these keys are
// converted, both ways, so a plain array of three numbers elsewhere is never mistaken for a vector.
export const VEC_KEYS = new Set([
  'pos',
  'to',
  'from',
  'vel',
  'knock',
  'dir',
  'at',
  'center',
  'normal',
  'point',
  'aim',
  'aimPoint',
  'target',
]);
// Event fields that hold a list of vectors.
export const VEC_LIST_KEYS = new Set(['points', 'pts', 'path', 'positions']);

const isVec = (v) =>
  isObj(v) && typeof v.x === 'number' && typeof v.y === 'number' && typeof v.z === 'number';
const isVecArr = (v) =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** An event (hit, fx, sim event...) → compact wire form: vectors as arrays, numbers to 0.01. */
export function packEvent(e, depth = 0) {
  if (!isObj(e)) return roundDeep(e, 100, depth);
  if (depth > 6) return null;
  const out = {};
  for (const key in e) {
    const v = e[key];
    if (v === undefined || typeof v === 'function') continue;
    if (VEC_KEYS.has(key) && isVec(v)) out[key] = [r(v.x, 100), r(v.y, 100), r(v.z, 100)];
    else if (VEC_LIST_KEYS.has(key) && Array.isArray(v) && v.every(isVec))
      out[key] = v.slice(0, 64).map((p) => [r(p.x, 100), r(p.y, 100), r(p.z, 100)]);
    else if (isObj(v)) out[key] = packEvent(v, depth + 1);
    else out[key] = roundDeep(v, 100, depth + 1);
  }
  return out;
}

/** Wire form → event, cleaned: vectors back to {x,y,z}, non-finite numbers to 0, sizes capped. */
export function unpackEvent(e, depth = 0) {
  if (!isObj(e) || depth > 6) return null;
  const out = {};
  let n = 0;
  for (const key in e) {
    if (++n > 48) break;
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const v = e[key];
    if (VEC_KEYS.has(key) && isVecArr(v)) out[key] = { x: v[0], y: v[1], z: v[2] };
    else if (VEC_LIST_KEYS.has(key) && Array.isArray(v) && v.every(isVecArr))
      out[key] = v.slice(0, 64).map((p) => ({ x: p[0], y: p[1], z: p[2] }));
    else if (isObj(v)) out[key] = unpackEvent(v, depth + 1);
    else if (Array.isArray(v))
      out[key] = v
        .slice(0, 64)
        .map((x) => (isObj(x) ? unpackEvent(x, depth + 1) : roundDeep(x, 1e4, depth + 1)));
    else out[key] = roundDeep(v, 1e4, depth + 1);
  }
  return out;
}

// Gameplay numbers in hero → host events are clamped: a bad client may ruin its own fun, not the room's.
function cleanHit(e) {
  if (!e || typeof e.type !== 'string') return null;
  if ('dmg' in e) e.dmg = clampN(e.dmg, 0, 5000);
  if ('stun' in e) e.stun = clampN(e.stun, 0, 10);
  if ('lift' in e) e.lift = clampN(e.lift, 0, 10);
  if ('dur' in e) e.dur = clampN(e.dur, 0, 30);
  if ('radius' in e) e.radius = clampN(e.radius, 0, 60);
  if ('hp' in e) e.hp = clampN(e.hp, 0, 100000);
  return e;
}

const cleanText = (s, max = 40) =>
  str(s, 200)
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

// ---- encode / decode ----

/** SPEC-shaped message → compact wire object (what net.js JSON-encodes). Unknown types pass through. */
export function encode(m) {
  if (!m || typeof m.t !== 'string') return null;
  switch (m.t) {
    case 'lobby':
      return {
        t: 'lobby',
        p: (m.players || []).map((p) => [p.id, p.name, p.heroId || 0, p.ready ? 1 : 0]),
        m: m.missionId,
        i: m.inMission ? 1 : 0,
        ...(m.regroup ? { g: 1 } : {}),
      };
    case 'pick':
      return { t: 'pick', h: m.heroId };
    case 'ready':
      return { t: 'ready', on: m.on ? 1 : 0 };
    case 'start':
      return {
        t: 'start',
        m: m.missionId,
        s: m.seed >>> 0,
        sl: (m.slots || []).map((s) => [s.id || 0, s.heroId, s.name || '', s.botId || 0]),
        tm: r(fin(m.time), 1000),
      };
    case 'h':
      return { t: 'h', s: roundDeep(m.s, 1000) };
    case 'snap':
      return { t: 'snap', s: roundDeep(m.s, 1000) };
    case 'hit': {
      const { t, ...hit } = m;
      return { t: 'hit', e: packEvent(hit) };
    }
    case 'ev':
      return { t: 'ev', e: (m.e || []).map((e) => packEvent(e)) };
    case 'fx':
    case 'ally':
      return { t: m.t, e: packEvent(m.e) };
    case 'end':
      return {
        t: 'end',
        w: m.won ? 1 : 0,
        st: m.stars | 0,
        tm: r(fin(m.time), 10),
        s: roundDeep(m.stats, 10),
      };
    case 'chat':
      return { t: 'chat', x: cleanText(m.text) };
    case 'req':
      return { t: 'req', w: m.what };
    default:
      return m;
  }
}

/** Wire object → SPEC-shaped, cleaned message, or null if it is malformed. */
export function decode(w) {
  if (!isObj(w) || typeof w.t !== 'string') return null;
  switch (w.t) {
    case 'lobby': {
      if (!Array.isArray(w.p)) return null;
      const players = [];
      for (const p of w.p.slice(0, MAX_PLAYERS)) {
        if (!Array.isArray(p)) continue;
        const id = cleanId(p[0]);
        if (!id) continue;
        players.push({ id, name: cleanName(p[1]) || 'Hero', heroId: heroOk(p[2]), ready: !!p[3] });
      }
      return {
        t: 'lobby',
        players,
        missionId: missionOk(w.m),
        inMission: !!w.i,
        ...(w.g ? { regroup: true } : {}),
      };
    }
    case 'pick': {
      const heroId = heroOk(w.h);
      return heroId ? { t: 'pick', heroId } : null;
    }
    case 'ready':
      return { t: 'ready', on: !!w.on };
    case 'start': {
      if (!Array.isArray(w.sl)) return null;
      const slots = [];
      for (const s of w.sl.slice(0, MAX_PLAYERS)) {
        if (!Array.isArray(s)) continue;
        const heroId = heroOk(s[1]);
        if (!heroId) continue;
        const slot = { id: s[0] ? cleanId(s[0]) : null, heroId, name: cleanName(s[2]) || 'Hero' };
        if (s[3]) slot.botId = cleanId(s[3]);
        slots.push(slot);
      }
      if (!slots.length) return null;
      return { t: 'start', missionId: missionOk(w.m), seed: fin(w.s) >>> 0, slots, time: fin(w.tm) };
    }
    case 'h':
      return Array.isArray(w.s) || isObj(w.s) ? { t: 'h', s: roundDeep(w.s, 1e4) } : null;
    case 'snap':
      return Array.isArray(w.s) || isObj(w.s) ? { t: 'snap', s: roundDeep(w.s, 1e4) } : null;
    case 'hit': {
      const e = cleanHit(unpackEvent(w.e));
      if (!e) return null;
      delete e.t;
      return { t: 'hit', ...e };
    }
    case 'ev': {
      if (!Array.isArray(w.e)) return null;
      const e = [];
      for (const x of w.e.slice(0, 128)) {
        const ev = unpackEvent(x);
        if (ev && typeof ev.type === 'string') e.push(ev);
      }
      return { t: 'ev', e };
    }
    case 'fx':
    case 'ally': {
      const e = unpackEvent(w.e);
      if (!e) return null;
      if (w.t === 'ally') {
        if ('amount' in e) e.amount = clampN(e.amount, 0, 5000);
        if ('secs' in e) e.secs = clampN(e.secs, 0, 30);
      }
      return { t: w.t, e };
    }
    case 'end':
      return {
        t: 'end',
        won: !!w.w,
        stars: clampN(Math.floor(fin(w.st)), 0, 3),
        time: clampN(w.tm, 0, 1e6),
        stats: roundDeep(w.s, 1e4) ?? null,
      };
    case 'chat': {
      const text = cleanText(w.x);
      return text ? { t: 'chat', text } : null;
    }
    case 'req':
      return { t: 'req', what: w.w === 'start' ? 'start' : 'lobby' };
    default:
      return w;
  }
}

/** Message → JSON string for the socket (with an optional `to` player id first, for the relay). */
export function pack(m, to) {
  const w = encode(m);
  if (!w) return null;
  return JSON.stringify(to ? { to, ...w } : w);
}

/** JSON string from the socket → message, or null. */
export function unpack(s) {
  try {
    const w = JSON.parse(s);
    if (isObj(w)) delete w.to;
    return decode(w);
  } catch {
    return null;
  }
}

/** Bytes a message takes on the wire (for budgets and tests). */
export const wireSize = (m) => (pack(m) || '').length;
