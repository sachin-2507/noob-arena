// The rules, the music's clock and the server, without a browser: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';

const js = new URL('../public/js/', import.meta.url);
const S = await import(new URL('songs.js', js));
const M = await import(new URL('moves.js', js));
const L = await import(new URL('logic.js', js));
const W = await import(new URL('wardrobe.js', js));

test('every song is made of whole bars that say something', () => {
  assert.ok(S.SONGS.length >= 6);
  for (const s of S.SONGS) {
    assert.equal(
      s.bars,
      s.sections.reduce((n, x) => n + x.bars, 0),
      s.id,
    );
    for (const x of s.sections) {
      assert.ok(s.drums[x.drums], `${s.id}: no drums called ${x.drums}`);
      for (const p of x.on) assert.ok(s.parts[p], `${s.id}: no part called ${p}`);
      assert.ok(x.power >= 0 && x.power <= 1);
    }
    for (const [k, p] of Object.entries(s.parts))
      for (const n of p.notes) {
        assert.ok(n.s >= 0 && n.s < p.len, `${s.id} ${k}: a note outside its ${p.len} steps`);
        for (const m of n.n) assert.ok(m > 20 && m < 108, `${s.id} ${k}: note ${m}`);
      }
    for (const d of Object.values(s.drums))
      for (const l of Object.values(d.lanes))
        assert.equal(l.len % 16, 0, `${s.id}: a lane of ${l.len} steps`);
  }
});

test('the clock only goes forward, and back again gives the same moment', () => {
  let was = -1;
  for (let t = S.EPOCH + 5; t < S.EPOCH + S.LOOP_MS * 2.2; t += 777) {
    const a = S.at(t);
    assert.ok(a.count > was, 'the count went back');
    was = a.count;
    assert.ok(Math.abs(S.timeOf(a.count) - t) < 0.01);
  }
});

test('a picked song starts where it should, and its count is never below zero', () => {
  const now = 1800000000000;
  for (let i = 0; i < S.SONGS.length; i++) {
    const e = S.epochFor(i, now + 500);
    assert.ok(S.at(now, e).count > 0);
    const k = S.at(now + 501, e);
    assert.equal(k.i, i);
    assert.equal(k.bar, 0);
    assert.equal(L.cleanEpoch(e, now), e);
    assert.equal(L.cleanEpoch(e, now + 5 * 36e5), e, 'somebody who comes five hours later hears the same');
  }
  for (const bad of [NaN, null, 'x', now + 6e5, 0, Infinity]) assert.equal(L.cleanEpoch(bad, now), S.EPOCH);
});

test('timing: on the beat, a little off, and off', () => {
  assert.equal(L.judge(10.02, 0.6).grade, 'perfect');
  assert.equal(L.judge(10.02, 0.6).start, 10);
  assert.equal(L.judge(9.95, 0.6).start, 10);
  assert.equal(L.judge(10.22, 0.6).grade, 'good');
  assert.equal(L.judge(10.5, 0.6).grade, 'off');
  assert.equal(L.judge(10.5, 0.6).start, 11);
});

test('every move holds a body together at every moment', () => {
  const c = {};
  assert.ok(M.MOVES.length > 40);
  for (let p = 0; p < M.PAGES.length; p++)
    assert.equal(M.MOVES.filter((m) => m.page === p).length, 8, `page ${p}`);
  for (const m of M.MOVES)
    for (const sec of [0.42, 0.6, 0.83])
      for (let t = 0; t <= (m.n || 16); t += 0.05) {
        M.perform(m, t, c, { sec, seed: 0.3, amp: 1 });
        for (const [k, v] of Object.entries(c))
          assert.ok(Number.isFinite(v) && Math.abs(v) < 60, `${m.id} at ${t}: ${k} is ${v}`);
      }
});

test('points: circle, routine, repeats and fire', () => {
  const s = new L.Score();
  const a = s.move('backflip', 'perfect', 0).points;
  const again = s.move('backflip', 'perfect', 4).points;
  assert.ok(again < a);
  const t = new L.Score();
  assert.ok(t.move('backflip', 'perfect', 0, { circle: true }).points > a);
  assert.ok(new L.Score().move('backflip', 'off', 0).points < a);
  let c = 0;
  let caught = false;
  const list = ['toprock', 'backflip', 'wave', 'sideflip', 'robot', 'split'];
  for (let i = 0; i < 30 && !caught; i++) {
    caught = !!t.move(list[i % 6], 'perfect', c).fire;
    t.tick(c + 4, c, true);
    c += 4;
  }
  assert.ok(caught, 'thirty good moves set nobody on fire');
  assert.ok(t.onFire(c));
  t.tick(c + 200, c, false);
  assert.ok(!t.onFire(c + 200) && t.hype <= 30);
});

test('battles: two turns each, one after the other, and bots keep inside theirs', () => {
  assert.equal(L.battleAt(100, 101).phase, 'ready');
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => L.battleAt(100, 104 + i * 16 + 1).who),
    [0, 1, 0, 1],
  );
  assert.equal(L.battleAt(100, 104 + 64).phase, 'over');
  for (let k = 0; k < 200; k++) {
    const turn = L.botTurn(k, (k % 10) / 10);
    assert.ok(turn.length >= 3);
    for (const q of turn) assert.ok(M.MOVE[q.id] && q.at >= 0 && q.at < L.BATTLE.turn);
  }
});

test('the regulars: room for each, the way in and the circle free, the same on every screen', () => {
  const h = L.homes(14);
  assert.equal(h.length, 14);
  for (const [i, a] of h.entries()) {
    assert.ok(Math.hypot(a.x, a.z) > L.RING + 0.4);
    for (const b of h.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.9);
  }
  for (let c = 3; c < 3000; c += 7) {
    const g = L.groove(5, c, S.EPOCH);
    assert.ok(M.MOVE[g.id] && g.start <= c);
    assert.deepEqual(g, L.groove(5, c, S.EPOCH));
    const st = L.starOf(c, 14);
    if (st) for (const q of st.tricks) assert.ok(M.MOVE[q.id] && q.at + (M.MOVE[q.id].n || 4) <= L.SLOT);
  }
});

test('the crowd is half women, half men', () => {
  const all = Array.from({ length: 30 }, (_, i) => W.stranger(i));
  assert.equal(all.filter((l) => W.PARTS.body.list[l.body].v === 'f').length, 15);
  for (const l of all) assert.deepEqual(W.unpack(W.pack(l)), l);
});

test('nothing strange gets in from other players', () => {
  for (const bad of [null, 1, 'x', [], {}, { t: 'zz' }, { t: 'm', i: '__proto__', s: 1 }, { t: 'm', i: 'toprock', s: 'x' }, { t: 'e', e: 99 }, { t: 'r', q: 4, s: 1 }, { t: 'b', k: 'win' }])
    assert.equal(L.clean(bad, 10), null, JSON.stringify(bad)); // prettier-ignore
  assert.equal(
    L.clean({ t: 'm', i: 'toprock', s: 1e9 }, 10).s,
    22,
    'a move that starts next year starts in a moment',
  );
  const hi = L.clean(
    { t: 'hi', n: '<img src=x>  A very long name indeed', l: '%%%', x: 1e9, z: NaN, r: 'q', s: -5 },
    10,
  );
  assert.ok(hi.n.length <= 14 && !/[<>=]/.test(hi.n));
  assert.ok(hi.x <= L.AREA.x1 && hi.z === 0 && hi.r === 0 && hi.s === 0);
  assert.equal(W.pack(W.unpack(hi.l)), hi.l);
  const r = L.clean({ t: 'r', q: { a: 99, b: 2, q: [['backflip', 1], ['nope', 0], ['double', 0], ['spin', 0]] }, s: 11, x: 1, z: 1, r: 0.5 }, 10); // prettier-ignore
  assert.deepEqual(r.q, {
    a: 0,
    b: 2,
    q: [
      ['backflip', 1],
      ['spin', 0],
    ],
  });
  assert.equal(r.r, 0.5);
});

test('flirting: every emote has a move, regulars answer the same on every screen, and nothing odd gets in', () => {
  for (const f of L.FLIRTS) {
    assert.ok(M.MOVE[f.id] && M.MOVE[f.id].n > f.hit, f.id);
    assert.ok(f.name && f.icon && f.told);
  }
  const seen = new Set();
  for (let k = 0; k < L.FLIRTS.length; k++)
    for (let s = 0; s < 400; s++) {
      const a = L.flirtBack(k, s);
      assert.equal(a, L.flirtBack(k, s));
      assert.ok(a === null || L.FLIRTS[a] || (a === 'yes' && L.FLIRTS[k].ask));
      seen.add(a);
    }
  assert.ok(seen.has('yes') && seen.has(5) && seen.has(0));
  assert.equal(L.flirtBack(5, 1), null, 'no is an answer that needs no answer');
  for (const bad of [
    { t: 'f', k: 6, s: 10 },
    { t: 'f', k: 0 },
    { t: 'f', k: 'kiss', s: 10 },
    { t: 'd', k: 'maybe' },
  ])
    assert.equal(L.clean(bad, 10), null, JSON.stringify(bad));
  assert.deepEqual(L.clean({ t: 'f', k: 1, s: 12, g: 5, w: 'p12345678901234', x: 1, z: 2, r: 0 }, 10), { t: 'f', k: 1, s: 12, g: 1, w: 'p12345678901', x: 1, z: 2, r: 0 }); // prettier-ignore
});

test('a dance for two: face to face, together, inside the room', () => {
  const spots = [
    [{ x: 3, z: 1 }, { x: 5, z: 2 }, false],
    [{ x: 9, z: -4 }, { x: 9.4, z: -5 }, false],
    [{ x: 1, z: 1 }, { x: 1, z: 1 }, false],
    [{ x: -4, z: 3 }, { x: -2, z: 4 }, true],
  ];
  for (const [a, b, circle] of spots) {
    const [p, q] = L.duetSpots(a, b, circle);
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    assert.ok(d > 1 && d < 1.5);
    const f = L.facingSpot(p);
    assert.ok(Math.hypot(f.x - q.x, f.z - q.z) < 1e-9, 'both screens agree on the place');
    assert.ok(
      Math.abs(Math.sin(f.r) - Math.sin(q.r)) < 1e-9 && Math.abs(Math.cos(f.r) - Math.cos(q.r)) < 1e-9,
    );
    if (circle) assert.ok(Math.hypot(p.x, p.z) < L.RING);
    for (const s of [p, q])
      assert.ok(s.x > L.AREA.x0 && s.x < L.AREA.x1 && s.z > L.AREA.z0 && s.z < L.AREA.z1);
  }
  const [one, two] = [L.duetParts(false), L.duetParts(true)];
  one.forEach((p, i) => {
    assert.equal(p.at, two[i].at);
    assert.equal(p.id, two[i].id);
    assert.notEqual(p.mirror, two[i].mirror);
    assert.ok(p.at + (M.MOVE[p.id].n || 4) <= (one[i + 1]?.at ?? L.DUET_LEN));
  });
});

test('a routine: its parts follow one another on whole counts', () => {
  const r = L.cleanRoutine({ a: 1, b: 1, q: [['toprock', 0], ['worm', 1], ['backflip', 0], ['stance', 0], ['spin', 0]] }); // prettier-ignore
  assert.equal(r.q.length, L.ROUTINE);
  const { parts, n } = L.routineParts(r);
  parts.forEach((p, i) => {
    assert.ok(Number.isInteger(p.at));
    const end = p.at + (M.MOVE[p.id].n || 4);
    assert.ok(end <= (parts[i + 1]?.at ?? n));
  });
  assert.equal(L.cleanRoutine({ q: [] }), null);
});

test('what the browser remembers is checked on the way in', async () => {
  globalThis.localStorage = {
    getItem: () =>
      '{"name":"A<b>","settings":{"music":9,"quality":"ultra"},"routines":[7],"stats":{"best":"x"}}',
    setItem() {},
  };
  const T = await import(new URL('store.js', js));
  assert.equal(T.save.name, 'Ab');
  assert.equal(T.save.settings.music, 1);
  assert.equal(T.save.settings.quality, 'auto');
  assert.equal(T.save.stats.best, 0);
  assert.equal(T.save.routines.length, T.SLOTS);
  assert.equal(T.save.routines[0], null);
  assert.deepEqual(T.clean(null).look.length, W.KEYS.length);
});
