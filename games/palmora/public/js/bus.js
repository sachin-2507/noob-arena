/* Palmora Transit: city buses. A 12 m low-floor bus to a modern city bus's proportions (not any one maker's): a
   white body with the city's teal skirt and coral line, a black window band of flush glazing, a big wrap-round
   windscreen under the amber destination board, rabbit-ear mirrors, a folded bike rack on the front, two
   glazed plug doors on the kerb side, the engine at the back under the louvres, air-con pods on the roof and
   twin tyres on the rear axle. They run in the traffic and pull in to the kerb at the bus shelters they pass:
   people waiting there get on, now and then someone gets off, and the bus indicates and pulls out again. You
   can take one, too */
'use strict';

const BUS_R = 0.5,
  BUS_AX = [3.55, -2.4],
  BUS_TRACK = 1.0,
  BUS_DOORS = [5.05, 0.6], // the doors' middles along the bus (front, middle)
  BUS_KERB = 5.45, // how far from the middle of the road the bus stands at a stop
  BUS_WHEEL = [0xc9cdd2, 0xe3e6e9, 0xa9aeb4];
const BUS_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12 }),
  BUS_DOOR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.35 });
let BUS_SIGN_MAT = null;
function BUS_signMat() {
  if (BUS_SIGN_MAT) return BUS_SIGN_MAT;
  // the destination board: amber LED lettering on black
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0b0b';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#ffb21a';
  g.font = 'bold 44px system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('12', 18, 34);
  g.font = 'bold 38px system-ui, sans-serif';
  g.fillText('PALM MARKET', 92, 34);
  // the dot matrix: dark lines between the rows and columns of lamps
  g.fillStyle = 'rgba(0,0,0,0.45)';
  for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1, 64);
  for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 512, 1);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  BUS_SIGN_MAT = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  return BUS_SIGN_MAT;
}
const BUS_GEO = {};
function BUS_geo() {
  if (BUS_GEO.body) return BUS_GEO;
  const PI = Math.PI,
    WHITE = 0xf1f2ef,
    TEAL = 0x139c98,
    CORAL = 0xff6f59,
    BLK = 0x1b1c1e,
    DARK = 0x2a2d31,
    GREY = 0x8d9399;
  const B = VH_geo(),
    GL = VH_geo();
  // the chassis under it all
  VH_box(B, DARK, 2.3, 0.26, 11.4, 0, 0.44, 0);
  // the lower body, each side in lengths between the wheel arches (and, on the kerb side, the doorways): the
  // teal skirt, the coral line, white up to the windows
  const arches = [
      [-3.15, -1.65],
      [2.8, 4.3],
    ],
    doorGaps = BUS_DOORS.map((z) => [z - 0.62, z + 0.62]);
  for (const sd of [1, -1]) {
    const cuts = arches.concat(sd < 0 ? doorGaps : []).sort((a, b) => a[0] - b[0]);
    let z0 = -6;
    for (const [c0, c1] of cuts.concat([[6, 6]])) {
      if (c0 - z0 > 0.01) {
        const zc = (z0 + c0) / 2,
          L = c0 - z0,
          x = sd * 0.6375;
        VH_box(B, TEAL, 1.275, 0.6, L, x, 0.62, zc);
        VH_box(B, CORAL, 1.285, 0.07, L, x, 0.955, zc);
        VH_box(B, WHITE, 1.275, 0.2, L, x, 1.09, zc);
      }
      z0 = Math.max(z0, c1);
    }
    // over the arches: the white arch tops; inside, dark wells (narrow, so the wheels show)
    for (const [c0, c1] of arches) {
      VH_box(B, WHITE, 1.275, 0.18, c1 - c0, sd * 0.6375, 1.1, (c0 + c1) / 2);
      VH_box(B, BLK, 0.35, 0.7, c1 - c0, sd * 0.62, 0.66, (c0 + c1) / 2);
    }
  }
  // the doorways: dark inside, the floor step lit grey, and the door frame round each
  for (const z of BUS_DOORS) {
    VH_box(B, DARK, 0.2, 2.25, 1.24, -1.15, 1.47, z);
    VH_box(B, 0xa7adb2, 0.5, 0.06, 1.2, -1.02, 0.36, z);
    VH_box(B, 0xf2c91d, 0.06, 0.02, 1.2, -1.27, 0.4, z);
    for (const dz of [-0.64, 0.64]) VH_box(B, BLK, 0.06, 2.3, 0.06, -1.28, 1.47, z + dz);
  }
  // the window band: flush black glazing the length of the bus (glass), slim black pillars, white above and the
  // roof; the kerb side's windows stop at the doors
  for (const sd of [1, -1]) {
    const spans =
      sd > 0
        ? [[-5.45, 5.7]]
        : [
            [-5.45, BUS_DOORS[1] - 0.64],
            [BUS_DOORS[1] + 0.64, BUS_DOORS[0] - 0.64],
          ];
    for (const [a, b] of spans) {
      VH_box(GL, 0x1e262c, 0.04, 1.42, b - a, sd * 1.262, 1.9, (a + b) / 2);
      for (let z = a; z <= b + 0.01; z += (b - a) / Math.max(1, Math.round((b - a) / 1.5)))
        VH_box(B, BLK, 0.05, 1.42, 0.09, sd * 1.27, 1.9, z);
    }
    VH_box(B, BLK, 0.05, 0.07, 11.4, sd * 1.268, 1.17, -0.15);
    VH_box(B, WHITE, 1.275, 0.42, 11.9, sd * 0.6375, 2.82, 0.0);
  }
  VH_box(B, WHITE, 2.5, 0.1, 11.8, 0, 3.05, 0);
  for (const sd of [1, -1]) VH_box(B, 0xe3e5e3, 0.1, 0.12, 11.8, sd * 1.22, 3.0, 0);
  // the air-con pods and the roof hatch
  VH_box(B, 0xdfe2e4, 1.9, 0.24, 2.9, 0, 3.22, -1.6);
  VH_box(B, 0xc9ced2, 1.7, 0.04, 2.6, 0, 3.35, -1.6);
  VH_box(B, 0xdfe2e4, 0.9, 0.12, 0.9, 0, 3.16, 2.6);
  // the front: the white lower face, the black bumper, the folded bike rack; the windscreen in two panes with
  // a black divider and wipers; the amber destination board's black housing above it; the rabbit-ear mirrors
  VH_box(B, WHITE, 2.5, 0.75, 0.12, 0, 0.82, 5.95);
  VH_box(B, TEAL, 2.52, 0.18, 0.13, 0, 0.42, 5.97);
  VH_box(B, BLK, 2.52, 0.2, 0.2, 0, 0.36, 6.0);
  VH_box(B, GREY, 0.08, 0.5, 0.06, -0.55, 0.68, 6.12);
  VH_box(B, GREY, 0.08, 0.5, 0.06, 0.55, 0.68, 6.12);
  VH_box(B, GREY, 1.18, 0.06, 0.06, 0, 0.92, 6.12);
  VH_box(GL, 0x1e262c, 2.42, 1.6, 0.05, 0, 1.98, 5.98, -0.04, 0, 0);
  VH_box(B, BLK, 0.08, 1.6, 0.06, 0, 1.98, 6.01, -0.04, 0, 0);
  for (const sx of [-0.62, 0.55]) VH_box(B, BLK, 0.03, 0.85, 0.03, sx, 1.55, 6.04, 0, 0, sx * 0.55);
  VH_box(B, BLK, 2.4, 0.38, 0.1, 0, 2.94, 5.97);
  for (const sd of [1, -1]) {
    VH_tube(B, BLK, 0.025, [sd * 1.15, 2.9, 5.95], [sd * 1.42, 2.78, 6.3]);
    VH_tube(B, BLK, 0.025, [sd * 1.42, 2.78, 6.3], [sd * 1.42, 2.45, 6.32]);
    VH_box(B, BLK, 0.07, 0.42, 0.24, sd * 1.43, 2.25, 6.32);
    VH_box(B, 0x8fa0aa, 0.02, 0.36, 0.2, sd * 1.43, 2.25, 6.25);
  }
  // the back: the engine bay's louvres, the small rear window, the lamp clusters and the bumper
  VH_box(B, WHITE, 2.5, 2.2, 0.1, 0, 1.55, -5.96);
  for (let y = 0.75; y < 1.55; y += 0.11) VH_box(B, BLK, 1.5, 0.05, 0.03, 0, y, -6.02);
  VH_box(GL, 0x1e262c, 2.1, 0.55, 0.04, 0, 2.3, -6.0);
  VH_box(B, TEAL, 2.52, 0.18, 0.13, 0, 0.42, -5.97);
  VH_box(B, BLK, 2.52, 0.22, 0.2, 0, 0.36, -6.0);
  VH_box(B, 0xe8e8e6, 0.5, 0.12, 0.02, 0, 0.62, -6.03); // the plate
  // the driver's seat and the wheel, behind the windscreen; rows of seat backs along the windows
  VH_box(B, 0x30343a, 0.55, 0.5, 0.5, 0.65, 1.0, 5.0);
  VH_box(B, 0x30343a, 0.55, 0.7, 0.12, 0.65, 1.55, 4.75);
  VH_cyl(B, BLK, 0.24, 0.24, 0.04, 0.65, 1.55, 5.55, -1.0, 0, 0, 12);
  for (let z = -4.8; z < 3.6; z += 0.85)
    for (const sx of [1, -1]) {
      if (sx < 0 && Math.abs(z - BUS_DOORS[1]) < 1) continue;
      VH_box(B, 0x2f6d8c, 0.85, 0.55, 0.1, sx * 0.72, 1.45, z);
    }
  // lamps (night and braking), as the cars have them: round twin headlamps, tall tail lamp clusters
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const sx of [-1, 1]) {
    for (const dx of [-0.13, 0.13]) VH_box(HB, 0xffffff, 0.22, 0.17, 0.02, sx * 0.9 + dx, 0.82, 6.02);
    VH_box(HB, 0xffb000, 0.16, 0.08, 0.02, sx * 1.12, 0.62, 6.02);
    VH_box(TB, 0xffffff, 0.2, 0.62, 0.03, sx * 1.1, 1.18, -6.02);
    VH_quad(GF, 1, 0.8, 0.5, sx * 0.9, 0.82, 6.05, 'f');
    VH_quad(GR, 1, 0.55, 0.9, sx * 1.1, 1.18, -6.05, 'b');
  }
  VH_quad(GF, 0.22, 4.8, 12, 0, 0.06, 6 + 6, 'u');
  // a door leaf: glass in a black frame with a grab rail, hinged on its outer edge (one geometry for the leaf
  // reaching back from its hinge, one for the leaf reaching forward)
  const leaf = (sg) => {
    const D = VH_geo();
    VH_box(D, BLK, 0.05, 2.22, 0.58, 0, 1.47, sg * 0.29);
    VH_box(D, 0x3b4c57, 0.055, 1.6, 0.46, 0, 1.72, sg * 0.29);
    VH_box(D, 0x3b4c57, 0.055, 0.42, 0.46, 0, 0.72, sg * 0.29);
    VH_box(D, 0x9aa1a7, 0.04, 1.2, 0.03, -0.05, 1.45, sg * 0.5);
    return VH_build(D);
  };
  const body = VH_build(B);
  // far away: the wheels baked into the body, so a bus in the distance is one draw
  const far = VH_geo();
  far.pos.push(...B.pos);
  far.nor.push(...B.nor);
  far.uv.push(...B.uv);
  far.col.push(...B.col);
  for (const z of BUS_AX) {
    const wg = TRUCK_wheelGeo(BUS_R, z > 0 ? 0.32 : 0.5, true, BUS_WHEEL);
    for (const sx of [-1, 1]) {
      const p = wg.attributes.position.array;
      for (let i = 0; i < p.length; i += 3)
        far.pos.push(p[i] + sx * BUS_TRACK, p[i + 1] + BUS_R, p[i + 2] + z);
      far.nor.push(...wg.attributes.normal.array);
      far.uv.push(...wg.attributes.uv.array);
      far.col.push(...wg.attributes.color.array);
    }
  }
  return Object.assign(BUS_GEO, {
    body,
    far: VH_build(far),
    glass: VH_build(GL),
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
    leafF: leaf(-1),
    leafR: leaf(1),
    sign: new THREE.PlaneGeometry(2.1, 0.27),
  });
}
function buildBus(v) {
  const G = BUS_geo();
  v.trimMesh = VH_mesh(v.vis, G.body, BUS_MAT, true);
  v.trimGeo = [G.body, G.far];
  VH_mesh(v.vis, G.glass, VH_MAT.side);
  const sign = VH_mesh(v.vis, G.sign, BUS_signMat());
  sign.position.set(0, 2.94, 6.03);
  VH_lampSet(
    v,
    VH_mesh(v.vis, G.head, VH_MAT.headOff),
    VH_mesh(v.vis, G.tail, VH_MAT.tailOff),
    VH_mesh(v.vis, G.glowF, VH_MAT.glowF),
    VH_mesh(v.vis, G.glowR, VH_MAT.glowR),
  );
  v.wg = new THREE.Group();
  v.root.add(v.wg);
  for (const z of BUS_AX) {
    const wg = TRUCK_wheelGeo(BUS_R, z > 0 ? 0.32 : 0.5, false, BUS_WHEEL);
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(sx * BUS_TRACK, BUS_R, z);
      v.wg.add(piv);
      v.wheels.push(VH_mesh(piv, wg, VH_MAT.trim, false));
      if (z > 0) v.steerPivots.push(piv);
    }
  }
  // the doors: two leaves each, swinging out from the side on hinges at the doorway's edges until they stand
  // square to the bus
  v.busDoors = [];
  for (const z of BUS_DOORS)
    for (const sg of [1, -1]) {
      const m = VH_mesh(v.vis, sg > 0 ? G.leafF : G.leafR, BUS_DOOR_MAT, false);
      m.position.set(-1.3, 0, z + sg * 0.6);
      m.userData.sg = sg;
      v.busDoors.push(m);
    }
  v.busDoor = 0;
  v.seat = { x: 0.65, y: 1.35, z: 5.0 };
  v.radius = 1.3;
  v.half = 4.75;
}

/* ---- the service: a few buses about, pulling in at the shelters they pass ---- */
const BUS = { next: 2, scan: 0, wnext: 3 };
function BUS_fwd(v) {
  return [Math.sin(v.h), Math.cos(v.h)];
}
// a point beside the bus on the kerb side, at z along it
function BUS_side(v, z, out) {
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  return { x: v.pos.x + f * z - c * out, z: v.pos.z + c * z + f * out };
}
// the next shelter ahead on the kerb side of the street the bus is in
function BUS_findStop(v) {
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  let best = null,
    bd = 1e9;
  for (const s of W_FURN.shelter) {
    const rx = s.x - v.pos.x,
      rz = s.z - v.pos.z,
      al = rx * f + rz * c;
    if (al < 16 || al > 50 || v.bus.past.includes(s)) continue; // (not one it has just stopped at or passed up)
    const lat = -rx * c + rz * f;
    if (lat < 2 || lat > 9.5) continue;
    // it faces the road, back towards the bus's kerb side
    if (Math.sin(s.h) * -c + Math.cos(s.h) * f > -0.8) continue;
    if (al < bd) {
      bd = al;
      best = s;
    }
  }
  return best;
}
function BUS_waiting(s) {
  return PEDS.filter((p) => p.busq === s && p.state === 'busq' && !p.gone);
}
function BUS_update(dt) {
  if (STATE !== 'play') return;
  const me = playerXYZ();
  // keep a few buses about the city
  if ((BUS.next -= dt) <= 0) {
    BUS.next = 3;
    const n = VEHICLES.filter((v) => v.def.bus && v.ai && v.driver === 'ai').length;
    if (!PL.indoor && n < (Q().env ? 3 : 2)) {
      const v = BUS_spawn(me) || spawnTrafficCar(me.x, me.z, { id: 'bus', min: 110, max: 280 });
      if (v) {
        v.ai.cruise = rand(9.5, 11);
        v.bus = { st: 'drive', s: null, t: 0, past: [], base: v.ai.cruise, scan: rand(0, 0.4) };
      }
    }
  }
  // people waiting at shelters near you: passers-by stopping at one to wait, and (when there is room in the
  // crowd) a few more there already, out of sight when they appear
  if ((BUS.wnext -= dt) <= 0) {
    BUS.wnext = rand(3, 6);
    if (!PL.indoor && S.time > 6 && S.time < 23 && PEDS.length < Q().peds) BUS_newWaiters(me);
  }
  if ((BUS.scan -= dt) <= 0) {
    BUS.scan = 0.5;
    if (S.time > 6 && S.time < 23) BUS_passers();
  }
  for (const v of VEHICLES) {
    if (!v.def.bus) continue;
    // the doors, opening and closing
    const want =
      (v.bus && v.bus.st === 'dwell' && v.bus.t < v.bus.dwell - 0.6 && v.bus.t > 0.8) ||
      (BUSJ.on && BUSJ.car === v && BUSJ.stage === 'dwell' && BUSJ.t > 0.5)
        ? 1
        : 0;
    v.busDoor += clamp(want - v.busDoor, -dt * 1.6, dt * 1.6);
    const ang = 1.45 * (v.busDoor * v.busDoor * (3 - 2 * v.busDoor));
    for (const m of v.busDoors) m.rotation.y = m.userData.sg * ang;
    const B = v.bus,
      ai = v.ai;
    if (!B) continue;
    // taken over (you, or a carjacking), wrecked or sent elsewhere: no more stops
    if (v.dead || v.driver !== 'ai' || !ai || ai.mode !== 'traffic') {
      if (B.s) B.s.bus = null;
      v.bus = null;
      continue;
    }
    if (B.st === 'drive') {
      if ((B.scan -= dt) > 0) continue;
      B.scan = 0.4;
      const s = BUS_findStop(v);
      // a stop with people waiting, or now and then for someone to get off
      if (s && !s.bus && (BUS_waiting(s).length || Math.random() < 0.45)) {
        B.st = 'approach';
        B.s = s;
        B.at = 0;
      } else if (s) BUS_past(B, s);
      continue;
    }
    const s = B.s,
      f = Math.sin(v.h),
      c = Math.cos(v.h),
      al = (s.x - v.pos.x) * f + (s.z - v.pos.z) * c,
      d = al - 2.4; // the shelter just behind the front door
    if (B.st === 'approach') {
      // past it, a car left standing in the bay, or held up short of it a long while: on to the next one
      if (d < -4 || (B.at += dt) > 30 || (d > 1 && BUS_bayBlocked(v, d))) {
        BUS_leave(v);
        continue;
      }
      ai.offT = Math.max(0, BUS_KERB - ai.laneEnd);
      ai.sig = 1;
      ai.sigT = 1;
      ai.cruise = Math.min(B.base, Math.sqrt(2 * 1.1 * Math.max(0, d)) + 0.2);
      if (d < 0.6 && v.speed < 1.2) {
        B.st = 'dwell';
        s.bus = v;
        B.t = 0;
        const w = BUS_waiting(s).length;
        B.dwell = Math.min(16, 7 + w * 2.2);
        // someone getting off, now and then
        if (Math.hypot(v.pos.x - me.x, v.pos.z - me.z) < 160) {
          const off = w ? randi(0, 1) : randi(1, 2);
          for (let k = 0; k < off; k++) BUS_alight(v, k);
        }
      }
    } else if (B.st === 'dwell') {
      ai.offT = Math.max(0, BUS_KERB - ai.laneEnd);
      ai.cruise = 0;
      B.t += dt;
      // the doors shut once everyone is on (or when it has waited long enough)
      const left = BUS_waiting(s).length;
      if (B.t > B.dwell || (B.t > 6 && !left && B.t > Math.min(B.dwell, 7))) BUS_leave(v);
    }
  }
  // those who got on
  for (let i = PEDS.length - 1; i >= 0; i--) if (PEDS[i].busGone) removePed(i);
}
// something standing in the bay ahead: a parked car, or yours (not traffic, which moves on)
function BUS_bayBlocked(v, d) {
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  for (const o of VEHICLES) {
    if (o === v || o.driver === 'ai' || o.speed > 0.5) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z,
      al = dx * f + dz * c;
    if (al > 2 && al < d + 6 && Math.abs(dx * c - dz * f) < 2.6) return true;
  }
  return false;
}
// the last few stops a bus has stopped at or passed up, so it doesn't go back for one it was held up short of
function BUS_past(B, s) {
  if (!s) return;
  B.past.push(s);
  if (B.past.length > 3) B.past.shift();
}
function BUS_leave(v) {
  const B = v.bus,
    ai = v.ai;
  if (B.s) B.s.bus = null;
  BUS_past(B, B.s);
  B.s = null;
  B.st = 'drive';
  B.scan = 1;
  ai.cruise = B.base;
  ai.offT = 0;
  ai.sig = -1;
  ai.sigT = 2.5;
}
// a bus coming up a street towards a shelter some way off, in the lane by the kerb: so the stops you see get
// served (the buses wander the grid after that, as the traffic does)
function BUS_spawn(me) {
  const cand = W_FURN.shelter.filter((s) => {
    const d = Math.hypot(s.x - me.x, s.z - me.z);
    return d > 90 && d < 260;
  });
  for (let k = 0; k < 6 && cand.length; k++) {
    const s = cand[Math.floor(Math.random() * cand.length)],
      fx = Math.sin(s.h),
      fz = Math.cos(s.h),
      hb = s.h - Math.PI / 2, // travelling with the shelter on the right
      ux = Math.round(Math.sin(hb)),
      uz = Math.round(Math.cos(hb));
    // the street's middle beside the shelter, and the junctions either side of it
    const cx = s.x + fx * 7.95,
      cz = s.z + fz * 7.95;
    const back = nearestNode(cx - ux * 45, cz - uz * 45),
      fwd =
        back &&
        NODES[
          back.nb.find((id) => NODES[id] && (NODES[id].x - back.x) * ux + (NODES[id].z - back.z) * uz > 1)
        ];
    if (!back || !fwd) continue;
    // where along the street from the junction behind the bus starts: 45 m short of the stop (at least clear of
    // the junction)
    const along = (cx - back.x) * ux + (cz - back.z) * uz,
      st = Math.max(14, along - 45);
    if (along - st < 18) continue;
    const tmp = { ai: { mode: 'traffic' } },
      ai = TR_newAI(tmp, back.id, fwd.id),
      x = back.x + ux * st - uz * ai.laneEnd,
      z = back.z + uz * st + ux * ai.laneEnd,
      dd = Math.hypot(x - me.x, z - me.z);
    if (dd < 60 || (dd < 190 && TR_inView(x, z, 0.25))) continue;
    if (VEHICLES.some((o) => d2(o.pos.x, o.pos.z, x, z) < 16 * 16)) continue;
    const v = new Vehicle('bus', x, z, Math.atan2(ux, uz));
    v.ai = ai;
    ai.pts.unshift({
      x: back.x + ux * (st - 4) - uz * ai.laneEnd,
      z: back.z + uz * (st - 4) + ux * ai.laneEnd,
    });
    v.driver = 'ai';
    v.driverLook = randomLook();
    v.vel.set(ux * 8, 0, uz * 8);
    v.spd = 8;
    return v;
  }
  return null;
}
// a passenger stepping down from the middle door onto the pavement, then on their way
function BUS_alight(v, k) {
  const p0 = BUS_side(v, BUS_DOORS[1] - k * 0.7, 1.9),
    b = BUS_block(p0.x, p0.z);
  if (!b) return;
  const p = TR_newPed(makePerson(randomLook()), p0.x, p0.z, b, {});
  p.h = v.h - Math.PI / 2 + rand(-0.5, 0.5);
}
// the pedestrians' pavement loop nearest (x, z)
function BUS_block(x, z) {
  let best = null,
    bd = 1e9;
  for (const b of PED_BLOCKS) {
    const dx = Math.max(b.x0 - x, 0, x - b.x1),
      dz = Math.max(b.z0 - z, 0, z - b.z1),
      d = dx * dx + dz * dz;
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return bd < 15 * 15 ? best : null;
}
// one to three people at a shelter, standing in front of the bench looking out for their bus
function BUS_newWaiters(me) {
  const sh = W_FURN.shelter.filter((s) => {
    const d = Math.hypot(s.x - me.x, s.z - me.z);
    return d > 35 && d < 115;
  });
  for (let k = 0; k < 6 && sh.length; k++) {
    const s = sh[Math.floor(Math.random() * sh.length)],
      d = Math.hypot(s.x - me.x, s.z - me.z);
    if (BUS_waiting(s).length) continue;
    if (d < 75 && TR_inView(s.x, s.z, 0.3)) continue;
    if (!BUS_block(s.x, s.z)) continue;
    BUS_waitersAt(s, randi(1, 3));
    return;
  }
}
// someone walking past a shelter now and then stops there to wait for the bus
function BUS_passers() {
  for (const p of PEDS) {
    if (
      p.state !== 'walk' ||
      p.busq ||
      p.cop ||
      p.gang ||
      p.mug ||
      p.vig ||
      p.buddy ||
      p.lead ||
      p.dog || // (nobody takes a dog on the bus)
      p.vend ||
      p.kind === 'jog'
    )
      continue;
    for (const s of W_FURN.shelter) {
      if (Math.abs(s.x - p.x) > 4 || Math.abs(s.z - p.z) > 4 || p.busSeen === s) continue;
      p.busSeen = s;
      const w = BUS_waiting(s).length;
      if (w >= 3 || Math.random() > 0.3) break;
      const lx = [-1.15, 0.05, 1.2][w] + rand(-0.15, 0.15),
        lz = rand(0.1, 0.35),
        ch = Math.cos(s.h),
        shh = Math.sin(s.h);
      const x = s.x + lx * ch + lz * shh,
        z = s.z - lx * shh + lz * ch;
      Object.assign(p, {
        state: 'busq',
        busq: s,
        qx: x,
        qz: z,
        qh: s.h + rand(-0.7, 0.7),
        qT: rand(60, 150),
      });
      break;
    }
  }
}
// someone waiting for the bus: standing at the shelter; when it pulls in, to the front door and on
const BUS_O = { tx: undefined, tz: undefined, spd: 0, mode: 'idle', faceH: null, pose: null };
function BUS_think(p, dt) {
  const o = BUS_O,
    s = p.busq,
    v = s.bus;
  o.tx = o.tz = undefined;
  o.spd = 0;
  o.mode = 'idle';
  o.faceH = null;
  o.pose = null;
  if (
    v &&
    v.busDoor > 0.6 &&
    ((v.bus && v.bus.st === 'dwell') || (BUSJ.on && BUSJ.car === v && BUSJ.stage === 'dwell'))
  ) {
    // out from under the shelter to the kerb first (its glass ends are in the way), then along to the door
    const ch = Math.cos(s.h),
      shh = Math.sin(s.h),
      dx = p.x - s.x,
      dz = p.z - s.z,
      lx = dx * ch - dz * shh,
      lz = dx * shh + dz * ch;
    const d =
      lz < 0.95 && Math.abs(lx) < 3.4 // (under the roof, or beside it, where the end panel and the pole are)
        ? { x: s.x + lx * ch + 1.15 * shh, z: s.z - lx * shh + 1.15 * ch }
        : BUS_side(v, BUS_DOORS[0], 1.55);
    o.tx = d.x;
    o.tz = d.z;
    o.spd = 1.35;
    o.mode = 'walk';
    const door = BUS_side(v, BUS_DOORS[0], 1.55);
    if (Math.hypot(door.x - p.x, door.z - p.z) < 0.8 && !p.busGone) {
      p.busGone = true;
      if (BUSJ.on && BUSJ.car === v) BUSJ.on1++;
    }
  } else {
    o.faceH = p.qh;
    if (Math.hypot(p.qx - p.x, p.qz - p.z) > 0.4) {
      o.tx = p.qx;
      o.tz = p.qz;
      o.spd = 1.1;
      o.mode = 'walk';
    }
    // tired of waiting: off on foot
    if ((p.qT -= dt) <= 0) {
      p.state = 'walk';
      p.busq = null;
    }
  }
  return o;
}

/* ---------------- the bus route job ----------------
   In a city bus: "Start bus route". Drive to the next stop (a marker in the bay by a shelter, and the GPS), pull
   in and stop: the doors open, whoever is waiting gets on and pays a fare, someone or other gets off, the doors
   shut and you're given the next stop. Each leg has a time to beat for a punctuality bonus. Out of the bus (or the
   bus wrecked) and the route ends */
const BUSJ = {
  on: false,
  car: null,
  stop: null,
  stage: '',
  t: 0,
  tl: 0,
  mark: null,
  riders: 0,
  fares: 0,
  n: 0,
  past: [],
};
const BUSJ_FARE = 12;
function BUSJ_actions(list) {
  if (PL.veh && PL.veh.def.bus && !PL.veh.dead)
    list.push({ label: BUSJ.on ? 'Stop bus route' : 'Start bus route', run: BUSJ_toggle, pri: 4 });
}
function BUSJ_toggle() {
  if (BUSJ.on) return BUSJ_stop();
  if (MS.cur) return toast('Finish what you are doing first.');
  if (TAXI.on) stopTaxi();
  if (PARA.on) stopPara();
  if (FDJ.on) stopFDJ();
  if (VIG.on) stopVIG();
  Object.assign(BUSJ, { on: true, car: PL.veh, riders: randi(2, 6), fares: 0, n: 0, past: [] });
  if (!BUSJ_next()) return BUSJ_stop('No stops on this route from here.');
  toast('Bus route started. Pull in at each stop: people get on and pay their fare.', 3600);
}
function BUSJ_stop(msg) {
  if (!BUSJ.on) return;
  BUSJ.on = false;
  if (BUSJ.mark) MS_dispose(BUSJ.mark);
  if (BUSJ.stop && BUSJ.stop.bus === BUSJ.car) BUSJ.stop.bus = null;
  BUSJ.mark = BUSJ.stop = null;
  if (!MS.cur) {
    WAYPOINT = null;
    MS_obj('');
    MS_timer(null);
  }
  if (BUSJ.n) S.stats.jobs++;
  toast(msg || `Bus route ended · ${BUSJ.n} stops, ${money(BUSJ.fares)} in fares.`, 3200);
}
// the bay a bus pulls into at shelter s: on the road at the kerb, in front of it
function BUSJ_bay(s) {
  return { x: s.x + Math.sin(s.h) * 2.6, z: s.z + Math.cos(s.h) * 2.6 };
}
function BUSJ_next() {
  const v = BUSJ.car,
    hx = Math.sin(v.h),
    hz = Math.cos(v.h);
  // a stop a few blocks on, ahead of you if there is one
  let best = null,
    bs = -Infinity;
  for (const s of W_FURN.shelter) {
    if (BUSJ.past.includes(s) || s.bus) continue;
    const dx = s.x - v.pos.x,
      dz = s.z - v.pos.z,
      d = Math.hypot(dx, dz);
    if (d < 140 || d > 460) continue;
    const sc = ((dx * hx + dz * hz) / d) * 120 - Math.abs(d - 260) * 0.3 + Math.random() * 60;
    if (sc > bs) {
      bs = sc;
      best = s;
    }
  }
  if (!best) return false;
  const b = BUSJ_bay(best),
    d = Math.hypot(b.x - v.pos.x, b.z - v.pos.z);
  BUSJ.stop = best;
  BUSJ.stage = 'drive';
  BUSJ.tl = d / 7.5 + 30;
  BUSJ.wait = false;
  if (BUSJ.mark) MS_dispose(BUSJ.mark);
  BUSJ.mark = makeMarker(0x2fb3a6, 3.2, 2);
  BUSJ.mark.position.set(b.x, groundAt(b.x, b.z), b.z);
  WAYPOINT = { x: b.x, z: b.z };
  MS_obj(`Bus route: next stop ${UI_streetAt(best.x, best.z) || 'ahead'} · pull in at the marker`);
  return true;
}
function BUSJ_update(dt) {
  if (!BUSJ.on) return;
  const v = BUSJ.car;
  if (!v || v.dead || PL.veh !== v)
    return BUSJ_stop(v && v.dead ? 'Bus route ended: the bus is wrecked.' : null);
  const s = BUSJ.stop,
    b = BUSJ_bay(s),
    me = playerXYZ();
  if (BUSJ.stage === 'drive') {
    BUSJ.tl -= dt;
    MS_timer(Math.max(0, BUSJ.tl));
    // waiting at the stop by the time you get there, set out of sight
    if (!BUSJ.wait && Math.hypot(s.x - me.x, s.z - me.z) < 110) {
      BUSJ.wait = true;
      if (!BUS_waiting(s).length && (!TR_inView(s.x, s.z, 0.3) || Math.hypot(s.x - me.x, s.z - me.z) > 70))
        BUS_waitersAt(s, randi(1, 4));
    }
    // in the bay, the front door by the shelter, and stopped
    const door = BUS_side(v, BUS_DOORS[0], 0),
      dd = Math.hypot(door.x - b.x, door.z - b.z);
    if (dd < 5.5 && Math.abs(v.speed) < 0.8) {
      BUSJ.stage = 'dwell';
      BUSJ.t = 0;
      BUSJ.on1 = 0;
      s.bus = v;
      // the bonus for being on time
      BUSJ.bonus = BUSJ.tl > 0 ? 10 : 0;
      MS_timer(null);
      // someone getting off
      const off = Math.min(BUSJ.riders, randi(0, 2));
      for (let k = 0; k < off; k++) BUS_alight(v, k);
      BUSJ.riders -= off;
      MS_obj('Bus route: hold on while they get on');
      sfx('door');
    } else if (dd < 14 && Math.abs(v.speed) < 0.8 && (BUSJ.near = (BUSJ.near || 0) + dt) > 2.5)
      MS_obj('Bus route: pull up closer, the front door by the shelter');
    else if (dd >= 14) BUSJ.near = 0;
  } else if (BUSJ.stage === 'dwell') {
    BUSJ.t += dt;
    const left = BUS_waiting(s).length;
    // drove off: whoever is still waiting stays behind
    const door = BUS_side(v, BUS_DOORS[0], 0);
    if (Math.hypot(door.x - b.x, door.z - b.z) > 7 || (BUSJ.t > 3.5 && !left) || BUSJ.t > 20) {
      s.bus = null;
      const pay = BUSJ.on1 * BUSJ_FARE + (BUSJ.on1 ? BUSJ.bonus : 0);
      BUSJ.fares += pay;
      BUSJ.riders += BUSJ.on1;
      BUSJ.n++;
      if (pay) earn(pay, 'Bus fares');
      toast(
        BUSJ.on1
          ? `${BUSJ.on1} on board · ${money(pay)}${BUSJ.bonus ? ' (on time)' : ''}`
          : 'Nobody waiting at this one.',
        1800,
      );
      BUSJ.past.push(s);
      if (BUSJ.past.length > 4) BUSJ.past.shift();
      if (!BUSJ_next()) return BUSJ_stop();
    }
  }
}
// people at shelter s, waiting for the bus (under the roof in front of the bench, or just beside it)
function BUS_waitersAt(s, n) {
  const b = BUS_block(s.x, s.z);
  if (!b) return;
  const ch = Math.cos(s.h),
    shh = Math.sin(s.h);
  const spots = [-1.15, 0.05, 1.2, 2.75, -2.75].sort(() => Math.random() - 0.5);
  for (let q = 0; q < n; q++) {
    const lx = spots[q] + rand(-0.15, 0.15),
      lz = Math.abs(lx) > 2 ? rand(-0.4, 0.3) : rand(0.1, 0.35),
      x = s.x + lx * ch + lz * shh,
      z = s.z - lx * shh + lz * ch;
    const p = TR_newPed(makePerson(randomLook()), x, z, b, {});
    Object.assign(p, { state: 'busq', busq: s, qx: x, qz: z, qh: s.h + rand(-0.7, 0.7), qT: rand(90, 180) });
    p.h = p.qh;
  }
}
