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
/* the cast: people who give missions or show up in them */
const MS_LOOKS = {
  rico: RICO_LOOK,
  tony: {
    body: 'm',
    skin: 1,
    hair: 'curly',
    hairCol: 0,
    beard: 'mustache',
    top: 'tee',
    topCol: 0xffffff,
    bottom: 'trousers',
    botCol: 0x1d1f22,
    shoes: 'loafers',
    shoeCol: 0x1d1f22,
    hat: 'cap',
    hatCol: 0xd62f3f,
    glasses: 'none',
    jewel: 'none',
  },
  lou: {
    body: 'm',
    skin: 0,
    hair: 'short',
    hairCol: 5,
    beard: 'mustache',
    top: 'polo',
    topCol: 0xffffff,
    bottom: 'trousers',
    botCol: 0x1d2f6f,
    shoes: 'loafers',
    shoeCol: 0x1d1f22,
    hat: 'cap',
    hatCol: 0x1d2f6f,
    glasses: 'aviator',
    jewel: 'none',
  },
  dee: {
    body: 'f',
    skin: 4,
    hair: 'ponytail',
    hairCol: 0,
    beard: 'none',
    top: 'hoodie',
    topCol: 0x1d1f22,
    bottom: 'jeans',
    botCol: 0x1d2f6f,
    shoes: 'sneakers',
    shoeCol: 0x1d1f22,
    hat: 'beanie',
    hatCol: 0x1d1f22,
    glasses: 'none',
    jewel: 'none',
  },
};

/* ---------------- helpers ---------------- */
function nodeXZ(i, j) {
  return { x: RX[i], z: RZ[j] };
}
// which way the street lies from a spot on a block's edge (from sidewalkSpot)
function MS_kerbOut(p) {
  const b = PED_BLOCKS.find(
    (b) => p.x >= b.x0 - 0.05 && p.x <= b.x1 + 0.05 && p.z >= b.z0 - 0.05 && p.z <= b.z1 + 0.05,
  );
  if (!b) return { x: 0, z: 1 };
  const e = [
    [p.x - b.x0, -1, 0],
    [b.x1 - p.x, 1, 0],
    [p.z - b.z0, 0, -1],
    [b.z1 - p.z, 0, 1],
  ].sort((a, c) => a[0] - c[0])[0];
  return { x: e[1], z: e[2] };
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
// height a marker should stand at: the sea surface over water, the ground (or a pier) elsewhere
function MS_floorAt(x, z) {
  return isWater(x, z) ? WATER_Y : groundAt(x, z);
}
function markAt(p, color, r, h) {
  const m = makeMarker(color || 0xffd23f, r || 2.4, h || 3);
  m.position.set(p.x, p.y !== undefined ? p.y : MS_floorAt(p.x, p.z), p.z);
  MS.markers.push(m);
  WAYPOINT = { x: p.x, z: p.z };
  return m;
}
// a floating arrow over a vehicle (no column through the roof)
function MS_markVeh(v, color) {
  const m = makeMarker(color || 0x37b6ff, 0.5, (v.def.hgt || 1.5) + 0.8);
  m.children[0].visible = false;
  m.children[1].visible = false;
  m.position.copy(v.pos);
  m.userData.follow = v;
  MS.markers.push(m);
  WAYPOINT = { x: v.pos.x, z: v.pos.z };
  return m;
}
// markers build their own geometry: free it when they go, or every checkpoint leaks GPU memory
function MS_dispose(m) {
  scene.remove(m);
  m.traverse((o) => {
    if (o.geometry && o.geometry !== CHEV_G) o.geometry.dispose();
    if (o.material && !MS_shared(o.material)) o.material.dispose();
  });
}
function MS_shared(mt) {
  for (const k in MARK_MAT) if (MARK_MAT[k] === mt) return true;
  return false;
}
function clearMarks() {
  for (const m of MS.markers) MS_dispose(m);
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
    Math.abs((q.y || 0) - (p.y !== undefined ? p.y : MS_floorAt(p.x, p.z))) < 8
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
// objective and timer only touch the page when they change
let MS_objNow = null,
  MS_timerNow = null;
function MS_obj(t) {
  t = t || '';
  if (t === MS_objNow) return;
  MS_objNow = t;
  setObjective(t);
}
function MS_timer(sec) {
  const k = sec === null || sec === undefined ? null : Math.max(0, Math.ceil(sec));
  if (k === MS_timerNow) return;
  MS_timerNow = k;
  setTimer(k);
}
function MS_inOn(v) {
  return v.kind === 'bike' || v.kind === 'boat' ? 'on' : 'in';
}
function MS_vehName(v) {
  return v.kind === 'bike' && v.def.body === 'scooter' ? 'scooter' : v.def.name;
}
// why a mission vehicle can no longer be used, or null
function MS_lost(v, what) {
  if (!v) return null;
  if (v.dead) return what + ' was destroyed';
  if (v.kind !== 'boat' && v.sink > 1.2) return what + ' ended up in the sea';
  return null;
}
// a spot beside a place's door, a little out on the pavement
function MS_beside(p, side, out) {
  const f = p.face || 0,
    d = p.door;
  return {
    x: d.x + Math.sin(f) * (out || 1.4) + Math.cos(f) * (side || 1.8),
    z: d.z + Math.cos(f) * (out || 1.4) - Math.sin(f) * (side || 1.8),
    h: f,
  };
}

/* ---------------- the cast: people standing at mission spots ---------------- */
const MS_ACT = {};
function MS_actor(key) {
  let a = MS_ACT[key];
  if (!a) {
    a = MS_ACT[key] = {
      P: makePerson(MS_LOOKS[key] || randomLook()),
      on: false,
      home: null,
      go: null,
      cheer: 0,
    };
    a.P.root.visible = false;
    scene.add(a.P.root);
  }
  return a;
}
function MS_put(key, p, fx, fz) {
  const a = MS_actor(key),
    r = a.P.root;
  a.on = true;
  a.go = null;
  r.visible = true;
  r.position.set(p.x, groundAt(p.x, p.z), p.z);
  if (fx !== undefined) r.rotation.y = Math.atan2(fx - p.x, fz - p.z);
  else if (p.h !== undefined) r.rotation.y = p.h;
  return a;
}
function MS_hide(key) {
  const a = MS_ACT[key];
  if (!a) return;
  a.on = false;
  a.go = null;
  a.P.root.visible = false;
}
function MS_walk(key, x, z, run, done) {
  const a = MS_actor(key);
  if (!a.on) MS_put(key, { x, z });
  a.go = { x, z, run, done };
}
function MS_updateActors(dt) {
  const q = me();
  for (const key in MS_ACT) {
    const a = MS_ACT[key],
      r = a.P.root;
    if (!MS.cur && !a.go) {
      // between missions: givers wait at their spot; everyone else leaves once you are out of sight
      if (a.home) {
        const away = d2(r.position.x, r.position.z, a.home.x, a.home.z) > 4;
        if (!a.on || (away && d2(q.x, q.z, r.position.x, r.position.z) > 90 * 90)) {
          if (!a.on || d2(q.x, q.z, a.home.x, a.home.z) > 90 * 90) MS_put(key, a.home);
        }
      } else if (a.on && d2(q.x, q.z, r.position.x, r.position.z) > 90 * 90) MS_hide(key);
    }
    if (!a.on) continue;
    const dq = d2(q.x, q.z, r.position.x, r.position.z);
    if (dq > 150 * 150 && !a.go) continue;
    if (a.go) {
      const g = a.go,
        dx = g.x - r.position.x,
        dz = g.z - r.position.z,
        d = Math.hypot(dx, dz);
      const sp = g.run ? 5.2 : 1.6;
      if (d < 0.4) {
        a.go = null;
        if (g.done) g.done(a);
      } else {
        const s = Math.min(d, sp * dt);
        r.position.x += (dx / d) * s;
        r.position.z += (dz / d) * s;
        r.position.y = groundAt(r.position.x, r.position.z);
        r.rotation.y = Math.atan2(dx, dz);
        animPerson(a.P, dt, g.run ? 'run' : 'walk', sp);
        continue;
      }
    }
    if (a.cheer > 0) {
      a.cheer -= dt;
      animPerson(a.P, dt, 'cheer', 0);
    } else animPerson(a.P, dt, 'idle', 0);
    // look at the player when they come close
    if (dq < 14 * 14 && !PL.indoor) {
      const want = Math.atan2(q.x - r.position.x, q.z - r.position.z);
      r.rotation.y += wrapA(want - r.rotation.y) * Math.min(1, dt * 4);
    }
  }
}

/* ---------------- step builders ---------------- */
// lines: [[who, text], ...]; cast(D) can place the people who speak
const talk = (lines, cast) => ({
  text: '',
  start(D) {
    D.li = 0;
    D.lt = 0;
    if (cast) cast(D);
    say(lines[0][0], lines[0][1], 99);
  },
  update(dt, D) {
    D.lt += dt;
    const need = Math.max(2.6, lines[D.li][1].length * 0.058);
    const skip = D.lt > 0.6 && (IN.pressed.act || IN.pressed.skip || IN.pressed.jump);
    // the press that skips a line is used up: the one ending the talk entered Beach Burger in the same frame
    if (skip) IN.pressed.act = IN.pressed.skip = IN.pressed.jump = false;
    if (D.lt > need || skip) {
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
/** Someone is talking to you (a mission's dialogue), or the mission is busy with you: nothing nearby is offered.
    The key that skips a line walked you into Beach Burger next to Rico mid-sentence, and while Fresh Coat
    fixed the Breeze for free it offered to sell you the same repair. */
function MS_busy() {
  const st = MS.cur && MS.cur.steps && MS.cur.steps[MS.i];
  return !!(st && (st.talk || st.busy));
}
// keeps you with the mission vehicle: while you are out of it the objective and marker point back to it
function MS_guard(D, key, text) {
  const v = D[key];
  const ok = typeof key === 'function' ? inVeh(key) : PL.veh === v;
  if (ok) {
    if (D.away) {
      D.away = false;
      clearMarks();
      if (D.showAgain) D.showAgain();
      MS_obj(text);
    }
    return true;
  }
  if (!D.away && v && !v.dead) {
    D.away = true;
    clearMarks();
    MS_markVeh(v);
    MS_obj(`Get back ${MS_inOn(v)} the ${MS_vehName(v)}`);
  }
  return false;
}
const goTo = (text, posFn, r, o) => {
  o = o || {};
  return {
    text,
    start(D) {
      D.tp = typeof posFn === 'function' ? posFn(D) : posFn;
      D.away = false;
      D.heat = false;
      D.slow = null;
      D.showAgain = () => markAt(D.tp, o.color, o.mr || Math.min(r || 3, 4), o.h);
      D.showAgain();
      if (o.onStart) o.onStart(D);
    },
    update(dt, D) {
      if (o.veh && !MS_guard(D, o.veh, text)) return false;
      if (o.foot && PL.veh) return false;
      if (o.noCops) {
        // do not lead the police to the garage
        if (WANTED.level > 0 && !D.heat) {
          D.heat = true;
          MS_obj('Lose the cops first');
        } else if (!WANTED.level && D.heat) {
          D.heat = false;
          MS_obj(text);
        }
        if (D.heat) return false;
      }
      if (near(D.tp, r || 3)) {
        if (o.stop && PL.veh && PL.veh.speed > 3) {
          if (!D.slow) MS_obj((D.slow = 'Stop here'));
          return false;
        }
        clearMarks();
        sfx('check');
        return true;
      }
      if (D.slow) {
        D.slow = null;
        MS_obj(text);
      }
      return false;
    },
  };
};
const getIn = (text, key) => ({
  text,
  start(D) {
    MS_markVeh(D[key || 'veh']);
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
// 3-2-1-GO with the car held on the line
function MS_countdown(key) {
  return {
    text: 'Get ready…',
    start(D) {
      D.tleft = 3;
      D.cd = 0;
      const v = D[key || 'veh'];
      D.hold = { x: v.pos.x, z: v.pos.z, h: v.h };
    },
    update(dt, D) {
      D.tleft -= dt;
      const v = D[key || 'veh'];
      if (PL.veh === v) {
        v.pos.x = D.hold.x;
        v.pos.z = D.hold.z;
        v.h = D.hold.h;
        v.vel.set(0, 0, 0);
      }
      const n = Math.ceil(D.tleft);
      if (n !== D.cd && n > 0) {
        D.cd = n;
        bigMessage(String(n), '', 800);
        sfx('click');
      }
      if (D.tleft <= 0) {
        bigMessage('GO!', '', 900);
        sfx('check');
        return true;
      }
      return false;
    },
  };
}
function checkpoints(text, ptsFn, o) {
  o = o || {};
  const label = (D) => (o.count ? `${text} (${Math.min(D.ci + 1, D.cps.length)}/${D.cps.length})` : text);
  return {
    text,
    start(D) {
      D.cps = ptsFn(D);
      D.ci = 0;
      D.away = false;
      D.out = 0;
      if (o.time) D.tleft = o.time;
      D.showAgain = () => showCP(D, o);
      showCP(D, o);
      if (o.count) MS_obj(label(D));
    },
    update(dt, D) {
      if (o.time) {
        D.tleft -= dt;
        if (D.tleft <= 0) return failMission('Out of time');
      }
      if (o.veh) {
        const ok = MS_guard(D, o.veh, label(D));
        if (!ok) {
          D.out += dt;
          const left = 30 - D.out;
          if (left <= 0) return failMission('You left your ' + MS_vehName(D[o.veh]));
          if (left < 10)
            MS_obj(`Get back ${MS_inOn(D[o.veh])} the ${MS_vehName(D[o.veh])}! ${Math.ceil(left)}`);
          return false;
        }
        D.out = 0;
      }
      const cp = D.cps[D.ci];
      const q = me();
      let hit =
        cp.y !== undefined
          ? Math.hypot(q.x - cp.x, (q.y || 0) - cp.y, q.z - cp.z) < (o.ring || 15)
          : d2(q.x, q.z, cp.x, cp.z) < (o.r || 7) ** 2 && Math.abs((q.y || 0) - MS_floorAt(cp.x, cp.z)) < 8;
      // a pizza is handed over, not thrown: stop by the customer (riding past at 60 km/h delivered it)
      if (o.hand) {
        const fast = hit && !!PL.veh && PL.veh.speed > 4;
        if (fast !== !!D.handMsg) {
          D.handMsg = fast;
          MS_obj(fast ? 'Stop by the customer to hand it over' : label(D));
        }
        if (fast) hit = false;
      }
      if (hit) {
        D.ci++;
        sfx('check');
        if (o.onCP) o.onCP(D, cp);
        if (D.ci >= D.cps.length) {
          clearMarks();
          return true;
        }
        showCP(D, o);
        if (o.count) MS_obj(label(D));
      }
      return false;
    },
    timer: !!o.time,
    race: !!o.race,
  };
}
function showCP(D, o) {
  clearMarks();
  const cp = D.cps[D.ci],
    last = D.ci === D.cps.length - 1;
  if (cp.y !== undefined) {
    const r = makeRing(last ? 0xffd23f : 0x37b6ff, 13);
    r.position.set(cp.x, cp.y, cp.z);
    // rings face along the route (or a set direction, like the approach to the runway)
    const nx = cp.face || D.cps[D.ci + 1] || null,
      pv = D.cps[D.ci - 1] || { x: cp.x - 10, y: cp.y, z: cp.z };
    r.lookAt(nx ? new V3(nx.x, nx.y, nx.z) : new V3(cp.x * 2 - pv.x, cp.y, cp.z * 2 - pv.z));
    MS.markers.push(r);
    WAYPOINT = { x: cp.x, z: cp.z };
  } else markAt(cp, last ? 0xffd23f : 0x37b6ff, (o && o.mr) || 5, 6);
  if (D.cps[D.ci + 1] && cp.y === undefined) {
    const n = D.cps[D.ci + 1];
    const m = makeMarker(0x37b6ff, 2, 2);
    m.position.set(n.x, MS_floorAt(n.x, n.z), n.z);
    m.children[0].material = markerMat(0x1a4f7a);
    MS.markers.push(m);
  }
  if (o && o.npc && D.npcFor !== D.ci) {
    D.npcFor = D.ci;
    // someone waits at the address, waving you down
    const key = D.ci % 2 ? 'custB' : 'custA';
    const a = MS_actor(key);
    setLook(a.P, randomLook());
    // at the kerb, facing the street you come along (they faced any way before)
    const n = MS_kerbOut(cp);
    MS_put(key, { x: cp.x - n.z * 0.8, z: cp.z + n.x * 0.8 }, cp.x + n.x * 6, cp.z + n.z * 6);
  }
}
function spawnMissionVeh(D, key, id, spot, o) {
  // nothing left standing in its spot (a car kept from a try you quit in, a parked car): it would sit inside
  // the new one, and you could get into the wrong car. Never this mission's own: the race grid puts the
  // rivals 3.5 m beside your car.
  for (const e of VEHICLES.slice())
    if (e !== PL.veh && !e.owned && !e.driver && !e.mission && d2(e.pos.x, e.pos.z, spot.x, spot.z) < 3 * 3)
      e.remove();
  const v = new Vehicle(id, spot.x, spot.z, spot.h || 0, Object.assign({ mission: true }, o || {}));
  if (spot.y) {
    v.pos.y = spot.y;
    v.root.position.copy(v.pos);
  }
  D[key] = v;
  MS.ents.push(v);
  return v;
}
// put a vehicle somewhere, standing still
function MS_moveVeh(v, x, z, h) {
  v.pos.set(x, v.kind === 'boat' ? WATER_Y : groundAt(x, z), z);
  v.h = h;
  v.vel.set(0, 0, 0);
  v.spd = 0;
  v.vy = 0;
  if (v.q) v.q.setFromAxisAngle(UPV, h);
  v.root.position.copy(v.pos);
  v.root.rotation.set(0, h, 0);
}

/* ---------------- races ---------------- */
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
      [13, 2],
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
      [5, 4],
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
  [-860, 55, 400],
  // final approach gate, lined up with the runway
  [-880, 34, 640, 1],
].map((p) => ({ x: p[0], y: p[1], z: p[2], face: p[3] ? { x: p[0] + 100, y: p[1] - 6, z: p[2] } : null }));
const BOAT_PTS = [
  [860, 500],
  [950, 380],
  [1040, 250],
  [1100, 120],
  [1250, 140],
  [1310, 300],
  [1200, 420],
  [1000, 560],
  // the last turn and the finish sit well out from the marina: they used to be at its mouth and inside a slip,
  // and the turn at race speed swung you into the finger piers
  [930, 690],
  [870, 570],
].map((p) => ({ x: p[0], z: p[1] }));
/* the course itself, out on the water for the whole trial as a real one is: the turn marks are the inflatable
   three-sided cones of powerboat racing (red-orange PVC, a white band near the tip), the finish a black-and-white
   chequered can. They ride the swell, and one you clip ducks under, leans away and springs back with a splash.
   Two draw calls (the marks share one instanced mesh), only while the trial runs. */
let MS_BUOY_G = null;
function MS_buoyGeo() {
  if (MS_BUOY_G) return MS_BUOY_G;
  const lathe = (prof, seg) =>
    new THREE.LatheGeometry(
      prof.map((p) => new THREE.Vector2(p[0], p[1])),
      seg,
    );
  // turn mark: a full skirt at the waterline tapering to a rounded tip; three soft lobes round it
  const mk = lathe(
    [
      [0, -0.45],
      [0.9, -0.4],
      [1.1, -0.1],
      [1.12, 0.15],
      [1.0, 0.5],
      [0.82, 0.9],
      [0.66, 1.22],
      [0.655, 1.23],
      [0.52, 1.52],
      [0.515, 1.53],
      [0.36, 1.82],
      [0.2, 2.04],
      [0.08, 2.15],
      [0, 2.18],
    ],
    18,
  );
  const P = mk.attributes.position,
    col = new Float32Array(P.count * 3),
    red = new THREE.Color(0xe2401c),
    white = new THREE.Color(0xf4f1ea);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      z = P.getZ(i),
      y = P.getY(i),
      k = 1 + 0.14 * Math.cos(3 * Math.atan2(z, x));
    P.setXYZ(i, x * k, y, z * k);
    (y > 1.225 && y < 1.525 ? white : red).toArray(col, i * 3);
  }
  mk.setAttribute('color', new THREE.BufferAttribute(col, 3));
  mk.computeVertexNormals();
  // finish: a chequered can with a domed top. The lathe spaces its texture rows by profile point; spread them by
  // distance along the profile instead, or the squares on the tall side wall come out as long bars
  const fp = [
    [0, -0.45],
    [0.86, -0.4],
    [0.95, 0],
    [0.95, 1.85],
    [0.88, 2.15],
    [0.66, 2.38],
    [0.34, 2.5],
    [0, 2.53],
  ];
  const fin = lathe(fp, 20);
  const arc = [0];
  for (let j = 1; j < fp.length; j++)
    arc.push(arc[j - 1] + Math.hypot(fp[j][0] - fp[j - 1][0], fp[j][1] - fp[j - 1][1]));
  const UV = fin.attributes.uv;
  for (let k = 0; k < UV.count; k++) UV.setY(k, arc[k % fp.length] / arc[fp.length - 1]);
  // 16 squares round (about 37 cm each) and 12 up the 4.4 m profile
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 12; j++) {
      g.fillStyle = (i + j) % 2 ? '#141414' : '#f2f2ee';
      g.fillRect(i * 16, j * 16, 16, 16);
    }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  MS_BUOY_G = {
    mark: mk,
    markMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }),
    fin,
    finMat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0 }),
  };
  return MS_BUOY_G;
}
function MS_buoys(D, pts) {
  const G = MS_buoyGeo(),
    n = pts.length - 1;
  const marks = new THREE.InstancedMesh(G.mark, G.markMat, n);
  marks.frustumCulled = false; // spread over a square kilometre of sea: the shared geometry's sphere is one buoy
  const fin = new THREE.Mesh(G.fin, G.finMat);
  scene.add(marks, fin);
  D.buoys = { marks, fin, pts, knock: pts.map(() => ({ k: 0, dx: 0, dz: 0 })) };
  MS_buoyTick(D, 0);
}
const MS_bM = new THREE.Matrix4(),
  MS_bQ = new THREE.Quaternion(),
  MS_bE = new THREE.Euler(),
  MS_bP = new THREE.Vector3(),
  MS_bS = new THREE.Vector3(1, 1, 1);
function MS_buoyTick(D, dt) {
  const B = D.buoys;
  if (!B) return;
  const t = performance.now() / 1000,
    v = PL.veh;
  for (let i = 0; i < B.pts.length; i++) {
    const p = B.pts[i],
      K = B.knock[i];
    if (v && v.kind === 'boat' && K.k < 0.3) {
      const dx = p.x - v.pos.x,
        dz = p.z - v.pos.z,
        d = Math.hypot(dx, dz);
      if (d < (v.def.wid || 2) / 2 + 1.1 && v.speed > 3) {
        K.k = 1;
        K.dx = dx / (d || 1);
        K.dz = dz / (d || 1);
        emit('spray', p.x, WATER_Y + 0.4, p.z, K.dx * 3, 3, K.dz * 3, 10);
        sfx('splash');
      }
    }
    K.k = Math.max(0, K.k - dt * 1.4);
    const kk = K.k * K.k * (3 - 2 * K.k),
      lean = 0.07 + kk * 0.9;
    MS_bE.set(
      Math.sin(t * 1.1 + i * 1.3) * 0.07 + K.dz * kk * 0.9,
      i * 2.1,
      Math.cos(t * 0.9 + i * 2.0) * 0.07 - K.dx * kk * 0.9,
    );
    MS_bQ.setFromEuler(MS_bE);
    MS_bP.set(p.x, WATER_Y + Math.sin(t * 1.4 + i * 1.7) * 0.08 - kk * 0.9 * lean, p.z);
    if (i < B.pts.length - 1) {
      MS_bM.compose(MS_bP, MS_bQ, MS_bS);
      B.marks.setMatrixAt(i, MS_bM);
    } else {
      B.fin.position.copy(MS_bP);
      B.fin.quaternion.copy(MS_bQ);
    }
  }
  B.marks.instanceMatrix.needsUpdate = true;
}
function MS_buoysGone(D) {
  const B = D.buoys;
  if (!B) return;
  scene.remove(B.marks, B.fin);
  B.marks.dispose();
  D.buoys = null;
}
function raceStart(r) {
  // 14 m past the first corner, in the right-hand lane, facing along the first leg of the route
  const L = racePolyline(r);
  const a = L[0],
    b = L[1];
  const dx = Math.sign(b.x - a.x),
    dz = Math.sign(b.z - a.z);
  return { x: a.x + dx * 14 - dz * LANES[0], z: a.z + dz * 14 + dx * LANES[0], h: Math.atan2(dx, dz) };
}
// where you walk up to sign on: the pavement beside the start line
function MS_raceGiver(r) {
  const st = raceStart(r),
    dx = Math.sin(st.h),
    dz = Math.cos(st.h);
  return {
    x: st.x - dz * (HW + 2 - LANES[0]) + dx * 4,
    z: st.z + dx * (HW + 2 - LANES[0]) + dz * 4,
    h: st.h,
  };
}
const MS_lineCache = {};
function racePolyline(r) {
  if (MS_lineCache[r.id]) return MS_lineCache[r.id];
  const pts = [];
  for (let k = 0; k < r.nodes.length - 1; k++) {
    const a = nodeXZ(r.nodes[k][0], r.nodes[k][1]),
      b = nodeXZ(r.nodes[k + 1][0], r.nodes[k + 1][1]);
    const path = roadPath(a.x, a.z, b.x, b.z) || [a, b];
    for (const p of path)
      if (!pts.length || d2(pts[pts.length - 1].x, pts[pts.length - 1].z, p.x, p.z) > 1)
        pts.push({ x: p.x, z: p.z });
  }
  // distance along the route at each point, for race positions
  let s = 0;
  pts[0].s = 0;
  for (let k = 1; k < pts.length; k++) {
    s += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
    pts[k].s = s;
  }
  return (MS_lineCache[r.id] = pts);
}
function raceCPs(r) {
  return r.nodes.slice(1).map((n) => nodeXZ(n[0], n[1]));
}
// distance along the race line nearest to (x,z), searching near the segment index `hint`
function MS_lineProg(L, x, z, hint) {
  let best = 1e18,
    bs = 0,
    bi = hint;
  for (let i = Math.max(0, hint - 2); i < Math.min(L.length - 1, hint + 6); i++) {
    const a = L[i],
      b = L[i + 1],
      ex = b.x - a.x,
      ez = b.z - a.z,
      len2 = ex * ex + ez * ez || 1;
    const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / len2, 0, 1);
    const d = d2(x, z, a.x + ex * t, a.z + ez * t);
    if (d < best) {
      best = d;
      bi = i;
      bs = a.s + Math.sqrt(len2) * t;
    }
  }
  return { s: bs, i: bi };
}
function setupRacers(D, r, n, ids) {
  const st = raceStart(r),
    dx = Math.sin(st.h),
    dz = Math.cos(st.h);
  D.racers = [];
  D.line = racePolyline(r);
  D.pi = 0;
  D.place = 1;
  D.capTop = D.veh ? D.veh.def.top : 60;
  // a two-wide grid: you on the inside lane up front, the rivals beside and behind you
  const lane = LANES[1] - LANES[0];
  const grid = [
    [0, lane],
    [9, 0],
    [9, lane],
    [18, 0],
  ];
  for (let k = 0; k < n; k++) {
    const g = grid[k % grid.length];
    const v = spawnMissionVeh(D, 'r' + k, ids[k % ids.length], {
      x: st.x - dx * g[0] - dz * g[1],
      z: st.z - dz * g[0] + dx * g[1],
      h: st.h,
    });
    v.driver = 'ai';
    v.driverLook = randomLook();
    v.ai = { mode: 'race', li: 1, done: false, lap: 0, s: 0, lane: LANES[k % 2] };
    D.racers.push(v);
  }
}
function driveRacers(dt, D) {
  // racers follow the race line, slow for corners, and stay within reach of the player
  const L = D.line,
    q = me(),
    my = MS_lineProg(L, q.x, q.z, D.pi);
  D.pi = my.i;
  D.ps = my.s;
  for (const v of D.racers) {
    if (v.dead || !v.ai) continue;
    const ai = v.ai;
    while (ai.li < L.length - 1 && d2(v.pos.x, v.pos.z, L[ai.li].x, L[ai.li].z) < 14 * 14) ai.li++;
    ai.s = MS_lineProg(L, v.pos.x, v.pos.z, Math.max(0, ai.li - 1)).s;
    // aim at our own lane on the right of the line (like traffic), not at the road's centre line,
    // so rivals do not race head-on into oncoming cars
    const pv = L[Math.max(0, ai.li - 1)],
      c = L[ai.li];
    let sx = c.x - pv.x,
      sz = c.z - pv.z;
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl;
    sz /= sl;
    const lo = ai.li >= L.length - 1 ? 0 : ai.lane || 0;
    const tg = { x: c.x - sz * lo, z: c.z + sx * lo };
    const ang = wrapA(Math.atan2(tg.x - v.pos.x, tg.z - v.pos.z) - v.h);
    const nx = L[Math.min(L.length - 1, ai.li + 1)];
    const turn =
      nx === c
        ? 0
        : Math.abs(wrapA(Math.atan2(nx.x - tg.x, nx.z - tg.z) - Math.atan2(tg.x - v.pos.x, tg.z - v.pos.z)));
    const dist = Math.hypot(tg.x - v.pos.x, tg.z - v.pos.z);
    // never much faster than the car you are in, and brake in time for the corners
    let target = Math.min(v.def.top, D.capTop || 1e9) * (D.pace || 0.9);
    if (turn > 0.8) {
      const need = Math.max(0, (v.spd * v.spd - 196) / (2 * (v.def.brake || 16) * 0.7)) + 12;
      if (dist < need) target = 14;
    }
    // rivals are tough: a crash slows them down but does not blow them up
    if (v.health < 45 || v.burn > 0) {
      v.health = 45;
      v.burn = 0;
    }
    const gap = ai.s - D.ps;
    if (gap < -60) target *= 1.12;
    else if (gap > 140) target *= 0.88;
    // a car in our path (yours, another rival, traffic): ease off to its pace and go round it, as racers do.
    // Without this the two rivals gridded behind you drove straight through your car at the green light, and a
    // slow start got you rammed until your car blew up with you in it
    const B = MS_raceBlock(v);
    let steerAng = ang;
    if (B) {
      // never right down to a stop behind a stopped car: a car standing still cannot steer out, so creep and
      // pull out round it, as a driver would
      const crawl = B.along > 3 ? 4 : 1.5;
      target = Math.min(target, Math.max(crawl, B.vAlong + (B.along - 7) * 0.9));
      steerAng += B.pass * clamp(1 - Math.abs(B.side) / B.clear, 0, 1) * 0.7;
    }
    v.ctl.steer = clamp(steerAng * 2.4, -1, 1);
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
      D.winner = D.winner || v;
    }
  }
}
// the nearest car ahead of a rival and close enough to its line to hit: how far ahead, how far to the side (left
// positive), the clearance needed to pass it, its speed along our way, and the side to pass on
function MS_raceBlock(v) {
  const fx = Math.sin(v.h),
    fz = Math.cos(v.h),
    lx = fz,
    lz = -fx,
    look = 8 + v.spd * 1.1;
  let best = null;
  for (const o of VEHICLES) {
    if (o === v || o.kind === 'plane' || o.kind === 'heli' || o.kind === 'boat') continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    if (dx * dx + dz * dz > (look + 4) * (look + 4)) continue;
    const along = dx * fx + dz * fz;
    if (along < 0.5 || along > look || (best && along > best.along)) continue;
    const side = dx * lx + dz * lz,
      clear = ((v.def.wid || 2) + (o.def.wid || 2)) / 2 + 0.6;
    if (Math.abs(side) > clear) continue;
    best = { along, side, clear, vAlong: o.vel.x * fx + o.vel.z * fz, pass: side >= 0 ? -1 : 1 };
  }
  return best;
}
function MS_raceObjective(D) {
  let place = 1;
  for (const r of D.racers) if (!r.dead && (r.ai.done || (r.ai.s || 0) > (D.ps || 0) + 2)) place++;
  D.place = place;
  const suf = ['st', 'nd', 'rd', 'th'][Math.min(3, place - 1)];
  MS_obj(`Race · ${place}${suf} of ${D.racers.length + 1} · checkpoint ${D.ci + 1}/${D.cps.length}`);
}
// race steps shared by the story race and the street races
function MS_raceSteps(r) {
  return [
    MS_countdown('veh'),
    checkpoints('Win the race', () => raceCPs(r), { veh: 'veh', r: 10, race: true }),
  ];
}
function MS_raceCheck(D) {
  if (D.winner && MS.cur.steps[MS.i] && MS.cur.steps[MS.i].race)
    return `A ${D.winner.def.name} crossed the line first`;
  return null;
}

/* ---------------- the story ---------------- */
const MS_BANK_STOP = () => ({ x: PLACE.bank.door.x, z: RZ[PLACE.bank.j] + 5 });
const MS_MARINA = () => ({ x: LAND.x1 - 6, z: PLACE.boats.dock[0].z - 3 });
const MISSIONS = [
  {
    id: 'm1',
    order: 0,
    name: 'Welcome to Palmora',
    giver: 'rico',
    at: () => PLACE.diner.door,
    spot: () => MS_beside(PLACE.diner),
    reward: 1000,
    steps: [
      talk([
        ['Rico', 'Cousin! You made it! Welcome to Palmora, sunniest city on the whole coast.'],
        [
          'Rico',
          'No offense, but you look like twelve hours on a bus. Because it was twelve hours on a bus.',
        ],
        ['Rico', 'Here, a little cash. Go to Fresh Threads and get something that says "I live here now".'],
      ]),
      {
        text: 'Buy some new clothes at Fresh Threads',
        start(D) {
          earn(300, 'Rico');
          markAt(PLACE.cloth2.door, 0xffd23f, 1.6);
        },
        update() {
          if (MS.events.includes('clothes')) {
            clearMarks();
            return true;
          }
          return false;
        },
      },
      { text: 'Leave the shop', start() {}, update: () => !PL.indoor },
      goTo('Meet Rico at his garage', () => PLACE.garage.door, 3.5, {
        onStart: () => MS_put('rico', MS_beside(PLACE.garage)),
      }),
      talk([
        ['Rico', 'Now THAT is a Palmora look. Somebody call a photographer.'],
        ['Rico', 'This is my garage. I fix cars, I find cars, and sometimes cars... find me.'],
        ['Rico', 'Rest up. When you are ready to work, I will be right here.'],
      ]),
    ],
  },
  {
    id: 'm2',
    order: 1,
    name: 'Wheels',
    giver: 'rico',
    at: () => PLACE.garage.door,
    spot: () => MS_beside(PLACE.garage),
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
      v.health = 34;
    },
    fail: (D) => MS_lost(D.veh, 'The Breeze'),
    steps: [
      talk([
        ['Rico', 'Every Palmoran needs wheels. So I saved you this beauty. Well... "beauty".'],
        [
          'Rico',
          'She smokes a little. And rattles. And the radio only plays polka. Fresh Coat will sort her out.',
        ],
        ['Rico', 'Tell them Rico sent you. They owe me a favor. Several, actually.'],
      ]),
      getIn('Get in the Breeze'),
      goTo('Drive into Fresh Coat Garage', () => PLACE.spray2.door, 7, { veh: 'veh' }),
      {
        text: 'Hold still while they work their magic',
        busy: true,
        start(D) {
          D.w = 0;
          D.left = false;
          D.at = PLACE.spray2.door;
        },
        update(dt, D) {
          const v = D.veh;
          if (d2(v.pos.x, v.pos.z, D.at.x, D.at.z) > 9 * 9 || PL.veh !== v) {
            // drove off half done: the marker sends you back to the shop
            if (!D.left) {
              D.left = true;
              markAt(D.at, 0xffd23f, 4);
              MS_obj('Drive back into Fresh Coat Garage');
            }
            return false;
          }
          if (D.left) {
            D.left = false;
            clearMarks();
          }
          if (v.speed > 1.5) {
            MS_obj('Stop the car so they can work');
            return false;
          }
          MS_obj(this.text);
          D.w += dt;
          if (Math.random() < 0.5)
            emit(
              'spray',
              v.pos.x + rand(-1.5, 1.5),
              v.pos.y + rand(0.5, 1.6),
              v.pos.z + rand(-1.5, 1.5),
              0,
              1,
              0,
              1,
            );
          if (D.w > 1.5 && !D.painted) {
            D.painted = true;
            v.health = 100;
            VH_fixTyres(v);
            v.paint.color.setHex(0x22a6b3);
            v.color = 0x22a6b3;
            sfx('click');
          }
          if (D.w > 3) {
            sfx('cash');
            toast('Fixed, tuned and painted. On the house, for Rico.');
            return true;
          }
          return false;
        },
      },
      goTo('Show Rico the new paint job', () => PLACE.garage.road, 8, { veh: 'veh', stop: true }),
      talk([
        ['Rico', 'Look at that shine! I can see my own handsome face in it.'],
        ['Rico', 'She is all yours. Lose her? Call her up from your phone, any time.'],
      ]),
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
    giver: 'tony',
    at: () => PLACE.pizza.door,
    spot: () => MS_beside(PLACE.pizza),
    reward: 2000,
    setup(D) {
      const r = PLACE.pizza.road;
      spawnMissionVeh(
        D,
        'veh',
        'zipper',
        { x: r.x + 6, z: r.z, h: Math.PI / 2 },
        { color: 0xc92a2a, pizza: true },
      );
    },
    fail: (D) => MS_lost(D.veh, 'The scooter'),
    steps: [
      talk([
        ['Tony', 'You are Rico’s cousin? Good. My driver quit to become a DJ. A DJ!'],
        ['Tony', 'Four pizzas, four addresses, all hot. Take the scooter. Cold pizza, no pay. Go!'],
      ]),
      getIn('Hop on the scooter'),
      checkpoints('Deliver the pizzas', MS_deliveries(4), {
        time: 240,
        veh: 'veh',
        r: 7,
        npc: true,
        hand: true,
        count: true,
        onCP: MS_delivered,
      }),
      goTo('Bring the scooter back to Tony', () => PLACE.pizza.road, 7, { veh: 'veh', stop: true }),
      talk([
        ['Tony', 'All four, still hot? Kid, you are a natural.'],
        ['Tony', 'Come back any time. Somebody in Palmora is always hungry.'],
      ]),
    ],
  },
  {
    id: 'm4',
    order: 3,
    name: 'Borrowed Horsepower',
    giver: 'rico',
    at: () => PLACE.garage.door,
    spot: () => MS_beside(PLACE.garage),
    reward: 5000,
    setup(D) {
      // on the sand beside the boardwalk, 'right by the sand' (it stood alone 12 m out on the beach)
      spawnMissionVeh(D, 'veh', 'stallion', { x: CITY.x1 + 9.5, z: 80, h: 0 }, { color: 0xd62f3f });
    },
    fail: (D) => MS_lost(D.veh, 'The Stallion'),
    steps: [
      talk([
        [
          'Rico',
          'A client wants a red Stallion GT. There is one parked on the beachfront, right by the sand.',
        ],
        ['Rico', 'The owner owes my client a lot of money. Think of this as a very loud reminder.'],
        ['Rico', 'The cops will notice. Shake them off before you come back. No heat on my garage!'],
      ]),
      goTo('Find the red Stallion GT on the beachfront', (D) => D.veh.pos, 14, { mr: 2.5 }),
      getIn('Take the Stallion'),
      {
        text: 'Lose the cops',
        start() {
          setWanted(2);
          say('Rico', 'Ha! Hear those sirens? Lose them, cousin.', 3);
        },
        update: () => WANTED.level === 0,
      },
      goTo('Bring the Stallion to Rico’s garage', () => PLACE.garage.road, 8, {
        veh: 'veh',
        stop: true,
        noCops: true,
      }),
      waitFor('Get out and leave the keys in it', () => !PL.veh),
      talk([
        ['Rico', 'Not a scratch! Well... a few scratches. We will call it character.'],
        ['Rico', 'My client will be thrilled. Here is your cut.'],
      ]),
    ],
    pass(D) {
      // the car stays here for Rico's client
      const v = D.veh;
      if (v && PL.veh !== v && !v.dead) {
        MS.ents = MS.ents.filter((e) => e !== v);
        v.mission = false;
        v.parked = true;
        // the client collects it once you have walked away, so it is not a free car to take back
        MS_collect.push(v);
      }
    },
  },
  {
    id: 'm5',
    order: 4,
    name: 'Street Kings',
    giver: 'rico',
    at: () => MS_raceGiver(RACES[0]),
    spot: () => {
      const g = MS_raceGiver(RACES[0]);
      return { x: g.x + Math.sin(g.h) * 2, z: g.z + Math.cos(g.h) * 2, h: g.h + Math.PI / 2 };
    },
    reward: 8000,
    setup(D) {
      const st = raceStart(RACES[0]);
      spawnMissionVeh(D, 'veh', 'stallion', st, { color: 0x1d1f22 });
      setupRacers(D, RACES[0], 3, ['vortex', 'stallion', 'coaster']);
      D.racers[0].def = Object.assign({}, D.racers[0].def, { top: 62, accel: 12.5 });
      D.pace = 0.85;
    },
    fail: (D) => MS_lost(D.veh, 'Rico’s Stallion'),
    steps: [
      talk([
        ['Rico', 'The Street Kings think they own these streets. Time to take them back.'],
        ['Rico', 'Race them through downtown in my Stallion. Scratch the paint and you walk home.'],
        ['Rico', 'First across the line wins. Second place is just the first one to lose.'],
      ]),
      getIn('Get in Rico’s Stallion'),
      ...MS_raceSteps(RACES[0]),
    ],
    during(dt, D) {
      if (MS.cur.steps[MS.i].race) driveRacers(dt, D);
    },
    check: MS_raceCheck,
    outro: ['Rico', 'Ha! The Street Kings are crying into their hair gel. Respect, cousin.'],
  },
  {
    id: 'm6',
    order: 5,
    name: 'Flight School',
    giver: 'lou',
    at: () => PLACE.planes.door,
    spot: () => MS_beside(PLACE.planes),
    reward: 10000,
    noCops: true,
    setup(D) {
      spawnMissionVeh(D, 'veh', 'skylark', PLACE.planes.runway, { color: 0x0a6fb8 });
    },
    fail: (D) => MS_lost(D.veh, 'The Skylark'),
    steps: [
      talk([
        [
          'Captain Lou',
          'So you want to fly? Forty years I have been teaching. Lost only two students. Kidding!',
        ],
        [
          'Captain Lou',
          'The Skylark is on the runway. Throttle up, keep her straight, and pull back gently once she is fast.',
        ],
        ['Captain Lou', 'Fly through every ring, then bring her home on the runway. Gently!'],
      ]),
      getIn('Get in the Skylark on the runway'),
      checkpoints('Fly through the rings', () => FLIGHT_RINGS, { veh: 'veh', ring: 16, count: true }),
      {
        text: 'Land on the runway and stop',
        start(D) {
          const r = AIRPORT.rwy;
          D.away = false;
          D.showAgain = () => markAt({ x: (r.x0 + r.x1) / 2, z: r.z }, 0xffd23f, 18, 4);
          D.showAgain();
          say(
            'Captain Lou',
            'Nice flying! Now line up with the runway. The four lights beside it show two white and two red when you are on the glide path: more red, you are low. Throttle back and ease her down.',
            9,
          );
        },
        update(dt, D) {
          if (!MS_guard(D, 'veh', this.text)) return false;
          const r = AIRPORT.rwy,
            v = D.veh;
          if (
            v.ground &&
            v.spd < 3 &&
            v.pos.x > r.x0 &&
            v.pos.x < r.x1 &&
            Math.abs(v.pos.z - r.z) < r.w / 2 + 4
          ) {
            clearMarks();
            return true;
          }
          return false;
        },
      },
      talk([
        ['Captain Lou', 'Greased it! I have seen worse landings from airline pilots.'],
        ['Captain Lou', 'The Skylark is yours, kid. Keep the shiny side up.'],
      ]),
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
    giver: 'rico',
    at: () => PLACE.garage.door,
    spot: () => MS_beside(PLACE.garage),
    reward: 50000,
    setup(D) {
      const r = PLACE.garage.road;
      spawnMissionVeh(D, 'veh', 'venturo', { x: r.x - 12, z: r.z, h: Math.PI / 2 }, { color: 0x1d1f22 });
      const dk = PLACE.boats.dock[0];
      spawnMissionVeh(D, 'boat', 'speedboat', dk, { color: 0xffd23f });
      const s = MS_beside(PLACE.garage, -1.6);
      MS_put('dee', s, PLACE.garage.door.x, PLACE.garage.door.z + 6);
    },
    fail: (D) => (!D.inBoat && MS_lost(D.veh, 'The getaway car')) || MS_lost(D.boat, 'The speedboat'),
    // the crew have something to say when the marine unit turns up, and when you shake it off
    during(dt, D) {
      if (!D.inBoat) return;
      const chased = WANTED.boats.some((b) => b.ai.chase);
      // while the marine unit is on you, that is the job: lead it to the island and it arrests you at the dock
      const st = MS.cur.steps[MS.i];
      if (st && st.text) MS_obj(chased && PL.veh === D.boat ? 'Lose the police boat!' : st.text);
      if (chased && !D.boatSeen) {
        D.boatSeen = true;
        say('Dee', 'Police boat! So they DO float. Lose them before we reach the island.', 4);
      } else if (D.boatSeen && !chased && !D.boatLost && WANTED.level < 2) {
        D.boatLost = true;
        say('Rico', 'Ha! Lost them. Told you, cops and water do not mix.', 3.5);
      }
    },
    steps: [
      talk([
        ['Rico', 'This is it, cousin. The big one. Palmora Savings is moving a vault full of gold tonight.'],
        ['Dee', 'I open the safe, Rico carries the bags, you drive. Nice to meet you. Do not stall.'],
        ['Rico', 'Then we leave by sea. Police cars float about as well as I sing.'],
      ]),
      {
        text: 'Get in the getaway car',
        start(D) {
          MS_markVeh(D.veh);
          const v = D.veh;
          for (const k of ['rico', 'dee'])
            MS_walk(k, v.pos.x - Math.cos(v.h) * 2, v.pos.z + Math.sin(v.h) * 2, false, () => MS_hide(k));
        },
        update(dt, D) {
          if (PL.veh !== D.veh) return false;
          MS_hide('rico');
          MS_hide('dee');
          clearMarks();
          return true;
        },
      },
      goTo('Drive the crew to Palmora Savings Bank', MS_BANK_STOP, 8, { veh: 'veh', stop: true }),
      {
        text: 'Keep the engine running…',
        start(D) {
          D.ht = 0;
          D.crewIn = 0;
          D.stop = MS_BANK_STOP();
          const v = D.veh,
            door = PLACE.bank.door;
          // the crew hop out and stroll in like customers
          ['rico', 'dee'].forEach((k, n) => {
            MS_put(k, { x: v.pos.x + (n ? 1.5 : -1.5), z: v.pos.z + 2.6 });
            MS_walk(k, door.x + (n ? 0.8 : -0.8), door.z, false, () => MS_hide(k));
          });
          say('Rico', 'Two minutes. Maybe three. Do not go anywhere.', 4);
        },
        update(dt, D) {
          D.ht += dt;
          const v = D.veh;
          if (d2(v.pos.x, v.pos.z, D.stop.x, D.stop.z) > 30 * 30)
            return failMission('You left the crew behind');
          if (D.ht > 9 && !D.alarm) {
            D.alarm = true;
            say('Rico', 'Alarm! ALARM! Go, go, go!', 3);
            setWanted(3);
            const door = PLACE.bank.door;
            ['rico', 'dee'].forEach((k, n) => {
              MS_put(k, { x: door.x + (n ? 0.8 : -0.8), z: door.z - 1 });
              MS_walk(k, v.pos.x + (n ? 1.6 : -1.6), v.pos.z, true, () => {
                MS_hide(k);
                D.crewIn++;
              });
            });
            MS_obj('Wait for the crew!');
          }
          // the crew run to wherever the car is now
          if (D.alarm)
            for (const k of ['rico', 'dee']) {
              const a = MS_ACT[k];
              if (a.go) ((a.go.x = v.pos.x + (k === 'dee' ? 1.6 : -1.6)), (a.go.z = v.pos.z));
            }
          if (D.crewIn >= 2) {
            say('Dee', 'Drive! To the marina, now!', 3);
            return true;
          }
          return false;
        },
      },
      goTo('Race to the marina', MS_MARINA, 9, {}),
      {
        text: 'Get on the speedboat',
        start(D) {
          MS_markVeh(D.boat);
        },
        update(dt, D) {
          if (PL.veh !== D.boat) return false;
          D.inBoat = true;
          clearMarks();
          say('Rico', 'Out to sea! Head for the island.', 3);
          return true;
        },
      },
      goTo('Escape to the island', () => PLACE.villa.dock[0], 16, { veh: 'boat' }),
      {
        // ashore the boats give up (they cannot follow you inland) and the stars fade out of sight of the coast
        text: 'Lie low on the island until the heat is gone',
        start(D) {
          const sx = ISLAND.x - ISLAND.r + 5;
          MS_put('rico', { x: sx, z: ISLAND.z - 1.5 }, sx - 10, ISLAND.z);
          MS_put('dee', { x: sx, z: ISLAND.z + 1.5 }, sx - 10, ISLAND.z);
          MS_ACT.rico.cheer = MS_ACT.dee.cheer = 3;
        },
        update: () => WANTED.level === 0,
      },
      talk([
        ['Rico', 'We did it! Gold, sun and sea!'],
        ['Dee', 'And you did not stall once. I am impressed.'],
        [
          'Rico',
          'This villa belonged to the bank manager. Turns out he owed my client money too. It is yours now.',
        ],
        ['Rico', 'Welcome to the good life, cousin. Palmora is ours.'],
      ]),
    ],
    pass() {
      if (!S.homes.includes('villa')) S.homes.push('villa');
      S.home = 'villa';
    },
  },
];
// a chain of delivery addresses starting at the pizzeria
function MS_deliveries(n) {
  return () => {
    const out = [];
    let p = PLACE.pizza.door;
    for (let k = 0; k < n; k++) out.push((p = sidewalkSpot(p.x, p.z, 140, 380)));
    return out;
  };
}
function MS_delivered(D) {
  const a = MS_ACT[(D.ci - 1) % 2 ? 'custB' : 'custA'];
  if (a) a.cheer = 2.5;
  const left = D.cps.length - D.ci;
  toast(left ? `Delivered! ${left} to go.` : 'Last pizza delivered!', 1800);
}

/* ---------------- side activities ---------------- */
const SIDE = [
  ...RACES.map((r, k) => ({
    id: r.id,
    kind: 'race',
    name: 'Street race: ' + r.name,
    at: () => MS_raceGiver(r),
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
        const mine = PL.veh && (PL.veh.kind === 'car' || PL.veh.kind === 'bike') && !PL.veh.dead;
        if (mine) {
          // race in your own ride: it rolls up to the line
          D.veh = PL.veh;
          MS_moveVeh(D.veh, st.x, st.z, st.h);
        } else spawnMissionVeh(D, 'veh', 'stallion', st, { color: 0x2d6cdf });
        setupRacers(D, r, 3, ['stallion', 'vortex', 'coaster', 'razor']);
      },
      fail: (D) => MS_lost(D.veh, 'Your ride'),
      steps: [getIn('Get in your car'), ...MS_raceSteps(r)],
      during(dt, D) {
        if (MS.cur.steps[MS.i].race) driveRacers(dt, D);
      },
      check: MS_raceCheck,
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
      fail: (D) => MS_lost(D.veh, 'The plane'),
      steps: [
        getIn('Get in the Skylark on the runway'),
        checkpoints('Fly through the rings', () => FLIGHT_RINGS, {
          veh: 'veh',
          ring: 16,
          time: 240,
          count: true,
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
        MS_buoys(D, BOAT_PTS);
      },
      during: (dt, D) => MS_buoyTick(D, dt),
      fail: (D) => MS_lost(D.veh, 'Your boat'),
      steps: [
        getIn('Get on the speedboat'),
        MS_countdown('veh'),
        checkpoints('Pass every buoy', () => BOAT_PTS, { veh: 'veh', r: 12, mr: 3, time: 140, count: true }),
      ],
    };
  return {
    id: a.id,
    name: a.name,
    side: true,
    reward: 0,
    setup(D) {
      const r = PLACE.pizza.road;
      spawnMissionVeh(
        D,
        'veh',
        'zipper',
        { x: r.x + 6, z: r.z, h: Math.PI / 2 },
        { color: 0xc92a2a, pizza: true },
      );
    },
    fail: (D) => MS_lost(D.veh, 'The scooter'),
    steps: [
      getIn('Hop on the scooter'),
      checkpoints('Deliver the pizzas', MS_deliveries(5), {
        time: 270,
        veh: 'veh',
        r: 7,
        npc: true,
        hand: true,
        count: true,
        onCP: (D) => {
          MS_delivered(D);
          earn(60, 'Delivery');
          D.earned = (D.earned || 0) + 60;
        },
      }),
    ],
    pass(D) {
      earn(200, 'Tips');
      D.earned = (D.earned || 0) + 200;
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
  // a mission takes over: any job in progress ends first (they share the objective line, the timer and the GPS)
  if (TAXI.on) stopTaxi();
  if (PARA.on) stopPara();
  if (FDJ.on) stopFDJ();
  if (VIG.on) stopVIG();
  if (BUSJ.on) BUSJ_stop();
  MS.cur = m;
  MS.i = -1;
  MS.D = {};
  MS.events = [];
  MS.t = 0;
  clearMarks();
  if (m.setup) m.setup(MS.D);
  refreshGivers();
  bigMessage(m.name.toUpperCase(), m.side ? '' : 'Story mission', 2200);
  nextStep();
}
function nextStep() {
  MS.i++;
  const m = MS.cur;
  if (MS.i >= m.steps.length) return passMission();
  const st = m.steps[MS.i];
  MS.t = 0;
  MS.D.tleft = undefined;
  MS_obj(st.text);
  st.start(MS.D);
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
  const place = D.racers ? '1st place · ' : '';
  // a job that pays as you go (the pizza round) shows what it all came to, not a bare COMPLETE
  const got = (m.reward || 0) + (D.earned || 0);
  bigMessage(m.side ? 'COMPLETE' : 'MISSION PASSED', place + (got ? '+' + money(got) : ''), 3500);
  // everyone nearby celebrates
  const q = me();
  for (const k in MS_ACT) {
    const a = MS_ACT[k];
    if (a.on && d2(q.x, q.z, a.P.root.position.x, a.P.root.position.z) < 40 * 40) a.cheer = 2.5;
  }
  endMission();
  writeSave();
  if (m.outro) setTimeout(() => say(m.outro[0], m.outro[1], 5), 1200);
  if (!m.side) {
    const nx = storyMission();
    setTimeout(
      () =>
        toast(
          nx
            ? `New mission: ${nx.name}. Look for the ★ on your map.`
            : 'You finished the story! Palmora is yours to explore.',
          5000,
        ),
      3600,
    );
  }
}
function failMission(reason) {
  if (!MS.cur) return false;
  const m = MS.cur;
  sfx('fail');
  bigMessage('MISSION FAILED', reason || '', 3500);
  endMission();
  if (reason !== 'You quit')
    setTimeout(
      () =>
        toast(m.side ? 'Try again at the blue marker.' : 'Try again any time at the ★ on your map.', 3500),
      3600,
    );
  return false;
}
function endMission() {
  const D = MS.D;
  clearMarks();
  MS_buoysGone(D);
  MS_obj('');
  MS_timer(null);
  say('', '', 0);
  for (const e of MS.ents) if (e && VEHICLES.includes(e) && e !== PL.veh) e.remove();
  if (D.racers) for (const r of D.racers) if (VEHICLES.includes(r) && r !== PL.veh) r.remove();
  if (D.veh && PL.veh === D.veh && !D.veh.owned) {
    D.veh.mission = false;
    D.veh.parked = false;
  }
  if (D.boat && PL.veh === D.boat) D.boat.mission = false;
  for (const k in MS_ACT) MS_ACT[k].go = null;
  MS.ents = [];
  MS.cur = null;
  refreshGivers();
}
// cars someone comes for once you are out of sight (Rico's client's Stallion); checked in the game loop, where
// a timer of its own ran before
const MS_collect = [];
function MS_collectTick() {
  if (!MS_collect.length) return;
  const q = me();
  for (let i = MS_collect.length - 1; i >= 0; i--) {
    const v = MS_collect[i];
    if (!VEHICLES.includes(v)) MS_collect.splice(i, 1);
    else if (PL.veh !== v && d2(q.x, q.z, v.pos.x, v.pos.z) > 70 * 70) {
      MS_collect.splice(i, 1);
      v.remove();
    }
  }
}
function updateMission(dt, t) {
  MS_collectTick();
  for (const m of MS.markers) {
    animMarker(m, t);
    if (m.userData.follow) m.position.copy(m.userData.follow.pos);
    if (m.geometry && m.geometry.type === 'TorusGeometry') m.material.opacity = 0.6 + Math.sin(t * 4) * 0.2;
  }
  MS_updateActors(dt);
  if (!MS.cur) {
    if (!TAXI.on && !BUSJ.on) MS_timer(null);
    return;
  }
  const m = MS.cur,
    st = m.steps[MS.i];
  MS.t += dt;
  if (m.during) m.during(dt, MS.D);
  const reason = (m.fail && m.fail(MS.D)) || (m.check && m.check(MS.D));
  if (reason) return failMission(reason);
  if (st.update(dt, MS.D)) {
    if (MS.cur === m) nextStep();
  }
  if (!MS.cur) return;
  const cs = MS.cur.steps[MS.i];
  MS_timer(cs && cs.timer && MS.D.tleft !== undefined ? MS.D.tleft : null);
  if (cs && cs.race && MS.D.racers && !MS.D.away && (MS.D.objT = (MS.D.objT || 0) - dt) <= 0) {
    MS.D.objT = 0.25;
    MS_raceObjective(MS.D);
  }
  MS.events = [];
}
function onBought(type) {
  MS.events.push(type);
}

/* ---------------- what can be started here ---------------- */
let giverMarks = [];
function refreshGivers() {
  for (const g of giverMarks) MS_dispose(g.m);
  giverMarks = [];
  if (!MS.cur) for (const k in MS_ACT) MS_ACT[k].home = null;
  if (MS.cur) return;
  const sm = storyMission();
  if (sm) {
    const p = sm.at();
    const m = makeMarker(0xffd23f, 1.4, 2.2);
    m.position.set(p.x, groundAt(p.x, p.z), p.z);
    giverMarks.push({ m, mission: sm, p, story: true });
    // whoever gives the mission waits beside the marker
    if (sm.giver) MS_actor(sm.giver).home = sm.spot ? sm.spot() : { x: p.x + 1.6, z: p.z };
  }
  for (const a of SIDE) {
    if (S.story < a.needStory) continue;
    const p = a.at();
    const m = makeMarker(0x37b6ff, 1.4, 2.2);
    m.position.set(p.x, groundAt(p.x, p.z), p.z);
    giverMarks.push({ m, side: a, p });
  }
}
function missionActions(list, dt, t) {
  for (const g of giverMarks) {
    g.m.visible = !MS.cur;
    animMarker(g.m, t);
  }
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
  const q = me(),
    reach = PL.veh ? 7 : 3.2;
  for (const g of giverMarks) {
    if (d2(q.x, q.z, g.p.x, g.p.z) > reach * reach) continue;
    if (g.story)
      list.push({ label: 'Start mission: ' + g.mission.name, run: () => startMission(g.mission), pri: 5 });
    else {
      const a = g.side;
      list.push({
        label: `${a.name}${a.fee ? ' · entry ' + money(a.fee) : ''}${a.prize ? ' · prize ' + money(a.prize) : ''}`,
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
  // paramedic job
  if (PL.veh && PL.veh.def.medic && !PL.veh.dead)
    list.push({ label: PARA.on ? 'Stop paramedic job' : 'Start paramedic job', run: togglePara, pri: 4 });
  // firefighter job
  if (PL.veh && PL.veh.def.fireTruck && !PL.veh.dead)
    list.push({ label: FDJ.on ? 'Stop firefighter job' : 'Start firefighter job', run: toggleFDJ, pri: 4 });
  // police patrol job
  if ((PL.veh && PL.veh.def.police && PL.veh.kind === 'car' && !PL.veh.dead) || (VIG.on && !PL.veh))
    list.push({ label: VIG.on ? 'Stop patrol job' : 'Start patrol job', run: toggleVIG, pri: 4 });
  // a cab to your waypoint, waved down from the kerb; the Skyline from the foot of a station's stair
  CAB_actions(list);
  MET_actions(list);
  CW_actions(list);
  DOG_actions(list);
  STRAY_actions(list);
  BUSJ_actions(list);
  VEND_actions(list);
}

/* ---------------- taxi job ---------------- */
const TAXI = { on: false, stage: '', fare: null, ped: null, dest: null, tl: 0, mark: null, out: null };
function toggleTaxi() {
  if (TAXI.on) return stopTaxi('Taxi job ended.');
  TAXI.on = true;
  TAXI.count = 0;
  newFare();
  toast('Taxi job started. Pick up the passenger.');
}
function stopTaxi(msg) {
  TAXI.on = false;
  if (TAXI.mark) MS_dispose(TAXI.mark);
  // a passenger on board gets out (you left the cab, or ended the job mid-ride); one still waiting goes
  if (TAXI.ped && TAXI.car && TAXI.ped.root.parent === TAXI.car.vis) MS_taxiAlight(TAXI.car, null);
  else if (TAXI.ped)
    (TAXI.ped.root.parent && TAXI.ped.root.parent.remove(TAXI.ped.root), disposePerson(TAXI.ped));
  TAXI.ped = TAXI.mark = null;
  if (!MS.cur) {
    WAYPOINT = null;
    MS_obj('');
  }
  MS_timer(null);
  if (msg) toast(msg);
}
function newFare() {
  const v = PL.veh;
  const p = sidewalkSpot(v.pos.x, v.pos.z, 90, 320);
  TAXI.stage = 'pickup';
  TAXI.at = p;
  if (TAXI.mark) MS_dispose(TAXI.mark);
  TAXI.mark = makeMarker(0x37b6ff, 2.5, 2);
  TAXI.mark.position.set(p.x, CURB, p.z);
  TAXI.ped = makePerson(randomLook());
  TAXI.ped.root.position.set(p.x, CURB, p.z);
  PED_GROUP.add(TAXI.ped.root);
  WAYPOINT = { x: p.x, z: p.z };
  MS_obj('Taxi: pick up the passenger');
}
// the passenger gets out of the back on the side nearest where they are going (the kerb), and walks off there
const MS_taxiBox = new THREE.Box3();
function MS_taxiAlight(v, to) {
  const P = TAXI.ped;
  TAXI.ped = null;
  if (!P) return;
  if (P.root.parent) P.root.parent.remove(P.root);
  if (P.hid) for (const o of P.hid) o.visible = true;
  P.hid = null;
  const lx = Math.cos(v.h),
    lz = -Math.sin(v.h),
    side = to && (to.x - v.pos.x) * lx + (to.z - v.pos.z) * lz > 0 ? 1 : -1;
  const x = v.pos.x + lx * side * 1.6 - Math.sin(v.h) * 0.9,
    z = v.pos.z + lz * side * 1.6 - Math.cos(v.h) * 0.9;
  P.root.scale.setScalar(1);
  P.root.position.set(x, groundAt(x, z, v.pos.y + 1), z);
  PED_GROUP.add(P.root);
  if (TAXI.out) (PED_GROUP.remove(TAXI.out.P.root), disposePerson(TAXI.out.P));
  const away = to || { x: x + lx * side * 6, z: z + lz * side * 6 };
  TAXI.out = { P, t: 0, x: away.x + rand(-3, 3), z: away.z + rand(-3, 3) };
}
// the last passenger walks off down the pavement, then goes home
function MS_taxiOut(dt) {
  const o = TAXI.out;
  if (!o) return;
  o.t += dt;
  const r = o.P.root,
    dx = o.x - r.position.x,
    dz = o.z - r.position.z,
    d = Math.hypot(dx, dz);
  if (d > 0.3) {
    const s = Math.min(d, 1.5 * dt);
    r.position.x += (dx / d) * s;
    r.position.z += (dz / d) * s;
    r.rotation.y = Math.atan2(dx, dz);
    animPerson(o.P, dt, 'walk', 1.5);
  } else animPerson(o.P, dt, 'idle', 0);
  if (o.t > 7) {
    PED_GROUP.remove(o.P.root);
    disposePerson(o.P);
    TAXI.out = null;
  }
}
function updateTaxi(dt, t) {
  MS_taxiOut(dt);
  if (!TAXI.on) return;
  const v = PL.veh;
  if (!v || !v.def.taxi) return stopTaxi('Taxi job ended.');
  if (TAXI.mark) animMarker(TAXI.mark, t);
  if (TAXI.ped && TAXI.stage === 'pickup') {
    TAXI.ped.root.lookAt(v.pos.x, TAXI.ped.root.position.y, v.pos.z);
    animPerson(TAXI.ped, dt, Math.sin(t * 2) > 0.6 ? 'cheer' : 'idle', 0);
  }
  if (TAXI.stage === 'pickup') {
    if (d2(v.pos.x, v.pos.z, TAXI.at.x, TAXI.at.z) < 10 * 10 && v.speed < 2.5) {
      TAXI.stage = 'board';
      TAXI.bt = 0;
      MS_obj('Taxi: wait while the passenger gets in');
    }
  } else if (TAXI.stage === 'board') {
    // the passenger walks to the car door
    TAXI.bt += dt;
    const r = TAXI.ped.root,
      sx = v.pos.x + Math.cos(v.h) * 1.6,
      sz = v.pos.z - Math.sin(v.h) * 1.6;
    const dx = sx - r.position.x,
      dz = sz - r.position.z,
      d = Math.hypot(dx, dz);
    if (v.speed > 3 || d > 14) {
      TAXI.stage = 'pickup';
      MS_obj('Taxi: pick up the passenger');
      r.position.set(TAXI.at.x, CURB, TAXI.at.z);
      return;
    }
    if (d > 0.5) {
      const s = Math.min(d, 2.6 * dt);
      r.position.x += (dx / d) * s;
      r.position.z += (dz / d) * s;
      r.position.y = groundAt(r.position.x, r.position.z);
      r.rotation.y = Math.atan2(dx, dz);
      animPerson(TAXI.ped, dt, 'walk', 2.6);
    }
    if (d <= 0.5 || TAXI.bt > 5) {
      // into the back seat on the kerb side for the ride (they used to vanish at the door, and a stranger got
      // out at the other end). Ahead of where the roof falls away to the rear window, or the head shows through
      PED_GROUP.remove(r);
      r.position.set(-v.seat.x, v.seat.y, v.seat.z - 0.68);
      r.rotation.set(0, 0, 0);
      r.scale.setScalar(0.93);
      for (let k = 0; k < 4; k++) animPerson(TAXI.ped, 0.5, 'sit', 0);
      // below the window line the doors hide them anyway: legs, hips and the hands in their lap stay out of the
      // draw while they ride (a person is 24 parts; 10 are left)
      r.updateMatrixWorld(true);
      TAXI.ped.hid = [];
      r.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        MS_taxiBox.setFromObject(o);
        if ((MS_taxiBox.max.y - r.position.y) / 0.93 < 0.75) {
          o.visible = false;
          TAXI.ped.hid.push(o);
        }
      });
      v.vis.add(r);
      TAXI.car = v;
      sfx('door');
      const dd = sidewalkSpot(v.pos.x, v.pos.z, 300, 900);
      const dist = Math.hypot(dd.x - v.pos.x, dd.z - v.pos.z);
      TAXI.dest = dd;
      TAXI.tl = dist / 9 + 25;
      TAXI.fare = Math.round(15 + dist * 0.07);
      TAXI.stage = 'drive';
      TAXI.mark.position.set(dd.x, CURB, dd.z);
      WAYPOINT = { x: dd.x, z: dd.z };
      MS_obj(`Taxi: drive the passenger to the marker · fare ${money(TAXI.fare)}`);
      say(
        'Passenger',
        pick([
          'Downtown, and step on it!',
          'Take me to my friend’s place, please.',
          'I am so late. Hurry!',
          'Nice ride. Let’s go.',
          'Follow that... no, never mind. Just drive.',
          'Can we take the scenic route? Kidding. Fast, please.',
        ]),
        3,
      );
    }
  } else if (TAXI.stage === 'drive') {
    TAXI.tl -= dt;
    MS_timer(Math.max(0, TAXI.tl));
    if (d2(v.pos.x, v.pos.z, TAXI.dest.x, TAXI.dest.z) < 10 * 10 && v.speed < 3) {
      const tip = TAXI.tl > 0 ? Math.round(TAXI.fare * 0.5) : 0;
      earn(TAXI.fare + tip, 'Taxi fare');
      sfx('cash');
      TAXI.count++;
      S.stats.jobs++;
      toast(`Fare ${money(TAXI.fare)}${tip ? ' + tip ' + money(tip) : ''} · ${TAXI.count} fares today`);
      say(
        'Passenger',
        tip ? pick(['Wow, that was fast! Keep the change.', 'Perfect, thanks!']) : 'Finally. Bye.',
        2.5,
      );
      // they get out on the kerb side and walk off
      sfx('door');
      MS_taxiAlight(v, TAXI.dest);
      MS_timer(null);
      newFare();
    }
  }
}

/* ---------------- paramedic job ----------------
   In an ambulance, with the siren going: someone hurt somewhere in town lies on the pavement. Get to them
   before the clock runs out and stop beside them; they pull themselves up and climb in at the back. Then race
   them to Palmora General with a fresh clock; every hard knock on the way costs them time. Each one you save
   pays a little more than the last. Lose one and the shift is over */
const PARA = { on: false, stage: '', ped: null, pp: null, at: null, mark: null, tl: 0, count: 0, car: null };
PARA.out = null;
function togglePara() {
  if (PARA.on) return stopPara(`Paramedic job ended · ${PARA.count} saved.`);
  PARA.on = true;
  PARA.count = 0;
  PARA.car = PL.veh;
  PARA.hp = PL.veh.health;
  PL.veh.siren = true;
  newPatient();
  toast('Paramedic job started. Someone is hurt: get to them, siren on.');
}
function PARA_drop() {
  const P = PARA.ped;
  if (P && P.root.parent) P.root.parent.remove(P.root);
  if (P) disposePerson(P);
  PARA.ped = PARA.pp = null;
}
function stopPara(msg) {
  PARA.on = false;
  if (PARA.mark) MS_dispose(PARA.mark);
  PARA.mark = null;
  PARA_drop();
  if (PARA.car) PARA.car.siren = false;
  PARA.car = null;
  if (!MS.cur) {
    WAYPOINT = null;
    MS_obj('');
  }
  MS_timer(null);
  if (msg) toast(msg, 3500);
}
function newPatient() {
  const v = PL.veh;
  const p = sidewalkSpot(v.pos.x, v.pos.z, 110, 360);
  PARA.stage = 'pickup';
  PARA.at = p;
  if (PARA.mark) MS_dispose(PARA.mark);
  PARA.mark = makeMarker(0xff4b4b, 2.5, 2);
  PARA.mark.position.set(p.x, CURB, p.z);
  const P = makePerson(randomLook());
  P.root.position.set(p.x, CURB, p.z);
  P.root.rotation.y = rand(0, 6.283);
  PED_GROUP.add(P.root);
  PARA.ped = P;
  PARA.pp = { P, t: 0, seed: rand(0, 9), pw: 0, pk: null };
  PARA.tl = Math.hypot(p.x - v.pos.x, p.z - v.pos.z) / 10 + 28;
  WAYPOINT = { x: p.x, z: p.z };
  MS_obj('Paramedic: get to the injured person');
}
// the last patient walks in from the ambulance doors to the hospital entrance, then goes inside
function PARA_walkOut(dt) {
  const o = PARA.out;
  if (!o) return;
  o.t += dt;
  const r = o.P.root,
    dx = o.x - r.position.x,
    dz = o.z - r.position.z,
    d = Math.hypot(dx, dz);
  if (d > 0.3) {
    const s = Math.min(d, 1.2 * dt);
    r.position.x += (dx / d) * s;
    r.position.z += (dz / d) * s;
    r.position.y = groundAt(r.position.x, r.position.z);
    r.rotation.y = Math.atan2(dx, dz);
    animPerson(o.P, dt, 'walk', 1.2);
  }
  if (d <= 0.3 || o.t > 12) {
    PED_GROUP.remove(r);
    disposePerson(o.P);
    PARA.out = null;
  }
}
function updatePara(dt, t) {
  PARA_walkOut(dt);
  if (!PARA.on) return;
  const v = PL.veh;
  if (!v || v !== PARA.car || v.dead) return stopPara(`Paramedic job ended · ${PARA.count} saved.`);
  v.siren = true;
  if (PARA.mark) animMarker(PARA.mark, t);
  // the clock, and what a hard knock does to someone in the back
  PARA.tl -= dt;
  if (v.health < PARA.hp - 3 && PARA.stage === 'drive') {
    PARA.tl -= 4;
    if (!PARA.toldBump) {
      PARA.toldBump = true;
      toast('Careful! Every crash costs your patient time.', 2500);
    }
  }
  PARA.hp = v.health;
  MS_timer(Math.max(0, PARA.tl));
  if (PARA.tl <= 0 && PARA.stage !== 'board')
    return stopPara(`They did not make it. Shift over · ${PARA.count} saved.`);
  const r = PARA.ped && PARA.ped.root;
  if (PARA.stage === 'pickup') {
    // down on the pavement, stirring
    PARA.pp.t += dt;
    animPerson(PARA.ped, dt, 'lie', 0);
    r.position.y = groundAt(r.position.x, r.position.z);
    if (d2(v.pos.x, v.pos.z, PARA.at.x, PARA.at.z) < 11 * 11 && v.speed < 2.5) {
      PARA.stage = 'board';
      PARA.bt = 0;
      PARA.pp.t = 0;
      PARA.pp.pw = 1;
      PARA.pp.pk = 'getup';
      MS_obj('Paramedic: wait while the patient gets in');
    }
  } else if (PARA.stage === 'board') {
    PARA.bt += dt;
    PARA.pp.t += dt;
    // the back doors
    const bx = v.pos.x - Math.sin(v.h) * (v.def.len / 2 + 0.6),
      bz = v.pos.z - Math.cos(v.h) * (v.def.len / 2 + 0.6);
    const dx = bx - r.position.x,
      dz = bz - r.position.z,
      d = Math.hypot(dx, dz);
    if (v.speed > 3 || d > 16) {
      // drove off without them: they lie back down
      PARA.stage = 'pickup';
      PARA.pp.pw = 0;
      PARA.pp.pk = null;
      PARA.ped.body.rotation.x = 0;
      MS_obj('Paramedic: get to the injured person');
      return;
    }
    if (PARA.pp.t < 1.3) {
      // pulling themselves up off the ground
      TR_pose(PARA.pp, dt, 'idle', 0, 'getup');
    } else if (d > 0.5 && PARA.bt < 9) {
      // a slow, careful walk to the back of the van
      if (PARA.pp.pk) {
        PARA.ped.body.rotation.x = 0;
        PARA.pp.pk = null;
        PARA.pp.pw = 0;
      }
      const s = Math.min(d, 1.1 * dt);
      r.position.x += (dx / d) * s;
      r.position.z += (dz / d) * s;
      r.position.y = groundAt(r.position.x, r.position.z);
      r.rotation.y = Math.atan2(dx, dz);
      animPerson(PARA.ped, dt, 'walk', 1.1);
    } else {
      // in at the back doors, and off to the hospital
      PARA_drop();
      sfx('door');
      const h = PLACE.hospital,
        to = h.road;
      PARA.dest = to;
      PARA.tl = Math.hypot(to.x - v.pos.x, to.z - v.pos.z) / 10 + 30;
      PARA.dist = Math.hypot(to.x - v.pos.x, to.z - v.pos.z);
      PARA.stage = 'drive';
      PARA.mark.position.set(to.x, CURB, to.z);
      WAYPOINT = { x: to.x, z: to.z };
      MS_obj('Paramedic: get them to Palmora General Hospital');
    }
  } else if (PARA.stage === 'drive') {
    if (d2(v.pos.x, v.pos.z, PARA.dest.x, PARA.dest.z) < 12 * 12 && v.speed < 3) {
      const pay = Math.round(40 + PARA.dist * 0.07 + PARA.count * 15),
        tip = Math.round(Math.max(0, PARA.tl) * 1.5);
      earn(pay + tip, 'Paramedic');
      sfx('cash');
      PARA.count++;
      S.stats.jobs++;
      toast(
        `Patient saved! ${money(pay)}${tip ? ' + ' + money(tip) + ' for speed' : ''} · ${PARA.count} saved`,
      );
      // they walk in from the back doors to the entrance
      const P = makePerson(randomLook()),
        bx = v.pos.x - Math.sin(v.h) * (v.def.len / 2 + 0.6),
        bz = v.pos.z - Math.cos(v.h) * (v.def.len / 2 + 0.6);
      P.root.position.set(bx, groundAt(bx, bz), bz);
      PED_GROUP.add(P.root);
      if (PARA.out) (PED_GROUP.remove(PARA.out.P.root), disposePerson(PARA.out.P));
      PARA.out = { P, t: 0, x: PLACE.hospital.door.x, z: PLACE.hospital.door.z };
      sfx('door');
      newPatient();
    }
  }
}

/* ---------------- firefighter job ----------------
   In a fire engine: calls to car fires round the city. Get there under lights and siren and put every fire out
   with the deck gun before the clock runs down. The calls grow as the shift goes on (the car, then the bins and
   the verge it has set alight round it). Paid by the call, more for the bigger ones, plus a bonus for time left */
const FDJ = {
  on: false,
  car: null,
  fires: [],
  wreck: null,
  mark: null,
  tl: 0,
  count: 0,
  at: null,
  dist: 0,
  n: 0,
};
function toggleFDJ() {
  if (FDJ.on) return stopFDJ(`Firefighter shift ended · ${FDJ.count} fires out.`);
  FDJ.on = true;
  FDJ.count = 0;
  FDJ.car = PL.veh;
  PL.veh.siren = true;
  newFireCall();
  if (FDJ.on)
    toast('Firefighter shift started. A car is on fire: get there and put it out with the water cannon.');
}
// the call's fires and wreck go back to the world's usual ways
function FDJ_release() {
  for (const f of FDJ.fires) f.keep = false;
  FDJ.fires.length = 0;
  if (FDJ.wreck) FDJ.wreck.fdj = false;
  FDJ.wreck = null;
}
function stopFDJ(msg) {
  FDJ.on = false;
  if (FDJ.mark) MS_dispose(FDJ.mark);
  FDJ.mark = null;
  // what is still alight burns itself out
  for (const f of FDJ.fires) if (f.t < f.life) f.life = Math.min(f.life, f.t + 30);
  FDJ_release();
  if (FDJ.car) FDJ.car.siren = false;
  FDJ.car = null;
  if (!MS.cur) {
    WAYPOINT = null;
    MS_obj('');
  }
  MS_timer(null);
  if (msg) toast(msg, 3500);
}
// where the call is: the kerb lane of a street 160 to 480 m away, on dry land
function FDJ_spot(v) {
  for (let k = 0; k < 80; k++) {
    const A = NODES[randi(0, NODES.length - 1)];
    if (!A || !A.nb.length) continue;
    const Bn = NODES[pick(A.nb)],
      t = rand(0.3, 0.7),
      dx = Bn.x - A.x,
      dz = Bn.z - A.z,
      l = Math.hypot(dx, dz) || 1,
      sd = Math.random() < 0.5 ? 1 : -1;
    const x = A.x + dx * t - (dz / l) * LANES[1] * sd,
      z = A.z + dz * t + (dx / l) * LANES[1] * sd;
    if (isWater(x, z) || !onRoad(x, z)) continue;
    const d = Math.hypot(x - v.pos.x, z - v.pos.z);
    if (d < 160 || d > 480) continue;
    return { x, z, h: Math.atan2(dx, dz) + (sd < 0 ? Math.PI : 0), d };
  }
  return null;
}
function newFireCall() {
  const v = PL.veh,
    s = FDJ_spot(v);
  if (!s) return stopFDJ('No calls on the radio. Shift over.');
  FDJ_release();
  FDJ.n = Math.min(4, 1 + Math.floor(FDJ.count / 2));
  // the car: burnt out where it stopped, and still well alight
  const w = new Vehicle(
    pick(['breeze', 'coaster', 'venturo', 'stallion', 'van', 'cruiser']),
    s.x,
    s.z,
    s.h + rand(-0.25, 0.25),
    {},
  );
  w.fdj = true;
  FDJ.wreck = w;
  const y = groundAt(s.x, s.z);
  const add = (f, fuel) => {
    f.keep = true;
    f.ftNo = true;
    f.fuel0 = fuel;
    f.life = f.t + fuel;
    FDJ.fires.push(f);
  };
  add(blowUp(w, true) || FIRE_at(s.x, y, s.z, 30, 0), 30);
  // and what it has set alight round it
  for (let k = 1; k < FDJ.n; k++) {
    const a = s.h + k * 2.4 + rand(-0.4, 0.4),
      r = rand(2.6, 4.4),
      x = s.x + Math.sin(a) * r,
      z = s.z + Math.cos(a) * r;
    add(FIRE_at(x, groundAt(x, z), z, 16, 0), 16);
  }
  FDJ.at = s;
  FDJ.dist = s.d;
  FDJ.tl = 25 + s.d / 11 + FDJ.n * 6;
  FDJ.objKey = null;
  if (FDJ.mark) MS_dispose(FDJ.mark);
  FDJ.mark = makeMarker(0xff6a1a, 3, 2);
  FDJ.mark.position.set(s.x, y, s.z);
  WAYPOINT = { x: s.x, z: s.z };
}
function updateFDJ(dt, t) {
  if (!FDJ.on) return;
  const v = PL.veh;
  if (!v || v !== FDJ.car || v.dead) return stopFDJ(`Firefighter shift ended · ${FDJ.count} fires out.`);
  v.siren = true;
  let left = 0;
  for (const f of FDJ.fires) if (f.t < f.life) left++;
  if (!left) {
    const pay = Math.round(60 + FDJ.dist * 0.08 + FDJ.n * 35 + FDJ.count * 10),
      tip = Math.round(Math.max(0, FDJ.tl) * 1.5);
    earn(pay + tip, 'Firefighter');
    sfx('cash');
    FDJ.count++;
    S.stats.jobs++;
    toast(`Fire out! ${money(pay)}${tip ? ' + ' + money(tip) + ' for speed' : ''} · ${FDJ.count} put out`);
    return newFireCall();
  }
  FDJ.tl -= dt;
  MS_timer(Math.max(0, FDJ.tl));
  if (FDJ.tl <= 0) return stopFDJ(`The fire got away. Shift over · ${FDJ.count} put out.`);
  // close in, the marker gives way to the fires themselves
  const near = d2(v.pos.x, v.pos.z, FDJ.at.x, FDJ.at.z) < 50 * 50;
  if (FDJ.mark) {
    FDJ.mark.visible = !near;
    if (!near) animMarker(FDJ.mark, t);
  }
  const key = near ? left : 0;
  if (key !== FDJ.objKey) {
    FDJ.objKey = key;
    MS_obj(
      near
        ? `Firefighter: put out the fire${left > 1 ? 's · ' + left + ' left' : ''} with the water cannon`
        : FDJ.n > 1
          ? 'Firefighter: a car fire is spreading. Get there!'
          : 'Firefighter: a car is on fire. Get there!',
    );
  }
}

/* ---------------- police patrol job ----------------
   In a police cruiser: dispatch puts out a suspect on the run in a car. Run them down. Wreck the car, or ram
   it and shoot it up until it gives out and they bail and run, then bring them down on foot (knocked down is
   an arrest, and pays a bonus). Each one a little harder: faster cars, and from the fourth on they are armed
   and shoot back. Taking the suspect down is no crime; anything else you do on the way still is. Lose them,
   or let the clock run out, and the shift is over */
const VIG = {
  on: false,
  car: null, // your cruiser
  v: null, // the suspect's car, while they are in it
  p: null, // the suspect, once on foot
  level: 0,
  count: 0,
  tl: 0,
  mark: null,
  gpsT: 0,
  stopT: 0,
  fireT: 0,
  hot: false, // the chase is on, close by
  giving: false, // their car has given out: pulling up to bail
  waitT: 0, // between calls, when there was nowhere to put the next suspect
  escR: 160, // how far off a suspect on foot has got away
  objKey: null,
};
// the cars they run in: everyday ones first, then quicker, then the fastest (and a sports bike)
const VIG_CARS = [
  ['breeze', 'coaster', 'venturo'],
  ['venturo', 'stallion', 'cab'],
  ['stallion', 'vortex', 'razor'],
];
// whom you may take down without it being a crime: the patrol job's suspect (in their car or out of it), and a
// mugger caught in the act (fort.js MUG)
function LAW_ok(x) {
  return !!x && ((VIG.on && (x === VIG.v || x === VIG.p || !!x.vigCar)) || !!x.mugRun);
}
function toggleVIG() {
  if (VIG.on) return stopVIG(`Patrol over · ${VIG.count} taken down.`);
  VIG.on = true;
  VIG.count = 0;
  VIG.level = 0;
  VIG.car = PL.veh;
  PL.veh.siren = true;
  PL.veh.mission = true; // (your cruiser waits for you while you chase on foot)
  newSuspect();
  if (VIG.on) toast('Patrol started. Follow the red marker and run the suspect down.', 3200);
}
// the suspect goes back to being anyone (still running, if they were)
function VIG_release() {
  const v = VIG.v,
    p = VIG.p;
  if (v) {
    v.vig = v.mission = false;
    if (v.ai) {
      v.ai.flee = v.ai.emerg = false;
      v.ai.cruise = rand(10, 14);
    }
  }
  if (p) p.vig = false;
  VIG.v = VIG.p = null;
  if (VIG.mark) MS_dispose(VIG.mark);
  VIG.mark = null;
}
function stopVIG(msg) {
  VIG.on = false;
  VIG.hot = false;
  VIG_release();
  if (VIG.car) VIG.car.siren = VIG.car.mission = false;
  VIG.car = null;
  if (!MS.cur) {
    WAYPOINT = null;
    MS_obj('');
  }
  MS_timer(null);
  if (msg) toast(msg, 3500);
}
function newSuspect() {
  VIG_release();
  const L = VIG.level,
    c = VIG.car.pos;
  let v = null;
  for (let k = 0; k < 6 && !v; k++)
    v = spawnTrafficCar(c.x, c.z, {
      min: 170,
      max: 380 + k * 40,
      id: pick(VIG_CARS[Math.min(2, Math.floor(L / 2))]),
      anywhere: true,
    });
  // nowhere to put them just now: the radio stays quiet a moment, then tries again
  if (!v) {
    VIG.waitT = 2;
    MS_obj('Patrol: waiting for a call…');
    return;
  }
  VIG.waitT = 0;
  v.vig = v.mission = true;
  v.ai.flee = false; // (they drive along like anyone until they see you coming)
  VIG.v = v;
  VIG.giving = false;
  VIG.stopT = 0;
  VIG.fireT = 1;
  VIG.gpsT = 0;
  VIG.objKey = null;
  VIG.tl = 70 + L * 5 + Math.hypot(v.pos.x - c.x, v.pos.z - c.z) / 10;
  VIG.mark = makeMarker(0xff2a2a, 0.8, 2);
  sfx('notify');
  subtitle(
    'Dispatch',
    `All units: a suspect in a ${MS_vehName(v)}, on the run. ${L >= 3 ? 'Armed: use caution.' : 'Bring them in.'}`,
    4,
  );
}
// the car has given out: they get out on the far side from you and run for it
function VIG_bail(v) {
  const me = playerXYZ(),
    rx = Math.cos(v.h),
    rz = -Math.sin(v.h),
    sd = (me.x - v.pos.x) * rx + (me.z - v.pos.z) * rz > 0 ? -1 : 1,
    off = (v.def.wid || 1.9) / 2 + 0.7,
    x = v.pos.x + rx * off * sd,
    z = v.pos.z + rz * off * sd,
    P = makePerson(v.driverLook || randomLook()),
    y = groundAt(x, z);
  P.root.position.set(x, y, z);
  PED_GROUP.add(P.root);
  const pb = nearestPedBlock(x, z);
  const p = {
    P,
    x,
    z,
    y,
    vy: 0,
    b: pb,
    corners: TR_cornersOf(pb),
    ci: 0,
    h: v.h,
    spd: 1.4,
    state: 'flee',
    t: 0,
    idleT: 20,
    vx: 0,
    vz: 0,
    hp: 100,
    vig: true,
    thx: me.x,
    thz: me.z,
  };
  TR_pedInit(p);
  PEDS.push(p);
  if (VIG.level >= 3) COP_gun(p, true);
  v.driver = null;
  v.ctl.thr = 0;
  v.ctl.brk = 1;
  v.vig = v.mission = false;
  v.vigCar = true; // (when it burns out and goes up, that is no crime of yours either)
  if (v.ai) v.ai.flee = v.ai.emerg = false;
  VIG.v = null;
  VIG.p = p;
  VIG.objKey = null;
  // they are gone once 160 m clear of you (more if their car gave out further off than that)
  VIG.escR = Math.max(160, Math.hypot(me.x - x, me.z - z) + 80);
  subtitle('Dispatch', 'The suspect is out of the car and running!', 2.5);
}
// an armed suspect fires back over the shoulder as they run
function VIG_fire(p, me, dt) {
  if ((VIG.fireT -= dt) > 0 || !p.gun) return;
  VIG.fireT = rand(1.1, 1.9);
  const pd = Math.hypot(me.x - p.x, me.z - p.z);
  if (pd > 24 || segBlock(p.x, (p.y || 0) + 1.4, p.z, me.x, me.y + 1.2, me.z) < 1) return;
  p.gun.updateWorldMatrix(true, false);
  COP_v.set(0, 0.084, 0.16).applyMatrix4(p.gun.matrixWorld);
  COP_shoot(COP_v.x, COP_v.y, COP_v.z, COP_chance(pd, 0.15), 6, 'Shot by a suspect');
}
function updateVIG(dt, t) {
  if (!VIG.on) return;
  const c = VIG.car;
  if (!c || c.dead) return stopVIG(`Your cruiser is wrecked. Patrol over · ${VIG.count} taken down.`);
  if (PL.veh && PL.veh !== c) return stopVIG('You left your cruiser. Patrol over.');
  if (PL.indoor) return stopVIG('Patrol over.');
  if (!VIG.v && !VIG.p) {
    if ((VIG.waitT -= dt) <= 0) newSuspect();
    return;
  }
  const me = playerXYZ(),
    v = VIG.v,
    p = VIG.p;
  let tx = 0,
    tz = 0,
    ty = 0,
    done = null;
  if (p) {
    tx = p.x;
    tz = p.z;
    ty = (p.y || 0) + 2;
    if (p.dead) done = 'dead';
    else if (p.state === 'knocked') done = 'arrest';
    else if (!PEDS.includes(p) || d2(p.x, p.z, me.x, me.z) > VIG.escR * VIG.escR)
      return stopVIG(`The suspect got away. Patrol over · ${VIG.count} taken down.`);
    else {
      p.thx = me.x;
      p.thz = me.z;
      if (p.state !== 'flee') {
        p.state = 'flee';
        p.t = 0;
      }
      if (VIG.level >= 3) VIG_fire(p, me, dt);
    }
  } else if (v) {
    tx = v.pos.x;
    tz = v.pos.z;
    ty = v.pos.y + (v.def.hgt || 1.5) + 0.8;
    if (v.dead || !VEHICLES.includes(v)) done = 'dead';
    else {
      const dd = d2(v.pos.x, v.pos.z, me.x, me.z);
      if (dd > 560 * 560) return stopVIG(`The suspect got away. Patrol over · ${VIG.count} taken down.`);
      // seen you coming: foot down, through the lights
      if (!v.ai.flee && !VIG.giving && dd < 75 * 75) {
        v.ai.flee = v.ai.emerg = true;
        v.ai.cruise = Math.min(30, 19 + VIG.level * 1.8);
        VIG.objKey = null;
      }
      // given out: on fire, two tyres gone, smashed up, or boxed in and stopped with you on them. They pull up,
      // and once it has stopped they get out and run
      VIG.stopT = v.speed < 1.5 && dd < 30 * 30 ? VIG.stopT + dt : 0;
      if (!VIG.giving && (v.burn > 0 || (v.flats || 0) >= 2 || v.health < 35 || VIG.stopT > 2.5)) {
        VIG.giving = true;
        v.ai.flee = false;
        v.ai.cruise = 0;
      }
      if (VIG.giving && v.speed < 2) VIG_bail(v);
    }
  }
  if (done) {
    const alive = done === 'arrest',
      pay = Math.round(150 + VIG.level * 90 + (alive ? 120 : 0)),
      tip = Math.round(Math.max(0, VIG.tl) * 1.2);
    earn(pay + tip, 'Patrol');
    sfx('cash');
    S.stats.jobs++;
    VIG.count++;
    VIG.level++;
    bigMessage(
      alive ? 'SUSPECT ARRESTED' : 'SUSPECT DOWN',
      `${money(pay)}${tip ? ' + ' + money(tip) + ' for speed' : ''}`,
      2200,
    );
    if (p) {
      if (alive) p.down = Math.max(p.down || 0, 6); // cuffed on the ground a while
      p.vig = false;
      VIG.p = null;
    }
    return newSuspect();
  }
  VIG.hot = d2(tx, tz, me.x, me.z) < 120 * 120;
  VIG.tl -= dt;
  MS_timer(Math.max(0, VIG.tl));
  if (VIG.tl <= 0) return stopVIG(`The suspect got away. Patrol over · ${VIG.count} taken down.`);
  // the marker rides over them; the map shows where they were last seen, every couple of seconds
  if (VIG.mark) {
    VIG.mark.position.set(tx, ty, tz);
    animMarker(VIG.mark, t);
  }
  if ((VIG.gpsT -= dt) <= 0) {
    VIG.gpsT = 2;
    WAYPOINT = { x: tx, z: tz };
  }
  const key = p ? 'foot' : v.ai.flee ? 'run' : 'find';
  if (key !== VIG.objKey) {
    VIG.objKey = key;
    const nm = v ? MS_vehName(v) : '';
    MS_obj(
      key === 'foot'
        ? `Patrol: the suspect is on foot${VIG.level >= 3 ? ' and armed' : ''}. Bring them down`
        : key === 'run'
          ? `Patrol: the ${nm} is running. Ram it, shoot it up or wreck it`
          : `Patrol: find the ${nm} (red marker, on your map)`,
    );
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
    if (v.ground || v.sink > 0) {
      const k = JUMP.on.k,
        air = JUMP.on.t;
      JUMP.on = null;
      // a jump that comes down in the sea still flew (the beach ramp points out to sea): it counts, as a splashdown
      if (air > 0.9) {
        const first = !S.jumps.includes(k);
        if (first) {
          S.jumps.push(k);
          earn(500, 'Stunt jump');
        }
        bigMessage(
          v.sink ? 'SPLASHDOWN!' : 'STUNT JUMP!',
          `${air.toFixed(1)} s in the air${first ? ' · +$500 · ' + S.jumps.length + '/' + RAMPS.length : ''}`,
          2600,
        );
        sfx('pass');
      } else if (!v.sink) toast('Stunt jump: not enough air. Hit the ramp faster!', 2200);
      return 1;
    }
    return JUMP.on.t < 2.5 ? 0.45 : 1;
  }
  return 1;
}
function onLanding() {}

/* ---------------- golden shells ---------------- */
const SHELLS = [];
// a scallop shell: a ribbed fan, cupped a little, standing up so it reads from any side as it spins
function MS_shellGeo() {
  const U = 6,
    V = 20,
    pos = [],
    idx = [];
  for (let i = 0; i <= U; i++) {
    const u = i / U;
    for (let j = 0; j <= V; j++) {
      const v = (j / V) * 2 - 1,
        a = v * 1.2,
        r = 0.06 + u * 0.48 * (1 - 0.12 * v * v);
      const rib = 0.045 * u * Math.abs(Math.sin(v * 4.5 * Math.PI));
      pos.push(Math.sin(a) * r, Math.cos(a) * r - 0.24, 0.14 * u * u * (1 - 0.5 * v * v) + rib);
    }
  }
  for (let i = 0; i < U; i++)
    for (let j = 0; j < V; j++) {
      const a = i * (V + 1) + j,
        b = a + V + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  // the little "ears" at the hinge
  const base = pos.length / 3;
  pos.push(0, -0.3, 0.02, -0.16, -0.2, 0.02, -0.12, -0.3, 0.02, 0.16, -0.2, 0.02, 0.12, -0.3, 0.02);
  idx.push(base, base + 1, base + 2, base, base + 4, base + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const SHELL_G = MS_shellGeo();
const MS_SHELL_MAT = new THREE.MeshStandardMaterial({
  color: 0xffc83d,
  metalness: 0.45,
  roughness: 0.32,
  emissive: 0xc98a10,
  emissiveIntensity: 0.45,
  side: THREE.DoubleSide,
});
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
  // (on the marina's finger pier: at z 520 it hung in the air over the water between two of them)
  spots.push({ x: LAND.x1 + 50, z: 501.5, y: 0.45 });
  spots.push({ x: AIRPORT.rect.x0 + 30, z: AIRPORT.rect.z1 - 20 });
  for (const rp of RAMPS.slice(0, 3))
    spots.push({ x: rp.jumpAt.x + rp.dx * 18, z: rp.jumpAt.z + rp.dz * 18, y: 6 });
  spots.slice(0, 30).forEach((p, k) => {
    const m = new THREE.Mesh(SHELL_G, MS_SHELL_MAT);
    const y = p.y !== undefined ? p.y : groundAt(p.x, p.z);
    m.position.set(p.x, y + 1.1, p.z);
    m.scale.setScalar(1.25);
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
    // only spin the ones close enough to see
    if (d2(q.x, q.z, s.x, s.z) > 160 * 160) continue;
    s.m.rotation.y = t * 2 + s.k;
    s.m.position.y = s.y + Math.sin(t * 2 + s.k) * 0.2;
    if (d2(q.x, q.z, s.x, s.z) < 2.6 * 2.6 && Math.abs((q.y || 0) + 1 - s.y) < 3) {
      s.m.visible = false;
      S.shells.push(s.k);
      earn(250, 'Golden shell');
      emit('cash', s.x, s.y, s.z, 0, 3, 0, 12);
      emit('spark', s.x, s.y, s.z, 0, 4, 0, 10);
      sfx('cash');
      bigMessage('GOLDEN SHELL', `${S.shells.length}/${SHELLS.length} found · +$250`, 2200);
      if (S.shells.length === SHELLS.length) {
        earn(10000, 'All shells');
        setTimeout(() => bigMessage('SHELL COLLECTOR', 'You found every golden shell! +$10,000', 4000), 2400);
      }
    }
  }
}

/* ---------------- a cab to your waypoint ----------------
   With a waypoint set well away and you on foot at the side of a street, wave down a cab. One comes down your
   side of the street and pulls up at the kerb (the same way an ambulance does: traffic.js EMS_send/EMS_drive),
   the driver gives the horn a tap, and you ride to the street nearest your waypoint for the fare: the screen goes
   dark for the trip, the clock moves on as long as it takes, and you are let out on the pavement there while the
   cab pulls away. Walk off, get in a car, or get the police after you, and the driver gives up on you */
const CAB = {
  v: null,
  ph: '',
  t: 0,
  parkT: 0,
  fare: 0,
  x: 0,
  z: 0,
  retry: 0,
  tries: 0,
  e1: 0,
  e2: 0,
  rx: 0,
  rz: 0,
  dx: 0,
  dz: 0,
};
function CAB_actions(list) {
  if (PL.state !== 'foot' || PL.indoor || WANTED.level > 0) return;
  if (CAB.v) {
    if (CAB.ph === 'park' && d2(PL.x, PL.z, CAB.v.pos.x, CAB.v.pos.z) < 7 * 7)
      list.push({ label: `Ride to your waypoint · ${money(CAB.fare)}`, run: CAB_go, pri: 5 });
    return;
  }
  if (!WAYPOINT || CAB.retry > 0 || TAXI.on || PARA.on || FDJ.on || VIG.on) return;
  if (Math.hypot(WAYPOINT.x - PL.x, WAYPOINT.z - PL.z) < 250) return;
  const rp = TR_roadPoint(PL.x, PL.z);
  if (!rp || d2(rp.x, rp.z, PL.x, PL.z) > 14 * 14) return;
  list.push({ label: 'Hail a cab to your waypoint', run: () => CAB_call(false), pri: 1 });
}
// about what the meter would come to: a flag fall and so much a kilometre, over the roads (not as the crow flies)
function CAB_fareTo(W) {
  return 10 + Math.round(Math.hypot(W.x - PL.x, W.z - PL.z) * 1.3 * 0.015);
}
function CAB_call(again) {
  const me = playerXYZ();
  if (!again) {
    subtitle('You', pick(['Taxi!', 'Hey, taxi!', 'Taxi! Over here!']), 1.6);
    CAB.tries = 0;
  }
  // down the street where you stand, or a little along it (not right at a junction)
  let v = null;
  for (const [ox, oz] of [
    [0, 0],
    [16, 0],
    [-16, 0],
    [0, 16],
    [0, -16],
    [30, 0],
    [-30, 0],
    [0, 30],
    [0, -30],
  ]) {
    v = EMS_send(CAB, 'cab', 'cabcall', me.x + ox, me.z + oz, me.x, me.z, 0);
    if (v !== null) break;
  }
  if (!v) {
    // the way in was blocked just now (0), or no street to come down (null): try again in a moment, a few times
    if (v === 0 && ++CAB.tries < 6) CAB.retry = 1.2;
    else {
      CAB.retry = 0;
      toast('No cabs about just here. Try from a straight stretch of street.', 2600);
    }
    return;
  }
  CAB.retry = 0;
  v.siren = false;
  v.ai.emerg = false;
  v.ai.cruise = 13;
  v.driverLook = randomLook();
  Object.assign(CAB, { v, ph: 'go', t: 0, parkT: 0, x: me.x, z: me.z, fare: CAB_fareTo(WAYPOINT) });
  toast('A cab is on its way.', 1800);
}
function CAB_end(msg) {
  const v = CAB.v;
  if (v && VEHICLES.includes(v) && v.ai) {
    v.ai.mode = 'traffic';
    v.ai.emerg = false;
    v.ai.onScene = false;
    v.ai.replan = null;
    v.ai.plan = null;
    v.ai.cruise = rand(9, 12);
  }
  Object.assign(CAB, { v: null, ph: '', t: 0, parkT: 0 });
  if (msg) toast(msg, 2200);
}
function updateCAB(dt) {
  if (CAB.retry > 0 && (CAB.retry -= dt) <= 0) {
    if (WAYPOINT && PL.state === 'foot' && !PL.indoor && !WANTED.level) CAB_call(true);
    else CAB.retry = 0;
  }
  const v = CAB.v;
  if (!v || STATE !== 'play') return;
  CAB.t += dt;
  if (!VEHICLES.includes(v) || v.dead || v.driver !== 'ai') return CAB_end(null); // (taken, or wrecked)
  const me = playerXYZ(),
    away = Math.hypot(me.x - CAB.x, me.z - CAB.z) > 90;
  if (PL.state !== 'foot' || PL.indoor || WANTED.level > 0 || MS.cur || !WAYPOINT || away)
    return CAB_end(away || PL.state !== 'foot' ? 'The cab you called drives on.' : null);
  if (CAB.ph === 'go' && CAB.t > 80) return CAB_end('The cab never made it. Try again.');
  if (CAB.ph === 'park') {
    if (!CAB.parkT) {
      CAB.parkT = CAB.t;
      sfx('horn', Math.hypot(me.x - v.pos.x, me.z - v.pos.z));
      toast('Your cab is here.', 1800);
    } else if (CAB.t - CAB.parkT > 45) return CAB_end('The cab got tired of waiting.');
  }
}
function CAB_go() {
  if (!WAYPOINT || !CAB.v) return;
  CAB.fare = CAB_fareTo(WAYPOINT);
  if (S.money < CAB.fare) {
    toast('Not enough cash for the fare.');
    sfx('fail');
    return;
  }
  const W = { x: WAYPOINT.x, z: WAYPOINT.z };
  sfx('door', 2);
  fadeThen(() => CAB_drop(W));
}
// the trip, in the dark: out on the pavement by the street nearest the waypoint, as the cab pulls away
function CAB_drop(W) {
  const from = playerXYZ(),
    fare = CAB.fare;
  if (CAB.v) CAB.v.remove();
  CAB_end(null);
  const n = nearestNode(W.x, W.z),
    to = NODES[n.nb[0]],
    e = laneEnds(n, to, 5.2),
    x = lerp(e.sx, e.ex, 0.3),
    z = lerp(e.sz, e.ez, 0.3),
    h = Math.atan2(e.dx, e.dz);
  spend(fare);
  // as long as it would take across town (about 45 km/h with the lights and the corners)
  S.time += (((Math.hypot(x - from.x, z - from.z) * 1.3) / 12.5) * 24) / DAY_SECONDS;
  const c = new Vehicle('cab', x, z, h);
  c.ai = TR_newAI({ ai: { mode: 'traffic' } }, n.id, to.id);
  c.ai.cruise = rand(10, 12);
  c.driver = 'ai';
  c.driverLook = randomLook();
  // the kerb: whichever side of the cab leaves the road first
  const rx = -Math.cos(h),
    rz = Math.sin(h);
  let px = x,
    pz = z;
  for (const sd of [1, -1]) {
    let k = 1.6;
    while (k < 9 && onRoad(x + rx * sd * k, z + rz * sd * k)) k += 0.5;
    if (k < 9) {
      px = x + rx * sd * (k + 0.9);
      pz = z + rz * sd * (k + 0.9);
      break;
    }
  }
  placePlayer(px, pz, Math.atan2(W.x - px, W.z - pz));
  sfx('cash');
  toast(`Dropped off. Fare ${money(fare)}.`, 2200);
}
