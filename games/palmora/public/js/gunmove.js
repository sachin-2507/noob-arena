/* PALMORA: how guns move. A shot throws the gun back and its muzzle up and round, on springs that are different for
   each: a pistol flips in the hands, a rifle shoves and chatters, a shotgun or the long rifle rocks you back on your
   heels. It has weight as well: it trails a little behind a quick turn, swings with your stride and stirs with your
   breath. An empty magazine drops to the ground and a fresh one comes from the belt. A gun let go falls out of the
   hand, turning over, and lies where it comes to rest */
const GMV = { t: 0, list: [] };

/* ---- recoil ---- */
// how far each goes at a shot: back (m), muzzle up, aside and over (radians); how quick it is about it (a second),
// how soon it settles, and how far it rocks the shoulders
const RCL_K = {
  pistol: [0.036, 0.2, 0.03, 0.07, 3.3, 0.72, 0.022],
  smg: [0.013, 0.032, 0.02, 0.022, 5, 0.62, 0.012],
  shotgun: [0.062, 0.17, 0.035, 0.06, 2.5, 0.7, 0.085],
  rifle: [0.02, 0.042, 0.018, 0.022, 4.4, 0.64, 0.02],
  sniper: [0.075, 0.13, 0.03, 0.05, 2.1, 0.74, 0.1],
  launcher: [0.06, 0.09, 0.03, 0.05, 1.7, 0.8, 0.07],
  minigun: [0.009, 0.012, 0.014, 0.012, 6, 0.5, 0.014],
  flamer: [0.004, 0.006, 0.006, 0.006, 4, 0.6, 0.004],
};
const RCL = {
  z: 0, // back, up, aside, over, the shoulders; and how fast each is going
  u: 0,
  s: 0,
  o: 0,
  b: 0,
  v: { z: 0, u: 0, s: 0, o: 0, b: 0 },
  k: RCL_K.pistol,
  ah: null, // the aim last frame: which way, how high; and the body's heading
  ap: 0,
  bh: 0,
  lx: 0, // how far the muzzle trails behind
  ly: 0,
  sw: 0, // the stride's swing
  side: 1,
};
function RCL_shot(id) {
  const k = (RCL.k = RCL_K[id] || RCL_K.pistol),
    // (what to start a spring at for it to go that far: see RCL_tick)
    f = k[4] * 6.283 * 2.2,
    v = RCL.v;
  // (mostly to the same side, as a hand gives one way before the other)
  RCL.side = Math.random() < 0.7 ? RCL.side : -RCL.side;
  v.z += k[0] * f * rand(0.85, 1.1);
  v.u += k[1] * f * rand(0.8, 1.15);
  v.s += k[2] * f * RCL.side * rand(0.3, 1.2);
  v.o += k[3] * f * RCL.side * rand(0.4, 1.2);
  v.b += k[6] * f * rand(0.85, 1.1);
}
function RCL_tick(dt) {
  const k = RCL.k,
    w = k[4] * 6.283,
    c = 2 * k[5] * w,
    n = Math.min(12, Math.ceil(dt * 120)),
    h = Math.min(dt, 0.1) / n,
    v = RCL.v;
  for (let i = 0; i < n; i++)
    for (const a in v) {
      // (the shoulders are heavier, and slower)
      const g = a === 'b' ? 0.62 : 1;
      v[a] += (-RCL[a] * w * w * g * g - v[a] * c * g) * h;
      RCL[a] += v[a] * h;
    }
  RCL.z = Math.min(RCL.z, k[0] * 1.8);
  const P = PL.P;
  if (P) P.rk = -RCL.b;
  // which way the gun is turning: with the aim when it is up, with the body when it is not
  camera.getWorldDirection(GMV_a);
  const ah = Math.atan2(GMV_a.x, GMV_a.z),
    ap = Math.asin(clamp(GMV_a.y, -1, 1)),
    r = WPN.raise || 0;
  if (RCL.ah === null || dt <= 0) ((RCL.ah = ah), (RCL.ap = ap), (RCL.bh = PL.h));
  else {
    const m = WPN.cur && WPN_DEFS[WPN.cur].long ? 1 : 0.7,
      yr = lerp(wrapA(PL.h - RCL.bh), wrapA(ah - RCL.ah), r) / dt,
      pr = ((ap - RCL.ap) / dt) * r,
      lim = lerp(0.16, 0.05, r);
    RCL.lx = damp(RCL.lx, clamp(-yr * 0.022 * m, -lim, lim), 9, dt);
    RCL.ly = damp(RCL.ly, clamp(-pr * 0.02 * m, -lim, lim), 9, dt);
    RCL.ah = ah;
    RCL.ap = ap;
    RCL.bh = PL.h;
  }
  const spd = PL.state === 'foot' ? Math.hypot(PL.vx, PL.vz) : 0;
  RCL.sw = damp(RCL.sw, clamp(spd / 6, 0, 1), 6, dt);
}
/* all of it on a gun held at I.G and pointing down I.D (weapons.js WPN_pose; the spine's space: +x is to the left).
   Returns how far it is rolled over */
function RCL_apply(P, long) {
  const I = WPN_IK,
    r = WPN.raise || 0,
    a = RCL.sw * (1 - 0.72 * r),
    ph = P.ph || 0,
    t = GMV.t;
  I.G.addScaledVector(I.D, -RCL.z);
  I.D.y += RCL.u + RCL.ly + Math.cos(ph * 2) * 0.035 * a + Math.sin(t * 1.7) * 0.004;
  I.D.x += RCL.s + RCL.lx + Math.sin(ph) * (long ? 0.07 : 0.03) * a + Math.sin(t * 1.13) * 0.003;
  I.D.normalize();
  I.G.x += RCL.lx * 0.12 + Math.sin(ph) * 0.016 * a;
  I.G.y += RCL.u * 0.05 + Math.cos(ph * 2) * 0.011 * a;
  return RCL.o + RCL.lx * 0.5;
}
// anyone else's shot, s seconds ago: 0, up to 1 in a twentieth of a second, and away
function RCL_pulse(P) {
  const x = (GMV.t - (P.shotT === undefined ? -9 : P.shotT)) / 0.05;
  return x > 0 && x < 9 ? x * Math.exp(1 - x) : 0;
}
// someone else has fired the gun m: it kicks (their pose reads P.shotT) and throws out its spent case
function RCL_other(p, m, y) {
  p.P.shotT = GMV.t;
  const e = m.matrixWorld.elements;
  if (d2(e[12], e[14], camera.position.x, camera.position.z) > 30 * 30) return;
  FX_spawn(FX_KIND.brass, e[12] + e[4] * 0.05, e[13] + e[5] * 0.05, e[14] + e[6] * 0.05, -e[0] * 2, 2.2, -e[2] * 2)
    .gy = (y || 0) + 0.02; // prettier-ignore
}

/* ---- things that fall ----
   A box round the shape, its weight at the middle, dropped with whatever speed and spin it had: each corner that
   meets the ground is stopped there and dragged by it, which is all it takes to bounce, topple flat and slide */
const GMV_a = new V3(),
  GMV_b = new V3(),
  GMV_c = new V3(),
  GMV_d = new V3(),
  GMV_n = new V3(),
  GMV_q = new THREE.Quaternion(),
  GMV_qi = new THREE.Quaternion();
const GMV_G = 11.5; // (as for people: ragdoll.js)
// from: what it was held in place by (its place in the world is taken from there). o: vx, vy, vz, spin, life
function GMV_drop(geo, mat, from, o = {}) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const m = new THREE.Mesh(geo, mat);
  from.updateWorldMatrix(true, false);
  from.matrixWorld.decompose(m.position, m.quaternion, m.scale);
  if (!isFinite(m.position.x + m.quaternion.x)) return null;
  const B = geo.boundingBox,
    s = m.scale.x,
    c = B.getCenter(new V3()).multiplyScalar(s),
    e = B.getSize(new V3()).multiplyScalar(s * 0.5);
  // (a corner of the box is mostly air: a little inside it)
  const at = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) at.push(new V3(x * e.x * 0.96, y * e.y * 0.8, z * e.z * 0.96));
  const sp = o.spin === undefined ? 3 : o.spin,
    ii = (a, b) => 3 / (a * a + b * b + 0.0004); // one over its resistance to being turned, for each kilo
  const b = {
    m,
    c,
    at,
    x: c.clone().applyQuaternion(m.quaternion).add(m.position),
    v: new V3(o.vx || 0, o.vy || 0, o.vz || 0),
    w: new V3(rand(-sp, sp), rand(-sp, sp) * 0.6, rand(-sp, sp)),
    ii: new V3(ii(e.y, e.z), ii(e.x, e.z), ii(e.x, e.y)),
    life: o.life || 14,
    still: 0,
    rest: false,
    snd: o.snd || 'clink',
    hits: 0,
    floor: PL.indoor ? PL.y : null,
    own: false, // (true: something else says when it goes, weapons.js PICK)
  };
  m.castShadow = true;
  scene.add(m);
  // (the oldest goes when there are too many)
  const most = MOBILE ? 6 : 14;
  const loose = GMV.list.filter((q) => !q.own);
  if (loose.length >= most) loose[0].life = 0;
  GMV.list.push(b);
  return b;
}
function GMV_turn(b, d, out) {
  // a push d (turning force) as a change of spin, about its own axes
  GMV_qi.copy(b.m.quaternion).invert();
  return out.copy(d).applyQuaternion(GMV_qi).multiply(b.ii).applyQuaternion(b.m.quaternion);
}
function GMV_step(b, h) {
  const q = b.m.quaternion;
  b.v.y -= GMV_G * h;
  b.x.addScaledVector(b.v, h);
  const w = b.w.length();
  if (w > 30) b.w.multiplyScalar(30 / w);
  if (w > 1e-4) q.premultiply(GMV_q.setFromAxisAngle(GMV_a.copy(b.w).multiplyScalar(1 / w), Math.min(w, 30) * h)).normalize(); // prettier-ignore
  let deep = 0,
    down = 0;
  for (const p of b.at) {
    const r = GMV_b.copy(p).applyQuaternion(q),
      y = b.x.y + r.y,
      g = b.floor !== null ? b.floor : b.gy;
    if (y >= g) continue;
    down++;
    deep = Math.max(deep, g - y);
    // how fast that corner is going
    const u = GMV_c.crossVectors(b.w, r).add(b.v);
    if (u.y >= 0) continue;
    if (u.y < -1 && b.hits < 3) {
      b.hits++;
      sfx(b.snd, b.x.distanceTo(camera.position));
    }
    const push = (nx, ny, nz, want) => {
      GMV_n.set(nx, ny, nz);
      GMV_a.crossVectors(r, GMV_n);
      const k = 1 + GMV_turn(b, GMV_a, GMV_d).cross(r).dot(GMV_n),
        j = want / k;
      return j;
    };
    const give = (nx, ny, nz, j) => {
      GMV_n.set(nx, ny, nz).multiplyScalar(j);
      b.v.add(GMV_n);
      GMV_a.crossVectors(r, GMV_n);
      b.w.add(GMV_turn(b, GMV_a, GMV_d));
    };
    const ux = u.x,
      uz = u.z,
      j = push(0, 1, 0, -u.y * (u.y < -0.7 ? 1.28 : 1));
    give(0, 1, 0, j);
    const s = Math.hypot(ux, uz);
    if (s > 1e-3) {
      const f = Math.min(push(-ux / s, 0, -uz / s, s), j * 0.55);
      give(-ux / s, 0, -uz / s, f);
    }
  }
  if (deep) b.x.y += deep * 0.5;
  if (down) b.w.multiplyScalar(Math.exp(-(down > 2 ? 14 : 3) * h));
  return down;
}
function GMV_tick(dt) {
  GMV.t += dt;
  RCL_tick(dt);
  // the dead let go of what they had in their hand
  for (const p of PEDS) if (p.dead && !p.fell && p.gun && p.gun.visible) GMV_let(p, p.gun);
  let gone = false;
  for (const b of GMV.list) {
    if (!b.own && (b.life -= dt) <= 0) {
      if (b.m.parent) b.m.parent.remove(b.m);
      gone = b.gone = true;
      continue;
    }
    if (b.rest) continue;
    b.gy = groundAt(b.x.x, b.x.z, b.x.y + 0.3);
    const n = Math.min(6, Math.ceil(dt / 0.0085));
    let down = 0;
    for (let i = 0; i < n; i++) down = GMV_step(b, Math.min(dt, 0.05) / n);
    // off a wall
    GMV_a.copy(b.x);
    const hit = b.floor === null && collideCircle(GMV_a, 0.08, b.x.y, 0.1);
    if (hit) {
      b.x.x = GMV_a.x;
      b.x.z = GMV_a.z;
      const k = b.v.x * hit.nx + b.v.z * hit.nz;
      if (k < 0) ((b.v.x -= 1.3 * k * hit.nx), (b.v.z -= 1.3 * k * hit.nz));
    }
    if (b.floor === null && isWater(b.x.x, b.x.z) && b.x.y < WATER_Y) {
      emit('spray', b.x.x, WATER_Y, b.x.z, 0, 1.2, 0, 3);
      b.own = false;
      b.sunk = true;
      b.life = 0;
    }
    // (lying on two or three corners it can tremble for ever: slow for a quarter of a second is enough, if it is flat)
    const slow = down && b.v.lengthSq() < 0.12 && b.w.lengthSq() < 2.5;
    b.still = slow ? b.still + dt : Math.max(0, b.still - dt);
    if (b.still > 0.25) b.rest = true;
    b.m.position.copy(GMV_a.copy(b.c).applyQuaternion(b.m.quaternion).negate().add(b.x));
  }
  if (gone) GMV.list = GMV.list.filter((b) => !b.gone);
}
// someone lets go of a gun: it falls from where it was in their hand, with the speed they had
function GMV_let(p, m) {
  const r = p.P.rag;
  p.fell = GMV_drop(m.geometry, WPN_MAT, m, {
    vx: (r ? r.vx : 0) * 0.7 + rand(-0.6, 0.6),
    vy: rand(0.2, 1.1),
    vz: (r ? r.vz : 0) * 0.7 + rand(-0.6, 0.6),
    spin: 5,
    life: 40,
    snd: 'gundrop',
  });
  m.visible = false;
}
// and so do you, when you go down for good
function GMV_mine() {
  const m = WPN.mesh;
  if (!m || !m.visible || !WPN.cur || WPN_DEFS[WPN.cur].thrown) return;
  GMV_drop(GUN_whole(WPN.cur), WPN_MAT, m, {
    vx: (PL.vx || 0) * 0.6 + rand(-0.6, 0.6),
    vy: rand(0.3, 1.2),
    vz: (PL.vz || 0) * 0.6 + rand(-0.6, 0.6),
    spin: 5,
    life: 20,
    snd: 'gundrop',
  });
  m.visible = false;
}

/* ---- loading: the empty magazine falls, and each sound comes as the hand does it ---- */
const RLD = { q: 1, out: false, empty: false };
function RLD_step(id, u, q) {
  const was = RLD.q,
    at = (k) => was < k && q >= k;
  RLD.q = q;
  if (u.shell) {
    for (let i = 0; i < 4; i++) if (at(0.06 + (0.76 * (i + 0.58)) / 4)) sfx('shellin');
    if (at(0.88)) sfx('rack');
    return;
  }
  if (WPN_DEFS[id].launcher) {
    if (at(0.62)) sfx('magout');
    if (at(0.83)) sfx('magin');
    return;
  }
  if (at(0.16)) sfx('magout');
  if (at(0.73)) sfx('magin');
  if (at(0.89) && RLD.empty) sfx('rack');
  // (a belt box or a fuel tank is not thrown away)
  if (!u.mag || id === 'minigun' || id === 'flamer') return;
  if (q >= 0.235 && !RLD.out) {
    RLD.out = true;
    GMV_drop(u.mag.geometry, WPN_MAT, u.mag, {
      vx: (PL.vx || 0) * 0.8 + rand(-0.3, 0.3),
      vy: -0.6,
      vz: (PL.vz || 0) * 0.8 + rand(-0.3, 0.3),
      spin: 4,
      life: 14,
      snd: 'magdrop',
    });
  }
  u.mag.visible = q < 0.235 || q > 0.43;
}
