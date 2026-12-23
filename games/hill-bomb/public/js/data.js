// The roads you can ride, who rides them with you, and what you can wear.

/** Half the width of the tarmac, metres; the middle of a lane; where the white edge line runs. */
export const HW = 4.35;
export const LANE = 1.95;
export const EDGE = 3.85;
export const MPH = 2.23694;
export const FT = 3.28084;

/*
 * A road is a list of pieces: [metres, degrees turned (left is +), steepness in per cent].
 * `lead` metres lie behind the start and `out` metres after the finish.
 */
export const ROADS = [
  {
    id: 'goldwater',
    name: 'Goldwater Road',
    place: 'Coast, last hour of sun',
    look: 'coast',
    seed: 7,
    top: 26, // height of the finish above the sea
    heading: 14,
    traffic: 1,
    medals: [79, 87, 99],
    pieces: [
      [70, 0, 8],
      [90, -34, 9],
      [64, 0, 9],
      [84, 52, 8],
      [130, 0, 10],
      [62, -68, 8],
      [58, 0, 8],
      [58, 96, 7],
      [96, 0, 9],
      [100, -46, 9],
      [74, 40, 9],
      [120, 0, 10.5],
      [54, -98, 7],
      [66, 0, 8],
      [92, 62, 8],
      [84, -30, 9],
      [150, 0, 10],
      [62, 82, 7.5],
      [54, -62, 8],
      [130, 0, 9],
    ],
  },
  {
    id: 'ember',
    name: 'Ember Grade',
    place: 'Red rock, late afternoon',
    look: 'desert',
    seed: 23,
    top: 60,
    heading: -8,
    traffic: 1.25,
    medals: [82, 91, 104],
    pieces: [
      [80, 0, 9],
      [110, 40, 9],
      [120, 0, 11],
      [60, -84, 8],
      [44, 0, 8],
      [60, 88, 8],
      [44, 0, 8],
      [62, -80, 8],
      [140, 0, 10],
      [120, 56, 10],
      [90, -44, 10],
      [160, 0, 11.5],
      [50, 104, 7],
      [70, 0, 9],
      [56, -92, 8],
      [100, 30, 9],
      [130, 0, 11],
      [70, -52, 9],
      [70, 56, 9],
      [120, 0, 9],
    ],
  },
  {
    id: 'cloudpine',
    name: 'Cloudpine Pass',
    place: 'High forest, morning mist',
    look: 'pines',
    seed: 41,
    top: 90,
    heading: 0,
    traffic: 0.85,
    medals: [79, 88, 101],
    pieces: [
      [70, 0, 9],
      [70, 60, 9],
      [50, -62, 9],
      [120, 0, 11],
      [52, 100, 8],
      [60, 0, 9],
      [52, -106, 8],
      [60, 0, 9],
      [54, 98, 8],
      [130, -20, 11],
      [70, -70, 9],
      [90, 26, 10],
      [140, 0, 12],
      [64, -78, 8],
      [46, 74, 8],
      [100, 0, 10],
      [80, -52, 9],
      [150, 24, 11],
      [54, 84, 8],
      [130, -30, 9],
    ],
  },
];
export const LEAD = 46;
export const OUT = 210;

export const RIVALS = [
  {
    name: 'Nico',
    skill: 0.93,
    ahead: 12,
    shirt: '#7c1f22',
    legs: '#8a7350',
    helmet: ['#e4e2dc', '#b9bcc0'],
    wheels: '#2fa35a',
    body: 'm',
    skin: 2,
  },
  {
    name: 'Suki',
    skill: 0.955,
    ahead: 26,
    shirt: '#1f5f66',
    legs: '#23262c',
    helmet: ['#f0b429', '#22252a'],
    wheels: '#f0b429',
    body: 'f',
    skin: 1,
  },
  {
    name: 'Dov',
    skill: 0.975,
    ahead: 44,
    shirt: '#3b4a2e',
    legs: '#3d4a63',
    helmet: ['#22252a', '#cf4a2b'],
    wheels: '#e8e4da',
    body: 'm',
    skin: 4,
  },
  {
    name: 'Marlo',
    skill: 1,
    ahead: 66,
    shirt: '#d8722c',
    legs: '#2c2e33',
    helmet: ['#2b56a8', '#f1efe8'],
    wheels: '#3f7fd8',
    body: 'm',
    skin: 3,
  },
];

/* what the rider can wear: opened with points earned on the road (all runs added up) */
export const SHIRTS = [
  { id: 'dawn', name: 'Long Dusk', base: '#d9d6cd', art: 'dusk', at: 0 },
  { id: 'wave', name: 'Slow Wave', base: '#23313b', art: 'wave', at: 12000 },
  { id: 'coyote', name: 'Night Shift', base: '#c9b48e', art: 'moon', at: 40000 },
  { id: 'noob', name: 'Noob Arena', base: '#1b1b1e', art: 'noob', at: 90000 },
];
export const HELMETS = [
  { id: 'stripe', name: 'Two Stripe', a: '#1b1c20', b: '#e9e6de', c: '#c8342a', at: 0 },
  { id: 'bone', name: 'Bone', a: '#e6e1d4', b: '#24262b', c: '#24262b', at: 5000 },
  { id: 'rust', name: 'Rust', a: '#b4461f', b: '#f0e3c8', c: '#1d1e22', at: 25000 },
  { id: 'pine', name: 'Pine', a: '#1f4435', b: '#dcd6c4', c: '#d8892b', at: 65000 },
];
export const WHEELS = [
  { id: 'red', name: 'Cherry', color: '#d4262a', at: 0 },
  { id: 'lime', name: 'Lime', color: '#7fc23a', at: 8000 },
  { id: 'sky', name: 'Ice', color: '#56aee0', at: 32000 },
  { id: 'cream', name: 'Cream', color: '#efe6cf', at: 75000 },
];
