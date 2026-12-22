/* Palmora's crime story: the chapters with guns in them. You and your partner run jobs for Rico, and a parts deal at
   the docks goes wrong; from there it is the Dock Vipers' crew against yours, up to the top. These slot in between
   Rico's other jobs (missions.js) by their order. A mission's enemies are Dock Vipers (or guards) on a corner of
   their own (fort.js GANG), put where the mission wants them and kept on you until they are all down. */
'use strict';

const STY = { spots: [], seekT: 0, took: false }; // took: Fang has your partner

/* ---------------- enemies ---------------- */
function STY_clear() {
  for (const s of STY.spots) {
    for (const p of s.members.slice()) GANG_remove(p);
    s.members.length = 0;
    s.gone = true;
  }
  STY.spots.length = 0;
  if (GANG.spots) GANG.spots = GANG.spots.filter((s) => !s.gone);
}
// the Vipers' ordinary corners stay out of a mission's fight (fort.js GANG_update fills none while it is on)
function STY_quiet() {
  STY_clear();
  if (!GANG.spots) GANG.spots = GANG_spots();
  for (const s of GANG.spots) {
    if (s.mine) continue;
    for (const p of s.members.slice()) GANG_remove(p);
    s.members.length = 0;
    s.hostile = s.warn = 0;
    s.filled = false;
  }
}
// a holdall stuffed with notes, dropped on the ground (goes with the marker it hangs on)
function STY_bag(m) {
  const mt = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.85 }),
    cash = new THREE.MeshStandardMaterial({ color: 0x7f9a6a, roughness: 0.8 }),
    add = (g, k, x, y, z, rz = 0, ry = 0) => {
      const o = new THREE.Mesh(g, k);
      o.position.set(x, y, z);
      o.rotation.set(0, ry, rz);
      m.add(o);
    };
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 12), mt, 0, 0.17, 0, Math.PI / 2);
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.13, 0.014, 6, 14, Math.PI), mt, s * 0.13, 0.3, 0);
  add(new THREE.BoxGeometry(0.16, 0.07, 0.08), cash, 0.05, 0.34, 0.03, 0.2, 0.4);
  add(new THREE.BoxGeometry(0.16, 0.05, 0.08), cash, -0.34, 0.03, 0.22, 0, 1);
}
// pts: [{ x, z, h, hp, look, boss }]; o.calm: stood about until something sets them off; o.who: who they are;
// o.look: what they wear; o.aim: how well they shoot (1: as any Viper)
function STY_squad(pts, o) {
  o = o || {};
  if (!GANG.spots) GANG.spots = GANG_spots();
  const s = {
    x: pts.reduce((n, p) => n + p.x, 0) / pts.length,
    z: pts.reduce((n, p) => n + p.z, 0) / pts.length,
    n: pts.length,
    members: [],
    hostile: o.calm ? 0 : 30,
    warn: 0,
    said: true,
    filled: true,
    car: true, // (theirs for the mission: not a corner that fills up again)
    ms: true,
    down: 0,
    who: o.who,
    aim: o.aim || 1,
  };
  GANG.spots.push(s);
  STY.spots.push(s);
  pts.forEach((q, k) => {
    GANG_spawn(s, k);
    const p = s.members[k];
    p.x = p.hx = q.x;
    p.z = p.hz = q.z;
    collideCircle(p, 0.35, groundAt(q.x, q.z), 1.8);
    p.y = groundAt(p.x, p.z);
    p.h = q.h !== undefined ? q.h : Math.atan2(PL.x - q.x, PL.z - q.z);
    p.P.root.position.set(p.x, p.y, p.z);
    p.P.root.rotation.y = p.h;
    const L = q.look || (o.look && o.look(k));
    if (L) setLook(p.P, L);
    if (q.hp) p.hp = p.hp0 = q.hp;
    p.boss = !!q.boss;
    if (!o.calm) {
      p.lkx = PL.x;
      p.lkz = PL.z;
    }
  });
  return s;
}
function STY_wake(s) {
  s.hostile = 30;
}
// while a mission is on they never lose interest, and those who cannot see you come looking
function STY_update(dt) {
  // (quit or failed with your partner still in Fang's yard: they get away, and find you)
  if (STY.took && !(MS.cur && MS.cur.id === 'c4')) {
    STY.took = false;
    DUO_gone();
    S.duo.follow = true;
  }
  if (!STY.spots.length || !MS.cur) return;
  const seek = (STY.seekT -= dt) <= 0,
    q = playerXYZ();
  if (seek) STY.seekT = 2.5;
  for (const s of STY.spots) {
    STY_left(s);
    if (!(s.hostile > 0)) continue;
    s.hostile = Math.max(s.hostile, 20);
    if (seek)
      for (const p of s.members)
        if (!p.dead && !p.los) {
          p.lkx = q.x;
          p.lkz = q.z;
        }
  }
}
// how many of a squad are still up (the fallen are carried off once out of sight, so they are counted as they drop)
function STY_left(s) {
  for (const p of s.members)
    if (p.dead && !p.cnt) {
      p.cnt = true;
      s.down++;
    }
  return s.n - s.down;
}
// a drive to where a squad is waiting: they are put there as you come near (and again, if you turn back first)
function STY_drive(text, at, r, key, spawn, o) {
  const st = goTo(text, at, r, o),
    go = st.update;
  st.update = (dt, D) => {
    const q = me(),
      d = Math.hypot(q.x - D.tp.x, q.z - D.tp.z);
    if (!D[key] && d < 170) D[key] = spawn(D);
    else if (D[key] && d > 215 && !D[key].down) {
      for (const p of D[key].members.slice()) GANG_remove(p);
      D[key].gone = true;
      STY.spots.splice(STY.spots.indexOf(D[key]), 1);
      D[key] = null;
    }
    // (shot at on the way in, they do not wait for you to arrive)
    if (D[key] && D[key].hostile > 0 && d < 90) {
      clearMarks();
      return true;
    }
    return go(dt, D);
  };
  return st;
}

/* ---------------- steps ---------------- */
// a fight: spawn(D) brings them on (or hands over the ones already there) and it is over when all of them are down
const STY_fight = (text, spawn, o) => ({
  text,
  start(D) {
    D.foes = [].concat(spawn(D));
    for (const s of D.foes) STY_wake(s);
    D.left = -1;
    D.offT = 0;
    D.armed = false;
    if (o && o.onStart) o.onStart(D);
  },
  update(dt, D) {
    // the gun comes out as the shooting starts, or as you step out of the car into it
    if (!D.armed && PL.state === 'foot' && PL.exitT >= 1) {
      D.armed = true;
      STY_wield();
    }
    let n = 0,
      near = null,
      bd = 1e9,
      boss = null;
    const q = me();
    for (const s of D.foes) {
      n += STY_left(s);
      for (const p of s.members) {
        if (p.dead || p.gone) continue;
        if (p.boss) boss = p;
        const d = Math.hypot(p.x - q.x, p.z - q.z);
        if (d < bd) ((bd = d), (near = p));
      }
    }
    // the boss half beaten: he calls in whoever he has left
    if (boss && o.half && !D.halved && boss.hp < boss.hp0 / 2) {
      D.halved = true;
      D.foes.push(o.half(D));
      return false;
    }
    if (!n) {
      WAYPOINT = null;
      return true;
    }
    // (gone off and left them to it)
    if (bd > 130) {
      D.offT += dt;
      if (D.offT > 12) return failMission('You left the fight');
      MS_obj(`Get back to the fight! ${Math.ceil(12 - D.offT)}`);
      D.left = -1;
    } else {
      D.offT = 0;
      const k = boss ? 1000 + Math.ceil((boss.hp / boss.hp0) * 20) * 5 + n * 1e4 : n;
      if (k !== D.left) {
        D.left = k;
        MS_obj(
          boss
            ? `${o.boss} · ${Math.max(5, Math.ceil((boss.hp / boss.hp0) * 20) * 5)}%${n > 1 ? ` · ${n - 1} more` : ''}`
            : `${text} · ${n} left`,
        );
      }
    }
    const t = boss && n === 1 ? boss : near;
    if (t) WAYPOINT = { x: t.x, z: t.z };
    return false;
  },
});
const STY_loseCops = (n, who, line) => ({
  text: 'Lose the cops',
  start() {
    WAYPOINT = null;
    if (WANTED.level < n) setWanted(n);
    if (line) say(who, line, 4);
  },
  update: () => WANTED.level === 0,
});
// a few seconds for something to happen in
const STY_beat = (sec, fn) => ({
  text: '',
  start(D) {
    D.beat = sec;
    if (fn) fn(D);
  },
  update: (dt, D) => (D.beat -= dt) <= 0,
});
// both leads together at (x, z), facing h, whatever they were doing
function STY_place(x, z, h) {
  if (PL.veh) exitVehicle(false);
  PL.exitT = 1;
  DUO_with(false);
  placePlayer(x, z, h);
  CAM.yaw = h;
  CAM.pitch = 0.14;
  DUO_spawn(x + Math.cos(h) * 1.7, z - Math.sin(h) * 1.7, h);
}
// your partner on the team for this (and here now, unless near = false)
function DUO_with(near) {
  DUO_new();
  S.duo.follow = true;
  if (near === false) {
    if (DUO.seat) DUO_alight();
    DUO_gone();
  }
  DUO.spawnT = 0;
}
function STY_gun(id, rounds) {
  if (!S.guns.includes(id)) WPN_give(id, rounds);
  else if (WPN_ammo(id) < rounds) WPN_addAmmo(id, rounds - WPN_ammo(id));
}
// a gun handed to you: in your hands at once
function STY_hand(id, rounds, line) {
  STY_gun(id, rounds);
  if (PL.state === 'foot') WPN_select(id, true);
  sfx('draw');
  toast(line);
}
function STY_wield() {
  if (PL.state !== 'foot') return;
  const g = ['rifle', 'smg', 'shotgun', 'pistol'].find((id) => S.guns.includes(id) && WPN_ammo(id) > 0);
  if (g && (!WPN.cur || WPN_DEFS[WPN.cur].melee)) WPN_select(g, true);
}
const STY_howTo = () =>
  toast(
    IN.mode === 'touch' || MOBILE
      ? 'Tap FIRE to shoot: it aims for you. CROUCH makes you harder to hit. Get behind a container!'
      : IN.mode === 'pad'
        ? 'LT aims, RT shoots. B crouches. Get behind a container!'
        : 'Hold the right mouse button to aim, left to shoot. R reloads, Z crouches. Get behind a container!',
    7000,
  );

/* ---------------- the places ---------------- */
// the container yard at the docks where it all starts, and the Vipers' stash yard one block on (both fenced, with a
// gate on the south side and a way round behind the warehouse)
const STY_YARD = { x: 315, z: 624, gate: 617 };
const STY_STASH = { x: 405, z: 624, gate: 617 };
const STY_LAIR = { x: 225, z: 714, gate: 707 };
const STY_FANG = {
  body: 'm',
  skin: 1,
  hair: 'buzz',
  hairCol: 5,
  beard: 'full',
  top: 'jacket',
  topCol: 0x0f6e69,
  bottom: 'trousers',
  botCol: 0x16171a,
  shoes: 'boots',
  shoeCol: 0x16171a,
  hat: 'none',
  hatCol: 0,
  glasses: 'shades',
  jewel: 'chain',
};
const STY_guardLook = () => ({
  body: 'm',
  skin: randi(0, 4),
  hair: 'short',
  hairCol: 0,
  beard: 'none',
  top: 'polo',
  topCol: 0x2b2f36,
  bottom: 'cargo',
  botCol: 0x1d1f22,
  shoes: 'boots',
  shoeCol: 0x16171a,
  hat: 'cap',
  hatCol: 0x2b2f36,
  glasses: 'shades',
  jewel: 'none',
});
const STY_fill = (L) => Object.assign(defaultLook(L.body === 'f'), L);

/* ---------------- the chapters ---------------- */
const STY_MISSIONS = [
  {
    id: 'p1',
    name: 'Bad Deal',
    duo: true,
    fight: true,
    at: () => ({ x: STY_YARD.x, z: STY_YARD.z - 1.5 }),
    reward: 1500,
    noCops: (D) => !D.sirens,
    setup(D) {
      STY_quiet();
      STY_gun('pistol', 90);
      S.armour = Math.max(S.armour, 50);
      S.health = 100;
      if (S.time > 5 && S.time < 18) S.time = 17.7; // (sunset for the deal, dark by the getaway)
      STY_place(STY_YARD.x, STY_YARD.z - 1.2, Math.PI);
      const v = spawnMissionVeh(
        D,
        'veh',
        'venturo',
        { x: 303, z: 626.4, h: Math.PI / 2 },
        { color: 0x1d1f22 },
      );
      v.locked = false;
      D.meet = STY_squad(
        [
          { x: 316, z: 611, h: 0, look: STY_fill({ ...STY_FANG, beard: 'goatee', topCol: 0x14857e }) },
          { x: 311.5, z: 611.8, h: 0.2 },
          { x: 320.5, z: 611.4, h: -0.2 },
        ],
        { calm: true, aim: 0.6 },
      );
    },
    fail: (D) => MS_lost(D.veh, 'The car'),
    steps: [
      talk([
        ['MATE', 'This is it. Dock 13. Rico wants his parts, the Vipers want their cash. In and out.'],
        ['MATE', 'I do not like it. Too quiet. Stay close, and keep that pistol where you can reach it.'],
      ]),
      goTo('Meet the Dock Vipers at the yard gate', { x: STY_YARD.x, z: STY_YARD.gate + 1 }, 2.6, {
        foot: true,
        mr: 1.4,
      }),
      talk([
        ['Dock Viper', 'So Rico sends the new kids. You bring the money?'],
        ['MATE', 'You bring the parts?'],
        ['Dock Viper', 'Change of plan. We keep the parts. We keep the money. And we keep the both of you.'],
      ]),
      STY_fight(
        'Take down the Vipers',
        (D) => [
          D.meet,
          STY_squad(
            [
              { x: 329, z: 604.5 },
              { x: 300.5, z: 604.5 },
            ],
            { aim: 0.6 },
          ),
        ],
        {
          onStart(D) {
            say('MATE', 'It is a setup! Shoot!', 3);
            STY_howTo();
          },
        },
      ),
      STY_beat(1.6, () => say('MATE', 'More of them, coming round the back!', 3)),
      STY_fight('Hold them off', () =>
        STY_squad(
          [
            { x: 288, z: 584.5 },
            { x: 300, z: 583.5 },
            { x: 330, z: 583.5 },
            { x: 342, z: 584.5 },
          ],
          { aim: 0.7 },
        ),
      ),
      goTo('Grab the bag of cash', { x: 323, z: 600 }, 2.2, {
        foot: true,
        mr: 1,
        onStart() {
          STY_bag(MS.markers[MS.markers.length - 1]);
          say('MATE', 'That is all of them. Get the bag! It is between the containers.', 4);
        },
      }),
      {
        text: 'Get in the car',
        start(D) {
          earn(2000, 'The bag');
          sfx('cash');
          say('MATE', 'Sirens! To the car, go, go!', 3.5);
          MS_markVeh(D.veh);
        },
        update(dt, D) {
          // (hang about and the first patrol car gets there before you have left)
          if (MS.t > 25 && !D.sirens) {
            D.sirens = true;
            setWanted(1);
          }
          if (PL.veh !== D.veh) return false;
          D.sirens = true;
          clearMarks();
          return true;
        },
      },
      STY_loseCops(1, 'MATE', 'Get off the main roads and stay out of their sight!'),
      goTo('Drive to Rico’s garage', () => PLACE.garage.road, 8, {
        veh: 'veh',
        stop: true,
        noCops: true,
        onStart: () => MS_put('rico', MS_beside(PLACE.garage)),
      }),
      talk([
        ['Rico', 'You are alive! And you have the money! And... is that a bullet hole in my car?'],
        ['MATE', 'The Vipers sold us out, Rico. Seven of them.'],
        ['Rico', 'Then it is war. Good thing I have you two. This city is about to learn your names.'],
      ]),
    ],
    pass() {
      setTimeout(
        () =>
          toast(
            MOBILE
              ? `Tap the button beside the map to play as ${DUO_name()}. Open your phone for everything you can do.`
              : `Press Y to play as ${DUO_name()}, N to tell them to wait. P opens your phone: everything you can do is there.`,
            8000,
          ),
        9000,
      );
    },
  },
  {
    id: 'c1',
    name: 'Open All Night',
    duo: true,
    at: () => MS_beside(PLACE.mart1, 3),
    reward: 2500,
    setup() {
      DUO_with();
      STY_gun('pistol', 60);
      ROB.until.mart1 = ROB.until.mart2 = ROB.until.mart3 = ROB.until.gas = 0;
    },
    steps: [
      talk([
        ['MATE', 'We need seed money. And that store has a full till and one very sleepy cashier.'],
        ['MATE', 'Walk in, gun up, stay on them till the bag is full. I will watch the door.'],
      ]),
      {
        text: 'Go in and hold up the cashier',
        start() {
          markAt(PLACE.mart1.door, 0xffd23f, 1.2);
        },
        update() {
          if (PL.indoor) MS_obj('Walk up to the counter and hold up the cashier');
          else MS_obj('Go in and hold up the cashier');
          if (!MS.events.includes('robbed')) return false;
          clearMarks();
          return true;
        },
      },
      { text: 'Get out of there', start() {}, update: () => !PL.indoor },
      STY_loseCops(2, 'MATE', 'Ha! That is how you do it. Now run!'),
    ],
    outro: ['MATE', 'Any store in town, any time. The tills fill up again every few minutes.'],
  },
  {
    id: 'c2',
    name: 'Snake Pit',
    giver: 'rico',
    duo: true,
    fight: true,
    at: () => PLACE.garage.door,
    spot: () => MS_beside(PLACE.garage),
    reward: 9000,
    noCops: (D) => !D.sirens,
    setup(D) {
      STY_quiet();
      DUO_with();
      STY_gun('pistol', 60);
      spawnMissionVeh(
        D,
        'veh',
        'hauler',
        { x: PLACE.garage.road.x + 9, z: PLACE.garage.road.z, h: Math.PI / 2 },
        {
          color: 0x3a3d42,
        },
      );
    },
    steps: [
      talk([
        ['Rico', 'The Vipers put a price on you two. I say we answer. Politely. With fire.'],
        ['Rico', 'Their whole stash sits in a yard by the docks. Three piles. Burn them all.'],
        ['Rico', 'And take this. It sprays. You are welcome.'],
      ]),
      STY_beat(0.1, () => {
        STY_hand('smg', 240, 'Rico gave you an SMG.');
      }),
      STY_drive('Drive to the Viper stash yard', { x: STY_STASH.x, z: STY_STASH.z + 4 }, 11, 'guards', () =>
        STY_squad(
          [
            { x: 402.5, z: 612, h: 0 },
            { x: 408, z: 612.6, h: 0 },
            { x: 384, z: 604.5, h: 1.6 },
            { x: 419, z: 604.5, h: -1.6 },
            { x: 396, z: 596, h: 0 },
            { x: 427, z: 594, h: -1 },
          ],
          { calm: true, aim: 1.1 },
        ),
      ),
      STY_fight('Clear out the yard', (D) => D.guards, {
        onStart() {
          say('MATE', 'Knock knock!', 2);
        },
      }),
      checkpoints(
        'Set the charges on the stash',
        () => [
          { x: 390, z: 604.5 },
          { x: 413, z: 604.3 },
          { x: 427, z: 596 },
        ],
        { r: 1.9, mr: 1, count: true, onCP: () => sfx('chgarm') },
      ),
      goTo('Get clear of the yard', { x: STY_STASH.x, z: STY_STASH.z - 1 }, 5, { mr: 2 }),
      STY_beat(3.4, (D) => {
        D.boomT = 0;
        D.boomN = 0;
        say('MATE', 'Cover your ears.', 2);
      }),
      STY_fight(
        'Finish off the Vipers coming back',
        () =>
          STY_squad(
            [
              { x: 380, z: 625 },
              { x: 382.5, z: 623.5 },
              { x: 430, z: 625 },
              { x: 427.5, z: 623.5 },
            ],
            { aim: 1.15 },
          ),
        { onStart: () => say('Dock Viper', 'The stash! They burned the stash!', 3) },
      ),
      {
        ...STY_loseCops(2, 'MATE', 'The whole city saw that. Time to go.'),
        start(D) {
          D.sirens = true;
          setWanted(2);
          WAYPOINT = null;
          say('MATE', 'The whole city saw that. Time to go.', 3.5);
        },
      },
    ],
    during(dt, D) {
      // the stash going up, one pile after another
      if (D.boomN === undefined || D.boomN >= 3 || (D.boomT += dt) < 0.9 + D.boomN * 0.6) return;
      const q = [
        [390, 603],
        [413, 603],
        [427, 598],
      ][D.boomN++];
      explode(q[0], groundAt(q[0], q[1]), q[1], 1.6);
      FIRE_at(q[0], groundAt(q[0], q[1]), q[1], 40, 0);
      CAM.shake = 1;
    },
    outro: ['Rico', 'I can see the smoke from here! Beautiful. Come by, there is more work.'],
  },
  {
    id: 'c3',
    name: 'Cash in Transit',
    giver: 'dee',
    duo: true,
    at: () => MS_beside(PLACE.diner, 3),
    spot: () => MS_beside(PLACE.diner, 4.8),
    reward: 18000,
    noCops: (D) => !D.sirens,
    setup(D) {
      STY_quiet();
      DUO_with();
      STY_gun('pistol', 60);
      const r = PLACE.jewel.road;
      spawnMissionVeh(D, 'veh', 'van', { x: r.x + 4, z: r.z, h: Math.PI / 2 }, { color: 0x5b6470 });
    },
    fail: (D) => MS_lost(D.veh, 'The cash van'),
    steps: [
      talk([
        ['Dee', 'Rico says you two can shoot. I say, prove it. A cash van stops at Shine Jewellers today.'],
        ['Dee', 'Four guards, all armed, all bored. Take the van, lose the heat, bring it to Rico.'],
        ['Dee', 'I brought you something louder. Do not point it at me.'],
      ]),
      STY_beat(0.1, () => {
        STY_hand('shotgun', 40, 'Dee gave you a shotgun.');
      }),
      STY_drive(
        'Get to Shine Jewellers',
        () => PLACE.jewel.road,
        34,
        'guards',
        (D) => {
          const d = PLACE.jewel.door,
            v = D.veh.pos;
          return STY_squad(
            [
              { x: v.x - 4, z: d.z + 1.5 * Math.sign(v.z - d.z), h: 0 },
              { x: v.x + 4, z: d.z + 1.5 * Math.sign(v.z - d.z), h: 0 },
              { x: v.x - 5, z: v.z - 2.3 * Math.sign(d.z - v.z), h: Math.PI },
              { x: d.x, z: d.z + 0.8 * Math.sign(v.z - d.z), h: 0 },
            ],
            { calm: true, aim: 1.2, who: 'Guard', look: () => STY_fill(STY_guardLook()) },
          );
        },
      ),
      STY_fight('Take out the guards', (D) => D.guards, {
        onStart() {
          say('Guard', 'Step away from the van! Step away!', 3);
        },
      }),
      {
        text: 'Take the cash van',
        start(D) {
          D.sirens = true;
          setWanted(3);
          say('MATE', 'Silent alarm! They are coming. Get in!', 3);
          MS_markVeh(D.veh);
        },
        update(dt, D) {
          if (PL.veh !== D.veh) return false;
          clearMarks();
          return true;
        },
      },
      STY_loseCops(3, 'MATE', 'She drives like a fridge. Find an alley and stay out of their sight!'),
      goTo('Bring the van to Rico’s garage', () => PLACE.garage.road, 8, {
        veh: 'veh',
        stop: true,
        noCops: true,
        onStart: () => MS_put('rico', MS_beside(PLACE.garage)),
      }),
      talk([
        ['Rico', 'Is that... all of it? Cousin, I need to sit down.'],
        ['Rico', 'Put some of it to work. Buy a business from your phone. Money that makes money!'],
      ]),
    ],
  },
  {
    id: 'c4',
    name: 'King of the Docks',
    giver: 'rico',
    duo: true,
    fight: true,
    at: () => PLACE.garage.door,
    spot: () => MS_beside(PLACE.garage),
    reward: 100000,
    noCops: true,
    setup(D) {
      STY_quiet();
      DUO_with(false);
      S.duo.follow = false;
      STY.took = true;
      S.duo.pos = { x: 226, z: 678, h: 0 };
      STY_gun('smg', 240);
      const r = PLACE.garage.road;
      spawnMissionVeh(D, 'veh', 'stallion', { x: r.x + 9, z: r.z, h: Math.PI / 2 }, { color: 0xb8bcc2 });
    },
    steps: [
      talk([
        ['Rico', 'Cousin! Finally. They took... the Vipers grabbed your partner. An hour ago.'],
        ['Rico', 'It is Fang himself, the boss. He is waiting at the old yard on the south docks. For you.'],
        ['Rico', 'Take the rifle. Take the vest. Bring our family home, and finish this.'],
      ]),
      STY_beat(0.1, () => {
        STY_hand('rifle', 240, 'Rico gave you a rifle and body armour.');
        S.armour = 100;
        S.health = 100;
      }),
      STY_drive('Drive to the south docks', { x: STY_LAIR.x, z: STY_LAIR.z + 5 }, 11, 'outer', () =>
        STY_squad(
          [
            { x: 221, z: 702, h: 0 },
            { x: 229, z: 702.5, h: 0 },
            { x: 201, z: 703, h: 0.8 },
            { x: 247, z: 703, h: -0.8 },
            { x: 216, z: 695, h: 0 },
          ],
          { calm: true },
        ),
      ),
      STY_fight('Break into the yard', (D) => D.outer, {
        onStart() {
          say('Fang', 'Ah, the famous one. Come in, come in. Bring flowers.', 4);
          const p = DUO_spawn(226, 677, 0);
          p.held = true;
        },
      }),
      STY_fight('Fight your way through', () =>
        STY_squad([
          { x: 199, z: 687 },
          { x: 220, z: 686 },
          { x: 246, z: 687 },
          { x: 204, z: 679 },
          { x: 244, z: 679 },
        ]),
      ),
      STY_fight(
        'Take down Fang',
        () =>
          STY_squad(
            [
              { x: 222, z: 675, hp: 2600, boss: true, look: STY_fill(STY_FANG) },
              { x: 212, z: 675 },
              { x: 236, z: 675 },
            ],
            { who: 'Fang', aim: 1.2 },
          ),
        {
          boss: 'Fang',
          half() {
            say('Fang', 'Vipers! Everybody! Kill them!', 3);
            return STY_squad(
              [
                { x: 190, z: 673 },
                { x: 192, z: 675 },
                { x: 258, z: 673 },
                { x: 256, z: 675 },
              ],
              { aim: 1.1 },
            );
          },
          onStart: () =>
            say('Fang', 'Enough! I will do it myself. You want the docks? Come and take them!', 4),
        },
      ),
      goTo('Free your partner', { x: 226, z: 678.4 }, 2.4, {
        foot: true,
        mr: 1,
        onStart: () => say('MATE', 'Took you long enough.', 3),
      }),
      talk(
        [
          ['MATE', 'You came alone? For me? You are out of your mind.'],
          ['MATE', 'Hear that? No more shooting. The docks are ours. The whole city is ours.'],
          ['Rico', 'I heard it on the radio! Palmora has new kings. Come home, dinner is on me!'],
        ],
        () => {
          if (DUO.p) DUO.p.held = false;
          S.duo.follow = true;
        },
      ),
    ],
    pass() {
      if (DUO.p) DUO.p.held = false;
      STY.took = false;
      S.garage.push({ id: 'dragonfly', color: 0x16171a, uid: Date.now() % 1e9 });
      setTimeout(
        () => toast('Fang’s helicopter is yours. Have it delivered from Garage on your phone.', 6000),
        9500,
      );
    },
  },
];
// the order it is all told in
const STY_ORDER = ['p1', 'm1', 'c1', 'm2', 'c2', 'm4', 'm5', 'c3', 'm6', 'm7', 'c4'];
MISSIONS.push(...STY_MISSIONS);
for (let i = MISSIONS.length - 1; i >= 0; i--) if (!STY_ORDER.includes(MISSIONS[i].id)) MISSIONS.splice(i, 1);
MISSIONS.sort((a, b) => STY_ORDER.indexOf(a.id) - STY_ORDER.indexOf(b.id));
MISSIONS.forEach((m, i) => (m.order = i));

/* ---------------- everything there is to do (the phone's Things to do) ----------------
   [name, how, where (or null)] */
const STY_near = (list) => {
  const q = me();
  let best = null,
    bd = 1e18;
  for (const p of list) {
    const d = d2(p.x, p.z, q.x, q.z);
    if (d < bd) ((bd = d), (best = p));
  }
  return best && { x: best.x, z: best.z };
};
const FRZ_left = () => (FRZ.list || []).filter((k) => !(k.away > 0) && !S.frz.includes(k.id));
const STY_doors = (type) => () =>
  STY_near(PLACES.filter((p) => p.type === type && p.door && !S.biz.includes(p.id)).map((p) => p.door));
const STY_DO = [
  [
    'Crime',
    [
      ['Rob a store', 'Draw a gun at the counter of a Corner Mart or Palm Petrol', STY_doors('mart')],
      [
        'Turf wars',
        'Wipe out a Dock Vipers corner, hold it for three waves, and it pays every day',
        () => {
          if (!GANG.spots) GANG.spots = GANG_spots();
          return STY_near(GANG.spots.filter((s) => !s.mine && !s.car));
        },
      ],
      ['Steal a car', 'Any car, any driver. Four stars bring the army', null],
      ['Raid Fort Palmora', 'The army base: tanks, attack helicopters and a fighter jet', () => UI_FORT_GATE],
      ['Frenzies', 'Pick up a spinning red token: so many hits, so little time', () => STY_near(FRZ_left())],
      ['Buy weapons', 'Pistols to rocket launchers at Gulfside Arms', STY_doors('guns')],
    ],
  ],
  [
    'Honest work',
    [
      ['Taxi', 'Get in any yellow taxi', null],
      ['Paramedic', 'Get in an ambulance outside the hospital', STY_doors('hospital')],
      ['Firefighter', 'Take the engine from Fire Station 1', STY_doors('fire')],
      ['Police patrol', 'Get in a police car and hunt suspects down', STY_doors('police')],
      ['Bus driver', 'Get in a city bus', null],
    ],
  ],
  [
    'Money and style',
    [
      ['Tune a car', 'Engine, brakes, armour, neon and paint at Fresh Coat Garage', STY_doors('spray')],
      ['Buy businesses', 'In your phone, under Property', null],
      ['Clothes and hair', 'Fresh Threads, Snip & Style and Shine Jewellers', STY_doors('clothes')],
      ['Adopt a dog', 'At Palm Paws Rescue', () => PLACE.rescue.door],
    ],
  ],
];
