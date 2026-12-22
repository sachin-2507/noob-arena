// The race meeting's surroundings put together: the sky and its light, the land, what is built beside the track, and
// the woods. Built once from the course.
import { TRACK_W } from './course.js';
import { C as RULES } from './sim.js';
import { buildLand, HOOVES } from './land.js';
import { buildTrackside } from './trackside.js';
import { range, outside, field, woods } from './hills.js';

const { LOW, C } = REAL;

// a fine summer afternoon with the sun well over to one side
export const SUN = { dir: [-0.62, 0.52, -0.42], color: '#ffe7c4', power: 3.5 };
const SKY = {
  top: '#2c62ad',
  mid: '#7fb0e0',
  low: '#dce8f0',
  ground: '#6f7a58',
  sun: { dir: SUN.dir, color: '#ffe9c6', power: 1.5, size: 0.02, halo: 0.42 },
  clouds: 0.46,
  cloud: '#ffffff',
  shade: '#9fb0c4',
};

/** Where trees grow: woods beyond the rails, a few copses in the middle, clear views across the course. */
function plant(c, clear) {
  const rnd = REAL.rng(1234);
  const G = c.grid;
  const [w, h] = [(G.nx - 1) * G.cell, (G.nz - 1) * G.cell];
  const inside = (x, z) => {
    let k = false;
    for (let i = 0, j = c.N - 4; i < c.N; j = i, i += 4)
      if (
        c.pz[i] > z !== c.pz[j] > z &&
        x < ((c.px[j] - c.px[i]) * (z - c.pz[i])) / (c.pz[j] - c.pz[i]) + c.px[i]
      )
        k = !k;
    return k;
  };
  const list = [];
  const cells = new Map();
  const free = (x, z, r) => {
    const [i, j] = [Math.floor(x / 6), Math.floor(z / 6)];
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const t of cells.get(`${i + a},${j + b}`) || [])
          if (Math.hypot(t.x - x, t.z - z) < r) return false;
    return true;
  };
  const want = LOW ? 620 : 1500;
  for (let k = 0; k < want * 7 && list.length < want; k++) {
    const x = G.x0 + 4 + rnd() * (w - 8);
    const z = G.z0 + 4 + rnd() * (h - 8);
    const near = c.nearestSample(x, z, 3);
    const d = near ? near.dist : 60;
    if (d < RULES.fence + 6) continue;
    if (c.distToStream(x, z).d < 6.5) continue;
    if (clear.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 4)) continue;
    const n =
      Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.024 - 0.6) +
      0.55 * Math.sin(x * 0.053 - z * 0.041) +
      0.3 * Math.sin(z * 0.11 + x * 0.07);
    const mid = d < 58 && inside(x, z);
    const edge = Math.min(1, Math.max(0, (d - 40) / 70));
    if (n < (mid ? 0.72 : 0.42 - edge * 0.75)) continue;
    // pines where the woods are thick and high, broad trees at their edge and in the open
    const deep = n + edge * 0.6;
    const p = rnd();
    let kind =
      deep > 1 && p < 0.72 ? 'pine' : p < 0.2 ? 'birch' : p < 0.8 ? 'oak' : p < 0.93 ? 'pine' : 'bush';
    if (!free(x, z, kind === 'bush' ? 2.2 : kind === 'pine' ? 3.6 : 4.6)) continue;
    const s = kind === 'bush' ? 1 + rnd() * 1.1 : 0.82 + rnd() * 0.55;
    const t = { kind, x, y: c.ground(x, z) - 0.12, z, s, sy: 0.92 + rnd() * 0.2, ry: rnd() * 6.28 };
    list.push(t);
    const key = `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(t);
  }
  // hedgerow bushes here and there along the outside of the rails
  for (let s = 0; s < c.L; s += LOW ? 9 : 4.5) {
    if (Math.sin(s * 0.043) + Math.sin(s * 0.017 + 2) < 0.35) continue;
    const i = c.index(s);
    for (const d of [-1, 1]) {
      const o = d * (RULES.fence + 5.2 + rnd() * 1.6);
      const [x, z] = [c.px[i] + c.nx[i] * o, c.pz[i] + c.nz[i] * o];
      const near = c.nearestSample(x, z, 3);
      if (!near || near.dist < RULES.fence + 3.6 || c.distToStream(x, z).d < 6) continue;
      if (clear.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1.5)) continue;
      list.push({
        kind: 'bush',
        x,
        y: c.ground(x, z) - 0.1,
        z,
        s: 1.1 + rnd() * 0.9,
        sy: 0.85 + rnd() * 0.3,
        ry: rnd() * 6.28,
      });
    }
  } // hedges between the fields, with a tree in them now and then
  for (let k = 0; k < (LOW ? 5000 : 14000); k++) {
    const x = G.x0 + rnd() * w;
    const z = G.z0 + rnd() * h;
    if (field(x, z).edge > 1.6) continue;
    const near = c.nearestSample(x, z, 3);
    if (near && near.dist < RULES.fence + 7) continue;
    if (c.distToStream(x, z).d < 6 || !free(x, z, LOW ? 3 : 2)) continue;
    if (clear.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 2)) continue;
    const kind = rnd() < 0.12 ? 'oak' : 'bush';
    list.push({
      kind,
      x,
      y: c.ground(x, z) - 0.1,
      z,
      s: kind === 'oak' ? 0.7 + rnd() * 0.4 : 1.2 + rnd() * 0.8,
      sy: 0.9 + rnd() * 0.3,
      ry: rnd() * 6.28,
    });
  }
  // and on over the hills, as far as single trees can be told apart
  const far = LOW ? 900 : 3400;
  let got = 0;
  for (let k = 0; k < far * 12 && got < far; k++) {
    const a = rnd() * 6.2832;
    const r = 200 + 340 * rnd() ** 0.8;
    const x = 18 + Math.sin(a) * r;
    const z = 96 + Math.cos(a) * r;
    if (x > G.x0 && x < G.x0 + w && z > G.z0 && z < G.z0 + h) continue;
    const y = outside(x, z);
    const slope =
      Math.hypot(outside(x + 8, z) - outside(x - 8, z), outside(x, z + 8) - outside(x, z - 8)) / 16;
    if (woods(x, z, y, slope) < 0.35) continue;
    got++;
    const kind = rnd() < 0.25 + y / 130 ? 'pine' : rnd() < 0.15 ? 'birch' : 'oak';
    list.push({ kind, x, y: y - 0.3, z, s: 0.85 + rnd() * 0.6, sy: 0.9 + rnd() * 0.25, ry: rnd() * 6.28 });
  }
  return list;
}
/** How deep in shade the ground is, from the trees over it. */
function shadeOf(trees) {
  const cells = new Map();
  for (const t of trees) {
    const r = (t.kind === 'bush' ? 1.3 : t.kind === 'pine' ? 2.9 : 3.6) * t.s;
    const key = `${Math.floor(t.x / 6)},${Math.floor(t.z / 6)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push([t.x, t.z, r]);
  }
  return (x, z) => {
    const [i, j] = [Math.floor(x / 6), Math.floor(z / 6)];
    let k = 0;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const [tx, tz, r] of cells.get(`${i + a},${j + b}`) || []) {
          const d = Math.hypot(tx - x, tz - z) / r;
          if (d < 1.5) k += (1 - d / 1.5) ** 1.2;
        }
    return Math.min(1, k * 1.25);
  };
}

/** step(0..1): says how far it is and lets the page breathe. */
export async function buildWorld(scene, course, renderer, camera, step) {
  const c = course;
  const bin = [];
  const keep = (o) => (bin.push(o), o);

  const dome = REAL.sky(SKY);
  scene.add(dome);
  scene.environment = REAL.env(renderer, dome, { gain: 0.62 });
  scene.fog = new THREE.FogExp2(C('#c3d3e2').getHex(), 0.00088);
  scene.fog.color.copy(C('#c3d3e2'));
  const sun = REAL.sunLight({ ...SUN, span: LOW ? 24 : 40 });
  scene.add(sun, sun.target);
  const sky = new THREE.HemisphereLight(0xbcd4ee, 0x77784a, 0.42);
  scene.add(sky);

  await step(0.08);
  const { clear, fences, seats } = await buildTrackside(scene, c, keep, (k) => step(0.08 + k * 0.32));
  const trees = plant(c, clear);
  const standAt = seats.at;
  scene.add(range(renderer, sun, sky, keep));
  const wood = REAL.grove(renderer, trees, {
    sun,
    sky,
    environment: scene.environment,
    opts: { oak: { full: 1 }, birch: { full: 0.7 } },
  });
  scene.add(wood);
  // (from here on nothing is drawn until the end: the shaders are made while the ground is laid)
  REAL.order(renderer, scene, camera);
  await step(0.44);
  const land = buildLand(scene, c, {
    keep,
    shade: shadeOf(trees),
    tidy: (x, z) => Math.max(0, 1 - Math.max(0, Math.hypot(x - standAt.x, z - standAt.z) - 34) / 26),
  });
  REAL.order(renderer, scene, camera);
  await step(0.66);

  const way = new THREE.Vector3();
  let heat = 0;
  return {
    sun,
    fences,
    trees,
    /** focus: what the camera follows; riders: views of the horses; loud 0..1: how excited the stand is. */
    update(camera, focus, t, dt, riders, loud) {
      REAL.tick(dt);
      camera.getWorldDirection(way);
      const l = Math.hypot(way.x, way.z) || 1;
      sun.follow(focus.x + (way.x / l) * (LOW ? 8 : 16), focus.z + (way.z / l) * (LOW ? 8 : 16), focus.y);
      land.update(camera.position.x, camera.position.z, way.x / l, way.z / l);
      wood.userData.update(camera);
      HOOVES.value.forEach((h, i) => {
        const r = riders[i];
        if (!r) h.set(0, 0, 0);
        else h.set(r.x, r.z, r.air ? 0 : 1);
      });
      heat += (loud - heat) * (1 - Math.exp(-dt * 2));
      seats.cheer(t, heat, camera.position);
      const near = (id) => {
        const s = c.jumps.find((j) => j.id === id).s;
        return riders.some(
          (r) => r && Math.abs(((r.s - s + c.L * 1.5) % c.L) - c.L / 2) < 26 && Math.abs(r.d) < TRACK_W,
        );
      };
      fences.update(dt, (id) => !near(id));
    },
    dispose() {
      wood.userData.dispose();
      for (const d of bin) d.dispose && d.dispose();
    },
  };
}
