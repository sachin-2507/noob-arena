import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, mapAt } from '../public/js/maps.js';
import { GUNS, GUN, LOOT, MODES, HP, TNT, WHO } from '../public/js/rules.js';
import { body, move, muzzle, Shots, blast, STEP, BODY } from '../public/js/sim.js';
import { Bot, route } from '../public/js/bot.js';
import { Match, WAVE_SEATS } from '../public/js/match.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test('every map: spawns, items, wagons and the gold stand on a floor with room for a body', () => {
  MAPS.forEach((_, i) => {
    const M = mapAt(i);
    const spots = [...M.spawn, ...M.items, ...M.home, M.gold];
    assert.ok(M.spawn.length >= 14, `${M.id}: ${M.spawn.length} spawns`);
    for (const p of spots) {
      assert.ok(M.at(p.x, p.y + 0.9) > 0.3, `${M.id}: ${p.x.toFixed(1)},${p.y.toFixed(1)} is in the rock`);
      assert.ok(p.y > 0.7, `${M.id}: ${p.x},${p.y} fell out of the world`);
      const b = body(p.x, p.y + 0.05);
      for (let t = 0; t < 40; t++) move(b, { x: 0, y: 0 }, M, STEP);
      assert.ok(b.ground, `${M.id}: nobody can stand at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      assert.ok(
        Math.hypot(b.x - p.x, b.y - p.y) < 0.7,
        `${M.id}: slides away from ${p.x.toFixed(1)},${p.y.toFixed(1)}`,
      );
    }
  });
});

test('every map: there is a way from everywhere to everywhere', () => {
  MAPS.forEach((_, i) => {
    const M = mapAt(i);
    const all = [...M.spawn, ...M.items, ...M.home, M.gold];
    for (const p of all)
      assert.ok(
        route(M, M.gold.x, M.gold.y, p.x, p.y),
        `${M.id}: no way to ${p.x.toFixed(1)},${p.y.toFixed(1)}`,
      );
  });
});

test('nobody ends up inside the rock, whatever they do', () => {
  const r = seeded(7);
  MAPS.forEach((_, i) => {
    const M = mapAt(i);
    for (let n = 0; n < 24; n++) {
      const p = M.spawn[n % M.spawn.length];
      const b = body(p.x, p.y);
      let inp = { x: 0, y: 0 };
      for (let t = 0; t < 900; t++) {
        if (t % 23 === 0) inp = { x: r() * 2 - 1, y: r() * 2 - 1, jet: r() < 0.4, a: r() * 6 };
        if (t % 170 === 0) [b.vx, b.vy] = [r() * 50 - 25, r() * 40 - 15];
        move(b, inp, M, STEP);
        const d = M.at(b.x, b.y + BODY.low);
        assert.ok(d > 0.02, `${M.id}: ${b.x.toFixed(2)},${b.y.toFixed(2)} is ${d.toFixed(2)} deep`);
        assert.ok(Number.isFinite(b.x + b.y + b.vx + b.vy + b.fuel));
      }
    }
  });
});

test('the pack lifts you, runs dry and fills up again', () => {
  const M = mapAt(0);
  const p = M.home[0];
  const b = body(p.x, p.y);
  for (let t = 0; t < 10; t++) move(b, { x: 0, y: 0 }, M, STEP);
  const y0 = b.y;
  for (let t = 0; t < 60; t++) move(b, { x: 0, y: 1 }, M, STEP);
  assert.ok(b.y > y0 + 3, `only ${b.y - y0} m up`);
  for (let t = 0; t < 400; t++) move(b, { x: 0, y: 1 }, M, STEP);
  assert.ok(b.fuel < 30);
  for (let t = 0; t < 400; t++) move(b, { x: 0, y: 0 }, M, STEP);
  assert.equal(b.fuel, 100);
  assert.ok(b.ground);
});

test('a shot hits who is in front of it, never through rock, and a blast stays on its side', () => {
  const M = mapAt(0);
  const hits = [];
  const S = new Shots(M, {
    hit: (s, p, x, y, h, d) => hits.push([p.seat, d]),
    wall: () => hits.push('wall'),
    boom: () => {},
  });
  const a = { seat: 0, b: body(28, M.floor(28, 15)) };
  const b = { seat: 1, b: body(31, M.floor(31, 15)) };
  a.b.a = Math.atan2(b.b.y - a.b.y - 0.2, 3);
  const m = muzzle(a.b);
  S.fire(0, GUN.sixgun, m.x, m.y, a.b.a, 5);
  for (let t = 0; t < 30; t++) S.step(STEP, [a, b], () => false);
  assert.deepEqual(hits, [[1, GUNS[GUN.sixgun].dmg]]);
  hits.length = 0;
  S.fire(0, GUN.lever, m.x, m.y, -Math.PI / 2, 5);
  for (let t = 0; t < 60; t++) S.step(STEP, [a, b], () => false);
  assert.deepEqual(hits, ['wall']);
  assert.ok(blast(M, b.b.x + 1, b.b.y + 0.3, TNT.blast, b.b) > 0.6);
  const deep = body(46, 2.4);
  assert.equal(blast(M, 46, M.floor(46, 14) + 0.1, 30, deep), 0, 'a blast went through the ground');
});

/** A whole match with bots only, as the game plays it, as fast as it goes. */
export function play(mode, map, n, secs, skill = 1, seed = 3) {
  const teams = MODES.find((m) => m.id === mode).teams;
  const hold = mode === 'holdout';
  const seats = Array.from({ length: hold ? n + WAVE_SEATS : n }, (_, i) => ({ seat: i, name: 'b' + i, who: i % WHO.length, bot: skill, team: hold ? (i < n ? 0 : 1) : teams ? i % 2 : i })); // prettier-ignore
  const log = { deaths: 0, items: 0, banks: 0, waves: 0, end: null, by: {} };
  const M = mapAt(map);
  const P = seats.map((s) => ({
    seat: s.seat,
    b: body(),
    dead: true,
    hp: HP,
    vest: 0,
    guns: [],
    cur: 0,
    tnt: 0,
    cool: 0,
    load: 0,
    bot: new Bot(hold && s.team === 1 ? 0 : skill),
  }));
  let items = [];
  let gold = null;
  const match = new Match({ mode, map, seats }, (m) => {
    const p = P[m.s];
    if (m.t === 'spawn') Object.assign(p, { b: body(m.x, m.y), dead: false, hp: m.hp, vest: 0, guns: [{ g: GUN.sixgun, mag: 6, spare: 48 }], cur: 0, tnt: TNT.start }); // prettier-ignore
    else if (m.t === 'hp') Object.assign(p, { hp: m.hp, vest: m.v });
    else if (m.t === 'die') {
      p.dead = true;
      log.deaths++;
      log.by[m.g] = (log.by[m.g] || 0) + 1;
    } else if (m.t === 'item') {
      items[m.i] = m.what;
      if (m.by !== undefined) {
        log.items++;
        const q = P[m.by];
        if (m.got < 100) {
          const g = { g: m.got, mag: GUNS[m.got].mag, spare: GUNS[m.got].spare };
          if (q.guns.length < 2) q.guns.push(g);
          else q.guns[q.cur] = g;
        } else if (m.got === 102) q.tnt = Math.min(TNT.max, q.tnt + 2);
      }
    } else if (m.t === 'gold') {
      gold = { x: m.x, y: m.y, by: m.by };
      if (m.bank !== undefined) log.banks++;
    } else if (m.t === 'wave') log.waves = m.n;
    else if (m.t === 'end') log.end = m;
  }, seeded(seed)); // prettier-ignore
  items = match.items.map((p) => p.what);
  gold = match.gold && { ...match.gold };
  match.start();
  const friendly = (a, b) => match.friends(a, b);
  const bang = (seat, x, y, r, dmg, g) => {
    for (const p of P) {
      if (p.dead) continue;
      const k = blast(M, x, y, r, p.b);
      if (k) match.hit(seat, p.seat, dmg * k * (p.seat === seat ? 0.6 : 1), g, false, 0, 4);
    }
  };
  const S = new Shots(M, {
    hit: (s, p, x, y, h, d) => match.hit(s.seat, p.seat, d * (h ? 1.6 : 1), s.g, h),
    wall() {},
    boom: (s, x, y) =>
      s.G ? bang(s.seat, x, y, s.G.blast, s.G.dmg, s.g) : bang(s.seat, x, y, TNT.blast, TNT.dmg, 98),
  });
  let seedN = 1;
  let still = 0;
  let moved = 0;
  for (let t = 0; t < secs * 60 && !match.over; t++) {
    match.tick((t * 1000) / 60);
    for (const p of P) {
      if (p.dead) continue;
      const w = { M, bodies: P, friendly, items, gold, home: M.home[seats[p.seat].team % 2], tnt: S.tnt };
      const o = p.bot.tick(STEP, p, w);
      const x0 = p.b.x;
      const y0 = p.b.y;
      move(p.b, o, M, STEP, GUNS[p.guns[p.cur].g].heavy);
      Math.hypot(p.b.x - x0, p.b.y - y0) > 0.004 ? moved++ : still++;
      const q = match.S[p.seat];
      [q.x, q.y] = [p.b.x, p.b.y];
      if (o.swap >= 0 && p.guns[o.swap]) p.cur = o.swap;
      const gun = p.guns[p.cur];
      const G = GUNS[gun.g];
      p.cool -= STEP;
      if (p.load > 0 && (p.load -= STEP) <= 0) {
        const n = Math.min(gun.spare, G.mag - gun.mag);
        gun.mag += n;
        gun.spare -= n;
        if (!gun.spare && !gun.mag) gun.spare = G.spare;
      }
      if (o.reload && p.load <= 0 && gun.mag < G.mag) p.load = G.reload;
      if (o.fire && p.cool <= 0 && p.load <= 0 && gun.mag > 0) {
        gun.mag--;
        p.cool = 1 / G.rate;
        const m = muzzle(p.b);
        if (G.kind !== 'arc' && M.clear(p.b.x, p.b.y + 1.2, m.x, m.y))
          S.fire(p.seat, gun.g, m.x, m.y, p.b.a, seedN++);
      }
      if (o.toss && p.tnt > 0) {
        p.tnt--;
        S.toss(
          p.seat,
          p.b.x,
          p.b.y + 1.3,
          Math.cos(o.toss.a) * o.toss.v,
          Math.sin(o.toss.a) * o.toss.v,
          seedN++,
        );
      }
      M.items.forEach((it, i) => items[i] !== null && Math.hypot(it.x - p.b.x, it.y - p.b.y) < 1.1 && (items[i] >= 100 || !p.guns.some((g) => g.g === items[i])) && match.take(p.seat, i)); // prettier-ignore
      if (gold) {
        if (gold.by < 0 && Math.hypot(gold.x - p.b.x, gold.y - p.b.y) < 1.3) match.doGold(p.seat, 'grab');
        else if (gold.by === p.seat && Math.hypot(w.home.x - p.b.x, w.home.y - p.b.y) < 2)
          match.doGold(p.seat, 'bank');
      }
    }
    S.step(STEP, P, friendly);
  }
  return { ...log, idle: still / (still + moved), match };
}

for (const [i, m] of MAPS.entries())
  test(`bots fight on ${m.name}`, () => {
    const r = play('shootout', i, 6, 75, 1, 11 + i);
    assert.ok(r.deaths >= 6, `only ${r.deaths} takedowns in 75 s`);
    assert.ok(r.items >= 8, `only ${r.items} things picked up`);
    assert.ok(r.idle < 0.45, `bots stand still ${Math.round(r.idle * 100)}% of the time`);
  });
for (const [i, m] of MAPS.entries())
  test(`bots bring gold home on ${m.name}`, () => {
    const r = play('gold', i, 6, 240, 1, 5 + i);
    assert.ok(r.banks >= 1, `${r.banks} bags in 240 s`);
  });
test('Holdout gets through waves and ends when the posse is down', () => {
  const r = play('holdout', 0, 2, 420, 2);
  assert.ok(r.waves >= 2, `reached wave ${r.waves}`);
});
test('first to the goal ends it, and a bad message changes nothing', () => {
  const said = [];
  const m = new Match(
    {
      mode: 'shootout',
      map: 0,
      seats: [
        { seat: 0, team: 0 },
        { seat: 1, team: 1 },
      ],
    },
    (x) => said.push(x),
  );
  m.start();
  m.tick(5000);
  for (const bad of [[0, 9, 10, 1], [0, 1, NaN, 1], [0, 1, -5, 1], [0, 1, '9', 1]]) m.hit(...bad); // prettier-ignore
  m.take(0, 99);
  m.take('x', 1);
  m.doGold(0, 'grab');
  assert.equal(m.S[1].hp, HP);
  for (let k = 0; k < 20; k++) {
    m.S[1].safe = 0;
    m.hit(0, 1, 150, GUN.longtom);
    assert.equal(m.S[0].kills, k + 1);
    if (k < 19) m.tick(m.now + 3000);
  }
  assert.ok(m.over);
  assert.equal(said.at(-1).table[0].seat, 0);
});
test('every gun that lies about is a real one', () => {
  for (const [g, w] of LOOT) assert.ok(GUNS[g] && w > 0);
});
