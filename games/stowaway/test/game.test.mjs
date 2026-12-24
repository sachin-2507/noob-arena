// The ship, the rules, the bots and the voice codec, without a browser: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';

const js = new URL('../public/js/', import.meta.url);
const S = await import(new URL('ship.js', js));
const { Sim, KILL_REACH, REPORT_REACH, HEAR } = await import(new URL('sim.js', js));
const { Nav } = await import(new URL('nav.js', js));
const { encode, decode, FRAME, RATE } = await import(new URL('adpcm.js', js));
const nav = new Nav(S.makeWorld(), S.SEATS[0]);

/** Chance that is the same on every run. */
const chance = (seed) => {
  let a = seed * 7919;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** A ship with this many people on it and no bots; got[id] is everything each of them was told. */
function ship(people, o = {}) {
  const got = {};
  const send = (ids, m) => ids.forEach((id) => (got[id] ||= []).push(JSON.parse(JSON.stringify(m))));
  const sim = new Sim({ send, rnd: chance(o.seed || 5), world: S.makeWorld(), nav, now: 1000, open: o.open, cfg: { bots: 0, ...o.cfg } }); // prettier-ignore
  for (let i = 0; i < people; i++) assert.ok(sim.join(`h${i}`, `Hand ${i}`, {}, `key${i}`));
  const run = (ms) => {
    for (let t = 0; t < ms; t += 100) sim.tick(sim.now + 100);
  };
  return { sim, got, run };
}
/** The same, with a round under way and everybody's roles known to the test. */
function round(people, o) {
  const s = ship(people, o);
  assert.ok(s.sim.start(), 'the round did not start');
  while (s.sim.phase !== 'play') s.run(100);
  s.stows = s.sim.list.filter((p) => p.role === 'stow');
  s.crew = s.sim.list.filter((p) => p.role !== 'stow');
  // well apart, so that nobody is near anybody by chance
  s.sim.list.forEach((p, i) => Object.assign(p, { x: -44 + i * 5, y: 0, z: 0 }));
  return s;
}
const put = (p, x, y, z) => Object.assign(p, { x, y, z });

test('everything on the ship can be walked to', () => {
  const f = nav.field(nav.at(S.SEATS[0].x, S.SEATS[0].y, S.SEATS[0].z));
  const there = (what, x, y, z) => {
    const n = nav.at(x, y, z, 2);
    assert.ok(n >= 0 && f[n] < 65535, `${what} cannot be reached`);
  };
  const room = (p) => S.PLACES[S.whereAt(p.sx ?? p.x, p.y, p.sz ?? p.z)]?.id;
  for (const s of S.STATIONS) {
    there(s.id, s.sx, s.y, s.sz);
    assert.equal(room(s), s.room, s.id);
  }
  for (const d of S.DUCTS) {
    there(`duct ${d.i}`, d.x, d.y, d.z);
    assert.equal(room(d), d.room, `duct ${d.i}`);
  }
  for (const d of S.DOORS) there(`door ${d.i}`, d.x, d.y, d.z);
  assert.ok(S.SEATS.length >= 30, 'thirty people need thirty places at the table');
  S.SEATS.forEach((s, i) => there(`seat ${i}`, s.x, s.y, s.z));
});

test('rounds of bots end, for six as for thirty, and nobody gets stuck', () => {
  for (const [n, seed] of [
    [6, 1],
    [12, 2],
    [20, 3],
    [30, 4],
  ]) {
    // prettier-ignore
    const sim = new Sim({ send() {}, rnd: chance(seed), world: S.makeWorld(), nav, now: 1000, cfg: { bots: Math.min(29, n) } }); // prettier-ignore
    if (n === 30) sim.join('watcher', 'Watcher', {}, 'k');
    assert.equal(sim.list.length, n);
    assert.ok(sim.start());
    const still = new Map();
    while (sim.phase !== 'end' && sim.now < 45 * 60000) {
      sim.tick(sim.now + 100);
      if (sim.now % 1000 || sim.phase !== 'play') continue;
      for (const p of sim.list) {
        if (!p.bot || !p.alive || p.b.goal < 0) {
          still.delete(p.i);
          continue;
        }
        const w = still.get(p.i);
        if (!w || Math.hypot(w.x - p.x, w.z - p.z) > 0.3) still.set(p.i, { x: p.x, z: p.z, n: 0 });
        else
          assert.ok(
            ++w.n < 20,
            `${p.name} is stuck at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`,
          );
      }
    }
    assert.equal(sim.phase, 'end', `${n} players never finished`);
  }
});

test('the crew is never told who the stowaways are', () => {
  const { sim, got, stows, crew, run } = round(12, { cfg: { kill: 60 } });
  run(3000);
  const secret = new Set(stows.map((p) => p.i));
  assert.ok(stows.length >= 1);
  for (const p of crew) {
    for (const m of got[p.id]) {
      if (m.t === 'role') assert.deepEqual(m.mates, [], 'a crew member was told of the stowaways');
      // roles are only ever in your own 'role', and at the end
      // (the captain's settings name the special roles, but not who has them)
      if (m.t !== 'role') assert.ok(!/"role|"stow|castaway|engineer|doctor/.test(JSON.stringify({ ...m, cfg: 0 })), `${m.t} gives a role away`); // prettier-ignore
    }
  }
  for (const p of stows) {
    const last = got[p.id].filter((m) => m.t === 'role').pop();
    assert.deepEqual(new Set(last.mates), secret);
  }
  assert.equal(sim.phase, 'play');
});

test('the living see neither ghosts nor who is in a duct, nor people far away', () => {
  const { sim, got, stows, crew, run } = round(10);
  const [a, ghost, far] = crew;
  put(a, 0, 0, 0);
  put(ghost, 2, 0, 0);
  ghost.alive = false;
  put(far, -46, 0, 0);
  const d = S.DUCTS.find((q) => q.y === 0);
  put(stows[0], d.x, d.y, d.z);
  put(a, d.x + 3, d.y, d.z);
  sim.message(stows[0].id, { t: 'duct', a: 'in', i: d.i });
  assert.equal(stows[0].duct, d.i);
  put(far, d.x > 0 ? -46 : 46, 0, 0);
  run(300);
  const seen = got[a.id].filter((m) => m.t === 's').pop().p.map((r) => r[0]); // prettier-ignore
  assert.ok(!seen.includes(ghost.i), 'a ghost was seen');
  assert.ok(!seen.includes(stows[0].i), 'someone in a duct was seen');
  assert.ok(!seen.includes(far.i), 'someone at the far end was sent');
});

test('killing needs the role, the reach, the wait and a clear line', () => {
  const { sim, stows, crew } = round(12, { cfg: { kill: 20 } });
  const [k, mate] = stows;
  const [v, w] = crew;
  const kill = (p, q) => sim.message(p.id, { t: 'kill', v: q.i });
  put(k, 0, 0, 0);
  put(v, 1, 0, 0);
  kill(k, v);
  assert.ok(v.alive, 'killed before the wait was over');
  k.killAt = 0;
  kill(v, k);
  assert.ok(k.alive, 'the crew cannot kill');
  put(v, KILL_REACH + 1, 0, 0);
  kill(k, v);
  assert.ok(v.alive, 'killed from too far away');
  put(v, 1, 3.2, 0);
  kill(k, v);
  assert.ok(v.alive, 'killed through the ceiling');
  if (mate) {
    put(mate, 1, 0, 0);
    kill(k, mate);
    assert.ok(mate.alive, 'killed another stowaway');
    put(mate, 30, 0, 0);
  }
  put(v, 1, 0, 0);
  kill(k, v);
  assert.ok(!v.alive);
  assert.equal(sim.bodies.length, 1);
  put(w, 0, 0, 1);
  kill(k, w);
  assert.ok(w.alive, 'killed twice at once');
});

test('a body is only reported from near by, and then everybody sits down', () => {
  const { sim, stows, crew } = round(10);
  const [v, a] = crew;
  stows[0].killAt = 0;
  put(stows[0], 0, 0, 0);
  put(v, 1, 0, 0);
  sim.message(stows[0].id, { t: 'kill', v: v.i });
  put(a, 1 + REPORT_REACH + 3, 0, 0);
  sim.message(a.id, { t: 'report', b: v.i });
  assert.equal(sim.phase, 'play');
  put(a, 3, 0, 0);
  sim.message(v.id, { t: 'report', b: v.i });
  assert.equal(sim.phase, 'play', 'the dead cannot report');
  sim.message(a.id, { t: 'report', b: v.i });
  assert.equal(sim.phase, 'meeting');
  assert.equal(sim.bodies.length, 0);
  for (const p of sim.living()) assert.equal(S.PLACES[S.whereAt(p.x, p.y, p.z)].id, 'mess');
});

test('one vote each, none for the dead, and a tie sends nobody overboard', () => {
  const vote = (tie) => {
    const s = round(9, { cfg: { discuss: 0, vote: 30 } });
    const { sim, crew, run } = s;
    crew[0].alive = false;
    sim.meet(crew[1], null);
    while (sim.meeting.step !== 'vote') run(100);
    const alive = sim.living();
    sim.message(crew[0].id, { t: 'vote', v: alive[0].i });
    assert.equal(sim.meeting.voted.length, 0, 'a ghost voted');
    alive.forEach((p, i) => {
      sim.message(p.id, { t: 'vote', v: tie ? alive[i % 2].i : alive[2].i });
      sim.message(p.id, { t: 'vote', v: alive[3].i });
    });
    assert.equal(sim.meeting.voted.length, alive.length);
    while (sim.meeting.step === 'vote') run(100);
    return [sim.meeting.out, alive[2].i, alive.length];
  };
  const [out, want] = vote(false);
  assert.equal(out, want);
  const [none, , n] = vote(true);
  assert.equal(n % 2, 0, 'this test needs an even number of voters');
  assert.equal(none, -1);
});

test('voices carry only as far as they should', () => {
  const { sim, crew } = round(10);
  const [a, b, c, ghost] = crew;
  put(a, 0, 0, 0);
  put(b, HEAR - 2, 0, 0);
  put(c, HEAR + 6, 0, 0);
  put(ghost, 1, 0, 0);
  ghost.alive = false;
  const hears = (p) => sim.hearers(p.id)?.ids || [];
  assert.ok(hears(a).includes(b.id));
  assert.ok(!hears(a).includes(c.id), 'heard from too far away');
  for (const p of sim.living()) assert.ok(!hears(ghost).includes(p.id), 'the living heard the dead');
  put(b, 2, 3.2, 0);
  assert.ok(!hears(a).includes(b.id), 'heard through a deck');
  sim.meet(a, null);
  assert.ok(hears(a).includes(c.id), 'at the table everybody hears everybody');
  assert.ok(!hears(ghost).includes(a.id));
  const open = ship(3, { open: true });
  assert.equal(open.sim.hearers('h0'), null, 'there is no voice on a public ship');
});

test('nobody can jump across the ship or do a job from afar', () => {
  const { sim, got, crew } = round(8);
  const p = crew.find((q) => q.role === 'crew');
  put(p, 0, 0, 0);
  sim.message(p.id, { t: 'pos', x: 40, y: 0, z: 0, r: 0, m: 1 });
  assert.equal(p.x, 0);
  assert.equal(got[p.id].pop().t, 'at');
  sim.message(p.id, { t: 'pos', x: 'a', y: null, z: {}, r: 0 });
  assert.equal(p.x, 0);
  const t = p.tasks.find((q) => q.id !== 'scan');
  const s = S.station[t.steps[0]];
  put(p, s.sx > 0 ? -45 : 45, s.y, 0);
  sim.message(p.id, { t: 'task', k: t.id });
  assert.equal(t.at, 0, 'a job was done from the other end of the ship');
});

test('a public ship fills up with bots and sails by itself', () => {
  const { sim, got, run } = ship(1, { open: true });
  sim.message('h0', { t: 'start' });
  assert.equal(sim.phase, 'lobby', 'nobody commands a public ship');
  run(45000);
  assert.notEqual(sim.phase, 'lobby');
  assert.ok(sim.list.length >= 12);
  assert.ok(got.h0.some((m) => m.t === 'role'));
});

test('nonsense from a browser does no harm', () => {
  const { sim, run } = round(8);
  const bad = [null, 1, 'x', [], {}, { t: 'constructor' }, { t: '__proto__' }, { t: 'kill', v: 'q' }, { t: 'vote', v: 1e9 }, { t: 'sab', k: 'toString' }, { t: 'sab', k: 'doors', r: 1e9 }, { t: 'duct', a: 'in', i: -4 }, { t: 'duct', a: 'go', w: 'x' }, { t: 'task', k: '__proto__' }, { t: 'cam', i: 99 }, { t: 'fix', at: 'nowhere', ok: 1 }, { t: 'say', q: 'x', p: {}, x: [] }, { t: 'cfg', c: null }, { t: 'look', l: 5 }, { t: 'report', b: 999 }]; // prettier-ignore
  for (const p of sim.list)
    for (const m of bad) assert.doesNotThrow(() => sim.message(p.id, m), JSON.stringify(m));
  run(1000);
  assert.equal(sim.phase, 'play');
});

test('the voice codec keeps a voice a voice', () => {
  const st = { i: 0 };
  let [sig, err] = [0, 0];
  for (let f = 0; f < 40; f++) {
    const x = Float32Array.from({ length: FRAME }, (_, n) => {
      const t = ((f * FRAME + n) / RATE) * 2 * Math.PI;
      return 0.3 * Math.sin(180 * t) + 0.15 * Math.sin(900 * t) + 0.06 * Math.sin(2600 * t);
    });
    const b = encode(x, st);
    assert.ok(b.length <= 560, 'more than the server passes on');
    const y = decode(b);
    if (f) x.forEach((v, n) => ((sig += v * v), (err += (v - y[n]) ** 2)));
  }
  assert.ok(10 * Math.log10(sig / err) > 18, `${(10 * Math.log10(sig / err)).toFixed(1)} dB`);
});
