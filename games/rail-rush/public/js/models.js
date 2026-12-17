// 3D models & articulated character animation for Rail Rush (runner, chaser, trains, barriers, pickups, portals).
import { TRAIN_H, TRAIN_LEN, RAMP_LEN, LOW_BARRIER_H, HIGH_BARRIER_BOT, HIGH_BARRIER_TOP } from './data.js';

const THREE = window.THREE;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.5,
    metalness: opts.metalness ?? 0.15,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    depthWrite: opts.depthWrite ?? true,
    blending: opts.blending ?? THREE.NormalBlending,
  });
}

// Shared reusable geometries & materials for coins, trains & barriers (keeps 60fps draw/memory overhead low)
const shared = {
  wheelGeo: new THREE.CylinderGeometry(0.22, 0.22, 0.12, 14),
  flangeGeo: new THREE.CylinderGeometry(0.25, 0.25, 0.03, 14),
  axleGeo: new THREE.CylinderGeometry(0.055, 0.055, 1.5, 8),
  bogieFrameGeo: new THREE.BoxGeometry(1.66, 0.22, 2.2),
  couplerGeo: new THREE.BoxGeometry(0.32, 0.22, 0.42),
  headlightBeamGeo: new THREE.ConeGeometry(1.35, 9.5, 16, 1, true),
  headlightBulbGeo: new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12),
  steelDarkM: mat(0x1b202e, { roughness: 0.55, metalness: 0.72 }),
  steelBrightM: mat(0x8896ad, { roughness: 0.25, metalness: 0.85 }),
  rubberM: mat(0x11131a, { roughness: 0.9, metalness: 0.05 }),
  bulbM: new THREE.MeshBasicMaterial({ color: 0xfff8d6 }),
  beamM: new THREE.MeshBasicMaterial({
    color: 0xfff2b8,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
  markerRedM: new THREE.MeshBasicMaterial({ color: 0xff2947 }),
  podM: mat(0x707b92, { roughness: 0.45, metalness: 0.55 }),
  barrierLegM: mat(0x252d40, { metalness: 0.65, roughness: 0.4 }),
  beaconAmberM: mat(0xffc933, { emissive: 0xffaa00, emissiveIntensity: 1.5 }),
  clearLedM: mat(0xffd23f, { emissive: 0xffb800, emissiveIntensity: 1.3 }),
  destLedMats: [0xff4f8b, 0xffd23f, 0x00f0ff, 0x4dffb8].map((c) => new THREE.MeshBasicMaterial({ color: c })),
  coinMat: new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: 0xff9f1a,
    emissiveIntensity: 0.38,
    metalness: 0.85,
    roughness: 0.18,
  }),
};
shared.wheelGeo.rotateZ(Math.PI * 0.5);
shared.flangeGeo.rotateZ(Math.PI * 0.5);
shared.axleGeo.rotateZ(Math.PI * 0.5);
shared.headlightBulbGeo.rotateX(Math.PI * 0.5);
shared.headlightBeamGeo.rotateX(-Math.PI * 0.5); // tip at z=0, cone flares toward +Z

export function createRunner(style, boardStyle) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinM = mat(style.skin, { roughness: 0.62, metalness: 0.04 });
  const jacketM = mat(style.jacket, { roughness: 0.48, metalness: 0.08 });
  const jacketDarkM = mat(style.jacket, { roughness: 0.58, metalness: 0.05 });
  jacketDarkM.color.multiplyScalar(0.7);
  const hoodieTrimM = mat(0xeaf0ff, { roughness: 0.5 });
  const pantsM = mat(style.pants, { roughness: 0.65, metalness: 0.05 });
  const capM = mat(style.cap, { roughness: 0.42, metalness: 0.08 });
  const hairM = mat(style.hair, { roughness: 0.72, metalness: 0.04 });
  const shoeM = mat(style.shoes, {
    roughness: 0.34,
    metalness: 0.12,
    emissive: style.shoes,
    emissiveIntensity: 0.16,
  });
  const soleM = mat(0xf4f7ff, { roughness: 0.55, metalness: 0.05 });
  const packM = mat(0x1f253b, { roughness: 0.55, metalness: 0.18 });
  const strapM = mat(0x121624, { roughness: 0.7, metalness: 0.1 });

  // Pelvis / waist belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), pantsM);
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Athletic torso + layered streetwear hoodie/jacket + collar + backpack
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.96, 0);
  body.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.34), jacketM);
  chest.position.y = 0.28;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Inner shirt front zipper panel
  const shirtPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.04), jacketDarkM);
  shirtPanel.position.set(0, 0.28, -0.17);
  torsoGroup.add(shirtPanel);

  // Hoodie collar + folded back hood
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.1, 12), jacketDarkM);
  collar.position.set(0, 0.57, 0);
  torsoGroup.add(collar);

  const hoodFold = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.18), jacketDarkM);
  hoodFold.position.set(0, 0.54, 0.16);
  torsoGroup.add(hoodFold);

  // Layered Backpack with pocket + shoulder straps
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.2), packM);
  pack.position.set(0, 0.28, 0.25);
  pack.castShadow = true;
  torsoGroup.add(pack);
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.08), strapM);
  packPocket.position.set(0, 0.17, 0.35);
  torsoGroup.add(packPocket);
  const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.09), capM);
  packStripe.position.set(0, 0.36, 0.32);
  torsoGroup.add(packStripe);
  for (const sx of [-0.16, 0.16]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.39), strapM);
    strap.position.set(sx, 0.3, 0.005);
    torsoGroup.add(strap);
  }

  // Head + neck + visor shades + backwards cap + over-ear headphones
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 10), skinM);
  neck.position.y = 0.02;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinM);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  // Stylish dark sport visor sunglasses facing -Z (forward)
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.09, 0.06),
    mat(0x101626, { roughness: 0.1, metalness: 0.85, emissive: style.cap, emissiveIntensity: 0.22 }),
  );
  visor.position.set(0, 0.24, -0.19);
  head.add(visor);
  // a nose and a little smile under the shades: the face was a bare block, seen whenever the runner turns
  // toward the camera (menus, lane changes, the game-over shot)
  const faceNose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.04), skinM);
  faceNose.position.set(0, 0.165, -0.2);
  head.add(faceNose);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.013, 4, 10, Math.PI), strapM);
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.125, -0.19);
  head.add(smile);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.4), hairM);
  hair.position.set(0, 0.37, 0.02);
  head.add(hair);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.14, 0.42), capM);
  cap.position.set(0, 0.42, 0.02);
  cap.castShadow = true;
  head.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.22), capM);
  brim.position.set(0, 0.36, 0.25); // backwards street cap brim
  head.add(brim);

  // Over-ear headphones
  const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 16, Math.PI), strapM);
  hpBand.position.set(0, 0.3, 0);
  head.add(hpBand);
  for (const hx of [-0.21, 0.21]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12), strapM);
    cup.rotation.z = Math.PI * 0.5;
    cup.position.set(hx, 0.22, 0.01);
    head.add(cup);
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.065, 12),
      mat(style.shoes, { emissive: style.shoes, emissiveIntensity: 0.55 }),
    );
    ring.rotation.z = Math.PI * 0.5;
    ring.position.set(hx, 0.22, 0.01);
    head.add(ring);
  }
  body.add(head);

  // Articulated Arms (shoulder -> upper arm -> elbow -> forearm -> hand)
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.36, 1.44, 0);

    const sJoint = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), jacketM);
    shoulder.add(sJoint);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.26, 10), jacketM);
    upper.position.y = -0.13;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    const eJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), jacketDarkM);
    elbow.add(eJoint);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.23, 10), jacketDarkM);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.04, 10), hoodieTrimM);
    cuff.position.y = -0.22;
    elbow.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinM);
    hand.position.y = -0.27;
    elbow.add(hand);

    shoulder.add(elbow);
    return { shoulder, elbow };
  }

  const armLRig = makeArm(-1);
  const armRRig = makeArm(1);
  body.add(armLRig.shoulder, armRRig.shoulder);

  // Articulated Legs (hip -> thigh -> knee -> shin -> detailed sneaker)
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.36, 10), pantsM);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    const kJoint = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), pantsM);
    knee.add(kJoint);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.34, 10), pantsM);
    shin.position.y = -0.17;
    shin.castShadow = true;
    knee.add(shin);

    // Detailed sneaker (upper + white midsole + toe cap + glowing heel accent)
    const foot = new THREE.Group();
    foot.position.set(0, -0.36, -0.04);
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.34), shoeM);
    shoeUpper.position.y = -0.02;
    shoeUpper.castShadow = true;
    foot.add(shoeUpper);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.055, 0.36), soleM);
    sole.position.y = -0.095;
    foot.add(sole);
    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.1), soleM);
    toe.position.set(0, -0.04, -0.15);
    foot.add(toe);
    const heelGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.04, 0.05),
      mat(style.shoes, { emissive: style.shoes, emissiveIntensity: 0.9 }),
    );
    heelGlow.position.set(0, -0.03, 0.16);
    foot.add(heelGlow);

    knee.add(foot);
    hip.add(knee);
    return { hip, knee };
  }

  const legLRig = makeLeg(-1);
  const legRRig = makeLeg(1);
  body.add(legLRig.hip, legRRig.hip);

  // Detailed Dual-Tank Metallic Jetpack
  const jetpack = new THREE.Group();
  jetpack.position.set(0, 1.24, 0.32);
  jetpack.visible = false;
  const tankM = mat(0xd8e2f4, { metalness: 0.82, roughness: 0.22 });
  const nozzleM = mat(0x2d3548, { metalness: 0.75, roughness: 0.35 });
  const outerFlameM = new THREE.MeshBasicMaterial({
    color: 0xff7b1c,
    transparent: true,
    opacity: 0.88,
  });
  const innerFlameM = new THREE.MeshBasicMaterial({ color: 0xfff6b3 });
  const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.14), nozzleM);
  jetpack.add(manifold);

  const flames = [];
  for (const dx of [-0.14, 0.14]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.56, 12), tankM);
    tank.position.x = dx;
    jetpack.add(tank);
    const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), nozzleM);
    capDome.position.set(dx, 0.28, 0);
    jetpack.add(capDome);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.102, 0.06, 12),
      mat(0xff6b2b, { metalness: 0.4 }),
    );
    band.position.set(dx, 0.08, 0);
    jetpack.add(band);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 0.12, 10), nozzleM);
    nozzle.position.set(dx, -0.32, 0);
    jetpack.add(nozzle);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(dx, -0.38, 0);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 10), outerFlameM);
    outer.position.y = -0.3;
    outer.rotation.x = Math.PI;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 8), innerFlameM);
    inner.position.y = -0.18;
    inner.rotation.x = Math.PI;
    flameGroup.add(outer, inner);
    jetpack.add(flameGroup);
    flames.push(flameGroup);
  }
  body.add(jetpack);

  // Realistic Metallic Hoverboard with glowing repulsor thrusters
  const board = new THREE.Group();
  board.visible = false;
  const deckMat = mat(boardStyle.color, {
    emissive: boardStyle.color,
    emissiveIntensity: 0.25,
    metalness: 0.68,
    roughness: 0.24,
  });
  const trimMat = mat(boardStyle.trim, {
    emissive: boardStyle.trim,
    emissiveIntensity: 0.95,
    metalness: 0.5,
    roughness: 0.2,
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.5), deckMat);
  deck.position.y = 0.12;
  deck.castShadow = true;
  board.add(deck);

  // Angled nose & tail tips
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.24), deckMat);
  nose.position.set(0, 0.155, -0.82);
  nose.rotation.x = 0.28;
  board.add(nose);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.24), deckMat);
  tail.position.set(0, 0.155, 0.82);
  tail.rotation.x = -0.28;
  board.add(tail);

  // Grip pad + glowing trim rails
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 1.24), mat(0x161926, { roughness: 0.9 }));
  grip.position.y = 0.165;
  board.add(grip);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 1.44), trimMat);
  trim.position.y = 0.11;
  board.add(trim);

  // Twin under-deck repulsor pods + glowing thrust cones
  const repulsorConeM = new THREE.MeshBasicMaterial({
    color: boardStyle.trim,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const repulsors = [];
  for (const rz of [-0.46, 0.46]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.05, 14), shared.steelDarkM);
    pod.position.set(0, 0.06, rz);
    board.add(pod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), trimMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(0, 0.04, rz);
    board.add(ring);
    const glow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.24, 12), repulsorConeM);
    glow.position.set(0, -0.05, rz);
    board.add(glow);
    repulsors.push(glow);
  }
  root.add(board);

  // Crisp Overdrive energy aura (smooth translucent shell + twin plasma rings)
  const aura = new THREE.Group();
  aura.position.y = 1.05;
  aura.visible = false;
  const auraShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.12, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffd23f,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const auraRingA = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.032, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const auraRingB = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.026, 8, 24),
    new THREE.MeshBasicMaterial({
      color: 0xff8c2b,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraRingB.rotation.x = Math.PI * 0.42;
  aura.add(auraShell, auraRingA, auraRingB);
  root.add(aura);

  return {
    root,
    body,
    head,
    torsoGroup,
    armL: armLRig.shoulder,
    armR: armRRig.shoulder,
    elbowL: armLRig.elbow,
    elbowR: armRRig.elbow,
    legL: legLRig.hip,
    legR: legRRig.hip,
    kneeL: legLRig.knee,
    kneeR: legRRig.knee,
    jetpack,
    flames,
    board,
    deck,
    trim,
    repulsors,
    repulsorConeM,
    aura,
    auraRingA,
    auraRingB,
    setBoardColors(b) {
      deckMat.color.setHex(b.color);
      deckMat.emissive.setHex(b.color);
      trimMat.color.setHex(b.trim);
      trimMat.emissive.setHex(b.trim);
      repulsorConeM.color.setHex(b.trim);
    },
  };
}

export function animateRunner(rig, t, state) {
  const { rolling, onGround, jetpack, board, overdrive, laneTilt, shopPreview, shopPreviewBoard } = state;
  rig.jetpack.visible = jetpack > 0;
  rig.board.visible = (board > 0 || shopPreviewBoard) && jetpack <= 0;
  rig.aura.visible = overdrive > 0;

  if (overdrive > 0) {
    rig.auraRingA.rotation.y = t * 5.2;
    rig.auraRingA.rotation.x = Math.sin(t * 3) * 0.6;
    rig.auraRingB.rotation.z = -t * 4.5;
    rig.auraRingB.rotation.y = t * 3.1;
    const pulse = 1 + Math.sin(t * 16) * 0.06;
    rig.aura.scale.setScalar(pulse);
  }

  // Shop 3D preview mode: relaxed hero idle or surfing pose
  if (shopPreview) {
    rig.body.scale.set(1, 1, 1);
    rig.board.rotation.set(0, 0, Math.sin(t * 2.2) * 0.04);
    rig.board.position.y = Math.sin(t * 3) * 0.03;
    for (const r of rig.repulsors) r.scale.y = 0.85 + Math.sin(t * 14) * 0.2;
    if (shopPreviewBoard) {
      rig.body.position.y = 0.2 + Math.sin(t * 3) * 0.03;
      rig.body.rotation.set(0.04, 0.42, 0);
      rig.legL.rotation.set(-0.22, 0, 0.08);
      rig.kneeL.rotation.x = 0.42;
      rig.legR.rotation.set(0.18, 0, -0.08);
      rig.kneeR.rotation.x = 0.38;
      rig.armL.rotation.set(0.12, 0, -0.32);
      rig.elbowL.rotation.x = -0.35;
      rig.armR.rotation.set(-0.1, 0, 0.32);
      rig.elbowR.rotation.x = -0.35;
    } else {
      const breathe = Math.sin(t * 2.8);
      rig.body.position.y = breathe * 0.02;
      rig.body.rotation.set(0.02, 0, 0);
      rig.head.rotation.y = Math.sin(t * 1.4) * 0.14;
      rig.legL.rotation.set(-0.08, 0, 0.05);
      rig.kneeL.rotation.x = 0.14;
      rig.legR.rotation.set(0.08, 0, -0.05);
      rig.kneeR.rotation.x = 0.1;
      rig.armL.rotation.set(0.08, 0, -0.1);
      rig.elbowL.rotation.x = -0.45 + breathe * 0.06;
      rig.armR.rotation.set(-0.06, 0, 0.1);
      rig.elbowR.rotation.x = -0.45 - breathe * 0.06;
    }
    return;
  }

  rig.head.rotation.y = 0;

  if (jetpack > 0) {
    for (const fl of rig.flames) {
      fl.scale.set(1, 0.78 + Math.sin(t * 48) * 0.32, 1);
    }
    rig.body.position.y = Math.sin(t * 7) * 0.08;
    rig.body.scale.set(1, 1, 1);
    rig.body.rotation.set(0.34, 0, -laneTilt * 0.75);
    rig.legL.rotation.set(0.32, 0, 0);
    rig.kneeL.rotation.x = 0.38;
    rig.legR.rotation.set(0.18, 0, 0);
    rig.kneeR.rotation.x = 0.22;
    rig.armL.rotation.set(-0.32, 0, -0.18);
    rig.elbowL.rotation.x = -0.25;
    rig.armR.rotation.set(-0.32, 0, 0.18);
    rig.elbowR.rotation.x = -0.25;
    return;
  }

  if (rolling) {
    rig.body.scale.set(1.04, 0.54, 1.04);
    rig.body.position.y = 0.22;
    rig.body.rotation.set(-0.48, 0, -laneTilt);
    rig.legL.rotation.set(-0.95, 0, 0);
    rig.kneeL.rotation.x = 1.45;
    rig.legR.rotation.set(-0.7, 0, 0);
    rig.kneeR.rotation.x = 1.2;
    rig.armL.rotation.set(0.65, 0, -0.12);
    rig.elbowL.rotation.x = -0.8;
    rig.armR.rotation.set(0.65, 0, 0.12);
    rig.elbowR.rotation.x = -0.8;
    return;
  }

  rig.body.scale.set(1, 1, 1);

  if (board > 0) {
    // Surfing stance on hoverboard
    const hover = Math.sin(t * 10) * 0.04;
    rig.body.position.y = 0.2 + hover;
    rig.body.rotation.set(0.08, 0.4, -laneTilt * 1.1);
    rig.board.position.y = hover;
    rig.board.rotation.z = -laneTilt * 1.3;
    for (const r of rig.repulsors) r.scale.y = 0.85 + Math.sin(t * 28) * 0.25;
    rig.legL.rotation.set(-0.26, 0, 0.08);
    rig.kneeL.rotation.x = 0.45;
    rig.legR.rotation.set(0.22, 0, -0.08);
    rig.kneeR.rotation.x = 0.4;
    rig.armL.rotation.set(0.15, 0, -0.4);
    rig.elbowL.rotation.x = -0.35;
    rig.armR.rotation.set(-0.15, 0, 0.4);
    rig.elbowR.rotation.x = -0.35;
    return;
  }

  if (!onGround) {
    rig.body.position.y = 0;
    rig.body.rotation.set(0.14, 0, -laneTilt);
    rig.legL.rotation.set(-0.78, 0, 0);
    rig.kneeL.rotation.x = 1.15;
    rig.legR.rotation.set(0.45, 0, 0);
    rig.kneeR.rotation.x = 0.35;
    rig.armL.rotation.set(-0.85, 0, -0.2);
    rig.elbowL.rotation.x = -0.65;
    rig.armR.rotation.set(0.55, 0, 0.2);
    rig.elbowR.rotation.x = -0.65;
    return;
  }

  // Crisp articulated running stride
  const phase = t * 16;
  const stride = Math.sin(phase);
  rig.body.position.y = Math.abs(Math.cos(phase)) * 0.08;
  rig.body.rotation.set(0.17, 0, -laneTilt);

  rig.legL.rotation.set(stride * 0.82, 0, 0);
  rig.kneeL.rotation.x = Math.max(0.08, -stride * 1.05 + 0.35);
  rig.legR.rotation.set(-stride * 0.82, 0, 0);
  rig.kneeR.rotation.x = Math.max(0.08, stride * 1.05 + 0.35);

  rig.armL.rotation.set(-stride * 0.78, 0, -0.08);
  rig.elbowL.rotation.x = -1.05 - stride * 0.25;
  rig.armR.rotation.set(stride * 0.78, 0, 0.08);
  rig.elbowR.rotation.x = -1.05 + stride * 0.25;
}

export function createChaser() {
  // a police quadcopter, as real ones fly (it was a box with two ducted fans): a rounded two-tone shell, four
  // arms in an X with a motor, a two-blade propeller and a guard ring at each end, landing skids, red and
  // blue strobes under the arms and a gimbal camera hanging under the nose. It leans its nose down into the
  // chase the way a quadcopter flies forward. Built about the body's centre, nose toward -z
  const g = new THREE.Group();
  const hullM = mat(0x1f263d, { metalness: 0.45, roughness: 0.35 });
  const shellM = mat(0xe9edf2, { metalness: 0.2, roughness: 0.3 });
  const trimM = mat(0x2b3242, { metalness: 0.8, roughness: 0.25 });
  const f = new THREE.Group();
  f.position.y = 1.5;
  f.rotation.x = -0.1;
  g.add(f);
  const add = (geo, m, x, y, z) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    f.add(o);
    return o;
  };
  add(new THREE.SphereGeometry(0.42, 18, 10).scale(1, 0.4, 1.25), hullM, 0, 0, 0).castShadow = true;
  add(
    new THREE.SphereGeometry(0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 0.42, 1.1),
    shellM,
    0,
    0.04,
    0.03,
  );
  // the arms, motors, propellers and guards
  const armG = new THREE.CylinderGeometry(0.032, 0.04, 0.78, 8).rotateZ(Math.PI / 2).translate(0.39, 0, 0);
  const motorG = new THREE.CylinderGeometry(0.07, 0.085, 0.11, 12);
  const guardG = new THREE.TorusGeometry(0.34, 0.014, 6, 24).rotateX(Math.PI / 2);
  const bladeG = new THREE.BoxGeometry(0.62, 0.012, 0.055).rotateX(0.18);
  const hubG = new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8);
  const blurM = new THREE.MeshBasicMaterial({
    color: 0xaad8ff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const blurG = new THREE.CylinderGeometry(0.31, 0.31, 0.006, 18);
  const rotors = [];
  const ledG = new THREE.BoxGeometry(0.06, 0.03, 0.06);
  const redGeos = [],
    blueGeos = [];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const a = Math.atan2(-sz, sx),
      mx = sx * 0.55,
      mz = sz * 0.55;
    add(armG, trimM, 0, 0.02, 0).rotation.y = a;
    add(motorG, trimM, mx, 0.07, mz);
    add(guardG, hullM, mx, 0.12, mz);
    const spin = new THREE.Group();
    spin.position.set(mx, 0.15, mz);
    spin.add(
      new THREE.Mesh(bladeG, shared.steelBrightM),
      new THREE.Mesh(hubG, trimM),
      new THREE.Mesh(blurG, blurM),
    );
    f.add(spin);
    rotors.push({ spin, dir: sx * sz });
    // strobes under the front arms: red on the left, blue on the right
    (sx < 0 ? redGeos : blueGeos).push(ledG.clone().translate(mx * 0.7, -0.03, mz * 0.7));
  }
  const red = add(
    mergeParts(redGeos),
    mat(0xff2952, { emissive: 0xff2952, emissiveIntensity: 1.6 }),
    0,
    0,
    0,
  );
  const blue = add(
    mergeParts(blueGeos),
    mat(0x00d9ff, { emissive: 0x00d9ff, emissiveIntensity: 1.6 }),
    0,
    0,
    0,
  );
  // landing skids: two rails on angled struts
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.7, 6).rotateX(Math.PI / 2), trimM, sx * 0.3, -0.36, 0);
    for (const sz of [-0.2, 0.2])
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 6), trimM, sx * 0.25, -0.22, sz).rotation.z =
        sx * 0.35;
  }
  // gimbal: a yoke under the nose holding the camera ball (the eye below is its lens)
  add(new THREE.BoxGeometry(0.05, 0.1, 0.05), trimM, 0, -0.17, -0.38);
  add(new THREE.SphereGeometry(0.1, 12, 10), hullM, 0, -0.24, -0.4);
  // Sensor camera eye + sweeping spotlight cone
  const eye = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12).rotateX(Math.PI / 2),
    mat(0xfff0a0, { emissive: 0xffd23f, emissiveIntensity: 1.4 }),
  );
  eye.position.set(0, -0.24, -0.5);
  f.add(eye);

  const spotlight = new THREE.Group();
  spotlight.position.set(0, 1.28, -0.48); // from the gimbal camera
  const spotCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.5, 5.8, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  spotCone.position.set(0, -0.7, -2.7);
  spotCone.rotation.x = Math.PI * 0.42;
  spotlight.add(spotCone);
  g.add(spotlight);

  return { group: g, red, blue, rotors, spotlight };
}

const texMatCache = new WeakMap();
function getTexMats(tex) {
  let cached = texMatCache.get(tex);
  if (cached) return cached;
  cached = {
    trainSides: tex.trainSides.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          bumpMap: tex.trainSideBump,
          bumpScale: 0.04,
          roughnessMap: tex.trainSideRough,
          roughness: 0.9,
          metalness: 0.42,
        }),
    ),
    trainFronts: tex.trainFronts.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          roughness: 0.42,
          metalness: 0.35,
        }),
    ),
    trainRoof: new THREE.MeshStandardMaterial({
      map: tex.trainRoof,
      bumpMap: tex.trainRoofBump,
      bumpScale: 0.03,
      roughness: 0.58,
      metalness: 0.45,
    }),
    rampGrate: new THREE.MeshStandardMaterial({
      map: tex.rampGrate,
      bumpMap: tex.rampGrateBump,
      bumpScale: 0.04,
      roughness: 0.48,
      metalness: 0.6,
    }),
    stripeRed: new THREE.MeshStandardMaterial({
      map: tex.hazardRed,
      bumpMap: tex.hazardBump,
      bumpScale: 0.03,
      roughness: 0.45,
      metalness: 0.25,
    }),
    stripeYel: new THREE.MeshStandardMaterial({
      map: tex.hazardYellow,
      bumpMap: tex.hazardBump,
      bumpScale: 0.03,
      roughness: 0.45,
      metalness: 0.25,
    }),
  };
  texMatCache.set(tex, cached);
  return cached;
}

export const SHARED_GEO = new Set(Object.values(shared).filter((v) => v && v.isBufferGeometry));
/** Free the shapes built for one train, barrier, pickup or portal once it is gone (shared shapes stay).
    Materials are kept: they hold no GPU memory of their own, and freeing them could make the next
    entity compile its shader again mid-run. */
export function freeEntity(root) {
  root.traverse((o) => {
    if (o.geometry && !SHARED_GEO.has(o.geometry)) o.geometry.dispose();
  });
}

const ROOF_R = 0.28; // radius of the cove where a car's roof turns down into its sides
let KIT = null;
/* Merge geometries (position, normal, uv; indexed or not) into one indexed geometry. */
function mergeParts(list) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  let base = 0;
  for (const q of list) {
    const P = q.attributes.position,
      N = q.attributes.normal,
      U = q.attributes.uv;
    for (let k = 0; k < P.count; k++) {
      pos.push(P.getX(k), P.getY(k), P.getZ(k));
      nor.push(N.getX(k), N.getY(k), N.getZ(k));
      uv.push(U.getX(k), U.getY(k));
    }
    const I = q.index; // non-indexed parts (an extrude) count their corners in order
    for (let k = 0, n = I ? I.count : P.count; k < n; k++) idx.push((I ? I.getX(k) : k) + base);
    base += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
/* The parts every train car shares, built once around the car's middle (+z is the cab end) and kept for good. */
function trainKit() {
  if (KIT) return KIT;
  const L = TRAIN_LEN,
    F = L / 2,
    H = TRAIN_H;
  const at = (geo, x, y, z, rz = 0) => geo.clone().rotateZ(rz).translate(x, y, z);
  const dark = [],
    bright = [];
  for (const bz of [-6.2, 6.2]) {
    dark.push(at(shared.bogieFrameGeo, 0, 0.32, bz));
    for (const wz of [-0.72, 0.72]) {
      dark.push(at(shared.axleGeo, 0, 0.24, bz + wz));
      for (const wx of [-0.7, 0.7]) {
        bright.push(at(shared.wheelGeo, wx, 0.24, bz + wz));
        bright.push(at(shared.flangeGeo, wx * 0.92, 0.24, bz + wz));
      }
    }
  }
  for (const cz of [F + 0.16, -F - 0.16]) dark.push(at(shared.couplerGeo, 0, 0.42, cz));
  // brow visor over the windscreen, kept inside the rounded roof corners
  dark.push(new THREE.BoxGeometry(2.2, 0.14, 0.18).translate(0, H - 0.08, F + 0.04));
  // rooftop conduit spine and the HVAC pods' fan grilles (low, so the runner's boots stay visible)
  dark.push(new THREE.BoxGeometry(0.24, 0.08, L - 1.6).translate(0, H + 0.04, 0));
  const pods = [];
  for (const dz of [-4.8, 4.8]) {
    pods.push(new THREE.BoxGeometry(1.36, 0.2, 2.5).translate(0, H + 0.1, dz));
    for (const fz of [-0.65, 0.65])
      dark.push(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 12).translate(0, H + 0.2, dz + fz));
  }
  // the roof shell: a flat crown and a rounded cove along each side
  const r = ROOF_R;
  const roof = [new THREE.BoxGeometry(2.48 - 2 * r, r, L).translate(0, H - r / 2, 0)];
  for (const sx of [-1, 1])
    roof.push(
      new THREE.CylinderGeometry(r, r, L, 12).rotateX(Math.PI / 2).translate(sx * (1.24 - r), H - r, 0),
    );
  const wipers = [-0.36, 0.42].map((wx) =>
    new THREE.BoxGeometry(0.035, 0.56, 0.04).rotateZ(-0.35).translate(wx, 2.28, F + 0.03),
  );
  const bulbs = [-0.76, 0.76].map((hx) => at(shared.headlightBulbGeo, hx, 1.16, F + 0.02));
  const beams = [-0.76, 0.76].map((hx) => at(shared.headlightBeamGeo, hx, 1.12, F + 4.8));
  const markers = [-0.76, 0.76].map((hx) =>
    new THREE.BoxGeometry(0.1, 0.14, 0.05).translate(hx * 1.38, 2.52, F + 0.02),
  );
  KIT = {
    dark: mergeParts(dark),
    bright: mergeParts(bright),
    pods: mergeParts(pods),
    roof: mergeParts(roof),
    wipers: mergeParts(wipers),
    bulbs: mergeParts(bulbs),
    beams: mergeParts(beams),
    markers: mergeParts(markers),
  };
  for (const v of Object.values(KIT)) SHARED_GEO.add(v);
  return KIT;
}

export function createTrain(kind, colorIdx, tex, isOncoming = false) {
  const g = new THREE.Group();
  const bodyLen = TRAIN_LEN;
  const tm = getTexMats(tex);
  const idx = colorIdx % tm.trainSides.length;
  const zOffset = kind === 'ramp' ? -RAMP_LEN - bodyLen * 0.5 : -bodyLen * 0.5;
  const frontZ = kind === 'ramp' ? -RAMP_LEN : 0;

  const sideM = tm.trainSides[idx];
  const frontM = tm.trainFronts[idx];
  const roofM = tm.trainRoof;

  // Main car body sits on bogies (y = 0.46 to TRAIN_H = 3.20). Like a real metro car the roof curves down
  // into the sides (the shell's rounded cove is in the kit), so the box stops short of the roof line.
  const K = trainKit();
  const carH = TRAIN_H - 0.46 - ROOF_R;
  const car = new THREE.Mesh(new THREE.BoxGeometry(2.48, carH, bodyLen), [
    sideM,
    sideM,
    roofM,
    shared.steelDarkM,
    frontM,
    frontM,
  ]);
  car.position.set(0, 0.46 + carH * 0.5, zOffset);
  car.castShadow = true;
  car.receiveShadow = true;
  g.add(car);

  // Everything else on a car is the same on every train, so it comes from the kit: one shared, merged mesh
  // per material (bogies, wheels, axles, couplers, brow, roof spine and fans, pods, wipers, lamps). Each part
  // used to be its own mesh, ~45 draw calls a train.
  const kit = (geo, m, shadow = false) => {
    const o = new THREE.Mesh(geo, m);
    o.position.z = zOffset;
    o.castShadow = shadow;
    g.add(o);
    return o;
  };
  kit(K.roof, roofM, true).receiveShadow = true;
  kit(K.dark, shared.steelDarkM);
  kit(K.bright, shared.steelBrightM);
  kit(K.pods, shared.podM, true);
  kit(K.wipers, shared.rubberM);
  kit(K.bulbs, shared.bulbM);
  // twin headlight beams on oncoming express trains; red tail markers on parked ones
  if (isOncoming) kit(K.beams, shared.beamM);
  else kit(K.markers, shared.markerRedM);

  const destLed = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.12, 0.05),
    shared.destLedMats[idx % shared.destLedMats.length],
  );
  destLed.position.set(0, TRAIN_H - 0.24, frontZ + 0.02);
  g.add(destLed);

  // Realistic steel-grate + side-railed boarding ramp
  if (kind === 'ramp') {
    const rampLen = Math.hypot(RAMP_LEN, TRAIN_H);
    const angle = Math.atan2(TRAIN_H, RAMP_LEN);
    const rampMat = tm.rampGrate;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, rampLen), rampMat);
    deck.position.set(0, TRAIN_H * 0.5 - 0.11, -RAMP_LEN * 0.5);
    deck.rotation.x = angle;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    // Support truss struts under ramp
    for (const f of [0.35, 0.7]) {
      const h = TRAIN_H * f;
      for (const sx of [-0.95, 0.95]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.16), shared.steelDarkM);
        strut.position.set(sx, h * 0.5 - 0.05, -RAMP_LEN * f);
        strut.castShadow = true;
        g.add(strut);
      }
    }

    // Side safety guardrails & stanchion posts
    for (const sx of [-1.14, 1.14]) {
      const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, rampLen, 8), shared.steelBrightM);
      railBar.rotation.x = Math.PI * 0.5 - angle;
      railBar.position.set(sx, TRAIN_H * 0.5 + 0.52, -RAMP_LEN * 0.5);
      g.add(railBar);

      for (const f of [0.12, 0.5, 0.88]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), shared.steelBrightM);
        post.position.set(sx, TRAIN_H * f + 0.25, -RAMP_LEN * f);
        g.add(post);
      }

      // Entry warning beacon at ramp base
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), shared.beaconAmberM);
      beacon.position.set(sx, 0.65, -0.4);
      g.add(beacon);
    }
  }

  return g;
}

// Barrier shapes are built once and shared by every barrier (merged per material), instead of about nine
// new geometries per barrier spawned and freed again mid-run.
let BKIT = null;
function barrierKit() {
  if (BKIT) return BKIT;
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  // a warning lamp as on a real barricade: a dark housing with the amber lens dome on top
  const housing = (x, y) => new THREE.CylinderGeometry(0.07, 0.085, 0.1, 10).translate(x, y + 0.05, 0);
  const lens = (x, y) => new THREE.SphereGeometry(0.095, 10, 8).scale(1, 0.85, 1).translate(x, y + 0.15, 0);
  // low barrier: an A-frame barricade (as on a real street): each end stands on two splayed legs tied by a
  // spreader bar, the striped board on top
  const lowFrame = [box(2.2, 0.1, 0.14, 0, 0.42, 0)];
  const lowLens = [];
  const topY = LOW_BARRIER_H - 0.2,
    th = 0.3,
    legL = topY / Math.cos(th);
  for (const dx of [-1.06, 1.06]) {
    for (const sz of [-1, 1])
      lowFrame.push(
        new THREE.BoxGeometry(0.12, legL, 0.1)
          .rotateX(-sz * th)
          .translate(dx, topY / 2, (sz * Math.sin(th) * legL) / 2),
      );
    const spread = 2 * (topY - 0.3) * Math.tan(th);
    lowFrame.push(box(0.07, 0.07, spread, dx, 0.3, 0), housing(dx, LOW_BARRIER_H));
    lowLens.push(lens(dx, LOW_BARRIER_H));
  }
  // high barrier: a gantry on two posts with base plates, a lamp on each post
  const h = HIGH_BARRIER_TOP - HIGH_BARRIER_BOT;
  const highFrame = [],
    highLens = [];
  for (const dx of [-1.26, 1.26]) {
    highFrame.push(
      box(0.2, HIGH_BARRIER_TOP, 0.28, dx, HIGH_BARRIER_TOP * 0.5, 0),
      box(0.38, 0.14, 0.64, dx, 0.07, 0),
      housing(dx, HIGH_BARRIER_TOP),
    );
    highLens.push(lens(dx, HIGH_BARRIER_TOP));
  }
  BKIT = {
    lowBoard: box(2.68, 0.66, 0.34, 0, LOW_BARRIER_H - 0.33, 0),
    lowFrame: mergeParts(lowFrame),
    lowLens: mergeParts(lowLens),
    highSign: box(2.74, h, 0.38, 0, HIGH_BARRIER_BOT + h * 0.5, 0),
    highLed: box(2.56, 0.08, 0.42, 0, HIGH_BARRIER_BOT + 0.04, 0), // bottom clearance strip, readable at speed
    highFrame: mergeParts(highFrame),
    highLens: mergeParts(highLens),
  };
  for (const v of Object.values(BKIT)) SHARED_GEO.add(v);
  return BKIT;
}

export function createBarrier(kind, tex) {
  const g = new THREE.Group();
  const tm = getTexMats(tex);
  const K = barrierKit();
  const add = (geo, m, shadow) => {
    const mesh = new THREE.Mesh(geo, m);
    if (shadow) mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  if (kind === 'low') {
    add(K.lowBoard, tm.stripeRed, true);
    add(K.lowFrame, shared.barrierLegM, true);
    add(K.lowLens, shared.beaconAmberM);
  } else {
    add(K.highSign, tm.stripeYel, true);
    add(K.highLed, shared.clearLedM);
    add(K.highFrame, shared.barrierLegM, true);
    add(K.highLens, shared.beaconAmberM);
  }
  return g;
}

// A gold coin as real ones are struck (it was a disc, a torus and a bar: three meshes, so three draw calls a
// coin and a hundred or more with a run of coins in view): a raised rim round a recessed field, a five-point
// star standing up from each face, and a reeded edge (every other corner of the edge drawn in). One shape,
// built once, faces along x so the coin spins about y as before.
let COIN_GEO = null;
function coinGeo() {
  if (COIN_GEO) return COIN_GEO;
  const N = 28;
  const prof = [
    [0, -0.035],
    [0.335, -0.035],
    [0.345, -0.05],
    [0.41, -0.05],
    [0.42, -0.04],
    [0.42, 0.04],
    [0.41, 0.05],
    [0.345, 0.05],
    [0.335, 0.035],
    [0, 0.035],
  ];
  const body = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    N,
  );
  const P = body.attributes.position;
  for (let i = 0; i <= N; i++)
    if (i % 2)
      for (const j of [4, 5]) {
        const k = i * prof.length + j;
        P.setX(k, P.getX(k) * 0.965);
        P.setZ(k, P.getZ(k) * 0.965);
      }
  // hard edges, so the step up to the rim and each reed of the edge catch the light (smooth normals blurred
  // them into a plain disc)
  const bodyF = body.toNonIndexed();
  bodyF.computeVertexNormals();
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2,
      r = i % 2 ? 0.085 : 0.2;
    if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  // chamfered, as a struck star is: its sloped edges catch the light where the flat top shades like the field
  const starG = () =>
    new THREE.ExtrudeGeometry(star, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.022,
      bevelSegments: 1,
    });
  COIN_GEO = mergeParts([
    bodyF,
    starG()
      .rotateX(-Math.PI / 2)
      .translate(0, 0.045, 0), // stands proud of the rim
    starG()
      .rotateX(Math.PI / 2)
      .translate(0, -0.045, 0),
  ]).rotateZ(Math.PI / 2);
  SHARED_GEO.add(COIN_GEO);
  return COIN_GEO;
}
export function createCoin() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(coinGeo(), shared.coinMat));
  return g;
}

const PICKUP_COLORS = {
  magnet: 0xff4f8b,
  jetpack: 0xff8c2b,
  sneakers: 0x4dffb8,
  x2: 0x00e5ff,
  board: 0xb967ff,
};

// Each kind of power-up is built once and cloned: clones share its shapes and materials (every spawn built
// four to nine new shapes and as many materials, freed again when it went by)
const PU_PROTO = new Map();
export function createPowerup(kind) {
  let p = PU_PROTO.get(kind);
  if (!p) {
    p = buildPowerup(kind);
    p.traverse((o) => o.geometry && SHARED_GEO.add(o.geometry));
    PU_PROTO.set(kind, p);
  }
  return p.clone();
}
function buildPowerup(kind) {
  const g = new THREE.Group();
  const c = PICKUP_COLORS[kind] || 0xffffff;

  // Outer rotating holo ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.055, 8, 24),
    mat(0xffffff, { emissive: c, emissiveIntensity: 1.05 }),
  );
  ring.rotation.x = Math.PI * 0.32;
  g.add(ring);

  if (kind === 'magnet') {
    const magM = mat(0xff2e58, {
      emissive: 0xff2e58,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.5,
    });
    const tipM = mat(0xe6edf8, { roughness: 0.2, metalness: 0.85 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.095, 10, 18, Math.PI), magM);
    arch.position.y = 0.06;
    g.add(arch);
    for (const sx of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.26, 10), magM);
      leg.position.set(sx, -0.07, 0);
      g.add(leg);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.12, 10), tipM);
      tip.position.set(sx, -0.25, 0);
      g.add(tip);
    }
  } else if (kind === 'jetpack') {
    const metalM = mat(0xd8e4fa, { roughness: 0.22, metalness: 0.82 });
    const flameM = mat(0xff8c2b, { emissive: 0xff7b1c, emissiveIntensity: 1.1 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.22), mat(0x28324a, { metalness: 0.6 }));
    g.add(pack);
    for (const sx of [-0.15, 0.15]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.52, 10), metalM);
      tank.position.x = sx;
      g.add(tank);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 8), flameM);
      fl.position.set(sx, -0.38, 0);
      fl.rotation.x = Math.PI;
      g.add(fl);
    }
  } else if (kind === 'sneakers') {
    // a real running shoe (it was three boxes and two box wings): drawn from its side, a sole that curls up
    // at the toe, an upper that rises from the toe box over the laces to a padded collar and rounds off at
    // the heel, three laces across the top, and a feathered wing at each side of the heel
    const shoeM = mat(0x22e8a0, { emissive: 0x16b87c, emissiveIntensity: 0.45, roughness: 0.28 });
    const wingM = mat(0xffffff, { emissive: 0x8effd8, emissiveIntensity: 0.65 });
    const side = (pts, depth, bev) => {
      const sh = new THREE.Shape();
      for (const [i, q] of pts.entries())
        if (q.length === 4) sh.quadraticCurveTo(q[0], q[1], q[2], q[3]);
        else if (i) sh.lineTo(q[0], q[1]);
        else sh.moveTo(q[0], q[1]);
      return new THREE.ExtrudeGeometry(sh, {
        depth,
        bevelEnabled: bev > 0,
        bevelThickness: bev,
        bevelSize: bev,
        bevelSegments: 2,
        curveSegments: 6,
      })
        .translate(0, 0, -depth / 2)
        .rotateY(-Math.PI / 2); // drawn toe to the right: the toe points along +z
    };
    const upper = side(
      [
        [-0.29, -0.11],
        [0.29, -0.11],
        [0.3, -0.01, 0.15, 0.03],
        [0.0, 0.11],
        [-0.11, 0.22],
        [-0.19, 0.2],
        [-0.3, 0.19, -0.3, 0.06],
      ],
      0.22,
      0.035,
    );
    const white = [
      side(
        [
          [-0.31, -0.2],
          [0.24, -0.2],
          [0.35, -0.19, 0.34, -0.1],
          [-0.32, -0.1],
        ],
        0.28,
        0.012,
      ),
    ];
    for (const [z, y] of [
      [0.1, 0.07],
      [0.03, 0.105],
      [-0.04, 0.15],
    ])
      white.push(new THREE.BoxGeometry(0.2, 0.022, 0.035).rotateX(-0.6).translate(0, y + 0.03, z));
    // a wing: a curved leading edge sweeping back and up, and three feather tips along its trailing edge
    const wing = side(
      [
        [0, 0],
        [-0.08, 0.22, -0.34, 0.3],
        [-0.27, 0.21],
        [-0.36, 0.19],
        [-0.27, 0.12],
        [-0.33, 0.07],
        [-0.2, 0.02],
      ],
      0.02,
      0,
    );
    for (const sx of [-1, 1])
      white.push(
        wing
          .clone()
          .rotateY(-sx * 0.45) // swept back and out from the heel
          .translate(sx * 0.17, 0.02, -0.1),
      );
    g.add(new THREE.Mesh(upper, shoeM), new THREE.Mesh(mergeParts(white), wingM));
  } else if (kind === 'x2') {
    const starM = mat(0x00e5ff, {
      emissive: 0x00e5ff,
      emissiveIntensity: 0.95,
      metalness: 0.5,
      roughness: 0.18,
    });
    const octaA = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), starM);
    const octaB = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), starM);
    octaB.rotation.z = Math.PI * 0.25;
    octaB.rotation.y = Math.PI * 0.25;
    g.add(octaA, octaB);
  } else if (kind === 'board') {
    const bMat = mat(0xb967ff, {
      emissive: 0x9945ff,
      emissiveIntensity: 0.6,
      metalness: 0.6,
      roughness: 0.22,
    });
    const edgeM = mat(0x00f0ff, { emissive: 0x00f0ff, emissiveIntensity: 1.0 });
    const mini = new THREE.Group();
    mini.rotation.set(0.38, 0.4, 0.25);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.9), bMat);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.86), edgeM);
    mini.add(deck, trim);
    g.add(mini);
  } else {
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      mat(c, { emissive: c, emissiveIntensity: 0.85, roughness: 0.2, metalness: 0.4 }),
    );
    g.add(core);
  }

  return g;
}

export function createPortal() {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.13, 12, 32),
    mat(0x00f0ff, { emissive: 0x00f0ff, emissiveIntensity: 1.4 }),
  );
  // 4 glowing tech stabilizer nodes around outer ring
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const node = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.28),
      mat(0xffffff, { emissive: 0x00f0ff, emissiveIntensity: 1.2 }),
    );
    node.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0);
    outer.add(node);
  }

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.09, 10, 28),
    mat(0xff2e93, { emissive: 0xff2e93, emissiveIntensity: 1.5 }),
  );
  const swirl = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.045, 8, 22),
    mat(0x88f7ff, { emissive: 0x88f7ff, emissiveIntensity: 1.2 }),
  );
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.06, 26),
    new THREE.MeshBasicMaterial({
      color: 0x6c2cff,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  g.add(outer, inner, swirl, disc);
  // a gate, not a floating ring the size of a power-up (players took it for a pickup and ran straight in):
  // steel pylons standing on the track with a beam across the top and glowing edge strips, a flip sign
  // (one arrow up, one down) in the middle, and chevrons on the track in front of it
  const P = portalKit();
  g.add(
    new THREE.Mesh(P.frame, P.steel),
    new THREE.Mesh(P.strips, P.neon),
    new THREE.Mesh(P.sign, P.signMat),
    new THREE.Mesh(P.pad, P.padMat),
  );
  g.position.y = 1.65;
  return g;
}
let PKIT = null;
function portalKit() {
  if (PKIT) return PKIT;
  const Y0 = -1.65; // the track, in the portal's own frame
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const frame = mergeParts([
    box(0.3, 3.75, 0.42, -1.78, Y0 + 1.875, 0),
    box(0.3, 3.75, 0.42, 1.78, Y0 + 1.875, 0),
    box(3.9, 0.34, 0.46, 0, Y0 + 3.75, 0),
    box(0.6, 0.12, 0.7, -1.78, Y0 + 0.06, 0), // base plates
    box(0.6, 0.12, 0.7, 1.78, Y0 + 0.06, 0),
  ]);
  const strips = mergeParts([
    box(0.06, 3.4, 0.44, -1.62, Y0 + 1.9, 0),
    box(0.06, 3.4, 0.44, 1.62, Y0 + 1.9, 0),
    box(3.3, 0.06, 0.48, 0, Y0 + 3.57, 0),
  ]);
  // the flip sign: a canvas with an up arrow over a down arrow, on a plane facing the runner
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  const arrow = (up, cx) => {
    x.beginPath();
    const tip = up ? 18 : 110,
      base = up ? 58 : 70,
      tail = up ? 104 : 24;
    x.moveTo(cx, tip);
    x.lineTo(cx + 22, base);
    x.lineTo(cx + 8, base);
    x.lineTo(cx + 8, tail);
    x.lineTo(cx - 8, tail);
    x.lineTo(cx - 8, base);
    x.lineTo(cx - 22, base);
    x.closePath();
    x.fill();
  };
  arrow(true, 42);
  arrow(false, 86);
  const signTex = new THREE.CanvasTexture(c);
  // chevrons pointing into the gate, painted on the track
  const c2 = document.createElement('canvas');
  c2.width = 64;
  c2.height = 128;
  const y2 = c2.getContext('2d');
  y2.strokeStyle = '#fff';
  y2.lineWidth = 9;
  y2.lineJoin = 'miter';
  for (let k = 0; k < 3; k++) {
    const yy = 22 + k * 40;
    y2.beginPath();
    y2.moveTo(8, yy + 18);
    y2.lineTo(32, yy);
    y2.lineTo(56, yy + 18);
    y2.stroke();
  }
  const padTex = new THREE.CanvasTexture(c2);
  const additive = (map, color, opacity) =>
    new THREE.MeshBasicMaterial({
      map,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  PKIT = {
    frame,
    strips,
    sign: new THREE.PlaneGeometry(1.1, 1.1).translate(0, 0, 0.02),
    pad: new THREE.PlaneGeometry(2.6, 6).rotateX(-Math.PI / 2).translate(0, Y0 + 0.03, 4),
    steel: mat(0x2b2f38, { metalness: 0.7, roughness: 0.35 }),
    neon: mat(0xff2e93, { emissive: 0xff2e93, emissiveIntensity: 1.8 }),
    signMat: additive(signTex, 0xffffff, 0.95),
    padMat: additive(padTex, 0xff2e93, 0.7),
  };
  for (const k of ['frame', 'strips', 'sign', 'pad']) SHARED_GEO.add(PKIT[k]);
  return PKIT;
}
