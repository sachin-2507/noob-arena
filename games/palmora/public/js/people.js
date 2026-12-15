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
function randomLook() {
  const fem = Math.random() < 0.5;
  const L = defaultLook(fem);
  L.skin = randi(0, SKINS.length - 1);
  L.hair = pick(
    fem
      ? ['long', 'ponytail', 'bun', 'bob', 'curly', 'braids', 'afro']
      : ['short', 'buzz', 'quiff', 'spiky', 'bald', 'curly', 'afro', 'short'],
  );
  L.hairCol = Math.random() < 0.85 ? randi(0, 5) : randi(6, HAIR_COLS.length - 1);
  if (!fem && Math.random() < 0.3) L.beard = pick(['stubble', 'full', 'goatee', 'mustache']);
  L.top = pick(
    fem
      ? ['tee', 'tank', 'dress', 'hawaii', 'hoodie', 'polo']
      : ['tee', 'tee', 'tank', 'polo', 'hawaii', 'hoodie', 'jacket', 'suit'],
  );
  L.topCol = pick(CLOTH_COLS);
  L.bottom = pick(
    fem ? ['shorts', 'skirt', 'jeans', 'trousers'] : ['jeans', 'shorts', 'cargo', 'trousers', 'swim'],
  );
  if (L.top === 'suit') L.bottom = 'trousers';
  L.botCol = pick([0x2d6cdf, 0x1d2f6f, 0x1d1f22, 0x8a8f96, 0xf3d2b3, 0x7a5236, 0x556b2f, 0xffffff]);
  L.shoes = pick(['sneakers', 'sneakers', 'boots', 'sandals', 'loafers']);
  L.shoeCol = pick([0xffffff, 0x1d1f22, 0x7a5236, 0xd62f3f]);
  if (Math.random() < 0.25) L.hat = pick(['cap', 'beanie', 'sunhat', 'fedora']);
  L.hatCol = pick(CLOTH_COLS);
  if (Math.random() < 0.3) L.glasses = pick(['shades', 'aviator', 'round']);
  L.eyeCol = Math.random() < 0.55 ? EYE_COLS[0] : pick(EYE_COLS);
  return L;
}

/* ---------------- anime-style characters ----------------
   Everyone is a small rig of joints (hips, spine, head, arms, legs). setLook() shapes the body, face,
   hair and clothes from simple parts, then merges the parts on each joint into one mesh with vertex
   colours plus one inverted-hull outline, so a whole crowd stays cheap to draw. */
const EYE_COLS = [0x6b4426, 0x3f8cff, 0x2fbf71, 0x8b5cf6, 0xff5d73, 0xf2a33a, 0x30c6d8, 0x3a3a46];
const TOON_RAMP = (() => {
  // two hard steps, lit and shaded, like cel animation. The values are low because the toon ramp
  // multiplies the full strength of the sun (2.4 at noon); this keeps clothes from washing out.
  const t = new THREE.DataTexture(new Uint8Array([34, 34, 34, 255, 80, 80, 80, 255]), 2, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const PMAT = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_RAMP });
const PMAT2 = new THREE.MeshToonMaterial({
  vertexColors: true,
  gradientMap: TOON_RAMP,
  side: THREE.DoubleSide,
});
const PMAT_FLAT = new THREE.MeshBasicMaterial({ vertexColors: true });
const POUT = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { th: { value: 0.0068 }, col: { value: new THREE.Color(0x1f1622) } },
  ]),
  vertexShader: `#include <fog_pars_vertex>
uniform float th;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position + normal * th, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `#include <common>
#include <fog_pars_fragment>
uniform vec3 col;
void main() {
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`,
  side: THREE.BackSide,
  fog: true,
});
const GOLD = new THREE.MeshStandardMaterial({ color: 0xe6b84a, metalness: 1, roughness: 0.25 });
const DARK = 0x1f1622;
const GOLD_C = 0xf2c14e;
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
      [0.19, 0.49],
      [0.15, 0.55],
      [0.055, 0.595],
    ]),
    topY: 0.595,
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
      [0.148, 0.48],
      [0.12, 0.54],
      [0.05, 0.585],
    ]),
    topY: 0.585,
    legX: 0.08,
    shX: 0.165,
    thighR: 0.064,
    shinR: 0.048,
    upR: 0.036,
    foR: 0.032,
  },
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

// the anime head: a round skull that narrows to a pointed chin
function headShape(x, y, z) {
  const t = Math.min(1, Math.max(0, (0.1 - y) / 1.1));
  x *= 1 - 0.45 * Math.pow(t, 1.3);
  z = z * (1 - 0.2 * t) + (z > 0 ? 0.1 * t * z : 0);
  y -= 0.14 * t * t;
  return [x * HS.x, y * HS.y, z * HS.z];
}
function shapedSphere(g) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...headShape(pos.getX(i), pos.getY(i), pos.getZ(i)));
  g.computeVertexNormals();
  return g;
}
const HEADG = () => geo('head', () => shapedSphere(new THREE.SphereGeometry(1, 32, 24)));
const JAWG = () =>
  geo('jaw', () =>
    shapedSphere(new THREE.SphereGeometry(1, 28, 12, Math.PI / 2 - 1.2, 2.4, Math.PI * 0.7, Math.PI * 0.28)),
  );
const HAIRCAPG = () =>
  geo('haircap', () => {
    const g = new THREE.SphereGeometry(1, 28, 18);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i),
        cut = -0.5 + 0.95 * ((z + 1) / 2);
      if (pos.getY(i) < cut) pos.setY(i, cut);
    }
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
  _av = new V3(),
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
    idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0,
    oi = 0;
  for (const p of list) {
    const P = p.g.attributes.position,
      N = p.g.attributes.normal,
      n = P.count;
    _an3.getNormalMatrix(p.m);
    for (let i = 0; i < n; i++) {
      _av
        .fromBufferAttribute(P, i)
        .applyMatrix4(p.m)
        .toArray(pos, (ov + i) * 3);
      _av
        .fromBufferAttribute(N, i)
        .applyMatrix3(_an3)
        .normalize()
        .toArray(nor, (ov + i) * 3);
      if (col) p.c.toArray(col, (ov + i) * 3);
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
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

function makePerson(look) {
  const G = () => new THREE.Group();
  const P = { look: null, ph: Math.random() * 6, mode: 'idle', blend: 0, blinkT: 1 + Math.random() * 3 };
  P.meshes = [];
  P.lines = [];
  P.olOn = true;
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
    return { g, knee };
  };
  const arm = (s) => {
    const g = G();
    g.position.set(s * 0.19, RIG.shY, 0);
    g.rotation.z = s * 0.1;
    spine.add(g);
    const elbow = G();
    elbow.position.y = -RIG.up;
    g.add(elbow);
    return { g, elbow };
  };
  P.legL = leg(1);
  P.legR = leg(-1);
  P.armL = arm(1);
  P.armR = arm(-1);
  root.scale.setScalar(0.93);
  Object.assign(P, { root, body, hips, spine, head, headC, eyes });
  setLook(P, look || defaultLook());
  return P;
}
function disposePerson(P) {
  for (const me of P.meshes) me.geometry.dispose();
  for (const me of P.lines) me.geometry.dispose();
}
// far away people drop their outline, eyes and shadow: too small to see, and it saves a lot of drawing
function setPersonOutline(P, on) {
  if (P.olOn === on) return;
  P.olOn = on;
  for (const l of P.lines) l.visible = on;
  for (const m of P.meshes) m.parent === P.eyes ? (m.visible = on) : (m.castShadow = on);
}

function setLook(P, L) {
  P.look = Object.assign({}, L);
  const fem = L.body === 'f';
  const D = BUILD[fem ? 'f' : 'm'];
  const tp = D.prof,
    zs = RIG.zs;
  const SKIN = SKINS[L.skin] !== undefined ? SKINS[L.skin] : SKINS[2];
  const HAIR = HAIR_COLS[L.hairCol] !== undefined ? HAIR_COLS[L.hairCol] : HAIR_COLS[0];
  const TOP = L.topCol,
    BOT = L.botCol,
    SHOE = L.shoeCol,
    HAT = L.hatCol;
  const dress = L.top === 'dress' || L.top === 'gown';
  const longSl = LONG_SLEEVE[L.top],
    shortSl = SHORT_SLEEVE[L.top],
    sleeveless = !longSl && !shortSl;
  const fullLeg = !dress && FULL_LEG[L.bottom];
  const hatOn = L.hat && L.hat !== 'none';

  const bags = {};
  // add(joint, geometry, colour, matrix, outline?, kind) — kind 'flat' is unlit (eye sparkles)
  const add = (k, g, c, m, ol = true, kind) => {
    const b = bags[k] || (bags[k] = { solid: [], line: [], flat: [] });
    const part = { g, m, c: new THREE.Color(c) };
    if (kind === 'flat') b.flat.push(part);
    else {
      b.solid.push(part);
      if (ol) b.line.push(part);
    }
  };
  // a spot on the torso surface at height y, angle a (0 = front), pushed out by d
  const onTorso = (y, a, d = 0) => {
    const r = tp(y) + d;
    return [Math.sin(a) * r, y, Math.cos(a) * r * zs];
  };

  /* torso and clothes */
  const shirt0 =
    { hoodie: -0.01, jacket: -0.03, suit: -0.06, hawaii: 0.0, dress: 0.19, gown: 0.19 }[L.top] ?? 0.04;
  const loose = { hoodie: 0.013, jacket: 0.015, suit: 0.011, hawaii: 0.01 }[L.top] ?? 0.006;
  const shirtTop = sleeveless ? 0.47 : D.topY;
  add(
    'spine',
    lathe((y) => tp(y) + loose, shirt0, shirtTop, 22, zs, true, true),
    TOP,
    TM(),
  );
  if (sleeveless) {
    // bare shoulders above a strappy top
    add('spine', lathe(tp, 0.4, D.topY, 10, zs, false, true), SKIN, TM());
    // straps go over the shoulders (a gown is strapless); tank tops have wide ones
    if (L.top !== 'gown')
      for (const s of [-1, 1])
        add(
          'spine',
          TOR(0.1, L.top === 'tank' ? 0.014 : 0.006, Math.PI),
          TOP,
          TM(s * (fem ? 0.085 : 0.1), 0.46, 0, 0, Math.PI / 2, 0, [zs * 1.3, 0.92, 1]),
          false,
        );
    if (L.top !== 'tank')
      add(
        'spine',
        TOR(tp(0.46) + 0.004, 0.006),
        shadeHex(TOP, 0.8),
        TM(0, 0.465, 0, Math.PI / 2, 0, 0, [1, zs, 1]),
        false,
      );
  }
  const front = (y, d = 0.004) => onTorso(y, 0, loose + d);
  if (L.top === 'tee' || L.top === 'hawaii' || L.top === 'polo')
    add(
      'spine',
      TOR(0.05, L.top === 'polo' ? 0.016 : 0.009),
      shadeHex(TOP, 0.82),
      TM(0, D.topY - 0.014, 0.004, Math.PI / 2, 0, 0, [1, 0.85, 1]),
      false,
    );
  if (L.top === 'polo')
    for (const y of [0.5, 0.465])
      add('spine', SPH(0), 0xf8f9fa, TM(...front(y, 0.003), 0, 0, 0, [0.007, 0.007, 0.004]), false);
  if (L.top === 'hawaii') {
    const pal = [0xffffff, new THREE.Color(TOP).offsetHSL(0.5, 0, 0).getHex()];
    for (let i = 0; i < 36; i++) {
      const a = i * 2.39996,
        y = 0.04 + (i / 36) * 0.46;
      const [x, yy, z] = onTorso(y, a, loose + 0.001);
      add('spine', SPH(0), pal[i % 2], TM(x, yy, z, 0, a, 0, [0.016, 0.016, 0.005]), false);
    }
  }
  if (L.top === 'hoodie') {
    add('spine', TOR(0.074, 0.028), TOP, TM(0, D.topY - 0.03, -0.012, Math.PI / 2 - 0.25));
    add('spine', SPH(1), TOP, TM(0, D.topY - 0.07, -0.105, 0, 0, 0, [0.1, 0.075, 0.05]));
    for (const s of [-1, 1])
      add('spine', CAPG(0.0055, 0.07), 0xf8f9fa, TM(s * 0.026, D.topY - 0.07, front(0.48)[2] + 0.01), false);
    add(
      'spine',
      SPH(1),
      shadeHex(TOP, 0.85),
      TM(...front(0.13, 0.002), 0, 0, 0, [0.085, 0.045, 0.012]),
      false,
    );
  }
  if (L.top === 'jacket') {
    // the open front: a dark shirt showing between the jacket halves, following the chest
    for (let y = shirt0 + 0.03; y < D.topY - 0.06; y += 0.03)
      add('spine', SPH(0), 0x2a2d33, TM(...front(y, 0.0), 0, 0, 0, [0.026, 0.022, 0.006]), false);
    add(
      'spine',
      TOR(tp(shirt0 + 0.01) + loose + 0.004, 0.016),
      shadeHex(TOP, 0.75),
      TM(0, shirt0 + 0.012, 0, Math.PI / 2, 0, 0, [1, zs, 1]),
      false,
    );
    add(
      'spine',
      TOR(0.062, 0.02),
      shadeHex(TOP, 0.75),
      TM(0, D.topY - 0.03, 0, Math.PI / 2 - 0.15, 0, 0, [1, 0.9, 1]),
    );
  }
  if (L.top === 'suit') {
    add(
      'spine',
      CONE(),
      0xf8f9fa,
      TM(...front(0.56, -0.004), Math.PI - 0.25, 0, 0, [0.05, 0.16, 0.012]),
      false,
    );
    add('spine', CONE(), 0x1d2f6f, TM(...front(0.53, 0.012), Math.PI, 0, 0, [0.018, 0.24, 0.006]), false);
    for (const s of [-1, 1])
      add(
        'spine',
        SPH(1),
        shadeHex(TOP, 0.8),
        TM(...onTorso(0.45, s * 0.45, loose + 0.006), 0, s * 0.4, s * 0.45, [0.02, 0.11, 0.008]),
        false,
      );
    for (const y of [0.25, 0.17])
      add('spine', SPH(0), 0x1d1f22, TM(...front(y, 0.004), 0, 0, 0, [0.008, 0.008, 0.004]), false);
  }
  // neck, jewellery
  add('spine', CYL(), SKIN, TM(0, RIG.neckY - 0.03, 0, 0, 0, 0, [0.036, 0.15, 0.04]));
  if (L.jewel === 'chain' || L.jewel === 'both' || L.jewel === 'diamond') {
    const dia = L.jewel === 'diamond';
    add(
      'spine',
      TOR(0.078, dia ? 0.009 : 0.0075),
      dia ? 0xdff6ff : GOLD_C,
      TM(0, D.topY - 0.03, 0.022, Math.PI / 2 - 0.45, 0, 0, [1, 0.85, 1]),
      false,
    );
    add(
      'spine',
      SPH(0),
      dia ? 0xffffff : GOLD_C,
      TM(...front(0.45, 0.012), 0, 0, 0, dia ? [0.018, 0.024, 0.01] : 0.014),
      false,
    );
  }

  /* hips and legs */
  if (!dress) {
    const swim = L.bottom === 'swim';
    // trousers reach the waist, but stop just under a long top so they never poke through it
    const waist = swim ? 0.06 : shirt0 < 0.03 ? shirt0 + 0.02 : 0.13;
    add(
      'hips',
      lathe((y) => tp(y) + 0.012, -0.09, waist, 10, zs, true, true),
      BOT,
      TM(),
    );
    if (L.bottom === 'skirt') {
      const yb = -0.36,
        rt = tp(0.1) + 0.02,
        rb = 0.25;
      add(
        'skirt',
        lathe(
          (y) => rt + (rb - rt) * Math.pow(Math.max(0, (0.1 - y) / (0.1 - yb)), 1.2),
          yb,
          0.1,
          10,
          zs + 0.1,
          false,
          false,
        ),
        BOT,
        TM(),
        false,
      );
      add(
        'skirt',
        TOR(rb, 0.006),
        shadeHex(BOT, 0.75),
        TM(0, yb, 0, Math.PI / 2, 0, 0, [1, zs + 0.1, 1]),
        false,
      );
    }
  } else {
    const long = L.top === 'gown';
    // the skirt starts a little above the bodice's hem and hugs it, so no gap shows at the waist
    const yb = long ? -0.9 : -0.44,
      yt = 0.23,
      rb = long ? 0.36 : 0.28,
      rt = tp(yt) + 0.017; // wider than the bodice plus its outline
    add(
      'skirt',
      lathe(
        (y) => rt + (rb - rt) * Math.pow(Math.max(0, (yt - y) / (yt - yb)), 1.3),
        yb,
        yt,
        16,
        zs + 0.03,
        false,
        false,
      ),
      TOP,
      TM(),
      false,
    );
    add(
      'skirt',
      TOR(rb, 0.007),
      shadeHex(TOP, 0.75),
      TM(0, yb, 0, Math.PI / 2, 0, 0, [1, zs + 0.03, 1]),
      false,
    );
  }
  for (const [k, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const th = 'thigh' + k,
      sh = 'shin' + k;
    const pantsTop = !dress && L.bottom !== 'skirt' && L.bottom !== 'swim';
    if (fullLeg) {
      add(th, CAPG(D.thighR + 0.012, RIG.thigh), BOT, TM());
      add(sh, CAPG(D.shinR + 0.014, RIG.shin - 0.05), BOT, TM());
      add(
        sh,
        TOR(D.shinR + 0.014, 0.006),
        shadeHex(BOT, 0.75),
        TM(0, -RIG.shin + 0.06, 0, Math.PI / 2),
        false,
      );
      if (L.bottom === 'cargo')
        add(
          th,
          SPH(1),
          shadeHex(BOT, 0.85),
          TM(s * (D.thighR + 0.012), -0.22, 0, 0, 0, 0, [0.018, 0.06, 0.045]),
        );
      if (L.bottom === 'jeans')
        add(
          th,
          SPH(0),
          0xe0b25a,
          TM(s * 0.03, -0.02, D.thighR + 0.01, 0, 0, 0, [0.006, 0.006, 0.004]),
          false,
        );
    } else {
      add(th, CAPG(D.thighR, RIG.thigh), SKIN, TM());
      if (pantsTop) add(th, CAPG(D.thighR + 0.014, RIG.thigh * 0.42), BOT, TM(0, 0.004, 0));
      else if (L.bottom === 'swim' && !dress)
        add(th, CAPG(D.thighR + 0.012, RIG.thigh * 0.28), BOT, TM(0, 0.004, 0));
      add(sh, CAPG(D.shinR, RIG.shin), SKIN, TM());
    }
    // feet hang below the shin
    const fy = -RIG.shin;
    if (L.shoes === 'sandals') {
      add(sh, SPH(1), SKIN, TM(0, fy - 0.055, 0.035, 0, 0, 0, [0.04, 0.028, 0.095]));
      add(sh, SPH(1), 0x8a5a36, TM(0, fy - 0.08, 0.035, 0, 0, 0, [0.05, 0.011, 0.112]));
      add(sh, TOR(0.036, 0.008, Math.PI), SHOE, TM(0, fy - 0.06, 0.06), false);
    } else if (L.shoes === 'boots') {
      add(sh, CAPG(D.shinR + 0.02, 0.12), SHOE, TM(0, fy + 0.11, 0));
      add(sh, SPH(1), SHOE, TM(0, fy - 0.035, 0.03, 0, 0, 0, [0.055, 0.045, 0.108]));
      add(sh, SPH(1), 0x3a2a20, TM(0, fy - 0.07, 0.03, 0, 0, 0, [0.06, 0.02, 0.116]));
    } else if (L.shoes === 'loafers') {
      add(sh, SPH(1), SHOE, TM(0, fy - 0.04, 0.03, 0, 0, 0, [0.048, 0.036, 0.108]));
      add(sh, SPH(1), 0x2a1d17, TM(0, fy - 0.068, 0.03, 0, 0, 0, [0.052, 0.012, 0.112]));
      add(sh, SPH(0), GOLD_C, TM(0, fy - 0.022, 0.09, 0, 0, 0, [0.02, 0.006, 0.01]), false);
    } else {
      add(sh, SPH(1), SHOE, TM(0, fy - 0.035, 0.03, 0, 0, 0, [0.052, 0.042, 0.105]));
      add(
        sh,
        SPH(1),
        SHOE === 0xffffff ? 0xd62f3f : 0xf1f3f5,
        TM(0, fy - 0.068, 0.03, 0, 0, 0, [0.058, 0.02, 0.115]),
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
    add(up, CAPG(D.upR + (longSl ? 0.011 : 0), RIG.up), longSl ? TOP : SKIN, TM());
    if (shortSl) add(up, CAPG(D.upR + 0.015, RIG.up * 0.45), TOP, TM(0, 0.004, 0));
    add(fo, CAPG(D.foR + (longSl ? 0.011 : 0), RIG.fo), longSl ? TOP : SKIN, TM());
    if (longSl)
      add(fo, TOR(D.foR + 0.011, 0.008), shadeHex(TOP, 0.78), TM(0, -RIG.fo + 0.012, 0, Math.PI / 2), false);
    // a slim anime hand with a thumb
    add(fo, SPH(1), SKIN, TM(0, -RIG.fo - 0.045, 0, 0, 0, 0, [0.02, 0.048, 0.034]));
    add(fo, CAPG(0.009, 0.024), SKIN, TM(-s * 0.007, -RIG.fo - 0.018, 0.026, 0.5));
    if (s < 0 && (L.jewel === 'watch' || L.jewel === 'both')) {
      add(fo, CYL(), GOLD_C, TM(0, -RIG.fo + 0.04, 0, 0, 0, 0, [D.foR + 0.008, 0.025, D.foR + 0.008]), false);
      add(
        fo,
        CYL(),
        0x1d2f6f,
        TM(0, -RIG.fo + 0.04, D.foR + 0.008, Math.PI / 2, 0, 0, [0.014, 0.006, 0.014]),
        false,
      );
    }
  }

  /* head and face */
  add('head', HEADG(), SKIN, TM());
  const iris = L.eyeCol !== undefined ? L.eyeCol : EYE_COLS[0];
  const hairDk = shadeHex(HAIR, 0.7);
  for (const s of [1, -1]) {
    // eyes live on their own joint so they can blink
    const F = TM(0, 0.014, 0).multiply(faceAt(s * 0.047, -0.014, -0.002, 0.9));
    const E = (g, c, x, y, z, sc, rz = 0, kind) =>
      add('eyes', g, c, F.clone().multiply(TM(x, y, z, 0, 0, rz, sc)), false, kind);
    E(SPH(1), 0xffffff, 0, 0, 0, [0.03, 0.036, 0.006]);
    E(SPH(1), iris, 0, -0.003, 0.004, [0.022, 0.031, 0.005]);
    E(SPH(0), shadeHex(iris, 0.55), 0, 0.014, 0.0065, [0.018, 0.011, 0.004]);
    E(SPH(0), shadeHex(iris, 0.25), 0, -0.003, 0.0075, [0.0105, 0.017, 0.003]);
    E(SPH(0), 0xffffff, s * 0.008, 0.011, 0.0095, [0.0075, 0.009, 0.002], 0, 'flat');
    E(SPH(0), 0xffffff, -s * 0.007, -0.016, 0.0095, [0.004, 0.004, 0.002], 0, 'flat');
    E(
      TOR(0.031, fem ? 0.0052 : 0.0042, Math.PI * 0.85),
      DARK,
      0,
      -0.002,
      0.005,
      [1, 0.92, 1],
      Math.PI * 0.075,
    );
    E(
      CAPG(fem ? 0.0035 : 0.0028, fem ? 0.016 : 0.01),
      DARK,
      s * 0.024,
      0.012,
      0.005,
      1,
      s * (Math.PI / 2 + 0.5),
    );
    E(CAPG(0.0016, 0.012), DARK, s * 0.01, -0.034, 0.004, 1, s * (Math.PI / 2));
    add(
      'head',
      TOR(0.028, 0.0026, Math.PI * 0.5),
      hairDk,
      faceAt(s * 0.05, 0.046, 0.001, 0.9)
        .clone()
        .multiply(TM(0, 0, 0, 0, 0, Math.PI * 0.25)),
      false,
    );
    add(
      'head',
      SPH(0),
      mixHex(SKIN, 0xff7f7f, 0.38),
      faceAt(s * 0.058, -0.052, 0.001, 0.5)
        .clone()
        .multiply(TM(0, 0, 0, 0, 0, 0, [0.02, 0.009, 0.003])),
      false,
    );
    add('head', SPH(1), SKIN, TM(s * 0.112, -0.02, -0.012, 0, s * 0.35, 0, [0.014, 0.026, 0.012]));
  }
  add(
    'head',
    SPH(0),
    shadeHex(SKIN, 0.85),
    faceAt(0, -0.048)
      .clone()
      .multiply(TM(0, 0, 0, 0, 0, 0, [0.005, 0.007, 0.005])),
    false,
  );
  const bp = L.beard === 'full' ? 0.007 : 0.001; // features sit on top of a full beard
  add(
    'head',
    TOR(0.012, 0.0026, Math.PI * 0.7),
    0x9b3a46,
    faceAt(0, -0.086, bp)
      .clone()
      .multiply(TM(0, 0, 0, 0, 0, Math.PI * 1.15)),
    false,
  );
  // beards
  if (L.beard === 'stubble') add('head', JAWG(), mixHex(SKIN, HAIR, 0.3), TM(0, 0, 0, 0, 0, 0, 1.006), false);
  if (L.beard === 'full') add('head', JAWG(), HAIR, TM(0, -0.004, 0.002, 0, 0, 0, 1.03), false);
  if (L.beard === 'goatee' || L.beard === 'full')
    add(
      'head',
      CONE(),
      HAIR,
      faceAt(0, -0.112, -0.004, 0.2)
        .clone()
        .multiply(TM(0, 0, 0, Math.PI, 0, 0, [0.02, 0.05, 0.012])),
      false,
    );
  if (L.beard === 'mustache' || L.beard === 'goatee' || L.beard === 'full')
    for (const s of [-1, 1])
      add(
        'head',
        CAPG(0.005, 0.022),
        HAIR,
        faceAt(s * 0.012, -0.07, bp + 0.001)
          .clone()
          .multiply(TM(0, 0, 0, 0, 0, s * 1.2)),
        false,
      );
  buildHair(add, L.hair, HAIR, hatOn);
  if (hatOn) buildHat(add, L.hat, HAT);
  if (L.glasses && L.glasses !== 'none') {
    const fr = L.glasses === 'aviator' ? GOLD_C : 0x1d1f22;
    for (const s of [1, -1]) {
      const F = faceAt(s * 0.047, -0.012, 0.014, 0.9);
      if (L.glasses === 'round') add('head', TOR(0.034, 0.0045), fr, F, false);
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
          false,
        );
        add(
          'head',
          SPH(0),
          0x7d8fa8,
          F.clone().multiply(TM(-s * 0.012, 0.01, 0.007, 0, 0, 0.5, [0.012, 0.004, 0.002])),
          false,
          'flat',
        );
      }
      add('head', CAPG(0.003, 0.1), fr, TM(s * 0.104, -0.008, 0.06, Math.PI / 2), false);
    }
    add(
      'head',
      CAPG(0.0035, 0.028),
      fr,
      faceAt(0, -0.008, 0.014, 0.6)
        .clone()
        .multiply(TM(0.014, 0, 0, 0, 0, Math.PI / 2)),
      false,
    );
  }

  /* swap in the new meshes */
  for (const me of P.meshes.concat(P.lines)) {
    me.parent.remove(me);
    me.geometry.dispose();
  }
  P.meshes.length = P.lines.length = 0;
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
  for (const k in bags) {
    const b = bags[k],
      h = host[k];
    if (b.solid.length) {
      const me = new THREE.Mesh(mergeParts(b.solid, true), k === 'skirt' ? PMAT2 : PMAT);
      me.castShadow = k !== 'eyes' && P.olOn;
      if (k === 'eyes') me.visible = P.olOn;
      h.add(me);
      P.meshes.push(me);
    }
    if (b.flat.length) {
      const me = new THREE.Mesh(mergeParts(b.flat, true), PMAT_FLAT);
      if (k === 'eyes') me.visible = P.olOn;
      h.add(me);
      P.meshes.push(me);
    }
    if (b.line.length) {
      const me = new THREE.Mesh(mergeParts(b.line, false), POUT);
      me.visible = P.olOn;
      h.add(me);
      P.lines.push(me);
    }
  }
  P.armL.g.position.x = D.shX;
  P.armR.g.position.x = -D.shX;
  P.legL.g.position.x = D.legX;
  P.legR.g.position.x = -D.legX;
}

function buildHair(add, style, col, hatOn) {
  const S = HS;
  const H = (g, m, ol = true) => add('head', g, col, m, ol);
  const UP = new V3(0, 1, 0);
  const spike = (b, d, len, r) => {
    _aq.setFromUnitVectors(UP, d.normalize());
    H(CONE(), new THREE.Matrix4().compose(b, _aq, _as.set(r, len, r)), false);
  };
  const onCap = (a, e, k = 1.02) =>
    new V3(
      Math.sin(a) * Math.cos(e) * S.x * k,
      Math.sin(e) * S.y * k + 0.01,
      -Math.cos(a) * Math.cos(e) * S.z * k,
    );
  const fringe = (n, len, r = 0.03) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (0.15 / n) * 1.2;
      const b = new V3().setFromMatrixPosition(faceAt(x, 0.085, 0.008, 0));
      spike(b, new V3(x * 1.2, -1, 0.3), len * (1 - Math.abs(x) * 2.5), r);
    }
  };
  const sides = (len) => {
    for (const s of [-1, 1]) spike(new V3(s * 0.1, 0.07, 0.035), new V3(s * 0.15, -1, 0.12), len, 0.026);
  };
  const cap = (k = 1.1) => H(HAIRCAPG(), TM(0, 0.003, 0, 0, 0, 0, [S.x * k, S.y * k, S.z * k]));
  const rings = (list, len, r, lift, back) => {
    for (const [e, n] of list)
      for (let i = 0; i < n; i++) {
        const a = n === 1 ? 0 : -2.4 + (4.8 * i) / (n - 1);
        const d = onCap(a, e, 1)
          .normalize()
          .add(new V3(0, lift, -back));
        spike(onCap(a, e, 0.94), d, len + (e > 1 ? 0.02 : 0), r);
      }
  };
  const balls = (list, r, span = 2.6) => {
    for (const [e, n] of list)
      for (let i = 0; i < n; i++) {
        const a = n === 1 ? 0 : -span + (2 * span * i) / (n - 1) + (e % 0.3);
        H(SPH(0), TM(...onCap(a, e, 1.08).toArray(), 0, 0, 0, r));
      }
  };
  switch (style) {
    case 'bald':
      break;
    case 'buzz':
      cap(1.035);
      break;
    case 'mohawk':
      cap(1.03);
      if (!hatOn)
        for (let i = 0; i < 6; i++) {
          const t = 0.55 + i * 0.4;
          const b = new V3(0, Math.sin(t) * S.y + 0.01, Math.cos(t) * S.z);
          spike(
            b,
            b
              .clone()
              .normalize()
              .add(new V3(0, 0.3, -0.2)),
            0.11 - Math.abs(i - 2.5) * 0.008,
            0.03,
          );
        }
      break;
    case 'spiky':
      cap();
      if (!hatOn)
        rings(
          [
            [1.3, 1],
            [0.9, 4],
            [0.45, 6],
            [0.1, 5],
          ],
          0.12,
          0.045,
          0.3,
          0.45,
        );
      else rings([[0.1, 5]], 0.08, 0.04, 0, 0.6);
      fringe(5, 0.11);
      sides(0.09);
      break;
    case 'quiff':
      cap();
      if (!hatOn) {
        spike(new V3(0, S.y * 0.8, S.z * 0.45), new V3(0, 0.75, 1), 0.13, 0.06);
        spike(new V3(0.035, S.y * 0.85, S.z * 0.2), new V3(0.15, 0.8, 0.8), 0.11, 0.05);
        spike(new V3(-0.035, S.y * 0.85, S.z * 0.2), new V3(-0.15, 0.8, 0.8), 0.11, 0.05);
      }
      rings([[0.2, 5]], 0.06, 0.035, 0, 0.7);
      sides(0.06);
      break;
    case 'afro':
      if (!hatOn) {
        // a big puff above and behind the face, with bumps around its edge
        const C = new V3(0, 0.07, -0.06),
          R = new V3(0.19, 0.19, 0.18);
        H(SPH(2), TM(C.x, C.y, C.z, 0, 0, 0, R.toArray()));
        for (const [e, n] of [
          [1.0, 5],
          [0.5, 8],
          [0.0, 9],
        ])
          for (let i = 0; i < n; i++) {
            const a = -2.2 + (4.4 * i) / (n - 1);
            H(
              SPH(0),
              TM(
                C.x + Math.sin(a) * Math.cos(e) * R.x,
                C.y + Math.sin(e) * R.y,
                C.z - Math.cos(a) * Math.cos(e) * R.z,
                0,
                0,
                0,
                0.055,
              ),
            );
          }
        cap(1.1);
      } else {
        cap(1.1);
        balls([[-0.25, 7]], 0.045, 1.6);
      }
      break;
    case 'curly':
      cap();
      if (hatOn) balls([[-0.3, 7]], 0.034, 1.5);
      else
        balls(
          [
            [1.35, 1],
            [1.0, 6],
            [0.6, 9],
            [0.15, 9],
          ],
          0.038,
        );
      for (let i = 0; i < 5; i++) {
        const b = new V3().setFromMatrixPosition(faceAt((i - 2) * 0.03, 0.09, 0.01, 0));
        H(SPH(0), TM(b.x, b.y, b.z, 0, 0, 0, 0.026));
      }
      break;
    case 'bob':
      cap(1.12);
      H(SPH(1), TM(0, -0.03, -0.035, 0, 0, 0, [S.x * 1.14, S.y * 0.95, S.z * 0.78]));
      for (const s of [-1, 1]) spike(new V3(s * 0.105, 0.06, 0.03), new V3(s * 0.08, -1, 0.05), 0.15, 0.04);
      fringe(6, 0.1, 0.028);
      break;
    case 'long':
      cap();
      H(SPH(1), TM(0, -S.y * 0.8, -S.z * 0.58, 0, 0, 0, [S.x * 1.08, S.y * 1.8, S.z * 0.5]));
      for (let i = 0; i < 5; i++)
        spike(
          new V3((i - 2) * 0.045, -0.33, -0.07 + Math.abs(i - 2) * 0.012),
          new V3((i - 2) * 0.12, -1, -0.15),
          0.08,
          0.03,
        );
      for (const s of [-1, 1]) spike(new V3(s * 0.1, 0.06, 0.03), new V3(s * 0.12, -1, 0.06), 0.24, 0.032);
      fringe(5, 0.09);
      break;
    case 'ponytail':
      cap(1.08);
      H(SPH(0), TM(0, 0.07, -S.z * 1.06, 0, 0, 0, 0.032));
      spike(new V3(0, 0.07, -S.z * 1.12), new V3(0, -1, -0.45), 0.3, 0.05);
      fringe(5, 0.09);
      sides(0.08);
      break;
    case 'bun':
      cap(1.08);
      if (!hatOn) H(SPH(1), TM(0, S.y * 0.95, -S.z * 0.55, 0, 0, 0, 0.058));
      fringe(4, 0.08);
      sides(0.11);
      break;
    case 'braids':
      cap(1.08);
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++)
          H(SPH(0), TM(s * 0.095, -0.02 - i * 0.05, -0.07 - i * 0.004, 0, 0, 0, 0.03 - i * 0.002));
      fringe(5, 0.08);
      break;
    default:
      // short: a soft swept crop
      cap();
      if (!hatOn)
        rings(
          [
            [1.2, 1],
            [0.8, 5],
            [0.35, 6],
          ],
          0.075,
          0.042,
          0.1,
          0.65,
        );
      fringe(5, 0.095);
      sides(0.07);
  }
}

function buildHat(add, hat, col) {
  const T = (g, m, c = col, ol = true) => add('head', g, c, m, ol);
  const band = shadeHex(col, 0.55);
  if (hat === 'cap') {
    T(DOME(0.5), TM(0, 0.035, -0.004, -0.12, 0, 0, [0.142, 0.14, 0.152]));
    T(SPH(1), TM(0, 0.052, 0.15, 0.12, 0, 0, [0.1, 0.012, 0.075]));
    T(SPH(0), TM(0, 0.17, -0.02, 0, 0, 0, 0.012), col, false);
  } else if (hat === 'beanie') {
    T(DOME(0.55), TM(0, 0.02, -0.006, -0.15, 0, 0, [0.146, 0.175, 0.155]));
    T(TOR(0.143, 0.02), TM(0, 0.04, -0.012, Math.PI / 2 - 0.15, 0, 0, [1, 1.06, 1]), shadeHex(col, 0.85));
  } else if (hat === 'fedora') {
    T(CYL(), TM(0, 0.17, 0, 0, 0, 0, [0.112, 0.12, 0.122]));
    T(CYL(), TM(0, 0.11, 0, 0, 0, 0, [0.23, 0.012, 0.23]));
    T(CYL(), TM(0, 0.13, 0, 0, 0, 0, [0.124, 0.03, 0.124]), band, false);
  } else if (hat === 'cowboy') {
    T(CYL(), TM(0, 0.175, 0, 0, 0, 0, [0.118, 0.13, 0.135]));
    T(CYL(), TM(0, 0.11, 0, 0, 0, 0, [0.28, 0.012, 0.24]));
    for (const s of [-1, 1]) T(SPH(1), TM(s * 0.25, 0.13, 0, 0, 0, s * 0.5, [0.05, 0.012, 0.2]));
    T(CYL(), TM(0, 0.125, 0, 0, 0, 0, [0.128, 0.025, 0.142]), band, false);
  } else if (hat === 'sunhat') {
    T(DOME(0.5), TM(0, 0.05, 0, 0, 0, 0, [0.145, 0.13, 0.155]));
    T(CYL(), TM(0, 0.06, 0, 0, 0, 0, [0.3, 0.01, 0.3]));
    T(CYL(), TM(0, 0.075, 0, 0, 0, 0, [0.15, 0.03, 0.16]), 0xf3d2b3, false);
  }
}

/* animation: mode is idle, walk, run, swim, drive, ride, air, sit, lie; spd is ground speed */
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
  let bodyTilt = 0,
    bodyY = 0;
  if (mode === 'walk' || mode === 'run') {
    const run = mode === 'run';
    P.ph += dt * spd * (run ? 1.35 : 2.0);
    const s = Math.sin(P.ph),
      c = Math.cos(P.ph);
    const A = run ? 0.9 : 0.5;
    set(L.g, -s * A);
    set(R.g, s * A);
    set(L.knee, Math.max(0, c) * (run ? 1.5 : 0.7) + 0.05);
    set(R.knee, Math.max(0, -c) * (run ? 1.5 : 0.7) + 0.05);
    set(AL.g, s * A * 0.9, 0.1);
    set(AR.g, -s * A * 0.9, -0.1);
    set(AL.elbow, run ? -1.3 : -0.25);
    set(AR.elbow, run ? -1.3 : -0.25);
    set(P.spine, run ? 0.18 : 0.03);
    bodyY = Math.abs(Math.sin(P.ph)) * (run ? 0.08 : 0.03);
  } else if (mode === 'swim') {
    P.ph += dt * 5;
    const s = Math.sin(P.ph);
    set(L.g, s * 0.4);
    set(R.g, -s * 0.4);
    set(L.knee, 0.3);
    set(R.knee, 0.3);
    AL.g.rotation.x = -Math.PI + ((P.ph % (Math.PI * 2)) - Math.PI);
    AR.g.rotation.x = -Math.PI + (((P.ph + Math.PI) % (Math.PI * 2)) - Math.PI);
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
    set(L.g, 0.1, 0.15);
    set(R.g, -0.1, -0.2);
    set(L.knee, 0.3);
    set(R.knee, 0.1);
    set(AL.g, -0.3, 1.2);
    set(AR.g, 0.2, -1.4);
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
  // skirts flare with the legs, eyes blink now and then (and stay shut when knocked out)
  const swing = Math.max(Math.abs(L.g.rotation.x), Math.abs(R.g.rotation.x));
  P.skirtG.scale.z = 1 + Math.min(0.8, swing * 0.9);
  P.blinkT -= dt;
  if (mode === 'lie') P.eyes.scale.y = 0.12;
  else if (P.blinkT < 0) {
    P.eyes.scale.y = Math.max(0.12, Math.abs(P.blinkT + 0.06) / 0.06);
    if (P.blinkT < -0.12) ((P.blinkT = 1.5 + Math.random() * 3.5), (P.eyes.scale.y = 1));
  } else P.eyes.scale.y = 1;
  P.body.rotation.x += (bodyTilt - P.body.rotation.x) * k;
  P.body.position.y += (bodyY - P.body.position.y) * k;
  if (bodyTilt > 0) P.body.position.z = 0.6;
  else P.body.position.z += (0 - P.body.position.z) * k;
}

/* ---------------- pedestrians ---------------- */
const PEDS = [];
const PED_GROUP = new THREE.Group();
scene.add(PED_GROUP);
function spawnPed(fx, fz) {
  // pick a sidewalk loop near the focus point, but not right on top of it
  const near = PED_BLOCKS.filter((b) => {
    const d = Math.hypot((b.x0 + b.x1) / 2 - fx, (b.z0 + b.z1) / 2 - fz);
    return d < 170 && d > 25;
  });
  if (!near.length) return;
  const b = pick(near);
  const corners = [
    [b.x0, b.z0],
    [b.x1, b.z0],
    [b.x1, b.z1],
    [b.x0, b.z1],
  ];
  const ci = randi(0, 3),
    nc = (ci + 1) % 4,
    t = Math.random();
  const x = lerp(corners[ci][0], corners[nc][0], t),
    z = lerp(corners[ci][1], corners[nc][1], t);
  if (d2(x, z, fx, fz) < 30 * 30) return;
  const P = makePerson(randomLook());
  P.root.position.set(x, CURB, z);
  PED_GROUP.add(P.root);
  PEDS.push({
    P,
    x,
    z,
    y: CURB,
    vy: 0,
    b,
    corners,
    ci: nc,
    dir: 1,
    h: 0,
    spd: rand(1.1, 1.6),
    state: 'walk',
    t: 0,
    idleT: rand(8, 30),
    vx: 0,
    vz: 0,
    hp: 100,
  });
}
function removePed(i) {
  const p = PEDS[i];
  PED_GROUP.remove(p.P.root);
  disposePerson(p.P);
  PEDS.splice(i, 1);
}
let pedPhase = 0;
function updatePeds(dt, fx, fz, threats) {
  const want = Q().peds;
  if (PEDS.length < want && Math.random() < 0.3) spawnPed(fx, fz);
  for (let i = PEDS.length - 1; i >= 0; i--) {
    const p = PEDS[i];
    const dd = d2(p.x, p.z, fx, fz);
    if (dd > 230 * 230 && p.state !== 'chase') {
      removePed(i);
      continue;
    }
    p.t += dt;
    let mode = 'idle',
      spd = 0;
    if (p.state === 'knocked') {
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vy -= GRAV * dt;
      p.y += p.vy * dt;
      const g = groundAt(p.x, p.z);
      if (p.y < g) {
        p.y = g;
        p.vy = 0;
        p.vx *= 0.85;
        p.vz *= 0.85;
      }
      mode = 'lie';
      if (p.t > 3.5) {
        p.state = 'flee';
        p.t = 0;
      }
    } else if (p.state === 'cower') {
      mode = 'sit';
      if (p.t > 4) {
        p.state = 'flee';
        p.t = 0;
      }
    } else {
      let tx, tz;
      if (p.state === 'flee' || p.state === 'chase') {
        const away = p.state === 'flee' ? 1 : -1;
        const ang = Math.atan2(p.x - fx, p.z - fz) * 1;
        tx = p.x + Math.sin(ang) * 10 * away;
        tz = p.z + Math.cos(ang) * 10 * away;
        spd = p.state === 'flee' ? 5.5 : 5.2;
        mode = 'run';
        if (p.state === 'flee' && p.t > 8) {
          p.state = 'walk';
          p.t = 0;
        }
      } else if (p.state === 'idle') {
        mode = 'idle';
        if (p.t > 4) {
          p.state = 'walk';
          p.t = 0;
        }
      } else {
        const c = p.corners[p.ci];
        tx = c[0];
        tz = c[1];
        spd = p.spd;
        mode = 'walk';
        if (d2(p.x, p.z, tx, tz) < 0.8) {
          if (Math.random() < 0.2) {
            // cross the road to the next block
            const ni = p.b.i + (p.ci === 1 || p.ci === 2 ? 1 : -1),
              nj = p.b.j;
            const nb = PED_BLOCKS.find((q) => q.i === ni && q.j === nj);
            if (nb) {
              p.b = nb;
              p.corners = [
                [nb.x0, nb.z0],
                [nb.x1, nb.z0],
                [nb.x1, nb.z1],
                [nb.x0, nb.z1],
              ];
              p.ci = p.ci === 1 ? 0 : p.ci === 2 ? 3 : p.ci === 0 ? 1 : 2;
            } else p.ci = (p.ci + 1) % 4;
          } else p.ci = (p.ci + 1) % 4;
        }
        p.idleT -= dt;
        if (p.idleT < 0) {
          p.idleT = rand(10, 40);
          p.state = 'idle';
          p.t = 0;
        }
      }
      if (tx !== undefined) {
        const want = Math.atan2(tx - p.x, tz - p.z);
        p.h += wrapA(want - p.h) * Math.min(1, dt * 8);
        p.x += Math.sin(p.h) * spd * dt;
        p.z += Math.cos(p.h) * spd * dt;
      }
      // dodge cars coming at us
      for (const v of threats) {
        const sp = Math.hypot(v.vel.x, v.vel.z);
        if (sp < 4) continue;
        const rx = p.x - v.pos.x,
          rz = p.z - v.pos.z,
          dist = Math.hypot(rx, rz);
        if (dist < 12 && (rx * v.vel.x + rz * v.vel.z) / (dist * sp) > 0.75 && p.state === 'walk') {
          p.state = Math.random() < 0.5 ? 'flee' : 'cower';
          p.t = 0;
        }
      }
      collideCircle(p, 0.3, p.y, 1.7);
      const g = groundAt(p.x, p.z);
      p.y += (g - p.y) * Math.min(1, dt * 12);
    }
    p.P.root.position.set(p.x, p.y, p.z);
    p.P.root.rotation.y = p.h;
    setPersonOutline(p.P, dd < 45 * 45);
    // animate near peds every frame, far ones every other frame
    if (dd < 70 * 70 || (i + pedPhase) % 2 === 0) animPerson(p.P, dd < 70 * 70 ? dt : dt * 2, mode, spd);
  }
  pedPhase++;
}
function knockPed(p, vx, vz, power) {
  if (p.state === 'knocked') return false;
  p.state = 'knocked';
  p.t = 0;
  p.vx = vx * 0.7;
  p.vz = vz * 0.7;
  p.vy = 3 + power * 0.25;
  p.hp -= power * 5;
  if (typeof sfx === 'function') sfx('thud');
  return true;
}
