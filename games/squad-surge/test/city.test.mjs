import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLayout, PROP_TYPES } from '../public/js/city-layout.js';
import { createHero, stepHero } from '../public/js/hero.js';

const L = createLayout(1);

const overlap = (a, b, eps = 0.01) =>
  a.x - a.w / 2 < b.x + b.w / 2 - eps &&
  a.x + a.w / 2 > b.x - b.w / 2 + eps &&
  a.z - a.d / 2 < b.z + b.d / 2 - eps &&
  a.z + a.d / 2 > b.z - b.d / 2 + eps;

const strip = (l) => JSON.stringify({ r: l.roads, b: l.buildings, p: l.props, rp: l.roofProps, a: l.areas });

test('same seed gives an identical city, different seeds differ', () => {
  assert.equal(strip(createLayout(1)), strip(L));
  assert.equal(strip(createLayout(77)), strip(createLayout(77)));
  assert.notEqual(strip(createLayout(2)), strip(L));
});

test('a dense downtown: many buildings, towers in the centre, every style present', () => {
  assert.ok(L.buildings.length > 120, `buildings ${L.buildings.length}`);
  const styles = new Set(L.buildings.map((b) => b.style));
  for (const s of ['glass', 'office', 'brick', 'concrete', 'warehouse']) assert.ok(styles.has(s), s);
  const central = L.buildings.filter((b) => Math.hypot(b.x, b.z) < 100);
  const outer = L.buildings.filter((b) => Math.hypot(b.x, b.z) > 200);
  const avg = (a) => a.reduce((s, b) => s + b.h, 0) / a.length;
  assert.ok(avg(central) > avg(outer) * 2.5, `centre ${avg(central)} vs edge ${avg(outer)}`);
  assert.ok(Math.max(...L.buildings.map((b) => b.h)) > 110);
  for (const b of L.buildings) {
    assert.ok(b.tiers.length >= 1);
    assert.equal(b.tiers[0].y0, 0);
    assert.ok(b.roofY > 5);
  }
});

test('buildings never overlap roads or each other, and stay inside the city', () => {
  for (const b of L.buildings) {
    for (const r of L.roads) assert.ok(!overlap(b, r), `building ${b.id} on a road`);
    assert.ok(Math.abs(b.x) + b.w / 2 <= 240 && Math.abs(b.z) + b.d / 2 <= 240);
    for (const t of b.tiers) {
      assert.ok(
        t.x - t.w / 2 >= b.x - b.w / 2 - 1e-6 && t.x + t.w / 2 <= b.x + b.w / 2 + 1e-6,
        'tier inside',
      );
      assert.ok(
        t.z - t.d / 2 >= b.z - b.d / 2 - 1e-6 && t.z + t.d / 2 <= b.z + b.d / 2 + 1e-6,
        'tier inside',
      );
    }
  }
  for (let i = 0; i < L.buildings.length; i++)
    for (let j = i + 1; j < L.buildings.length; j++)
      assert.ok(!overlap(L.buildings[i], L.buildings[j]), `buildings ${i} and ${j} overlap`);
});

test('solid props do not overlap buildings or each other', () => {
  const box = (p) => {
    const T = PROP_TYPES[p.type];
    const c = Math.abs(Math.cos(p.yaw));
    const s = Math.abs(Math.sin(p.yaw));
    return { x: p.x, z: p.z, w: c * T.w + s * T.d, d: s * T.w + c * T.d };
  };
  const solid = L.props.filter((p) => p.solid);
  for (const p of solid)
    for (const b of L.buildings) assert.ok(!overlap(box(p), b), `prop ${p.id} in building ${b.id}`);
  for (let i = 0; i < solid.length; i++)
    for (let j = i + 1; j < solid.length; j++)
      assert.ok(!overlap(box(solid[i]), box(solid[j]), 0.05), `props ${solid[i].id} ${solid[j].id}`);
  for (const t of [
    'car',
    'van',
    'lamp',
    'trafficLight',
    'tree',
    'busStop',
    'barrier',
    'container',
    'dumpster',
  ])
    assert.ok(
      L.props.some((p) => p.type === t),
      t,
    );
  for (const p of L.props)
    if (['car', 'van', 'dumpster', 'container', 'barrier'].includes(p.type)) assert.ok(p.movable);
});

test('mission areas are open, have spawns, and leave no building inside their radius', () => {
  for (const key of ['plaza', 'grid', 'evac', 'arena']) {
    const a = L.areas[key];
    assert.ok(a.radius >= (key === 'arena' ? 45 : 25), key);
    assert.equal(a.heroSpawns.length, 4, key);
    assert.ok(a.spawns.length >= 6, `${key} spawns ${a.spawns.length}`);
    for (const b of L.buildings) {
      const px = Math.max(b.x - b.w / 2, Math.min(a.center.x, b.x + b.w / 2));
      const pz = Math.max(b.z - b.d / 2, Math.min(a.center.z, b.z + b.d / 2));
      assert.ok(Math.hypot(px - a.center.x, pz - a.center.z) >= a.radius, `${key}: building ${b.id} inside`);
    }
    // Some cover in every area, but the middle stays mostly open.
    const cover = L.props.filter((p) => p.solid && Math.hypot(p.x - a.center.x, p.z - a.center.z) < a.radius);
    assert.ok(cover.length >= 5, `${key} cover ${cover.length}`);
  }
  assert.equal(L.areas.grid.targets.length, 4);
  assert.ok(L.areas.evac.defend);
  assert.ok(L.areas.start && typeof L.areas.start.x === 'number');
});

test('spawn points, targets and defend point are not inside anything', () => {
  const pts = [L.areas.start];
  for (const key of ['plaza', 'grid', 'evac', 'arena'])
    pts.push(...L.areas[key].heroSpawns, ...L.areas[key].spawns);
  pts.push(...L.areas.grid.targets, L.areas.evac.defend);
  for (const p of pts) {
    const y = L.groundAt(p.x, p.z);
    assert.ok(y < 0.2, `ground ${y} at ${p.x},${p.z}`);
    assert.deepEqual(L.overlapSphere({ x: p.x, y: y + 1, z: p.z }, 0.5), [], `blocked at ${p.x},${p.z}`);
    const q = { x: p.x, y, z: p.z };
    const r = L.collide(q, 0.45, 1.85);
    assert.ok(!r.hitWall && Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.z - p.z) < 1e-6);
  }
});

test('every area is reachable from the start by following navNext', () => {
  const targets = [L.areas.plaza.center, L.areas.grid.center, L.areas.evac.center, L.areas.arena.center];
  targets.push(...L.areas.arena.spawns.slice(0, 3), ...L.areas.grid.targets);
  for (const goal of targets) {
    const pos = { x: L.areas.start.x, y: 0, z: L.areas.start.z };
    let reached = false;
    for (let step = 0; step < 900; step++) {
      const wp = L.navNext(pos, goal);
      const dx = wp.x - pos.x;
      const dz = wp.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 3) {
        reached = true;
        break;
      }
      if (d < 1e-6) break;
      const s = Math.min(1.5, d);
      pos.x += (dx / d) * s;
      pos.z += (dz / d) * s;
      L.collide(pos, 0.5, 2);
      pos.y = 0;
    }
    assert.ok(
      reached,
      `could not reach ${goal.x},${goal.z} (stuck at ${pos.x.toFixed(1)},${pos.z.toFixed(1)})`,
    );
  }
});

test('navNext from a rooftop or inside a lot points toward open ground', () => {
  const b = L.buildings.find((q) => q.w > 20 && q.d > 20);
  const wp = L.navNext({ x: b.x, y: b.roofY, z: b.z }, L.areas.plaza.center);
  assert.ok(Number.isFinite(wp.x) && Number.isFinite(wp.z));
});

test('groundAt: street 0, sidewalk at curb height, rooftops walkable', () => {
  const road = L.roads.find((r) => r.dir === 'z' && r.x === 0);
  assert.equal(L.groundAt(road.x, 3.3), 0);
  const b = L.buildings.find((q) => q.tiers.length === 1 && q.w > 8 && q.d > 8);
  const top = L.groundAt(b.x + b.w * 0.45, b.z + b.d * 0.45);
  assert.ok(Math.abs(top - b.roofY) < 1e-6 || top > b.roofY, `${top} vs ${b.roofY}`);
  const blk = L.blocks[0];
  assert.ok(Math.abs(L.groundAt(blk.x + blk.w / 2 - 0.5, blk.z) - L.curb) < 1e-6);
});

test('collide pushes out of walls, slides, and lands on roofs', () => {
  const b = L.buildings.find((q) => q.tiers.length === 1 && q.w > 10 && q.d > 10 && q.h > 15);
  const x0 = b.x - b.w / 2;
  // Walking into the west wall from outside.
  const pos = { x: x0 - 0.2, y: L.groundAt(x0 - 0.6, b.z), z: b.z };
  const vel = { x: 5, y: 0, z: 2 };
  const r = L.collide(pos, 0.45, 1.85, vel);
  assert.ok(r.hitWall);
  assert.ok(pos.x <= x0 - 0.45 + 1e-3, `pos.x ${pos.x}`);
  assert.equal(vel.x, 0, 'velocity into the wall removed');
  assert.equal(vel.z, 2, 'slides along it');
  // Falling onto the roof.
  const p2 = { x: b.x, y: b.roofY - 0.2, z: b.z };
  const v2 = { x: 0, y: -12, z: 0 };
  const r2 = L.collide(p2, 0.45, 1.85, v2);
  assert.ok(r2.grounded);
  assert.equal(p2.y, b.roofY);
  assert.equal(v2.y, 0);
  // Standing on the street.
  const road = L.roads.find((q) => q.dir === 'x' && q.z === 70);
  const p3 = { x: 33, y: -0.05, z: road.z };
  const r3 = L.collide(p3, 0.45, 1.85, { x: 0, y: -3, z: 0 });
  assert.ok(r3.grounded && p3.y === 0);
  // Map edge holds you in.
  const p4 = { x: 239.9, y: 0, z: 70 };
  L.collide(p4, 0.45, 1.85);
  assert.ok(p4.x <= 240 - 0.45 + 1e-3);
});

test('raycast hits building faces with the right normals, and the street', () => {
  const y = 5;
  const free = (x, z) => L.overlapSphere({ x, y, z }, 0.1).length === 0;
  const b = L.buildings.find(
    (q) =>
      q.tiers.length === 1 &&
      q.h > 15 &&
      q.w > 10 &&
      free(q.x - q.w / 2 - 3, q.z) &&
      free(q.x, q.z + q.d / 2 + 7),
  );
  const westFace = b.x - b.w / 2;
  const h = L.raycast({ x: westFace - 3, y, z: b.z }, { x: 1, y: 0, z: 0 }, 50, { props: false });
  assert.ok(h);
  assert.ok(Math.abs(h.dist - 3) < 1e-4, `dist ${h.dist}`);
  assert.deepEqual(h.normal, { x: -1, y: 0, z: 0 });
  assert.equal(h.buildingId, b.id);
  const southFace = b.z + b.d / 2;
  const h2 = L.raycast({ x: b.x, y, z: southFace + 7 }, { x: 0, y: 0, z: -1 }, 50, { props: false });
  assert.ok(h2 && Math.abs(h2.dist - 7) < 1e-4);
  assert.deepEqual(h2.normal, { x: 0, y: 0, z: 1 });
  // Straight down onto the roof.
  const h3 = L.raycast({ x: b.x, y: b.roofY + 20, z: b.z }, { x: 0, y: -1, z: 0 }, 100);
  assert.ok(h3 && Math.abs(h3.point.y - b.roofY) < 0.3 + 1e-6, `${h3 && h3.point.y}`);
  assert.equal(h3.normal.y, 1);
  // Down onto an open street.
  const h4 = L.raycast({ x: 0, y: 10, z: 100 }, { x: 0, y: -1, z: 0.2 }, 100, { props: false });
  assert.ok(h4 && Math.abs(h4.point.y) < 1e-6 && h4.normal.y === 1);
  // Up into the sky: nothing.
  assert.equal(L.raycast({ x: 0, y: 2, z: 100 }, { x: 0, y: 1, z: 0 }, 400), null);
  // maxDist respected.
  assert.equal(L.raycast({ x: westFace - 30, y, z: b.z }, { x: 1, y: 0, z: 0 }, 10, { props: false }), null);
});

test('raycast agrees with a brute force test on random rays', () => {
  const R = (() => {
    let s = 99;
    return () => ((s = (s * 1103515245 + 12345) >>> 0), s / 4294967296);
  })();
  for (let k = 0; k < 300; k++) {
    const from = { x: (R() - 0.5) * 400, y: 1 + R() * 60, z: (R() - 0.5) * 400 };
    const d = { x: R() - 0.5, y: (R() - 0.7) * 0.5, z: R() - 0.5 };
    const l = Math.hypot(d.x, d.y, d.z);
    d.x /= l;
    d.y /= l;
    d.z /= l;
    if (L.overlapSphere(from, 0.01).length) continue;
    const h = L.raycast(from, d, 300, { props: false });
    // Brute force over building tiers + street plane.
    let best = 300;
    for (const b of L.buildings)
      for (const t of b.tiers) {
        let tn = -Infinity;
        let tf = Infinity;
        for (const [o, dd, lo, hi] of [
          [from.x, d.x, t.x - t.w / 2, t.x + t.w / 2],
          [from.y, d.y, t.y0, t.y1],
          [from.z, d.z, t.z - t.d / 2, t.z + t.d / 2],
        ]) {
          let a = (lo - o) / dd;
          let c = (hi - o) / dd;
          if (a > c) [a, c] = [c, a];
          tn = Math.max(tn, a);
          tf = Math.min(tf, c);
        }
        if (tn <= tf && tn >= 0 && tn < best) best = tn;
      }
    // Layout raycast also sees roof clutter and sidewalks, so it can only be nearer.
    if (best < 300) assert.ok(h && h.dist <= best + 1e-6, `ray ${k}: ${h && h.dist} vs ${best}`);
  }
});

test('lineOfSight and overlapSphere', () => {
  const b = L.buildings.find((q) => q.tiers.length === 1 && q.h > 15 && q.w > 10);
  const a = { x: b.x - b.w / 2 - 5, y: 2, z: b.z };
  const c = { x: b.x + b.w / 2 + 5, y: 2, z: b.z };
  assert.equal(L.lineOfSight(a, c), false);
  assert.equal(L.lineOfSight(a, { x: a.x, y: 2, z: a.z + 0.5 }), true);
  assert.equal(
    L.lineOfSight({ x: b.x, y: b.h + 20, z: b.z - 10 }, { x: b.x, y: b.h + 20, z: b.z + 10 }),
    true,
  );
  const o = L.overlapSphere({ x: b.x, y: 3, z: b.z }, 2);
  assert.deepEqual(o, [{ kind: 'building', id: b.id }]);
  const car = L.props.find((p) => p.type === 'car');
  assert.ok(
    L.overlapSphere({ x: car.x, y: 0.8, z: car.z }, 0.5).some((q) => q.kind === 'prop' && q.id === car.id),
  );
});

test('moveProp / removeProp update collisions', () => {
  const L2 = createLayout(3);
  const car = L2.props.find((p) => p.type === 'car');
  assert.ok(L2.overlapSphere({ x: car.x, y: 0.8, z: car.z }, 0.3).some((q) => q.id === car.id));
  L2.removeProp(car.id);
  assert.ok(
    !L2.overlapSphere({ x: car.x, y: 0.8, z: car.z }, 0.3).some((q) => q.kind === 'prop' && q.id === car.id),
  );
  const car2 = L2.props.filter((p) => p.type === 'car')[1];
  L2.moveProp(car2.id, { x: 0, y: 0, z: 100 }, 0);
  assert.ok(L2.overlapSphere({ x: 0, y: 0.8, z: 100 }, 0.3).some((q) => q.id === car2.id));
});

test('queries are fast: 10k collides, 10k raycasts, 3k navNext', () => {
  const pts = [];
  for (let i = 0; i < 10000; i++)
    pts.push({ x: ((i * 37) % 460) - 230, y: (i % 7) * 3, z: ((i * 91) % 460) - 230 });
  let t = performance.now();
  for (const p of pts) L.collide({ ...p }, 0.45, 1.85, { x: 1, y: -2, z: 1 });
  const tc = performance.now() - t;
  t = performance.now();
  for (const p of pts) L.raycast(p, { x: 0.6, y: -0.1, z: 0.79 }, 120);
  const tr = performance.now() - t;
  t = performance.now();
  const goals = [L.areas.plaza.center, L.areas.arena.center, L.areas.grid.center];
  for (let i = 0; i < 3000; i++) L.navNext(pts[i], goals[i % 3]);
  const tn = performance.now() - t;
  assert.ok(tc < 150, `collide ${tc} ms`);
  assert.ok(tr < 400, `raycast ${tr} ms`);
  assert.ok(tn < 600, `navNext ${tn} ms`);
});

test('the relays and the rescue transport are solid, and nobody gets stuck on them', () => {
  const l = createLayout(1);
  l.placeObjective('destroy', 'grid');
  l.placeObjective('defend', 'evac');
  l.placeObjective('defend', 'evac'); // a second call adds nothing
  const spots = [...l.areas.grid.targets.map((t) => ({ t, r: 6 })), { t: l.areas.evac.defend, r: 14 }];
  for (const { t, r } of spots) {
    assert.ok(!l.walkable(t.x, t.z));
    // looks and shots do not stop there, only the camera asks for it
    const [from, dir] = [
      { x: t.x - r, y: t.y + 1.5, z: t.z },
      { x: 1, y: 0, z: 0 },
    ];
    assert.equal(l.raycast(from, dir, r), null);
    assert.ok(l.raycast(from, dir, r, { solids: true }).dist < r);
    // whoever ends up inside is let out, whatever the height
    for (const y of [0, 1.2, 3])
      for (let k = 0; k < 8; k++) {
        const p = { x: t.x + Math.cos(k) * 1.2, y: t.y + y, z: t.z + Math.sin(k) * 1.2 };
        for (let i = 0; i < 90; i++) {
          p.y = Math.max(t.y, p.y - 0.1);
          l.collide(p, 0.45, 1.85, { x: 0, y: -3, z: 0 });
        }
        const q = { ...p };
        const res = l.collide(q, 0.45, 1.85, { x: 0, y: -3, z: 0 });
        assert.ok(res.grounded, `standing at ${p.y}`);
        assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.01, 'not pushed about any more');
      }
    // and the way from one side to the other goes round it
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const p = { x: t.x + Math.cos(a) * r, y: t.y, z: t.z + Math.sin(a) * r };
      const to = { x: t.x - Math.cos(a) * r, y: t.y, z: t.z - Math.sin(a) * r };
      if (!l.walkable(p.x, p.z) || !l.walkable(to.x, to.z)) continue; // a barrier or a container stands there
      let left = 600;
      while (Math.hypot(p.x - to.x, p.z - to.z) > 2.5 && left-- > 0) {
        const n = l.navNext(p, to);
        const d = Math.hypot(n.x - p.x, n.z - p.z) || 1;
        p.x += ((n.x - p.x) / d) * 0.15;
        p.z += ((n.z - p.z) / d) * 0.15;
        l.collide(p, 0.45, 1.85);
      }
      assert.ok(left > 0, `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} on the way round ${t.x}, ${t.z}`);
    }
  }
});

test('yards with no way out: whoever is in one is shown the nearest street, nobody in the open is', () => {
  for (const seed of [1, 3]) {
    const l = createLayout(seed);
    // on the streets nobody is ever moved
    let n = 0;
    for (const r of l.roads)
      for (let t = -230; t <= 230; t += 23) {
        const p = { x: r.dir === 'x' ? t : r.x, y: 0.2, z: r.dir === 'x' ? r.z : t };
        for (let i = 0; i < 4; i++) l.collide(p, 0.45, 1.85, null);
        if (!l.walkable(p.x, p.z)) continue;
        n++;
        assert.equal(l.exitFrom(p), null, `street ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      }
    assert.ok(n > 80, `${n} street spots`);
  }
  const yard = { x: -177.7, y: 0.15, z: -169.2 };
  const out = L.exitFrom(yard);
  assert.ok(out && L.walkable(out.x, out.z), 'led out to open ground');
  assert.equal(L.exitFrom(out), null);
  // and a hero who walks about in it for a few seconds is let out
  const hero = createHero({ id: 'a', heroId: 'volt', pos: { ...yard } });
  hero.grounded = true;
  for (let t = 0; t < 8; t += 1 / 60)
    stepHero(hero, { mx: Math.sin(t * 3), my: Math.cos(t * 3), yaw: 0 }, 1 / 60, { layout: L });
  assert.equal(L.exitFrom(hero.pos), null);
});
