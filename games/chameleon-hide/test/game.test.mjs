import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BODY_TYPES,
  DIFFS,
  MAPS,
  MAX_PLAYERS,
  MODES,
  POSES,
  RULES,
  SIZES,
  cleanCode,
  cleanName,
  cleanRules,
  hexToRgb,
  hsvToRgb,
  missedRate,
  mulberry,
  newCode,
  outcome,
  pickHunters,
  pickMap,
  ranking,
  rgbToHex,
  rgbToHsv,
  shellsAfter,
  splitTeams,
  suspicionRate,
} from '../public/js/logic.js';
import * as M from '../public/js/match.js';
import { buildBody, packStroke, paintStroke, posed, unpackStroke } from '../public/js/shape.js';
import { World } from '../public/js/world.js';
import { HUNT_CIRCLE, buildMap } from '../public/js/maps.js';
import { CEILING, FLOOR, WALL, Walker } from '../public/js/walker.js';
import { clean } from '../public/js/store.js';

const near = (a, b, e = 0.004) => Math.abs(a - b) <= e;

/* ---------- small things ---------- */

test('colors survive the trip through hex and through hue, saturation and brightness', () => {
  for (const hex of ['#000000', '#ffffff', '#ff4f79', '#23e5ff', '#1b2c3d']) {
    const c = hexToRgb(hex);
    assert.equal(rgbToHex(...c).toLowerCase(), hex);
    const back = hsvToRgb(...rgbToHsv(...c));
    assert.ok(
      c.every((v, i) => near(v, back[i])),
      hex,
    );
  }
  assert.equal(hexToRgb('nonsense'), null);
});

test('room codes and names are cleaned', () => {
  for (let i = 0; i < 50; i++) {
    const c = newCode();
    assert.equal(cleanCode(c.toLowerCase()), c);
    assert.match(c, /^[A-Z0-9]{5}$/);
  }
  assert.equal(cleanCode(' ab-c1 2'), 'ABC12');
  assert.ok(!/[<>]/.test(cleanName('<b>Tofu</b>')));
});

test('rules from a save or another player are always playable', () => {
  assert.deepEqual(cleanRules(null), RULES);
  const r = cleanRules({
    mode: 'x',
    map: 'y',
    hunters: 99,
    hide: -4,
    search: NaN,
    bots: 500,
    taunt: 2,
    skill: '__proto__',
  });
  assert.equal(r.mode, RULES.mode);
  assert.equal(r.map, RULES.map);
  assert.equal(r.search, RULES.search);
  assert.ok(r.hunters <= 5 && r.hide >= 20 && r.bots <= MAX_PLAYERS - 1);
  assert.equal(r.taunt, 5, 'a forced taunt comes every 5 seconds at most');
  assert.ok(Object.hasOwn(DIFFS, r.skill));
});

test('Random never picks the same map twice in a row', () => {
  const rnd = mulberry(4);
  let last = '';
  for (let i = 0; i < 60; i++) {
    const m = pickMap('random', last, rnd);
    assert.notEqual(m, last);
    assert.ok(MAPS.some((q) => q.id === m));
    last = m;
  }
  assert.equal(pickMap('farm', 'farm', rnd), 'farm');
});

test('volunteers hunt first and someone is always left to hide', () => {
  const ids = ['a', 'b', 'c', 'd'];
  for (let i = 0; i < 30; i++) {
    assert.deepEqual(pickHunters(ids, ['c'], 1), ['c']);
    assert.ok(pickHunters(ids, ['c'], 2).includes('c'));
    assert.equal(pickHunters(ids, ids, 9).length, 3);
    const [x, y] = splitTeams([...ids, 'e']);
    assert.deepEqual([...x, ...y].sort(), [...ids, 'e']);
    assert.ok(Math.abs(x.length - y.length) <= 1);
  }
});

test('shells: a miss costs one, a hit gives one back, shooting at a runner is free', () => {
  assert.equal(shellsAfter({ shells: 3, limit: 5, hit: false }), 2);
  assert.equal(shellsAfter({ shells: 3, limit: 5, hit: true }), 4);
  assert.equal(shellsAfter({ shells: 5, limit: 5, hit: true }), 5);
  assert.equal(shellsAfter({ shells: 3, limit: 5, hit: false, fleeing: true }), 3);
  assert.equal(shellsAfter({ shells: 0, limit: 5, hit: false }), 0);
});

test('Missed-Spot points grow the closer a hunter stands, and movers get none', () => {
  assert.ok(missedRate({ dist: 1 }) > missedRate({ dist: 6 }));
  assert.ok(missedRate({ dist: 6 }) > missedRate({ dist: 15 }));
  assert.equal(missedRate({ dist: 2, moving: true }), 0);
  assert.equal(missedRate({ dist: 40 }), 0);
  assert.ok(missedRate({ dist: 2, clone: true }) < missedRate({ dist: 2 }));
  assert.deepEqual(
    ranking({ a: 3.9, b: 12, c: 0.4 }).map((r) => [r.id, r.points]),
    [
      ['b', 12],
      ['a', 3],
    ],
  );
});

test('hunter bots notice bad paint and movement sooner, and better bots sooner still', () => {
  const at = (o) => suspicionRate({ contrast: 0.2, dist: 4, moving: false, ...o });
  assert.ok(at({ contrast: 0.4 }) > at({ contrast: 0.1 }));
  assert.ok(at({ moving: true }) > at({}));
  assert.ok(at({ dist: 2 }) >= at({ dist: 12 }));
  assert.ok(DIFFS.easy.see < DIFFS.normal.see && DIFFS.normal.see < DIFFS.hard.see);
});

test('hunters win only when everyone is found', () => {
  const o = (h) => outcome({ mode: 'basic', hiders: 2, hunters: 1, timeLeft: 9, ...h });
  assert.equal(o({}).over, false);
  assert.equal(o({ hiders: 0 }).winner, 'hunters');
  assert.equal(o({ timeLeft: 0 }).winner, 'chameleons');
  assert.equal(o({ hunters: 0 }).winner, 'chameleons');
  assert.equal(o({ limit: 5, shells: [0, 0] }).why, 'ammo');
});

/* ---------- whole rounds ---------- */

const people = ['a', 'b', 'c', 'd', 'e'];
/** Plays from the start room to the search of a mode. */
function toSearch(rules, on = ['a']) {
  const s = M.newMatch({ map: 'random', ...rules });
  const rnd = mulberry(11);
  assert.ok(M.begin(s, people));
  M.advance(s, people, on, rnd);
  assert.equal(s.phase, 'load');
  M.advance(s, people, on, rnd);
  assert.equal(s.phase, 'hide');
  assert.equal(s.left, s.rules.hide);
  M.advance(s, people, on, rnd);
  return { s, rnd };
}

test('Basic: the volunteer hunts, the found are out, the last one decides', () => {
  const { s } = toSearch({ mode: 'basic' });
  assert.equal(s.phase, 'search');
  assert.deepEqual(M.huntersOf(s), ['a']);
  assert.equal(M.caught(s, 'b', 'c'), null, 'only hunters can catch');
  assert.equal(M.caught(s, 'a', 'b'), 'out');
  assert.equal(M.caught(s, 'a', 'b'), null, 'nobody is caught twice');
  assert.equal(M.settle(s), false);
  for (const id of ['c', 'd', 'e']) M.caught(s, 'a', id);
  assert.equal(M.settle(s), true);
  assert.deepEqual([s.phase, s.winner, s.finds.a], ['answer', 'hunters', 4]);
  M.advance(s, people);
  assert.equal(s.phase, 'lobby');
});

test('Basic: one chameleon left when the time is up is enough', () => {
  const { s } = toSearch({ mode: 'basic' });
  for (const id of ['b', 'c', 'd']) M.caught(s, 'a', id);
  s.left = 0;
  assert.ok(M.settle(s));
  assert.equal(s.winner, 'chameleons');
});

test('Infection: whoever is found hunts too', () => {
  const { s } = toSearch({ mode: 'infection', ammo: 6 });
  assert.equal(M.caught(s, 'a', 'b'), 'infected');
  assert.equal(s.role.b, 'hunter');
  assert.equal(s.shells.b, 6);
  assert.equal(M.caught(s, 'b', 'c'), 'infected');
});

test('Double: everyone hides, everyone hunts, most finds win', () => {
  const { s } = toSearch({ mode: 'double' });
  assert.equal(M.huntersOf(s).length, people.length);
  assert.equal(M.caught(s, 'a', 'a'), null, 'not your own body');
  assert.equal(M.caught(s, 'a', 'b'), 'found');
  assert.equal(M.caught(s, 'b', 'c'), 'found', 'a found player still hunts');
  assert.equal(M.caught(s, 'a', 'd'), 'found');
  s.left = 0;
  assert.ok(M.settle(s));
  assert.deepEqual(s.winner, ['a']);
});

test('Reverse Chicken Race: every disguise is on show once, then looked for', () => {
  const { s } = toSearch({ mode: 'chicken' });
  const seen = [];
  for (let i = 0; i < people.length; i++) {
    assert.equal(s.phase, 'show');
    seen.push(s.target);
    assert.deepEqual(M.hidersOf(s), [s.target]);
    M.advance(s, people);
    assert.equal(s.phase, 'search');
    const by = people.find((id) => id !== s.target);
    if (i % 2) M.caught(s, by, s.target);
    else s.left = 0;
    assert.ok(M.settle(s));
  }
  assert.deepEqual(seen.sort(), people);
  assert.equal(s.phase, 'answer');
});

test('Team Battle: both teams hide once, points decide', () => {
  const { s, rnd } = toSearch({ mode: 'team' });
  const first = M.hidersOf(s).sort();
  s.points[first[0]] = 40;
  s.left = 0;
  M.settle(s);
  assert.equal(s.phase, 'answer');
  assert.equal(s.winner, null, 'no winner at half time');
  M.advance(s, people, [], rnd);
  M.advance(s, people, [], rnd);
  M.advance(s, people, [], rnd);
  assert.equal(s.phase, 'search');
  assert.equal(
    M.hidersOf(s).some((id) => first.includes(id)),
    false,
  );
  s.points[M.hidersOf(s)[0]] = 12;
  s.left = 0;
  M.settle(s);
  assert.deepEqual([...s.winner].sort(), first);
});

test('"Enough already!" needs everyone, one like each, and leaving is no trouble', () => {
  const s = M.newMatch({});
  M.begin(s, people);
  M.advance(s, people, ['a']);
  M.advance(s, people);
  assert.equal(M.vote(s, 'a', ['a', 'b']), false);
  assert.equal(M.vote(s, 'a', ['a', 'b']), false);
  assert.equal(M.vote(s, 'b', ['a', 'b']), true);
  assert.ok(s.left <= 3);
  M.advance(s, people);
  s.left = 0;
  M.settle(s);
  assert.equal(M.like(s, 'a', 'a'), false);
  assert.equal(M.like(s, 'a', 'b'), true);
  assert.equal(M.like(s, 'a', 'c'), false);
  M.gone(s, 'b');
  assert.equal('b' in s.role, false);
  assert.deepEqual(M.readMatch(JSON.parse(JSON.stringify(s))), s);
  assert.equal(M.readMatch({ phase: 'nonsense' }), null);
  assert.equal(M.readMatch(null), null);
});

/* ---------- bodies and paint ---------- */

test('30 poses besides standing, all different', () => {
  assert.equal(POSES.length, 31);
  assert.equal(new Set(POSES.map((p) => p.id)).size, 31);
});

test('every body has a closed skin, takes every pose, and can be painted anywhere', () => {
  for (const { id } of BODY_TYPES) {
    const b = buildBody(id, 512);
    const count = b.position.length / 3;
    assert.ok(count > 300 && b.index.length > 900, id);
    assert.ok([...b.position, ...b.uv].every(Number.isFinite), id);
    assert.ok(
      b.uv.every((v) => v >= 0 && v <= 1),
      `${id}: all of the skin is on the paint sheet`,
    );
    for (let p = 0; p < POSES.length; p++) {
      const q = posed(b, p);
      assert.ok(q.pts.length > 100 && q.pts.flat().every(Number.isFinite), `${id} ${POSES[p].id}`);
    }
    const color = new Uint8Array(512 * 512 * 4).fill(255);
    const mat = new Uint8Array(512 * 512 * 4);
    const all = {
      a: [0, 0, 0],
      b: [0, 1, 0],
      n: null,
      radius: 1.5,
      rgb: [1, 0, 0],
      alpha: 1,
      rough: 0.3,
      metal: 1,
      glow: false,
    };
    paintStroke(b, color, mat, all);
    const unpainted = b.sheet.pix.filter((i) => color[i * 4 + 1] > 40).length;
    assert.ok(unpainted < b.sheet.pix.length * 0.01, `${id}: ${unpainted} spots stayed white`);
  }
});

test('strokes reach other players as they were, and broken ones are dropped', () => {
  const s = {
    a: [0.1, 0.5, -0.05],
    b: [0.12, 0.6, 0],
    n: [0, 0, 1],
    radius: 0.05,
    rgb: [0.2, 0.4, 0.6],
    alpha: 0.7,
    rough: 0.4,
    metal: 0,
    glow: true,
  };
  const back = unpackStroke(JSON.parse(JSON.stringify(packStroke(s))));
  assert.ok(near(back.radius, s.radius) && near(back.alpha, s.alpha, 0.01) && back.glow === true);
  assert.ok(back.rgb.every((v, i) => near(v, s.rgb[i])) && back.a.every((v, i) => near(v, s.a[i])));
  for (const bad of [null, 'x', [], [1, 2, 'a'], new Array(20).fill(NaN)])
    assert.equal(unpackStroke(bad), null);
});

/* ---------- maps and getting around ---------- */

const body = { r: 0.16, tall: 1.5, reach: () => 0.16 };
for (const { id } of [...MAPS, { id: 'start' }])
  test(`${id}: there is a way in, plenty of room, and nobody falls out or gets stuck in a wall`, () => {
    const map = buildMap(id, 3);
    const world = new World(map);
    world.buildNav();
    const free = world.reachable(map.hide);
    assert.ok(free.length > 1500, `only ${free.length} places to stand`);
    if (map.hunt)
      assert.ok(
        free.some((n) => Math.hypot(n.x - map.hunt[0], n.z - map.hunt[2]) < 0.8),
        'hunters and chameleons share the map',
      );
    assert.ok(
      map.parts.every((p) => p.pos.every(Number.isFinite) && p.index.every((i) => i * 3 < p.pos.length)),
    );
    const rnd = mulberry(5);
    const held = { [FLOOR]: 0, [WALL]: 0, [CEILING]: 0 };
    for (let k = 0; k < 10; k++) {
      const w = new Walker(map.hide);
      let way = rnd() * 6.28;
      for (let f = 0; f < 900; f++) {
        if (rnd() < 0.02) way = rnd() * 6.28;
        const i = {
          x: Math.cos(way),
          z: Math.sin(way),
          run: k % 3 === 0,
          jump: rnd() < 0.03,
          up: k % 2 && rnd() < 0.8,
        };
        w.step(1 / 60, world, i, body);
        held[w.on]++;
        const mid = w.on === CEILING ? w.p[1] - 0.75 : w.p[1] + 0.75;
        assert.ok(
          w.p[1] > -0.2 && [0, 2].every((a) => w.p[a] > map.lo[a] && w.p[a] < map.hi[a]) && mid < map.hi[1],
          `outside at ${w.p}`,
        );
      }
    }
    assert.ok(held[WALL] > 100, 'walls can be climbed');
  });

test('the same map number builds the same map for everyone in a room', () => {
  const sum = (m) => JSON.stringify(m.solids.map((s) => [s.y0, s.y1])) + m.parts.length + m.hide + m.hunt;
  assert.equal(sum(buildMap('mansion', 77)), sum(buildMap('mansion', 77)));
});

test('the hunter circle is a place you can stand on', () => {
  const map = buildMap('start', 1);
  const world = new World(map);
  const y = world.floor(HUNT_CIRCLE.x, HUNT_CIRCLE.z, 0.3, 0.15, 0.4);
  assert.ok(y >= 0 && y < 0.4);
});

/* ---------- the save ---------- */

test('old and damaged saves are repaired', () => {
  const fresh = clean(null);
  assert.deepEqual(clean({}), fresh);
  assert.deepEqual(clean('x'), fresh);
  // a save of the first version of this game
  const old = clean({
    name: 'Momo',
    settings: { sound: 0.4, sens: 99, type: 'chubby', quality: 'high' },
    stats: { rounds: 12, wins: 5, catches: 3, escapes: 4, bestBlend: 97 },
  });
  assert.equal(old.name, 'Momo');
  assert.equal(old.settings.sound, 0.4);
  assert.ok(old.settings.sens <= 2.2);
  assert.ok(BODY_TYPES.some((b) => b.id === old.settings.type));
  assert.ok(SIZES.some((b) => b.id === old.settings.size));
  assert.deepEqual([old.stats.rounds, old.stats.wins, old.stats.points], [12, 5, 0]);
  assert.ok(MODES.some((m) => m.id === old.rules.mode));
  assert.deepEqual(clean({ recent: ['#112233', 'red', 5], stats: { rounds: -3, wins: 'x' } }).recent, [
    '#112233',
  ]);
});
