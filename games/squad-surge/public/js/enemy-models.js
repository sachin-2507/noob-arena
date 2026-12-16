// What the enemies look like: armoured combat robots built from machined parts (hunter drones with
// spinning rotors, reverse-knee troopers with rifles, hulking brutes, scuttling seeker mines, and the
// 11-metre WARDEN-9 titan), procedurally animated from the sim's state. Also draws enemy fire, aim
// telegraphs, the titan's attack warnings and sweeping beam, and deaths (sparks, collapse, wreck).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { skinRig } from './bake.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};
const SHOT_COL = { laser: 0xff2a1a, plasma: 0xff5a20, rocket: 0xffa040 };

function rbox(w, h, d, r = 0.03) {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
}
function mesh(geo, mat, parent, pos, rot, scl, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scl) m.scale.set(...scl);
  m.castShadow = shadow;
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
const cyl = (r0, r1, h, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s);

// ------------------------------------------------------------------------------------------- builders
function buildDrone(M) {
  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  // armoured teardrop hull
  mesh(new THREE.SphereGeometry(0.42, 24, 16), M.armor, body, [0, 0, 0], null, [1, 0.5, 1.25]);
  mesh(rbox(0.5, 0.12, 0.7, 0.05), M.dark, body, [0, 0.16, 0.05]);
  mesh(rbox(0.3, 0.06, 0.4, 0.02), M.warning, body, [0, 0.23, 0.12]);
  // sensor head with a red eye
  const eye = joint(body, 0, -0.05, -0.48);
  mesh(new THREE.SphereGeometry(0.16, 16, 12), M.dark, eye);
  mesh(new THREE.SphereGeometry(0.07, 12, 8), M.eye, eye, [0, 0, -0.12], null, null, false);
  mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 20), M.joint, eye, [0, 0, -0.09]);
  // laser cannon slung underneath
  const gun = joint(body, 0, -0.22, -0.1);
  mesh(cyl(0.05, 0.06, 0.55, 10), M.joint, gun, [0, 0, -0.2], [Math.PI / 2, 0, 0]);
  mesh(rbox(0.16, 0.12, 0.22, 0.03), M.dark, gun, [0, 0.02, 0.05]);
  // four arms with ducted rotors
  const rotors = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const x = Math.cos(a) * 0.62;
    const z = Math.sin(a) * 0.62;
    const arm = mesh(rbox(0.62, 0.06, 0.09, 0.02), M.dark, body, [x * 0.5, 0.02, z * 0.5], [0, -a, 0]);
    void arm;
    mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 28), M.armor, body, [x, 0.04, z], [Math.PI / 2, 0, 0]);
    const hub = joint(body, x, 0.06, z);
    mesh(cyl(0.04, 0.04, 0.06, 8), M.joint, hub);
    const blades = new THREE.Group();
    hub.add(blades);
    for (let b = 0; b < 3; b++)
      mesh(
        rbox(0.44, 0.008, 0.05, 0.004),
        M.dark,
        blades,
        [0, 0.02, 0],
        [0, (b * TAU) / 3, 0.08],
        null,
        false,
      );
    // motion-blurred disc for when it spins fast
    const disc = mesh(
      new THREE.CircleGeometry(0.24, 24),
      M.blur,
      hub,
      [0, 0.025, 0],
      [-Math.PI / 2, 0, 0],
      null,
      false,
    );
    rotors.push({ blades, disc });
  }
  // navigation lights
  mesh(new THREE.SphereGeometry(0.025, 6, 4), M.navR, body, [-0.38, 0, 0.2], null, null, false);
  mesh(new THREE.SphereGeometry(0.025, 6, 4), M.navG, body, [0.38, 0, 0.2], null, null, false);
  return { root, body, eye, gun, rotors, muzzleY: -0.22 };
}

function buildTrooper(M) {
  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  const J = {};
  J.hips = joint(body, 0, 1.12, 0);
  J.spine = joint(J.hips, 0, 0.1, 0);
  J.chest = joint(J.spine, 0, 0.24, 0);
  J.head = joint(J.chest, 0, 0.42, -0.02);
  mesh(rbox(0.34, 0.16, 0.24, 0.05), M.dark, J.hips);
  mesh(cyl(0.11, 0.13, 0.26, 10), M.joint, J.spine, [0, 0.1, 0]);
  for (let i = 0; i < 3; i++)
    mesh(rbox(0.26 - i * 0.02, 0.04, 0.2, 0.015), M.dark, J.spine, [0, 0.02 + i * 0.07, -0.02]);
  // angular chest with armour plates and a glowing core slit
  mesh(rbox(0.5, 0.38, 0.3, 0.06), M.armor, J.chest, [0, 0.16, 0]);
  mesh(rbox(0.44, 0.2, 0.08, 0.03), M.armor, J.chest, [0, 0.22, -0.17], [-0.2, 0, 0]);
  mesh(rbox(0.16, 0.03, 0.02, 0.01), M.eye, J.chest, [0, 0.12, -0.2], null, null, false);
  mesh(rbox(0.36, 0.3, 0.14, 0.04), M.dark, J.chest, [0, 0.14, 0.2]);
  mesh(rbox(0.1, 0.2, 0.1, 0.02), M.warning, J.chest, [0.1, 0.14, 0.28]);
  // narrow sensor head: a horizontal visor bar
  mesh(rbox(0.2, 0.17, 0.24, 0.06), M.armor, J.head, [0, 0.06, 0]);
  mesh(rbox(0.18, 0.035, 0.04, 0.015), M.eye, J.head, [0, 0.07, -0.12], null, null, false);
  mesh(rbox(0.04, 0.12, 0.2, 0.015), M.dark, J.head, [0, 0.17, 0.02]);
  mesh(cyl(0.05, 0.07, 0.08, 8), M.joint, J.head, [0, -0.04, 0]);
  for (const [s, k] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    J['sh' + k] = joint(J.chest, s * 0.3, 0.27, 0);
    mesh(
      new THREE.SphereGeometry(0.11, 12, 8, 0, TAU, 0, Math.PI * 0.6),
      M.armor,
      J['sh' + k],
      [s * 0.02, 0.02, 0],
      [0, 0, s * -0.3],
      [1.2, 1, 1.1],
    );
    mesh(cyl(0.05, 0.045, 0.3, 8), M.joint, J['sh' + k], [0, -0.15, 0]);
    J['el' + k] = joint(J['sh' + k], 0, -0.3, 0);
    mesh(rbox(0.1, 0.3, 0.11, 0.03), M.armor, J['el' + k], [0, -0.14, 0]);
    J['ha' + k] = joint(J['el' + k], 0, -0.3, 0);
    mesh(rbox(0.08, 0.1, 0.1, 0.02), M.dark, J['ha' + k], [0, -0.03, 0]);
    // reverse-knee legs
    J['th' + k] = joint(J.hips, s * 0.13, -0.05, 0);
    mesh(rbox(0.14, 0.46, 0.16, 0.04), M.armor, J['th' + k], [0, -0.22, -0.02]);
    J['kn' + k] = joint(J['th' + k], 0, -0.46, -0.06);
    mesh(new THREE.SphereGeometry(0.075, 10, 8), M.joint, J['kn' + k]);
    mesh(rbox(0.1, 0.44, 0.1, 0.03), M.dark, J['kn' + k], [0, -0.2, 0]);
    J['an' + k] = joint(J['kn' + k], 0, -0.42, 0);
    mesh(new THREE.SphereGeometry(0.05, 8, 6), M.joint, J['an' + k]);
    J['ft' + k] = joint(J['an' + k], 0, 0, 0);
    // a chunky armoured boot that meets the ankle: the old 6 cm slab hung below it like a flipper
    mesh(rbox(0.15, 0.1, 0.32, 0.03), M.armor, J['ft' + k], [0, -0.08, -0.07]);
    mesh(rbox(0.17, 0.065, 0.09, 0.025), M.dark, J['ft' + k], [0, -0.098, -0.245]); // toe cap
    mesh(rbox(0.11, 0.09, 0.12, 0.025), M.dark, J['ft' + k], [0, -0.085, 0.12]); // heel
  }
  // pulse rifle in the right hand, supported by the left
  const rifle = joint(J.haR, 0, -0.04, 0);
  mesh(rbox(0.07, 0.12, 0.55, 0.02), M.dark, rifle, [0, 0, -0.18]);
  mesh(cyl(0.025, 0.03, 0.32, 8), M.joint, rifle, [0, 0.02, -0.58], [Math.PI / 2, 0, 0]);
  mesh(rbox(0.05, 0.06, 0.18, 0.015), M.armor, rifle, [0, 0.08, -0.25]);
  mesh(rbox(0.03, 0.02, 0.1, 0.01), M.glowOrange, rifle, [0.04, 0.0, -0.3], null, null, false);
  return { root, body, J, rifle, height: 2.1 };
}

function buildBrute(M) {
  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  const J = {};
  J.hips = joint(body, 0, 1.35, 0);
  J.spine = joint(J.hips, 0, 0.2, 0);
  J.chest = joint(J.spine, 0, 0.35, -0.1);
  J.head = joint(J.chest, 0, 0.98, -0.42);
  mesh(rbox(0.8, 0.35, 0.55, 0.1), M.dark, J.hips);
  mesh(cyl(0.3, 0.36, 0.4, 12), M.joint, J.spine, [0, 0.12, 0]);
  // massive hunched torso: layered plates with hazard stripes and a reactor vent
  mesh(rbox(1.5, 0.95, 0.95, 0.16), M.armor, J.chest, [0, 0.35, 0]);
  mesh(rbox(1.3, 0.5, 0.25, 0.08), M.armor, J.chest, [0, 0.5, -0.55], [-0.35, 0, 0]);
  mesh(rbox(0.9, 0.12, 0.06, 0.02), M.warning, J.chest, [0, 0.18, -0.5]);
  mesh(rbox(1.1, 0.7, 0.4, 0.1), M.dark, J.chest, [0, 0.5, 0.55]);
  const vent = mesh(rbox(0.5, 0.08, 0.06, 0.02), M.glowOrange, J.chest, [0, 0.62, 0.77], null, null, false);
  for (let i = 0; i < 2; i++)
    mesh(cyl(0.09, 0.09, 0.5, 10), M.joint, J.chest, [-0.3 + i * 0.6, 0.95, 0.4], [0.3, 0, 0]);
  // small armoured head sunk between the shoulders
  mesh(rbox(0.42, 0.32, 0.4, 0.08), M.armor, J.head, [0, 0, 0]);
  mesh(rbox(0.34, 0.06, 0.05, 0.02), M.eye, J.head, [0, 0.02, -0.2], null, null, false);
  mesh(rbox(0.46, 0.08, 0.3, 0.03), M.dark, J.head, [0, 0.17, 0.02]);
  for (const [s, k] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    J['sh' + k] = joint(J.chest, s * 0.85, 0.6, -0.05);
    mesh(
      new THREE.SphereGeometry(0.38, 16, 12, 0, TAU, 0, Math.PI * 0.6),
      M.armor,
      J['sh' + k],
      [s * 0.05, 0.08, 0],
      [0, 0, s * -0.4],
      [1.2, 1, 1.15],
    );
    mesh(rbox(0.12, 0.2, 0.5, 0.03), M.warning, J['sh' + k], [s * 0.3, 0.12, 0], [0, 0, s * -0.6]);
    mesh(cyl(0.17, 0.15, 0.7, 12), M.joint, J['sh' + k], [0, -0.35, 0]);
    J['el' + k] = joint(J['sh' + k], 0, -0.75, 0);
    mesh(rbox(0.46, 0.72, 0.46, 0.1), M.armor, J['el' + k], [0, -0.3, 0]);
    J['ha' + k] = joint(J['el' + k], 0, -0.72, 0);
    // hammer fists
    mesh(rbox(0.56, 0.42, 0.56, 0.1), M.dark, J['ha' + k], [0, -0.12, 0]);
    for (let f = 0; f < 3; f++)
      mesh(rbox(0.13, 0.18, 0.16, 0.04), M.joint, J['ha' + k], [-0.17 + f * 0.17, -0.36, -0.14]);
    J['th' + k] = joint(J.hips, s * 0.36, -0.1, 0);
    mesh(rbox(0.38, 0.62, 0.42, 0.08), M.armor, J['th' + k], [0, -0.3, 0]);
    J['kn' + k] = joint(J['th' + k], 0, -0.62, 0);
    mesh(new THREE.SphereGeometry(0.2, 12, 8), M.joint, J['kn' + k]);
    mesh(rbox(0.3, 0.55, 0.34, 0.06), M.dark, J['kn' + k], [0, -0.28, 0.02]);
    J['ft' + k] = joint(J['kn' + k], 0, -0.6, 0);
    mesh(rbox(0.42, 0.16, 0.62, 0.05), M.armor, J['ft' + k], [0, -0.05, -0.1]);
  }
  return { root, body, J, vent, height: 3.4 };
}

function buildBomber(M) {
  const root = new THREE.Group();
  const body = joint(root, 0, 0.45, 0);
  mesh(new THREE.SphereGeometry(0.32, 20, 14), M.armor, body, null, null, [1, 0.8, 1]);
  mesh(
    new THREE.SphereGeometry(0.335, 20, 6, 0, TAU, Math.PI * 0.42, Math.PI * 0.16),
    M.warning,
    body,
    null,
    null,
    [1, 0.8, 1],
  );
  const core = mesh(new THREE.SphereGeometry(0.09, 12, 8), M.eye, body, [0, 0.22, 0], null, null, false);
  mesh(cyl(0.12, 0.16, 0.08, 12), M.dark, body, [0, 0.2, 0]);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    const hip = joint(body, Math.cos(a) * 0.26, -0.05, Math.sin(a) * 0.26);
    hip.rotation.y = -a;
    const up = joint(hip, 0, 0, 0);
    mesh(rbox(0.36, 0.05, 0.05, 0.015), M.dark, up, [0.18, 0, 0]);
    const knee = joint(up, 0.36, 0, 0);
    mesh(new THREE.SphereGeometry(0.035, 8, 6), M.joint, knee);
    mesh(cyl(0.025, 0.012, 0.42, 6), M.joint, knee, [0.05, -0.2, 0], [0, 0, 0.25]);
    legs.push({ up, knee, phase: i % 2 ? Math.PI : 0 });
  }
  return { root, body, core, legs, height: 0.7 };
}

function buildTitan(M) {
  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  const J = {};
  J.hips = joint(body, 0, 5.4, 0);
  mesh(rbox(3.2, 1.2, 2.2, 0.3), M.dark, J.hips);
  mesh(rbox(2.6, 0.4, 2.4, 0.12), M.warning, J.hips, [0, -0.5, 0]);
  J.torso = joint(J.hips, 0, 0.7, 0);
  mesh(cyl(0.9, 1.1, 1.0, 16), M.joint, J.torso, [0, 0.4, 0]);
  J.chest = joint(J.torso, 0, 1.0, 0);
  // armoured chest with a reactor core behind two plates that open when it staggers
  mesh(rbox(4.4, 2.6, 2.8, 0.4), M.armor, J.chest, [0, 1.4, 0.2]);
  mesh(rbox(3.8, 0.5, 0.4, 0.1), M.warning, J.chest, [0, 2.75, -1.1]);
  const core = mesh(
    new THREE.SphereGeometry(0.6, 24, 16),
    M.core,
    J.chest,
    [0, 1.3, -1.05],
    null,
    null,
    false,
  );
  const plates = [-1, 1].map((s) => {
    const p = joint(J.chest, s * 0.75, 1.3, -1.25);
    mesh(rbox(1.5, 1.9, 0.35, 0.12), M.armor, p, [0, 0, 0]);
    mesh(rbox(1.2, 0.08, 0.05, 0.02), M.glowOrange, p, [0, -0.6, -0.18], null, null, false);
    return { p, s };
  });
  mesh(rbox(3.6, 2.2, 1.2, 0.3), M.dark, J.chest, [0, 1.5, 1.6]);
  for (let i = 0; i < 3; i++) mesh(cyl(0.22, 0.22, 2.4, 12), M.joint, J.chest, [-1 + i, 1.6, 2.3], [0, 0, 0]);
  // head: a heavy sensor dome with one huge eye (the beam's source)
  J.head = joint(J.chest, 0, 2.9, -0.4);
  mesh(rbox(1.6, 1.1, 1.6, 0.35), M.armor, J.head, [0, 0.4, 0]);
  const eye = mesh(
    new THREE.SphereGeometry(0.32, 20, 14),
    M.eye,
    J.head,
    [0, 0.4, -0.78],
    null,
    [1, 0.7, 0.5],
    false,
  );
  mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 24), M.joint, J.head, [0, 0.4, -0.8]);
  // missile pods on the shoulders
  const pods = [];
  for (const s of [-1, 1]) {
    const pod = joint(J.chest, s * 2.6, 2.7, 0.3);
    mesh(rbox(1.3, 1.1, 1.8, 0.15), M.armor, pod);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++)
        mesh(
          cyl(0.13, 0.13, 0.1, 10),
          M.dark,
          pod,
          [-0.35 + c * 0.35, -0.3 + r * 0.32, -0.92],
          [Math.PI / 2, 0, 0],
        );
    mesh(rbox(1.35, 0.15, 1.6, 0.05), M.warning, pod, [0, 0.6, 0.1]);
    pods.push(pod);
  }
  // arms: left heavy cannon, right crushing claw
  for (const [s, k] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    J['sh' + k] = joint(J.chest, s * 2.5, 1.7, 0);
    mesh(new THREE.SphereGeometry(0.85, 16, 12), M.joint, J['sh' + k]);
    mesh(rbox(1.0, 2.0, 1.0, 0.2), M.armor, J['sh' + k], [s * 0.2, -1.0, 0]);
    J['el' + k] = joint(J['sh' + k], s * 0.2, -2.1, 0);
    mesh(new THREE.SphereGeometry(0.5, 12, 8), M.joint, J['el' + k]);
    if (k === 'L') {
      mesh(rbox(1.0, 1.0, 2.6, 0.2), M.dark, J['el' + k], [0, -0.2, -0.9]);
      mesh(cyl(0.3, 0.35, 1.6, 14), M.joint, J['el' + k], [0, -0.2, -2.6], [Math.PI / 2, 0, 0]);
      mesh(
        new THREE.TorusGeometry(0.34, 0.06, 8, 18),
        M.glowOrange,
        J['el' + k],
        [0, -0.2, -3.4],
        null,
        null,
        false,
      );
    } else {
      mesh(rbox(0.9, 2.0, 0.9, 0.2), M.armor, J['el' + k], [0, -1.0, 0]);
      J.claw = joint(J['el' + k], 0, -2.1, 0);
      for (let f = 0; f < 3; f++) {
        const a = (f / 3) * TAU;
        const fj = joint(J.claw, Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
        fj.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
        mesh(rbox(0.22, 1.0, 0.22, 0.06), M.dark, fj, [0, -0.5, 0]);
      }
    }
  }
  // digitigrade legs with huge feet
  for (const [s, k] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    J['th' + k] = joint(J.hips, s * 1.4, -0.3, 0);
    mesh(new THREE.SphereGeometry(0.75, 14, 10), M.joint, J['th' + k]);
    mesh(rbox(1.1, 2.8, 1.3, 0.25), M.armor, J['th' + k], [0, -1.3, -0.3], [-0.25, 0, 0]);
    J['kn' + k] = joint(J['th' + k], 0, -2.6, -0.8);
    mesh(new THREE.SphereGeometry(0.55, 12, 8), M.joint, J['kn' + k]);
    mesh(rbox(0.8, 2.2, 0.9, 0.2), M.dark, J['kn' + k], [0, -1.0, 0.35], [0.4, 0, 0]);
    for (let i = 0; i < 2; i++)
      mesh(cyl(0.12, 0.12, 1.9, 8), M.joint, J['kn' + k], [s * 0.5, -1.0, 0.6 + i * 0.1], [0.4, 0, 0]);
    J['an' + k] = joint(J['kn' + k], 0, -2.0, 0.75);
    mesh(new THREE.SphereGeometry(0.4, 10, 8), M.joint, J['an' + k]);
    J['ft' + k] = joint(J['an' + k], 0, 0, 0);
    mesh(rbox(1.6, 0.5, 2.6, 0.18), M.armor, J['ft' + k], [0, -0.55, -0.4]);
    for (let t = -1; t <= 1; t++)
      mesh(rbox(0.38, 0.32, 0.7, 0.08), M.dark, J['ft' + k], [t * 0.55, -0.62, -1.9], [0.25, 0, 0]);
    mesh(rbox(1.0, 0.12, 0.6, 0.04), M.warning, J['ft' + k], [0, -0.27, 0.4]);
  }
  return { root, body, J, eye, core, plates, pods, height: 11 };
}

// ------------------------------------------------------------------------------------------- manager
export function createEnemyView(engine) {
  const { scene, fx, mats } = engine;
  const emissive = (c, k) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
    m.userData.emissive = true;
    return m;
  };
  const M = {
    armor: mats.robot('armor'),
    dark: mats.robot('dark'),
    joint: mats.robot('joint'),
    eye: mats.robot('eye'),
    warning: mats.robot('warning'),
    glowOrange: emissive(0xff6a1a, 6),
    navR: emissive(0xff2010, 8),
    navG: emissive(0x10ff40, 8),
    core: emissive(0xff5020, 3),
    blur: new THREE.MeshBasicMaterial({
      color: 0x1a1d22,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };
  const group = new THREE.Group();
  group.name = 'enemies';
  scene.add(group);
  const live = new Map(); // id → view
  const pool = {}; // type → rigs to reuse
  const shotViews = new Map();
  const tele = []; // telegraph meshes (titan marks)
  const markGeo = new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2);
  const markFill = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
  let beam = null;
  let time = 0;

  function make(type) {
    switch (type) {
      case 'drone':
        return buildDrone(M);
      case 'trooper':
        return buildTrooper(M);
      case 'brute':
        return buildBrute(M);
      case 'bomber':
        return buildBomber(M);
      case 'titan':
        return buildTitan(M);
      default:
        return null;
    }
  }

  function add(e) {
    let rig = (pool[e.type] || []).pop();
    if (rig) {
      // a recycled rig: undo what death and animation left behind
      rig.root.visible = true;
      rig.body.scale.setScalar(1);
      rig.body.rotation.set(0, 0, 0);
      rig.body.position.y = e.type === 'bomber' ? 0.45 : 0;
    } else {
      rig = make(e.type);
      if (!rig) return null;
      skinRig(
        rig.root,
        new Set(
          [rig.core, rig.eye, rig.vent, ...(rig.rotors || []).map((r) => r.disc)].filter(
            (x) => x && x.isMesh,
          ),
        ),
      );
    }
    const v = {
      id: e.id,
      type: e.type,
      rig,
      pos: { ...e.pos },
      tgt: { ...e.pos },
      yaw: e.yaw,
      tgtYaw: e.yaw,
      vel: { x: 0, y: 0, z: 0 },
      speed: 0,
      phase: Math.random() * TAU,
      state: e.state,
      stateT: 0,
      hp: e.hp,
      maxHp: e.maxHp,
      flash: 0,
      deadT: -1,
      lifted: false,
      stunned: false,
      aim: null,
      spin: 0,
      lastSeen: time,
      spawnT: 0,
      telegraph: null,
    };
    rig.root.position.set(e.pos.x, e.pos.y, e.pos.z);
    rig.root.rotation.y = e.yaw;
    group.add(rig.root);
    live.set(e.id, v);
    if (e.state === 'spawn') {
      // arrive: drones drop from above, ground units teleport in with a flash
      if (e.type !== 'drone' && e.type !== 'titan') {
        fx.burst('electric', { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }, { color: 0xff5030, count: 14 });
        fx.light(
          { x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z },
          { color: 0xff4020, intensity: 120, distance: 10, life: 0.3 },
        );
      }
    }
    return v;
  }

  function remove(v) {
    v.rig.root.removeFromParent();
    (pool[v.type] ||= []).push(v.rig);
    if (v.telegraph) v.telegraph.kill();
    live.delete(v.id);
  }

  /** Feed the current enemy list (sim.views() on the host, decodeSnap().enemies on clients). */
  function sync(list) {
    const seen = new Set();
    for (const e of list) {
      seen.add(e.id);
      let v = live.get(e.id);
      if (!v) v = add(e);
      if (!v) continue;
      v.lastSeen = time;
      if (v.deadT < 0 && e.state === 'dead') die(v, e);
      if (e.hp < v.hp - 0.5) v.flash = 1;
      v.hp = e.hp;
      v.maxHp = e.maxHp;
      if (e.state !== v.state) {
        v.state = e.state;
        v.stateT = 0;
      }
      v.tgt = { x: e.pos.x, y: e.pos.y, z: e.pos.z };
      v.tgtYaw = e.yaw;
      v.lifted = e.lifted;
      v.stunned = e.stunned;
      v.aim = e.aim || null;
      v.t = e.t;
    }
    for (const v of live.values()) if (!seen.has(v.id) && v.deadT < 0) remove(v);
  }

  function die(v, e) {
    v.deadT = 0;
    const p = { x: e.pos.x, y: e.pos.y + (v.rig.height || 1) * 0.5, z: e.pos.z };
    if (v.telegraph) {
      v.telegraph.kill();
      v.telegraph = null;
    }
    if (v.type === 'drone') {
      fx.burst('explosion', { x: e.pos.x, y: e.pos.y, z: e.pos.z }, { scale: 0.45 });
      v.vel.y = 2;
      v.spin = (Math.random() - 0.5) * 12;
    } else if (v.type === 'bomber') {
      fx.burst('explosion', p, { scale: 0.8 });
      v.rig.root.visible = false;
    } else if (v.type === 'titan') {
      fx.burst('bigExplosion', { x: e.pos.x, y: e.pos.y + 7, z: e.pos.z }, { scale: 1.5 });
      fx.shake(1);
    } else {
      fx.burst('sparks', p, { count: 26, color: 0xffb060 });
      fx.burst('electric', p, { color: 0xff6030, count: 10 });
      fx.burst('smoke', p, { count: 4 });
      if (v.type === 'brute') fx.burst('explosion', p, { scale: 0.5 });
    }
  }

  // ------------------------------------------------------------------------------- animation
  function animDrone(v, dt) {
    const r = v.rig;
    const sp = Math.hypot(v.vel.x, v.vel.z);
    // bank into the direction of travel, in the drone's own frame
    const fx0 = -Math.sin(v.yaw);
    const fz0 = -Math.cos(v.yaw);
    const fwd = (v.vel.x * fx0 + v.vel.z * fz0) / 8;
    const side = (v.vel.x * -fz0 + v.vel.z * fx0) / 8;
    r.body.rotation.x = damp(r.body.rotation.x, clamp(-fwd * 0.35, -0.45, 0.45), 6, dt);
    r.body.rotation.z = damp(r.body.rotation.z, clamp(-side * 0.35, -0.45, 0.45), 6, dt);
    r.body.position.y = Math.sin(time * 2.3 + v.id) * 0.06;
    const spin = v.deadT >= 0 ? 4 : 60 + sp * 3;
    for (const ro of r.rotors) {
      ro.blades.rotation.y += spin * dt;
      ro.disc.visible = v.deadT < 0;
    }
    r.eye.rotation.x = damp(r.eye.rotation.x, v.state === 'aim' ? -0.25 : 0, 8, dt);
    if (v.deadT >= 0) {
      r.body.rotation.x += v.spin * 0.3 * dt;
      r.body.rotation.z += v.spin * dt;
    }
  }

  function animBiped(v, dt, kind) {
    const r = v.rig;
    const J = r.J;
    const brute = kind === 'brute';
    const sp = v.speed;
    const stride = brute ? 2.6 : 1.7;
    v.phase = (v.phase + (sp * dt * TAU) / stride) % TAU;
    const k = clamp(sp / (brute ? 4 : 4.2), 0, 1.6);
    const ph = v.phase;
    const T = {};
    const set = (n, x = 0, y = 0, z = 0) => (T[n] = [x, y, z]);
    for (const n in J) set(n);
    let hipY = 0;
    let bodyX = 0;
    const st = v.state;
    const t = v.stateT;
    // locomotion
    for (const [leg, off] of [
      ['L', 0],
      ['R', Math.PI],
    ]) {
      const p = ph + off;
      if (brute) {
        T['th' + leg][0] = 0.55 * k * Math.sin(p);
        T['kn' + leg][0] = -0.2 - 0.7 * k * Math.max(0, Math.cos(p - 0.4));
        T['ft' + leg][0] = -T['th' + leg][0] - T['kn' + leg][0] * 0.6;
        T['sh' + leg][0] = -0.45 * k * Math.sin(p);
        T['el' + leg][0] = -0.4;
      } else {
        // reverse knee: thigh forward, shin back
        T['th' + leg][0] = -0.3 + 0.6 * k * Math.sin(p);
        T['kn' + leg][0] = 0.7 + 0.5 * k * Math.max(0, Math.cos(p - 0.3));
        T['an' + leg][0] = -0.4 - 0.3 * k * Math.max(0, -Math.sin(p));
        T['ft' + leg][0] = 0;
      }
    }
    hipY = (brute ? -0.08 : -0.04) * k + (brute ? 0.1 : 0.04) * k * Math.abs(Math.cos(ph));
    T.hips[1] = 0.1 * k * Math.sin(ph);
    T.chest[1] = -0.12 * k * Math.sin(ph);
    if (brute) {
      T.spine[0] = 0.25;
      T.head[0] = -0.2;
    }
    if (!brute) {
      // rifle held at the ready across the body
      set('shR', 0.7, 0, 0.2);
      set('elR', 0.9, 0, 0);
      set('haR', -0.55, 0, 0);
      set('shL', 0.9, 0, -0.35);
      set('elL', 1.2, 0, 0.3);
      set('haL', 0, 0, 0);
      if (st === 'aim' || st === 'fire') {
        // shoulder the rifle and look down the sights
        set('shR', 1.45, 0, 0.1);
        set('elR', 0.15, 0, 0);
        set('haR', -0.05, 0, 0);
        set('shL', 1.35, 0, -0.55);
        set('elL', 0.6, 0.3, 0.2);
        T.chest[1] += 0.15;
        T.head[1] = -0.1;
        if (st === 'fire') T.chest[0] = 0.05 * Math.sin(time * 40);
      }
    } else {
      if (st === 'melee') {
        const up = clamp(t / 0.5, 0, 1);
        const dn = clamp((t - 0.5) / 0.15, 0, 1);
        const sw = -2.6 * up * (1 - dn) + 0.6 * dn;
        set('shL', sw, 0, -0.2);
        set('shR', sw, 0, 0.2);
        set('elL', -0.3);
        set('elR', -0.3);
        T.spine[0] = 0.25 - 0.3 * up + 0.7 * dn;
        hipY -= 0.3 * dn;
      } else if (st === 'charge') {
        if (t < 0.85) {
          // rear up and roar
          const a = Math.sin(clamp(t / 0.85, 0, 1) * Math.PI);
          T.spine[0] = -0.5 * a;
          T.head[0] = -0.6 * a;
          set('shL', -0.4 * a, 0, -1.2 * a);
          set('shR', -0.4 * a, 0, 1.2 * a);
          r.vent.scale.setScalar(1 + a);
        } else {
          T.spine[0] = 0.75;
          set('shL', 0.9, 0, -0.3);
          set('shR', 0.9, 0, 0.3);
        }
      }
    }
    if (st === 'stagger' || st === 'stunned') {
      T.spine[0] -= 0.35 + 0.1 * Math.sin(time * 12);
      T.head[0] -= 0.3;
      set('shL', -0.4, 0, -0.6);
      set('shR', -0.4, 0, 0.6);
      if (Math.random() < dt * 6)
        fx.burst(
          'electric',
          { x: v.pos.x, y: v.pos.y + (r.height || 2) * 0.7, z: v.pos.z },
          { color: 0x8fd0ff, count: 4 },
        );
    }
    if (st === 'lifted') {
      const w = time * 5 + v.id;
      for (const n of ['shL', 'shR', 'thL', 'thR'])
        T[n] = [
          Math.sin(w + n.length) * 1.2,
          0,
          (n.endsWith('L') ? -1 : 1) * (0.6 + 0.4 * Math.sin(w * 1.3)),
        ];
      T.spine[0] = -0.4;
    }
    if (v.deadT >= 0) {
      // collapse
      const c = clamp(v.deadT / 0.7, 0, 1);
      bodyX = -1.5 * c * c;
      hipY = -(brute ? 1.2 : 0.9) * c;
      for (const n of ['thL', 'thR']) T[n][0] = 1.2 * c;
      for (const n of ['knL', 'knR']) T[n][0] = (brute ? -1.6 : 1.6) * c;
      T.head[0] = 0.5 * c;
      set('shL', -0.3, 0, -1 * c);
      set('shR', -0.3, 0, 1 * c);
    }
    const a = 1 - Math.exp(-(st === 'fire' || st === 'melee' ? 22 : 12) * dt);
    for (const n in J) {
      const tg = T[n];
      const j = J[n];
      j.rotation.x += (tg[0] - j.rotation.x) * a;
      j.rotation.y += (tg[1] - j.rotation.y) * a;
      j.rotation.z += (tg[2] - j.rotation.z) * a;
    }
    J.hips.position.y = (brute ? 1.35 : 1.12) + hipY;
    r.body.rotation.x = damp(r.body.rotation.x, bodyX, 10, dt);
    if (v.state === 'lifted') r.body.rotation.z = Math.sin(time * 2 + v.id) * 0.5;
    else r.body.rotation.z = damp(r.body.rotation.z, 0, 6, dt);
  }

  function animBomber(v, dt) {
    const r = v.rig;
    v.phase += v.speed * dt * 4;
    r.legs.forEach((L) => {
      const p = v.phase + L.phase;
      L.up.rotation.z = 0.35 + 0.35 * Math.max(0, Math.sin(p));
      L.up.rotation.y = 0.3 * Math.cos(p) * clamp(v.speed / 5, 0, 1);
      L.knee.rotation.z = -0.9;
    });
    r.body.position.y = 0.45 + Math.abs(Math.sin(v.phase)) * 0.04;
    const arming = v.state === 'aim';
    const rate = arming ? 18 : 4;
    const on = Math.sin(time * rate + v.id) > 0;
    r.core.scale.setScalar(on ? 1.3 : 0.7);
    if (arming) r.body.scale.setScalar(1 + clamp(v.stateT / 0.6, 0, 1) * 0.25);
  }

  function animTitan(v, dt, boss) {
    const r = v.rig;
    const J = r.J;
    const sp = v.speed;
    v.phase = (v.phase + (sp * dt * TAU) / 7) % TAU;
    const k = clamp(sp / 3.2, 0, 1.4);
    const ph = v.phase;
    const atk = boss && boss.attack;
    const at = boss ? boss.atkT || 0 : 0;
    const T = {};
    for (const n in J) T[n] = [0, 0, 0];
    let hipY = 0;
    for (const [leg, off] of [
      ['L', 0],
      ['R', Math.PI],
    ]) {
      const p = ph + off;
      T['th' + leg][0] = 0.3 * k * Math.sin(p);
      T['kn' + leg][0] = 0.25 * k * Math.max(0, Math.cos(p));
      T['an' + leg][0] = -T['th' + leg][0] - T['kn' + leg][0];
    }
    hipY = -0.25 * k * Math.abs(Math.sin(ph));
    T.torso[1] = 0.08 * k * Math.sin(ph);
    T.shL = [-0.2 * k * Math.sin(ph), 0, -0.1];
    T.shR = [0.2 * k * Math.sin(ph), 0, 0.1];
    T.elL = [-0.5, 0, 0];
    T.elR = [-0.3, 0, 0];
    // head tracks the beam / squad
    if (atk === 'rockets') {
      const a = clamp(at / 1.3, 0, 1);
      T.chest[0] = -0.2 * a;
      r.pods.forEach((p) => (p.rotation.x = -0.6 * a));
      if (at > 1.25 && at < 1.5 && Math.random() < 0.6) {
        const p = r.pods[Math.random() < 0.5 ? 0 : 1];
        const w = new THREE.Vector3();
        p.getWorldPosition(w);
        fx.burst('muzzle', { x: w.x, y: w.y + 0.6, z: w.z }, { color: 0xffa040 });
        fx.burst('smoke', { x: w.x, y: w.y + 0.6, z: w.z }, { count: 2 });
      }
    } else r.pods.forEach((p) => (p.rotation.x = damp(p.rotation.x, 0, 4, dt)));
    if (atk === 'stomp') {
      const up = clamp(at / 0.9, 0, 1);
      const dn = clamp((at - 0.9) / 0.15, 0, 1);
      T.thR[0] = 0.9 * up * (1 - dn);
      T.knR[0] = 0.9 * up * (1 - dn);
      T.anR[0] = -0.6 * up * (1 - dn);
      T.chest[0] = 0.15 * dn;
      hipY += 0.4 * up * (1 - dn) - 0.5 * dn;
    }
    if (atk === 'beam' && boss.beamOn) {
      T.head[0] = 0.15;
      T.chest[0] = 0.1;
    }
    if (atk === 'summon') {
      T.shL = [-2.4 * clamp(at / 1, 0, 1), 0, -0.3];
      T.shR = [-2.4 * clamp(at / 1, 0, 1), 0, 0.3];
      T.head[0] = -0.4;
    }
    if (atk === 'charge') {
      T.chest[0] = at < 1.2 ? -0.3 : 0.4;
      T.head[0] = at < 1.2 ? -0.3 : 0.1;
    }
    const stag = v.state === 'stagger';
    if (stag) {
      T.chest[0] = 0.5 + 0.05 * Math.sin(time * 9);
      T.head[0] = 0.4;
      hipY -= 1.2;
      T.thL[0] = 0.8;
      T.thR[0] = 0.6;
      T.knL[0] = 1.4;
      T.knR[0] = 1.2;
      T.anL[0] = -1.4;
      T.anR[0] = -1.2;
      if (Math.random() < dt * 10) {
        const w = new THREE.Vector3();
        r.core.getWorldPosition(w);
        fx.burst('sparks', w, { count: 10, color: 0xffa040 });
        fx.burst('electric', w, { color: 0xff7040, count: 4 });
      }
    }
    // chest plates swing open to expose the core
    const open = stag ? 1 : 0;
    for (const pl of r.plates) {
      pl.p.rotation.y = damp(pl.p.rotation.y, pl.s * 1.25 * open, 5, dt);
      pl.p.position.x = damp(pl.p.position.x, pl.s * (0.75 + 0.8 * open), 5, dt);
    }
    const glow =
      (stag ? 9 : 2.5) +
      Math.sin(time * (stag ? 14 : 3)) * (stag ? 3 : 0.6) +
      (boss && boss.phase >= 2 ? 3 : 0);
    M.core.color.setRGB(1, 0.32, 0.12).multiplyScalar(glow);
    if (v.deadT >= 0) {
      const c = clamp(v.deadT / 2.2, 0, 1);
      T.chest[0] = 0.6 * c;
      hipY = -3.4 * c * c;
      T.thL[0] = T.thR[0] = 1.3 * c;
      T.knL[0] = T.knR[0] = 1.6 * c;
      if (Math.random() < dt * 8 * (1 - c)) {
        const w = new THREE.Vector3();
        r.core.getWorldPosition(w);
        fx.burst(
          'explosion',
          {
            x: w.x + (Math.random() - 0.5) * 4,
            y: w.y + (Math.random() - 0.5) * 3,
            z: w.z + (Math.random() - 0.5) * 4,
          },
          { scale: 0.5 },
        );
      }
    }
    const a = 1 - Math.exp(-6 * dt);
    for (const n in J) {
      const tg = T[n];
      J[n].rotation.x += (tg[0] - J[n].rotation.x) * a;
      J[n].rotation.y += (tg[1] - J[n].rotation.y) * a;
      J[n].rotation.z += (tg[2] - J[n].rotation.z) * a;
    }
    J.hips.position.y = damp(J.hips.position.y, 5.4 + hipY, 8, dt);
    // footfalls shake the street
    const s = Math.sin(ph);
    if (k > 0.2 && Math.sign(s) !== Math.sign(v.lastStep || 0)) {
      fx.shake(0.12 * fx.proximity(v.pos));
      fx.burst('dust', { x: v.pos.x, y: v.pos.y, z: v.pos.z }, { scale: 0.8 });
    }
    v.lastStep = s;
  }

  // ------------------------------------------------------------------------------- telegraphs
  function eyeWorld(v) {
    const w = new THREE.Vector3();
    v.rig.eye.getWorldPosition(w);
    return { x: w.x, y: w.y, z: w.z };
  }
  function updateTelegraph(v) {
    const want =
      v.aim &&
      (v.state === 'aim' || v.state === 'fire') &&
      v.deadT < 0 &&
      (v.type === 'drone' || v.type === 'trooper');
    if (!want) {
      if (v.telegraph) {
        v.telegraph.kill();
        v.telegraph = null;
      }
      return;
    }
    let from;
    if (v.type === 'drone') {
      const w = new THREE.Vector3(0, -0.05, -0.75);
      v.rig.gun.localToWorld(w);
      from = { x: w.x, y: w.y, z: w.z };
    } else {
      const w = new THREE.Vector3(0, 0.02, -0.75);
      v.rig.rifle.localToWorld(w);
      from = { x: w.x, y: w.y, z: w.z };
    }
    if (!v.telegraph) v.telegraph = fx.beam('laser', from, v.aim, { life: 0, width: 0.012, color: 0xff1a0a });
    v.telegraph.update(from, v.aim);
    v.telegraph.o.width = v.state === 'aim' ? 0.008 + 0.02 * clamp(v.stateT / 0.6, 0, 1) : 0.006;
  }

  function syncMarks(boss) {
    const marks =
      boss && boss.attack && boss.attack !== 'arrive' && boss.attack !== 'stagger' && boss.attack !== 'phase'
        ? boss.marks || []
        : [];
    while (tele.length < marks.length) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        markGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1, 0.12, 0.04).multiplyScalar(5),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const fill = new THREE.Mesh(
        markFill,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1, 0.1, 0.02).multiplyScalar(1.5),
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      ring.renderOrder = fill.renderOrder = 3;
      g.add(ring, fill);
      g.userData = { ring, fill };
      scene.add(g);
      tele.push(g);
    }
    tele.forEach((g, i) => {
      const m = marks[i];
      g.visible = !!m;
      if (!m) return;
      const gy = engine.groundAt ? engine.groundAt(m.x, m.z) : 0;
      g.position.set(m.x, gy + 0.08, m.z);
      g.scale.setScalar(m.r || 4);
      const wind = boss.attack === 'stomp' ? 1.05 : boss.attack === 'rockets' ? 2.2 : 1.2;
      const p = clamp((boss.atkT || 0) / wind, 0, 1);
      g.userData.fill.scale.setScalar(Math.max(0.01, p));
      g.userData.ring.material.opacity = 0.6 + 0.4 * Math.sin(time * (8 + p * 16));
    });
  }

  function updateBeam(v, boss) {
    if (!boss || !boss.beamOn || v.deadT >= 0) {
      if (beam) {
        beam.kill();
        beam = null;
      }
      return;
    }
    const from = eyeWorld(v);
    const yaw = boss.beamYaw;
    const dir = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    // the beam rakes the street: aim ~40 m out on the ground and stop at what it hits
    const g = engine.groundAt ? engine.groundAt(v.pos.x + dir.x * 40, v.pos.z + dir.z * 40) : 0;
    let to = { x: v.pos.x + dir.x * 40, y: g + 0.3, z: v.pos.z + dir.z * 40 };
    if (engine.raycast) {
      const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const hit = engine.raycast(from, d, Math.hypot(d.x, d.y, d.z));
      if (hit) to = hit.point;
    }
    if (!beam) beam = fx.beam('laser', from, to, { life: 0, width: 0.22, color: 0xff2a0a });
    beam.update(from, to);
    if (Math.random() < 0.7) {
      fx.burst('sparks', to, { count: 4, color: 0xff7040 });
      if (Math.random() < 0.15) fx.decal(to, null, 'scorch', 1.4);
    }
    if (Math.random() < 0.3) fx.burst('smoke', to, { count: 1 });
    fx.light(to, { color: 0xff3010, intensity: 90, distance: 10, life: 0.05 });
  }

  // ------------------------------------------------------------------------------- shots
  function syncShots(list) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id);
      let v = shotViews.get(s.id);
      if (!v) {
        v = { id: s.id, kind: s.kind, pos: { ...s.pos }, vel: { ...s.vel }, prev: { ...s.pos }, smokeT: 0 };
        shotViews.set(s.id, v);
      } else {
        // correct gently toward the authoritative position
        v.pos.x += (s.pos.x - v.pos.x) * 0.5;
        v.pos.y += (s.pos.y - v.pos.y) * 0.5;
        v.pos.z += (s.pos.z - v.pos.z) * 0.5;
        v.vel = { ...s.vel };
      }
      v.seen = time;
    }
    for (const [id, v] of shotViews) if (!seen.has(id) && time - v.seen > 0.12) shotViews.delete(id);
  }
  function drawShots(dt) {
    for (const v of shotViews.values()) {
      v.prev = { ...v.pos };
      v.pos.x += v.vel.x * dt;
      v.pos.y += v.vel.y * dt;
      v.pos.z += v.vel.z * dt;
      const col = SHOT_COL[v.kind] || 0xff4020;
      const sp = Math.hypot(v.vel.x, v.vel.y, v.vel.z) || 1;
      const len = v.kind === 'laser' ? 2.4 : v.kind === 'plasma' ? 1.1 : 0.6;
      const tail = {
        x: v.pos.x - (v.vel.x / sp) * len,
        y: v.pos.y - (v.vel.y / sp) * len,
        z: v.pos.z - (v.vel.z / sp) * len,
      };
      if (v.kind === 'laser') {
        fx.segment(tail, v.pos, 0.18, col, 2, 0.02);
        fx.segment(tail, v.pos, 0.04, 0xffffff, 6, 0.02, col);
      } else if (v.kind === 'plasma') {
        fx.segment(tail, v.pos, 0.32, col, 2.5, 0.02);
        fx.segment(tail, v.pos, 0.1, 0xffe0c0, 6, 0.02, col);
      } else {
        fx.segment(tail, v.pos, 0.3, 0xffc070, 5, 0.02);
        v.smokeT -= dt;
        if (v.smokeT <= 0) {
          v.smokeT = 0.03;
          fx.burst('smoke', tail, { count: 1, scale: 0.6 });
        }
      }
    }
  }

  // ------------------------------------------------------------------------------- events
  function onEvent(ev) {
    switch (ev.type) {
      case 'shot': {
        const col = SHOT_COL[ev.kind] || 0xff4020;
        fx.burst('muzzle', ev.pos, { color: col });
        fx.light(ev.pos, { color: col, intensity: 40, distance: 6, life: 0.06 });
        if (!shotViews.has(ev.id))
          shotViews.set(ev.id, {
            id: ev.id,
            kind: ev.kind,
            pos: { ...ev.pos },
            vel: { ...ev.vel },
            prev: { ...ev.pos },
            smokeT: 0,
            seen: time,
          });
        break;
      }
      case 'impact': {
        const col = SHOT_COL[ev.kind] || 0xff4020;
        fx.burst('plasmaHit', ev.pos, { color: col, scale: 0.5 });
        fx.burst('sparks', ev.pos, { count: 6, color: col });
        if (Math.random() < 0.4) fx.decal(ev.pos, null, 'scorch', 0.6);
        shotViews.delete(ev.id);
        break;
      }
      case 'explode': {
        const s =
          ev.kind === 'titan'
            ? 2
            : ev.kind === 'pylon'
              ? 1.4
              : ev.kind === 'stomp'
                ? 0
                : clamp(ev.radius / 6, 0.5, 1.5);
        if (ev.kind === 'stomp') {
          fx.ring(ev.pos, { radius: ev.radius, color: 0xffb070, life: 0.6, intensity: 3 });
          fx.burst('dust', ev.pos, { scale: 2.4, count: 30 });
          fx.burst('debris', { x: ev.pos.x, y: ev.pos.y + 0.4, z: ev.pos.z }, { count: 14 });
          fx.decal(ev.pos, null, 'crack', 8);
          fx.shake(0.9 * fx.proximity(ev.pos));
        } else fx.burst(s > 1.2 ? 'bigExplosion' : 'explosion', ev.pos, { scale: s });
        break;
      }
      case 'blocked':
        fx.burst('sparks', ev.pos, { count: 10, color: 0xffc040 });
        fx.burst('plasmaHit', ev.pos, { color: 0xffb02e, scale: 0.6 });
        break;
      case 'hit': {
        const v = live.get(ev.enemyId);
        if (!v) break;
        v.flash = 1;
        const p = { x: v.pos.x, y: v.pos.y + (v.rig.height || 1.5) * 0.6, z: v.pos.z };
        fx.burst('sparks', p, { count: ev.dmg > 40 ? 18 : 8, color: 0xffd090 });
        if (ev.combo) fx.burst('electric', p, { color: 0xffffff, count: 12 });
        break;
      }
    }
  }

  // ------------------------------------------------------------------------------- frame
  function update(dt, { boss } = {}) {
    time += dt;
    for (const v of [...live.values()]) {
      // smooth toward the authoritative state (host: the same frame; clients: 15 Hz snapshots)
      const px = v.pos.x;
      const pz = v.pos.z;
      if (v.deadT < 0 || v.type !== 'drone') {
        v.pos.x = damp(v.pos.x, v.tgt.x, 14, dt);
        v.pos.y = damp(v.pos.y, v.tgt.y, v.type === 'titan' ? 10 : 14, dt);
        v.pos.z = damp(v.pos.z, v.tgt.z, 14, dt);
      } else {
        // a dead drone falls out of the sky
        v.vel.y -= 20 * dt;
        v.pos.y += v.vel.y * dt;
        const g = engine.groundAt ? engine.groundAt(v.pos.x, v.pos.z) : 0;
        if (v.pos.y < g + 0.3) {
          if (!v.crashed) {
            v.crashed = true;
            fx.burst('explosion', { x: v.pos.x, y: g + 0.3, z: v.pos.z }, { scale: 0.5 });
          }
          v.pos.y = g + 0.3;
          v.vel.y = 0;
        }
      }
      if (dt > 0) {
        const vx = (v.pos.x - px) / dt;
        const vz = (v.pos.z - pz) / dt;
        v.vel.x = damp(v.vel.x, vx, 10, dt);
        v.vel.z = damp(v.vel.z, vz, 10, dt);
      }
      v.speed = Math.hypot(v.vel.x, v.vel.z);
      v.yaw += wrap(v.tgtYaw - v.yaw) * (1 - Math.exp(-(v.type === 'titan' ? 4 : 12) * dt));
      v.stateT += dt;
      const r = v.rig;
      r.root.position.set(v.pos.x, v.pos.y, v.pos.z);
      r.root.rotation.y = v.yaw;
      if (v.type === 'drone') animDrone(v, dt);
      else if (v.type === 'bomber') animBomber(v, dt);
      else if (v.type === 'titan') {
        animTitan(v, dt, boss);
        updateBeam(v, boss);
      } else animBiped(v, dt, v.type);
      // hit flash: a quick white pop
      if (v.flash > 0) {
        v.flash = Math.max(0, v.flash - dt * 8);
        const s = 1 + v.flash * 0.04;
        r.body.scale.setScalar(s);
      }
      updateTelegraph(v);
      if (v.deadT >= 0) {
        v.deadT += dt;
        const linger = v.type === 'titan' ? 8 : 2.6;
        if (v.deadT > linger) {
          // sink into the street and go
          r.root.position.y -= (v.deadT - linger) * 1.5;
          if (v.deadT > linger + 1.2) remove(v);
        } else if (v.type !== 'bomber' && Math.random() < dt * 3)
          fx.burst(
            'smoke',
            { x: v.pos.x, y: v.pos.y + 0.6, z: v.pos.z },
            { count: 1, scale: v.type === 'titan' ? 2 : 0.6 },
          );
      }
    }
    syncMarks(boss);
    drawShots(dt);
  }

  function clear() {
    for (const v of [...live.values()]) remove(v);
    shotViews.clear();
    if (beam) beam.kill();
    beam = null;
    tele.forEach((g) => (g.visible = false));
  }

  /** Screen-space info the HUD needs: hurt enemies' health bars and the boss. */
  function bars() {
    const out = [];
    for (const v of live.values()) {
      if (v.deadT >= 0 || v.type === 'titan' || v.hp >= v.maxHp) continue;
      out.push({
        id: v.id,
        pos: { x: v.pos.x, y: v.pos.y + (v.rig.height || 1.5) + 0.4, z: v.pos.z },
        frac: v.hp / v.maxHp,
        type: v.type,
      });
    }
    return out;
  }

  return { group, sync, syncShots, onEvent, update, clear, bars, views: live };
}
