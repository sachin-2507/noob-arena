/* Palmora: dogs. Some of the people out walking have a dog with them on a lead: a medium-sized dog of a
   retriever's build (about 55 cm at the shoulder), golden, black, chocolate, cream or brindle, trotting at the
   walker's side a little ahead, stopping to sniff when they stop, barking at you when you come up close and
   bolting with its owner when there is shooting. The dog is jointed (head, tail, and every leg in two parts, so
   the knees and hocks bend through a real four-beat walk and a trot), and every dog's parts are instances of one
   mesh per part: the whole pack costs six draws, leads included */
'use strict';

const DOG = { list: [], next: 2, built: false };
const DOG_N = () => (Q().env ? 6 : 3);
const DOG_COATS = [0xc89a52, 0xd8b479, 0x1f1d1b, 0x5a3a24, 0xe8dcc4, 0x8a6a48, 0x3b2f2a];
// where the joints are on the body (the dog faces +z, its feet on the ground at y 0)
const DOG_NECK = [0, 0.6, 0.31],
  DOG_TAIL = [0, 0.55, -0.36],
  DOG_HIPS = [
    [0.085, 0.47, 0.24, 0],
    [-0.085, 0.47, 0.24, 0.5],
    [0.085, 0.47, -0.27, 0.75],
    [-0.085, 0.47, -0.27, 0.25],
  ], // left and right shoulders, then the hips; the last number is each leg's place in the stride
  DOG_UP = 0.22,
  DOG_LO = 0.25;

/* ---- the parts, each in its own frame from its joint ---- */
// a smooth body along z: rings [z, centre y, half width, height above the centre, depth below it], closed at the
// ends; smooth normals, and a colour running from full on the back to a paler belly
function DOG_loft(B, rings, seg = 18) {
  const P = [],
    C = [],
    I = [];
  for (const [z, cy, rx, up, dn] of rings)
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2,
        sn = Math.sin(a);
      P.push(Math.cos(a) * rx, cy + sn * (sn > 0 ? up : dn), z);
      C.push(sn > 0 ? 1 : 1 - 0.16 * -sn);
    }
  const R = rings.length;
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < seg; k++) {
      const a = r * seg + k,
        b = r * seg + ((k + 1) % seg),
        c = a + seg,
        d = b + seg;
      I.push(a, c, b, b, c, d);
    }
  // the end caps
  for (const [r, z] of [
    [0, rings[0]],
    [R - 1, rings[R - 1]],
  ]) {
    const ci = P.length / 3;
    P.push(0, z[1], z[0]);
    C.push(0.95);
    for (let k = 0; k < seg; k++) {
      const a = r * seg + k,
        b = r * seg + ((k + 1) % seg);
      if (r === 0) I.push(ci, a, b);
      else I.push(ci, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const p = g.attributes.position,
    n = g.attributes.normal;
  for (const i of I) {
    B.pos.push(p.getX(i), p.getY(i), p.getZ(i));
    B.nor.push(n.getX(i), n.getY(i), n.getZ(i));
    B.uv.push(VH_UV.white[0], VH_UV.white[1]);
    B.col.push(C[i], C[i], C[i]);
  }
  g.dispose();
}
function DOG_geos() {
  const T = VH_geo(),
    H = VH_geo(),
    L = VH_geo(),
    U = VH_geo(),
    W = VH_geo(),
    COAT = 0xffffff,
    SHADE = 0xd9d9d9,
    DARK = 0x161412;
  // the body: deep chest, a tuck-up at the waist, the hindquarters; the neck up to the head; a red collar
  // the body as one smooth lofted skin, not blobs pushed together: a level topline from withers to croup, the
  // chest deep and the belly tucked up behind the ribs, the croup rounding off over the thighs; lighter
  // underneath, as a dog's coat is
  DOG_loft(T, [
    [0.375, 0.53, 0.03, 0.03, 0.035],
    [0.34, 0.525, 0.085, 0.09, 0.115],
    [0.26, 0.53, 0.122, 0.112, 0.168],
    [0.13, 0.535, 0.138, 0.115, 0.165],
    [0.0, 0.54, 0.132, 0.11, 0.13],
    [-0.1, 0.545, 0.118, 0.105, 0.088],
    [-0.2, 0.545, 0.13, 0.11, 0.1],
    [-0.29, 0.54, 0.126, 0.105, 0.112],
    [-0.35, 0.53, 0.092, 0.082, 0.1],
    [-0.385, 0.52, 0.03, 0.03, 0.04],
  ]);
  VH_cyl(T, COAT, 0.072, 0.09, 0.22, 0, 0.6, 0.27, -0.75, 0, 0, 14);
  VH_cyl(T, 0xb01818, 0.083, 0.083, 0.035, 0, 0.6, 0.29, -0.75, 0, 0, 12);
  // the head from the top of the neck: the skull, the muzzle, the black nose, the eyes and the floppy ears
  VH_ell(H, COAT, 0.075, 0.075, 0.09, 0, 0.045, 0.06, 0, 0, 0, 16);
  VH_ell(H, COAT, 0.05, 0.045, 0.085, 0, 0.012, 0.16, 0.1, 0, 0, 14);
  VH_ell(H, DARK, 0.022, 0.018, 0.016, 0, 0.03, 0.238, 0, 0, 0, 6);
  VH_box(H, DARK, 0.06, 0.006, 0.07, 0, -0.016, 0.17, 0.1, 0, 0); // the mouth line
  for (const s of [-1, 1]) {
    VH_ell(H, DARK, 0.011, 0.011, 0.008, s * 0.035, 0.07, 0.135, 0, 0, 0, 6);
    VH_ell(H, SHADE, 0.02, 0.07, 0.045, s * 0.07, 0.025, 0.04, 0, 0, s * 0.25, 8);
  }
  // the tail from its root, out and down
  VH_cyl(L, COAT, 0.018, 0.035, 0.32, 0, 0, -0.16, Math.PI / 2, 0, 0, 7);
  // the legs: the upper part from the shoulder or hip down to the knee (the elbow or hock), the lower part on
  // down to the paw
  VH_cyl(U, COAT, 0.032, 0.056, DOG_UP + 0.04, 0, -DOG_UP / 2, 0, 0, 0, 0, 8);
  // its lower end rounded over the joint, the elbow or the stifle (a flat cut end showed, most of all on a sitting
  // dog's thigh seen from the front)
  VH_ell(U, COAT, 0.04, 0.034, 0.04, 0, -DOG_UP - 0.014, 0, 0, 0, 0, 10);
  VH_cyl(W, COAT, 0.02, 0.03, DOG_LO, 0, -DOG_LO / 2, 0, 0, 0, 0, 7);
  VH_ell(W, COAT, 0.033, 0.036, 0.034, 0, 0, 0, 0, 0, 0, 10); // the joint, rounded where the two parts meet
  VH_ell(W, SHADE, 0.038, 0.026, 0.05, 0, -DOG_LO + 0.02, 0.02, 0, 0, 0, 7);
  return { torso: VH_build(T), head: VH_build(H), tail: VH_build(L), up: VH_build(U), lo: VH_build(W) };
}
function DOG_build() {
  DOG.built = true;
  const G = DOG_geos(),
    n = DOG_N() + 4, // (the walkers' dogs, the rescue pen's and your own)
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const mk = (geo, k) => {
    const im = new THREE.InstancedMesh(geo, mat, n * k);
    im.frustumCulled = false;
    im.castShadow = Q().shadows;
    im.count = 0;
    scene.add(im);
    return im;
  };
  // on Low the head and tail are set on the body and each leg is one straight piece: three draws, not six
  DOG.lite = !Q().env;
  if (DOG.lite) {
    DOG.torso = mk(
      mergeGeos([
        G.torso,
        G.head.clone().translate(DOG_NECK[0], DOG_NECK[1], DOG_NECK[2]),
        G.tail.clone().rotateX(-0.35).translate(DOG_TAIL[0], DOG_TAIL[1], DOG_TAIL[2]),
      ]),
      1,
    );
    DOG.up = mk(mergeGeos([G.up, G.lo.clone().translate(0, -DOG_UP, 0)]), 4);
    return DOG_leads(n);
  }
  DOG.torso = mk(G.torso, 1);
  DOG.head = mk(G.head, 1);
  DOG.tail = mk(G.tail, 1);
  DOG.up = mk(G.up, 4);
  DOG.lo = mk(G.lo, 4);
  DOG_leads(n);
}
function DOG_leads(n) {
  // the leads: one thin dark strap each, stretched from the hand to the collar
  DOG.lead = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.008, 0.008, 1, 4).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0x2a2626, roughness: 0.8 }),
    n,
  );
  DOG.lead.frustumCulled = false;
  DOG.lead.count = 0;
  scene.add(DOG.lead);
}

/* ---- who has one ---- */
function DOG_adopt(me) {
  for (const p of PEDS) {
    if (
      p.state !== 'walk' ||
      p.dog ||
      p.kind === 'jog' ||
      p.lead || // (of a pair, the one in front may have one: it walks out ahead of them both)
      p.vend ||
      p.cop ||
      p.gang ||
      p.mug ||
      p.vig ||
      p.busq
    )
      continue;
    if (p.noDog) continue;
    const d = Math.hypot(p.x - me.x, p.z - me.z);
    if (d < 25 || d > 95 || (d < 60 && TR_inView(p.x, p.z, 0.3))) continue;
    p.noDog = true; // (asked once: most people have no dog with them)
    if (Math.random() > 0.4) continue;
    const g = {
      o: p,
      x: p.x + Math.sin(p.h) * 0.8,
      z: p.z + Math.cos(p.h) * 0.8,
      y: groundAt(p.x, p.z),
      h: p.h,
      sp: 0,
      ph: Math.random(),
      coat: new THREE.Color(DOG_COATS[Math.floor(Math.random() * DOG_COATS.length)]),
      st: 'walk',
      t: 0,
      bark: 0,
      wag: 0,
      head: 0,
      side: Math.random() < 0.5 ? 1 : -1,
      loose: 0,
    };
    p.dog = g;
    DOG.list.push(g);
    return;
  }
}
// the owner's hand, near enough (the right forearm's end, from the last frame drawn)
const DOG_HV = new THREE.Vector3();
function DOG_hand(p, side) {
  const e = p.P && p.P.armR && p.P.armR.elbow,
    r = p.P && p.P.root && p.P.root.matrixWorld.elements;
  // (the drawn hand, if the figure was drawn where they are now; otherwise a point at their side)
  if (e && r && Math.abs(r[12] - p.x) + Math.abs(r[14] - p.z) < 0.3)
    return DOG_HV.set(0, -0.26, 0.02).applyMatrix4(e.matrixWorld);
  return DOG_HV.set(
    p.x - Math.cos(p.h) * 0.3 * side + Math.sin(p.h) * 0.1,
    groundAt(p.x, p.z) + 0.88,
    p.z + Math.sin(p.h) * 0.3 * side + Math.cos(p.h) * 0.1,
  );
}
const DOG_M = new THREE.Matrix4(),
  DOG_A = new THREE.Matrix4(),
  DOG_B = new THREE.Matrix4(),
  DOG_C = new THREE.Matrix4(),
  // the hind thigh is the dog's big muscle: the same leg part as the forearm, a third again as thick, and
  // deeper front to back than across
  DOG_HAUNCH = new THREE.Matrix4().makeScale(1.32, 1, 1.45),
  DOG_Q = new THREE.Quaternion(),
  DOG_E = new THREE.Euler(),
  DOG_P = new THREE.Vector3(),
  DOG_S = new THREE.Vector3(1, 1, 1),
  DOG_V = new THREE.Vector3(),
  DOG_Y = new THREE.Vector3(0, 1, 0);
function DOG_update(dt) {
  if (STATE !== 'play') return;
  if (!DOG.built && !LAZY_run(DOG_build)) return;
  const me = playerXYZ(),
    day = S.time > 6.5 && S.time < 21.5;
  if ((DOG.next -= dt) <= 0) {
    DOG.next = rand(1.5, 3);
    if (day && !PL.indoor && DOG.list.length < DOG_N()) DOG_adopt(me);
  }
  const plFoot = PL.state === 'foot' && !PL.indoor;
  let n = 0,
    nl = 0;
  for (let i = DOG.list.length - 1; i >= 0; i--) {
    const g = DOG.list[i],
      p = g.o;
    // the owner gone home (or the dog run off out of sight): it goes too
    const far = Math.hypot(g.x - me.x, g.z - me.z);
    if ((p.gone && (g.st !== 'bolt' || far > 70)) || far > 160) {
      if (!p.gone) p.dog = null;
      DOG.list.splice(i, 1);
      continue;
    }
    if (p.gone && g.st !== 'bolt') g.st = 'bolt';
    g.t += dt;
    let tx = g.x,
      tz = g.z,
      want = 0;
    const down = p.dead || p.state === 'knocked' || p.state === 'cower';
    if (g.st !== 'bolt' && (down || p.state === 'flee')) {
      // the owner down: it stands over them barking for a while, then runs; the owner running: it runs too
      if (down) {
        g.loose += dt;
        if (g.loose > 7) {
          g.st = 'bolt';
          g.bx = g.x + (g.x - me.x) * 10;
          g.bz = g.z + (g.z - me.z) * 10;
        }
      }
    }
    if (g.st === 'bolt') {
      tx = g.bx !== undefined ? g.bx : g.x + Math.sin(g.h) * 20;
      tz = g.bz !== undefined ? g.bz : g.z + Math.cos(g.h) * 20;
      want = 7.5;
    } else if (down) {
      tx = p.x + Math.sin(g.h) * 0.9;
      tz = p.z + Math.cos(g.h) * 0.9;
      want = 0;
      if ((g.bark -= dt) <= 0) {
        g.bark = rand(0.7, 1.4);
        sfx('bark', far);
      }
    } else {
      // at heel: alongside its walker a little ahead, on its own side, wandering a bit to sniff
      const oh = p.h,
        osp = Math.hypot(p.vx || 0, p.vz || 0),
        moving = p.state === 'walk' || p.state === 'flee' || p.state === 'cross' || osp > 0.3;
      const lead = (moving ? 0.75 : 0.45) + (p.buddy ? 0.45 : 0);
      tx = p.x + Math.sin(oh) * lead - Math.cos(oh) * 0.55 * g.side + Math.sin(g.t * 0.7) * 0.25;
      tz = p.z + Math.cos(oh) * lead + Math.sin(oh) * 0.55 * g.side + Math.cos(g.t * 0.6) * 0.25;
      const gap = Math.hypot(tx - g.x, tz - g.z);
      want = p.state === 'flee' ? 6 : Math.min(3.2, gap * 2.2);
    }
    // barking at you when you come right up to it (and wagging); facing you while it does
    const close = plFoot && Math.hypot(me.x - g.x, me.z - g.z) < 3.2 && g.st !== 'bolt';
    if (close && !down && (g.bark -= dt) <= 0) {
      g.bark = rand(1.2, 2.6);
      sfx('bark', Math.hypot(me.x - g.x, me.z - g.z));
    }
    // a car on the pavement: out of its way
    for (const v of VEHICLES)
      if (v.speed > 4 && d2(v.pos.x, v.pos.z, g.x, g.z) < 25 && g.st !== 'bolt' && !p.dead) {
        tx = g.x + (g.x - v.pos.x);
        tz = g.z + (g.z - v.pos.z);
        want = 6;
        break;
      }
    // moving: turn towards where it is going, then go; a lead never lets it get more than 1.8 m from the hand
    const dx = tx - g.x,
      dz = tz - g.z,
      dist = Math.hypot(dx, dz);
    if (dist > 0.05 && want > 0) {
      const th = Math.atan2(dx, dz);
      g.h += wrapA(th - g.h) * Math.min(1, dt * 6);
    } else if (close) g.h += wrapA(Math.atan2(me.x - g.x, me.z - g.z) - g.h) * Math.min(1, dt * 4);
    g.sp += clamp((dist > 0.15 ? want : 0) - g.sp, -dt * 8, dt * 6);
    const step = Math.min(g.sp * dt, dist);
    g.x += Math.sin(g.h) * step;
    g.z += Math.cos(g.h) * step;
    if (g.st !== 'bolt' && !p.gone) {
      const hd = DOG_hand(p, g.side),
        lx = g.x - hd.x,
        lz = g.z - hd.z,
        ll = Math.hypot(lx, lz);
      if (ll > 1.8) {
        g.x = hd.x + (lx / ll) * 1.8;
        g.z = hd.z + (lz / ll) * 1.8;
      }
    }
    DOG_pose(g, n, dt, close, close || down);
    // the lead, from the hand to the collar
    if (g.st !== 'bolt' && !p.gone) {
      const hd = DOG_hand(p, g.side);
      DOG_V.set(DOG_NECK[0], DOG_NECK[1] - 0.02, DOG_NECK[2] - 0.03).applyMatrix4(DOG_M);
      DOG_P.copy(hd);
      DOG_V.sub(hd);
      const len = DOG_V.length();
      DOG_Q.setFromUnitVectors(DOG_Y, DOG_V.normalize());
      DOG.lead.setMatrixAt(nl++, DOG_A.compose(DOG_P, DOG_Q, DOG_V.set(1, len, 1)));
    }
    n++;
  }
  n = RSC_update(dt, me, n);
  n = PET_update(dt, me, n);
  for (const m of [DOG.torso, DOG.head, DOG.tail]) if (m) DOG_done(m, n);
  for (const m of [DOG.up, DOG.lo]) if (m) DOG_done(m, n * 4);
  DOG_done(DOG.lead, nl);
}
// one dog drawn as instance n: the stride, the head, the tail, and sitting (g.sit 0 to 1). happy: tail up and
// wagging hard; alert: head up
function DOG_pose(g, n, dt, happy, alert) {
  g.y = groundAt(g.x, g.z) + (g.bed || 0);
  // the gait: the stride runs with the ground covered (a walk under about 1.8 m/s, a trot over it, a run at
  // full stretch over 5)
  const sit = g.sit || 0,
    trot = g.sp > 1.8,
    run = g.sp > 5;
  g.ph = (g.ph + (g.sp * dt) / (run ? 1.7 : trot ? 1.1 : 0.75)) % 1;
  const amp = clamp(g.sp / 1.2, 0, 1) * (run ? 0.8 : trot ? 0.62 : 0.45) * (1 - sit);
  // the head: down to sniff when standing about, up when alert or sitting
  const wantHead = alert ? -0.35 : g.sp < 0.2 && sit < 0.5 ? 0.55 : 0.05;
  g.head += (wantHead - g.head) * Math.min(1, dt * 3);
  g.wag += dt * (happy ? 16 : 5);
  // the whole dog; sitting, the body tips back about the shoulders until the rump is on the ground
  const bob = Math.abs(Math.sin(g.ph * Math.PI * 4)) * (run ? 0.04 : 0.018) * amp,
    pitch = -0.75 * sit;
  DOG_M.compose(DOG_P.set(g.x, g.y + bob, g.z), DOG_Q.setFromEuler(DOG_E.set(0, g.h, 0)), DOG_S);
  if (sit > 0.001)
    DOG_M.multiply(DOG_A.makeTranslation(0, 0.47, 0.24))
      .multiply(DOG_B.makeRotationX(pitch))
      .multiply(DOG_A.makeTranslation(0, -0.47, -0.24));
  DOG.torso.setMatrixAt(n, DOG_M);
  DOG.torso.setColorAt(n, g.coat);
  if (!DOG.lite) {
    DOG_A.compose(DOG_P.set(...DOG_NECK), DOG_Q.setFromEuler(DOG_E.set(g.head - pitch * 0.85, 0, 0)), DOG_S);
    DOG.head.setMatrixAt(n, DOG_B.multiplyMatrices(DOG_M, DOG_A));
    DOG.head.setColorAt(n, g.coat);
    DOG_A.compose(
      DOG_P.set(...DOG_TAIL),
      // carried low and easy on a walk, up and wagging hard when it is pleased to see you, swept along the
      // ground when it sits
      DOG_Q.setFromEuler(
        DOG_E.set((happy ? 0.3 : -0.35) - pitch * 0.7, Math.sin(g.wag) * (happy ? 0.7 : 0.25), 0, 'YXZ'),
      ),
      DOG_S,
    );
    DOG.tail.setMatrixAt(n, DOG_B.multiplyMatrices(DOG_M, DOG_A));
    DOG.tail.setColorAt(n, g.coat);
  }
  DOG_HIPS.forEach(([hx, hy, hz, off], k) => {
    // a walk: each foot in turn (left fore, right hind, right fore, left hind); a trot: the diagonal pairs; a
    // run: the forelegs together, then the hind
    const o = run ? (k < 2 ? 0 : 0.5) : trot ? (k === 0 || k === 3 ? 0 : 0.5) : off,
      a = (g.ph + o) * Math.PI * 2,
      swing = Math.sin(a) * amp,
      lift = Math.max(0, Math.cos(a)) * amp,
      fore = k < 2;
    // sitting, as a real dog sits: the forelegs upright; the hips low, the thigh rising forward from them to a
    // stifle beside the belly, turned a little out, and the shin from there down and back to the paw on the
    // ground just behind the forefeet (before, the thighs lay flat forward with the shins folded under them:
    // two logs on the ground). The one-piece leg on Low lies forward
    const upX = fore ? -swing - pitch : (-swing - 0.18) * (1 - sit) + (DOG.lite ? -0.56 : -1.32) * sit,
      splay = fore || DOG.lite ? 0 : Math.sign(hx) * 0.06 * sit;
    DOG_A.compose(DOG_P.set(hx, hy, hz), DOG_Q.setFromEuler(DOG_E.set(upX, 0, splay, 'XYZ')), DOG_S);
    DOG_B.multiplyMatrices(DOG_M, DOG_A);
    DOG.up.setMatrixAt(n * 4 + k, fore || DOG.lite ? DOG_B : DOG_C.multiplyMatrices(DOG_B, DOG_HAUNCH));
    DOG.up.setColorAt(n * 4 + k, g.coat);
    if (DOG.lite) return;
    // the fore knee (the wrist) folds back as the foot lifts; behind, the thigh angles forward and the leg below
    // the stifle back to the hock (the dog's Z-shaped hind leg), folding further as the foot comes up
    const loX = fore ? lift * 1.3 : (0.36 + lift * 0.7) * (1 - sit) + 2.47 * sit;
    DOG_A.compose(DOG_P.set(0, -DOG_UP, 0), DOG_Q.setFromEuler(DOG_E.set(loX, 0, 0)), DOG_S);
    DOG.lo.setMatrixAt(n * 4 + k, DOG_B.multiply(DOG_A));
    DOG.lo.setColorAt(n * 4 + k, g.coat);
  });
}
function DOG_done(m, k) {
  m.count = k;
  m.visible = k > 0;
  if (k) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}

/* ================= Palm Paws Rescue, and a dog of your own =================
   A pop-up adoption stand on the grass by the park's north path: a canopy with the rescue's banner on the valance,
   a table with leaflets, a chalkboard sign and a wire pen with two dogs in it, each with a name. Adopt one and it
   is yours: it trots at your side (off the lead), sits when you stop, rides along in whatever you drive and hops
   out with you, waits at the door while you're inside, stays when told and comes when called, and goes for
   anyone squaring up to you or holding you up. It is in the save */
const RSC = { x: -9.5, z: -107, built: false, pen: [], px: -9.7, pz: -110.6 };
// the bed in the pen (from the pen's centre) and the top of its cushion
const RSC_BED = { dx: -0.7, dz: -0.5, r: 0.36, top: 0.125 };
const RSC_FEE = 250;
const PET_NAMES = [
  'Biscuit',
  'Rocky',
  'Luna',
  'Maple',
  'Bruno',
  'Pepper',
  'Sunny',
  'Koda',
  'Bella',
  'Milo',
  'Scout',
  'Hazel',
];
PLACES.push({
  id: 'rescue',
  type: 'rescue',
  name: 'Palm Paws Rescue',
  i: 7,
  j: 5,
  special: 'rescue',
  door: { x: RSC.x + 2.3, z: RSC.z },
});
PLACE.rescue = PLACES[PLACES.length - 1];
const PET = { g: null, stay: false, petT: 0, healT: 0, biteT: 0, stuck: 0 };

function DOG_make(x, z, coat) {
  return {
    o: null,
    x,
    z,
    y: groundAt(x, z),
    h: Math.random() * Math.PI * 2,
    sp: 0,
    ph: Math.random(),
    coat: new THREE.Color(coat),
    st: 'walk',
    t: 0,
    bark: rand(1, 3),
    wag: 0,
    head: 0,
    side: 1,
    loose: 0,
    sit: 0,
  };
}
// a dog can stand here: on land, not inside a wall or a car
function DOG_free(x, z) {
  if (!isLandXZ(x, z)) return false;
  for (const c of colsNear(x - 0.6, z - 0.6, x + 0.6, z + 0.6)) {
    if ((c.y0 || 0) > groundAt(x, z) + 0.5 || c.y1 < groundAt(x, z) + 0.2) continue;
    if (
      c.cx !== undefined
        ? d2(c.cx, c.cz, x, z) < (c.r + 0.25) ** 2
        : x > c.x0 - 0.25 && x < c.x1 + 0.25 && z > c.z0 - 0.25 && z < c.z1 + 0.25
    )
      return false;
  }
  for (const v of VEHICLES) if (d2(v.pos.x, v.pos.z, x, z) < (v.radius || 2) ** 2) return false;
  return true;
}

function RSC_tex() {
  // the banner on the front valance above, and below it the chalkboard's face
  return canvasTex(512, 256, (g, w) => {
    g.fillStyle = '#17877c';
    g.fillRect(0, 0, w, 128);
    g.fillStyle = '#f4efe2';
    g.fillRect(0, 6, w, 5);
    g.fillRect(0, 117, w, 5);
    // (the name fitted between the paw print and the right-hand edge)
    let fs = 50;
    g.font = `800 ${fs}px "Trebuchet MS", "Segoe UI", sans-serif`;
    while (g.measureText('PALM PAWS RESCUE').width > 392 && fs > 24)
      g.font = `800 ${(fs -= 2)}px "Trebuchet MS", "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('PALM PAWS RESCUE', 300, 54);
    g.font = '600 21px "Trebuchet MS", "Segoe UI", sans-serif';
    g.fillText('adopt  ·  foster  ·  donate', 300, 96);
    // a paw print
    const paw = (x, y, s) => {
      g.beginPath();
      g.ellipse(x, y + 6 * s, 10 * s, 8 * s, 0, 0, Math.PI * 2);
      for (const [dx, dy] of [
        [-11, -7],
        [-4, -14],
        [4, -14],
        [11, -7],
      ])
        g.ellipse(x + dx * s, y + dy * s, 3.6 * s, 4.6 * s, 0, 0, Math.PI * 2);
      g.fill();
    };
    paw(46, 62, 1.6);
    // the chalkboard: dark slate in a wood frame, chalk lettering and a heart
    g.fillStyle = '#7a5532';
    g.fillRect(0, 128, 256, 128);
    g.fillStyle = '#26302c';
    g.fillRect(10, 138, 236, 108);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 30; i++) g.fillRect(14 + ((i * 53) % 220), 142 + ((i * 31) % 96), 18, 2);
    g.fillStyle = '#f1efe6';
    g.font = '700 38px "Segoe Print", "Comic Sans MS", cursive';
    g.fillText('ADOPT ME', 128, 172);
    g.font = '600 22px "Segoe Print", "Comic Sans MS", cursive';
    g.fillStyle = '#f7d36a';
    g.fillText('fee $250 · vet checked', 128, 210);
    g.fillStyle = '#ef6f8e';
    g.beginPath();
    g.moveTo(128, 240);
    g.bezierCurveTo(108, 226, 112, 214, 122, 216);
    g.bezierCurveTo(126, 217, 128, 221, 128, 223);
    g.bezierCurveTo(128, 221, 130, 217, 134, 216);
    g.bezierCurveTo(144, 214, 148, 226, 128, 240);
    g.fill();
    // the back of the chalkboard
    g.fillStyle = '#6b4a2b';
    g.fillRect(256, 128, 256, 128);
  });
}
function RSC_build() {
  RSC.built = true;
  const B = VH_geo(),
    X = RSC.x,
    Z = RSC.z,
    y0 = CURB,
    ALU = 0xc4c8cd,
    TEAL = 0x17877c,
    CREAM = 0xf1ede2,
    WIRE = 0x8f969c;
  // the canopy, a 3 m pop-up gazebo: four legs with foot plates and sandbag weights, the scissor frame under the
  // roof, a peaked roof in the rescue's teal and a valance all round
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      VH_box(B, ALU, 0.04, 2.25, 0.04, X + sx * 1.45, y0 + 1.125, Z + sz * 1.45);
      VH_box(B, 0x6d6e6a, 0.18, 0.02, 0.18, X + sx * 1.45, y0 + 0.01, Z + sz * 1.45);
      VH_ell(B, 0x4f5a3c, 0.13, 0.08, 0.2, X + sx * 1.45 - sx * 0.12, y0 + 0.08, Z + sz * 1.45, 0, 0, 0, 8);
    }
  for (const s of [-1, 1]) {
    VH_box(B, ALU, 2.9, 0.03, 0.03, X, y0 + 2.2, Z + s * 1.45);
    VH_box(B, ALU, 0.03, 0.03, 2.9, X + s * 1.45, y0 + 2.2, Z);
    VH_box(B, ALU, 4.05, 0.025, 0.025, X, y0 + 2.26, Z, 0, Math.PI / 4 + (s > 0 ? Math.PI / 2 : 0), 0);
  }
  VH_cyl(B, TEAL, 0.02, 2.2, 0.62, X, y0 + 2.6, Z, 0, Math.PI / 4, 0, 4);
  VH_cyl(B, CREAM, 0.06, 0.06, 0.12, X, y0 + 2.94, Z, 0, 0, 0, 8);
  for (const s of [-1, 1]) {
    VH_box(B, TEAL, 3.1, 0.24, 0.02, X, y0 + 2.12, Z + s * 1.55);
    if (s < 0) VH_box(B, TEAL, 0.02, 0.24, 3.1, X + s * 1.55, y0 + 2.12, Z);
  }
  // the folding table under it with a teal cloth hanging to the grass at the front, leaflets, a donation jar and
  // a water bowl and a bag of food by the leg
  VH_box(B, 0xe9e9e4, 0.7, 0.035, 1.8, X + 0.55, y0 + 0.74, Z);
  VH_box(B, TEAL, 0.72, 0.02, 1.82, X + 0.55, y0 + 0.765, Z);
  VH_box(B, TEAL, 0.02, 0.7, 1.82, X + 0.91, y0 + 0.42, Z);
  for (const s of [-1, 1])
    VH_box(B, 0x8a8d90, 0.6, 0.03, 0.03, X + 0.45, y0 + 0.36, Z + s * 0.8, 0, 0, s * 0.95);
  for (let i = 0; i < 5; i++)
    VH_box(
      B,
      [0xffffff, 0xf3d36b, 0xf6a6b8, 0xffffff, 0xb8e0d8][i],
      0.21,
      0.01,
      0.15,
      X + 0.62 - (i % 2) * 0.05,
      y0 + 0.785 + i * 0.006,
      Z + 0.55 + (i % 3) * 0.04,
      0,
      i * 0.2,
      0,
    );
  VH_cyl(B, 0xd9e7ea, 0.07, 0.065, 0.17, X + 0.6, y0 + 0.87, Z - 0.35, 0, 0, 0, 10);
  VH_cyl(B, 0xb03a2e, 0.073, 0.073, 0.03, X + 0.6, y0 + 0.97, Z - 0.35, 0, 0, 0, 10);
  VH_cyl(B, 0xb9bec4, 0.17, 0.13, 0.07, X + 1.25, y0 + 0.035, Z - 1.05, 0, 0, 0, 14);
  VH_cyl(B, 0x7fb7d6, 0.15, 0.15, 0.01, X + 1.25, y0 + 0.06, Z - 1.05, 0, 0, 0, 14);
  VH_box(B, 0xc9622d, 0.36, 0.55, 0.18, X - 0.5, y0 + 0.275, Z + 1.05, 0.08, 0.3, 0);
  // the pen: a wire panel run on all four sides, posts at the corners and the middles, a top and bottom rail
  const PX = RSC.px,
    PZ = RSC.pz,
    hx = 1.3,
    hz = 1.0,
    ph = 0.76;
  for (const s of [-1, 1]) {
    for (const y of [0.05, ph]) {
      VH_box(B, WIRE, hx * 2, 0.025, 0.025, PX, y0 + y, PZ + s * hz);
      VH_box(B, WIRE, 0.025, 0.025, hz * 2, PX + s * hx, y0 + y, PZ);
    }
    for (const t of [-1, 0, 1]) {
      VH_box(B, 0x6f767c, 0.035, ph, 0.035, PX + t * hx, y0 + ph / 2, PZ + s * hz);
      VH_box(B, 0x6f767c, 0.035, ph, 0.035, PX + s * hx, y0 + ph / 2, PZ + t * hz);
    }
    for (let k = 1; k < 16; k++)
      VH_box(B, WIRE, 0.01, ph, 0.01, PX - hx + (k * hx * 2) / 16, y0 + ph / 2, PZ + s * hz);
    for (let k = 1; k < 12; k++)
      VH_box(B, WIRE, 0.01, ph, 0.01, PX + s * hx, y0 + ph / 2, PZ - hz + (k * hz * 2) / 12);
    VH_box(B, WIRE, hx * 2, 0.012, 0.012, PX, y0 + ph * 0.5, PZ + s * hz);
    VH_box(B, WIRE, 0.012, 0.012, hz * 2, PX + s * hx, y0 + ph * 0.5, PZ);
  }
  // in the pen: a round bed, a water bowl and a rope toy
  VH_cyl(B, 0x6a4f8c, 0.42, 0.45, 0.12, PX - 0.7, y0 + 0.06, PZ - 0.5, 0, 0, 0, 16);
  VH_cyl(B, 0xa898c2, 0.33, 0.33, 0.05, PX - 0.7, y0 + 0.1, PZ - 0.5, 0, 0, 0, 16);
  VH_cyl(B, 0xb9bec4, 0.13, 0.1, 0.06, PX + 0.95, y0 + 0.03, PZ + 0.7, 0, 0, 0, 12);
  VH_cyl(B, 0xe7c25a, 0.025, 0.025, 0.3, PX + 0.3, y0 + 0.03, PZ + 0.5, 0, 0.6, Math.PI / 2, 6);
  // the chalkboard's A-frame legs
  const AX = X + 2.1,
    AZ = Z + 1.0;
  for (const s of [-1, 1]) VH_box(B, 0x6b4a2b, 0.04, 0.95, 0.6, AX + s * 0.16, y0 + 0.47, AZ, 0, 0, s * 0.17);
  const geo = VH_build(B),
    m = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }),
    );
  m.castShadow = m.receiveShadow = Q().shadows;
  WORLD.add(m);
  // the printed parts: the banner across the front valance (it faces the path, +x) and the chalkboard
  const quad = (w, h, u0, v0, u1, v1) => {
    const q = new THREE.PlaneGeometry(w, h),
      uv = q.attributes.uv;
    uv.setXY(0, u0, v1);
    uv.setXY(1, u1, v1);
    uv.setXY(2, u0, v0);
    uv.setXY(3, u1, v0);
    return q;
  };
  const tx = new THREE.Mesh(
    mergeGeos([
      quad(3.1, 0.24, 0, 0.5, 1, 1)
        .rotateY(Math.PI / 2)
        .translate(X + 1.565, y0 + 2.12, Z),
      quad(0.62, 0.31, 0, 0, 0.5, 0.5)
        .rotateY(Math.PI / 2)
        .rotateZ(0.17)
        .translate(AX + 0.185, y0 + 0.55, AZ),
    ]),
    new THREE.MeshStandardMaterial({ map: RSC_tex(), roughness: 0.85 }),
  );
  WORLD.add(tx);
  // what you bump into: the table, the pen, the canopy legs and the sign
  addCol({ x0: X + 0.18, x1: X + 0.92, z0: Z - 0.92, z1: Z + 0.92, y0: y0 - 0.2, y1: y0 + 0.8 });
  addCol({ x0: PX - hx, x1: PX + hx, z0: PZ - hz, z1: PZ + hz, y0: y0 - 0.2, y1: y0 + ph });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      addCol({ cx: X + sx * 1.45, cz: Z + sz * 1.45, r: 0.08, y0: y0 - 0.2, y1: y0 + 2.3 }, true);
  addCol({ cx: AX, cz: AZ, r: 0.35, y0: y0 - 0.2, y1: y0 + 0.95 }, true);
  for (let k = 0; k < 2; k++) RSC_newDog();
}
function RSC_newDog() {
  const used = new Set(RSC.pen.map((g) => g.name));
  if (S.pet) used.add(S.pet.name);
  const names = PET_NAMES.filter((n) => !used.has(n));
  const g = DOG_make(
    RSC.px + rand(-0.7, 0.7),
    RSC.pz + rand(-0.4, 0.4),
    DOG_COATS[Math.floor(Math.random() * DOG_COATS.length)],
  );
  g.name = names[Math.floor(Math.random() * names.length)];
  g.wt = rand(0, 3);
  RSC.pen.push(g);
}
function RSC_update(dt, me, n) {
  const d = Math.hypot(me.x - RSC.px, me.z - RSC.pz);
  if (d > 230) return n;
  if (!RSC.built && !LAZY_run(RSC_build)) return n;
  if (RSC.pen.length < 2 && d > 45) RSC_newDog(); // (a new arrival, while you're away)
  const near = PL.state === 'foot' && !PL.indoor && d < 7;
  for (const g of RSC.pen) {
    // pottering about the pen: a few steps, a sit, a look round; when you come over, sitting up and wagging
    if ((g.wt -= dt) <= 0) {
      g.wt = rand(3, 8);
      g.wantSit = Math.random() < (near ? 0.6 : 0.45);
      // (they picked spots blind to each other and ended up standing inside one another) a spot clear of the
      // other dogs and where they are heading; now and then the bed, for a sit on it, if nobody has it
      const bx = RSC.px + RSC_BED.dx,
        bz = RSC.pz + RSC_BED.dz;
      const clear = (x, z) =>
        RSC.pen.every(
          (o) =>
            o === g ||
            (Math.hypot(x - o.x, z - o.z) > 0.85 && Math.hypot(x - (o.tx ?? o.x), z - (o.tz ?? o.z)) > 0.85),
        );
      if (g.wantSit && Math.random() < 0.5 && clear(bx, bz)) {
        g.tx = bx;
        g.tz = bz;
      } else
        for (let k = 0; k < 8; k++) {
          g.tx = RSC.px + rand(-0.85, 0.85);
          g.tz = RSC.pz + rand(-0.55, 0.55);
          if (clear(g.tx, g.tz)) break;
        }
    }
    const dx = (g.tx ?? g.x) - g.x,
      dz = (g.tz ?? g.z) - g.z,
      dist = Math.hypot(dx, dz);
    let want = 0;
    if (!g.wantSit && dist > 0.1) {
      want = Math.min(1.1, dist * 1.5);
      g.h += wrapA(Math.atan2(dx, dz) - g.h) * Math.min(1, dt * 5);
    } else if (near) g.h += wrapA(Math.atan2(me.x - g.x, me.z - g.z) - g.h) * Math.min(1, dt * 3);
    g.sp += clamp(want - g.sp, -dt * 6, dt * 4);
    const st = Math.min(g.sp * dt, dist);
    g.x += Math.sin(g.h) * st;
    g.z += Math.cos(g.h) * st;
    // two dogs never share the same space: a nudge apart, the one walking giving way
    for (const o of RSC.pen) {
      if (o === g) continue;
      const ox = g.x - o.x,
        oz = g.z - o.z,
        od = Math.hypot(ox, oz) || 0.01;
      // a dog is about a metre long and a third of that wide: shoulder to shoulder 0.42 m apart, nose to tail 0.9
      const ux = ox / od,
        uz = oz / od,
        need =
          0.42 +
          0.48 *
            Math.max(
              Math.abs(Math.sin(g.h) * ux + Math.cos(g.h) * uz),
              Math.abs(Math.sin(o.h) * ux + Math.cos(o.h) * uz),
            );
      if (od < need) {
        const k = (need - od) * (o.sp > g.sp ? 0.5 : 1) * Math.min(1, dt * 8);
        g.x += (ox / od) * k;
        g.z += (oz / od) * k;
      }
    }
    // inside the wire, nose and tail too: about 0.5 m of dog either side of the middle, along the way it faces
    const ax = Math.abs(Math.sin(g.h)),
      az = Math.abs(Math.cos(g.h));
    const lx = 1.3 - 0.08 - 0.5 * ax - 0.14 * az,
      lz = 1.0 - 0.08 - 0.5 * az - 0.14 * ax;
    g.x = clamp(g.x, RSC.px - lx, RSC.px + lx);
    g.z = clamp(g.z, RSC.pz - lz, RSC.pz + lz);
    // up on the cushion when standing on the bed
    const onBed = Math.hypot(g.x - RSC.px - RSC_BED.dx, g.z - RSC.pz - RSC_BED.dz) < RSC_BED.r;
    g.bed = (g.bed || 0) + ((onBed ? RSC_BED.top : 0) - (g.bed || 0)) * Math.min(1, dt * 10);
    g.sit += clamp((g.wantSit && g.sp < 0.25 ? 1 : 0) - g.sit, -dt * 3, dt * 2);
    if (near && (g.bark -= dt) <= 0) {
      g.bark = rand(3, 7);
      sfx('bark', d);
    }
    DOG_pose(g, n++, dt, near, near);
  }
  return n;
}
function RSC_adopt(g) {
  if (S.pet || !RSC.pen.includes(g)) return;
  if (!spend(RSC_FEE)) return toast(`The adoption fee is ${money(RSC_FEE)}.`);
  RSC.pen.splice(RSC.pen.indexOf(g), 1);
  g.bed = 0; // (off the cushion: on the ground with you)
  S.pet = { name: g.name, coat: g.coat.getHex() };
  PET.g = g;
  PET.stay = false;
  g.wantSit = false;
  // over the side of the pen to you
  const me = playerXYZ();
  g.x = me.x + (RSC.px - me.x) * 0.35;
  g.z = me.z + (RSC.pz - me.z) * 0.35;
  sfx('bark', 1);
  toast(`${g.name} is yours! ${g.name} goes where you go, and rides along when you drive.`, 4200);
  writeSave();
}
function RSC_rehome() {
  if (!S.pet) return;
  const g = PET.g;
  toast(`${S.pet.name} is back with Palm Paws, and will find a good home.`, 3200);
  S.pet = null;
  PET.g = null;
  if (g && RSC.pen.length < 3) {
    g.x = RSC.px;
    g.z = RSC.pz;
    g.sit = 0;
    g.hide = false;
    g.wt = 0;
    RSC.pen.push(g);
  }
  writeSave();
}

function PET_update(dt, me, n) {
  if (!S.pet) return n;
  let g = PET.g;
  if (!g) {
    g = PET.g = DOG_make(me.x, me.z, S.pet.coat);
    g.name = S.pet.name;
    g.hide = true;
  }
  g.t += dt;
  PET.biteT -= dt;
  const foot = PL.state === 'foot' && !PL.indoor,
    gap = Math.hypot(g.x - me.x, g.z - me.z);
  if (PET.stay) {
    // told to stay: it sits where it was, watching for you
    if (gap > 220) return n;
    g.sp = Math.max(0, g.sp - dt * 8);
    g.sit += clamp(1 - g.sit, 0, dt * 2);
    if (foot && gap < 30) g.h += wrapA(Math.atan2(me.x - g.x, me.z - g.z) - g.h) * Math.min(1, dt * 2);
    DOG_pose(g, n, dt, foot && gap < 4, true);
    return n + 1;
  }
  if (!foot) {
    // in the car with you, or waiting by the door while you're inside
    if (!g.hide && PL.veh && gap < 30) g.inCar = true;
    g.hide = true;
    g.sp = 0;
    return n;
  }
  const fx = Math.sin(PL.h),
    fz = Math.cos(PL.h),
    lx = Math.cos(PL.h),
    lz = -Math.sin(PL.h);
  if (g.hide || gap > 45) {
    // out with you: at your side (the left, or the right if that's a wall), or catching you up
    let x = me.x + lx * 1.1 - fx * 0.3,
      z = me.z + lz * 1.1 - fz * 0.3;
    if (!DOG_free(x, z)) {
      x = me.x - lx * 1.1 - fx * 0.3;
      z = me.z - lz * 1.1 - fz * 0.3;
    }
    if (!DOG_free(x, z)) {
      x = me.x - fx * 1.0;
      z = me.z - fz * 1.0;
    }
    // (nowhere to stand by you, in the sea say: it waits where it is, or in the car)
    if (!DOG_free(x, z)) {
      if (g.hide) return n;
      x = g.x;
      z = g.z;
    }
    g.x = x;
    g.z = z;
    g.h = PL.h;
    g.sp = 0;
    g.sit = 0;
    if (g.inCar) sfx('bark', 2);
    g.hide = g.inCar = false;
  }
  // someone after you (squared up for a fight, or holding you up): it goes for them, and pulls them down
  let foe = null,
    fd = 14;
  if (PET.biteT <= 0)
    for (const p of PEDS) {
      if (p.gone || p.dead || !(p.state === 'fight' || (p.mug && p.state === 'mug'))) continue;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < fd) {
        fd = d;
        foe = p;
      }
    }
  let tx, tz, want;
  if (foe) {
    tx = foe.x;
    tz = foe.z;
    want = 9.5;
    if ((g.bark -= dt) <= 0) {
      g.bark = rand(0.5, 0.9);
      sfx('bark', gap);
    }
    if (Math.hypot(foe.x - g.x, foe.z - g.z) < 0.95) {
      const a = Math.atan2(foe.x - g.x, foe.z - g.z);
      knockPed(foe, Math.sin(a) * 1.6, Math.cos(a) * 1.6, 1);
      foe.vy = 0.9;
      PET.biteT = 5;
      toast(`${g.name} sees them off!`, 1800);
    }
  } else {
    // at your side a little ahead on the left; sitting when you stand about, up and trotting when you go
    tx = me.x + fx * 0.35 + lx * 1.1;
    tz = me.z + fz * 0.35 + lz * 1.1;
    const d = Math.hypot(tx - g.x, tz - g.z);
    want = d < 0.35 ? 0 : clamp(d * 2.6, 0, 9.5);
    if (!isLandXZ(tx, tz)) want = 0; // (it waits on the shore while you swim)
  }
  // a car coming at it on the pavement: out of the way
  for (const v of VEHICLES)
    if (v !== PL.veh && v.speed > 4 && d2(v.pos.x, v.pos.z, g.x, g.z) < 25) {
      tx = g.x + (g.x - v.pos.x);
      tz = g.z + (g.z - v.pos.z);
      want = 6;
      break;
    }
  const dx = tx - g.x,
    dz = tz - g.z,
    dist = Math.hypot(dx, dz);
  if (dist > 0.05 && want > 0) g.h += wrapA(Math.atan2(dx, dz) - g.h) * Math.min(1, dt * 7);
  else if (PET.petT > 0 || dist < 0.6)
    g.h += wrapA(Math.atan2(me.x - g.x, me.z - g.z) - g.h) * Math.min(1, dt * 3);
  g.sp += clamp((dist > 0.15 ? want : 0) - g.sp, -dt * 10, dt * 8);
  const step = Math.min(g.sp * dt, dist),
    nx = g.x + Math.sin(g.h) * step,
    nz = g.z + Math.cos(g.h) * step;
  if (step > 0 && DOG_free(nx, nz)) {
    g.x = nx;
    g.z = nz;
    PET.stuck = 0;
  } else if (step > 0 && (PET.stuck += dt) > 1.2 && gap > 5) {
    g.hide = true; // (blocked by a wall: it finds its way round and catches you up)
    PET.stuck = 0;
  }
  // sitting: being made a fuss of, or when you've stood still a while
  PET.petT -= dt;
  g.idle = g.sp < 0.2 && !foe ? (g.idle || 0) + dt : 0;
  g.sit += clamp((PET.petT > 0 || g.idle > 2.5 ? 1 : 0) - g.sit, -dt * 4, dt * 2);
  DOG_pose(g, n, dt, PET.petT > 0 || (g.sp > 0.5 && !foe), !!foe || PET.petT > 0);
  return n + 1;
}

function DOG_actions(list) {
  if (PL.state !== 'foot' || PL.indoor) return;
  const me = playerXYZ();
  if (RSC.built && d2(me.x, me.z, RSC.px, RSC.pz) < 3.4 * 3.4) {
    if (!S.pet)
      for (const g of RSC.pen)
        list.push({ label: `Adopt ${g.name} · ${money(RSC_FEE)}`, run: () => RSC_adopt(g), pri: 3 });
    else list.push({ label: `Bring ${S.pet.name} back to the rescue`, run: RSC_rehome, pri: 1 });
  }
  const g = PET.g;
  if (!S.pet || !g) return;
  const d = Math.hypot(g.x - me.x, g.z - me.z);
  if (PET.stay) {
    if (d < 120) list.push({ label: `Call ${g.name}`, run: PET_call, pri: 2 });
    return;
  }
  if (g.hide) return;
  if (d < 2.2) list.push({ label: `Pet ${g.name}`, run: PET_pet, pri: 2 });
  if (d < 8)
    list.push({ label: `Tell ${g.name} to stay`, run: () => ((PET.stay = true), sfx('bark', 2)), pri: 1 });
}
function PET_pet() {
  PET.petT = 2.6;
  sfx('bark', 3);
  // a minute with a dog does you good
  if (PET.healT < S.time * 60 + S.day * 1440 - 30 && S.health < 100) {
    S.health = Math.min(100, S.health + 8);
    PET.healT = S.time * 60 + S.day * 1440;
  }
}
function PET_call() {
  PET.stay = false;
  sfx('bark', 3);
}

/* ================= stray cats =================
   A few street cats about the city's pavements, close in by the walls and shopfronts where real ones keep to: a
   domestic shorthair's build (about 25 cm at the shoulder, 45 cm nose to rump and a tail nearly as long), tabby,
   ginger, black, grey, cream or brown, with faint darker tabby bands over the back. Each one ambles a few metres
   along the wall at a time, then sits upright with its tail curled round its feet or settles into a loaf, and
   watches you go by. Come right up to it, run at it, drive up onto the pavement or fire a gun nearby and it
   bolts flat out, tail low, and is gone; stand next to a calm one and you can stroke it (most do not mind; some
   hiss and run). Jointed like the dogs (head, a tail in two parts, four legs), every cat's parts instances of
   one mesh per part: four draws for all of them, on Balanced and High only */
const STRAY = { list: [], next: 1, built: false };
const STRAY_N = () => (!Q().env ? 0 : SET.quality === 'high' ? 5 : 3);
const STRAY_COATS = [0x9a7a58, 0xd08a48, 0x1d1b1b, 0x85858a, 0xe4d8c4, 0x6a4c34, 0xb8b0a4];
// joints on the body (the cat faces +z, its feet on the ground at y 0): the neck, the root of the tail, and the
// shoulders and hips with each leg's place in the stride
const STRAY_NECK = [0, 0.235, 0.165],
  STRAY_TAIL = [0, 0.215, -0.215],
  STRAY_TSEG = 0.15,
  STRAY_LEG = 0.175,
  STRAY_HIPS = [
    [0.038, STRAY_LEG, 0.125, 0],
    [-0.038, STRAY_LEG, 0.125, 0.5],
    [0.042, STRAY_LEG, -0.165, 0.75],
    [-0.042, STRAY_LEG, -0.165, 0.25],
  ];
function STRAY_geos() {
  const T = VH_geo(),
    H = VH_geo(),
    L = VH_geo(),
    U = VH_geo(),
    COAT = 0xd6d6d6, // (each cat's own colour multiplies these: the coat a shade under its muzzle and chest)
    PALE = 0xffffff,
    DARK = 0x141212;
  // the body: a deep chest, a long supple back rising a little to the hips, the haunches rounding off
  DOG_loft(T, [
    [0.205, 0.198, 0.018, 0.018, 0.02],
    [0.18, 0.198, 0.05, 0.05, 0.062],
    [0.12, 0.192, 0.064, 0.056, 0.072],
    [0.04, 0.19, 0.06, 0.054, 0.058],
    [-0.05, 0.196, 0.058, 0.054, 0.05],
    [-0.13, 0.202, 0.066, 0.058, 0.058],
    [-0.19, 0.202, 0.056, 0.05, 0.058],
    [-0.225, 0.197, 0.026, 0.026, 0.032],
    [-0.238, 0.192, 0.008, 0.008, 0.008],
  ]);
  VH_ell(T, COAT, 0.038, 0.048, 0.046, 0, 0.228, 0.168, 0.55, 0, 0, 10); // the neck up into the head
  VH_ell(T, PALE, 0.04, 0.04, 0.03, 0, 0.17, 0.19, 0.3, 0, 0, 8); // the paler chest
  // the head from the top of the neck: a round skull, full cheeks, a short muzzle, a small nose, almond eyes and
  // tall pointed ears, turned a little out
  // (a cat's face is flat and round: the muzzle hardly stands out of it, the eyes are big and the ears are wide
  // at the base, set out towards the sides of the head)
  VH_ell(H, COAT, 0.047, 0.042, 0.04, 0, 0.045, 0.05, 0, 0, 0, 14);
  VH_ell(H, COAT, 0.053, 0.032, 0.034, 0, 0.03, 0.058, 0, 0, 0, 12);
  VH_ell(H, PALE, 0.021, 0.014, 0.012, 0, 0.024, 0.085, 0, 0, 0, 10);
  VH_ell(H, DARK, 0.007, 0.005, 0.005, 0, 0.034, 0.095, 0, 0, 0, 6);
  for (const s of [-1, 1]) {
    VH_ell(H, DARK, 0.014, 0.009, 0.006, s * 0.021, 0.052, 0.081, 0, s * 0.35, s * 0.2, 6);
    VH_cyl(H, COAT, 0.002, 0.027, 0.036, s * 0.032, 0.083, 0.036, -0.12, 0, -s * 0.42, 4);
  }
  // one length of tail, root at the origin, out along -z and tapering (two of them make the tail)
  VH_cyl(L, COAT, 0.017, 0.012, STRAY_TSEG, 0, 0, -STRAY_TSEG / 2, Math.PI / 2, 0, 0, 7);
  VH_ell(L, COAT, 0.012, 0.012, 0.016, 0, 0, -STRAY_TSEG, 0, 0, 0, 7);
  // a leg from the shoulder or hip down to a neat round paw
  VH_cyl(U, COAT, 0.022, 0.013, STRAY_LEG, 0, -STRAY_LEG / 2, 0, 0, 0, 0, 7);
  VH_ell(U, PALE, 0.016, 0.011, 0.022, 0, -STRAY_LEG + 0.009, 0.007, 0, 0, 0, 7);
  const torso = VH_build(T);
  // faint tabby bands over the back and sides (darkest along the spine), fading out under the belly
  const p = torso.attributes.position,
    c = torso.attributes.color;
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k),
      z = p.getZ(k),
      up = clamp((y - 0.17) / 0.07, 0, 1),
      band = Math.max(0, Math.sin(z * 58 + Math.abs(p.getX(k)) * 30)) ** 2;
    const f = 1 - 0.24 * band * up;
    c.setXYZ(k, c.getX(k) * f, c.getY(k) * f, c.getZ(k) * f);
  }
  return { torso, head: VH_build(H), tail: VH_build(L), leg: VH_build(U) };
}
function STRAY_build() {
  STRAY.built = true;
  const n = Math.max(1, STRAY_N());
  if (!STRAY_N()) return;
  const G = STRAY_geos(),
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const mk = (geo, k) => {
    const im = new THREE.InstancedMesh(geo, mat, n * k);
    im.frustumCulled = false;
    im.castShadow = Q().shadows;
    im.count = 0;
    im.visible = false;
    scene.add(im);
    return im;
  };
  STRAY.torso = mk(G.torso, 1);
  STRAY.head = mk(G.head, 1);
  STRAY.tail = mk(G.tail, 2);
  STRAY.leg = mk(G.leg, 4);
}
// a spot a cat can be: on the pavement (not the road, the sand or the water), clear of walls and kerbside things
function STRAY_ok(x, z) {
  if (!inCity(x, z) || onRoad(x, z) || isWater(x, z)) return false;
  const g = groundAt(x, z);
  for (const c of colsNear(x - 0.3, z - 0.3, x + 0.3, z + 0.3)) {
    if (c.y1 < g + 0.05 || c.y0 > g + 0.4) continue;
    if (
      c.r
        ? d2(x, z, c.cx, c.cz) < (c.r + 0.22) * (c.r + 0.22)
        : x > c.x0 - 0.22 && x < c.x1 + 0.22 && z > c.z0 - 0.22 && z < c.z1 + 0.22
    )
      return false;
  }
  return true;
}
// a clear line along the pavement from one spot to another
function STRAY_clear(x0, z0, x1, z1) {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.8));
  for (let i = 1; i <= n; i++)
    if (!STRAY_ok(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)) return false;
  return true;
}
// a new cat: on a sidewalk loop near you (out of sight when close), in by the building side of it
const STRAY_NEAR = [];
function STRAY_spawn(me) {
  // (the blocks round about you: one picked from the whole city was rarely anywhere near)
  STRAY_NEAR.length = 0;
  for (const b of PED_BLOCKS)
    if (b.x1 > me.x - 110 && b.x0 < me.x + 110 && b.z1 > me.z - 110 && b.z0 < me.z + 110) STRAY_NEAR.push(b);
  for (let tries = 0; tries < 12 && STRAY_NEAR.length; tries++) {
    const b = STRAY_NEAR[Math.floor(Math.random() * STRAY_NEAR.length)];
    // a point round the loop, then a metre or so in from it towards the buildings
    const side = Math.floor(Math.random() * 4),
      u = Math.random(),
      inn = rand(0.6, 1.6);
    const x = side < 2 ? b.x0 + (b.x1 - b.x0) * u : side === 2 ? b.x0 + inn : b.x1 - inn,
      z = side >= 2 ? b.z0 + (b.z1 - b.z0) * u : side === 0 ? b.z0 + inn : b.z1 - inn;
    const d = Math.hypot(x - me.x, z - me.z);
    if (d < 30 || d > 110 || (d < 70 && TR_inView(x, z, 0.3)) || !STRAY_ok(x, z)) continue;
    STRAY.list.push({
      x,
      z,
      y: groundAt(x, z),
      h: Math.random() * Math.PI * 2,
      sp: 0,
      ph: Math.random(),
      coat: new THREE.Color(STRAY_COATS[Math.floor(Math.random() * STRAY_COATS.length)]),
      st: Math.random() < 0.6 ? 'sit' : 'walk',
      t: rand(2, 9),
      tx: x,
      tz: z,
      sit: 0,
      loaf: Math.random() < 0.35,
      down: 0,
      look: 0,
      lookP: 0,
      tw: Math.random() * 6,
      shy: Math.random() < 0.3, // the kind that hisses when you reach for it
      side: Math.random() < 0.5 ? 1 : -1, // which way its tail curls
    });
    return;
  }
}
// somewhere new a few metres along, along the wall more often than out from it
function STRAY_wander(c) {
  for (let k = 0; k < 6; k++) {
    const a = c.h + (Math.random() < 0.6 ? rand(-0.6, 0.6) : rand(-Math.PI, Math.PI)),
      L = rand(2, 7),
      x = c.x + Math.sin(a) * L,
      z = c.z + Math.cos(a) * L;
    if (STRAY_clear(c.x, c.z, x, z)) {
      c.tx = x;
      c.tz = z;
      return true;
    }
  }
  return false;
}
// away from what scared it, along whichever way is open
function STRAY_bolt(c, fx, fz) {
  c.st = 'bolt';
  c.t = rand(2.2, 3.2);
  const a0 = Math.atan2(c.x - fx, c.z - fz);
  for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
    const x = c.x + Math.sin(a0 + da) * 12,
      z = c.z + Math.cos(a0 + da) * 12;
    if (STRAY_clear(c.x, c.z, x, z)) {
      c.tx = x;
      c.tz = z;
      return;
    }
  }
  c.tx = c.x + Math.sin(a0) * 12;
  c.tz = c.z + Math.cos(a0) * 12;
}
function STRAY_update(dt) {
  if (STATE !== 'play') return;
  if (!STRAY.built) {
    if (!LAZY_run(STRAY_build)) return;
  }
  if (!STRAY.torso) return;
  const me = playerXYZ(),
    N = PL.indoor ? 0 : STRAY_N();
  if ((STRAY.next -= dt) <= 0) {
    STRAY.next = rand(2, 4);
    if (STRAY.list.length < N) STRAY_spawn(me);
  }
  const plFoot = PL.state === 'foot' && !PL.indoor,
    plSp = plFoot ? Math.hypot(PL.vx, PL.vz) : 0,
    shot = WPN.sinceShot < 0.12;
  let n = 0;
  for (let i = STRAY.list.length - 1; i >= 0; i--) {
    const c = STRAY.list[i],
      dme = Math.hypot(c.x - me.x, c.z - me.z);
    // gone round the corner (or too far off to matter)
    if (
      dme > 140 ||
      i >= N ||
      (c.st === 'bolt' && c.t <= 0 && dme > 30 && !TR_inView(c.x, c.z, 0.3)) ||
      (c.st === 'bolt' && dme > 60)
    ) {
      STRAY.list.splice(i, 1);
      continue;
    }
    c.t -= dt;
    // what scares it: you right up close or coming at a run, a car up on the pavement, gunfire nearby
    if (c.st !== 'bolt') {
      let fx = null,
        fz = null;
      if ((plFoot && (dme < 1.1 || (dme < 4 && plSp > 3.2))) || (shot && dme < 40)) {
        fx = me.x;
        fz = me.z;
      } else
        for (const v of VEHICLES)
          if (v.speed > 2 && d2(v.pos.x, v.pos.z, c.x, c.z) < 36 && !onRoad(v.pos.x, v.pos.z)) {
            fx = v.pos.x;
            fz = v.pos.z;
            break;
          }
      // (one you have just stroked lets you stand right by it, but not a gunshot)
      if (fx !== null && ((c.calm || 0) <= 0 || (shot && dme < 40))) {
        STRAY_bolt(c, fx, fz);
        if (dme < 25) sfx('hiss', dme);
      }
    }
    c.calm = (c.calm || 0) - dt;
    // the plan: amble to a spot, sit (or settle into a loaf) a while, amble on
    let want = 0;
    if (c.st === 'walk') {
      want = 0.65;
      if (Math.hypot(c.tx - c.x, c.tz - c.z) < 0.25) {
        c.st = 'sit';
        c.t = rand(5, 16);
        c.loaf = Math.random() < 0.35;
      }
    } else if (c.st === 'sit') {
      if (c.t <= 0) {
        if (STRAY_wander(c)) c.st = 'walk';
        else c.t = rand(3, 8);
      }
    } else if (c.st === 'bolt') want = Math.hypot(c.tx - c.x, c.tz - c.z) > 0.4 ? 6.5 : 0;
    // sitting and loafing take a moment to get into and out of
    const down = c.st === 'sit' && c.sp < 0.1 ? 1 : 0;
    c.sit += clamp(down - c.sit, -dt * 5, dt * 2);
    const dx = c.tx - c.x,
      dz = c.tz - c.z,
      dist = Math.hypot(dx, dz);
    if (want > 0 && c.sit < 0.3 && dist > 0.05) {
      c.h += wrapA(Math.atan2(dx, dz) - c.h) * Math.min(1, dt * (c.st === 'bolt' ? 10 : 5));
      c.sp += clamp(want - c.sp, -dt * 6, dt * (c.st === 'bolt' ? 30 : 3));
    } else c.sp = Math.max(0, c.sp - dt * 6);
    const step = Math.min(c.sp * dt, dist);
    const nx = c.x + Math.sin(c.h) * step,
      nz = c.z + Math.cos(c.h) * step;
    if (STRAY_ok(nx, nz)) {
      c.x = nx;
      c.z = nz;
    } else if (c.st === 'walk') ((c.st = 'sit'), (c.t = rand(2, 5)));
    // it watches you while you are about (head turned to you, within reason)
    let look = Math.sin(c.tw * 0.4) * 0.5,
      lookP = 0;
    if (dme < 9 && c.st !== 'bolt') {
      look = clamp(wrapA(Math.atan2(me.x - c.x, me.z - c.z) - c.h), -1.1, 1.1);
      lookP = -0.15;
    }
    c.look += (look - c.look) * Math.min(1, dt * 4);
    c.lookP += (lookP - c.lookP) * Math.min(1, dt * 4);
    c.tw += dt;
    STRAY_pose(c, n++, dt);
  }
  for (const m of [STRAY.torso, STRAY.head]) DOG_done(m, n);
  DOG_done(STRAY.tail, n * 2);
  DOG_done(STRAY.leg, n * 4);
}
const STRAY_HAUNCH = new THREE.Matrix4().makeScale(1.45, 1, 1.5),
  // sitting, the haunch is a round bulge folded down beside the belly; in a loaf the legs are out of sight
  STRAY_FOLD = new THREE.Matrix4().makeScale(1.9, 0.42, 1.9),
  STRAY_TUCK = new THREE.Matrix4().makeScale(0.6, 0.12, 0.6);
// one cat drawn as instance n: walking or running, sitting up (c.sit with c.loaf off) or loafing
function STRAY_pose(c, n, dt) {
  c.y = groundAt(c.x, c.z);
  const run = c.sp > 2.5,
    sit = c.sit,
    loaf = c.loaf ? sit : 0,
    up = c.loaf ? 0 : sit;
  // a walk's stride about 40 cm; at a run, a bounding gallop of over a metre
  c.ph = (c.ph + (c.sp * dt) / (run ? 1.1 : 0.42)) % 1;
  const amp = clamp(c.sp / 0.6, 0, 1) * (run ? 0.85 : 0.42) * (1 - sit);
  const bob = run ? Math.abs(Math.sin(c.ph * Math.PI * 2)) * 0.035 * amp : 0;
  // sitting up, the body tips back about the shoulders until the rump is down; a loaf sinks the whole cat down
  // onto its folded legs
  // (sat up, a cat's back curls and its body draws in: the body shortens a fifth and stands at about 40
  // degrees, the rump down on the ground behind the forelegs)
  const pitch = -0.7 * up;
  DOG_M.compose(
    DOG_P.set(c.x, c.y + bob - 0.115 * loaf, c.z),
    DOG_Q.setFromEuler(DOG_E.set(0, c.h, 0)),
    DOG_S,
  );
  if (up > 0.001)
    DOG_M.multiply(DOG_A.makeTranslation(0, STRAY_LEG, 0.125))
      .multiply(DOG_B.makeRotationX(pitch))
      .multiply(DOG_A.makeScale(1, 1, 1 - 0.2 * up))
      .multiply(DOG_A.makeTranslation(0, -STRAY_LEG, -0.125));
  STRAY.torso.setMatrixAt(n, DOG_M);
  STRAY.torso.setColorAt(n, c.coat);
  // the head held level whatever the body does, turned to what it is watching
  DOG_A.compose(
    DOG_P.set(STRAY_NECK[0], STRAY_NECK[1], STRAY_NECK[2]),
    DOG_Q.setFromEuler(DOG_E.set(c.lookP - pitch + (run ? 0.25 : 0), c.look, 0, 'YXZ')),
    DOG_S,
  );
  STRAY.head.setMatrixAt(n, DOG_B.multiplyMatrices(DOG_M, DOG_A));
  STRAY.head.setColorAt(n, c.coat);
  // the tail: up in a loose question mark on a walk, straight out behind at a run, curled round the feet when it
  // sits, along its side in a loaf; the tip never quite still
  const tw = Math.sin(c.tw * 2.3) * 0.18 + Math.sin(c.tw * 0.9) * 0.1,
    mv = 1 - sit;
  const p1 = (run ? 0.1 : 1.15) * mv + (-pitch - 0.06) * up + -0.05 * loaf,
    y1 = (1.25 * up + 1.35 * loaf) * c.side,
    p2 = (run ? -0.05 : 0.85) * mv + -0.04 * sit,
    y2 = tw * (0.4 + 0.6 * mv) + (1.35 * up + 1.0 * loaf) * c.side;
  DOG_A.compose(
    DOG_P.set(STRAY_TAIL[0], STRAY_TAIL[1], STRAY_TAIL[2]),
    DOG_Q.setFromEuler(DOG_E.set(p1, y1, 0, 'YXZ')),
    DOG_S,
  );
  DOG_B.multiplyMatrices(DOG_M, DOG_A);
  STRAY.tail.setMatrixAt(n * 2, DOG_B);
  STRAY.tail.setColorAt(n * 2, c.coat);
  DOG_A.compose(
    DOG_P.set(0, 0, -STRAY_TSEG),
    DOG_Q.setFromEuler(DOG_E.set(p2, y2, 0, 'YXZ')),
    DOG_V.set(0.82, 0.82, 1),
  );
  STRAY.tail.setMatrixAt(n * 2 + 1, DOG_C.multiplyMatrices(DOG_B, DOG_A));
  STRAY.tail.setColorAt(n * 2 + 1, c.coat);
  STRAY_HIPS.forEach(([hx, hy, hz, off], k) => {
    // a walk: one foot after another; a run: a gallop, the forelegs together and then the hind, reaching far
    const fore = k < 2,
      o = run ? (fore ? 0 : 0.5) + (k % 2) * 0.08 : off,
      swing = Math.sin((c.ph + o) * Math.PI * 2) * amp;
    // sitting up: the forelegs straight down to the ground, the haunches folded flat forward beside the belly;
    // a loaf: every leg folded in under the body
    const ux = fore ? -swing * mv - pitch * up + 1.45 * loaf : -swing * mv - 0.87 * up - 1.35 * loaf;
    DOG_A.compose(DOG_P.set(hx, hy, hz), DOG_Q.setFromEuler(DOG_E.set(ux, 0, 0)), DOG_S);
    DOG_B.multiplyMatrices(DOG_M, DOG_A);
    DOG_B.multiply(loaf > 0.5 ? STRAY_TUCK : fore ? DOG_A.identity() : up > 0.5 ? STRAY_FOLD : STRAY_HAUNCH);
    STRAY.leg.setMatrixAt(n * 4 + k, DOG_B);
    STRAY.leg.setColorAt(n * 4 + k, c.coat);
  });
}
// stroking a calm cat: most purr and stay; the shy ones hiss and go
function STRAY_actions(list) {
  if (PL.state !== 'foot' || PL.indoor) return;
  const me = playerXYZ();
  for (const c of STRAY.list)
    if (c.st === 'sit' && c.sit > 0.8 && Math.hypot(c.x - me.x, c.z - me.z) < 1.6) {
      list.push({ label: 'Stroke the cat', run: () => STRAY_stroke(c), pri: 2 });
      return;
    }
}
function STRAY_stroke(c) {
  const me = playerXYZ();
  if (c.shy) {
    sfx('hiss', 1);
    STRAY_bolt(c, me.x, me.z);
    return;
  }
  sfx('meow', 1);
  c.calm = 6; // it lets you stand right by it a while
  c.t = Math.max(c.t, 8);
}
