/* Palmora: birds. Feral pigeons on the pavements and in the park, in little flocks that walk about bobbing and
   pecking, and burst up all together, wings clattering, when you come too close, a car comes by or a gun goes
   off; then away down the street and up over the roofs. Herring gulls over the beach and the water, circling on
   long stiff wings, a few beats and then a long glide, banked into the turn. Each kind is two instanced meshes
   (the bodies, and the wings: a right and a mirrored left one per bird), so the whole sky costs four draws at
   most, and none at night, when they roost */
'use strict';

const BRD = { built: false, pig: [], gull: [], next: 1.5, gNext: 1 };
const BRD_PIG_N = () => (Q().env ? 28 : 14),
  BRD_GULL_N = () => (Q().env ? 8 : 4);
// shoulder joints on the body, where each wing hinges
const BRD_SH = { pig: [0.045, 0.17, 0.03], gull: [0.06, 0.03, 0.02] };

/* ---- the models: built to a real bird's sizes (a pigeon about 32 cm long, wings 65 cm across; a herring gull
   60 cm long, wings 1.4 m across) ---- */
function BRD_pigeonGeo() {
  const B = VH_geo();
  // body: blue-grey, tail low and chest up
  VH_ell(B, 0x7f8895, 0.085, 0.085, 0.15, 0, 0.14, 0, -0.35, 0, 0, 10);
  // the neck, with its green and purple sheen, and the darker head
  VH_ell(B, 0x5e7f73, 0.062, 0.07, 0.06, 0, 0.2, 0.085, 0, 0, 0, 8);
  VH_ell(B, 0x7a5f86, 0.05, 0.04, 0.03, 0, 0.19, 0.11, 0, 0, 0, 6);
  VH_ell(B, 0x6a7280, 0.042, 0.044, 0.05, 0, 0.255, 0.125, 0, 0, 0, 8);
  // the beak, with the white cere at its root, and the orange eyes
  VH_cyl(B, 0x2b2b2b, 0.003, 0.009, 0.032, 0, 0.25, 0.185, Math.PI / 2, 0, 0, 5);
  VH_ell(B, 0xe6e2dc, 0.011, 0.008, 0.012, 0, 0.258, 0.168, 0, 0, 0, 5);
  for (const s of [-1, 1]) VH_ell(B, 0xd9772b, 0.009, 0.009, 0.009, s * 0.034, 0.265, 0.142, 0, 0, 0, 5);
  // the folded wings on the back, paler, with the two black bars across them
  for (const s of [-1, 1]) {
    VH_ell(B, 0x939cab, 0.05, 0.048, 0.13, s * 0.06, 0.16, -0.03, -0.2, 0, 0, 8);
    for (const z of [-0.02, -0.065]) VH_box(B, 0x2c3035, 0.006, 0.014, 0.05, s * 0.106, 0.158, z, -0.2, 0, 0);
  }
  // the tail, with its dark band at the end
  VH_box(B, 0x5f6672, 0.075, 0.014, 0.12, 0, 0.12, -0.17, 0.18, 0, 0);
  VH_box(B, 0x262a2e, 0.077, 0.016, 0.03, 0, 0.105, -0.225, 0.18, 0, 0);
  // pink legs and feet
  for (const s of [-1, 1]) {
    VH_cyl(B, 0xc7656e, 0.006, 0.006, 0.07, s * 0.025, 0.035, 0.015, 0, 0, 0, 5);
    VH_box(B, 0xc7656e, 0.02, 0.006, 0.045, s * 0.025, 0.003, 0.03);
  }
  return VH_build(B);
}
function BRD_pigeonWing() {
  // the right wing spread, from the shoulder out: grey, with the dark flight feathers at the tip and the bars
  const B = VH_geo();
  VH_box(B, 0x939cab, 0.2, 0.012, 0.13, 0.1, 0, 0);
  VH_box(B, 0x7f8895, 0.1, 0.01, 0.11, 0.24, 0, -0.01, 0, 0.08, 0);
  VH_box(B, 0x3e434a, 0.06, 0.009, 0.09, 0.32, 0, -0.02, 0, 0.16, 0);
  for (const z of [-0.02, -0.05]) VH_box(B, 0x2c3035, 0.1, 0.014, 0.012, 0.1, 0, z);
  return VH_build(B);
}
function BRD_gullGeo() {
  const B = VH_geo();
  // white body and head, a grey back, a pale tail; the yellow beak with its red spot; a pale eye
  VH_ell(B, 0xf3f3f1, 0.085, 0.085, 0.25, 0, 0, 0, 0, 0, 0, 10);
  VH_ell(B, 0xaab3bb, 0.075, 0.03, 0.16, 0, 0.055, -0.02, 0, 0, 0, 8);
  VH_ell(B, 0xf6f6f4, 0.058, 0.058, 0.07, 0, 0.045, 0.23, 0, 0, 0, 8);
  VH_box(B, 0xf0c12c, 0.022, 0.026, 0.075, 0, 0.035, 0.32);
  VH_box(B, 0xd8342b, 0.024, 0.01, 0.014, 0, 0.022, 0.335);
  for (const s of [-1, 1]) VH_ell(B, 0xe8d36a, 0.009, 0.009, 0.009, s * 0.045, 0.06, 0.26, 0, 0, 0, 5);
  VH_box(B, 0xf1f1ef, 0.12, 0.014, 0.12, 0, 0.0, -0.3);
  // feet tucked up under the tail
  for (const s of [-1, 1]) VH_box(B, 0xe7a7a0, 0.02, 0.012, 0.06, s * 0.03, -0.07, -0.2);
  return VH_build(B);
}
function BRD_gullWing() {
  // long and narrow: grey, the outer part swept back, black tips with a white spot
  const B = VH_geo();
  VH_box(B, 0xaab3bb, 0.4, 0.014, 0.19, 0.2, 0, 0);
  VH_box(B, 0xf3f3f1, 0.4, 0.015, 0.025, 0.2, 0, -0.1);
  VH_box(B, 0xaab3bb, 0.22, 0.012, 0.13, 0.5, 0, -0.04, 0, 0.12, 0);
  VH_box(B, 0x16181a, 0.12, 0.012, 0.11, 0.66, 0, -0.065, 0, 0.18, 0);
  VH_box(B, 0xf3f3f1, 0.03, 0.013, 0.03, 0.68, 0, -0.07, 0, 0.18, 0);
  return VH_build(B);
}
function BRD_build() {
  BRD.built = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    wmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const mk = (geo, m, n) => {
    const im = new THREE.InstancedMesh(geo, m, n);
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
    return im;
  };
  BRD.pigB = mk(BRD_pigeonGeo(), mat, BRD_PIG_N());
  BRD.pigW = mk(BRD_pigeonWing(), wmat, BRD_PIG_N() * 2);
  BRD.gulB = mk(BRD_gullGeo(), mat, BRD_GULL_N());
  BRD.gulW = mk(BRD_gullWing(), wmat, BRD_GULL_N() * 2);
}

/* ---- where they are ---- */
// a spot on a pavement (or the park's grass) near (x, z), clear of the junctions and of anything standing there
function BRD_pavement(x, z) {
  if (!inCity(x, z)) return null;
  const i = clamp(Math.round((x + 720) / SPC), 0, NX - 1),
    j = clamp(Math.round((z + 720) / SPC), 0, NZ - 1),
    dx = x - RX[i],
    dz = z - RZ[j];
  const bi = clamp(Math.floor((x + 720) / SPC), 0, NX - 2),
    bj = clamp(Math.floor((z + 720) / SPC), 0, NZ - 2),
    zone = zoneOf(bi, bj);
  if (zone === 'industrial' || zone === 'airport') return null;
  let px = x,
    pz = z,
    rc = null, // the middle of the street beside it (an x for a street along z, a z for one along x)
    along = 0; // the street's direction: 0 runs along z, 1 along x
  if (zone === 'park' && Math.abs(dx) > 14 && Math.abs(dz) > 14) {
    // on the grass
  } else if (Math.abs(dx) < Math.abs(dz)) {
    if (Math.abs(dz) < 14) return null;
    px = RX[i] + Math.sign(dx || 1) * (HW + SWK / 2);
    rc = RX[i];
  } else {
    if (Math.abs(dx) < 14) return null;
    pz = RZ[j] + Math.sign(dz || 1) * (HW + SWK / 2);
    rc = RZ[j];
    along = 1;
  }
  for (const c of colsNear(px - 1.5, pz - 1.5, px + 1.5, pz + 1.5))
    if (
      (c.y0 || 0) < 1 &&
      (c.r
        ? d2(px, pz, c.cx, c.cz) < (c.r + 1.2) ** 2
        : px > c.x0 - 1.2 && px < c.x1 + 1.2 && pz > c.z0 - 1.2 && pz < c.z1 + 1.2)
    )
      return null;
  return { x: px, z: pz, along, rc };
}
function BRD_flock() {
  const me = playerXYZ();
  for (let k = 0; k < 10; k++) {
    const a = Math.random() * Math.PI * 2,
      r = rand(28, 65),
      s = BRD_pavement(me.x + Math.sin(a) * r, me.z + Math.cos(a) * r);
    if (!s || (r < 45 && TR_inView(s.x, s.z, 0.2))) continue;
    const n = randi(4, 8),
      free = BRD.pig.filter((b) => !b.on);
    if (free.length < n) return;
    for (let q = 0; q < n; q++) {
      const b = free[q],
        x = s.x + (s.along ? rand(-3, 3) : rand(-1.4, 1.4)),
        z = s.z + (s.along ? rand(-1.4, 1.4) : rand(-3, 3));
      Object.assign(b, { on: true, x, z, y: groundAt(x, z), h: rand(0, 6.283), st: 'walk', t: rand(0.5, 3) });
      Object.assign(b, {
        fx: s.x,
        fz: s.z,
        along: s.along,
        pitch: 0,
        roll: 0,
        flap: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        wait: 0,
      });
      b.flock = s;
    }
    s.scared = false;
    return;
  }
}
// the gulls' patch of sky: over the water, or over the beach
function BRD_gullSpot() {
  const me = playerXYZ();
  for (let k = 0; k < 8; k++) {
    const a = Math.random() * Math.PI * 2,
      r = rand(50, 220),
      x = me.x + Math.sin(a) * r,
      z = me.z + Math.cos(a) * r;
    const bi = clamp(Math.floor((x + 720) / SPC), 0, NX - 2),
      bj = clamp(Math.floor((z + 720) / SPC), 0, NZ - 2);
    if (!isLandXZ(x, z) || (inCity(x, z) && zoneOf(bi, bj) === 'beach')) return { x, z };
  }
  return null;
}

// a wall, a bench, a bin: anything standing on the ground there
function BRD_blocked(x, z) {
  for (const c of colsNear(x, z, x, z))
    if (
      (c.y0 || 0) < 0.5 &&
      (c.r ? d2(x, z, c.cx, c.cz) < c.r * c.r : x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1)
    )
      return true;
  return false;
}
// something frightening at (x, z): every flock within r of it takes off (a shot, a blast)
function BRD_scare(x, z, r) {
  for (const b of BRD.pig)
    if (b.on && b.st !== 'fly' && d2(b.x, b.z, x, z) < r * r) BRD_takeOff(b.flock, x, z);
}
function BRD_takeOff(f, tx, tz) {
  if (f.scared) return;
  f.scared = true;
  // away along the street, the way away from the trouble (the street is the open way out); a little spread
  let ax = f.along ? 1 : 0,
    az = f.along ? 0 : 1;
  if ((f.x - tx) * ax + (f.z - tz) * az < 0) {
    ax = -ax;
    az = -az;
  }
  const me = playerXYZ();
  sfx('flap', Math.hypot(f.x - me.x, f.z - me.z));
  for (const b of BRD.pig) {
    if (!b.on || b.flock !== f) continue;
    b.st = 'fly';
    b.t = 0;
    b.wait = rand(0, 0.3);
    b.h = Math.atan2(ax, az) + rand(-0.12, 0.12);
    // up the middle of the street, spread across it (between the buildings there is nowhere else to go)
    b.lane = f.rc === null ? null : f.rc + rand(-4.5, 4.5);
    b.vy = rand(2.6, 3.6);
    b.sp = rand(1, 2);
    b.top = rand(5, 9) + rand(0, 1) * 25; // some up over the roofs
  }
}

/* ---- each frame ---- */
const BRD_M = new THREE.Matrix4(),
  BRD_W = new THREE.Matrix4(),
  BRD_T = new THREE.Matrix4(),
  BRD_Q = new THREE.Quaternion(),
  BRD_E = new THREE.Euler(0, 0, 0, 'YXZ'),
  BRD_P = new THREE.Vector3(),
  BRD_S = new THREE.Vector3(1, 1, 1),
  BRD_SL = new THREE.Vector3(-1, 1, 1);
function BRD_update(dt) {
  if (
    !BRD.built &&
    !LAZY_run(() => {
      BRD.pig = Array.from({ length: BRD_PIG_N() }, () => ({ on: false }));
      BRD.gull = Array.from({ length: BRD_GULL_N() }, () => ({ on: false }));
      BRD_build();
    })
  )
    return;
  const me = playerXYZ(),
    day = S.time > 6.3 && S.time < 19.6,
    calm = WEATHER.wet < 0.6 && !PL.indoor;
  const fast = PL.veh && PL.veh.speed > 16;
  // new flocks now and then, by day, not in a downpour, and not when you are going too fast to see them
  if ((BRD.next -= dt) <= 0) {
    BRD.next = rand(2.5, 5);
    if (day && calm && !fast && BRD.pig.filter((b) => b.on).length <= BRD.pig.length - 8) BRD_flock();
  }
  if ((BRD.gNext -= dt) <= 0) {
    BRD.gNext = rand(2, 4);
    const free = BRD.gull.find((g) => !g.on);
    if (day && calm && free) {
      const s = BRD_gullSpot();
      if (s) {
        Object.assign(free, {
          on: true,
          cx: s.x,
          cz: s.z,
          r: rand(18, 45),
          a: rand(0, 6.283),
          dir: Math.random() < 0.5 ? -1 : 1,
        });
        Object.assign(free, {
          alt: rand(14, 32),
          sp: rand(7.5, 10),
          flapT: rand(0, 4),
          flap: 0,
          cry: rand(3, 12),
        });
      }
    }
  }
  // what makes the pigeons go: you close by (closer when you walk than when you run), any car or person on top
  // of them
  const pigs = BRD.pig;
  for (const b of pigs) {
    if (!b.on || b.st === 'fly' || b.flock.scared) continue;
    const f = b.flock,
      pr = PL.veh ? (PL.veh.speed > 2 ? 8 : 0) : Math.hypot(PL.vx, PL.vz) > 3.5 ? 6.5 : 3.2;
    if (pr && d2(b.x, b.z, me.x, me.z) < pr * pr) {
      BRD_takeOff(f, me.x, me.z);
      continue;
    }
    for (const v of VEHICLES)
      if (v.speed > 3 && d2(b.x, b.z, v.pos.x, v.pos.z) < 7 * 7) {
        BRD_takeOff(f, v.pos.x, v.pos.z);
        break;
      }
  }
  for (const p of PEDS) {
    if (p.state !== 'walk' && p.state !== 'flee' && p.state !== 'run') continue;
    for (const b of pigs)
      if (b.on && b.st !== 'fly' && !b.flock.scared && d2(b.x, b.z, p.x, p.z) < 1.4 * 1.4)
        BRD_takeOff(b.flock, p.x, p.z);
  }
  // the pigeons
  let nB = 0,
    nW = 0;
  for (const b of pigs) {
    if (!b.on) continue;
    const far = d2(b.x, b.z, me.x, me.z);
    if (far > 120 * 120 || (b.st === 'fly' && b.t > 16) || (!day && b.st !== 'fly')) {
      b.on = false;
      continue;
    }
    b.t -= b.st === 'fly' ? -dt : dt;
    let flapA = 0;
    if (b.st === 'fly') {
      if (b.wait > 0) b.wait -= dt;
      else {
        // a few hard beats to get up, then on up the street, climbing to the roofs, beating and gliding
        b.sp = Math.min(9, b.sp + dt * 6);
        const climb = b.y < groundAt(b.x, b.z) + b.top;
        b.vy += ((climb ? 3.2 : 0) - b.vy) * Math.min(1, dt * 2);
        b.x += Math.sin(b.h) * b.sp * dt;
        b.z += Math.cos(b.h) * b.sp * dt;
        if (b.lane !== null) {
          const k = Math.min(1, dt * 1.1);
          if (b.flock.along) b.z += (b.lane - b.z) * k;
          else b.x += (b.lane - b.x) * k;
        }
        b.y += b.vy * dt;
        b.pitch = -0.35 * clamp(b.vy / 3, -0.5, 1);
        const glide = b.t > 1.6 && Math.sin(b.t * 1.3) > 0.4;
        b.flap += dt * (b.t < 1.6 ? 11 : 8) * Math.PI * 2;
        flapA = glide ? 0.15 : 1.05;
      }
    } else {
      // on the ground: walking with the head bobbing, stopping to peck, standing; turning back to the flock
      const home = d2(b.x, b.z, b.fx, b.fz) > 4 * 4;
      if (b.t <= 0) {
        const r = Math.random();
        b.st = r < 0.45 ? 'walk' : r < 0.85 ? 'peck' : 'idle';
        b.t = b.st === 'peck' ? rand(0.5, 1.4) : rand(1, 3.5);
        if (home) b.h = Math.atan2(b.fx - b.x, b.fz - b.z) + rand(-0.5, 0.5);
        else if (b.st === 'walk') b.h += rand(-1.4, 1.4);
      }
      if (b.st === 'walk') {
        const nx = b.x + Math.sin(b.h) * 0.32 * dt,
          nz = b.z + Math.cos(b.h) * 0.32 * dt;
        if (!onRoad(nx, nz) && !BRD_blocked(nx, nz)) {
          b.x = nx;
          b.z = nz;
        } else b.h += Math.PI;
        b.pitch = 0.08 + Math.max(0, Math.sin(b.t * 18)) * 0.12;
      } else if (b.st === 'peck') b.pitch = Math.max(0, Math.sin(b.t * 9)) ** 0.5 * 0.65;
      else b.pitch *= Math.max(0, 1 - dt * 6);
      b.y = groundAt(b.x, b.z);
    }
    BRD_E.set(b.pitch, b.h, 0, 'YXZ');
    BRD_M.compose(BRD_P.set(b.x, b.y, b.z), BRD_Q.setFromEuler(BRD_E), BRD_S);
    BRD.pigB.setMatrixAt(nB++, BRD_M);
    if (b.st === 'fly' && b.wait <= 0) {
      const ang = Math.sin(b.flap) * flapA + (flapA < 0.5 ? 0.12 : 0.2);
      nW = BRD_wings(BRD.pigW, nW, BRD_SH.pig, ang);
    }
  }
  // the gulls
  let gB = 0,
    gW = 0;
  for (const g of BRD.gull) {
    if (!g.on) continue;
    if (d2(g.cx, g.cz, me.x, me.z) > 380 * 380 || !day) {
      g.on = false;
      continue;
    }
    g.a += (g.dir * g.sp * dt) / g.r;
    g.cx += dt * 0.8; // the wind carries the circle along
    const x = g.cx + Math.sin(g.a) * g.r,
      z = g.cz + Math.cos(g.a) * g.r,
      y = Math.max(groundAt(x, z), 0) + g.alt + Math.sin(g.a * 0.7) * 2;
    // the beats: a few, then a long glide on the wings held a little up
    g.flapT -= dt;
    if (g.flapT < -1.3) g.flapT = rand(3, 7);
    const beating = g.flapT < 0;
    g.flap += dt * 3.4 * Math.PI * 2;
    const ang = beating ? Math.sin(g.flap) * 0.55 + 0.1 : 0.1;
    if ((g.cry -= dt) <= 0) {
      g.cry = rand(6, 16);
      const d = Math.hypot(x - me.x, z - me.z, y - me.y);
      if (d < 90) sfx('gull', d);
    }
    BRD_E.set(0, g.a + (g.dir * Math.PI) / 2, -g.dir * 0.32, 'YXZ');
    BRD_M.compose(BRD_P.set(x, y, z), BRD_Q.setFromEuler(BRD_E), BRD_S);
    BRD.gulB.setMatrixAt(gB++, BRD_M);
    gW = BRD_wings(BRD.gulW, gW, BRD_SH.gull, ang);
  }
  BRD_done(BRD.pigB, nB);
  BRD_done(BRD.pigW, nW);
  BRD_done(BRD.gulB, gB);
  BRD_done(BRD.gulW, gW);
}
// the two wings of the bird whose matrix is in BRD_M, hinged at the shoulders, raised by ang (radians)
function BRD_wings(mesh, n, sh, ang) {
  for (const s of [1, -1]) {
    BRD_T.compose(
      BRD_P.set(s * sh[0], sh[1], sh[2]),
      BRD_Q.setFromEuler(BRD_E.set(0, 0, s * ang, 'XYZ')),
      s > 0 ? BRD_S : BRD_SL,
    );
    BRD_W.multiplyMatrices(BRD_M, BRD_T);
    mesh.setMatrixAt(n++, BRD_W);
  }
  return n;
}
function BRD_done(mesh, n) {
  mesh.count = n;
  mesh.visible = n > 0;
  if (n) mesh.instanceMatrix.needsUpdate = true;
}
