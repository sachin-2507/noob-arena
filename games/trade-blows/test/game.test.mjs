import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTERS, SHOTS, MODES, launch, modeOf } from '../public/js/rules.js';
import { STAGES, ledgeAt, overFloor } from '../public/js/stages.js';
import { body, move, strikes, away, throwBody, Flying, STEP, start } from '../public/js/sim.js';
import { Match } from '../public/js/match.js';
import { Bot } from '../public/js/bot.js';

const still = { x: 0, y: 0 };
const run = (b, i, S, n, t = 0) => {
  for (let k = 0; k < n; k++) move(b, typeof i === 'function' ? i(k) : i, S, t + k * STEP, STEP);
  return b;
};
/** A whole match between bots, as game.js plays it. */
export function play({ mode = 'bout', stage = 0, who = [0, 1, 2, 3], skill = [1, 1, 1, 1], secs = 430 }) {
  const S = STAGES[stage];
  const log = [];
  const P = who.map((w, i) => ({
    seat: i,
    b: body(w),
    d: 0,
    dead: true,
    out: false,
    bot: new Bot(skill[i]),
  }));
  const count = { hits: 0, falls: 0, own: 0, shots: 0, stamps: 0 };
  let id = 1;
  let token = null;
  const m = new Match(
    { mode, stage, seats: who.map((w, i) => ({ seat: i, name: 'b' + i, who: w, bot: 1, team: i % 2 })) },
    (e) => {
      log.push(e);
      const p = P[e.s];
      if (e.t === 'spawn')
        Object.assign(p, { b: body(p.b.who, e.x, e.y, e.x < 0 ? 1 : -1), d: 0, dead: false });
      else if (e.t === 'hurt') {
        count.hits++;
        p.d = e.d;
        throwBody(p.b, e.v, e.a, e.st, 0.05, p.last);
      } else if (e.t === 'fall') {
        count.falls++;
        if (e.by < 0) count.own++;
        Object.assign(p, { dead: true, out: !!e.out });
      } else if (e.t === 'token') {
        token = e.by === undefined ? { x: e.x, y: e.y } : null;
        if (e.by !== undefined) {
          P[e.by].b.stamp = true;
          count.stamps++;
        }
      }
    },
  );
  const friendly = (a, b) => m.friends(a, b);
  const fly = new Flying(S, { hit: (s, p) => m.hit(s.seat, p.seat, '*' + s.kind, s.k, away({ x: s.x, face: Math.sign(s.vx) }, p.b, { ...s.K, at: [] }, s.vx), s.stamp) }); // prettier-ignore
  m.start();
  let t = 0;
  for (let n = 0; n < secs * 60 && !m.over; n++) {
    t += STEP;
    m.tick(t * 1000);
    const up = P.filter((p) => !p.dead);
    for (const p of up) {
      p.last = p.bot.tick(STEP, p, { S, t, bodies: up, friendly, token, shots: fly.list });
      move(p.b, p.last, S, t, STEP, { shot: (k, c, st) => (count.shots++, fly.add(k, p.seat, p.b.x + p.b.face * 0.7, p.b.y + (SHOTS[k].floor ? 0.4 : 1), p.b.face, c, id++, st)) }); // prettier-ignore
      Object.assign(m.S[p.seat], { x: p.b.x, y: p.b.y, dodge: p.b.safe > 0 ? m.now + 20 : 0 });
      assert.ok(Number.isFinite(p.b.x + p.b.y + p.b.vx + p.b.vy), 'a body is somewhere');
      if (token && Math.hypot(token.x - p.b.x, token.y - p.b.y) < 1) m.take(p.seat);
      if (Math.abs(p.b.x) > S.edge.x || p.b.y < S.edge.down || (p.b.y > S.edge.up && p.b.stun > 0))
        m.fall(p.seat);
    }
    for (const p of up) if (!p.dead) strikes(p, up, friendly, (q, x, y, M, mv) => m.hit(p.seat, q.seat, mv.key, mv.charge, away(p.b, q.b, M), mv.stamp)); // prettier-ignore
    fly.step(STEP, t, up, friendly);
  }
  return { log, m, t, count, end: log.find((e) => e.t === 'end') };
}

test('every fighter has every move, and every move is sane', () => {
  assert.equal(FIGHTERS.length, 8);
  for (const F of FIGHTERS)
    for (const k of ['j1', 'j2', 'j3', 'ls', 'ld', 'an', 'as', 'ad', 'hn', 'hs', 'hd', 'up', 'gp']) {
      const M = F.m[k];
      assert.ok(M, `${F.id} ${k}`);
      assert.ok(M.s >= 3 && M.a >= 3 && M.r >= 8 && M.s + M.a + M.r < 70, `${F.id} ${k} timing`);
      assert.ok(M.dmg > 2 && M.dmg < 24 && M.at.length, `${F.id} ${k} force`);
      if (M.shot) assert.ok(SHOTS[M.shot]);
    }
});
test('a hurt fighter flies further, a heavy one less far', () => {
  const kb = FIGHTERS[0].m.hs.kb;
  assert.ok(launch(kb, 120, 100).v > launch(kb, 20, 100).v * 1.6);
  assert.ok(launch(kb, 80, 116).v < launch(kb, 80, 86).v);
  assert.ok(launch(kb, 80, 100, 1).v > launch(kb, 80, 100, 0).v);
});
test('standing, running, jumping and landing on every stage', () => {
  for (const S of STAGES) {
    const b = run(body(1, S.spawn[0], 0.5), still, S, 60);
    assert.ok(b.ground && Math.abs(b.y) < 0.01, S.id);
    const x = b.x;
    run(b, { x: 1, y: 0 }, S, 30);
    assert.ok(b.x > x + 2, 'runs');
    run(b, still, S, 30); // stand still first: on the roofs a running jump ends in the alley
    assert.ok(b.ground && Math.abs(b.vx) < 0.1, 'stops');
    run(b, (k) => ({ x: 0, y: 0, jump: k === 0 }), S, 14);
    assert.ok(b.y > 1.5, 'jumps');
    run(b, still, S, 90);
    assert.ok(b.ground, 'lands');
  }
});
test('you go up through a ledge and stand on it, and down lets go of it', () => {
  const S = STAGES[0];
  const b = run(body(1, -6.4, 0), still, S, 5);
  run(b, (k) => ({ x: 0, y: 0, jump: k === 0 || k === 20 }), S, 90);
  assert.ok(b.ledge && b.y > 3, `on the ledge, y ${b.y}`);
  run(b, { x: 0, y: -1 }, S, 60);
  assert.ok(b.y < 0.1, 'and down');
});
test('a moving ledge carries you', () => {
  const S = STAGES[0];
  const p = S.ledge[2];
  const o = ledgeAt(p, 0, {});
  const b = run(body(1, o.x, o.y + 0.2), still, S, 240);
  const q = ledgeAt(p, 239 * STEP, {});
  assert.ok(b.ledge === p && Math.abs(b.x - q.x) < 0.3, `${b.x} ${q.x}`);
});
test('three jumps, a rise and the wall bring you back', () => {
  const S = STAGES[0];
  const b = body(5, S.solid[0][1] + 5, -2.5);
  const bot = new Bot(2);
  for (let n = 0; n < 240 && !b.ground; n++) move(b, bot.tick(STEP, { seat: 0, b }, { S, t: 0, bodies: [], friendly: () => false, token: null, shots: [] }), S, 0, STEP); // prettier-ignore
  assert.ok(b.ground && overFloor(S, b.x), `back at ${b.x} ${b.y}`);
});
test('a dodge is safe for a moment and then has to rest', () => {
  const S = STAGES[0];
  const b = run(body(1, 0, 0), still, S, 5);
  run(b, { x: 1, y: 0, dodge: true }, S, 1);
  assert.ok(b.safe > 0.1 && b.dash > 0);
  run(b, still, S, 25);
  const x = b.x;
  run(b, (k) => ({ x: 1, y: 0, dodge: k === 0 }), S, 2);
  assert.ok(b.dash <= 0 && b.x - x < 0.4, 'not twice in a row');
});
test('every big and small move hits somebody standing where it reaches, once', () => {
  const S = STAGES[0];
  for (const F of FIGHTERS.keys())
    for (const key of ['j1', 'j3', 'ls', 'ld', 'hn', 'hs', 'hd']) {
      const M = FIGHTERS[F].m[key];
      const a = { seat: 0, b: run(body(F, 0, 0), still, S, 5) };
      const b = { seat: 1, b: run(body(1, M.at[0][0] + (M.go ? 0.5 : 0), 0), still, S, 5) };
      let hits = 0;
      start(a.b, key);
      for (let n = 0; n < 80; n++) {
        move(a.b, still, S, 0, STEP);
        strikes(
          a,
          [a, b],
          () => false,
          () => hits++,
        );
      }
      assert.equal(hits, 1, `${FIGHTERS[F].id} ${key}`);
      assert.equal(a.b.move, null, 'and it ends');
    }
});
test('holding a big move charges it', () => {
  const S = STAGES[0];
  const b = run(body(0, 0, 0), still, S, 5);
  run(b, { x: 0, y: 0, heavy: true, held: true }, S, 1);
  run(b, { x: 0, y: 0, held: true }, S, 50);
  assert.ok(b.move && b.move.charge > 0.8 && !b.move.went);
  run(b, still, S, 60);
  assert.equal(b.move, null);
});
test('the match counts hurt, falls and the one left over', () => {
  const said = [];
  const m = new Match(
    { mode: 'bout', stage: 0, seats: [0, 1].map((i) => ({ seat: i, name: 'x', who: i, team: i })) },
    (e) => said.push(e),
  );
  m.start();
  m.tick(100);
  m.hit(0, 1, 'hs', 0, 0.5);
  assert.equal(said.at(-1).t, 'hurt');
  assert.ok(m.S[1].d > 15);
  for (const bad of [[0, 0, 'hs', 0, 0], [0, 1, 'zz', 0, 0], [0, 9, 'hs', 0, 0], [0, 1, 'hs', NaN, 0], ['0', 1, 'hs', 0, 0], [0, 1, {}, 0, 0]]) m.hit(...bad); // prettier-ignore
  assert.equal(said.filter((e) => e.t === 'hurt').length, 1);
  for (let n = 0; n < 3; n++) {
    m.fall(1);
    m.fall(1);
    m.tick(m.now + 1500);
    m.tick(m.now + 2500);
  }
  assert.ok(m.over);
  assert.equal(said.at(-1).table[0].seat, 0);
  assert.equal(m.S[1].fell, 3);
});
test('partners cannot hurt each other, and nobody is hurt just after coming back', () => {
  const said = [];
  const m = new Match({ mode: 'pairs', stage: 0, seats: [0, 1, 2, 3].map((i) => ({ seat: i, name: 'x', who: i, team: i % 2 })) }, (e) => said.push(e)); // prettier-ignore
  m.start();
  m.hit(0, 2, 'hs', 0, 0.5);
  assert.equal(m.S[2].d, 0);
  m.fall(1);
  m.tick(1500);
  m.hit(0, 1, 'hs', 0, 0.5);
  assert.equal(m.S[1].d, 0);
});
test('bots fight whole matches on every stage and in every mode', () => {
  for (const stage of STAGES.keys())
    for (const mode of MODES) {
      const g = play({
        stage,
        mode: mode.id,
        who: [stage, stage + 1, stage + 2, stage + 4].map((x) => x % 8),
      });
      assert.ok(g.end, `${STAGES[stage].id} ${mode.id} ends`);
      assert.ok(g.count.hits > 20, `${STAGES[stage].id} ${mode.id}: ${g.count.hits} hits`);
      assert.ok(g.count.falls >= 3, `${STAGES[stage].id} ${mode.id}: ${g.count.falls} falls`);
      assert.ok(
        g.count.own <= g.count.falls * 0.4,
        `${STAGES[stage].id} ${mode.id}: ${g.count.own} of ${g.count.falls} fell by themselves`,
      );
    }
});
test('a master beats an apprentice', () => {
  let won = 0;
  for (let n = 0; n < 10; n++) won += play({ stage: n % 4, who: [n % 8, (n + 3) % 8], skill: n % 2 ? [2, 0] : [0, 2] }).end.table[0].seat === (n % 2 ? 0 : 1); // prettier-ignore
  assert.ok(won >= 8, `${won} of 10`);
});
test('modes are found by name', () => {
  assert.equal(modeOf('rush').secs, 120);
  assert.equal(modeOf('nonsense').id, 'bout');
});
