// 3D jet models, built from simple shapes. Forward is +z, up is +y.
import { HOVER } from './data.js';
import { mergeGeos, shape, mirrored } from './geo.js';
import { glowTex, labelTex } from './tex.js';

let GLOW = null;
const WINGS = {
  swept: [
    [0.4, -0.8],
    [3.4, 1.6],
    [3.5, 2.4],
    [0.4, 1.8],
  ],
  delta: [
    [0.3, -1.7],
    [3.5, 2.1],
    [3.6, 2.6],
    [0.3, 2.4],
  ],
  forward: [
    [0.4, 0.5],
    [3.2, -0.7],
    [3.5, 0.1],
    [0.4, 2.0],
  ],
};

const lightness = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};

export function makeJet(def, color, opts = {}) {
  const sh = def.shape,
    len = sh.len || 1;
  if (!GLOW) GLOW = glowTex();
  const group = new THREE.Group(),
    ship = new THREE.Group();
  group.add(ship);
  const body = [],
    dark = [],
    accent = [],
    m4 = new THREE.Matrix4();

  // fuselage: a turned (lathe) profile, flattened
  const fus = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.5, 0.05],
      [0.72, 0.8],
      [0.76, 2.2],
      [0.64, 3.6],
      [0.4, 4.6],
      [0.15, 5.25],
      [0, 5.5],
    ].map(([r, y]) => new THREE.Vector2(r, y * len)),
    32,
  );
  fus.rotateX(Math.PI / 2);
  fus.translate(0, 0, -2.75 * len);
  fus.scale(1.15, 0.62, 1);
  body.push(fus);

  // wings (outline drawn in x / -z, then laid flat)
  const ws = mirrored(WINGS[sh.wing] || WINGS.swept);
  const wg = new THREE.ExtrudeGeometry(shape(ws), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.05,
    bevelSegments: 1,
  });
  wg.rotateX(-Math.PI / 2);
  wg.translate(0, -0.14, 0);
  body.push(wg);
  // wing tip plates in the accent colour
  const tip = WINGS[sh.wing][2];
  for (const sx of [-1, 1]) {
    const b = new THREE.BoxGeometry(0.08, 0.5, 1.1);
    b.translate(sx * (tip[0] + 0.02), 0.08, -tip[1] + 0.35);
    accent.push(b);
  }

  // tail fins
  const finG = new THREE.ExtrudeGeometry(
    shape([
      [1.4, 0],
      [2.3, 1.3],
      [2.85, 1.3],
      [2.75, 0],
    ]),
    { depth: 0.08, bevelEnabled: false },
  );
  finG.rotateY(Math.PI / 2);
  if (sh.fins === 'single') {
    const f = finG.clone();
    f.scale(1, 1.15, len);
    f.translate(-0.04, 0.25, 0);
    body.push(f);
  } else
    for (const sx of [-1, 1]) {
      const f = finG.clone();
      f.scale(1, 1, len);
      f.applyMatrix4(m4.makeRotationZ(-sx * 0.32));
      f.translate(sx * 0.5, 0.18, 0);
      body.push(f);
    }

  // canards near the nose
  if (sh.canards) {
    const cg = new THREE.ExtrudeGeometry(
      shape(
        mirrored([
          [0.5, -0.3],
          [1.45, 0.35],
          [1.45, 0.6],
          [0.5, 0.5],
        ]),
      ),
      { depth: 0.06, bevelEnabled: false },
    );
    cg.rotateX(-Math.PI / 2);
    cg.translate(0, 0.0, 1.9 * len);
    body.push(cg);
  }

  // side intakes and a spine stripe
  for (const sx of [-1, 1]) {
    const b = new THREE.BoxGeometry(0.28, 0.32, 1.3);
    b.translate(sx * 0.78, -0.02, 0.35);
    dark.push(b);
  }
  const stripe = new THREE.BoxGeometry(0.18, 0.03, 2.6 * len);
  stripe.translate(0, 0.47, -1.1 * len);
  accent.push(stripe);

  // engines
  const ex = sh.engines === 3 ? [-0.78, 0, 0.78] : [-0.62, 0.62];
  const tailZ = -2.95 * len;
  const flames = new THREE.Group();
  flames.position.z = tailZ - 0.06;
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x66ccff,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xa8e8ff });
  const cone = new THREE.ConeGeometry(0.3, 2.6, 16, 1, true);
  cone.rotateX(-Math.PI / 2);
  cone.translate(0, 0, -1.3);
  const inner = cone.clone().scale(0.55, 0.55, 0.6);
  const discs = [];
  for (const x of ex) {
    const y = x === 0 ? 0.12 : -0.05;
    const n = new THREE.CylinderGeometry(0.34, 0.4, 1.9, 20, 1, true);
    n.rotateX(Math.PI / 2);
    n.translate(x, y, tailZ + 0.9);
    dark.push(n);
    const r = new THREE.TorusGeometry(0.34, 0.07, 8, 20);
    r.translate(x, y, tailZ);
    dark.push(r);
    const dg = new THREE.CircleGeometry(0.31, 20);
    dg.rotateY(Math.PI);
    dg.translate(x, y, tailZ - 0.01);
    discs.push(dg);
    const f1 = new THREE.Mesh(cone, flameMat),
      f2 = new THREE.Mesh(inner, flameMat);
    f1.position.set(x, y, 0);
    f2.position.set(x, y, 0);
    flames.add(f1, f2);
  }
  ship.add(flames);

  // anti-gravity pads underneath
  const pads = [];
  for (const [x, z] of [
    [-1.6, 0.6],
    [1.6, 0.6],
    [-0.55, 1.9],
    [0.55, 1.9],
  ]) {
    const c = new THREE.CircleGeometry(0.32, 16);
    c.rotateX(Math.PI / 2);
    c.translate(x, -0.2, z * len);
    pads.push(c);
  }
  const padMat = new THREE.MeshBasicMaterial({ color: 0x7fdcff });

  // materials and meshes
  const mb = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.28 });
  const md = new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: 0.8, roughness: 0.38 });
  const ma = new THREE.MeshStandardMaterial({
    color: lightness(color) > 0.6 ? 0x24272e : 0xf2f2f0,
    metalness: 0.3,
    roughness: 0.35,
  });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1a2c, metalness: 1, roughness: 0.06 });
  const add = (g, m, cast = true) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = cast;
    ship.add(mesh);
    return mesh;
  };
  add(mergeGeos(body), mb);
  add(mergeGeos(dark), md);
  add(mergeGeos(accent), ma);
  add(mergeGeos(discs), coreMat, false);
  add(mergeGeos(pads), padMat, false);
  const ck = new THREE.SphereGeometry(0.5, 24, 16);
  ck.scale(0.72, 0.52, 1.7 * len);
  ck.translate(0, 0.33, 1.05 * len);
  add(ck, glass);

  // blue glow on the road under the jet
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 9).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: GLOW,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.y = -HOVER;
  group.add(glow);

  let label = null;
  if (opts.label) {
    label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(opts.label), depthWrite: false }));
    label.scale.set(5, 1.25, 1);
    label.position.y = 3.4;
    group.add(label);
  }

  const jet = {
    group,
    ship,
    flames,
    label,
    setPaint(c) {
      mb.color.set(c);
      ma.color.set(lightness(c) > 0.6 ? 0x24272e : 0xf2f2f0);
    },
    /** s: { hv (hover height), tilt, pitch, v01 (speed 0..1), boost, t } */
    update(s) {
      glow.position.y = -s.hv + 0.12;
      glow.material.opacity = 0.65 + 0.2 * Math.sin(s.t * 9 + (opts.seed || 0));
      ship.rotation.z = s.tilt;
      ship.rotation.x = s.pitch || 0;
      const f = 0.35 + s.v01 * 0.85 + (s.boost ? 1.4 : 0) + Math.random() * 0.12;
      flames.scale.set(s.boost ? 1.25 : 1, s.boost ? 1.25 : 1, f);
      flameMat.color.setHex(s.boost ? 0xff9a3c : 0x66ccff);
      coreMat.color.setHex(s.boost ? 0xffd9a0 : 0xa8e8ff);
    },
  };
  return jet;
}
