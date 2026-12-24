/* Palmora crew: the two leads. You play one of them and swap to the other whenever you like (Y, the button by the
   phone, both sticks pressed in, or the phone's Crew app): the view lifts off over the city and drops down
   on wherever the other one is. The one you are not playing gets on with their own day, or teams up with you:
   then they run with you, ride in the seat beside you, and shoot at whoever is shooting at you. Money, homes and
   vehicles are shared; clothes, guns, health and armour are each lead's own (S.duo holds the other one's). */
'use strict';

const DUO = {
  p: null, // the other lead on foot (one of PEDS, p.mate), when they are about
  seat: null, // riding with you: { v, P } (P null where there is no seat to show them in)
  sw: null, // swapping: the camera's flight from one to the other
  boardT: 0,
  awayT: 0, // how long the other one has been left to themselves
  lineT: 0,
  spawnT: 0,
  told: false,
  padPrev: false,
};
const DUO_LOOKS = {
  f: {
    hair: 'ponytail',
    hairCol: 0,
    skin: 2,
    top: 'jacket',
    topCol: 0x23262b,
    bottom: 'jeans',
    botCol: 0x2c3e5c,
    shoes: 'boots',
    shoeCol: 0x1d1f22,
    jewel: 'chain',
  },
  m: {
    hair: 'short',
    hairCol: 0,
    skin: 3,
    beard: 'stubble',
    top: 'jacket',
    topCol: 0x3a2f28,
    bottom: 'jeans',
    botCol: 0x1d1f22,
    shoes: 'boots',
    shoeCol: 0x2a1d17,
    jewel: 'none',
  },
};
// lines for when they join in, go down, get up, and when you drop in on them
const DUO_SAY = {
  fight: ['I got this one!', 'Stay on them!', 'Cover me!', 'They picked the wrong day.'],
  up: ['I am good. Keep moving.', 'That hurt. Somebody is paying for that.', 'Still here. Still angry.'],
  join: ['Let us go make some money.', 'About time. I was getting bored.', 'Right behind you.'],
  wait: ['Fine. Do not take all day.', 'I will be right here.'],
};
// where the other one turns up when you have been away a while: [place, what they were doing]
const DUO_SPOTS = [
  ['diner', 'grabbing a burger'],
  ['garage', "helping out at Rico's"],
  ['cloth1', 'window shopping'],
  ['jewel', 'casing the jewellers'],
  ['mart1', 'buying snacks'],
  ['barber2', 'fresh from the barber'],
  ['apt', 'back at the apartment'],
];

/* ---------------- who is who ---------------- */
function DUO_lead1() {
  if (S.name && S.name !== 'You') return S.name;
  const L = S.duo && S.duo.as ? S.duo.look : S.look;
  return L && L.body === 'f' ? 'Zoya' : 'Kabir';
}
// the name of the one you are not playing, and of the one you are
function DUO_name() {
  return S.duo ? (S.duo.as ? DUO_lead1() : S.duo.name) : 'Your partner';
}
function DUO_me() {
  return S.duo && S.duo.as ? S.duo.name : DUO_lead1();
}
function DUO_new() {
  if (S.duo) return;
  const f = !(S.look && S.look.body === 'f'), // the pair are a man and a woman, whichever you made
    L = Object.assign(defaultLook(f), DUO_LOOKS[f ? 'f' : 'm']);
  S.duo = {
    name: f ? 'Zoya' : 'Kabir',
    as: 0,
    look: L,
    pos: null,
    health: 100,
    armour: 0,
    guns: ['pistol'],
    ammo: { pistol: 60 },
    follow: true,
  };
  for (const c of ['top', 'bottom', 'shoes']) if (!isOwned(c, L[c])) S.wardrobe.push(ownedKey(c, L[c]));
}
// the save's other lead, field by field, or null (core.js cleanSave)
function DUO_clean(d, num) {
  if (!d || typeof d !== 'object' || !d.look || typeof d.look !== 'object') return null;
  const L = defaultLook(d.look.body === 'f');
  for (const k of Object.keys(L)) if (typeof d.look[k] === typeof L[k]) L[k] = d.look[k];
  const guns = Array.isArray(d.guns)
    ? [...new Set(d.guns.filter((id) => typeof id === 'string' && WPN_DEFS[id]))]
    : [];
  const ammo = {};
  for (const id of guns) ammo[id] = Math.floor(num(d.ammo && d.ammo[id], 0, WPN_DEFS[id].max, 0));
  const p = d.pos;
  return {
    name: d.name === 'Kabir' ? 'Kabir' : 'Zoya',
    as: d.as === 1 ? 1 : 0,
    look: L,
    pos:
      p && [p.x, p.z].every((v) => typeof v === 'number' && isFinite(v) && Math.abs(v) < 5000)
        ? { x: p.x, z: p.z, h: num(p.h, -1e3, 1e3, 0) }
        : null,
    health: d.health > 0 ? num(d.health, 1, 100, 100) : 100,
    armour: Math.round(num(d.armour, 0, 100, 0)),
    guns,
    ammo,
    follow: d.follow !== false,
  };
}

// a game starting or carrying on: nobody about yet, and both leads there (a save from before there were two gets
// the other one, waiting at Rico's)
function DUO_start() {
  Object.assign(DUO, { p: null, seat: null, sw: null, boardT: 0, awayT: 0, spawnT: 1 });
  CRW_TRAIL.length = 0;
  if (!S.duo) {
    DUO_new();
    S.duo.follow = false;
    const at = MS_beside(PLACE.garage, 3.4);
    S.duo.pos = { x: at.x, z: at.z, h: at.h };
  }
  $('tDuo').hidden = false;
}

/* ---------------- the other one, out in the city ---------------- */
const DUO_at = () => {
  if (PL.indoor) {
    const d = PL.indoor.place.door;
    return { x: d.x, y: groundAt(d.x, d.z), z: d.z };
  }
  return playerXYZ();
};
function DUO_spawn(x, z, h, y) {
  const P = makePerson(S.duo.look),
    b = nearestPedBlock(x, z),
    gy = groundAt(x, z, y);
  P.root.position.set(x, gy, z);
  P.root.rotation.y = h || 0;
  PED_GROUP.add(P.root);
  const p = {
    P,
    x,
    z,
    y: gy,
    vy: 0,
    b,
    corners: TR_cornersOf(b),
    ci: 0,
    h: h || 0,
    spd: 5.4,
    state: 'mate',
    t: 0,
    idleT: 99,
    vx: 0,
    vz: 0,
    hp: 100,
    mate: true,
    act: null,
    actT: 2,
    seeT: 0,
    side: 1,
  };
  PEDS.push(p);
  DUO.p = p;
  return p;
}
function DUO_gone() {
  const p = DUO.p;
  DUO.p = null;
  if (!p) return;
  const i = PEDS.indexOf(p);
  if (i >= 0) removePed(i);
}
// a clear spot on the ground near (x, z), out of your sight if hidden: behind the camera first, then all round
function DUO_spotNear(x, z, r0, r1, hidden) {
  const q = { x: 0, z: 0 };
  for (let k = 0; k < 24; k++) {
    const a = CAM.yaw + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.27,
      r = lerp(r0, r1, (k % 5) / 4);
    q.x = x + Math.sin(a) * r;
    q.z = z + Math.cos(a) * r;
    if (isWater(q.x, q.z)) continue;
    const g = groundAt(q.x, q.z);
    if (collideCircle(q, 0.4, g, 1.8)) continue;
    if (hidden && k < 14 && TR_inView(q.x, q.z, 0.3)) continue;
    return { x: q.x, z: q.z, y: g };
  }
  return null;
}
// somebody the other lead should be shooting at, seen from (x, y, z)
function DUO_foe(x, y, z, R) {
  let best = null,
    bd = R * R;
  const law = WANTED.level >= 3; // (a chase is one thing: it takes a shootout for them to fire on the police)
  for (const q of PEDS) {
    if (q.dead || q.gone || q.mate || q.state === 'knocked') continue;
    const bad = q.gang
      ? q.spot && q.spot.hostile > 0 && !q.spot.mine
      : q.cop
        ? law && (q.state === 'chase' || q.state === 'block')
        : q.soldier
          ? q.state === 'alert'
          : !!q.mugRun;
    if (!bad) continue;
    const d = d2(q.x, q.z, x, z);
    if (d > bd || segBlock(x, y, z, q.x, q.y + 1.2, q.z) < 1) continue;
    bd = d;
    best = q;
  }
  return best;
}
// one round at somebody (or at a vehicle: v), from the pistol's muzzle
const DUO_T = new V3(),
  DUO_door = { x: 0, z: 0 };
function DUO_shot(o, q, v, k) {
  const tx = v ? v.pos.x : q.x,
    ty = v ? v.pos.y + 0.8 : q.y + 1.15,
    tz = v ? v.pos.z : q.z;
  let hit = Math.random() < k;
  DUO_T.set(tx, ty, tz);
  if (!hit) DUO_T.set(tx + rand(-0.9, 0.9), ty + rand(-0.7, 0.8), tz + rand(-0.9, 0.9));
  const f = segBlock(o.x, o.y, o.z, DUO_T.x, DUO_T.y, DUO_T.z);
  if (f < 1) {
    hit = false;
    DUO_T.set(o.x + (DUO_T.x - o.x) * f, o.y + (DUO_T.y - o.y) * f, o.z + (DUO_T.z - o.z) * f);
  }
  WPN_tracer(o, DUO_T);
  FX_spawn(FX_KIND.mflash, o.x, o.y, o.z, 0, 0, 0).s = 0.8;
  sfx('shot', Math.hypot(o.x - camera.position.x, o.z - camera.position.z));
  WPN_alarm(null, o.x, o.z, true);
  if (!hit) return;
  if (v) {
    v.damage(4);
    FX_crash(DUO_T.x, DUO_T.y, DUO_T.z, o.x - tx, o.z - tz, 4);
    return;
  }
  const l = Math.hypot(tx - o.x, tz - o.z) || 1,
    ux = (tx - o.x) / l,
    uz = (tz - o.z) / l;
  q.hp = (q.hp === undefined ? 100 : q.hp) - 24;
  FX_burst('hit', DUO_T.x, DUO_T.y, DUO_T.z, 1.2, 5);
  if (q.hp > 0) return PED_voice(q, 'yelp');
  knockPed(q, ux * 2.6, uz * 2.6, 3);
  q.vy = 0.6;
  q.down = 1e9;
  q.dead = true;
  q.spin = 0;
}
function DUO_line(kind, gap) {
  if (DUO.lineT > 0 || (MS.cur && MS_busy())) return;
  DUO.lineT = gap || 20;
  say(DUO_name(), pick(DUO_SAY[kind]), 2.4);
}
// what the other lead does this frame (from updatePeds, like the Vipers' GANG_think)
const DUO_O = { tx: undefined, tz: undefined, spd: 0, mode: 'idle', faceH: null, pose: null };
function DUO_think(p, dt) {
  const o = DUO_O,
    me = DUO_at(),
    pd = Math.hypot(me.x - p.x, me.z - p.z),
    follow = S.duo && S.duo.follow;
  o.tx = o.tz = undefined;
  o.spd = 0;
  o.mode = 'idle';
  o.faceH = null;
  o.pose = null;
  p.state = 'mate'; // (nothing sends this one running)
  if (p.held) {
    // taken by somebody (the last mission): on their knees, waiting for you
    o.pose = 'cower';
    return o;
  }
  if ((p.seeT -= dt) <= 0) {
    p.seeT = 0.3;
    p.foe = STATE === 'play' ? DUO_foe(p.x, p.y + 1.45, p.z, 42) : null;
    if (p.foe) DUO_line('fight', 24);
  }
  const q = p.foe,
    v = PL.veh,
    ride = follow && v && DUO_rideOk(v);
  if (ride && pd < 60) {
    // you are in a vehicle: round to the seat beside you
    COP_gun(p, false);
    const s = v.seat && Math.abs(v.seat.x) > 0.15 ? -Math.sign(v.seat.x) : -1,
      w = (v.def.wid > 3 ? 2 : (v.def.wid || 1.8) / 2) + 0.5;
    o.tx = v.pos.x + Math.cos(v.h) * s * w;
    o.tz = v.pos.z - Math.sin(v.h) * s * w;
    if (v.kind === 'car' && DOOR_ok(v)) {
      // (to the door itself; from the other side of the car, round the nearer end of it first)
      const c = Math.cos(v.h),
        n = Math.sin(v.h),
        dx = p.x - v.pos.x,
        dz = p.z - v.pos.z,
        lx = (dx * c - dz * n) * s,
        lz = dx * n + dz * c,
        e = (v.def.len || 4) / 2 + 0.7;
      CLB_spot(v, s, DUO_door);
      o.tx = DUO_door.x;
      o.tz = DUO_door.z;
      if (lx < w - 0.45) {
        const ex = Math.abs(lz) < e - 0.25 ? (lx < 0 ? -w - 0.1 : w + 0.1) : w + 0.2,
          ez = lz >= 0 ? e : -e;
        o.tx = v.pos.x + ex * s * c + ez * n;
        o.tz = v.pos.z - ex * s * n + ez * c;
      }
    }
    o.spd = 6.4;
    o.mode = 'run';
    return o;
  }
  const lag = follow && pd > (q ? 20 : 3.4);
  if (q && !q.dead && !q.gone && q.state !== 'knocked' && !lag) {
    COP_gun(p, true);
    p.easeT = 2.5;
    const dx = q.x - p.x,
      dz = q.z - p.z,
      d = Math.hypot(dx, dz);
    o.faceH = Math.atan2(dx, dz);
    o.pose = 'aimgun';
    p.aimP = clamp(Math.atan2(q.y + 1.15 - (p.y + 1.4), d), -0.6, 0.6);
    if (p.fireT === undefined) p.fireT = rand(0.35, 0.8);
    p.fireT -= dt;
    if (p.fireT <= 0 && p.gun && Math.abs(wrapA(o.faceH - p.h)) < 0.3) {
      p.fireT = rand(0.45, 0.95);
      p.gun.updateWorldMatrix(true, false);
      COP_v.set(0, ...WPN_MUZZLE.pistol).applyMatrix4(p.gun.matrixWorld);
      RCL_other(p, p.gun, p.y);
      DUO_shot(COP_v, q, null, 0.42 * clamp(1.2 - d / 45, 0.25, 1));
    }
    return o;
  }
  p.fireT = undefined;
  if (p.gun && p.gun.visible && (p.easeT = (p.easeT || 0) - dt) <= 0) COP_gun(p, false);
  // you are crouched: down beside you, and creeping when you creep (they hurry to catch up when well behind)
  const low = follow && PL.crouch && pd < 9;
  if (follow) {
    if (pd > 3.4 || (p.moving && pd > 2.1)) {
      // a step behind and to one side of you, as fast as it takes to keep up
      const back = 1.5,
        sd = 1.3 * p.side;
      p.moving = true;
      o.tx = me.x - Math.sin(PL.h) * back + Math.cos(PL.h) * sd;
      o.tz = me.z - Math.cos(PL.h) * back - Math.sin(PL.h) * sd;
      o.spd = pd > 11 ? 7 : pd > 5.5 ? 5 : Math.max(1.7, Math.min(4.6, Math.hypot(PL.vx, PL.vz)));
      o.mode = o.spd > 2.6 ? 'run' : 'walk';
      if (low) {
        o.spd = pd > 4.5 ? 2.2 : 1.7;
        o.mode = 'crouch';
      }
      return o;
    }
    p.moving = false;
    if (low) {
      // keeping still: eyes the way you are looking
      o.mode = 'crouch';
      o.faceH = PL.h;
      return o;
    }
  }
  // left in the road: off it, onto the nearest pavement
  if (!follow && onRoad(p.x, p.z)) {
    if (!p.kerb) {
      p.b = nearestPedBlock(p.x, p.z);
      p.kerb = { x: clamp(p.x, p.b.x0 + 1, p.b.x1 - 1), z: clamp(p.z, p.b.z0 + 1, p.b.z1 - 1) };
    }
    o.tx = p.kerb.x;
    o.tz = p.kerb.z;
    o.spd = 1.7;
    o.mode = 'walk';
    return o;
  }
  p.kerb = null;
  // stood about: a look round, the phone, a word with you when you come up
  if (pd < 7) o.faceH = Math.atan2(me.x - p.x, me.z - p.z);
  else if (!follow) {
    if ((p.actT -= dt) <= 0) {
      p.actT = rand(5, 12);
      p.act = p.act ? null : pick(['phone', 'text', 'wait']);
    }
    o.pose = p.act;
  }
  return o;
}

/* ---- riding with you ---- */
function DUO_rideOk(v) {
  return !v.dead && v.sink < 1 && !v.pass && !(v.kind === 'plane' && !v.ground) && !v.noBoard;
}
function DUO_board(v) {
  const from = DUO.p && { x: DUO.p.x, z: DUO.p.z, h: DUO.p.h };
  DUO_gone();
  const st = v.seat || { x: 0, y: 0.5, z: 0 },
    bike = v.kind === 'bike',
    show = !v.def.tank && (bike || Math.abs(st.x) > 0.15);
  let P = null;
  if (show) {
    P = makePerson(S.duo.look);
    if (bike) P.root.position.set(0, st.y + 0.06, st.z - 0.52);
    else P.root.position.set(-st.x, st.y, st.z);
    for (let k = 0; k < 4; k++) animPerson(P, 0.5, bike ? 'ride' : 'drive', 0);
    if (!bike) GC_sit(P);
    v.vis.add(P.root);
    if (bike) BK_sit(P, v, true);
    else CAR_seat(P, v);
    v.pass = P;
  }
  DUO.seat = { v, P, fireT: 1, burst: 0, seeT: 0, foe: null, car: null };
  DUO.boardT = 0;
  // from beside their door: climbing in (doors.js)
  const ds = v.seat && v.seat.x < 0 ? 1 : -1;
  if (P && from && v.kind === 'car' && v.speed < 3 && DOOR_ok(v)) {
    const q = CLB_spot(v, ds, { x: 0, z: 0 });
    if (d2(q.x, q.z, from.x, from.z) < 1.5)
      DUO.seat.clb = CLB_start(P, v, ds, { driver: false, at: from, wait: 0.24, T: 0.85 });
  }
  if (PL.veh === v && !DUO.seat.clb) sfx('door');
}
function DUO_alight() {
  const s = DUO.seat,
    v = s.v;
  DUO.seat = null;
  if (s.P && v.pass === s.P) GC_pass(v);
  if (v.kind === 'plane' || v.kind === 'heli' || v.kind === 'boat')
    if (v.pos.y - groundAt(v.pos.x, v.pos.z) > 3) return;
  const side = -((v.def.wid > 3 ? 2 : (v.def.wid || 1.8) / 2) + 0.7),
    q = { x: v.pos.x + Math.cos(v.h) * side, z: v.pos.z - Math.sin(v.h) * side };
  if (isWater(q.x, q.z)) return; // (they turn up beside you once you are ashore: DUO_update)
  collideCircle(q, 0.4, v.pos.y, 1.8);
  DUO_spawn(q.x, q.z, v.h, v.pos.y + 0.5);
  if (DUO.p) CLB_out(DUO.p, v, v.seat && v.seat.x < 0 ? 1 : -1);
}
// out of the window with the pistol at whoever is after you: the crew cars, the police once it has come to that
function DUO_driveBy(s, dt) {
  const v = s.v,
    P = s.P;
  if (!P || v.kind !== 'car' || v.def.tank) return;
  const ox = v.pos.x,
    oy = v.pos.y + 1.25,
    oz = v.pos.z;
  if ((s.seeT -= dt) <= 0) {
    s.seeT = 0.35;
    s.foe = DUO_foe(ox, oy, oz, 34);
    s.car = null;
    if (!s.foe) {
      let bd = 34 * 34;
      const law = WANTED.level >= 3;
      for (const c of VEHICLES) {
        if (c.dead || c === v || !c.ai) continue;
        if (!(c.ai.mode === 'crew' || (law && c.def.police && c.ai.mode === 'chase'))) continue;
        const d = d2(c.pos.x, c.pos.z, ox, oz);
        if (d < bd && segBlock(ox, oy, oz, c.pos.x, c.pos.y + 1.2, c.pos.z) >= 1) ((bd = d), (s.car = c));
      }
    }
    if (s.foe || s.car) DUO_line('fight', 30);
  }
  const q = s.foe && !s.foe.dead && s.foe.state !== 'knocked' ? s.foe : null,
    c = !q && s.car && !s.car.dead ? s.car : null;
  let ph = null,
    at = null;
  if (q || c) {
    at = c ? c.pos : q;
    const b = wrapA(Math.atan2(at.x - ox, at.z - oz) - v.h) + Math.PI / 2;
    if (b > -1.3 && b < 1.9) ph = b;
  }
  GC_arm(P, ph, false, at);
  if (ph === null) {
    s.fireT = Math.max(s.fireT, 0.4);
    return;
  }
  if ((s.fireT -= dt) > 0) return;
  s.burst = s.burst > 0 ? s.burst - 1 : randi(1, 3);
  s.fireT = s.burst > 0 ? 0.2 : rand(0.8, 1.5);
  P.gcGun.updateWorldMatrix(true, false);
  COP_v.set(0, ...WPN_MUZZLE.pistol).applyMatrix4(P.gcGun.matrixWorld);
  DUO_shot(COP_v, q, c, 0.4);
}

/* ---------------- every frame ---------------- */
function DUO_update(dt) {
  const D = S.duo;
  DUO.lineT -= dt;
  if (!D) {
    if (DUO.p) DUO_gone();
    return;
  }
  // both sticks pressed in on a controller
  const both = !!(PAD.s && PAD.s.b[10] > 0.5 && PAD.s.b[11] > 0.5);
  if (STATE === 'play' && !IN.blocked) {
    if (IN.pressed.duo || (both && !DUO.padPrev)) DUO_swap();
    else if (IN.pressed.duoFollow) DUO_team();
  }
  DUO.padPrev = both;
  if (DUO.p && DUO.p.gone) DUO.p = null;
  const p = DUO.p,
    v = PL.veh,
    me = DUO_at();
  // they never die: down for a few seconds, then up again
  if (p && p.dead) {
    p.dead = false;
    p.hp = 100;
    p.down = Math.min(p.down, 6);
    p.wasDown = true;
  } else if (p) {
    if (p.hp < 100) p.hp = Math.min(100, p.hp + dt * 6);
    if (p.wasDown && p.state === 'mate') {
      p.wasDown = false;
      DUO_line('up', 12);
    }
  }
  if (DUO.seat) {
    const s = DUO.seat;
    D.pos = { x: s.v.pos.x, z: s.v.pos.z, h: s.v.h };
    if (!D.follow || v !== s.v || s.v.dead || !VEHICLES.includes(s.v) || (s.P && s.v.pass !== s.P))
      DUO_alight();
    else if (s.clb) {
      if (CLB_tick(s.P, s.clb, dt)) s.clb = null;
    } else DUO_driveBy(s, dt);
    return;
  }
  if (p) {
    D.pos = { x: p.x, z: p.z, h: p.h };
    const d = Math.hypot(p.x - me.x, p.z - me.z);
    if (D.follow && !p.held) {
      if (v && DUO_rideOk(v) && p.state === 'mate') {
        // in through the door, or a running jump at it if you will not wait
        DUO.boardT += dt;
        const near = (v.def.len || 4) / 2 + 1.3,
          at = v.kind === 'car' && v.speed < 3 && DUO.boardT < 3.5 && DOOR_ok(v); // (their own door, then)
        if (at) CLB_spot(v, v.seat.x < 0 ? 1 : -1, DUO_door);
        if (
          at
            ? d2(p.x, p.z, DUO_door.x, DUO_door.z) < 0.3
            : d < near || DUO.boardT > 5 || (v.speed > 7 && d < 60)
        )
          return DUO_board(v);
      } else DUO.boardT = 0;
      // left behind (a wall, a jump, a long sprint): catch up where you are not looking
      if (d > 38 && !v && !PL.indoor && PL.state === 'foot' && (d > 70 || !TR_inView(p.x, p.z, 0.3))) {
        const s = DUO_spotNear(me.x, me.z, 7, 13, true);
        if (s) ((p.x = s.x), (p.z = s.z), (p.y = s.y));
      }
    } else if (d > 240) DUO_gone();
    return;
  }
  // nobody about: with you, they come up from behind; on their own, they are wherever you left them
  if ((DUO.spawnT -= dt) > 0) return;
  DUO.spawnT = 0.5;
  if (D.follow) {
    if (v && DUO_rideOk(v)) return DUO_board(v);
    if (v || PL.indoor || PL.swim || !PL.ground || PL.state !== 'foot') return;
    const s = DUO_spotNear(me.x, me.z, 5, 12, true);
    if (s) DUO_spawn(s.x, s.z, Math.atan2(me.x - s.x, me.z - s.z));
  } else if (D.pos) {
    DUO.awayT += 0.5;
    const d = Math.hypot(D.pos.x - me.x, D.pos.z - me.z);
    if (d < 190 && (d > 60 || !TR_inView(D.pos.x, D.pos.z, 0.3))) {
      DUO_spawn(D.pos.x, D.pos.z, D.pos.h);
      DUO.awayT = 0;
    }
  }
}
// team up, or leave them to it
function DUO_team() {
  const D = S.duo;
  if (!D) return toast('You have no partner yet. Play the first story mission.');
  if (MS.cur && MS.cur.duo) return toast(`${DUO_name()} is with you on this one.`);
  D.follow = !D.follow;
  DUO.lineT = 0;
  DUO_line(D.follow ? 'join' : 'wait', 6);
  if (D.follow && !DUO.p && !DUO.seat) toast(`${DUO_name()} is on the way.`, 2200);
  sfx('click');
}
function DUO_actions(list) {
  const p = DUO.p;
  if (!p || p.held || S.duo.follow || MS.cur || PL.state !== 'foot') return;
  if (d2(p.x, p.z, PL.x, PL.z) < 2.6 * 2.6)
    list.push({ label: `Team up with ${DUO_name()}`, run: DUO_team, pri: 2 });
}

/* ---------------- swapping ---------------- */
// why you cannot swap just now, or null
function DUO_whyNot() {
  if (!S.duo) return 'You have no partner yet. Play the first story mission.';
  if (DUO.sw || STATE !== 'play') return '';
  if (MS.cur) return 'Finish the mission first.';
  if (TAXI.on || PARA.on || FDJ.on || VIG.on || BUSJ.on || CAB.v || FRZ.on || TURF.war || ROB.on)
    return 'Finish what you are doing first.';
  if (PL.indoor) return 'Step outside first.';
  if (MET.ride) return 'Get off the Skyline first.';
  if (PL.veh && (PL.veh.speed > 3 || !PL.veh.ground || PL.veh.kind === 'boat'))
    return 'Stop on dry land first.';
  if (!PL.veh && (!PL.ground || PL.swim || PL.para || PL.freefall || PL.climb || PL.knock > 0 || PL.enter))
    return 'Get both feet on the ground first.';
  if (WANTED.level && !(DUO.seat || (DUO.p && d2(DUO.p.x, DUO.p.z, PL.x, PL.z) < 60 * 60)))
    return 'Lose the cops first.';
  return null;
}
function DUO_swap() {
  const why = DUO_whyNot();
  if (why !== null) return why && toast(why);
  if (PL.veh) exitVehicle(false);
  if (DUO.seat) DUO_alight();
  const D = S.duo,
    p = DUO.p;
  let to, what;
  if (p) {
    if (p.state === 'knocked' || p.state === 'getup')
      return toast(`${DUO_name()} is down. Give it a second.`);
    to = { x: p.x, z: p.z, h: p.h, y: p.y };
  } else if (D.pos && DUO.awayT < 90) to = D.pos;
  else {
    const s = pick(DUO_SPOTS.filter((q) => PLACE[q[0]] && PLACE[q[0]].door));
    to = MS_beside(PLACE[s[0]]);
    what = s[1];
  }
  if (PL.exitT < 1) PL.exitT = 1;
  DUO.sw = {
    t: 0,
    to,
    what,
    far: Math.hypot(to.x - PL.x, to.z - PL.z) > 70,
    p0: camera.position.clone(),
    q0: camera.quaternion.clone(),
    x0: PL.x,
    z0: PL.z,
    done: false,
  };
  blockInput(true);
  setTouchMode('none');
  WPN_select(null, true);
  sfx('open');
  $('hud').classList.add('swap');
  if (!DUO.sw.far) DUO_become();
}
// the exchange itself: the other lead's body, guns and health become yours, and yours theirs
function DUO_become() {
  const D = S.duo,
    w = DUO.sw,
    old = { x: PL.x, z: PL.z, h: PL.h };
  w.done = true;
  DUO_gone();
  for (const k of ['look', 'health', 'armour', 'guns', 'ammo']) {
    const a = S[k];
    S[k] = D[k];
    D[k] = a;
  }
  D.as = D.as ? 0 : 1;
  D.pos = old;
  WPN.mag = {};
  if (PL.crouch) PLR_crouch(false);
  setLook(PL.P, S.look);
  placePlayer(w.to.x, w.to.z, w.to.h || 0, w.to.y !== undefined ? w.to.y : undefined);
  CAM.pitch = 0.16;
  DUO.awayT = 0;
  if (!w.far) {
    const p = DUO_spawn(old.x, old.z, old.h);
    p.side = -1;
  } else D.follow = false;
  WPN_hud(true);
}
// the camera while swapping, in place of the usual one: near by, a quick glide across; across town, up off the
// street in one breath, over the roofs, and down again
const DUO_UP = new THREE.Quaternion(),
  DUO_Q = new THREE.Quaternion(),
  DUO_P = new V3();
function DUO_cam(dt) {
  const w = DUO.sw;
  w.t += dt;
  const ease = (a, b) => sstep(a, b, w.t),
    H = 190,
    end = w.far ? 3 : 0.7;
  if (w.far && !w.done && w.t > 1.45) DUO_become();
  if (w.done) updateCamera(dt); // (where it will end up)
  if (!w.far) {
    const k = ease(0, end);
    camera.position.lerpVectors(w.p0, DUO_P.copy(camera.position), k);
    camera.quaternion.slerpQuaternions(w.q0, DUO_Q.copy(camera.quaternion), k);
  } else {
    DUO_UP.setFromAxisAngle(DUO_P.set(1, 0, 0), -Math.PI / 2);
    if (w.t < 1) {
      const k = ease(0, 1);
      camera.position.lerpVectors(w.p0, DUO_P.set(w.x0, H, w.z0), k);
      camera.quaternion.slerpQuaternions(w.q0, DUO_UP, Math.min(1, k * 1.25));
    } else if (w.t < 2) {
      const k = ease(1, 2);
      camera.position.set(lerp(w.x0, w.to.x, k), H, lerp(w.z0, w.to.z, k));
      camera.quaternion.copy(DUO_UP);
    } else {
      const k = ease(2, end);
      DUO_P.copy(camera.position);
      DUO_Q.copy(camera.quaternion);
      camera.position.set(w.to.x, H, w.to.z).lerp(DUO_P, k);
      camera.quaternion.slerpQuaternions(DUO_UP, DUO_Q, clamp(k * 1.25 - 0.25, 0, 1));
    }
  }
  if (w.t < end) return;
  DUO.sw = null;
  blockInput(false);
  setTouchMode('foot');
  CAM.snap = true;
  $('hud').classList.remove('swap');
  bigMessage(DUO_me().toUpperCase(), w.what || '', 1500);
  if (w.far && WAYPOINT) gpsT = 0;
  if (!DUO.told) {
    DUO.told = true;
    if (SET.help && !S.duo.follow)
      setTimeout(() => toast(`Want ${DUO_name()} along? Open your phone, then Crew.`, 4500), 1800);
  }
  S.pos = savePos();
  writeSave();
}
$('tDuo').addEventListener('click', () => STATE === 'play' && !SHOP.open && !PHONE.open && DUO_swap());

/* ---------------- finding the way: your partner, and Vipers hunting you, take the way you took ----------------
   People on foot make straight for where they are going, which leaves them walking into a wall when you have gone
   round a corner. They follow your footsteps instead: the newest one they can walk straight to. Up against
   something with none of those in reach, they sidle along it */
const CRW_TRAIL = [];
function CRW_trail() {
  if (PL.state !== 'foot' || PL.indoor || !PL.ground) return;
  const l = CRW_TRAIL[CRW_TRAIL.length - 1];
  if (l && d2(l.x, l.z, PL.x, PL.z) < 1.2) return;
  CRW_TRAIL.push({ x: PL.x, y: PL.y, z: PL.z });
  if (CRW_TRAIL.length > 70) CRW_TRAIL.shift();
}
// could someone walk straight from a to b? (a body's width, at the knee)
function CRW_clear(ax, ay, az, bx, by, bz) {
  const l = Math.hypot(bx - ax, bz - az) || 1,
    ox = ((bz - az) / l) * 0.3,
    oz = (-(bx - ax) / l) * 0.3;
  return (
    segBlock(ax + ox, ay + 0.75, az + oz, bx + ox, by + 0.75, bz + oz) >= 1 &&
    segBlock(ax - ox, ay + 0.75, az - oz, bx - ox, by + 0.75, bz - oz) >= 1
  );
}
function CRW_way(p, x, z) {
  if (CRW_clear(p.x, p.y, p.z, x, p.y, z)) return null;
  for (let k = CRW_TRAIL.length - 1; k >= 0; k--) {
    const c = CRW_TRAIL[k];
    if (d2(c.x, c.z, p.x, p.z) > 45 * 45 || Math.abs(c.y - p.y) > 3) continue;
    if (CRW_clear(p.x, p.y, p.z, c.x, c.y, c.z)) return c;
  }
  return null;
}
function CRW_go(p, o, dt) {
  if (o.tx === undefined) {
    p.stuckT = 0;
    p.wayT = 0;
    return o;
  }
  if ((p.wayT = (p.wayT || 0) - dt) <= 0) {
    p.wayT = rand(0.3, 0.45);
    p.way = CRW_way(p, o.tx, o.tz);
  }
  if (p.way) {
    if (d2(p.way.x, p.way.z, p.x, p.z) < 0.6) p.wayT = 0;
    o.tx = p.way.x;
    o.tz = p.way.z;
  }
  // getting nowhere: along the wall for a second, the other way next time
  const moved = p.gox === undefined ? 1 : Math.hypot(p.x - p.gox, p.z - p.goz);
  p.gox = p.x;
  p.goz = p.z;
  p.stuckT = moved < o.spd * dt * 0.35 ? (p.stuckT || 0) + dt : Math.max(0, (p.stuckT || 0) - dt);
  if (p.stuckT > 0.5) {
    p.stuckT = 0;
    p.sideT = rand(0.8, 1.6);
    p.sideS = -(p.sideS || (Math.random() < 0.5 ? 1 : -1));
  }
  if (p.sideT > 0) {
    p.sideT -= dt;
    const dx = o.tx - p.x,
      dz = o.tz - p.z,
      l = Math.hypot(dx, dz) || 1;
    o.tx = p.x + (dz / l) * p.sideS * 4 + (dx / l) * 0.6;
    o.tz = p.z - (dx / l) * p.sideS * 4 + (dz / l) * 0.6;
  }
  return o;
}

/* ---------------- drawing fire: some of a gang go for your partner instead of you ---------------- */
function DUO_drawFire(p, o, dt) {
  const m = DUO.p;
  if (!m || m.held || m.state !== 'mate' || !p.gun) return false;
  if ((p.mateT = (p.mateT || 0) - dt) <= 0) {
    p.mateT = rand(1.5, 3);
    p.onMate =
      d2(p.x, p.z, m.x, m.z) < 32 * 32 &&
      Math.random() < 0.4 &&
      segBlock(p.x, p.y + 1.45, p.z, m.x, m.y + 1.2, m.z) >= 1;
  }
  if (!p.onMate) return false;
  const d = Math.hypot(m.x - p.x, m.z - p.z);
  o.faceH = Math.atan2(m.x - p.x, m.z - p.z);
  o.pose = 'aimgun';
  p.aimP = 0;
  if (p.fireT === undefined) p.fireT = rand(0.5, 1.2);
  if ((p.fireT -= dt) > 0 || Math.abs(wrapA(o.faceH - p.h)) > 0.35) return true;
  p.fireT = rand(0.7, 1.5);
  p.gun.updateWorldMatrix(true, false);
  COP_v.set(0, ...WPN_MUZZLE.pistol).applyMatrix4(p.gun.matrixWorld);
  RCL_other(p, p.gun, p.y);
  const hit = Math.random() < 0.3 * clamp(1.2 - d / 40, 0.2, 1),
    j = hit ? 0.1 : 0.9;
  DUO_T.set(m.x + rand(-j, j), m.y + 1.15 + rand(-j, j) * 0.7, m.z + rand(-j, j));
  WPN_tracer(COP_v, DUO_T);
  FX_spawn(FX_KIND.mflash, COP_v.x, COP_v.y, COP_v.z, 0, 0, 0).s = 0.8;
  sfx('shot', Math.hypot(COP_v.x - camera.position.x, COP_v.z - camera.position.z));
  if (!hit) return true;
  FX_burst('hit', DUO_T.x, DUO_T.y, DUO_T.z, 1, 4);
  m.hp -= 15;
  if (m.hp <= 0) {
    const h = m.hp;
    knockPed(m, Math.sin(o.faceH) * 2, Math.cos(o.faceH) * 2, 2);
    m.hp = h;
    m.down = 6;
    m.wasDown = true;
  } else PED_voice(m, 'yelp');
  return true;
}

/* ---------------- the phone's Crew app ---------------- */
function DUO_html() {
  const D = S.duo;
  if (!D) return '<p class="sub">You work alone for now.</p>';
  const busy = MS.cur && MS.cur.duo,
    where = DUO.seat ? 'Riding with you' : D.follow ? 'With you' : DUO.p ? 'Close by' : 'Out in the city';
  return `<div class="glist"><div class="gi"><i class="hi own">${UI_icon('duo')}</i><span>${esc(DUO_me())}<small>You are playing · health ${Math.round(S.health)}</small></span></div>
    <div class="gi"><i class="hi">${UI_icon('duo')}</i><span>${esc(DUO_name())}<small>${where} · health ${Math.round(DUO.p ? DUO.p.hp : D.health)}</small></span></div></div>
    <div class="pActs"><button class="prow" data-crew="swap">${UI_icon('duo')}<span>Play as ${esc(DUO_name())}</span></button>
    ${busy ? '' : `<button class="prow" data-crew="team">${UI_icon(D.follow ? 'exit' : 'pin')}<span>${D.follow ? `Tell ${esc(DUO_name())} to wait` : `Call ${esc(DUO_name())} over`}</span></button>`}</div>
    <p class="sub">With you, ${esc(DUO_name())} runs along, rides in the seat beside you and shoots at whoever is shooting at you. Money, homes and vehicles are shared; clothes, weapons and health are your own.</p>
    <table class="stats keys"><tr><td>Switch character</td><td>${MOBILE ? 'The button beside the map' : 'Y, or both sticks pressed in'}</td></tr><tr><td>Call over / wait</td><td>${MOBILE ? 'Here' : 'N'}</td></tr></table>`;
}
