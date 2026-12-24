// The ship itself, as plain data: decks, rooms, walls, doors, stairs, furniture, jobs, ducts, cameras and lamps.
// Pure (no DOM, no three.js). x runs along the ship (bow is +), z across it (starboard is +), y is up. Metres.
import { World, solid } from './world.js';

export const DECK_H = 3.2;
export const DECKS = ['Lower deck', 'Main deck', 'Boat deck'];
export const deckY = (d) => d * DECK_H;
export const deckOf = (y) => Math.max(0, Math.min(2, Math.floor((y + 0.6) / DECK_H)));
export const WALL = 0.16;
const HEAD = 2.9; // floor to ceiling
export const DOOR_H = 2.15;

/** Half the width of the boat deck at x: straight sides, then the bow. */
export const beam = (x) => (x <= 26 ? 10 : 10 * Math.sqrt(Math.max(0, 1 - ((x - 26) / 30) ** 2)));
export const STERN = -50;
export const BOW = 52;

/* ---------------- rooms ---------------- */
// id: name, deck, rectangles [x0, x1, z0, z1]; later ones are cut out of earlier ones. tall: open to the deck above.
const R = (id, name, deck, rects, o = {}) => ({ id, name, deck, rects, ...o });
export const ROOMS = [
  R('engine', 'Engine Room', 0, [[-50, -30, -8, 8]], { tall: true }),
  R('lower', 'Lower Corridor', 0, [[-30, 14, -1.5, 1.5]], { hall: true }),
  R('electrical', 'Electrical', 0, [[-30, -12, -8, -1.5]]),
  R('pumps', 'Pump Room', 0, [[-12, -1, -8, -1.5]]),
  R('laundry', 'Laundry', 0, [[-1, 14, -8, -1.5]]),
  R('workshop', 'Workshop', 0, [[-30, -18, 1.5, 8]]),
  R('fuel', 'Fuel Store', 0, [[-18, -8, 1.5, 8]]),
  R('cold', 'Cold Store', 0, [[-8, 2, 1.5, 8]]),
  R('lockers', 'Locker Room', 0, [[2, 14, 1.5, 8]]),
  R('cargo', 'Cargo Hold', 0, [[14, 34, -8, 8]], { tall: true }),
  R('anchor', 'Anchor Room', 0, [[34, 46, -5, 5]]),
  R('mess', 'Mess Hall', 1, [[-12, 4, -9, 9]]),
  R('mainaft', 'Aft Corridor', 1, [[-30, -12, -1.5, 1.5]], { hall: true }),
  R('mainfore', 'Forward Corridor', 1, [[4, 14, -1.5, 1.5]], { hall: true }),
  R('infirmary', 'Infirmary', 1, [[-30, -12, -9, -1.5]]),
  R('galley', 'Galley', 1, [[-22, -12, 1.5, 9]]),
  R('bunks', 'Crew Bunks', 1, [[-30, -22, 1.5, 9]]),
  R('security', 'Security', 1, [[4, 14, -9, -1.5]]),
  R('lounge', 'Lounge', 1, [[4, 14, 1.5, 9]]),
  R('catwalk', 'Catwalk', 1, [[14, 34, -1, 1]], { hall: true }),
  R('gym', 'Gym', 1, [[34, 46, -6, -1.5]]),
  R('cinema', 'Cinema', 1, [[34, 46, 1.5, 6]]),
  R('forward', 'Forward Lobby', 1, [[34, 37, -1.5, 1.5]], { hall: true }),
  R('bridge', 'Bridge', 2, [[14, 22, -6, 6]]),
  R('upper', 'Upper Corridor', 2, [[-30, 14, -1.5, 1.5]], { hall: true }),
  R('captain', "Captain's Cabin", 2, [[-23, -12, -6, -1.5]]),
  R('radio', 'Radio Room', 2, [[-12, -1, -6, -1.5]]),
  R('chart', 'Chart Room', 2, [[-1, 7, -6, -1.5]]),
  R('garden', 'Winter Garden', 2, [[-30, -14, 1.5, 6]]),
  R('officers', 'Officers', 2, [[-14, 0, 1.5, 6]]),
  R('library', 'Library', 2, [[0, 14, 1.5, 6]]),
  R('stairA0', 'Aft Stairs', 0, [[-30, -23, -6, -1.5]], { stair: 'A' }),
  R('stairA1', 'Aft Stairs', 1, [[-30, -23, -6, -1.5]], { stair: 'A' }),
  R('stairA2', 'Aft Stairs', 2, [[-30, -23, -6, -1.5]], { stair: 'A' }),
  R('stairF0', 'Forward Stairs', 0, [[7, 14, -6, -1.5]], { stair: 'F' }),
  R('stairF1', 'Forward Stairs', 1, [[7, 14, -6, -1.5]], { stair: 'F' }),
  R('stairF2', 'Forward Stairs', 2, [[7, 14, -6, -1.5]], { stair: 'F' }),
  R('stairB0', 'Bow Stairs', 0, [[37, 44, -1.5, 1.5]], { stair: 'B' }),
  R('stairB1', 'Bow Stairs', 1, [[37, 44, -1.5, 1.5]], { stair: 'B' }),
  R('stairB2', 'Bow Stairs', 2, [[37, 44, -1.5, 1.5]], { stair: 'B' }),
];
// the open boat deck, by part (no walls between them)
export const OUTSIDE = [
  { id: 'aft', name: 'Pool Deck', deck: 2, out: true },
  { id: 'port', name: 'Port Promenade', deck: 2, out: true },
  { id: 'starboard', name: 'Starboard Promenade', deck: 2, out: true },
  { id: 'fore', name: 'Foredeck', deck: 2, out: true },
];
export const PLACES = [...ROOMS, ...OUTSIDE];
export const roomIndex = new Map(PLACES.map((r, i) => [r.id, i]));
export const place = (id) => PLACES[roomIndex.get(id)];

/* ---------------- the plan: which room each half-metre square belongs to ---------------- */
const G = 0.5;
export const PLAN = { x0: -56, z0: -12, nx: 224, nz: 48 };
const cellX = (x) => Math.floor((x - PLAN.x0) / G);
const cellZ = (z) => Math.floor((z - PLAN.z0) / G);
export const plan = [0, 1, 2].map(() => new Int16Array(PLAN.nx * PLAN.nz).fill(-1));
const paint = (deck, [x0, x1, z0, z1], v) => {
  for (let k = cellZ(z0 + 0.1); k <= cellZ(z1 - 0.1); k++)
    for (let i = cellX(x0 + 0.1); i <= cellX(x1 - 0.1); i++) plan[deck][i + k * PLAN.nx] = v;
};
for (const r of ROOMS)
  for (const q of r.rects) {
    paint(r.deck, q, roomIndex.get(r.id));
    if (r.tall) paint(1, q, roomIndex.get(r.id));
  }
// (rooms painted before the tall ones' upper half may lie inside it: paint those again)
for (const id of ['catwalk']) for (const q of place(id).rects) paint(1, q, roomIndex.get(id));

export const cell = (deck, x, z) => {
  const [i, k] = [cellX(x), cellZ(z)];
  return i < 0 || k < 0 || i >= PLAN.nx || k >= PLAN.nz ? -1 : plan[deck][i + k * PLAN.nx];
};
/** The index in PLACES of where a point is, or -1. */
export function whereAt(x, y, z) {
  const d = deckOf(y);
  const r = cell(d, x, z);
  if (r >= 0) return r;
  if (d < 2 || Math.abs(z) > beam(x) + 0.5) return -1;
  return roomIndex.get(x < -30 ? 'aft' : x > 22 ? 'fore' : z < 0 ? 'port' : 'starboard');
}

/* ---------------- doors ---------------- */
// [deck, axis, line, from, to]: axis 'x' is a door in a wall that stands across x = line, open from z = from to z = to.
const D = (deck, axis, at, a, b, o = {}) => ({ deck, axis, at, a, b, ...o });
export const DOORS = [
  D(0, 'x', -30, -1, 1), // engine, lower corridor
  D(0, 'x', -30, 4, 5.5), // engine, workshop
  D(0, 'x', -30, -7.5, -6), // engine, electrical
  D(0, 'z', -1.5, -28.5, -26.5, { open: true }), // stairs A
  D(0, 'z', -1.5, -18, -16.5), // electrical
  D(0, 'z', -1.5, -7.5, -6), // pumps
  D(0, 'z', -1.5, 2, 3.5), // laundry
  D(0, 'z', -1.5, 10, 12, { open: true }), // stairs F
  D(0, 'z', 1.5, -25, -23.5), // workshop
  D(0, 'z', 1.5, -14, -12.5), // fuel
  D(0, 'z', 1.5, -4, -2.5), // cold store
  D(0, 'z', 1.5, 7, 8.5), // lockers
  D(0, 'x', 2, 5, 6.5), // cold store, lockers
  D(0, 'x', 14, -1, 1), // cargo
  D(0, 'x', 14, 5, 6.5), // lockers, cargo
  D(0, 'x', 14, -7.75, -6.25), // laundry, cargo
  D(0, 'x', 34, 2.5, 4), // cargo, anchor
  D(0, 'x', 34, -4, -2.5), // cargo, anchor
  D(0, 'x', 37, -1, 1, { open: true }), // stairs B
  D(1, 'x', -12, -1, 1), // mess, aft corridor
  D(1, 'x', 4, -1, 1), // mess, forward corridor
  D(1, 'x', -12, 5, 6.5), // mess, galley
  D(1, 'x', -12, -6.5, -5), // mess, infirmary
  D(1, 'x', 4, 5, 6.5), // mess, lounge
  D(1, 'z', -1.5, -28.5, -26.5, { open: true }), // stairs A
  D(1, 'z', -1.5, -20, -18.5), // infirmary
  D(1, 'z', 1.5, -18, -16.5), // galley
  D(1, 'z', 1.5, -27, -25.5), // bunks
  D(1, 'x', -22, 6, 7.5), // bunks, galley
  D(1, 'z', -1.5, 5, 6.5), // security
  D(1, 'z', -1.5, 10, 12, { open: true }), // stairs F
  D(1, 'z', 1.5, 9, 10.5), // lounge
  D(1, 'x', 14, -1, 1), // catwalk aft
  D(1, 'x', 34, -1, 1), // catwalk forward
  D(1, 'x', 37, -1, 1, { open: true }), // stairs B
  D(1, 'z', -1.5, 34.5, 36), // gym
  D(1, 'z', 1.5, 34.5, 36), // cinema
  D(2, 'x', -30, -1, 1), // upper corridor, pool deck
  D(2, 'z', -1.5, -28.5, -26.5, { open: true }), // stairs A
  D(2, 'z', -1.5, 10, 12, { open: true }), // stairs F
  D(2, 'z', -1.5, -18, -16.5), // captain
  D(2, 'z', -1.5, -7, -5.5), // radio
  D(2, 'z', -1.5, 2, 3.5), // chart
  D(2, 'z', 1.5, -23, -21.5), // garden
  D(2, 'z', 1.5, -8, -6.5), // officers
  D(2, 'z', 1.5, 6, 7.5), // library
  D(2, 'x', 14, -1, 1), // bridge
  D(2, 'z', -6, 17, 18.5), // bridge, port
  D(2, 'z', 6, 17, 18.5), // bridge, starboard
  D(2, 'z', 6, -25, -23.5), // garden, starboard
  D(2, 'z', 6, 3, 4.5), // library, starboard
  D(2, 'z', -6, -10, -8.5), // radio, port
  D(2, 'x', 37, -1, 1), // stairs B, foredeck
].map((d, i) => {
  const m = (d.a + d.b) / 2;
  const [x, z] = d.axis === 'x' ? [d.at, m] : [m, d.at];
  const side = (e) => (d.axis === 'x' ? whereAt(x + e, deckY(d.deck), z) : whereAt(x, deckY(d.deck), z + e));
  return { ...d, i, x, z, w: d.b - d.a, y: deckY(d.deck), rooms: [side(-0.4), side(0.4)] };
});
/** The doors that a saboteur shuts together: every one of a room (stairwells have none). */
export const doorsOf = (room) => DOORS.filter((d) => !d.open && d.rooms.includes(room)).map((d) => d.i);

/* ---------------- windows ---------------- */
// [deck, axis, line, from, to, sill, top]: big panes on the boat deck and between a few rooms
export const WINDOWS = [
  [2, 'x', 22, -5.5, 5.5, 0.95, 2.35], // bridge, forward
  [2, 'z', -6, 14.5, 16.5, 0.95, 2.35],
  [2, 'z', -6, 19, 21.5, 0.95, 2.35],
  [2, 'z', 6, 14.5, 16.5, 0.95, 2.35],
  [2, 'z', 6, 19, 21.5, 0.95, 2.35],
  [2, 'z', 6, -29, -25.5, 0.5, 2.5], // winter garden
  [2, 'z', 6, -23, -15, 0.5, 2.5],
  [2, 'x', -30, 2, 5.5, 0.5, 2.5],
  [2, 'z', 6, 6, 13, 0.9, 2.2], // library
  [2, 'z', 6, -12, -9, 1, 2.1], // officers
  [2, 'z', 6, -5, -2, 1, 2.1],
  [2, 'z', -6, -21, -15, 1, 2.1], // captain
  [2, 'z', -6, 0, 5, 1, 2.1], // chart room
  [1, 'x', 14, -8.5, -6.5, 1, 2.1], // security looks down into the hold
  [1, 'x', 14, 3, 8, 1, 2.1], // and so does the lounge
].map(([deck, axis, at, a, b, lo, hi]) => ({ deck, axis, at, a, b, lo, hi }));

/* ---------------- walls ---------------- */
// Every edge between two squares of different rooms is wall; edges in one line with the same rooms are one run.
export const RUNS = []; // { deck, axis, at, a, b, ra, rb, rail }
{
  const catwalk = roomIndex.get('catwalk');
  const cargo = roomIndex.get('cargo');
  const add = (deck, axis, at, a, ra, rb) => {
    if (ra === rb) return;
    const last = RUNS[RUNS.length - 1];
    if (last && last.deck === deck && last.axis === axis && last.at === at && last.b === a && last.ra === ra && last.rb === rb) // prettier-ignore
      last.b = a + G;
    else RUNS.push({ deck, axis, at, a, b: a + G, ra, rb, rail: (ra === catwalk && rb === cargo) || (ra === cargo && rb === catwalk) }); // prettier-ignore
  };
  for (let d = 0; d < 3; d++) {
    const at = (i, k) => (i < 0 || k < 0 || i >= PLAN.nx || k >= PLAN.nz ? -1 : plan[d][i + k * PLAN.nx]);
    for (let i = 0; i <= PLAN.nx; i++)
      for (let k = 0; k < PLAN.nz; k++) add(d, 'x', PLAN.x0 + i * G, PLAN.z0 + k * G, at(i - 1, k), at(i, k));
    for (let k = 0; k <= PLAN.nz; k++)
      for (let i = 0; i < PLAN.nx; i++) add(d, 'z', PLAN.z0 + k * G, PLAN.x0 + i * G, at(i, k - 1), at(i, k));
  }
}
/** Every run cut up at its doors and windows: { ...run, a, b, y0, y1, kind: 'wall' | 'glass' | 'rail' }. */
export const WALLS = [];
for (const r of RUNS) {
  const y = deckY(r.deck);
  const top = y + (r.deck === 2 ? HEAD : DECK_H);
  if (r.rail) {
    WALLS.push({ ...r, y0: y, y1: y + 1.05, kind: 'rail' });
    continue;
  }
  const cuts = [];
  for (const q of DOORS)
    if (q.deck === r.deck && q.axis === r.axis && q.at === r.at && q.b > r.a && q.a < r.b)
      cuts.push({ a: Math.max(q.a, r.a), b: Math.min(q.b, r.b), lo: 0, hi: DOOR_H });
  for (const q of WINDOWS)
    if (q.deck === r.deck && q.axis === r.axis && q.at === r.at && q.b > r.a && q.a < r.b)
      cuts.push({ a: Math.max(q.a, r.a), b: Math.min(q.b, r.b), lo: q.lo, hi: q.hi, glass: true });
  cuts.sort((p, q) => p.a - q.a);
  let at = r.a;
  const put = (a, b, y0, y1, kind = 'wall') => b - a > 0.01 && WALLS.push({ ...r, a, b, y0, y1, kind });
  for (const c of cuts) {
    put(at, c.a, y, top);
    if (c.lo) put(c.a, c.b, y, y + c.lo);
    if (c.glass) put(c.a, c.b, y + c.lo, y + c.hi, 'glass');
    put(c.a, c.b, y + c.hi, top);
    at = c.b;
  }
  put(at, r.b, y, top);
}

/* ---------------- stairs ---------------- */
// Three stairwells, each with a flight from deck to deck straight above the other. dir: the way up along x.
export const TREADS = 16;
export const RUN = 0.28;
export const STAIRS = [
  { id: 'A', x: -28.8, z: -5.05, w: 1.7, lane: -4.15 },
  { id: 'F', x: 8.2, z: -5.05, w: 1.7, lane: -4.15 },
  { id: 'B', x: 38.2, z: -0.75, w: 1.3, lane: 0 },
].map((s) => ({ ...s, x1: s.x + TREADS * RUN, z0: s.z - s.w / 2, z1: s.z + s.w / 2 }));
const inHole = (x, z) => STAIRS.some((s) => x > s.x && x < s.x1 && z > s.z0 - 0.1 && z < s.lane);

/* ---------------- floors ---------------- */
/** Rectangles [x0, x1, z0, z1] that together cover every square where test is true. */
export function cover(test) {
  const done = new Uint8Array(PLAN.nx * PLAN.nz);
  const ok = (i, k) => i < PLAN.nx && k < PLAN.nz && !done[i + k * PLAN.nx] && test(PLAN.x0 + (i + 0.5) * G, PLAN.z0 + (k + 0.5) * G); // prettier-ignore
  const out = [];
  for (let k = 0; k < PLAN.nz; k++)
    for (let i = 0; i < PLAN.nx; i++) {
      if (!ok(i, k)) continue;
      let w = 1;
      while (ok(i + w, k)) w++;
      let h = 1;
      grow: while (k + h < PLAN.nz) {
        for (let q = 0; q < w; q++) if (!ok(i + q, k + h)) break grow;
        h++;
      }
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) done[i + a + (k + b) * PLAN.nx] = 1;
      out.push([PLAN.x0 + i * G, PLAN.x0 + (i + w) * G, PLAN.z0 + k * G, PLAN.z0 + (k + h) * G]);
    }
  return out;
}
export const tall = new Set(ROOMS.filter((r) => r.tall).map((r) => roomIndex.get(r.id)));
// (the stair holes are cut exactly, not by the half metre)
export const minusHoles = (rects) => {
  let list = rects;
  for (const s of STAIRS) {
    const h = [s.x, s.x1, s.z0 - 0.1, s.lane];
    list = list.flatMap(([a, b, c, d]) => {
      if (b <= h[0] || a >= h[1] || d <= h[2] || c >= h[3]) return [[a, b, c, d]];
      const out = [];
      if (a < h[0]) out.push([a, h[0], c, d]);
      if (b > h[1]) out.push([h[1], b, c, d]);
      const [l, r] = [Math.max(a, h[0]), Math.min(b, h[1])];
      if (c < h[2]) out.push([l, r, c, h[2]]);
      if (d > h[3]) out.push([l, r, h[3], d]);
      return out;
    });
  }
  return list;
};
export const FLOORS = [
  cover((x, z) => cell(0, x, z) >= 0),
  minusHoles(cover((x, z) => cell(1, x, z) >= 0 && !tall.has(cell(1, x, z)))),
  minusHoles(cover((x, z) => x > STERN && x < 55 && Math.abs(z) < beam(x) + 0.4)),
];

/* ---------------- furniture ---------------- */
// type: [width, height, depth]; the front faces +z before turning. see: low enough to look over.
export const KIT = {
  diesel: [9, 3, 2.4],
  genset: [3.2, 1.7, 1.4],
  tank: [1.7, 3, 1.7],
  console: [1.8, 1.15, 0.7],
  cabinet: [1, 2.1, 0.6],
  pump: [1.5, 1.25, 1],
  washer: [0.72, 0.95, 0.72],
  table: [2, 0.8, 0.95],
  round: [1.5, 0.78, 1.5],
  bell: [1.9, 0.8, 1.9],
  bench: [3, 0.92, 0.8],
  lathe: [2.2, 1.35, 0.9],
  shelf: [2, 2, 0.5],
  drums: [1.3, 0.92, 1.3],
  bigtank: [5, 2.1, 1.9],
  crates: [1.6, 1.6, 1.6],
  crate: [1, 1, 1],
  locker: [3, 1.95, 0.5],
  form: [2, 0.46, 0.4],
  container: [6.06, 2.59, 2.44],
  stack: [6.06, 5.18, 2.44],
  windlass: [2.4, 1.5, 1.6],
  chain: [1.8, 0.6, 1.4],
  counter: [3, 0.95, 0.7],
  stove: [4, 0.95, 1.2],
  fridge: [1.1, 2.05, 0.8],
  bed: [0.95, 0.7, 2.05],
  medbed: [0.9, 0.9, 2],
  scanner: [1.5, 0.14, 1.5],
  bunk: [0.95, 1.8, 2.05],
  monitors: [3.2, 1.5, 0.85],
  bar: [4.2, 1.12, 0.7],
  barback: [4.2, 2.2, 0.4],
  sofa: [2.1, 0.8, 0.9],
  chair: [0.75, 0.9, 0.75],
  piano: [1.5, 1, 1.6],
  treadmill: [0.85, 1.35, 1.8],
  weights: [2, 1.1, 0.6],
  seats: [2.8, 1, 0.75],
  helm: [6.4, 1.1, 0.8],
  desk: [1.6, 0.78, 0.8],
  safe: [0.7, 1, 0.65],
  rack: [0.7, 2, 0.65],
  charts: [2.4, 0.95, 1.4],
  planter: [2.4, 0.7, 0.9],
  palm: [0.7, 2.4, 0.7],
  books: [2.2, 2.3, 0.42],
  armchair: [0.9, 1, 0.9],
  pool: [8, 0.55, 5],
  lounger: [0.7, 0.5, 1.9],
  hatch: [6, 0.9, 6],
  winch: [1.6, 1.1, 1.3],
  cowl: [0.9, 2.1, 0.9],
  mast: [0.6, 9, 0.6],
  boatbox: [1.4, 0.9, 0.6],
};
const LOWEST = 1.36; // anything lower than this can be looked over
// [type, deck, x, z, quarter turns]
export const FURNITURE = [
  // engine room
  ['diesel', 0, -41, -3.1, 0], ['diesel', 0, -41, 3.1, 0], ['genset', 0, -47.6, 0, 1], ['tank', 0, -48.8, -6.8, 0],
  ['tank', 0, -48.8, 6.8, 0], ['tank', 0, -46.6, 6.9, 0], ['console', 0, -30.6, 2.6, 3], ['console', 0, -30.6, -3.4, 3],
  ['crate', 0, -33.2, 7.3, 0], ['drums', 0, -36, -7.1, 0],
  // electrical
  ['cabinet', 0, -26, -7.6, 0], ['cabinet', 0, -25, -7.6, 0], ['cabinet', 0, -24, -7.6, 0], ['cabinet', 0, -21, -7.6, 0],
  ['cabinet', 0, -20, -7.6, 0], ['cabinet', 0, -19, -7.6, 0], ['cabinet', 0, -18, -7.6, 0], ['cabinet', 0, -15, -7.6, 0],
  ['cabinet', 0, -14, -7.6, 0], ['cabinet', 0, -13, -7.6, 0], ['cabinet', 0, -20, -4.6, 0], ['cabinet', 0, -19, -4.6, 0],
  ['cabinet', 0, -20, -4, 2], ['cabinet', 0, -19, -4, 2], ['cabinet', 0, -12.4, -3.2, 3],
  // pump room
  ['pump', 0, -10, -6.4, 0], ['pump', 0, -7, -6.4, 0], ['pump', 0, -4, -6.4, 0], ['tank', 0, -2.1, -2.8, 0], ['console', 0, -11.5, -3.6, 1],
  // laundry
  ['washer', 0, 0, -7.5, 0], ['washer', 0, 0.8, -7.5, 0], ['washer', 0, 1.6, -7.5, 0], ['washer', 0, 2.4, -7.5, 0],
  ['washer', 0, 3.2, -7.5, 0], ['washer', 0, 4, -7.5, 0], ['table', 0, 3, -4.7, 0], ['shelf', 0, 6.6, -4.5, 3],
  // workshop
  ['bench', 0, -27.6, 7.5, 2], ['bench', 0, -23, 7.5, 2], ['lathe', 0, -25.4, 4.4, 0], ['shelf', 0, -19, 7.6, 2], ['crates', 0, -19.2, 3, 0],
  // fuel store
  ['bigtank', 0, -13.4, 6.7, 2], ['drums', 0, -17.1, 3, 0], ['drums', 0, -17.1, 4.6, 0], ['drums', 0, -8.9, 2.5, 0], ['console', 0, -9.2, 7.4, 2],
  // cold store
  ['shelf', 0, -6.4, 7.6, 2], ['shelf', 0, -4.3, 7.6, 2], ['shelf', 0, -2.2, 7.6, 2], ['shelf', 0, -6.2, 4.7, 0], ['shelf', 0, -6.2, 4.2, 2],
  ['shelf', 0, -1.2, 4.7, 0], ['shelf', 0, -1.2, 4.2, 2], ['crate', 0, 1.3, 2.3, 0],
  // locker room
  ['locker', 0, 4.4, 7.6, 2], ['locker', 0, 8, 7.6, 2], ['locker', 0, 11.6, 7.6, 2], ['form', 0, 5, 5, 0], ['form', 0, 8.6, 5, 0],
  ['locker', 0, 4, 1.95, 0], ['form', 0, 12, 3.4, 1],
  // cargo hold
  ['stack', 0, 18.6, -5.4, 0], ['container', 0, 18.6, 5.4, 0], ['container', 0, 27, -4.9, 0], ['stack', 0, 28, 5.2, 0],
  ['crates', 0, 23, -7, 0], ['crates', 0, 32.6, -6.8, 0], ['crate', 0, 23, 3, 0], ['crate', 0, 31.6, -1.8, 0], ['drums', 0, 23.4, 7, 0],
  // anchor room
  ['windlass', 0, 41, 3.4, 0], ['windlass', 0, 41, -3.4, 2], ['chain', 0, 45, 0.4, 1], ['crate', 0, 35, 0, 0],
  // mess hall
  ['bell', 1, -4, 0, 0], ['round', 1, -8.8, -5.2, 0], ['round', 1, -4, -6, 0], ['round', 1, 0.8, -5.2, 0], ['round', 1, -8.2, 4.6, 0],
  ['round', 1, -4, 6, 0], ['round', 1, 0.8, 5.2, 0], ['counter', 1, -10.2, 8.5, 2], ['palm', 1, 3.4, 8.4, 0], ['palm', 1, 3.4, -8.4, 0], ['palm', 1, -11.4, -8.4, 0],
  // galley
  ['stove', 1, -17, 5.2, 0], ['counter', 1, -20.2, 8.55, 2], ['counter', 1, -17.1, 8.55, 2], ['counter', 1, -14, 8.55, 2], ['fridge', 1, -21.4, 2.3, 1], ['fridge', 1, -21.4, 3.5, 1],
  // crew bunks
  ['bunk', 1, -29.4, 7.8, 0], ['bunk', 1, -27.4, 7.8, 0], ['bunk', 1, -25.4, 7.8, 0], ['bunk', 1, -29.4, 3.4, 0], ['locker', 1, -23.7, 1.95, 0], ['table', 1, -26.2, 4.6, 0],
  // infirmary
  ['medbed', 1, -21.6, -7.8, 0], ['medbed', 1, -19.4, -7.8, 0], ['medbed', 1, -17.2, -7.8, 0], ['scanner', 1, -13.6, -3, 0], ['cabinet', 1, -13.4, -8.6, 0],
  ['cabinet', 1, -14.4, -8.6, 0], ['desk', 1, -22.3, -3.6, 1], ['cabinet', 1, -29.4, -7.4, 1],
  // security
  ['monitors', 1, 9.4, -8.5, 0], ['rack', 1, 13.5, -8.5, 3], ['locker', 1, 4.4, -7, 1], ['chair', 1, 9.4, -7.4, 2],
  // lounge
  ['bar', 1, 7.4, 7.4, 2], ['barback', 1, 7.4, 8.7, 2], ['sofa', 1, 12, 2.2, 0], ['sofa', 1, 13.3, 4.6, 3], ['table', 1, 11.6, 4.4, 0], ['piano', 1, 12.4, 7.6, 2],
  // gym and cinema
  ['treadmill', 1, 38.6, -4.9, 0], ['treadmill', 1, 40.2, -4.9, 0], ['treadmill', 1, 41.8, -4.9, 0], ['weights', 1, 44.6, -2.1, 2], ['form', 1, 44, -4.4, 0],
  ['seats', 1, 38.2, 4.2, 1], ['seats', 1, 39.8, 4.2, 1], ['seats', 1, 41.4, 4.2, 1],
  // bridge
  ['helm', 2, 20.9, 0, 3], ['charts', 2, 16.2, 3.6, 0], ['chair', 2, 19.5, -2, 1], ['chair', 2, 19.5, 2, 1], ['cabinet', 2, 14.5, -4.9, 1],
  // captain
  ['bed', 2, -22.4, -4.9, 0], ['desk', 2, -15, -3, 2], ['safe', 2, -12.6, -5.5, 0], ['books', 2, -18.8, -5.7, 0], ['armchair', 2, -20.2, -2.2, 0],
  // radio room
  ['desk', 2, -4, -5.4, 0], ['rack', 2, -2.6, -5.5, 0], ['rack', 2, -1.5, -5.5, 0], ['desk', 2, -5.8, -5.4, 0], ['rack', 2, -11.5, -2.2, 1],
  // chart room
  ['charts', 2, 4.4, -4, 0], ['books', 2, -0.6, -3.8, 1], ['cabinet', 2, 6.4, -2, 2],
  // winter garden
  ['planter', 2, -28, 3, 0], ['planter', 2, -19.6, 5.2, 0], ['planter', 2, -16.4, 5.2, 0], ['palm', 2, -26.4, 5.3, 0], ['palm', 2, -20.2, 2.2, 0], ['bench', 2, -16.4, 2.1, 0],
  // officers
  ['bed', 2, -13.4, 4.9, 0], ['bed', 2, -10.8, 4.9, 0], ['bed', 2, -3.4, 4.9, 0], ['desk', 2, -1, 2.1, 0], ['locker', 2, -11.2, 1.95, 0],
  // library
  ['books', 2, 1.4, 5.7, 2], ['books', 2, 2.4, 1.8, 0], ['books', 2, 10, 1.8, 0], ['books', 2, 12.3, 1.8, 0], ['armchair', 2, 8, 4.4, 2], ['armchair', 2, 10.6, 4.4, 2], ['round', 2, 12.4, 4.5, 0],
  // on deck
  ['pool', 2, -40, 0, 0], ['lounger', 2, -44, -6, 0], ['lounger', 2, -42, -6, 0], ['lounger', 2, -38, -6, 0], ['lounger', 2, -36, -6, 0],
  ['lounger', 2, -44, 6, 2], ['lounger', 2, -42, 6, 2], ['lounger', 2, -38, 6, 2], ['lounger', 2, -36, 6, 2], ['hatch', 2, 29, 0, 0],
  ['mast', 2, 24.4, 0, 0], ['cowl', 2, 34.4, 4.2, 0], ['cowl', 2, 34.4, -4.2, 0], ['winch', 2, 48.2, 2, 0], ['winch', 2, 48.2, -2, 0],
  ['boatbox', 2, -12, 6.45, 0], ['boatbox', 2, -14, -6.45, 2], ['boatbox', 2, 11, -6.45, 2], ['form', 2, -2, -6.4, 2], ['form', 2, 1, 6.4, 0],
].map(([type, deck, x, z, q]) => {
  const [w, h, d] = KIT[type];
  return { type, deck, x, z, q, ry: (q * Math.PI) / 2, y: deckY(deck), w: q % 2 ? d : w, d: q % 2 ? w : d, h };
}); // prettier-ignore

/* ---------------- everything solid ---------------- */
export const RAILS = []; // round the boat deck: [x0, z0, x1, z1]
{
  const pts = [];
  for (let x = STERN; x <= 26; x += 4) pts.push([Math.min(x, 26), 9.8]);
  pts.push([26, 9.8]);
  for (let x = 28; x < BOW; x += 2) pts.push([x, beam(x) - 0.25]);
  pts.push([BOW, beam(BOW) - 0.3]);
  for (const s of [1, -1])
    for (let i = 1; i < pts.length; i++)
      RAILS.push([pts[i - 1][0], s * pts[i - 1][1], pts[i][0], s * pts[i][1]]);
  RAILS.push([STERN, -9.8, STERN, 9.8], [BOW, -(beam(BOW) - 0.3), BOW, beam(BOW) - 0.3]);
}
export function solids() {
  const out = [];
  FLOORS.forEach((list, d) => {
    for (const [a, b, c, e] of list)
      out.push(solid((a + b) / 2, deckY(d) - 0.3, (c + e) / 2, b - a, 0.3, e - c));
  });
  // the top of the deckhouses
  for (const [a, b, c, e] of [[-30, 22, -6, 6], [37, 44, -1.5, 1.5]]) out.push(solid((a + b) / 2, deckY(2) + HEAD, (c + e) / 2, b - a + 0.3, 0.2, e - c + 0.3)); // prettier-ignore
  for (const w of WALLS) {
    const [m, l] = [(w.a + w.b) / 2, w.b - w.a];
    const t = w.kind === 'rail' ? 0.08 : WALL;
    const o = { see: w.kind !== 'wall' };
    if (w.axis === 'x') out.push(solid(w.at, w.y0, m, t, w.y1 - w.y0, l + (w.kind === 'wall' ? t : 0), o));
    else out.push(solid(m, w.y0, w.at, l + (w.kind === 'wall' ? t : 0), w.y1 - w.y0, t, o));
  }
  for (const d of DOORS)
    if (!d.open) out.push(d.axis === 'x' ? solid(d.x, d.y, d.z, 0.1, DOOR_H, d.w, { door: d.i }) : solid(d.x, d.y, d.z, d.w, DOOR_H, 0.1, { door: d.i })); // prettier-ignore
  for (const s of STAIRS) {
    for (let d = 0; d < 2; d++)
      for (let i = 0; i < TREADS; i++) {
        const top = deckY(d) + ((i + 1) * DECK_H) / TREADS;
        out.push(solid(s.x + (i + 0.5) * RUN, top - 0.2, s.z, RUN + 0.02, 0.2, s.w, { see: true }));
      }
    // banisters: beside each flight, round the holes, and nobody walks in under the lowest one
    for (let d = 1; d < 3; d++)
      out.push(solid((s.x + s.x1) / 2, deckY(d), s.lane, s.x1 - s.x, 1, 0.07, { see: true }));
    out.push(solid(s.x, deckY(2), (s.z0 + s.lane) / 2, 0.07, 1, s.lane - s.z0, { see: true }));
    out.push(solid((s.x + s.x1) / 2 + 0.5, 0, s.lane, s.x1 - s.x - 1, 1, 0.07, { see: true }));
    out.push(solid(s.x1 + 0.02, 0, (s.z0 + s.lane) / 2, 0.07, DECK_H - 0.4, s.lane - s.z0));
  }
  for (const f of FURNITURE)
    if (f.type !== 'scanner') out.push(solid(f.x, f.y, f.z, f.w, f.h, f.d, { see: f.h < LOWEST || f.type === 'palm' || f.type === 'mast' })); // prettier-ignore
  for (const [x0, z0, x1, z1] of RAILS) {
    const l = Math.hypot(x1 - x0, z1 - z0);
    out.push(solid((x0 + x1) / 2, deckY(2), (z0 + z1) / 2, l + 0.1, 1.1, 0.12, { see: true, yaw: -Math.atan2(z1 - z0, x1 - x0) })); // prettier-ignore
  }
  return out;
}
export const makeWorld = () => new World(solids(), DOORS.length);

/* ---------------- jobs ---------------- */
// A station: where a job is done. (x, z) is where its panel is, face the way it looks (radians, 0 is +z).
const N = Math.PI; // faces -z
const E = Math.PI / 2; // faces +x
const W = -Math.PI / 2; // faces -x
const S = (id, room, x, z, face, o = {}) => {
  const y = deckY(place(room).deck);
  const reach = o.reach ?? 0.62;
  return { id, room, x, y, z, face, sx: x + Math.sin(face) * reach, sz: z + Math.cos(face) * reach, ...o };
};
export const STATIONS = [
  S('fuseE', 'electrical', -16.5, -7.85, 0),
  S('fuseS', 'security', 12, -8.85, 0),
  S('fuseB', 'bridge', 14.15, 4.6, E),
  S('valveE', 'engine', -31.8, -7.85, 0),
  S('valveP', 'pumps', -11.8, -5.4, E),
  S('valveL', 'laundry', 5.4, -7.85, 0),
  S('tune', 'radio', -4, -5.3, 0, { reach: 0.95 }),
  S('course', 'chart', 4.4, -4, 0, { reach: 1.1 }),
  S('sonar', 'bridge', 20.8, -2.6, W, { reach: 0.95 }),
  S('steer', 'bridge', 20.8, 0.2, W, { reach: 0.95 }),
  S('dishes', 'galley', -17.1, 8.5, N, { reach: 0.95 }),
  S('scan', 'infirmary', -13.6, -3, 0, { reach: 0 }),
  S('samples', 'infirmary', -22.25, -3.6, E, { reach: 0.95 }),
  S('sort', 'cargo', 24.9, 7.85, N),
  S('fill', 'fuel', -9.2, 7.35, N, { reach: 0.95 }),
  S('pour', 'engine', -47.6, 0, E, { reach: 1.3 }),
  S('wash', 'laundry', 3, -4.7, 0, { reach: 1.05 }),
  S('code', 'library', 12.4, 4.5, N, { reach: 1.3 }),
  S('safe', 'captain', -12.6, -5.4, 0, { reach: 0.9 }),
  S('boatP', 'port', -14, -6.5, N, { reach: 0.95 }),
  S('boatS', 'starboard', -12, 6.5, 0, { reach: 0.95 }),
  S('chill', 'cold', 1.85, 3.6, W),
  S('lamp', 'fore', 48.2, 0, W, { reach: 0.8 }),
  S('wind', 'anchor', 41, 3.4, N, { reach: 1.4 }),
  S('mix', 'lounge', 7.4, 7.4, N, { reach: 0.95 }),
  S('scrub', 'aft', -46.2, 3.6, W, { reach: 0.7 }),
  S('lathe', 'workshop', -25.4, 4.4, N, { reach: 1.05 }),
  S('trash', 'galley', -12.2, 3.4, W),
  S('chute', 'aft', -30.15, -4.2, W),
  S('film', 'cinema', 36.6, 5.85, N),
  S('water', 'garden', -19.6, 5.2, N, { reach: 1.05 }),
  S('gear', 'lockers', 11.6, 7.5, N, { reach: 0.9 }),
  // where trouble is put right
  S('breaker', 'electrical', -28.2, -7.85, 0),
  S('coolP', 'engine', -41, -3.1, N, { reach: 1.85 }),
  S('coolS', 'engine', -41, 3.1, 0, { reach: 1.85 }),
  S('bilgeA', 'pumps', -7, -6.4, 0, { reach: 1.15 }),
  S('bilgeB', 'anchor', 34.2, -4.6, E),
  S('antenna', 'radio', -11.8, -4.4, E),
  // the bell and the screens
  S('bell', 'mess', -4, 0, 0, { reach: 1.45 }),
  S('cams', 'security', 9.4, -8.5, 0, { reach: 1.25 }),
];
export const station = Object.fromEntries(STATIONS.map((s) => [s.id, s]));

// kind: which hands-on puzzle; steps: stations in order (a list inside means one of them).
export const TASKS = [
  { id: 'fuses', name: 'Reset the fuses', len: 'short', steps: [['fuseE', 'fuseS', 'fuseB']] },
  { id: 'valve', name: 'Bleed the pressure', len: 'short', steps: [['valveE', 'valveP', 'valveL']] },
  { id: 'tune', name: 'Find the coast station', len: 'short', steps: ['tune'] },
  { id: 'course', name: 'Plot the course', len: 'short', steps: ['course'] },
  { id: 'sonar', name: 'Mark the sonar echoes', len: 'short', steps: ['sonar'] },
  { id: 'steer', name: 'Hold the heading', len: 'short', steps: ['steer'] },
  { id: 'dishes', name: 'Wash the plates', len: 'short', steps: ['dishes'] },
  { id: 'scan', name: 'Get a health check', len: 'seen', steps: ['scan'] },
  { id: 'sort', name: 'Sort the cargo', len: 'short', steps: ['sort'] },
  { id: 'wash', name: 'Pair the socks', len: 'short', steps: ['wash'] },
  { id: 'boat', name: 'Stock the lifeboat', len: 'short', steps: [['boatP', 'boatS']] },
  { id: 'chill', name: 'Set the cold store', len: 'short', steps: ['chill'] },
  { id: 'lamp', name: 'Answer the signal lamp', len: 'short', steps: ['lamp'] },
  { id: 'wind', name: 'Wind in the chain', len: 'short', steps: ['wind'] },
  { id: 'mix', name: 'Mix the order', len: 'short', steps: ['mix'] },
  { id: 'scrub', name: 'Scrub the deck', len: 'short', steps: ['scrub'] },
  { id: 'film', name: 'Thread the projector', len: 'short', steps: ['film'] },
  { id: 'water', name: 'Water the palms', len: 'short', steps: ['water'] },
  { id: 'gear', name: 'Check the life jackets', len: 'short', steps: ['gear'] },
  { id: 'fuel', name: 'Refuel the generator', len: 'long', steps: ['fill', 'pour'] },
  { id: 'safe', name: "Open the captain's safe", len: 'long', steps: ['code', 'safe'] },
  { id: 'trash', name: 'Take out the rubbish', len: 'long', steps: ['trash', 'chute'] },
  { id: 'part', name: 'Make a spare part', len: 'long', steps: ['lathe', ['coolP', 'coolS']] },
  { id: 'sample', name: 'Test the water', len: 'long', steps: [['bilgeA', 'bilgeB'], 'samples'] },
];
export const taskById = Object.fromEntries(TASKS.map((t) => [t.id, t]));

/* ---------------- ducts, cameras, seats ---------------- */
// Hatches in the floor. Those with the same letter are joined; you crawl from one to the next.
export const DUCTS = [
  ['A', 'engine', -34.5, 0], ['A', 'electrical', -14, -3.2], ['A', 'infirmary', -26.5, -7.6],
  ['B', 'workshop', -21, 5.2], ['B', 'galley', -13, 7], ['B', 'bunks', -23.2, 4.4],
  ['C', 'laundry', 9.5, -7], ['C', 'security', 6, -4.2], ['C', 'chart', 1, -5.3],
  ['D', 'cargo', 32.8, 6.9], ['D', 'cinema', 44.8, 5], ['D', 'anchor', 44.6, -4],
  ['E', 'captain', -13.4, -2.2], ['E', 'mess', -11.2, -3], ['E', 'garden', -29.2, 5.2],
  ['F', 'lounge', 5, 2.4], ['F', 'cold', -7.3, 2.4], ['F', 'library', 13.3, 2.3],
].map(([net, room, x, z], i) => ({ i, net, room, x, z, y: deckY(place(room).deck) })); // prettier-ignore
export const ductNext = (i, way = 1) => {
  const net = DUCTS.filter((d) => d.net === DUCTS[i].net);
  const at = net.findIndex((d) => d.i === i);
  return net[(at + way + net.length) % net.length].i;
};

export const CAMS = [
  { name: 'Lower corridor', x: -29.4, y: 2.6, z: 1.1, tx: -14, ty: 0.6, tz: -0.4 },
  { name: 'Cargo hold', x: 33.4, y: 5.4, z: 7.2, tx: 21, ty: 0.4, tz: -2 },
  { name: 'Aft corridor', x: -12.6, y: 5.8, z: -1.1, tx: -27, ty: 3.8, tz: 0.4 },
  { name: 'Pool deck', x: -30.5, y: 9, z: 7.4, tx: -41, ty: 6.6, tz: -1 },
];

/** Where people stand at the start and in a meeting: rings round the bell in the mess hall. */
export const SEATS = [];
{
  const w = makeWorld();
  const y = deckY(1);
  for (const [r, n] of [
    [2.25, 12],
    [3.25, 18],
  ])
    // prettier-ignore
    for (let i = 0; i < n; i++) {
      const a = ((i + (n === 18 ? 0.5 : 0)) / n) * Math.PI * 2;
      const p = { x: -4 + Math.sin(a) * r, y, z: Math.cos(a) * r };
      w.push(p);
      SEATS.push({ x: p.x, y, z: p.z, ry: Math.atan2(-4 - p.x, -p.z) });
    }
}

/* ---------------- lamps ---------------- */
// Every light on board: { x, y, z, color, power, reach, room }. Rooms get theirs on a grid under the ceiling.
export const LAMPS = [];
{
  const tone = {
    engine: ['#ffd7a0', 1.25], cargo: ['#e8f0ff', 1.15], cold: ['#cfe6ff', 1], infirmary: ['#f2f8ff', 1.15], galley: ['#f6faff', 1.1],
    lounge: ['#ffb877', 0.8], cinema: ['#ff9a6a', 0.42], captain: ['#ffc384', 0.85], library: ['#ffc384', 0.85], garden: ['#ffe9c4', 0.95],
    bridge: ['#ff9e7a', 0.5], security: ['#bcd4ff', 0.6], electrical: ['#ffe2b8', 0.75], anchor: ['#ffdcae', 0.7], fuel: ['#ffcf96', 0.7],
  }; // prettier-ignore
  for (const r of ROOMS) {
    const [color, power] = tone[r.id] || ['#ffe3bd', r.hall ? 0.85 : 0.95];
    const y = deckY(r.deck) + (r.tall ? 5.7 : 2.72);
    const room = roomIndex.get(r.id);
    const gap = r.tall ? 6 : r.hall ? 5 : 4.2;
    for (const [x0, x1, z0, z1] of r.rects) {
      const nx = Math.max(1, Math.round((x1 - x0) / gap));
      const nz = Math.max(1, Math.round((z1 - z0) / gap));
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nz; k++) {
          const x = x0 + ((i + 0.5) / nx) * (x1 - x0);
          const z = z0 + ((k + 0.5) / nz) * (z1 - z0);
          // (stairwells are cut out of some rooms; the hole of a stair is no place for a lamp either)
          if (cell(r.deck, x, z) !== room || (r.stair && r.deck < 2 && inHole(x, z))) continue;
          LAMPS.push({ x, y, z, color, power, reach: r.tall ? 13 : 9, room });
        }
    }
  }
  const out = (x, z, y = 8.9, power = 0.8, color = '#ffd9a4') =>
    LAMPS.push({ x, y, z, color, power, reach: 11, room: whereAt(x, deckY(2), z), out: true });
  for (let x = -27; x < 22; x += 8) {
    out(x, -6.35);
    out(x, 6.35);
  }
  out(-30.4, 4.6);
  out(-30.4, -2.4);
  out(-49, 0, 10, 0.9);
  out(24.4, 2.4, 10.6, 1.1, '#fff0d8');
  out(24.4, -2.4, 10.6, 1.1, '#fff0d8');
  out(36.6, 1.9, 8.8, 0.7);
  out(45, 0, 9.2, 0.8);
}
