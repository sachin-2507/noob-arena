/* The city square: worn paving round an old stone fountain, trees in stone tubs, lamps, benches, abandoned cars,
   a road all round it and streets of shops behind. Also what is solid in it, and the crates that break. */

const ARENA = 38; // how far from the middle anyone can go
const colliders = [];
const crates = [];
const addCircle = (x, z, r) => colliders.push({ c: true, x, z, r });
const addBox = (x, z, w, d) => colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
// what the camera must not look through: [x, z, radius, from, to]
const inTheWay = [];

const city = (() => {
  const PI = Math.PI;
  const { Batch, vm, mat, props, hash } = REAL;
  const steel = (o) => vm('steel', { rough: 0.5, metal: 0.7, ...o });
  const plain = (o) => vm('plain', o);
  const root = new THREE.Group();
  scene.add(root);
  // four quarters, so what lies behind the camera is not drawn
  const quarters = [0, 1, 2, 3].map(() => new Batch());
  const at = (x, z) => quarters[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)];
  const low = new Batch(); // lies on the ground, throws no shadow
  // a lamp post or a branch right in front of the camera thins out, so it never hides the fight
  const thinned = new Set();
  const thinNear = (m) => {
    if (thinned.has(m)) return;
    thinned.add(m);
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      if (before) before.call(this, sh, r);
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'varying float nearK;\nvoid main() {')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n  nearK = - mvPosition.z + 9.0 * ( 1.0 - smoothstep( 0.4, 1.4, ( modelMatrix * vec4( transformed, 1.0 ) ).y ) );',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'varying float nearK;\nvoid main() {')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
  if ( nearK < 4.4 ) {
    ivec2 q = ivec2( gl_FragCoord.xy ) & 3;
    int b = ( ( q.x ^ q.y ) & 1 ) * 8 + ( q.y & 1 ) * 4 + ( ( ( q.x ^ q.y ) >> 1 ) & 1 ) * 2 + ( ( q.y >> 1 ) & 1 );
    if ( smoothstep( 2.4, 4.4, nearK ) < ( float( b ) + 0.5 ) / 16.0 ) discard;
  }`,
        );
    };
    m.customProgramCacheKey = function () {
      return `near${key ? key.call(this) : ''}`;
    };
    m.needsUpdate = true;
  };
  const flat = (m, x0, z0, x1, z1, y, color) =>
    low.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color);
  const lathe = (pts, seg = REAL.LOW ? 28 : 56) =>
    new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    );

  /* ---------------- the ground ---------------- */
  const ROAD = -0.14; // the road lies a kerb lower
  const [IN, OUT, WALL] = [42.4, 52, 57]; // the road's edges, and where the houses stand
  const slabs = mat('pavement', { vc: true, tile: 2.1, macro: 0.3, nrm: 1.1, rough: 1.55, env: 0.9 });
  const setts = mat('stone', { vc: true, tile: 1.5, macro: 0.35, rough: 0.85 });
  const kerb = vm('concrete', { macro: 0.25, tile: 1.6 });
  flat(mat('asphalt', { vc: true, macro: 0.3, tile: 3.6 }), -190, -190, 190, 190, ROAD, '#9b9a99');
  flat(slabs, -IN, -IN, IN, IN, 0, '#a2a5a7');
  // bands of dark granite: rings round the fountain, and paths from it to the middle of each side
  const band = (r0, r1, color, y) => {
    const g = new THREE.RingGeometry(r0, r1, REAL.LOW ? 48 : 96, 1).rotateX(-PI / 2);
    low.geo(setts, g, color, 0, y, 0);
  };
  band(4.3, 6.1, '#8b8073', 0.006);
  band(6.1, 6.55, '#4f4b49', 0.007);
  band(11.4, 11.85, '#4f4b49', 0.006);
  band(11.85, 12.8, '#94887a', 0.005);
  band(12.8, 13.25, '#4f4b49', 0.006);
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    for (const s of [-2.6, 2.6]) {
      const [a, b] = [13.2, IN - 0.4];
      const p = (u, v) => [dx * u + dz * v, dz * u - dx * v];
      const [c1, c2] = [p(a, s - 0.22), p(b, s + 0.22)];
      flat(
        setts,
        Math.min(c1[0], c2[0]),
        Math.min(c1[1], c2[1]),
        Math.max(c1[0], c2[0]),
        Math.max(c1[1], c2[1]),
        0.005,
        '#55504d',
      );
    }
  for (const s of [-1, 1]) {
    // the edge of the square, and its kerb
    flat(setts, -IN + 0.5, s * 37.1 - 0.25, IN - 0.5, s * 37.1 + 0.25, 0.004, '#5b5552');
    flat(setts, s * 37.1 - 0.25, -IN + 0.5, s * 37.1 + 0.25, IN - 0.5, 0.0045, '#5b5552');
    low.box(kerb, 0, ROAD / 2, s * (IN + 0.12), IN * 2 + 0.48, -ROAD + 0.01, 0.24, '#a9a49b', 'y');
    low.box(kerb, s * (IN + 0.12), ROAD / 2, 0, 0.24, -ROAD + 0.01, IN * 2, '#a9a49b', 'y');
  }
  // the pavements across the road: a block on each side, one on each corner
  const E = 190;
  const block = (x0, z0, x1, z1) => {
    flat(mat('concreteFloor', { vc: true, macro: 0.3, slab: 1.6 }), x0, z0, x1, z1, 0, '#b1aca3');
    const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
    for (const [z, s] of [
      [z0, -1],
      [z1, 1],
    ])
      if (Math.abs(z) < E)
        low.box(kerb, cx, ROAD / 2, z + s * 0.1, w + 0.4, -ROAD + 0.01, 0.22, '#a9a49b', 'y');
    for (const [x, s] of [
      [x0, -1],
      [x1, 1],
    ])
      if (Math.abs(x) < E) low.box(kerb, x + s * 0.1, ROAD / 2, cz, 0.22, -ROAD + 0.01, d, '#a9a49b', 'y');
  };
  for (const s of [-1, 1]) {
    block(-IN, s > 0 ? OUT : -E, IN, s > 0 ? E : -OUT);
    block(s > 0 ? OUT : -E, -IN, s > 0 ? E : -OUT, IN);
    for (const q of [-1, 1]) block(s > 0 ? OUT : -E, q > 0 ? OUT : -E, s > 0 ? E : -OUT, q > 0 ? E : -OUT);
  }
  /* lines on the road */
  const mid = (IN + OUT) / 2;
  const Y = ROAD + 0.008;
  for (const s of [-1, 1]) {
    for (let u = -37; u <= 37; u += 4.4) {
      REAL.line(low, u, Y, s * mid, 2, 0.13);
      REAL.line(low, s * mid, Y, u, 0.13, 2);
    }
    for (const r of [IN + 0.6, OUT - 0.6]) {
      REAL.line(low, 0, Y, s * r, IN * 2 - 8, 0.1);
      REAL.line(low, s * r, Y, 0, 0.1, IN * 2 - 8);
    }
    for (const q of [-1, 1]) {
      // crossings near the corners, and the road going on out of town
      for (let i = -4.1; i <= 4.2; i += 1.17) {
        REAL.line(low, q * (IN - 2), Y, s * (mid + i), 2.6, 0.58);
        REAL.line(low, s * (mid + i), Y, q * (IN - 2), 0.58, 2.6);
        REAL.line(low, q * (OUT + 2.2), Y, s * (mid + i), 2.6, 0.58);
        REAL.line(low, s * (mid + i), Y, q * (OUT + 2.2), 0.58, 2.6);
      }
      for (let u = OUT + 7; u < 150; u += 4.4) {
        REAL.line(low, q * u, Y, s * mid, 2, 0.13);
        REAL.line(low, s * mid, Y, q * u, 0.13, 2);
      }
    }
  }
  // tar over old cracks, manholes, drains; stains and leaves on the square
  const rnd = REAL.rng(77);
  const tar = plain({ rough: 0.4 });
  for (let i = 0; i < 22; i++) {
    const s = rnd() < 0.5 ? -1 : 1;
    const [u, r] = [(rnd() - 0.5) * 90, s * (mid + (rnd() - 0.5) * 7)];
    const [x, z] = rnd() < 0.5 ? [u, r] : [r, u];
    if (i % 3) low.box(tar, x, ROAD + 0.002, z, 1 + rnd() * 3, 0.006, 0.8 + rnd() * 2, '#222325', 'y');
    else low.cyl(steel({ rough: 0.6 }), x, ROAD + 0.004, z, 0.36, 0.36, 0.02, '#4c4b49', 20);
  }
  for (const [x, z] of [
    [9.6, 3.2],
    [-17.5, -28],
    [-11, 21],
    [28, 13.5],
  ])
    low.cyl(steel({ rough: 0.55 }), x, 0.004, z, 0.38, 0.38, 0.012, '#5a5753', 22);
  {
    const leaf = plain({ rough: 0.8 });
    const tones = ['#7b5a22', '#8a6a2a', '#5f6a2c', '#6d4a22', '#7c4a1e'];
    for (let i = 0; i < (REAL.LOW ? 120 : 420); i++) {
      // most lie under the trees, the rest where the wind left them
      const t = [
        [-16, -16],
        [16, -16],
        [-16, 16],
        [16, 16],
        [-30, 0],
        [30, 0],
        [0, -30],
        [0, 30],
      ][i % 8];
      const a = rnd() * 6.28;
      const r = 1.5 + rnd() * rnd() * 9;
      const [x, z, s] = [t[0] + Math.cos(a) * r, t[1] + Math.sin(a) * r, 0.05 + rnd() * 0.045];
      if (Math.hypot(x, z) < 4.6) continue;
      const q = rnd() * 6.28;
      const [c, n] = [Math.cos(q) * s, Math.sin(q) * s];
      const h = () => 0.012 + rnd() * 0.02;
      low.quad(
        leaf,
        [x - c, h(), z - n],
        [x + n * 0.6, h(), z - c * 0.6],
        [x + c, h(), z + n],
        [x - n * 0.6, h(), z + c * 0.6],
        tones[i % 5],
      );
    }
  }

  /* ---------------- the fountain ---------------- */
  const old = vm('stone', { macro: 0.4, tile: 1.7, rough: 0.8 });
  const wetStone = vm('stone', { macro: 0.4, tile: 1.7, rough: 0.34, env: 1.3 });
  const b0 = new Batch();
  const S = '#b3a58f';
  b0.geo(
    old,
    lathe([
      [3.86, 0.2],
      [3.86, 0.86],
      [3.9, 0.97],
      [4.0, 1.02],
      [4.28, 1.02],
      [4.36, 0.98],
      [4.38, 0.9],
      [4.3, 0.83],
      [4.18, 0.8],
      [4.16, 0.36],
      [4.24, 0.3],
      [4.38, 0.26],
      [4.4, 0],
    ]),
    S,
  );
  // pilasters round the wall
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    b0.at(Math.sin(a) * 4.2, 0.58, Math.cos(a) * 4.2, a);
    b0.box(old, 0, 0, 0, 0.42, 0.5, 0.16, '#a89a84', 'yY');
    b0.pop();
  }
  b0.geo(
    wetStone,
    lathe([
      [1.02, 0.2],
      [1.02, 0.95],
      [0.86, 1.02],
      [0.62, 1.12],
      [0.42, 1.42],
      [0.36, 1.72],
      [0.42, 1.92],
      [0.56, 2.02],
      [1.12, 2.18],
      [1.52, 2.36],
      [1.62, 2.46],
      [1.62, 2.52],
      [1.5, 2.52],
      [1.3, 2.42],
      [0.3, 2.34],
      [0.24, 2.6],
      [0.2, 2.86],
      [0.24, 3.0],
      [0.34, 3.08],
      [0.62, 3.2],
      [0.8, 3.36],
      [0.82, 3.42],
      [0.76, 3.43],
      [0.6, 3.36],
      [0.12, 3.32],
      [0.1, 3.5],
      [0.17, 3.62],
      [0.19, 3.72],
      [0.12, 3.86],
      [0.03, 3.98],
      [0, 4.0],
    ]),
    '#8e8374',
  );
  // carved leaves under the big bowl, four lions' worth of blocks at its foot
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    b0.at(Math.sin(a) * 0.86, 2.0, Math.cos(a) * 0.86, a, 0.9);
    b0.ball(wetStone, 0, 0, 0, 0.2, '#84796b', 8);
    b0.pop();
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    b0.at(Math.sin(a) * 1.12, 0.62, Math.cos(a) * 1.12, a);
    b0.box(wetStone, 0, 0, 0, 0.5, 0.84, 0.5, '#857b6d', 'y');
    b0.pop();
    b0.ball(wetStone, Math.sin(a) * 1.2, 1.12, Math.cos(a) * 1.2, 0.24, '#8d8272', 12);
  }
  const fountain = b0.build();
  root.add(fountain);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(3.9, 48).rotateX(-PI / 2),
    mat('tiles', { color: '#5d7f80', tile: 0.8 }),
  );
  floor.position.y = 0.24;
  const water = REAL.water({ color: '#2f5456', waves: 1.5, rough: 0.05, env: 1.5 });
  water.transparent = true;
  water.opacity = 0.82;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.88, 48).rotateX(-PI / 2), water);
  pool.position.y = 0.8;
  const bowls = [
    [1.5, 2.49],
    [0.75, 3.41],
  ].map(([r, y]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-PI / 2), water);
    m.position.y = y;
    return m;
  });
  for (const m of [floor, pool, ...bowls]) m.receiveShadow = true;
  root.add(floor, pool, ...bowls);
  // falling water: thin streaming sheets, and jets that arch in from the rim
  const falling = (rough) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { t: REAL.U.time },
      vertexShader: `varying vec2 q; varying vec3 n; void main() { q = uv; n = normalize( normalMatrix * normal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: `varying vec2 q; varying vec3 n; uniform float t;
float h( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float v( vec2 p, float w ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float a = mod( i.x, w ), b = mod( i.x + 1.0, w );
  return mix( mix( h( vec2( a, i.y ) ), h( vec2( b, i.y ) ), f.x ), mix( h( vec2( a, i.y + 1.0 ) ), h( vec2( b, i.y + 1.0 ) ), f.x ), f.y ); }
void main() {
  float s = v( vec2( q.x * ${rough ? '6.0' : '90.0'}, q.y * ${rough ? '14.0' : '3.0'} + t * ${rough ? '9.0' : '4.6'} ), ${rough ? '6.0' : '90.0'} );
  float u = v( vec2( q.x * ${rough ? '3.0' : '34.0'}, q.y * ${rough ? '5.0' : '1.4'} + t * 3.1 ), ${rough ? '3.0' : '34.0'} );
  float a = smoothstep( ${rough ? '0.15, 0.75' : '0.42, 0.95'}, s * 0.6 + u * 0.5 );
  float edge = pow( clamp( 1.0 - abs( n.z ), 0.0, 1.0 ), 1.5 );
  a = a * ${rough ? '0.5' : '0.42'} + ${rough ? '0.1' : '0.06'} + edge * 0.12; a *= ${rough ? '1.0' : 'smoothstep( 0.0, 0.05, 1.0 - q.y ) * ( 0.55 + 0.45 * ( 1.0 - q.y ) )'};
  gl_FragColor = vec4( mix( vec3( 0.55, 0.66, 0.72 ), vec3( 1.15, 1.12, 1.05 ), s ), a );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
    });
  const sheet = falling(false);
  const jet = falling(true);
  const curtain = (r, y0, y1, out) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      pts.push(new THREE.Vector2(r + out * Math.sqrt(1 - k), y0 + (y1 - y0) * k));
    }
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), sheet);
    m.renderOrder = 3;
    root.add(m);
  };
  curtain(1.62, 0.8, 2.52, 0.3);
  curtain(0.82, 2.49, 3.43, 0.16);
  {
    const parts = [];
    for (let i = 0; i < (REAL.LOW ? 8 : 12); i++) {
      const a = (i / (REAL.LOW ? 8 : 12)) * PI * 2;
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        const r = 3.75 - u * 1.75;
        pts.push(new THREE.Vector3(Math.sin(a) * r, 1.0 + 5.2 * u * (1 - u) - 0.2 * u, Math.cos(a) * r));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.03, 5);
      // (thinner where it leaves, breaking up as it falls)
      const [p, uv] = [g.attributes.position, g.attributes.uv];
      for (let j = 0; j < uv.count; j++) {
        const u = uv.getX(j);
        const c = Math.min(10, Math.round(u * 10));
        const k = 0.7 + u * 1.1;
        const m = pts[c];
        if (Math.abs(u * 10 - c) < 0.01)
          p.setXYZ(j, m.x + (p.getX(j) - m.x) * k, m.y + (p.getY(j) - m.y) * k, m.z + (p.getZ(j) - m.z) * k);
        uv.setXY(j, uv.getY(j), 1 - u);
      }
      parts.push(g);
    }
    for (const g of parts) {
      const m = new THREE.Mesh(g, jet);
      m.renderOrder = 3;
      root.add(m);
    }
  }
  // white water where it lands
  {
    const g = new THREE.RingGeometry(1.5, 2.6, 48, 1).rotateX(-PI / 2);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: REAL.U.time },
        vertexShader:
          'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `varying vec3 p; uniform float t;
float h( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float v( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() { float r = length( p.xz ); vec2 d = p.xz / r;
  float n = v( p.xz * 7.0 - d * t * 1.6 ) * 0.6 + v( p.xz * 17.0 - d * t * 2.4 ) * 0.4;
  float a = smoothstep( 1.55, 1.8, r ) * smoothstep( 2.6, 1.95, r );
  gl_FragColor = vec4( vec3( 0.95 ), smoothstep( 0.42, 0.75, n * 0.75 + a * 0.4 ) * a * 0.75 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
      }),
    );
    m.position.y = 0.815;
    m.renderOrder = 2;
    root.add(m);
  }
  addCircle(0, 0, 4.4);
  inTheWay.push([0, 0, 1.8, 0, 3.6]);

  /* ---------------- trees in stone tubs ---------------- */
  const TREES = [
    [-16, -16],
    [16, -16],
    [-16, 16],
    [16, 16],
    [-30, 0],
    [30, 0],
    [0, -30],
    [0, 30],
  ];
  const tub = lathe(
    [
      [1.1, 0.34],
      [1.12, 0.46],
      [1.18, 0.5],
      [1.36, 0.5],
      [1.42, 0.46],
      [1.42, 0.38],
      [1.32, 0.33],
      [1.28, 0.14],
      [1.36, 0.1],
      [1.4, 0],
    ],
    REAL.LOW ? 20 : 36,
  );
  const soil = vm('dirt', { macro: 0.2, tile: 1.2 });
  const grass = [];
  TREES.forEach(([x, z], i) => {
    const b = at(x, z);
    b.geo(old, tub, i % 2 ? '#a99d8b' : '#b0a28c', x, 0, z, i);
    b.cyl(soil, x, 0.4, z, 1.14, 1.14, 0.06, '#4d3d2e', 20);
    for (let k = 0; k < (REAL.LOW ? 8 : 16); k++) {
      const a = rnd() * 6.28;
      const r = 0.35 + rnd() * 0.65;
      grass.push([x + Math.cos(a) * r, 0.42, z + Math.sin(a) * r, 0.5 + rnd() * 0.5]);
    }
    addCircle(x, z, 1.4);
    inTheWay.push([x, z, 3.2, 3.6, 11]);
  });
  root.add(REAL.tufts(grass, { color: '#7d8a4c', w: 0.6, h: 0.3 }));
  root.add(
    REAL.forest(
      TREES.map(([x, z], i) => ({ kind: 'oak', x, y: 0.4, z, s: 1.02 + hash(i, 5) * 0.16, ry: i * 1.7 })),
      { variants: REAL.LOW ? 1 : 2, opts: { oak: { h: 9.2, r: 3 } } },
    ),
  );

  /* ---------------- lamps, benches, bins ---------------- */
  const post = lathe(
    [
      [0, 0],
      [0.3, 0],
      [0.3, 0.12],
      [0.24, 0.16],
      [0.2, 0.42],
      [0.13, 0.52],
      [0.11, 0.62],
      [0.14, 0.68],
      [0.085, 0.76],
      [0.065, 3.5],
      [0.11, 3.56],
      [0.11, 3.62],
      [0.05, 3.7],
      [0.045, 4.35],
      [0.09, 4.4],
      [0.05, 4.5],
      [0, 4.62],
    ],
    14,
  );
  const IRON = steel({ rough: 0.55, metal: 0.55 });
  const frosted = plain({ rough: 0.2, env: 1.2 });
  const lamp = (x, z, ry) => {
    const b = at(x, z);
    b.at(x, 0, z, ry);
    b.geo(IRON, post, '#23302c');
    for (const s of [-1, 1]) {
      let last = [0, 3.62, 0];
      for (let k = 1; k <= 6; k++) {
        const a = (k / 6) * PI;
        const p = [s * (0.31 - Math.cos(a) * 0.31), 3.62 + Math.sin(a) * 0.3 + (k / 6) * 0.05, 0];
        b.bar(IRON, last, p, 0.022, '#23302c', 6);
        last = p;
      }
      b.cyl(IRON, s * 0.62, 3.64, 0, 0.13, 0.05, 0.1, '#23302c', 12);
      b.ball(frosted, s * 0.62, 3.42, 0, 0.19, '#efe8d8', 14);
      b.cyl(IRON, s * 0.62, 3.22, 0, 0.05, 0.02, 0.06, '#23302c', 8);
    }
    b.pop();
    addCircle(x, z, 0.35);
  };
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      lamp(s * 9, q * 9, (s * q * PI) / 4);
      lamp(s * 34, q * 34, (s * q * PI) / 4);
    }
  // long benches of slats on cast-iron ends
  const bench = (x, z, ry) => {
    const b = at(x, z);
    const W = vm('wood', { macro: 0.2 });
    b.at(x, 0, z, ry);
    for (const zz of [-0.25, -0.08, 0.09, 0.26]) b.box(W, 0, 0.46, zz, 3, 0.045, 0.145, '#87613c');
    for (const [y, zz] of [
      [0.64, -0.36],
      [0.79, -0.39],
      [0.94, -0.42],
    ])
      b.box(W, 0, y, zz, 3, 0.115, 0.036, '#87613c');
    for (const px of [-1.32, 0, 1.32]) {
      b.bar(IRON, [px, 0, 0.27], [px, 0.44, 0.22], 0.03, '#23282a', 8);
      b.bar(IRON, [px, 0, -0.42], [px, 0.44, -0.27], 0.03, '#23282a', 8);
      b.bar(IRON, [px, 0.43, 0.3], [px, 0.43, -0.32], 0.028, '#23282a', 8);
      b.bar(IRON, [px, 0.43, -0.32], [px, 1.02, -0.45], 0.028, '#23282a', 8);
      if (!px) continue;
      b.bar(IRON, [px, 0.43, 0.26], [px, 0.68, 0.24], 0.022, '#23282a', 8);
      b.bar(IRON, [px, 0.68, 0.27], [px, 0.7, -0.37], 0.026, '#23282a', 8);
    }
    b.pop();
    const flatways = Math.abs(Math.sin(ry)) > 0.5;
    addBox(x, z, flatways ? 0.9 : 3.1, flatways ? 3.1 : 0.9);
  };
  bench(-6, -20, 0);
  bench(6, 20, PI);
  bench(-20, 6, PI / 2);
  bench(20, -6, -PI / 2);
  for (const [x, z] of [
    [-8.4, -20.1],
    [8.4, 20.1],
    [-20.1, 8.4],
    [20.1, -8.4],
  ]) {
    props.bin(at(x, z), x, 0, z, '#2c3b34');
    addCircle(x, z, 0.32);
  }

  /* ---------------- cars left where they stopped ---------------- */
  const car = (kind, x, z, ry, o) => {
    CARS.add(at(x, z), kind, x, 0, z, ry, o);
    const turned = Math.abs(Math.sin(ry)) > 0.5;
    const s = CARS.SIZES[kind];
    addBox(x, z, turned ? s.len : s.wid + 0.1, turned ? s.wid + 0.1 : s.len);
  };
  car('police', -26, -24, 0.06);
  car('van', 25, 26, PI / 2, { color: '#d9d8d2' });
  car('taxi', 27, -19, 0.1, { color: '#d99a1c' });
  const parked = ['hatch', 'suv', 'sedan', 'pickup', 'hatch', 'sedan', 'van', 'muscle'];
  let n = 0;
  for (const s of [-1, 1])
    for (const u of [-33, -20, -8, 9, 21, 34]) {
      if (REAL.LOW && n % 2) {
        n++;
        continue;
      }
      const k = parked[(n * 3 + (s > 0 ? 1 : 0)) % 8];
      const j = (hash(n, 2) - 0.5) * 4;
      const r = s * (OUT - 1.25);
      const o = { color: CARS.PAINTS[(n * 5) % CARS.PAINTS.length] };
      if (n % 4 !== 1) CARS.add(at(u, r), k, u + j, ROAD, r, s > 0 ? PI / 2 : -PI / 2, o);
      if (n % 3 !== 2) CARS.add(at(r, u), parked[(n * 5 + 2) % 8], r, ROAD, u + j, s > 0 ? 0 : PI, o);
      n++;
    }
  // the police have closed the streets
  const sirens = [];
  for (const [x, z, ry] of [
    [mid - 0.6, 40, 1.1],
    [-mid + 0.8, -40.5, 1.9],
  ]) {
    CARS.add(at(x, z), 'police', x, ROAD, z, ry);
    const p = (d) => ({ x: x + Math.cos(ry) * d, y: 1.45, z: z - Math.sin(ry) * d });
    for (const [d, color] of [
      [0.42, '#ff1c12'],
      [-0.42, '#1c5cff'],
    ]) {
      const h = REAL.halos([{ ...p(d), r: 2.6, color, power: 1.2 }]);
      sirens.push([h, d > 0 ? 0 : 1, x]);
      root.add(h);
    }
  }
  for (const s of [-1, 1])
    for (let i = -1; i <= 1; i++) {
      props.jersey(at(s * mid, -OUT * s), s * mid + i * 3.1, ROAD, s * (OUT + 5.4), 0, 3);
      props.jersey(at(s * 50, -mid * s), s * (OUT + 5.4), ROAD, -s * mid + i * 3.1, PI / 2, 3);
    }
  for (let i = 0; i < 9; i++) props.cone(at(1, 1), 38 + i * 1.3, ROAD, 45.4 + Math.sin(i * 1.4) * 1.2);

  /* ---------------- the edge of the square: hedges in long tubs, bollards where people come in ---------------- */
  const hedge = [];
  for (const side of [0, 1, 2, 3]) {
    const p = (u) => (side < 2 ? [u, side ? 39.5 : -39.5] : [side > 2 ? 39.5 : -39.5, u]);
    const ry = side < 2 ? 0 : PI / 2;
    for (const u of [-31.5, -22, -12.5, 12.5, 22, 31.5]) {
      const [x, z] = p(u);
      const b = at(x, z);
      b.at(x, 0, z, ry);
      b.box(old, 0, 0.24, 0, 7, 0.48, 1.0, '#a89c89', 'y');
      b.box(old, 0, 0.52, 0.46, 7.1, 0.1, 0.18, '#b5a894');
      b.box(old, 0, 0.52, -0.46, 7.1, 0.1, 0.18, '#b5a894');
      for (const s of [-1, 1]) b.box(old, s * 3.46, 0.52, 0, 0.18, 0.1, 0.76, '#b5a894');
      b.box(soil, 0, 0.47, 0, 6.8, 0.04, 0.8, '#4d3d2e', 'y');
      b.pop();
      const step = REAL.LOW ? 1.1 : 0.72;
      for (let v = -3.1; v <= 3.15; v += step) {
        const [hx, hz] = p(u + v);
        hedge.push({
          kind: 'bush',
          x: hx,
          y: 0.36,
          z: hz,
          s: 0.62 + hash(hedge.length, side) * 0.14,
          sy: 1.05,
        });
      }
    }
    for (const u of [-37.4, -17.25, -6.6, -4, -1.4, 1.4, 4, 6.6, 17.25, 37.4]) {
      const [x, z] = p(u);
      const b = at(x, z);
      b.cyl(IRON, x, 0.45, z, 0.085, 0.1, 0.9, '#2a3431', 12);
      b.ball(IRON, x, 0.93, z, 0.11, '#2a3431', 10);
      b.cyl(plain({ rough: 0.4 }), x, 0.76, z, 0.092, 0.092, 0.07, '#d9d2c2', 12);
    }
  }
  root.add(REAL.forest(hedge, { variants: 1, opts: { bush: { r: 0.95 } }, cast: HQ }));

  /* ---------------- the streets round it ---------------- */
  const HOUSES = [
    // along each side: [middle, width, height, depth, style, colour, more]
    [
      [-32, 20, 17, 13, 'brick', '#b8968a', { shop: 3.8, tank: true }],
      [-11, 20, 21, 14, 'stone', '#a89a84', { shop: 4.2 }],
      [10.5, 21, 15, 13, 'plaster', '#c8ab86', { shop: 3.8 }],
      [32, 20, 19, 14, 'brick', '#a87f72', { shop: 3.8, escape: 's' }],
    ],
    [
      [-32, 20, 20, 14, 'office', '#b6b7b8', { shop: 4 }],
      [-11, 20, 16, 13, 'brick', '#c4a596', { shop: 3.8, escape: 's' }],
      [10.5, 21, 23, 14, 'glass', '#93a5b0', { shop: 4.2 }],
      [32, 20, 15, 13, 'plaster', '#b9b7a4', { shop: 3.8, tank: true }],
    ],
    [
      [-32, 20, 18, 13, 'plaster', '#bf9f8c', { shop: 3.8 }],
      [-11, 20, 15, 13, 'brick', '#9f8478', { shop: 3.8, tank: true }],
      [10.5, 21, 20, 14, 'stone', '#9c9080', { shop: 4.2 }],
      [32, 20, 17, 13, 'brick', '#c0a08e', { shop: 3.8, escape: 's' }],
    ],
    [
      [-32, 20, 16, 13, 'brick', '#b08a7c', { shop: 3.8 }],
      [-11, 20, 22, 14, 'office', '#a5aaae', { shop: 4 }],
      [10.5, 21, 16, 13, 'plaster', '#c4bfae', { shop: 3.8 }],
      [32, 20, 21, 14, 'stone', '#a99c86', { shop: 4.2 }],
    ],
  ];
  HOUSES.forEach((row, side) =>
    row.forEach(([u, w, h, d, style, color, o], i) => {
      // south of its own middle is where its front looks
      const r = WALL + d / 2;
      const [x, z, ry] = [
        [u, -r, 0],
        [-u, r, PI],
        [-r, -u, PI / 2],
        [r, u, -PI / 2],
      ][side];
      const b = at(x, z);
      b.at(x, 0, z, ry);
      const ends = (i === 0 ? '' : 'w') + (i === 3 ? '' : 'e');
      REAL.building(b, w, h, d, {
        style,
        color,
        seed: side * 9 + i + 3,
        lit: 0.04,
        wreck: 0.02,
        shut: 0.25,
        light: 0.7,
        sideShop: false,
        blank: `n${ends}`,
        ...o,
      });
      b.pop();
    }),
  );
  [
    [-1, -1, 22, 'office', '#a9adb0'],
    [1, -1, 18, 'stone', '#9f937f'],
    [-1, 1, 17, 'brick', '#ad8a7d'],
    [1, 1, 24, 'glass', '#8b9ca8'],
  ].forEach(([sx, sz, h, style, color], i) => {
    const [x, z] = [sx * (WALL + 9), sz * (WALL + 9)];
    const b = at(x, z);
    b.at(x, 0, z);
    REAL.building(b, 18, h, 18, {
      style,
      color,
      seed: 60 + i,
      lit: 0.04,
      wreck: 0.02,
      shut: 0.2,
      light: 0.7,
      shop: 4,
      blank: (sz > 0 ? 's' : 'n') + (sx > 0 ? 'e' : 'w'),
    });
    b.pop();
  });
  // traffic lights on the corners, hydrants, street lamps
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      props.signal(
        at(s, q),
        s * (OUT + 0.9),
        0,
        q * (OUT + 0.9),
        s > 0 ? (q > 0 ? PI : -PI / 2) : q > 0 ? PI / 2 : 0,
        { go: s * q > 0 ? 0 : 2 },
      );
      for (const u of [-14, 15]) {
        props.lamp(at(u, q), u * s, 0, q * (OUT + 0.8), q > 0 ? PI : 0, { on: false, h: 7 });
        props.lamp(at(q, u), q * (OUT + 0.8), 0, u * s, q > 0 ? -PI / 2 : PI / 2, { on: false, h: 7 });
      }
      props.hydrant(at(s, q), s * 27, 0, q * (OUT + 0.7));
      props.bin(at(s, q), s * (OUT + 1), 0, q * 24.5);
    }

  root.add(low.build({ cast: false }));
  for (const b of quarters) {
    const g = b.build();
    g.traverse((o) => o.material && thinNear(o.material));
    root.add(g);
  }
  // towers over the roofs
  {
    const r = REAL.rng(9);
    const list = [];
    for (let i = 0; i < (REAL.LOW ? 34 : 58); i++) {
      const a = (i / (REAL.LOW ? 34 : 58)) * PI * 2 + r() * 0.08;
      const R = 98 + r() * 110;
      const h = 22 + r() * r() * 80 * (R > 130 ? 1.25 : 0.7);
      list.push([
        Math.sin(a) * R,
        Math.cos(a) * R,
        15 + r() * 14,
        h,
        15 + r() * 14,
        Math.round(r() * 4) * (PI / 8),
        ['#c9bfb0', '#a9a49c', '#b8a48f', '#d6d0c4', '#8f959b', '#b59a86'][Math.floor(r() * 6)],
        Math.floor(r() * 3),
      ]);
    }
    root.add(REAL.farCity(list, { light: 0.22, haze: 0.3 }));
  }
  // something is burning, a few streets off
  const smoke = REAL.flames(
    [
      [-120, 12, -96, 9],
      [132, 10, -60, 7],
    ],
    { smoke: true },
  );
  root.add(smoke);
  root.updateMatrixWorld(true);
  root.traverse((o) => (o.matrixAutoUpdate = false));

  /* ---------------- pigeons ---------------- */
  const flock = (() => {
    const N = REAL.LOW ? 9 : 18;
    const p = [];
    const nn = [];
    const col = [];
    const wing = [];
    const add = (g, color, w = 0) => {
      const q = g.index ? g.toNonIndexed() : g;
      if (!q.attributes.normal) q.computeVertexNormals();
      const c = REAL.C(color);
      p.push(...q.attributes.position.array);
      nn.push(...q.attributes.normal.array);
      for (let i = 0; i < q.attributes.position.count; i++) {
        col.push(c.r, c.g, c.b);
        wing.push(w);
      }
    };
    const ball = (x, y, z, a, b, c, rx, color) =>
      add(new THREE.SphereGeometry(1, 12, 9).scale(a, b, c).rotateX(rx).translate(x, y, z), color);
    ball(0, 0.13, 0, 0.06, 0.058, 0.12, 0.28, '#6d737c');
    ball(0, 0.155, 0.055, 0.05, 0.055, 0.062, 0.2, '#656a76');
    ball(0, 0.2, 0.092, 0.034, 0.056, 0.038, 0.5, '#41584f');
    ball(0, 0.248, 0.122, 0.027, 0.027, 0.034, 0, '#4d5662');
    add(new THREE.ConeGeometry(0.009, 0.034, 5).rotateX(PI / 2).translate(0, 0.246, 0.172), '#3a3532');
    add(new THREE.BoxGeometry(0.07, 0.012, 0.12).rotateX(0.2).translate(0, 0.12, -0.15), '#50565f');
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.012, 0.07, 0.012).translate(s * 0.025, 0.035, 0.01), '#a5453a');
      const tip = [
        [s * 0.05, 0.16, 0.07],
        [s * 0.05, 0.15, -0.09],
        [s * 0.2, 0.16, -0.07],
        [s * 0.21, 0.165, 0.055],
        [s * 0.36, 0.16, -0.06],
      ];
      const g = new THREE.BufferGeometry();
      const f = s > 0 ? [0, 3, 1, 3, 2, 1, 3, 4, 2] : [0, 1, 3, 3, 1, 2, 3, 2, 4];
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          f.flatMap((i) => tip[i]),
          3,
        ),
      );
      add(g, '#8d939b', s);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 1));
    const flap = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    geo.setAttribute('flap', flap); // under -1: folded, else how far up the wings are
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float wing, flap;')
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = position;
if ( wing != 0.0 ) {
  float o = abs( position.x ) - 0.05;
  if ( flap < -1.0 ) transformed = vec3( wing * ( 0.062 - o * 0.06 ), 0.17 - o * 0.1 - abs( position.z ) * 0.1, position.z * 0.8 - o * 0.42 );
  else transformed = vec3( wing * ( 0.05 + o * cos( flap ) ), 0.16 + o * sin( flap ), position.z );
}`,
        );
    };
    const mesh = new THREE.InstancedMesh(geo, m, N);
    mesh.castShadow = HQ;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const birds = Array.from({ length: N }, (_, i) => {
      const g = [
        [9, -12],
        [-12, 8],
        [19, 21],
      ][i % 3];
      return {
        home: g,
        x: g[0] + rand(-3, 3),
        y: 0,
        z: g[1] + rand(-3, 3),
        ry: rand(0, 6),
        up: 0,
        t: rand(0, 3),
        vx: 0,
        vz: 0,
        peck: 0,
        away: 0,
      };
    });
    const M = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s1 = new V3(1.15, 1.15, 1.15);
    const pos = new V3();
    return (dt, t, scare) => {
      birds.forEach((b, i) => {
        b.t -= dt;
        let rx = 0;
        if (b.up) {
          // off over the roofs, and back when it is quiet
          b.away += dt;
          const back = b.away > 16;
          if (back && b.up === 1) {
            b.up = 2;
            b.x = b.home[0] + rand(-4, 4) + 30;
            b.z = b.home[1] + rand(-4, 4) + 14;
            b.y = 22;
          }
          if (b.up === 1) {
            b.x += b.vx * dt;
            b.z += b.vz * dt;
            b.y += (3.4 + b.away * 1.2) * dt;
            b.ry = Math.atan2(b.vx, b.vz);
            rx = -0.45;
          } else {
            const [dx, dz] = [b.home[0] + Math.sin(i * 9) * 3 - b.x, b.home[1] + Math.cos(i * 7) * 3 - b.z];
            const d = Math.hypot(dx, dz);
            const v = Math.min(9, d * 1.2 + 0.6);
            b.x += (dx / (d || 1)) * v * dt;
            b.z += (dz / (d || 1)) * v * dt;
            b.y = Math.max(0, Math.min(b.y, d * 0.75));
            b.ry = Math.atan2(dx, dz);
            rx = -0.2;
            if (d < 0.35) ((b.up = 0), (b.y = 0), (b.t = 1));
          }
        } else {
          for (const c of scare)
            if (Math.abs(c.x - b.x) < 4.5 && Math.abs(c.z - b.z) < 4.5) {
              const a = Math.atan2(b.x - c.x, b.z - c.z) + rand(-0.6, 0.6);
              const v = rand(5, 8);
              Object.assign(b, { up: 1, away: 0, vx: Math.sin(a) * v, vz: Math.cos(a) * v });
              break;
            }
          if (b.t < 0) {
            b.t = rand(0.4, 2.2);
            b.peck = Math.random() < 0.5 ? 1 : 0;
            b.walk = Math.random() < 0.5 ? 1 : 0;
            const a = Math.atan2(b.home[0] - b.x, b.home[1] - b.z);
            b.to = Math.hypot(b.home[0] - b.x, b.home[1] - b.z) > 3.5 ? a : b.ry + rand(-1.6, 1.6);
          }
          if (b.to !== undefined) b.ry = turnTo(b.ry, b.to, 1 - Math.exp(-5 * dt));
          if (b.walk) {
            b.x += Math.sin(b.ry) * 0.35 * dt;
            b.z += Math.cos(b.ry) * 0.35 * dt;
          }
          rx = b.peck ? Math.max(0, Math.sin(t * 9 + i)) * 0.85 : Math.sin(t * 11 + i) * 0.06 * (b.walk || 0);
        }
        M.compose(pos.set(b.x, b.y, b.z), q.setFromEuler(e.set(rx, b.ry, 0, 'YXZ')), s1);
        mesh.setMatrixAt(i, M);
        flap.setX(i, b.up ? Math.sin(t * 34 + i * 2) * 0.95 : -2);
      });
      mesh.instanceMatrix.needsUpdate = true;
      flap.needsUpdate = true;
    };
  })();
  return { root, sirens, flock, scare: [] };
})();

/** Every frame: water runs, leaves stir, birds and blue lights. */
function updateWorld(dt, t) {
  REAL.tick(dt);
  for (const [h, side, x] of city.sirens) h.visible = Math.sin(t * 9 + x) * (side ? -1 : 1) > 0.15;
  const s = city.scare;
  s.length = 0;
  s.push(P.pos);
  if (game.state !== 'menu') for (const b of game.bots) if (b.pos.y < 3) s.push(b.pos);
  if (game.boss) s.push(game.boss.pos);
  city.flock(dt, t, s);
}

/* ---------------- crates ---------------- */
const crateShape = (() => {
  const b = new REAL.Batch();
  REAL.props.crate(b, 0, 0, 0, 0, 1.2, '#a07d50');
  return b.build();
})();
function addCrate(x, z) {
  const m = crateShape.clone();
  m.position.set(x, 0, z);
  m.rotation.y = rand(0, 1);
  scene.add(m);
  const c = { mesh: m, x, z, r: 0.85, alive: true };
  crates.push(c);
  return c;
}
const removeCrateMesh = (c) => scene.remove(c.mesh);
function resetCrates() {
  for (const c of crates) if (c.alive) removeCrateMesh(c);
  crates.length = 0;
  for (const [x, z] of [
    [-22, -8],
    [-21, -9.4],
    [22, 10],
    [12, -27],
    [-12, 27],
    [33, 14],
    [-33, -14],
  ])
    addCrate(x, z);
}

/* ---------- collision ---------- */
// Push a circle (pos, radius r) out of the walls, props and crates.
function collideWorld(p, r, big) {
  const lim = ARENA - r;
  p.x = clamp(p.x, -lim, lim);
  p.z = clamp(p.z, -lim, lim);
  if (big) {
    // the Titan steps over most things, but not through the fountain or a tree
    for (const c of colliders) {
      if (!c.c || c.r < 1) continue;
      const dx = p.x - c.x,
        dz = p.z - c.z,
        d = Math.hypot(dx, dz) || 1e-3,
        m = c.r + r * 0.75;
      if (d >= m) continue;
      // (a little sideways too, so that it walks round and is never held up right in front of it)
      p.x = c.x + (dx / d) * m - (dz / d) * 0.03;
      p.z = c.z + (dz / d) * m + (dx / d) * 0.03;
    }
    return;
  }
  for (const c of colliders) {
    if (c.c) {
      const dx = p.x - c.x,
        dz = p.z - c.z,
        d = Math.hypot(dx, dz),
        m = c.r + r;
      if (d < m && d > 1e-5) {
        p.x = c.x + (dx / d) * m;
        p.z = c.z + (dz / d) * m;
      }
    } else {
      const cx = clamp(p.x, c.x0, c.x1),
        cz = clamp(p.z, c.z0, c.z1),
        dx = p.x - cx,
        dz = p.z - cz,
        d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) {
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          const l = p.x - c.x0,
            rr = c.x1 - p.x,
            f = p.z - c.z0,
            b = c.z1 - p.z,
            m = Math.min(l, rr, f, b);
          if (m === l) p.x = c.x0 - r;
          else if (m === rr) p.x = c.x1 + r;
          else if (m === f) p.z = c.z0 - r;
          else p.z = c.z1 + r;
        }
      }
    }
  }
  for (const c of crates) {
    if (!c.alive) continue;
    const dx = p.x - c.x,
      dz = p.z - c.z,
      d = Math.hypot(dx, dz),
      m = c.r + r;
    if (d < m && d > 1e-5) {
      p.x = c.x + (dx / d) * m;
      p.z = c.z + (dz / d) * m;
    }
  }
}
// A free spot for a robot to walk in from, near the edge of the plaza.
function spawnSpot(awayFrom) {
  for (let i = 0; i < 30; i++) {
    const side = Math.floor(Math.random() * 4),
      t = rand(-ARENA + 4, ARENA - 4),
      e = ARENA - 2;
    const p = new V3(side === 0 ? e : side === 1 ? -e : t, 0, side === 2 ? e : side === 3 ? -e : t);
    const q = p.clone();
    collideWorld(q, 0.8);
    if (q.distanceTo(p) < 0.01 && (!awayFrom || hdist(p, awayFrom) > 14)) return p;
  }
  return new V3(ARENA - 3, 0, 0);
}
