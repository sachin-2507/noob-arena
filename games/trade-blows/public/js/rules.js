// Who fights and with what: eight craftspeople, every move they have, how hard it hits and where it throws. No graphics
// in here: the room's server, the bots and the tests read it too.

/* A move, in sixtieths of a second:
   s: before it hits, a: how long it hits, r: until you can do something else. at: [x ahead, y up, radius][], where it
   hits. dmg: how much it hurts. kb: [always, more per 100 hurt], how hard it throws. dir: which way, in degrees (0 ahead,
   90 up, minus down). go: [ahead, up], a push of your own. anim: how it looks (actor.js). wait: can be held to
   charge. shot: something flies off. pull: draws them in instead. */
const m = (anim, s, a, r, at, dmg, kb, dir, o = {}) => ({ anim, s, a, r, at, dmg, kb, dir, ...o });

/* The small moves are much alike for everybody; k is how long the tool reaches, w how heavy it is. */
const small = (k, w) => {
  const S = (n) => Math.round(n * (0.82 + 0.18 * w));
  const D = (n) => Math.round(n * (0.72 + 0.28 * w) * 10) / 10;
  return {
    j1: m('jabA', S(4), 3, S(9), [[0.75 + 0.35 * k, 1.05, 0.52]], D(5), [2.4, 0.6], 30, { next: 'j2' }),
    j2: m('jabB', S(4), 3, S(10), [[0.8 + 0.38 * k, 1.1, 0.55]], D(5), [2.6, 0.6], 40, { next: 'j3' }),
    j3: m('over', S(6), 4, S(16), [[0.9 + 0.45 * k, 1.05, 0.68]], D(8), [6, 6.4], 42, { go: [3, 0] }),
    ls: m('thrust', S(7), 4, S(15), [[0.9 + 0.5 * k, 0.95, 0.56], [0.5 + 0.2 * k, 0.95, 0.5]], D(9), [6, 6], 34, { go: [9, 0] }),
    ld: m('sweep', S(6), 4, S(14), [[0.7 + 0.45 * k, 0.28, 0.5]], D(7), [7.2, 3.6], 78),
    an: m('spin', S(5), 7, S(12), [[0.55 + 0.25 * k, 0.9, 0.68], [-0.55 - 0.2 * k, 0.9, 0.62]], D(8), [5.6, 5.6], 50),
    as: m('over', S(6), 5, S(13), [[0.75 + 0.45 * k, 0.95, 0.68]], D(9), [6, 7], 38),
    ad: m('down', S(7), 5, S(16), [[0.35, -0.1 - 0.2 * k, 0.6]], D(9), [5.4, 5], -62),
  }; // prettier-ignore
};
const F = (id, name, trade, tool, line, o, moves) => ({ id, name, trade, tool, line, ...o, m: { ...small(o.reach, o.heft), ...moves } }); // prettier-ignore

/* run, jump: times the usual; mass: 100 is the middle, heavier flies less far. */
export const FIGHTERS = [
  F('brann', 'Brann Ironmere', 'Blacksmith', 'hammer', 'Hits things for a living. Sees no reason to stop now.',
    { run: 0.88, jump: 0.95, mass: 116, reach: 0.95, heft: 1.45, tint: '#e0602f' }, {
      hn: m('slam', 17, 5, 25, [[1, 0.5, 1.05]], 19, [9, 13.5], 66, { wait: 1, fx: 'fire' }),
      hs: m('over', 18, 5, 24, [[1.5, 0.95, 0.95], [0.8, 1.2, 0.7]], 21, [9.6, 14.5], 34, { wait: 1, go: [6, 0], fx: 'fire' }),
      hd: m('slam', 14, 4, 26, [[0.9, 0.3, 0.7]], 15, [9, 9], 80, { wait: 1, shot: 'spark', fx: 'fire' }),
      up: m('rise', 6, 12, 18, [[0.5, 1.5, 0.85]], 11, [7, 7], 74, { go: [3, 17.5], fx: 'fire' }),
      gp: m('plunge', 13, 26, 18, [[0.25, -0.1, 0.78]], 16, [8, 10], -70, { go: [1, -27], dive: 1, fx: 'fire' }),
    }),
  F('odile', 'Odile Crumb', 'Cook', 'pan', 'The soup is late, and somebody is going to pay for it.',
    { run: 0.98, jump: 1, mass: 104, reach: 0.6, heft: 1.05, tint: '#e9b04a' }, {
      hn: m('toss', 13, 3, 22, [[0.7, 1.1, 0.5]], 7, [5, 4], 60, { wait: 1, shot: 'pancake' }),
      hs: m('over', 14, 5, 22, [[1.25, 1, 0.82], [0.6, 1.1, 0.6]], 18, [9, 13.4], 30, { wait: 1, go: [9, 0] }),
      hd: m('sweep', 12, 7, 22, [[1, 0.45, 0.78], [-0.9, 0.45, 0.78]], 15, [10, 9.6], 84, { wait: 1, fx: 'flour' }),
      up: m('rise', 5, 13, 17, [[0.35, 1.7, 0.8]], 10, [6.6, 6.6], 82, { go: [2, 17.5], fx: 'steam' }),
      gp: m('plunge', 12, 26, 17, [[0.15, -0.1, 0.74]], 14, [7.6, 9.6], -76, { go: [0, -26], dive: 1 }),
    }),
  F('tove', 'Tove Marsh', 'Fisher', 'harpoon', 'Patient. Until something bites.',
    { run: 1.02, jump: 1, mass: 98, reach: 1.45, heft: 1, tint: '#4fa3b8' }, {
      hn: m('toss', 12, 3, 24, [[0.8, 1, 0.45]], 6, [5, 3], 40, { wait: 1, shot: 'hook' }),
      hs: m('thrust', 15, 5, 22, [[2.25, 1, 0.6], [1.35, 1, 0.55]], 17, [9, 13], 28, { wait: 1, go: [10, 0], fx: 'splash' }),
      hd: m('sweep', 13, 8, 22, [[1.5, 0.35, 0.68], [-1.3, 0.35, 0.68]], 14, [9.6, 9], 76, { wait: 1, fx: 'splash' }),
      up: m('rise', 6, 13, 17, [[0.45, 1.9, 0.72]], 10, [6.6, 6.8], 78, { go: [3.5, 17.6], fx: 'splash' }),
      gp: m('plunge', 12, 26, 17, [[0.1, -0.5, 0.6]], 15, [8, 9.6], -84, { go: [2, -27], dive: 1, fx: 'splash' }),
    }),
  F('basil', 'Basil Thorne', 'Gardener', 'rake', 'Talks to the roses. The roses talk back.',
    { run: 0.96, jump: 1.02, mass: 106, reach: 1.25, heft: 1.1, tint: '#6fa34f' }, {
      hn: m('slam', 14, 5, 24, [[0.9, 0.6, 0.72]], 12, [8, 8], 80, { wait: 1, shot: 'thorn', fx: 'leaf' }),
      hs: m('over', 16, 5, 23, [[1.7, 0.9, 0.84], [0.95, 1.1, 0.6]], 18, [9, 13.6], 36, { wait: 1, go: [7, 0], fx: 'leaf' }),
      hd: m('sweep', 13, 5, 23, [[1.4, 0.3, 0.72]], 15, [9.4, 10], 100, { wait: 1, fx: 'leaf' }),
      up: m('rise', 6, 13, 18, [[0.4, 1.7, 0.8]], 10, [6.6, 6.6], 86, { go: [2.6, 17.8], fx: 'leaf' }),
      gp: m('plunge', 13, 26, 18, [[0.15, -0.3, 0.7]], 15, [8, 9.6], -78, { go: [0, -26], dive: 1, fx: 'leaf' }),
    }),
  F('wick', 'Wick Halloway', 'Lamplighter', 'lamp', 'Up before the moon, home after the sun.',
    { run: 1.04, jump: 1.08, mass: 92, reach: 1.4, heft: 0.92, tint: '#f2b45a' }, {
      hn: m('toss', 13, 3, 22, [[0.8, 1.3, 0.45]], 6, [5, 4], 50, { wait: 1, shot: 'flame', fx: 'fire' }),
      hs: m('thrust', 14, 6, 22, [[2.1, 1.1, 0.66], [1.2, 1.05, 0.5]], 16, [8.6, 12.8], 40, { wait: 1, go: [8, 0], fx: 'fire' }),
      hd: m('spin', 13, 9, 22, [[1.2, 0.9, 0.85], [-1.2, 0.9, 0.85]], 14, [9, 9.4], 62, { wait: 1, fx: 'fire' }),
      up: m('rise', 5, 14, 17, [[0.3, 1.9, 0.76]], 10, [6.4, 6.6], 80, { go: [3, 18.4], fx: 'fire' }),
      gp: m('plunge', 12, 26, 17, [[0.1, -0.4, 0.66]], 13, [7.6, 9.2], -80, { go: [1, -26], dive: 1, fx: 'fire' }),
    }),
  F('pip', 'Pip Larkin', 'Courier', 'satchel', 'Never lost a parcel. Threw a few.',
    { run: 1.16, jump: 1.08, mass: 86, reach: 0.55, heft: 0.8, tint: '#d9583f' }, {
      hn: m('toss', 9, 3, 20, [[0.7, 1.1, 0.45]], 6, [5, 4], 45, { wait: 1, shot: 'parcel' }),
      hs: m('over', 11, 6, 20, [[1.15, 0.95, 0.76], [0.4, 0.95, 0.6]], 15, [8.6, 12.4], 32, { wait: 1, go: [14, 0] }),
      hd: m('slam', 11, 4, 21, [[0.8, 0.35, 0.78]], 14, [9, 9.6], 74, { wait: 1 }),
      up: m('rise', 5, 13, 15, [[0.3, 1.5, 0.76]], 9, [6.2, 6.4], 76, { go: [5, 18.2] }),
      gp: m('plunge', 10, 26, 15, [[0.1, -0.1, 0.7]], 13, [7.4, 9], -72, { go: [3, -27], dive: 1 }),
    }),
  F('greta', 'Greta Holt', 'Carpenter', 'mallet', 'Measures twice, swings once.',
    { run: 0.93, jump: 0.98, mass: 111, reach: 1.05, heft: 1.3, tint: '#c98a4b' }, {
      hn: m('slam', 16, 5, 24, [[0.95, 0.55, 1]], 18, [9, 13], 74, { wait: 1, fx: 'chips' }),
      hs: m('over', 17, 5, 24, [[1.45, 0.95, 0.92], [0.7, 1.2, 0.66]], 20, [9.4, 14.2], 38, { wait: 1, go: [7, 0], fx: 'chips' }),
      hd: m('toss', 13, 4, 23, [[0.9, 0.4, 0.6]], 9, [6, 5], 60, { wait: 1, shot: 'saw' }),
      up: m('rise', 6, 12, 18, [[0.4, 1.6, 0.84]], 11, [7, 7], 78, { go: [2.6, 17.6], fx: 'chips' }),
      gp: m('plunge', 13, 26, 18, [[0.2, -0.1, 0.78]], 16, [8, 10], -74, { go: [0, -27], dive: 1, fx: 'chips' }),
    }),
  F('seraphine', 'Seraphine Vale', 'Tailor', 'needle', 'Everything can be taken in. Or let out.',
    { run: 1.08, jump: 1.05, mass: 90, reach: 1.35, heft: 0.86, tint: '#b04a78' }, {
      hn: m('thrust', 12, 6, 21, [[1.4, 1.5, 0.6], [0.8, 1.2, 0.5]], 14, [8.4, 11], 70, { wait: 1, fx: 'silk' }),
      hs: m('thrust', 13, 5, 21, [[2.3, 1, 0.55], [1.4, 1, 0.55], [0.7, 1, 0.5]], 16, [8.6, 12.8], 26, { wait: 1, go: [13, 0], fx: 'silk' }),
      hd: m('toss', 11, 4, 22, [[0.8, 0.6, 0.5]], 6, [5, 4], 70, { wait: 1, shot: 'button' }),
      up: m('rise', 5, 14, 16, [[0.35, 1.8, 0.7]], 9, [6.2, 6.6], 82, { go: [4, 18], fx: 'silk' }),
      gp: m('plunge', 11, 26, 16, [[0.1, -0.5, 0.58]], 14, [7.6, 9.4], -86, { go: [2, -28], dive: 1, fx: 'silk' }),
    }),
]; // prettier-ignore

/* What flies off: v: [ahead, up], g: how much it falls, r: its size, life: seconds, hops: how often it bounces. */
export const SHOTS = {
  spark: { v: [13, 0], g: 0, r: 0.42, life: 0.62, dmg: 9, kb: [6, 5], dir: 62, floor: 1 },
  pancake: { v: [12, 5.5], g: 19, r: 0.36, life: 1.5, dmg: 11, kb: [6, 6], dir: 48, hops: 1 },
  hook: { v: [25, 1], g: 5, r: 0.34, life: 0.36, dmg: 9, kb: [11, 1], dir: 152, pull: 1 },
  thorn: { v: [9.5, 0], g: 0, r: 0.5, life: 0.75, dmg: 10, kb: [8, 5], dir: 84, floor: 1 },
  flame: { v: [10.5, 0.6], g: 0, r: 0.34, life: 1.15, dmg: 10, kb: [5.6, 6], dir: 42 },
  parcel: { v: [15, 5], g: 22, r: 0.36, life: 1.4, dmg: 11, kb: [6.4, 6], dir: 46, hops: 1 },
  saw: { v: [12, 0], g: 9, r: 0.42, life: 1.1, dmg: 11, kb: [6, 6], dir: 58, floor: 1, hops: 3 },
  button: { v: [12, 7], g: 21, r: 0.26, life: 1.2, dmg: 6, kb: [5, 4], dir: 56, hops: 2, many: 3 },
}; // prettier-ignore

export const MODES = [
  { id: 'bout', name: 'Bout', line: 'Three falls each. Last one on the stage wins.', teams: false, falls: 3, secs: 420 },
  { id: 'pairs', name: 'Pairs', line: 'Two against two. Three falls each, no hitting your partner.', teams: true, falls: 3, secs: 420 },
  { id: 'rush', name: 'Rush Hour', line: 'Two minutes. Every knock-off is a point, every fall costs one.', teams: false, falls: 0, secs: 120 },
]; // prettier-ignore
export const LADDER = {
  id: 'ladder',
  name: 'The Ladder',
  line: 'Seven fights, each harder than the last.',
  teams: true,
  falls: 2,
  secs: 300,
};
export const YARD = {
  id: 'yard',
  name: 'Practice yard',
  line: 'One sack of flour, no clock.',
  teams: false,
  falls: 0,
  secs: 0,
};
export const modeOf = (id) => [...MODES, LADDER, YARD].find((x) => x.id === id) || MODES[0];

export const RESPAWN_MS = 1300;
export const SAFE_MS = 2200;
export const STAMP_MS = 14000; // how often a master's stamp turns up
export const STAMP = 1.35; // what it does to the next big move
export const DMAX = 400;

/** How a hit throws somebody who is already hurt by d: { v: speed, stun: seconds }. k: how far it was charged, 0..1. */
export function launch(kb, d, mass, k = 0, stamp = 1) {
  const v = ((kb[0] + (kb[1] * 1.72 * d) / 100) * (1 + 0.28 * k) * stamp * 100) / mass ** 0.8 / 100 ** 0.2;
  return { v, stun: Math.min(1.3, 0.11 + v * 0.0215) };
}
