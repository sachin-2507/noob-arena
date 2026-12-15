// Game data: jets, upgrades, tracks, themes and the coin economy.
// Pure data and small functions, no DOM or Three.js, so `npm test` can load it in Node.

export const HW = 11; // half the road width, in metres
export const XEDGE = 1.02; // past this (in road half-widths) a jet is on the gravel shoulder
export const XWALL = 1.22; // a jet's wing touches the wall here
export const HOVER = 1.35; // how high the jets float above the road

export const START_COINS = 500;
export const MAX_LVL = 5;

// Stats are 1–10. Each upgrade level adds 0.6 to its stat.
export const JETS = [
  {
    id: 'falcon',
    name: 'Falcon',
    cost: 0,
    blurb: 'A friendly all-rounder. Easy to fly, easy to love.',
    stats: { speed: 4, accel: 4, handling: 5, boost: 4 },
    color: '#d63b36',
    shape: { wing: 'swept', engines: 2, fins: 'twin', canards: false, len: 1 },
  },
  {
    id: 'viper',
    name: 'Viper',
    cost: 1500,
    blurb: 'Long and low. Loves straights.',
    stats: { speed: 6, accel: 5, handling: 4, boost: 5 },
    color: '#1d9e75',
    shape: { wing: 'delta', engines: 2, fins: 'single', canards: true, len: 1.12 },
  },
  {
    id: 'raptor',
    name: 'Raptor',
    cost: 3200,
    blurb: 'Quick off the line and sticks to every corner.',
    stats: { speed: 5, accel: 7, handling: 7, boost: 4 },
    color: '#ef9f27',
    shape: { wing: 'forward', engines: 2, fins: 'twin', canards: true, len: 0.95 },
  },
  {
    id: 'phantom',
    name: 'Phantom',
    cost: 6500,
    blurb: 'Stealthy, fast and hungry for boost.',
    stats: { speed: 8, accel: 6, handling: 5, boost: 7 },
    color: '#2a2d36',
    shape: { wing: 'delta', engines: 3, fins: 'twin', canards: false, len: 1.08 },
  },
  {
    id: 'nova',
    name: 'Nova X',
    cost: 12000,
    blurb: 'The top of the line. Three engines, no excuses.',
    stats: { speed: 9, accel: 8, handling: 8, boost: 8 },
    color: '#7f4fdd',
    shape: { wing: 'swept', engines: 3, fins: 'twin', canards: true, len: 1.15 },
  },
];

export const PARTS = [
  { id: 'speed', name: 'Engine', stat: 'Top speed' },
  { id: 'accel', name: 'Thrusters', stat: 'Acceleration' },
  { id: 'handling', name: 'Stabilizers', stat: 'Handling' },
  { id: 'boost', name: 'Boost tank', stat: 'Boost' },
];

export const PAINTS = [
  '#d63b36',
  '#e8642a',
  '#ef9f27',
  '#f2d43a',
  '#1d9e75',
  '#18c2d8',
  '#1d6fd6',
  '#7f4fdd',
  '#e04f8c',
  '#e8e8e8',
  '#8a9098',
  '#2a2d36',
];

/** Coins to take a part from level `lvl` to `lvl + 1`. Pricier jets have pricier parts. */
export function upgradeCost(jetIndex, lvl) {
  return Math.round(((120 + jetIndex * 90) * Math.pow(lvl + 1, 1.45)) / 10) * 10;
}

/** Stats of a jet with its upgrade levels ({ speed: 2, ... }). */
export function jetStats(jet, levels = {}) {
  const out = {};
  for (const k of Object.keys(jet.stats)) out[k] = jet.stats[k] + 0.6 * Math.min(MAX_LVL, levels[k] || 0);
  return out;
}

/** Turns 1–10 stats into the numbers the race physics uses (metres, seconds). */
export function jetPhysics(st) {
  return {
    top: 80 + st.speed * 4, // m/s
    accel: 20 + st.accel * 4, // m/s²
    steer: 1.25 + st.handling * 0.085, // road half-widths per second
    grip: 0.6 + st.handling * 0.05, // resists sliding out of corners
    boostCap: 2.4 + st.boost * 0.28, // seconds of boost in a full tank
    boostRefill: 0.045 + st.boost * 0.006, // tank fraction per second
  };
}

// Computer drivers per difficulty. ai: pace (× 96 m/s), grip: how much of the cornering grip they dare to
// use, mistakes: small slips per minute near corners, boost: how keenly they burn boost, aggro: how hard
// they attack and defend (0–1), react: launch reaction time at GO (s), spread: pace spread between bots.
export const DIFFS = {
  easy: {
    name: 'Easy',
    ai: 0.85,
    mult: 0.7,
    grip: 0.78,
    mistakes: 2.4,
    boost: 0.45,
    aggro: 0.25,
    react: [0.25, 0.6],
    spread: 0.08,
  },
  normal: {
    name: 'Normal',
    ai: 0.95,
    mult: 1,
    grip: 0.88,
    mistakes: 0.9,
    boost: 0.8,
    aggro: 0.6,
    react: [0.12, 0.35],
    spread: 0.06,
  },
  hard: {
    name: 'Hard',
    ai: 1.05,
    mult: 1.4,
    grip: 0.95,
    mistakes: 0.25,
    boost: 1,
    aggro: 0.9,
    react: [0.04, 0.2],
    spread: 0.04,
  },
};

// Driving styles for computer drivers, mixed with the difficulty. pace: × the difficulty pace, grip: ×
// cornering grip used, attack/defend: how readily they pass and block, draft: hunts slipstreams first,
// steady: fewer mistakes and less pace wobble, brake: × braking they plan for (> 1 = brakes later).
export const STYLES = [
  { id: 'aggressive', pace: 1.0, grip: 1.02, attack: 1, defend: 0.5, draft: 0.5, steady: 0.6, brake: 1.08 },
  { id: 'defensive', pace: 0.99, grip: 0.99, attack: 0.45, defend: 1, draft: 0.8, steady: 0.9, brake: 1.0 },
  { id: 'consistent', pace: 1.0, grip: 1.0, attack: 0.7, defend: 0.6, draft: 1, steady: 1, brake: 1.0 },
];

export const PLACE_COINS = [400, 280, 200, 150, 110, 80];
export const COIN_VALUE = 10;

/**
 * Coins for a finished race. o: { place (1-based), laps, diff, pickups, perfect, record, trial }
 * Returns { items: [[label, coins]], total }.
 */
export function raceReward(o) {
  const items = [];
  const d = DIFFS[o.diff] || DIFFS.normal;
  const lapK = Math.max(1, o.laps || 3) / 3;
  if (o.trial) items.push(['Time trial', Math.round(60 * lapK)]);
  else
    items.push([`${ordinal(o.place)} place`, Math.round((PLACE_COINS[o.place - 1] || 50) * d.mult * lapK)]);
  if (o.pickups) items.push(['Coins picked up', o.pickups * COIN_VALUE]);
  if (o.perfect) items.push(['Perfect start', 50]);
  if (o.record) items.push(['New best lap', 100]);
  return { items, total: items.reduce((s, i) => s + i[1], 0) };
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'],
    v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const BOT_NAMES = ['Ripple', 'Torque', 'Nova', 'Blaze', 'Zephyr', 'Comet', 'Drift', 'Vortex', 'Echo'];

// Look of each map. Colours are sRGB hex.
export const THEMES = {
  valley: {
    skyTop: '#3d72b8',
    skyHor: '#f3c89c',
    sunDir: [-0.55, 0.28, -0.78],
    sunColor: '#ffe2bd',
    sun: 2.6,
    hemi: ['#d7e6ff', '#6b5a45', 1.1],
    fog: [280, 2300],
    ground: ['#5a733a', '#4b6332', '#647f44', '#6d6a43', '#55703a', '#7a8550'],
    rock: ['#7d7466', '#6a6257', '#8d8476', '#5e7a3e'],
    hills: '#6d6a7e',
    water: '#2f6f8f',
    props: 'trees',
    clouds: true,
    lamp: '#fff1c8',
    exposure: 1,
  },
  city: {
    skyTop: '#04081a',
    skyHor: '#2d2452',
    sunDir: [0.4, 0.5, -0.6],
    sunColor: '#9fb3ff',
    sun: 0.9,
    hemi: ['#5c6ea8', '#15151d', 0.9],
    fog: [160, 1500],
    ground: ['#2a2b30', '#26272b', '#303137', '#222327', '#34353b'],
    rock: ['#5a5d66', '#4d5058', '#666a73'],
    hills: '#1c1b30',
    water: '#0f2a40',
    props: 'buildings',
    night: true,
    stars: true,
    lamp: '#ffb35c',
    wet: true,
    exposure: 1.15,
  },
  snow: {
    skyTop: '#5f8fcc',
    skyHor: '#e8eff8',
    sunDir: [0.5, 0.35, -0.7],
    sunColor: '#fff6ea',
    sun: 2.3,
    hemi: ['#e5efff', '#9aa6b5', 1.15],
    fog: [220, 1900],
    ground: ['#eef3f8', '#e2e9f1', '#f7fafc', '#d8e1eb', '#e9eff5'],
    rock: ['#8a8f99', '#a2a8b2', '#eef3f8', '#767b85'],
    hills: '#c9d6e6',
    water: '#a9d3e6',
    props: 'pines',
    clouds: true,
    snowfall: true,
    lamp: '#fff4dd',
    exposure: 0.95,
  },
  canyon: {
    skyTop: '#4a86c8',
    skyHor: '#f6d6a8',
    sunDir: [-0.3, 0.45, -0.85],
    sunColor: '#fff0d6',
    sun: 2.8,
    hemi: ['#e1ecff', '#8a4a2a', 1.05],
    fog: [300, 2400],
    ground: ['#c27445', '#b8663a', '#cf8452', '#a95d35', '#d39060'],
    rock: ['#b35a32', '#c46a3c', '#9c4c2a', '#d88a5a'],
    hills: '#b0603a',
    water: '#3d7f8f',
    props: 'cactus',
    clouds: true,
    lamp: '#fff1c8',
    exposure: 0.98,
  },
  coast: {
    skyTop: '#3f8fd8',
    skyHor: '#d4ecf7',
    sunDir: [0.6, 0.4, -0.65],
    sunColor: '#fff4e0',
    sun: 2.6,
    hemi: ['#dcefff', '#9c8a62', 1.1],
    fog: [300, 2600],
    ground: ['#dcc495', '#d2b885', '#e6cfa2', '#c9ad78', '#e0c99c'],
    rock: ['#8a7d6a', '#9b8e79', '#7a6e5d'],
    hills: '#5c8a7a',
    water: '#1f86b0',
    props: 'palms',
    clouds: true,
    ocean: true,
    lamp: '#fff1c8',
    exposure: 1,
  },
};

// Tracks. pts: corner points (x, z) of a closed loop, smoothed into a curve.
// Fractions u (0–1) mark places along the lap: elev = raised bridge [u0, u1, height],
// tunnels = [u0, u1], pads = boost pads [u, lane], coins = rows of coins [u, lane, count].
// `npm test` checks that no track crosses itself and that tunnels and bridges have room.
export const TRACKS = [
  {
    id: 'valley',
    name: 'Sunset Valley',
    theme: 'valley',
    cost: 0,
    blurb: 'Rolling fields, a river bridge and one long tunnel. The perfect first race.',
    pts: [
      [0, 0],
      [250, -30],
      [480, 40],
      [560, 260],
      [470, 470],
      [260, 520],
      [120, 420],
      [-60, 500],
      [-300, 560],
      [-480, 420],
      [-520, 180],
      [-380, 40],
      [-200, -40],
    ],
    elev: [[0.6, 0.68, 9]],
    tunnels: [[0.19, 0.27]],
    pads: [
      [0.1, 0],
      [0.33, -0.5],
      [0.5, 0.5],
      [0.74, 0],
      [0.9, -0.5],
    ],
    coins: [
      [0.06, 0.5, 6],
      [0.15, -0.4, 6],
      [0.41, 0, 6],
      [0.56, -0.5, 6],
      [0.81, 0.5, 6],
      [0.95, 0, 5],
    ],
  },
  {
    id: 'city',
    name: 'Neon City',
    theme: 'city',
    cost: 800,
    blurb: 'Night streets, glowing towers, underpasses and a flyover. Watch the tight corners.',
    pts: [
      [0, 0],
      [400, 0],
      [470, 60],
      [470, 300],
      [400, 360],
      [180, 360],
      [110, 430],
      [110, 580],
      [40, 650],
      [-250, 650],
      [-320, 580],
      [-320, 70],
      [-250, 0],
    ],
    elev: [[0.42, 0.5, 10]],
    tunnels: [
      [0.1, 0.17],
      [0.7, 0.8],
    ],
    pads: [
      [0.05, 0],
      [0.24, 0.5],
      [0.37, -0.5],
      [0.58, 0],
      [0.88, 0.5],
    ],
    coins: [
      [0.03, -0.5, 6],
      [0.2, 0, 6],
      [0.33, 0.5, 6],
      [0.46, 0, 6],
      [0.63, -0.5, 6],
      [0.92, 0, 6],
    ],
  },
  {
    id: 'snow',
    name: 'Frost Peaks',
    theme: 'snow',
    cost: 1800,
    blurb: 'Snowy pine forests, a frozen lake and the longest tunnel in the arena.',
    pts: [
      [0, 0],
      [300, 60],
      [520, -40],
      [720, 120],
      [660, 380],
      [430, 430],
      [300, 610],
      [60, 650],
      [-160, 530],
      [-120, 310],
      [-300, 210],
      [-270, 30],
    ],
    elev: [[0.79, 0.86, 12]],
    tunnels: [[0.43, 0.56]],
    pads: [
      [0.08, 0],
      [0.24, 0.5],
      [0.38, -0.5],
      [0.66, 0],
      [0.93, 0.5],
    ],
    coins: [
      [0.04, 0, 6],
      [0.16, 0.5, 6],
      [0.31, -0.5, 6],
      [0.62, 0, 6],
      [0.72, 0.5, 6],
      [0.97, -0.5, 4],
    ],
  },
  {
    id: 'canyon',
    name: 'Canyon Run',
    theme: 'canyon',
    cost: 3500,
    blurb: 'Red rock, desert heat, two tunnels through the mesas and a river gorge.',
    pts: [
      [0, 0],
      [350, 0],
      [600, 150],
      [640, 420],
      [430, 530],
      [300, 370],
      [110, 410],
      [-130, 600],
      [-450, 520],
      [-430, 250],
      [-250, 170],
      [-170, 30],
    ],
    elev: [[0.45, 0.53, 11]],
    tunnels: [
      [0.17, 0.25],
      [0.69, 0.76],
    ],
    pads: [
      [0.06, 0],
      [0.3, -0.5],
      [0.4, 0.5],
      [0.6, 0],
      [0.85, -0.5],
    ],
    coins: [
      [0.03, 0.5, 6],
      [0.12, -0.5, 6],
      [0.35, 0, 6],
      [0.57, 0.5, 6],
      [0.81, 0, 6],
      [0.93, -0.5, 6],
    ],
  },
  {
    id: 'coast',
    name: 'Palm Coast',
    theme: 'coast',
    cost: 6000,
    blurb: 'An island loop with palm trees, a lagoon bridge and a tunnel under the cliffs.',
    pts: [
      [0, 0],
      [300, -80],
      [600, -20],
      [710, 200],
      [570, 390],
      [310, 330],
      [190, 490],
      [-100, 540],
      [-390, 430],
      [-440, 170],
      [-260, 40],
    ],
    elev: [[0.31, 0.4, 8]],
    tunnels: [[0.73, 0.81]],
    pads: [
      [0.08, 0.5],
      [0.22, -0.5],
      [0.46, 0],
      [0.6, 0.5],
      [0.88, -0.5],
    ],
    coins: [
      [0.04, 0, 6],
      [0.15, 0.5, 6],
      [0.27, -0.5, 6],
      [0.52, 0, 6],
      [0.67, -0.5, 6],
      [0.92, 0.5, 6],
    ],
  },
];
