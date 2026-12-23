/* Palmora world: city layout, ground, roads, buildings, props and collision.
   Coordinates: x east, z south, y up, metres. Roads form a grid; the blocks between them get a zone
   (downtown, midtown, suburb, beach, industrial, park, airport) that decides what is built there. */
'use strict';

const HW = 7,
  SWK = 4,
  SPC = 90,
  CURB = 0.15,
  WATER_Y = -0.5;
const NX = 16,
  NZ = 17;
const RX = Array.from({ length: NX }, (_, k) => -720 + k * SPC);
const RZ = Array.from({ length: NZ }, (_, k) => -720 + k * SPC);
const LAND = { x0: -800, x1: 740, z0: -800, z1: 800 };
const CITY = { x0: RX[0] - HW, x1: RX[NX - 1] + HW, z0: RZ[0] - HW, z1: RZ[NZ - 1] + HW };
const ISLAND = { x: 1180, z: 260, r: 95 };
// Fort Palmora: the army base on its own headland past the city's north-west corner (built in fort.js); gx is
// where its gate road runs north from the city's avenue
const FORT = { x0: -800, x1: -420, z0: -1010, z1: -800, gx: -540 };
const wrng = seeded(7341);
const wr = (a, b) => a + wrng() * (b - a);
const wpick = (a) => a[Math.floor(wrng() * a.length)];

/* ---------------- zones and road network ---------------- */
function zoneOf(i, j) {
  const cx = (RX[i] + RX[i + 1]) / 2,
    cz = (RZ[j] + RZ[j + 1]) / 2;
  if (i <= 4 && j >= 13) return 'airport';
  if ((i === 7 || i === 8) && (j === 5 || j === 6)) return 'park';
  if (i === 14) return 'beach';
  if (i >= 10 && i <= 13 && j >= 13) return 'industrial';
  if (Math.hypot(cx, cz + 180) < 300) return 'downtown';
  if (cx < -330 || (cz < -480 && cx < -150)) return 'suburb';
  return 'midtown';
}
const ZONES = [];
for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NZ - 1; j++) ZONES[i * (NZ - 1) + j] = zoneOf(i, j);
const zone = (i, j) => (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1 ? null : ZONES[i * (NZ - 1) + j]);
// the nearest north-south road (an index into RX) to x, and east-west road (into RZ) to z
const roadI = (x) => clamp(Math.round((x - RX[0]) / SPC), 0, NX - 1);
const roadJ = (z) => clamp(Math.round((z - RZ[0]) / SPC), 0, NZ - 1);
// the block (column i, row j) a point is in; a block lies between roads i and i+1, j and j+1
const blockI = (x) => Math.floor((x - RX[0]) / SPC);
const blockJ = (z) => Math.floor((z - RZ[0]) / SPC);
// the zone of the block a point is in (null on a road at the city's edge or outside)
const zoneAt = (x, z) => zone(blockI(x), blockJ(z));
const MERGED = { airport: 1, park: 1 };
function segH(i, j) {
  // road along z = RZ[j], between x = RX[i] and RX[i+1]
  if (i < 0 || i >= NX - 1 || j < 0 || j >= NZ) return false;
  const a = zone(i, j - 1),
    b = zone(i, j);
  return !(a && a === b && MERGED[a]);
}
function segV(i, j) {
  // road along x = RX[i], between z = RZ[j] and RZ[j+1]
  if (j < 0 || j >= NZ - 1 || i < 0 || i >= NX) return false;
  const a = zone(i - 1, j),
    b = zone(i, j);
  return !(a && a === b && MERGED[a]);
}
const nodeOK = (i, j) =>
  i >= 0 && j >= 0 && i < NX && j < NZ && (segH(i - 1, j) || segH(i, j) || segV(i, j - 1) || segV(i, j));
const inCity = (x, z) => x >= CITY.x0 && x <= CITY.x1 && z >= CITY.z0 && z <= CITY.z1;
function onRoad(x, z) {
  if (!inCity(x, z)) return false;
  const i = roadI(x),
    j = roadJ(z);
  const nx = Math.abs(x - RX[i]) <= HW,
    nz = Math.abs(z - RZ[j]) <= HW;
  if (nx && nz) return nodeOK(i, j);
  if (nx) return segV(i, blockJ(z));
  if (nz) return segH(blockI(x), j);
  return false;
}
/* road graph: nodes are intersections, used by traffic, police and the GPS */
const NODES = [];
const nodeId = (i, j) => i * NZ + j;
for (let i = 0; i < NX; i++)
  for (let j = 0; j < NZ; j++) {
    const ok = nodeOK(i, j);
    NODES[nodeId(i, j)] = ok ? { id: nodeId(i, j), i, j, x: RX[i], z: RZ[j], nb: [] } : null;
  }
for (let i = 0; i < NX; i++)
  for (let j = 0; j < NZ; j++) {
    const n = NODES[nodeId(i, j)];
    if (!n) continue;
    if (segH(i, j)) n.nb.push(nodeId(i + 1, j));
    if (segH(i - 1, j)) n.nb.push(nodeId(i - 1, j));
    if (segV(i, j)) n.nb.push(nodeId(i, j + 1));
    if (segV(i, j - 1)) n.nb.push(nodeId(i, j - 1));
  }
function nearestNode(x, z) {
  let best = null,
    bd = 1e18;
  const ci = roadI(x),
    cj = roadJ(z);
  for (let i = ci - 2; i <= ci + 2; i++)
    for (let j = cj - 2; j <= cj + 2; j++) {
      const n = i >= 0 && j >= 0 && i < NX && j < NZ && NODES[nodeId(i, j)];
      if (!n) continue;
      const d = d2(x, z, n.x, n.z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
  return best;
}
function roadPath(ax, az, bx, bz) {
  // A* over intersections; returns a list of {x,z} points
  const s = nearestNode(ax, az),
    t = nearestNode(bx, bz);
  if (!s || !t) return null;
  const open = new Map([[s.id, 0]]),
    g = new Map([[s.id, 0]]),
    from = new Map();
  const h = (n) => Math.abs(n.x - t.x) + Math.abs(n.z - t.z);
  let guard = 0;
  while (open.size && guard++ < 3000) {
    let cur = null,
      cf = 1e18;
    for (const [id, f] of open)
      if (f < cf) {
        cf = f;
        cur = id;
      }
    open.delete(cur);
    if (cur === t.id) break;
    const cn = NODES[cur];
    for (const nb of cn.nb) {
      const nn = NODES[nb];
      const ng = g.get(cur) + SPC;
      if (!g.has(nb) || ng < g.get(nb)) {
        g.set(nb, ng);
        from.set(nb, cur);
        open.set(nb, ng + h(nn));
      }
    }
  }
  if (!g.has(t.id)) return null;
  const out = [];
  let c = t.id;
  while (c !== undefined) {
    out.push({ x: NODES[c].x, z: NODES[c].z });
    c = from.get(c);
  }
  out.reverse();
  return out;
}
/* traffic lights: north-south and east-west take turns */
function lightState(node, axisNS, t) {
  if (!node || node.nb.length < 3) return 'g';
  const c = (t + node.i * 3.1 + node.j * 5.3) % 22;
  if (axisNS) return c < 9 ? 'g' : c < 11 ? 'y' : 'r';
  return c < 11 ? 'r' : c < 20 ? 'g' : c < 22 ? 'y' : 'r';
}

/* ---------------- collision ---------------- */
const COLS = [],
  CGRID = new Map(),
  CCELL = 32;
const ckey = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
function addCol(c) {
  if (W_SINK) return c; // a block built into the throwaway (see W_sinkOn)
  if (c.r) {
    c.x0 = c.cx - c.r;
    c.x1 = c.cx + c.r;
    c.z0 = c.cz - c.r;
    c.z1 = c.cz + c.r;
  }
  if (c.y0 === undefined) c.y0 = -5;
  c._s = 0;
  COLS.push(c);
  for (let cx = Math.floor(c.x0 / CCELL); cx <= Math.floor(c.x1 / CCELL); cx++)
    for (let cz = Math.floor(c.z0 / CCELL); cz <= Math.floor(c.z1 / CCELL); cz++) {
      const k = ckey(cx, cz);
      let a = CGRID.get(k);
      if (!a) CGRID.set(k, (a = []));
      a.push(c);
    }
  return c;
}
function removeCol(c) {
  for (const a of CGRID.values()) {
    const i = a.indexOf(c);
    if (i >= 0) a.splice(i, 1);
  }
}
let colStamp = 0;
const _near = [];
function colsNear(x0, z0, x1, z1) {
  colStamp++;
  _near.length = 0;
  for (let cx = Math.floor(x0 / CCELL); cx <= Math.floor(x1 / CCELL); cx++)
    for (let cz = Math.floor(z0 / CCELL); cz <= Math.floor(z1 / CCELL); cz++) {
      const a = CGRID.get(ckey(cx, cz));
      if (!a) continue;
      for (const c of a)
        if (c._s !== colStamp) {
          c._s = colStamp;
          _near.push(c);
        }
    }
  return _near;
}
/* push a circle (p.x,p.z, radius r) whose feet are at y out of every wall it overlaps; returns the hit normal */
function collideCircle(p, r, y, tall) {
  const list = colsNear(p.x - r, p.z - r, p.x + r, p.z + r);
  let hit = null;
  for (const c of list) {
    if (y >= c.y1 - 0.6 || y + (tall || 1.8) <= c.y0) continue;
    let nx, nz, pen;
    if (c.r) {
      const dx = p.x - c.cx,
        dz = p.z - c.cz,
        d = Math.hypot(dx, dz) || 1e-4;
      pen = r + c.r - d;
      if (pen <= 0) continue;
      nx = dx / d;
      nz = dz / d;
    } else {
      const qx = clamp(p.x, c.x0, c.x1),
        qz = clamp(p.z, c.z0, c.z1),
        dx = p.x - qx,
        dz = p.z - qz,
        dd = dx * dx + dz * dz;
      if (dd > r * r) continue;
      if (dd > 1e-8) {
        const d = Math.sqrt(dd);
        nx = dx / d;
        nz = dz / d;
        pen = r - d;
      } else {
        const l = p.x - c.x0,
          rr = c.x1 - p.x,
          t = p.z - c.z0,
          b = c.z1 - p.z,
          m = Math.min(l, rr, t, b);
        nx = m === l ? -1 : m === rr ? 1 : 0;
        nz = m === t ? -1 : m === b ? 1 : 0;
        if (nx && nz) nz = 0;
        pen = m + r;
      }
    }
    p.x += nx * pen;
    p.z += nz * pen;
    if (!hit || pen > hit.pen) hit = { nx, nz, pen, col: c };
  }
  return hit;
}
/* first wall hit along a segment (for the camera and line of sight); returns 0..1 or 1 if clear */
function segBlock(ax, ay, az, bx, by, bz) {
  const list = colsNear(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
  let best = 1;
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az;
  for (const c of list) {
    if (c.noCam) continue;
    let t0 = 0,
      t1 = best;
    const sl = (o, d, mn, mx) => {
      if (Math.abs(d) < 1e-9) return o >= mn && o <= mx;
      let a = (mn - o) / d,
        b = (mx - o) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
      return t0 <= t1;
    };
    if (sl(ax, dx, c.x0, c.x1) && sl(az, dz, c.z0, c.z1) && sl(ay, dy, c.y0, c.y1)) best = Math.min(best, t0);
  }
  return best;
}

/* ---------------- ground height ---------------- */
const RAMPS = [],
  PIERS = [];
function isLandXZ(x, z) {
  return (
    (x >= LAND.x0 && x <= LAND.x1 && z >= LAND.z0 && z <= LAND.z1) ||
    d2(x, z, ISLAND.x, ISLAND.z) < ISLAND.r * ISLAND.r ||
    (x >= FORT.x0 && x <= FORT.x1 && z >= FORT.z0 && z <= FORT.z1) ||
    x > 4900
  ); // x > 4900: the interiors
}
function onPier(x, z) {
  for (const p of PIERS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return p;
  return null;
}
const isWater = (x, z) => !isLandXZ(x, z) && !onPier(x, z);
function groundAt(x, z, y) {
  let h;
  if (!isLandXZ(x, z)) h = WATER_Y - 3;
  else if (inCity(x, z)) h = onRoad(x, z) ? 0 : CURB;
  else if (x > CITY.x1 && x < CITY.x1 + 6 && z > CITY.z0 && z < CITY.z1) h = CURB;
  else h = 0;
  const p = onPier(x, z);
  if (p) h = Math.max(h, p.top);
  for (const r of RAMPS) {
    const lx = x - r.x,
      lz = z - r.z;
    const a = lx * r.dx + lz * r.dz,
      b = -lx * r.dz + lz * r.dx;
    if (a >= 0 && a <= r.len && Math.abs(b) <= r.w / 2) h = Math.max(h, r.base + (r.h * a) / r.len);
  }
  if (y !== undefined) {
    for (const c of colsNear(x, z, x, z)) {
      // (under a raised slab, such as a carport's roof, its top is not your ground: the camera tucked in
      // under it stays there)
      if (c.noTop || y < c.y1 - 0.7 || y < c.y0 || c.y1 <= h) continue;
      if (c.r ? d2(x, z, c.cx, c.cz) <= c.r * c.r : x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1)
        h = c.y1;
    }
  }
  return h;
}

/* ---------------- geometry builder: merges thousands of boxes into a few meshes ---------------- */
/* a growing typed array that takes push(a, b, ...) (up to six values) like an Array. The city is built
   straight into 4-byte numbers: plain arrays held each number in 8 bytes or more while it was built, and
   were then copied again into typed arrays for the GPU, about twice the memory at the peak of loading */
class W_Buf {
  constructor(T) {
    this.T = T;
    this.a = new T(1024);
    this.length = 0;
  }
  push(a, b, c, d, e, f) {
    const n = arguments.length,
      i = this.length;
    if (i + n > this.a.length) this.grow(n);
    const A = this.a;
    A[i] = a;
    if (n > 1) A[i + 1] = b;
    if (n > 2) A[i + 2] = c;
    if (n > 3) A[i + 3] = d;
    if (n > 4) A[i + 4] = e;
    if (n > 5) A[i + 5] = f;
    this.length = i + n;
  }
  grow(n) {
    let c = this.a.length * 2;
    while (c < this.length + n) c *= 2;
    const b = new this.T(c);
    b.set(this.a.subarray(0, this.length));
    this.a = b;
  }
  // the filled part, in an array of its own exact size
  take(T) {
    return T && T !== this.T ? new T(this.a.subarray(0, this.length)) : this.a.slice(0, this.length);
  }
}
class GB {
  constructor() {
    this.p = new W_Buf(Float32Array);
    this.n = new W_Buf(Float32Array);
    this.u = new W_Buf(Float32Array);
    this.c = new W_Buf(Float32Array);
    this.ix = new W_Buf(Uint32Array);
    this.v = 0;
  }
  face(o, U, V, u0, v0, u1, v1, col) {
    const nx = U[1] * V[2] - U[2] * V[1],
      ny = U[2] * V[0] - U[0] * V[2],
      nz = U[0] * V[1] - U[1] * V[0],
      nl = Math.hypot(nx, ny, nz) || 1;
    const pts = [
      [o[0], o[1], o[2], u0, v0],
      [o[0] + U[0], o[1] + U[1], o[2] + U[2], u1, v0],
      [o[0] + U[0] + V[0], o[1] + U[1] + V[1], o[2] + U[2] + V[2], u1, v1],
      [o[0] + V[0], o[1] + V[1], o[2] + V[2], u0, v1],
    ];
    for (const q of pts) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nx / nl, ny / nl, nz / nl);
      this.u.push(q[3], q[4]);
      this.c.push(col.r, col.g, col.b);
    }
    const b = this.v;
    this.ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.v += 4;
  }
  tri(a, b, c, uv, col) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      nl = Math.hypot(nx, ny, nz) || 1;
    for (let k = 0; k < 3; k++) {
      const q = [a, b, c][k];
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nx / nl, ny / nl, nz / nl);
      this.u.push(uv[k * 2], uv[k * 2 + 1]);
      this.c.push(col.r, col.g, col.b);
    }
    this.ix.push(this.v, this.v + 1, this.v + 2);
    this.v += 3;
  }
  // world-space UVs: us/vs metres per texture repeat; vOff shifts v (in metres) for floors
  box(x0, y0, z0, x1, y1, z1, col, us, vs, o) {
    o = o || {};
    us = us || 4;
    vs = vs || 4;
    const h = y1 - y0,
      w = x1 - x0,
      d = z1 - z0,
      vb = (o.vOff || 0) / vs,
      // fit (FAC_KIND): the pattern stretched a little so that whole windows and floors go into the wall
      F = o.fit,
      n = (L, c, s, every) => (Math.max(1, Math.round(L / every)) * c) / s,
      vt = vb + (F ? n(h, F.cell[1], vs, F.floor || F.cell[1]) : h / vs),
      uw = F ? n(w, F.cell[0], us, F.cell[0]) : w / us,
      ud = F ? n(d, F.cell[0], us, F.cell[0]) : d / us;
    if (!o.noSides) {
      this.face([x0, y0, z1], [w, 0, 0], [0, h, 0], 0, vb, uw, vt, col);
      this.face([x1, y0, z0], [-w, 0, 0], [0, h, 0], 0, vb, uw, vt, col);
      this.face([x1, y0, z1], [0, 0, -d], [0, h, 0], 0, vb, ud, vt, col);
      this.face([x0, y0, z0], [0, 0, d], [0, h, 0], 0, vb, ud, vt, col);
    }
    if (o.top !== false && !o.topGB)
      this.face([x0, y1, z1], [w, 0, 0], [0, 0, -d], x0 / us, -z1 / us, x1 / us, -z0 / us, col);
    if (o.topGB)
      o.topGB.face([x0, y1, z1], [w, 0, 0], [0, 0, -d], x0 / 8, -z1 / 8, x1 / 8, -z0 / 8, o.topCol || col);
    if (o.bottom) this.face([x0, y0, z0], [w, 0, 0], [0, 0, d], 0, 0, w / us, d / us, col);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.take(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.take(), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.u.take(), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.take(), 3));
    g.setIndex(new THREE.BufferAttribute(this.ix.take(this.v > 65535 ? Uint32Array : Uint16Array), 1));
    g.computeBoundingSphere();
    return g;
  }
}
const col3 = (hex) => new THREE.Color(hex);
const WHITE = col3(0xffffff);

/* materials */
const FAC = {};
for (const k of [
  'glass',
  'glass2',
  'office',
  'brick',
  'stucco',
  'apart',
  'deco',
  'house',
  'warehouse',
  'shop',
]) {
  const t = facadePair(k);
  const gl = k === 'glass' || k === 'glass2';
  FAC[k] = new THREE.MeshStandardMaterial({
    map: t.map,
    emissiveMap: t.emis,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    vertexColors: true,
    roughness: gl ? 0.15 : k === 'office' ? 0.6 : 0.85,
    metalness: gl ? 0.5 : 0,
  });
  W_facadeMat(k, FAC[k]); // (close up: facade.js)
}
const WMAT = {
  roof: new THREE.MeshStandardMaterial({ map: TX.roof, vertexColors: true, roughness: 0.95 }),
  tiles: new THREE.MeshStandardMaterial({ map: TX.tiles, vertexColors: true, roughness: 0.8 }),
  trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
  sidewalk: new THREE.MeshStandardMaterial({ map: TX.sidewalk, roughness: 0.9 }),
  plaza: new THREE.MeshStandardMaterial({ map: TX.plaza, roughness: 0.85 }),
  grass: new THREE.MeshStandardMaterial({ map: TX.grass, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ map: TX.sand, roughness: 1 }),
  lot: new THREE.MeshStandardMaterial({ map: TX.asphalt, roughness: 0.9 }),
  asphalt: new THREE.MeshStandardMaterial({ map: TX.asphalt, roughness: 0.92 }),
  wood: new THREE.MeshStandardMaterial({ map: TX.wood, roughness: 0.8 }),
  drive: new THREE.MeshStandardMaterial({
    map: TX.asphalt,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  }),
  path: new THREE.MeshStandardMaterial({
    map: TX.plaza,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  }),
  wetsand: new THREE.MeshStandardMaterial({
    map: TX.sand,
    vertexColors: true,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  }),
  marks: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  }),
  curb: new THREE.MeshStandardMaterial({ map: TX.curb, roughness: 0.85 }),
  awning: new THREE.MeshStandardMaterial({
    map: TX.awning,
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide,
  }),
  rail: new THREE.MeshStandardMaterial({
    map: TX.rail,
    vertexColors: true,
    alphaTest: 0.5,
    roughness: 0.5,
    metalness: 0.3,
    side: THREE.DoubleSide,
  }),
  // chain-link fabric: blended, not alpha-tested, so it thins to a haze with distance instead of vanishing
  chain: new THREE.MeshStandardMaterial({
    map: TX.chain,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.02,
    roughness: 0.5,
    metalness: 0.3,
    side: THREE.DoubleSide,
  }),
  hedge: new THREE.MeshStandardMaterial({ map: TX.hedge, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({
    map: TX.rock,
    vertexColors: true,
    roughness: 0.95,
    flatShading: true,
  }),
  container: new THREE.MeshStandardMaterial({
    map: TX.container,
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.2,
  }),
  shopsign: new THREE.MeshStandardMaterial({
    map: W_SIGN_TEX,
    emissive: 0xffffff,
    emissiveMap: W_SIGN_TEX,
    emissiveIntensity: 0.05,
    roughness: 0.5,
  }),
};
const WORLD = new THREE.Group();
scene.add(WORLD);
const CHUNK = 480;
const BUCKETS = new Map(); // "mat|chunk" -> GB
const gbKey = (matName, x, z) =>
  matName + '|' + Math.floor((x + 1000) / CHUNK) + ',' + Math.floor((z + 1000) / CHUNK);
function gbAt(matName, x, z) {
  if (W_SINK) {
    let g = W_SINK.geo.get(matName);
    if (!g) W_SINK.geo.set(matName, (g = new GB()));
    return g;
  }
  const k = gbKey(matName, x, z);
  let g = BUCKETS.get(k);
  if (!g) BUCKETS.set(k, (g = new GB()));
  return g;
}
const matByName = (n) => FAC[n] || WMAT[n];

/* ---------------- places: shops, homes and services reserve a corner of a block ---------------- */
const PLACES = [
  { id: 'apt', type: 'home', name: 'Harbor View Apartment', i: 11, j: 8, price: 0 },
  { id: 'garage', type: 'rico', name: "Rico's Garage", i: 11, j: 10 },
  { id: 'cloth1', type: 'clothes', name: 'Fresh Threads', i: 10, j: 7 },
  { id: 'cloth2', type: 'clothes', name: 'Fresh Threads Beach', i: 13, j: 3 },
  { id: 'barber1', type: 'barber', name: 'Snip & Style', i: 6, j: 9 },
  { id: 'barber2', type: 'barber', name: 'Snip & Style', i: 12, j: 5 },
  { id: 'mart1', type: 'mart', name: 'Corner Mart', i: 9, j: 10 },
  { id: 'mart2', type: 'mart', name: 'Corner Mart', i: 4, j: 6 },
  { id: 'mart3', type: 'mart', name: 'Corner Mart', i: 12, j: 1 },
  { id: 'guns', type: 'guns', name: 'Gulfside Arms', i: 2, j: 9 },
  { id: 'diner', type: 'diner', name: 'Beach Burger', i: 13, j: 8 },
  { id: 'pizza', type: 'pizza', name: "Tony's Pizza", i: 8, j: 11 },
  { id: 'jewel', type: 'jewel', name: 'Shine Jewellers', i: 9, j: 7 },
  { id: 'cars', type: 'cars', name: 'Palmora Motors', i: 6, j: 11, whole: true },
  { id: 'spray1', type: 'spray', name: 'Fresh Coat Garage', i: 5, j: 4 },
  { id: 'spray2', type: 'spray', name: 'Fresh Coat Garage', i: 12, j: 11 },
  { id: 'hospital', type: 'hospital', name: 'Palmora General Hospital', i: 9, j: 8, whole: true },
  { id: 'police', type: 'police', name: 'Palmora Police HQ', i: 5, j: 8, whole: true },
  { id: 'bank', type: 'bank', name: 'Palmora Savings Bank', i: 8, j: 4, whole: true },
  { id: 'penthouse', type: 'home', name: 'Skyline Penthouse', i: 10, j: 3, price: 600000, whole: true },
  { id: 'house', type: 'home', name: 'Palm Lane House', i: 1, j: 4, price: 120000 },
  { id: 'villa', type: 'home', name: 'Ocean Villa', i: 0, j: 0, price: 250000, special: 'island' },
  { id: 'boats', type: 'boats', name: 'Marina Boat Sales', i: 0, j: 0, special: 'marina' },
  { id: 'planes', type: 'planes', name: 'Skylark Aviation', i: 0, j: 0, special: 'airport' },
  // on the back street behind Police HQ, built with it (W_fireStation)
  { id: 'fire', type: 'fire', name: 'Fire Station 1', i: 5, j: 8, special: 'firehouse' },
  // the corner filling station by Harbor View, built over block 10,8 (W_gasStation)
  { id: 'gas', type: 'gas', name: 'Palm Petrol', i: 10, j: 8, special: 'station' },
];
const PLACE = {};
for (const p of PLACES) PLACE[p.id] = p;
const placeAtBlock = {};
for (const p of PLACES) if (!p.special) placeAtBlock[p.i + ',' + p.j] = p;
const HELIPADS = [];
const PARKED = []; // {x,z,h,kind}: spots where parked vehicles appear
const PED_BLOCKS = []; // sidewalk loops for pedestrians
const LAMPS = [],
  PALMS = [],
  TREES = [],
  LIGHTS_TL = [];
const SIGNS = [];

function blockRect(i, j) {
  return { x0: RX[i] + HW, x1: RX[i + 1] - HW, z0: RZ[j] + HW, z1: RZ[j + 1] - HW };
}
const PASTEL = [0xf6c9cf, 0xbfe6d5, 0xbfdcf2, 0xf9e8b0, 0xf8d2b4, 0xe2d4f2, 0xffffff, 0xf3efe6];
const CITYC = [0xffffff, 0xf0ece4, 0xe4e8ec, 0xd9dde2, 0xf2e6d8, 0xe8dccb];

function building(x0, z0, x1, z1, h, style, col, o) {
  o = o || {};
  const g0 = o.base !== undefined ? o.base : CURB;
  const c = col3(col);
  // (a hair off its neighbours' colour: the wall's material tells buildings apart by it)
  c.r *= 1 - 0.012 * W_hash(x0 + 3, z0);
  c.b *= 1 - 0.012 * W_hash(x0, z0 + 5);
  const sides = W_roadSides(x0, z0, x1, z1);
  let y = g0;
  if (o.store) {
    gbAt('shop', x0, z0).box(x0, y, z0, x1, y + 4.5, z1, c, 12, 4.5, { top: false });
    W_storefront(x0, z0, x1, z1, g0, sides, o.noBoards);
    y += 4.5;
    // a cornice ledge between the shops and the floors above
    const lo = wr(0.16, 0.24); // varied so neighbours' ledges never share a plane
    gbAt('trim', x0, z0).box(x0 - lo, y, z0 - lo, x1 + lo, y + 0.3 + lo, z1 + lo, W_shade(c, 0.88), 4, 4, {
      bottom: true,
    });
  }
  const us = style === 'house' ? 8 : 12,
    vs = style === 'house' ? 7 : 10.5;
  gbAt(style, x0, z0).box(x0, y, z0, x1, g0 + h, z1, c, us, vs, {
    // floors line up with the top of the shop front (or the ground). The pattern's first floor of all has the
    // ways in (facade.js), so walls that don't start at the pavement begin one repeat up
    vOff: style === 'house' || (!o.store && o.base === undefined) ? 0 : vs,
    fit: FAC_KIND[style],
    topGB: o.pitched ? null : gbAt('roof', x0, z0),
    topCol: W_roofCol(x0, z0),
    top: !o.pitched,
  });
  const top = g0 + h;
  // (bld: its faces are its walls; shop: the top of the shop front, its windows below)
  addCol({
    x0,
    x1,
    z0,
    z1,
    y0: -1,
    y1: top,
    noTop: !!o.pitched,
    bld: true,
    shop: o.store ? g0 + 4.5 : undefined,
  });
  if (style === 'apart' && h > 8) W_balconies(x0, z0, x1, z1, y, top, o.store ? 0 : 1, sides, o.railCol);
  if (o.pitched) {
    const rh = o.pitched,
      tg = gbAt('tiles', x0, z0),
      rc = col3(o.roofCol || 0xffffff),
      ov = 0.5;
    const X0 = x0 - ov,
      X1 = x1 + ov,
      Z0 = z0 - ov,
      Z1 = z1 + ov,
      zc = (z0 + z1) / 2;
    const sl = Math.hypot(rh, zc - Z0);
    tg.face([X1, top, Z0], [X0 - X1, 0, 0], [0, rh, zc - Z0], 0, 0, (X1 - X0) / 4, sl / 4, rc);
    tg.face([X0, top, Z1], [X1 - X0, 0, 0], [0, rh, zc - Z1], 0, 0, (X1 - X0) / 4, sl / 4, rc);
    // eaves seen from below
    tg.face([X0, top, Z0], [X1 - X0, 0, 0], [0, 0, ov], 0, 0, 1, 0.1, W_shade(rc, 0.6));
    tg.face([X1, top, Z1], [X0 - X1, 0, 0], [0, 0, -ov], 0, 0, 1, 0.1, W_shade(rc, 0.6));
    // no windows up there: the bit of the pattern that has none (over the front door), and 100 up, which facade.js
    // takes the same way
    const hg = gbAt('house', x0, z0),
      gv = [0.36, 100, 0.64, 100, 0.5, 100 + Math.min(0.32, rh / vs)];
    hg.tri([x1, top, z1], [x1, top, z0], [x1, top + rh, zc], gv, c);
    hg.tri([x0, top, z0], [x0, top, z1], [x0, top + rh, zc], gv, c);
    W_roofEdges(x0, z0, x1, z1, top, rh, ov);
  } else if (!o.plainRoof) {
    // cornice, parapet and rooftop clutter
    const rg = gbAt('roof', x0, z0),
      pc = W_shade(c, 0.82),
      t = 0.35;
    const co = wr(0.2, 0.3);
    gbAt('trim', x0, z0).box(
      x0 - co,
      top - 0.45 - co,
      z0 - co,
      x1 + co,
      top - 0.15,
      z1 + co,
      W_shade(c, 0.9),
      4,
      4,
      {
        bottom: true,
      },
    );
    rg.box(x0, top, z0, x1, top + 0.8, z0 + t, pc, 4, 4);
    rg.box(x0, top, z1 - t, x1, top + 0.8, z1, pc, 4, 4);
    rg.box(x0, top, z0, x0 + t, top + 0.8, z1, pc, 4, 4);
    rg.box(x1 - t, top, z0, x1, top + 0.8, z1, pc, 4, 4);
    // the aluminium coping capping the parapet, a hair proud of it either side: the thin light line real
    // roofs have along their edge
    const cg = gbAt('trim', x0, z0),
      cc = col3(0xc9ccce),
      e = 0.03,
      y2 = top + 0.85;
    cg.box(x0 - e, top + 0.8, z0 - e, x1 + e, y2, z0 + t + e, cc, 4, 4);
    cg.box(x0 - e, top + 0.8, z1 - t - e, x1 + e, y2, z1 + e, cc, 4, 4);
    cg.box(x0 - e, top + 0.8, z0 + t + e, x0 + t + e, y2, z1 - t - e, cc, 4, 4);
    cg.box(x1 - t - e, top + 0.8, z0 + t + e, x1 + e, y2, z1 - t - e, cc, 4, 4);
    W_rooftop(x0, z0, x1, z1, top, h, style, o);
  }
  return top;
}
function tower(x0, z0, x1, z1, h, style, col, noBoards) {
  // podium + slimmer tower for tall downtown buildings, sometimes with a stepped crown on top
  let top;
  if (h > 55 && wrng() < 0.6) {
    const ph = wr(14, 24);
    const ix = (x1 - x0) * wr(0.12, 0.22),
      iz = (z1 - z0) * wr(0.12, 0.22);
    const pstyle = style === 'glass' || style === 'glass2' ? wpick(['office', 'deco']) : style;
    building(x0, z0, x1, z1, ph, pstyle, col, {
      store: true,
      noBoards,
      avoid: [x0 + ix, z0 + iz, x1 - ix, z1 - iz],
    });
    x0 += ix;
    z0 += iz;
    x1 -= ix;
    z1 -= iz;
  }
  if (h > 80 && wrng() < 0.45) {
    // main shaft, then a setback crown with its own roof
    const hc = wr(8, 18),
      sx = (x1 - x0) * wr(0.15, 0.25),
      sz = (z1 - z0) * wr(0.15, 0.25);
    building(x0, z0, x1, z1, h - hc, style, col, {
      store: wrng() < 0.7,
      noBoards,
      avoid: [x0 + sx, z0 + sz, x1 - sx, z1 - sz],
    });
    top = building(x0 + sx, z0 + sz, x1 - sx, z1 - sz, hc, style, col, { base: CURB + h - hc, crown: true });
  } else top = building(x0, z0, x1, z1, h, style, col, { store: wrng() < 0.7, noBoards });
  return top;
}
function shopBuilding(p, x0, z0, x1, z1) {
  // two-storey corner shop; its door faces the road to the north
  const h = 9;
  building(x0, z0, x1, z1, h, 'stucco', pickShopColor(p.type), {
    store: true,
    plainRoof: false,
    noBoards: true,
  });
  const cx = (x0 + x1) / 2;
  SIGNS.push({
    x: cx,
    y: CURB + 5.6,
    z: z0 - 0.06,
    w: Math.min(12, x1 - x0 - 2),
    text: p.name,
    type: p.type,
    rot: Math.PI,
  });
  p.door = { x: cx, z: z0 - 2.2 };
  p.face = Math.PI; // facing north (towards -z)
  p.road = { x: cx, z: RZ[p.j] + 5.25 };
}
function pickShopColor(t) {
  return (
    {
      clothes: 0xf6c9cf,
      barber: 0xbfdcf2,
      mart: 0xf9e8b0,
      diner: 0xf8d2b4,
      pizza: 0xffe0c0,
      jewel: 0xe2d4f2,
      guns: 0xd6cdbd,
      spray: 0xd9dde2,
      home: 0xbfe6d5,
      rico: 0xe8dccb,
    }[t] || 0xffffff
  );
}

/* ---------------- facade details: shop fronts, balconies, rooftops ---------------- */
const W_AWNING_COLS = [
  0xb83a2e, 0x1f6f8b, 0x2e7d4f, 0xd9822b, 0x34495e, 0x7d3c98, 0xd4a017, 0xf2efe8, 0x7b2d26, 0x0e8a8a,
];
const W_TANKS = [],
  W_MASTS = [];
function W_shade(c, k) {
  return c.clone().multiplyScalar(k);
}
/* which sides of a footprint look onto a street (north, south, west, east) */
function W_roadSides(x0, z0, x1, z1) {
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const hit = (fx, fz) => {
    for (let d = 6; d <= 20; d += 3.5) if (onRoad(fx(d), fz(d))) return true;
    return false;
  };
  return {
    n: hit(
      () => cx,
      (d) => z0 - d,
    ),
    s: hit(
      () => cx,
      (d) => z1 + d,
    ),
    w: hit(
      (d) => x0 - d,
      () => cz,
    ),
    e: hit(
      (d) => x1 + d,
      () => cz,
    ),
  };
}
/* walk the street-facing walls: A = start corner, (dx,dz) = along the wall (viewer's right), (nx,nz) = outward */
function W_walls(x0, z0, x1, z1, sides, fn) {
  if (sides.n) fn(x1, z0, -1, 0, 0, -1, x1 - x0);
  if (sides.s) fn(x0, z1, 1, 0, 0, 1, x1 - x0);
  if (sides.e) fn(x1, z1, 0, -1, 1, 0, z1 - z0);
  if (sides.w) fn(x0, z0, 0, 1, -1, 0, z1 - z0);
}
function W_storefront(x0, z0, x1, z1, g0, sides, noBoards) {
  const ag = gbAt('awning', x0, z0),
    sg = gbAt('shopsign', x0, z0);
  let ac = col3(wpick(W_AWNING_COLS));
  W_walls(x0, z0, x1, z1, sides, (ax, az, dx, dz, nx, nz, L) => {
    for (let t = 0; t + 5 <= L; t += 12) {
      const tl = Math.min(12, L - t),
        uc = t + tl / 2;
      if (wrng() < 0.4) ac = col3(wpick(W_AWNING_COLS));
      const P = (u, y, out) => [ax + dx * u + nx * out, y, az + dz * u + nz * out];
      if (wrng() < 0.75) {
        // sloping canvas awning with a short valance and closed ends
        const aw = tl - 1.6,
          u0 = uc - aw / 2,
          u1 = uc + aw / 2,
          yt = g0 + 3.7,
          yb = g0 + 3.05,
          out = 1.6;
        // keep street trees from growing through the awning
        for (let u = u0; u <= u1 + 0.1; u += 3) {
          const pp = P(u, 0, 3.6);
          W_occAdd(pp[0], pp[2], 0.5);
        }
        const a = P(u0, yt, 0.02),
          b = P(u1, yt, 0.02),
          cc = P(u1, yb, out),
          d = P(u0, yb, out);
        ag.face(
          d,
          [cc[0] - d[0], 0, cc[2] - d[2]],
          [a[0] - d[0], a[1] - d[1], a[2] - d[2]],
          0,
          0,
          aw / 2,
          1,
          ac,
        );
        ag.face(
          P(u0, yb - 0.3, out),
          [dx * aw, 0, dz * aw],
          [0, 0.3, 0],
          0,
          0.75,
          aw / 2,
          1,
          W_shade(ac, 0.85),
        );
        ag.tri(P(u0, yt, 0.02), P(u0, yb, out), P(u0, yb - 0.3, out), [0, 1, 1, 0, 1, 0.75], ac);
        ag.tri(P(u1, yt, 0.02), P(u1, yb - 0.3, out), P(u1, yb, out), [0, 1, 1, 0.75, 1, 0], ac);
      }
      if (!noBoards && tl >= 7 && wrng() < 0.8) {
        // a lettered board on the fascia
        const i = Math.floor(wrng() * W_SIGN_NAMES.length),
          cu = (i % 2) * 0.5,
          rv = 1 - Math.floor(i / 2) / 16, // the shop names fill the atlas's top half, 64 px a row
          sw = 5.6;
        sg.face(
          P(uc - sw / 2, g0 + 3.5, 0.07),
          [dx * sw, 0, dz * sw],
          [0, 0.7, 0],
          cu + 0.004,
          rv - 0.0615,
          cu + 0.496,
          rv - 0.001,
          WHITE,
        );
      }
    }
  });
}
function W_balconies(x0, z0, x1, z1, fb, top, k0, sides, railCol) {
  // one balcony per floor in front of each french-door column of the 'apart' facade (centred at 6 m + 12 m k)
  const tg = gbAt('trim', x0, z0),
    rg = gbAt('rail', x0, z0),
    sc = col3(0xf4f1ea),
    rc = col3(railCol || wpick([0xffffff, 0x2b2f33, 0x2b2f33, 0x6f8a91]));

  const every = wrng() < 0.5 ? 1 : 2;
  const nf = Math.max(1, Math.round((top - fb) / 3.5)),
    fh = (top - fb) / nf;
  W_walls(x0, z0, x1, z1, sides, (ax, az, dx, dz, nx, nz, L) => {
    const cw = L / Math.max(1, Math.round(L / 4)); // (the windows' spacing, as GB.box fits them)
    for (let uc = cw * 1.5; uc + 1.6 <= L; uc += cw * 3)
      for (let k = k0; k < nf; k += every) {
        const fy = fb + k * fh,
          w = 3.0,
          dep = 1.1;
        const ax0 = ax + dx * (uc - w / 2),
          az0 = az + dz * (uc - w / 2),
          bx = ax + dx * (uc + w / 2) + nx * dep,
          bz = az + dz * (uc + w / 2) + nz * dep;
        tg.box(
          Math.min(ax0, bx),
          fy + 0.3,
          Math.min(az0, bz),
          Math.max(ax0, bx),
          fy + 0.5,
          Math.max(az0, bz),
          sc,
          2,
          2,
          {
            bottom: true,
          },
        );
        const P = (u, out) => [ax + dx * u + nx * out, fy + 0.5, az + dz * u + nz * out];
        const f0 = P(uc - w / 2, dep),
          f1 = P(uc + w / 2, dep);
        rg.face(f0, [f1[0] - f0[0], 0, f1[2] - f0[2]], [0, 1, 0], 0, 0, w, 1, rc);
        rg.face(P(uc - w / 2, 0), [nx * dep, 0, nz * dep], [0, 1, 0], 0, 0, dep, 1, rc);
        rg.face(P(uc + w / 2, 0), [nx * dep, 0, nz * dep], [0, 1, 0], 0, 0, dep, 1, rc);
      }
  });
}
/* a rooftop condenser as real ones are: a pale lid over darker finned coil sides, and on top the round black
   fan grille with its hub (two fans side by side on a long unit). The coil band is left off on Low */
const W_FAN_N = 8;
function W_condenser(rg, tg, ax, az, w, d, top, hh) {
  const y = top + hh,
    lid = col3(0xc6c9cb),
    side = col3(0xaeb2b5),
    coil = col3(0x7d8286),
    grille = col3(0x1e2124),
    hub = col3(0x6a6f74);
  rg.box(ax, top, az, ax + w, y, az + d, side, 2, 2, { top: false });
  rg.face([ax, y, az + d], [w, 0, 0], [0, 0, -d], 0, 0, w / 2, d / 2, lid);
  if (SET.quality !== 'low') {
    const e = 0.012,
      y0 = top + 0.12,
      ch = (hh - 0.12) * 0.72;
    tg.face([ax, y0, az + d + e], [w, 0, 0], [0, ch, 0], 0, 0, 1, 1, coil);
    tg.face([ax + w, y0, az - e], [-w, 0, 0], [0, ch, 0], 0, 0, 1, 1, coil);
    tg.face([ax + w + e, y0, az + d], [0, 0, -d], [0, ch, 0], 0, 0, 1, 1, coil);
    tg.face([ax - e, y0, az], [0, 0, d], [0, ch, 0], 0, 0, 1, 1, coil);
  }
  const two = w > d * 1.5,
    r = Math.min(two ? w / 2 : w, d) * 0.36,
    uv = [0, 0, 1, 0, 0, 1];
  for (const fx of two ? [ax + w * 0.27, ax + w * 0.73] : [ax + w / 2]) {
    const fz = az + d / 2;
    for (const [rad, c, dy] of [
      [r, grille, 0.01],
      [r * 0.26, hub, 0.02],
    ])
      for (let k = 0; k < W_FAN_N; k++) {
        const a0 = (k / W_FAN_N) * Math.PI * 2,
          a1 = ((k + 1) / W_FAN_N) * Math.PI * 2;
        tg.tri(
          [fx, y + dy, fz],
          [fx + Math.cos(a0) * rad, y + dy, fz - Math.sin(a0) * rad],
          [fx + Math.cos(a1) * rad, y + dy, fz - Math.sin(a1) * rad],
          uv,
          c,
        );
      }
  }
}
function W_rooftop(x0, z0, x1, z1, top, h, style, o) {
  const rg = gbAt('roof', x0, z0),
    tg = gbAt('trim', x0, z0),
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    av = o.avoid;
  // keep the middle of tall roofs clear (helipads land there)
  const free = (ax, az, bx, bz) =>
    !(av && bx > av[0] - 0.5 && ax < av[2] + 0.5 && bz > av[1] - 0.5 && az < av[3] + 0.5) &&
    !(h >= 30 && Math.abs((ax + bx) / 2 - cx) < 10 && Math.abs((az + bz) / 2 - cz) < 10);
  const W = x1 - x0,
    D = z1 - z0;
  if (W < 6 || D < 6) return;
  // air-conditioning units with a dark fan grille
  const n = Math.min(7, Math.floor((W * D) / 200));
  for (let k = 0; k < n; k++) {
    const w = wr(1.4, 2.6),
      d = wr(1.2, 2),
      ax = wr(x0 + 1.5, x1 - 1.5 - w),
      az = wr(z0 + 1.5, z1 - 1.5 - d),
      hh = wr(0.9, 1.5);
    if (!free(ax, az, ax + w, az + d)) continue;
    W_condenser(rg, tg, ax, az, w, d, top, hh);
  }
  // stair and lift bulkhead
  if (W > 10 && D > 10 && wrng() < 0.7) {
    const bw = wr(3, 4.5),
      bd = wr(3, 4),
      ax = wrng() < 0.5 ? x0 + 1.2 : x1 - 1.2 - bw,
      az = wrng() < 0.5 ? z0 + 1.2 : z1 - 1.2 - bd;
    if (free(ax, az, ax + bw, az + bd)) {
      const bh = wr(2.6, 3.4);
      rg.box(ax, top, az, ax + bw, top + bh, az + bd, col3(0xd6d2ca), 4, 4);
      tg.box(
        ax - 0.15,
        top + bh,
        az - 0.15,
        ax + bw + 0.15,
        top + bh + 0.2,
        az + bd + 0.15,
        col3(0x8d9196),
        4,
        4,
        {
          bottom: true,
        },
      );
    }
  }
  // a big plant room on tower roofs, pushed to one side
  if (h > 60 && W > 24 && D > 24) {
    const pw = W * wr(0.3, 0.4),
      pd = D * wr(0.22, 0.3),
      ax = wrng() < 0.5 ? x0 + 1.5 : x1 - 1.5 - pw,
      az = wrng() < 0.5 ? z0 + 1.5 : z1 - 1.5 - pd;
    if (free(ax, az, ax + pw, az + pd)) {
      const ph = wr(3.5, 6);
      rg.box(ax, top, az, ax + pw, top + ph, az + pd, col3(0xb4b8bb), 4, 4);
      for (let k = 1; k < 4; k++)
        tg.box(
          ax - 0.05,
          top + ph * (k / 4) - 0.05,
          az - 0.05,
          ax + pw + 0.05,
          top + ph * (k / 4) + 0.05,
          az + pd + 0.05,
          col3(0x7d8286),
          4,
          4,
          {
            top: false,
          },
        );
    }
  }
  // water tank on mid-rise roofs, aerials and the odd satellite mast
  if (h < 50 && h > 10 && style !== 'warehouse' && wrng() < 0.45) {
    const tx = wr(x0 + 2.5, x1 - 2.5),
      tz = wr(z0 + 2.5, z1 - 2.5);
    if (free(tx - 1.6, tz - 1.6, tx + 1.6, tz + 1.6))
      W_TANKS.push({ x: tx, y: top, z: tz, s: wr(0.85, 1.25) });
  }
  const na = h > 60 ? randiW(1, 3) : wrng() < 0.5 ? 1 : 0;
  for (let k = 0; k < na; k++) {
    const tx = wr(x0 + 1, x1 - 1),
      tz = wr(z0 + 1, z1 - 1);
    if (free(tx - 0.2, tz - 0.2, tx + 0.2, tz + 0.2))
      W_MASTS.push({ x: tx, y: top, z: tz, h: h > 60 ? wr(5, 16) : wr(2.5, 5) });
  }
}

/* ---------------- build the city ---------------- */
function buildBlocks() {
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ - 1; j++) {
      if (W_SINK) W_sinkOff();
      const z = zone(i, j),
        r = blockRect(i, j);
      const ix0 = r.x0 + SWK,
        ix1 = r.x1 - SWK,
        iz0 = r.z0 + SWK,
        iz1 = r.z1 - SWK;
      const merged = MERGED[z];
      // slab: curb sides plus a sidewalk ring and a zone-coloured middle (all at one height, no overlaps)
      const sx0 = r.x0;
      const sx1 = merged && zone(i + 1, j) === z ? RX[i + 1] + HW : r.x1;
      const sz0 = r.z0;
      const sz1 = merged && zone(i, j + 1) === z ? RZ[j + 1] + HW : r.z1;
      const swg = gbAt('sidewalk', sx0, sz0);
      // granite curb: the slab's sides plus a 30 cm stone edge on top
      gbAt('curb', sx0, sz0).box(sx0, -0.5, sz0, sx1, CURB, sz1, WHITE, 4, 1, { top: false });
      W_curbTop(
        sx0,
        sz0,
        sx1,
        sz1,
        merged && {
          n: zone(i, j - 1) === z,
          s: zone(i, j + 1) === z,
          w: zone(i - 1, j) === z,
          e: zone(i + 1, j) === z,
        },
      );
      let inner =
        { suburb: 'grass', park: 'grass', airport: 'grass', industrial: 'lot', beach: 'plaza' }[z] || 'plaza';
      const pl = placeAtBlock[i + ',' + j];
      const parking = !pl && z === 'midtown' && wrng() < 0.06;
      if (parking) inner = 'lot';
      const ig = gbAt(inner, ix0, iz0),
        y = CURB;
      const ex0 = merged ? sx0 : ix0,
        ex1 = merged ? sx1 : ix1,
        ez0 = merged ? sz0 : iz0,
        ez1 = merged ? sz1 : iz1;
      ig.face(
        [ex0, y, ez1],
        [ex1 - ex0, 0, 0],
        [0, 0, ez0 - ez1],
        ex0 / 8,
        -ez1 / 8,
        ex1 / 8,
        -ez0 / 8,
        WHITE,
      );
      if (!merged) {
        swg.face(
          [r.x0, y, iz0],
          [r.x1 - r.x0, 0, 0],
          [0, 0, r.z0 - iz0],
          r.x0 / 8,
          -iz0 / 8,
          r.x1 / 8,
          -r.z0 / 8,
          WHITE,
        );
        swg.face(
          [r.x0, y, r.z1],
          [r.x1 - r.x0, 0, 0],
          [0, 0, iz1 - r.z1],
          r.x0 / 8,
          -r.z1 / 8,
          r.x1 / 8,
          -iz1 / 8,
          WHITE,
        );
        swg.face(
          [r.x0, y, iz1],
          [ix0 - r.x0, 0, 0],
          [0, 0, iz0 - iz1],
          r.x0 / 8,
          -iz1 / 8,
          ix0 / 8,
          -iz0 / 8,
          WHITE,
        );
        swg.face(
          [ix1, y, iz1],
          [r.x1 - ix1, 0, 0],
          [0, 0, iz0 - iz1],
          ix1 / 8,
          -iz1 / 8,
          r.x1 / 8,
          -iz0 / 8,
          WHITE,
        );
        PED_BLOCKS.push({ x0: r.x0 + 2, x1: r.x1 - 2, z0: r.z0 + 2, z1: r.z1 - 2, i, j });
      }
      if (i === GAS_BLOCK.i && j === GAS_BLOCK.j) W_sinkOn();
      if (merged) continue;
      // parcels: 2 x 2 with a 6 m alley between
      const pw = (ix1 - ix0 - 6) / 2;
      const parcels = [
        [ix0, iz0, ix0 + pw, iz0 + pw],
        [ix1 - pw, iz0, ix1, iz0 + pw],
        [ix0, iz1 - pw, ix0 + pw, iz1],
        [ix1 - pw, iz1 - pw, ix1, iz1],
      ];
      if (pl && pl.whole) {
        wholeBlock(pl, ix0, iz0, ix1, iz1, r);
        continue;
      }
      if (pl) {
        shopBuilding(pl, parcels[0][0] + 1, parcels[0][1] + 1, parcels[0][2] - 1, parcels[0][3] - 2);
        parcels[0] = null;
      }
      if (parking) {
        parkingLot(ix0, iz0, ix1, iz1);
        continue;
      }
      if (z === 'downtown') {
        if (!pl && wrng() < 0.45) {
          const ins = wr(2, 6);
          const h = wr(70, 190);
          tower(
            ix0 + ins,
            iz0 + ins,
            ix1 - ins,
            iz1 - ins,
            h,
            wpick(['glass', 'glass', 'glass2', 'office']),
            wpick(CITYC),
          );
          if (wrng() < 0.35) HELIPADS.push({ x: (ix0 + ix1) / 2, z: (iz0 + iz1) / 2, y: CURB + h });
        } else
          for (const p of parcels) {
            if (!p) continue;
            const ins = wr(0.5, 3);
            tower(
              p[0] + ins,
              p[1] + ins,
              p[2] - ins,
              p[3] - ins,
              wr(30, 120),
              wpick(['glass', 'glass2', 'office', 'office', 'brick', 'deco']),
              wpick(CITYC),
            );
          }
      } else if (z === 'midtown') {
        for (const p of parcels) {
          if (!p) continue;
          // a parcel is one building or a row of two or three narrower ones of different heights
          const ins = wr(0, 2.5),
            n = wrng() < 0.45 ? 1 : wrng() < 0.6 ? 2 : 3,
            alongX = wrng() < 0.5;
          const px0 = p[0] + ins,
            pz0 = p[1] + ins,
            px1 = p[2] - ins,
            pz1 = p[3] - ins;
          const L = alongX ? px1 - px0 : pz1 - pz0;
          for (let k = 0; k < n; k++) {
            const a = (L * k) / n,
              b = (L * (k + 1)) / n;
            const bx0 = alongX ? px0 + a : px0,
              bx1 = alongX ? px0 + b : px1,
              bz0 = alongX ? pz0 : pz0 + a,
              bz1 = alongX ? pz1 : pz0 + b;
            const h = n === 1 ? wr(9, 42) : wr(8, 30);
            const style = wpick(['office', 'brick', 'stucco', 'stucco', 'apart', 'apart', 'deco']);
            const top = building(bx0, bz0, bx1, bz1, h, style, wpick(wrng() < 0.5 ? PASTEL : CITYC), {
              store: wrng() < 0.65,
            });
            if (n === 1 && h < 30 && wrng() < 0.12)
              SIGNS.push({
                billboard: true,
                x: (bx0 + bx1) / 2,
                y: top + 2,
                z: (bz0 + bz1) / 2,
                w: 12,
                rot: wpick([0, Math.PI / 2]),
              });
          }
        }
      } else if (z === 'beach') {
        for (const p of parcels) {
          if (!p) continue;
          const ins = wr(1, 3);
          building(
            p[0] + ins,
            p[1] + ins,
            p[2] - ins,
            p[3] - ins,
            wr(18, 64),
            wpick(['stucco', 'apart', 'apart', 'deco']),
            wpick(PASTEL),
            { store: wrng() < 0.6, railCol: wpick([0xffffff, 0xffffff, 0x2b6f8f]) },
          );
        }
      } else if (z === 'suburb') {
        for (const p of parcels) {
          if (!p) continue;
          suburbLot(p);
        }
      } else if (z === 'industrial') {
        industrial(ix0, iz0, ix1, iz1);
      }
    }
  if (W_SINK) W_sinkOff();
}
function parkingLot(x0, z0, x1, z1) {
  const mg = gbAt('marks', x0, z0),
    w = col3(0xeeeeee);
  for (let row = 0; row < 3; row++) {
    const zc = z0 + 8 + row * 22;
    for (let x = x0 + 3; x < x1 - 3; x += 3.2) {
      mg.face([x, CURB + 0.01, zc + 5], [0.15, 0, 0], [0, 0, -10], 0, 0, 1, 1, w);
      if (wrng() < 0.35 && x + 3.2 < x1 - 3)
        PARKED.push({
          x: x + 1.6,
          z: zc + (wrng() < 0.5 ? 2.5 : -2.5),
          h: wrng() < 0.5 ? 0 : Math.PI,
          kind: 'car',
        });
    }
  }
}
function suburbLot(p) {
  const cx = (p[0] + p[2]) / 2,
    cz = (p[1] + p[3]) / 2;
  const w = wr(11, 15),
    d = wr(9, 12),
    two = wrng() < 0.4;
  const col = wpick(PASTEL),
    rh = wr(2, 3.2),
    roofCol = wpick([0xffffff, 0xb0b0b0, 0x8f7a6e]);
  const top = building(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, two ? 6 : 3.4, 'house', col, {
    pitched: rh,
    roofCol,
  });
  // driveway out to the street, a front path, a low hedge along the front, and a car on some
  const rs = W_roadSides(p[0], p[1], p[2], p[3]);
  const front = rs.n ? -1 : rs.s ? 1 : 0;
  W_houseFront(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, top, rh, front, roofCol);
  const dg = gbAt('drive', cx, cz),
    dx0 = cx + w / 2 + 1;
  const za = front < 0 ? p[1] - SWK : cz - d / 2,
    zb = front > 0 ? p[3] + SWK : cz + d / 2;
  dg.face([dx0, CURB + 0.02, zb], [3.2, 0, 0], [0, 0, za - zb], 0, 0, 3.2 / 8, (zb - za) / 8, WHITE);
  if (wrng() < 0.45) PARKED.push({ x: dx0 + 1.6, z: cz, h: wrng() < 0.5 ? 0 : Math.PI, kind: 'car' });
  if (front) {
    const pz0 = front < 0 ? p[1] : cz + d / 2,
      pz1 = front < 0 ? cz - d / 2 : p[3],
      px = W_doorX(cx - w / 2, cx + w / 2, front);
    gbAt('path', cx, cz).face(
      [px - 0.7, CURB + 0.02, pz1],
      [1.4, 0, 0],
      [0, 0, pz0 - pz1],
      0,
      0,
      1.4 / 8,
      (pz1 - pz0) / 8,
      WHITE,
    );
    const hz = front < 0 ? p[1] + 0.3 : p[3] - 0.9,
      hg = gbAt('hedge', cx, cz);
    const gaps = [
      [px - 1, px + 1],
      [dx0 - 0.4, dx0 + 3.6],
    ];
    W_mailbox(dx0 - 0.2, front < 0 ? p[1] : p[3], front);
    if (W_hash(cx * 1.1, cz * 0.7) < 0.5) W_carport(cx - w / 2, cz - d / 2, cx + w / 2, dx0 + 3.45, cz);
    let x = p[0] + 0.6;
    for (const [g0, g1] of gaps.concat([[p[2] - 0.6, p[2] - 0.6]])) {
      if (g0 - x > 1) {
        const hh = wr(0.8, 1.1);
        hg.box(x, CURB, hz, g0, CURB + hh, hz + 0.6, WHITE, 2, 2);
        addCol({ x0: x, x1: g0, z0: hz, z1: hz + 0.6, y1: CURB + hh, noCam: true });
      }
      x = g1;
    }
  }
  const back = front < 0 ? p[3] - 2 : front > 0 ? p[1] + 2 : wrng() < 0.5 ? p[1] + 2 : p[3] - 2;
  for (let k = 0; k < 2; k++)
    TREES.push({ x: wr(p[0] + 2, p[2] - 2), z: back + wr(-0.5, 0.5), s: wr(0.8, 1.3) });
}
function industrial(x0, z0, x1, z1) {
  building(x0 + 3, z0 + 3, x1 - 3, z0 + 30, wr(9, 14), 'warehouse', wpick([0xffffff, 0xd8e3ea, 0xeadfcf]), {
    plainRoof: true,
  });
  // roll-up loading doors with a little canopy on the yard side
  const tg = gbAt('trim', x0, z0),
    dz = z0 + 30;
  for (let x = x0 + 8; x + 5 < x1 - 5; x += 12) {
    tg.face([x, CURB, dz + 0.05], [4.5, 0, 0], [0, 4.6, 0], 0, 0, 1, 1, col3(0x7c858c));
    for (let k = 0; k < 8; k++)
      tg.face([x, CURB + 0.3 + k * 0.55, dz + 0.07], [4.5, 0, 0], [0, 0.05, 0], 0, 0, 1, 1, col3(0x5b6268));
    tg.box(x - 0.5, CURB + 4.9, dz, x + 5, CURB + 5.1, dz + 1.6, col3(0x9aa3a9), 2, 2, { bottom: true });
  }
  const cc = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910, 0x7d3c98, 0x566573];
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 4; k++) {
      if (wrng() < 0.25) continue;
      const cx = x0 + 6 + k * 15,
        cz = z0 + 40 + r * 8,
        st = randiW(1, 3);
      W_containers(cx, cz, st, cc);
    }
  // chain-link fence round the yard with a gate on the south side: the fabric hangs from a top rail on round
  // galvanised posts, a line post at most every 3 m and a heavier capped terminal post at each end and either
  // side of the gate (on Low the fabric is the plain railing, so no extra draw)
  const lo = SET.quality === 'low',
    fg = gbAt(lo ? 'rail' : 'chain', x0, z0),
    fc = lo ? col3(0xa7adb2) : WHITE,
    fh = 2.2,
    gx = (x0 + x1) / 2,
    seg = lo ? 4 : 6,
    steel = col3(0x80888d),
    M = new THREE.Matrix4(),
    lineG = new THREE.CylinderGeometry(0.03, 0.03, fh + 0.02, seg, 1, true).translate(0, (fh + 0.02) / 2, 0),
    endG = mergeGeos([
      new THREE.CylinderGeometry(0.037, 0.037, fh + 0.08, seg, 1, true).translate(0, (fh + 0.08) / 2, 0),
      new THREE.SphereGeometry(0.043, seg, 2, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, fh + 0.08, 0),
    ]);
  const run = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az),
      alongX = Math.abs(bx - ax) > Math.abs(bz - az),
      n = Math.ceil(L / 3);
    fg.face(
      [ax, CURB + 0.05, az],
      [bx - ax, 0, bz - az],
      [0, fh - 0.05, 0],
      0,
      0,
      lo ? L / 0.6 : L / 0.48,
      lo ? 1 : (fh - 0.05) / 0.48,
      fc,
    );
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n,
        z = az + ((bz - az) * k) / n;
      W_bake(k === 0 || k === n ? endG : lineG, 'trim', x, z, M.makeTranslation(x, CURB, z), steel);
    }
    const rail = new THREE.CylinderGeometry(0.021, 0.021, L, seg, 1, true);
    if (alongX) rail.rotateZ(Math.PI / 2);
    else rail.rotateX(Math.PI / 2);
    W_bake(rail, 'trim', ax, az, M.makeTranslation((ax + bx) / 2, CURB + fh, (az + bz) / 2), steel);
    rail.dispose();
  };
  run(x0 + 1, z0 + 32, x0 + 1, z1 - 1);
  run(x1 - 1, z0 + 32, x1 - 1, z1 - 1);
  run(x0 + 1, z1 - 1, gx - 6, z1 - 1);
  run(gx + 6, z1 - 1, x1 - 1, z1 - 1);
  lineG.dispose();
  endG.dispose();
  addCol({ x0: x0 + 0.9, x1: x0 + 1.1, z0: z0 + 32, z1: z1 - 1, y1: CURB + fh, noCam: true });
  addCol({ x0: x1 - 1.1, x1: x1 - 0.9, z0: z0 + 32, z1: z1 - 1, y1: CURB + fh, noCam: true });
  addCol({ x0: x0 + 1, x1: gx - 6, z0: z1 - 1.1, z1: z1 - 0.9, y1: CURB + fh, noCam: true });
  addCol({ x0: gx + 6, x1: x1 - 1, z0: z1 - 1.1, z1: z1 - 0.9, y1: CURB + fh, noCam: true });
}
/* a stack of shipping containers, 12 m x 2.45 m, st high */
function W_containers(cx, cz, st, cc, base, alongZ) {
  const y0 = base === undefined ? CURB : base,
    g = gbAt('container', cx, cz);
  const x1 = alongZ ? cx + 2.45 : cx + 12,
    z1 = alongZ ? cz + 12 : cz + 2.45;
  for (let s = 0; s < st; s++)
    g.box(cx, y0 + s * 2.6, cz, x1, y0 + (s + 1) * 2.6 - 0.05, z1, col3(wpick(cc)), 2.4, 2.6);
  addCol({ x0: cx, x1, z0: cz, z1, y1: y0 + st * 2.6 });
}
function randiW(a, b) {
  return Math.floor(wr(a, b + 1));
}
/* ---- Palm Petrol, the corner filling station by Harbor View (block 10,8) ----
   The block is generated as it always was but into a throwaway (its geometry, colliders and props discarded, see
   W_sinkOn), so every random draw after it lands where it did and the rest of the city is unchanged; then the
   station is built in its place. A real American corner station: an asphalt lot; a concrete forecourt under a flat
   canopy on columns, LED panels beneath; eight dispensers on four islands with bollards (the pumps themselves are
   GAS_build's, in weapons.js, since they can blow up); the store with its glass front, entrance canopy and sign,
   the ice chest and propane cage; a drive-through car wash; an air stand; a price pylon on the corner; parking
   bays before the store and hedges along the back */
const GAS_BLOCK = { i: 10, j: 8 };
let W_SINK = null;
const W_SINK_ARR = () => [PARKED, TREES, PALMS, SIGNS, HELIPADS, LAMPS, RAMPS, W_TANKS, W_MASTS];
function W_sinkOn() {
  W_SINK = { geo: new Map(), n: W_SINK_ARR().map((a) => a.length) };
}
function W_sinkOff() {
  const n = W_SINK.n;
  W_SINK = null;
  // the rooftop tanks and aerials each take a draw when they are set up, so those stay, sunk out of sight
  W_SINK_ARR().forEach((a, k) => {
    if (a === W_TANKS || a === W_MASTS) for (let q = n[k]; q < a.length; q++) a[q].y = -500;
    else a.length = n[k];
  });
  W_gasStation();
}
function W_gasStation() {
  const r = blockRect(GAS_BLOCK.i, GAS_BLOCK.j),
    X0 = r.x0 + SWK,
    X1 = r.x1 - SWK,
    Z0 = r.z0 + SWK,
    Z1 = r.z1 - SWK,
    G = CURB,
    cx = (X0 + X1) / 2,
    cz = (Z0 + Z1) / 2;
  const tr = gbAt('trim', cx, cz),
    green = col3(0x0f6b3a),
    yellow = col3(0xf2c21b),
    white = col3(0xf3f4f2),
    grey = col3(0x8d9196),
    dark = col3(0x24272b),
    blue = col3(0x2b6fd0);
  // the lot, and the concrete forecourt (pale slabs, as a real one is, so spilt fuel does not eat it)
  gbAt('lot', cx, cz).face(
    [X0, G + 0.02, Z1],
    [X1 - X0, 0, 0],
    [0, 0, Z0 - Z1],
    X0 / 8,
    -Z1 / 8,
    X1 / 8,
    -Z0 / 8,
    WHITE,
  );
  const cX0 = X1 - 35,
    cX1 = X1 - 7,
    cZ0 = Z1 - 29,
    cZ1 = Z1 - 9;
  gbAt('path', cx, cz).face(
    [cX0 - 3, G + 0.035, cZ1 + 4],
    [cX1 - cX0 + 6, 0, 0],
    [0, 0, cZ0 - cZ1 - 8],
    cX0 / 8,
    -cZ1 / 8,
    cX1 / 8,
    -cZ0 / 8,
    WHITE,
  );
  // the islands: four across, two rows; a dispenser on each (GAS_build), bollards at the ends
  const pumps = [],
    rows = [cZ0 + 5.6, cZ1 - 5.6];
  for (let k = 0; k < 4; k++)
    for (const rz of rows) {
      const ix = cX0 + 3.5 + k * 7;
      tr.box(ix - 0.65, G + 0.03, rz - 2.4, ix + 0.65, G + 0.2, rz + 2.4, col3(0xcfcac0));
      for (const e of [-1, 1]) {
        tr.box(ix - 0.65, G + 0.03, rz + e * 2.4 - 0.25, ix + 0.65, G + 0.21, rz + e * 2.4 + 0.25, yellow);
        for (const sx of [-0.38, 0.38]) {
          tr.box(
            ix + sx - 0.1,
            G + 0.2,
            rz + e * 2.15 - 0.1,
            ix + sx + 0.1,
            G + 1.15,
            rz + e * 2.15 + 0.1,
            yellow,
          );
          tr.box(
            ix + sx - 0.105,
            G + 0.8,
            rz + e * 2.15 - 0.105,
            ix + sx + 0.105,
            G + 0.9,
            rz + e * 2.15 + 0.105,
            dark,
          );
        }
      }
      // a squeegee bucket and paper-towel stand at one end
      tr.box(ix - 0.2, G + 0.2, rz - 1.75, ix + 0.2, G + 1.0, rz - 1.45, col3(0x1f5c3a));
      pumps.push({ x: ix, z: rz });
    }
  GAS_build(pumps);
  // the canopy: columns at the islands' ends, a deep fascia in the brand's colours, LED panels beneath
  for (let k = 0; k < 4; k++)
    for (const cz2 of [rows[0] - 1.6, rows[1] + 1.6]) {
      const ix = cX0 + 3.5 + k * 7;
      tr.box(ix - 0.25, G + 0.2, cz2 - 0.25, ix + 0.25, G + 5.0, cz2 + 0.25, white);
      tr.box(ix - 0.27, G + 0.2, cz2 - 0.27, ix + 0.27, G + 1.3, cz2 + 0.27, green);
      addCol({ cx: ix, cz: cz2, r: 0.3, y1: G + 5.0, noCam: true });
    }
  tr.box(cX0, G + 5.0, cZ0, cX1, G + 5.95, cZ1, white, 4, 4, { bottom: true });
  for (const [a0, b0, a1, b1] of [
    [cX0 - 0.03, cZ1, cX1 + 0.03, cZ1 + 0.03],
    [cX0 - 0.03, cZ0 - 0.03, cX1 + 0.03, cZ0],
    [cX0 - 0.03, cZ0, cX0, cZ1],
    [cX1, cZ0, cX1 + 0.03, cZ1],
  ]) {
    tr.box(a0, G + 5.32, b0, a1, G + 5.7, b1, green);
    tr.box(a0, G + 5.2, b0, a1, G + 5.28, b1, yellow);
  }
  addCol({ x0: cX0, x1: cX1, z0: cZ0, z1: cZ1, y0: G + 5.0, y1: G + 5.95 });
  // the soffit: white panels, always lit by the panels set in it (shaded, the ground's bounce turned it tan)
  const SOF = new GB();
  SOF.face([cX0, G + 4.985, cZ0], [cX1 - cX0, 0, 0], [0, 0, cZ1 - cZ0], 0, 0, 1, 1, WHITE);
  WORLD.add(new THREE.Mesh(SOF.geometry(), new THREE.MeshBasicMaterial({ color: 0xd3d6da })));
  const LED = new GB();
  for (let x = cX0 + 2; x < cX1 - 1; x += 3.5)
    for (let z = cZ0 + 2; z < cZ1 - 1; z += 3.5)
      LED.box(x - 0.45, G + 4.95, z - 0.45, x + 0.45, G + 4.98, z + 0.45, WHITE, 4, 4, {
        bottom: true,
        top: false,
      });
  const ledM = new THREE.MeshStandardMaterial({
    color: 0xf2f4f6,
    emissive: 0xffffff,
    emissiveIntensity: 0.06,
    roughness: 0.4,
  });
  NIGHT.signs.push(ledM);
  WORLD.add(new THREE.Mesh(LED.geometry(), ledM));
  // the light it throws on the forecourt at night (GAS_update sets how strong)
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(cX1 - cX0 + 10, cZ1 - cZ0 + 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: TX.pool,
      color: 0xfff4e4,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.position.set((cX0 + cX1) / 2, G + 0.06, (cZ0 + cZ1) / 2);
  pool.renderOrder = 1;
  WORLD.add(pool);
  GAS.glow = pool;
  SIGNS.push({
    x: (cX0 + cX1) / 2,
    y: G + 5.5,
    z: cZ1 + 0.06,
    w: 6,
    text: 'PALM PETROL',
    type: 'gas',
    rot: 0,
  });
  SIGNS.push({
    x: cX1 + 0.06,
    y: G + 5.5,
    z: (cZ0 + cZ1) / 2,
    w: 6,
    text: 'PALM PETROL',
    type: 'gas',
    rot: Math.PI / 2,
  });
  // the store, its glass front facing the forecourt
  const sx0 = X0 + 6,
    sx1 = X0 + 32,
    sz0 = Z0 + 5,
    sz1 = Z0 + 20;
  tr.box(sx0, G, sz0, sx1, G + 4.3, sz1, col3(0xe8dfcd), 4, 4, {
    topGB: gbAt('roof', cx, cz),
    topCol: col3(0x8e9296),
  });
  addCol({ x0: sx0, x1: sx1, z0: sz0, z1: sz1, y1: G + 5.0 });
  tr.box(sx0 - 0.05, G + 4.3, sz1 - 0.3, sx1 + 0.05, G + 5.0, sz1 + 0.08, green);
  tr.box(sx0 - 0.05, G + 4.22, sz1, sx1 + 0.05, G + 4.3, sz1 + 0.1, yellow);
  tr.box(sx0 + 1.2, G, sz1, sx1 - 1.2, G + 0.45, sz1 + 0.05, grey);
  const GL = new GB(),
    gx0 = sx0 + 1.2,
    gx1 = sx1 - 1.2;
  GL.box(gx0, G + 0.45, sz1, gx1, G + 3.4, sz1 + 0.03, WHITE, 4, 4);
  const glassM = new THREE.MeshStandardMaterial({
    color: 0x22313b,
    emissive: 0xfff0d2,
    emissiveIntensity: 0.06,
    roughness: 0.12,
    metalness: 0.35,
  });
  NIGHT.signs.push(glassM);
  WORLD.add(new THREE.Mesh(GL.geometry(), glassM));
  for (let x = gx0; x <= gx1 + 0.01; x += (gx1 - gx0) / 8)
    tr.box(x - 0.06, G + 0.45, sz1, x + 0.06, G + 3.4, sz1 + 0.07, white);
  tr.box(gx0, G + 3.4, sz1, gx1, G + 3.52, sz1 + 0.07, white);
  // the entrance: double doors (the middle bay) under a small canopy
  const dx = (sx0 + sx1) / 2;
  tr.box(dx - 1.1, G + 0.02, sz1 + 0.04, dx + 1.1, G + 2.4, sz1 + 0.09, col3(0x3b4148));
  tr.box(dx - 0.04, G + 0.02, sz1 + 0.09, dx + 0.04, G + 2.4, sz1 + 0.11, white);
  tr.box(dx - 2.2, G + 3.45, sz1, dx + 2.2, G + 3.65, sz1 + 1.6, green, 4, 4, { bottom: true });
  SIGNS.push({ x: dx, y: G + 4.65, z: sz1 + 0.1, w: 6.4, text: 'PALM MART', type: 'gas', rot: 0 });
  // the ice chest and the propane cage by the door
  tr.box(sx1 - 4.2, G, sz1 + 0.3, sx1 - 2.3, G + 1.25, sz1 + 1.1, white);
  tr.box(sx1 - 4.21, G + 0.92, sz1 + 0.29, sx1 - 2.29, G + 1.12, sz1 + 1.11, blue);
  addCol({ x0: sx1 - 4.2, x1: sx1 - 2.3, z0: sz1 + 0.3, z1: sz1 + 1.1, y1: G + 1.25, noCam: true });
  tr.box(sx0 + 1.4, G, sz1 + 0.3, sx0 + 3.2, G + 1.7, sz1 + 1.1, col3(0x6c777c));
  for (let k = 0; k < 4; k++)
    tr.box(sx0 + 1.55 + k * 0.42, G + 0.1, sz1 + 0.55, sx0 + 1.85 + k * 0.42, G + 1.0, sz1 + 0.85, white);
  addCol({ x0: sx0 + 1.4, x1: sx0 + 3.2, z0: sz1 + 0.3, z1: sz1 + 1.1, y1: G + 1.7, noCam: true });
  // parking bays before the store
  const mk = gbAt('marks', cx, cz),
    wm = col3(0xeeeeee);
  for (let x = sx0 + 1; x <= sx1 - 1; x += 3)
    mk.face([x, G + 0.04, sz1 + 9], [0.12, 0, 0], [0, 0, -5], 0, 0, 1, 1, wm);
  for (const k of [1, 4, 6]) PARKED.push({ x: sx0 + 2.5 + k * 3, z: sz1 + 6.5, h: Math.PI, kind: 'car' });
  // two cars filling up
  PARKED.push({ x: cX0 + 3.5 + 1.95, z: rows[1], h: 0, kind: 'car' });
  PARKED.push({ x: cX0 + 17.5 - 1.95, z: rows[0], h: Math.PI, kind: 'car' });
  // the car wash, drive-through, in the far corner: two walls and a roof, brushes inside
  const wx0 = X1 - 11,
    wx1 = X1 - 3,
    wz0 = Z0 + 3,
    wz1 = Z0 + 23;
  for (const [a0, a1] of [
    [wx0, wx0 + 0.4],
    [wx1 - 0.4, wx1],
  ]) {
    tr.box(a0, G, wz0, a1, G + 4.6, wz1, white);
    tr.box(a0 - 0.02, G + 2.9, wz0, a1 + 0.02, G + 3.4, wz1, blue);
    addCol({ x0: a0, x1: a1, z0: wz0, z1: wz1, y1: G + 4.6 });
  }
  tr.box(wx0, G + 4.6, wz0, wx1, G + 5.0, wz1, white, 4, 4, {
    topGB: gbAt('roof', cx, cz),
    topCol: col3(0x9a9ea2),
  });
  tr.box(wx0, G + 4.0, wz0, wx1, G + 4.6, wz1, col3(0x3a3f45), 4, 4, {
    bottom: true,
    top: false,
    noSides: true,
  });
  tr.box(wx0, G + 3.9, wz1 - 0.3, wx1, G + 4.6, wz1 + 0.02, blue);
  tr.box(wx0, G + 3.9, wz0 - 0.02, wx1, G + 4.6, wz0 + 0.3, blue);
  addCol({ x0: wx0, x1: wx1, z0: wz0, z1: wz1, y0: G + 3.9, y1: G + 5.0 });
  // the two gantries the brushes hang from (the brushes themselves turn: places.js CW)
  for (const z of [wz0 + 7, wz0 + 12]) {
    tr.box(wx0 + 0.4, G + 3.2, z - 0.2, wx1 - 0.4, G + 3.5, z + 0.2, col3(0x9aa3ab));
    // the spray arch's pipes down the walls
    for (const x of [wx0 + 0.45, wx1 - 0.55])
      tr.box(x, G + 0.3, z - 2.6, x + 0.1, G + 3.2, z - 2.5, col3(0x9aa3ab));
  }
  SIGNS.push({
    x: (wx0 + wx1) / 2,
    y: G + 4.25,
    z: wz1 + 0.06,
    w: 4.6,
    text: 'CAR WASH',
    type: 'wash',
    rot: 0,
  });
  // the air and vacuum stand
  tr.box(wx0 - 2.8, G, wz1 - 2.4, wx0 - 2.2, G + 1.4, wz1 - 1.9, blue);
  tr.box(wx0 - 2.6, G + 1.4, wz1 - 2.3, wx0 - 2.4, G + 2.6, wz1 - 2.0, grey);
  addCol({ cx: wx0 - 2.5, cz: wz1 - 2.15, r: 0.4, y1: G + 1.4, noCam: true });
  // the price pylon on the corner
  const px = X1 - 2.4,
    pz = Z1 - 2.2;
  for (const sx of [-1.5, 1.5])
    tr.box(px + sx - 0.22, G, pz - 0.22, px + sx + 0.22, G + 4.5, pz + 0.22, col3(0xcfc8b8));
  tr.box(px - 1.95, G + 4.5, pz - 0.3, px + 1.95, G + 7.8, pz + 0.3, dark);
  tr.box(px - 2.0, G + 7.8, pz - 0.33, px + 2.0, G + 8.0, pz + 0.33, green);
  addCol({ x0: px - 2, x1: px + 2, z0: pz - 0.35, z1: pz + 0.35, y1: G + 8, noCam: true });
  SIGNS.push({ x: px, y: G + 7.2, z: pz + 0.31, w: 3.7, text: 'PALM PETROL', type: 'gas', rot: 0 });
  SIGNS.push({ x: px, y: G + 6.15, z: pz + 0.31, w: 3.7, text: 'REGULAR 3.49', type: 'price', rot: 0 });
  SIGNS.push({ x: px, y: G + 5.15, z: pz + 0.31, w: 3.7, text: 'DIESEL 4.19', type: 'price', rot: 0 });
  // hedges along the back and the west side
  const hg = gbAt('hedge', cx, cz);
  hg.box(X0, G, Z0, X1 - 12, G + 1.0, Z0 + 0.9, WHITE, 2, 2);
  hg.box(X0, G, Z0 + 0.9, X0 + 0.9, G + 1.0, Z1 - 4, WHITE, 2, 2);
  // (they had no colliders, as the houses' hedges do: you walked and drove through them)
  addCol({ x0: X0, x1: X1 - 12, z0: Z0, z1: Z0 + 0.9, y1: G + 1.0, noCam: true });
  addCol({ x0: X0, x1: X0 + 0.9, z0: Z0 + 0.9, z1: Z1 - 4, y1: G + 1.0, noCam: true });
  // the pavements before the driveways kept clear (no tree, bench or bin in the way in)
  W_CLEAR.push({ x0: cX0 - 5, x1: X1 + SWK + 1, z0: Z1 - 1, z1: Z1 + SWK + 1 });
  W_CLEAR.push({ x0: X1 - 1, x1: X1 + SWK + 1, z0: cZ0 - 4, z1: Z1 + SWK + 1 });
  PLACE.gas.door = { x: dx, z: sz1 + 2 };
  PLACE.gas.road = { x: (cX0 + cX1) / 2, z: Z1 + SWK + 5 };
}

/* Fire Station 1, on the back street behind Police HQ (in the police block's empty back strip, so the city round
   it is unchanged). A two-storey brick firehouse on the classic American plan: three tall apparatus bays between
   brick piers on stone plinths under a limestone header with the station's name, the officers' wing with its
   door and windows to one side, a row of windows above, a stone string course and coping, and the hose-drying
   tower at the end. Two bays stand open with an engine in each, nose to the street; the third's sectional door
   is down. A concrete apron runs out to the pavement. x1, z1: the block's inner east and south edges */
function W_fireStation(x1, z1) {
  const G = CURB,
    E = x1 - 8,
    F = z1 - 5,
    B = F - 13.5,
    W0 = E - 25,
    HB = 5.6, // the bays' storey
    UP = 3.7, // the storey above
    OPEN = 4.3; // the bay doors' height
  const brick = col3(0x9a4936),
    brick2 = col3(0x8c4232),
    stone = col3(0xe6dece),
    dark = col3(0x33363b),
    glass = col3(0x26313a),
    hall = col3(0xcfd3d6),
    door = col3(0xf2f2ee),
    tr = gbAt('trim', E, F),
    ap = gbAt('drive', E, F);
  // the storey above: brick with its windows (the city's brick facade), the flat roof
  gbAt('brick', E, F).box(W0, G + HB, B, E, G + HB + UP, F, WHITE, 12, 10.5, {
    topGB: gbAt('roof', E, F),
    topCol: W_roofCol(W0, B),
  });
  addCol({ x0: W0, x1: E, z0: B, z1: F, y0: G + HB, y1: G + HB + UP });
  // coping round the parapet, and the string course between the storeys
  for (const [a0, b0, a1, b1] of [
    [W0 - 0.1, B - 0.1, E + 0.1, B + 0.25],
    [W0 - 0.1, F - 0.25, E + 0.1, F + 0.1],
    [W0 - 0.1, B, W0 + 0.25, F],
    [E - 0.25, B, E + 0.1, F],
  ])
    tr.box(a0, G + HB + UP, b0, a1, G + HB + UP + 0.55, b1, stone);
  tr.box(W0 - 0.06, G + HB - 0.05, F - 0.3, E + 0.06, G + HB + 0.22, F + 0.1, stone, 4, 4, { bottom: true });
  // the officers' wing: brick, a panelled door in a stone surround, two windows with stone sills
  const wx = W0 + 7;
  tr.box(W0, G, B, wx, G + HB, F, brick);
  addCol({ x0: W0, x1: wx, z0: B, z1: F, y1: G + HB });
  tr.box(W0 + 0.9, G, F, W0 + 2.5, G + 2.75, F + 0.08, stone);
  tr.box(W0 + 1.1, G, F + 0.08, W0 + 2.3, G + 2.5, F + 0.1, col3(0x7a1a1e));
  tr.box(W0 + 1.25, G + 1.5, F + 0.1, W0 + 2.15, G + 2.3, F + 0.11, glass);
  for (const x of [W0 + 3.4, W0 + 5.3]) {
    tr.box(x, G + 1.1, F, x + 1.3, G + 3.4, F + 0.03, glass);
    tr.box(x - 0.12, G + 0.98, F, x + 1.42, G + 1.1, F + 0.14, stone);
    tr.box(x - 0.12, G + 3.4, F, x + 1.42, G + 3.6, F + 0.06, stone);
  }
  // the apparatus floor: a hall behind the bay openings
  tr.box(wx, G, B, E, G + HB, B + 0.4, hall);
  tr.box(E - 0.4, G, B, E, G + HB, F - 0.6, brick);
  tr.box(wx, G + HB - 0.3, B, E, G + HB, F - 0.6, col3(0x9ea3a8), 4, 4, { bottom: true, top: false });
  ap.face(
    [wx, G + 0.012, F - 0.6],
    [E - wx, 0, 0],
    [0, 0, B - F + 0.6],
    wx / 8,
    -F / 8,
    E / 8,
    -B / 8,
    WHITE,
  );
  addCol({ x0: wx, x1: E, z0: B, z1: B + 0.4, y1: G + HB });
  addCol({ x0: E - 0.4, x1: E, z0: B, z1: F, y1: G + HB });
  // the front: four brick piers on stone plinths, the limestone header over the openings
  const piers = [wx, wx + 5.6, wx + 11.2, wx + 16.8],
    pw = 1.2;
  for (const [k, x] of piers.entries()) {
    const xa = k === 3 ? E - pw : x;
    tr.box(xa, G, F - 0.6, xa + pw, G + OPEN, F + 0.12, k % 2 ? brick2 : brick);
    tr.box(xa - 0.06, G, F - 0.66, xa + pw + 0.06, G + 0.55, F + 0.18, stone);
    tr.box(xa - 0.06, G + OPEN - 0.3, F - 0.66, xa + pw + 0.06, G + OPEN, F + 0.18, stone);
    addCol({ x0: xa, x1: xa + pw, z0: F - 0.6, z1: F + 0.12, y1: G + HB });
  }
  tr.box(wx, G + OPEN, F - 0.6, E, G + HB - 0.05, F + 0.06, stone);
  // the bays: an engine in each of the two open ones (rolled-up doors in their boxes overhead), the third shut
  const bays = [wx + pw, wx + pw + 5.6, wx + pw + 11.2],
    bw = 4.4;
  for (const [k, x] of bays.entries()) {
    if (k < 2) {
      tr.box(x, G + OPEN - 0.3, F - 1.0, x + bw, G + OPEN, F - 0.6, dark);
      PARKED.push({ x: x + bw / 2, z: F - 4.7, h: 0, kind: 'car', model: 'firetruck' });
      continue;
    }
    tr.box(x, G, F - 0.66, x + bw, G + OPEN, F - 0.6, door);
    for (let r = 1; r < 6; r++)
      tr.box(x, G + r * 0.72, F - 0.6, x + bw, G + r * 0.72 + 0.035, F - 0.59, dark);
    for (let c = 0; c < 4; c++)
      tr.box(x + 0.2 + c * 1.02, G + 2.95, F - 0.6, x + 1.04 + c * 1.02, G + 3.45, F - 0.585, glass);
    addCol({ x0: x, x1: x + bw, z0: F - 0.66, z1: F - 0.6, y1: G + OPEN });
  }
  // the apron, out to the pavement
  ap.face([wx, G + 0.012, z1], [E - wx, 0, 0], [0, 0, F - z1], wx / 8, -z1 / 8, E / 8, -F / 8, WHITE);
  SIGNS.push({
    x: wx + 9,
    y: G + OPEN + 0.62,
    z: F + 0.1,
    w: 4.6,
    text: 'FIRE STATION 1',
    type: 'fire',
    rot: 0,
  });
  // the hose tower, tall and narrow at the west end, with slit windows and a stone cap
  const tx0 = W0 - 4.6,
    TH = G + 15.5;
  tr.box(tx0, G, B, W0, TH, B + 4.6, brick);
  tr.box(tx0 - 0.12, TH, B - 0.12, W0 + 0.12, TH + 0.5, B + 4.72, stone);
  for (const y of [G + 3.2, G + 7.2, G + 11.2])
    tr.box(tx0 + 1.95, y, B + 4.6, tx0 + 2.65, y + 2.2, B + 4.63, glass);
  addCol({ x0: tx0, x1: W0, z0: B, z1: B + 4.6, y1: TH + 0.5 });
  PLACE.fire.door = { x: wx + 9, z: F + 2 };
  W_CLEAR.push({ x0: wx - 0.6, x1: E + 0.6, z0: F, z1: z1 + 6 });
  PLACE.fire.road = { x: wx + 9, z: z1 + 6 };
}
function wholeBlock(p, x0, z0, x1, z1, r) {
  const cx = (x0 + x1) / 2;
  p.door = { x: cx, z: r.z0 + 2 };
  p.face = Math.PI;
  p.road = { x: cx, z: RZ[p.j] + 5.25 };
  if (p.type === 'cars') {
    // glass showroom with a lot of cars out front
    building(x0 + 4, z0 + 20, x1 - 4, z1 - 4, 10, 'glass', 0xffffff, { store: false });
    SIGNS.push({ x: cx, y: CURB + 7.5, z: z0 + 19.94, w: 22, text: p.name, type: p.type, rot: Math.PI });
    p.door = { x: cx, z: z0 + 17.5 };
    p.display = [];
    for (let k = 0; k < 5; k++) p.display.push({ x: x0 + 8 + k * 12.5, z: z0 + 9, h: Math.PI * 0.85 });
  } else if (p.type === 'hospital') {
    building(x0 + 4, z0 + 8, x1 - 4, z1 - 4, 34, 'office', 0xffffff, { store: false });
    SIGNS.push({ x: cx, y: CURB + 30, z: z0 + 7.94, w: 26, text: 'HOSPITAL', type: p.type, rot: Math.PI });
    p.door = { x: cx, z: z0 + 5.5 };
    HELIPADS.push({ x: cx, z: (z0 + z1) / 2 + 2, y: CURB + 34 });
    // two ambulances on stand-by in the forecourt, either side of the entrance (no draw on the world's dice)
    for (const sx of [-1, 1])
      PARKED.push({ x: cx + sx * 15, z: z0 + 4.2, h: Math.PI / 2, kind: 'car', model: 'ambulance' });
  } else if (p.type === 'police') {
    building(x0 + 4, z0 + 10, x1 - 4, z1 - 20, 16, 'brick', 0xd9dde2, { store: false });
    SIGNS.push({ x: cx, y: CURB + 12.5, z: z0 + 9.94, w: 22, text: 'POLICE', type: p.type, rot: Math.PI });
    p.door = { x: cx, z: z0 + 7.5 };
    W_fireStation(x1, z1);
  } else if (p.type === 'bank') {
    tower(x0 + 6, z0 + 10, x1 - 6, z1 - 6, 120, 'glass', 0xf2e6d8, true);
    SIGNS.push({
      x: cx,
      y: CURB + 7,
      z: z0 + 9.94,
      w: 24,
      text: 'PALMORA SAVINGS',
      type: p.type,
      rot: Math.PI,
    });
    p.door = { x: cx, z: z0 + 7.5 };
  } else if (p.type === 'home') {
    // penthouse tower with a helipad on top
    const top = building(x0 + 8, z0 + 8, x1 - 8, z1 - 8, 150, 'glass', 0xe4e8ec, {
      store: true,
      plainRoof: true,
      noBoards: true,
    });
    p.door = { x: cx, z: z0 + 5.5 };
    p.pad = { x: cx, z: (z0 + z1) / 2, y: top };
    HELIPADS.push(p.pad);
    SIGNS.push({
      x: cx,
      y: CURB + 5.6,
      z: z0 + 7.94,
      w: 18,
      text: 'SKYLINE TOWER',
      type: 'home',
      rot: Math.PI,
    });
  }
}

function buildGroundAndRoads() {
  // city base: asphalt everywhere, blocks sit on top
  const ag = new GB();
  ag.box(CITY.x0, -3, CITY.z0, CITY.x1, 0, CITY.z1, WHITE, 20, 20);
  const am = new THREE.Mesh(ag.geometry(), WMAT.asphalt);
  am.receiveShadow = true;
  WORLD.add(am);
  // land around the city and the beaches
  const lg = new GB(),
    sg = new GB();
  lg.box(LAND.x0, -3, LAND.z0, CITY.x0, 0, LAND.z1, WHITE, 8, 8);
  lg.box(CITY.x0, -3, LAND.z0, CITY.x1, 0, CITY.z0, WHITE, 8, 8);
  sg.box(CITY.x1, -3, LAND.z0, LAND.x1, 0, LAND.z1, WHITE, 8, 8);
  sg.box(CITY.x0, -3, CITY.z1, CITY.x1, 0, LAND.z1, WHITE, 8, 8);
  GRS_learn('grass', lg);
  const lm = new THREE.Mesh(lg.geometry(), WMAT.grass),
    sm = new THREE.Mesh(sg.geometry(), WMAT.sand);
  lm.receiveShadow = sm.receiveShadow = true;
  WORLD.add(lm, sm);
  // island
  const ig = new THREE.CylinderGeometry(ISLAND.r, ISLAND.r + 14, 4, 48);
  const uv = ig.attributes.uv,
    pos = ig.attributes.position;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / 8, pos.getZ(k) / 8);
  const im = new THREE.Mesh(ig, WMAT.sand);
  im.position.set(ISLAND.x, -2, ISLAND.z);
  im.receiveShadow = true;
  WORLD.add(im);
  // boardwalk along the beach
  const bw = gbAt('sidewalk', CITY.x1, 0);
  bw.box(CITY.x1, -0.5, CITY.z0, CITY.x1 + 6, CURB, CITY.z1, WHITE, 4, 4, { topGB: bw });
  // lane markings
  const mg = new GB(),
    W = col3(0xeeeeee),
    Y = col3(0xe8b923),
    y = 0.012;
  const stripe = (ax, az, bx, bz, wdt, c) => {
    // a flat strip from a to b
    const dx = bx - ax,
      dz = bz - az,
      l = Math.hypot(dx, dz),
      px = (-dz / l) * wdt * 0.5,
      pz = (dx / l) * wdt * 0.5;
    mg.face([ax - px, y, az - pz], [2 * px, 0, 2 * pz], [dx, 0, dz], 0, 0, 1, 1, c); // normal points up
  };
  const segMarks = (ax, az, bx, bz) => {
    // a,b: ends of a road segment between intersections (centre line)
    const dx = bx - ax,
      dz = bz - az,
      l = Math.hypot(dx, dz),
      ux = dx / l,
      uz = dz / l,
      px = -uz,
      pz = ux;
    for (const s of [-0.18, 0.18]) stripe(ax + px * s, az + pz * s, bx + px * s, bz + pz * s, 0.14, Y);
    for (const s of [-6.6, 6.6]) stripe(ax + px * s, az + pz * s, bx + px * s, bz + pz * s, 0.16, W);
    // a manhole in one of the lanes and storm drains in both gutters
    const mt = l * wr(0.25, 0.75),
      ms = wpick([-5.2, -1.75, 1.75, 5.2]);
    W_MANHOLES.push({ x: ax + ux * mt + px * ms, z: az + uz * mt + pz * ms });
    for (const s of [-6.85, 6.85])
      for (const t of [9, l - 10])
        stripe(
          ax + ux * t + px * s,
          az + uz * t + pz * s,
          ax + ux * (t + 0.9) + px * s,
          az + uz * (t + 0.9) + pz * s,
          0.3,
          W_DRAIN,
        );
    for (const s of [-3.5, 3.5])
      for (let t = 5; t < l - 8; t += 9)
        stripe(
          ax + ux * t + px * s,
          az + uz * t + pz * s,
          ax + ux * (t + 3.5) + px * s,
          az + uz * (t + 3.5) + pz * s,
          0.14,
          W,
        );
    // crosswalks and stop lines at both ends
    for (const end of [0, 1]) {
      const ox = end ? bx : ax,
        oz = end ? bz : az,
        dir = end ? -1 : 1;
      for (let s = -6.2; s <= 6.2; s += 1.1)
        stripe(ox + px * s, oz + pz * s, ox + px * s + ux * dir * 3, oz + pz * s + uz * dir * 3, 0.55, W);
      const sl = end ? 1 : -1;
      stripe(
        ox + ux * dir * 4.2,
        oz + uz * dir * 4.2,
        ox + ux * dir * 4.2 + px * 6.8 * sl,
        oz + uz * dir * 4.2 + pz * 6.8 * sl,
        0.45,
        W,
      ); // where the crossing meets each kerb, a yellow pad of truncated domes on the pavement, as at real
      // crossings, kept clear of the corner's signal post and of trees and street furniture
      for (const sd of [-1, 1]) {
        const s = sd * (HW + 0.6),
          cx = ox + ux * dir * 2.05 + px * s,
          cz = oz + uz * dir * 2.05 + pz * s,
          zn = zoneAt(cx, cz);
        if (!zn || MERGED[zn]) continue;
        W_TACTILE.push({ x: cx, z: cz, h: Math.atan2(-uz, ux) });
        for (const t of [1.6, 2.5]) W_occAdd(ox + ux * dir * t + px * s, oz + uz * dir * t + pz * s, 0.7);
      }
    }
  };
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ; j++) if (segH(i, j)) segMarks(RX[i] + HW, RZ[j], RX[i + 1] - HW, RZ[j]);
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ - 1; j++) if (segV(i, j)) segMarks(RX[i], RZ[j] + HW, RX[i], RZ[j + 1] - HW);
  const mm = new THREE.Mesh(mg.geometry(), WMAT.marks);
  mm.receiveShadow = true;
  WORLD.add(mm);
  // lamps along every road, both sides, and traffic lights at busy crossings
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ; j++)
      if (segH(i, j))
        for (let x = RX[i] + 18; x < RX[i + 1] - 12; x += 30) {
          LAMPS.push({ x, z: RZ[j] - HW - 0.6, r: 0 });
          LAMPS.push({ x: x + 15, z: RZ[j] + HW + 0.6, r: Math.PI });
        }
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ - 1; j++)
      if (segV(i, j))
        for (let z = RZ[j] + 18; z < RZ[j + 1] - 12; z += 30) {
          LAMPS.push({ x: RX[i] - HW - 0.6, z, r: Math.PI / 2 });
          LAMPS.push({ x: RX[i] + HW + 0.6, z: z + 15, r: -Math.PI / 2 });
        }
  for (const n of NODES) if (n && n.nb.length >= 3) LIGHTS_TL.push(n);
}

function buildAirport() {
  const ax0 = RX[0] + HW,
    ax1 = RX[5] - HW,
    az0 = RZ[13] + HW,
    az1 = RZ[16] - HW;
  const rg = new GB(),
    y = CURB + 0.01;
  const RWY = { x0: ax0 + 25, x1: ax1 - 25, z: 640, w: 34 };
  rg.face([RWY.x0, y, RWY.z + RWY.w / 2], [RWY.x1 - RWY.x0, 0, 0], [0, 0, -RWY.w], 0, 0, 1, 1, WHITE);
  const rgeo = rg.geometry();
  // rotate the uv so the dashes run along the runway
  const uv = rgeo.attributes.uv;
  for (let k = 0; k < uv.count; k++) {
    const u = uv.getX(k),
      v = uv.getY(k);
    uv.setXY(k, v, u * ((RWY.x1 - RWY.x0) / 40));
  }
  const rmat = new THREE.MeshStandardMaterial({
    map: TX.runway,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const rm = new THREE.Mesh(rgeo, rmat);
  rm.receiveShadow = true;
  WORLD.add(rm);
  const apron = gbAt('drive', ax0, az0);
  apron.face(
    [ax0 + 20, y, az0 + 70],
    [ax1 - ax0 - 40, 0, 0],
    [0, 0, -62],
    0,
    0,
    (ax1 - ax0 - 40) / 8,
    62 / 8,
    WHITE,
  );
  // the taxiways from the runway up to the apron: by the hangars at the west end, and at the east end, the
  // airliners' (airliner.js) way off the runway after landing and out to it to take off
  for (const tx of [ax0 + 60, ax1 - 60])
    apron.face(
      [tx, y, RWY.z - RWY.w / 2],
      [20, 0, 0],
      [0, 0, -(RWY.z - RWY.w / 2 - az0 - 70)],
      0,
      0,
      2,
      6,
      WHITE,
    );
  // terminal, tower, hangars
  building(ax0 + 120, az0 + 6, ax0 + 260, az0 + 34, 14, 'glass', 0xe4e8ec, { plainRoof: true });
  SIGNS.push({
    x: ax0 + 190,
    y: CURB + 11,
    z: az0 + 34.06,
    w: 30,
    text: 'PALMORA INTERNATIONAL',
    type: 'airport',
    rot: 0,
  });
  building(ax1 - 50, az0 + 8, ax1 - 40, az0 + 18, 38, 'office', 0xffffff, { plainRoof: true });
  gbAt('glass', ax1 - 50, az0).box(
    ax1 - 53,
    CURB + 38,
    az0 + 5,
    ax1 - 37,
    CURB + 44,
    az0 + 21,
    WHITE,
    12,
    10.5,
    { topGB: gbAt('roof', ax1, az0) },
  );
  for (let k = 0; k < 3; k++) {
    const hx = ax0 + 10 + k * 34;
    building(hx, az0 + 6, hx + 28, az0 + 36, 12, 'warehouse', [0xffffff, 0xdfe7ee, 0xf2e6d8][k], {
      plainRoof: true,
    });
  }
  const hp = PLACE.planes;
  hp.door = { x: ax0 + 24, z: az0 + 38.5 };
  hp.face = 0;
  hp.road = { x: ax0 + 70, z: RWY.z };
  hp.runway = { x: RWY.x0 + 20, z: RWY.z, h: Math.PI / 2 };
  hp.pad = { x: ax0 + 90, z: az0 + 52, y: CURB };
  SIGNS.push({
    x: ax0 + 24,
    y: CURB + 9,
    z: az0 + 36.06,
    w: 22,
    text: 'SKYLARK AVIATION',
    type: 'planes',
    rot: 0,
  });
  AIRPORT.rwy = RWY;
  // runway paint: threshold bars, aiming blocks and designators; a yellow taxi line; edge lights
  const am = gbAt('marks', RWY.x0, RWY.z),
    wc = col3(0xf2f2f2),
    yc = col3(0xe8b923),
    ym = y + 0.006;
  for (const end of [0, 1]) {
    const sx = end ? RWY.x1 - 6 : RWY.x0 + 6,
      dir = end ? -1 : 1;
    for (let k = 0; k < 6; k++)
      for (const side of [-1, 1]) {
        const zc = RWY.z + side * (2.4 + k * 2.4);
        am.face([Math.min(sx, sx + dir * 26), ym, zc + 0.8], [26, 0, 0], [0, 0, -1.6], 0, 0, 1, 1, wc);
      }
    const ax = sx + dir * 70;
    for (const side of [-1, 1])
      am.face(
        [Math.min(ax, ax + dir * 40), ym, RWY.z + side * 6.5 + 2.5],
        [40, 0, 0],
        [0, 0, -5],
        0,
        0,
        1,
        1,
        wc,
      );
  }
  am.face(
    [ax0 + 69.8, ym, RWY.z - RWY.w / 2],
    [0.4, 0, 0],
    [0, 0, -(RWY.z - RWY.w / 2 - az0 - 70) + 1],
    0,
    0,
    1,
    1,
    yc,
  );
  for (let x = RWY.x0 + 4; x <= RWY.x1 - 4; x += 30) {
    W_RWYLIGHTS.push({ x, z: RWY.z - RWY.w / 2 - 1 });
    W_RWYLIGHTS.push({ x, z: RWY.z + RWY.w / 2 + 1 });
  }
  W_papi(RWY);
  AIRPORT.rect = { x0: ax0, x1: ax1, z0: az0, z1: az1 };
  for (let k = 0; k < 14; k++)
    TREES.push({ x: wr(ax0 + 5, ax1 - 5), z: wr(az1 - 18, az1 - 4), s: wr(0.8, 1.4) });
}
const AIRPORT = {};
/* PAPI: the row of four lights beside a real runway's touchdown zone, on the pilot's left, that shows how you
   are doing on the approach. Each is aimed a little higher than the last and shows white seen from above its
   angle, red from below: two white and two red is on the glide path (4 degrees, as at a short field with
   obstacles before it), more white too high, more red too low. One at each end, for landing either way */
const PAPI_ANG = [4.5, 4.17, 3.83, 3.5].map((a) => (a * Math.PI) / 180);
function W_papi(RWY) {
  const units = [],
    parts = [];
  const lightG = new THREE.PlaneGeometry(1.6, 1.6);
  for (const dir of [1, -1]) {
    const x = (dir > 0 ? RWY.x0 : RWY.x1) + dir * 82,
      side = -dir; // the pilot's left: -z landing towards +x, +z landing towards -x
    for (let k = 0; k < 4; k++) {
      const z = RWY.z + side * (RWY.w / 2 + 6 + k * 6);
      units.push({ x, z, y: CURB + 0.75, dir, ang: PAPI_ANG[k], w: -1 });
      // (it had no collider: you walked through it) solid to someone on foot; frangible, as real ones are
      // built to be, to anything fast (the street furniture's 'lamp' rule)
      addCol({
        x0: x - 0.38,
        x1: x + 0.38,
        z0: z - 0.53,
        z1: z + 0.53,
        y1: CURB + 0.97,
        noCam: true,
        lamp: true,
      });
      // a squat box on two legs, its lenses facing the approach
      parts.push(
        new THREE.BoxGeometry(0.75, 0.5, 1.05).translate(x, CURB + 0.72, z),
        new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4).translate(x, CURB + 0.25, z - 0.35),
        new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4).translate(x, CURB + 0.25, z + 0.35),
      );
      for (const dz of [-0.25, 0.25])
        parts.push(
          new THREE.CircleGeometry(0.15, 8)
            .rotateY(-dir * (Math.PI / 2))
            .translate(x - dir * 0.38, CURB + 0.75, z + dz),
        );
    }
  }
  const box = new THREE.Mesh(mergeGeos(parts), mat(0x3a3f45));
  box.geometry.computeBoundingSphere();
  WORLD.add(box);
  // a solid core in the light's colour with a soft rim: it reads as red or white against grass in sunshine,
  // where an additive glow fades to nothing
  const tex = canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,1)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const glow = new THREE.InstancedMesh(
    lightG,
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
    units.length,
  );
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion();
  units.forEach((u, k) => {
    u.q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -u.dir * (Math.PI / 2)); // facing the approach
    u.p = new V3(u.x - u.dir * 0.45, u.y, u.z);
    u.sc = 0;
    glow.setColorAt(k, W_PAPI_RED);
  });
  // r149 culls an InstancedMesh by its one geometry's sphere: make that cover the runway and both rows
  lightG.boundingSphere = new THREE.Sphere(
    new V3((RWY.x0 + RWY.x1) / 2, CURB, RWY.z),
    (RWY.x1 - RWY.x0) / 2 + 60,
  );
  WORLD.add(glow);
  W_CULL.push(box, glow); // gone past the haze with the runway they stand beside
  AIRPORT.papi = { units, glow, m4: new THREE.Matrix4(), s: new V3() };
  updatePAPI(true);
}
const W_PAPI_RED = new THREE.Color(1, 0.08, 0.04),
  W_PAPI_WHITE = new THREE.Color(1, 0.97, 0.88),
  W_PAPI_C = new THREE.Color();
/* each frame: the colour each unit shows from where the pilot is (the camera when not flying), and its size: a
   real one is bright enough to pick out from miles away, so here it never shrinks below a few pixels */
function updatePAPI(force) {
  const P = AIRPORT.papi;
  if (!P) return;
  const v = PL.veh && PL.veh.kind === 'plane' ? PL.veh.pos : camera.position,
    c = camera.position;
  if (!force && d2(c.x, c.z, P.units[0].x, P.units[0].z) > 3000 * 3000) return;
  let col = false,
    mov = false;
  P.units.forEach((u, k) => {
    const sc = clamp(Math.hypot(c.x - u.x, c.y - u.y, c.z - u.z) / 140, 0.6, 2.4);
    if (force || Math.abs(sc - u.sc) > 0.03) {
      u.sc = sc;
      P.glow.setMatrixAt(k, P.m4.compose(u.p, u.q, P.s.setScalar(sc)));
      mov = true;
    }
    const ahead = (u.x - v.x) * u.dir; // how far out on this end's approach
    if (ahead <= 1) return;
    const a = Math.atan2(v.y - u.y, ahead);
    // a sharp change with a thin pink edge between, as the real lights have
    const w = clamp((a - u.ang) / 0.0035 + 0.5, 0, 1);
    if (Math.abs(w - u.w) < 0.02) return;
    u.w = w;
    W_PAPI_C.copy(W_PAPI_RED).lerp(W_PAPI_WHITE, w);
    P.glow.setColorAt(k, W_PAPI_C);
    col = true;
  });
  if (col) P.glow.instanceColor.needsUpdate = true;
  if (mov) P.glow.instanceMatrix.needsUpdate = true;
}
/* the runway's approach from the sea, over the coast and the road before it: kept clear as at a real airport, so
   no tree, palm or lamp post stands under the glide path for a plane landing (or taking off) to fly into. The
   world is laid out as before (the same random draws are taken); these are just not put up */
function W_inApproach(x, z) {
  const r = AIRPORT.rwy;
  return !!r && x < r.x0 && x > r.x0 - 170 && Math.abs(z - r.z) < r.w / 2 + 26;
}
// a stunt ramp's lane: the run-up, the ramp and where you come down. A palm 25 m past the beach ramp's lip
// stood right where a car is in mid-air, and a tree beside the west ramp's landing
function W_inRampLane(x, z) {
  for (const r of RAMPS) {
    const lx = x - r.x,
      lz = z - r.z,
      a = lx * r.dx + lz * r.dz,
      b = -lx * r.dz + lz * r.dx;
    if (a > -60 && a < r.len + 70 && Math.abs(b) < r.w / 2 + 4) return true;
  }
  return false;
}
// the fire station's apron and the pavement before it, kept clear for the engines to pull out (set by W_fireStation)
const W_CLEAR = [];
const W_inApron = (x, z) => W_CLEAR.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
const W_keepClear = (x, z) => W_inApproach(x, z) || W_inRampLane(x, z) || FORT_clear(x, z) || W_inApron(x, z);

function buildPark() {
  const x0 = RX[7] + HW,
    x1 = RX[9] - HW,
    z0 = RZ[5] + HW,
    z1 = RZ[7] - HW;
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  // paths
  const pg = gbAt('path', cx, cz),
    y = CURB + 0.01;
  pg.face([cx - 3, y, z1], [6, 0, 0], [0, 0, z0 - z1], 0, 0, 1, 20, WHITE);
  pg.face([x0, y, cz + 3], [x1 - x0, 0, 0], [0, 0, -6], 0, 0, 20, 1, WHITE);
  // fountain
  // a real plaza fountain (the rim was a single paper-thin wall with no top, and the middle a solid glassy
  // cone): a stone basin wall with a flat coping you could sit on, and in the middle a tiered pedestal, two
  // carved bowls on a column, water falling in a sheet from the rim of each bowl and a jet rising from the
  // top. Stone parts are lathes in one mesh; the water is one mesh
  const fr = 16;
  const V2 = (r, y) => new THREE.Vector2(r, y);
  const stone = mergeGeos([
    new THREE.LatheGeometry(
      [
        V2(fr + 0.45, 0),
        V2(fr + 0.45, 0.62),
        V2(fr + 0.7, 0.66),
        V2(fr + 0.7, 0.86),
        V2(fr - 0.35, 0.86),
        V2(fr - 0.35, 0.66),
        V2(fr - 0.4, 0.4),
      ],
      56,
    ),
    new THREE.LatheGeometry(
      [
        V2(0.001, 0.5),
        V2(2.6, 0.5),
        V2(2.6, 0.9),
        V2(1.9, 1.05),
        V2(0.8, 1.3), // the column
        V2(0.65, 1.9),
        V2(0.9, 2.05),
        V2(3.2, 2.25), // the lower bowl's underside
        V2(4.6, 2.65),
        V2(4.7, 2.85), // its lip
        V2(4.45, 2.85),
        V2(3.0, 2.55),
        V2(0.55, 2.5),
        V2(0.38, 2.7), // the upper column
        V2(0.32, 3.9),
        V2(0.5, 4.0),
        V2(1.5, 4.15),
        V2(2.3, 4.45),
        V2(2.38, 4.6),
        V2(2.2, 4.6),
        V2(1.2, 4.42),
        V2(0.32, 4.4),
        V2(0.22, 4.75),
        V2(0.001, 4.85),
      ],
      28,
    ),
  ]);
  const stoneMesh = new THREE.Mesh(stone, mat(0xbdb199)); // weathered sandstone (pale cream washed out to white)
  stoneMesh.position.set(cx, CURB, cz);
  stoneMesh.castShadow = stoneMesh.receiveShadow = true;
  // the basin's water and the water standing in each bowl (+z here is up once the disc is laid flat)
  const water = new THREE.Mesh(
    mergeGeos([
      new THREE.CircleGeometry(fr - 0.35, 48),
      new THREE.CircleGeometry(4.45, 32).translate(0, 0, 2.2),
      new THREE.CircleGeometry(2.2, 24).translate(0, 0, 4.0),
    ]),
    null,
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(cx, CURB + 0.55, cz);
  water.userData.water = true;
  WORLD.add(stoneMesh, water);
  // the falling water: a sheet from each bowl's lip, flaring a little as it drops, and the jet from the top
  const jet = new THREE.Mesh(
    mergeGeos([
      new THREE.CylinderGeometry(4.72, 4.95, 2.3, 40, 1, true).translate(0, 1.7, 0),
      new THREE.CylinderGeometry(2.4, 2.6, 1.85, 28, 1, true).translate(0, 3.68, 0),
      new THREE.CylinderGeometry(0.1, 0.22, 2.2, 10, 1, true).translate(0, 5.9, 0),
      new THREE.CylinderGeometry(0.45, 0.1, 0.5, 10, 1, true).translate(0, 7.1, 0), // where the jet breaks
    ]),
    new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      transparent: true,
      opacity: 0.45,
      roughness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  jet.position.set(cx, CURB, cz);
  WORLD.add(jet);
  // (out to the lip's outer face: at fr it stopped short of it, and you stood with your legs in the stone)
  addCol({ cx, cz, r: fr + 0.7, y0: -1, y1: CURB + 0.8, noTop: true });
  PARK.fountain = water;
  for (let k = 0; k < 60; k++) {
    const x = wr(x0 + 6, x1 - 6),
      z = wr(z0 + 6, z1 - 6);
    if (d2(x, z, cx, cz) < (fr + 8) ** 2 || Math.abs(x - cx) < 6 || Math.abs(z - cz) < 6) continue;
    TREES.push({ x, z, s: wr(0.9, 1.6) });
  }
  // aimed past the fountain, not at it: every jump used to come down on the basin wall at 36 m and wreck the car
  RAMPS.push(rampDef(cx + 57, cz + 23, -Math.PI * 0.75, 14, 5, 3));
}
const PARK = {};

function rampDef(x, z, ang, len, w, h, base) {
  return {
    x,
    z,
    dx: Math.sin(ang),
    dz: Math.cos(ang),
    len,
    w,
    h,
    base: base === undefined ? CURB : base,
    ang,
  };
}
function buildRamps() {
  // stunt jump ramps, placed in open spaces
  const a = AIRPORT.rect;
  RAMPS.push(rampDef(a.x1 - 60, a.z0 + 90, -Math.PI / 2, 18, 8, 5));
  RAMPS.push(rampDef(CITY.x1 + 30, -420, 0, 16, 7, 4, 0));
  RAMPS.push(rampDef(CITY.x1 + 40, 120, Math.PI / 2, 16, 7, 4.5, 0));
  // on the open strip along the north shore, launching west: its old spot, inside a city block, was built over
  // by the container terminal (fenced in, with containers stacked on the ramp), so no one could ever make it
  RAMPS.push(rampDef(460, 783, -Math.PI / 2, 15, 7, 4, 0));
  RAMPS.push(rampDef(-760, -300, Math.PI, 16, 7, 4, 0));
  RAMPS.push(rampDef(200, 760, Math.PI / 2, 18, 8, 5, 0));
  RAMPS.push(rampDef(-200, -760, Math.PI / 2, 15, 7, 4, 0));
  // built like a real kicker, off a reference photo of one: a deck of planks laid across on stringers, the
  // stringers on ledgers carried by posts, the open sides X-braced down to sills on the ground, a diamond-plate
  // steel lip at the top and toe plate at the bottom (it was a solid wooden wedge). The deck's top is exactly the
  // slope groundAt drives on. One mesh, one texture atlas (TX.ramp)
  const g = new GB(),
    tint = new THREE.Color(),
    W1 = col3(0xffffff);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const UV_STEEL = [0.02, 0.02, 0.48, 0.48],
    UV_FRAME = [0.52, 0.02, 0.98, 0.48];
  for (const r of RAMPS) {
    const bx = r.dz,
      bz = -r.dx,
      hw = r.w / 2,
      top = (a) => r.base + (r.h * a) / r.len;
    const P = (a, b, y) => [r.x + r.dx * a + bx * b, y, r.z + r.dz * a + bz * b];
    const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    // a timber of section sw x sh between two points (local a, b, y); its grain runs along it
    const beam = (a0, b0, y0, a1, b1, y1, sw, sh, uv) => {
      uv = uv || UV_FRAME;
      const p0 = P(a0, b0, y0),
        p1 = P(a1, b1, y1),
        d = sub(p1, p0),
        dl = Math.hypot(d[0], d[1], d[2]);
      let s = [d[2], 0, -d[0]];
      let sl = Math.hypot(s[0], s[2]);
      if (sl < 1e-3 * dl) ((s = [r.dx, 0, r.dz]), (sl = 1));
      s = [s[0] / sl, 0, s[2] / sl];
      const u = [
        (s[1] * d[2] - s[2] * d[1]) / dl,
        (s[2] * d[0] - s[0] * d[2]) / dl,
        (s[0] * d[1] - s[1] * d[0]) / dl,
      ];
      const off = (ks, ku) => [s[0] * ks + u[0] * ku, s[1] * ks + u[1] * ku, s[2] * ks + u[2] * ku];
      const cs = [off(-sw / 2, -sh / 2), off(sw / 2, -sh / 2), off(sw / 2, sh / 2), off(-sw / 2, sh / 2)];
      const v0 = uv[1] + rnd() * 0.3;
      for (let k = 0; k < 4; k++) {
        const c0 = cs[k],
          c1 = cs[(k + 1) % 4];
        g.face(
          [p0[0] + c0[0], p0[1] + c0[1], p0[2] + c0[2]],
          d,
          sub(c1, c0),
          uv[0],
          v0,
          uv[2],
          v0 + 0.12,
          W1,
        );
      }
    };
    // deck: the toe plate, the planks, the lip plate
    const toe = 0.6,
      lip = 0.5,
      n = Math.max(4, Math.round(((r.len - toe - lip) * Math.hypot(1, r.h / r.len)) / 0.3)),
      pw = (r.len - toe - lip) / n;
    const plate = (a0, a1) => {
      const o = P(a0, -hw, top(a0) + 0.006);
      g.face(
        o,
        sub(P(a0, hw, 0), P(a0, -hw, 0)),
        sub(P(a1, -hw, top(a1)), P(a0, -hw, top(a0))),
        ...UV_STEEL,
        W1,
      );
    };
    plate(0, toe);
    for (let k = 0; k < n; k++) {
      const a0 = toe + k * pw,
        a1 = a0 + pw,
        row = Math.floor(rnd() * 8),
        sh = 0.88 + rnd() * 0.16;
      tint.setRGB(sh, sh, sh * (0.97 + rnd() * 0.05));
      g.face(
        P(a0, -hw, top(a0)),
        sub(P(a0, hw, 0), P(a0, -hw, 0)),
        sub(P(a1, -hw, top(a1)), P(a0, -hw, top(a0))),
        0,
        1 - (row * 16 + 16) / 256,
        1,
        1 - (row * 16) / 256,
        tint,
      );
    }
    plate(r.len - lip, r.len);
    const yT = r.base + r.h;
    // the lip plate's front edge and the deck's two side edges
    g.face(
      P(r.len, -hw, yT - 0.14),
      sub(P(r.len, hw, 0), P(r.len, -hw, 0)),
      [0, 0.146, 0],
      0.02,
      0.1,
      0.48,
      0.13,
      W1,
    );
    for (const b of [-hw, hw]) {
      const a0 = (0.12 * r.len) / r.h;
      g.face(
        P(a0, b, top(a0) - 0.12),
        sub(P(r.len, b, yT - 0.12), P(a0, b, top(a0) - 0.12)),
        [0, 0.126, 0],
        ...UV_FRAME,
        W1,
      );
    }
    // the frame. Stringers under the deck, one ledger and a row of posts at each frame line, braced
    const rows = r.w > 6 ? 4 : 3,
      bs = [];
    for (let j = 0; j < rows; j++) bs.push(-hw + 0.22 + ((r.w - 0.44) * j) / (rows - 1));
    const strD = 0.24,
      ledD = 0.2,
      under = (a) => top(a) - 0.06 - strD; // the stringers' underside
    const aS = Math.min(r.len * 0.5, ((0.06 + strD) * r.len) / r.h);
    for (const b of bs)
      beam(aS, b, top(aS) - 0.06 - strD / 2, r.len - 0.05, b, yT - 0.06 - strD / 2, 0.1, strD);
    const nL = Math.ceil(r.len / 3.4),
      lines = [];
    for (let i = 1; i <= nL; i++) {
      const a = i === nL ? r.len - 0.12 : (r.len * i) / nL;
      if (under(a) - ledD - r.base < 0.3) continue;
      lines.push(a);
      beam(a, -hw + 0.05, under(a) - ledD / 2, a, hw - 0.05, under(a) - ledD / 2, 0.16, ledD);
      for (const b of bs) beam(a, b, r.base, a, b, under(a) - ledD, 0.16, 0.16);
    }
    const sideB = [bs[0], bs[rows - 1]];
    for (const b of sideB) {
      if (lines.length) beam(lines[0] - 0.4, b, r.base + 0.07, r.len, b, r.base + 0.07, 0.2, 0.14); // the sill
      for (let i = 0; i + 1 < lines.length; i++) {
        const a0 = lines[i],
          a1 = lines[i + 1],
          y0 = r.base + 0.2,
          y1 = under(a1) - ledD - 0.15;
        beam(a0, b, y0, a1, b, y1, 0.06, 0.14);
        if (under(a0) - ledD - r.base > 2.2) beam(a0, b, under(a0) - ledD - 0.15, a1, b, y0, 0.06, 0.14);
      }
    }
    if (lines.length) {
      const a = r.len - 0.12,
        yb = r.base + 0.2,
        yt = under(a) - ledD - 0.15;
      beam(a + 0.06, sideB[0], yb, a + 0.06, sideB[1], yt, 0.06, 0.14);
      beam(a + 0.06, sideB[1], yb, a + 0.06, sideB[0], yt, 0.06, 0.14);
    }
    r.jumpAt = { x: r.x + r.dx * r.len, z: r.z + r.dz * r.len };
  }
  const m = new THREE.Mesh(
    g.geometry(),
    new THREE.MeshStandardMaterial({
      map: TX.ramp,
      vertexColors: true,
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  m.castShadow = m.receiveShadow = true;
  WORLD.add(m);
}

function buildBeachAndMarina() {
  const bx0 = CITY.x1 + 6,
    bx1 = LAND.x1;
  for (let z = LAND.z0 + 20; z < LAND.z1 - 20; z += 16) {
    PALMS.push({ x: bx0 + wr(2, 8), z: z + wr(-3, 3), s: wr(0.85, 1.2) });
    if (wrng() < 0.55) PALMS.push({ x: wr(bx0 + 20, bx1 - 30), z: z + wr(-6, 6), s: wr(0.8, 1.25) });
  }
  for (let x = CITY.x0 + 20; x < CITY.x1; x += 22)
    if (x < W_PORT.x0 - 8 || x > W_PORT.x1 + 8)
      PALMS.push({ x: x + wr(-4, 4), z: CITY.z1 + wr(10, 40), s: wr(0.8, 1.2) });
  // umbrellas and loungers
  const ug = new GB();
  const colors = [0xff5a5f, 0xffd23f, 0x2ec4b6, 0x3a86ff, 0xff9f1c, 0xffffff];
  BEACH.umbrellas = [];
  const towels = gbAt('marks', bx0, 0),
    tcol = [0xe63946, 0x457b9d, 0xf4a261, 0x2a9d8f, 0xffffff, 0xffb4c6, 0x8338ec];
  const busy = (x, z) =>
    [-560, -140, 300].some((tz) => Math.abs(z - tz) < 8 && Math.abs(x - (bx0 + 52)) < 8) ||
    (z > 420 && x > bx1 - 50) ||
    (Math.abs(z + 220) < 16 && x > bx1 - 24);
  for (let z = LAND.z0 + 30; z < LAND.z1 - 30; z += wr(9, 15)) {
    const n = randiW(1, 3);
    // an umbrella and its loungers span ~5.4 m across; umbrellas in one row were placed with no spacing, so
    // two could land on top of each other with their loungers run through one another
    const rowX = [];
    for (let k = 0; k < n; k++) {
      const x = wr(bx0 + 20, bx1 - 14);
      if (busy(x, z) || rowX.some((q) => Math.abs(q - x) < 6)) continue;
      rowX.push(x);
      const c = wpick(colors);
      BEACH.umbrellas.push({ x, z, c });
      // two loungers facing the sea: a low frame with a raised back rest
      const lc = col3(wrng() < 0.5 ? 0xffffff : c);
      for (const lz of [z - 0.9, z + 0.6]) {
        if (SET.quality === 'low') {
          ug.box(x + 1.4, 0.22, lz - 0.32, x + 3.1, 0.3, lz + 0.32, lc, 2, 2);
          ug.box(x + 1.45, 0, lz - 0.3, x + 1.55, 0.22, lz + 0.3, col3(0xcfcfcf), 2, 2);
          ug.box(x + 2.95, 0, lz - 0.3, x + 3.05, 0.22, lz + 0.3, col3(0xcfcfcf), 2, 2);
          ug.face([x + 1.4, 0.3, lz + 0.32], [0, 0, -0.64], [-0.45, 0.6, 0], 0, 0, 1, 1, lc);
          ug.face([x + 0.95, 0.9, lz + 0.32], [0, 0, -0.64], [0.45, -0.6, 0], 0, 0, 1, 1, lc);
          continue;
        }
        // a resort sun lounger, as on a real beach (it was a slab on two blocks): a white aluminium frame of
        // two side rails on four legs, a cushion in three pads with a seam between each, and a thick back
        // cushion propped up on the frame, its edges and top drawn so it has depth
        const frame = col3(0xe9ecef),
          pad = lc,
          zA = lz - 0.31,
          zB = lz + 0.31;
        for (const zr of [zA, zB - 0.035]) ug.box(x + 1.38, 0.25, zr, x + 3.1, 0.29, zr + 0.035, frame, 2, 2);
        for (const lx of [x + 1.45, x + 3.0])
          for (const zr of [zA + 0.005, zB - 0.03])
            ug.box(lx, 0, zr, lx + 0.035, 0.25, zr + 0.025, frame, 2, 2, { top: false });
        for (const [a0, a1] of [
          [1.42, 1.96],
          [1.98, 2.52],
          [2.54, 3.08],
        ])
          ug.box(x + a0, 0.29, zA + 0.03, x + a1, 0.355, zB - 0.03, pad, 2, 2);
        // the back cushion: top face, underside, both side edges and the top edge
        const o = [x + 1.42, 0.33, zB - 0.03],
          U = [0, 0, -(zB - zA - 0.06)],
          V = [-0.42, 0.57, 0],
          th = [-0.05, -0.037, 0]; // thickness, back along the cushion's normal
        const add = (q, d) => [q[0] + d[0], q[1] + d[1], q[2] + d[2]];
        const top = add(o, V);
        ug.face(o, U, V, 0, 0, 1, 1, pad); // the face you lie back on
        ug.face(add(top, th), U, [-V[0], -V[1], 0], 0, 0, 1, 1, pad); // its back
        ug.face(top, U, th, 0, 0, 1, 1, pad); // top edge
        ug.face(o, V, th, 0, 0, 1, 1, pad); // side edges
        ug.face(add(o, U), th, V, 0, 0, 1, 1, pad);
      }
      if (wrng() < 0.35) {
        const tx = x - wr(2.5, 4),
          tz = z + wr(-1.5, 1.5);
        towels.face([tx, 0.012, tz + 0.5], [1.9, 0, 0], [0, 0, -1], 0, 0, 1, 1, col3(wpick(tcol)));
      }
    }
  }
  // snack kiosks on the sand by the boardwalk
  for (const kz of [-420, 30, 380]) {
    const kc = wpick([0xfff1d6, 0xd8f3ef, 0xffd6dc]);
    building(bx0 + 3, kz - 6, bx0 + 9, kz + 6, 4.8, 'stucco', kc, { base: 0, store: true, plainRoof: true });
    for (let k = PALMS.length - 1; k >= 0; k--)
      if (Math.abs(PALMS[k].x - (bx0 + 6)) < 5 && Math.abs(PALMS[k].z - kz) < 8.5) PALMS.splice(k, 1);
  }
  const um = new THREE.Mesh(ug.geometry(), WMAT.trim);
  um.castShadow = true;
  WORLD.add(um);
  // lifeguard towers, after the real ones on Miami Beach (it was a box on four sticks under a cone): a pastel
  // hut with dark window bands on white stilts, a wooden deck facing the sea with railings that wraps one
  // side, a ramp up from the sand, a white hip roof with an overhang and the red-over-yellow lifeguard flag.
  // All three towers are one mesh. The sea is +x
  {
    const lg = new GB(),
      white = col3(0xf4f4f0),
      wood = col3(0xcdb48a),
      glass = col3(0x1d3440),
      flagR = col3(0xd8342c),
      flagY = col3(0xffd23f);
    // a triangle wound so it faces away from centre c
    const triOut = (a, b, d, c, col) => {
      const n = [
        (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]),
        (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]),
        (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]),
      ];
      const o = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) lg.tri(a, d, b, [0, 0, 1, 0, 1, 1], col);
      else lg.tri(a, b, d, [0, 0, 1, 0, 1, 1], col);
    };
    const hutCols = [0xff8fab, 0x5ec8e5, 0xffd166];
    [-560, -140, 300].forEach((cz, ti) => {
      const cx = bx0 + 52,
        hc = col3(hutCols[ti]);
      // stilts and their braces
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          lg.box(
            cx + a * 1.1 - 0.11,
            0,
            cz + b * 1.1 - 0.11,
            cx + a * 1.1 + 0.11,
            2.6,
            cz + b * 1.1 + 0.11,
            white,
            2,
            2,
          );
      for (const b of [-1, 1])
        lg.box(cx - 1.1, 1.0, cz + b * 1.1 - 0.05, cx + 1.1, 1.1, cz + b * 1.1 + 0.05, white, 2, 2);
      // the deck: in front of the hut and along its -z side
      lg.box(cx - 1.45, 2.6, cz - 2.4, cx + 2.4, 2.8, cz + 1.5, wood, 2, 2, { bottom: true });
      // the hut and its window bands (front, both sides)
      lg.box(cx - 1.3, 2.8, cz - 1.25, cx + 1.0, 4.9, cz + 1.25, hc, 2, 2);
      lg.face([cx + 1.01, 3.6, cz + 1.0], [0, 0, -2.0], [0, 0.9, 0], 0, 0, 1, 1, glass);
      lg.face([cx - 1.1, 3.6, cz + 1.26], [1.9, 0, 0], [0, 0.9, 0], 0, 0, 1, 1, glass);
      lg.face([cx + 0.8, 3.6, cz - 1.26], [-1.9, 0, 0], [0, 0.9, 0], 0, 0, 1, 1, glass);
      lg.box(cx + 1.0, 3.5, cz - 1.1, cx + 1.08, 3.56, cz + 1.1, white, 2, 2); // sill
      // roof: an overhanging eave and a low hip on it
      lg.box(cx - 1.6, 4.9, cz - 1.6, cx + 1.4, 5.04, cz + 1.6, white, 2, 2, { bottom: true });
      const apex = [cx - 0.1, 5.75, cz],
        rc = [cx - 0.1, 5.0, cz],
        q = [
          [cx - 1.6, 5.04, cz - 1.6],
          [cx + 1.4, 5.04, cz - 1.6],
          [cx + 1.4, 5.04, cz + 1.6],
          [cx - 1.6, 5.04, cz + 1.6],
        ];
      for (let k = 0; k < 4; k++) triOut(q[k], q[(k + 1) % 4], apex, rc, white);
      // railings: along the sea edge and the outer edge of the side walk
      lg.box(cx + 2.33, 3.55, cz - 2.4, cx + 2.4, 3.63, cz + 1.5, white, 2, 2);
      lg.box(cx - 1.45, 3.55, cz - 2.4, cx + 2.4, 3.63, cz - 2.33, white, 2, 2);
      for (let z = cz - 2.4; z <= cz + 1.5; z += 0.78)
        lg.box(cx + 2.33, 2.8, z, cx + 2.4, 3.55, z + 0.07, white, 2, 2);
      for (let x = cx - 1.45; x <= cx + 2.4; x += 0.77)
        lg.box(x, 2.8, cz - 2.4, x + 0.07, 3.55, cz - 2.33, white, 2, 2);
      // the ramp up from the sand to the side walk, on two posts
      lg.face([cx - 7, 0.02, cz - 1.45], [5.55, 2.78, 0], [0, 0, -0.9], 0, 0, 1, 1, wood);
      lg.face([cx - 7, 0.0, cz - 2.35], [5.55, 2.78, 0], [0, 0, 0.9], 0, 0, 1, 1, wood); // its underside
      for (const t of [0.35, 0.7]) {
        const x = cx - 7 + 5.55 * t;
        lg.box(x - 0.07, 0, cz - 1.98, x + 0.07, 2.78 * t, cz - 1.84, white, 2, 2);
      }
      // the flag on a pole from the roof's peak: red over yellow, drawn both ways
      lg.box(apex[0] - 0.04, 5.6, cz - 0.04, apex[0] + 0.04, 7.2, cz + 0.04, white, 2, 2);
      for (const [o, U] of [
        [
          [apex[0], 6.7, cz + 0.04],
          [0, 0, 0.9],
        ],
        [
          [apex[0], 6.7, cz + 0.94],
          [0, 0, -0.9],
        ],
      ]) {
        lg.face(o, U, [0, 0.25, 0], 0, 0, 1, 1, flagY);
        lg.face([o[0], 6.95, o[2]], U, [0, 0.25, 0], 0, 0, 1, 1, flagR);
      }
      addCol({ x0: cx - 1.5, x1: cx + 1.5, z0: cz - 1.5, z1: cz + 1.5, y1: 5 });
    });
    const lm = new THREE.Mesh(lg.geometry(), WMAT.trim);
    lm.castShadow = lm.receiveShadow = true;
    WORLD.add(lm);
  }
  // marina: a boardwalk on the water with finger piers
  const top = 0.45,
    mg = new GB(),
    W = WHITE;
  const mx0 = LAND.x1 - 4,
    mz0 = 440,
    mz1 = 740;
  const addPier = (x0, z0, x1, z1) => {
    PIERS.push({ x0, z0, x1, z1, top });
    mg.box(x0, -1.2, z0, x1, top, z1, W, 3, 3);
    addCol({ x0, x1, z0, z1, y0: -5, y1: top, noCam: true });
  };
  addPier(mx0, mz0, mx0 + 6, mz1);
  for (let z = mz0 + 20; z < mz1 - 10; z += 40) addPier(mx0 + 6, z, mx0 + 60, z + 3);
  const pz = -220;
  addPier(LAND.x1 - 4, pz - 10, LAND.x1 + 120, pz + 10);
  // the villa's jetty: the island's boat was delivered to a spot 15 m off the beach with nothing there, so you
  // swam out to it and back. A timber jetty like a real one, its deck on round piles that stand up past the
  // deck as mooring posts, with cleats where the boat lies along it (on the driver's side, at the dock spot)
  {
    const jx0 = ISLAND.x - ISLAND.r - 23,
      jx1 = ISLAND.x - ISLAND.r + 6,
      jz0 = ISLAND.z + 2,
      jz1 = jz0 + 3,
      pr = 0.18,
      pt = top + 0.45;
    PIERS.push({ x0: jx0, z0: jz0, x1: jx1, z1: jz1, top });
    addCol({ x0: jx0, x1: jx1, z0: jz0, z1: jz1, y0: -5, y1: top, noCam: true });
    mg.box(jx0, top - 0.3, jz0, jx1, top, jz1, W, 3, 3);
    for (let x = jx0 + 0.2; x < jx1 - 6; x += 3.2)
      for (const z of [jz0 + pr, jz1 - pr]) {
        // an eight-sided pile, the grain running down it, and its sawn top
        for (let i = 0; i < 8; i++) {
          const a0 = (i / 8) * Math.PI * 2,
            a1 = ((i + 1) / 8) * Math.PI * 2;
          const p0 = [x + Math.sin(a0) * pr, pt, z + Math.cos(a0) * pr],
            p1 = [x + Math.sin(a1) * pr, pt, z + Math.cos(a1) * pr];
          mg.face(p0, [0, -3.3, 0], [p1[0] - p0[0], 0, p1[2] - p0[2]], 0, i / 32, 1.1, (i + 1) / 32, W);
          mg.tri([x, pt, z], p0, p1, [0.5, 0.5, 0.5, 0.56, 0.56, 0.56], W);
        }
      }
    for (const x of [ISLAND.x - ISLAND.r - 17, ISLAND.x - ISLAND.r - 11]) {
      mg.box(x - 0.2, top, jz0 + 0.25, x + 0.2, top + 0.06, jz0 + 0.4, W, 1, 1); // a cleat: its base and horn
      mg.box(x - 0.06, top + 0.06, jz0 + 0.29, x + 0.06, top + 0.14, jz0 + 0.36, W, 1, 1);
    }
  }
  const pm = new THREE.Mesh(mg.geometry(), WMAT.wood);
  pm.receiveShadow = pm.castShadow = true;
  WORLD.add(pm);
  const bp = PLACE.boats;
  bp.door = { x: mx0 - 12, z: mz0 + 8 };
  bp.face = -Math.PI / 2;
  building(mx0 - 34, mz0 - 8, mx0 - 16, mz0 + 16, 8.3, 'stucco', 0xbfdcf2, {
    base: 0,
    store: true,
    noBoards: true,
  });
  SIGNS.push({ x: mx0 - 15.94, y: 5.4, z: mz0 + 4, w: 16, text: 'MARINA', type: 'boats', rot: Math.PI / 2 });
  bp.road = { x: mx0 - 40, z: mz0 };
  bp.dock = [];
  for (let z = mz0 + 30; z < mz1 - 10; z += 40) bp.dock.push({ x: mx0 + 30, z: z - 5, h: Math.PI / 2 });
  // pier with a big wheel
  BEACH.wheel = ferrisWheel(LAND.x1 + 90, top, pz);
  // the island villa
  const vp = PLACE.villa;
  building(ISLAND.x - 14, ISLAND.z - 10, ISLAND.x + 14, ISLAND.z + 10, 8.3, 'stucco', 0xffffff, {
    base: 0,
    store: true,
  });
  vp.door = { x: ISLAND.x, z: ISLAND.z - 12.5 };
  vp.face = Math.PI;
  vp.pad = { x: ISLAND.x + 40, z: ISLAND.z + 30, y: 0 };
  vp.dock = [{ x: ISLAND.x - ISLAND.r - 14, z: ISLAND.z, h: -Math.PI / 2 }];
  vp.road = { x: ISLAND.x - 40, z: ISLAND.z };
  HELIPADS.push(vp.pad);
  for (let k = 0; k < 24; k++) {
    const a = wr(0, Math.PI * 2),
      r = wr(30, ISLAND.r - 8);
    PALMS.push({ x: ISLAND.x + Math.cos(a) * r, z: ISLAND.z + Math.sin(a) * r, s: wr(0.9, 1.3) });
  }
  // lighthouse
  const lh = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 26, 20), mat(0xffffff));
  body.position.y = 13;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.9, 4, 20), mat(0xd94848));
  band.position.y = 12;
  const lamp = new THREE.Mesh(
    new THREE.CylinderGeometry(1.8, 1.8, 2.4, 16),
    new THREE.MeshStandardMaterial({ color: 0xfff3c0, emissive: 0xffe27a, emissiveIntensity: 0.4 }),
  );
  lamp.position.y = 27.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.4, 16), mat(0xd94848));
  cap.position.y = 29.6;
  lh.add(body, band, lamp, cap);
  lh.position.set(LAND.x1 - 20, 0, LAND.z1 - 20);
  lh.traverse((o) => (o.castShadow = true));
  WORLD.add(lh);
  BEACH.lighthouse = lamp;
  addCol({ cx: LAND.x1 - 20, cz: LAND.z1 - 20, r: 3.4, y1: 30 });
}
const BEACH = {};
/* An observation wheel as they stand on real piers (it was two plain rings, sixteen box spokes and sixteen box
   cabins on four sticks): a trussed double rim (outer and inner rings with a zig-zag lattice between them)
   tied by a cross-bar at every gondola, spokes from a hub on its axle out to both inner rings, tapered A-frame
   legs on both sides with a tie between each pair, and a boarding deck under the lowest gondola. The gondolas
   are octagonal cabins (a coloured shell, a band of dark glass between white mullions, a roof) hanging level
   from their bars and swaying a little. The steel is two merged meshes, the gondolas three instanced ones
   (it was ~38 meshes) */
function ferrisWheel(x, y, z) {
  const g = new THREE.Group(),
    R = 26,
    HUB = R + 3.2, // the lowest gondola just clears the boarding deck
    N = 16,
    RX = 1.5; // the two rims' x: wide enough apart that the gondolas pass between them at the sides
  const up = new THREE.Vector3(0, 1, 0),
    tq = new THREE.Quaternion(),
    tv = new THREE.Vector3();
  // a round bar from a to b
  const rod = (a, b, r, seg = 5) => {
    tv.subVectors(b, a);
    const len = tv.length();
    const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
    tq.setFromUnitVectors(up, tv.normalize());
    return geo.applyQuaternion(tq).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const at = (xx, r, a) => new THREE.Vector3(xx, Math.cos(a) * r, Math.sin(a) * r);
  const RI = R - 3.2; // the inner ring
  const steel = [];
  for (const rx of [-RX, RX]) {
    for (const [rr, tube] of [
      [R, 0.32],
      [RI, 0.22],
    ]) {
      const ring = new THREE.TorusGeometry(rr, tube, 6, 72);
      ring.rotateY(Math.PI / 2).translate(rx, 0, 0);
      steel.push(ring);
    }
    // the lattice: zig-zag struts between the outer and the inner ring
    for (let k = 0; k < N * 2; k++) {
      const a0 = (k / (N * 2)) * Math.PI * 2,
        a1 = ((k + 1) / (N * 2)) * Math.PI * 2;
      steel.push(
        rod(at(rx, R, a0), at(rx, RI, (a0 + a1) / 2), 0.1, 4),
        rod(at(rx, RI, (a0 + a1) / 2), at(rx, R, a1), 0.1, 4),
      );
    }
    // spokes from the hub's end out to the inner ring
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + Math.PI / N;
      steel.push(rod(new THREE.Vector3(Math.sign(rx) * 2.2, 0, 0), at(rx, RI, a), 0.1, 4));
    }
  }
  // the gondolas' bars across between the rims, and a tie across at each spoke
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    steel.push(rod(at(-RX - 0.2, R, a), at(RX + 0.2, R, a), 0.12, 6));
    steel.push(rod(at(-RX, RI, a + Math.PI / N), at(RX, RI, a + Math.PI / N), 0.08, 4));
  }
  // the hub on its axle
  steel.push(new THREE.CylinderGeometry(1.4, 1.4, 4.4, 16).rotateZ(Math.PI / 2));
  for (const sx of [-1, 1])
    steel.push(new THREE.CylinderGeometry(1.9, 1.9, 0.3, 16).rotateZ(Math.PI / 2).translate(sx * 2.2, 0, 0));
  steel.push(new THREE.CylinderGeometry(0.45, 0.45, 8.4, 10).rotateZ(Math.PI / 2));
  const rimM = mat(0xf4f4f0, { metalness: 0.4, roughness: 0.4 });
  const wheel = new THREE.Mesh(mergeGeos(steel), rimM);
  wheel.position.y = HUB;
  // the A-frames: on each side two tapered legs from the ground up to the axle, and a tie between them
  const legs = [];
  const LX = 4.0,
    LZ = 12;
  for (const sx of [-1, 1]) {
    const top = new THREE.Vector3(sx * LX, HUB, 0);
    for (const sz of [-1, 1]) {
      const foot = new THREE.Vector3(sx * (LX + 1.2), 0, sz * LZ);
      tv.subVectors(top, foot);
      const len = tv.length();
      const leg = new THREE.CylinderGeometry(0.42, 0.75, len, 10);
      tq.setFromUnitVectors(up, tv.normalize());
      legs.push(
        leg.applyQuaternion(tq).translate((top.x + foot.x) / 2, (top.y + foot.y) / 2, (top.z + foot.z) / 2),
      );
      legs.push(new THREE.BoxGeometry(2.2, 0.6, 2.2).translate(foot.x, 0.3, foot.z)); // its footing
    }
    const ty = HUB * 0.42,
      f = 1 - ty / HUB;
    legs.push(
      rod(
        new THREE.Vector3(sx * (LX + 1.2 * f), ty, -LZ * f),
        new THREE.Vector3(sx * (LX + 1.2 * f), ty, LZ * f),
        0.25,
        8,
      ),
    );
    legs.push(new THREE.CylinderGeometry(1.1, 1.1, 1.2, 12).rotateZ(Math.PI / 2).translate(sx * LX, HUB, 0)); // bearing
  }
  // the boarding deck under the lowest gondola, railed along its sides (its ends are open: the gondolas
  // swing through there)
  legs.push(new THREE.BoxGeometry(5.5, 0.5, 6).translate(0, 0.25, 0));
  for (const sx of [-1, 1]) {
    legs.push(new THREE.BoxGeometry(0.08, 0.08, 6).translate(sx * 2.7, 1.5, 0));
    for (const pz of [-2.95, 0, 2.95])
      legs.push(new THREE.BoxGeometry(0.08, 1.0, 0.08).translate(sx * 2.7, 1.0, pz));
  }
  g.add(new THREE.Mesh(mergeGeos(legs), mat(0xdedcd6, { metalness: 0.3, roughness: 0.5 })));
  // a gondola, its bar (the pivot) at the origin
  const oct = (rt, rb, h, yy, open) =>
    new THREE.CylinderGeometry(rt, rb, h, 8, 1, open).rotateY(Math.PI / 8).translate(0, yy, 0);
  const shell = mergeGeos([
    new THREE.CylinderGeometry(0.2, 1.05, 0.4, 8).rotateY(Math.PI / 8).translate(0, -0.62, 0), // roof
    oct(1.05, 1.05, 0.12, -0.86), // eaves
    oct(1.0, 0.86, 0.75, -2.1), // the lower body
  ]);
  const frame = [];
  for (const sx of [-1, 1])
    frame.push(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 5).translate(sx * 0.55, -0.25, 0)); // hangers
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    frame.push(
      new THREE.BoxGeometry(0.07, 0.86, 0.07)
        .rotateY(-a)
        .translate(Math.sin(a) * 1.0, -1.32, Math.cos(a) * 1.0),
    );
  }
  frame.push(oct(1.02, 1.02, 0.06, -1.74)); // the sill
  const glass = oct(0.99, 0.99, 0.8, -1.32, true);
  const cc = [0xff5a5f, 0xffd23f, 0x2ec4b6, 0x3a86ff, 0xff9f1c, 0x9b5de5];
  const gondolas = [
    new THREE.InstancedMesh(shell, mat(0xffffff, { roughness: 0.45 }), N),
    new THREE.InstancedMesh(mergeGeos(frame), mat(0xf4f4f0, { roughness: 0.4 }), N),
    new THREE.InstancedMesh(
      glass,
      mat(0x1a2734, { metalness: 0.6, roughness: 0.12, side: THREE.DoubleSide }),
      N,
    ),
  ];
  const tc = new THREE.Color();
  for (let k = 0; k < N; k++) gondolas[0].setColorAt(k, tc.setHex(cc[k % cc.length]));
  for (const m of gondolas) {
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, HUB, 0), R + 3);
    g.add(m);
  }
  const dummy = new THREE.Object3D();
  let time = 0;
  // turn the wheel; every gondola stays level under its bar and swings a little
  const spin = (dt) => {
    time += dt;
    wheel.rotation.x += dt * 0.06;
    const rot = wheel.rotation.x;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + rot;
      dummy.position.set(0, HUB + Math.cos(a) * R, Math.sin(a) * R);
      dummy.rotation.set(Math.sin(time * 0.7 + k * 1.3) * 0.035, 0, 0);
      dummy.updateMatrix();
      for (const m of gondolas) m.setMatrixAt(k, dummy.matrix);
    }
    for (const m of gondolas) m.instanceMatrix.needsUpdate = true;
  };
  spin(0);
  g.add(wheel);
  g.position.set(x, y, z);
  g.traverse((o) => (o.castShadow = true));
  WORLD.add(g);
  // (out over the footings: they stand at ±5.2 m, 2.2 m square, and stuck 0.8 m out of a box of ±5.5)
  addCol({ x0: x - 6.4, x1: x + 6.4, z0: z - 13.2, z1: z + 13.2, y0: y - 1, y1: y + R * 2 + 6, noTop: true });
  return { wheel, R, spin };
}

/* ---------------- props: palms, trees, lamps, traffic lights, signs ---------------- */
function buildProps() {
  // palms along downtown and midtown sidewalks
  // (street palms and trees are placed by W_greenery, which keeps them clear of lamps and doors)
  // palm: curved trunk + drooping fronds
  // as on a real coconut palm: the trunk swells into a bulb at the foot, and a cluster of coconuts hangs
  // just under the crown (in the trunk mesh, husk-brown from the bark texture: no extra draw calls)
  const trunkCyl = new THREE.CylinderGeometry(0.18, 0.3, 9, 7, 7);
  const tp = trunkCyl.attributes.position;
  for (let k = 0; k < tp.count; k++) {
    const yy = 9 * ((tp.getY(k) + 4.5) / 9) ** 1.7; // rings packed toward the foot, so the bulb curves
    const flare = yy < 1.3 ? 1 + 0.55 * (1 - yy / 1.3) ** 2 : 1;
    tp.setX(k, tp.getX(k) * flare + 0.02 * yy * yy);
    tp.setZ(k, tp.getZ(k) * flare);
    tp.setY(k, yy);
  }
  trunkCyl.computeVertexNormals();
  const nuts = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    nuts.push(
      new THREE.IcosahedronGeometry(0.15, 0)
        .scale(1, 1.15, 1)
        .translate(1.62 + Math.cos(a) * 0.2, 8.72 - (k % 2) * 0.12, Math.sin(a) * 0.2),
    );
  }
  const trunkG = mergeGeos([trunkCyl, ...nuts]);
  // the crown, as on a real coconut palm: fronds set round it at the golden angle, the young ones standing up
  // in the middle and the older ones arching out and drooping lower and lower, a dead one hanging under them.
  // On every frond the leaflets hang down either side of the midrib in a V
  const frondG = (() => {
    const low = SET.quality === 'low',
      med = SET.quality === 'medium',
      rows = low ? 4 : med ? 5 : 6,
      pos = [],
      uv = [],
      col = [],
      idx = [];
    const frond = (az, e, droop, L, wMax, fold, dead, tint) => {
      const ca = Math.cos(az),
        sa = Math.sin(az),
        base = pos.length / 3;
      let r = 0.12,
        y = 0,
        th = e;
      for (let i = 0; i <= rows; i++) {
        const t = i / rows;
        if (i) {
          th = e - droop * t ** 1.4;
          r += (Math.cos(th) * L) / rows;
          y += (Math.sin(th) * L) / rows;
        }
        const W = FROND_W(t) * 1.04,
          hw = wMax * W,
          f = fold + 0.3 * t, // the leaflets hang lower toward the tip
          nx = -Math.sin(th),
          ny = Math.cos(th); // the frond's 'up' in its own plane
        for (const s of [-1, 0, 1]) {
          const out = s * hw * Math.cos(f),
            dn = s ? hw * Math.sin(f) : 0,
            lx = r - nx * dn;
          pos.push(lx * ca - out * sa, y - ny * dn, lx * sa + out * ca);
          uv.push((dead ? 0.5 : 0) + 0.25 + s * 0.25 * W, t);
          col.push(tint[0], tint[1], tint[2]);
        }
        if (i) {
          const a = base + (i - 1) * 3;
          idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
        }
      }
    };
    const n = low ? 11 : med ? 15 : 18; // 176, 300 or 432 triangles (the old flat crown was 88)
    for (let k = 0; k < n; k++) {
      const age = k / (n - 1); // 0: the youngest, in the middle of the crown
      frond(
        k * 2.39996,
        1.2 - age * 1.4,
        0.3 + age * 1.15,
        3.1 + Math.min(1, age * 2.5) * 1.3 + Math.sin(k * 7.1) * 0.2,
        0.8 + age * 0.1,
        0.42 + age * 0.3,
        false,
        [1.04 - age * 0.06, 1.08 - age * 0.14, 0.9 - age * 0.22], // the old ones yellower
      );
    }
    if (!low) frond(0.7, -1.05, 0.35, 2.7, 0.42, 0.95, true, [1, 1, 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  TX.palmBark.repeat.set(2, 5);
  const trunkM = new THREE.MeshStandardMaterial({ map: TX.palmBark, color: 0xb8a58a, roughness: 1 });
  const frondM = new THREE.MeshStandardMaterial({
    map: TX.frond,
    vertexColors: true,
    alphaTest: 0.3, // low enough that the fronds survive mip-mapping at a distance
    side: THREE.DoubleSide,
    roughness: 0.8,
  });
  const trunks = new THREE.InstancedMesh(trunkG, trunkM, PALMS.length),
    fronds = new THREE.InstancedMesh(frondG, frondM, PALMS.length);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    sc = new V3(),
    ps = new V3(),
    e = new THREE.Euler();
  let np = 0;
  PALMS.forEach((p) => {
    const gy = groundAt(p.x, p.z);
    e.set(0, wr(0, Math.PI * 2), 0);
    q.setFromEuler(e);
    sc.set(p.s, p.s * wr(0.9, 1.2), p.s);
    if (W_keepClear(p.x, p.z)) return;
    const k = np++;
    ps.set(p.x, gy, p.z);
    m4.compose(ps, q, sc);
    trunks.setMatrixAt(k, m4);
    const v = new V3(0.02 * 81, 9, 0).multiply(sc).applyQuaternion(q);
    ps.set(p.x + v.x, gy + v.y, p.z + v.z);
    m4.compose(ps, q, sc);
    fronds.setMatrixAt(k, m4);
    addCol({ cx: p.x, cz: p.z, r: 0.35, y1: gy + 8, noTop: true, noCam: true });
  });
  trunks.count = fronds.count = np;
  trunks.castShadow = fronds.castShadow = true;
  fronds.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: TX.frond,
    alphaTest: 0.3,
  });
  W_split(trunks);
  W_split(fronds);
  // beach umbrellas
  const U = BEACH.umbrellas || [];
  const umbLow = SET.quality === 'low';
  const topG = umbLow
    ? new THREE.ConeGeometry(2.3, 0.9, 10, 1, true).translate(0, 2.6, 0)
    : W_umbrellaCanopy();
  const stickG = umbLow
    ? new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5).translate(0, 1.3, 0)
    : mergeGeos([
        new THREE.CylinderGeometry(0.035, 0.045, 3.1, 6).translate(0, 1.55, 0),
        new THREE.CylinderGeometry(0.06, 0.06, 0.16, 6).translate(0, 1.7, 0), // the tilt joint
        new THREE.SphereGeometry(0.075, 6, 4).translate(0, 3.1, 0), // finial
      ]);
  const topM = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    roughness: 0.78,
    vertexColors: !umbLow,
  });
  // the stripes: every other panel is white canvas, the rest take the umbrella's colour (vertex colour red is
  // the white-panel mask, so one instance colour still paints each umbrella)
  if (!umbLow)
    topM.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz = mix(instanceColor.xyz, vec3(0.97, 0.95, 0.9), color.r);
        #endif`,
      );
    };
  const tops = new THREE.InstancedMesh(topG, topM, U.length);
  const sticks = new THREE.InstancedMesh(stickG, mat(0xeeeeee), U.length);
  const uc = new THREE.Color();
  U.forEach((u, k) => {
    e.set(wr(-0.15, 0.15), 0, wr(-0.15, 0.15));
    q.setFromEuler(e);
    sc.set(1, 1, 1);
    ps.set(u.x, 0, u.z);
    m4.compose(ps, q, sc);
    tops.setMatrixAt(k, m4);
    sticks.setMatrixAt(k, m4);
    tops.setColorAt(k, uc.setHex(u.c));
  });
  tops.castShadow = true;
  WORLD.add(tops, sticks);
  // leafy trees
  const TG = W_treeGeo();
  const ttr = new THREE.InstancedMesh(
      TG.trunk,
      new THREE.MeshStandardMaterial({ map: TX.bark, color: 0x9c9284, roughness: 1 }),
      TREES.length,
    ),
    tcan = new THREE.InstancedMesh(
      TG.crown,
      new THREE.MeshStandardMaterial({
        map: TX.leaves,
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.95,
      }),
      TREES.length,
    ),
    tcard = TG.cards
      ? new THREE.InstancedMesh(
          TG.cards,
          new THREE.MeshStandardMaterial({
            map: TX.leafCard,
            color: 0xffffff,
            vertexColors: true,
            roughness: 0.95,
            alphaTest: 0.5,
            side: THREE.DoubleSide,
          }),
          TREES.length,
        )
      : null;
  const tc = new THREE.Color();
  let nt = 0;
  TREES.forEach((t) => {
    const gy = groundAt(t.x, t.z);
    e.set(0, wr(0, 6), 0);
    q.setFromEuler(e);
    sc.set(t.s, t.s * wr(0.9, 1.25), t.s);
    tc.setHSL(wr(0.22, 0.3), wr(0.35, 0.55), wr(0.2, 0.3));
    if (W_keepClear(t.x, t.z)) return;
    const k = nt++;
    ps.set(t.x, gy, t.z);
    m4.compose(ps, q, sc);
    ttr.setMatrixAt(k, m4);
    tcan.setMatrixAt(k, m4);
    tcan.setColorAt(k, tc);
    if (tcard) {
      tcard.setMatrixAt(k, m4);
      tcard.setColorAt(k, tc);
    }
    // up to the top of the crown: it stopped at 3 m, so a helicopter (or a car off a jump) went
    // straight through the leaves
    addCol({ cx: t.x, cz: t.z, r: 0.3, y1: gy + 6.6 * sc.y, noTop: true, noCam: true });
  });
  ttr.count = tcan.count = nt;
  ttr.castShadow = tcan.castShadow = true;
  W_split(ttr);
  W_split(tcan);
  if (tcard) {
    tcard.count = nt;
    W_split(tcard);
  }
  // street lamps + glow pools for the night (none on the runway's approach or in a stunt ramp's lane)
  for (let k = LAMPS.length - 1; k >= 0; k--) if (W_keepClear(LAMPS[k].x, LAMPS[k].z)) LAMPS.splice(k, 1);
  const poleG = mergeGeos([
    new THREE.CylinderGeometry(0.08, 0.12, 7.5, 6).translate(0, 3.75, 0),
    new THREE.BoxGeometry(0.1, 0.1, 2.2).translate(0, 7.4, 1.1),
  ]);
  const headG = new THREE.BoxGeometry(0.5, 0.16, 0.9).translate(0, 7.3, 2.1);
  const poles = new THREE.InstancedMesh(
    poleG,
    mat(0x50565c, { metalness: 0.6, roughness: 0.4 }),
    LAMPS.length,
  );
  const LAMP_MAT = new THREE.MeshStandardMaterial({
    color: 0xfff1cf,
    emissive: 0xffd28a,
    emissiveIntensity: 0,
  });
  const heads = new THREE.InstancedMesh(headG, LAMP_MAT, LAMPS.length);
  // 12 m across with its own soft falloff (TX.pool): with the tight glow texture on 9 m a lamp lit a dim spot
  // about 3 m wide and the streets stayed dark under their lamps
  const poolG = new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2).translate(0, 0.2, 2.1);
  const POOL_MAT = new THREE.MeshBasicMaterial({
    map: TX.pool,
    color: 0xffc77a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pools = new THREE.InstancedMesh(poolG, POOL_MAT, LAMPS.length);
  LAMPS.forEach((l, k) => {
    e.set(0, l.r, 0);
    q.setFromEuler(e);
    sc.set(1, 1, 1);
    ps.set(l.x, l.y !== undefined ? l.y : CURB, l.z);
    m4.compose(ps, q, sc);
    poles.setMatrixAt(k, m4);
    heads.setMatrixAt(k, m4);
    pools.setMatrixAt(k, m4);
    addCol({ cx: l.x, cz: l.z, r: 0.15, y1: 7, noTop: true, noCam: true, lamp: true });
  });
  poles.castShadow = true;
  pools.renderOrder = 2;
  W_split(poles, 600);
  W_split(heads, 600);
  W_split(pools, 600);
  NIGHT.lampMat = LAMP_MAT;
  NIGHT.poolMat = POOL_MAT;
  // traffic lights: one post per corner with a lamp per approach
  // as a real signal head: three lenses stacked red over amber over green, each under a hood that shades it
  // from the sun, facing the traffic it serves (local +z); only the lit lens glows (the bulb moves to it)
  /* on a mast arm, as at most real city crossings: the head stood on top of a 5 m post at the kerb; now the
     post is taller and a tapering arm reaches out over the road (local +x), braced near the post, with the
     head hung from it over the middle of the lanes it serves, on a black backplate that frames it */
  const TL_LENS = { r: 0.4, y: 0, g: -0.4 };
  const AL = TL_HX + 0.5;
  const hood = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 4, 1, true, -Math.PI / 2, Math.PI)
    .rotateX(-Math.PI / 2) // the half arc over the top of the lens
    .translate(0, 0, 0.29);
  const hoodIn = hood.clone().scale(-1, 1, 1); // the inside of the hood, wound the other way
  hoodIn.computeVertexNormals();
  const headParts = [
    new THREE.CylinderGeometry(0.1, 0.15, 6.8, 6).translate(0, 3.4, 0),
    new THREE.CylinderGeometry(0.055, 0.1, AL, 5, 1, true).rotateZ(-Math.PI / 2).translate(AL / 2, 6.55, 0),
    new THREE.BoxGeometry(Math.hypot(1.6, 0.9), 0.05, 0.05)
      .rotateZ(Math.atan2(0.9, 1.6))
      .translate(0.8, 6.05, 0),
    new THREE.BoxGeometry(0.06, 0.26, 0.06).translate(TL_HX, TL_HY + 0.77, 0),
    new THREE.BoxGeometry(0.45, 1.3, 0.35).translate(TL_HX, TL_HY, 0),
    new THREE.BoxGeometry(0.8, 1.62, 0.025).translate(TL_HX, TL_HY, -0.19),
  ];
  // two pedestrian signal heads on the post, as at real crossings: one facing back across each crosswalk that
  // starts at this corner, so the people waiting on the far kerb see it (by symmetry that is always local +x
  // and +z). A housing and a visor each; the lit face is TL.ped
  headParts.push(
    new THREE.BoxGeometry(0.24, 0.44, 0.44).translate(0.25, TL_PH, 0),
    new THREE.PlaneGeometry(0.2, 0.46).rotateX(Math.PI / 2).translate(0.47, TL_PH + 0.22, 0), // the visor, seen from below
    new THREE.BoxGeometry(0.44, 0.44, 0.24).translate(0, TL_PH, 0.25),
    new THREE.PlaneGeometry(0.46, 0.2).rotateX(Math.PI / 2).translate(0, TL_PH + 0.22, 0.47),
  );
  for (const ly of Object.values(TL_LENS)) {
    headParts.push(new THREE.CircleGeometry(0.14, 8).translate(TL_HX, TL_HY + ly, 0.178)); // the dark, unlit lens
    headParts.push(
      hood.clone().translate(TL_HX, TL_HY + ly, 0),
      hoodIn.clone().translate(TL_HX, TL_HY + ly, 0),
    );
  }
  const tlPole = new THREE.InstancedMesh(mergeGeos(headParts), mat(0x2b2f33), LIGHTS_TL.length * 4);
  const bulbG = new THREE.IcosahedronGeometry(0.15, 0).scale(1, 1, 0.45); // 20 triangles: a thousand of these are drawn every frame
  const bulbs = new THREE.InstancedMesh(
    bulbG,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    LIGHTS_TL.length * 4,
  );
  TL.bulbs = bulbs;
  // the lit pedestrian faces: one quad per head, its cell of TX.pedsig (hand, walking figure, dark) picked per
  // instance by aSym, so all two thousand of them are one draw call
  const pedG = new THREE.PlaneGeometry(0.36, 0.36);
  const pedSym = new THREE.InstancedBufferAttribute(new Float32Array(LIGHTS_TL.length * 8), 1);
  pedSym.setUsage(THREE.DynamicDrawUsage);
  pedG.setAttribute('aSym', pedSym);
  const pedMat = new THREE.MeshBasicMaterial({ map: TX.pedsig });
  pedMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSym;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vUv.x = (vUv.x + aSym) * 0.25;');
  };
  const pedFaces = new THREE.InstancedMesh(pedG, pedMat, LIGHTS_TL.length * 8);
  pedFaces.frustumCulled = false;
  TL.ped = pedFaces;
  TL.pedSym = pedSym;
  TL.pedList = [];
  const qX = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2),
    pq = new THREE.Quaternion(),
    off = new V3();
  let k = 0;
  TL.list = [];
  for (const n of LIGHTS_TL) {
    for (const [sx, sz, ns] of [
      [1, 1, true],
      [-1, -1, true],
      [-1, 1, false],
      [1, -1, false],
    ]) {
      const x = n.x + sx * (HW + 0.8),
        z = n.z + sz * (HW + 0.8);
      // the head faces the way the bulb used to sit: -x/-z of the corner it stands on
      const fx = ns ? 0 : -sx,
        fz = ns ? -sz : 0;
      ps.set(x, CURB, z);
      e.set(0, Math.atan2(fx, fz), 0);
      q.setFromEuler(e);
      sc.set(1, 1, 1);
      m4.compose(ps, q, sc);
      tlPole.setMatrixAt(k, m4);
      // the head hangs at the end of the arm (local +x), its lenses 0.19 in front
      const l = {
        node: n,
        ns,
        k,
        x: x + TL_HX * fz + fx * 0.19,
        z: z - TL_HX * fx + fz * 0.19,
        q: q.clone(),
        s: '',
      };
      TL.list.push(l);
      // its two pedestrian faces: the +x one serves the crosswalk over the road of this post's own axis
      for (const side of [0, 1]) {
        off.set(side ? 0 : 0.374, TL_PH, side ? 0.374 : 0).applyQuaternion(q);
        ps.set(x + off.x, CURB + off.y, z + off.z);
        pq.copy(q);
        if (!side) pq.multiply(qX);
        m4.compose(ps, pq, sc);
        pedFaces.setMatrixAt(TL.pedList.length, m4);
        TL.pedList.push({ node: n, ns: side ? !ns : ns });
      }
      // the street name sign hung on the arm, facing the same traffic: it names the street they cross
      W_streetSign(x, z, fx, fz, ns ? W_AVENUES.length + roadJ(n.z) : roadI(n.x));
      tlBulbAt(l, 'g');
      l.s = ''; // so the first update colours every bulb
      addCol({ cx: x, cz: z, r: 0.15, y1: 6.8, noTop: true, noCam: true });
      k++;
    }
  }
  tlPole.castShadow = true;
  bulbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  W_split(tlPole, 600); // by area, so posts out of view are skipped (the bulbs keep one mesh: lights index into it)
  WORLD.add(bulbs);
  pedFaces.count = TL.pedList.length;
  WORLD.add(pedFaces);
  // shop signs and billboards
  const sg = new THREE.PlaneGeometry(1, 1);
  let ad = 0;
  const SIGN_COL = {
    clothes: ['#d6336c', '#fff'],
    barber: ['#1d4e89', '#fff'],
    mart: ['#2f9e44', '#fff'],
    diner: ['#f28b1d', '#fff'],
    pizza: ['#c92a2a', '#fff'],
    jewel: ['#5f3dc4', '#ffe066'],
    guns: ['#26221d', '#ff922b'],
    cars: ['#111', '#fff'],
    spray: ['#1098ad', '#fff'],
    hospital: ['#fff', '#d63031'],
    police: ['#1c3d7a', '#fff'],
    bank: ['#0b3d2e', '#f5d77a'],
    home: ['#333', '#fff'],
    airport: ['#0a6fb8', '#fff'],
    planes: ['#0a6fb8', '#fff'],
    boats: ['#0c8599', '#fff'],
    rico: ['#222', '#ffd23f'],
    fort: ['#2f3a23', '#efe4c4'],
    fire: ['#9b1219', '#f4d27a'],
    gas: ['#0f6b3a', '#ffd23f'],
    price: ['#121314', '#ffb21a'],
    wash: ['#1d6fd1', '#ffffff'],
  };
  for (const s of SIGNS) {
    if (s.billboard) {
      const m = new THREE.Mesh(
        sg,
        new THREE.MeshStandardMaterial({
          map: adTex(ad++),
          emissive: 0xffffff,
          emissiveMap: null,
          emissiveIntensity: 0,
          roughness: 0.6,
        }),
      );
      m.material.emissiveMap = m.material.map;
      NIGHT.signs.push(m.material);
      m.scale.set(s.w, s.w / 2, 1);
      m.position.set(s.x, s.y + s.w / 4 + 1, s.z);
      m.rotation.y = s.rot;
      const back = m.clone();
      back.rotation.y = s.rot + Math.PI;
      const posts = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.8, 0.3, 0.3), mat(0x555555));
      posts.position.set(s.x, s.y + 0.6, s.z);
      posts.rotation.y = s.rot;
      WORLD.add(m, back, posts);
      continue;
    }
    const c = SIGN_COL[s.type] || ['#222', '#fff'];
    const t = signTex(s.text, c[0], c[1]);
    const m = new THREE.Mesh(
      sg,
      new THREE.MeshStandardMaterial({
        map: t,
        emissive: 0xffffff,
        emissiveMap: t,
        emissiveIntensity: 0.05,
        roughness: 0.5,
      }),
    );
    NIGHT.signs.push(m.material);
    m.scale.set(s.w, s.w / 4, 1);
    m.position.set(s.x, s.y, s.z);
    m.rotation.y = s.rot;
    WORLD.add(m);
  }
}
const NIGHT = { signs: [] };
const TL = {};
/* A beach umbrella canopy, as on a real one: eight fabric panels stretched over ribs, the cloth sagging a
   little between them (so the ribs show as ridges), a shallow dome that steepens toward the rim, alternate
   panels white for stripes, and a short scalloped valance hanging round the edge. Built flat-shaded per panel,
   ~130 triangles. */
function W_umbrellaCanopy() {
  const NP = 8,
    R = 2.3,
    TOP = 3.02,
    RIM = 2.22,
    pos = [],
    colr = [];
  const pt = (a, r) => {
    // r: 0 at the apex, 1 at the rim; a: angle. Height falls slowly at first, then faster (a dome)
    const y = TOP - (TOP - RIM) * r ** 1.6;
    return [Math.cos(a) * r * R, y, Math.sin(a) * r * R];
  };
  const quad = (A, B, C, D, w) => {
    pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (let k = 0; k < 6; k++) colr.push(w, w, w);
  };
  const RINGS = [0, 0.4, 0.75, 1];
  for (let i = 0; i < NP; i++) {
    const a0 = (i / NP) * Math.PI * 2,
      a1 = ((i + 1) / NP) * Math.PI * 2,
      am = (a0 + a1) / 2,
      w = i % 2;
    // the middle of each panel sags in and down a little between its two ribs
    const sagPt = (r) => {
      const q = pt(am, r * 0.975);
      q[1] -= 0.07 * r;
      return q;
    };
    for (let k = 0; k < RINGS.length - 1; k++) {
      const r0 = RINGS[k],
        r1 = RINGS[k + 1];
      quad(pt(a0, r0), pt(a0, r1), sagPt(r1), sagPt(r0), w);
      quad(sagPt(r0), sagPt(r1), pt(a1, r1), pt(a1, r0), w);
    }
    // valance: a short skirt under the rim, its hem scalloped (deepest under the middle of the panel)
    const e0 = pt(a0, 1),
      em = sagPt(1),
      e1 = pt(a1, 1);
    const h0 = [e0[0], e0[1] - 0.12, e0[2]],
      hm = [em[0], em[1] - 0.26, em[2]],
      h1 = [e1[0], e1[1] - 0.12, e1[2]];
    quad(e0, h0, hm, em, w);
    quad(em, hm, h1, e1, w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.computeVertexNormals();
  return g;
}
// merge parts into one geometry, keeping each part's index: a corner shared by several triangles is stored
// once. (It used to un-index every part first, about three times the vertices, which every prop baked into
// the city paid for at load and in memory: the ~430 hydrants alone came to 430,000 vertices.)
function mergeGeos(list) {
  let nv = 0,
    ni = 0;
  for (const g of list) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const p = new Float32Array(nv * 3),
    n = new Float32Array(nv * 3),
    u = new Float32Array(nv * 2),
    cl = list.every((g) => g.attributes.color) ? new Float32Array(nv * 3) : null, // vertex colours, if all have them
    idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0,
    oi = 0;
  for (const g of list) {
    const P = g.attributes.position,
      N = g.attributes.normal,
      U = g.attributes.uv,
      c = P.count;
    for (let k = 0; k < c; k++) {
      const i = (ov + k) * 3;
      p[i] = P.getX(k);
      p[i + 1] = P.getY(k);
      p[i + 2] = P.getZ(k);
      n[i] = N.getX(k);
      n[i + 1] = N.getY(k);
      n[i + 2] = N.getZ(k);
      if (U) {
        u[(ov + k) * 2] = U.getX(k);
        u[(ov + k) * 2 + 1] = U.getY(k);
      }
      if (cl) {
        const C = g.attributes.color;
        cl[i] = C.getX(k);
        cl[i + 1] = C.getY(k);
        cl[i + 2] = C.getZ(k);
      }
    }
    if (g.index) {
      const I = g.index;
      for (let k = 0; k < I.count; k++) idx[oi + k] = ov + I.getX(k);
      oi += I.count;
    } else {
      for (let k = 0; k < c; k++) idx[oi + k] = ov + k;
      oi += c;
    }
    ov += c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  if (cl) g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
const W_TLC = new THREE.Color();
/* hide city chunks that are wholly beyond the fog (they would draw as flat fog colour anyway) */
const W_CULL = [];
function W_cullFar() {
  const f = scene.fog ? scene.fog.far * 1.05 : 1e9,
    p = camera.position;
  for (const m of W_CULL) {
    const s = m.geometry.boundingSphere,
      d = Math.max(0, p.distanceTo(s.center) - s.radius);
    m.visible = d < f;
  }
}
// the signal head on its mast arm: over the middle of the two lanes it serves, its middle lens 5.75 m up
const TL_HX = HW + 0.8 + 3.5,
  TL_HY = 5.75,
  TL_PH = 2.9; // the pedestrian heads' middle, up the post
const TL_Y = { r: 0.4, y: 0, g: -0.4 },
  TL_M4 = new THREE.Matrix4(),
  TL_P = new V3(),
  TL_S = new V3(1, 1, 1);
// move a light's glowing bulb onto the lens of its state (red on top, amber in the middle, green below)
function tlBulbAt(l, s) {
  l.s = s;
  TL_P.set(l.x, CURB + TL_HY + TL_Y[s], l.z);
  TL_M4.compose(TL_P, l.q, TL_S);
  TL.bulbs.setMatrixAt(l.k, TL_M4);
}
function updateTrafficLights(t) {
  W_cullFar();
  if (!TL.bulbs) return;
  // the walking figure while the road it crosses has red for 7 s more or longer (the walkers will not set off
  // with less), then the hand flashes until the traffic moves, and holds steady while it does
  const sym = TL.pedSym.array,
    flash = Math.floor(t * 2) % 2;
  let ch = false;
  for (let i = 0; i < TL.pedList.length; i++) {
    const h = TL.pedList[i],
      v =
        lightState(h.node, h.ns, t) !== 'r' ? 0 : lightState(h.node, h.ns, t + 7) === 'r' ? 1 : flash ? 0 : 2;
    if (sym[i] !== v) {
      sym[i] = v;
      ch = true;
    }
  }
  if (ch) TL.pedSym.needsUpdate = true;
  const c = W_TLC;
  let moved = false;
  for (const l of TL.list) {
    const s = lightState(l.node, l.ns, t);
    if (s === l.s) continue;
    tlBulbAt(l, s);
    c.set(s === 'g' ? 0x2bff88 : s === 'y' ? 0xffc21a : 0xff2a2a);
    TL.bulbs.setColorAt(l.k, c);
    moved = true;
  }
  if (!moved) return;
  TL.bulbs.instanceMatrix.needsUpdate = true;
  TL.bulbs.instanceColor.needsUpdate = true;
}

function finishBuckets() {
  for (const [k, gb] of BUCKETS) {
    if (!gb.v) {
      BUCKETS.delete(k); // asked for but never drawn into (a storefront with no board, say): no empty mesh
      continue;
    }
    const name = k.split('|')[0];
    GRS_learn(name, gb); // (where grass grows, ground.js)
    const m = new THREE.Mesh(gb.geometry(), matByName(name));
    BUCKETS.delete(k); // its build buffers can go now, not after the last bucket
    if (m.geometry.boundingSphere.radius < 600) W_CULL.push(m);
    m.castShadow = ![
      'sidewalk',
      'plaza',
      'grass',
      'lot',
      'marks',
      'drive',
      'path',
      'curb',
      'rail',
      'chain',
      'shopsign',
      'rock',
      'sand',
      'drygrass',
      'trail',
      'worn',
      'bldgnum',
    ].includes(name);
    m.receiveShadow = true;
    WORLD.add(m);
  }
  BUCKETS.clear();
}

/* ---------------- streetscape, greenery and shore details ---------------- */
const W_MANHOLES = [],
  W_TACTILE = [];
const W_CURBC = col3(0xc4c0b8),
  W_DRAIN = col3(0x26282a),
  W_GRATE = col3(0x3b3833);
const W_FURN = { bench: [], bin: [], hydrant: [], planter: [], shelter: [], parkBench: [] };
/* points that are already taken on sidewalks and in parks: lamps, trees, doors, ramps */
const W_OCC = new Map();
const W_occKey = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4);
function W_occAdd(x, z, r) {
  const k = W_occKey(x, z);
  let a = W_OCC.get(k);
  if (!a) W_OCC.set(k, (a = []));
  a.push(x, z, r);
}
function W_occFree(x, z, r) {
  const cx = Math.floor(x / 4),
    cz = Math.floor(z / 4);
  for (let i = cx - 2; i <= cx + 2; i++)
    for (let j = cz - 2; j <= cz + 2; j++) {
      const a = W_OCC.get(i * 100003 + j);
      if (!a) continue;
      for (let k = 0; k < a.length; k += 3) if (d2(x, z, a[k], a[k + 1]) < (r + a[k + 2]) ** 2) return false;
    }
  return true;
}
/* split one big InstancedMesh into a few by area so off-screen parts are culled
   (r149 never frustum-culls an InstancedMesh, and a city of trees drawn twice for shadows is costly) */
function W_split(src, size) {
  size = size || 450;
  const groups = new Map(),
    m = new THREE.Matrix4(),
    v = new V3(),
    c = new THREE.Color();
  for (let k = 0; k < src.count; k++) {
    src.getMatrixAt(k, m);
    v.setFromMatrixPosition(m);
    const key = Math.floor(v.x / size) * 1000 + Math.floor(v.z / size);
    let a = groups.get(key);
    if (!a) groups.set(key, (a = []));
    a.push(k);
  }
  const geo = src.geometry;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const gs = geo.boundingSphere,
    out = [];
  for (const idx of groups.values()) {
    const g = new THREE.BufferGeometry(); // shares the attribute buffers
    for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
    if (geo.index) g.setIndex(geo.index);
    const im = new THREE.InstancedMesh(g, src.material, idx.length);
    const box = new THREE.Box3();
    let rad = 0;
    idx.forEach((k, i) => {
      src.getMatrixAt(k, m);
      im.setMatrixAt(i, m);
      if (src.instanceColor) {
        src.getColorAt(k, c);
        im.setColorAt(i, c);
      }
      v.copy(gs.center).applyMatrix4(m);
      box.expandByPoint(v);
      rad = Math.max(rad, gs.radius * m.getMaxScaleOnAxis());
    });
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingSphere.radius += rad;
    im.frustumCulled = true;
    im.castShadow = src.castShadow;
    im.receiveShadow = src.receiveShadow;
    im.customDepthMaterial = src.customDepthMaterial;
    im.renderOrder = src.renderOrder;
    W_CULL.push(im);
    WORLD.add(im);
    out.push(im);
  }
  return out;
}
const W_bn = new THREE.Matrix3();
/* append a transformed copy of a small geometry to a merged city bucket. The transform is written out by hand
   on the raw arrays (it ran through Vector3 calls per corner, the slowest part of building the city) */
function W_bake(geo, bucket, x, z, mtx, col) {
  const g = gbAt(bucket, x, z),
    P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    U = geo.attributes.uv ? geo.attributes.uv.array : null,
    nv = geo.attributes.position.count,
    base = g.v,
    e = mtx.elements,
    gp = g.p,
    gn = g.n,
    gu = g.u,
    gc = g.c;
  const b = W_bn.getNormalMatrix(mtx).elements;
  for (let k = 0; k < nv; k++) {
    const i = k * 3,
      px = P[i],
      py = P[i + 1],
      pz = P[i + 2],
      nx = N[i],
      ny = N[i + 1],
      nz = N[i + 2];
    gp.push(
      e[0] * px + e[4] * py + e[8] * pz + e[12],
      e[1] * px + e[5] * py + e[9] * pz + e[13],
      e[2] * px + e[6] * py + e[10] * pz + e[14],
    );
    const mx = b[0] * nx + b[3] * ny + b[6] * nz,
      my = b[1] * nx + b[4] * ny + b[7] * nz,
      mz = b[2] * nx + b[5] * ny + b[8] * nz,
      l = Math.hypot(mx, my, mz) || 1;
    gn.push(mx / l, my / l, mz / l);
    if (U) gu.push(U[k * 2], U[k * 2 + 1]);
    else gu.push(0, 0);
    gc.push(col.r, col.g, col.b);
  }
  if (geo.index) {
    const I = geo.index.array;
    for (let k = 0; k < I.length; k++) g.ix.push(base + I[k]);
  } else for (let k = 0; k < nv; k++) g.ix.push(base + k);
  g.v += nv;
}
/* a steady 0..1 from a position: varies the details of houses without drawing on the city's random sequence
   (drawing on it would reshuffle every building made after them) */
const W_hash = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/* flat roofs as they really are, not all one grey: the white "cool roof" membrane on many (as Florida's codes
   encourage), light grey and older darker grey on others, warm gravel ballast on a few */
const W_ROOF_COLS = [0xffffff, 0xffffff, 0xf2f2ee, 0xc4c5c3, 0xbfbfbf, 0x8e9092, 0xc9b28c, 0xa89a82];
const W_roofCol = (x, z) => col3(W_ROOF_COLS[Math.floor(W_hash(x * 0.37, z * 0.41) * W_ROOF_COLS.length)]);
/* a house's wall leaves the second window along on the ground floor out (counted from where the wall's pattern
   starts, GB.box): the front door goes there */
const W_doorX = (x0, x1, front) => {
  const e = ((x1 - x0) / Math.max(1, Math.round((x1 - x0) / FAC_KIND.house.cell[0]))) * 1.5;
  return front < 0 ? x1 - e : x0 + e;
};
/* a pitched roof's edges, as on a real house: white fascia boards along the eaves with aluminium gutters on
   them and a downspout from each end back to the wall and down it, and under each gable overhang a soffit
   and a rake board along the sloping edge (the roof was bare planes: open sky showed under the overhangs) */
function W_roofEdges(x0, z0, x1, z1, top, rh, ov) {
  const tr = gbAt('trim', x0, z0),
    fw = col3(0xf2f0ea),
    gu = col3(0xe6e6e2),
    X0 = x0 - ov,
    X1 = x1 + ov,
    Z0 = z0 - ov,
    Z1 = z1 + ov,
    zc = (z0 + z1) / 2;
  for (const s of [-1, 1]) {
    const ze = s < 0 ? Z0 : Z1,
      zw = s < 0 ? z0 : z1;
    tr.box(X0, top - 0.2, ze - 0.025, X1, top + 0.03, ze + 0.025, fw, 4, 4, { bottom: true });
    const g0 = ze + s * 0.025,
      g1 = ze + s * 0.16;
    tr.box(X0, top - 0.19, Math.min(g0, g1), X1, top - 0.05, Math.max(g0, g1), gu, 4, 4, { bottom: true });
    for (const x of [x0 + 0.3, x1 - 0.3]) {
      const a = ze + s * 0.06,
        b = ze + s * 0.14;
      if (SET.quality !== 'low') {
        // the elbows from the gutter back under the eave to the wall
        tr.box(x - 0.04, top - 0.3, Math.min(a, b), x + 0.04, top - 0.19, Math.max(a, b), gu, 4, 4);
        tr.box(x - 0.04, top - 0.38, Math.min(zw, b), x + 0.04, top - 0.3, Math.max(zw, b), gu, 4, 4, {
          bottom: true,
        });
      }
      const w0 = zw + s * 0.01,
        w1 = zw + s * 0.09;
      tr.box(x - 0.04, CURB, Math.min(w0, w1), x + 0.04, top - 0.3, Math.max(w0, w1), gu, 4, 4);
    }
    // gable overhangs: soffit under each slope, rake board along its edge
    for (const [xa, xb, e] of [
      [X0, x0, -1],
      [x1, X1, 1],
    ]) {
      W_faceTo(tr, [xa, top, ze], [xb - xa, 0, 0], [0, rh, zc - ze], 0, -1, 0, 1, 1, fw);
      const xr = e < 0 ? X0 : X1;
      W_faceTo(tr, [xr, top - 0.2, ze], [0, rh, zc - ze], [0, 0.2, 0], e, 0, 0, 1, 1, fw);
    }
  }
}
/* the front of a suburban house (it had no door at all): a panelled door in a white casing with its knob and
   porch lamp, a concrete stoop, on most a columned portico with a little pediment, and on about half a brick
   chimney up the west gable */
/* an attached carport over the inner end of the driveway, as so many warm-climate suburbs have: a flat
   aluminium roof sheet hung from a ledger on the house wall (xw) and carried along the driveway's outer edge
   (xo) by a deep beam that is also the gutter, on three slim posts. White, or dark bronze at some houses, from
   the spot's hash (the world's random sequence is unchanged). It goes into the house's own trim bucket, so it
   costs no draw call; its roof keeps the camera underneath when you walk or drive in, and anything taller than
   about 2.5 m (a bus, an aircraft) cannot pass under it */
function W_carport(bx, bz, xw, xo, zc) {
  const tr = gbAt('trim', bx, bz),
    bronze = W_hash(xo * 0.9, zc * 1.3) < 0.3,
    pc = col3(bronze ? 0x4a3f35 : 0xf4f2ec),
    rc = col3(bronze ? 0x5d544b : 0xe2e1dc),
    za = zc - 3.2,
    zb = zc + 3.2,
    yb = CURB + 2.5, // the underside of the beam: the clearance
    yr = CURB + 2.74; // the top of the roof
  for (const z of [za + 0.12, zc, zb - 0.12]) {
    tr.box(xo - 0.17, CURB, z - 0.05, xo - 0.07, yb, z + 0.05, pc, 4, 4, { top: false });
    addCol({ x0: xo - 0.17, x1: xo - 0.07, z0: z - 0.05, z1: z + 0.05, y1: yb, noCam: true });
  }
  tr.box(xo - 0.22, yb, za, xo, yr, zb, pc, 4, 4, { bottom: true }); // beam and gutter
  tr.box(xw, yr - 0.06, za, xo - 0.22, yr, zb, rc, 4, 4, { bottom: true }); // the roof sheet
  tr.box(xw, yr - 0.24, za, xw + 0.06, yr - 0.06, zb, pc, 4, 4, { top: false }); // the ledger
  if (SET.quality !== 'low')
    // rafters under the sheet, wall to beam
    for (let z = za + 1.07; z < zb - 0.5; z += 1.07)
      tr.box(xw + 0.06, yr - 0.16, z - 0.025, xo - 0.22, yr - 0.06, z + 0.025, pc, 4, 4, { top: false });
  addCol({ x0: xw, x1: xo, z0: za, z1: zb, y0: yb, y1: yr });
}
/* a kerbside mailbox as US suburbs have them, at the lot's front edge zf beside the driveway, its door to the
   street (o: -1 north, 1 south): a standard box (47 x 16 cm, 22 cm high to the top of its arch) on a 4x4 post with
   its floor 1.05 m up, the red flag on the side, raised at some houses. Colours from the spot's hash, so the
   world's random sequence (and so everything else) is unchanged */
let W_MBOX = null;
/* a long prop's collider: a row of circles along its length (local x, turned by its heading as the props are
   placed), so its ends block as its middle does. A bench is 1.8 m long and a planter 1.5 m: each had one circle
   of 0.45 m, and you walked (and drove) through their ends */
function W_colRow(x, z, h, xs, r, y1) {
  const c = Math.cos(h),
    s = Math.sin(h);
  for (const u of xs) addCol({ cx: x + u * c, cz: z - u * s, r, y1, noCam: true, lamp: true });
}
function W_mailbox(x, zf, o) {
  const lo = SET.quality === 'low';
  if (!W_MBOX || W_MBOX.lo !== lo) {
    const arch = new THREE.CylinderGeometry(0.08, 0.08, 0.47, lo ? 4 : 8, 1, false, Math.PI / 2, Math.PI);
    arch.rotateX(Math.PI / 2);
    const door = new THREE.CylinderGeometry(0.086, 0.086, 0.014, lo ? 4 : 8, 1, false, Math.PI / 2, Math.PI);
    door.rotateX(Math.PI / 2);
    W_MBOX = { lo, arch, door };
  }
  const tr = gbAt('trim', x, zf),
    h = W_hash(x * 1.7, zf * 0.9),
    h2 = W_hash(zf * 1.3, x * 0.7),
    body = col3(h < 0.55 ? 0x1b1c1e : h < 0.75 ? 0x9aa0a4 : h < 0.88 ? 0x2f4a38 : 0xeeeeea),
    post = col3(h2 < 0.5 ? 0xf4f2ec : h2 < 0.85 ? 0x6b4a32 : 0x1d1f22),
    red = col3(0xc0281f),
    zd = zf - o * 0.02, // the door's face
    zb = zd - o * 0.47, // the back
    z = (a, b) => [Math.min(a, b), Math.max(a, b)],
    y0 = CURB + 1.03,
    M = new THREE.Matrix4();
  let [za, zz] = z(zd - o * 0.36, zd - o * 0.27);
  tr.box(x - 0.045, CURB, za, x + 0.045, y0 - 0.03, zz, post, 4, 4); // the post
  [za, zz] = z(zd - o * 0.06, zb + o * 0.02);
  tr.box(x - 0.07, y0 - 0.03, za, x + 0.07, y0, zz, post, 4, 4); // the board the box sits on
  [za, zz] = z(zd, zb);
  tr.box(x - 0.08, y0, za, x + 0.08, y0 + 0.14, zz, body, 4, 4, { bottom: true });
  W_bake(W_MBOX.arch, 'trim', x, zf, M.makeTranslation(x, y0 + 0.14, (zd + zb) / 2), body);
  // the door, a little larger than the box, with its latch
  [za, zz] = z(zd, zd + o * 0.014);
  tr.box(x - 0.086, y0 - 0.005, za, x + 0.086, y0 + 0.14, zz, body, 4, 4, { bottom: true });
  W_bake(W_MBOX.door, 'trim', x, zf, M.makeTranslation(x, y0 + 0.14, zd + o * 0.007), body);
  if (!lo) {
    [za, zz] = z(zd + o * 0.014, zd + o * 0.03);
    tr.box(x - 0.012, y0 + 0.17, za, x + 0.012, y0 + 0.21, zz, col3(0x8a8f94), 4, 4);
  }
  // the flag, on the side away from the driveway: down along the box, or up for outgoing mail
  const fx = x - 0.08,
    up = W_hash(x * 0.3, zf * 2.1) < 0.2;
  if (up) {
    [za, zz] = z(zb + o * 0.1, zb + o * 0.125);
    tr.box(fx - 0.012, y0 + 0.06, za, fx, y0 + 0.36, zz, red, 4, 4, { bottom: true });
    [za, zz] = z(zb + o * 0.1, zb + o * 0.17);
    tr.box(fx - 0.012, y0 + 0.28, za, fx, y0 + 0.36, zz, red, 4, 4, { bottom: true });
  } else {
    [za, zz] = z(zb + o * 0.1, zb + o * 0.36);
    tr.box(fx - 0.012, y0 + 0.07, za, fx, y0 + 0.1, zz, red, 4, 4, { bottom: true });
    [za, zz] = z(zb + o * 0.29, zb + o * 0.37);
    tr.box(fx - 0.012, y0 + 0.07, za, fx, y0 + 0.15, zz, red, 4, 4, { bottom: true });
  }
  [za, zz] = z(zd, zb);
  addCol({ x0: x - 0.1, x1: x + 0.1, z0: za, z1: zz, y1: y0 + 0.24, noCam: true });
}
function W_houseFront(x0, z0, x1, z1, top, rh, front, roofCol) {
  const tr = gbAt('trim', x0, z0),
    hv = W_hash(x0, z0),
    zc = (z0 + z1) / 2,
    M = new THREE.Matrix4(),
    white = col3(0xf4f2ec);
  if (W_hash(z0, x0) < 0.5) {
    const brick = col3(wpickH([0x8a4d3c, 0x7a4636, 0x9a5a44], hv)),
      cap = col3(0xb8b4ac),
      yt = top + rh + 0.7;
    tr.box(x0 - 0.85, CURB, zc - 0.75, x0, top - 0.6, zc + 0.75, brick, 4, 4);
    tr.box(x0 - 0.85, top - 0.6, zc - 0.75, x0, top - 0.45, zc + 0.75, brick, 4, 4); // the shoulder
    tr.box(x0 - 0.65, top - 0.45, zc - 0.45, x0 - 0.1, yt, zc + 0.45, brick, 4, 4);
    tr.box(x0 - 0.72, yt, zc - 0.52, x0 - 0.03, yt + 0.1, zc + 0.52, cap, 4, 4, { bottom: true });
    tr.box(x0 - 0.48, yt + 0.1, zc - 0.12, x0 - 0.27, yt + 0.3, zc + 0.12, col3(0x3a3533), 4, 4);
    addCol({ x0: x0 - 0.85, x1: x0, z0: zc - 0.75, z1: zc + 0.75, y1: yt + 0.1 });
  }
  if (!front) return;
  const dx = W_doorX(x0, x1, front),
    zw = front < 0 ? z0 : z1,
    o = front, // outward
    zr = (a, b) => [Math.min(zw + o * a, zw + o * b), Math.max(zw + o * a, zw + o * b)],
    yb = CURB + 0.17, // the door sill, on the stoop
    dc = col3(wpickH([0x23384f, 0x7d2424, 0x2f4a38, 0x222222, 0xf0eee8, 0x2c6c6c], hv)),
    box = (xa, ya, a, xb, yb2, b, c) => {
      const [za, zb] = zr(a, b);
      tr.box(xa, ya, za, xb, yb2, zb, c, 4, 4);
    };
  // casing: two jambs and a head round the opening, the door set back in it
  box(dx - 0.62, yb, 0, dx - 0.5, yb + 2.26, 0.06, white);
  box(dx + 0.5, yb, 0, dx + 0.62, yb + 2.26, 0.06, white);
  box(dx - 0.68, yb + 2.14, 0, dx + 0.68, yb + 2.3, 0.07, white);
  box(dx - 0.5, yb, 0, dx + 0.5, yb + 2.14, 0.025, dc);
  if (SET.quality !== 'low') {
    // four panels, a shade lighter (darker on a white door), just proud of the door's face
    const pc = W_shade(dc, dc.r + dc.g + dc.b > 2 ? 0.9 : 1.14),
      zp = zw + o * 0.03;
    for (const [px, py] of [
      [-0.22, 0.22],
      [0.22, 0.22],
      [-0.22, 1.25],
      [0.22, 1.25],
    ]) {
      const ph = py > 1 ? 0.7 : 0.82;
      tr.face([dx + px - o * 0.16, yb + py, zp], [o * 0.32, 0, 0], [0, ph, 0], 0, 0, 1, 1, pc);
    }
  }
  box(dx + 0.36, yb + 0.92, 0.025, dx + 0.42, yb + 0.98, 0.09, col3(0xc9a24a)); // knob
  box(dx - 0.92, yb + 1.72, 0, dx - 0.78, yb + 2.02, 0.16, col3(0x2e2a26)); // porch lamp
  // concrete stoop, a step you can stand on
  box(dx - 0.9, CURB, 0, dx + 0.9, yb, 1.15, col3(0xc8c4bc));
  const [sa, sb] = zr(0, 1.15);
  addCol({ x0: dx - 0.9, x1: dx + 0.9, z0: sa, z1: sb, y1: yb, noCam: true });
  if (hv < 0.65) {
    // portico: two columns on the stoop holding a canopy with a pediment over the door
    const colG = new THREE.CylinderGeometry(0.08, 0.095, 2.43, 8, 1, true).translate(0, 2.43 / 2, 0);
    for (const sx of [-0.78, 0.78]) {
      const cz = zw + o * 1.0;
      W_bake(colG, 'trim', dx + sx, cz, M.makeTranslation(dx + sx, yb, cz), white);
      addCol({ cx: dx + sx, cz, r: 0.12, y1: yb + 2.43 });
    }
    colG.dispose();
    const yc = yb + 2.43;
    box(dx - 1.1, yc, 0, dx + 1.1, yc + 0.18, 1.3, white);
    const ze = zw + o * 1.3,
      ph = 0.42,
      tg = gbAt('tiles', x0, z0),
      rc = col3(roofCol || 0xffffff);
    W_faceUp(tg, [dx - 1.2, yc + 0.18, zw], [0, 0, ze - zw], [1.2, ph, 0], 1, 1, rc);
    W_faceUp(tg, [dx + 1.2, yc + 0.18, zw], [0, 0, ze - zw], [-1.2, ph, 0], 1, 1, rc);
    const a = [dx - 1.1, yc + 0.18, ze],
      b = [dx + 1.1, yc + 0.18, ze],
      t = [dx, yc + 0.18 + ph - 0.04, ze];
    if (o > 0) tr.tri(a, b, t, [0, 0, 1, 0, 0.5, 1], white);
    else tr.tri(b, a, t, [0, 0, 1, 0, 0.5, 1], white);
  }
}
const wpickH = (a, h) => a[Math.floor(h * a.length) % a.length];
/* a street name sign on a signal's mast arm (2.3 x 0.45 m, as real overhead ones), its top against the arm 6.3 m
   out from the post at (x, z), facing (fx, fz). Baked into the shop-sign mesh, so it lights up at night like
   the internally lit signs many cities hang there; on Low only where that mesh is already being drawn */
function W_streetSign(x, z, fx, fz, k) {
  if (SET.quality === 'low' && !BUCKETS.has(gbKey('shopsign', x, z))) return;
  const g = gbAt('shopsign', x, z),
    ax = fz,
    az = -fx, // along the arm
    cx = x + ax * 6.3,
    cz = z + az * 6.3,
    y0 = CURB + 6.04,
    f = W_streetUV(k),
    b = W_SIGN_BACK_UV;
  g.face(
    [cx - ax * 1.15 + fx * 0.012, y0, cz - az * 1.15 + fz * 0.012],
    [ax * 2.3, 0, az * 2.3],
    [0, 0.45, 0],
    f[0],
    f[1],
    f[2],
    f[3],
    WHITE,
  );
  g.face(
    [cx + ax * 1.15 - fx * 0.012, y0, cz + az * 1.15 - fz * 0.012],
    [-ax * 2.3, 0, -az * 2.3],
    [0, 0.45, 0],
    b[0],
    b[1],
    b[2],
    b[3],
    WHITE,
  );
}
function W_curbTop(x0, z0, x1, z1, skip) {
  // skip: sides that continue into the same merged zone (park, airport) get no kerb
  skip = skip || {};
  // light stone edge, painted into the (polygon-offset) markings mesh so it never fights the paving
  const g = gbAt('marks', x0, z0),
    y = CURB + 0.002,
    cc = W_CURBC,
    w = 0.3,
    L = x1 - x0,
    D = z1 - z0 - 2 * w;
  if (!skip.n) g.face([x0, y, z0 + w], [L, 0, 0], [0, 0, -w], 0, 0, L / 4, 0.3, cc);
  if (!skip.s) g.face([x0, y, z1], [L, 0, 0], [0, 0, -w], 0, 0, L / 4, 0.3, cc);
  if (!skip.w) g.face([x0, y, z0 + w], [0, 0, D], [w, 0, 0], 0, 0, D / 4, 0.3, cc);
  if (!skip.e) g.face([x1 - w, y, z0 + w], [0, 0, D], [w, 0, 0], 0, 0, D / 4, 0.3, cc);
}
/* a quad turned to face along (nx, ny, nz) whatever order its edges come in (u, v swap with them) */
function W_faceTo(g, o, U, V, nx, ny, nz, u1, v1, col) {
  const d =
    (U[1] * V[2] - U[2] * V[1]) * nx + (U[2] * V[0] - U[0] * V[2]) * ny + (U[0] * V[1] - U[1] * V[0]) * nz;
  if (d < 0) g.face(o, V, U, 0, 0, v1, u1, col);
  else g.face(o, U, V, 0, 0, u1, v1, col);
}
const W_faceUp = (g, o, U, V, u1, v1, col) => W_faceTo(g, o, U, V, 0, 1, 0, u1, v1, col);
/* a street tree as real ones grow (it was a straight pole holding up a ball): the trunk flares at the foot,
   tapers and forks at about 2.3 m into three limbs and a leader; the crown is a cluster of leafy masses round
   the ends of the limbs, gaps between them showing the wood, flatter underneath, lit on its top and outside
   and shaded underneath and in the middle (vertex colours, times each tree's own tint) */
function W_treeGeo() {
  const q = SET.quality,
    wood = [],
    Y = new V3(0, 1, 0),
    qq = new THREE.Quaternion();
  const limb = (x0, y0, z0, x1, y1, z1, r0, r1, sides) => {
    const d = new V3(x1 - x0, y1 - y0, z1 - z0),
      len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true).translate(0, len / 2, 0);
    g.applyQuaternion(qq.setFromUnitVectors(Y, d.normalize()));
    wood.push(g.translate(x0, y0, z0));
  };
  const ts = q === 'low' ? 5 : 7, // sides: trunk, limbs
    ls = q === 'low' ? 4 : 5;
  limb(0, -0.05, 0, 0.02, 0.4, 0, 0.32, 0.22, ts); // the flare where the roots spread
  limb(0.02, 0.4, 0, 0.07, 2.35, 0.02, 0.22, 0.16, ts);
  const ends = [];
  for (const [a, L, deg] of [
    [0.3, 2.15, 50],
    [2.45, 1.9, 44],
    [4.3, 2.05, 56],
  ]) {
    const t = (deg * Math.PI) / 180,
      ex = 0.07 + Math.cos(a) * Math.sin(t) * L,
      ey = 2.3 + Math.cos(t) * L,
      ez = 0.02 + Math.sin(a) * Math.sin(t) * L;
    limb(0.07, 2.25, 0.02, ex, ey, ez, 0.13, 0.05, ls);
    ends.push([ex, ey, ez, a]);
  }
  limb(0.07, 2.25, 0.02, -0.05, 5.0, 0.06, 0.12, 0.04, ls); // the leader, up the middle
  // the leafy masses: the top, one over each limb's end, and three filling between the limbs lower down
  const masses = [[-0.05, 5.6, 0.05, 1.55]];
  for (const [x, y, z, a] of ends)
    masses.push([x + Math.cos(a) * 0.25, y + 0.45, z + Math.sin(a) * 0.25, 1.36]);
  for (const [a, rr, y, r] of [
    [1.4, 1.5, 4.2, 1.1],
    [3.4, 1.35, 4.45, 1.16],
    [5.35, 1.55, 4.1, 1.04],
  ])
    masses.push([Math.cos(a) * rr, y, Math.sin(a) * rr, r]);
  // Low graphics (phones): the simplest shapes, 140 triangles a crown (the canopies were the biggest
  // triangle cost on Low, ~1,400 trees); Balanced rounds only the big masses
  const geos = masses.map(([x, y, z, r], bi) => {
    const g = new THREE.IcosahedronGeometry(r, q === 'low' || (q === 'medium' && bi > 3) ? 0 : 1),
      p = g.attributes.position,
      n = g.attributes.normal,
      col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const vx = p.getX(k),
        vy = p.getY(k),
        vz = p.getZ(k),
        l = Math.hypot(vx, vy, vz);
      n.setXYZ(k, vx / l, vy / l, vz / l); // smooth, even on the simplest shape
      // lumpy: clumps of leaves, two sizes
      const f =
        1 +
        0.13 * Math.sin(vx * 3.3 + bi * 1.7) * Math.cos(vz * 2.9 - vy * 1.4 + bi) +
        0.09 * Math.sin(vx * 7.1 - vz * 5.3 + bi * 2.3) * Math.sin(vy * 6.7 + vx * 2.1);
      const wx = x + vx * f,
        wy = y + vy * f * (vy < 0 ? 0.62 : 0.88),
        wz = z + vz * f;
      p.setXYZ(k, wx, wy, wz);
      // light: higher up, and facing out of the crown
      const cx = wx,
        cy = wy - 4.6,
        cz = wz,
        cl = Math.hypot(cx, cy, cz) || 1,
        out = Math.max(0, (vx * cx + vy * cy + vz * cz) / (l * cl)),
        up = Math.min(1, Math.max(0, (wy - 3.1) / 3.6)),
        kk = 0.42 + 0.36 * up + 0.34 * out;
      col[k * 3] = kk;
      col[k * 3 + 1] = kk;
      col[k * 3 + 2] = kk * 0.92;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  // Balanced and High: a shell of leaf cards round each mass (TX.leafCard, cut out), so the crown's edge is a
  // ragged fringe of leaf sprays with sky through it, as a real one is, not the smooth outline of the masses;
  // the masses shrink a little inside them to be the dense shade at the heart. The cards' normals point out from
  // the middle of the crown, so they light as one canopy, not as flat boards. (Their own seed: the world's
  // random sequence is not touched.) Low keeps the masses alone
  let cards = null;
  if (q !== 'low') {
    for (const g of geos) {
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const bi = geos.indexOf(g),
          [mx, my, mz] = masses[bi];
        p.setXYZ(k, mx + (p.getX(k) - mx) * 0.8, my + (p.getY(k) - my) * 0.8, mz + (p.getZ(k) - mz) * 0.8);
      }
      // (in the shade of the sprays round them)
      const cl = g.attributes.color;
      for (let k = 0; k < cl.count; k++) cl.setXYZ(k, cl.getX(k) * 0.8, cl.getY(k) * 0.8, cl.getZ(k) * 0.8);
    }
    let sd = 977;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646;
    const pos = [],
      nor = [],
      uv = [],
      col = [],
      idx = [],
      n = new V3(),
      U = new V3(),
      W = new V3(),
      c = new V3(),
      v = new V3();
    masses.forEach(([x, y, z, r], bi) => {
      const N = (q === 'high' ? 12 : 8) + (bi === 0 ? 4 : 0);
      for (let i = 0; i < N; i++) {
        // out from the mass, more up and round the sides than down under it
        const th = rnd() * Math.PI * 2,
          cy = -0.4 + rnd() * 1.4,
          sr = Math.sqrt(Math.max(0, 1 - cy * cy));
        n.set(Math.cos(th) * sr, cy, Math.sin(th) * sr);
        c.set(x + n.x * r * 0.78, y + n.y * r * (n.y < 0 ? 0.52 : 0.8), z + n.z * r * 0.78);
        // the card faces out, give or take, turned about its own middle at random
        n.x += (rnd() - 0.5) * 0.9;
        n.y += (rnd() - 0.5) * 0.9;
        n.z += (rnd() - 0.5) * 0.9;
        n.normalize();
        U.set(0, 1, 0).cross(n);
        if (U.lengthSq() < 1e-4) U.set(1, 0, 0);
        U.normalize();
        W.copy(n).cross(U).normalize();
        const a = rnd() * Math.PI * 2,
          ca = Math.cos(a),
          sa = Math.sin(a),
          s = r * (1.15 + rnd() * 0.45);
        const ux = (U.x * ca + W.x * sa) * s,
          uy = (U.y * ca + W.y * sa) * s,
          uz = (U.z * ca + W.z * sa) * s,
          wx = (W.x * ca - U.x * sa) * s,
          wy = (W.y * ca - U.y * sa) * s,
          wz = (W.z * ca - U.z * sa) * s;
        const base = pos.length / 3;
        for (const [f, h, tu, tv] of [
          [-0.5, -0.5, 0, 0],
          [0.5, -0.5, 1, 0],
          [0.5, 0.5, 1, 1],
          [-0.5, 0.5, 0, 1],
        ]) {
          const px = c.x + ux * f + wx * h,
            py = c.y + uy * f + wy * h,
            pz = c.z + uz * f + wz * h;
          pos.push(px, py, pz);
          v.set(px, py - 4.6, pz).normalize();
          nor.push(v.x, v.y, v.z);
          uv.push(tu, tv);
          const up = Math.min(1, Math.max(0, (py - 3.1) / 3.6)),
            kk = 0.5 + 0.32 * up;
          col.push(kk, kk, kk * 0.92);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    });
    cards = new THREE.BufferGeometry();
    cards.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cards.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    cards.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    cards.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    cards.setIndex(idx);
  }
  return { trunk: mergeGeos(wood), crown: mergeGeos(geos), cards };
}

/* ---------------- the cargo port on the south shore, below the industrial district ---------------- */
const W_PORT = { x0: RX[10] - 10, x1: RX[14] - 20 };
const W_BOLLARDS = [],
  W_RWYLIGHTS = [];
function W_harbour() {
  const x0 = W_PORT.x0,
    x1 = W_PORT.x1,
    z0 = CITY.z1,
    z1 = LAND.z1;
  // concrete apron over the sand, and a stone quay edge with a capping beam
  gbAt('drive', x0, z1).face(
    [x0, 0.02, z1],
    [x1 - x0, 0, 0],
    [0, 0, z0 - z1],
    x0 / 20,
    -z1 / 20,
    x1 / 20,
    -z0 / 20,
    col3(0xc9c4bb),
  );
  gbAt('curb', x0, z1).box(x0, -3.2, z1 - 0.6, x1, 0.25, z1 + 0.4, WHITE, 4, 1);
  for (let x = x0 + 6; x < x1 - 4; x += 14) W_BOLLARDS.push({ x, z: z1 - 0.1 });
  // painted lane lines on the apron
  const mg = gbAt('marks', x0, z1),
    yl = col3(0xe8b923);
  mg.face([x0 + 2, 0.03, z1 - 8], [x1 - x0 - 4, 0, 0], [0, 0, -0.2], 0, 0, 1, 1, yl);
  mg.face([x0 + 2, 0.03, z0 + 6], [x1 - x0 - 4, 0, 0], [0, 0, -0.2], 0, 0, 1, 1, yl);
  // two ship-to-shore gantry cranes on rails, booms over the water
  const tg = gbAt('trim', x0, z1);
  for (const cxk of [0.3, 0.62]) {
    const cx = x0 + (x1 - x0) * cxk,
      c = col3(cxk < 0.5 ? 0xd9622b : 0x2f6fae),
      dark = col3(0x3a3f44),
      za = z1 - 26,
      zb = z1 - 4,
      H = 34;
    for (const sx of [-7, 7])
      for (const zz of [za, zb]) {
        tg.box(cx + sx - 0.6, 0.02, zz - 0.6, cx + sx + 0.6, H, zz + 0.6, c, 2, 2);
        addCol({ x0: cx + sx - 0.7, x1: cx + sx + 0.7, z0: zz - 0.7, z1: zz + 0.7, y1: H });
        tg.box(cx + sx - 0.9, 0.02, zz - 1.2, cx + sx + 0.9, 1.2, zz + 1.2, dark, 2, 2);
      }
    for (const sx of [-7, 7])
      tg.box(cx + sx - 0.5, H - 1.2, za, cx + sx + 0.5, H, zb, c, 2, 2, { bottom: true });
    tg.box(cx - 7.5, 12, za - 0.4, cx + 7.5, 13.2, za + 0.4, c, 2, 2, { bottom: true });
    tg.box(cx - 7.5, 12, zb - 0.4, cx + 7.5, 13.2, zb + 0.4, c, 2, 2, { bottom: true });
    tg.box(cx - 7.5, H, za - 0.6, cx + 7.5, H + 1.4, za + 0.6, c, 2, 2, { bottom: true });
    tg.box(cx - 7.5, H, zb - 0.6, cx + 7.5, H + 1.4, zb + 0.6, c, 2, 2, { bottom: true });
    // boom out over the water and a back-reach over the apron
    tg.box(cx - 1.6, H + 1.4, za - 18, cx + 1.6, H + 3.4, zb + 36, c, 2, 2, { bottom: true });
    tg.box(cx - 2.4, H + 3.4, za - 2, cx + 2.4, H + 7, za + 6, col3(0xe9e6df), 2, 2);
    tg.box(cx - 1.4, H + 0.4, zb + 6, cx + 1.4, H + 1.4, zb + 9, dark, 2, 2, { bottom: true });
    tg.box(cx - 0.4, H + 3.4, zb - 2, cx + 0.4, H + 14, zb, c, 2, 2);
  }
  // container stacks waiting on the apron
  const cc = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910, 0x566573, 0x9c6b30, 0xe0e0e0];
  for (let r = 0; r < 4; r++)
    for (let x = x0 + 8; x < x1 - 14; x += 13.5) {
      if (wrng() < 0.3) continue;
      W_containers(x, z0 + 12 + r * 3, randiW(1, 4), cc, 0.02);
    }
  // a cargo ship alongside: hull, raised bow, bridge house and a deck load of boxes
  const sx0 = x0 + 40,
    sx1 = x1 - 30,
    sz0 = z1 + 6,
    sz1 = z1 + 30,
    hull = col3(0x23384f),
    deckY = 5;
  tg.box(sx0, -3, sz0, sx1, deckY, sz1, hull, 4, 4);
  tg.box(sx0 - 0.04, -3, sz0 - 0.04, sx1, -0.4, sz1 + 0.04, col3(0x8a2f2a), 4, 4, { top: false });
  const mz = (sz0 + sz1) / 2;
  tg.tri([sx1, deckY, sz0], [sx1 + 16, deckY + 1, mz], [sx1, -3, sz0], [0, 0, 1, 0, 0, 1], hull);
  tg.tri([sx1, deckY, sz1], [sx1, -3, sz1], [sx1 + 16, deckY + 1, mz], [0, 0, 1, 0, 0, 1], hull);
  tg.tri([sx1 + 16, deckY + 1, mz], [sx1, -3, sz1], [sx1, -3, sz0], [0, 0, 1, 0, 0, 1], hull);
  tg.tri([sx1, deckY, sz0], [sx1, deckY, sz1], [sx1 + 16, deckY + 1, mz], [0, 0, 1, 0, 0, 1], col3(0x6b6f73));
  tg.box(sx0 + 2, deckY, sz0 + 3, sx0 + 14, deckY + 12, sz1 - 3, col3(0xf1efe9), 4, 4);
  tg.box(sx0 + 1, deckY + 12, sz0 + 1, sx0 + 15, deckY + 12.6, sz1 - 1, col3(0xf1efe9), 4, 4, {
    bottom: true,
  });
  tg.box(sx0 + 6, deckY + 12.6, mz - 1.2, sx0 + 9, deckY + 18, mz + 1.2, col3(0x2b2f33), 2, 2);
  addCol({ x0: sx0, x1: sx1 + 8, z0: sz0, z1: sz1, y0: -5, y1: deckY });
  addCol({ x0: sx0 + 2, x1: sx0 + 14, z0: sz0 + 3, z1: sz1 - 3, y0: deckY - 1, y1: deckY + 12 });
  for (let x = sx0 + 18; x < sx1 - 12; x += 12.6)
    for (let r = 0; r < 8; r++)
      if (wrng() < 0.85) W_containers(x, sz0 + 2 + r * 2.5, randiW(1, 3), cc, deckY);
}

function W_greenery() {
  W_harbour();
  // reserve lamps, traffic-light corners, doors and ramps first
  for (const l of LAMPS) W_occAdd(l.x, l.z, 0.8);
  for (const p of PLACES) if (p.door) W_occAdd(p.door.x, p.door.z, 4);
  for (const r of RAMPS) W_occAdd(r.x + (r.dx * r.len) / 2, r.z + (r.dz * r.len) / 2, r.len / 2 + 4);
  // street trees and palms at the curb, on every street-facing side of city blocks
  for (const b of PED_BLOCKS) {
    const z = zone(b.i, b.j);
    const x0 = b.x0 - 2,
      x1 = b.x1 + 2,
      z0 = b.z0 - 2,
      z1 = b.z1 + 2;
    const off = 1.0,
      palms = z === 'beach' || (z !== 'suburb' && wrng() < 0.5),
      step = z === 'suburb' ? 22 : 16;
    const side = (ax, az, dx, dz, L) => {
      for (let t = 11 + wr(0, 4); t < L - 11; t += step + wr(-2, 3)) {
        const x = ax + dx * t,
          y = az + dz * t;
        if (wrng() < (z === 'downtown' ? 0.35 : 0.3) || !W_occFree(x, y, 2.2)) continue;
        W_occAdd(x, y, 1.2);
        if (palms) PALMS.push({ x, z: y, s: wr(0.7, 1) });
        else {
          TREES.push({ x, z: y, s: wr(0.65, 0.85) });
          // an iron tree grate set into the paving
          if (z !== 'suburb')
            gbAt('marks', x, y).face(
              [x - 0.7, CURB + 0.004, y + 0.7],
              [1.4, 0, 0],
              [0, 0, -1.4],
              0,
              0,
              1,
              1,
              W_GRATE,
            );
        }
      }
    };
    if (z === 'industrial') continue;
    side(x0, z0 + off, 1, 0, x1 - x0);
    side(x0, z1 - off, 1, 0, x1 - x0);
    side(x0 + off, z0, 0, 1, z1 - z0);
    side(x1 - off, z0, 0, 1, z1 - z0);
  }
  // the north and west coast: a promenade with palms, lamps and benches, parkland inland, rocks at the water
  const pg = gbAt('path', 0, 0);
  const north = { x0: LAND.x0 + 14, x1: CITY.x1 - 2, z: LAND.z0 + 12 },
    west = { z0: LAND.z0 + 14, z1: LAND.z1 - 8, x: LAND.x0 + 12 };
  const y = 0.012;
  pg.face(
    [north.x0, y, north.z + 2.5],
    [north.x1 - north.x0, 0, 0],
    [0, 0, -5],
    0,
    0,
    (north.x1 - north.x0) / 8,
    5 / 8,
    WHITE,
  );
  pg.face(
    [west.x - 2.5, y, west.z0],
    [0, 0, west.z1 - west.z0],
    [5, 0, 0],
    0,
    0,
    (west.z1 - west.z0) / 8,
    5 / 8,
    WHITE,
  );
  for (let x = north.x0 + 10; x < north.x1 - 5; x += 15) {
    if (W_occFree(x, north.z + 4.5, 2))
      PALMS.push({ x, z: north.z + 4.5 + wr(-0.5, 0.5), s: wr(0.85, 1.15) });
    if (Math.round(x - north.x0) % 30 < 15 && W_occFree(x + 7, north.z - 3, 1.5)) {
      LAMPS.push({ x: x + 7, z: north.z - 3.4, r: 0, y: 0 });
      W_occAdd(x + 7, north.z - 3.4, 1);
    } else if (wrng() < 0.6 && W_occFree(x + 7, north.z - 3.4, 1.5))
      W_FURN.parkBench.push({ x: x + 7, z: north.z - 3.4, h: Math.PI, y: 0 });
  }
  for (let z = west.z0 + 10; z < west.z1 - 5; z += 15) {
    if (W_occFree(west.x + 4.5, z, 2)) PALMS.push({ x: west.x + 4.5 + wr(-0.5, 0.5), z, s: wr(0.85, 1.15) });
    if (Math.round(z - west.z0) % 30 < 15 && W_occFree(west.x - 3.4, z + 7, 1.5)) {
      LAMPS.push({ x: west.x - 3.4, z: z + 7, r: Math.PI / 2, y: 0 });
      W_occAdd(west.x - 3.4, z + 7, 1);
    } else if (wrng() < 0.6 && W_occFree(west.x - 3.4, z + 7, 1.5))
      W_FURN.parkBench.push({ x: west.x - 3.4, z: z + 7, h: -Math.PI / 2, y: 0 });
  }
  // benches along the beach boardwalk, looking out to sea
  for (let z = LAND.z0 + 30; z < LAND.z1 - 30; z += 26) {
    const x = CITY.x1 + 5.2;
    if (!W_occFree(x, z, 1.6)) continue;
    W_FURN.parkBench.push({ x, z, h: Math.PI / 2, y: CURB });
    W_occAdd(x, z, 1);
  }
  // clumps of trees on the green belt between the promenade and the city
  for (let k = 0; k < 170; k++) {
    let x, z;
    if (k % 2) {
      x = wr(north.x0, CITY.x1 - 10);
      z = wr(north.z + 9, CITY.z0 - 8);
    } else {
      x = wr(west.x + 9, CITY.x0 - 8);
      z = wr(west.z0, west.z1);
    }
    if (!W_occFree(x, z, 3)) continue;
    W_occAdd(x, z, 1.5);
    TREES.push({ x, z, s: wr(0.9, 1.5) });
  }
  // ---- the amusement pier: railings both sides and lamps ----
  const pier = PIERS.find((p) => p.x1 - p.x0 > 100);
  if (pier) {
    const rg = gbAt('rail', pier.x0, pier.z0),
      rc = col3(0xf2f2f2),
      y = pier.top,
      L = pier.x1 - (LAND.x1 + 2);
    for (const z of [pier.z0 + 0.1, pier.z1 - 0.1])
      rg.face([LAND.x1 + 2, y, z], [L, 0, 0], [0, 1.1, 0], 0, 0, L / 1.4, 1, rc);
    rg.face(
      [pier.x1 - 0.1, y, pier.z0],
      [0, 0, pier.z1 - pier.z0],
      [0, 1.1, 0],
      0,
      0,
      (pier.z1 - pier.z0) / 1.4,
      1,
      rc,
    );
    for (let x = LAND.x1 + 12; x < pier.x1 - 4; x += 24) {
      if (Math.abs(x - (LAND.x1 + 90)) < 16) continue;
      LAMPS.push({ x, z: pier.z0 + 0.5, r: 0, y });
      LAMPS.push({ x: x + 12, z: pier.z1 - 0.5, r: Math.PI, y });
    }
  }
  // lamps along the marina boardwalk
  const mp = PIERS.find((p) => p.z1 - p.z0 > 100);
  if (mp)
    for (let z = mp.z0 + 10; z < mp.z1 - 5; z += 40)
      LAMPS.push({ x: mp.x0 + 0.4, z, r: Math.PI / 2, y: mp.top });
  // park: lamps and benches along the two paths
  const px0 = RX[7] + HW,
    px1 = RX[9] - HW,
    pz0 = RZ[5] + HW,
    pz1 = RZ[7] - HW,
    pcx = (px0 + px1) / 2,
    pcz = (pz0 + pz1) / 2;
  for (let t = -1; t <= 1; t += 2)
    for (let d = 26; d < (px1 - px0) / 2 - 8; d += 22) {
      W_FURN.parkBench.push({ x: pcx + t * d, z: pcz - 3.9, h: 0, y: CURB });
      W_FURN.parkBench.push({ x: pcx + t * d + 11, z: pcz + 3.9, h: Math.PI, y: CURB });
      LAMPS.push({ x: pcx + t * d + 5.5, z: pcz - 3.8, r: 0 });
    }
  for (let t = -1; t <= 1; t += 2)
    for (let d = 26; d < (pz1 - pz0) / 2 - 8; d += 22) {
      W_FURN.parkBench.push({ x: pcx - 3.9, z: pcz + t * d, h: Math.PI / 2, y: CURB });
      W_FURN.parkBench.push({ x: pcx + 3.9, z: pcz + t * d + 11, h: -Math.PI / 2, y: CURB });
      LAMPS.push({ x: pcx + 3.8, z: pcz + t * d + 5.5, r: -Math.PI / 2 });
    }
}

function W_details() {
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    sc = new V3(),
    ps = new V3(),
    e = new THREE.Euler();
  const inst = (geo, material, list, place, shadow, color) => {
    if (!list.length) return null;
    if (typeof material === 'string') {
      // bake into the merged city buckets: no extra draw calls at all
      list.forEach((it, k) => {
        place(it, k);
        W_bake(geo, material, ps.x, ps.z, m4, typeof color === 'function' ? color(it) : color || WHITE);
      });
      return null;
    }
    const m = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((it, k) => {
      place(it, k);
      m.setMatrixAt(k, m4);
      if (color) m.setColorAt(k, color(it));
    });
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return W_split(m, 800);
  };
  const at = (x, y, z, h, s) => {
    e.set(0, h || 0, 0);
    q.setFromEuler(e);
    sc.set(s || 1, s || 1, s || 1);
    ps.set(x, y, z);
    m4.compose(ps, q, sc);
  };

  NIGHT.signs.push(WMAT.shopsign);

  // ---- rooftop water tanks and aerials ----
  const tankG = mergeGeos([
    new THREE.CylinderGeometry(1.3, 1.3, 2.6, 12).translate(0, 3.0, 0),
    new THREE.ConeGeometry(1.4, 0.7, 12).translate(0, 4.65, 0),
    new THREE.BoxGeometry(0.16, 1.7, 0.16).translate(0.9, 0.85, 0.9),
    new THREE.BoxGeometry(0.16, 1.7, 0.16).translate(-0.9, 0.85, 0.9),
    new THREE.BoxGeometry(0.16, 1.7, 0.16).translate(0.9, 0.85, -0.9),
    new THREE.BoxGeometry(0.16, 1.7, 0.16).translate(-0.9, 0.85, -0.9),
  ]);
  inst(
    tankG,
    'trim',
    W_TANKS,
    (t) => at(t.x, t.y, t.z, wr(0, 6), t.s),
    true,
    () => col3(wpick([0x8a6e55, 0x9a9fa3, 0x7d6a58])),
  );
  const mastG = mergeGeos([
    new THREE.CylinderGeometry(0.05, 0.08, 1, 5).translate(0, 0.5, 0),
    new THREE.BoxGeometry(0.7, 0.025, 0.025).translate(0, 0.6, 0),
    new THREE.BoxGeometry(0.025, 0.025, 0.55).translate(0, 0.74, 0),
    new THREE.BoxGeometry(0.45, 0.025, 0.025).translate(0, 0.86, 0),
    new THREE.BoxGeometry(0.025, 0.025, 0.35).translate(0, 0.95, 0),
  ]);
  inst(
    mastG,
    'trim',
    W_MASTS,
    (t) => {
      e.set(0, wr(0, 3), 0);
      q.setFromEuler(e);
      sc.set(1, t.h, 1);
      ps.set(t.x, t.y, t.z);
      m4.compose(ps, q, sc);
    },
    false,
    col3(0x8d9296),
  );

  // ---- manholes ----
  const mhM = new THREE.MeshStandardMaterial({
    map: TX.manhole,
    alphaTest: 0.5,
    roughness: 0.55,
    metalness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  inst(
    new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
    mhM,
    W_MANHOLES,
    (m) => at(m.x, 0.014, m.z, wr(0, 6)),
    false,
  );

  // ---- tactile paving at the crossings: 0.6 m deep, domes on a 57 mm grid (on Low, plain yellow painted
  // into the markings mesh, so no extra draws) ----
  const tacG = new THREE.PlaneGeometry(1.8, 0.6).rotateX(-Math.PI / 2);
  if (SET.quality === 'low')
    inst(
      tacG,
      'marks',
      W_TACTILE,
      (t) => at(t.x, CURB + 0.002, t.z, t.h),
      false,
      col3(0xdcb848).convertSRGBToLinear(),
    );
  else {
    const uv = tacG.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 4.5, uv.getY(k) * 1.5);
    const tacM = new THREE.MeshStandardMaterial({
      map: TX.tactile,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    if (SET.quality === 'high') ((tacM.bumpMap = TX.tactile), (tacM.bumpScale = 0.5));
    inst(tacG, tacM, W_TACTILE, (t) => at(t.x, CURB + 0.004, t.z, t.h), false);
  }

  // ---- runway edge lights (they glow with the street lamps at night) ----
  inst(
    mergeGeos([
      new THREE.CylinderGeometry(0.05, 0.05, 0.4, 5).translate(0, 0.2, 0),
      new THREE.CylinderGeometry(0.14, 0.14, 0.16, 8).translate(0, 0.45, 0),
    ]),
    NIGHT.lampMat,
    W_RWYLIGHTS,
    (b) => at(b.x, CURB, b.z),
    false,
  );
  // ---- mooring bollards on the quay ----
  inst(
    mergeGeos([
      new THREE.CylinderGeometry(0.22, 0.28, 0.6, 8).translate(0, 0.3, 0),
      new THREE.CylinderGeometry(0.34, 0.34, 0.1, 8).translate(0, 0.62, 0),
    ]),
    'trim',
    W_BOLLARDS,
    (b) => at(b.x, 0.25, b.z),
    true,
    col3(0x2b2f33),
  );
  for (const b of W_BOLLARDS) addCol({ cx: b.x, cz: b.z, r: 0.3, y1: 0.9, noCam: true });

  // ---- sidewalk furniture: placed along each street-facing kerb, kept clear of lamps, trees and doors ----
  for (const b of PED_BLOCKS) {
    const z = zone(b.i, b.j);
    if (z === 'industrial') continue;
    const x0 = b.x0 - 2,
      x1 = b.x1 + 2,
      z0 = b.z0 - 2,
      z1 = b.z1 + 2;
    const sides = [
      [x0, z0 + 0.95, 1, 0, x1 - x0, Math.PI],
      [x0, z1 - 0.95, 1, 0, x1 - x0, 0],
      [x0 + 0.95, z0, 0, 1, z1 - z0, -Math.PI / 2],
      [x1 - 0.95, z0, 0, 1, z1 - z0, Math.PI / 2],
    ];
    const city = z !== 'suburb';
    for (const [ax, az, dx, dz, L, h] of sides) {
      const P = (t) => [ax + dx * t, az + dz * t];
      // a fire hydrant near one corner
      let [hx, hz] = P(8.5 + wr(0, 3));
      if (W_occFree(hx, hz, 0.8)) {
        W_FURN.hydrant.push({ x: hx, z: hz, h });
        W_occAdd(hx, hz, 0.5);
      }
      if (!city) continue;
      // a bus stop on some sides
      if (wrng() < 0.18) {
        const [sx, sz] = P(L * 0.5 + wr(-8, 8));
        if (W_occFree(sx, sz, 3)) {
          W_FURN.shelter.push({ x: sx, z: sz, h });
          W_occAdd(sx, sz, 2.6);
          // its glass back and end, the advert box and the flag pole block people (one post in the middle did,
          // so you walked through most of the back wall); a fast car still smashes through
          const ch = Math.cos(h),
            shh = Math.sin(h);
          for (const [x, z, r] of [
            [-1.5, -0.66, 0.3],
            [-0.5, -0.66, 0.3],
            [0.5, -0.66, 0.3],
            [1.5, -0.66, 0.3],
            [-1.86, -0.15, 0.3],
            [-1.86, 0.35, 0.3],
            [1.86, 0.35, 0.3],
            [2.3, 0.6, 0.1],
          ])
            addCol({
              cx: sx + x * ch + z * shh,
              cz: sz - x * shh + z * ch,
              r,
              y1: CURB + 2.5,
              noTop: true,
              noCam: true,
              lamp: true,
            });
        }
      }
      for (let t = 12; t < L - 12; t += 7) {
        const [x, y] = P(t + wr(-1, 1));
        const r = wrng();
        const kind = r < 0.22 ? 'bench' : r < 0.42 ? 'bin' : r < 0.58 && z === 'downtown' ? 'planter' : null;
        if (!kind || !W_occFree(x, y, kind === 'planter' ? 1.6 : 1.3)) continue;
        W_occAdd(x, y, kind === 'planter' ? 1 : 0.8);
        if (W_inApron(x, y)) continue;
        W_FURN[kind].push({ x, z: y, h });
        if (kind === 'bin') addCol({ cx: x, cz: y, r: 0.3, y1: CURB + 0.9, noCam: true, lamp: true });
        else
          W_colRow(
            x,
            y,
            h,
            kind === 'bench' ? [-0.6, 0, 0.6] : [-0.35, 0.35],
            kind === 'bench' ? 0.33 : 0.55,
            CURB + 0.9,
          );
      }
    }
  }
  const F = W_FURN;
  // bench: slatted seat and back over two cast-iron frames, facing the road (local +z)
  const benchWood = mergeGeos([
    new THREE.BoxGeometry(1.8, 0.05, 0.42).translate(0, 0.45, 0.02),
    new THREE.BoxGeometry(1.8, 0.36, 0.04).rotateX(-0.12).translate(0, 0.74, -0.2),
  ]);
  const benchIron = mergeGeos([
    new THREE.BoxGeometry(0.06, 0.45, 0.46).translate(-0.8, 0.22, 0),
    new THREE.BoxGeometry(0.06, 0.45, 0.46).translate(0.8, 0.22, 0),
    new THREE.BoxGeometry(0.06, 0.5, 0.05).translate(-0.8, 0.68, -0.21),
    new THREE.BoxGeometry(0.06, 0.5, 0.05).translate(0.8, 0.68, -0.21),
  ]);
  for (let k = F.parkBench.length - 1; k >= 0; k--)
    if (FORT_clear(F.parkBench[k].x, F.parkBench[k].z)) F.parkBench.splice(k, 1); // the fort's gate road
  const benches = F.bench.concat(F.parkBench);
  for (const b of F.parkBench) W_colRow(b.x, b.z, b.h, [-0.6, 0, 0.6], 0.33, (b.y || 0) + 0.9);
  const placeBench = (b) => at(b.x, b.y !== undefined ? b.y : CURB, b.z, b.h);
  inst(benchWood, 'trim', benches, placeBench, true, col3(0x9a6b43));
  inst(benchIron, 'trim', benches, placeBench, true, col3(0x2f3336));
  // litter bin, after a city street one: a plinth, a fluted steel body with two bands, and a hooded lid with
  // the slots you push rubbish through (dark, on both sides) under a shallow dome. ~400 of them are baked into
  // the city, so the flutes are bent into the body's own vertices; low quality keeps the plain can
  const binPlace = (b) => at(b.x, CURB, b.z, b.h);
  if (SET.quality === 'low')
    inst(
      mergeGeos([
        new THREE.CylinderGeometry(0.27, 0.24, 0.85, 10).translate(0, 0.43, 0),
        new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10).translate(0, 0.9, 0),
      ]),
      'trim',
      F.bin,
      binPlace,
      true,
      col3(0x2f4a3c),
    );
  else {
    const hi = SET.quality === 'high',
      n = hi ? 32 : 24,
      ring = hi ? 14 : 12,
      open = (r, h, y) => new THREE.CylinderGeometry(r, r, h, ring, 1, true).translate(0, y, 0);
    const body = new THREE.CylinderGeometry(0.262, 0.248, 0.7, n, 1, true),
      bp = body.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i),
        z = bp.getZ(i),
        k = 1 + 0.045 * Math.max(0, Math.cos(Math.atan2(z, x) * (n / 2)));
      bp.setX(i, x * k);
      bp.setZ(i, z * k);
    }
    body.computeVertexNormals();
    inst(
      mergeGeos([
        new THREE.CylinderGeometry(0.27, 0.3, 0.08, ring).translate(0, 0.04, 0), // plinth (capped: no gap at the body's foot)
        body.translate(0, 0.43, 0),
        ...(hi ? [open(0.279, 0.035, 0.13), open(0.279, 0.035, 0.74)] : []), // bands
        open(0.286, 0.22, 0.89), // the hood
        new THREE.SphereGeometry(0.29, ring, hi ? 3 : 2, 0, Math.PI * 2, 0, Math.PI / 2)
          .scale(1, 0.38, 1)
          .translate(0, 1.0, 0),
      ]),
      'trim',
      F.bin,
      binPlace,
      true,
      col3(0x2f4a3c),
    );
    // the slots, front and back: dark strips just proud of the hood
    const slot = (a) =>
      new THREE.CylinderGeometry(0.289, 0.289, 0.12, 4, 1, true, a - 0.55, 1.1).translate(0, 0.9, 0);
    inst(mergeGeos([slot(0), slot(Math.PI)]), 'trim', F.bin, binPlace, false, col3(0x0e1110));
  }
  // hydrant
  // shaped like a real one (matched to a street hydrant photo): a bolted base flange, a banded barrel, a wide
  // upper flange, the domed bonnet with its operating nut, two capped hose outlets on the sides and the big
  // pumper outlet facing the road (+z). There are ~440 of them baked into the city, so it is kept lean (~260
  // triangles); low quality keeps the plain old shape.
  const hydOutlet = (r, len, y, dir) =>
    [
      new THREE.CylinderGeometry(r, r * 1.1, len, 6, 1, true).translate(0, len / 2, 0),
      new THREE.CylinderGeometry(r * 1.18, r * 1.18, 0.04, 6).translate(0, len + 0.02, 0), // the cap
    ].map((g) =>
      (dir === 'x'
        ? g.rotateZ(-Math.PI / 2)
        : dir === '-x'
          ? g.rotateZ(Math.PI / 2)
          : g.rotateX(Math.PI / 2)
      ).translate(0, y, 0),
    );
  const hydG =
    SET.quality === 'low'
      ? mergeGeos([
          new THREE.CylinderGeometry(0.15, 0.17, 0.55, 8).translate(0, 0.28, 0),
          new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.55, 0),
          new THREE.CylinderGeometry(0.06, 0.06, 0.42, 6).rotateZ(Math.PI / 2).translate(0, 0.38, 0),
          new THREE.CylinderGeometry(0.07, 0.07, 0.12, 6).rotateX(Math.PI / 2).translate(0, 0.36, 0.15),
        ])
      : mergeGeos([
          new THREE.LatheGeometry(
            [
              [0.2, 0],
              [0.2, 0.035],
              [0.152, 0.075],
              [0.152, 0.16],
              [0.166, 0.17],
              [0.166, 0.19],
              [0.145, 0.2],
              [0.145, 0.55],
              [0.19, 0.56],
              [0.19, 0.6],
              [0.148, 0.64],
              [0.07, 0.726],
              [0.046, 0.73],
              [0.046, 0.775],
              [0, 0.79],
            ].map(([r, y]) => new THREE.Vector2(r, y)),
            8,
          ),
          ...hydOutlet(0.045, 0.2, 0.47, 'x'),
          ...hydOutlet(0.045, 0.2, 0.47, '-x'),
          ...hydOutlet(0.068, 0.21, 0.36, 'z'),
        ]);
  inst(hydG, 'trim', F.hydrant, (b) => at(b.x, CURB, b.z, b.h), true, col3(0xc23b22));
  for (const b of F.hydrant) addCol({ cx: b.x, cz: b.z, r: 0.2, y1: CURB + 0.6, noCam: true, lamp: true });
  // planter: concrete trough with a clipped shrub
  inst(
    new THREE.BoxGeometry(1.5, 0.55, 1.1).translate(0, 0.27, 0),
    'trim',
    F.planter,
    (b) => at(b.x, CURB, b.z, b.h),
    true,
    col3(0xb9b2a5),
  );
  const shrubG = new THREE.IcosahedronGeometry(0.62, 1).scale(1.15, 0.75, 0.85).translate(0, 0.82, 0);
  inst(shrubG, 'hedge', F.planter, (b) => at(b.x, CURB, b.z, b.h + wr(-0.3, 0.3)));
  // bus shelter, after a city street one: an aluminium frame with a fascia round the roof, the back and one end
  // glazed in framed panes with a grey band at eye height (so people see the glass), a perforated steel bench
  // with an armrest in the middle, a lit advert box closing the other end, and the bus-stop flag on its pole
  // with the route plate and a timetable case. Open to the road (+z). The frame and bench are baked into the
  // city's buckets and every printed face shares one atlas, so it costs no more draws than the plain one did
  const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
    lowQ = SET.quality === 'low';
  const shFrame = mergeGeos([
    B(3.92, 0.06, 1.62, 0, 2.47, 0.02), // roof
    B(3.92, 0.16, 0.05, 0, 2.42, 0.82), // fascia, front and back
    B(3.92, 0.16, 0.05, 0, 2.42, -0.78),
    B(0.05, 0.16, 1.62, -1.94, 2.42, 0.02), // and the ends
    B(0.05, 0.16, 1.62, 1.94, 2.42, 0.02),
    ...[-1.86, 1.86].flatMap((x) => [B(0.08, 2.4, 0.08, x, 1.2, -0.66), B(0.08, 2.4, 0.08, x, 1.2, 0.62)]),
    B(3.64, 0.05, 0.05, 0, 2.2, -0.66), // the back's glazing frame: top and bottom rails, two mullions
    B(3.64, 0.05, 0.05, 0, 0.18, -0.66),
    ...(lowQ ? [] : [B(0.045, 2.0, 0.05, -0.62, 1.19, -0.66), B(0.045, 2.0, 0.05, 0.62, 1.19, -0.66)]),
    B(0.05, 0.05, 1.22, -1.86, 2.2, -0.02), // the glazed end's rails
    B(0.05, 0.05, 1.22, -1.86, 0.18, -0.02),
    ...(lowQ ? [] : [B(3.64, 0.05, 0.012, 0, 1.45, -0.645), B(0.012, 0.05, 1.22, -1.845, 1.45, -0.02)]), // the eye-level band
    B(0.14, 1.92, 1.3, 1.86, 1.22, -0.02), // the advert box
    // the flag pole, with the route plate and the round flag standing on its top, and the timetable case
    // clamped to its side
    new THREE.CylinderGeometry(0.035, 0.04, 2.21, 8).translate(2.3, 1.105, 0.6),
    B(0.03, 0.18, 0.4, 2.3, 2.3, 0.6),
    new THREE.CylinderGeometry(0.26, 0.26, 0.035, 18).rotateZ(Math.PI / 2).translate(2.3, 2.66, 0.6),
    B(0.07, 0.5, 0.34, 2.3, 1.55, 0.33),
    B(0.03, 0.04, 0.1, 2.3, 1.72, 0.52), // its clamps
    B(0.03, 0.04, 0.1, 2.3, 1.38, 0.52),
  ]);
  inst(shFrame, 'trim', F.shelter, (b) => at(b.x, CURB, b.z, b.h), true, col3(0x8d969c));
  const shBench = mergeGeos([
    B(2.2, 0.035, 0.38, 0, 0.47, -0.44),
    B(2.2, 0.06, 0.03, 0, 0.455, -0.25), // the rolled front edge
    ...[-0.95, 0.95].map((x) => B(0.05, 0.45, 0.32, x, 0.235, -0.48)),
    B(0.05, 0.2, 0.3, 0, 0.58, -0.45), // the armrest in the middle
  ]);
  inst(shBench, 'trim', F.shelter, (b) => at(b.x, CURB, b.z, b.h), true, col3(0x40474d));
  const shGlass = mergeGeos([
    new THREE.PlaneGeometry(3.64, 1.98).translate(0, 1.19, -0.66),
    new THREE.PlaneGeometry(1.22, 1.98).rotateY(Math.PI / 2).translate(-1.86, 1.19, -0.02),
  ]);
  inst(
    shGlass,
    new THREE.MeshStandardMaterial({
      color: 0xbfd8d6,
      transparent: true,
      opacity: 0.34,
      roughness: 0.04,
      metalness: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    F.shelter,
    (b) => at(b.x, CURB, b.z, b.h),
    false,
  );
  // the printed faces, each mapped to its part of the atlas (canvas pixels, y down)
  const atlas = (g, r) => {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (r[0] + uv.getX(i) * (r[2] - r[0])) / 512, 1 - (r[3] - uv.getY(i) * (r[3] - r[1])) / 512);
    return g;
  };
  // a two-sided print on a thin part: one face each way along x, o out from its middle
  const both = (g, x, o, y, z) => [
    g
      .clone()
      .rotateY(Math.PI / 2)
      .translate(x + o, y, z),
    g.rotateY(-Math.PI / 2).translate(x - o, y, z),
  ];
  const adM = new THREE.MeshStandardMaterial({ map: shelterTex(), emissive: 0xffffff, roughness: 0.35 });
  adM.emissiveMap = adM.map;
  adM.emissiveIntensity = 0.05;
  NIGHT.signs.push(adM);
  inst(
    mergeGeos([
      ...[1.86 + 0.071, 1.86 - 0.071].map((x, i) =>
        atlas(new THREE.PlaneGeometry(1.16, 1.7), SHELTER_UV.ad)
          .rotateY(i ? -Math.PI / 2 : Math.PI / 2)
          .translate(x, 1.22, -0.02),
      ),
      ...both(atlas(new THREE.CircleGeometry(0.245, 20), SHELTER_UV.flag), 2.3, 0.019, 2.66, 0.6),
      ...both(atlas(new THREE.PlaneGeometry(0.38, 0.12), SHELTER_UV.route), 2.3, 0.016, 2.3, 0.6),
      ...both(atlas(new THREE.PlaneGeometry(0.3, 0.46), SHELTER_UV.times), 2.3, 0.036, 1.55, 0.33),
    ]),
    adM,
    F.shelter,
    (b) => at(b.x, CURB, b.z, b.h),
  );

  // ---- shore: rocks along the grassy coast, sand sloping under the water at the beaches ----
  const rocks = [];
  const rockLine = (ax, az, bx, bz, nx, nz) => {
    const L = Math.hypot(bx - ax, bz - az),
      ux = (bx - ax) / L,
      uz = (bz - az) / L;
    for (let t = 0; t < L; t += 2.6) {
      for (const row of [0, 1]) {
        const o = row ? wr(2.2, 3.6) : wr(-0.6, 0.6);
        rocks.push({
          x: ax + ux * (t + wr(-1, 1)) + nx * o,
          z: az + uz * (t + wr(-1, 1)) + nz * o,
          y: row ? wr(-1.6, -1) : wr(-0.7, -0.2),
          s: row ? wr(1.4, 2.2) : wr(1.1, 1.9),
        });
      }
    }
  };
  rockLine(LAND.x0, LAND.z0, CITY.x1, LAND.z0, 0, -1);
  rockLine(LAND.x0, LAND.z0, LAND.x0, LAND.z1, -1, 0);
  rockLine(LAND.x0, LAND.z1, CITY.x0, LAND.z1, 0, 1);
  FORT_rocks(rocks); // round the fort's headland, none left inside it
  const rockG = new THREE.DodecahedronGeometry(1, 0),
    rc = new THREE.Color();
  inst(
    rockG,
    'rock',
    rocks,
    (r) => {
      e.set(wr(0, 3), wr(0, 3), wr(0, 3));
      q.setFromEuler(e);
      sc.set(r.s * wr(0.9, 1.4), r.s * wr(0.55, 0.85), r.s * wr(0.9, 1.3));
      ps.set(r.x, r.y, r.z);
      m4.compose(ps, q, sc);
      // its size as placed (turned and scaled), kept for its collider: no new draws from the seeded sequence
      const el = m4.elements;
      r.hx = Math.hypot(el[0], el[4], el[8]);
      r.hy = Math.hypot(el[1], el[5], el[9]);
      r.hz = Math.hypot(el[2], el[6], el[10]);
    },
    false,
    (r) => rc.setHSL(0.09, 0.08, wr(0.45, 0.7)).clone(),
  );
  /* (the boulders had no colliders: you walked, and drove, through solid rock into the sea) each one that
     breaks the surface is solid now, with its top to stand on: the low ones are stepping stones, the big ones
     a jump up, as a real rock armoured shore is */
  for (const r of rocks) {
    if (r.hy === undefined) continue;
    const top = r.y + 0.88 * r.hy;
    if (top < WATER_Y + 0.15) continue;
    addCol({ cx: r.x, cz: r.z, r: 0.78 * Math.sqrt(r.hx * r.hz), y1: top, noCam: true });
  }
  const sg = gbAt('wetsand', LAND.x1, 0),
    out = 16,
    drop = 3,
    WET = col3(0xb9ad9a);
  // a band of darker wet sand along the waterline, fading in from the dry beach
  const wetBand = (o, U, V, u1, v1) => {
    sg.face(o, U, V, 0, 0, u1, v1, WHITE);
    const c = sg.c,
      n = c.length;
    for (const vi of [2, 3]) {
      c[n - 12 + vi * 3] = WET.r;
      c[n - 12 + vi * 3 + 1] = WET.g;
      c[n - 12 + vi * 3 + 2] = WET.b;
    }
  };
  const bw = 9;
  wetBand(
    [LAND.x1 - bw, 0.004, LAND.z0],
    [0, 0, LAND.z1 - LAND.z0],
    [bw, 0, 0],
    (LAND.z1 - LAND.z0) / 8,
    bw / 8,
  );
  for (const [a, b] of [
    [CITY.x0, W_PORT.x0],
    [W_PORT.x1, LAND.x1 - bw],
  ])
    wetBand([b, 0.004, LAND.z1 - bw], [a - b, 0, 0], [0, 0, bw], (b - a) / 8, bw / 8);
  wetBand(
    [CITY.x1, 0.004, LAND.z0 + bw],
    [LAND.x1 - bw - CITY.x1, 0, 0],
    [0, 0, -bw],
    (LAND.x1 - CITY.x1) / 8,
    bw / 8,
  );
  // the beach shelves away under the water instead of ending in a step
  W_faceUp(
    sg,
    [LAND.x1, 0, LAND.z0],
    [0, 0, LAND.z1 - LAND.z0],
    [out, -drop, 0],
    (LAND.z1 - LAND.z0) / 8,
    out / 8,
    WET,
  );
  W_faceUp(
    sg,
    [CITY.x0, 0, LAND.z1],
    [LAND.x1 - CITY.x0, 0, 0],
    [0, -drop, out],
    (LAND.x1 - CITY.x0) / 8,
    out / 8,
    WET,
  );
  W_faceUp(
    sg,
    [CITY.x1, 0, LAND.z0],
    [LAND.x1 - CITY.x1, 0, 0],
    [0, -drop, -out],
    (LAND.x1 - CITY.x1) / 8,
    out / 8,
    WET,
  );
  sg.tri(
    [LAND.x1, 0, LAND.z1],
    [LAND.x1, -drop, LAND.z1 + out],
    [LAND.x1 + out, -drop, LAND.z1],
    [0, 0, 0, 2, 2, 0],
    WET,
  );
  sg.tri(
    [LAND.x1, 0, LAND.z0],
    [LAND.x1 + out, -drop, LAND.z0],
    [LAND.x1, -drop, LAND.z0 - out],
    [0, 0, 2, 0, 0, 2],
    WET,
  );
}

function buildWorld() {
  buildGroundAndRoads();
  buildBlocks();
  buildAirport();
  buildPark();
  buildBeachAndMarina();
  buildRamps();
  FORT_early();
  W_greenery();
  buildProps();
  W_details();
  buildFort(); // last: its buildings take random draws, which would reshuffle anything built after them
  finishBuckets();
  for (const p of PLACES) if (!p.door) console.warn('place without door', p.id);
  WORLD.traverse((o) => {
    if (o.isMesh) ((o.matrixAutoUpdate = false), o.updateMatrix());
  });
}
