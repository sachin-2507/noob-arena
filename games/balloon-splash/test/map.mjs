// The map, without a browser: every place an otter can stand must be a place it can get away from again, stairs must
// lead onto their roofs, and nobody may be able to swim or walk into a wall.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

class V3 {
  constructor(x = 0, y = 0, z = 0) {
    this.set(x, y, z);
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  copy(v) {
    return this.set(v.x, v.y, v.z);
  }
  clone() {
    return new V3(this.x, this.y, this.z);
  }
  addScaledVector(v, s) {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }
  subVectors(a, b) {
    return this.set(a.x - b.x, a.y - b.y, a.z - b.z);
  }
  length() {
    return Math.hypot(this.x, this.y, this.z);
  }
  divideScalar(s) {
    return this.set(this.x / s, this.y / s, this.z / s);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
}
const read = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
/** core.js's helpers (the part before the renderer), the map and the movement, with the sights and sounds left out. */
function load() {
  const core = read('core.js');
  const helpers = core.slice(core.indexOf('/* helpers */'), core.indexOf('/* end of helpers */'));
  const world = {};
  const context = vm.createContext({ THREE: { Vector3: V3 }, Math, world });
  vm.runInContext(
    `const V3 = THREE.Vector3;${helpers}
const RAD = 0.38, _ab = new V3();
const sfx = () => {}, rumble = sfx, sprayAt = sfx, ripple = sfx, dust = sfx;
${read('map.js')}
${read('movement.js')}
let time = 0;
${read('nav.js')}
Object.assign(world, { near, boxes, MAP, pads, EDGE, FLOAT, terrainH, groundAt, physicsMove, isWater, topOf, segBox, sphereBox, rayBoxes, V3, spotFree, roofTops, FTN, NAV });`,
    context,
  );
  return world;
}
const M = load();
const otter = (x, y, z) => ({
  pos: new M.V3(x, y, z),
  vel: new M.V3(),
  wish: new M.V3(),
  tVel: new M.V3(),
  onGround: true,
  state: 'alive',
  speedMul: 1,
  slow: 0,
  frozen: 0,
  stun: 0,
});
/** Runs an otter one way for a while, jumping when it is held up; how far it got. */
function run(x, y, z, way, secs = 1.6, jump = true) {
  const c = otter(x, y, z);
  const dt = 1 / 30;
  for (let t = 0; t < secs; t += dt) {
    c.wish.set(Math.sin(way), 0, Math.cos(way));
    c.wantJump = jump && Math.hypot(c.vel.x, c.vel.z) < 2.4 && t > 0.2;
    M.physicsMove(c, dt);
    if (Math.hypot(c.pos.x - x, c.pos.z - z) > 4) return c;
  }
  return Math.hypot(c.pos.x - x, c.pos.z - z) > 4 ? c : null;
}
const free = (x, y, z) => {
  for (let k = 0; k < 16; k++) if (run(x, y, z, (k / 16) * Math.PI * 2)) return true;
  return false;
};
/** All the heights an otter could stand at over a point. */
function floors(x, z) {
  const out = new Set([M.isWater(x, z) ? Math.max(M.terrainH(x, z), M.FLOAT) : M.terrainH(x, z)]);
  for (const b of M.boxes)
    if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z) out.add(M.topOf(b, x, z));
  // (not inside something)
  return [...out].filter(
    (y) =>
      !M.boxes.some(
        (b) =>
          x > b.min.x &&
          x < b.max.x &&
          z > b.min.z &&
          z < b.max.z &&
          y + 1.4 > b.min.y &&
          M.topOf(b, x, z) - y > 0.45,
      ),
  );
}

test('the map is the same every time it is built', () => {
  const again = load();
  assert.equal(JSON.stringify(again.boxes), JSON.stringify(M.boxes));
});

test('nobody can get stuck anywhere', () => {
  const bad = [];
  let n = 0;
  const E = M.EDGE;
  for (let x = -E + 0.7; x < E; x += 1.7)
    for (let z = -E + 0.7; z < E; z += 1.7) {
      const town = x > -101 && x < 52 && z > -101 && z < 52;
      // the open country is looked at more coarsely
      if (!town && (Math.round(x * 10) + Math.round(z * 10)) % 3) continue;
      for (const y of floors(x, z)) {
        n++;
        if (!free(x, y, z)) bad.push([x.toFixed(1), y.toFixed(2), z.toFixed(1)]);
      }
    }
  assert.ok(n > 8000, `only ${n} places looked at`);
  assert.deepEqual(bad, []);
});

test('every outside stair leads onto its roof', () => {
  for (const s of M.MAP.stairs) {
    const [dx, dz] = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }[s.way];
    const c = otter(s.x - dx * 0.8, s.y, s.z - dz * 0.8);
    for (
      let t = 0;
      t < 4 && (c.pos.x - s.x) * dx + (c.pos.z - s.z) * dz < s.run + s.landing * 0.5;
      t += 1 / 60
    ) {
      c.wish.set(dx, 0, dz);
      M.physicsMove(c, 1 / 60);
    }
    assert.ok(Math.abs(c.pos.y - s.y - s.up) < 0.15, `stairs at ${s.x}, ${s.z} end at ${c.pos.y}`);
    // and from the landing it can step across to the roof beside it
    const over = [0, 1, 2, 3].some((k) => {
      const d = run(c.pos.x, c.pos.y, c.pos.z, (k * Math.PI) / 2, 1.1, false);
      const m = d || c;
      return d && Math.abs(m.pos.y - s.y - s.up) < 0.5;
    });
    assert.ok(over, `nothing to step onto from the stairs at ${s.x}, ${s.z}`);
  }
});

test('out of the lake by the slipways, the piers and the beaches', () => {
  for (const [x, z, way] of [
    [30, 47.3, -Math.PI / 2],
    [47.3, 40, Math.PI],
    [80, 22.5, -Math.PI / 2],
    [34.5, 84, Math.PI],
    [70, 26, Math.PI],
    [24, 66, -Math.PI / 2],
  ]) {
    const c = otter(x, M.FLOAT, z);
    for (let t = 0; t < 12; t += 1 / 60) {
      c.wish.set(Math.sin(way), 0, Math.cos(way));
      M.physicsMove(c, 1 / 60);
    }
    assert.ok(
      c.pos.y > -0.6 || Math.hypot(c.pos.x - x, c.pos.z - z) > 30,
      `still in the water: ${JSON.stringify(c.pos)}`,
    );
  }
});

test('nothing solid can be run, swum or thrown through', () => {
  const r = (a, b) => a + ((((Math.sin((k += 1.37) * 12.9898) * 43758.5453) % 1) + 1) % 1) * (b - a);
  let k = 0;
  for (let i = 0; i < 1500; i++) {
    const [x, z] = [r(-100, 60), r(-100, 60)];
    const ys = floors(x, z);
    if (!ys.length) continue;
    const c = otter(x, ys[0], z);
    c.wantSprint = true;
    const way = r(0, 6.28);
    for (let t = 0; t < 1.5; t += 1 / 20) {
      c.wish.set(Math.sin(way), 0, Math.cos(way));
      c.wantJump = r(0, 1) < 0.05;
      M.physicsMove(c, 1 / 20);
      for (const b of M.near(c.pos.x, c.pos.z)) {
        const inside =
          c.pos.x > b.min.x + 0.02 &&
          c.pos.x < b.max.x - 0.02 &&
          c.pos.z > b.min.z + 0.02 &&
          c.pos.z < b.max.z - 0.02;
        assert.ok(
          !inside || c.pos.y + 1.35 < b.min.y || M.topOf(b, c.pos.x, c.pos.z) - c.pos.y < 0.5,
          `inside a solid at ${JSON.stringify(c.pos)}`,
        );
      }
    }
  }
});

test('crates can stand on every roof they are put on', () => {
  assert.ok(M.roofTops.length >= 7);
  for (const p of M.roofTops) assert.ok(Math.abs(M.groundAt(p.x, p.z, p.y + 0.2) - p.y) < 0.02);
});

test('the bots find a way to every crate on a roof, and back from everywhere', () => {
  const { NAV } = M;
  NAV.build();
  const n = NAV.X.length;
  assert.ok(n > 30000, `only ${n} spots`);
  for (const p of M.roofTops) assert.ok(NAV.reachable(p), `no way onto the roof at ${p.x}, ${p.z}`);
  // from which spots can the square be reached? (the ways walked backwards)
  const back = Array.from({ length: n }, () => []);
  for (let a = 0; a < n; a++)
    for (let d = 0; d < 8; d++) if (NAV.ways[a * 8 + d] >= 0) back[NAV.ways[a * 8 + d]].push(a);
  const home = new Uint8Array(n);
  const list = [0];
  home[0] = 1;
  while (list.length)
    for (const a of back[list.pop()])
      if (!home[a]) {
        home[a] = 1;
        list.push(a);
      }
  const lost = [];
  for (let a = 0; a < n; a++) if (!home[a]) lost.push(`${NAV.X[a]}, ${NAV.Y[a].toFixed(1)}, ${NAV.Z[a]}`);
  assert.deepEqual(lost, []);
});
