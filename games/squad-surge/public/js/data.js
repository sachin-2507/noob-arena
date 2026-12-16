// Game data: heroes and their powers, enemies, missions. Pure (no Three.js).
// Field NAMES are a contract between modules (see SPEC.md): tune the numbers freely, but do not rename
// or remove fields without updating every module that reads them.

export const MAX_PLAYERS = 4; // heroes in a mission; empty slots are bots
export const GRAVITY = 24; // m/s² (a touch heavier than real, for snappy jumps)
export const HERO_TICK = 1 / 20; // each client sends its own hero 20 times a second
export const SNAP_TICK = 1 / 15; // the host sends the world (enemies, objective) 15 times a second
export const REVIVE_TIME = 3; // seconds an ally holds interact next to a downed hero
export const DOWN_TIME = 25; // seconds a downed hero can wait for a revive before respawning
export const ULT_MAX = 100; // ultimate charge; filled by dealing damage (1 per 4 dmg) and over time
export const COMBO_LIFTED_MULT = 2; // lifted (Gravia) or stunned (Morph roar) enemies take this much more

// A power: id, name, cd (cooldown s), and kind-specific numbers. `key` is which button: 'attack', 'p1',
// 'p2' or 'ult'. `fx` names the visual effect that hero-models.js plays (see SPEC.md "fx kinds").
export const HEROES = {
  volt: {
    id: 'volt',
    name: 'Volt',
    role: 'Speed · Lightning',
    tagline: 'Faster than a storm front. Hits like one, too.',
    color: '#3fb8ff', // suit accent / energy colour
    suit: { base: '#1f56c4', trim: '#c4ccd6', accent: '#4fd0ff', under: '#10151f' },
    hp: 220,
    speed: 7.2, // m/s run
    sprint: 12.5, // m/s sprint
    jump: 9.5, // m/s jump impulse
    canFly: false,
    glide: false,
    powers: {
      attack: {
        id: 'shockFist',
        name: 'Shock Fists',
        key: 'attack',
        combo: [14, 14, 26],
        reach: 2.4,
        rate: 0.32,
        fx: 'voltPunch',
      },
      p1: {
        id: 'arcDash',
        name: 'Arc Dash',
        key: 'p1',
        cd: 5,
        dmg: 45,
        dist: 14,
        width: 2.2,
        fx: 'voltDash',
      },
      p2: {
        id: 'chainBolt',
        name: 'Chain Lightning',
        key: 'p2',
        cd: 8,
        dmg: 60,
        range: 22,
        jumps: 5,
        jumpRange: 9,
        falloff: 0.85,
        fx: 'voltChain',
      },
      ult: {
        id: 'overload',
        name: 'Overload',
        key: 'ult',
        dur: 7,
        radius: 9,
        dps: 55,
        speedMult: 1.4,
        fx: 'voltStorm',
      },
    },
    passive: 'Sprints faster than anyone. Chain Lightning deals double damage to lifted enemies.',
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    role: 'Shields · Protection',
    tagline: 'Hard light, harder will. Nothing gets past.',
    color: '#ffb02e',
    suit: { base: '#c07a1c', trim: '#3c3f45', accent: '#ffb02e', under: '#1a1714' },
    hp: 360,
    speed: 6.0,
    sprint: 9.0,
    jump: 8.5,
    canFly: false,
    glide: false,
    powers: {
      attack: {
        id: 'shieldBash',
        name: 'Shield Bash',
        key: 'attack',
        combo: [20, 20, 38],
        reach: 2.6,
        rate: 0.42,
        knock: 6,
        fx: 'bulwarkBash',
      },
      p1: {
        id: 'barrier',
        name: 'Barrier Wall',
        key: 'p1',
        cd: 12,
        dur: 8,
        width: 9,
        height: 4,
        hp: 600,
        fx: 'bulwarkWall',
      },
      p2: {
        id: 'groundSlam',
        name: 'Ground Slam',
        key: 'p2',
        cd: 9,
        dmg: 55,
        radius: 8,
        lift: 4,
        stun: 1.2,
        fx: 'bulwarkSlam',
      },
      ult: {
        id: 'aegis',
        name: 'Aegis Dome',
        key: 'ult',
        dur: 8,
        radius: 10,
        dmgTaken: 0.35,
        hps: 22,
        fx: 'bulwarkDome',
      },
    },
    passive: 'Takes 25% less damage. Blocks shots from the front while attacking.',
    armor: 0.25,
  },
  gravia: {
    id: 'gravia',
    name: 'Gravia',
    role: 'Gravity · Control',
    tagline: 'Weight is a suggestion. She decides what falls.',
    color: '#b46bff',
    suit: { base: '#5a2fae', trim: '#c2c4d0', accent: '#c27bff', under: '#15111f' },
    hp: 230,
    speed: 6.6,
    sprint: 10.0,
    jump: 10.5,
    canFly: false,
    glide: true, // hold jump in the air to hover/glide
    powers: {
      attack: {
        id: 'gravPulse',
        name: 'Graviton Pulse',
        key: 'attack',
        dmg: 16,
        range: 40,
        rate: 0.28,
        speed: 70,
        fx: 'graviaPulse',
      },
      p1: {
        id: 'lift',
        name: 'Lift',
        key: 'p1',
        cd: 9,
        radius: 6,
        range: 30,
        dur: 3.2,
        height: 4,
        fx: 'graviaLift',
      },
      p2: {
        id: 'hurl',
        name: 'Hurl',
        key: 'p2',
        cd: 6,
        dmg: 90,
        radius: 4,
        range: 28,
        speed: 45,
        fx: 'graviaHurl',
      },
      ult: {
        id: 'singularity',
        name: 'Singularity',
        key: 'ult',
        dur: 5,
        radius: 14,
        pull: 14,
        dps: 70,
        range: 30,
        fx: 'graviaHole',
      },
    },
    passive: 'Hovers by holding jump. Hurl throws the nearest car or lifted enemies.',
  },
  morph: {
    id: 'morph',
    name: 'Morph',
    role: 'Shapeshifter · Brawler',
    tagline: 'One body, many answers. Most of them have teeth.',
    color: '#3dff8f',
    suit: { base: '#1f7a45', trim: '#25282c', accent: '#3dff8f', under: '#0f1611' },
    hp: 260,
    speed: 6.8,
    sprint: 11.0,
    jump: 10,
    canFly: false,
    glide: false,
    powers: {
      attack: {
        id: 'claw',
        name: 'Rend',
        key: 'attack',
        combo: [16, 16, 30],
        reach: 2.5,
        rate: 0.34,
        fx: 'morphClaw',
      },
      // Beast form: toggle. While a beast: hp x1.6 (current hp scales too), melee dmg x1.5, speed x1.1, bigger.
      p1: {
        id: 'beast',
        name: 'Beast Form',
        key: 'p1',
        cd: 4,
        hpMult: 1.6,
        dmgMult: 1.5,
        speedMult: 1.1,
        fx: 'morphShift',
      },
      // Raptor: turns into a bird and flies for dur seconds; attack while flying = dive bomb.
      p2: {
        id: 'raptor',
        name: 'Raptor Flight',
        key: 'p2',
        cd: 12,
        dur: 6,
        flySpeed: 16,
        diveDmg: 70,
        diveRadius: 5,
        fx: 'morphRaptor',
      },
      ult: {
        id: 'roar',
        name: 'Primal Roar',
        key: 'ult',
        radius: 14,
        stun: 3,
        buffDur: 8,
        buffDmg: 1.3,
        fx: 'morphRoar',
      },
    },
    passive: 'Heals 3% of max health on every takedown.',
  },
};
export const HERO_IDS = Object.keys(HEROES);

// Enemies (run by the host's simulation). `ranged` ones shoot projectiles of type `shot`.
export const ENEMIES = {
  drone: {
    id: 'drone',
    name: 'Hunter Drone',
    hp: 60,
    speed: 9,
    flying: true,
    hover: 6, // metres above ground
    radius: 0.7,
    height: 0.8,
    ranged: true,
    shot: 'laser',
    range: 28,
    fireRate: 1.4, // seconds between shots
    dmg: 9,
    score: 10,
  },
  trooper: {
    id: 'trooper',
    name: 'Sentinel Trooper',
    hp: 110,
    speed: 4.2,
    flying: false,
    radius: 0.5,
    height: 2.1,
    ranged: true,
    shot: 'plasma',
    range: 30,
    fireRate: 1.5,
    burst: 3,
    dmg: 6,
    score: 15,
  },
  brute: {
    id: 'brute',
    name: 'Ravager Brute',
    hp: 420,
    speed: 3.6,
    charge: { speed: 15, dist: 18, cd: 7, dmg: 40 },
    flying: false,
    radius: 1.2,
    height: 3.4,
    ranged: false,
    range: 3.2,
    fireRate: 1.6,
    dmg: 28,
    score: 40,
  },
  bomber: {
    id: 'bomber',
    name: 'Seeker Mine',
    hp: 40,
    speed: 11,
    flying: false,
    radius: 0.45,
    height: 0.7,
    ranged: false,
    range: 2.2, // explodes when this close
    explode: { radius: 5, dmg: 45 },
    fireRate: 0,
    dmg: 45,
    score: 8,
  },
  titan: {
    id: 'titan',
    name: 'WARDEN-9 Titan',
    boss: true,
    hp: 16000, // scaled by players: hp * (0.55 + 0.15 * heroes)
    speed: 3.2,
    flying: false,
    radius: 3.2,
    height: 11,
    ranged: true,
    shot: 'rocket',
    range: 60,
    fireRate: 2.6,
    dmg: 22,
    score: 1000,
    // Phases by hp fraction. Attacks: 'stomp' (AoE shockwave), 'rockets' (volley), 'beam' (sweeping
    // laser), 'summon' (spawns drones/troopers), 'charge'. Below 0.33 hp it enrages (faster, more).
    phases: [
      { at: 1.0, attacks: ['rockets', 'stomp'] },
      { at: 0.66, attacks: ['rockets', 'stomp', 'beam', 'summon'] },
      { at: 0.33, attacks: ['rockets', 'stomp', 'beam', 'summon', 'charge'], enraged: true },
    ],
  },
};
export const SHOTS = {
  laser: { speed: 55, radius: 0.25, life: 1.5 },
  plasma: { speed: 38, radius: 0.3, life: 2 },
  rocket: { speed: 26, radius: 0.5, life: 4, splash: 4, homing: 0.8 },
};

// Missions. `area` names a place the city layout provides (layout.areas[area], see SPEC.md).
// Objective types:
//   waves:   defeat every wave in `waves`.
//   destroy: destroy the `targets` objects at layout.areas[area].targets (hp each) while `waves` loop.
//   defend:  keep the object at layout.areas[area].defend alive (hp) for `time` seconds while `waves` loop.
//   boss:    defeat `boss`; `waves` are the adds it calls in with 'summon'.
// A wave: list of [enemyType, count]. Enemies spawn at layout.areas[area].spawns, spread over ~4 s.
// Enemy counts scale with heroes: count * (0.6 + 0.2 * heroes), rounded, at least 1.
export const MISSIONS = [
  {
    id: 'nightfall',
    name: 'Nightfall',
    brief: 'Hunter drones are sweeping Downtown. Clear the plaza before they lock the district down.',
    area: 'plaza',
    objective: { type: 'waves' },
    waves: [
      [
        ['drone', 4],
        ['trooper', 3],
      ],
      [
        ['trooper', 6],
        ['bomber', 4],
      ],
      [
        ['drone', 5],
        ['trooper', 5],
        ['brute', 1],
      ],
    ],
    music: 'tense',
  },
  {
    id: 'blackout',
    name: 'Blackout',
    brief: 'They are draining the grid. Destroy the four relay pylons before the city goes dark.',
    area: 'grid',
    objective: { type: 'destroy', hp: 3000 }, // per pylon, scaled like boss hp
    waves: [
      [
        ['trooper', 4],
        ['drone', 3],
      ],
      [
        ['bomber', 5],
        ['trooper', 3],
      ],
      [
        ['brute', 1],
        ['drone', 4],
      ],
    ],
    music: 'tense',
  },
  {
    id: 'lastline',
    name: 'Last Line',
    brief: 'Civilians are boarding the evac transport. Hold the line for two minutes.',
    area: 'evac',
    objective: { type: 'defend', hp: 3000, time: 120 },
    waves: [
      [
        ['trooper', 5],
        ['bomber', 3],
      ],
      [
        ['drone', 6],
        ['brute', 1],
      ],
      [
        ['trooper', 6],
        ['bomber', 4],
        ['brute', 1],
      ],
    ],
    music: 'action',
  },
  {
    id: 'titanfall',
    name: 'Iron Titan',
    brief: 'WARDEN-9 is walking through the financial district. Bring it down.',
    area: 'arena',
    objective: { type: 'boss' },
    boss: 'titan',
    waves: [
      [['drone', 4]],
      [
        ['trooper', 4],
        ['bomber', 3],
      ],
    ],
    music: 'boss',
  },
];
export const missionById = (id) => MISSIONS.find((m) => m.id === id) || MISSIONS[0];

/** How many of an enemy a wave spawns for this many heroes in the mission. */
export const scaledCount = (count, heroes) => Math.max(1, Math.round(count * (0.6 + 0.2 * heroes)));
/** Boss hp for this many heroes. */
export const bossHp = (base, heroes) => Math.round(base * (0.55 + 0.15 * heroes));

/** Stars for a finished mission: 1 for winning, +1 if no hero stayed down, +1 under par time. */
export const PAR_TIME = { nightfall: 240, blackout: 300, lastline: 150, titanfall: 360 };
export function missionStars({ won, downs, time, missionId }) {
  if (!won) return 0;
  return 1 + (downs === 0 ? 1 : 0) + (time <= (PAR_TIME[missionId] || 300) ? 1 : 0);
}
