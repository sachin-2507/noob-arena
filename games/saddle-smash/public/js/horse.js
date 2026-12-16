// A horse built from shapes, animated with real gaits (walk, trot, canter, gallop). Each leg is a
// two-bone chain solved so its hoof lands on the ground under it, so the legs follow slopes and the
// hooves plant instead of sliding. The tail swings with its own little physics.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export const COATS = [
  { name: 'Bay', body: 0x6e3b1f, mane: 0x1a1210, sock: 0x1c1512, points: true },
  { name: 'Chestnut', body: 0x9c4a1e, mane: 0x6e2f12, sock: 0xe8e1d4, blaze: true },
  { name: 'Black', body: 0x1e1b1a, mane: 0x0e0c0c, sock: 0x1e1b1a },
  { name: 'Grey', body: 0xa7a6a2, mane: 0xe6e4df, sock: 0x8d8b87 },
  { name: 'Palomino', body: 0xd2a253, mane: 0xf4ead2, sock: 0xd2a253, blaze: true },
  { name: 'Dun', body: 0xb88d5c, mane: 0x2a211b, sock: 0x2a211b, points: true },
];

// gaits: leg order LF, RF, LH, RH; offsets in stride cycles, duty = share of the cycle a hoof is down.
// Walk: four beats, LH LF RH RF. Trot: diagonal pairs. Canter (right lead): LH, then RH with LF, then
// RF. Gallop (right lead): LH, RH, LF, RF, then all four off the ground.
const GAITS = {
  walk: { off: [0.25, 0.75, 0, 0.5], duty: 0.64, lift: 0.1, bob: 0.02, rock: 0.012 },
  trot: { off: [0, 0.5, 0.5, 0], duty: 0.42, lift: 0.17, bob: 0.05, rock: 0.015 },
  canter: { off: [0.3, 0.56, 0, 0.3], duty: 0.36, lift: 0.22, bob: 0.07, rock: 0.07 },
  gallop: { off: [0.45, 0.57, 0, 0.12], duty: 0.25, lift: 0.26, bob: 0.08, rock: 0.08 },
};

// leg roots in the torso's frame: the elbow (front) and stifle (hind); l1 down to the knee or hock, l2 the
// cannon down to the fetlock. The roots swing with the shoulder and thigh as the leg reaches.
const LEGS = [
  { x: 0.14, y: 1.0, z: 0.56, front: true, l1: 0.43, l2: 0.345 }, // LF (+x is the horse's left)
  { x: -0.14, y: 1.0, z: 0.56, front: true, l1: 0.43, l2: 0.345 },
  { x: 0.155, y: 1.06, z: -0.52, front: false, l1: 0.46, l2: 0.4 },
  { x: -0.155, y: 1.06, z: -0.52, front: false, l1: 0.46, l2: 0.4 },
];
const FETLOCK = 0.2; // fetlock joint height above the hoof's sole
/* A hoof shaped like a real one (matched to a barefoot hoof seen from the side): the toe wall slopes forward
   at about 50 degrees while the heel is short and upright, the sole is longer than it is wide, a band of
   leg-coloured hair rings the coronet at the top, and the dark horn shows faint vertical growth lines. */
const _hc = new THREE.Color(),
  _hw = new THREE.Color(0x2a2420),
  _hh = new THREE.Color();
function hoofGeometry(sockColor, hi) {
  const g = new THREE.CylinderGeometry(1, 1, 1, hi ? 14 : 9, 3);
  const P = g.attributes.position,
    rings = [0, 0.45, 0.84, 1],
    col = [];
  _hh.set(sockColor);
  for (let k = 0; k < P.count; k++) {
    const x = P.getX(k),
      z = P.getZ(k),
      t = rings[3 - Math.round((0.5 - P.getY(k)) * 3)], // rings run top to bottom
      len = Math.hypot(x, z) || 1,
      dz = z / len,
      toe = (dz + 1) / 2, // 1 at the toe, 0 at the heel
      r = 0.068 + (0.05 - 0.068) * t,
      grow = 1 + 0.12 * dz * (1 - t); // the sole reaches further forward at the toe
    P.setXYZ(k, x * r, t * 0.09 * (0.66 + 0.34 * toe), z * r * grow - 0.024 * t * (0.3 + 0.7 * toe));
    if (t > 0.9) _hc.copy(_hh);
    else
      _hc
        .copy(_hw)
        .multiplyScalar(0.9 + 0.14 * Math.sin(Math.atan2(x, z) * 9) * (len > 0.5 ? 1 : 0) + 0.12 * t);
    col.push(_hc.r, _hc.g, _hc.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function cyl(rStart, rEnd, mat, seg = 10) {
  const g = new THREE.CylinderGeometry(rEnd, rStart, 1, seg, 1);
  g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}
/** A limb bone 1 long on +y, its radius following a profile [[t, r], ...] (muscle near the top). */
function limb(profile, mat, seg = 10) {
  const g = new THREE.LatheGeometry(
    profile.map(([t, r]) => new THREE.Vector2(r, t)),
    seg,
  );
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}
const _d = V();
function place(mesh, a, b) {
  mesh.position.copy(a);
  _d.subVectors(b, a);
  const len = _d.length() || 1e-4;
  mesh.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / len));
  mesh.scale.set(1, len, 1);
}
function blob(r, sx, sy, sz, mat, seg = 18) {
  const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7));
  g.scale(sx, sy, sz);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

const cr = (p0, p1, p2, p3, u) =>
  0.5 *
  (2 * p1 +
    (p2 - p0) * u +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u +
    (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
/**
 * A smooth body lofted through cross-sections along +z. Each section is [z, top, bottom, halfWidth]; the
 * ring between is a rounded rectangle (superellipse) and the sections are joined by a spline. a0..a1 is
 * the part of each ring to build (radians, 0 = the horse's left side, PI/2 = the top), grow pushes it
 * out (for cloth lying on the body), and closed ends are capped.
 */
function loft(secs, { seg = 18, sub = 3, exp = 2.5, a0 = 0, a1 = Math.PI * 2, grow = 0, cap = true } = {}) {
  const rings = [];
  for (let i = 0; i < secs.length - 1; i++)
    for (let k = 0; k < sub; k++) {
      const u = k / sub;
      const s = [0, 1, 2, 3].map((c) => {
        const q = (j) => secs[Math.max(0, Math.min(secs.length - 1, j))][c];
        return cr(q(i - 1), q(i), q(i + 1), q(i + 2), u);
      });
      rings.push(s);
    }
  rings.push(secs[secs.length - 1]);
  const full = a1 - a0 >= Math.PI * 2 - 1e-6;
  const n = full ? seg : seg + 1;
  const pos = [];
  const e = 2 / exp;
  for (const [z, top, bot, hw] of rings) {
    const cy = (top + bot) / 2,
      hh = Math.max(0.001, (top - bot) / 2);
    for (let j = 0; j < n; j++) {
      const a = a0 + ((a1 - a0) * j) / seg;
      const c = Math.cos(a),
        sn = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** e * (hw + grow),
        y = cy + Math.sign(sn) * Math.abs(sn) ** e * (hh + grow);
      pos.push(x, y, z);
    }
  }
  const idx = [];
  const R = rings.length;
  for (let i = 0; i < R - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n),
        c = (i + 1) * n + j,
        d = (i + 1) * n + ((j + 1) % n);
      idx.push(a, c, b, b, c, d);
    }
  if (cap && full)
    for (const [i, flip] of [
      [0, true],
      [R - 1, false],
    ]) {
      const [z, top, bot] = rings[i];
      const ci = pos.length / 3;
      pos.push(0, (top + bot) / 2, z);
      for (let j = 0; j < seg; j++) {
        const a = i * n + j,
          b = i * n + ((j + 1) % n);
        if (flip) idx.push(ci, a, b);
        else idx.push(ci, b, a);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const mesh = (g, mat) => {
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
};

// the body from the tail to the chest: [z, top of the back, underline, half width]
const BODY = [
  [-1.07, 1.47, 1.35, 0.05],
  [-1.0, 1.55, 1.2, 0.17],
  [-0.88, 1.6, 1.08, 0.25],
  [-0.7, 1.625, 1.01, 0.285],
  [-0.48, 1.63, 1.0, 0.295],
  [-0.28, 1.6, 1.02, 0.29], // the flank tucks up in front of the stifle
  [-0.04, 1.575, 0.97, 0.3],
  [0.22, 1.585, 0.92, 0.3], // the girth: the deepest part of the chest
  [0.45, 1.645, 0.93, 0.27], // withers
  [0.62, 1.62, 0.98, 0.235],
  [0.77, 1.5, 1.06, 0.205], // point of the shoulder
  [0.87, 1.38, 1.13, 0.14],
  [0.92, 1.28, 1.18, 0.04],
];
// the neck along its own +y from where it leaves the chest; the crest is towards -z, the throat +z.
// [along, crest, throat, half width] in loft terms (the loft is turned so its "top" is the crest)
const NECK = [
  [-0.32, 0.3, -0.32, 0.22],
  [-0.05, 0.28, -0.24, 0.19],
  [0.2, 0.22, -0.17, 0.15],
  [0.45, 0.17, -0.12, 0.115],
  [0.62, 0.135, -0.11, 0.095],
  [0.78, 0.1, -0.1, 0.075],
];
// the head from the poll (y 0) to the nose (+y); the face is towards -z, the jaw +z
const HEAD = [
  [-0.11, 0.06, -0.05, 0.05],
  [-0.05, 0.1, -0.11, 0.095],
  [0.07, 0.105, -0.2, 0.12], // the cheeks and jowl
  [0.2, 0.095, -0.13, 0.1],
  [0.35, 0.085, -0.075, 0.08],
  [0.47, 0.082, -0.085, 0.077], // the muzzle
  [0.55, 0.065, -0.07, 0.065],
  [0.6, 0.03, -0.035, 0.03],
];
/**
 * Merge a group's direct mesh children that share a material into one mesh each: the head's ears, eyes
 * and straps don't move on their own, and every mesh is a draw call (twice with shadows).
 */
function bake(group) {
  const byMat = new Map();
  for (const m of group.children) {
    if (!m.isMesh) continue;
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(m);
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const pos = [],
      nor = [],
      idx = [];
    let shadow = false;
    for (const m of list) {
      m.updateMatrix();
      const g = m.geometry.clone().applyMatrix4(m.matrix);
      const base = pos.length / 3;
      const P = g.attributes.position,
        N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        pos.push(P.getX(i), P.getY(i), P.getZ(i));
        nor.push(N.getX(i), N.getY(i), N.getZ(i));
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
      else for (let i = 0; i < P.count; i++) idx.push(base + i);
      g.dispose();
      m.geometry.dispose();
      shadow = shadow || m.castShadow;
      group.remove(m);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const merged = new THREE.Mesh(g, mat);
    merged.castShadow = shadow;
    group.add(merged);
  }
}

/** A loft along +y: built along +z and turned, so the sections' "top" ends up towards -z. */
function loftY(secs, opt) {
  const g = loft(secs, opt);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Two-bone IK: from root a towards target t, lengths l1/l2, bending towards pole. Returns the joint. */
const _u = V(),
  _w = V();
function solve2(a, t, l1, l2, pole, out) {
  _u.subVectors(t, a);
  let c = _u.length();
  const maxC = l1 + l2 - 0.002,
    minC = Math.abs(l1 - l2) + 0.03;
  if (c > maxC) {
    _u.multiplyScalar(maxC / c);
    t.copy(a).add(_u);
    c = maxC;
  } else if (c < minC) {
    _u.multiplyScalar(minC / (c || 1));
    t.copy(a).add(_u);
    c = minC;
  }
  _u.normalize();
  _w.copy(pole).addScaledVector(_u, -pole.dot(_u)).normalize();
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + c * c - l2 * l2) / (2 * l1 * c)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  return out
    .copy(a)
    .addScaledVector(_u, l1 * cosA)
    .addScaledVector(_w, l1 * sinA);
}

const _p = V(),
  _q = V(),
  _k = V(),
  _f = V(),
  _h = V(),
  _poleF = V(0, -0.1, 1),
  _poleH = V(0, -0.1, -1),
  _flip = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI);

export class Horse {
  constructor(coatIndex = 0, silkColor = 0xd93a3a, quality = 1) {
    const coat = COATS[coatIndex % COATS.length];
    this.coat = coat;
    // rough enough that the sun's broad highlight (tone-mapped) doesn't wash the chest and belly out to a
    // peach, skin-like patch on darker coats; a little sheen stays
    const body = new THREE.MeshStandardMaterial({ color: coat.body, roughness: 0.8, metalness: 0.02 });
    const mane = new THREE.MeshStandardMaterial({ color: coat.mane, roughness: 0.9 });
    const sock = new THREE.MeshStandardMaterial({ color: coat.sock, roughness: 0.6 });
    const hoofM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48 }); // a waxed wall
    const dark = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 0.6 });
    const cloth = new THREE.MeshStandardMaterial({ color: silkColor, roughness: 0.7 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7 });
    this.mats = [body, mane, sock, hoofM, dark, leather, cloth, white];
    // black points, as on a real bay or dun: the leg's black doesn't stop in a line at the knee but shades
    // up through the forearm and gaskin into the coat (painted per vertex, 0 = top of the bone, 1 = the joint)
    let upper = body;
    const fadeUp = (m) => {
      if (!coat.points) return m;
      const pos = m.geometry.attributes.position;
      const col = new Float32Array(pos.count * 3);
      const a = new THREE.Color(coat.body),
        b = new THREE.Color(coat.sock),
        c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.smoothstep(pos.getY(i), 0.35, 0.97);
        c.copy(a)
          .lerp(b, t)
          .toArray(col, i * 3);
      }
      m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return m;
    };
    if (coat.points) {
      upper = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 });
      this.mats.push(upper);
    }

    const root = (this.root = new THREE.Group()); // follows the ground, yaw and pitch
    const torso = (this.torso = new THREE.Group()); // bobs and rocks with the gait
    root.add(torso);

    // the body is one smooth shape, from the tail to the chest
    const hi = quality >= 1;
    torso.add(mesh(loft(BODY, { seg: hi ? 22 : 14, sub: hi ? 3 : 2 }), body));
    // neck and head
    const neck = (this.neck = new THREE.Group());
    neck.position.set(0, 1.4, 0.68);
    neck.rotation.x = 0.72;
    torso.add(neck);
    neck.add(mesh(loftY(NECK, { seg: hi ? 16 : 12, sub: hi ? 3 : 2 }), body));
    // the mane lies along the crest
    const maneG = loftY(
      [
        [-0.12, 0.035, -0.035, 0.03],
        [0.2, 0.05, -0.05, 0.035],
        [0.55, 0.04, -0.04, 0.03],
        [0.82, 0.025, -0.025, 0.02],
      ],
      { seg: 8, sub: 2 },
    );
    const maneM = mesh(maneG, mane);
    maneM.position.set(0.03, 0, 0);
    maneM.rotation.x = 0.19;
    maneM.position.z = -0.27;
    neck.add(maneM);
    const head = (this.head = new THREE.Group());
    head.position.set(0, 0.72, 0.0);
    head.rotation.x = 1.65;
    neck.add(head);
    head.add(mesh(loftY(HEAD, { seg: hi ? 16 : 12, sub: 2, exp: 2.2 }), body));
    if (coat.blaze) {
      const bl = mesh(
        loftY(
          [
            [0.0, 0.03, -0.03, 0.035],
            [0.25, 0.02, -0.02, 0.025],
            [0.5, 0.025, -0.025, 0.04],
          ],
          { seg: 8, sub: 2 },
        ),
        white,
      );
      bl.position.z = -0.085;
      bl.rotation.x = 0.02;
      head.add(bl);
    }
    const earDir = V(0, -0.45, -0.9).normalize();
    for (const sx of [1, -1]) {
      const eg = new THREE.ConeGeometry(0.038, 0.16, 7);
      eg.scale(1, 1, 0.55); // flat, cupped ears
      eg.translate(0, 0.08, 0);
      const ear = mesh(eg, body);
      ear.position.set(0.06 * sx, -0.06, -0.05);
      ear.quaternion.setFromUnitVectors(UP, V(0.25 * sx, earDir.y, earDir.z).normalize());
      // a real ear is an open cup: a dark hollow facing forward, and on a bay or dun a black tip
      const hg = new THREE.ConeGeometry(0.026, 0.12, 6);
      hg.scale(1, 1, 0.4);
      hg.translate(0, 0.07, 0.012); // on the forward face
      // (head-level parts with the ear's pose, so bake() merges them: no extra draw calls)
      const onEar = (g, m) => {
        const x = mesh(g, m);
        x.position.copy(ear.position);
        x.quaternion.copy(ear.quaternion);
        head.add(x);
      };
      onEar(hg, dark);
      if (coat.points) {
        const tg = new THREE.ConeGeometry(0.0135, 0.054, 7); // hugs the ear's own taper from 2/3 up
        tg.scale(1, 1, 0.58);
        tg.translate(0, 0.135, 0);
        onEar(tg, mane);
      }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), dark);
      eye.position.set(0.108 * sx, 0.1, -0.045);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 5), dark);
      nostril.scale.set(0.7, 1.3, 1);
      nostril.position.set(0.042 * sx, 0.555, -0.035);
      head.add(ear, eye, nostril);
    }
    const fore = mesh(new THREE.ConeGeometry(0.05, 0.13, 6), mane); // forelock
    fore.position.set(0, -0.02, -0.11);
    fore.rotation.x = -2.2;
    head.add(fore);
    // bridle: brow band, cheek straps and noseband, and the bit where the reins attach
    const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.014, 5, 16), leather);
    band.position.set(0, 0.37, -0.005);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.088, 0.088, 0.088 * 0.95);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 5, 16, Math.PI), leather);
    brow.position.set(0, -0.03, 0.0);
    brow.rotation.set(Math.PI / 2, 0, Math.PI);
    brow.scale.set(0.1, 0.12, 0.1);
    head.add(band, brow);
    for (const sx of [1, -1]) {
      const strap = cyl(0.006, 0.006, leather, 4);
      place(strap, V(0.1 * sx, -0.02, 0.0), V(0.083 * sx, 0.45, 0.0));
      head.add(strap);
    }
    this.bit = [new THREE.Object3D(), new THREE.Object3D()];
    this.bit[0].position.set(0.075, 0.46, 0.04);
    this.bit[1].position.set(-0.075, 0.46, 0.04);
    head.add(...this.bit);

    // saddle cloth and saddle lie on the back, built from the body's own shape
    const under = BODY.filter(([z]) => z > -0.4 && z < 0.4);
    const cloth3 = new THREE.MeshStandardMaterial({
      color: silkColor,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    this.mats.push(cloth3);
    const clothG = loft(
      [
        [-0.34, ...BODY.slice(5, 6)[0].slice(1)],
        ...under.filter(([z]) => z > -0.3 && z < 0.3),
        [0.3, 1.6, 0.925, 0.295],
      ],
      { seg: 16, sub: 2, a0: 0.15, a1: Math.PI - 0.15, grow: 0.012, cap: false },
    );
    const flaps = mesh(clothG, cloth3);
    // the white edging along the bottom of the cloth
    const trimG = loft(
      [
        [-0.34, 1.6, 1.02, 0.29],
        [-0.04, 1.575, 0.97, 0.3],
        [0.3, 1.6, 0.925, 0.295],
      ],
      { seg: 4, sub: 2, a0: 0.1, a1: 0.19, grow: 0.016, cap: false },
    );
    const trimG2 = trimG.clone();
    trimG2.scale(-1, 1, 1);
    const trim = mesh(trimG, white),
      trim2 = mesh(trimG2, white);
    trim2.material = white;
    const seat = blob(1, 0.19, 0.06, 0.27, leather, 14);
    seat.position.set(0, 1.62, -0.01);
    const cantle = blob(1, 0.13, 0.07, 0.05, leather, 10);
    cantle.position.set(0, 1.65, -0.24);
    const pommel = blob(1, 0.1, 0.06, 0.06, leather, 10);
    pommel.position.set(0, 1.66, 0.22);
    // the girth runs under the belly just behind the elbows
    const girthG = loft(
      [
        [0.2, 1.585, 0.92, 0.3],
        [0.3, 1.6, 0.925, 0.295],
      ],
      { seg: 16, sub: 1, a0: Math.PI + 0.25, a1: Math.PI * 2 - 0.25, grow: 0.01, cap: false },
    );
    const girth = mesh(girthG, leather);
    girth.material = new THREE.MeshStandardMaterial({
      color: 0x5a3018,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    this.mats.push(girth.material);
    torso.add(flaps, trim, trim2, seat, cantle, pommel, girth);
    this.saddle = new THREE.Object3D();
    this.saddle.position.set(0, 1.65, -0.02);
    torso.add(this.saddle);
    bake(head);
    bake(torso);
    // legs
    this.legs = LEGS.map((L) => {
      // forearm or gaskin: muscle at the top, tapering into the joint
      const a = L.front
        ? limb(
            [
              [0, 0.0],
              [0.0, 0.075],
              [0.18, 0.088],
              [0.5, 0.07],
              [0.85, 0.05],
              [1, 0.052],
            ],
            upper,
            hi ? 10 : 7,
          )
        : limb(
            [
              [0, 0.0],
              [0.0, 0.09],
              [0.25, 0.088],
              [0.6, 0.06],
              [0.9, 0.045],
              [1, 0.05],
            ],
            upper,
            hi ? 10 : 7,
          );
      fadeUp(a);
      const b = cyl(0.046, 0.04, sock, hi ? 8 : 6); // cannon bone
      const p = cyl(0.04, 0.046, sock, hi ? 8 : 6); // pastern
      const hg = hoofGeometry(coat.sock, hi);
      const hoof = mesh(hg, hoofM);
      const knee = L.front ? blob(1, 0.058, 0.07, 0.06, sock, 10) : blob(1, 0.052, 0.07, 0.075, sock, 10);
      const fet = blob(1, 0.052, 0.055, 0.062, sock, 8);
      root.add(a, b, p, hoof, knee, fet);
      return {
        ...L,
        a,
        b,
        p,
        hoof,
        knee,
        fet,
        hip: V(L.x, L.y, L.z),
        world: V(),
        down: true,
        phase: 0,
      };
    });

    // tail: a chain of points with a little physics
    this.tailM = [];
    this.tail = [];
    const TAIL_N = 7;
    for (let i = 0; i < TAIL_N; i++) {
      this.tail.push({ p: V(), o: V() });
      if (i) {
        // a thin dock, then the hair fans out and thins to the end
        const r0 = i === 1 ? 0.04 : 0.05 + i * 0.003,
          r1 = i === 1 ? 0.05 : i === TAIL_N - 1 ? 0.02 : 0.053 + i * 0.003;
        const m = cyl(r0, r1, mane, 7);
        this.tailM.push(m); // tail links live in world space: attach() adds them to the scene
      }
    }
    this.tailRoot = new THREE.Object3D();
    this.tailRoot.position.set(0, 1.5, -1.03);
    torso.add(this.tailRoot);

    this.gait = 'walk';
    this.phase = 0;
    this.offs = GAITS.walk.off.slice();
    this.pitch = 0;
    this.bobY = 0;
    this.inited = false;
    this.onStep = null;
    this.air = false;
    this.airT = 0;
    this.lean = 0;
    if (!hi) {
      for (const L of this.legs) {
        L.knee.castShadow = L.fet.castShadow = L.p.castShadow = L.hoof.castShadow = false;
      }
    }
  }

  attach(scene) {
    scene.add(this.root);
    for (const m of this.tailM) scene.add(m);
  }
  detach() {
    this.root.removeFromParent();
    for (const m of this.tailM) m.removeFromParent();
  }
  dispose() {
    this.detach();
    this.root.traverse((o) => o.geometry && o.geometry.dispose());
    for (const m of this.tailM) m.geometry.dispose();
    for (const m of this.mats) m.dispose();
  }

  /**
   * r: the rider state from the simulation (x, z, y, yaw, vx, vz, air, vy...).
   * ground(x, z): terrain height.
   */
  update(r, dt, ground, t) {
    const root = this.root;
    const fx = Math.sin(r.yaw),
      fz = Math.cos(r.yaw);
    const v = r.vx * fx + r.vz * fz;
    const speed = Math.abs(v);

    // pick the gait (with a little hysteresis)
    const g0 = this.gait;
    let g = g0;
    const up = { walk: 3.4, trot: 7, canter: 11.5 },
      down = { trot: 2.8, canter: 6.2, gallop: 10.6 };
    if (g === 'walk' && speed > up.walk) g = 'trot';
    else if (g === 'trot' && speed > up.trot) g = 'canter';
    else if (g === 'canter' && speed > up.canter) g = 'gallop';
    else if (g === 'gallop' && speed < down.gallop) g = 'canter';
    else if (g === 'canter' && speed < down.canter) g = 'trot';
    else if (g === 'trot' && speed < down.trot) g = 'walk';
    this.gait = g;
    const G = GAITS[g];
    for (let k = 0; k < 4; k++) {
      let d = G.off[k] - this.offs[k];
      d -= Math.round(d);
      this.offs[k] += d * Math.min(1, dt * 6);
    }

    // stride frequency (cycles per second) and how far a planted hoof travels back
    let freq;
    if (g === 'walk') freq = 0.45 + speed * 0.28;
    else if (g === 'trot') freq = 1.25 + speed * 0.03;
    else if (g === 'canter') freq = 1.5 + speed * 0.012;
    else freq = 2.0 + (speed - 11) * 0.035;
    const standing = speed < 0.15 && !r.air;
    if (!standing) this.phase += freq * dt;
    // how far the body travels over a planted hoof (beyond what a leg can reach the hoof slips a touch)
    const stride = Math.min(1.3, (speed * G.duty) / freq);

    // body pose: follow the ground's slope, bob and rock with the gait, rear up in the air
    const gF = ground(r.x + fx * 0.8, r.z + fz * 0.8),
      gB = ground(r.x - fx * 0.8, r.z - fz * 0.8);
    let pitch = -Math.atan2(gF - gB, 1.6);
    const cyc = this.phase * Math.PI * 2;
    let bob = standing
      ? 0
      : (g === 'trot' || g === 'walk' ? Math.abs(Math.sin(cyc)) : 0.5 + 0.5 * Math.sin(cyc)) * G.bob;
    let rock = standing ? 0 : Math.sin(cyc + 1.2) * G.rock;
    if (r.air) {
      this.airT += dt;
      pitch += r.vy > 0 ? -0.22 : 0.18 * Math.min(1, -r.vy / 4);
      bob = 0;
      rock = 0;
    } else this.airT = 0;
    this.pitch += (pitch - this.pitch) * Math.min(1, dt * 10);
    root.position.set(r.x, r.y, r.z);
    root.rotation.set(0, r.yaw, 0);
    this.torso.position.y = bob - 0.03;
    this.torso.rotation.x = this.pitch + rock;
    // lean into turns a touch
    const turn = this.lastYaw === undefined ? 0 : (r.yaw - this.lastYaw) / Math.max(dt, 1e-3);
    this.lastYaw = r.yaw;
    this.lean += (Math.max(-0.25, Math.min(0.25, -turn * speed * 0.02)) - this.lean) * Math.min(1, dt * 5);
    this.torso.rotation.z = this.lean;
    // neck pumps at the canter and gallop, the head stays fairly level
    const pump =
      g === 'gallop' || g === 'canter'
        ? Math.sin(cyc - 0.6) * 0.1
        : g === 'walk'
          ? Math.sin(cyc * 2) * 0.04
          : 0;
    this.neck.rotation.x = 0.72 + pump + (speed > 11 ? 0.25 : speed * 0.02) + (r.air ? -0.15 : 0);
    this.head.rotation.x = 1.65 - pump * 0.6 - (speed > 11 ? 0.3 : speed * 0.02) + (r.air ? -0.1 : 0);
    root.updateMatrixWorld(true);

    // legs
    for (let k = 0; k < 4; k++) {
      const L = this.legs[k];
      let ph = (((this.phase + this.offs[k]) % 1) + 1) % 1;
      let dz,
        lift = 0;
      if (ph < G.duty) dz = stride * (0.5 - ph / G.duty);
      else {
        const u = (ph - G.duty) / (1 - G.duty);
        dz = stride * (-0.5 + u);
        lift = Math.sin(Math.PI * u) * G.lift * (0.5 + Math.min(1, speed / 8) * 0.7);
      }
      const wasDown = L.down;
      L.down = ph < G.duty;
      if (standing) {
        dz = 0;
        lift = 0;
        L.down = true;
      }
      // the hoof's spot in the horse's frame (ignoring the torso's bob and pitch), to the world
      _p.set(L.x * 0.92, 0, L.z + dz + (L.front ? 0.06 : 0.02));
      _p.applyMatrix4(root.matrixWorld);
      if (r.air) {
        // over a fence: the front legs fold up tight, the hind legs trail and then tuck
        const s = Math.min(1, this.airT * 5);
        if (L.front) _q.set(L.x * 0.92, 0.72, L.z + 0.18);
        else _q.set(L.x * 0.92, 0.5 + (r.vy < 0 ? 0.12 : 0), L.z - 0.38);
        _q.applyMatrix4(root.matrixWorld);
        _p.lerp(_q, s);
      } else {
        _p.y = ground(_p.x, _p.z) + lift;
      }
      L.world.copy(_p);
      if (L.down && !wasDown && !r.air && this.onStep && speed > 0.5) this.onStep(k, _p, speed, k);
      // into the torso's frame. The fetlock sits above and behind the hoof (the pastern slopes);
      // a lifted hoof flips back under the leg
      this.torso.worldToLocal(_f.copy(_p));
      const hoofZ = _f.z;
      _f.y += FETLOCK;
      _f.z -= L.front ? 0.06 : 0.07;
      if (!L.down && !r.air) _f.z += L.front ? -0.07 : 0.04;
      if (r.air && L.front) _f.z -= 0.08;
      // the shoulder and thigh swing the root after the hoof: forward and a little down as it reaches
      const reach = Math.max(-0.8, Math.min(0.8, _f.z - L.z));
      _h.set(L.x, L.y - Math.abs(reach) * 0.11, L.z + reach * 0.24);
      const knee = solve2(_h, _f, L.l1, L.l2, L.front ? _poleF : _poleH, _k);
      // torso-local to root-local
      this.torso.updateMatrix();
      _h.applyMatrix4(this.torso.matrix);
      knee.applyMatrix4(this.torso.matrix);
      _f.applyMatrix4(this.torso.matrix);
      place(L.a, _h, knee);
      place(L.b, knee, _f);
      L.knee.position.copy(knee);
      L.knee.quaternion.copy(L.b.quaternion);
      L.fet.position.copy(_f);
      // pastern down to the hoof; the hoof sits flat on the ground when planted
      _q.set(0, 0, 0);
      if (r.air || !L.down) {
        // hanging: the pastern carries on from the cannon, the hoof turned back
        _d.subVectors(_f, knee).normalize();
        _q.copy(_f).addScaledVector(_d, FETLOCK - 0.06);
        if (r.air && L.front) _q.copy(_f).add(_w.set(0, -0.03, -0.12));
      } else {
        this.torso.worldToLocal(_q.copy(_p));
        _q.z = hoofZ;
        _q.y += 0.07;
        _q.applyMatrix4(this.torso.matrix);
      }
      place(L.p, _f, _q);
      L.hoof.position.copy(_q);
      L.hoof.position.y -= 0.07;
      if (r.air || !L.down) {
        L.hoof.quaternion.copy(L.p.quaternion);
        L.hoof.position.copy(_q).addScaledVector(_d.subVectors(_q, _f).normalize(), 0.02);
        L.hoof.quaternion.multiply(_flip);
      } else L.hoof.quaternion.identity();
    }

    // tail
    this.tailRoot.getWorldPosition(_p);
    const T = this.tail;
    if (!this.inited) {
      for (let i = 0; i < T.length; i++) {
        T[i].p.set(_p.x - fx * i * 0.11, _p.y - i * 0.09, _p.z - fz * i * 0.11);
        T[i].o.copy(T[i].p);
      }
      this.inited = true;
    }
    T[0].p.copy(_p);
    T[0].o.copy(_p);
    // the dock (first link) points back and down from the rump
    const swish = Math.sin(t * 2.3 + r.id) * 0.06;
    _q.set(-fx * 0.12 + fz * swish, -0.05, -fz * 0.12 - fx * swish).add(_p);
    T[1].p.lerp(_q, 0.6);
    const step = Math.min(dt, 1 / 30);
    for (let i = 2; i < T.length; i++) {
      const n = T[i];
      const vx = (n.p.x - n.o.x) * 0.92,
        vy = (n.p.y - n.o.y) * 0.92,
        vz = (n.p.z - n.o.z) * 0.92;
      n.o.copy(n.p);
      n.p.x += vx;
      n.p.y += vy - 9.8 * step * step * 1.5;
      n.p.z += vz;
    }
    for (let it = 0; it < 3; it++)
      for (let i = 1; i < T.length; i++) {
        const a = T[i - 1].p,
          b = T[i].p;
        _d.subVectors(b, a);
        const len = _d.length() || 1e-4;
        const want = i === 1 ? 0.13 : 0.12;
        const diff = (len - want) / len;
        if (i === 1) b.addScaledVector(_d, -diff);
        else {
          a.addScaledVector(_d, i === 2 ? 0 : diff * 0.5);
          b.addScaledVector(_d, -diff * (i === 2 ? 1 : 0.5));
        }
      }
    for (let i = 1; i < T.length; i++) {
      const gnd = ground(T[i].p.x, T[i].p.z) + 0.05;
      if (T[i].p.y < gnd) T[i].p.y = gnd;
      place(this.tailM[i - 1], T[i - 1].p, T[i].p);
      this.tailM[i - 1].scale.y *= 1.18;
    }
  }

  /** World positions of the two ends of the bit, for the reins. */
  bitWorld(i, out) {
    return this.bit[i].getWorldPosition(out);
  }
}
