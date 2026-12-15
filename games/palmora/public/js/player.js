/* Palmora player: moving on foot (walk, sprint, jump, swim, parachute), getting in and out of vehicles,
   turning your controls into vehicle controls, getting hurt, and the follow camera. */
'use strict';

const PL = {
  P: null,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  h: 0,
  state: 'foot',
  veh: null,
  ground: true,
  swim: false,
  para: false,
  knock: 0,
  hurtT: 0,
  enter: null,
  indoor: null,
  stamina: 1,
  fallStart: 0,
};
const CAM = { yaw: Math.PI, pitch: 0.18, dist: 1, mode: 0, pos: new V3(), look: new V3(), shake: 0, fov: 62 };
let canopy = null;
function initPlayer(look) {
  PL.P = makePerson(look);
  scene.add(PL.P.root);
  canopy = new THREE.Group();
  const cm = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32),
    new THREE.MeshStandardMaterial({ color: 0xff5a5f, side: THREE.DoubleSide, roughness: 0.7 }),
  );
  cm.scale.set(1.4, 0.6, 0.9);
  cm.position.y = 4.4;
  canopy.add(cm);
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 4.3), mat(0xffffff));
    l.position.set(s * 1.6, 2.6, 0);
    l.rotation.z = -s * 0.6;
    canopy.add(l);
  }
  canopy.visible = false;
  PL.P.root.add(canopy);
}
function placePlayer(x, z, h, y) {
  PL.x = x;
  PL.z = z;
  PL.y = y !== undefined ? y : groundAt(x, z);
  PL.vx = PL.vy = PL.vz = 0;
  PL.h = h || 0;
  CAM.yaw = PL.h;
  PL.P.root.position.set(PL.x, PL.y, PL.z);
}
function playerObstacle() {
  return PL.state === 'foot' && !PL.indoor ? { x: PL.x, z: PL.z } : null;
}
function playerXYZ() {
  if (PL.veh) return { x: PL.veh.pos.x, y: PL.veh.pos.y, z: PL.veh.pos.z };
  return { x: PL.x, y: PL.y, z: PL.z };
}
function hurt(n, why) {
  if (PL.state === 'dead' || n <= 0 || (typeof godMode !== 'undefined' && godMode)) return;
  S.health = Math.max(0, S.health - n);
  PL.hurtT = 0;
  if (typeof flashHurt === 'function') flashHurt();
  if (S.health <= 0 && typeof onDeath === 'function') onDeath(why);
}

/* ---------------- vehicles: in and out ---------------- */
function nearestVehicle(r) {
  let best = null,
    bd = r * r;
  for (const v of VEHICLES) {
    if (v.dead || v === PL.veh) continue;
    const reach = Math.max(r, (v.def.len || 3) / 2 + 1.6);
    const d = d2(v.pos.x, v.pos.z, PL.x, PL.z);
    if (d < reach * reach && Math.abs(v.pos.y - PL.y) < 3 && d < bd * 4) {
      if (!best || d < d2(best.pos.x, best.pos.z, PL.x, PL.z)) best = v;
    }
  }
  return best;
}
function enterVehicle(v) {
  if (v.driver === 'ai') {
    // carjacking: the driver gets out and runs
    const side = new V3(Math.cos(v.h), 0, -Math.sin(v.h)).multiplyScalar(v.def.wid / 2 + 0.7);
    const P2 = makePerson(v.driverLook || randomLook());
    const x = v.pos.x + side.x,
      z = v.pos.z + side.z;
    P2.root.position.set(x, v.pos.y, z);
    PED_GROUP.add(P2.root);
    const pb = nearestPedBlock(x, z);
    PEDS.push({
      P: P2,
      x,
      z,
      y: v.pos.y,
      vy: 0,
      b: pb,
      corners: [
        [pb.x0, pb.z0],
        [pb.x1, pb.z0],
        [pb.x1, pb.z1],
        [pb.x0, pb.z1],
      ],
      ci: 0,
      h: v.h,
      spd: 1.4,
      state: 'flee',
      t: 0,
      idleT: 20,
      vx: 0,
      vz: 0,
      hp: 100,
    });
    const wasCop = v.def.police;
    if (wasCop) {
      addWanted(2, 'Stole a police car');
      const i = WANTED.cops.indexOf(v);
      if (i >= 0) WANTED.cops.splice(i, 1);
    } else if (policeNear(PL.x, PL.z, 90) || Math.random() < 0.3) addWanted(1, 'Carjacking');
    v.ai = null;
    v.siren = false;
  } else if (!v.owned && !v.mission && v.parked && !v.unlocked) {
    v.unlocked = true;
    if (policeNear(PL.x, PL.z, 60)) addWanted(1, 'Car theft');
  }
  v.driver = 'player';
  v.parked = false;
  if (v.parkSpot !== undefined) PARKED[v.parkSpot].taken = true;
  PL.veh = v;
  PL.state = 'vehicle';
  PL.swim = false;
  PL.para = false;
  canopy.visible = false;
  scene.remove(PL.P.root);
  v.vis.add(PL.P.root);
  PL.P.root.position.set(v.seat.x, v.seat.y, v.seat.z);
  PL.P.root.rotation.set(0, 0, 0);
  PL.P.root.scale.setScalar(0.93);
  CAM.yaw = v.h;
  sfx('door');
  setTouchMode(v.kind === 'plane' ? 'plane' : v.kind === 'heli' ? 'heli' : 'car');
  if (typeof onEnterVehicle === 'function') onEnterVehicle(v);
}
function exitVehicle(eject) {
  const v = PL.veh;
  if (!v) return;
  v.driver = null;
  for (const k in v.ctl) v.ctl[k] = 0;
  v.vis.remove(PL.P.root);
  scene.add(PL.P.root);
  const side = new V3(Math.cos(v.h), 0, -Math.sin(v.h)).multiplyScalar(
    (v.def.wid > 3 ? 2 : v.def.wid / 2) + 0.8,
  );
  let x = v.pos.x + side.x,
    z = v.pos.z + side.z;
  if (v.kind === 'plane') {
    x = v.pos.x + side.x * 1.2;
    z = v.pos.z + side.z * 1.2;
  }
  // try the other side if the door side is blocked
  const tp = { x, z };
  if (collideCircle(tp, 0.35, v.pos.y, 1.8)) {
    x = v.pos.x - side.x;
    z = v.pos.z - side.z;
  }
  PL.veh = null;
  PL.state = 'foot';
  PL.x = x;
  PL.z = z;
  PL.y = Math.max(v.pos.y, groundAt(x, z, v.pos.y + 0.5));
  PL.vx = v.vel.x * (eject ? 0.8 : 0.3);
  PL.vz = v.vel.z * (eject ? 0.8 : 0.3);
  PL.vy = eject ? 5 : 0;
  PL.h = v.h;
  PL.ground = false;
  PL.fallStart = PL.y;
  if (eject) {
    PL.knock = 2.2;
    hurt(clamp(v.speed * 1.5, 5, 60), 'Thrown off');
  }
  sfx('door');
  setTouchMode('foot');
  if (typeof onExitVehicle === 'function') onExitVehicle(v);
}

/* hooks the vehicle code calls */
function onCrash(v, imp) {
  if (v !== PL.veh) return;
  sfx('crash');
  CAM.shake = Math.min(1, CAM.shake + imp / 25);
  if (v.kind === 'bike' && imp > 12) exitVehicle(true);
  else if (imp > 22) hurt((imp - 22) * 1.5, 'Crash');
  if (imp > 8 && typeof crashCost === 'function') crashCost(v, imp);
}
function onVehicleHit(a, b, rv) {
  const mine = a === PL.veh ? a : b === PL.veh ? b : null;
  if (!mine) return;
  const other = mine === a ? b : a;
  sfx('crash');
  CAM.shake = Math.min(1, CAM.shake + rv / 30);
  if (other.def.police && rv > 5) addWanted(1, 'Hit a police car');
  if (mine.kind === 'bike' && rv > 10) exitVehicle(true);
}
function onPedHit(v, p, sp) {
  if (v !== PL.veh) return;
  if (p.cop) addWanted(2, 'Hit an officer');
  else if (policeNear(v.pos.x, v.pos.z, 80) || (sp > 10 && Math.random() < 0.35)) addWanted(1, 'Hit and run');
}
function onExplosion(v) {
  if (v === PL.veh) {
    exitVehicle(true);
    hurt(200, 'Explosion');
  } else if (PL.state === 'foot' && d2(v.pos.x, v.pos.z, PL.x, PL.z) < 64) hurt(60, 'Explosion');
  if (v.driver === 'player' || d2(v.pos.x, v.pos.z, PL.x, PL.z) < 900) {
    if (policeNear(v.pos.x, v.pos.z, 100)) addWanted(1, 'Explosion');
  }
}

/* ---------------- per-frame update ---------------- */
let stepT = 0,
  hornT = 0;
function updatePlayer(dt, t) {
  if (PL.state === 'dead') return;
  const sens = SET.sens * 0.0032;
  CAM.yaw -= IN.lx * sens;
  CAM.pitch = clamp(CAM.pitch + IN.ly * sens * (SET.invert ? -1 : 1), -0.9, 1.25);
  if (IN.pressed.cam) CAM.mode = (CAM.mode + 1) % 3;
  if (IN.pressed.radio) {
    SET.radio = (SET.radio + 1) % STATIONS.length;
    saveSettings();
    toast(SET.radio ? '📻 ' + STATIONS[SET.radio].name : '📻 Radio off', 1800);
  }
  if (PL.state === 'vehicle') driveControls(dt, t);
  else footUpdate(dt, t);
  // health comes back slowly up to 60 when you are not getting hurt
  PL.hurtT += dt;
  if (PL.hurtT > 8 && S.health < 60) S.health = Math.min(60, S.health + dt * 2);
}
function driveControls(dt, t) {
  const v = PL.veh,
    C = v.ctl,
    H = IN.held;
  const fwd = Math.max(IN.my > 0 ? IN.my : 0, H.gasV || 0),
    back = Math.max(IN.my < 0 ? -IN.my : 0, H.brakeV || 0);
  if (v.kind === 'plane') {
    C.pitch = -IN.my;
    C.roll = IN.mx;
    C.yaw = (H.yawR ? 1 : 0) - (H.yawL ? 1 : 0);
    C.up = H.up || H.gas ? 1 : 0;
    C.down = H.down || H.brake ? 1 : 0;
    C.brk = H.down || H.brake ? 1 : 0;
  } else if (v.kind === 'heli') {
    C.thr = fwd;
    C.brk = back;
    C.steer = IN.mx;
    C.up = H.up ? 1 : 0;
    C.down = H.down ? 1 : 0;
  } else {
    C.thr = fwd;
    C.brk = back;
    C.steer = -IN.mx;
    C.hb = H.hb ? 1 : 0;
  }
  if (H.horn && t > hornT) {
    hornT = t + 0.4;
    sfx('horn');
    for (const p of PEDS)
      if (p.state === 'walk' && d2(p.x, p.z, v.pos.x, v.pos.z) < 200 && Math.random() < 0.5)
        ((p.state = 'flee'), (p.t = 0));
  }
  animPerson(
    PL.P,
    dt,
    v.kind === 'bike' || (v.kind === 'boat' && v.def.body === 'jetski') ? 'ride' : 'drive',
    0,
  );
  S.stats[v.kind === 'plane' || v.kind === 'heli' ? 'flown' : 'driven'] += v.speed * dt;
  const canExit =
    v.kind === 'plane' || v.kind === 'heli' ? v.ground || v.pos.y - groundAt(v.pos.x, v.pos.z) > 25 : true;
  if (IN.pressed.enter && canExit) {
    const fast = v.speed > 9 && v.kind !== 'plane' && v.kind !== 'heli';
    exitVehicle(fast);
  }
  // sunk: climb out and swim
  if (v.sink > 2) exitVehicle(false);
}
function footUpdate(dt, t) {
  const P = PL.P;
  // knocked down
  if (PL.knock > 0) {
    PL.knock -= dt;
    PL.vy -= GRAV * dt;
    PL.x += PL.vx * dt;
    PL.z += PL.vz * dt;
    PL.y += PL.vy * dt;
    const g = groundAt(PL.x, PL.z, PL.y + 0.3);
    if (PL.y <= g) {
      PL.y = g;
      PL.vy = 0;
      PL.vx *= 0.8;
      PL.vz *= 0.8;
    }
    collideCircle(PL, 0.35, PL.y, 1.6);
    P.root.position.set(PL.x, PL.y, PL.z);
    animPerson(P, dt, 'lie', 0);
    return;
  }
  // camera-relative movement
  const fx = Math.sin(CAM.yaw),
    fz = Math.cos(CAM.yaw),
    rx = -fz,
    rz = fx;
  let mx = fx * IN.my + rx * IN.mx,
    mz = fz * IN.my + rz * IN.mx;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) ((mx /= ml), (mz /= ml));
  const water = isWater(PL.x, PL.z) && PL.y < WATER_Y + 0.3;
  PL.swim = water;
  const sprint = IN.held.sprint && PL.stamina > 0.05 && !water;
  let top = water ? (IN.held.sprint ? 3.2 : 2.2) : ml < 0.55 && IN.mode !== 'kb' ? 2.0 : sprint ? 7.8 : 4.6;
  if (PL.para) top = 6;
  PL.stamina = clamp(PL.stamina + (sprint && ml > 0.1 ? -dt * 0.12 : dt * 0.2), 0, 1);
  const tvx = mx * top,
    tvz = mz * top;
  const acc = PL.ground || water ? 12 : PL.para ? 2 : 2.5;
  PL.vx += (tvx - PL.vx) * Math.min(1, dt * acc);
  PL.vz += (tvz - PL.vz) * Math.min(1, dt * acc);
  if (ml > 0.1) PL.h += wrapA(Math.atan2(mx, mz) - PL.h) * Math.min(1, dt * 12);
  // jump / parachute
  const g0 = groundAt(PL.x, PL.z, PL.y + 0.3);
  if (IN.pressed.jump && PL.ground && !water) {
    PL.vy = 6.2;
    PL.ground = false;
    PL.fallStart = PL.y;
    sfx('jump');
  }
  const high = PL.y - g0;
  if (!PL.ground && !water && !PL.para && high > 12 && PL.vy < -4 && (IN.pressed.enter || IN.pressed.jump)) {
    PL.para = true;
    canopy.visible = true;
    sfx('door');
  }
  // gravity and ground
  if (water) {
    PL.vy = 0;
    PL.y += (WATER_Y - 0.55 - PL.y) * Math.min(1, dt * 6);
    PL.ground = true;
    PL.para = false;
    canopy.visible = false;
  } else {
    PL.vy -= GRAV * dt;
    if (PL.para) PL.vy = Math.max(PL.vy, -4.5);
  }
  const ox = PL.x,
    oz = PL.z;
  PL.x += PL.vx * dt;
  PL.z += PL.vz * dt;
  if (!water) PL.y += PL.vy * dt;
  // walls and parked/slow vehicles
  collideCircle(PL, 0.35, PL.y, 1.7);
  for (const v of VEHICLES) {
    if (Math.abs(v.pos.x - PL.x) > 8 || Math.abs(v.pos.z - PL.z) > 8 || Math.abs(v.pos.y - PL.y) > 2.5)
      continue;
    const f = Math.sin(v.h),
      c = Math.cos(v.h);
    for (const s of [1, 0, -1]) {
      const cx = v.pos.x + f * v.half * s,
        cz = v.pos.z + c * v.half * s;
      const dx = PL.x - cx,
        dz = PL.z - cz,
        d = Math.hypot(dx, dz),
        rr = v.radius + 0.35;
      if (d < rr && d > 1e-4) {
        const sp = v.speed;
        if (sp > 4.5 && (v.vel.x * -dx + v.vel.z * -dz) / (sp * d) > 0.3) {
          // run over
          PL.knock = 2.4;
          PL.vx = v.vel.x * 0.7;
          PL.vz = v.vel.z * 0.7;
          PL.vy = 4 + sp * 0.15;
          hurt(sp * 2.4, 'Hit by a car');
          sfx('thud');
          if (v.ai && v.ai.mode === 'traffic') v.ctl.brk = 1;
          return;
        }
        PL.x = cx + (dx / d) * rr;
        PL.z = cz + (dz / d) * rr;
      }
    }
  }
  let g = groundAt(PL.x, PL.z, PL.y + 0.5);
  const step = water ? 1.3 : 0.6;
  if (g > PL.y + step) {
    // too high to step up: undo the move
    PL.x = ox;
    PL.z = oz;
    g = groundAt(PL.x, PL.z, PL.y + 0.5);
  }
  if (!water) {
    if (PL.y <= g) {
      if (!PL.ground) {
        const fall = PL.fallStart - g;
        if (fall > 7 && !PL.para) hurt((fall - 7) * 7, 'Fall');
        PL.para = false;
        canopy.visible = false;
      }
      PL.y = g;
      PL.vy = 0;
      PL.ground = true;
      PL.fallStart = PL.y;
    } else if (PL.y > g + 0.25) {
      if (PL.ground) PL.fallStart = PL.y;
      PL.ground = false;
    } else if (PL.ground) PL.y = g;
  }
  if (!PL.ground) PL.fallStart = Math.max(PL.fallStart, PL.y);
  P.root.position.set(PL.x, PL.y, PL.z);
  P.root.rotation.y = PL.h;
  const spd = Math.hypot(PL.vx, PL.vz);
  S.stats.walked += spd * dt;
  const mode = water
    ? 'swim'
    : PL.para
      ? 'sit'
      : !PL.ground
        ? 'air'
        : spd > 5.5
          ? 'run'
          : spd > 0.4
            ? 'walk'
            : 'idle';
  animPerson(P, dt, mode, spd);
  if (PL.ground && !water && spd > 0.5) {
    stepT -= dt * spd;
    if (stepT < 0) {
      stepT = 1.6;
      sfx('step');
    }
  }
  // get into a vehicle
  if (IN.pressed.enter && !PL.para && !PL.indoor) {
    const v = nearestVehicle(3.2);
    if (v) enterVehicle(v);
  }
}

/* ---------------- camera ---------------- */
const _cd = new V3(),
  _ct = new V3();
function onWheel(dy) {
  CAM.dist = clamp(CAM.dist + dy * 0.001, 0.6, 2.2);
}
function updateCamera(dt) {
  const v = PL.veh;
  const mult = [1, 1.6, 0.65][CAM.mode] * CAM.dist;
  let dist, hgt, target;
  const looking = performance.now() - IN.lastLook < 1500;
  if (v) {
    const big =
      v.kind === 'plane'
        ? 15
        : v.kind === 'heli'
          ? 14
          : v.kind === 'boat'
            ? 9
            : v.kind === 'bike'
              ? 5
              : 5.2 + v.def.len * 0.5;
    dist = big * mult;
    hgt = v.kind === 'plane' || v.kind === 'heli' ? 3.5 : v.kind === 'bike' ? 1.5 : v.def.hgt + 0.4;
    target = _ct.set(v.pos.x, v.pos.y + hgt, v.pos.z);
    if (!looking) {
      // swing in behind the vehicle (or behind its motion when sliding or reversing)
      let want = v.h;
      if (v.kind === 'car' || v.kind === 'bike' || v.kind === 'boat') {
        if (v.spd < -2) want = v.h;
        else if (v.speed > 6) want = v.h + wrapA(Math.atan2(v.vel.x, v.vel.z) - v.h) * 0.4;
      }
      CAM.yaw += wrapA(want - CAM.yaw) * Math.min(1, dt * (v.kind === 'plane' ? 4 : 3));
      const wantPitch =
        v.kind === 'plane' ? 0.12 - Math.asin(clamp(v.vel.y / Math.max(1, v.spd), -1, 1)) * 0.8 : 0.16;
      CAM.pitch += (wantPitch - CAM.pitch) * Math.min(1, dt * 2);
    }
  } else {
    dist = (PL.swim ? 4.5 : 4.2) * mult;
    hgt = PL.swim ? 0.9 : 1.6;
    target = _ct.set(PL.x, PL.y + hgt, PL.z);
    if (PL.para) dist *= 1.8;
  }
  _cd.set(
    Math.sin(CAM.yaw) * Math.cos(CAM.pitch),
    -Math.sin(CAM.pitch),
    Math.cos(CAM.yaw) * Math.cos(CAM.pitch),
  );
  // over-the-shoulder offset on foot
  const sx = v ? 0 : -Math.cos(CAM.yaw) * 0.45,
    sz = v ? 0 : Math.sin(CAM.yaw) * 0.45;
  let cx = target.x - _cd.x * dist + sx,
    cy = target.y - _cd.y * dist + 0.25,
    cz = target.z - _cd.z * dist + sz;
  const hit = segBlock(target.x, target.y, target.z, cx, cy, cz);
  if (hit < 1) {
    const k = Math.max(0.08, hit - 0.06);
    cx = target.x + (cx - target.x) * k;
    cy = target.y + (cy - target.y) * k;
    cz = target.z + (cz - target.z) * k;
  }
  const gy = Math.max(groundAt(cx, cz, cy), isWater(cx, cz) ? WATER_Y : -99) + 0.4;
  if (cy < gy) cy = gy;
  CAM.pos.set(cx, cy, cz);
  camera.position.copy(CAM.pos);
  if (CAM.shake > 0) {
    camera.position.x += rand(-1, 1) * CAM.shake * 0.25;
    camera.position.y += rand(-1, 1) * CAM.shake * 0.25;
    CAM.shake = Math.max(0, CAM.shake - dt * 2.5);
  }
  camera.lookAt(target.x + _cd.x * 4, target.y + _cd.y * 4 + 0.2, target.z + _cd.z * 4);
  // a wider view at speed
  const sp = v ? v.speed : Math.hypot(PL.vx, PL.vz);
  const base = innerWidth < innerHeight ? 75 : 62;
  const fov = base + clamp((sp - 15) / 50, 0, 1) * 14;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  }
}
function shake(n) {
  CAM.shake = Math.min(1.2, CAM.shake + n);
}
