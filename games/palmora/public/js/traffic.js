/* Palmora traffic and police: AI drivers follow lanes on the road grid, stop at red lights and brake for
   anything in front of them. Police chase you when you have a wanted level and try to bust you. */
'use strict';

const LANES = [1.85, 5.2];
function laneEnds(A, B, lane) {
  const dx = Math.sign(B.x - A.x),
    dz = Math.sign(B.z - A.z),
    rx = -dz,
    rz = dx;
  return {
    sx: A.x + dx * 10 + rx * lane,
    sz: A.z + dz * 10 + rz * lane,
    ex: B.x - dx * 10 + rx * lane,
    ez: B.z - dz * 10 + rz * lane,
    dx,
    dz,
    rx,
    rz,
  };
}
function chooseNext(fromId, atId) {
  const n = NODES[atId];
  const opts = n.nb.filter((x) => x !== fromId);
  return opts.length ? pick(opts) : fromId;
}
function extendPath(ai) {
  const A = NODES[ai.from],
    B = NODES[ai.to];
  const C = NODES[chooseNext(ai.from, ai.to)];
  const s1 = laneEnds(A, B, ai.lane),
    s2 = laneEnds(B, C, ai.lane);
  const turn = s1.dx !== s2.dx || s1.dz !== s2.dz;
  const cx = turn ? B.x + (s1.rx + s2.rx) * ai.lane : (s1.ex + s2.sx) / 2,
    cz = turn ? B.z + (s1.rz + s2.rz) * ai.lane : (s1.ez + s2.sz) / 2;
  const uturn = s1.dx === -s2.dx && s1.dz === -s2.dz;
  for (let k = 1; k <= 4; k++) {
    const t = k / 5;
    let x = (1 - t) * (1 - t) * s1.ex + 2 * (1 - t) * t * cx + t * t * s2.sx,
      z = (1 - t) * (1 - t) * s1.ez + 2 * (1 - t) * t * cz + t * t * s2.sz;
    if (uturn) {
      x = B.x + s1.rx * ai.lane * Math.cos(t * Math.PI) + s1.dx * 4 * Math.sin(t * Math.PI);
      z = B.z + s1.rz * ai.lane * Math.cos(t * Math.PI) + s1.dz * 4 * Math.sin(t * Math.PI);
    }
    ai.pts.push({ x, z, turn: turn || uturn });
  }
  ai.pts.push({ x: s2.sx, z: s2.sz });
  ai.pts.push({ x: s2.ex, z: s2.ez, stop: { node: C, ns: s2.dx === 0 } });
  ai.from = ai.to;
  ai.to = C.id;
}
function aiTarget(v) {
  // follow the path: drop points we have passed, aim a little ahead
  const ai = v.ai;
  while (ai.pts.length && d2(v.pos.x, v.pos.z, ai.pts[0].x, ai.pts[0].z) < 5 * 5) ai.pts.shift();
  while (ai.pts.length < 4) extendPath(ai);
  return ai.pts[0];
}

/* ---------------- civilian traffic ---------------- */
function spawnTrafficCar(fx, fz, opts) {
  opts = opts || {};
  for (let tries = 0; tries < 12; tries++) {
    const n = NODES[Math.floor(Math.random() * NODES.length)];
    if (!n || !n.nb.length) continue;
    const dist = Math.hypot(n.x - fx, n.z - fz);
    if (dist < (opts.min || 110) || dist > (opts.max || 280)) continue;
    const to = NODES[pick(n.nb)];
    const lane = pick(LANES);
    const e = laneEnds(n, to, lane);
    const t = rand(0.1, 0.7);
    const x = lerp(e.sx, e.ex, t),
      z = lerp(e.sz, e.ez, t);
    if (VEHICLES.some((o) => d2(o.pos.x, o.pos.z, x, z) < 100)) continue;
    const v = new Vehicle(opts.id || pick(TRAFFIC_MIX), x, z, Math.atan2(e.dx, e.dz));
    v.ai = {
      from: n.id,
      to: to.id,
      lane,
      pts: [{ x: e.ex, z: e.ez, stop: { node: to, ns: e.dx === 0 } }],
      cruise: rand(10, 15) * (v.kind === 'bike' ? 1.15 : 1),
      stuck: 0,
      mode: opts.mode || 'traffic',
    };
    v.driver = 'ai';
    v.driverLook = randomLook();
    v.vel.set(Math.sin(v.h) * 8, 0, Math.cos(v.h) * 8);
    return v;
  }
  return null;
}
function obstacleAhead(v, range) {
  // nearest thing in our lane ahead: vehicles, the player on foot, pedestrians crossing
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  let best = range;
  for (const o of VEHICLES) {
    if (o === v) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    const along = dx * f + dz * c;
    if (along <= 0 || along > best) continue;
    const side = Math.abs(-dx * c + dz * f);
    if (side < 2.2 + (o.kind === 'plane' ? 5 : 0)) best = along - (o.def.len || 4) / 2 - (v.def.len || 4) / 2;
  }
  const pl = typeof playerObstacle === 'function' ? playerObstacle() : null;
  if (pl) {
    const dx = pl.x - v.pos.x,
      dz = pl.z - v.pos.z,
      along = dx * f + dz * c;
    if (along > 0 && along < best && Math.abs(-dx * c + dz * f) < 2) best = along - 3;
  }
  for (const p of PEDS) {
    if (p.state === 'knocked') continue;
    const dx = p.x - v.pos.x,
      dz = p.z - v.pos.z,
      along = dx * f + dz * c;
    if (along > 0 && along < Math.min(best, 12) && Math.abs(-dx * c + dz * f) < 1.8 && onRoad(p.x, p.z))
      best = along - 3;
  }
  return best;
}
function driveAI(v, dt, t) {
  const ai = v.ai,
    C = v.ctl;
  const tgt = aiTarget(v);
  const want = Math.atan2(tgt.x - v.pos.x, tgt.z - v.pos.z);
  const err = wrapA(want - v.h);
  C.steer = clamp(err * 2.2, -1, 1);
  let target = ai.cruise;
  if (ai.pts.slice(0, 3).some((p) => p.turn)) target = Math.min(target, 7.5);
  // traffic lights at the end of our lane
  const end = ai.pts.find((p) => p.stop);
  if (end) {
    const de = Math.hypot(end.x - v.pos.x, end.z - v.pos.z);
    const st = lightState(end.stop.node, end.stop.ns, t);
    if (st !== 'g' && de < 26 && de > 1.5) target = Math.min(target, de < 3 ? 0 : (de - 2) * 0.6);
  }
  const ob = obstacleAhead(v, 28);
  if (ob < 28) target = Math.min(target, Math.max(0, (ob - 3) * 0.7));
  const sp = v.spd;
  if (sp < target - 0.5) {
    C.thr = clamp((target - sp) * 0.4, 0.2, 1);
    C.brk = 0;
  } else if (sp > target + 0.5) {
    C.thr = 0;
    C.brk = clamp((sp - target) * 0.35, 0.2, 1);
  } else {
    C.thr = 0.15;
    C.brk = 0;
  }
  C.hb = 0;
  // honk and swerve if stuck behind something for a while
  if (sp < 0.5 && target < 0.5 && ob < 10) {
    ai.stuck += dt;
    if (ai.stuck > 4 && Math.random() < 0.01 && typeof sfx === 'function')
      sfx('horn', Math.hypot(v.pos.x - camera.position.x, v.pos.z - camera.position.z));
  } else ai.stuck = Math.max(0, ai.stuck - dt);
}

/* ---------------- wanted level and police ---------------- */
const WANTED = { level: 0, lose: 0, seen: 0, cops: [], busting: 0, officers: [] };
function addWanted(n, why) {
  if (typeof missionNoCops === 'function' && missionNoCops()) return;
  const before = WANTED.level;
  WANTED.level = clamp(Math.max(WANTED.level, 0) + n, 0, 5);
  WANTED.lose = 0;
  if (WANTED.level > before && typeof onWanted === 'function') onWanted(WANTED.level, why);
}
function setWanted(n) {
  WANTED.level = clamp(n, 0, 5);
  WANTED.lose = 0;
  if (typeof onWanted === 'function') onWanted(WANTED.level);
}
function resetAIPath(v) {
  const n = nearestNode(v.pos.x, v.pos.z);
  if (!n || !n.nb.length) return;
  const to = NODES[pick(n.nb)];
  const e = laneEnds(n, to, v.ai.lane || LANES[1]);
  Object.assign(v.ai, {
    from: n.id,
    to: to.id,
    pts: [
      { x: e.sx, z: e.sz },
      { x: e.ex, z: e.ez, stop: { node: to, ns: e.dx === 0 } },
    ],
  });
}
function nearestPedBlock(x, z) {
  let best = PED_BLOCKS[0],
    bd = 1e18;
  for (const b of PED_BLOCKS) {
    const d = d2(x, z, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}
function clearWanted() {
  WANTED.level = 0;
  WANTED.lose = 0;
  for (const c of WANTED.cops) {
    c.siren = false;
    if (c.ai) {
      c.ai.mode = 'leave';
      c.ai.cruise = 12;
      resetAIPath(c);
    }
  }
  WANTED.cops = [];
  for (const o of WANTED.officers) o.state = 'walk';
  WANTED.officers = [];
}
function policeNear(x, z, r) {
  return VEHICLES.some((v) => v.def.police && !v.dead && d2(v.pos.x, v.pos.z, x, z) < r * r);
}
function spawnCop(px, pz) {
  const v = spawnTrafficCar(px, pz, { id: 'patrol', min: 110, max: 220, mode: 'chase' });
  if (!v) return;
  v.siren = true;
  v.ai.cruise = 30 + WANTED.level * 3;
  v.ai.path = null;
  v.ai.repath = 0;
  v.driverLook = Object.assign(randomLook(), {
    top: 'polo',
    topCol: 0x1d2f6f,
    bottom: 'trousers',
    botCol: 0x1d2f6f,
    hat: 'cap',
    hatCol: 0x1d2f6f,
  });
  WANTED.cops.push(v);
}
function driveCop(v, dt, t, P) {
  const ai = v.ai,
    C = v.ctl;
  const dist = Math.hypot(P.x - v.pos.x, P.z - v.pos.z);
  let tx = P.x + (P.vx || 0) * 0.8,
    tz = P.z + (P.vz || 0) * 0.8;
  ai.repath -= dt;
  if (dist > 55) {
    if (ai.repath <= 0 || !ai.path) {
      ai.path = roadPath(v.pos.x, v.pos.z, P.x, P.z);
      ai.repath = 2;
    }
    if (ai.path && ai.path.length) {
      while (ai.path.length > 1 && d2(v.pos.x, v.pos.z, ai.path[0].x, ai.path[0].z) < 14 * 14)
        ai.path.shift();
      tx = ai.path[0].x;
      tz = ai.path[0].z;
    }
  }
  const want = Math.atan2(tx - v.pos.x, tz - v.pos.z);
  const err = wrapA(want - v.h);
  // reverse out when stuck against a wall
  ai.stuck = v.speed < 1.2 && dist > 10 ? ai.stuck + dt : Math.max(0, ai.stuck - dt * 2);
  if (ai.stuck > 1.8) {
    C.thr = 0;
    C.brk = 1;
    C.steer = -Math.sign(err);
    if (ai.stuck > 3.4) ai.stuck = 0;
    return;
  }
  C.steer = clamp(err * 2.5, -1, 1);
  const slow = Math.abs(err) > 1.2 ? 9 : ai.cruise;
  const close = P.onFoot && dist < 14;
  const target = close ? 0 : slow;
  C.thr = v.spd < target ? 1 : 0;
  C.brk = v.spd > target + 2 ? 1 : 0;
  C.hb = Math.abs(err) > 1.4 && v.spd > 12 ? 1 : 0;
  // officers get out when you are on foot close by
  if (close && v.spd < 2 && !v.officerOut) {
    v.officerOut = true;
    const P2 = makePerson(v.driverLook);
    const ox = v.pos.x + Math.cos(v.h) * 1.6,
      oz = v.pos.z - Math.sin(v.h) * 1.6;
    P2.root.position.set(ox, v.pos.y, oz);
    PED_GROUP.add(P2.root);
    const pb = nearestPedBlock(ox, oz);
    const ped = {
      P: P2,
      x: ox,
      z: oz,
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
      spd: 5,
      state: 'chase',
      t: 0,
      idleT: 99,
      vx: 0,
      vz: 0,
      hp: 100,
      cop: true,
    };
    PEDS.push(ped);
    WANTED.officers.push(ped);
  }
}
function updatePolice(dt, t, P) {
  // P: {x,z,vx,vz,onFoot,inBoat,speed}
  if (WANTED.level <= 0) {
    for (let i = WANTED.officers.length - 1; i >= 0; i--) WANTED.officers[i].state = 'walk';
    return null;
  }
  WANTED.cops = WANTED.cops.filter((c) => VEHICLES.includes(c) && !c.dead);
  const want = Math.min(8, WANTED.level * 2 - (WANTED.level === 1 ? 1 : 0));
  if (WANTED.cops.length < want && Math.random() < dt * 0.8 && !P.inBoat) spawnCop(P.x, P.z);
  // are they on you?
  let seen = false,
    nearest = 1e9;
  for (const c of WANTED.cops) {
    const d = Math.hypot(c.pos.x - P.x, c.pos.z - P.z);
    nearest = Math.min(nearest, d);
    if (d < 95 && segBlock(c.pos.x, c.pos.y + 1.5, c.pos.z, P.x, (P.y || 0) + 1.5, P.z) >= 1) seen = true;
  }
  for (const o of WANTED.officers) if (Math.hypot(o.x - P.x, o.z - P.z) < 40) seen = true;
  if (P.inBoat || P.inAir) seen = seen && nearest < 40;
  WANTED.seen = seen;
  if (!seen) {
    WANTED.lose += dt * (P.inBoat ? 2.5 : 1);
    if (WANTED.lose > 7 + WANTED.level * 3.5) {
      WANTED.level--;
      WANTED.lose = 0;
      if (WANTED.level <= 0) {
        clearWanted();
        if (typeof onWanted === 'function') onWanted(0);
        return null;
      }
      if (typeof onWanted === 'function') onWanted(WANTED.level);
    }
  } else WANTED.lose = Math.max(0, WANTED.lose - dt * 2);
  // getting busted: stopped next to a cruiser, or caught by an officer on foot
  let busting = false;
  if (!P.onFoot && P.speed < 1.5)
    for (const c of WANTED.cops) if (Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < 7.5) busting = true;
  for (const o of WANTED.officers) {
    if (o.state !== 'chase') continue;
    // officers run at you, not away
    const d = Math.hypot(o.x - P.x, o.z - P.z);
    if (d < 1.6 && P.onFoot) busting = true;
  }
  WANTED.busting = busting ? WANTED.busting + dt : Math.max(0, WANTED.busting - dt * 2);
  if (WANTED.busting > (P.onFoot ? 0.8 : 2.5)) {
    WANTED.busting = 0;
    return 'busted';
  }
  return null;
}
function updateTraffic(dt, t, fx, fz, P) {
  const civ = VEHICLES.filter((v) => v.ai && v.ai.mode === 'traffic').length;
  if (civ < Q().traffic && Math.random() < 0.25) spawnTrafficCar(fx, fz);
  for (let i = VEHICLES.length - 1; i >= 0; i--) {
    const v = VEHICLES[i];
    if (!v.ai || v.driver !== 'ai' || v.ai.mode === 'race') continue;
    const far = d2(v.pos.x, v.pos.z, fx, fz);
    if (
      (v.ai.mode === 'traffic' && far > 330 * 330) ||
      (v.ai.mode === 'leave' && far > 200 * 200) ||
      (v.dead && far > 150 * 150)
    ) {
      v.remove();
      continue;
    }
    if (v.dead || v.sink) {
      v.ctl.thr = 0;
      v.ctl.brk = 1;
      continue;
    }
    if (v.ai.mode === 'chase' && WANTED.level > 0) driveCop(v, dt, t, P);
    else {
      if (v.ai.mode === 'chase') {
        v.ai.mode = 'leave';
        v.ai.cruise = 12;
        v.siren = false;
        resetAIPath(v);
      }
      driveAI(v, dt, t);
    }
  }
}
