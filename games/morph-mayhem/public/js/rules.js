/* Game data and small pure rules (no 3D here, so the tests can load this file on its own). */

// Kiro and the creature forms. hp = form health, spd = run speed (m/s),
// combo = damage of each hit in the attack chain, power = special move.
const FORMS = {
  kiro: {
    name: 'Kiro',
    hp: 100,
    spd: 7.5,
    radius: 0.45,
    height: 1.6,
    combo: [6, 6, 10],
    reach: 1.7,
    power: null,
    color: '#ff8a2a',
  },
  magmaw: {
    name: 'Magmaw',
    tag: 'Lava crocodile',
    hp: 230,
    spd: 8,
    radius: 0.85,
    height: 2.4,
    combo: [15, 15, 28],
    reach: 2.6,
    power: { name: 'Lava Slam', cd: 4, dmg: 42, radius: 7.5 },
    color: '#ff5a1f',
    blurb: 'Fire punches. Lava Slam hits everything around you and knocks it up.',
  },
  zippit: {
    name: 'Zippit',
    tag: 'Lightning gecko',
    hp: 150,
    spd: 15,
    radius: 0.5,
    height: 1.2,
    combo: [9, 9, 9, 16],
    reach: 2,
    power: { name: 'Bolt Dash', cd: 2.2, dmg: 32, dist: 15 },
    color: '#ffe23a',
    blurb: 'Super fast claws and a double jump. Bolt Dash zaps everything in a line.',
  },
  boulderback: {
    name: 'Boulderback',
    tag: 'Rock tortoise',
    hp: 340,
    spd: 6.2,
    radius: 1.05,
    height: 2.6,
    combo: [26, 34],
    reach: 2.9,
    power: { name: 'Cannonball', cd: 5, dmg: 38, time: 2.2 },
    color: '#9aa7b8',
    blurb: 'Slow but huge. Smashes robot shields. Hold Dodge to block, Cannonball rolls over everything.',
    breaksShields: true,
  },
};
const FORM_IDS = ['magmaw', 'zippit', 'boulderback'];
const FORM_TIME = 30; // seconds a form lasts
const RECHARGE = 10; // seconds for the Morphband to recharge after turning back

// Scrapbot types.
const BOTS = {
  grunt: { name: 'Scrapbot', hp: 44, spd: 4.4, dmg: 8, range: 1.7, radius: 0.55, score: 100 },
  zapper: { name: 'Zapper', hp: 32, spd: 3.6, dmg: 10, range: 13, radius: 0.5, score: 150 },
  shield: { name: 'Shieldbot', hp: 80, spd: 3.2, dmg: 12, range: 1.9, radius: 0.7, score: 250, shield: true },
};
const BOSS = { name: 'Junk Titan', hp: 1500, radius: 2.6, score: 5000 };

// The level: waves of robots, then the boss. unlock = form unlocked before the wave starts.
const WAVES = [
  { title: 'Wave 1', tip: 'Smash the Scrapbots!', bots: { grunt: 6 } },
  { title: 'Wave 2', tip: 'Zappers shoot from far away. Dodge the bolts!', bots: { grunt: 5, zapper: 3 } },
  {
    title: 'Wave 3',
    tip: 'Shieldbots block hits from the front. Boulderback breaks shields!',
    unlock: 'boulderback',
    bots: { grunt: 4, zapper: 2, shield: 3 },
  },
  { title: 'Boss', tip: 'Jump over the stomp waves, then hit the glowing core!', boss: true },
];

// Is a hit blocked by a Shieldbot's shield? Shields cover the front 110°.
// (fx,fz) = direction the bot faces, (hx,hz) = direction from the bot to the attacker.
function shieldBlocks(bot, attacker, hx, hz, kind) {
  if (!bot.shieldUp) return false;
  if (FORMS[attacker] && FORMS[attacker].breaksShields) return false;
  if (kind === 'slam' || kind === 'dash') return false; // shock waves and lightning go around it
  const l = Math.hypot(hx, hz) || 1;
  const dot = (Math.sin(bot.yaw) * hx + Math.cos(bot.yaw) * hz) / l;
  return dot > Math.cos((55 * Math.PI) / 180);
}

// Damage after the boss's weak spot (open core) and the combo bonus.
function hitDamage(base, { coreOpen = false, combo = 0 } = {}) {
  let d = base * (coreOpen ? 2 : 1);
  d *= 1 + Math.min(combo, 30) * 0.01;
  return Math.round(d);
}

// Stars at the end: 3 for a fast clear with few knock-outs of Kiro.
function starsFor(seconds, falls) {
  let s = 1;
  if (seconds < 420) s++;
  if (seconds < 300 && falls === 0) s++;
  return s;
}

// How many robots a wave has in total.
const waveCount = (w) => (w.boss ? 1 : Object.values(w.bots).reduce((a, b) => a + b, 0));
