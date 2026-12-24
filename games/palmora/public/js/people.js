/* Palmora people: one character builder for the player and every pedestrian, the clothing and hair
   catalogue (used by the shops), limb animation, and pedestrian behaviour on the sidewalks. */
'use strict';

const SKINS = [0xf7dcc8, 0xedc3a3, 0xd9a47d, 0xb97c55, 0x8f5b3c, 0x5f3b27];
const HAIR_COLS = [
  0x15100e, 0x3b2416, 0x6b4425, 0xa8743c, 0xd9b66f, 0xe9e2d3, 0x9a2b1f, 0xd94f8a, 0x3a6ff7, 0x35c18d,
  0x8e5cf2, 0xff8a3d,
];
const CLOTH_COLS = [
  0xffffff, 0x1d1f22, 0x8a8f96, 0xd62f3f, 0xf28b1d, 0xffd23f, 0x2fa84f, 0x22a6b3, 0x2d6cdf, 0x1d2f6f,
  0x7d4cc8, 0xe65aa0, 0xf3d2b3, 0x7a5236, 0x556b2f, 0xff7f6e,
];
const CAT = {
  hair: [
    { id: 'short', name: 'Short crop', price: 30 },
    { id: 'buzz', name: 'Buzz cut', price: 20 },
    { id: 'quiff', name: 'Quiff', price: 45 },
    { id: 'spiky', name: 'Spiky', price: 45 },
    { id: 'mohawk', name: 'Mohawk', price: 60 },
    { id: 'afro', name: 'Afro', price: 60 },
    { id: 'curly', name: 'Curls', price: 55 },
    { id: 'bob', name: 'Bob', price: 50 },
    { id: 'long', name: 'Long and straight', price: 60 },
    { id: 'ponytail', name: 'Ponytail', price: 50 },
    { id: 'bun', name: 'Top bun', price: 45 },
    { id: 'braids', name: 'Braids', price: 80 },
    { id: 'bald', name: 'Clean shave', price: 15 },
  ],
  beard: [
    { id: 'none', name: 'No beard', price: 10 },
    { id: 'stubble', name: 'Stubble', price: 15 },
    { id: 'goatee', name: 'Goatee', price: 25 },
    { id: 'mustache', name: 'Mustache', price: 25 },
    { id: 'full', name: 'Full beard', price: 35 },
  ],
  top: [
    { id: 'tee', name: 'T-shirt', price: 35 },
    { id: 'tank', name: 'Tank top', price: 25 },
    { id: 'polo', name: 'Polo shirt', price: 55 },
    { id: 'hawaii', name: 'Island shirt', price: 70 },
    { id: 'hoodie', name: 'Hoodie', price: 90 },
    { id: 'jacket', name: 'Bomber jacket', price: 180 },
    { id: 'suit', name: 'Suit jacket and tie', price: 450 },
    { id: 'dress', name: 'Summer dress', price: 160 },
    { id: 'gown', name: 'Evening gown', price: 600 },
  ],
  bottom: [
    { id: 'jeans', name: 'Jeans', price: 70 },
    { id: 'trousers', name: 'Smart trousers', price: 110 },
    { id: 'cargo', name: 'Cargo pants', price: 80 },
    { id: 'shorts', name: 'Shorts', price: 40 },
    { id: 'skirt', name: 'Skirt', price: 65 },
    { id: 'swim', name: 'Swim shorts', price: 30 },
  ],
  shoes: [
    { id: 'sneakers', name: 'Sneakers', price: 90 },
    { id: 'boots', name: 'Boots', price: 140 },
    { id: 'loafers', name: 'Loafers', price: 160 },
    { id: 'sandals', name: 'Sandals', price: 25 },
  ],
  hat: [
    { id: 'none', name: 'No hat', price: 0 },
    { id: 'cap', name: 'Baseball cap', price: 30 },
    { id: 'beanie', name: 'Beanie', price: 25 },
    { id: 'fedora', name: 'Fedora', price: 75 },
    { id: 'cowboy', name: 'Cowboy hat', price: 95 },
    { id: 'sunhat', name: 'Sun hat', price: 45 },
  ],
  glasses: [
    { id: 'none', name: 'No glasses', price: 0 },
    { id: 'shades', name: 'Sunglasses', price: 60 },
    { id: 'aviator', name: 'Aviators', price: 120 },
    { id: 'round', name: 'Round glasses', price: 80 },
  ],
  jewel: [
    { id: 'none', name: 'Nothing', price: 0 },
    { id: 'chain', name: 'Gold chain', price: 1500 },
    { id: 'watch', name: 'Gold watch', price: 2500 },
    { id: 'both', name: 'Chain and watch', price: 3800 },
    { id: 'diamond', name: 'Diamond chain', price: 12000 },
  ],
};
const LONG_SLEEVE = { hoodie: 1, jacket: 1, suit: 1 };
const SHORT_SLEEVE = { tee: 1, polo: 1, hawaii: 1 };
const FULL_LEG = { jeans: 1, trousers: 1, cargo: 1 };
function defaultLook(fem) {
  return {
    body: fem ? 'f' : 'm',
    skin: 2,
    hair: fem ? 'long' : 'short',
    hairCol: 1,
    beard: 'none',
    top: 'tee',
    topCol: 0xffffff,
    bottom: fem ? 'shorts' : 'jeans',
    botCol: 0x2d6cdf,
    shoes: 'sneakers',
    shoeCol: 0xffffff,
    hat: 'none',
    hatCol: 0x1d1f22,
    glasses: 'none',
    jewel: 'none',
    eyeCol: EYE_COLS[0],
  };
}
// the clothes colours townspeople wear (the shop's CLOTH_COLS stay for the player): neutrals, then the muted
// colours real clothes come in, then what goes with each kind of trousers and shoes
const PED_NEUTRALS = [
  0xffffff, 0xf2f0ea, 0x1d1f22, 0x2b2d31, 0x4a4d52, 0x6e7378, 0xa9adb1, 0x1f2a44, 0x2c3e5c, 0xd8cbb0,
  0xc8b894, 0x8b7d65, 0x4b5320, 0x5a3e2b,
];
const PED_COLOURS = [
  0x8c1c2b, 0xb23a48, 0x2f6d4f, 0x3f7cac, 0x87b5d6, 0xd9a441, 0xc46a4f, 0xe8a0a8, 0x6b4f8a, 0x2a7f8a,
  0xe56b4e, 0xd62f3f, 0x2d6cdf, 0xffd23f,
];
const PED_BOTTOMS = {
  jeans: [0x2a3f66, 0x3b5a8a, 0x5b7fae, 0x1f2b44, 0x2a3f66, 0x1d1f22, 0x4a4d52],
  trousers: [0x1d1f22, 0x2b2d31, 0x4a4d52, 0x1f2a44, 0xc8b894, 0x8b7d65],
  cargo: [0x4b5320, 0x6b6a4a, 0xc8b894, 0x4a4d52, 0x1d1f22],
  shorts: [0xc8b894, 0x3b5a8a, 0x1f2a44, 0x6e7378, 0x1d1f22, 0x4b5320, 0xf2f0ea, 0x87b5d6],
  skirt: [0x1d1f22, 0x1f2a44, 0x8c1c2b, 0xd8cbb0, 0x3b5a8a, 0x6e7378, 0x2f6d4f],
  swim: [0x2d6cdf, 0xd62f3f, 0x22a6b3, 0xf28b1d, 0x1d1f22, 0x2fa84f, 0x1f2a44],
};
const PED_SHOES = {
  sneakers: [0xffffff, 0xffffff, 0xf2f0ea, 0x1d1f22, 0x6e7378, 0x1f2a44, 0xd62f3f],
  boots: [0x5a3e2b, 0x1d1f22, 0x8b5a2b, 0x3b2a1e],
  sandals: [0x5a3e2b, 0x1d1f22, 0x8b5a2b, 0xd8cbb0],
  loafers: [0x5a3e2b, 0x1d1f22, 0x3b2a1e],
};
function randomLook() {
  const fem = Math.random() < 0.5;
  const L = defaultLook(fem);
  L.skin = randi(0, SKINS.length - 1);
  L.hair = pick(
    fem
      ? ['long', 'ponytail', 'bun', 'bob', 'curly', 'braids', 'afro']
      : ['short', 'buzz', 'quiff', 'spiky', 'bald', 'curly', 'afro', 'short'],
  );
  // hair and eye colours as they really go with the skin: dark skins with black or dark brown hair and brown
  // eyes, blonde, red and light eyes only among the lighter ones; a few grey heads, the odd dyed one
  const sk = L.skin,
    hr = Math.random();
  L.hairCol =
    hr < 0.08
      ? 5
      : hr < 0.105
        ? randi(7, HAIR_COLS.length - 1)
        : sk >= 4
          ? wpickR([0, 1], [5, 1])
          : sk === 3
            ? wpickR([0, 1, 2], [5, 4, 1])
            : sk === 2
              ? wpickR([0, 1, 2, 3], [4, 4, 2, 0.5])
              : wpickR([0, 1, 2, 3, 4, 6], [1.5, 3, 3, 2, 2, 0.8]);
  L.eyeCol =
    EYE_COLS[
      sk >= 3
        ? wpickR([0, 1], [4, 6])
        : sk === 2
          ? wpickR([0, 1, 2, 3, 4, 6], [5, 2, 1.5, 1, 0.5, 0.5])
          : wpickR([0, 1, 2, 3, 4, 5, 6, 7], [3, 1, 1.5, 0.5, 1, 0.5, 2.5, 1])
    ];
  if (!fem && Math.random() < 0.3) L.beard = pick(['stubble', 'full', 'goatee', 'mustache']);
  L.top = pick(
    fem
      ? ['tee', 'tank', 'dress', 'hawaii', 'hoodie', 'polo']
      : ['tee', 'tee', 'tank', 'polo', 'hawaii', 'hoodie', 'jacket', 'suit'],
  );
  // dressed like a real street crowd: mostly black, white, greys, navy, beige, olive and brown, some colour
  L.topCol =
    L.top === 'suit'
      ? pick([0x1d1f22, 0x2b2d31, 0x4a4d52, 0x1f2a44, 0x6e7378, 0xc8b894])
      : L.top === 'hawaii' || L.top === 'dress' || Math.random() < 0.38
        ? pick(PED_COLOURS)
        : pick(PED_NEUTRALS);
  // prints: stripes, checks, a flowery dress
  if ((L.top === 'tee' || L.top === 'polo') && Math.random() < 0.3) L.pat = 'stripes';
  else if (L.top === 'dress' && Math.random() < 0.5) L.pat = 'hawaii';
  else if (L.top === 'jacket' && Math.random() < 0.3) L.pat = 'check';
  if (L.pat) L.patCol = pick([0xf0ece2, 0x1d1f22, 0x1f2a44, 0xb03a2e, 0x2f5a4a]);
  else if (L.top === 'hawaii') L.patCol = pick([0xf0ece2, 0xe2574c, 0xf0b13a, 0xe77fa3, 0xf4f1ea]);
  L.bottom = pick(
    fem ? ['shorts', 'skirt', 'jeans', 'trousers'] : ['jeans', 'shorts', 'cargo', 'trousers', 'swim'],
  );
  if (L.top === 'suit') L.bottom = 'trousers';
  L.botCol = L.top === 'suit' ? L.topCol : pick(PED_BOTTOMS[L.bottom]);
  L.shoes = pick(['sneakers', 'sneakers', 'boots', 'sandals', 'loafers']);
  L.shoeCol = pick(PED_SHOES[L.shoes]);
  if (Math.random() < 0.25) L.hat = pick(['cap', 'beanie', 'sunhat', 'fedora']);
  L.hatCol =
    L.hat === 'sunhat'
      ? pick([0xe8dcc0, 0xd8c39a, 0xf2f0ea, 0x1d1f22])
      : L.hat === 'fedora'
        ? pick([0x2b2d31, 0x5a3e2b, 0x8b7d65, 0xc8b894])
        : Math.random() < 0.7
          ? pick(PED_NEUTRALS)
          : pick(PED_COLOURS);
  if (Math.random() < 0.3) L.glasses = pick(['shades', 'aviator', 'round']);
  return L;
}

/* ---------------- the characters ----------------
   Everyone is a small rig of joints (hips, spine, head, arms, legs). setLook() shapes the body, face, hair and
   clothes (body.js has the shapes and the material), then merges the parts on each joint into one mesh whose
   vertices carry their colour and what they are made of, so a whole crowd stays cheap to draw. */
// real eye colours (they included pink, purple, orange and cyan, so townspeople had anime eyes): brown first,
// as most people's are, then dark brown, hazel, amber, green, grey-green, blue and grey
const EYE_COLS = [0x6b4426, 0x3b2414, 0x8a6a3a, 0xa8742c, 0x5b7f4a, 0x7d8a6a, 0x4f7fb8, 0x7d8b98];
const PMAT_FLAT = new THREE.MeshBasicMaterial({ vertexColors: true });
const GOLD_C = 0xe3b75a;
const shadeHex = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();
const mixHex = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/* shared shapes, built once */
const GEO = {};
const geo = (key, fn) => GEO[key] || (GEO[key] = fn());
const SPH = (d = 1) => geo('sph' + d, () => new THREE.SphereGeometry(1, [10, 14, 28][d], [7, 10, 18][d]));
// capsules hang from their top; thin ones (lashes, thumbs, straps) get far fewer triangles
const CAPG = (r, len) =>
  geo(`cap${r},${len}`, () =>
    new THREE.CapsuleGeometry(r, len, r < 0.015 ? 2 : 4, r < 0.015 ? 6 : 12).translate(0, -len / 2, 0),
  );
const CONE = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 12).translate(0, 0.5, 0)); // base at 0, tip at +y
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 20));
const TOR = (r, t, arc) =>
  geo(`tor${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 4, r < 0.05 ? 14 : 24, arc || Math.PI * 2));
const DOME = (k) =>
  geo('dome' + k, () => new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI * k));
const prof = (pts) => (y) => {
  if (y <= pts[0][1]) return pts[0][0];
  for (let i = 1; i < pts.length; i++)
    if (y <= pts[i][1]) {
      const a = pts[i - 1],
        b = pts[i],
        t = (y - a[1]) / (b[1] - a[1]);
      return a[0] + (b[0] - a[0]) * t * t * (3 - 2 * t);
    }
  return pts[pts.length - 1][0];
};
function lathe(rf, y0, y1, n, zs, close0, close1) {
  const pts = [];
  if (close0) pts.push(new THREE.Vector2(0.0001, y0));
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n;
    pts.push(new THREE.Vector2(Math.max(0.0001, rf(y)), y));
  }
  if (close1) pts.push(new THREE.Vector2(0.0001, y1 + 0.004));
  return new THREE.LatheGeometry(pts, 32).scale(1, 1, zs);
}
// the two builds: torso profile [radius, height] and limb sizes
const BUILD = {
  m: {
    prof: prof([
      [0.14, -0.08],
      [0.155, 0.0],
      [0.145, 0.12],
      [0.135, 0.22],
      [0.155, 0.32],
      [0.185, 0.43],
      [0.199, 0.49],
      [0.184, 0.532],
      [0.11, 0.572],
      [0.06, 0.598],
    ]),
    topY: 0.598,
    legX: 0.08,
    shX: 0.195,
    thighR: 0.066,
    shinR: 0.048,
    upR: 0.043,
    foR: 0.037,
  },
  f: {
    prof: prof([
      [0.158, -0.08],
      [0.172, 0.0],
      [0.138, 0.14],
      [0.122, 0.24],
      [0.142, 0.33],
      [0.152, 0.4],
      [0.165, 0.48],
      [0.153, 0.522],
      [0.09, 0.565],
      [0.05, 0.59],
    ]),
    topY: 0.59,
    legX: 0.08,
    shX: 0.165,
    thighR: 0.064,
    shinR: 0.048,
    upR: 0.036,
    foR: 0.032,
  },
};
// how strappy tops are cut, front and back: from under the arm (0), up to the strap (0.72), to the middle (1)
const TOP_CUT = {
  vest: [
    HEAD_curve([
      [0, 0.408],
      [0.3, 0.42],
      [0.5, 0.468],
      [0.62, 0.52],
      [0.74, 0.53],
      [0.86, 0.5],
      [1, 0.487],
    ]),
    HEAD_curve([
      [0, 0.408],
      [0.3, 0.424],
      [0.5, 0.476],
      [0.62, 0.524],
      [0.74, 0.535],
      [0.86, 0.519],
      [1, 0.512],
    ]),
  ],
  cami: [
    HEAD_curve([
      [0, 0.402],
      [0.4, 0.412],
      [0.6, 0.452],
      [0.72, 0.474],
      [0.84, 0.456],
      [1, 0.438],
    ]),
    HEAD_curve([
      [0, 0.402],
      [0.4, 0.418],
      [0.6, 0.458],
      [0.72, 0.476],
      [0.84, 0.47],
      [1, 0.466],
    ]),
  ],
  gown: [
    HEAD_curve([
      [0, 0.41],
      [0.5, 0.425],
      [0.72, 0.446],
      [1, 0.428],
    ]),
    HEAD_curve([
      [0, 0.41],
      [0.5, 0.41],
      [1, 0.405],
    ]),
  ],
};
const RIG = {
  hipY: 0.95,
  thigh: 0.45,
  shin: 0.42,
  shY: 0.5,
  up: 0.27,
  fo: 0.25,
  neckY: 0.62,
  headUp: 0.165,
  zs: 0.68,
};
const HS = new V3(0.122, 0.142, 0.13); // head size

// the head: a round skull (as before) over a lower face shaped after a real one.
// A keyed curve through (s, v) points: cubic Hermite with finite-difference tangents, so it has no flat steps
function HEAD_curve(pts) {
  const n = pts.length,
    m = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(n - 1, i + 1)];
      return (b[1] - a[1]) / (b[0] - a[0]);
    });
  m[0] = 0; // eases out of the round skull, so there is no crease where the shaping starts
  return (s) => {
    if (s <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < n; i++)
      if (s <= pts[i][0]) {
        const a = pts[i - 1],
          b = pts[i],
          h = b[0] - a[0],
          t = (s - a[0]) / h,
          t2 = t * t,
          t3 = t2 * t;
        return (
          (2 * t3 - 3 * t2 + 1) * a[1] +
          (t3 - 2 * t2 + t) * h * m[i - 1] +
          (-2 * t3 + 3 * t2) * b[1] +
          (t3 - t2) * h * m[i]
        );
      }
    return pts[n - 1][1];
  };
}
/* the lower head after a real one: the cheeks carry down to a jaw angle below the ears, the jawline runs
   from there forward and down to a rounded chin that sits a little forward, under the lower lip, and the
   underside of the jaw rises back to the neck. Each ring of the sphere below the eyes becomes a section of
   the face: its front edge follows the face's profile, its back edge the back of the skull and jaw, and it
   tilts (front low, back high) the further down it is. Offsets from the sphere, keyed by how far down it is */
const HEAD_K = {
  fz: HEAD_curve([
    [0, 0],
    [0.2, -0.013],
    [0.4, 0.01],
    [0.55, 0.057],
    [0.7, 0.138],
    [0.82, 0.233],
    [0.92, 0.31],
    [1, 0.35],
  ]),
  fy: HEAD_curve([
    [0, 0],
    [0.2, 0],
    [0.4, -0.01],
    [0.55, -0.025],
    [0.7, -0.05],
    [0.82, -0.058],
    [0.92, -0.048],
    [1, 0.05],
  ]),
  bz: HEAD_curve([
    [0, 0],
    [0.2, 0.013],
    [0.4, 0.02],
    [0.55, 0.043],
    [0.7, 0.122],
    [0.82, 0.217],
    [0.92, 0.29],
    [1, 0.35],
  ]),
  by: HEAD_curve([
    [0, 0],
    [0.2, 0],
    [0.4, 0],
    [0.55, 0.005],
    [0.7, 0.03],
    [0.82, 0.08],
    [0.92, 0.13],
    [1, 0.05],
  ]),
  w: HEAD_curve([
    [0, 1],
    [0.2, 0.93],
    [0.4, 0.925],
    [0.55, 0.94],
    [0.7, 0.97],
    [0.82, 0.97],
    [0.92, 0.98],
    [1, 0.98],
  ]),
  nar: HEAD_curve([
    [0, 0],
    [0.4, 0],
    [0.55, 0.06],
    [0.7, 0.2],
    [0.82, 0.36],
    [0.92, 0.42],
    [1, 0.42],
  ]),
};
function headShape(x, y, z) {
  if (y < 0.1) {
    const s = Math.min(1, (0.1 - y) / 1.1),
      r = Math.hypot(x, z),
      cx = r > 1e-6 ? x / r : 0,
      cz = r > 1e-6 ? z / r : 0,
      K = HEAD_K;
    const zf = r + K.fz(s),
      zb = -r + K.bz(s),
      yf = y + K.fy(s),
      yb = y + K.by(s);
    const f = Math.max(0, cz);
    x = cx * r * K.w(s) * (1 - K.nar(s) * f * f);
    z = (zf + zb) / 2 + (cz * (zf - zb)) / 2;
    y = yf + ((yb - yf) * (1 - cz)) / 2;
  }
  return [x * HS.x, y * HS.y, z * HS.z];
}

function shapedSphere(g) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...headShape(pos.getX(i), pos.getY(i), pos.getZ(i)));
  g.computeVertexNormals();
  return g;
}
const HEADG = () => geo('head', () => shapedSphere(new THREE.SphereGeometry(1, 32, 24)));
// glasses' arms (for the left side; the right is mirrored): hinge, over the ear's root, behind the ear
const GLASS_ARM = [
  [new V3(0.096, -0.006, 0.112), new V3(0.122, -0.004, -0.015)],
  [new V3(0.122, -0.004, -0.015), new V3(0.109, -0.034, -0.038)],
];
/* Hair after real hair. Each style's base is a shell grown on the head (the shaped head, so it fits the jaw and
   nape): it starts at a real hairline (forehead, temples, sideburns in front of the ear, over the ear, down
   behind it to the nape), thins to nothing at that edge as real hair does, and is fullest on top. It was one
   cap 1.2 cm thick all round, cut by a slanted plane, with cones for every fringe, sideburn and tuft.
   Hairlines: for each angle round from the front (degrees), the lowest point the hair reaches (unit head
   height: 1 is the crown, 0 the eyes' level) */
const HAIR_LINE = {
  std: HEAD_curve([
    [0, 0.5],
    [26, 0.47],
    [50, 0.38],
    [68, 0.18],
    [77, -0.12],
    [86, -0.18],
    [92, 0.1],
    [112, 0.08],
    [124, -0.2],
    [150, -0.42],
    [180, -0.48],
  ]),
  // a bob: bangs cut straight above the brows, and the hair down over the ears to the jaw all round
  bangs: HEAD_curve([
    [0, 0.21],
    [30, 0.2],
    [52, 0.12],
    [66, -0.25],
    [80, -0.84],
    [180, -0.86],
  ]),
  // long hair parted in the middle: the forehead shows, the hair falls over the temples and the ears
  long: HEAD_curve([
    [0, 0.5],
    [22, 0.44],
    [44, 0.2],
    [64, -0.35],
    [84, -0.84],
    [180, -0.86],
  ]),
};
// the hairline's height at an angle: a real one is not a ruled curve (a cut fringe is)
const HAIR_yh = (name, f, az) =>
  f((Math.abs(az) * 180) / Math.PI) +
  (name === 'bangs' ? 0 : 0.018 * Math.sin(az * 11 + 1.3) * Math.sin(az * 5));
const HAIR_SHELLS = {
  buzz: { line: 'std', top: 0.004, edgeF: 0.002, edgeS: 0.0015 },
  short: { line: 'std', top: 0.024, edgeF: 0.01, edgeS: 0.003, lift: 0.009, comb: 0.0025, seg: [56, 30] },
  tight: { line: 'std', top: 0.008, edgeF: 0.004, edgeS: 0.002, comb: 0.0012, seg: [44, 26] }, // pulled into a tie
  spiky: { line: 'std', top: 0.014, edgeF: 0.007, edgeS: 0.003, comb: 0.002, seg: [48, 26] },
  curly: { line: 'std', top: 0.022, edgeF: 0.012, edgeS: 0.006, noise: 0.024, nf: 140, seg: [72, 44] },
  bob: { line: 'bangs', top: 0.016, edgeF: 0.007, edgeS: 0.009, hang: 0.014, comb: 0.002, seg: [48, 28] },
  long: { line: 'long', top: 0.014, edgeF: 0.005, edgeS: 0.007, hang: 0.011, comb: 0.002, seg: [48, 28] },
};
// cheap smooth noise for curls: three crossed waves
const HAIR_noise = (x, y, z) =>
  Math.sin(x * 1.7 + Math.sin(y * 2.3)) * Math.sin(y * 1.9 + z * 1.3) * Math.sin(z * 2.1 + x * 0.7);
// the sphere's seam and the squeezed hairline leave copies of a vertex with different normals: share them
function HAIR_weld(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    M = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
    (M.get(k) || M.set(k, []).get(k)).push(i);
  }
  const v = new V3();
  for (const list of M.values()) {
    if (list.length < 2) continue;
    v.set(0, 0, 0);
    for (const i of list) {
      v.x += n.getX(i);
      v.y += n.getY(i);
      v.z += n.getZ(i);
    }
    v.normalize();
    for (const i of list) n.setXYZ(i, v.x, v.y, v.z);
  }
}
const HAIRSHELL = (kind) =>
  geo('hair:' + kind, () => {
    const o = HAIR_SHELLS[kind],
      line = HAIR_LINE[o.line],
      [ws, hs] = o.seg || [44, 28];
    const g = new THREE.SphereGeometry(1, ws, hs, -Math.PI / 2),
      pos = g.attributes.position,
      clamped = new Uint8Array(pos.count),
      ea = new Uint8Array(pos.count), // how far in from the edge: the last hairs end one by one
      P = new V3(),
      N = new V3();
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const az = Math.atan2(x, z),
        deg = (Math.abs(az) * 180) / Math.PI,
        yh = HAIR_yh(o.line, line, az);
      ea[i] = Math.round(255 * Math.min(1, Math.max(0, (y - yh) / 0.16)));
      if (y < yh) {
        const r = Math.sqrt(1 - yh * yh);
        x = Math.sin(az) * r;
        z = Math.cos(az) * r;
        y = yh;
        clamped[i] = 1;
      }
      P.set(...headShape(x, y, z));
      N.set(P.x / (HS.x * HS.x), P.y / (HS.y * HS.y), P.z / (HS.z * HS.z)).normalize();
      const edge = o.edgeS + (o.edgeF - o.edgeS) * Math.max(0, 1 - deg / 60),
        k = Math.min(1, Math.max(0, (y - yh) / 0.45)),
        kk = k * k * (3 - 2 * k);
      let t = edge + (o.top - edge) * kk;
      if (o.line !== 'bangs') t = 0.0008 + (t - 0.0008) * Math.min(1, Math.max(0, (y - yh) / 0.13)); // down on the skin at the edge
      // combed clumps running from the front back over the top and down the sides (lines of longitude), and
      // a lift at the front where a short cut is pushed up off the forehead
      if (o.comb) t += o.comb * (0.5 + 0.5 * Math.sin(az * 18 + Math.sin(y * 6) * 1.2)) * k;
      if (o.lift)
        t += o.lift * Math.max(0, Math.cos(az)) ** 2 * Math.max(0, 1 - Math.abs(y - yh - 0.22) / 0.3);
      // curls: rounded bumps with creases between them (the noise's absolute value), two sizes
      if (o.noise) {
        const q = o.nf;
        t +=
          o.noise *
          (0.65 * Math.abs(HAIR_noise(P.x * q, P.y * q, P.z * q)) +
            0.35 * Math.abs(HAIR_noise(P.z * q * 2.1 + 1, P.x * q * 2.1, P.y * q * 2.1))) *
          (0.35 + 0.65 * kk);
      }
      P.addScaledVector(N, t);
      // hair below the widest part of the head hangs straight down, it does not follow the jaw in
      if (o.hang && y < 0) {
        const E = new V3(...headShape(Math.sin(az), 0, Math.cos(az))),
          q = Math.hypot(P.x / HS.x, P.z / HS.z),
          qe = Math.hypot(E.x / HS.x, E.z / HS.z) + o.hang / HS.x;
        if (q < qe) {
          P.x *= qe / q;
          P.z *= qe / q;
        }
      }
      pos.setXYZ(i, P.x, P.y, P.z);
    }
    // triangles with every corner on the hairline would close the shell across the face: drop them
    const idx = g.index.array,
      keep = [];
    for (let j = 0; j < idx.length; j += 3)
      if (!(clamped[idx[j]] && clamped[idx[j + 1]] && clamped[idx[j + 2]]))
        keep.push(idx[j], idx[j + 1], idx[j + 2]);
    g.setIndex(keep);
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    HAIR_weld(g);
    if (o.line !== 'bangs') g.userData.ea = ea;
    return g;
  });
/* Loose locks: thin tapering ribbons lying along the hair, their ends lifting off it, so the outline of a head of
   hair is hair and not a smooth cap. They run back over the top and down the sides, as it is combed.
   o: how many, how long (in head heights), how wide, how far the ends lift */
const HAIR_LOCKS = {
  short: { n: 74, len: 0.62, w: 0.0085, lift: 0.0075, top: 0.024 },
  spiky: { n: 60, len: 0.4, w: 0.008, lift: 0.014, top: 0.014 },
  tight: { n: 22, len: 0.55, w: 0.0045, lift: 0.004, top: 0.008 },
  long: { n: 44, len: 0.7, w: 0.0075, lift: 0.0035, top: 0.014, side: 1 },
  bob: { n: 44, len: 0.6, w: 0.0085, lift: 0.0035, top: 0.016, side: 1 },
};
const HAIR_locks = (kind) =>
  geo('locks:' + kind, () => {
    const o = HAIR_LOCKS[kind],
      line = HAIR_LINE[HAIR_SHELLS[kind].line],
      name = HAIR_SHELLS[kind].line,
      rnd = (i, k) => {
        const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
        return v - Math.floor(v);
      },
      pos = [],
      idx = [],
      ea = [],
      u = new V3(),
      f = new V3(),
      P = new V3(),
      N = new V3(),
      S = new V3(),
      K = 6;
    for (let i = 0; i < o.n; i++) {
      const az0 = i * 2.39996,
        low = HAIR_yh(name, line, Math.atan2(Math.sin(az0), Math.cos(az0))),
        y0 = low + 0.06 + (0.96 - low) * Math.pow((i + 0.5) / o.n, 0.8) * 0.94,
        r0 = Math.sqrt(Math.max(0, 1 - Math.min(0.99, y0) ** 2));
      u.set(Math.sin(az0) * r0, Math.min(0.99, y0), Math.cos(az0) * r0);
      const w = o.w * (0.6 + 0.8 * rnd(i, 1)),
        len = o.len * (0.55 + 0.7 * rnd(i, 2)),
        lift = o.lift * (0.4 + rnd(i, 3)),
        bend = (rnd(i, 4) - 0.5) * 0.9,
        base = pos.length / 3;
      for (let k = 0; k <= K; k++) {
        const t = k / K,
          az = Math.atan2(u.x, u.z),
          yh = HAIR_yh(name, line, az),
          kk = Math.min(1, Math.max(0, (u.y - yh) / 0.45));
        P.set(...headShape(u.x, u.y, u.z));
        N.set(P.x / (HS.x * HS.x), P.y / (HS.y * HS.y), P.z / (HS.z * HS.z)).normalize();
        // which way it lies here: back along the top, down the sides
        const sd = Math.min(1, Math.max(0, (Math.abs(u.x) - 0.5) / 0.35));
        f.set(
          bend * 0.35 + (1 - sd) * u.x * 0.5,
          -sd - 0.25 * (u.z < 0 ? 1 : 0),
          -(1 - sd) + sd * bend * 0.5,
        );
        if (o.side) f.set((u.x < 0 ? -1 : 1) * (0.5 + 0.8 * (1 - sd)), -0.35 - sd, -0.12 + bend * 0.12);
        f.addScaledVector(u, -f.dot(u)).normalize();
        S.crossVectors(N, f).normalize();
        P.addScaledVector(
          N,
          0.0016 +
            o.top * (0.2 + 0.8 * kk * kk * (3 - 2 * kk)) +
            lift * t * t -
            0.004 * Math.max(0, 1 - t * 4),
        );
        const h = w * Math.min(1, t * 3 + 0.05) * Math.pow(1 - t, 0.6);
        pos.push(P.x + S.x * h, P.y + S.y * h, P.z + S.z * h);
        pos.push(P.x + N.x * h * 0.35, P.y + N.y * h * 0.35, P.z + N.z * h * 0.35);
        pos.push(P.x - S.x * h, P.y - S.y * h, P.z - S.z * h);
        ea.push(255, 255, 255);
        if (k)
          for (let e = 0; e < 2; e++) {
            const q = base + (k - 1) * 3 + e;
            idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3);
          }
        u.addScaledVector(f, len / K).normalize();
        // (never past the hairline)
        if (u.y < yh - 0.05) u.y = yh - 0.05;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
// an afro: a round, slightly irregular volume with a fine bumpy surface (it was a ball ringed with balls)
const AFROG = () =>
  geo('afro', () => {
    const g = new THREE.SphereGeometry(1, 46, 30),
      pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i),
        f = 1 + 0.045 * HAIR_noise(x * 9, y * 9, z * 9) + 0.03 * HAIR_noise(x * 3.1 + 2, y * 3.1, z * 3.1);
      pos.setXYZ(i, x * f, y * f, z * f);
    }
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    HAIR_weld(g);
    return g;
  });
// a ponytail: thick at the tie, full below it, tapering to the ends; hangs along -y from its root
const PTAILG = () =>
  geo('ptail', () => {
    const pts = [
      [0.001, 0.0],
      [0.02, -0.004],
      [0.032, -0.04],
      [0.034, -0.11],
      [0.028, -0.2],
      [0.016, -0.28],
      [0.003, -0.32],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 12);
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    HAIR_weld(g);
    return g;
  });
// a spot on the face: position on the head surface and a facing, cached because every face uses the same head
const FACE = {};
function faceAt(x, y, push = 0, fwd = 0.7) {
  const key = `${x},${y},${push},${fwd}`;
  if (FACE[key]) return FACE[key];
  if (!FACE.probe) {
    FACE.probe = new THREE.Mesh(HEADG());
    FACE.probe.updateMatrixWorld();
    FACE.rc = new THREE.Raycaster();
  }
  FACE.rc.set(new V3(x, y, 1), new V3(0, 0, -1));
  const h = FACE.rc.intersectObject(FACE.probe)[0];
  const p = new V3(x, y, 0.1),
    q = new THREE.Quaternion();
  if (h) {
    p.copy(h.point).addScaledVector(h.face.normal, push);
    q.setFromUnitVectors(
      new V3(0, 0, 1),
      h.face.normal
        .clone()
        .add(new V3(0, 0, fwd))
        .normalize(),
    );
  }
  return (FACE[key] = new THREE.Matrix4().compose(p, q, new V3(1, 1, 1)));
}

/* building parts: each joint gets a bag of parts, merged at the end */
const _ae = new THREE.Euler(),
  _aq = new THREE.Quaternion(),
  _ap = new V3(),
  _as = new V3(),
  _an3 = new THREE.Matrix3();
// a transform: position, rotation (Euler) and scale (number or [x, y, z])
function TM(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  _aq.setFromEuler(_ae.set(rx, ry, rz));
  if (typeof s === 'number') _as.set(s, s, s);
  else _as.set(s[0], s[1], s[2]);
  return new THREE.Matrix4().compose(_ap.set(x, y, z), _aq, _as);
}
function mergeParts(list, colors) {
  let nv = 0,
    ni = 0;
  for (const p of list) {
    nv += p.g.attributes.position.count;
    ni += p.g.index ? p.g.index.count : p.g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3),
    nor = new Float32Array(nv * 3),
    col = colors ? new Float32Array(nv * 3) : null,
    // what each part is made of (body.js), when the parts say
    kind = colors && list.some((p) => p.k !== undefined) ? new Float32Array(nv) : null,
    ex = kind ? new Uint8Array(nv * 4) : null, // a second colour, and how near an edge (body.js)
    idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0,
    oi = 0;
  for (const p of list) {
    const P = p.g.attributes.position,
      N = p.g.attributes.normal,
      n = P.count;
    _an3.getNormalMatrix(p.m);
    // shading baked into the shape, and the colours mixed over it (lips, a beard's shadow)
    const ao = p.g.userData.ao,
      mix = p.mix && p.g.userData.mix,
      nm = mix ? p.mix.length : 0;
    const ea = p.ea || p.g.userData.ea;
    if (kind && p.k) kind.fill(p.g.userData.ea && p.k === 2 ? 2.2 : p.k, ov, ov + n);
    if (ex && (p.e || ea))
      for (let i = 0, w = ov * 4; i < n; i++, w += 4) {
        if (p.e) ((ex[w] = p.e[0]), (ex[w + 1] = p.e[1]), (ex[w + 2] = p.e[2]));
        if (ea) ex[w + 3] = ea[i];
      }
    // (plain numbers: a head is ten thousand points, and people come and go all the time)
    const A = P.array,
      B = N.array,
      m = p.m.elements,
      q3 = _an3.elements;
    for (let i = 0, a = 0, w = ov * 3; i < n; i++, a += 3, w += 3) {
      const x = A[a],
        y = A[a + 1],
        z = A[a + 2],
        u = B[a],
        v = B[a + 1],
        t = B[a + 2];
      pos[w] = m[0] * x + m[4] * y + m[8] * z + m[12];
      pos[w + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      pos[w + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const X = q3[0] * u + q3[3] * v + q3[6] * t,
        Y = q3[1] * u + q3[4] * v + q3[7] * t,
        Z = q3[2] * u + q3[5] * v + q3[8] * t,
        k = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1);
      nor[w] = X * k;
      nor[w + 1] = Y * k;
      nor[w + 2] = Z * k;
    }
    if (col) {
      const c = p.c;
      for (let i = 0, w = ov * 3; i < n; i++, w += 3) {
        let r = c.r,
          g = c.g,
          b = c.b;
        for (let q = 0; q < nm; q++) {
          const [mc, k] = p.mix[q],
            f = mix[i * nm + q] * k;
          if (f > 0.004) {
            r += (mc.r - r) * f;
            g += (mc.g - g) * f;
            b += (mc.b - b) * f;
          }
        }
        const d = ao ? ao[i] : 1;
        col[w] = r * d;
        col[w + 1] = g * d;
        col[w + 2] = b * d;
      }
    }
    if (p.g.index) {
      const I = p.g.index.array;
      for (let k = 0; k < I.length; k++) idx[oi + k] = I[k] + ov;
      oi += I.length;
    } else {
      for (let k = 0; k < n; k++) idx[oi + k] = ov + k;
      oi += n;
    }
    ov += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (kind) {
    g.setAttribute('aK', new THREE.BufferAttribute(kind, 1));
    g.setAttribute('aE', new THREE.BufferAttribute(ex, 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

function makePerson(look) {
  const G = () => new THREE.Group();
  // ph: the stride (or stroke) phase; gw: how far into a walk or run, so it settles into the stride smoothly
  const P = {
    look: null,
    ph: Math.random() * 6,
    gw: 0,
    tw: 0,
    fk: 1, // the size of the feet
    fw: 0, // how far the feet follow the stride
    point: 0, // toes pointed: swimming, falling
    blinkT: 1 + Math.random() * 3,
  };
  P.meshes = [];
  P.near = true;
  const root = G(),
    body = G(),
    hips = G(),
    spine = G();
  root.add(body);
  hips.position.y = RIG.hipY;
  body.add(hips);
  hips.add(spine);
  const head = G();
  head.position.y = RIG.neckY;
  spine.add(head);
  const headC = G();
  headC.position.y = RIG.headUp;
  head.add(headC);
  const eyes = G();
  eyes.position.y = -0.014;
  headC.add(eyes);
  P.skirtG = G();
  hips.add(P.skirtG);
  const leg = (s) => {
    const g = G();
    g.position.set(s * 0.08, 0, 0);
    hips.add(g);
    const knee = G();
    knee.position.y = -RIG.thigh;
    g.add(knee);
    return { g, knee, foot: { x: 0, y: 0, z: 0, toe: 0 } }; // (the foot's angles in a stride: body.js bends it)
  };
  const arm = (s) => {
    const g = G();
    g.position.set(s * 0.19, RIG.shY, 0);
    g.rotation.z = s * 0.1;
    spine.add(g);
    const elbow = G();
    elbow.position.y = -RIG.up;
    g.add(elbow);
    // the hand: wrist, knuckles, middle joints, thumb (body.js HAND_*); worked out only when they move
    const hand = [G(), G(), G(), G()];
    elbow.add(hand[0]);
    hand[0].add(hand[1], hand[3]);
    hand[1].add(hand[2]);
    for (const h of hand) h.matrixAutoUpdate = false;
    return { g, elbow, hand, s, grip: 0, held: false };
  };
  P.legL = leg(1);
  P.legR = leg(-1);
  P.armL = arm(1);
  P.armR = arm(-1);
  root.scale.setScalar(0.93);
  root.userData.feet = P; // it stands on the ground (env.js FX_contacts)
  Object.assign(P, { root, body, hips, spine, head, headC, eyes });
  setLook(P, look || defaultLook());
  return P;
}
function disposePerson(P) {
  for (const me of P.meshes) me.geometry.dispose();
  if (P.skel) P.skel.dispose();
}
// (a sniper scope brings them close: how many times nearer they look, squared)
const PED_zoom2 = () => Math.min(100, Math.max(1, 0.6 / Math.tan((camera.fov * Math.PI) / 360)) ** 2);
// far away people drop their eyes and shadow: too small to see, and it saves a lot of drawing
function setPersonNear(P, on) {
  if (P.near === on) return;
  P.near = on;
  for (const m of P.meshes) m.parent === P.eyes ? (m.visible = on) : (m.castShadow = on);
}

function setLook(P, L) {
  P.look = Object.assign({}, L);
  const fem = L.body === 'f';
  const D = BUILD[fem ? 'f' : 'm'];
  const tp = D.prof,
    zs = RIG.zs;
  const SKIN = BOD_skin(SKINS[L.skin] !== undefined ? SKINS[L.skin] : SKINS[2]);
  const HAIR = HAIR_COLS[L.hairCol] !== undefined ? HAIR_COLS[L.hairCol] : HAIR_COLS[0];
  const TOP = BOD_dye(L.topCol),
    BOT = BOD_dye(L.botCol, L.bottom === 'jeans'),
    SHOE = BOD_dye(L.shoeCol),
    HAT = BOD_dye(L.hatCol),
    B = fem ? 'f' : 'm',
    KD = BOD_KIND;
  const lin = (c) => new THREE.Color(c).convertSRGBToLinear(),
    PALM = mixHex(SKIN, 0xe2b197, L.skin >= 3 ? 0.5 : 0.22);
  const dress = L.top === 'dress' || L.top === 'gown';
  const longSl = LONG_SLEEVE[L.top],
    shortSl = SHORT_SLEEVE[L.top],
    sleeveless = !longSl && !shortSl;
  const fullLeg = !dress && FULL_LEG[L.bottom];
  const hatOn = L.hat && L.hat !== 'none';

  const bags = {};
  // add(joint, geometry, colour, matrix, kind, mix): kind is what it is made of (BOD_KIND; skin by its colour,
  // cloth otherwise) or 'flat', unlit
  const enc = (hex) =>
    new THREE.Color(hex)
      .convertSRGBToLinear()
      .toArray()
      .map((v) => Math.round(255 * Math.sqrt(v)));
  const add = (k, g, c, m, kind, mix, e, ea) => {
    const b = bags[k] || (bags[k] = { solid: [], flat: [] });
    const part = { g, m, c: new THREE.Color(c).convertSRGBToLinear() };
    if (kind === 'flat') return b.flat.push(part);
    part.k = kind !== undefined ? kind : c === SKIN ? KD.skin : c === GOLD_C ? KD.metal : KD.cloth;
    if (mix) part.mix = mix;
    if (e) part.e = e;
    if (ea) part.ea = ea;
    b.solid.push(part);
  };
  // a spot on the torso surface at height y, angle a (0 = front), pushed out by d
  const onTorso = (y, a, d = 0) => {
    const [x, z] = BOD_at(D, fem, y, a, d);
    return [x, y, z];
  };

  /* torso and clothes */
  const shirt0 =
    { hoodie: -0.01, jacket: -0.03, suit: -0.06, hawaii: 0.0, dress: 0.19, gown: 0.19 }[L.top] ?? 0.04;
  const loose = { hoodie: 0.013, jacket: 0.015, suit: 0.011, hawaii: 0.01 }[L.top] ?? 0.008;
  const shirtTop = sleeveless ? 0.47 : D.topY;
  /* what it is woven or printed as (body.js, the cloth part of the shader; a woman's a touch more: her
     armholes sit further in), with a second colour for prints */
  const fk = fem ? 0.005 : 0,
    CLOTH = L.camo
      ? 0.15
      : { hawaii: 0.2, stripes: 0.25, check: 0.3 }[L.top === 'hawaii' ? 'hawaii' : L.pat] || 0,
    TK = CLOTH + fk,
    TE = enc(L.pat || L.top === 'hawaii' ? (L.patCol !== undefined ? L.patCol : 0xf0ece2) : 0xffffff),
    BK =
      (L.camo ? 0.15 : L.bottom === 'jeans' ? 0.1 : L.bottom === 'swim' || L.bottom === 'skirt' ? 0 : 0.35) +
      fk;
  // a strappy top is cut low at the front and the back and under the arms, up to the straps
  const neckline = (a) => {
    const f = Math.abs(a - Math.PI / 2) / (Math.PI / 2), // 1 at the middle of the front or the back, 0 at the side
      c = TOP_CUT[L.top === 'tank' && !fem ? 'vest' : L.top === 'gown' ? 'gown' : 'cami'];
    return c[a < Math.PI / 2 ? 0 : 1](f);
  };
  add(
    'spine',
    BOD_shirt(
      B,
      sleeveless ? L.top : '',
      shirt0,
      shirtTop,
      loose,
      { hoodie: 0.006, jacket: 0.004, suit: 0.014, dress: 0, gown: 0 }[L.top] ?? 0.012,
      sleeveless && neckline,
      sleeveless ? undefined : longSl ? { hoodie: 0.014, jacket: 0.014 }[L.top] || 0.01 : 0.009,
    ),
    TOP,
    TM(),
    TK,
    null,
    TE,
  );
  if (sleeveless) {
    // bare shoulders above a strappy top
    add(
      'spine',
      geo('bod:chest' + B, () =>
        BOD_weld(BOD_torso(D, fem, 0, 0.38, D.topY, { rows: 18, n: 46, openEnd: true }), B, 0, 0, 0),
      ),
      SKIN,
      TM(),
    );
    // straps go over the shoulders (a gown is strapless); tank tops have wide ones
    if (L.top !== 'gown') {
      const [w, x] = L.top !== 'tank' ? [0.006, 0.074] : fem ? [0.0125, 0.072] : [0.0225, 0.082];
      for (const s of [-1, 1])
        add(
          'spine',
          BOD_strap(L.top, D, fem, s, x, w, fem ? 0.45 : 0.5, fem ? 0.455 : 0.505, loose + 0.0008),
          TOP,
          TM(),
          TK,
          null,
          TE,
        );
    }
  }
  const front = (y, d = 0.004) => onTorso(y, 0, loose + d);
  const strip = (key, rows, d) => BOD_strip(key + loose, D, fem, rows, loose + d);
  if (L.top === 'tee')
    add(
      'spine',
      TOR(fem ? 0.056 : 0.066, 0.0055),
      shadeHex(TOP, 0.88),
      TM(0, D.topY - 0.009, 0.002, Math.PI / 2 + 0.16, 0, 0, [1, 0.96, 1.7]),
      TK,
    );
  if (L.top === 'polo' || L.top === 'hawaii' || (L.top === 'jacket' && L.pat === 'check'))
    add(
      'spine',
      BOD_collar(B, L.top === 'polo' ? 0.2 : 0.42, L.top === 'polo' ? 0.022 : 0.034),
      L.pat === 'stripes' ? TOP : shadeHex(TOP, 0.94),
      TM(),
      L.pat === 'stripes' ? fk : TK,
      null,
      TE,
    );
  // buttoned down the front: the edge of the placket and its buttons
  if (L.top === 'hawaii') {
    for (const e of [-0.013, 0.013])
      add(
        'spine',
        strip(
          'edge' + e,
          [
            [0.545, e - 0.0008, e + 0.0008],
            [0.012, e - 0.0008, e + 0.0008],
          ],
          0.0012,
        ),
        shadeHex(TOP, 0.55),
        TM(),
      );
    for (const y of [0.5, 0.42, 0.34, 0.26, 0.18, 0.1])
      add('spine', SPH(0), 0xe9e4d8, TM(...front(y, 0.0015), 0, 0, 0, [0.0052, 0.0052, 0.002]), KD.leather);
  }
  if (L.top === 'polo') {
    add(
      'spine',
      strip(
        'placket',
        [
          [0.57, -0.014, 0.014],
          [0.42, -0.014, 0.014],
        ],
        0.003,
      ),
      shadeHex(TOP, 0.88),
      TM(),
    );
    for (const y of [0.53, 0.485, 0.44])
      add('spine', SPH(0), 0xe9e7e2, TM(...front(y, 0.003), 0, 0, 0, [0.0045, 0.0045, 0.003]));
  }
  const camo = L.camo;
  if (L.top === 'hoodie') {
    add('spine', TOR(0.074, 0.028), TOP, TM(0, D.topY - 0.03, -0.012, Math.PI / 2 - 0.25));
    add('spine', SPH(1), TOP, TM(0, D.topY - 0.07, -0.105, 0, 0, 0, [0.1, 0.075, 0.05]));
    for (const s of [-1, 1]) {
      const x = s * 0.03;
      add(
        'spine',
        strip(
          'cord' + s,
          [
            [0.555, x - 0.0026, x + 0.0026],
            [0.47, x * 1.12 - 0.0026, x * 1.12 + 0.0026],
            [0.405 - s * 0.008, x * 1.05 - 0.0026, x * 1.05 + 0.0026],
          ],
          0.0045,
        ),
        0xdedcd6,
        TM(),
      );
      add(
        'spine',
        CAPG(0.0032, 0.014),
        0x8d8f94,
        TM(x * 1.05, 0.408 - s * 0.008, front(0.4, 0.0045)[2]),
        KD.metal,
      );
    }
    add(
      'spine',
      strip(
        'pouch',
        [
          [0.2, -0.075, 0.075],
          [0.16, -0.1, 0.1],
          [0.12, -0.118, 0.118],
          [0.05, -0.118, 0.118],
        ],
        0.006,
      ),
      shadeHex(TOP, 0.92),
      TM(),
    );
  }
  if (L.top === 'jacket') {
    // worn open: a tee showing between the two halves, wider towards the collar, the zip's teeth down each edge,
    // ribbing round the hem and the neck
    const y0 = shirt0 + 0.035,
      y1 = D.topY - 0.03;
    if (!camo && !L.shut)
      add(
        'spine',
        strip(
          'open',
          [
            [y1, -0.05, 0.05],
            [0.44, -0.036, 0.036],
            [0.2, -0.024, 0.024],
            [y0, -0.02, 0.02],
          ],
          0.004,
        ),
        0xd9d6cf,
        TM(),
      );
    const flannel = L.pat === 'check';
    if (camo || L.shut) {
      add(
        'spine',
        strip(
          'fly',
          [
            [y1 + 0.012, -0.017, 0.017],
            [y0 - 0.02, -0.017, 0.017],
          ],
          0.0035,
        ),
        shadeHex(TOP, 0.97),
        TM(),
        TK,
        null,
        TE,
      );
      for (const s of camo ? [-1, 1] : []) {
        const P4 = (n, ya, yb, x0, x1, e, sh) =>
          add(
            'spine',
            strip(
              n + s,
              [
                [ya, s > 0 ? x0 : -x1, s > 0 ? x1 : -x0],
                [yb, s > 0 ? x0 : -x1, s > 0 ? x1 : -x0],
              ],
              e,
            ),
            shadeHex(TOP, sh),
            TM(),
            TK,
            null,
            TE,
          );
        P4('pkt', 0.44, 0.32, 0.036, 0.122, 0.0045, 0.98);
        P4('flap', 0.45, 0.405, 0.033, 0.125, 0.0075, 0.92);
      }
    }
    for (const s of flannel || camo || L.shut ? [] : [-1, 1])
      add(
        'spine',
        strip(
          'zip' + s,
          [
            [y1, 0.05],
            [0.44, 0.036],
            [0.2, 0.024],
            [y0, 0.02],
          ].map(([y, x]) => [y, s * x - 0.007, s * x + 0.007]),
          0.0065,
        ),
        shadeHex(TOP, 0.62),
        TM(),
      );
    if (!flannel)
      add(
        'spine',
        geo('bod:rib' + B, () =>
          BOD_torso(D, fem, loose + 0.004, shirt0 - 0.004, shirt0 + 0.042, { rows: 5 }),
        ),
        shadeHex(TOP, 0.78),
        TM(),
      );
    if (!flannel)
      add(
        'spine',
        TOR(fem ? 0.062 : 0.072, 0.0135),
        shadeHex(TOP, 0.78),
        TM(0, D.topY - 0.012, -0.004, Math.PI / 2 + 0.2, 0, 0, [1, 0.95, 1.5]),
      );
  }
  if (L.top === 'suit') {
    // the shirt's V, the tie down it, the lapels folded back either side, two buttons and a pocket square
    add(
      'spine',
      strip(
        'vee',
        [
          [0.585, -0.062, 0.062],
          [0.5, -0.05, 0.05],
          [0.27, -0.004, 0.004],
        ],
        0.0045,
      ),
      0xf0eee9,
      TM(),
    );
    add(
      'spine',
      strip(
        'tie',
        [
          [0.565, -0.016, 0.016],
          [0.545, -0.011, 0.011],
          [0.4, -0.024, 0.024],
          [0.3, -0.012, 0.012],
        ],
        0.006,
      ),
      L.tieCol || 0x5a1f2b,
      TM(),
    );
    for (const s of [-1, 1]) {
      const e = (y, a, b) => (s > 0 ? [y, a, b] : [y, -b, -a]);
      add(
        'spine',
        strip(
          'lapel' + s,
          [e(0.572, 0.058, 0.085), e(0.5, 0.046, 0.108), e(0.47, 0.042, 0.088), e(0.262, 0.0, 0.016)],
          0.0075,
        ),
        shadeHex(TOP, 0.84),
        TM(),
      );
    }
    for (const y of [0.24, 0.16])
      add('spine', SPH(0), 0x17181a, TM(...front(y, 0.004), 0, 0, 0, [0.007, 0.007, 0.004]));
    add(
      'spine',
      strip(
        'hanky',
        [
          [0.425, 0.092, 0.118],
          [0.412, 0.09, 0.122],
        ],
        0.009,
      ),
      0xf0eee9,
      TM(),
    );
  }
  // on duty: a leather belt with a holster and pouches, a badge, a radio on the shoulder
  if (L.duty) {
    const LE = KD.leather,
      bx = (k) =>
        geo('bod:kit', () =>
          BOD_loft(
            [
              [1, 0.9, 1, 1],
              [0.85, 1, 1, 1],
              [-0.85, 1, 1, 1],
              [-1, 0.9, 1, 1],
            ],
            { sub: 1, n: 16, p: 7 },
          ),
        );
    add(
      'spine',
      geo('bod:belt' + B, () => BOD_torso(D, fem, 0.02, 0.03, 0.078, { rows: 3 })),
      0x141416,
      TM(),
      LE,
    );
    for (const [a, w, h, c] of [
      [-1.62, 0.03, 0.05, 0x141416],
      [-0.95, 0.018, 0.026, 0x1a1a1d],
      [0.9, 0.02, 0.026, 0x1a1a1d],
      [1.5, 0.018, 0.036, 0x101012],
      [2.3, 0.02, 0.03, 0x1a1a1d],
    ]) {
      const [x, y, z] = onTorso(h > 0.045 ? 0.02 : 0.05, a, 0.03);
      add('spine', bx(), c, TM(x, y, z, 0, a, 0, [w, h, 0.014]), LE);
    }
    add('spine', bx(), 0xb9bcc2, TM(...front(0.055, 0.017), 0, 0, 0, [0.024, 0.018, 0.004]), KD.metal);
    const [x, y, z] = onTorso(0.425, 0.55, loose + 0.003);
    add('spine', SPH(0), 0xd8b65c, TM(x, y, z, 0, 0.45, 0, [0.017, 0.022, 0.005]), LE);
    add('spine', bx(), 0x141416, TM(-0.1, 0.5, 0.1, -0.5, -0.3, 0, [0.014, 0.024, 0.01]), LE);
  }
  // bands that shine in headlights
  if (L.bands)
    for (const y of [0.14, 0.36])
      for (const [h, c] of [
        [0.026, 0xd8e04a],
        [0.011, 0xe8eaec],
      ])
        add(
          'spine',
          geo(`bod:band${B}${y}${h}`, () =>
            BOD_torso(D, fem, loose + (h > 0.02 ? 0.003 : 0.0045), y - h, y + h, { rows: 3 }),
          ),
          c,
          TM(),
        );
  // neck, jewellery
  // a real neck is most of the jaw's width and runs up into the skull behind the jaw, so no gap shows under it
  add('spine', BOD_neck(fem), SKIN, TM());
  bags.spine.solid[bags.spine.solid.length - 1].neck = true;
  if (L.jewel === 'chain' || L.jewel === 'both' || L.jewel === 'diamond') {
    const dia = L.jewel === 'diamond';
    const over = sleeveless ? 0.001 : loose + 0.002,
      py = D.topY - 0.017 - 0.088;
    add('spine', BOD_chain(B, over, 0.1, dia ? 0.0048 : 0.0042), dia ? 0xdff0f6 : GOLD_C, TM(), KD.metal);
    if (dia)
      add(
        'spine',
        geo('oct', () => new THREE.OctahedronGeometry(1)),
        0xffffff,
        TM(...onTorso(py - 0.014, 0, over + 0.007), 0, 0, 0, [0.013, 0.017, 0.007]),
        KD.metal,
      );
    else
      add(
        'spine',
        CYL(),
        GOLD_C,
        TM(...onTorso(py - 0.011, 0, over + 0.004), Math.PI / 2, 0, 0, [0.0115, 0.003, 0.0125]),
        KD.metal,
      );
  }

  /* hips and legs */
  let waist = 0.03;
  if (!dress) {
    const swim = L.bottom === 'swim';
    // trousers reach the waist, but stop just under a long top so they never poke through it
    waist = swim ? 0.06 : shirt0 + 0.03;
    if (L.bottom === 'skirt') {
      const yb = -0.36,
        rt = tp(0.1) + 0.02,
        rb = 0.25;
      const sk = lathe(
          (y) => rt + (rb - rt) * Math.pow(Math.max(0, (0.1 - y) / (0.1 - yb)), 1.2),
          yb,
          0.1,
          10,
          zs + 0.1,
          false,
        ),
        sp = sk.attributes.position;
      // the waistband goes round whatever is tucked into it, wherever the body is fuller than a plain cone
      for (let k = 0; k < sp.count; k++) {
        const y = sp.getY(k);
        if (y < -0.2) continue;
        const x = sp.getX(k),
          z = sp.getZ(k),
          [bx, bz] = BOD_at(D, fem, Math.max(y, -0.04), Math.atan2(x, z / (zs + 0.1)), loose + 0.02),
          m = Math.max(1, Math.hypot(bx, bz) / (Math.hypot(x, z) || 1)),
          f = 1 + (m - 1) * sstep(-0.2, -0.06, y);
        sp.setXYZ(k, x * f, y, z * f);
      }
      add('skirt', sk, BOT, TM());
      add('skirt', TOR(rb, 0.006), shadeHex(BOT, 0.75), TM(0, yb, 0, Math.PI / 2, 0, 0, [1, zs + 0.1, 1]));
    }
  } else {
    const long = L.top === 'gown';
    // the skirt starts a little above the bodice's hem and hugs it, so no gap shows at the waist
    const yb = long ? -0.9 : -0.44,
      yt = 0.23,
      rb = long ? 0.36 : 0.28,
      rt = tp(yt) + 0.026; // wider than the bodice
    add(
      'skirt',
      lathe(
        (y) => rt + (rb - rt) * Math.pow(Math.max(0, (yt - y) / (yt - yb)), 1.3),
        yb,
        yt,
        16,
        zs + 0.1,
        false,
      ),
      TOP,
      TM(),
      TK,
      null,
      TE,
    );
    add('skirt', TOR(rb, 0.007), shadeHex(TOP, 0.75), TM(0, yb, 0, Math.PI / 2, 0, 0, [1, zs + 0.1, 1]));
  }
  for (const [k, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const th = 'thigh' + k,
      sh = 'shin' + k;
    const pantsTop = !dress && L.bottom !== 'skirt' && L.bottom !== 'swim';
    if (fullLeg) {
      // jeans follow the leg, smart trousers and cargo pants hang straighter
      const st = L.bottom === 'jeans' ? 0.62 : 0.8,
        e = L.bottom === 'cargo' ? 0.013 : 0.008;
      add(
        'hips',
        BOD_leg(
          B,
          s,
          `${L.bottom}${waist}`,
          waist,
          -0.88,
          (y) => e + 0.007 * BOD_st(-0.05, -0.45, y) - 0.006 * BOD_st(-0.45, -0.88, y),
          { straight: st, hem: true },
        ),
        BOT,
        TM(),
        BK,
      );
      if (L.bottom === 'cargo')
        for (const [y, h] of [
          [-0.23, 0.062],
          [-0.175, 0.016],
        ])
          add(
            th,
            geo('bod:pocket', () =>
              BOD_loft(
                [
                  [1, 0.9, 1, 1],
                  [0.9, 1, 1, 1],
                  [-0.9, 1, 1, 1],
                  [-1, 0.9, 1, 1],
                ],
                { sub: 1, n: 16, p: 6 },
              ),
            ),
            shadeHex(BOT, h < 0.02 ? 0.8 : 0.88),
            TM(s * (0.079 + (h < 0.02 ? 0.004 : 0)), y, 0, 0, 0, s * 0.06, [0.016, h, 0.052]),
          );
    } else {
      // shorts, trunks, or what is worn under a skirt, over a bare leg
      const y1 = pantsTop ? -0.3 : L.bottom === 'swim' && !dress ? -0.2 : -0.13,
        d1 = y1 < -0.15 ? 0.024 : 0.006;
      add(
        'hips',
        BOD_leg(B, s, `s${waist}${y1}`, waist, y1, (y) => 0.007 + (d1 - 0.007) * BOD_st(-0.04, y1, y), {
          hem: true,
        }),
        dress ? TOP : BOT,
        TM(),
        dress ? TK : BK,
      );
      add(
        'hips',
        BOD_leg(B, s, 'bare' + y1, y1 + 0.09, -0.892, () => 0),
        SKIN,
        TM(),
      );
    }
    // feet hang below the shin; the ground is 8 cm under the ankle
    const gy = -RIG.shin - 0.08,
      LE = KD.leather,
      fk = fem ? 0.92 : 1,
      F = (y, z = 0) => TM(s * 0.004, gy + y, z, 0, s * 0.1, 0, [fk, 1, fk * 1.17]); // (a foot is 15% of the height)
    if (L.shoes === 'sandals' || L.shoes === 'bare') {
      const y0 = L.shoes === 'bare' ? 0.012 : 0.026;
      add(sh, BOD_shoe('foot'), SKIN, F(y0));
      for (let t = 0; t < 5; t++)
        add(
          sh,
          SPH(0),
          SKIN,
          F(y0, 0).multiply(
            TM(s * (-0.026 + t * 0.0135), 0.004, 0.147 - t * t * 0.0022, 0, 0, 0, [
              t ? 0.0068 : 0.0105,
              t ? 0.008 : 0.0105,
              0.014,
            ]),
          ),
        );
      if (L.shoes === 'sandals') {
        add(sh, BOD_sole('foot', 0.022, 0.007), 0x4a3526, F(0.011, 0.004), LE);
        for (const [z, r, ry] of [
          [0.09, 0.042, 0],
          [0.0, 0.036, 0],
        ])
          add(
            sh,
            TOR(r, 0.0055, Math.PI),
            SHOE,
            F(y0 - 0.004, z).multiply(TM(0, 0, 0, -0.25, ry, 0, [1, z ? 0.92 : 2.05, 1.6])),
            LE,
          );
      }
    } else if (L.shoes === 'boots') {
      add(sh, BOD_shoe('boots'), SHOE, F(0.026), LE);
      add(sh, BOD_sole('boots', 0.03, 0.004), 0x1c1815, F(0.015), LE);
      add(
        sh,
        geo('bod:shaft', () =>
          BOD_loft(
            [
              [0.17, 0.05, 0.053, 0.056],
              [0.1, 0.049, 0.051, 0.054],
              [0, 0.045, 0.05, 0.05],
              [-0.04, 0.042, 0.046, 0.05],
            ],
            { n: 14 },
          ),
        ),
        SHOE,
        TM(0, -RIG.shin + 0.045, 0, 0, 0, 0, [fk, 1, fk]),
        LE,
      );
      for (let k = 0; k < 4; k++)
        add(
          sh,
          CAPG(0.003, 0.03),
          0x15110f,
          F(0.1 - k * 0.012, 0.03 + k * 0.018).multiply(TM(0.015, 0.006, 0, 0.6, 0, -Math.PI / 2)),
        );
    } else if (L.shoes === 'loafers') {
      add(sh, BOD_limb(B, 'ankle'), fullLeg ? 0x16171a : SKIN, TM());
      add(sh, BOD_shoe('loafers'), SHOE, F(0.013), LE);
      add(sh, BOD_sole('loafers', 0.014, 0.003), 0x17110d, F(0.007), LE);
      add(
        sh,
        TOR(0.036, 0.0045, Math.PI),
        shadeHex(SHOE, 0.75),
        F(0.014, 0.055).multiply(TM(0, 0, 0, -0.35, 0, 0, [1.08, 1.32, 2])),
        LE,
      );
    } else {
      // sneakers: a white rubber sole, a sock, laces across the tongue and a flash down the side
      add(sh, BOD_limb(B, 'ankle'), 0xe9e7e2, TM());
      add(sh, BOD_shoe('sneakers'), SHOE, F(0.022), LE);
      add(sh, BOD_sole('sneakers', 0.026, 0.005), 0xe6e4df, F(0.013), LE);
      const pale = new THREE.Color(SHOE).getHSL({}).l > 0.6;
      for (let k = 0; k < 4; k++)
        add(
          sh,
          CAPG(0.0027, 0.03),
          pale ? 0xd9d7d2 : 0xe9e7e2,
          F(0.0935 - k * 0.0078, 0.03 + k * 0.0135).multiply(TM(0.015, 0.0025, 0, 0.6, 0, -Math.PI / 2)),
        );
      for (const q of [1, -1])
        add(
          sh,
          SPH(0),
          pale ? 0x3a3f46 : 0xe6e4df,
          F(0.056, 0.028).multiply(TM(q * 0.0405, 0, 0, 0.5, q * 0.12, q * -0.16, [0.0025, 0.0075, 0.03])),
          LE,
        );
    }
  }

  /* arms */
  for (const [k, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const up = 'upper' + k,
      fo = 'fore' + k;
    if (longSl) {
      const e = { hoodie: 0.014, jacket: 0.014 }[L.top] || 0.01;
      add(
        up,
        BOD_arm(B, s, 'long' + e, -RIG.up - RIG.fo + 0.006, (y) => e * (1 - 0.25 * BOD_st(-0.3, -0.5, y)), {
          hem: true,
          trunk: loose,
        }),
        TOP,
        TM(),
        TK,
        null,
        TE,
      );
      // a cuff: ribbed on a hoodie or a bomber, a strip of shirt under a suit
      if (L.top === 'suit') add(fo, CYL(), 0xeceae4, TM(0, -RIG.fo, 0, 0, 0, 0, [0.026, 0.02, 0.034]));
      else
        add(
          fo,
          TOR(D.foR - 0.004, 0.0085),
          shadeHex(TOP, 0.8),
          TM(0, -RIG.fo + 0.008, 0, Math.PI / 2, 0, 0, [0.8, 1, 1.5]),
        );
    } else {
      if (shortSl) {
        const y1 = L.top === 'polo' ? -0.13 : -0.155,
          d1 = L.top === 'hawaii' ? 0.021 : 0.015;
        add(
          up,
          BOD_arm(B, s, `short${y1}${d1}`, y1, (y) => 0.009 + (d1 - 0.009) * BOD_st(-0.02, y1, y), {
            hem: true,
            trunk: loose,
          }),
          TOP,
          TM(),
          TK,
          null,
          TE,
        );
        add(
          up,
          BOD_arm(B, s, 'bare' + y1, -RIG.up - RIG.fo + HAND_WRIST, () => 0, {
            from: y1 + 0.05,
          }),
          SKIN,
          TM(),
        );
      } else
        add(
          up,
          BOD_arm(B, s, 'bare', -RIG.up - RIG.fo + HAND_WRIST, () => 0),
          SKIN,
          TM(),
        );
    }
    // the hands (body.js), the palms paler than the backs on dark skin
    add(fo, BOD_hand(B, s), SKIN, TM(), KD.skin, [[lin(PALM), 0.75]]);
    if (SET.quality !== 'low')
      add(fo, BOD_nails(B, s), mixHex(SKIN, 0xf0b0a2, 0.3), TM(), KD.leather, [
        [lin(mixHex(SKIN, 0xf3e6da, 0.7)), 0.8],
      ]);
    if (s < 0 && (L.jewel === 'watch' || L.jewel === 'both')) {
      add(fo, CYL(), GOLD_C, TM(0, -RIG.fo + 0.04, 0, 0, 0, 0, [D.foR + 0.008, 0.025, D.foR + 0.008]));
      add(
        fo,
        CYL(),
        0x1d2f6f,
        TM(0, -RIG.fo + 0.04, D.foR + 0.008, Math.PI / 2, 0, 0, [0.014, 0.006, 0.014]),
      );
    }
  }

  /* head and face */
  P.headC.scale.copy(fem ? BOD_HK.f : BOD_HK.m);
  // no two faces the same width and length (steady for the same person)
  const who =
    (L.skin || 0) * 7 +
    (L.hairCol || 0) * 13 +
    ((L.eyeCol || 0) % 97) +
    String(L.hair).length * 5 +
    ((L.topCol || 0) % 31);
  const vary = (n) => ((who * n) % 11) / 11 - 0.5;
  P.headC.scale.x *= 1 + vary(3) * 0.05;
  P.headC.scale.y *= 1 + vary(5) * 0.035;
  P.headC.position.y = 0.012 + 0.136 * P.headC.scale.y; // the chin stays where the neck is
  const iris = L.eyeCol !== undefined ? L.eyeCol : EYE_COLS[0];
  // dyed hair doesn't dye the brows or the beard: those keep a natural tone when the hair colour isn't one
  const hsl = new THREE.Color(HAIR).getHSL({});
  const BODY_HAIR = hsl.s < 0.3 || (hsl.h > 0.02 && hsl.h < 0.16) ? HAIR : 0x2e2219;
  /* the face is one sculpted piece; brows, lips, nostrils, stubble, freckles, pores and the edge of the hair are
     drawn into its skin (body.js BOD_mat), so they are as fine as the screen is */
  const hd = SET.quality === 'high' ? 2 : SET.quality === 'low' ? 0 : 1,
    bald = L.hair === 'bald',
    code =
      100 +
      (fem ? 100 : 0) +
      (fem ? 0 : { none: 0, stubble: 1, mustache: 2, goatee: 3, full: 4 }[L.beard || 'none'] || 0) * 10 +
      Math.round((vary(7) + 0.5) * 9);
  add(
    'head',
    BOD_head(fem, hd),
    SKIN,
    TM(),
    1 + code / 1000,
    null,
    enc(BODY_HAIR),
    bald ? null : BOD_hairline(fem, hd, L.hair === 'bob' ? 'bangs' : L.hair === 'long' ? 'long' : 'std'),
  );
  BOD_eyes((g, c, m, kind) => add('eyes', g, c, m, kind, null, enc(iris)), fem, SKIN, -0.014);
  // the ears, a little redder than the face, unless long hair or a bob covers them
  if (L.hair !== 'long' && L.hair !== 'bob')
    for (const s of [1, -1]) add('head', BOD_ear(s), mixHex(SKIN, 0xc4604c, 0.14), TM(), KD.skin);
  if (L.beard === 'full') add('head', BOD_beard(), BODY_HAIR, TM(), 2.4);
  if (L.beard === 'mustache' || L.beard === 'goatee' || L.beard === 'full')
    add('head', BOD_tache(), BODY_HAIR, TM(), 2.4);
  buildHair(add, L.hair, HAIR, hatOn);
  if (hatOn) buildHat(add, L.hat, HAT);
  if (L.glasses && L.glasses !== 'none') {
    const armM = (a, b, s) => {
      const A = new V3(s * a.x, a.y, a.z),
        d = new V3(s * b.x, b.y, b.z).sub(A).normalize();
      return new THREE.Matrix4().compose(
        A,
        new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), d),
        _as.set(1, 1, 1),
      );
    };
    const fr = L.glasses === 'aviator' ? GOLD_C : 0x1d1f22;
    for (const s of [1, -1]) {
      const F = faceAt(s * 0.047, -0.012, 0.014, 0.9);
      if (L.glasses === 'round') add('head', TOR(0.034, 0.0045), fr, F);
      else {
        add(
          'head',
          SPH(1),
          0x16181d,
          F.clone().multiply(
            TM(
              0,
              0,
              0,
              0,
              0,
              L.glasses === 'aviator' ? -s * 0.15 : 0,
              L.glasses === 'aviator' ? [0.038, 0.034, 0.008] : [0.042, 0.026, 0.008],
            ),
          ),
        );
        add(
          'head',
          SPH(0),
          0x7d8fa8,
          F.clone().multiply(TM(-s * 0.012, 0.01, 0.007, 0, 0, 0.5, [0.012, 0.004, 0.002])),
          'flat',
        );
      }
      // the arms: from the hinge at the lens's outer edge back over the root of the ear, then down behind it
      // (they were straight rods inside the head, only a dash of them showing by the cheek)
      for (const [a, b] of GLASS_ARM) add('head', CAPG(0.0028, a.distanceTo(b)), fr, armM(a, b, s));
    }
    add(
      'head',
      CAPG(0.0035, 0.028),
      fr,
      faceAt(0, -0.008, 0.014, 0.6)
        .clone()
        .multiply(TM(-0.014, 0, 0, 0, 0, Math.PI / 2)), // the capsule runs towards +x from here: centred on the nose
    );
  }

  /* swap in the new meshes */
  for (const me of P.meshes) {
    me.parent.remove(me);
    me.geometry.dispose();
    if (me.userData.stand) me.userData.stand.dispose();
  }
  P.meshes.length = 0;
  P.skirtM = null;
  const host = {
    hips: P.hips,
    skirt: P.skirtG,
    spine: P.spine,
    head: P.headC,
    eyes: P.eyes,
    thighL: P.legL.g,
    shinL: P.legL.knee,
    thighR: P.legR.g,
    shinR: P.legR.knee,
    upperL: P.armL.g,
    foreL: P.armL.elbow,
    upperR: P.armR.g,
    foreR: P.armR.elbow,
  };
  // the body: one skin on all its joints (body.js); the head, the eyes and a skirt are their own
  const skin = {};
  for (const k in bags)
    if (BOD_J[k] !== undefined && k !== 'head' && bags[k].solid.length) skin[k] = bags[k].solid;
  const bm = BOD_body(P, skin, D);
  bm.castShadow = P.near;
  P.hips.add(bm);
  P.meshes.push(bm);
  for (const k in bags) {
    const b = bags[k],
      h = host[k];
    if (b.solid.length && !skin[k]) {
      const me = new THREE.Mesh(mergeParts(b.solid, true), k === 'skirt' ? BOD_MAT2 : BOD_MAT);
      me.castShadow = k !== 'eyes' && P.near;
      if (k === 'skirt') ((P.skirtM = me), (me.userData.zs = RIG.zs + 0.1));
      if (k === 'eyes') me.visible = P.near;
      h.add(me);
      P.meshes.push(me);
    }
    if (b.flat.length) {
      const me = new THREE.Mesh(mergeParts(b.flat, true), PMAT_FLAT);
      if (k === 'eyes') me.visible = P.near;
      h.add(me);
      P.meshes.push(me);
    }
  }
  for (const a of [P.armL, P.armR])
    HAND_joints(a.s, fem ? 0.9 : 1).forEach(
      (p, i) => (a.hand[i].position.set(...p), a.hand[i].updateMatrix()),
    );
  P.armL.g.position.x = D.shX;
  P.armR.g.position.x = -D.shX;
  P.fk = fem ? 0.92 : 1;
  P.legL.g.position.x = D.legX;
  P.legR.g.position.x = -D.legX;
}

function buildHair(add, style, col, hatOn) {
  const S = HS;
  const H = (g, m = TM(), c = col, k = BOD_KIND.hair) => add('head', g, c, m, k);
  const UP = new V3(0, 1, 0);
  // a tapered tuft: base point, direction, length, radius (and a flattening across x, for a mohawk's fin)
  const spike = (b, d, len, r, fx = 1) => {
    _aq.setFromUnitVectors(UP, d.normalize());
    H(CONE(), new THREE.Matrix4().compose(b, _aq, _as.set(r * fx, len, r)));
  };
  // a point on the top of the head (above the eyes the head is the plain ellipsoid); a runs round from the back
  const onTop = (a, e, k = 1.02) =>
    new V3(Math.sin(a) * Math.cos(e) * S.x * k, Math.sin(e) * S.y * k, -Math.cos(a) * Math.cos(e) * S.z * k);
  // (a parting is a groove in the shell itself)
  const locks = (k) => !hatOn && SET.quality !== 'low' && H(HAIR_locks(k));
  switch (style) {
    case 'bald':
      break;
    case 'buzz':
      H(HAIRSHELL('buzz'));
      break;
    case 'mohawk':
      H(HAIRSHELL('buzz'));
      // a fin of stiff hair along the middle, tallest over the crown, the clumps overlapping into one crest
      if (!hatOn)
        for (let i = 0; i < 13; i++) {
          const t = 0.42 + i * 0.2,
            b = new V3(0, Math.sin(t) * S.y * 1.0, Math.cos(t) * S.z * 1.0);
          spike(
            b,
            b
              .clone()
              .normalize()
              .add(new V3(0, 0.35, -0.25)),
            0.08 - Math.abs(i - 5) * 0.005,
            0.04,
            0.3,
          );
        }
      break;
    case 'spiky':
      // short hair worked into small gelled points over the top, the front ones lifted forward
      H(HAIRSHELL('spiky'));
      locks('spiky');
      if (!hatOn)
        for (const [e, n, len] of [
          [1.38, 1, 0.042],
          [1.12, 5, 0.044],
          [0.85, 7, 0.04],
          [0.62, 5, 0.032],
        ])
          for (let i = 0; i < n; i++) {
            // f: the angle round from the front (onTop's own angle runs from the back)
            const f = n === 1 ? 0 : (e < 0.7 ? 1.1 : 2.2) * (1 - (2 * i) / (n - 1)) + (e % 0.2),
              b = onTop(Math.PI - f, e, 0.99),
              d = b
                .clone()
                .normalize()
                .add(new V3(0, 0.9, Math.cos(f) > 0.3 ? 0.25 : -0.2));
            spike(b, d, len * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.7))), 0.024);
          }
      break;
    case 'quiff':
      // short back and sides, the front swept up and back in one smooth roll
      H(HAIRSHELL('short'));
      locks('short');
      if (!hatOn) {
        H(SPH(1), TM(0, 0.112, 0.082, -0.72, 0, 0, [0.104, 0.024, 0.07]));
        H(SPH(1), TM(0.006, 0.137, 0.028, -0.28, 0, 0.05, [0.1, 0.02, 0.07]));
      }
      break;
    case 'afro':
      H(HAIRSHELL('short')); // under the volume, only its hairline shows
      if (!hatOn) H(AFROG(), TM(0, 0.07, -0.062, 0, 0, 0, [0.19, 0.185, 0.178]), col, 2.5);
      break;
    case 'curly':
      H(HAIRSHELL(hatOn ? 'short' : 'curly'), TM(), col, hatOn ? 2 : 2.5);
      break;
    case 'bob':
      H(HAIRSHELL('bob'));
      locks('bob');
      break;
    case 'long': {
      H(HAIRSHELL('long'));
      locks('long');
      // down over the shoulders and the back
      H(BOD_mane(0.36));
      break;
    }
    case 'ponytail':
      H(HAIRSHELL('tight'));
      locks('tight');
      // gathered at the back of the head in a tie, the tail hanging down the back
      H(TOR(0.022, 0.007), TM(0, 0.058, -0.136, -1.19, 0, 0), 0x1d1f22);
      H(PTAILG(), TM(0, 0.064, -0.132, 0.38, 0, 0));
      break;
    case 'bun':
      H(HAIRSHELL('tight'));
      locks('tight');
      if (!hatOn) {
        H(SPH(1), TM(0, 0.142, -0.085, 0, 0, 0, [0.056, 0.05, 0.056]));
        H(TOR(0.04, 0.008), TM(0, 0.123, -0.07, Math.PI / 2 + 0.7, 0, 0), 0x1d1f22);
      }
      break;
    case 'braids':
      H(HAIRSHELL('tight'));
      locks('tight');
      // two plaits behind the ears, their strands crossing left and right all the way down, tied at the end
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++)
          H(
            SPH(0),
            TM(s * 0.1, -0.035 - i * 0.04, -0.06 - i * 0.005, 0, 0, (i % 2 ? 0.5 : -0.5) * s, [
              0.018 - i * 0.001,
              0.029,
              0.015,
            ]),
          );
        H(SPH(0), TM(s * 0.1, -0.296, -0.093, 0, 0, 0, [0.011, 0.009, 0.011]), 0x1d1f22);
      }
      break;
    default:
      // short: a short crop, the forehead showing, parted on one side and a touch fuller at the front
      H(HAIRSHELL('short'));
      locks('short');
  }
}

// the inside of a helmet, seen from below
const HAT_lining = () =>
  geo('lining', () => {
    const g = new THREE.SphereGeometry(1, 20, 6, 0, Math.PI * 2, 0, Math.PI * 0.6),
      N = g.attributes.normal;
    const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
    for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    return g;
  });
// a chin strap: down in front of either ear and under the jaw, lying on the skin
const HAT_chinstrap = () =>
  geo('chinstrap', () => {
    const out = { pos: [], ao: [], mix: [], idx: [] },
      pts = [],
      n = 24;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1, // one side to the other
        k = Math.abs(t),
        y = Math.max(-0.95, 0.1 - 1.05 * Math.pow(1 - k, 0.72)),
        az = (t < 0 ? -1 : 1) * (1.42 - 0.62 * (1 - k)),
        r = Math.sqrt(Math.max(0, 1 - y * y)),
        p = new V3(...headShape(k < 0.02 ? 0 : Math.sin(az) * r, y, Math.cos(az) * r));
      p.addScaledVector(new V3(p.x, p.y * 0.4, p.z * 0.5).normalize(), 0.003);
      pts.push([p.x, p.y, p.z, 0.0022]);
    }
    BOD_tube(out, pts, 6, new V3(0, 0, 1), 3.4);
    return BOD_shape(out);
  });
function buildHat(add, hat, col) {
  const T = (g, m, c = col, kind = BOD_KIND.cloth) => add('head', g, c, m, kind);
  const band = shadeHex(col, 0.55);
  if (hat === 'cap') {
    T(DOME(0.5), TM(0, 0.035, -0.004, -0.12, 0, 0, [0.15, 0.148, 0.158]));
    T(SPH(1), TM(0, 0.05, 0.158, 0.2, 0, 0, [0.132, 0.013, 0.1]));
    T(SPH(0), TM(0, 0.18, -0.02, 0, 0, 0, 0.012));
  } else if (hat === 'beanie') {
    T(DOME(0.55), TM(0, 0.02, -0.006, -0.15, 0, 0, [0.146, 0.175, 0.155]));
    T(TOR(0.143, 0.02), TM(0, 0.04, -0.012, Math.PI / 2 - 0.15, 0, 0, [1, 1.06, 1]), shadeHex(col, 0.85));
  } else if (hat === 'fedora') {
    T(CYL(), TM(0, 0.17, 0, 0, 0, 0, [0.112, 0.12, 0.122]));
    T(CYL(), TM(0, 0.11, 0, 0, 0, 0, [0.23, 0.012, 0.23]));
    T(CYL(), TM(0, 0.13, 0, 0, 0, 0, [0.124, 0.03, 0.124]), band);
  } else if (hat === 'cowboy') {
    T(CYL(), TM(0, 0.175, 0, 0, 0, 0, [0.118, 0.13, 0.135]));
    T(CYL(), TM(0, 0.11, 0, 0, 0, 0, [0.28, 0.012, 0.24]));
    for (const s of [-1, 1]) T(SPH(1), TM(s * 0.25, 0.13, 0, 0, 0, s * 0.5, [0.05, 0.012, 0.2]));
    T(CYL(), TM(0, 0.125, 0, 0, 0, 0, [0.128, 0.025, 0.142]), band);
  } else if (hat === 'helmet') {
    // (it sits level with the brows, tipped back a touch, so the eyes are clear of the rim)
    const up = TM(0, 0.016, 0.002, -0.075),
      Th = (g, m, c, k) => T(g, up.clone().multiply(m), c, k);
    // a combat helmet: the shell comes down over the ears and the nape, a hair of flare at the rim, a mount for
    // night-vision goggles on the front and a chin strap either side
    Th(DOME(0.6), TM(0, 0.03, -0.008, -0.1, 0, 0, [0.164, 0.158, 0.178]));
    Th(HAT_lining(), TM(0, 0.03, -0.008, -0.1, 0, 0, [0.158, 0.152, 0.172]), 0x24221c);
    Th(TOR(0.156, 0.009), TM(0, -0.016, -0.004, Math.PI / 2 - 0.1, 0, 0, [1, 1.08, 1]), shadeHex(col, 0.8));
    Th(CYL(), TM(0, 0.085, 0.158, 0.32, 0, 0, [0.024, 0.016, 0.014]), 0x1d1f22);
    T(HAT_chinstrap(), TM(), 0x3a3528);
    // and as modern ones are: a rail down either side for lights and a headset, and the rubber band round the
    // crown, with the cover's velcro patch at the back
    for (const s of [-1, 1])
      Th(
        CYL(),
        TM(s * 0.163, 0.018, -0.012, Math.PI / 2 - 0.1, 0, s * 0.14, [0.007, 0.1, 0.012]),
        shadeHex(col, 0.62),
      );
    Th(TOR(0.156, 0.006), TM(0, 0.072, -0.008, Math.PI / 2 - 0.1, 0, 0, [1.02, 1.1, 1]), 0x2b2a22);
    Th(CYL(), TM(0, 0.11, -0.148, -0.75, 0, 0, [0.04, 0.004, 0.028]), shadeHex(col, 0.75));
  } else if (hat === 'lid' || hat === 'openlid') {
    // a motorbike helmet: a hard glossy shell down over the ears and nape, its lining, and either a chin bar with a
    // dark visor shut over the eyes, or an open face with the strap under the jaw
    const full = hat === 'lid',
      cut = (n, ...a) => geo('lid' + n, () => new THREE.SphereGeometry(1, 30, 9, ...a)),
      H = Math.PI / 2,
      m = (k = 1) => TM(0, 0.018, -0.012, 0, 0, 0, [0.157 * k, 0.17 * k, 0.183 * k]),
      hard = BOD_KIND.metal;
    T(cut('top', 0, Math.PI * 2, 0, Math.PI * 0.43), m(), col, hard);
    T(cut('back', H + 1.02, Math.PI * 2 - 2.04, Math.PI * 0.43, Math.PI * 0.3), m(), col, hard);
    T(HAT_lining(), m(0.965), 0x17171a);
    T(TOR(0.118, 0.014), TM(0, -0.1, -0.024, H, 0, 0, [1, 1.12, 1]), 0x131315);
    if (full) {
      T(cut('chin', H - 1.06, 2.12, Math.PI * 0.6, Math.PI * 0.19), TM(0, 0.018, -0.002, 0, 0, 0, [0.158, 0.17, 0.196]), col, hard); // prettier-ignore
      T(cut('visor', H - 1.08, 2.16, Math.PI * 0.39, Math.PI * 0.225), TM(0, 0.018, -0.006, 0, 0, 0, [0.1595, 0.172, 0.192]), 0x0c0f13, BOD_KIND.eye); // prettier-ignore
      for (const s of [-1, 1])
        T(CYL(), TM(s * 0.151, 0.012, 0.05, 0, 0.32 * s, H, [0.02, 0.012, 0.02]), 0x1b1c1f, hard);
      T(SPH(1), TM(0, -0.092, 0.168, 0.25, 0, 0, [0.036, 0.007, 0.012]), 0x0c0d0e);
    } else {
      T(cut('peak', H - 1.04, 2.08, Math.PI * 0.33, Math.PI * 0.1), m(1.03), shadeHex(col, 0.72), hard);
      T(HAT_chinstrap(), TM(), 0x17171a);
    }
    T(
      TOR(0.158, 0.0035),
      TM(0, 0.052, -0.012, H, 0, 0, [1, 1.17, 1]),
      full ? shadeHex(col, 0.55) : 0xb9bec4,
      hard,
    );
  } else if (hat === 'fire') {
    // a firefighter's helmet: the high crown with its comb, the brim swept long and low at the back to shed
    // water off the neck, and the leather front shield
    T(DOME(0.62), TM(0, 0.035, -0.006, -0.06, 0, 0, [0.162, 0.17, 0.182]));
    T(CYL(), TM(0, 0.005, -0.05, -0.2, 0, 0, [0.215, 0.012, 0.27]));
    T(CYL(), TM(0, 0.17, -0.01, Math.PI / 2 - 0.1, 0, 0, [0.014, 0.16, 0.022]), shadeHex(col, 0.85));
    T(CYL(), TM(0, 0.07, 0.17, -0.35, 0, 0, [0.055, 0.008, 0.075]), 0x3a2414);
  } else if (hat === 'sunhat') {
    T(DOME(0.5), TM(0, 0.05, 0, 0, 0, 0, [0.145, 0.13, 0.155]));
    T(CYL(), TM(0, 0.06, 0, 0, 0, 0, [0.3, 0.01, 0.3]));
    T(CYL(), TM(0, 0.075, 0, 0, 0, 0, [0.15, 0.03, 0.16]), 0xf3d2b3);
  }
}

/* animation: mode is idle, walk, run, swim, drive, ride, air, sit, lie; spd is ground speed */
/* walking and running, after real gait data. One stride is two steps; u runs 0..1 through it from this
   leg's heel strike. thW/thR: the thigh's swing (in units of the stride's amplitude, + is forward); knW/knR:
   the knee's bend (radians). A walk keeps the foot down for 60% of the stride: it lands nearly straight, gives
   a little as it takes the weight, and bends most (about 60 degrees) just after toe-off. A run is on the ground
   for under half, lands with the knee already bent, sinks into it, and folds the heel up high behind */
function GAIT_curve(K) {
  // periodic cubic Hermite through the keys (the last key is the first one a stride later)
  const n = K.length - 1,
    m = K.map((_, i) => {
      const a = i === 0 ? [K[n - 1][0] - 1, K[n - 1][1]] : K[i - 1],
        b = i === n ? [K[1][0] + 1, K[1][1]] : K[i + 1];
      return (b[1] - a[1]) / (b[0] - a[0]);
    });
  return (u) => {
    u -= Math.floor(u);
    let i = 1;
    while (i < n && u > K[i][0]) i++;
    const a = K[i - 1],
      b = K[i],
      h = b[0] - a[0],
      t = (u - a[0]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * a[1] +
      (t3 - 2 * t2 + t) * h * m[i - 1] +
      (3 * t2 - 2 * t3) * b[1] +
      (t3 - t2) * h * m[i]
    );
  };
}
const GAIT = {
  thW: GAIT_curve([
    [0, 1],
    [0.3, 0],
    [0.6, -1],
    [0.74, 0.12],
    [0.88, 1.08],
    [1, 1],
  ]),
  knW: GAIT_curve([
    [0, 0.07],
    [0.12, 0.3],
    [0.35, 0.09],
    [0.6, 0.62],
    [0.72, 1.05],
    [0.86, 0.45],
    [0.96, 0.07],
    [1, 0.07],
  ]),
  thR: GAIT_curve([
    [0, 0.9],
    [0.19, -0.05],
    [0.38, -1],
    [0.5, -0.65],
    [0.64, 0.45],
    [0.8, 1.45],
    [0.93, 1.1],
    [1, 0.9],
  ]),
  knR: GAIT_curve([
    [0, 0.35],
    [0.15, 0.72],
    [0.38, 0.4],
    [0.55, 1.35],
    [0.68, 1.85],
    [0.84, 1.05],
    [0.95, 0.45],
    [1, 0.35],
  ]),
};
// one stride's settings, shared by the helpers below (set for each person as they are animated)
const GAIT_S = { j: 0, kr: 1, TO: 0.6, V: 1, X0: 0, fk: 1 },
  GAIT_F = { z: 0, y: 0, phi: 0, toe: 0 }, // a planted foot: its ankle ahead of the hip and above the ground, its pitch (toe up +), its toes
  GAIT_L = { th: 0, kn: 0, an: 0, toe: 0 }; // a leg: thigh forward, knee, ankle (pointed +), toes
function GAIT_kn(u) {
  return Math.max(0.02, lerp(GAIT.knW(u), GAIT.knR(u) * GAIT_S.kr, GAIT_S.j));
}
// a foot on the ground, u into the stride: down on the heel with the toe up, flat, then up off the heel over the ball
// of the foot, the toes bending, and away off their tips. What touches the ground stays where it is on it
function GAIT_plant(u) {
  const S = GAIT_S,
    F = GAIT_F,
    X = S.X0 - S.V * u,
    f = S.fk,
    s = u / S.TO;
  let phi = 0,
    psi = 0;
  if (s < S.s1) phi = S.pH * (1 - sstep(-0.15, 1, s / S.s1)) * 1.06;
  else if (s > S.s2) {
    const t = (s - S.s2) / (1 - S.s2);
    phi = S.pT * t * t * (1.25 - 0.25 * t);
    psi = -0.55 * Math.max(0, -phi - 0.62);
  }
  const c = Math.cos(phi),
    n = Math.sin(phi);
  if (phi >= 0) {
    F.z = X - 0.08 * f + 0.08 * f * c - 0.08 * n;
    F.y = 0.08 * f * n + 0.08 * c;
  } else {
    const ct = Math.cos(psi),
      nt = Math.sin(psi);
    F.z = X + f * (0.175 - 0.075 * ct - 0.1 * c) - 0.018 * nt - 0.062 * n;
    F.y = -f * (0.075 * nt + 0.1 * n) + 0.018 * ct + 0.062 * c;
  }
  F.phi = phi;
  F.toe = psi - phi;
  return F;
}
const GAIT_leg = (kn) => Math.sqrt(RIG.thigh ** 2 + RIG.shin ** 2 + 2 * RIG.thigh * RIG.shin * Math.cos(kn));
// the leg from a hip h up that sets that foot down
function GAIT_ik(F, h) {
  const a = RIG.thigh,
    b = RIG.shin,
    y = h - F.y,
    d = Math.min(Math.hypot(F.z, y), a + b - 0.0004),
    kn = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
  GAIT_L.kn = kn;
  GAIT_L.th = Math.atan2(F.z, y) + Math.atan2(b * Math.sin(kn), a + b * Math.cos(kn));
  GAIT_L.an = GAIT_L.th - kn - F.phi;
  GAIT_L.toe = F.toe;
  return GAIT_L;
}
// how high a foot down at u lets the hip be with the knee bent no less than kn
function GAIT_top(u, kn) {
  const F = GAIT_plant(u),
    l = GAIT_leg(kn);
  return F.y + Math.sqrt(Math.max(0.01, l * l - F.z * F.z));
}
// the settings for a speed v (in the body's own size), the run's share j, the sprint's sp, cad steps a second
function GAIT_set(v, j, sp, cad, fk) {
  const S = GAIT_S,
    w = sstep(0.3, 1.4, v);
  S.j = j;
  S.fk = fk;
  S.kr = lerp(0.9, 1.15, sp);
  S.V = (2 * v) / cad;
  // the part of a stride a foot is down: under two thirds of a walk, and in a run as long as it takes to pass over it
  S.TO = lerp(lerp(0.62, 0.565, sstep(0.5, 2.2, v)), lerp(0.8, 0.98, sstep(2.5, 9, v)) / Math.max(2, S.V), j);
  S.X0 = S.V * lerp(0.25, S.TO * lerp(0.43, 0.42, sp), j);
  S.pH = lerp(lerp(0.08, 0.36, w), lerp(0.16, -0.0, sp), j);
  S.pT = lerp(lerp(-0.55, -1.12, w), lerp(-1.0, -1.1, sp), j);
  S.s1 = lerp(0.17, 0.2, j);
  S.s2 = lerp(0.56, lerp(0.5, 0.4, sp), j);
  // walking: lowest with both feet down, highest over the planted leg
  const mid = 0.08 + GAIT_leg(0.2),
    lo = Math.min(mid - 0.004, GAIT_top(0, 0.1), GAIT_top(S.TO * 0.985, 0.3));
  S.wa = Math.min(0.03, (mid - lo) / 1.81);
  S.wm = lo + 0.81 * S.wa;
  // running: the hips dip over the planted leg and fly between steps, as far as gravity has them fall in that time
  const fl = Math.max(0.02, 0.5 - S.TO),
    tf = (fl * 2) / cad;
  S.rf = (9.81 * tf * tf) / 8;
  S.rd = (4 * S.rf * S.TO) / (fl * Math.PI);
  S.rh = Math.min(0.93, GAIT_top(0, 0.3), GAIT_top(S.TO * 0.985, 0.22));
  return S;
}
// how high the hips are, u into the stride (either leg's: it comes round twice)
function GAIT_hip(u) {
  const S = GAIT_S,
    p = u % 0.5,
    walk = S.wm - S.wa * Math.cos(Math.PI * 4 * (p - 0.05)),
    f = (p - S.TO) / (0.5 - S.TO),
    run = S.j ? S.rh + (p < S.TO ? -S.rd * Math.sin((Math.PI * p) / S.TO) : 4 * f * (1 - f) * S.rf) : 0;
  return lerp(walk, run, S.j);
}
// both ends of the swing, so what is in the air leaves and meets the ground without a jump
function GAIT_ends(E) {
  const S = GAIT_S,
    a = GAIT_ik(GAIT_plant(S.TO), GAIT_hip(S.TO));
  E[0] = a.th;
  E[1] = a.kn;
  E[2] = a.an;
  E[3] = a.toe;
  const b = GAIT_ik(GAIT_plant(0), GAIT_hip(0));
  E[4] = b.th;
  E[5] = b.kn;
  E[6] = b.an;
  E[7] = b.toe;
  return E;
}
const GAIT_E = new Float64Array(8);
// a leg u into its stride: planted, or swinging through
function GAIT_at(u) {
  const S = GAIT_S,
    E = GAIT_E,
    L = GAIT_L;
  if (u < S.TO) return GAIT_ik(GAIT_plant(u), GAIT_hip(u));
  const t = (u - S.TO) / (1 - S.TO),
    c = lerp(GAIT.thW(S.TO), GAIT.thR(S.TO), S.j),
    d = lerp(GAIT.thW(1), GAIT.thR(1), S.j),
    m = (lerp(GAIT.thW(u), GAIT.thR(u), S.j) - c) / (d - c);
  L.th = E[0] + (E[4] - E[0]) * m;
  L.kn = Math.max(0.02, GAIT_kn(u) + lerp(E[1] - GAIT_kn(S.TO), E[5] - GAIT_kn(1), t));
  const mid = lerp(-0.03, 0.22, S.j);
  L.an = lerp(lerp(E[2], mid, sstep(0, 0.45, t)), E[6], sstep(0.6, 1, t));
  L.toe = E[3] * (1 - sstep(0, 0.3, t));
  // it clears the ground by a finger's breadth on the way through, the knee giving a little more where it has to
  const h = GAIT_hip(u),
    q = L.th - L.kn,
    y = h - RIG.thigh * Math.cos(L.th) - RIG.shin * Math.cos(q),
    f = q - L.an,
    n = Math.sin(f),
    b = f + L.toe,
    low = Math.min(
      y - 0.08 * (Math.cos(f) + n * S.fk),
      y - 0.08 * Math.cos(f) + 0.1 * n * S.fk,
      y - 0.062 * Math.cos(f) - 0.018 * Math.cos(b) + (0.1 * n + 0.075 * Math.sin(b)) * S.fk,
    ),
    up = 0.014 * sstep(0, 0.25, t) * sstep(1, 0.75, t) - low;
  if (up > 0) {
    const F = GAIT_F,
      toe = L.toe;
    F.z = RIG.thigh * Math.sin(L.th) + RIG.shin * Math.sin(q);
    F.y = y + up;
    F.phi = f;
    F.toe = toe;
    GAIT_ik(F, h);
  }
  return L;
}
// how high the hips are over a foot flat on the ground, for a thigh swung th forward and a knee bent kn
const GAIT_flat = (th, kn) => RIG.thigh * Math.cos(th) + RIG.shin * Math.cos(kn - th) + 0.08;
// a leg's sideways lean that sets its foot down at x (the feet land near the midline), against the sway sx
// of the body and the tilt ob of the pelvis
function GAIT_fz(x, hx, sx, ob) {
  return Math.asin(clamp((x - hx - sx) / RIG.hipY, -0.3, 0.3)) - ob;
}
// the elbow: walking, nearly straight and bending as the arm comes forward; running, near a right angle,
// closing in front and opening behind
function GAIT_elbow(f, j, sp) {
  return -lerp(0.28 + 0.32 * Math.max(0, f), lerp(1.5, 1.45, sp) + lerp(0.12, 0.35, sp) * f, j);
}

function animPerson(P, dt, mode, spd) {
  const L = P.legL,
    R = P.legR,
    AL = P.armL,
    AR = P.armR;
  const k = 1 - Math.exp(-12 * dt);
  const set = (o, x, z) => {
    o.rotation.x += (x - o.rotation.x) * k;
    if (z !== undefined) o.rotation.z += (z - o.rotation.z) * k;
  };
  HAND_rest(AL, k, mode);
  HAND_rest(AR, k, mode);
  // (a shooter's turned stance, weapons.js WPN_stance, sits on top of whatever the body does: taken off here and put
  // back, a little less of it, at the end)
  P.spine.rotation.y -= P.tw;
  P.spine.rotation.x -= P.rk || 0; // (a shot's shove, on top of the pose: gunmove.js)
  P.head.rotation.x += (P.rk || 0) * 0.7;
  P.head.rotation.y += P.tw;
  let bodyTilt = 0,
    bodyY = 0;
  let ky = k,
    gait = false;
  P.stepHit = false;
  if (mode === 'walk' || mode === 'run') {
    // stride and cadence follow speed as they do in people: a walk takes longer and quicker steps as it speeds
    // up, turns into a jog past about 2.5 m/s and into a sprint above 5. The leg swing is worked out from
    // how far the body travels while a foot is down, so the planted foot stays put instead of sliding
    gait = true;
    const v = Math.max(0.3, spd),
      j = mode === 'run' ? 1 : sstep(2.3, 3.8, v),
      sp = sstep(5, 8, v),
      cad = lerp(1.08 * (1 + 0.6 * Math.min(v, 2.4)), 2.5 + 0.2 * v, j), // steps a second
      TO = GAIT_set(v / (P.root.scale.y || 1), j, sp, cad, P.fk).TO; // the part of a stride a foot is down
    GAIT_ends(GAIT_E);
    const u0 = P.ph / (Math.PI * 2);
    P.ph = (P.ph + dt * Math.PI * cad) % (Math.PI * 2);
    const uL = P.ph / (Math.PI * 2),
      uR = (uL + 0.5) % 1;
    P.stepHit = Math.floor(u0 * 2) !== Math.floor(uL * 2); // a heel has just come down
    P.gw += (1 - P.gw) * Math.min(1, dt * 8);
    const kg = lerp(k, 1, P.gw * P.gw); // on the stride exactly once under way, or the feet would drag
    ky = kg;
    // the hips: the pelvis turns with the swinging leg and the shoulders turn against it; the body sways over
    // the foot it stands on, the free side of the pelvis dips, and the feet land close to the midline
    const c2 = Math.cos(Math.PI * 2 * uL),
      cs = Math.cos(Math.PI * 2 * (uL - TO / 2)),
      rot = lerp(0.06, 0.1, j) * c2,
      sx = lerp(0.022, 0.01, j) * cs,
      ob = lerp(0.045, 0.03, j) * cs,
      w = lerp(0.05, 0.025, j);
    for (const [g, u, s] of [
      [L, uL, 1],
      [R, uR, -1],
    ]) {
      const a = GAIT_at(u),
        fz = GAIT_fz(s * w, g.g.position.x, sx, ob),
        f = g.foot;
      g.g.rotation.x += (-a.th - g.g.rotation.x) * kg;
      g.g.rotation.z += (fz - g.g.rotation.z) * kg;
      g.knee.rotation.x += (a.kn - g.knee.rotation.x) * kg;
      // (the sole stays level across and pointing the way it landed, whatever the pelvis does)
      f.x += (a.an - f.x) * kg;
      f.y += (rot - f.y) * kg;
      f.z += (-fz - ob - f.z) * kg;
      f.toe += (a.toe - f.toe) * kg;
    }
    P.hips.rotation.y += (-rot - P.hips.rotation.y) * kg;
    P.hips.rotation.z += (ob - P.hips.rotation.z) * kg;
    P.spine.rotation.y += (rot * lerp(1.7, 2.2, j) - P.spine.rotation.y) * kg;
    P.spine.rotation.z += (-ob - P.spine.rotation.z) * kg;
    P.body.position.x += (sx - P.body.position.x) * kg;
    // arms swing against the legs, a little more back than forward
    const aA = lerp(0.1 + 0.11 * Math.min(v, 2.4), lerp(0.5, 0.85, sp), j),
      aB = lerp(0.07, 0.04, j),
      fL = Math.cos(Math.PI * 2 * (uL - 0.5));
    AL.g.rotation.x += (aB - aA * fL - AL.g.rotation.x) * kg;
    AR.g.rotation.x += (aB + aA * fL - AR.g.rotation.x) * kg;
    AL.g.rotation.z += (lerp(0.1, 0.14, j) - AL.g.rotation.z) * k;
    AR.g.rotation.z += (-lerp(0.1, 0.14, j) - AR.g.rotation.z) * k;
    AL.elbow.rotation.x += (GAIT_elbow(fL, j, sp) - AL.elbow.rotation.x) * kg;
    AR.elbow.rotation.x += (GAIT_elbow(-fL, j, sp) - AR.elbow.rotation.x) * kg;
    set(P.spine, lerp(0.04 + 0.01 * v, lerp(0.12, 0.2, sp), j));
    bodyY = GAIT_hip(uL) - RIG.hipY;
  } else if (mode === 'crouch') {
    /* crouched low, as anyone keeping out of sight is: the knees well bent, the weight forward over the feet,
       the back bent over them and the hands held ready in front; moving, short careful steps, the hips kept
       low and level (the foot that is down holds them up, so it stays on the ground) */
    const mv = sstep(0.12, 0.6, spd),
      v = Math.min(spd, 2);
    P.ph = (P.ph + dt * Math.PI * (1.3 + v * 0.8) * mv) % (Math.PI * 2);
    const s = Math.sin(P.ph) * mv,
      c = Math.cos(P.ph) * mv,
      thL = 1.12 + s * 0.3,
      thR = 1.12 - s * 0.3,
      knL = 1.66 + Math.max(0, c) * 0.32,
      knR = 1.66 + Math.max(0, -c) * 0.32;
    set(L.g, -thL);
    set(R.g, -thR);
    set(L.knee, knL);
    set(R.knee, knR);
    set(AL.g, -0.42 - s * 0.12, 0.14);
    set(AR.g, -0.42 + s * 0.12, -0.14);
    set(AL.elbow, -0.95);
    set(AR.elbow, -0.95);
    set(P.spine, 0.74);
    bodyY = Math.max(GAIT_flat(thL, knL), GAIT_flat(thR, knR)) - RIG.hipY;
  } else if (mode === 'swim' && spd < 0.9) {
    // treading water, as people really do: upright, the water at the collarbones and the head and neck
    // out, legs kicking slowly in turn and the hands sculling to and fro just under the surface (the crawl
    // pose was used even when still, so you floated face-down with one arm stuck up in the air)
    P.ph += dt * 3.2;
    const s = Math.sin(P.ph),
      c = Math.cos(P.ph);
    set(L.g, -0.45 + s * 0.35);
    set(R.g, -0.45 - s * 0.35);
    set(L.knee, 0.85 + c * 0.3);
    set(R.knee, 0.85 - c * 0.3);
    set(AL.g, -0.55 + s * 0.35, 0.95);
    set(AR.g, -0.55 - s * 0.35, -0.95);
    set(AL.elbow, -0.7);
    set(AR.elbow, -0.7);
    set(P.spine, 0.06);
    bodyTilt = 0.12;
    bodyY = -0.85 + c * 0.03;
  } else if (mode === 'swim') {
    P.ph += dt * 5;
    const s = Math.sin(P.ph);
    set(L.g, s * 0.4);
    set(R.g, -s * 0.4);
    set(L.knee, 0.3);
    set(R.knee, 0.3);
    AL.g.rotation.x = -Math.PI + ((P.ph % (Math.PI * 2)) - Math.PI);
    AR.g.rotation.x = -Math.PI + (((P.ph + Math.PI) % (Math.PI * 2)) - Math.PI);
    AL.g.rotation.z -= AL.g.rotation.z * k; // in from treading water's sculling
    AR.g.rotation.z -= AR.g.rotation.z * k;
    set(AL.elbow, -0.3);
    set(AR.elbow, -0.3);
    set(P.spine, 0);
    bodyTilt = 1.25;
  } else if (mode === 'drive' || mode === 'sit') {
    set(L.g, -1.45);
    set(R.g, -1.45);
    set(L.knee, 1.45);
    set(R.knee, 1.45);
    set(AL.g, mode === 'drive' ? -1.0 : -0.2, 0.15);
    set(AR.g, mode === 'drive' ? -1.0 : -0.2, -0.15);
    set(AL.elbow, mode === 'drive' ? -0.5 : -1.2);
    set(AR.elbow, mode === 'drive' ? -0.5 : -1.2);
    set(P.spine, -0.05);
    bodyY = -0.53; // hips drop onto the seat
  } else if (mode === 'ride') {
    set(L.g, -1.15, 0.25);
    set(R.g, -1.15, -0.25);
    set(L.knee, 1.6);
    set(R.knee, 1.6);
    set(AL.g, -1.25, 0.25);
    set(AR.g, -1.25, -0.25);
    set(AL.elbow, -0.3);
    set(AR.elbow, -0.3);
    set(P.spine, 0.45);
    bodyY = -0.3;
  } else if (mode === 'air') {
    set(L.g, -0.6);
    set(R.g, 0.3);
    set(L.knee, 1.1);
    set(R.knee, 0.6);
    set(AL.g, -0.4, 0.9);
    set(AR.g, -0.4, -0.9);
    set(P.spine, 0.1);
  } else if (mode === 'lie') {
    // on their back: one knee up with the foot flat on the ground, the other leg out straight, the arms flung wide
    // and resting on the ground (nothing goes down through it)
    set(L.g, -0.42, 0.12);
    set(L.knee, 0.95);
    set(R.g, -0.05, -0.2);
    set(R.knee, 0.05);
    set(AL.g, -0.1, 1.15);
    set(AR.g, -0.07, -0.75);
    set(AL.elbow, -0.22);
    set(AR.elbow, -0.12);
    set(P.spine, 0);
    bodyTilt = -Math.PI / 2;
    bodyY = 0.12;
  } else if (mode === 'cheer') {
    P.ph += dt * 8;
    set(AL.g, -2.9 + Math.sin(P.ph) * 0.2, 0.3);
    set(AR.g, -2.9 - Math.sin(P.ph) * 0.2, -0.3);
    set(L.g, 0);
    set(R.g, 0);
    set(L.knee, 0);
    set(R.knee, 0);
    bodyY = Math.abs(Math.sin(P.ph)) * 0.12;
  } else if (mode === 'rope') {
    // fast-roping down from a helicopter: both gloved hands up on the rope in front of the face, one over the
    // other, the rope pinched between the boots, knees a little bent and the body upright
    set(AL.g, -2.8, 0.2);
    set(AR.g, -2.3, -0.2);
    set(AL.elbow, -0.6);
    set(AR.elbow, -0.9);
    set(L.g, -0.32, 0.05);
    set(R.g, -0.2, -0.05);
    set(L.knee, 0.55);
    set(R.knee, 0.4);
    set(P.spine, 0.04);
  } else if (mode === 'hands') {
    // hands up, palms out by the head, shaking a little, leaning back from the gun
    P.ph += dt * 21;
    const sh = Math.sin(P.ph) * 0.035;
    set(AL.g, -2.55 + sh, 0.62);
    set(AR.g, -2.55 - sh, -0.62);
    set(AL.elbow, -1.25);
    set(AR.elbow, -1.25);
    set(L.g, 0);
    set(R.g, 0);
    set(L.knee, 0.06);
    set(R.knee, 0.06);
    set(P.spine, -0.12);
  } else {
    // idle: weight shift and breathing
    P.ph += dt * 1.6;
    set(L.g, 0);
    set(R.g, 0);
    set(L.knee, 0.04);
    set(R.knee, 0.04);
    set(AL.g, Math.sin(P.ph) * 0.03, 0.08);
    set(AR.g, -Math.sin(P.ph) * 0.03, -0.08);
    set(AL.elbow, -0.12);
    set(AR.elbow, -0.12);
    set(P.spine, Math.sin(P.ph) * 0.015);
  }
  // the feet: the stride's own while there is one, otherwise level (body.js), or pointed off the ground
  P.fw += ((gait ? 1 : 0) - P.fw) * (gait ? Math.max(k, P.gw) : k);
  P.point +=
    ((mode === 'swim' ? (spd < 0.9 ? 0.6 : 1) : mode === 'air' || mode === 'rope' ? 0.65 : 0) - P.point) * k;
  // only the bike and lying poses spread the legs sideways: every other pose brings them back
  // together, or they stay splayed after a ride or a fall
  if (mode !== 'ride' && mode !== 'lie' && !gait) {
    L.g.rotation.z -= L.g.rotation.z * k;
    R.g.rotation.z -= R.g.rotation.z * k;
  }
  if (!gait) {
    // the walk's hip turn, sway and shoulder twist settle out in every other pose
    P.gw = 0;
    P.hips.rotation.y -= P.hips.rotation.y * k;
    P.hips.rotation.z -= P.hips.rotation.z * k;
    P.spine.rotation.y -= P.spine.rotation.y * k;
    P.spine.rotation.z -= P.spine.rotation.z * k;
    P.body.position.x -= P.body.position.x * k;
  }
  // (a rider looks up along the road: BK_sit)
  if (P.nod && mode !== 'ride') ((P.nod = false), (P.head.rotation.x = P.head.rotation.z = 0));
  // skirts flare with the legs, eyes blink now and then (and stay shut when knocked out)
  const swing = Math.max(Math.abs(L.g.rotation.x), Math.abs(R.g.rotation.x));
  const lap = (L.g.rotation.x + R.g.rotation.x) / 2,
    seated =
      P.skirtM && Math.abs(lap) > 0.75 && mode !== 'lie' && Math.abs(L.g.rotation.x - R.g.rotation.x) < 0.7;
  if (P.skirtM) SKT_drape(P, seated ? lap : 0);
  P.skirtG.scale.z = seated ? 1 : 1 + Math.min(0.8, swing * 0.9);
  P.blinkT -= dt;
  if (mode === 'lie') P.eyes.scale.y = 0.12;
  else if (P.blinkT < 0) {
    P.eyes.scale.y = Math.max(0.12, Math.abs(P.blinkT + 0.06) / 0.06);
    if (P.blinkT < -0.12) ((P.blinkT = 1.5 + Math.random() * 3.5), (P.eyes.scale.y = 1));
  } else P.eyes.scale.y = 1;
  P.tw = Math.abs(P.tw) < 0.002 ? 0 : P.tw * (1 - 0.6 * k);
  P.spine.rotation.y += P.tw;
  if (P.rk) {
    P.rk = Math.abs(P.rk) < 0.0005 ? 0 : P.rk * (1 - 0.5 * k);
    P.spine.rotation.x += P.rk;
    P.head.rotation.x -= P.rk * 0.7;
  }
  P.head.rotation.y -= P.tw;
  P.body.rotation.x += (bodyTilt - P.body.rotation.x) * k;
  P.body.position.y += (bodyY - P.body.position.y) * ky;
  // lying forward in the water (the crawl): the body tips over round the feet, so slide it back to keep the
  // hips over where you are (it was pushed 0.6 m further forward, the head 2 m ahead: a tiny swimmer far
  // off from the camera)
  if (bodyTilt > 0.6) P.body.position.z = -0.85;
  else P.body.position.z += (0 - P.body.position.z) * k;
}

/* a skirt on somebody sitting down: the cloth turns at the hips, lies along the tops of the thighs and, if it is a long
   one, drops from the knees. lap is how far the thighs are raised (0: standing, the skirt as it was made) */
function SKT_drape(P, lap) {
  const me = P.skirtM,
    U = me.userData;
  if (!lap) {
    if (U.stand && me.geometry !== U.stand) {
      me.geometry.dispose();
      me.geometry = U.stand;
      U.stand = null;
    }
    return;
  }
  const splay = Math.abs(P.legL.g.rotation.z - P.legR.g.rotation.z) / 2,
    shin = (P.legL.knee.rotation.x + P.legR.knee.rotation.x) / 2;
  if (U.stand && Math.abs(U.lap - lap) + Math.abs(U.splay - splay) + Math.abs(U.shin - shin) < 0.12) return;
  if (!U.stand) {
    U.stand = me.geometry;
    me.geometry = U.stand.clone();
  }
  Object.assign(U, { lap, splay, shin });
  const from = U.stand.attributes,
    to = me.geometry.attributes,
    hip = P.legL.g.position.y,
    knee = -P.legL.knee.position.y,
    legX = Math.abs(P.legL.g.position.x),
    N = 48,
    S0 = -0.08,
    DS = 1.2 / N,
    path = [];
  // the line down the middle of it: straight, round the hip, along the thigh, round the knee
  for (let i = 0, y = -S0, z = 0; i <= N; i++) {
    const s = S0 + DS * i,
      t = lap * sstep(-0.07, 0.15, s) + shin * sstep(knee - 0.03, knee + 0.12, s);
    path.push([y, z, t]);
    y -= Math.cos(t) * DS;
    z -= Math.sin(t) * DS;
  }
  // (rounding the hip cuts the corner: this puts it back on the line of the thighs)
  const past = path[Math.round((0.18 - S0) / DS)],
    on = -past[0] * Math.cos(lap) - past[1] * Math.sin(lap),
    offY = -Math.cos(lap) * on - past[0],
    offZ = -Math.sin(lap) * on - past[1];
  for (let i = 0; i < from.position.count; i++) {
    const x = from.position.getX(i),
      y = from.position.getY(i),
      z = from.position.getZ(i),
      s = hip - y;
    if (s <= S0) continue; // (the waist stays where it is)
    const f = clamp((s - S0) / DS, 0, N - 0.001),
      a = path[f | 0],
      b = path[(f | 0) + 1],
      k = f % 1,
      cy = a[0] + (b[0] - a[0]) * k,
      cz = a[1] + (b[1] - a[1]) * k,
      t = a[2] + (b[2] - a[2]) * k,
      r = Math.hypot(x, z / U.zs) || 1e-4,
      cx = x / r,
      sz = z / U.zs / r,
      w = sstep(-0.06, 0.12, s),
      wide = legX + 0.095 + Math.tan(Math.min(0.7, splay)) * clamp(s, 0, knee),
      high = z > 0 ? 0.124 - 0.02 * sstep(0.05, knee, s) : 0.092,
      px = x + (Math.sign(cx) * Math.pow(Math.abs(cx), 0.7) * wide - x) * w,
      pz = z + (Math.sign(sz) * Math.pow(Math.abs(sz), 0.7) * high - z) * w,
      ct = Math.cos(t),
      st = Math.sin(t);
    to.position.setXYZ(i, px, hip + cy + offY * w - pz * st, cz + offZ * w + pz * ct);
    const nx = cx / (r + (wide - r) * w),
      nz = sz / (r * U.zs + (high - r * U.zs) * w),
      nl = Math.hypot(nx, nz) || 1;
    to.normal.setXYZ(i, nx / nl, (-nz / nl) * st, (nz / nl) * ct);
  }
  to.position.needsUpdate = to.normal.needsUpdate = true;
  me.geometry.computeBoundingSphere();
}

/* ---------------- pedestrians ---------------- */
/* People walk the sidewalk loops around the blocks, each at their own pace and distance from the kerb,
   in both directions: some in pairs, some jogging, some glued to their phone. They stop to take a call,
   chat or look at shop windows, wait at crossings until the traffic has a red light, run from danger or
   cower, get knocked down and climb back up. Police officers on foot chase you and walk back to their
   car. All the walking stays on sidewalks and crossings. */
const PEDS = [];
const PED_GROUP = new THREE.Group();
scene.add(PED_GROUP);
const TR_CS = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
]; // inward direction at each loop corner
const TR_PT = { x: 0, z: 0 };
const TR_OPTS = [];
let TR_BLOCKMAP = null,
  TR_hazT = 0;
// share of the usual crowd and traffic out at this hour
function TR_timeFactor() {
  const h = typeof S !== 'undefined' && S.time !== undefined ? S.time : 12;
  return h < 5 || h > 23.5 ? 0.35 : h < 6.5 || h > 22 ? 0.6 : 1;
}
function TR_blockAt(i, j) {
  if (!TR_BLOCKMAP) {
    TR_BLOCKMAP = new Map();
    for (const b of PED_BLOCKS) TR_BLOCKMAP.set(b.i * 1000 + b.j, b);
  }
  return TR_BLOCKMAP.get(i * 1000 + j) || null;
}
function TR_cornersOf(b) {
  return [
    [b.x0, b.z0],
    [b.x1, b.z0],
    [b.x1, b.z1],
    [b.x0, b.z1],
  ];
}
const TR_pedZoneOK = (b) => zone(b.i, b.j) !== 'airport';
// the walking point at loop corner ci for this person (their own distance from the kerb), kept off the fountain
function TR_cornerPt(p, ci) {
  const c = p.corners[ci],
    s = TR_CS[ci];
  let x = c[0] + s[0] * p.ins,
    z = c[1] + s[1] * p.ins;
  if (typeof PARK !== 'undefined' && PARK.fountain) {
    const fp = PARK.fountain.position,
      r = 18.4;
    const dx = x - fp.x,
      dz = z - fp.z,
      d = Math.hypot(dx, dz);
    if (d < r && d > 0.01) {
      x = fp.x + (dx / d) * r;
      z = fp.z + (dz / d) * r;
    }
  }
  TR_PT.x = x;
  TR_PT.z = z;
  return TR_PT;
}
function TR_newPed(P, x, z, b, o) {
  const p = Object.assign(
    {
      P,
      x,
      z,
      y: groundAt(x, z),
      vy: 0,
      b,
      corners: TR_cornersOf(b),
      ci: 0,
      dir: 1,
      h: 0,
      spd: rand(1.1, 1.6),
      state: 'walk',
      t: 0,
      idleT: rand(8, 30),
      vx: 0,
      vz: 0,
      hp: 100,
    },
    o,
  );
  TR_pedInit(p);
  P.root.position.set(p.x, p.y, p.z);
  PED_GROUP.add(P.root);
  PEDS.push(p);
  return p;
}
// people made elsewhere (carjacked drivers, officers) get the extra fields lazily
function TR_pedInit(p) {
  if (p.dir === undefined) p.dir = 1;
  if (p.ins === undefined) p.ins = rand(-0.6, 1.2);
  if (!p.kind) p.kind = 'walk';
  p.pw = 0;
  p.pk = null;
  p.ls = null;
  p.seed = Math.random() * 10;
  p.thx = p.x;
  p.thz = p.z;
  p.noCross = 0;
}
function spawnPed(fx, fz) {
  // pick a sidewalk loop near the focus point, but not right on top of it, and out of sight when close
  const near = PED_BLOCKS.filter((b) => {
    const d = Math.hypot((b.x0 + b.x1) / 2 - fx, (b.z0 + b.z1) / 2 - fz);
    return d < 125 && TR_pedZoneOK(b);
  });
  if (!near.length) return;
  const b = pick(near);
  const zn = zone(b.i, b.j);
  if ((zn === 'industrial' || zn === 'suburb') && Math.random() < 0.45) return;
  const corners = TR_cornersOf(b);
  const ci = randi(0, 3),
    nc = (ci + 1) % 4,
    t = Math.random();
  const x = lerp(corners[ci][0], corners[nc][0], t),
    z = lerp(corners[ci][1], corners[nc][1], t);
  const dd = Math.hypot(x - fx, z - fz);
  if (dd < 30) return;
  if (dd < 90 && typeof TR_inView === 'function' && TR_inView(x, z, 0.35)) return;
  const dir = Math.random() < 0.5 ? 1 : -1;
  const r = Math.random();
  const o = { dir, ci: dir > 0 ? nc : ci };
  if (r < 0.1) Object.assign(o, { kind: 'jog', spd: rand(2.6, 3.3) });
  else if (r < 0.22) Object.assign(o, { kind: 'text', spd: rand(0.85, 1.1) });
  else if (r < 0.3) Object.assign(o, { kind: 'slow', spd: rand(0.7, 0.95) });
  const p = TR_newPed(makePerson(randomLook()), x, z, b, o);
  p.h = Math.atan2(corners[p.ci][0] - x, corners[p.ci][1] - z);
  // some people walk in pairs
  if (p.kind === 'walk' && Math.random() < 0.2 && PEDS.length < Q().peds) {
    const q = TR_newPed(makePerson(randomLook()), x, z, b, {
      dir,
      ci: p.ci,
      spd: p.spd,
      ins: p.ins < 0.3 ? p.ins + 0.75 : p.ins - 0.75,
      lead: p,
      h: p.h,
    });
    q.x -= Math.sin(p.h) * 0.3;
    q.z -= Math.cos(p.h) * 0.3;
    p.buddy = q;
  }
}
function removePed(i) {
  const p = PEDS[i];
  p.gone = true;
  PED_GROUP.remove(p.P.root);
  disposePerson(p.P);
  PEDS.splice(i, 1);
}

/* ---- poses layered over the base animation ---- */
/* What people hold, in the right hand as it closes on it: a phone at the ear or out in front, an umbrella's
   handle, a fire crew's branch. HOLD_slab is for something flat in the palm: T its middle, N the way its face
   looks, L its long way up, all in the spine's space */
const HOLD = { T: new V3(), N: new V3(), L: new V3(), K: new V3(), A: new V3(), H: new V3(), pole: new V3() },
  HOLD_TILT = 0.45; // how far a phone lies over from square across the palm
function HOLD_slab(arm, w, g) {
  const I = HOLD,
    c = Math.cos(HOLD_TILT),
    s = Math.sin(HOLD_TILT);
  I.N.normalize();
  I.L.addScaledVector(I.N, -I.L.dot(I.N)).normalize();
  I.K.crossVectors(I.N, I.L);
  I.A.copy(I.L).multiplyScalar(c).addScaledVector(I.K, -s);
  I.H.copy(I.K).multiplyScalar(c).addScaledVector(I.L, s);
  HAND_hold(arm, I.T, I.A, I.H, I.pole, w, g);
}
// the line off the back of the branch: down behind the one holding it and away along the ground
const TR_LINE_GEO = () =>
    geo('fireline', () => {
      const c = new THREE.CatmullRomCurve3(
        [
          [0, 0, -0.12],
          [-0.01, -0.03, -0.3],
          [-0.05, -0.3, -0.62],
          [-0.12, -0.72, -0.86],
          [-0.2, -0.985, -1.25],
          [-0.3, -1.0, -2.1],
        ].map((a) => new V3(...a)),
      );
      return new THREE.TubeGeometry(c, 22, 0.031, 8);
    }),
  TR_LINE_MAT = new THREE.MeshStandardMaterial({ color: 0xd9c48f, roughness: 0.85 });
function TR_nozzle(p, on) {
  if (!on && !p.nozM) return;
  if (!p.nozM) {
    p.nozM = new THREE.Mesh(GUN_parts('branch', 1).geo.body, WPN_MAT);
    p.nozM.castShadow = true;
    p.nozM.add(new THREE.Mesh(TR_LINE_GEO(), TR_LINE_MAT));
    p.P.spine.add(p.nozM);
  }
  p.nozM.visible = on;
}
function TR_phone(p, k) {
  if (!k && !p.phoneM) return;
  if (!p.phoneM) {
    const s = p.P.armR.s;
    p.phoneM = new THREE.Mesh(GUN_parts('phone', 1).geo.body, WPN_MAT);
    p.phoneM.position.set(-s * 0.0205, -0.088, 0.004);
    p.phoneM.rotation.x = HOLD_TILT;
    p.P.armR.hand[0].add(p.phoneM);
  }
  p.phoneM.visible = !!k;
  if (k) p.phoneM.geometry = GUN_parts(k === 'text' ? 'phoneLit' : 'phone', 1).geo.body;
}
function TR_mix(o, x, z, w) {
  o.rotation.x += (x - o.rotation.x) * w;
  if (z !== null) o.rotation.z += (z - o.rotation.z) * w;
}
// bend both legs so the feet stay planted with the hips at height hy and hz forward of the feet
function TR_legIK(P, hy, hz, w) {
  const t = RIG.thigh,
    s = RIG.shin,
    ay = 0.08;
  const dy = hy - ay,
    dz = -hz;
  const D = clamp(Math.hypot(dy, dz), 0.12, t + s - 0.001);
  const phi = Math.atan2(dz, dy);
  const al = Math.acos(clamp((t * t + D * D - s * s) / (2 * t * D), -1, 1));
  const be = Math.acos(clamp((t * t + s * s - D * D) / (2 * t * s), -1, 1));
  TR_mix(P.legL.g, -(phi + al), null, w);
  TR_mix(P.legR.g, -(phi + al), null, w);
  TR_mix(P.legL.knee, Math.PI - be, null, w);
  TR_mix(P.legR.knee, Math.PI - be, null, w);
  P.body.position.y += (hy - RIG.hipY - P.body.position.y) * w;
  P.body.position.z += (hz - P.body.position.z) * w;
}
function TR_pose(p, dt, mode, spd, kind) {
  const P = p.P;
  animPerson(P, dt, mode, spd);
  if (kind) {
    if (kind !== p.pk && p.pw > 0.05 && p.pk) p.pw = Math.max(0, p.pw - dt * 6);
    else {
      p.pk = kind;
      p.pw = Math.min(1, p.pw + dt * 4);
    }
  } else p.pw = Math.max(0, p.pw - dt * 4);
  if (p.pw <= 0) {
    if (p.pk) {
      P.head.rotation.set(0, 0, 0);
      p.pk = null;
    }
    return;
  }
  const w = p.pw,
    k = p.pk,
    t = p.t + p.seed;
  const AL = P.armL,
    AR = P.armR;
  let hx = 0,
    hy = 0;
  TR_phone(p, w > 0.45 && (k === 'phone' || k === 'text') ? k : null);
  TR_nozzle(p, k === 'hose' && w > 0.5);
  if (k === 'umbrella') {
    // the right hand up in front of the chest, the shaft held upright with the canopy over the head
    HOLD.T.set(-0.085, RIG.shY - 0.15, 0.24);
    HAND_hold(AR, HOLD.T, HOLD.A.set(0.08, 1, -0.12), null, HOLD.pole.set(-0.35, -1, -0.1), w, 0.95);
  } else if (k === 'phone') {
    // at the ear, its foot by the corner of the mouth; it goes where the head goes
    const I = HOLD,
      H = P.head;
    H.updateMatrix();
    I.T.set(-0.099, RIG.headUp - 0.062, 0.022).applyMatrix4(H.matrix);
    I.N.set(1, -0.05, -0.22).transformDirection(H.matrix);
    I.L.set(0, 0.86, -0.5).transformDirection(H.matrix);
    I.pole.set(-0.42, -1, 0.35);
    HOLD_slab(AR, w, 0.5);
    hx = 0.06;
    hy = 0.12 + Math.sin(t * 0.6) * 0.12;
  } else if (k === 'text') {
    // out in front at the breastbone, its face turned up to theirs; the other hand hangs
    const I = HOLD;
    I.T.set(-0.045, RIG.shY - 0.1, 0.3);
    I.N.set(0.04, RIG.neckY + RIG.headUp, 0.06).sub(I.T);
    I.L.set(0.05, 0.7, 0.7);
    I.pole.set(-0.4, -1, -0.15);
    HOLD_slab(AR, w, 0.45);
    hx = 0.42;
  } else if (k === 'chat') {
    const a = Math.sin(t * 2.3) * 0.5 + Math.sin(t * 3.7) * 0.25;
    const talk = Math.sin(t * 0.35) > 0; // take turns talking
    TR_mix(AR.g, talk ? -0.45 + a * 0.35 : 0.05, -0.18, w);
    TR_mix(AR.elbow, talk ? -1.2 + a * 0.3 : -0.2, null, w);
    TR_mix(AL.g, talk ? -0.15 : 0.02, 0.12, w);
    hx = Math.sin(t * 1.7) * 0.06;
    hy = Math.sin(t * 0.45) * 0.1;
  } else if (k === 'look') {
    // window shopping, hands behind the back
    TR_mix(AL.g, 0.38, 0.12, w);
    TR_mix(AR.g, 0.38, -0.12, w);
    TR_mix(AL.elbow, -0.7, null, w);
    TR_mix(AR.elbow, -0.7, null, w);
    hy = Math.sin(t * 0.5) * 0.45;
    hx = 0.08;
  } else if (k === 'wait') {
    hy = Math.sin(t * 0.8) * 0.55;
  } else if (k === 'gawk') {
    TR_mix(AL.g, -0.85, 0.3, w);
    TR_mix(AR.g, -0.85, -0.3, w);
    TR_mix(AL.elbow, -2.1, null, w);
    TR_mix(AR.elbow, -2.1, null, w);
    hx = -0.05;
  } else if (k === 'arrest') {
    TR_mix(AR.g, -1.45, -0.1, w);
    TR_mix(AR.elbow, -0.15, null, w);
    TR_mix(AL.g, -0.3, 0.2, w);
  } else if (k === 'fight') {
    // fists up by the face; a punch goes straight out from the shoulder and comes back
    const e = p.punchT >= 0 ? Math.sin(Math.PI * clamp(p.punchT / 0.34, 0, 1)) : 0,
      r = p.punchSide > 0 ? e : 0,
      l = p.punchSide < 0 ? e : 0;
    TR_mix(AR.g, -0.95 - 0.6 * r, 0.35 - 0.25 * r, w);
    TR_mix(AR.elbow, -2.05 + 1.95 * r, null, w);
    TR_mix(AL.g, -0.95 - 0.6 * l, -0.35 + 0.25 * l, w);
    TR_mix(AL.elbow, -2.05 + 1.95 * l, null, w);
    hx = 0.12;
  } else if (k === 'medic') {
    // kneeling at a patient's side: one giving chest compressions (stiff arms, the shoulders rocking over the
    // hands about twice a second), the other bent over them with a hand at their neck and one on their head
    TR_legIK(P, 0.56, -0.34, w);
    if (p.medicK) {
      TR_mix(P.spine, 0.62 + Math.sin(t * 1.7) * 0.04, null, w);
      TR_mix(AL.g, -1.35, -0.1, w);
      TR_mix(AL.elbow, -0.5, null, w);
      TR_mix(AR.g, -1.0 + Math.sin(t * 1.3) * 0.1, 0.3, w);
      TR_mix(AR.elbow, -0.95, null, w);
      hx = 0.45;
    } else {
      const c = Math.max(0, Math.sin(t * 11.5));
      TR_mix(P.spine, 0.72 + c * 0.09, null, w);
      TR_mix(AL.g, -0.95 - c * 0.05, -0.26, w);
      TR_mix(AR.g, -0.95 - c * 0.05, 0.26, w);
      TR_mix(AL.elbow, -0.04, null, w);
      TR_mix(AR.elbow, -0.04, null, w);
      hx = 0.3;
    }
  } else if (k === 'hose') {
    // a firefighter on a hose line: feet braced, leaning into the pull, the nozzle held at the hip in both
    // hands (right on the bail, left forward on the line), playing it a little side to side
    const I = HOLD,
      sw = Math.sin(t * 1.6) * 0.09;
    TR_mix(P.spine, 0.16, null, w);
    I.L.set(sw, 0.02, 1).normalize();
    I.T.set(-0.09, RIG.shY - 0.36, 0.23);
    if (p.nozM) {
      p.nozM.position.copy(I.T);
      p.nozM.quaternion.setFromUnitVectors(I.N.set(0, 0, 1), I.L);
    }
    // (the right round the grip under it, the left over the barrel from the near side)
    I.T.addScaledVector(I.L, -0.054);
    I.T.y -= 0.08;
    HAND_hold(AR, I.T, I.A.set(0, 1, 0.22), null, I.pole.set(-0.5, -1, -0.5), w, 0.95);
    I.T.y += 0.08;
    I.T.addScaledVector(I.L, 0.124);
    HAND_hold(AL, I.T, I.L, I.H.set(-0.93, -0.36, 0), I.pole.set(0.8, -1, -0.1), w, 0.62);
    hx = 0.12;
  } else if (k === 'burn') {
    // on fire: arms thrown up and beating at the flames, out of step with each other, the head jerking about
    const a = Math.sin(t * 13),
      b = Math.sin(t * 10.7 + 1.3);
    TR_mix(AL.g, -2.3 + a * 0.7, 0.45 + b * 0.35, w);
    TR_mix(AR.g, -2.1 - b * 0.7, -0.45 - a * 0.35, w);
    TR_mix(AL.elbow, -1.1 + b * 0.7, null, w);
    TR_mix(AR.elbow, -1.0 + a * 0.7, null, w);
    hx = Math.sin(t * 9) * 0.18;
    hy = Math.sin(t * 6.5) * 0.45;
  } else if (k === 'aimgun') {
    // an officer's two-handed pistol stance, up or down at you (weapons.js)
    const up = p.aimP || 0;
    WPN_twoHands(P, up, w);
    hx = -up * 0.6;
  } else if (k === 'cower') {
    TR_legIK(P, 0.44 + Math.sin(t * 20) * 0.004, -0.14, w);
    TR_mix(AL.g, -2.6, 0.55, w);
    TR_mix(AR.g, -2.6, -0.55, w);
    TR_mix(AL.elbow, -1.9, null, w);
    TR_mix(AR.elbow, -1.9, null, w);
    TR_mix(P.spine, 0.55, null, w);
    hx = 0.4;
  } else if (k === 'getup') {
    hx = RAG_getup(P, clamp(p.t / RAG_upT(p.prone), 0, 1), p.prone);
  }
  P.head.rotation.x = hx * w;
  P.head.rotation.y = hy * w;
}

/* ---- crossings ---- */
function TR_pedCross(p) {
  const b = p.b,
    ci = p.ci;
  const east = ci === 1 || ci === 2,
    south = ci === 2 || ci === 3;
  TR_OPTS.length = 0;
  const hb = TR_blockAt(b.i + (east ? 1 : -1), b.j),
    vb = TR_blockAt(b.i, b.j + (south ? 1 : -1));
  if (hb && TR_pedZoneOK(hb)) TR_OPTS.push(0);
  if (vb && TR_pedZoneOK(vb)) TR_OPTS.push(1);
  if (!TR_OPTS.length) return false;
  const o = pick(TR_OPTS);
  let ax, az, bx, bz, nb, nci, rx, rz;
  if (o === 0) {
    nb = hb;
    const s = east ? 1 : -1;
    const edge = east ? b.x1 + 2 : b.x0 - 2,
      far = east ? nb.x0 - 2 : nb.x1 + 2;
    az = bz = south ? b.z1 + 2 - rand(0.7, 2.3) : b.z0 - 2 + rand(0.7, 2.3);
    ax = edge - s * 0.8;
    bx = far + s * 0.5;
    rx = (edge + far) / 2;
    rz = south ? b.z1 + 2 + HW : b.z0 - 2 - HW;
    nci = east ? (ci === 1 ? 0 : 3) : ci === 0 ? 1 : 2;
  } else {
    nb = vb;
    const s = south ? 1 : -1;
    const edge = south ? b.z1 + 2 : b.z0 - 2,
      far = south ? nb.z0 - 2 : nb.z1 + 2;
    ax = bx = east ? b.x1 + 2 - rand(0.7, 2.3) : b.x0 - 2 + rand(0.7, 2.3);
    az = edge - s * 0.8;
    bz = far + s * 0.5;
    rz = (edge + far) / 2;
    rx = east ? b.x1 + 2 + HW : b.x0 - 2 - HW;
    nci = south ? (ci === 3 ? 0 : 1) : ci === 0 ? 3 : 2;
  }
  const n = nearestNode(rx, rz);
  p.cross = {
    ax,
    az,
    bx,
    bz,
    nb,
    nci,
    ns: o === 0, // crossing a north-south road: safe while north-south traffic has red
    node: n && Math.abs(n.x - rx) < 2 && Math.abs(n.z - rz) < 2 ? n : null,
    road: onRoad((ax + bx) / 2, (az + bz) / 2),
    len: Math.hypot(bx - ax, bz - az),
  };
  p.state = 'waitx';
  p.t = 0;
  return true;
}
function TR_crossSafe(p, now) {
  const c = p.cross;
  if (!c.road) return true;
  const n = c.node;
  if (n && n.nb.length >= 3) {
    // set off only on the walking figure (7 s or more of red left, as the signal shows it), never on the flashing hand
    const need = Math.max(7, (c.len / Math.max(1.3, p.spd * 1.15)) * 0.8);
    // and a beat after it changes, as people react (the signal head has turned by then: it updates twice a second)
    if (lightState(n, c.ns, now - 0.6) !== 'r' || lightState(n, c.ns, now + need) !== 'r') return false;
  }
  // nothing bearing down on the crossing, lights or not
  const mx = (c.ax + c.bx) / 2,
    mz = (c.az + c.bz) / 2;
  for (const v of VEHICLES) {
    const sp = v.speed;
    if (sp < 1.5) continue;
    const dx = mx - v.pos.x,
      dz = mz - v.pos.z,
      d = Math.hypot(dx, dz);
    if (d > 50) continue;
    if (d < 9 || ((dx * v.vel.x + dz * v.vel.z) / (d * sp) > 0.55 && d / sp < 5)) return false;
  }
  return true;
}

/* ---- reacting to danger ---- */
function TR_scare(p, v, tca) {
  p.thx = v ? v.pos.x : p.thx;
  p.thz = v ? v.pos.z : p.thz;
  if (p.lead && !p.lead.gone) p.lead = null;
  if (v && tca < 0.65) {
    // dive out of the way, sideways from the car's path
    const sp = v.speed || 1,
      ux = v.vel.x / sp,
      uz = v.vel.z / sp;
    const side = (p.x - v.pos.x) * -uz + (p.z - v.pos.z) * ux >= 0 ? 1 : -1;
    p.vx = -uz * side * 5.5;
    p.vz = ux * side * 5.5;
    p.state = 'dodge';
  } else if (p.soldier || p.gang || p.mate || (v && EMS_onJob(p))) return;
  // (a soldier, a Viper or an ambulance or fire crew at work only jumps out of the way at the last moment, and
  // never cowers)
  else p.state = Math.random() < 0.55 ? 'flee' : 'cower';
  if (Math.random() < (p.state === 'dodge' ? 0.5 : 0.25))
    PED_voice(p, p.state === 'dodge' ? 'gasp' : 'scream');
  p.t = 0;
}
function TR_pedDanger(p, threats) {
  for (const v of threats) {
    const rx = p.x - v.pos.x,
      rz = p.z - v.pos.z;
    if (rx * rx + rz * rz > 40 * 40 || Math.abs(p.y - v.pos.y) > 3) continue;
    const ux = v.vel.x,
      uz = v.vel.z,
      s2 = ux * ux + uz * uz;
    const tca = (rx * ux + rz * uz) / s2;
    // ordinary traffic watches out for people, so only a really close call makes anyone jump
    const calm = v.ai && v.driver === 'ai' && v.ai.mode === 'traffic';
    if (tca < 0 || tca > (calm ? 0.8 : 1.7)) continue;
    const mx = rx - ux * tca,
      mz = rz - uz * tca;
    if (mx * mx + mz * mz < 2.1 * 2.1) {
      TR_scare(p, v, tca);
      return true;
    }
  }
  return false;
}
// burning cars send everyone nearby running
function TR_pedHazards() {
  for (const v of VEHICLES) {
    if (!(v.burn > 0)) continue;
    for (const p of PEDS) {
      if (p.cop || p.mate || p.state === 'knocked' || p.state === 'flee' || p.state === 'getup') continue;
      if (d2(p.x, p.z, v.pos.x, v.pos.z) < 26 * 26) {
        p.thx = v.pos.x;
        p.thz = v.pos.z;
        if (Math.random() < 0.2) PED_voice(p, 'scream');
        p.state = 'flee';
        p.t = 0;
      }
    }
  }
}
// which way round the loop leads away from the threat
function TR_fleeDir(p) {
  const a = TR_cornerPt(p, p.ci);
  const da = d2(a.x, a.z, p.thx, p.thz);
  const back = (p.ci - p.dir + 4) % 4;
  const b = TR_cornerPt(p, back);
  if (d2(b.x, b.z, p.thx, p.thz) > da + 4) {
    p.dir = -p.dir;
    p.ci = back;
  }
}
// nearest point on the loop (for people who end up off it, like a driver dragged out of a car)
function TR_loopPoint(p) {
  const b = p.b;
  let x = clamp(p.x, b.x0, b.x1),
    z = clamp(p.z, b.z0, b.z1);
  if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) {
    // inside the block: head for the nearest edge
    const e0 = x - b.x0,
      e1 = b.x1 - x,
      e2 = z - b.z0,
      e3 = b.z1 - z;
    const m = Math.min(e0, e1, e2, e3);
    if (m === e0) x = b.x0;
    else if (m === e1) x = b.x1;
    else if (m === e2) z = b.z0;
    else z = b.z1;
  }
  TR_PT.x = x;
  TR_PT.z = z;
  return TR_PT;
}
function TR_offLoop(p) {
  const b = p.b;
  if (!b) return false;
  const inX = p.x > b.x0 - 2.2 && p.x < b.x1 + 2.2,
    inZ = p.z > b.z0 - 2.2 && p.z < b.z1 + 2.2;
  const onEdge =
    inX &&
    inZ &&
    (Math.abs(p.x - b.x0) < 2.2 ||
      Math.abs(p.x - b.x1) < 2.2 ||
      Math.abs(p.z - b.z0) < 2.2 ||
      Math.abs(p.z - b.z1) < 2.2);
  return !onEdge;
}

function updatePeds(dt, fx, fz, threats) {
  const now = typeof T === 'number' ? T : 0;
  // fewer people out late at night, and they hurry in the rain
  const want = Math.round(Q().peds * TR_timeFactor());
  const wet = WEATHER.wet,
    umbOn = WEATHER.rain > 0.25,
    splash = wet > 0.45;
  if (PEDS.length < want && Math.random() < 0.3) spawnPed(fx, fz);
  if ((TR_hazT -= dt) <= 0) {
    TR_hazT = 0.5;
    TR_pedHazards();
  }
  const plFoot = typeof PL !== 'undefined' && PL.state === 'foot' && !PL.indoor;
  RAG_many.was = RAG_many.n;
  RAG_many.n = 0;
  for (let i = PEDS.length - 1; i >= 0; i--) {
    const p = PEDS[i];
    if (p.pw === undefined) TR_pedInit(p);
    // (gunfire, a crash or a fire sends your partner nowhere: they only ever fall down and get up again)
    if (p.mate && p.state !== 'knocked' && p.state !== 'getup' && p.state !== 'dodge') p.state = 'mate';
    const dd = d2(p.x, p.z, fx, fz);
    // keep the crowd around you: people far behind you quietly go home
    const gone =
      (dd > 140 * 140 &&
        !p.cop &&
        !p.mate && // (your partner: crew.js DUO_update)
        !p.gang && // (a street crew comes and goes with its corner: fort.js GANG_update)
        !p.vig && // (nor does a suspect on the run: missions.js updateVIG)
        !p.mug && // (nor a mugger or their victim: fort.js MUG)
        (dd > 230 * 230 || ((i + pedPhase) % 8 === 0 && !TR_inView(p.x, p.z, 0.2)))) ||
      // a fallen officer or gang member taken away once they have lain 40 s out of your sight (they stayed for
      // as long as you were about: a long fight left dozens lying round you)
      (p.dead &&
        (p.cop || p.gang) &&
        (p.deadT = (p.deadT || 0) + dt) > 40 &&
        (i + pedPhase) % 8 === 0 &&
        !TR_inView(p.x, p.z, 0.2));
    if (gone || dd > 400 * 400) {
      removePed(i);
      continue;
    }
    p.t += dt;
    if (p.state !== p.ls) {
      // entering a new state (also when other code sets one)
      if (p.state === 'flee') {
        if (p.ls === null || p.thx === undefined) {
          p.thx = fx;
          p.thz = fz;
        }
        p.fleeSpd = rand(4.2, 5.6);
        p.fleeT = rand(6, 10);
        if (!TR_offLoop(p)) TR_fleeDir(p);
      } else if (p.state === 'cower') p.cowerT = rand(2.5, 5);
      p.ls = p.state;
    }
    if (p.climb && CLB_ped(p, dt)) continue; // (getting out of a car: doors.js)
    let mode = 'idle',
      spd = 0,
      pose = null,
      tx,
      tz;
    const st = p.state;
    if (st === 'knocked') {
      // let go of: a falling body (ragdoll.js) until they are down, and then until they come round
      const P = p.P;
      if (!P.rag || p.kick) {
        const o = {
          vx: p.vx,
          vy: p.vy,
          vz: p.vz,
          how: p.kick || 'fall',
          at: p.at,
          spin: p.spin,
          limp: p.dead,
        };
        p.kick = p.at = null;
        if (P.rag) RAG_shove(P, o);
        else {
          P.root.position.set(p.x, p.y, p.z);
          P.root.rotation.y = p.h;
          RAG_start(P, o);
        }
      }
      const R = RAG_step(P, dt);
      p.x = R.px;
      p.y = R.py - 0.11 * R.s;
      p.z = R.pz;
      p.h = R.h;
      if (R.hit > 2.2 && dd < 40 * 40 && typeof sfx === 'function') sfx('thud', Math.sqrt(dd));
      mode = 'rag';
      if (p.t > (p.down || 3.5) && (R.fast < 1.5 || p.t > (p.down || 3.5) + 4)) {
        if (R.sea) {
          if (dd > 30 * 30 || !TR_inView(p.x, p.z, 0.2)) {
            removePed(i);
            continue;
          }
        } else {
          Object.assign(p, RAG_rise(P));
          p.state = p.ls = 'getup';
          p.t = 0;
          p.pw = 1;
          p.pk = pose = 'getup';
          mode = 'idle';
        }
      }
    } else if (st === 'getup') {
      pose = 'getup';
      p.y += (groundAt(p.x, p.z) - p.y) * Math.min(1, dt * 10);
      if (p.t > RAG_upT(p.prone)) {
        p.P.body.rotation.x = 0;
        p.pk = null;
        p.pw = 0;
        p.state = p.mate ? 'mate' : p.soldier ? 'alert' : p.cop ? 'chase' : 'flee';
        p.t = 0;
      }
    } else if (st === 'cower') {
      pose = 'cower';
      const want = Math.atan2(p.thx - p.x, p.thz - p.z);
      p.h += wrapA(want - p.h) * Math.min(1, dt * 5);
      if (p.t > p.cowerT) {
        p.state = d2(p.x, p.z, p.thx, p.thz) < 20 * 20 ? 'flee' : 'walk';
        p.t = 0;
      }
    } else if (st === 'dodge') {
      mode = 'run';
      spd = 5.5;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.h += wrapA(Math.atan2(p.vx, p.vz) - p.h) * Math.min(1, dt * 10);
      if (p.t > 0.5) {
        p.state = p.mate
          ? 'mate'
          : p.soldier
            ? 'alert'
            : p.gang
              ? 'gang'
              : EMS_onJob(p)
                ? 'medic'
                : Math.random() < 0.5
                  ? 'cower'
                  : 'flee';
        p.t = 0;
      }
    } else {
      let faceH = null;
      if (p.soldier) {
        // a soldier at Fort Palmora: on guard, on patrol or fighting (fort.js)
        const o = SOLD_think(p, dt);
        tx = o.tx;
        tz = o.tz;
        spd = o.spd;
        mode = o.mode;
        faceH = o.faceH;
      } else if (p.gang) {
        // one of the Dock Vipers: hanging about on their corner, or after you (fort.js)
        const o = CRW_go(p, GANG_think(p, dt), dt);
        tx = o.tx;
        tz = o.tz;
        spd = o.spd;
        mode = o.mode;
        faceH = o.faceH;
        pose = o.pose;
      } else if (p.mate) {
        // your partner: with you, or getting on with their own day (crew.js)
        const o = CRW_go(p, DUO_think(p, dt), dt);
        tx = o.tx;
        tz = o.tz;
        spd = o.spd;
        mode = o.mode;
        faceH = o.faceH;
        pose = o.pose;
      } else if (p.vend && st === 'vend') {
        // selling from a street food cart, or stopped at one for a bite (carts.js)
        const o = VEND_think(p, dt);
        tx = o.tx;
        tz = o.tz;
        spd = o.spd;
        mode = o.mode;
        faceH = o.faceH;
        pose = o.pose;
      } else if (p.busq && st === 'busq') {
        // waiting at a bus shelter, and getting on when the bus pulls in (bus.js)
        const o = BUS_think(p, dt);
        tx = o.tx;
        tz = o.tz;
        spd = o.spd;
        mode = o.mode;
        faceH = o.faceH;
        pose = o.pose;
      } else if (p.mug && st === 'mug') {
        // a mugging on the pavement: the mugger closing in, the hold-up, the getaway (fort.js)
        const o = MUG_think(p, dt);
        tx = o.tx;
        tz = o.tz;
        spd = o.spd;
        mode = o.mode;
        faceH = o.faceH;
        pose = o.pose;
      } else if (st === 'fight') {
        // squared up to you after you hit them: in close with their guard up, throwing punches when in reach.
        // They give it up when you pull a gun, get in a car, get away, or after a while
        const pd = Math.hypot(fx - p.x, fz - p.z),
          armed = typeof WPN !== 'undefined' && WPN.cur && !WPN_DEFS[WPN.cur].thrown;
        pose = 'fight';
        faceH = Math.atan2(fx - p.x, fz - p.z);
        if (!plFoot || armed || pd > 20 || p.t > 15) {
          p.state = 'flee';
          p.thx = fx;
          p.thz = fz;
          p.t = 0;
        } else if (pd > 1.0) {
          tx = fx;
          tz = fz;
          spd = pd > 3 ? 4.4 : 1.7;
          mode = spd > 3 ? 'run' : 'walk';
        } else if ((p.punchCD = (p.punchCD || 0.5) - dt) <= 0 && !(p.punchT >= 0)) {
          p.punchCD = rand(0.75, 1.3);
          p.punchT = 0;
          p.punchSide = -(p.punchSide || 1);
        }
        if (p.punchT >= 0) {
          const was = p.punchT;
          p.punchT += dt;
          if (was < 0.12 && p.punchT >= 0.12 && pd < 1.45 && typeof hurt === 'function') {
            hurt(Math.round(rand(5, 9)), 'Beaten up in a fight');
            sfx('punch', pd);
            CAM.shake = Math.min(1, CAM.shake + 0.12);
          }
          if (p.punchT > 0.34) p.punchT = -1;
        }
      } else if (st === 'call') {
        // a witness on the phone to the police (traffic.js): stood watching you, backing off if you come near
        const pd = Math.hypot(fx - p.x, fz - p.z);
        pose = 'phone';
        faceH = Math.atan2(fx - p.x, fz - p.z);
        if (pd < 7) {
          tx = p.x - (fx - p.x);
          tz = p.z - (fz - p.z);
          spd = 1.3;
          mode = 'walk';
        }
      } else if (st === 'medic') {
        // a paramedic off the ambulance (traffic.js): hurrying to the patient, kneeling over them, back to the van
        const dg = d2(p.x, p.z, p.gx, p.gz);
        if (dg > 0.04) {
          tx = p.gx;
          tz = p.gz;
          spd = dg > 9 || p.via ? 3.6 : 1.4;
          mode = spd > 3 ? 'run' : 'walk';
        } else {
          faceH = p.fh;
          if (p.work) pose = p.fire ? 'hose' : 'medic';
        }
      } else if (p.cop && st === 'block') {
        // at a roadblock (traffic.js): at the post behind the cars, facing the way you will come; firing when
        // you are in reach, and on foot and close they come for you
        const pd = Math.hypot(fx - p.x, fz - p.z);
        if (!(typeof WANTED !== 'undefined' && WANTED.level > 0)) p.state = 'return';
        else if (plFoot && pd < 24) p.state = 'chase';
        else if (typeof COP_fight === 'function' && COP_fight(p, pd, dt)) {
          faceH = Math.atan2(fx - p.x, fz - p.z);
          pose = 'aimgun';
        } else {
          const dp = d2(p.x, p.z, p.px, p.pz);
          if (dp > 0.36) {
            tx = p.px;
            tz = p.pz;
            spd = dp > 9 ? 3.8 : 1.4;
            mode = spd > 3 ? 'run' : 'walk';
          } else faceH = pd < 140 ? Math.atan2(fx - p.x, fz - p.z) : p.bh;
        }
      } else if (p.cop && (st === 'chase' || st === 'return')) {
        const car = p.car;
        const wanted = typeof WANTED !== 'undefined' && WANTED.level > 0;
        const pd = Math.hypot(fx - p.x, fz - p.z);
        if (st === 'chase') {
          p.backT = 0;
          if (!wanted) p.state = 'return';
          else if (typeof COP_fight === 'function' && COP_fight(p, pd, dt)) {
            // armed police stand their ground and shoot
            faceH = Math.atan2(fx - p.x, fz - p.z);
            pose = 'aimgun';
            p.lostT = 0;
          } else if (plFoot) {
            p.lostT = 0;
            if (pd > 1.25) {
              tx = fx;
              tz = fz;
              spd = pd < 6 ? Math.min(p.spd, 4.4) : p.spd;
              mode = 'run';
            } else {
              faceH = Math.atan2(fx - p.x, fz - p.z);
              pose = 'arrest';
            }
          } else {
            // you got into a vehicle: give it a moment, then head back
            p.lostT = (p.lostT || 0) + dt;
            faceH = Math.atan2(fx - p.x, fz - p.z);
            if (p.lostT > 2.5 || pd > 30) p.state = 'return';
          }
          if (pd > 60) p.state = 'return';
        }
        if (p.state === 'return') {
          if (wanted && plFoot && pd < 22) p.state = 'chase';
          else if (!car || car.dead || !VEHICLES.includes(car) || car.driver !== 'ai') {
            p.state = 'walk';
            p.ci = 0;
            p.b = nearestPedBlock(p.x, p.z);
            p.corners = TR_cornersOf(p.b);
          } else {
            // in by the door they got out of (doors.js); where that can't be, gone once they are beside it
            p.backT = (p.backT || 0) + dt;
            const in_ = CLB_board(p, car, p.backT);
            if (p.climb) continue;
            const side = (car.def.wid || 1.8) / 2 + 0.7;
            const dx = in_ === null ? car.pos.x - Math.cos(car.h) * side : p.gx,
              dz = in_ === null ? car.pos.z + Math.sin(car.h) * side : p.gz;
            if (in_ || (in_ === null && (d2(p.x, p.z, dx, dz) < 1.6 * 1.6 || p.t > 40))) {
              if (car.ai) car.ai.out = Math.max(0, (car.ai.out || 1) - 1);
              removePed(i);
              continue;
            }
            tx = dx;
            tz = dz;
            spd = p.via || d2(p.x, p.z, dx, dz) > 4 * 4 ? 3.8 : 1.5;
            mode = spd > 3 ? 'run' : 'walk';
          }
        }
      } else if (st === 'flee') {
        if (TR_offLoop(p)) {
          TR_loopPoint(p);
          tx = TR_PT.x;
          tz = TR_PT.z;
          if (d2(p.x, p.z, tx, tz) < 1) TR_fleeDir(p);
        } else {
          const c = TR_cornerPt(p, p.ci);
          tx = c.x;
          tz = c.z;
          if (d2(p.x, p.z, tx, tz) < 0.8) {
            p.ci = (p.ci + p.dir + 4) % 4;
            TR_fleeDir(p);
          }
        }
        spd = p.fleeSpd || 5;
        mode = 'run';
        if (p.burnT > 0 && tx !== undefined) {
          // on fire: blind panic, veering one way and the other
          const a = Math.sin(p.t * 2.3 + p.seed * 7) * 1.3,
            ux = tx - p.x,
            uz = tz - p.z;
          tx = p.x + ux * Math.cos(a) + uz * Math.sin(a);
          tz = p.z - ux * Math.sin(a) + uz * Math.cos(a);
          spd = 4.2;
        }
        if (p.t > (p.fleeT || 8)) {
          if (p.cop) p.state = 'chase';
          else {
            p.state = 'walk';
            p.idleT = rand(15, 40);
            if (p.kind !== 'jog' && Math.random() < 0.4) {
              // shaken: stop and call someone about it
              p.state = 'idle';
              p.act = 'phone';
              p.actT = rand(5, 10);
            }
          }
          p.t = 0;
        }
      } else if (st === 'idle') {
        pose = p.act || null;
        if (p.act === 'chat') {
          const q = p.partner;
          if (!q || q.gone || q.state !== 'idle' || q.act !== 'chat') p.t = 1e9;
          else faceH = Math.atan2(q.x - p.x, q.z - p.z);
        } else if (p.faceH !== undefined) faceH = p.faceH;
        if (p.t > (p.actT || 4)) {
          p.state = 'walk';
          p.act = null;
          p.faceH = undefined;
          p.t = 0;
        }
      } else if (st === 'waitx') {
        const c = p.cross;
        if (!c) p.state = 'walk';
        else if (d2(p.x, p.z, c.ax, c.az) > 0.35 * 0.35) {
          tx = c.ax;
          tz = c.az;
          spd = Math.min(p.spd, 1.4);
          mode = 'walk';
        } else {
          pose = 'wait';
          faceH = Math.atan2(c.bx - c.ax, c.bz - c.az);
          if (p.t > 0.4 && (p.t * 4) % 1 < dt * 4 + 0.001) {
            if (TR_crossSafe(p, now)) {
              p.state = 'cross';
              p.t = 0;
            } else if (p.t > 45) {
              p.state = 'walk';
              p.cross = null;
              p.ci = (p.ci + p.dir + 4) % 4;
            }
          }
        }
      } else if (st === 'cross') {
        const c = p.cross;
        tx = c.bx;
        tz = c.bz;
        spd = Math.max(1.35, p.spd) * 1.15;
        mode = p.kind === 'jog' ? 'run' : 'walk';
        if (p.t > 2 && c.node && c.node.nb.length >= 3 && lightState(c.node, c.ns, now) !== 'r') {
          spd = 3.6; // the light changed: hurry
          mode = 'run';
        }
        if (d2(p.x, p.z, tx, tz) < 0.5 * 0.5) {
          p.b = c.nb;
          p.corners = TR_cornersOf(c.nb);
          p.ci = c.nci;
          p.cross = null;
          p.noCross = 2;
          p.state = 'walk';
          p.t = 0;
        }
      } else {
        // walking the loop (or keeping up with a friend)
        if (st !== 'walk') p.state = 'walk';
        const L = p.lead;
        if (L && (L.gone || d2(L.x, L.z, p.x, p.z) > 12 * 12 || L.state === 'flee')) p.lead = null;
        if (p.lead && L.state !== 'cross' && L.state !== 'waitx' && L.b !== p.b) p.lead = null;
        if (p.lead) {
          const hurt =
            L.state === 'knocked' || L.state === 'getup' || L.state === 'cower' || L.state === 'dodge';
          if (hurt) {
            // a friend went down: stop and stare
            pose = 'gawk';
            faceH = Math.atan2(L.x - p.x, L.z - p.z);
          } else if (
            L.state === 'idle' ||
            (L.state === 'waitx' && L.cross && d2(L.x, L.z, L.cross.ax, L.cross.az) < 0.3)
          ) {
            // friends stop together and talk
            if (d2(L.x, L.z, p.x, p.z) < 1.6 * 1.6) {
              pose = L.state === 'idle' ? 'chat' : 'wait';
              faceH = L.state === 'idle' ? Math.atan2(L.x - p.x, L.z - p.z) : L.h;
              if (L.state === 'idle' && L.act !== 'chat' && L.act !== 'phone') {
                L.act = 'chat';
                L.partner = p;
              }
            } else {
              tx = L.x;
              tz = L.z;
              spd = 1.2;
              mode = 'walk';
            }
          } else {
            // walk beside them
            const f = Math.sin(L.h),
              c = Math.cos(L.h),
              side = p.ins > L.ins ? 1 : -1;
            tx = L.x - c * 0.75 * side + f * 1.2;
            tz = L.z + f * 0.75 * side + c * 1.2;
            const ahead = (p.x - L.x) * f + (p.z - L.z) * c;
            const ls = L.state === 'cross' ? Math.max(1.35, L.spd) * 1.15 : L.spd;
            spd = clamp(ls * (1 - ahead * 0.6), ls * 0.5, ls * 1.6);
            mode = 'walk';
          }
          p.b = L.b;
          p.corners = L.corners;
          p.ci = L.ci;
          p.dir = L.dir;
        } else {
          // off the sidewalk (dived out of the way, dragged out of a car): straight back onto it
          const off = TR_offLoop(p);
          const c = off ? TR_loopPoint(p) : TR_cornerPt(p, p.ci);
          tx = c.x;
          tz = c.z;
          spd = p.spd * (1 + wet * 0.3);
          mode = p.kind === 'jog' ? 'run' : 'walk';
          if (p.kind === 'text' && wet < 0.4) pose = 'text';
          if (!off && d2(p.x, p.z, tx, tz) < 0.6 * 0.6) {
            const crossChance = p.kind === 'jog' ? 0.45 : 0.3;
            if (p.noCross > 0) p.noCross--;
            if (!(p.noCross === 0 && Math.random() < crossChance && TR_pedCross(p)))
              p.ci = (p.ci + p.dir + 4) % 4;
          }
          // stop for a moment now and then
          p.idleT -= dt;
          if (p.idleT < 0 && p.kind !== 'jog' && !onRoad(p.x, p.z)) {
            p.idleT = rand(14, 45);
            TR_pedIdle(p);
          }
        }
      }
      // turn toward where we are going, steering around people in the way
      if (tx !== undefined) {
        let ux = tx - p.x,
          uz = tz - p.z;
        const ul = Math.hypot(ux, uz) || 1;
        ux /= ul;
        uz /= ul;
        let ax = 0,
          az = 0;
        for (const q of PEDS) {
          if (q === p || q.state === 'knocked') continue;
          const rx = q.x - p.x,
            rz = q.z - p.z;
          if (Math.abs(rx) > 1.8 || Math.abs(rz) > 1.8) continue;
          const d = Math.hypot(rx, rz) || 0.01;
          if (d < 0.55) {
            // too close: step apart
            const push = (0.55 - d) * 0.5;
            p.x -= (rx / d) * push;
            p.z -= (rz / d) * push;
          }
          const fwd = (rx * ux + rz * uz) / d;
          if (fwd > 0.3 && d < 1.8 && q !== p.lead && q.lead !== p) {
            // keep right of someone ahead
            const w = ((1.8 - d) / 1.8) * fwd;
            ax += -uz * w * 0.9 - (rx / d) * w * 0.4;
            az += ux * w * 0.9 - (rz / d) * w * 0.4;
          }
        }
        if (plFoot) {
          const rx = PL.x - p.x,
            rz = PL.z - p.z,
            d = Math.hypot(rx, rz) || 0.01;
          if (d < 2 && (rx * ux + rz * uz) / d > 0.2) {
            ax -= (rx / d) * 0.8 - uz * 0.4;
            az -= (rz / d) * 0.8 + ux * 0.4;
          }
        }
        const want = Math.atan2(ux + ax, uz + az);
        p.h += wrapA(want - p.h) * Math.min(1, dt * (mode === 'run' ? 10 : 7));
        // slow down a little while turning hard
        const turnSlow = 1 - Math.min(0.5, Math.abs(wrapA(want - p.h)) * 0.4);
        p.x += Math.sin(p.h) * spd * turnSlow * dt;
        p.z += Math.cos(p.h) * spd * turnSlow * dt;
      } else if (faceH !== null) p.h += wrapA(faceH - p.h) * Math.min(1, dt * 5);
      // dodge cars coming at us
      if (!p.cop && p.state !== 'flee' && TR_pedDanger(p, threats)) {
        // nearby friends react too
        if (p.buddy && !p.buddy.gone && p.buddy.state === 'walk') TR_scare(p.buddy, null, 1);
      }
      collideCircle(p, 0.3, p.y, 1.7);
      const g = groundAt(p.x, p.z);
      p.y += (g - p.y) * Math.min(1, dt * 14);
    }
    // in the rain about two in three of those out walking, waiting to cross or crossing hold an umbrella up
    if (umbOn && !pose && mode === 'walk' && !p.cop && (p.state === 'walk' || p.state === 'cross')) {
      if (p.umb === undefined) p.umb = Math.random() < 0.65 ? wpickR(TR_UMB_C, TR_UMB_W) : 0;
      if (p.umb) pose = 'umbrella';
    } else if (umbOn && pose === 'wait' && p.umb) pose = 'umbrella';
    p.P.root.position.set(p.x, p.y, p.z);
    p.P.root.rotation.y = p.h;
    setPersonNear(p.P, dd < 45 * 45 * PED_zoom2());
    // animate near peds every frame, far ones every other frame
    if (dd < 70 * 70 || (i + pedPhase) % 2 === 0) {
      const adt = dd < 70 * 70 ? dt : dt * 2;
      if (p.burnT > 0 && !p.dead && mode === 'run') pose = 'burn';
      if (mode !== 'rag') {
        if (p.P.rb) RAG_ease(p.P, 0);
        if (pose || p.pw > 0) TR_pose(p, adt, mode, spd, pose);
        else animPerson(p.P, adt, mode, spd);
        if (p.P.rb) RAG_ease(p.P, adt);
      }
      // close by in the wet, their steps splash too
      if (splash && p.P.stepHit && dd < 22 * 22 && mode !== 'sit') FX_footSplash(p.P, p.h, spd > 4);
    }
  }
  if (umbOn || (TR_UMB && TR_UMB.count)) TR_umbrellas(fx, fz);
  pedPhase++;
}
let pedPhase = 0;
/* umbrellas: one instanced mesh for the whole crowd, so the rain costs one draw however many are up. A real
   umbrella's shape: an eight-ribbed canopy about 1.1 m across, domed and coming to a point, on a thin shaft
   with a handle, held upright whatever the arm is doing */
let TR_UMB = null;
const TR_UMB_C = [0x16171a, 0x1f2a44, 0x3a3d42, 0x7a1f2b, 0x2f5a9a, 0x2f4a38, 0xc0262e, 0xe0b02a, 0xd77a9a],
  TR_UMB_W = [45, 15, 10, 8, 6, 5, 5, 3, 3],
  TR_UMB_HAND = new V3(0.031, -0.077, 0); // (the middle of what the hand closes round: HAND_hold)
function TR_umbrellas(fx, fz) {
  if (!TR_UMB) {
    const W = new THREE.Color(1, 1, 1),
      D = new THREE.Color(0.05, 0.05, 0.055); // shaft and handle: dark, whatever the canopy
    const prof = [
      [0.55, 0.63],
      [0.51, 0.7],
      [0.4, 0.79],
      [0.22, 0.855],
      [0.012, 0.88],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const g = mergeParts(
      [
        { g: new THREE.LatheGeometry(prof, 8), m: new THREE.Matrix4(), c: W },
        {
          g: new THREE.CylinderGeometry(0.0065, 0.0065, 0.98, 4),
          m: new THREE.Matrix4().makeTranslation(0, 0.43, 0),
          c: D,
        },
        {
          g: new THREE.CylinderGeometry(0.017, 0.019, 0.13, 6),
          m: new THREE.Matrix4().makeTranslation(0, -0.05, 0),
          c: D,
        },
      ],
      true,
    );
    TR_UMB = new THREE.InstancedMesh(
      g,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }),
      48,
    );
    TR_UMB.setColorAt(0, W); // so the colours exist before the first draw compiles the shader
    TR_UMB.count = 0;
    TR_UMB.frustumCulled = false;
    TR_UMB.castShadow = true;
    scene.add(TR_UMB);
  }
  const M = TR_UMB_M,
    q = TR_UMB_Q,
    v = TR_UMB_V,
    c = TR_UMB_COL;
  let n = 0;
  for (const p of PEDS) {
    if (p.pk !== 'umbrella' || p.pw < 0.45 || !p.umb || n >= 48 || d2(p.x, p.z, fx, fz) > 90 * 90) continue;
    const E = p.P.armR.hand[0];
    E.updateWorldMatrix(true, false);
    v.copy(TR_UMB_HAND).applyMatrix4(E.matrixWorld);
    // the shaft leans a little toward the head, as people hold one, so the canopy is over it
    p.P.head.updateWorldMatrix(true, false);
    TR_UMB_H.setFromMatrixPosition(p.P.head.matrixWorld);
    q.setFromUnitVectors(
      TR_UMB_UP,
      TR_UMB_H.set((TR_UMB_H.x - v.x) * 0.7, 0.9, (TR_UMB_H.z - v.z) * 0.7).normalize(),
    );
    M.compose(v, q, p.P.root.scale);
    TR_UMB.setMatrixAt(n, M);
    TR_UMB.setColorAt(n, c.setHex(p.umb));
    n++;
  }
  TR_UMB.count = n;
  TR_UMB.visible = n > 0; // no empty draw once the rain has stopped
  TR_UMB.instanceMatrix.needsUpdate = true;
  if (TR_UMB.instanceColor) TR_UMB.instanceColor.needsUpdate = true;
}
const TR_UMB_M = new THREE.Matrix4(),
  TR_UMB_Q = new THREE.Quaternion(),
  TR_UMB_V = new V3(),
  TR_UMB_UP = new V3(0, 1, 0),
  TR_UMB_H = new V3(),
  TR_UMB_COL = new THREE.Color();
// pick something to do while standing still
function TR_pedIdle(p) {
  p.state = 'idle';
  p.t = 0;
  p.faceH = undefined;
  // someone to talk to?
  if (Math.random() < 0.45) {
    for (const q of PEDS) {
      if (q === p || q.cop || q.state !== 'walk' || q.lead || q.kind === 'jog') continue;
      if (d2(q.x, q.z, p.x, p.z) < 3.5 * 3.5) {
        const T2 = rand(8, 18);
        p.act = q.act = 'chat';
        p.partner = q;
        q.partner = p;
        p.actT = q.actT = T2;
        q.state = 'idle';
        q.t = 0;
        return;
      }
    }
  }
  const r = Math.random();
  if (r < 0.4) {
    p.act = 'phone';
    p.actT = rand(5, 14);
  } else if (r < 0.75) {
    // look at the shop windows: face away from the road
    p.act = 'look';
    p.actT = rand(3, 8);
    const b = p.b,
      e0 = Math.abs(p.x - b.x0),
      e1 = Math.abs(p.x - b.x1),
      e2 = Math.abs(p.z - b.z0),
      e3 = Math.abs(p.z - b.z1);
    const m = Math.min(e0, e1, e2, e3);
    p.faceH = m === e0 ? Math.PI / 2 : m === e1 ? -Math.PI / 2 : m === e2 ? 0 : Math.PI;
  } else {
    p.act = 'wait';
    p.actT = rand(2, 5);
  }
}
// a person crying out: in fear, in pain or in shock (an officer, a soldier or a gang member does not scream in
// fear). Each has their own pitch, a woman's higher; how far it carries is from wherever you are
function PED_voice(p, kind) {
  if (typeof sfxVoice !== 'function' || !p.P || p.hush) return;
  if (kind === 'scream' && (p.cop || p.soldier || p.gang)) return;
  if (p.pm === undefined) p.pm = rand(0.86, 1.16);
  const me = PL.veh ? PL.veh.pos : PL;
  sfxVoice(kind, !!(p.P.look && p.P.look.body === 'f'), Math.hypot(p.x - me.x, p.z - me.z), p.pm);
}
// how: what did it, for the way they go down (ragdoll.js RAG_shove); at: where a bullet struck and how hard
function knockPed(p, vx, vz, power, how, at) {
  if (p.state === 'knocked') return false;
  if (Math.random() < 0.75) PED_voice(p, 'yelp');
  if (p.pw === undefined) TR_pedInit(p);
  p.state = p.ls = 'knocked';
  p.t = 0;
  p.kick = how || 'hit';
  p.at = at || null;
  p.vx = vx * 0.7;
  p.vz = vz * 0.7;
  p.vy = how === 'car' ? 1 : how === 'blast' ? 3 + power * 0.25 : 0.5;
  p.spin = how === 'blast' ? rand(1, 4) : 0;
  p.down = clamp(2.2 + power * 0.12, 2.5, 6.5);
  p.hp -= power * 5;
  p.lead = null;
  p.thx = p.x - vx;
  p.thz = p.z - vz;
  if (typeof sfx === 'function') sfx('thud');
  // people around stop and stare, or back away
  for (const q of PEDS) {
    if (q === p || q.cop || (q.state !== 'walk' && q.state !== 'idle' && q.state !== 'waitx')) continue;
    if (d2(q.x, q.z, p.x, p.z) > 18 * 18 || Math.random() < 0.35) continue;
    q.state = 'idle';
    q.act = 'gawk';
    q.actT = rand(2.5, 5);
    q.faceH = Math.atan2(p.x - q.x, p.z - q.z);
    q.t = 0;
  }
  return true;
}
