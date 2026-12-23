/* Palmora weapons: guns bought at the gun shop, carried and switched on foot, aimed over the shoulder and
   fired as hitscan shots along the camera's aim (or at the nearest person in front, on touch screens and
   controllers). A shot can hit a person, a vehicle, a wall or the ground, each with its own mark; every shot
   scares the people around, and the police come when they hear it or someone is hit.
   The rounds you carry are saved (S.ammo, the magazine included); what is in the magazine is not. */
'use strict';

const WPN_DEFS = {
  pistol: {
    name: 'Pistol',
    blurb: '9 mm semi-automatic · 12-round magazine',
    price: 750,
    mag: 12,
    dmg: 34,
    rate: 0.22, // seconds between shots at the fastest
    spread: 0.008,
    range: 120,
    reload: 1.35,
    box: 36, // rounds in a box of ammunition
    boxPrice: 45,
    max: 360,
    kick: 0.022,
    vdmg: 8, // damage to a vehicle
    snd: 'shot',
  },
  smg: {
    name: 'SMG',
    blurb: 'Compact submachine gun · fully automatic · 30-round magazine',
    price: 2800,
    mag: 30,
    dmg: 21,
    rate: 0.075,
    auto: true,
    spread: 0.02,
    bloom: 0.004,
    range: 90,
    reload: 1.8,
    box: 60,
    boxPrice: 70,
    max: 600,
    kick: 0.008,
    vdmg: 5,
    snd: 'smg',
    long: true,
  },
  shotgun: {
    name: 'Pump shotgun',
    ammoName: 'Shotgun shells',
    blurb: '12 gauge · 6 shells · deadly up close',
    price: 3500,
    mag: 6,
    pellets: 8,
    dmg: 15, // each pellet, less with distance
    falloff: 26,
    rate: 0.9,
    spread: 0.032, // buckshot opens about 3 cm a metre
    range: 48,
    reload: 2.6,
    box: 18,
    boxPrice: 60,
    max: 120,
    kick: 0.06,
    vdmg: 4,
    snd: 'shotgun',
    shell: true,
    long: true,
  },
  rifle: {
    name: 'Assault rifle',
    ammoName: 'Rifle rounds',
    blurb: '5.56 mm · fully automatic · 30-round magazine · long range',
    price: 6500,
    mag: 30,
    dmg: 31,
    rate: 0.11,
    auto: true,
    spread: 0.009,
    bloom: 0.0025,
    range: 170,
    reload: 2.1,
    box: 60,
    boxPrice: 90,
    max: 600,
    kick: 0.013,
    vdmg: 9,
    snd: 'rifle',
    long: true,
  },
  // a bolt-action rifle with a 10x scope: aim to look through it (WPN_scoped), the bolt worked after every shot.
  // From the hip it is no use: the shot goes anywhere near the middle
  sniper: {
    name: 'Sniper rifle',
    ammoName: 'Sniper rounds',
    blurb: 'Bolt-action · 5-round magazine · a 10× scope: aim to look through it',
    price: 9500,
    mag: 5,
    dmg: 160,
    rate: 1.3,
    spread: 0.0004,
    hip: 0.03,
    range: 600,
    reload: 2.8,
    box: 10,
    boxPrice: 250,
    max: 60,
    kick: 0.03,
    vdmg: 40,
    snd: 'sniper',
    long: true,
    scope: true,
  },
  // a shoulder-fired launcher: one rocket in the tube, reloaded by hand; the rocket flies (tank.js, TANK_rocket)
  // and blows up whatever it meets, a helicopter in the air included
  launcher: {
    name: 'Rocket launcher',
    ammoName: 'Rockets',
    blurb: 'Shoulder-fired · one rocket at a time · stops a car, a truck or a helicopter',
    price: 12000,
    launcher: true,
    mag: 1,
    dmg: 0,
    rate: 0.8,
    spread: 0.004,
    range: 400,
    reload: 2.2,
    box: 2,
    boxPrice: 1200,
    max: 10,
    kick: 0.05,
    vdmg: 0,
    snd: 'rocket',
    long: true,
  },
  // a six-barrel rotary gun, carried at the hip on its carry handle and rear grips, the belt fed from a box at the
  // side: the barrels have to spin up before it fires (WPN.spin), and keep turning a moment after
  minigun: {
    name: 'Minigun',
    ammoName: 'Minigun belts',
    blurb: '7.62 mm · six rotating barrels · spins up, then 2,000 rounds a minute',
    price: 38000,
    mag: 200,
    dmg: 24,
    rate: 0.03,
    auto: true,
    spread: 0.024,
    bloom: 0.0008,
    range: 150,
    reload: 4.2,
    box: 200,
    boxPrice: 420,
    max: 1200,
    kick: 0.0035,
    vdmg: 11,
    snd: 'mini',
    long: true,
    spin: true,
    waist: true,
  },
  // a handheld flamethrower: the fuel canister slung under the barrel, a pilot light at the nozzle; held at the hip,
  // it throws a stream of burning fuel about eleven metres that sets people, cars and the ground alight (FLM_shoot)
  flamer: {
    name: 'Flamethrower',
    ammoName: 'Fuel',
    blurb: 'Burning fuel thrown 11 m · sets people, cars and the ground alight · 6 seconds a canister',
    price: 22000,
    mag: 100,
    dmg: 0,
    rate: 0.06,
    auto: true,
    spread: 0,
    range: 11,
    reload: 3,
    box: 100,
    boxPrice: 300,
    max: 500,
    kick: 0.002,
    vdmg: 0,
    snd: 'flame',
    long: true,
    waist: true,
    flamer: true,
    lh: [0.36, -0.08], // the left hand on the front grip under the barrel
  },
  grenade: {
    name: 'Grenades',
    ammoName: 'Grenades',
    blurb: 'Fragmentation grenade · 3.5-second fuse · throw it from cover',
    price: 1200,
    thrown: true,
    mag: 1,
    give: 3, // a new buyer gets a box of three
    rate: 1.0,
    range: 30,
    reload: 0,
    box: 3,
    boxPrice: 900,
    max: 10,
    kick: 0,
    snd: 'pin',
  },
  // a burning-type smoke grenade, as armies and police carry: a sheet-steel canister that pours out a thick white
  // cloud through the holes in its top for most of a minute. Nobody sees you through it (traffic.js), and anyone
  // shooting into it is firing blind
  smoke: {
    name: 'Smoke grenades',
    short: 'Smoke',
    ammoName: 'Smoke grenades',
    blurb:
      'Burning-type smoke canister · a thick white cloud for most of a minute · nobody can see you through it',
    price: 900,
    thrown: true,
    smoke: true,
    mag: 1,
    give: 3,
    rate: 1.0,
    range: 30,
    reload: 0,
    box: 3,
    boxPrice: 600,
    max: 10,
    kick: 0,
    snd: 'pin',
  },
  molotov: {
    name: 'Molotovs',
    ammoName: 'Molotovs',
    blurb: 'A bottle of fuel with a lit rag in its neck · bursts into a pool of fire where it breaks',
    price: 1500,
    thrown: true,
    fire: true,
    mag: 1,
    give: 3,
    rate: 1.0,
    range: 30,
    reload: 0,
    box: 3,
    boxPrice: 1100,
    max: 10,
    kick: 0,
    snd: 'lighter',
  },
  // a block of plastic explosive with a radio receiver and a blasting cap taped to it: thrown, it sticks to
  // whatever it lands on (a wall, the street, a car's roof or door, and then goes where the car goes) and goes
  // off when you press the detonator: R (the controller's d-pad up) with the charges in hand, or BOOM on a phone
  charge: {
    name: 'Remote charges',
    short: 'Charges',
    ammoName: 'Remote charges',
    blurb: 'Plastic explosive with a radio detonator · sticks to walls and cars · goes off when you say',
    price: 2400,
    thrown: true,
    sticky: true,
    mag: 1,
    give: 3,
    rate: 0.8,
    range: 30,
    reload: 0,
    box: 3,
    boxPrice: 1800,
    max: 8,
    kick: 0,
    snd: 'chgarm',
  },
  bat: {
    name: 'Baseball bat',
    short: 'Bat',
    blurb: 'Solid ash, 34 inches · two or three swings put someone down, and it dents a car',
    price: 350,
    melee: true,
    mag: 1,
    give: 1,
    rate: 0.6,
    range: 2.4,
    reload: 0,
    box: 0,
    boxPrice: 0,
    max: 1,
    kick: 0,
    snd: 'batswing',
  },
  knife: {
    name: 'Combat knife',
    short: 'Knife',
    blurb: 'A 7-inch clip-point blade · quick and quiet; from behind, one stab takes someone down',
    price: 220,
    melee: true,
    knife: true,
    mag: 1,
    give: 1,
    rate: 0.36,
    range: 1.7,
    reload: 0,
    box: 0,
    boxPrice: 0,
    max: 1,
    kick: 0,
    snd: 'swing',
  },
};
const WPN_LIST = Object.keys(WPN_DEFS); // the order switching goes through, after bare hands
const WPN = {
  cur: null,
  raise: 0, // 0 lowered .. 1 up and aimed
  zoom: 0, // the camera's pull in over the shoulder
  aimHeld: false, // right mouse button
  trig: false, // left mouse button
  cool: 0,
  reloadT: 0,
  mag: {},
  sinceShot: 9,
  target: null, // auto-aim: a person
  tgtT: 0,
  mesh: null,
  meshId: null,
  kick: 0,
  rec: 0, // recoil still to settle back out of the view
  hitT: 0,
  bloom: 0, // spread a long burst has opened up
  throwT: -1, // a grenade's throw: seconds into it, or -1
  helped: false,
};
const WPN_v = new V3(),
  WPN_o = new V3(),
  WPN_d = new V3(),
  WPN_aim = new V3(),
  WPN_m = new V3();
const WPN_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 });
const WPN_BOX = new THREE.BoxGeometry(1, 1, 1);
// round parts, unit size along +z: a cylinder, a taper (its wide end forward) and a cone (its point forward), and a
// ball; scaled per part like the boxes
const WPN_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).rotateX(Math.PI / 2),
  WPN_TAPER = new THREE.CylinderGeometry(0.5, 0.33, 1, 12).rotateX(Math.PI / 2),
  WPN_CONE = new THREE.CylinderGeometry(0.03, 0.5, 1, 12).rotateX(Math.PI / 2),
  WPN_SPH = new THREE.SphereGeometry(0.5, 12, 9);

/* ---- the guns themselves: real proportions, merged into one mesh. Gun space: +z down the barrel, +y up,
   origin at the middle of the grip where the hand closes ---- */
function WPN_model(id) {
  const parts = [],
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  const B = (w, h, d, x, y, z, c, rx) => {
    q.setFromEuler(e.set(rx || 0, 0, 0));
    parts.push({
      g: WPN_BOX,
      m: new THREE.Matrix4().compose(new V3(x, y, z), q, new V3(w, h, d)),
      c: col3(c),
    });
  };
  // a round part (barrels, tubes, scopes, the rocket's nose): geo along +z, scaled w x h x d, turned rx then ry
  const R = (geo, w, h, d, x, y, z, c, rx, ry) => {
    q.setFromEuler(e.set(rx || 0, ry || 0, 0));
    parts.push({ g: geo, m: new THREE.Matrix4().compose(new V3(x, y, z), q, new V3(w, h, d)), c: col3(c) });
  };
  const C = (w, h, d, x, y, z, c, rx) => R(WPN_CYL, w, h, d, x, y, z, c, rx);
  const UP = Math.PI / 2; // (turns a round part to stand upright)
  // a curved box magazine, as real ones are: segments each angled a little further forward at the bottom, from the
  // top at (y0, z0) down; the floorplate at the end
  const MAG = (w, dz, y0, z0, angles, len, c) => {
    let y = y0,
      z = z0,
      a = 0;
    for (const th of angles) {
      a = th;
      B(w, len + 0.006, dz, 0, y - (Math.cos(th) * len) / 2, z + (Math.sin(th) * len) / 2, c, -th);
      y -= Math.cos(th) * len;
      z += Math.sin(th) * len;
    }
    B(w + 0.004, 0.01, dz + 0.006, 0, y, z, 0x111214, -a);
  };
  if (id === 'pistol') {
    const poly = 0x1c1d1f,
      steel = 0x383b40,
      dark = 0x0c0c0d;
    B(0.03, 0.105, 0.046, 0, -0.004, -0.014, poly, 0.22); // grip, raked back like a real one
    B(0.032, 0.01, 0.05, 0, -0.058, -0.026, dark, 0.22); // magazine base plate
    B(0.03, 0.026, 0.158, 0, 0.058, 0.048, poly); // frame
    B(0.031, 0.031, 0.186, 0, 0.085, 0.044, steel); // slide
    B(0.033, 0.024, 0.03, 0, 0.084, -0.02, 0x2c2f33); // rear serrations
    C(0.014, 0.014, 0.008, 0, 0.083, 0.138, dark); // the muzzle
    B(0.024, 0.006, 0.052, 0, 0.03, 0.064, poly); // trigger guard
    B(0.006, 0.026, 0.006, 0, 0.04, 0.09, poly);
    B(0.006, 0.02, 0.008, 0, 0.038, 0.05, dark); // trigger
    B(0.006, 0.009, 0.008, 0, 0.104, 0.128, dark); // front sight
    B(0.026, 0.009, 0.01, 0, 0.104, -0.038, dark); // rear sight
  } else if (id === 'smg') {
    const poly = 0x1e1f21,
      steel = 0x2e3135;
    B(0.044, 0.07, 0.3, 0, 0.062, 0.07, poly); // receiver
    B(0.024, 0.012, 0.22, 0, 0.103, 0.06, steel); // top rail
    C(0.032, 0.032, 0.08, 0, 0.066, 0.255, steel); // barrel shroud
    C(0.016, 0.016, 0.03, 0, 0.066, 0.306, 0x18191b); // the barrel's end
    C(0.009, 0.009, 0.004, 0, 0.066, 0.322, 0x050505); // its bore
    B(0.032, 0.1, 0.044, 0, -0.008, -0.01, poly, 0.25); // grip
    MAG(0.026, 0.036, 0.036, 0.08, [0.06, 0.16, 0.27], 0.056, steel); // the curved magazine ahead of the grip
    B(0.012, 0.035, 0.2, 0.012, 0.06, -0.17, steel); // folding wire stock
    B(0.012, 0.035, 0.2, -0.012, 0.06, -0.17, steel);
    B(0.036, 0.09, 0.022, 0, 0.045, -0.28, poly); // butt plate
    B(0.006, 0.02, 0.008, 0, 0.022, 0.04, 0x0c0c0d); // trigger
  } else if (id === 'shotgun') {
    const black = 0x1b1c1e,
      steel = 0x3a3d42,
      wood = 0x6b4428;
    B(0.046, 0.065, 0.22, 0, 0.05, 0.06, black); // receiver
    C(0.026, 0.026, 0.52, 0, 0.078, 0.42, steel); // barrel
    C(0.024, 0.024, 0.4, 0, 0.044, 0.37, 0x2a2c2f); // magazine tube under it
    C(0.05, 0.054, 0.17, 0, 0.044, 0.33, wood); // the pump, round round the tube
    for (const z of [0.27, 0.3, 0.33, 0.36, 0.39]) C(0.052, 0.056, 0.008, 0, 0.044, z, 0x5a3820); // its grip grooves
    B(0.008, 0.01, 0.012, 0, 0.096, 0.67, 0xd8d8d0); // bead sight
    C(0.016, 0.016, 0.006, 0, 0.078, 0.683, 0x0c0c0d);
    B(0.038, 0.09, 0.05, 0, -0.008, -0.025, wood, 0.38); // wrist of the stock
    B(0.042, 0.075, 0.28, 0, 0.03, -0.19, wood, -0.1); // stock
    B(0.046, 0.13, 0.026, 0, 0.012, -0.335, 0x222222, -0.1); // recoil pad
    B(0.006, 0.02, 0.008, 0, 0.018, 0.03, 0x0c0c0d); // trigger
  } else if (id === 'grenade') {
    const olive = 0x3e4a2c,
      steel = 0x7c7f80;
    // the egg-shaped body (stacked boxes, wider in the middle), the fuse on top, the lever down one side
    R(WPN_SPH, 0.058, 0.076, 0.058, 0, 0.012, 0, olive); // the egg
    R(WPN_CYL, 0.028, 0.028, 0.014, 0, 0.055, 0, steel, UP); // fuse head
    R(WPN_CYL, 0.012, 0.012, 0.012, 0, 0.068, 0, steel, UP);
    B(0.008, 0.074, 0.014, 0.031, 0.022, 0, steel, 0); // the lever (spoon)
    B(0.004, 0.022, 0.022, -0.017, 0.067, 0, 0xb0b3b5); // the pull ring
  } else if (id === 'smoke') {
    const olive = 0x48523a,
      steel = 0x7c7f80;
    // a real one's size (6.4 cm across, 11.4 cm tall): the olive canister, the white band that says white smoke,
    // the fuse on top with its lever down the side and the pull ring, the emission holes round the top
    R(WPN_CYL, 0.064, 0.064, 0.114, 0, 0, 0, olive, UP);
    R(WPN_CYL, 0.0655, 0.0655, 0.022, 0, 0.03, 0, 0xe6e6df, UP);
    R(WPN_CYL, 0.05, 0.05, 0.006, 0, 0.058, 0, 0x2c3024, UP); // the top with its holes
    R(WPN_CYL, 0.026, 0.026, 0.016, 0, 0.068, 0, steel, UP); // fuse head
    B(0.008, 0.094, 0.014, 0.035, 0.022, 0, steel, 0); // the lever (spoon)
    B(0.004, 0.022, 0.022, -0.017, 0.08, 0, 0xb0b3b5); // the pull ring
  } else if (id === 'charge') {
    const od = 0x4f5636,
      tape = 0x8e9294;
    // an M112 demolition block to its real size (28 x 5 x 3.8 cm) in its olive film wrapper with the yellow
    // lettering along it; two turns of grey tape holding the receiver on top (its red light and its whip
    // antenna); the blasting cap pushed into one end, its two leads running up to the receiver
    B(0.051, 0.038, 0.279, 0, 0, 0, od);
    for (const x of [-0.012, -0.004, 0.004]) B(0.0028, 0.0015, 0.12, x, 0.0192, -0.055, 0x7e7442); // its print
    B(0.0515, 0.039, 0.004, 0, 0, 0.13, 0x3c4229); // the seam of the wrapper at the end
    B(0.04, 0.026, 0.07, 0, 0.032, 0.065, 0x1d1f21); // the receiver
    for (const z of [0.03, 0.1]) B(0.055, 0.069, 0.024, 0, 0.0125, z, tape);
    B(0.008, 0.004, 0.008, 0.01, 0.0455, 0.065, 0xd21c14); // its light
    B(0.006, 0.003, 0.006, -0.01, 0.0455, 0.065, 0x2a2c2e); // the arming switch
    R(WPN_CYL, 0.004, 0.004, 0.13, -0.012, 0.11, 0.045, 0x16181a, UP); // the antenna
    R(WPN_CYL, 0.0075, 0.0075, 0.05, 0, 0.004, -0.152, 0xb8bcc0); // the blasting cap
    B(0.003, 0.003, 0.18, 0.005, 0.0205, -0.06, 0xc0281e); // its leads, along the top to the receiver
    B(0.003, 0.003, 0.18, -0.004, 0.0205, -0.06, 0xd8c23a);
  } else if (id === 'molotov') {
    const glass = 0x5f7536,
      rag = 0xd8ccae;
    // a green glass bottle, its paper label, the rag stuffed in the neck with a corner hanging down
    R(WPN_CYL, 0.066, 0.066, 0.13, 0, 0, 0, glass, UP);
    R(WPN_CYL, 0.068, 0.068, 0.05, 0, -0.01, 0, 0xc8b37c, UP); // label
    R(WPN_TAPER, 0.066, 0.066, 0.06, 0, 0.095, 0, glass, UP); // the shoulder, narrowing up to the neck
    R(WPN_CYL, 0.026, 0.026, 0.06, 0, 0.14, 0, glass, UP); // neck
    B(0.032, 0.034, 0.032, 0, 0.18, 0, rag);
    B(0.01, 0.07, 0.028, 0.02, 0.15, 0, rag, 0.15); // the hanging corner
  } else if (id === 'bat') {
    // turned ash: the knob, a slim handle under black grip tape, swelling to the barrel and its rounded end
    const prof = [
      [0, -0.095],
      [0.022, -0.093],
      [0.024, -0.084],
      [0.014, -0.072],
      [0.0135, 0.1],
      [0.015, 0.2],
      [0.02, 0.32],
      [0.028, 0.45],
      [0.033, 0.58],
      [0.0335, 0.72],
      [0.03, 0.76],
      [0.018, 0.775],
      [0, 0.778],
    ].map((p) => new THREE.Vector2(p[0], p[1]));
    const lathe = (pts, c, r) => {
      const g = new THREE.LatheGeometry(pts, 12).rotateX(Math.PI / 2);
      if (r) g.scale(r, r, 1);
      parts.push({ g, m: new THREE.Matrix4(), c: col3(c) });
    };
    lathe(prof, 0xc49a62);
    lathe(prof.slice(2, 6), 0x1b1b1c, 1.08); // the tape over the handle
  } else if (id === 'knife') {
    // a fighting knife: the black grip with its finger grooves and pommel, the crossguard, then the satin blade,
    // its spine straight to the clip that drops to the point, a dark edge bevel down the belly
    const blk = 0x18191b,
      steel = 0xb9bec4,
      edge = 0x8d9399;
    B(0.024, 0.03, 0.11, 0, 0, 0, blk); // the grip
    for (const z of [-0.03, 0, 0.03]) B(0.026, 0.006, 0.012, 0, -0.016, z, 0x2b2d30); // the grooves
    B(0.028, 0.034, 0.016, 0, 0, -0.062, 0x3a3d41); // the pommel
    B(0.016, 0.06, 0.012, 0, 0.004, 0.061, 0x2b2d30); // the crossguard
    B(0.005, 0.032, 0.12, 0, 0.004, 0.128, steel); // the blade
    B(0.0052, 0.008, 0.12, 0, -0.009, 0.128, edge); // its edge
    B(0.005, 0.022, 0.04, 0, -0.001, 0.205, steel); // narrowing
    B(0.0048, 0.012, 0.026, 0, -0.004, 0.236, steel); // to the point
    B(0.006, 0.004, 0.1, 0, 0.0185, 0.12, 0x9aa0a6); // the spine
  } else if (id === 'launcher') {
    const olive = 0x4b5233,
      dark = 0x23251d,
      khaki = 0x7d7652;
    // the launch tube along the shoulder, most of it ahead of the grip, with the flared venturi behind
    C(0.1, 0.1, 1.0, 0, 0.115, 0.1, olive);
    R(WPN_TAPER, 0.15, 0.15, 0.09, 0, 0.115, -0.445, dark, 0, Math.PI); // the venturi, flaring out behind
    C(0.112, 0.112, 0.04, 0, 0.115, 0.58, dark); // muzzle ring
    // the rocket's warhead out of the front: its body, then the long ogive nose to the fuse
    C(0.086, 0.086, 0.05, 0, 0.115, 0.625, khaki);
    R(WPN_CONE, 0.086, 0.086, 0.18, 0, 0.115, 0.74, khaki);
    C(0.012, 0.012, 0.03, 0, 0.115, 0.84, 0x3a3d40); // the fuse
    // carry bands, the pistol grip and its trigger, the front grip, the shoulder rest, the sight on the left
    C(0.106, 0.106, 0.02, 0, 0.115, 0.3, dark);
    C(0.106, 0.106, 0.02, 0, 0.115, -0.2, dark);
    B(0.032, 0.1, 0.045, 0, 0.02, 0, dark, 0.25);
    B(0.006, 0.02, 0.008, 0, 0.05, 0.04, 0x0c0c0d);
    B(0.03, 0.09, 0.04, 0, 0.03, 0.28, dark, -0.1);
    B(0.11, 0.03, 0.16, 0, 0.055, -0.12, dark);
    B(0.03, 0.05, 0.09, -0.07, 0.15, 0.08, 0x3a3d40);
    B(0.03, 0.03, 0.004, -0.07, 0.155, 0.126, 0x3a5a7a); // its lens
  } else if (id === 'sniper') {
    const black = 0x18191b,
      steel = 0x34373b,
      od = 0x4a4f3a; // an olive-green synthetic stock, as the real ones often have
    B(0.044, 0.05, 0.25, 0, 0.07, 0.06, steel); // receiver
    C(0.02, 0.02, 0.62, 0, 0.078, 0.5, steel); // the long free-floated barrel
    C(0.034, 0.034, 0.07, 0, 0.078, 0.83, 0x111214); // muzzle brake
    B(0.008, 0.034, 0.05, 0, 0.078, 0.83, 0x0c0c0d); // its ports
    B(0.052, 0.058, 0.42, 0, 0.044, 0.25, od); // fore-end
    B(0.04, 0.1, 0.05, 0, -0.005, -0.03, od, 0.3); // pistol grip
    B(0.046, 0.085, 0.3, 0, 0.045, -0.2, od); // stock
    B(0.026, 0.03, 0.12, 0, 0.1, -0.2, od); // cheek rest
    B(0.05, 0.14, 0.03, 0, 0.03, -0.36, 0x151618); // recoil pad
    B(0.03, 0.06, 0.07, 0, 0.01, 0.06, black); // box magazine
    B(0.006, 0.02, 0.008, 0, 0.015, 0.02, 0x0c0c0d); // trigger
    B(0.07, 0.012, 0.012, 0.04, 0.075, -0.02, steel); // bolt handle
    B(0.022, 0.022, 0.022, 0.078, 0.07, -0.02, black); // its knob
    // the scope: tube, objective bell (lens at the front), eyepiece, turrets on top and the side, two rings
    C(0.034, 0.034, 0.3, 0, 0.138, 0.06, black);
    R(WPN_TAPER, 0.06, 0.06, 0.06, 0, 0.138, 0.215, black); // the objective bell, flaring to the front
    C(0.06, 0.06, 0.03, 0, 0.138, 0.258, black);
    C(0.052, 0.052, 0.004, 0, 0.138, 0.274, 0x3a5a7a); // its lens
    R(WPN_TAPER, 0.046, 0.046, 0.05, 0, 0.138, -0.105, black, 0, Math.PI); // the eyepiece, flaring back
    C(0.046, 0.046, 0.03, 0, 0.138, -0.145, black);
    R(WPN_CYL, 0.026, 0.026, 0.03, 0, 0.17, 0.06, black, UP); // the elevation turret on top
    R(WPN_CYL, 0.026, 0.026, 0.03, 0.034, 0.138, 0.06, black, 0, UP); // the windage turret on the side
    for (const z of [-0.01, 0.13]) B(0.044, 0.036, 0.02, 0, 0.112, z, black);
    // the bipod's legs folded up under the fore-end
    for (const sx of [-1, 1]) B(0.012, 0.012, 0.2, sx * 0.014, 0.012, 0.36, black);
  } else if (id === 'flamer') {
    const black = 0x1b1c1e,
      dark = 0x33373b,
      steel = 0x6d7277,
      red = 0xa3231c;
    B(0.06, 0.08, 0.3, 0, 0.06, 0.08, dark); // the body
    C(0.05, 0.05, 0.46, 0, 0.075, 0.45, steel); // the barrel
    C(0.08, 0.08, 0.14, 0, 0.075, 0.74, black); // the nozzle's shroud
    for (let k = 0; k < 4; k++) B(0.084, 0.01, 0.012, 0, 0.075, 0.7 + k * 0.025, 0x0c0c0d); // its vents
    C(0.03, 0.03, 0.02, 0, 0.075, 0.815, 0x3a3d40); // the nozzle
    B(0.02, 0.03, 0.06, 0, 0.125, 0.72, black); // the igniter on top
    C(0.12, 0.12, 0.36, 0, -0.03, 0.34, red); // the fuel canister slung under the barrel
    C(0.1, 0.1, 0.02, 0, -0.03, 0.525, 0x7a1a14); // its end caps
    C(0.1, 0.1, 0.02, 0, -0.03, 0.155, 0x7a1a14);
    R(WPN_CYL, 0.036, 0.036, 0.016, 0, 0.034, 0.25, 0xe9e9e4, UP); // its pressure gauge, face up
    B(0.012, 0.03, 0.012, 0, 0.03, 0.18, black); // the valve
    B(0.03, 0.1, 0.045, 0, -0.01, -0.012, black, 0.3); // the rear grip
    B(0.03, 0.11, 0.04, 0, -0.03, 0.56, black, 0.15); // the front grip under the barrel
    B(0.006, 0.02, 0.008, 0, 0.012, 0.04, 0x0c0c0d); // the trigger
    B(0.05, 0.07, 0.05, 0, 0.06, -0.1, black); // the end cap
  } else if (id === 'minigun') {
    // the rear spade grips are where the right hand closes (the origin); the receiver ahead of them, the barrels
    // turning about an axis 4 cm up: their cluster goes in a mesh of its own (userData.spin) so it can turn
    const dark = 0x2b2d30,
      black = 0x17181a,
      steel = 0x3a3d41,
      olive = 0x4a5232,
      AY = 0.045;
    B(0.11, 0.12, 0.2, 0, AY, 0.13, dark); // the receiver
    B(0.112, 0.02, 0.2, 0, AY + 0.065, 0.13, black); // its top cover
    C(0.064, 0.064, 0.13, 0.075, AY - 0.02, 0.12, steel); // the drive motor down the right side
    C(0.05, 0.05, 0.02, 0.075, AY - 0.02, 0.195, black);
    for (const sx of [-1, 1]) {
      B(0.024, 0.13, 0.03, sx * 0.05, -0.02, -0.005, black, 0.12); // the two rear grips
      B(0.014, 0.014, 0.05, sx * 0.05, AY + 0.03, 0.02, dark); // their mounts
    }
    B(0.012, 0.016, 0.012, 0.05, 0.035, 0.015, 0xb22222); // the firing button on the right grip
    // the carry handle across the top, for the left hand
    B(0.02, 0.07, 0.02, 0, AY + 0.11, 0.08, black);
    B(0.02, 0.07, 0.02, 0, AY + 0.11, 0.2, black);
    C(0.026, 0.026, 0.14, 0, AY + 0.15, 0.14, black);
    // the ammunition box hung on the left, and the belt chute curving up into the receiver
    B(0.1, 0.14, 0.17, -0.12, -0.06, 0.12, olive);
    B(0.104, 0.02, 0.174, -0.12, 0.005, 0.12, 0x3a4027);
    for (let k = 0; k < 4; k++)
      B(0.03, 0.03, 0.05, -0.085 + k * 0.012, 0.02 + k * 0.012, 0.13, 0x2a2d22, -0.3 + k * 0.2);
    const k0 = parts.length;
    // the rotor at the front of the receiver, the six barrels round it and the clamps that hold them together
    C(0.1, 0.1, 0.1, 0, 0, 0.28, dark);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      C(0.022, 0.022, 0.54, Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0.58, steel);
    }
    C(0.1, 0.1, 0.022, 0, 0, 0.5, black);
    C(0.096, 0.096, 0.03, 0, 0, 0.84, black);
    C(0.03, 0.03, 0.55, 0, 0, 0.58, black); // the spindle down the middle
    W_spin = parts.splice(k0);
    W_spinY = AY;
  } else if (id === 'rifle') {
    const black = 0x202124,
      grey = 0x2a2c2f,
      steel = 0x34373b;
    B(0.044, 0.052, 0.27, 0, 0.078, 0.09, black); // upper receiver
    B(0.04, 0.04, 0.2, 0, 0.036, 0.05, grey); // lower
    C(0.052, 0.056, 0.27, 0, 0.076, 0.36, grey); // the round handguard
    for (let k = 0; k < 6; k++) B(0.054, 0.006, 0.026, 0, 0.076, 0.25 + k * 0.045, 0x161719); // its vent slots
    C(0.018, 0.018, 0.2, 0, 0.078, 0.58, steel); // barrel
    C(0.026, 0.026, 0.05, 0, 0.078, 0.7, 0x111214); // flash hider
    for (const sx of [-1, 1]) B(0.004, 0.026, 0.03, sx * 0.012, 0.078, 0.71, 0x050505); // its slots
    B(0.01, 0.06, 0.02, 0, 0.125, 0.47, black); // front sight post
    C(0.034, 0.036, 0.1, 0, 0.124, 0.09, 0x151618); // the optic's tube
    B(0.024, 0.016, 0.07, 0, 0.1065, 0.09, 0x151618); // its mount
    C(0.03, 0.032, 0.003, 0, 0.124, 0.141, 0x3a5a7a); // its lens
    MAG(0.028, 0.054, 0.03, 0.135, [0.1, 0.22, 0.36], 0.062, black); // the magazine, curving forward at the bottom as a real one does (it was raked back, like the grip)
    B(0.03, 0.1, 0.045, 0, -0.01, -0.012, black, 0.3); // grip
    B(0.04, 0.072, 0.25, 0, 0.056, -0.2, black); // stock
    B(0.045, 0.125, 0.028, 0, 0.04, -0.33, 0x151618); // butt
    B(0.006, 0.02, 0.008, 0, 0.012, 0.04, 0x0c0c0d); // trigger
  }
  const m = new THREE.Mesh(mergeParts(parts, true), WPN_MAT);
  m.castShadow = true;
  m.userData.muzzle = new V3(0, ...WPN_MUZZLE[id]);
  if (W_spin) {
    const b = new THREE.Mesh(mergeParts(W_spin, true), WPN_MAT);
    b.position.y = W_spinY;
    b.castShadow = true;
    m.add(b);
    m.userData.spin = b;
    W_spin = null;
  }
  return m;
}
let W_spin = null,
  W_spinY = 0;
const WPN_MUZZLE = {
  pistol: [0.084, 0.15],
  smg: [0.066, 0.31],
  shotgun: [0.078, 0.7],
  rifle: [0.078, 0.74],
  sniper: [0.078, 0.87],
  launcher: [0.115, 0.62],
  minigun: [0.045, 0.87],
  flamer: [0.075, 0.83],
  grenade: [0, 0],
  smoke: [0, 0],
  molotov: [0, 0],
  charge: [0, 0],
  bat: [0, 0.7],
  knife: [0, 0.22],
};
// the gun's mesh (placed each frame by WPN_pose)
function WPN_hold(id) {
  if (WPN.meshId === id && WPN.mesh) return WPN.mesh;
  if (WPN.mesh) {
    WPN.mesh.parent && WPN.mesh.parent.remove(WPN.mesh);
    WPN.mesh.geometry.dispose();
    if (WPN.mesh.userData.spin) WPN.mesh.userData.spin.geometry.dispose(); // (a rotary gun's barrels)
  }
  WPN.mesh = id ? WPN_model(id) : null;
  WPN.meshId = id;
  return WPN.mesh;
}
function WPN_muzzle(out) {
  const m = WPN.mesh;
  if (!m || !m.parent) return out.set(PL.x, PL.y + 1.35, PL.z);
  m.updateWorldMatrix(true, false);
  return out.copy(m.userData.muzzle).applyMatrix4(m.matrixWorld);
}

/* ---- barrel heat: each shot warms the barrel (a full-power rifle or shotgun round more than a pistol's), and
   once you stop, a hot one trails a thin thread of smoke up from the muzzle for a few seconds as it cools, as
   a real gun does after a long string of fire. Only from the gun in your hands and while it is on show ---- */
const WPN_HEAT = { pistol: 0.09, smg: 0.05, shotgun: 0.26, rifle: 0.07, sniper: 0.3, minigun: 0.018 };
function WPN_smokeTick(dt) {
  if (WPN.heatId !== WPN.cur) {
    WPN.heatId = WPN.cur;
    WPN.heat = 0;
  }
  if (!WPN.heat) return;
  WPN.heat = Math.max(0, WPN.heat - dt * 0.15);
  const m = WPN.mesh;
  if (WPN.sinceShot < 0.18 || WPN.heat < 0.12 || !m || !m.parent || !m.visible) return;
  WPN.smokeT = (WPN.smokeT || 0) - dt * (3 + WPN.heat * 15);
  if (WPN.smokeT > 0) return;
  WPN.smokeT += 1;
  const mz = WPN_muzzle(WPN_m);
  if (d2(mz.x, mz.z, camera.position.x, camera.position.z) > 70 * 70) return;
  FX_spawn(FX_KIND.wisp, mz.x, mz.y + 0.01, mz.z, rand(-0.07, 0.07), rand(0.12, 0.28), rand(-0.07, 0.07)).s =
    0.55 + WPN.heat * 0.7;
}

/* ---- owning, switching and ammunition ---- */
function WPN_owned() {
  return WPN_LIST.filter((id) => S.guns.includes(id));
}
function WPN_ammo(id) {
  return (S.ammo && S.ammo[id]) || 0;
}
function WPN_select(id, quiet) {
  if (id && !S.guns.includes(id)) return;
  WPN.cur = id;
  WPN.reloadT = 0;
  WPN.throwT = -1;
  WPN.target = null;
  if (id && WPN.mag[id] === undefined) WPN.mag[id] = Math.min(WPN_DEFS[id].mag, WPN_ammo(id));
  if (!quiet) {
    sfx(id ? 'draw' : 'holster');
    toast(id ? WPN_DEFS[id].name : 'Hands free', 900);
  }
  WPN_hud(true);
}
function WPN_cycle(dir) {
  const list = [null, ...WPN_owned()];
  if (list.length < 2) {
    if (!dir) toast('No weapons yet. The gun shop is on the map.', 1800);
    return;
  }
  const i = list.indexOf(WPN.cur);
  WPN_select(list[(i + (dir || 1) + list.length) % list.length]);
}
function WPN_give(id, rounds) {
  if (!S.guns.includes(id)) S.guns.push(id);
  WPN_addAmmo(id, rounds);
}
function WPN_addAmmo(id, n) {
  const d = WPN_DEFS[id];
  S.ammo[id] = Math.min(d.max, WPN_ammo(id) + n);
  if (WPN.mag[id] === undefined || WPN.mag[id] === 0) WPN.mag[id] = Math.min(d.mag, S.ammo[id]);
  WPN_hud(true);
}
function WPN_reload() {
  const id = WPN.cur;
  if (!id || WPN.reloadT > 0) return;
  const d = WPN_DEFS[id];
  if (WPN.mag[id] >= d.mag || WPN_ammo(id) <= WPN.mag[id]) return;
  WPN.reloadT = d.reload;
  sfx('reload');
}

/* ---- keyboard, mouse and controller (touch uses the FIRE button, see input.js) ---- */
/* ---- the weapon wheel: hold Q (or the controller's left bumper, or press and hold the weapon on the HUD);
   time slows while it is open; move the mouse or the right stick towards a weapon (or tap it), let go to take
   it. Weapons not bought yet show dimmed, so you know what the gun shop has ---- */
const WPN_SLOTS = [null, ...WPN_LIST];
const WPN_WHEEL = { open: false, by: null, sel: 0, ax: 0, ay: 0, built: false };
function WPN_wheelOpen(by) {
  if (WPN_WHEEL.open || STATE !== 'play' || IN.blocked || PL.state !== 'foot' || PL.indoor) return;
  if (!S.guns.length) {
    toast('No weapons yet. The gun shop is on the map.', 1800);
    return;
  }
  const W = WPN_WHEEL;
  W.open = true;
  W.by = by;
  W.ax = W.ay = 0;
  W.sel = Math.max(0, WPN_SLOTS.indexOf(WPN.cur));
  const el = $('UI_wheel'),
    n = WPN_SLOTS.length,
    // round enough that the 76 px slots never touch, however many guns there are
    R = Math.max(innerWidth < 500 ? 96 : 116, Math.ceil(84 / (2 * Math.sin(Math.PI / n)))),
    // and scaled down to fit a phone's screen (fourteen slots round a ring are 450 px across: wider than a phone
    // held either way, which cut the slots at the sides off)
    fit = Math.min(1, (Math.min(innerWidth, innerHeight) - 16) / (2 * R + 80));
  el.innerHTML =
    `<div class="ring" style="transform:scale(${fit.toFixed(3)})">` +
    WPN_SLOTS.map((id, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2,
        own = id === null || S.guns.includes(id);
      const sub = !own ? 'Gun shop' : id && !WPN_DEFS[id].melee ? String(WPN_ammo(id)) : '';
      return `<button class="ws${own ? '' : ' locked'}" data-i="${i}" style="transform:translate(${(Math.cos(a) * R).toFixed(1)}px,${(Math.sin(a) * R).toFixed(1)}px)">${UI_icon(id || 'fist')}<small>${sub}</small></button>`;
    }).join('') +
    '<div class="wmid"><b></b><small></small></div></div>';
  el.hidden = false;
  WPN_wheelMark();
  sfx('click');
}
function WPN_wheelMark() {
  const el = $('UI_wheel'),
    id = WPN_SLOTS[WPN_WHEEL.sel],
    own = id === null || S.guns.includes(id);
  el.querySelectorAll('.ws').forEach((b, i) => b.classList.toggle('on', i === WPN_WHEEL.sel));
  el.querySelector('.wmid b').textContent = id ? WPN_DEFS[id].name : 'Hands';
  el.querySelector('.wmid small').textContent = !id
    ? 'Put your weapon away'
    : own
      ? WPN_DEFS[id].knife
        ? 'Stab with FIRE · silent from behind'
        : WPN_DEFS[id].melee
          ? 'Swing it with FIRE'
          : `${WPN_ammo(id)} ${WPN_DEFS[id].thrown ? 'left' : 'rounds'}`
      : `${money(WPN_DEFS[id].price)} at the gun shop`;
}
function WPN_wheelClose(pick) {
  if (!WPN_WHEEL.open) return;
  WPN_WHEEL.open = false;
  $('UI_wheel').hidden = true;
  const id = WPN_SLOTS[WPN_WHEEL.sel];
  if (pick && (id === null || S.guns.includes(id)) && id !== WPN.cur) WPN_select(id);
}
// each frame before you move: steer the pick with the mouse or stick (not the camera), and say whether
// time should run slow
function WPN_wheelTick() {
  const W = WPN_WHEEL;
  if (!W.open) return false;
  if (STATE !== 'play' || PL.state !== 'foot' || PL.indoor) {
    WPN_wheelClose(false);
    return false;
  }
  let dx = IN.lx,
    dy = IN.ly;
  if (PAD.s && (Math.abs(PAD.s.rx) > 0.3 || Math.abs(PAD.s.ry) > 0.3)) {
    dx = PAD.s.rx * 60;
    dy = PAD.s.ry * 60;
    W.ax = W.ay = 0;
  }
  IN.lx = IN.ly = 0;
  W.ax += dx;
  W.ay += dy;
  const l = Math.hypot(W.ax, W.ay);
  if (l > 70) {
    W.ax *= 70 / l;
    W.ay *= 70 / l;
  }
  if (l > 22) {
    const n = WPN_SLOTS.length,
      i = (Math.round(((Math.atan2(W.ay, W.ax) + Math.PI / 2) / (Math.PI * 2)) * n) + n) % n;
    if (i !== W.sel) {
      W.sel = i;
      WPN_wheelMark();
      sfx('click');
    }
  }
  if (W.by === 'pad' && !(PAD.s && PAD.s.b[4] > 0.5)) WPN_wheelClose(true);
  return W.open;
}
addEventListener('keyup', (e) => {
  if (e.code === 'KeyQ' && WPN_WHEEL.by === 'key') WPN_wheelClose(true);
});
addEventListener('blur', () => WPN_wheelClose(false));
(() => {
  const el = $('UI_wheel');
  if (!el) return;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.ws');
    if (b) WPN_WHEEL.sel = +b.dataset.i;
    WPN_wheelClose(!!b);
  });
})();

addEventListener('keydown', (e) => {
  if (IN.blocked || e.repeat || STATE !== 'play') return;
  if (e.code === 'KeyQ' && PL.state === 'foot') WPN_wheelOpen('key');
  // guns are for on foot: in a vehicle the keys would swap the tank's or helicopter's readout for a gun's
  if (PL.state !== 'foot') return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  else if (e.code === 'KeyT') WPN_cycle(1);
  else if (e.code === 'Digit1') WPN_select(null);
  else if (/^Digit[2-9]$/.test(e.code)) {
    const id = WPN_owned()[+e.code.slice(5) - 2];
    if (id) WPN_select(id);
  }
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (IN.blocked || MOBILE) return;
  // the first click only captures the mouse: shots need it captured (or the drag-to-look fallback held)
  if (e.button === 0 && (document.pointerLockElement === renderer.domElement || WPN.aimHeld)) WPN.trig = true;
  if (e.button === 2) WPN.aimHeld = true;
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) WPN.trig = false;
  if (e.button === 2) WPN.aimHeld = false;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => (WPN.trig = WPN.aimHeld = false));
// can the player use a gun right now?
function WPN_ready() {
  return (
    STATE === 'play' &&
    PL.state === 'foot' &&
    !PL.indoor &&
    !PL.swim &&
    !PL.para &&
    !PL.freefall &&
    !PL.climb &&
    !(PL.knock > 0) &&
    !PL.enter &&
    PL.exitT >= 1
  );
}
// raised: the body turns to the aim and walks instead of running
function WPN_aiming() {
  return WPN.cur !== null && WPN.raise > 0.4;
}
// the heading the body turns to while aiming, or null
function WPN_faceH() {
  if (!WPN.cur || WPN.raise < 0.15) return null;
  const t = WPN.target;
  return t ? Math.atan2(t.x - PL.x, t.z - PL.z) : CAM.yaw;
}

/* ---- auto-aim (touch, controller): the nearest person in front, in plain view ---- */
function WPN_valid(p) {
  return p && !p.gone && !p.mate && p.state !== 'knocked' && !p.dead && d2(p.x, p.z, PL.x, PL.z) < 48 * 48;
}
function WPN_pickTarget() {
  let best = null,
    bs = 1e9;
  const cone = IN.mode === 'touch' ? 0.62 : 0.42;
  for (const p of PEDS) {
    if (!WPN_valid(p)) continue;
    const dx = p.x - PL.x,
      dz = p.z - PL.z,
      dd = Math.hypot(dx, dz);
    if (dd < 0.8 || Math.abs(p.y - PL.y) > 8) continue;
    const da = Math.abs(wrapA(Math.atan2(dx, dz) - CAM.yaw));
    if (da > cone) continue;
    const s = da * 40 + dd + (p.cop && WANTED.level ? -6 : 0);
    if (s >= bs) continue;
    if (segBlock(PL.x, PL.y + 1.45, PL.z, p.x, p.y + 1.25, p.z) < 1) continue;
    best = p;
    bs = s;
  }
  return best;
}

/* ---- a shot: what the ray meets first ---- */
const WPN_HIT = { t: 0, kind: null, obj: null, head: false, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
let WPN_castSkip = null;
function WPN_cast(O, D, t0, range) {
  const H = WPN_HIT;
  H.t = range;
  H.kind = null;
  H.obj = null;
  H.head = false;
  // walls, roofs and everything solid
  const ax = O.x + D.x * t0,
    ay = O.y + D.y * t0,
    az = O.z + D.z * t0;
  const f = segBlock(ax, ay, az, O.x + D.x * range, O.y + D.y * range, O.z + D.z * range);
  if (f < 1) {
    H.t = t0 + f * (range - t0);
    H.kind = 'world';
  }
  // the ground (the street under the shot, refined once where it lands), and the sea
  if (D.y < -0.004) {
    let g = Math.max(groundAt(PL.x, PL.z, PL.y + 0.5), 0);
    let tg = (O.y - g) / -D.y;
    if (tg > t0 && tg < H.t) {
      g = groundAt(O.x + D.x * tg, O.z + D.z * tg, O.y + D.y * tg + 0.5);
      tg = (O.y - g) / -D.y;
    }
    if (tg > t0 && tg < H.t) {
      H.t = tg;
      H.kind = isWater(O.x + D.x * tg, O.z + D.z * tg) ? 'water' : 'ground';
    }
  }
  // people: an upright capsule each
  const hl = Math.hypot(D.x, D.z);
  if (hl > 1e-4)
    for (const p of PEDS) {
      if (p.state === 'knocked' || p.gone || p.mate) continue; // (never your own partner)
      const rx = p.x - O.x,
        rz = p.z - O.z;
      const tc = (rx * D.x + rz * D.z) / (hl * hl);
      if (tc < t0 || tc > H.t + 0.5) continue;
      const cx = O.x + D.x * tc - p.x,
        cz = O.z + D.z * tc - p.z,
        dh = cx * cx + cz * cz,
        r = 0.27;
      if (dh > r * r) continue;
      const t = tc - Math.sqrt(r * r - dh) / hl,
        y = O.y + D.y * t - p.y;
      if (t < t0 || t > H.t || y < 0.05 || y > 1.72) continue;
      H.t = t;
      H.kind = 'ped';
      H.obj = p;
      H.head = y > 1.46;
    }
  // vehicles: a box each, turned with the vehicle: not the one you are in, or for a shell or rocket the one that
  // fired it (the army's rockets can hit yours)
  const skip = WPN_castSkip || PL.veh;
  for (const v of VEHICLES) {
    if (v === skip) continue;
    const rx = v.pos.x - O.x,
      rz = v.pos.z - O.z,
      reach = v.def.len * 0.6 + 1;
    const tc = rx * D.x + rz * D.z;
    if (tc < t0 - reach || tc > H.t + reach) continue;
    const s = Math.sin(v.h),
      c = Math.cos(v.h);
    const ox = O.x - v.pos.x,
      oy = O.y - v.pos.y,
      oz = O.z - v.pos.z;
    const lo = [ox * c - oz * s, oy, ox * s + oz * c],
      ld = [D.x * c - D.z * s, D.y, D.x * s + D.z * c];
    const mn = [-v.def.wid / 2, 0.15, -v.def.len / 2],
      mx = [v.def.wid / 2, v.def.hgt * 0.92, v.def.len / 2];
    let a = t0,
      b = H.t,
      ok = true;
    for (let k = 0; k < 3 && ok; k++) {
      if (Math.abs(ld[k]) < 1e-9) {
        if (lo[k] < mn[k] || lo[k] > mx[k]) ok = false;
        continue;
      }
      let u = (mn[k] - lo[k]) / ld[k],
        w = (mx[k] - lo[k]) / ld[k];
      if (u > w) [u, w] = [w, u];
      a = Math.max(a, u);
      b = Math.min(b, w);
      if (a > b) ok = false;
    }
    if (ok && a < H.t) {
      H.t = a;
      H.kind = 'veh';
      H.obj = v;
    }
  }
  if (GAS.list.length) GAS_ray(O, D, t0, H);
  H.x = O.x + D.x * H.t;
  H.y = O.y + D.y * H.t;
  H.z = O.z + D.z * H.t;
  return H;
}

/* ---- firing ---- */
function WPN_fire() {
  const id = WPN.cur,
    d = WPN_DEFS[id];
  if (d.melee) return;
  if (d.thrown) return NADE_start();
  if (WPN.mag[id] <= 0) {
    if (WPN_ammo(id) > 0) WPN_reload();
    else if (WPN.cool <= 0) {
      sfx('dry');
      WPN.cool = 0.35;
      toast('Out of ammo. Buy more at the gun shop.', 1500);
    }
    return;
  }
  WPN.mag[id]--;
  S.ammo[id] = Math.max(0, WPN_ammo(id) - 1);
  WPN.cool = d.rate;
  WPN.sinceShot = 0;
  WPN.kick = 1;
  const mz = WPN_muzzle(WPN_m);
  if (d.launcher) return WPN_launch(d, mz);
  if (d.flamer) return FLM_shoot(mz);
  WPN.heat = Math.min(1, (WPN.heat || 0) + (WPN_HEAT[id] || 0.08));
  // where the shot goes: the camera's aim, or the target's chest. The spread opens up when moving, firing
  // from the hip and over a long burst
  const moving = Math.hypot(PL.vx, PL.vz) > 1;
  let sp = d.spread * (moving ? 1.8 : 1) * (WPN.raise < 0.8 ? 1.5 : 1) + WPN.bloom;
  if (PL.veh) sp = sp * 2.2 + Math.min(0.015, PL.veh.speed * 0.0005); // one-handed out of a car window
  if (d.bloom) WPN.bloom = Math.min(d.bloom * 10, WPN.bloom + d.bloom);
  const scoped = WPN_scoped();
  if (d.scope && !scoped) sp = Math.max(sp, d.hip);
  let t0;
  const tg = !scoped && WPN_valid(WPN.target) ? WPN.target : null;
  if (tg) {
    WPN_o.copy(mz);
    WPN_aim.set(tg.x, tg.y + 1.22, tg.z)
      .sub(mz)
      .normalize();
    t0 = 0.05;
  } else {
    WPN_o.copy(camera.position);
    camera.getWorldDirection(WPN_aim);
    // skip whatever is between the camera and you
    t0 =
      Math.max(
        0,
        (PL.x - WPN_o.x) * WPN_aim.x + (PL.y + 1.3 - WPN_o.y) * WPN_aim.y + (PL.z - WPN_o.z) * WPN_aim.z,
      ) + 0.35;
  }
  // one bullet, or a shotgun's pellets; each stopped by whatever is in front of the barrel first
  const n = d.pellets || 1;
  let hitP = null,
    hx = 0,
    hz = 0;
  for (let i = 0; i < n; i++) {
    WPN_d.set(WPN_aim.x + rand(-sp, sp), WPN_aim.y + rand(-sp, sp), WPN_aim.z + rand(-sp, sp)).normalize();
    const H = WPN_cast(WPN_o, WPN_d, t0, d.range);
    if (H.kind !== null || !tg) {
      const f = segBlock(mz.x, mz.y, mz.z, H.x, H.y, H.z);
      if (f < 0.98) {
        H.x = mz.x + (H.x - mz.x) * f;
        H.y = mz.y + (H.y - mz.y) * f;
        H.z = mz.z + (H.z - mz.z) * f;
        H.kind = 'world';
        H.obj = null;
      }
    }
    if (i < 3) WPN_tracer(mz, H);
    WPN_impact(H, d);
    if (H.kind === 'ped' && (!hitP || (H.obj.cop && !hitP.cop) || (H.obj.dead && !hitP.dead))) hitP = H.obj;
    hx = H.x;
    hz = H.z;
  }
  // flash, smoke and the spent case (a shotgun's red shell flies out as the pump is worked)
  const fx = WPN_aim.x,
    fz = WPN_aim.z;
  FX_spawn(FX_KIND.mflash, mz.x + fx * 0.04, mz.y, mz.z + fz * 0.04, 0, 0, 0).s = d.pellets
    ? 1.7
    : d.long
      ? 1.25
      : 1;
  FX_spawn(FX_KIND.gunsmoke, mz.x, mz.y, mz.z, fx * 0.8, 0.25, fz * 0.8);
  const rx = Math.cos(PL.h),
    rz = -Math.sin(PL.h),
    back = d.long ? 0.45 : 0.12;
  const cs = FX_spawn(
    d.shell ? FX_KIND.shell : FX_KIND.brass,
    mz.x - fx * back,
    mz.y + 0.02,
    mz.z - fz * back,
    -rx * 2.2,
    2.4,
    -rz * 2.2,
  );
  cs.gy = PL.y + 0.02;
  if (d.shell) cs.wait = 0.4;
  sfx(d.snd);
  CAM.shake = Math.min(1, CAM.shake + (d.pellets ? 0.22 : d.long ? 0.05 : 0.07));
  // the muzzle climbs, then settles back on target (see updateWeapons)
  if (!tg) {
    const k = d.kick * (0.7 + Math.random() * 0.5);
    CAM.pitch -= k;
    CAM.yaw += rand(-0.3, 0.3) * k;
    WPN.rec += k;
  }
  WPN_alarm(hitP, hx, hz);
  WPN_hud(true);
  if (WPN.mag[id] <= 0 && WPN_ammo(id) > 0) setTimeout(WPN_reload, 180);
}
// the launcher: the rocket leaves the tube for where the crosshair is (or the person auto-aim has picked), with a
// back-blast of smoke and grit out of the rear of the tube
function WPN_launch(d, mz) {
  const tg = WPN_valid(WPN.target) ? WPN.target : null;
  if (tg) WPN_v.set(tg.x, tg.y + 1.1, tg.z);
  else {
    WPN_o.copy(camera.position);
    camera.getWorldDirection(WPN_aim);
    const t0 =
      Math.max(
        0,
        (PL.x - WPN_o.x) * WPN_aim.x + (PL.y + 1.3 - WPN_o.y) * WPN_aim.y + (PL.z - WPN_o.z) * WPN_aim.z,
      ) + 0.35;
    const H = WPN_cast(WPN_o, WPN_aim, t0, d.range);
    WPN_v.set(H.x, H.y, H.z);
  }
  WPN_d.copy(WPN_v).sub(mz).normalize();
  // the seeker locks on to an aircraft in the air close to the line of the shot
  let lock = null,
    best = 0.22;
  for (const o of VEHICLES) {
    if (o.dead || o.ground || (o.kind !== 'heli' && o.kind !== 'plane')) continue;
    WPN_o.set(o.pos.x, o.pos.y + 1.5, o.pos.z).sub(mz);
    const dist = WPN_o.length(),
      a = WPN_d.angleTo(WPN_o);
    if (dist < 320 && a < best) ((best = a), (lock = o));
  }
  TANK_rocket(mz, WPN_d, 45, null, null, lock);
  const bx = mz.x - WPN_d.x * 1.3,
    by = mz.y - WPN_d.y * 1.3,
    bz = mz.z - WPN_d.z * 1.3;
  FX_spawn(FX_KIND.flash, mz.x, mz.y, mz.z, 0, 0, 0).s = 1.2;
  FX_spawn(FX_KIND.mflash, bx, by, bz, 0, 0, 0).s = 2.6;
  for (let i = 0; i < (MOBILE ? 5 : 9); i++)
    FX_spawn(
      FX_KIND.smoke,
      bx,
      by,
      bz,
      -WPN_d.x * rand(3, 8) + rand(-1.2, 1.2),
      rand(0, 1.2),
      -WPN_d.z * rand(3, 8) + rand(-1.2, 1.2),
    );
  sfx('rocket', 0);
  CAM.shake = Math.min(1, CAM.shake + 0.25);
  CAM.pitch -= d.kick;
  WPN.rec += d.kick;
  WPN_alarm(null, mz.x, mz.z);
  WPN_hud(true);
  if (WPN.mag[WPN.cur] <= 0 && WPN_ammo(WPN.cur) > 0) setTimeout(WPN_reload, 300);
}
function WPN_impact(H, d) {
  if (H.kind === 'ped') {
    const p = H.obj,
      dmg = d.dmg * (H.head ? 3.2 : 1) * (d.falloff ? clamp(1.35 - H.t / d.falloff, 0.25, 1) : 1);
    p.hp = (p.hp === undefined ? 100 : p.hp) - dmg;
    WPN_flashHit();
    FX_burst('hit', H.x, H.y, H.z, 1.2, 5);
    if (p.hp <= 0) {
      const f = d.pellets ? 5.5 : 2.6; // a shotgun blast throws them back
      knockPed(p, WPN_d.x * f, WPN_d.z * f, d.pellets ? 6 : 3);
      p.vy = d.pellets ? 1.6 : 0.6;
      p.down = 1e9; // they stay down
      p.dead = true;
      p.spin = 0;
    } else {
      // hit but standing: a cry, a stagger, then running for it (an officer keeps coming)
      PED_voice(p, 'yelp');
      if (!p.cop) {
        p.thx = PL.x;
        p.thz = PL.z;
        p.state = 'flee';
        p.t = 0;
      }
      p.x += WPN_d.x * 0.12;
      p.z += WPN_d.z * 0.12;
    }
    sfx('hitflesh', Math.hypot(H.x - PL.x, H.z - PL.z));
  } else if (H.kind === 'veh') {
    const v = H.obj;
    VH_bulletHole(v, H.x, H.y, H.z, WPN_d, !!d.pellets); // (before the damage, which may blow it up)
    v.damage(d.vdmg);
    VH_shotTyre(v, H.x, H.y, H.z);
    CAR_alarm(v);
    FX_crash(H.x, H.y, H.z, -WPN_d.x, -WPN_d.z, 6);
    sfx('ricochet', Math.hypot(H.x - PL.x, H.z - PL.z));
  } else if (H.kind === 'gas') {
    GAS_hit(H.obj, Math.max(6, d.vdmg), WPN_castSkip && WPN_castSkip !== PL.veh);
    FX_crash(H.x, H.y, H.z, -WPN_d.x, -WPN_d.z, 4);
    sfx('ricochet', Math.hypot(H.x - PL.x, H.z - PL.z));
  } else if (H.kind === 'water') {
    emit('spray', H.x, WATER_Y + 0.05, H.z, 0, 2.4, 0, 6);
  } else if (H.kind) {
    // a chip off the wall or the street: a puff of grit and a spark or two, and the pock it leaves
    FX_pock(H.x, H.y, H.z, H.kind);
    FX_spawn(
      FX_KIND.chip,
      H.x - WPN_d.x * 0.05,
      H.y - WPN_d.y * 0.05,
      H.z - WPN_d.z * 0.05,
      -WPN_d.x,
      0.4,
      -WPN_d.z,
    );
    for (let i = 0; i < 3; i++)
      FX_spawn(
        FX_KIND.spark,
        H.x,
        H.y,
        H.z,
        -WPN_d.x * 3 + rand(-2, 2),
        rand(0.5, 3),
        -WPN_d.z * 3 + rand(-2, 2),
      ).gy = H.y - 2;
    sfx('impact', Math.hypot(H.x - PL.x, H.z - PL.z));
  }
}
// gunfire empties the street; hitting someone, or shooting where the police can hear, is a crime
// quiet: set off by the army or the police, not you (people still run, but it is no crime of yours)
function WPN_alarm(p, hx, hz, quiet) {
  // the birds hear it first (birds.js)
  BRD_scare(hx, hz, quiet ? 25 : 70);
  let cries = 2; // the first couple to see it scream
  for (const q of PEDS) {
    if (q.cop || q.mate || q.state === 'knocked' || q.state === 'flee') continue;
    if (q.state === 'getup' || q.state === 'dodge') continue;
    const dd = d2(q.x, q.z, PL.x, PL.z);
    if (dd > 38 * 38 && d2(q.x, q.z, hx, hz) > 14 * 14) continue;
    // the armed never cower: soldiers answer gunfire as the fort tells them (fort.js), and gunfire of yours by a
    // gang's corner sets the corner on you at once ('flee' is how GANG_think hears of it). Crouching for a few
    // seconds first, as a passer-by does, had a Viper or a soldier sit out the start of the fight
    if (q.soldier) continue;
    if (q.gang) {
      if (!quiet && q.state === 'gang') {
        q.state = 'flee';
        q.t = 0;
      }
      continue;
    }
    q.thx = PL.x;
    q.thz = PL.z;
    q.state = dd < 12 * 12 && Math.random() < 0.5 ? 'cower' : 'flee';
    q.t = 0;
    if (cries > 0 && !q.gang && !q.soldier && Math.random() < 0.6) {
      cries--;
      PED_voice(q, 'scream');
    }
  }
  if (quiet || LAW_ok(p) || (!p && VIG.hot)) return; // (the patrol job's suspect, and the chase's gunfire)
  if (p) WPN_crime(p.cop ? (p.dead ? 4 : 3) : p.dead ? 2 : 1, p.cop ? 'Shot an officer' : 'Shot someone');
  else if (policeNear(PL.x, PL.z, 70)) WPN_crime(1, 'Shots fired');
}
function WPN_crime(atLeast, why) {
  if (WANTED.level < atLeast) addWanted(atLeast - WANTED.level, why);
  else TR_witness();
}

/* ---- grenades: thrown in an arc (along the aim, or at whoever auto-aim picked), they bounce off the street,
   kerbs, walls and cars, roll to a stop and go off when the fuse burns down. Everyone near is thrown off their
   feet, the closest killed; a wall in between shelters you; cars nearby burn, or blow up if it lands next to
   them; and the blast reaches you too if you are close. A grenade in the sea sends up a plume of water ---- */
const NADE_FUSE = 3.4, // seconds after it leaves the hand (3.5 s from the lever flying off on the swing)
  NADE_R = 0.045,
  NADE_REACH = 8, // the blast's reach
  NADE_REL = 0.16; // seconds into the throw that it leaves the hand
const NADES = [];
const NADE_GEO = {};
// kind: what is thrown ('grenade' or 'molotov')
function NADE_get(kind) {
  const geo = NADE_GEO[kind] || (NADE_GEO[kind] = WPN_model(kind).geometry);
  let g = NADES.find((n) => !n.on);
  if (!g) {
    if (NADES.length >= 14) return null; // (smoke canisters lie burning for most of a minute; charges wait)
    const m = new THREE.Mesh(geo, WPN_MAT);
    m.castShadow = true;
    scene.add(m);
    g = { m, on: false };
    NADES.push(g);
  }
  g.m.geometry = geo;
  return g;
}
// the throw's velocity: a lob along the view (look up to throw further), or, with a target, the speed that
// carries it there
function NADE_vel(out) {
  const tg = WPN_valid(WPN.target) ? WPN.target : null;
  if (tg) {
    const dist = Math.hypot(tg.x - PL.x, tg.z - PL.z),
      a = 0.62,
      sp = clamp(Math.sqrt((9.8 * Math.max(2, dist - 0.6)) / Math.sin(2 * a)), 5, 22),
      h = Math.atan2(tg.x - PL.x, tg.z - PL.z);
    return out.set(Math.sin(h) * Math.cos(a) * sp, Math.sin(a) * sp, Math.cos(h) * Math.cos(a) * sp);
  }
  camera.getWorldDirection(out);
  const h = Math.atan2(out.x, out.z),
    pitch = clamp(Math.asin(clamp(out.y, -1, 1)) + (IN.mode === 'kb' ? 0.32 : 0.5), -0.35, 1.15),
    sp = 16.5;
  return out.set(
    Math.sin(h) * Math.cos(pitch) * sp,
    Math.sin(pitch) * sp,
    Math.cos(h) * Math.cos(pitch) * sp,
  );
}
// where it leaves the hand: up past the right shoulder, as the arm comes over (the same point for the aim's
// preview and the throw, so it lands where the ring shows); never from inside a wall
function NADE_from(out) {
  const h = PL.h,
    fx = Math.sin(h),
    fz = Math.cos(h);
  out.set(PL.x + fx * 0.42 - fz * 0.16, PL.y + 1.68, PL.z + fz * 0.42 + fx * 0.16);
  if (segBlock(PL.x, PL.y + 1.3, PL.z, out.x, out.y, out.z) < 1) out.set(PL.x, PL.y + 1.3, PL.z);
  return out;
}
function NADE_start() {
  if (WPN.throwT >= 0) return;
  const id = WPN.cur,
    d = WPN_DEFS[id];
  if (WPN_ammo(id) <= 0) {
    if (WPN.cool <= 0) {
      sfx('dry');
      WPN.cool = 0.5;
      toast(`No ${d.ammoName.toLowerCase()} left. The gun shop sells them.`, 1500);
    }
    return;
  }
  WPN.throwT = 0;
  WPN.throwId = id;
  WPN.cool = d.rate;
  WPN.sinceShot = 0;
  sfx(d.snd);
}
function NADE_release() {
  const id = WPN.throwId || 'grenade';
  if (WPN_ammo(id) <= 0) return;
  const g = NADE_get(id);
  if (!g) return;
  S.ammo[id] = WPN_ammo(id) - 1;
  WPN.mag[id] = Math.min(1, S.ammo[id]);
  g.kind = id;
  NADE_from(WPN_m);
  NADE_vel(WPN_v);
  Object.assign(g, {
    on: true,
    x: WPN_m.x,
    y: WPN_m.y,
    z: WPN_m.z,
    vx: WPN_v.x + PL.vx * 0.5,
    vy: WPN_v.y,
    vz: WPN_v.z + PL.vz * 0.5,
    fuse: id === 'molotov' ? 99 : id === 'smoke' ? 1.6 : id === 'charge' ? 1e9 : NADE_FUSE,
    stuck: false,
    veh: null,
    hitV: null,
    hitW: null,
    blink: 0,
    smk: -1,
    acc: 0,
    hissT: 0,
    wet: false,
    rest: false,
    touch: false,
    spin: rand(8, 14),
  });
  g.m.position.set(g.x, g.y, g.z);
  g.m.rotation.set(0, PL.h, 0, 'YXZ');
  g.m.visible = true;
  if (g.led) g.led.visible = false;
  sfx('throw');
  WPN_hud(true);
}
// does the box of vehicle v hold this point? (in its own space; 'top' when it is just above the roof)
function NADE_inVeh(v, x, y, z) {
  const s = Math.sin(v.h),
    c = Math.cos(v.h),
    ox = x - v.pos.x,
    oz = z - v.pos.z,
    lx = ox * c - oz * s,
    lz = ox * s + oz * c,
    ly = y - v.pos.y;
  return Math.abs(lx) < v.def.wid / 2 && Math.abs(lz) < v.def.len / 2 && ly > 0.1 && ly < v.def.hgt * 0.92;
}
function NADE_step(g, h) {
  g.vy -= 9.8 * h;
  if (g.wet) {
    // sinking: the water takes the speed out of it
    const k = Math.exp(-4 * h);
    g.vx *= k;
    g.vz *= k;
    g.vy = Math.max(g.vy * k, -1.2);
  }
  let nx = g.x + g.vx * h,
    ny = g.y + g.vy * h,
    nz = g.z + g.vz * h,
    hit = 0;
  // walls, and kerbs too high to roll over: bounce back off whichever way is blocked
  const step = (x, z) => groundAt(x, z, ny + 0.3) > ny - NADE_R + 0.1;
  if (segBlock(g.x, ny, g.z, nx, ny, nz) < 1 || step(nx, nz)) {
    const bx = segBlock(g.x, ny, g.z, nx, ny, g.z) < 1 || step(nx, g.z),
      bz = segBlock(g.x, ny, g.z, g.x, ny, nz) < 1 || step(g.x, nz);
    if (bx || !bz) g.vx *= -0.42;
    if (bz || !bx) g.vz *= -0.42;
    // (the way the wall faces, for a charge that sticks to it)
    g.hitW = bx || !bz ? [Math.sign(g.vx) || 1, 0] : [0, Math.sign(g.vz) || 1];
    hit = Math.hypot(g.vx, g.vz) * 2;
    nx = g.x;
    nz = g.z;
    g.touch = true;
  }
  // cars: onto the roof if it came down on one, off the side if it flew into one
  for (const v of VEHICLES) {
    if (Math.abs(v.pos.x - nx) > 6 || Math.abs(v.pos.z - nz) > 6) continue;
    if (!NADE_inVeh(v, nx, ny, nz)) continue;
    const roof = v.pos.y + v.def.hgt * 0.92;
    if (g.y >= roof - 0.06) {
      hit = Math.abs(g.vy);
      g.hitV = v;
      ny = roof + NADE_R;
      g.vy = g.vy < -1.2 ? -g.vy * 0.3 : 0;
      g.vx *= 0.6;
      g.vz *= 0.6;
    } else {
      hit = Math.hypot(g.vx, g.vz);
      g.hitV = v;
      g.vx = -g.vx * 0.22 + (v.vel ? v.vel.x : 0); // a door panel soaks up most of it
      g.vz = -g.vz * 0.22 + (v.vel ? v.vel.z : 0);
      nx = g.x;
      nz = g.z;
    }
    g.touch = true;
    break;
  }
  // the ground: a bounce, then rolling
  const gy = groundAt(nx, nz, ny + 0.3);
  if (!g.wet && gy < WATER_Y && ny < WATER_Y && isWater(nx, nz)) {
    g.wet = g.touch = true;
    if (!g.sim) {
      emit('spray', nx, WATER_Y + 0.05, nz, 0, 2.2, 0, 8);
      sfx('splash', Math.hypot(nx - PL.x, nz - PL.z));
    }
  }
  if (ny < gy + NADE_R) {
    ny = gy + NADE_R;
    g.touch = true;
    if (g.vy < -1.2) hit = Math.max(hit, -g.vy);
    g.vy = g.vy < -1.2 ? -g.vy * 0.3 : 0;
    const f = g.vy > 0 ? 0.5 : Math.exp(-5 * h); // a bounce takes a lot off, rolling on grit a little at a time
    g.vx *= f;
    g.vz *= f;
    g.rest = g.vy === 0 && Math.hypot(g.vx, g.vz) < 0.15;
  } else g.rest = false;
  g.x = nx;
  g.y = ny;
  g.z = nz;
  if (hit > 1.5 && !g.wet && !g.sim) sfx('clink', Math.hypot(g.x - PL.x, g.z - PL.z) + 12 / hit);
}
function NADE_update(dt) {
  for (const g of NADES) {
    if (!g.on) continue;
    g.fuse -= dt;
    if (g.kind === 'charge' && CHG_tick(g, dt)) continue;
    if (!g.rest) {
      const steps = Math.min(8, Math.ceil((Math.hypot(g.vx, g.vy, g.vz) * dt) / 0.2) || 1);
      for (let i = 0; i < steps; i++) {
        NADE_step(g, dt / steps);
        // a charge sticks to the first thing it touches (in the sea it just sinks)
        if (g.kind === 'charge' && g.touch && !g.wet) {
          CHG_stick(g);
          break;
        }
      }
      if (g.stuck) continue;
      g.m.rotation.x += g.spin * dt;
      g.m.rotation.z += g.spin * 0.4 * dt;
      g.spin *= Math.exp(-dt * (g.y - groundAt(g.x, g.z, g.y + 0.3) < 0.1 ? 3 : 0.2));
    }
    g.m.position.set(g.x, g.y, g.z);
    if (g.kind === 'molotov') {
      // the rag burns on the way; it breaks on whatever it hits first (in the sea it just goes out)
      if (Math.random() < 0.6) emit('fire', g.x, g.y + 0.2, g.z, 0, 0.6, 0, 1);
      if (g.wet) g.on = g.m.visible = false;
      else if (g.touch) FIRE_start(g);
    } else if (g.kind === 'smoke') {
      if (g.fuse <= 0) SMK_tick(g, dt);
    } else if (g.fuse <= 0) NADE_boom(g);
  }
}
/* ---- smoke: the canister lying where it came to rest, pouring a white cloud out of its top for 35 s, then
   thinning out over 10 more; the cloud blocks sight (SMK_blocks) once it has built up ---- */
const SMK = { list: [] };
const SMK_LIFE = 45;
function SMK_tick(g, dt) {
  if (g.smk < 0) {
    g.smk = 0;
    SMK.list.push(g);
    sfx('smokepop', Math.hypot(g.x - PL.x, g.z - PL.z));
  }
  g.smk += dt;
  // under water it just goes out
  const k = g.wet ? 0 : g.smk < 35 ? 1 : 1 - (g.smk - 35) / (SMK_LIFE - 35);
  if (k <= 0) {
    g.on = g.m.visible = false;
    SMK.list = SMK.list.filter((o) => o !== g);
    return;
  }
  // billowing out low and spreading, drifting a little downwind, rising slowly as it thins
  g.acc += dt * (MOBILE ? 5 : 9) * (0.35 + 0.65 * k);
  while (g.acc >= 1) {
    g.acc -= 1;
    const a = Math.random() * 6.283,
      s = rand(0.8, 2.6);
    FX_spawn(
      FX_KIND.smk,
      g.x,
      g.y + 0.12,
      g.z,
      Math.cos(a) * s + 0.35,
      rand(0.5, 1.4),
      Math.sin(a) * s + 0.2,
    );
  }
  // the hiss of it burning, while you are close enough to hear it
  if ((g.hissT -= dt) <= 0) {
    g.hissT = 1.4;
    const d = Math.hypot(g.x - PL.x, g.z - PL.z);
    if (d < 45 && k > 0.3) sfx('smokehiss', d);
  }
}
// does the line from a to b pass through a cloud thick enough to hide what is on the other side (or anyone in it)?
function SMK_blocks(ax, ay, az, bx, by, bz) {
  for (const g of SMK.list) {
    if (g.smk < 1.8 || g.wet) continue;
    const k = g.smk < 35 ? 1 : 1 - (g.smk - 35) / (SMK_LIFE - 35);
    if (k < 0.35) continue;
    // the cloud: built up over the first few seconds to a mound some 12 m across and 4 high, downwind a little
    const R = Math.min(5.5, 1.2 + g.smk * 0.9) * (0.6 + 0.4 * k),
      cx = g.x + 1.2,
      cy = g.y + R * 0.4,
      cz = g.z + 0.7,
      dx = bx - ax,
      dy = (by - ay) * 1.6,
      dz = bz - az,
      L = dx * dx + dy * dy + dz * dz || 1,
      t = clamp(((cx - ax) * dx + (cy - ay) * 1.6 * dy + (cz - az) * dz) / L, 0, 1),
      ex = ax + dx * t - cx,
      ey = (ay + (by - ay) * t - cy) * 1.6,
      ez = az + dz * t - cz;
    if (ex * ex + ey * ey + ez * ez < R * R * 0.7) return true;
  }
  return false;
}
function NADE_boom(g) {
  g.on = false;
  g.m.visible = false;
  const x = g.x,
    y = g.y,
    z = g.z;
  if (g.wet) {
    // under water: a dull thump and a column of white water
    for (let i = 0; i < 4; i++)
      emit('spray', x + rand(-0.6, 0.6), WATER_Y + 0.05, z + rand(-0.6, 0.6), 0, 7 + i * 2, 0, 10);
    sfx('thud', Math.hypot(x - PL.x, z - PL.z));
    CAM.shake = Math.min(1, CAM.shake + Math.max(0, 0.4 - Math.hypot(x - PL.x, z - PL.z) / 60));
    WPN_alarm(null, x, z);
    return;
  }
  if (g.kind === 'charge') {
    // a pound and a quarter of plastic explosive: a bigger blast than a grenade's, and whatever it is stuck to
    // takes the whole of it (enough to wreck any car, and to badly hurt a tank: two finish one)
    const v = g.veh;
    g.veh = null;
    if (v && !v.dead && VEHICLES.includes(v)) {
      if (v.def.tank) v.damage(460);
      else v.damage(1e4);
    }
    return NADE_blast(x, y, z, 10.5, 0.85, 'Caught in a charge going off');
  }
  NADE_blast(x, y, z, NADE_REACH, 0.55, 'Caught in a grenade blast');
}
/* ---- remote charges: one sticks where it first touches, lying flat on the street or a roof, standing against
   a wall or a car's door, and rides along with a car it is on; the light on its receiver blinks. The
   detonator sets every one off, nearest first, a moment apart ---- */
const CHG = { told: false, padPrev: false };
const CHG_LED_GEO = new THREE.BoxGeometry(0.012, 0.005, 0.012),
  CHG_LED_MAT = new THREE.MeshBasicMaterial({ color: 0xff3020 });
function CHG_stick(g) {
  const v = g.hitV,
    m = g.m;
  g.stuck = g.rest = true;
  g.vx = g.vy = g.vz = 0;
  g.rx = g.rz = 0;
  g.lh = rand(-0.4, 0.4);
  if (v) {
    // on a car: where on it in its own space, flush with the roof, a door, the nose or the tail
    const s = Math.sin(v.h),
      c = Math.cos(v.h),
      ox = g.x - v.pos.x,
      oz = g.z - v.pos.z,
      hw = v.def.wid / 2,
      hl = v.def.len / 2,
      roof = v.def.hgt * 0.92;
    let lx = ox * c - oz * s,
      lz = ox * s + oz * c,
      ly = g.y - v.pos.y;
    if (ly >= roof - 0.1) ly = roof + 0.019;
    else if (Math.abs(lx) / hw > Math.abs(lz) / hl) {
      lx = Math.sign(lx) * (hw + 0.02);
      g.rz = lx > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.lh = 0;
      ly = clamp(ly, 0.35, roof - 0.15);
    } else {
      lz = Math.sign(lz) * (hl + 0.02);
      g.rx = lz > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.lh = 0;
      ly = clamp(ly, 0.35, roof - 0.15);
    }
    Object.assign(g, { veh: v, lx, ly, lz });
    CHG_follow(g);
  } else if (g.hitW && g.y - groundAt(g.x, g.z, g.y + 0.3) > 0.12) {
    // on a wall: up against it, standing on end, the receiver facing out
    const [nx, nz] = g.hitW;
    for (let i = 0; i < 10; i++) {
      const tx = g.x - nx * 0.03,
        tz = g.z - nz * 0.03;
      if (segBlock(g.x, g.y, g.z, tx, g.y, tz) < 1) break;
      g.x = tx;
      g.z = tz;
    }
    m.rotation.set(Math.PI / 2, Math.atan2(nx, nz), 0, 'YXZ');
  } else {
    // on the ground: lying flat
    g.y = groundAt(g.x, g.z, g.y + 0.3) + 0.019;
    m.rotation.set(0, m.rotation.y + g.lh, 0, 'YXZ');
  }
  m.position.set(g.x, g.y, g.z);
  if (!g.led) {
    g.led = new THREE.Mesh(CHG_LED_GEO, CHG_LED_MAT);
    g.led.position.set(0.01, 0.047, 0.065);
    m.add(g.led);
  }
  g.led.visible = true;
  g.blink = 0;
  sfx('chgstick', Math.hypot(g.x - PL.x, g.z - PL.z));
  if (!CHG.told && SET.help) {
    CHG.told = true;
    toast(
      MOBILE || IN.mode === 'touch'
        ? 'Charge set. BOOM sets off every charge you have placed.'
        : IN.mode === 'pad'
          ? 'Charge set. D-pad up (with the charges in hand) sets them all off.'
          : 'Charge set. R (with the charges in hand) sets them all off.',
      4200,
    );
  }
}
// where a charge on a car is now (it turns and moves with it)
function CHG_follow(g) {
  const v = g.veh,
    s = Math.sin(v.h),
    c = Math.cos(v.h);
  g.x = v.pos.x + g.lx * c + g.lz * s;
  g.z = v.pos.z - g.lx * s + g.lz * c;
  g.y = v.pos.y + g.ly;
  g.m.rotation.set(g.rx, v.h + g.lh, g.rz, 'YXZ');
}
// a stuck charge, each frame: riding along, blinking; true when it needs nothing more this frame
function CHG_tick(g, dt) {
  if (!g.stuck) return false;
  if (g.veh) {
    // the car taken away (out of sight and cleared from the street): it goes with it
    if (!VEHICLES.includes(g.veh)) {
      g.veh = null;
      g.on = g.m.visible = false;
      return true;
    }
    CHG_follow(g);
    g.m.position.set(g.x, g.y, g.z);
  }
  // a short blink once a second; quick once the detonator has been pressed
  g.blink += dt;
  g.led.visible = g.fuse < 1e8 ? g.blink % 0.12 < 0.06 : g.blink % 1 < 0.1;
  if (g.fuse <= 0) NADE_boom(g);
  return true;
}
// charges out and waiting (placed, or on their way)
function CHG_live() {
  let n = 0;
  for (const g of NADES) if (g.on && g.kind === 'charge' && g.fuse > 1e8) n++;
  return n;
}
// the detonator: every charge out goes off, nearest first, a beat apart
function CHG_det() {
  const L = NADES.filter((g) => g.on && g.kind === 'charge' && g.fuse > 1e8);
  if (!L.length) return false;
  const me = playerXYZ();
  L.sort((a, b) => d2(a.x, a.z, me.x, me.z) - d2(b.x, b.z, me.x, me.z));
  L.forEach((g, i) => (g.fuse = 0.3 + i * 0.14));
  sfx('chgdet');
  return true;
}
// the detonator's buttons: R (or the controller's d-pad up) with the charges in hand; BOOM on a touch screen,
// whatever is in your hands or whatever you are driving
function CHG_input() {
  const n = CHG_live();
  $('touch').classList.toggle('det', n > 0 && STATE === 'play');
  if (n && IN.pressed.det && !IN.blocked) CHG_det();
}
/* a blast: reach R metres, k the size of the fireball. Grenades (8 m) and tank shells (11 m) */
// ai: set off by the army or the police, not you: no crime of yours
function NADE_blast(x, y, z, R, k, why, ai) {
  explode(x, y, z, k);
  AA_blast(x, y, z, R, ai);
  GAS_blast(x, y, z, R, ai);
  let killed = 0,
    cop = false,
    hurtSome = false;
  // people: thrown away from it, killed close in; a wall in between keeps them safe
  for (const p of PEDS) {
    const dx = p.x - x,
      dz = p.z - z,
      d = Math.hypot(dx, dz, (p.y || 0) + 0.9 - y);
    if (d > R || segBlock(x, y + 0.3, z, p.x, (p.y || 0) + 1, p.z) < 1) continue;
    const f = 1 - d / R,
      ux = d > 0.01 ? dx / Math.hypot(dx, dz) || 0 : 1,
      uz = d > 0.01 ? dz / Math.hypot(dx, dz) || 0 : 0;
    if (p.mate) {
      knockPed(p, ux * (4 + 11 * f), uz * (4 + 11 * f), 2); // (thrown, never killed)
      continue;
    }
    const was = p.dead;
    p.hp = (p.hp === undefined ? 100 : p.hp) - (200 * f * f + 20);
    if (p.state === 'knocked') p.state = 'walk'; // already down: thrown again
    knockPed(p, ux * (4 + 11 * f), uz * (4 + 11 * f), 3 + 8 * f);
    p.vy = 2 + 5 * f;
    if (p.hp <= 0 || was) {
      p.dead = true;
      p.down = 1e9;
      if (!was) {
        killed++;
        if (p.cop) cop = true;
      }
    } else hurtSome = true;
  }
  // vehicles: a close one goes up, the rest are holed and shoved
  for (const v of VEHICLES) {
    if (v.dead) continue;
    const dx = v.pos.x - x,
      dz = v.pos.z - z,
      d = Math.hypot(dx, dz, v.pos.y + 0.6 - y);
    if (d > R + 1) continue;
    const f = 1 - d / (R + 1),
      dmg = 160 * f * f;
    // a tank's armour shrugs off a burst beside it: scarred (its damage() takes the armour off), never blown
    // up by a grenade or a rocket that only lands close (a direct hit from a shell or rocket is TANK_boom's,
    // and that hurts), and sixty tonnes are not shoved about
    if (v.def.tank) {
      v.damage(dmg * (d < R * 0.33 ? 2 : 1));
      hurtSome = true;
      continue;
    }
    // (the army's, close to what you are driving, sets it burning: you have a few seconds to get out)
    if (d < R * 0.33 && segBlock(x, y + 0.3, z, v.pos.x, v.pos.y + 0.8, v.pos.z) >= 1) {
      if (ai && v === PL.veh && !v.def.tank) v.damage(1e4);
      else blowUp(v);
    } else {
      v.damage(dmg);
      CAR_alarm(v);
    }
    if (v.vel && v.kind !== 'plane') {
      const l = Math.hypot(dx, dz) || 1;
      v.vel.x += (dx / l) * 5 * f;
      v.vel.z += (dz / l) * 5 * f;
      if (v.vy !== undefined && f > 0.5) v.vy = Math.max(v.vy || 0, 3 * f);
    }
    hurtSome = true;
  }
  // you
  const me = playerXYZ(),
    dx = me.x - x,
    dz = me.z - z,
    d = Math.hypot(dx, dz, me.y + 0.9 - y);
  if (
    PL.state === 'foot' &&
    !PL.indoor &&
    d < R * 0.85 &&
    segBlock(x, y + 0.3, z, me.x, me.y + 1, me.z) >= 1
  ) {
    const f = 1 - d / (R * 0.85),
      l = Math.hypot(dx, dz) || 1;
    hurt(Math.round(130 * f * f + 8), why, true);
    if (f > 0.25 && PL.state === 'foot')
      PLR_knock((dx / l) * 9 * f, (dz / l) * 9 * f, 2 + 4 * f, 1 + f, rand(-6, 6));
  }
  // everyone for blocks around runs; the police take it seriously
  WPN_alarm(null, x, z, ai);
  if (ai) return;
  if (cop) WPN_crime(4, 'Killed an officer');
  else if (killed) WPN_crime(3, 'Explosion: people killed');
  else if (hurtSome || policeNear(x, z, 90)) WPN_crime(2, 'Explosion');
  else WPN_crime(1, 'Explosion');
}
/* ---- fire: a Molotov bursts into a pool of burning fuel about three metres across that burns for nine
   seconds and leaves a scorch on the ground. Anyone in it catches fire and runs, burning, until it goes out
   or they drop; it burns you if you stand in it; a car parked over it catches fire. On water it goes out ---- */
const FIRE_R = 3.1,
  FIRE_LIFE = 9,
  FIRES = [],
  FIRE_V = new V3();
// the scorch: soot, darkest in the middle, ragged and soft at the edge (drawn once)
const FIRE_SCORCH_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(14,11,9,0.95)');
  g.addColorStop(0.55, 'rgba(14,11,9,0.8)');
  g.addColorStop(1, 'rgba(14,11,9,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  // splashes of fuel thrown out past the pool, and lighter patches in it
  for (let i = 0; i < 26; i++) {
    const a = W_hash(i * 1.7, 3.1) * 6.283,
      r = 30 + W_hash(i * 2.3, 7.7) * 28,
      s = 3 + W_hash(i, 1.3) * 7;
    x.fillStyle = `rgba(14,11,9,${(0.35 + W_hash(i, 9.1) * 0.4).toFixed(2)})`;
    x.beginPath();
    x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, 6.283);
    x.fill();
  }
  return new THREE.CanvasTexture(c);
})();
const FIRE_SCORCH_MAT = new THREE.MeshBasicMaterial({
  map: FIRE_SCORCH_TEX,
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
});
const FIRE_SCORCH_GEO = new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2);
function FIRE_start(g) {
  g.on = g.m.visible = false;
  const x = g.x,
    z = g.z,
    y = groundAt(x, z, g.y + 0.3);
  FIRE_at(x, y, z, FIRE_LIFE * rand(0.9, 1.1), 5);
  // the bottle breaks and the fuel goes up with a whoomp
  const dc = Math.hypot(x - camera.position.x, z - camera.position.z);
  sfx('glass', dc);
  sfx('ignite', dc);
  for (let i = 0; i < 6; i++)
    emit('fireball', x + rand(-1, 1), y + 0.6, z + rand(-1, 1), 0, rand(1.5, 3), 0, 1);
  WPN_alarm(null, x, z);
  WPN.sinceShot = 0;
  WPN_crime(policeNear(x, z, 90) ? 2 : 1, 'Arson');
}
// a pool of burning fuel: from a bottle, or under a car that has gone up (vdmg: what it does to a vehicle in it,
// a few times a second; a wreck's own fire does none, or one blast would chain through a car park)
function FIRE_at(x, y, z, life, vdmg) {
  // the oldest goes if there are already four
  let f = FIRES.find((q) => q.t >= q.life + 20);
  // (never a fire call's, kept burning until it is put out)
  if (!f && FIRES.length >= 4) {
    const pool = FIRES.filter((q) => !q.keep);
    f = (pool.length ? pool : FIRES).reduce((a, b) => (a.t > b.t ? a : b));
  }
  if (!f) {
    const m = new THREE.Mesh(FIRE_SCORCH_GEO, FIRE_SCORCH_MAT.clone());
    m.renderOrder = 1;
    scene.add(m);
    f = { m };
    FIRES.push(f);
  }
  Object.assign(f, {
    x,
    y,
    z,
    t: 0,
    life,
    vdmg,
    hurtT: 0,
    sndT: 0,
    r: 0,
    ftNo: false,
    keep: false,
    fuel0: 0,
  });
  f.m.position.set(x, y + 0.03, z);
  f.m.scale.setScalar(0.01);
  f.m.material.opacity = 0.9;
  f.m.rotation.y = Math.random() * 6.283;
  f.m.visible = true;
  return f;
}
let FIRE_spT = 0;
// water on a fire: it burns s seconds less (out once it has none left; the scorch then fades as usual)
function FIRE_douse(f, s) {
  if (f.t < f.life) f.life = Math.max(f.t, f.life - s);
}
function FIRE_update(dt) {
  const me = playerXYZ();
  for (const f of FIRES) {
    if (!f.m.visible) continue;
    f.t += dt;
    // a fire call's burns on undiminished until water brings it down
    if (f.keep && f.t < f.life) f.life += dt;
    const live = f.t < f.life;
    // the pool spreads out in the first second; the scorch stays twenty seconds after, then fades
    f.r = FIRE_R * Math.min(1, 0.45 + f.t * 0.9) * (live ? 1 : 0);
    f.m.scale.setScalar(FIRE_R * Math.min(1, 0.45 + f.t * 0.9) * 1.05);
    if (!live) {
      const k = (f.t - f.life) / 20;
      f.m.material.opacity = 0.9 * (1 - k);
      if (k >= 1) f.m.visible = false;
      continue;
    }
    // flames over the pool (fewer as it dies down)
    const fade = Math.min(1, (f.life - f.t) / (f.keep ? f.fuel0 * 0.7 : 2.5)),
      n = Math.random() < (MOBILE ? 0.7 : 1) * fade ? (MOBILE ? 2 : 3) : 0;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        rr = Math.sqrt(Math.random()) * f.r;
      FX_spawn(
        FX_KIND.fire,
        f.x + Math.cos(a) * rr,
        f.y + 0.15,
        f.z + Math.sin(a) * rr,
        0,
        rand(1.5, 3),
        0,
      ).s = rand(1, 1.8);
    }
    if (Math.random() < dt * 3 * fade)
      emit('black', f.x + rand(-1, 1), f.y + 2.2, f.z + rand(-1, 1), 0, 1.5, 0, 1);
    if ((f.sndT -= dt) <= 0) {
      f.sndT = rand(0.35, 0.6);
      sfx('crackle', Math.hypot(f.x - camera.position.x, f.z - camera.position.z));
    }
    // a few times a second: who and what is in it
    if ((f.hurtT -= dt) > 0) continue;
    f.hurtT = 0.25;
    const R2 = f.r * f.r;
    for (const p of PEDS) {
      if (p.dead || p.mate || d2(p.x, p.z, f.x, f.z) > R2 || Math.abs((p.y || 0) - f.y) > 1.5) continue;
      if (!(p.burnT > 0)) {
        // set alight: they scream and run from it
        PED_voice(p, 'scream');
        p.thx = f.x;
        p.thz = f.z;
        if (p.state !== 'knocked' && !p.soldier) {
          p.state = 'flee';
          p.t = 0;
        }
      }
      p.burnT = 4.5;
    }
    if (f.vdmg)
      for (const v of VEHICLES)
        if (!v.dead && v.kind !== 'plane' && d2(v.pos.x, v.pos.z, f.x, f.z) < (f.r + 1) * (f.r + 1))
          v.damage(f.vdmg);
    if (PL.state === 'foot' && !PL.indoor && d2(me.x, me.z, f.x, f.z) < R2 && Math.abs(me.y - f.y) < 1.5) {
      hurt(6, 'Burned to death');
      PL.burnT = Math.max(PL.burnT || 0, 1.2);
    }
  }
  // people on fire: flames on them, hurt as they run, and they drop when it gets them; anyone they run into
  // can catch it from them
  const spread = (FIRE_spT -= dt) <= 0;
  if (spread) FIRE_spT = 0.3;
  for (const p of PEDS) {
    if (!(p.burnT > 0)) continue;
    p.burnT -= dt;
    if (spread && !p.dead)
      for (const q of PEDS)
        if (
          q !== p &&
          !q.dead &&
          !q.mate &&
          !(q.burnT > 0) &&
          d2(q.x, q.z, p.x, p.z) < 0.9 &&
          Math.random() < 0.5
        ) {
          q.burnT = 4;
          q.thx = p.x;
          q.thz = p.z;
          if (q.state !== 'knocked' && !q.soldier) {
            q.state = 'flee';
            q.t = 0;
          }
        }
    if (p.dead) {
      p.burnT = Math.min(p.burnT, 1.5);
    } else {
      p.hp = (p.hp === undefined ? 100 : p.hp) - 22 * dt;
      if (p.hp <= 0) {
        p.dead = true;
        p.down = 1e9;
        knockPed(p, 0, 0, 0.5);
        p.vy = 0;
        if (!p.ai) WPN_crime(p.cop ? 4 : 3, p.cop ? 'Killed an officer' : 'Burned someone to death');
      }
    }
    if (Math.random() < (MOBILE ? 0.45 : 0.9))
      emit('fire', p.x + rand(-0.2, 0.2), (p.y || 0) + rand(0.4, 1.5), p.z + rand(-0.2, 0.2), 0, 1.2, 0, 1);
  }
  // the rag lit in your hand once you aim or wind up to throw
  if (
    WPN.cur === 'molotov' &&
    (WPN.throwT >= 0 || WPN.raise > 0.6) &&
    WPN.mesh &&
    WPN.mesh.visible &&
    PL.state === 'foot' &&
    Math.random() < 0.7
  ) {
    WPN.mesh.updateWorldMatrix(true, false);
    FIRE_V.set(0, 0.2, 0).applyMatrix4(WPN.mesh.matrixWorld);
    FX_spawn(FX_KIND.fire, FIRE_V.x, FIRE_V.y, FIRE_V.z, 0, 0.8, 0).s = 0.35;
  }
  // you, on fire: a moment of flames on you after you step out of it
  if (PL.burnT > 0) {
    PL.burnT -= dt;
    if (PL.state !== 'foot' || PL.swim) PL.burnT = 0;
    else if (Math.random() < 0.8)
      emit('fire', me.x + rand(-0.2, 0.2), me.y + rand(0.4, 1.5), me.z + rand(-0.2, 0.2), 0, 1.2, 0, 1);
  }
}

/* ---- the fuel pumps at Palm Petrol: a modern dispenser, built once and drawn as instances (one draw for all
   eight). A handful of rounds into one, a car driven into it hard, a blast near it, or a fire or a burning car
   beside it for a few seconds, and it sparks, then goes up in a fireball that leaves a pool of burning fuel, and
   the blast can set off the next one along. A wreck is rebuilt a few minutes later, once you are well away ---- */
const GAS = { list: [], im: null, glow: null, cx: 0, cz: 0, chkT: 0 },
  GAS_HP = 40,
  GAS_M = new THREE.Matrix4(),
  GAS_Q = new THREE.Quaternion(),
  GAS_E = new THREE.Euler(),
  GAS_S = new V3(),
  GAS_C = new THREE.Color();
function GAS_geo() {
  const B = VH_geo(),
    STEEL = 0xc9cdd2,
    SEAM = 0x8a9097,
    WHITE = 0xf1f2f0,
    GREEN = 0x0f6b3a,
    YEL = 0xf2c21b,
    BLK = 0x16171a,
    LCD = 0x1f3a2a;
  VH_box(B, 0x3a3d42, 0.62, 0.12, 1.28, 0, 0.06, 0); // the plinth
  VH_box(B, STEEL, 0.56, 0.95, 1.2, 0, 0.595, 0); // the hydraulics cabinet, stainless
  VH_box(B, GREEN, 0.57, 0.14, 1.21, 0, 0.82, 0); // the brand band round it
  VH_box(B, WHITE, 0.5, 0.75, 1.14, 0, 1.445, 0); // the electronics head
  VH_box(B, GREEN, 0.54, 0.28, 1.26, 0, 1.96, 0); // the lit valance on top
  VH_box(B, YEL, 0.55, 0.04, 1.27, 0, 1.86, 0);
  for (const sx of [-1, 1]) {
    const fx = sx * 0.255;
    VH_box(B, SEAM, 0.012, 0.6, 0.012, sx * 0.282, 0.45, 0); // the door seam
    VH_box(B, 0xf7f7f5, 0.012, 0.16, 0.5, sx * 0.284, 0.45, 0.3); // the price-and-grade label
    VH_box(B, 0x23272c, 0.02, 0.36, 0.5, fx, 1.6, -0.26); // the sale display, its bezel and the lit numbers
    VH_box(B, LCD, 0.024, 0.26, 0.42, fx, 1.6, -0.26);
    for (const y of [1.66, 1.54]) VH_box(B, 0x9fe0a8, 0.028, 0.05, 0.3, fx, y, -0.26);
    VH_box(B, 0x2a2d31, 0.02, 0.26, 0.22, fx, 1.6, 0.27); // the card reader and keypad
    VH_box(B, 0x8fa3b5, 0.026, 0.07, 0.15, fx, 1.68, 0.27);
    for (let r = 0; r < 3; r++) VH_box(B, 0xbfc3c7, 0.026, 0.035, 0.16, fx, 1.58 - r * 0.05, 0.27);
    // the grade buttons, and the three nozzles in their boots with the hoses looping down from the head
    const grades = [0x1f9d55, YEL, BLK];
    for (let k = 0; k < 3; k++) {
      const z = (k - 1) * 0.36;
      VH_box(B, grades[k], 0.026, 0.07, 0.12, fx, 1.27, z);
      VH_box(B, 0x2a2d31, 0.1, 0.24, 0.12, sx * 0.31, 0.92, z); // the boot
      VH_box(B, grades[k], 0.07, 0.2, 0.07, sx * 0.35, 0.98, z); // the handle in it
      VH_box(B, 0x9aa0a6, 0.03, 0.03, 0.14, sx * 0.37, 0.88, z + 0.04); // the spout
      const top = [sx * 0.27, 1.8, z * 1.05],
        low = [sx * (0.4 + k * 0.03), 0.38 + k * 0.06, z * 1.15],
        up = [sx * 0.36, 1.07, z];
      VH_tube(B, BLK, 0.017, top, low);
      VH_tube(B, BLK, 0.017, low, up);
    }
  }
  return VH_build(B);
}
function GAS_build(pumps) {
  if (!pumps.length) return;
  const im = new THREE.InstancedMesh(
    GAS_geo(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 }),
    pumps.length,
  );
  GAS.list.length = 0;
  pumps.forEach((q, i) => {
    const p = {
      i,
      x: q.x,
      z: q.z,
      y: CURB + 0.2,
      hp: GAS_HP,
      dead: false,
      fuse: 0,
      reT: 0,
      heat: 0,
      ai: false,
    };
    p.col = addCol({
      x0: q.x - 0.32,
      x1: q.x + 0.32,
      z0: q.z - 0.66,
      z1: q.z + 0.66,
      y1: p.y + 2.1,
      noCam: true,
    });
    if (p.col) p.col.gas = p;
    GAS.list.push(p);
    GAS.cx += q.x / pumps.length;
    GAS.cz += q.z / pumps.length;
    GAS_pose(im, p);
  });
  im.instanceMatrix.needsUpdate = true;
  WORLD.add(im);
  GAS.im = im;
}
// whole, or a gutted shell: blackened, slumped and leaning
function GAS_pose(im, p) {
  if (p.dead) {
    GAS_E.set(0, 0, (p.i % 2 ? 1 : -1) * 0.22);
    GAS_S.set(1, 0.72, 1);
  } else {
    GAS_E.set(0, 0, 0);
    GAS_S.set(1, 1, 1);
  }
  GAS_M.compose(new V3(p.x, p.y - (p.dead ? 0.06 : 0), p.z), GAS_Q.setFromEuler(GAS_E), GAS_S);
  im.setMatrixAt(p.i, GAS_M);
  im.setColorAt(p.i, GAS_C.setHex(p.dead ? 0x2b2724 : 0xffffff));
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
}
// a bullet ray through a pump's box (see WPN_cast)
function GAS_ray(O, D, t0, H) {
  for (const p of GAS.list) {
    if (p.dead) continue;
    const rx = p.x - O.x,
      rz = p.z - O.z,
      tc = rx * D.x + rz * D.z;
    if (tc < t0 - 1.5 || tc > H.t + 1.5) continue;
    let a = t0,
      b = H.t,
      ok = true;
    const lo = [O.x - p.x, O.y - p.y, O.z - p.z],
      ld = [D.x, D.y, D.z],
      mn = [-0.3, 0, -0.64],
      mx = [0.3, 2.1, 0.64];
    for (let k = 0; k < 3 && ok; k++) {
      if (Math.abs(ld[k]) < 1e-9) {
        if (lo[k] < mn[k] || lo[k] > mx[k]) ok = false;
        continue;
      }
      let u = (mn[k] - lo[k]) / ld[k],
        w = (mx[k] - lo[k]) / ld[k];
      if (u > w) [u, w] = [w, u];
      a = Math.max(a, u);
      b = Math.min(b, w);
      if (a > b) ok = false;
    }
    if (ok && a < H.t) {
      H.t = a;
      H.kind = 'gas';
      H.obj = p;
    }
  }
}
// damage: at nothing left it sparks for a moment, then goes
function GAS_hit(p, dmg, ai, fuse) {
  if (!p || p.dead || p.fuse > 0) return;
  p.hp -= dmg;
  p.ai = !!ai;
  if (p.hp <= 0) p.fuse = fuse || rand(0.45, 0.8);
}
// a blast near the pumps: the near ones go up after it, one after another
function GAS_blast(x, y, z, R, ai) {
  for (const p of GAS.list) {
    if (p.dead || p.fuse > 0) continue;
    const d = Math.hypot(p.x - x, p.y + 1 - y, p.z - z),
      reach = R + 1.5;
    if (d > reach) continue;
    GAS_hit(p, 25 + 120 * (1 - d / reach), ai, 0.22 + d * 0.05 + Math.random() * 0.15);
  }
}
function GAS_boom(p) {
  p.dead = true;
  p.fuse = 0;
  p.heat = 0;
  p.reT = 180;
  GAS_pose(GAS.im, p);
  // the blast, a fireball rolling up out of it, and the fuel from the broken lines burning on round the wreck
  NADE_blast(p.x, p.y + 0.9, p.z, 9, 1.5, 'Caught in a fuel pump explosion', p.ai);
  FX_burst('fire', p.x, p.y + 3, p.z, 3, MOBILE ? 8 : 14, true);
  FIRE_at(p.x + (p.i % 2 ? 0.9 : -0.9), CURB, p.z, 28, 30);
  CAM.shake = Math.min(1, CAM.shake + 0.5 * clamp(1 - Math.hypot(PL.x - p.x, PL.z - p.z) / 120, 0, 1));
}
function GAS_update(dt) {
  if (!GAS.list.length) return;
  const me = playerXYZ(),
    far = Math.hypot(me.x - GAS.cx, me.z - GAS.cz);
  // the forecourt's light on the concrete at night
  if (GAS.glow) GAS.glow.material.opacity = far < 400 ? clamp((NIGHTF - 0.12) / 0.45, 0, 1) * 0.5 : 0;
  const chk = (GAS.chkT -= dt) <= 0;
  if (chk) GAS.chkT = 0.25;
  for (const p of GAS.list) {
    if (p.dead) {
      // rebuilt once you are well away
      if ((p.reT -= dt) <= 0 && Math.hypot(me.x - p.x, me.z - p.z) > 140) {
        p.dead = false;
        p.hp = GAS_HP;
        GAS_pose(GAS.im, p);
      }
      continue;
    }
    if (p.fuse > 0) {
      // sparks off the torn casing and a first lick of flame, then it goes
      if (Math.random() < 0.7)
        emit('spark', p.x + rand(-0.3, 0.3), p.y + rand(0.5, 1.8), p.z + rand(-0.5, 0.5), 0, 3, 0, 2);
      if (Math.random() < 0.4) emit('fire', p.x, p.y + 1, p.z, 0, 1.5, 0, 1);
      if ((p.fuse -= dt) <= 0) GAS_boom(p);
      continue;
    }
    // shot up but still standing: it smokes
    if (p.hp < GAS_HP * 0.5 && Math.random() < dt * 4) emit('smoke', p.x, p.y + 2.2, p.z, 0, 1, 0, 1);
    if (!chk || far > 200) continue;
    // a fire or a burning car beside it heats it up until it catches
    let hot = false;
    for (const f of FIRES)
      if (f.m.visible && f.t < f.life && Math.hypot(f.x - p.x, f.z - p.z) < f.r + 1.2) hot = true;
    if (!hot)
      for (const v of VEHICLES)
        if (v.burn > 0 && !v.dead && Math.abs(v.pos.x - p.x) < 4 && Math.abs(v.pos.z - p.z) < 4) hot = true;
    p.heat = hot ? p.heat + 0.25 : Math.max(0, p.heat - 0.25);
    if (p.heat > 3.5) GAS_hit(p, 1e3, p.ai, 0.5);
  }
}
/* ---- bare hands: with nothing in your hands FIRE throws punches, left and right in turn, at whoever is in
   front of you (a thumb or a stick turns you onto the nearest). Each one rocks them back a step; three in a row,
   or one when they are already hurt, puts them down. They run, or an officer comes for you; beating someone
   in front of the police, or to death, is a crime. Your guard stays up a moment between punches ---- */
const MEL = { t: -1, side: 1, cool: 0, guard: 0, chain: 0, chainT: 0, lx: 0, lz: 0 };
// a punch, and a swing of the bat: how long it takes, when it lands, its reach, where you step in to
const MEL_FIST = { len: 0.34, hit: 0.11, reach: 1.75, wide: 3.2, step: 0.85, cool: 0.4 },
  MEL_BAT = { len: 0.6, hit: 0.23, reach: 2.4, wide: 3.6, step: 1.45, cool: 0.66, bat: true },
  MEL_KNIFE = { len: 0.32, hit: 0.11, reach: 1.7, wide: 3.0, step: 0.95, cool: 0.36, knife: true };
function MEL_spec() {
  return WPN.cur && WPN_DEFS[WPN.cur].melee ? (WPN_DEFS[WPN.cur].knife ? MEL_KNIFE : MEL_BAT) : MEL_FIST;
}
// the nearest person in front within reach (wide: for turning onto them)
function MEL_target(wide) {
  const K = MEL_spec();
  let best = null,
    bd = (wide ? K.wide : K.reach) ** 2;
  const fx = Math.sin(PL.h),
    fz = Math.cos(PL.h);
  for (const p of PEDS) {
    if (p.dead || p.mate || p.state === 'knocked' || p.state === 'getup') continue;
    if (Math.abs((p.y || 0) - PL.y) > 1.2) continue;
    const dx = p.x - PL.x,
      dz = p.z - PL.z,
      d = dx * dx + dz * dz;
    if (d > bd) continue;
    const l = Math.sqrt(d) || 1;
    if ((dx * fx + dz * fz) / l < (wide ? 0.2 : 0.45)) continue;
    best = p;
    bd = d;
  }
  return best;
}
function MEL_update(dt, fire) {
  MEL.cool -= dt;
  MEL.guard = Math.max(0, MEL.guard - dt);
  if ((MEL.chainT -= dt) <= 0) MEL.chain = 0;
  const K = MEL_spec();
  if (fire && MEL.cool <= 0 && MEL.t < 0 && !PL.climb) {
    MEL.t = 0;
    MEL.side = -MEL.side;
    MEL.cool = K.cool;
    MEL.guard = 2.5;
    // square up: onto whoever is close, else the way the camera looks (with a mouse)
    const p = MEL_target(true);
    if (p) {
      PL.h = Math.atan2(p.x - PL.x, p.z - PL.z);
      // step in to them: a punch lands from about 0.8 m
      const d = Math.hypot(p.x - PL.x, p.z - PL.z),
        k = clamp(d - K.step, 0, 0.5);
      MEL.lx = Math.sin(PL.h) * k;
      MEL.lz = Math.cos(PL.h) * k;
    } else {
      MEL.lx = MEL.lz = 0;
      if (IN.mode === 'kb') PL.h = CAM.yaw;
    }
    sfx(K.bat ? 'batswing' : 'swing');
    if (K.knife) MEL.guard = 1.2; // (a shorter guard: a knife is carried low again sooner)
  }
  if (MEL.t >= 0) {
    const was = MEL.t;
    MEL.t += dt;
    // the step in, over the wind-up
    if (was < K.hit) {
      const f = (Math.min(MEL.t, K.hit) - was) / K.hit;
      PL.x += MEL.lx * f;
      PL.z += MEL.lz * f;
      collideCircle(PL, 0.35, PL.y, 1.0);
    }
    if (was < K.hit && MEL.t >= K.hit) MEL_strike(K);
    if (MEL.t > K.len) MEL.t = -1;
  }
}
function MEL_strike(K) {
  const p = MEL_target(false);
  if (!p) return MEL_car(K);
  const dx = p.x - PL.x,
    dz = p.z - PL.z,
    l = Math.hypot(dx, dz) || 1;
  MEL.chain = MEL.chainT > 0 ? MEL.chain + 1 : 1;
  MEL.chainT = K.bat ? 1.5 : 1.1;
  if (K.knife) return MEL_stab(p, dx, dz, l);
  p.hp = (p.hp === undefined ? 100 : p.hp) - (K.bat ? (MEL.chain >= 2 ? 45 : 35) : MEL.chain >= 3 ? 30 : 15);
  sfx(K.bat ? 'bathit' : 'punch', l);
  FX_burst(
    'hit',
    p.x - (dx / l) * 0.2,
    (p.y || 0) + 1.5,
    p.z - (dz / l) * 0.2,
    K.bat ? 0.9 : 0.6,
    K.bat ? 3 : 2,
  );
  CAM.shake = Math.min(1, CAM.shake + (K.bat ? 0.14 : 0.07));
  if (p.hp <= 0 || MEL.chain >= (K.bat ? 2 : 3) || p.hp < 40) {
    // down
    const f = K.bat ? 5 : 3.5;
    knockPed(p, (dx / l) * f, (dz / l) * f, 2.2);
    p.vy = 1.2;
    if (p.hp <= 0) {
      p.dead = true;
      p.down = 1e9;
    }
    MEL.chain = 0;
  } else {
    // rocked back a step
    p.x += (dx / l) * 0.3;
    p.z += (dz / l) * 0.3;
  }
  if (!p.cop && !p.soldier && p.state !== 'knocked') {
    // some put their fists up and come back at you (not with a gun in your hand); the rest run
    if (p.fights === undefined) p.fights = Math.random() < 0.4;
    p.thx = PL.x;
    p.thz = PL.z;
    if (p.state !== 'fight') p.state = p.fights && !K.bat ? 'fight' : 'flee';
    p.t = 0;
  }
  // people close by back off (a fist fight does not clear the street the way a gunshot does)
  for (const q of PEDS) {
    if (q === p || q.cop || q.soldier || q.state === 'knocked' || q.state === 'fight' || q.state === 'flee')
      continue;
    if (d2(q.x, q.z, p.x, p.z) > 10 * 10 || Math.random() < 0.5) continue;
    q.thx = PL.x;
    q.thz = PL.z;
    q.state = 'flee';
    q.t = 0;
  }
  if (LAW_ok(p)) return;
  if (p.cop) WPN_crime(p.dead ? 4 : 2, p.dead ? 'Killed an officer' : 'Assaulted an officer');
  else if (p.dead) WPN_crime(3, 'Beat someone to death');
  else if (policeNear(p.x, p.z, 60)) WPN_crime(1, 'Assault');
  else WIT_report(p.x, p.z, 'Assault', p);
}
// the knife into someone: from behind, unaware, they go down at once and without a sound; face on, two stabs
// (an officer or a soldier takes three). Blood, a stagger, and the street runs from it
function MEL_stab(p, dx, dz, l) {
  const fh = p.h || 0,
    behind = Math.sin(fh) * (dx / l) + Math.cos(fh) * (dz / l) > 0.55, // they face the way you are stabbing
    unaware =
      behind && p.state !== 'flee' && p.state !== 'fight' && p.state !== 'alert' && p.state !== 'chase';
  const tough = p.cop || p.soldier;
  p.hp = (p.hp === undefined ? 100 : p.hp) - (unaware ? 999 : tough ? 36 : 55);
  if (unaware)
    p.hush = true; // (not a sound out of them)
  else PED_voice(p, 'yelp');
  sfx('hitflesh', l);
  sfx('swing', l);
  FX_burst('hit', p.x - (dx / l) * 0.15, (p.y || 0) + 1.25, p.z - (dz / l) * 0.15, 0.7, 6);
  CAM.shake = Math.min(1, CAM.shake + 0.06);
  if (p.hp <= 0) {
    // they fold where they stand (a quiet one drops forward, away from you)
    knockPed(p, (dx / l) * (unaware ? 1.2 : 2.2), (dz / l) * (unaware ? 1.2 : 2.2), unaware ? 0.6 : 1.6);
    p.vy = 0.4;
    p.dead = true;
    p.down = 1e9;
    MEL.chain = 0;
  } else {
    p.x += (dx / l) * 0.2;
    p.z += (dz / l) * 0.2;
    if (!p.cop && !p.soldier && p.state !== 'knocked') {
      p.thx = PL.x;
      p.thz = PL.z;
      p.state = 'flee';
      p.t = 0;
    }
  }
  // a silent take-down from behind goes unseen unless someone is right there; anything else clears the street
  const quiet = unaware && p.dead;
  for (const q of PEDS) {
    if (q === p || q.cop || q.soldier || q.state === 'knocked' || q.state === 'flee') continue;
    if (d2(q.x, q.z, p.x, p.z) > (quiet ? 6 * 6 : 14 * 14)) continue;
    q.thx = PL.x;
    q.thz = PL.z;
    q.state = 'flee';
    q.t = 0;
  }
  if (LAW_ok(p)) return;
  // a soldier taken down while you sneak about the base: nobody knows, until another comes across the body (fort.js)
  if (quiet && p.soldier && FT.sneak) return;
  if (p.cop) WPN_crime(p.dead ? 4 : 2, p.dead ? 'Killed an officer' : 'Assaulted an officer');
  else if (p.dead && (!quiet || policeNear(p.x, p.z, 40))) WPN_crime(3, 'Stabbed someone to death');
  else if (p.dead) WIT_report(p.x, p.z, 'Murder', p);
  else if (policeNear(p.x, p.z, 60)) WPN_crime(2, 'Assault with a knife');
  else WIT_report(p.x, p.z, 'Assault with a knife', p);
}
// the knife into a car's tyre: it goes flat with a hiss
const MEL_TYRE = new V3();
function MEL_slash() {
  const fx = Math.sin(PL.h),
    fz = Math.cos(PL.h),
    hx = PL.x + fx * 0.8,
    hz = PL.z + fz * 0.8;
  for (const v of VEHICLES) {
    if (v === PL.veh || v.dead || (v.kind !== 'car' && v.kind !== 'bike') || v.def.tank || !v.wheels)
      continue;
    if (d2(v.pos.x, v.pos.z, PL.x, PL.z) > 49) continue;
    for (let k = 0; k < v.wheels.length; k++) {
      if (v.flat && v.flat[k]) continue;
      v.wheels[k].parent.getWorldPosition(MEL_TYRE);
      if (d2(MEL_TYRE.x, MEL_TYRE.z, hx, hz) > 0.85 * 0.85) continue;
      VH_burst(v, k);
      CAR_alarm(v);
      if (policeNear(v.pos.x, v.pos.z, 40)) WPN_crime(1, 'Vandalism');
      return true;
    }
  }
  return false;
}
// the bat (or a fist) against a car: a dent and sparks off the panel (a fist only thumps it); its alarm may go
function MEL_car(K) {
  if (K.knife) return MEL_slash();
  const fx = Math.sin(PL.h),
    fz = Math.cos(PL.h);
  for (const v of VEHICLES) {
    if (v === PL.veh || v.dead || v.kind === 'plane' || v.kind === 'heli' || v.kind === 'boat') continue;
    if (d2(v.pos.x, v.pos.z, PL.x, PL.z) > 64) continue;
    // along the bat, from the hands out to its end: the first point inside the car's outline
    const c = Math.cos(v.h),
      s = Math.sin(v.h);
    let hx = 0,
      hz = 0,
      hit = false;
    for (const r of K.bat ? [0.9, 1.5, 2.1] : [0.6, 0.95]) {
      hx = PL.x + fx * r;
      hz = PL.z + fz * r;
      const dx = hx - v.pos.x,
        dz = hz - v.pos.z;
      if (
        Math.abs(dx * c - dz * s) < (v.def.wid || 1.9) / 2 + 0.1 &&
        Math.abs(dx * s + dz * c) < (v.def.len || 4.4) / 2 + 0.1
      ) {
        hit = true;
        break;
      }
    }
    if (!hit) continue;
    if (K.bat) {
      v.damage(4);
      sfx('clank', 1);
      FX_burst('spark', hx, PL.y + 1.0, hz, 0.5, 6);
      CAM.shake = Math.min(1, CAM.shake + 0.1);
    } else sfx('thud', 1);
    CAR_alarm(v);
    if (K.bat && policeNear(v.pos.x, v.pos.z, 50)) WPN_crime(1, 'Vandalism');
    else if (K.bat && Math.random() < 0.5) WIT_report(hx, hz, 'Vandalism');
    return;
  }
}
// the bat in both hands: carried on the right shoulder; swung, it comes back past the ear, round level through
// the front at chest height with the hips turning into it, and follows through over the left shoulder
const MEL_BATKEYS = [
  // [time 0..1, grip x (in units of the shoulder's offset, + is to the right), grip y (from the shoulder), grip
  // z (forward), bat direction x (+ right), y, z, the body's turn]
  [0, 0.5, -0.2, 0.3, 0.18, 0.67, -0.72, 0],
  [0.3, 1.05, 0.02, 0.0, 0.28, 0.55, -0.79, -0.45],
  [0.48, 0.25, -0.26, 0.4, -0.45, 0.05, 0.89, 0.15],
  [0.66, -0.75, -0.2, 0.3, -0.97, 0.12, -0.2, 0.5],
  [1, 0.1, -0.2, 0.3, -0.1, 0.67, -0.72, 0.1],
];
function MEL_batPose(P, m) {
  if (m.parent !== P.spine) P.spine.add(m);
  const I = WPN_IK,
    sx = -P.armR.g.position.x, // the right shoulder's offset (it is on -x)
    sy = P.armR.g.position.y,
    u = MEL.t >= 0 ? clamp(MEL.t / MEL_BAT.len, 0, 1) : 0;
  let i = 0;
  while (i < MEL_BATKEYS.length - 2 && u > MEL_BATKEYS[i + 1][0]) i++;
  const A = MEL_BATKEYS[i],
    B = MEL_BATKEYS[i + 1],
    f = MEL.t >= 0 ? sstep(0, 1, (u - A[0]) / (B[0] - A[0])) : 0,
    k = (j) => A[j] + (B[j] - A[j]) * f;
  P.root.updateMatrixWorld(true);
  I.G.set(-k(1) * sx, sy + k(2), k(3));
  I.D.set(-k(4), k(5), k(6)).normalize();
  I.Z.copy(I.D);
  I.X.set(0, 1, 0).cross(I.Z);
  if (I.X.lengthSq() < 1e-4) I.X.set(1, 0, 0);
  I.X.normalize();
  I.Y.crossVectors(I.Z, I.X);
  I.m.makeBasis(I.X, I.Y, I.Z);
  m.quaternion.setFromRotationMatrix(I.m);
  m.position.copy(I.G);
  // the right hand above the left on the handle
  I.L.copy(I.G).addScaledVector(I.D, 0.045);
  I.pole.set(-1, -0.6, -0.3);
  WPN_reach(P.armR, I.L, I.pole, 1);
  I.L.copy(I.G).addScaledVector(I.D, -0.05);
  I.pole.set(1, -0.6, -0.3);
  WPN_reach(P.armL, I.L, I.pole, 1);
  P.root.rotation.y += k(7);
}
// the knife in the right hand: carried low by the hip, blade forward; after a stab, a guard with the left hand
// up; a stab drives the hand straight out at chest height, the body turning into it
function MEL_knifePose(P, m) {
  if (m.parent !== P.spine) P.spine.add(m);
  const I = WPN_IK,
    sx = P.armR.g.position.x, // the right shoulder (on -x)
    sy = P.armR.g.position.y,
    g = Math.min(1, MEL.guard * 2),
    e = MEL.t >= 0 ? Math.sin(Math.PI * clamp(MEL.t / MEL_KNIFE.len, 0, 1)) ** 0.7 : 0,
    up = Math.max(g, e);
  P.root.updateMatrixWorld(true);
  I.G.set(sx * (0.95 - 0.45 * up - 0.42 * e), sy - 0.5 + 0.47 * up - 0.05 * e, 0.14 + 0.08 * up + 0.4 * e);
  I.pole.set(-1, -0.75, -0.15);
  WPN_reach(P.armR, I.G, I.pole, 1);
  if (g > 0.01) {
    I.L.set(-sx * 0.42, sy + 0.04, 0.24);
    I.pole.set(1, -0.75, -0.15);
    WPN_reach(P.armL, I.L, I.pole, g);
  }
  // the blade out of the fist: forward and a little down when carried, level in the stab
  I.D.set(0, -0.35 + 0.33 * up, 1).normalize();
  I.Z.copy(I.D);
  I.X.set(0, 1, 0).cross(I.Z).normalize();
  I.Y.crossVectors(I.Z, I.X);
  I.m.makeBasis(I.X, I.Y, I.Z);
  m.quaternion.setFromRotationMatrix(I.m);
  m.position.copy(I.G).addScaledVector(I.D, 0.02);
  P.root.rotation.y += 0.22 * e;
}
// the boxer's guard, and the punch thrown straight out from it (the body turning into it)
function MEL_pose(P) {
  if ((MEL.guard <= 0 && MEL.t < 0) || !WPN_ready()) return;
  const I = WPN_IK,
    sx = P.armR.g.position.x, // the right shoulder (on -x)
    sy = P.armR.g.position.y,
    g = Math.min(1, MEL.guard * 2),
    ext = MEL.t >= 0 ? Math.sin(Math.PI * clamp(MEL.t / MEL_FIST.len, 0, 1)) ** 0.7 : 0;
  P.root.updateMatrixWorld(true);
  for (const s of [1, -1]) {
    const e = MEL.t >= 0 && MEL.side === s ? ext : 0;
    I.G.set(sx * s * (0.5 - 0.42 * e), sy + 0.03 - 0.05 * e, 0.2 + 0.4 * e);
    I.pole.set(-s, -0.75, -0.15);
    WPN_reach(s > 0 ? P.armR : P.armL, I.G, I.pole, Math.max(g, e), 1.3);
  }
  P.root.rotation.y += MEL.side * 0.2 * ext;
}
// aiming a grenade: the arc it will fly, dotted, and a ring where it comes down
const NADE_ARC_N = 48;
// round dots: a soft-edged disc drawn once
const NADE_DOT = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(16, 16, 0, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(16, 16, 15, 0, Math.PI * 2);
  x.fill();
  return new THREE.CanvasTexture(c);
})();
const NADE_ARC = new THREE.Points(
  new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(NADE_ARC_N * 3), 3),
  ),
  new THREE.PointsMaterial({
    color: 0xffc94d,
    map: NADE_DOT,
    size: 0.24,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    fog: false,
  }),
);
NADE_ARC.frustumCulled = false;
NADE_ARC.visible = false;
NADE_ARC.renderOrder = 6;
scene.add(NADE_ARC);
const NADE_LAND = new THREE.Mesh(
  new THREE.RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.8, depthWrite: false }),
);
NADE_LAND.visible = false;
NADE_LAND.renderOrder = 6;
scene.add(NADE_LAND);
const NADE_SIM = { sim: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wet: false, rest: false, touch: false };
function NADE_arc(show) {
  NADE_ARC.visible = NADE_LAND.visible = !!show;
  if (!show) return;
  NADE_from(WPN_m);
  NADE_vel(WPN_v);
  const G = NADE_SIM,
    a = NADE_ARC.geometry.attributes.position;
  Object.assign(G, {
    x: WPN_m.x,
    y: WPN_m.y,
    z: WPN_m.z,
    vx: WPN_v.x,
    vy: WPN_v.y,
    vz: WPN_v.z,
    wet: false,
    rest: false,
    touch: false,
  });
  // the flight until it first lands, a dot every 0.06 s (about a metre apart)
  for (let i = 0; i < NADE_ARC_N; i++) {
    if (i) for (let k = 0; k < 2 && !G.touch; k++) NADE_step(G, 0.03);
    a.setXYZ(i, G.x, G.y + 0.02, G.z);
  }
  a.needsUpdate = true;
  NADE_LAND.position.set(G.x, G.y - NADE_R + 0.04, G.z);
  NADE_LAND.visible = G.touch;
}

/* ---- the police fight back. From three stars, or two with a gun out (or fired lately), officers on foot draw
   their pistols: where they can see you they stop and shoot, a round every second or so, rather than walk up
   to cuff you (close in on someone unarmed, they still go for the cuffs). From three stars the passenger in a
   patrol car shoots from the window, and the air unit comes over: it circles above, keeps you in sight from up
   there (cover overhead hides you), lights you up at night, and from four stars a marksman aboard shoots too.
   It can be shot down. Body armour, from the gun shop, takes most of a bullet or a blast until it is spent ---- */
function COP_lethal() {
  const L = WANTED.level;
  return L >= 3 || (L >= 2 && (WPN.cur !== null || WPN.sinceShot < 30));
}
const COP_v = new V3(),
  COP_t = new V3(),
  COP_G = { geo: null };
// an officer's pistol, in the right hand along the forearm (it points where the arm points)
function COP_gun(p, on) {
  if (!p.gun) {
    if (!on) return;
    if (!COP_G.geo) COP_G.geo = WPN_model('pistol').geometry;
    const m = new THREE.Mesh(COP_G.geo, WPN_MAT);
    m.position.set(0, -RIG.fo - 0.05, 0.004);
    m.rotation.x = Math.PI / 2;
    p.P.armR.elbow.add(m);
    p.gun = m;
  }
  p.gun.visible = !!on;
}
// how likely a round is to hit: worse further off, at speed, and with you on the ground
function COP_chance(d, base) {
  const spd = PL.veh ? PL.veh.speed : Math.hypot(PL.vx, PL.vz);
  // (crouched: a smaller target, more of you behind whatever you are crouched behind)
  return (
    base *
    clamp(1.15 - d / 30, 0.2, 1) *
    clamp(1 - spd / 14, 0.3, 1) *
    (PL.knock > 0 ? 0.6 : PL.crouch && !PL.veh ? 0.7 : 1)
  );
}
// one round from (ox, oy, oz) at you
function COP_shoot(ox, oy, oz, k, dmg, why = 'Shot by the police', snd = 'shot') {
  const me = playerXYZ(),
    veh = PL.veh;
  COP_t.set(me.x, me.y + PLR_tgtY(), me.z);
  // firing into smoke, at where you were last seen: blind
  if (SMK.list.length && SMK_blocks(ox, oy, oz, COP_t.x, COP_t.y, COP_t.z)) k *= 0.15;
  let hit = Math.random() < k;
  if (!hit) {
    // a near miss: past your head, or into the street at your feet
    const a = Math.random() * 6.283,
      r = rand(0.5, 1.6);
    COP_t.x += Math.cos(a) * r;
    COP_t.z += Math.sin(a) * r;
    COP_t.y += rand(-1.1, 0.8);
  }
  // a wall in the way takes it
  const f = segBlock(ox, oy, oz, COP_t.x, COP_t.y, COP_t.z);
  if (f < 1) {
    hit = false;
    COP_t.set(ox + (COP_t.x - ox) * f, oy + (COP_t.y - oy) * f, oz + (COP_t.z - oz) * f);
  }
  WPN_tracer(COP_v.set(ox, oy, oz), COP_t);
  FX_spawn(FX_KIND.mflash, ox, oy, oz, 0, 0, 0).s = 0.8;
  sfx(snd, Math.hypot(ox - camera.position.x, oz - camera.position.z));
  if (hit) {
    if (veh) {
      // into the bodywork; now and then through it
      veh.damage(3);
      for (let i = 0; i < 3; i++)
        FX_spawn(FX_KIND.spark, COP_t.x, COP_t.y, COP_t.z, rand(-2, 2), rand(0.5, 3), rand(-2, 2)).gy = me.y;
      sfx('ricochet', 6);
      // a tank's armour stops every round
      if (veh.kind === 'bike' || (!veh.def.tank && Math.random() < 0.2))
        hurt(Math.round(dmg * 0.6), why, true);
    } else {
      hurt(dmg, why, true);
      FX_burst('hit', COP_t.x, COP_t.y, COP_t.z, 1, 4);
      sfx('hitflesh', 2);
      CAM.shake = Math.min(1, CAM.shake + 0.12);
    }
  } else {
    // a crack as it goes past close, grit where it lands
    if (Math.hypot(COP_t.x - me.x, COP_t.z - me.z) < 2.2) sfx('ricochet', 3);
    for (let i = 0; i < 2; i++)
      FX_spawn(
        FX_KIND.spark,
        COP_t.x,
        COP_t.y,
        COP_t.z,
        rand(-1.5, 1.5),
        rand(0.5, 2.5),
        rand(-1.5, 1.5),
      ).gy = COP_t.y - 1.5;
  }
}
// an officer on foot (state 'chase'): stand and shoot (true), or carry on running at you (false)
function COP_fight(p, pd, dt) {
  const on = COP_lethal() && !p.dead && STATE === 'play' && !PL.indoor && (PL.state === 'foot' || !!PL.veh);
  COP_gun(p, on);
  if (!on || pd > 32) return false;
  const me = playerXYZ();
  if ((p.losT = (p.losT || 0) - dt) <= 0) {
    p.losT = rand(0.25, 0.4);
    p.los = segBlock(p.x, p.y + 1.45, p.z, me.x, me.y + PLR_tgtY(), me.z) >= 1;
  }
  if (!p.los) return false;
  // close in on someone unarmed: go for the cuffs
  if (pd < 3.5 && PL.state === 'foot' && !WPN.cur) return false;
  p.aimP = clamp(Math.atan2(me.y + 1.1 - (p.y + 1.4), pd), -0.6, 0.6);
  if (p.fireT === undefined) p.fireT = rand(0.6, 1.3); // a moment to draw and take aim
  p.fireT -= dt;
  if (p.fireT <= 0 && Math.abs(wrapA(Math.atan2(me.x - p.x, me.z - p.z) - p.h)) < 0.35) {
    p.fireT = rand(1.1, 1.9);
    p.gun.updateWorldMatrix(true, false);
    COP_v.set(0, 0.084, 0.16).applyMatrix4(p.gun.matrixWorld);
    COP_shoot(COP_v.x, COP_v.y, COP_v.z, COP_chance(pd, 0.32), 5);
  }
  return true;
}
function COP_update(dt) {
  const lethal = COP_lethal();
  // guns go away when they are not needed (or the officer is down)
  for (const p of PEDS)
    if (p.gun && !p.gang && !p.mate)
      p.gun.visible = lethal && (p.state === 'chase' || p.state === 'block') && !p.dead;
  if (WANTED.level >= 3 && STATE === 'play' && !PL.indoor && (PL.state === 'foot' || PL.veh)) {
    const me = playerXYZ();
    for (const c of WANTED.cops) {
      if (c.dead || !c.ai || c.kind !== 'car' || c.ai.out > 0) continue; // its officers are out on foot
      const d = Math.hypot(c.pos.x - me.x, c.pos.z - me.z);
      if (d > 34 || d < 3) {
        c.gunT = Math.max(c.gunT || 0, 0.6);
        continue;
      }
      if (c.gunT === undefined) c.gunT = rand(1, 2);
      if ((c.gunT -= dt) > 0) continue;
      c.gunT = rand(1.1, 2);
      // the passenger leans out on your side
      const s = Math.sin(c.h),
        co = Math.cos(c.h),
        side = (me.x - c.pos.x) * co - (me.z - c.pos.z) * s >= 0 ? 1 : -1,
        w = c.def.wid / 2 + 0.15;
      const ox = c.pos.x + co * side * w + s * 0.2,
        oz = c.pos.z - s * side * w + co * 0.2,
        oy = c.pos.y + 1.25;
      if (segBlock(ox, oy, oz, me.x, me.y + 1, me.z) < 1) continue;
      COP_shoot(ox, oy, oz, COP_chance(d, 0.3) * (c.speed > 8 ? 0.6 : 1), 6);
    }
  }
  COPHELI_update(dt);
}

/* the air units: the police helicopter from three stars, and from five the army's gunship as well, which
   circles wider and higher, turns its nose on you and fires its rockets in pairs (with time between to run
   for cover) while the door gunner keeps up a rifle */
const COPHELI = {
  v: null,
  t: 6,
  ang: Math.random() * 6.283,
  fireT: 3,
  probeT: 0,
  climb: false,
  downed: false,
  rope: null, // officers fast-roping down (COPHELI_rope)
  ropeT: 12,
  ropeTold: false,
};
const GUNSHIP = {
  v: null,
  t: 5,
  ang: Math.random() * 6.283,
  fireT: 3,
  probeT: 0,
  climb: false,
  downed: false,
  army: true,
  rkT: 5,
  salvo: 0,
  told: false,
};
const AIR_UNITS = [COPHELI, GUNSHIP];
const COPHELI_BEAM = new THREE.Mesh(
  new THREE.CylinderGeometry(0.12, 2.6, 1, 18, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0xfff4d6,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  }),
);
COPHELI_BEAM.visible = false;
COPHELI_BEAM.renderOrder = 4;
scene.add(COPHELI_BEAM);
// the pool of light on the ground: bright in the middle, soft at the rim, a touch longer than wide
const COPHELI_POOL = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0xfff2cc,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
COPHELI_POOL.visible = false;
COPHELI_POOL.renderOrder = 4;
scene.add(COPHELI_POOL);
const COPHELI_aim = new V3();
function COPHELI_spawn(U, me) {
  const a = Math.random() * 6.283,
    x = me.x + Math.cos(a) * 320,
    z = me.z + Math.sin(a) * 320;
  const v = new Vehicle(U.army ? 'armyheli' : 'policeheli', x, z, Math.atan2(me.x - x, me.z - z));
  v.pos.y = Math.max(0, groundAt(x, z)) + 85;
  v.root.position.copy(v.pos);
  v.driver = 'ai';
  v.ai = { mode: 'air' };
  v.thr = 1;
  v.ground = false;
  v.siren = !U.army;
  U.v = v;
  U.downed = false;
  if (U.army) {
    U.rkT = 4;
    U.salvo = 0;
    if (!U.told) {
      U.told = true;
      toast(
        'Five stars: the army has sent a gunship. Keep moving and get under cover from its rockets.',
        4200,
      );
    }
  } else COPHELI_aim.set(me.x, me.y, me.z);
}
// the one nearest the camera that is up and flying (for the rotor's sound)
function AIR_near() {
  let best = null,
    bd = 1e18;
  for (const U of AIR_UNITS) {
    const v = U.v;
    if (!v || v.dead) continue;
    const d = d2(v.pos.x, v.pos.z, camera.position.x, camera.position.z);
    if (d < bd) {
      bd = d;
      best = v;
    }
  }
  return best;
}
function COPHELI_update(dt) {
  COPHELI_BEAM.visible = COPHELI_POOL.visible = false;
  for (const U of AIR_UNITS) AIR_unit(U, dt);
}
function AIR_unit(U, dt) {
  let v = U.v;
  if (v && !VEHICLES.includes(v)) v = U.v = null;
  if (!v && U.rope) ROPE_end(U);
  const me = playerXYZ(),
    L = WANTED.level,
    army = !!U.army,
    from = army ? 5 : 3,
    night = NIGHTF > 0.25;
  if (!v) {
    if (L < from)
      U.t = army ? 5 : 6; // up some seconds after the third star (the gunship after the fifth)
    else if (STATE === 'play' && !PL.indoor && (U.t -= dt) <= 0) {
      U.t = army ? 60 : 40;
      COPHELI_spawn(U, me);
    }
    return;
  }
  const C = v.ctl;
  C.thr = C.brk = C.steer = 0;
  v.pitchV = 0;
  if (v.dead || v.burn > 0) {
    if (U.rope) ROPE_end(U);
    // hit hard: it spins and comes down
    if (!U.downed) {
      U.downed = true;
      if (L > 0)
        WPN_crime(Math.min(5, L + 1), army ? 'Downed an army gunship' : 'Downed the police helicopter');
    }
    C.up = 0;
    C.down = 1;
    if (!v.ground) v.h += dt * 3.2;
    if (v.dead && v.ground && Math.hypot(v.pos.x - me.x, v.pos.z - me.z) > 160) {
      v.remove();
      U.v = null;
    }
    return;
  }
  const leave = L < from,
    dx = me.x - v.pos.x,
    dz = me.z - v.pos.z,
    d = Math.hypot(dx, dz) || 1;
  if (!army) COPHELI_rope(U, v, me, leave, d, dt);
  // where to: round and round above you, a little ahead if you are on the move; or away when it is over
  let tx, tz;
  if (leave) {
    tx = v.pos.x - (dx / d) * 120;
    tz = v.pos.z - (dz / d) * 120;
    if (d > 420) {
      v.remove();
      U.v = null;
      return;
    }
  } else {
    // the gunship stands off wider, where its rockets have room to fly
    U.ang += dt * (army ? 0.11 : 0.16);
    const lead = PL.veh ? 1.6 : 0.8,
      R = army ? 62 : 26;
    tx = me.x + Math.cos(U.ang) * R + (PL.veh ? PL.veh.vel.x : PL.vx) * lead;
    tz = me.z + Math.sin(U.ang) * R + (PL.veh ? PL.veh.vel.z : PL.vz) * lead;
  }
  // over the patch of street it is putting officers down on
  if (U.rope) {
    tx = U.rope.x;
    tz = U.rope.z;
  }
  const ex = tx - v.pos.x,
    ez = tz - v.pos.z,
    el = Math.hypot(ex, ez) || 1,
    ux = ex / el,
    uz = ez / el;
  // height: well above the street and you, and over any tower in its way (three looks ahead across the
  // rotor's width, towards where it is going)
  if ((U.probeT -= dt) <= 0) {
    U.probeT = 0.3;
    U.climb = false;
    for (const o of [-4.5, 0, 4.5]) {
      const x0 = v.pos.x - uz * o,
        z0 = v.pos.z + ux * o;
      if (segBlock(x0, v.pos.y + 0.5, z0, x0 + ux * 20, v.pos.y + 0.5, z0 + uz * 20) < 1) U.climb = true;
    }
  }
  // far off it cruises high over the towers, and comes down to circle low once it is over you
  let alt =
    Math.max(me.y, groundAt(v.pos.x, v.pos.z, v.pos.y), 0) +
    (d > 90 + (army ? 60 : 0) || leave ? 85 : army ? 44 : 34);
  if (U.climb && !U.rope) alt = Math.max(alt, v.pos.y + 20);
  // roping: it keeps its height on the way and comes straight down over the spot to hover 16 m up
  if (U.rope) alt = el < 6 ? U.rope.gy + 16 : Math.max(alt, v.pos.y);
  const err = alt - v.pos.y;
  C.up = clamp(err / 6, 0, 1);
  C.down = clamp(-err / 8, 0, 1);
  const sp = Math.min(leave ? 30 : 27, el * 0.7) * (U.climb ? 0.35 : 1);
  v.vel.x += ((ex / el) * sp - v.vel.x) * Math.min(1, dt * 0.9);
  v.vel.z += ((ez / el) * sp - v.vel.z) * Math.min(1, dt * 0.9);
  // the nose: along the way when travelling, on you when it is circling close
  const face =
    U.rope && U.rope.out
      ? v.h // (held steady over the spot while the ropes are out)
      : !leave && d < (army ? 150 : 70)
        ? Math.atan2(dx, dz)
        : Math.atan2(v.vel.x, v.vel.z);
  v.h += wrapA(face - v.h) * Math.min(1, dt * 1.2);
  // lean as a real one does: nose down to go, into the turn
  const s = Math.sin(v.h),
    c = Math.cos(v.h);
  const fwd = v.vel.x * s + v.vel.z * c,
    side = v.vel.x * c - v.vel.z * s;
  v.rollV = clamp(-side / 30, -1, 1) * 0.18;
  v.vis.rotation.set(clamp(fwd / 27, -0.5, 1) * 0.16, 0, v.rollV);
  if (army) return AIR_gunship(U, v, me, leave, dt);
  // the searchlight sweeps after you at night
  COPHELI_aim.x += (me.x - COPHELI_aim.x) * Math.min(1, dt * 2.2);
  COPHELI_aim.z += (me.z - COPHELI_aim.z) * Math.min(1, dt * 2.2);
  COPHELI_aim.y = groundAt(COPHELI_aim.x, COPHELI_aim.z, me.y + 1);
  if (night && !leave && d < 160) {
    const lx = v.pos.x + s * 1.75,
      ly = v.pos.y + 0.5,
      lz = v.pos.z + c * 1.75;
    const len = Math.hypot(COPHELI_aim.x - lx, COPHELI_aim.y - ly, COPHELI_aim.z - lz);
    COPHELI_BEAM.position.set(lx, ly, lz);
    COPHELI_BEAM.lookAt(COPHELI_aim);
    COPHELI_BEAM.scale.set(1, 1, len);
    COPHELI_BEAM.material.opacity = 0.09 * NIGHTF;
    if (!COPHELI_POOL.material.map) {
      COPHELI_POOL.material.map = NADE_DOT;
      COPHELI_POOL.material.needsUpdate = true;
    }
    // stretched along the line from the helicopter, as a slanting beam's footprint is
    COPHELI_POOL.position.set(COPHELI_aim.x, COPHELI_aim.y + 0.06, COPHELI_aim.z);
    COPHELI_POOL.rotation.y = Math.atan2(COPHELI_aim.x - lx, COPHELI_aim.z - lz);
    const slant = clamp(
      Math.hypot(COPHELI_aim.x - lx, COPHELI_aim.z - lz) / Math.max(1, ly - COPHELI_aim.y),
      0,
      2,
    );
    COPHELI_POOL.scale.set(1, 1, 1 + slant * 0.35);
    COPHELI_POOL.material.opacity = 0.5 * NIGHTF;
    COPHELI_BEAM.visible = COPHELI_POOL.visible = true;
  }
  // the marksman (four stars and up)
  if (L >= 4 && !leave && STATE === 'play' && !PL.indoor && (U.fireT -= dt) <= 0) {
    U.fireT = rand(1.4, 2.4);
    const ox = v.pos.x + c * 1.3,
      oy = v.pos.y + 1.3,
      oz = v.pos.z - s * 1.3,
      d3 = Math.hypot(me.x - ox, me.y - oy, me.z - oz);
    if (d3 < 80 && segBlock(ox, oy, oz, me.x, me.y + 1, me.z) >= 1)
      COP_shoot(ox, oy, oz, COP_chance(d3 * 0.6, 0.3), 7);
  }
}
/* ---- fast-roping: at three stars and up, with you on foot in the open close by, the police helicopter picks a
   clear patch of street near you (nothing overhead for its rotor), flies over it, comes down to hover 16 m up and
   puts two officers down on ropes from its doors, one from each side, a moment apart, as a tactical team does. They
   slide down braking near the bottom, land, and join the chase on foot; then it lets the ropes go and climbs
   back up to circle. Shoot it down meanwhile and whoever is still on a rope falls */
const ROPE_GEO = new THREE.CylinderGeometry(0.022, 0.022, 1, 6, 1, true).translate(0, -0.5, 0);
const ROPE_MAT = new THREE.MeshStandardMaterial({ color: 0x2b2a27, roughness: 0.95 });
const ROPES = [];
const ROPE_P = new V3();
// where the rope at side s (+1 left, -1 right) hangs from: an arm out over the door
function ROPE_top(v, s, out) {
  const c = Math.cos(v.h),
    sn = Math.sin(v.h);
  return out.set(v.pos.x + c * s * 1.4, v.pos.y + 1.75, v.pos.z - sn * s * 1.4);
}
// a clear patch of street 9-14 m from you that they can see you from, with nothing over it for the rotor
function ROPE_spot(v, me) {
  const a0 = Math.atan2(v.pos.x - me.x, v.pos.z - me.z);
  for (const da of [0, 1, -1, 2, -2, 3]) {
    for (const r of [11, 14, 9]) {
      const a = a0 + da * 1.05,
        x = me.x + Math.sin(a) * r,
        z = me.z + Math.cos(a) * r;
      if (isWater(x, z)) continue;
      const gy = groundAt(x, z, me.y + 2);
      if (Math.abs(gy - me.y) > 1.2) continue;
      if (segBlock(x, gy + 1.2, z, me.x, me.y + 1.2, me.z) < 1) continue;
      let open = true;
      for (const [ox, oz, lo] of [
        [0, 0, 0.4],
        [6, 0, 9],
        [-6, 0, 9],
        [0, 6, 9],
        [0, -6, 9],
        [1.4, 1.4, 0.6],
        [-1.4, -1.4, 0.6],
      ])
        if (segBlock(x + ox, gy + 40, z + oz, x + ox, gy + lo, z + oz) < 1) {
          open = false;
          break;
        }
      if (open) return { x, z, gy };
    }
  }
  return null;
}
function COPHELI_rope(U, v, me, leave, d, dt) {
  const R = U.rope;
  if (WANTED.level < 1) U.ropeTold = false;
  if (!R) {
    if (
      leave ||
      WANTED.level < 3 ||
      PL.state !== 'foot' ||
      PL.indoor ||
      PL.swim ||
      d > 60 ||
      STATE !== 'play' ||
      (U.ropeT -= dt) > 0
    )
      return;
    // only when the officers on the ground are not already on you (they put a team down where the cars cannot
    // get to you, or when you have seen off the ones that could)
    let near = 0,
      all = 2;
    for (const o of WANTED.officers) {
      if (!o.dead) all++;
      if (o.state !== 'knocked' && (o.x - me.x) ** 2 + (o.z - me.z) ** 2 < 50 * 50) near++;
    }
    // (and no more people on foot than the cars may let out: fewer on a phone)
    if (near >= 3 || all > TR_FOOT_CAP()) {
      U.ropeT = 3;
      return;
    }
    const sp = ROPE_spot(v, me);
    if (!sp) {
      U.ropeT = 2; // nowhere clear yet: look again shortly
      return;
    }
    U.rope = { x: sp.x, z: sp.z, gy: sp.gy, t: 0, out: false, men: [], done: 0 };
    return;
  }
  R.t += dt;
  if (!R.out) {
    // getting over the spot and down to hover: give up if it takes too long, or you are off in a car
    if (R.t > 16 || leave || PL.state !== 'foot') return ROPE_end(U);
    const ok =
      Math.hypot(v.pos.x - R.x, v.pos.z - R.z) < 2.5 &&
      Math.abs(v.pos.y - (R.gy + 16)) < 2 &&
      Math.hypot(v.vel.x, v.vel.z) < 3;
    if (!ok) return;
    R.out = true;
    R.t = 0;
    if (!U.ropeTold) {
      U.ropeTold = true;
      toast('The police helicopter is putting officers down on ropes!', 2600);
    }
  }
  // the ropes, hanging straight down to the street
  for (let k = 0; k < 2; k++) {
    let m = ROPES[k];
    if (!m) {
      m = ROPES[k] = new THREE.Mesh(ROPE_GEO, ROPE_MAT);
      m.castShadow = false;
      scene.add(m);
    }
    ROPE_top(v, k ? -1 : 1, ROPE_P);
    m.position.copy(ROPE_P);
    m.scale.y = Math.max(0.5, ROPE_P.y - R.gy + 0.6); // (a coil of it lies on the ground)
    m.visible = true;
  }
  // two officers, one each side, the second a moment after the first
  for (let k = 0; k < 2; k++) {
    if (R.men.length === k && R.t > k * 0.9) {
      ROPE_top(v, k ? -1 : 1, ROPE_P);
      const ped = TR_officer(ROPE_P.x, ROPE_P.y - 1.15, ROPE_P.z, v.h + (k ? 1 : -1) * 1.5708, null);
      R.men.push({ ped, k, vy: 0, down: false });
      sfx('rope', Math.hypot(ROPE_P.x - me.x, ROPE_P.z - me.z));
    }
  }
  for (const M of R.men) {
    if (M.down) continue;
    const p = M.ped;
    ROPE_top(v, M.k ? -1 : 1, ROPE_P);
    // facing the helicopter's side, the rope in front of the hands: braking hard over the last couple of metres
    const left = p.y - R.gy;
    M.vy = left > 2.4 ? Math.min(5.5, M.vy + 9 * dt) : Math.max(0.9, M.vy - 12 * dt);
    p.y = Math.max(R.gy, p.y - M.vy * dt);
    p.h = v.h + (M.k ? 1 : -1) * 1.5708;
    p.x = ROPE_P.x + Math.sin(p.h) * -0.3;
    p.z = ROPE_P.z + Math.cos(p.h) * -0.3;
    p.P.root.position.set(p.x, p.y, p.z);
    p.P.root.rotation.y = p.h;
    animPerson(p.P, dt, 'rope', 0);
    if (p.y <= R.gy + 0.01) {
      // boots down: off the rope and after you
      M.down = true;
      R.done++;
      p.y = R.gy;
      p.h = Math.atan2(me.x - p.x, me.z - p.z);
      p.state = 'chase';
      PEDS.push(p);
      WANTED.officers.push(p);
      sfx('step', Math.hypot(p.x - me.x, p.z - me.z));
    }
  }
  // both down: it lets the ropes go and climbs away to circle again
  if (R.done >= 2) {
    R.left = (R.left || 0) + dt;
    if (R.left > 1.2) ROPE_end(U);
  }
}
// the ropes away; anyone still on one falls the rest of the way (the helicopter was hit, or is gone), and a long
// fall leaves them hurt
function ROPE_end(U) {
  const R = U.rope;
  U.rope = null;
  U.ropeT = 50;
  for (const m of ROPES) m.visible = false;
  if (!R) return;
  for (const M of R.men) {
    if (M.down) continue;
    const p = M.ped;
    p.state = 'knocked';
    p.vy = -M.vy;
    p.vx = p.vz = 0;
    p.t = 0;
    p.down = 4;
    if (p.y - R.gy > 5) p.hp = Math.min(p.hp, 35);
    PEDS.push(p);
    WANTED.officers.push(p);
  }
}
// the gunship's weapons: rockets in pairs from the pods when its nose is on you (aimed a little ahead of where
// you are going, and never quite true, so a sprint sideways or a corner beats them), and the door gunner's rifle
const AIR_P = new V3(),
  AIR_D = new V3();
function AIR_gunship(U, v, me, leave, dt) {
  if (leave || STATE !== 'play' || PL.indoor || v.ground) return;
  const s = Math.sin(v.h),
    c = Math.cos(v.h),
    d3 = Math.hypot(me.x - v.pos.x, me.y - v.pos.y, me.z - v.pos.z),
    off = Math.abs(wrapA(Math.atan2(me.x - v.pos.x, me.z - v.pos.z) - v.h));
  // the door gunner, from the side door
  if ((U.fireT -= dt) <= 0) {
    U.fireT = rand(1.1, 2);
    const ox = v.pos.x + c * 1.2,
      oy = v.pos.y + 1.2,
      oz = v.pos.z - s * 1.2;
    if (d3 < 95 && segBlock(ox, oy, oz, me.x, me.y + 1, me.z) >= 1)
      COP_shoot(ox, oy, oz, COP_chance(d3 * 0.7, 0.25), 9);
  }
  U.rkT -= dt;
  if (U.salvo <= 0 && (U.rkT > 0 || off > 0.3 || d3 > 175 || d3 < 22)) return;
  if (U.salvo <= 0) {
    U.salvo = 2;
    U.rkT = 0;
  }
  if (U.rkT > 0) return;
  // a pod's mouth, and the line from it to the mark: the ground just ahead of you, or the vehicle you are in
  HELI_aimLine(v, AIR_P, AIR_D, U.salvo % 2 ? 1 : -1);
  const pv = PL.veh,
    vx = pv ? pv.vel.x : PL.vx,
    vz = pv ? pv.vel.z : PL.vz,
    tgo = d3 / 120,
    miss = pv ? rand(1.5, 4.5) : rand(3, 7),
    ma = Math.random() * 6.283,
    lead = pv ? 0.75 : 0.4,
    tx = me.x + vx * tgo * lead + Math.cos(ma) * miss,
    tz = me.z + vz * tgo * lead + Math.sin(ma) * miss,
    ty =
      pv && pv.kind !== 'car' && pv.kind !== 'bike'
        ? me.y + 0.6
        : groundAt(tx, tz, me.y + 1) + (pv ? 0.7 : 0.15);
  if (segBlock(AIR_P.x, AIR_P.y, AIR_P.z, me.x, me.y + 1.2, me.z) < 1) {
    // lost sight of you behind a building: hold the second one
    U.salvo = 0;
    U.rkT = rand(2, 3);
    return;
  }
  AIR_D.set(tx - AIR_P.x, ty - AIR_P.y, tz - AIR_P.z).normalize();
  TANK_rocket(AIR_P, AIR_D, 70, v, null); // (its own speed left out: it would carry them long)
  FX_spawn(FX_KIND.mflash, AIR_P.x, AIR_P.y, AIR_P.z, 0, 0, 0).s = 2.4;
  FX_spawn(FX_KIND.smoke, AIR_P.x - AIR_D.x * 1.5, AIR_P.y, AIR_P.z - AIR_D.z * 1.5, 0, 0.5, 0);
  sfx('rocket', Math.hypot(AIR_P.x - camera.position.x, AIR_P.z - camera.position.z));
  if (--U.salvo > 0) U.rkT = 0.35;
  else U.rkT = pv ? rand(5.5, 8) : rand(8, 11); // slower at someone on foot, who has to be able to run for it
}

/* body armour, worn: a plate carrier over the top, built to your own build from the torso's shape */
const VEST = {
  m: null,
  body: null,
  mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }),
};
// a plate carrier made to fit a build: the shell round the chest and back, shoulder straps, three magazine
// pouches across the front and a patch on the chest. One geometry per build and colour, shared by all who wear it
const VEST_GEO = {};
function VEST_geo(body, hex) {
  const key = body + hex;
  if (VEST_GEO[key]) return VEST_GEO[key];
  const D = BUILD[body],
    zs = RIG.zs,
    I = new THREE.Matrix4(),
    M = (x, y, z, w, h, d) =>
      new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion(), new V3(w, h, d));
  const dk = new THREE.Color(hex).multiplyScalar(0.8);
  const fem = body === 'f',
    shell = BOD_torso(D, fem, 0.026, 0.15, 0.46, { rows: 12, openTop: true, openEnd: true });
  const parts = [{ g: shell, m: I, c: col3(hex) }];
  for (const sx of [-1, 1])
    parts.push({ g: WPN_BOX, m: M(sx * 0.1, 0.505, 0, 0.066, 0.115, 0.215), c: col3(hex) });
  // the front of the carrier at a height (and its back: BOD_back), standing off the chest
  const Fz = (y) => D.prof(y) * zs + 0.026 + BOD_front(fem, y, 0.05),
    Bz = (y) => D.prof(y) * zs + 0.026 + BOD_back(fem, y, 0.05),
    fz = Fz(0.22) + 0.008;
  for (const x of [-0.075, 0, 0.075]) parts.push({ g: WPN_BOX, m: M(x, 0.22, fz, 0.062, 0.09, 0.04), c: dk });
  parts.push({ g: WPN_BOX, m: M(0, 0.38, Fz(0.38) + 0.004, 0.11, 0.04, 0.01), c: col3(0xc9ccd2) });
  /* the rest of what makes one read as a real modular carrier: the webbing (rows of strap stitched across the
     front and back to hang pouches on), the magazines standing in their open-top pouches with the bungee
     across, an admin pouch with its zip, the cummerbund's elastic at the sides, padding on the shoulders, a
     back panel with the radio in its pouch and its whip antenna up past the shoulder, and the drag handle at
     the top of the back */
  const F = Fz,
    X = (y) => D.prof(y) + 0.026,
    web = new THREE.Color(hex).multiplyScalar(0.68),
    lt = new THREE.Color(hex).multiplyScalar(1.12),
    BLK = col3(0x1f2022),
    B = (x, y, z, w, h, d, c) => parts.push({ g: WPN_BOX, m: M(x, y, z, w, h, d), c });
  for (const x of [-0.075, 0, 0.075]) {
    for (const dx of [-0.014, 0.014]) B(x + dx, 0.28, fz - 0.004, 0.022, 0.03, 0.026, BLK); // two mags a pouch
    B(x, 0.257, fz + 0.021, 0.064, 0.006, 0.004, BLK); // the bungee across their tops
  }
  for (const y of [0.31, 0.345]) B(0, y, F(y) + 0.004, 0.2, 0.012, 0.008, web);
  B(0.06, 0.327, F(0.327) + 0.018, 0.075, 0.06, 0.024, dk); // the admin pouch over the webbing,
  B(0.06, 0.352, F(0.352) + 0.031, 0.07, 0.004, 0.003, BLK); // its zip
  const bp = Bz(0.3) + 0.03; // the back panel (stands proud of the shell)
  B(0, 0.29, -bp + 0.016, 0.22, 0.24, 0.032, lt);
  for (const y of [0.2, 0.24, 0.28, 0.32, 0.36]) B(0, y, -bp - 0.002, 0.22, 0.012, 0.006, web);
  B(-0.065, 0.31, -bp - 0.025, 0.06, 0.11, 0.045, dk); // the radio's pouch on it,
  B(-0.065, 0.375, -bp - 0.022, 0.024, 0.022, 0.024, BLK); // the radio's top and knob,
  B(-0.075, 0.53, -bp - 0.018, 0.007, 0.3, 0.007, BLK); // and its whip antenna
  B(0, 0.443, -Bz(0.43) - 0.018, 0.07, 0.014, 0.016, BLK); // the drag handle
  for (const sx of [-1, 1]) {
    for (const dx of [-0.032, 0.032]) B(dx, 0.432, -Bz(0.43) - 0.01, 0.012, 0.03, 0.02, BLK);
    B(sx * (X(0.2) + 0.004), 0.2, 0, 0.008, 0.08, F(0.2) * 1.3, web); // the cummerbund,
    for (const y of [0.18, 0.22]) B(sx * (X(0.2) + 0.009), y, 0, 0.004, 0.008, F(0.2) * 1.2, BLK); // its elastic
    B(sx * 0.1, 0.535, 0, 0.08, 0.02, 0.27 * zs * 1.2, lt); // the shoulder pads
  }
  VEST_GEO[key] = mergeParts(parts, true);
  shell.dispose();
  return VEST_GEO[key];
}
function VEST_update() {
  const P = PL.P;
  // (off while you try on clothes: it hid what you were buying)
  const on = (S.armour || 0) > 0 && P && PL.state !== 'dead' && !(SHOP.open && SHOP.p.type !== 'guns');
  if (!on) {
    if (VEST.m) VEST.m.visible = false;
    return;
  }
  const body = P.look && P.look.body === 'f' ? 'f' : 'm';
  if (!VEST.m || VEST.body !== body || VEST.m.parent !== P.spine) {
    if (VEST.m && VEST.m.parent) VEST.m.parent.remove(VEST.m);
    VEST.m = new THREE.Mesh(VEST_geo(body, 0x2a303b), VEST.mat);
    VEST.m.castShadow = true;
    VEST.body = body;
    P.spine.add(VEST.m);
  }
  VEST.m.visible = true;
}

/* ---- the tracer: a bright streak from the barrel that fades in a blink ---- */
const WPN_TR = [];
const WPN_TR_MAT = new THREE.MeshBasicMaterial({
  color: 0xffe2a0,
  transparent: true,
  opacity: 0.9,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fog: false,
});
const WPN_TR_GEO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
function WPN_tracer(a, H) {
  let m = WPN_TR.find((x) => !x.visible);
  if (!m) {
    if (WPN_TR.length >= 4) m = WPN_TR[0];
    else {
      m = new THREE.Mesh(WPN_TR_GEO, WPN_TR_MAT.clone());
      m.frustumCulled = false;
      m.renderOrder = 4;
      scene.add(m);
      WPN_TR.push(m);
    }
  }
  const len = Math.hypot(H.x - a.x, H.y - a.y, H.z - a.z) || 0.01;
  // only the far part of the path: the streak starts a little out of the barrel, like a real tracer's glow
  const s = Math.min(1.2, len * 0.3),
    k = s / len;
  m.position.set(a.x + (H.x - a.x) * k, a.y + (H.y - a.y) * k, a.z + (H.z - a.z) * k);
  m.lookAt(H.x, H.y, H.z);
  m.scale.set(0.014, 0.014, Math.max(0.01, len - s));
  m.material.opacity = 0.85;
  m.visible = true;
  m.userData.t = 0.06;
}
function WPN_tracers(dt) {
  for (const m of WPN_TR) {
    if (!m.visible) continue;
    m.userData.t -= dt;
    m.material.opacity = Math.max(0, m.userData.t / 0.06) * 0.85;
    if (m.userData.t <= 0) m.visible = false;
  }
}

/* ---- the gun and the arms: the gun is placed where a real shooter holds it (a long gun's stock in the
   shoulder, a pistol out in front of the chest, both following the aim; lowered, by the thigh or across the
   body), and each arm is solved to reach it: a two-bone reach from the shoulder, the elbow bending towards
   a pole (down and out). Everything is worked out in the spine's space, so the gun rides the body ---- */
const WPN_IK = {
  q: new THREE.Quaternion(),
  q2: new THREE.Quaternion(),
  m: new THREE.Matrix4(),
  D: new V3(),
  Dl: new V3(),
  G: new V3(),
  Gl: new V3(),
  X: new V3(),
  Y: new V3(),
  Z: new V3(),
  u: new V3(),
  w: new V3(),
  p: new V3(),
  t: new V3(),
  L: new V3(),
  pole: new V3(),
};
/* How a long gun is shot: not square on, but turned, the left shoulder forward, or that arm would never reach the
   fore-end; the head stays on the target. Carried, the butt stays in the shoulder and the muzzle goes down and
   across (low ready), both hands on it. (The turn eases in; animPerson eases it out again.) */
const WPN_TURN = { up: -0.66, down: -0.34, pistol: -0.12 };
function WPN_stance(P, want) {
  const d = (want - P.tw) * 0.3;
  P.tw += d;
  P.spine.rotation.y += d;
  P.head.rotation.y -= d;
}
// where a long gun is when it is carried: I.Gl (the grip) and I.Dl (the barrel), against the right shoulder
function WPN_lowReady(sx, sy) {
  const I = WPN_IK;
  I.Dl.set(0.62, -0.5, 0.6).normalize();
  I.Gl.set(sx + 0.08, sy - 0.07, 0.1).addScaledVector(I.Dl, 0.33);
}
// the firing hand round the pistol grip (I.G, the gun's own axes in I.X, I.Y, I.Z; it is raked back, the thumb on top)
function WPN_gripR(arm, w) {
  const I = WPN_IK;
  I.t.copy(I.Y).multiplyScalar(0.96).addScaledVector(I.Z, 0.26);
  HAND_hold(arm, I.G, I.t, null, I.pole, w, 0.95);
}
// the other hand (at I.L): under a long gun's fore-end, the palm up and the thumb forward along the near side; or
// round the front of the firing hand on a pistol
function WPN_gripL(arm, long, w) {
  const I = WPN_IK;
  if (long) {
    I.w.copy(I.X).multiplyScalar(-0.93).addScaledVector(I.Y, 0.36);
    HAND_hold(arm, I.L, I.Z, I.w, I.pole, w, 0.78);
  } else {
    I.t.copy(I.Y).multiplyScalar(0.96).addScaledVector(I.Z, 0.26);
    HAND_hold(arm, I.L, I.t, null, I.pole, w, 0.8);
  }
}
function WPN_reach(arm, T, pole, wgt, grip = 1) {
  const I = WPN_IK,
    S = arm.g.position,
    a = RIG.up,
    b = RIG.fo + 0.05;
  const dir = I.t.subVectors(T, S);
  const d = clamp(dir.length(), 0.08, a + b - 0.002);
  dir.normalize();
  const phi = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const perp = I.p.copy(pole).addScaledVector(dir, -dir.dot(pole));
  if (perp.lengthSq() < 1e-6) perp.set(0, -1, 0);
  perp.normalize();
  const u = I.u.copy(dir).multiplyScalar(Math.cos(phi)).addScaledVector(perp, Math.sin(phi));
  // the forearm, from the elbow to the hand at T
  const w = I.w.set(dir.x * d - u.x * a, dir.y * d - u.y * a, dir.z * d - u.z * a).normalize();
  w.addScaledVector(u, -u.dot(w));
  if (w.lengthSq() < 1e-6) w.copy(perp);
  w.normalize();
  // the shoulder turns its -y onto the upper arm and its +z (the side the elbow folds to) onto the forearm
  I.Y.copy(u).negate();
  I.Z.copy(w);
  I.X.crossVectors(I.Y, I.Z);
  I.m.makeBasis(I.X, I.Y, I.Z);
  I.q.setFromRotationMatrix(I.m);
  arm.g.quaternion.slerp(I.q, wgt);
  const bend = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  arm.elbow.rotation.x += (-bend - arm.elbow.rotation.x) * wgt;
  arm.elbow.rotation.y *= 1 - wgt;
  arm.elbow.rotation.z *= 1 - wgt;
  arm.held = true;
  HAND_curl(arm, lerp(arm.grip, grip, wgt));
}
// the flamethrower: each 'shot' (16 a second) throws a little more burning fuel down the aim. Anyone in the stream
// catches fire (and runs), a car in it takes damage until it goes up, and where it comes down the ground burns
const FLM = { fireT: 0, crimeT: 0, pilotT: 0 };
const FLM_D = new V3(),
  FLM_P = new V3();
function FLM_shoot(mz) {
  const tg = WPN_valid(WPN.target) ? WPN.target : null;
  if (tg)
    FLM_D.set(tg.x, tg.y + 1.0, tg.z)
      .sub(mz)
      .normalize();
  else {
    // toward the point the camera aims at, ten metres or so past you
    camera.getWorldDirection(FLM_D);
    const t =
      (PL.x - camera.position.x) * FLM_D.x +
      (PL.y + 1.3 - camera.position.y) * FLM_D.y +
      (PL.z - camera.position.z) * FLM_D.z +
      10;
    FLM_D.multiplyScalar(t).add(camera.position).sub(mz);
    // (held at the hip it is levelled or lifted, never pointed at the ground at your feet)
    FLM_D.y = Math.max(FLM_D.y, -0.05 * Math.hypot(FLM_D.x, FLM_D.z));
    FLM_D.normalize();
  }
  // (spread along the metre the stream travels between bursts, so it reads as one rope of fire, not beads)
  for (let k = 0; k < 4; k++) {
    const j = (k + Math.random()) * 0.25;
    emit(
      'flame',
      mz.x + FLM_D.x * j,
      mz.y + FLM_D.y * j,
      mz.z + FLM_D.z * j,
      FLM_D.x * 16 + rand(-0.7, 0.7),
      FLM_D.y * 16 + rand(-0.4, 0.8),
      FLM_D.z * 16 + rand(-0.7, 0.7),
    );
  }
  sfx('flame');
  // people in the stream
  let lit = null;
  for (const p of PEDS) {
    if (p.dead || p.mate || p.burnT > 3) continue;
    const dx = p.x - mz.x,
      dy = p.y + 1.0 - mz.y,
      dz = p.z - mz.z,
      l = Math.hypot(dx, dy, dz);
    if (l > 11 || (dx * FLM_D.x + dy * FLM_D.y + dz * FLM_D.z) / l < (l < 2.5 ? 0.8 : 0.975)) continue;
    if (segBlock(mz.x, mz.y, mz.z, p.x, p.y + 1.0, p.z) < 1) continue;
    if (!(p.burnT > 0)) {
      PED_voice(p, 'scream');
      p.thx = PL.x;
      p.thz = PL.z;
      if (p.state !== 'knocked' && !p.soldier) {
        p.state = 'flee';
        p.t = 0;
      }
    }
    p.burnT = 4.5;
    lit = p;
  }
  // cars in it, until they go up
  for (const v of VEHICLES) {
    if (v.dead || v === PL.veh || v.kind === 'plane') continue;
    const dx = v.pos.x - mz.x,
      dy = v.pos.y + 0.8 - mz.y,
      dz = v.pos.z - mz.z,
      l = Math.hypot(dx, dy, dz);
    if (l > 11.5 || (dx * FLM_D.x + dy * FLM_D.y + dz * FLM_D.z) / l < Math.cos(Math.atan2(2.2, l))) continue;
    v.damage(1.6);
  }
  // the ground burns where the stream comes down (not on the water, nor when it goes up into the sky)
  if ((FLM.fireT -= WPN_DEFS.flamer.rate) <= 0) {
    FLM.fireT = 0.45;
    let hit = false;
    for (let t = 1; t <= 11 && !hit; t += 0.5) {
      FLM_P.copy(mz).addScaledVector(FLM_D, t);
      FLM_P.y -= 0.012 * t * t; // (the fuel falls as it goes)
      if (FLM_P.y <= groundAt(FLM_P.x, FLM_P.z, FLM_P.y + 0.2) + 0.15) hit = true;
    }
    const gy = groundAt(FLM_P.x, FLM_P.z, FLM_P.y + 0.5);
    // (never at your own feet: a pool of it lights no nearer than six metres out)
    if ((hit || FLM_P.y - gy < 2.5) && !isWater(FLM_P.x, FLM_P.z) && d2(FLM_P.x, FLM_P.z, PL.x, PL.z) > 36)
      FIRE_at(FLM_P.x, gy, FLM_P.z, rand(5, 7), 4);
  }
  if ((FLM.crimeT -= WPN_DEFS.flamer.rate) <= 0) {
    FLM.crimeT = 2;
    WPN_alarm(null, mz.x, mz.z);
    if (lit) WPN_crime(lit.cop ? 3 : 2, lit.cop ? 'Set an officer on fire' : 'Set someone on fire');
    else WPN_crime(policeNear(mz.x, mz.z, 90) ? 2 : 1, 'Arson');
  }
}
// the pilot light, while it is in your hands
function FLM_tick(dt) {
  if (WPN.cur !== 'flamer' || !WPN.mesh || !WPN.mesh.visible || PL.state !== 'foot' || PL.swim) return;
  if ((FLM.pilotT -= dt) > 0) return;
  FLM.pilotT = 0.07;
  const mz = WPN_muzzle(FLM_P);
  emit('pilot', mz.x, mz.y, mz.z, 0, 0.3, 0);
}
// a rotary gun's barrels: spun up while the trigger is held (it fires only at full speed), winding down after.
// Called with want from the trigger check; WPN_spinTick turns the barrels every frame
function WPN_spinUp(dt, want) {
  const d = WPN.cur && WPN_DEFS[WPN.cur];
  if (!d || !d.spin) return true;
  WPN.spinWant = want;
  return WPN.spin >= 1;
}
function WPN_spinTick(dt) {
  const d = WPN.cur && WPN_DEFS[WPN.cur];
  if (!d || !d.spin) {
    WPN.spin = 0;
    WPN.spinWant = false;
    return;
  }
  const was = WPN.spin || 0;
  WPN.spin = clamp(was + (WPN.spinWant ? dt / 0.55 : -dt / 1.6), 0, 1);
  if (WPN.spinWant && was === 0) sfx('spinup');
  else if (!WPN.spinWant && was >= 1) sfx('spindown');
  WPN.spinWant = false;
  const b = WPN.mesh && WPN.mesh.userData.spin;
  if (b) b.rotation.z -= WPN.spin * 52 * dt; // 500 turns a minute at full speed: a barrel at each of six shots
}
function WPN_pose(P) {
  if (!WPN.cur) return MEL_pose(P);
  const m = WPN.mesh;
  if (!m) return;
  if (!WPN.cur || PL.state !== 'foot' || PL.para || PL.freefall || PL.swim) return;
  if (WPN_DEFS[WPN.cur].knife) return MEL_knifePose(P, m);
  if (WPN_DEFS[WPN.cur].melee) return MEL_batPose(P, m);
  const I = WPN_IK,
    d = WPN_DEFS[WPN.cur],
    r = WPN.raise,
    long = d.long,
    sp = P.spine,
    sx = P.armR.g.position.x, // the right shoulder (it is on -x)
    sy = P.armR.g.position.y;
  if (m.parent !== sp) sp.add(m);
  if (!d.thrown && !d.waist) WPN_stance(P, long ? lerp(WPN_TURN.down, WPN_TURN.up, r) : WPN_TURN.pistol * r);
  P.root.updateMatrixWorld(true);
  // the aim in the spine's space
  sp.getWorldQuaternion(I.q2).invert();
  const t = WPN_valid(WPN.target) ? WPN.target : null;
  if (t) I.D.set(t.x - PL.x, t.y + 1.22 - (PL.y + 1.4), t.z - PL.z).normalize();
  else camera.getWorldDirection(I.D);
  I.D.applyQuaternion(I.q2);
  if (d.thrown) {
    // a grenade: in the hand by the hip; aimed, cocked back past the shoulder with the free arm pointing the
    // way; thrown, the hand comes over the top and forward, lets go and follows through down
    I.Gl.set(sx + 0.04, sy - 0.5, 0.12);
    I.G.set(sx - 0.07, sy + 0.13, -0.17);
    const u = WPN.throwT;
    let w = r,
      free = r;
    if (u >= 0 && u < NADE_REL) {
      I.t.set(sx + 0.03, sy + 0.2, 0).addScaledVector(I.D, 0.5);
      I.G.lerp(I.t, (u / NADE_REL) ** 2);
      w = 1;
    } else if (u >= NADE_REL) {
      const e = clamp((u - NADE_REL) / 0.42, 0, 1);
      I.G.set(sx + 0.14, sy - 0.14, 0.08).addScaledVector(I.D, 0.42);
      w = 1 - e * e;
      free = r * (1 - e);
    }
    I.G.lerp(I.Gl, 1 - w);
    m.position.copy(I.G);
    m.rotation.set(0, 0, 0);
    I.pole.set(-1, -0.45, -0.3);
    WPN_reach(P.armR, I.G, I.pole, 1);
    I.L.set(-sx, sy, 0.02).addScaledVector(I.D, 0.5);
    I.pole.set(0.8, -1, 0);
    WPN_reach(P.armL, I.L, I.pole, free * 0.9, 0.15);
    P.head.rotation.x = r > 0.01 ? clamp(-Math.asin(clamp(I.D.y, -1, 1)), -1, 1) * 0.4 * r : 0;
    return;
  }
  // lowered and raised: where the grip is and which way the barrel points
  if (d.waist) {
    // a heavy gun at the hip, slung across the body: the barrels follow the aim from down by the waist
    I.Dl.set(0.15, -0.45, 0.88).normalize();
    I.Gl.set(sx + 0.16, sy - 0.48, 0.18);
    I.G.set(sx + 0.15, sy - 0.4, 0.2);
  } else if (long) {
    WPN_lowReady(sx, sy);
    I.G.set(sx + 0.07, sy + 0.05, 0.04).addScaledVector(I.D, 0.33); // the butt in the shoulder pocket
  } else {
    I.Dl.set(0.05, -0.82, 0.57).normalize();
    I.Gl.set(sx + 0.03, sy - 0.5, 0.1);
    I.G.set(sx + 0.13, sy - 0.03, 0.02).addScaledVector(I.D, 0.47); // arms out, the gun under the eyes
  }
  I.D.lerp(I.Dl, 1 - r).normalize();
  I.G.lerp(I.Gl, 1 - r);
  // recoil: the gun jumps back and the muzzle up, then settles
  const k = WPN.kick;
  if (k > 0) {
    I.G.addScaledVector(I.D, -k * (long ? 0.035 : 0.05));
    I.D.y += k * (long ? 0.08 : 0.16);
    I.D.normalize();
  }
  // the gun: +z down the barrel, +y up
  I.Z.copy(I.D);
  I.X.set(0, 1, 0).cross(I.Z).normalize();
  I.Y.crossVectors(I.Z, I.X);
  I.m.makeBasis(I.X, I.Y, I.Z);
  m.quaternion.setFromRotationMatrix(I.m);
  m.position.copy(I.G);
  // the right hand on the grip; the left on the handguard (a long gun) or cupping the right (a pistol, raised)
  I.pole.set(long ? -1 + 0.4 * (1 - r) : -0.45, -1, -0.35);
  WPN_gripR(P.armR, 1);
  if (d.waist)
    I.L.copy(I.G)
      .addScaledVector(I.D, d.lh ? d.lh[0] : 0.14)
      .addScaledVector(I.Y, d.lh ? d.lh[1] : 0.2); // on the carry handle (or the front grip)
  else if (long)
    I.L.copy(I.G)
      .addScaledVector(I.D, 0.3)
      .addScaledVector(I.Y, WPN.cur === 'rifle' ? 0.068 : 0.046);
  else I.L.copy(I.G).addScaledVector(I.X, 0.04).addScaledVector(I.Y, -0.025).addScaledVector(I.D, -0.015);
  I.pole.set(0.7, -1, long ? 0 : -0.3);
  WPN_gripL(P.armL, long && !d.waist, long ? 1 : r);
  // the head and eyes line up behind the sights
  P.head.rotation.x = r > 0.01 ? clamp(-Math.asin(clamp(I.D.y, -1, 1)), -1, 1) * 0.5 * r : 0;
}

/* ---- the HUD: the weapon and its rounds top right, a crosshair while aiming ---- */
let WPN_hudKey = '';
function WPN_hud(force) {
  const el = $('UI_wpn');
  if (!el) return;
  const id = WPN.cur,
    owned = S.guns && S.guns.length;
  const key = !owned
    ? ''
    : id
      ? id + WPN.mag[id] + '/' + WPN_ammo(id) + (WPN.reloadT > 0) + (id === 'charge' ? CHG_live() : '')
      : 'fist';
  if (!force && key === WPN_hudKey) return;
  WPN_hudKey = key;
  el.hidden = !owned;
  if (!owned) return;
  const fb = document.querySelector('#touch .tb.fire span');
  if (fb)
    fb.textContent = !id
      ? 'PUNCH'
      : WPN_DEFS[id].knife
        ? 'STAB'
        : WPN_DEFS[id].melee
          ? 'SWING'
          : WPN_DEFS[id].thrown
            ? 'THROW'
            : 'FIRE';
  if (!id) el.innerHTML = `${UI_icon('fist')}<span class="nm">Hands</span>`;
  else if (WPN_DEFS[id].melee) el.innerHTML = `${UI_icon(id)}<span class="nm">${WPN_DEFS[id].short}</span>`;
  else if (WPN_DEFS[id].thrown) {
    const set = id === 'charge' ? CHG_live() : 0;
    el.innerHTML = `${UI_icon(id)}<span class="am"><b>×${WPN_ammo(id)}</b>${set ? `<small>${set} set</small>` : ''}</span>`;
  } else {
    const left = WPN_ammo(id) - WPN.mag[id];
    el.innerHTML = `${UI_icon(id)}<span class="am"><b>${WPN.reloadT > 0 ? '··' : WPN.mag[id]}</b><small>${Math.max(0, left)}</small></span>`;
  }
  el.classList.toggle('empty', !!id && WPN_ammo(id) <= 0);
}
function WPN_flashHit() {
  WPN.hitT = 0.18;
}
function WPN_crosshair(dt) {
  const el = $('UI_xh');
  if (!el) return;
  WPN.hitT = Math.max(0, WPN.hitT - dt);
  const t = WPN.target,
    show =
      (WPN.cur &&
        WPN.raise > 0.5 &&
        STATE === 'play' &&
        (!WPN_DEFS[WPN.cur].thrown || (t && WPN_valid(t)))) ||
      (DBY.ok && DBY.raise > 0.6);
  if (!show) {
    if (!el.hidden) el.hidden = true;
    return;
  }
  el.hidden = false;
  let x = innerWidth / 2,
    y = innerHeight / 2;
  if (t && WPN_valid(t)) {
    WPN_v.set(t.x, t.y + 1.22, t.z).project(camera);
    if (WPN_v.z < 1) {
      x = (WPN_v.x * 0.5 + 0.5) * innerWidth;
      y = (-WPN_v.y * 0.5 + 0.5) * innerHeight;
    }
  }
  el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  el.classList.toggle('lock', !!t);
  el.classList.toggle('hit', WPN.hitT > 0);
}

/* ---- every frame ---- */
function updateWeapons(dt) {
  WPN_spinTick(dt);
  WPN_smokeTick(dt);
  FLM_tick(dt);
  WPN_tracers(dt);
  WPN_crosshair(dt);
  CHG_input();
  NADE_update(dt);
  FIRE_update(dt);
  GAS_update(dt);
  COP_update(dt);
  VEST_update();
  FORT_update(dt);
  GANG_update(dt);
  TURF_update(dt);
  MUG_update(dt);
  GC_update(dt);
  TANK_update(dt);
  PICK_update(dt);
  FRZ_update(dt);
  WPN_scopeTick();
  WPN.cool -= dt;
  WPN.sinceShot += dt;
  WPN.kick = Math.max(0, WPN.kick - dt * 9);
  WPN.bloom = Math.max(0, WPN.bloom - dt * 0.06);
  if (WPN.rec > 0) {
    const back = Math.min(WPN.rec, WPN.rec * dt * 7 + dt * 0.01);
    CAM.pitch += back;
    WPN.rec -= back;
  }
  const dby = DBY_update(dt);
  // (a bat is swung like a fist, by the melee code; ready is for what shoots or is thrown)
  const ready = WPN_ready() && WPN.cur !== null && !WPN_DEFS[WPN.cur].melee;
  // the gun shows in your hand on foot (or out of the car window), stays out of sight in vehicles, water and shops
  const show =
    (WPN.cur && PL.state === 'foot' && (!PL.indoor || ROB.on) && !PL.swim && STATE === 'play') || dby;
  const m = WPN_hold(WPN.cur);
  // a grenade: out of the hand once thrown, the next one taken from the belt after
  const thrown = !!WPN.cur && !!WPN_DEFS[WPN.cur].thrown;
  if (WPN.throwT >= 0) {
    const was = WPN.throwT;
    WPN.throwT += dt;
    if (was < NADE_REL && WPN.throwT >= NADE_REL) NADE_release();
    if (WPN.throwT > 0.62 || !show) WPN.throwT = -1;
  }
  if (m) {
    if (m.parent !== PL.P.spine) PL.P.spine.add(m);
    m.visible =
      !!show &&
      (!thrown ||
        (WPN_ammo(WPN.cur) > 0 && !(WPN.throwT >= NADE_REL) && !(WPN.throwT < 0 && WPN.cool > 0.45)));
  }
  // a controller: the left trigger aims, the right fires; the bumpers switch weapons on foot
  let padAim = false,
    padFire = false;
  if (PAD.s && PL.state === 'foot' && !IN.blocked) {
    padAim = PAD.s.b[6] > 0.3;
    padFire = PAD.s.b[7] > 0.3;
    if (PAD.hit && PAD.hit[4]) WPN_wheelOpen('pad');
    else if (PAD.hit && PAD.hit[5]) WPN_cycle(1);
  }
  const touchFire = !!touchHeld.fire;
  // the scope button (touch) toggles: up with a tap, down with another; down by itself with a gun without one
  const scopeGun = ready && !!WPN.cur && !!WPN_DEFS[WPN.cur].scope,
    sb = !!touchHeld.scope;
  if (sb && !WPN.scopePrev) WPN.scopeTog = !WPN.scopeTog;
  WPN.scopePrev = sb;
  if (!scopeGun) WPN.scopeTog = false;
  $('touch').classList.toggle('scopegun', scopeGun);
  $('touch').classList.toggle('scopeup', WPN.scopeTog);
  const fire = (WPN.trig || padFire || touchFire) && !IN.blocked && !WPN_WHEEL.open,
    aim = (WPN.aimHeld || padAim || WPN.scopeTog) && !IN.blocked;
  // (held up at a shop counter: covering the cashier)
  const want = (ready && (aim || fire || WPN.sinceShot < 1.1)) || (ROB.on && PL.indoor) ? 1 : 0;
  WPN.raise = damp(WPN.raise, want, want ? (fire ? 22 : 12) : 6, dt);
  WPN.zoom = damp(WPN.zoom, !ready ? 0 : aim ? 1 : want ? 0.4 : 0, 7, dt);
  // bare hands: FIRE throws punches
  const fists = (!WPN.cur || !!WPN_DEFS[WPN.cur].melee) && WPN_ready();
  $('touch').classList.toggle('fists', fists);
  if (fists) MEL_update(dt, fire);
  else MEL.t = -1;
  if (!ready) {
    WPN.target = null;
    if (!DBY.ok) WPN.reloadT = 0; // (a drive-by reloads in the car)
    $('touch').classList.toggle('armed', false);
    NADE_arc(false);
    return;
  }
  $('touch').classList.toggle('armed', true);
  // auto-aim for thumbs and sticks; the mouse aims freely
  if (IN.mode !== 'kb' && (aim || fire) && !WPN_scoped()) {
    if ((WPN.tgtT -= dt) <= 0 || !WPN_valid(WPN.target)) {
      WPN.tgtT = 0.2;
      const keep =
        WPN_valid(WPN.target) &&
        segBlock(PL.x, PL.y + 1.45, PL.z, WPN.target.x, WPN.target.y + 1.25, WPN.target.z) >= 1;
      if (!keep) WPN.target = WPN_pickTarget();
    }
    // the view eases round onto the target
    const t = WPN.target;
    if (t) CAM.yaw += wrapA(Math.atan2(t.x - PL.x, t.z - PL.z) - CAM.yaw) * Math.min(1, dt * 4);
  } else WPN.target = null;
  // (a rotary gun turns its barrels while the trigger is held, between shots too, and fires once at speed)
  const spun = WPN_spinUp(dt, fire && WPN.raise > 0.45 && !(WPN.reloadT > 0));
  if (WPN.reloadT > 0) {
    WPN.reloadT -= dt;
    if (WPN.reloadT <= 0) {
      const id = WPN.cur;
      WPN.mag[id] = Math.min(WPN_DEFS[id].mag, WPN_ammo(id));
      WPN_hud(true);
    }
  } else if (fire && WPN.cool <= 0 && WPN.raise > 0.45 && spun) {
    // semi-automatic: one shot per pull with the mouse; held, a thumb or trigger fires at the gun's rate
    WPN_fire();
    if (WPN.trig && IN.mode === 'kb' && !WPN_DEFS[WPN.cur].auto)
      WPN.cool = Math.max(WPN.cool, WPN_DEFS[WPN.cur].rate * 1.4);
  }
  if (!WPN.helped && SET.help && WPN.cur) {
    // (told for the first weapon you take up: thrown and swung ones work differently from a gun)
    WPN.helped = true;
    const D = WPN_DEFS[WPN.cur],
      sw = MOBILE
        ? ' Tap the weapon (top right) to switch, hold it for all your weapons.'
        : ' Hold Q for the weapon wheel (or T to switch).';
    toast(
      (D.thrown
        ? MOBILE
          ? 'Hold THROW to aim: the ring shows where it will land. Let go to throw.'
          : 'Right mouse to aim: the ring shows where it will land. Left click to throw.'
        : D.melee
          ? MOBILE
            ? `Tap ${D.knife ? 'STAB' : 'SWING'} to hit whoever is in front of you.`
            : `Left click to ${D.knife ? 'stab' : 'swing'} at whoever is in front of you.`
          : MOBILE
            ? 'Hold FIRE to shoot: it aims at whoever is in front of you.'
            : 'Right mouse to aim, left click to shoot, R reloads.') + sw,
      6000,
    );
  }
  // aiming a grenade shows where it will go (not while one is on its way out of the hand)
  NADE_arc(thrown && aim && WPN.raise > 0.6 && WPN.throwT < 0 && WPN_ammo(WPN.cur) > 0);
  WPN_hud(false);
}
// the weapon on the HUD: a tap steps to the next, press and hold for the wheel
(() => {
  const el = $('UI_wpn');
  if (!el) return;
  let tm = null,
    held = false;
  el.addEventListener('pointerdown', () => {
    held = false;
    clearTimeout(tm);
    tm = setTimeout(() => {
      held = true;
      WPN_wheelOpen('tap');
    }, 380);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'])
    el.addEventListener(ev, () => clearTimeout(tm));
  el.addEventListener('click', () => {
    if (held) return;
    if (STATE === 'play' && !IN.blocked && PL.state === 'foot') WPN_cycle(1);
  });
})();

/* ---------------- pickups: weapons, armour and first-aid kits lying about ----------------
   As open-world games scatter them: a few round the city (a pistol and a box of grenades down in the port, an
   SMG downtown, a first-aid kit in the park and another on the beach, armour in midtown) and the good stuff
   inside Fort Palmora (a rocket launcher and armour at the back of the hangar, behind the tank). Each turns
   slowly over a soft glow on the ground; walk over it to take it, and it is back a few minutes later. Only
   those near you are built (two draws each) */
const PICK = { list: null };
const PICK_RING = new THREE.RingGeometry(0.36, 0.66, 28).rotateX(-Math.PI / 2);
const PICK_GLOW = {};
const PICK_COL = { gun: 0xff9a2e, health: 0x3fe07a, armour: 0x4aa8ff, cash: 0x7be36a, bribe: 0xffd23f };
function PICK_glow(c) {
  return (
    PICK_GLOW[c] ||
    (PICK_GLOW[c] = new THREE.MeshBasicMaterial({
      color: c,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }))
  );
}
// a first-aid kit: a white case with a red cross on both faces, a grey handle and catches
let PICK_KIT = null;
const PICK_KIT_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
function PICK_kit() {
  if (PICK_KIT) return PICK_KIT;
  const parts = [],
    M = (w, h, d, x, y, z) =>
      new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion(), new V3(w, h, d)),
    B = (w, h, d, x, y, z, c) => parts.push({ g: WPN_BOX, m: M(w, h, d, x, y, z), c: col3(c) });
  B(0.42, 0.3, 0.14, 0, 0, 0, 0xf2f2ee);
  for (const sz of [-1, 1]) {
    B(0.2, 0.06, 0.01, 0, 0, sz * 0.073, 0xd42a2a);
    B(0.06, 0.2, 0.01, 0, 0, sz * 0.073, 0xd42a2a);
  }
  B(0.16, 0.03, 0.04, 0, 0.175, 0, 0x55585c);
  for (const sx of [-1, 1]) B(0.03, 0.05, 0.02, sx * 0.1, 0.16, 0, 0x55585c);
  return (PICK_KIT = mergeParts(parts, true));
}
// a police bribe: a gold six-pointed star badge, ball tips on its points, a blue enamel seal in the middle and a
// raised rim round the seal, as a sheriff's star is made
let PICK_BADGE = null;
const PICK_BADGE_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.3,
  metalness: 0.75,
});
function PICK_badge() {
  if (PICK_BADGE) return PICK_BADGE;
  const sh = new THREE.Shape(),
    R = 0.2,
    r = 0.105;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + Math.PI / 2,
      q = k % 2 ? r : R;
    k ? sh.lineTo(Math.cos(a) * q, Math.sin(a) * q) : sh.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  const star = new THREE.ExtrudeGeometry(sh, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  }).translate(0, 0, -0.011);
  const gold = col3(0xd9a92a),
    parts = [{ g: star, m: new THREE.Matrix4(), c: gold }];
  const S = (g, x, y, z, s, c) =>
    parts.push({ g, m: new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion(), s), c: col3(c) });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 2;
    S(
      WPN_SPH,
      Math.cos(a) * (R + 0.012),
      Math.sin(a) * (R + 0.012),
      0,
      new V3(0.034, 0.034, 0.034),
      0xe2b53a,
    );
  }
  // the seal, front and back, inside its rim
  S(WPN_CYL, 0, 0, 0, new V3(0.13, 0.13, 0.04), 0xe8bf45);
  S(WPN_CYL, 0, 0, 0, new V3(0.105, 0.105, 0.046), 0x1f3a8a);
  S(WPN_CYL, 0, 0, 0, new V3(0.04, 0.04, 0.05), 0xe8bf45);
  PICK_BADGE = mergeParts(parts, true);
  star.dispose();
  return PICK_BADGE;
}
// a roll of notes: green bills folded over, a rubber band round the middle
let PICK_CASH = null;
function PICK_cash() {
  if (PICK_CASH) return PICK_CASH;
  const parts = [],
    M = (w, h, d, x, y, z, ry) =>
      new THREE.Matrix4().compose(
        new V3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)),
        new V3(w, h, d),
      ),
    B = (w, h, d, x, y, z, c, ry) => parts.push({ g: WPN_BOX, m: M(w, h, d, x, y, z, ry), c: col3(c) });
  B(0.16, 0.05, 0.07, 0, 0, 0, 0x6f9a62);
  B(0.156, 0.012, 0.066, 0.004, 0.03, 0.003, 0x88b47a, 0.06);
  B(0.15, 0.012, 0.064, -0.004, 0.042, -0.002, 0x7fa972, -0.05);
  B(0.02, 0.058, 0.074, 0, 0.004, 0, 0xc2573c);
  return (PICK_CASH = mergeParts(parts, true));
}
function PICK_init() {
  const L = [];
  const add = (kind, id, n, x, z) => L.push({ kind, id, n, x, z, y: 0, mesh: null, ring: null, away: 0 });
  add('gun', 'launcher', 2, -766, -986);
  add('armour', null, 100, -724, -986);
  // in the city: on a sidewalk loop of a block of each kind of district, the block picked by a fixed hash
  const want = [
    ['gun', 'pistol', 24, 'industrial'],
    ['gun', 'grenade', 2, 'industrial'],
    ['gun', 'smg', 60, 'downtown'],
    ['health', null, 50, 'park'],
    ['health', null, 50, 'beach'],
    ['armour', null, 50, 'midtown'],
    ['gun', 'molotov', 2, 'industrial'], // (last, so the ones before keep their blocks)
    // police bribes, round the city: each takes a star off when you are wanted (after the rest, for the same reason)
    ['bribe', null, 1, 'downtown'],
    ['bribe', null, 1, 'downtown'],
    ['bribe', null, 1, 'midtown'],
    ['bribe', null, 1, 'midtown'],
    ['bribe', null, 1, 'suburb'],
    ['bribe', null, 1, 'industrial'],
    ['bribe', null, 1, 'park'],
    ['bribe', null, 1, 'beach'],
  ];
  const used = [];
  for (const [kind, id, n, zn] of want) {
    let placed = false;
    const blocks = PED_BLOCKS.filter((b) => zone(b.i, b.j) === zn && !used.includes(b)).sort(
      (a, b) => W_hash(a.i * 3.1, a.j * 1.7) - W_hash(b.i * 3.1, b.j * 1.7),
    );
    for (const b of blocks) {
      // the middle of one of the loop's sides, nudged off anything solid
      const side = Math.floor(W_hash(b.i, b.j) * 4),
        x = side === 0 ? b.x0 : side === 1 ? b.x1 : (b.x0 + b.x1) / 2,
        z = side === 2 ? b.z0 : side === 3 ? b.z1 : (b.z0 + b.z1) / 2,
        q = { x, z };
      collideCircle(q, 0.7, 0, 1.8);
      if (onRoad(q.x, q.z) || isWater(q.x, q.z) || collideCircle({ x: q.x, z: q.z }, 0.6, 0, 1.8)) continue;
      used.push(b);
      add(kind, id, n, q.x, q.z);
      placed = true;
      break;
    }
    // a district with no pavement loops (the park: lawns and paths): somewhere clear inside one of its own blocks
    // (the park's first-aid kit was never put down at all)
    if (!placed)
      for (let i = 0; i < NX - 1 && !placed; i++)
        for (let j = 0; j < NZ - 1 && !placed; j++) {
          if (zone(i, j) !== zn) continue;
          const r = blockRect(i, j);
          for (const [fx, fz] of [
            [0.5, 0.5],
            [0.3, 0.5],
            [0.7, 0.5],
            [0.5, 0.3],
            [0.5, 0.7],
          ]) {
            const x = r.x0 + (r.x1 - r.x0) * fx,
              z = r.z0 + (r.z1 - r.z0) * fz;
            if (onRoad(x, z) || isWater(x, z) || collideCircle({ x, z }, 0.8, 0, 1.8)) continue;
            if (L.some((k) => Math.hypot(k.x - x, k.z - z) < 25)) continue;
            add(kind, id, n, x, z);
            placed = true;
            break;
          }
        }
  }
  for (const k of L) k.y = groundAt(k.x, k.z);
  return L;
}
function PICK_build(k) {
  let mesh;
  if (k.kind === 'gun') {
    mesh = WPN_model(k.id);
    mesh.scale.setScalar(k.id === 'grenade' ? 3 : k.id === 'molotov' ? 2.2 : k.id === 'launcher' ? 1.1 : 1.6);
  } else if (k.kind === 'health') {
    mesh = new THREE.Mesh(PICK_kit(), PICK_KIT_MAT);
    mesh.scale.setScalar(1.35);
  } else if (k.kind === 'cash') {
    mesh = new THREE.Mesh(PICK_cash(), PICK_KIT_MAT);
    mesh.scale.setScalar(1.6);
  } else if (k.kind === 'bribe') {
    mesh = new THREE.Mesh(PICK_badge(), PICK_BADGE_MAT);
    mesh.scale.setScalar(1.5);
  } else {
    mesh = new THREE.Mesh(VEST_geo('m', 0x3d4a5c), VEST.mat);
    mesh.scale.setScalar(0.9);
  }
  mesh.castShadow = false;
  k.mesh = mesh;
  k.ring = new THREE.Mesh(PICK_RING, PICK_glow(PICK_COL[k.kind]));
  k.ring.position.set(k.x, k.y + 0.04, k.z);
  k.ring.renderOrder = 3;
  scene.add(mesh, k.ring);
}
function PICK_drop(k) {
  if (!k.mesh) return;
  scene.remove(k.mesh, k.ring);
  if (k.kind === 'gun') k.mesh.geometry.dispose(); // the guns' own (the kit and vest geometries are shared)
  k.mesh = k.ring = null;
}
// walked over: what it gives, or why it is left where it is
function PICK_take(k) {
  if (k.kind === 'bribe') {
    // no use without a star on you: it stays where it is
    if (WANTED.level <= 0) return false;
    const L = WANTED.level - 1;
    if (L <= 0) {
      clearWanted();
      onWanted(0);
    } else {
      WANTED.level = L;
      WANTED.lose = 0;
    }
    toast(L > 0 ? 'Police bribe: one star off.' : 'Police bribe: the heat is off.', 2200);
    sfx('cash');
    return true;
  }
  if (k.kind === 'cash') {
    earn(k.n, 'Picked up cash');
    toast(`Picked up ${money(k.n)}`, 1800);
    sfx('cash');
    return true;
  }
  if (k.kind === 'health') {
    if (S.health >= 100) return false;
    S.health = Math.min(100, S.health + k.n);
    toast('First-aid kit: health restored.', 1800);
  } else if (k.kind === 'armour') {
    if ((S.armour || 0) >= 100) return false;
    S.armour = Math.min(100, (S.armour || 0) + k.n);
    toast(k.n >= 100 ? 'Body armour: a full plate carrier.' : 'Body armour.', 1800);
  } else {
    const d = WPN_DEFS[k.id],
      had = S.guns.includes(k.id);
    if (had && WPN_ammo(k.id) >= d.max) return false;
    WPN_give(k.id, k.n);
    if (!had && PL.state === 'foot' && !WPN.cur) WPN_select(k.id, true);
    toast(
      had
        ? `+${k.n} ${d.ammoName || d.name + ' rounds'}`
        : `Picked up: ${d.name}${d.thrown ? ` ×${k.n}` : ''}`,
      2200,
    );
  }
  sfx('check');
  return true;
}
// what the police and soldiers you put down drop: the gun they carried, by the body, for a while (six at most:
// a new one takes the place of the oldest)
const PICK_DROP_LIFE = 45;
function PICK_drops(dt) {
  if ((PICK.scanT = (PICK.scanT || 0) - dt) > 0) return;
  PICK.scanT = 0.25;
  for (const p of PEDS) {
    if (!p.dead || p.dropped || !(p.cop || p.soldier || p.gang)) continue;
    // once the body has come to rest (a blast throws it)
    p.dropT = (p.dropT || 0) + 0.25;
    if (p.dropT < 1.2) continue;
    p.dropped = true;
    if (p.gone || p.indoor) continue;
    const temp = PICK.list.filter((k) => k.temp);
    if (temp.length >= 6) temp[0].life = 0;
    if (p.gang) {
      // a roll of notes out of the pocket; the pistol only now and then
      const a = Math.random() * 6.283,
        c = {
          kind: 'cash',
          n: randi(3, 12) * 5,
          x: p.x + Math.cos(a) * 0.6,
          z: p.z + Math.sin(a) * 0.6,
          y: 0,
          mesh: null,
          ring: null,
          away: 0,
          temp: true,
          life: PICK_DROP_LIFE,
        };
      c.y = groundAt(c.x, c.z, (p.y || 0) + 1);
      PICK.list.push(c);
      if (Math.random() > 0.35) continue;
    }
    const a = Math.random() * 6.283,
      k = {
        kind: 'gun',
        id: p.soldier ? 'rifle' : 'pistol',
        n: p.soldier ? 30 : 12,
        x: p.x + Math.cos(a) * 0.7,
        z: p.z + Math.sin(a) * 0.7,
        y: 0,
        mesh: null,
        ring: null,
        away: 0,
        temp: true,
        life: PICK_DROP_LIFE,
      };
    k.y = groundAt(k.x, k.z, (p.y || 0) + 1);
    PICK.list.push(k);
  }
}
function PICK_update(dt) {
  if (STATE !== 'play') return;
  if (!PICK.list) PICK.list = PICK_init();
  PICK_drops(dt);
  const me = playerXYZ(),
    foot = PL.state === 'foot' && !PL.indoor,
    t = performance.now() / 1000;
  let gone = false;
  for (const k of PICK.list) {
    if (k.away > 0) k.away -= dt; // taken: back in a few minutes
    if (k.temp && (k.life -= dt) <= 0) {
      PICK_drop(k);
      gone = k.dead = true;
      continue;
    }
    const dd = d2(k.x, k.z, me.x, me.z),
      show = k.away <= 0 && dd < 110 * 110 && !PL.indoor;
    if (show && !k.mesh) PICK_build(k);
    else if (!show && k.mesh) PICK_drop(k);
    if (!k.mesh) continue;
    k.mesh.position.set(k.x, k.y + 0.85 + Math.sin(t * 2 + k.x) * 0.08, k.z);
    k.mesh.rotation.set(0, t * 1.6, 0);
    k.ring.material.opacity = 0.6 + Math.sin(t * 3) * 0.15;
    // a dropped gun about to go blinks
    if (k.temp) k.mesh.visible = k.ring.visible = k.life > 6 || Math.floor(t * 5) % 2 === 0;
    if (foot && dd < 1.3 * 1.3 && Math.abs(me.y - k.y) < 1.5 && PICK_take(k)) {
      k.away = 240;
      PICK_drop(k);
      if (k.temp) gone = k.dead = true;
    }
  }
  if (gone) PICK.list = PICK.list.filter((k) => !k.dead);
}

/* ---------------- frenzies ----------------
   A red token turning over its own glow, at a few spots round the city. Walk into it and a frenzy starts: a
   weapon is lent to you, loaded, and the clock runs; wreck (or take down) the count before it runs out. Each pays
   once, the first time it is beaten (then it is gone); a failed one is back a minute later. The lent gun goes
   back when it ends (one you own already keeps what it had), and it is never in the save */
const FRZ_DEFS = [
  { id: 'scrap', zone: 'industrial', gun: 'launcher', rounds: 14, what: 'car', need: 6, time: 75, pay: 3500 },
  { id: 'vipers', zone: 'gang', gun: 'smg', rounds: 300, what: 'Viper', need: 8, time: 90, pay: 4000 },
  { id: 'torch', zone: 'beach', gun: 'flamer', rounds: 500, what: 'car', need: 4, time: 80, pay: 3500 },
  { id: 'spin', zone: 'downtown', gun: 'minigun', rounds: 800, what: 'car', need: 8, time: 60, pay: 5000 },
];
const FRZ = { list: null, on: null, n: 0, tl: 0, loan: null, objKey: '' };
function FRZ_spot(zn, avoid) {
  const clear = (x, z) =>
    !onRoad(x, z) &&
    !isWater(x, z) &&
    !collideCircle({ x, z }, 0.8, 0, 1.8) &&
    !avoid.some((q) => Math.hypot(q.x - x, q.z - z) < 40);
  // the Vipers' one: thirty metres or so off one of their corners
  if (zn === 'gang') {
    const spots = GANG.spots
      .filter((s) => !s.car)
      .sort((a, b) => W_hash(a.x * 0.13, a.z * 0.29) - W_hash(b.x * 0.13, b.z * 0.29));
    for (const s of spots)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2,
          x = s.x + Math.sin(a) * 30,
          z = s.z + Math.cos(a) * 30;
        if (clear(x, z)) return { x, z };
      }
    return null;
  }
  // the rest: on a pavement loop of a block of the district (the far end of the order the pickups use)
  const blocks = PED_BLOCKS.filter((b) => zone(b.i, b.j) === zn).sort(
    (a, b) => W_hash(b.i * 3.1, b.j * 1.7) - W_hash(a.i * 3.1, a.j * 1.7),
  );
  for (const b of blocks)
    for (let side = 0; side < 4; side++) {
      const x = side === 0 ? b.x0 : side === 1 ? b.x1 : (b.x0 + b.x1) / 2,
        z = side === 2 ? b.z0 : side === 3 ? b.z1 : (b.z0 + b.z1) / 2;
      if (clear(x, z)) return { x, z };
    }
  return null;
}
function FRZ_init() {
  const L = [],
    avoid = (PICK.list || []).slice();
  for (const d of FRZ_DEFS) {
    const p = FRZ_spot(d.zone, avoid);
    if (!p) continue;
    const k = { ...d, x: p.x, z: p.z, y: groundAt(p.x, p.z), away: 0, mesh: null, ring: null };
    L.push(k);
    avoid.push(k);
  }
  return L;
}
// the token: a red octagon on a black rim, a white burst on both faces with a red heart to it
let FRZ_GEO = null;
const FRZ_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15 });
function FRZ_geo() {
  if (FRZ_GEO) return FRZ_GEO;
  const oct = new THREE.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8);
  const sh = new THREE.Shape();
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2 + Math.PI / 2,
      q = k % 2 ? 0.1 : k % 4 ? 0.19 : 0.235;
    k ? sh.lineTo(Math.cos(a) * q, Math.sin(a) * q) : sh.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  const burst = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }).translate(0, 0, -0.05);
  const parts = [];
  const P = (g, s, c) =>
    parts.push({ g, m: new THREE.Matrix4().compose(new V3(), new THREE.Quaternion(), s), c: col3(c) });
  P(oct, new V3(0.4, 0.4, 0.05), 0x111214);
  P(oct, new V3(0.36, 0.36, 0.075), 0xc8191b);
  P(burst, new V3(1, 1, 1), 0xf6f2e8);
  P(WPN_CYL, new V3(0.07, 0.07, 0.11), 0xc8191b);
  FRZ_GEO = mergeParts(parts, true);
  oct.dispose();
  burst.dispose();
  return FRZ_GEO;
}
function FRZ_can() {
  return (
    PL.state === 'foot' &&
    !PL.swim &&
    !PL.indoor &&
    !MS.cur &&
    !TURF.war &&
    !TAXI.on &&
    !PARA.on &&
    !FDJ.on &&
    !VIG.on
  );
}
function FRZ_update(dt) {
  if (FRZ.on && (STATE === 'dead' || PL.state === 'dead')) FRZ_end(false, 'You went down.');
  if (STATE !== 'play') return;
  if (!FRZ.list) {
    if (!GANG.spots || !PICK.list) return;
    FRZ.list = FRZ_init();
  }
  const me = playerXYZ(),
    t = performance.now() / 1000;
  for (const k of FRZ.list) {
    if (k.away > 0) k.away -= dt;
    const dd = d2(k.x, k.z, me.x, me.z),
      show = !FRZ.on && k.away <= 0 && !S.frz.includes(k.id) && dd < 110 * 110 && !PL.indoor;
    if (show && !k.mesh) {
      k.mesh = new THREE.Mesh(FRZ_geo(), FRZ_MAT);
      k.ring = new THREE.Mesh(PICK_RING, PICK_glow(0xff2a2a));
      k.ring.scale.setScalar(1.5);
      k.ring.position.set(k.x, k.y + 0.04, k.z);
      k.ring.renderOrder = 3;
      scene.add(k.mesh, k.ring);
    } else if (!show && k.mesh) {
      scene.remove(k.mesh, k.ring);
      k.mesh = k.ring = null;
    }
    if (!k.mesh) continue;
    k.mesh.position.set(k.x, k.y + 1.15 + Math.sin(t * 2 + k.z) * 0.1, k.z);
    k.mesh.rotation.set(0, t * 1.4, 0);
    k.ring.material.opacity = 0.6 + Math.sin(t * 3) * 0.15;
    if (dd < 1.5 * 1.5 && Math.abs(me.y - k.y) < 1.5) {
      if (FRZ_can()) FRZ_start(k);
      else if (!k.told) {
        k.told = true;
        toast('Finish what you are on first: a frenzy is a job of its own.', 2200);
      }
    } else if (dd > 9) k.told = false;
  }
  if (FRZ.on) FRZ_tick(dt, me);
}
function FRZ_start(k) {
  const id = k.gun,
    d = WPN_DEFS[id];
  FRZ.on = k;
  FRZ.n = 0;
  FRZ.tl = k.time;
  FRZ.objKey = '';
  FRZ.loan = { id, had: S.guns.includes(id), ammo: WPN_ammo(id), mag: WPN.mag[id] || 0, cur: WPN.cur };
  if (!S.guns.includes(id)) S.guns.push(id);
  S.ammo[id] = Math.min(d.max, Math.max(WPN_ammo(id), k.rounds));
  WPN.mag[id] = Math.min(d.mag, S.ammo[id]);
  WPN_select(id, true);
  // whatever was wrecked or down before it began does not count
  for (const v of VEHICLES) if (v.dead) v.frzSeen = true;
  for (const p of GANG.list) if (p.dead) p.frzSeen = true;
  const many = k.what === 'car' ? 'cars' : k.what + 's';
  bigMessage(
    'FRENZY',
    `${k.what === 'car' ? 'Wreck' : 'Take down'} ${k.need} ${many} in ${k.time} seconds`,
    2800,
  );
  sfx('start');
}
function FRZ_tick(dt, me) {
  const k = FRZ.on;
  if (MS.cur || PL.indoor) return FRZ_end(false, 'Called off.');
  if (d2(me.x, me.z, k.x, k.z) > 320 * 320) return FRZ_end(false, 'You went too far.');
  if (k.what === 'car') {
    for (const v of VEHICLES)
      if (v.dead && !v.frzSeen) {
        v.frzSeen = true;
        if (!v.fdj && d2(v.pos.x, v.pos.z, me.x, me.z) < 160 * 160) FRZ.n++;
      }
  } else
    for (const p of GANG.list)
      if (p.dead && !p.frzSeen) {
        p.frzSeen = true;
        if (!(p.spot && p.spot.mine) && d2(p.x, p.z, me.x, me.z) < 160 * 160) FRZ.n++;
      }
  if (FRZ.n >= k.need) return FRZ_end(true);
  FRZ.tl -= dt;
  MS_timer(Math.max(0, FRZ.tl));
  const left = k.need - FRZ.n,
    key = `Frenzy: ${k.what === 'car' ? 'wreck' : 'take down'} ${left} more ${left > 1 ? (k.what === 'car' ? 'cars' : k.what + 's') : k.what}`;
  if (key !== FRZ.objKey) {
    FRZ.objKey = key;
    MS_obj(key);
  }
  if (FRZ.tl <= 0) FRZ_end(false, 'Out of time.');
}
function FRZ_end(won, why) {
  const k = FRZ.on;
  if (!k) return;
  FRZ.on = null;
  FRZ_return();
  MS_timer(null);
  if (!MS.cur) MS_obj('');
  if (won) {
    earn(k.pay, 'Frenzy');
    if (!S.frz.includes(k.id)) S.frz.push(k.id);
    S.stats.jobs++;
    bigMessage('FRENZY PASSED', money(k.pay), 2800);
    sfx('pass');
    writeSave();
  } else {
    k.away = 60;
    bigMessage('FRENZY FAILED', why || '', 2400);
    sfx('fail');
  }
}
// the lent gun goes back: taken away if it was not yours, or left with what it had
function FRZ_return() {
  const L = FRZ.loan;
  FRZ.loan = null;
  if (!L) return;
  const id = L.id;
  if (!L.had) {
    S.guns = S.guns.filter((g) => g !== id);
    delete S.ammo[id];
    WPN.mag[id] = 0;
  } else {
    S.ammo[id] = L.ammo;
    WPN.mag[id] = Math.min(L.mag, L.ammo);
  }
  const back = L.cur && S.guns.includes(L.cur) ? L.cur : null;
  if (WPN.cur === id || WPN.cur !== back) WPN_select(back, true);
  WPN_hud(true);
}
// what goes in the save while a gun is on loan: as it was before
function FRZ_saveView() {
  const L = FRZ.loan,
    took = STY.took && S.duo;
  if (!L && !took) return S;
  const c = { ...S, ammo: { ...S.ammo } };
  // (nor is your partner left in Fang's yard for good: story.js)
  if (took) c.duo = { ...S.duo, follow: true };
  if (!L) return c;
  if (L.had) c.ammo[L.id] = L.ammo;
  else {
    c.guns = S.guns.filter((g) => g !== L.id);
    delete c.ammo[L.id];
  }
  return c;
}

/* ---- the sniper's scope: aimed, the view is through it (player.js: from the eye, a narrow field of view, a slow
   breathing sway; the mouse and thumbs turn it slower), with the reticle and the dark round the lens drawn over
   the screen. The regular crosshair is hidden under it ---- */
function WPN_scoped() {
  return (
    STATE === 'play' &&
    PL.state === 'foot' &&
    !PL.veh &&
    !!WPN.cur &&
    !!WPN_DEFS[WPN.cur].scope &&
    WPN.zoom > 0.82 &&
    WPN.reloadT <= 0 &&
    WPN_ready()
  );
}
const WPN_SCOPE = (() => {
  const el = document.createElement('div');
  el.id = 'UI_scope';
  el.hidden = true;
  // a duplex reticle: heavy posts in from the rim, fine wires across the middle with mil dots along them
  let dots = '';
  for (let k = -4; k <= 4; k++)
    if (k) dots += `<circle cx="${k * 8}" cy="0" r="0.9"/><circle cx="0" cy="${k * 8}" r="0.9"/>`;
  el.innerHTML = `<svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g stroke="#000" fill="none"><path stroke-width="0.35" d="M-100 0H100M0-100V100"/>
    <path stroke-width="2.4" d="M-100 0H-38M38 0H100M0 38V100M0-100V-38"/>
    <circle r="99" stroke-width="2" stroke="#0b0b0b"/></g><g fill="#000">${dots}</g></svg>`;
  $('hud').prepend(el); // under all the rest of the HUD (the money, the stars and the map stay readable)
  return el;
})();
let WPN_scopeOn = false;
function WPN_scopeTick() {
  const on = WPN_scoped();
  if (on === WPN_scopeOn) return;
  WPN_scopeOn = on;
  WPN_SCOPE.hidden = !on;
  document.body.classList.toggle('scoped', on);
  if (WPN.mesh) WPN.mesh.visible = !on;
  if (on) sfx('draw');
}

/* ---------------- drive-by: a pistol or an SMG out of the car window ----------------
   At the wheel of a car or on a bike, with a pistol or an SMG (and rounds for it), hold left click (SHOOT on a
   phone) and you lean out with it: out of the window on the side you are looking, the other hand on the wheel,
   firing where the crosshair is (on a phone, at whoever is that way). Never straight back over your shoulder,
   and one-handed from a moving car the shots go wider. The camera holds where you look while the gun is out */
const DBY = { raise: 0, hold: 0, ok: false, told: false };
const DBY_GUNS = ['smg', 'pistol'],
  DBY_P = new V3(),
  DBY_D = new V3();
// where the shooter's chest is, in the world
function DBY_seat(v, out) {
  v.vis.updateWorldMatrix(true, false);
  return out.set(v.seat.x, v.seat.y + 0.95, v.seat.z).applyMatrix4(v.vis.matrixWorld);
}
// the view is not pointed back past the shoulders
function DBY_aimOk(v) {
  camera.getWorldDirection(DBY_D);
  return Math.abs(wrapA(Math.atan2(DBY_D.x, DBY_D.z) - v.h)) < 2.05;
}
// on a phone or a pad: whoever is nearest the middle of the view that way, within reach and in sight
function DBY_pick(P) {
  let best = null,
    bs = 1e9;
  for (const p of PEDS) {
    if (p.gone || p.dead || p.mate || p.state === 'knocked') continue;
    const dx = p.x - P.x,
      dz = p.z - P.z,
      dd = Math.hypot(dx, dz);
    if (dd < 2 || dd > 40 || Math.abs(p.y - (P.y - 1.4)) > 6) continue;
    const da = Math.abs(wrapA(Math.atan2(dx, dz) - CAM.yaw));
    if (da > 0.6) continue;
    const s = da * 40 + dd + (p.cop && WANTED.level ? -6 : 0);
    if (s >= bs || segBlock(P.x, P.y, P.z, p.x, p.y + 1.25, p.z) < 1) continue;
    best = p;
    bs = s;
  }
  return best;
}
function DBY_update(dt) {
  const v = PL.veh;
  const can =
    STATE === 'play' &&
    !!v &&
    (v.kind === 'car' || v.kind === 'bike') &&
    !v.def.tank &&
    !v.def.fireTruck &&
    !v.dead &&
    PL.seatT >= 1 &&
    !PL.indoor;
  let gun = null;
  if (can)
    gun =
      WPN.cur && DBY_GUNS.includes(WPN.cur) && WPN_ammo(WPN.cur) > 0
        ? WPN.cur
        : DBY_GUNS.find((id) => S.guns.includes(id) && WPN_ammo(id) > 0) || null;
  DBY.ok = !!gun;
  $('touch').classList.toggle('dbygun', DBY.ok);
  if (!DBY.ok) {
    DBY.hold = DBY.raise = 0;
    return false;
  }
  if (!DBY.told && SET.help) {
    DBY.told = true;
    toast(
      MOBILE
        ? 'Drive-by: hold SHOOT to lean out of the window and fire. Drag to look round.'
        : 'Drive-by: hold left click to lean out of the window and fire; look round with the mouse.',
      5000,
    );
  }
  const fire = (WPN.trig || !!touchHeld.dby) && !IN.blocked,
    aimOk = DBY_aimOk(v);
  if (fire && WPN.cur !== gun) WPN_select(gun, true);
  DBY.hold = fire && aimOk ? 1.4 : Math.max(0, DBY.hold - dt * (aimOk ? 1 : 4));
  DBY.raise = damp(DBY.raise, DBY.hold > 0 ? 1 : 0, DBY.hold > 0 ? 9 : 5, dt);
  if (WPN.cur !== gun) return DBY.raise > 0.3;
  const d = WPN_DEFS[gun];
  if (WPN.reloadT > 0) {
    WPN.reloadT -= dt;
    if (WPN.reloadT <= 0) {
      WPN.mag[gun] = Math.min(d.mag, WPN_ammo(gun));
      WPN_hud(true);
    }
  } else if (fire && aimOk && WPN.cool <= 0 && DBY.raise > 0.75) {
    // the shot is worked out from where you sit (the rest of the game keeps where you got in)
    const ox = PL.x,
      oy = PL.y,
      oz = PL.z;
    DBY_seat(v, DBY_P);
    PL.x = DBY_P.x;
    PL.y = DBY_P.y - 1.4;
    PL.z = DBY_P.z;
    WPN.target = IN.mode !== 'kb' ? DBY_pick(DBY_P) : null;
    WPN_fire();
    PL.x = ox;
    PL.y = oy;
    PL.z = oz;
    if (WPN.trig && IN.mode === 'kb' && !d.auto) WPN.cool = Math.max(WPN.cool, d.rate * 1.4);
  }
  WPN_hud(false);
  return DBY.raise > 0.3;
}
// the pose (player.js, after the driving one): the gun hand out along the aim, the other left on the wheel
function DBY_pose(P) {
  const m = WPN.mesh;
  if (!m || !DBY.ok || DBY.raise < 0.02 || !DBY_GUNS.includes(WPN.cur)) return;
  const I = WPN_IK,
    sp = P.spine,
    r = DBY.raise;
  if (m.parent !== sp) sp.add(m);
  P.root.updateMatrixWorld(true);
  sp.getWorldQuaternion(I.q2).invert();
  camera.getWorldDirection(I.D);
  I.D.applyQuaternion(I.q2);
  // out of the window on the side it is aimed (+x is the body's left: the right shoulder is on -x)
  const left = I.D.x > 0.2,
    arm = left ? P.armL : P.armR,
    sx = arm.g.position.x,
    sy = arm.g.position.y;
  I.Dl.set(0, -0.5, 0.86).normalize();
  I.Gl.set(sx * 0.8, sy - 0.42, 0.22);
  I.G.set(sx * 1.1, sy + 0.02, 0.06).addScaledVector(I.D, 0.5);
  I.D.lerp(I.Dl, 1 - r).normalize();
  I.G.lerp(I.Gl, 1 - r);
  const k = WPN.kick;
  if (k > 0) {
    I.G.addScaledVector(I.D, -k * 0.05);
    I.D.y += k * 0.16;
    I.D.normalize();
  }
  I.Z.copy(I.D);
  I.X.set(0, 1, 0).cross(I.Z).normalize();
  I.Y.crossVectors(I.Z, I.X);
  I.m.makeBasis(I.X, I.Y, I.Z);
  m.quaternion.setFromRotationMatrix(I.m);
  m.position.copy(I.G);
  I.pole.set(left ? 0.45 : -0.45, -1, -0.35);
  WPN_gripR(arm, r);
}
