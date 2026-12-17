/* Palmora: people on the beach. Sunbathers lying back on the loungers under the umbrellas, and others stretched
   out flat on towels on the sand, in swimsuits, by day and in fair weather (they pack up at dusk or when it rains).
   A real figure's proportions at 1.7 m: head, neck, chest and belly, hips, arms down by the sides, a knee up now and
   then, sunglasses. They don't move, so they cost next to nothing: every figure is one instance of one mesh per
   pose, its skin, swimsuit, top and hair coloured per instance in the shader (a part number on each vertex picks
   which), and only those within 120 m of you are drawn (70 on Low): five draws in all, towels included (three on Low, which
   keeps to the straight-legged poses) */
'use strict';

const BCH = { built: false, slots: [], t: 0 };
const BCH_SKIN = [0xf3cfa6, 0xe8b88a, 0xd09a6a, 0xb57a4e, 0x8d5a36, 0x6a4129, 0xf6d9bd];
const BCH_SUIT = [
  0xe63946, 0x1d3557, 0x2a9d8f, 0xf4a261, 0x111111, 0xffffff, 0xff70a6, 0x3a86ff, 0xffbe0b, 0x6a4c93,
];
const BCH_HAIR = [0x1f140d, 0x3b2516, 0x6b4426, 0xc9a25e, 0xe2c88a, 0x111111, 0x8a3b1d];
const BCH_TOWEL = [0xe63946, 0x457b9d, 0xf4a261, 0x2a9d8f, 0xffffff, 0xffb4c6, 0x8338ec, 0xffd23f];
const BCH_N = () => (Q().env ? 60 : 16);
const BCH_R = () => (Q().env ? 120 : 70); // how far off they're drawn

// a limb: a tube from a (radius ra) to b (radius rb), tapering as a real thigh, calf or forearm does, with a round
// end at b so the next part runs on from it without a seam
const BCH_up = new THREE.Vector3(0, 1, 0),
  BCH_d = new THREE.Vector3(),
  BCH_m4 = new THREE.Matrix4();
function BCH_limb(B, ra, rb, a, b, seg) {
  BCH_d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const l = BCH_d.length();
  const g = new THREE.CylinderGeometry(rb, ra, l, seg || 10, 1, true);
  g.applyMatrix4(
    BCH_m4.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(BCH_up, BCH_d.normalize())),
  );
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  VH_add(B, g, 0xffffff);
  g.dispose();
  VH_ell(B, 0xffffff, rb, rb, rb, b[0], b[1], b[2], 0, 0, 0, Math.max(6, (seg || 10) - 4));
}
// segments round the body: fewer on Low
const BCH_SEG = () => (Q().env ? 18 : 10);
// a skin lofted through rings: st is [a, half-width, half-thickness, offset out, part] along the body; at3(a, X, Z)
// places a point; ends capped. Normals are smoothed across the rings, so it shades as one surface
function BCH_loft(B, part, st, at3, seg) {
  const pos = [],
    tags = [],
    idx = [];
  for (const q of st)
    for (let k = 0; k < seg; k++) {
      const th = (k / seg) * Math.PI * 2;
      let X = Math.cos(th) * q[2];
      if (X < 0) X *= 0.8; // the back: flatter
      pos.push(...at3(q[0], q[3] + X, Math.sin(th) * q[1]));
      tags.push(q[4]);
    }
  for (let i = 0; i < st.length - 1; i++)
    for (let k = 0; k < seg; k++) {
      const a = i * seg + k,
        b = i * seg + ((k + 1) % seg),
        c = (i + 1) * seg + k,
        d = (i + 1) * seg + ((k + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  const n = st.length;
  for (const [ring, dir] of [
    [0, -1],
    [n - 1, 1],
  ]) {
    const q = st[ring],
      ci = pos.length / 3;
    pos.push(...at3(q[0] + dir * 0.012, q[3], 0));
    tags.push(q[4]);
    for (let k = 0; k < seg; k++) {
      const a = ring * seg + k,
        b = ring * seg + ((k + 1) % seg);
      if (dir < 0) idx.push(ci, a, b);
      else idx.push(ci, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  VH_add(B, g, 0xffffff);
  for (const i of idx) part.push(tags[i]);
  g.dispose();
}
// one figure lying back at angle phi (0 flat on the ground, about 54 degrees on a lounger's back rest), the hips at
// (0, py, 0), the legs out along +x, the head up the slope. Built to a real adult's measures at 1.7 m: the torso one
// smooth run from the hips to a chest that takes in the shoulders (no ball joints), the limbs tapering from the
// hip and shoulder down to the ankle and wrist. Each part is tagged 0 skin, 1 swimsuit, 2 top, 3 hair, 4 black
// (sunglasses)
function BCH_figure(phi, py, knee) {
  const B = VH_geo(),
    part = [],
    sg = (n) => (Q().env ? n : Math.max(5, Math.round(n * 0.5)));
  const tag = (id, f) => {
    const n0 = B.pos.length / 3;
    f();
    for (let i = n0; i < B.pos.length / 3; i++) part.push(id);
  };
  const dx = -Math.cos(phi),
    dy = Math.sin(phi), // up the back
    nx = Math.sin(phi),
    ny = Math.cos(phi); // out of the chest
  const at = (a, o) => [a * dx + o * nx, py + a * dy + o * ny];
  const P = (a, o, z) => {
    const q = at(a, o);
    return [q[0], q[1], z];
  };
  const rz = Math.PI / 2 - phi; // turns an upright part to lie along the back (up it towards -x)
  const W = 0xffffff;
  // the torso: one smooth skin lofted through a real body's sections, from below the seat up past the hips, in at
  // the waist, out over the ribs to the chest and the breadth of the shoulders, then in to the neck; the back a
  // little flatter than the front. The swimsuit is cut in by tagging rings (each edge doubled, so it's a clean line)
  const ST = [
    [-0.1, 0.085, 0.055, 0, 1],
    [-0.06, 0.14, 0.08, 0, 1],
    [0.0, 0.162, 0.09, 0, 1],
    [0.07, 0.154, 0.085, 0, 1],
    [0.07, 0.154, 0.085, 0, 0],
    [0.17, 0.13, 0.076, 0, 0],
    [0.26, 0.146, 0.084, 0.003, 0],
    [0.315, 0.158, 0.09, 0.004, 0],
    [0.315, 0.158, 0.09, 0.004, 2],
    [0.4, 0.176, 0.092, 0.004, 2],
    [0.4, 0.176, 0.092, 0.004, 0],
    [0.45, 0.186, 0.082, 0, 0],
    [0.5, 0.148, 0.066, -0.004, 0],
    [0.535, 0.07, 0.048, -0.004, 0],
  ];
  const at3 = (a, X, Z) => [a * dx + X * nx, py + a * dy + X * ny, Z];
  BCH_loft(B, part, ST, at3, BCH_SEG());
  tag(0, () => {
    // the deltoids: the shoulder's round, run into the top of the arm
    for (const sd of [-1, 1]) {
      const [sx, sy] = at(0.44, -0.005);
      VH_ell(B, W, 0.052, 0.062, 0.058, sx, sy, sd * 0.172, 0, 0, rz, sg(10));
    }
    // the neck, a little narrower at the head
    BCH_limb(B, 0.06, 0.052, P(0.47, -0.01, 0), P(0.585, 0.0, 0), sg(10));
  });
  // the bust (on a man it takes the skin's colour, and is the chest muscle)
  tag(2, () => {
    const [tx, ty] = at(0.36, 0.045);
    VH_ell(B, W, 0.068, 0.062, 0.15, tx, ty, 0, 0, 0, rz, sg(12));
  });
  // the head lying back, face up: skull, jaw and nose; the hair round the back of it; dark lenses on the face
  tag(0, () => {
    const [hx, hy] = at(0.68, 0.02);
    VH_ell(B, W, 0.098, 0.115, 0.078, hx, hy, 0, 0, 0, rz, sg(14));
    const [jx, jy] = at(0.62, 0.03);
    VH_ell(B, W, 0.062, 0.05, 0.055, jx, jy, 0, 0, 0, rz, sg(10));
    const [ox, oy] = at(0.665, 0.115);
    VH_ell(B, W, 0.022, 0.03, 0.014, ox, oy, 0, 0, 0, rz, sg(6));
  });
  tag(3, () => {
    const [qx, qy] = at(0.705, -0.015);
    VH_ell(B, W, 0.098, 0.118, 0.084, qx, qy, 0, 0, 0, rz, sg(12));
  });
  tag(4, () => {
    for (const sd of [-1, 1]) {
      const [gx, gy] = at(0.695, 0.104);
      VH_ell(B, W, 0.012, 0.022, 0.03, gx, gy, sd * 0.034, 0, 0, rz, sg(8));
    }
    const [bx, by] = at(0.7, 0.108);
    VH_box(B, W, 0.008, 0.008, 0.02, bx, by, 0, 0, 0, rz);
  });
  // the arms down by the sides, the elbows a little out, the hands resting by the hips
  tag(0, () => {
    for (const sd of [-1, 1]) {
      const sh = P(0.44, -0.01, sd * 0.185),
        el = P(0.19, 0.0, sd * 0.215),
        wr = P(-0.05, 0.03, sd * 0.2);
      BCH_limb(B, 0.046, 0.036, sh, el, sg(10));
      BCH_limb(B, 0.036, 0.026, el, wr, sg(10));
      VH_ell(B, W, 0.05, 0.018, 0.034, wr[0] + 0.04, wr[1], wr[2], 0, 0, 0, sg(8));
    }
  });
  // the legs: thighs thick at the hip and tapering to the knee, calves to a slim ankle; one straight, the other
  // straight or with its knee drawn up
  tag(0, () => {
    for (const sd of [-1, 1]) {
      const hip = [0.04, py - 0.005, sd * 0.088];
      const up = knee && sd > 0;
      const kn = up ? [0.4, py + 0.24, sd * 0.1] : [0.48, py - 0.02, sd * 0.088];
      const an = up ? [0.76, py - 0.04, sd * 0.1] : [0.9, py - 0.035, sd * 0.084];
      BCH_limb(B, 0.085, 0.05, hip, kn, sg(12));
      // the calf: fuller just below the knee, then down to the ankle
      const mid = [kn[0] + (an[0] - kn[0]) * 0.3, kn[1] + (an[1] - kn[1]) * 0.3, kn[2]];
      BCH_limb(B, 0.05, 0.052, kn, mid, sg(12));
      BCH_limb(B, 0.052, 0.03, mid, an, sg(12));
      // the foot: flat on the ground for the bent leg, toes up for a straight one
      if (up) VH_ell(B, W, 0.11, 0.028, 0.042, an[0] + 0.07, an[1] - 0.012, an[2], 0, 0, 0, sg(8));
      else VH_ell(B, W, 0.036, 0.1, 0.04, an[0] + 0.02, an[1] + 0.06, an[2], 0, 0, 0.3, sg(8));
    }
  });
  const g = VH_build(B);
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  return g;
}
function BCH_mesh(geo) {
  const n = BCH_N();
  for (const k of ['aSkin', 'aSuit', 'aTop', 'aHair'])
    geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float part;\nattribute vec3 aSkin;\nattribute vec3 aSuit;\nattribute vec3 aTop;\nattribute vec3 aHair;\nvarying vec3 vPC;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPC = part < 0.5 ? aSkin : part < 1.5 ? aSuit : part < 2.5 ? aTop : part < 3.5 ? aHair : vec3(0.03);',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPC;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPC;');
  };
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.count = 0;
  m.frustumCulled = false;
  m.castShadow = Q().shadows;
  scene.add(m);
  return m;
}
// is this patch of sand clear for a towel: no lounger or umbrella pole of any umbrella on it, and nothing solid (a
// palm, a tower's legs, a kiosk)
function BCH_clear(x0, z0, x1, z1) {
  for (const u of BEACH.umbrellas || []) {
    if (u.x + 1.3 < x1 && u.x + 3.2 > x0 && u.z - 1.3 < z1 && u.z + 1.0 > z0) return false;
    if (u.x + 0.45 > x0 && u.x - 0.45 < x1 && u.z + 0.45 > z0 && u.z - 0.45 < z1) return false;
  }
  for (const c of colsNear(x0, z0, x1, z1))
    if (c.x0 < x1 && c.x1 > x0 && c.z0 < z1 && c.z1 > z0) return false;
  return true;
}
function BCH_build() {
  BCH.built = true;
  BCH.lounge = BCH_mesh(BCH_figure(0.94, 0.44, false));
  BCH.loungeK = BCH_mesh(BCH_figure(0.94, 0.44, true));
  BCH.flat = BCH_mesh(BCH_figure(0, 0.11, false));
  BCH.flatK = BCH_mesh(BCH_figure(0, 0.11, true));
  BCH.towel = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.0, 0.012, 0.9).translate(0.03, 0.006, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    BCH_N(),
  );
  BCH.towel.count = 0;
  BCH.towel.frustumCulled = false;
  BCH.towel.receiveShadow = true;
  scene.add(BCH.towel);
  // every place someone might be: about half the loungers, and towels laid out a few metres off from an umbrella
  // (fixed by the place, so the same people are there each time you come back)
  for (const u of BEACH.umbrellas || []) {
    for (const lz of [u.z - 0.9, u.z + 0.6]) {
      const h = W_hash(u.x * 1.3 + lz, lz * 0.7);
      if (h < 0.5)
        BCH.slots.push({ x: u.x + 1.52, z: lz, h: 0, lounge: true, k: h < 0.16, c: W_hash(lz, u.x) });
    }
    const h2 = W_hash(u.z * 0.9, u.x * 0.4);
    if (h2 < 0.45) {
      const x = u.x - 3.6 - h2 * 3,
        z = u.z + (W_hash(u.x, u.z) - 0.5) * 3;
      if (isLandXZ(x - 1.1, z) && isLandXZ(x + 1.2, z) && BCH_clear(x - 1.15, z - 0.8, x + 1.2, z + 0.8))
        BCH.slots.push({
          x,
          z,
          h: (W_hash(z, x) - 0.5) * 0.5,
          lounge: false,
          k: h2 < 0.12,
          c: W_hash(z * 1.7, x),
        });
    }
  }
}
const BCH_M = new THREE.Matrix4(),
  BCH_Q = new THREE.Quaternion(),
  BCH_P = new THREE.Vector3(),
  BCH_S = new THREE.Vector3(1, 1, 1),
  BCH_Y = new THREE.Vector3(0, 1, 0),
  BCH_C = new THREE.Color();
function BCH_update(dt) {
  if (STATE !== 'play') return;
  if ((BCH.t -= dt) > 0) return;
  BCH.t = 1;
  if (!BCH.built) BCH_build();
  const me = playerXYZ(),
    out = S.time > 8 && S.time < 19 && WEATHER.rain < 0.15 && !PL.indoor;
  const meshes = [BCH.lounge, BCH.loungeK, BCH.flat, BCH.flatK],
    cnt = [0, 0, 0, 0];
  let nt = 0;
  if (out && me.x > 560)
    for (const s of BCH.slots) {
      if (Math.abs(s.x - me.x) > BCH_R() || Math.abs(s.z - me.z) > BCH_R()) continue;
      const k = (s.lounge ? 0 : 2) + (s.k && Q().env ? 1 : 0),
        m = meshes[k],
        i = cnt[k];
      if (i >= BCH_N()) continue;
      cnt[k]++;
      BCH_Q.setFromAxisAngle(BCH_Y, s.h); // (the figures lie with their legs out along +x: towards the sea)
      BCH_M.compose(
        BCH_P.set(
          s.x,
          groundAt(s.x, s.z) + (s.lounge ? (Q().env ? 0 : -0.05) : 0.012) /* (Low's loungers sit lower) */,
          s.z,
        ),
        BCH_Q,
        BCH_S,
      );
      m.setMatrixAt(i, BCH_M);
      const c = s.c,
        pick = (a, f) => a[Math.floor(((c * f) % 1) * a.length)];
      const skin = pick(BCH_SKIN, 7.13),
        suit = pick(BCH_SUIT, 13.7),
        woman = (c * 31.3) % 1 < 0.5;
      BCH_set(m, 'aSkin', i, skin);
      BCH_set(m, 'aSuit', i, suit);
      BCH_set(m, 'aTop', i, woman ? suit : skin);
      BCH_set(m, 'aHair', i, pick(BCH_HAIR, 5.71));
      if (!s.lounge && nt < BCH_N()) {
        BCH.towel.setMatrixAt(nt, BCH_M);
        BCH.towel.setColorAt(nt++, BCH_C.setHex(pick(BCH_TOWEL, 3.37)));
      }
    }
  meshes.forEach((m, k) => {
    m.count = cnt[k];
    m.visible = cnt[k] > 0;
    m.instanceMatrix.needsUpdate = true;
    for (const a of ['aSkin', 'aSuit', 'aTop', 'aHair']) m.geometry.attributes[a].needsUpdate = true;
  });
  BCH.towel.count = nt;
  BCH.towel.visible = nt > 0;
  BCH.towel.instanceMatrix.needsUpdate = true;
  if (BCH.towel.instanceColor) BCH.towel.instanceColor.needsUpdate = true;
}
function BCH_set(m, a, i, hex) {
  BCH_C.setHex(hex);
  m.geometry.attributes[a].setXYZ(i, BCH_C.r, BCH_C.g, BCH_C.b);
}
