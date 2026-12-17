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
  VH_ell(T, COAT, 0.145, 0.165, 0.2, 0, 0.5, 0.15, 0, 0, 0, 12);
  VH_ell(T, COAT, 0.13, 0.13, 0.17, 0, 0.5, -0.04, 0, 0, 0, 10);
  VH_ell(T, COAT, 0.14, 0.15, 0.17, 0, 0.51, -0.21, 0, 0, 0, 12);
  VH_ell(T, SHADE, 0.11, 0.07, 0.16, 0, 0.4, 0.12, 0, 0, 0, 8); // the darker underside of the chest
  VH_cyl(T, COAT, 0.07, 0.085, 0.2, 0, 0.6, 0.27, -0.75, 0, 0, 10);
  VH_cyl(T, 0xb01818, 0.083, 0.083, 0.035, 0, 0.6, 0.29, -0.75, 0, 0, 12);
  // the head from the top of the neck: the skull, the muzzle, the black nose, the eyes and the floppy ears
  VH_ell(H, COAT, 0.075, 0.075, 0.09, 0, 0.045, 0.06, 0, 0, 0, 10);
  VH_ell(H, COAT, 0.05, 0.045, 0.085, 0, 0.012, 0.16, 0.1, 0, 0, 8);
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
  VH_cyl(W, COAT, 0.02, 0.03, DOG_LO, 0, -DOG_LO / 2, 0, 0, 0, 0, 7);
  VH_ell(W, SHADE, 0.038, 0.026, 0.05, 0, -DOG_LO + 0.02, 0.02, 0, 0, 0, 7);
  return { torso: VH_build(T), head: VH_build(H), tail: VH_build(L), up: VH_build(U), lo: VH_build(W) };
}
function DOG_build() {
  DOG.built = true;
  const G = DOG_geos(),
    n = DOG_N(),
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
  DOG_Q = new THREE.Quaternion(),
  DOG_E = new THREE.Euler(),
  DOG_P = new THREE.Vector3(),
  DOG_S = new THREE.Vector3(1, 1, 1),
  DOG_V = new THREE.Vector3(),
  DOG_Y = new THREE.Vector3(0, 1, 0);
function DOG_update(dt) {
  if (STATE !== 'play') return;
  if (!DOG.built) DOG_build();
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
    g.y = groundAt(g.x, g.z);
    // the gait: the stride runs with the ground covered (a walk under about 1.8 m/s, a trot over it)
    const trot = g.sp > 1.8;
    g.ph = (g.ph + (g.sp * dt) / (trot ? 1.1 : 0.75)) % 1;
    const amp = clamp(g.sp / 1.2, 0, 1) * (trot ? 0.62 : 0.45);
    // the head: down to sniff when standing about, up and alert when barking
    const wantHead = close || down ? -0.35 : g.sp < 0.2 ? 0.55 : 0.05;
    g.head += (wantHead - g.head) * Math.min(1, dt * 3);
    g.wag += dt * (close ? 16 : 5);
    // the whole dog
    const bob = Math.abs(Math.sin(g.ph * Math.PI * 4)) * 0.018 * amp;
    DOG_M.compose(DOG_P.set(g.x, g.y + bob, g.z), DOG_Q.setFromEuler(DOG_E.set(0, g.h, 0)), DOG_S);
    DOG.torso.setMatrixAt(n, DOG_M);
    DOG.torso.setColorAt(n, g.coat);
    if (!DOG.lite) {
      DOG_A.compose(DOG_P.set(...DOG_NECK), DOG_Q.setFromEuler(DOG_E.set(g.head, 0, 0)), DOG_S);
      DOG.head.setMatrixAt(n, DOG_B.multiplyMatrices(DOG_M, DOG_A));
      DOG.head.setColorAt(n, g.coat);
      DOG_A.compose(
        DOG_P.set(...DOG_TAIL),
        // carried low and easy on a walk, up and wagging hard when it is pleased to see you
        DOG_Q.setFromEuler(DOG_E.set(close ? 0.3 : -0.35, Math.sin(g.wag) * (close ? 0.7 : 0.25), 0, 'YXZ')),
        DOG_S,
      );
      DOG.tail.setMatrixAt(n, DOG_B.multiplyMatrices(DOG_M, DOG_A));
      DOG.tail.setColorAt(n, g.coat);
    }
    DOG_HIPS.forEach(([hx, hy, hz, off], k) => {
      // a walk: each foot in turn (left fore, right hind, right fore, left hind); a trot: the diagonal pairs
      const o = trot ? (k === 0 || k === 3 ? 0 : 0.5) : off,
        a = (g.ph + o) * Math.PI * 2,
        swing = Math.sin(a) * amp,
        lift = Math.max(0, Math.cos(a)) * amp,
        fore = k < 2;
      DOG_A.compose(
        DOG_P.set(hx, hy, hz),
        DOG_Q.setFromEuler(DOG_E.set(-swing - (fore ? 0 : 0.18), 0, 0, 'XYZ')),
        DOG_S,
      );
      DOG_B.multiplyMatrices(DOG_M, DOG_A);
      DOG.up.setMatrixAt(n * 4 + k, DOG_B);
      DOG.up.setColorAt(n * 4 + k, g.coat);
      if (DOG.lite) return;
      // the fore knee (the wrist) folds back as the foot lifts; behind, the thigh angles forward and the leg below
      // the stifle back to the hock (the dog's Z-shaped hind leg), folding further as the foot comes up
      DOG_A.compose(
        DOG_P.set(0, -DOG_UP, 0),
        DOG_Q.setFromEuler(DOG_E.set(fore ? lift * 1.3 : 0.36 + lift * 0.7, 0, 0)),
        DOG_S,
      );
      DOG.lo.setMatrixAt(n * 4 + k, DOG_B.multiply(DOG_A));
      DOG.lo.setColorAt(n * 4 + k, g.coat);
    });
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
  for (const m of [DOG.torso, DOG.head, DOG.tail]) if (m) DOG_done(m, n);
  for (const m of [DOG.up, DOG.lo]) if (m) DOG_done(m, n * 4);
  DOG_done(DOG.lead, nl);
}
function DOG_done(m, k) {
  m.count = k;
  m.visible = k > 0;
  if (k) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
