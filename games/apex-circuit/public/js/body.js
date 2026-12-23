// The shape of the GT car: one smooth skin drawn through cross-sections, cut away over the wheels, with the holes
// for lamps, grilles, vents and windows cut by the shader so their edges stay sharp at any distance.
// x to the left, y up, z forward, in metres, the ground at 0. Only shapes here; car3d.js puts them together.
const V3 = THREE.Vector3;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const AXLE = { f: 1.36, r: -1.34, xf: 0.815, xr: 0.81, R: 0.345, arch: 0.388 };

/** A smooth curve through [z, value] keys that never overshoots them. */
function keys(list) {
  const n = list.length;
  const d = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) d.push((list[i + 1][1] - list[i][1]) / (list[i + 1][0] - list[i][0]));
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push(d[0]);
    else if (i === n - 1) m.push(d[n - 2]);
    else m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  }
  return (z) => {
    if (z <= list[0][0]) return list[0][1];
    if (z >= list[n - 1][0]) return list[n - 1][1];
    let i = 0;
    while (list[i + 1][0] < z) i++;
    const h = list[i + 1][0] - list[i][0];
    const t = (z - list[i][0]) / h;
    const a = t * t * (3 - 2 * t);
    const b = t * (1 - t) * (1 - t) * h;
    const c = t * t * (t - 1) * h;
    return lerp(list[i][1], list[i + 1][1], a) + b * m[i] + c * m[i + 1];
  };
}
/** A cubic B-spline over control points, held at both ends. */
function spline(P, t) {
  const n = P.length;
  const s = t * (n - 1);
  const at = (i) => {
    if (i < 0) return [2 * P[0][0] - P[-i][0], 2 * P[0][1] - P[-i][1]];
    if (i >= n) {
      const j = 2 * (n - 1) - i;
      return [2 * P[n - 1][0] - P[j][0], 2 * P[n - 1][1] - P[j][1]];
    }
    return P[i];
  };
  const i = Math.min(n - 2, Math.floor(s));
  const f = s - i;
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const w0 = ((1 - f) * (1 - f) * (1 - f)) / 6;
  const w1 = (3 * f * f * f - 6 * f * f + 4) / 6;
  const w2 = (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6;
  const w3 = (f * f * f) / 6;
  return [a[0] * w0 + b[0] * w1 + c[0] * w2 + d[0] * w3, a[1] * w0 + b[1] * w1 + c[1] * w2 + d[1] * w3];
}

/* ---------------- the lower body ---------------- */
export const NOSE = 2.34;
export const TAIL = -2.27;
const width = keys([
  [-2.27, 0.9],
  [-2.05, 0.94],
  [-1.7, 0.972],
  [-1.34, 0.99],
  [-0.95, 0.965],
  [-0.55, 0.915],
  [0.1, 0.895],
  [0.7, 0.92],
  [1.05, 0.955],
  [1.36, 0.968],
  [1.75, 0.955],
  [2.05, 0.925],
  [2.34, 0.9],
]);
const sill = keys([
  [-2.27, 0.33],
  [-1.95, 0.2],
  [-1.7, 0.13],
  [1.7, 0.115],
  [2.34, 0.115],
]);
// the ridge of the wings over the wheels
const crest = keys([
  [-2.27, 0.84],
  [-2.05, 0.865],
  [-1.7, 0.898],
  [-1.34, 0.905],
  [-0.9, 0.868],
  [-0.5, 0.835],
  [0.2, 0.81],
  [0.75, 0.802],
  [1.1, 0.81],
  [1.36, 0.808],
  [1.7, 0.755],
  [2.0, 0.655],
  [2.2, 0.565],
  [2.34, 0.5],
]);
// the middle: bonnet, then the deck under the cabin, then the tail
const spine = keys([
  [-2.27, 0.872],
  [-2.2, 0.892],
  [-1.9, 0.886],
  [-1.4, 0.9],
  [-0.4, 0.86],
  [0.5, 0.85],
  [0.85, 0.838],
  [1.36, 0.762],
  [1.8, 0.672],
  [2.1, 0.585],
  [2.34, 0.49],
]);
const wasp = keys([
  [-2.27, 0],
  [-1.9, 0.004],
  [-0.95, 0.012],
  [-0.4, 0.05],
  [0.3, 0.052],
  [0.85, 0.03],
  [1.1, 0.006],
  [2.34, 0],
]); // the flanks draw in between the wheels, low down

/** A point of the skin. t: 0 at the sill, 1 on the middle line of the car. */
export function skin(z, t) {
  const W = width(z);
  const y0 = sill(z);
  const c = crest(z);
  const mid = spine(z);
  const h = c - y0;
  const w = wasp(z);
  const P = [
    [W - 0.055, y0],
    [W - 0.012 - w * 0.6, y0 + h * 0.13],
    [W + 0.004 - w, y0 + h * 0.4],
    [W + 0.012, y0 + h * 0.68],
    [W + 0.004, y0 + h * 0.88],
    [W - 0.06, c + 0.02],
    [W - 0.2, c + 0.012],
    [W - 0.36, lerp(c, mid, 0.62)],
    [(W - 0.36) * 0.52, mid],
    [0, mid],
  ];
  const [x, y] = spline(P, t);
  let zz = z;
  let [X, Y] = [x, y];
  // the nose seen from above is bowed, its corners swept back
  const f = sm(1.78, 2.3, z);
  zz -= f * 0.4 * (Math.max(0, x) / 0.95) ** 2.6;
  // and it is closed by drawing the last few centimetres together
  const e = clamp((z - 2.17) / (NOSE - 2.17), 0, 1);
  if (e > 0) {
    const k = (1 - e ** 2.8) ** (1 / 2.8);
    const cy = 0.315;
    Y = cy + (Y - cy) * k;
    X *= 1 - 0.1 * (1 - k);
  }
  // the tail is cut off nearly square, leaning a little forward at the bottom
  const g = clamp((TAIL + 0.07 - z) / 0.07, 0, 1);
  if (g > 0) {
    const k = (1 - g ** 3.4) ** (1 / 3.4);
    const cy = 0.62;
    Y = cy + (Y - cy) * lerp(0.0, 1, k);
    X *= 1 - 0.03 * (1 - k);
  }
  const b = sm(-1.9, -2.27, z);
  zz += b * (0.12 * (Math.max(0, x) / 0.95) ** 3 + 0.09 * clamp((0.75 - Y) / 0.45, 0, 1));
  return [X, Y, zz];
}
/** How low the skin comes at z: the sill, or the edge of a wheel arch. */
function hem(z) {
  let y = 0;
  for (const a of [AXLE.f, AXLE.r]) {
    const d = Math.abs(z - a);
    if (d < AXLE.arch) y = Math.max(y, AXLE.R + 0.004 + Math.sqrt(AXLE.arch * AXLE.arch - d * d));
  }
  return y;
}
function trimmed(z) {
  const y = hem(z);
  if (!y) return 0;
  let a = 0;
  let b = 0.75;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    if (skin(z, m)[1] < y) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
function stations(hi) {
  const out = [];
  const add = (a, b, n, ease) => {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      out.push(lerp(a, b, ease === 'in' ? t * t : ease === 'out' ? 1 - (1 - t) * (1 - t) : t));
    }
  };
  const k = hi ? 1 : 0.42;
  const N = (n) => Math.max(2, Math.round(n * k));
  const arch = (c, n) => {
    out.push(c - AXLE.arch - 0.0015);
    for (let i = 0; i <= n; i++) out.push(c - Math.cos((i / n) * Math.PI) * (AXLE.arch - 0.0004));
    out.push(c + AXLE.arch + 0.0015);
  };
  add(TAIL, TAIL + 0.07, N(9), 'in');
  add(TAIL + 0.07, AXLE.r - AXLE.arch - 0.01, N(12));
  arch(AXLE.r, N(28));
  add(AXLE.r + AXLE.arch + 0.02, AXLE.f - AXLE.arch - 0.01, N(26));
  arch(AXLE.f, N(28));
  add(AXLE.f + AXLE.arch + 0.02, 2.17, N(14));
  add(2.17, NOSE, N(16), 'out');
  out.push(NOSE);
  return out;
}

/** A skin as a mesh: rows of points, mirrored to the other side. f(z, j) gives [x, y, z]. */
function weave(rows) {
  const n = rows.length;
  const m = rows[0].length;
  // the whole row from the left sill over the top to the right one
  const W = 2 * m - 1;
  const pos = new Float32Array(n * W * 3);
  rows.forEach((r, i) =>
    r.forEach(([x, y, z], j) => {
      pos.set([x, y, z], (i * W + j) * 3);
      pos.set([-x, y, z], (i * W + W - 1 - j) * 3);
    }),
  );
  const idx = [];
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < W - 1; j++) {
      const a = i * W + j;
      const b = a + 1;
      const c = a + W;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function bodyShell(hi = true) {
  const J = hi ? 30 : 11;
  const rows = stations(hi).map((z) => {
    const t0 = trimmed(z);
    const row = [];
    for (let j = 0; j <= J; j++) row.push(skin(z, lerp(t0, 1, j / J)));
    row[J][0] = 0;
    return row;
  });
  const g = weave(rows);
  uv0(g);
  return g;
}
const uv0 = (g) =>
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));

/** The rolled edge of the arches and the dark tub behind them: [edge geometry, tub geometry]. */
export function arches(hi = true) {
  const edge = { pos: [], idx: [] };
  const tub = { pos: [], idx: [] };
  const n = hi ? 40 : 14;
  for (const zc of [AXLE.f, AXLE.r])
    for (const s of [1, -1]) {
      const e0 = edge.pos.length / 3;
      const t0 = tub.pos.length / 3;
      for (let i = 0; i <= n + 4; i++) {
        // up the front of the hole, over, and down behind
        const a = clamp((i - 2) / n, 0, 1) * Math.PI;
        const z = zc - Math.cos(a) * (AXLE.arch - 0.0004);
        const drop = i < 2 ? (2 - i) * 0.11 : i > n + 2 ? (i - n - 2) * 0.11 : 0;
        const y = AXLE.R + 0.004 + Math.sin(a) * AXLE.arch - drop;
        let lo = 0;
        let hi2 = 0.75;
        for (let q = 0; q < 20; q++) {
          const m = (lo + hi2) / 2;
          if (skin(z, m)[1] < y) lo = m;
          else hi2 = m;
        }
        const x = skin(z, (lo + hi2) / 2)[0];
        const inn = [Math.cos(a), -Math.sin(a)]; // towards the middle of the wheel (z, y)
        const k = drop ? 0 : 1;
        edge.pos.push(x * s, y, z);
        edge.pos.push((x - 0.012) * s, y + inn[1] * 0.012 * k, z + inn[0] * 0.012);
        edge.pos.push((x - 0.05) * s, y + inn[1] * 0.014 * k, z + inn[0] * 0.014);
        tub.pos.push((x - 0.03) * s, y + inn[1] * 0.004 * k, z + inn[0] * 0.004);
        tub.pos.push(0.5 * s, y + inn[1] * 0.004 * k, z + inn[0] * 0.004);
        // (nothing hangs down behind the rear wheels)
        if (i && !(zc < 0 && i > n + 2)) {
          for (const j of [0, 1]) {
            const a1 = e0 + (i - 1) * 3 + j;
            const b1 = e0 + i * 3 + j;
            if (s > 0) edge.idx.push(a1, a1 + 1, b1, b1, a1 + 1, b1 + 1);
            else edge.idx.push(a1, b1, a1 + 1, b1, b1 + 1, a1 + 1);
          }
          const a1 = t0 + (i - 1) * 2;
          const b1 = t0 + i * 2;
          if (s > 0) tub.idx.push(a1, a1 + 1, b1, b1, a1 + 1, b1 + 1);
          else tub.idx.push(a1, b1, a1 + 1, b1, b1 + 1, a1 + 1);
        }
      }
      // the inner wall
      const m = tub.pos.length / 3;
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI;
        tub.pos.push(0.5 * s, AXLE.R + Math.sin(a) * AXLE.arch, zc - Math.cos(a) * AXLE.arch);
      }
      tub.pos.push(0.5 * s, 0.12, zc - AXLE.arch, 0.5 * s, 0.12, zc + AXLE.arch, 0.5 * s, 0.12, zc);
      const mid = m + 15;
      for (let i = 0; i < 12; i++)
        tub.idx.push(...(s > 0 ? [mid, m + i + 1, m + i] : [mid, m + i, m + i + 1]));
      tub.idx.push(
        ...(s > 0 ? [mid, m, m + 13, mid, m + 14, m + 12] : [mid, m + 13, m, mid, m + 12, m + 14]),
      );
    }
  return [edge, tub].map((d) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
    g.setIndex(d.idx);
    g.computeVertexNormals();
    uv0(g);
    return g;
  });
}

/* ---------------- the cabin ---------------- */
const roofY = keys([
  [-1.95, 0.87],
  [-1.7, 0.922],
  [-1.3, 1.032],
  [-0.85, 1.142],
  [-0.4, 1.205],
  [-0.1, 1.218],
  [0.08, 1.2],
  [0.3, 1.112],
  [0.6, 0.975],
  [0.86, 0.852],
  [0.95, 0.8],
]);
const roofW = keys([
  [-1.95, 0.4],
  [-1.5, 0.47],
  [-0.9, 0.53],
  [-0.3, 0.555],
  [0.1, 0.56],
  [0.5, 0.63],
  [0.95, 0.7],
]);
const baseW = keys([
  [-1.95, 0.5],
  [-1.5, 0.63],
  [-1.0, 0.735],
  [-0.4, 0.79],
  [0.2, 0.795],
  [0.7, 0.775],
  [0.95, 0.75],
]);
export function shell2(z, t, inset = 0) {
  const top = roofY(z);
  const w = roofW(z);
  const b = baseW(z);
  const y0 = Math.min(0.8, top - 0.05);
  const h = top - y0;
  const P = [
    [b + 0.012, y0],
    [b, y0 + h * 0.2],
    [lerp(b, w, 0.42) + 0.012, y0 + h * 0.52],
    [lerp(b, w, 0.84) + 0.02, y0 + h * 0.83],
    [w + 0.015, y0 + h * 0.965],
    [w - 0.09, top - 0.004],
    [w * 0.5, top],
    [0, top],
  ];
  let [x, y] = spline(P, t);
  // the windscreen is bowed: its sides lie further back
  const f = sm(0.0, 0.45, z);
  const g = sm(-0.6, -1.4, z);
  const zz = z - f * 0.42 * x * x + g * 0.16 * x * x;
  if (inset) {
    x -= inset * Math.sign(x) * (x > 0.05 ? 1 : x / 0.05);
    y -= inset;
  }
  return [Math.max(0, x), y, zz];
}
export function cabinShell(hi = true, inset = 0) {
  const J = hi ? 26 : 9;
  const n = hi ? 58 : 16;
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const z = lerp(-1.95, 0.95, i / n);
    const row = [];
    for (let j = 0; j <= J; j++) row.push(shell2(z, j / J, inset));
    row[J][0] = 0;
    rows.push(row);
  }
  const g = weave(rows);
  uv0(g);
  return g;
}

/** A piece of the lower skin on its own, a little way in or out: the glass over a lamp. */
export function patchOf(z0, z1, t0, t1, off, n = 14) {
  const g = new THREE.BufferGeometry();
  const pos = [];
  const idx = [];
  for (const s of [1, -1]) {
    const b = pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const z = lerp(z0, z1, i / n);
        const t = lerp(t0, t1, j / n);
        const p = skin(z, t);
        const a = skin(z + 0.004, t);
        const c = skin(z, t + 0.004);
        const nn = new V3(a[0] - p[0], a[1] - p[1], a[2] - p[2])
          .cross(new V3(c[0] - p[0], c[1] - p[1], c[2] - p[2]))
          .normalize();
        if (nn.y < 0) nn.negate();
        pos.push((p[0] + nn.x * off) * s, p[1] + nn.y * off, p[2] + nn.z * off);
        if (i && j) {
          const q = b + i * (n + 1) + j;
          const [A, B, C, D] = [q - n - 2, q - 1, q - n - 1, q];
          if (s > 0) idx.push(A, B, C, C, B, D);
          else idx.push(A, C, B, C, D, B);
        }
      }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  uv0(g);
  return g;
}

/* ---------------- what the shader cuts and draws on the skin ---------------- */
// Signed distances in metres: below 0 is inside the hole.
export const CUTS = /* glsl */ `
float gBox( vec2 p, vec2 c, vec2 h, float r ) { vec2 d = abs( p - c ) - h + r; return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ) - r; }
float gEdge( vec2 p, vec2 a, vec2 b ) { vec2 e = normalize( b - a ); return dot( p - a, vec2( e.y, -e.x ) ); }
// four corners, counter-clockwise; r rounds them
float gQuad( vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r ) {
  vec4 e = vec4( gEdge( p, a, b ), gEdge( p, b, c ), gEdge( p, c, d ), gEdge( p, d, a ) ) + r;
  vec2 m = max( e.xy, e.zw ), q = max( m, 0.0 );
  // (near enough round at the corners)
  return ( min( max( m.x, m.y ), 0.0 ) + length( q ) ) - r;
}
#ifdef GT_CABIN
float gtHoles( vec3 p, vec3 n ) {
  float ax = abs( p.x );
  // windscreen
  float w = 9.0;
  if ( n.z > 0.2 && p.z > -0.05 ) {
    float k = ( p.y - 0.86 ) / 0.33;
    w = max( max( 0.876 - p.y, p.y - 1.172 ), ax - mix( 0.655, 0.505, k ) );
    w = max( w, ( ax - mix( 0.61, 0.47, k ) + 0.862 - p.y ) * 0.72 );
  }
  // side windows, in two panes
  float s = gQuad( vec2( p.z, p.y ), vec2( -0.52, 0.895 ), vec2( 0.555, 0.885 ), vec2( 0.03, 1.137 ), vec2( -0.47, 1.142 ), 0.03 );
  float q = gQuad( vec2( p.z, p.y ), vec2( -1.03, 0.945 ), vec2( -0.585, 0.9 ), vec2( -0.545, 1.128 ), vec2( -0.74, 1.103 ), 0.03 );
  s = max( min( s, q ), 0.45 - abs( n.x ) );
  // the back window
  float b = 9.0;
  if ( n.z < -0.08 && p.z < -0.7 ) b = max( gQuad( vec2( ax, p.z ), vec2( -1.0, -1.56 ), vec2( 0.385, -1.52 ), vec2( 0.475, -0.8 ), vec2( -1.0, -0.76 ), 0.05 ), abs( n.x ) - 0.62 );
  return min( w, min( s, b ) );
}
float gtLines( vec3 p, vec3 n ) {
  // the top of the door frame
  float d = abs( gQuad( vec2( p.z, p.y ), vec2( -0.56, 0.7 ), vec2( 0.68, 0.7 ), vec2( 0.045, 1.168 ), vec2( -0.505, 1.172 ), 0.04 ) );
  return abs( n.x ) > 0.35 ? d : 9.0;
}
#else
float gtLamp( vec3 p ) {
  // seen from above: a slim lamp swept back along the wing
  return max( gQuad( vec2( abs( p.x ), p.z ), vec2( 0.5, 1.985 ), vec2( 0.79, 1.8 ), vec2( 0.865, 1.885 ), vec2( 0.56, 2.085 ), 0.03 ), 0.5 - p.y );
}
float gtHoles( vec3 p, vec3 n ) {
  float ax = abs( p.x ), h = 9.0;
  if ( p.z > 1.6 ) {
    if ( n.y > 0.25 ) h = gtLamp( p );
    if ( n.y < 0.75 ) {
      vec2 q = vec2( ax, p.y );
      h = min( h, gQuad( q, vec2( -1.0, 0.185 ), vec2( 0.47, 0.185 ), vec2( 0.385, 0.405 ), vec2( -1.0, 0.405 ), 0.035 ) );
      h = min( h, gQuad( q, vec2( 0.565, 0.19 ), vec2( 0.815, 0.2 ), vec2( 0.8, 0.41 ), vec2( 0.5, 0.385 ), 0.035 ) );
    }
  }
  // no deck under the cabin: you look down into it
  if ( n.y > 0.5 && p.z < 0.8 && p.z > -1.6 ) h = min( h, gQuad( vec2( ax, p.z ), vec2( -1.0, -1.5 ), vec2( 0.56, -1.4 ), vec2( 0.7, 0.55 ), vec2( -1.0, 0.72 ), 0.05 ) );
  // air out of the bonnet
  if ( n.y > 0.6 && p.z > 1.0 ) {
    vec2 q = vec2( ax, p.z );
    h = min( h, gQuad( q, vec2( 0.13, 1.27 ), vec2( 0.46, 1.17 ), vec2( 0.48, 1.34 ), vec2( 0.15, 1.52 ), 0.03 ) );
  }
  // and out of the wings over the front wheels: four slots
  if ( n.y > 0.55 && ax > 0.66 && p.z > 1.0 && p.z < 1.62 ) {
    float k = p.z - 1.12, i = clamp( floor( k / 0.085 ), 0.0, 3.0 );
    h = min( h, gBox( vec2( ax, k - i * 0.085 ), vec2( 0.785, 0.028 ), vec2( 0.085, 0.02 ), 0.018 ) );
  }
  if ( abs( n.x ) > 0.45 ) {
    vec2 q = vec2( p.z, p.y );
    // behind the front wheels, and the mouth in front of the rear ones
    h = min( h, gQuad( q, vec2( 0.8, 0.31 ), vec2( 0.925, 0.31 ), vec2( 0.905, 0.66 ), vec2( 0.845, 0.66 ), 0.02 ) );
    h = min( h, gQuad( q, vec2( -0.9, 0.55 ), vec2( -0.7, 0.5 ), vec2( -0.66, 0.735 ), vec2( -0.83, 0.755 ), 0.03 ) );
  }
  // open behind the rear wheels, so that the tyres can be seen and the air gets out
  if ( p.z < -1.7 ) h = min( h, max( 0.625 - ax, p.y - 0.4 + 0.1 * smoothstep( 0.72, 0.62, ax ) ) );
  if ( p.z < -2.0 ) {
    // lamps and the grille of the tail
    h = min( h, gQuad( vec2( ax, p.y ), vec2( 0.36, 0.715 ), vec2( 0.86, 0.69 ), vec2( 0.845, 0.765 ), vec2( 0.4, 0.765 ), 0.02 ) );
    h = min( h, gBox( vec2( ax, p.y ), vec2( 0.0, 0.565 ), vec2( 0.6, 0.075 ), 0.03 ) );
  }
  return h;
}
float gtLines( vec3 p, vec3 n ) {
  float ax = abs( p.x ), d = 9.0;
  vec2 s = vec2( p.z, p.y ), t = vec2( ax, p.z );
  if ( abs( n.x ) > 0.4 ) {
    // door, sill, the joints of the bumpers
    d = min( d, abs( gQuad( s, vec2( -0.5, 0.235 ), vec2( 0.7, 0.225 ), vec2( 0.7, 1.4 ), vec2( -0.57, 1.4 ), 0.06 ) ) );
    d = min( d, max( abs( p.z - 1.83 + ( p.y - 0.5 ) * 0.25 ), 0.5 - p.y - 0.3 ) );
    d = min( d, max( abs( p.z + 1.83 - ( p.y - 0.5 ) * 0.2 ), 0.0 ) );
  }
  if ( n.y > 0.5 ) {
    if ( p.z > 0.6 ) {
      d = min( d, abs( gQuad( t, vec2( -1.0, 0.6 ), vec2( 0.735, 0.6 ), vec2( 0.52, 2.02 ), vec2( -1.0, 2.13 ), 0.06 ) ) );
    }
    if ( p.z < -1.2 ) d = min( d, abs( gQuad( t, vec2( -1.0, -2.16 ), vec2( 0.6, -2.14 ), vec2( 0.7, -1.2 ), vec2( -1.0, -1.0 ), 0.05 ) ) );
  }
  return d;
}
#endif
`;
