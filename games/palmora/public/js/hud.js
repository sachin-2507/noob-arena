/* Palmora HUD: minimap with GPS route, the full city map, money, wanted stars, clock, speedometer,
   objectives, prompts, subtitles, big messages, and the phone (garage, missions, stats, settings).
   All icons are simple line drawings defined once below and used both as inline SVG and on canvas. */
'use strict';

/* ---------------- icons (24 x 24 line drawings, stroked) ---------------- */
const UI_ICONS = {
  rescue:
    'M4 10.5a1.5 1.9 0 1 0 3 0a1.5 1.9 0 1 0-3 0M8 6.5a1.5 1.9 0 1 0 3 0a1.5 1.9 0 1 0-3 0M13 6.5a1.5 1.9 0 1 0 3 0a1.5 1.9 0 1 0-3 0M17 10.5a1.5 1.9 0 1 0 3 0a1.5 1.9 0 1 0-3 0M12 12.5c-3 0-5.5 3.5-5.5 5.6 0 1.6 1.3 2.4 2.8 2.4 1.1 0 1.8-.6 2.7-.6s1.6.6 2.7.6c1.5 0 2.8-.8 2.8-2.4 0-2.1-2.5-5.6-5.5-5.6z',
  duo: 'M8.5 11a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM2.8 19.5c.3-3.4 2.6-5.4 5.7-5.4s5.4 2 5.7 5.4M15 4.8a3.2 3.2 0 0 1 0 6.1M16.8 14.4c2.5.5 4.1 2.3 4.4 5.1',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18.5h2',
  map: 'M3 6.5l6-3 6 3 6-3v14l-6 3-6-3-6 3zM9 3.5v14M15 6.5v14',
  shop: 'M4 9.5V20h16V9.5M3 9.5L5 4h14l2 5.5M3 9.5a2.2 2.2 0 0 0 4.5 0 2.2 2.2 0 0 0 4.5 0 2.2 2.2 0 0 0 4.5 0 2.2 2.2 0 0 0 4.5 0M9.5 20v-5.5h5V20',
  bolt: 'M13 2.5L5 13.5h6l-1 8 8-11h-6z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  star: 'M12 2.8l2.8 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17l-5.7 3.1 1.2-6.3-4.6-4.4 6.3-.8z',
  car: 'M5 11l1.6-4.4A2 2 0 0 1 8.5 5.3h7a2 2 0 0 1 1.9 1.3L19 11M4 11h16v6H4zM6 17v2.5M18 17v2.5M7 14h1.5M15.5 14H17',
  home: 'M3 11.5l9-8 9 8M5.5 9.5V21h13V9.5M10 21v-6h4v6',
  stats: 'M3 21h18M6 18v-6M11 18V6M16 18v-9M20.5 18v-3.5',
  sliders:
    'M4 6h9M19 6h1M4 12h3M13 12h7M4 18h11M21 18h-1M18.5 6a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M12.5 12a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M20.5 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0',
  pad: 'M7.5 8h9a5 5 0 0 1 4.8 6.3l-.8 3a2.4 2.4 0 0 1-4.2.9L15 16.5H9l-1.3 1.7a2.4 2.4 0 0 1-4.2-.9l-.8-3A5 5 0 0 1 7.5 8zM7.5 11v3.5M5.8 12.7h3.5M15.5 12h.01M18 13.5h.01',
  save: 'M12 3v11M7.5 9.5L12 14l4.5-4.5M4 16v4h16v-4',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  horn: 'M3 10v4h3l7 4.5v-13L6 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11',
  camera: 'M3 7.5h11.5v9H3zM14.5 11l6-3.5v9l-6-3.5',
  dice: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  sun: 'M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  cloud: 'M7 18.5h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.6A3.4 3.4 0 0 0 7 18.5z',
  rain: 'M7 14h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.6A3.4 3.4 0 0 0 7 14zM8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  locate: 'M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3',
  play: 'M7.5 4.5l12 7.5-12 7.5z',
  exit: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9.5',
  pin: 'M12 21.5s-7-6.3-7-11.5a7 7 0 0 1 14 0c0 5.2-7 11.5-7 11.5zM14.5 10a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0',
  ramp: 'M2.5 19.5h9L2.5 13.5zM12.5 12.5c1.6-4.3 5.2-5.6 9-3.6M19 7.4l2.5 1.5-1.4 2.6', // a ramp and the arc off it
  run: 'M14.5 4.5a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0M10 21l2.5-5.5L10 12l1.5-4 4 3 3 .5M7.5 11l2.5-3.5M12.5 15.5l3.5 1.5 1 4',
  jump: 'M12 20V7M6.5 12.5L12 7l5.5 5.5M5 3.5h14',
  door: 'M5 21V4a1 1 0 0 1 1-1h9v18M3 21h18M12 12h.01M15 5.5l4 1.5v14',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v7M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 15.5a1.6 1.6 0 0 1 2.6-1.8L8 16',
  radio: 'M4 9h16v11H4zM7 9l10-5M9 14.5a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0M12.5 12.5h5M12.5 16.5h5',
  // places
  clothes: 'M8.5 3.5L3 6.5l2 4.5 2.5-1V21h9V10l2.5 1 2-4.5-5.5-3a3.5 3.5 0 0 1-7 0z',
  barber:
    'M9 6.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0zM9 17.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0zM8.4 8.2L20 19.5M8.4 15.8L20 4.5',
  mart: 'M2.5 3.5H5l2.4 11.5h10.8l2.2-8H6.3M10.5 19.5a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0M18.5 19.5a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0',
  diner:
    'M4 10.5a8 6.5 0 0 1 16 0zM3 14h18M4.5 17.5h15a0 0 0 0 1 0 0 2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5z',
  pizza:
    'M12 21.5L3 6.5a14.5 14.5 0 0 1 18 0zM4.9 9.4a11.5 11.5 0 0 1 14.2 0M10 12h.01M14 13.5h.01M12 17h.01',
  jewel: 'M6.5 3.5h11l4 6-9.5 11.5-9.5-11.5zM2.5 9.5h19M9.5 3.5l-1.5 6 4 11.5 4-11.5-1.5-6',
  cars: 'M5 11l1.6-4.4A2 2 0 0 1 8.5 5.3h7a2 2 0 0 1 1.9 1.3L19 11M4 11h16v6H4zM6 17v2.5M18 17v2.5M7 14h1.5M15.5 14H17',
  boats: 'M12 3v13M12 4l6.5 10.5H12M3 17.5h18l-2.5 3.5h-13z',
  planes:
    'M12 2.5c.9 0 1.4.9 1.4 2v5l7.6 4.3V16l-7.6-2.3V19l2.2 1.7v1.5L12 21.3l-3.6.9v-1.5l2.2-1.7v-5.3L3 16v-2.2l7.6-4.3v-5c0-1.1.5-2 1.4-2z',
  spray: 'M8 9.5h8V21H8zM9.5 9.5V6.5h5v3M11 6.5V3.5h2M17.5 3.5h.01M20 5.5h.01M20 2.5h.01',
  hospital: 'M9 3.5h6v5.5h5.5v6H15v5.5H9V15H3.5V9H9z',
  // a flame
  fire: 'M12 2.5c.7 3.2-2.4 4.8-3.8 7.6-1.5 3-.6 6.6 2.2 8.3-.5-1.7.2-3.3 1.4-4.3.2 1.8 1.1 3 2.4 3.6 1.2-1.3 1.4-3.1.9-4.8 2.4 1.7 3.1 4.4 2 7 2.8-1.6 4.1-4.8 3.3-7.9-1.2-4.6-5.6-6.4-8.4-9.5z',
  // a fuel pump with its hose and nozzle
  gas: 'M5 21V4.5A1.5 1.5 0 0 1 6.5 3h7A1.5 1.5 0 0 1 15 4.5V21M3.5 21h13M7.5 6h5v4h-5zM15 9.5h1.6a1.2 1.2 0 0 1 1.2 1.2v6a1.3 1.3 0 0 0 2.6 0V8.5L18 6.2',
  police:
    'M12 2.5l8 3v6c0 5-3.5 8.8-8 10.5-4.5-1.7-8-5.5-8-10.5v-6zM12 8l1.2 2.5 2.8.3-2 1.9.5 2.8-2.5-1.4-2.5 1.4.5-2.8-2-1.9 2.8-.3z',
  bank: 'M3 9.5l9-6 9 6M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3 21h18',
  rico: 'M14.7 3.4a5 5 0 0 0-4.5 6.8L3.4 17a2.2 2.2 0 0 0 3.1 3.1l6.8-6.8a5 5 0 0 0 6.8-4.5l-3.1 3.1-3-1-1-3z',
  wardrobe: 'M5 3h14v18H5zM12 3v18M10 11v2M14 11v2',
  guns: 'M2.5 6.5h17v4h-17zM6.5 10.5l-1.7 8h4.1l1.2-4.6h3a1.6 1.6 0 0 0 1.6-1.6v-1.8M17.5 6.5V5',
  pistol: 'M2.5 6.5h17v4h-17zM6.5 10.5l-1.7 8h4.1l1.2-4.6h3a1.6 1.6 0 0 0 1.6-1.6v-1.8M17.5 6.5V5',
  smg: 'M4 8h12v4H4zM16 9.5h4.5M7.5 12l-1 5H9l1-5M12 12v6h2v-6M4 9H1.5v2.5H4',
  shotgun: 'M1.5 11l6-2h9.5v2.5H8.5L3 14zM17 9.8h5.5M10.5 11.5h5V13h-5',
  rifle:
    'M1.5 10.5l5-2h11v2.5h-3.2l.8 4.5h-2.4l-1.1-4.5H9.6l-.9 3.6H6.4l.7-3.6H5.6l-4.1 2zM17.5 9.3h5M11 8.5V7h3.5v1.5',
  grenade:
    'M10 7.5h4l.8 2.2a6 6 0 1 1-5.6 0zM10.5 5h3v2.5h-3zM13.5 5.5l3.5 2.2-.9 1.4M9 4.6a1.6 1.6 0 1 1 1.6 1.4',
  // a smoke canister with its cloud rising off the top
  smoke:
    'M9 10h6v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zM10 8h4v2h-4zM14 8.6l2.6 1.4M9 13.5h6M8 6a2.4 2.4 0 0 1 4.3-1.6A2.2 2.2 0 0 1 16.4 6',
  // an eye, open
  eye: 'M2 12c2.5-4.3 6-6.5 10-6.5s7.5 2.2 10 6.5c-2.5 4.3-6 6.5-10 6.5S4.5 16.3 2 12zM12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6z',
  // someone crouched low, side on: the head forward, the back bent, knees bent under
  crouch:
    'M14.5 4.5a2 2 0 1 1 0 4a2 2 0 1 1 0-4zM13 9.5l-4 3.5 1 4.5M9 13l3.5 1.5 3 6M10 17.5l-3.5 3M13 10l3.5 2.5',
  // a block of plastic explosive with the receiver taped on top and its antenna
  charge: 'M3 12.5h18v5H3zM9 10h6v2.5H9zM13.5 10V4.5M7.5 12v5.5M16.5 12v5.5M11 11.2h1',
  // the detonator: a box held in the hand, its antenna and the big button
  det: 'M8 9h8v12H8zM14 9V3M12 13a2 2 0 1 1 0 4a2 2 0 1 1 0-4z',
  // a bottle with a rag in its neck, and the flame on it
  molotov:
    'M10 9.5V7h4v2.5l1.5 2.5V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-8zM10.5 7V5.5h3V7M12 5.5c-1.4-1-1-2.6 0-3.5.3 1 1.4 1.4 1.4 2.6M9 14h6',
  bat: 'M3.6 20.4l1.6-1.6M4.2 17.8l2 2M6.6 18.6L17 7a2.4 2.4 0 0 1 3.4 3.4L8.8 20.8z',
  // a fighting knife, point up and to the right: the grip, the crossguard, the clipped blade
  knife: 'M4 20l3-3M5.5 15.5l3 3M7.3 16.7L18.8 5.2l1.2-.2-.2 1.2L8.3 17.7M14.5 9.5l1.5 1.5',
  fist: 'M7 12V8a1.5 1.5 0 0 1 3 0v2.5M10 10V7a1.5 1.5 0 0 1 3 0v3.5M13 10.5V8a1.5 1.5 0 0 1 3 0v3M16 11a1.5 1.5 0 0 1 3 0v3a6.5 6.5 0 0 1-6.5 6.5h-1A5.5 5.5 0 0 1 6 15v-2.5a1.5 1.5 0 0 1 3 0',
  target: 'M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5M12 7.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM12 11.6v.8',
  // looking through a scope: the round view with its cross
  scope: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM12 3v6M12 15v6M3 12h6M15 12h6',
  // a long bolt-action rifle with its scope on top
  sniper:
    'M1.5 12.5l4.5-1.5h16v1.6H10l-1.2 1.6H6.6l-.5-1.6H4.2l-2.7 1.5zM8 8.3h8v2H8zM9.5 10.3v.7M14.5 10.3v.7M12 8.3V7',
  // a launch tube with its flared back end, the rocket's nose out of the front, the grip under it
  launcher: 'M3 9.5h14v4H3zM17 9.5l4 2-4 2M3 9l-1.5-1v7L3 14M8 13.5l-.8 4h2.3l.8-4',
  // a flamethrower side on: the barrel and nozzle, the fuel canister under it, the two grips
  flamer: 'M6 8.5h13v2.2H6zM19 8h3v3.2h-3zM8.5 10.7h8v3.3h-8zM5 9.5h2v6H5zM15 14v3h1.6v-3z',
  // a rotary gun side on: the barrel cluster out front, the receiver, the carry handle on top, the grips behind
  minigun: 'M9 9.5h13v1.2H9zM9 11.6h13v1.2H9zM4 8.5h5v5.5H4zM9 9h1.2v4.5H9zM5 6.5h3.5v2H5zM2.5 10h1.5v5H2.5z',
  flare:
    'M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6zM12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5M5.3 5.3l2.5 2.5M16.2 16.2l2.5 2.5M5.3 18.7l2.5-2.5M16.2 7.8l2.5-2.5',
  // a shield with two rank chevrons: the army base
  army: 'M12 2.5l7.5 3v6c0 4.6-3.2 8.4-7.5 10-4.3-1.6-7.5-5.4-7.5-10v-6zM8 9.5l4 2.5 4-2.5M8 13.5l4 2.5 4-2.5',
  // pickups: a supply crate; a first-aid cross; a plate carrier
  pickup: 'M3.5 9h17v11h-17zM2.5 5.5h19V9h-19zM12 9v11M8.5 14.5h7',
  pk_health: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z',
  pk_armour: 'M8 3.5L4 6v14h16V6l-4-2.5c-.6 1.8-2.1 3-4 3s-3.4-1.2-4-3zM4 11h16',
  // a police bribe: a six-pointed star badge
  pk_bribe: 'M12 2.5l2.4 4.2h4.8l-2.4 4.3 2.4 4.3h-4.8L12 19.5l-2.4-4.2H4.8L7.2 11 4.8 6.7h4.8z',
  // a frenzy: a burst of points
  frz: 'M12 2l1.8 5.2 4.9-2.6-2.6 4.9L21.3 11l-5.2 1.8 2.6 4.9-4.9-2.6L12 20.3l-1.8-5.2-4.9 2.6 2.6-4.9L2.7 11l5.2-1.8-2.6-4.9 4.9 2.6z',
};
for (const id of WPN_LIST) UI_ICONS['pk_' + id] = UI_ICONS[id];
// colour of each kind of place on the maps
const UI_BLIP_COL = {
  clothes: '#e85d9e',
  barber: '#b06bf0',
  mart: '#2fb36b',
  diner: '#ff8a2a',
  pizza: '#ff8a2a',
  jewel: '#3fc8e8',
  guns: '#e8590c',
  cars: '#3a7bff',
  boats: '#2a9fd6',
  planes: '#5a6cff',
  spray: '#e0b020',
  hospital: '#ff4b4b',
  fire: '#d9361e',
  gas: '#1fa35a',
  rescue: '#e2708f',
  police: '#2c4fc9',
  home: '#26b47a',
  bank: '#d9a31a',
  rico: '#f2c230',
  ramp: '#ff6a3d',
  army: '#5d6b32',
  pickup: '#ff8c1a',
  pk_health: '#2fbf62',
  pk_armour: '#3a8eea',
  pk_bribe: '#ffd23f',
  frz: '#e8242a',
};
for (const id of WPN_LIST) UI_BLIP_COL['pk_' + id] = '#ff8c1a';
const UI_BLIP_NAME = {
  rescue: 'Pet rescue',
  home: 'Homes',
  rico: "Rico's Garage",
  clothes: 'Clothes',
  barber: 'Barber',
  mart: 'Corner Mart',
  diner: 'Burgers',
  pizza: 'Pizza',
  jewel: 'Jewellery',
  guns: 'Gun shop',
  cars: 'Car dealer',
  boats: 'Boat sales',
  planes: 'Aircraft',
  spray: 'Respray',
  hospital: 'Hospital',
  fire: 'Fire station',
  gas: 'Gas station',
  police: 'Police',
  bank: 'Bank',
  ramp: 'Stunt jumps',
  army: 'Army base',
  pickup: 'Pickups',
};
// a pickup's map badge, and its name
const UI_pkType = (k) => 'pk_' + (k.id || k.kind);
const UI_pkName = (k) =>
  k.kind === 'health' ? 'First-aid kit' : k.kind === 'armour' ? 'Body armour' : WPN_DEFS[k.id].name;
function UI_icon(name, cls) {
  const d = UI_ICONS[name];
  if (!d) return '';
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
}
// inside the lobby (/play/palmora/) "All games" goes to the lobby on the same site
if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
// fill every <… data-ic="name"> in the page once
document.querySelectorAll('[data-ic]').forEach((el) => {
  el.insertAdjacentHTML('afterbegin', UI_icon(el.dataset.ic));
});
// a round coloured map badge with a white icon, drawn once per size
const UI_SPRITES = new Map();
function UI_blipSprite(type, px) {
  const key = type + px;
  let c = UI_SPRITES.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d'),
    r = px / 2;
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.arc(r, r + px * 0.04, r - 1, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = UI_BLIP_COL[type] || '#888';
  g.beginPath();
  g.arc(r, r, r - 1.5, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = Math.max(1, px / 18);
  g.strokeStyle = '#fff';
  g.stroke();
  if (UI_ICONS[type] && window.Path2D) {
    const s = (px * 0.56) / 24;
    g.save();
    g.translate(r - 12 * s, r - 12 * s);
    g.scale(s, s);
    g.lineWidth = 2.4;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#fff';
    g.stroke(new Path2D(UI_ICONS[type]));
    g.restore();
  }
  UI_SPRITES.set(key, c);
  return c;
}

/* ---------------- map image, drawn once ---------------- */
const MAPB = { x0: -880, z0: -1120, size: 2240, px: 1400 };
// district names, as the big map labels them and the street label over the minimap names them
const UI_AREAS = {
  downtown: 'Downtown',
  midtown: 'Midtown',
  suburb: 'Palm Heights',
  beach: 'Ocean Beach',
  industrial: 'Portside',
  park: 'City Park',
  airport: 'Airport',
};
const MAP_IMG = document.createElement('canvas');
function drawMapImage() {
  MAP_IMG.width = MAP_IMG.height = MAPB.px;
  const g = MAP_IMG.getContext('2d'),
    k = MAPB.px / MAPB.size;
  const X = (x) => (x - MAPB.x0) * k,
    Z = (z) => (z - MAPB.z0) * k;
  // sea with a soft lighter band along the coast
  g.fillStyle = '#1a5f7e';
  g.fillRect(0, 0, MAPB.px, MAPB.px);
  g.save();
  g.shadowColor = '#3fa3bf';
  g.shadowBlur = 40 * k * 3;
  g.fillStyle = '#2b88a6';
  g.fillRect(
    X(LAND.x0) - 30 * k,
    Z(LAND.z0) - 30 * k,
    (LAND.x1 - LAND.x0 + 60) * k,
    (LAND.z1 - LAND.z0 + 60) * k,
  );
  g.beginPath();
  g.arc(X(ISLAND.x), Z(ISLAND.z), (ISLAND.r + 30) * k, 0, Math.PI * 2);
  g.fill();
  g.fillRect(
    X(FORT.x0) - 30 * k,
    Z(FORT.z0) - 30 * k,
    (FORT.x1 - FORT.x0 + 60) * k,
    (FORT.z1 - FORT.z0 + 30) * k,
  );
  g.restore();
  g.fillStyle = '#e8d8ad';
  g.fillRect(X(LAND.x0), Z(LAND.z0), (LAND.x1 - LAND.x0) * k, (LAND.z1 - LAND.z0) * k);
  g.beginPath();
  g.arc(X(ISLAND.x), Z(ISLAND.z), ISLAND.r * k, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#a9c58c';
  g.fillRect(X(LAND.x0), Z(LAND.z0), (CITY.x1 - LAND.x0) * k, (CITY.z1 - LAND.z0) * k);
  g.fillRect(X(FORT.x0), Z(FORT.z0), (FORT.x1 - FORT.x0) * k, (FORT.z1 - FORT.z0 + 1) * k);
  g.beginPath();
  g.arc(X(ISLAND.x), Z(ISLAND.z), ISLAND.r * k * 0.72, 0, Math.PI * 2);
  g.fill();
  // roads: the city base colour, with blocks drawn on top
  g.fillStyle = '#41474d';
  g.fillRect(X(CITY.x0), Z(CITY.z0), (CITY.x1 - CITY.x0) * k, (CITY.z1 - CITY.z0) * k);
  const ZC = {
    downtown: '#a3a8af',
    midtown: '#c9c4ba',
    suburb: '#b8d19a',
    park: '#7fb65c',
    beach: '#e2d4b0',
    industrial: '#aca69c',
    airport: '#a8c08e',
  };
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ - 1; j++) {
      const z = zone(i, j),
        r = blockRect(i, j);
      g.fillStyle = ZC[z];
      let x1 = r.x1,
        z1 = r.z1;
      if (MERGED[z] && zone(i + 1, j) === z) x1 = RX[i + 1] + HW;
      if (MERGED[z] && zone(i, j + 1) === z) z1 = RZ[j + 1] + HW;
      g.fillRect(X(r.x0), Z(r.z0), (x1 - r.x0) * k + 0.5, (z1 - r.z0) * k + 0.5);
    }
  // lane centre lines, faint
  g.strokeStyle = 'rgba(255,220,120,0.22)';
  g.lineWidth = 1;
  g.beginPath();
  for (const x of RX) {
    g.moveTo(X(x), Z(CITY.z0));
    g.lineTo(X(x), Z(CITY.z1));
  }
  for (const z of RZ) {
    g.moveTo(X(CITY.x0), Z(z));
    g.lineTo(X(CITY.x1), Z(z));
  }
  g.stroke();
  FORT_map(g, X, Z, k); // the fort's roads, apron and pads
  // buildings as darker footprints
  g.fillStyle = 'rgba(40,40,55,0.24)';
  for (const c of COLS)
    if (!c.r && c.y1 > 5 && c.x0 > MAPB.x0 && c.x1 - c.x0 > 4)
      g.fillRect(X(c.x0), Z(c.z0), (c.x1 - c.x0) * k, (c.z1 - c.z0) * k);
  if (AIRPORT.rwy) {
    const r = AIRPORT.rwy;
    g.fillStyle = '#4a4f55';
    g.fillRect(X(r.x0), Z(r.z - r.w / 2), (r.x1 - r.x0) * k, r.w * k);
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.setLineDash([6, 6]);
    g.beginPath();
    g.moveTo(X(r.x0) + 8, Z(r.z));
    g.lineTo(X(r.x1) - 8, Z(r.z));
    g.stroke();
    g.setLineDash([]);
  }
  g.fillStyle = '#8a6440';
  for (const p of PIERS) g.fillRect(X(p.x0), Z(p.z0), (p.x1 - p.x0) * k + 1, (p.z1 - p.z0) * k + 1);
  // the Dock Vipers' turf: Portside's warehouse blocks, hatched in their teal
  const turf = [];
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ - 1; j++) if (zone(i, j) === 'industrial') turf.push(blockRect(i, j));
  if (turf.length) {
    g.save();
    g.beginPath();
    for (const r of turf) g.rect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k);
    g.clip();
    g.fillStyle = 'rgba(26,158,149,0.12)';
    g.fillRect(0, 0, MAPB.px, MAPB.px);
    g.strokeStyle = 'rgba(26,158,149,0.4)';
    g.lineWidth = 2;
    g.beginPath();
    for (let d = -MAPB.px; d < MAPB.px; d += 9) {
      g.moveTo(d, 0);
      g.lineTo(d + MAPB.px, MAPB.px);
    }
    g.stroke();
    g.restore();
  }
  g.font = `800 ${Math.round(MAPB.px / 72)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  const label = (t, x, z) => {
    g.strokeText(t, X(x), Z(z));
    g.fillText(t, X(x), Z(z));
  };
  const A = (k) => UI_AREAS[k].toUpperCase();
  label(A('downtown'), 0, -420);
  label(A('suburb'), -560, -200);
  label(A('beach'), 690, -500);
  label(A('airport'), -490, 700);
  label(A('industrial'), 360, 780);
  label('SANDBAR ISLAND', ISLAND.x, ISLAND.z - ISLAND.r - 14);
  label('FORT PALMORA', (FORT.x0 + FORT.x1) / 2, FORT.z0 - 16);
  g.font = `800 ${Math.round(MAPB.px / 100)}px system-ui, sans-serif`;
  g.fillStyle = 'rgba(150,245,235,0.9)';
  label('DOCK VIPERS TURF', 360, 585);
  // the Skyline: the loop round downtown, its two stations, and its name
  if (!MET.pts) MET.pts = MET_path();
  g.save();
  g.strokeStyle = 'rgba(19,156,152,0.95)';
  g.lineWidth = Math.max(2, MAPB.px / 380);
  g.setLineDash([MAPB.px / 160, MAPB.px / 320]);
  g.beginPath();
  MET.pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
  g.closePath();
  g.stroke();
  g.setLineDash([]);
  for (const s of MET_STN) {
    g.fillStyle = '#ffffff';
    g.strokeStyle = 'rgba(19,156,152,1)';
    g.beginPath();
    g.arc(X(s.x), Z(s.z), MAPB.px / 170, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.restore();
  g.fillStyle = 'rgba(150,245,235,0.9)';
  label('SKYLINE', 0, -330);
}
const mm = $('mm'),
  mmg = mm.getContext('2d');
let gpsPath = null,
  gpsT = 0;
function worldToMap(x, z, cx, cy, px, pz, s, rot) {
  const dx = (x - px) * s,
    dz = (z - pz) * s;
  const c = Math.cos(rot),
    sn = Math.sin(rot);
  return [cx + dx * c - dz * sn, cy + dx * sn + dz * c];
}
const UI_MM = { view: 90, wpd: '' };
function UI_drawRoute(g, q, s, v) {
  const air = v && (v.kind === 'plane' || v.kind === 'heli' || v.kind === 'boat');
  g.lineJoin = g.lineCap = 'round';
  for (const [col, w] of [
    ['rgba(40,0,70,0.55)', 9],
    ['#c25cff', 5.5],
  ]) {
    g.strokeStyle = col;
    g.lineWidth = w / s;
    g.beginPath();
    g.moveTo(q.x, q.z);
    if (gpsPath && !air) for (const p of gpsPath) g.lineTo(p.x, p.z);
    g.lineTo(WAYPOINT.x, WAYPOINT.z);
    g.stroke();
  }
}
function drawMinimap(dt) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size = mm.clientWidth;
  if (size < 20) return; // hidden
  if (mm.width !== Math.round(size * dpr)) mm.width = mm.height = Math.round(size * dpr);
  const W = mm.width,
    R = W / 2;
  const q = me(),
    v = PL.veh;
  // zoom out smoothly with speed
  UI_MM.view = damp(UI_MM.view, v ? clamp(110 + v.speed * 3, 110, 380) : 90, 2, dt || 0.016);
  const s = R / UI_MM.view;
  const rot = -Math.PI / 2 - Math.atan2(Math.cos(CAM.yaw), Math.sin(CAM.yaw));
  const g = mmg;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, W);
  g.save();
  g.beginPath();
  g.arc(R, R, R, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#1a5f7e';
  g.fillRect(0, 0, W, W);
  g.translate(R, R);
  g.rotate(rot);
  g.scale(s, s);
  g.translate(-q.x, -q.z);
  g.drawImage(MAP_IMG, MAPB.x0, MAPB.z0, MAPB.size, MAPB.size);
  // gps route
  if (WAYPOINT) {
    gpsT -= dt;
    if (gpsT <= 0) {
      gpsT = 1.2;
      gpsPath = PL.indoor ? null : roadPath(q.x, q.z, WAYPOINT.x, WAYPOINT.z);
    }
    UI_drawRoute(g, q, s / dpr, v);
  }
  g.restore();
  // a soft inner shadow so the edge reads as a lens
  const grd = g.createRadialGradient(R, R, R * 0.72, R, R, R);
  grd.addColorStop(0, 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(0,0,0,0.38)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(R, R, R, 0, Math.PI * 2);
  g.fill();
  // blips (drawn unrotated so icons stay upright)
  const blip = (x, z, draw, keepEdge) => {
    let [bx, by] = worldToMap(x, z, R, R, q.x, q.z, s, rot);
    const dx = bx - R,
      dy = by - R,
      d = Math.hypot(dx, dy),
      max = R - 11 * dpr;
    if (d > max) {
      if (!keepEdge) return;
      bx = R + (dx / d) * max;
      by = R + (dy / d) * max;
    }
    draw(bx, by);
  };
  const bp = Math.round(20 * dpr);
  for (const p of PLACES)
    if (p.door && UI_BLIP_COL[p.type])
      blip(p.door.x, p.door.z, (x, y) => g.drawImage(UI_blipSprite(p.type, bp), x - bp / 2, y - bp / 2));
  blip(UI_FORT_GATE.x, UI_FORT_GATE.z, (x, y) =>
    g.drawImage(UI_blipSprite('army', bp), x - bp / 2, y - bp / 2),
  );
  // pickups lying ready (smaller, and only when in range)
  const pp = Math.round(15 * dpr);
  for (const k of PICK.list || [])
    if (k.away <= 0)
      blip(k.x, k.z, (x, y) => g.drawImage(UI_blipSprite(UI_pkType(k), pp), x - pp / 2, y - pp / 2));
  // frenzies not yet beaten
  if (!FRZ.on)
    for (const k of FRZ.list || [])
      if (k.away <= 0 && !S.frz.includes(k.id))
        blip(k.x, k.z, (x, y) => g.drawImage(UI_blipSprite('frz', pp), x - pp / 2, y - pp / 2));
  // stunt jumps you have still to do (a done one drops off the minimap; the big map keeps it, faded)
  for (let k = 0; k < RAMPS.length; k++)
    if (!S.jumps.includes(k)) {
      const r = RAMPS[k];
      blip(r.x + (r.dx * r.len) / 2, r.z + (r.dz * r.len) / 2, (x, y) =>
        g.drawImage(UI_blipSprite('ramp', bp), x - bp / 2, y - bp / 2),
      );
    }
  for (const gm of giverMarks)
    blip(
      gm.p.x,
      gm.p.z,
      (x, y) => dot(g, x, y, 7 * dpr, gm.story ? '#ffd23f' : '#37b6ff', gm.story ? '★' : '!'),
      gm.story,
    );
  const flash = Math.floor(performance.now() / 250) % 2;
  for (const o of VEHICLES) {
    if (o.def.police && !o.dead)
      blip(o.pos.x, o.pos.z, (x, y) => dot(g, x, y, 4.5 * dpr, flash ? '#ff3b3b' : '#3b6bff'));
    // the army in a chase (a truck with a squad aboard, the gunship overhead): solid red, no lights to flash
    else if (o.ai && (o.ai.mode === 'chase' || o.ai.mode === 'air') && !o.dead)
      blip(o.pos.x, o.pos.z, (x, y) => dot(g, x, y, 4.5 * dpr, '#e03131'));
    // the cab you called: taxi yellow
    else if (o === CAB.v) blip(o.pos.x, o.pos.z, (x, y) => dot(g, x, y, 5 * dpr, '#ffd23f'));
    // a Dock Vipers car after you: their teal
    else if (o.ai && o.ai.mode === 'crew' && !o.dead)
      blip(o.pos.x, o.pos.z, (x, y) => dot(g, x, y, 4.5 * dpr, '#1fd0c2'));
    else if (o.owned && o !== v) blip(o.pos.x, o.pos.z, (x, y) => dot(g, x, y, 4.5 * dpr, '#4be08a'));
  }
  if (TAXI.on && TAXI.mark)
    blip(TAXI.mark.position.x, TAXI.mark.position.z, (x, y) => dot(g, x, y, 6 * dpr, '#37b6ff'), true);
  // your corners in purple; in a turf war, the corner (pinned to the edge) and the Vipers coming for it
  if (GANG.spots)
    for (const s of GANG.spots)
      if (s.mine || (TURF.war && TURF.war.s === s))
        blip(
          s.x,
          s.z,
          (x, y) => dot(g, x, y, 5.5 * dpr, TURF.war && !s.mine ? '#b06cff' : '#8e4fd1', '★'),
          !!TURF.war,
        );
  // your partner in green; whoever a mission has you fighting in red
  if (DUO.p && !DUO.seat) blip(DUO.p.x, DUO.p.z, (x, y) => dot(g, x, y, 4.5 * dpr, '#35d07f'));
  for (const s of STY.spots)
    for (const p of s.members)
      if (!p.dead) blip(p.x, p.z, (x, y) => dot(g, x, y, 3.8 * dpr, s.hostile > 0 ? '#ff4040' : '#ff9d57'));
  if (TURF.war)
    for (const p of TURF.war.list) if (!p.dead) blip(p.x, p.z, (x, y) => dot(g, x, y, 3.5 * dpr, '#1fd0c2'));
  if (WAYPOINT) blip(WAYPOINT.x, WAYPOINT.z, (x, y) => UI_pinMark(g, x, y, dpr), true);
  // player arrow: heading relative to the map rotation
  const h = (v ? v.h : PL.h) - CAM.yaw;
  g.save();
  g.translate(R, R);
  g.rotate(-h);
  g.fillStyle = '#fff';
  g.strokeStyle = 'rgba(0,0,0,0.7)';
  g.lineWidth = 1.5 * dpr;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(0, -9 * dpr);
  g.lineTo(6.5 * dpr, 7 * dpr);
  g.lineTo(0, 3.5 * dpr);
  g.lineTo(-6.5 * dpr, 7 * dpr);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  // north marker on the rim
  const a = rot - Math.PI / 2;
  const nx = R + Math.cos(a) * (R - 10 * dpr),
    ny = R + Math.sin(a) * (R - 10 * dpr);
  g.fillStyle = 'rgba(10,16,24,0.85)';
  g.beginPath();
  g.arc(nx, ny, 8 * dpr, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.font = `900 ${10 * dpr}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('N', nx, ny + 0.5 * dpr);
  // distance to the waypoint
  let txt = '';
  if (WAYPOINT) {
    const d = Math.hypot(WAYPOINT.x - q.x, WAYPOINT.z - q.z);
    txt = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.max(10, Math.round(d / 10) * 10) + ' m';
  }
  if (txt !== UI_MM.wpd) {
    UI_MM.wpd = txt;
    const el = $('UI_wpd');
    el.textContent = txt;
    el.hidden = !txt;
  }
}
// waypoint pin on the maps
function UI_pinMark(g, x, y, dpr) {
  const r = 6.5 * dpr;
  g.fillStyle = '#c25cff';
  g.strokeStyle = '#fff';
  g.lineWidth = 1.6 * dpr;
  g.beginPath();
  g.arc(x, y - r * 0.9, r, Math.PI * 0.85, Math.PI * 0.15);
  g.lineTo(x, y + r * 0.6);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(x, y - r * 0.9, r * 0.38, 0, Math.PI * 2);
  g.fill();
}
function dot(g, x, y, r, c, ch) {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 1.5;
  g.stroke();
  if (ch) {
    g.fillStyle = '#000';
    g.font = `900 ${r * 1.4}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ch, x, y + 0.5);
  }
}

/* ---------------- big map ---------------- */
const BM = { open: false, cx: 0, cz: 0, zoom: 1, drag: null };
function openMap() {
  BM.open = true;
  const q = me();
  BM.cx = q.x;
  BM.cz = q.z;
  BM.zoom = 0.8;
  $('bigmap').hidden = false;
  blockInput(true);
  UI_renderLegend();
  drawBigMap();
  sfx('open');
}
function closeMap() {
  if (!BM.open) return;
  BM.open = false;
  $('bigmap').hidden = true;
  blockInput(false);
  sfx('close');
}
function UI_renderLegend() {
  const types = [];
  for (const p of PLACES) if (p.door && UI_BLIP_COL[p.type] && !types.includes(p.type)) types.push(p.type);
  if (RAMPS.length) types.push('ramp');
  types.push('army', 'pickup');
  $('UI_legend').innerHTML = types
    .map(
      (t) =>
        `<button class="lg" data-lg="${t}"><i style="background:${UI_BLIP_COL[t]}">${UI_icon(t)}</i>${esc(UI_BLIP_NAME[t] || t)}</button>`,
    )
    .join('');
}
// tapping a legend entry routes you to the nearest place of that kind
$('UI_legend').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lg]');
  if (!b) return;
  const q = me();
  if (b.dataset.lg === 'ramp') return UI_routeJump(q);
  if (b.dataset.lg === 'army') return UI_routeFort(q);
  if (b.dataset.lg === 'pickup') return UI_routePickup(q);
  let best = null,
    bd = Infinity;
  for (const p of PLACES)
    if (p.door && p.type === b.dataset.lg) {
      const d = d2(p.door.x, p.door.z, q.x, q.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
  if (!best) return;
  WAYPOINT = { x: best.door.x, z: best.door.z };
  gpsT = 0;
  gpsPath = roadPath(q.x, q.z, WAYPOINT.x, WAYPOINT.z);
  BM.cx = best.door.x;
  BM.cz = best.door.z;
  BM.zoom = Math.max(BM.zoom, 1.6);
  drawBigMap();
  toast('Route set to ' + best.name + '.');
});
// the pickups chip: a route to the nearest one lying ready (inside the fort counts too: it is a long way in)
function UI_routePickup(q) {
  let best = null,
    bd = Infinity;
  for (const k of PICK.list || []) {
    const d = d2(k.x, k.z, q.x, q.z);
    if (k.away <= 0 && !k.temp && d < bd) {
      bd = d;
      best = k;
    }
  }
  if (!best) return toast('Every pickup has been taken. They are back a few minutes after.');
  const fort = FORT_inside(best.x, best.z);
  WAYPOINT = fort ? { x: UI_FORT_GATE.x, z: UI_FORT_GATE.z } : { x: best.x, z: best.z };
  gpsT = 0;
  gpsPath = roadPath(q.x, q.z, WAYPOINT.x, WAYPOINT.z);
  BM.cx = best.x;
  BM.cz = best.z;
  BM.zoom = Math.max(BM.zoom, 1.6);
  drawBigMap();
  toast(
    fort
      ? `Route set to Fort Palmora: ${UI_pkName(best)}, at the back of the hangar.`
      : `Route set to the nearest pickup: ${UI_pkName(best)}.`,
  );
}
// the army base chip: a route to Fort Palmora's front gate (the tank and the helicopter are inside, under guard)
const UI_FORT_GATE = { x: FORT.gx, z: FORT.z1 + 6 };
function UI_routeFort(q) {
  WAYPOINT = { x: UI_FORT_GATE.x, z: UI_FORT_GATE.z };
  gpsT = 0;
  gpsPath = roadPath(q.x, q.z, WAYPOINT.x, WAYPOINT.z);
  BM.cx = (FORT.x0 + FORT.x1) / 2;
  BM.cz = (FORT.z0 + FORT.z1) / 2;
  BM.zoom = Math.max(BM.zoom, 1.6);
  drawBigMap();
  toast(
    'Route set to Fort Palmora. The army tank, helicopter and fighter jet are inside, but soldiers shoot trespassers on sight.',
    5200,
  );
}
// the jumps chip: a route to the start of the run-up of the nearest jump not yet done, so you arrive lined up
function UI_routeJump(q) {
  const left = RAMPS.map((r, k) => k).filter((k) => !S.jumps.includes(k));
  const pool = left.length ? left : RAMPS.map((r, k) => k);
  let best = -1,
    bd = Infinity;
  for (const k of pool) {
    const r = RAMPS[k],
      d = d2(r.x, r.z, q.x, q.z);
    if (d < bd) ((bd = d), (best = k));
  }
  if (best < 0) return;
  const r = RAMPS[best],
    run = 45;
  WAYPOINT = { x: r.x - r.dx * run, z: r.z - r.dz * run };
  gpsT = 0;
  gpsPath = roadPath(q.x, q.z, WAYPOINT.x, WAYPOINT.z);
  BM.cx = r.x;
  BM.cz = r.z;
  BM.zoom = Math.max(BM.zoom, 1.6);
  drawBigMap();
  toast(
    left.length
      ? `Route set to a stunt jump (${S.jumps.length}/${RAMPS.length} done). Line up and hit the ramp fast!`
      : `Every stunt jump is done! Route set to the nearest one.`,
  );
}
/* street names written along the roads, as a map app does once you zoom in far enough for them to fit in the
   road: between the crossings, every block or every other one (avenues and streets taking turns) */
function UI_streetLabels(g, P, s, dpr, W, H) {
  const rw = 2 * HW * s,
    seg = SPC * s,
    fs = clamp(rw * 0.62, 9 * dpr, 13 * dpr);
  g.font = `600 ${fs}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3 * dpr;
  g.strokeStyle = 'rgba(38,41,45,0.9)';
  g.fillStyle = '#eef0f2';
  const step = Math.ceil((g.measureText('Hibiscus Ave').width * 2.5) / seg);
  const lab = (t, x, z, up) => {
    const [px, py] = P(x, z);
    if (px < -seg || py < -seg || px > W + seg || py > H + seg) return;
    if (g.measureText(t).width > seg - rw - 8 * dpr) return; // it would run into the crossings
    g.save();
    g.translate(px, py);
    if (up) g.rotate(-Math.PI / 2); // reading upwards, as maps letter north-south roads
    g.strokeText(t, 0, 0);
    g.fillText(t, 0, 0);
    g.restore();
  };
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ - 1; j++)
      if ((i + j) % step === 0 && segV(i, j)) lab(W_AVENUES[i], RX[i], (RZ[j] + RZ[j + 1]) / 2, true);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX - 1; i++)
      if ((i + j + 1) % step === 0 && segH(i, j)) lab(W_STREETS[j], (RX[i] + RX[i + 1]) / 2, RZ[j], false);
}
function drawBigMap() {
  const c = $('bmc'),
    dpr = Math.min(2, devicePixelRatio || 1);
  c.width = c.clientWidth * dpr;
  c.height = c.clientHeight * dpr;
  const g = c.getContext('2d'),
    W = c.width,
    H = c.height;
  const s = (Math.min(W, H) / 900) * BM.zoom;
  g.fillStyle = '#1a5f7e';
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(s, s);
  g.translate(-BM.cx, -BM.cz);
  g.imageSmoothingEnabled = true;
  g.drawImage(MAP_IMG, MAPB.x0, MAPB.z0, MAPB.size, MAPB.size);
  if (WAYPOINT) UI_drawRoute(g, me(), s / dpr, PL.veh);
  g.restore();
  const P = (x, z) => [W / 2 + (x - BM.cx) * s, H / 2 + (z - BM.cz) * s];
  if (2 * HW * s >= 12 * dpr) UI_streetLabels(g, P, s, dpr, W, H);
  const bp = Math.round(26 * dpr);
  const names = BM.zoom >= 1.5;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.font = `700 ${11 * dpr}px system-ui, sans-serif`;
  g.lineWidth = 3 * dpr;
  g.strokeStyle = 'rgba(0,0,0,0.65)';
  g.fillStyle = '#fff';
  // a blip's name under it, white on a dark halo
  const caption = (t, x, y) => {
    g.strokeText(t, x, y + bp / 2 + 2 * dpr);
    g.fillText(t, x, y + bp / 2 + 2 * dpr);
  };
  for (const p of PLACES)
    if (p.door && UI_BLIP_COL[p.type]) {
      const [x, y] = P(p.door.x, p.door.z);
      if (x < -bp || y < -bp || x > W + bp || y > H + bp) continue;
      g.drawImage(UI_blipSprite(p.type, bp), x - bp / 2, y - bp / 2);
      if (names) caption(p.name, x, y);
    }
  {
    const [x, y] = P(UI_FORT_GATE.x, UI_FORT_GATE.z);
    g.drawImage(UI_blipSprite('army', bp), x - bp / 2, y - bp / 2);
    if (names) caption('Fort Palmora · tank, helicopter, jet', x, y);
  }
  // pickups: one taken is faded until it is back. Two close together (the fort's pair) have their names one
  // above and one below, not on top of each other
  const pp = Math.round(20 * dpr),
    caps = [];
  // frenzies not yet beaten (faded while one is back in a minute)
  for (const k of FRZ.list || []) {
    if (S.frz.includes(k.id)) continue;
    const [x, y] = P(k.x, k.z);
    if (x < -pp || y < -pp || x > W + pp || y > H + pp) continue;
    g.globalAlpha = k.away > 0 || FRZ.on ? 0.4 : 1;
    g.drawImage(UI_blipSprite('frz', pp), x - pp / 2, y - pp / 2);
    g.globalAlpha = 1;
  }
  for (const k of PICK.list || []) {
    const [x, y] = P(k.x, k.z);
    if (x < -pp || y < -pp || x > W + pp || y > H + pp) continue;
    g.globalAlpha = k.away > 0 ? 0.4 : 1;
    g.drawImage(UI_blipSprite(UI_pkType(k), pp), x - pp / 2, y - pp / 2);
    g.globalAlpha = 1;
    if (!names) continue;
    const t = UI_pkName(k) + (k.away > 0 ? ' · back soon' : ''),
      w = g.measureText(t).width,
      clash = caps.some(
        (c) => Math.abs(c[0] - x) < (c[2] + w) / 2 + 6 * dpr && Math.abs(c[1] - y) < 16 * dpr,
      );
    caps.push([x, y, w]);
    if (clash) {
      g.strokeText(t, x, y - pp / 2 - 15 * dpr);
      g.fillText(t, x, y - pp / 2 - 15 * dpr);
    } else caption(t, x, y - (bp - pp) / 2);
  }
  for (let k = 0; k < RAMPS.length; k++) {
    const r = RAMPS[k],
      done = S.jumps.includes(k),
      [x, y] = P(r.x + (r.dx * r.len) / 2, r.z + (r.dz * r.len) / 2);
    if (x < -bp || y < -bp || x > W + bp || y > H + bp) continue;
    g.globalAlpha = done ? 0.45 : 1;
    g.drawImage(UI_blipSprite('ramp', bp), x - bp / 2, y - bp / 2);
    g.globalAlpha = 1;
    if (names) caption(done ? 'Stunt jump · done' : 'Stunt jump', x, y);
  }
  for (const gm of giverMarks)
    dot(g, ...P(gm.p.x, gm.p.z), 9 * dpr, gm.story ? '#ffd23f' : '#37b6ff', gm.story ? '★' : '!');
  for (const o of VEHICLES) if (o.owned) dot(g, ...P(o.pos.x, o.pos.z), 5 * dpr, '#4be08a');
  if (WAYPOINT) UI_pinMark(g, ...P(WAYPOINT.x, WAYPOINT.z), dpr * 1.4);
  const q = me();
  const [px, py] = P(q.x, q.z);
  g.save();
  g.translate(px, py);
  g.rotate(-(PL.veh ? PL.veh.h : PL.h) + Math.PI);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.arc(0, 0, 20 * dpr, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.strokeStyle = '#000';
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(0, -12 * dpr);
  g.lineTo(8 * dpr, 9 * dpr);
  g.lineTo(0, 4 * dpr);
  g.lineTo(-8 * dpr, 9 * dpr);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  BM.s = s;
  BM.W = W;
  BM.H = H;
  BM.dpr = dpr;
}
addEventListener('resize', () => BM.open && drawBigMap());
(() => {
  const c = $('bmc');
  let moved = 0,
    pinch = null;
  const down = (x, y) => {
    BM.drag = { x, y, cx: BM.cx, cz: BM.cz };
    moved = 0;
  };
  const move = (x, y) => {
    if (!BM.drag) return;
    const dx = x - BM.drag.x,
      dy = y - BM.drag.y;
    moved = Math.max(moved, Math.hypot(dx, dy));
    BM.cx = BM.drag.cx - (dx * BM.dpr) / BM.s;
    BM.cz = BM.drag.cz - (dy * BM.dpr) / BM.s;
    drawBigMap();
  };
  const up = (x, y) => {
    if (BM.drag && moved < 6) {
      const r = c.getBoundingClientRect();
      const wx = BM.cx + ((x - r.left) * BM.dpr - BM.W / 2) / BM.s,
        wz = BM.cz + ((y - r.top) * BM.dpr - BM.H / 2) / BM.s;
      if (WAYPOINT && Math.hypot(WAYPOINT.x - wx, WAYPOINT.z - wz) < 30 / BM.zoom) {
        WAYPOINT = null;
        toast('Waypoint cleared');
        sfx('close');
      } else {
        WAYPOINT = { x: wx, z: wz };
        gpsT = 0;
        const q = me();
        gpsPath = roadPath(q.x, q.z, wx, wz);
        toast('Waypoint set. Follow the purple line.');
        sfx('waypoint');
      }
      setTimeout(drawBigMap, 30);
    }
    BM.drag = null;
  };
  c.addEventListener('mousedown', (e) => down(e.clientX, e.clientY));
  addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
  addEventListener('mouseup', (e) => up(e.clientX, e.clientY));
  c.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        pinch = {
          d: Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY,
          ),
          z: BM.zoom,
        };
        BM.drag = null;
      } else down(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true },
  );
  c.addEventListener(
    'touchmove',
    (e) => {
      if (pinch && e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        BM.zoom = clamp((pinch.z * d) / pinch.d, 0.5, 6);
        drawBigMap();
      } else move(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true },
  );
  c.addEventListener('touchend', (e) => {
    if (pinch) {
      if (e.touches.length < 2) pinch = null;
      return;
    }
    const t = e.changedTouches[0];
    up(t.clientX, t.clientY);
  });
  c.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      BM.zoom = clamp(BM.zoom * (e.deltaY > 0 ? 0.85 : 1.18), 0.5, 6);
      drawBigMap();
    },
    { passive: false },
  );
  $('bmZin').addEventListener('click', () => ((BM.zoom = clamp(BM.zoom * 1.4, 0.5, 6)), drawBigMap()));
  $('bmZout').addEventListener('click', () => ((BM.zoom = clamp(BM.zoom / 1.4, 0.5, 6)), drawBigMap()));
  $('bmClose').addEventListener('click', closeMap);
  $('bmMe').addEventListener('click', () => {
    const q = me();
    BM.cx = q.x;
    BM.cz = q.z;
    drawBigMap();
  });
})();

/* ---------------- HUD values ---------------- */
let shownMoney = -1,
  shownStars = -1;
const UI_H = {
  money: -1,
  target: 0,
  blink: -1,
  clock: '',
  wx: '',
  hp: -1,
  low: null,
  stam: -1,
  stamOn: null,
  sp: '',
  spArc: -1,
  spX: '',
  spD: -1,
  spG: '',
  spOn: null,
  obj: null,
};
function onMoney(n, why) {
  const el = document.createElement('div');
  el.className = 'moneyPop ' + (n >= 0 ? 'plus' : 'minus');
  el.textContent = (n >= 0 ? '+' : '−') + money(Math.abs(n));
  const box = $('moneyPops');
  // never stack up more than a few
  while (box.children.length > 2) box.firstChild.remove();
  box.appendChild(el);
  setTimeout(() => el.remove(), 2200);
  const m = $('money');
  m.classList.remove('bump', 'drop');
  void m.offsetWidth;
  m.classList.add(n >= 0 ? 'bump' : 'drop');
  void why;
}
// five star outlines built once; the level fills them
(() => {
  $('wanted').innerHTML = Array.from({ length: 5 }, () => UI_icon('star', 'st')).join('');
})();
/* which street (x, z) is on, or beside: the nearer of the avenue and the street of the grid square it is in.
   '' outside the city; null in the middle of a crossing (keep showing the last one) */
function UI_streetAt(x, z) {
  if (!inCity(x, z)) return '';
  const i = roadI(x),
    j = roadJ(z),
    dx = Math.abs(x - RX[i]),
    dz = Math.abs(z - RZ[j]);
  if (dx <= HW && dz <= HW) return null;
  const bi = blockI(x),
    bj = blockJ(z),
    av = segV(i, bj) ? W_AVENUES[i] : '',
    st = segH(bi, j) ? W_STREETS[j] : '';
  return (dx < dz ? av || st : st || av) || '';
}
function UI_areaAt(x, z) {
  if (x > FORT.x0 && x < FORT.x1 && z > FORT.z0 && z < FORT.z1 - 1) return 'Fort Palmora';
  const bi = blockI(x),
    bj = blockJ(z);
  return UI_AREAS[zone(bi, bj) || zone(bi - 1, bj) || zone(bi, bj - 1) || zone(bi - 1, bj - 1)] || '';
}
function updateHUD(dt) {
  // money counts up/down to the new value like a ticker
  const target = Math.round(S.money);
  if (UI_H.money < 0) UI_H.money = target;
  if (UI_H.money !== target) {
    const diff = target - UI_H.money;
    const step = Math.max(1, Math.abs(diff) * Math.min(1, dt * 8));
    UI_H.money = Math.abs(diff) <= step ? target : Math.round(UI_H.money + Math.sign(diff) * step);
  }
  if (shownMoney !== UI_H.money) {
    shownMoney = UI_H.money;
    $('money').textContent = money(shownMoney);
  }
  // wanted stars
  const blink = WANTED.level && !WANTED.seen ? 1 : 0;
  if (shownStars !== WANTED.level || UI_H.blink !== blink) {
    shownStars = WANTED.level;
    UI_H.blink = blink;
    const w = $('wanted');
    w.querySelectorAll('svg').forEach((s, i) => s.classList.toggle('on', i < WANTED.level));
    w.classList.toggle('active', WANTED.level > 0);
    w.classList.toggle('hidden', blink === 1);
  }
  // clock with a weather icon
  const h = Math.floor(S.time) % 24,
    m = Math.floor((S.time % 1) * 60);
  const ck = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  if (ck !== UI_H.clock) {
    UI_H.clock = ck;
    $('UI_time').textContent = ck;
  }
  // the icon shows rain only while it is really coming down
  const wx =
    WEATHER.rain > 0.3
      ? 'rain'
      : WEATHER.kind === 'cloudy' || WEATHER.kind === 'rain'
        ? 'cloud'
        : NIGHTF > 0.5
          ? 'moon'
          : 'sun';
  if (wx !== UI_H.wx) {
    UI_H.wx = wx;
    $('UI_wx').innerHTML = UI_icon(wx);
  }
  // the street you are on: shown over the minimap for a few seconds once you have been on a new one for a
  // moment (so cutting a corner doesn't flash it), as a car's navigation shows it
  const sp = PL.veh ? PL.veh.pos : PL,
    hi = sp.y - groundAt(sp.x, sp.z) > 30, // flying: no street
    nm = PL.indoor || hi ? '' : UI_streetAt(sp.x, sp.z),
    U = UI_H.street || (UI_H.street = { name: '', pend: '', t: 0, show: 0 });
  if (nm !== null) {
    if (nm !== U.pend) ((U.pend = nm), (U.t = 0));
    else if (nm !== U.name && ((U.t += dt) > 0.6 || !nm)) {
      U.name = nm;
      const el = $('UI_street');
      if (nm) {
        el.firstChild.textContent = nm;
        el.lastChild.textContent = UI_areaAt(sp.x, sp.z);
        el.classList.add('on');
        U.show = 4.5;
      } else if (U.show > 0) {
        // gone indoors (or up in the air, or out of town) while it was showing: put it away now
        el.classList.remove('on');
        U.show = 0;
      }
    }
  }
  if (U.show > 0 && (U.show -= dt) <= 0) $('UI_street').classList.remove('on');
  // armour, health and stamina
  const ar = Math.round(clamp(S.armour || 0, 0, 100));
  if (ar !== UI_H.ar) {
    UI_H.ar = ar;
    $('arm').hidden = !ar;
    $('armfill').style.transform = `scaleX(${ar / 100})`;
  }
  const hp = Math.round(clamp(S.health, 0, 100));
  if (hp !== UI_H.hp) {
    UI_H.hp = hp;
    $('hpfill').style.transform = `scaleX(${hp / 100})`;
    const low = hp < 30;
    if (low !== UI_H.low) {
      UI_H.low = low;
      $('hpfill').className = low ? 'low' : '';
    }
  }
  const st = Math.round(PL.stamina * 100);
  if (st !== UI_H.stam) {
    UI_H.stam = st;
    $('stam').style.transform = `scaleX(${st / 100})`;
  }
  const stOn = PL.stamina < 0.98 && !PL.veh;
  if (stOn !== UI_H.stamOn) {
    UI_H.stamOn = stOn;
    $('stamWrap').style.opacity = stOn ? 1 : 0;
  }
  // speedometer
  const v = PL.veh;
  if (!!v !== UI_H.spOn) {
    UI_H.spOn = !!v;
    $('speedo').hidden = !v;
  }
  if (v) {
    const ms = Math.abs(v.kind === 'plane' ? v.spd : v.spd || v.speed);
    const kmh = Math.round(ms * 3.6);
    if (String(kmh) !== UI_H.sp) {
      UI_H.sp = String(kmh);
      $('UI_spN').textContent = kmh;
    }
    const arc = Math.round(clamp(ms / ((v.def.top || 40) * 1.1), 0, 1) * 75);
    if (arc !== UI_H.spArc) {
      UI_H.spArc = arc;
      $('UI_spArc').style.strokeDasharray = `${arc} 100`;
    }
    let extra = '';
    if (v.kind === 'plane') extra = `ALT ${Math.round(v.pos.y)} m · THR ${Math.round(v.thr * 100)}%`;
    else if (v.kind === 'heli')
      extra = `ALT ${Math.round(v.pos.y - Math.max(0, groundAt(v.pos.x, v.pos.z)))} m`;
    if (extra !== UI_H.spX) {
      UI_H.spX = extra;
      $('UI_spX').textContent = extra;
    }
    // gear from the engine sound's gearbox
    let gear = '';
    if ((v.kind === 'car' || v.kind === 'bike') && typeof UI_ENG === 'object' && UI_ENG.v === v && UI_ENG.p) {
      if (UI_ENG.p.gears)
        gear = (v.spd || 0) < -0.5 ? 'R' : ms < 0.5 && !(v.ctl && v.ctl.thr > 0) ? 'N' : UI_ENG.gear;
    }
    if (String(gear) !== UI_H.spG) {
      UI_H.spG = String(gear);
      const ge = $('UI_spG');
      ge.textContent = gear;
      ge.hidden = !gear;
    }
    const dm = Math.round(clamp(v.health, 0, 100));
    if (dm !== UI_H.spD) {
      UI_H.spD = dm;
      const el = $('UI_spD');
      el.style.transform = `scaleX(${dm / 100})`;
      el.className = dm < 30 ? 'low' : dm < 60 ? 'mid' : '';
    }
  }
}
function setObjective(t) {
  t = t || '';
  if (t === UI_H.obj) return;
  UI_H.obj = t;
  const el = $('obj');
  el.hidden = !t;
  if (!t) return;
  $('UI_objT').textContent = t;
}
function setTimer(sec) {
  const el = $('timer');
  if (sec === null || sec === undefined) {
    if (!el.hidden) el.hidden = true;
    return;
  }
  el.hidden = false;
  const s = Math.max(0, Math.ceil(sec));
  const txt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (el.textContent !== txt) {
    el.textContent = txt;
    el.className = s <= 15 ? 'warn' : '';
    if (s <= 10 && s > 0) sfx('click');
  }
}
let subT = 0;
function subtitle(who, text, sec) {
  const el = $('sub');
  if (!text) {
    el.classList.remove('show');
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = (who ? `<b>${esc(who)}</b>` : '') + `<span>${esc(text)}</span>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  subT = sec || 4;
}
let bigT = null;
function bigMessage(title, sub, ms) {
  const el = $('big');
  const cls = /FAILED|BUSTED|KNOCKED/.test(title) ? 'bad' : /^\d+$/.test(title) ? 'count' : '';
  el.className = cls;
  el.innerHTML = `<h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}`;
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(bigT);
  bigT = setTimeout(() => el.classList.remove('show'), ms || 3000);
}
const UI_P = { key: null, label: null, mode: null };
function setPrompt(a) {
  const el = $('prompt');
  if (!a) {
    if (UI_P.label !== null) {
      UI_P.label = null;
      el.hidden = true;
      $('tAct').hidden = true;
    }
    return;
  }
  if (a.label === UI_P.label && a.key === UI_P.key && IN.mode === UI_P.mode) return;
  UI_P.label = a.label;
  UI_P.key = a.key;
  UI_P.mode = IN.mode;
  const key =
    IN.mode === 'pad'
      ? a.key === 'enter'
        ? 'Y'
        : '◀ ▶'
      : IN.mode === 'touch'
        ? ''
        : a.key === 'enter'
          ? 'F'
          : 'E';
  el.hidden = IN.mode === 'touch';
  el.innerHTML = key ? `<kbd>${key}</kbd><span>${esc(a.label)}</span>` : `<span>${esc(a.label)}</span>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  const b = $('tAct');
  b.hidden = false;
  const short = a.label.length > 22 ? a.label.split(':')[0].split('·')[0].trim() : a.label;
  b.innerHTML = UI_icon(a.key === 'enter' ? 'door' : 'hand') + `<span>${esc(short)}</span>`;
}
function flashHurt() {
  const el = $('hurt');
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}
function hudTick(dt) {
  if (subT > 0) {
    subT -= dt;
    if (subT <= 0) $('sub').hidden = true;
  }
  // low health: a slow red pulse at the screen edges
  const low = STATE === 'play' && S.health < 30;
  if (low !== UI_H.lowPulse) {
    UI_H.lowPulse = low;
    $('hurt').classList.toggle('low', low);
  }
}

/* ---------------- phone ---------------- */
const PHONE = { open: false, app: 'home' };
const UI_APPS = [
  ['map', 'map', 'Map', '#2bb3a0', '#1d7f9e'],
  ['missions', 'star', 'Missions', '#ffb347', '#ff6f59'],
  ['todo', 'list', 'Things to do', '#ff7a45', '#d1382f'],
  ['crew', 'duo', 'Crew', '#2fb36b', '#1c7f58'],
  ['garage', 'car', 'Garage', '#4f8bff', '#3653c9'],
  ['homes', 'home', 'Property', '#38c98a', '#1e8f6a'],
  ['stats', 'stats', 'Stats', '#a678ff', '#6a43d6'],
  ['settings', 'sliders', 'Settings', '#7f8ea3', '#4c5a6e'],
  ['help', 'pad', 'Controls', '#ff7aa8', '#d0457c'],
  ['cheats', 'bolt', 'Cheats', '#3a3f48', '#16181c'],
  ['save', 'save', 'Save', '#3cc8e8', '#2183b8'],
];
const UI_APP_TITLE = {
  todo: 'Things to do',
  crew: 'Crew',
  cheats: 'Cheats',
  missions: 'Missions',
  garage: 'Garage',
  homes: 'Property',
  stats: 'Stats',
  settings: 'Settings',
  help: 'Controls',
};
function openPhone(app) {
  PHONE.open = true;
  PHONE.app = app || 'home';
  $('phone').hidden = false;
  blockInput(true);
  renderPhone();
  sfx('open');
}
function closePhone() {
  if (!PHONE.open) return;
  PHONE.open = false;
  $('phone').hidden = true;
  // menus outside the game keep the game's controls switched off
  blockInput(STATE !== 'play');
  sfx('close');
}
function UI_slider(id, label, val, min, max, step, fmt) {
  return `<label class="set"><span>${label}</span><span class="rng"><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}"><output data-for="${id}">${fmt(val)}</output></span></label>`;
}
function UI_switch(id, label, on) {
  return `<label class="set"><span>${label}</span><span class="sw2"><input id="${id}" type="checkbox" ${on ? 'checked' : ''}><i></i></span></label>`;
}
const UI_pct = (v) => Math.round(v * 100) + '%';
function renderPhone() {
  const el = $('phoneBody');
  const app = PHONE.app;
  const inGame = STATE === 'play' || STATE === 'dead';
  let h = '';
  if (app === 'home') {
    const sm = typeof storyMission === 'function' ? storyMission() : null;
    const card = sm
      ? `<div class="pcard"><small>Next story mission</small><b>${esc(sm.name)}</b><button data-wp="m">${UI_icon('pin')}Show on map</button></div>`
      : `<div class="pcard"><small>Story</small><b>All story missions done. Enjoy Palmora!</b></div>`;
    h = `<div class="pHello"><div class="pTime">${esc(UI_H.clock || '')}</div><div class="pDay">Day ${S.day} · <b>${money(S.money)}</b></div></div>
      ${card}
      <div class="apps">${UI_APPS.map((a) => `<button class="app" data-app="${a[0]}"><i style="background:linear-gradient(150deg,${a[3]},${a[4]})">${UI_icon(a[1])}</i><span>${a[2]}</span></button>`).join('')}</div>
      <div class="pActs"><button class="prow" data-act="resume">${UI_icon('play')}<span>Back to the game</span></button><button class="prow warn" data-act="quit">${UI_icon('exit')}<span>Save and quit to title</span></button><button class="prow" data-act="lobby">${UI_icon('back')}<span>Save and go to all games</span></button></div>`;
  } else if (app === 'missions') {
    // the mission you are on, with a way to give up that also works on touch screens (keyboard: G)
    h = MS.cur
      ? `<div class="pActs"><button class="prow warn" data-act="quitMission">${UI_icon('exit')}<span>Quit “${esc(MS.cur.name)}”</span></button></div>`
      : '';
    h += '<h4>Story</h4><ol class="mlist">';
    for (const m of MISSIONS) {
      const done = S.done[m.id],
        next = m === storyMission();
      h += `<li class="${done ? 'done' : next ? 'next' : 'locked'}"><i>${done ? '✓' : next ? '★' : m.order + 1}</i><span>${done || next ? esc(m.name) : 'Locked'}</span>${next ? ` <button data-wp="m">Show</button>` : ''}</li>`;
    }
    h += '</ol>';
  } else if (app === 'todo') {
    for (const [t, L] of STY_DO) {
      h += `<h4>${t}</h4><ul class="mlist">`;
      for (const [name, how, at] of L) {
        const p = at && at();
        h += `<li><i>•</i><span>${esc(name)}<small>${esc(how)}</small></span>${p ? ` <button data-wpx="${p.x}" data-wpz="${p.z}">Show</button>` : ''}</li>`;
      }
      h += '</ul>';
    }
    h += '<h4>Races and records</h4><ul class="mlist">';
    for (const a of SIDE) {
      const open = !a.need || S.done[a.need];
      h += `<li class="${open ? '' : 'locked'}"><i>•</i><span>${esc(a.name)}${open ? '' : '<small>Unlocks later in the story</small>'}</span>${open ? ` <button data-wp="${a.id}">Show</button>` : ''}</li>`;
    }
    h += `<li><i>•</i><span>Golden shells<small>${S.shells.length}/${SHELLS.length} found</small></span></li><li><i>•</i><span>Stunt jumps<small>${S.jumps.length}/${RAMPS.length} done</small></span></li></ul>`;
  } else if (app === 'garage') {
    if (!S.garage.length)
      h +=
        '<p class="sub">You do not own anything yet. Buy one at Palmora Motors, the marina or Skylark Aviation, or finish missions.</p>';
    h += '<div class="glist">';
    S.garage.forEach((g, i) => {
      const d = VDEFS[g.id];
      h += `<div class="gi"><i class="sw" style="background:#${g.color.toString(16).padStart(6, '0')}"></i><span>${esc(d.name)}<small>${d.kind === 'boat' ? 'Delivered to the marina' : d.kind === 'plane' ? 'Delivered to the airport runway' : d.kind === 'heli' ? 'Delivered to a helipad' : 'Delivered to the nearest road'}</small></span><button data-deliver="${i}">Deliver</button></div>`;
    });
    h += '</div>';
  } else if (app === 'homes') {
    h = '<h4>Homes</h4><div class="glist">';
    for (const p of PLACES.filter((x) => x.type === 'home')) {
      const own = S.homes.includes(p.id);
      h += `<div class="gi"><i class="hi${own ? ' own' : ''}">${UI_icon('home')}</i><span>${esc(p.name)}<small>${own ? (S.home === p.id ? 'Your home · you wake up here' : 'Owned') : 'For sale · ' + money(p.price) + (p.id === 'villa' ? ' (or earn it in the story)' : '')}</small></span><button data-wpx="${p.door.x}" data-wpz="${p.door.z}">Show</button></div>`;
    }
    h +=
      '</div><p class="sub">Walk up to a home’s door to buy it. Sleep in your bed to save the game and skip time.</p>' +
      BIZ_html();
  } else if (app === 'crew') {
    h = DUO_html();
  } else if (app === 'cheats') {
    h = CHT_html();
  } else if (app === 'stats') {
    const st = S.stats;
    const km = (m) => (m / 1000).toFixed(1) + ' km';
    h = `<table class="stats">
      <tr><td>Day</td><td>${S.day}</td></tr>
      <tr><td>Story progress</td><td>${S.story}/${MISSIONS.length}</td></tr>
      <tr><td>Side jobs done</td><td>${st.jobs}</td></tr>
      <tr><td>Golden shells</td><td>${S.shells.length}/${SHELLS.length}</td></tr>
      <tr><td>Stunt jumps</td><td>${S.jumps.length}/${RAMPS.length}</td></tr>
      <tr><td>Walked</td><td>${km(st.walked)}</td></tr><tr><td>Driven</td><td>${km(st.driven)}</td></tr><tr><td>Flown</td><td>${km(st.flown)}</td></tr>
      <tr><td>Money earned</td><td>${money(st.earned)}</td></tr><tr><td>Money spent</td><td>${money(st.spent)}</td></tr>
      <tr><td>Times busted</td><td>${st.busted}</td></tr><tr><td>Times knocked out</td><td>${st.wasted}</td></tr>
      <tr><td>Vehicles owned</td><td>${S.garage.length}</td></tr><tr><td>Homes owned</td><td>${S.homes.length}</td></tr>
      <tr><td>Businesses owned</td><td>${S.biz.length}/${BIZ_DEFS.length}</td></tr><tr><td>Viper corners taken</td><td>${S.turf.length}</td></tr>${S.cheat ? '<tr><td>Cheats</td><td>Used</td></tr>' : ''}</table>`;
  } else if (app === 'settings') {
    const q = SET.quality;
    h = `<h4>Graphics</h4>
      <div class="seg" id="sQual">${[
        ['low', 'Fast'],
        ['medium', 'Balanced'],
        ['high', 'Best'],
      ]
        .map((o) => `<button data-q="${o[0]}" class="${q === o[0] ? 'on' : ''}">${o[1]}</button>`)
        .join('')}</div>
      <h4>Sound</h4>
      ${UI_slider('sVol', 'Master', SET.volume, 0, 1, 0.05, UI_pct)}
      ${UI_slider('sSfx', 'Effects', SET.vSfx, 0, 1, 0.05, UI_pct)}
      ${UI_slider('sAmb', 'Ambience', SET.vAmb, 0, 1, 0.05, UI_pct)}
      ${UI_slider('sMus', 'Radio', SET.vMusic, 0, 1, 0.05, UI_pct)}
      <label class="set"><span>Station</span><select id="sRadio">${STATIONS.map((s, i) => `<option value="${i}">${s ? esc(s.name) : 'Off'}</option>`).join('')}</select></label>
      <h4>Controls</h4>
      ${UI_slider('sSens', 'Look speed', SET.sens, 0.3, 2.5, 0.1, (v) => (+v).toFixed(1) + '×')}
      ${UI_switch('sInv', 'Invert look up/down', SET.invert)}
      ${UI_switch('sHelp', 'Show tips', SET.help)}`;
  } else if (app === 'help') {
    const touch = MOBILE || IN.mode === 'touch';
    h = touch
      ? `<table class="stats keys">
      <tr><td>Move</td><td>Drag on the left side, past the ring to run</td></tr>
      <tr><td>Look</td><td>Drag on the right side</td></tr>
      <tr><td>Shoot</td><td>FIRE button: it aims at whoever is in front of you. SHOOT from a car</td></tr>
      <tr><td>Weapons</td><td>Tap the weapon at the top right to change, hold it for all of them</td></tr>
      <tr><td>Rob a store</td><td>Have a gun, walk up to the counter, tap the orange button</td></tr>
      <tr><td>Switch character</td><td>The two people beside the map button</td></tr>
      <tr><td>Crouch</td><td>CROUCH button: slow, but hard to see</td></tr>
      <tr><td>Get in or out</td><td>IN/OUT button</td></tr>
      <tr><td>Use, shop, talk</td><td>The orange button that appears</td></tr>
      <tr><td>Drive</td><td>GAS, BRAKE, stick to steer, DRIFT for the handbrake</td></tr>
      <tr><td>Plane</td><td>THR+ / THR− for throttle, stick to steer, pull down to lift off</td></tr>
      <tr><td>Helicopter</td><td>UP / DOWN, stick to fly and turn</td></tr>
      <tr><td>Parachute</td><td>Jump out high up, then tap JUMP</td></tr></table>`
      : `<table class="stats keys">
      <tr><th></th><th>Keyboard</th><th>Controller</th></tr>
      <tr><td>Move / steer</td><td>WASD</td><td>Left stick</td></tr>
      <tr><td>Look</td><td>Mouse</td><td>Right stick</td></tr>
      <tr><td>Aim / shoot</td><td>Right mouse / left mouse</td><td>LT / RT</td></tr>
      <tr><td>Weapons</td><td>Hold Q, T, the wheel or 1 to 9</td><td>Hold LB</td></tr>
      <tr><td>Reload</td><td>R</td><td>D-pad up</td></tr>
      <tr><td>Rob a store</td><td colspan="2">Have a gun, walk up to the counter, then E</td></tr>
      <tr><td>Switch character</td><td>Y</td><td>Both sticks pressed</td></tr>
      <tr><td>Partner: come / wait</td><td>N</td><td>Phone, Crew</td></tr>
      <tr><td>Sprint / jump</td><td>Shift / Space</td><td>X / A</td></tr>
      <tr><td>Crouch, sneak</td><td>Z</td><td>B</td></tr>
      <tr><td>Climb a low wall</td><td>Space at the wall</td><td>A</td></tr>
      <tr><td>Get in or out</td><td>F</td><td>Y</td></tr>
      <tr><td>Use, shop, talk</td><td>E</td><td>D-pad left/right</td></tr>
      <tr><td>Gas / brake</td><td>W / S</td><td>RT / LT</td></tr>
      <tr><td>Handbrake / horn</td><td>Space / H</td><td>A / B</td></tr>
      <tr><td>Camera views / radio</td><td>C / R</td><td>D-pad down / up</td></tr>
      <tr><td>Look behind</td><td>Hold B</td><td></td></tr>
      <tr><td>Map / phone</td><td>M / P or Esc</td><td>Back / Start</td></tr>
      <tr><td>Menus</td><td>Mouse, Tab, Enter, Esc</td><td>D-pad or stick, A picks, B back</td></tr>
      <tr><td>Plane</td><td colspan="2">W/S pitch, A/D roll, Q/E rudder, Shift throttle up, Z throttle down</td></tr>
      <tr><td>Helicopter</td><td colspan="2">W/S forward/back, A/D turn, Shift or Space up, Z down</td></tr>
      <tr><td>Parachute</td><td colspan="2">Jump out high up, then press F or Space</td></tr>
      <tr><td>Quit a mission</td><td>G</td><td></td></tr></table>`;
  }
  // a header bar on every app page; outside the game only settings can be opened, so no way back
  if (app !== 'home')
    h =
      `<div class="pHead">${inGame ? `<button class="back" data-app="home" aria-label="Back">${UI_icon('back')}</button>` : '<span></span>'}<h3>${UI_APP_TITLE[app] || ''}</h3><span></span></div><div class="pPage">` +
      h +
      '</div>';
  el.innerHTML = h;
  el.scrollTop = 0;
  $('UI_pClock').textContent =
    UI_H.clock ||
    `${String(Math.floor(S.time) % 24).padStart(2, '0')}:${String(Math.floor((S.time % 1) * 60)).padStart(2, '0')}`;
  el.querySelectorAll('[data-app]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.app === 'map') {
        closePhone();
        openMap();
        return;
      }
      if (b.dataset.app === 'save') {
        S.pos = savePos();
        toast(writeSave() ? 'Game saved.' : 'Could not save (storage is full or blocked).');
        return;
      }
      PHONE.app = b.dataset.app;
      renderPhone();
    }),
  );
  el.querySelectorAll('[data-act]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.act === 'resume') closePhone();
      else if (b.dataset.act === 'quitMission') {
        closePhone();
        if (MS.cur) failMission('You quit');
      } else if (b.dataset.act === 'quit' || b.dataset.act === 'lobby') {
        S.pos = savePos();
        writeSave();
        $('fade').classList.add('on');
        const to = b.dataset.act === 'lobby' ? $('lobbyLink').href : null;
        setTimeout(() => (to ? location.assign(to) : location.reload()), 320);
      }
    }),
  );
  el.querySelectorAll('[data-crew]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.crew === 'team') {
        DUO_team();
        return renderPhone();
      }
      const why = DUO_whyNot();
      if (why) return toast(why);
      closePhone();
      DUO_swap();
    }),
  );
  el.querySelectorAll('[data-biz]').forEach((b) =>
    b.addEventListener('click', () => {
      const keep = el.scrollTop;
      BIZ_buy(b.dataset.biz);
      renderPhone();
      el.scrollTop = keep;
    }),
  );
  el.querySelectorAll('[data-cht]').forEach((b) =>
    b.addEventListener('click', () => {
      const keep = el.scrollTop;
      CHT_run(b.dataset.cht);
      el.scrollTop = keep;
    }),
  );
  el.querySelectorAll('[data-deliver]').forEach((b) =>
    b.addEventListener('click', () => {
      const g = S.garage[+b.dataset.deliver];
      if (PL.indoor) return toast('Step outside first.');
      const v = deliverVehicle(g, null);
      WAYPOINT = { x: v.pos.x, z: v.pos.z };
      gpsT = 0;
      toast(`${VDEFS[g.id].name} delivered. Follow the purple line.`);
      closePhone();
    }),
  );
  el.querySelectorAll('[data-wp]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.wp;
      const p = id === 'm' ? storyMission().at() : SIDE.find((a) => a.id === id).at();
      WAYPOINT = { x: p.x, z: p.z };
      gpsT = 0;
      closePhone();
      toast('Waypoint set.');
      sfx('waypoint');
    }),
  );
  el.querySelectorAll('[data-wpx]').forEach((b) =>
    b.addEventListener('click', () => {
      WAYPOINT = { x: +b.dataset.wpx, z: +b.dataset.wpz };
      gpsT = 0;
      closePhone();
      toast('Waypoint set.');
      sfx('waypoint');
    }),
  );
  if (app === 'settings') {
    $('sRadio').value = SET.radio;
    $('sQual')
      .querySelectorAll('[data-q]')
      .forEach((b) =>
        b.addEventListener('click', () => {
          SET.quality = b.dataset.q;
          SET.qPicked = true;
          saveSettings();
          applyQuality();
          refreshEnv(true);
          $('sQual')
            .querySelectorAll('[data-q]')
            .forEach((x) => x.classList.toggle('on', x === b));
          if (SET.quality === 'high') toast('Reload the game for the smoothest edges.');
        }),
      );
    const out = (id, txt) => {
      const o = el.querySelector(`output[data-for="${id}"]`);
      if (o) o.textContent = txt;
    };
    const vol = (id, fn) =>
      $(id).addEventListener('input', (e) => {
        fn(+e.target.value);
        out(id, UI_pct(+e.target.value));
        saveSettings();
      });
    vol('sVol', setVolume);
    vol('sSfx', (v) => UI_setBusVolume('sfx', v));
    vol('sAmb', (v) => UI_setBusVolume('amb', v));
    vol('sMus', (v) => UI_setBusVolume('music', v));
    $('sSfx').addEventListener('change', () => sfx('notify'));
    $('sSens').addEventListener('input', (e) => {
      SET.sens = +e.target.value;
      out('sSens', SET.sens.toFixed(1) + '×');
      saveSettings();
    });
    $('sInv').addEventListener('change', (e) => ((SET.invert = e.target.checked), saveSettings()));
    $('sHelp').addEventListener('change', (e) => ((SET.help = e.target.checked), saveSettings()));
    $('sRadio').addEventListener('change', (e) => ((SET.radio = +e.target.value), saveSettings()));
  }
}
function savePos() {
  // aboard the Skyline: where it is taking you, at the foot of that station's stair
  if (MET.ride) return { x: MET.ride.to.foot.x, z: MET.ride.to.foot.z, h: MET.ride.to.h + Math.PI };
  // indoors: out on the step, as leaving does (the door itself is in the wall's line, and you came back in it)
  if (PL.indoor) {
    const p = PL.indoor.place,
      f = p.face || 0;
    return { x: p.door.x + Math.sin(f) * 1.8, z: p.door.z + Math.cos(f) * 1.8, h: f };
  }
  const q = PL.veh ? PL.veh.pos : PL;
  if (PL.veh && (PL.veh.kind === 'boat' || PL.veh.kind === 'plane' || PL.veh.kind === 'heli')) return null;
  // the height too: saved standing on a roof (or a pier, a stoop), you come back on it, not in the street
  // inside the building's walls
  return { x: q.x, y: Math.round(q.y * 100) / 100, z: q.z, h: PL.veh ? PL.veh.h : PL.h };
}
// a soft click for every menu button (the shop plays its own sounds)
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('button, .set input');
  if (b && !b.closest('#shop') && !b.closest('#touch')) sfx('click');
});
