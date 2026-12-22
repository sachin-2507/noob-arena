// The race course: a closed loop of dirt track through rolling hills, with jumps, a mud patch and a
// stream to wade through. Pure maths (no Three.js), so the simulation and the tests use it too.
// Distances are in metres. The track is sampled every ~1 m along its centre line; "s" is the distance
// along the lap from the start line and "d" the sideways offset from the centre (+ = left).

export const TRACK_W = 16; // metres between the rails
export const LAPS = 3;

// Corners of the loop (scaled below). Goes round anticlockwise seen from above, start line first.
const CONTROL = [
  [0, 0],
  [70, -6],
  [140, 4],
  [196, 40],
  [214, 104],
  [186, 160],
  [128, 178],
  [84, 158],
  [40, 162],
  [6, 214],
  [-58, 232],
  [-124, 204],
  [-150, 140],
  [-128, 80],
  [-70, 40],
];
const SCALE = 0.85;

const JUMP_KINDS = [
  { kind: 'log', h: 0.85 },
  { kind: 'hedge', h: 1.0 },
  { kind: 'poles', h: 0.95 },
  { kind: 'hay', h: 0.9 },
];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

/** Rolling hills before the track is cut into them. */
export function hills(x, z) {
  const r = Math.hypot(x - 30, z - 100);
  return (
    4 * Math.sin(x * 0.013 + 0.7) * Math.cos(z * 0.011 - 0.4) +
    2.2 * Math.sin((x + z) * 0.021 + 1.9) +
    1.2 * Math.sin(x * 0.047 - z * 0.031) +
    Math.max(0, r - 230) * 0.22 // the land rises away from the course, which hides the world's edge
  );
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t,
    t3 = t2 * t;
  return (
    0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildCourse() {
  const P = CONTROL.map(([x, z]) => [x * SCALE, z * SCALE]);
  const n = P.length;
  // dense points along the spline, then resample at even spacing
  const dense = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1],
      b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = cum[dense.length];
  const N = Math.round(L);
  const ds = L / N;
  const px = new Float32Array(N),
    pz = new Float32Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * ds;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const a = dense[j],
      b = dense[(j + 1) % dense.length];
    px[i] = lerp(a[0], b[0], t);
    pz[i] = lerp(a[1], b[1], t);
  }
  // direction, left normal, curvature (turn per metre, + = turning left)
  const tx = new Float32Array(N),
    tz = new Float32Array(N),
    nx = new Float32Array(N),
    nz = new Float32Array(N),
    curv = new Float32Array(N),
    yawAt = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N,
      b = (i + 1) % N;
    let dx = px[b] - px[a],
      dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz);
    dx /= l;
    dz /= l;
    tx[i] = dx;
    tz[i] = dz;
    // forward is (sin yaw, cos yaw) and the rider's left is (cos yaw, -sin yaw), i.e. (dz, -dx)
    nx[i] = dz;
    nz[i] = -dx;
    yawAt[i] = Math.atan2(dx, dz);
  }
  for (let i = 0; i < N; i++) {
    const a = yawAt[(i - 3 + N) % N],
      b = yawAt[(i + 3) % N];
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curv[i] = d / (6 * ds); // turn per metre, + when the track bends to the left
  }

  const index = (s) => ((Math.round(s / ds) % N) + N) % N;
  const wrap = (s) => ((s % L) + L) % L;

  // ---- features: pick straight-ish spots near the wanted places
  const straightNear = (s0, span = 45) => {
    let best = s0,
      bestK = Infinity;
    for (let s = s0 - span; s <= s0 + span; s += 2) {
      let k = 0;
      for (let q = -10; q <= 10; q += 2) k += Math.abs(curv[index(s + q)]);
      if (k < bestK) {
        bestK = k;
        best = s;
      }
    }
    return wrap(best);
  };
  const water = { s: straightNear(L * 0.56, 30), half: 7 };
  const mud = { a: straightNear(L * 0.4, 25) - 22, b: 0 };
  mud.b = mud.a + 40;
  const jumps = [0.13, 0.27, 0.72, 0.86].map((f, i) => ({
    s: straightNear(L * f),
    ...JUMP_KINDS[i % JUMP_KINDS.length],
    id: i,
  }));
  jumps.sort((a, b) => a.s - b.s);

  // ---- heights: hills along the line, smoothed so the track has gentle slopes; dip at the stream
  const py = new Float32Array(N);
  for (let i = 0; i < N; i++) py[i] = hills(px[i], pz[i]);
  for (let pass = 0; pass < 3; pass++) {
    const src = py.slice();
    const R = 24;
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let k = -R; k <= R; k++) sum += src[(i + k + N) % N];
      py[i] = sum / (2 * R + 1);
    }
  }
  const dip = 0.55;
  for (let i = 0; i < N; i++) {
    const dS = Math.abs(sdiff(i * ds, water.s, L));
    py[i] -= dip * (1 - smooth(water.half - 1, water.half + 10, dS));
  }
  // flat ground under each jump so take-off and landing are fair
  for (const jmp of jumps) {
    const i0 = index(jmp.s);
    const h = py[i0];
    for (let k = -34; k <= 34; k++) {
      const i = (i0 + k + N) % N;
      py[i] = lerp(h, py[i], smooth(9, 34, Math.abs(k)));
    }
  }
  const wi = index(water.s);
  water.y = py[wi] + 0.38; // water surface: ankle-deep on the track
  water.x = px[wi];
  water.z = pz[wi];
  // the stream runs across the track, wiggling a little
  // the stream runs across the track, wiggling a little; away from the ford its surface follows the
  // lie of the land (so it never hangs in the air), at the ford it is ankle-deep on the track
  // It starts at a pond on one side (going further that way it would meet the track again) and runs
  // off into the hills on the other.
  water.line = [];
  for (let k = -74; k <= 330; k += 3) {
    const w = Math.sin(k * 0.05) * 6 + Math.sin(k * 0.013) * 14 * smooth(40, 120, k);
    const x = px[wi] + nx[wi] * k + tx[wi] * w,
      z = pz[wi] + nz[wi] * k + tz[wi] * w;
    const y = lerp(water.y, hills(x, z) - 0.5, smooth(14, 34, Math.abs(k)));
    water.line.push([x, z, y]);
  }
  {
    const [x, z, y] = water.line[0];
    const k = -86;
    water.pond = { x: px[wi] + nx[wi] * k, z: pz[wi] + nz[wi] * k, r: 13, y };
  }

  // ---- spatial buckets of track samples, for "how far from the track is this point?"
  const B = 16;
  const buckets = new Map();
  const bucket = (bx, bz) => (bx + 4096) * 8192 + bz + 4096;
  for (let i = 0; i < N; i++) {
    const key = bucket(Math.floor(px[i] / B), Math.floor(pz[i] / B));
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i);
  }
  function nearestSample(x, z, reach = 2) {
    const bx = Math.floor(x / B),
      bz = Math.floor(z / B);
    let best = -1,
      bd = Infinity;
    for (let a = -reach; a <= reach; a++)
      for (let b = -reach; b <= reach; b++) {
        const list = buckets.get(bucket(bx + a, bz + b));
        if (!list) continue;
        // (no nearer than its edge: skip it when something closer is known)
        const ex = Math.max(0, (bx + a) * B - x, x - (bx + a + 1) * B);
        const ez = Math.max(0, (bz + b) * B - z, z - (bz + b + 1) * B);
        if (ex * ex + ez * ez > bd) continue;
        for (const i of list) {
          const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      }
    return best < 0 ? null : { i: best, dist: Math.sqrt(bd) };
  }
  /** Distance to the stream's middle line, and the water surface height there. */
  const line = Float64Array.from(water.line.flat()); // (asked for at every corner of the land: plain numbers are quicker)
  function distToStream(x, z) {
    let bd = Infinity,
      by = water.y;
    for (let k = 0; k < line.length - 3; k += 3) {
      const ax = line[k],
        az = line[k + 1],
        ay = line[k + 2],
        bx = line[k + 3],
        bz = line[k + 4],
        bY = line[k + 5];
      if (Math.abs(x - ax) > bd + 4 && Math.abs(x - bx) > bd + 4) continue; // can't be closer than the best
      if (Math.abs(z - az) > bd + 4 && Math.abs(z - bz) > bd + 4) continue;
      const vx = bx - ax,
        vz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      const d = Math.hypot(x - ax - vx * t, z - az - vz * t);
      if (d < bd) {
        bd = d;
        by = ay + (bY - ay) * t;
      }
    }
    const pd = Math.hypot(x - water.pond.x, z - water.pond.z) - water.pond.r;
    if (pd < bd) {
      bd = Math.max(0, pd);
      by = water.pond.y;
    }
    return { d: bd, y: by };
  }

  /** Ground height at any point, before it is baked into the grid. */
  function groundExact(x, z) {
    const base = hills(x, z);
    const near = nearestSample(x, z);
    let h = base;
    let dT = Infinity;
    if (near) {
      dT = near.dist;
      h = lerp(py[near.i], base, smooth(TRACK_W / 2 + 1, TRACK_W / 2 + 16, dT));
    }
    const st = distToStream(x, z),
      dR = st.d;
    if (dR < 12) {
      const bed = st.y - 0.9;
      const carve = 1 - smooth(4, 10, dR);
      const off = smooth(TRACK_W / 2, TRACK_W / 2 + 5, dT); // the track itself keeps its own (dipped) height
      h = lerp(h, lerp(h, Math.min(h, bed), carve), off);
    }
    return h;
  }

  // ---- bake heights into a grid: fast, and the same numbers the 3D ground mesh is built from
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < N; i++) {
    minX = Math.min(minX, px[i]);
    maxX = Math.max(maxX, px[i]);
    minZ = Math.min(minZ, pz[i]);
    maxZ = Math.max(maxZ, pz[i]);
  }
  const M = 150; // margin around the track
  const cell = 2.5;
  const grid = {
    x0: Math.floor((minX - M) / cell) * cell,
    z0: Math.floor((minZ - M) / cell) * cell,
    cell,
  };
  grid.nx = Math.ceil((maxX + M - grid.x0) / cell) + 1;
  grid.nz = Math.ceil((maxZ + M - grid.z0) / cell) + 1;
  grid.h = new Float32Array(grid.nx * grid.nz);
  for (let iz = 0; iz < grid.nz; iz++)
    for (let ix = 0; ix < grid.nx; ix++)
      grid.h[iz * grid.nx + ix] = groundExact(grid.x0 + ix * cell, grid.z0 + iz * cell);

  /** Ground height anywhere (bilinear in the grid; outside it, the plain hills). */
  function ground(x, z) {
    const fx = (x - grid.x0) / cell,
      fz = (z - grid.z0) / cell;
    const ix = Math.floor(fx),
      iz = Math.floor(fz);
    if (ix < 0 || iz < 0 || ix >= grid.nx - 1 || iz >= grid.nz - 1) return hills(x, z);
    const tx_ = fx - ix,
      tz_ = fz - iz;
    const h = grid.h,
      w = grid.nx,
      k = iz * w + ix;
    return lerp(lerp(h[k], h[k + 1], tx_), lerp(h[k + w], h[k + w + 1], tx_), tz_);
  }

  /** Where is (x, z) along the track? Searches near `hint` (a sample index) first. */
  function locate(x, z, hint = -1) {
    let best = -1,
      bd = Infinity;
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) {
        const i = (hint + k + N) % N;
        const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    }
    if (best < 0 || bd > 400) {
      const near = nearestSample(x, z, 3);
      if (near) best = near.i;
      else {
        for (let i = 0; i < N; i++) {
          const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      }
    }
    const i = best;
    const along = (x - px[i]) * tx[i] + (z - pz[i]) * tz[i];
    const d = (x - px[i]) * nx[i] + (z - pz[i]) * nz[i];
    return { i, s: wrap(i * ds + along), d };
  }

  function surfaceAt(s, d = 0) {
    if (Math.abs(sdiff(s, water.s, L)) < water.half) return 'water';
    if (sdiff(s, mud.a, L) >= 0 && sdiff(s, mud.b, L) <= 0 && Math.abs(d) < TRACK_W / 2) return 'mud';
    return 'dirt';
  }

  /** The next jump ahead of s, and how far away it is. */
  function nextJump(s) {
    let best = null,
      bd = Infinity;
    for (const j of jumps) {
      const d = wrap(j.s - s);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    return { jump: best, dist: bd };
  }

  /** Grid spots behind the start line: 2 rows of 3. */
  function startSpots(n) {
    const spots = [];
    for (let k = 0; k < n; k++) {
      const row = Math.floor(k / 3),
        col = k % 3;
      const s = wrap(-9 - row * 7);
      const i = index(s);
      const d = (col - 1) * 4.6 + (row % 2) * 1.5;
      spots.push({ x: px[i] + nx[i] * d, z: pz[i] + nz[i] * d, yaw: yawAt[i] });
    }
    return spots;
  }

  return {
    L,
    N,
    ds,
    px,
    pz,
    py,
    tx,
    tz,
    nx,
    nz,
    curv,
    yawAt,
    jumps,
    mud,
    water,
    grid,
    index,
    wrap,
    ground,
    locate,
    surfaceAt,
    nextJump,
    startSpots,
    nearestSample,
    distToStream,
  };
}

/** Signed shortest difference a - b around a loop of length L. */
export function sdiff(a, b, L) {
  let d = (a - b) % L;
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}
