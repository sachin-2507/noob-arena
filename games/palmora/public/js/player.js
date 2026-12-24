/* Palmora player: moving on foot (walk, sprint, jump, climb, swim, free fall, parachute), getting in and out of
   vehicles, turning your controls into vehicle controls, getting hurt and knocked down, and the follow camera. */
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
  enter: null, // walking to a vehicle door: { v, t }
  indoor: null,
  stamina: 1,
  fallStart: 0,
  // movement feel
  tired: false, // ran out of stamina: no sprinting until it comes back a bit
  restT: 0,
  coyote: 0, // a moment after running off a ledge where a jump still works
  jumpBuf: 0, // a jump pressed just before landing still happens
  landT: 0, // recovering from a hard landing
  getUp: 0, // standing back up after a knockdown
  visY: 0, // smooths the body over curbs and steps
  lean: 0,
  pitchLean: 0,
  lastSpd: 0,
  climb: null,
  tumble: 0,
  tumbleV: 0,
  freefall: false,
  paraT: 0,
  foldT: 0,
  exitT: 1, // 0..1 while stepping out of a vehicle
  clb: null, // climbing in or out by a car's door (doors.js)
  seatT: 1, // 0..1 while getting into the seat
  swimT: 0,
};
const CAM = {
  yaw: Math.PI,
  pitch: 0.18,
  dist: 1,
  mode: 0, // 0 normal, 1 far, 2 close, 3 first person
  pos: new V3(),
  look: new V3(),
  shake: 0,
  fov: 62,
  snap: true,
};
let canopy = null;
const PLR_CANOPY = { body: null, lines: null };
const PLR_CAM_NAMES = ['Normal view', 'Far view', 'Close view', 'First person'];
const PLR_v = new V3(),
  PLR_v2 = new V3(),
  PLR_dp = { x: 0, z: 0 },
  PLR_dir = { x: 0, z: 0 },
  PLR_probe = { x: 0, z: 0 },
  PLR_exitFrom = new V3(),
  PLR_seatFrom = new V3(),
  PLR_q = new THREE.Quaternion(),
  PLR_q2 = new THREE.Quaternion(),
  PLR_e = new THREE.Euler(0, 0, 0, 'YXZ');
let PLR_seatRot = 0,
  PLR_hinted = false,
  PLR_headShown = true;

/* a ram-air parachute: one bent box with a striped canvas texture, plus its lines (2 draw calls) */
function PLR_makeCanopy() {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 8;
  const x = c.getContext('2d');
  const cols = [
    '#ff5a5f',
    '#fff3e2',
    '#2fb7c4',
    '#fff3e2',
    '#ff5a5f',
    '#ffc94a',
    '#ff5a5f',
    '#fff3e2',
    '#2fb7c4',
  ];
  const w = c.width / cols.length;
  cols.forEach((col, i) => {
    x.fillStyle = col;
    x.fillRect(Math.floor(i * w), 0, Math.ceil(w), 8);
    x.fillStyle = 'rgba(0,0,0,0.18)';
    x.fillRect(Math.floor((i + 1) * w) - 1, 0, 1, 8); // seams between the cells
  });
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const span = 7.2,
    R = 5.6;
  const geo = new THREE.BoxGeometry(span, 0.42, 2.5, 18, 1, 3);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i),
      vy = p.getY(i),
      vz = p.getZ(i);
    const a = vx / R;
    // thicker at the leading edge (front, +z), thin at the tail: reads as a wing
    const th = vy * (vz > 0 ? 1.15 : 0.45);
    p.setXYZ(i, Math.sin(a) * (R + th), Math.cos(a) * (R + th) - R, vz);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide }),
  );
  body.position.y = 4.1;
  body.castShadow = true;
  g.add(body);
  // lines from the shoulders to the bottom of the canopy
  const pts = [];
  for (const row of [0.9, -0.7])
    for (let k = -2; k <= 2; k++) {
      const a = (k / 2) * (span / 2 / R) * 0.95;
      const side = k < 0 ? -1 : 1;
      pts.push(side * 0.2, 1.45, 0, Math.sin(a) * (R - 0.21), 4.1 + Math.cos(a) * (R - 0.21) - R, row);
    }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(
    lg,
    new THREE.LineBasicMaterial({ color: 0xf4f0e8, transparent: true, opacity: 0.75 }),
  );
  g.add(lines);
  PLR_CANOPY.body = body;
  PLR_CANOPY.lines = lines;
  // pivot the whole rig at the shoulders so it banks and folds around the pilot, not the feet
  g.position.y = 1.45;
  body.position.y -= 1.45;
  lines.position.y = -1.45;
  return g;
}

function initPlayer(look) {
  PL.P = makePerson(look);
  PL.P.root.rotation.order = 'YXZ'; // yaw, then lean forward/back, then sideways
  scene.add(PL.P.root);
  canopy = PLR_makeCanopy();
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
  CAM.snap = true;
  PL.ground = true;
  PL.fallStart = PL.y;
  PL.para = PL.freefall = false;
  PL.enter = PL.climb = null;
  PL.visY = PL.lean = PL.pitchLean = PL.tumble = PL.tumbleV = 0;
  PL.getUp = PL.landT = PL.foldT = 0;
  PL.rise = PL.kick = null;
  RAG_clear(PL.P);
  PL.clb = null;
  PL.exitT = PL.seatT = 1;
  if (canopy) canopy.visible = false;
  PL.P.root.rotation.set(0, PL.h, 0);
  PL.P.root.position.set(PL.x, PL.y, PL.z);
  PL.P.root.visible = true;
}
function playerObstacle() {
  return PL.state === 'foot' && !PL.indoor ? { x: PL.x, z: PL.z } : null;
}
function playerXYZ() {
  if (PL.veh) return { x: PL.veh.pos.x, y: PL.veh.pos.y, z: PL.veh.pos.z };
  return { x: PL.x, y: PL.y, z: PL.z };
}
// arm: a bullet or a blast, which body armour (S.armour) takes most of until it is used up
function hurt(n, why, arm) {
  if (PL.state === 'dead' || n <= 0 || CHT.god || DUO.sw) return;
  if (CHT.jump && (why === 'Fall' || why === 'Hard landing')) return;
  if (arm && S.armour > 0) {
    const a = Math.min(S.armour, Math.round(n * 0.8));
    S.armour -= a;
    n -= a;
    if (typeof sfx === 'function') sfx('impact');
    if (n <= 0) return;
  }
  S.health = Math.max(0, S.health - n);
  PL.hurtT = 0;
  if (typeof flashHurt === 'function') flashHurt();
  if (S.health <= 0 && typeof onDeath === 'function') onDeath(why);
}
/* knock the player off their feet: thrown with this velocity, spinning, for dur seconds */
function PLR_knock(vx, vz, vy, dur, spin, how) {
  PL.knock = Math.max(PL.knock, dur);
  PL.vx = vx;
  PL.vz = vz;
  PL.vy = vy;
  PL.ground = false;
  PL.tumbleV = spin || 0;
  PL.kick = how || 'blast';
  PL.rise = null;
  PL.getUp = 0;
  PL.para = PL.freefall = false;
  PL.enter = PL.climb = null;
  if (canopy) canopy.visible = false;
}

/* ---------------- vehicles: in and out ---------------- */
function nearestVehicle(r) {
  let best = null,
    bd = r * r;
  for (const v of VEHICLES) {
    if (v.dead || v === PL.veh || v.noBoard) continue;
    const reach = Math.max(r, (v.def.len || 3) / 2 + 1.6);
    const d = d2(v.pos.x, v.pos.z, PL.x, PL.z);
    if (d < reach * reach && Math.abs(v.pos.y - PL.y) < 3 && d < bd * 4) {
      if (!best || d < d2(best.pos.x, best.pos.z, PL.x, PL.z)) best = v;
    }
  }
  return best;
}
/* the spot beside the driver's door (side -1: the other door, when a wall is in the way), in world space */
function PLR_doorPoint(v, out, side) {
  const c = Math.cos(v.h),
    s = Math.sin(v.h);
  const sx = (v.seat && v.seat.x < 0 ? -1 : 1) * (side || 1);
  if (DOOR_ok(v)) return CLB_spot(v, sx, out);
  const lx = sx * (v.kind === 'bike' ? 0.75 : v.def.wid / 2 + 0.55),
    lz = v.kind === 'bike' ? 0 : v.seat.z;
  out.x = v.pos.x + lx * c + lz * s;
  out.z = v.pos.z - lx * s + lz * c;
  return out;
}
/* press enter near a car or bike: walk round to the door first (boats, planes and helis: straight in) */
function PLR_startEnter(v) {
  if ((v.kind !== 'car' && v.kind !== 'bike') || PL.swim) return enterVehicle(v);
  // a wall or another car against the driver's door: use the passenger door and slide across
  let side = 1;
  PLR_doorPoint(v, PLR_dp, 1);
  if (!CLB_clear(v, PLR_dp.x, PLR_dp.z)) {
    side = -1;
    PLR_doorPoint(v, PLR_dp, -1);
    if (!CLB_clear(v, PLR_dp.x, PLR_dp.z)) PLR_doorPoint(v, PLR_dp, (side = 1)); // (no room at either)
  }
  if (d2(PL.x, PL.z, PLR_dp.x, PLR_dp.z) < 0.7 * 0.7) return enterVehicle(v);
  PL.enter = { v, t: 0, side, stuck: 0 };
}
/* steer toward the door; returns true when the walk goes on (PLR_dir holds the way), false when done or cancelled */
function PLR_enterWalk(dt, ml) {
  const E = PL.enter,
    v = E.v;
  E.t += dt;
  if (
    v.dead ||
    v.driver === 'player' ||
    (E.t > 0.25 && ml > 0.4) ||
    IN.pressed.jump ||
    E.t > 5 ||
    d2(v.pos.x, v.pos.z, PL.x, PL.z) > 11 * 11
  ) {
    PL.enter = null;
    return false;
  }
  PLR_doorPoint(v, PLR_dp, E.side);
  const dd = Math.hypot(PLR_dp.x - PL.x, PLR_dp.z - PL.z);
  // in the vehicle's own frame: which side and which end are we at?
  const c = Math.cos(v.h),
    s = Math.sin(v.h);
  const dx = PL.x - v.pos.x,
    dz = PL.z - v.pos.z;
  const lx = dx * c - dz * s,
    lz = dx * s + dz * c;
  const sx = (v.seat && v.seat.x < 0 ? -1 : 1) * E.side;
  const endZ = v.half + v.radius + 0.55,
    sideX = v.radius + 0.6;
  // getting nowhere: held still, or shuffling about on one spot
  const moved = E.px === undefined ? 1 : Math.hypot(PL.x - E.px, PL.z - E.pz) / Math.max(dt, 1e-3);
  E.px = PL.x;
  E.pz = PL.z;
  E.stuck = E.t > 0.4 && moved < 0.8 ? E.stuck + dt : 0;
  if (E.ct === undefined || (E.ct += dt) > 0.45) {
    if (E.ct !== undefined && Math.hypot(PL.x - E.cx, PL.z - E.cz) < 0.3) E.stuck = 1;
    E.ct = 0;
    E.cx = PL.x;
    E.cz = PL.z;
  }
  const hung = E.stuck > 0.35;
  if (dd < (v.speed > 1 ? 1.5 : DOOR_ok(v) ? 0.35 : 0.6)) {
    PL.enter = null;
    enterVehicle(v);
    return false;
  }
  if (hung) {
    // the way round is blocked (another car's bumper up against it): the door on the other side, if that is free
    const o = PLR_doorPoint(v, { x: 0, z: 0 }, -E.side);
    if (!E.alt && dd > 1.6 && CLB_clear(v, o.x, o.z)) {
      E.alt = true;
      E.side = -E.side;
      E.end = E.stuck = E.t = 0;
      E.ct = undefined;
      return PLR_enterWalk(0, ml);
    }
    // no way to either: up against it, just get in rather than be left pushing at it
    PL.enter = null;
    if (Math.abs(lx) < v.radius + 1.3 && Math.abs(lz) < v.half + v.radius + 1.3) enterVehicle(v);
    return false;
  }
  let tx = PLR_dp.x,
    tz = PLR_dp.z;
  if (lx * sx < v.radius * 0.5) {
    // not on the door side yet: go round it, by whichever end is the shorter way to the door
    const dz0 = v.kind === 'bike' ? 0 : v.seat.z,
      way = (z) => Math.abs(z - lz) + Math.abs(z - dz0);
    if (!E.end) E.end = way(endZ) <= way(-endZ) ? 1 : -1;
    const ez = E.end * endZ;
    let cx;
    if (lz * E.end < endZ - 0.25)
      cx = (lx >= 0 ? 1 : -1) * sideX; // first to our own corner
    else cx = sx * sideX; // then across the end to the door-side corner
    tx = v.pos.x + cx * c + ez * s;
    tz = v.pos.z - cx * s + ez * c;
  }
  const l = Math.hypot(tx - PL.x, tz - PL.z) || 1;
  PLR_dir.x = (tx - PL.x) / l;
  PLR_dir.z = (tz - PL.z) / l;
  return true;
}
function enterVehicle(v) {
  PL.enter = PL.clb = null;
  let jack = null;
  // (whoever drives it is out on foot already: nobody to haul out of the seat)
  const empty = v.drvOut;
  v.drvOut = false;
  if (v.driver === 'ai') {
    // carjacking: the driver gets out and runs
    const side = new V3(Math.cos(v.h), 0, -Math.sin(v.h)).multiplyScalar(v.def.wid / 2 + 0.7);
    const P2 = makePerson(v.driverLook || randomLook());
    const x = v.pos.x + side.x,
      z = v.pos.z + side.z;
    P2.root.position.set(x, v.pos.y, z);
    PED_GROUP.add(P2.root);
    const pb = nearestPedBlock(x, z);
    const p = {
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
    };
    if (empty) PED_GROUP.remove(P2.root);
    else PEDS.push(p);
    // pulled out by the arm and thrown down in the road, if their door is the one you are at (doors.js)
    const ds = v.seat && v.seat.x < 0 ? -1 : 1,
      a = Math.sin(v.h),
      b = Math.cos(v.h);
    if (!empty && !PL.swim && ds * ((PL.x - v.pos.x) * b - (PL.z - v.pos.z) * a) > 0) {
      const got = CLB_out(p, v, ds, {
        wait: 0.2,
        T: 0.5,
        more: 0.35,
        on: 0.34,
        end: (q) => knockPed(q, (ds * b - a * 0.5) * 2.4, (-ds * a - b * 0.5) * 2.4, 1.6),
      });
      if (got) jack = P2;
    }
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
    else if (Math.random() < 0.5) WIT_report(PL.x, PL.z, 'Car theft');
    // breaking in can set its alarm off (it goes on a while as you drive away)
    if (Math.random() < 0.45) PLR_breakIn = v;
  }
  // where we stood, in the vehicle's frame, so the body can slide into the seat
  const c = Math.cos(v.h),
    s = Math.sin(v.h),
    dx = PL.x - v.pos.x,
    dz = PL.z - v.pos.z;
  PLR_seatFrom.set(dx * c - dz * s, PL.y - v.pos.y, dx * s + dz * c);
  // (measured to the seat: on something long, that is a good way from its middle)
  const off = d2(PLR_seatFrom.x, PLR_seatFrom.z, v.seat.x, v.seat.z);
  if (PLR_seatFrom.lengthSq() > 25 && off > 9) PLR_seatFrom.set(v.seat.x, v.seat.y, v.seat.z);
  PLR_seatRot = wrapA(PL.h - v.h);
  PL.seatT = PL.swim ? 1 : 0;
  // by the door, where it opens: climbing in (doors.js), once whoever was in there is out
  if (
    !PL.swim &&
    v.kind === 'car' &&
    v.speed < 3 &&
    DOOR_ok(v) &&
    off < 9 &&
    Math.abs(PLR_seatFrom.x) > v.def.wid * 0.4
  )
    PL.clb = CLB_start(PL.P, v, PLR_seatFrom.x > 0 ? 1 : -1, {
      driver: true,
      at: { x: PL.x, z: PL.z, h: PL.h },
      grab: jack,
      wait: jack ? 0.68 : 0.24,
      T: 0.85,
    });
  v.driver = 'player';
  v.parked = false;
  if (v.parkSpot !== undefined) PARKED[v.parkSpot].taken = true;
  PL.veh = v;
  if (PLR_breakIn === v) CAR_alarm(v, true);
  PLR_breakIn = null;
  if (v.kind === 'car' && !v.dead) VH_puff(v, 5); // the engine catches
  PL.state = 'vehicle';
  SPR_dip(v, 1, 0.42);
  PL.swim = false;
  PL.para = PL.freefall = false;
  PL.climb = null;
  PL.knock = PL.getUp = 0;
  PL.rise = PL.kick = null;
  RAG_clear(PL.P);
  PL.exitT = 1;
  canopy.visible = false;
  scene.remove(PL.P.root);
  v.vis.add(PL.P.root);
  PL.P.root.position.set(v.seat.x, v.seat.y, v.seat.z);
  PL.P.root.rotation.set(0, 0, 0);
  PL.P.root.scale.setScalar(0.93);
  PL.P.root.visible = true;
  // the camera swings round behind the vehicle by itself (no hard cut)
  sfx('door');
  setTouchMode(
    v.kind === 'plane' || v.kind === 'heli' || v.kind === 'boat' || v.kind === 'bike' ? v.kind : 'car',
  );
  if (typeof onEnterVehicle === 'function') onEnterVehicle(v);
}
function exitVehicle(eject) {
  const v = PL.veh;
  if (!v) return;
  v.driver = null;
  PL.clb = null;
  PL.seatT = 1;
  PL.lastVeh = v;
  // an owned car keeps its dirt in the garage
  if (v.garageUid && v.dirt !== undefined) {
    const g = S.garage.find((x) => x.uid === v.garageUid);
    if (g) g.dirt = Math.round(v.dirt * 100) / 100;
  }
  for (const k in v.ctl) v.ctl[k] = 0;
  PL.P.root.getWorldPosition(PLR_exitFrom);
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
  const road = v.kind === 'car' || v.kind === 'bike';
  if (road ? !CLB_clear(v, x, z, 0.35) : collideCircle(tp, 0.35, v.pos.y, 1.8)) {
    x = v.pos.x - side.x;
    z = v.pos.z - side.z;
    // hemmed in on both sides: out over the back of it, or the front
    if (road && !CLB_clear(v, x, z, 0.35))
      for (const e of [-1, 1]) {
        const l = e * ((v.def.len || 3) / 2 + 0.6),
          ex = v.pos.x + Math.sin(v.h) * l,
          ez = v.pos.z + Math.cos(v.h) * l;
        if (!CLB_clear(v, ex, ez, 0.35)) continue;
        x = ex;
        z = ez;
        break;
      }
  }
  // out by the door, stopped and with room to: it opens, and you climb out (doors.js)
  let door = 0;
  if (!eject && v.kind === 'car' && v.speed < 2.5 && v.sink <= 0 && DOOR_ok(v))
    for (const sd of [v.seat.x < 0 ? -1 : 1, v.seat.x < 0 ? 1 : -1]) {
      const q = CLB_spot(v, sd, { x: 0, z: 0 });
      if (!CLB_clear(v, q.x, q.z) || isWater(q.x, q.z)) continue;
      if (Math.abs(groundAt(q.x, q.z, v.pos.y + 0.6) - v.pos.y) > 0.5) continue;
      door = sd;
      x = q.x;
      z = q.z;
      break;
    }
  // off a boat, step onto whatever is dry within reach: the pier or jetty it lies along on either side, or the
  // beach off the bow. Only into the water when there is nothing there (it always used the driver's side, so a
  // boat moored with the jetty on the other side, or nosed up to the sand, left you swimming)
  if (v.kind === 'boat' && isWater(x, z)) {
    const fx = Math.sin(v.h),
      fz = Math.cos(v.h),
      lx = Math.cos(v.h),
      lz = -Math.sin(v.h),
      hw = v.def.wid / 2;
    const tries = [];
    for (const d of [hw + 0.7, hw + 1.5, hw + 2.6])
      for (const sd of [1, -1]) for (const a of [0, 0.4, -0.4]) tries.push([a * v.half, sd * d]);
    for (const a of [v.half + 1, v.half + 2.2, -v.half - 1.2]) tries.push([a, 0]);
    for (const [a, d] of tries) {
      const tx = v.pos.x + fx * a + lx * d,
        tz = v.pos.z + fz * a + lz * d;
      if (isWater(tx, tz)) continue;
      const q = { x: tx, z: tz };
      if (collideCircle(q, 0.35, groundAt(tx, tz) + 0.05, 1.8)) continue;
      x = tx;
      z = tz;
      break;
    }
  }
  const airborne = (v.kind === 'plane' || v.kind === 'heli') && !v.ground;
  SPR_dip(v, -1, -0.3); // (up on that side as your weight comes off)
  PL.veh = null;
  PL.state = 'foot';
  PL.enter = PL.climb = null;
  PL.x = x;
  PL.z = z;
  PL.y = Math.max(v.pos.y, groundAt(x, z, v.pos.y + 0.5));
  PL.vx = v.vel.x * (eject || airborne ? 0.8 : 0.3);
  PL.vz = v.vel.z * (eject || airborne ? 0.8 : 0.3);
  PL.vy = eject ? 5 : airborne ? Math.min(0, v.vel.y || 0) : 0;
  PL.h = v.h;
  PL.ground = false;
  PL.fallStart = PL.y;
  PL.visY = 0;
  PL.P.root.rotation.set(0, PL.h, 0);
  PL.P.root.visible = true;
  // a short step out of the door unless we were thrown or jumped from the sky
  PL.exitT = eject || airborne || v.speed > 4 || v.sink > 2 ? 1 : 0;
  if (PLR_exitFrom.distanceToSquared(PLR_v.set(x, PL.y, z)) > 36) PL.exitT = 1;
  if (door && PL.exitT < 1) {
    PL.h = v.h + door * 0.75;
    PL.clb = CLB_start(PL.P, v, door, {
      out: true,
      driver: true,
      at: { x, z, h: PL.h },
      wait: 0.2,
      T: WANTED.level > 0 ? 0.6 : 0.78,
    });
  }
  if (eject) {
    PLR_knock(PL.vx, PL.vz, 5, 2.2, 4 + v.speed * 0.2);
    hurt(clamp(v.speed * 1.5, 5, 60), 'Thrown off');
  }
  if (!PL.clb) sfx('door');
  setTouchMode('foot');
  if (typeof onExitVehicle === 'function') onExitVehicle(v);
}

let PLR_breakIn = null;
/* hooks the vehicle code calls */
function onCrash(v, imp) {
  if (v !== PL.veh) return;
  sfx('crash');
  CAM.shake = Math.min(1, CAM.shake + imp / 25);
  if (v.kind === 'bike' && imp > 12) {
    exitVehicle(true);
    v.down = true;
  } else if (imp > 22) hurt((imp - 22) * 1.5, 'Crash');
  if (imp > 8 && typeof crashCost === 'function') crashCost(v, imp);
}
function onVehicleHit(a, b, rv, ram) {
  const mine = a === PL.veh ? a : b === PL.veh ? b : null;
  if (!mine) return;
  const other = mine === a ? b : a;
  sfx('crash');
  CAM.shake = Math.min(1, CAM.shake + rv / 30);
  if (rv > 1.5) CAR_alarm(other);
  // a crime only when you did the ramming (ram > 0: a drove into b); a cruiser or police boat that runs into
  // you while it chases you is not on you
  const iRammed = ram === undefined || (mine === a ? ram >= 0 : ram <= 0);
  // one knock is one offence: the bounce and scrape after it (a second contact or two) do not count again
  const now = performance.now();
  if (other.def.police && rv > 5 && iRammed && !(now - (other.copHitAt || -1e9) < 1500)) {
    other.copHitAt = now;
    addWanted(1, other.kind === 'boat' ? 'Rammed a police boat' : 'Hit a police car');
  }
  if (mine.kind === 'bike' && rv > 10) {
    exitVehicle(true);
    mine.down = true;
  }
}
function onPedHit(v, p, sp) {
  if (v !== PL.veh || LAW_ok(p)) return;
  if (p.cop) addWanted(2, 'Hit an officer');
  else if (policeNear(v.pos.x, v.pos.z, 80) || (sp > 10 && Math.random() < 0.35)) addWanted(1, 'Hit and run');
}
/* the jet's ejection seat: the canopy goes and the seat's rocket fires you up and clear of the tail, and the
   parachute opens by itself a second later. Shot down in the air you live; flown into the ground you do not */
function PLR_eject(v) {
  exitVehicle(false);
  PL.x = v.pos.x;
  PL.z = v.pos.z;
  PL.y = v.pos.y + 2.5;
  PL.vx = v.vel.x * 0.3;
  PL.vz = v.vel.z * 0.3;
  PL.vy = 20;
  PL.fallStart = PL.y;
  PL.exitT = 1;
  PL.ejectT = 1.1;
  sfx('rocket');
  for (let i = 0; i < 8; i++)
    emit('smoke', v.pos.x, v.pos.y + 2.2, v.pos.z, rand(-1, 1), rand(1, 5), rand(-1, 1), 1);
  toast('Ejected! Your parachute opens by itself.', 2600);
}
function onExplosion(v) {
  if (v === PL.veh && v.def.jet && !v.ground && !v.crash) {
    PLR_eject(v);
    return;
  }
  if (v === PL.veh) {
    exitVehicle(true);
    hurt(200, 'Explosion');
  } else if (PL.state === 'foot' && d2(v.pos.x, v.pos.z, PL.x, PL.z) < 64) {
    // the blast throws you away from it
    const dx = PL.x - v.pos.x,
      dz = PL.z - v.pos.z,
      d = Math.hypot(dx, dz) || 1,
      f = 9 * (1 - d / 8) + 3;
    PLR_knock((dx / d) * f, (dz / d) * f, 4 + f * 0.4, 2.4, 6);
    hurt(60, 'Explosion', true);
  }
  // (bringing the police helicopter down is its own crime: see COPHELI_update)
  if (
    v.id !== 'policeheli' &&
    !LAW_ok(v) &&
    (v.driver === 'player' || d2(v.pos.x, v.pos.z, PL.x, PL.z) < 900)
  ) {
    if (policeNear(v.pos.x, v.pos.z, 100)) addWanted(1, 'Explosion');
  }
}

/* ---------------- per-frame update ---------------- */
let hornT = 0;
function updatePlayer(dt, t) {
  if (PL.state === 'dead') return;
  // slower through a scope, in step with its narrow view
  const sens = SET.sens * 0.0032 * (typeof WPN_scoped === 'function' && WPN_scoped() ? 0.14 : 1);
  CAM.yaw -= IN.lx * sens;
  CAM.pitch = clamp(CAM.pitch + IN.ly * sens * (SET.invert ? -1 : 1), -0.9, 1.25);
  if (IN.pressed.cam) {
    CAM.mode = (CAM.mode + 1) % 4;
    toast('🎥 ' + PLR_CAM_NAMES[CAM.mode], 900);
  }
  if (IN.pressed.radio && WPN.cur === 'charge' && PL.state === 'foot') CHG_det();
  else if (IN.pressed.radio && WPN.cur && PL.state === 'foot') WPN_reload();
  else if (IN.pressed.radio) {
    SET.radio = (SET.radio + 1) % STATIONS.length;
    saveSettings();
    toast(SET.radio ? '📻 ' + STATIONS[SET.radio].name : '📻 Radio off', 1800);
  }
  // aboard the Skyline: carried round with the train (metro.js)
  if (MET.ride) return MET_rideTick(dt);
  if (PL.crouch && (PL.state !== 'foot' || PL.indoor || PL.knock > 0 || PL.climb)) PLR_crouch(false);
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
  if (PL.clb && PL.seatT < 0.72) {
    // (one foot still in the road)
    C.thr = C.brk = C.steer = 0;
    C.hb = 1;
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
  if (PL.seatT >= 1) {
    BK_sit(PL.P, v);
    CAR_seat(PL.P, v, true);
    VH_hands(PL.P, v);
  }
  if (typeof DBY_pose === 'function') DBY_pose(PL.P); // a drive-by: the gun out of the window
  JET_gear(PL.P);
  // sliding in from the door: an arc from where we stood into the seat
  if (PL.seatT < 1 && PL.clb) {
    if (CLB_tick(PL.P, PL.clb, dt)) {
      PL.seatT = 1;
      PL.clb = null;
    } else PL.seatT = Math.min(0.99, PL.clb.u);
  } else if (PL.seatT < 1) {
    PL.seatT = Math.min(1, PL.seatT + dt / 0.38);
    const k = sstep(0, 1, PL.seatT),
      R = PL.P.root;
    R.position.set(
      lerp(PLR_seatFrom.x, v.seat.x, k),
      lerp(PLR_seatFrom.y, v.seat.y, k) + Math.sin(k * Math.PI) * 0.18,
      lerp(PLR_seatFrom.z, v.seat.z, k),
    );
    R.rotation.y = PLR_seatRot * (1 - k);
  }
  S.stats[v.kind === 'plane' || v.kind === 'heli' ? 'flown' : 'driven'] += v.speed * dt;
  // the fighter has an ejection seat: out at any height (the seat takes you high enough for the chute)
  if (IN.pressed.enter && v.def.jet && !v.ground && PL.seatT >= 1) {
    PLR_eject(v);
    return;
  }
  const canExit =
    v.kind === 'plane' || v.kind === 'heli' ? v.ground || v.pos.y - groundAt(v.pos.x, v.pos.z) > 25 : true;
  if (IN.pressed.enter && canExit && PL.seatT >= 1) {
    const fast = v.speed > 9 && v.kind !== 'plane' && v.kind !== 'heli';
    exitVehicle(fast);
    return;
  }
  // sunk: climb out and swim
  if (v.sink > 2) exitVehicle(false);
}

/* rotate the body (pitch forward, roll sideways) around a point pivot metres up, so it does not swing round the feet */
function PLR_pose(P, pitch, roll, pivot) {
  const R = P.root,
    s = R.scale.x,
    h = PL.h;
  R.rotation.set(pitch, h, roll);
  const ax = -pivot * Math.sin(roll),
    b = pivot * Math.cos(roll);
  const by = b * Math.cos(pitch),
    bz = b * Math.sin(pitch);
  const wx = ax * Math.cos(h) + bz * Math.sin(h),
    wz = -ax * Math.sin(h) + bz * Math.cos(h);
  R.position.set(PL.x - wx * s, PL.y + PL.visY + (pivot - by) * s, PL.z - wz * s);
}
function PLR_arms(P, x, z) {
  P.armL.g.rotation.x = x;
  P.armR.g.rotation.x = x;
  P.armL.g.rotation.z = z;
  P.armR.g.rotation.z = -z;
}

/* off your feet: a falling body (ragdoll.js), thrown, sliding and coming to rest, then up again from however you
   landed. Also how you go down for good (main.js playTick) */
function PLR_fall(dt, P) {
  if (!P.rag || PL.kick) {
    const o = {
      vx: PL.vx,
      vy: PL.vy,
      vz: PL.vz,
      how: PL.kick || 'fall',
      spin: clamp(PL.tumbleV, -6, 6),
      limp: S.health <= 0,
    };
    PL.kick = null;
    if (P.rag) RAG_shove(P, o);
    else {
      P.root.position.set(PL.x, PL.y + PL.visY, PL.z);
      P.root.rotation.y = PL.h;
      RAG_start(P, o);
    }
  }
  const R = RAG_step(P, dt);
  PL.x = R.px;
  PL.y = R.py - 0.11 * R.s;
  PL.z = R.pz;
  PL.h = R.h;
  PL.vx = R.vx;
  PL.vy = R.vy;
  PL.vz = R.vz;
  PL.ground = R.ground;
  PL.visY = 0;
  PL.fallStart = PL.y;
  PL.tumble = PL.tumbleV = 0;
  if (R.hit > 2.5) {
    sfx('thud');
    if (R.hit > 5 && Q().env) emit('dust', PL.x, PL.y + 0.2, PL.z, 0, 0.6, 0, 4);
  }
  return R;
}
function PLR_knockUpdate(dt, P) {
  PL.knock -= dt;
  const R = PLR_fall(dt, P);
  if (R.sea && R.py < WATER_Y) {
    // landed in the sea: come up and swim
    PL.knock = 0;
    PL.vy *= 0.3;
    PL.swim = false;
    PL.y = R.py - 0.6;
    RAG_clear(P);
    return;
  }
  // still flying or rolling: stay down until it is over
  if (PL.knock <= 0 && (!R.ground || R.fast > 2.5) && R.t < 7) PL.knock = 0.05;
  if (PL.knock <= 0) {
    PL.knock = 0;
    const o = RAG_rise(P);
    PL.x = o.x;
    PL.y = o.y;
    PL.z = o.z;
    PL.h = o.h;
    PL.vx = PL.vy = PL.vz = 0;
    PL.rise = o;
    PL.getUp = PL.upT = o.prone ? 1.15 : 0.95;
    PLR_riseUpdate(1e-3, P);
  }
}
function PLR_riseUpdate(dt, P) {
  PL.getUp -= dt;
  PL.y = groundAt(PL.x, PL.z, PL.y + 0.5);
  PL.fallStart = PL.y;
  PL.ground = true;
  RAG_ease(P, 0);
  animPerson(P, dt, 'idle', 0);
  P.head.rotation.x = RAG_getup(P, clamp(1 - PL.getUp / PL.upT, 0, 1), PL.rise.prone);
  P.head.rotation.y = 0;
  RAG_ease(P, dt);
  P.root.rotation.set(0, PL.h, 0);
  P.root.position.set(PL.x, PL.y, PL.z);
  if (PL.getUp <= 0) {
    PL.getUp = 0;
    PL.rise = null;
    P.head.rotation.x = 0;
  }
}

/* is there a ledge in front we can pull ourselves up onto? (low walls, benches, pier edges from the water) */
function PLR_tryClimb() {
  const fx = Math.sin(PL.h),
    fz = Math.cos(PL.h);
  const px = PL.x + fx * 0.75,
    pz = PL.z + fz * 0.75;
  const top = groundAt(px, pz, PL.y + 2.3);
  const up = top - PL.y;
  if (up < 0.5 || up > 2.05) return false;
  // the ground right where we stand must be low (we are facing a ledge, not standing on a slope)
  if (groundAt(PL.x, PL.z, PL.y + 0.3) > PL.y + 0.3) return false;
  // room to stand up there?
  PLR_probe.x = PL.x + fx * 0.85;
  PLR_probe.z = PL.z + fz * 0.85;
  collideCircle(PLR_probe, 0.3, top + 0.05, 1.6);
  if (d2(PLR_probe.x, PLR_probe.z, PL.x + fx * 0.85, PL.z + fz * 0.85) > 0.04) return false;
  PL.climb = {
    t: 0,
    dur: 0.3 + up * 0.22,
    x0: PL.x,
    y0: PL.y,
    z0: PL.z,
    x1: PLR_probe.x,
    y1: top,
    z1: PLR_probe.z,
  };
  PL.vx = PL.vz = PL.vy = 0;
  PL.swim = false;
  PL.jumpBuf = 0;
  sfx('jump');
  return true;
}
function PLR_climbUpdate(dt, P) {
  const C = PL.climb;
  C.t += dt / C.dur;
  const k = Math.min(1, C.t);
  // pull up first, then swing the legs over
  const ku = sstep(0, 0.65, k),
    kf = sstep(0.45, 1, k);
  PL.x = lerp(C.x0, C.x1, kf);
  PL.z = lerp(C.z0, C.z1, kf);
  PL.y = lerp(C.y0, C.y1, ku);
  PL.visY = 0;
  animPerson(P, dt, k < 0.6 ? 'air' : 'walk', 1.5);
  if (k < 0.6) PLR_arms(P, -2.7 + ku * 1.2, 0.25);
  PLR_pose(P, 0.25 * Math.sin(k * Math.PI), 0, 0.9);
  if (k >= 1) {
    PL.climb = null;
    PL.ground = true;
    PL.vy = 0;
    PL.fallStart = PL.y;
  }
}

// the middle of you, for anyone looking or aiming at you: lower crouched, in a car, or down on the ground
function PLR_tgtY() {
  return PL.veh ? 0.9 : PL.knock > 0 ? 0.4 : PL.crouch ? 0.75 : 1.2;
}
// crouch down or stand up (a hint the first time, while help is on)
const PLR_CROUCH = { told: false };
function PLR_crouch(on) {
  if (PL.crouch === on) return;
  PL.crouch = on;
  $('touch').classList.toggle('crouched', on);
  const sp = document.querySelector('#touch .tb.crouch span');
  if (sp) sp.textContent = on ? 'STAND' : 'CROUCH';
  if (on && !PLR_CROUCH.told && SET.help) {
    PLR_CROUCH.told = true;
    toast(
      'Crouching: slow, but hard to see and a smaller target. Sneak into Fort Palmora this way and they only ' +
        'raise the alarm if someone spots you.' +
        (IN.mode === 'touch' ? ' STAND to get up.' : IN.mode === 'pad' ? ' B to stand.' : ' Z to stand.'),
      6500,
    );
  }
}
function footUpdate(dt, t) {
  const P = PL.P;
  if (PL.clb && (PL.exitT >= 1 || PL.knock > 0 || PL.swim || PL.clb.v.dead)) {
    PL.clb = null;
    PL.exitT = 1;
  }
  if (PL.knock > 0) return PLR_knockUpdate(dt, P);
  if (PL.rise) return PLR_riseUpdate(dt, P);
  if (PL.climb) return PLR_climbUpdate(dt, P);
  if (PL.getUp > 0) PL.getUp -= dt;
  if (PL.exitT < 1 && !PL.clb) PL.exitT = Math.min(1, PL.exitT + dt / 0.34);
  const locked = PL.getUp > 0 || PL.exitT < 1;
  // camera-relative stick
  const fx = Math.sin(CAM.yaw),
    fz = Math.cos(CAM.yaw);
  const ix = locked ? 0 : IN.mx,
    iy = locked ? 0 : IN.my;
  let mx = fx * iy - fz * ix,
    mz = fz * iy + fx * ix;
  let ml = Math.hypot(mx, mz);
  if (ml > 1) ((mx /= ml), (mz /= ml), (ml = 1));
  // walking round to a vehicle door
  if (PL.enter) {
    if (PLR_enterWalk(dt, ml)) {
      mx = PLR_dir.x;
      mz = PLR_dir.z;
      ml = 1;
    }
    if (PL.state !== 'foot') return;
  }
  const water = isWater(PL.x, PL.z) && PL.y < WATER_Y + 0.3;
  if (water && !PL.swim) {
    // hitting the water: a splash that scales with the speed
    const sp = -PL.vy;
    if (sp > 3) {
      emit('spray', PL.x, WATER_Y + 0.1, PL.z, 0, 2 + sp * 0.25, 0, Math.min(24, 6 + sp));
      sfx('splash');
      if (sp > 25 && !PL.para) hurt(clamp((sp - 25) * 3, 0, 60), 'Belly flop');
    }
    PL.para = PL.freefall = false;
    PL.foldT = canopy.visible ? 1 : 0;
  }
  PL.swim = water;
  /* crouching (Z, the controller's B, CROUCH on a phone): low and slow, hard to see and a smaller target, for
     slipping past guards. Up again to sprint (the run key, not a phone's stick pushed far) or to jump; anything
     else that takes you off your feet stands you up too */
  // (never Ctrl: with W held down as well, the browser closes the tab)
  const duck = IN.pressed.down || IN.pressed.crouch || (IN.pressed.horn && IN.mode === 'pad');
  if (duck && !locked && !water && PL.ground && !PL.para) PLR_crouch(!PL.crouch);
  if (
    PL.crouch &&
    (water ||
      PL.para ||
      PL.freefall ||
      IN.pressed.jump ||
      (ml > 0.3 && (keys.ShiftLeft || keys.ShiftRight || (PAD.s && (PAD.s.b[2] > 0.5 || PAD.s.b[10] > 0.5)))))
  )
    PLR_crouch(false);
  // stamina: sprinting (or swimming fast) spends it, resting brings it back; empty means a short breather
  if (PL.stamina <= 0.01) PL.tired = true;
  else if (PL.stamina > 0.3) PL.tired = false;
  const spd0 = Math.hypot(PL.vx, PL.vz);
  const sprint =
    IN.held.sprint && !PL.tired && ml > 0.3 && !PL.para && !PL.freefall && !WPN_aiming() && !PL.crouch;
  if (sprint && spd0 > 1) {
    PL.stamina -= dt * (water ? 0.13 : 0.1);
    PL.restT = 0;
  } else {
    PL.restT += dt;
    if (PL.restT > 0.7) PL.stamina += dt * (spd0 < 0.5 ? 0.28 : 0.17);
  }
  PL.stamina = clamp(PL.stamina, 0, 1);
  // target speed
  const analog = IN.mode !== 'kb' && !PL.enter;
  let top = water ? (sprint ? 3.4 : 2.2) : sprint ? 7.6 : analog && ml < 0.55 ? 1.1 + (ml / 0.55) * 1.0 : 4.6;
  if (PL.landT > 0) {
    PL.landT -= dt;
    top *= 0.4;
  }
  if (S.health < 25 && !water) top *= 0.85; // hurt: a slower, heavier step
  if (WPN_aiming() && !water) top = Math.min(top, 2.5); // gun up: a steady walk
  if (PL.crouch) top = Math.min(top, analog && ml < 0.55 ? 0.5 + ml * 1.9 : 1.6); // creeping
  if (PL.freefall) top = 9;
  // turning: quick when slow, wider arcs at a sprint
  let want = PL.h;
  const aimH = water ? null : WPN_faceH(); // gun up: face the aim and walk any way (strafe)
  if (aimH !== null) want = aimH;
  else if (ml > 0.08) want = Math.atan2(mx, mz);
  const dh = wrapA(want - PL.h);
  const maxTurn = aimH !== null ? 18 : water ? 4 : PL.freefall ? 3 : !PL.ground ? 5 : spd0 > 6 ? 7.5 : 12;
  const turn = PL.para ? 0 : clamp(dh * Math.min(1, dt * 14), -maxTurn * dt, maxTurn * dt);
  PL.h = wrapA(PL.h + turn);
  // velocity: ease toward the target; a sharp turn at speed bleeds speed first instead of snapping round
  let mag = ml > 0.08 ? top : 0;
  if (PL.ground && !water && spd0 > 3 && ml > 0.08) mag *= 0.35 + 0.65 * Math.max(0, Math.cos(dh));
  const tvx = ml > 0.08 ? (mx / ml) * mag : 0,
    tvz = ml > 0.08 ? (mz / ml) * mag : 0;
  if (!PL.para) {
    let a;
    if (water) a = 5;
    else if (PL.freefall) a = 5;
    else if (!PL.ground) a = 3.5;
    else a = mag * mag > spd0 * spd0 ? (sprint ? 15 : 19) : 26;
    let dvx = (tvx - PL.vx) * Math.min(1, dt * 13),
      dvz = (tvz - PL.vz) * Math.min(1, dt * 13);
    const dl = Math.hypot(dvx, dvz),
      cap = a * dt;
    if (dl > cap) ((dvx *= cap / dl), (dvz *= cap / dl));
    PL.vx += dvx;
    PL.vz += dvz;
  }
  // jump (with a little grace after leaving a ledge and before landing), or pull up onto a ledge
  PL.coyote = PL.ground && !water ? 0.12 : PL.coyote - dt;
  PL.jumpBuf = IN.pressed.jump && !locked ? 0.15 : PL.jumpBuf - dt;
  const g0 = groundAt(PL.x, PL.z, PL.y + 0.3);
  if (PL.jumpBuf > 0 && (PL.coyote > 0 || water) && !PL.para) {
    if (PLR_tryClimb()) return PLR_climbUpdate(0, P);
    if (!water) {
      PL.vy = CHT.jump ? 17 : 6.2 + (spd0 > 6 ? 0.6 : 0);
      PL.ground = false;
      PL.coyote = 0;
      PL.jumpBuf = 0;
      PL.fallStart = PL.y;
      sfx('jump');
    }
  }
  // free fall and the parachute
  const high = PL.y - g0;
  // after an ejection the chute opens by itself
  if (PL.ejectT > 0 && (PL.ejectT -= dt) <= 0 && !PL.ground && !water && !PL.para && high > 3)
    PLR_openChute();
  if (!PL.ground && !water && !PL.para) {
    if (!PL.freefall && high > 7 && PL.vy < -7) {
      PL.freefall = true;
      if (high > 22 && SET.help && !PLR_hinted) {
        PLR_hinted = true;
        toast(
          MOBILE ? '🪂 Tap JUMP to open your parachute' : '🪂 Press Space (or F) to open your parachute',
          2600,
        );
      }
    }
    if (high > 6 && PL.vy < -2 && (IN.pressed.enter || IN.pressed.jump)) PLR_openChute();
    // the automatic opener, as on a real skydiver's rig: still falling fast this near the ground, it fires the
    // chute itself, at the last height the canopy can still slow you to a safe landing from (it needs about
    // 0.44 m for every m/s; it was certain death to bail out of a helicopter and not know to open it). Only in a
    // real free fall, from over 25 m: a jump off a wall still lands as a jump
    else if (PL.freefall && PL.fallStart - g0 > 25 && PL.vy < -14 && high > 3 && high < 3 + 0.45 * -PL.vy) {
      PLR_openChute();
      toast('🪂 Your chute opened itself', 1800);
    }
  }
  if (PL.para) {
    // steer with left/right, pull back to flare (slower and flatter), push forward to dive
    PL.paraT = Math.min(1, PL.paraT + dt / 0.8);
    const steer = locked ? 0 : IN.mx,
      pull = locked ? 0 : IN.my;
    const turnR = -steer * 1.15 * dt;
    PL.h = wrapA(PL.h + turnR);
    const fwd = (6.5 + pull * 2.6) * PL.paraT,
      sink = -(4.3 + pull * 1.1);
    PL.vx = damp(PL.vx, Math.sin(PL.h) * fwd, 1.6, dt);
    PL.vz = damp(PL.vz, Math.cos(PL.h) * fwd, 1.6, dt);
    PL.vy = damp(PL.vy, sink, 1.2 + PL.paraT * 3.5, dt);
    PL.lean = damp(PL.lean, steer * 0.3, 3, dt);
  }
  // gravity, or floating in the water
  if (water) {
    const surf = WATER_Y - 0.55 + Math.sin(t * 1.9) * 0.04;
    PL.vy += ((surf - PL.y) * 26 - PL.vy * 6.5) * dt;
    PL.ground = true;
    PL.freefall = false;
  } else if (!PL.para) {
    PL.vy -= GRAV * dt;
    if (PL.freefall) PL.vy = Math.max(PL.vy, -46); // terminal speed
  }
  const ox = PL.x,
    oy = PL.y,
    oz = PL.z;
  PL.x += PL.vx * dt;
  PL.z += PL.vz * dt;
  PL.y += PL.vy * dt;
  // walls and parked/slow vehicles
  collideCircle(PL, 0.35, PL.y, 1.7);
  for (const v of VEHICLES) {
    if (Math.abs(v.pos.x - PL.x) > 8 || Math.abs(v.pos.z - PL.z) > 8 || Math.abs(v.pos.y - PL.y) > 2.5)
      continue;
    const f = Math.sin(v.h),
      c = Math.cos(v.h);
    for (let s = -1; s <= 1; s++) {
      const cx = v.pos.x + f * v.half * s,
        cz = v.pos.z + c * v.half * s;
      const dx = PL.x - cx,
        dz = PL.z - cz,
        d = Math.hypot(dx, dz),
        rr = v.radius + 0.35;
      if (d < rr && d > 1e-4) {
        const sp = v.speed;
        if (sp > 4.5 && (v.vel.x * -dx + v.vel.z * -dz) / (sp * d) > 0.3) {
          // run over: thrown along with the car, spinning
          PLR_knock(v.vel.x, v.vel.z, 1.5, 2.4, 0, 'car');
          hurt(sp * 2.4, 'Hit by a car');
          sfx('thud');
          CAM.shake = Math.min(1, CAM.shake + sp / 25);
          if (v.ai && v.ai.mode === 'traffic') v.ctl.brk = 1;
          return;
        }
        PL.x = cx + (dx / d) * rr;
        PL.z = cz + (dz / d) * rr;
      }
    }
  }
  // people on the pavement: shoulder past them instead of walking through
  if (!PL.indoor)
    for (const p of PEDS) {
      if (p.state === 'knocked') continue;
      const dx = PL.x - p.x,
        dz = PL.z - p.z;
      if (dx * dx + dz * dz > 0.42 || Math.abs(p.y - PL.y) > 1.2) continue;
      const d = Math.hypot(dx, dz) || 1e-3,
        pen = 0.65 - d;
      if (pen <= 0) continue;
      PL.x += (dx / d) * pen * 0.45;
      PL.z += (dz / d) * pen * 0.45;
      p.x -= (dx / d) * pen * 0.55;
      p.z -= (dz / d) * pen * 0.55;
    }
  // ground: step up curbs and steps, slide along anything too tall
  let g = groundAt(PL.x, PL.z, PL.y + 0.5);
  const step = water ? 1.3 : PL.ground ? 0.62 : 0.4;
  if (g > PL.y + step) {
    const nz = PL.z;
    PL.z = oz; // keep the sideways part of the move
    g = groundAt(PL.x, PL.z, PL.y + 0.5);
    if (g > PL.y + step) {
      PL.x = ox;
      PL.z = nz;
      g = groundAt(PL.x, PL.z, PL.y + 0.5);
      if (g > PL.y + step) {
        PL.z = oz;
        g = groundAt(PL.x, PL.z, PL.y + 0.5);
      }
    }
  }
  if (water) {
    if (PL.y < g) {
      PL.y = g;
      PL.vy = Math.max(0, PL.vy);
    }
  } else {
    if (PL.y <= g) {
      if (!PL.ground) PLR_land(g, P);
      else if (g - oy > 0.04) PL.visY -= g - oy; // stepped up: let the body follow smoothly
      PL.y = g;
      PL.vy = 0;
      PL.ground = true;
      PL.fallStart = PL.y;
    } else if (PL.ground && PL.vy <= 0.01 && PL.y - g < 0.5) {
      // stepped down a curb: stick to the ground instead of a tiny fall
      PL.visY += Math.max(0, oy - g);
      PL.y = g;
      PL.vy = 0;
    } else {
      if (PL.ground) PL.fallStart = PL.y;
      PL.ground = false;
    }
  }
  if (PL.knock > 0) return; // a hard landing knocked us down
  if (!PL.ground) PL.fallStart = Math.max(PL.fallStart, PL.y);
  PL.visY = clamp(damp(PL.visY, 0, 15, dt), -0.6, 0.6);
  // pose: lean into turns and with acceleration; free fall flat out; hanging under the canopy
  // (on the ground, as fast as they have really gone: up against a wall they stand, they do not run on the spot)
  let spd = Math.hypot(PL.vx, PL.vz);
  if (PL.ground && !water && dt > 0) spd = Math.min(spd, Math.hypot(PL.x - ox, PL.z - oz) / dt + 0.05);
  const acc = (spd - PL.lastSpd) / Math.max(dt, 1e-3);
  PL.lastSpd = spd;
  const turnRate = turn / Math.max(dt, 1e-3);
  if (!PL.para)
    PL.lean = damp(PL.lean, PL.ground && !water ? clamp(-turnRate * spd * 0.011, -0.2, 0.2) : 0, 8, dt);
  PL.pitchLean = damp(
    PL.pitchLean,
    PL.ground && !water && !locked ? clamp(acc * 0.012, -0.12, 0.14) : 0,
    6,
    dt,
  );
  S.stats.walked += spd * dt;
  const mode = water
    ? 'swim'
    : PL.para
      ? 'sit'
      : !PL.ground
        ? 'air'
        : PL.crouch
          ? 'crouch'
          : spd > 5.5
            ? 'run'
            : spd > 0.35
              ? 'walk'
              : 'idle';
  animPerson(P, dt, mode, spd);
  if (PL.freefall) {
    PLR_arms(P, -1.2, 1.25); // spread-eagle
    PLR_pose(P, 1.25, PL.lean, 0.95);
  } else if (PL.para) {
    PLR_arms(P, -2.75, 0.35); // hands up on the toggles
    PLR_pose(P, Math.sin(t * 1.3) * 0.05 - (IN.my || 0) * 0.08, PL.lean * 0.6, 1.5);
  } else PLR_pose(P, PL.pitchLean, PL.lean, 0.9);
  WPN_pose(P);
  JET_gear(P);
  // stepping out of a vehicle: glide from the seat to the kerb
  if (PL.clb) {
    const C = PL.clb;
    C.at.x = PL.x;
    C.at.z = PL.z;
    // (out on both feet and off already: no need to see the door shut)
    if (CLB_tick(P, C, dt) || (C.u < 0.14 && Math.hypot(IN.mx, IN.my) > 0.4)) {
      PL.exitT = 1;
      PL.clb = null;
      PL.h = P.root.rotation.y;
    }
  } else if (PL.exitT < 1) {
    const k = sstep(0, 1, PL.exitT),
      R = P.root;
    R.position.set(
      lerp(PLR_exitFrom.x, PL.x, k),
      lerp(PLR_exitFrom.y, PL.y, k) + Math.sin(k * Math.PI) * 0.1,
      lerp(PLR_exitFrom.z, PL.z, k),
    );
  }
  PLR_canopyUpdate(dt);
  // footsteps and swim strokes
  if (PL.ground && !water && spd > 0.5) {
    if (P.stepHit) {
      sfx('step'); // as each heel comes down
      if (WEATHER.wet > 0.45 && !PL.indoor && !onPier(PL.x, PL.z)) FX_footSplash(P, PL.h, spd > 5.5);
    }
  } else if (water && spd > 0.6) {
    PL.swimT -= dt;
    if (PL.swimT < 0) {
      PL.swimT = spd > 2.8 ? 0.55 : 0.8;
      sfx('step');
      if (Q().env)
        emit('spray', PL.x + Math.sin(PL.h) * 0.6, WATER_Y + 0.05, PL.z + Math.cos(PL.h) * 0.6, 0, 1.2, 0, 2);
    }
  }
  // get into a vehicle
  if (IN.pressed.enter && !PL.para && !PL.freefall && !PL.indoor && !PL.enter && !locked) {
    const v = nearestVehicle(3.2);
    if (v) PLR_startEnter(v);
  }
}
/* touching down after a jump or a fall */
function PLR_openChute() {
  PL.para = true;
  PL.freefall = false;
  PL.paraT = 0;
  PL.foldT = 0;
  canopy.visible = true;
  sfx('door');
}
function PLR_land(g, P) {
  const fall = PL.fallStart - g;
  const wasPara = PL.para;
  if (wasPara) {
    // a few running steps to bleed off the glide, not a slide off the roof
    PL.foldT = 1;
    PL.landT = 0.3;
    PL.vx *= 0.4;
    PL.vz *= 0.4;
  }
  PL.para = PL.freefall = false;
  PLR_hinted = false;
  if (fall > 1.4) {
    sfx('land');
    // knees soak it up: the anim eases them back out
    const dip = Math.min(0.22, fall * 0.03);
    P.body.position.y -= dip;
    P.legL.knee.rotation.x += dip * 4;
    P.legR.knee.rotation.x += dip * 4;
    P.legL.g.rotation.x -= dip * 2;
    P.legR.g.rotation.x -= dip * 2;
  }
  if (fall > 3.5 && !wasPara) PL.landT = Math.min(0.45, (fall - 3) * 0.06);
  if (fall > 4.5 && Q().env) emit('dust', PL.x, g + 0.1, PL.z, 0, 0.5, 0, 5);
  if (wasPara && PL.vy < -9) {
    hurt((-PL.vy - 9) * 6, 'Hard landing');
    CAM.shake = Math.min(1, CAM.shake - PL.vy / 40);
  }
  if (fall > 7 && !wasPara) {
    hurt((fall - 7) * 7, 'Fall');
    CAM.shake = Math.min(1, CAM.shake + fall / 30);
  }
  if (fall > 11 && !wasPara && PL.state === 'foot' && S.health > 0) {
    // too far: legs give way
    PL.y = g;
    PLR_knock(PL.vx * 0.5, PL.vz * 0.5, 1.5, 1.4, 2);
  }
}
/* the canopy opens with a pop, banks into turns, and crumples when you land */
function PLR_canopyUpdate(dt) {
  if (!canopy) return;
  if (PL.para) {
    const k = PL.paraT;
    const o = 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2); // ease out with a little overshoot
    canopy.visible = true;
    canopy.scale.set(Math.max(0.05, o), Math.max(0.05, Math.min(1, k * 2)), Math.max(0.05, o));
    canopy.rotation.z = damp(canopy.rotation.z, PL.lean * 0.6, 3, dt); // banks into the turn
    canopy.rotation.x = 0;
  } else if (PL.foldT > 0) {
    PL.foldT = Math.max(0, PL.foldT - dt / 0.6);
    const k = PL.foldT;
    canopy.scale.set(k, k * k, 0.4 + k * 0.6);
    canopy.rotation.x = -(1 - k) * 1.1; // falls in behind you
    canopy.visible = k > 0;
  } else canopy.visible = false;
}

/* ---------------- camera ---------------- */
const _cd = new V3(),
  _ct = new V3();
const PLR_cam = { tgt: new V3(), d: 4, col: 99, shT: 0, sq: 0 };
function onWheel(dy) {
  CAM.dist = clamp(CAM.dist + dy * 0.001, 0.6, 2.2);
}
/* how far the camera can back off from the target along a direction before it would touch a wall:
   a thick ray (centre plus 4 offset rays) so it never peeks through corners */
function PLR_camRay(tx, ty, tz, cx, cy, cz) {
  let f = segBlock(tx, ty, tz, cx, cy, cz);
  const dx = cx - tx,
    dz = cz - tz,
    l = Math.hypot(dx, dz) || 1;
  const rx = (-dz / l) * 0.32,
    rz = (dx / l) * 0.32;
  f = Math.min(f, segBlock(tx, ty, tz, cx + rx, cy, cz + rz));
  f = Math.min(f, segBlock(tx, ty, tz, cx - rx, cy, cz - rz));
  f = Math.min(f, segBlock(tx, ty, tz, cx, cy + 0.3, cz));
  f = Math.min(f, segBlock(tx, ty, tz, cx, cy - 0.25, cz));
  return f;
}
function PLR_setHead(on) {
  if (PLR_headShown === on || !PL.P) return;
  PLR_headShown = on;
  PL.P.head.visible = on;
}
function PLR_setNear(n) {
  if (Math.abs(camera.near - n) < 1e-3) return false;
  camera.near = n;
  return true;
}
function updateCamera(dt) {
  if (MET.ride && STATE === 'play') return MET_rideCam(dt);
  const v = PL.veh;
  const dead = STATE === 'dead';
  // (the view holds where you look while a drive-by gun is out of the window)
  const looking =
    performance.now() - IN.lastLook < 1500 ||
    (v && typeof DBY !== 'undefined' && DBY.ok && DBY.raise > 0.3) ||
    (v && v.def.fireTruck && typeof FT_spray !== 'undefined' && FT_spray > 0);
  if (dead) {
    // knocked out: drift up and round slowly
    CAM.yaw += dt * 0.12;
    CAM.pitch = damp(CAM.pitch, 0.6, 0.8, dt);
  }
  // the sniper's scope: through it, from the eye
  const scope = !dead && typeof WPN_scoped === 'function' && WPN_scoped();
  const fp =
    (CAM.mode === 3 || scope) &&
    !dead &&
    !PL.indoor &&
    PL.exitT >= 1 &&
    PL.seatT >= 1 &&
    !PL.knock &&
    !PL.rise;
  PLR_setHead(!fp);
  CAR_cockpit(fp && v && v.carG && !v.dead ? v : null, dt);
  BK_cockpit(fp && v && v.bikeG && !v.dead ? v : null, dt);
  CAR_window(v && v.carG && !v.dead && DBY.raise > 0.12 ? v : null, DBY.side);
  let projDirty = false;
  // shake: smooth wobble rather than per-frame noise
  PLR_cam.shT += dt * 32;
  const shx = (Math.sin(PLR_cam.shT * 1.1) + Math.sin(PLR_cam.shT * 2.3) * 0.5) * CAM.shake * 0.17,
    shy = (Math.sin(PLR_cam.shT * 1.7 + 1) + Math.sin(PLR_cam.shT * 3.1) * 0.5) * CAM.shake * 0.17;
  CAM.shake = Math.max(0, CAM.shake - dt * 2.5);
  if (fp) {
    PLR_fpCamera(dt, v, looking);
    camera.position.x += shx * 0.3;
    camera.position.y += shy * 0.3;
    projDirty = PLR_setNear(0.08);
  } else {
    const mult = [1, 1.6, 0.65, 0.65][CAM.mode] * CAM.dist;
    let dist, hgt, tx, ty, tz;
    if (v) {
      const big =
        v.kind === 'plane'
          ? v.def.jet
            ? 21
            : 15
          : v.kind === 'heli'
            ? 14
            : v.kind === 'boat'
              ? 9
              : v.kind === 'bike'
                ? 5
                : 5.2 + v.def.len * 0.5;
      dist = big * mult;
      // the tank: from high over the turret, so the gun's aim clears it and reaches down the street
      hgt =
        v.kind === 'plane' || v.kind === 'heli'
          ? 3.5
          : v.kind === 'bike'
            ? 1.5
            : v.def.tank
              ? v.def.hgt + 1.9
              : v.def.hgt + 0.4;
      tx = v.pos.x;
      ty = (v.kind === 'car' && v.spr && v.spr.on ? v.spr.y : v.pos.y) + hgt; // (not jolted by a kerb)
      tz = v.pos.z;
      if (!looking && !dead) {
        // swing in behind the vehicle (or behind its motion when sliding)
        let want = v.h;
        if (v.kind === 'car' || v.kind === 'bike' || v.kind === 'boat') {
          if (v.spd > 6) want = v.h + wrapA(Math.atan2(v.vel.x, v.vel.z) - v.h) * 0.4;
        }
        const rate = v.kind === 'plane' ? 4 : 2.2 + clamp(v.speed / 12, 0, 1.6);
        CAM.yaw += wrapA(want - CAM.yaw) * Math.min(1, dt * rate);
        const wantPitch =
          v.kind === 'plane'
            ? 0.12 - Math.asin(clamp(v.vel.y / Math.max(1, v.spd), -1, 1)) * 0.8
            : v.def.tank
              ? 0.04
              : 0.16;
        CAM.pitch += (wantPitch - CAM.pitch) * Math.min(1, dt * 2);
      }
    } else {
      dist = (PL.indoor ? 3.3 : PL.swim ? 4.6 : 4.2) * mult * (1 - 0.34 * WPN.zoom);
      if (PL.para) dist = Math.max(dist, 7.5);
      else if (PL.freefall) dist = Math.max(dist, 6);
      hgt = PL.swim ? 0.9 : PL.knock > 0 || dead ? 0.6 : PL.crouch ? 1.15 : 1.6;
      tx = PL.x;
      ty = PL.y + hgt;
      tz = PL.z;
      if (PL.para) ty -= 0.3;
      // touch and controller: ease the view round behind you as you run forward; always under a canopy
      if (!looking && !dead && STATE === 'play') {
        const spd = Math.hypot(PL.vx, PL.vz),
          rel = wrapA(PL.h - CAM.yaw);
        if (PL.para || PL.freefall) CAM.yaw += rel * Math.min(1, dt * 1.4);
        else if (IN.mode !== 'kb' && spd > 1.5 && Math.abs(rel) < 1.3)
          CAM.yaw += rel * Math.min(1, dt * 0.7 * Math.min(1, spd / 4.6));
        if (PL.para) CAM.pitch = damp(CAM.pitch, 0.3, 1, dt);
        else if (PL.freefall) CAM.pitch = damp(CAM.pitch, 0.5, 1, dt);
      }
    }
    // look behind (hold): flip the view, no smoothing so it reads instantly
    const back = IN.held.back && !dead;
    const yaw = back ? (v ? v.h : PL.h) : CAM.yaw,
      pitch = back ? 0.12 : CAM.pitch;
    const sgn = back ? -1 : 1;
    // the point we orbit lags a touch behind the body: softer jumps, steps and bumps
    const T = PLR_cam.tgt;
    if (CAM.snap) {
      T.set(tx, ty, tz);
      PLR_cam.d = dist;
      PLR_cam.col = 99;
      CAM.snap = false;
    } else {
      const kh = v ? 22 : 26,
        kv = v ? 12 : 9;
      T.x = damp(T.x, tx, kh, dt);
      T.z = damp(T.z, tz, kh, dt);
      T.y = damp(T.y, ty, kv, dt);
      // never trail too far (fast cars, planes)
      const ox = T.x - tx,
        oy = T.y - ty,
        oz = T.z - tz,
        ol = Math.hypot(ox, oy, oz),
        maxLag = v ? 1.2 : 0.6;
      if (ol > maxLag) T.set(tx + (ox / ol) * maxLag, ty + (oy / ol) * maxLag, tz + (oz / ol) * maxLag);
    }
    // the wanted distance eases between views and vehicles
    PLR_cam.d = damp(PLR_cam.d, dist, 3.5, dt);
    const want = PLR_cam.d;
    // backed against a wall: rise up and look down over the head instead of staring into the hair
    _cd.set(sgn * Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), sgn * Math.cos(yaw) * Math.cos(pitch));
    const lx = T.x + _cd.x * 4,
      ly = T.y + _cd.y * 4 + 0.2,
      lz = T.z + _cd.z * 4;
    const f0 = segBlock(T.x, T.y, T.z, T.x - _cd.x * want, T.y - _cd.y * want + 0.25, T.z - _cd.z * want);
    const sq = f0 >= 1 ? 0 : clamp(1 - (f0 * want - 0.35) / Math.max(1.5, want * 0.6), 0, 1);
    PLR_cam.sq = damp(PLR_cam.sq || 0, sq, sq > (PLR_cam.sq || 0) ? 10 : 2.5, dt);
    const pe = Math.min(1.3, pitch + PLR_cam.sq * 0.65 * (v ? 0.5 : 1));
    _cd.set(sgn * Math.sin(yaw) * Math.cos(pe), -Math.sin(pe), sgn * Math.cos(yaw) * Math.cos(pe));
    // over-the-shoulder offset on foot
    const shoulder = v || PL.para || PL.freefall ? 0 : 0.42 + PLR_cam.sq * 0.2 + WPN.zoom * 0.18;
    const sx = -Math.cos(yaw) * shoulder * sgn,
      sz = Math.sin(yaw) * shoulder * sgn;
    let cx = T.x - _cd.x * want + sx,
      cy = T.y - _cd.y * want + 0.25,
      cz = T.z - _cd.z * want + sz;
    // walls: pull in at once, ease back out
    const f = PLR_camRay(T.x, T.y, T.z, cx, cy, cz);
    const free = f >= 1 ? 99 : Math.max(0.35, f * want - 0.35);
    PLR_cam.col = free < PLR_cam.col ? free : damp(PLR_cam.col, free, 2.2, dt);
    const use = Math.min(want, PLR_cam.col);
    if (use < want) {
      const k = use / want;
      cx = T.x + (cx - T.x) * k;
      cy = T.y + (cy - T.y) * k;
      cz = T.z + (cz - T.z) * k;
    }
    const gy = Math.max(groundAt(cx, cz, cy), isWater(cx, cz) ? WATER_Y : -99) + 0.4;
    if (cy < gy) cy = gy;
    CAM.pos.set(cx, cy, cz);
    camera.position.copy(CAM.pos);
    camera.position.x += shx;
    camera.position.y += shy;
    CAM.look.set(lx, ly, lz);
    camera.lookAt(CAM.look);
    // very close to the body (tight spots): pull the near plane in so we do not see through the head
    projDirty = PLR_setNear(use < 1.6 ? 0.12 : 0.3);
  }
  // a wider view at speed (and a little when sprinting or falling)
  const sp = v ? v.speed : Math.hypot(PL.vx, PL.vz);
  const base = innerWidth < innerHeight ? 75 : 62;
  const fov =
    base +
    clamp((sp - 15) / 50, 0, 1) * 14 +
    (!v && sp > 6 && PL.ground ? 3 : 0) +
    (PL.freefall ? clamp(-PL.vy / 46, 0, 1) * 9 : 0) -
    (v ? 0 : WPN.zoom * 9);
  // (through the scope: about 10x, snapped in quickly as a real one comes up to the eye)
  const fovW = scope ? 7 : fov;
  if (Math.abs(camera.fov - fovW) > 0.05) {
    camera.fov += (fovW - camera.fov) * Math.min(1, dt * (scope || camera.fov < fov - 8 ? 16 : 3));
    projDirty = true;
  }
  if (projDirty) camera.updateProjectionMatrix();
}
/* first person: from the eyes on foot, from the driver's seat in vehicles */
function PLR_fpCamera(dt, v, looking) {
  const P = PL.P;
  if (v) {
    v.root.updateMatrixWorld(true);
    // eyes: just in front of the head, which is hidden
    P.headC.getWorldPosition(PLR_v);
    // (in a car, never so high that the roof is in the way: just above the wheel and behind it)
    if (v.carG) {
      const w = v.carG.wheelAt;
      v.vis.worldToLocal(PLR_v);
      PLR_v.y = Math.min(PLR_v.y, w[1] + 0.125);
      PLR_v.z = clamp(PLR_v.z, w[2] - 0.4, w[2] - 0.32);
      v.vis.localToWorld(PLR_v);
    }
    if (!looking) {
      CAM.yaw += wrapA(v.h - CAM.yaw) * Math.min(1, dt * 3);
      CAM.pitch = damp(CAM.pitch, 0.16, 2, dt);
    }
    const back = IN.held.back;
    const yawOff = back ? Math.PI : wrapA(CAM.yaw - v.h),
      pitch = back ? 0 : CAM.pitch - 0.16;
    v.vis.getWorldQuaternion(PLR_q);
    // (on a bike the eyes rest lower, with the bars and the clock in the bottom of the view)
    const eye = v.bikeG && BK_EYE[v.bikeG.near.kind];
    PLR_e.set(-pitch * 0.9 - (eye && !back ? eye[2] : 0), Math.PI + yawOff, 0);
    PLR_q2.setFromEuler(PLR_e);
    camera.quaternion.copy(PLR_q).multiply(PLR_q2);
    // a little forward and up so the windscreen frame is in view, not the inside of the head
    if (eye) PLR_v2.set(0, eye[0], eye[1]).applyQuaternion(camera.quaternion);
    else PLR_v2.set(0, 0.06, -0.12).applyQuaternion(camera.quaternion);
    camera.position.copy(PLR_v).add(PLR_v2);
  } else {
    PL.P.root.updateMatrixWorld(true);
    P.headC.getWorldPosition(PLR_v);
    _cd.set(
      Math.sin(CAM.yaw) * Math.cos(CAM.pitch),
      -Math.sin(CAM.pitch),
      Math.cos(CAM.yaw) * Math.cos(CAM.pitch),
    );
    if (IN.held.back) _cd.set(-Math.sin(PL.h), 0, -Math.cos(PL.h));
    // through a scope the view sways a little with each breath and the heartbeat (more when out of breath)
    else if (typeof WPN_scoped === 'function' && WPN_scoped()) {
      const t = performance.now() / 1000,
        k = 1 + clamp(Math.hypot(PL.vx, PL.vz) / 4, 0, 1.5),
        y = CAM.yaw + (Math.sin(t * 0.83) * 0.0026 + Math.sin(t * 2.1) * 0.0007) * k,
        p = CAM.pitch + (Math.sin(t * 1.27 + 1) * 0.0021 + Math.sin(t * 5.3) * 0.0003) * k;
      _cd.set(Math.sin(y) * Math.cos(p), -Math.sin(p), Math.cos(y) * Math.cos(p));
    }
    camera.position.set(PLR_v.x + _cd.x * 0.14, PLR_v.y + 0.02, PLR_v.z + _cd.z * 0.14);
    CAM.look.set(camera.position.x + _cd.x, camera.position.y + _cd.y, camera.position.z + _cd.z);
    camera.lookAt(CAM.look);
  }
  CAM.pos.copy(camera.position);
}
function shake(n) {
  CAM.shake = Math.min(1.2, CAM.shake + n);
}
