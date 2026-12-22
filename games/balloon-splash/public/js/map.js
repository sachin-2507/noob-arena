/* The map: the lie of the land, the lake, every house, stair, car and tree, and what otters and balloons bump into.
   No drawing here (that is land.js and town.js), and nothing that differs between devices: online, every player has to
   have exactly the same map. The test in test/map.mjs walks all over it looking for places to get stuck. */

/* ================= the lie of the land ================= */
const W = 170, // half the land (you can go as far as EDGE)
  EDGE = 136,
  WATER_Y = -0.8,
  DEEP = 0.82, // from here on otters swim
  KERB = 0.12,
  TOWN = { x: -20, z: -20 },
  QUAY = 46; // the lake begins at x = 46 and at z = 46, and runs on to the horizon beyond both
/** The two beaches' waterlines, either side of the quay. */
const beachX = (z) => 12 + 3 * Math.sin(z * 0.07 + 1) + 1.5 * Math.sin(z * 0.19),
  beachZ = (x) => 12 + 3 * Math.sin(x * 0.06 + 2) + 1.4 * Math.sin(x * 0.17 + 0.5);
const STREETS = [-95, -65, -35, -5, 25], // the middle of each street, both ways
  ROAD = 3.2; // half a street's width
/** Streets, and pavements a kerb higher; the promenade along the quay. */
function paved(x, z) {
  if (x > -98.2 && x < 28.2 && z > -98.2 && z < 28.2) return roadD(x, z) < ROAD ? 1 : 2;
  if ((x >= 28.2 && x <= QUAY && z >= -2 && z <= QUAY) || (z >= 28.2 && z <= QUAY && x >= -2 && x <= QUAY))
    return 2;
  return 0;
}
/** How far it is to the middle of the nearest street. */
function roadD(x, z) {
  if (x < -99 || x > 29 || z < -99 || z > 29) return 99;
  const m = (s) => Math.abs(((((s + 5) % 30) + 45) % 30) - 15);
  return Math.min(m(x), m(z));
}
function hills(x, z) {
  const h =
    1.9 * Math.sin(x * 0.029 + 0.5) * Math.cos(z * 0.025) +
    0.9 * Math.sin(x * 0.071 + 1.3) * Math.sin(z * 0.066 + 0.4) +
    0.25 * Math.sin(x * 0.19 + z * 0.15) +
    0.9;
  // no hollow so deep that the lake would stand in it
  return h < 0.4 ? -0.3 + 0.7 * Math.exp((h - 0.4) / 0.7) : h;
}
/** Metres inland from a beach's waterline (less than 0: out in the water); 99 where there is no beach. */
const shoreD = (x, z) => (x > QUAY - 0.5 ? beachZ(x) - z : z > QUAY - 0.5 ? beachX(z) - x : 99);
/** How far out in the lake a place is (from the beaches); less than 0 on land. */
const lakeD = (x, z) => Math.min(x - beachX(z), z - beachZ(x));
const inLake = (x, z) => lakeD(x, z) > 0 && (x > QUAY - 0.5 || z > QUAY - 0.5);
function terrainH(x, z) {
  const p = paved(x, z);
  if (p) {
    // under the quay's edge the bottom drops away
    const out = Math.max(x, z) - (QUAY - 0.5);
    if (out <= 0 || !(x > 12 && z > 12)) return p === 2 ? KERB : 0;
  }
  const d = lakeD(x, z);
  if (d > 0 && (x > QUAY - 0.5 || z > QUAY - 0.5)) return WATER_Y - 3 * (1 - Math.exp(-d / 11));
  let h = hills(x, z);
  // beaches: sand that rises slowly, then turns into the meadow
  const side = shoreD(x, z);
  if (side < 26) h = lerp(WATER_Y + 1.35 * (1 - Math.exp(-Math.max(0, side) / 8)), h, sstep(9, 26, side));
  // level where the town stands (close by the quay the level ends sooner: there the beach begins)
  const ax = Math.max(-101 - x, x - QUAY),
    az = Math.max(-101 - z, z - QUAY),
    by = ax > az ? (x > QUAY ? z : -99) : z > QUAY ? x : -99;
  h *= sstep(0, 1 + 17 * sstep(12, -6, by), Math.max(ax, az));
  // the edge of the world: the land climbs
  const e = Math.max(Math.abs(x), Math.abs(z)) - (EDGE + 2);
  if (e > 0) h += 14 * (1 - Math.exp(-(e * e * 0.006 + e * 0.22) / 14)) * sstep(-4, 12, side);
  return h;
}
const isWater = (x, z) => terrainH(x, z) < WATER_Y;
function tNormal(x, z, o) {
  if (paved(x, z)) return o.set(0, 1, 0);
  const e = 0.4;
  return o
    .set(terrainH(x - e, z) - terrainH(x + e, z), 2 * e, terrainH(x, z - e) - terrainH(x, z + e))
    .normalize();
}

/* ================= what is solid ================= */
/* Boxes, some with slanted tops: `planes` are [nx, ny, nz, d], and only what lies under all of them (n · p <= d) is
   solid. That makes stairs, pitched roofs and awnings. */
const boxes = [],
  grid = new Map(),
  GS = 16,
  EMPTY = [];
const gk = (i, j) => (i + 64) * 256 + (j + 64);
function addCollider(x0, y0, z0, x1, y1, z1, planes) {
  const b = { min: new V3(x0, y0, z0), max: new V3(x1, y1, z1), off: false, planes: planes || null };
  boxes.push(b);
  for (let i = Math.floor((x0 - 1) / GS); i <= Math.floor((x1 + 1) / GS); i++)
    for (let j = Math.floor((z0 - 1) / GS); j <= Math.floor((z1 + 1) / GS); j++) {
      const k = gk(i, j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
  return b;
}
/** A slanted plane: at height y over (x, z), rising by sx for every metre of x and by sz for every metre of z. */
function slant(x, z, y, sx, sz) {
  const l = 1 / Math.hypot(sx, 1, sz);
  const n = [-sx * l, l, -sz * l];
  return [...n, n[0] * x + n[1] * y + n[2] * z];
}
const near = (x, z) => grid.get(gk(Math.floor(x / GS), Math.floor(z / GS))) || EMPTY;
/** How high a solid's top is over (x, z). */
function topOf(b, x, z) {
  let y = b.max.y;
  if (b.planes) for (const p of b.planes) y = Math.min(y, (p[3] - p[0] * x - p[2] * z) / p[1]);
  return y;
}
function groundAt(x, z, y) {
  let g = terrainH(x, z);
  for (const b of near(x, z)) {
    if (b.off || b.min.y > y + 0.5) continue;
    if (x > b.min.x - 0.05 && x < b.max.x + 0.05 && z > b.min.z - 0.05 && z < b.max.z + 0.05) {
      const t = b.planes ? topOf(b, x, z) : b.max.y;
      if (t <= y + 0.5 && t > g) g = t;
    }
  }
  return g;
}
/** How deep a ball is in a solid (less than 0: not at all), and in n which way is out. */
function sphereBox(p, r, b, n) {
  const cx = clamp(p.x, b.min.x, b.max.x),
    cy = clamp(p.y, b.min.y, b.max.y),
    cz = clamp(p.z, b.min.z, b.max.z);
  const dx = p.x - cx,
    dy = p.y - cy,
    dz = p.z - cz,
    d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > r * r) return -1;
  if (b.planes) {
    // the side it is furthest out of
    let far = -1e9;
    const face = (d, x, y, z) => {
      if (d > far) {
        far = d;
        n.set(x, y, z);
      }
    };
    face(b.min.x - p.x, -1, 0, 0);
    face(p.x - b.max.x, 1, 0, 0);
    face(b.min.y - p.y, 0, -1, 0);
    face(p.y - b.max.y, 0, 1, 0);
    face(b.min.z - p.z, 0, 0, -1);
    face(p.z - b.max.z, 0, 0, 1);
    for (const q of b.planes) face(q[0] * p.x + q[1] * p.y + q[2] * p.z - q[3], q[0], q[1], q[2]);
    return far > r ? -1 : r - far;
  }
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    n.set(dx / d, dy / d, dz / d);
    return r - d;
  }
  const o = [p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z];
  let mi = 0;
  for (let i = 1; i < 6; i++) if (o[i] < o[mi]) mi = i;
  n.set(0, 0, 0);
  n[['x', 'x', 'y', 'y', 'z', 'z'][mi]] = mi % 2 ? 1 : -1;
  return o[mi] + r;
}
const AXES = ['x', 'y', 'z'];
/** How far along a line (from o, direction d) it enters a solid; Infinity if it does not within len. */
function segBox(o, d, len, b) {
  let t0 = 0,
    t1 = len;
  for (const a of AXES) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < b.min[a] || o[a] > b.max[a]) return Infinity;
    } else {
      let ta = (b.min[a] - o[a]) / d[a],
        tb = (b.max[a] - o[a]) / d[a];
      if (ta > tb) [ta, tb] = [tb, ta];
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return Infinity;
    }
  }
  if (b.planes)
    for (const q of b.planes) {
      const den = q[0] * d.x + q[1] * d.y + q[2] * d.z,
        out = q[3] - (q[0] * o.x + q[1] * o.y + q[2] * o.z);
      if (Math.abs(den) < 1e-9) {
        if (out < 0) return Infinity;
      } else if (den > 0) t1 = Math.min(t1, out / den);
      else t0 = Math.max(t0, out / den);
      if (t0 > t1) return Infinity;
    }
  return t0;
}
/** The first solid thing along a line: only the squares of the grid it crosses are looked at. */
let sweep = 0;
function rayBoxes(o, d, len) {
  let best = len;
  sweep++;
  let i = Math.floor(o.x / GS),
    j = Math.floor(o.z / GS);
  const si = d.x > 0 ? 1 : -1,
    sj = d.z > 0 ? 1 : -1;
  const ex = Math.abs(d.x) < 1e-9 ? 1e9 : Math.abs(GS / d.x),
    ez = Math.abs(d.z) < 1e-9 ? 1e9 : Math.abs(GS / d.z);
  let tx = Math.abs(d.x) < 1e-9 ? 1e9 : ((i + (si > 0 ? 1 : 0)) * GS - o.x) / d.x,
    tz = Math.abs(d.z) < 1e-9 ? 1e9 : ((j + (sj > 0 ? 1 : 0)) * GS - o.z) / d.z;
  for (let t = 0, k = 0; t <= best && k < 64; k++) {
    for (const b of grid.get(gk(i, j)) || EMPTY) {
      if (b.off || b.seen === sweep) continue;
      b.seen = sweep;
      const h = segBox(o, d, best, b);
      if (h < best) best = h;
    }
    if (tx < tz) {
      t = tx;
      tx += ex;
      i += si;
    } else {
      t = tz;
      tz += ez;
      j += sj;
    }
  }
  return best;
}
const _ld = new V3();
function los(a, b) {
  _ld.subVectors(b, a);
  const len = _ld.length();
  if (len < 0.01) return true;
  _ld.divideScalar(len);
  if (rayBoxes(a, _ld, len) < len - 0.05) return false;
  for (let s = 0.15; s < 1; s += 0.15) {
    const x = a.x + (b.x - a.x) * s,
      y = a.y + (b.y - a.y) * s,
      z = a.z + (b.z - a.z) * s;
    if (y < terrainH(x, z) + 0.1) return false;
  }
  return true;
}
function aimPoint(o, d, max, out) {
  let t = rayBoxes(o, d, max);
  for (let s = 0.5; s < t; s += 0.5) {
    const x = o.x + d.x * s,
      y = o.y + d.y * s,
      z = o.z + d.z * s;
    if (y < terrainH(x, z) || (y < WATER_Y && isWater(x, z))) {
      t = s;
      break;
    }
  }
  return out.copy(o).addScaledVector(d, t);
}
/** Room for something of radius r on dry ground. */
function spotFree(x, z, r) {
  if (terrainH(x, z) < WATER_Y + 0.3 || Math.abs(x) > EDGE - 2 || Math.abs(z) > EDGE - 2) return false;
  if (inLake(x + r, z) || inLake(x, z + r)) return false;
  for (const b of boxes)
    if (!b.off && x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) return false;
  return true;
}
function randSpot(r = 1.5, filter) {
  for (let i = 0; i < 300; i++) {
    const x = rand(-EDGE + 6, EDGE - 6),
      z = rand(-EDGE + 6, EDGE - 6);
    if (spotFree(x, z, r) && (!filter || filter(x, z))) return new V3(x, terrainH(x, z), z);
  }
  return new V3(TOWN.x + 11, terrainH(TOWN.x + 11, TOWN.z), TOWN.z);
}

/* ================= what stands where ================= */
/** All that town.js draws. Heights are the ground's; ry turns a thing's front (+z). */
const MAP = { houses: [], stairs: [], walls: [], cars: [], props: [], trees: [], boats: [], decks: [] };
const roofTops = [];
const FLOOR = [3.4, 3], // how high the lowest storey is, and the others
  BALCONY = { wide: 5.4, deep: 0.95 };

/* ---------------- houses ---------------- */
/** A house with its middle at (x, z), w by d metres.
 *  roof: 'x' or 'z' a gable with its ridge that way, 'hip', or 'flat' (a terrace you can stand on).
 *  shop: the sides with shop windows, of 'nsew' (n is -z). */
function house(x, z, w, d, floors, roof, o = {}) {
  const y = o.y ?? terrainH(x, z);
  const h = FLOOR[0] + (floors - 1) * FLOOR[1] + (o.tall || 0);
  const H = {
    x,
    z,
    w,
    d,
    y,
    h,
    floors,
    roof,
    color: 0,
    style: 'plaster',
    shop: '',
    seed: MAP.houses.length + 1,
    ...o,
  };
  MAP.houses.push(H);
  addCollider(x - w / 2, y - 1, z - d / 2, x + w / 2, y + h, z + d / 2);
  if (roof === 'flat') {
    // a low wall round the terrace, no higher than a step
    const [a, b, t] = [w / 2, d / 2, y + h];
    for (const [x0, z0, x1, z1] of [
      [-a, -b, a, 0.24 - b],
      [-a, b - 0.24, a, b],
      [-a, -b, 0.24 - a, b],
      [a - 0.24, -b, a, b],
    ])
      addCollider(x + x0, t - 0.2, z + z0, x + x1, t + 0.28, z + z1);
    // (four storeys up is out of reach but for a geyser: nothing to fetch there)
    if (floors < 4) roofTops.push(new V3(x, t, z));
    balconies(H);
    return H;
  }
  const e = 0.35; // the eaves
  const [hw, hd] = [w / 2 + e, d / 2 + e];
  const s = o.pitch ?? 0.46;
  H.pitch = s;
  const planes = [];
  let rise;
  if (roof === 'x') {
    rise = hd * s;
    planes.push(slant(x, z - hd, y + h, 0, s), slant(x, z + hd, y + h, 0, -s));
  } else if (roof === 'z') {
    rise = hw * s;
    planes.push(slant(x - hw, z, y + h, s, 0), slant(x + hw, z, y + h, -s, 0));
  } else {
    rise = Math.min(hw, hd) * s;
    planes.push(
      slant(x, z - hd, y + h, 0, s),
      slant(x, z + hd, y + h, 0, -s),
      slant(x - hw, z, y + h, s, 0),
      slant(x + hw, z, y + h, -s, 0),
    );
  }
  H.rise = rise;
  addCollider(x - hw, y + h - 0.12, z - hd, x + hw, y + h + rise, z + hd, planes);
  balconies(H);
  return H;
}
/** The balconies: a slab in the middle of a side on every floor but the lowest. */
function balconies(H) {
  for (const s of H.balcony || '')
    for (let f = 1; f < H.floors; f++) {
      const long = s === 'n' || s === 's';
      const L = Math.min(BALCONY.wide, (long ? H.w : H.d) - 3) / 2;
      const y = H.y + FLOOR[0] + (f - 1) * FLOOR[1];
      const k = s === 's' || s === 'e' ? 1 : -1;
      const [a, b] = [((long ? H.d : H.w) / 2) * k, ((long ? H.d : H.w) / 2 + BALCONY.deep) * k];
      const [p, q] = [Math.min(a, b), Math.max(a, b)];
      if (long) addCollider(H.x - L, y - 0.2, H.z + p, H.x + L, y, H.z + q);
      else addCollider(H.x + p, y - 0.2, H.z - L, H.x + q, y, H.z + L);
    }
}
/** Stairs up the outside of a wall: from (x, z) at the foot, `run` metres towards 'e', 'w', 'n' or 's', to `up`
 *  metres above the ground, with a landing at the top. They are smooth to walk on. */
function stairs(x, z, way, up, wide = 1.5, run = up * 1.28, landing = 1.3) {
  const y = terrainH(x, z);
  const [dx, dz] = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }[way];
  const [ex, ez] = [x + dx * run, z + dz * run];
  const [px, pz] = [Math.abs(dz) * (wide / 2), Math.abs(dx) * (wide / 2)];
  const s = up / run;
  addCollider(
    Math.min(x, ex) - px,
    y - 1,
    Math.min(z, ez) - pz,
    Math.max(x, ex) + px,
    y + up,
    Math.max(z, ez) + pz,
    [slant(x, z, y + 0.02, dx * s, dz * s)],
  );
  const [lx, lz] = [ex + dx * landing, ez + dz * landing];
  addCollider(
    Math.min(ex, lx) - px,
    y - 1,
    Math.min(ez, lz) - pz,
    Math.max(ex, lx) + px,
    y + up,
    Math.max(ez, lz) + pz,
  );
  MAP.stairs.push({ x, z, y, way, up, wide, run, landing });
}
/** The same towards the east and up to a house's flat roof, where the ground is not level. */
const stairsTo = (h, x, z, ...o) => stairs(x, z, 'e', h.y + h.h - terrainH(x, z), ...o);
/** A wall, or anything else long and box-shaped. */
function wall(x0, z0, x1, z1, h, kind = 'stone', thick = 0.36) {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)];
  const [c, d] = [Math.min(z0, z1), Math.max(z0, z1)];
  const n = Math.max(1, Math.ceil(Math.max(b - a, d - c) / 6));
  for (let i = 0; i < n; i++) {
    const [p, q] = along ? [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n] : [a, a];
    const [r, s] = along ? [c, c] : [c + ((d - c) * i) / n, c + ((d - c) * (i + 1)) / n];
    const t = thick / 2;
    const [mx, mz] = [(p + q) / 2, (r + s) / 2];
    const y = Math.min(terrainH(p, r), terrainH(q, s), terrainH(mx, mz));
    const top = Math.max(terrainH(p, r), terrainH(q, s), terrainH(mx, mz)) + h;
    const w = along
      ? { x0: p, z0: r - t, x1: q, z1: r + t, y, top, kind }
      : { x0: p - t, z0: r, x1: p + t, z1: s, y, top, kind };
    MAP.walls.push(w);
    addCollider(w.x0, y - 0.6, w.z0, w.x1, top, w.z1);
  }
}
const QT = Math.PI / 2;
/** A thing: `size` [w, h, d] makes it solid (w and d swap when it is turned a quarter). */
function prop(kind, x, z, ry = 0, size = null, o = {}) {
  const y = o.y ?? terrainH(x, z);
  if (kind === 'cafe') {
    // the table and the two chairs at it
    ry = Math.abs(Math.round(x + z)) % 2 ? QT : 0;
    size = [1.6, 0.78, 0.76];
  }
  const p = { kind, x, y, z, ry, ...o };
  MAP.props.push(p);
  if (size) {
    const c = Math.abs(Math.cos(ry)),
      s = Math.abs(Math.sin(ry));
    const hw = (size[0] * c + size[2] * s) / 2,
      hd = (size[0] * s + size[2] * c) / 2;
    p.box = addCollider(x - hw, y - 0.4, z - hd, x + hw, y + size[1], z + hd);
  }
  return p;
}
/** A roof on pillars, open all round: w by d metres, its eaves h up, n pillars along each long side. */
function shelter(kind, x, z, w, d, h, pitch, n) {
  const y = terrainH(x, z);
  const [a, b] = [w / 2 - 0.5, d / 2 - 0.5];
  const posts = [];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) posts.push([x - a + (2 * a * i) / (n - 1), z + s * b]);
  if (n > 2) for (const s of [-1, 1]) posts.push([x + s * a, z]);
  const t = n > 2 ? 0.2 : 0.09;
  for (const [px, pz] of posts) addCollider(px - t, y - 0.3, pz - t, px + t, y + h, pz + t);
  const [hw, hd] = [w / 2 + 0.4, d / 2 + 0.4];
  const rise = Math.min(hw, hd) * pitch;
  addCollider(x - hw, y + h, z - hd, x + hw, y + h + rise, z + hd, [
    slant(x, z - hd, y + h + 0.1, 0, pitch),
    slant(x, z + hd, y + h + 0.1, 0, -pitch),
    slant(x - hw, z, y + h + 0.1, pitch, 0),
    slant(x + hw, z, y + h + 0.1, -pitch, 0),
  ]);
  MAP.props.push({ kind, x, y, z, ry: 0, w, d, h, pitch, posts });
}
function car(kind, x, z, ry, color) {
  const [len, wid, low, high] = {
    hatch: [3.9, 1.75, 0.92, 1.42],
    sedan: [4.6, 1.85, 0.9, 1.4],
    suv: [4.8, 2, 1.08, 1.78],
    pickup: [5.3, 2, 1.05, 1.75],
    van: [5, 2, 1.95, 1.95],
  }[kind];
  const y = terrainH(x, z);
  MAP.cars.push({ kind, x, y, z, ry, color });
  const c = Math.abs(Math.cos(ry)) > 0.7;
  const [w, d] = c ? [wid, len] : [len, wid];
  addCollider(x - w / 2, y - 0.3, z - d / 2, x + w / 2, y + low, z + d / 2);
  if (high > low) {
    const [a, b] = c ? [w * 0.42, d * 0.25] : [w * 0.25, d * 0.42];
    addCollider(x - a, y + low - 0.1, z - b, x + a, y + high, z + b);
  }
}
/** A tree: only its trunk is in the way. */
function tree(kind, x, z, s, ry = 0, solid = true) {
  const y = terrainH(x, z);
  MAP.trees.push({ kind, x, y: y - 0.1, z, s, sy: 0.94 + (Math.abs(x * 7.3 + z * 3.1) % 1) * 0.16, ry });
  if (solid && kind !== 'bush') {
    const r = (kind === 'oak' ? 0.3 : 0.2) * s;
    addCollider(x - r, y - 0.5, z - r, x + r, y + 4.2 * s, z + r);
  }
}

/* ---------------- the town, block by block ---------------- */
/* Each plan is drawn round (0, 0) on a block 19.6 m square; at() puts it down, mirrored if mx or mz is -1. */
const swap = { n: 's', s: 'n', e: 'w', w: 'e' };
function at(cx, cz, mx, mz) {
  const X = (x) => cx + x * mx,
    Z = (z) => cz + z * mz;
  const side = (s) =>
    [...(s || '')]
      .map((c) =>
        ((c === 'e' || c === 'w') && mx < 0) || ((c === 'n' || c === 's') && mz < 0) ? swap[c] : c,
      )
      .join('');
  const turn = (a) => Math.atan2(Math.sin(a) * mx, Math.cos(a) * mz);
  return {
    house: (x, z, w, d, f, r, o = {}) =>
      house(X(x), Z(z), w, d, f, r, {
        ...o,
        shop: side(o.shop),
        door: side(o.door),
        balcony: side(o.balcony),
        awning: side(o.awning),
      }),
    stairs: (x, z, way, ...a) => stairs(X(x), Z(z), side(way), ...a),
    wall: (a, b, c, d, ...r) => wall(X(a), Z(b), X(c), Z(d), ...r),
    prop: (k, x, z, ry = 0, size, o) => prop(k, X(x), Z(z), turn(ry), size, o),
    tree: (k, x, z, s, ry) => tree(k, X(x), Z(z), s, ry),
    shelter: (k, x, z, ...a) => shelter(k, X(x), Z(z), ...a),
    solid: (a, b, c, d, h) =>
      addCollider(
        Math.min(X(a), X(c)),
        -0.3,
        Math.min(Z(b), Z(d)),
        Math.max(X(a), X(c)),
        KERB + h,
        Math.max(Z(b), Z(d)),
      ),
  };
}
const PLANS = {
  /** Two rows with a lane between them, and a low shop with a roof terrace. */
  rows(p, c) {
    p.house(0, -5.9, 19.6, 7.8, 2, 'x', { color: c, shop: 'n', door: 's', balcony: 'n' });
    p.house(-5.6, 6, 8.4, 7.6, 2, 'hip', { color: c + 1, door: 'n', shop: 's', awning: 's' });
    p.house(5.4, 6.4, 8.8, 6.8, 1, 'flat', { color: c + 2, door: 'n', shop: 's', awning: 's' });
    p.stairs(1.6, 2.05, 'e', 3.4, 1.5);
    p.prop('pots', -9.1, 1.55, 0, [1, 0.42, 0.5]);
    p.prop('crates', -1.9, -1.35, 0, [1.3, 1.2, 0.9]);
    p.prop('bin', 0.3, 9.4, 0, [0.6, 1, 0.6]);
    p.prop('washing', -4.4, -0.05, 0, null, { span: 4.4 });
  },
  /** A house round a yard with a tree and a well in it. */
  yard(p, c) {
    p.house(-5.9, 0, 7.8, 19.6, 3, 'z', { color: c, shop: 'w', door: 'e', balcony: 'w', awning: 'w' });
    p.house(4.4, -6, 10.6, 7.2, 2, 'x', { color: c + 1, door: 's', shop: 'n' });
    p.house(6.3, 6.9, 7, 5.8, 1, 'flat', { color: c + 3, door: 'w', shop: 's', awning: 's' });
    p.stairs(3.0, 3.2, 'e', 3.4, 1.5);
    p.prop('well', 0.7, 1.2, 0, [1.5, 0.85, 1.5]);
    p.tree('oak', 0.4, 6.6, 0.62, 1);
    p.prop('bench', -1.4, 4, QT, [1.6, 0.45, 0.5]);
    p.prop('pots', 9.2, -1.7, 0, [1, 0.42, 0.5]);
  },
  /** Small houses with gardens. */
  cottages(p, c) {
    p.house(-6, -5.9, 7.4, 7.8, 2, 'hip', { color: c, door: 'n', chimney: 1 });
    p.house(5.6, -5.4, 7.8, 8.8, 2, 'z', { color: c + 1, door: 'n', chimney: 1, balcony: 's' });
    p.house(-4.6, 6.2, 10.2, 7, 1, 'flat', { color: c + 2, door: 's', shop: 's', awning: 's' });
    p.stairs(-9.3, 1.95, 'e', 3.4, 1.5);
    p.house(6.4, 6.4, 6.2, 6.6, 2, 'x', { color: c + 4, door: 's', chimney: 1 });
    p.tree('birch', 1.9, 0.6, 0.6, 2);
    p.prop('pots', 8.9, 0.5, 0, [1, 0.42, 0.5]);
    p.prop('barrels', 1.9, 8.9, 0, [1.3, 0.95, 0.7]);
  },
  /** The big hotel, its top a terrace. */
  hotel(p, c) {
    p.house(0, -2.4, 16.4, 11, 4, 'flat', {
      color: c,
      style: 'plaster',
      shop: 's',
      door: 's',
      balcony: 'ns',
      awning: 's',
      hotel: 1,
    });
    p.house(-6, 7, 7.2, 5, 1, 'flat', { color: c, door: 'e', shop: 's' });
    p.stairs(-1.6, 9.9, 'n', 3.4, 1.5);
    for (const [x, z] of [
      [2.6, 7.4],
      [5.6, 6.6],
      [8.3, 8],
    ])
      p.prop('cafe', x, z, x, [0.7, 0.78, 0.7], { parasol: 1 });
    p.prop('planter', 1.2, 9.5, 0, [1.8, 0.6, 0.6]);
    p.prop('planter', 9, -9.2, 0, [1.4, 0.6, 0.6]);
  },
  /** The market hall: a roof on pillars you can run through, stalls under it. */
  market(p) {
    p.shelter('hall', 0, 0, 17, 13, 3.5, 0.4, 4);
    for (const [x, z, ry, k] of [
      [-5, -2.6, 0, 0],
      [0.2, -2.6, 0, 1],
      [5.4, -2.6, 0, 2],
      [-5, 2.6, Math.PI, 3],
      [0.2, 2.6, Math.PI, 4],
      [5.4, 2.6, Math.PI, 5],
    ])
      p.prop('stall', x, z, ry, [2.6, 0.95, 1.1], { goods: k });
    p.prop('crates', -8.9, 8.3, 0, [1.3, 1.2, 0.9]);
    p.prop('barrels', 8.7, -8.6, 0, [1.3, 0.95, 0.7]);
    p.prop('crates', 8.8, 8.4, 0, [1.3, 1.2, 0.9]);
  },
  /** The church, its tower seen from everywhere. */
  church(p) {
    p.house(0, 2.2, 8.6, 14, 1, 'z', { color: 9, style: 'stone', tall: 3.2, pitch: 0.95, church: 1 });
    p.house(0, -7, 5, 5, 1, 'hip', { color: 9, style: 'stone', tall: 11.2, pitch: 1.5, tower: 1 });
    for (const [x, z] of [
      [-7.6, -5],
      [7.8, -4.4],
      [-7.8, 6.6],
    ])
      p.tree('oak', x, z, 0.66 + z * 0.004, x);
    p.prop('bench', 7.2, 3, -QT, [1.6, 0.45, 0.5]);
    p.wall(9.6, 5, 9.6, 9.6, 0.95);
    p.wall(5.5, 9.6, 9.6, 9.6, 0.95);
  },
  /** A little park with a bandstand. */
  park(p) {
    p.shelter('bandstand', 0, 0, 6.4, 6.4, 3.4, 0.5, 2);
    p.solid(-3.3, -1.6, 3.3, 1.6, 0.36);
    p.solid(-1.6, -3.3, 1.6, 3.3, 0.36);
    p.solid(-2.6, -2.6, 2.6, 2.6, 0.36);
    for (const [x, z, k, s] of [
      [-7.4, -7, 'oak', 0.78],
      [7.2, -7.6, 'oak', 0.7],
      [-7.8, 7.2, 'birch', 0.86],
      [7.6, 7, 'oak', 0.82],
      [-8.6, 0.8, 'birch', 0.7],
    ])
      p.tree(k, x, z, s, x);
    for (const [x, z, r] of [
      [0, -8.2, 0],
      [0, 8.2, Math.PI],
      [8.4, 0, -QT],
    ])
      p.prop('bench', x, z, r, [1.6, 0.45, 0.5]);
    p.prop('hedge', -4.6, -9.4, 0, [4.4, 0.95, 0.8], { len: 4.4 });
    p.prop('hedge', 4.6, -9.4, 0, [4.4, 0.95, 0.8], { len: 4.4 });
    p.prop('hedge', -4.6, 9.4, 0, [4.4, 0.95, 0.8], { len: 4.4 });
    p.prop('hedge', 4.6, 9.4, 0, [4.4, 0.95, 0.8], { len: 4.4 });
  },
};
/* i, j: which block (the square is 0, 0); the lake is towards +x and +z, and so is the sun */
for (const [i, j, plan, mx, mz, c] of [
  [-2, -2, 'cottages', 1, 1, 0],
  [-1, -2, 'rows', 1, 1, 3],
  [0, -2, 'yard', 1, 1, 1],
  [1, -2, 'cottages', -1, 1, 4],
  [-2, -1, 'rows', -1, 1, 5],
  [-1, -1, 'park', 1, 1, 0],
  [0, -1, 'church', 1, -1, 0],
  [1, -1, 'rows', 1, -1, 2],
  [-2, 0, 'yard', -1, 1, 2],
  [-1, 0, 'market', 1, 1, 0],
  [1, 0, 'yard', 1, -1, 6],
  [-2, 1, 'cottages', 1, -1, 3],
  [-1, 1, 'rows', -1, -1, 1],
  [0, 1, 'hotel', 1, 1, 5],
  [1, 1, 'cottages', -1, 1, 6],
])
  PLANS[plan](at(TOWN.x + i * 30, TOWN.z + j * 30, mx, mz), c);

/* ---------------- the square ---------------- */
const FTN = new V3(TOWN.x, KERB, TOWN.z);
{
  const [x, z, y] = [FTN.x, FTN.z, FTN.y];
  // the round basin (eight sides are near enough), its steps, and the pillar with the bowl
  const r = 3.1;
  for (const [w, d] of [
    [r, r * 0.41],
    [r * 0.41, r],
    [r * 0.78, r * 0.78],
  ])
    addCollider(x - w, y - 0.5, z - d, x + w, y + 0.62, z + d);
  addCollider(x - 0.45, y, z - 0.45, x + 0.45, y + 2.1, z + 0.45);
  addCollider(x - 1.05, y + 1.75, z - 1.05, x + 1.05, y + 2.15, z + 1.05);
  const p = at(x, z, 1, 1);
  for (const [a, b] of [
    [-8.6, -8.6],
    [8.6, -8.6],
    [-8.6, 8.6],
    [8.6, 8.6],
  ])
    p.tree('oak', a, b, 0.7, a + b);
  for (const [a, b] of [
    [-8.2, 3.2],
    [-6.4, 5.6],
    [-9, 0.2],
    [8.4, 2.6],
    [6.4, 5],
  ])
    p.prop('cafe', a, b, a, [0.7, 0.78, 0.7], { parasol: 1 });
  for (const [a, b, t] of [
    [0, -8.6, 0],
    [4, -8.6, 0],
    [-4, -8.6, 0],
    [0, 8.6, Math.PI],
  ])
    p.prop('bench', a, b, t, [1.6, 0.45, 0.5]);
  p.prop('kiosk', 8.8, -3.4, -QT, [2.2, 2.7, 2.2]);
  p.prop('planter', 3.4, 9.2, 0, [1.8, 0.6, 0.6]);
  p.prop('planter', -3.4, 9.2, 0, [1.8, 0.6, 0.6]);
}

/* ---------------- streets ---------------- */
for (const [k, x, z, ry, c] of [
  ['hatch', -37.1, -52, 0, '#9a2b25'],
  ['sedan', -32.9, -78, Math.PI, '#dcdcd8'],
  ['suv', -7.1, -51, 0, '#2c3b46'],
  ['hatch', -2.9, -14, Math.PI, '#d8d2c2'],
  ['sedan', -67.1, -20, 0, '#3f5d49'],
  ['van', -62.9, -46, Math.PI, '#e8e6df'],
  ['hatch', -82, -37.1, QT, '#27495f'],
  ['pickup', -50, -32.9, -QT, '#7b7f82'],
  ['sedan', 9, -32.9, -QT, '#8b1f22'],
  ['hatch', -48, -7.1, QT, '#e2ddd0'],
  ['suv', 12, -2.9, -QT, '#33363a'],
  ['sedan', -80, -62.9, -QT, '#b9b3a4'],
  ['hatch', 8, -67.1, QT, '#c98a2c'],
  ['van', -22, 22.9, QT, '#e9e4d6'],
  ['sedan', 22.9, -50, 0, '#4a4f55'],
  ['hatch', 27.1, 6, Math.PI, '#7d2a2a'],
  ['suv', -92.9, -48, Math.PI, '#dfe0dd'],
  ['hatch', -97.1, -14, 0, '#46606e'],
])
  car(k, x, z, ry, c);
/* works on one street: something to hide behind in the open */
for (const [x, z, ry] of [
  [-66, -79, 0],
  [-64.4, -72, 0.4],
])
  prop('barrier', x, z, ry, [2, 0.95, 0.6]);
prop('cones', -65.2, -75.4, 0, null);
for (const [x, z] of [
  [-20, -65],
  [-80, -5.6],
  [24.4, -20],
  [-35.6, 8],
  [-50, 25.6],
  [10, 25],
])
  prop('barrier', x, z, Math.abs(x + 95) % 30 < 6 ? 0 : QT, [2, 0.95, 0.6]);
/* lamps at every other corner of the pavements, signs and post boxes */
for (const a of STREETS)
  for (const b of STREETS) {
    if (((a + b) / 10) % 2 === 0 && a < 25 && b < 25)
      prop('lamp', a + 3.7, b + 3.7, Math.PI * 1.25, [0.24, 4.5, 0.24]);
    if (a > -95 && b > -95 && ((a - b) / 30) % 2 === 0)
      prop('lamp', a - 3.7, b - 3.7, Math.PI * 0.25, [0.24, 4.5, 0.24]);
  }
const hydrants = [];
for (const [x, z, ry] of [
  [-31.4, -58, -QT],
  [-38.6, -14, QT],
  [-8.6, -76, QT],
  [-1.4, -42, -QT],
  [-61.4, -28, -QT],
  [-68.6, -88, QT],
  [-12, -31.4, Math.PI],
  [-74, -8.6, 0],
  [14, -1.4, Math.PI],
  [-28, 21.4, 0],
]) {
  prop('hydrant', x, z, ry, [0.5, 0.95, 0.5]);
  hydrants.push({ pos: new V3(x, terrainH(x, z), z), t: 0, cd: 0, acc: 0 });
}

/* ---------------- the quay, the pier and the boats ---------------- */
{
  // the quay wall itself: you cannot swim into it
  for (let a = 14; a < QUAY; a += 8) {
    const b = Math.min(QUAY, a + 8);
    addCollider(QUAY - 1, -6, a, QUAY, KERB, b);
    addCollider(a, -6, QUAY - 1, b, KERB, QUAY);
  }
  addCollider(10, -3, QUAY - 1, 14, KERB, QUAY);
  addCollider(QUAY - 1, -3, 10, QUAY, KERB, 14);
  // slipways down into the water, along the wall
  const slip = (x0, z0, x1, z1, way) => {
    const s = 2.3 / 6.4;
    const plane = way === 'x' ? slant(x0, z0, KERB, -s, 0) : slant(x0, z0, KERB, 0, -s);
    addCollider(x0, -6, z0, x1, KERB, z1, [plane]);
    MAP.decks.push({ kind: 'slip', x0, z0, x1, z1, way, s });
  };
  slip(22, QUAY, 28.4, QUAY + 2.6, 'x');
  slip(QUAY, 32, QUAY + 2.6, 38.4, 'z');
  // piers: a deck on posts, with steps down at the end
  const pier = (x0, z0, x1, z1) => {
    addCollider(x0, KERB - 0.22, z0, x1, KERB, z1);
    MAP.decks.push({ kind: 'pier', x0, z0, x1, z1 });
  };
  pier(QUAY, 21, 74, 24);
  pier(71, 24, 74, 36);
  pier(33, QUAY, 36, 78);
  pier(36, 74.5, 46, 77.5);
  const steps = (x0, z0, x1, z1, sx, sz, x, z) => {
    addCollider(x0, -6, z0, x1, KERB, z1, [slant(x, z, KERB, sx, sz)]);
    MAP.decks.push({ kind: 'steps', x0, z0, x1, z1, sx, sz, x, z });
  };
  steps(74, 21, 77.4, 24, -0.62, 0, 74, 21);
  steps(33, 78, 36, 81.4, 0, -0.62, 33, 78);
  steps(46, 74.5, 49.4, 77.5, -0.62, 0, 46, 76);
  steps(71, 36, 74, 39.4, 0, -0.62, 71, 36);
  /* boats, moored: each a hull with a cover over it, low enough to climb onto from the water */
  const boat = (kind, x, z, ry, c) => {
    const [len, wid, top] = { row: [3.6, 1.4, -0.42], sail: [7.2, 2.4, 0.1], motor: [5.4, 2.1, 0] }[kind];
    MAP.boats.push({ kind, x, z, ry, len, wid, color: c });
    const s = Math.abs(Math.sin(ry)) > 0.7;
    const [w, d] = s ? [len * 0.84, wid] : [wid, len * 0.84];
    addCollider(x - w / 2, WATER_Y - 0.5, z - d / 2, x + w / 2, top, z + d / 2);
    if (kind === 'sail') addCollider(x - 0.09, 0, z - 0.09, x + 0.09, 9, z + 0.09);
  };
  boat('sail', 53, 18.6, QT, '#e9e6dd');
  boat('row', 59.6, 19.5, QT, '#7c3b2a');
  boat('motor', 53.6, 26, -QT, '#24465c');
  boat('sail', 63, 26.4, -QT, '#ece8de');
  boat('row', 69.4, 30, 0, '#3e6a54');
  boat('motor', 76, 30.6, Math.PI, '#e6e2d8');
  boat('row', 31.8, 52, 0, '#c9a13c');
  boat('sail', 38.6, 58, Math.PI, '#e9e6dd');
  boat('motor', 30.4, 64, 0, '#8d2f2b');
  boat('row', 41.6, 72.8, QT, '#456a80');
  boat('row', 37.4, 67.4, 0, '#7c3b2a');
}
/* the promenade: planes in a row, benches looking out, a kiosk, café tables, planters */
for (const a of [3, 12.5, 22, 31.5, 41]) {
  tree('oak', a, 34.4, 0.72, a);
  if (a < 34) tree('oak', 34.4, a, 0.7, a * 2);
}
for (const a of [7.6, 17.2, 26.8]) {
  prop('bench', a, 42.6, 0, [1.6, 0.45, 0.5]);
  prop('bench', 42.6, a, QT, [1.6, 0.45, 0.5]);
  prop('lamp', a + 4.6, 44, Math.PI, [0.24, 4.5, 0.24]);
  prop('lamp', 44, a + 4.6, -QT, [0.24, 4.5, 0.24]);
}
prop('kiosk', 39.6, 39.6, Math.PI * 1.25 - 0.785, [2.4, 2.7, 2.4]);
prop('kiosk', 38.6, 3.4, -QT, [2.2, 2.7, 2.2]);
for (const [x, z] of [
  [31.4, 38.6],
  [27.4, 39],
  [38.6, 27],
  [38.8, 31.2],
  [6, 38.4],
])
  prop('cafe', x, z, x, [0.7, 0.78, 0.7], { parasol: 1 });
for (const [x, z] of [
  [17, 31.2],
  [31.2, 17],
  [4, 40.6],
  [40.6, 12],
])
  prop('planter', x, z, x > z ? QT : 0, [1.8, 0.6, 0.6]);
prop('crates', 20.4, 43.6, 0, [1.3, 1.2, 0.9]);
prop('nets', 43.4, 40.6, 0.3, [1.6, 0.6, 1.2]);
prop('barrels', 30, 43.8, 0, [1.3, 0.95, 0.7]);

/* ---------------- round about: beaches, farm, camp, ruin ---------------- */
{
  /* the beaches */
  for (const [x, z, c] of [
    [4, 60, 0],
    [1.4, 68, 1],
    [6.6, 76, 2],
    [2.4, 92, 3],
    [62, 5.6, 1],
    [70, 4.4, 0],
    [84, 6.4, 3],
    [98, 3, 2],
  ])
    prop('sunshade', x, z, c, [0.12, 2.3, 0.12], { c });
  for (const [x, z, r, c] of [
    [2.2, 61.6, 0.4, 1],
    [5.2, 70, -0.3, 0],
    [64, 3.4, 1.4, 2],
    [72.2, 2, 1.8, 1],
    [86, 4, 1.5, 0],
  ])
    prop('towel', x, z, r, null, { c });
  prop('guard', 0.6, 84, QT, [1.5, 2, 1.5]);
  prop('guard', 91, 1.6, 0, [1.5, 2, 1.5]);
  prop('canoes', -3.4, 74, 0.1, [1.5, 1.35, 3.4]);
  prop('volley', 78, -4, 0, null);
  for (const z of [-8.6, 0.6])
    addCollider(77.93, terrainH(78, z) - 0.3, z - 0.07, 78.07, terrainH(78, z) + 2.4, z + 0.07);
  /* the camp by the south beach */
  for (const [x, z, r, c] of [
    [-14, 84, 0.6, 0],
    [-20, 92, 1.3, 1],
    [-10.6, 95, -0.4, 2],
  ])
    prop('tent', x, z, r, [2.4, 1.3, 2.4], { c });
  prop('fire', -14.6, 90, 0, [0.9, 0.3, 0.9]);
  for (const [x, z, r] of [
    [-16.8, 88, 0.6],
    [-12.4, 91.6, -0.5],
  ])
    prop('log', x, z, r, [1.7, 0.42, 0.5]);
  /* a farm to the west */
  house(-118, -44, 10, 15, 1, 'z', { color: 8, style: 'wood', tall: 1.4, door: 'e', barn: 1 });
  house(-114, -20, 8, 7, 2, 'x', { color: 7, style: 'stone', door: 's', chimney: 1 });
  const shed = house(-121.5, -20, 5.4, 6, 1, 'flat', { color: 7, style: 'stone', door: 's' });
  stairsTo(shed, -124.6, -16.25, 1.5, 4.3, 1.2);
  for (const [x, z, r] of [
    [-108, -52, 0.3],
    [-110, -55, 1.2],
    [-107, -36, 0],
    [-124, 6, 0.8],
    [-112, 14, 0.2],
    [-128, 24, 1.4],
    [-108, 34, 0.5],
  ])
    prop('bale', x, z, r, [1.6, 1.4, 1.6]);
  prop('cart', -109, -44, 0.2, [1.7, 1.05, 3]);
  wall(-134, -4, -106, -4, 0.95);
  wall(-104, 2, -104, 24, 0.95);
  wall(-134, 40, -112, 40, 0.95);
  /* an old tower on the south meadow, its top open to whoever climbs up */
  const tower = house(-66, 92, 7, 7, 1, 'flat', { color: 9, style: 'stone', tall: 1.6, ruin: 1, door: 'e' });
  stairsTo(tower, -71.4, 96.35, 1.6, 6.3, 0.9);
  wall(-60, 82, -50, 82, 1.1, 'ruin', 0.6);
  wall(-50, 82, -50, 90, 1.5, 'ruin', 0.6);
  wall(-76, 80, -76, 88, 0.95, 'ruin', 0.6);
  wall(-40, 110, -28, 110, 0.95);
  wall(-100, 56, -84, 56, 0.95);
  wall(-30, 58, -14, 58, 0.95);
  wall(-14, 52, -14, 58, 0.95);
  /* the mill house to the north, and the boathouse on the east meadow */
  house(-40, -116, 9, 8, 2, 'x', { color: 7, style: 'stone', door: 's', chimney: 1 });
  const annex = house(-31.2, -116, 6.4, 6.4, 1, 'flat', { color: 7, style: 'stone', door: 's' });
  stairsTo(annex, -33.6, -112.05, 1.5, 4.3, 0.9);
  wall(-60, -108, -48, -108, 0.95);
  wall(6, -120, 26, -120, 0.95);
  wall(26, -120, 26, -110, 0.95);
  wall(48, -40, 48, -20, 0.95);
  wall(60, -58, 80, -58, 0.95);
  wall(96, -30, 96, -14, 0.95);
  house(62, -28, 8, 11, 1, 'z', { color: 8, style: 'wood', tall: 0.6, door: 's', barn: 1 });
  house(106, -78, 8, 7, 1, 'x', { color: 7, style: 'stone', tall: 0.4, door: 's', chimney: 1 });
  for (const [x, z, r] of [
    [72, -36, 0.2],
    [84, -44, 1],
    [58, -76, 0.7],
    [110, -40, 0.4],
    [36, -104, 0.4],
    [-82, -118, 1],
    [118, -14, 0.6],
    [74, -100, 0.1],
  ])
    prop('bale', x, z, r, [1.6, 1.4, 1.6]);
  prop('cart', 69.4, -26, 1.3, [3, 1.05, 1.7]);
  prop('logs', 100, -73, 0, [3.4, 1.15, 1.5]);
  prop('logs', -46, -104.6, 0, [3.4, 1.15, 1.5]);
  prop('table', 88, -20, 0.3, [1.7, 0.72, 1.6]);
  prop('table', 40, -14, 0, [1.7, 0.72, 1.6]);
  prop('table', 36, -44, 0.2, [1.7, 0.72, 1.6]);
}

/* ---------------- trampolines: a jump onto the roofs ---------------- */
const pads = [];
for (const [x, z] of [
  [-26.2, -25.8],
  [-60.6, -58.4],
  [-3.4, -96.4 + 1.2],
  [-83.4, -20],
  [36.6, 20],
  [20, 37.8],
  [-68, 72],
  [56, -14],
  [-118, 2],
  [104, -60],
]) {
  const p = new V3(x, terrainH(x, z), z);
  pads.push({ pos: p, wob: 0 });
  MAP.props.push({ kind: 'pad', x, y: p.y, z, ry: 0 });
}

/* ---------------- boulders and woods ---------------- */
{
  const r = mulberry(4711);
  const free = (x, z, d) =>
    spotFree(x, z, d) && !paved(x, z) && pads.every((p) => hdist(p.pos, { x, z }) > d + 2.4);
  for (const [x, z, s] of [
    [9.2, 52, 1.1],
    [7.6, 54.2, 0.7],
    [52, 8.6, 1.2],
    [55, 10, 0.75],
    [112, 8, 1.4],
    [8, 118, 1.5],
    [-86, 84, 1.3],
    [-24, 72, 1.1],
    [84, -84, 1.5],
    [46, -88, 1.2],
    [-120, 66, 1.6],
    [-104, 106, 1.2],
    [122, -112, 1.6],
    [-62, -126, 1.3],
    [12, -106, 1.1],
  ])
    prop('boulder', x, z, x, [s * 1.7, s * 0.95, s * 1.7], { s });
  // woods: thick in some places, a tree here and there in the rest
  for (let k = 0, n = 0; k < 5000 && n < 210; k++) {
    const x = -EDGE + 3 + r() * (EDGE * 2 - 6),
      z = -EDGE + 3 + r() * (EDGE * 2 - 6),
      thick =
        Math.sin(x * 0.041 + 1.7) * Math.cos(z * 0.037 - 0.9) +
        0.5 * Math.sin(x * 0.083 - z * 0.071) +
        0.3 * r();
    if (thick < 0.28 || !free(x, z, 1.7)) continue;
    if (x > -108 && x < 50 && z > -106 && z < 50) continue;
    if (lakeD(x, z) > -7 && (x > 30 || z > 30)) continue;
    const q = r();
    tree(thick > 0.95 && q < 0.7 ? 'pine' : q < 0.24 ? 'birch' : 'oak', x, z, 0.8 + r() * 0.45, r() * 6.28);
    n++;
  }
  // the lawn between the town and the east meadow
  for (const [x, z, k, s] of [
    [36, -8, 'oak', 0.9],
    [42.4, -20, 'birch', 0.9],
    [35.4, -30, 'oak', 1],
    [43, -36, 'oak', 0.85],
    [38, -56, 'birch', 0.95],
    [42, -70, 'oak', 1],
    [35.6, -84, 'oak', 0.9],
    [-12, 38, 'oak', 1],
    [-24, 34.6, 'birch', 0.9],
    [-38, 40, 'oak', 0.95],
    [-56, 35, 'oak', 1],
    [-74, 41, 'birch', 0.95],
    [-88, 34.4, 'oak', 0.9],
  ])
    tree(k, x, z, s, x + z);
}
