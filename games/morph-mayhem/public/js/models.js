/* 3D models built from simple shapes: Kiro, the creature forms, the Scrapbots and the Junk Titan.
   Every model stands on y = 0 and faces +z. Limbs are groups that pivot at the shoulder or hip. */

function limb(parent, x, y, z) {
  return group(parent, x, y, z);
}
const eye = (parent, x, y, z, s, look = 1) => {
  part(SPHERE, toon('#ffffff'), s, s, s, x, y, z, parent);
  part(SPHERE, toon('#1b1530'), s * 0.55, s * 0.55, s * 0.4, x, y, z + s * 0.75 * look, parent);
};
function hexCrystal(parent, r, y, z, mat) {
  const g = new THREE.CylinderGeometry(r, r, r * 0.5, 6);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(0, y, z);
  parent.add(m);
  return m;
}

/* ---------- Kiro ---------- */
function makeKiro() {
  const root = group(),
    body = group(root, 0, 0.82, 0);
  const skin = toon('#f2c39b'),
    hoodie = toon('#6b4cff'),
    stripe = toon('#ff8a2a'),
    jeans = toon('#2f4a8f'),
    shoe = toon('#ffffff'),
    hair = toon('#5a3420');
  part(BOX, hoodie, 0.62, 0.6, 0.36, 0, 0.3, 0, body);
  part(BOX, stripe, 0.64, 0.08, 0.38, 0, 0.18, 0, body);
  const head = group(body, 0, 0.78, 0);
  part(SPHERE, skin, 0.3, 0.32, 0.29, 0, 0, 0, head);
  for (let i = 0; i < 6; i++) {
    const c = part(CONE, hair, 0.14, 0.32, 0.14, -0.2 + i * 0.08, 0.24, -0.05 - (i % 2) * 0.06, head);
    c.rotation.x = -0.6;
    c.rotation.z = (i - 2.5) * -0.15;
  }
  part(SPHERE, hair, 0.31, 0.2, 0.3, 0, 0.14, -0.03, head);
  eye(head, -0.1, 0.02, 0.24, 0.07);
  eye(head, 0.1, 0.02, 0.24, 0.07);
  const armL = limb(body, -0.4, 0.52, 0),
    armR = limb(body, 0.4, 0.52, 0);
  for (const a of [armL, armR]) {
    part(BOX, hoodie, 0.18, 0.5, 0.18, 0, -0.22, 0, a);
    part(SPHERE, skin, 0.11, 0.11, 0.11, 0, -0.52, 0, a);
  }
  // the Morphband on the left wrist
  const band = part(CYL, toon('#ff7a1a'), 0.14, 0.14, 0.14, 0, -0.4, 0, armL);
  const crystal = new THREE.MeshStandardMaterial({
    color: '#000',
    emissive: '#3cf0ff',
    emissiveIntensity: 2,
  });
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 6), crystal);
  hex.rotation.z = Math.PI / 2;
  hex.position.set(-0.13, -0.4, 0);
  armL.add(hex);
  const legL = limb(root, -0.16, 0.82, 0),
    legR = limb(root, 0.16, 0.82, 0);
  for (const l of [legL, legR]) {
    part(BOX, jeans, 0.22, 0.68, 0.24, 0, -0.36, 0, l);
    part(BOX, shoe, 0.24, 0.14, 0.34, 0, -0.75, 0.05, l);
  }
  return { root, body, head, armL, armR, legL, legR, band, crystal, hip: 0.82 };
}

/* ---------- Magmaw: lava crocodile ---------- */
function makeMagmaw() {
  const root = group(),
    body = group(root, 0, 1.05, 0);
  const hide = toon('#6b2414'),
    belly = toon('#e0a15a'),
    lava = glow('#ff6a10', 2.2),
    tooth = toon('#fff6e0');
  part(SPHERE, hide, 0.85, 0.8, 0.7, 0, 0.6, 0, body);
  part(SPHERE, belly, 0.6, 0.6, 0.4, 0, 0.5, 0.36, body);
  for (let i = 0; i < 4; i++) part(BOX, lava, 0.7 - i * 0.08, 0.06, 0.06, 0, 0.25 + i * 0.25, -0.62, body);
  for (let i = 0; i < 5; i++) {
    const sp = part(CONE, toon('#3b1209'), 0.14, 0.32, 0.14, 0, 0.3 + i * 0.22, -0.62, body);
    sp.rotation.x = -0.8;
  }
  const head = group(body, 0, 1.3, 0.25);
  part(BOX, hide, 0.7, 0.42, 0.6, 0, 0, 0, head);
  part(BOX, hide, 0.52, 0.26, 0.75, 0, -0.06, 0.6, head);
  const jaw = group(head, 0, -0.2, 0.2);
  part(BOX, belly, 0.48, 0.12, 0.85, 0, -0.02, 0.3, jaw);
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const t = part(CONE, tooth, 0.05, 0.12, 0.05, s * 0.22, -0.24, 0.3 + i * 0.18, head);
      t.rotation.x = Math.PI;
    }
  eye(head, -0.24, 0.24, 0.12, 0.11);
  eye(head, 0.24, 0.24, 0.12, 0.11);
  part(BOX, glow('#ffd23a', 1.5), 0.5, 0.05, 0.05, 0, 0.32, 0.05, head);
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb(body, s * 0.85, 0.95, 0);
    part(SPHERE, hide, 0.32, 0.32, 0.32, 0, 0, 0, a);
    part(BOX, hide, 0.34, 0.7, 0.34, 0, -0.45, 0, a);
    part(SPHERE, toon('#3b1209'), 0.36, 0.34, 0.36, 0, -0.9, 0.04, a);
    part(BOX, lava, 0.38, 0.08, 0.38, 0, -0.75, 0, a);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb(root, s * 0.42, 1.05, 0);
    part(BOX, hide, 0.42, 0.85, 0.46, 0, -0.45, 0, l);
    part(BOX, toon('#3b1209'), 0.5, 0.2, 0.62, 0, -0.95, 0.1, l);
    legs.push(l);
  }
  const tail = group(body, 0, 0.2, -0.55);
  part(CONE, hide, 0.35, 1.5, 0.35, 0, 0, -0.6, tail).rotation.x = -Math.PI / 2 - 0.25;
  part(SPHERE, lava, 0.14, 0.14, 0.14, 0, -0.18, -1.3, tail);
  return {
    root,
    body,
    head,
    jaw,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    tail,
    hip: 1.05,
  };
}

/* ---------- Zippit: lightning gecko ---------- */
function makeZippit() {
  const root = group(),
    body = group(root, 0, 0.6, 0);
  const skin = toon('#ffd21f'),
    stripe = toon('#2a6bff'),
    bolt = glow('#7fe9ff', 2.4);
  part(SPHERE, skin, 0.38, 0.36, 0.55, 0, 0.25, 0, body);
  for (let i = 0; i < 3; i++) part(BOX, stripe, 0.5, 0.06, 0.1, 0, 0.5, -0.25 + i * 0.25, body);
  const head = group(body, 0, 0.62, 0.42);
  part(SPHERE, skin, 0.36, 0.3, 0.38, 0, 0, 0, head);
  part(SPHERE, skin, 0.24, 0.16, 0.26, 0, -0.06, 0.28, head);
  eye(head, -0.2, 0.12, 0.2, 0.15);
  eye(head, 0.2, 0.12, 0.2, 0.15);
  for (const s of [-1, 1]) {
    const f = part(CONE, stripe, 0.08, 0.36, 0.08, s * 0.12, 0.32, -0.1, head);
    f.rotation.x = -0.7;
    f.rotation.z = s * -0.4;
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb(body, s * 0.36, 0.35, 0.25);
    part(BOX, skin, 0.13, 0.4, 0.13, 0, -0.18, 0, a);
    for (let i = -1; i <= 1; i++)
      part(CONE, toon('#ffffff'), 0.03, 0.14, 0.03, i * 0.05, -0.42, 0.05, a).rotation.x = Math.PI;
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb(root, s * 0.26, 0.6, -0.1);
    part(BOX, skin, 0.18, 0.5, 0.2, 0, -0.25, 0, l);
    part(BOX, stripe, 0.24, 0.1, 0.34, 0, -0.55, 0.08, l);
    legs.push(l);
  }
  const tail = group(body, 0, 0.15, -0.5);
  const segs = [];
  let parent = tail;
  for (let i = 0; i < 4; i++) {
    const g = group(parent, 0, 0, i ? -0.32 : 0);
    part(SPHERE, i === 3 ? bolt : skin, 0.16 - i * 0.03, 0.16 - i * 0.03, 0.22, 0, 0, -0.16, g);
    segs.push(g);
    parent = g;
  }
  const tip = group(segs[3], 0, 0.1, -0.35);
  part(BOX, bolt, 0.08, 0.35, 0.08, 0, 0.1, 0, tip).rotation.z = 0.6;
  part(BOX, bolt, 0.08, 0.35, 0.08, 0.1, -0.12, 0, tip).rotation.z = -0.6;
  return {
    root,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    tail,
    segs,
    hip: 0.6,
  };
}

/* ---------- Boulderback: rock tortoise ---------- */
function makeBoulderback() {
  const root = group(),
    body = group(root, 0, 1.0, 0);
  const skin = toon('#6fae7a'),
    shellM = toon('#7d8794'),
    rock = toon('#a5aebb'),
    moss = toon('#5d9c4b');
  const shell = group(body, 0, 0.85, -0.1);
  part(SPHERE, shellM, 1.1, 1.05, 1.0, 0, 0, -0.15, shell);
  const rocks = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    part(
      rocks,
      i % 3 ? rock : moss,
      0.34,
      0.3,
      0.34,
      Math.cos(a) * 0.7,
      0.55 + (i % 2) * 0.2,
      Math.sin(a) * 0.6 - 0.3,
      shell,
    );
  }
  part(rocks, rock, 0.5, 0.42, 0.5, 0, 1.0, -0.3, shell);
  part(SPHERE, toon('#d9c98a'), 0.85, 0.9, 0.35, 0, -0.05, 0.55, shell);
  const head = group(body, 0, 1.55, 0.75);
  part(SPHERE, skin, 0.38, 0.34, 0.42, 0, 0, 0, head);
  const beak = part(CONE, toon('#e7d27a'), 0.16, 0.3, 0.16, 0, -0.08, 0.42, head);
  beak.rotation.x = Math.PI / 2;
  eye(head, -0.2, 0.12, 0.26, 0.1);
  eye(head, 0.2, 0.12, 0.26, 0.1);
  part(BOX, toon('#4a3a5a'), 0.5, 0.07, 0.07, 0, 0.26, 0.28, head).rotation.z = 0.08;
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb(body, s * 1.05, 1.15, 0.25);
    part(BOX, skin, 0.4, 0.8, 0.4, 0, -0.4, 0, a);
    part(rocks, rock, 0.42, 0.36, 0.42, 0, -0.95, 0.05, a);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb(root, s * 0.55, 1.0, 0.1);
    part(BOX, skin, 0.5, 0.9, 0.5, 0, -0.5, 0, l);
    part(BOX, toon('#4c7d55'), 0.58, 0.18, 0.6, 0, -0.95, 0.05, l);
    legs.push(l);
  }
  return { root, body, head, shell, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1], hip: 1.0 };
}

const MODEL = { kiro: makeKiro, magmaw: makeMagmaw, zippit: makeZippit, boulderback: makeBoulderback };

/* ---------- Scrapbots ---------- */
function makeBot(type) {
  const root = group(),
    body = group(root, 0, 0.75, 0);
  const metal = toon(type === 'zapper' ? '#5b8bd6' : type === 'shield' ? '#7c9a6a' : '#d9792f'),
    dark = toon('#2e2a3a'),
    eyeM = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff2a2a', emissiveIntensity: 2.2 });
  const s = type === 'shield' ? 1.25 : 1;
  body.scale.setScalar(s);
  part(BOX, metal, 0.8, 0.7, 0.6, 0, 0.35, 0, body);
  part(BOX, dark, 0.84, 0.12, 0.64, 0, 0.05, 0, body);
  for (const x of [-0.25, 0.25])
    part(CYL, toon('#b8b3c6'), 0.05, 0.08, 0.05, x, 0.45, 0.31, body).rotation.x = Math.PI / 2;
  const head = group(body, 0, 0.9, 0);
  part(BOX, metal, 0.56, 0.4, 0.5, 0, 0, 0, head);
  const eyeBall = part(SPHERE, eyeM, 0.14, 0.14, 0.08, 0, 0.02, 0.26, head);
  part(CYL, dark, 0.02, 0.35, 0.02, 0.15, 0.36, 0, head);
  part(SPHERE, glow('#ffd23a', 1.5), 0.06, 0.06, 0.06, 0.15, 0.56, 0, head);
  const arms = [];
  for (const sd of [-1, 1]) {
    const a = limb(body, sd * 0.52, 0.55, 0);
    part(BOX, dark, 0.16, 0.5, 0.16, 0, -0.22, 0, a);
    if (type === 'zapper' && sd === 1) {
      part(CYL, toon('#2e2a3a'), 0.14, 0.4, 0.14, 0, -0.55, 0, a);
      part(SPHERE, glow('#4cf2ff', 2), 0.11, 0.11, 0.11, 0, -0.75, 0, a);
    } else {
      part(BOX, metal, 0.26, 0.14, 0.26, 0, -0.52, 0, a);
      part(BOX, metal, 0.08, 0.2, 0.08, -0.08, -0.65, 0, a);
      part(BOX, metal, 0.08, 0.2, 0.08, 0.08, -0.65, 0, a);
    }
    arms.push(a);
  }
  const legs = [];
  for (const sd of [-1, 1]) {
    const l = limb(root, sd * 0.24 * s, 0.75 * s, 0);
    part(BOX, dark, 0.18 * s, 0.6 * s, 0.18 * s, 0, -0.32 * s, 0, l);
    part(BOX, metal, 0.28 * s, 0.14 * s, 0.38 * s, 0, -0.7 * s, 0.05, l);
    legs.push(l);
  }
  root.position.y = 0;
  let shield = null;
  if (type === 'shield') {
    shield = group(root, 0, 1.15, 0.75);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 6), toon('#cfe3ff'));
    sh.rotation.x = Math.PI / 2;
    sh.castShadow = true;
    shield.add(sh);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: '#163a6a', emissive: '#2a8cff', emissiveIntensity: 0.9 }),
    );
    inner.rotation.x = Math.PI / 2;
    shield.add(inner);
  }
  return {
    root,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    eye: eyeBall,
    eyeM,
    shield,
    hip: 0.75 * s,
  };
}

/* ---------- Junk Titan (the boss) ---------- */
function makeTitan() {
  const root = group(),
    body = group(root, 0, 3.6, 0);
  const plate = toon('#8a6f9e'),
    rust = toon('#b8612c'),
    dark = toon('#2b2638'),
    warn = toon('#ffcc33');
  part(BOX, plate, 3.4, 2.6, 2.2, 0, 1.4, 0, body);
  part(BOX, rust, 3.6, 0.5, 2.4, 0, 0.1, 0, body);
  for (let i = 0; i < 5; i++) part(BOX, i % 2 ? warn : dark, 0.6, 0.3, 2.42, -1.2 + i * 0.6, 0.1, 0, body);
  part(BOX, rust, 1.2, 0.9, 0.3, -1, 2.3, 1.05, body).rotation.z = 0.2;
  part(BOX, toon('#6c8f9e'), 0.9, 0.7, 0.3, 1.1, 0.8, 1.1, body).rotation.z = -0.15;
  const coreM = new THREE.MeshStandardMaterial({
    color: '#000',
    emissive: '#3cf0ff',
    emissiveIntensity: 1.6,
  });
  const core = part(SPHERE, coreM, 0.55, 0.55, 0.3, 0, 1.4, 1.12, body);
  part(CYL, dark, 0.75, 0.25, 0.75, 0, 1.4, 1.05, body).rotation.x = Math.PI / 2;
  const head = group(body, 0, 3.05, 0.2);
  part(BOX, plate, 1.4, 0.9, 1.2, 0, 0, 0, head);
  const visorM = new THREE.MeshStandardMaterial({
    color: '#000',
    emissive: '#ff2a2a',
    emissiveIntensity: 2.4,
  });
  part(BOX, visorM, 1.1, 0.22, 0.1, 0, 0.05, 0.62, head);
  part(CYL, dark, 0.05, 0.8, 0.05, 0.45, 0.8, -0.2, head);
  part(SPHERE, glow('#ff3a3a', 2), 0.1, 0.1, 0.1, 0.45, 1.2, -0.2, head);
  // shoulder missile pods
  const pods = [];
  for (const s of [-1, 1]) {
    const p = group(body, s * 1.6, 2.95, -0.2);
    part(BOX, dark, 0.9, 0.7, 1.1, 0, 0, 0, p);
    for (let i = 0; i < 4; i++)
      part(CYL, warn, 0.12, 0.2, 0.12, -0.2 + (i % 2) * 0.4, 0.36, -0.25 + Math.floor(i / 2) * 0.5, p);
    pods.push(p);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb(body, s * 2.1, 2.4, 0);
    part(SPHERE, rust, 0.6, 0.6, 0.6, 0, 0, 0, a);
    part(BOX, dark, 0.5, 1.6, 0.5, 0, -1, 0, a);
    part(BOX, plate, 1.1, 1.1, 1.1, 0, -2.1, 0.1, a);
    part(BOX, warn, 1.14, 0.2, 1.14, 0, -1.7, 0.1, a);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb(root, s * 1.0, 3.6, 0);
    part(BOX, dark, 0.7, 2.2, 0.7, 0, -1.4, 0, l);
    part(BOX, plate, 1.0, 0.9, 1.0, 0, -1.7, 0.1, l);
    part(BOX, rust, 1.3, 0.6, 1.8, 0, -3.3, 0.25, l);
    legs.push(l);
  }
  return {
    root,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    core,
    coreM,
    visorM,
    pods,
    hip: 3.6,
  };
}

/* A simple walk / idle animation shared by every two-legged model.
   speed 0..1, ph = walk phase, breathe = time. */
function walkAnim(r, speed, ph, time, swing = 0.9) {
  const s = Math.sin(ph) * swing * speed;
  r.legL.rotation.x = s;
  r.legR.rotation.x = -s;
  r.armL.rotation.x = -s * 0.8;
  r.armR.rotation.x = s * 0.8;
  r.armL.rotation.z = r.armR.rotation.z = 0;
  r.body.position.y = r.hip + Math.abs(Math.cos(ph)) * 0.08 * speed + Math.sin(time * 2) * 0.02 * (1 - speed);
  r.body.rotation.x = speed * 0.12;
  r.body.rotation.z = 0;
}
