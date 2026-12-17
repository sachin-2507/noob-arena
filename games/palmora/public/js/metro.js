/* Palmora: the Skyline, an elevated people mover round downtown.
   A single-track loop on a concrete guideway over the four streets that box in the city centre, carried on slim
   hammerhead piers standing in the middle of the road (clear of the junctions, where traffic turns across), the
   way a real downtown people mover runs: one way round, a two-car train stopping at two stations with platforms
   and stairs down to the pavement. Built once, the first time it is needed: the whole guideway (deck, beam,
   parapets, rails and every pier) is one vertex-coloured mesh, and the train's two cars are instances of one
   geometry, so it all costs a handful of draw calls */
'use strict';

const MET = {
  built: false,
  pts: null, // the centre line, a point about every metre: x, z, heading, and whether it is on a curve
  y: 8.6, // the top of the deck
  train: null, // { s, v, dwell, cars: [body, glass], at: station index or -1 }
  stations: [],
  root: null,
  sndK: 0,
};
const MET_R = 22.5; // the corners' radius: they start and end at the first pier along each street
const MET_CAR = 11, // a car's length; two of them make a train
  MET_GAP = 0.9,
  MET_BOGIE = 3.9;
const MET_STN = [
  // on the north street (eastbound) and the south street (westbound), mid-block
  { name: 'Civic Center', x: -45, z: -360 },
  { name: 'Palm Market', x: 45, z: 0 },
];
function MET_corners() {
  return [
    [RX[6], RZ[4]],
    [RX[10], RZ[4]],
    [RX[10], RZ[8]],
    [RX[6], RZ[8]],
  ];
}
// the loop's centre line, a point about every metre (straights, then the curve at each corner)
function MET_path() {
  const C = MET_corners(),
    R = MET_R,
    pts = [];
  for (let k = 0; k < 4; k++) {
    const A = C[k],
      B = C[(k + 1) % 4],
      N = C[(k + 2) % 4];
    const ux = Math.sign(B[0] - A[0]),
      uz = Math.sign(B[1] - A[1]),
      vx = Math.sign(N[0] - B[0]),
      vz = Math.sign(N[1] - B[1]);
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) - 2 * R,
      h = Math.atan2(ux, uz);
    for (let s = 0; s < L; s++) pts.push({ x: A[0] + ux * (R + s), z: A[1] + uz * (R + s), h, arc: 0 });
    // round the corner: from the street in to the street out
    const cx = B[0] - ux * R + vx * R,
      cz = B[1] - uz * R + vz * R,
      a0 = Math.atan2(B[0] - ux * R - cx, B[1] - uz * R - cz),
      da = wrapA(Math.atan2(B[0] + vx * R - cx, B[1] + vz * R - cz) - a0),
      sg = Math.sign(da),
      n = Math.round(Math.abs(da) * R);
    for (let i = 0; i < n; i++) {
      const a = a0 + (da * i) / n;
      pts.push({
        x: cx + Math.sin(a) * R,
        z: cz + Math.cos(a) * R,
        h: Math.atan2(sg * Math.cos(a), -sg * Math.sin(a)),
        arc: 1,
      });
    }
  }
  return pts;
}
// the loop's point at (or just behind) distance s along it, wrapping round
function MET_p(s) {
  const N = MET.pts.length;
  return MET.pts[((Math.floor(s) % N) + N) % N];
}
function MET_at(s, o) {
  const P = MET.pts,
    N = P.length;
  s = ((s % N) + N) % N;
  const i = Math.floor(s),
    f = s - i,
    a = P[i],
    b = P[(i + 1) % N];
  o.x = a.x + (b.x - a.x) * f;
  o.z = a.z + (b.z - a.z) * f;
  o.arc = a.arc || b.arc;
  return o;
}
// the nearest point of the loop to (x, z): its index
function MET_near(x, z) {
  let bi = 0,
    bd = 1e18;
  MET.pts.forEach((p, i) => {
    const d = d2(p.x, p.z, x, z);
    if (d < bd) {
      bd = d;
      bi = i;
    }
  });
  return bi;
}

/* ---- the guideway ---- */
const MET_CONC = 0xbab5aa,
  MET_CONC2 = 0xa39e93,
  MET_RAIL = 0x7a756e,
  MET_TEAL = 0x139c98;
// one length of guideway from (x, z) along heading h: deck slab, the beam under it, parapets, the running rails
// and the power rail
function MET_span(B, x, z, h, L) {
  const Y = MET.y,
    c = Math.cos(h),
    s = Math.sin(h),
    off = (dx) => [x + dx * c, z - dx * s];
  VH_box(B, MET_CONC, 3.6, 0.32, L, x, Y - 0.16, z, 0, h, 0);
  VH_box(B, MET_CONC2, 2.2, 1.0, L, x, Y - 0.82, z, 0, h, 0);
  VH_box(B, 0x8f8a80, 2.0, 0.04, L, x, Y + 0.02, z, 0, h, 0); // the track slab between the rails
  for (const sd of [-1, 1]) {
    const [px, pz] = off(sd * 1.71);
    VH_box(B, 0xc4bfb4, 0.18, 0.55, L, px, Y + 0.27, pz, 0, h, 0);
    const [rx, rz] = off(sd * 0.72);
    VH_box(B, MET_RAIL, 0.08, 0.16, L, rx, Y + 0.1, rz, 0, h, 0);
  }
  const [qx, qz] = off(1.28);
  VH_box(B, 0x4e4b46, 0.12, 0.18, L, qx, Y + 0.16, qz, 0, h, 0);
}
// a hammerhead pier in the middle of the road, with a painted crash plinth at its foot
function MET_pier(B, x, z, h) {
  const g = groundAt(x, z),
    capY = MET.y - 1.32 - 0.4;
  VH_box(B, 0xd5cfc2, 1.15, 0.5, 1.15, x, g + 0.25, z, 0, h, 0);
  VH_box(B, 0xe8c21c, 1.17, 0.1, 1.17, x, g + 0.42, z, 0, h, 0);
  VH_cyl(B, MET_CONC2, 0.42, 0.46, capY - 0.4 - g, x, (g + capY - 0.4) / 2, z, 0, 0, 0, 12);
  VH_box(B, MET_CONC, 3.0, 0.8, 1.5, x, capY, z, 0, h, 0);
  addCol({ cx: x, cz: z, r: 0.6, y1: capY + 0.4 });
}
// a station: a platform on the right of the track (the doors open that side), a canopy over it, a railing, and
// a stair down to the pavement along the street
function MET_station(B, st) {
  const i0 = MET_near(st.x, st.z),
    p = MET.pts[i0],
    h = p.h,
    c = Math.cos(h),
    s = Math.sin(h),
    Y = MET.y,
    L = 30;
  st.i = i0;
  st.h = h;
  // the right of the direction of travel, in world terms
  const rx = -c,
    rz = s;
  const at = (side, along) => [p.x + rx * side + Math.sin(h) * along, p.z + rz * side + Math.cos(h) * along];
  let [x, z] = at(3.35, 0);
  VH_box(B, 0xcfcac0, 3.0, 0.3, L, x, Y + 0.85, z, 0, h, 0);
  VH_box(B, MET_CONC2, 2.0, 0.9, L, x, Y + 0.25, z, 0, h, 0);
  [x, z] = at(2.0, 0);
  VH_box(B, 0xf2c91d, 0.3, 0.02, L, x, Y + 1.01, z, 0, h, 0); // the yellow line at the edge
  // canopy on posts, with a teal fascia
  for (const a of [-12, -4, 4, 12]) {
    [x, z] = at(4.55, a);
    VH_box(B, 0x5b6167, 0.14, 2.9, 0.14, x, Y + 2.45, z, 0, h, 0);
  }
  [x, z] = at(3.3, 0);
  VH_box(B, 0xdde1e4, 3.4, 0.12, L - 2, x, Y + 3.95, z, 0, h, 0);
  [x, z] = at(1.62, 0);
  VH_box(B, MET_TEAL, 0.08, 0.35, L - 2, x, Y + 3.85, z, 0, h, 0);
  // station name boards (teal) hanging under the canopy
  for (const a of [-8, 8]) {
    [x, z] = at(3.3, a);
    VH_box(B, MET_TEAL, 0.08, 0.45, 2.6, x, Y + 3.45, z, 0, h, 0);
  }
  // railing along the back of the platform
  [x, z] = at(4.82, 0);
  VH_box(B, 0x6b7176, 0.06, 0.06, L, x, Y + 2.05, z, 0, h, 0);
  VH_box(B, 0x6b7176, 0.04, 0.04, L, x, Y + 1.55, z, 0, h, 0);
  // the stair: a short bridge from the back of the platform out over the kerb lane, then flights down along the
  // pavement to street level at the back of the platform's run
  const top = Y + 1.0,
    run = 15,
    sx = 8.9,
    steps = Math.round(top / 0.3),
    tread = run / steps;
  [x, z] = at((4.85 + sx + 0.75) / 2, L / 2 - 1.5);
  VH_box(B, 0xcfcac0, sx + 0.75 - 4.85, 0.25, 2.2, x, top - 0.125, z, 0, h, 0);
  for (let k = 0; k < steps; k++) {
    const yk = top - (k + 1) * (top / steps);
    [x, z] = at(sx, L / 2 - 2.6 - k * tread);
    VH_box(B, 0xc9c4b9, 1.5, 0.3, tread + 0.02, x, yk + 0.15, z, 0, h, 0);
  }
  // the stringers under the flight, and the handrails over them (from the top of the flight to its foot)
  const a0 = L / 2 - 2.6,
    a1 = a0 - run;
  for (const sd of [-0.8, 0.8]) {
    const [tx, tz] = at(sx + sd, a0),
      [bx, bz] = at(sx + sd, a1);
    VH_tube(B, 0x5b6167, 0.09, [tx, top - 0.2, tz], [bx, 0, bz]);
    VH_tube(B, 0x6b7176, 0.03, [tx, top + 0.95, tz], [bx, 0.95, bz]);
  }
  // the foot of the stair: where you go up (the ride is offered here)
  [x, z] = at(sx, L / 2 - 2.6 - run - 1.4);
  st.foot = { x, z };
  // nobody walks through the low end of the flight (further up there is headroom under it)
  // (two circles to 3 m left the underside at 1.8 m there, and a pinch between them: heads went through the
  // flight. It clears 2.1 m at 3.5 m from the foot, so six overlapping ones to there)
  for (const d of [0.5, 1.1, 1.7, 2.3, 2.9, 3.45]) {
    [x, z] = at(sx, a1 + d);
    addCol({ cx: x, cz: z, r: 0.85, y1: 2.2 });
  }
}

/* ---- the train: two double-ended cars, white with Palmora's teal and coral stripes, big windows ---- */
function MET_carGeo(low) {
  const Bb = VH_geo(),
    Bg = low ? Bb : VH_geo(),
    BODY = 0xe6eaed,
    GL = low ? 0x24323b : 0xffffff;
  // running gear
  for (const z of [-MET_BOGIE, MET_BOGIE]) {
    VH_box(Bb, 0x2b2d30, 2.0, 0.42, 2.6, 0, 0.42, z);
    for (const dz of [-0.85, 0.85])
      for (const sx of [-0.72, 0.72])
        VH_cyl(Bb, 0x1c1d1f, 0.31, 0.31, 0.12, sx, 0.31, z + dz, 0, 0, Math.PI / 2, 10);
  }
  VH_box(Bb, 0x3a3d41, 2.5, 0.45, 10.2, 0, 0.85, 0);
  // the body: lower panels, the stripes, the window band and the roof
  VH_box(Bb, BODY, 2.7, 1.1, MET_CAR, 0, 1.6, 0);
  VH_box(Bb, MET_TEAL, 2.72, 0.2, MET_CAR + 0.02, 0, 1.82, 0);
  VH_box(Bb, 0xff6f59, 2.72, 0.06, MET_CAR + 0.02, 0, 1.66, 0);
  VH_box(Bg, GL, 2.66, 1.0, 10.4, 0, 2.65, 0);
  for (const z of [-5.2, -3.15, -1.65, 0, 1.65, 3.15, 5.2]) VH_box(Bb, BODY, 2.7, 1.0, 0.14, 0, 2.65, z);
  // doors: two a side, a little proud, with the seam down the middle
  for (const z of [-2.4, 2.4]) {
    VH_box(Bb, 0xd2d8dc, 2.74, 1.1, 1.4, 0, 1.6, z);
    VH_box(Bb, 0x5b6167, 2.75, 2.05, 0.04, 0, 2.1, z);
  }
  VH_box(Bb, BODY, 2.6, 0.3, 10.9, 0, 3.3, 0);
  VH_box(Bb, 0xdfe3e6, 2.2, 0.14, 10.6, 0, 3.52, 0);
  for (const z of [-2.9, 2.9]) VH_box(Bb, 0xc9ced2, 1.6, 0.34, 2.4, 0, 3.75, z);
  // both ends: the end wall, the windscreen, headlamps, tail lamps and the destination board
  for (const e of [-1, 1]) {
    VH_box(Bb, BODY, 2.7, 1.0, 0.3, 0, 2.65, e * 5.35);
    VH_box(Bg, GL, 2.2, 0.85, 0.06, 0, 2.62, e * 5.52);
    VH_box(Bg, low ? 0xfff4d6 : 0xffffff, 1.2, 0.2, 0.06, 0, 3.12, e * 5.52);
    for (const sx of [-0.85, 0.85]) {
      VH_box(Bg, low ? 0xfff4d6 : 0xffffff, 0.34, 0.14, 0.05, sx, 1.35, e * 5.53);
      VH_box(Bb, 0xc0151a, 0.16, 0.12, 0.05, sx * 1.12, 1.62, e * 5.53);
    }
  }
  return { body: VH_build(Bb), glass: low ? null : VH_build(Bg) };
}
function MET_buildTrain() {
  const low = !Q().env,
    G = MET_carGeo(low);
  const body = new THREE.InstancedMesh(
    G.body,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.22 }),
    2,
  );
  body.castShadow = Q().shadows;
  body.frustumCulled = false; // (the instances move; it is hidden by hand when far off)
  MET.root.add(body);
  let glass = null;
  if (G.glass) {
    // the windows: dark glass by day, lit warm from inside at night
    glass = new THREE.InstancedMesh(
      G.glass,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: 0x1e2a33,
        roughness: 0.12,
        metalness: 0.55,
        emissive: 0xffd9a0,
        emissiveIntensity: 0,
      }),
      2,
    );
    glass.frustumCulled = false;
    MET.root.add(glass);
  }
  MET.train = { s: MET.stations[0].i - 40, v: 0, dwell: 0, body, glass, near: 1e9 };
}

function MET_build() {
  MET.built = true;
  MET.pts = MET_path();
  MET.root = new THREE.Group();
  scene.add(MET.root);
  const B = VH_geo();
  // the straights, each one length; the curves in short lengths that overlap a little
  const C = MET_corners();
  for (let k = 0; k < 4; k++) {
    const A = C[k],
      Bc = C[(k + 1) % 4],
      ux = Math.sign(Bc[0] - A[0]),
      uz = Math.sign(Bc[1] - A[1]),
      L = Math.hypot(Bc[0] - A[0], Bc[1] - A[1]) - 2 * MET_R;
    MET_span(B, (A[0] + Bc[0]) / 2, (A[1] + Bc[1]) / 2, Math.atan2(ux, uz), L);
    // deck colliders (what flies into it hits it; what drives under it does not)
    const x0 = Math.min(A[0], Bc[0]) + (ux ? MET_R : -1.8),
      x1 = Math.max(A[0], Bc[0]) - (ux ? MET_R : -1.8),
      z0 = Math.min(A[1], Bc[1]) + (uz ? MET_R : -1.8),
      z1 = Math.max(A[1], Bc[1]) - (uz ? MET_R : -1.8);
    addCol({ x0, x1, z0, z1, y0: MET.y - 1.4, y1: MET.y + 0.6, noCam: true });
    // piers every quarter block, none at a junction (traffic turns across there)
    for (let m = 1; m < 16; m++) {
      if (m % 4 === 0) continue;
      MET_pier(B, A[0] + ux * m * 22.5, A[1] + uz * m * 22.5, Math.atan2(ux, uz));
    }
  }
  // each curve from its first point, in lengths of three, the last one ending at the straight beyond it
  const P = MET.pts,
    N = P.length;
  for (let i = 0; i < N; i++) {
    if (!P[i].arc || P[(i + N - 1) % N].arc) continue;
    let j = i;
    while (P[j % N].arc) {
      const a = P[j % N],
        k = Math.min(
          3,
          (() => {
            let n = 0;
            while (n < 3 && P[(j + n + 1) % N].arc) n++;
            return n + 1;
          })(),
        ),
        b = P[(j + k) % N];
      MET_span(
        B,
        (a.x + b.x) / 2,
        (a.z + b.z) / 2,
        Math.atan2(b.x - a.x, b.z - a.z),
        Math.hypot(b.x - a.x, b.z - a.z) + 0.35,
      );
      addCol({ cx: a.x, cz: a.z, r: 1.8, y0: MET.y - 1.4, y1: MET.y + 0.6, noCam: true });
      j += k;
    }
  }
  MET.stations = MET_STN.map((s) => Object.assign({}, s));
  for (const st of MET.stations) MET_station(B, st);
  const mesh = new THREE.Mesh(
    VH_build(B),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }),
  );
  mesh.castShadow = mesh.receiveShadow = Q().shadows;
  MET.root.add(mesh);
  MET.mesh = mesh;
  MET_buildTrain();
}

/* ---- running it: 16 m/s on the straights, 8 round the corners, easing in and out; a stop at each station with
   the doors open for a while ---- */
const MET_M = new THREE.Matrix4(),
  MET_Q = new THREE.Quaternion(),
  MET_E = new THREE.Euler(),
  MET_V = new THREE.Vector3(),
  MET_S = new THREE.Vector3(1, 1, 1),
  MET_F = { x: 0, z: 0, arc: 0 },
  MET_B = { x: 0, z: 0, arc: 0 };
function MET_update(dt) {
  if (!MET.built && !LAZY_run(MET_build)) return;
  const T = MET.train,
    N = MET.pts.length;
  if (T.dwell > 0) {
    T.dwell -= dt;
    T.v = 0;
  } else {
    // what is coming: the next curve and the next stop, within braking reach
    let want = 16;
    const head = T.s + MET_CAR + MET_GAP / 2; // the front of the train
    for (let d = 0; d < 130; d += 2) {
      const p = MET_p(head + d);
      if (p.arc) {
        want = Math.min(want, Math.sqrt(8 * 8 + 2 * 1.0 * d));
        break;
      }
    }
    if (MET_p(head).arc || MET_p(T.s - MET_CAR).arc) want = Math.min(want, 8);
    T.at = -1;
    for (const [k, st] of MET.stations.entries()) {
      const d = (((st.i - T.s) % N) + N) % N;
      if (d < 140) {
        want = Math.min(want, Math.sqrt(2 * 1.0 * Math.max(0, d)) + 0.3);
        if (d < 0.4) {
          T.dwell = 12;
          T.s = st.i + 0.5;
          T.at = k;
        }
      }
    }
    T.v += clamp(want - T.v, -1.3 * dt, 0.9 * dt);
    T.s = (T.s + T.v * dt) % N;
  }
  // the cars: each one sits between its two bogies on the curve
  const cam = camera.position;
  let near = 1e9;
  for (let k = 0; k < 2; k++) {
    const c = T.s + (k === 0 ? MET_CAR / 2 + MET_GAP / 2 : -(MET_CAR / 2 + MET_GAP / 2));
    MET_at(c + MET_BOGIE, MET_F);
    MET_at(c - MET_BOGIE, MET_B);
    const x = (MET_F.x + MET_B.x) / 2,
      z = (MET_F.z + MET_B.z) / 2,
      h = Math.atan2(MET_F.x - MET_B.x, MET_F.z - MET_B.z);
    near = Math.min(near, Math.hypot(x - cam.x, z - cam.z));
    MET_M.compose(MET_V.set(x, MET.y + 0.18, z), MET_Q.setFromEuler(MET_E.set(0, h, 0)), MET_S);
    T.body.setMatrixAt(k, MET_M);
    if (T.glass) T.glass.setMatrixAt(k, MET_M);
  }
  T.near = near;
  const show = near < Q().far * 0.75;
  T.body.visible = show;
  T.body.instanceMatrix.needsUpdate = true;
  if (T.glass) {
    T.glass.visible = show;
    T.glass.instanceMatrix.needsUpdate = true;
    T.glass.material.emissiveIntensity = NIGHTF * 0.6;
  }
  // the sound of it going over: a deep rumble and the hiss of the wheels, louder round the curves
  const me = playerXYZ(),
    dme = Math.hypot(me.x - MET_at(T.s, MET_F).x, me.z - MET_F.z, me.y - MET.y),
    fall = clamp(1 - dme / 150, 0, 1) ** 2,
    run = clamp(T.v / 16, 0, 1);
  MET.sndK = PL.indoor ? 0 : fall * (0.25 + 0.75 * run) * (T.v > 0.2 ? 1 : 0.15);
  MET.sndArc = MET_F.arc ? 1 : 0;
}
// the way up to the platform: a ride to the other station, the screen dark for the trip
function MET_actions(list) {
  // aboard: the one thing to do is skip the rest of the trip (ahead of anything the train passes over)
  if (MET.ride) {
    if (!MET.ride.leaving)
      list.push({ label: `Skip to ${MET.ride.to.name}`, run: () => MET_off(true), pri: 9 });
    return;
  }
  if (!MET.built || PL.state !== 'foot' || PL.indoor || WANTED.level > 0) return;
  for (const [k, st] of MET.stations.entries()) {
    if (d2(PL.x, PL.z, st.foot.x, st.foot.z) > 3.2 * 3.2) continue;
    const to = MET.stations[(k + 1) % MET.stations.length];
    list.push({ label: `Ride the Skyline to ${to.name} · ${money(3)}`, run: () => MET_ride(k, to), pri: 4 });
  }
}
function MET_ride(k, to) {
  if (S.money < 3) {
    toast('Not enough cash for a ticket.');
    sfx('fail');
    return;
  }
  fadeThen(() => {
    spend(3);
    MET_board(k, to);
  });
}
/* riding it: aboard at one station and round the loop to the other, the train watched from outside (the mouse
   swings the view round it, the camera key pulls it in or out); E skips the rest of the trip. You go round with
   the front car, so the city about it (its traffic, its people, the map) goes with you */
function MET_board(k, to) {
  const T = MET.train,
    st = MET.stations[k];
  // the train pulls in as you come up onto the platform (brought round in the dark of the fade), doors open
  T.s = st.i + 0.5;
  T.v = 0;
  T.dwell = 6;
  T.at = k;
  MET.ride = { to, toK: MET.stations.indexOf(to), t: 0, arr: 0, leaving: false, gun: WPN.cur };
  if (WPN.cur) WPN_select(null, true);
  PL.P.root.visible = false;
  MET_at(T.s, MET_F);
  MET_at(T.s - 4, MET_B);
  CAM.yaw = Math.atan2(MET_F.x - MET_B.x, MET_F.z - MET_B.z);
  CAM.pitch = 0.3;
  MET_rideTick(0);
  sfx('door');
  toast(`Aboard for ${to.name}. Doors closing.`, 2400);
}
function MET_rideTick(dt) {
  const R = MET.ride,
    T = MET.train;
  R.t += dt;
  MET_at(T.s + MET_CAR / 2 + MET_GAP / 2, MET_F);
  PL.x = MET_F.x;
  PL.z = MET_F.z;
  PL.y = MET.y + 1.3;
  PL.vx = PL.vz = PL.vy = 0;
  // no guns out on the train (one picked meanwhile is put away, and handed back at the other end)
  if (WPN.cur) {
    R.gun = WPN.cur;
    WPN_select(null, true);
  }
  // in at the other station: the doors open and you are off, down the stairs
  if (!R.leaving && T.at === R.toK && T.dwell > 0 && R.t > 8 && (R.arr += dt) > 1.2) MET_off(false);
}
function MET_off(skip) {
  const R = MET.ride;
  if (!R || R.leaving) return;
  R.leaving = true;
  fadeThen(() => {
    // skipped: the rest of the trip goes by on the game's clock, at the train's pace
    if (skip) {
      const N = MET.pts.length;
      S.time += ((((((R.to.i - MET.train.s) % N) + N) % N) / 9) * 24) / DAY_SECONDS;
    }
    MET.ride = null;
    PL.P.root.visible = true;
    placePlayer(R.to.foot.x, R.to.foot.z, R.to.h + Math.PI);
    if (R.gun && S.guns.includes(R.gun)) WPN_select(R.gun, true);
    toast(`${R.to.name}. Mind the gap.`, 2200);
  });
}
// the view while you ride: from behind and above the train, well back; it swings round after it on the
// corners unless you have just looked round with the mouse
function MET_rideCam(dt) {
  const T = MET.train;
  MET_at(T.s + 4, MET_F);
  MET_at(T.s - 4, MET_B);
  const h = Math.atan2(MET_F.x - MET_B.x, MET_F.z - MET_B.z);
  if (performance.now() - IN.lastLook > 1500) {
    CAM.yaw += wrapA(h - CAM.yaw) * Math.min(1, dt * 1.2);
    CAM.pitch += (0.3 - CAM.pitch) * Math.min(1, dt * 0.8);
  }
  MET_at(T.s, MET_F);
  const D = 24 * [1, 1.5, 0.7, 0.7][CAM.mode],
    p = clamp(CAM.pitch, 0.05, 1.1),
    fx = Math.sin(CAM.yaw),
    fz = Math.cos(CAM.yaw),
    tx = MET_F.x,
    ty = MET.y + 3,
    tz = MET_F.z;
  const cx = tx - fx * D * Math.cos(p),
    cz = tz - fz * D * Math.cos(p),
    cy = Math.max(ty + D * Math.sin(p) + 1.5, groundAt(cx, cz, ty) + 1.5);
  camera.position.set(cx, cy, cz);
  camera.lookAt(tx, ty, tz);
}
