/* ---- sea life: a pod of bottlenose dolphins. Out on open water in a boat (or swimming well off the beach) one
   comes by now and then: three to five of them, 2.6 m long, built to a real one's proportions (the short beak, the
   rounded melon, the girth greatest a third of the way back, the narrow tail stock), dark grey along the back
   shading to pale grey on the flanks and near-white underneath, with the curved dorsal fin, the pectoral flippers
   and the flukes that beat up and down. With a boat under way they ride its bow wave and quarter, matching its
   speed (to about 45 km/h: faster and they drop back), breaking the surface to breathe and leaping clear in long
   arcs; with you stopped or swimming they circle round you. After a few minutes, or once you head in, they go.
   Medium and High only (two instanced draws while they are about) ---- */
const DOL = {
  on: false,
  t: 0,
  cool: 25,
  leave: false,
  list: [],
  body: null,
  fluke: null,
  snd: 0,
};
const DOL_TAIL = -1.32;
// the body's profile: radius by distance back from the tip of the beak (m), for a 2.46 m body to the fluke notch
const DOL_PROF = [
  [0, 0],
  [0.03, 0.022],
  [0.09, 0.04],
  [0.15, 0.052],
  [0.19, 0.075],
  [0.24, 0.12],
  [0.32, 0.17],
  [0.45, 0.22],
  [0.7, 0.285],
  [0.95, 0.315],
  [1.2, 0.305],
  [1.5, 0.255],
  [1.8, 0.175],
  [2.05, 0.11],
  [2.28, 0.068],
  [2.4, 0.05],
  [2.46, 0],
];
function DOL_r(s) {
  for (let i = 1; i < DOL_PROF.length; i++)
    if (s <= DOL_PROF[i][0]) {
      const a = DOL_PROF[i - 1],
        b = DOL_PROF[i];
      return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]);
    }
  return 0;
}
function DOL_geos() {
  const parts = [],
    M = () => new THREE.Matrix4(),
    mid = new THREE.Color(0x8a9298),
    dark = new THREE.Color(0x454d55);
  // the body: turned round its long axis, the beak forward (+z), then the tail stock squeezed flat at the sides
  const pts = DOL_PROF.map(([s, r]) => new THREE.Vector2(r, s));
  const body = new THREE.LatheGeometry(pts, 18).rotateX(-Math.PI / 2).translate(0, 0, 1.14);
  const P = body.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const s = 1.14 - P.getZ(i);
    // (the tail stock is narrow side to side but deep, a keel above and below, out to the flukes)
    if (s > 1.45) {
      const k = clamp((s - 1.45) / 0.85, 0, 1);
      P.setX(i, P.getX(i) * lerp(1, 0.45, k));
      P.setY(i, P.getY(i) * lerp(1, 1.75, k));
    }
    // the beak and the mouth line sit a little low under the melon
    if (s < 0.32) P.setY(i, P.getY(i) - 0.045 * (1 - s / 0.32));
  }
  body.computeVertexNormals();
  parts.push({ g: body, m: M(), c: mid });
  // the dorsal fin: tall and curved back, on the middle of the back
  const fin = new THREE.Shape();
  fin.moveTo(0.22, 0);
  fin.quadraticCurveTo(0.08, 0.12, -0.16, 0.3);
  fin.quadraticCurveTo(-0.13, 0.15, -0.24, 0);
  fin.lineTo(0.22, 0);
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.04, bevelEnabled: false, curveSegments: 6 })
    .translate(0, 0, -0.02)
    .rotateY(-Math.PI / 2);
  parts.push({ g: fg, m: M().makeTranslation(0, 0.27, -0.15), c: dark });
  // the pectoral flippers: low on the flanks behind the head, angled down and back
  const pec = new THREE.Shape();
  pec.moveTo(0, 0.06);
  pec.quadraticCurveTo(0.22, 0.05, 0.34, -0.03);
  pec.quadraticCurveTo(0.2, -0.04, 0, -0.06);
  pec.lineTo(0, 0.06);
  for (const sx of [-1, 1]) {
    const pg = new THREE.ExtrudeGeometry(pec, { depth: 0.025, bevelEnabled: false, curveSegments: 5 })
      .translate(0, 0, -0.012)
      .rotateX(Math.PI / 2);
    const m = M()
      .makeTranslation(sx * 0.2, -0.16, 0.52)
      .multiply(M().makeRotationY(sx > 0 ? 0.75 : Math.PI - 0.75))
      .multiply(M().makeRotationZ(-0.55));
    parts.push({ g: pg, m, c: mid });
  }
  // the eyes, just above the corner of the mouth
  const eye = new THREE.SphereGeometry(0.017, 6, 4);
  for (const sx of [-1, 1])
    parts.push({ g: eye, m: M().makeTranslation(sx * 0.138, 0.015, 0.86), c: new THREE.Color(0x101214) });
  const g = mergeParts(parts, true);
  // the colour: countershaded, as a real one is (a dark cape along the back, paler flanks, a near-white belly)
  const nb = body.attributes.position.count,
    Pg = g.attributes.position,
    C = g.attributes.color,
    cape = new THREE.Color(0x323a42),
    flank = new THREE.Color(0x7b858d),
    belly = new THREE.Color(0xe4e2dc),
    c = new THREE.Color();
  for (let i = 0; i < nb; i++) {
    const s = 1.14 - Pg.getZ(i),
      r = Math.max(0.02, DOL_r(s)),
      t = Pg.getY(i) / r;
    c.copy(flank).lerp(cape, sstep(-0.05, 0.55, t));
    c.lerp(belly, sstep(-0.25, -0.7, t));
    C.setXYZ(i, c.r, c.g, c.b);
  }
  // the flukes: wide, swept back, with the notch in the middle; hinged where they meet the tail stock
  const fl = new THREE.Shape();
  fl.moveTo(0, 0.02);
  fl.quadraticCurveTo(0.14, -0.02, 0.31, -0.19);
  fl.quadraticCurveTo(0.27, -0.26, 0.17, -0.22);
  fl.quadraticCurveTo(0.07, -0.17, 0, -0.21);
  fl.quadraticCurveTo(-0.07, -0.17, -0.17, -0.22);
  fl.quadraticCurveTo(-0.27, -0.26, -0.31, -0.19);
  fl.quadraticCurveTo(-0.14, -0.02, 0, 0.02);
  const flg = new THREE.ExtrudeGeometry(fl, { depth: 0.03, bevelEnabled: false, curveSegments: 6 })
    .translate(0, 0, -0.015)
    .rotateX(Math.PI / 2);
  const fc = new Float32Array(flg.attributes.position.count * 3);
  for (let i = 0; i < fc.length; i += 3) ((fc[i] = 0.3), (fc[i + 1] = 0.34), (fc[i + 2] = 0.38));
  flg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  return { body: g, fluke: flg };
}
function DOL_build() {
  const G = DOL_geos(),
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.02 });
  DOL.body = new THREE.InstancedMesh(G.body, mat, 5);
  DOL.fluke = new THREE.InstancedMesh(G.fluke, mat, 5);
  DOL.body.frustumCulled = DOL.fluke.frustumCulled = false;
  DOL.body.count = DOL.fluke.count = 0;
  scene.add(DOL.body, DOL.fluke);
}
// open water all round (well off any shore, pier or the island)
function DOL_open(x, z, r) {
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.283;
    if (!isWater(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
  }
  return isWater(x, z);
}
function DOL_spawn(me, fx, fz) {
  if (!DOL.body) DOL_build();
  const n = randi(3, 5),
    sx = -fz,
    sz = fx,
    side = Math.random() < 0.5 ? -1 : 1,
    ax = me.x + fx * 45 + sx * side * 35,
    az = me.z + fz * 45 + sz * side * 35;
  if (!DOL_open(ax, az, 25)) return false;
  DOL.list = [];
  const slots = [
    [3.2, 5],
    [-3.2, 4],
    [5.5, 0.5],
    [-5.5, -0.5],
    [0.8, 9],
  ];
  for (let i = 0; i < n; i++)
    DOL.list.push({
      x: ax + rand(-6, 6),
      z: az + rand(-6, 6),
      y: WATER_Y - 0.6,
      h: Math.atan2(me.x - ax, me.z - az),
      spd: 6,
      pitch: 0,
      roll: 0,
      ph: Math.random() * 6.28,
      beat: 0,
      jump: -1,
      vy: 0,
      breathe: rand(1, 4),
      leapT: rand(3, 8),
      slot: slots[i],
      k: 0.8 + i * 0.37,
      size: rand(0.9, 1.05),
    });
  DOL.on = true;
  DOL.t = 0;
  DOL.leave = false;
  DOL.snd = rand(2, 5);
  return true;
}
const DOL_O = new THREE.Object3D(),
  DOL_F = new THREE.Object3D();
DOL_O.add(DOL_F);
DOL_F.position.z = DOL_TAIL;
function DOL_update(dt) {
  if (STATE !== 'play') return;
  const me = playerXYZ(),
    boat = PL.veh && PL.veh.kind === 'boat' && PL.veh.driver === 'player' ? PL.veh : null,
    atSea = (boat || PL.swim) && !PL.indoor;
  if (!DOL.on) {
    if (!atSea || !Q().env) return;
    if ((DOL.cool -= dt) > 0) return;
    DOL.cool = 8;
    if (!DOL_open(me.x, me.z, 70)) return;
    // a pod now and then: not every time you put to sea
    if (Math.random() < 0.55) {
      const sp = boat ? Math.hypot(boat.vel.x, boat.vel.z) : 0,
        fx = sp > 1 ? boat.vel.x / sp : Math.sin(PL.h),
        fz = sp > 1 ? boat.vel.z / sp : Math.cos(PL.h);
      if (DOL_spawn(me, fx, fz)) DOL.cool = rand(150, 260);
    } else DOL.cool = rand(40, 90);
    return;
  }
  DOL.t += dt;
  if (!DOL.leave && (DOL.t > 170 || !atSea || !Q().env)) DOL.leave = true;
  const bs = boat ? Math.hypot(boat.vel.x, boat.vel.z) : 0,
    bh = boat ? boat.h : 0,
    bfx = Math.sin(bh),
    bfz = Math.cos(bh);
  let far = 0;
  for (let i = 0; i < DOL.list.length; i++) {
    const d = DOL.list[i],
      dx0 = d.x - me.x,
      dz0 = d.z - me.z,
      dist = Math.hypot(dx0, dz0);
    // where to, and how fast
    let tx, tz, want;
    if (DOL.leave) {
      tx = d.x + (dx0 / (dist || 1)) * 50;
      tz = d.z + (dz0 / (dist || 1)) * 50;
      want = 8;
      if (dist > 220) far++;
    } else if (boat && bs > 2.5) {
      // riding the bow wave and the quarter: each to its own place round the boat, at the boat's speed
      const [l, a] = d.slot;
      tx = boat.pos.x + bfx * a + bfz * l;
      tz = boat.pos.z + bfz * a - bfx * l;
      const off = Math.hypot(tx - d.x, tz - d.z);
      want = Math.min(12.5, bs + clamp(off * 0.6, -3, 5));
    } else {
      // milling round you, now and then cutting across
      const a = DOL.t * 0.11 + d.k * 1.9,
        R = 13 + 5 * Math.sin(DOL.t * 0.07 + d.k);
      tx = me.x + Math.cos(a) * R;
      tz = me.z + Math.sin(a) * R;
      want = 3.2;
    }
    // steer: the shore and the shallows turned away from
    let wh = Math.atan2(tx - d.x, tz - d.z);
    if (!isWater(d.x + Math.sin(d.h) * 8, d.z + Math.cos(d.h) * 8)) wh = d.h + 1.4;
    const dh = wrapA(wh - d.h),
      turn = clamp(dh, -1.7 * dt, 1.7 * dt);
    d.h += turn;
    d.roll += (clamp(-dh * 0.9, -0.5, 0.5) - d.roll) * Math.min(1, dt * 3);
    d.spd += clamp(want - d.spd, -4 * dt, 4 * dt);
    d.x += Math.sin(d.h) * d.spd * dt;
    d.z += Math.cos(d.h) * d.spd * dt;
    // up and down: just under the surface, up to breathe now and then, and at speed a leap clear out of it
    let pitch = 0;
    if (d.jump >= 0) {
      d.jump += dt;
      d.vy -= 9.8 * dt;
      d.y += d.vy * dt;
      pitch = Math.atan2(d.vy, Math.max(3, d.spd));
      if (d.y < WATER_Y - 0.35 && d.vy < 0) {
        d.jump = -1;
        DOL_splash(d, me, true);
      }
    } else {
      d.ph += dt * (1.1 + d.spd * 0.12);
      d.breathe -= dt;
      d.leapT -= dt;
      let ty = WATER_Y - 0.62 + Math.sin(d.ph) * 0.12;
      if (d.breathe < 0.9) {
        // a roll up to breathe: the blowhole, the back and the fin through the surface, then down again
        ty = WATER_Y - 0.12 - Math.sin((d.breathe / 0.9) * Math.PI) * 0.06;
        if (d.breathe < 0) d.breathe = rand(2.5, 6);
      }
      const vy = (ty - d.y) * 3;
      d.y += vy * dt;
      pitch = clamp(Math.atan2(vy, Math.max(2, d.spd)), -0.35, 0.35);
      if (d.leapT <= 0) {
        d.leapT = rand(4, 9);
        // they leap when going fast, as they do riding a bow wave; slower, now and then
        if (!DOL.leave && (d.spd > 6.5 || Math.random() < 0.3)) {
          d.jump = 0;
          d.vy = d.spd > 6.5 ? rand(4.6, 5.6) : rand(3.6, 4.4);
          d.y = WATER_Y - 0.3;
          DOL_splash(d, me, false);
        }
      }
    }
    d.pitch += (pitch - d.pitch) * Math.min(1, dt * (d.jump >= 0 ? 10 : 4));
    // the flukes: a stroke up and down, quicker the faster it swims (held nearly still in the air)
    d.beat += dt * (d.jump >= 0 ? 2 : 4 + d.spd * 0.9);
    DOL_O.position.set(d.x, d.y, d.z);
    DOL_O.rotation.set(-d.pitch, d.h, d.roll * 0.5, 'YXZ');
    DOL_O.scale.setScalar(d.size);
    DOL_F.rotation.x = Math.sin(d.beat) * (d.jump >= 0 ? 0.08 : 0.38);
    DOL_O.updateMatrixWorld(true);
    DOL.body.setMatrixAt(i, DOL_O.matrixWorld);
    DOL.fluke.setMatrixAt(i, DOL_F.matrixWorld);
  }
  DOL.body.count = DOL.fluke.count = DOL.list.length;
  DOL.body.instanceMatrix.needsUpdate = DOL.fluke.instanceMatrix.needsUpdate = true;
  // their whistles and clicks, close by
  if ((DOL.snd -= dt) <= 0) {
    DOL.snd = rand(2.5, 6);
    const d = DOL.list[randi(0, DOL.list.length - 1)];
    if (d && !DOL.leave) sfx('dolphin', Math.hypot(d.x - me.x, d.z - me.z));
  }
  if (DOL.leave && far >= DOL.list.length) DOL_end();
}
// breaking out of the water, or back into it: a burst of spray, a ring of foam, and the slap of it
function DOL_splash(d, me, back) {
  const x = d.x,
    z = d.z;
  emit('spray', x, WATER_Y + 0.05, z, Math.sin(d.h) * 1.5, back ? 3 : 2, Math.cos(d.h) * 1.5, back ? 9 : 6);
  if (typeof VH_wakeAdd === 'function')
    VH_wakeAdd(x, z, Math.sin(d.h), Math.cos(d.h), 0, 0, 1.4, 2.2, 1.2, 2.5, 0.8);
  if (back) sfx('splash', Math.hypot(x - me.x, z - me.z) + 25);
}
function DOL_end() {
  DOL.on = false;
  DOL.list = [];
  if (DOL.body) DOL.body.count = DOL.fluke.count = 0;
}
