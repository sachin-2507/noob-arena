/* Palmora vehicles: models built from extruded side profiles, and handling for cars, motorbikes, boats,
   the plane and the helicopter. Every vehicle reads the same controls (vehicle.ctl), whoever drives it. */
'use strict';

const VDEFS = {
  breeze: {
    name: 'Breeze',
    kind: 'car',
    body: 'hatch',
    price: 7000,
    len: 3.9,
    wid: 1.75,
    hgt: 1.5,
    wr: 0.31,
    accel: 8.5,
    top: 41,
    brake: 16,
    grip: 8,
    steer: 0.62,
  },
  coaster: {
    name: 'Coaster',
    kind: 'car',
    body: 'sedan',
    price: 12000,
    len: 4.6,
    wid: 1.85,
    hgt: 1.45,
    wr: 0.33,
    accel: 9.5,
    top: 46,
    brake: 17,
    grip: 8.5,
    steer: 0.58,
  },
  venturo: {
    name: 'Venturo',
    kind: 'car',
    body: 'suv',
    price: 26000,
    len: 4.8,
    wid: 2.0,
    hgt: 1.85,
    wr: 0.38,
    accel: 9.5,
    top: 45,
    brake: 16,
    grip: 8,
    steer: 0.55,
  },
  hauler: {
    name: 'Hauler',
    kind: 'car',
    body: 'pickup',
    price: 19000,
    len: 5.3,
    wid: 2.0,
    hgt: 1.85,
    wr: 0.4,
    accel: 9,
    top: 43,
    brake: 15,
    grip: 7.5,
    steer: 0.52,
  },
  stallion: {
    name: 'Stallion GT',
    kind: 'car',
    body: 'muscle',
    price: 48000,
    len: 4.8,
    wid: 1.95,
    hgt: 1.32,
    wr: 0.35,
    accel: 13,
    top: 60,
    brake: 18,
    grip: 7.5,
    steer: 0.55,
  },
  vortex: {
    name: 'Vortex',
    kind: 'car',
    body: 'super',
    price: 185000,
    len: 4.5,
    wid: 2.0,
    hgt: 1.15,
    wr: 0.34,
    accel: 17,
    top: 80,
    brake: 24,
    grip: 11,
    steer: 0.55,
  },
  firetruck: {
    name: 'Fire engine',
    kind: 'car',
    fireTruck: true,
    len: 8.6,
    wid: 2.5,
    hgt: 3.2,
    wr: 0.52,
    accel: 6.6,
    top: 30,
    brake: 11,
    grip: 6.8,
    steer: 0.46,
    color: 0xb0121a,
  },
  ambulance: {
    name: 'Ambulance',
    kind: 'car',
    body: 'van',
    len: 5.2,
    wid: 2.05,
    hgt: 2.3,
    wr: 0.38,
    accel: 8.5,
    top: 40,
    brake: 15,
    grip: 7.4,
    steer: 0.5,
    color: 0xf6f7f8,
    medic: true,
  },
  van: {
    name: 'Box Van',
    kind: 'car',
    body: 'van',
    price: 15000,
    len: 5.2,
    wid: 2.05,
    hgt: 2.3,
    wr: 0.38,
    accel: 7,
    top: 36,
    brake: 13,
    grip: 7,
    steer: 0.5,
  },
  // Palmora Transit's city bus (bus.js): not for sale; they run in the traffic and stop at the shelters
  bus: {
    name: 'City bus',
    kind: 'car',
    bus: true,
    len: 12,
    wid: 2.55,
    hgt: 3.15,
    wr: 0.5,
    accel: 4.6,
    top: 23,
    brake: 9,
    grip: 6.4,
    steer: 0.6,
    color: 0xf1f2ef,
  },
  cab: {
    name: 'Taxi',
    kind: 'car',
    body: 'sedan',
    len: 4.6,
    wid: 1.85,
    hgt: 1.45,
    wr: 0.33,
    accel: 9.5,
    top: 46,
    brake: 17,
    grip: 8.5,
    steer: 0.58,
    color: 0xf6c21b,
    taxi: true,
  },
  patrol: {
    name: 'Police Cruiser',
    kind: 'car',
    body: 'sedan',
    len: 4.9,
    wid: 1.9,
    hgt: 1.45,
    wr: 0.34,
    accel: 12.5,
    top: 58,
    brake: 20,
    grip: 9.5,
    steer: 0.58,
    color: 0xf2f2f2,
    police: true,
  },
  zipper: {
    name: 'Zipper Scooter',
    kind: 'bike',
    body: 'scooter',
    price: 2500,
    len: 1.8,
    wid: 0.7,
    hgt: 1.1,
    wr: 0.24,
    accel: 7,
    top: 26,
    brake: 14,
    grip: 10,
    steer: 0.7,
  },
  razor: {
    name: 'Razor 600',
    kind: 'bike',
    body: 'sport',
    price: 16000,
    len: 2.1,
    wid: 0.75,
    hgt: 1.15,
    wr: 0.32,
    accel: 15,
    top: 72,
    brake: 20,
    grip: 11,
    steer: 0.6,
  },
  cruiser: {
    name: 'Road Cruiser',
    kind: 'bike',
    body: 'chopper',
    price: 12000,
    len: 2.4,
    wid: 0.85,
    hgt: 1.1,
    wr: 0.34,
    accel: 10,
    top: 52,
    brake: 15,
    grip: 9,
    steer: 0.55,
  },
  speedboat: {
    name: 'Wave Runner',
    kind: 'boat',
    body: 'speed',
    price: 30000,
    len: 7,
    wid: 2.4,
    hgt: 1.2,
    accel: 9,
    top: 40,
    grip: 1.6,
    steer: 0.9,
  },
  jetski: {
    name: 'Sea Hopper',
    kind: 'boat',
    body: 'jetski',
    price: 9000,
    len: 3,
    wid: 1.1,
    hgt: 0.9,
    accel: 11,
    top: 31,
    grip: 2.2,
    steer: 1.2,
  },
  skylark: {
    name: 'Skylark',
    kind: 'plane',
    price: 95000,
    len: 8.6,
    wid: 11,
    hgt: 2.8,
    thrust: 14,
    top: 85,
    stall: 26,
  },
  dragonfly: { name: 'Dragonfly', kind: 'heli', price: 160000, len: 9, wid: 2.2, hgt: 3, top: 50 },
  // the army's fighter at Fort Palmora (tank.js builds it): fast, needs speed to fly and a long way to land
  armyjet: {
    name: 'Fighter jet',
    kind: 'plane',
    jet: true,
    army: true,
    len: 15,
    wid: 9.8,
    hgt: 4.9,
    thrust: 19, // with its lower drag, about 1.9 g off the line at full power and 160 m/s flat out
    drag: 0.00074,
    top: 160,
    stall: 40,
    pitchK: 1.25,
    rollK: 1.7,
    color: 0x7d8ba0, // a blue-grey, as air-superiority greys are (a plain grey went brown in the shade)
  },
  // the air unit: comes over from three stars (weapons.js flies it)
  policeheli: {
    name: 'Police helicopter',
    kind: 'heli',
    police: true,
    len: 9,
    wid: 2.2,
    hgt: 3,
    top: 50,
    color: 0x1d2f6f,
  },
  // the army's: on the pad at Fort Palmora, in matte olive drab with stub wings and rocket pods
  armyheli: {
    name: 'Army helicopter',
    kind: 'heli',
    army: true,
    len: 9,
    wid: 2.2,
    hgt: 3,
    top: 55,
    color: 0x4a5236,
  },
  // the army's cargo truck: six wheels, a canvas-covered bed, heavy and slow off the line
  armytruck: {
    name: 'Army truck',
    kind: 'car',
    truck: true,
    army: true,
    len: 7.0,
    wid: 2.45,
    hgt: 3.0,
    wr: 0.56,
    accel: 6.5,
    top: 27,
    brake: 11,
    grip: 6.8,
    steer: 0.5,
    color: 0x535a35,
  },
  // the army's main battle tank: on tracks (it turns on the spot), slow, very heavy and armoured, with a turret
  // that follows your aim. Not for sale: it waits in the hangar at Fort Palmora
  tank: {
    name: 'Army tank',
    kind: 'car',
    tank: true,
    army: true,
    len: 7.6,
    wid: 3.0,
    hgt: 2.4,
    wr: 0.36,
    accel: 5.2,
    top: 17,
    brake: 14,
    grip: 9,
    steer: 1,
    color: 0x535a35,
  },
  // the marine unit: comes out after you when you run by sea; a touch slower than the Wave Runner flat out
  patrolboat: {
    name: 'Police Boat',
    kind: 'boat',
    body: 'speed',
    police: true,
    len: 8,
    wid: 2.7,
    hgt: 2.6,
    accel: 8.5,
    top: 35,
    grip: 1.8,
    steer: 0.85,
    color: 0x1d2f6f,
  },
};
const SHOP_CARS = [
  'breeze',
  'coaster',
  'hauler',
  'van',
  'venturo',
  'stallion',
  'vortex',
  'zipper',
  'cruiser',
  'razor',
];
const SHOP_BOATS = ['jetski', 'speedboat'];
const SHOP_AIR = ['skylark', 'dragonfly'];
const TRAFFIC_MIX = [
  'breeze',
  'breeze',
  'coaster',
  'coaster',
  'coaster',
  'venturo',
  'hauler',
  'van',
  'cab',
  'cab',
  'stallion',
  'zipper',
  'razor',
  'vortex',
];
const PAINTS = [
  0xd62f3f, 0x1d1f22, 0xf2f2f2, 0x9aa3ad, 0x2d6cdf, 0x1d2f6f, 0x2fa84f, 0xf28b1d, 0xffd23f, 0x7d4cc8,
  0x22a6b3, 0x6b4425, 0xe65aa0, 0x444b52,
];
/* what the town's own cars are painted, in the shares real roads show: white, black, the greys and silver four
   in five, then blues and reds, and only the odd brown, beige, green, yellow, orange or purple one. PAINTS (all
   colours alike) stay for the spray shop and the player's own cars */
const TOWN_PAINTS = [
  [0xf2f2f2, 22], // white
  [0xe6e3dc, 12], // pearl white
  [0x16171a, 19], // black
  [0x4a4f55, 10], // dark grey
  [0x71777d, 8], // grey
  [0xb4bac0, 11], // silver
  [0x1d2f6f, 4], // dark blue
  [0x2f5a9a, 4], // blue
  [0x9c1a20, 4], // dark red
  [0xc0262e, 3], // red
  [0x5e4330, 1], // brown
  [0xbfae8e, 1], // beige
  [0x2f4a38, 1], // dark green
  [0xd9a92a, 0.6], // yellow
  [0xd8681d, 0.5], // orange
  [0x4a2f6b, 0.4], // purple
];
const TOWN_PAINT_C = TOWN_PAINTS.map((p) => p[0]),
  TOWN_PAINT_W = TOWN_PAINTS.map((p) => p[1]);
const VH_townPaint = () => wpickR(TOWN_PAINT_C, TOWN_PAINT_W);

/* ---------------- models ---------------- */
// side profiles [along the car -0.5..0.5, height 0..1], rear bottom first, front bottom last
const PROFILES = {
  sedan: [
    [-0.5, 0.24],
    [-0.5, 0.52],
    [-0.45, 0.58],
    [-0.3, 0.6],
    [-0.2, 0.95],
    [0.1, 0.98],
    [0.25, 0.62],
    [0.46, 0.56],
    [0.5, 0.44],
    [0.5, 0.24],
  ],
  hatch: [
    [-0.5, 0.24],
    [-0.5, 0.58],
    [-0.45, 0.95],
    [0.08, 0.98],
    [0.26, 0.62],
    [0.46, 0.56],
    [0.5, 0.44],
    [0.5, 0.24],
  ],
  suv: [
    [-0.5, 0.24],
    [-0.5, 0.95],
    [-0.46, 1],
    [0.16, 1],
    [0.3, 0.66],
    [0.48, 0.62],
    [0.5, 0.46],
    [0.5, 0.24],
  ],
  pickup: [
    [-0.5, 0.24],
    [-0.5, 0.62],
    [-0.06, 0.62],
    [-0.06, 0.98],
    [0.14, 1],
    [0.26, 0.66],
    [0.48, 0.62],
    [0.5, 0.46],
    [0.5, 0.24],
  ],
  muscle: [
    [-0.5, 0.27],
    [-0.5, 0.58],
    [-0.32, 0.6],
    [-0.18, 0.92],
    [0.06, 0.94],
    [0.2, 0.64],
    [0.5, 0.55],
    [0.5, 0.27],
  ],
  super: [
    [-0.5, 0.27],
    [-0.5, 0.62],
    [-0.28, 0.67],
    [-0.1, 0.96],
    [0.06, 0.96],
    [0.3, 0.7],
    [0.42, 0.64],
    [0.5, 0.45],
    [0.5, 0.27],
  ],
  van: [
    [-0.5, 0.2],
    [-0.5, 0.97],
    [-0.47, 1],
    [0.3, 1],
    [0.42, 0.7],
    [0.5, 0.56],
    [0.5, 0.2],
  ],
};
// the glasshouse of each body: rear bottom, rear top, front top, front bottom
const GLASS_PROFILES = {
  sedan: [
    [-0.29, 0.6],
    [-0.2, 0.93],
    [0.1, 0.95],
    [0.24, 0.62],
  ],
  hatch: [
    [-0.44, 0.6],
    [-0.43, 0.93],
    [0.08, 0.95],
    [0.25, 0.62],
  ],
  suv: [
    [-0.48, 0.66],
    [-0.47, 0.96],
    [0.16, 0.97],
    [0.29, 0.67],
  ],
  pickup: [
    [-0.05, 0.64],
    [-0.05, 0.94],
    [0.14, 0.96],
    [0.25, 0.67],
  ],
  muscle: [
    [-0.31, 0.6],
    [-0.18, 0.89],
    [0.06, 0.91],
    [0.19, 0.64],
  ],
  super: [
    [-0.27, 0.67],
    [-0.1, 0.93],
    [0.06, 0.93],
    [0.29, 0.71],
  ],
  van: [
    [0.1, 0.72],
    [0.1, 0.96],
    [0.3, 0.97],
    [0.41, 0.71],
  ],
};
const VMAT = {
  glass: new THREE.MeshStandardMaterial({ color: 0x1b2632, roughness: 0.05, metalness: 0.9 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.25, metalness: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xe0e4e8, roughness: 0.15, metalness: 1 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.7 }),
  head: new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff2d0,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  }),
  tail: new THREE.MeshStandardMaterial({
    color: 0x8a1010,
    emissive: 0xff2020,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  }),
  brake: new THREE.MeshBasicMaterial({ color: 0xff3030 }),
  red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  lampW: new THREE.MeshBasicMaterial({ color: 0xfff6e6 }),
  // a warning lamp's lens when it is not lit: dark red, or clear over the reflector
  lensR: new THREE.MeshStandardMaterial({ color: 0x5c0f13, roughness: 0.25, metalness: 0.1 }),
  lensW: new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.2, metalness: 0.3 }),
  blue: new THREE.MeshBasicMaterial({ color: 0x2a5bff }),
  off: new THREE.MeshStandardMaterial({ color: 0x333333 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8 }),
  // a burnt-out shell: see VH_burnOBC (body) and wreckTrim (wheels and fittings); the window openings, their glass
  // gone, show the black of the burnt cab
  wreck: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.08 }),
  wreckTrim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.1 }),
  wreckHole: new THREE.MeshStandardMaterial({ color: 0x070605, roughness: 1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.4 }),
};
const GEO_CACHE = {};
const BOX = new THREE.BoxGeometry(1, 1, 1);
function part(parent, geo, m, x, y, z, sx, sy, sz) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  if (sx !== undefined) o.scale.set(sx, sy, sz);
  o.castShadow = true;
  parent.add(o);
  return o;
}

/* ---- one texture atlas for every vehicle: white, number plate, wheel faces, tread and grille ----
   Small parts are merged per model into one mesh coloured by vertex colours, so a car is a handful of
   draw calls. Plates carry a made-up Palmora registration, never a real one. */
const VH_TW = 512,
  VH_TH = 256;
const VH_R = (x0, y0, x1, y1) => [x0 / VH_TW, 1 - y1 / VH_TH, x1 / VH_TW, 1 - y0 / VH_TH];
const VH_UV = {
  white: [40 / VH_TW, 1 - 40 / VH_TH],
  plate: VH_R(2, 98, 126, 126),
  wheel: VH_R(128, 0, 256, 128),
  spoke: VH_R(0, 128, 128, 256),
  tread: VH_R(128, 128, 256, 256),
  grille: VH_R(258, 2, 382, 62),
  police: VH_R(258, 66, 510, 126),
  amb: VH_R(258, 132, 510, 190),
  fire: VH_R(322, 202, 510, 250),
  life: VH_R(257, 193, 319, 255),
  badge: VH_R(448, 2, 508, 62),
  full: [0, 0, 1, 1],
};
function VH_drawWheel(g, cx, cy, R, wire) {
  const disc = (r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  };
  disc(R, '#141416');
  g.strokeStyle = '#2a2a2e';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, R * 0.9, 0, Math.PI * 2);
  g.stroke();
  const rr = wire ? R * 0.82 : R * 0.64;
  disc(rr, '#a7adb4');
  disc(rr * 0.88, '#1f2124');
  if (wire) {
    g.strokeStyle = '#c9cdd2';
    g.lineWidth = 1.2;
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2,
        b = a + (k % 2 ? 0.5 : -0.5);
      g.beginPath();
      g.moveTo(cx + Math.cos(b) * rr * 0.16, cy + Math.sin(b) * rr * 0.16);
      g.lineTo(cx + Math.cos(a) * rr * 0.88, cy + Math.sin(a) * rr * 0.88);
      g.stroke();
    }
    disc(rr * 0.2, '#8d9298');
  } else {
    g.fillStyle = '#c6cbd1';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a - 0.22) * rr * 0.25, cy + Math.sin(a - 0.22) * rr * 0.25);
      g.lineTo(cx + Math.cos(a - 0.17) * rr * 0.9, cy + Math.sin(a - 0.17) * rr * 0.9);
      g.lineTo(cx + Math.cos(a + 0.17) * rr * 0.9, cy + Math.sin(a + 0.17) * rr * 0.9);
      g.lineTo(cx + Math.cos(a + 0.22) * rr * 0.25, cy + Math.sin(a + 0.22) * rr * 0.25);
      g.fill();
    }
    disc(rr * 0.3, '#b5bac0');
    g.fillStyle = '#55595f';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
      g.beginPath();
      g.arc(cx + Math.cos(a) * rr * 0.19, cy + Math.sin(a) * rr * 0.19, 2, 0, Math.PI * 2);
      g.fill();
    }
    disc(rr * 0.09, '#3b3f44');
  }
}
const VH_ATLAS = canvasTex(VH_TW, VH_TH, (g) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, VH_TW, VH_TH);
  // number plate: a cream plate, a little state line and a made-up code
  g.fillStyle = '#f3f0e4';
  g.fillRect(0, 96, 128, 32);
  g.strokeStyle = '#27406a';
  g.lineWidth = 2;
  g.strokeRect(3, 99, 122, 26);
  g.fillStyle = '#27406a';
  g.font = 'bold 6px sans-serif';
  g.textAlign = 'center';
  g.fillText('PALMORA  SUNSHINE COAST', 64, 106);
  g.fillStyle = '#16181c';
  g.font = 'bold 16px monospace';
  g.fillText('PLM 7K3', 64, 123);
  VH_drawWheel(g, 192, 64, 63, false);
  VH_drawWheel(g, 64, 192, 63, true);
  // tyre tread: grooves around, sipes across
  g.fillStyle = '#1d1d1f';
  g.fillRect(128, 128, 128, 128);
  g.fillStyle = '#0c0c0d';
  for (const y of [150, 176, 206, 232]) g.fillRect(128, y, 128, 5);
  for (let x = 128; x < 256; x += 8) g.fillRect(x, 128, 2, 128);
  // grille: dark mesh with a bright frame
  g.fillStyle = '#121315';
  g.fillRect(256, 0, 128, 64);
  g.fillStyle = '#34383d';
  for (let y = 6; y < 62; y += 7) g.fillRect(260, y, 120, 3);
  for (let x = 262; x < 382; x += 12) g.fillRect(x, 4, 2, 56);
  g.strokeStyle = '#a9afb6';
  g.lineWidth = 3;
  g.strokeRect(259, 3, 122, 58);
  // police door lettering and the round badge, on a clear ground: their decal material drops the clear pixels
  g.clearRect(256, 64, 256, 64);
  g.fillStyle = '#1d2f6f';
  g.font = 'bold 64px Arial, Helvetica, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('POLICE', 384, 99, 246);
  g.clearRect(446, 0, 66, 64);
  const disc = (r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(478, 32, r, 0, Math.PI * 2);
    g.fill();
  };
  disc(29, '#b8922e');
  disc(26, '#e0bd57');
  disc(20, '#1d2f6f');
  g.fillStyle = '#e8c766';
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5,
      r = k % 2 ? 6.5 : 15;
    g.lineTo(478 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  // an ambulance's side lettering, and the star of life: a blue six-armed cross edged in white, with the white
  // staff and the serpent wound round it
  g.clearRect(256, 128, 256, 128);
  g.fillStyle = '#c4161c';
  g.font = 'bold 58px Arial, Helvetica, sans-serif';
  g.fillText('AMBULANCE', 384, 161, 246);
  // a fire engine's door lettering: gold leaf with a dark edge
  g.font = 'bold 40px Georgia, serif';
  g.lineWidth = 5;
  g.strokeStyle = '#3a2a08';
  g.strokeText('FIRE DEPT', 416, 227, 180);
  g.fillStyle = '#e9c24a';
  g.fillText('FIRE DEPT', 416, 227, 180);
  g.save();
  g.translate(288, 224);
  for (const [c, hw, hl] of [
    ['#ffffff', 9.5, 30],
    ['#1f5bb5', 7.5, 28],
  ]) {
    g.fillStyle = c;
    for (let k = 0; k < 3; k++) {
      g.save();
      g.rotate((k * Math.PI) / 3);
      g.fillRect(-hw, -hl, hw * 2, hl * 2);
      g.restore();
    }
  }
  g.fillStyle = '#ffffff';
  g.fillRect(-1.6, -21, 3.2, 42);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.2;
  g.beginPath();
  for (let y = -15; y <= 17; y++) g.lineTo(Math.sin(y * 0.42) * 5, y);
  g.stroke();
  g.beginPath();
  g.arc(Math.sin(-15 * 0.42) * 5, -16.5, 2.4, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.restore();
});
// soft broken foam for boat wakes
const VH_FOAM = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.45})`;
    g.beginPath();
    g.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
});
const VH_glowMat = (c, op) =>
  new THREE.MeshBasicMaterial({
    map: TX.glow,
    color: c,
    transparent: true,
    opacity: op,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
  });
const VH_MAT = {
  // flight helmets and suits (vertex colours, a little gloss)
  gear: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.12 }),
  // aircraft glazing you can see in through, a hair of tint
  airGlass: new THREE.MeshStandardMaterial({
    color: 0xa9b7bd,
    transparent: true,
    opacity: 0.26,
    roughness: 0.04,
    metalness: 0.5,
    depthWrite: false,
  }),
  trim: new THREE.MeshStandardMaterial({
    map: VH_ATLAS,
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.2,
  }),
  // lettering on police doors: only the letters are drawn (police cars alone use it)
  decal: new THREE.MeshStandardMaterial({
    map: VH_ATLAS,
    vertexColors: true,
    alphaTest: 0.5,
    roughness: 0.35,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }),
  cabin: new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.95 }),
  side: new THREE.MeshStandardMaterial({
    color: 0x2a3a48,
    roughness: 0.04,
    metalness: 0.5,
    transparent: true,
    opacity: 0.5,
  }),
  crack: new THREE.MeshStandardMaterial({
    color: 0x9aa4ad,
    roughness: 0.6,
    metalness: 0.1,
    transparent: true,
    opacity: 0.75,
  }),
  shield: new THREE.MeshStandardMaterial({ color: 0x16212b, roughness: 0.04, metalness: 0.85 }),
  headOff: new THREE.MeshStandardMaterial({
    color: 0xdfe5ea,
    emissive: 0xfff1d6,
    emissiveIntensity: 0.08,
    roughness: 0.12,
    metalness: 0.5,
  }),
  headOn: new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff1d6,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  }),
  tailOff: new THREE.MeshStandardMaterial({
    color: 0x6e0a0e,
    emissive: 0xff1a14,
    emissiveIntensity: 0.12,
    roughness: 0.2,
  }),
  // pure red light: brighter or with any green in it, the tone mapping pushed the brake lamps to orange,
  // the same as the indicators beside them
  tailOn: new THREE.MeshStandardMaterial({
    color: 0x7a0000,
    emissive: 0xff0000,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  }),
  tailBrake: new THREE.MeshStandardMaterial({
    color: 0x8a0000,
    emissive: 0xff0000,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  }),
  glowF: VH_glowMat(0xfff0d8, 0.9),
  glowR: VH_glowMat(0xff1a0a, 1),
  glowRdim: VH_glowMat(0xff1a0a, 0.45),
  glowNav: VH_glowMat(0xffffff, 0.9),
  wake: new THREE.MeshBasicMaterial({
    map: VH_FOAM,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  }),
};

/* ---- geometry builder: parts are baked into one buffer with a vertex colour each ---- */
const VH_col = new THREE.Color(),
  VH_m4 = new THREE.Matrix4(),
  VH_eu = new THREE.Euler();
/* ---- aircrew: a flight helmet (grey shell, the visor's housing on the brow, the tinted visor down, an olive
   oxygen mask with its valve, straps and hose) about the head's centre, +z forward; and a pilot seated from the
   waist up (flight suit, harness, the helmet), placed by the seat ---- */
function VH_helmetAdd(B, M, shell) {
  const PI = Math.PI;
  const sph = (pS, pL, tS, tL, sx, sy, sz, y, z, hex) => {
    const g = new THREE.SphereGeometry(1, 16, 8, pS, pL, tS, tL).scale(sx, sy, sz).translate(0, y, z);
    if (M) g.applyMatrix4(M);
    VH_add(B, g, hex);
    g.dispose();
  };
  const ell = (sx, sy, sz, x, y, z, hex, rx) => {
    const g = new THREE.SphereGeometry(1, 10, 6).scale(sx, sy, sz);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    if (M) g.applyMatrix4(M);
    VH_add(B, g, hex);
    g.dispose();
  };
  const P = (x, y, z) => {
    const p = new THREE.Vector3(x, y, z);
    return M ? p.applyMatrix4(M) : p;
  };
  // the shell: a full dome down to the brow, then on round the sides and back to below the ears
  sph(0, 2 * PI, 0, PI * 0.45, 0.174, 0.172, 0.19, 0.02, -0.012, shell);
  sph(PI * 0.5 + 0.95, 2 * PI - 1.9, PI * 0.45, PI * 0.25, 0.174, 0.172, 0.19, 0.02, -0.012, shell);
  sph(PI * 0.5 - 1.05, 2.1, PI * 0.3, PI * 0.13, 0.186, 0.184, 0.2, 0.02, -0.012, shadeHex(shell, 0.78));
  sph(PI * 0.5 - 0.98, 1.96, PI * 0.43, PI * 0.17, 0.184, 0.182, 0.2, 0.02, -0.012, 0x2a2316);
  ell(0.068, 0.07, 0.07, 0, -0.07, 0.115, 0x464a3c, 0.3);
  ell(0.026, 0.026, 0.03, 0, -0.1, 0.18, 0x2c2e28);
  const a = P(0, -0.12, 0.18),
    b = P(0.035, -0.24, 0.15);
  VH_tube(B, 0x3a3d33, 0.018, [a.x, a.y, a.z], [b.x, b.y, b.z]);
  for (const s of [-1, 1]) ell(0.012, 0.03, 0.03, s * 0.115, -0.03, 0.07, 0x2c2e28);
}
function VH_pilotAdd(B, x, y, z, suit, shell) {
  const HARN = 0x34362c;
  VH_ell(B, suit, 0.2, 0.3, 0.14, x, y + 0.65, z, 0, 0, 0, 14);
  VH_ell(B, suit, 0.24, 0.11, 0.13, x, y + 0.87, z - 0.01, 0, 0, 0, 14);
  for (const s of [-1, 1]) {
    VH_ell(B, suit, 0.065, 0.17, 0.07, x + s * 0.24, y + 0.73, z + 0.04, 0.35, 0, s * 0.1);
    VH_box(B, HARN, 0.05, 0.34, 0.03, x + s * 0.085, y + 0.75, z + 0.13, -0.12);
  }
  VH_cyl(B, suit, 0.06, 0.07, 0.12, x, y + 0.98, z);
  VH_helmetAdd(
    B,
    new THREE.Matrix4().makeTranslation(x, y + 1.125, z + 0.01).scale(new THREE.Vector3(0.93, 0.93, 0.93)),
    shell,
  );
}
function VH_geo() {
  return { pos: [], nor: [], uv: [], col: [] };
}
// rect: atlas rectangle for the uvs (white when left out); face: only that box face gets the rect
function VH_add(B, geo, hex, rect, face) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv;
  const c = typeof hex === 'number' ? VH_col.setHex(hex) : hex;
  for (let i = 0; i < p.count; i++) {
    B.pos.push(p.getX(i), p.getY(i), p.getZ(i));
    B.nor.push(n.getX(i), n.getY(i), n.getZ(i));
    const tex = rect && u && (face === undefined || (i >= face * 6 && i < face * 6 + 6));
    if (tex) B.uv.push(rect[0] + u.getX(i) * (rect[2] - rect[0]), rect[1] + u.getY(i) * (rect[3] - rect[1]));
    else B.uv.push(VH_UV.white[0], VH_UV.white[1]);
    B.col.push(c.r, c.g, c.b);
  }
  if (g !== geo) g.dispose();
}
function VH_build(B) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.computeBoundingSphere();
  return g;
}
function VH_place(g, x, y, z, rx, ry, rz) {
  if (rx || ry || rz) g.applyMatrix4(VH_m4.makeRotationFromEuler(VH_eu.set(rx || 0, ry || 0, rz || 0)));
  g.translate(x, y, z);
  return g;
}
function VH_box(B, hex, sx, sy, sz, x, y, z, rx, ry, rz, rect, face) {
  const g = VH_place(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz);
  VH_add(B, g, hex, rect, face);
  g.dispose();
}
// seg: segments round (12 when left out); small parts use fewer
function VH_ell(B, hex, sx, sy, sz, x, y, z, rx, ry, rz, seg) {
  const g = VH_place(
    new THREE.SphereGeometry(1, seg || 12, seg ? Math.max(3, Math.round(seg * 0.6)) : 8).scale(sx, sy, sz),
    x,
    y,
    z,
    rx,
    ry,
    rz,
  );
  VH_add(B, g, hex);
  g.dispose();
}
// a shell drawn over sections along the vehicle (body.js BOD_loft): rows of [z, half width, top, bottom, shift x],
// front first; p squares the section off
function VH_form(B, hex, rows, p, o) {
  const g = BOD_loft(
    rows.map(([z, w, t, b, x]) => [-z, w, (t - b) / 2, (t - b) / 2, x || 0, (t + b) / 2]),
    Object.assign({ n: 14, sub: 3, p: p || 2.4 }, o),
  ).applyMatrix4(BOD_FORE);
  VH_add(B, g, hex);
  g.dispose();
}
function VH_cyl(B, hex, rt, rb, len, x, y, z, rx, ry, rz, seg) {
  const g = VH_place(new THREE.CylinderGeometry(rt, rb, len, seg || 8), x, y, z, rx, ry, rz);
  VH_add(B, g, hex);
  g.dispose();
}
// a straight tube between two points
function VH_tube(B, hex, r, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    l = Math.hypot(dx, dy, dz);
  const g = new THREE.CylinderGeometry(r, r, l, 6);
  g.applyMatrix4(
    VH_m4.makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(dx / l, dy / l, dz / l)),
    ),
  );
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  VH_add(B, g, hex);
  g.dispose();
}
function VH_tor(B, hex, R, t, x, y, z, rx, ry) {
  const g = VH_place(new THREE.TorusGeometry(R, t, 5, 14), x, y, z, rx, ry, 0);
  VH_add(B, g, hex);
  g.dispose();
}
// a glow quad: facing 'f' (+z), 'b' (-z), 'u' (up) or 's' (sideways, +x); c = brightness or colour
function VH_quad(B, c, w, h, x, y, z, face) {
  const g = new THREE.PlaneGeometry(w, h);
  if (face === 'b') g.rotateY(Math.PI);
  else if (face === 'u') g.rotateX(-Math.PI / 2);
  else if (face === 's') g.rotateY(Math.PI / 2);
  g.translate(x, y, z);
  VH_add(B, g, typeof c === 'number' && c <= 1 ? { r: c, g: c, b: c } : c, VH_UV.full);
  g.dispose();
}
function VH_mesh(parent, geo, m, shadow) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = !!shadow;
  parent.add(o);
  return o;
}

/* ---- polygon helpers for the side profile (u along the car, v up) ---- */
function VH_area(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]);
  return a / 2;
}
// move each edge (i -> i+1) outwards by ds[i] (negative pulls it in) and rebuild the corners
function VH_offsetPoly(pts, ds) {
  const n = pts.length,
    sg = VH_area(pts) > 0 ? 1 : -1,
    lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    let dx = b[0] - a[0],
      dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const nx = dy * sg,
      ny = -dx * sg;
    lines.push([a[0] + nx * ds[i], a[1] + ny * ds[i], dx, dy]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = lines[(i + n - 1) % n],
      B = lines[i];
    const den = A[2] * B[3] - A[3] * B[2];
    if (Math.abs(den) < 1e-6) {
      out.push([B[0], B[1]]);
      continue;
    }
    const t = ((B[0] - A[0]) * B[3] - (B[1] - A[1]) * B[2]) / den;
    out.push([A[0] + A[2] * t, A[1] + A[3] * t]);
  }
  return out;
}
function VH_clip(pts, c, keepLess) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const ia = keepLess ? a[0] <= c : a[0] >= c,
      ib = keepLess ? b[0] <= c : b[0] >= c;
    if (ia) out.push(a);
    if (ia !== ib) out.push([c, a[1] + ((b[1] - a[1]) * (c - a[0])) / (b[0] - a[0])]);
  }
  return out;
}
function VH_inPoly(p, u, v) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const yi = p[i][1],
      yj = p[j][1];
    if (yi > v !== yj > v && u < ((p[j][0] - p[i][0]) * (v - yi)) / (yj - yi) + p[i][0]) c = !c;
  }
  return c;
}
const VH_spanU = (p) => Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0]));
// height of the top of a profile at u (metres)
function VH_topAt(P, L, H, u) {
  let best = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i][0] * L,
      b = P[i + 1][0] * L;
    if ((u - a) * (u - b) > 0 || a === b) continue;
    best = Math.max(best, (P[i][1] + ((P[i + 1][1] - P[i][1]) * (u - a)) / (b - a)) * H);
  }
  return best;
}
// smooth normals across shallow edges, keep creases sharp (works on non-indexed geometry)
function VH_smooth(g, crease) {
  const p = g.attributes.position.array,
    nt = p.length / 9,
    fn = new Float32Array(nt * 3),
    map = new Map(),
    cc = Math.cos(crease || 0.7);
  const key = (i) =>
    Math.round(p[i] * 500) + ',' + Math.round(p[i + 1] * 500) + ',' + Math.round(p[i + 2] * 500);
  for (let t = 0; t < nt; t++) {
    const o = t * 9;
    const ax = p[o + 3] - p[o],
      ay = p[o + 4] - p[o + 1],
      az = p[o + 5] - p[o + 2],
      bx = p[o + 6] - p[o],
      by = p[o + 7] - p[o + 1],
      bz = p[o + 8] - p[o + 2];
    let x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    const l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x / l;
    fn[t * 3 + 1] = y / l;
    fn[t * 3 + 2] = z / l;
    for (let k = 0; k < 3; k++) {
      const kk = key(o + k * 3);
      let a = map.get(kk);
      if (!a) map.set(kk, (a = []));
      a.push(t);
    }
  }
  const nor = new Float32Array(p.length);
  for (let t = 0; t < nt; t++)
    for (let k = 0; k < 3; k++) {
      const list = map.get(key(t * 9 + k * 3));
      let x = 0,
        y = 0,
        z = 0;
      for (const s of list) {
        const d = fn[t * 3] * fn[s * 3] + fn[t * 3 + 1] * fn[s * 3 + 1] + fn[t * 3 + 2] * fn[s * 3 + 2];
        if (d < cc) continue;
        x += fn[s * 3];
        y += fn[s * 3 + 1];
        z += fn[s * 3 + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      nor[t * 9 + k * 3] = x / l;
      nor[t * 9 + k * 3 + 1] = y / l;
      nor[t * 9 + k * 3 + 2] = z / l;
    }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}
// narrow the glasshouse (tumblehome), round the nose and tail in plan, tuck the sills in
function VH_taper(g, L, sill, belt, roof, tumble) {
  const p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1],
      z = p[i + 2];
    const t = clamp((y - belt) / Math.max(0.1, roof - belt), 0, 1);
    const e = clamp((Math.abs(z) - L * 0.36) / (L * 0.14), 0, 1);
    const tb = clamp((sill + 0.12 - y) / 0.12, 0, 1);
    p[i] *= (1 - tumble * t * (0.6 + 0.4 * t)) * (1 - 0.08 * e * e) * (1 - 0.035 * tb);
  }
}
// an extruded side shape, laid along +z and centred across x
function VH_extrude(shape, W, bev, curves) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: W - bev * 2,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: curves || 6,
  });
  return g;
}
function VH_layAlong(g, W, bev) {
  g.rotateY(-Math.PI / 2);
  g.translate(W / 2 - bev, 0, 0);
  return g;
}
// split the extruded body: walls of the window holes become the cabin lining (material 1)
function VH_splitCabin(g, holes) {
  const pos = g.attributes.position.array,
    uv = g.attributes.uv.array,
    side = g.groups.find((x) => x.materialIndex === 1);
  const A = [],
    B = [],
    Au = [],
    Bu = [];
  for (let t = 0; t < pos.length / 9; t++) {
    let inside = false;
    if (side && t * 3 >= side.start && t * 3 < side.start + side.count) {
      const cx = (pos[t * 9] + pos[t * 9 + 3] + pos[t * 9 + 6]) / 3,
        cy = (pos[t * 9 + 1] + pos[t * 9 + 4] + pos[t * 9 + 7]) / 3;
      for (const h of holes) if (VH_inPoly(h, cx, cy)) inside = true;
    }
    const P = inside ? B : A,
      U = inside ? Bu : Au;
    for (let k = 0; k < 9; k++) P.push(pos[t * 9 + k]);
    for (let k = 0; k < 6; k++) U.push(uv[t * 6 + k]);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(A.concat(B), 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(Au.concat(Bu), 2));
  out.addGroup(0, A.length / 3, 0);
  out.addGroup(A.length / 3, B.length / 3, 1);
  g.dispose();
  return out;
}

// rebuild a non-indexed geometry triangle by triangle: fn(centre, normal, material) gives each triangle's
// new material index, or -1 to drop it. Groups come out in material order
const VH_rt = [new V3(), new V3(), new V3(), new V3()];
function VH_retri(g, fn) {
  const at = g.attributes,
    names = Object.keys(at),
    p = at.position.array,
    nt = at.position.count / 3,
    mat = new Int8Array(nt),
    dest = new Int8Array(nt),
    [c, n, e1, e2] = VH_rt;
  for (const gr of g.groups)
    for (let t = gr.start / 3; t < (gr.start + gr.count) / 3; t++) mat[t] = gr.materialIndex;
  for (let t = 0; t < nt; t++) {
    const o = t * 9;
    c.set(
      (p[o] + p[o + 3] + p[o + 6]) / 3,
      (p[o + 1] + p[o + 4] + p[o + 7]) / 3,
      (p[o + 2] + p[o + 5] + p[o + 8]) / 3,
    );
    e1.set(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]);
    e2.set(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]);
    n.crossVectors(e1, e2).normalize();
    dest[t] = fn(c, n, mat[t]);
  }
  const out = new THREE.BufferGeometry(),
    arrs = names.map(() => []);
  let start = 0;
  for (const m of [...new Set(dest)].filter((m) => m >= 0).sort((a, b) => a - b)) {
    let cnt = 0;
    for (let t = 0; t < nt; t++) {
      if (dest[t] !== m) continue;
      names.forEach((nm, i) => {
        const s = at[nm].itemSize,
          a = at[nm].array;
        for (let k = t * 3 * s; k < (t + 1) * 3 * s; k++) arrs[i].push(a[k]);
      });
      cnt += 3;
    }
    out.addGroup(start, cnt, m);
    start += cnt;
  }
  names.forEach((nm, i) => out.setAttribute(nm, new THREE.Float32BufferAttribute(arrs[i], at[nm].itemSize)));
  g.dispose();
  return out;
}

/* ---- wheels: tyre with tread, a rim face from the atlas on both sides ---- */
function VH_wheelGeo(r, w, wire) {
  const key = 'wh' + r + '|' + w + (wire ? 'w' : '');
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const g = new THREE.CylinderGeometry(r, r, w, wire ? 16 : 20, 1).toNonIndexed();
  const B = VH_geo(),
    p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv;
  const torso = g.groups[0];
  for (let i = 0; i < p.count; i++) {
    // axis along x: (x, y, z) -> (-y, x, z)
    B.pos.push(-p.getY(i), p.getX(i), p.getZ(i));
    B.nor.push(-n.getY(i), n.getX(i), n.getZ(i));
    const R = i < torso.start + torso.count ? VH_UV.tread : wire ? VH_UV.spoke : VH_UV.wheel;
    B.uv.push(R[0] + u.getX(i) * (R[2] - R[0]), R[1] + u.getY(i) * (R[3] - R[1]));
    B.col.push(1, 1, 1);
  }
  g.dispose();
  // brake disc behind the spokes
  if (!wire) VH_cyl(B, 0x777b80, r * 0.5, r * 0.5, w * 0.6, 0, 0, 0, 0, 0, Math.PI / 2, 12);
  return (GEO_CACHE[key] = VH_build(B));
}

/* ---- cars ---- */
const VH_TWO_WINDOWS = { sedan: 1, hatch: 1, suv: 1 };
/* The glasshouse of a hatchback or an SUV ends inside the body at the back, so their tails were solid paint up
   to the roof. A real one (a 1980s Golf, say) has a big screen filling the top of the tailgate, a thick pillar
   either side of it and the lamps at the corners below. This lays that screen on the tail's slope, just proud
   of the paint, before the glass is tapered with the body; returns its frame for the wiper. */
const VH_REAR_SCREEN = { hatch: 1, suv: 1 };
function VH_rearScreen(g, P, L, W, H, belt, bev) {
  let j = 0;
  while (j < P.length - 2 && P[j + 1][1] * H < belt + 0.2) j++;
  const a = P[j],
    b = P[j + 1];
  const du = (b[0] - a[0]) * L,
    dv = (b[1] - a[1]) * H,
    len = Math.hypot(du, dv);
  const nz = -dv / len,
    ny = du / len,
    off = bev + 0.006;
  const at = (x, v) => {
    const u = (a[0] + ((b[0] - a[0]) * (v / H - a[1])) / (b[1] - a[1])) * L;
    return [x, v + ny * off, u + nz * off];
  };
  const vb = Math.max(belt, a[1] * H) + 0.03,
    vt = b[1] * H - 0.05,
    hw = W / 2 - bev - 0.1,
    c = 0.06;
  const ring = [
    at(-hw + c, vb),
    at(hw - c, vb),
    at(hw, vb + c),
    at(hw, vt - c),
    at(hw - c, vt),
    at(-hw + c, vt),
    at(-hw, vt - c),
    at(-hw, vb + c),
  ];
  const C = at(0, (vb + vt) / 2);
  const pos = Array.from(g.attributes.position.array),
    uv = Array.from(g.attributes.uv.array),
    n0 = pos.length / 3;
  for (let i = 0; i < ring.length; i++) {
    let p = ring[i],
      q = ring[(i + 1) % ring.length];
    // wound to face out of the tail
    const cx = (p[1] - C[1]) * (q[2] - C[2]) - (p[2] - C[2]) * (q[1] - C[1]),
      cy = (p[2] - C[2]) * (q[0] - C[0]) - (p[0] - C[0]) * (q[2] - C[2]),
      cz = (p[0] - C[0]) * (q[1] - C[1]) - (p[1] - C[1]) * (q[0] - C[0]);
    if (cy * ny + cz * nz < 0) [p, q] = [q, p];
    pos.push(...C, ...p, ...q);
    uv.push(0, 0, 0, 0, 0, 0);
  }
  const added = pos.length / 3 - n0;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const grp = g.groups.find((x) => x.materialIndex === 1);
  if (grp && grp.start + grp.count === n0) grp.count += added;
  else g.addGroup(n0, added, 1);
  return { pivot: at(0, vb + 0.04), up: [0, dv / len, du / len], n: [0, ny, nz], tilt: Math.atan2(ny, -nz) };
}
// a car's trim with its four wheels merged in at rest, where they hang (buildCar): what a far car draws instead of
// five meshes. One per model, kept with its geometry
function VH_trimWheels(G, W, L, r) {
  if (G.trimW) return G.trimW;
  const wg = VH_wheelGeo(r, 0.24),
    at = [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ].map(([sx, sz]) => [sx * (W / 2 - 0.15), r, sz * L * 0.32]),
    out = new THREE.BufferGeometry();
  for (const name of Object.keys(G.trim.attributes)) {
    const a = G.trim.attributes[name].array,
      w = wg.attributes[name].array,
      arr = new Float32Array(a.length + w.length * 4);
    arr.set(a, 0);
    at.forEach((o, k) => {
      const base = a.length + k * w.length;
      arr.set(w, base);
      if (name === 'position')
        for (let i = base; i < base + w.length; i += 3) {
          arr[i] += o[0];
          arr[i + 1] += o[1];
          arr[i + 2] += o[2];
        }
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, G.trim.attributes[name].itemSize));
  }
  out.computeBoundingSphere();
  return (G.trimW = out);
}
/* ---- the traffic driver: one merged mesh sat in the driver's seat ----
   Seated proportions of a real adult: shoulders about 0.5 m above the seat, the top of the head
   about 0.85 m, the back against the seat leaning back with it; the arms bend at the elbow and the
   hands hold the wheel at ten to two. Skin, hair and clothes vary between looks */
const VH_WHEEL_TILT = 0.35; // the top of the wheel leans forward, away from the driver
const VH_DRIVERS = [
  { skin: 0xe2b896, hair: 0x2b1d14, shirt: 0x2d3f66, hairdo: 'short' },
  { skin: 0x8a5a3c, hair: 0x15110e, shirt: 0xe6e4df, hairdo: 'crop', sleeves: true },
  { skin: 0xc99168, hair: 0x5e3f24, shirt: 0x8c2f33, hairdo: 'long' },
  { skin: 0x5b3b27, hair: 0x0f0d0c, shirt: 0x3f5f44, hairdo: 'crop' },
  { skin: 0xf0cdb0, hair: 0xc4a066, shirt: 0x6a7480, hairdo: 'long', sleeves: true },
  { skin: 0xd8a886, hair: 0x8e8c8a, shirt: 0x27282d, hairdo: 'short', sleeves: true },
];
const VH_DRIVERS_POLICE = [
  { skin: 0xdcae8c, hair: 0x2b1d14, shirt: 0x1f2b46, hairdo: 'crop', cap: true },
  { skin: 0x7a4e33, hair: 0x15110e, shirt: 0x1f2b46, hairdo: 'crop', cap: true },
];
function VH_driverGeo(k, seat, hip, wy, wz) {
  const B = VH_geo(),
    x = seat.x,
    z = seat.z,
    SK = k.skin,
    SH = k.shirt;
  // body: chest leaning back with the seat, the trapezius sloping from the shoulders up to a short neck
  VH_ell(B, SH, 0.18, 0.27, 0.11, x, hip + 0.3, z - 0.16, -0.15, 0, 0, 10);
  VH_ell(B, SH, 0.19, 0.085, 0.105, x, hip + 0.525, z - 0.19, 0, 0, 0, 10);
  for (const s of [1, -1])
    VH_ell(B, SH, 0.08, 0.075, 0.085, x + s * 0.165, hip + 0.505, z - 0.19, 0, 0, 0, 7);
  VH_cyl(B, SK, 0.046, 0.052, 0.12, x, hip + 0.62, z - 0.178, -0.1, 0, 0, 8);
  // head (hy: its centre) with nose, ears, eyes and brows on the face's curve, and a mouth
  const hy = hip + 0.735,
    f = z - 0.15;
  VH_ell(B, SK, 0.077, 0.105, 0.095, x, hy, f, 0, 0, 0, 10);
  VH_ell(B, SK, 0.015, 0.025, 0.022, x, hy - 0.015, f + 0.092, 0.2, 0, 0, 5);
  for (const s of [1, -1]) {
    VH_ell(B, SK, 0.012, 0.028, 0.02, x + s * 0.076, hy - 0.005, f - 0.01, 0, 0, 0, 5);
    VH_ell(B, 0x231c18, 0.011, 0.008, 0.005, x + s * 0.03, hy + 0.018, f + 0.084, 0, 0, 0, 5);
    VH_box(B, k.hair, 0.03, 0.007, 0.01, x + s * 0.031, hy + 0.036, f + 0.079, 0, 0, -s * 0.12);
  }
  VH_box(B, new THREE.Color(SK).multiplyScalar(0.62).getHex(), 0.03, 0.006, 0.008, x, hy - 0.05, f + 0.08);
  // hair (and the police cap)
  if (k.hairdo === 'crop') VH_ell(B, k.hair, 0.08, 0.062, 0.098, x, hy + 0.05, f - 0.012, -0.15, 0, 0, 9);
  else VH_ell(B, k.hair, 0.083, 0.072, 0.1, x, hy + 0.048, f - 0.015, -0.1, 0, 0, 9);
  if (k.hairdo === 'long') VH_ell(B, k.hair, 0.086, 0.14, 0.055, x, hy - 0.06, f - 0.065, 0.1, 0, 0, 8);
  if (k.cap) {
    VH_cyl(B, 0x1a2236, 0.088, 0.083, 0.07, x, hy + 0.095, f - 0.005, -0.08, 0, 0, 10);
    VH_box(B, 0x0c0d10, 0.13, 0.012, 0.075, x, hy + 0.06, f + 0.09, 0.28, 0, 0);
    VH_box(B, 0xc9a54a, 0.03, 0.03, 0.006, x, hy + 0.1, f + 0.08, -0.08, 0, 0);
  }
  // arms: two-bone reach from the shoulder to the rim at ten to two, the elbow dropping down and out
  const c = Math.cos(VH_WHEEL_TILT),
    sn = Math.sin(VH_WHEEL_TILT);
  for (const s of [1, -1]) {
    const S = [x + s * 0.175, hip + 0.495, z - 0.19];
    const H = [x + s * 0.139, wy + 0.08 * c + 0.02 * sn, wz + 0.08 * sn - 0.02 * c];
    const a = 0.3,
      b = 0.31,
      dx = H[0] - S[0],
      dy = H[1] - S[1],
      dz = H[2] - S[2],
      dl = Math.hypot(dx, dy, dz),
      u = [dx / dl, dy / dl, dz / dl];
    let E;
    if (dl >= a + b - 0.005) E = S.map((v, i) => v + u[i] * dl * (a / (a + b)));
    else {
      const along = (a * a - b * b + dl * dl) / (2 * dl),
        up = Math.sqrt(Math.max(0, a * a - along * along));
      // bend: down and out, square to the shoulder-hand line
      let n = [s * 0.45, -1, 0];
      const dot = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
      n = n.map((v, i) => v - dot * u[i]);
      const nl = Math.hypot(...n);
      E = S.map((v, i) => v + u[i] * along + (n[i] / nl) * up);
    }
    VH_tube(B, SH, 0.043, S, E);
    VH_ell(B, k.sleeves ? SH : SK, 0.037, 0.037, 0.037, E[0], E[1], E[2], 0, 0, 0, 6);
    VH_tube(B, k.sleeves ? SH : SK, 0.034, E, H);
    VH_ell(B, SK, 0.03, 0.044, 0.026, H[0], H[1], H[2], VH_WHEEL_TILT, 0, 0, 6);
  }
  return VH_build(B);
}
function VH_carGeo(d) {
  const key =
    'car' +
    d.body +
    d.len +
    '|' +
    d.wid +
    '|' +
    d.hgt +
    '|' +
    d.wr +
    (d.police ? 'p' : '') +
    (d.medic ? 'm' : '');
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const L = d.len,
    W = d.wid,
    H = d.hgt,
    r = d.wr,
    P = PROFILES[d.body],
    bev = 0.05;
  const sill = P[0][1] * H;
  const gp = GLASS_PROFILES[d.body].map((p) => [p[0] * L, p[1] * H]);
  const belt = Math.min(gp[0][1], gp[3][1]);
  const roof = Math.max(...P.map((p) => p[1])) * H;
  const tumble = d.body === 'van' ? 0.05 : d.body === 'suv' || d.body === 'pickup' ? 0.1 : 0.15;
  // the van and the pickup have a short cab: their driver sits in it, behind the windscreen, not back in the
  // load bay (van) or half inside the cab's back wall (pickup)
  const cab = d.body === 'van' || d.body === 'pickup';
  const seat = { x: W * 0.22, y: H * 0.93 - 1.33, z: cab ? gp[3][0] - 1.2 : -L * 0.05 };
  // side windows: the glass outline pulled in to leave pillars; four doors get a B-pillar
  const win = VH_offsetPoly(gp, [-0.05, -0.02, -0.06, 0.035]);
  const zB = seat.z - 0.3;
  let holes = [win];
  if (VH_TWO_WINDOWS[d.body]) {
    const a = VH_clip(win, zB + 0.012, false),
      b = VH_clip(win, zB - 0.012, true);
    if (a.length > 2 && b.length > 2 && VH_spanU(a) > 0.35 && VH_spanU(b) > 0.3) holes = [a, b];
  }
  // body: the profile, wheel arches cut into the sill, window holes through the glasshouse
  const s = new THREE.Shape();
  P.forEach((p, i) => (i ? s.lineTo(p[0] * L, p[1] * H) : s.moveTo(p[0] * L, p[1] * H)));
  const wz = L * 0.32,
    arch = [];
  for (const cz of [wz, -wz]) {
    const top = Math.min(VH_topAt(P, L, H, cz - r), VH_topAt(P, L, H, cz), VH_topAt(P, L, H, cz + r));
    const R = Math.max(r + bev + 0.025, Math.min(r * 1.1 + 0.1, top - r - 0.06));
    const a0 = Math.asin(clamp((sill - r) / R, -0.95, 0.95));
    s.lineTo(cz + R * Math.cos(a0), sill);
    s.absarc(cz, r, R, a0, Math.PI - a0, false);
    arch.push(R);
  }
  s.lineTo(P[0][0] * L, sill);
  for (const h of holes) {
    const pts = VH_area(h) > 0 ? h : h.slice().reverse();
    s.holes.push(new THREE.Path(pts.map((q) => new THREE.Vector2(q[0], q[1]))));
  }
  let body = VH_layAlong(VH_splitCabin(VH_extrude(s, W, bev, 8), holes), W, bev);
  VH_taper(body, L, sill, belt, roof, tumble);
  VH_smooth(body, 0.75);
  /* the windscreen is an opening, like a real one: the painted panel under the screen glass and the cabin
     lining behind it go, between the A-pillars (the cockpit view used to look at a dark wall, and nobody
     could see the driver from in front). The rear screen stays solid dark glass */
  const pillarIn = (c) => {
    const t = clamp((c.y - belt) / Math.max(0.1, roof - belt), 0, 1),
      e = clamp((Math.abs(c.z) - L * 0.36) / (L * 0.14), 0, 1);
    return Math.abs(c.x) < (W / 2) * (1 - tumble * t * (0.6 + 0.4 * t)) * (1 - 0.08 * e * e) - 0.1;
  };
  // the screen's band of the side profile: the glass outline pulled in at the rear screen, roof and sill,
  // pushed out at the windscreen so it takes in the paint over it (raked ones like the supercar's too)
  const scr = VH_offsetPoly(gp, [-0.1, -0.06, 0.14, -0.03]);
  body = VH_retri(body, (c, n, m) => {
    if (c.y < belt || !pillarIn(c)) return m;
    if (m === 0 && n.z > 0.1 && VH_inPoly(scr, c.z, c.y)) return -1;
    if (m === 1 && n.z < -0.15 && c.z > seat.z + 0.2) return -1;
    return m;
  });
  // glass: the glasshouse pushed out a little at the screens, sides just outside the body
  const go = VH_offsetPoly(gp, [0.075, 0, 0.075, 0]);
  const GW = W + 0.03;
  let glass = VH_layAlong(
    VH_extrude(new THREE.Shape(go.map((q) => new THREE.Vector2(q[0], q[1]))), GW, bev, 2),
    GW,
    bev,
  );
  const rs = VH_REAR_SCREEN[d.body] ? VH_rearScreen(glass, P, L, W, H, belt, bev) : null;
  VH_taper(glass, L, sill, belt, roof, tumble);
  VH_smooth(glass, 0.75);
  // the windscreen glass joins the side windows' tinted, see-through group (no extra draw)
  glass = VH_retri(glass, (c, n, m) => (m === 1 && n.z > 0.15 && c.z > 0 ? 0 : m));

  /* trim, interior and details, all in one mesh */
  const B = VH_geo();
  const DARK = 0x2a2c30,
    BLACK = 0x151618,
    CHROME = 0xc9ced4,
    SEAT = d.police ? 0x26272a : 0x3b3530;
  const noseTop = Math.max(...P.filter((p) => p[0] >= 0.49).map((p) => p[1])) * H;
  const rearTop = Math.max(...P.filter((p) => p[0] <= -0.49).map((p) => p[1])) * H;
  const lampY = Math.min(noseTop - 0.09, sill + 0.42),
    tailY = Math.min(rearTop - 0.1, sill + 0.5);
  const zF = L / 2 + bev,
    xE = W / 2;
  // bumpers with a rubbing strip, grille, plates
  VH_box(B, DARK, W * 0.9, 0.11, 0.1, 0, sill + 0.06, zF - 0.01);
  VH_box(B, DARK, W * 0.9, 0.11, 0.1, 0, sill + 0.06, -zF + 0.01);
  VH_box(
    B,
    0xffffff,
    W * 0.36,
    Math.max(0.03, Math.min(0.14, lampY - sill - 0.1)),
    0.04,
    0,
    (lampY + sill + 0.18) / 2,
    zF - 0.005,
    0,
    0,
    0,
    VH_UV.grille,
    4,
  );
  VH_box(B, 0xffffff, 0.5, 0.11, 0.02, 0, sill + 0.07, zF + 0.05, 0, 0, 0, VH_UV.plate, 4);
  VH_box(
    B,
    0xffffff,
    0.5,
    0.11,
    0.02,
    0,
    Math.max(sill + 0.2, tailY - 0.2),
    -zF - 0.005,
    0,
    0,
    0,
    VH_UV.plate,
    5,
  );
  // exhaust
  VH_cyl(B, CHROME, 0.04, 0.04, 0.22, -W * 0.28, sill + 0.02, -zF + 0.02, Math.PI / 2, 0, 0);
  // the rear wiper parked across the bottom of the tailgate screen, on its round pivot
  if (rs) {
    const A = 0.3,
      wl = Math.min(0.5, W * 0.3),
      o = 0.012;
    const at = (k, lift) => [
      rs.pivot[0] + Math.cos(A) * k + rs.n[0] * lift,
      rs.pivot[1] + rs.up[1] * Math.sin(A) * k + rs.n[1] * lift,
      rs.pivot[2] + rs.up[2] * Math.sin(A) * k + rs.n[2] * lift,
    ];
    const m = at(wl / 2, o),
      pv = at(0, o);
    VH_box(B, BLACK, wl, 0.016, 0.012, m[0], m[1], m[2], rs.tilt, 0, A);
    VH_cyl(B, BLACK, 0.022, 0.022, 0.02, pv[0], pv[1], pv[2], rs.tilt - Math.PI / 2, 0, 0, 10);
  }
  // wheel wells: dark liners inside the arches
  arch.forEach((R, i) => VH_box(B, 0x0d0d0e, W - 0.62, R * 1.15, R * 1.85, 0, r + R * 0.35, i ? -wz : wz));
  // underbody shadow between the arches
  VH_box(B, 0x141416, W * 0.84, 0.03, 2 * wz - arch[0] - arch[1] - 0.1, 0, sill - bev + 0.005, 0);
  // door shut lines and handles on both sides
  const doors = [];
  for (const h of holes) {
    const us = h.map((q) => q[0]);
    doors.push([Math.min(...us) - 0.04, Math.max(...us) + 0.12]);
  }
  if (holes.length === 2) {
    doors[0][0] = zB;
    doors[1][1] = zB;
  }
  for (const sx of [-1, 1]) {
    const xs = sx * (xE + 0.003);
    for (const [z0, z1] of doors) {
      for (const z of [z0, z1])
        VH_box(B, BLACK, 0.008, belt - sill - 0.16, 0.012, xs, (belt + sill + 0.14) / 2, z);
      VH_box(B, 0x2b2e32, 0.03, 0.035, 0.15, sx * (xE + 0.01), belt - 0.1, z0 + 0.16); // satin black, as most are
    }
    // mirrors on little arms ahead of the side windows
    const zm = Math.max(...holes[0].map((q) => q[0])) - 0.08;
    VH_box(B, DARK, 0.1, 0.03, 0.06, sx * (xE * (1 - tumble * 0.05) + 0.02), belt + 0.04, zm);
    VH_box(
      B,
      DARK,
      0.09,
      0.11,
      0.17,
      sx * (xE * (1 - tumble * 0.05) + 0.1),
      belt + 0.07,
      zm,
      0,
      sx * 0.15,
      0,
    );
    VH_box(
      B,
      0x8aa0b0,
      0.005,
      0.08,
      0.13,
      sx * (xE * (1 - tumble * 0.05) + 0.1),
      belt + 0.07,
      zm - 0.09,
      0,
      Math.PI / 2,
      0,
    );
  }
  // interior: dashboard, steering wheel, seats seen through the side glass. Seats and wheel go by the
  // seat height, not the window line: a low supercar sits its people low, or the headrests come up
  // through the roof. The wheel is a reach from the shoulders, its top leaning away from the driver
  // and the column running forward and down into the dash, like a real one
  const fb = Math.max(...holes[0].filter((q) => q[1] < belt + 0.2).map((q) => q[0]), seat.z + 0.6);
  const hip = seat.y + 0.39,
    swY = Math.min(belt + 0.1, hip + 0.62),
    swZ = Math.min(fb - 0.42, seat.z + 0.3);
  VH_box(B, 0x1d1e21, W * 0.82, 0.16, 0.5, 0, belt - 0.02, fb - 0.12);
  VH_tor(B, 0x111214, 0.16, 0.022, seat.x, swY, swZ, VH_WHEEL_TILT, 0);
  VH_ell(B, 0x18191c, 0.05, 0.05, 0.03, seat.x, swY, swZ, VH_WHEEL_TILT, 0, 0, 8);
  VH_tube(B, 0x111214, 0.024, [seat.x, swY, swZ], [seat.x, belt - 0.05, fb - 0.33]);
  for (const sx of [-1, 1]) {
    VH_box(B, SEAT, 0.46, 0.62, 0.12, sx * seat.x, hip + 0.29, seat.z - 0.3, -0.18, 0, 0);
    VH_box(B, SEAT, 0.25, 0.17, 0.1, sx * seat.x, hip + 0.7, seat.z - 0.38, -0.1, 0, 0);
  }
  const rearMost = Math.min(...holes[holes.length - 1].map((q) => q[0]));
  if (seat.z - 1.15 > rearMost + 0.05 && d.body !== 'pickup' && d.body !== 'van')
    VH_box(B, SEAT, W * 0.74, 0.58, 0.14, 0, hip + 0.27, seat.z - 1.1, -0.15, 0, 0);
  if (d.body === 'van') VH_box(B, 0x1b1c1f, W * 0.9, H * 0.8, 0.04, 0, H * 0.55, seat.z - 0.5);
  // body-specific bits
  if (d.body === 'pickup') {
    VH_box(B, 0x1c1d20, W * 0.84, 0.02, L * 0.4, 0, 0.62 * H + 0.04, -L * 0.28);
    for (const sx of [-1, 1])
      VH_box(B, DARK, 0.05, 0.05, L * 0.42, sx * W * 0.44, 0.62 * H + 0.07, -L * 0.28);
  }
  if (d.body === 'suv')
    for (const sx of [-1, 1])
      VH_box(B, DARK, 0.05, 0.05, L * 0.52, sx * W * 0.37, roof + bev + 0.04, -L * 0.14);
  if (d.body === 'muscle') {
    VH_box(B, BLACK, W * 0.86, 0.05, 0.14, 0, 0.6 * H + 0.06, -L / 2 + 0.12);
    VH_box(B, BLACK, 0.5, 0.08, 0.7, 0, VH_topAt(P, L, H, L * 0.3) + 0.04, L * 0.3, -0.05, 0, 0);
  }
  if (d.body === 'super') {
    VH_box(B, BLACK, W * 0.9, 0.03, 0.3, 0, 0.67 * H + 0.26, -L / 2 + 0.3);
    for (const sx of [-1, 1]) {
      VH_box(B, BLACK, 0.04, 0.24, 0.12, sx * W * 0.32, 0.67 * H + 0.13, -L / 2 + 0.32);
      VH_box(B, BLACK, 0.02, 0.22, 0.5, sx * (xE + 0.005), sill + 0.25, -L * 0.17);
    }
  }
  if (d.body === 'van') {
    VH_box(B, BLACK, 0.012, H * 0.7, 0.01, 0, sill + H * 0.38, -zF - 0.003);
    for (const sx of [-1, 1]) {
      VH_box(B, 0x1b2430, W * 0.3, 0.32, 0.01, sx * W * 0.2, H * 0.78, -zF - 0.004);
      VH_box(B, BLACK, 0.008, H * 0.62, 0.012, sx * (xE + 0.003), sill + H * 0.34, -L * 0.02);
    }
  }
  /* a police cruiser, after a Crown Victoria Police Interceptor: thin navy and red pinstripes down the sides
     (in place of a plain black band), a steel push bar on the nose and a spotlight on the driver's windscreen
     pillar; the lettering and badge go in a decal mesh of their own */
  let decal = null;
  if (d.police) {
    const NAVY = 0x1d2f6f,
      ys = sill + 0.13;
    for (const sx of [-1, 1]) {
      VH_box(B, NAVY, 0.006, 0.035, L * 0.84, sx * (xE + 0.004), ys, 0);
      VH_box(B, 0xb3202a, 0.006, 0.014, L * 0.84, sx * (xE + 0.004), ys - 0.032, 0);
    }
    const zP = zF + 0.13,
      yT = lampY + 0.03;
    for (const sx of [-1, 1]) {
      VH_box(B, BLACK, 0.06, yT - sill + 0.1, 0.06, sx * 0.3, (yT + sill - 0.1) / 2, zP);
      VH_box(B, BLACK, 0.05, 0.05, 0.16, sx * 0.3, sill + 0.05, zP - 0.09);
      VH_box(B, 0x2a2b2e, 0.065, 0.16, 0.03, sx * 0.3, yT - 0.12, zP + 0.04);
    }
    VH_box(B, BLACK, 0.68, 0.05, 0.05, 0, yT, zP);
    VH_box(B, BLACK, 0.68, 0.05, 0.05, 0, sill + 0.12, zP);
    const zm = Math.max(...holes[0].map((q) => q[0])) - 0.02,
      xs = xE * (1 - tumble * 0.2) + 0.05;
    VH_box(B, DARK, 0.06, 0.03, 0.03, xs - 0.03, belt + 0.2, zm);
    VH_cyl(B, CHROME, 0.055, 0.065, 0.13, xs + 0.03, belt + 0.2, zm + 0.02, Math.PI / 2, 0, 0, 10);
    VH_cyl(B, 0xe8ecef, 0.056, 0.056, 0.006, xs + 0.03, belt + 0.2, zm + 0.087, Math.PI / 2, 0, 0, 10);
    const DC = VH_geo(),
      yd = (sill + belt) / 2 + 0.03;
    for (const sx of [-1, 1]) {
      const f = sx > 0 ? 0 : 1;
      VH_box(DC, 0xffffff, 0.004, 0.28, 1.18, sx * (xE + 0.006), yd, zB - 0.12, 0, 0, 0, VH_UV.police, f);
      VH_box(DC, 0xffffff, 0.004, 0.2, 0.2, sx * (xE + 0.006), yd, zB + 0.75, 0, 0, 0, VH_UV.badge, f);
    }
    decal = VH_build(DC);
  }
  /* an ambulance, after a modular box ambulance: white, a red band at the waist all round and a thin one under
     the roof, AMBULANCE down each side of the box with the star of life ahead of it, and the star on the rear
     doors. Above the waist the box sides lean in a little (see VH_taper), so the decals there lean with them */
  if (d.medic) {
    const RED = 0xc4161c,
      DC = VH_geo(),
      tt = (y) => clamp((y - belt) / Math.max(0.1, roof - belt), 0, 1),
      xAt = (y) => xE * (1 - tumble * tt(y) * (0.6 + 0.4 * tt(y)));
    const lean = (B2, uv, f, sx, y, h, w, z) => {
      const xa = xAt(y - h / 2),
        xb = xAt(y + h / 2);
      VH_box(
        B2,
        0xffffff,
        0.004,
        h,
        w,
        sx * ((xa + xb) / 2 + 0.007),
        y,
        z,
        0,
        0,
        sx * Math.atan2(xa - xb, h),
        uv,
        f,
      );
    };
    const yb = belt - 0.36,
      yl = belt + (roof - belt) * 0.3,
      yr = roof - 0.2;
    for (const sx of [-1, 1]) {
      VH_box(B, RED, 0.008, 0.22, L * 0.82, sx * (xE + 0.004), yb, 0);
      const xr = xAt(yr) + 0.004;
      VH_box(B, RED, 0.008, 0.06, L * 0.44, sx * xr, yr, -L * 0.13);
      const f = sx > 0 ? 0 : 1;
      lean(DC, VH_UV.amb, f, sx, yl, 0.38, 1.6, -L * 0.205);
      lean(DC, VH_UV.life, f, sx, yl, 0.5, 0.5, 0);
    }
    VH_box(B, RED, W * 0.86, 0.22, 0.008, 0, yb, -zF - 0.004);
    VH_box(DC, 0xffffff, 0.42, 0.42, 0.004, 0, yb - 0.34, -zF - 0.008, 0, 0, 0, VH_UV.life, 5);
    decal = VH_build(DC);
  }
  // the lamp clusters round the lit parts, after real ones: a dark bezel behind each lamp, the amber indicator
  // and the white reversing lamp inboard of the red tail lamp (they stay dark: nobody is signalling or
  // reversing), the front indicators under the headlamps, and red reflectors on the rear bumper
  for (const sx of [-1, 1]) {
    VH_box(B, 0x141517, W * 0.26, 0.15, 0.05, sx * W * 0.32, tailY, -zF + 0.02);
    VH_box(B, 0xd8861a, W * 0.085, 0.058, 0.07, sx * W * 0.2455, tailY + 0.032, -zF + 0.025);
    VH_box(B, 0xe4e6e8, W * 0.085, 0.058, 0.07, sx * W * 0.2455, tailY - 0.032, -zF + 0.025);
    VH_box(B, 0x1d1f22, W * 0.22, 0.12, 0.05, sx * W * 0.32, lampY, zF - 0.02);
    VH_box(B, 0xe0901c, W * 0.12, 0.035, 0.05, sx * W * 0.34, lampY - 0.085, zF - 0.02);
    VH_box(B, 0x9a1010, W * 0.1, 0.03, 0.01, sx * W * 0.38, sill + 0.06, -zF - 0.045);
  }
  const trim = VH_build(B);

  // lamps (swap materials for night and braking) and their glows
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const sx of [-1, 1]) {
    VH_box(HB, 0xffffff, W * 0.2, 0.1, 0.07, sx * W * 0.32, lampY, zF - 0.025);
    VH_box(TB, 0xffffff, W * 0.149, 0.13, 0.07, sx * W * 0.3655, tailY, -zF + 0.025); // the red part, outboard
    VH_quad(GF, 1, 0.7, 0.5, sx * W * 0.32, lampY, zF + 0.03, 'f');
    VH_quad(GR, 1, 1.1, 0.8, sx * W * 0.32, tailY, -zF - 0.03, 'b');
  }
  VH_quad(GF, 0.22, W * 2.2, 11, 0, 0.06, zF + 5.5, 'u');
  // traffic drivers, seen through the glass: a few looks per model (police wear the uniform)
  const drv = (d.police ? VH_DRIVERS_POLICE : VH_DRIVERS).map((k) => VH_driverGeo(k, seat, hip, swY, swZ));
  return (GEO_CACHE[key] = {
    wheelAt: [seat.x, swY, swZ],
    body,
    glass,
    trim,
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
    drv,
    decal,
    roof: roof + bev,
    seat,
  });
}
function VH_lampSet(v, head, tail, glowF, glowR) {
  v.lamps = { head, tail, glowF, glowR, on: -1, brk: -1 };
  if (glowF) glowF.visible = false;
  if (glowR) glowR.visible = false;
}
/* dirt on a car's paint: road grime thrown up by the wheels, thick on the sills, the wheel arches, the bumpers
   and the bottom of the doors, running up the body in streaks and thinning out to a film of dust higher up,
   with dust settled on the bonnet, roof and boot lid. It is worked out on the paint itself (heights in metres
   off the road, in the car's own frame), the colour going to a grey-brown, the gloss and the clear coat going
   dull under it. One function for every car, so they share one shader; each car's own amount (v.dirt, 0 to
   1) is its own uniform */
/* a car burnt out, as they really look: the paint burnt off to a pale grey-white ash over the hot upper panels
   (the bonnet and roof, where the fire in the cab and engine bay was fiercest), blooming orange-brown with rust,
   and soot black low down and along the sills; the noise is in the car's own space, so it rides with it */
const VH_BURN_GLSL = `
float burnH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float burnN(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(burnH(i), burnH(i + vec3(1, 0, 0)), f.x), mix(burnH(i + vec3(0, 1, 0)), burnH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(burnH(i + vec3(0, 0, 1)), burnH(i + vec3(1, 0, 1)), f.x), mix(burnH(i + vec3(0, 1, 1)), burnH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 burnCol(vec3 p, vec3 base) {
  float n1 = burnN(p * 1.7), n2 = burnN(p * 4.3 + 11.0), n3 = burnN(p * 11.0 + 3.0);
  float up = smoothstep(0.5, 1.2, p.y + (n1 - 0.5) * 0.45);
  vec3 soot = vec3(0.05, 0.045, 0.04), ash = vec3(0.4, 0.37, 0.33), rust = vec3(0.36, 0.19, 0.09);
  vec3 c = mix(soot, ash * (0.75 + 0.35 * n3), up * smoothstep(0.25, 0.65, n1 + n2 * 0.35));
  c = mix(c, rust * (0.7 + 0.5 * n3), smoothstep(0.5, 0.74, n2) * (0.45 + 0.55 * up));
  return c * base;
}`;
function VH_burnOBC(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vBurnP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBurnP = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vBurnP;' + VH_BURN_GLSL)
    .replace(
      '#include <color_fragment>',
      // (the wheels and fittings: bright metal, the rims and chrome, goes to rust; dark rubber and plastic has burnt
      // away to soot)
      this.vertexColors
        ? `#include <color_fragment>
float burnL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(vec3(0.03, 0.028, 0.026), burnCol(vBurnP, vec3(1.0)) * 0.85 + vec3(0.05, 0.02, 0.0), smoothstep(0.18, 0.45, burnL));`
        : '#include <color_fragment>\ndiffuseColor.rgb = burnCol(vBurnP, vec3(1.0));',
    );
}
VMAT.wreck.onBeforeCompile = VMAT.wreckTrim.onBeforeCompile = VH_burnOBC;
VMAT.wreckTrim.customProgramCacheKey = () => 'burnTrim';
VMAT.wreckTrim.map = VH_ATLAS; // (so the tyres' own dark rubber and the rims' bright metal tell apart)
VMAT.wreck.customProgramCacheKey = () => 'burnBody';
function VH_dirtOBC(sh) {
  sh.uniforms.uDirt = this.userData.dirtU;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDirtP;\nvarying vec3 vDirtN;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvDirtP = position;\nvDirtN = objectNormal;',
    );
  sh.fragmentShader = sh.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
uniform float uDirt;
varying vec3 vDirtP;
varying vec3 vDirtN;
float dirtH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dirtN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dirtH(i), dirtH(i + vec2(1.0, 0.0)), f.x), mix(dirtH(i + vec2(0.0, 1.0)), dirtH(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
float dirtM = 0.0;
if (uDirt > 0.001) {
  float h = vDirtP.y;
  float st = dirtN(vec2((vDirtP.z + vDirtP.x) * 4.0, h * 0.8));
  float bl = dirtN(vec2(vDirtP.z * 1.6 + 7.0, vDirtP.x * 1.6 + h * 2.0));
  float edge = 0.52 + 0.32 * st + 0.1 * bl;
  float lo = 1.0 - smoothstep(edge - 0.16, edge + 0.08, h);
  float top = smoothstep(0.55, 0.95, normalize(vDirtN).y);
  dirtM = clamp(uDirt * (0.05 + 0.12 * bl + lo * (0.72 + 0.28 * bl) + top * 0.35 * (0.4 + 0.6 * bl)), 0.0, 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.24, 0.17) * (0.75 + 0.45 * bl), dirtM);
}`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, dirtM);',
    )
    .replace(
      '#include <metalnessmap_fragment>',
      '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - 0.85 * dirtM;',
    )
    .replace(
      '#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - dirtM;\n#endif',
    );
}
function buildCar(v) {
  const d = v.def,
    L = d.len,
    W = d.wid,
    H = d.hgt;
  const G = VH_carGeo(d);
  // real car paint is two layers: a metallic colour coat, and over it a hard glossy clear coat that gives the
  // sharp reflection (sky above the horizon line, street below). Needs the reflection map, so only when the
  // quality setting has one.
  const paint = Q().env
    ? new THREE.MeshPhysicalMaterial({
        color: v.color,
        roughness: 0.4,
        metalness: 0.45,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      })
    : new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.26, metalness: 0.15 });
  v.paint = paint;
  // how dirty: about half the cars on the road are fresh from a wash, the rest have not seen one for a while
  // (and a few are filthy). An owned car's own dirt comes back from the garage (places.js deliverVehicle)
  v.dirt = Math.random() < 0.5 ? Math.random() * 0.12 : Math.random() ** 1.5 * 0.75;
  paint.userData.dirtU = { value: v.dirt };
  paint.onBeforeCompile = VH_dirtOBC;
  v.bodyMesh = VH_mesh(v.vis, G.body, [paint, VH_MAT.cabin], true);
  v.bodyGeo = G.body;
  v.glassMesh = VH_mesh(v.vis, G.glass, [VH_MAT.side, VH_MAT.shield]);
  v.trimMesh = VH_mesh(v.vis, G.trim, VH_MAT.trim, true);
  if (G.decal) VH_mesh(v.vis, G.decal, VH_MAT.decal);
  VH_lampSet(
    v,
    VH_mesh(v.vis, G.head, VH_MAT.headOff),
    VH_mesh(v.vis, G.tail, VH_MAT.tailOff),
    VH_mesh(v.vis, G.glowF, VH_MAT.glowF),
    VH_mesh(v.vis, G.glowR, VH_MAT.glowR),
  );
  v.ghost = VH_mesh(v.vis, G.drv[(Math.random() * G.drv.length) | 0], VH_MAT.trim);
  v.ghost.visible = false;
  if (d.taxi) {
    const sign = part(v.vis, BOX, VMAT.white, 0, G.roof + 0.11, -L * 0.04, 0.7, 0.22, 0.28);
    sign.material = new THREE.MeshStandardMaterial({
      color: 0xfff6c8,
      emissive: 0xffd94a,
      emissiveIntensity: 0.6,
    });
  }
  if (d.medic) {
    // warning lamps on the box's top corners, red at the corners and white in the middle at the front; they
    // alternate side to side while the siren is on (see the update)
    const xr = (W / 2) * 0.95 - 0.19,
      zf = L * 0.3 - 0.12,
      zr = -L * 0.47 + 0.1;
    v.medLights = [];
    for (const [x, z, lit, ph, sx] of [
      [xr, zf, VMAT.red, 0, 0.34],
      [-xr, zf, VMAT.red, 1, 0.34],
      [0, zf, VMAT.lampW, 2, 0.5],
      [xr, zr, VMAT.red, 1, 0.34],
      [-xr, zr, VMAT.red, 0, 0.34],
    ])
      v.medLights.push({
        m: part(v.vis, BOX, lit === VMAT.red ? VMAT.lensR : VMAT.lensW, x, G.roof + 0.09, z, sx, 0.17, 0.2),
        lit,
        ph,
      });
  }
  if (d.police) {
    part(v.vis, BOX, VMAT.dark, 0, G.roof + 0.04, -L * 0.04, 1.3, 0.06, 0.3);
    v.lightbar = [
      part(v.vis, BOX, VMAT.red, 0.33, G.roof + 0.12, -L * 0.04, 0.6, 0.12, 0.26),
      part(v.vis, BOX, VMAT.blue, -0.33, G.roof + 0.12, -L * 0.04, 0.6, 0.12, 0.26),
    ];
  }
  // wheels hang from their own group so the body can pitch and roll on its springs above them
  v.wg = new THREE.Group();
  v.root.add(v.wg);
  const r = d.wr,
    wg = VH_wheelGeo(r, 0.24);
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    const piv = new THREE.Group();
    piv.position.set(sx * (W / 2 - 0.15), r, sz * L * 0.32);
    v.wg.add(piv);
    // no shadow of its own: a car's wheels sit inside the shadow of its body and its contact shadow, and were
    // four of the seven shadow-map draws every car cost
    const wh = VH_mesh(piv, wg, VH_MAT.trim, false);
    v.wheels.push(wh);
    if (sz > 0) v.steerPivots.push(piv);
  }
  v.trimGeo = [G.trim, VH_trimWheels(G, W, L, r)]; // near, far (see VH_lod)
  v.hold = { o: v.vis, c: G.wheelAt, r: 0.16 };
  v.seat = { x: G.seat.x, y: G.seat.y, z: G.seat.z }; // keeps the driver's head under the roof
  v.radius = W / 2 + 0.05;
  v.half = L / 2 - W / 2;
  void H;
}

/* ---- motorbikes ---- */
// a bike's parts depend only on its model (and a delivery box), so they are built once per model and shared
// like a car's; each bike built its own, and they were never freed when it left (eight geometries a bike)
function VH_bikeGeo(v) {
  const key = 'bike:' + v.id + (v.pizza ? ':pizza' : '');
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const d = v.def,
    L = d.len,
    r = d.wr,
    sc = d.body === 'scooter',
    sp = d.body === 'sport';
  const zf = L * 0.36,
    PB = VH_geo(),
    B = VH_geo(),
    FB = VH_geo();
  const DARK = 0x26282b,
    CHROME = 0xc9ced4,
    SEAT = 0x1d1b1a;
  if (sc) {
    VH_box(B, DARK, 0.3, 0.07, 0.7, 0, 0.3, 0.05);
    VH_ell(PB, 0, 0.21, 0.2, 0.48, 0, 0.52, -0.33);
    VH_box(PB, 0, 0.36, 0.62, 0.09, 0, 0.62, 0.42, -0.22, 0, 0);
    VH_ell(PB, 0, 0.17, 0.1, 0.3, 0, 0.36, 0.38);
    VH_ell(B, SEAT, 0.16, 0.07, 0.33, 0, 0.74, -0.3);
    VH_cyl(B, CHROME, 0.035, 0.035, 0.35, 0.12, 0.3, -0.62, Math.PI / 2, 0, 0);
    VH_box(B, DARK, 0.12, 0.25, 0.35, -0.1, 0.32, -0.55);
    if (v.pizza) {
      /* a delivery scooter's insulated box on a rear carrier, as on real pizza scooters: a square case with a
         lid hinged at the front, a latch at the back, a white band and the shop's round sign on it */
      const RED = 0xb8262b,
        WHITE = 0xf1ece4,
        bz = -0.76,
        by = 1.07;
      for (const sx of [-1, 1]) {
        VH_tube(B, DARK, 0.016, [sx * 0.16, 0.85, -0.5], [sx * 0.16, 0.85, -0.99]);
        VH_tube(B, DARK, 0.016, [sx * 0.16, 0.85, -0.56], [sx * 0.13, 0.62, -0.6]);
        VH_tube(B, DARK, 0.016, [sx * 0.16, 0.85, -0.92], [sx * 0.13, 0.6, -0.82]);
      }
      for (const z of [-0.52, -0.97]) VH_tube(B, DARK, 0.016, [-0.16, 0.85, z], [0.16, 0.85, z]);
      VH_box(B, RED, 0.46, 0.42, 0.44, 0, by, bz);
      VH_box(B, WHITE, 0.466, 0.08, 0.446, 0, by - 0.05, bz);
      VH_box(B, 0x1a1a1c, 0.452, 0.012, 0.432, 0, by + 0.205, bz);
      VH_box(B, RED, 0.48, 0.05, 0.46, 0, by + 0.235, bz);
      VH_box(B, CHROME, 0.07, 0.05, 0.02, 0, by + 0.17, bz - 0.226);
      VH_cyl(B, 0xffd23f, 0.085, 0.085, 0.01, 0, by + 0.06, bz - 0.225, Math.PI / 2, 0, 0, 14);
      for (const sx of [-1, 1])
        VH_cyl(B, 0xffd23f, 0.085, 0.085, 0.01, sx * 0.235, by + 0.06, bz, 0, 0, Math.PI / 2, 14);
    }
  } else if (sp) {
    /* a litre superbike: a narrow nose with the lamp in it under a smoked screen, side panels sweeping down round
       the engine to a belly pan, a sculpted tank your knees grip, a stepped seat and a tail kicked up behind; an
       alloy beam frame, the engine dark in the gap, a swingarm and a short fat exhaust on the right */
    const ALU = 0x8d9298;
    VH_form(
      PB,
      0,
      [
        [zf + 0.24, 0.035, 0.84, 0.78],
        [zf + 0.2, 0.085, 0.9, 0.73],
        [zf + 0.08, 0.14, 0.965, 0.68],
        [zf - 0.08, 0.165, 0.985, 0.66],
        [zf - 0.24, 0.15, 0.95, 0.7],
      ],
      2.8,
    );
    for (const sx of [-1, 1])
      VH_form(
        PB,
        0,
        [
          [zf + 0.02, 0.012, 0.86, 0.72, sx * 0.13],
          [zf - 0.12, 0.024, 0.86, 0.5, sx * 0.165],
          [zf - 0.3, 0.028, 0.8, 0.33, sx * 0.172],
          [zf - 0.52, 0.026, 0.68, 0.27, sx * 0.162],
          [zf - 0.74, 0.02, 0.5, 0.26, sx * 0.135],
          [zf - 0.86, 0.008, 0.38, 0.29, sx * 0.11],
        ],
        3,
      );
    VH_form(
      PB,
      0,
      [
        [zf - 0.3, 0.06, 0.36, 0.27],
        [zf - 0.42, 0.14, 0.34, 0.215],
        [zf - 0.7, 0.13, 0.33, 0.21],
        [zf - 0.9, 0.05, 0.31, 0.24],
      ],
      2.6,
    );
    VH_form(
      PB,
      0,
      [
        [0.36, 0.05, 0.95, 0.84],
        [0.3, 0.115, 1.0, 0.8],
        [0.16, 0.15, 1.035, 0.78],
        [0.02, 0.135, 1.01, 0.78],
        [-0.1, 0.095, 0.93, 0.78],
        [-0.17, 0.06, 0.875, 0.79],
      ],
      2.5,
    );
    VH_form(
      PB,
      0,
      [
        [-0.3, 0.07, 0.86, 0.78],
        [-0.46, 0.105, 0.925, 0.79],
        [-0.64, 0.095, 0.985, 0.85],
        [-0.8, 0.06, 1.02, 0.93],
        [-0.88, 0.02, 1.02, 0.98],
      ],
      2.7,
    );
    VH_form(
      B,
      SEAT,
      [
        [-0.1, 0.06, 0.875, 0.82],
        [-0.2, 0.115, 0.895, 0.81],
        [-0.38, 0.115, 0.9, 0.8],
        [-0.46, 0.08, 0.93, 0.82],
      ],
      3,
    );
    VH_form(
      B,
      SEAT,
      [
        [-0.47, 0.06, 0.955, 0.9],
        [-0.56, 0.085, 0.995, 0.92],
        [-0.74, 0.07, 1.03, 0.96],
        [-0.79, 0.03, 1.035, 1.0],
      ],
      3,
    );
    VH_form(
      B,
      0x15181c,
      [
        [zf + 0.15, 0.055, 0.965, 0.92],
        [zf + 0.05, 0.11, 1.05, 0.93],
        [zf - 0.08, 0.125, 1.125, 0.94],
        [zf - 0.13, 0.115, 1.12, 0.96],
      ],
      2.2,
    );
    // the engine: crankcase, a slanted cylinder block with its fins, and the clutch cover
    VH_form(
      B,
      0x34363a,
      [
        [0.28, 0.1, 0.5, 0.3],
        [0.2, 0.135, 0.56, 0.27],
        [-0.1, 0.135, 0.56, 0.27],
        [-0.2, 0.09, 0.5, 0.32],
      ],
      4,
    );
    VH_box(B, 0x44474c, 0.26, 0.26, 0.22, 0, 0.64, 0.14, 0.35, 0, 0);
    for (let k = 0; k < 4; k++)
      VH_box(B, 0x2a2c30, 0.275, 0.012, 0.235, 0, 0.57 + k * 0.05, 0.115 + k * 0.018, 0.35, 0, 0);
    VH_cyl(B, 0x5a5e64, 0.085, 0.085, 0.29, 0, 0.42, -0.02, 0, 0, Math.PI / 2, 16);
    for (const sx of [-1, 1]) {
      VH_form(
        B,
        ALU,
        [
          [zf - 0.3, 0.02, 0.93, 0.8, sx * 0.09],
          [0.2, 0.022, 0.86, 0.7, sx * 0.145],
          [-0.06, 0.022, 0.74, 0.54, sx * 0.14],
          [-0.2, 0.018, 0.6, 0.42, sx * 0.12],
        ],
        4,
      );
      VH_form(
        B,
        ALU,
        [
          [-0.16, 0.018, 0.5, 0.4, sx * 0.1],
          [-0.36, 0.02, 0.44, 0.34, sx * 0.1],
          [-zf + 0.02, 0.016, r + 0.04, r - 0.04, sx * 0.1],
          [-zf - 0.05, 0.012, r + 0.025, r - 0.025, sx * 0.1],
        ],
        4,
      );
      VH_box(B, 0x2a2c30, 0.09, 0.018, 0.035, sx * 0.19, 0.42, -0.26); // a footrest,
      VH_tube(B, 0x2a2c30, 0.008, [sx * 0.13, 1.0, zf - 0.04], [sx * 0.27, 1.13, zf - 0.02]); // a mirror
      VH_ell(B, 0x1b1d20, 0.06, 0.032, 0.022, sx * 0.29, 1.145, zf - 0.02, 0, sx * -0.2, 0, 10);
    }
    // the exhaust: a pipe under the engine to a short can by the rear wheel
    VH_tube(B, 0x8a7a62, 0.028, [0.07, 0.3, 0.2], [0.09, 0.26, -0.24]);
    VH_tube(B, 0x8a7a62, 0.03, [0.09, 0.26, -0.24], [0.17, 0.42, -0.46]);
    VH_form(
      B,
      0x9a9da2,
      [
        [-0.42, 0.03, 0.45, 0.38, 0.165],
        [-0.48, 0.052, 0.49, 0.38, 0.175],
        [-0.74, 0.056, 0.58, 0.46, 0.19],
        [-0.78, 0.045, 0.575, 0.485, 0.19],
      ],
      2.6,
    );
    VH_cyl(B, 0x101113, 0.032, 0.032, 0.02, 0.19, 0.53, -0.785, Math.PI / 2, 0, 0, 12);
    VH_tube(B, 0x2a2c30, 0.012, [0, 0.92, -0.8], [0, 0.72, -L * 0.47 + 0.01]); // the plate's hanger
  } else {
    /* a long, low cruiser: a teardrop tank, a deep scooped saddle, a V-twin with finned barrels and an air cleaner
       between them, a fat rear mudguard and two long pipes */
    VH_form(
      PB,
      0,
      [
        [0.6, 0.05, 0.99, 0.88],
        [0.52, 0.13, 1.04, 0.83],
        [0.34, 0.165, 1.05, 0.81],
        [0.12, 0.125, 0.98, 0.79],
        [-0.06, 0.06, 0.88, 0.78],
      ],
      2.2,
    );
    VH_box(B, CHROME, 0.03, 0.012, 0.42, 0, 1.045, 0.34, 0.06, 0, 0);
    VH_cyl(B, CHROME, 0.035, 0.035, 0.03, 0, 1.055, 0.42, 0.1, 0, 0, 14);
    // the rear mudguard wraps the wheel
    for (let k = 0; k < 9; k++) {
      const a0 = 0.35 + k * 0.24,
        R0 = r + 0.055;
      VH_box(
        PB,
        0,
        0.2,
        0.022,
        R0 * 0.26,
        0,
        r + Math.sin(a0 + 0.12) * R0,
        -zf - Math.cos(a0 + 0.12) * R0,
        -(Math.PI / 2 - a0 - 0.12),
        0,
        0,
      );
    }
    for (const [t, z] of [
      [0.5, 0.24],
      [-0.5, -0.1],
    ]) {
      VH_cyl(B, 0x3a3c40, 0.085, 0.085, 0.3, 0, 0.62, z, t, 0, 0, 16);
      for (let k = -3; k <= 3; k++)
        VH_cyl(
          B,
          CHROME,
          0.115,
          0.115,
          0.012,
          0,
          0.62 + k * 0.036 * Math.cos(t),
          z + k * 0.036 * Math.sin(t),
          t,
          0,
          0,
          16,
        );
      VH_ell(
        B,
        CHROME,
        0.105,
        0.045,
        0.11,
        0,
        0.62 + 0.17 * Math.cos(t),
        z + 0.17 * Math.sin(t),
        t,
        0,
        0,
        14,
      );
    }
    VH_cyl(B, CHROME, 0.085, 0.085, 0.07, 0.15, 0.68, 0.07, 0, 0, Math.PI / 2, 18);
    VH_form(
      B,
      0x3a3c40,
      [
        [0.34, 0.1, 0.5, 0.32],
        [0.24, 0.14, 0.52, 0.28],
        [-0.16, 0.14, 0.52, 0.28],
        [-0.26, 0.1, 0.48, 0.33],
      ],
      3.5,
    );
    for (const sx of [-1, 1]) VH_cyl(B, CHROME, 0.1, 0.1, 0.03, sx * 0.14, 0.4, 0.04, 0, 0, Math.PI / 2, 18);
    VH_form(
      B,
      SEAT,
      [
        [-0.02, 0.07, 0.8, 0.72],
        [-0.12, 0.15, 0.79, 0.7],
        [-0.3, 0.185, 0.77, 0.68],
        [-0.44, 0.17, 0.86, 0.7],
        [-0.52, 0.12, 0.88, 0.76],
        [-0.74, 0.11, 0.87, 0.78],
        [-0.8, 0.05, 0.86, 0.8],
      ],
      2.6,
    );
    VH_tube(B, CHROME, 0.036, [0.17, 0.42, 0.28], [0.2, 0.32, -0.3]);
    VH_tube(B, CHROME, 0.045, [0.2, 0.32, -0.3], [0.21, 0.33, -0.98]);
    VH_tube(B, CHROME, 0.034, [0.15, 0.6, -0.16], [0.22, 0.44, -0.35]);
    VH_tube(B, CHROME, 0.043, [0.22, 0.44, -0.35], [0.23, 0.45, -0.98]);
    VH_tube(B, 0x2a2c30, 0.035, [0, 0.98, 0.6], [0, 0.44, 0.38]);
    VH_tube(B, 0x2a2c30, 0.035, [0, 0.78, 0.0], [0, 0.42, -0.24]);
    for (const sx of [-1, 1]) {
      VH_box(B, 0x2a2c30, 0.11, 0.02, 0.09, sx * 0.26, 0.36, 0.42);
      VH_tube(B, 0x2a2c30, 0.012, [sx * 0.12, 0.36, 0.42], [sx * 0.24, 0.36, 0.42]);
      VH_tube(B, CHROME, 0.022, [sx * 0.14, 0.72, -0.42], [sx * 0.14, r + 0.04, -zf + 0.02]);
    }
    for (const sx of [-1, 1]) VH_tube(B, 0x2a2c30, 0.035, [sx * 0.1, 0.5, -0.2], [sx * 0.1, r, -zf]);
  }
  // number plate and tail lamp at the back
  const ch = !sc && !sp,
    ty = sc ? 0.72 : sp ? 0.82 : r + 0.32,
    tz = ch ? -zf - 0.22 : -L * 0.47;
  VH_box(B, 0xffffff, 0.2, 0.1, 0.015, 0, ty - 0.1, tz - 0.01, 0.2, 0, 0, VH_UV.plate, 5);
  // front end turns with the bars: forks, mudguard, headlamp, handlebars
  const hb = sc ? 1.02 : sp ? 1.0 : 1.18;
  const rake = sc ? 0.12 : sp ? 0.22 : 0.42;
  for (const sx of [-1, 1])
    VH_tube(
      FB,
      sc ? DARK : CHROME,
      0.028,
      [sx * (sc ? 0.08 : 0.097), 0, 0],
      [sx * (sc ? 0.07 : 0.088), hb - r - 0.05, -rake],
    );
  if (sc) VH_ell(FB, DARK, 0.1, 0.05, 0.3, 0, r * 0.75 + 0.06, 0.02);
  else {
    // a mudguard close round the tyre, thick lower fork legs, twin brake discs and their calipers
    for (let k = 0; k < 6; k++) {
      const a = 0.75 + k * 0.3,
        R0 = r + 0.028;
      VH_box(FB, DARK, 0.15, 0.012, R0 * 0.33, 0, Math.sin(a) * R0, Math.cos(a) * R0, Math.PI / 2 - a, 0, 0);
    }
    for (const sx of [-1, 1]) {
      const k = 0.42;
      VH_tube(FB, sp ? 0xb08a3c : 0xaeb3b8, 0.04, [sx * 0.097, 0, 0], [sx * 0.092, (hb - r) * k, -rake * k]);
      VH_cyl(FB, 0xa9adb2, r * 0.52, r * 0.52, 0.006, sx * 0.075, 0, 0, 0, 0, Math.PI / 2, 24);
      VH_cyl(FB, 0x2a2c30, r * 0.3, r * 0.3, 0.009, sx * 0.075, 0, 0, 0, 0, Math.PI / 2, 18);
      VH_box(FB, sp ? 0xa8322c : 0x3a3c40, 0.035, 0.1, 0.05, sx * 0.08, r * 0.3, -r * 0.42, 0.5, 0, 0);
    }
  }
  // round bars and rubber grips, with a brake or clutch lever in front of each
  const bw = sc ? 0.3 : sp ? 0.28 : 0.42;
  VH_cyl(FB, sp ? 0x2a2c30 : CHROME, 0.014, 0.014, bw * 2, 0, hb - r, -rake - 0.05, 0, 0, Math.PI / 2, 10);
  for (const sx of [-1, 1]) {
    VH_cyl(FB, 0x111111, 0.021, 0.021, 0.13, sx * (bw - 0.02), hb - r, -rake - 0.05, 0, 0, Math.PI / 2, 12);
    VH_tube(
      FB,
      0x9a9da2,
      0.007,
      [sx * (bw - 0.12), hb - r, -rake - 0.02],
      [sx * (bw + 0.03), hb - r - 0.01, -rake + 0.02],
    );
  }
  // side stand on the +x side, which a parked bike leans toward (roll -0.14): its foot meets the ground at
  // that lean; shown only while the bike stands parked (updateVehicle)
  const SB = VH_geo(),
    sy = sc ? 0.26 : 0.34;
  VH_tube(SB, 0x2a2c30, 0.022, [0.12, sy, -0.02], [0.3, 0.03, -0.2]);
  VH_box(SB, 0x2a2c30, 0.07, 0.02, 0.1, 0.3, 0.02, -0.2);
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  const hy = sc ? 0.95 : sp ? 0.82 : hb - 0.16,
    hz = sc ? L * 0.3 : sp ? L * 0.45 : zf - rake + 0.16;
  if (sp) {
    // two slim lamps swept back into the nose, in dark housings
    for (const sx of [-1, 1]) {
      VH_box(B, 0x0d0e10, 0.105, 0.05, 0.05, sx * 0.062, hy + 0.012, hz - 0.012, -0.25, sx * 0.62, sx * 0.24);
      VH_box(
        HB,
        0xffffff,
        0.085,
        0.03,
        0.05,
        sx * 0.064,
        hy + 0.012,
        hz - 0.004,
        -0.25,
        sx * 0.62,
        sx * 0.24,
      );
    }
  } else if (sc) VH_box(HB, 0xffffff, 0.15, 0.12, 0.06, 0, hy, hz);
  else {
    // a round lamp in a chrome bowl
    VH_ell(B, CHROME, 0.095, 0.095, 0.1, 0, hy, hz - 0.03, 0, 0, 0, 16);
    VH_cyl(HB, 0xffffff, 0.08, 0.08, 0.03, 0, hy, hz + 0.06, Math.PI / 2, 0, 0, 18);
  }
  VH_box(TB, 0xffffff, 0.14, 0.06, 0.04, 0, ty, tz);
  VH_quad(GF, 1, 0.5, 0.4, 0, hy, hz + 0.05, 'f');
  VH_quad(GF, 0.2, 2.6, 9, 0, 0.06, hz + 5, 'u');
  VH_quad(GR, 1, 0.45, 0.35, 0, ty, tz - 0.03, 'b');
  return (GEO_CACHE[key] = {
    bar: [bw - 0.02, hb - r, -rake - 0.05], // the middle of a grip, against the front wheel's axle
    zf,
    fork: VH_build(FB),
    paint: VH_build(PB),
    trim: VH_build(B),
    stand: VH_build(SB),
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
  });
}

function buildBike(v) {
  const d = v.def,
    L = d.len,
    r = d.wr,
    sc = d.body === 'scooter',
    sp = d.body === 'sport';
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.28, metalness: 0.45 });
  v.paint = paint;
  const G = VH_bikeGeo(v);
  // front end turns with the bars: forks, mudguard, headlamp, handlebars
  for (const sz of [1, -1]) {
    const piv = new THREE.Group();
    piv.position.set(0, r, sz * G.zf);
    v.vis.add(piv);
    const wh = VH_mesh(piv, VH_wheelGeo(r, 0.13, !sc && !sp), VH_MAT.trim, true);
    v.wheels.push(wh);
    if (sz > 0) {
      v.steerPivots.push(piv);
      VH_mesh(piv, G.fork, VH_MAT.trim, true);
      v.hold = { o: piv, bar: G.bar };
    }
  }
  VH_mesh(v.vis, G.paint, paint, true);
  VH_mesh(v.vis, G.trim, VH_MAT.trim, true);
  // side stand, shown only while the bike stands parked (updateVehicle)
  v.stand = VH_mesh(v.vis, G.stand, VH_MAT.trim, true);
  VH_lampSet(
    v,
    VH_mesh(v.vis, G.head, VH_MAT.headOff),
    VH_mesh(v.vis, G.tail, VH_MAT.tailOff),
    VH_mesh(v.vis, G.glowF, VH_MAT.glowF),
    VH_mesh(v.vis, G.glowR, VH_MAT.glowR),
  );
  v.seat = { x: 0, y: 0.35, z: -0.2 };
  v.radius = 0.45;
  v.half = L / 2 - 0.45;
}

/* ---- boats: a V hull that sweeps up at the bow ---- */
function VH_hullShape(L, W) {
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -L / 2);
  s.lineTo(W / 2, -L / 2);
  s.lineTo(W / 2, L * 0.15);
  s.quadraticCurveTo(W * 0.45, L * 0.42, 0, L / 2);
  s.quadraticCurveTo(-W * 0.45, L * 0.42, -W / 2, L * 0.15);
  s.lineTo(-W / 2, -L / 2);
  return s;
}
function VH_hullGeo(L, W, hullH) {
  const key = 'hull' + L + '|' + W + '|' + hullH;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const hull = new THREE.ExtrudeGeometry(VH_hullShape(L, W), {
    depth: hullH,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.1,
    bevelSegments: 2,
    curveSegments: 10,
  });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, hullH, 0);
  const p = hull.attributes.position.array;
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1],
      z = p[i + 2];
    const t = clamp(1 - y / (hullH * 0.8), 0, 1);
    p[i] *= 1 - 0.72 * t * t;
    const zf = clamp((z - L * 0.05) / (L * 0.45), 0, 1);
    p[i + 1] += zf * zf * hullH * 0.75 * clamp(1 - y / hullH, 0, 1);
  }
  VH_smooth(hull, 0.6);
  // the painted band along the gunwale
  const band = new THREE.ExtrudeGeometry(VH_hullShape(L + 0.24, W + 0.24), {
    depth: 0.2,
    bevelEnabled: false,
    curveSegments: 10,
  });
  band.rotateX(Math.PI / 2);
  band.translate(0, hullH + 0.02, 0);
  band.computeVertexNormals();
  return (GEO_CACHE[key] = { hull, band });
}
// a boat's fittings (its hull is cached on its own), built once per model and shared: they were rebuilt, and
// never freed, on every spawn
function BOAT_geo(v) {
  const key = 'boat|' + v.id;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const d = v.def,
    L = d.len,
    W = d.wid,
    ski = d.body === 'jetski',
    hullH = ski ? 0.55 : 0.9,
    G = { ws: null, decal: null };
  const B = VH_geo(),
    PB = VH_geo(),
    GB = VH_geo();
  const top = hullH - 0.1;
  if (ski) {
    VH_ell(PB, 0, 0.42, 0.24, 1.15, 0, top + 0.05, 0);
    VH_ell(PB, 0, 0.36, 0.22, 0.42, 0, top + 0.2, 0.62, -0.25, 0, 0);
    VH_ell(B, 0x1b1b1d, 0.2, 0.1, 0.55, 0, top + 0.3, -0.3);
    VH_box(B, 0x1b1b1d, 0.06, 0.4, 0.06, 0, top + 0.4, 0.5, -0.4, 0, 0);
    VH_box(B, 0x2a2c30, 0.72, 0.04, 0.04, 0, top + 0.58, 0.42);
    for (const sx of [-1, 1]) VH_box(B, 0x1b1b1d, 0.15, 0.04, 1.0, sx * 0.38, top + 0.0, -0.4);
  } else {
    VH_box(B, 0xc9c3b6, W * 0.82, 0.03, L * 0.6, 0, top + 0.12, -L * 0.12);
    VH_box(B, 0xf2f2f2, 0.8, 0.62, 0.55, 0.45, top + 0.42, L * 0.1);
    VH_box(B, 0x1d1f22, 0.76, 0.06, 0.4, 0.45, top + 0.76, L * 0.09, -0.3, 0, 0);
    VH_tor(B, 0x111214, 0.17, 0.02, 0.45, top + 0.9, L * 0.05, -0.6, 0);
    VH_box(B, 0xf2f2f2, 0.8, 0.62, 0.55, -0.45, top + 0.42, L * 0.1);
    for (const sx of [-1, 1]) {
      VH_box(B, 0xe9e0cc, 0.6, 0.22, 0.55, sx * 0.45, top + 0.3, -L * 0.06);
      VH_box(B, 0xe9e0cc, 0.6, 0.55, 0.14, sx * 0.45, top + 0.55, -L * 0.06 - 0.3, -0.15, 0, 0);
      // bow rails
      VH_tube(
        B,
        0xd7dbe0,
        0.025,
        [sx * W * 0.42, top + 0.45, L * 0.14],
        [sx * W * 0.18, top + 0.45, L * 0.42],
      );
      VH_tube(
        B,
        0xd7dbe0,
        0.02,
        [sx * W * 0.38, top + 0.12, L * 0.24],
        [sx * W * 0.38, top + 0.45, L * 0.24],
      );
    }
    VH_box(B, 0xe9e0cc, W * 0.82, 0.3, 0.75, 0, top + 0.28, -L * 0.34);
    VH_box(B, 0xe9e0cc, W * 0.82, 0.5, 0.14, 0, top + 0.5, -L * 0.42, -0.12, 0, 0);
    // outboard engine on the transom (a pair on the police boat)
    for (const ox of d.police ? [-0.48, 0.48] : [0]) {
      VH_box(B, 0x1d1f22, 0.5, 0.7, 0.5, ox, top + 0.2, -L / 2 - 0.25);
      VH_box(B, 0x2a2c30, 0.14, 1.0, 0.18, ox, top - 0.45, -L / 2 - 0.32);
      VH_box(B, 0x2a2c30, 0.4, 0.03, 0.3, ox, top - 0.75, -L / 2 - 0.32);
    }
    // navigation lights: red to port (left, +x), green to starboard
    VH_box(B, 0xff2020, 0.06, 0.06, 0.1, W * 0.44, top + 0.18, L * 0.3);
    VH_box(B, 0x20ff60, 0.06, 0.06, 0.1, -W * 0.44, top + 0.18, L * 0.3);
    VH_quad(GB, { r: 1, g: 0.08, b: 0.05 }, 0.7, 0.7, W * 0.47, top + 0.18, L * 0.3, 's');
    VH_quad(GB, { r: 0.05, g: 1, b: 0.25 }, 0.7, 0.7, -W * 0.47, top + 0.18, L * 0.3, 's');
    const ws = VH_geo();
    VH_box(ws, 0xffffff, W * 0.82, 0.42, 0.03, 0, top + 0.86, L * 0.15, -0.55, 0, 0);
    G.ws = VH_build(ws);
    if (d.police) G.decal = VH_policeBoat(B, L, W, top, hullH);
  }
  G.trim = VH_build(B);
  G.paint = PB.pos.length ? VH_build(PB) : null;
  G.nav = GB.pos.length ? VH_build(GB) : null;
  return (GEO_CACHE[key] = G);
}
function buildBoat(v) {
  const d = v.def,
    L = d.len,
    W = d.wid,
    ski = d.body === 'jetski';
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.3, metalness: 0.2 });
  v.paint = paint;
  const hullH = ski ? 0.55 : 0.9,
    top = hullH - 0.1;
  const H = VH_hullGeo(L, W, hullH);
  const hm = VH_mesh(v.vis, H.hull, VMAT.white, true);
  hm.position.y = -0.2;
  const band = VH_mesh(v.vis, H.band, paint, true);
  band.position.y = -0.2;
  const G = BOAT_geo(v);
  if (G.ws) VH_mesh(v.vis, G.ws, VH_MAT.side);
  VH_mesh(v.vis, G.trim, VH_MAT.trim, true);
  if (G.paint) VH_mesh(v.vis, G.paint, paint, true);
  if (G.nav) {
    v.navGlow = VH_mesh(v.vis, G.nav, VH_MAT.glowNav);
    v.navGlow.visible = false;
  }
  if (G.decal) VH_mesh(v.vis, G.decal, VH_MAT.decal);
  if (d.police) {
    // the light bar's lit halves, parts of their own that flash with the siren
    const yR = top + 2.05,
      z1 = L * 0.17;
    v.lightbar = [
      part(v.vis, BOX, VMAT.red, 0.33, yR + 0.16, z1 - 0.1, 0.6, 0.12, 0.26),
      part(v.vis, BOX, VMAT.blue, -0.33, yR + 0.16, z1 - 0.1, 0.6, 0.12, 0.26),
    ];
  }
  v.seat = ski ? { x: 0, y: hullH - 0.3, z: -0.25 } : { x: 0.45, y: hullH - 0.25, z: -L * 0.05 };
  v.radius = W / 2;
  v.half = L / 2 - W / 2;
}

/* the police boat, after the marine patrol boats of US harbour units: a white hull with a navy sheer band and
   POLICE in big letters down each side, a T-top over the helm (a hard roof on four steel posts) carrying the
   red and blue light bar, a radar dome and a whip aerial, and rails all round the deck */
function VH_policeBoat(B, L, W, top, hullH) {
  const STEEL = 0xc9ced4,
    z0 = -L * 0.16,
    z1 = L * 0.17,
    xp = 0.88,
    yR = top + 2.05;
  for (const x of [-xp, xp])
    for (const z of [z0, z1]) VH_tube(B, STEEL, 0.035, [x, top + 0.12, z], [x, yR - 0.04, z]);
  // braces between the posts, at hand height
  for (const x of [-xp, xp]) VH_tube(B, STEEL, 0.025, [x, top + 1.05, z0], [x, top + 1.05, z1]);
  VH_box(B, 0xf1f3f5, xp * 2 + 0.5, 0.09, z1 - z0 + 0.7, 0, yR, (z0 + z1) / 2);
  VH_box(B, 0x1d2f6f, xp * 2 + 0.52, 0.05, z1 - z0 + 0.72, 0, yR - 0.06, (z0 + z1) / 2);
  // the radar dome and a whip aerial at the back of the roof
  VH_cyl(B, 0xf1f3f5, 0.26, 0.26, 0.16, 0, yR + 0.14, z0 + 0.05, 0, 0, 0, 12);
  VH_cyl(B, 0xe2e5e8, 0.26, 0.2, 0.05, 0, yR + 0.24, z0 + 0.05, 0, 0, 0, 12);
  VH_tube(B, 0x1d1f22, 0.012, [-0.62, yR + 0.04, z0 + 0.1], [-0.7, yR + 1.5, z0 + 0.02]);
  // the light bar's base (the lit halves are parts of their own that flash with the siren: see buildBoat)
  VH_box(B, 0x1d1f22, 1.3, 0.06, 0.28, 0, yR + 0.08, z1 - 0.1);
  // rails along the sides aft of the bow rails, on stanchions
  for (const sx of [-1, 1]) {
    const x = sx * W * 0.44;
    VH_tube(B, 0xd7dbe0, 0.022, [x, top + 0.5, L * 0.14], [x, top + 0.5, -L * 0.44]);
    for (const z of [-L * 0.44, -L * 0.2, L * 0.02])
      VH_tube(B, 0xd7dbe0, 0.018, [x, top + 0.12, z], [x, top + 0.5, z]);
  }
  /* POLICE down each side on the white topsides just under the band (which sits 0.52-0.72 up, the hull being
     dropped 0.2 into the water); the side flares out there, so the lettering leans out with it */
  const DC = VH_geo(),
    yd = hullH * 0.41,
    xd = W / 2 + 0.07;
  for (const sx of [-1, 1])
    VH_box(
      DC,
      0xffffff,
      0.004,
      0.26,
      2.3,
      sx * xd,
      yd,
      -L * 0.14,
      0,
      0,
      -sx * 0.54,
      VH_UV.police,
      sx > 0 ? 0 : 1,
    );
  return VH_build(DC);
}

/* ---- the plane: high-wing single prop with moving control surfaces ---- */
const VH_FUS = [
  [0, -4.3],
  [0.28, -4.2],
  [0.45, -2.5],
  [0.7, -0.5],
  [0.78, 1.2],
  [0.72, 2.6],
  [0.5, 3.6],
  [0.18, 4.15],
  [0, 4.2],
];
// unindexed, as VH_smooth needs (it reads each three vertices as a triangle: on the lathe's indexed geometry it
// paired up the wrong vertices and gave the fuselages normals pointing every way, so they shaded brown and blotchy)
function VH_lathe(pts, scale, seg, phi0, phiL) {
  return new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p[0] * scale, p[1])),
    seg,
    phi0 || 0,
    phiL || Math.PI * 2,
  )
    .rotateX(Math.PI / 2)
    .toNonIndexed();
}
// a wing panel from a planform (x span, z chord), thickness t, with dihedral
function VH_panel(B, hex, pts, t, y, dih, flip) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0] * (flip ? -1 : 1), p[1])));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: t,
    bevelEnabled: true,
    bevelThickness: t * 0.3,
    bevelSize: t * 0.3,
    bevelSegments: 1,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, y + t / 2, 0);
  if (dih) g.rotateZ(dih * (flip ? -1 : 1));
  VH_smooth(g, 0.6);
  VH_add(B, g, hex);
  g.dispose();
}
// the plane's geometry, built once per model and shared (it was rebuilt, and never freed, on every spawn)
function PLANE_geo(v) {
  const key = 'plane|' + v.id;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const WHITE = 0xf4f4f1,
    DARK = 0x2a2c30;
  const A = VH_geo(),
    PB = VH_geo(),
    GL = VH_geo();
  // fuselage, nose cowl and a cheat line in the paint colour, cabin windows
  const fus = VH_lathe(VH_FUS, 1, 18).translate(0, 1.6, 0);
  VH_smooth(fus, 0.8);
  VH_add(A, fus, WHITE);
  fus.dispose();
  const cowl = VH_lathe(VH_FUS.slice(5), 1.012, 18).translate(0, 1.6, 0);
  VH_add(PB, cowl, 0xffffff);
  for (const ph of [Math.PI / 2, (Math.PI * 3) / 2]) {
    const line = VH_lathe(VH_FUS.slice(1, 7), 1.008, 18, ph - 0.12, 0.24).translate(0, 1.6, 0);
    VH_add(PB, line, 0xffffff);
    const wn = VH_lathe(
      [
        [0.76, 0.4],
        [0.78, 1.2],
        [0.75, 2.2],
      ],
      1.012,
      6,
      ph + (ph < Math.PI ? 0.3 : -0.8),
      0.5,
    ).translate(0, 1.6, 0);
    VH_add(GL, wn, 0xffffff);
  }
  const canopy = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    .scale(0.6, 0.42, 0.8)
    .rotateX(0.12)
    .translate(0, 2.02, 2.2);
  VH_add(GL, canopy, 0xffffff);
  // wings with dihedral, struts, tailplane, fin
  const wing = [
    [0.4, 1.85],
    [5.5, 1.55],
    [5.5, 0.75],
    [0.4, 0.4],
  ];
  const tail = [
    [0.1, -3.45],
    [1.8, -3.65],
    [1.8, -4.05],
    [0.1, -4.1],
  ];
  for (const f of [false, true]) {
    VH_panel(A, WHITE, wing, 0.14, 2.2, 0.04, f);
    VH_panel(A, WHITE, tail, 0.08, 1.75, 0, f);
    const sx = f ? -1 : 1;
    VH_box(PB, 0xffffff, 0.12, 0.2, 0.9, sx * 5.55, 2.2 + 5.55 * 0.04, 1.15);
    VH_tube(A, DARK, 0.04, [sx * 0.6, 1.15, 1.0], [sx * 2.6, 2.2 + 2.6 * 0.04, 1.0]);
    // main gear leg, wheel fairing
    VH_tube(A, DARK, 0.05, [sx * 0.5, 1.1, 0.8], [sx * 1.3, 0.35, 0.8]);
    VH_ell(PB, 0xffffff, 0.14, 0.2, 0.42, sx * 1.3, 0.42, 0.8);
    VH_box(A, sx > 0 ? 0xff2020 : 0x20e060, 0.1, 0.08, 0.2, sx * 5.62, 2.2 + 5.62 * 0.04, 1.5);
  }
  const fin = new THREE.Shape(
    [
      [-3.3, 0],
      [-4.45, 0],
      [-4.45, 1.55],
      [-4.05, 1.55],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
  );
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: false });
  fg.rotateY(-Math.PI / 2).translate(0.05, 1.9, 0);
  fg.computeVertexNormals();
  VH_add(PB, fg, 0xffffff);
  fg.dispose();
  VH_tube(A, DARK, 0.05, [0, 1.0, 3.2], [0, 0.35, 3.2]);
  const G = { trim: VH_build(A), paint: VH_build(PB), glass: VH_build(GL) };
  // the control surfaces, each on its own hinge
  const surf = (w, h, dz, hex) => {
    const b = VH_geo();
    VH_box(b, hex, w, h, Math.abs(dz) * 2, 0, 0, dz);
    return VH_build(b);
  };
  G.ail = surf(2.6, 0.06, -0.17, WHITE);
  G.elev = surf(3.4, 0.05, -0.17, WHITE);
  G.rud = surf(0.09, 1.4, -0.2, 0xffffff);
  // propeller: blades and spinner, and a blur disc that takes over at speed
  const pb = VH_geo();
  for (const s of [-1, 1]) VH_box(pb, 0x1c1d20, 0.14, 1.05, 0.04, 0, s * 0.58, 0, 0, s * 0.35, 0);
  VH_ell(pb, 0xd8dce0, 0.2, 0.2, 0.32, 0, 0, 0.1);
  G.prop = VH_build(pb);
  G.blur = new THREE.CircleGeometry(1.15, 28);
  // navigation lights and a tail strobe
  const nb = VH_geo();
  VH_quad(nb, { r: 1, g: 0.08, b: 0.05 }, 1.3, 1.3, 5.7, 2.2 + 5.7 * 0.04, 1.5, 's');
  VH_quad(nb, { r: 0.05, g: 1, b: 0.3 }, 1.3, 1.3, -5.7, 2.2 + 5.7 * 0.04, 1.5, 's');
  G.nav = VH_build(nb);
  const sb = VH_geo();
  VH_quad(sb, 1, 1.6, 1.6, 0, 3.45, -4.3, 's');
  VH_quad(sb, 1, 1.6, 1.6, 0, 3.45, -4.3, 'b');
  G.strobe = VH_build(sb);
  return (GEO_CACHE[key] = G);
}
function buildPlane(v) {
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.35, metalness: 0.3 });
  v.paint = paint;
  const G = PLANE_geo(v);
  VH_mesh(v.vis, G.trim, VH_MAT.trim, true);
  VH_mesh(v.vis, G.paint, paint, true);
  VH_mesh(v.vis, G.glass, VH_MAT.shield);
  const hinge = (x, y, z, geo, m) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    v.vis.add(g);
    VH_mesh(g, geo, m, true);
    return g;
  };
  v.ail = [hinge(3.5, 2.34, 0.62, G.ail, VH_MAT.trim), hinge(-3.5, 2.34, 0.62, G.ail, VH_MAT.trim)];
  v.elev = hinge(0, 1.75, -4.12, G.elev, VH_MAT.trim);
  v.rud = hinge(0, 2.65, -4.45, G.rud, paint);
  v.prop = new THREE.Group();
  v.prop.position.set(0, 1.6, 4.25);
  v.propBlades = VH_mesh(v.prop, G.prop, VH_MAT.trim, true);
  v.vis.add(v.prop);
  v.blur = new THREE.Mesh(
    G.blur,
    new THREE.MeshBasicMaterial({
      color: 0x1a1a1a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  v.blur.position.set(0, 1.6, 4.27);
  v.vis.add(v.blur);
  for (const [x, z] of [
    [1.3, 0.8],
    [-1.3, 0.8],
    [0, 3.2],
  ]) {
    const wh = new THREE.Group();
    wh.position.set(x, 0.3, z);
    v.vis.add(wh);
    VH_mesh(wh, VH_wheelGeo(0.3, 0.16), VH_MAT.trim, true);
    v.wheels.push(wh);
  }
  v.navGlow = VH_mesh(v.vis, G.nav, VH_MAT.glowNav);
  v.navGlow.visible = false;
  v.strobe = VH_mesh(v.vis, G.strobe, VH_MAT.glowNav);
  v.strobe.visible = false;
  v.seat = { x: 0, y: 1.25, z: 1.3 };
  v.radius = 1.2;
  v.half = 3;
  v.gearH = 0;
}

/* ---- the helicopter ---- */
// a helicopter's geometry is the same for every one of its model, so it is built once and shared (it took
// about 10 ms on every spawn, and the copies were never freed)
function HELI_geo(v) {
  const key = 'heli|' + v.id;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const army = !!v.def.army;
  const PB = VH_geo(),
    B = VH_geo(),
    GL = VH_geo();
  const DARK = 0x2a2c30;
  // the cabin shell, with real openings where the glass goes (it used to be whole, the glass painted on it),
  // lined inside; seen through the glass, the two front seats, the instrument panel under its hood and the
  // sticks. The glazing: a wide screen and a window in each door
  const H = Math.PI / 2,
    T2 = Math.PI * 2;
  const WIN = [
    [H - 0.95, H + 0.95, 0.3, 1.75],
    [H + 1.02, Math.PI + 0.3, 0.42, 1.38],
    [T2 - 0.3, T2, 0.42, 1.38],
    [0, H - 1.02, 0.42, 1.38],
  ];
  const PE = [0, H - 1.02, H - 0.95, H + 0.95, H + 1.02, Math.PI + 0.3, T2 - 0.3, T2],
    TE = [0, 0.3, 0.42, 1.38, 1.75, Math.PI];
  for (let i = 0; i < PE.length - 1; i++)
    for (let k = 0; k < TE.length - 1; k++) {
      const pm = (PE[i] + PE[i + 1]) / 2,
        tm = (TE[k] + TE[k + 1]) / 2;
      if (WIN.some((w) => pm > w[0] && pm < w[1] && tm > w[2] && tm < w[3])) continue;
      const dp = PE[i + 1] - PE[i],
        dt = TE[k + 1] - TE[k];
      const g = new THREE.SphereGeometry(
        1,
        Math.max(1, Math.round(dp * 3.2)),
        Math.max(1, Math.round(dt * 3.6)),
        PE[i],
        dp,
        TE[k],
        dt,
      )
        .scale(1.2, 1.14, 1.92)
        .translate(0, 1.75, 0.6);
      VH_add(PB, g, 0);
      g.dispose();
    }
  {
    // the lining: the shell a little smaller, turned inside out
    const g = new THREE.SphereGeometry(1, 16, 10)
      .scale(1.17, 1.11, 1.88)
      .translate(0, 1.75, 0.6)
      .toNonIndexed();
    const P = g.attributes.position.array,
      N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 9)
      for (let c = 0; c < 3; c++) {
        [P[i + 3 + c], P[i + 6 + c]] = [P[i + 6 + c], P[i + 3 + c]];
        [N[i + 3 + c], N[i + 6 + c]] = [N[i + 6 + c], N[i + 3 + c]];
      }
    for (let i = 0; i < N.length; i++) N[i] = -N[i];
    VH_add(B, g, 0x34363a);
    g.dispose();
  }
  for (const sx of [-1, 1]) {
    VH_box(B, 0x2b2d31, 0.46, 0.12, 0.5, sx * 0.35, 1.02, 0.95);
    VH_box(B, 0x2b2d31, 0.46, 0.72, 0.1, sx * 0.35, 1.42, 0.66, 0.12);
    VH_tube(B, 0x18191b, 0.02, [sx * 0.35, 0.98, 1.3], [sx * 0.35, 1.38, 1.4]);
  }
  VH_ell(B, 0x1d1e21, 0.58, 0.14, 0.28, 0, 1.6, 1.86, -0.2, 0, 0, 14);
  VH_box(B, 0x101113, 0.9, 0.32, 0.06, 0, 1.46, 1.72, -0.45);
  VH_box(B, 0x1d1e21, 0.3, 0.5, 0.5, 0, 1.12, 1.6);
  VH_ell(PB, 0, 0.75, 0.45, 1.4, 0, 2.7, -0.3);
  VH_cyl(PB, 0, 0.18, 0.36, 5, 0, 2.0, -3.2, Math.PI / 2, 0, 0, 10);
  VH_box(PB, 0, 0.1, 1.25, 0.8, 0, 2.6, -5.5, -0.35, 0, 0);
  VH_box(PB, 0, 1.7, 0.06, 0.42, 0, 2.0, -4.7);
  VH_ell(B, 0x2b2d31, 1.0, 0.5, 1.6, 0, 1.05, 0.5);
  // skids on struts
  for (const sx of [-1, 1]) {
    VH_tube(B, DARK, 0.055, [sx * 0.95, 0.12, -1.0], [sx * 0.95, 0.12, 1.9]);
    VH_tube(B, DARK, 0.055, [sx * 0.95, 0.12, 1.9], [sx * 0.95, 0.35, 2.3]);
    VH_tube(B, DARK, 0.05, [sx * 0.95, 0.12, 1.2], [sx * 0.62, 1.0, 1.2]);
    VH_tube(B, DARK, 0.05, [sx * 0.95, 0.12, -0.4], [sx * 0.62, 1.0, -0.4]);
    VH_box(B, sx > 0 ? 0xff2020 : 0x20e060, 0.06, 0.06, 0.12, sx * 0.86, 2.05, -4.7);
  }
  VH_cyl(B, DARK, 0.12, 0.14, 0.5, 0, 3.15, 0.5);
  VH_cyl(B, DARK, 0.08, 0.08, 0.3, 0, 2.2, -5.75, 0, 0, Math.PI / 2);
  for (const [p0, p1, t0, t1] of WIN) {
    const g = new THREE.SphereGeometry(1, 14, 10, p0, p1 - p0, t0, t1 - t0)
      .scale(1.2 * 1.01, 1.14 * 1.01, 1.92 * 1.01)
      .translate(0, 1.75, 0.6);
    VH_add(GL, g, 0xffffff);
    g.dispose();
  }
  const G = {
    paint: VH_build(PB),
    trim: VH_build(B),
    glass: VH_build(GL),
    crew: null,
    police: null,
    army: null,
  };
  // a police or army machine flown by its own crew shows them: pilot and observer in helmets
  if (army || v.def.police) {
    const cb = VH_geo();
    for (const sx of [1, -1])
      VH_pilotAdd(cb, sx * 0.35, 0.87, 0.95, army ? 0x5d6248 : 0x222a38, army ? 0x4f5640 : 0xdfe2e5);
    G.crew = VH_build(cb);
  }
  // main rotor: four drooping blades and a disc that appears as they blur
  const rb = VH_geo();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    VH_box(rb, 0x1e1f22, 4.7, 0.045, 0.3, Math.cos(a) * 2.45, -0.06, -Math.sin(a) * 2.45, 0, a, -0.025);
  }
  VH_cyl(rb, 0x8d9298, 0.22, 0.22, 0.16, 0, 0, 0, 0, 0, 0, 10);
  G.blades = VH_build(rb);
  G.disc = new THREE.CircleGeometry(4.9, 36).rotateX(-Math.PI / 2);
  const tb = VH_geo();
  VH_box(tb, 0x1e1f22, 0.04, 1.6, 0.14, 0, 0, 0);
  VH_box(tb, 0x1e1f22, 0.04, 0.14, 1.6, 0, 0, 0);
  G.tail = VH_build(tb);
  const nb = VH_geo();
  VH_quad(nb, { r: 1, g: 0.08, b: 0.05 }, 1, 1, 0.9, 2.05, -4.7, 's');
  VH_quad(nb, { r: 0.05, g: 1, b: 0.3 }, 1, 1, -0.9, 2.05, -4.7, 's');
  G.nav = VH_build(nb);
  const sb = VH_geo();
  VH_quad(sb, { r: 1, g: 0.1, b: 0.05 }, 1.2, 1.2, 0, 0.75, 0.5, 'u');
  VH_quad(sb, { r: 1, g: 0.1, b: 0.05 }, 1.2, 1.2, 0, 3.0, -0.5, 'u');
  G.strobe = VH_build(sb);
  if (v.def.police) {
    // the air unit: a white band along the cabin and tail boom, and a searchlight under the nose
    const pb = VH_geo();
    const band = new THREE.SphereGeometry(1, 22, 3, 0, Math.PI * 2, 1.8, 0.28)
      .scale(1.2 * 1.012, 1.14 * 1.012, 1.92 * 1.012)
      .translate(0, 1.75, 0.6);
    VH_add(pb, band, 0xf2f2ee);
    band.dispose();
    VH_box(pb, 0xf2f2ee, 0.075, 0.5, 0.44, 0, 2.3, -4.7); // on the fin
    VH_cyl(pb, 0x2a2c30, 0.13, 0.16, 0.26, 0, 0.66, 1.75, 0.5, 0, 0, 10);
    VH_cyl(pb, 0xfff8e0, 0.12, 0.12, 0.02, 0, 0.54, 1.81, 0.5, 0, 0, 10);
    G.police = VH_build(pb);
  }
  if (army) {
    // stub wings behind the cabin, each with a seven-tube rocket pod under it; a chin turret with its gun; the
    // black exhaust and an IR jammer on top, and a low-visibility serial on the boom
    const ab = VH_geo(),
      OD = 0x3e452d,
      BLK = 0x1c1d1f;
    for (const sx of [-1, 1]) {
      VH_box(ab, OD, 1.25, 0.09, 0.62, sx * 1.62, 1.55, -0.25, 0, 0, sx * -0.08);
      VH_tube(ab, BLK, 0.035, [sx * 1.2, 1.5, -0.2], [sx * 1.2, 1.36, -0.2]);
      VH_cyl(ab, OD, 0.21, 0.21, 1.25, sx * 1.95, 1.3, -0.2, Math.PI / 2, 0, 0, 10);
      VH_cyl(ab, BLK, 0.17, 0.17, 0.03, sx * 1.95, 1.3, 0.43, Math.PI / 2, 0, 0, 10); // the tubes' dark mouths
      VH_cyl(ab, BLK, 0.05, 0.05, 0.25, sx * 1.95, 1.3, -0.95, Math.PI / 2, 0, 0, 6);
      VH_box(ab, BLK, 0.36, 0.3, 0.5, sx * 0.45, 2.85, -0.7); // the engines' exhausts
    }
    VH_ell(ab, BLK, 0.24, 0.22, 0.24, 0, 0.72, 2.15);
    VH_cyl(ab, BLK, 0.035, 0.035, 0.85, 0, 0.66, 2.62, Math.PI / 2, 0, 0, 6);
    VH_cyl(ab, BLK, 0.13, 0.15, 0.3, 0, 3.3, -1.1, 0, 0, 0, 10);
    for (const sx of [-1, 1]) VH_box(ab, 0x15161a, 0.01, 0.18, 0.9, sx * 0.22, 2.1, -3.5);
    G.army = VH_build(ab);
  }
  return (GEO_CACHE[key] = G);
}
function buildHeli(v) {
  const army = !!v.def.army;
  // military paint is flat (it is made not to shine), civil paint glossy
  const paint = new THREE.MeshStandardMaterial({
    color: v.color,
    roughness: army ? 0.82 : 0.3,
    metalness: army ? 0.1 : 0.4,
  });
  v.paint = paint;
  const G = HELI_geo(v);
  VH_mesh(v.vis, G.paint, paint, true);
  VH_mesh(v.vis, G.trim, VH_MAT.trim, true);
  VH_mesh(v.vis, G.glass, VH_MAT.airGlass);
  if (G.crew) {
    v.pilot = VH_mesh(v.vis, G.crew, VH_MAT.gear);
    v.pilot.visible = false;
  }
  v.rotor = new THREE.Group();
  v.rotor.position.set(0, 3.42, 0.5);
  v.rotorBlades = VH_mesh(v.rotor, G.blades, VH_MAT.trim, true);
  v.rotorDisc = new THREE.Mesh(
    G.disc,
    new THREE.MeshBasicMaterial({
      color: 0x18191b,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  v.rotorDisc.position.y = -0.08;
  v.rotor.add(v.rotorDisc);
  v.vis.add(v.rotor);
  v.tailRotor = new THREE.Group();
  v.tailRotor.position.set(0.2, 2.2, -5.75);
  VH_mesh(v.tailRotor, G.tail, VH_MAT.trim, true);
  v.vis.add(v.tailRotor);
  v.navGlow = VH_mesh(v.vis, G.nav, VH_MAT.glowNav);
  v.navGlow.visible = false;
  v.strobe = VH_mesh(v.vis, G.strobe, VH_MAT.glowNav);
  v.strobe.visible = false;
  if (G.police) VH_mesh(v.vis, G.police, VH_MAT.trim, true);
  if (G.army) VH_mesh(v.vis, G.army, VH_MAT.trim, true);
  v.seat = { x: 0.35, y: 1.0, z: 0.9 };
  v.radius = 1.4;
  v.half = 2.2;
}

/* ---------------- vehicle objects ---------------- */
const VEHICLES = [];
const VEH_GROUP = new THREE.Group();
scene.add(VEH_GROUP);
let vehUid = 1;
class Vehicle {
  constructor(id, x, z, h, o) {
    o = o || {};
    this.uid = vehUid++;
    this.id = id;
    this.def = VDEFS[id];
    this.kind = this.def.kind;
    this.color =
      o.color !== undefined
        ? o.color
        : this.def.color !== undefined
          ? this.def.color
          : this.def.kind === 'car'
            ? VH_townPaint()
            : pick(PAINTS);
    this.root = new THREE.Group();
    this.vis = new THREE.Group();
    this.root.add(this.vis);
    this.wheels = [];
    this.steerPivots = [];
    this.brakes = [];
    this.wg = null;
    this.pizza = !!o.pizza; // Tony's scooter carries a delivery box
    if (this.def.tank) buildTank(this);
    else if (this.def.truck) buildTruck(this);
    else if (this.def.fireTruck) buildFireTruck(this);
    else if (this.def.bus) buildBus(this);
    else if (this.def.jet) buildJet(this);
    else
      ({ car: buildCar, bike: buildBike, boat: buildBoat, plane: buildPlane, heli: buildHeli })[this.kind](
        this,
      );
    this.pos = new V3(x, 0, z);
    this.pos.y = this.kind === 'boat' ? WATER_Y : groundAt(x, z);
    this.vel = new V3();
    this.h = h || 0;
    this.q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), this.h);
    this.ctl = { thr: 0, brk: 0, steer: 0, hb: 0, pitch: 0, roll: 0, yaw: 0, up: 0, down: 0 };
    this.spd = 0;
    this.thr = 0;
    this.steer = 0;
    this.vy = 0;
    this.ground = true;
    this.health = 100;
    this.driver = null;
    this.ai = null;
    this.owned = !!o.owned;
    this.mission = !!o.mission;
    this.parked = !!o.parked;
    this.dead = false;
    this.burn = 0;
    this.sink = 0;
    this.sag = 0; // (how far a burnt-out car has sunk onto its rims)
    this.siren = false;
    this.pitchV = 0;
    this.rollV = 0;
    this.rpm = 0;
    this.airT = 0;
    this.lastSkid = null;
    // handling state: yaw rate, smoothed acceleration, body springs (pitch, roll, heave)
    this.yawR = 0;
    this.axS = 0;
    this.susP = 0;
    this.susPV = 0;
    this.susR = 0;
    this.susRV = 0;
    this.heave = 0;
    this.heaveV = 0;
    this.wakeT = 0;
    this.dentSum = 0;
    this.ownGeo = false;
    this.rider = null;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.h;
    VEH_GROUP.add(this.root);
    VEHICLES.push(this);
  }
  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  forward() {
    return new V3(Math.sin(this.h), 0, Math.cos(this.h));
  }
  remove() {
    const i = VEHICLES.indexOf(this);
    if (i >= 0) VEHICLES.splice(i, 1);
    VEH_GROUP.remove(this.root);
    if (this.paint) this.paint.dispose();
    if (this.rotorDisc) this.rotorDisc.material.dispose();
    if (this.blur) this.blur.material.dispose();
    if (this.neon) this.neon.material.dispose();
    VH_dropRider(this);
    if (this.pass) GC_pass(this); // (a crew car's passenger: fort.js)
    VH_undent(this);
    VH_holesFree(this);
  }
  damage(n) {
    if (this.dead || n <= 0) return;
    if (this.def.tank) n *= 0.12; // armour: bullets and knocks barely mark it, shells and bombs do
    if (this.mods && this.mods.arm) n *= 1 - 0.2 * this.mods.arm; // plating from the garage (places.js MOD)
    // never below zero: at zero the engine catches fire and burns down to the explosion
    this.health = Math.max(0, this.health - n);
    if (this.health <= 0 && !this.burn) this.burn = 4;
  }
}

/* ---- hands on the bars and the wheel ----
   v.hold says where they go: on a bike the two grips (they turn with the forks), in a car the rim of the wheel at
   nine and three o'clock, going round with it as it is steered */
const VH_HT = new V3(),
  VH_HA = new V3(),
  VH_HP = new V3(),
  VH_HI = new THREE.Matrix4();
function VH_hands(P, v) {
  const h = v.hold;
  if (!h) return;
  h.o.updateWorldMatrix(true, false);
  P.spine.updateWorldMatrix(true, false);
  VH_HI.copy(P.spine.matrixWorld).invert().multiply(h.o.matrixWorld);
  for (const arm of [P.armL, P.armR]) {
    const s = arm.s;
    if (h.bar) {
      VH_HT.set(s * h.bar[0], h.bar[1], h.bar[2]);
      VH_HA.set(-s, 0, 0);
    } else {
      const a = (s > 0 ? 0.2 : Math.PI - 0.2) - clamp(v.steer || 0, -1, 1) * 0.9,
        c = Math.cos(a) * h.r,
        u = Math.sin(a) * h.r,
        ct = Math.cos(VH_WHEEL_TILT),
        st = Math.sin(VH_WHEEL_TILT);
      VH_HT.set(h.c[0] + c, h.c[1] + u * ct, h.c[2] + u * st);
      VH_HA.set(-Math.sin(a) * s, Math.cos(a) * s * ct, Math.cos(a) * s * st);
    }
    VH_HT.applyMatrix4(VH_HI);
    VH_HA.transformDirection(VH_HI);
    HAND_hold(arm, VH_HT, VH_HA, null, VH_HP.set(s * 0.75, -1, -0.2), 1, h.bar ? 1 : 0.95);
  }
}

/* ---- riders, lights and dents ---- */
// traffic on open bikes gets a real rider; car drivers are a simple stand-in behind tinted glass
function VH_rider(v) {
  const want = v.driver === 'ai' && !v.dead && VEHICLES.includes(v);
  if (want && !v.rider) {
    const P = makePerson(v.driverLook || randomLook());
    P.root.position.set(v.seat.x, v.seat.y, v.seat.z);
    for (let k = 0; k < 4; k++) animPerson(P, 0.5, v.kind === 'bike' ? 'ride' : 'drive', 0);
    v.vis.add(P.root);
    VH_hands(P, v);
    v.rider = P;
  } else if (!want && v.rider) VH_dropRider(v);
}
function VH_dropRider(v) {
  if (!v.rider) return;
  v.vis.remove(v.rider.root);
  disposePerson(v.rider);
  v.rider = null;
}
const VH_GLASS_OK = [VH_MAT.side, VH_MAT.shield],
  VH_GLASS_CRACK = [VH_MAT.crack, VH_MAT.shield];
const VH_hash = (x, y, z) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
// push the body in around a hit (local x, z of the contact, n = direction into the car)
function VH_dent(v, lx, lz, nx, nz, amt) {
  const m = v.bodyMesh;
  if (!m || v.dead || !(amt > 0.004) || v.dentSum > 1.1) return;
  const now = performance.now();
  if (now - (v.dentT || 0) < 120) return;
  v.dentT = now;
  amt = Math.min(amt, 0.15);
  v.dentSum += amt;
  if (!v.ownGeo) {
    m.geometry = m.geometry.clone();
    v.ownGeo = true;
  }
  const a = m.geometry.attributes.position.array,
    R = 0.85,
    y0 = v.def.hgt * 0.42;
  for (let i = 0; i < a.length; i += 3) {
    const dx = a[i] - lx,
      dz = a[i + 2] - lz,
      dy = (a[i + 1] - y0) * 0.8,
      dd = dx * dx + dy * dy + dz * dz;
    if (dd > R * R) continue;
    const k = 1 - Math.sqrt(dd) / R,
      s = k * k * amt * (0.6 + 0.8 * VH_hash(a[i], a[i + 1], a[i + 2]));
    a[i] += nx * s;
    a[i + 2] += nz * s;
    a[i + 1] -= s * 0.3;
  }
  m.geometry.attributes.position.needsUpdate = true;
  VH_smooth(m.geometry, 0.75);
  if (v.dentSum > 0.3 && v.glassMesh) v.glassMesh.material = VH_GLASS_CRACK;
}
/* bullet holes, as they really look. In a car's panel: a small dark hole punched through the steel, its lip pushed
   in, and round it a bright ragged ring of bare metal where the paint has flaked off. In a window: the toughened
   glass crazes into a white star of cracks round a small hole. A vehicle that has been shot gets one small mesh of
   them (the oldest overwritten after VH_HOLE_N), riding with its body; a respray, a repair or a blast clears them */
const VH_HOLE_N = 24;
const VH_HOLE_MAT = new THREE.MeshStandardMaterial({
  map: canvasTex(128, 64, (g) => {
    let sd = 7;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    // the panel: the flaked paint's ragged edge, bare steel inside it, the hole's dark pushed-in lip, the hole
    g.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2,
        r = 10 + rnd() * 6;
      g[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    const st = g.createRadialGradient(32, 32, 4, 32, 32, 15);
    st.addColorStop(0, '#9a9ea3');
    st.addColorStop(1, '#c9cdd1');
    g.fillStyle = st;
    g.fill();
    g.fillStyle = '#3c3e42';
    g.beginPath();
    g.arc(32, 32, 7.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#060606';
    g.beginPath();
    g.arc(32, 32, 5, 0, Math.PI * 2);
    g.fill();
    FX_drawCrack(g, 96, 32, 7); // the window's (effects.js)
  }),
  transparent: true,
  depthWrite: false,
  roughness: 0.45,
  metalness: 0.35,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
});
const VH_holeRC = new THREE.Raycaster(),
  VH_holeO = new THREE.Vector3(),
  VH_holeD = new THREE.Vector3(),
  VH_holeL = new THREE.Vector3(),
  VH_holeA = new THREE.Vector3(),
  VH_holeB = new THREE.Vector3();
// a shot that hit v's box at (hx, hy, hz) going along d: find where it really meets the body or the glass
function VH_bulletHole(v, hx, hy, hz, d, small) {
  if (v.dead || v.def.tank || !v.bodyMesh || !v.vis.visible) return;
  VH_holeO.set(hx - d.x, hy - d.y, hz - d.z); // (from just outside the box, so the first surface is the outside)
  VH_holeRC.set(VH_holeO, VH_holeD.copy(d).normalize());
  VH_holeRC.far = v.def.len + v.def.wid + 1;
  v.vis.updateMatrixWorld(true);
  const tg = v.glassMesh ? [v.bodyMesh, v.glassMesh] : [v.bodyMesh];
  const hit = VH_holeRC.intersectObjects(tg, false)[0];
  if (!hit || !hit.face) return;
  const glass = hit.object === v.glassMesh;
  // into the body's own space (its meshes sit in v.vis untransformed)
  const p = v.vis.worldToLocal(VH_holeL.copy(hit.point));
  const n = hit.face.normal.clone();
  const dl = v.vis.worldToLocal(VH_holeA.copy(hit.point).add(VH_holeD)).sub(p);
  if (n.dot(dl) > 0) n.negate();
  const t = VH_holeB.set(0, 1, 0);
  if (Math.abs(n.y) > 0.9) t.set(1, 0, 0);
  t.cross(n).normalize();
  const b = new THREE.Vector3().crossVectors(n, t);
  const a = Math.random() * 6.283,
    ca = Math.cos(a),
    sa = Math.sin(a),
    hs = glass ? rand(0.12, 0.17) : small ? 0.035 : 0.05;
  const tx = (t.x * ca + b.x * sa) * hs,
    ty = (t.y * ca + b.y * sa) * hs,
    tz = (t.z * ca + b.z * sa) * hs,
    bx = (b.x * ca - t.x * sa) * hs,
    by = (b.y * ca - t.y * sa) * hs,
    bz = (b.z * ca - t.z * sa) * hs;
  let H = v.holes;
  if (!H) {
    const g = new THREE.BufferGeometry(),
      N = VH_HOLE_N,
      idx = new Uint16Array(N * 6);
    for (let i = 0; i < N; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 8), 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, v.def.hgt / 2, 0), v.def.len * 0.6 + 1);
    const m = new THREE.Mesh(g, VH_HOLE_MAT);
    m.renderOrder = 2; // (over the windows, which are see-through too)
    m.visible = v.lodNear !== false;
    v.vis.add(m);
    H = v.holes = { m, g, n: 0 };
  }
  const i = H.n % VH_HOLE_N,
    P = H.g.attributes.position,
    Nm = H.g.attributes.normal,
    U = H.g.attributes.uv;
  const ox = p.x + n.x * 0.006,
    oy = p.y + n.y * 0.006,
    oz = p.z + n.z * 0.006;
  P.setXYZ(i * 4, ox - tx - bx, oy - ty - by, oz - tz - bz);
  P.setXYZ(i * 4 + 1, ox + tx - bx, oy + ty - by, oz + tz - bz);
  P.setXYZ(i * 4 + 2, ox + tx + bx, oy + ty + by, oz + tz + bz);
  P.setXYZ(i * 4 + 3, ox - tx + bx, oy - ty + by, oz - tz + bz);
  const u0 = glass ? 0.5 : 0;
  for (let k = 0; k < 4; k++) Nm.setXYZ(i * 4 + k, n.x, n.y, n.z);
  U.setXY(i * 4, u0, 0);
  U.setXY(i * 4 + 1, u0 + 0.5, 0);
  U.setXY(i * 4 + 2, u0 + 0.5, 1);
  U.setXY(i * 4 + 3, u0, 1);
  P.needsUpdate = Nm.needsUpdate = U.needsUpdate = true;
  H.n++;
  H.g.setDrawRange(0, Math.min(H.n, VH_HOLE_N) * 6);
}
function VH_holesFree(v) {
  if (!v.holes) return;
  v.vis.remove(v.holes.m);
  v.holes.g.dispose();
  v.holes = null;
}
function VH_undent(v) {
  if (!v.ownGeo) return;
  v.bodyMesh.geometry.dispose();
  v.bodyMesh.geometry = v.bodyGeo;
  v.ownGeo = false;
  v.dentSum = 0;
  if (v.glassMesh) v.glassMesh.material = VH_GLASS_OK;
}
// a hit at world offset (px, pz) from the centre, pushing along (nx, nz)
function VH_hitDent(v, px, pz, nx, nz, imp) {
  if (!v.bodyMesh || imp < 6) return;
  const c = Math.cos(v.h),
    s = Math.sin(v.h);
  VH_dent(v, px * c - pz * s, px * s + pz * c, nx * c - nz * s, nx * s + nz * c, (imp - 6) * 0.012);
}

/* ---- boat wakes: foam patches on the water, one mesh for every boat ---- */
const VH_WK_N = MOBILE ? 150 : 260;
const VH_wk = [];
for (let i = 0; i < VH_WK_N; i++) VH_wk.push({ life: 0, drawn: false });
let VH_wkHead = 0,
  VH_wkLive = 0;
const VH_wkPos = new Float32Array(VH_WK_N * 12),
  VH_wkCol = new Float32Array(VH_WK_N * 16);
const VH_WAKE = (() => {
  const g = new THREE.BufferGeometry(),
    uv = new Float32Array(VH_WK_N * 8),
    idx = [];
  for (let i = 0; i < VH_WK_N; i++) {
    uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(VH_wkPos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(VH_wkCol, 4));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  VH_MAT.wake.side = THREE.DoubleSide;
  const m = new THREE.Mesh(g, VH_MAT.wake);
  m.frustumCulled = false;
  m.renderOrder = 2;
  scene.add(m);
  return m;
})();
function VH_wakeAdd(x, z, dx, dz, vx, vz, w, l, grow, life, a) {
  const p = VH_wk[VH_wkHead];
  VH_wkHead = (VH_wkHead + 1) % VH_WK_N;
  // turn and size each patch a little at random so the foam pattern never lines up
  const r = rand(-0.6, 0.6),
    c = Math.cos(r),
    s = Math.sin(r),
    k = rand(0.8, 1.2);
  Object.assign(p, {
    x,
    z,
    dx: dx * c - dz * s,
    dz: dx * s + dz * c,
    vx,
    vz,
    w: w * k,
    l: l * k,
    grow,
    life,
    max: life,
    a,
  });
  VH_wkLive = Math.max(VH_wkLive, 1);
}
function VH_wakeUpdate(dt) {
  if (!VH_wkLive) return;
  let live = 0;
  const y = WATER_Y + 0.04;
  for (let i = 0; i < VH_WK_N; i++) {
    const p = VH_wk[i],
      o = i * 12,
      oc = i * 16;
    if (p.life <= 0) {
      if (p.drawn) {
        for (let k = 0; k < 4; k++) VH_wkCol[oc + k * 4 + 3] = 0;
        p.drawn = false;
      }
      continue;
    }
    live++;
    p.drawn = true;
    p.life -= dt;
    const dr = Math.exp(-0.9 * dt);
    p.vx *= dr;
    p.vz *= dr;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.w += p.grow * dt;
    p.l += p.grow * 0.5 * dt;
    const al = p.a * Math.max(0, p.life / p.max) * Math.min(1, (p.max - p.life) * 5);
    const ax = p.dx * p.l * 0.5,
      az = p.dz * p.l * 0.5,
      sx = -p.dz * p.w * 0.5,
      sz = p.dx * p.w * 0.5;
    VH_wkPos[o] = p.x - sx - ax;
    VH_wkPos[o + 1] = y;
    VH_wkPos[o + 2] = p.z - sz - az;
    VH_wkPos[o + 3] = p.x + sx - ax;
    VH_wkPos[o + 4] = y;
    VH_wkPos[o + 5] = p.z + sz - az;
    VH_wkPos[o + 6] = p.x + sx + ax;
    VH_wkPos[o + 7] = y;
    VH_wkPos[o + 8] = p.z + sz + az;
    VH_wkPos[o + 9] = p.x - sx + ax;
    VH_wkPos[o + 10] = y;
    VH_wkPos[o + 11] = p.z - sz + az;
    for (let k = 0; k < 4; k++) {
      VH_wkCol[oc + k * 4] = VH_wkCol[oc + k * 4 + 1] = VH_wkCol[oc + k * 4 + 2] = 1;
      VH_wkCol[oc + k * 4 + 3] = al;
    }
  }
  VH_wkLive = live;
  VH_WAKE.geometry.attributes.position.needsUpdate = true;
  VH_WAKE.geometry.attributes.color.needsUpdate = true;
}

/* once a frame: lamps for night and braking, stand-in drivers, riders, repairs, wakes */
let VH_last = 0,
  VH_wetBudget = 0; // tyre spray puffs left this frame, for all cars together: the particles are shared
function VH_frame() {
  const now = performance.now(),
    dt = VH_last ? Math.min(0.05, (now - VH_last) / 1000) : 0.016;
  VH_last = now;
  VH_wetBudget = 3;
  EM_frame();
  const night = NIGHTF;
  const dark = night > 0.3 || WEATHER.wet > 0.6;
  const blink = now % 1300 < 90;
  for (const v of VEHICLES) {
    // each car's dirt to its paint (the car you drive picks it up as it goes: places.js CW_update)
    const du = v.paint && v.paint.userData.dirtU;
    if (du) {
      du.value = v.dirt;
    }
    const L = v.lamps;
    if (L && !v.dead) {
      const C = v.ctl;
      const on = dark && (!!v.driver || v.speed > 1) ? 1 : 0;
      const brk = v.driver && ((C.brk > 0 && v.spd > 0.5) || C.hb > 0) ? 1 : 0;
      if (on !== L.on || brk !== L.brk) {
        L.on = on;
        L.brk = brk;
        L.head.material = on ? VH_MAT.headOn : VH_MAT.headOff;
        L.tail.material = brk ? VH_MAT.tailBrake : on ? VH_MAT.tailOn : VH_MAT.tailOff;
        L.glowF.visible = !!on;
        L.glowR.visible = !!(on || brk);
        L.glowR.material = brk ? VH_MAT.glowR : VH_MAT.glowRdim;
      }
    }
    if (v.ghost) v.ghost.visible = v.driver === 'ai' && !v.dead;
    if (v.navGlow) v.navGlow.visible = night > 0.25 && !v.dead;
    if (v.strobe) v.strobe.visible = blink && !v.dead && (!!v.driver || !v.ground);
    if (v.kind === 'bike' || (v.kind === 'boat' && v.def.police) || v.def.fireTruck) VH_rider(v);
    if (v.ownGeo && v.health >= 100) VH_undent(v);
    if (v.holes && v.health >= 100) VH_holesFree(v); // (a respray or a repair)
    // neon under the body: on with the engine, faint by day and bright at night
    if (v.neon) {
      v.neon.visible = !!v.driver && !v.dead;
      v.neon.material.opacity = 0.25 + 0.75 * night;
    }
  }
  VH_wakeUpdate(dt);
}
// the garage's work on a car (places.js MOD): its own copy of the specs, tuned, and the neon
function VH_applyMods(v, m) {
  const base = VDEFS[v.id];
  v.mods = m || null;
  if (!m) v.def = base;
  else {
    const e = m.eng || 0,
      b = m.brk || 0;
    v.def = Object.assign({}, base, {
      accel: base.accel * (1 + 0.12 * e),
      top: base.top * (1 + 0.05 * e),
      brake: base.brake !== undefined ? base.brake * (1 + 0.25 * b) : base.brake,
    });
  }
  VH_neon(v, (m && m.neon) || 0);
}
// a soft-edged pool of light the shape of the car, on the road under it
const VH_NEON_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    img = x.createImageData(64, 64);
  for (let j = 0; j < 64; j++)
    for (let i = 0; i < 64; i++) {
      // distance outside a rounded box in the middle, faded over the edge
      const dx = Math.max(0, Math.abs(i - 31.5) - 14),
        dy = Math.max(0, Math.abs(j - 31.5) - 16),
        dd = Math.hypot(dx, dy) / 16,
        a = Math.max(0, 1 - dd) ** 2 * (dx || dy ? 1 : 0.85);
      const k = (j * 64 + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  x.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
})();
const VH_NEON_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function VH_neon(v, col) {
  if (!col) {
    if (v.neon) {
      v.vis.remove(v.neon);
      v.neon.material.dispose();
      v.neon = null;
    }
    return;
  }
  if (!v.neon) {
    v.neon = new THREE.Mesh(
      VH_NEON_GEO,
      new THREE.MeshBasicMaterial({
        map: VH_NEON_TEX,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        toneMapped: false, // (a lamp's own colour, not dimmed with the scene)
      }),
    );
    // well out past the sills, as a real kit's glow spreads a metre or more over the road
    v.neon.scale.set((v.def.wid || 1.9) + 2.8, 1, (v.def.len || 4.4) + 2.2);
    v.neon.position.y = 0.04;
    v.neon.renderOrder = 2;
    v.vis.add(v.neon);
  }
  v.neon.material.color.setHex(col);
}

/* ---------------- handling ---------------- */
const _p = { x: 0, z: 0 };
const VH_k2 = (v) => (v.kind === 'car' ? (v.def.len * 0.32) ** 2 : 1);
const VH_mass = (v) =>
  v.kind === 'bike'
    ? 0.3
    : v.kind === 'plane'
      ? 2
      : v.kind === 'heli'
        ? 1.6
        : v.kind === 'boat'
          ? 1.2
          : v.def.tank
            ? 9
            : v.def.truck || v.def.fireTruck
              ? 2.6
              : v.def.body === 'van' || v.def.body === 'pickup' || v.def.body === 'suv'
                ? 1.45
                : 1;
function vehWalls(v, dt) {
  // two circles (front, back) against buildings, props and the sea wall for boats
  let worst = 0;
  const f = Math.sin(v.h),
    c = Math.cos(v.h),
    car = v.kind === 'car';
  for (let s = 1; s >= -1; s -= 2) {
    const ox = f * v.half * s,
      oz = c * v.half * s;
    _p.x = v.pos.x + ox;
    _p.z = v.pos.z + oz;
    const hit = collideCircle(_p, v.radius, v.pos.y, v.def.hgt || 1.5);
    if (!hit) continue;
    // lamps and small props get knocked over instead of stopping a fast car
    if (hit.col.lamp && v.speed > 10) {
      removeCol(hit.col);
      emit('spark', _p.x, v.pos.y + 1, _p.z, 0, 3, 0, 6);
      v.vel.multiplyScalar(0.85);
      continue;
    }
    v.pos.x += _p.x - (v.pos.x + ox);
    v.pos.z += _p.z - (v.pos.z + oz);
    // where we touch and how fast that point moves (a spinning car hits harder at one end)
    const px = ox - hit.nx * v.radius,
      pz = oz - hit.nz * v.radius;
    const w = car ? v.yawR : 0;
    const cvx = v.vel.x + w * pz,
      cvz = v.vel.z - w * px;
    const vn = cvx * hit.nx + cvz * hit.nz;
    // a fuel pump driven into hard enough comes apart
    if (hit.col.gas && vn < -8) GAS_hit(hit.col.gas, (-vn - 6) * 8, v !== PL.veh);
    const tx = -hit.nz,
      tz = hit.nx,
      vt = cvx * tx + cvz * tz;
    if (vn < 0) {
      const k2 = VH_k2(v),
        rn = pz * hit.nx - px * hit.nz,
        rt = pz * tx - px * tz;
      const jn = (-vn * 1.25) / (1 + (car ? (rn * rn) / k2 : 0));
      let jt = -vt / (1 + (car ? (rt * rt) / k2 : 0));
      jt = clamp(jt, -0.4 * jn, 0.4 * jn);
      v.vel.x += hit.nx * jn + tx * jt;
      v.vel.z += hit.nz * jn + tz * jt;
      if (car) v.yawR += (rn * jn + rt * jt) / k2;
      else v.h += s * (hit.nx * c - hit.nz * f) * Math.min(0.5, -vn * 0.01);
      worst = Math.max(worst, -vn);
      if (-vn > 4) {
        emit(
          'spark',
          v.pos.x + px,
          v.pos.y + 0.5,
          v.pos.z + pz,
          hit.nx * 3,
          2.5,
          hit.nz * 3,
          Math.min(14, -vn),
        );
        VH_hitDent(v, px, pz, hit.nx, hit.nz, -vn);
        // hard hits also throw dust and a bigger burst of sparks
        if (-vn > 9) FX_crash(v.pos.x + px, v.pos.y + 0.6, v.pos.z + pz, hit.nx, hit.nz, -vn);
      }
    } else if (Math.abs(vt) > 5 && v.kind !== 'boat') {
      // scraping along a wall: friction and a shower of sparks
      const dv = vt * (1 - Math.exp(-1.2 * dt));
      v.vel.x -= tx * dv;
      v.vel.z -= tz * dv;
      if (Math.random() < 0.5)
        emit('spark', v.pos.x + px, v.pos.y + 0.4, v.pos.z + pz, -tx * vt * 0.3, 2, -tz * vt * 0.3, 2);
    }
  }
  if (worst > 3) {
    v.damage((worst - 3) * 2.2);
    if (typeof onCrash === 'function') onCrash(v, worst);
  }
  return worst;
}
// handling constants: tyre grip (x the model's grip), weight transfer, rear grip bias, handbrake grip,
// throttle oversteer, steering reduction with speed and the steering-help angle
const VH_TUNE = {
  grip: 2.7,
  wt: 0.008,
  wtMax: 0.08,
  rear: 1.2,
  hb: 0.3,
  power: 0.3,
  steerDiv: 22,
  assist: 0.2,
};
// tyre force curve: rises with slip, peaks at 1, falls off a little past it (that is what lets a car drift)
function VH_tyre(x) {
  const s = Math.abs(x),
    f = s < 1 ? s * (1.5 - 0.5 * s * s) : 1 - 0.15 * Math.min(1, (s - 1) / 2);
  return x < 0 ? -f : f;
}
function updateCar(v, dt) {
  const d = v.def,
    C = v.ctl,
    bike = v.kind === 'bike';
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h);
  // forward and rightward speed; right is (-cos h, sin h)
  let vF = v.vel.x * sh + v.vel.z * ch,
    vR = -v.vel.x * ch + v.vel.z * sh;
  const wet = WEATHER.wet;
  const drowned = v.sink > 0;
  const live = !v.dead && !drowned;
  let ay = 0;
  v.steer += (C.steer - v.steer) * Math.min(1, dt * 7);
  // burst tyres (a spike strip, traffic.js): the car drags, wanders and grips less
  const fl = v.flats || 0;
  if (fl && v.ground) {
    v.flT = (v.flT || 0) + dt;
    // (an offset the wheel is pulled towards, eased in like the steering itself, so it shakes but averages out)
    v.steer +=
      Math.sin(v.flT * 9.3) *
      0.05 *
      fl *
      Math.min(1, Math.hypot(v.vel.x, v.vel.z) / 15) *
      Math.min(1, dt * 7);
  }
  v.spin = false;
  v.skidding = false;
  if (v.ground && !drowned) {
    const spd = Math.abs(vF);
    let drive = 0,
      resist = 0;
    if (live && C.thr > 0) {
      // power fades towards top speed, with a short dip while the gearbox changes up
      const shifting = typeof UI_ENG !== 'undefined' && UI_ENG.v === v && UI_ENG.shiftT > 0.05;
      drive += d.accel * C.thr * (1 - clamp(vF / d.top, 0, 1) ** 2) * (shifting ? 0.45 : 1) * (1 - 0.13 * fl);
      if (!bike && d.accel >= 12 && C.thr > 0.8 && vF < 6 && vF > -1) v.spin = true;
    }
    if (live && C.brk > 0) {
      if (vF > 0.6) resist += d.brake * C.brk * (1 - wet * 0.2);
      else if (vF > -d.top * 0.3) drive -= d.accel * 0.7 * C.brk;
    }
    if (C.thr <= 0 && C.brk <= 0) resist += d.tank ? 5 : 1.6;
    if (C.hb > 0) resist += bike ? 9 : 6.5;
    resist += 0.0006 * vF * vF;
    if (fl) resist += fl * (0.8 + 0.0035 * vF * vF); // rims and flapping rubber
    const vF0 = vF;
    vF = Math.sign(vF) * Math.max(0, Math.abs(vF) - resist * dt) + drive * dt;
    if (d.tank) {
      // tracks: no sideways slip at all, and it turns on the spot (one track forward, the other back), a bit
      // slower the faster it goes; in reverse the turn goes the way a car's would
      vR *= Math.exp(-12 * dt);
      const dir = vF < -0.5 && C.brk > 0 ? -1 : 1,
        want = live ? v.steer * 0.95 * dir * (1 - 0.4 * clamp(spd / d.top, 0, 1)) : 0;
      v.yawR += (want - v.yawR) * Math.min(1, dt * 5);
      ay = -vF * v.yawR;
    } else if (bike) {
      // bikes follow the front wheel
      const grip = d.grip * (C.hb > 0 ? 0.3 : 1) * (1 - wet * 0.25) * (1 - 0.15 * fl);
      vR *= Math.exp(-grip * dt);
      const sa = (v.steer * d.steer) / (1 + spd / 30);
      v.yawR = (vF * Math.tan(sa)) / (d.len * 0.62);
      // tyres can only hold so much: at speed the turn widens instead of flicking round
      if (spd > 4) v.yawR = clamp(v.yawR, -26 / spd, 26 / spd);
      ay = -vF * v.yawR;
    } else {
      // cars: two axles with tyres that slip. Braking loads the front (sharper turn-in), the handbrake and
      // throttle in a slide unload the rear (drifts), at walking pace it simply follows the wheels.
      const T = VH_TUNE,
        a = d.len * 0.32,
        gF = d.grip * T.grip * (1 - wet * 0.3) * (1 - 0.12 * fl);
      const wt = clamp(-v.axS * T.wt, -T.wtMax, T.wtMax);
      let w = v.yawR;
      let del = (v.steer * d.steer) / (1 + spd / T.steerDiv);
      // steering help: past walking pace the front wheels never turn much beyond the angle of best grip,
      // measured from where the front of the car is actually going (so it also counter-steers a slide)
      if (spd > 6 && C.hb <= 0 && vF > 0) {
        const bf = (vR - a * w) / vF;
        del = clamp(del, -T.assist - bf, T.assist - bf);
      }
      const cd = Math.cos(del),
        sd = Math.sin(del);
      const latF = vF * sd + (vR - a * w) * cd,
        lonF = vF * cd - (vR - a * w) * sd,
        latR = vR + a * w;
      const aF = Math.atan2(latF, Math.max(Math.abs(lonF), 5)),
        aR = Math.atan2(latR, Math.max(spd, 5));
      let rk = C.hb > 0 ? T.hb : v.spin ? 0.75 : T.rear;
      if (live && C.thr > 0 && Math.abs(aR) > 0.12) rk *= 1 - T.power * C.thr * clamp(d.accel / 17, 0, 1);
      const FF = -(0.5 + wt) * gF * VH_tyre(aF / 0.16),
        FR = -(0.5 - wt) * gF * rk * VH_tyre(aR / 0.2);
      vF += FF * sd * dt;
      ay = FF * cd + FR;
      vR += ay * dt;
      w += ((FR - FF * cd) / a) * dt;
      if (spd < 3) {
        const k = spd / 3,
          wK = (vF * Math.tan(del)) / (2 * a);
        w = wK + (w - wK) * k;
        vR *= Math.exp(-(1 - k) * 8 * dt);
      }
      v.yawR = w;
      v.skidding = live && (Math.abs(latR) > 3.2 || Math.abs(latF) > 4.5 || (C.hb > 0 && spd > 6) || v.spin);
    }
    v.h += v.yawR * dt;
    v.axS += ((vF - vF0) / dt - v.axS) * Math.min(1, dt * 6);
    // tyre smoke and skid marks when sliding (not a tank's: its tracks print their own, tank.js)
    if (v.skidding && !d.tank) {
      const bx = v.pos.x - sh * d.len * 0.32,
        bz = v.pos.z - ch * d.len * 0.32,
        hw = d.wid * 0.4;
      if (Math.random() < (v.spin ? 0.8 : 0.5)) emit('tire', bx, v.pos.y + 0.3, bz, 0, 0.5, 0, 1);
      const lx = bx - ch * hw,
        lz = bz + sh * hw,
        rx = bx + ch * hw,
        rz = bz - sh * hw;
      if (v.lastSkid) {
        skid(v.lastSkid[0], v.lastSkid[1], lx, lz, v.pos.y + 0.02, 0.12);
        skid(v.lastSkid[2], v.lastSkid[3], rx, rz, v.pos.y + 0.02, 0.12);
        v.lastSkid[0] = lx;
        v.lastSkid[1] = lz;
        v.lastSkid[2] = rx;
        v.lastSkid[3] = rz;
      } else v.lastSkid = [lx, lz, rx, rz];
    } else v.lastSkid = null;
    // a bare rim on the road at speed throws sparks
    if (fl && spd > 6 && Math.random() < dt * 7 * fl) {
      let k = -1;
      for (let i = 0; i < v.flat.length; i++) if (v.flat[i] && (k < 0 || Math.random() < 0.5)) k = i;
      const pv = v.wheels[k].parent.position;
      emit(
        'spark',
        v.pos.x + pv.x * ch + pv.z * sh,
        v.pos.y + 0.06,
        v.pos.z - pv.x * sh + pv.z * ch,
        -v.vel.x * 0.25 + rand(-1.5, 1.5),
        rand(1, 3),
        -v.vel.z * 0.25 + rand(-1.5, 1.5),
        1,
      );
    }
    // off-road dust
    if (spd > 8 && !onRoad(v.pos.x, v.pos.z) && Math.random() < 0.3) {
      const gx = v.pos.x - sh * d.len * 0.5,
        gz = v.pos.z - ch * d.len * 0.5;
      if (zoneAt(gx, gz) !== 'downtown') emit('dust', gx, v.pos.y + 0.3, gz, 0, 0.5, 0, 1);
    }
    // a wet road: at speed the rear tyres trail a misty plume of spray (only where you can see it)
    if (WEATHER.wet > 0.45 && spd > 6 && Math.random() < Math.min(1, (spd - 6) / 14) * WEATHER.wet) {
      const sx = Math.random() < 0.5 ? -1 : 1,
        hw = d.wid * 0.42,
        bx = v.pos.x - sh * d.len * 0.36 + ch * hw * sx,
        bz = v.pos.z - ch * d.len * 0.36 - sh * hw * sx;
      if (VH_wetBudget > 0 && d2(bx, bz, camera.position.x, camera.position.z) < 60 * 60 && onRoad(bx, bz)) {
        VH_wetBudget--;
        emit('wet', bx, v.pos.y + 0.25, bz, v.vel.x * 0.35, 0.3, v.vel.z * 0.35, 1);
      }
    }
  } else if (drowned) {
    vF *= Math.exp(-3 * dt);
    vR *= Math.exp(-3 * dt);
    v.yawR *= Math.exp(-3 * dt);
  } else {
    // in the air: keep any spin from a hit, slowly
    v.yawR *= Math.exp(-0.8 * dt);
    v.h += v.yawR * dt;
    v.axS *= Math.exp(-4 * dt);
  }
  v.vel.x = sh * vF - ch * vR;
  v.vel.z = ch * vF + sh * vR;
  v.spd = vF;
  const oldG = groundAt(v.pos.x, v.pos.z, v.pos.y + 0.3);
  v.pos.x += v.vel.x * dt;
  v.pos.z += v.vel.z * dt;
  vehWalls(v, dt);
  // vertical: follow the ground, fly off ramps, land
  const g = groundAt(v.pos.x, v.pos.z, v.pos.y + 0.5);
  const inWater = isWater(v.pos.x, v.pos.z);
  if (inWater) {
    v.ground = false;
    v.vy -= GRAV * dt;
    v.pos.y += v.vy * dt;
    if (v.pos.y < WATER_Y - 0.2) {
      if (!v.sink) {
        v.sink = 0.01;
        emit('spray', v.pos.x, WATER_Y, v.pos.z, 0, 5, 0, 20);
        if (typeof sfx === 'function') sfx('splash');
      }
      v.vy = Math.max(v.vy, -1.2);
      v.sink += dt;
      if (v.pos.y < WATER_Y - 3) v.pos.y = WATER_Y - 3;
    }
  } else if (v.ground) {
    if (g < v.pos.y - 0.35) {
      // ground dropped away: launch with the ramp's vertical speed
      v.ground = false;
      v.airT = 0;
    } else {
      // kerbs and bumps kick the body on its springs
      if (!bike && Math.abs(g - v.pos.y) > 0.03) v.heaveV -= (g - v.pos.y) * 9;
      v.vy = (g - v.pos.y) / Math.max(dt, 1e-3);
      if (v.vy < 0) v.vy = 0;
      v.pos.y = g;
      if (g > oldG + 0.02) v.launchVy = (g - oldG) / dt;
      else v.launchVy = 0;
    }
  }
  if (!v.ground && !inWater) {
    if (v.airT === 0 && v.launchVy) v.vy = v.launchVy * 0.9;
    v.airT += dt;
    v.vy -= GRAV * dt;
    v.pos.y += v.vy * dt;
    if (v.pos.y <= g) {
      const impact = -v.vy;
      v.pos.y = g;
      v.vy = 0;
      v.ground = true;
      v.heaveV -= Math.min(impact, 20) * 0.1;
      v.susPV += clamp(-v.pitchV, -0.4, 0.4) * 3;
      if (impact > 9) {
        v.damage((impact - 9) * 2);
        emit('dust', v.pos.x, g + 0.3, v.pos.z, 0, 1, 0, 8);
        if (impact > 14) emit('spark', v.pos.x, g + 0.2, v.pos.z, 0, 2, 0, 8);
        if (typeof sfx === 'function') sfx('thud');
      }
      if (typeof onLanding === 'function') onLanding(v, v.airT);
      v.airT = 0;
    }
  }
  // attitude: the slope under the car (nose up or down in the air), lean for bikes
  let tp;
  if (!v.ground) tp = clamp(-v.vy * 0.03, -0.4, 0.4);
  else {
    const gf = groundAt(v.pos.x + sh * d.len * 0.4, v.pos.z + ch * d.len * 0.4),
      gb = groundAt(v.pos.x - sh * d.len * 0.4, v.pos.z - ch * d.len * 0.4);
    tp = -Math.atan2(gf - gb, d.len * 0.8);
  }
  if (bike) {
    tp += clamp(-v.axS * 0.004, -0.05, 0.05);
    // a little wheelie when the big bike launches hard
    if (live && v.ground && C.thr > 0.9 && d.accel > 12 && vF > 1 && vF < 13) tp -= 0.1 * (1 - vF / 13);
    const lean = -Math.atan(clamp((vF * v.yawR) / 9.8, -1.1, 1.1)) * 0.85;
    const parked = !v.driver && Math.abs(vF) < 0.5;
    if (v.stand) v.stand.visible = parked;
    const tr = parked ? -0.14 : v.ground ? lean : v.rollV;
    v.rollV += (tr - v.rollV) * Math.min(1, dt * 5);
  } else {
    // body on its springs: squat and dive, roll in corners, settle after bumps
    const tP = clamp(-v.axS * 0.0045, -0.065, 0.065),
      tR = v.ground ? clamp(-ay * 0.0032, -0.075, 0.075) : 0;
    v.susPV += ((tP - v.susP) * 140 - v.susPV * 13) * dt;
    v.susP += v.susPV * dt;
    v.susRV += ((tR - v.susR) * 110 - v.susRV * 11) * dt;
    v.susR += v.susRV * dt;
    v.heaveV += (-v.heave * 170 - v.heaveV * 15) * dt;
    v.heave = clamp(v.heave + v.heaveV * dt, -0.14, 0.12);
    if (v.wg) v.wg.position.y += ((v.ground ? 0 : -0.07) - v.wg.position.y) * Math.min(1, dt * 10);
  }
  v.pitchV += (tp - v.pitchV) * Math.min(1, dt * 8);
  const roll = (vF * dt) / (d.wr || 0.3);
  for (let k = 0; k < v.wheels.length; k++) {
    // the handbrake locks the rear wheels, launches spin them up
    if (C.hb > 0 && (bike ? k === 1 : k >= 2)) continue;
    v.wheels[k].rotation.x += roll + (v.spin && (bike ? k === 1 : k >= 2) ? 30 * dt : 0);
  }
  for (const p of v.steerPivots) p.rotation.y = v.steer * d.steer * 0.8;
  v.rpm = clamp(Math.abs(vF) / d.top, 0, 1);
}

/* ---- boats ride a gentle swell; the sea mesh is flat, so the waves are kept small ---- */
function VH_wave(x, z, t) {
  const ch = FX_WATER_U.fxChop.value;
  const A = 0.05 + ch * 0.25;
  return (
    A *
    (Math.sin(x * 0.37 + t * 1.3) * 0.6 +
      Math.sin(z * 0.29 - t * 1.05 + 1.7) * 0.5 +
      Math.sin((x + z) * 0.53 + t * 1.9) * 0.25)
  );
}
function updateBoat(v, dt, t) {
  const d = v.def,
    C = v.ctl,
    ski = d.body === 'jetski';
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h);
  let vF = v.vel.x * sh + v.vel.z * ch,
    vR = -v.vel.x * ch + v.vel.z * sh;
  // only a hull in the water can push or turn
  const inW = v.pos.y < (v.waterY || WATER_Y) + 0.3;
  if (!v.dead && inW) {
    if (C.thr > 0) vF += d.accel * C.thr * (1 - clamp(vF / d.top, 0, 1) ** 2) * dt;
    if (C.brk > 0) vF = Math.max(-d.top * 0.25, vF - d.accel * 0.8 * C.brk * dt);
  }
  // water drag grows with speed; off the throttle the hull settles quickly
  vF -= vF * Math.abs(vF) * (inW ? 0.0005 : 0.0001) * dt;
  if (C.thr <= 0 || v.dead) vF *= Math.exp(-(inW ? 0.45 : 0.05) * dt);
  vR *= Math.exp(-(inW ? d.grip : 0.2) * dt);
  v.steer += (C.steer - v.steer) * Math.min(1, dt * 5);
  v.yawR = v.steer * d.steer * clamp(vF / 8, -1, 1) * (inW ? 1 : 0.2);
  v.h += v.yawR * dt;
  v.vel.x = sh * vF - ch * vR;
  v.vel.z = ch * vF + sh * vR;
  v.spd = vF;
  const nx = v.pos.x + v.vel.x * dt,
    nz = v.pos.z + v.vel.z * dt;
  // the shore and piers stop boats
  const fx = nx + sh * d.len * 0.45,
    fz = nz + ch * d.len * 0.45;
  if (!isWater(fx, fz) || !isWater(nx, nz)) {
    const imp = Math.abs(vF);
    v.vel.multiplyScalar(-0.2);
    if (imp > 6) {
      v.damage(imp);
      emit('spray', fx, WATER_Y + 0.3, fz, 0, 3, 0, 8);
      if (typeof onCrash === 'function') onCrash(v, imp);
    }
  } else {
    v.pos.x = nx;
    v.pos.z = nz;
  }
  vehWalls(v, dt);
  // ride the swell: a spring towards the surface; gravity is the most it can pull down, so at speed
  // the hull skips off crests and slaps back
  const plane = clamp(vF / d.top, 0, 1);
  const hb = d.len * 0.38,
    hw = d.wid * 0.38;
  const x = v.pos.x,
    z = v.pos.z;
  const wF = VH_wave(x + sh * hb, z + ch * hb, t),
    wB = VH_wave(x - sh * hb, z - ch * hb, t),
    wL = VH_wave(x + ch * hw, z - sh * hw, t),
    wR = VH_wave(x - ch * hw, z + sh * hw, t);
  const surf = WATER_Y + (wF + wB + wL + wR) * 0.25;
  v.waterY = surf;
  const target = surf - 0.15 + plane * 0.28;
  let acc = (target - v.pos.y) * 55 - v.vy * 8;
  if (acc < -GRAV) acc = -GRAV;
  const fall = v.vy;
  v.vy += acc * dt;
  v.pos.y += v.vy * dt;
  if (v.pos.y < target - 0.4) {
    v.pos.y = target - 0.4;
    v.vy = Math.max(v.vy, 0);
  }
  if (fall < -2.5 && v.pos.y < target + 0.05) {
    if (!v.slap) emit('spray', x + sh * hb * 0.5, WATER_Y + 0.2, z + ch * hb * 0.5, 0, 3, 0, 10);
    v.slap = true;
  } else if (v.pos.y > target + 0.15) v.slap = false;
  const tp =
    -Math.atan2(wF - wB, 2 * hb) -
    plane * 0.1 -
    C.thr * 0.05 * (1 - plane) -
    clamp(v.vy * 0.025, -0.12, 0.12);
  const tr = Math.atan2(wL - wR, 2 * hw) - v.steer * plane * (ski ? 0.4 : 0.25);
  v.pitchV += (tp - v.pitchV) * Math.min(1, dt * 4);
  v.rollV += (tr - v.rollV) * Math.min(1, dt * 3.5);
  if (Math.abs(vF) > 3 && inW && Math.random() < 0.7) {
    emit(
      'spray',
      x - sh * d.len * 0.5,
      WATER_Y + 0.2,
      z - ch * d.len * 0.5,
      -sh * 2 + rand(-1, 1),
      2 + plane * 3,
      -ch * 2 + rand(-1, 1),
      1,
    );
    if (plane > 0.4) {
      const s = Math.random() < 0.5 ? 1 : -1;
      emit(
        'spray',
        x - s * ch * d.wid * 0.5,
        WATER_Y + 0.1,
        z + s * sh * d.wid * 0.5,
        -s * ch * 3,
        2,
        s * sh * 3,
        1,
      );
    }
  }
  // the wake: churned water straight behind and two arms spreading out in a V
  v.wakeT -= dt;
  if (v.wakeT <= 0 && v.speed > 1.5 && inW) {
    v.wakeT = 0.07;
    const sp = v.speed,
      sx = x - sh * d.len * 0.5,
      sz = z - ch * d.len * 0.5,
      out = Math.min(7, sp * 0.33);
    VH_wakeAdd(sx, sz, sh, ch, 0, 0, d.wid * 0.8, 1.4 + sp * 0.06, 0.5, 2.2 + plane * 2, 0.85);
    for (let s = -1; s <= 1; s += 2)
      VH_wakeAdd(
        sx + s * ch * d.wid * 0.45,
        sz - s * sh * d.wid * 0.45,
        sh,
        ch,
        s * ch * out,
        -s * sh * out,
        0.7,
        1.2 + sp * 0.05,
        0.35,
        3 + plane * 2,
        0.6,
      );
  }
  v.rpm = clamp(Math.abs(vF) / d.top, 0, 1);
  v.ground = true;
}
const _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _f = new V3(),
  _u = new V3(),
  _r = new V3();
function updatePlane(v, dt) {
  const d = v.def,
    C = v.ctl;
  if (v.dead) v.thr = 0;
  else if (v.driver) v.thr = clamp(v.thr + (C.up - C.down) * 0.45 * dt, 0, 1);
  else v.thr = Math.max(0, v.thr - dt * 0.6); // nobody at the controls: the engine winds down
  _f.set(0, 0, 1).applyQuaternion(v.q);
  _u.set(0, 1, 0).applyQuaternion(v.q);
  _r.set(-1, 0, 0).applyQuaternion(v.q);
  const drag = (d.drag || 0.0019) * v.spd * v.spd + (v.ground ? 0.4 : 0);
  v.spd += (d.thrust * v.thr - drag - GRAV * _f.y * 0.85) * dt;
  if (v.ground && v.thr < 0.05) v.spd -= Math.min(v.spd, 6 * dt);
  if (v.ground && C.brk > 0) v.spd -= Math.min(v.spd, 12 * dt);
  if (v.ground && v.dead) v.spd -= Math.min(v.spd, 30 * dt); // a wreck grinds to a stop
  v.spd = Math.max(0, v.spd);
  // a wreck has no lift left: it noses over and falls (one shot down kept gliding on, level, for kilometres)
  const lift = v.dead ? 0 : clamp((v.spd - d.stall + 4) / 10, 0, 1);
  const eff = clamp(v.spd / (d.stall * 1.1), 0.1, 1);
  if (!v.ground) {
    _q.setFromEuler(
      _e.set(
        -C.pitch * 1.1 * (d.pitchK || 1) * eff * dt,
        -C.yaw * 0.5 * eff * dt,
        C.roll * 2.0 * (d.rollK || 1) * eff * dt,
        'YXZ',
      ),
    );
    v.q.multiply(_q);
    // banked turn and a gentle pull back towards level
    _q.setFromAxisAngle(UPV, _r.y * 0.85 * lift * dt);
    v.q.premultiply(_q);
    if (Math.abs(C.roll) < 0.1) {
      _q.setFromAxisAngle(_f, _r.y * 0.6 * dt);
      v.q.premultiply(_q);
    }
    // stalled: the nose drops on its own
    if (lift < 0.6 && _f.y > -0.6) {
      _q.setFromAxisAngle(_r, -(0.6 - lift) * 0.9 * dt);
      v.q.premultiply(_q);
    }
    /* trimmed for a flying speed, as a real light plane is: with the stick let go and the power down it lowers
       its nose to keep its speed and glides, instead of hanging level, slowing into a stall and dropping out of
       the sky (doing what the instructor asks, 'throttle down', crashed you short of the runway) */
    const trim = d.stall + 7;
    if (Math.abs(C.pitch) < 0.1 && v.spd < trim) {
      // a glide a little steeper the slower it is: about 2 degrees just under the trimmed speed, 7 near a stall
      const want = -Math.min(0.12, 0.03 + (trim - v.spd) * 0.012);
      if (_f.y > want) {
        _q.setFromAxisAngle(_r, -Math.min(0.25, (_f.y - want) * 2) * dt);
        v.q.premultiply(_q);
      }
    }
    /* near the ground the air under the wing cushions it (ground effect) and you round out: unless you push
       the nose down, the descent eases off to a gentle touchdown rather than a crash. It only slows the sink,
       towards about 0.7 m/s at the wheels; it never lifts the nose into a climb that floats you down the runway */
    const agl = v.pos.y - (isWater(v.pos.x, v.pos.z) ? WATER_Y : groundAt(v.pos.x, v.pos.z, v.pos.y));
    const near = clamp(1 - agl / 7, 0, 1);
    const wantVy = -(0.5 + agl * 0.35);
    if (near > 0 && C.pitch > -0.1 && v.vel.y < wantVy && v.spd > d.stall - 6) {
      _q.setFromAxisAngle(_r, Math.min(0.6, (wantVy - v.vel.y) * 0.3) * dt);
      v.q.premultiply(_q);
    }
    v.q.normalize();
    v.sinkV = (v.sinkV || 0) + ((1 - lift) * 14 * (1 - near * 0.6) - (v.sinkV || 0)) * Math.min(1, dt * 1.2);
  } else {
    v.sinkV = 0;
    // taxi steering on the ground, rotate (pull up) above take-off speed
    const yawIn = clamp(C.yaw + C.roll, -1, 1);
    v.h += -yawIn * 0.9 * clamp(v.spd / 10, 0, 1) * dt * (v.spd < 30 ? 1 : 0.3);
    const pitchUp = v.spd > d.stall + 2 ? Math.max(0, C.pitch) * 0.18 : 0;
    v.q.setFromEuler(_e.set(-pitchUp, v.h, 0, 'YXZ'));
  }
  _f.set(0, 0, 1).applyQuaternion(v.q);
  v.vel.copy(_f).multiplyScalar(v.spd);
  v.vel.y -= v.sinkV;
  v.pos.addScaledVector(v.vel, dt);
  // heading (for the minimap and camera) from the nose
  v.h = Math.atan2(_f.x, _f.z);
  const g = groundAt(v.pos.x, v.pos.z, v.pos.y);
  const water = isWater(v.pos.x, v.pos.z);
  // a wreck in the sea settles and goes under (it skated on along the top of the water)
  if (water && v.dead && v.ground) {
    v.sinkW = Math.min(5, (v.sinkW || 0) + dt * 0.7);
    v.spd -= Math.min(v.spd, 25 * dt);
  }
  const gy = water ? WATER_Y - (v.sinkW || 0) : g;
  if (v.pos.y <= gy + 0.02) {
    _u.set(0, 1, 0).applyQuaternion(v.q);
    const hard = v.vel.y < -7 || _u.y < 0.8 || _f.y < -0.25 || water;
    if (!v.ground && hard && !v.dead) {
      v.damage(200);
      v.burn = Math.min(v.burn || 0.01, 0.01);
      v.crash = true; // flown into the ground: no time to eject
    }
    if (!v.ground && !hard && v.spd > 10) emit('tire', v.pos.x, gy + 0.3, v.pos.z, 0, 0.5, 0, 4);
    // a wreck coming down from the sky goes up again where it hits
    if (!v.ground && v.dead && !v.wreckDown && v.spd > 15) {
      v.wreckDown = true;
      explode(v.pos.x, gy, v.pos.z, 0.8);
      if (water) emit('spray', v.pos.x, WATER_Y + 0.2, v.pos.z, 0, 7, 0, 24);
    }
    v.pos.y = gy;
    if (!v.ground) v.h = Math.atan2(_f.x, _f.z);
    v.ground = true;
  } else if (v.ground && (v.vel.y > 0.5 || v.pos.y > gy + 0.3)) v.ground = false;
  // hitting a building at speed is fatal
  if (!v.ground || v.spd > 8) {
    _p.x = v.pos.x;
    _p.z = v.pos.z;
    const hit = collideCircle(_p, 4.5, v.pos.y, 2.5);
    if (hit) {
      if (v.spd > 14 && !v.dead) (v.damage(200), (v.burn = 0.01), (v.crash = true));
      emit('spark', v.pos.x - hit.nx * 4, v.pos.y + 1.5, v.pos.z - hit.nz * 4, hit.nx * 3, 2, hit.nz * 3, 10);
      v.pos.x = _p.x;
      v.pos.z = _p.z;
      v.spd *= 0.3;
    }
  }
  v.root.quaternion.copy(v.q);
  // propeller (a blur disc takes over at high revs), control surfaces follow the stick
  if (v.prop) v.prop.rotation.z += (5 + v.thr * 60) * dt;
  if (v.blur) {
    v.blur.material.opacity = clamp((v.thr - 0.15) * 0.45, 0, 0.3);
    v.propBlades.visible = v.thr < 0.55;
  }
  if (v.ail) {
    v.ail[0].rotation.x = -C.roll * 0.35;
    v.ail[1].rotation.x = C.roll * 0.35;
    v.elev.rotation.x = C.pitch * 0.35;
    v.rud.rotation.y = C.yaw * 0.4;
  }
  if (v.ground) for (const w of v.wheels) w.rotation.x += (v.spd * dt) / 0.3;
  v.rpm = v.thr;
}
const UPV = new V3(0, 1, 0);
function updateHeli(v, dt) {
  const C = v.ctl;
  if (v.pilot) v.pilot.visible = v.driver === 'ai' && !v.dead;
  // the engine runs only with a pilot aboard: it spools up when you get in and winds down when you leave (it
  // used to start by itself, so a delivered or parked helicopter sat on its pad at full power throwing up dust,
  // and one you jumped out of hovered on with nobody in it). Without a pilot it comes down hard
  const on = !v.dead && !!v.driver;
  v.thr = clamp((v.thr || 0) + ((on ? 1 : 0) - (v.thr || 0)) * dt * (on ? 0.5 : 0.3), 0, 1);
  const pow = v.thr;
  const wantVy = (C.up - C.down) * 9 * pow - (1 - pow) * (on ? 6 : 16);
  v.vy += (wantVy - v.vy) * Math.min(1, dt * 1.8);
  // tilt the rotor to move
  const tp = C.thr - C.brk;
  v.pitchV += (tp * 0.32 - v.pitchV) * Math.min(1, dt * 3);
  v.rollV += (C.steer * (0.05 + 0.25 * clamp(v.speed / 15, 0, 1)) - v.rollV) * Math.min(1, dt * 3);
  if (!v.ground || v.vy > 0.5) {
    const f0 = Math.sin(v.h),
      f1 = Math.cos(v.h);
    v.vel.x += f0 * v.pitchV * 38 * dt;
    v.vel.z += f1 * v.pitchV * 38 * dt;
    const dh = -C.steer * 1.4 * dt;
    v.h += dh;
    // a banked turn carries the speed round with the nose
    const k = dh * clamp(Math.hypot(v.vel.x, v.vel.z) / 15, 0, 1) * 0.85,
      kc = Math.cos(k),
      ks = Math.sin(k),
      vx = v.vel.x;
    v.vel.x = vx * kc + v.vel.z * ks;
    v.vel.z = v.vel.z * kc - vx * ks;
  }
  v.vel.x *= Math.exp(-0.55 * dt);
  v.vel.z *= Math.exp(-0.55 * dt);
  v.pos.x += v.vel.x * dt;
  v.pos.z += v.vel.z * dt;
  v.pos.y += v.vy * dt;
  _p.x = v.pos.x;
  _p.z = v.pos.z;
  const hit = collideCircle(_p, 4.8, v.pos.y, 3);
  if (hit) {
    const imp = Math.hypot(v.vel.x, v.vel.z);
    v.pos.x = _p.x;
    v.pos.z = _p.z;
    v.vel.multiplyScalar(-0.3);
    if (imp > 9) v.damage(imp * 4);
    if (imp > 3) emit('spark', v.pos.x - hit.nx * 4.8, v.pos.y + 3.4, v.pos.z - hit.nz * 4.8, 0, 3, 0, 12);
  }
  const water = isWater(v.pos.x, v.pos.z);
  const g = water ? WATER_Y : groundAt(v.pos.x, v.pos.z, v.pos.y);
  if (v.pos.y <= g) {
    if (v.vy < -9 && !v.dead) v.damage(150);
    v.pos.y = g;
    v.vy = Math.max(0, v.vy);
    v.ground = true;
    v.vel.multiplyScalar(Math.exp(-4 * dt));
    if (water && !v.dead) v.damage(200);
  } else v.ground = false;
  v.pos.y = Math.min(v.pos.y, 900);
  // downwash kicks up dust or spray close to the ground
  const alt = v.pos.y - g;
  if (pow > 0.5 && alt < 14 && Math.random() < 0.4 * (1 - alt / 14)) {
    const a = Math.random() * Math.PI * 2,
      rr = 2.5 + Math.random() * 4;
    emit(
      water ? 'spray' : 'dust',
      v.pos.x + Math.cos(a) * rr,
      g + 0.2,
      v.pos.z + Math.sin(a) * rr,
      Math.cos(a) * 7,
      water ? 2 : 0.6,
      Math.sin(a) * 7,
      1,
    );
  }
  // the blades coast down to a stop with the engine
  v.rotor.rotation.y += pow * 32 * dt;
  v.tailRotor.rotation.x += pow * 46 * dt;
  if (v.rotorDisc) v.rotorDisc.material.opacity = clamp((pow - 0.3) * 0.32, 0, 0.2);
  v.rpm = pow * (0.6 + Math.abs(C.up - C.down) * 0.4);
  if (v.ground && v.vy < 1) v.pitchV *= Math.exp(-6 * dt);
}

function updateVehicle(v, dt, t) {
  if (v.kind === 'plane') {
    if (v.ai && v.ai.fighter && !v.dead) FTR_fly(v, dt);
    else updatePlane(v, dt);
    if (v.def.jet) JET_tick(v, dt);
    v.root.position.copy(v.pos);
  } else {
    if (v.kind === 'boat') updateBoat(v, dt, t);
    else if (v.kind === 'heli') updateHeli(v, dt);
    else updateCar(v, dt);
    if (v.def.tank) TANK_tick(v, dt);
    v.root.position.copy(v.pos);
    v.root.rotation.set(0, v.h, 0);
    if (v.wg) {
      v.vis.rotation.set(v.pitchV + v.susP, 0, v.rollV + v.susR);
      v.vis.position.y = v.heave - v.sag; // (a burnt-out car sits down on its rims)
      v.wg.rotation.x = v.pitchV;
    } else if (v.def.tank) {
      // on its torsion bars: rocks back when it fires, and rides up over a car it has flattened
      v.vis.rotation.set(v.pitchV + v.susP, 0, v.rollV + v.susR);
      v.vis.position.y = v.heave * 0.5 + v.tk.lift;
    } else v.vis.rotation.set(v.pitchV, 0, v.rollV);
  }
  // damage: steam, then smoke, then fire and an explosion
  if (!v.dead) {
    const L = (v.def.len || 3) * 0.35,
      fx = v.pos.x + Math.sin(v.h) * L,
      fz = v.pos.z + Math.cos(v.h) * L;
    if (v.health < 35 && Math.random() < 0.3)
      emit(v.health < 15 ? 'black' : 'smoke', fx, v.pos.y + 1.2, fz, 0, 1.5, 0, 1);
    else if (v.health < 60 && Math.random() < 0.06) emit('exhaust', fx, v.pos.y + 1, fz, 0, 1.2, 0, 1);
    if (v.burn > 0) {
      // yours: say so, loud and plain (the fire alone was easy to miss behind the car on a phone, and four
      // seconds later it went up with you still inside)
      if (v === PL.veh && !v.burnWarned && v.burn > 1) {
        v.burnWarned = true;
        const what = v.kind === 'bike' ? 'bike' : v.kind === 'car' ? 'car' : v.def.jet ? 'jet' : v.def.name;
        const out = v.def.jet && !v.ground ? 'eject' : 'get out';
        toast(`Your ${what} is on fire! ${MOBILE ? `Tap IN/OUT to ${out}!` : `Press F to ${out}!`}`, 3200);
        sfx('error');
      }
      v.burn -= dt;
      emit('fire', v.pos.x, v.pos.y + 1.2, v.pos.z, 0, 2, 0, 1);
      if (v.burn <= 0) blowUp(v);
    }
  }
  // the player's healthy car puffs from the tailpipe when floored from slow (and on start, see enterVehicle),
  // so pulling away has some life at the back (only damaged cars smoked before)
  if (v === PL.veh && v.kind === 'car' && !v.dead && v.health >= 60 && v.ctl.thr > 0.6) {
    const vF = Math.abs(v.vel.x * Math.sin(v.h) + v.vel.z * Math.cos(v.h));
    if (vF < 9 && Math.random() < dt * 30 * (1 - vF / 9)) VH_puff(v, 1);
  }
  if (v.lightbar && v.siren) {
    const on = Math.floor(t * 6) % 2;
    v.lightbar[0].material = on ? VMAT.red : VMAT.off;
    v.lightbar[1].material = on ? VMAT.off : VMAT.blue;
    EM_glow(v, on ? 'r' : 'b', v.lightbar[on ? 0 : 1].position);
  } else if (v.lightbar && v.em) EM_glow(v, null);
  if (v.medLights) {
    const on = v.siren && !v.dead ? Math.floor(t * 5) % 2 : -1,
      fast = Math.floor(t * 11) % 2;
    let lit = null,
      n = 0;
    EM_P.set(0, 0, 0);
    for (const L of v.medLights) {
      const is = on >= 0 && (L.ph === 2 ? fast === 1 : L.ph === on);
      L.m.material = is ? L.lit : L.lit === VMAT.red ? VMAT.lensR : VMAT.lensW;
      if (!is) continue;
      if (lit !== 'r') lit = L.lit === VMAT.red ? 'r' : 'w';
      EM_P.add(L.m.position);
      n++;
    }
    if (lit || v.em) EM_glow(v, lit, n ? EM_P.divideScalar(n) : null);
  }
}
/* emergency lights after dark: the flashing lamps throw their colour round the vehicle, a wash of red, blue or
   white over the road that swaps sides with the lit lamps, and a glare round them. Two quads a vehicle, only
   while the siren is on near you at dusk or darker (EM_frame sets how strong, from the light and the wet) */
const EM_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  EM_P = new THREE.Vector3(),
  EM_MAT = {};
for (const [k, c] of [
  ['r', 0xff2a18],
  ['b', 0x2f62ff],
  ['w', 0xfff2e2],
]) {
  EM_MAT[k] = new THREE.MeshBasicMaterial({
    map: TX.pool,
    color: c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  // brighter than full: thrown light reads on a dark street only well over the base colour
  EM_MAT[k].color.multiplyScalar(k === 'w' ? 1.4 : 2.6);
  EM_MAT['h' + k] = new THREE.SpriteMaterial({
    map: TX.glow,
    color: c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}
let EM_K = 0;
function EM_frame() {
  EM_K = clamp((NIGHTF - 0.12) / 0.45, 0, 1);
  const wet = 1 + (WEATHER.wet || 0) * 0.6;
  for (const k of ['r', 'b', 'w']) {
    EM_MAT[k].opacity = (k === 'w' ? 0.45 : 0.75) * EM_K * wet;
    EM_MAT['h' + k].opacity = EM_K;
  }
}
function EM_glow(v, k, P) {
  let G = v.em;
  const show =
    !!k &&
    !!P &&
    EM_K > 0 &&
    !v.dead &&
    d2(v.pos.x, v.pos.z, camera.position.x, camera.position.z) < 220 * 220;
  if (!show) {
    if (G) G.w.visible = G.h.visible = false;
    return;
  }
  if (!G) {
    G = v.em = { w: new THREE.Mesh(EM_GEO, EM_MAT.r), h: new THREE.Sprite(EM_MAT.hr) };
    const s = v.def.fireTruck ? 17 : v.def.medic ? 14 : v.kind === 'boat' ? 10 : 12;
    G.w.scale.set(s, 1, s * 1.2);
    G.w.position.y = 0.09;
    G.w.renderOrder = 1;
    G.h.scale.setScalar(v.def.fireTruck ? 4.2 : 3.4);
    v.root.add(G.w);
    v.vis.add(G.h);
  }
  G.w.visible = G.h.visible = true;
  G.w.material = EM_MAT[k];
  G.h.material = EM_MAT['h' + k];
  // the glare on the lit lamps, and the wash leaning out to their side
  G.h.position.set(P.x, P.y + 0.12, P.z);
  G.w.position.x = P.x * 3;
  G.w.position.z = P.z * 0.5;
}
/* a puff of exhaust from the tailpipe (rear, a little off centre, like the chrome pipe the builder adds) */
function VH_puff(v, n) {
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h);
  const lx = -v.def.wid * 0.26,
    lz = -(v.def.len / 2 + 0.15);
  emit(
    'puff',
    v.pos.x + lx * ch + lz * sh,
    v.pos.y + 0.32,
    v.pos.z - lx * sh + lz * ch,
    v.vel.x * 0.5 - sh * 1.4,
    0.25,
    v.vel.z * 0.5 - ch * 1.4,
    n,
  );
}
// quiet: a car already burnt out where it stands (a fire call's), with no blast round it
function blowUp(v, quiet) {
  v.dead = true;
  v.health = 0;
  if (!quiet) explode(v.pos.x, v.pos.y, v.pos.z);
  VH_dropRider(v);
  if (v.lamps) {
    v.lamps.glowF.visible = v.lamps.glowR.visible = false;
    v.lamps = null;
  }
  for (const k of ['ghost', 'navGlow', 'strobe', 'blur', 'rotorDisc']) if (v[k]) v[k].visible = false;
  // char the vehicle, but not whoever is still sitting in it
  const people = typeof PL !== 'undefined' && PL.P && PL.P.root.parent === v.vis ? [PL.P.root] : [];
  for (const p of people) v.vis.remove(p);
  VH_holesFree(v);
  // the glass is gone (its openings show the burnt black cab); the vertex-coloured fittings keep their light and
  // dark so the rims and chrome rust while the rubber and plastic char; the rest is the burnt body
  const glassy = (mt) =>
    mt === VMAT.glass || mt === VH_MAT.side || mt === VH_MAT.shield || mt === VH_MAT.airGlass;
  v.vis.traverse((m) => {
    if (!m.isMesh) return;
    const mt = m.material,
      first = Array.isArray(mt) ? mt[0] : mt;
    m.material = glassy(first) ? VMAT.wreckHole : first && first.vertexColors ? VMAT.wreckTrim : VMAT.wreck;
  });
  for (const p of people) v.vis.add(p);
  if (v.wg)
    v.wg.traverse((m) => {
      if (m.isMesh) m.material = VMAT.wreckTrim;
    });
  // the tyres have burnt away: the wheels are down to their steel rims, and the car has sunk onto them
  if (v.wg && v.kind === 'car' && !v.def.tank && v.wheels.length && v.def.wr) {
    const r = v.def.wr;
    for (const w of v.wheels) {
      w.scale.set(1, 0.8, 0.8);
      w.position.y = -0.2 * r;
    }
    v.sag = 0.17 * r;
  }
  if (!quiet) {
    if (v.kind !== 'plane' && v.kind !== 'heli') v.vy = 6;
    if (typeof onExplosion === 'function') onExplosion(v);
    for (const o of VEHICLES) if (o !== v && !o.dead && o.pos.distanceTo(v.pos) < 8) o.damage(60);
    GAS_blast(v.pos.x, v.pos.y + 0.8, v.pos.z, 4.5, v !== PL.veh && !!v.ai);
  }
  // its fuel burns on under the wreck a good while, until it burns out or the fire brigade puts it out (not on
  // the water, nor from aircraft come down in pieces)
  if (
    (v.kind === 'car' || v.kind === 'bike') &&
    typeof FIRE_at === 'function' &&
    !isWater(v.pos.x, v.pos.z)
  ) {
    const g = groundAt(v.pos.x, v.pos.z, v.pos.y + 0.5);
    if (Math.abs(v.pos.y - g) < 3) return FIRE_at(v.pos.x, g, v.pos.z, rand(45, 65), 0);
  }
  return null;
}
/* vehicles push each other apart. Each is a row of circles down its length: front and back, and one amidships
   when those two are spread far apart (the van, the Hauler, the cruiser, boats); with only two, a bike could pass
   through the middle of a van, and a speedboat clean through the police boat */
const VH_C2 = [1, -1],
  VH_C3 = [1, 0, -1];
function vehicleContacts() {
  const n = VEHICLES.length;
  for (let i = 0; i < n; i++) {
    const a = VEHICLES[i];
    if (a.kind === 'plane' && !a.ground) continue;
    for (let j = i + 1; j < n; j++) {
      const b = VEHICLES[j];
      const dx = b.pos.x - a.pos.x,
        dz = b.pos.z - a.pos.z;
      if (dx * dx + dz * dz > 100 || Math.abs(a.pos.y - b.pos.y) > 2.5) continue;
      if ((a.crushed && b.def.tank) || (b.crushed && a.def.tank)) continue; // flattened: it rolls over it
      for (const sa of a.half > a.radius * 1.45 ? VH_C3 : VH_C2)
        for (const sb of b.half > b.radius * 1.45 ? VH_C3 : VH_C2) {
          const ax = a.pos.x + Math.sin(a.h) * a.half * sa,
            az = a.pos.z + Math.cos(a.h) * a.half * sa;
          const bx = b.pos.x + Math.sin(b.h) * b.half * sb,
            bz = b.pos.z + Math.cos(b.h) * b.half * sb;
          const ex = bx - ax,
            ez = bz - az,
            dd = Math.hypot(ex, ez),
            rr = a.radius + b.radius;
          if (dd >= rr || dd < 1e-4) continue;
          const nx = ex / dd,
            nz = ez / dd,
            pen = rr - dd;
          const ma = VH_mass(a),
            mb = VH_mass(b),
            wa = mb / (ma + mb),
            wb = ma / (ma + mb);
          a.pos.x -= nx * pen * wa;
          a.pos.z -= nz * pen * wa;
          b.pos.x += nx * pen * wb;
          b.pos.z += nz * pen * wb;
          const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          // who drove into whom: a's speed towards b against b's towards a, before the knock changes them
          const ram = a.vel.x * nx + a.vel.z * nz + (b.vel.x * nx + b.vel.z * nz);
          if (rv < 0) {
            const jimp = -rv * 1.2;
            a.vel.x -= nx * jimp * wa;
            a.vel.z -= nz * jimp * wa;
            b.vel.x += nx * jimp * wb;
            b.vel.z += nz * jimp * wb;
            // the contact point, relative to each centre, sends an off-centre hit into a spin
            const cx = ax + nx * a.radius,
              cz = az + nz * a.radius;
            const pax = cx - a.pos.x,
              paz = cz - a.pos.z,
              pbx = cx - b.pos.x,
              pbz = cz - b.pos.z;
            if (a.kind === 'car') a.yawR += ((paz * -nx - pax * -nz) * jimp * wa * 0.7) / VH_k2(a);
            if (b.kind === 'car') b.yawR += ((pbz * nx - pbx * nz) * jimp * wb * 0.7) / VH_k2(b);
            if (-rv > 4) {
              a.damage(-rv * 1.5);
              b.damage(-rv * 1.5);
              emit('spark', cx, Math.max(a.pos.y, b.pos.y) + 0.6, cz, 0, 2.5, 0, Math.min(16, -rv));
              VH_hitDent(a, pax, paz, -nx, -nz, -rv);
              VH_hitDent(b, pbx, pbz, nx, nz, -rv);
              if (typeof onVehicleHit === 'function') onVehicleHit(a, b, -rv, ram);
            }
          }
        }
    }
  }
}
/* pedestrians in the way get knocked over */
function vehiclePeds(v) {
  const sp = v.speed;
  if (sp < 2.5 || (v.kind === 'plane' && !v.ground)) return;
  for (const p of PEDS) {
    if (p.state === 'knocked') continue;
    const dx = p.x - v.pos.x,
      dz = p.z - v.pos.z;
    if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
    const f = Math.sin(v.h),
      c = Math.cos(v.h);
    const along = dx * f + dz * c,
      side = -dx * c + dz * f;
    if (
      Math.abs(along) < (v.def.len || 3) / 2 + 0.3 &&
      Math.abs(side) < (v.def.wid > 3 ? 2 : v.def.wid || 1) / 2 + 0.35 &&
      Math.abs(p.y - v.pos.y) < 2
    ) {
      if (p.mate && v === PL.veh) {
        // your partner hops clear of your bumper instead of going under it
        const w = (v.def.wid > 3 ? 2 : v.def.wid || 1) / 2 + 0.4 - Math.abs(side),
          s = side < 0 ? -1 : 1;
        p.x -= c * s * w;
        p.z += f * s * w;
        continue;
      }
      if (knockPed(p, v.vel.x, v.vel.z, sp)) {
        v.vel.multiplyScalar(0.92);
        if (typeof onPedHit === 'function') onPedHit(v, p, sp);
      }
    }
  }
}

/* parked vehicles appear near you and go away when you leave */
const parkedLive = new Map();
/* rides left behind (a car you jacked or took from the kerb, a boat you stepped off, a mission ride you kept, a
   wreck) go away once you are well off and they are out of sight, as in any open-world game; until now they
   stayed all session, each one still simulated, checked for contacts and drawn. Never your own vehicles, a
   parked one (they have their own rule above), anyone's ride, a mission's, or the one you got out of last,
   which waits for you much longer. A kerbside spot whose car this was can fill again. */
let VH_sweepT = 0;
function VH_sweep(fx, fz) {
  const now = performance.now();
  if (now < VH_sweepT) return;
  VH_sweepT = now + 1000;
  const inMission = typeof MS !== 'undefined' && MS.cur ? Object.values(MS.D) : null;
  for (let i = VEHICLES.length - 1; i >= 0; i--) {
    const v = VEHICLES[i];
    if (
      v.driver ||
      v.owned ||
      v.mission ||
      v.fdj ||
      v.parked ||
      v === PL.veh ||
      (PL.enter && PL.enter.v === v)
    )
      continue;
    if (inMission && inMission.includes(v)) continue;
    const far = d2(v.pos.x, v.pos.z, fx, fz),
      keep = v === PL.lastVeh ? 600 : 260;
    if (far < keep * keep) continue;
    if (far < (keep + 200) * (keep + 200) && TR_inView(v.pos.x, v.pos.z, 0.2)) continue;
    if (v.parkSpot !== undefined && PARKED[v.parkSpot]) {
      PARKED[v.parkSpot].taken = false;
      if (parkedLive.get(v.parkSpot) === v) parkedLive.delete(v.parkSpot);
    }
    v.remove();
  }
}
/* near and far vehicles. Real shadows only near the focus: further out a car is a few texels of the shadow map
   and keeps its contact shadow, while drawing it into the map cost three draws a car or more (the shadow pass was
   a third of all draws downtown, most of it parked and passing cars). Far cars also draw their wheels merged into
   the trim, at rest (VH_trimWheels): spin and steer don't show at that range, and it saves four draws a car.
   Near within 65 m, far past 75 m, so it never flickers */
function VH_lod(fx, fz) {
  for (const v of VEHICLES) {
    if (!v.casters) {
      v.casters = [];
      v.root.traverse((o) => {
        if (o.isMesh && o.castShadow) v.casters.push(o);
      });
      v.lodNear = true;
    }
    const d = d2(v.pos.x, v.pos.z, fx, fz),
      on = d < (v.lodNear ? 75 * 75 : 65 * 65);
    if (on === v.lodNear) continue;
    v.lodNear = on;
    for (const m of v.casters) m.castShadow = on;
    if (v.trimMesh) {
      v.trimMesh.geometry = on ? v.trimGeo[0] : v.trimGeo[1];
      v.wg.visible = on;
    }
    if (v.holes) v.holes.m.visible = on;
  }
}
function updateParked(fx, fz) {
  VH_frame();
  VH_sweep(fx, fz);
  VH_lod(fx, fz);
  for (let k = 0; k < PARKED.length; k++) {
    const s = PARKED[k];
    const near = d2(s.x, s.z, fx, fz) < 170 * 170;
    const live = parkedLive.get(k);
    if (near && !live && !s.taken) {
      const v = new Vehicle(
        s.model || pick(['breeze', 'coaster', 'coaster', 'venturo', 'hauler', 'stallion', 'van', 'cruiser']),
        s.x,
        s.z,
        s.h + (s.model ? 0 : rand(-0.05, 0.05)),
        { parked: true, color: s.color },
      );
      v.parkSpot = k;
      parkedLive.set(k, v);
    } else if (live && d2(s.x, s.z, fx, fz) > 230 * 230) {
      if (!live.driver && VEHICLES.includes(live) && live.parked) live.remove();
      parkedLive.delete(k);
    }
  }
}
// build every car model ahead of time, a little at a time, so a model's first appearance does not stutter
(function () {
  // (those with a body shape; the bus slipped in here once, and it stopped the lot)
  const ids = Object.keys(VDEFS).filter((k) => VDEFS[k].kind === 'car' && VDEFS[k].body);
  // then the ones built their own way (in tank.js): the fire engine and its wheels, the army's truck, tank and
  // jet; and every helicopter (the police one arrives in a chase, and its first build was a hitch)
  const more = [
    () => (
      FT_build(),
      TRUCK_wheelGeo(FT_R, 0.34, false, FT_WHEEL),
      TRUCK_wheelGeo(FT_R, 0.48, false, FT_WHEEL)
    ),
    () => (TRUCK_build(), TRUCK_wheelGeo(TRUCK_R, 0.42)),
    () => TANK_build(),
    () => JET_build(),
    () => (
      BUS_geo(),
      BUS_signMat(),
      TRUCK_wheelGeo(BUS_R, 0.32, false, BUS_WHEEL),
      TRUCK_wheelGeo(BUS_R, 0.5, false, BUS_WHEEL)
    ),
    () => MET.built || MET_build(), // the Skyline's guideway and train (metro.js): a tenth of a second, done here
    ...Object.keys(VDEFS)
      .filter((k) => VDEFS[k].kind === 'heli')
      .map((k) => () => HELI_geo({ id: k, def: VDEFS[k] })),
    // and the boats' fittings and the light plane's
    ...Object.keys(VDEFS)
      .filter((k) => VDEFS[k].kind === 'boat' || (VDEFS[k].kind === 'plane' && !VDEFS[k].jet))
      .map((k) => () => (VDEFS[k].kind === 'boat' ? BOAT_geo : PLANE_geo)({ id: k, def: VDEFS[k] })),
  ];
  let i = 0;
  const step = () => {
    if (i < ids.length) VH_carGeo(VDEFS[ids[i]]);
    else if (i - ids.length < more.length) more[i - ids.length]();
    else return;
    i++;
    setTimeout(step, 40);
  };
  setTimeout(step, 300);
})();
