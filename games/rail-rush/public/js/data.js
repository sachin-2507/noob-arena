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
    skyTop: 0x261248,
    skyBot: 0xff7b4b,
    fog: 0x5c2751,
    ground: 0x2a2238,
    railGlow: 0xffb347,
    building: 0x3b264e,
    accent: 0xff8c42,
  },
  {
    id: 'neon',
    name: 'Neon Subway',
    skyTop: 0x070a1f,
    skyBot: 0x1e1348,
    fog: 0x100c2d,
    ground: 0x15182d,
    railGlow: 0x00f0ff,
    building: 0x181c38,
    accent: 0xff2e93,
  },
  {
    id: 'sky',
    name: 'Sky Bridge',
    skyTop: 0x16499e,
    skyBot: 0x6ce5ff,
    fog: 0x3d88d6,
    ground: 0x2b3954,
    railGlow: 0xffe047,
    building: 0x355078,
    accent: 0x4dffb8,
  },
];

export const RUNNERS = [
  {
    id: 'kai',
    name: 'Kai',
    title: 'Street Skater',
    cost: 0,
    jacket: 0xff4f8b,
    pants: 0x1f2b4d,
    skin: 0xf4c29f,
    hair: 0x24192b,
    cap: 0x00e5ff,
    shoes: 0xffd23f,
    perk: 'Balanced all-rounder',
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'Cyber Ninja',
    cost: 250,
    jacket: 0x7b3cff,
    pants: 0x141526,
    skin: 0xecc1a1,
    hair: 0x00f0ff,
    cap: 0xff2e93,
    shoes: 0x00f0ff,
    perk: '+15% Overdrive from Close Calls',
    closeCallBonus: 0.15,
  },
  {
    id: 'blaze',
    name: 'Blaze',
    title: 'Neon Punk',
    cost: 500,
    jacket: 0xff7b29,
    pants: 0x281e32,
    skin: 0xc98a63,
    hair: 0xffd23f,
    cap: 0xff3b5c,
    shoes: 0x4dffb8,
    perk: '+2s Overdrive duration',
    overdriveBonus: 2,
  },
  {
    id: 'bolt',
    name: 'Bolt',
    title: 'Astro Bot',
    cost: 900,
    jacket: 0x38e8ff,
    pants: 0x27344d,
    skin: 0xd9ecff,
    hair: 0x122238,
    cap: 0xffd23f,
    shoes: 0xff4f8b,
    perk: '+20% Coin value',
    coinBonus: 0.2,
  },
];

export const BOARDS = [
  {
    id: 'classic',
    name: 'Pulse Board',
    cost: 0,
    color: 0x00e5ff,
    trim: 0xffd23f,
    desc: 'Shields one crash with a shockwave.',
  },
  {
    id: 'plasma',
    name: 'Plasma Wing',
    cost: 300,
    color: 0xff4f8b,
    trim: 0x00f0ff,
    desc: 'Wider shockwave blast clears more trains.',
    blastRadius: 28,
  },
  {
    id: 'magneto',
    name: 'Mag-Glider',
    cost: 600,
    color: 0xffd23f,
    trim: 0x7b3cff,
    desc: 'Pulls nearby coins while riding.',
    builtInMagnet: 5.5,
  },
  {
    id: 'hyper',
    name: 'Hyper Warp',
    cost: 1000,
    color: 0x4dffb8,
    trim: 0xff2e93,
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
