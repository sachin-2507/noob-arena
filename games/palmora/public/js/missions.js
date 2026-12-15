/* Palmora missions: the story (seven missions for Rico), side jobs (taxi, pizza delivery), street races,
   a flight challenge, a boat time trial, stunt jumps and hidden golden shells. */
'use strict';

let WAYPOINT = null;
const MS = { cur: null, i: 0, t: 0, D: {}, markers: [], ents: [], events: [] };
const RICO_LOOK = {
  body: 'm',
  skin: 3,
  hair: 'buzz',
  hairCol: 0,
  beard: 'goatee',
  top: 'hawaii',
  topCol: 0xff7f6e,
  bottom: 'shorts',
  botCol: 0xf3d2b3,
  shoes: 'sandals',
  shoeCol: 0x7a5236,
  hat: 'none',
  hatCol: 0,
  glasses: 'aviator',
  jewel: 'chain',
};

/* ---------------- helpers ---------------- */
function nodeXZ(i, j) {
  return { x: RX[i], z: RZ[j] };
}
function sidewalkSpot(fx, fz, min, max) {
  for (let k = 0; k < 60; k++) {
    const b = pick(PED_BLOCKS);
    const side = randi(0, 3),
      t = rand(0.15, 0.85);
    const x = side === 0 || side === 2 ? lerp(b.x0, b.x1, t) : side === 1 ? b.x1 : b.x0;
    const z = side === 1 || side === 3 ? lerp(b.z0, b.z1, t) : side === 0 ? b.z0 : b.z1;
    const d = Math.hypot(x - fx, z - fz);
    if (d >= min && d <= max) return { x, z };
  }
  return { x: PED_BLOCKS[0].x0, z: PED_BLOCKS[0].z0 };
}
function markAt(p, color, r, h) {
  const m = makeMarker(color || 0xffd23f, r || 2.4, h || 3);
  m.position.set(p.x, p.y !== undefined ? p.y : groundAt(p.x, p.z), p.z);
  MS.markers.push(m);
  WAYPOINT = { x: p.x, z: p.z };
  return m;
}
function clearMarks() {
  for (const m of MS.markers) scene.remove(m);
  MS.markers = [];
  WAYPOINT = null;
}
function me() {
  if (PL.indoor) return PL.indoor.place.door;
  return PL.veh ? PL.veh.pos : PL;
}
function near(p, r) {
  const q = me();
  return (
    d2(q.x, q.z, p.x, p.z) < r * r &&
    Math.abs((q.y || 0) - (p.y !== undefined ? p.y : groundAt(p.x, p.z))) < 8
  );
}
function inVeh(want) {
  if (!PL.veh) return false;
  if (!want || want === true) return true;
  if (typeof want === 'function') return want(PL.veh);
  return PL.veh === want;
}
function say(who, text, sec) {
  if (typeof subtitle === 'function') subtitle(who, text, sec);
}

/* step builders */
const talk = (lines) => ({
  text: '',
  start(D) {
    D.li = 0;
    D.lt = 0;
    say(lines[0][0], lines[0][1], 99);
  },
  update(dt, D) {
    D.lt += dt;
    const need = Math.max(2.5, lines[D.li][1].length * 0.055);
    if (D.lt > need || IN.pressed.act || IN.pressed.skip || IN.pressed.jump) {
      D.li++;
      D.lt = 0;
      if (D.li >= lines.length) {
        say('', '', 0);
        return true;
      }
      say(lines[D.li][0], lines[D.li][1], 99);
    }
    return false;
  },
  talk: true,
});
const goTo = (text, posFn, r, o) => {
  o = o || {};
  return {
    text,
    start(D) {
      D.tp = typeof posFn === 'function' ? posFn(D) : posFn;
      markAt(D.tp, o.color, r || 3);
    },
    update(dt, D) {
      if (o.veh && !inVeh(o.veh === 'D' ? D.veh : o.veh)) return false;
      if (o.foot && PL.veh) return false;
      if (o.stop && PL.veh && PL.veh.speed > 3) return false;
      if (near(D.tp, r || 3)) {
        clearMarks();
        sfx('check');
        return true;
      }
      return false;
    },
    objective: o.objective,
  };
};
const getIn = (text, key) => ({
  text,
  start(D) {
    const v = D[key || 'veh'];
    const m = markAt(v.pos, 0x37b6ff, 1.2, 1.5);
    m.userData.follow = v;
  },
  update(dt, D) {
    if (PL.veh === D[key || 'veh']) {
      clearMarks();
      return true;
    }
    return false;
  },
});
const waitFor = (text, fn) => ({ text, start() {}, update: (dt, D) => fn(D) });
const timerStep = (text, sec, fn) => ({
  text,
  start(D) {
    D.tleft = sec;
  },
  update(dt, D) {
    D.tleft -= dt;
    if (fn) fn(dt, D);
    return D.tleft <= 0;
  },
  timer: true,
});
const loseCops = (text) => ({
  text: text || 'Lose the cops',
  start() {},
  update: () => WANTED.level === 0,
});
function checkpoints(text, ptsFn, o) {
  o = o || {};
  return {
    text,
    start(D) {
      D.cps = ptsFn(D);
      D.ci = 0;
      if (o.time) D.tleft = o.time;
      showCP(D);
    },
    update(dt, D) {
      if (o.time) {
        D.tleft -= dt;
        if (D.tleft <= 0) return failMission('Out of time');
      }
      if (o.veh && !inVeh(o.veh === 'D' ? D.veh : o.veh)) {
        D.out = (D.out || 0) + dt;
        if (D.out > 15) return failMission('You left your vehicle');
        return false;
      }
      D.out = 0;
      const cp = D.cps[D.ci];
      const q = me();
      const hit =
        cp.y !== undefined
          ? Math.hypot(q.x - cp.x, (q.y || 0) - cp.y, q.z - cp.z) < (o.ring || 15)
          : d2(q.x, q.z, cp.x, cp.z) < (o.r || 7) ** 2;
      if (hit) {
        D.ci++;
        sfx('check');
        if (o.onCP) o.onCP(D);
        if (D.ci >= D.cps.length) {
          clearMarks();
          return true;
        }
        showCP(D);
      }
      return false;
    },
    timer: !!o.time,
    race: !!o.race,
  };
}
function showCP(D) {
  clearMarks();
  const cp = D.cps[D.ci];
  if (cp.y !== undefined) {
    const r = makeRing(D.ci === D.cps.length - 1 ? 0xffd23f : 0x37b6ff, 13);
    r.position.set(cp.x, cp.y, cp.z);
    const nx = D.cps[D.ci + 1] || cp,
      pv = D.cps[D.ci - 1] || { x: cp.x - 10, y: cp.y, z: cp.z };
    r.lookAt(
      nx.x !== cp.x || nx.z !== cp.z
        ? new V3(nx.x, nx.y, nx.z)
        : new V3(cp.x * 2 - pv.x, cp.y, cp.z * 2 - pv.z),
    );
    MS.markers.push(r);
    WAYPOINT = { x: cp.x, z: cp.z };
  } else markAt(cp, D.ci === D.cps.length - 1 ? 0xffd23f : 0x37b6ff, 5, 6);
  if (D.cps[D.ci + 1] && cp.y === undefined) {
    const n = D.cps[D.ci + 1];
    const m = makeMarker(0x37b6ff, 2, 2);
    m.position.set(n.x, groundAt(n.x, n.z), n.z);
    m.children[0].material = markerMat(0x1a4f7a);
    MS.markers.push(m);
  }
}
function spawnMissionVeh(D, key, id, spot, o) {
  const v = new Vehicle(id, spot.x, spot.z, spot.h || 0, Object.assign({ mission: true }, o || {}));
  if (spot.y) {
    v.pos.y = spot.y;
    v.root.position.copy(v.pos);
  }
  D[key] = v;
  MS.ents.push(v);
  return v;
}

/* ---------------- the story ---------------- */
const RACES = [
  {
    id: 'race1',
    name: 'Downtown Dash',
    nodes: [
      [12, 10],
      [12, 6],
      [15, 6],
      [15, 1],
      [10, 1],
      [10, 4],
      [6, 4],
      [6, 9],
      [9, 9],
      [9, 11],
      [12, 11],
    ],
  },
  {
    id: 'race2',
    name: 'Coastal Sprint',
    nodes: [
      [15, 14],
      [15, 9],
      [15, 2],
      [13, 0],
      [9, 0],
      [9, 3],
      [13, 3],
      [13, 8],
      [15, 8],
      [15, 14],
    ],
  },
  {
    id: 'race3',
    name: 'Suburb Scramble',
    nodes: [
      [5, 6],
      [4, 4],
      [1, 4],
      [1, 1],
      [4, 1],
      [4, 8],
      [0, 8],
      [0, 12],
      [5, 12],
      [5, 6],
    ],
  },
];
const FLIGHT_RINGS = [
  [-150, 55, 640],
  [150, 90, 560],
  [650, 90, 300],
  [900, 70, 0],
  [900, 60, -400],
  [600, 110, -680],
  [100, 140, -780],
  [-450, 100, -620],
  [-760, 70, -100],
  [-760, 45, 350],
].map((p) => ({ x: p[0], y: p[1], z: p[2] }));
const BOAT_PTS = [
  [860, 500],
  [950, 380],
  [1040, 250],
  [1100, 120],
  [1250, 140],
  [1310, 300],
  [1200, 420],
  [1000, 560],
  [850, 650],
  [790, 560],
].map((p) => ({ x: p[0], z: p[1] }));
function raceStart(r) {
  const a = nodeXZ(r.nodes[0][0], r.nodes[0][1]),
    b = nodeXZ(r.nodes[1][0], r.nodes[1][1]);
  const dx = Math.sign(b.x - a.x),
    dz = Math.sign(b.z - a.z);
  return { x: a.x + dx * 14 - dz * 1.8, z: a.z + dz * 14 + dx * 1.8, h: Math.atan2(dx, dz) };
}
function racePolyline(r) {
  const pts = [];
  for (let k = 0; k < r.nodes.length - 1; k++) {
    const a = nodeXZ(r.nodes[k][0], r.nodes[k][1]),
      b = nodeXZ(r.nodes[k + 1][0], r.nodes[k + 1][1]);
    const path = roadPath(a.x, a.z, b.x, b.z) || [a, b];
    for (const p of path)
      if (!pts.length || d2(pts[pts.length - 1].x, pts[pts.length - 1].z, p.x, p.z) > 1)
        pts.push({ x: p.x, z: p.z });
  }
  return pts;
}
function raceCPs(r) {
  return r.nodes.slice(1).map((n) => nodeXZ(n[0], n[1]));
}
function setupRacers(D, r, n, ids) {
  const st = raceStart(r),
    dx = Math.sin(st.h),
    dz = Math.cos(st.h);
  D.racers = [];
  D.line = racePolyline(r);
  for (let k = 0; k < n; k++) {
    const back = 7 * (k + 1),
      side = k % 2 ? 3.6 : 0;
    const v = spawnMissionVeh(D, 'r' + k, ids[k % ids.length], {
      x: st.x - dx * back + dz * side,
      z: st.z - dz * back - dx * side,
      h: st.h,
    });
    v.driver = 'ai';
    v.driverLook = randomLook();
    v.ai = { mode: 'race', li: 1, done: false, lap: 0 };
    D.racers.push(v);
  }
}
function driveRacers(dt, D) {
  // racers follow the race line, slow for corners, and catch up a little when far behind
  const myIdx = D.ci || 0;
  for (const v of D.racers) {
    if (v.dead || !v.ai) continue;
    const L = D.line,
      ai = v.ai;
    while (ai.li < L.length - 1 && d2(v.pos.x, v.pos.z, L[ai.li].x, L[ai.li].z) < 14 * 14) ai.li++;
    const tg = L[ai.li];
    const ang = wrapA(Math.atan2(tg.x - v.pos.x, tg.z - v.pos.z) - v.h);
    const nx = L[Math.min(L.length - 1, ai.li + 1)];
    const turn = Math.abs(
      wrapA(Math.atan2(nx.x - tg.x, nx.z - tg.z) - Math.atan2(tg.x - v.pos.x, tg.z - v.pos.z)),
    );
    const dist = Math.hypot(tg.x - v.pos.x, tg.z - v.pos.z);
    let target = v.def.top * 0.92;
    if (turn > 0.8 && dist < 45) target = 14;
    const myProg = myIdx,
      theirProg = D.cps.findIndex((c) => d2(c.x, c.z, tg.x, tg.z) < 400);
    if (theirProg >= 0 && theirProg < myProg) target *= 1.08;
    v.ctl.steer = clamp(ang * 2.4, -1, 1);
    v.ctl.thr = v.spd < target ? 1 : 0;
    v.ctl.brk = v.spd > target + 3 ? 1 : 0;
    v.ctl.hb = Math.abs(ang) > 0.9 && v.spd > 15 ? 1 : 0;
    ai.stuck = v.speed < 1 ? (ai.stuck || 0) + dt : 0;
    if (ai.stuck > 2) {
      v.ctl.thr = 0;
      v.ctl.brk = 1;
      v.ctl.steer = -Math.sign(ang);
      if (ai.stuck > 3.2) ai.stuck = 0;
    }
    if (ai.li >= L.length - 1 && dist < 10 && !ai.done) {
      ai.done = true;
      D.finished = (D.finished || 0) + 1;
    }
  }
}

const MISSIONS = [
  {
    id: 'm1',
    order: 0,
    name: 'Welcome to Palmora',
    at: () => PLACE.diner.door,
    reward: 1000,
    steps: [
      talk([
        ['Rico', 'Cousin! You made it! Welcome to Palmora, the sunniest city on the coast.'],
        ['Rico', 'First thing: you look like you just got off a twelve-hour bus ride. Because you did.'],
        ['Rico', 'Go get yourself some new clothes at Fresh Threads. Here, take a little cash.'],
      ]),
      {
        text: 'Buy something at Fresh Threads',
        start(D) {
          earn(300, 'Rico');
          const p = PLACE.cloth2;
          markAt(p.door, 0xffd23f, 1.6);
          D.bought = false;
        },
        update(dt, D) {
          if (MS.events.includes('clothes')) {
            clearMarks();
            return true;
          }
          return false;
        },
      },
      { text: 'Leave the shop', start() {}, update: () => !PL.indoor },
      goTo('Meet Rico at his garage', () => PLACE.garage.door, 3),
      talk([
        ['Rico', 'Now that is a look. Welcome to the family business.'],
        [
          'Rico',
          'I fix cars, I find cars, sometimes I... borrow cars. Come back when you are ready to work.',
        ],
      ]),
    ],
  },
  {
    id: 'm2',
    order: 1,
    name: 'Wheels',
    at: () => PLACE.garage.door,
    reward: 1500,
    setup(D) {
      const r = PLACE.garage.road;
      const v = spawnMissionVeh(
        D,
        'veh',
        'breeze',
        { x: r.x + 8, z: r.z, h: Math.PI / 2 },
        { color: 0x8a6f4e },
      );
      v.health = 35;
    },
    fail: (D) => (D.veh.dead ? 'The car was destroyed' : null),
    steps: [
      talk([
        ['Rico', 'Every Palmoran needs wheels. I saved you this beauty. Well... "beauty".'],
        [
          'Rico',
          'Take it to Fresh Coat and get it fixed up. Tell them Rico sent you, they will give you a deal.',
        ],
      ]),
      getIn('Get in the Breeze'),
      goTo('Take the car to Fresh Coat Garage', () => PLACE.spray2.door, 6, { veh: 'D' }),
      {
        text: 'Wait while they fix it up',
        start(D) {
          D.w = 0;
        },
        update(dt, D) {
          D.w += dt;
          if (D.w > 2) {
            D.veh.health = 100;
            D.veh.paint.color.setHex(0x22a6b3);
            D.veh.color = 0x22a6b3;
            sfx('cash');
            toast('Fixed and painted, on Rico.');
            return true;
          }
          return false;
        },
      },
      goTo('Bring it back to Rico', () => PLACE.garage.door, 7, { veh: 'D' }),
      talk([['Rico', 'Look at that shine! It is yours now. Call it in from your phone any time.']]),
    ],
    pass(D) {
      const g = { id: 'breeze', color: 0x22a6b3, uid: Date.now() % 1e9 };
      S.garage.push(g);
      D.veh.owned = true;
      D.veh.mission = false;
      D.veh.garageUid = g.uid;
      MS.ents = MS.ents.filter((e) => e !== D.veh);
    },
  },
  {
    id: 'm3',
    order: 2,
    name: 'Hot Delivery',
    at: () => PLACE.pizza.door,
    reward: 2000,
    setup(D) {
      const r = PLACE.pizza.road;
      spawnMissionVeh(D, 'veh', 'zipper', { x: r.x, z: r.z, h: Math.PI / 2 }, { color: 0xc92a2a });
    },
    fail: (D) => (D.veh.dead ? 'The scooter was wrecked' : null),
    steps: [
      talk([
        ['Tony', 'You are Rico’s cousin? Good. My driver quit. Four pizzas, all hot, all now.'],
        ['Tony', 'Take the scooter. Cold pizza, no pay. Go go go!'],
      ]),
      getIn('Get on the scooter'),
      checkpoints(
        'Deliver the pizzas',
        () => {
          const out = [];
          let p = PLACE.pizza.door;
          for (let k = 0; k < 4; k++) {
            p = sidewalkSpot(p.x, p.z, 140, 380);
            out.push(p);
          }
          return out;
        },
        { time: 240, veh: 'D', r: 6 },
      ),
      talk([['Tony', 'Still hot! You are hired. Come by any time for more deliveries.']]),
    ],
  },
  {
    id: 'm4',
    order: 3,
    name: 'Borrowed Horsepower',
    at: () => PLACE.garage.door,
    reward: 5000,
    setup(D) {
      spawnMissionVeh(D, 'veh', 'stallion', { x: CITY.x1 + 18, z: 80, h: 0 }, { color: 0xd62f3f });
    },
    fail: (D) => (D.veh.dead ? 'The Stallion was destroyed' : null),
    steps: [
      talk([
        ['Rico', 'A client wants a red Stallion GT. There is one parked on the beach boardwalk.'],
        [
          'Rico',
          'The owner owes him money. Long story. The cops will not like it, so lose them before you come back.',
        ],
      ]),
      goTo('Find the red Stallion GT on the beachfront', (D) => D.veh.pos, 12),
      getIn('Take the Stallion'),
      {
        text: 'Lose the cops',
        start() {
          setWanted(2);
        },
        update: () => WANTED.level === 0,
      },
      goTo('Deliver the car to Rico’s garage', () => PLACE.garage.door, 7, { veh: 'D' }),
      talk([['Rico', 'Not a scratch! Well, a few scratches. Here is your cut.']]),
    ],
  },
  {
    id: 'm5',
    order: 4,
    name: 'Street Kings',
    at: () => raceStart(RACES[0]),
    reward: 8000,
    setup(D) {
      const st = raceStart(RACES[0]);
      spawnMissionVeh(D, 'veh', 'stallion', { x: st.x, z: st.z, h: st.h }, { color: 0x1d1f22 });
      setupRacers(D, RACES[0], 3, ['vortex', 'stallion', 'coaster']);
      D.racers[0].def = Object.assign({}, D.racers[0].def, { top: 62, accel: 12.5 });
    },
    fail: (D) => (D.veh.dead ? 'Your car was wrecked' : null),
    steps: [
      talk([
        ['Rico', 'The Street Kings think they own this town. Beat them and they will show you respect.'],
        ['Rico', 'Hop in my Stallion. First across the line wins. No pressure.'],
      ]),
      getIn('Get in the Stallion'),
      timerStep('Get ready…', 3, (dt, D) => {
        if (!D.cd || Math.ceil(D.tleft) !== D.cd) {
          D.cd = Math.ceil(D.tleft);
          bigMessage(String(D.cd), '', 800);
          sfx('click');
        }
        PL.veh.ctl.thr = 0;
        PL.veh.vel.multiplyScalar(0.5);
      }),
      checkpoints('Win the race', () => raceCPs(RACES[0]), { veh: 'D', r: 9, race: true }),
    ],
    during(dt, D) {
      if (MS.i >= 3) driveRacers(dt, D);
    },
    check(D) {
      if (MS.i === 3 && (D.finished || 0) > 0) return 'You did not finish first';
      return null;
    },
  },
  {
    id: 'm6',
    order: 5,
    name: 'Flight School',
    at: () => PLACE.planes.door,
    reward: 10000,
    noCops: true,
    setup(D) {
      const r = PLACE.planes.runway;
      spawnMissionVeh(D, 'veh', 'skylark', r, { color: 0x0a6fb8 });
    },
    fail: (D) => (D.veh.dead ? 'You crashed the plane' : null),
    steps: [
      talk([
        ['Captain Lou', 'So you want to fly? Hop in the Skylark at the end of the runway.'],
        [
          'Captain Lou',
          'Throttle up, keep it straight, and pull back gently once you are fast. Fly through every ring, then land back here.',
        ],
      ]),
      getIn('Get in the Skylark'),
      checkpoints('Fly through the rings', () => FLIGHT_RINGS, { veh: 'D', ring: 16 }),
      {
        text: 'Land on the runway and stop',
        start() {
          const r = AIRPORT.rwy;
          markAt({ x: (r.x0 + r.x1) / 2, z: r.z }, 0xffd23f, 18, 4);
        },
        update(dt, D) {
          const r = AIRPORT.rwy,
            v = D.veh;
          if (v.ground && v.spd < 3 && v.pos.x > r.x0 && v.pos.x < r.x1 && Math.abs(v.pos.z - r.z) < r.w) {
            clearMarks();
            return true;
          }
          return false;
        },
      },
      talk([['Captain Lou', 'Smooth landing! You are a natural. The Skylark is yours, kid.']]),
    ],
    pass(D) {
      const g = { id: 'skylark', color: 0x0a6fb8, uid: Date.now() % 1e9 };
      S.garage.push(g);
      D.veh.owned = true;
      D.veh.mission = false;
      D.veh.garageUid = g.uid;
      MS.ents = MS.ents.filter((e) => e !== D.veh);
    },
  },
  {
    id: 'm7',
    order: 6,
    name: 'The Big Splash',
    at: () => PLACE.garage.door,
    reward: 50000,
    setup(D) {
      const r = PLACE.garage.road;
      spawnMissionVeh(D, 'veh', 'venturo', { x: r.x + 10, z: r.z, h: Math.PI / 2 }, { color: 0x1d1f22 });
      const dk = PLACE.boats.dock[0];
      spawnMissionVeh(D, 'boat', 'speedboat', dk, { color: 0xffd23f });
    },
    fail: (D) =>
      D.veh.dead && MS.i < 6
        ? 'The getaway car was destroyed'
        : D.boat.dead
          ? 'The boat was destroyed'
          : null,
    steps: [
      talk([
        ['Rico', 'This is it, cousin. The big one. Palmora Savings is moving a load of gold bars tonight.'],
        [
          'Rico',
          'My crew does the inside work. You drive. Then we leave by sea, where the cops cannot follow.',
        ],
      ]),
      getIn('Get in the getaway car'),
      goTo(
        'Drive the crew to Palmora Savings Bank',
        () => ({ x: PLACE.bank.door.x, z: RZ[PLACE.bank.j] + 5 }),
        8,
        { veh: 'D' },
      ),
      timerStep('Keep the engine running…', 12, (dt, D) => {
        if (!D.alarm && D.tleft < 6) {
          D.alarm = true;
          say('Rico', 'Alarm! Alarm! Go, go, go!', 3);
          setWanted(3);
        }
      }),
      goTo('Get to the marina', () => PLACE.boats.dock[0], 10, {}),
      getIn('Get in the speedboat', 'boat'),
      goTo('Escape to the island', () => PLACE.villa.dock[0], 14, { veh: (v) => v.kind === 'boat' }),
      loseCops('Lose the cops'),
      talk([
        ['Rico', 'We did it! Gold, sun and sea. This villa belonged to the bank manager. Now it is yours.'],
        ['Rico', 'Welcome to the good life, cousin. Palmora is ours.'],
      ]),
    ],
    pass() {
      if (!S.homes.includes('villa')) S.homes.push('villa');
      S.home = 'villa';
    },
  },
];

/* ---------------- side activities ---------------- */
const SIDE = [
  ...RACES.map((r, k) => ({
    id: r.id,
    kind: 'race',
    name: 'Street race: ' + r.name,
    at: () => raceStart(r),
    race: r,
    needStory: 5,
    fee: 200,
    prize: 1500 + k * 500,
  })),
  {
    id: 'flight',
    kind: 'flight',
    name: 'Flight challenge',
    at: () => ({ x: PLACE.planes.door.x + 6, z: PLACE.planes.door.z + 4 }),
    needStory: 6,
    prize: 2000,
  },
  {
    id: 'boat',
    kind: 'boat',
    name: 'Boat time trial',
    at: () => ({ x: PLACE.boats.door.x + 6, z: PLACE.boats.door.z + 6 }),
    needStory: 0,
    prize: 1500,
  },
  {
    id: 'pizzajob',
    kind: 'pizza',
    name: 'Pizza delivery job',
    at: () => ({ x: PLACE.pizza.door.x + 4, z: PLACE.pizza.door.z }),
    needStory: 3,
    prize: 0,
  },
];
function sideMission(a) {
  if (a.kind === 'race') {
    const r = a.race;
    return {
      id: a.id,
      name: a.name,
      side: true,
      reward: a.prize,
      setup(D) {
        spend(a.fee);
        const st = raceStart(r);
        spawnMissionVeh(D, 'veh', PL.veh && PL.veh.kind === 'car' ? PL.veh.id : 'stallion', st, {
          color: PL.veh ? PL.veh.color : 0x2d6cdf,
        });
        if (PL.veh && PL.veh.kind === 'car') {
          const old = PL.veh;
          exitVehicle(false);
          old.remove();
        }
        setupRacers(D, r, 3, ['stallion', 'vortex', 'coaster', 'razor']);
      },
      fail: (D) => (D.veh.dead ? 'Your car was wrecked' : null),
      steps: [
        getIn('Get in your car'),
        timerStep('Get ready…', 3, (dt, D) => {
          if (!D.cd || Math.ceil(D.tleft) !== D.cd) {
            D.cd = Math.ceil(D.tleft);
            bigMessage(String(D.cd), '', 800);
            sfx('click');
          }
          PL.veh.vel.multiplyScalar(0.5);
        }),
        checkpoints('Win the race', () => raceCPs(r), { veh: 'D', r: 9, race: true }),
      ],
      during(dt, D) {
        if (MS.i >= 2) driveRacers(dt, D);
      },
      check(D) {
        if (MS.i === 2 && (D.finished || 0) > 0) return 'Someone beat you to the line';
        return null;
      },
    };
  }
  if (a.kind === 'flight')
    return {
      id: a.id,
      name: a.name,
      side: true,
      reward: a.prize,
      noCops: true,
      setup(D) {
        spawnMissionVeh(D, 'veh', 'skylark', PLACE.planes.runway, { color: 0xffffff });
      },
      fail: (D) => (D.veh.dead ? 'You crashed' : null),
      steps: [
        getIn('Get in the Skylark on the runway'),
        checkpoints('Fly through the rings before time runs out', () => FLIGHT_RINGS, {
          veh: 'D',
          ring: 16,
          time: 210,
        }),
      ],
    };
  if (a.kind === 'boat')
    return {
      id: a.id,
      name: a.name,
      side: true,
      reward: a.prize,
      setup(D) {
        spawnMissionVeh(D, 'veh', 'speedboat', PLACE.boats.dock[1] || PLACE.boats.dock[0], {
          color: 0xff5a5f,
        });
      },
      fail: (D) => (D.veh.dead ? 'Your boat was wrecked' : null),
      steps: [
        getIn('Get in the speedboat'),
        checkpoints('Hit every buoy before time runs out', () => BOAT_PTS, { veh: 'D', r: 12, time: 150 }),
      ],
    };
  return {
    id: a.id,
    name: a.name,
    side: true,
    reward: 0,
    setup(D) {
      const r = PLACE.pizza.road;
      spawnMissionVeh(D, 'veh', 'zipper', { x: r.x, z: r.z, h: Math.PI / 2 }, { color: 0xc92a2a });
    },
    fail: (D) => (D.veh.dead ? 'The scooter was wrecked' : null),
    steps: [
      getIn('Get on the scooter'),
      checkpoints(
        'Deliver the pizzas while they are hot',
        () => {
          const out = [];
          let p = PLACE.pizza.door;
          for (let k = 0; k < 5; k++) out.push((p = sidewalkSpot(p.x, p.z, 120, 400)));
          return out;
        },
        { time: 270, veh: 'D', r: 6, onCP: () => earn(60, 'Delivery') },
      ),
    ],
    pass() {
      earn(200, 'Tips');
    },
  };
}

/* ---------------- running missions ---------------- */
function storyMission() {
  return MISSIONS.find((m) => m.order === S.story && !S.done[m.id]);
}
function missionNoCops() {
  return !!(MS.cur && MS.cur.noCops);
}
function startMission(m) {
  if (MS.cur) return;
  MS.cur = m;
  MS.i = -1;
  MS.D = {};
  MS.events = [];
  MS.t = 0;
  clearMarks();
  if (m.setup) m.setup(MS.D);
  refreshGivers();
  bigMessage(m.side ? m.name.toUpperCase() : m.name.toUpperCase(), m.side ? '' : 'Story mission', 2200);
  nextStep();
}
function nextStep() {
  MS.i++;
  const m = MS.cur;
  if (MS.i >= m.steps.length) return passMission();
  const st = m.steps[MS.i];
  MS.t = 0;
  st.start(MS.D);
  setObjective(st.text);
}
function passMission() {
  const m = MS.cur,
    D = MS.D;
  if (m.pass) m.pass(D);
  if (m.reward) earn(m.reward, m.name);
  if (!m.side) {
    S.done[m.id] = true;
    S.story = Math.max(S.story, m.order + 1);
    S.stats.missions++;
  } else S.stats.jobs++;
  sfx('pass');
  bigMessage(m.side ? 'COMPLETE' : 'MISSION PASSED', m.reward ? '+' + money(m.reward) : '', 3500);
  endMission();
  writeSave();
  if (!m.side) {
    const nx = storyMission();
    setTimeout(
      () =>
        toast(
          nx
            ? `New mission available: ${nx.name}. Check the map for the ★.`
            : 'You finished the story! Keep exploring Palmora.',
          5000,
        ),
      3600,
    );
  }
}
function failMission(reason) {
  if (!MS.cur) return false;
  sfx('fail');
  bigMessage('MISSION FAILED', reason || '', 3500);
  endMission();
  return false;
}
function endMission() {
  const D = MS.D;
  clearMarks();
  setObjective('');
  say('', '', 0);
  for (const e of MS.ents) if (e && VEHICLES.includes(e) && e !== PL.veh) e.remove();
  if (D.racers) for (const r of D.racers) if (VEHICLES.includes(r)) r.remove();
  if (D.veh && PL.veh === D.veh && !D.veh.owned) {
    D.veh.mission = false;
    D.veh.parked = false;
  }
  MS.ents = [];
  MS.cur = null;
  refreshGivers();
}
function updateMission(dt, t) {
  for (const m of MS.markers) {
    animMarker(m, t);
    if (m.userData.follow) m.position.copy(m.userData.follow.pos);
    if (m.geometry && m.geometry.type === 'TorusGeometry') m.material.opacity = 0.6 + Math.sin(t * 4) * 0.2;
  }
  if (!MS.cur) return;
  const m = MS.cur,
    st = m.steps[MS.i];
  MS.t += dt;
  if (m.during) m.during(dt, MS.D);
  const reason = (m.fail && m.fail(MS.D)) || (m.check && m.check(MS.D));
  if (reason) return failMission(reason);
  if (st.update(dt, MS.D)) {
    if (MS.cur === m) nextStep();
  }
  const tl =
    MS.cur && MS.D.tleft !== undefined && (st.timer || (MS.cur.steps[MS.i] && MS.cur.steps[MS.i].timer))
      ? MS.D.tleft
      : null;
  setTimer(tl);
  if (st.race && MS.D.racers) {
    let place = 1;
    const my = MS.D.ci;
    for (const r of MS.D.racers) {
      const prog = r.ai.done
        ? 99
        : MS.D.cps.findIndex((c) => d2(c.x, c.z, MS.D.line[r.ai.li].x, MS.D.line[r.ai.li].z) < 900);
      if (prog > my || r.ai.done) place++;
    }
    setObjective(
      `Win the race · position ${place}/${MS.D.racers.length + 1} · checkpoint ${my + 1}/${MS.D.cps.length}`,
    );
  }
  MS.events = [];
}
function onBought(type) {
  MS.events.push(type);
}

/* ---------------- what can be started here ---------------- */
let giverMarks = [];
let RICO = null;
function refreshGivers() {
  for (const g of giverMarks) scene.remove(g.m);
  giverMarks = [];
  if (MS.cur) return;
  const sm = storyMission();
  if (sm) {
    const p = sm.at();
    const m = makeMarker(0xffd23f, 1.4, 2.2);
    m.position.set(p.x, groundAt(p.x, p.z), p.z);
    giverMarks.push({ m, mission: sm, p, story: true });
  }
  for (const a of SIDE) {
    if (S.story < a.needStory) continue;
    const p = a.at();
    const m = makeMarker(0x37b6ff, 1.4, 2.2);
    m.position.set(p.x, groundAt(p.x, p.z), p.z);
    giverMarks.push({ m, side: a, p });
  }
  // Rico waits at the start of his missions
  if (!RICO) {
    RICO = makePerson(RICO_LOOK);
    scene.add(RICO.root);
  }
  const rm = sm && ['m1', 'm2', 'm4', 'm7'].includes(sm.id) ? sm.at() : null;
  RICO.root.visible = !!rm;
  if (rm) {
    RICO.root.position.set(rm.x + 1.6, groundAt(rm.x + 1.6, rm.z), rm.z);
    RICO.root.rotation.y = Math.PI;
  }
}
function missionActions(list, dt, t) {
  for (const g of giverMarks) {
    g.m.visible = !MS.cur;
    animMarker(g.m, t);
  }
  if (RICO && RICO.root.visible) animPerson(RICO, dt, MS.cur ? 'idle' : 'idle', 0);
  if (MS.cur || PL.indoor) {
    if (MS.cur)
      list.push({
        label: 'Quit mission',
        key: 'mission',
        run: () => failMission('You quit'),
        pri: 0,
        hidden: true,
      });
    return;
  }
  for (const g of giverMarks) {
    const q = me();
    if (d2(q.x, q.z, g.p.x, g.p.z) > 3.2 * 3.2) continue;
    if (g.story)
      list.push({ label: 'Start mission: ' + g.mission.name, run: () => startMission(g.mission), pri: 5 });
    else {
      const a = g.side;
      list.push({
        label: `${a.name}${a.fee ? ' · entry ' + money(a.fee) : a.prize ? ' · prize ' + money(a.prize) : ''}`,
        run: () => {
          if (a.fee && S.money < a.fee) return toast('Not enough money for the entry fee.');
          startMission(sideMission(a));
        },
        pri: 4,
      });
    }
  }
  // taxi job
  if (PL.veh && PL.veh.def.taxi)
    list.push({ label: TAXI.on ? 'Stop taxi job' : 'Start taxi job', run: toggleTaxi, pri: 4 });
}

/* ---------------- taxi job ---------------- */
const TAXI = { on: false, stage: '', fare: null, ped: null, dest: null, tl: 0, mark: null };
function toggleTaxi() {
  if (TAXI.on) return stopTaxi('Taxi job ended.');
  TAXI.on = true;
  TAXI.count = 0;
  newFare();
  toast('Taxi job started. Pick up the passenger.');
}
function stopTaxi(msg) {
  TAXI.on = false;
  if (TAXI.mark) scene.remove(TAXI.mark);
  if (TAXI.ped) (PED_GROUP.remove(TAXI.ped.root), disposePerson(TAXI.ped));
  TAXI.ped = TAXI.mark = null;
  if (!MS.cur) WAYPOINT = null;
  setTimer(null);
  if (msg) toast(msg);
}
function newFare() {
  const v = PL.veh;
  const p = sidewalkSpot(v.pos.x, v.pos.z, 90, 320);
  TAXI.stage = 'pickup';
  TAXI.at = p;
  if (TAXI.mark) scene.remove(TAXI.mark);
  TAXI.mark = makeMarker(0x37b6ff, 2.5, 2);
  TAXI.mark.position.set(p.x, CURB, p.z);
  TAXI.ped = makePerson(randomLook());
  TAXI.ped.root.position.set(p.x, CURB, p.z);
  PED_GROUP.add(TAXI.ped.root);
  WAYPOINT = { x: p.x, z: p.z };
  setObjective('Taxi: pick up the passenger');
}
function updateTaxi(dt, t) {
  if (!TAXI.on) return;
  const v = PL.veh;
  if (!v || !v.def.taxi) return stopTaxi('Taxi job ended.');
  if (TAXI.mark) animMarker(TAXI.mark, t);
  if (TAXI.ped) {
    TAXI.ped.root.lookAt(v.pos.x, TAXI.ped.root.position.y, v.pos.z);
    animPerson(TAXI.ped, dt, Math.sin(t * 2) > 0.6 ? 'cheer' : 'idle', 0);
  }
  if (TAXI.stage === 'pickup') {
    if (d2(v.pos.x, v.pos.z, TAXI.at.x, TAXI.at.z) < 9 * 9 && v.speed < 2.5) {
      PED_GROUP.remove(TAXI.ped.root);
      disposePerson(TAXI.ped);
      TAXI.ped = null;
      const d = sidewalkSpot(v.pos.x, v.pos.z, 300, 900);
      const dist = Math.hypot(d.x - v.pos.x, d.z - v.pos.z);
      TAXI.dest = d;
      TAXI.tl = dist / 9 + 25;
      TAXI.fare = Math.round(15 + dist * 0.07);
      TAXI.stage = 'drive';
      TAXI.mark.position.set(d.x, CURB, d.z);
      WAYPOINT = { x: d.x, z: d.z };
      setObjective(`Taxi: drive the passenger to the marker · fare ${money(TAXI.fare)}`);
      say(
        'Passenger',
        pick([
          'Downtown, and step on it!',
          'Take me to my friend’s place, please.',
          'I am late! Hurry!',
          'Nice ride. Let’s go.',
        ]),
        3,
      );
    }
  } else if (TAXI.stage === 'drive') {
    TAXI.tl -= dt;
    setTimer(Math.max(0, TAXI.tl));
    if (d2(v.pos.x, v.pos.z, TAXI.dest.x, TAXI.dest.z) < 10 * 10 && v.speed < 3) {
      const tip = TAXI.tl > 0 ? Math.round(TAXI.fare * 0.5) : 0;
      earn(TAXI.fare + tip, 'Taxi fare');
      sfx('cash');
      TAXI.count++;
      S.stats.jobs++;
      toast(`Fare ${money(TAXI.fare)}${tip ? ' + tip ' + money(tip) : ''} · ${TAXI.count} fares today`);
      setTimer(null);
      newFare();
    }
  }
}

/* ---------------- stunt jumps ---------------- */
const JUMP = { on: null, slow: 0 };
function updateJumps(dt) {
  const v = PL.veh;
  if (!v || v.kind === 'plane' || v.kind === 'heli' || v.kind === 'boat') {
    JUMP.on = null;
    return 1;
  }
  if (!JUMP.on && !v.ground && v.airT < 0.15) {
    for (let k = 0; k < RAMPS.length; k++) {
      const r = RAMPS[k];
      if (d2(v.pos.x, v.pos.z, r.jumpAt.x, r.jumpAt.z) < 7 * 7 && v.speed > 14) JUMP.on = { k, t: 0 };
    }
  }
  if (JUMP.on) {
    JUMP.on.t += dt;
    if (v.ground) {
      const k = JUMP.on.k,
        air = JUMP.on.t;
      JUMP.on = null;
      if (air > 0.9) {
        const first = !S.jumps.includes(k);
        if (first) {
          S.jumps.push(k);
          earn(500, 'Stunt jump');
        }
        bigMessage(
          'STUNT JUMP!',
          `${air.toFixed(1)} s in the air${first ? ' · +$500 · ' + S.jumps.length + '/' + RAMPS.length : ''}`,
          2600,
        );
        sfx('pass');
      }
      return 1;
    }
    return JUMP.on.t < 2.5 ? 0.45 : 1;
  }
  return 1;
}
function onLanding() {}

/* ---------------- golden shells ---------------- */
const SHELLS = [];
const SHELL_G = new THREE.TorusKnotGeometry(0.28, 0.1, 48, 8, 2, 3);
function buildShells() {
  const r = seeded(99);
  const spots = [];
  for (let k = 0; k < 8; k++) spots.push({ x: CITY.x1 + 15 + r() * 80, z: -700 + r() * 1400 });
  for (let k = 0; k < 4; k++) spots.push({ x: -650 + r() * 1250, z: CITY.z1 + 10 + r() * 50 });
  for (let k = 0; k < 4; k++) {
    const a = r() * 6.28,
      d = 20 + r() * 60;
    spots.push({ x: ISLAND.x + Math.cos(a) * d, z: ISLAND.z + Math.sin(a) * d });
  }
  for (const p of HELIPADS.slice(0, 6)) spots.push({ x: p.x + 4, z: p.z + 4, y: p.y });
  for (let k = 0; k < 3; k++) spots.push({ x: -70 + r() * 140, z: -250 + r() * 140 });
  spots.push({ x: LAND.x1 + 110, z: -220, y: 0.45 });
  spots.push({ x: LAND.x1 + 50, z: 520, y: 0.45 });
  spots.push({ x: AIRPORT.rect.x0 + 30, z: AIRPORT.rect.z1 - 20 });
  for (const rp of RAMPS.slice(0, 3))
    spots.push({ x: rp.jumpAt.x + rp.dx * 18, z: rp.jumpAt.z + rp.dz * 18, y: 6 });
  spots.slice(0, 30).forEach((p, k) => {
    const m = new THREE.Mesh(SHELL_G, GOLD);
    const y = p.y !== undefined ? p.y : groundAt(p.x, p.z);
    m.position.set(p.x, y + 1.1, p.z);
    m.castShadow = true;
    scene.add(m);
    SHELLS.push({ m, k, x: p.x, y: y + 1.1, z: p.z });
    if (S.shells.includes(k)) m.visible = false;
  });
}
function updateShells(dt, t) {
  const q = me();
  for (const s of SHELLS) {
    if (!s.m.visible) continue;
    s.m.rotation.y = t * 2;
    s.m.position.y = s.y + Math.sin(t * 2 + s.k) * 0.2;
    if (d2(q.x, q.z, s.x, s.z) < 2.6 * 2.6 && Math.abs((q.y || 0) + 1 - s.y) < 3) {
      s.m.visible = false;
      S.shells.push(s.k);
      earn(250, 'Golden shell');
      emit('cash', s.x, s.y, s.z, 0, 3, 0, 12);
      sfx('cash');
      bigMessage('GOLDEN SHELL', `${S.shells.length}/${SHELLS.length} found · +$250`, 2200);
      if (S.shells.length === SHELLS.length) {
        earn(10000, 'All shells');
        setTimeout(() => bigMessage('SHELL COLLECTOR', 'You found every golden shell! +$10,000', 4000), 2400);
      }
    }
  }
}
