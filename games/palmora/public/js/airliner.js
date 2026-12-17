/* Palmora: airline traffic at the airport. Every few minutes a twin-turboprop regional airliner of Palmora's own
   island airline (about 27 m long and 27 m across the wings, high-winged on a slim fuselage with a T-tail and six-
   bladed propellers, like the real ones that serve small island airports) either comes in to land or takes off.
   Arrivals come in from the west over the sea on a three-degree glide path with the gear down, flare, touch down
   and pull up on reverse thrust, turn off at the far end and shut down; departures spool up at the east end, roll,
   rotate and climb out over the sea with the gear coming up. Anything on the runway when one is on final sends it
   round again. Scripted, not flown: it has no collisions. On Balanced and High only (Low keeps its draws) */
'use strict';

const AL = {
  built: false,
  g: null,
  st: '', // '', 'arr', 'roll', 'park', 'go' (going round), 'dep', 'climb'
  t: 0,
  next: 25,
  dep: false, // which comes next
  x: 0,
  y: 0,
  z: 0,
  h: 0,
  pitch: 0,
  roll: 0,
  spd: 0,
  gear: 1,
  pow: 0,
  prop: 0,
  snd: null,
};
const AL_ON = () => !!Q().env;
const AL_GLIDE = Math.tan((3 * Math.PI) / 180);
// a trapezoid slab (a wing, a tailplane), spanning a to b along one axis: chord and thickness taper from root to
// tip; leading edges at le0 and le1. axis 'x': a wing (span across, chord along z, thickness in y); 'y': a fin
function AL_slab(B, hex, axis, a, b, le0, le1, c0, c1, m0, m1, t0, t1) {
  const g = new THREE.BoxGeometry(1, 1, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const su = p.getX(i) + 0.5,
      sv = p.getY(i),
      sc = p.getZ(i) + 0.5,
      s = a + (b - a) * su,
      c = c0 + (c1 - c0) * su,
      le = le0 + (le1 - le0) * su,
      m = m0 + (m1 - m0) * su,
      t = (t0 + (t1 - t0) * su) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.15 + sc * 0.95))),
      z = le - (1 - sc) * c;
    if (axis === 'x') p.setXYZ(i, s, m + sv * t, z);
    else p.setXYZ(i, m + sv * t, s, z);
  }
  g.deleteAttribute('normal');
  VH_add(B, g, hex);
  g.dispose();
}
function AL_geos() {
  const B = VH_geo(),
    P = VH_geo(),
    G = VH_geo(),
    L = VH_geo(),
    S = VH_geo(),
    WHITE = 0xf4f5f6,
    GREY = 0xb9bec4,
    DARK = 0x1a1d21,
    TEAL = 0x0f7f86,
    ORANGE = 0xf08a24,
    METAL = 0x8f959c;
  // the fuselage: a round tube on a slightly flattened belly, the nose rounding down to the radome and the tail
  // sweeping up to the fin
  DOG_loft(
    B,
    [
      [13.5, 2.25, 0.05, 0.05, 0.05],
      [13.25, 2.27, 0.42, 0.38, 0.46],
      [12.7, 2.32, 0.82, 0.78, 0.88],
      [11.8, 2.38, 1.14, 1.12, 1.2],
      [10.6, 2.4, 1.33, 1.32, 1.36],
      [9.2, 2.4, 1.4, 1.4, 1.4],
      [-5, 2.4, 1.4, 1.4, 1.4],
      [-7.4, 2.56, 1.3, 1.26, 1.12],
      [-9.8, 2.82, 1.02, 1.02, 0.74],
      [-11.9, 3.08, 0.62, 0.62, 0.38],
      [-13.4, 3.24, 0.16, 0.16, 0.12],
    ],
    22,
  );
  // the cockpit windows wrapping round the nose, and the cabin windows, a door and the cheatline in the airline's
  // teal down both sides
  for (const s of [-1, 1]) {
    VH_box(B, DARK, 0.62, 0.42, 0.06, s * 0.42, 3.02, 11.98, -0.85, s * 0.42, 0);
    VH_box(B, DARK, 0.06, 0.36, 0.62, s * 1.0, 2.96, 11.45, 0, s * 0.3, s * 0.12);
    for (let z = -4.6; z <= 8.2; z += 0.76)
      VH_box(B, DARK, 0.06, 0.3, 0.22, s * 1.385, 2.72, z, 0, 0, s * -0.1);
    VH_box(B, TEAL, 0.05, 0.16, 20.5, s * 1.41, 2.36, 1.6);
    VH_box(B, TEAL, 0.05, 0.06, 20.5, s * 1.415, 2.1, 1.6);
    VH_box(B, GREY, 0.04, 1.6, 0.78, s * 1.405, 2.55, s > 0 ? 9.6 : -6.2); // the doors' outlines
  }
  // the sponsons each side of the belly that the main wheels fold into, and the belly fairing under the wing
  for (const s of [-1, 1]) VH_ell(B, GREY, 0.5, 0.52, 2.5, s * 1.26, 1.25, -0.4, 0, 0, 0, 14);
  VH_ell(B, WHITE, 1.25, 0.6, 3.4, 0, 3.75, 0.6, 0, 0, 0, 14);
  // the high wing, a straight leading edge and a tapered trailing edge, a little dihedral; the outer panel
  // carries the ailerons (a hair darker)
  for (const s of [-1, 1]) {
    AL_slab(B, WHITE, 'x', s * 0.9, s * 9.5, 2.05, 1.95, 2.6, 2.0, 4.05, 4.25, 0.4, 0.26);
    AL_slab(B, WHITE, 'x', s * 9.5, s * 13.6, 1.95, 1.75, 2.0, 1.35, 4.25, 4.4, 0.26, 0.14);
    VH_box(B, GREY, 3.6, 0.05, 0.42, s * 11.6, 4.37, 0.16);
    // the engine nacelles under the wing, the intake under the spinner, the exhaust out the outboard side
    const nx = s * 4.1;
    VH_ell(B, WHITE, 0.6, 0.66, 1.4, nx, 3.45, 2.5, 0, 0, 0, 14);
    VH_cyl(B, WHITE, 0.6, 0.42, 4.4, nx, 3.45, 0.3, Math.PI / 2, 0, 0, 14);
    VH_ell(B, WHITE, 0.42, 0.5, 0.8, nx, 3.4, -1.9, 0, 0, 0, 10);
    VH_box(B, DARK, 0.34, 0.2, 0.36, nx, 2.82, 3.2);
    VH_cyl(B, DARK, 0.15, 0.17, 0.6, nx + s * 0.5, 3.45, 0.6, Math.PI / 2, 0, 0, 8);
    VH_cyl(B, WHITE, 0.03, 0.32, 0.8, nx, 3.48, 3.95, Math.PI / 2, 0, 0, 12); // the spinner
  }
  // the T-tail: a swept fin in the airline's colours (teal, an orange band) and the tailplane across its top
  AL_slab(B, TEAL, 'y', 3.5, 7.3, -9.5, -12.0, 3.7, 2.1, 0, 0, 0.34, 0.2);
  AL_slab(B, ORANGE, 'y', 5.0, 5.45, -10.47, -10.77, 3.3, 3.05, 0, 0, 0.345, 0.34);
  AL_slab(B, WHITE, 'y', 2.7, 3.6, -7.6, -9.6, 3.0, 3.5, 0, 0, 0.2, 0.34); // the dorsal fillet
  for (const s of [-1, 1])
    AL_slab(B, WHITE, 'x', s * 0.15, s * 3.9, -11.6, -12.35, 1.75, 1.05, 7.3, 7.32, 0.18, 0.1);
  // the propellers: six blades and a hub, turned as one (P)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    VH_box(P, DARK, 0.16, 1.82, 0.05, Math.sin(a) * 1.0, Math.cos(a) * 1.0, 0, 0.25, 0, -a);
  }
  VH_cyl(P, DARK, 0.2, 0.2, 0.2, 0, 0, 0, Math.PI / 2, 0, 0, 8);
  // the landing gear (G): the nose leg and its twin wheels; the main legs out of the sponsons, twin wheels each
  VH_cyl(G, METAL, 0.07, 0.07, 1.0, 0, 0.88, 11.0, 0, 0, 0, 8);
  for (const s of [-1, 1]) VH_cyl(G, DARK, 0.33, 0.33, 0.2, s * 0.15, 0.33, 11.0, 0, 0, Math.PI / 2, 14);
  for (const s of [-1, 1]) {
    VH_cyl(G, METAL, 0.09, 0.09, 0.9, s * 1.32, 0.86, -0.4, 0, 0, 0, 8);
    for (const w of [-1, 1])
      VH_cyl(G, DARK, 0.44, 0.44, 0.26, s * 1.32 + w * 0.2, 0.44, -0.4, 0, 0, Math.PI / 2, 16);
  }
  // the lights: red on the left wingtip, green on the right, white on the tail (L, always on); the white strobes
  // on the tips and the red beacons top and bottom (S, blinking)
  VH_box(L, 0xff2a1a, 0.18, 0.12, 0.2, -13.62, 4.4, 1.2);
  VH_box(L, 0x2aff5a, 0.18, 0.12, 0.2, 13.62, 4.4, 1.2);
  VH_box(L, 0xffffff, 0.14, 0.14, 0.14, 0, 3.24, -13.5);
  for (const s of [-1, 1]) VH_box(S, 0xffffff, 0.16, 0.16, 0.16, s * 13.64, 4.4, 0.7);
  VH_box(S, 0xff2a1a, 0.2, 0.12, 0.2, 0, 3.86, -3);
  VH_box(S, 0xff2a1a, 0.2, 0.12, 0.2, 0, 0.98, -2.5);
  return { body: VH_build(B), prop: VH_build(P), gear: VH_build(G), nav: VH_build(L), strobe: VH_build(S) };
}
function AL_build() {
  AL.built = true;
  if (!AL_ON()) return;
  const G = AL_geos();
  const g = new THREE.Group(),
    body = new THREE.Mesh(
      G.body,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.18 }),
    );
  body.castShadow = true;
  g.add(body);
  AL.props = new THREE.InstancedMesh(
    G.prop,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    2,
  );
  g.add(AL.props);
  // at speed the blades are a faint grey disc, as they look to the eye
  AL.discMat = new THREE.MeshBasicMaterial({
    color: 0x2a2d31,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  AL.disc = new THREE.InstancedMesh(new THREE.CircleGeometry(1.95, 28), AL.discMat, 2);
  g.add(AL.disc);
  AL.gearM = new THREE.Mesh(G.gear, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  AL.gearM.castShadow = true;
  g.add(AL.gearM);
  AL.nav = new THREE.Mesh(G.nav, VH_MAT.glowNav);
  AL.strobe = new THREE.Mesh(G.strobe, VH_MAT.glowNav);
  g.add(AL.nav, AL.strobe);
  // the landing lights in the wing roots: a bright point you pick out miles off on a night approach
  AL.lamp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: TX.glow,
      color: 0xfff6e6,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
      fog: false, // (a light, not a lit thing: the haze dims it a little, not to nothing)
      toneMapped: false,
    }),
  );
  // (its centre just ahead of the nose, so the fuselage does not hide it)
  AL.lamp.position.set(0, 2.3, 14.4);
  g.add(AL.lamp);
  // the push-back tug: a low yellow tractor with its cab off to one side and a tow bar to the nose wheel
  AL.tug = new THREE.Mesh(
    AL_tugGeo(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
  );
  AL.tug.castShadow = true;
  AL.tug.visible = false;
  scene.add(AL.tug);
  for (const m of [body, AL.props, AL.disc, AL.gearM, AL.nav, AL.strobe, AL.lamp]) m.frustumCulled = false;
  g.visible = false;
  scene.add(g);
  AL.g = g;
}
// the runway and the points along it, eastbound (+x) for landing and westbound for take-off
const AL_R = () => AIRPORT.rwy;
function AL_runwayBusy() {
  const R = AL_R();
  const on = (x, z) => x > R.x0 - 25 && x < R.x1 + 25 && Math.abs(z - R.z) < R.w / 2 + 6;
  const me = playerXYZ();
  if (!PL.indoor && on(me.x, me.z) && (me.y || 0) < 30) return true;
  for (const v of VEHICLES) if (!v.dead && on(v.pos.x, v.pos.z) && v.pos.y < 30) return true;
  return false;
}
// anyone in its way on the ground: the player or a vehicle within its stopping distance (and 40 m more) ahead,
// a wingspan across
function AL_blocked() {
  const ahead = 40 + (AL.spd * AL.spd) / 16;
  const fx = Math.sin(AL.h),
    fz = Math.cos(AL.h),
    hit = (x, z) => {
      const dx = x - AL.x,
        dz = z - AL.z,
        a = dx * fx + dz * fz;
      return a > -4 && a < ahead && Math.abs(-dx * fz + dz * fx) < 16;
    },
    me = playerXYZ();
  if (!PL.indoor && (me.y || 0) < 8 && hit(me.x, me.z)) return true;
  for (const v of VEHICLES) if (!v.dead && v.pos.y < 8 && hit(v.pos.x, v.pos.z)) return true;
  return false;
}
// the stand by the terminal (nose in towards it) and the taxi routes to and from it, by the east taxiway
function AL_ways() {
  const A = AIRPORT.rect,
    R = AL_R(),
    cx = A.x1 - 50, // the east taxiway's centre line
    tz = A.z0 + 66, // the taxi line along the apron
    sx = A.x0 + 200,
    sz = A.z0 + 56; // (room for the tug between its nose and the terminal)
  return {
    stand: [sx, sz, Math.PI],
    // off the runway to the left at the east end, up the taxiway, left along the apron, right into the stand
    arr: [
      [cx - 12, R.z],
      [cx, R.z - 14],
      [cx, tz + 16],
      [cx - 16, tz],
      [sx + 17, tz],
      [sx, sz, Math.PI],
    ],
    // after the push back: east along the apron, right down the taxiway, right onto the runway, lined up west
    dep: [
      [sx + 24, tz],
      [cx - 16, tz],
      [cx, tz + 16],
      [cx, R.z - 16],
      [cx - 16, R.z],
      [cx - 36, R.z],
    ],
  };
}
function AL_start(mode) {
  const R = AL_R(),
    me = playerXYZ(),
    W = AL_ways();
  if (mode === 'gate') {
    // already on the stand, turning round for its next flight (not where you can see it appear)
    const [x, z, h] = W.stand;
    if (Math.hypot(me.x - x, me.z - z) < 650 && TR_inView(x, z, 0.1)) return false;
    Object.assign(AL, {
      st: 'gate',
      t: 0,
      turn: rand(30, 80),
      x,
      y: 0,
      z,
      h,
      pitch: 0,
      roll: 0,
      spd: 0,
      gear: 1,
      pow: 0,
    });
  } else {
    const d = 4300;
    Object.assign(AL, {
      st: 'arr',
      t: 0,
      x: R.x0 + 30 - d,
      y: d * AL_GLIDE,
      z: R.z,
      h: Math.PI / 2,
      pitch: 0.03,
      roll: 0,
      spd: 74,
      gear: 0,
      pow: 0.55,
    });
  }
  AL.tugSt = '';
  AL.g.visible = true;
  return true;
}
function AL_end() {
  AL.st = '';
  if (AL.g) AL.g.visible = false;
  AL.tugSt = '';
  AL.next = rand(110, 220);
  AL_sound(0, 0);
}
const AL_E = new THREE.Euler(0, 0, 0, 'YXZ'),
  AL_E2 = new THREE.Euler(),
  AL_M = new THREE.Matrix4(),
  AL_Q = new THREE.Quaternion(),
  AL_P = new THREE.Vector3(),
  AL_S = new THREE.Vector3(1, 1, 1);
// following a taxi route: at a walking-pace-and-a-bit 7 m/s on the straights, slower through the turns, turning
// on an 11 m radius, settling onto the stand's heading in the last few metres; held for anything in the way
function AL_taxi(dt) {
  const P = AL.path,
    w = P[AL.pi],
    last = AL.pi === P.length - 1,
    dx = w[0] - AL.x,
    dz = w[1] - AL.z,
    d = Math.hypot(dx, dz),
    // (onto a stand, it steers for a point on the stand's centre line that closes in as it does, so it comes in
    // straight and square)
    k = last && w[2] !== undefined ? d * 0.75 : 0,
    err = wrapA(Math.atan2(dx - Math.sin(w[2] || 0) * k, dz - Math.cos(w[2] || 0) * k) - AL.h);
  let want = last ? Math.min(7, d * 0.4 + 0.4) : 7;
  if (Math.abs(err) > 0.3) want = Math.min(want, 4);
  if (AL_blocked()) want = 0;
  AL.spd += clamp(want - AL.spd, -dt * 3.5, dt * 1.2);
  const rate = Math.max(AL.spd, 0) / 11;
  AL.h += clamp(err, -rate * dt, rate * dt);
  AL.x += Math.sin(AL.h) * AL.spd * dt;
  AL.z += Math.cos(AL.h) * AL.spd * dt;
  AL.pitch += (0 - AL.pitch) * Math.min(1, dt * 2);
  AL.pow += ((AL.spd < want - 0.5 ? 0.3 : 0.2) - AL.pow) * Math.min(1, dt);
  // (a waypoint counts once it is close or behind; the last once it is level with it)
  const along = dx * Math.sin(AL.h) + dz * Math.cos(AL.h);
  if (last ? d < 0.6 || (along < 0.1 && d < 3) : d < 5 || (Math.abs(err) > 1.6 && d < 14)) {
    if (!last) AL.pi++;
    else return true;
  }
  return false;
}
function AL_update(dt) {
  if (STATE !== 'play') return AL.snd && AL_sound(0, 0);
  if (!AL.built) {
    if (!LAZY_run(AL_build)) return;
  }
  if (!AL.g) return;
  const R = AL_R(),
    me = playerXYZ(),
    dAir = Math.hypot(me.x - (R.x0 + R.x1) / 2, me.z - R.z);
  AL_tugUpdate(dt);
  if (!AL.st) {
    if ((AL.next -= dt) > 0 || PL.indoor || dAir > 3200) return;
    AL.next = 20;
    // half the time one on the stand about to leave; otherwise one coming in
    if (!(Math.random() < 0.5 && AL_start('gate'))) AL_start('arr');
    return;
  }
  // gone if you have gone far away while it was on the ground, or once it has been stuck behind something
  // for a minute (and you are not looking)
  if (dAir > 4000 && AL.y < 1) return AL_end();
  AL.hold = (AL.st === 'taxi' || AL.st === 'dep') && Math.abs(AL.spd) < 0.1 ? (AL.hold || 0) + dt : 0;
  if (AL.hold > 60 && !TR_inView(AL.x, AL.z, 0.1)) return AL_end();
  AL.t += dt;
  const TD = R.x0 + 30, // the touchdown point (the aiming point, past the threshold)
    gy = 0;
  switch (AL.st) {
    case 'arr': {
      // on the glide path: slowing to the approach speed, gear down by 2.5 km out, nose a touch up
      const dist = TD - AL.x;
      AL.spd += clamp((dist > 1600 ? 66 : 58) - AL.spd, -dt * 1.5, dt * 1.5);
      AL.gear = Math.min(1, AL.gear + (dist < 2500 ? dt / 6 : 0));
      AL.x += AL.spd * dt;
      const want = gy + Math.max(0, dist) * AL_GLIDE;
      // the flare: the last few metres the sink rate eases off and the nose comes up (a short one: the
      // runway is short, and a long float would eat it up)
      if (want < 4) {
        AL.y = Math.max(gy, AL.y - Math.max(1.6, (AL.y - gy) * 0.9) * dt);
        AL.pitch += (0.085 - AL.pitch) * Math.min(1, dt * 1.5);
        AL.pow = Math.max(0.12, AL.pow - dt * 0.3);
      } else {
        AL.y = want;
        AL.pitch += (0.035 - AL.pitch) * Math.min(1, dt);
        AL.pow = 0.45;
      }
      // a car or you on the runway: go round
      if (dist > -20 && dist < 1600 && AL_runwayBusy()) {
        AL.st = 'go';
        AL.t = 0;
        break;
      }
      if (AL.y <= gy + 0.02 && dist < 0) {
        AL.st = 'roll';
        AL.t = 0;
        AL.y = gy;
        // the screech of the mains on the tarmac and a puff of rubber smoke from each
        const dc = Math.hypot(AL.x - camera.position.x, AL.z - camera.position.z);
        sfx('touchdown', dc * 0.5);
        for (const s of [-1, 1]) emit('tire', AL.x - 0.4, gy + 0.3, AL.z + s * 1.4, -8, 0.5, 0, 3);
      }
      break;
    }
    case 'roll': {
      // nose down, reverse thrust and brakes (hard: the runway is short) down to taxi speed
      AL.pitch += (0 - AL.pitch) * Math.min(1, dt * 1.8);
      AL.pow = AL.spd > 18 ? 0.85 : Math.max(0.2, AL.pow - dt * 0.5);
      // (maximum braking, about 0.8 g, if anything is in the way)
      if (AL_blocked()) AL.spd = Math.max(0, AL.spd - dt * 8);
      else AL.spd = Math.max(7, AL.spd - dt * (AL.spd > 15 ? 7 : 3.5));
      AL.x += Math.sin(AL.h) * AL.spd * dt;
      AL.z += Math.cos(AL.h) * AL.spd * dt;
      if (AL.spd <= 7.01 || AL.x > R.x1 - 50) {
        AL.st = 'taxi';
        AL.t = 0;
        AL.path = AL_ways().arr;
        AL.pi = 0;
        AL.out = false;
      }
      break;
    }
    case 'taxi': {
      if (!AL_taxi(dt)) break;
      AL.spd = 0;
      AL.t = 0;
      if (AL.out) {
        // lined up: on to the take-off
        AL.st = 'dep';
        AL.pow = 0.25;
      } else {
        AL.st = 'gate';
        AL.turn = rand(90, 180);
      }
      break;
    }
    case 'gate': {
      // on the stand: engines spinning down, then turning round; the tug comes to the nose before it leaves
      AL.pow = Math.max(0, AL.pow - dt * 0.12);
      AL.turn -= dt;
      if (AL.turn < 14 && !AL.tugSt) {
        AL.tugSt = 'hook';
        AL.tugT = 0;
      }
      if (AL.turn <= 0 && !AL_blocked2()) {
        AL.st = 'push';
        AL.t = 0;
      }
      break;
    }
    case 'push': {
      // pushed back by the tug, the tail swinging round so it ends up facing along the apron; the engines
      // start on the way back
      AL.spd = -1.5;
      AL.h -= (1.5 / 14) * dt;
      AL.x += Math.sin(AL.h) * AL.spd * dt;
      AL.z += Math.cos(AL.h) * AL.spd * dt;
      AL.pow = Math.min(0.2, AL.pow + dt * 0.03);
      if (AL.h <= Math.PI / 2) {
        AL.h = Math.PI / 2;
        AL.spd = 0;
        AL.st = 'start';
        AL.t = 0;
        AL.tugSt = 'off';
        AL.tugT = 0;
      }
      break;
    }
    case 'start': {
      // the tug unhooked and away: a moment, then taxiing out
      AL.pow = Math.min(0.22, AL.pow + dt * 0.05);
      if (AL.t > 6) {
        AL.st = 'taxi';
        AL.t = 0;
        AL.path = AL_ways().dep;
        AL.pi = 0;
        AL.out = true;
      }
      break;
    }
    case 'go': {
      // going round: full power, nose up, climbing away and the gear coming up
      AL.pow = 1;
      AL.pitch += (0.12 - AL.pitch) * Math.min(1, dt);
      AL.spd = Math.min(80, AL.spd + dt * 2.5);
      AL.y += AL.spd * 0.11 * dt;
      AL.x += AL.spd * dt;
      if (AL.t > 4) AL.gear = Math.max(0, AL.gear - dt / 6);
      if (AL.t === dt) toast('The airliner on final is going around: the runway is not clear.', 3000);
      if (AL.x > R.x1 + 4500) return AL_end();
      break;
    }
    case 'dep': {
      // lined up: engines to take-off power on the brakes, then the roll; rotate at about 95 knots
      AL.pow = Math.min(1, AL.pow + dt * 0.12);
      AL.h += wrapA(-Math.PI / 2 - AL.h) * Math.min(1, dt * 1.5);
      AL.z += (R.z - AL.z) * Math.min(1, dt * 0.6);
      // (it waits for the way to be clear before it rolls, and aborts the take-off below 100 knots)
      if (AL.spd < 40 && (AL_blocked() || (AL.spd < 1 && AL_runwayBusy()))) {
        AL.spd = Math.max(0, AL.spd - dt * 8);
        AL.t = Math.min(AL.t, 6);
        AL.pow = Math.min(AL.pow, 0.3);
      } else if (AL.t > 7) {
        AL.spd += dt * 4.3;
        AL.x += Math.sin(AL.h) * AL.spd * dt;
      }
      if (AL.spd > 46) AL.pitch += (0.13 - AL.pitch) * Math.min(1, dt * 1.2);
      if (AL.spd > 50) {
        AL.st = 'climb';
        AL.t = 0;
      }
      break;
    }
    case 'climb': {
      AL.pow = 1;
      AL.spd = Math.min(82, AL.spd + dt * 1.4);
      AL.pitch += ((AL.y > 400 ? 0.04 : 0.13) - AL.pitch) * Math.min(1, dt);
      AL.y += AL.spd * Math.sin(AL.pitch * 0.85) * dt;
      AL.x += Math.sin(AL.h) * AL.spd * dt;
      if (AL.y > 40) AL.gear = Math.max(0, AL.gear - dt / 6);
      if (AL.x < R.x0 - 5200) return AL_end();
      break;
    }
  }
  // place it
  const on = AL.y < 0.5;
  AL_E.set(-AL.pitch, AL.h, AL.roll);
  AL_P.set(AL.x, AL.y, AL.z);
  AL.g.position.copy(AL_P);
  AL.g.rotation.copy(AL_E);
  if (on && Math.abs(AL.spd) > 0.8) AL_hit(me);
  AL.gearM.visible = AL.gear > 0.02;
  AL.gearM.scale.set(1, Math.max(0.05, AL.gear), 1);
  AL.gearM.position.y = (1 - AL.gear) * 0.9;
  // the propellers: a blur at full power, still once shut down
  AL.propV =
    (AL.propV || 0) + ((AL.pow > 0.02 ? 3 + AL.pow * 24 : 0) - (AL.propV || 0)) * Math.min(1, dt * 0.6);
  AL.prop += AL.propV * dt;
  for (const s of [0, 1]) {
    AL_Q.setFromEuler(AL_E2.set(0, 0, AL.prop * (s ? 1 : -1)));
    AL.props.setMatrixAt(s, AL_M.compose(AL_P.set(s ? 4.1 : -4.1, 3.48, 4.25), AL_Q, AL_S));
    AL.disc.setMatrixAt(s, AL_M.compose(AL_P.set(s ? 4.1 : -4.1, 3.48, 4.27), AL_Q.identity(), AL_S));
  }
  AL.props.instanceMatrix.needsUpdate = AL.disc.instanceMatrix.needsUpdate = true;
  // (the blades themselves fade as the disc comes up: at full power you see the blur, not six hard lines)
  AL.discMat.opacity = 0.2 * clamp((AL.pow - 0.08) * 3, 0, 1);
  AL.disc.visible = AL.discMat.opacity > 0.01;
  AL.props.visible = AL.pow < 0.6;
  // lights: the navigation lights and the flashing strobes and beacons on whenever the engines are running
  AL.nav.visible = AL.pow > 0.05;
  AL.strobe.visible = AL.pow > 0.05 && (performance.now() / 1000) % 1.1 < 0.08;
  // the landing lights: on below 3000 m out and through the roll, at night and on dark days
  const lamp =
    (AL.st === 'arr' && AL.x > R.x0 - 3000) ||
    AL.st === 'roll' ||
    AL.st === 'dep' ||
    (AL.st === 'taxi' && NIGHTF > 0.3) ||
    (AL.st === 'climb' && AL.y < 300) ||
    AL.st === 'go';
  const dl = Math.hypot(AL.x - camera.position.x, AL.y - camera.position.y, AL.z - camera.position.z);
  AL.lamp.material.opacity = lamp ? clamp(0.25 + NIGHTF, 0, 1) * (1 - 0.5 * clamp(dl / 4000, 0, 1)) : 0;
  AL.lamp.visible = AL.lamp.material.opacity > 0;
  // (seen from ahead it stays a few pixels across however far away, as a real one does; from the side or
  // behind, the beam points away and it is much smaller)
  const face =
    ((camera.position.x - AL.x) * Math.sin(AL.h) + (camera.position.z - AL.z) * Math.cos(AL.h)) / (dl || 1);
  const sc = (3 + dl * 0.012) * (0.3 + 0.7 * clamp(face, 0, 1));
  AL.lamp.scale.set(sc, sc, 1);
  // the sound: a deep propeller drone and the turbines' rush, carried a long way
  const dc = Math.hypot(AL.x - camera.position.x, AL.y - camera.position.y, AL.z - camera.position.z);
  AL_sound(dc, AL.pow);
}
function AL_tugGeo() {
  const T = VH_geo(),
    Y = 0xf0b414,
    D = 0x23262a,
    K = 0x121212,
    M = 0x8f959c;
  // (its +z towards the aircraft)
  VH_box(T, Y, 2.3, 0.72, 4.4, 0, 0.8, 0);
  VH_box(T, D, 2.34, 0.16, 4.44, 0, 0.5, 0);
  VH_box(T, D, 2.0, 0.3, 0.12, 0, 0.75, 2.22);
  VH_box(T, Y, 1.0, 0.82, 1.3, 0.62, 1.57, -1.25);
  VH_box(T, D, 1.02, 0.42, 1.12, 0.62, 1.66, -1.25);
  VH_box(T, Y, 1.08, 0.08, 1.38, 0.62, 2.02, -1.25);
  VH_box(T, 0xff8a1a, 0.16, 0.12, 0.16, 0.62, 2.11, -1.25);
  for (const x of [-1.06, 1.06])
    for (const z of [-1.45, 1.45]) VH_cyl(T, K, 0.42, 0.42, 0.34, x, 0.42, z, 0, 0, Math.PI / 2, 12);
  VH_box(T, M, 0.14, 0.14, 2.7, 0, 0.5, 3.55);
  VH_box(T, M, 0.5, 0.1, 0.2, 0, 0.5, 4.85);
  return VH_build(T);
}
// the tug: driving out to the nose before the push back, on the nose through it, and off back to its spot
const AL_TUGD = 15.9; // its centre from the aircraft's, ahead of the nose
function AL_tugUpdate(dt) {
  const T = AL.tug;
  if (!T) return;
  const A = AIRPORT.rect,
    home = [A.x0 + 232, A.z0 + 43, Math.PI / 2],
    fx = Math.sin(AL.h),
    fz = Math.cos(AL.h),
    nx = AL.x + fx * AL_TUGD,
    nz = AL.z + fz * AL_TUGD,
    nh = AL.h + Math.PI;
  T.visible = true;
  AL.tugT = (AL.tugT || 0) + dt;
  let x, z, h;
  // (parked on its spot by the terminal between flights)
  if (!AL.tugSt) [x, z, h] = home;
  else if (AL.st === 'push' || (AL.tugSt === 'hook' && AL.tugT > 9)) [x, z, h] = [nx, nz, nh];
  else {
    // a straight run between its spot and the nose, turning to face where it is going, then the way it ends
    const out = AL.tugSt === 'hook',
      k = sstep(0, 9, AL.tugT),
      a = out ? home : [nx, nz, nh],
      b = out ? [nx, nz, nh] : home;
    x = a[0] + (b[0] - a[0]) * k;
    z = a[1] + (b[1] - a[1]) * k;
    const run = Math.atan2(b[0] - a[0], b[1] - a[1]);
    h = k < 0.75 ? run : run + wrapA(b[2] - run) * sstep(0.75, 1, k);
    if (!out && AL.tugT > 9) [x, z, h] = home;
  }
  T.position.set(x, 0, z);
  T.rotation.set(0, h, 0);
}
// pushing back: no one behind it
function AL_blocked2() {
  const fx = Math.sin(AL.h),
    fz = Math.cos(AL.h),
    hit = (x, z) => {
      const dx = x - AL.x,
        dz = z - AL.z,
        a = dx * fx + dz * fz;
      return a < -8 && a > -45 && Math.abs(-dx * fz + dz * fx) < 18;
    },
    me = playerXYZ();
  if (!PL.indoor && (me.y || 0) < 8 && hit(me.x, me.z)) return true;
  for (const v of VEHICLES) if (!v.dead && v.pos.y < 8 && hit(v.pos.x, v.pos.z)) return true;
  return false;
}
// you on foot, under its nose or wheels or in its propellers as it moves: thrown aside and badly hurt (once)
function AL_hit(me) {
  if (PL.veh || PL.indoor || (me.y || 0) > 4 || PL.knock > 0) return;
  const fx = Math.sin(AL.h),
    fz = Math.cos(AL.h),
    dx = me.x - AL.x,
    dz = me.z - AL.z,
    a = dx * fx + dz * fz,
    l = -dx * fz + dz * fx,
    body = a > -13 && a < 13.6 && Math.abs(l) < 1.7,
    prop = a > 3.4 && a < 5.2 && Math.abs(Math.abs(l) - 4.1) < 2;
  if (!body && !prop) return;
  const s = l < 0 ? -1 : 1,
    px = fz * s,
    pz = -fx * s,
    f = 5 + AL.spd * 0.5;
  PLR_knock(fx * AL.spd * 0.6 + px * f, fz * AL.spd * 0.6 + pz * f, 4 + AL.spd * 0.1, 2.4, 5);
  sfx('impact', 0);
  hurt(prop ? 100 : Math.round(clamp(10 + AL.spd * 2.2, 15, 100)), 'Hit by an airliner');
}
// the drone, built on first use: a buzz at the blade-passing note and a rush of filtered noise
function AL_sound(d, pow) {
  if (!AC || !NOISE) return;
  if (!AL.snd) {
    if (!pow) return;
    const out = AC.createGain();
    out.gain.value = 0;
    out.connect(UI_BUS.ambLP);
    const o = AC.createOscillator(),
      lp = AC.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.value = 96;
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    o.connect(lp).connect(out);
    o.start();
    const n = AC.createBufferSource(),
      bp = AC.createBiquadFilter();
    n.buffer = NOISE;
    n.loop = true;
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.6;
    const ng = AC.createGain();
    ng.gain.value = 1.6;
    n.connect(bp).connect(ng).connect(out);
    n.start();
    AL.snd = { out, o, lp };
  }
  const f = clamp(1 - d / 2200, 0, 1),
    v = pow > 0.01 ? 0.13 * f * f * (0.35 + 0.65 * pow) : 0,
    t = AC.currentTime;
  AL.snd.out.gain.setTargetAtTime(v, t, 0.25);
  AL.snd.o.frequency.setTargetAtTime(70 + 40 * pow, t, 0.4);
  AL.snd.lp.frequency.setTargetAtTime(250 + 500 * f, t, 0.4);
}
