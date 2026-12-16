// What the heroes look like: armoured suits built from many procedural parts on a joint hierarchy,
// animated procedurally (foot-planted run cycles, anticipation → impact → follow-through on attacks,
// landings, hit reactions, crawling when down), Morph's beast and raptor forms, and every power's
// visual effect (createPowerFx) driven by the heroes' 'fx' events.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HEROES } from './data.js';
import { skinRig } from './bake.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, t) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

// Per-hero body proportions and silhouette.
const BUILD = {
  volt: { sw: 0.2, hip: 0.095, limb: 1.05, chest: [0.2, 0.2, 0.13], pauld: 0.85, helmet: 'fin', height: 1 },
  bulwark: {
    sw: 0.25,
    hip: 0.115,
    limb: 1.32,
    chest: [0.25, 0.23, 0.16],
    pauld: 1.45,
    helmet: 'block',
    height: 1.04,
  },
  gravia: {
    sw: 0.18,
    hip: 0.1,
    limb: 0.97,
    chest: [0.17, 0.18, 0.115],
    pauld: 0.7,
    helmet: 'ovoid',
    height: 0.98,
  },
  morph: {
    sw: 0.205,
    hip: 0.1,
    limb: 1.12,
    chest: [0.21, 0.21, 0.135],
    pauld: 1,
    helmet: 'crest',
    height: 1.01,
  },
};

const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'shL',
  'upL',
  'foL',
  'haL',
  'shR',
  'upR',
  'foR',
  'haR',
  'thL',
  'knL',
  'ftL',
  'thR',
  'knR',
  'ftR',
];

// ------------------------------------------------------------------------------------------- geometry kit
function limbGeo(len, r0, r1, seg = 16) {
  const pts = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = r0 + (r1 - r0) * t;
    const bulge = Math.sin(t * Math.PI) * 0.12 * r;
    pts.push(new THREE.Vector2(r + bulge, -t * len));
  }
  pts.unshift(new THREE.Vector2(r0 * 0.6, r0 * 0.4), new THREE.Vector2(0.001, r0 * 0.55));
  pts.push(new THREE.Vector2(r1 * 0.6, -len - r1 * 0.4), new THREE.Vector2(0.001, -len - r1 * 0.55));
  return new THREE.LatheGeometry(pts, seg);
}
/** A curved armour plate: a slice of a tapered tube around a limb, thick, with chamfered rims. */
function plateGeo(len, r0, r1, arc = Math.PI * 1.1, start = -Math.PI * 0.55, thick = 0.012) {
  const pts = [];
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = r0 + (r1 - r0) * t + Math.sin(t * Math.PI) * 0.008;
    pts.push(new THREE.Vector2(r, -t * len));
  }
  const outer = new THREE.LatheGeometry(pts, 14, start, arc);
  const inner = new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p.x - thick, p.y)).reverse(),
    14,
    start,
    arc,
  );
  const g = mergeSimple([outer, inner]);
  g.computeVertexNormals();
  return g;
}
function rbox(w, h, d, r = 0.02, seg = 2) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.99);
}
function mergeSimple(list) {
  const geos = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', n.attributes.position);
    o.setAttribute('normal', n.attributes.normal || n.computeVertexNormals() || n.attributes.normal);
    o.setAttribute(
      'uv',
      n.attributes.uv || new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2),
    );
    return o;
  });
  const total = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
function mesh(geo, mat, parent, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scl) m.scale.set(...scl);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function joint(parent, x, y, z) {
  const j = new THREE.Object3D();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}

// ------------------------------------------------------------------------------------------- humanoid
function buildHuman(engine, heroId) {
  const B = BUILD[heroId] || BUILD.volt;
  const m = {
    base: engine.mats.suit(heroId, 'base'),
    trim: engine.mats.suit(heroId, 'trim'),
    acc: engine.mats.suit(heroId, 'accent'),
    visor: engine.mats.suit(heroId, 'visor'),
    under: engine.mats.suit(heroId, 'under'),
  };
  const L = B.limb;
  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  const J = {};
  J.hips = joint(body, 0, 0.98 * B.height, 0);
  J.spine = joint(J.hips, 0, 0.1, 0);
  J.chest = joint(J.spine, 0, 0.2, 0);
  J.neck = joint(J.chest, 0, 0.22, 0);
  J.head = joint(J.neck, 0, 0.075, 0);
  for (const [s, k] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    J['sh' + k] = joint(J.chest, s * B.sw, 0.17, 0.005);
    J['up' + k] = joint(J['sh' + k], 0, 0, 0);
    J['fo' + k] = joint(J['up' + k], 0, -0.29, 0);
    J['ha' + k] = joint(J['fo' + k], 0, -0.26, 0);
    J['th' + k] = joint(J.hips, s * B.hip, -0.04, 0);
    J['kn' + k] = joint(J['th' + k], 0, -0.45 * B.height, 0);
    J['ft' + k] = joint(J['kn' + k], 0, -0.44 * B.height, 0);
  }

  // pelvis, belt
  mesh(rbox(0.3 * L ** 0.3, 0.17, 0.2, 0.05), m.under, J.hips, [0, -0.02, 0]);
  mesh(rbox(0.33 * L ** 0.3, 0.06, 0.22, 0.02), m.trim, J.hips, [0, 0.05, 0]);
  mesh(rbox(0.07, 0.05, 0.02, 0.01), m.acc, J.hips, [0, 0.05, -0.115]);
  // cod / hip plates
  for (const s of [-1, 1])
    mesh(
      plateGeo(0.14, 0.13, 0.12, Math.PI * 0.7, s * 0.5 - Math.PI * 0.35, 0.01),
      m.base,
      J.hips,
      [s * 0.03, 0.02, 0],
      [0, 0, s * 0.18],
      [1, 1, 0.85],
    );
  // abdomen: under-suit core + segmented ab plates
  mesh(
    new THREE.CylinderGeometry(0.13 * L ** 0.3, 0.14 * L ** 0.3, 0.24, 16),
    m.under,
    J.spine,
    [0, 0.1, 0],
    null,
    [1, 1, 0.72],
  );
  for (let r = 0; r < 3; r++)
    for (const s of [-1, 1])
      mesh(
        rbox(0.07, 0.05, 0.03, 0.012),
        m.trim,
        J.spine,
        [s * 0.04, 0.03 + r * 0.065, -0.085],
        [0.12, s * 0.15, 0],
      );
  // chest: rib shell + pec plates + collar + back plate + emblem
  const [cx, cy, cz] = B.chest;
  mesh(new THREE.SphereGeometry(1, 24, 16), m.under, J.chest, [0, 0.1, 0.005], null, [cx, cy * 0.85, cz]);
  for (const s of [-1, 1]) {
    mesh(
      rbox(cx * 0.95, cy * 0.62, 0.06, 0.03, 3),
      m.base,
      J.chest,
      [s * cx * 0.45, 0.12, -cz * 0.82],
      [-0.12, s * 0.32, s * -0.08],
    );
    mesh(
      rbox(cx * 0.7, 0.025, 0.02, 0.008),
      m.acc,
      J.chest,
      [s * cx * 0.5, 0.0, -cz * 0.96],
      [0, s * 0.32, s * 0.2],
    );
  }
  mesh(rbox(cx * 1.5, cy * 0.9, 0.07, 0.03, 3), m.base, J.chest, [0, 0.1, cz * 0.86], [0.08, 0, 0]);
  mesh(
    new THREE.TorusGeometry(0.075, 0.02, 8, 20),
    m.trim,
    J.chest,
    [0, 0.215, 0],
    [Math.PI / 2, 0, 0],
    [1.2, 1, 1],
  );
  emblem(heroId, m, J.chest, [0, 0.1, -cz * 1.1]);
  // shoulders: pauldrons
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? -1 : 1;
    const pr = 0.085 * B.pauld;
    mesh(
      new THREE.SphereGeometry(pr, 16, 10, 0, TAU, 0, Math.PI * 0.55),
      m.base,
      J['sh' + k],
      [s * 0.02, 0.02, 0],
      [0, 0, s * -0.35],
      [1.15, 1, 1.05],
    );
    mesh(
      new THREE.SphereGeometry(pr * 1.06, 16, 4, 0, TAU, Math.PI * 0.5, Math.PI * 0.06),
      m.trim,
      J['sh' + k],
      [s * 0.02, 0.02, 0],
      [0, 0, s * -0.35],
      [1.15, 1, 1.05],
    );
    // arm
    mesh(limbGeo(0.27, 0.052 * L, 0.044 * L), m.under, J['up' + k]);
    mesh(
      plateGeo(
        0.2,
        0.058 * L,
        0.05 * L,
        Math.PI * 1.2,
        s > 0 ? -Math.PI * 0.2 : Math.PI * 0.2 - Math.PI * 1.2,
      ),
      m.base,
      J['up' + k],
      [0, -0.04, 0],
    );
    mesh(limbGeo(0.24, 0.045 * L, 0.04 * L), m.under, J['fo' + k]);
    mesh(
      plateGeo(0.21, 0.056 * L, 0.05 * L, Math.PI * 1.5, -Math.PI * 0.75),
      m.base,
      J['fo' + k],
      [0, -0.03, 0],
    );
    mesh(rbox(0.012, 0.16, 0.012, 0.004), m.acc, J['fo' + k], [s * 0.052 * L, -0.12, -0.01]);
    mesh(
      new THREE.TorusGeometry(0.047 * L, 0.012, 6, 16),
      m.trim,
      J['fo' + k],
      [0, -0.235, 0],
      [Math.PI / 2, 0, 0],
    );
    // elbow cap
    mesh(new THREE.SphereGeometry(0.042 * L, 10, 8), m.trim, J['fo' + k], [0, 0.0, 0.02], null, [1, 1, 0.8]);
    // fist
    mesh(rbox(0.075, 0.09, 0.09, 0.025), m.under, J['ha' + k], [0, -0.05, -0.005]);
    mesh(rbox(0.08, 0.035, 0.07, 0.012), m.trim, J['ha' + k], [0, -0.02, -0.01]);
    // leg
    mesh(limbGeo(0.43 * B.height, 0.075 * L, 0.055 * L), m.under, J['th' + k]);
    mesh(
      plateGeo(0.33, 0.083 * L, 0.066 * L, Math.PI * 0.95, -Math.PI * 0.475 + Math.PI),
      m.base,
      J['th' + k],
      [0, -0.04, 0],
      [0, Math.PI, 0],
    );
    mesh(rbox(0.012, 0.22, 0.012, 0.004), m.acc, J['th' + k], [s * 0.078 * L, -0.2, 0]);
    mesh(
      new THREE.SphereGeometry(0.06 * L, 12, 8),
      m.trim,
      J['kn' + k],
      [0, 0.01, -0.035],
      null,
      [0.85, 1.05, 0.75],
    );
    mesh(limbGeo(0.41 * B.height, 0.056 * L, 0.042 * L), m.under, J['kn' + k]);
    mesh(
      plateGeo(0.32, 0.066 * L, 0.054 * L, Math.PI * 1.15, -Math.PI * 0.575 + Math.PI),
      m.base,
      J['kn' + k],
      [0, -0.05, 0],
      [0, Math.PI, 0],
    );
    // boot
    mesh(rbox(0.105 * L ** 0.5, 0.085, 0.25, 0.035, 3), m.base, J['ft' + k], [0, -0.018, -0.05]);
    mesh(rbox(0.11 * L ** 0.5, 0.025, 0.26, 0.01), m.trim, J['ft' + k], [0, -0.06, -0.05]);
  }
  // neck + helmet
  mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 12), m.under, J.neck, [0, 0.03, 0]);
  helmet(B.helmet, m, J.head);
  extras(heroId, m, J, root);
  return { root, body, J, m };
}

function emblem(heroId, m, parent, pos) {
  const s = new THREE.Shape();
  if (heroId === 'volt') {
    s.moveTo(0.02, 0.05);
    s.lineTo(-0.03, -0.002);
    s.lineTo(0.0, -0.002);
    s.lineTo(-0.02, -0.055);
    s.lineTo(0.035, 0.012);
    s.lineTo(0.004, 0.012);
    s.closePath();
  } else if (heroId === 'bulwark') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const p = [Math.cos(a) * 0.045, Math.sin(a) * 0.045];
      if (i) s.lineTo(...p);
      else s.moveTo(...p);
    }
    s.closePath();
    const hole = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const p = [Math.cos(a) * 0.028, Math.sin(a) * 0.028];
      if (i) hole.lineTo(...p);
      else hole.moveTo(...p);
    }
    s.holes.push(hole);
  } else if (heroId === 'gravia') {
    s.absarc(0, 0, 0.04, 0, TAU, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.027, 0, TAU, true);
    s.holes.push(hole);
  } else {
    s.moveTo(-0.04, 0.04);
    s.lineTo(-0.02, -0.05);
    s.lineTo(-0.008, -0.05);
    s.lineTo(-0.026, 0.04);
    s.closePath();
    const s2 = new THREE.Shape();
    s2.moveTo(0.0, 0.045);
    s2.lineTo(0.012, -0.05);
    s2.lineTo(0.024, -0.05);
    s2.lineTo(0.014, 0.045);
    s2.closePath();
    const g2 = new THREE.ExtrudeGeometry(s2, { depth: 0.01, bevelEnabled: false });
    mesh(g2, m.acc, parent, pos, [0, Math.PI, 0]);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false });
  mesh(g, m.acc, parent, pos, [0, Math.PI, 0]);
}

function helmet(style, m, head) {
  const shell = (sx, sy, sz) =>
    mesh(new THREE.SphereGeometry(1, 28, 20), m.base, head, [0, 0.12, 0.005], null, [sx, sy, sz]);
  if (style === 'block') {
    mesh(rbox(0.24, 0.27, 0.27, 0.07, 4), m.base, head, [0, 0.12, 0.005]);
    mesh(rbox(0.2, 0.045, 0.06, 0.015), m.visor, head, [0, 0.14, -0.12]);
    mesh(rbox(0.18, 0.012, 0.02, 0.004), m.acc, head, [0, 0.14, -0.15]);
    mesh(rbox(0.26, 0.05, 0.2, 0.02), m.trim, head, [0, 0.03, 0.02]);
    mesh(rbox(0.04, 0.1, 0.22, 0.015), m.trim, head, [0, 0.26, 0.02]);
    return;
  }
  if (style === 'ovoid') {
    shell(0.115, 0.14, 0.135);
    mesh(
      new THREE.SphereGeometry(
        1,
        28,
        16,
        -Math.PI * 0.42 - Math.PI / 2,
        Math.PI * 0.84,
        Math.PI * 0.3,
        Math.PI * 0.32,
      ),
      m.visor,
      head,
      [0, 0.12, 0.0],
      null,
      [0.12, 0.145, 0.14],
    );
    mesh(
      new THREE.TorusGeometry(0.128, 0.006, 6, 40, Math.PI * 1.2),
      m.acc,
      head,
      [0, 0.13, 0],
      [0, 0, -Math.PI * 0.1],
      [1, 1.12, 1],
    );
    return;
  }
  shell(0.118, 0.135, 0.14);
  // T-visor
  mesh(
    new THREE.SphereGeometry(
      1,
      28,
      12,
      -Math.PI * 0.36 - Math.PI / 2,
      Math.PI * 0.72,
      Math.PI * 0.42,
      Math.PI * 0.12,
    ),
    m.visor,
    head,
    [0, 0.12, 0],
    null,
    [0.124, 0.14, 0.146],
  );
  mesh(rbox(0.03, 0.08, 0.04, 0.01), m.visor, head, [0, 0.075, -0.13]);
  mesh(rbox(0.11, 0.04, 0.06, 0.015), m.trim, head, [0, 0.03, -0.1]);
  if (style === 'fin') {
    for (const s of [-1, 1]) {
      const f = new THREE.Shape();
      f.moveTo(0, 0);
      f.lineTo(0.16, 0.05);
      f.lineTo(0.18, 0.08);
      f.lineTo(0.02, 0.04);
      f.closePath();
      const g = new THREE.ExtrudeGeometry(f, {
        depth: 0.01,
        bevelEnabled: true,
        bevelSize: 0.003,
        bevelThickness: 0.003,
        bevelSegments: 1,
      });
      mesh(g, m.trim, head, [s * 0.11, 0.14, -0.04], [0, Math.PI / 2 + (s > 0 ? 0 : Math.PI), 0.15]);
      mesh(rbox(0.006, 0.006, 0.12, 0.002), m.acc, head, [s * 0.118, 0.16, 0.02], [0.3, 0, 0]);
    }
  }
  if (style === 'crest') {
    for (let i = 0; i < 4; i++)
      mesh(
        rbox(0.012, 0.05 - i * 0.008, 0.06, 0.005),
        m.trim,
        head,
        [0, 0.25 - i * 0.012, -0.02 + i * 0.055],
        [0.3 + i * 0.25, 0, 0],
      );
    for (const s of [-1, 1])
      mesh(rbox(0.035, 0.008, 0.01, 0.003), m.acc, head, [s * 0.04, 0.135, -0.145], [0, 0, s * -0.25]);
  }
}

function extras(heroId, m, J, root) {
  if (heroId === 'bulwark') {
    // forearm shield emitter (left)
    const em = new THREE.Group();
    J.foL.add(em);
    em.position.set(-0.075, -0.13, 0);
    mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 6), m.trim, em, [0, 0, 0], [0, 0, Math.PI / 2]);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 6), m.acc, em, [-0.003, 0, 0], [0, 0, Math.PI / 2]);
    root.userData.emitter = em;
    // chest armour bulk
    mesh(rbox(0.36, 0.16, 0.08, 0.03), m.trim, J.chest, [0, 0.0, -0.16], [0.1, 0, 0]);
    // back power pack
    mesh(rbox(0.26, 0.26, 0.1, 0.03), m.trim, J.chest, [0, 0.1, 0.2]);
    for (const s of [-1, 1])
      mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), m.acc, J.chest, [s * 0.09, 0.1, 0.26]);
  }
  if (heroId === 'gravia') {
    const rings = new THREE.Group();
    J.chest.add(rings);
    rings.position.set(0, 0.12, 0.28);
    const r1 = mesh(new THREE.TorusGeometry(0.22, 0.008, 8, 64), m.acc, rings);
    const r2 = mesh(new THREE.TorusGeometry(0.3, 0.006, 8, 64), m.acc, rings);
    const r3 = mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 48), m.trim, rings);
    const orbs = [0, 1, 2].map((i) =>
      mesh(new THREE.SphereGeometry(0.022, 12, 8), m.acc, rings, [
        Math.cos(i * 2.1) * 0.3,
        Math.sin(i * 2.1) * 0.3,
        0,
      ]),
    );
    [r1, r2, r3, ...orbs].forEach((x) => (x.castShadow = false));
    root.userData.rings = { group: rings, r1, r2, r3, orbs };
    mesh(rbox(0.16, 0.2, 0.06, 0.03), m.trim, J.chest, [0, 0.1, 0.14]);
  }
  if (heroId === 'volt') {
    // lightning strips along the thighs and a back conduit
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        mesh(
          rbox(0.01, 0.07, 0.01, 0.003),
          m.acc,
          J['th' + (s < 0 ? 'L' : 'R')],
          [s * 0.08, -0.1 - i * 0.07, -0.02],
          [0, 0, (i % 2 ? 1 : -1) * 0.5],
        );
    }
    mesh(rbox(0.06, 0.28, 0.06, 0.02), m.trim, J.chest, [0, 0.08, 0.15]);
    mesh(rbox(0.015, 0.24, 0.015, 0.005), m.acc, J.chest, [0, 0.08, 0.185]);
  }
  if (heroId === 'morph') {
    // overlapping scale plates on forearms, shins and back
    for (const k of ['L', 'R']) {
      for (let i = 0; i < 4; i++) {
        mesh(
          rbox(0.07, 0.05, 0.02, 0.01),
          m.trim,
          J['fo' + k],
          [0, -0.05 - i * 0.045, -0.055],
          [-0.25, 0, 0],
        );
        mesh(rbox(0.08, 0.06, 0.02, 0.01), m.trim, J['kn' + k], [0, -0.06 - i * 0.07, -0.06], [-0.2, 0, 0]);
      }
    }
    for (let i = 0; i < 5; i++)
      mesh(rbox(0.05, 0.04, 0.05, 0.01), m.trim, J.chest, [0, 0.22 - i * 0.07, 0.14], [0.4, 0, 0]);
  }
}

// ------------------------------------------------------------------------------------------- beast & raptor
function buildBeast(engine) {
  const m = {
    base: engine.mats.suit('morph', 'base'),
    trim: engine.mats.suit('morph', 'trim'),
    acc: engine.mats.suit('morph', 'accent'),
    under: engine.mats.suit('morph', 'under'),
  };
  const root = new THREE.Group();
  const body = joint(root, 0, 1.25, 0);
  mesh(new THREE.SphereGeometry(1, 24, 16), m.under, body, [0, 0, 0], null, [0.55, 0.5, 1.05]);
  // armour back plates
  for (let i = 0; i < 6; i++) {
    mesh(
      rbox(0.5 - Math.abs(i - 2.5) * 0.05, 0.12, 0.32, 0.05),
      m.base,
      body,
      [0, 0.42 - Math.abs(i - 2.5) * 0.03, -0.75 + i * 0.3],
      [0.15, 0, 0],
    );
    mesh(
      rbox(0.04, 0.18 - Math.abs(i - 2.5) * 0.02, 0.12, 0.015),
      m.trim,
      body,
      [0, 0.56 - Math.abs(i - 2.5) * 0.03, -0.75 + i * 0.3],
      [-0.5, 0, 0],
    );
  }
  for (const s of [-1, 1])
    mesh(rbox(0.06, 0.35, 0.9, 0.03), m.base, body, [s * 0.5, 0.05, 0], [0, 0, s * 0.2]);
  const neck = joint(body, 0, 0.25, -0.95);
  mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.6, 14), m.under, neck, [0, 0.12, -0.15], [-1.0, 0, 0]);
  const head = joint(neck, 0, 0.3, -0.45);
  mesh(rbox(0.34, 0.28, 0.5, 0.08, 3), m.base, head, [0, 0, -0.1]);
  mesh(rbox(0.26, 0.14, 0.32, 0.05), m.trim, head, [0, 0.02, -0.42]);
  const jaw = joint(head, 0, -0.1, 0.05);
  mesh(rbox(0.24, 0.08, 0.5, 0.03), m.trim, jaw, [0, -0.04, -0.28]);
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1])
      mesh(new THREE.ConeGeometry(0.018, 0.07, 5), m.acc, jaw, [s * 0.07, 0.03, -0.45 + i * 0.07]);
  for (const s of [-1, 1])
    mesh(rbox(0.06, 0.02, 0.05, 0.008), m.acc, head, [s * 0.11, 0.07, -0.32], [0, s * 0.4, 0]);
  for (const s of [-1, 1])
    mesh(new THREE.ConeGeometry(0.04, 0.3, 6), m.trim, head, [s * 0.12, 0.2, 0.1], [0.9, 0, s * -0.3]);
  const legs = [];
  for (const [z, front] of [
    [-0.62, true],
    [0.62, false],
  ])
    for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.36, -0.12, z);
      mesh(new THREE.SphereGeometry(0.2, 12, 10), m.base, hip, null, null, [1, 1.2, 1.1]);
      mesh(limbGeo(0.55, 0.16, 0.1), m.under, hip);
      mesh(
        plateGeo(0.4, 0.17, 0.12, Math.PI, -Math.PI / 2),
        m.base,
        hip,
        [0, -0.05, 0],
        [0, front ? 0 : Math.PI, 0],
      );
      const knee = joint(hip, 0, -0.55, 0);
      mesh(limbGeo(0.5, 0.1, 0.07), m.under, knee);
      mesh(
        plateGeo(0.36, 0.11, 0.08, Math.PI, -Math.PI / 2),
        m.trim,
        knee,
        [0, -0.05, 0],
        [0, front ? Math.PI : 0, 0],
      );
      const paw = joint(knee, 0, -0.5, 0);
      mesh(rbox(0.16, 0.08, 0.22, 0.03), m.base, paw, [0, -0.03, -0.05]);
      for (let c = -1; c <= 1; c++)
        mesh(
          new THREE.ConeGeometry(0.02, 0.1, 5),
          m.acc,
          paw,
          [c * 0.05, -0.05, -0.17],
          [-Math.PI / 2, 0, 0],
        );
      legs.push({ hip, knee, paw, front, side: s });
    }
  const tail = [];
  let prev = joint(body, 0, 0.1, 0.95);
  for (let i = 0; i < 5; i++) {
    const seg = joint(prev, 0, 0, i ? 0.3 : 0);
    mesh(
      new THREE.CylinderGeometry(0.12 - i * 0.02, 0.1 - i * 0.02, 0.32, 10),
      m.base,
      seg,
      [0, 0, 0.15],
      [Math.PI / 2, 0, 0],
    );
    tail.push(seg);
    prev = seg;
  }
  return { root, body, neck, head, jaw, legs, tail };
}

function buildRaptor(engine) {
  const m = {
    base: engine.mats.suit('morph', 'base'),
    trim: engine.mats.suit('morph', 'trim'),
    acc: engine.mats.suit('morph', 'accent'),
    under: engine.mats.suit('morph', 'under'),
  };
  const root = new THREE.Group();
  const body = joint(root, 0, 1.2, 0);
  mesh(new THREE.SphereGeometry(1, 20, 14), m.under, body, null, null, [0.3, 0.28, 0.75]);
  mesh(rbox(0.42, 0.14, 0.9, 0.06), m.base, body, [0, 0.15, -0.05]);
  const head = joint(body, 0, 0.18, -0.75);
  mesh(new THREE.SphereGeometry(0.17, 16, 12), m.base, head, null, null, [1, 0.95, 1.25]);
  mesh(new THREE.ConeGeometry(0.07, 0.28, 8), m.trim, head, [0, -0.04, -0.27], [-Math.PI / 2 - 0.25, 0, 0]);
  for (const s of [-1, 1])
    mesh(rbox(0.05, 0.015, 0.03, 0.005), m.acc, head, [s * 0.085, 0.04, -0.13], [0, s * 0.5, 0]);
  const wings = [];
  for (const s of [-1, 1]) {
    const inner = joint(body, s * 0.25, 0.12, -0.1);
    const shape = (len, chord, tips) => {
      const sh = new THREE.Shape();
      sh.moveTo(0, -chord * 0.3);
      sh.lineTo(len, -chord * 0.15);
      for (let i = 0; i <= tips; i++) {
        const x = len - (i / tips) * len;
        sh.lineTo(x + 0.05, chord * 0.7 + (i % 2 ? 0.08 : 0.22));
        sh.lineTo(x, chord * 0.7);
      }
      sh.lineTo(0, chord * 0.6);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false });
      g.rotateX(Math.PI / 2);
      return g;
    };
    const ig = shape(0.9, 0.55, 5);
    const w1 = mesh(ig, m.base, inner, [0, 0, 0], null, [s, 1, 1]);
    w1.material = m.base;
    const outer = joint(inner, s * 0.88, 0, 0);
    mesh(shape(1.05, 0.45, 7), m.trim, outer, [0, 0, 0], null, [s, 1, 1]);
    mesh(rbox(0.9, 0.012, 0.015, 0.004), m.acc, inner, [s * 0.45, 0.02, -0.15]);
    wings.push({ inner, outer, s });
  }
  const tail = joint(body, 0, 0.05, 0.7);
  for (let i = -2; i <= 2; i++)
    mesh(rbox(0.1, 0.02, 0.45, 0.01), i % 2 ? m.trim : m.base, tail, [i * 0.06, 0, 0.2], [0, i * 0.18, 0]);
  for (const s of [-1, 1]) {
    const leg = joint(body, s * 0.12, -0.2, 0.15);
    mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.3, 6), m.trim, leg, [0, -0.15, 0]);
    for (let c = -1; c <= 1; c++)
      mesh(
        new THREE.ConeGeometry(0.015, 0.12, 4),
        m.acc,
        leg,
        [c * 0.03, -0.3, -0.05],
        [-Math.PI / 2 + 0.5, 0, 0],
      );
  }
  return { root, body, head, wings, tail };
}

// ------------------------------------------------------------------------------------------- model
export function createHeroModel(engine, heroId) {
  const def = HEROES[heroId] || HEROES.volt;
  const root = new THREE.Group();
  root.name = 'hero-' + def.id;
  const human = buildHuman(engine, def.id);
  const rg0 = human.root.userData.rings;
  skinRig(human.root, new Set(rg0 ? [rg0.r1, rg0.r2, rg0.r3, ...rg0.orbs] : []));
  root.add(human.root);
  let beast = null;
  let raptor = null;
  if (def.id === 'morph') {
    beast = buildBeast(engine);
    raptor = buildRaptor(engine);
    skinRig(beast.root);
    skinRig(raptor.root);
    beast.root.visible = raptor.root.visible = false;
    root.add(beast.root, raptor.root);
  }
  // accent light: a small coloured glow that lights the ground around the hero
  // It lives in the scene, not in the model: hiding the model (camera too close, a form change) would change
  // how many lights the scene has, and every lit material recompiles its shader when that number changes.
  const glow = new THREE.PointLight(new THREE.Color(def.color), 0, 4, 2);
  engine.scene.add(glow);
  // Volt overload / Bulwark shield flash helpers
  const accColor = new THREE.Color(def.color);
  const accMat = human.m.acc;
  const baseEm = accMat.emissiveIntensity;

  const cur = {};
  const tgt = {};
  for (const k of JOINTS) {
    cur[k] = new THREE.Euler();
    tgt[k] = { x: 0, y: 0, z: 0 };
  }
  const st = {
    phase: 0,
    t: 0,
    hipY: 0,
    bodyX: 0,
    bodyY: 0,
    lastAnim: '',
    form: 'human',
    formT: 1,
    lastSeq: -1,
    swing: 0,
    blink: 0,
    beastPhase: 0,
    flap: 0,
  };
  let arcT = 0;

  function setT(k, x = 0, y = 0, z = 0) {
    tgt[k].x = x;
    tgt[k].y = y;
    tgt[k].z = z;
  }
  function addT(k, x = 0, y = 0, z = 0) {
    tgt[k].x += x;
    tgt[k].y += y;
    tgt[k].z += z;
  }

  function poseHuman(h, dt) {
    const s = h.state || {};
    const speed = s.speed ?? Math.hypot(h.vel?.x || 0, h.vel?.z || 0);
    const anim = h.anim || 'idle';
    const at = h.animT || 0;
    st.t += dt;
    for (const k of JOINTS) setT(k);
    let hipY = 0;
    let bodyX = 0;
    let bodyY = 0;
    let lambda = 14;
    // natural stance
    setT('shL', 0, 0, 0);
    setT('upL', 0.05, 0, -0.14);
    setT('upR', 0.05, 0, 0.14);
    setT('foL', 0.18);
    setT('foR', 0.18);
    setT('thL', 0, 0, -0.04);
    setT('thR', 0, 0, 0.04);

    const runish =
      anim === 'run' ||
      anim === 'sprint' ||
      ((anim === 'idle' || anim.startsWith('attack') || anim === 'p1' || anim === 'p2' || anim === 'ult') &&
        speed > 0.6 &&
        h.grounded !== false);
    if (runish) {
      const sprint = anim === 'sprint' || speed > 9;
      const stride = sprint ? 2.6 : 1.9;
      st.phase = (st.phase + (speed * dt * TAU) / stride) % TAU;
      const k = clamp(speed / 7, 0.25, 1.15);
      const A = (sprint ? 0.95 : 0.72) * k;
      const ph = st.phase;
      for (const [leg, off] of [
        ['L', 0],
        ['R', Math.PI],
      ]) {
        const p = ph + off;
        addT('th' + leg, A * Math.sin(p));
        addT('kn' + leg, -(0.15 + (sprint ? 1.35 : 1.0) * k * Math.max(0, Math.cos(p - 0.35)) ** 1.2));
        addT('ft' + leg, 0.25 * k * Math.max(0, -Math.sin(p)) - 0.1 * Math.max(0, Math.cos(p)));
        // arms swing opposite
        addT('up' + leg, -A * 0.8 * Math.sin(p));
        addT('fo' + leg, (sprint ? 1.25 : 0.9) * k + 0.2 * Math.sin(p));
      }
      hipY = -0.035 * k + 0.05 * k * Math.abs(Math.cos(ph));
      addT('hips', 0, 0.12 * k * Math.sin(ph), 0);
      addT('chest', 0, -0.16 * k * Math.sin(ph), 0);
      addT('spine', -(sprint ? 0.32 : 0.14) * k);
      addT('head', (sprint ? 0.2 : 0.08) * k);
    } else if (anim === 'idle') {
      const b = Math.sin(st.t * 1.7);
      addT('chest', 0.02 * b);
      addT('upL', 0, 0, -0.02 * b);
      addT('upR', 0, 0, 0.02 * b);
      addT('head', 0.02 * Math.sin(st.t * 0.6), 0.1 * Math.sin(st.t * 0.37));
      addT('thL', 0.04, 0.12, -0.05);
      addT('thR', -0.03, -0.1, 0.05);
      addT('knL', -0.08);
      addT('knR', -0.06);
      hipY = -0.012 + 0.006 * b;
    }

    switch (anim) {
      case 'jump': {
        const k = ease(at / 0.25);
        addT('thL', 0.9 * k);
        addT('knL', -1.4 * k);
        addT('thR', 0.15 * k);
        addT('knR', -0.5 * k);
        addT('upL', -0.6 * k, 0, -0.3 * k);
        addT('upR', 0.5 * k, 0, 0.3 * k);
        addT('spine', -0.1 * k);
        break;
      }
      case 'fall':
        addT('thL', 0.35);
        addT('knL', -0.6);
        addT('thR', -0.1);
        addT('knR', -0.3);
        addT('upL', -0.3, 0, -0.75);
        addT('upR', -0.3, 0, 0.75);
        addT('foL', 0.4);
        addT('foR', 0.4);
        break;
      case 'land': {
        const k = 1 - smooth(0, s.landHard ? 0.45 : 0.22, at);
        const d = s.landHard ? 1 : 0.5;
        hipY -= 0.28 * k * d;
        addT('thL', 0.9 * k * d);
        addT('thR', 0.9 * k * d);
        addT('knL', -1.6 * k * d);
        addT('knR', -1.6 * k * d);
        addT('ftL', 0.7 * k * d);
        addT('ftR', 0.7 * k * d);
        addT('spine', -0.4 * k * d);
        addT('upL', 0.4 * k, 0, -0.35 * k);
        addT('upR', 0.4 * k, 0, 0.35 * k);
        lambda = 26;
        break;
      }
      case 'glide':
        bodyX = -1.05;
        hipY += 0.1;
        addT('upL', 0.2, 0, -1.35);
        addT('upR', 0.2, 0, 1.35);
        addT('foL', 0.1);
        addT('foR', 0.1);
        addT('thL', -0.1, 0, -0.08);
        addT('thR', -0.15, 0, 0.08);
        addT('knL', -0.25);
        addT('knR', -0.15);
        addT('head', 0.8);
        break;
      case 'dash':
        bodyX = -0.75;
        addT('upL', -1.0, 0, -0.25);
        addT('upR', -1.0, 0, 0.25);
        addT('foL', 0.2);
        addT('foR', 0.2);
        addT('thL', 0.6);
        addT('knL', -1.2);
        addT('thR', -0.6);
        addT('knR', -0.5);
        addT('head', 0.6);
        lambda = 30;
        break;
      case 'hit': {
        const k = 1 - smooth(0.05, 0.4, at);
        addT('spine', 0.3 * k);
        addT('chest', 0.25 * k, 0.2 * k);
        addT('head', 0.3 * k);
        addT('upL', 0.5 * k, 0, -0.4 * k);
        addT('upR', 0.5 * k, 0, 0.4 * k);
        lambda = 28;
        break;
      }
      case 'down': {
        bodyX = -1.42;
        hipY = -0.72;
        const c = st.t * 3;
        addT('upL', 2.6 + 0.4 * Math.sin(c), 0, -0.3);
        addT('upR', 2.6 + 0.4 * Math.sin(c + Math.PI), 0, 0.3);
        addT('foL', 0.6);
        addT('foR', 0.6);
        addT('thL', 0.3 * Math.sin(c + Math.PI));
        addT('thR', 0.3 * Math.sin(c));
        addT('knL', -0.6);
        addT('knR', -0.6);
        addT('head', 0.9);
        lambda = 6;
        break;
      }
      case 'revive':
        hipY = -0.42;
        addT('thL', 1.5);
        addT('knL', -1.55);
        addT('thR', 0.2);
        addT('knR', -1.9);
        addT('ftR', 0.6);
        addT('spine', -0.35);
        addT('upL', 1.1, 0, -0.1);
        addT('upR', 1.2, 0, 0.1);
        addT('foL', 0.4);
        addT('foR', 0.3);
        break;
    }
    if (anim.startsWith('attack')) lambda = poseAttack(h, anim, at, lambda);
    if (anim === 'p1' || anim === 'p2' || anim === 'ult') lambda = posePower(h, anim, at, lambda);
    // aim: look up/down with the head and chest
    const pitch = h.pitch || 0;
    if (anim !== 'down' && anim !== 'glide') {
      addT('chest', -pitch * 0.25);
      addT('head', -pitch * 0.35);
    }
    st.hipY += (hipY - st.hipY) * (1 - Math.exp(-lambda * dt));
    st.bodyX += (bodyX - st.bodyX) * (1 - Math.exp(-8 * dt));
    st.bodyY += (bodyY - st.bodyY) * (1 - Math.exp(-8 * dt));
    const a = 1 - Math.exp(-lambda * dt);
    for (const k of JOINTS) {
      const c = cur[k];
      const t = tgt[k];
      c.x += (t.x - c.x) * a;
      c.y += (t.y - c.y) * a;
      c.z += (t.z - c.z) * a;
      human.J[k].rotation.set(c.x, c.y, c.z);
    }
    human.J.hips.position.y = 0.98 * (BUILD[def.id] || BUILD.volt).height + st.hipY;
    human.body.rotation.x = st.bodyX;
    human.body.position.y = st.bodyY + (st.bodyX < -0.5 && anim === 'glide' ? 0.6 : 0);
    human.body.position.z = st.bodyX < -1 ? 0.35 : 0;
  }

  function poseAttack(h, anim, at, lambda) {
    const step = anim === 'attack1' ? 0 : anim === 'attack2' ? 1 : 2;
    if (def.id === 'gravia') {
      // casting: arm snaps forward toward the aim, small recoil
      const side = step === 1 ? 'L' : 'R';
      const other = side === 'L' ? 'R' : 'L';
      const k = 1 - smooth(0.08, 0.35, at);
      setT('up' + side, 1.45 + (h.pitch || 0), 0, side === 'R' ? -0.15 : 0.15);
      setT('fo' + side, 0.05 + 0.25 * (1 - k));
      setT('up' + other, 0.4, 0, side === 'R' ? -0.2 : 0.2);
      setT('fo' + other, 1.4);
      addT('chest', 0, side === 'R' ? 0.35 : -0.35);
      addT('spine', 0.08 * k);
      return 30;
    }
    const dur = step === 2 ? 0.48 : 0.32;
    const p = at / dur;
    const wind = smooth(0, 0.3, p) * (1 - smooth(0.3, 0.42, p));
    const hit = smooth(0.3, 0.45, p) * (1 - smooth(0.7, 1.0, p));
    if (def.id === 'bulwark' && step !== 2) {
      // shield bash with the left forearm, or a right hook
      const side = step === 0 ? 'L' : 'R';
      const sg = side === 'R' ? 1 : -1;
      setT('up' + side, -0.3 * wind + 1.35 * hit, 0, sg * (0.5 * wind + 0.1));
      setT('fo' + side, 1.6 * wind + 0.6 * hit + 0.3);
      addT('chest', 0, sg * (-0.5 * wind + 0.55 * hit));
      addT('spine', -0.15 * hit);
      addT('th' + (side === 'L' ? 'L' : 'R'), 0.35 * hit);
      addT('kn' + (side === 'L' ? 'L' : 'R'), -0.35 * hit);
      return 26;
    }
    if (step === 2) {
      // heavy finisher: both arms overhead, then hammer down with a step in
      const up = smooth(0, 0.35, p) * (1 - smooth(0.38, 0.5, p));
      const down = smooth(0.38, 0.52, p) * (1 - smooth(0.8, 1.05, p));
      setT('upL', -2.7 * up + 1.0 * down, 0, -0.25);
      setT('upR', -2.7 * up + 1.0 * down, 0, 0.25);
      setT('foL', 0.5 * up + 0.3);
      setT('foR', 0.5 * up + 0.3);
      addT('spine', 0.2 * up - 0.55 * down);
      addT('thL', 0.7 * down);
      addT('knL', -0.8 * down);
      addT('thR', -0.3 * down);
      st.hipY -= 0.0;
      return 28;
    }
    const side = step === 0 ? 'R' : 'L';
    const other = side === 'R' ? 'L' : 'R';
    const sg = side === 'R' ? 1 : -1;
    // jab/cross: shoulder back, then drive through
    setT('up' + side, -0.35 * wind + 1.5 * hit + 0.2, 0, sg * (0.2 * wind));
    setT('fo' + side, 1.9 * wind + 0.05 * hit + 0.4 * (1 - wind - hit));
    setT('up' + other, 0.55, 0, -sg * 0.25);
    setT('fo' + other, 1.9);
    addT('chest', 0, sg * (-0.5 * wind + 0.5 * hit));
    addT('hips', 0, sg * (-0.15 * wind + 0.2 * hit));
    addT('spine', -0.12 * hit);
    addT('th' + other, 0.35 * hit);
    addT('kn' + other, -0.4 * hit);
    if (def.id === 'morph') {
      // claws rake across instead of straight punches
      addT('up' + side, 0, 0, sg * -0.6 * hit);
      addT('fo' + side, 0, sg * 0.6 * hit, 0);
    }
    return 30;
  }

  function posePower(h, anim, at, lambda) {
    const key = anim;
    const id = def.id;
    const k = ease(at / 0.2);
    if (id === 'volt') {
      if (key === 'p2') {
        setT('upR', 1.5 + (h.pitch || 0), 0, -0.1);
        setT('foR', 0.05);
        setT('upL', -0.4, 0, -0.4);
        setT('foL', 0.6);
        addT('chest', 0, 0.5);
        addT('thL', 0.4);
        addT('knL', -0.5);
      } else if (key === 'ult') {
        setT('upL', -0.3, 0, -1.3 * k);
        setT('upR', -0.3, 0, 1.3 * k);
        addT('head', 0.4 * k);
        addT('chest', 0.15 * k);
        st.bodyY = 0.25 * k;
      }
    } else if (id === 'bulwark') {
      if (key === 'p1') {
        setT('upL', 1.45 * k, 0, 0.1);
        setT('upR', 1.45 * k, 0, -0.1);
        setT('foL', 0.25);
        setT('foR', 0.25);
        addT('thL', 0.5 * k);
        addT('knL', -0.6 * k);
        addT('spine', -0.2 * k);
      } else if (key === 'p2') {
        const up = smooth(0, 0.3, at) * (1 - smooth(0.35, 0.5, at));
        const dn = smooth(0.35, 0.5, at);
        setT('upL', -2.8 * up + 0.9 * dn, 0, -0.3);
        setT('upR', -2.8 * up + 0.9 * dn, 0, 0.3);
        addT('spine', -0.7 * dn);
        addT('thL', 1.1 * dn);
        addT('thR', 1.1 * dn);
        addT('knL', -1.7 * dn);
        addT('knR', -1.7 * dn);
        st.hipY = -0.35 * dn;
        return 24;
      } else if (key === 'ult') {
        setT('upL', -2.4 * k, 0, -0.5);
        setT('upR', -2.4 * k, 0, 0.5);
        setT('foL', 0.3);
        setT('foR', 0.3);
        addT('head', 0.4 * k);
      }
    } else if (id === 'gravia') {
      if (key === 'p1') {
        const r = smooth(0, 0.5, at);
        setT('upL', 0.6 + 1.2 * r, 0, -0.35);
        setT('upR', 0.6 + 1.2 * r, 0, 0.35);
        setT('foL', 0.6 - 0.4 * r);
        setT('foR', 0.6 - 0.4 * r);
        addT('head', 0.25 * r);
      } else if (key === 'p2') {
        const w = smooth(0, 0.2, at) * (1 - smooth(0.2, 0.3, at));
        const t = smooth(0.2, 0.32, at);
        setT('upR', -2.6 * w + 1.4 * t, 0, 0.2);
        setT('foR', 1.0 * w + 0.1);
        setT('upL', 0.8, 0, -0.4);
        addT('chest', 0, -0.4 * w + 0.5 * t);
        addT('thL', 0.4 * t);
      } else if (key === 'ult') {
        setT('upL', 1.4, 0.3, -0.1);
        setT('upR', 1.4, -0.3, 0.1);
        setT('foL', 0.5 * k);
        setT('foR', 0.5 * k);
        st.bodyY = 0.4 * k;
      }
    } else if (id === 'morph') {
      if (key === 'ult') {
        setT('upL', -0.4, 0, -0.9 * k);
        setT('upR', -0.4, 0, 0.9 * k);
        setT('foL', 0.9);
        setT('foR', 0.9);
        addT('chest', -0.25 * k);
        addT('head', 0.45 * k);
        addT('thL', 0.3 * k, 0, -0.25 * k);
        addT('thR', 0.3 * k, 0, 0.25 * k);
        st.hipY = -0.12 * k;
      } else {
        st.hipY = -0.3 * k;
        addT('spine', -0.5 * k);
        addT('thL', 0.9 * k);
        addT('thR', 0.9 * k);
        addT('knL', -1.4 * k);
        addT('knR', -1.4 * k);
      }
    }
    return lambda;
  }

  function poseBeast(h, dt) {
    const b = beast;
    const speed = h.state?.speed ?? Math.hypot(h.vel?.x || 0, h.vel?.z || 0);
    const anim = h.anim || 'idle';
    st.beastPhase = (st.beastPhase + (speed * dt * TAU) / 3.2) % TAU;
    const k = clamp(speed / 7, 0, 1.2);
    const ph = st.beastPhase;
    b.body.position.y = 1.25 + Math.abs(Math.sin(ph)) * 0.08 * k - (anim === 'land' ? 0.2 : 0);
    b.body.rotation.x = 0.04 * Math.sin(ph * 2) * k;
    b.legs.forEach((L, i) => {
      // diagonal trot: front-left with back-right
      const off = (L.front ? 0 : Math.PI) + (L.side > 0 ? Math.PI : 0);
      const p = ph + off;
      L.hip.rotation.x = 0.7 * k * Math.sin(p);
      L.knee.rotation.x = (L.front ? -1 : 1) * (0.2 + 0.8 * k * Math.max(0, Math.cos(p)));
      L.paw.rotation.x = -L.hip.rotation.x - L.knee.rotation.x;
      void i;
    });
    const atk = anim.startsWith('attack');
    const at = h.animT || 0;
    b.jaw.rotation.x = atk
      ? 0.6 * Math.sin(clamp(at / 0.3, 0, 1) * Math.PI)
      : anim === 'ult'
        ? 0.8
        : 0.05 + 0.03 * Math.sin(st.t * 2);
    b.neck.rotation.x = atk ? -0.3 * Math.sin(clamp(at / 0.3, 0, 1) * Math.PI) : anim === 'ult' ? 0.5 : -0.1;
    if (atk)
      b.legs
        .filter((L) => L.front)
        .forEach(
          (L, i) => (L.hip.rotation.x = -1.2 * Math.sin(clamp(at / 0.3, 0, 1) * Math.PI) * (i ? 0.6 : 1)),
        );
    b.tail.forEach((s, i) => {
      s.rotation.y = Math.sin(st.t * 3 - i * 0.6) * 0.15 * (1 + k);
      s.rotation.x = -0.12;
    });
    st.t += dt;
    if (anim === 'down') {
      b.body.position.y = 0.5;
      b.body.rotation.z = 1.2;
    } else b.body.rotation.z = 0;
  }

  function poseRaptor(h, dt) {
    const r = raptor;
    st.t += dt;
    const climbing = (h.vel?.y || 0) > 1;
    const diving = !!h.state?.dive;
    const rate = diving ? 0 : climbing ? 9 : 4.5;
    st.flap += dt * rate;
    const fl = diving ? -0.1 : Math.sin(st.flap) * (climbing ? 0.85 : 0.45);
    for (const w of r.wings) {
      w.inner.rotation.z = w.s * (fl + (diving ? -0.9 : 0.05));
      w.outer.rotation.z = w.s * (fl * 0.6 + (diving ? -0.6 : 0));
      w.inner.rotation.y = diving ? -w.s * 0.5 : 0;
    }
    r.body.rotation.x = diving ? -1.0 : clamp(-(h.vel?.y || 0) * 0.05, -0.5, 0.4);
    r.body.position.y = 1.2 + Math.sin(st.flap) * 0.05;
    r.tail.rotation.x = 0.1 + Math.sin(st.t * 2) * 0.05;
  }

  function setForm(form) {
    if (form === st.form) return;
    st.form = form;
    st.formT = 0;
    human.root.visible = form === 'human';
    if (beast) beast.root.visible = form === 'beast';
    if (raptor) raptor.root.visible = form === 'raptor';
  }

  const model = {
    root,
    heroId: def.id,
    update(h, dt) {
      if (!h) return;
      root.position.set(h.pos.x, h.pos.y, h.pos.z);
      root.rotation.y = h.yaw || 0;
      glow.position.set(h.pos.x, h.pos.y + 1.1, h.pos.z);
      setForm(h.form || 'human');
      st.formT = Math.min(1, st.formT + dt * 4);
      const pop = 0.6 + 0.4 * ease(st.formT);
      const cur = st.form === 'beast' ? beast.root : st.form === 'raptor' ? raptor.root : human.root;
      cur.scale.setScalar(pop);
      if (st.form === 'beast') poseBeast(h, dt);
      else if (st.form === 'raptor') poseRaptor(h, dt);
      else poseHuman(h, dt);
      // accents: pulse when the ultimate is ready, flare during powers
      const s = h.state || {};
      const ready = (h.ult || 0) >= 100;
      const powerOn = h.anim === 'p1' || h.anim === 'p2' || h.anim === 'ult' || (s.overload || 0) > 0;
      const target =
        baseEm * (h.down ? 0.25 : 1) * (ready ? 1.2 + 0.5 * Math.sin(st.t * 6) : 1) * (powerOn ? 1.8 : 1);
      accMat.emissiveIntensity += (target - accMat.emissiveIntensity) * Math.min(1, dt * 10);
      glow.intensity = (powerOn ? 4 : 0.35) * (h.down ? 0.2 : 1);
      // gravia rings orbit
      const rg = human.root.userData.rings;
      if (rg) {
        rg.r1.rotation.y += dt * 1.1;
        rg.r2.rotation.x += dt * 0.7;
        rg.r3.rotation.z += dt * 1.6;
        rg.orbs.forEach((o, i) => {
          const a = st.t * (0.8 + i * 0.3) + i * 2.1;
          o.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.sin(a * 2) * 0.05);
        });
        const lifting = s.lift || h.anim === 'p1' || h.anim === 'ult';
        rg.group.scale.setScalar(lifting ? 1.25 : 1);
      }
      // Volt overload aura: random arcs crawling over the body
      if (def.id === 'volt' && (s.overload || 0) > 0) {
        arcT -= dt;
        if (arcT <= 0) {
          arcT = 0.06;
          const c = { x: h.pos.x, y: h.pos.y + 1 + Math.random() * 0.6, z: h.pos.z };
          const e = {
            x: c.x + (Math.random() - 0.5) * 2.2,
            y: c.y + (Math.random() - 0.5) * 1.6,
            z: c.z + (Math.random() - 0.5) * 2.2,
          };
          engine.fx.beam('lightning', c, e, { life: 0.08, width: 0.03, color: 0x7fd0ff });
        }
      }
      // Bulwark: shield flash when a shot is blocked
      const em = human.root.userData.emitter;
      if (em) em.scale.setScalar(1 + (s.blockT > 0 ? 0.6 : 0));
    },
    /** Hand position in world space (for effects that start at the hand). */
    hand(side = 'R') {
      const v = new THREE.Vector3();
      (human.J['ha' + side] || human.root).getWorldPosition(v);
      return { x: v.x, y: v.y, z: v.z };
    },
    setHighlight() {},
    dispose() {
      // skinned parts share one skeleton per rig; its bone texture lives on the GPU until disposed
      // (a hero model is built for every mission: without this, four textures leaked per mission)
      const skeletons = new Set();
      root.traverse((o) => {
        if (o.isMesh) o.geometry.dispose();
        if (o.isSkinnedMesh && o.skeleton) skeletons.add(o.skeleton);
      });
      for (const sk of skeletons) sk.dispose();
      root.removeFromParent();
      glow.removeFromParent();
    },
  };
  return model;
}

// ------------------------------------------------------------------------------------------- power effects
/** World-space power visuals (walls, domes, singularities, projectiles, lightning...). One per game. */
export function createPowerFx(engine) {
  const { scene, fx } = engine;
  const live = new Set();
  const COL = { volt: 0x6fc8ff, bulwark: 0xffb02e, gravia: 0xb46bff, morph: 0x3dff8f };
  // the singularity's light stays in the scene at zero brightness: adding and removing a light changes the
  // scene's light count, which makes every lit material recompile (a long freeze on phones)
  const ultLight = new THREE.PointLight(0xffffff, 0, 25, 2);
  scene.add(ultLight);

  // hard-light hex shield (walls and domes)
  const hexMat = (color) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCol: { value: new THREE.Color(color) },
        uT: { value: 0 },
        uA: { value: 1 },
        uHit: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
        void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uT, uA, uHit; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
        vec2 hexd(vec2 p){ p *= vec2(1.0, 1.1547); vec2 a = mod(p, vec2(1.0, 1.732)) - vec2(0.5, 0.866); vec2 b = mod(p - vec2(0.5, 0.866), vec2(1.0, 1.732)) - vec2(0.5, 0.866);
          vec2 g = dot(a,a) < dot(b,b) ? a : b; return g; }
        void main(){
          float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
          vec2 g = hexd(vUv * vec2(28.0, 14.0));
          float edge = smoothstep(0.38, 0.47, length(g) * 1.0);
          float scan = 0.5 + 0.5 * sin(vP.y * 6.0 - uT * 4.0);
          float a = (0.06 + edge * 0.35 + fres * 0.9 + scan * 0.05 + uHit * 0.5) * uA;
          gl_FragColor = vec4(uCol * (1.5 + edge * 2.0), a);
        }`,
    });

  function add(obj, life, update) {
    const h = { obj, life, t: 0, update };
    if (obj) scene.add(obj);
    live.add(h);
    return h;
  }

  function lightningChain(from, points, color = 0x8fd0ff) {
    let a = from;
    for (const p of points) {
      fx.beam('lightning', a, p, { life: 0.22, width: 0.07, color });
      fx.burst('electric', p, { color });
      a = p;
    }
  }

  function projectile(from, to, speed, { color, size = 0.25, onArrive } = {}) {
    const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const dur = d / Math.max(1, speed);
    const pos = { ...from };
    let last = { ...from };
    add(null, dur, (h) => {
      const k = Math.min(1, h.t / dur);
      pos.x = from.x + (to.x - from.x) * k;
      pos.y = from.y + (to.y - from.y) * k;
      pos.z = from.z + (to.z - from.z) * k;
      fx.segment(last, pos, size * 2.2, color, 1.2, 0.12);
      fx.segment(last, pos, size * 0.6, 0xffffff, 5, 0.05, color);
      last = { ...pos };
      if (k >= 1 && onArrive) onArrive(pos);
    });
  }

  const powerFx = {
    play(ev, model) {
      const c = COL[ev.hero] || 0xffffff;
      const p = ev.pos;
      switch (ev.kind) {
        // ---------------- volt
        case 'voltPunch':
          fx.burst('electric', p, { color: c });
          fx.burst('sparks', p, { dir: ev.dir, color: 0x9fdcff, count: 10 });
          if (ev.hit !== false && (ev.step === 2 || ev.heavy))
            fx.ring({ x: p.x, y: p.y - 1.2, z: p.z }, { radius: 3, color: c, life: 0.3 });
          break;
        case 'voltDash':
          fx.beam(
            'lightning',
            ev.pos,
            { x: ev.to.x, y: ev.to.y + 1, z: ev.to.z },
            { life: 0.3, width: 0.1, color: c },
          );
          fx.burst('electric', { x: ev.to.x, y: ev.to.y + 1, z: ev.to.z }, { color: c, count: 20 });
          fx.ring(ev.to, { radius: 4, color: c, life: 0.35 });
          break;
        case 'voltChain':
          if (ev.points && ev.points.length) lightningChain(ev.pos, ev.points, c);
          else if (ev.to) fx.beam('lightning', ev.pos, ev.to, { life: 0.2, width: 0.06, color: c });
          fx.shake(0.15);
          break;
        case 'voltArc':
          if (ev.points)
            for (const pt of ev.points)
              fx.beam('lightning', ev.pos, pt, { life: 0.12, width: 0.05, color: c });
          break;
        case 'voltStorm':
          fx.ring(p, { radius: ev.radius || 9, color: c, life: 0.6, intensity: 4 });
          fx.burst('electric', { x: p.x, y: p.y + 1, z: p.z }, { color: c, count: 40 });
          fx.shake(0.4);
          engine.pulse && engine.pulse('ult');
          break;
        // ---------------- bulwark
        case 'bulwarkBash':
          fx.burst('sparks', p, { dir: ev.dir, color: 0xffc070, count: 14 });
          fx.burst('plasmaHit', p, { color: c, scale: 0.8 });
          break;
        case 'bulwarkWall': {
          const w = ev.width || 9;
          const hh = ev.height || 4;
          const mat = hexMat(c);
          const g = new THREE.PlaneGeometry(w, hh, 1, 1);
          const m = new THREE.Mesh(g, mat);
          m.position.set(p.x, p.y + hh / 2, p.z);
          m.rotation.y = ev.yaw || 0;
          const dur = ev.dur || 8;
          const h = add(m, dur, (hh2) => {
            mat.uniforms.uT.value = hh2.t;
            const k = hh2.t < 0.25 ? hh2.t / 0.25 : hh2.t > dur - 0.5 ? (dur - hh2.t) / 0.5 : 1;
            mat.uniforms.uA.value = k;
            m.scale.y = Math.min(1, hh2.t / 0.2);
          });
          h.barrierId = ev.barrierId;
          fx.burst('sparks', { x: p.x, y: p.y + 0.2, z: p.z }, { color: c, count: 20 });
          break;
        }
        case 'bulwarkSlam':
          fx.ring(p, { radius: ev.radius || 8, color: c, life: 0.5, intensity: 4 });
          fx.ring(p, { radius: (ev.radius || 8) * 0.6, color: 0xffffff, life: 0.3 });
          fx.burst('dust', p, { scale: 1.5, count: 20 });
          fx.burst('debris', { x: p.x, y: p.y + 0.3, z: p.z }, { count: 10 });
          fx.decal(p, null, 'crack', 5);
          fx.light({ x: p.x, y: p.y + 1, z: p.z }, { color: c, intensity: 300, distance: 16, life: 0.4 });
          fx.shake(0.6);
          fx.hitStop(0.06);
          break;
        case 'bulwarkDome':
        case 'aegis': {
          const r = ev.radius || 10;
          const mat = hexMat(c);
          const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, TAU, 0, Math.PI / 2), mat);
          m.position.set(p.x, p.y, p.z);
          const dur = ev.dur || 8;
          add(m, dur, (h) => {
            mat.uniforms.uT.value = h.t;
            const k = Math.min(1, h.t / 0.35);
            m.scale.setScalar(ease(k));
            mat.uniforms.uA.value = h.t > dur - 0.6 ? (dur - h.t) / 0.6 : 1;
          });
          fx.ring(p, { radius: r, color: c, life: 0.6, intensity: 4 });
          engine.pulse && engine.pulse('ult');
          break;
        }
        // ---------------- gravia
        case 'graviaPulse':
          if (ev.to) projectile(ev.pos, ev.to, ev.speed || 70, { color: c, size: 0.12 });
          fx.burst('muzzle', ev.pos, { color: c });
          break;
        case 'graviaImpact':
          fx.burst('gravity', p, { color: c, count: 16, scale: 0.6 });
          fx.burst('plasmaHit', p, { color: c, scale: 0.7 });
          if ((ev.radius || 0) > 2) {
            fx.ring(p, { radius: ev.radius, color: c, life: 0.4, y: 0 });
            fx.shake(0.3);
          }
          break;
        case 'graviaLift': {
          const r = ev.radius || 6;
          const dur = ev.dur || 3;
          const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: { uT: { value: 0 }, uA: { value: 1 }, uCol: { value: new THREE.Color(c) } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: /* glsl */ `uniform float uT, uA; uniform vec3 uCol; varying vec2 vUv;
              void main(){ float bands = 0.5 + 0.5 * sin(vUv.y * 30.0 - uT * 6.0); float a = (1.0 - vUv.y) * (0.15 + 0.35 * bands) * uA; gl_FragColor = vec4(uCol * 2.0, a); }`,
          });
          const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 6, 48, 1, true), mat);
          m.position.set(p.x, p.y + 3, p.z);
          add(m, dur, (h) => {
            mat.uniforms.uT.value = h.t;
            mat.uniforms.uA.value = h.t > dur - 0.4 ? (dur - h.t) / 0.4 : Math.min(1, h.t / 0.2);
            if (Math.random() < 0.5)
              fx.burst(
                'gravity',
                {
                  x: p.x + (Math.random() - 0.5) * r,
                  y: p.y + Math.random() * 4,
                  z: p.z + (Math.random() - 0.5) * r,
                },
                { color: c, count: 3, scale: 0.4 },
              );
          });
          fx.ring(p, { radius: r, color: c, life: 0.5 });
          break;
        }
        case 'graviaHurl':
          if (ev.to)
            projectile(ev.pos, ev.to, ev.speed || 45, {
              color: c,
              size: 0.35,
              onArrive: (q) => fx.burst('gravity', q, { color: c, count: 20 }),
            });
          break;
        case 'graviaHole': {
          const r = ev.radius || 14;
          const dur = ev.dur || 5;
          const group = new THREE.Group();
          group.position.set(p.x, p.y + 2.5, p.z);
          const core = new THREE.Mesh(
            new THREE.SphereGeometry(1.2, 32, 16),
            new THREE.MeshBasicMaterial({ color: 0x000000 }),
          );
          const ringMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(c) } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uCol; varying vec2 vUv;
              void main(){ vec2 c = vUv - 0.5; float r = length(c) * 2.0; float a = atan(c.y, c.x);
                float sw = 0.5 + 0.5 * sin(a * 3.0 + r * 14.0 - uT * 9.0);
                float k = smoothstep(1.0, 0.35, r) * smoothstep(0.18, 0.32, r) * (0.4 + 0.8 * sw);
                gl_FragColor = vec4(mix(uCol, vec3(1.0, 0.9, 1.0), smoothstep(0.5, 0.25, r)) * 3.0 * k, k); }`,
          });
          const disk = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), ringMat);
          disk.rotation.x = -Math.PI / 2 + 0.3;
          const halo = new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 16), hexMat(c));
          group.add(core, disk, halo);
          ultLight.color.set(c);
          ultLight.position.copy(group.position);
          add(group, dur, (h) => {
            ringMat.uniforms.uT.value = h.t;
            const s = h.t < 0.4 ? ease(h.t / 0.4) : h.t > dur - 0.3 ? Math.max(0.01, (dur - h.t) / 0.3) : 1;
            group.scale.setScalar(s);
            ultLight.intensity = h.t >= dur - 0.05 ? 0 : 300 * s;
            disk.rotation.z += 0.05;
            if (Math.random() < 0.8) {
              const a = Math.random() * TAU;
              const rr = r * (0.6 + Math.random() * 0.4);
              const from = {
                x: p.x + Math.cos(a) * rr,
                y: p.y + Math.random() * 4,
                z: p.z + Math.sin(a) * rr,
              };
              fx.spawn('add', {
                x: from.x,
                y: from.y,
                z: from.z,
                vx: (p.x - from.x) * 1.4,
                vy: (p.y + 2.5 - from.y) * 1.4,
                vz: (p.z - from.z) * 1.4,
                life: 0.7,
                s0: 0.06,
                s1: 0.02,
                c: fx.color(c, 6),
                mode: 1,
                stretch: 0.08,
              });
            }
            if (h.t > dur - 0.05 && !h.boom) {
              h.boom = true;
              fx.burst('bigExplosion', { x: p.x, y: p.y + 2, z: p.z }, { scale: 0.6 });
              fx.burst('gravity', { x: p.x, y: p.y + 2, z: p.z }, { color: c, count: 40, scale: 2 });
            }
          });
          fx.shake(0.5);
          engine.pulse && engine.pulse('ult');
          break;
        }
        // ---------------- morph
        case 'morphClaw': {
          const d = ev.dir || { x: 0, z: -1 };
          const rx = -d.z;
          const rz = d.x;
          for (let i = -1; i <= 1; i++) {
            const a = {
              x: p.x + rx * 0.6 + d.x * 0.2 * i,
              y: p.y + 0.5 + i * 0.15,
              z: p.z + rz * 0.6 + d.z * 0.2 * i,
            };
            const b = {
              x: p.x - rx * 0.6 + d.x * 0.2 * i,
              y: p.y - 0.4 + i * 0.15,
              z: p.z - rz * 0.6 + d.z * 0.2 * i,
            };
            fx.segment(a, b, 0.05, c, 5, 0.14);
          }
          fx.burst('sparks', p, { dir: ev.dir, color: 0xbfffd8, count: 8 });
          break;
        }
        case 'morphShift':
        case 'morphRaptor':
        case 'shift':
          fx.burst('gravity', { x: p.x, y: p.y + 1, z: p.z }, { color: c, count: 30, scale: 1.3 });
          fx.burst('smoke', { x: p.x, y: p.y + 0.6, z: p.z }, { count: 6, color: 0x1e2a22 });
          fx.ring(p, { radius: 4, color: c, life: 0.4 });
          fx.light({ x: p.x, y: p.y + 1, z: p.z }, { color: c, intensity: 150, distance: 10, life: 0.3 });
          break;
        case 'morphDiveStart':
          fx.burst('gravity', p, { color: c, count: 12 });
          break;
        case 'morphDive':
          fx.ring(p, { radius: ev.radius || 5, color: c, life: 0.45, intensity: 4 });
          fx.burst('dust', p, { scale: 1.3 });
          fx.burst('debris', p, { count: 8 });
          fx.decal(p, null, 'crack', 4);
          fx.shake(0.55);
          break;
        case 'morphRoar':
          fx.ring(p, { radius: ev.radius || 14, color: c, life: 0.7, intensity: 3 });
          fx.ring(p, { radius: (ev.radius || 14) * 0.6, color: 0xffffff, life: 0.45, intensity: 2 });
          fx.burst('dust', p, { scale: 1.6, count: 24 });
          fx.shake(0.7);
          engine.pulse && engine.pulse('ult');
          break;
        // ---------------- shared
        case 'land':
          if (ev.heavy) {
            fx.burst('dust', p, { scale: 1 });
            fx.ring(p, { radius: 3, color: 0xffffff, life: 0.3, intensity: 0.6 });
            fx.shake(0.25);
          }
          break;
        case 'revived':
        case 'respawn':
        case 'heal':
          fx.burst('heal', p, { color: 0x5dff9a });
          fx.ring(p, { radius: 2.5, color: 0x5dff9a, life: 0.5 });
          break;
        default:
          if (ev.kind && ev.kind.toLowerCase().includes('punch'))
            fx.burst('sparks', p || { x: 0, y: 0, z: 0 });
      }
      void model;
    },
    /** A barrier was destroyed early (sim): fade it out. */
    killBarrier(id) {
      for (const h of live) if (h.barrierId === id) h.life = Math.min(h.life, h.t + 0.3);
    },
    update(dt) {
      for (const h of live) {
        h.t += dt;
        if (h.update) h.update(h);
        if (h.t >= h.life) {
          if (h.obj) {
            scene.remove(h.obj);
            h.obj.traverse((o) => {
              // geometry only: disposing the material would delete its compiled shader once no other
              // material uses it, and the next use of the same power would stall while it recompiles
              if (o.isMesh) o.geometry.dispose();
            });
          }
          live.delete(h);
        }
      }
    },
    clear() {
      for (const h of live) h.life = 0;
      powerFx.update(0);
      ultLight.intensity = 0;
    },
  };
  return powerFx;
}
