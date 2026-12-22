// The city as data: roads, blocks, buildings, props and mission areas, plus the queries every other
// module uses (ground height, capsule collision, raycasts, line of sight, street pathing).
// Pure: no Three.js, no DOM. Same seed → identical city on every device, so clients never sync it.

import { rng, clamp } from './vec.js';

export const CITY_SIZE = 480;
const HALF = CITY_SIZE / 2;
export const CURB = 0.15; // sidewalks and blocks sit this high above the street
export const SIDEWALK = 4.5;
// Road centre lines (same on both axes). The two avenues through the origin are wider.
export const ROAD_POS = [-210, -140, -70, 0, 70, 140, 210];
const roadWidth = (p) => (p === 0 ? 20 : 14);
const roadLanes = (p) => (p === 0 ? 6 : 4);

// Props: footprint at yaw 0 (w along x, d along z), height, and gameplay flags. Yaw 0 faces -Z, so
// vehicles are long along z. `cw/cd` is a smaller collision footprint when only part is solid.
export const PROP_TYPES = {
  car: { w: 1.9, d: 4.6, h: 1.45, solid: true, movable: true, hp: 300 },
  van: { w: 2.1, d: 5.4, h: 2.35, solid: true, movable: true, hp: 420 },
  bus: { w: 2.6, d: 12, h: 3.2, solid: true, movable: false, hp: 1200 },
  lamp: { w: 0.35, d: 0.35, h: 9, solid: true, movable: false, hp: 0 },
  trafficLight: { w: 0.4, d: 0.4, h: 6.5, solid: true, movable: false, hp: 0 },
  barrier: { w: 0.7, d: 3.2, h: 0.95, solid: true, movable: true, hp: 400 },
  dumpster: { w: 2.0, d: 1.4, h: 1.45, solid: true, movable: true, hp: 250 },
  bench: { w: 1.9, d: 0.65, h: 0.85, solid: true, movable: false, hp: 60 },
  tree: { w: 0.5, d: 0.5, h: 7.5, solid: true, movable: false, hp: 0 },
  hydrant: { w: 0.4, d: 0.4, h: 0.8, solid: true, movable: false, hp: 50 },
  billboard: { w: 0.7, d: 0.7, h: 11, solid: true, movable: false, hp: 0 },
  busStop: { w: 4.2, d: 1.7, h: 2.7, solid: true, movable: false, hp: 200 },
  container: { w: 2.45, d: 6.1, h: 2.6, solid: true, movable: true, hp: 1500 },
};

// Collider kinds (internal).
const K_BUILDING = 0;
const K_PROP = 1;
const K_GROUND = 2; // block slabs (sidewalk height)
const K_BOUND = 3; // invisible wall at the map edge
const K_SOLID = 4; // a mission's machines: nobody walks through them, shots and looks do not stop at them

const STEP = 0.5; // anything this much above the feet is stepped onto, higher is a wall
const CELL = 12; // spatial hash cell (m)
const GN = Math.ceil(CITY_SIZE / CELL);
const NAV = 4; // navigation grid cell (m)
const NN = CITY_SIZE / NAV;

/** Axis-aligned extents of a w×d rectangle rotated by yaw. */
function rotExtents(w, d, yaw) {
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  return { ex: (c * w + s * d) / 2, ez: (s * w + c * d) / 2 };
}

const rectsOverlap = (a, b, m = 0) =>
  a.x - a.w / 2 < b.x + b.w / 2 + m &&
  a.x + a.w / 2 > b.x - b.w / 2 - m &&
  a.z - a.d / 2 < b.z + b.d / 2 + m &&
  a.z + a.d / 2 > b.z - b.d / 2 - m;

function circleRect(cx, cz, r, rect) {
  const px = clamp(cx, rect.x - rect.w / 2, rect.x + rect.w / 2);
  const pz = clamp(cz, rect.z - rect.d / 2, rect.z + rect.d / 2);
  return (px - cx) ** 2 + (pz - cz) ** 2 < r * r;
}

export function createLayout(seed = 1) {
  const R = rng((seed >>> 0) * 2654435761 + 12345);

  // ---------------------------------------------------------------- roads and blocks
  const roads = [];
  for (const p of ROAD_POS) {
    roads.push({ x: p, z: 0, w: roadWidth(p), d: CITY_SIZE, dir: 'z', lanes: roadLanes(p) });
    roads.push({ x: 0, z: p, w: CITY_SIZE, d: roadWidth(p), dir: 'x', lanes: roadLanes(p) });
  }
  // Intervals between road edges along one axis: [lo, hi, roadBefore, roadAfter].
  const spans = [];
  let prev = -HALF;
  let prevRoad = false;
  for (const p of ROAD_POS) {
    spans.push([prev, p - roadWidth(p) / 2, prevRoad, true]);
    prev = p + roadWidth(p) / 2;
    prevRoad = true;
  }
  spans.push([prev, HALF, true, false]);

  const AREA_DEF = {
    plaza: { cx: -36.5, cz: 36.5, radius: 32 },
    grid: { cx: 105, cz: 105, radius: 32 },
    evac: { cx: -105, cz: -105, radius: 32 },
    arena: { cx: 70, cz: -70, radius: 48 },
  };
  const inAnyArea = (rect, margin) => {
    for (const k in AREA_DEF) {
      const a = AREA_DEF[k];
      if (circleRect(a.cx, a.cz, a.radius + margin, rect)) return k;
    }
    return null;
  };

  const blocks = [];
  const buildings = [];
  const roofProps = [];
  for (let i = 0; i < spans.length; i++) {
    for (let j = 0; j < spans.length; j++) {
      const [x0, x1, wR, eR] = spans[i];
      const [z0, z1, nR, sR] = spans[j];
      const block = {
        id: blocks.length,
        i,
        j,
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        w: x1 - x0,
        d: z1 - z0,
        roadSides: { w: wR, e: eR, n: nR, s: sR }, // n = -z side
        lots: [],
      };
      const r = Math.hypot(block.x, block.z);
      block.district =
        r < 75
          ? 'core'
          : r < 160
            ? 'mid'
            : Math.max(Math.abs(block.x), Math.abs(block.z)) > 215
              ? 'edge'
              : 'outer';
      blocks.push(block);
      // Buildable area: inside the sidewalks (or 1 m in from the map edge).
      const bx0 = x0 + (wR ? SIDEWALK : 1);
      const bx1 = x1 - (eR ? SIDEWALK : 1);
      const bz0 = z0 + (nR ? SIDEWALK : 1);
      const bz1 = z1 - (sR ? SIDEWALK : 1);
      const minLot = { core: 22, mid: 15, outer: 11, edge: 14 }[block.district];
      const lots = [];
      splitLot({ x0: bx0, x1: bx1, z0: bz0, z1: bz1 }, minLot, 0, lots);
      for (const L of lots) {
        const lot = {
          x: (L.x0 + L.x1) / 2,
          z: (L.z0 + L.z1) / 2,
          w: L.x1 - L.x0,
          d: L.z1 - L.z0,
          use: 'building',
        };
        block.lots.push(lot);
        const area = inAnyArea(lot, 2);
        if (area) {
          lot.use = 'plaza';
          lot.area = area;
          continue;
        }
        if (block.district !== 'core' && R.chance(block.district === 'edge' ? 0.18 : 0.07)) {
          lot.use = block.district === 'edge' ? 'yard' : R.chance(0.6) ? 'parking' : 'plaza';
          continue;
        }
        makeBuilding(lot, block, L);
      }
    }
  }

  function splitLot(L, minLot, depth, out) {
    const w = L.x1 - L.x0;
    const d = L.z1 - L.z0;
    const canX = w >= minLot * 2;
    const canZ = d >= minLot * 2;
    if ((!canX && !canZ) || (depth > 0 && R.chance(0.12 + depth * 0.08))) {
      out.push(L);
      return;
    }
    const alongX = canX && (!canZ || w > d || (w === d && R.chance(0.5)));
    const t = R.range(0.38, 0.62);
    if (alongX) {
      const m = Math.max(L.x0 + minLot, Math.min(L.x1 - minLot, L.x0 + w * t));
      splitLot({ ...L, x1: m }, minLot, depth + 1, out);
      splitLot({ ...L, x0: m }, minLot, depth + 1, out);
    } else {
      const m = Math.max(L.z0 + minLot, Math.min(L.z1 - minLot, L.z0 + d * t));
      splitLot({ ...L, z1: m }, minLot, depth + 1, out);
      splitLot({ ...L, z0: m }, minLot, depth + 1, out);
    }
  }

  function pickStyle(r, district) {
    const u = R();
    if (district === 'edge') return u < 0.6 ? 'warehouse' : u < 0.85 ? 'brick' : 'concrete';
    if (r < 95) return u < 0.68 ? 'glass' : 'office';
    if (r < 130) return u < 0.42 ? 'glass' : u < 0.72 ? 'office' : u < 0.88 ? 'concrete' : 'brick';
    if (r < 165) return u < 0.2 ? 'glass' : u < 0.5 ? 'office' : u < 0.78 ? 'concrete' : 'brick';
    return u < 0.45 ? 'brick' : u < 0.8 ? 'concrete' : u < 0.95 ? 'office' : 'warehouse';
  }

  function makeBuilding(lot, block, L) {
    // Small random setbacks on interior sides make alleys; street sides stay near the sidewalk line.
    const bounds = {
      x0: L.x0 + R.range(0, 0.6),
      x1: L.x1 - R.range(0, 0.6),
      z0: L.z0 + R.range(0, 0.6),
      z1: L.z1 - R.range(0, 0.6),
    };
    if (R.chance(0.35)) {
      // A real alley on one side.
      const s = R.int(0, 3);
      const a = R.range(1.6, 3.2) / 2;
      if (s === 0) bounds.x0 += a;
      else if (s === 1) bounds.x1 -= a;
      else if (s === 2) bounds.z0 += a;
      else bounds.z1 -= a;
    }
    const w = bounds.x1 - bounds.x0;
    const d = bounds.z1 - bounds.z0;
    const x = (bounds.x0 + bounds.x1) / 2;
    const z = (bounds.z0 + bounds.z1) / 2;
    const r = Math.hypot(x, z);
    const style = pickStyle(r, block.district);
    const floorH = { glass: 3.9, office: 3.8, concrete: 3.5, brick: 3.3, warehouse: 7 }[style];
    let lo, hi;
    if (style === 'warehouse') [lo, hi] = [7, 12];
    else if (style === 'glass') [lo, hi] = r < 95 ? [75, 145] : [42, 92];
    else if (style === 'office') [lo, hi] = r < 95 ? [45, 92] : r < 165 ? [26, 62] : [18, 36];
    else if (style === 'concrete') [lo, hi] = r < 165 ? [18, 46] : [12, 30];
    else [lo, hi] = r < 165 ? [13, 30] : [10, 24];
    // Slender lots get shorter buildings.
    hi = Math.max(lo, Math.min(hi, Math.min(w, d) * 6));
    let h;
    let floors = 1;
    if (style === 'warehouse') h = R.range(lo, hi);
    else {
      floors = Math.max(3, Math.round(R.range(lo, hi) / floorH));
      h = floors * floorH + (style === 'glass' ? 0.6 : 1.1);
    }
    h = Math.round(h * 100) / 100;
    const b = {
      id: buildings.length,
      x,
      z,
      w,
      d,
      h,
      yaw: 0,
      style,
      roofY: h,
      floorH,
      floors,
      block: block.id,
      tiers: [],
    };
    lot.building = b.id;
    // Tiers: podium + tower + upper setback for tall towers; a single box otherwise.
    const tiers = b.tiers;
    if ((style === 'glass' || style === 'office') && h > 40 && Math.min(w, d) > 18) {
      const podium = Math.round(R.range(2, 5)) * floorH + 0.6;
      tiers.push({ x, z, w, d, y0: 0, y1: podium });
      let inset = R.range(1.8, 4.5);
      let tw = w - inset * 2;
      let td = d - inset * 2;
      let ox = R.range(-1, 1) * Math.min(2, inset - 1);
      let oz = R.range(-1, 1) * Math.min(2, inset - 1);
      let y0 = podium;
      if (h > 85 && R.chance(0.75)) {
        const ym = Math.round((h * R.range(0.62, 0.8)) / floorH) * floorH + 0.6;
        tiers.push({ x: x + ox, z: z + oz, w: tw, d: td, y0, y1: ym });
        y0 = ym;
        inset = R.range(1.8, 3.2);
        tw -= inset * 2;
        td -= inset * 2;
      }
      tiers.push({ x: x + ox, z: z + oz, w: Math.max(8, tw), d: Math.max(8, td), y0, y1: h });
      // Mechanical crown on top of the tallest towers.
      if (style === 'glass' && h > 70) {
        const t = tiers[tiers.length - 1];
        const ch = R.range(4, 9);
        tiers.push({
          x: t.x,
          z: t.z,
          w: t.w * R.range(0.45, 0.65),
          d: t.d * R.range(0.45, 0.65),
          y0: h,
          y1: h + ch,
          crown: true,
        });
        b.h = Math.round((h + ch) * 100) / 100;
      }
    } else if (
      (style === 'office' || style === 'concrete') &&
      h > 28 &&
      Math.min(w, d) > 16 &&
      R.chance(0.5)
    ) {
      const y1 = Math.round((h * R.range(0.55, 0.75)) / floorH) * floorH + 0.6;
      tiers.push({ x, z, w, d, y0: 0, y1 });
      const inset = R.range(2, 4);
      tiers.push({ x, z, w: w - inset * 2, d: d - inset * 2, y0: y1, y1: h });
    } else {
      tiers.push({ x, z, w, d, y0: 0, y1: h });
    }
    b.roofY = b.h;
    for (const t of tiers) {
      // Keep every tier inside the base footprint.
      const ax0 = Math.max(t.x - t.w / 2, x - w / 2);
      const ax1 = Math.min(t.x + t.w / 2, x + w / 2);
      const az0 = Math.max(t.z - t.d / 2, z - d / 2);
      const az1 = Math.min(t.z + t.d / 2, z + d / 2);
      t.x = (ax0 + ax1) / 2;
      t.z = (az0 + az1) / 2;
      t.w = ax1 - ax0;
      t.d = az1 - az0;
    }
    buildings.push(b);
    addRoofClutter(b);
  }

  // Rooftop details that also collide (AC units, water tanks, stair houses, antennas, billboards).
  function addRoofClutter(b) {
    const roofs = b.tiers.filter((t) => !t.crown);
    const placed = [];
    const tryPlace = (t, type, w, d, h, extra = {}) => {
      for (let k = 0; k < 8; k++) {
        const margin = 1.2;
        if (t.w < w + margin * 2 || t.d < d + margin * 2) return null;
        const x = t.x + R.range(-1, 1) * (t.w / 2 - w / 2 - margin);
        const z = t.z + R.range(-1, 1) * (t.d / 2 - d / 2 - margin);
        const rect = { x, z, w, d };
        if (placed.some((p) => p.y === t.y1 && rectsOverlap(p, rect, 0.8))) continue;
        const rp = { type, x, y: t.y1, z, w, d, h, yaw: 0, buildingId: b.id, ...extra };
        placed.push(rp);
        roofProps.push(rp);
        return rp;
      }
      return null;
    };
    for (const t of roofs) {
      const area = t.w * t.d;
      const top = t === roofs[roofs.length - 1];
      if (b.style === 'warehouse') {
        for (let k = 0; k < Math.min(4, Math.floor(area / 150)); k++) tryPlace(t, 'vent', 1.6, 1.6, 1.1);
        continue;
      }
      const nAc = Math.min(6, Math.floor(area / 160) + R.int(0, 2));
      for (let k = 0; k < nAc; k++) {
        if (R.chance(0.5)) tryPlace(t, 'ac', 2.4, 1.5, 1.3);
        else tryPlace(t, 'ac', 1.5, 2.4, 1.3);
      }
      if (!top) continue;
      if (b.style === 'brick' && R.chance(0.65)) tryPlace(t, 'tank', 3.4, 3.4, 5.2);
      if (b.style !== 'glass' && R.chance(0.7)) tryPlace(t, 'stair', 3.2, 4.2, 3.2);
      if (b.style === 'glass' && b.h > 100 && R.chance(0.5) && !b.tiers.some((q) => q.crown))
        tryPlace(t, 'helipad', 14, 14, 0.3);
      const nAnt = b.h > 60 ? R.int(1, 3) : R.chance(0.4) ? 1 : 0;
      for (let k = 0; k < nAnt; k++) tryPlace(t, 'antenna', 0.5, 0.5, R.range(6, b.h > 90 ? 22 : 10));
      if (b.h < 32 && b.style !== 'glass' && R.chance(0.22)) {
        const along = t.w > t.d;
        tryPlace(t, 'billboard', along ? 10 : 0.8, along ? 0.8 : 10, 6.5, { face: along ? 'z' : 'x' });
      }
    }
    // Antennas on crowns too.
    const crown = b.tiers.find((t) => t.crown);
    if (crown) {
      for (let k = 0; k < R.int(1, 2); k++) {
        const rp = {
          type: 'antenna',
          x: crown.x + R.range(-0.3, 0.3) * crown.w,
          y: crown.y1,
          z: crown.z + R.range(-0.3, 0.3) * crown.d,
          w: 0.6,
          d: 0.6,
          h: R.range(10, 26),
          yaw: 0,
          buildingId: b.id,
        };
        roofProps.push(rp);
        b.h = Math.max(b.h, Math.round((rp.y + rp.h) * 100) / 100);
      }
    }
  }

  // ---------------------------------------------------------------- colliders + spatial hash
  // Struct-of-arrays so queries stay allocation free.
  let cap = 8192;
  let cMinX = new Float64Array(cap);
  let cMaxX = new Float64Array(cap);
  let cMinY = new Float64Array(cap);
  let cMaxY = new Float64Array(cap);
  let cMinZ = new Float64Array(cap);
  let cMaxZ = new Float64Array(cap);
  let cKind = new Uint8Array(cap);
  let cId = new Int32Array(cap);
  let nCol = 0;
  const cells = Array.from({ length: GN * GN }, () => []);
  let stamp = new Uint32Array(cap);
  let stampN = 1;

  function grow() {
    const n = cap * 2;
    const g = (A, T) => {
      const b = new T(n);
      b.set(A);
      return b;
    };
    cMinX = g(cMinX, Float64Array);
    cMaxX = g(cMaxX, Float64Array);
    cMinY = g(cMinY, Float64Array);
    cMaxY = g(cMaxY, Float64Array);
    cMinZ = g(cMinZ, Float64Array);
    cMaxZ = g(cMaxZ, Float64Array);
    cKind = g(cKind, Uint8Array);
    cId = g(cId, Int32Array);
    stamp = g(stamp, Uint32Array);
    cap = n;
  }
  const cellX = (x) => clamp(Math.floor((x + HALF) / CELL), 0, GN - 1);
  function insert(c) {
    const i0 = cellX(cMinX[c]);
    const i1 = cellX(cMaxX[c]);
    const j0 = cellX(cMinZ[c]);
    const j1 = cellX(cMaxZ[c]);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * GN + i].push(c);
  }
  function unlink(c) {
    const i0 = cellX(cMinX[c]);
    const i1 = cellX(cMaxX[c]);
    const j0 = cellX(cMinZ[c]);
    const j1 = cellX(cMaxZ[c]);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const list = cells[j * GN + i];
        const k = list.indexOf(c);
        if (k >= 0) list.splice(k, 1);
      }
  }
  function addCollider(minX, minY, minZ, maxX, maxY, maxZ, kind, id) {
    if (nCol >= cap) grow();
    const c = nCol++;
    cMinX[c] = minX;
    cMinY[c] = minY;
    cMinZ[c] = minZ;
    cMaxX[c] = maxX;
    cMaxY[c] = maxY;
    cMaxZ[c] = maxZ;
    cKind[c] = kind;
    cId[c] = id;
    insert(c);
    return c;
  }
  // Calls fn(collider) once for each collider whose cell overlaps the xz box.
  function forBox(x0, z0, x1, z1, fn) {
    if (++stampN === 0xffffffff) {
      stamp.fill(0);
      stampN = 1;
    }
    const i0 = cellX(x0);
    const i1 = cellX(x1);
    const j0 = cellX(z0);
    const j1 = cellX(z1);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const list = cells[j * GN + i];
        for (let k = 0; k < list.length; k++) {
          const c = list[k];
          if (stamp[c] === stampN) continue;
          stamp[c] = stampN;
          if (fn(c) === false) return;
        }
      }
  }

  for (const blk of blocks) {
    addCollider(
      blk.x - blk.w / 2,
      0,
      blk.z - blk.d / 2,
      blk.x + blk.w / 2,
      CURB,
      blk.z + blk.d / 2,
      K_GROUND,
      blk.id,
    );
  }
  for (const b of buildings)
    for (const t of b.tiers)
      addCollider(t.x - t.w / 2, t.y0, t.z - t.d / 2, t.x + t.w / 2, t.y1, t.z + t.d / 2, K_BUILDING, b.id);
  for (const rp of roofProps) {
    const w = rp.type === 'antenna' ? 0.4 : rp.w;
    const d = rp.type === 'antenna' ? 0.4 : rp.d;
    addCollider(
      rp.x - w / 2,
      rp.y,
      rp.z - d / 2,
      rp.x + w / 2,
      rp.y + rp.h,
      rp.z + d / 2,
      K_BUILDING,
      rp.buildingId,
    );
  }
  const T = 20;
  addCollider(-HALF - T, -10, -HALF - T, -HALF, 1000, HALF + T, K_BOUND, -1);
  addCollider(HALF, -10, -HALF - T, HALF + T, 1000, HALF + T, K_BOUND, -1);
  addCollider(-HALF - T, -10, -HALF - T, HALF + T, 1000, -HALF, K_BOUND, -1);
  addCollider(-HALF - T, -10, HALF, HALF + T, 1000, HALF + T, K_BOUND, -1);

  // ---------------------------------------------------------------- props
  const props = [];
  const propCol = []; // prop id → collider index
  const blockedBy = (x, z, w, d, margin, ignoreGround = true) => {
    let hit = false;
    forBox(x - w / 2 - margin, z - d / 2 - margin, x + w / 2 + margin, z + d / 2 + margin, (c) => {
      if (cKind[c] === K_GROUND && ignoreGround) return;
      if (
        cMinX[c] < x + w / 2 + margin &&
        cMaxX[c] > x - w / 2 - margin &&
        cMinZ[c] < z + d / 2 + margin &&
        cMaxZ[c] > z - d / 2 - margin
      ) {
        hit = true;
        return false;
      }
    });
    return hit;
  };
  const onStreet = (x, z) => {
    for (const blk of blocks)
      if (Math.abs(x - blk.x) < blk.w / 2 && Math.abs(z - blk.z) < blk.d / 2) return false;
    return true;
  };
  const areaHit = (x, z, pad = 0) => {
    for (const k in AREA_DEF) {
      const a = AREA_DEF[k];
      if (Math.hypot(x - a.cx, z - a.cz) < a.radius + pad) return k;
    }
    return null;
  };

  function addProp(type, x, z, yaw = 0, extra = {}, { margin = 0.15, force = false } = {}) {
    const T0 = PROP_TYPES[type];
    const { ex, ez } = rotExtents(T0.w, T0.d, yaw);
    if (Math.abs(x) + ex > HALF - 0.5 || Math.abs(z) + ez > HALF - 0.5) return null;
    if (!force && blockedBy(x, z, ex * 2, ez * 2, margin)) return null;
    const y = onStreet(x, z) ? 0 : CURB;
    const p = {
      id: props.length,
      type,
      x: Math.round(x * 1000) / 1000,
      y,
      z: Math.round(z * 1000) / 1000,
      yaw: Math.round(yaw * 10000) / 10000,
      solid: T0.solid,
      movable: T0.movable,
      hp: T0.hp,
      ...extra,
    };
    props.push(p);
    propCol[p.id] = T0.solid
      ? addCollider(p.x - ex, y, p.z - ez, p.x + ex, y + T0.h, p.z + ez, K_PROP, p.id)
      : -1;
    return p;
  }

  const VEH_PAINT = 12;
  const vehicle = (type, x, z, yaw, opts) =>
    addProp(type, x, z, yaw, { variant: R.int(0, 3), paint: R.int(0, VEH_PAINT - 1) }, opts);

  // --- Mission areas first: hand-placed cover, so random street props fill in around them.
  const areas = {};
  const coverRing = (a, items, keep) => {
    for (const it of items) {
      const ang = it.a;
      const x = a.cx + Math.cos(ang) * it.r;
      const z = a.cz + Math.sin(ang) * it.r;
      if (keep.some((k) => Math.hypot(k.x - x, k.z - z) < it.clear)) continue;
      if (it.type === 'car' || it.type === 'van') vehicle(it.type, x, z, it.yaw, { margin: 0.6 });
      else addProp(it.type, x, z, it.yaw, {}, { margin: 0.6 });
    }
  };
  /** Four lamps round an area, their arms reaching inwards. */
  const lampRing = (a, r, turn, variant) => {
    for (let k = 0; k < 4; k++) {
      const ang = turn + (k * Math.PI) / 2;
      addProp(
        'lamp',
        a.cx + Math.cos(ang) * r,
        a.cz + Math.sin(ang) * r,
        Math.atan2(Math.cos(ang), Math.sin(ang)),
        { variant },
        { margin: 0.5 },
      );
    }
  };
  const P = (x, z, y = 0) => ({ x: Math.round(x * 1000) / 1000, y, z: Math.round(z * 1000) / 1000 });

  // Plaza: an open square with planters, burnt-out cars and barriers.
  {
    const a = AREA_DEF.plaza;
    const keep = [];
    for (let k = 0; k < 4; k++) keep.push({ x: a.cx + 14 + k * 2.6 - 4, z: a.cz + 24 });
    const items = [];
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + 0.3;
      items.push({
        type: k % 2 ? 'barrier' : 'car',
        a: ang,
        r: 14 + (k % 3) * 2,
        yaw: ang + R.range(-0.5, 0.5),
        clear: 4,
      });
    }
    items.push({ type: 'barrier', a: 0.1, r: 4, yaw: 0.4, clear: 3 });
    items.push({ type: 'barrier', a: 2.2, r: 5, yaw: 1.9, clear: 3 });
    items.push({ type: 'dumpster', a: 4.1, r: 6, yaw: 0.8, clear: 3 });
    items.push({ type: 'bench', a: 1.3, r: 9, yaw: 1.3, clear: 3 });
    items.push({ type: 'bench', a: 5.0, r: 9, yaw: 5.0, clear: 3 });
    items.push({ type: 'van', a: 3.3, r: 23, yaw: 0.2, clear: 4 });
    coverRing(a, items, keep);
    lampRing(a, 11, 0.62, 'led');
    areas.plaza = {
      center: P(a.cx, a.cz, CURB),
      radius: a.radius,
      heroSpawns: keep.map((k) => P(k.x, k.z, CURB)),
    };
  }
  // Grid: four relay pylons on an industrial lot, containers and barriers between them.
  {
    const a = AREA_DEF.grid;
    const targets = [
      P(a.cx - 13, a.cz - 13, CURB),
      P(a.cx + 13, a.cz - 13, CURB),
      P(a.cx + 13, a.cz + 13, CURB),
      P(a.cx - 13, a.cz + 13, CURB),
    ];
    const heroSpawns = [0, 1, 2, 3].map((k) => P(a.cx - 4 + k * 2.6, a.cz - 26, CURB));
    const keep = [...targets.map((t) => ({ x: t.x, z: t.z })), ...heroSpawns];
    const items = [
      { type: 'container', a: 0, r: 0, yaw: 0, clear: 5 },
      { type: 'container', a: Math.PI / 2, r: 20, yaw: Math.PI / 2, clear: 6 },
      { type: 'container', a: -Math.PI / 2, r: 17, yaw: Math.PI / 2, clear: 6 },
    ];
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
      items.push({ type: 'barrier', a: ang, r: k % 2 ? 9 : 21, yaw: ang + Math.PI / 2, clear: 4.5 });
    }
    items.push({ type: 'van', a: 2.6, r: 24, yaw: 1.1, clear: 4 });
    items.push({ type: 'car', a: 5.6, r: 24, yaw: 2.4, clear: 4 });
    coverRing(a, items, keep);
    lampRing(a, 11.5, 0, 'sodium');
    areas.grid = { center: P(a.cx, a.cz, CURB), radius: a.radius, heroSpawns, targets };
  }
  // Evac: a landing zone ringed by barriers; transport parks in the middle.
  {
    const a = AREA_DEF.evac;
    const defend = P(a.cx, a.cz, CURB);
    const heroSpawns = [0, 1, 2, 3].map((k) => P(a.cx - 4 + k * 2.6, a.cz + 15, CURB));
    const keep = [{ x: a.cx, z: a.cz, r: 12 }, ...heroSpawns];
    const items = [];
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2;
      items.push({ type: 'barrier', a: ang, r: 17, yaw: -ang, clear: k === 0 ? 0 : 3.5 });
    }
    items.push({ type: 'container', a: 0.8, r: 25, yaw: 0.8, clear: 4 });
    items.push({ type: 'container', a: 3.9, r: 25, yaw: 0.8, clear: 4 });
    items.push({ type: 'car', a: 2.3, r: 24, yaw: 0.5, clear: 4 });
    items.push({ type: 'van', a: 5.5, r: 23, yaw: 2.0, clear: 4 });
    coverRing(
      a,
      items.filter((it) => it.r > 12),
      heroSpawns,
    );
    lampRing(a, 19.5, 0.31, 'led');
    areas.evac = { center: P(a.cx, a.cz, CURB), radius: a.radius, heroSpawns, defend };
  }
  // Arena: a wide crossroads between towers; sparse heavy cover, open middle for the titan.
  {
    const a = AREA_DEF.arena;
    const heroSpawns = [0, 1, 2, 3].map((k) => P(a.cx - 4 + k * 2.6, a.cz + 38, 0));
    const items = [];
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + 0.2;
      const type = k % 3 === 0 ? 'container' : k % 3 === 1 ? 'car' : 'barrier';
      items.push({ type, a: ang, r: 20 + (k % 2) * 12, yaw: ang * 1.7, clear: 5 });
    }
    items.push({ type: 'bus', a: 2.9, r: 34, yaw: 0.3, clear: 6 });
    coverRing(a, items, heroSpawns);
    areas.arena = { center: P(a.cx, a.cz, 0), radius: a.radius, heroSpawns };
  }

  // --- Street furniture along every sidewalk.
  const isIntersectionNear = (x, z, pad) => {
    for (const p of ROAD_POS) {
      const hw = roadWidth(p) / 2 + pad;
      for (const q of ROAD_POS) {
        const hq = roadWidth(q) / 2 + pad;
        if (Math.abs(x - p) < hw && Math.abs(z - q) < hq) return true;
      }
    }
    return false;
  };
  const busStops = [];
  for (const blk of blocks) {
    const x0 = blk.x - blk.w / 2;
    const x1 = blk.x + blk.w / 2;
    const z0 = blk.z - blk.d / 2;
    const z1 = blk.z + blk.d / 2;
    const led = blk.district === 'core' || (blk.district === 'mid' && R.chance(0.5));
    const lampVar = led ? 'led' : 'sodium';
    // Sides: [start point, along dir, inward normal, length, faces road?]
    const sides = [
      { ok: blk.roadSides.n, sx: x0, sz: z0, dx: 1, dz: 0, nx: 0, nz: 1, len: blk.w },
      { ok: blk.roadSides.s, sx: x0, sz: z1, dx: 1, dz: 0, nx: 0, nz: -1, len: blk.w },
      { ok: blk.roadSides.w, sx: x0, sz: z0, dx: 0, dz: 1, nx: 1, nz: 0, len: blk.d },
      { ok: blk.roadSides.e, sx: x1, sz: z0, dx: 0, dz: 1, nx: -1, nz: 0, len: blk.d },
    ];
    for (const s of sides) {
      if (!s.ok) continue;
      // Yaw that faces the road (outward normal).
      const faceRoad = Math.atan2(s.nx, s.nz); // yawDir(yaw) = (-sin, -cos) = -n
      const along = Math.atan2(-s.dx, -s.dz);
      const at = (t, inset) => ({ x: s.sx + s.dx * t + s.nx * inset, z: s.sz + s.dz * t + s.nz * inset });
      // Lamps
      const n = Math.max(1, Math.round((s.len - 8) / 26));
      const step = (s.len - 8) / n;
      for (let k = 0; k <= n; k++) {
        const p = at(4 + k * step, 0.7);
        addProp('lamp', p.x, p.z, faceRoad, { variant: lampVar });
      }
      // Bus stop on some avenue sides.
      if (s.len > 40 && R.chance(blk.district === 'edge' ? 0.05 : 0.2)) {
        const t = s.len * R.range(0.35, 0.65);
        const p = at(t, 2.6);
        const bs = addProp('busStop', p.x, p.z, faceRoad, {}, { margin: 0.4 });
        if (bs) busStops.push({ x: p.x - s.nx * 2.6, z: p.z - s.nz * 2.6, along, s });
      }
      // Trees, hydrants, benches between lamps.
      const tree = blk.district !== 'edge' && R.chance(blk.district === 'core' ? 0.55 : 0.4);
      for (let t = 10; t < s.len - 8; t += R.range(9, 14)) {
        const u = R();
        if (tree && u < 0.55) {
          const p = at(t, 1.5);
          addProp('tree', p.x, p.z, R.range(0, 6.28), {}, { margin: 1.2 });
        } else if (u < 0.6 && R.chance(0.5)) {
          const p = at(t, 0.5);
          addProp('hydrant', p.x, p.z, faceRoad);
        } else if (u < 0.7) {
          const p = at(t, 3.6);
          addProp('bench', p.x, p.z, faceRoad, {}, { margin: 0.3 });
        } else if (u < 0.75 && blk.district !== 'core') {
          const p = at(t, SIDEWALK - 0.9);
          addProp('dumpster', p.x, p.z, along + Math.PI / 2, {}, { margin: 0.2 });
        }
      }
    }
    // Traffic lights on block corners that face an intersection.
    const corners = [
      // Mast arms pinwheel around the intersection (yaw = the way the arm reaches over the road).
      [blk.roadSides.w && blk.roadSides.n, x0 + 0.8, z0 + 0.8, 0],
      [blk.roadSides.e && blk.roadSides.n, x1 - 0.8, z0 + 0.8, -Math.PI / 2],
      [blk.roadSides.e && blk.roadSides.s, x1 - 0.8, z1 - 0.8, Math.PI],
      [blk.roadSides.w && blk.roadSides.s, x0 + 0.8, z1 - 0.8, Math.PI / 2],
    ];
    for (const [ok, x, z, yaw] of corners) if (ok) addProp('trafficLight', x, z, yaw);

    // Lot contents: parking lots with cars, yards with containers, plazas with trees and benches.
    for (const lot of blk.lots) {
      if (lot.use !== 'building' && !lot.area)
        addProp('lamp', lot.x, lot.z - lot.d / 2 + 0.9, Math.PI, { variant: lampVar }, { margin: 0.4 });
      if (lot.use === 'parking') {
        const rows = Math.max(1, Math.floor(lot.d / 7));
        for (let r = 0; r < rows; r++) {
          for (let x = lot.x - lot.w / 2 + 1.8; x < lot.x + lot.w / 2 - 1.8; x += 2.8) {
            if (!R.chance(0.6)) continue;
            vehicle(R.chance(0.85) ? 'car' : 'van', x, lot.z - lot.d / 2 + 3.5 + r * 7, r % 2 ? 0 : Math.PI, {
              margin: 0.15,
            });
          }
        }
        if (R.chance(0.6)) addProp('billboard', lot.x + R.range(-0.3, 0.3) * lot.w, lot.z, 0, { face: 'z' });
      } else if (lot.use === 'yard') {
        for (let k = 0; k < 4; k++) {
          addProp(
            'container',
            lot.x + R.range(-0.3, 0.3) * lot.w,
            lot.z + R.range(-0.3, 0.3) * lot.d,
            R.chance(0.5) ? 0 : Math.PI / 2,
            {},
            { margin: 0.4 },
          );
        }
        addProp('dumpster', lot.x + R.range(-0.4, 0.4) * lot.w, lot.z + R.range(-0.4, 0.4) * lot.d, 0);
      } else if (lot.use === 'plaza' && !lot.area) {
        for (let k = 0; k < 4; k++)
          addProp(
            'tree',
            lot.x + R.range(-0.35, 0.35) * lot.w,
            lot.z + R.range(-0.35, 0.35) * lot.d,
            R.range(0, 6.28),
            {},
            { margin: 2 },
          );
        addProp('bench', lot.x, lot.z, R.int(0, 3) * (Math.PI / 2));
      }
    }
  }
  // Buses at a few stops.
  for (const bs of busStops) {
    if (!R.chance(0.3)) continue;
    const s = bs.s;
    const x = bs.x - s.nx * 1.6;
    const z = bs.z - s.nz * 1.6;
    if (areaHit(x, z, 4)) continue;
    vehicle('bus', x, z, Math.atan2(-s.dx, -s.dz), { margin: 0.3 });
  }
  // Parked cars along the curb lanes, away from intersections, crosswalks and mission areas.
  for (const p of ROAD_POS) {
    const half = roadWidth(p) / 2;
    for (const side of [-1, 1]) {
      const off = p + side * (half - 1.35);
      for (let t = -HALF + 6; t < HALF - 6; t += R.range(5.6, 7.5)) {
        if (!R.chance(0.42)) continue;
        for (const dir of ['z', 'x']) {
          const x = dir === 'z' ? off : t;
          const z = dir === 'z' ? t : off;
          if (isIntersectionNear(x, z, 9)) continue;
          if (areaHit(x, z, 3)) continue;
          // Right-hand traffic: cars face the way their lane drives.
          const yaw = dir === 'z' ? (side > 0 ? 0 : Math.PI) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
          vehicle(R.chance(0.86) ? 'car' : 'van', x + R.range(-0.08, 0.08), z, yaw + R.range(-0.025, 0.025), {
            margin: 0.35,
          });
        }
      }
    }
  }
  // A few abandoned cars mid-road for texture (not in areas).
  for (let k = 0; k < 14; k++) {
    const p = R.pick(ROAD_POS);
    const t = R.range(-HALF + 20, HALF - 20);
    const dirZ = R.chance(0.5);
    const x = dirZ ? p + R.range(-3, 3) : t;
    const z = dirZ ? t : p + R.range(-3, 3);
    if (isIntersectionNear(x, z, 4) || areaHit(x, z, 6)) continue;
    vehicle('car', x, z, (dirZ ? 0 : Math.PI / 2) + R.range(-0.6, 0.6), { margin: 1 });
  }

  // ---------------------------------------------------------------- navigation grid
  const walk = new Uint8Array(NN * NN);
  {
    const pad = 0.6;
    for (let j = 0; j < NN; j++)
      for (let i = 0; i < NN; i++) {
        const x0 = -HALF + i * NAV;
        const z0 = -HALF + j * NAV;
        const cx = x0 + NAV / 2;
        const cz = z0 + NAV / 2;
        let ok = Math.abs(cx) < HALF - 1.5 && Math.abs(cz) < HALF - 1.5;
        if (ok)
          forBox(x0 - pad, z0 - pad, x0 + NAV + pad, z0 + NAV + pad, (c) => {
            const k = cKind[c];
            if (k === K_GROUND || k === K_BOUND) return;
            if (k === K_BUILDING) {
              if (cMinY[c] > 0.5) return; // upper tiers / roof clutter
              if (
                cMinX[c] < x0 + NAV + pad &&
                cMaxX[c] > x0 - pad &&
                cMinZ[c] < z0 + NAV + pad &&
                cMaxZ[c] > z0 - pad
              ) {
                ok = false;
                return false;
              }
            } else if (k === K_PROP && cMaxY[c] - cMinY[c] > 0.5) {
              // Props only block a cell when they cover its centre (cars, containers, buses).
              if (cMinX[c] - 0.3 < cx && cMaxX[c] + 0.3 > cx && cMinZ[c] - 0.3 < cz && cMaxZ[c] + 0.3 > cz) {
                ok = false;
                return false;
              }
            }
          });
        walk[j * NN + i] = ok ? 1 : 0;
      }
  }
  const navCell = (x, z) => {
    const i = clamp(Math.floor((x + HALF) / NAV), 0, NN - 1);
    const j = clamp(Math.floor((z + HALF) / NAV), 0, NN - 1);
    return j * NN + i;
  };
  const cellCX = (c) => -HALF + (c % NN) * NAV + NAV / 2;
  const cellCZ = (c) => -HALF + Math.floor(c / NN) * NAV + NAV / 2;

  // Nearest walkable cell (ring search) for points inside buildings or on roofs.
  function nearestWalk(c) {
    if (walk[c]) return c;
    const ci = c % NN;
    const cj = Math.floor(c / NN);
    for (let r = 1; r < 12; r++) {
      let best = -1;
      let bd = 1e9;
      for (let j = cj - r; j <= cj + r; j++)
        for (let i = ci - r; i <= ci + r; i++) {
          if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
          const k = j * NN + i;
          if (!walk[k]) continue;
          const dd = (i - ci) ** 2 + (j - cj) ** 2;
          if (dd < bd) ((bd = dd), (best = k));
        }
      if (best >= 0) return best;
    }
    return -1;
  }

  // Dijkstra flow fields toward a target cell, cached (LRU) because enemies share a few targets.
  const fields = new Map();
  const heapI = new Int32Array(NN * NN * 4);
  const heapD = new Float32Array(NN * NN * 4);
  const NB = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];
  function fieldFor(tc) {
    let f = fields.get(tc);
    if (f) {
      fields.delete(tc);
      fields.set(tc, f);
      return f;
    }
    f = new Float32Array(NN * NN).fill(Infinity);
    let hn = 0;
    const push = (i, d) => {
      let k = hn++;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heapD[p] <= d) break;
        heapI[k] = heapI[p];
        heapD[k] = heapD[p];
        k = p;
      }
      heapI[k] = i;
      heapD[k] = d;
    };
    const pop = () => {
      const top = heapI[0];
      const li = heapI[--hn];
      const ld = heapD[hn];
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= hn) break;
        if (c + 1 < hn && heapD[c + 1] < heapD[c]) c++;
        if (heapD[c] >= ld) break;
        heapI[k] = heapI[c];
        heapD[k] = heapD[c];
        k = c;
      }
      heapI[k] = li;
      heapD[k] = ld;
      return top;
    };
    f[tc] = 0;
    push(tc, 0);
    while (hn > 0) {
      const d0 = heapD[0];
      const c = pop();
      if (d0 > f[c]) continue;
      const ci = c % NN;
      const cj = (c - ci) / NN;
      for (let n = 0; n < 8; n++) {
        const [di, dj, w] = NB[n];
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
        const k = j * NN + i;
        if (!walk[k]) continue;
        if (di && dj && (!walk[cj * NN + i] || !walk[j * NN + ci])) continue; // no corner cutting
        const nd = d0 + w;
        if (nd < f[k]) {
          f[k] = nd;
          push(k, nd);
        }
      }
    }
    fields.set(tc, f);
    if (fields.size > 24) fields.delete(fields.keys().next().value);
    return f;
  }
  // Straight walk across the nav grid: every cell the line touches must be free (the one it starts in aside).
  function clearLine(ax, az, bx, bz) {
    const at = (v) => clamp(Math.floor((v + HALF) / NAV), 0, NN - 1);
    let i = at(ax);
    let j = at(az);
    const [i1, j1] = [at(bx), at(bz)];
    const [dx, dz] = [bx - ax, bz - az];
    const [si, sj] = [dx > 0 ? 1 : -1, dz > 0 ? 1 : -1];
    const edge = (k, s) => -HALF + (s > 0 ? k + 1 : k) * NAV;
    let tx = dx ? (edge(i, si) - ax) / dx : Infinity;
    let tz = dz ? (edge(j, sj) - az) / dz : Infinity;
    for (let guard = 0; guard < NN * 2 + 2 && (i !== i1 || j !== j1); guard++) {
      if (Math.min(tx, tz) > 1) break;
      if (Math.abs(tx - tz) < 1e-6) {
        // right over a corner: both cells beside it count
        if (!walk[clamp(j + sj, 0, NN - 1) * NN + i] || !walk[j * NN + clamp(i + si, 0, NN - 1)])
          return false;
      }
      if (tx < tz) {
        i += si;
        tx += NAV / Math.abs(dx);
      } else {
        j += sj;
        tz += NAV / Math.abs(dz);
      }
      if (i < 0 || j < 0 || i >= NN || j >= NN) break;
      if (!walk[j * NN + i]) return false;
    }
    return walk[j1 * NN + i1] === 1;
  }

  /**
   * Between the backs of some buildings there are yards with no way out on foot. For anyone standing in one: the
   * nearest spot on the streets. null in the open. (A search away from the spot, stepping where a body fits with a
   * hop, that stops as soon as it is well away.)
   */
  const YARD = { step: 0.4, far: 34 };
  function exitFrom(pos) {
    const n = Math.ceil(YARD.far / YARD.step) + 2;
    const side = n * 2 + 1;
    const seen = new Uint8Array(side * side);
    const rings = [[[0, 0]]]; // the spots found, by distance: the furthest is looked at first
    seen[n * side + n] = 1;
    const y = pos.y + 1.6;
    for (let r = 0; r >= 0;) {
      const cell = rings[r] && rings[r].pop();
      if (!cell) {
        r--;
        continue;
      }
      for (let k = 0; k < 4; k++) {
        const i = cell[0] + NB[k][0];
        const j = cell[1] + NB[k][1];
        const q = (j + n) * side + i + n;
        if (seen[q]) continue;
        seen[q] = 1;
        const p = { x: pos.x + i * YARD.step, y, z: pos.z + j * YARD.step };
        const [x, z] = [p.x, p.z];
        collide(p, 0.45, 1.85, null);
        if (Math.abs(p.x - x) + Math.abs(p.z - z) > 0.004) continue;
        const d = Math.hypot(i, j);
        if (d * YARD.step > YARD.far) return null;
        const ring = Math.floor(d);
        (rings[ring] ||= []).push([i, j]);
        if (ring > r) r = ring;
      }
    }
    const f = fieldFor(navCell(areas.start.x, areas.start.z));
    let best = -1;
    let bd = Infinity;
    for (let c = 0; c < NN * NN; c++) {
      if (!walk[c] || f[c] === Infinity) continue;
      const d = (cellCX(c) - pos.x) ** 2 + (cellCZ(c) - pos.z) ** 2;
      if (d < bd) ((bd = d), (best = c));
    }
    return best < 0 ? null : { x: cellCX(best), y: groundAt(cellCX(best), cellCZ(best)), z: cellCZ(best) };
  }

  // ---------------------------------------------------------------- queries
  function groundAt(x, z) {
    let y = 0;
    forBox(x, z, x, z, (c) => {
      if (cKind[c] === K_BOUND || cKind[c] === K_SOLID) return;
      if (x >= cMinX[c] && x <= cMaxX[c] && z >= cMinZ[c] && z <= cMaxZ[c] && cMaxY[c] > y) y = cMaxY[c];
    });
    return y;
  }

  function collide(pos, radius = 0.45, height = 1.85, vel = null) {
    let grounded = false;
    let hitWall = false;
    // Ground: highest top under the inner part of the capsule that we are standing on or just fell through.
    const fall = vel && vel.y < 0 ? Math.min(3, -vel.y * 0.06) : 0;
    const gr = radius * 0.55;
    let groundY = 0;
    forBox(pos.x - gr, pos.z - gr, pos.x + gr, pos.z + gr, (c) => {
      if (cKind[c] === K_BOUND) return;
      const top = cMaxY[c];
      if (top <= groundY || top > pos.y + STEP + fall) return;
      if (cMinX[c] < pos.x + gr && cMaxX[c] > pos.x - gr && cMinZ[c] < pos.z + gr && cMaxZ[c] > pos.z - gr)
        groundY = top;
    });
    if (pos.y <= groundY + 0.03) {
      pos.y = groundY;
      grounded = true;
      if (vel && vel.y < 0) vel.y = 0;
    }
    // Walls: push the capsule's circle out of every box it overlaps vertically.
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      forBox(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius, (c) => {
        if (cMaxY[c] <= pos.y + STEP || cMinY[c] >= pos.y + height) return;
        if (cMaxY[c] <= groundY + 0.01 && grounded) return;
        const px = clamp(pos.x, cMinX[c], cMaxX[c]);
        const pz = clamp(pos.z, cMinZ[c], cMaxZ[c]);
        let dx = pos.x - px;
        let dz = pos.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) return;
        let nx;
        let nz;
        let push;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          nx = dx / d;
          nz = dz / d;
          push = radius - d;
        } else {
          // Centre inside the box: near the top → stand on it, otherwise leave by the closest side.
          if (cKind[c] !== K_BOUND && pos.y > cMaxY[c] - 1.2 && (!vel || vel.y <= 0.5)) {
            pos.y = cMaxY[c];
            groundY = cMaxY[c];
            grounded = true;
            if (vel && vel.y < 0) vel.y = 0;
            moved = true;
            return;
          }
          const l = pos.x - cMinX[c];
          const r = cMaxX[c] - pos.x;
          const b = pos.z - cMinZ[c];
          const f = cMaxZ[c] - pos.z;
          const m = Math.min(l, r, b, f);
          if (m === l) ((nx = -1), (nz = 0), (push = l + radius));
          else if (m === r) ((nx = 1), (nz = 0), (push = r + radius));
          else if (m === b) ((nx = 0), (nz = -1), (push = b + radius));
          else ((nx = 0), (nz = 1), (push = f + radius));
        }
        pos.x += nx * (push + 1e-4);
        pos.z += nz * (push + 1e-4);
        if (vel) {
          const vn = vel.x * nx + vel.z * nz;
          if (vn < 0) {
            vel.x -= vn * nx;
            vel.z -= vn * nz;
          }
        }
        hitWall = true;
        moved = true;
      });
      if (!moved) break;
    }
    return { grounded, groundY, hitWall };
  }

  // Ray vs boxes: 2D DDA through the hash grid, slab test per box, early out once past the best hit.
  const hit = { dist: 0, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 0 } };
  function rayCore(ox, oy, oz, dx, dy, dz, maxDist, useProps, useGround, useSolids = false) {
    let best = maxDist;
    let bestC = -1;
    let bnx = 0;
    let bny = 0;
    let bnz = 0;
    // Street plane (y = 0) inside the city square.
    if (useGround && dy < -1e-9) {
      const t = -oy / dy;
      if (t >= 0 && t < best) {
        best = t;
        bestC = -2;
        bnx = 0;
        bny = 1;
        bnz = 0;
      }
    }
    const idx = dx !== 0 ? 1 / dx : Infinity;
    const idy = dy !== 0 ? 1 / dy : Infinity;
    const idz = dz !== 0 ? 1 / dz : Infinity;
    if (++stampN === 0xffffffff) {
      stamp.fill(0);
      stampN = 1;
    }
    const testCell = (list) => {
      for (let k = 0; k < list.length; k++) {
        const c = list[k];
        if (stamp[c] === stampN) continue;
        stamp[c] = stampN;
        const kind = cKind[c];
        if (kind === K_BOUND || (kind === K_SOLID && !useSolids)) continue;
        if (kind === K_PROP && !useProps) continue;
        if (kind === K_GROUND && !useGround) continue;
        let t0x = (cMinX[c] - ox) * idx;
        let t1x = (cMaxX[c] - ox) * idx;
        if (t0x > t1x) [t0x, t1x] = [t1x, t0x];
        let t0y = (cMinY[c] - oy) * idy;
        let t1y = (cMaxY[c] - oy) * idy;
        if (t0y > t1y) [t0y, t1y] = [t1y, t0y];
        let t0z = (cMinZ[c] - oz) * idz;
        let t1z = (cMaxZ[c] - oz) * idz;
        if (t0z > t1z) [t0z, t1z] = [t1z, t0z];
        // NaN guards for rays parallel to a slab (0 * Infinity).
        if (dx === 0)
          ox < cMinX[c] || ox > cMaxX[c]
            ? ((t0x = Infinity), (t1x = -Infinity))
            : ((t0x = -Infinity), (t1x = Infinity));
        if (dy === 0)
          oy < cMinY[c] || oy > cMaxY[c]
            ? ((t0y = Infinity), (t1y = -Infinity))
            : ((t0y = -Infinity), (t1y = Infinity));
        if (dz === 0)
          oz < cMinZ[c] || oz > cMaxZ[c]
            ? ((t0z = Infinity), (t1z = -Infinity))
            : ((t0z = -Infinity), (t1z = Infinity));
        const tn = Math.max(t0x, t0y, t0z);
        const tf = Math.min(t1x, t1y, t1z);
        if (tn > tf || tf < 0 || tn < 0 || tn >= best) continue; // tn < 0: starts inside, ignore
        best = tn;
        bestC = c;
        if (tn === t0x) ((bnx = dx > 0 ? -1 : 1), (bny = 0), (bnz = 0));
        else if (tn === t0y) ((bnx = 0), (bny = dy > 0 ? -1 : 1), (bnz = 0));
        else ((bnx = 0), (bny = 0), (bnz = dz > 0 ? -1 : 1));
      }
    };
    // Clip the ray to the grid square.
    let tEnter = 0;
    let tExit = best;
    for (const [o, inv] of [
      [ox, idx],
      [oz, idz],
    ]) {
      if (inv === Infinity) {
        if (o < -HALF || o > HALF) return null;
        continue;
      }
      let a = (-HALF - o) * inv;
      let b = (HALF - o) * inv;
      if (a > b) [a, b] = [b, a];
      tEnter = Math.max(tEnter, a);
      tExit = Math.min(tExit, b);
    }
    if (tEnter <= tExit) {
      const sx = ox + dx * (tEnter + 1e-6);
      const sz = oz + dz * (tEnter + 1e-6);
      let i = cellX(sx);
      let j = cellX(sz);
      const stepI = dx > 0 ? 1 : -1;
      const stepJ = dz > 0 ? 1 : -1;
      const cellEdge = (k, s) => -HALF + (s > 0 ? k + 1 : k) * CELL;
      let tMaxX = dx !== 0 ? (cellEdge(i, stepI) - ox) * idx : Infinity;
      let tMaxZ = dz !== 0 ? (cellEdge(j, stepJ) - oz) * idz : Infinity;
      const tDX = dx !== 0 ? Math.abs(CELL * idx) : Infinity;
      const tDZ = dz !== 0 ? Math.abs(CELL * idz) : Infinity;
      let tCell = tEnter;
      for (let guard = 0; guard < GN * 2 + 2; guard++) {
        if (tCell > best) break;
        testCell(cells[j * GN + i]);
        if (tMaxX < tMaxZ) {
          tCell = tMaxX;
          tMaxX += tDX;
          i += stepI;
        } else {
          tCell = tMaxZ;
          tMaxZ += tDZ;
          j += stepJ;
        }
        if (i < 0 || j < 0 || i >= GN || j >= GN || tCell > tExit) break;
      }
    }
    if (bestC === -1) return null;
    hit.dist = best;
    hit.point = { x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
    hit.normal = { x: bnx, y: bny, z: bnz };
    hit.c = bestC;
    return hit;
  }

  function raycast(from, dir, maxDist = 500, { props: useProps = true, solids = false } = {}) {
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const h = rayCore(
      from.x,
      from.y,
      from.z,
      dir.x / l,
      dir.y / l,
      dir.z / l,
      maxDist,
      useProps,
      true,
      solids,
    );
    if (!h) return null;
    const out = { dist: h.dist, point: h.point, normal: h.normal };
    if (h.c >= 0) {
      if (cKind[h.c] === K_BUILDING) out.buildingId = cId[h.c];
      else if (cKind[h.c] === K_PROP) out.propId = cId[h.c];
    }
    return out;
  }

  function lineOfSight(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const L = Math.hypot(dx, dy, dz);
    if (L < 1e-6) return true;
    return !rayCore(a.x, a.y, a.z, dx / L, dy / L, dz / L, L - 0.05, true, false);
  }

  function overlapSphere(center, radius) {
    const out = [];
    const seenB = new Set();
    forBox(center.x - radius, center.z - radius, center.x + radius, center.z + radius, (c) => {
      const kind = cKind[c];
      if (kind === K_GROUND || kind === K_BOUND || kind === K_SOLID) return;
      const px = clamp(center.x, cMinX[c], cMaxX[c]);
      const py = clamp(center.y, cMinY[c], cMaxY[c]);
      const pz = clamp(center.z, cMinZ[c], cMaxZ[c]);
      if ((px - center.x) ** 2 + (py - center.y) ** 2 + (pz - center.z) ** 2 >= radius * radius) return;
      if (kind === K_BUILDING) {
        if (seenB.has(cId[c])) return;
        seenB.add(cId[c]);
        out.push({ kind: 'building', id: cId[c] });
      } else out.push({ kind: 'prop', id: cId[c] });
    });
    return out;
  }

  function navNext(from, to) {
    const out = (x, z) => ({ x, y: groundAt(x, z), z });
    if (clearLine(from.x, from.z, to.x, to.z)) return out(to.x, to.z);
    const tc = nearestWalk(navCell(to.x, to.z));
    let fc = navCell(from.x, from.z);
    if (tc < 0) return out(to.x, to.z);
    const f = fieldFor(tc);
    if (!walk[fc] || f[fc] === Infinity) {
      // Off the grid (inside a lot, on a roof, pushed into a car): head for the best nearby cell.
      const nc = nearestWalk(fc);
      if (nc < 0 || f[nc] === Infinity) return out(to.x, to.z);
      if (nc !== fc) return out(cellCX(nc), cellCZ(nc));
      fc = nc;
    }
    if (fc === tc) return out(to.x, to.z);
    // Follow the field downhill, then string-pull: the furthest cell along it we can walk straight to.
    let cur = fc;
    let target = -1;
    for (let k = 0; k < 10; k++) {
      const ci = cur % NN;
      const cj = (cur - ci) / NN;
      let bestN = -1;
      let bd = f[cur];
      for (let n = 0; n < 8; n++) {
        const [di, dj] = NB[n];
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
        const kk = j * NN + i;
        if (di && dj && (!walk[cj * NN + i] || !walk[j * NN + ci])) continue; // not across a corner
        if (f[kk] < bd) ((bd = f[kk]), (bestN = kk));
      }
      if (bestN < 0) break;
      cur = bestN;
      if (cur === tc) {
        if (clearLine(from.x, from.z, to.x, to.z)) return out(to.x, to.z);
      }
      if (target < 0 || clearLine(from.x, from.z, cellCX(cur), cellCZ(cur))) target = cur;
      else break;
      if (cur === tc) break;
    }
    if (target < 0) return out(to.x, to.z);
    return out(cellCX(target), cellCZ(target));
  }

  // Moved / destroyed props update their collider (the sim calls these; optional for everyone else).
  function moveProp(id, pos, yaw = null) {
    const p = props[id];
    if (!p) return;
    const c = propCol[id];
    p.x = pos.x;
    p.y = pos.y ?? p.y;
    p.z = pos.z;
    if (yaw !== null) p.yaw = yaw;
    if (c < 0) return;
    const T0 = PROP_TYPES[p.type];
    const { ex, ez } = rotExtents(T0.w, T0.d, p.yaw);
    unlink(c);
    cMinX[c] = p.x - ex;
    cMaxX[c] = p.x + ex;
    cMinZ[c] = p.z - ez;
    cMaxZ[c] = p.z + ez;
    cMinY[c] = p.y;
    cMaxY[c] = p.y + T0.h;
    insert(c);
  }
  function removeProp(id) {
    const c = propCol[id];
    if (c === undefined || c < 0) return;
    unlink(c);
    propCol[id] = -1;
  }

  // The machines a mission is about (relays, the rescue transport) stand in the way like walls and can be stood on.
  // Called by the sim and by every player's game; the second call does nothing.
  const placed = new Set();
  function placeObjective(type, areaKey) {
    const area = areas[areaKey];
    if (!area || placed.has(areaKey)) return;
    placed.add(areaKey);
    const solid = (o, x0, x1, y0, y1, z0, z1) => {
      addCollider(o.x + x0, o.y + y0, o.z + z0, o.x + x1, o.y + y1, o.z + z1, K_SOLID, -1);
      if (y0 > 0.5) return;
      // whoever finds a way on foot goes round it
      const pad = 0.6;
      for (let j = 0; j < NN; j++) {
        const cz = -HALF + (j + 0.5) * NAV - o.z;
        if (cz < z0 - pad || cz > z1 + pad) continue;
        for (let i = 0; i < NN; i++) {
          const cx = -HALF + (i + 0.5) * NAV - o.x;
          if (cx > x0 - pad && cx < x1 + pad) walk[j * NN + i] = 0;
        }
      }
    };
    if (type === 'destroy')
      for (const t of area.targets || []) {
        // the plinth has eight sides: three boxes over each other come close
        for (const [a, b] of [
          [2.9, 1.2],
          [1.2, 2.9],
          [2.1, 2.1],
        ])
          solid(t, -a, a, 0, 0.42, -b, b);
        for (const [a, b] of [
          [2.5, 1.05],
          [1.05, 2.5],
          [1.85, 1.85],
        ])
          solid(t, -a, a, 0, 1, -b, b);
        solid(t, -1.75, 1.75, 1, 13, -1.75, 1.75);
      }
    if (type === 'defend' && area.defend) {
      const o = area.defend;
      solid(o, -1.2, 1.2, 0, 3.6, -8.6, -6.2);
      solid(o, -2.2, 2.2, 0, 5.35, -6.2, 4.4);
      solid(o, -2.85, 2.85, 0, 2.6, -1.2, 4.6);
      for (let k = 0; k < 5; k++) solid(o, -1.5, 1.5, 0, 1.55 - k * 0.3, 4.4, 5.2 + k * 0.62);
      solid(o, -1.5, 1.5, 3.6, 5.3, 4.4, 9.4);
      solid(o, -7.6, 7.6, 5.1, 5.66, -1, 2.2);
      for (const s of [-9, 9]) solid(o, s - 1.9, s + 1.9, 4.6, 6.03, -1.4, 2.4);
    }
    fields.clear();
  }

  // ---------------------------------------------------------------- area spawn points
  const freeAt = (x, z, r = 0.8) => {
    if (!walk[navCell(x, z)]) return false;
    const y = groundAt(x, z);
    return overlapSphere({ x, y: y + 1, z }, r + 0.5).length === 0;
  };
  for (const key of ['plaza', 'grid', 'evac', 'arena']) {
    const area = areas[key];
    const a = AREA_DEF[key];
    // Hero spawns: nudge any blocked one to a free spot nearby.
    area.heroSpawns = area.heroSpawns.map((s) => {
      for (let k = 0; k < 40; k++) {
        const ang = k * 2.4;
        const rr = k * 0.6;
        const x = s.x + Math.cos(ang) * rr;
        const z = s.z + Math.sin(ang) * rr;
        if (freeAt(x, z, 0.6)) return P(x, z, groundAt(x, z));
      }
      return s;
    });
    // Enemy spawns: on open street just outside the area, spread around it.
    const spawns = [];
    for (let k = 0; k < 24 && spawns.length < 10; k++) {
      const ang = (k / 24) * Math.PI * 2 + 0.13;
      for (let rr = a.radius + 8; rr < a.radius + 45; rr += 2) {
        const x = a.cx + Math.cos(ang) * rr;
        const z = a.cz + Math.sin(ang) * rr;
        if (Math.abs(x) > HALF - 6 || Math.abs(z) > HALF - 6) break;
        if (!freeAt(x, z, 1.2)) continue;
        if (spawns.some((s) => Math.hypot(s.x - x, s.z - z) < 14)) break;
        spawns.push(P(x, z, groundAt(x, z)));
        break;
      }
    }
    area.spawns = spawns;
  }
  const start = { x: 0, z: 70 };
  areas.start = { x: start.x, z: start.z, y: 0 };

  return {
    seed,
    size: CITY_SIZE,
    roads,
    blocks,
    buildings,
    props,
    roofProps,
    areas,
    curb: CURB,
    sidewalk: SIDEWALK,
    groundAt,
    collide,
    raycast,
    overlapSphere,
    lineOfSight,
    navNext,
    exitFrom,
    moveProp,
    removeProp,
    /** Whether a point is on the navigation grid (open ground enemies can walk). */
    walkable: (x, z) => walk[navCell(x, z)] === 1,
    placeObjective,
  };
}
