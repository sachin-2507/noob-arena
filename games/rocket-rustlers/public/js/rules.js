// What everything in the game is worth: guns, pickups, modes, who you can be. No graphics in here: the room's server
// and the tests read it too.

/* kind: ball (flies straight, a little drop), rocket, dart (heavy, drops), flame (short reach), arc (lightning that
   finds whoever is near the aim). rate: shots a second. spread: radians. view: how far the camera pulls back. */
export const GUNS = [
  { id: 'shovel', name: 'Shovel', kind: 'melee', dmg: 45, rate: 2.1, reach: 1.7, view: 1 },
  { id: 'sixgun', name: 'Six-Shooter', kind: 'ball', dmg: 24, rate: 3.6, mag: 6, spare: 48, reload: 1.15, speed: 66, spread: 0.018, kick: 0.9, view: 1, life: 1.1 },
  { id: 'pepper', name: 'Pepperbox', kind: 'ball', dmg: 11.5, rate: 9.5, mag: 18, spare: 90, reload: 1.3, speed: 58, spread: 0.055, kick: 0.45, view: 1, auto: 1, life: 0.9 },
  { id: 'lever', name: 'Lever Repeater', kind: 'ball', dmg: 34, rate: 2.5, mag: 9, spare: 36, reload: 1.7, speed: 88, spread: 0.008, kick: 1.1, view: 1.16, auto: 1, life: 1.2 },
  { id: 'coach', name: 'Coach Gun', kind: 'ball', dmg: 12, rate: 2.2, mag: 2, spare: 20, reload: 1.35, speed: 56, spread: 0.15, pellets: 9, kick: 3.2, view: 1, life: 0.32 },
  { id: 'crank', name: 'Crank Gun', kind: 'ball', dmg: 9.5, rate: 14, mag: 70, spare: 140, reload: 2.5, speed: 64, spread: 0.075, kick: 0.5, view: 1.08, auto: 1, spin: 0.45, heavy: 1, life: 1 },
  { id: 'longtom', name: 'Long Tom', kind: 'ball', dmg: 82, rate: 0.85, mag: 3, spare: 12, reload: 2.1, speed: 150, spread: 0.001, kick: 3, view: 1.7, life: 1.1, heavy: 1 },
  { id: 'whistler', name: 'Whistler', kind: 'rocket', dmg: 88, blast: 3.4, rate: 1.1, mag: 3, spare: 9, reload: 2.2, speed: 27, spread: 0.02, kick: 2.4, view: 1.2, life: 3, heavy: 1 },
  { id: 'boiler', name: 'Boiler Burner', kind: 'flame', dmg: 5.2, rate: 20, mag: 90, spare: 90, reload: 2, speed: 17, spread: 0.12, kick: 0.12, view: 1, auto: 1, life: 0.42 },
  { id: 'coil', name: 'Storm Coil', kind: 'arc', dmg: 9, rate: 10, mag: 50, spare: 100, reload: 1.9, reach: 9.5, spread: 0.42, kick: 0.1, view: 1, auto: 1 },
  { id: 'harpoon', name: 'Harpoon', kind: 'dart', dmg: 74, rate: 1, mag: 1, spare: 12, reload: 1.05, speed: 44, spread: 0.004, kick: 2.4, view: 1.14, life: 2.2, drop: 13, shove: 11 },
]; // prettier-ignore
export const GUN = Object.fromEntries(GUNS.map((g, i) => [g.id, i]));

// what can lie at a gun spot, and how often
export const LOOT = [
  [GUN.pepper, 3], [GUN.lever, 4], [GUN.coach, 4], [GUN.crank, 2.2], [GUN.longtom, 1.8],
  [GUN.whistler, 1.6], [GUN.boiler, 2.2], [GUN.coil, 2], [GUN.harpoon, 2.4],
]; // prettier-ignore
// the other things to pick up (numbers from 100 up, so one number says what lies there)
export const CANTEEN = 100; // health
export const TINVEST = 101; // armour
export const BUNDLE = 102; // dynamite
export const TANK = 103; // fuel that does not run out for a while
export const EXTRA = {
  [CANTEEN]: 'Canteen',
  [TINVEST]: 'Tin Vest',
  [BUNDLE]: 'Dynamite',
  [TANK]: 'Big Tank',
};

export const HP = 100;
export const VEST = 50;
export const TNT = { dmg: 98, blast: 4, fuse: 1.9, max: 4, start: 2 };
export const TANK_S = 9;
export const RESPAWN_MS = 2600;
export const ITEM_MS = 13000;
export const SAFE_MS = 1800; // nobody can hurt you just after you come back

export const MODES = [
  { id: 'shootout', name: 'Shootout', line: 'Every rustler for themselves. First to 20 wins.', teams: false, goal: 20, secs: 300 },
  { id: 'posse', name: 'Posse War', line: 'Two posses. First to 40 takedowns wins.', teams: true, goal: 40, secs: 360 },
  { id: 'gold', name: 'Gold Rush', line: 'Grab the gold in the middle and fly it home to your own wagon. First to 5.', teams: true, goal: 5, secs: 420 },
  { id: 'holdout', name: 'Holdout', line: 'Bandits come in waves, more every time. How long can your posse last?', teams: true, goal: 0, secs: 0 },
]; // prettier-ignore

export const WHO = [
  {
    id: 'marigold',
    name: 'Marigold Pike',
    line: 'Robbed the same train twice. Got a ticket the second time.',
  },
  { id: 'boone', name: 'Boone Tallow', line: 'Blacksmith by day. Also by night. Very tired.' },
  { id: 'juniper', name: 'Juniper Vance', line: 'Built the first rocket pack out of a stove.' },
  { id: 'ezra', name: 'Ezra Flint', line: 'Never lost a duel he turned up to.' },
  { id: 'opal', name: 'Opal Reyes', line: 'Reads maps, minds and other people’s letters.' },
  { id: 'silas', name: 'Silas Crane', line: 'The undertaker. Says business is picking up.' },
  { id: 'hattie', name: 'Hattie Moon', line: 'Hunts by starlight, sleeps through breakfast.' },
  { id: 'finch', name: 'Coyote Finch', line: 'Raised by a mule. Kicks like one too.' },
];
export const BANDITS = ['Snaggle', 'Two-Boots', 'Gus', 'Mumbles', 'Lefty', 'Pickles', 'Rusty', 'Beans', 'Stumpy', 'Moss']; // prettier-ignore

/** One of LOOT, by a random number 0..1. */
export function lootAt(r) {
  let t = 0;
  for (const [, w] of LOOT) t += w;
  r *= t;
  for (const [g, w] of LOOT) if ((r -= w) < 0) return g;
  return LOOT[0][0];
}
