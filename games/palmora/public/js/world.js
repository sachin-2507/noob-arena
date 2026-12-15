/* Palmora world: city layout, ground, roads, buildings, props and collision.
   Coordinates: x east, z south, y up, metres. Roads form a grid; the blocks between them get a zone
   (downtown, midtown, suburb, beach, industrial, park, airport) that decides what is built there. */
'use strict';

const RW = 14,
  HW = 7,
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
  const i = clamp(Math.round((x - RX[0]) / SPC), 0, NX - 1),
    j = clamp(Math.round((z - RZ[0]) / SPC), 0, NZ - 1);
  const nx = Math.abs(x - RX[i]) <= HW,
    nz = Math.abs(z - RZ[j]) <= HW;
  if (nx && nz) return nodeOK(i, j);
  if (nx) return segV(i, Math.floor((z - RZ[0]) / SPC));
  if (nz) return segH(Math.floor((x - RX[0]) / SPC), j);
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
  const ci = clamp(Math.round((x - RX[0]) / SPC), 0, NX - 1),
    cj = clamp(Math.round((z - RZ[0]) / SPC), 0, NZ - 1);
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
      if (c.noTop || y < c.y1 - 0.7 || c.y1 <= h) continue;
      if (c.r ? d2(x, z, c.cx, c.cz) <= c.r * c.r : x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1)
        h = c.y1;
    }
  }
  return h;
}

/* ---------------- geometry builder: merges thousands of boxes into a few meshes ---------------- */
class GB {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.ix = [];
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
      vt = vb + h / vs;
    if (!o.noSides) {
      this.face([x0, y0, z1], [w, 0, 0], [0, h, 0], 0, vb, w / us, vt, col);
      this.face([x1, y0, z0], [-w, 0, 0], [0, h, 0], 0, vb, w / us, vt, col);
      this.face([x1, y0, z1], [0, 0, -d], [0, h, 0], 0, vb, d / us, vt, col);
      this.face([x0, y0, z0], [0, 0, d], [0, h, 0], 0, vb, d / us, vt, col);
    }
    if (o.top !== false && !o.topGB)
      this.face([x0, y1, z1], [w, 0, 0], [0, 0, -d], x0 / us, -z1 / us, x1 / us, -z0 / us, col);
    if (o.topGB)
      o.topGB.face([x0, y1, z1], [w, 0, 0], [0, 0, -d], x0 / 8, -z1 / 8, x1 / 8, -z0 / 8, o.topCol || col);
    if (o.bottom) this.face([x0, y0, z0], [w, 0, 0], [0, 0, d], 0, 0, w / us, d / us, col);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(
      this.v > 65535
        ? new THREE.Uint32BufferAttribute(this.ix, 1)
        : new THREE.Uint16BufferAttribute(this.ix, 1),
    );
    g.computeBoundingSphere();
    return g;
  }
}
const col3 = (hex) => new THREE.Color(hex);
const WHITE = col3(0xffffff);

/* materials */
const FAC = {};
for (const k of ['glass', 'office', 'brick', 'stucco', 'house', 'warehouse', 'shop']) {
  const t = facadePair(k);
  FAC[k] = new THREE.MeshStandardMaterial({
    map: t.map,
    emissiveMap: t.emis,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    vertexColors: true,
    roughness: k === 'glass' ? 0.12 : 0.85,
    metalness: k === 'glass' ? 0.55 : 0,
  });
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
  marks: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  }),
};
const WORLD = new THREE.Group();
scene.add(WORLD);
const CHUNK = 330;
const BUCKETS = new Map(); // "mat|chunk" -> GB
function gbAt(matName, x, z) {
  const k = matName + '|' + Math.floor((x + 1000) / CHUNK) + ',' + Math.floor((z + 1000) / CHUNK);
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
  { id: 'mart4', type: 'mart', name: 'Corner Mart', i: 2, j: 9 },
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
  let y = g0;
  if (o.store) {
    gbAt('shop', x0, z0).box(x0, y, z0, x1, y + 4.5, z1, c, 12, 4.5, { top: false });
    y += 4.5;
  }
  const us = style === 'house' ? 8 : 12,
    vs = style === 'house' ? 7 : 10.5;
  gbAt(style, x0, z0).box(x0, y, z0, x1, g0 + h, z1, c, us, vs, {
    vOff: y - g0,
    topGB: o.pitched ? null : gbAt('roof', x0, z0),
    topCol: col3(0xbfbfbf),
    top: !o.pitched,
  });
  const top = g0 + h;
  addCol({ x0, x1, z0, z1, y0: -1, y1: top, noTop: !!o.pitched });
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
    const hg = gbAt('house', x0, z0);
    hg.tri([x1, top, z1], [x1, top, z0], [x1, top + rh, zc], [0, 0, 1, 0, 0.5, rh / vs], c);
    hg.tri([x0, top, z0], [x0, top, z1], [x0, top + rh, zc], [0, 0, 1, 0, 0.5, rh / vs], c);
  } else if (!o.plainRoof) {
    // parapet and rooftop clutter
    const rg = gbAt('roof', x0, z0),
      pc = col3(col).multiplyScalar(0.8),
      t = 0.35;
    rg.box(x0, top, z0, x1, top + 0.8, z0 + t, pc, 4, 4);
    rg.box(x0, top, z1 - t, x1, top + 0.8, z1, pc, 4, 4);
    rg.box(x0, top, z0, x0 + t, top + 0.8, z1, pc, 4, 4);
    rg.box(x1 - t, top, z0, x1, top + 0.8, z1, pc, 4, 4);
    const n = Math.floor(((x1 - x0) * (z1 - z0)) / 260);
    for (let k = 0; k < Math.min(n, 6); k++) {
      const w = wr(1.5, 3.5),
        d = wr(1.5, 3),
        cx = wr(x0 + 2, x1 - 2 - w),
        cz = wr(z0 + 2, z1 - 2 - d);
      rg.box(cx, top, cz, cx + w, top + wr(0.8, 2), cz + d, col3(0x9ea3a8), 2, 2);
    }
    if (h > 60 && wrng() < 0.4)
      gbAt('trim', x0, z0).box(
        (x0 + x1) / 2 - 0.2,
        top,
        (z0 + z1) / 2 - 0.2,
        (x0 + x1) / 2 + 0.2,
        top + wr(8, 20),
        (z0 + z1) / 2 + 0.2,
        col3(0xd0d0d0),
      );
  }
  return top;
}
function tower(x0, z0, x1, z1, h, style, col) {
  // podium + slimmer tower for tall downtown buildings
  if (h > 55 && wrng() < 0.6) {
    const ph = wr(14, 24);
    building(x0, z0, x1, z1, ph, style === 'glass' ? 'office' : style, col, { store: true });
    const ix = (x1 - x0) * wr(0.12, 0.22),
      iz = (z1 - z0) * wr(0.12, 0.22);
    return building(x0 + ix, z0 + iz, x1 - ix, z1 - iz, h, style, col, { base: CURB });
  }
  return building(x0, z0, x1, z1, h, style, col, { store: wrng() < 0.7 });
}
function shopBuilding(p, x0, z0, x1, z1) {
  // two-storey corner shop; its door faces the road to the north
  const h = 9;
  building(x0, z0, x1, z1, h, 'stucco', pickShopColor(p.type), { store: true, plainRoof: false });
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
      spray: 0xd9dde2,
      home: 0xbfe6d5,
      rico: 0xe8dccb,
    }[t] || 0xffffff
  );
}

/* ---------------- build the city ---------------- */
function buildBlocks() {
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ - 1; j++) {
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
      swg.box(sx0, -0.5, sz0, sx1, CURB, sz1, WHITE, 4, 4, { top: false });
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
            wpick(['glass', 'glass', 'office']),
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
              wpick(['glass', 'office', 'office', 'brick']),
              wpick(CITYC),
            );
          }
      } else if (z === 'midtown') {
        for (const p of parcels) {
          if (!p) continue;
          const ins = wr(0, 3),
            h = wr(9, 42);
          const top = building(
            p[0] + ins,
            p[1] + ins,
            p[2] - ins,
            p[3] - ins,
            h,
            wpick(['office', 'brick', 'stucco', 'stucco']),
            wpick(wrng() < 0.5 ? PASTEL : CITYC),
            { store: wrng() < 0.6 },
          );
          if (h < 30 && wrng() < 0.12)
            SIGNS.push({
              billboard: true,
              x: (p[0] + p[2]) / 2,
              y: top + 2,
              z: (p[1] + p[3]) / 2,
              w: 12,
              rot: wpick([0, Math.PI / 2]),
            });
        }
      } else if (z === 'beach') {
        for (const p of parcels) {
          if (!p) continue;
          const ins = wr(1, 3);
          building(p[0] + ins, p[1] + ins, p[2] - ins, p[3] - ins, wr(18, 64), 'stucco', wpick(PASTEL), {
            store: wrng() < 0.5,
          });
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
  building(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, two ? 6 : 3.4, 'house', wpick(PASTEL), {
    pitched: wr(2, 3.2),
    roofCol: wpick([0xffffff, 0xb0b0b0, 0x8f7a6e]),
  });
  // driveway and a car on some
  const dg = gbAt('drive', cx, cz);
  dg.face([cx + w / 2 + 1, CURB + 0.02, cz + d / 2], [3.2, 0, 0], [0, 0, -d], 0, 0, 1, 1, WHITE);
  if (wrng() < 0.45) PARKED.push({ x: cx + w / 2 + 2.6, z: cz, h: wrng() < 0.5 ? 0 : Math.PI, kind: 'car' });
  for (let k = 0; k < 2; k++)
    TREES.push({ x: wr(p[0] + 2, p[2] - 2), z: wrng() < 0.5 ? p[1] + 2 : p[3] - 2, s: wr(0.8, 1.3) });
}
function industrial(x0, z0, x1, z1) {
  building(x0 + 3, z0 + 3, x1 - 3, z0 + 30, wr(9, 14), 'warehouse', wpick([0xffffff, 0xd8e3ea, 0xeadfcf]), {
    plainRoof: true,
  });
  const cc = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910, 0x7d3c98, 0x566573];
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 4; k++) {
      if (wrng() < 0.25) continue;
      const cx = x0 + 6 + k * 15,
        cz = z0 + 40 + r * 8,
        st = randiW(1, 3);
      for (let s = 0; s < st; s++)
        gbAt('trim', cx, cz).box(
          cx,
          CURB + s * 2.6,
          cz,
          cx + 12,
          CURB + (s + 1) * 2.6 - 0.05,
          cz + 2.45,
          col3(wpick(cc)),
        );
      addCol({ x0: cx, x1: cx + 12, z0: cz, z1: cz + 2.45, y1: CURB + st * 2.6 });
    }
}
function randiW(a, b) {
  return Math.floor(wr(a, b + 1));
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
  } else if (p.type === 'police') {
    building(x0 + 4, z0 + 10, x1 - 4, z1 - 20, 16, 'brick', 0xd9dde2, { store: false });
    SIGNS.push({ x: cx, y: CURB + 12.5, z: z0 + 9.94, w: 22, text: 'POLICE', type: p.type, rot: Math.PI });
    p.door = { x: cx, z: z0 + 7.5 };
  } else if (p.type === 'bank') {
    tower(x0 + 6, z0 + 10, x1 - 6, z1 - 6, 120, 'glass', 0xf2e6d8);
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
  ag.box(CITY.x0, -3, CITY.z0, CITY.x1, 0, CITY.z1, WHITE, 10, 10);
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
    mg.face([ax - px, y, az - pz], [dx, 0, dz], [2 * px, 0, 2 * pz], 0, 0, 1, 1, c);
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
      );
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
  apron.face(
    [ax0 + 60, y, RWY.z - RWY.w / 2],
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
  AIRPORT.rect = { x0: ax0, x1: ax1, z0: az0, z1: az1 };
  for (let k = 0; k < 14; k++)
    TREES.push({ x: wr(ax0 + 5, ax1 - 5), z: wr(az1 - 18, az1 - 4), s: wr(0.8, 1.4) });
}
const AIRPORT = {};

function buildPark() {
  const x0 = RX[7] - HW,
    x1 = RX[9] + HW,
    z0 = RZ[5] - HW,
    z1 = RZ[7] + HW;
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  // paths
  const pg = gbAt('path', cx, cz),
    y = CURB + 0.01;
  pg.face([cx - 3, y, z1], [6, 0, 0], [0, 0, z0 - z1], 0, 0, 1, 20, WHITE);
  pg.face([x0, y, cz + 3], [x1 - x0, 0, 0], [0, 0, -6], 0, 0, 20, 1, WHITE);
  // fountain
  const fr = 16;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(fr, fr + 0.4, 0.8, 40, 1, true), mat(0xd8d2c4));
  rim.position.set(cx, CURB + 0.4, cz);
  const water = new THREE.Mesh(new THREE.CircleGeometry(fr, 40), null);
  water.rotation.x = -Math.PI / 2;
  water.position.set(cx, CURB + 0.55, cz);
  water.userData.water = true;
  WORLD.add(rim, water);
  const jet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 1.5, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.55, roughness: 0.1 }),
  );
  jet.position.set(cx, CURB + 3.5, cz);
  WORLD.add(jet);
  addCol({ cx, cz, r: fr, y0: -1, y1: CURB + 0.8, noTop: true });
  PARK.fountain = water;
  for (let k = 0; k < 60; k++) {
    const x = wr(x0 + 6, x1 - 6),
      z = wr(z0 + 6, z1 - 6);
    if (d2(x, z, cx, cz) < (fr + 8) ** 2 || Math.abs(x - cx) < 6 || Math.abs(z - cz) < 6) continue;
    TREES.push({ x, z, s: wr(0.9, 1.6) });
  }
  RAMPS.push(rampDef(cx + 40, cz + 40, -Math.PI * 0.75, 14, 5, 3));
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
  RAMPS.push(rampDef(RX[11] + 20, RZ[14] + 60, Math.PI / 2, 15, 7, 4));
  RAMPS.push(rampDef(-760, -300, Math.PI, 16, 7, 4, 0));
  RAMPS.push(rampDef(200, 760, Math.PI / 2, 18, 8, 5, 0));
  RAMPS.push(rampDef(-200, -760, Math.PI / 2, 15, 7, 4, 0));
  const g = new GB(),
    c = col3(0xd5a13b);
  for (const r of RAMPS) {
    const px = r.dz,
      pz = -r.dx,
      hw = r.w / 2;
    const A = [r.x + px * hw, r.base, r.z + pz * hw],
      B = [r.x - px * hw, r.base, r.z - pz * hw];
    const ex = r.dx * r.len,
      ez = r.dz * r.len;
    const C = [B[0] + ex, r.base + r.h, B[2] + ez],
      D = [A[0] + ex, r.base + r.h, A[2] + ez];
    g.face(A, [B[0] - A[0], 0, B[2] - A[2]], [ex, r.h, ez], 0, 0, 1, r.len / 3, c);
    g.tri(A, [A[0] + ex, r.base, A[2] + ez], D, [0, 0, 1, 0, 1, 1], col3(0x8a6a2a));
    g.tri(B, C, [B[0] + ex, r.base, B[2] + ez], [0, 0, 1, 1, 1, 0], col3(0x8a6a2a));
    g.face(
      [B[0] + ex, r.base, B[2] + ez],
      [A[0] - B[0], 0, A[2] - B[2]],
      [0, r.h, 0],
      0,
      0,
      1,
      1,
      col3(0x8a6a2a),
    );
    r.jumpAt = { x: r.x + ex, z: r.z + ez };
  }
  const m = new THREE.Mesh(
    g.geometry(),
    new THREE.MeshStandardMaterial({
      map: TX.wood,
      vertexColors: true,
      roughness: 0.8,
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
    PALMS.push({ x: x + wr(-4, 4), z: CITY.z1 + wr(10, 40), s: wr(0.8, 1.2) });
  // umbrellas and loungers
  const ug = new GB();
  const colors = [0xff5a5f, 0xffd23f, 0x2ec4b6, 0x3a86ff, 0xff9f1c, 0xffffff];
  BEACH.umbrellas = [];
  for (let z = LAND.z0 + 40; z < LAND.z1 - 40; z += wr(14, 26)) {
    const x = wr(bx0 + 28, bx1 - 22);
    BEACH.umbrellas.push({ x, z, c: wpick(colors) });
    ug.box(x + 1, 0, z - 0.4, x + 3, 0.35, z + 0.4, col3(0xffffff), 2, 2);
    ug.box(x + 1, 0, z + 1.2, x + 3, 0.35, z + 2, col3(0xffffff), 2, 2);
  }
  const um = new THREE.Mesh(ug.geometry(), WMAT.trim);
  um.castShadow = true;
  WORLD.add(um);
  // lifeguard towers
  for (const z of [-560, -140, 300]) {
    const g = new THREE.Group();
    const leg = new THREE.BoxGeometry(0.2, 3, 0.2);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const m = new THREE.Mesh(leg, mat(0xffffff));
      m.position.set(a, 1.5, b);
      g.add(m);
    }
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 2.6), mat(0xff6b6b));
    hut.position.y = 4;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1, 4), mat(0x2ec4b6));
    roof.position.y = 5.5;
    roof.rotation.y = Math.PI / 4;
    g.add(hut, roof);
    g.position.set(bx0 + 52, 0, z);
    g.traverse((o) => (o.castShadow = true));
    WORLD.add(g);
    addCol({ x0: bx0 + 50.5, x1: bx0 + 53.5, z0: z - 1.5, z1: z + 1.5, y1: 5 });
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
  const pm = new THREE.Mesh(mg.geometry(), WMAT.wood);
  pm.receiveShadow = pm.castShadow = true;
  WORLD.add(pm);
  const bp = PLACE.boats;
  bp.door = { x: mx0 - 12, z: mz0 + 8 };
  bp.face = -Math.PI / 2;
  building(mx0 - 34, mz0 - 8, mx0 - 16, mz0 + 16, 6, 'stucco', 0xbfdcf2, { base: 0, store: true });
  SIGNS.push({ x: mx0 - 15.94, y: 5.4, z: mz0 + 4, w: 16, text: 'MARINA', type: 'boats', rot: Math.PI / 2 });
  bp.road = { x: mx0 - 40, z: mz0 };
  bp.dock = [];
  for (let z = mz0 + 30; z < mz1 - 10; z += 40) bp.dock.push({ x: mx0 + 30, z: z - 5, h: Math.PI / 2 });
  // pier with a big wheel
  BEACH.wheel = ferrisWheel(LAND.x1 + 90, top, pz);
  // the island villa
  const vp = PLACE.villa;
  building(ISLAND.x - 14, ISLAND.z - 10, ISLAND.x + 14, ISLAND.z + 10, 7, 'stucco', 0xffffff, {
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
function ferrisWheel(x, y, z) {
  const g = new THREE.Group(),
    R = 26;
  const wheel = new THREE.Group();
  const rimM = mat(0xffffff, { metalness: 0.4, roughness: 0.4 });
  for (const off of [-1.2, 1.2]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.35, 6, 64), rimM);
    ring.position.x = off;
    ring.rotation.y = Math.PI / 2;
    wheel.add(ring);
  }
  const cabins = [];
  const cc = [0xff5a5f, 0xffd23f, 0x2ec4b6, 0x3a86ff, 0xff9f1c, 0x9b5de5];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.2, R, 0.2), rimM);
    sp.position.set(0, (Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2);
    sp.rotation.x = a;
    wheel.add(sp);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat(cc[k % cc.length]));
    cab.position.set(0, Math.cos(a) * R - 1.2, Math.sin(a) * R);
    wheel.add(cab);
    cabins.push(cab);
  }
  wheel.position.y = R + 5;
  const legM = mat(0xdddddd);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, R + 7, 0.6), legM);
      leg.position.set(s * 3, (R + 5) / 2, t * 9);
      leg.rotation.x = -t * 0.33;
      g.add(leg);
    }
  g.add(wheel);
  g.position.set(x, y, z);
  g.rotation.y = 0;
  g.traverse((o) => (o.castShadow = true));
  WORLD.add(g);
  addCol({ x0: x - 4, x1: x + 4, z0: z - 12, z1: z + 12, y0: y - 1, y1: y + R * 2 + 6, noTop: true });
  return { wheel, cabins, R };
}

/* ---------------- props: palms, trees, lamps, traffic lights, signs ---------------- */
function buildProps() {
  // palms along downtown and midtown sidewalks
  for (const b of PED_BLOCKS) {
    const z = zone(b.i, b.j);
    if (z !== 'downtown' && z !== 'midtown' && z !== 'beach') continue;
    for (let x = b.x0 + 10; x < b.x1 - 8; x += 24) {
      if (wrng() < 0.5) PALMS.push({ x, z: b.z0 - 1.2, s: wr(0.7, 1) });
    }
  }
  // palm: curved trunk + drooping fronds
  const trunkG = new THREE.CylinderGeometry(0.18, 0.32, 9, 7, 6);
  const tp = trunkG.attributes.position;
  for (let k = 0; k < tp.count; k++) {
    const yy = tp.getY(k) + 4.5;
    tp.setX(k, tp.getX(k) + 0.02 * yy * yy);
    tp.setY(k, yy);
  }
  trunkG.computeVertexNormals();
  const frondG = (() => {
    const geos = [];
    for (let k = 0; k < 9; k++) {
      const pg = new THREE.PlaneGeometry(1.4, 4.2, 1, 4);
      const pp = pg.attributes.position;
      for (let v = 0; v < pp.count; v++) {
        const t = (pp.getY(v) + 2.1) / 4.2;
        pp.setZ(v, -t * t * 1.8);
        pp.setY(v, t * 4.2);
      }
      pg.rotateX(-Math.PI / 2 + 0.5);
      pg.rotateY((k / 9) * Math.PI * 2);
      geos.push(pg);
    }
    return mergeGeos(geos);
  })();
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x6b553c, roughness: 1 });
  const frondM = new THREE.MeshStandardMaterial({
    map: TX.frond,
    alphaTest: 0.5,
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
  PALMS.forEach((p, k) => {
    const gy = groundAt(p.x, p.z);
    e.set(0, wr(0, Math.PI * 2), 0);
    q.setFromEuler(e);
    sc.set(p.s, p.s * wr(0.9, 1.2), p.s);
    ps.set(p.x, gy, p.z);
    m4.compose(ps, q, sc);
    trunks.setMatrixAt(k, m4);
    const v = new V3(0.02 * 81, 9, 0).multiply(sc).applyQuaternion(q);
    ps.set(p.x + v.x, gy + v.y, p.z + v.z);
    m4.compose(ps, q, sc);
    fronds.setMatrixAt(k, m4);
    addCol({ cx: p.x, cz: p.z, r: 0.35, y1: gy + 8, noTop: true, noCam: true });
  });
  trunks.castShadow = fronds.castShadow = true;
  fronds.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: TX.frond,
    alphaTest: 0.5,
  });
  WORLD.add(trunks, fronds);
  // beach umbrellas
  const U = BEACH.umbrellas || [];
  const topG = new THREE.ConeGeometry(2.3, 0.9, 10, 1, true).translate(0, 2.6, 0);
  const stickG = new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5).translate(0, 1.3, 0);
  const tops = new THREE.InstancedMesh(
    topG,
    new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 }),
    U.length,
  );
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
  const tg = new THREE.CylinderGeometry(0.18, 0.28, 3, 6);
  tg.translate(0, 1.5, 0);
  const cg = new THREE.IcosahedronGeometry(2.2, 1);
  cg.translate(0, 4.2, 0);
  const ttr = new THREE.InstancedMesh(tg, trunkM, TREES.length),
    tcan = new THREE.InstancedMesh(
      cg,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
      TREES.length,
    );
  const tc = new THREE.Color();
  TREES.forEach((t, k) => {
    const gy = groundAt(t.x, t.z);
    e.set(0, wr(0, 6), 0);
    q.setFromEuler(e);
    sc.set(t.s, t.s * wr(0.9, 1.25), t.s);
    ps.set(t.x, gy, t.z);
    m4.compose(ps, q, sc);
    ttr.setMatrixAt(k, m4);
    tcan.setMatrixAt(k, m4);
    tc.setHSL(wr(0.22, 0.32), wr(0.35, 0.55), wr(0.25, 0.38));
    tcan.setColorAt(k, tc);
    addCol({ cx: t.x, cz: t.z, r: 0.3, y1: gy + 3, noTop: true, noCam: true });
  });
  ttr.castShadow = tcan.castShadow = true;
  WORLD.add(ttr, tcan);
  // street lamps + glow pools for the night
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
  const poolG = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(0, 0.2, 2.1);
  const POOL_MAT = new THREE.MeshBasicMaterial({
    map: TX.glow,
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
    ps.set(l.x, CURB, l.z);
    m4.compose(ps, q, sc);
    poles.setMatrixAt(k, m4);
    heads.setMatrixAt(k, m4);
    pools.setMatrixAt(k, m4);
    addCol({ cx: l.x, cz: l.z, r: 0.15, y1: 7, noTop: true, noCam: true, lamp: true });
  });
  poles.castShadow = true;
  pools.renderOrder = 2;
  WORLD.add(poles, heads, pools);
  NIGHT.lampMat = LAMP_MAT;
  NIGHT.poolMat = POOL_MAT;
  // traffic lights: one post per corner with a lamp per approach
  const tlPole = new THREE.InstancedMesh(
    mergeGeos([
      new THREE.CylinderGeometry(0.1, 0.12, 5, 6).translate(0, 2.5, 0),
      new THREE.BoxGeometry(0.45, 1.3, 0.35).translate(0, 4.6, 0),
    ]),
    mat(0x2b2f33),
    LIGHTS_TL.length * 4,
  );
  const bulbG = new THREE.SphereGeometry(0.16, 8, 6);
  const bulbs = new THREE.InstancedMesh(
    bulbG,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    LIGHTS_TL.length * 4,
  );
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
      ps.set(x, CURB, z);
      e.set(0, 0, 0);
      q.setFromEuler(e);
      sc.set(1, 1, 1);
      m4.compose(ps, q, sc);
      tlPole.setMatrixAt(k, m4);
      ps.set(x - (ns ? 0 : sx * 0.2), CURB + 4.6, z - (ns ? sz * 0.2 : 0));
      m4.compose(ps, q, sc);
      bulbs.setMatrixAt(k, m4);
      TL.list.push({ node: n, ns, k });
      addCol({ cx: x, cz: z, r: 0.15, y1: 5, noTop: true, noCam: true });
      k++;
    }
  }
  tlPole.castShadow = true;
  TL.bulbs = bulbs;
  WORLD.add(tlPole, bulbs);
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
function mergeGeos(list) {
  const p = [],
    n = [],
    u = [],
    idx = [];
  let base = 0;
  for (let g of list) {
    if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position,
      N = g.attributes.normal,
      U = g.attributes.uv;
    for (let k = 0; k < P.count; k++) {
      p.push(P.getX(k), P.getY(k), P.getZ(k));
      n.push(N.getX(k), N.getY(k), N.getZ(k));
      u.push(U ? U.getX(k) : 0, U ? U.getY(k) : 0);
      idx.push(base + k);
    }
    base += P.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(idx);
  return g;
}
function updateTrafficLights(t) {
  if (!TL.bulbs) return;
  const c = new THREE.Color();
  for (const l of TL.list) {
    const s = lightState(l.node, l.ns, t);
    c.set(s === 'g' ? 0x2bff88 : s === 'y' ? 0xffc21a : 0xff2a2a);
    TL.bulbs.setColorAt(l.k, c);
  }
  TL.bulbs.instanceColor.needsUpdate = true;
}

function finishBuckets() {
  for (const [k, gb] of BUCKETS) {
    const name = k.split('|')[0];
    const m = new THREE.Mesh(gb.geometry(), matByName(name));
    m.castShadow = !['sidewalk', 'plaza', 'grass', 'lot', 'marks', 'drive', 'path'].includes(name);
    m.receiveShadow = true;
    WORLD.add(m);
  }
  BUCKETS.clear();
}

function buildWorld() {
  buildGroundAndRoads();
  buildBlocks();
  buildAirport();
  buildPark();
  buildBeachAndMarina();
  buildRamps();
  buildProps();
  finishBuckets();
  for (const p of PLACES) if (!p.door) console.warn('place without door', p.id);
  WORLD.traverse((o) => {
    if (o.isMesh) ((o.matrixAutoUpdate = false), o.updateMatrix());
  });
}
