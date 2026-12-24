/* ---------------- Fort Palmora: the army base on the north-west headland ----------------
   Laid out as real bases are, scaled to the game. A chain-link perimeter with barbed-wire outriggers runs round
   the headland, and the road in from the city's avenue arrives at a guarded gate: a guard booth, a striped boom
   across the road, concrete barriers along the approach, the base's sign on a stone wall and the red warning
   signs on the fence. Inside: an arched aircraft hangar opening onto a concrete apron with two helipads (an
   army helicopter on one) and a control tower with its radar turning; three barracks; the headquarters with its
   flag; a parade ground; a motor pool of olive trucks under a shelter; fuel tanks behind a low wall; a storage
   yard of containers; a radar dome; a watchtower at each corner and sandbagged posts.
   Going in without leave is a crime (four stars at once), and the soldiers on guard shoot */

const FORT_G = new THREE.Group(); // its moving parts: the boom, the flag and the radar
// the anti-aircraft pits: x, z and the bearing of the way in (towards the base)
const AA_SITES = [
  [-775, -817, Math.PI / 2],
  [-565, -992, 0],
];
scene.add(FORT_G);
// the anti-aircraft guns stand apart: they show out to their reach, the rest of the base's moving parts closer in
const AA_G = new THREE.Group();
scene.add(AA_G);
const FT = {
  fz: FORT.z1 - 2, // the south fence, along the old shore
  X0: FORT.x0 + 4,
  X1: FORT.x1 - 4,
  Z0: FORT.z0 + 4,
  hangar: { x0: -770, x1: -720, z0: -990, z1: -950 },
  pads: [
    { x: -700, z: -927 },
    { x: -648, z: -927 },
  ],
  alert: 0, // seconds the soldiers keep shooting after you are out of the base
  warnT: 0,
  boom: null,
  boomA: 0,
  boomT: 0,
  flag: null,
  radar: null,
  heli: null,
  tank: null,
  tankT: 0,
  heliT: 0,
  soldiers: [],
  wasIn: false,
  reT: 0,
  spawnT: 0,
  t: 0,
};
// the base's paving, as the map draws it: concrete (the apron, the hangar's floor, the motor pool), then asphalt
// (the road in, the cross road, the parade ground). Off these it is grass and earth, which a tank's tracks mark
const FORT_PAVED = [
  [-790, -948, -580, -904],
  [FT.hangar.x0, FT.hangar.z0, FT.hangar.x1, -948],
  [-462, -994, -430, -912],
  [FORT.gx - 4.5, -996, FORT.gx + 4.5, CITY.z0],
  [-790, -904, -430, -896],
  [-486, -860, -436, -818],
];
const FORT_paved = (x, z) => FORT_PAVED.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
// in the fence (and below 60 m: overflying higher up is let be)
const FORT_inside = (x, z, y = 0) => x > FT.X0 && x < FT.X1 && z > FT.Z0 && z < FT.fz && y < 60;
// the road in from the avenue, across the coastal promenade and the green belt: no tree, palm or bench on it
function FORT_clear(x, z) {
  const gx = FORT.gx,
    fz = FORT.z1 - 2;
  return (
    (z < CITY.z0 && z > FORT.z1 - 1 && Math.abs(x - gx) < 6.5) ||
    (x > gx + 6 && x < gx + 21 && z > fz + 3 && z < fz + 11) // the sign wall
  );
}
// rocks along the headland's three shores, none left inside it (the city's own north shore ran across it)
function FORT_rocks(rocks) {
  for (let k = rocks.length - 1; k >= 0; k--) {
    const r = rocks[k];
    if (r.x > FORT.x0 - 1 && r.x < FORT.x1 + 1 && r.z > FORT.z1 - 6 && r.z < FORT.z1 + 3) rocks.splice(k, 1);
  }
  const line = (ax, az, bx, bz, nx, nz) => {
    const L = Math.hypot(bx - ax, bz - az),
      ux = (bx - ax) / L,
      uz = (bz - az) / L;
    for (let t = 0; t < L; t += 2.6)
      for (const row of [0, 1]) {
        const h = (k) => W_hash(ax + t * 1.7 + row * 13.1 + k * 3.1, az - t * 0.9 + k * 7.3 + row);
        const o = row ? 2.2 + 1.4 * h(1) : -0.6 + 1.2 * h(1),
          a = t - 1 + 2 * h(2);
        rocks.push({
          x: ax + ux * a + nx * o,
          z: az + uz * a + nz * o,
          y: row ? -1.6 + 0.6 * h(4) : -0.7 + 0.5 * h(4),
          s: row ? 1.4 + 0.8 * h(5) : 1.1 + 0.8 * h(5),
        });
      }
  };
  line(FORT.x0, FORT.z1, FORT.x0, FORT.z0, -1, 0);
  line(FORT.x0, FORT.z0, FORT.x1, FORT.z0, 0, -1);
  line(FORT.x1, FORT.z0, FORT.x1, FORT.z1, 1, 0);
}
// what has to be in place before the city's lamps, parked cars and helipads are set out
function FORT_early() {
  const gx = FORT.gx;
  // lamps up the base's road and along the cross road
  for (let z = FT.fz - 16; z > -995; z -= 30) LAMPS.push({ x: gx + 6.6, z, r: -Math.PI / 2, y: 0 });
  for (let x = -772; x < -560; x += 34) LAMPS.push({ x, z: -893.4, r: Math.PI, y: 0 });
  for (let x = -470; x < -430; x += 34) LAMPS.push({ x, z: -893.4, r: Math.PI, y: 0 });
  // the motor pool: olive trucks nose out under the shelter
  for (let z = -986; z <= -922; z += 8)
    PARKED.push({ x: -446, z, h: -Math.PI / 2, kind: 'car', model: 'armytruck', color: 0x4b5320 });
  for (const p of FT.pads) HELIPADS.push({ x: p.x, z: p.z, y: 0.03 });
  // the names: on the wall at the gate, the hangar, the tower, the headquarters, the motor pool (the city's
  // signs are put up before buildFort runs)
  const fz = FT.fz,
    H = FT.hangar;
  SIGNS.push({ x: gx + 13.5, y: 1.62, z: fz + 6.45, w: 9.6, text: 'FORT PALMORA', type: 'fort', rot: 0 });
  SIGNS.push({ x: (H.x0 + H.x1) / 2, y: 11.2, z: H.z1 + 0.06, w: 8, text: 'HANGAR 2', type: 'fort', rot: 0 });
  SIGNS.push({ x: -569, y: 7.6, z: -931.94, w: 6.4, text: 'AIRFIELD OPS', type: 'fort', rot: 0 });
  SIGNS.push({ x: -528.26, y: 5.52, z: -835, w: 6.2, text: 'HEADQUARTERS', type: 'fort', rot: -Math.PI / 2 });
  SIGNS.push({ x: -462.06, y: 3.6, z: -955, w: 6, text: 'MOTOR POOL', type: 'fort', rot: -Math.PI / 2 });
}

/* ---- the warning sign on the fence, as real ones read ---- */
const FORT_WARN_TEX = canvasTex(256, 192, (g, w, h) => {
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8202a';
  g.fillRect(0, 0, w, 52);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 38px system-ui, sans-serif';
  g.fillText('WARNING', w / 2, 28, w - 16);
  g.fillStyle = '#1b1b1b';
  g.font = '800 23px system-ui, sans-serif';
  g.fillText('RESTRICTED AREA', w / 2, 76, w - 16);
  g.font = '600 15px system-ui, sans-serif';
  g.fillText('It is unlawful to enter this area', w / 2, 104, w - 20);
  g.fillText('without permission of the', w / 2, 122, w - 20);
  g.fillText('installation commander', w / 2, 140, w - 20);
  g.fillStyle = '#c8202a';
  g.font = '800 15px system-ui, sans-serif';
  g.fillText('USE OF DEADLY FORCE AUTHORIZED', w / 2, 170, w - 14);
  g.strokeStyle = '#1b1b1b';
  g.lineWidth = 4;
  g.strokeRect(2, 2, w - 4, h - 4);
});
// the base's own flag: sea blue over sand, a white band between, and the sun rising in the corner
const FORT_FLAG_TEX = canvasTex(192, 128, (g, w, h) => {
  g.fillStyle = '#1f5f8b';
  g.fillRect(0, 0, w, h / 2);
  g.fillStyle = '#d9b86a';
  g.fillRect(0, h / 2, w, h / 2);
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, h / 2 - 10, w, 20);
  g.fillStyle = '#f2c14e';
  g.beginPath();
  g.arc(44, 40, 20, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#f2c14e';
  g.lineWidth = 4;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(44 + Math.cos(a) * 25, 40 + Math.sin(a) * 25);
    g.lineTo(44 + Math.cos(a) * 33, 40 + Math.sin(a) * 33);
    g.stroke();
  }
});

function buildFort() {
  // everything goes into the city's north-west chunk, so the base adds few draws of its own
  const AX = -600,
    AZ = -900;
  const gx = FORT.gx,
    fz = FT.fz,
    X0 = FT.X0,
    X1 = FT.X1,
    Z0 = FT.Z0,
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    V = new V3(),
    S = new V3();
  const lo = SET.quality === 'low';
  // bake a shared shape at (x, y, z), turned ry and scaled (sx, sy, sz), into a bucket
  const bake = (geo, bucket, x, y, z, ry, sx, sy, sz, c, rx = 0, rz = 0) => {
    E.set(rx, ry, rz);
    Q.setFromEuler(E);
    M.compose(V.set(x, y, z), Q, S.set(sx, sy, sz));
    W_bake(geo, bucket, AX, AZ, M, c);
  };
  // a round bar from a to b
  const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const bar = (ax, ay, az, bx, by, bz, r, c, bucket = 'trim') => {
    V.set(bx - ax, by - ay, bz - az);
    const L = V.length();
    Q.setFromUnitVectors(S.set(0, 1, 0), V.normalize());
    M.compose(V.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), Q, S.set(r, L, r));
    W_bake(CYL6, bucket, AX, AZ, M, c);
  };
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const box = (bucket, x0, y0, z0, x1, y1, z1, c, us = 4, vs = 4, o) =>
    gbAt(bucket, AX, AZ).box(x0, y0, z0, x1, y1, z1, col3(c), us, vs, o);

  /* ---- the headland, its roads and its concrete ---- */
  /* a working base's ground is not a park lawn: mown short and sun-bleached toward straw on the open headland,
     worn to bare earth along the beats the sentries walk and where they turn, and trodden bare round the gun pits
     and under the towers (on Low: the city's grass, and no wear, for the draws) */
  if (!lo && !WMAT.drygrass) {
    WMAT.drygrass = new THREE.MeshStandardMaterial({ map: TX.grass, roughness: 1 });
    WMAT.drygrass.color.setRGB(1.12, 0.94, 0.66);
    W_groundMat('drygrass', WMAT.drygrass);
    const earth = (w, h, alpha) =>
      canvasTex(w, h, (g) => {
        const im = g.createImageData(w, h),
          d = im.data;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4,
              n = W_hash(x * 3.1, y * 1.7) * 0.5 + W_hash(x >> 2, y >> 2) * 0.5;
            d[i] = 118 + n * 42;
            d[i + 1] = 98 + n * 34;
            d[i + 2] = 70 + n * 24;
            d[i + 3] = Math.max(0, Math.min(255, alpha(x, y, W_hash(x * 0.37 + 5, y * 0.41)) * 255));
          }
        g.putImageData(im, 0, 0);
        // pebbles and the odd tuft of grass surviving in it
        for (let k = 0; k < (w * h) / 90; k++) {
          const x = W_hash(k, 3) * w,
            y = W_hash(k, 7) * h,
            a = alpha(x | 0, y | 0, 0.5);
          if (a < 0.3) continue;
          g.fillStyle = W_hash(k, 11) < 0.7 ? 'rgba(170,160,140,0.8)' : 'rgba(84,104,40,0.75)';
          g.fillRect(x, y, 1 + W_hash(k, 13) * 1.5, 1 + W_hash(k, 17) * 1.5);
        }
      });
    const sm = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
    const mat = (map) =>
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        depthWrite: false,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      });
    // a beaten path: across the strip (x) the grass closes in raggedly at the edges; along it (y) it repeats
    WMAT.trail = mat(earth(32, 128, (x, y, r) => sm(0, 0.42, Math.min(x, 31 - x) / 31 + (r - 0.5) * 0.18)));
    // a patch trodden bare: round, its rim broken up by the grass
    WMAT.worn = mat(
      earth(96, 96, (x, y, r) => sm(0, 0.32, 1 - Math.hypot(x - 47.5, y - 47.5) / 47.5 + (r - 0.5) * 0.2)),
    );
  }
  gbAt(lo ? 'grass' : 'drygrass', AX, AZ).box(FORT.x0, -3, FORT.z0, FORT.x1, 0, FORT.z1, WHITE, 8, 8);
  if (!lo) {
    const trail = (ax, az, bx, bz, w) => {
      const L = Math.hypot(bx - ax, bz - az),
        dx = (bx - ax) / L,
        dz = (bz - az) / L,
        qx = dz * w,
        qz = -dx * w;
      // (across it the texture's width, facing up; along it, repeating every 5 m)
      gbAt('trail', AX, AZ).face(
        [ax + qx / 2, 0.012, az + qz / 2],
        [-qx, 0, -qz],
        [bx - ax, 0, bz - az],
        0,
        0,
        1,
        L / 5,
        WHITE,
      );
    };
    const worn = (x, z, r) => {
      const a = W_hash(x, z) * 6.283,
        c = Math.cos(a) * 2 * r,
        s = Math.sin(a) * 2 * r;
      gbAt('worn', AX, AZ).face(
        [x - (c + s) / 2, 0.014, z - (s - c) / 2],
        [c, 0, s],
        [s, 0, -c],
        0,
        0,
        1,
        1,
        WHITE,
      );
    };
    // the sentries' beats (SOLD_POSTS) where they cross grass, and the bare ground where they turn
    for (const [ax, az, bx, bz] of [
      [-780, -812, -650, -812],
      [-780, -990, -780, -812],
      [-790, -1000, -430, -1000],
      [-530, -990, -530, -862],
      [-530, -990, -470, -990],
      [-470, -990, -470, -866],
    ]) {
      trail(ax, az, bx, bz, 1.5);
      worn(ax, az, 1.6);
      worn(bx, bz, 1.6);
    }
    for (const [x, z] of AA_SITES) worn(x, z, 9.5);
    for (const [x, z] of [
      [X0 + 5, fz - 5],
      [X1 - 5, fz - 5],
      [X0 + 5, Z0 + 5],
      [X1 - 5, Z0 + 5],
    ])
      worn(x, z, 5.5);
  }
  const flat = (bucket, x0, z0, x1, z1, y = 0.02, us = 8) =>
    gbAt(bucket, AX, AZ).box(x0, -0.2, z0, x1, y, z1, WHITE, us, us, { noSides: true });
  flat('asphalt', gx - 4.5, -996, gx + 4.5, CITY.z0); // in from the avenue and up through the base
  flat('asphalt', -790, -904, -430, -896); // the cross road
  flat('asphalt', gx - 11, fz - 9, gx + 11, fz + 4); // the gate's turning area
  flat('asphalt', -486, -860, -436, -818); // the parade ground
  flat('plaza', -790, -948, -580, -904.5, 0.025, 6); // the apron
  flat('plaza', FT.hangar.x0, FT.hangar.z0, FT.hangar.x1, -948, 0.025, 6); // the hangar's floor
  flat('plaza', -462, -994, -430, -912, 0.025, 6); // the motor pool
  flat('plaza', -524, -998, -478, -970, 0.025, 6); // the fuel point
  flat('plaza', -702, -882, -606, -832, 0.025, 6); // the storage yard
  // road markings: a double yellow line up the middle, white edge lines, stop bars at the cross road
  const MK = (x0, z0, x1, z1, c) =>
    gbAt('marks', AX, AZ).face([x0, 0.03, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 0, 0, 1, 1, c);
  const YEL = col3(0xe8b923),
    WHT = col3(0xeeeeee);
  for (const [a, b] of [
    [-992, -905],
    [-895, fz - 10],
  ])
    for (const o of [-0.22, 0.1]) MK(gx + o, a, gx + o + 0.12, b, YEL);
  for (const o of [-4.2, 4.08]) MK(gx + o, -992, gx + o + 0.12, fz - 10, WHT);
  for (let x = -786; x < -432; x += 6) if (Math.abs(x + 3 - gx) > 8) MK(x, -900.06, x + 3, -899.94, WHT);
  // the parade ground: a border and rows of marks where each squad forms up
  MK(-484, -858, -438, -857.85, WHT);
  MK(-484, -820.15, -438, -820, WHT);
  MK(-484, -858, -483.85, -820, WHT);
  MK(-438.15, -858, -438, -820, WHT);
  for (let x = -478; x <= -444; x += 4)
    for (let z = -850; z <= -828; z += 4) MK(x - 0.25, z - 0.05, x + 0.25, z + 0.05, WHT);

  /* ---- the perimeter: chain-link on galvanised posts, a top rail, and three strands of barbed wire on arms
     leaning out (on Low the fabric is the plain railing, as in the city) ---- */
  const fg = gbAt(lo ? 'rail' : 'chain', AX, AZ),
    fc = lo ? col3(0xa7adb2) : WHITE,
    fh = 2.6,
    seg = lo ? 4 : 6,
    steel = col3(0x7d8489),
    wire = col3(0x5d6266),
    lineG = new THREE.CylinderGeometry(0.035, 0.035, fh + 0.05, seg, 1, true).translate(
      0,
      (fh + 0.05) / 2,
      0,
    ),
    endG = mergeGeos([
      new THREE.CylinderGeometry(0.048, 0.048, fh + 0.1, seg, 1, true).translate(0, (fh + 0.1) / 2, 0),
      new THREE.SphereGeometry(0.055, seg, 2, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, fh + 0.1, 0),
    ]),
    armG = new THREE.BoxGeometry(0.04, 0.62, 0.04).translate(0, 0.31, 0),
    K = new V3();
  const run = (ax, az, bx, bz, ox, oz) => {
    const L = Math.hypot(bx - ax, bz - az),
      n = Math.ceil(L / 3);
    fg.face(
      [ax, 0.05, az],
      [bx - ax, 0, bz - az],
      [0, fh - 0.05, 0],
      0,
      0,
      lo ? L / 0.6 : L / 0.48,
      lo ? 1 : (fh - 0.05) / 0.48,
      fc,
    );
    K.set(oz, 0, -ox); // the arms lean out: turned about the fence's line
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n,
        z = az + ((bz - az) * k) / n;
      W_bake(k === 0 || k === n ? endG : lineG, 'trim', AX, AZ, M.makeTranslation(x, 0, z), steel);
      M.makeRotationAxis(K, Math.PI / 4).setPosition(x, fh, z);
      W_bake(armG, 'trim', AX, AZ, M, steel);
    }
    bar(ax, fh, az, bx, fh, bz, 0.024, steel);
    for (const t of [0.2, 0.4, 0.6]) {
      const o = t * 0.707;
      bar(ax + ox * o, fh + o, az + oz * o, bx + ox * o, fh + o, bz + oz * o, 0.007, wire);
    }
    addCol({
      x0: Math.min(ax, bx) - 0.12,
      x1: Math.max(ax, bx) + 0.12,
      z0: Math.min(az, bz) - 0.12,
      z1: Math.max(az, bz) + 0.12,
      y1: fh + 0.5,
      noCam: true,
    });
  };
  run(X0, fz, gx - 10, fz, 0, 1);
  run(gx + 10, fz, X1, fz, 0, 1);
  run(X0, Z0, X0, fz, -1, 0);
  run(X0, Z0, X1, Z0, 0, -1);
  run(X1, Z0, X1, fz, 1, 0);
  lineG.dispose();
  endG.dispose();
  armG.dispose();
  // the warning signs, facing out: along the front every 50 m or so, either side of the gate, and on each side
  const signs = [],
    sgn = (x, z, ry) => signs.push({ x, z, ry });
  for (let x = X0 + 30; x < gx - 20; x += 52) sgn(x, fz + 0.06, 0);
  for (let x = gx + 30; x < X1 - 10; x += 52) sgn(x, fz + 0.06, 0);
  sgn(gx - 11.5, fz + 0.06, 0);
  sgn(gx + 11.5, fz + 0.06, 0);
  for (let z = fz - 40; z > Z0 + 10; z -= 70) {
    sgn(X0 - 0.06, z, -Math.PI / 2);
    sgn(X1 + 0.06, z, Math.PI / 2);
  }
  for (let x = X0 + 60; x < X1 - 10; x += 90) sgn(x, Z0 - 0.06, Math.PI);
  const sp = signs.map((s) => new THREE.PlaneGeometry(0.9, 0.675).rotateY(s.ry).translate(s.x, 1.55, s.z));
  const sm = new THREE.Mesh(
    mergeGeos(sp),
    new THREE.MeshStandardMaterial({ map: FORT_WARN_TEX, roughness: 0.6 }),
  );
  sm.receiveShadow = true;
  WORLD.add(sm);
  for (const g of sp) g.dispose();
  // their backs, grey sheet steel
  for (const s of signs) {
    const bx = s.x - Math.sin(s.ry) * 0.012,
      bz = s.z - Math.cos(s.ry) * 0.012;
    bake(BOX, 'trim', bx, 1.55, bz, s.ry, 0.9, 0.675, 0.01, col3(0x9aa0a4));
  }

  /* ---- the gate: the booth, the boom, barriers along the approach, the sign wall, sandbags ---- */
  {
    const bx0 = gx - 10.2,
      bx1 = gx - 6.6,
      bz0 = fz - 5,
      bz1 = fz - 1.4;
    box('trim', bx0, 0, bz0, bx1, 1.0, bz1, 0xcfc4a6);
    // the window band: dark glass between corner posts, the door on the road side
    box('trim', bx0 + 0.08, 1.0, bz0 + 0.08, bx1 - 0.08, 2.25, bz1 - 0.08, 0x2c3a44);
    for (const x of [bx0, bx1 - 0.12])
      for (const z of [bz0, bz1 - 0.12]) box('trim', x, 1.0, z, x + 0.12, 2.25, z + 0.12, 0xe3ddcc);
    box('trim', bx1 - 0.02, 0, bz0 + 1.2, bx1 + 0.02, 2.1, bz0 + 2.1, 0x5b6a5a);
    box('trim', bx0 - 0.35, 2.25, bz0 - 0.35, bx1 + 0.35, 2.5, bz1 + 0.35, 0xe8e2d2, 4, 4, { bottom: true });
    addCol({ x0: bx0, x1: bx1, z0: bz0, z1: bz1, y1: 2.5 });
    // the boom's post and the stop sign facing in-comers
    box('trim', gx - 5.6, 0, fz - 1.75, gx - 4.9, 1.05, fz - 1.05, 0xd8d2c0);
    addCol({ cx: gx - 5.25, cz: fz - 1.4, r: 0.4, y1: 1.1 });
    // the boom: red and white stripes a metre each and a counterweight, one mesh
    const parts = [];
    const piece = (w, h, d, x, hex) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(x, 0, 0),
        c = new THREE.Color(hex),
        n = g.attributes.position.count,
        a = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      parts.push(g);
    };
    for (let k = 0; k < 10; k++) piece(1, 0.1, 0.08, 0.5 + k, k % 2 ? 0xf4f1ea : 0xc8202a);
    piece(0.8, 0.3, 0.3, -0.55, 0x555a5e);
    const boom = new THREE.Mesh(
      mergeGeos(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    );
    for (const g of parts) g.dispose();
    boom.position.set(gx - 5.25, 1.0, fz - 1.4);
    boom.castShadow = true;
    FORT_G.add(boom);
    FT.boom = boom;
    // concrete barriers lining both sides of the approach
    const jersey = new THREE.Shape([
      new THREE.Vector2(-0.3, 0),
      new THREE.Vector2(0.3, 0),
      new THREE.Vector2(0.3, 0.08),
      new THREE.Vector2(0.18, 0.33),
      new THREE.Vector2(0.1, 0.8),
      new THREE.Vector2(-0.1, 0.8),
      new THREE.Vector2(-0.18, 0.33),
      new THREE.Vector2(-0.3, 0.08),
    ]);
    const jg = new THREE.ExtrudeGeometry(jersey, { depth: 3, bevelEnabled: false }).translate(0, 0, -1.5);
    for (const sx of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const x = gx + sx * 5.2,
          z = fz + 4 + k * 3.15;
        bake(jg, 'trim', x, 0, z, 0, 1, 1, 1, col3(k % 2 ? 0xc9c6bd : 0xbdb9ae));
        addCol({ x0: x - 0.3, x1: x + 0.3, z0: z - 1.5, z1: z + 1.5, y1: 0.8, noCam: true });
      }
    jg.dispose();
    // the sign wall: sand-coloured stone, a coping, the name lit on it
    box('trim', gx + 8, 0, fz + 5.6, gx + 19, 3.0, fz + 6.4, 0xc9b994);
    box('trim', gx + 7.85, 3.0, fz + 5.45, gx + 19.15, 3.2, fz + 6.55, 0xb3a37d);
    addCol({ x0: gx + 8, x1: gx + 19, z0: fz + 5.6, z1: fz + 6.4, y1: 3.2 });
  }
  // sandbags: filled bags are pillows, nearly flat on top and bottom with rounded ends, laid in courses each
  // offset half a bag and stepped back a little, a little colour and sag to each
  const BAG = new THREE.SphereGeometry(1, 10, 6);
  {
    const a = BAG.attributes.position;
    for (let k = 0; k < a.count; k++) {
      const f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
      a.setXYZ(k, f(a.getX(k), 0.35), f(a.getY(k), 0.7), f(a.getZ(k), 0.45));
    }
    BAG.computeVertexNormals();
  }
  const bags = (cx, cz, r, a0, a1, rows) => {
    for (let row = 0; row < rows; row++) {
      const rr = r - row * 0.04,
        n = Math.max(1, Math.round((Math.abs(a1 - a0) * rr) / 0.56));
      for (let k = 0; k < n; k++) {
        const a = a0 + ((a1 - a0) * (k + 0.5 + (row % 2) * 0.5)) / (n + 0.5),
          x = cx + Math.sin(a) * rr,
          z = cz + Math.cos(a) * rr,
          h = W_hash(x * 3.1, z * 2.7 + row);
        bake(
          BAG,
          'trim',
          x,
          0.075 + row * 0.15,
          z,
          a + Math.PI / 2,
          0.3,
          0.085,
          0.19,
          col3(h < 0.33 ? 0xb9a67a : h < 0.66 ? 0xa8956b : 0xc2b086),
          0,
          (h - 0.5) * 0.08,
        );
        if (row === 0 && k % 2 === 0) addCol({ cx: x, cz: z, r: 0.4, y1: rows * 0.15 + 0.1, noCam: true });
      }
    }
  };

  /* ---- the hangar: an arched roof of corrugated steel on low side walls, the doors slid back ---- */
  {
    const H = FT.hangar,
      cx = (H.x0 + H.x1) / 2,
      half = (H.x1 - H.x0) / 2,
      wall = 5,
      rise = 9,
      R = (half * half + rise * rise) / (2 * rise),
      yc = wall + rise - R,
      yAt = (dx) => yc + Math.sqrt(Math.max(0, R * R - dx * dx)),
      zf = H.z1,
      zb = H.z0,
      L = zf - zb,
      cg = gbAt('container', AX, AZ),
      OUT = col3(0xa3aa9c),
      IN = col3(0x9aa096), // (lined inside with pale insulated panels, as most are)
      xs = [];
    for (let k = 0; k <= 20; k++) xs.push(-half + (k / 20) * half * 2);
    // the shell: the walls and the arch, outside and in (the inside darker)
    const pts = [[-half, 0]];
    for (const dx of xs) pts.push([dx, dx === -half || dx === half ? wall : yAt(dx)]);
    pts.push([half, 0]);
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k],
        b = pts[k + 1],
        Vv = [b[0] - a[0], b[1] - a[1], 0],
        len = Math.hypot(Vv[0], Vv[1]);
      cg.face([cx + a[0], a[1], zf], Vv, [0, 0, -L], 0, 0, len / 2.4, L / 2.6, OUT);
      cg.face([cx + a[0], a[1], zf], [0, 0, -L], Vv, 0, 0, L / 2.6, len / 2.4, IN);
    }
    // the ends: the back closed; the front with the door opening, 36 m by 8.5 m
    const ends = (z, door, out) => {
      const dw = 18,
        dh = 8.5,
        bp = [...xs, -dw, dw].sort((a, b) => a - b);
      for (let k = 0; k < bp.length - 1; k++) {
        const xa = bp[k],
          xb = bp[k + 1],
          inDoor = door && xa >= -dw - 0.01 && xb <= dw + 0.01,
          ya = inDoor ? dh : 0,
          ta = Math.abs(xa) >= half - 0.01 ? wall : yAt(xa),
          tb = Math.abs(xb) >= half - 0.01 ? wall : yAt(xb),
          A = [cx + xa, ya, z],
          B = [cx + xb, ya, z],
          C = [cx + xb, tb, z],
          D = [cx + xa, ta, z],
          uv = [0, 0, (xb - xa) / 2.4, 0, (xb - xa) / 2.4, (tb - ya) / 2.6],
          uv2 = [0, 0, (xb - xa) / 2.4, (tb - ya) / 2.6, 0, (ta - ya) / 2.6];
        if (out) {
          cg.tri(A, B, C, uv, OUT);
          cg.tri(A, C, D, uv2, OUT);
          cg.tri(A, C, B, uv, IN);
          cg.tri(A, D, C, uv2, IN);
        } else {
          cg.tri(A, C, B, uv, OUT);
          cg.tri(A, D, C, uv2, OUT);
          cg.tri(A, B, C, uv, IN);
          cg.tri(A, C, D, uv2, IN);
        }
      }
    };
    ends(zf, true, true);
    ends(zb, false, false);
    // the door leaves, slid back either side of the opening, and their track along the top
    for (const s of [-1, 1]) {
      box(
        'container',
        cx + s * 18.1 - (s > 0 ? 0 : 6.2),
        0,
        zf + 0.15,
        cx + s * 18.1 + (s > 0 ? 6.2 : 0),
        8.6,
        zf + 0.55,
        0x8d9488,
        2.4,
        2.6,
      );
      box(
        'trim',
        cx + s * 18.1 - (s > 0 ? 0 : 6.4),
        0,
        zf + 0.15,
        cx + s * 18.1 + (s > 0 ? 6.4 : 0),
        0.12,
        zf + 0.6,
        0x45484a,
      );
    }
    box('trim', cx - 25, 8.6, zf + 0.1, cx + 25, 8.9, zf + 0.7, 0x5b5f62);
    // lights hung inside: long fittings under the arch
    for (let z = zb + 6; z < zf - 3; z += 8)
      for (const dx of [-9, 0, 9])
        box('trim', cx + dx - 0.15, yAt(dx) - 1.3, z - 1.2, cx + dx + 0.15, yAt(dx) - 1.2, z + 1.2, 0xf6f3e6);
    /* fitted out as a working hangar is: the floor marked (a yellow guide line in from the doors, the bay the
       tank stands in, red hatching where the fire point is kept clear), and round the walls the kit of the job:
       rolling tool chests, a workbench with its vise, drums of oil on a pallet, a ground power cart, a fire
       extinguisher on its stand by the doors, steel shelving across the back */
    {
      const YL = col3(0xe8b923),
        RD = col3(0xc4302b);
      MK(cx - 0.08, zb + 30, cx + 0.08, zf - 0.5, YL); // (MK takes its corners low then high)
      const tz = zb + 21; // (the tank's bay: FORT_update parks it here)
      for (const [a, b, c2, d] of [
        [cx - 3.2, tz - 5.2, cx + 3.2, tz - 5.05],
        [cx - 3.2, tz + 5.05, cx + 3.2, tz + 5.2],
        [cx - 3.2, tz - 5.2, cx - 3.05, tz + 5.2],
        [cx + 3.05, tz - 5.2, cx + 3.2, tz + 5.2],
      ])
        MK(a, b, c2, d, YL);
      // the fire point's keep-clear box by the doors, hatched
      const fx = H.x1 - 3.2,
        fzz = zf - 3;
      for (let k = 0; k < 5; k++) MK(fx - 1.2 + k * 0.5, fzz - 1.2, fx - 1.05 + k * 0.5, fzz + 1.2, RD);
      // the extinguisher on its stand: a red bottle, its black hose and nozzle
      box('trim', fx - 0.25, 0, fzz - 0.25, fx + 0.25, 0.08, fzz + 0.25, 0x8a8f93);
      bar(fx, 0.08, fzz, fx, 0.86, fzz, 0.11, RD);
      bar(fx, 0.86, fzz, fx, 0.98, fzz, 0.04, col3(0x1d1d1d));
      bar(fx + 0.08, 0.95, fzz, fx + 0.13, 0.4, fzz + 0.05, 0.015, col3(0x1d1d1d));
      // rolling tool chests along the west wall, red, drawers lined across their faces
      for (let k = 0; k < 3; k++) {
        const z = zb + 8 + k * 1.5,
          x = H.x0 + 0.95;
        box('trim', x - 0.35, 0.12, z - 0.6, x + 0.35, 1.05, z + 0.6, 0xb3261e);
        for (let d = 0; d < 6; d++)
          box('trim', x + 0.35, 0.22 + d * 0.14, z - 0.55, x + 0.37, 0.235 + d * 0.14, z + 0.55, 0x5b1210);
        box('trim', x + 0.36, 0.95, z - 0.4, x + 0.42, 0.97, z + 0.4, 0xc9ced4); // the handle
        for (const dz of [-0.5, 0.5])
          box('trim', x - 0.08, 0, z + dz - 0.06, x + 0.08, 0.12, z + dz + 0.06, 0x1d1d1d);
      }
      // the workbench beside them: a thick wooden top on steel legs, a shelf under it, the vise at its end
      {
        const x = H.x0 + 0.9,
          za = zb + 13.5,
          zb2 = za + 3;
        box('trim', x - 0.45, 0.88, za, x + 0.45, 0.94, zb2, 0x9a7650);
        box('trim', x - 0.4, 0.2, za + 0.05, x + 0.4, 0.23, zb2 - 0.05, 0x5f6468);
        for (const [dx, zz] of [
          [-0.4, za + 0.05],
          [0.4, za + 0.05],
          [-0.4, zb2 - 0.05],
          [0.4, zb2 - 0.05],
        ])
          bar(x + dx, 0, zz, x + dx, 0.88, zz, 0.03, col3(0x5f6468));
        box('trim', x + 0.15, 0.94, zb2 - 0.4, x + 0.4, 1.1, zb2 - 0.15, 0x2f4a6b);
      }
      // drums of oil, four to a pallet, by the east wall
      const drum = new THREE.CylinderGeometry(1, 1, 1, 12);
      for (const [px, pz] of [
        [H.x1 - 1.4, zb + 6],
        [H.x1 - 1.4, zb + 8],
      ]) {
        box('trim', px - 0.6, 0, pz - 0.6, px + 0.6, 0.14, pz + 0.6, 0xa58a62);
        for (const [dx, dz] of [
          [-0.3, -0.3],
          [0.3, -0.3],
          [-0.3, 0.3],
          [0.3, 0.3],
        ]) {
          const c = W_hash(px + dx, pz + dz) < 0.5 ? 0x2d4a8a : 0x4b5a32;
          bake(drum, 'trim', px + dx, 0.58, pz + dz, 0, 0.29, 0.88, 0.29, col3(c));
          for (const y of [0.35, 0.8])
            bake(drum, 'trim', px + dx, y, pz + dz, 0, 0.295, 0.03, 0.295, W_shade(col3(c), 0.8));
        }
      }
      // the ground power cart: an olive box on four small wheels, its cable coiled on top
      {
        const x = H.x1 - 2.2,
          z = zb + 14;
        box('trim', x - 0.6, 0.3, z - 1.0, x + 0.6, 1.3, z + 1.0, 0x4b5320);
        box('trim', x - 0.62, 1.0, z - 0.8, x - 0.6, 1.25, z - 0.2, 0x2a2d22); // its panel
        for (const [dx, dz] of [
          [-0.5, -0.8],
          [0.5, -0.8],
          [-0.5, 0.8],
          [0.5, 0.8],
        ])
          bake(drum, 'trim', x + dx, 0.18, z + dz, 0, 0.18, 0.1, 0.18, col3(0x1d1d1d), 0, Math.PI / 2);
        bake(
          new THREE.TorusGeometry(0.32, 0.04, 6, 14),
          'trim',
          x,
          1.35,
          z + 0.3,
          0,
          1,
          1,
          1,
          col3(0x1d1d1d),
          Math.PI / 2,
        );
        box('trim', x - 0.08, 1.3, z - 1.3, x + 0.08, 1.5, z - 1.0, 0x5f6468); // the tow bar's eye
      }
      // steel shelving along the back wall, three shelves of crates and boxes
      for (let k = 0; k < 4; k++) {
        const x0s = cx - 14 + k * 3.2,
          x1s = x0s + 3;
        for (const xx of [x0s, x1s])
          for (const zz of [zb + 0.4, zb + 1.2]) bar(xx, 0, zz, xx, 2.6, zz, 0.03, col3(0x3d6a9e));
        for (const y of [0.15, 1.0, 1.85, 2.55])
          box('trim', x0s, y, zb + 0.4, x1s, y + 0.05, zb + 1.2, 0xe08a2c);
        for (let sh = 0; sh < 3; sh++)
          for (let b = 0; b < 3; b++) {
            if (W_hash(k * 7 + sh, b) < 0.3) continue;
            const y = 0.2 + sh * 0.85,
              bw = 0.6 + W_hash(k, sh * 3 + b) * 0.3,
              bh = 0.35 + W_hash(b, k + sh) * 0.3,
              bx = x0s + 0.2 + b * 0.95;
            box(
              'trim',
              bx,
              y,
              zb + 0.5,
              bx + bw,
              y + bh,
              zb + 1.1,
              W_hash(sh, b + k) < 0.5 ? 0x8f7a55 : 0x5b6b45,
            );
          }
      }
      addCol({ x0: H.x0 + 0.3, x1: H.x0 + 1.4, z0: zb + 7, z1: zb + 16.6, y1: 1.1, noCam: true });
      addCol({ x0: H.x1 - 2.8, x1: H.x1 - 0.7, z0: zb + 5.3, z1: zb + 15, y1: 1.4, noCam: true });
      addCol({ x0: cx - 14, x1: cx - 1.2, z0: zb, z1: zb + 1.3, y1: 2.6, noCam: true });
    }
    // solid where it is: the walls, the back, the door posts and lintel, the roof in three steps
    addCol({ x0: H.x0 - 0.3, x1: H.x0 + 0.3, z0: zb, z1: zf, y1: wall + 1 });
    addCol({ x0: H.x1 - 0.3, x1: H.x1 + 0.3, z0: zb, z1: zf, y1: wall + 1 });
    addCol({ x0: H.x0, x1: H.x1, z0: zb - 0.3, z1: zb + 0.3, y1: wall + rise });
    addCol({ x0: H.x0, x1: cx - 18, z0: zf - 0.3, z1: zf + 0.6, y1: wall + rise });
    addCol({ x0: cx + 18, x1: H.x1, z0: zf - 0.3, z1: zf + 0.6, y1: wall + rise });
    addCol({ x0: cx - 18, x1: cx + 18, z0: zf - 0.3, z1: zf + 0.3, y0: 8.5, y1: wall + rise });
    for (const [a, b] of [
      [20, 25],
      [15, 20],
      [0, 15],
    ]) {
      const y0 = yAt(b) - 0.2;
      addCol({ x0: cx - b, x1: cx - a, z0: zb, z1: zf, y0, y1: wall + rise + 0.4, noCam: true });
      if (a > 0) addCol({ x0: cx + a, x1: cx + b, z0: zb, z1: zf, y0, y1: wall + rise + 0.4, noCam: true });
      else addCol({ x0: cx, x1: cx + b, z0: zb, z1: zf, y0, y1: wall + rise + 0.4, noCam: true });
    }
  }

  /* ---- the control tower by the apron, its radar on top ---- */
  {
    const x0 = -575,
      x1 = -563,
      z0 = -944,
      z1 = -932;
    building(x0, z0, x1, z1, 9, 'office', 0xe4dfd2, { base: 0, plainRoof: true });
    // the glass cab, leaning out, on a slab with a walkway and rail
    box('trim', x0 - 1, 9, z0 - 1, x1 + 1, 9.3, z1 + 1, 0xd9d5c9, 4, 4, { bottom: true });
    box('trim', x0 + 0.5, 9.3, z0 + 0.5, x1 - 0.5, 12.2, z1 - 0.5, 0x22303a);
    for (const x of [x0 + 0.5, x1 - 0.62])
      for (const z of [z0 + 0.5, z1 - 0.62]) box('trim', x, 9.3, z, x + 0.12, 12.2, z + 0.12, 0xe6e2d8);
    // the cab's glazing in panes: mullions every metre and a half round all four sides, the sill rail under
    // them; on its roof the radio whips, and the red obstruction lamp at the top of the tallest
    for (let u = x0 + 2; u < x1 - 1; u += 1.5) {
      box('trim', u - 0.04, 9.3, z0 + 0.46, u + 0.04, 12.2, z0 + 0.52, 0xe6e2d8);
      box('trim', u - 0.04, 9.3, z1 - 0.52, u + 0.04, 12.2, z1 - 0.46, 0xe6e2d8);
    }
    for (let u = z0 + 2; u < z1 - 1; u += 1.5) {
      box('trim', x0 + 0.46, 9.3, u - 0.04, x0 + 0.52, 12.2, u + 0.04, 0xe6e2d8);
      box('trim', x1 - 0.52, 9.3, u - 0.04, x1 - 0.46, 12.2, u + 0.04, 0xe6e2d8);
    }
    for (const [a0, b0, a1, b1] of [
      [x0 + 0.44, z0 + 0.44, x1 - 0.44, z0 + 0.54],
      [x0 + 0.44, z1 - 0.54, x1 - 0.44, z1 - 0.44],
      [x0 + 0.44, z0 + 0.44, x0 + 0.54, z1 - 0.44],
      [x1 - 0.54, z0 + 0.44, x1 - 0.44, z1 - 0.44],
    ])
      box('trim', a0, 9.95, b0, a1, 10.05, b1, 0xe6e2d8);
    for (const [ax, az, h] of [
      [x0 + 1, z0 + 1, 2.6],
      [x1 - 1, z0 + 1, 1.8],
      [x0 + 1, z1 - 1, 1.8],
    ])
      bar(ax, 12.5, az, ax, 12.5 + h, az, 0.02, col3(0x3a3c3e));
    box('trim', x0 + 0.95, 15.1, z0 + 0.95, x0 + 1.05, 15.2, z0 + 1.05, 0xd0241c);
    box('trim', x0 + 0.2, 12.2, z0 + 0.2, x1 - 0.2, 12.5, z1 - 0.2, 0xd9d5c9, 4, 4, { bottom: true });
    for (const [ax, az, bx, bz] of [
      [x0 - 0.9, z0 - 0.9, x1 + 0.9, z0 - 0.9],
      [x0 - 0.9, z1 + 0.9, x1 + 0.9, z1 + 0.9],
      [x0 - 0.9, z0 - 0.9, x0 - 0.9, z1 + 0.9],
      [x1 + 0.9, z0 - 0.9, x1 + 0.9, z1 + 0.9],
    ])
      bar(ax, 10.3, az, bx, 10.3, bz, 0.03, col3(0x9aa0a4));
    addCol({ x0: x0 - 1, x1: x1 + 1, z0: z0 - 1, z1: z1 + 1, y0: 8.9, y1: 12.5 });
    // the radar: a curved reflector on a turning mount
    bake(
      new THREE.CylinderGeometry(0.25, 0.35, 1.1, 10),
      'trim',
      (x0 + x1) / 2,
      13.05,
      (z0 + z1) / 2,
      0,
      1,
      1,
      1,
      col3(0xd5d8d6),
    );
    /* (it was built on its side: a tall narrow strip, like a chimney from most angles). As a real surveillance
       radar's is: wide and low (4.4 m across, 1.6 m high), curved in the vertical, tipped up a little at the
       sky; the feed horn out in front on its boom, and the bracing behind */
    const rg = [
      new THREE.CylinderGeometry(2.2, 2.2, 4.4, 4, 8, true, -0.38, 0.76)
        .rotateZ(Math.PI / 2)
        .translate(0, 0, -1.75)
        .rotateX(-0.12)
        .translate(0, 1.15, 0),
      new THREE.BoxGeometry(0.12, 0.12, 1.4).translate(0, 0.75, -0.45),
      new THREE.BoxGeometry(0.26, 0.34, 0.3).translate(0, 0.82, -1.2),
      new THREE.BoxGeometry(4.2, 0.08, 0.08).translate(0, 1.15, 0.62),
      new THREE.BoxGeometry(0.08, 0.08, 0.5).translate(-1.6, 1.15, 0.4),
      new THREE.BoxGeometry(0.08, 0.08, 0.5).translate(1.6, 1.15, 0.4),
      new THREE.BoxGeometry(0.2, 0.7, 0.2).translate(0, 0.55, 0.3),
    ];
    const radar = new THREE.Mesh(
      mergeGeos(rg),
      new THREE.MeshStandardMaterial({
        color: 0xe8ebea,
        roughness: 0.5,
        metalness: 0.4,
        side: THREE.DoubleSide,
      }),
    );
    for (const g of rg) g.dispose();
    radar.position.set((x0 + x1) / 2, 13.1, (z0 + z1) / 2);
    radar.castShadow = true;
    FORT_G.add(radar);
    FT.radar = radar;
  }

  /* ---- the headquarters, its portico and the flag ---- */
  {
    const x0 = -524,
      x1 = -498,
      z0 = -850,
      z1 = -820;
    building(x0, z0, x1, z1, 11.5, 'office', 0xd9d0bb, { base: 0 });
    // the portico on the road side: four columns, a deep canopy, steps up to the doors
    box('trim', x0 - 4, 0, -840, x0, 0.32, -830, 0xcfc9b8);
    for (const z of [-839.4, -836.2, -833.8, -830.6])
      bar(x0 - 3.4, 0.32, z, x0 - 3.4, 4.2, z, 0.22, col3(0xefebe0));
    box('trim', x0 - 4.2, 4.2, -840.4, x0, 4.75, -829.6, 0xe9e4d6, 4, 4, { bottom: true });
    box('trim', x0 - 4.2, 4.75, -838.6, x0 - 3.95, 6.3, -831.4, 0xe9e4d6); // the name's board on the canopy
    box('trim', x0 - 0.05, 0.32, -836.6, x0 + 0.02, 3.2, -833.4, 0x3b2a1e);
    addCol({ x0: x0 - 4.2, x1: x0, z0: -840.4, z1: -829.6, y0: 4.1, y1: 4.75, noCam: true });
    /* as a real headquarters' front is: the steps up to the portico as treads, each column on a plinth under a
       capital, glass double doors in a bronze frame (push bars, the transom over them), a lamp on the wall
       either side, and a concrete walk out to the road; round the flagpole a planted bed in a low kerb */
    for (const [dx, h] of [
      [0.36, 0.21],
      [0.72, 0.1],
    ])
      box('trim', x0 - 4 - dx, 0, -840, x0 - 4 - dx + 0.36, h, -830, 0xcfc9b8);
    for (const z of [-839.4, -836.2, -833.8, -830.6]) {
      box('trim', x0 - 3.72, 0.32, z - 0.32, x0 - 3.08, 0.6, z + 0.32, 0xe4dfd2);
      box('trim', x0 - 3.7, 3.9, z - 0.3, x0 - 3.1, 4.2, z + 0.3, 0xe4dfd2);
    }
    // (the slab and the columns had no colliders: feet sank 32 cm into the porch, and you walked through the
    // columns) — the porch and its treads now stand you on them, a step at a time, and the columns are solid
    addCol({ x0: x0 - 4, x1: x0, z0: -840, z1: -830, y1: 0.32, noCam: true });
    addCol({ x0: x0 - 4.36, x1: x0 - 4, z0: -840, z1: -830, y1: 0.21, noCam: true });
    addCol({ x0: x0 - 4.72, x1: x0 - 4.36, z0: -840, z1: -830, y1: 0.1, noCam: true });
    for (const z of [-839.4, -836.2, -833.8, -830.6])
      addCol({ cx: x0 - 3.4, cz: z, r: 0.3, y0: 0.3, y1: 4.2, noCam: true });
    const BZ = 0x5b4a36;
    box('trim', x0 - 0.06, 0.32, -836.6, x0 + 0.03, 3.2, -833.4, BZ);
    for (const [za, zb] of [
      [-836.45, -835.06],
      [-834.94, -833.55],
    ]) {
      box('trim', x0 - 0.08, 0.45, za, x0 - 0.05, 2.55, zb, 0x24343e); // the glass
      box('trim', x0 - 0.14, 1.1, za + 0.25, x0 - 0.08, 1.16, zb - 0.25, 0xc9ccd2); // its push bar
    }
    box('trim', x0 - 0.08, 2.65, -836.45, x0 - 0.05, 3.1, -833.55, 0x24343e); // the transom
    for (const z of [-837.4, -832.6]) {
      box('trim', x0 - 0.18, 2.4, z - 0.12, x0, 2.75, z + 0.12, 0x2b2d30);
      box('trim', x0 - 0.2, 2.45, z - 0.09, x0 - 0.18, 2.68, z + 0.09, 0xf3e6c4);
    }
    box('trim', FORT.gx + 4.5, 0, -837, x0 - 4.72, 0.05, -833, 0xbdb8ac, 4, 4);
    // the flagpole on the lawn before it, the flag on a moving mesh
    const px = x0 - 9,
      pz = -846;
    bar(px, 0, pz, px, 12, pz, 0.07, col3(0xf2f2f0));
    bake(new THREE.SphereGeometry(1, 8, 6), 'trim', px, 12.1, pz, 0, 0.13, 0.13, 0.13, col3(0xd9b04a));
    box('trim', px - 0.7, 0, pz - 0.7, px + 0.7, 0.3, pz + 0.7, 0xcfc9b8);
    bake(new THREE.CylinderGeometry(2.6, 2.6, 0.06, 24), 'trim', px, 0.03, pz, 0, 1, 1, 1, col3(0x6b4f35)); // the bed's earth
    bake(
      new THREE.TorusGeometry(2.6, 0.1, 4, 28),
      'trim',
      px,
      0.1,
      pz,
      0,
      1,
      1,
      1,
      col3(0xc8c2b2),
      Math.PI / 2,
    );
    const bush = new THREE.IcosahedronGeometry(1, 1);
    for (let k = 0; k < 9; k++) {
      const a2 = (k / 9) * Math.PI * 2,
        r = 1.75 + W_hash(k, px) * 0.3,
        sz = 0.32 + W_hash(px, k) * 0.12;
      bake(
        bush,
        'trim',
        px + Math.cos(a2) * r,
        sz * 0.7,
        pz + Math.sin(a2) * r,
        a2,
        sz,
        sz * 0.8,
        sz,
        W_hash(k, 3) < 0.3 ? col3(0xc2384a) : col3(0x3f6b2f),
      );
    }
    bush.dispose();
    addCol({ cx: px, cz: pz, r: 0.3, y1: 12 });
    const fg2 = new THREE.PlaneGeometry(2.7, 1.8, 12, 6).translate(1.35, 0, 0);
    const flag = new THREE.Mesh(
      fg2,
      new THREE.MeshStandardMaterial({ map: FORT_FLAG_TEX, roughness: 0.85, side: THREE.DoubleSide }),
    );
    flag.position.set(px, 11.0, pz);
    flag.castShadow = true;
    flag.userData.base = Float32Array.from(fg2.attributes.position.array);
    FORT_G.add(flag);
    FT.flag = flag;
  }

  /* ---- three barracks, two floors each, with a porch at each door ---- */
  /* each with its building number stencilled big on the end wall that faces the road, as every building on a real
     base is (High: one small mesh for the three) */
  if (!lo && !WMAT.bldgnum)
    WMAT.bldgnum = new THREE.MeshStandardMaterial({
      map: canvasTex(256, 256, (g) => {
        g.fillStyle = '#2e261c';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = 'bold 54px Impact, "Arial Narrow", "Arial Black", sans-serif';
        ['1201', '1202', '1203'].forEach((t, i) => g.fillText(t, 128, 34 + i * 64));
      }),
      alphaTest: 0.5,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
  for (const [bi, [x0, z0, x1, z1]] of [
    [-522, -888, -472, -876],
    [-522, -932, -472, -920],
    [-522, -962, -472, -950],
  ].entries()) {
    building(x0, z0, x1, z1, 7.4, 'stucco', 0xd8c9a3, { base: 0 });
    // (between the floors' windows, over the middle one; facing west, to the road)
    if (!lo)
      gbAt('bldgnum', AX, AZ).face(
        [x0 - 0.01, 3.05, (z0 + z1) / 2 - 2.2],
        [0, 0, 4.4],
        [0, 1.1, 0],
        0,
        1 - (bi + 1) / 4,
        1,
        1 - bi / 4,
        WHITE,
      );
    for (const x of [x0 + 12, x1 - 12]) {
      box('trim', x - 2, 0, z1, x + 2, 0.25, z1 + 2.2, 0xcfc9b8);
      addCol({ x0: x - 2, x1: x + 2, z0: z1, z1: z1 + 2.2, y1: 0.25, noCam: true }); // (you sank into it)
      box('trim', x - 2.2, 3.0, z1, x + 2.2, 3.2, z1 + 2.4, 0xb8ad8e, 4, 4, { bottom: true });
      box('trim', x - 0.8, 0.25, z1 - 0.02, x + 0.8, 2.5, z1 + 0.01, 0x5b4a35);
      // the canopy stands on two steel posts at its outer corners
      for (const sx of [-1.95, 1.95]) {
        bar(x + sx, 0.25, z1 + 2.1, x + sx, 3.0, z1 + 2.1, 0.05, col3(0x6f6a5c));
        addCol({ cx: x + sx, cz: z1 + 2.1, r: 0.1, y0: 0.2, y1: 3.0, noCam: true });
      }
    }
    /* as real barracks are: through-the-wall air-conditioners under the windows (the facade's windows sit every
       4 m, from the west corner on the front and from the east on the back), sleeved in beige steel with a
       grille on the face and a drip stain down the wall below */
    const AC = col3(0xcdc6b2),
      GR = col3(0x6b6a64),
      DRIP = col3(0xb5a786);
    const ac = (x, y, z, out) => {
      const zz = z + out * 0.34;
      gbAt('trim', AX, AZ).box(x - 0.36, y, Math.min(z, zz), x + 0.36, y + 0.44, Math.max(z, zz), AC);
      // (solid: walking along the wall you passed through it at chest height)
      addCol({
        x0: x - 0.36,
        x1: x + 0.36,
        z0: Math.min(z, zz),
        z1: Math.max(z, zz),
        y0: y,
        y1: y + 0.44,
        noCam: true,
      });
      gbAt('trim', AX, AZ).box(
        x - 0.3,
        y + 0.06,
        Math.min(zz, zz + out * 0.01),
        x + 0.3,
        y + 0.38,
        Math.max(zz, zz + out * 0.01),
        GR,
      );
      gbAt('trim', AX, AZ).box(
        x - 0.05,
        y - 0.9,
        Math.min(z, z + out * 0.005),
        x + 0.05,
        y,
        Math.max(z, z + out * 0.005),
        DRIP,
      );
    };
    for (let k = 0; k < 12; k++) {
      const wf = x0 + 2 + k * 4, // a window on the front (south)
        wb = x1 - 2 - k * 4; // and on the back
      if (Math.abs(wf - (x0 + 12)) > 2.5 && Math.abs(wf - (x1 - 12)) > 2.5 && W_hash(wf, z1) < 0.45)
        ac(wf, W_hash(wf, 3) < 0.5 ? 0.38 : 3.88, z1, 1);
      for (const y of [0.38, 3.88]) if (W_hash(wb, y + z0) < 0.6) ac(wb, y, z0, -1);
    }
    /* a steel stair up the east end to the upper floor's end door: a landing on posts, the flight along the wall,
       treads, stringers and a railing (the old two-storey barracks' kind) */
    {
      const ST = col3(0x4d5547),
        sx0 = x1 + 0.15,
        sx1 = x1 + 1.35,
        zl0 = z0 + 6.9, // (so the door falls between the end wall's windows, at 7.25 and 8.75)
        zl1 = z0 + 9.1,
        ly = 3.5,
        zf = zl0 - 5.2; // the flight's foot
      gbAt('trim', AX, AZ).box(sx0, ly - 0.12, zl0, sx1, ly, zl1, ST);
      for (const zz of [zl0 + 0.1, zl1 - 0.1]) bar(sx1 - 0.08, 0, zz, sx1 - 0.08, ly - 0.12, zz, 0.06, ST);
      // the upper end door, and its frame
      gbAt('trim', AX, AZ).box(x1, ly, zl0 + 0.55, x1 + 0.04, ly + 2.1, zl1 - 0.55, col3(0x5b4a35));
      gbAt('trim', AX, AZ).box(x1, ly + 2.1, zl0 + 0.45, x1 + 0.06, ly + 2.2, zl1 - 0.45, col3(0xe9e4d6));
      const n = 19;
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / (n + 1),
          z = zf + (zl0 - zf) * t,
          y = ly * t;
        gbAt('trim', AX, AZ).box(sx0 + 0.1, y - 0.04, z - 0.14, sx1 - 0.1, y, z + 0.14, ST);
        // (the flight had no colliders: you walked through it) each tread is a step up, 0.175 m at a time, so
        // the stair climbs to the landing as a real one does
        addCol({ x0: sx0, x1: sx1, z0: z - 0.14, z1: z + 0.13, y1: y, noCam: true });
      }
      for (const zz of [zl0 + 0.1, zl1 - 0.1])
        addCol({ cx: sx1 - 0.08, cz: zz, r: 0.1, y1: ly - 0.12, noCam: true });
      for (const x of [sx0 + 0.06, sx1 - 0.06]) bar(x, 0, zf, x, ly, zl0, 0.07, ST); // the stringers
      // the railing up the open side and round the landing
      bar(sx1 - 0.04, 1.0, zf, sx1 - 0.04, ly + 1.0, zl0, 0.03, ST);
      bar(sx1 - 0.04, ly + 1.0, zl0, sx1 - 0.04, ly + 1.0, zl1, 0.03, ST);
      bar(sx0, ly + 1.0, zl1, sx1 - 0.04, ly + 1.0, zl1, 0.03, ST);
      for (let i = 0; i <= 4; i++) {
        const z = zf + ((zl0 - zf) * i) / 4,
          y = (ly * i) / 4;
        bar(sx1 - 0.04, y, z, sx1 - 0.04, y + 1.0, z, 0.025, ST);
      }
      for (const z of [zl0, (zl0 + zl1) / 2, zl1]) bar(sx1 - 0.04, ly, z, sx1 - 0.04, ly + 1.0, z, 0.025, ST);
      addCol({ x0: sx0, x1: sx1, z0: zl0, z1: zl1, y0: ly - 0.12, y1: ly, noCam: true });
      // the railing holds you: round the landing's open side and far end, and up the flight's open side (you
      // walked off the landing's end through it, 3.5 m down)
      addCol({
        x0: sx0,
        x1: sx1 + 0.02,
        z0: zl1 - 0.06,
        z1: zl1 + 0.04,
        y0: ly - 0.12,
        y1: ly + 1.0,
        noCam: true,
      });
      addCol({ x0: sx1 - 0.08, x1: sx1 + 0.02, z0: zf, z1: zl1, y1: ly + 1.0, noCam: true });
    }
  }

  /* ---- the motor pool's shelter: steel posts and a shallow roof ---- */
  {
    const x0 = -462,
      x1 = -430,
      z0 = -994,
      z1 = -914;
    for (let z = z0; z <= z1; z += 8)
      for (const x of [x0 + 0.5, x1 - 0.5]) {
        box('trim', x - 0.15, 0, z - 0.15, x + 0.15, x < -446 ? 4.9 : 4.4, z + 0.15, 0x6c7378);
        addCol({ cx: x, cz: z, r: 0.2, y1: 4.9, noCam: true });
      }
    const rg = gbAt('container', AX, AZ);
    rg.face(
      [x0, 4.9, z1],
      [x1 - x0, -0.5, 0],
      [0, 0, z0 - z1],
      0,
      0,
      (x1 - x0) / 2.4,
      (z1 - z0) / 2.6,
      col3(0x8f978d),
    );
    rg.face(
      [x0, 4.88, z0],
      [x1 - x0, -0.5, 0],
      [0, 0, z1 - z0],
      0,
      0,
      (x1 - x0) / 2.4,
      (z1 - z0) / 2.6,
      col3(0x6d7369),
    );
    addCol({ x0, x1, z0, z1, y0: 4.3, y1: 5.0, noCam: true });
  }

  /* ---- the fuel point: two tanks on saddles inside a low wall ---- */
  {
    const tank = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2);
    const head = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2);
    for (const z of [-990, -979])
      for (const x0 of [-516, -497]) {
        const x1 = x0 + 14;
        bake(tank, 'trim', (x0 + x1) / 2, 2.0, z, 0, x1 - x0, 1.8, 1.8, col3(0xe9e7df));
        bake(head, 'trim', x1, 2.0, z, 0, 0.5, 1.8, 1.8, col3(0xe9e7df));
        bake(head, 'trim', x0, 2.0, z, Math.PI, 0.5, 1.8, 1.8, col3(0xe9e7df));
        for (const x of [x0 + 3, x1 - 3]) box('trim', x - 0.4, 0, z - 1.3, x + 0.4, 0.9, z + 1.3, 0xbdb9ae);
        box('trim', x0 + 6, 3.75, z - 0.3, x0 + 8, 4.0, z + 0.3, 0x707578); // the manway
        addCol({ x0: x0 - 0.5, x1: x1 + 0.5, z0: z - 1.8, z1: z + 1.8, y1: 3.8 });
      }
    tank.dispose();
    head.dispose();
    /* (the wall had no colliders: you walked and drove straight through it, into a yard with no way in) it is
       solid now, and opens to the road on the west, onto the lane between the two rows of tanks: a gateway
       with its posts, the red-and-white bar raised, and a no-smoking board */
    for (const [ax, az, bx, bz] of [
      [-522, -997, -480, -997],
      [-522, -972, -480, -972],
      [-522, -997, -522, -987.5],
      [-522, -981.5, -522, -972],
      [-480, -997, -480, -972],
    ]) {
      const b = [
        Math.min(ax, bx) - 0.2,
        Math.min(az, bz) - 0.2,
        Math.max(ax, bx) + 0.2,
        Math.max(az, bz) + 0.2,
      ];
      box('trim', b[0], 0, b[1], b[2], 0.7, b[3], 0xc4c0b5);
      addCol({ x0: b[0], x1: b[2], z0: b[1], z1: b[3], y1: 0.7, noCam: true });
    }
    for (const z of [-987.5, -981.5]) {
      box('trim', -522.25, 0, z - 0.25, -521.75, 1.4, z + 0.25, 0xd8d4c8);
      addCol({ x0: -522.25, x1: -521.75, z0: z - 0.25, z1: z + 0.25, y1: 1.4, noCam: true });
    }
    for (let k = 0; k < 6; k++) {
      const y0 = 1.45 + k * 0.6;
      bar(-522, y0, -987.3, -522, y0 + 0.6, -987.3, 0.05, col3(k % 2 ? 0xf2f2ee : 0xc4302b));
    }
    box('trim', -522.3, 1.4, -987.75, -521.7, 1.65, -987.25, 0x5f6468); // the bar's pivot
    box('trim', -523.0, 0, -989.1, -522.9, 1.9, -988.9, 0x6d7378);
    box('trim', -523.04, 1.3, -989.6, -522.96, 1.9, -988.4, 0xf2f2ee); // the no-smoking board
    box('trim', -523.06, 1.48, -989.15, -523.04, 1.72, -988.85, 0xc4302b);
  }

  /* ---- the storage yard: rows of containers in olive, tan and grey, some two high ---- */
  {
    const CC = [0x4b5320, 0x6b6a4a, 0x8a7a55, 0x5a5f4a, 0x7d7f74];
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 6; k++) {
        const cx = -698 + k * 15,
          cz = -878 + r * 15,
          h = W_hash(cx * 0.7, cz * 1.3),
          st = h < 0.3 ? 2 : 1,
          g = gbAt('container', AX, AZ);
        if (h > 0.9) continue;
        for (let s = 0; s < st; s++)
          g.box(
            cx,
            s * 2.6,
            cz,
            cx + 12,
            (s + 1) * 2.6 - 0.05,
            cz + 2.45,
            col3(CC[Math.floor(W_hash(cx + s, cz) * CC.length)]),
            2.4,
            2.6,
          );
        addCol({ x0: cx, x1: cx + 12, z0: cz, z1: cz + 2.45, y1: st * 2.6 });
      }
  }

  /* ---- the radar dome: a white geodesic sphere on a lattice base ---- */
  {
    const x = -760,
      z = -846;
    const ico = new THREE.IcosahedronGeometry(4, 2);
    for (const [dx, dz] of [
      [-2.6, -2.6],
      [2.6, -2.6],
      [2.6, 2.6],
      [-2.6, 2.6],
    ]) {
      bar(x + dx, 0, z + dz, x + dx * 0.6, 4.6, z + dz * 0.6, 0.12, col3(0x9aa0a4));
      bar(x + dx, 0.3, z + dz, x - dx * 0.6, 4.2, z + dz * 0.6, 0.05, col3(0x9aa0a4));
    }
    box('trim', x - 2.2, 4.5, z - 2.2, x + 2.2, 4.9, z + 2.2, 0xbdb9ae);
    /* the panels show, as a real radome's do: each face shaded flat (its normals were the sphere's, so it read
       as one smooth ball). Under it the mounting ring; on top the lightning rod and the red obstruction lamp;
       at its feet, the equipment shelter the radar is worked from (its door, its air conditioner, the cable
       tray running up a leg) */
    ico.computeVertexNormals(); // (non-indexed: a normal per face)
    bake(ico, 'trim', x, 8.3, z, 0, 1, 1, 1, col3(0xf1f1ec));
    ico.dispose();
    bake(new THREE.CylinderGeometry(2.3, 2.3, 0.3, 20), 'trim', x, 5.05, z, 0, 1, 1, 1, col3(0x8f8f8a));
    bar(x, 12.25, z, x, 13.6, z, 0.025, col3(0x8a8d90));
    box('trim', x - 0.06, 13.6, z - 0.06, x + 0.06, 13.75, z + 0.06, 0xd0241c);
    box('trim', x - 1.5, 0, z - 1.2, x + 1.5, 2.5, z + 1.2, 0xd8d4c8);
    box('trim', x - 1.6, 2.5, z - 1.3, x + 1.6, 2.62, z + 1.3, 0x9a968c);
    box('trim', x - 0.45, 0, z + 1.2, x + 0.45, 2.05, z + 1.24, 0x6d7378); // the door
    box('trim', x + 0.25, 0.95, z + 1.24, x + 0.33, 1.0, z + 1.3, 0x2b2d30); // its handle
    box('trim', x + 1.5, 1.2, z - 0.4, x + 1.95, 1.8, z + 0.4, 0xc9c8c2); // the air conditioner
    for (let k = 0; k < 5; k++)
      box('trim', x + 1.95, 1.27 + k * 0.1, z - 0.36, x + 1.96, 1.31 + k * 0.1, z + 0.36, 0x4a4c4f);
    bar(x - 2.55, 0.1, z - 2.4, x - 1.6, 4.5, z - 1.5, 0.06, col3(0x6d7175));
    addCol({ cx: x, cz: z, r: 4, y0: 4.3, y1: 12.3 });
    addCol({ cx: x, cz: z, r: 2.8, y1: 4.9, noCam: true });
    bags(x, z + 10, 3.2, -1.2, 1.2, 5);
  }

  /* ---- a watchtower at each corner: four steel legs braced, a cabin of sheet steel with a lookout band
     open all round, a hipped roof, a ladder up one side, and a searchlight ---- */
  for (const [x, z] of [
    [X0 + 5, fz - 5],
    [X1 - 5, fz - 5],
    [X0 + 5, Z0 + 5],
    [X1 - 5, Z0 + 5],
  ]) {
    const st = col3(0x5d6450),
      fl = 7,
      w = 1.6;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        bar(x + sx * 2, 0, z + sz * 2, x + sx * w, fl, z + sz * w, 0.11, st);
        addCol({ cx: x + sx * 1.8, cz: z + sz * 1.8, r: 0.2, y1: fl, noCam: true });
      }
    for (const y of [2.3, 4.6])
      for (const [ax, az, bx, bz] of [
        [-1, -1, 1, -1],
        [1, -1, 1, 1],
        [1, 1, -1, 1],
        [-1, 1, -1, -1],
      ]) {
        const yl = y - 2.2,
          kl = 2 - (yl / fl) * 0.4,
          ku = 2 - (y / fl) * 0.4;
        bar(x + ax * kl, yl, z + az * kl, x + bx * ku, y, z + bz * ku, 0.04, st);
        bar(x + ax * ku, y, z + az * ku, x + bx * ku, y, z + bz * ku, 0.05, st);
      }
    box('trim', x - 2, fl, z - 2, x + 2, fl + 0.18, z + 2, 0x6b6f62, 4, 4, { bottom: true });
    const c = 0x606a4e;
    box('trim', x - 1.95, fl + 0.18, z - 1.95, x + 1.95, fl + 1.2, z - 1.85, c);
    box('trim', x - 1.95, fl + 0.18, z + 1.85, x + 1.95, fl + 1.2, z + 1.95, c);
    box('trim', x - 1.95, fl + 0.18, z - 1.85, x - 1.85, fl + 1.2, z + 1.85, c);
    box('trim', x + 1.85, fl + 0.18, z - 1.85, x + 1.95, fl + 1.2, z + 1.85, c);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        box(
          'trim',
          x + sx * 1.9 - 0.06,
          fl + 1.2,
          z + sz * 1.9 - 0.06,
          x + sx * 1.9 + 0.06,
          fl + 2.6,
          z + sz * 1.9 + 0.06,
          c,
        );
    const rg = gbAt('trim', AX, AZ),
      rc = col3(0x4e5444),
      ry = fl + 2.6,
      o = 2.35;
    for (const [a, b] of [
      [
        [x - o, ry, z + o],
        [x + o, ry, z + o],
      ],
      [
        [x + o, ry, z + o],
        [x + o, ry, z - o],
      ],
      [
        [x + o, ry, z - o],
        [x - o, ry, z - o],
      ],
      [
        [x - o, ry, z - o],
        [x - o, ry, z + o],
      ],
    ]) {
      rg.tri(a, b, [x, ry + 1.1, z], [0, 0, 1, 0, 0.5, 0.5], rc);
      rg.tri(a, [x, ry, z], b, [0, 0, 0.5, 0.5, 1, 0], W_shade(rc, 0.6));
    }
    // the ladder on the side facing in
    const lz = z + (z < -900 ? 2.05 : -2.05);
    for (const sx of [-0.25, 0.25]) bar(x + sx, 0, lz, x + sx, fl + 0.2, lz, 0.03, st);
    for (let y = 0.3; y < fl; y += 0.3) bar(x - 0.25, y, lz, x + 0.25, y, lz, 0.018, st);
    bake(
      new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2),
      'trim',
      x + (x < -600 ? 1.6 : -1.6),
      fl + 1.45,
      z + (z < -900 ? 1.6 : -1.6),
      0,
      0.22,
      0.22,
      0.4,
      col3(0x2b2d30),
    );
    /* as real ones are built: each leg on a concrete footing; the cabin's sheet steel ribbed (pressed stiffeners
       outside every half metre) under a capping rail; the ladder caged from head height up (hoops and straps,
       so a slip is caught) with its rails carried on up as grab handles over the wall; and a radio mast on the
       roof's peak with its red warning lamp */
    const dir = lz > z ? 1 : -1,
      dk = W_shade(col3(c), 0.82),
      cr = col3(0x4a5040);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const ax = x + sx * 2,
          az = z + sz * 2;
        box('trim', ax - 0.32, 0, az - 0.32, ax + 0.32, 0.22, az + 0.32, 0x9c9a92);
        addCol({ x0: ax - 0.32, x1: ax + 0.32, z0: az - 0.32, z1: az + 0.32, y1: 0.22, noCam: true });
      }
    for (let k = -4; k <= 4; k++) {
      const u = k * 0.45;
      box('trim', x + u - 0.025, fl + 0.2, z - 1.98, x + u + 0.025, fl + 1.18, z - 1.95, dk);
      box('trim', x + u - 0.025, fl + 0.2, z + 1.95, x + u + 0.025, fl + 1.18, z + 1.98, dk);
      box('trim', x - 1.98, fl + 0.2, z + u - 0.025, x - 1.95, fl + 1.18, z + u + 0.025, dk);
      box('trim', x + 1.95, fl + 0.2, z + u - 0.025, x + 1.98, fl + 1.18, z + u + 0.025, dk);
    }
    for (const [a0, b0, a1, b1] of [
      [-2.0, -2.0, 2.0, -1.8],
      [-2.0, 1.8, 2.0, 2.0],
      [-2.0, -1.8, -1.8, 1.8],
      [1.8, -1.8, 2.0, 1.8],
    ])
      box('trim', x + a0, fl + 1.2, z + b0, x + a1, fl + 1.26, z + b1, cr);
    const hoop = new THREE.TorusGeometry(0.42, 0.018, 4, 10, Math.PI);
    for (let y = 2.4; y < fl - 0.1; y += 0.9)
      bake(hoop, 'trim', x, y, lz, 0, 1, 1, 1, st, dir * (Math.PI / 2));
    for (const a2 of [0.35, 1.0, 1.57, 2.14, 2.8])
      bar(
        x + Math.cos(a2) * 0.42,
        2.4,
        lz + dir * Math.sin(a2) * 0.42,
        x + Math.cos(a2) * 0.42,
        fl - 0.4,
        lz + dir * Math.sin(a2) * 0.42,
        0.014,
        st,
      );
    hoop.dispose();
    for (const sx of [-0.25, 0.25]) bar(x + sx, fl + 0.2, lz, x + sx, fl + 1.3, lz - dir * 0.12, 0.03, st);
    bar(x, ry + 1.05, z, x, ry + 3.3, z, 0.025, col3(0x3a3c3e));
    for (const y of [ry + 1.9, ry + 2.6]) bar(x - 0.18, y, z, x + 0.18, y, z, 0.012, col3(0x3a3c3e));
    box('trim', x - 0.05, ry + 3.3, z - 0.05, x + 0.05, ry + 3.42, z + 0.05, 0xd0241c);
    addCol({ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2, y0: fl - 0.1, y1: ry + 1.1 });
  }
  // sandbagged posts: at the gate, either side of the hangar's doors, by the headquarters
  bags(gx + 8, fz - 6, 2.2, Math.PI * 0.6, Math.PI * 1.9, 6);
  bags(FT.hangar.x0 + 3, FT.hangar.z1 + 5, 1.8, 0, Math.PI * 1.2, 6);
  bags(FT.hangar.x1 - 3, FT.hangar.z1 + 5, 1.8, -Math.PI * 0.2, Math.PI, 6);
  /* ---- the anti-aircraft guns: two sandbagged pits, on the west lawn and the north shore. The ring of bags is
     chest high with a gap for the way in; the gun stands in the middle on a cross of outriggers, its feet on
     jacks, round a pedestal (the turret and the guns are moving parts: AA_make) ---- */
  for (const [x, z, a] of AA_SITES) {
    bags(x, z, 5.2, a + 0.45, a + Math.PI * 2 - 0.45, 7);
    for (let k = 0; k < 4; k++) {
      const r = Math.PI / 4 + (k * Math.PI) / 2,
        s = Math.sin(r),
        c = Math.cos(r);
      bake(BOX, 'trim', x + s * 1.7, 0.26, z + c * 1.7, r, 0.3, 0.24, 3.0, col3(0x5a6043));
      bake(BOX, 'trim', x + s * 3.15, 0.07, z + c * 3.15, r, 0.62, 0.14, 0.62, col3(0x3b3e33));
      bar(x + s * 3.15, 0.1, z + c * 3.15, x + s * 3.15, 0.42, z + c * 3.15, 0.07, col3(0x8b8f93));
    }
    bake(new THREE.CylinderGeometry(0.78, 0.95, 0.9, 12), 'trim', x, 0.45, z, 0, 1, 1, 1, col3(0x4f5539));
    addCol({ cx: x, cz: z, r: 2.3, y1: 3.3 });
    AA_make(x, z);
  }
  BAG.dispose();
  CYL6.dispose(); // (BOX stays: the boom's stripes are made of it)
}

/* ---- the map: the base's roads and concrete ---- */
function FORT_map(g, X, Z, k) {
  g.save();
  const R = (x0, z0, x1, z1) => g.fillRect(X(x0), Z(z0), (x1 - x0) * k, (z1 - z0) * k);
  FORT_PAVED.forEach((r, i) => {
    g.fillStyle = i < 3 ? '#b9b6ad' : '#41474d';
    R(r[0], r[1], r[2], r[3]);
  });
  g.strokeStyle = 'rgba(70,74,78,0.8)';
  g.lineWidth = Math.max(1, 1.2 * k);
  g.strokeRect(X(FT.X0), Z(FT.Z0), (FT.X1 - FT.X0) * k, (FT.fz - FT.Z0) * k);
  g.restore();
}

/* ---------------- the soldiers ---------------- */
// where each stands guard or walks a beat: x, z, facing, and a beat's points
const SOLD_POSTS = [
  { x: FORT.gx - 6.3, z: FORT.z1 - 0.6, h: 0 }, // the gate, either side of the road
  { x: FORT.gx + 6.0, z: FORT.z1 - 1.2, h: 0.15 },
  {
    x: -744,
    z: -944,
    h: Math.PI,
    beat: [
      [-744, -944],
      [-610, -944],
      [-610, -910],
      [-744, -910],
    ],
  },
  { x: -755, z: -946, h: 0 }, // the hangar's doors
  { x: -735, z: -946, h: 0 },
  {
    x: -530,
    z: -862,
    h: 0,
    // (its south leg ran along z -990, through both fuel tanks: now it turns along the fuel point's north wall)
    beat: [
      [-530, -862],
      [-530, -968],
      [-470, -968],
      [-470, -866],
    ],
  },
  { x: -529.6, z: -835, h: -Math.PI / 2 }, // before the headquarters' steps
  {
    x: -650,
    z: -812,
    h: 0,
    beat: [
      [-650, -812],
      [-780, -812],
      [-780, -990],
      [-785, -812],
    ],
  },
  { x: -466, z: -950, h: Math.PI / 2 }, // the motor pool
  {
    x: -600,
    z: -1000,
    h: Math.PI,
    beat: [
      [-600, -1000],
      [-430, -1000],
      [-600, -1000],
      [-790, -1000],
    ],
  },
];
// the base's uniform: a camouflage print, a coyote-brown plate carrier, a helmet, tan boots
const SOLD_CAMO = [0x5d5b3c, 0xa89c74, 0x4c4230, 0x707652];
function SOLD_look(i) {
  const fem = i % 6 === 4;
  const L = defaultLook(fem);
  L.skin = randi(0, SKINS.length - 1);
  L.hair = fem ? 'short' : 'buzz';
  L.hairCol = randi(0, 2);
  L.beard = 'none';
  L.top = 'jacket';
  L.topCol = 0x8a8462;
  L.camo = SOLD_CAMO;
  L.bottom = 'cargo';
  L.botCol = 0x857f5d;
  L.shoes = 'boots';
  L.shoeCol = 0x8b7a58;
  L.hat = 'helmet';
  L.hatCol = 0x7a7155;
  L.glasses = Math.random() < 0.3 ? 'shades' : 'none';
  L.jewel = 'none';
  return L;
}
const SOLD_G = { rifle: null };
function SOLD_spawn(post, li) {
  const n = FT.soldiers.length;
  const L = SOLD_look(li === undefined ? SOLD_POSTS.indexOf(post) : li);
  const P = makePerson(L);
  P.root.position.set(post.x, 0, post.z);
  PED_GROUP.add(P.root);
  const pb = nearestPedBlock(post.x, post.z);
  const p = {
    P,
    x: post.x,
    z: post.z,
    y: 0,
    vy: 0,
    b: pb,
    corners: TR_cornersOf(pb),
    ci: 0,
    h: post.h,
    spd: rand(4.4, 5.0),
    state: post.beat ? 'patrol' : 'guard',
    t: 0,
    idleT: 99,
    vx: 0,
    vz: 0,
    hp: 100,
    cop: true,
    soldier: true,
    post,
    bi: 1,
    raise: 0,
    kick: 0,
    fireT: 0,
    burst: 0,
    seed: n * 1.7,
  };
  if (!SOLD_G.rifle) SOLD_G.rifle = GUN_whole('rifle');
  p.rifle = new THREE.Mesh(SOLD_G.rifle, WPN_MAT);
  p.rifle.castShadow = true;
  P.spine.add(p.rifle);
  const vest = new THREE.Mesh(VEST_geo(L.body === 'f' ? 'f' : 'm', 0x6e6247), VEST.mat);
  vest.castShadow = true;
  P.spine.add(vest);
  PEDS.push(p);
  FT.soldiers.push(p);
  post.ped = p;
  return p;
}
const SOLD_O = { tx: undefined, tz: undefined, spd: 0, mode: 'idle', faceH: null };
const SOLD_me = new V3();
// what a soldier does this frame (called from updatePeds): stand guard, walk the beat, or fight
function SOLD_think(p, dt) {
  const o = SOLD_O,
    po = p.post;
  o.tx = o.tz = undefined;
  o.spd = 0;
  o.mode = 'idle';
  o.faceH = null;
  p.aiming = false;
  const squad = po.squad, // off an army truck in a chase (ARMY_dismount): after you while you are wanted and near
    me = SOLD_me.copy(playerXYZ()),
    pd = Math.hypot(me.x - p.x, me.z - p.z);
  const hostile =
    (squad ? WANTED.level > 0 && pd < 110 : FT.alert > 0) &&
    STATE === 'play' &&
    !PL.indoor &&
    PL.state !== 'dead';
  if (hostile && p.state !== 'alert') {
    p.state = 'alert';
    p.t = 0;
    p.fireT = rand(0.5, 1.4); // a moment to bring the rifle up
  } else if (!hostile && p.state !== 'back' && (p.state === 'alert' || squad)) p.state = 'back';
  if (p.state === 'alert') {
    if ((p.losT = (p.losT || 0) - dt) <= 0) {
      p.losT = rand(0.25, 0.4);
      // (a smoke grenade's cloud hides you as well as a wall: they make for where they last saw you)
      const my = me.y + PLR_tgtY();
      p.los =
        pd < 95 &&
        segBlock(p.x, p.y + 1.5, p.z, me.x, my, me.z) >= 1 &&
        !SMK_blocks(p.x, p.y + 1.5, p.z, me.x, my, me.z);
    }
    const far = !squad && Math.hypot(p.x - po.x, p.z - po.z) > 120,
      fx = p.fx || 0, // a squad spreads round you, each to their own side, instead of filing in one behind another
      fz = p.fz || 0;
    if (p.los) {
      p.lkx = me.x;
      p.lkz = me.z;
      p.aiming = true;
      o.faceH = Math.atan2(me.x - p.x, me.z - p.z);
      if (pd > (squad ? 22 : 45) && !far) {
        // close in, rifle up (a squad off a truck advances at a jog)
        o.tx = me.x + fx;
        o.tz = me.z + fz;
        o.spd = squad ? 2.8 : 1.5;
        o.mode = squad ? 'run' : 'walk';
      }
      SOLD_fire(p, pd, me, dt);
    } else if (!far && p.lkx !== undefined && d2(p.x, p.z, p.lkx + fx, p.lkz + fz) > 3 * 3) {
      // to where you were last seen, at a run
      o.tx = p.lkx + fx;
      o.tz = p.lkz + fz;
      o.spd = p.spd;
      o.mode = 'run';
    } else if (!far && pd < 140) {
      p.lkx = me.x;
      p.lkz = me.z;
    } else o.faceH = Math.atan2(me.x - p.x, me.z - p.z);
  } else if (p.state === 'back' && squad) {
    // back to the truck and up over the tailboard; with the truck gone they hold where they are
    const v = squad,
      rx = v.pos.x - Math.sin(v.h) * 4.3,
      rz = v.pos.z - Math.cos(v.h) * 4.3;
    if (VEHICLES.includes(v) && !v.dead && v.driver === 'ai' && d2(p.x, p.z, rx, rz) < 70 * 70) {
      if (d2(p.x, p.z, rx, rz) < 1.4 * 1.4) p.board = true;
      o.tx = rx;
      o.tz = rz;
      o.spd = 3.6;
      o.mode = 'run';
    } else p.stranded = true;
  } else if (p.state === 'back') {
    if (d2(p.x, p.z, po.x, po.z) > 1.2 * 1.2) {
      o.tx = po.x;
      o.tz = po.z;
      o.spd = 1.4;
      o.mode = 'walk';
    } else {
      p.state = po.beat ? 'patrol' : 'guard';
      p.bi = 1;
    }
  } else if (p.state === 'patrol') {
    const b = po.beat[p.bi % po.beat.length];
    if (d2(p.x, p.z, b[0], b[1]) < 1.2 * 1.2) {
      p.bi = (p.bi + 1) % po.beat.length;
      p.state = 'pause';
      p.t = 0;
    } else {
      o.tx = b[0];
      o.tz = b[1];
      o.spd = 1.3;
      o.mode = 'walk';
    }
  } else if (p.state === 'pause') {
    // a look round at each corner of the beat
    if (p.t > 3) p.state = 'patrol';
  } else {
    // on guard: facing out, looking about now and then
    o.faceH = po.h + Math.sin(FT.t * 0.21 + p.seed) * 0.5;
  }
  return o;
}
// the rifle in short bursts once it is up and on you
function SOLD_fire(p, pd, me, dt) {
  p.fireT -= dt;
  if (p.burst > 0) {
    if ((p.burstT -= dt) > 0) return;
    p.burst--;
    p.burstT = 0.1;
    p.rifle.updateWorldMatrix(true, false);
    COP_v.set(0, ...WPN_MUZZLE.rifle).applyMatrix4(p.rifle.matrixWorld);
    RCL_other(p, p.rifle, p.y);
    COP_shoot(COP_v.x, COP_v.y, COP_v.z, COP_chance(pd * 0.7, 0.24), 6, 'Shot by a soldier', 'rifle');
    p.kick = 1;
    return;
  }
  if (p.fireT <= 0 && p.raise > 0.85 && Math.abs(wrapA(Math.atan2(me.x - p.x, me.z - p.z) - p.h)) < 0.3) {
    p.burst = randi(2, 4);
    p.burstT = 0;
    p.fireT = rand(1.4, 2.6);
  }
}
// a soldier's rifle: carried at the low ready, or up in the shoulder and on you; hands on it (arm IK)
function SOLD_pose(p, dt) {
  const P = p.P,
    I = WPN_IK,
    m = p.rifle,
    sp = P.spine,
    sx = P.armR.g.position.x,
    sy = P.armR.g.position.y;
  p.raise = damp(p.raise, p.aiming ? 1 : 0, 6, dt);
  p.kick = Math.max(0, p.kick - dt * 9);
  const r = p.raise;
  WPN_stance(P, lerp(WPN_TURN.down, WPN_TURN.up, r));
  P.root.updateMatrixWorld(true);
  sp.getWorldQuaternion(I.q2).invert();
  const me = SOLD_me;
  if (r > 0.01) I.D.set(me.x - p.x, me.y + PLR_tgtY() - (p.y + 1.4), me.z - p.z).normalize();
  else I.D.set(Math.sin(p.h), 0, Math.cos(p.h));
  I.D.applyQuaternion(I.q2);
  WPN_lowReady(sx, sy);
  I.G.set(sx + 0.07, sy + 0.05, 0.04).addScaledVector(I.D, 0.33);
  I.D.lerp(I.Dl, 1 - r).normalize();
  I.G.lerp(I.Gl, 1 - r);
  const k = RCL_pulse(P);
  if (k > 0.01) {
    I.G.addScaledVector(I.D, -k * 0.022);
    I.D.y += k * 0.05;
    I.D.normalize();
    P.rk = -0.022 * k;
  }
  I.Z.copy(I.D);
  I.X.set(0, 1, 0).cross(I.Z).normalize();
  I.Y.crossVectors(I.Z, I.X);
  I.m.makeBasis(I.X, I.Y, I.Z);
  m.quaternion.setFromRotationMatrix(I.m);
  m.position.copy(I.G);
  I.pole.set(-1 + 0.4 * (1 - r), -1, -0.35);
  WPN_gripR(P.armR, 1);
  I.L.copy(I.G).addScaledVector(I.D, WPN_FORE.rifle[0]).addScaledVector(I.Y, WPN_FORE.rifle[1]);
  I.pole.set(0.7, -1, 0);
  WPN_gripL(P.armL, true, 1);
  if (r > 0.01) P.head.rotation.x = clamp(-Math.asin(clamp(I.D.y, -1, 1)), -1, 1) * 0.5 * r;
}

/* ---------------- each frame ---------------- */
function FORT_update(dt) {
  if (STATE !== 'play') return TWR.snd && TWR_siren(0, null);
  FT.t += dt;
  const me = playerXYZ(),
    cx = (FORT.x0 + FORT.x1) / 2,
    cz = (FORT.z0 + FORT.z1) / 2,
    // how far you are from the base (0 inside its land)
    dx = Math.max(0, Math.abs(me.x - cx) - (FORT.x1 - FORT.x0) / 2),
    dz = Math.max(0, Math.abs(me.z - cz) - (FORT.z1 - FORT.z0) / 2),
    dBase = Math.hypot(dx, dz);
  FORT_G.visible = !PL.indoor && dBase < 420;
  // (the guns out to where they reach, so you see what is shooting at you)
  // (on Low no further than the rest of the base: past that they are a few pixels, not worth their draws)
  AA_G.visible = !PL.indoor && dBase < (SET.quality === 'low' ? 420 : AA_R + 60);
  // in without leave: four stars at once, and the soldiers open fire
  const inside = FORT_inside(me.x, me.z, me.y) && PL.state !== 'dead' && !PL.indoor,
    wasIn = FT.wasIn;
  FT.wasIn = inside;
  // crouched, with no alarm up and under four stars: sneaking. Nobody knows you are there until a soldier sees
  // you (or a searchlight finds you): then the alarm goes up. Stand up inside, though, and you are seen
  const sneak = inside && PL.crouch && FT.alert <= 0 && WANTED.level < 4;
  if (sneak) FT_sneak(dt, me, !wasIn);
  else if (FT.sneak) {
    FT_sneakEnd();
    // stood up in there: seen at once
    if (inside && FT.alert <= 0 && WANTED.level < 4) {
      FT.reT = 0;
      toast('Seen! The alarm is up.', 2400);
    }
  }
  if (inside && !sneak) {
    if (!wasIn && WANTED.level < 4) toast('Restricted area: you are trespassing on an army base', 3600);
    // four stars from the moment you are in, and for as long as you stay
    if (!wasIn || (WANTED.level < 4 && (FT.reT -= dt) <= 0)) {
      FT.reT = 3;
      WPN_crime(4, 'Trespassing on Fort Palmora');
    }
    FT.alert = 20;
  } else if (FT.alert > 0) {
    FT.alert -= dt;
    // gunfire round the base keeps them at it; wanted no more (busted, wasted, lost them), they stand down
    if (WANTED.level === 0) FT.alert = 0;
  } else if (dBase < 25 && FT.t > FT.warnT && WANTED.level < 4) {
    FT.warnT = FT.t + 45;
    toast('Fort Palmora: restricted area. Keep out', 3200);
  }
  if (dBase < AA_R + 200) AA_update(dt, me);
  AA_shells(dt);
  TWR_update(dt, me, dBase);
  // shots fired near a soldier
  if (FT.alert <= 0 && WPN.sinceShot < 0.2 && dBase < 60)
    for (const p of FT.soldiers)
      if (!p.dead && d2(p.x, p.z, me.x, me.z) < 70 * 70) {
        FT.alert = 25;
        WPN_crime(3, 'Shots fired on an army base');
        break;
      }
  // soldiers: one at each post while you are near it (one a frame, so the base fills in without a hitch); a
  // fallen one stays down until you have been away
  ARMY_squads(me);
  for (let i = FT.soldiers.length - 1; i >= 0; i--)
    if (FT.soldiers[i].gone) {
      const p = FT.soldiers[i];
      if (p.rifle.parent && p.rifle.parent !== p.P.spine) p.rifle.parent.remove(p.rifle);
      FT.soldiers.splice(i, 1);
    }
  for (const po of SOLD_POSTS) if (po.ped && po.ped.gone) po.ped = null;
  if ((FT.spawnT -= dt) <= 0) {
    FT.spawnT = 0.1;
    const max = SET.quality === 'low' ? 6 : SOLD_POSTS.length;
    for (let i = 0; i < max; i++) {
      const po = SOLD_POSTS[i];
      if (po.ped || d2(po.x, po.z, me.x, me.z) > 230 * 230) continue;
      // not popping up in plain view close by
      if (d2(po.x, po.z, me.x, me.z) < 60 * 60 && TR_inView(po.x, po.z, 0.3)) continue;
      SOLD_spawn(po);
      break;
    }
  }
  for (const p of FT.soldiers) {
    if (p.dead && FT.alert > 0) p.known = true;
    // one of them hurt (or worse): the whole base is up. Not for one taken down from behind without a sound
    // while you are sneaking about (FT_sneak has the others raise it if they come across the body)
    if (p.hp < 100 && !p.hit) {
      p.hit = true;
      if (!(FT.sneak && p.dead && p.hush)) FT.alert = Math.max(FT.alert, 25);
    }
    if (p.dead && p.rifle.parent === p.P.spine) {
      // the rifle falls out of their hands
      GMV_let(p, p.rifle);
      p.P.spine.remove(p.rifle);
    }
    if (p.dead || p.state === 'knocked' || p.state === 'getup') continue;
    const d = d2(p.x, p.z, camera.position.x, camera.position.z);
    if (d < 70 * 70 || (p.state === 'alert' && d < 120 * 120)) SOLD_pose(p, dt);
  }
  // the gate's boom goes up for anything driving at it (snapped up if rammed), and comes down after
  if (FT.boom) {
    let near = false;
    for (const v of VEHICLES)
      if (!v.dead && Math.abs(v.pos.x - FORT.gx) < 6 && Math.abs(v.pos.z - FT.fz) < 9) {
        near = true;
        if (
          FT.boomA < 0.3 &&
          Math.hypot(v.vel ? v.vel.x : 0, v.vel ? v.vel.z : 0) > 4 &&
          Math.abs(v.pos.z - FT.fz + 1.4) < 3
        )
          sfx('impact', Math.hypot(v.pos.x - me.x, v.pos.z - me.z));
      }
    if (near) FT.boomT = 5;
    FT.boomT -= dt;
    const want = FT.boomT > 0 ? 1.45 : 0;
    FT.boomA += clamp(want - FT.boomA, -dt * 0.6, dt * (near ? 6 : 0.6));
    FT.boom.rotation.z = FT.boomA;
  }
  if (FORT_G.visible && dBase < 500) {
    if (FT.radar) FT.radar.rotation.y = FT.t * 1.1;
    // the flag: a ripple running out from the pole, stronger toward the fly end
    if (FT.flag && dBase < 300) {
      const g = FT.flag.geometry,
        a = g.attributes.position,
        b = FT.flag.userData.base,
        w = 0.6 + 0.4 * Math.sin(FT.t * 0.3);
      for (let k = 0; k < a.count; k++) {
        const x = b[k * 3],
          y = b[k * 3 + 1],
          u = x / 2.7;
        a.setZ(k, Math.sin(x * 2.3 - FT.t * 7 + y * 0.6) * 0.16 * u * w);
        a.setY(k, y - u * u * 0.18 * (1 - w));
      }
      a.needsUpdate = true;
      g.computeVertexNormals();
    }
  }
  // the army helicopter on its pad while you are near; once you take it, it is yours to lose
  const pad = FT.pads[0];
  if (FT.heli) {
    const v = FT.heli;
    if (!VEHICLES.includes(v) || v.dead) FT.heli = null;
    else if (v.driver || d2(v.pos.x, v.pos.z, pad.x, pad.z) > 15 * 15) {
      // (taking it is as serious as taking the tank or the jet)
      if (v.driver === 'player') WPN_crime(5, 'Stole an army helicopter');
      v.parked = false;
      FT.heli = null;
      FT.heliT = 240; // a new one is flown in after a while
    } else if (d2(pad.x, pad.z, me.x, me.z) > 520 * 520) {
      v.remove();
      FT.heli = null;
    }
  } else if ((FT.heliT -= dt) <= 0 && d2(pad.x, pad.z, me.x, me.z) < 420 * 420) {
    if (d2(pad.x, pad.z, me.x, me.z) > 80 * 80 || !TR_inView(pad.x, pad.z, 0.3)) {
      FT.heli = new Vehicle('armyheli', pad.x, pad.z, Math.PI * 0.85, { parked: true });
      FT.heliT = 0;
    }
  }
  // the fighter at the west end of the cross road, nose down it (the road and the apron beside it are its runway)
  const jx = -778,
    jz = -900;
  if (FT.jet) {
    const v = FT.jet;
    if (!VEHICLES.includes(v) || v.dead) FT.jet = null;
    else if (v.driver || d2(v.pos.x, v.pos.z, jx, jz) > 15 * 15) {
      if (v.driver === 'player') WPN_crime(5, 'Stole an army jet');
      v.parked = false;
      FT.jet = null;
      FT.jetT = 300;
    } else if (d2(jx, jz, me.x, me.z) > 520 * 520) {
      v.remove();
      FT.jet = null;
    }
  } else if ((FT.jetT = (FT.jetT || 0) - dt) <= 0 && d2(jx, jz, me.x, me.z) < 420 * 420) {
    if (d2(jx, jz, me.x, me.z) > 80 * 80 || !TR_inView(jx, jz, 0.3)) {
      FT.jet = new Vehicle('armyjet', jx, jz, Math.PI / 2, { parked: true });
      FT.jetT = 0;
    }
  }
  // the tank in the hangar, nose to the doors; taking it brings everything the city has after you
  const hx = (FT.hangar.x0 + FT.hangar.x1) / 2,
    hz = FT.hangar.z0 + 21;
  if (FT.tank) {
    const v = FT.tank;
    if (!VEHICLES.includes(v) || v.dead) FT.tank = null;
    else if (v.driver || d2(v.pos.x, v.pos.z, hx, hz) > 12 * 12) {
      if (v.driver === 'player') WPN_crime(5, 'Stole an army tank');
      v.parked = false;
      FT.tank = null;
      FT.tankT = 300;
    } else if (d2(hx, hz, me.x, me.z) > 520 * 520) {
      v.remove();
      FT.tank = null;
    }
  } else if ((FT.tankT -= dt) <= 0 && d2(hx, hz, me.x, me.z) < 420 * 420) {
    if (d2(hx, hz, me.x, me.z) > 60 * 60 || !TR_inView(hx, hz, 0.3)) {
      FT.tank = new Vehicle('tank', hx, hz, 0, { parked: true });
      FT.tankT = 0;
    }
  }
}

/* ---------------- the army in a five-star chase ----------------
   At five stars one or two of the units coming for you are army trucks (spawnCop, traffic.js). Catch you on foot
   near one and it stops, and four soldiers jump down from the back, fan out and advance on you with rifles,
   firing in bursts; they do not arrest, they shoot. Get clear (or lose the stars) and they run back and climb
   aboard, and the truck takes up the chase again */
function ARMY_wantTruck() {
  let n = 0;
  for (const c of WANTED.cops) if (c.def.truck) n++;
  return n < (SET.quality === 'low' ? 1 : 2);
}
function ARMY_dismount(v) {
  const s = Math.sin(v.h),
    c = Math.cos(v.h);
  for (let k = 0; k < 4; k++) {
    // two either side of the tailboard, the second pair a step further back
    const side = (k % 2 ? 1 : -1) * (0.55 + (k >> 1) * 0.5),
      back = 4.2 + (k >> 1) * 0.9;
    let x = v.pos.x - s * back + c * side,
      z = v.pos.z - c * back - s * side,
      hop = true;
    if (segBlock(v.pos.x, v.pos.y + 1, v.pos.z, x, v.pos.y + 1, z) < 1) {
      hop = false;
      // backed up to a wall: down on the kerb side instead
      x = v.pos.x + c * (1.9 + k * 0.6) * (k % 2 ? 1 : -1);
      z = v.pos.z - s * (1.9 + k * 0.6) * (k % 2 ? 1 : -1);
    }
    const p = SOLD_spawn({ x, z, h: v.h + Math.PI, squad: v }, k + 1);
    p.y = groundAt(x, z);
    p.state = 'alert';
    p.t = 0;
    p.fireT = rand(0.9, 1.8) + k * 0.25;
    p.hit = true; // a squad member hurt does not put the whole base on alert
    p.car = v;
    p.aboard = true; // counted in the truck's crew out
    if (hop) CLB_hop(p, v, k % 2 ? 0.48 : -0.48, 0.1 + (k >> 1) * 1.0 + (k % 2) * 0.35); // over the tailgate, one after another
    // each makes for their own point round you on the truck's side, fanned out across it
    const me = playerXYZ(),
      a = Math.atan2(v.pos.x - me.x, v.pos.z - me.z) + (k - 1.5) * 0.75;
    p.fx = Math.sin(a) * rand(5, 8);
    p.fz = Math.cos(a) * rand(5, 8);
    WANTED.officers.push(p);
  }
  v.ai.out = (v.ai.out || 0) + 4;
  v.ai.outT = 0;
  v.officerOut = true;
  sfx('clank', Math.hypot(v.pos.x - camera.position.x, v.pos.z - camera.position.z));
}
// each frame: the squad back aboard, fallen, or left behind
function ARMY_squads(me) {
  for (const p of FT.soldiers) {
    const v = p.post.squad;
    if (!v || p.gone) continue;
    // the truck waits for its squad: a man down or stranded is one fewer to wait for
    if (p.aboard && (p.board || p.dead || p.stranded)) {
      p.aboard = false;
      if (v.ai) v.ai.out = Math.max(0, (v.ai.out || 1) - 1);
    }
    const dd = d2(p.x, p.z, me.x, me.z);
    if (p.board || ((p.stranded || p.dead) && dd > 60 * 60 && !TR_inView(p.x, p.z, 0.2)) || dd > 320 * 320) {
      const i = PEDS.indexOf(p);
      if (i >= 0) removePed(i);
      else p.gone = true;
    }
  }
}

/* ---------------- the anti-aircraft guns ----------------
   A towed twin 35 mm anti-aircraft gun, as armies the world over field them (after the real type's proportions,
   not any one model): a squat turret on its pedestal with the fire-control box at the back, the two guns
   outside its cheeks on a common cradle, long barrels with muzzle brakes, ammunition feeds on top. With the base
   on alert or four stars on you, and you flying within its reach, it swings round, leads you and fires bursts
   that burst in black puffs round you: the nearer one bursts, the harder it hits. A rocket, a tank shell, a
   grenade or the jet's cannon wrecks one (a five-star crime); it is put back some minutes later */
const AA = { list: [], sh: [] },
  AA_V = new V3(),
  AA_P = new V3(),
  AA_R = 750; // its reach, m
/* ---- the watchtowers' searchlights, and the base's alarm. At night each tower's lamp (a xenon searchlight: a
   narrow white beam, some 5 degrees across) sweeps its own stretch of the grounds, slowly, to and fro; once the
   base is up (FT.alert) the ones that can see you swing onto you and hold you there (a smoke cloud or a wall
   between, and they lose you). And the alarm: a motor siren on the towers that winds up from a growl to a wail
   rising and falling every six and a half seconds while the soldiers are after you, and runs down slowly when
   it is over. (The beams on Medium and High only: three draws, at night, near the base) ---- */
const TWR = { L: null, beam: null, pool: null, aim: null, see: null, seeT: null, t: 0, on: 0, snd: null };
const TWR_O = new THREE.Object3D();
// the lamps: where buildFort bakes their heads, on each cabin's inner corner at rail height
function TWR_lamps() {
  return [
    [FT.X0 + 5, FT.fz - 5],
    [FT.X1 - 5, FT.fz - 5],
    [FT.X0 + 5, FT.Z0 + 5],
    [FT.X1 - 5, FT.Z0 + 5],
  ].map(([x, z]) => ({ x: x + (x < -600 ? 1.6 : -1.6), y: 8.45, z: z + (z < -900 ? 1.6 : -1.6) }));
}
/* ---- sneaking in: each soldier sees out to 38 m by day and 16 at night, in front of them and, slower, to the
   sides (behind them, only when all but touching), at your crouched height past whatever is in the way; a
   searchlight's pool on you is seen at once from its tower. Seen, the meter fills (quicker the closer they are); out of sight
   it drains. Full: spotted, and the alarm goes up ---- */
function FT_sneak(dt, me, first) {
  if (!FT.sneak) {
    FT.sneak = true;
    FT.sus = FT.see = FT.sneakT = 0;
    if (first)
      toast(
        'Sneaking into Fort Palmora. Stay out of sight: if a soldier spots you, the alarm goes up.',
        4200,
      );
  }
  // who can see you (looked for a few times a second)
  if ((FT.sneakT -= dt) <= 0) {
    FT.sneakT = 0.15;
    const r = FT_sneakSee(me);
    if (r < 0) {
      FT_sneakEnd();
      toast('They found the body! The alarm is up.', 2800);
      FT.alert = 20;
      WPN_crime(4, 'Trespassing on Fort Palmora');
      return;
    }
    FT.see = r;
  }
  FT.sus = clamp(FT.sus + (FT.see > 0 ? FT.see : -0.3) * dt, 0, 1);
  FT_sneakHud(FT.see > 0);
  if (FT.sus >= 1) {
    FT_sneakEnd();
    toast('Spotted! The alarm is up.', 2600);
    FT.alert = 20;
    WPN_crime(4, 'Trespassing on Fort Palmora');
  }
}
// how fast you are being made out (0: nobody sees you); -1 when one of them has come across a body
function FT_sneakSee(me) {
  const night = NIGHTF > 0.5,
    R = night ? 16 : 38,
    ty = me.y + PLR_tgtY();
  let see = 0;
  for (const p of FT.soldiers) {
    if (p.dead || p.state === 'knocked' || p.state === 'getup') continue;
    const dx = me.x - p.x,
      dz = me.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > R) continue;
    const front = (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / (d || 1),
      back = front < -0.25;
    // (behind one you are heard only once all but touching, and not at once: time to use a knife)
    if (back && d > 1.1) continue;
    const ey = (p.y || 0) + 1.6;
    if (segBlock(p.x, ey, p.z, me.x, ty, me.z) < 1 || SMK_blocks(p.x, ey, p.z, me.x, ty, me.z)) continue;
    // straight ahead and close quickest, far off or out of the corner of the eye slower
    see = Math.max(see, back ? 0.4 : (0.3 + 1.6 * (1 - d / R)) * (0.45 + 0.55 * sstep(-0.25, 0.6, front)));
  }
  // one of theirs lying where a soldier can see them: they raise the alarm
  for (const b of FT.soldiers) {
    if (!b.dead || b.known) continue; // (one they know of already does not set it off again)
    for (const p of FT.soldiers) {
      if (p.dead || p.state === 'knocked') continue;
      const dx = b.x - p.x,
        dz = b.z - p.z,
        d = Math.hypot(dx, dz);
      if (d > R * 0.6 || (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / (d || 1) < 0.2) continue;
      if (segBlock(p.x, (p.y || 0) + 1.6, p.z, b.x, (b.y || 0) + 0.3, b.z) >= 1) return -1;
    }
  }
  // a searchlight's pool on you, with a clear line from its tower
  if (TWR.beam && TWR.beam.visible)
    for (let i = 0; i < 4; i++) {
      const a = TWR.aim[i],
        l = TWR.L[i];
      if (Math.hypot(me.x - a.x, me.z - a.z) > 2.8) continue;
      if (segBlock(l.x, l.y - 3, l.z, me.x, ty, me.z) >= 1) see = Math.max(see, 2.5);
    }
  return see;
}
function FT_sneakEnd() {
  FT.sneak = false;
  FT.sus = 0;
  FT_sneakHud(false, true);
}
// the meter under the money: an eye, and how near they are to seeing you
function FT_sneakHud(seen, off) {
  const el = $('UI_sneak');
  if (!el) return;
  el.hidden = !!off;
  if (off) return;
  el.classList.toggle('seen', seen);
  el.querySelector('i').style.width = Math.round(FT.sus * 100) + '%';
}
function TWR_update(dt, me, dBase) {
  TWR.t += dt;
  if (!TWR.L) {
    TWR.L = TWR_lamps();
    TWR.aim = TWR.L.map((l) => new V3(l.x, 0, l.z));
    TWR.see = [false, false, false, false];
    TWR.seeT = [0, 0.08, 0.16, 0.24];
  }
  const alert = FT.alert > 0 && WANTED.level > 0;
  TWR_siren(dt, me, alert);
  const show = NIGHTF > 0.25 && !PL.indoor && dBase < 420 && Q().env;
  if (!show) {
    if (TWR.beam) TWR.beam.visible = TWR.pool.visible = false;
    return;
  }
  if (!TWR.beam) {
    const add = (o) =>
      new THREE.MeshBasicMaterial(
        Object.assign(
          { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false },
          o,
        ),
      );
    TWR.beam = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 2.3, 1, 16, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2),
      add({ color: 0xf4f6ff, side: THREE.DoubleSide }),
      4,
    );
    TWR.pool = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(6.5, 6.5).rotateX(-Math.PI / 2),
      add({ color: 0xf2f4ff, map: NADE_DOT }),
      4,
    );
    TWR.beam.frustumCulled = TWR.pool.frustumCulled = false;
    TWR.beam.renderOrder = TWR.pool.renderOrder = 4;
    scene.add(TWR.beam, TWR.pool);
  }
  const cx = (FORT.x0 + FORT.x1) / 2,
    cz = (FORT.z0 + FORT.z1) / 2;
  for (let i = 0; i < 4; i++) {
    const l = TWR.L[i],
      a = TWR.aim[i];
    // can this tower see you? (a few times a second)
    if ((TWR.seeT[i] -= dt) <= 0) {
      TWR.seeT[i] = 0.3;
      // (looked along from just outside the cabin's walls, which the lamp stands inside)
      const pd = Math.hypot(me.x - l.x, me.z - l.z) || 1,
        ox = l.x + ((me.x - l.x) / pd) * 2.8,
        oz = l.z + ((me.z - l.z) / pd) * 2.8;
      TWR.see[i] =
        alert &&
        pd < 160 &&
        segBlock(ox, l.y, oz, me.x, me.y + 1, me.z) >= 1 &&
        !SMK_blocks(ox, l.y, oz, me.x, me.y + 1, me.z);
    }
    let tx, tz, k;
    if (TWR.see[i]) {
      tx = me.x;
      tz = me.z;
      k = 2.6;
    } else {
      // the sweep: to and fro across its own quarter of the base, reaching nearer and further
      const a0 = Math.atan2(cx - l.x, cz - l.z),
        ang = a0 + 0.8 * Math.sin(TWR.t * 0.21 + i * 1.7),
        r = 44 + 20 * Math.sin(TWR.t * 0.13 + i * 2.3);
      tx = l.x + Math.sin(ang) * r;
      tz = l.z + Math.cos(ang) * r;
      k = 1.1;
    }
    a.x += (tx - a.x) * Math.min(1, dt * k);
    a.z += (tz - a.z) * Math.min(1, dt * k);
    a.y = groundAt(a.x, a.z, TWR.see[i] ? me.y + 1 : 40);
    const len = Math.hypot(a.x - l.x, a.y - l.y, a.z - l.z);
    TWR_O.position.set(l.x, l.y, l.z);
    TWR_O.scale.set(1, 1, len);
    TWR_O.lookAt(a);
    TWR_O.updateMatrix();
    TWR.beam.setMatrixAt(i, TWR_O.matrix);
    // the pool of light where it lands, drawn out along the beam as a slanting beam's footprint is
    const slant = clamp(Math.hypot(a.x - l.x, a.z - l.z) / Math.max(1, l.y - a.y), 0, 3);
    TWR_O.position.set(a.x, a.y + 0.07, a.z);
    TWR_O.rotation.set(0, Math.atan2(a.x - l.x, a.z - l.z), 0);
    TWR_O.scale.set(1, 1, 1 + slant * 0.45);
    TWR_O.updateMatrix();
    TWR.pool.setMatrixAt(i, TWR_O.matrix);
  }
  TWR.beam.instanceMatrix.needsUpdate = TWR.pool.instanceMatrix.needsUpdate = true;
  TWR.beam.material.opacity = 0.075 * NIGHTF;
  TWR.pool.material.opacity = 0.42 * NIGHTF;
  TWR.beam.visible = TWR.pool.visible = true;
}
// the motor siren: two rotors' notes a minor third apart through a horn, winding up (and down) as a real one does
function TWR_siren(dt, me, alert) {
  if (!me) {
    if (TWR.snd) TWR.snd.out.gain.setTargetAtTime(0, AC.currentTime, 0.05);
    return;
  }
  TWR.on += ((alert ? 1 : 0) - TWR.on) * Math.min(1, dt * (alert ? 0.45 : 0.22));
  if (!AC || (!TWR.snd && TWR.on < 0.02)) return;
  if (!TWR.snd) {
    const out = AC.createGain();
    out.gain.value = 0;
    out.connect(UI_BUS.ambLP);
    const lp = AC.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    lp.connect(out);
    const o1 = AC.createOscillator(),
      o2 = AC.createOscillator(),
      g2 = AC.createGain();
    o1.type = 'sawtooth';
    o2.type = 'square';
    g2.gain.value = 0.45;
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    o1.start();
    o2.start();
    TWR.snd = { out, o1, o2 };
  }
  let d = 1e9;
  for (const l of TWR.L) d = Math.min(d, Math.hypot(me.x - l.x, me.z - l.z));
  const f = clamp(1 - d / 950, 0, 1),
    on = TWR.on,
    wail = 0.5 - 0.5 * Math.cos((TWR.t * Math.PI * 2) / 6.5),
    hz = 120 + 330 * on + 250 * wail * on,
    t = AC.currentTime;
  TWR.snd.out.gain.setTargetAtTime(on < 0.02 ? 0 : 0.055 * f * f * Math.min(1, on * 1.5), t, 0.2);
  TWR.snd.o1.frequency.setTargetAtTime(hz, t, 0.12);
  TWR.snd.o2.frequency.setTargetAtTime(hz * 1.19, t, 0.12);
}
function AA_make(x, z) {
  const OL = 0x5d6345,
    OD = 0x4a4f37,
    GM = 0x2e3033,
    BL = 0x1d1e20,
    H = Math.PI / 2;
  const yaw = new THREE.Group();
  yaw.position.set(x, 0.9, z);
  const T = VH_geo();
  // the turret: its body, the sloping front, the cheeks that carry the guns' trunnions, the fire-control box
  // and its little search radar behind, the two gunners' seats and sights
  VH_box(T, OL, 1.9, 1.05, 2.5, 0, 0.55, -0.2);
  VH_box(T, OL, 1.9, 0.5, 0.85, 0, 0.95, 0.9, -0.55);
  for (const sx of [-1, 1]) VH_box(T, OD, 0.22, 1.25, 1.3, sx * 1.04, 1.1, 0.25);
  VH_box(T, OD, 0.7, 0.85, 0.8, 0, 1.45, -1.05);
  VH_cyl(T, GM, 0.05, 0.05, 0.4, 0, 2.05, -1.05, 0, 0, 0, 6);
  /* the fire-control radar: a dish (a rim, its rounded back) tipped up at the sky, the feed horn held at its
     focus on three struts */
  {
    const n = [0, Math.sin(0.3), Math.cos(0.3)],
      c = [0, 2.38, -1.05];
    VH_cyl(T, GM, 0.36, 0.36, 0.03, c[0], c[1], c[2], H - 0.3, 0, 0, 16);
    const back = VH_place(
      new THREE.SphereGeometry(0.5, 16, 4, 0, Math.PI * 2, 0, 0.8),
      0,
      c[1] + n[1] * 0.348,
      c[2] + n[2] * 0.348,
      -(H + 0.3),
      0,
      0,
    );
    VH_add(T, back, GM);
    back.dispose();
    const f = [0, c[1] + n[1] * 0.3, c[2] + n[2] * 0.3];
    VH_cyl(T, BL, 0.035, 0.05, 0.1, f[0], f[1], f[2], H - 0.3, 0, 0, 8);
    const u2 = [0, n[2], -n[1]];
    for (const t of [H, H + 2.09, H + 4.19])
      VH_tube(
        T,
        GM,
        0.008,
        [
          Math.cos(t) * 0.33,
          c[1] + Math.sin(t) * 0.33 * u2[1] + n[1] * 0.02,
          c[2] + Math.sin(t) * 0.33 * u2[2] + n[2] * 0.02,
        ],
        f,
      );
  }
  // grab handles along the turret's top, the panel seams down its sides
  for (const sx of [-1, 1]) {
    VH_tube(T, BL, 0.018, [sx * 0.7, 1.08, -1.2], [sx * 0.7, 1.16, -1.1]);
    VH_tube(T, BL, 0.018, [sx * 0.7, 1.16, -1.1], [sx * 0.7, 1.16, -0.6]);
    VH_tube(T, BL, 0.018, [sx * 0.7, 1.16, -0.6], [sx * 0.7, 1.08, -0.5]);
    for (const z of [-1.0, 0.35]) VH_box(T, OD, 0.012, 1.0, 0.025, sx * 0.952, 0.55, z);
    VH_box(T, OD, 0.012, 0.025, 2.4, sx * 0.952, 0.62, -0.2);
  }
  for (const sx of [-1, 1]) {
    VH_box(T, BL, 0.42, 0.12, 0.45, sx * 0.55, 1.12, -1.35);
    VH_box(T, BL, 0.42, 0.5, 0.08, sx * 0.55, 1.4, -1.58);
    VH_box(T, GM, 0.16, 0.22, 0.3, sx * 0.55, 1.58, -0.95);
  }
  const tm = VH_mesh(yaw, VH_build(T), VH_MAT.trim, true);
  const pitch = new THREE.Group();
  pitch.position.set(0, 1.45, 0.3);
  yaw.add(pitch);
  const B = VH_geo();
  for (const sx of [-1, 1]) {
    VH_box(B, OL, 0.42, 0.52, 1.9, sx * 1.36, 0, -0.1);
    VH_box(B, OD, 0.3, 0.5, 0.62, sx * 1.36, 0.47, -0.35);
    VH_cyl(B, OD, 0.11, 0.11, 0.65, sx * 1.36, 0.05, 1.1, H, 0, 0, 10);
    VH_cyl(B, GM, 0.072, 0.072, 3.2, sx * 1.36, 0.05, 2.65, H, 0, 0, 10);
    /* the muzzle brake: baffles with gaps between them (the gas vents sideways from them as it fires), and the
       perforated cooling jacket round the barrel ahead of the cradle; on top of the feed, the brass of the next
       rounds in their clip */
    VH_cyl(B, BL, 0.085, 0.085, 0.42, sx * 1.36, 0.05, 4.25, H, 0, 0, 10);
    for (const z of [4.08, 4.22, 4.36]) VH_cyl(B, GM, 0.135, 0.135, 0.06, sx * 1.36, 0.05, z, H, 0, 0, 10);
    for (let k = 0; k < 6; k++) VH_cyl(B, GM, 0.1, 0.1, 0.03, sx * 1.36, 0.05, 1.5 + k * 0.09, H, 0, 0, 10);
    for (let k = 0; k < 5; k++) {
      VH_cyl(B, 0xc29a45, 0.026, 0.026, 0.12, sx * 1.36, 0.77, -0.6 + k * 0.12, 0, 0, 0, 8);
      VH_cyl(B, 0x3a3d33, 0.004, 0.026, 0.07, sx * 1.36, 0.865, -0.6 + k * 0.12, 0, 0, 0, 8);
    }
  }
  VH_cyl(B, GM, 0.09, 0.09, 2.6, 0, 0, 0, 0, 0, H, 8);
  const bm = VH_mesh(pitch, VH_build(B), VH_MAT.trim, true);
  AA_G.add(yaw);
  AA.list.push({
    x,
    z,
    y: 2.35, // the guns' height
    yaw,
    pitch,
    meshes: [tm, bm],
    ya: W_hash(x, z) * 6.28,
    pa: 0.35,
    hp: 100,
    dead: false,
    reT: 0,
    fireT: 1,
    burst: 0,
    rnd: 0,
    trk: 0,
    side: 1,
    smk: 0,
  });
}
// blast damage (a rocket's, a shell's, a grenade's; dmg for a cannon shell's small burst)
function AA_blast(x, y, z, R, ai, dmg) {
  if (ai) return; // the army's own fire leaves its guns alone
  for (const g of AA.list) {
    if (g.dead) continue;
    const d = Math.hypot(g.x - x, g.y - 0.8 - y, g.z - z),
      reach = R + 2.6;
    if (d > reach) continue;
    g.hp -= dmg !== undefined ? dmg : 40 + 140 * (1 - d / reach);
    if (g.hp <= 0) {
      g.dead = true;
      g.reT = 240;
      for (const m of g.meshes) m.material = VMAT.wreck;
      g.pitch.rotation.x = 0.2; // the barrels sag
      explode(g.x, 1.6, g.z, 1);
      WPN_crime(5, 'Destroyed an anti-aircraft gun');
    }
  }
}
function AA_update(dt, me) {
  const v = PL.veh,
    tgt =
      v &&
      !v.dead &&
      (v.kind === 'plane' || v.kind === 'heli') &&
      !v.ground &&
      (FT.alert > 0 || WANTED.level >= 4) &&
      STATE === 'play'
        ? v
        : null;
  for (const g of AA.list) {
    if (g.dead) {
      // smoking; put back when you are well away
      if ((g.smk -= dt) <= 0) {
        g.smk = 0.25;
        emit('black', g.x, 2.4, g.z, 0, 1.6, 0, 1);
      }
      if ((g.reT -= dt) <= 0 && d2(g.x, g.z, me.x, me.z) > 300 * 300) {
        g.dead = false;
        g.hp = 100;
        for (const m of g.meshes) m.material = VH_MAT.trim;
      }
      continue;
    }
    let wy = g.ya + dt * 0.18,
      wp = 0.35 + Math.sin(FT.t * 0.4 + g.x) * 0.15,
      dist = 1e9,
      aimOk = false;
    if (tgt) {
      dist = Math.hypot(tgt.pos.x - g.x, tgt.pos.y + 1.5 - g.y, tgt.pos.z - g.z);
      if (dist < AA_R && tgt.pos.y + 1.5 - g.y > 12) {
        g.trk += dt; // how long it has been on you: its crew range in, and the bursts close up
        // lead: its shells take a while to get up there (a bit under 1 km a second)
        const t = dist / 950;
        AA_P.set(
          tgt.pos.x + tgt.vel.x * t,
          tgt.pos.y + 1.5 + (tgt.vel.y || tgt.vy || 0) * t,
          tgt.pos.z + tgt.vel.z * t,
        );
        const hx = AA_P.x - g.x,
          hz = AA_P.z - g.z;
        wy = Math.atan2(hx, hz);
        wp = Math.atan2(AA_P.y - g.y, Math.hypot(hx, hz));
        aimOk =
          Math.abs(wrapA(wy - g.ya)) < 0.07 &&
          Math.abs(wp - g.pa) < 0.07 &&
          segBlock(g.x, 3.6, g.z, tgt.pos.x, tgt.pos.y + 1.5, tgt.pos.z) >= 1; // (checked from over its own pit)
      }
    }
    // the turret traverses and the guns elevate at a gun's pace, no faster
    g.ya += clamp(wrapA(wy - g.ya), -1.3 * dt, 1.3 * dt);
    g.pa += clamp(wp - g.pa, -0.9 * dt, 0.9 * dt);
    g.pa = clamp(g.pa, -0.05, 1.45);
    if (!aimOk && (!tgt || dist >= AA_R)) g.trk = Math.max(0, g.trk - dt * 2);
    g.yaw.rotation.y = g.ya;
    g.pitch.rotation.x = -g.pa;
    g.fireT -= dt;
    if (aimOk && g.burst <= 0 && g.fireT <= 0) {
      g.burst = 8;
      g.rnd = 0;
    }
    if (g.burst > 0 && tgt) {
      g.rnd -= dt;
      while (g.rnd <= 0 && g.burst > 0) {
        g.rnd += 0.11;
        g.burst--;
        AA_shoot(g, tgt, dist);
      }
      if (g.burst <= 0) g.fireT = rand(0.9, 1.8);
    } else if (!tgt) g.burst = 0;
  }
}
// one round: the flash at the muzzle, the tracer up, and the shell bursting somewhere round its aim point
function AA_shoot(g, tgt, dist) {
  g.side = -g.side;
  g.pitch.updateWorldMatrix(true, false);
  AA_V.set(g.side * 1.36, 0.05, 4.45).applyMatrix4(g.pitch.matrixWorld);
  FX_spawn(FX_KIND.mflash, AA_V.x, AA_V.y, AA_V.z, 0, 0, 0).s = 2.4;
  const miss = rand(1.5, 4 + dist * 0.026) * (1 + 2.2 * Math.max(0, 1 - g.trk / 7)),
    a = Math.random() * 6.283,
    c = rand(-1, 1),
    s = Math.sqrt(1 - c * c);
  TANK_V2.set(AA_P.x + Math.cos(a) * s * miss, AA_P.y + c * miss, AA_P.z + Math.sin(a) * s * miss);
  WPN_tracer(AA_V, TANK_V2);
  // the shell is time-fused: it bursts where it was sent when its flight time is up, and whatever is near then
  // is hit (so the guns' lead is what counts, and a hard turn makes them miss)
  let o = null;
  for (const q of AA.sh) if (q.t <= 0) o = q;
  if (!o) AA.sh.push((o = { p: new V3(), t: 0 }));
  o.p.copy(TANK_V2);
  o.t = dist / 950;
  if (!AA.told) {
    AA.told = true;
    toast(
      'Anti-aircraft fire from the base! Turn, climb or dive to throw off their aim, or get out of reach',
      4200,
    );
  }
  const cam = camera.position;
  sfx('aagun', Math.hypot(g.x - cam.x, g.z - cam.z) * 0.3);
}
function AA_shells(dt) {
  const v = PL.veh;
  for (const o of AA.sh) {
    if (o.t <= 0 || (o.t -= dt) > 0) continue;
    const P = o.p;
    FX_spawn(FX_KIND.flash, P.x, P.y, P.z, 0, 0, 0).s = 1.5;
    for (let i = MOBILE ? 2 : 3; i-- > 0;)
      FX_spawn(
        FX_KIND.flak,
        P.x + rand(-1, 1),
        P.y + rand(-1, 1),
        P.z + rand(-1, 1),
        rand(-2, 2),
        rand(-1, 2),
        rand(-2, 2),
      );
    const dd = v ? Math.hypot(P.x - v.pos.x, P.y - v.pos.y - 1.5, P.z - v.pos.z) : 1e9;
    if (dd < 10 && !v.dead && !v.ground) v.damage((10 - dd) * 0.42);
    if (dd < 25) CAM.shake = Math.min(1, CAM.shake + (25 - dd) / 50); // a near one rocks you
    sfx('flak', Math.min(dd, Math.hypot(P.x - camera.position.x, P.z - camera.position.z)) * 2.5);
  }
}

/* ---------------- the Dock Vipers: Portside's street crew. Threes and fours of them hang about on corners of the
   warehouse blocks, in teal and black: hoodies, tees, caps and beanies. Stand about among them and they tell you to
   move on; stay, point a gun at one, shoot near them or hurt one, and the whole corner pulls pistols and comes for
   you, and the next corner along joins in. They give it up once you are out of sight and well away. The ones you
   put down drop their cash, now and then their pistol; a corner fills up again after you have been gone a while.
   They are not the police: no stars for them, but the police still come for a shooting they hear about ---------------- */
const GANG = { spots: null, list: [], box: null, sayT: 0, spawnT: 0 };
const GANG_TEAL = [0x1a9e95, 0x14857e, 0x23b3a8, 0x0f6e69];
const GANG_SAY = {
  warn: [
    'Wrong street, friend. Keep walking.',
    'You lost? This is Viper ground.',
    'Nothing to see here. Move.',
  ],
  // (said to you, whichever build you chose: nothing that takes you for a man or a woman)
  mad: ['You picked the wrong corner!', "Vipers! Light 'em up!", 'Big mistake, friend. Big mistake.'],
};
function GANG_spots() {
  const S = [];
  for (const b of PED_BLOCKS) {
    if (zone(b.i, b.j) !== 'industrial' || W_hash(b.i * 1.3, b.j * 2.3) > 0.62) continue;
    // a corner of the block's pavement, a few steps in from the crossing
    const k = Math.floor(W_hash(b.i * 3.1, b.j * 1.7) * 4),
      sx = k === 1 || k === 2 ? -1 : 1,
      sz = k >= 2 ? -1 : 1,
      x = (k === 1 || k === 2 ? b.x1 : b.x0) + sx * 4.5,
      z = (k >= 2 ? b.z1 : b.z0) + sz * 0.6;
    S.push({
      x,
      z,
      n: W_hash(b.j * 0.7, b.i * 1.9) < 0.5 ? 3 : 4,
      members: [],
      hostile: 0,
      warn: 0,
      said: false,
    });
  }
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9;
  for (const s of S) {
    x0 = Math.min(x0, s.x);
    x1 = Math.max(x1, s.x);
    z0 = Math.min(z0, s.z);
    z1 = Math.max(z1, s.z);
  }
  GANG.box = { x0: x0 - 280, x1: x1 + 280, z0: z0 - 280, z1: z1 + 280 };
  return S;
}
function GANG_look(seed, mine) {
  const fem = W_hash(seed, 2.1) < 0.2,
    L = defaultLook(fem),
    r = (k) => W_hash(seed * 1.7 + k, k * 3.3),
    pal = mine ? TURF_PURPLE : GANG_TEAL, // (your own crew, on a corner you took, wear purple)
    teal = pal[Math.floor(r(1) * pal.length)];
  L.skin = Math.floor(r(2) * SKINS.length);
  L.hair = fem ? (r(3) < 0.5 ? 'long' : 'curly') : ['buzz', 'short', 'tight', 'spiky'][Math.floor(r(3) * 4)];
  L.hairCol = Math.floor(r(4) * 3);
  L.beard = !fem && r(5) < 0.35 ? 'stubble' : 'none';
  L.top = ['hoodie', 'hoodie', 'tee', 'tank', 'jacket'][Math.floor(r(6) * 5)];
  L.topCol = r(7) < 0.65 ? teal : 0x1d1f22;
  L.bottom = 'jeans';
  L.botCol = r(8) < 0.5 ? 0x1d1f22 : 0x2c3e5c;
  L.shoes = 'sneakers';
  L.shoeCol = r(9) < 0.6 ? 0xffffff : 0x1d1f22;
  // the colours on the head when the shirt is black
  L.hat = L.topCol === teal ? (r(10) < 0.5 ? 'cap' : 'none') : r(10) < 0.6 ? 'cap' : 'beanie';
  L.hatCol = L.topCol === teal ? 0x1d1f22 : teal;
  L.glasses = r(11) < 0.3 ? 'shades' : 'none';
  L.jewel = r(12) < 0.45 ? 'chain' : 'none';
  return L;
}
function GANG_spawn(s, k) {
  const a = (k / s.n) * 6.283 + W_hash(s.x, s.z) * 6,
    rr = 1.05 + W_hash(k, s.x) * 0.35,
    x = s.x + Math.cos(a) * rr,
    z = s.z + Math.sin(a) * rr;
  const P = makePerson(GANG_look(s.x * 0.13 + s.z * 0.07 + k * 5.1, s.mine));
  P.root.position.set(x, 0, z);
  PED_GROUP.add(P.root);
  const pb = nearestPedBlock(x, z);
  const p = {
    P,
    x,
    z,
    y: groundAt(x, z),
    vy: 0,
    b: pb,
    corners: TR_cornersOf(pb),
    ci: 0,
    h: Math.atan2(s.x - x, s.z - z),
    spd: rand(4.6, 5.3),
    state: 'gang',
    t: 0,
    idleT: 99,
    vx: 0,
    vz: 0,
    hp: 100,
    gang: true,
    spot: s,
    hx: x,
    hz: z,
    seed: k * 2.3 + s.x * 0.01,
    act: null,
    actT: rand(1, 6),
    // a squad spreads out round you instead of filing in one behind another
    fx: Math.cos(a) * 3,
    fz: Math.sin(a) * 3,
  };
  PEDS.push(p);
  GANG.list.push(p);
  s.members.push(p);
}
// someone on the corner speaks (once in a while)
function GANG_say(s, kind) {
  if (GANG.sayT > 0) return;
  GANG.sayT = 6;
  if (s.who) return;
  subtitle('Dock Viper', pick(GANG_SAY[kind]), 2.6);
}
// the corner turns on you, and the next corner along hears it
function GANG_rile(s) {
  if (s.mine) return; // (your own crew: they do not turn on you)
  if (!s.hostile) {
    GANG.sayT = 0; // (over a warning still up)
    GANG_say(s, 'mad');
  }
  s.hostile = 30;
  for (const q of GANG.spots)
    if (q !== s && !q.hostile && !q.mine && q.members.length && Math.hypot(q.x - s.x, q.z - s.z) < 120)
      q.hostile = 30;
}
// a gun pointed at one of them
const GANG_D = new V3();
function GANG_aimedAt(s) {
  if (!WPN.cur || WPN_DEFS[WPN.cur].melee || WPN.raise < 0.6 || PL.state !== 'foot') return false;
  camera.getWorldDirection(GANG_D);
  const c = camera.position;
  for (const p of s.members) {
    if (p.dead) continue;
    const dx = p.x - c.x,
      dy = p.y + 1.2 - c.y,
      dz = p.z - c.z,
      l = Math.hypot(dx, dy, dz);
    if (l < 35 && (dx * GANG_D.x + dy * GANG_D.y + dz * GANG_D.z) / l > 0.985) return true;
  }
  return false;
}
// what one of them does this frame (from updatePeds)
const GANG_O = { tx: undefined, tz: undefined, spd: 0, mode: 'idle', faceH: null, pose: null };
function GANG_think(p, dt) {
  const o = GANG_O,
    s = p.spot,
    me = playerXYZ(),
    pd = Math.hypot(me.x - p.x, me.z - p.z);
  o.tx = o.tz = undefined;
  o.spd = 0;
  o.mode = 'idle';
  o.faceH = null;
  o.pose = null;
  // what sends a passer-by running (a shot, a punch, being knocked down) sets them off instead
  if (p.state !== 'gang') {
    if (p.state === 'flee' || p.state === 'fight') GANG_rile(s);
    p.state = 'gang';
  }
  if (p.hp < (p.hp0 || 100) && !p.hit) {
    p.hit = true;
    GANG_rile(s);
  }
  if (s.hostile > 0 && STATE === 'play' && !PL.indoor && PL.state !== 'dead') {
    COP_gun(p, true);
    if (!p.boss && DUO_drawFire(p, o, dt)) return o; // (some of them go for your partner)
    if ((p.losT = (p.losT || 0) - dt) <= 0) {
      p.losT = rand(0.25, 0.4);
      const my = me.y + PLR_tgtY();
      p.los =
        pd < 75 &&
        segBlock(p.x, p.y + 1.45, p.z, me.x, my, me.z) >= 1 &&
        !SMK_blocks(p.x, p.y + 1.45, p.z, me.x, my, me.z);
    }
    const home = Math.hypot(p.x - s.x, p.z - s.z);
    if (p.los) {
      p.lkx = me.x;
      p.lkz = me.z;
      o.faceH = Math.atan2(me.x - p.x, me.z - p.z);
      if (pd > 18 && home < 90) {
        o.tx = me.x + p.fx;
        o.tz = me.z + p.fz;
        o.spd = 3.6;
        o.mode = 'run';
      } else {
        o.pose = 'aimgun';
        p.aimP = clamp(Math.atan2(me.y + 1.1 - (p.y + 1.4), pd), -0.6, 0.6);
        GANG_fire(p, pd, me, dt);
      }
    } else if (p.lkx !== undefined && home < 90 && d2(p.x, p.z, p.lkx + p.fx, p.lkz + p.fz) > 3 * 3) {
      o.tx = p.lkx + p.fx;
      o.tz = p.lkz + p.fz;
      o.spd = p.spd;
      o.mode = 'run';
    } else o.faceH = Math.atan2(me.x - p.x, me.z - p.z);
    return o;
  }
  COP_gun(p, false);
  p.lkx = undefined;
  p.fireT = undefined;
  // back to the corner at a stroll
  if (d2(p.x, p.z, p.hx, p.hz) > 0.5 * 0.5) {
    o.tx = p.hx;
    o.tz = p.hz;
    o.spd = 1.3;
    o.mode = 'walk';
    return o;
  }
  // hanging about: facing in, talking, on the phone now and then; watching you when you come near
  if (s.warn > 0 && pd < 16) o.faceH = Math.atan2(me.x - p.x, me.z - p.z);
  else {
    o.faceH = Math.atan2(s.x - p.x, s.z - p.z);
    if ((p.actT -= dt) <= 0) {
      p.actT = rand(4, 11);
      p.act = W_hash(p.seed, p.t) < 0.2 ? 'phone' : W_hash(p.t, p.seed) < 0.75 ? 'chat' : null;
    }
    o.pose = p.act;
  }
  return o;
}
// quicker on the trigger than an officer and wilder with it
function GANG_fire(p, pd, me, dt) {
  if (p.fireT === undefined) p.fireT = rand(0.5, 1.2); // a moment to draw and point it
  p.fireT -= dt;
  if (p.fireT > 0 || !p.gun || Math.abs(wrapA(Math.atan2(me.x - p.x, me.z - p.z) - p.h)) > 0.35) return;
  p.fireT = p.boss ? rand(0.16, 0.5) : rand(0.6, 1.4);
  p.gun.updateWorldMatrix(true, false);
  COP_v.set(0, ...WPN_MUZZLE.pistol).applyMatrix4(p.gun.matrixWorld);
  RCL_other(p, p.gun, p.y);
  COP_shoot(
    COP_v.x,
    COP_v.y,
    COP_v.z,
    COP_chance(pd, 0.2 * (p.spot.aim || 1)),
    6,
    p.spot.who === 'Guard' ? 'Shot by the guards' : 'Shot by the Dock Vipers',
  );
  WPN_alarm(null, p.x, p.z, true);
}
function GANG_remove(p) {
  const i = PEDS.indexOf(p);
  if (i >= 0) removePed(i);
  p.gone = true;
}
function GANG_update(dt) {
  if (STATE !== 'play') return;
  if (!GANG.spots) GANG.spots = GANG_spots();
  GANG.sayT -= dt;
  for (let i = GANG.list.length - 1; i >= 0; i--) {
    const p = GANG.list[i];
    if (!p.gone) continue;
    GANG.list.splice(i, 1);
    const m = p.spot.members;
    if (m.includes(p)) m.splice(m.indexOf(p), 1);
  }
  const me = playerXYZ(),
    B = GANG.box;
  if (!GANG.list.length && !(me.x > B.x0 && me.x < B.x1 && me.z > B.z0 && me.z < B.z1)) return;
  let spawned = false,
    alive = 0; // (the fallen lie where they are till you go: they do not hold a corner's refill back)
  for (const p of GANG.list) if (!p.dead) alive++;
  for (const s of GANG.spots) {
    const d = Math.hypot(me.x - s.x, me.z - s.z);
    if (s.hostile > 0) {
      // at it while any of them can see you, or you are close; out of sight and away they let it go
      const seen = s.members.some((p) => !p.dead && p.los);
      if (PL.state === 'dead' || PL.indoor) s.hostile = 0;
      else if (seen && d < 110) s.hostile = Math.max(s.hostile, 10);
      else s.hostile -= dt;
      if (s.hostile <= 0) {
        s.hostile = 0;
        s.warn = 0;
        s.said = false;
      }
    } else if (s.members.length && !s.mine) {
      // shots fired near them, a gun on one of them, or standing about among them
      if (WPN.sinceShot < 0.2 && d < 45 && PL.state === 'foot') GANG_rile(s);
      else if (d < 32 && GANG_aimedAt(s)) GANG_rile(s);
      else if (PL.state === 'foot' && !PL.indoor && d < 6.5 && !s.ms) {
        s.warn += dt;
        if (s.warn > 0.8 && !s.said) {
          s.said = true;
          GANG.sayT = 0;
          GANG_say(s, 'warn');
        }
        if (s.warn > 9) GANG_rile(s);
      } else {
        s.warn = Math.max(0, s.warn - dt * 0.5);
        if (!s.warn) s.said = false;
      }
    }
    // the corner clears once you are far off and it has calmed down; it fills while you are on your way (never
    // in plain view close by; the fallen stay down until you have been away)
    if (d > 230 && !s.hostile) {
      for (const p of s.members) GANG_remove(p);
      s.members.length = 0;
      s.filled = false;
      s.warDone = false;
      if (s.car) s.gone = true; // (a car crew's spot: they were all it had)
    } else if (
      !s.car &&
      !s.filled &&
      !(MS.cur && MS.cur.fight) && // (a story mission has its own: story.js)
      !spawned &&
      d < 170 &&
      !s.hostile &&
      alive < Math.round(Q().peds * 0.6) && // (as many as half the street's crowd again, at most)
      (GANG.spawnT -= dt) <= 0
    ) {
      if (d < 70 && TR_inView(s.x, s.z, 0.3)) continue;
      GANG.spawnT = 0.08;
      GANG_spawn(s, s.members.length);
      spawned = true;
      if (s.members.length >= s.n) s.filled = true;
    }
  }
  if (GANG.spots.some((s) => s.gone)) GANG.spots = GANG.spots.filter((s) => !s.gone);
}

/* ---- turf wars: wipe out a Dock Vipers corner and they come back for it, three waves of them on foot from the
   blocks round about (and their car, as it comes to any corner at war). Hold the corner through all three and it is
   yours: a crew of your own in purple hangs about on it from then on, it pays $250 a day, and the Vipers never
   take it back. Walk away from it, die or start a job and the war is lost (the corner fills with Vipers again) ---- */
const TURF = { war: null, S: null, day: 0, greetT: 0, fallen: [] };
const TURF_PURPLE = [0x6b2fa8, 0x7d3cc4, 0x5a2590, 0x8e4fd1];
const TURF_WAVES = () => (Q().env ? [4, 5, 6] : [3, 4, 5]);
const TURF_key = (s) => (Math.round(s.x) + 5000) * 10000 + (Math.round(s.z) + 5000);
const TURF_CREW = [
  'Boss! All quiet on the corner.',
  'No Vipers round here since you showed up.',
  'Business is good, boss.',
  'We got this corner. Go do your thing.',
];
// somewhere for a wave to come from: a block corner on the pavement 35 to 75 m off, out of sight if it can be
function TURF_from(s, used) {
  let best = null,
    bs = -1e9;
  for (const b of PED_BLOCKS)
    for (const [x, z] of [
      [b.x0, b.z0],
      [b.x1, b.z0],
      [b.x0, b.z1],
      [b.x1, b.z1],
    ]) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < 35 || d > 75 || used.some((u) => Math.hypot(u.x - x, u.z - z) < 20)) continue;
      const sc = (TR_inView(x, z, 0.3) ? 0 : 100) + W_hash(x * 0.37 + TURF.war.wave, z * 0.29) * 10;
      if (sc > bs) {
        bs = sc;
        best = { x, z };
      }
    }
  return best;
}
function TURF_alive(w) {
  return w.list.filter((p) => !p.dead && !p.gone && PEDS.includes(p)).length;
}
function TURF_obj() {
  const w = TURF.war;
  MS_obj(
    w.away > 0
      ? `Get back to the corner! ${Math.ceil(10 - w.away)}`
      : w.left > 0
        ? `Turf war: wave ${w.wave}/3. ${w.left} Viper${w.left > 1 ? 's' : ''} left`
        : `Turf war: hold the corner. Wave ${w.wave + 1}/3 is coming`,
  );
}
function TURF_end(won) {
  const w = TURF.war,
    s = w.s;
  TURF.war = null;
  MS_obj('');
  if (!won) {
    if (PL.state !== 'dead') bigMessage('TURF WAR LOST', 'The Vipers kept their corner', 2600);
    return;
  }
  s.mine = true;
  s.hostile = 0;
  s.warn = 0;
  s.said = false;
  if (!S.turf.includes(TURF_key(s))) S.turf.push(TURF_key(s));
  // the fallen lie where they are until you have gone; your crew moves in
  for (const p of s.members) TURF.fallen.push(p);
  s.members.length = 0;
  s.filled = false;
  s.n = 3;
  const pay = 3000;
  earn(pay, 'Turf war');
  sfx('cash');
  bigMessage('TURF TAKEN', `${money(pay)}. The corner pays ${money(250)} a day`, 3200);
  subtitle('Your crew', "This corner's ours now, boss. We'll hold it.", 3.5);
  writeSave();
}
function TURF_update(dt) {
  if (STATE !== 'play' || !GANG.spots) return;
  // a save loaded or a new game: which corners are yours
  if (TURF.S !== S) {
    TURF.S = S;
    TURF.day = S.day;
    if (TURF.war) TURF.war = null;
    for (const s of GANG.spots) {
      const mine = S.turf.includes(TURF_key(s));
      if (!!s.mine === mine) continue;
      s.mine = mine;
      for (const p of s.members) GANG_remove(p);
      s.members.length = 0;
      s.filled = false;
      s.hostile = 0;
    }
  }
  // a day's take from every corner you hold
  if (S.day !== TURF.day) {
    const n = S.turf.length,
      days = Math.max(0, S.day - TURF.day);
    TURF.day = S.day;
    if (n && days) {
      earn(250 * n * days, 'Turf');
      toast(`Your ${n > 1 ? n + ' corners' : 'corner'} paid ${money(250 * n * days)}`, 3000);
    }
  }
  const me = playerXYZ();
  if (TURF.fallen.length && TURF.fallen.every((p) => p.gone || Math.hypot(p.x - me.x, p.z - me.z) > 230)) {
    for (const p of TURF.fallen) if (!p.gone) GANG_remove(p);
    TURF.fallen.length = 0;
  }
  // your crew say hello when you walk up
  if ((TURF.greetT -= dt) <= 0 && PL.state === 'foot' && !TURF.war)
    for (const s of GANG.spots)
      if (s.mine && s.members.some((p) => !p.dead) && Math.hypot(me.x - s.x, me.z - s.z) < 7) {
        subtitle('Your crew', pick(TURF_CREW), 2.6);
        TURF.greetT = 45;
        break;
      }
  const w = TURF.war;
  if (!w) {
    // a corner wiped out by you, with nothing else on: the war starts
    if (MS.cur || VIG.on || TAXI.on || PARA.on || FDJ.on || PL.state === 'dead' || PL.indoor) return;
    for (const s of GANG.spots) {
      if (s.mine || s.car || !s.filled || !s.members.length || s.warDone) continue;
      if (Math.hypot(me.x - s.x, me.z - s.z) > 80 || !s.members.every((p) => p.dead)) continue;
      s.warDone = true; // (once a fill: lose, and it has to fill again before another)
      TURF.war = { s, wave: 0, t: 4.5, left: 0, list: [], q: 0, from: [], away: 0, spawnT: 0 };
      bigMessage('TURF WAR', 'The Vipers want their corner back. Hold it', 3000);
      say('Dock Viper', 'You hit our corner?! Everybody, get down there!', 3);
      TURF_obj();
      return;
    }
    return;
  }
  const s = w.s;
  if (MS.cur || PL.state === 'dead') return TURF_end(false);
  s.hostile = Math.max(s.hostile, 20);
  // stay close: 10 seconds to get back when you wander off
  const d = Math.hypot(me.x - s.x, me.z - s.z);
  if (d > 95 || PL.indoor) {
    w.away += dt;
    if (w.away >= 10) return TURF_end(false);
    TURF_obj();
  } else if (w.away) {
    w.away = 0;
    TURF_obj();
  }
  // the next wave lines up, then comes in from two directions, a few at a time
  if (w.q > 0) {
    if ((w.spawnT -= dt) <= 0) {
      w.spawnT = 0.18;
      const f = w.from[w.q % w.from.length];
      GANG_spawn(s, s.members.length);
      const p = s.members[s.members.length - 1],
        a = W_hash(w.q * 1.7, w.wave) * 6.283,
        x = f.x + Math.cos(a) * 1.2,
        z = f.z + Math.sin(a) * 1.2;
      p.x = x;
      p.z = z;
      p.y = groundAt(x, z);
      p.P.root.position.set(x, p.y, z);
      p.h = Math.atan2(s.x - x, s.z - z);
      p.lkx = me.x;
      p.lkz = me.z;
      w.list.push(p);
      w.q--;
    }
  } else if (w.left > 0 || w.list.length) {
    // it is a war: they know roughly where you are, so none of them hangs back behind a wall
    if ((w.seekT = (w.seekT || 0) - dt) <= 0) {
      w.seekT = 3;
      for (const p of w.list)
        if (!p.dead && !p.los) {
          p.lkx = me.x;
          p.lkz = me.z;
        }
    }
    const n = TURF_alive(w);
    if (n !== w.left) {
      w.left = n;
      if (!n) {
        w.list.length = 0;
        if (w.wave >= 3) return TURF_end(true);
        w.t = 6;
        bigMessage(`WAVE ${w.wave} DOWN`, 'More are on the way', 1800);
      }
      TURF_obj();
    }
  } else if ((w.t -= dt) <= 0) {
    w.wave++;
    w.from = [];
    for (let k = 0; k < 2; k++) {
      const f = TURF_from(s, w.from);
      if (f) w.from.push(f);
    }
    if (!w.from.length) w.from.push({ x: s.x + 50, z: s.z });
    w.q = w.left = TURF_WAVES()[w.wave - 1];
    w.spawnT = 0;
    if (w.wave > 1) say('Dock Viper', pick(['Take it back!', 'There! Get them!', 'Vipers, move!']), 2.4);
    TURF_obj();
  }
}

/* ---- street muggings: now and then, out in the city, someone is held up on the pavement in front of you. A man
   on foot closes in behind a passer-by and pulls a gun on them (hands up, shaking); after a moment he grabs the
   wallet and runs, and they scream for help. Run him down: knocked over or worse is no crime while he is on the
   run, and the wallet drops where he falls (what was in it, and the reward on top). Leave it, and he is gone ---- */
const MUG = { next: 75, p: null, v: null, ph: '', t: 0, cash: 0, mark: null };
const MUG_O = { tx: undefined, tz: undefined, spd: 0, mode: 'idle', faceH: null, pose: null };
// out for a walk or standing about, and none of the city's own (an officer, a soldier, the crew, a medic, a
// suspect)
function MUG_civ(q) {
  return (
    (q.state === 'walk' || q.state === 'idle') &&
    !q.cop &&
    !q.gang &&
    !q.soldier &&
    !q.medic &&
    !q.vig &&
    !q.mug &&
    !q.dead &&
    q.P
  );
}
function MUG_start() {
  const me = playerXYZ();
  if (!inCity(me.x, me.z)) return false;
  // the victim: in front of you, near enough to see it happen
  let v = null,
    bd = 1e9;
  for (const q of PEDS) {
    if (!MUG_civ(q)) continue;
    const d = Math.hypot(q.x - me.x, q.z - me.z);
    if (d < 15 || d > 70 || d > bd || !TR_inView(q.x, q.z, 0.1)) continue;
    bd = d;
    v = q;
  }
  if (!v) return false;
  // the mugger: a man already out walking near them (no one appears from nowhere)
  let m = null;
  bd = 1e9;
  for (const q of PEDS) {
    if (q === v || !MUG_civ(q) || (q.P.look && q.P.look.body === 'f')) continue;
    const d = Math.hypot(q.x - v.x, q.z - v.z);
    if (d < 5 || d > 22 || d > bd) continue;
    bd = d;
    m = q;
  }
  if (!m) return false;
  MUG.p = m;
  MUG.v = v;
  MUG.ph = 'close';
  MUG.t = 0;
  m.mug = 'mugger';
  m.state = 'mug';
  m.t = 0;
  return true;
}
function MUG_think(p, dt) {
  const o = MUG_O,
    v = MUG.v,
    m = MUG.p;
  o.tx = o.tz = undefined;
  o.spd = 0;
  o.mode = 'idle';
  o.faceH = null;
  o.pose = null;
  if (p.mug === 'victim') {
    // held up: hands up and shaking, facing the gun
    if (m) o.faceH = Math.atan2(m.x - p.x, m.z - p.z);
    o.mode = 'hands';
  } else if (MUG.ph === 'close' && v) {
    // up behind them: a jog to close the gap, then a quick walk for the last few steps
    const far = Math.hypot(v.x - p.x, v.z - p.z) > 6;
    o.tx = v.x - Math.sin(v.h) * 0.9;
    o.tz = v.z - Math.cos(v.h) * 0.9;
    o.spd = far ? 3.6 : 2.4;
    o.mode = far ? 'run' : 'walk';
  } else if (MUG.ph === 'hold' && v) {
    o.faceH = Math.atan2(v.x - p.x, v.z - p.z);
    o.pose = 'aimgun';
    p.aimP = -0.15;
  } else if (MUG.ph === 'run') {
    o.tx = p.rx;
    o.tz = p.rz;
    o.spd = 5.3;
    o.mode = 'run';
  }
  return o;
}
function MUG_update(dt) {
  if (STATE !== 'play') return;
  const m = MUG.p,
    v = MUG.v;
  if (!m) {
    if ((MUG.next -= dt) > 0) return;
    MUG.next = 15; // (nobody suitable about: look again shortly)
    if (PL.indoor || MS.cur || WANTED.level > 0 || (PL.veh && PL.veh.speed > 10)) return;
    if (MUG_start()) MUG.next = rand(90, 170);
    return;
  }
  MUG.t += dt;
  const me = playerXYZ(),
    pd = Math.hypot(m.x - me.x, m.z - me.z),
    lost = (q) => !PEDS.includes(q) || q.dead || q.state === 'knocked';
  if (MUG.ph === 'close') {
    // anything that startles him (a shot, a scuffle) and he thinks better of it
    if (lost(m) || lost(v) || m.state !== 'mug' || MUG.t > 25 || pd > 120) return MUG_end();
    if (Math.hypot(m.x - v.x, m.z - v.z) < 1.4) {
      MUG.ph = 'hold';
      MUG.t = 0;
      m.mugRun = true;
      COP_gun(m, true);
      v.mug = 'victim';
      v.state = 'mug';
      v.t = 0;
      PED_voice(v, 'gasp');
    }
    return;
  }
  if (lost(m)) return MUG_down(m);
  if (MUG.ph === 'hold') {
    // the wallet handed over (or he is startled into it): off he goes, away from you
    if (MUG.t > 2.6 || m.state !== 'mug' || lost(v)) {
      MUG.ph = 'run';
      MUG.t = 0;
      const a = Math.atan2(m.x - me.x, m.z - me.z) + rand(-0.6, 0.6);
      m.rx = m.x + Math.sin(a) * 170;
      m.rz = m.z + Math.cos(a) * 170;
      m.state = 'mug';
      COP_gun(m, false);
      MUG.cash = randi(8, 30) * 5;
      if (!lost(v)) {
        PED_voice(v, 'scream');
        if (pd < 70)
          subtitle(
            'Passer-by',
            pick(['Help! He took my wallet!', 'Stop him! Thief!', 'Somebody stop him!']),
            3,
          );
        v.mug = null;
        v.state = 'cower';
        v.cowerT = 5;
        v.thx = m.x;
        v.thz = m.z;
        v.t = 0;
      }
      MUG.mark = makeMarker(0xff2a2a, 0.45, 1.1);
    }
    return;
  }
  // on the run: back up and running after a stumble or a flinch, gone once well clear of you
  if (m.state !== 'mug' && m.state !== 'getup') {
    m.state = 'mug';
    m.t = 0;
  }
  if (pd > 140 || MUG.t > 45) return MUG_end();
  if (MUG.mark) {
    MUG.mark.position.set(m.x, (m.y || 0) + 2.2, m.z);
    animMarker(MUG.mark, T);
  }
}
// he is down: the wallet drops where he fell, with the reward on top of what was in it
function MUG_down(m) {
  if (MUG.ph !== 'close') {
    const n = (MUG.cash || 60) + 100,
      c = {
        kind: 'cash',
        n,
        x: m.x + 0.6,
        z: m.z + 0.3,
        y: 0,
        mesh: null,
        ring: null,
        away: 0,
        temp: true,
        life: PICK_DROP_LIFE,
      };
    c.y = groundAt(c.x, c.z, (m.y || 0) + 1);
    PICK.list.push(c);
    toast('Mugger down. Pick up the wallet.', 2200);
  }
  MUG_end();
}
function MUG_end() {
  const m = MUG.p,
    v = MUG.v;
  if (m) {
    m.mug = null;
    m.mugRun = false;
    COP_gun(m, false);
    if (m.state === 'mug') {
      m.state = 'flee';
      m.t = 0;
    }
  }
  if (v && v.mug) {
    v.mug = null;
    if (v.state === 'mug') {
      v.state = 'flee';
      v.t = 0;
    }
  }
  if (MUG.mark) MS_dispose(MUG.mark);
  MUG.mark = null;
  MUG.p = MUG.v = null;
  MUG.ph = '';
}

/* ---- the crew's wheels: when the Dock Vipers are up in arms and you are getting away (driving off, or out of
   their sight down the street), they send a car after you. A dark teal saloon or a muscle car with two of them in
   it comes looking for you, chases you through the streets the way the police do (on what they can see of you),
   and the one in the passenger seat leans out of the window and shoots. Stop near it on foot and they get out and
   come at you; wreck it, or get well away from it for long enough, and that is the end of it ---- */
const GC = { v: null, s: null, cool: 15, lostT: 0, found: false, fireT: 1.5, burst: 0 };
const GC_CARS = ['stallion', 'venturo', 'coaster'];
const GC_P = new V3();
function GC_update(dt) {
  if (STATE !== 'play') return;
  const v = GC.v;
  if (!v) {
    if ((GC.cool -= dt) > 0 || !GANG.spots || PL.indoor || MS.cur || PL.state === 'dead') return;
    const me = playerXYZ();
    let s = null;
    for (const q of GANG.spots)
      if (q.hostile > 0 && !q.car && Math.hypot(me.x - q.x, me.z - q.z) < 260) s = q;
    if (!s || (!PL.veh && Math.hypot(me.x - s.x, me.z - s.z) < 45)) return;
    GC.cool = 4; // (no road clear to come from just now: try again shortly)
    GC_spawn(s, me);
    return;
  }
  const A = v.ai,
    me = playerXYZ(),
    d = Math.hypot(me.x - v.pos.x, me.z - v.pos.z);
  if (!VEHICLES.includes(v) || v.dead || v.driver !== 'ai' || A.mode !== 'crew') {
    // wrecked, or the car taken off them (the passenger gets out and has a go at you)
    if (VEHICLES.includes(v) && !v.dead && v.driver !== 'ai' && v.pass) GC_out(v, true);
    if (v.pass) GC_pass(v);
    if (v.ai && v.ai.mode === 'crew') v.ai.mode = 'traffic'; // (no longer theirs: no teal blip on the map)
    return GC_end(rand(60, 110));
  }
  // what the crew can see of you, a few times a second
  if ((GC.seeT = (GC.seeT || 0) - dt) <= 0) {
    GC.seeT = 0.3;
    A.seen =
      d < 95 &&
      PL.state !== 'dead' &&
      !PL.indoor &&
      segBlock(v.pos.x, v.pos.y + 1.3, v.pos.z, me.x, me.y + 1.2, me.z) >= 1 &&
      !SMK_blocks(v.pos.x, v.pos.y + 1.3, v.pos.z, me.x, me.y + 1.2, me.z);
  }
  if (A.seen) {
    A.lkx = me.x;
    A.lkz = me.z;
    GC.lostT = 0;
    GC.found = true;
  } else GC.lostT += dt;
  // given up: you got away, went indoors or went down. (The clock ran from the moment the car set out, before
  // they had ever seen you: from 200 m off with corners to take it gave up on the way, short of you, and the
  // drive-by hardly ever came. Lost once found, it is 28 s; never found at all, 75)
  if (GC.lostT > (GC.found ? 28 : 75) || d > 330 || PL.indoor || PL.state === 'dead') {
    TR_copLeave(v);
    return GC_end(rand(70, 130));
  }
  // the drive-by, in short bursts: the passenger out of their window when you are on the right, the driver one-
  // handed out of theirs when you are on the left (nobody shoots back over their shoulder)
  const b = wrapA(Math.atan2(me.x - v.pos.x, me.z - v.pos.z) - v.h),
    phR = b + Math.PI / 2,
    phL = b - Math.PI / 2,
    can = A.seen && d < 32 && !PL.indoor,
    who = !can
      ? null
      : v.pass && phR > -1.3 && phR < 1.9
        ? v.pass
        : v.rider && phL > -1.9 && phL < 1.3
          ? v.rider
          : null;
  GC_arm(v.pass, who === v.pass ? phR : null, false, me);
  GC_arm(v.rider, who && who === v.rider ? phL : null, true, me);
  if (!who) {
    if (GC.fireT < 0.6) GC.fireT = 0.6; // (a moment to bring it up again)
    return;
  }
  if ((GC.fireT -= dt) <= 0) {
    GC.burst = GC.burst > 0 ? GC.burst - 1 : randi(2, 4);
    GC.fireT = GC.burst > 0 ? 0.17 : rand(1.1, 2);
    who.gcGun.updateWorldMatrix(true, false);
    COP_v.set(0, ...WPN_MUZZLE.pistol).applyMatrix4(who.gcGun.matrixWorld);
    COP_shoot(COP_v.x, COP_v.y, COP_v.z, COP_chance(d * 1.25, 0.2), 6, 'Shot in a drive-by');
    WPN_alarm(null, v.pos.x, v.pos.z, true);
  }
}
// one of them with a pistol out of their window at you (phi: where you are from straight out of that side), or
// back to sitting (the driver's hand back on the wheel)
const GC_DN = new V3(0, -1, 0),
  GC_Q = new THREE.Quaternion();
function GC_arm(P, phi, left, me) {
  if (!P) return;
  const A = left ? P.armL : P.armR;
  if (phi === null) {
    if (!P.gcAim) return;
    P.gcAim = false;
    P.gcGun.visible = false;
    A.g.rotation.copy(P.gcRest.g);
    A.elbow.rotation.copy(P.gcRest.e);
    A.hand[0].quaternion.copy(P.gcRest.h);
    A.hand[0].updateMatrix();
    HAND_curl(A, P.gcRest.c);
    A.keep = 0;
    P.spine.rotation.y = P.spine.rotation.z = 0;
    P.root.position.y = P.gcRest.y;
    return;
  }
  if (!P.gcGun) {
    if (!COP_G.geo) COP_G.geo = GUN_whole('pistol');
    const m = new THREE.Mesh(COP_G.geo, WPN_MAT);
    WPN_inHand(A, m, Math.PI / 2);
    P.gcGun = m;
    P.gcRest = {
      g: A.g.rotation.clone(),
      e: A.elbow.rotation.clone(),
      h: A.hand[0].quaternion.clone(),
      c: A.grip,
      y: P.root.position.y,
    };
  }
  if (!P.gcAim) {
    // off the wheel, the wrist straight and the fingers round the pistol
    A.hand[0].quaternion.identity();
    A.hand[0].updateMatrix();
    A.keep = 0.95;
    HAND_curl(A, 0.95);
  }
  P.gcAim = true;
  P.gcGun.visible = true;
  // sat up off the seat, turned into it a little at the waist and leaning over to the window (further out to
  // shoot forward or back, the shoulder in the window then), the arm straight at you from there
  const sp = clamp(phi, -1.1, 1.1) * 0.3,
    lean = 0.16 + 0.35 * clamp(Math.abs(phi) - 0.5, 0, 1);
  P.root.position.y = P.gcRest.y + 0.14;
  P.spine.rotation.y = sp;
  P.spine.rotation.z = left ? -lean : lean;
  A.elbow.rotation.set(-0.08, 0, 0);
  // (worked out in the shoulder's own frame, so it holds whatever the seat, the lean and the car are doing; the
  // pistol ends up held on its side across a window, as it so often is)
  const par = A.g.parent;
  par.updateWorldMatrix(true, false);
  A.g.getWorldPosition(GC_P);
  GC_P.set(me.x - GC_P.x, me.y + (PL.veh ? 0.9 : 1.1) - GC_P.y, me.z - GC_P.z).normalize();
  GC_P.applyQuaternion(par.getWorldQuaternion(GC_Q).invert());
  A.g.quaternion.setFromUnitVectors(GC_DN, GC_P);
}
// a car out of sight on the roads round you, coming your way
function GC_spawn(s, me) {
  const c = spawnTrafficCar(me.x, me.z, { id: pick(GC_CARS), min: 80, max: 160, mode: 'crew', toward: true });
  if (!c) return;
  const seed = c.uid * 3.7 + 11;
  c.color = W_hash(seed, 1) < 0.5 ? 0x0e5c57 : 0x14211f;
  if (c.paint) c.paint.color.setHex(c.color);
  c.driverLook = GANG_look(seed);
  VH_dropRider(c); // (sat in it already as an ordinary driver)
  const A = c.ai;
  A.crew = true;
  A.cruise = 27;
  A.path = null;
  A.repath = 0;
  A.out = 0;
  A.losT = 0;
  A.los = false;
  A.role = 2; // alongside you when you slow down, on your left: you are on the shooter's side
  A.uidSide = -4.2;
  A.seen = false;
  A.lkx = me.x;
  A.lkz = me.z;
  // the passenger, sat beside the driver
  const P = makePerson(GANG_look(seed + 5));
  P.root.position.set(-c.seat.x, c.seat.y, c.seat.z);
  for (let k = 0; k < 4; k++) animPerson(P, 0.5, 'drive', 0);
  GC_sit(P);
  c.vis.add(P.root);
  CAR_seat(P, c);
  c.pass = P;
  GC.v = c;
  GC.s = s;
  GC.lostT = 0;
  GC.found = false;
  GC.fireT = 1.5;
  GC.burst = 0;
}
// hands in the lap
function GC_sit(P) {
  P.armR.g.rotation.set(-0.55, 0, 0.12);
  P.armR.elbow.rotation.set(-0.9, 0, 0);
  P.armL.g.rotation.set(-0.55, 0, -0.12);
  P.armL.elbow.rotation.set(-0.9, 0, 0);
  P.spine.rotation.y = 0;
}
function GC_pass(v) {
  v.vis.remove(v.pass.root);
  disposePerson(v.pass);
  v.pass = null;
}
function GC_end(cool) {
  GC.v = GC.s = null;
  GC.cool = cool;
}
// out of the car and at you: both of them, or the passenger alone (the car taken off them). They are crew like
// those on a corner, with the car where they got out as theirs
function GC_out(v, passOnly) {
  const s = {
    x: v.pos.x,
    z: v.pos.z,
    n: 2,
    members: [],
    hostile: 30,
    warn: 0,
    said: true,
    filled: true,
    car: true,
  };
  GANG.spots.push(s);
  const rx = Math.cos(v.h),
    rz = -Math.sin(v.h),
    off = (v.def.wid || 1.9) / 2 + 0.6;
  for (const side of passOnly ? [-1] : [1, -1]) {
    // the driver out of the left door, the passenger out of the right
    const x = v.pos.x + rx * off * side + Math.sin(v.h) * 0.3,
      z = v.pos.z + rz * off * side + Math.cos(v.h) * 0.3;
    GANG_spawn(s, s.members.length);
    const p = s.members[s.members.length - 1];
    if (side < 0 && v.pass) {
      // the one who was sat there (the same face)
      PED_GROUP.remove(p.P.root);
      disposePerson(p.P);
      p.P = makePerson(GANG_look(v.uid * 3.7 + 11 + 5));
      PED_GROUP.add(p.P.root);
    } else if (side > 0 && v.driverLook) {
      PED_GROUP.remove(p.P.root);
      disposePerson(p.P);
      p.P = makePerson(v.driverLook);
      PED_GROUP.add(p.P.root);
    }
    p.x = p.hx = x;
    p.z = p.hz = z;
    p.y = groundAt(x, z, v.pos.y + 1);
    p.h = v.h + side * 1.57;
    p.P.root.position.set(p.x, p.y, p.z);
  }
  if (v.pass) GC_pass(v);
  if (passOnly) return;
  v.driver = null;
  v.ctl.thr = 0;
  v.ctl.brk = 1;
  v.ai.mode = 'traffic';
  GC_end(rand(60, 110));
  GANG_say(s, 'mad');
}
