// The rider: a jockey drawn from 15 joints. In the saddle the joints follow a riding pose (crouch at
// a gallop, poke with the padded lance, kick out, duck). Knocked off, the same joints become a ragdoll:
// points joined by sticks, thrown by the hit, tumbling over the real ground. Then they climb back on.

import { C } from './sim.js';
const REIN_N = 8; // segments along each rein
const _rd = new THREE.Vector3(),
  _rs = new THREE.Vector3(),
  _rn = new THREE.Vector3(),
  _rp = new THREE.Vector3();

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const FWD = V(0, 0, 1);

export const SILKS = [
  { name: 'Red', a: 0xd93a3a, b: 0xf6f0e4 },
  { name: 'Blue', a: 0x2f6fdb, b: 0xf2c230 },
  { name: 'Yellow', a: 0xf2c230, b: 0x2a2a2a },
  { name: 'Green', a: 0x2fa65a, b: 0xf6f0e4 },
  { name: 'Purple', a: 0x8a4fd6, b: 0xf2c230 },
  { name: 'Orange', a: 0xf07d2a, b: 0x1f3b73 },
  { name: 'Pink', a: 0xe85aa7, b: 0xf6f0e4 },
  { name: 'Teal', a: 0x22a7a7, b: 0x1d1d1d },
];
const SKIN = [0xe2b08a, 0xc68b62, 0x8d5a3b, 0xf0c9a5, 0xa86f48];

// joints
const HEAD = 0,
  CHEST = 1,
  PELVIS = 2,
  LSH = 3,
  RSH = 4,
  LEL = 5,
  REL = 6,
  LHA = 7,
  RHA = 8,
  LHIP = 9,
  RHIP = 10,
  LKN = 11,
  RKN = 12,
  LFT = 13,
  RFT = 14,
  GRIP = 15,
  TIP = 16;
const NJ = 17;
const STICKS = [
  [HEAD, CHEST],
  [CHEST, PELVIS],
  [CHEST, LSH],
  [CHEST, RSH],
  [LSH, RSH],
  [LSH, PELVIS],
  [RSH, PELVIS],
  [PELVIS, LHIP],
  [PELVIS, RHIP],
  [LHIP, RHIP],
  [LSH, LHIP],
  [RSH, RHIP],
  [LSH, RHIP],
  [RSH, LHIP],
  [HEAD, LSH],
  [HEAD, RSH],
  [LSH, LEL],
  [LEL, LHA],
  [RSH, REL],
  [REL, RHA],
  [LHIP, LKN],
  [LKN, LFT],
  [RHIP, RKN],
  [RKN, RFT],
  [GRIP, TIP],
];
const RAD = [
  0.11, 0.12, 0.12, 0.07, 0.07, 0.05, 0.05, 0.05, 0.05, 0.08, 0.08, 0.06, 0.06, 0.06, 0.06, 0.04, 0.06,
];

function cyl(rStart, rEnd, mat, seg = 8) {
  const g = new THREE.CylinderGeometry(rEnd, rStart, 1, seg, 1);
  g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}
const _d = V();
function place(mesh, a, b) {
  mesh.position.copy(a);
  _d.subVectors(b, a);
  const len = _d.length() || 1e-4;
  mesh.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / len));
  mesh.scale.set(1, len, 1);
}
const _u = V(),
  _w = V();
function ik(a, t, l1, l2, pole, out) {
  _u.subVectors(t, a);
  let c = _u.length();
  const maxC = l1 + l2 - 0.002;
  if (c > maxC) {
    _u.multiplyScalar(maxC / c);
    t.copy(a).add(_u);
    c = maxC;
  }
  c = Math.max(c, 0.05);
  _u.normalize();
  _w.copy(pole).addScaledVector(_u, -pole.dot(_u)).normalize();
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + c * c - l2 * l2) / (2 * l1 * c)));
  return out
    .copy(a)
    .addScaledVector(_u, l1 * cosA)
    .addScaledVector(_w, l1 * Math.sqrt(1 - cosA * cosA));
}

const _m = new THREE.Matrix4(),
  _bx = V(),
  _by = V(),
  _bz = V(),
  _t = V(),
  _s = V(),
  _a = V(),
  _b = V();

/* A human ear, from the anatomy: the curled outer rim (helix) opening toward the face, the inner ridge
   (antihelix), the bowl between them, the little tragus flap in front of the canal and the soft lobe
   below; built flat in its own plane, tilted back a little and turned to face out from the head.
   f is which way the face is in the ear's own x (-1 for the right ear, +1 for the left). */
function earGeometry(f) {
  const half = (2 - 1.45) * Math.PI * 0.5; // half the gap in the rim, facing the cheek
  const open = f < 0 ? Math.PI : 0;
  const parts = [
    new THREE.TorusGeometry(0.021, 0.0055, 5, 14, 1.45 * Math.PI).rotateZ(open + half).scale(1, 1.4, 1),
    new THREE.SphereGeometry(1, 8, 6).scale(0.019, 0.028, 0.006).translate(0, 0, -0.002),
    new THREE.TorusGeometry(0.011, 0.004, 4, 10, Math.PI)
      .rotateZ(open + Math.PI / 2)
      .scale(1, 1.3, 1)
      .translate(-f * 0.003, 0.003, 0.003),
    new THREE.SphereGeometry(0.0095, 7, 5).translate(f * 0.004, -0.03, 0), // lobe
    new THREE.SphereGeometry(0.005, 5, 4).translate(f * 0.016, -0.006, 0.003), // tragus
  ];
  return parts.map((g) =>
    g
      .rotateZ(f * 0.15)
      .rotateY(-f * Math.PI * 0.5)
      .translate(-f * 0.097, -0.024, -0.008),
  );
}
function faceGeometry() {
  const parts = [
    new THREE.SphereGeometry(0.1, 14, 10),
    // the nose: bridge, rounded tip and the two wings around the nostrils
    // (overlapping, so they read as one wedge from bridge to tip, not separate balls)
    new THREE.SphereGeometry(1, 8, 6).scale(0.012, 0.03, 0.016).rotateX(-0.35).translate(0, -0.028, 0.093),
    new THREE.SphereGeometry(0.0115, 8, 6).translate(0, -0.044, 0.1),
    new THREE.SphereGeometry(0.0082, 6, 5).translate(0.0105, -0.047, 0.094),
    new THREE.SphereGeometry(0.0082, 6, 5).translate(-0.0105, -0.047, 0.094),
    ...earGeometry(-1),
    ...earGeometry(1),
  ];
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  let base = 0;
  for (const q of parts) {
    const P = q.attributes.position,
      N = q.attributes.normal,
      U = q.attributes.uv;
    for (let k = 0; k < P.count; k++) {
      pos.push(P.getX(k), P.getY(k), P.getZ(k));
      nor.push(N.getX(k), N.getY(k), N.getZ(k));
      uv.push(U.getX(k), U.getY(k));
    }
    for (let k = 0; k < q.index.count; k++) idx.push(q.index.getX(k) + base);
    base += P.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export class Rider {
  constructor(silkIndex = 0, skinIndex = 0) {
    const silk = SILKS[silkIndex % SILKS.length];
    this.silk = silk;
    const shirt = new THREE.MeshStandardMaterial({ color: silk.a, roughness: 0.55 });
    const sleeve = new THREE.MeshStandardMaterial({ color: silk.b, roughness: 0.55 });
    const pants = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.8 });
    const boots = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.4 });
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[skinIndex % SKIN.length], roughness: 0.7 });
    const wood = new THREE.MeshStandardMaterial({ color: 0xb8854c, roughness: 0.6 });
    const pad = new THREE.MeshStandardMaterial({ color: silk.b, roughness: 0.9 });
    this.mats = [shirt, sleeve, pants, boots, skin, wood, pad];
    const g = (this.group = new THREE.Group());

    // torso: a tapered, flattened body from pelvis to chest with rounded shoulders and seat (a plain
    // cylinder showed flat ends and read as a tin can on the horse from behind)
    const tg = new THREE.LatheGeometry(
      [
        [0, 0],
        [0.11, 0.005],
        [0.148, 0.06],
        [0.165, 0.4],
        [0.186, 0.72],
        [0.19, 0.81],
        [0.176, 0.91],
        [0.135, 0.975],
        [0.06, 1],
        [0, 1],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      14,
    );
    tg.scale(1, 1, 0.68);
    this.torso = new THREE.Mesh(tg, shirt);
    this.torso.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.18, 0.1, 12, 1), sleeve);
    stripe.geometry.scale(1, 1, 0.69);
    stripe.position.y = 0.55;
    this.torso.add(stripe);
    const seatM = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), pants);
    seatM.scale.set(1, 0.7, 0.8);
    this.seat = seatM;
    // head, helmet with a peak, goggles
    this.head = new THREE.Group();
    // the face carries a nose and real ears, all merged into its one mesh (no extra draw calls)
    const face = new THREE.Mesh(faceGeometry(), skin);
    face.castShadow = true;
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      shirt,
    );
    helmet.position.y = 0.015;
    helmet.castShadow = true;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), sleeve);
    pom.position.y = 0.13;
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.015, 0.09), shirt);
    peak.position.set(0, 0.02, 0.12);
    peak.rotation.x = 0.15;
    const goggles = new THREE.Mesh(
      new THREE.TorusGeometry(0.098, 0.018, 5, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.2, metalness: 0.4 }),
    );
    goggles.position.set(0, -0.0, 0.01);
    goggles.rotation.set(0, 0, 0);
    goggles.rotation.x = -Math.PI / 2 + 0.05;
    goggles.rotation.z = Math.PI;
    this.head.add(face, helmet, pom, peak, goggles);

    this.parts = {
      uaL: cyl(0.055, 0.045, sleeve),
      uaR: cyl(0.055, 0.045, sleeve),
      faL: cyl(0.045, 0.04, shirt),
      faR: cyl(0.045, 0.04, shirt),
      thL: cyl(0.085, 0.06, pants),
      thR: cyl(0.085, 0.06, pants),
      shL: cyl(0.058, 0.05, boots),
      shR: cyl(0.058, 0.05, boots),
      lance: cyl(0.03, 0.022, wood, 7),
    };
    this.handL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), skin);
    this.handR = this.handL.clone();
    this.kneeL = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), pants);
    this.kneeR = this.kneeL.clone();
    this.footL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.22), boots);
    this.footR = this.footL.clone();
    this.padTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), pad);
    this.padTip.castShadow = true;
    g.add(
      this.torso,
      seatM,
      this.head,
      this.handL,
      this.handR,
      this.kneeL,
      this.kneeR,
      this.footL,
      this.footR,
      this.padTip,
    );
    for (const k in this.parts) g.add(this.parts[k]);
    // reins: flat leather straps, as real ones are (they were 1-pixel lines), each a thin ribbon that sags
    // between the bit and the hand; both in one mesh, rebuilt every frame
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * (REIN_N + 1) * 2 * 3), 3));
    rg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(2 * (REIN_N + 1) * 2 * 3), 3));
    const ri = [];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < REIN_N; i++) {
        const a = (r * (REIN_N + 1) + i) * 2;
        ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    rg.setIndex(ri);
    this.reins = new THREE.Mesh(
      rg,
      new THREE.MeshStandardMaterial({ color: 0x3a2412, roughness: 0.55, side: THREE.DoubleSide }),
    );
    this.reins.frustumCulled = false;
    g.add(this.reins);

    this.j = Array.from({ length: NJ }, () => V());
    this.o = Array.from({ length: NJ }, () => V()); // previous positions (ragdoll)
    this.pose = Array.from({ length: NJ }, () => V());
    this.rest = new Float32Array(STICKS.length);
    this.rag = false;
    this.ragT = 0;
    this.sway = 0;
    this.swayV = 0;
    this.lean = 0.3;
    this.pokeAmt = 0;
    this.lastState = 'ride';
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => o.geometry && o.geometry.dispose());
    for (const m of this.mats) m.dispose();
  }

  flinch(amount) {
    this.swayV += amount;
  }

  /** The riding pose in saddle space (x = horse's left, y up, z forward), written to this.pose. */
  ridePose(r, horse, t, race) {
    const P = this.pose;
    const speed = Math.hypot(r.vx, r.vz);
    const gallop = Math.min(1, Math.max(0, (speed - 6) / 9));
    const duck = r.duckT > 0 ? 1 : 0;
    // sitting up at a walk; at a gallop up off the saddle in a jockey's crouch, back nearly flat
    let lean = 0.22 + gallop * 1.08 + duck * (0.45 - gallop * 0.25);
    if (r.air) lean += 0.12;
    this.lean += (lean - this.lean) * 0.25;
    lean = this.lean;
    // wobble when the seat is shaky
    const shaky =
      (1 - r.balance) * 0.22 * Math.sin(t * 9 + r.id) + (r.stagger > 0 ? Math.sin(t * 22) * 0.1 : 0);
    const sway = this.sway + shaky;
    // posting at the trot (up and down with the stride), standing in the irons at a gallop
    const trot = speed > 3.2 && speed < 7.5 ? Math.max(0, Math.sin(horse.phase * Math.PI * 4)) * 0.07 : 0;
    const rise = gallop * 0.2 * (1 - duck * 0.5) + trot * (1 - gallop);
    P[PELVIS].set(0, 0.1 + rise, -0.04 - rise * 0.35);
    _t.set(-Math.cos(lean) * Math.sin(sway), Math.cos(lean) * Math.cos(sway), Math.sin(lean)).normalize();
    _s.set(Math.cos(sway), Math.sin(sway), 0); // to the rider's left
    P[CHEST].copy(P[PELVIS]).addScaledVector(_t, 0.5);
    P[LSH].copy(P[CHEST]).addScaledVector(_s, 0.19).addScaledVector(_t, -0.05);
    P[RSH].copy(P[CHEST]).addScaledVector(_s, -0.19).addScaledVector(_t, -0.05);
    _a.copy(_t)
      .multiplyScalar(0.55)
      .add(_b.set(0, 0.5, 0.28))
      .normalize();
    P[HEAD].copy(P[CHEST]).addScaledVector(_a, 0.25);
    P[LHIP].copy(P[PELVIS]).addScaledVector(_s, 0.11).y -= 0.04;
    P[RHIP].copy(P[PELVIS]).addScaledVector(_s, -0.11).y -= 0.04;
    // feet in short stirrups beside the horse's shoulders, knees bent up by the withers; a kick swings
    // one leg out
    P[LFT].set(0.33, -0.34, 0.06);
    P[RFT].set(-0.33, -0.34, 0.06);
    if (r.kickT >= 0) {
      const k = r.kickT < 0.2 ? r.kickT / 0.2 : Math.max(0, 1 - (r.kickT - 0.2) / 0.3);
      const F = r.kickSide > 0 ? P[LFT] : P[RFT];
      F.lerp(_a.set(r.kickSide * 1.05, -0.12, 0.15), k);
    }
    // hands: left on the reins, right holds the lance
    // the rein hand rides low on the neck, pushing forward with the stride at a gallop
    const pushK = gallop * Math.sin(horse.phase * Math.PI * 2) * 0.05;
    P[LHA].set(0.09, 0.12 + (1 - gallop) * 0.12 - duck * 0.05, 0.42 + gallop * 0.2 + pushK);
    P[RHA].set(-0.24, 0.28, 0.3 + gallop * 0.08);
    // lance: carried forward and up; on a poke it pulls back, then thrusts at the target
    let dir = _b.set(-0.12, 0.42, 1).normalize();
    if (r.pokeT >= 0 && race) {
      const W = 0.3;
      const side = r.pokeSide;
      if (r.pokeT < W) {
        const k = r.pokeT / W;
        P[RHA].lerp(_a.set(-0.28, 0.42, 0.02), k);
        dir.set(side * 0.35, 0.35 + k * 0.1, 1).normalize();
      } else {
        const k = Math.min(1, (r.pokeT - W) / 0.09);
        P[RHA].lerp(_a.set(side > 0 ? 0.25 : -0.55, 0.38, 0.62), k);
        const tgt = r.pokeTarget >= 0 ? race.riders[r.pokeTarget] : null;
        if (tgt) {
          // aim at the target's chest, in saddle space
          _a.set(tgt.x, tgt.y + 2.1, tgt.z);
          horse.saddle.worldToLocal(_a);
          dir.copy(_a).sub(P[RHA]).normalize();
        } else dir.set(side * 0.8, 0.1, 1).normalize();
      }
    }
    P[GRIP].copy(P[RHA]).addScaledVector(dir, -0.55);
    P[TIP].copy(P[RHA]).addScaledVector(dir, 1.9);
    if (duck) {
      P[HEAD].y -= 0.05;
    }
    // elbows and knees
    ik(P[LSH], P[LHA], 0.29, 0.28, _a.set(0.6, -1, -0.4).normalize(), P[LEL]);
    ik(P[RSH], P[RHA], 0.29, 0.28, _a.set(-0.6, -1, -0.4).normalize(), P[REL]);
    ik(P[LHIP], P[LFT], 0.42, 0.44, _a.set(0.25, 0.2, 1).normalize(), P[LKN]);
    ik(P[RHIP], P[RFT], 0.42, 0.44, _a.set(-0.25, 0.2, 1).normalize(), P[RKN]);
    // saddle space to world
    horse.saddle.updateWorldMatrix(true, false);
    for (let i = 0; i < NJ; i++) P[i].applyMatrix4(horse.saddle.matrixWorld);
  }

  startRagdoll(r, dx, dz) {
    this.rag = true;
    this.ragT = 0;
    const kick = 3.2;
    const vx = r.vx * 0.9 + dx * kick,
      vz = r.vz * 0.9 + dz * kick,
      vy = 2.6;
    const dt = 1 / 60;
    for (let i = 0; i < NJ; i++) {
      this.o[i].copy(this.j[i]);
      // spin a little: the upper body goes faster than the legs
      const up = i <= RHA || i >= GRIP ? 1.25 : 0.8;
      this.o[i].x -= vx * dt * up;
      this.o[i].y -= vy * dt * (i === HEAD ? 1.3 : 1);
      this.o[i].z -= vz * dt * up;
    }
    for (let k = 0; k < STICKS.length; k++) {
      const [a, b] = STICKS[k];
      this.rest[k] = this.j[a].distanceTo(this.j[b]);
    }
  }

  stepRagdoll(dt, ground) {
    const J = this.j,
      O = this.o;
    const h = Math.min(dt, 1 / 30);
    const g = 9.8 * h * h;
    for (let i = 0; i < NJ; i++) {
      const p = J[i],
        o = O[i];
      const vx = (p.x - o.x) * 0.995,
        vy = (p.y - o.y) * 0.995,
        vz = (p.z - o.z) * 0.995;
      o.copy(p);
      p.x += vx;
      p.y += vy - g;
      p.z += vz;
    }
    for (let it = 0; it < 8; it++) {
      for (let k = 0; k < STICKS.length; k++) {
        const [a, b] = STICKS[k];
        const A = J[a],
          B = J[b];
        _d.subVectors(B, A);
        const len = _d.length() || 1e-5;
        const diff = ((len - this.rest[k]) / len) * 0.5;
        A.addScaledVector(_d, diff);
        B.addScaledVector(_d, -diff);
      }
      // knees and elbows can't fold flat
      for (const [a, b, min] of [
        [LHIP, LFT, 0.45],
        [RHIP, RFT, 0.45],
        [LSH, LHA, 0.25],
        [RSH, RHA, 0.25],
        [HEAD, PELVIS, 0.6],
      ]) {
        const A = J[a],
          B = J[b];
        _d.subVectors(B, A);
        const len = _d.length() || 1e-5;
        if (len < min) {
          const diff = ((len - min) / len) * 0.5;
          A.addScaledVector(_d, diff);
          B.addScaledVector(_d, -diff);
        }
      }
      for (let i = 0; i < NJ; i++) {
        const p = J[i];
        const gy = ground(p.x, p.z) + RAD[i];
        if (p.y < gy) {
          p.y = gy;
          // friction: the ground grabs whatever touches it
          const o = O[i];
          o.x += (p.x - o.x) * 0.35;
          o.z += (p.z - o.z) * 0.35;
          if (o.y < p.y - 0.001) o.y += (p.y - o.y) * 0.6;
        }
      }
    }
  }

  update(r, horse, dt, t, ground, race) {
    // settle the sway spring
    this.swayV += -this.sway * 60 * dt - this.swayV * 8 * dt;
    this.sway += this.swayV * dt;
    this.sway = Math.max(-0.6, Math.min(0.6, this.sway));

    const fallen = r.state === 'fallen';
    if (fallen && !this.rag) this.startRagdoll(r, this.fallDX || 0, this.fallDZ || 0);
    if (!fallen && this.rag) this.rag = false;
    if (this.rag) {
      this.ragT += dt;
      this.stepRagdoll(dt, ground);
      // the last moments: hop back up into the saddle
      // the last moments: up off the ground and a vault back into the saddle
      const left = C.fallT - r.fallT;
      const T = 0.85;
      if (left < T) {
        this.ridePose(r, horse, t, race);
        const e = Math.min(1, 1 - left / T);
        const k = e * e * (3 - 2 * e);
        for (let i = 0; i < NJ; i++) {
          this.j[i].lerp(this.pose[i], Math.min(1, k * 0.3 + (e > 0.93 ? 1 : 0)));
          this.j[i].y += Math.sin(Math.PI * e) * 0.09;
          this.o[i].copy(this.j[i]);
        }
      }
    } else {
      this.ridePose(r, horse, t, race);
      for (let i = 0; i < NJ; i++) this.j[i].copy(this.pose[i]);
    }
    this.draw(horse);
  }

  draw(horse) {
    const J = this.j;
    // torso basis: up from pelvis to chest, x across the shoulders
    _by.subVectors(J[CHEST], J[PELVIS]);
    const len = _by.length() || 0.5;
    _by.multiplyScalar(1 / len);
    _bx.subVectors(J[LSH], J[RSH]).normalize();
    _bz.crossVectors(_bx, _by).normalize();
    _bx.crossVectors(_by, _bz);
    _m.makeBasis(_bx, _by, _bz);
    this.torso.quaternion.setFromRotationMatrix(_m);
    this.torso.position.copy(J[PELVIS]);
    this.torso.scale.set(1, len * 1.08, 1);
    this.seat.position.copy(J[PELVIS]);
    this.seat.quaternion.copy(this.torso.quaternion);
    // head looks where the torso faces, tipped up when leaning so the eyes stay forward
    this.head.position.copy(J[HEAD]);
    _a.subVectors(J[HEAD], J[CHEST]).normalize();
    _bz.crossVectors(_bx, _a).normalize();
    // keep the face pointing forward-ish: blend the head's up between neck direction and world up
    _b.copy(_a)
      .lerp(UP, this.rag ? 0 : 0.6)
      .normalize();
    _bz.crossVectors(_bx, _b).normalize();
    const hx = _t.crossVectors(_b, _bz);
    _m.makeBasis(hx, _b, _bz);
    this.head.quaternion.setFromRotationMatrix(_m);
    const p = this.parts;
    place(p.uaL, J[LSH], J[LEL]);
    place(p.faL, J[LEL], J[LHA]);
    place(p.uaR, J[RSH], J[REL]);
    place(p.faR, J[REL], J[RHA]);
    place(p.thL, J[LHIP], J[LKN]);
    place(p.shL, J[LKN], J[LFT]);
    place(p.thR, J[RHIP], J[RKN]);
    place(p.shR, J[RKN], J[RFT]);
    place(p.lance, J[GRIP], J[TIP]);
    this.padTip.position.copy(J[TIP]);
    this.handL.position.copy(J[LHA]);
    this.handR.position.copy(J[RHA]);
    this.kneeL.position.copy(J[LKN]);
    this.kneeR.position.copy(J[RKN]);
    for (const [foot, a, b] of [
      [this.footL, LKN, LFT],
      [this.footR, RKN, RFT],
    ]) {
      foot.position.copy(J[b]);
      foot.position.y -= 0.02;
      // boots point the way the body faces
      _t.set(0, 0, 1).applyQuaternion(this.torso.quaternion).setY(0);
      if (_t.lengthSq() > 1e-4) foot.quaternion.setFromUnitVectors(FWD, _t.normalize());
    }
    // reins from the bit to the left hand (both reins meet in that hand)
    const rgeo = this.reins.geometry,
      pos = rgeo.attributes.position,
      nor = rgeo.attributes.normal;
    if (!this.rag && horse) {
      for (let r = 0; r < 2; r++) {
        horse.bitWorld(r, _a);
        _b.copy(J[LHA]);
        _b.x += r ? 0.012 : -0.012;
        const len = _a.distanceTo(_b),
          sag = Math.min(0.12, 0.09 * len);
        _rd.subVectors(_b, _a).normalize();
        _rs.crossVectors(_rd, UP);
        if (_rs.lengthSq() < 1e-6) _rs.set(1, 0, 0);
        _rs.normalize().multiplyScalar(0.011); // half the strap's width
        _rn.crossVectors(_rs, _rd).normalize();
        for (let i = 0; i <= REIN_N; i++) {
          const t = i / REIN_N;
          _rp.lerpVectors(_a, _b, t);
          _rp.y -= sag * 4 * t * (1 - t); // hangs in a shallow curve
          const k = (r * (REIN_N + 1) + i) * 2;
          pos.setXYZ(k, _rp.x - _rs.x, _rp.y - _rs.y, _rp.z - _rs.z);
          pos.setXYZ(k + 1, _rp.x + _rs.x, _rp.y + _rs.y, _rp.z + _rs.z);
          nor.setXYZ(k, _rn.x, _rn.y, _rn.z);
          nor.setXYZ(k + 1, _rn.x, _rn.y, _rn.z);
        }
      }
      this.reins.visible = true;
      pos.needsUpdate = nor.needsUpdate = true;
    } else this.reins.visible = false;
  }
}
