// Polished stylized 3D models for Dead Sprint:
// Tactical Survivors with armor/NVG/radio packs, distinct Zombie archetypes (Runner, Brute, Leaper)
// with textured feral faces & world-space HP bars, gloved depth-cleared FPS weapons (SMG, Shotgun,
// Marksman Rifle with ADS, Cryo, Zombie Claws), and an upgraded Rescue Helicopter with rotor blur disc.
import { ZOMBIE_TYPES, clamp, lerp } from './logic.js';
import { bake } from './bake.js';

function makeNameTag(text, color = '#4ade80') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 52;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(7, 12, 22, 0.78)';
  ctx.beginPath();
  ctx.roundRect(10, 6, 236, 40, 20);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = '800 21px "Exo 2", sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, 14), 128, 27);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
  sp.scale.set(1.75, 0.36, 1);
  return sp;
}

function makeZombieFaceTex(baseColor, eyeColor, veinColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);
  // Gritty skin shading & mutation cracks
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, 128, 22);
  ctx.fillRect(0, 96, 128, 32);
  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 28);
  ctx.lineTo(34, 46);
  ctx.lineTo(24, 68);
  ctx.moveTo(112, 30);
  ctx.lineTo(94, 52);
  ctx.lineTo(106, 74);
  ctx.stroke();
  // Dark sunken eye sockets + glowing pupils
  ctx.fillStyle = '#090d16';
  ctx.fillRect(22, 42, 30, 20);
  ctx.fillRect(76, 42, 30, 20);
  ctx.fillStyle = eyeColor;
  ctx.fillRect(28, 47, 18, 10);
  ctx.fillRect(82, 47, 18, 10);
  // Snarling open mouth + jagged teeth
  ctx.fillStyle = '#18080c';
  ctx.fillRect(30, 78, 68, 26);
  ctx.fillStyle = '#fef3c7';
  for (let x = 35; x < 92; x += 12) {
    ctx.fillRect(x, 78, 7, 8);
    ctx.fillRect(x + 3, 96, 6, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

export function createSurvivorModel({ name = 'Runner', accent = '#22d3ee', isLocal = false } = {}) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92;
  group.add(body);

  const mats = [];
  const track = (m) => {
    mats.push(m);
    return m;
  };
  const suitMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b2434', roughness: 0.72, metalness: 0.18 }),
  );
  const armorMat = track(
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.42 }),
  );
  const bootMat = track(
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85, metalness: 0.15 }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    }),
  );
  const skinMat = track(new THREE.MeshStandardMaterial({ color: '#eab676', roughness: 0.82 }));

  // Contoured tactical torso + chest plate + glowing beacon strip
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), suitMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  body.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.4), armorMat);
  chestPlate.position.set(0, 0.42, 0.02);
  body.add(chestPlate);

  const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.42), accentMat);
  chestCore.position.set(0, 0.48, 0.03);
  body.add(chestCore);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.38), bootMat);
  belt.position.set(0, 0.04, 0);
  body.add(belt);

  // Pauldrons
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), armorMat);
    pad.position.set(side * 0.36, 0.62, 0);
    pad.rotation.z = -side * 0.25;
    body.add(pad);
  }

  // Head + tactical helmet + glowing NVG visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), skinMat);
  head.position.y = 0.91;
  head.castShadow = true;
  body.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    armorMat,
  );
  helmet.position.y = 0.94;
  body.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.095, 0.14), accentMat);
  visor.position.set(0, 0.91, 0.19);
  body.add(visor);

  // Radio pack + glowing antenna tip
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.22), armorMat);
  pack.position.set(0, 0.38, -0.25);
  body.add(pack);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), bootMat);
  ant.position.set(0.14, 0.78, -0.26);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), accentMat);
  antTip.position.set(0.14, 1.02, -0.26);
  body.add(ant, antTip);

  const mkArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.36, 0.58, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.54, 10), suitMat);
    m.position.y = -0.25;
    m.castShadow = true;
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.11), bootMat);
    glove.position.y = -0.52;
    p.add(m, glove);
    body.add(p);
    return p;
  };
  const lArm = mkArm(-1);
  const rArm = mkArm(1);

  // Detailed tactical rifle in right arm
  const gunMat = track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.32, metalness: 0.8 }));
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.66), gunMat);
  gun.position.set(0, -0.44, 0.32);
  const gunRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.45), accentMat);
  gunRail.position.set(0, -0.37, 0.34);
  rArm.add(gun, gunRail);
  rArm.rotation.x = -0.9;
  lArm.rotation.x = -0.65;

  const mkLeg = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.15, 0.02, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.082, 0.78, 10), suitMat);
    m.position.y = -0.38;
    m.castShadow = true;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.14), armorMat);
    knee.position.set(0, -0.38, 0.06);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.26), bootMat);
    boot.position.set(0, -0.82, 0.04);
    p.add(m, knee, boot);
    body.add(p);
    return p;
  };
  const lLeg = mkLeg(-1);
  const rLeg = mkLeg(1);

  bake(body, new Set([lArm, rArm, lLeg, rLeg, chestPlate]));

  const tag = isLocal ? null : makeNameTag(name, '#86efac');
  if (tag) {
    tag.position.y = 2.34;
    group.add(tag);
  }

  return {
    group,
    body,
    tag,
    setWalk(phase, moving) {
      const s = moving ? Math.sin(phase) * 0.68 : 0;
      lLeg.rotation.x = s;
      rLeg.rotation.x = -s;
      lArm.rotation.x = -0.65 - s * 0.35;
      body.position.y = 0.92 + (moving ? Math.abs(Math.sin(phase)) * 0.055 : 0);
    },
    setHitFlash(on) {
      chestPlate.material = on ? accentMat : armorMat;
    },
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      for (const m of mats) m.dispose();
      if (tag) {
        tag.material.map.dispose();
        tag.material.dispose();
      }
    },
  };
}

export function createZombieModel({ type = 'runner', name = '', isLocal = false } = {}) {
  const def = ZOMBIE_TYPES[type] || ZOMBIE_TYPES.runner;
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.88 * def.scale;
  body.scale.setScalar(def.scale);
  group.add(body);

  const faceTex = makeZombieFaceTex(def.color, def.eyeColor, type === 'brute' ? '#ef4444' : '#14532d');
  const skinMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: 0.68,
    metalness: 0.08,
    emissive: '#000000',
    emissiveIntensity: 0,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.62,
    metalness: 0.05,
    emissive: '#000000',
    emissiveIntensity: 0,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: type === 'brute' ? '#2c2520' : type === 'leaper' ? '#0f2537' : '#1e293b',
    roughness: 0.86,
    emissive: '#000000',
    emissiveIntensity: 0,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: def.eyeColor,
    emissive: def.eyeColor,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const boneMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.45 });

  // Torso with hunched posture & mutation silhouette
  const torsoW = type === 'brute' ? 0.82 : type === 'leaper' ? 0.48 : 0.54;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.72, 0.4), clothMat);
  torso.position.y = 0.36;
  torso.rotation.x = type === 'leaper' ? 0.38 : 0.16;
  torso.castShadow = true;
  torso.userData = { part: 'body', owner: group };
  body.add(torso);

  // Ragged ribcage / glowing bio-core on chest
  const rib = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.56, 0.24, 0.43), glowMat);
  rib.position.set(0, 0.42, 0.03);
  rib.rotation.x = torso.rotation.x;
  rib.userData = { part: 'body', owner: group };
  body.add(rib);

  // Head with textured snarling zombie face on +Z
  // (the face is the +Z side: put last in the index, the other five draw in one go)
  const headGeo = new THREE.BoxGeometry(0.4, 0.42, 0.38);
  const hi = headGeo.index;
  for (let i = 0; i < 6; i++) {
    const front = hi.getX(24 + i);
    hi.setX(24 + i, hi.getX(30 + i));
    hi.setX(30 + i, front);
  }
  headGeo.clearGroups();
  headGeo.addGroup(0, 30, 0);
  headGeo.addGroup(30, 6, 1);
  const head = new THREE.Mesh(headGeo, [skinMat, faceMat]);
  head.position.set(0, 0.92, type === 'leaper' ? 0.18 : 0.08);
  head.castShadow = true;
  head.userData = { part: 'head', owner: group };
  body.add(head);

  // Archetype-specific silhouettes
  if (type === 'brute') {
    // Spiked armored pauldrons + glowing mutation canisters on back
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.46), skinMat);
      pad.position.set(side * 0.54, 0.66, 0.02);
      pad.userData = { part: 'body', owner: group };
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), boneMat);
      spike.position.set(side * 0.6, 0.9, 0.02);
      spike.rotation.z = -side * 0.35;
      body.add(pad, spike);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 10), glowMat);
    tank.position.set(0, 0.5, -0.26);
    tank.userData = { part: 'body', owner: group };
    body.add(tank);
  } else if (type === 'leaper') {
    // Glowing cyan dorsal predator spines
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 5), glowMat);
      fin.position.set(0, 0.68 - i * 0.18, -0.2 - i * 0.04);
      fin.rotation.x = -0.85;
      body.add(fin);
    }
  } else {
    // Runner ragged hood collar
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.42), clothMat);
    collar.position.set(0, 0.72, 0.02);
    body.add(collar);
  }

  // Arms with sharp claws
  const mkArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (torsoW / 2 + 0.11), 0.6, 0.06);
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(type === 'brute' ? 0.13 : 0.09, type === 'brute' ? 0.11 : 0.07, 0.64, 10),
      skinMat,
    );
    m.position.y = -0.28;
    m.castShadow = true;
    m.userData = { part: 'body', owner: group };
    p.add(m);
    for (const c of [-0.04, 0.04]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.18, 5), boneMat);
      claw.position.set(c, -0.66, 0.02);
      claw.rotation.x = Math.PI;
      p.add(claw);
    }
    bake(p, new Set([m]));
    p.rotation.x = -1.25;
    body.add(p);
    return p;
  };
  const lArm = mkArm(-1);
  const rArm = mkArm(1);

  const mkLeg = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (type === 'brute' ? 0.24 : 0.15), 0.02, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.86, 10), clothMat);
    m.position.y = -0.44;
    m.castShadow = true;
    m.userData = { part: 'body', owner: group };
    p.add(m);
    body.add(p);
    return p;
  };
  const lLeg = mkLeg(-1);
  const rLeg = mkLeg(1);

  const hitMeshes = [];
  body.traverse((o) => {
    if (o.isMesh && o.userData?.owner === group) hitMeshes.push(o);
  });

  // World-space floating HP bar (hidden until damaged)
  const hpGroup = new THREE.Group();
  hpGroup.position.y = 2.05 * def.scale;
  hpGroup.visible = false;
  const hpBgMat = new THREE.MeshBasicMaterial({ color: '#090d16', side: THREE.DoubleSide });
  const hpFillMat = new THREE.MeshBasicMaterial({ color: '#4ade80', side: THREE.DoubleSide });
  const hpBg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.12), hpBgMat);
  const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), hpFillMat);
  hpFill.position.z = 0.01;
  hpGroup.add(hpBg, hpFill);
  if (!isLocal) group.add(hpGroup);

  const tag = isLocal || !name ? null : makeNameTag(name, '#fb7185');
  if (tag) {
    tag.position.y = 2.32 * def.scale;
    group.add(tag);
  }

  return {
    group,
    body,
    tag,
    hitMeshes,
    hpGroup,
    setHpRatio(ratio, camPos) {
      if (isLocal) return;
      const r = clamp(ratio, 0, 1);
      hpGroup.visible = r > 0 && r < 0.995;
      if (!hpGroup.visible) return;
      hpFill.scale.x = Math.max(0.02, r);
      hpFill.position.x = -0.45 * (1 - r);
      hpFillMat.color.set(r > 0.55 ? '#4ade80' : r > 0.25 ? '#facc15' : '#ff2e55');
      if (camPos) hpGroup.lookAt(camPos);
    },
    setWalk(phase, moving) {
      const s = moving ? Math.sin(phase) * 0.72 : 0;
      lLeg.rotation.x = s;
      rLeg.rotation.x = -s;
      lArm.rotation.x = -1.25 + Math.sin(phase * 0.85) * 0.22;
      rArm.rotation.x = -1.25 - Math.sin(phase * 0.85) * 0.22;
      body.position.y = 0.88 * def.scale + (moving ? Math.abs(Math.sin(phase)) * 0.07 : 0);
      body.rotation.z = moving ? Math.sin(phase * 0.5) * 0.06 : 0;
    },
    setFrozen(on) {
      skinMat.emissive.set(on ? '#38bdf8' : '#000000');
      skinMat.emissiveIntensity = on ? 0.78 : 0;
      faceMat.emissive.set(on ? '#38bdf8' : '#000000');
      faceMat.emissiveIntensity = on ? 0.65 : 0;
      clothMat.emissive.set(on ? '#0284c7' : '#000000');
      clothMat.emissiveIntensity = on ? 0.5 : 0;
    },
    setHitFlash(on) {
      if (on) {
        skinMat.emissive.set('#ffffff');
        skinMat.emissiveIntensity = 0.92;
        faceMat.emissive.set('#ffffff');
        faceMat.emissiveIntensity = 0.8;
      } else {
        skinMat.emissive.set('#000000');
        skinMat.emissiveIntensity = 0;
        faceMat.emissive.set('#000000');
        faceMat.emissiveIntensity = 0;
      }
    },
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      faceTex.dispose();
      skinMat.dispose();
      faceMat.dispose();
      clothMat.dispose();
      glowMat.dispose();
      boneMat.dispose();
      hpBgMat.dispose();
      hpFillMat.dispose();
      if (tag) {
        tag.material.map.dispose();
        tag.material.dispose();
      }
    },
  };
}

/**
 * Depth-cleared gloved FPS viewmodels: Pulse SMG, Breacher Shotgun, Marksman Rifle (with ADS),
 * Cryo Grenade, and Zombie Claws, with smooth sway, equip-raise, and muzzle star flash.
 */
export function createViewmodels() {
  const root = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1b2434', roughness: 0.28, metalness: 0.84 });
  const gunSteel = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.72 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78, metalness: 0.15 });
  const trimCyan = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  const trimOrange = new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#ea580c',
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const trimViolet = new THREE.MeshStandardMaterial({
    color: '#a78bfa',
    emissive: '#7c3aed',
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const flashMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.95 });
  const clawSkin = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.62 });
  const clawBone = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.38 });

  const makeMuzzleStar = (scale = 1) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075 * scale), flashMat);
    const finA = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.03 * scale, 0.03 * scale), flashMat);
    const finB = new THREE.Mesh(new THREE.BoxGeometry(0.03 * scale, 0.24 * scale, 0.03 * scale), flashMat);
    g.add(core, finA, finB);
    g.visible = false;
    return g;
  };

  const addHands = (parent, rx = 0, ry = -0.1, rz = 0.06, lx = -0.08, ly = -0.07, lz = -0.22) => {
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.16), gloveMat);
    rHand.position.set(rx, ry, rz);
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.15), gloveMat);
    lHand.position.set(lx, ly, lz);
    parent.add(rHand, lHand);
  };

  // 1. Pulse SMG
  const smg = new THREE.Group();
  const smgBody = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.125, 0.44), darkMetal);
  const smgUpper = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.05, 0.42), gunSteel);
  smgUpper.position.set(0, 0.072, -0.02);
  const smgRail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.36), trimCyan);
  smgRail.position.set(0, 0.1, -0.02);
  const smgSight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), darkMetal);
  smgSight.position.set(0, 0.125, 0.05);
  const smgDot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), trimCyan);
  smgDot.position.set(0, 0.125, 0.04);
  const smgBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.3, 10).rotateX(Math.PI / 2),
    darkMetal,
  );
  smgBarrel.position.set(0, 0.025, -0.34);
  const smgMag = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.17, 0.078), darkMetal);
  smgMag.position.set(0, -0.1, -0.11);
  smgMag.rotation.x = 0.22;
  const smgFlash = makeMuzzleStar(1.0);
  smgFlash.position.set(0, 0.028, -0.52);
  addHands(smg, 0, -0.11, 0.12, -0.05, -0.06, -0.22);
  smg.add(smgBody, smgUpper, smgRail, smgSight, smgDot, smgBarrel, smgMag, smgFlash);
  smg.position.set(0.28, -0.24, -0.46);

  // 2. Breacher Shotgun
  const shotgun = new THREE.Group();
  const sgBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.135, 0.48), darkMetal);
  const sgB1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.027, 0.58, 12).rotateX(Math.PI / 2),
    gunSteel,
  );
  sgB1.position.set(-0.025, 0.042, -0.45);
  const sgB2 = sgB1.clone();
  sgB2.position.x = 0.025;
  const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.075, 0.22), trimOrange);
  sgPump.position.set(0, -0.038, -0.36);
  const sgRail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.32), trimOrange);
  sgRail.position.set(0, 0.08, -0.05);
  const sgFlash = makeMuzzleStar(1.45);
  sgFlash.position.set(0, 0.042, -0.8);
  addHands(shotgun, 0, -0.11, 0.14, -0.02, -0.07, -0.35);
  shotgun.add(sgBody, sgB1, sgB2, sgPump, sgRail, sgFlash);
  shotgun.position.set(0.3, -0.26, -0.46);
  shotgun.visible = false;

  // 3. Marksman Rifle (supports Right-Click ADS!)
  const rifle = new THREE.Group();
  const rfBody = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.115, 0.54), darkMetal);
  const rfBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.02, 0.58, 10).rotateX(Math.PI / 2),
    gunSteel,
  );
  rfBarrel.position.set(0, 0.032, -0.52);
  const rfRail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.44), trimViolet);
  rfRail.position.set(0, 0.07, -0.02);
  const rfScope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.034, 0.26, 12).rotateX(Math.PI / 2),
    darkMetal,
  );
  rfScope.position.set(0, 0.11, -0.02);
  const rfLens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 12), trimViolet);
  rfLens.position.set(0, 0.11, 0.112);
  const rfMag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.15, 0.08), darkMetal);
  rfMag.position.set(0, -0.1, -0.12);
  rfMag.rotation.x = 0.15;
  const rfFlash = makeMuzzleStar(1.25);
  rfFlash.position.set(0, 0.032, -0.84);
  addHands(rifle, 0, -0.1, 0.15, -0.04, -0.06, -0.28);
  rifle.add(rfBody, rfBarrel, rfRail, rfScope, rfLens, rfMag, rfFlash);
  rifle.position.set(0.29, -0.24, -0.48);
  rifle.visible = false;

  // 4. Cryo Grenade
  const cryo = new THREE.Group();
  const cgBody = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 14), darkMetal);
  const cgCore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 14), trimCyan);
  cryo.add(cgBody, cgCore);
  cryo.position.set(0.26, -0.25, -0.42);
  cryo.visible = false;

  // 5. Zombie Claws
  const claws = new THREE.Group();
  const mkHand = (side) => {
    const h = new THREE.Group();
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.078, 0.54, 10).rotateX(Math.PI / 2),
      clawSkin,
    );
    arm.position.set(side * 0.34, -0.26, -0.34);
    h.add(arm);
    for (let i = -1; i <= 1; i++) {
      const nail = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.18, 6).rotateX(-Math.PI / 2), clawBone);
      nail.position.set(side * 0.34 + i * 0.038, -0.24, -0.68);
      h.add(nail);
    }
    return h;
  };
  const lHand = mkHand(-1);
  const rHand = mkHand(1);
  claws.add(lHand, rHand);
  claws.visible = false;

  root.add(smg, shotgun, rifle, cryo, claws);

  let active = 'smg';
  return {
    root,
    setActive(kind) {
      active = kind;
      smg.visible = kind === 'smg';
      shotgun.visible = kind === 'shotgun';
      rifle.visible = kind === 'rifle';
      cryo.visible = kind === 'cryo';
      claws.visible = kind === 'claws';
    },
    update({ recoil = 0, flash = false, walkBob = 0, swing = 0, swayX = 0, swayY = 0, equipT = 0, ads = 0 }) {
      const bx = Math.sin(walkBob) * 0.012 * (1 - ads * 0.75) + swayX;
      const by = Math.abs(Math.cos(walkBob)) * 0.014 * (1 - ads * 0.75) + swayY - equipT * 0.22;
      smgFlash.visible = flash && active === 'smg';
      sgFlash.visible = flash && active === 'shotgun';
      rfFlash.visible = flash && active === 'rifle' && ads < 0.75;
      if (flash) {
        smgFlash.rotation.z += 0.7;
        sgFlash.rotation.z += 0.7;
        rfFlash.rotation.z += 0.7;
      }
      smg.position.set(0.28 + bx, -0.24 - by, -0.46 + recoil * 0.08);
      smg.rotation.set(recoil * 0.14 - equipT * 0.4, swayX * 1.4, 0);
      shotgun.position.set(0.3 + bx, -0.26 - by, -0.46 + recoil * 0.15);
      shotgun.rotation.set(recoil * 0.26 - equipT * 0.4, swayX * 1.4, 0);
      // Smooth ADS centering for Marksman Rifle
      const rx = lerp(0.29, 0.0, ads) + bx;
      const ry = lerp(-0.24, -0.14, ads) - by;
      const rz = lerp(-0.48, -0.34, ads) + recoil * 0.12;
      rifle.position.set(rx, ry, rz);
      rifle.rotation.set(recoil * 0.18 - equipT * 0.4, swayX * 1.1, 0);
      rifle.visible = active === 'rifle' && ads < 0.82;
      cryo.position.set(0.26 + bx, -0.25 - by, -0.42 + recoil * 0.12);
      const sw = Math.sin(clamp(swing, 0, 1) * Math.PI);
      rHand.position.set(-sw * 0.2, sw * 0.09, -sw * 0.2);
      lHand.position.set(sw * 0.1, -sw * 0.04, 0);
    },
    dispose() {
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      darkMetal.dispose();
      gunSteel.dispose();
      gloveMat.dispose();
      trimCyan.dispose();
      trimOrange.dispose();
      trimViolet.dispose();
      flashMat.dispose();
      clawSkin.dispose();
      clawBone.dispose();
    },
  };
}

export function createRescueChopper() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.68 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#16a34a',
    emissiveIntensity: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.9,
    transparent: true,
    opacity: 0.78,
  });
  const bladeMat = new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide });
  const blurMat = new THREE.MeshBasicMaterial({
    color: '#94a3b8',
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const redStrobe = new THREE.MeshBasicMaterial({ color: '#ff2e55' });
  const greenStrobe = new THREE.MeshBasicMaterial({ color: '#4ade80' });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.05, 5.5), hullMat);
  cabin.position.y = 1.65;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.45, 1.75), glassMat);
  nose.position.set(0, 1.55, 3.05);
  const turbine = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 2.6), hullMat);
  turbine.position.set(0, 2.85, -0.3);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 5.2), hullMat);
  tail.position.set(0, 2.05, -4.9);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.9, 1.15), accentMat);
  fin.position.set(0, 2.8, -7.2);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.26, 5.56), accentMat);
  stripe.position.y = 1.15;

  // Wingtip strobe pods
  const podL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), redStrobe);
  podL.position.set(-1.6, 1.5, 0.6);
  const podR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), greenStrobe);
  podR.position.set(1.6, 1.5, 0.6);

  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.8, 8).rotateX(Math.PI / 2), hullMat);
    skid.position.set(sx, 0.2, 0.2);
    const strut1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 6), hullMat);
    strut1.position.set(sx * 0.9, 0.55, 1.2);
    const strut2 = strut1.clone();
    strut2.position.z = -0.9;
    g.add(skid, strut1, strut2);
  }

  const rotor = new THREE.Group();
  rotor.position.set(0, 3.35, 0.2);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.08, 0.36), bladeMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 11.2), bladeMat);
  const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(5.5, 28).rotateX(-Math.PI / 2), blurMat);
  rotor.add(b1, b2, blurDisc);

  const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.22), bladeMat);
  tailRotor.position.set(0.46, 2.8, -7.2);

  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(4.5, 11, 22, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.17,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  cone.position.set(0, -4.4, 0);

  g.add(cabin, nose, turbine, tail, fin, stripe, podL, podR, rotor, tailRotor, cone);

  let blinkT = 0;
  return {
    group: g,
    update(dt, targetY = 1.2) {
      blinkT += dt;
      rotor.rotation.y += dt * 21;
      tailRotor.rotation.x += dt * 26;
      const blink = Math.sin(blinkT * 9) > 0;
      podL.visible = blink;
      podR.visible = !blink;
      g.position.y = lerp(g.position.y, targetY, 1 - Math.exp(-dt * 1.8));
    },
    dispose() {
      g.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    },
  };
}
