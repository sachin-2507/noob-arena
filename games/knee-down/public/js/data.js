// Game data: bikes, upgrades, riders, circuits and the money. Pure data and small functions, no DOM or
// Three.js, so `npm test` can load it in Node. Every maker, team, rider and circuit here is made up.
import { REF } from './phys.js';

export const HW = 7; // half the width of the road, in metres
export const GRID = 12; // riders in a race (fewer on phones set to Low)

export const START_COINS = 500;
export const MAX_LVL = 5;

// Stats are 1–10. Each upgrade level adds 0.5 to its stat.
// shape: what the bodywork and the engine look like (see bikes.js).
export const BIKES = [
  {
    id: 'falcone',
    name: 'Falcone VR4',
    maker: 'Falcone Corse',
    from: 'Bologna, Italy',
    cost: 0,
    engine: '90° V4 · 1000 cc',
    blurb: 'Quick in a straight line and honest everywhere else. The bike to learn on.',
    stats: { speed: 5, accel: 5, handling: 5, brakes: 5 },
    color: '#c8141c',
    accent: '#f2f0ea',
    dark: '#17181b',
    rim: '#1a1b1e',
    fork: '#c79a3a',
    shape: { nose: 0, wing: 'bi', duct: 1, tail: 'wings', pipes: 'v4', can: 'low' },
  },
  {
    id: 'tsubame',
    name: 'Tsubame M1000',
    maker: 'Tsubame Racing',
    from: 'Hamamatsu, Japan',
    cost: 1500,
    engine: 'Inline four · 1000 cc',
    blurb: 'Turns in like a thought. Carries more corner speed than anything in its price.',
    stats: { speed: 4, accel: 5, handling: 8, brakes: 6 },
    color: '#1247b8',
    accent: '#e9ecef',
    dark: '#0d1220',
    rim: '#1247b8',
    fork: '#23252a',
    shape: { nose: 1, wing: 'arc', duct: 0, tail: 'fin', pipes: 'i4', can: 'side' },
  },
  {
    id: 'kessler',
    name: 'Kessler K4',
    maker: 'Kessler Werke',
    from: 'Graz, Austria',
    cost: 3200,
    engine: '86° V4 · 1000 cc',
    blurb: 'A steel-framed brute that brakes later than is sensible.',
    stats: { speed: 7, accel: 7, handling: 5, brakes: 8 },
    color: '#e8590c',
    accent: '#101319',
    dark: '#101319',
    rim: '#e8590c',
    fork: '#23252a',
    shape: { nose: 2, wing: 'box', duct: 1, tail: 'wings', pipes: 'v4', can: 'under' },
  },
  {
    id: 'aurelia',
    name: 'Aurelia RS-4',
    maker: 'Aurelia Reparto',
    from: 'Treviso, Italy',
    cost: 6500,
    engine: '75° V4 · 1000 cc',
    blurb: 'The wind tunnel’s favourite: wings on wings, glued down in fast bends.',
    stats: { speed: 7, accel: 7, handling: 9, brakes: 7 },
    color: '#15171a',
    accent: '#c8141c',
    dark: '#0c0d0f',
    rim: '#c8141c',
    fork: '#c79a3a',
    shape: { nose: 1, wing: 'bi', duct: 2, tail: 'spine', pipes: 'v4', can: 'low' },
  },
  {
    id: 'norrvik',
    name: 'Norrvik N1',
    maker: 'Norrvik Motor',
    from: 'Göteborg, Sweden',
    cost: 12000,
    engine: '90° V4 · 1000 cc',
    blurb: 'Three hundred horsepower and very little patience. For those who are sure.',
    stats: { speed: 10, accel: 9, handling: 8, brakes: 9 },
    color: '#dfe3e6',
    accent: '#0b6e63',
    dark: '#121517',
    rim: '#0f1113',
    fork: '#c79a3a',
    shape: { nose: 0, wing: 'arc', duct: 2, tail: 'wings', pipes: 'v4', can: 'under' },
  },
];
export const PARTS = [
  { id: 'speed', name: 'Engine', stat: 'Top speed' },
  { id: 'accel', name: 'Electronics', stat: 'Drive out of corners' },
  { id: 'handling', name: 'Chassis', stat: 'Cornering' },
  { id: 'brakes', name: 'Carbon brakes', stat: 'Braking' },
];

export const PAINTS = [
  '#c8141c',
  '#e8590c',
  '#e39b16',
  '#e8d22a',
  '#1d8a4e',
  '#0b6e63',
  '#19a7c4',
  '#1247b8',
  '#5b2fa8',
  '#d13c82',
  '#dfe3e6',
  '#7d848b',
  '#15171a',
];

/** Coins to take a part from level `lvl` to `lvl + 1`. Better bikes have pricier parts. */
export function upgradeCost(i, lvl) {
  return Math.round(((120 + i * 90) * Math.pow(lvl + 1, 1.45)) / 10) * 10;
}
/** Stats of a bike with its upgrade levels ({ speed: 2, ... }). */
export function bikeStats(bike, levels = {}) {
  const out = {};
  for (const k of Object.keys(bike.stats))
    out[k] = bike.stats[k] + 0.5 * Math.min(MAX_LVL, (levels && levels[k]) || 0);
  return out;
}
/** Turns 1–10 stats into the numbers the physics uses. The spread is small, as it is on a real grid. */
export function bikePhysics(st) {
  return {
    power: REF.power * (0.92 + st.speed * 0.0125),
    cda: REF.cda * (1.05 - st.speed * 0.009),
    drive: 0.93 + st.accel * 0.011,
    grip: REF.grip * (0.95 + st.handling * 0.0075),
    roll: 0.88 + st.handling * 0.022,
    brake: 0.93 + st.brakes * 0.011,
  };
}

/* ---------- tyres ---------- */
export const TYRES = [
  { id: 'soft', name: 'Soft', tag: 'S', color: '#e33b32', grip: 1.02, wear: 1.7, warm: 0.6 },
  { id: 'medium', name: 'Medium', tag: 'M', color: '#e9e6df', grip: 1, wear: 1, warm: 1 },
  { id: 'hard', name: 'Hard', tag: 'H', color: '#7f868d', grip: 0.985, wear: 0.55, warm: 1.5 },
];

/* ---------- computer riders ---------- */
// grip: how much of the grip they dare to use; brake: of the brakes; drive: of the engine; slip: chance of getting
// a corner wrong, per corner; crash: and of that ending in the gravel; race: how hard they fight for a place.
export const DIFFS = {
  easy: {
    name: 'Rookie',
    grip: 0.645,
    brake: 0.68,
    drive: 0.75,
    slip: 0.02,
    crash: 0.12,
    race: 0.3,
    react: [0.3, 0.7],
    mult: 0.7,
  },
  normal: {
    name: 'Racer',
    grip: 0.755,
    brake: 0.79,
    drive: 0.86,
    slip: 0.022,
    crash: 0.2,
    race: 0.6,
    react: [0.18, 0.45],
    mult: 1,
  },
  hard: {
    name: 'Factory',
    grip: 0.865,
    brake: 0.88,
    drive: 0.94,
    slip: 0.02,
    crash: 0.3,
    race: 0.85,
    react: [0.1, 0.3],
    mult: 1.4,
  },
  alien: {
    name: 'Alien',
    grip: 0.955,
    brake: 0.96,
    drive: 0.99,
    slip: 0.014,
    crash: 0.4,
    race: 1,
    react: [0.05, 0.2],
    mult: 1.9,
  },
};

/** The grid: rider, three-letter code, number, land and the bike they ride. */
export const RIDERS = [
  { name: 'Matteo Vieri', code: 'VIE', no: 21, land: 'ITA', bike: 'falcone', pace: 1.0 },
  { name: 'Dani Cortázar', code: 'COR', no: 8, land: 'ESP', bike: 'norrvik', pace: 0.998 },
  { name: 'Ryo Hanamura', code: 'HAN', no: 32, land: 'JPN', bike: 'tsubame', pace: 0.994 },
  { name: 'Lukas Brandl', code: 'BRA', no: 17, land: 'AUT', bike: 'kessler', pace: 0.992 },
  { name: 'Théo Marchand', code: 'MAR', no: 51, land: 'FRA', bike: 'aurelia', pace: 0.99 },
  {
    name: 'Iker Salvatierra',
    code: 'SAL',
    no: 14,
    land: 'ESP',
    bike: 'falcone',
    color: '#19a7c4',
    pace: 0.987,
  },
  { name: 'Jack Dunmore', code: 'DUN', no: 95, land: 'AUS', bike: 'kessler', color: '#0b6e63', pace: 0.984 },
  { name: 'Arjun Rathore', code: 'RAT', no: 7, land: 'IND', bike: 'aurelia', color: '#1d8a4e', pace: 0.982 },
  {
    name: 'Elias Lindqvist',
    code: 'LIN',
    no: 28,
    land: 'SWE',
    bike: 'norrvik',
    color: '#e39b16',
    pace: 0.979,
  },
  { name: 'Caio Ferraz', code: 'FER', no: 64, land: 'BRA', bike: 'tsubame', color: '#5b2fa8', pace: 0.976 },
  { name: 'Owen Hartley', code: 'HAR', no: 19, land: 'GBR', bike: 'falcone', color: '#e8d22a', pace: 0.972 },
  { name: 'Nikos Pavlou', code: 'PAV', no: 57, land: 'GRE', bike: 'aurelia', color: '#7d848b', pace: 0.968 },
];
export const MY_NO = 77;
export const BOT_NAMES = RIDERS.map((r) => r.name);

/* ---------- points, prizes ---------- */
export const POINTS = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4];
export const PLACE_COINS = [500, 380, 300, 240, 200, 170, 145, 125, 110, 95, 85, 75];
/**
 * Coins for a finished race. o: { place (1-based), laps, diff, passes, perfect, record, trial, clean, out }
 * Returns { items: [[label, coins]], total }.
 */
export function raceReward(o) {
  const items = [];
  const d = DIFFS[o.diff] || DIFFS.normal;
  const lapK = Math.max(1, o.laps || 3) / 3;
  if (o.trial) items.push(['Time attack', Math.round(60 * lapK)]);
  else
    items.push([`${ordinal(o.place)} place`, Math.round((PLACE_COINS[o.place - 1] || 50) * d.mult * lapK)]);
  if (o.passes > 0)
    items.push([`${o.passes} ${o.passes === 1 ? 'place' : 'places'} gained`, Math.min(11, o.passes) * 20]);
  if (o.clean && !o.trial) items.push(['Clean race', 80]);
  if (o.perfect) items.push(['Perfect start', 50]);
  if (o.record) items.push(['New best lap', 100]);
  return { items, total: items.reduce((s, i) => s + i[1], 0) };
}
export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/* ---------- light and country of each circuit ---------- */
export const THEMES = {
  valley: { sunDir: [-0.6, 0.42, -0.68], props: 'trees' },
  coast: { sunDir: [0.5, 0.62, -0.6], props: 'palms' },
  alps: { sunDir: [0.62, 0.55, 0.56], props: 'trees' },
  canyon: { sunDir: [-0.72, 0.4, 0.56], props: 'rocks' },
  city: { sunDir: [0.4, 0.55, 0.5], props: 'buildings', night: true },
};

/* ---------- circuits ---------- */
// pts: [x, z, radius] of every corner, in the order they are ridden (the start straight runs from the first point to
// the second); start: metres from the end of the last corner to the line; hills: [share of the lap, height in m].
export const TRACKS = [
  {
    id: 'collina',
    name: 'Collina',
    full: 'Autodromo della Collina',
    land: 'Italy',
    theme: 'valley',
    cost: 0,
    blurb: 'A long straight, fast changes of direction and two blind rights in the hills.',
    pts: [
      [0, -560, 88],
      [0, 520, 46],
      [-190, 505, 62],
      [-205, 290, 58],
      [-395, 250, 60],
      [-420, 60, 72],
      [-610, 20, 62],
      [-640, -200, 105],
      [-500, -330, 92],
      [-400, -170, 60],
      [-215, -150, 58],
      [-230, -395, 52],
      [-395, -480, 50],
      [-380, -640, 60],
      [-160, -700, 120],
    ],
    start: 520,
    names: [
      'San Lucio',
      'Lucio Due',
      'Materassi',
      'Borgo',
      'Casanova',
      'Savello',
      'Arrabbio Uno',
      'Arrabbio Due',
      'Scarpone',
      'Palagi',
      'Correnti',
      'Biondi',
      'Bucine',
      'Poggio',
      'Ultima',
    ],
    hills: [
      [0, 0],
      [0.13, 5],
      [0.3, 22],
      [0.42, 10],
      [0.55, 27],
      [0.7, 14],
      [0.86, 3],
    ],
  },
  {
    id: 'brisa',
    name: 'Costa Brisa',
    full: 'Circuito Costa Brisa',
    land: 'Portugal',
    theme: 'coast',
    cost: 800,
    blurb: 'Flat-out sweepers above the sea. Whoever is brave here is quick here.',
    pts: [
      [0, -400, 120],
      [0, 470, 105],
      [-250, 560, 135],
      [-420, 330, 34],
      [-240, 230, 60],
      [-235, 40, 95],
      [-430, -40, 150],
      [-690, 60, 60],
      [-760, -170, 40],
      [-560, -230, 85],
      [-500, -450, 130],
      [-250, -520, 90],
    ],
    start: 330,
    names: [
      'Farol',
      'Curva do Vento',
      'Gancho',
      'Areia',
      'Subida',
      'Miradouro',
      'Gaivota',
      'Cabo',
      'Descida',
      'Marginal',
      'Onda',
      'Brisa',
    ],
    hills: [
      [0, 9],
      [0.16, 4],
      [0.36, 15],
      [0.52, 8],
      [0.68, 18],
      [0.85, 6],
    ],
  },
  {
    id: 'alpen',
    name: 'Hochalp',
    full: 'Hochalpring',
    land: 'Austria',
    theme: 'alps',
    cost: 1800,
    blurb: 'Three drag strips joined by hairpins, under snowy peaks. Brakes glow here.',
    pts: [
      [0, -330, 48],
      [0, 400, 30],
      [-330, 700, 44],
      [-430, 640, 48],
      [-560, 700, 26],
      [-480, 330, 60],
      [-560, 60, 85],
      [-430, -110, 70],
      [-270, 90, 66],
      [-190, -90, 58],
      [-250, -330, 60],
    ],
    start: 230,
    names: [
      'Niedertor',
      'Almkurve',
      'Schikane',
      'Gipfel',
      'Waldeck',
      'Lauder',
      'Rindler',
      'Senke',
      'Kessel',
      'Hochtor',
      'Ziel',
    ],
    hills: [
      [0, 2],
      [0.12, 10],
      [0.32, 34],
      [0.5, 26],
      [0.7, 12],
      [0.88, 4],
    ],
  },
  {
    id: 'mesa',
    name: 'Red Mesa',
    full: 'Red Mesa Raceway',
    land: 'United States',
    theme: 'canyon',
    cost: 3500,
    blurb: 'A blind climb, then the Drop: left and right down a hillside like falling off a roof.',
    pts: [
      [0, -420, 60],
      [0, 330, 32],
      [-160, 260, 34],
      [-330, 380, 60],
      [-450, 200, 80],
      [-640, 170, 62],
      [-700, -60, 26],
      [-625, -115, 26],
      [-660, -290, 78],
      [-470, -400, 70],
      [-370, -190, 60],
      [-190, -200, 36],
      [-170, -470, 58],
    ],
    start: 240,
    names: [
      'Andrada',
      'Gulch',
      'Coyote',
      'Long Left',
      'Rahim',
      'The Drop',
      'The Drop II',
      'Rainy',
      'Dry Creek',
      'Adobe',
      'Pueblo',
      'Dusty',
      'Homestead',
    ],
    hills: [
      [0, 0],
      [0.2, 6],
      [0.36, 14],
      [0.5, 36],
      [0.535, 36],
      [0.62, 13],
      [0.8, 5],
    ],
  },
  {
    id: 'marina',
    name: 'Marina Night',
    full: 'Marina Bay Night Circuit',
    land: 'Gulf Coast',
    theme: 'city',
    cost: 6000,
    blurb: 'Under four thousand lamps, walls close, towers closer. Sparks look best here.',
    pts: [
      [0, -470, 62],
      [0, 480, 40],
      [-200, 470, 70],
      [-240, 280, 60],
      [-440, 300, 62],
      [-560, 440, 48],
      [-700, 330, 52],
      [-650, 60, 100],
      [-440, 60, 34],
      [-420, -130, 60],
      [-640, -220, 40],
      [-560, -430, 60],
      [-330, -330, 70],
      [-190, -560, 60],
    ],
    start: 400,
    names: [
      'Harbour',
      'Quay',
      'Exchange',
      'Tower',
      'Overpass',
      'Lantern',
      'Embankment',
      'Market',
      'Canal',
      'Dockyard',
      'Customs',
      'Ferry',
      'Pier',
      'Marina',
    ],
    hills: [
      [0, 0],
      [0.5, 0],
    ],
    verge: 11,
    room: 34,
    tarmac: 9,
  },
];
