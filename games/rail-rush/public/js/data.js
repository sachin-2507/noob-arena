// Pure constants, biomes, runners, hoverboards, upgrades and missions for Rail Rush.
// Kept free of DOM and Three.js so unit tests can import it directly.

export const LANE_W = 3.2;
export const LANES = [-LANE_W, 0, LANE_W];

export const BASE_SPEED = 24;
export const MAX_SPEED = 54;

export const GRAVITY = 56;
export const JUMP_VEL = 18.8;
export const SNEAKER_JUMP_VEL = 25.5;
export const FAST_DROP_VEL = -38;

export const TRAIN_H = 3.2;
export const TRAIN_LEN = 18;
export const RAMP_LEN = 7.5;
export const LOW_BARRIER_H = 1.45;
export const HIGH_BARRIER_BOT = 1.45;
export const HIGH_BARRIER_TOP = 3.4;

export const PLAYER_H = 1.9;
export const ROLL_H = 0.85;
export const ROLL_DUR = 0.62;
export const COYOTE_DUR = 0.09;

export const CHUNK_LEN = 56;

export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_DUR = 7.5;
export const GRAVITY_DUR = 14;
export const HOVERBOARD_DUR = 18;
export const STUMBLE_DUR = 6.5;

export const BIOMES = [
  {
    id: 'sunset',
    name: 'Sunset Yards',
  },
  {
    id: 'neon',
    name: 'City Subway',
  },
  {
    id: 'sky',
    name: 'Meridian Bridge',
  },
];

export const RUNNERS = [
  {
    id: 'kai',
    name: 'Kai',
    title: 'street skater',
    cost: 0,
    perk: 'Balanced all-rounder',
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'free runner',
    cost: 250,
    perk: '15% more Overdrive from close calls',
    closeCallBonus: 0.15,
  },
  {
    id: 'blaze',
    name: 'Blaze',
    title: 'the punk',
    cost: 500,
    perk: 'Overdrive lasts 2 s longer',
    overdriveBonus: 2,
  },
  {
    id: 'bolt',
    name: 'Bolt',
    title: 'night courier',
    cost: 900,
    perk: 'Coins are worth 20% more',
    coinBonus: 0.2,
  },
];

export const BOARDS = [
  {
    id: 'classic',
    name: 'Pulse Board',
    cost: 0,
    color: 0x86dcff,
    desc: 'Shields one crash with a shockwave.',
  },
  {
    id: 'plasma',
    name: 'Plasma Wing',
    cost: 300,
    color: 0xff6a3c,
    desc: 'Wider shockwave blast clears more trains.',
    blastRadius: 28,
  },
  {
    id: 'magneto',
    name: 'Mag-Glider',
    cost: 600,
    color: 0xffbf47,
    desc: 'Pulls nearby coins while riding.',
    builtInMagnet: 5.5,
  },
  {
    id: 'hyper',
    name: 'Hyper Warp',
    cost: 1000,
    color: 0x6fe08f,
    desc: '+25% faster Overdrive charge.',
    chargeBoost: 0.25,
  },
];

export const UPGRADES = [
  { id: 'magnet', name: 'Coin Magnet', desc: 'Pulls coins from all 3 lanes', base: 8, step: 2.5 },
  { id: 'jetpack', name: 'Jetpack', desc: 'Fly above trains through coin streams', base: 7, step: 2 },
  {
    id: 'sneakers',
    name: 'Super Sneakers',
    desc: 'High jump + extra Overdrive on vaults',
    base: 9,
    step: 2.5,
  },
  { id: 'mult', name: '2× Multiplier', desc: 'Doubles score gain while active', base: 10, step: 3 },
];

export const MAX_UPGRADE_LVL = 5;

export const MISSION_TEMPLATES = [
  { event: 'coins', label: (t) => `Collect ${t} coins`, targets: [60, 140, 260], reward: 120 },
  { event: 'close_call', label: (t) => `Pull off ${t} Close Calls`, targets: [3, 6, 10], reward: 160 },
  { event: 'roof', label: (t) => `Run on ${t} train roofs`, targets: [4, 8, 14], reward: 140 },
  { event: 'portal', label: (t) => `Enter ${t} Gravity Portals`, targets: [1, 2, 3], reward: 180 },
  { event: 'smash', label: (t) => `Smash ${t} obstacles in Overdrive`, targets: [4, 8, 15], reward: 200 },
  { event: 'distance', label: (t) => `Run ${t}m in a single run`, targets: [400, 900, 1500], reward: 170 },
];
