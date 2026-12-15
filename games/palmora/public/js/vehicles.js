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

/* ---------------- models ---------------- */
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
    [0.2, 0.62],
    [0.5, 0.54],
    [0.5, 0.27],
  ],
  super: [
    [-0.5, 0.27],
    [-0.5, 0.62],
    [-0.28, 0.66],
    [-0.1, 0.96],
    [0.06, 0.96],
    [0.3, 0.56],
    [0.5, 0.42],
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
    [0.19, 0.62],
  ],
  super: [
    [-0.27, 0.66],
    [-0.1, 0.93],
    [0.06, 0.93],
    [0.29, 0.57],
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
  blue: new THREE.MeshBasicMaterial({ color: 0x2a5bff }),
  off: new THREE.MeshStandardMaterial({ color: 0x333333 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8 }),
  wreck: new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.4 }),
};
const GEO_CACHE = {};
function extrudeProfile(pts, L, H, W, bevel) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p[0] * L, p[1] * H) : s.moveTo(p[0] * L, p[1] * H)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: W - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(W / 2 - bevel, 0, 0);
  g.computeVertexNormals();
  return g;
}
const WHEEL_G = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2);
const RIM_G = new THREE.CylinderGeometry(0.62, 0.62, 1.04, 10).rotateZ(Math.PI / 2);
const BOX = new THREE.BoxGeometry(1, 1, 1);
function part(parent, geo, m, x, y, z, sx, sy, sz) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  if (sx !== undefined) o.scale.set(sx, sy, sz);
  o.castShadow = true;
  parent.add(o);
  return o;
}
function buildCar(v) {
  const d = v.def,
    L = d.len,
    W = d.wid,
    H = d.hgt;
  const key = d.body + L + W + H;
  if (!GEO_CACHE[key]) {
    const body = extrudeProfile(PROFILES[d.body], L, H, W, 0.08);
    const gl = extrudeProfile(GLASS_PROFILES[d.body], L, H, W + 0.02, 0.05);
    // grow the glass a touch so it sits just outside the body panels
    const gp = GLASS_PROFILES[d.body];
    let cz = 0,
      cy = 0;
    gp.forEach((p) => ((cz += p[0] * L), (cy += p[1] * H)));
    cz /= gp.length;
    cy /= gp.length;
    gl.translate(0, -cy, -cz);
    gl.scale(1, 1.045, 1.045);
    gl.translate(0, cy, cz);
    GEO_CACHE[key] = { body, gl };
  }
  const G = GEO_CACHE[key];
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.28, metalness: 0.55 });
  v.paint = paint;
  part(v.vis, G.body, paint, 0, 0, 0);
  part(v.vis, G.gl, VMAT.glass, 0, 0, 0);
  // lights, bumpers, grille
  const fy = H * 0.47,
    ry = H * 0.5;
  for (const s of [-1, 1]) {
    part(v.vis, BOX, VMAT.head, s * W * 0.33, fy, L / 2 + 0.02, W * 0.22, 0.12, 0.06);
    part(v.vis, BOX, VMAT.tail, s * W * 0.36, ry, -L / 2 - 0.02, W * 0.2, 0.12, 0.06);
    v.brakes.push(part(v.vis, BOX, VMAT.brake, s * W * 0.36, ry, -L / 2 - 0.05, W * 0.18, 0.1, 0.02));
    part(v.vis, BOX, VMAT.dark, s * (W / 2 + 0.06), H * 0.63, L * 0.2, 0.08, 0.1, 0.2); // mirrors
  }
  v.brakes.forEach((b) => (b.visible = false));
  part(v.vis, BOX, VMAT.dark, 0, H * 0.3, L / 2 + 0.02, W * 0.9, H * 0.12, 0.08);
  part(v.vis, BOX, VMAT.dark, 0, H * 0.3, -L / 2 - 0.02, W * 0.9, H * 0.12, 0.08);
  part(v.vis, BOX, VMAT.dark, 0, H * 0.25, 0, W * 0.98, 0.12, L * 0.92);
  if (d.body === 'pickup') part(v.vis, BOX, VMAT.dark, 0, H * 0.6, -L * 0.28, W * 0.86, 0.04, L * 0.4);
  if (d.taxi) {
    const sign = part(v.vis, BOX, VMAT.white, 0, H * 0.98 + 0.12, -L * 0.04, 0.7, 0.22, 0.28);
    sign.material = new THREE.MeshStandardMaterial({
      color: 0xfff6c8,
      emissive: 0xffd94a,
      emissiveIntensity: 0.6,
    });
  }
  if (d.police) {
    part(v.vis, BOX, VMAT.dark, 0, H * 0.4, 0, W + 0.02, H * 0.2, L * 0.5);
    v.lightbar = [
      part(v.vis, BOX, VMAT.red, 0.3, H * 0.98 + 0.1, -L * 0.04, 0.5, 0.14, 0.24),
      part(v.vis, BOX, VMAT.blue, -0.3, H * 0.98 + 0.1, -L * 0.04, 0.5, 0.14, 0.24),
    ];
  }
  // wheels
  const r = d.wr;
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    const piv = new THREE.Group();
    piv.position.set(sx * (W / 2 - 0.12), r, sz * L * 0.32);
    v.vis.add(piv);
    const wh = new THREE.Group();
    piv.add(wh);
    part(wh, WHEEL_G, VMAT.tire, 0, 0, 0, 0.24, r, r);
    part(wh, RIM_G, VMAT.rim, 0, 0, 0, 0.24, r, r);
    v.wheels.push(wh);
    if (sz > 0) v.steerPivots.push(piv);
  }
  v.seat = { x: W * 0.22, y: H * 0.93 - 1.33, z: -L * 0.05 }; // keeps the driver's head under the roof
  v.radius = W / 2 + 0.05;
  v.half = L / 2 - W / 2;
}
function buildBike(v) {
  const d = v.def,
    L = d.len,
    r = d.wr;
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.3, metalness: 0.5 });
  v.paint = paint;
  for (const sz of [1, -1]) {
    const piv = new THREE.Group();
    piv.position.set(0, r, sz * L * 0.36);
    v.vis.add(piv);
    const wh = new THREE.Group();
    piv.add(wh);
    part(wh, WHEEL_G, VMAT.tire, 0, 0, 0, 0.12, r, r);
    part(wh, RIM_G, VMAT.rim, 0, 0, 0, 0.13, r * 0.9, r * 0.9);
    v.wheels.push(wh);
    if (sz > 0) v.steerPivots.push(piv);
  }
  if (d.body === 'scooter') {
    part(v.vis, BOX, paint, 0, 0.45, -0.1, 0.36, 0.35, 0.9);
    part(v.vis, BOX, paint, 0, 0.75, L * 0.3, 0.3, 0.7, 0.18);
    part(v.vis, BOX, VMAT.seat, 0, 0.7, -0.25, 0.3, 0.1, 0.55);
  } else if (d.body === 'sport') {
    part(v.vis, BOX, paint, 0, 0.62, 0.25, 0.4, 0.42, 1.0);
    part(v.vis, BOX, paint, 0, 0.85, 0.65, 0.34, 0.28, 0.4).rotation.x = -0.5;
    part(v.vis, BOX, VMAT.glass, 0, 1.0, 0.78, 0.3, 0.2, 0.04).rotation.x = -0.6;
    part(v.vis, BOX, VMAT.seat, 0, 0.85, -0.35, 0.28, 0.12, 0.6);
    part(v.vis, BOX, paint, 0, 0.75, -0.75, 0.22, 0.2, 0.4);
  } else {
    part(v.vis, BOX, VMAT.chrome, 0, 0.55, 0.1, 0.3, 0.32, 0.6);
    part(v.vis, BOX, paint, 0, 0.82, 0.3, 0.38, 0.26, 0.55);
    part(v.vis, BOX, VMAT.seat, 0, 0.72, -0.3, 0.36, 0.12, 0.6);
    part(v.vis, BOX, VMAT.chrome, 0, 0.95, 0.85, 0.06, 0.6, 0.06).rotation.x = -0.45;
    part(v.vis, BOX, VMAT.chrome, 0, 1.2, 0.95, 0.8, 0.05, 0.05);
  }
  part(v.vis, BOX, VMAT.chrome, 0, 1.05, L * 0.33, 0.6, 0.04, 0.04);
  part(v.vis, BOX, VMAT.head, 0, 0.85, L * 0.45, 0.14, 0.12, 0.06);
  v.brakes.push(part(v.vis, BOX, VMAT.brake, 0, 0.8, -L * 0.47, 0.12, 0.06, 0.02));
  v.brakes[0].visible = false;
  v.seat = { x: 0, y: 0.35, z: -0.2 };
  v.radius = 0.45;
  v.half = L / 2 - 0.45;
}
function buildBoat(v) {
  const d = v.def,
    L = d.len,
    W = d.wid;
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.3, metalness: 0.2 });
  v.paint = paint;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -L / 2);
  s.lineTo(W / 2, -L / 2);
  s.lineTo(W / 2, L * 0.15);
  s.quadraticCurveTo(W * 0.45, L * 0.42, 0, L / 2);
  s.quadraticCurveTo(-W * 0.45, L * 0.42, -W / 2, L * 0.15);
  s.lineTo(-W / 2, -L / 2);
  const hullH = d.body === 'jetski' ? 0.55 : 0.9;
  const hull = new THREE.ExtrudeGeometry(s, {
    depth: hullH,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, hullH, 0);
  part(v.vis, hull, VMAT.white, 0, -0.2, 0);
  part(v.vis, BOX, paint, 0, hullH - 0.25, 0, W * 1.02, 0.18, L * 0.8);
  if (d.body === 'jetski') {
    part(v.vis, BOX, paint, 0, hullH, -0.1, 0.5, 0.35, 1.4);
    part(v.vis, BOX, VMAT.seat, 0, hullH + 0.22, -0.3, 0.45, 0.12, 0.9);
    part(v.vis, BOX, VMAT.dark, 0, hullH + 0.35, 0.65, 0.7, 0.05, 0.05);
    v.seat = { x: 0, y: hullH - 0.3, z: -0.25 };
  } else {
    part(v.vis, BOX, VMAT.glass, 0, hullH + 0.35, L * 0.12, W * 0.8, 0.45, 0.08).rotation.x = -0.5;
    part(v.vis, BOX, VMAT.seat, 0.45, hullH + 0.1, -L * 0.05, 0.6, 0.5, 0.6);
    part(v.vis, BOX, VMAT.seat, -0.45, hullH + 0.1, -L * 0.05, 0.6, 0.5, 0.6);
    part(v.vis, BOX, VMAT.seat, 0, hullH + 0.1, -L * 0.33, W * 0.85, 0.4, 0.8);
    part(v.vis, BOX, VMAT.dark, 0, hullH - 0.1, -L / 2 - 0.2, 0.5, 0.8, 0.4);
    v.seat = { x: 0.45, y: hullH - 0.25, z: -L * 0.05 };
  }
  v.radius = W / 2;
  v.half = L / 2 - W / 2;
}
function buildPlane(v) {
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.35, metalness: 0.3 });
  v.paint = paint;
  const fus = new THREE.LatheGeometry(
    [
      [0, -4.3],
      [0.28, -4.2],
      [0.45, -2.5],
      [0.7, -0.5],
      [0.78, 1.2],
      [0.72, 2.6],
      [0.5, 3.6],
      [0.18, 4.15],
      [0, 4.2],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
    14,
  ).rotateX(Math.PI / 2);
  part(v.vis, fus, VMAT.white, 0, 1.6, 0);
  part(v.vis, BOX, paint, 0, 1.6, 0.2, 1.62, 0.35, 7.6);
  part(v.vis, BOX, VMAT.glass, 0, 2.15, 1.6, 1.0, 0.5, 1.6);
  const wing = part(v.vis, BOX, VMAT.white, 0, 2.2, 1.0, 11, 0.14, 1.6);
  part(v.vis, BOX, paint, 5.2, 2.21, 1.0, 0.6, 0.16, 1.62);
  part(v.vis, BOX, paint, -5.2, 2.21, 1.0, 0.6, 0.16, 1.62);
  part(v.vis, BOX, VMAT.white, 0, 1.8, -3.8, 3.6, 0.1, 0.9);
  part(v.vis, BOX, paint, 0, 2.5, -3.9, 0.1, 1.5, 1.0);
  v.prop = new THREE.Group();
  v.prop.position.set(0, 1.6, 4.25);
  part(v.prop, BOX, VMAT.dark, 0, 0, 0, 2.2, 0.16, 0.06);
  part(v.prop, BOX, VMAT.dark, 0, 0, 0, 0.16, 2.2, 0.06);
  part(v.prop, new THREE.SphereGeometry(0.22, 8, 6), VMAT.chrome, 0, 0, 0.05);
  v.vis.add(v.prop);
  for (const [x, z] of [
    [1.3, 0.8],
    [-1.3, 0.8],
    [0, 3.2],
  ]) {
    part(v.vis, BOX, VMAT.dark, x, 0.8, z, 0.06, 1.0, 0.06);
    const wh = new THREE.Group();
    wh.position.set(x, 0.3, z);
    v.vis.add(wh);
    part(wh, WHEEL_G, VMAT.tire, 0, 0, 0, 0.16, 0.3, 0.3);
    v.wheels.push(wh);
  }
  for (const s of [-1, 1]) part(v.vis, BOX, s > 0 ? VMAT.red : VMAT.blue, s * 5.5, 2.2, 1.0, 0.12, 0.12, 0.3);
  v.seat = { x: 0, y: 1.25, z: 1.3 };
  v.radius = 1.2;
  v.half = 3;
  v.gearH = 0;
  void wing;
}
function buildHeli(v) {
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.3, metalness: 0.4 });
  v.paint = paint;
  const cab = new THREE.SphereGeometry(1.2, 18, 12).scale(1, 0.95, 1.6);
  part(v.vis, cab, paint, 0, 1.75, 0.6);
  part(
    v.vis,
    new THREE.SphereGeometry(1.0, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(1.05, 1, 1.3)
      .rotateX(Math.PI / 2.4),
    VMAT.glass,
    0,
    1.75,
    1.35,
  );
  part(v.vis, new THREE.CylinderGeometry(0.18, 0.32, 5, 8).rotateX(Math.PI / 2), paint, 0, 2.0, -3.2);
  part(v.vis, BOX, paint, 0, 2.6, -5.5, 0.1, 1.2, 0.8);
  for (const s of [-1, 1]) {
    part(v.vis, BOX, VMAT.dark, s * 0.9, 0.12, 0.5, 0.1, 0.1, 3.4);
    part(v.vis, BOX, VMAT.dark, s * 0.8, 0.5, 1.2, 0.06, 0.8, 0.06);
    part(v.vis, BOX, VMAT.dark, s * 0.8, 0.5, -0.4, 0.06, 0.8, 0.06);
  }
  v.rotor = new THREE.Group();
  v.rotor.position.set(0, 3.0, 0.5);
  part(v.rotor, BOX, VMAT.dark, 0, 0, 0, 10, 0.05, 0.3);
  part(v.rotor, BOX, VMAT.dark, 0, 0, 0, 0.3, 0.05, 10);
  part(v.rotor, new THREE.CylinderGeometry(0.15, 0.2, 0.4, 8), VMAT.chrome, 0, -0.2, 0);
  v.vis.add(v.rotor);
  v.tailRotor = new THREE.Group();
  v.tailRotor.position.set(0.12, 2.6, -5.8);
  part(v.tailRotor, BOX, VMAT.dark, 0, 0, 0, 0.04, 1.6, 0.12);
  v.vis.add(v.tailRotor);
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
      o.color !== undefined ? o.color : this.def.color !== undefined ? this.def.color : pick(PAINTS);
    this.root = new THREE.Group();
    this.vis = new THREE.Group();
    this.root.add(this.vis);
    this.wheels = [];
    this.steerPivots = [];
    this.brakes = [];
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
    this.siren = false;
    this.pitchV = 0;
    this.rollV = 0;
    this.rpm = 0;
    this.airT = 0;
    this.lastSkid = null;
    this.vis.traverse((m) => (m.castShadow = true));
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
  }
  damage(n) {
    if (this.dead || n <= 0) return;
    this.health -= n;
    if (this.health <= 0 && !this.burn) this.burn = 4;
  }
}

/* ---------------- handling ---------------- */
const _p = { x: 0, z: 0 };
function vehWalls(v, dt) {
  // two circles (front, back) against buildings, props and the sea wall for boats
  let worst = 0;
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  for (const s of [1, -1]) {
    _p.x = v.pos.x + f * v.half * s;
    _p.z = v.pos.z + c * v.half * s;
    const hit = collideCircle(_p, v.radius, v.pos.y, v.def.hgt || 1.5);
    if (hit) {
      // lamps and small props get knocked over instead of stopping a fast car
      if (hit.col.lamp && v.speed > 10) {
        removeCol(hit.col);
        emit('spark', _p.x, v.pos.y + 1, _p.z, 0, 3, 0, 6);
        v.vel.multiplyScalar(0.85);
        continue;
      }
      v.pos.x += _p.x - (v.pos.x + f * v.half * s);
      v.pos.z += _p.z - (v.pos.z + c * v.half * s);
      const vn = v.vel.x * hit.nx + v.vel.z * hit.nz;
      if (vn < 0) {
        v.vel.x -= hit.nx * vn * 1.25;
        v.vel.z -= hit.nz * vn * 1.25;
        worst = Math.max(worst, -vn);
        // spin a little from an off-centre hit
        v.h += s * (hit.nx * c - hit.nz * f) * Math.min(0.5, -vn * 0.01);
      }
    }
  }
  if (worst > 3) {
    v.damage((worst - 3) * 2.2);
    if (typeof onCrash === 'function') onCrash(v, worst);
  }
  return worst;
}
function updateCar(v, dt) {
  const d = v.def,
    C = v.ctl,
    bike = v.kind === 'bike';
  const f = [Math.sin(v.h), Math.cos(v.h)],
    r = [-Math.cos(v.h), Math.sin(v.h)];
  let vF = v.vel.x * f[0] + v.vel.z * f[1],
    vR = v.vel.x * r[0] + v.vel.z * r[1];
  const wet = WEATHER.wet;
  const drowned = v.sink > 0;
  if (v.ground && !drowned && !v.dead) {
    if (C.thr > 0) vF += d.accel * C.thr * (1 - clamp(vF / d.top, 0, 1) ** 2) * dt;
    if (C.brk > 0) {
      if (vF > 0.6) vF = Math.max(0, vF - d.brake * C.brk * dt);
      else vF = Math.max(-d.top * 0.3, vF - d.accel * 0.7 * C.brk * dt);
    }
    if (C.thr <= 0 && C.brk <= 0) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 1.6 * dt);
    if (C.hb > 0) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 8 * dt);
    vF -= vF * Math.abs(vF) * 0.0006 * dt;
    const grip = d.grip * (C.hb > 0 ? 0.12 : 1) * (1 - wet * 0.25);
    const slip = Math.abs(vR);
    vR *= Math.exp(-grip * dt);
    // steering: lighter at speed
    v.steer += (C.steer - v.steer) * Math.min(1, dt * 7);
    const sa = (v.steer * d.steer) / (1 + Math.abs(vF) / (bike ? 30 : 22));
    const wb = d.len * 0.62;
    let yaw = (vF * Math.tan(sa)) / wb;
    if (C.hb > 0) yaw *= 1.5;
    v.h += yaw * dt;
    // tyre smoke and skid marks when sliding
    if ((slip > 4 || (C.hb > 0 && Math.abs(vF) > 6)) && !bike) {
      const back = [v.pos.x - f[0] * d.len * 0.32, v.pos.z - f[1] * d.len * 0.32];
      if (Math.random() < 0.5) emit('tire', back[0], v.pos.y + 0.3, back[1], 0, 0.5, 0, 1);
      for (const s of [-1, 1]) {
        const wx = back[0] + r[0] * s * d.wid * 0.4,
          wz = back[1] + r[1] * s * d.wid * 0.4;
        if (v.lastSkid)
          skid(v.lastSkid[s > 0 ? 0 : 1][0], v.lastSkid[s > 0 ? 0 : 1][1], wx, wz, v.pos.y + 0.02, 0.12);
      }
      v.lastSkid = [
        [back[0] + r[0] * d.wid * 0.4, back[1] + r[1] * d.wid * 0.4],
        [back[0] - r[0] * d.wid * 0.4, back[1] - r[1] * d.wid * 0.4],
      ];
      v.skidding = true;
    } else {
      v.lastSkid = null;
      v.skidding = false;
    }
    // off-road dust
    if (Math.abs(vF) > 8 && !onRoad(v.pos.x, v.pos.z) && Math.random() < 0.3) {
      const gx = v.pos.x - f[0] * d.len * 0.5,
        gz = v.pos.z - f[1] * d.len * 0.5;
      if (
        !inCity(gx, gz) ||
        zone(Math.floor((gx - RX[0]) / SPC), Math.floor((gz - RZ[0]) / SPC)) !== 'downtown'
      )
        emit('dust', gx, v.pos.y + 0.3, gz, 0, 0.5, 0, 1);
    }
  } else if (drowned) {
    vF *= Math.exp(-3 * dt);
    vR *= Math.exp(-3 * dt);
  }
  v.vel.x = f[0] * vF + r[0] * vR;
  v.vel.z = f[1] * vF + r[1] * vR;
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
      const ny = g;
      v.vy = (ny - v.pos.y) / Math.max(dt, 1e-3);
      if (v.vy < 0) v.vy = 0;
      v.pos.y = ny;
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
      if (impact > 9) {
        v.damage((impact - 9) * 2);
        emit('dust', v.pos.x, g + 0.3, v.pos.z, 0, 1, 0, 8);
        if (typeof sfx === 'function') sfx('thud');
      }
      if (typeof onLanding === 'function') onLanding(v, v.airT);
      v.airT = 0;
    }
  }
  // visuals: body pitch and roll, wheels, steering, brake lights
  const accel = (vF - (v._lastVF || 0)) / Math.max(dt, 1e-3);
  v._lastVF = vF;
  let tp = clamp(-accel * 0.004, -0.05, 0.05),
    tr = clamp(-vR * 0.01 - v.steer * Math.abs(vF) * 0.0015, -0.08, 0.08);
  if (!v.ground) tp = clamp(-v.vy * 0.03, -0.4, 0.4);
  else {
    const gf = groundAt(v.pos.x + f[0] * d.len * 0.4, v.pos.z + f[1] * d.len * 0.4),
      gb = groundAt(v.pos.x - f[0] * d.len * 0.4, v.pos.z - f[1] * d.len * 0.4);
    tp += -Math.atan2(gf - gb, d.len * 0.8);
  }
  if (bike) tr = -v.steer * clamp(Math.abs(vF) / 18, 0, 1) * 0.55;
  v.pitchV += (tp - v.pitchV) * Math.min(1, dt * 8);
  v.rollV += (tr - v.rollV) * Math.min(1, dt * 6);
  for (const w of v.wheels) w.rotation.x += (vF * dt) / (d.wr || 0.3);
  for (const p of v.steerPivots) p.rotation.y = v.steer * d.steer * 0.8;
  const braking = C.brk > 0 && vF > 0.5;
  for (const b of v.brakes) b.visible = braking || (v.driver && C.hb > 0);
  v.rpm = clamp(Math.abs(vF) / d.top, 0, 1);
}
function updateBoat(v, dt, t) {
  const d = v.def,
    C = v.ctl;
  const f = [Math.sin(v.h), Math.cos(v.h)],
    r = [-Math.cos(v.h), Math.sin(v.h)];
  let vF = v.vel.x * f[0] + v.vel.z * f[1],
    vR = v.vel.x * r[0] + v.vel.z * r[1];
  if (!v.dead) {
    if (C.thr > 0) vF += d.accel * C.thr * (1 - clamp(vF / d.top, 0, 1) ** 2) * dt;
    if (C.brk > 0) vF = Math.max(-d.top * 0.25, vF - d.accel * 0.8 * C.brk * dt);
  }
  vF *= Math.exp(-0.35 * dt);
  vR *= Math.exp(-d.grip * dt);
  v.steer += (C.steer - v.steer) * Math.min(1, dt * 5);
  v.h += v.steer * d.steer * clamp(vF / 8, -1, 1) * dt;
  v.vel.x = f[0] * vF + r[0] * vR;
  v.vel.z = f[1] * vF + r[1] * vR;
  v.spd = vF;
  const nx = v.pos.x + v.vel.x * dt,
    nz = v.pos.z + v.vel.z * dt;
  // the shore and piers stop boats
  const fx = nx + f[0] * d.len * 0.45,
    fz = nz + f[1] * d.len * 0.45;
  if (!isWater(fx, fz) || !isWater(nx, nz)) {
    const imp = Math.abs(vF);
    v.vel.multiplyScalar(-0.2);
    if (imp > 6) v.damage(imp);
  } else {
    v.pos.x = nx;
    v.pos.z = nz;
  }
  vehWalls(v, dt);
  const plane = clamp(vF / d.top, 0, 1);
  v.pos.y = WATER_Y - 0.15 + plane * 0.25 + Math.sin(t * 1.7 + v.uid) * 0.06;
  v.pitchV += (-plane * 0.12 + Math.sin(t * 1.3 + v.uid) * 0.03 - v.pitchV) * Math.min(1, dt * 3);
  v.rollV += (-v.steer * plane * 0.25 + Math.sin(t * 1.1 + v.uid) * 0.03 - v.rollV) * Math.min(1, dt * 3);
  if (Math.abs(vF) > 3 && Math.random() < 0.7) {
    emit(
      'spray',
      v.pos.x - f[0] * d.len * 0.5,
      WATER_Y + 0.2,
      v.pos.z - f[1] * d.len * 0.5,
      -f[0] * 2 + rand(-1, 1),
      2 + plane * 3,
      -f[1] * 2 + rand(-1, 1),
      1,
    );
    if (plane > 0.4)
      emit(
        'spray',
        v.pos.x + r[0] * d.wid * 0.5,
        WATER_Y + 0.1,
        v.pos.z + r[1] * d.wid * 0.5,
        r[0] * 3,
        2,
        r[1] * 3,
        1,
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
  if (!v.dead) v.thr = clamp(v.thr + (C.up - C.down) * 0.45 * dt, 0, 1);
  else v.thr = 0;
  _f.set(0, 0, 1).applyQuaternion(v.q);
  _u.set(0, 1, 0).applyQuaternion(v.q);
  _r.set(-1, 0, 0).applyQuaternion(v.q);
  const drag = 0.0019 * v.spd * v.spd + (v.ground ? 0.4 : 0);
  v.spd += (d.thrust * v.thr - drag - GRAV * _f.y * 0.85) * dt;
  if (v.ground && v.thr < 0.05) v.spd -= Math.min(v.spd, 6 * dt);
  if (v.ground && C.brk > 0) v.spd -= Math.min(v.spd, 12 * dt);
  v.spd = Math.max(0, v.spd);
  const lift = clamp((v.spd - d.stall + 4) / 10, 0, 1);
  const eff = clamp(v.spd / (d.stall * 1.1), 0.1, 1);
  if (!v.ground) {
    _q.setFromEuler(
      _e.set(-C.pitch * 1.1 * eff * dt, -C.yaw * 0.5 * eff * dt, C.roll * 2.0 * eff * dt, 'YXZ'),
    );
    v.q.multiply(_q);
    // banked turn and a gentle pull back towards level
    _q.setFromAxisAngle(UPV, _r.y * 0.85 * lift * dt);
    v.q.premultiply(_q);
    if (Math.abs(C.roll) < 0.1) {
      _q.setFromAxisAngle(_f, _r.y * 0.6 * dt);
      v.q.premultiply(_q);
    }
    v.q.normalize();
    v.sinkV = (v.sinkV || 0) + ((1 - lift) * 14 - (v.sinkV || 0)) * Math.min(1, dt * 1.2);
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
  const gy = water ? WATER_Y : g;
  if (v.pos.y <= gy + 0.02) {
    _u.set(0, 1, 0).applyQuaternion(v.q);
    const hard = v.vel.y < -7 || _u.y < 0.8 || _f.y < -0.25 || water;
    if (!v.ground && hard && !v.dead) {
      v.damage(200);
      v.burn = Math.min(v.burn || 0.01, 0.01);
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
      if (v.spd > 14 && !v.dead) (v.damage(200), (v.burn = 0.01));
      v.pos.x = _p.x;
      v.pos.z = _p.z;
      v.spd *= 0.3;
    }
  }
  v.root.quaternion.copy(v.q);
  if (v.prop) v.prop.rotation.z += (5 + v.thr * 60) * dt;
  v.rpm = v.thr;
}
const UPV = new V3(0, 1, 0);
function updateHeli(v, dt) {
  const C = v.ctl;
  v.thr = clamp((v.thr || 0) + ((v.dead ? 0 : 1) - (v.thr || 0)) * dt * 0.5, 0, 1);
  const pow = v.thr;
  const wantVy = (C.up - C.down) * 9 * pow - (1 - pow) * 6;
  v.vy += (wantVy - v.vy) * Math.min(1, dt * 1.8);
  // tilt the rotor to move
  const tp = C.thr - C.brk;
  v.pitchV += (tp * 0.32 - v.pitchV) * Math.min(1, dt * 3);
  v.rollV += (C.steer * 0.12 * clamp(v.speed / 20, 0, 1) - v.rollV) * Math.min(1, dt * 3);
  if (!v.ground || v.vy > 0.5) {
    const f = [Math.sin(v.h), Math.cos(v.h)];
    v.vel.x += f[0] * v.pitchV * 38 * dt;
    v.vel.z += f[1] * v.pitchV * 38 * dt;
    v.h -= C.steer * 1.4 * dt;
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
  }
  const g = isWater(v.pos.x, v.pos.z) ? WATER_Y : groundAt(v.pos.x, v.pos.z, v.pos.y);
  if (v.pos.y <= g) {
    if (v.vy < -9 && !v.dead) v.damage(150);
    v.pos.y = g;
    v.vy = Math.max(0, v.vy);
    v.ground = true;
    v.vel.multiplyScalar(Math.exp(-4 * dt));
    if (isWater(v.pos.x, v.pos.z) && !v.dead) v.damage(200);
  } else v.ground = false;
  v.pos.y = Math.min(v.pos.y, 900);
  v.rotor.rotation.y += (4 + pow * 28) * dt;
  v.tailRotor.rotation.x += (6 + pow * 40) * dt;
  v.rpm = pow * (0.6 + Math.abs(C.up - C.down) * 0.4);
  if (v.ground && v.vy < 1) v.pitchV *= Math.exp(-6 * dt);
}

function updateVehicle(v, dt, t) {
  if (v.kind === 'plane') {
    updatePlane(v, dt);
    v.root.position.copy(v.pos);
  } else {
    if (v.kind === 'boat') updateBoat(v, dt, t);
    else if (v.kind === 'heli') updateHeli(v, dt);
    else updateCar(v, dt);
    v.root.position.copy(v.pos);
    v.root.rotation.set(0, v.h, 0);
    v.vis.rotation.set(v.pitchV, 0, v.rollV);
  }
  // damage smoke, fire, explosion
  if (!v.dead) {
    if (v.health < 35 && Math.random() < 0.3)
      emit(
        v.health < 15 ? 'black' : 'smoke',
        v.pos.x + Math.sin(v.h) * (v.def.len || 3) * 0.35,
        v.pos.y + 1.2,
        v.pos.z + Math.cos(v.h) * (v.def.len || 3) * 0.35,
        0,
        1.5,
        0,
        1,
      );
    if (v.burn > 0) {
      v.burn -= dt;
      emit('fire', v.pos.x, v.pos.y + 1.2, v.pos.z, 0, 2, 0, 1);
      if (v.burn <= 0) blowUp(v);
    }
  }
  if (v.lightbar && v.siren) {
    const on = Math.floor(t * 6) % 2;
    v.lightbar[0].material = on ? VMAT.red : VMAT.off;
    v.lightbar[1].material = on ? VMAT.off : VMAT.blue;
  }
}
function blowUp(v) {
  v.dead = true;
  v.health = 0;
  explode(v.pos.x, v.pos.y, v.pos.z);
  v.vis.traverse((m) => {
    if (m.isMesh && m.material !== VMAT.glass) m.material = VMAT.wreck;
  });
  if (v.kind !== 'plane' && v.kind !== 'heli') v.vy = 6;
  if (typeof onExplosion === 'function') onExplosion(v);
  for (const o of VEHICLES) if (o !== v && !o.dead && o.pos.distanceTo(v.pos) < 8) o.damage(60);
}
/* vehicles push each other apart */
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
      for (const sa of [1, -1])
        for (const sb of [1, -1]) {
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
          const ma = a.kind === 'bike' ? 0.3 : 1,
            mb = b.kind === 'bike' ? 0.3 : 1,
            wa = mb / (ma + mb),
            wb = ma / (ma + mb);
          a.pos.x -= nx * pen * wa;
          a.pos.z -= nz * pen * wa;
          b.pos.x += nx * pen * wb;
          b.pos.z += nz * pen * wb;
          const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          if (rv < 0) {
            const jimp = -rv * 1.2;
            a.vel.x -= nx * jimp * wa;
            a.vel.z -= nz * jimp * wa;
            b.vel.x += nx * jimp * wb;
            b.vel.z += nz * jimp * wb;
            if (-rv > 4) {
              a.damage(-rv * 1.5);
              b.damage(-rv * 1.5);
              if (typeof onVehicleHit === 'function') onVehicleHit(a, b, -rv);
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
      if (knockPed(p, v.vel.x, v.vel.z, sp)) {
        v.vel.multiplyScalar(0.92);
        if (typeof onPedHit === 'function') onPedHit(v, p, sp);
      }
    }
  }
}

/* parked vehicles appear near you and go away when you leave */
const parkedLive = new Map();
function updateParked(fx, fz) {
  for (let k = 0; k < PARKED.length; k++) {
    const s = PARKED[k];
    const near = d2(s.x, s.z, fx, fz) < 170 * 170;
    const live = parkedLive.get(k);
    if (near && !live && !s.taken) {
      const v = new Vehicle(
        pick(['breeze', 'coaster', 'coaster', 'venturo', 'hauler', 'stallion', 'van', 'cruiser']),
        s.x,
        s.z,
        s.h + rand(-0.05, 0.05),
        { parked: true },
      );
      v.parkSpot = k;
      parkedLive.set(k, v);
    } else if (live && d2(s.x, s.z, fx, fz) > 230 * 230) {
      if (!live.driver && VEHICLES.includes(live) && live.parked) live.remove();
      parkedLive.delete(k);
    }
  }
}
