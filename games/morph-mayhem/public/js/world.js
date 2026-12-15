/* The level: Sunset Plaza, a city square ringed by buildings, with things to bump into and crates to smash. */

const ARENA = 38; // the play area is -ARENA..ARENA on x and z
const colliders = []; // {c:true,x,z,r} circles and {x0,x1,z0,z1} boxes
const crates = [];

function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

/* ---------- ground ---------- */
{
  const tiles = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#b89a7a';
      g.fillRect(0, 0, w, h);
      const s = w / 4;
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          g.fillStyle = (i + j) % 2 ? '#d9a070' : '#efc89a';
          g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        }
    },
    [20, 20],
  );
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA * 2 + 4, ARENA * 2 + 4),
    toon('#ffffff', { map: tiles }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // road and sidewalk ring around the plaza
  const road = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), toon('#4b4f5c'));
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.02;
  road.receiveShadow = true;
  scene.add(road);
  const curb = toon('#b9b2c6');
  for (const [sx, sz, x, z] of [
    [ARENA * 2 + 6, 1, 0, ARENA + 2.5],
    [ARENA * 2 + 6, 1, 0, -ARENA - 2.5],
    [1, ARENA * 2 + 6, ARENA + 2.5, 0],
    [1, ARENA * 2 + 6, -ARENA - 2.5, 0],
  ])
    part(BOX, curb, sx, 0.35, sz, x, 0.17, z, scene);
  // road stripes
  const stripe = toon('#ffd84a');
  for (let i = -6; i <= 6; i++)
    for (const s of [1, -1]) {
      part(BOX, stripe, 3, 0.02, 0.3, i * 7, 0.01, s * (ARENA + 8), scene).castShadow = false;
      part(BOX, stripe, 0.3, 0.02, 3, s * (ARENA + 8), 0.01, i * 7, scene).castShadow = false;
    }
}

/* ---------- buildings ---------- */
{
  const facade = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2d3a5c';
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        g.fillRect(14 + i * 64, 16 + j * 64, 36, 40);
        g.fillStyle = '#5f7fb8';
        g.fillRect(14 + i * 64, 16 + j * 64, 36, 8);
        g.fillStyle = '#2d3a5c';
      }
  });
  const colors = ['#ff9f7a', '#ffd07a', '#8fd6c4', '#b7a6ff', '#ff8fb3', '#9ccfff', '#ffb86b', '#c6e88a'];
  let k = 0;
  const building = (x, z, w, d, h) => {
    const map = facade.clone();
    map.needsUpdate = true;
    map.repeat.set(Math.max(1, Math.round(w / 5)), Math.max(1, Math.round(h / 5)));
    const m = part(
      BOX,
      toon(colors[k++ % colors.length], { map, unique: true }),
      w,
      h,
      d,
      x,
      h / 2,
      z,
      scene,
    );
    m.castShadow = false;
    // roof rim
    part(BOX, toon('#5b4b78'), w + 0.6, 0.6, d + 0.6, x, h + 0.3, z, scene).castShadow = false;
    if (Math.random() < 0.5)
      part(BOX, toon('#d5d0e0'), 2.4, 1.6, 2.4, x + rand(-w / 4, w / 4), h + 1.4, z, scene);
  };
  const R = ARENA + 14;
  for (let i = -3; i <= 3; i++) {
    const h1 = rand(14, 30),
      h2 = rand(14, 30),
      h3 = rand(14, 30),
      h4 = rand(14, 30);
    building(i * 13, R, 12, 10, h1);
    building(i * 13, -R, 12, 10, h2);
    building(R, i * 13, 10, 12, h3);
    building(-R, i * 13, 10, 12, h4);
  }
  // far skyline (lost in the fog)
  const far = toon('#9fb4d8');
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2,
      r = rand(95, 130),
      h = rand(25, 60);
    part(BOX, far, rand(8, 16), h, rand(8, 16), Math.cos(a) * r, h / 2, Math.sin(a) * r, scene).castShadow =
      false;
  }
  // clouds
  const cloud = toon('#ffffff', { emissive: '#dfefff', emissiveIntensity: 0.4 });
  for (let i = 0; i < 12; i++) {
    const c = group(scene, rand(-140, 140), rand(55, 80), rand(-140, 140));
    for (let j = 0; j < 4; j++) {
      const s = rand(4, 8);
      const b = part(SPHERE, cloud, s * 1.4, s * 0.8, s, j * 6 - 9, rand(-1, 1), rand(-2, 2), c);
      b.castShadow = b.receiveShadow = false;
    }
  }
}

/* ---------- props ---------- */
function addCircle(x, z, r) {
  colliders.push({ c: true, x, z, r });
}
function addBox(x, z, w, d) {
  colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
}
// fountain in the middle
{
  const f = group(scene);
  part(CYL, toon('#c9c3d8'), 4.2, 0.9, 4.2, 0, 0.45, 0, f);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(3.7, 3.7, 0.2, 24),
    new THREE.MeshStandardMaterial({
      color: '#46c6ff',
      emissive: '#1a6fa8',
      emissiveIntensity: 0.5,
      roughness: 0.1,
    }),
  );
  water.position.y = 0.86;
  f.add(water);
  part(CYL, toon('#b2abc4'), 0.6, 2.6, 0.6, 0, 1.6, 0, f);
  part(CYL, toon('#c9c3d8'), 1.6, 0.3, 1.6, 0, 2.6, 0, f);
  const spout = new THREE.Mesh(
    SPHERE,
    new THREE.MeshStandardMaterial({ color: '#bff0ff', transparent: true, opacity: 0.7 }),
  );
  spout.scale.set(0.5, 0.9, 0.5);
  spout.position.y = 3.2;
  f.add(spout);
  addCircle(0, 0, 4.3);
}
// trees in planters, lamp posts, benches and parked cars
const treeMat = [toon('#56c271'), toon('#3fae5f'), toon('#7fd36b')];
function tree(x, z) {
  const t = group(scene, x, 0, z);
  part(CYL, toon('#a9a2b8'), 1.3, 0.7, 1.3, 0, 0.35, 0, t);
  part(CYL, toon('#8a5a3c'), 0.25, 2.6, 0.25, 0, 1.6, 0, t);
  part(SPHERE, pick(treeMat), 1.7, 1.5, 1.7, 0, 3.4, 0, t);
  part(SPHERE, pick(treeMat), 1.2, 1.1, 1.2, 0.7, 4.3, 0.3, t);
  addCircle(x, z, 1.4);
}
function lamp(x, z) {
  const l = group(scene, x, 0, z);
  part(CYL, toon('#3d3552'), 0.12, 5, 0.12, 0, 2.5, 0, l);
  part(BOX, toon('#3d3552'), 1.1, 0.12, 0.12, 0.45, 5, 0, l);
  const bulb = part(SPHERE, glow('#ffe7a0', 1.2), 0.25, 0.2, 0.25, 0.9, 4.85, 0, l);
  bulb.castShadow = false;
  addCircle(x, z, 0.35);
}
function car(x, z, rot, color) {
  const c = group(scene, x, 0, z);
  c.rotation.y = rot;
  part(BOX, toon(color), 2, 0.9, 4.2, 0, 0.75, 0, c);
  part(BOX, toon(color), 1.8, 0.8, 2.2, 0, 1.55, -0.2, c);
  part(BOX, toon('#a7e3ff'), 1.84, 0.55, 2.1, 0, 1.6, -0.2, c);
  for (const [wx, wz] of [
    [1, 1.3],
    [-1, 1.3],
    [1, -1.3],
    [-1, -1.3],
  ]) {
    const w = part(CYL, toon('#26222e'), 0.42, 0.3, 0.42, wx, 0.42, wz, c);
    w.rotation.z = Math.PI / 2;
  }
  const horiz = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, horiz ? 4.4 : 2.2, horiz ? 2.2 : 4.4);
}
for (const [x, z] of [
  [-16, -16],
  [16, -16],
  [-16, 16],
  [16, 16],
  [-30, 0],
  [30, 0],
  [0, -30],
  [0, 30],
])
  tree(x, z);
for (const [x, z] of [
  [-9, -9],
  [9, -9],
  [-9, 9],
  [9, 9],
  [-34, -34],
  [34, -34],
  [-34, 34],
  [34, 34],
])
  lamp(x, z);
car(-26, -24, 0, '#ff5d73');
car(25, 26, Math.PI / 2, '#4aa8ff');
car(27, -19, 0.1, '#ffcf3a');
{
  const bench = toon('#c46a3a');
  for (const [x, z, r] of [
    [-6, -20, 0],
    [6, 20, 0],
    [-20, 6, Math.PI / 2],
    [20, -6, Math.PI / 2],
  ]) {
    const b = group(scene, x, 0, z);
    b.rotation.y = r;
    part(BOX, bench, 3, 0.15, 0.8, 0, 0.6, 0, b);
    part(BOX, bench, 3, 0.7, 0.12, 0, 1, -0.38, b);
    part(BOX, toon('#3d3552'), 0.12, 0.6, 0.7, -1.3, 0.3, 0, b);
    part(BOX, toon('#3d3552'), 0.12, 0.6, 0.7, 1.3, 0.3, 0, b);
  }
}

/* ---------- smashable crates ---------- */
const crateMat = toon('#d99a4e'),
  crateEdge = toon('#9a5f28');
function addCrate(x, z, y = 0) {
  const c = group(scene, x, y + 0.6, z);
  part(BOX, crateMat, 1.2, 1.2, 1.2, 0, 0, 0, c);
  for (const s of [-1, 1]) {
    part(BOX, crateEdge, 1.26, 0.18, 0.18, 0, s * 0.52, 0.55, c);
    part(BOX, crateEdge, 1.26, 0.18, 0.18, 0, s * 0.52, -0.55, c);
  }
  c.rotation.y = rand(0, 1);
  const cr = { mesh: c, x, z, r: 0.85, hp: 1, alive: true };
  crates.push(cr);
  return cr;
}
function resetCrates() {
  for (const c of crates) scene.remove(c.mesh);
  crates.length = 0;
  for (const [x, z] of [
    [-22, -8],
    [-21, -9.4],
    [22, 10],
    [12, -27],
    [-12, 27],
    [33, 14],
    [-33, -14],
  ])
    addCrate(x, z);
}

/* ---------- collision ---------- */
// Push a circle (pos, radius r) out of the walls, props and crates.
function collideWorld(p, r, big) {
  const lim = ARENA - r;
  p.x = clamp(p.x, -lim, lim);
  p.z = clamp(p.z, -lim, lim);
  if (big) return; // the boss walks through small things
  for (const c of colliders) {
    if (c.c) {
      const dx = p.x - c.x,
        dz = p.z - c.z,
        d = Math.hypot(dx, dz),
        m = c.r + r;
      if (d < m && d > 1e-5) {
        p.x = c.x + (dx / d) * m;
        p.z = c.z + (dz / d) * m;
      }
    } else {
      const cx = clamp(p.x, c.x0, c.x1),
        cz = clamp(p.z, c.z0, c.z1),
        dx = p.x - cx,
        dz = p.z - cz,
        d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) {
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          const l = p.x - c.x0,
            rr = c.x1 - p.x,
            f = p.z - c.z0,
            b = c.z1 - p.z,
            m = Math.min(l, rr, f, b);
          if (m === l) p.x = c.x0 - r;
          else if (m === rr) p.x = c.x1 + r;
          else if (m === f) p.z = c.z0 - r;
          else p.z = c.z1 + r;
        }
      }
    }
  }
  for (const c of crates) {
    if (!c.alive) continue;
    const dx = p.x - c.x,
      dz = p.z - c.z,
      d = Math.hypot(dx, dz),
      m = c.r + r;
    if (d < m && d > 1e-5) {
      p.x = c.x + (dx / d) * m;
      p.z = c.z + (dz / d) * m;
    }
  }
}
// A free spot for a robot to walk in from, near the edge of the plaza.
function spawnSpot(awayFrom) {
  for (let i = 0; i < 30; i++) {
    const side = Math.floor(Math.random() * 4),
      t = rand(-ARENA + 4, ARENA - 4),
      e = ARENA - 2;
    const p = new V3(side === 0 ? e : side === 1 ? -e : t, 0, side === 2 ? e : side === 3 ? -e : t);
    const q = p.clone();
    collideWorld(q, 0.8);
    if (q.distanceTo(p) < 0.01 && (!awayFrom || hdist(p, awayFrom) > 14)) return p;
  }
  return new V3(ARENA - 3, 0, 0);
}
