// The rules of Chameleon Hide as plain functions and tables (no DOM, no three.js), so Node tests can import them.

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

/** The short way round from angle a to angle b, in radians. */
export function angleDiff(a, b) {
  const d = (((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return d - Math.PI;
}
export const dampAngle = (a, b, rate, dt) => a + angleDiff(a, b) * (1 - Math.exp(-rate * dt));

export function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy: the same order in every browser for the same random numbers. */
export function shuffle(list, rnd = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = (rnd = Math.random) =>
  Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(rnd() * CODE_CHARS.length)]).join('');

export const cleanCode = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);

export const cleanName = (s) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14);

export const cleanChat = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/* ---------- colours (0..1) ---------- */

export function rgbToHex(r, g, b) {
  const c = (v) =>
    Math.round(clamp(v, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** '#1a2b3c' or '1a2b3c' to [r, g, b], or null when it is not a colour. */
export function hexToRgb(hex) {
  const m = String(hex || '')
    .trim()
    .match(/^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** RGB to HSV; a grey keeps the hue it is given, so dragging a colour to black and back does not turn it red. */
export function rgbToHsv(r, g, b, keepHue = 0) {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = keepHue;
  if (d > 1e-5) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, max > 1e-5 ? d / max : 0, max];
}

export function hsvToRgb(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/* ---------- what a room can be set to ---------- */

export const MAX_PLAYERS = 10;

export const BODY_TYPES = [
  { id: 'standard', name: 'Standard' },
  { id: 'cube', name: 'Cube' },
  { id: 'plump', name: 'Plump' },
  { id: 'macho', name: 'Macho' },
  { id: 'octopus', name: 'Octopus' },
  { id: 'polygon', name: 'Polygon' },
];

export const SIZES = [
  { id: 0.5, name: 'Petit' },
  { id: 1, name: '1.0x' },
  { id: 1.4, name: '1.4x' },
  { id: 1.7, name: '1.7x' },
];

export const MODES = [
  {
    id: 'basic',
    name: 'Basic',
    lines: ['Split into hunters and chameleons.', 'Hide until the end to win.'],
    waitLabel: 'Hunter wait time',
  },
  {
    id: 'infection',
    name: 'Infection',
    lines: ['If you get caught, you become a hunter.', 'Hide until the end to win.'],
    waitLabel: 'Hunter wait time',
  },
  {
    id: 'double',
    name: 'Double',
    lines: ['Everyone hides at the start.', 'Then everyone hunts. Find the most to win.'],
    waitLabel: 'Paint time',
  },
  {
    id: 'chicken',
    name: 'Reverse Chicken Race',
    lines: ['One by one, your disguise is put on show.', 'Be first to find it. Most points wins.'],
    waitLabel: 'Paint time',
  },
  {
    id: 'team',
    name: 'Team Battle',
    lines: ['Teams take turns to hide and to hunt.', 'Most Missed-Spot points wins.'],
    waitLabel: 'Hunter wait time',
  },
];
export const modeOf = (id) => MODES.find((m) => m.id === id) || MODES[0];

export const MAPS = [
  { id: 'mansion', name: 'Hide-and-Seek Manor', note: 'Party hall, bedroom, library, laundry' },
  { id: 'sewer', name: 'Old Sewer', note: 'Brick tunnels, pipes and graffiti' },
  { id: 'yellow', name: 'Yellow Rooms', note: 'Endless offices that feel wrong' },
  { id: 'farm', name: 'Indoor Farm', note: 'Hay, cows and a painted sky' },
];

/** A map for the round: 'random' never gives the same one twice in a row. */
export function pickMap(id, last, rnd = Math.random) {
  if (MAPS.some((m) => m.id === id)) return id;
  const pool = MAPS.filter((m) => m.id !== last);
  return pool[Math.floor(rnd() * pool.length)].id;
}

export const RULES = {
  mode: 'basic',
  map: 'mansion',
  hunters: 1,
  hide: 200,
  search: 300,
  answer: 30,
  taunt: 0, // seconds between forced taunts; 0 = off
  ammo: 0, // shells per hunter; 0 = no limit
  ranking: true, // hunters see the Missed-Spot Ranking
  petit: false,
  filter: 'off', // off | mono | horror | mosaic
  bots: 5,
  skill: 'normal', // how good the bots are
};

/** A rule set with every value checked, from a save or from another player. */
export function cleanRules(r) {
  const out = { ...RULES };
  if (!r || typeof r !== 'object') return out;
  const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.round(clamp(v, lo, hi)) : d);
  if (MODES.some((m) => m.id === r.mode)) out.mode = r.mode;
  if (r.map === 'random' || MAPS.some((m) => m.id === r.map)) out.map = r.map;
  out.hunters = int(r.hunters, 1, 5, out.hunters);
  out.hide = int(r.hide, 20, 900, out.hide);
  out.search = int(r.search, 30, 900, out.search);
  out.answer = int(r.answer, 5, 120, out.answer);
  out.taunt = r.taunt > 0 ? int(r.taunt, 5, 120, 0) : 0;
  out.ammo = int(r.ammo, 0, 50, out.ammo);
  out.bots = int(r.bots, 0, MAX_PLAYERS - 1, out.bots);
  out.ranking = r.ranking !== false;
  out.petit = r.petit === true;
  if (['off', 'mono', 'horror', 'mosaic'].includes(r.filter)) out.filter = r.filter;
  if (Object.hasOwn(DIFFS, r.skill)) out.skill = r.skill;
  return out;
}

/* ---------- the round ---------- */

export const SELECT_TIME = 10; // "Selecting Hunters"
export const FIRE_DELAY = 2; // seconds between two shots
export const TAUNT_DELAY = 1;
export const MAX_CLONES = 2;
export const CLONE_DELAY = 5;
export const BURIED_LIMIT = 0.62; // share of the body inside walls that gives a chameleon away
export const RANK_EVERY = 5; // the Missed-Spot Ranking is updated this often
export const FIND_POINTS = 500; // Reverse Chicken Race: first to find the one on show
export const CHICKEN_LOOK = 8; // seconds at the pedestal

/** Who hunts: volunteers on the red circle first, then anyone. Always leaves a chameleon. */
export function pickHunters(ids, volunteers, count, rnd = Math.random) {
  const n = clamp(count, 1, Math.max(1, ids.length - 1));
  const yes = shuffle(
    ids.filter((id) => volunteers.includes(id)),
    rnd,
  );
  const rest = shuffle(
    ids.filter((id) => !volunteers.includes(id)),
    rnd,
  );
  return [...yes, ...rest].slice(0, n);
}

/** Two teams as equal as they can be. */
export function splitTeams(ids, rnd = Math.random) {
  const s = shuffle(ids, rnd);
  const half = Math.ceil(s.length / 2);
  return [s.slice(0, half), s.slice(half)];
}

/** Shells left after a shot: a miss costs one, a hit gives one back, shooting at someone running is free. */
export function shellsAfter({ shells, limit, hit, fleeing }) {
  if (!limit) return shells;
  if (hit) return Math.min(limit, shells + 1);
  return fleeing ? shells : Math.max(0, shells - 1);
}

/** Missed-Spot points per second for someone in a hunter's view: closer is worth more, moving is worth nothing. */
export function missedRate({ dist, moving = false, clone = false, size = 1 }) {
  if (moving || !(dist < 18)) return 0;
  const near = 1 - dist / 18;
  return (0.6 + 9.4 * near * near) * (clone ? 0.5 : 1) * (size < 1 ? 0.7 : 1);
}

/** Has the search ended, and who won? hiders/hunters are how many are left. */
export function outcome({ mode, hiders, hunters, timeLeft, limit = 0, shells = [] }) {
  if (mode === 'double' || mode === 'chicken') {
    return hiders <= 0 || timeLeft <= 0 ? { over: true, winner: null } : { over: false, winner: null };
  }
  if (hiders <= 0) return { over: true, winner: 'hunters' };
  if (hunters <= 0) return { over: true, winner: 'chameleons' };
  if (limit && shells.length && shells.every((s) => s <= 0))
    return { over: true, winner: 'chameleons', why: 'ammo' };
  if (timeLeft <= 0) return { over: true, winner: 'chameleons' };
  return { over: false, winner: null };
}

/** The ranking: most points first, whole numbers, nobody with nothing. */
export const ranking = (points) =>
  Object.entries(points)
    .map(([id, p]) => ({ id, points: Math.floor(p) }))
    .filter((r) => r.points > 0)
    .sort((a, b) => b.points - a.points || (a.id < b.id ? -1 : 1));

/** How sure a hunter bot gets per second that a shape is a person. contrast 0..1 = how much it stands out. */
export function suspicionRate({ contrast, dist, moving, cover = 1, skill = 1 }) {
  if (dist > 22) return 0;
  const near = clamp(1.25 - dist / 16, 0.05, 1);
  const seen = clamp((contrast - 0.05) / 0.32, 0, 1) ** 1.25;
  return (seen * 1.15 + (moving ? 2.4 : 0) + 0.012) * near * cover * skill;
}

export const DIFFS = {
  easy: { name: 'Easy', see: 0.25, aim: 1.7, paint: 0.45, speed: 0.85 },
  normal: { name: 'Normal', see: 0.52, aim: 1.1, paint: 0.7, speed: 1 },
  hard: { name: 'Hard', see: 1.4, aim: 0.7, paint: 0.92, speed: 1.12 },
};

export const BOT_NAMES = [
  'Momo',
  'Pip',
  'Gecko',
  'Tofu',
  'Biscuit',
  'Noodle',
  'Waffle',
  'Pickle',
  'Dango',
  'Sprout',
  'Mochi',
  'Bongo',
];

export const TIPS = [
  'Pick the spot first. Paint second.',
  'Stand still. Points only count while you are not moving.',
  'Break up your outline: curl up, lie flat, bend over.',
  'Look for shapes, not colors.',
  'Match the shine too, not only the color.',
  'If a clone is shot, you are out as well.',
  'Look at yourself from every side before the search starts.',
  'Next to the start is the last place hunters look.',
  'Hunters often forget to look down. And up.',
];

/* ---------- poses ----------
 * Angles in degrees [x, y, z] away from the resting body, per joint. The front is +z, the left side is +x.
 * Leg or arm forward: -x. Knee bent: +x. Elbow bent forward: -x. Left arm out: +z, right arm out: -z.
 * root turns the whole body; the game then puts the lowest point on the ground by itself.
 */
const mirror = (v) => (v ? [v[0], -v[1], -v[2]] : undefined);
const P = (id, name, j) => ({
  id,
  name,
  root: j.root || [0, 0, 0],
  chest: j.chest || [0, 0, 0],
  head: j.head || [0, 0, 0],
  la: j.la || j.arms || [0, 0, 0],
  ra: j.ra || mirror(j.arms) || [0, 0, 0],
  lf: j.lf || j.elbows || [0, 0, 0],
  rf: j.rf || mirror(j.elbows) || [0, 0, 0],
  lt: j.lt || j.legs || [0, 0, 0],
  rt: j.rt || mirror(j.legs) || [0, 0, 0],
  ls: j.ls || j.knees || [0, 0, 0],
  rs: j.rs || mirror(j.knees) || [0, 0, 0],
});

const IN = -14; // arms hanging close to the body

/** Three pages of ten, like the wheel shows them. Index 0 of the whole list is plain standing. */
export const POSES = [
  P('stand', 'Stand', { arms: [0, 0, IN] }),
  // page 1
  P('wave', 'Hand up', { la: [0, 0, 140], ra: [0, 0, 14] }),
  P('squat', 'Squat', { legs: [-105, 0, 38], knees: [112, 0, 0], arms: [0, 0, 70], elbows: [0, 0, 80] }),
  P('hug', 'Hug knees', {
    chest: [28, 0, 0],
    head: [18, 0, 0],
    legs: [-128, 0, 0],
    knees: [138, 0, 0],
    arms: [-62, 0, -8],
    elbows: [-38, 0, -20],
  }),
  P('plane', 'Airplane', {
    root: [78, 0, 0],
    head: [-60, 0, 0],
    arms: [0, 0, 66],
    lt: [-78, 0, 0],
    rt: [4, 0, 0],
  }),
  P('side', 'Lie on side', { root: [0, 0, 90], head: [0, 0, 8], arms: [0, 0, IN], lt: [-8, 0, 0] }),
  P('bridge', 'Bridge', {
    root: [-92, 0, 0],
    chest: [-34, 0, 0],
    head: [-28, 0, 0],
    arms: [-172, 0, 8],
    legs: [58, 0, 6],
    knees: [44, 0, 0],
  }),
  P('tpose', 'T-pose', { arms: [0, 0, 66] }),
  P('cross', 'Cross-legged', {
    legs: [-82, 0, 48],
    knees: [122, 0, -22],
    arms: [-26, 0, 8],
    elbows: [-30, 0, 0],
  }),
  P('lean', 'Lean', {
    root: [0, 0, 9],
    chest: [0, 0, 10],
    head: [0, 0, 12],
    arms: [0, 0, IN],
    rt: [0, 0, -10],
  }),
  P('bow', 'Bend over', { chest: [96, 0, 0], head: [42, 0, 0], legs: [-6, 0, 0], arms: [-78, 0, -12] }),
  // page 2
  P('ball', 'Ball', {
    root: [30, 0, 0],
    chest: [62, 0, 0],
    head: [44, 0, 0],
    legs: [-138, 0, 4],
    knees: [146, 0, 0],
    arms: [-60, 0, -14],
    elbows: [-88, 0, -12],
  }),
  P('faceup', 'Lie on back', { root: [-90, 0, 0], arms: [0, 0, IN] }),
  P('star', 'Star', { root: [-90, 0, 0], arms: [0, 0, 62], legs: [0, 0, 38] }),
  P('facedown', 'Lie on front', { root: [90, 0, 0], arms: [0, 0, IN] }),
  P('pole', 'Pole', { arms: [0, 0, 152], legs: [0, 0, -4] }),
  P('sit', 'Sit', { legs: [-90, 0, 3], arms: [-8, 0, IN + 4] }),
  P('table', 'Table', { root: [90, 0, 0], head: [-14, 0, 0], arms: [-90, 0, -20], legs: [-90, 0, 0] }),
  P('handstand', 'Handstand', { root: [180, 0, 0], arms: [0, 0, 158], legs: [0, 0, 2] }),
  P('kneel', 'Kneel', { chest: [6, 0, 0], legs: [-28, 0, 0], knees: [118, 0, 0], arms: [-24, 0, IN] }),
  P('split', 'Split', { lt: [-88, 0, 0], rt: [88, 0, 0], arms: [0, 0, 58] }),
  // page 3
  P('statue', 'Statue', {
    chest: [4, 22, 0],
    head: [0, -34, 0],
    la: [-118, 0, 22],
    lf: [-24, 0, 0],
    ra: [18, 0, -10],
    lt: [-22, 0, 4],
    ls: [18, 0, 0],
    rt: [14, 0, -4],
  }),
  P('chair', 'Chair', { legs: [-90, 0, 2], knees: [90, 0, 0], arms: [-62, 0, IN], elbows: [-22, 0, 0] }),
  P('hang', 'Hang', { arms: [0, 0, 156], legs: [-32, 0, 0], knees: [64, 0, 0] }),
  P('cactus', 'Cactus', { la: [0, 0, 66], lf: [0, 0, 90], ra: [0, 0, -46], rf: [0, 0, -100] }),
  P('teapot', 'Teapot', {
    la: [0, 0, 44],
    lf: [0, 0, -112],
    ra: [0, 0, -92],
    rf: [0, 0, 34],
    chest: [0, 0, -8],
  }),
  P('fold', 'Folded', { chest: [118, 0, 0], head: [30, 0, 0], legs: [-90, 0, 0], arms: [-96, 0, -10] }),
  P('curl', 'Sleep curled', {
    root: [0, 0, 90],
    chest: [44, 0, 0],
    head: [30, 0, 0],
    legs: [-104, 0, 0],
    knees: [116, 0, 0],
    arms: [-66, 0, -8],
    elbows: [-70, 0, 0],
  }),
  P('hero', 'Hands on hips', { arms: [0, 0, 32], elbows: [0, 0, -96], legs: [0, 0, 14] }),
  P('arrow', 'Arrow', { root: [0, 0, 0], arms: [-168, 0, -18], legs: [0, 0, -3], head: [6, 0, 0] }),
  P('crawl', 'Crawl', {
    root: [84, 0, 0],
    head: [-38, 0, 0],
    arms: [-84, 0, -8],
    legs: [-84, 0, 0],
    knees: [88, 0, 0],
  }),
];
export const POSE_PAGE = 10;
export const poseIndex = (id) =>
  Math.max(
    0,
    POSES.findIndex((p) => p.id === id),
  );
