// The three 160 m districts of Dead Sprint, built from the scenery kit (real.js) and the cars (cars.js):
//   1. Quarantine City    a sealed-off quarter burning at dusk: wet streets, wrecks, blast walls, dead windows
//   2. Harbor Lockdown    a container port in the rain: gantry crane, moored freighter, lighthouse
//   3. Pinewood Outbreak  a ranger camp in misty golden woods: log cabins, fire tower, dirt tracks
// What the game itself needs (walls for people and bullets, ramps, beacons, barrels, pickups) is listed beside
// each thing that is built, so what you see is what you bump into.
import { MAPS_META, ROAD_X, ROAD_Z, mulberry } from './logic.js';
import { createRescueChopper } from './models.js';

const { Batch, vm, mat, props, hash } = REAL;
const PI = Math.PI;
const steel = (o) => vm('steel', { rough: 0.5, metal: 0.6, ...o });
const plain = (o) => vm('plain', o);
const TALL = 5.5; // the walls round a district

/* ---------------- the air and the light of each place ---------------- */
const AIR = {
  city: {
    sky: {
      top: '#1d2a44',
      mid: '#566078',
      low: '#b8866a',
      ground: '#4a3f3a',
      sun: { dir: [-0.86, 0.2, 0.28], color: '#ffb070', power: 1.1, size: 0.03, halo: 0.5 },
      glow: { dir: [-0.9, 0.3], color: '#ff7a34', power: 0.42, high: 0.16 },
      clouds: 0.62,
      cloud: '#c79a86',
      shade: '#3c4256',
    },
    env: 0.62,
    fog: ['#8b6d5f', 34, 230],
    hemi: ['#8f9dbd', '#4a3a30', 0.42],
    sun: { dir: [-0.8, 0.44, 0.27], color: '#ffb98a', power: 1.75 },
    lamp: '#ffc98a',
    air: ['embers', 'ash'],
  },
  docks: {
    sky: {
      top: '#39454f',
      mid: '#5f6d78',
      low: '#8d9aa2',
      ground: '#3c444a',
      sun: { dir: [0.4, 0.5, -0.6], color: '#dfe8ee', power: 0.35, size: 0.001, halo: 0.7 },
      clouds: 0.98,
      cloud: '#8a969f',
      shade: '#46525c',
      drift: 0.02,
    },
    env: 0.72,
    fog: ['#76848d', 22, 215],
    hemi: ['#a9bac6', '#4a5054', 0.8],
    sun: { dir: [0.45, 0.75, -0.4], color: '#cfdde6', power: 0.95 },
    lamp: '#ffd9a0',
    air: ['rain'],
  },
  forest: {
    sky: {
      top: '#4f7fae',
      mid: '#a9bcc0',
      low: '#f0dcb4',
      ground: '#6d6c55',
      sun: { dir: [0.72, 0.3, -0.42], color: '#ffe0ac', power: 1.5, size: 0.013, halo: 0.95 },
      glow: { dir: [0.72, -0.42], color: '#ffb65c', power: 0.3, high: 0.22 },
      clouds: 0.42,
      cloud: '#fff0d8',
      shade: '#a5a7a4',
    },
    env: 0.7,
    fog: ['#c2bda4', 12, 165],
    hemi: ['#c9d8dc', '#5a5136', 0.5],
    sun: { dir: [0.72, 0.42, -0.42], color: '#ffdba8', power: 2.2 },
    lamp: '#ffb45e',
    air: ['dust'],
  },
};

const unit = new THREE.BoxGeometry(1, 1, 1);
const proxyMat = new THREE.MeshBasicMaterial();

/** A picture used once by a map. */
const signTex = (w, h, draw) => REAL.canvas(w, h, draw);

export function buildOpenWorldMap(scene, mapId = 'city', renderer = null) {
  const meta = MAPS_META.find((m) => m.id === mapId) || MAPS_META[0];
  mapId = meta.id;
  const air = AIR[mapId];
  const group = new THREE.Group();
  const colliders = [];
  const solidMeshes = [];
  const ramps = [];
  const beacons = [];
  const pickups = [];
  const barrels = [];
  const minimapBuildings = [];
  const minimapRoads = [];
  const sirenLights = [];
  const lights = [];
  const glows = [];
  const fires = [];
  const smoke = [];
  const junk = [];
  const rnd = mulberry(mapId === 'city' ? 101 : mapId === 'docks' ? 202 : 303);
  const track = (x) => {
    junk.push(x);
    return x;
  };

  /* the scenery is collected in four quarters, so what lies behind you is not drawn */
  const quarters = [0, 1, 2, 3].map(() => new Batch());
  const at = (x, z) => quarters[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)];
  const low = new Batch(); // things that lie on the ground and throw no shadow

  /** Something solid: people walk round it (or on it, topY high), bullets stop at it. */
  const solid = (
    x,
    z,
    w,
    d,
    h,
    { y = 0, topY = y + h, bullets = true, walk = true, mm, roof = false } = {},
  ) => {
    const box = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
    if (walk) colliders.push({ ...box, topY, active: true });
    if (bullets) {
      const m = new THREE.Mesh(unit, proxyMat);
      m.position.set(x, y + h / 2, z);
      m.scale.set(w, h, d);
      m.updateMatrixWorld();
      solidMeshes.push(m);
    }
    if (mm) minimapBuildings.push({ ...box, color: mm, roof });
  };
  /** A turned box, as the upright one round it. */
  const turned = (x, z, w, d, ry, h, o) => {
    const c = Math.abs(Math.cos(ry));
    const s = Math.abs(Math.sin(ry));
    solid(x, z, w * c + d * s, w * s + d * c, h, o);
  };
  const fire = (x, y, z, s, r = 8) => {
    fires.push([x, y, z, s]);
    lights.push({ x, z, r, color: '#ff8a3a', power: 3.4 });
    glows.push({ x, y: y + s * 0.6, z, r: s * 6, color: '#ff7a28', power: 0.4 });
  };
  const lampAt = (p, r = 13, power = 2.6) => {
    lights.push({ x: p.x, z: p.z, r, color: air.lamp, power });
    glows.push({ x: p.x, y: p.y, z: p.z, r: 2.6, color: air.lamp, power: 0.5 });
  };

  /* ---------------- air, sky, light ---------------- */
  scene.background = null;
  scene.fog = new THREE.Fog(REAL.C(air.fog[0]), air.fog[1], air.fog[2]);
  const dome = REAL.sky(air.sky);
  track(dome.material);
  group.add(dome);
  if (renderer) scene.environment = REAL.env(renderer, dome, { gain: air.env, key: `ds-${mapId}` });
  const sun = track(REAL.sunLight({ ...air.sun, span: REAL.LOW ? 24 : 36 }));
  group.add(sun, sun.target);
  group.add(new THREE.HemisphereLight(REAL.C(air.hemi[0]), REAL.C(air.hemi[1]), air.hemi[2]));

  const roadW = 12;
  for (const x of ROAD_X)
    minimapRoads.push({
      minX: x - roadW / 2,
      maxX: x + roadW / 2,
      minZ: mapId === 'docks' ? -73 : -79,
      maxZ: 79,
    });
  for (const z of ROAD_Z)
    minimapRoads.push({ minX: -79, maxX: 79, minZ: z - roadW / 2, maxZ: z + roadW / 2 });

  /** A flat rectangle of ground. */
  const flat = (m, x0, z0, x1, z1, y, color) =>
    low.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color);

  /* ---------------- shared pieces ---------------- */
  /** A ramp up to a roof: high end against the wall. dir says which way is up. */
  const addRamp = ({ x, z, width, length, topY, dir }) => {
    const isZ = dir === 'N' || dir === 'S';
    const sx = isZ ? width : length;
    const sz = isZ ? length : width;
    ramps.push({
      minX: x - sx / 2,
      maxX: x + sx / 2,
      minZ: z - sz / 2,
      maxZ: z + sz / 2,
      axis: isZ ? 'z' : 'x',
      y0: dir === 'N' || dir === 'W' ? topY : 0,
      y1: dir === 'N' || dir === 'W' ? 0 : topY,
    });
    const b = at(x, z);
    // here -z is up the ramp
    b.at(x, 0, z, { N: 0, S: PI, W: PI / 2, E: -PI / 2 }[dir]);
    const W = width / 2;
    const L = length / 2;
    const deck =
      mapId === 'forest'
        ? vm('planks', { macro: 0.2, tile: 1.6 })
        : mapId === 'docks'
          ? vm('metalPlate', { macro: 0.2, tile: 1.4, wet: 0.5 })
          : vm('concrete', { macro: 0.3, tile: 2.4, wet: 0.35 });
    const side =
      mapId === 'forest'
        ? vm('planks', { macro: 0.2 })
        : mapId === 'docks'
          ? vm('metalSheet', { macro: 0.2, foot: 0.5, rough: 0.9, metal: 0.3 })
          : vm('concrete', { macro: 0.3, foot: 0.8 });
    const tone = mapId === 'forest' ? '#8f816d' : mapId === 'docks' ? '#8f979c' : '#b3b1ac';
    b.quad(deck, [-W, 0.02, L], [W, 0.02, L], [W, topY, -L], [-W, topY, -L], tone);
    for (const s of [-1, 1]) {
      const p = s * (W - 0.02);
      if (s > 0) b.quad(side, [p, 0, L], [p, 0, -L], [p, topY, -L], [p, 0.02, L], tone);
      else b.quad(side, [p, 0, -L], [p, 0, L], [p, 0.02, L], [p, topY, -L], tone);
    }
    // kerbs along both edges, and battens for the feet
    const len = Math.hypot(length, topY);
    const a = Math.atan2(topY, length);
    const K = mapId === 'forest' ? vm('logs', { local: true }) : steel({ rough: 0.55 });
    b.at(0, topY / 2, 0, 0, a);
    for (const s of [-1, 1]) {
      if (mapId === 'forest') b.cyl(K, s * (W - 0.08), 0.06, 0, 0.09, 0.09, len, '#8a6c4c', 8, PI / 2);
      else {
        b.box(K, s * (W - 0.06), 0.07, 0, 0.1, 0.14, len, mapId === 'docks' ? '#b58a2e' : '#6a7074');
      }
    }
    if (mapId !== 'city')
      for (let i = 1; i < 16; i++)
        b.box(
          mapId === 'forest' ? side : K,
          0,
          0.012,
          len / 2 - (i * len) / 16,
          width - 0.3,
          0.035,
          0.06,
          mapId === 'forest' ? '#7b6142' : '#7f878c',
          'y',
        );
    b.pop();
    b.pop();
  };
  const roofs = [];
  /** A low building whose roof you can stand on, with its ramp. */
  const rooftop = (r, build) => {
    roofs.push(r);
    solid(r.x, r.z, r.w, r.d, r.h, { mm: '#6a6f75', roof: true });
    const b = at(r.x, r.z);
    b.at(r.x, 0, r.z);
    build(b, r);
    b.pop();
    const length = 9.2;
    const base = { width: 5, length, topY: r.h };
    if (r.rampDir === 'S') addRamp({ x: r.x, z: r.z + r.d / 2 + length / 2, dir: 'N', ...base });
    else if (r.rampDir === 'N') addRamp({ x: r.x, z: r.z - r.d / 2 - length / 2, dir: 'S', ...base });
    else if (r.rampDir === 'E') addRamp({ x: r.x + r.w / 2 + length / 2, z: r.z, dir: 'W', ...base });
    else addRamp({ x: r.x - r.w / 2 - length / 2, z: r.z, dir: 'E', ...base });
  };
  /** A car somebody left. siren: its lights are still going. */
  const car = (kind, x, z, ry, o = {}) => {
    const b = at(x, z);
    CARS.add(b, kind, x, 0, z, ry, o);
    const s = CARS.SIZES[kind];
    turned(x, z, s.wid + 0.1, s.len, ry, 1.3, { topY: 1.35 });
    if (o.siren) {
      const p = (dx) => ({
        x: x + Math.cos(ry) * dx,
        y: s.hgt + 0.14,
        z: z - Math.sin(ry) * dx,
      });
      const sRed = REAL.halos([{ ...p(0.42), r: 3.6, color: '#ff1c12', power: 1.3 }]);
      const sBlue = REAL.halos([{ ...p(-0.42), r: 3.6, color: '#1c5cff', power: 1.5 }]);
      for (const h of [sRed, sBlue]) {
        track(h.geometry);
        track(h.material);
        group.add(h);
      }
      sirenLights.push({ sRed, sBlue, phase: x * 1.3 });
      lights.push({ x: x - 2, z, r: 7, color: '#ff3a2a', power: 0.7 });
      lights.push({ x: x + 2, z, r: 7, color: '#3a6cff', power: 0.8 });
    }
    if (o.burning) {
      const f = 1.1;
      fire(x + Math.sin(ry) * f, 0.75, z + Math.cos(ry) * f, 1.15, 10);
      fires.push([x - Math.sin(ry) * 0.5, 0.95, z - Math.cos(ry) * 0.5, 0.9]);
      smoke.push([x, 1.2, z, 1.5]);
    }
  };
  /** Concrete barriers in a row along their own x. */
  const jersey = (x, z, ry, l = 3) => {
    props.jersey(at(x, z), x, 0, z, ry, l);
    turned(x, z, l, 0.55, ry, 0.82, { topY: 0.9 });
  };
  const sandbags = (x, z, ry, n = 5, rows = 4) => {
    props.sandbags(at(x, z), x, 0, z, ry, n, rows);
    turned(x, z, n * 0.6, 0.45, ry, rows * 0.2, { topY: Math.max(0.9, rows * 0.2) });
  };
  const crate = (x, z, ry, s, h = s, y = 0) => {
    props.crate(at(x, z), x, y, z, ry, s, undefined, h);
    if (!y) turned(x, z, s, s, ry, h, { topY: h });
  };
  /** A guard tower in a corner, filling its 4.5 m square. */
  const guardTower = (x, z) => {
    const b = at(x, z);
    solid(x, z, 4.5, 4.5, 11, { mm: '#565c63' });
    b.at(x, 0, z);
    const wood = mapId === 'forest';
    const W = wood ? vm('planks', { macro: 0.25, foot: 0.6 }) : vm('concrete', { macro: 0.3, foot: 0.8 });
    const col = wood ? '#8f7452' : '#a3a5a6';
    b.box(W, 0, 3.9, 0, 4.4, 7.8, 4.4, col, 'yY');
    for (const s of [-1, 1])
      for (const q of [-1, 1])
        b.box(
          wood ? vm('wood') : W,
          s * 2.15,
          3.95,
          q * 2.15,
          0.34,
          7.9,
          0.34,
          wood ? '#6d5338' : '#8d9092',
          'y',
        );
    b.box(W, 0, 7.95, 0, 5.4, 0.3, 5.4, wood ? '#7b6142' : '#8d9092');
    // the cabin: low walls, glass, an overhanging roof
    const S = steel({ rough: 0.55 });
    const G = plain({ rough: 0.06, metal: 0.4, env: 1.6 });
    b.box(wood ? W : S, 0, 8.6, 0, 3.6, 1, 3.6, wood ? col : '#5c6468', 'y');
    b.box(G, 0, 9.65, 0, 3.4, 1.1, 3.4, '#26313a', 'yY');
    for (const s of [-1, 1])
      for (const q of [-1, 1]) b.box(S, s * 1.72, 9.6, q * 1.72, 0.14, 1.3, 0.14, '#3f474b', 'yY');
    b.box(S, 0, 10.35, 0, 4.7, 0.22, 4.7, '#454d50');
    for (const [ax, az, l, r] of [
      [0, 2.6, 5.3, 0],
      [0, -2.6, 5.3, 0],
      [2.6, 0, 5.3, PI / 2],
      [-2.6, 0, 5.3, PI / 2],
    ]) {
      b.at(ax, 8.1, az, r);
      for (const v of [0.5, 1]) b.bar(S, [-l / 2, v, 0], [l / 2, v, 0], 0.025, '#767d80');
      for (let i = 0; i <= 4; i++)
        b.bar(S, [-l / 2 + (i * l) / 4, 0, 0], [-l / 2 + (i * l) / 4, 1, 0], 0.025, '#767d80');
      b.pop();
    }
    b.pop();
    // its searchlight looks at the middle of the district
    const a = Math.atan2(-x, -z);
    const p = { x: x + Math.sin(a) * 2.7, y: 10.75, z: z + Math.cos(a) * 2.7 };
    b.at(x + Math.sin(a) * 2.3, 10.7, z + Math.cos(a) * 2.3, a, PI / 2 + 0.25);
    b.cyl(S, 0, 0, 0, 0.2, 0.3, 0.5, '#2d3235', 14);
    b.cyl(REAL.glowMat(), 0, 0.26, 0, 0.26, 0.26, 0.02, '#fff0d0', 14);
    b.pop();
    glows.push({ ...p, r: 6, color: '#ffe9c4', power: 0.7 });
  };

  /* ================================ the city ================================ */
  if (mapId === 'city') {
    const BLOCK = [
      [-80, -52],
      [-40, -6],
      [6, 40],
      [52, 80],
    ];
    const BLOCKZ = [
      [-80, -54],
      [-42, -6],
      [6, 40],
      [52, 80],
    ];
    flat(
      mat('asphalt', { vc: true, macro: 0.28, wet: 0.5, puddles: 0.5, tile: 3.6 }),
      -82,
      -82,
      82,
      82,
      0,
      '#a5a5a8',
    );
    const kerb = vm('concrete', { macro: 0.25, tile: 1.6, wet: 0.4 });
    const slabs = mat('concreteFloor', { vc: true, macro: 0.3, wet: 0.45, puddles: 0.3, slab: 1.6 });
    for (const [x0, x1] of BLOCK)
      for (const [z0, z1] of BLOCKZ) {
        flat(slabs, x0, z0, x1, z1, 0.035, '#b9b8b4');
        const w = x1 - x0;
        const d = z1 - z0;
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        low.box(kerb, cx, 0.022, z0 - 0.1, w + 0.4, 0.045, 0.24, '#a6a6a4', 'y');
        low.box(kerb, cx, 0.022, z1 + 0.1, w + 0.4, 0.045, 0.24, '#a6a6a4', 'y');
        low.box(kerb, x0 - 0.1, 0.022, cz, 0.24, 0.045, d, '#a6a6a4', 'y');
        low.box(kerb, x1 + 0.1, 0.022, cz, 0.24, 0.045, d, '#a6a6a4', 'y');
      }
    // lane lines, stop lines and crossings
    const Y = '#c9a34a';
    for (const [z0, z1] of BLOCKZ)
      for (const x of ROAD_X) {
        for (const s of [-0.14, 0.14]) REAL.line(low, x + s, 0.012, (z0 + z1) / 2, 0.11, z1 - z0 - 6, 0, Y);
        for (const s of [-5.6, 5.6]) REAL.line(low, x + s, 0.012, (z0 + z1) / 2, 0.1, z1 - z0 - 5);
        for (let z = z0 + 5; z < z1 - 4; z += 4.4)
          for (const s of [-2.9, 2.9]) REAL.line(low, x + s, 0.012, z, 0.12, 2);
      }
    for (const [x0, x1] of BLOCK)
      for (const z of ROAD_Z) {
        for (const s of [-0.14, 0.14]) REAL.line(low, (x0 + x1) / 2, 0.012, z + s, x1 - x0 - 6, 0.11, 0, Y);
        for (let x = x0 + 5; x < x1 - 4; x += 4.4)
          for (const s of [-2.9, 2.9]) REAL.line(low, x, 0.012, z + s, 2, 0.12);
      }
    for (const x of ROAD_X)
      for (const z of ROAD_Z)
        for (let i = -4.9; i <= 5; i += 1.09)
          for (const s of [-7.6, 7.6]) {
            REAL.line(low, x + i, 0.013, z + s, 0.55, 2.5);
            REAL.line(low, x + s, 0.013, z + i, 2.5, 0.55);
          }
    // tar over old cracks, manhole covers, drains
    const tar = plain({ rough: 0.35 });
    for (let i = 0; i < 26; i++) {
      const ns = rnd() < 0.5;
      const r = (ns ? ROAD_X : ROAD_Z)[Math.floor(rnd() * 3)] + (rnd() - 0.5) * 8;
      const q = (rnd() - 0.5) * 140;
      if (i % 3 === 0)
        low.cyl(steel({ rough: 0.6 }), ns ? r : q, 0.008, ns ? q : r, 0.36, 0.36, 0.02, '#4c4b49', 20);
      else
        low.box(
          tar,
          ns ? r : q,
          0.004,
          ns ? q : r,
          ns ? 0.9 + rnd() * 1.6 : 2 + rnd() * 4,
          0.006,
          ns ? 2 + rnd() * 4 : 0.9 + rnd() * 1.6,
          '#1b1c1e',
          'y',
        );
    }

    // buildings: [x, z, w, h, d, style, colour, more]
    const big = [
      [-64, -24, 14, 18, 12, 'brick', '#c9b0a4', { shop: 3.6, tank: true }],
      [-23, -24, 16, 22, 14, 'office', '#b5b8ba', { shop: 3.8 }],
      [23, -24, 16, 15, 14, 'brick', '#b08c80', { shop: 3.6, escape: 's' }],
      [64, -24, 14, 20, 12, 'plaster', '#b9b2a2', { shop: 3.6 }],
      [-64, 26, 14, 14, 12, 'plaster', '#a99f90', { shop: 3.6, escape: 'e' }],
      [64, 34, 14, 16, 12, 'brick', '#c4b5a8', { shop: 3.6, tank: true }],
      [-23, 72, 26, 13, 13, 'brick', '#a98d80', { shop: 3.6, blank: 's', escape: 'n' }],
      [23, 72, 26, 11, 13, 'plaster', '#b3a893', { shop: 3.6, blank: 's' }],
      [-64, 66, 14, 17, 14, 'office', '#a9aeb2', { shop: 3.8, blank: 'w' }],
      [63, 66, 15, 12, 14, 'brick', '#b79a8b', { shop: 3.6, blank: 'e' }],
      [-65, -67, 14, 16, 12, 'stone', '#c2bcae', { shop: 3.8, blank: 'nw' }],
      [66, -68, 13, 14, 12, 'plaster', '#a7a79f', { shop: 3.6, blank: 'ne' }],
    ];
    big.forEach(([x, z, w, h, d, style, color, o], i) => {
      solid(x, z, w, d, h, { mm: '#4b5058' });
      const b = at(x, z);
      b.at(x, 0.03, z);
      REAL.building(b, w, h, d, {
        style,
        color,
        seed: i + 3,
        lit: 0.05,
        wreck: 0.34,
        wet: 0.4,
        shut: 0.62,
        light: 1.1,
        ...o,
      });
      b.pop();
    });
    for (const [x, z, w, d, dir, color] of [
      [-23, 22, 14, 12, 'S', '#b9a190'],
      [23, 22, 14, 12, 'S', '#a5b0ab'],
      [-22, -64, 12, 10, 'S', '#b39a86'],
      [22, -66, 12, 10, 'E', '#a8a396'],
    ])
      rooftop({ x, z, w, d, h: 3.6, rampDir: dir }, (b, r) => {
        REAL.building(b, r.w, r.h, r.d, {
          style: x < 0 ? 'brick' : 'plaster',
          color,
          seed: Math.abs(x) + z + 200,
          shop: 3,
          lit: 0.1,
          wreck: 0.4,
          shut: 0.6,
          flat: true,
          awning: false,
          wet: 0.5,
        });
        REAL.acUnit(b, -r.w / 2 + 1.5, r.h, -r.d / 2 + 1.4, 0, 1);
        props.sandbags(b, r.w / 2 - 1.6, r.h, -r.d / 2 + 0.8, 0, 4, 2);
      });

    // blast walls and wire all round, a guard tower in each corner
    const T = vm('concrete', { macro: 0.35, foot: 0.8, tile: 2.2 });
    for (const [x, z, ry] of [
      [0, -81, 0],
      [0, 81, PI],
      [-81, 0, PI / 2],
      [81, 0, -PI / 2],
    ]) {
      solid(x, z, ry % PI ? 2 : 162, ry % PI ? 162 : 2, TALL, { walk: false });
      for (let i = 0; i < 108; i++) {
        const u = -81 + (i + 0.5) * 1.5;
        const px = x + Math.cos(ry) * u;
        const pz = z - Math.sin(ry) * u;
        const b = at(px, pz);
        const v = 0.86 + hash(i, z + x) * 0.24;
        const c = `rgb(${Math.round(178 * v)},${Math.round(177 * v)},${Math.round(173 * v)})`;
        b.at(px, 0, pz, ry, (hash(i, 4) - 0.5) * 0.012);
        const W = 0.735;
        b.quad(T, [-W, 0, 0.75], [W, 0, 0.75], [W, 0.35, 0.7], [-W, 0.35, 0.7], c);
        b.quad(T, [-W, 0.35, 0.7], [W, 0.35, 0.7], [W, 1.1, 0.26], [-W, 1.1, 0.26], c);
        b.quad(T, [-W, 1.1, 0.26], [W, 1.1, 0.26], [W, TALL - 0.6, 0.13], [-W, TALL - 0.6, 0.13], c);
        b.quad(
          T,
          [-W, TALL - 0.6, 0.13],
          [W, TALL - 0.6, 0.13],
          [W, TALL - 0.6, -0.13],
          [-W, TALL - 0.6, -0.13],
          c,
        );
        b.pop();
        if (i % 6 === 0)
          REAL.razor(
            b,
            x + Math.cos(ry) * (u + 3.75),
            TALL - 0.62,
            z - Math.sin(ry) * (u + 3.75),
            ry,
            9,
            0.9,
          );
      }
    }
    for (const x of [-76, 76]) for (const z of [-76, 76]) guardTower(x, z);

    // cars people left behind
    car('police', -4.6, 28, 0.12, { siren: true });
    car('sedan', 4.4, 15, -0.25, { color: '#6b2a24', flat: true });
    car('taxi', -28, 3.2, PI / 2 + 0.08, { color: '#c08a24' });
    car('police', 26, -3.4, PI / 2 - 0.1, { siren: true });
    car('van', -49, -16, 0.15, { color: '#c9c6bd', flat: true });
    car('police', 49, -22, -0.2, { siren: true });
    car('hatch', 13, -45, PI / 2 + 0.2, { burnt: true, burning: true });
    car('suv', -12.5, -51, PI / 2 - 0.12, { color: '#2f3a40' });
    car('pickup', 32, 49, PI / 2, { color: '#4a5a62', flat: true });
    car('sedan', -30, 43, PI / 2 + 0.3, { burnt: true });
    car('muscle', 41.8, 62, 0.05, { color: '#39424a' });
    car('hatch', -51, 70, 3.05, { color: '#8a8f8c' });

    // street lights, dead signals, and the rest of a street
    for (const x of ROAD_X)
      for (const z of ROAD_Z) {
        const b = at(x + 7.4, z + 7.4);
        const on = !(x === 0 && z === 0);
        const p = props.lamp(b, x + 7.4, 0, z + 7.4, x > 0 ? -PI / 2 : PI, { on, color: air.lamp });
        if (on) lampAt(p, 15, 3);
        solid(x + 7.4, z + 7.4, 0.3, 0.3, 6.6);
        props.signal(at(x - 7.3, z - 7.3), x - 7.3, 0, z - 7.3, PI / 2, { go: (x + z) % 3 ? -1 : 0 });
        solid(x - 7.3, z - 7.3, 0.26, 0.26, 5.6);
      }
    for (const [x, z] of [
      [-10.2, 9],
      [39, -7.6],
      [-41, 53.2],
      [53, 7.4],
    ]) {
      props.hydrant(at(x, z), x, 0.03, z);
      solid(x, z, 0.4, 0.4, 0.85, { topY: 0.9 });
    }
    for (const [x, z, ry] of [
      [-33.5, 34, PI / 2],
      [12, 38, 0.1],
      [-14, -9.2, PI],
      [55, -12, -PI / 2],
    ]) {
      props.dumpster(at(x, z), x, 0.03, z, ry, x > 0 ? '#2f4a3c' : '#3a4653');
      turned(x, z, 2, 1.4, ry, 1.35);
      props.bags(at(x, z), x + Math.cos(ry) * 1.7, 0.03, z - Math.sin(ry) * 1.7, 5);
    }
    for (const [x, z, ry] of [
      [-9.4, 60, PI / 2],
      [9.4, 54, -PI / 2],
      [-35, -8.5, PI],
    ]) {
      props.bench(at(x, z), x, 0.03, z, ry);
      turned(x, z, 1.75, 0.6, ry, 0.9, { topY: 0.95, bullets: false });
    }
    for (const [x, z] of [
      [-8, 54],
      [8.2, 25],
      [54, 41],
      [-37, 8],
    ]) {
      props.bin(at(x, z), x, 0.03, z);
      solid(x, z, 0.6, 0.6, 0.9, { topY: 0.95 });
    }
    // the checkpoint in front of the start, and road blocks further on
    jersey(-8.4, 46, 0.12);
    jersey(8.6, 41.6, -0.08);
    sandbags(9.4, 47, 0.5);
    jersey(-41, 1.8, PI / 2 + 0.1);
    jersey(40.6, -45, PI / 2);
    sandbags(-39, -52.5, 0.2, 6);
    jersey(-54.4, -40.6, 0);
    for (const [x, z, t] of [
      [-6.4, 45, 0],
      [6.2, 43, 0],
      [5.4, 40.4, 1.5],
      [-39.6, 4.4, 0],
      [38.6, -43, 0],
    ])
      props.cone(at(x, z), x, t ? 0.15 : 0, z, t);
    for (const [x, z, r] of [
      [-30.5, -15.6, 2.6],
      [31.5, -31.5, 2.2],
      [-56, 33, 2],
      [56, 41.5, 2.4],
      [14.6, 28.6, 1.6],
      [-12.6, 64.4, 2.2],
      [-57, -59, 2],
    ])
      props.rubble(at(x, z), x, 0.03, z, r, 26);
    // the filling station by its beacon
    {
      const b = at(64, 15);
      const S = vm('paint', { rough: 0.45, metal: 0.2, macro: 0.2 });
      for (const [x, z] of [
        [59.4, 12],
        [59.4, 19],
        [68.6, 12],
        [68.6, 19],
      ]) {
        b.box(S, x, 2.2, z, 0.34, 4.4, 0.34, '#c9c8c2', 'yY');
        solid(x, z, 0.4, 0.4, 4.4);
      }
      b.box(S, 64, 4.75, 15.5, 13, 0.7, 10.4, '#c9c8c2');
      b.box(S, 64, 4.75, 15.5, 13.06, 0.26, 10.46, '#9a2f22', 'yY');
      b.box(steel(), 64, 4.38, 15.5, 12.6, 0.05, 10, '#8f9598');
      for (const z of [12, 19])
        for (const x of [61, 67])
          b.box(REAL.glowMat(1.7), x, 4.34, z, 1.2, 0.03, 0.4, x === 61 ? '#eaf2ff' : '#2a2c2e');
      lights.push({ x: 61, z: 15.5, r: 11, color: '#dfeaff', power: 2 });
      for (const x of [61.6, 66.4]) {
        b.box(vm('concrete', { tile: 2 }), x, 0.1, 15.5, 1.1, 0.16, 3.6, '#b5b3ad');
        b.box(S, x, 0.98, 15.5, 0.62, 1.6, 1, '#d2d0c8', 'y');
        b.box(S, x, 1.66, 15.5, 0.66, 0.34, 1.04, '#9a2f22');
        b.box(plain({ rough: 0.1 }), x - 0.32, 1.25, 15.5, 0.02, 0.36, 0.7, '#101416');
        for (const s of [-1, 1])
          b.bar(
            plain({ rough: 0.6 }),
            [x - 0.34, 1.1, 15.5 + s * 0.42],
            [x - 0.42, 0.5, 15.5 + s * 0.6],
            0.022,
            '#141516',
          );
        solid(x, 15.5, 0.8, 1.4, 1.8);
      }
    }
    // the radio mast by its beacon
    lattice(at(-62, 11), -62, 0, 11, 1.7, 0.5, 34, '#8b3a2e', '#c9c6be');
    solid(-62, 11, 2.2, 2.2, 34, { mm: '#7d6a62' });
    glows.push({ x: -62, y: 34.6, z: 11, r: 7, color: '#ff2a1a', power: 1.2 });
    glows.push({ x: -62, y: 17, z: 11.6, r: 4, color: '#ff2a1a', power: 0.9 });

    // bare trees along the pavement
    const trees = [];
    for (const [x, z] of [
      [-8, 33],
      [8.2, 12],
      [-8, -15],
      [8, -36],
      [-38.6, 30],
      [38.4, 28],
      [-53.6, -9],
      [53.8, -38],
      [-20, 62.6],
      [22, 62.6],
      [-38, -56],
    ]) {
      trees.push({ kind: 'dead', x, z, s: 0.85 + rnd() * 0.35 });
      solid(x, z, 0.4, 0.4, 3, { bullets: false });
      low.box(vm('dirt', { tile: 2 }), x, 0.04, z, 1.3, 0.02, 1.3, '#6b5a48', 'y');
    }
    group.add(REAL.forest(trees));

    // the rest of the city beyond the wall, some of it on fire
    const far = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * PI * 2 + rnd() * 0.08;
      const r = 98 + (i % 3) * 22 + rnd() * 10;
      far.push([
        Math.cos(a) * r * 1.05,
        Math.sin(a) * r * 1.05,
        13 + rnd() * 16,
        14 + rnd() * 26 + (i % 3) * 12,
        12 + rnd() * 12,
        -a,
        ['#8a817b', '#7a7773', '#94857a', '#6e7075'][i % 4],
      ]);
    }
    group.add(REAL.farCity(far, { light: 0.5 }));
    for (const [x, z, s] of [
      [-104, 34, 12],
      [-92, -58, 9],
      [58, -112, 11],
      [106, 40, 9],
    ]) {
      smoke.push([x, 8, z, s]);
      fires.push([x, 9, z, 10]);
      glows.push({ x, y: 16, z, r: 46, color: '#ff6a24', power: 0.35 });
    }
  }

  /** A lattice mast, w0 wide at the foot and w1 at the top. */
  function lattice(b, x, y, z, w0, w1, h, c1, c2, r = 0.05) {
    const S = steel({ rough: 0.55, metal: 0.4 });
    b.at(x, y, z);
    const n = Math.round(h / 1.7);
    const W = (t) => (w0 + (w1 - w0) * t) / 2;
    const P = (i, k) => {
      const w = W(i / n);
      return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ][k % 4].map((q) => q * w);
    };
    for (let i = 0; i < n; i++) {
      const c = Math.floor((i / n) * 7) % 2 ? c2 : c1;
      const y0 = (i / n) * h;
      const y1 = ((i + 1) / n) * h;
      for (let k = 0; k < 4; k++) {
        const [ax, az] = P(i, k);
        const [bx, bz] = P(i + 1, k);
        const [cx, cz] = P(i + 1, k + 1);
        const [dx, dz] = P(i, k + 1);
        b.bar(S, [ax, y0, az], [bx, y1, bz], r, c, 5);
        b.bar(S, [bx, y1, bz], [cx, y1, cz], r * 0.6, c, 4);
        if ((i + k) % 2) b.bar(S, [ax, y0, az], [cx, y1, cz], r * 0.6, c, 4);
        else b.bar(S, [dx, y0, dz], [bx, y1, bz], r * 0.6, c, 4);
      }
    }
    b.pop();
  }

  /* ================================ the port ================================ */
  let beam = null;
  if (mapId === 'docks') {
    const Q = -74.6;
    flat(
      mat('concreteFloor', { vc: true, macro: 0.32, wet: 0.75, puddles: 0.62, tile: 4 }),
      -82,
      Q,
      82,
      82,
      0,
      '#a9aaa8',
    );
    const road = mat('asphalt', { vc: true, macro: 0.3, wet: 0.75, puddles: 0.5, tile: 3.6 });
    for (const x of ROAD_X) flat(road, x - 6, Q + 1.6, x + 6, 82, 0.012, '#a5a6a8');
    let e = -82;
    for (const x of [...ROAD_X, 88]) {
      for (const z of ROAD_Z) flat(road, e, z - 6, x - 6, z + 6, 0.012, '#a5a6a8');
      e = x + 6;
    }
    const Y = '#c79a3a';
    for (const x of ROAD_X)
      for (const s of [-5.6, 5.6])
        for (let z = -70; z < 78; z += 5)
          if (!ROAD_Z.some((r) => Math.abs(z - r) < 7)) REAL.line(low, x + s, 0.02, z, 0.16, 4.6, 0, Y);
    for (const z of ROAD_Z)
      for (const s of [-5.6, 5.6])
        for (let x = -78; x < 80; x += 5)
          if (!ROAD_X.some((r) => Math.abs(x - r) < 7)) REAL.line(low, x, 0.02, z + s, 4.6, 0.16, 0, Y);
    for (const z of [-70.8, -3.9 + 0])
      for (const s of [-0.5, 0.5])
        low.box(steel({ rough: 0.35 }), 0, 0.012, z + s * 1.2, z < -9 ? 160 : 60, 0.02, 0.09, '#6d6a66', 'y');
    // hatched no-go boxes
    for (const [x, z] of [
      [-23, 0],
      [23, 0],
      [0, 24],
    ])
      for (let i = -3; i <= 3; i++) REAL.line(low, x + i * 1.1, 0.021, z + (x ? -7.6 : 0), 0.22, 2.4, 0.7, Y);

    // the quay and the water
    const C = vm('concrete', { macro: 0.3, tile: 2.6, wet: 0.5, foot: 0.4 });
    const w = quarters[0];
    w.box(C, 0, 0.13, Q + 0.55, 164, 0.32, 1.1, '#9c9d9b', 'y');
    w.quad(C, [82, -5, Q], [-82, -5, Q], [-82, 0.29, Q], [82, 0.29, Q], '#7c7f7f');
    solid(0, Q + 0.2, 164, 0.5, 0.3, { walk: false });
    for (let x = -72; x <= 72; x += 12) {
      const b = at(x, Q);
      const S = steel({ rough: 0.5 });
      b.cyl(S, x, 0.52, Q + 0.55, 0.24, 0.19, 0.5, '#33383a', 14);
      b.cyl(S, x, 0.8, Q + 0.55, 0.3, 0.32, 0.14, '#3b4144', 14);
      for (const s of [-1, 1]) props.tyre(b, x + 5 + s * 0.75, -1.1, Q - 0.2, 0, 0.72);
    }
    const sea = new THREE.Mesh(
      track(new THREE.PlaneGeometry(520, 230).rotateX(-PI / 2)),
      track(REAL.water({ color: '#1c2b30', waves: 0.42, env: 1.2 })),
    );
    sea.position.set(0, -1.9, Q - 115);
    group.add(sea);

    // containers in stacks: real boxes filling exactly the space people cannot enter
    const COLS = ['#8c3a2c', '#2f5577', '#a8752c', '#3b6660', '#7d8286', '#5c2f2b', '#38506b'];
    let nc = 0;
    const stack = (b, x, y, z, sw, sh, sd, layers) => {
      const across = Math.max(1, Math.round(sd / 2.5));
      const D = sd / across;
      const H = sh / layers;
      const parts = sw > 13 && nc % 2 ? 1 : 2;
      for (let l = 0; l < layers; l++)
        for (let i = 0; i < across; i++) {
          const n = (nc + l + i) % 3 ? parts : 3 - parts;
          for (let k = 0; k < n; k++)
            props.container(
              b,
              x - sw / 2 + ((k + 0.5) * sw) / n,
              y + l * H,
              z - sd / 2 + (i + 0.5) * D,
              hash(nc, k) > 0.5 ? PI / 2 : -PI / 2,
              COLS[Math.floor(hash(nc++, l + 3) * COLS.length)],
              {
                w: D - 0.05,
                h: H - 0.01,
                l: sw / n - 0.06,
                name: nc % 6,
              },
            );
        }
    };
    for (const [x, z, sw, sh, sd] of [
      [-64, -22, 14, 7.8, 10],
      [-23, -24, 16, 7.8, 12.5],
      [23, -24, 14, 7.8, 10],
      [64, -20, 14, 7.8, 12.5],
      [-64, 34, 12.4, 7.8, 10],
      [64, 34, 14, 5.2, 10],
      [-24, 70, 24.6, 5.2, 7.5],
      [26, 71, 12.4, 5.2, 7.5],
      [-64, 64, 12.4, 5.2, 10],
    ]) {
      solid(x, z, sw, sd, sh, { mm: '#6d5146' });
      stack(at(x, z), x, 0, z, sw, sh, sd, Math.round(sh / 2.6));
    }
    for (const [x, z, sw, sd, dir] of [
      [-23, 22, 14, 10, 'S'],
      [23, 22, 14, 10, 'S'],
      [18, -60, 14, 10, 'S'],
      [-18, -62, 10, 10, 'W'],
    ])
      rooftop({ x, z, w: sw, d: sd, h: 3.2, rampDir: dir }, (b, r) => {
        stack(b, 0, 0, 0, r.w, 2.9, r.d, 1);
        const P = vm('metalPlate', { macro: 0.2, tile: 1.4, wet: 0.5 });
        b.box(P, 0, 3.06, 0, r.w + 0.1, 0.28, r.d + 0.1, '#8b9398');
        props.crate(b, -r.w / 2 + 1.2, r.h, -r.d / 2 + 1.1, 0.2, 1.1);
        props.drum(b, -r.w / 2 + 2.4, r.h, -r.d / 2 + 0.9, '#3d5a6b');
      });

    // the gantry crane
    {
      const b = quarters[0];
      const P = vm('paint', { rough: 0.5, metal: 0.25, macro: 0.3 });
      const col = '#b7852a';
      for (const x of [-15, 15]) {
        solid(x, -4, 1.8, 1.8, 18, { mm: '#b7852a' });
        lattice(b, x, 1.1, -4, 1.45, 1.45, 16.4, col, col, 0.1);
        b.box(P, x, 0.75, -4, 1.7, 0.7, 1.75, col);
        for (const s of [-0.5, 0.5])
          b.cyl(steel(), x, 0.32, -4 + s, 0.32, 0.32, 0.3, '#3a3d3f', 16, 0, PI / 2);
        for (let y = 1.4; y < 17; y += 0.35)
          b.bar(steel(), [x - 0.25, y, -3.1], [x + 0.25, y, -3.1], 0.018, '#8b8f92', 4);
        glows.push({ x, y: 18.6, z: -4, r: 3, color: '#ff2a1a', power: 0.9 });
      }
      b.at(-21, 17.6, -4, 0, 0, -PI / 2);
      lattice(b, 0, 0, 0, 1.9, 1.9, 42, col, col, 0.09);
      b.pop();
      const S = steel({ rough: 0.55 });
      b.box(S, 4, 16.35, -4, 4.4, 0.5, 2.6, '#4c5357');
      b.box(P, 8, 15.4, -4, 1.7, 1.9, 1.8, '#c9c6bd');
      b.box(plain({ rough: 0.06, metal: 0.4 }), 8, 15.4, -4, 1.74, 0.9, 1.84, '#1d2a30', 'yY');
      for (const s of [-1, 1])
        for (const q of [-1, 1])
          b.bar(S, [4 + s * 2, 16.2, -4 + q * 0.8], [4 + s * 2.4, 12.1, -4 + q * 0.9], 0.028, '#26292b', 5);
      b.box(P, 4, 11.95, -4, 6, 0.28, 2.3, '#a8412c');
      props.container(b, 4, 9.2, -4, PI / 2, '#2f5577', { name: 2 });
      const text = signTex(1024, 256, (g, tw, th) => {
        g.fillStyle = '#23343c';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = '#d8d5ca';
        g.lineWidth = 10;
        g.strokeRect(16, 16, tw - 32, th - 32);
        g.fillStyle = '#e6e3d8';
        g.font = '800 128px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('BERTH 4', tw / 2, th / 2 + 6, tw - 90);
      });
      const board = new THREE.Mesh(
        track(new THREE.PlaneGeometry(6.4, 1.6)),
        track(REAL.patch(new THREE.MeshStandardMaterial({ map: track(text), roughness: 0.5 }))),
      );
      board.position.set(-6, 17.6, -2.95);
      group.add(board);
    }

    // the warehouse by its beacon
    {
      const [x, z, W, D, H] = [68, 12, 17, 15, 8];
      solid(x, z, W, D, H, { mm: '#5a646b' });
      const b = at(x, z);
      const M = vm('metalSheet', { rough: 0.95, macro: 0.3, foot: 0.7, metal: 0.3, tile: 2.4 });
      const S = steel({ rough: 0.55 });
      b.at(x, 0, z);
      b.box(M, 0, H / 2, 0, W, H, D, '#8d9a9c', 'yY');
      b.quad(
        M,
        [-W / 2 - 0.4, H, D / 2 + 0.4],
        [W / 2, H, D / 2 + 0.4],
        [W / 2, H + 2, 0],
        [-W / 2 - 0.4, H + 2, 0],
        '#6f7a7e',
      );
      b.quad(
        M,
        [W / 2, H, -D / 2 - 0.4],
        [-W / 2 - 0.4, H, -D / 2 - 0.4],
        [-W / 2 - 0.4, H + 2, 0],
        [W / 2, H + 2, 0],
        '#6f7a7e',
      );
      b.quad(M, [-W / 2, H, -D / 2], [-W / 2, H, D / 2], [-W / 2, H + 2, 0], [-W / 2, H + 2, 0], '#8d9a9c');
      for (const q of [-3.6, 3.6]) {
        b.quad(
          vm('shutter', { macro: 0.2 }),
          [-W / 2 - 0.03, 0, q - 2.2],
          [-W / 2 - 0.03, 0, q + 2.2],
          [-W / 2 - 0.03, 4.4, q + 2.2],
          [-W / 2 - 0.03, 4.4, q - 2.2],
          '#a9a79e',
        );
        for (const s of [-2.3, 2.3]) b.box(S, -W / 2 - 0.05, 2.25, q + s, 0.2, 4.5, 0.2, '#b58a2e');
        b.box(S, -W / 2 - 0.05, 4.5, q, 0.2, 0.2, 4.8, '#b58a2e');
        const L = REAL.glowMat();
        b.box(S, -W / 2 - 0.3, 5.3, q, 0.5, 0.1, 0.6, '#33383a');
        b.box(L, -W / 2 - 0.35, 5.23, q, 0.36, 0.03, 0.46, air.lamp);
        lampAt({ x: x - W / 2 - 0.4, y: 5.2, z: z + q }, 10, 2.2);
      }
      b.pop();
    }

    // the freighter, moored
    {
      const b = new Batch();
      const H = vm('paint', { rough: 0.5, metal: 0.2, macro: 0.35, tile: 5 });
      const st = [
        [-30, 0.2, 0.1],
        [-28.5, 2.6, 1],
        [-25, 5.6, 3.2],
        [-19, 7.6, 6],
        [-10, 8, 7.6],
        [18, 8, 7.8],
        [25, 7.7, 6.2],
        [28.4, 7, 3.6],
      ];
      const rows = [
        [-3, 0.82, '#6e2a22'],
        [-0.6, 0.97, '#6e2a22'],
        [-0.58, 0.97, '#22303a'],
        [4.6, 1, '#22303a'],
        [7.6, 1, '#22303a'],
      ];
      for (const s of [-1, 1])
        for (let i = 0; i < st.length - 1; i++)
          for (let j = 0; j < rows.length - 1; j++) {
            const p = ([x, deck, wl], [y, k]) => {
              const t = Math.min(1, Math.max(0, (y + 3) / 8));
              const sheer = x < -18 ? (-18 - x) * 0.13 * Math.max(0, t) : 0;
              return [x - (x < -26 ? t * 1.6 : 0), y + (y > 4 ? sheer : 0), s * k * (wl + (deck - wl) * t)];
            };
            const q = [
              p(st[i], rows[j]),
              p(st[i + 1], rows[j]),
              p(st[i + 1], rows[j + 1]),
              p(st[i], rows[j + 1]),
            ];
            if (s < 0) q.reverse().push(q.shift());
            b.quad(H, ...q, rows[j + 1][2]);
          }
      b.quad(H, [28.4, -3, 5], [28.4, -3, -5], [28.4, 7.6, -7], [28.4, 7.6, 7], '#22303a');
      b.box(vm('metalPlate', { macro: 0.3 }), 2, 6.9, 0, 54, 0.2, 14.6, '#6d4a3f');
      // the white house aft, deck by deck
      const P = vm('paint', { rough: 0.45, macro: 0.25 });
      const G = plain({ rough: 0.06, metal: 0.4, env: 1.5 });
      for (let i = 0; i < 5; i++) {
        const w2 = i === 4 ? 6.4 : 8.6 - i * 0.3;
        b.box(P, 21, 8.4 + i * 2.6, 0, w2, 2.5, i === 4 ? 15.2 : 12.6 - i * 0.4, '#d6d6d0');
        b.box(P, 20.7, 9.75 + i * 2.6, 0, w2 + 1.2, 0.1, 14 - i * 0.2, '#b9bab6');
        for (let k = -4; k <= 4; k++) {
          const on = hash(i, k + 9) > 0.55;
          if (i < 4)
            b.box(
              on ? REAL.glowMat(1.3) : G,
              21 - w2 / 2 - 0.01,
              8.7 + i * 2.6,
              k * 1.3,
              0.04,
              0.62,
              0.62,
              on ? '#ffd9a0' : '#1a252b',
            );
          for (const s of [-1, 1])
            if (Math.abs(k) < 4 && i < 4)
              b.box(G, 21 + k * 0.95, 8.7 + i * 2.6, s * (6.31 - i * 0.2), 0.5, 0.6, 0.04, '#1a252b');
        }
      }
      b.box(G, 21, 19.3, 0, 6.5, 1.1, 15.3, '#1a252b', 'yY');
      b.box(P, 21, 20.25, 0, 7, 0.2, 15.8, '#c4c5c0');
      b.box(P, 25.8, 15.5, 0, 3, 8, 4, '#23465a');
      b.box(P, 25.8, 18, 0, 3.04, 1.3, 4.04, '#d9d5c8');
      lattice(b, 21, 20.3, 0, 1, 0.4, 7, '#d6d6d0', '#d6d6d0', 0.05);
      for (const s of [-1, 1]) b.ball(P, 23, 13.4, s * 7.3, [2.6, 0.75, 0.85], '#c9571f', 14);
      nc = 3;
      for (let i = 0; i < 5; i++) stack(b, -20.4 + i * 7.6, 7, 0, 6.2, 2.6 * (2 + (i % 2)), 13, 2 + (i % 2));
      for (const x of [-14.4, 1, 13]) {
        b.cyl(P, x + 0.2, 11, 0, 0.5, 0.4, 8, '#b7852a', 12);
        b.bar(P, [x + 0.2, 14.8, 0], [x - 6, 17.4, 0], 0.16, '#b7852a', 8);
      }
      b.box(P, -27, 8.8, 0, 0.12, 1, 6, '#22303a');
      const ship = new THREE.Group();
      ship.add(b.build({ cast: false, keep: track }));
      const name = signTex(1024, 128, (g, tw, th) => {
        g.clearRect(0, 0, tw, th);
        g.fillStyle = '#dcdad0';
        g.font = '800 104px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('NORTHERN GRACE', tw / 2, th / 2 + 4, tw - 20);
      });
      const nm = new THREE.Mesh(
        track(new THREE.PlaneGeometry(15, 1.9)),
        track(
          REAL.patch(new THREE.MeshStandardMaterial({ map: track(name), alphaTest: 0.4, roughness: 0.6 })),
        ),
      );
      nm.position.set(-8, 5, 8.12);
      ship.add(nm);
      ship.position.set(22, 0, -88);
      group.add(ship);
      glows.push({ x: 43, y: 28, z: -88, r: 5, color: '#ffffff', power: 0.9 });
      for (const x of [10, 26]) glows.push({ x, y: 14, z: -80, r: 4.5, color: '#ffe2b0', power: 0.6 });
      // her ropes
      const R = plain({ rough: 0.9 });
      for (const [x, X] of [
        [-4, -12],
        [-2, 0],
        [47, 48],
        [48, 60],
      ])
        for (let i = 0; i < 8; i++) {
          const p = (t) => [x + (X - x) * t, 7 - 6.3 * t - Math.sin(t * PI) * 1.1, -80.4 + 6.4 * t];
          quarters[X > 0 ? 1 : 0].bar(R, p(i / 8), p((i + 1) / 8), 0.055, '#8f8468', 5);
        }
    }

    // the lighthouse on its rocks, with a beam that really turns
    {
      const b = new Batch();
      const P = vm('plaster', { rough: 0.6, macro: 0.3, tile: 3 });
      const S = steel();
      for (let i = 0; i < 6; i++)
        b.cyl(P, 0, 2 + i * 3.6, 0, 2.7 - i * 0.2, 2.5 - i * 0.2, 3.6, i % 2 ? '#a2382c' : '#dcd9cf', 28);
      b.cyl(S, 0, 21.9, 0, 2.3, 2.3, 0.3, '#3a4145', 28);
      for (let i = 0; i < 16; i++)
        b.bar(
          S,
          [Math.cos(i * 0.3927) * 2.2, 22, Math.sin(i * 0.3927) * 2.2],
          [Math.cos(i * 0.3927) * 2.2, 23, Math.sin(i * 0.3927) * 2.2],
          0.03,
          '#4a5155',
          4,
        );
      b.cyl(
        plain({ rough: 0.05, metal: 0.3, transparent: true, opacity: 0.35 }),
        0,
        23.4,
        0,
        1.2,
        1.2,
        2.6,
        '#cfe0e6',
        16,
      );
      b.cyl(REAL.glowMat(), 0, 23.4, 0, 0.35, 0.35, 1.4, '#fff1c8', 12);
      b.cyl(S, 0, 25.2, 0, 1.5, 0.15, 1.2, '#8c2f26', 20);
      for (let i = 0; i < 22; i++) {
        const a = hash(i, 2) * 6.28;
        const d = 2.5 + hash(i, 3) * 5.5;
        b.geo(
          vm('rock', { local: false, macro: 0.25 }),
          REAL.rock(1 + (i % 4)),
          '#7b7f80',
          Math.cos(a) * d,
          -2.4 + hash(i, 5) * 0.8,
          Math.sin(a) * d,
          a,
          0,
          0,
          2.4 + hash(i, 6) * 2.2,
        );
      }
      const g = b.build({ keep: track });
      g.position.set(-68, 0, -90);
      group.add(g);
      const m = track(
        new THREE.MeshBasicMaterial({
          map: track(
            signTex(256, 4, (q, W) => {
              const l = q.createLinearGradient(0, 0, W, 0);
              l.addColorStop(0, 'rgba(255,255,255,.9)');
              l.addColorStop(0.3, 'rgba(255,255,255,.28)');
              l.addColorStop(1, 'rgba(255,255,255,0)');
              q.fillStyle = l;
              q.fillRect(0, 0, W, 4);
            }),
          ),
          color: 0xfff0cc,
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
      );
      beam = new THREE.Group();
      for (const s of [0, PI]) {
        const c = track(new THREE.CylinderGeometry(7, 0.5, 86, 20, 1, true));
        c.translate(0, 43, 0).rotateZ(-PI / 2);
        // its picture runs from the lamp outwards
        const { position: p, uv } = c.attributes;
        for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 86, 0.5);
        const o = new THREE.Mesh(c, m);
        o.rotation.y = s;
        beam.add(o);
      }
      beam.position.set(-68, 23.4, -90);
      group.add(beam);
      glows.push({ x: -68, y: 23.4, z: -90, r: 12, color: '#fff0c8', power: 1.1 });
    }

    // sheet-metal fence, wire, towers
    const M = vm('metalSheet', { rough: 0.95, macro: 0.35, foot: 0.8, metal: 0.3 });
    for (const [x, z, ry, l] of [
      [0, 81, PI, 162],
      [-81, 3, PI / 2, 157],
      [81, 3, -PI / 2, 157],
    ]) {
      solid(x, z, ry === PI ? 162 : 2, ry === PI ? 2 : 160, TALL, { walk: false });
      for (let i = 0; i < 27; i++) {
        const u = -l / 2 + ((i + 0.5) * l) / 27;
        const px = x + Math.cos(ry) * u;
        const pz = z - Math.sin(ry) * u;
        const b = at(px, pz);
        const s = l / 27;
        b.at(px, 0, pz, ry);
        b.quad(
          M,
          [-s / 2, 0, 0],
          [s / 2, 0, 0],
          [s / 2, TALL - 0.7, 0],
          [-s / 2, TALL - 0.7, 0],
          ['#6f7d80', '#7d7a70', '#62727c'][Math.floor(hash(i, x) * 3)],
        );
        b.box(steel(), s / 2, TALL / 2 - 0.2, 0.1, 0.16, TALL - 0.4, 0.16, '#4c5356');
        for (const v of [1.4, 3.6]) b.box(steel(), 0, v, 0.06, s, 0.1, 0.08, '#4c5356');
        b.pop();
        REAL.razor(b, px, TALL - 0.72, pz, ry, s, 0.8);
      }
    }
    for (const x of [-76, 76]) for (const z of [-68.5, 76]) guardTower(x, z);

    car('pickup', -4.6, 28, 0.12, { color: '#b7852a' });
    car('van', 4.4, 15, -0.25, { color: '#c9c6bd', flat: true });
    car('hatch', -28, 3.2, PI / 2, { color: '#2f5577' });
    car('van', 26, -3.4, PI / 2, { color: '#4c5a60' });
    car('pickup', -49, -16, 0.15, { color: '#7d8286' });
    car('suv', 49, -22, -0.2, { color: '#38423c' });
    car('sedan', 13, -45, PI / 2, { burnt: true, burning: true });
    car('van', -14, -50.5, PI / 2, { color: '#8c3a2c' });
    car('pickup', 32, 49, PI / 2, { color: '#c9c6bd' });
    car('sedan', -30, 43, PI / 2, { color: '#4a5a62', flat: true });
    for (const x of ROAD_X)
      for (const z of ROAD_Z) {
        const p = props.lamp(at(x + 7.4, z + 7.4), x + 7.4, 0, z + 7.4, x > 0 ? -PI / 2 : PI, {
          h: 7.6,
          color: air.lamp,
        });
        lampAt(p, 17, 3.2);
        solid(x + 7.4, z + 7.4, 0.3, 0.3, 7.6);
      }
    // goods on the quay
    for (const [x, z, ry, s] of [
      [-10.5, 27, 0.2, 1.3],
      [-12.2, 27.8, 0.7, 1.1],
      [11, -12, 0.1, 1.3],
      [36, -8.4, 0.5, 1.2],
      [-36, -10.6, 0.3, 1.3],
      [-57.5, 45.5, 0.2, 1.3],
      [58, -37.4, 0.4, 1.3],
      [33.5, -66, 0.1, 1.3],
      [35.2, -66.4, 0.6, 1.2],
      [-10, 65, 0.3, 1.3],
      [10, 66.4, 0.9, 1.2],
    ]) {
      crate(x, z, ry, s);
      if (s === 1.3) props.crate(at(x, z), x, 1.3, z, ry + 0.3, 0.9);
    }
    for (const [x, z] of [
      [10.4, 30.6],
      [-10.8, -16],
      [37.8, 8.6],
      [-38, 36],
      [54.6, -60],
    ]) {
      for (let i = 0; i < 3; i++)
        props.drum(
          at(x, z),
          x + (i % 2) * 0.66,
          0,
          z + (i >> 1) * 0.62,
          ['#3d5a6b', '#8a7a4a', '#5c6468'][i],
          { ry: i },
        );
      solid(x + 0.3, z + 0.3, 1.3, 1.3, 0.92, { topY: 0.95 });
      props.tyre(at(x, z), x - 0.9, 0.1, z + 0.4);
    }
    jersey(-8.2, 45, 0.1);
    jersey(8.6, 42, -0.1);
    jersey(-40.4, 30, PI / 2);
    jersey(39.6, -34, PI / 2);
    // the other shore
    const far = [];
    for (let i = 0; i < 30; i++) {
      const a = PI * (0.02 + (i / 30) * 0.98);
      const r = 104 + (i % 2) * 20 + rnd() * 8;
      far.push([
        Math.cos(a) * r,
        Math.sin(a) * r,
        16 + rnd() * 18,
        9 + rnd() * 16,
        12 + rnd() * 10,
        -a,
        ['#7f8a90', '#8d8a82', '#6f7b83'][i % 3],
      ]);
    }
    for (let i = 0; i < 22; i++)
      far.push([
        -210 + i * 20 + rnd() * 8,
        -196 - rnd() * 14,
        13 + rnd() * 12,
        8 + rnd() * 34,
        10,
        0,
        '#77858d',
      ]);
    group.add(REAL.farCity(far, { light: 0.55 }));
    for (const x of [-120, 118, 150]) {
      const b = new Batch();
      lattice(b, x, 0, -66, 9, 7, 34, '#8a4a34', '#8a4a34', 0.45);
      b.bar(steel(), [x, 34, -66], [x, 38, -128], 0.9, '#8a4a34', 6);
      group.add(b.build({ cast: false, receive: false, keep: track }));
    }
  }

  /* ================================ the woods ================================ */
  if (mapId === 'forest') {
    flat(mat('forest', { vc: true, macro: 0.4, tile: 3.2 }), -86, -86, 86, 86, 0, '#b9b39a');
    const bend = (v, k) => Math.sin(v * 0.07 + k) * 1.3 + Math.sin(v * 0.19 + k * 2) * 0.5;
    const track2 = (x, z) => {
      let best = 99;
      ROAD_X.forEach((r, i) => (best = Math.min(best, Math.abs(x - r - bend(z, i)))));
      ROAD_Z.forEach((r, i) => (best = Math.min(best, Math.abs(z - r - bend(x, i + 5)))));
      return best;
    };
    const ragged = (x, z) => (hash(Math.round(x * 3), Math.round(z * 3)) - 0.5) * 1.6;
    const clearing = (x, z) =>
      Math.min(
        Math.hypot(x - meta.lz.x, z - meta.lz.z) - 4,
        Math.hypot(x - meta.spawn.x, z - meta.spawn.z) - 3,
        ...meta.beacons.map((q) => Math.hypot(x - q.x, z - q.z) - 1.5),
      );
    const path = (x, z) => Math.min(track2(x, z), clearing(x, z));
    const step = REAL.LOW ? 2 : 1.25;
    const ground = { x0: -82, z0: -82, x1: 82, z1: 82, step };
    const pad = (x, z, v) => (Math.hypot(x - meta.lz.x, z - meta.lz.z) < meta.lz.radius - 0.4 ? 0 : v);
    const G1 = REAL.cover(
      'grass',
      { macro: 0.35, tile: 2.8 },
      {
        ...ground,
        y: 0.006,
        color: '#94987a',
        a: (x, z) =>
          pad(
            x,
            z,
            path(x, z) > 4
              ? Math.max(0, Math.sin(x * 0.11 + 2) + Math.cos(z * 0.13) + ragged(x, z) * 0.3)
              : 0.75,
          ),
      },
    );
    const D1 = REAL.cover(
      'dirt',
      { macro: 0.4, tile: 3 },
      {
        ...ground,
        y: 0.012,
        color: '#968f84',
        a: (x, z) => pad(x, z, (4.8 - path(x, z) + ragged(x, z)) / 1.9),
      },
    );
    D1.renderOrder = -4;
    const R1 = REAL.cover(
      'dirt',
      { macro: 0.3, tile: 2.2, wet: 0.8, puddles: 0.7, rough: 0.6 },
      {
        ...ground,
        step: 0.7 * (REAL.LOW ? 2 : 1),
        y: 0.018,
        color: '#57504a',
        a: (x, z) => {
          const t = track2(x, z);
          return Math.max(0, 1 - Math.abs(t - 1.35) / 0.5) * 0.85;
        },
      },
    );
    R1.renderOrder = -3;
    for (const m of [G1, D1, R1]) {
      track(m.geometry);
      group.add(m);
    }

    // cabins with flat turf roofs you can stand on
    const LOG = vm('logs', { local: true, macro: 0.1 });
    const PL = vm('planks', { macro: 0.2, tile: 1.6, foot: 0.3 });
    const cabin = (b, r, seed, lit) => {
      const n = 9;
      const R = r.h / n / 2;
      const c = ['#94826a', '#867560', '#a08e74'];
      b.box(PL, 0, r.h / 2, 0, r.w - 0.5, r.h - 0.1, r.d - 0.5, '#4a3826', 'yY');
      for (let i = 0; i < n; i++) {
        const y = R + i * R * 2;
        for (const s of [-1, 1]) {
          b.cyl(LOG, 0, y, s * (r.d / 2 - R), R * 1.05, R * 1.02, r.w + 0.5, c[(i + seed) % 3], 9, 0, PI / 2);
          b.cyl(
            LOG,
            s * (r.w / 2 - R),
            y,
            0,
            R * 1.02,
            R * 1.05,
            r.d + 0.5,
            c[(i + seed + 1) % 3],
            9,
            PI / 2,
          );
        }
      }
      b.box(PL, 0, r.h - 0.05, 0, r.w + 0.9, 0.14, r.d + 0.9, '#7d6d58');
      for (const s of [-1, 1])
        b.cyl(LOG, 0, r.h + 0.05, s * (r.d / 2 + 0.36), 0.09, 0.09, r.w + 0.9, c[0], 8, 0, PI / 2);
      // door and windows on the side away from the ramp, one window each end
      const W = vm('wood', { macro: 0.15 });
      const glass = (x, z, ry) => {
        b.at(x, 1.75, z, ry);
        b.box(
          lit ? REAL.glowMat(1.5) : plain({ rough: 0.06, metal: 0.3, env: 1.5 }),
          0,
          0,
          0.02,
          1.1,
          0.9,
          0.04,
          lit ? '#ffb45a' : '#28343a',
        );
        for (const s of [-1, 1]) {
          b.box(W, s * 0.6, 0, 0.05, 0.13, 1.16, 0.1, '#6d5338');
          b.box(W, 0, s * 0.52, 0.05, 1.3, 0.13, 0.1, '#6d5338');
          b.box(PL, s * 0.98, 0, 0.05, 0.62, 1.1, 0.06, '#5d6a4e');
        }
        b.box(W, 0, 0, 0.05, 0.05, 0.95, 0.06, '#6d5338');
        b.box(W, 0, 0, 0.05, 1.15, 0.05, 0.06, '#6d5338');
        b.pop();
      };
      glass(-r.w * 0.28, -r.d / 2 - 0.02, PI);
      glass(r.w * 0.3, -r.d / 2 - 0.02, PI);
      glass(r.w / 2 + 0.02, 0.4, PI / 2);
      glass(-r.w / 2 - 0.02, -0.4, -PI / 2);
      b.box(PL, 0, 1.05, -r.d / 2 - 0.03, 1, 2.1, 0.08, '#5d4630');
      for (const s of [-1, 1]) b.box(W, s * 0.56, 1.08, -r.d / 2 - 0.04, 0.14, 2.2, 0.12, '#7b6142');
      b.box(W, 0, 2.2, -r.d / 2 - 0.04, 1.3, 0.14, 0.12, '#7b6142');
      b.box(PL, 0, 0.08, -r.d / 2 - 0.7, 2, 0.16, 1.2, '#8a7050');
    };
    [
      [-23, 22, 12, 10, 'S'],
      [23, 22, 12, 10, 'S'],
      [-24, -24, 12, 10, 'E'],
      [24, -24, 12, 10, 'W'],
    ].forEach(([x, z, w, d, dir], i) => {
      rooftop({ x, z, w, d, h: 3.2, rampDir: dir }, (b, r) => {
        cabin(b, r, i, i % 2 === 0);
        b.cyl(
          vm('stone', { tile: 1.4 }),
          -r.w / 2 + 1.3,
          r.h + 0.7,
          -r.d / 2 + 1.3,
          0.45,
          0.4,
          1.5,
          '#8d8a80',
          8,
        );
        props.crate(b, r.w / 2 - 1.3, r.h, -r.d / 2 + 1.2, 0.3, 0.9);
      });
      if (i % 2 === 0) lights.push({ x, z: z - d / 2 - 1.5, r: 7, color: '#ffa040', power: 1.6 });
      // firewood under the eaves
      const b = at(x, z);
      for (let k = 0; k < 24; k++)
        b.cyl(
          vm('bark', { local: true }),
          x + (dir === 'S' ? 1 : -1) * (-w / 2 - 0.6),
          0.12 + Math.floor(k / 6) * 0.2,
          z - 3.2 + (k % 6) * 0.22,
          0.1,
          0.1,
          0.7,
          '#8d755a',
          7,
          0,
          PI / 2,
        );
      solid(x + (dir === 'S' ? 1 : -1) * (-w / 2 - 0.6), z - 2.65, 0.8, 1.5, 0.9, { topY: 0.9 });
    });

    // the fire tower
    {
      const [x, z] = [-62, -26];
      const b = at(x, z);
      const W = vm('wood', { macro: 0.2 });
      for (const dx of [-2.4, 2.4])
        for (const dz of [-2.4, 2.4])
          solid(x + dx, z + dz, 0.55, 0.55, 13, { bullets: false, mm: '#7a6044' });
      b.at(x, 0, z);
      for (const s of [-1, 1])
        for (const q of [-1, 1]) {
          b.bar(LOG, [s * 2.5, 0, q * 2.5], [s * 2.1, 13, q * 2.1], 0.2, '#8a6c4c', 9);
          for (let i = 0; i < 4; i++) {
            const y = 0.6 + i * 3.1;
            const w0 = 2.5 - (y / 13) * 0.4;
            const w1 = 2.5 - ((y + 3) / 13) * 0.4;
            b.bar(W, [s * w0, y, -q * w0], [s * w1, y + 3, q * w1], 0.07, '#7b6142', 5);
            b.bar(W, [-q * w0, y, s * w0], [q * w1, y + 3, s * w1], 0.07, '#7b6142', 5);
            b.bar(W, [s * w1, y + 3, -q * w1], [s * w1, y + 3, q * w1], 0.08, '#7b6142', 5);
            b.bar(W, [-q * w1, y + 3, s * w1], [q * w1, y + 3, s * w1], 0.08, '#7b6142', 5);
          }
        }
      b.box(PL, 0, 13, 0, 7, 0.22, 7, '#8a7050');
      b.box(PL, 0, 13.75, 0, 4.6, 1.3, 4.6, '#8f7452', 'y');
      b.box(plain({ rough: 0.06, metal: 0.4, env: 1.5 }), 0, 15, 0, 4.4, 1.3, 4.4, '#33424a', 'yY');
      for (let i = 0; i < 4; i++) {
        b.at(0, 0, 0, (i * PI) / 2);
        for (const s of [-2.24, -0.75, 0.75, 2.24]) b.box(W, s, 15, 2.24, 0.12, 1.4, 0.12, '#6d5338', 'yY');
        for (const v of [13.55, 14.05]) b.bar(W, [-3.4, v, 3.4], [3.4, v, 3.4], 0.04, '#7b6142', 5);
        for (let k = 0; k <= 5; k++)
          b.bar(W, [-3.4 + k * 1.36, 13.1, 3.4], [-3.4 + k * 1.36, 14.1, 3.4], 0.04, '#7b6142', 5);
        b.quad(
          vm('roof', { macro: 0.25 }),
          [-3.7, 15.6, 3.7],
          [3.7, 15.6, 3.7],
          [0, 17.7, 0],
          [0, 17.7, 0],
          '#6d5a48',
        );
        b.pop();
      }
      for (let y = 0.3; y < 13; y += 0.34)
        b.bar(W, [-0.3, y, 2.6 - (y / 13) * 0.4], [0.3, y, 2.6 - (y / 13) * 0.4], 0.03, '#8a7050', 5);
      for (const s of [-0.32, 0.32]) b.bar(W, [s, 0, 2.62], [s, 13, 2.2], 0.045, '#8a7050', 5);
      b.pop();
    }

    // tents of the field hospital by the lab, and a signpost of a ranger post
    for (const [x, z, ry] of [
      [61, 16, 0.12],
      [62, 26.5, -0.08],
      [63, -58, 0.4],
    ]) {
      const b = at(x, z);
      const F = vm('fabric', { side: true, tile: 0.8, macro: 0.25, foot: 0.6 });
      const c = '#6d7156';
      turned(x, z, 5.2, 7, ry, 2.4, { topY: 3.1, mm: '#5f6549' });
      b.at(x, 0, z, ry);
      for (const s of [-1, 1]) {
        if (s > 0) b.quad(F, [2.6, 0, 3.5], [2.6, 0, -3.5], [2.45, 1.7, -3.5], [2.45, 1.7, 3.5], c);
        else b.quad(F, [-2.6, 0, -3.5], [-2.6, 0, 3.5], [-2.45, 1.7, 3.5], [-2.45, 1.7, -3.5], c);
        for (let i = 0; i < 5; i++) {
          const z0 = -3.6 + i * 1.44;
          const sag = (k) => (k % 5 ? -0.05 : 0);
          const p = [
            [s * 2.7, 1.62, z0],
            [s * 2.7, 1.62, z0 + 1.44],
            [0, 2.95 + sag(i + 1), z0 + 1.44],
            [0, 2.95 + sag(i), z0],
          ];
          if (s > 0) p.reverse().push(p.shift());
          b.quad(F, ...p, i % 2 ? '#757a5d' : c);
        }
        b.quad(
          F,
          [-2.6 * s, 0, 3.5 * s],
          [2.6 * s, 0, 3.5 * s],
          [2.45 * s, 1.7, 3.5 * s],
          [-2.45 * s, 1.7, 3.5 * s],
          '#5c6148',
        );
        b.quad(
          F,
          [-2.45 * s, 1.7, 3.5 * s],
          [2.45 * s, 1.7, 3.5 * s],
          [0, 2.95, 3.5 * s],
          [0, 2.95, 3.5 * s],
          '#5c6148',
        );
        b.quad(
          plain({ rough: 0.9 }),
          [-0.7 * s, 0, 3.52 * s],
          [0.7 * s, 0, 3.52 * s],
          [0.45 * s, 1.95, 3.52 * s],
          [-0.45 * s, 1.95, 3.52 * s],
          '#14150f',
        );
        for (const q of [-3.3, 0, 3.3])
          b.bar(plain({ rough: 0.9 }), [s * 2.65, 1.62, q], [s * 3.9, 0, q], 0.012, '#c9c4b0', 4);
      }
      b.pop();
    }

    // chain-link fence with the woods going on behind it
    for (const [x, z, ry] of [
      [0, -81, 0],
      [0, 81, PI],
      [-81, 0, PI / 2],
      [81, 0, -PI / 2],
    ]) {
      for (let i = 0; i < 18; i++) {
        const u = -81 + (i + 0.5) * 9;
        const px = x + Math.cos(ry) * u;
        const pz = z - Math.sin(ry) * u;
        props.fence(at(px, pz), px, 0, pz, ry, 9, 3);
        REAL.razor(at(px, pz), px, 2.95, pz, ry, 9, 0.6);
      }
    }
    for (const x of [-76, 76]) for (const z of [-76, 76]) guardTower(x, z);

    // trees: inside, clear of the tracks and the clearings; and thick outside
    const trees = [];
    const free = (x, z, r) =>
      track2(x, z) > 5.2 + r &&
      clearing(x, z) > 7 &&
      !(Math.abs(x) < 34 && Math.abs(z) < 38 && Math.abs(x) > 13 && Math.abs(z) > 13) &&
      !colliders.some(
        (c) => x > c.minX - 1.6 - r && x < c.maxX + 1.6 + r && z > c.minZ - 1.6 - r && z < c.maxZ + 1.6 + r,
      );
    for (let i = 0; i < 260 && trees.length < 62; i++) {
      const x = (rnd() - 0.5) * 152;
      const z = (rnd() - 0.5) * 152;
      const kind = rnd() < 0.78 ? 'pine' : 'birch';
      if (!free(x, z, 1) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.6)) continue;
      trees.push({ kind, x, z, s: 0.85 + rnd() * 0.45, ry: rnd() * 6.3 });
      solid(x, z, 0.7, 0.7, 4, { topY: 3 });
    }
    const inner = trees.length;
    const outer = [];
    const nOut = REAL.LOW ? 150 : 330;
    for (let i = 0; i < nOut; i++) {
      const a = (i / nOut) * PI * 2 * 7 + rnd() * 0.3;
      const k = 85 + (i / nOut) * 46 + rnd() * 5;
      // a square ring: along the fence, not a circle through the corners
      const q = k / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const x = Math.cos(a) * Math.min(q, k * 1.28);
      const z = Math.sin(a) * Math.min(q, k * 1.28);
      outer.push({ kind: 'pine', x, y: rise(x, z) - 0.1, z, s: 0.95 + rnd() * 0.7, ry: rnd() * 6.3 });
    }
    void inner;
    group.add(REAL.forest(trees), REAL.forest(outer, { variants: 2, cast: false }));
    const bushes = [];
    for (let i = 0; i < 160 && bushes.length < 40; i++) {
      const x = (rnd() - 0.5) * 156;
      const z = (rnd() - 0.5) * 156;
      if (free(x, z, 0.2)) bushes.push({ kind: 'bush', x, z, s: 0.55 + rnd() * 0.5 });
    }
    group.add(REAL.forest(bushes, { cast: false }));

    // hills beyond the fence
    {
      const g = track(new THREE.PlaneGeometry(420, 420, 60, 60).rotateX(-PI / 2));
      const p = g.attributes.position;
      const col = new Float32Array(p.count * 3);
      const cA = REAL.C('#a9a583');
      const cB = REAL.C('#3a4a30');
      const c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const y = rise(x, z);
        p.setY(i, y - 0.08);
        c.lerpColors(cA, cB, Math.min(1, y / 9)).toArray(col, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      const hills = new THREE.Mesh(g, mat('forest', { vc: true, macro: 0.4, tile: 3.2, nrm: 0.8 }));
      group.add(hills);
    }
    function rise(x, z) {
      const d = Math.max(Math.abs(x), Math.abs(z)) - 86;
      if (d <= 0) return 0;
      const n = Math.sin(x * 0.031 + 1.3) * 0.5 + Math.cos(z * 0.037 + 0.4) * 0.5;
      return Math.min(1, d / 90) ** 1.3 * (30 + n * 16) + Math.min(1, d / 20) * (n + 1) * 1.2;
    }

    // grass, ferns, stones
    const grass = [];
    const fern = [];
    const want = REAL.LOW ? 900 : 2600;
    for (let i = 0; i < want * 3 && grass.length < want; i++) {
      const x = (rnd() - 0.5) * 161;
      const z = (rnd() - 0.5) * 161;
      const t = path(x, z);
      if (t < 4.2 + rnd() * 1.6) continue;
      if (colliders.some((q) => x > q.minX && x < q.maxX && z > q.minZ && z < q.maxZ)) continue;
      if (rnd() < 0.24) fern.push([x, 0, z, 0.8 + rnd() * 0.7]);
      else grass.push([x, 0, z, 0.8 + rnd() * 0.9]);
    }
    group.add(
      REAL.tufts(grass, { color: '#b9b07a' }),
      REAL.tufts(fern, { kind: 'fern', w: 0.82, h: 0.5, color: '#7f8a5c' }),
    );
    const ROCK = vm('rock', { macro: 0.3 });
    for (const [x, z] of [
      [-12, 30],
      [14, -14],
      [-34, -36],
      [34, 34],
      [-60, 12],
      [60, -24],
      [-68, -58],
      [70, 48],
      [-34, 60],
      [30, 62],
    ]) {
      const s = 2.7 + rnd() * 0.5;
      at(x, z).geo(ROCK, REAL.rock(1 + (Math.abs(x) % 4)), '#8f9085', x, -0.15, z, x, 0, 0, s);
      solid(x, z, s * 0.86, s * 0.8, 1.4, { topY: 1.5 });
    }
    for (let i = 0; i < 60; i++) {
      const x = (rnd() - 0.5) * 156;
      const z = (rnd() - 0.5) * 156;
      if (track2(x, z) > 3.4)
        at(x, z).geo(ROCK, REAL.rock(1 + (i % 4), 8), '#8a8a7e', x, -0.05, z, i, 0, 0, 0.2 + rnd() * 0.42);
    }
    // fallen trunks
    for (const [x, z, ry, l] of [
      [-10.6, 12, 0.5, 4.6],
      [36.6, 9, 1.2, 4],
      [-38.6, 34.4, 0.2, 4.2],
      [10.6, -38.4, 0.4, 4.4],
    ]) {
      const b = at(x, z);
      b.cyl(vm('bark', { local: true, macro: 0.1 }), x, 0.26, z, 0.3, 0.24, l, '#8f7a60', 10, PI / 2, 0, ry);
      turned(x, z, 0.5, l, ry, 0.5, { topY: 0.95 });
    }

    car('pickup', -4.6, 28, 0.12, { color: '#4d5a3c' });
    car('suv', 4.4, 15, -0.25, { color: '#5a5040', flat: true });
    car('suv', -28, 3.2, PI / 2, { color: '#3c4638' });
    car('pickup', 26, -3.4, PI / 2, { color: '#6d3a2c' });
    car('hatch', -49, -16, 0.15, { color: '#7d8280', flat: true });
    car('pickup', 49, -22, -0.2, { color: '#3f4a52' });
    car('van', 13, -45, PI / 2, { color: '#59614a' });
    car('sedan', -14, -50.5, PI / 2, { burnt: true, burning: true });
    car('van', 32, 49, PI / 2, { color: '#59614a', flat: true });
    car('suv', -30, 43, PI / 2, { color: '#7a6a50' });
    for (const x of ROAD_X)
      for (const z of ROAD_Z) {
        const p = props.lantern(at(x + 7.4, z + 7.4), x + 7.4, 0, z + 7.4, -PI * 0.75, { h: 3.2 });
        lampAt(p, 9, 2.4);
        solid(x + 7.4, z + 7.4, 0.3, 0.3, 3.2);
      }
    for (const [x, z, ry, s] of [
      [54.8, 30.4, 0.2, 1.2],
      [56.2, 31, 0.6, 1],
      [54.6, 12.6, 0.4, 1.2],
      [-55.6, -12, 0.1, 1.2],
      [54.4, -39, 0.3, 1.2],
      [9.4, 47.6, 0.3, 1.2],
      [-9.6, 49, 0.1, 1.2],
    ])
      crate(x, z, ry, s);
    sandbags(-8.4, 44.4, 0.2, 6);
    sandbags(8.6, 40.6, -0.15, 6);
    sandbags(38.4, -40, 0.4, 6);
  }

  /* ---------------- fires where people kept warm ---------------- */
  for (const [x, z] of [
    [-10, 40],
    [10, 12],
    [-40, -10],
    [40, -10],
    [0, -40],
    [-34, -40],
  ]) {
    const b = at(x, z);
    if (mapId === 'forest') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283;
        b.geo(
          vm('rock', { macro: 0.3 }),
          REAL.rock(1 + (i % 4), 8),
          '#77766e',
          x + Math.cos(a) * 0.72,
          -0.03,
          z + Math.sin(a) * 0.72,
          a,
          0,
          0,
          0.34,
        );
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.256;
        b.bar(
          vm('bark', { local: true }),
          [x + Math.cos(a) * 0.48, 0.05, z + Math.sin(a) * 0.48],
          [x - Math.cos(a) * 0.08, 0.42, z - Math.sin(a) * 0.08],
          0.065,
          '#4a3a2c',
          7,
        );
      }
      low.cyl(plain({ rough: 1 }), x, 0.02, z, 0.66, 0.66, 0.02, '#1c1814', 18);
      fire(x, 0.08, z, 0.95);
      smoke.push([x, 0.9, z, 0.7]);
    } else {
      props.drum(b, x, 0, z, '#6b4a38', { burn: true, h: 0.98, r: 0.36 });
      solid(x, z, 0.8, 0.8, 1, { topY: 1.1, bullets: false });
      fire(x, 0.72, z, 0.95);
      smoke.push([x, 1.5, z, 0.6]);
    }
  }

  /* ---------------- fuel drums that blow up when shot ---------------- */
  {
    const b = new Batch();
    const P = vm('paint', { macro: 0.2, rough: 0.42, metal: 0.25 });
    props.drum(b, 0, 0, 0, '#a5261c', { h: 1.12, r: 0.4 });
    b.cyl(P, 0, 0.56, 0, 0.405, 0.405, 0.2, '#d9d4c4', 22);
    for (let i = 0; i < 4; i++) {
      b.at(0, 0, 0, (i * PI) / 2);
      b.at(0, 0.56, 0.412, 0, 0, PI / 4);
      b.box(P, 0, 0, 0, 0.17, 0.17, 0.012, '#1b1b1b', 'z');
      b.box(P, 0, 0, 0.004, 0.145, 0.145, 0.012, '#d98a1c', 'z');
      b.pop();
      b.box(P, 0, 0.555, 0.424, 0.035, 0.075, 0.006, '#1b1b1b', 'z');
      b.pop();
    }
    const parts = b.build({ keep: track }).children;
    const hitG = track(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 10).translate(0, 0.65, 0));
    [
      [0, 36],
      [-36, 12],
      [36, 16],
      [-36, -42],
      [34, -42],
      [0, -6],
      [-46, -12],
      [46, -12],
    ].forEach(([x, z], id) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = id * 1.7;
      for (const p of parts) {
        const o = new THREE.Mesh(p.geometry, p.material);
        o.castShadow = true;
        o.receiveShadow = true;
        g.add(o);
      }
      const hit = new THREE.Mesh(hitG, proxyMat);
      hit.visible = false;
      hit.userData = { barrelId: id };
      g.add(hit);
      group.add(g);
      barrels.push({ id, x, z, group: g, hitMeshes: [hit], active: true, respawn: 0 });
    });
  }

  /* ---------------- the three beacons ---------------- */
  // a column of light: a soft picture that always turns to face you
  const shaft = track(
    signTex(64, 256, (g, w, h) => {
      const px = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const e = Math.abs((x + 0.5) / w - 0.5) * 2;
          const up = y / (h - 1);
          const i = (y * w + x) * 4;
          px.data[i] = px.data[i + 1] = px.data[i + 2] = 255;
          px.data[i + 3] =
            255 * Math.max(0, 1 - e) ** 1.8 * (0.05 + 0.95 * up * up) * (up < 0.02 ? up * 50 : 1);
        }
      g.putImageData(px, 0, 0);
    }),
  );
  const ringTex = track(
    signTex(512, 512, (g, W) => {
      g.translate(W / 2, W / 2);
      g.strokeStyle = '#fff';
      g.lineWidth = 15;
      g.beginPath();
      g.arc(0, 0, 240, 0, 7);
      g.stroke();
      g.lineWidth = 5;
      g.setLineDash([44, 26]);
      g.beginPath();
      g.arc(0, 0, 214, 0, 7);
      g.stroke();
      g.setLineDash([]);
      g.globalCompositeOperation = 'destination-out';
      const r = REAL.rng(6);
      for (let i = 0; i < 2600; i++) {
        const a = r() * 6.283;
        const d = 200 + r() * 56;
        g.globalAlpha = r();
        g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 6, 1 + r() * 4);
      }
    }),
  );
  const softTex = track(
    signTex(128, 128, (g, W) => {
      const l = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      l.addColorStop(0, 'rgba(255,255,255,.9)');
      l.addColorStop(0.5, 'rgba(255,255,255,.25)');
      l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l;
      g.fillRect(0, 0, W, W);
    }),
  );
  const flatPlane = track(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2));
  const decal = (map, size, x, z, y, opacity, add) => {
    const m = track(
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    const o = new THREE.Mesh(flatPlane, m);
    o.scale.set(size, 1, size);
    o.position.set(x, y, z);
    group.add(o);
    return o;
  };
  const shaftGeo = track(new THREE.PlaneGeometry(2.6, 46).translate(0, 23, 0));
  const lightShaft = (x, y, z, color, opacity) => {
    const m = track(
      new THREE.MeshBasicMaterial({
        map: shaft,
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const o = new THREE.Mesh(shaftGeo, m);
    o.position.set(x, y, z);
    o.onBeforeRender = (r, sc, cam) => {
      o.rotation.y = Math.atan2(cam.matrixWorld.elements[12] - x, cam.matrixWorld.elements[14] - z);
      o.updateMatrixWorld();
    };
    o.frustumCulled = false;
    group.add(o);
    return o;
  };
  const AMBER = REAL.C('#ffb03a');
  const RED = REAL.C('#ff3a26');
  const GREEN = REAL.C('#58e07a');
  for (const q of meta.beacons) {
    // a generator, its mast and its signboard, a little off the middle so the ring itself stays free
    const [x, z] = [q.x + 1.7, q.z - 1.9];
    const b = at(x, z);
    const P = vm('paint', { rough: 0.5, metal: 0.2, macro: 0.25 });
    const S = steel({ rough: 0.5 });
    const D = plain({ rough: 0.6 });
    solid(x, z, 1.7, 1, 1.25, { topY: 1.3 });
    b.at(x, 0, z);
    b.box(D, 0, 0.09, 0, 1.6, 0.1, 0.9, '#202325');
    b.box(P, 0, 0.62, 0, 1.55, 0.96, 0.82, '#5c6348');
    b.box(P, 0, 1.13, 0, 1.6, 0.07, 0.88, '#4c523c');
    for (let i = 0; i < 9; i++)
      for (const s of [-1, 1]) b.box(D, -0.42 + i * 0.07, 0.62, s * 0.415, 0.035, 0.6, 0.012, '#1c1e1c');
    b.box(D, 0.46, 0.72, 0.418, 0.46, 0.42, 0.02, '#17191a');
    for (let i = 0; i < 3; i++)
      b.cyl(
        REAL.glowMat(1.6),
        0.32 + i * 0.13,
        0.84,
        0.43,
        0.022,
        0.022,
        0.02,
        ['#ff5a3a', '#ffc04a', '#7dffa0'][i],
        8,
        PI / 2,
      );
    b.box(plain({ rough: 0.1 }), 0.46, 0.66, 0.43, 0.3, 0.13, 0.01, '#9fb39a');
    b.cyl(S, -0.58, 1.3, -0.2, 0.05, 0.05, 0.34, '#3a3532', 10);
    for (const s of [-1, 1]) b.bar(S, [s * 0.7, 1.16, 0.25], [s * 0.7, 1.16, -0.25], 0.02, '#8b8f92', 5);
    lattice(b, 0.3, 1.15, 0, 0.34, 0.2, 5.4, '#8b9094', '#8b9094', 0.018);
    b.bar(S, [0.3, 6.5, 0], [0.3, 8.4, 0], 0.02, '#8b9094', 6);
    for (const y of [5.4, 6.2]) {
      b.at(0.3, y, 0, y);
      b.bar(S, [0, 0, 0], [0, 0, 1.3], 0.016, '#a3a8ab', 5);
      for (let i = 1; i < 6; i++)
        b.bar(S, [-0.36 + i * 0.04, 0, i * 0.22], [0.36 - i * 0.04, 0, i * 0.22], 0.01, '#a3a8ab', 4);
      b.pop();
    }
    for (const a of [0.6, 2.7, 4.8])
      b.bar(D, [0.3, 5.8, 0], [0.3 + Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], 0.008, '#8a8d8f', 4);
    b.cyl(S, 0.3, 6.62, 0, 0.13, 0.13, 0.08, '#26292b', 12);
    b.pop();
    const board = track(
      signTex(512, 128, (g, W, H) => {
        g.fillStyle = '#2b3a33';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#dcd9cc';
        g.lineWidth = 6;
        g.strokeRect(9, 9, W - 18, H - 18);
        g.fillStyle = '#ebe8dc';
        g.font = '800 62px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(q.label, W / 2, H / 2 + 4, W - 50);
      }),
    );
    const bm = track(REAL.patch(new THREE.MeshStandardMaterial({ map: board, roughness: 0.5 })));
    bm.emissive.setRGB(0.24, 0.24, 0.22);
    bm.emissiveMap = board;
    const bg = track(new THREE.PlaneGeometry(2.7, 0.67));
    for (const s of [0, PI]) {
      const o = new THREE.Mesh(bg, bm);
      o.position.set(x + 0.3, 3.3, z + (s ? -0.2 : 0.2));
      o.rotation.y = s;
      group.add(o);
    }
    b.box(S, x + 0.3, 3.3, z, 2.76, 0.73, 0.36, '#3a4042', 'zZ');

    const ring = decal(ringTex, q.radius * 2.13, q.x, q.z, 0.05, 0.75);
    const spill = decal(softTex, q.radius * 2.6, q.x, q.z, 0.045, 0.16, true);
    const beamO = lightShaft(x + 0.3, 6.6, z, AMBER, 0.2);
    const lamp = REAL.halos([{ x: x + 0.3, y: 6.74, z, r: 2.6, color: '#ffffff', power: 1 }]);
    track(lamp.geometry);
    track(lamp.material);
    group.add(lamp);
    const bulb = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.1, 12, 8)),
      track(new THREE.MeshBasicMaterial()),
    );
    bulb.position.set(x + 0.3, 6.72, z);
    group.add(bulb);
    // how far it has charged: the ring fills up
    const prog = new THREE.Mesh(
      track(
        new THREE.RingGeometry(q.radius - 0.72, q.radius - 0.42, 96, 1, PI / 2, -PI * 2).rotateX(-PI / 2),
      ),
      track(
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    prog.position.set(q.x, 0.07, q.z);
    prog.material.color.setRGB(1.5, 0.55, 0.2);
    prog.visible = false;
    group.add(prog);
    const cols = lamp.geometry.attributes.color;
    beacons.push({
      ...q,
      beam: beamO,
      setState(state, ratio = 0, t = 0) {
        const c = state === 'online' ? GREEN : state === 'charging' ? RED : AMBER;
        const k =
          state === 'charging'
            ? 0.55 + 0.45 * Math.sin(t * 9)
            : state === 'online'
              ? 0.8
              : t % 1.6 < 0.8
                ? 0.9
                : 0.35;
        ring.material.color.copy(c);
        spill.material.color.copy(c);
        spill.material.opacity = state === 'charging' ? 0.18 + k * 0.16 : 0.14;
        beamO.material.color.copy(c);
        beamO.material.opacity = state === 'charging' ? 0.4 + k * 0.3 : state === 'online' ? 0.22 : 0.36;
        bulb.material.color.copy(c).multiplyScalar(1 + k * 2);
        cols.setXYZ(0, c.r * k, c.g * k, c.b * k);
        cols.needsUpdate = true;
        prog.visible = state === 'charging' && ratio > 0.01;
        if (prog.visible) prog.geometry.setDrawRange(0, Math.max(1, Math.round(ratio * 96)) * 6);
      },
    });
    lights.push({ x, z, r: 8, color: '#ffcf8a', power: 1.3 });
  }

  /* ---------------- the landing zone ---------------- */
  const lz = meta.lz;
  {
    const slab =
      mapId === 'forest'
        ? mat('concreteFloor', { vc: true, macro: 0.41, tile: 3.4 })
        : mat('concreteFloor', { vc: true, macro: 0.31, tile: 3.4, wet: 0.5, puddles: 0.2 });
    // (the same pull towards the camera as the earth lying round it, or that would cover it from some angles)
    slab.polygonOffset = true;
    slab.polygonOffsetFactor = slab.polygonOffsetUnits = -1;
    const R = lz.radius;
    low.cyl(slab, lz.x, 0.03, lz.z, R + 0.6, R + 0.5, 0.05, '#8d8f8f', 48);
    const y = 0.062;
    REAL.line(low, lz.x - 1.35, y, lz.z, 0.62, 4.6);
    REAL.line(low, lz.x + 1.35, y, lz.z, 0.62, 4.6);
    REAL.line(low, lz.x, y, lz.z, 2.1, 0.62);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      const p = [lz.x + Math.cos(a) * (R + 0.35), lz.z + Math.sin(a) * (R + 0.35)];
      low.cyl(steel(), p[0], 0.07, p[1], 0.1, 0.08, 0.08, '#3a4042', 10);
      low.cyl(REAL.glowMat(), p[0], 0.13, p[1], 0.05, 0.035, 0.06, '#9dffb4', 8);
      glows.push({ x: p[0], y: 0.16, z: p[1], r: 1.1, color: '#7dff9a', power: 0.6 });
    }
    lights.push({ x: lz.x, z: lz.z, r: R + 4, color: '#a6ffbe', power: 0.7 });
  }
  const lzRing = decal(ringTex, lz.radius * 2.02, lz.x, lz.z, 0.072, 0.5);
  lzRing.material.color.set(0xdfe8dc);
  const lzBeam = lightShaft(lz.x, 0, lz.z, GREEN, 0.08);
  lzBeam.scale.set(2.6, 1.1, 1);
  const chopper = createRescueChopper();
  chopper.group.position.set(lz.x, 26, lz.z);
  group.add(chopper.group);

  /* ---------------- things worth picking up ---------------- */
  {
    const P = vm('paint', { rough: 0.45, metal: 0.1, macro: 0.12 });
    const kinds = {
      heal(b) {
        b.box(P, 0, 0.17, 0, 0.56, 0.3, 0.36, '#d9d6cd');
        b.box(P, 0, 0.19, 0, 0.575, 0.03, 0.375, '#8f9290');
        for (const [ry, d] of [
          [0, 0.182],
          [PI, 0.182],
        ]) {
          b.at(0, 0.17, 0, ry);
          b.box(P, 0, 0, d, 0.06, 0.19, 0.008, '#b3201a', 'z');
          b.box(P, 0, 0, d, 0.19, 0.06, 0.008, '#b3201a', 'z');
          b.pop();
        }
        b.box(P, 0, 0.322, 0, 0.07, 0.008, 0.22, '#b3201a', 'y');
        b.box(P, 0, 0.322, 0, 0.22, 0.008, 0.07, '#b3201a', 'y');
        b.bar(P, [-0.09, 0.32, 0.12], [-0.09, 0.38, 0.12], 0.012, '#2a2c2e');
        b.bar(P, [0.09, 0.32, 0.12], [0.09, 0.38, 0.12], 0.012, '#2a2c2e');
        b.bar(P, [-0.09, 0.38, 0.12], [0.09, 0.38, 0.12], 0.014, '#2a2c2e');
        for (const s of [-0.17, 0.17]) b.box(P, s, 0.19, 0.19, 0.05, 0.07, 0.02, '#a7abad');
      },
      ammo(b) {
        for (const [x, z, ry, y] of [
          [-0.16, 0.02, 0.1, 0],
          [0.16, -0.04, -0.2, 0],
        ]) {
          b.at(x, y, z, ry);
          b.box(P, 0, 0.14, 0, 0.2, 0.28, 0.42, '#4d5a38');
          b.box(P, 0, 0.29, 0, 0.215, 0.035, 0.435, '#434e30');
          b.box(P, 0.101, 0.15, 0, 0.004, 0.07, 0.26, '#c9b24a');
          b.box(P, -0.101, 0.15, 0, 0.004, 0.07, 0.26, '#c9b24a');
          b.bar(P, [0, 0.33, -0.09], [0, 0.33, 0.09], 0.012, '#23271c');
          b.box(P, 0, 0.21, 0.222, 0.07, 0.12, 0.015, '#2f3722');
          b.pop();
        }
        for (let i = 0; i < 5; i++)
          b.cyl(
            P,
            -0.06 + i * 0.035,
            0.035,
            0.32 + (i % 2) * 0.03,
            0.011,
            0.011,
            0.07,
            '#b58d3f',
            8,
            0,
            0.1 * i,
          );
      },
      boost(b) {
        b.box(P, 0, 0.1, 0, 0.52, 0.2, 0.36, '#c25a1c');
        b.at(0, 0.2, -0.18, 0, -1.15);
        b.box(P, 0, 0.03, 0.18, 0.52, 0.06, 0.36, '#c25a1c');
        b.box(P, 0, -0.003, 0.18, 0.46, 0.01, 0.3, '#1b1c1d');
        b.pop();
        b.box(P, 0, 0.2, 0, 0.47, 0.012, 0.31, '#1b1c1d');
        for (let i = 0; i < 4; i++) {
          b.cyl(P, -0.16 + i * 0.105, 0.225, -0.01, 0.022, 0.022, 0.17, '#dfe2dc', 10, PI / 2);
          b.cyl(P, -0.16 + i * 0.105, 0.225, 0.09, 0.024, 0.024, 0.04, '#d8912a', 10, PI / 2);
        }
        for (const s of [-0.16, 0.16]) b.box(P, s, 0.16, 0.185, 0.06, 0.06, 0.02, '#1b1c1d');
      },
    };
    const made = {};
    for (const k in kinds) {
      const b = new Batch();
      b.at(0, 0, 0, 0, 0, 0, 1.35);
      kinds[k](b);
      b.pop();
      made[k] = b.build({ keep: track }).children[0];
    }
    const glowC = { heal: '#8dffb0', boost: '#ffb050', ammo: '#ffe9a0' };
    const h = roofs.map((r) => r.h);
    for (const [x, z, y, kind] of [
      [-23, 22, h[0], 'ammo'],
      [23, 22, h[1], 'heal'],
      [0, 32, 0, 'ammo'],
      [-28, 0, 0, 'heal'],
      [28, 0, 0, 'boost'],
      [-46, 36, 0, 'heal'],
      [46, 38, 0, 'ammo'],
      [-46, -24, 0, 'boost'],
      [46, -22, 0, 'ammo'],
      [0, -24, 0, 'heal'],
      [-24, -48, 0, 'ammo'],
      [20, -48, 0, 'boost'],
      [0, 0, 0, 'boost'],
      [roofs[2].x, roofs[2].z, h[2], 'heal'],
    ]) {
      const g = new THREE.Group();
      const o = new THREE.Mesh(made[kind].geometry, made[kind].material);
      o.castShadow = true;
      o.receiveShadow = true;
      const s = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: softTex,
            color: REAL.C(glowC[kind]),
            opacity: 0.3,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      );
      s.position.y = 0.4;
      s.scale.set(1.9, 1.9, 1);
      g.add(o, s);
      g.position.set(x, y + 0.03, z);
      g.rotation.y = hash(x + 80, z + 80) * 6.28;
      g.userData.glint = s;
      group.add(g);
      pickups.push({ x, z, y, kind, mesh: g, active: true, respawn: 0 });
    }
  }

  /* ---------------- put it all together ---------------- */
  for (const q of quarters) group.add(q.build({ keep: track }));
  group.add(low.build({ cast: false, keep: track }));
  const extras = [REAL.flames(fires), REAL.flames(smoke, { smoke: true }), REAL.halos(glows)];
  for (const k of air.air)
    extras.push(
      REAL.weather(
        k,
        k === 'embers' ? { n: REAL.LOW ? 40 : 90 } : k === 'ash' ? { n: REAL.LOW ? 120 : 300 } : {},
      ),
    );
  for (const e of extras) {
    track(e.geometry);
    track(e.material);
    group.add(e);
  }
  REAL.lamps(lights);
  // nothing here moves by itself but these: the rest need not work out its place every frame
  group.updateMatrixWorld(true);
  scene.add(group);

  return {
    id: mapId,
    meta,
    group,
    colliders,
    solidMeshes,
    ramps,
    beacons,
    barrels,
    pickups,
    chopper,
    lzBeam,
    lzRing,
    bounds: meta.bounds,
    look: air,
    minimapData: {
      roads: minimapRoads,
      buildings: minimapBuildings,
      ramps,
      waterNorthZ: meta.waterNorthZ || null,
    },
    /** Keep the sharp shadows round here. */
    follow(x, z) {
      sun.follow(x, z);
    },
    updateAtmosphere(dt, elapsed) {
      for (const s of sirenLights) {
        const flip = Math.sin(elapsed * 11 + s.phase) > 0;
        s.sRed.visible = flip;
        s.sBlue.visible = !flip;
      }
      for (const p of pickups)
        p.mesh.userData.glint.material.opacity = 0.24 + 0.14 * Math.sin(elapsed * 2.6 + p.x);
      if (beam) beam.rotation.y += dt * 0.5;
    },
    dispose() {
      scene.remove(group);
      chopper.dispose();
      for (const d of junk) d.dispose();
      group.traverse((o) => o.isInstancedMesh && o.dispose());
    },
  };
}
