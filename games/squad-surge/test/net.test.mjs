// NET module tests: protocol encode/decode, logic helpers, the stored profile, and the local net.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/js/protocol.js';
import {
  newCode,
  cleanCode,
  validCode,
  cleanName,
  fmtTime,
  xpForMission,
  levelFromXp,
  xpForLevel,
  heroLevelPerks,
  MAX_LEVEL,
} from '../public/js/logic.js';
import { HERO_IDS, MISSIONS } from '../public/js/data.js';
import { rng } from '../public/js/vec.js';

// in-memory localStorage for store.js
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const store = await import('../public/js/store.js');
const { createLocalNet } = await import('../public/js/net.js');

const roundTrip = (m, to) => P.unpack(P.pack(m, to));

test('every SPEC message survives encode → JSON → decode', () => {
  const lobby = P.lobbyMsg(
    [
      { id: 'p1a2b3c4', name: 'Ana', heroId: 'volt', ready: true },
      { id: 'p9f8e7d6', name: 'Ben', heroId: null, ready: false },
    ],
    'blackout',
    false,
  );
  assert.deepEqual(roundTrip(lobby), lobby);
  assert.deepEqual(roundTrip(P.pickMsg('gravia')), { t: 'pick', heroId: 'gravia' });
  assert.deepEqual(roundTrip(P.readyMsg(true)), { t: 'ready', on: true });
  const start = P.startMsg({
    missionId: 'titanfall',
    seed: 123456789,
    slots: [
      { id: 'p1a2b3c4', heroId: 'volt', name: 'Ana' },
      { id: null, heroId: 'bulwark', name: 'Bulwark', botId: 'bot1' },
    ],
    time: 1734300000123,
  });
  assert.deepEqual(roundTrip(start), start);
  const h = P.heroMsg(['p1', 1.23456, 0, -5.5, 0.3, 220, 0, 'run', 0.25]);
  assert.deepEqual(roundTrip(h), { t: 'h', s: ['p1', 1.235, 0, -5.5, 0.3, 220, 0, 'run', 0.25] });
  const snap = P.snapMsg({ t: 12.3456, e: [[3, 'trooper', 1.5, 0, 2.25, 0.1, 110]] });
  assert.deepEqual(roundTrip(snap).s.e, snap.s.e);
  const hit = P.hitMsg({
    type: 'hit',
    enemyId: 'e12',
    dmg: 26,
    knock: { x: 1.234, y: 2, z: -3 },
    stun: 1.2,
    by: 'volt',
    power: 'shockFist',
  });
  assert.deepEqual(roundTrip(hit), { ...hit, knock: { x: 1.23, y: 2, z: -3 } });
  const ev = P.evMsg([
    { type: 'death', id: 7, enemyType: 'drone', pos: { x: 1, y: 6, z: 2 }, by: 'gravia' },
    { type: 'dmgHero', heroId: 'p1', dmg: 9, knock: { x: 0, y: 0, z: 1 }, from: 'drone' },
    { type: 'explode', pos: { x: 3, y: 0, z: 4 }, radius: 5, kind: 'bomber' },
  ]);
  assert.deepEqual(roundTrip(ev), ev);
  const fx = P.fxMsg({
    kind: 'voltChain',
    by: 'volt',
    pos: { x: 0, y: 1, z: 0 },
    to: { x: 5, y: 1, z: 5 },
    targets: [3, 7, 9],
    power: 'chainBolt',
  });
  assert.deepEqual(roundTrip(fx), fx);
  const ally = P.allyMsg({ heroId: 'p2', kind: 'heal', amount: 40, by: 'bulwark' });
  assert.deepEqual(roundTrip(ally), ally);
  const end = P.endMsg({ won: true, stars: 3, time: 201.37, stats: { p1: { dmg: 4000, kills: 31 } } });
  assert.deepEqual(roundTrip(end), { t: 'end', won: true, stars: 3, time: 201.4, stats: end.stats });
  assert.deepEqual(roundTrip(P.chatMsg('Go!')), { t: 'chat', text: 'Go!' });
  assert.deepEqual(roundTrip(P.reqMsg('start')), { t: 'req', what: 'start' });
});

test('the wire form is compact', () => {
  const ev = P.evMsg([
    { type: 'shot', kind: 'plasma', pos: { x: 1.23456, y: 2, z: 3 }, vel: { x: 30, y: 0, z: 1 } },
  ]);
  const s = P.pack(ev);
  assert.ok(s.includes('"pos":[1.23,2,3]'), s);
  assert.ok(P.wireSize(P.pickMsg('volt')) < 30);
  // a snapshot of floats shrinks
  const r = rng(3);
  const big = {
    e: Array.from({ length: 40 }, (_, i) => [i, 'trooper', r() * 400, r(), r() * 400, r() * 6, 110]),
  };
  assert.ok(P.wireSize(P.snapMsg(big)) < JSON.stringify(big).length * 0.6);
});

test('`to` goes first on the wire and is stripped on arrival', () => {
  const s = P.pack(P.pickMsg('morph'), 'p1234567');
  assert.ok(s.startsWith('{"to":"p1234567"'));
  assert.deepEqual(P.unpack(s), { t: 'pick', heroId: 'morph' });
});

test('decode rejects or repairs bad input from other players', () => {
  assert.equal(P.decode(null), null);
  assert.equal(P.decode('x'), null);
  assert.equal(P.decode({}), null);
  assert.equal(P.unpack('not json'), null);
  assert.equal(P.decode({ t: 'pick', h: 'batman' }), null); // unknown hero
  assert.equal(P.decode({ t: 'start', sl: [] }), null);
  assert.equal(P.decode({ t: 'chat', x: '   ' }), null);
  const lob = P.decode({
    t: 'lobby',
    p: [['p1', 'A<img>', 'volt', 1], ['bad id!', 'B', 'volt', 0], 'junk', ['p2', '', 'nobody', 0]],
    m: 'nope',
    i: 0,
  });
  assert.deepEqual(lob.players, [
    { id: 'p1', name: 'Aimg', heroId: 'volt', ready: true },
    { id: 'p2', name: 'Hero', heroId: null, ready: false },
  ]);
  assert.equal(lob.missionId, MISSIONS[0].id);
  const hit = P.decode({
    t: 'hit',
    e: { type: 'hit', dmg: 1e9, stun: -4, knock: [NaN, 0, 0], __proto__x: 1 },
  });
  assert.equal(hit.dmg, 5000);
  assert.equal(hit.stun, 0);
  assert.ok(Array.isArray(hit.knock) && hit.knock[0] === 0, 'non-finite numbers become 0, not vectors');
  const chat = P.decode({ t: 'chat', x: 'x'.repeat(500) + '\u0000' });
  assert.equal(chat.text.length, 40);
  // deep junk does not blow the stack
  let deep = {};
  for (let i = 0; i < 1000; i++) deep = { a: deep };
  assert.doesNotThrow(() => P.decode({ t: 'fx', e: deep }));
  // unknown message types pass through (the integrator may add its own)
  assert.deepEqual(P.decode({ t: 'custom', a: 1 }), { t: 'custom', a: 1 });
});

test('vector keys convert only where they are vectors', () => {
  const e = P.unpackEvent(
    P.packEvent({ type: 'dmgHero', from: 'drone', ids: [1, 2, 3], dir: { x: 0, y: 1, z: 0 } }),
  );
  assert.deepEqual(e, { type: 'dmgHero', from: 'drone', ids: [1, 2, 3], dir: { x: 0, y: 1, z: 0 } });
  const l = P.unpackEvent(
    P.packEvent({
      type: 'fx',
      points: [
        { x: 1, y: 2, z: 3 },
        { x: 4, y: 5, z: 6 },
      ],
    }),
  );
  assert.deepEqual(l.points, [
    { x: 1, y: 2, z: 3 },
    { x: 4, y: 5, z: 6 },
  ]);
});

test('room codes and names', () => {
  const r = rng(42);
  for (let i = 0; i < 200; i++) {
    const c = newCode(r);
    assert.match(c, /^[A-Z2-9]{5}$/);
    assert.doesNotMatch(c, /[01OIL]/);
    assert.ok(validCode(c));
  }
  assert.equal(cleanCode(' ab-c d9 '), 'ABCD9');
  assert.equal(cleanCode(null), '');
  assert.ok(!validCode('AB'));
  assert.equal(cleanName('  Ana   <b>Maria</b>  '), 'Ana bMariab');
  assert.equal(cleanName('ÉlodieÉlodieÉlodie'), 'ÉlodieÉlodieÉl');
  assert.equal(cleanName(undefined), '');
});

test('fmtTime', () => {
  assert.equal(fmtTime(0), '0:00');
  assert.equal(fmtTime(83.9), '1:23');
  assert.equal(fmtTime(3725), '1:02:05');
  assert.equal(fmtTime(83.46, true), '1:23.4');
  assert.equal(fmtTime(5.05, true), '0:05.0');
  assert.equal(fmtTime(NaN), '0:00');
  assert.equal(fmtTime(-3), '0:00');
});

test('levels: monotonic curve, round trip, capped', () => {
  for (let l = 1; l < MAX_LEVEL; l++) assert.ok(xpForLevel(l + 1) > xpForLevel(l));
  assert.equal(levelFromXp(0).level, 1);
  assert.equal(levelFromXp(-50).level, 1);
  assert.equal(levelFromXp(NaN).level, 1);
  for (let l = 1; l <= MAX_LEVEL; l++) {
    assert.equal(levelFromXp(xpForLevel(l)).level, l);
    if (l > 1) assert.equal(levelFromXp(xpForLevel(l) - 1).level, l - 1);
  }
  const top = levelFromXp(1e9);
  assert.equal(top.level, MAX_LEVEL);
  assert.ok(top.max && top.frac === 1);
  const mid = levelFromXp(xpForLevel(5) + 10);
  assert.equal(mid.into, 10);
  assert.ok(mid.frac > 0 && mid.frac < 1);
});

test('mission XP rewards winning, stars, speed and teamwork', () => {
  const base = { missionId: 'nightfall', won: true, stars: 1, time: 400, stats: { dmg: 0, kills: 0 } };
  const win = xpForMission(base);
  const lose = xpForMission({ ...base, won: false });
  assert.ok(win > lose && lose >= 10);
  assert.ok(xpForMission({ ...base, stars: 3 }) > win);
  assert.ok(xpForMission({ ...base, time: 100 }) > win);
  assert.ok(xpForMission({ ...base, stats: { dmg: 4000, kills: 30, revives: 3 } }) > win);
  assert.ok(
    xpForMission({ missionId: 'titanfall', won: true }) > xpForMission({ missionId: 'nightfall', won: true }),
  );
  assert.ok(Number.isInteger(xpForMission({})));
  // about two wins per early level
  const twoWins = xpForMission({
    missionId: 'nightfall',
    won: true,
    stars: 2,
    time: 300,
    stats: { dmg: 3000, kills: 25 },
  });
  assert.ok(twoWins * 2 >= xpForLevel(2) && twoWins < xpForLevel(3));
});

test('hero perks grow gently with level', () => {
  const a = heroLevelPerks(1);
  const b = heroLevelPerks(MAX_LEVEL);
  assert.deepEqual([a.hp, a.dmg, a.cd, a.ult, a.trim], [1, 1, 1, 1, 0]);
  assert.ok(b.hp > 1.1 && b.hp <= 1.2 && b.dmg > 1 && b.dmg <= 1.15 && b.cd < 1 && b.cd >= 0.85);
  assert.equal(b.trim, 3);
  assert.equal(heroLevelPerks(99).level, MAX_LEVEL);
  assert.equal(heroLevelPerks('x').level, 1);
  assert.equal(heroLevelPerks(10).rank, 'Vanguard');
});

test('store: defaults, repair of broken saves, update, identity', () => {
  mem.clear();
  const p = store.load();
  assert.equal(p.heroId, HERO_IDS[0]);
  assert.deepEqual(p.settings, { ...store.DEFAULT_SETTINGS });
  for (const id of HERO_IDS) assert.equal(p.xp[id], 0);

  mem.set(
    store.KEY,
    JSON.stringify({
      name: 'Zed<>',
      heroId: 'nobody',
      xp: { volt: 500, gravia: -3, morph: 'lots' },
      stars: { nightfall: 7, ghost: 2 },
      settings: { quality: 'ultra', sens: 99, master: 0.3, invertY: 'yes', music: null },
    }),
  );
  const settingsRef = store.get().settings;
  const q = store.load();
  assert.equal(q, p, 'load keeps the live profile object');
  assert.equal(q.settings, settingsRef, 'and the settings object');
  assert.equal(q.name, 'Zed');
  assert.equal(q.heroId, HERO_IDS[0]);
  assert.deepEqual([q.xp.volt, q.xp.gravia, q.xp.morph, q.xp.bulwark], [500, 0, 0, 0]);
  assert.equal(q.stars.nightfall, 3);
  assert.ok(!('ghost' in q.stars));
  assert.deepEqual(q.settings, { ...store.DEFAULT_SETTINGS, sens: 3, master: 0.3 });

  mem.set(store.KEY, '{broken json');
  assert.equal(store.load().heroId, HERO_IDS[0]);

  let seen = 0;
  const off = store.onChange(() => seen++);
  store.update((s) => {
    s.name = 'Kai';
    s.settings.music = 0.25;
    s.heroId = 'morph';
  });
  off();
  assert.equal(seen, 1);
  const saved = JSON.parse(mem.get(store.KEY));
  assert.equal(saved.name, 'Kai');
  assert.equal(saved.settings.music, 0.25);
  assert.equal(saved.v, 1);
  assert.equal(store.store.settings, settingsRef);

  assert.equal(store.addXp('volt', 120), 120);
  assert.equal(store.addXp('volt', 30.7), 150);
  assert.equal(store.recordStars('blackout', 2), true);
  assert.equal(store.recordStars('blackout', 1), false);
  assert.equal(store.get().stars.blackout, 2);
  store.reset();
  assert.equal(store.get().xp.volt, 0);
  assert.equal(store.get().settings, settingsRef);
});

test('store survives a storage that throws', async () => {
  const saved = globalThis.localStorage;
  globalThis.localStorage = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
    removeItem() {},
  };
  assert.doesNotThrow(() => store.load());
  assert.equal(store.save(), false);
  assert.doesNotThrow(() => store.update((p) => (p.name = 'X')));
  globalThis.localStorage = saved;
});

test('local net: solo host, loopback to self, broadcasts go nowhere', async () => {
  const net = createLocalNet();
  const got = [];
  net.on('status', (s) => got.push('status:' + s));
  net.on('welcome', (m) => got.push('welcome:' + m.peers.length));
  net.on('host', (h) => got.push('host:' + h.isHost));
  net.on('hit', (m, from) => got.push(`hit:${m.dmg}:${from === net.id}`));
  net.on('chat', () => got.push('chat'));
  net.connect('SOLO', 'Me');
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(net.isHost && net.status === 'online');
  net.toHost(P.hitMsg({ type: 'hit', enemyId: 1, dmg: 12.345 }));
  net.send(P.chatMsg('Go!'));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(got, ['status:online', 'welcome:1', 'host:true', 'hit:12.35:true']);
  net.close();
  assert.equal(net.status, 'offline');
  assert.ok(!net.isHost);
});

test('Play again online: a lobby message can send results screens back to the room', () => {
  const players = [{ id: 'p1a2b3c4', name: 'Ana', heroId: 'volt', ready: false }];
  assert.equal(roundTrip(P.lobbyMsg(players, 'blackout', false, true)).regroup, true);
  assert.equal(roundTrip(P.lobbyMsg(players, 'blackout', false)).regroup, undefined);
});
