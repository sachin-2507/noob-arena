/* Palmora traffic and police. AI drivers plan a route over the road grid one junction ahead, pick the
   right lane for the next turn (right turns from the kerb lane, left turns from the inner lane), signal,
   follow the lane with pure-pursuit steering, keep a safe gap to whatever is on their path, stop at red
   lights and for people on crossings, yield to oncoming traffic when turning left, pull over for sirens
   and go around stalled cars. Police chase what they last saw, box you in, get out on foot and give up
   when they lose you. */
'use strict';

const LANES = [1.85, 5.2];
const TR_IN = 1.85,
  TR_OUT = 5.2;
const TR_STOPD = 11.4; // stop line, measured from the junction centre (where the front bumper waits)
const TR_CURVE = 10; // lanes end here and the turn curve starts
const TR_NS = 14; // path samples used to look for obstacles
const TR_SX = new Float32Array(TR_NS),
  TR_SZ = new Float32Array(TR_NS),
  TR_SD = new Float32Array(TR_NS);
const TR_T = { x: 0, z: 0, dx: 0, dz: 1, err: 0 }; // scratch: pursuit target
const TR_OB = { v: null, spd: 0, ped: false }; // scratch: what blocks the path
const TR_CAMF = new THREE.Vector3();
const TR_ROADPEDS = [];
let TR_frameT = 0;

function laneEnds(A, B, lane) {
  const dx = Math.sign(B.x - A.x),
    dz = Math.sign(B.z - A.z),
    rx = -dz,
    rz = dx;
  return {
    sx: A.x + dx * 10 + rx * lane,
    sz: A.z + dz * 10 + rz * lane,
    ex: B.x - dx * 10 + rx * lane,
    ez: B.z - dz * 10 + rz * lane,
    dx,
    dz,
    rx,
    rz,
  };
}
function chooseNext(fromId, atId) {
  const n = NODES[atId];
  const opts = n.nb.filter((x) => x !== fromId);
  return opts.length ? pick(opts) : fromId;
}
// most drivers carry straight on; turns are a little less common
function TR_chooseNext(fromId, atId) {
  const A = NODES[fromId],
    B = NODES[atId];
  if (A && B && Math.random() < 0.45) {
    const s = nodeId(B.i + Math.sign(B.i - A.i), B.j + Math.sign(B.j - A.j));
    if (B.nb.includes(s)) return s;
  }
  return chooseNext(fromId, atId);
}
// 'S' straight, 'R' right, 'L' left, 'U' u-turn, from two axis directions
function TR_turn(ax, az, bx, bz) {
  const dot = ax * bx + az * bz;
  if (dot > 0.5) return 'S';
  if (dot < -0.5) return 'U';
  return ax * bz - az * bx > 0 ? 'R' : 'L';
}
function TR_laneFor(turn, cur) {
  return turn === 'S' ? cur : turn === 'L' ? TR_IN : TR_OUT;
}
const TR_TURNV = { S: 99, R: 5.2, L: 7, U: 3.6 };

/* ---------------- route planning ---------------- */
// plan: the junctions to take after toId, in order (an ambulance's way to a patient); then it drives at random
function TR_newAI(v, fromId, toId, mode, plan) {
  const ai = v.ai || (v.ai = {});
  Object.assign(ai, {
    mode: mode || ai.mode || 'traffic',
    plan: plan || null,
    route: [fromId, toId],
    k: 0,
    pts: [],
    pi: 0,
    stops: [],
    from: fromId,
    to: toId,
    off: 0,
    offT: 0,
    offHold: 0,
    sig: 0,
    sigT: 0,
    turnV: 99,
    turnLeft: 0,
    stuck: 0,
    blockT: 0,
    wallT: 0,
    rev: 0,
    revN: 0,
    obv: null,
  });
  if (ai.cruise === undefined) ai.cruise = rand(10, 14);
  const r = ai.route;
  r.push(ai.plan && ai.plan.length ? ai.plan.shift() : TR_chooseNext(r[0], r[1]));
  const A = NODES[r[0]],
    B = NODES[r[1]],
    C = NODES[r[2]];
  const dx = Math.sign(B.x - A.x),
    dz = Math.sign(B.z - A.z);
  const t = TR_turn(dx, dz, Math.sign(C.x - B.x), Math.sign(C.z - B.z));
  ai.laneEnd = TR_laneFor(t, pick(LANES));
  ai.lane = ai.laneEnd;
  ai.pts.push({
    x: B.x - dx * TR_CURVE - dz * ai.laneEnd,
    z: B.z - dz * TR_CURVE + dx * ai.laneEnd,
  });
  ai.stops.push({ n: B, ns: dx === 0, dx, dz, turn: t });
  return ai;
}
function TR_appendLeg(ai) {
  const r = ai.route;
  while (r.length < ai.k + 4)
    r.push(ai.plan && ai.plan.length ? ai.plan.shift() : TR_chooseNext(r[r.length - 2], r[r.length - 1]));
  const A = NODES[r[ai.k]],
    B = NODES[r[ai.k + 1]],
    C = NODES[r[ai.k + 2]],
    D = NODES[r[ai.k + 3]];
  const d1x = Math.sign(B.x - A.x),
    d1z = Math.sign(B.z - A.z),
    d2x = Math.sign(C.x - B.x),
    d2z = Math.sign(C.z - B.z);
  const r1x = -d1z,
    r1z = d1x,
    r2x = -d2z,
    r2z = d2x;
  const t1 = TR_turn(d1x, d1z, d2x, d2z);
  const laneIn = ai.laneEnd,
    laneOut = TR_laneFor(t1, laneIn);
  const t2 = TR_turn(d2x, d2z, Math.sign(D.x - C.x), Math.sign(D.z - C.z));
  let laneC = TR_laneFor(t2, laneOut);
  if (t2 === 'S' && Math.random() < 0.12) laneC = laneOut === TR_IN ? TR_OUT : TR_IN;
  const P = ai.pts;
  const sx = B.x - d1x * TR_CURVE + r1x * laneIn,
    sz = B.z - d1z * TR_CURVE + r1z * laneIn;
  const ex = B.x + d2x * TR_CURVE + r2x * laneOut,
    ez = B.z + d2z * TR_CURVE + r2z * laneOut;
  if (t1 === 'U') {
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      P.push({
        x: B.x + r1x * laneIn * Math.cos(a) + d1x * 4.5 * Math.sin(a),
        z: B.z + r1z * laneIn * Math.cos(a) + d1z * 4.5 * Math.sin(a),
        c: 1,
      });
    }
  } else if (t1 !== 'S') {
    // quadratic curve through the point where the two lane lines cross
    // (right turns hug the inside a little less so the car clears the kerb corner)
    const dr = d2x * r1x + d2z * r1z,
      k = t1 === 'R' ? 0.77 : 1;
    const cx = B.x + (r2x * laneOut + d2x * dr * laneIn) * k,
      cz = B.z + (r2z * laneOut + d2z * dr * laneIn) * k;
    for (let k = 1; k <= 5; k++) {
      const t = k / 6,
        u = 1 - t;
      P.push({
        x: u * u * sx + 2 * u * t * cx + t * t * ex,
        z: u * u * sz + 2 * u * t * cz + t * t * ez,
        c: 1,
      });
    }
  }
  P.push({ x: ex, z: ez });
  if (laneC !== laneOut) {
    // change lanes early in the block, with the indicator on
    P.push({
      x: B.x + d2x * 24 + r2x * laneOut,
      z: B.z + d2z * 24 + r2z * laneOut,
      lc: laneC > laneOut ? 1 : -1,
    });
    P.push({ x: B.x + d2x * 44 + r2x * laneC, z: B.z + d2z * 44 + r2z * laneC });
  }
  P.push({ x: C.x - d2x * TR_CURVE + r2x * laneC, z: C.z - d2z * TR_CURVE + r2z * laneC });
  ai.stops.push({ n: C, ns: d2x === 0, dx: d2x, dz: d2z, turn: t2 });
  ai.laneEnd = laneC;
  ai.k++;
  ai.from = B.id;
  ai.to = C.id;
  if (ai.k > 6) {
    r.splice(0, ai.k);
    ai.k = 0;
  }
}
// put a car that left its path (pushed, chased, carjacked back) onto the nearest sensible lane
function TR_reroute(v) {
  const n = nearestNode(v.pos.x, v.pos.z);
  if (!n || !n.nb.length) return false;
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  let best = null,
    bs = -1e9,
    bFrom = 0,
    bTo = 0;
  for (const m of n.nb) {
    const M = NODES[m];
    const dx = Math.sign(M.x - n.x),
      dz = Math.sign(M.z - n.z);
    // drive n -> m, or m -> n if we are already on that segment heading back to n
    const along = (v.pos.x - n.x) * dx + (v.pos.z - n.z) * dz;
    for (const dir of [1, -1]) {
      const score = (dx * f + dz * c) * dir + (dir < 0 && along > 12 ? 0.3 : 0);
      if (score > bs) {
        bs = score;
        best = M;
        bFrom = dir > 0 ? n.id : m;
        bTo = dir > 0 ? m : n.id;
      }
    }
  }
  if (!best) return false;
  TR_newAI(v, bFrom, bTo, undefined, v.ai && v.ai.replan ? v.ai.replan(bTo) : null);
  // start from where we are, aiming down the lane
  const A = NODES[bFrom],
    B = NODES[bTo];
  const dx = Math.sign(B.x - A.x),
    dz = Math.sign(B.z - A.z);
  const along = clamp((v.pos.x - A.x) * dx + (v.pos.z - A.z) * dz + 8, TR_CURVE, SPC - TR_CURVE - 2);
  v.ai.pts.unshift(
    { x: v.pos.x, z: v.pos.z },
    { x: A.x + dx * along - dz * v.ai.laneEnd, z: A.z + dz * along + dx * v.ai.laneEnd },
  );
  return true;
}

/* follow the planned path: find where we are on it and the point `look` metres further on */
function TR_follow(v, ai, look) {
  const P = ai.pts;
  while (P.length - ai.pi < 12) TR_appendLeg(ai);
  while (ai.pi < P.length - 2) {
    const a = P[ai.pi],
      b = P[ai.pi + 1];
    const ux = b.x - a.x,
      uz = b.z - a.z;
    const t = ((v.pos.x - a.x) * ux + (v.pos.z - a.z) * uz) / (ux * ux + uz * uz || 1e-6);
    if (t < 1) break;
    ai.pi++;
    if (P[ai.pi].lc) {
      ai.sig = P[ai.pi].lc;
      ai.sigT = 3.2;
    }
  }
  if (ai.pi > 24) {
    P.splice(0, ai.pi);
    ai.pi = 0;
  }
  let a = P[ai.pi],
    b = P[ai.pi + 1];
  let ux = b.x - a.x,
    uz = b.z - a.z,
    l = Math.hypot(ux, uz) || 1e-6;
  const t = clamp(((v.pos.x - a.x) * ux + (v.pos.z - a.z) * uz) / (l * l), 0, 1);
  let x = a.x + ux * t,
    z = a.z + uz * t;
  TR_T.err = Math.hypot(v.pos.x - x, v.pos.z - z);
  // samples along the path for obstacle checks, starting at our front
  let i = ai.pi,
    segLeft = l * (1 - t),
    walked = 0;
  const step = 2.4;
  let need = v.half || 1.5;
  let sk = 0,
    lookDone = false;
  ux /= l;
  uz /= l;
  for (let guard = 0; guard < 60; guard++) {
    // next event: lookahead point or a sample
    const nextS = sk < TR_NS ? need : 1e9;
    const nextE = Math.min(lookDone ? 1e9 : look, nextS);
    if (nextE === 1e9) break;
    const go = nextE - walked;
    if (go <= segLeft) {
      x += ux * go;
      z += uz * go;
      segLeft -= go;
      walked = nextE;
      const ox = -uz * ai.off,
        oz = ux * ai.off;
      if (!lookDone && nextE === look) {
        TR_T.x = x + ox;
        TR_T.z = z + oz;
        TR_T.dx = ux;
        TR_T.dz = uz;
        lookDone = true;
      }
      if (nextS === nextE) {
        TR_SX[sk] = x + ox;
        TR_SZ[sk] = z + oz;
        TR_SD[sk] = walked;
        sk++;
        need += step;
      }
    } else {
      walked += segLeft;
      i++;
      if (i >= P.length - 1) break;
      a = P[i];
      b = P[i + 1];
      x = a.x;
      z = a.z;
      ux = b.x - a.x;
      uz = b.z - a.z;
      l = Math.hypot(ux, uz) || 1e-6;
      ux /= l;
      uz /= l;
      segLeft = l;
    }
  }
  for (; sk < TR_NS; sk++) {
    TR_SX[sk] = x;
    TR_SZ[sk] = z;
    TR_SD[sk] = 1e9;
  }
  if (!lookDone) {
    TR_T.x = x;
    TR_T.z = z;
    TR_T.dx = ux;
    TR_T.dz = uz;
  }
}
// pure pursuit: the steering that puts us on an arc through the target point
const TR_PS = { alpha: 0, steer: 0 };
function TR_steerTo(v, tx, tz) {
  const ldx = tx - v.pos.x,
    ldz = tz - v.pos.z,
    Ld = Math.hypot(ldx, ldz) || 1;
  const alpha = wrapA(Math.atan2(ldx, ldz) - v.h);
  const wb = (v.def.len || 4) * 0.62;
  const sa = Math.atan((2 * Math.sin(alpha) * wb) / Ld);
  const fv = Math.abs(v.spd || 0);
  TR_PS.alpha = alpha;
  TR_PS.steer = clamp((sa * (1 + fv / (v.kind === 'bike' ? 30 : 22))) / (v.def.steer || 0.6), -1, 1);
  return TR_PS;
}
/* nearest thing on our path (vehicles, people on the road, the player on foot): free distance in metres */
// does o wait for v, by way of up to four others? and is it v's turn to go
function TR_ring(v, o) {
  let first = true;
  for (let k = 0, q = o; k < 5; k++) {
    if (q === v) return first || v.ai.waitT > 5;
    if (!q || !q.ai || q.speed > 0.5 || (q.ai.goT > 0 && q !== o)) return false;
    if (q.uid < v.uid) first = false;
    q = q.ai.obv;
  }
  return false;
}
function TR_pathBlock(v, n) {
  TR_OB.v = null;
  TR_OB.spd = 0;
  TR_OB.ped = false;
  let best = 1e9;
  const hw = (v.def.wid || 1.8) / 2;
  const range = Math.min(TR_SD[n - 1], 60) + 6;
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  for (const o of VEHICLES) {
    if (o === v) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    if (Math.abs(dx) > range || Math.abs(dz) > range || Math.abs(o.pos.y - v.pos.y) > 3) continue;
    if (dx * f + dz * c < -1) continue; // behind us
    if (o.kind === 'plane' && !o.ground) continue;
    // break deadlocks: cars waiting for each other (two, or a ring of them) go one at a time, the oldest first; if
    // that one can't get by, another tries. Whoever goes keeps its turn a moment, or it stopped again as soon as it
    // moved, and they stood there for good
    if (v.ai.goT > 0 && v.ai.goOb === o) continue;
    if (o.speed < 1 && (v.ai.waitT || 0) > 1.5 && TR_ring(v, o)) {
      v.ai.goT = 2.5;
      v.ai.goOb = o;
      continue;
    }
    const rr = (o.radius || 1) + hw + 0.2;
    const oh = o.half || 0,
      of = Math.sin(o.h) * oh,
      oc = Math.cos(o.h) * oh;
    for (let k = 0; k < n; k++) {
      if (TR_SD[k] >= best) break;
      const ex = TR_SX[k] - o.pos.x,
        ez = TR_SZ[k] - o.pos.z;
      if (Math.abs(ex) > rr + oh || Math.abs(ez) > rr + oh) continue;
      const tt = oh > 0 ? clamp((ex * of + ez * oc) / (oh * oh), -1, 1) : 0;
      const qx = ex - of * tt,
        qz = ez - oc * tt;
      if (qx * qx + qz * qz < rr * rr) {
        best = TR_SD[k];
        TR_OB.v = o;
        TR_OB.spd = Math.max(0, o.vel.x * f + o.vel.z * c);
        break;
      }
    }
  }
  // people on the road and the player on foot
  const pr = hw + 0.7;
  for (const p of TR_ROADPEDS) best = TR_pedOnPath(v, n, p.x, p.z, pr, range, best);
  const pl = typeof playerObstacle === 'function' ? playerObstacle() : null;
  if (pl) best = TR_pedOnPath(v, n, pl.x, pl.z, pr, range, best);
  return best === 1e9 ? 1e9 : Math.max(0, best - (v.half || 1.5) - 1.9);
}
function TR_pedOnPath(v, n, px, pz, pr, range, best) {
  const dx = px - v.pos.x,
    dz = pz - v.pos.z;
  if (Math.abs(dx) > range || Math.abs(dz) > range || dx * Math.sin(v.h) + dz * Math.cos(v.h) < 0)
    return best;
  for (let k = 0; k < n; k++) {
    if (TR_SD[k] >= best) break;
    if (d2(TR_SX[k], TR_SZ[k], px, pz) < pr * pr) {
      TR_OB.v = null;
      TR_OB.spd = 0;
      TR_OB.ped = true;
      TR_OB.x = px;
      TR_OB.z = pz;
      return TR_SD[k];
    }
  }
  return best;
}
function TR_inView(x, z, cosMin) {
  const dx = x - camera.position.x,
    dz = z - camera.position.z;
  const l = Math.hypot(dx, dz) * Math.hypot(TR_CAMF.x, TR_CAMF.z) || 1;
  return (dx * TR_CAMF.x + dz * TR_CAMF.z) / l > (cosMin === undefined ? 0.3 : cosMin);
}

/* ---------------- turn signals ---------------- */
const TR_SIG_GEO = {};
const TR_SIG_MAT = new THREE.MeshBasicMaterial({ color: 0xffa21a });
function TR_sigMeshes(v) {
  if (v.trSig !== undefined) return v.trSig;
  if ((v.kind !== 'car' && !v.bikeG) || !v.def.len) return (v.trSig = null);
  const d = v.def,
    key = v.id;
  // (a car's own are in its lamps, cars.js; these are for the buses and lorries)
  const G = v.carG || v.bikeG;
  if (!G && !TR_SIG_GEO[key]) {
    const L = d.len,
      W = d.wid,
      H = d.hgt;
    TR_SIG_GEO[key] = [1, -1].map((s) =>
      mergeGeos([
        new THREE.BoxGeometry(0.1, 0.08, 0.06).translate(s * W * 0.47, H * 0.47, L / 2 + 0.01),
        new THREE.BoxGeometry(0.15, 0.09, 0.06).translate(s * W * 0.43, H * 0.5 - 0.12, -L / 2 - 0.01),
        new THREE.BoxGeometry(0.03, 0.05, 0.12).translate(s * (W / 2 + 0.03), H * 0.52, L * 0.32),
      ]),
    );
  }
  // +x is the car's left side
  v.trSig = (G ? G[v.lodCar ? 'near' : 'far'].sig : TR_SIG_GEO[key]).map((g) => {
    const m = new THREE.Mesh(g, TR_SIG_MAT);
    m.visible = false;
    v.vis.add(m);
    return m;
  });
  return v.trSig;
}
function TR_showSig(v, sig, t) {
  if (!sig && !v.trSig) return;
  const m = TR_sigMeshes(v);
  if (!m) return;
  const on = Math.floor(t * 3.2) % 2 === 0;
  m[0].visible = on && (sig === -1 || sig === 2);
  m[1].visible = on && (sig === 1 || sig === 2);
}

/* ---------------- civilian traffic ---------------- */
const TR_RING = [];
function spawnTrafficCar(fx, fz, opts) {
  opts = opts || {};
  const mn = opts.min || 65,
    mx = opts.max || 250;
  // the junctions in the ring, then tries among those (16 draws from the whole map found one in a narrow ring a
  // third of the time: the Vipers' car took four or five tries, 4 s apart, to set out)
  const C = TR_RING;
  C.length = 0;
  for (const n of NODES) {
    if (!n || !n.nb.length) continue;
    const dist = Math.hypot(n.x - fx, n.z - fz);
    if (dist >= mn && dist <= mx) C.push(n);
  }
  for (let tries = 0; tries < 16 && C.length; tries++) {
    const n = C[Math.floor(Math.random() * C.length)];
    const dist = Math.hypot(n.x - fx, n.z - fz);
    // (toward: of the ways out of that junction, the one heading most nearly at the point, for a car sent after
    // someone; facing a random way it often had to turn round first, wedged in a three-point turn)
    const to = opts.toward
      ? NODES[
          n.nb.reduce((b, id) =>
            (NODES[id].x - n.x) * (fx - n.x) + (NODES[id].z - n.z) * (fz - n.z) >
            (NODES[b].x - n.x) * (fx - n.x) + (NODES[b].z - n.z) * (fz - n.z)
              ? id
              : b,
          )
        ]
      : NODES[pick(n.nb)];
    const dx = Math.sign(to.x - n.x),
      dz = Math.sign(to.z - n.z);
    const s = rand(16, SPC - 28);
    // do not pop into view close by
    if (!opts.anywhere && dist < 190 && TR_inView(n.x + dx * s, n.z + dz * s, 0.25)) continue;
    const tmp = { ai: { mode: opts.mode || 'traffic' } };
    const ai = TR_newAI(tmp, n.id, to.id);
    const x = n.x + dx * s - dz * ai.laneEnd,
      z = n.z + dz * s + dx * ai.laneEnd;
    if (VEHICLES.some((o) => d2(o.pos.x, o.pos.z, x, z) < 12 * 12)) continue;
    if (typeof PL !== 'undefined' && PL && d2(PL.x, PL.z, x, z) < 30 * 30) continue;
    const v = new Vehicle(opts.id || pick(TRAFFIC_MIX), x, z, Math.atan2(dx, dz));
    v.ai = ai;
    ai.cruise = rand(10, 14) * (v.kind === 'bike' ? 1.12 : 1) * (v.def.body === 'van' ? 0.9 : 1);
    ai.pts.unshift({ x: n.x + dx * (s - 4) - dz * ai.laneEnd, z: n.z + dz * (s - 4) + dx * ai.laneEnd });
    v.driver = 'ai';
    v.driverLook = v.carG ? CAR_look() : randomLook();
    // start already rolling, but slow if something is just ahead
    const sp = Math.min(ai.cruise * 0.8, 9);
    v.vel.set(Math.sin(v.h) * sp, 0, Math.cos(v.h) * sp);
    v.spd = sp;
    return v;
  }
  return null;
}
// is something with its siren on about to cross this junction from the side? (one that has stopped holds nobody up)
function TR_sirenAcross(v, stop) {
  for (const c of TR_SIRENS) {
    if (!c.siren || c === v || c.spd < 3) continue;
    const ax = stop.n.x - c.pos.x,
      az = stop.n.z - c.pos.z,
      d = Math.hypot(ax, az);
    if (d > 48) continue;
    const s = Math.sin(c.h),
      k = Math.cos(c.h);
    if (Math.abs(s * stop.dx + k * stop.dz) < 0.5 && ax * s + az * k > -6 && Math.abs(ax * k - az * s) < 9)
      return true;
  }
  return false;
}
function driveAI(v, dt, t) {
  const ai = v.ai,
    C = v.ctl;
  if (!ai.pts || !ai.pts.length) {
    if (!TR_reroute(v)) return;
  }
  const sp = v.spd;
  const look = clamp(3.6 + Math.abs(sp) * 0.42, 4.5, 13);
  // dodge offset (going around a stalled car, pulling over for a siren) eases in and out
  ai.off += clamp(ai.offT - ai.off, -1.6 * dt, 1.6 * dt);
  TR_follow(v, ai, look);
  if (TR_T.err > 9) {
    TR_reroute(v);
    TR_follow(v, ai, look);
  }
  const ps = TR_steerTo(v, TR_T.x, TR_T.z);
  C.steer = ps.steer;
  C.hb = 0;
  let target = ai.cruise;
  if (v.flats) target = Math.min(target, v.flats >= 2 ? 6 : 11); // limping along on burst tyres
  // the junction ahead: lights, turning speed, yielding
  let stop = ai.stops[0];
  let ds = 1e9;
  while (stop) {
    ds = (stop.n.x - v.pos.x) * stop.dx + (stop.n.z - v.pos.z) * stop.dz - TR_STOPD - (v.def.len || 4) / 2;
    if (ds > -1.2) break;
    // past the stop line: committed to the junction
    ai.turnV = TR_TURNV[stop.turn];
    ai.turnLeft = stop.turn === 'S' ? 0 : stop.turn === 'R' ? 14 : 22;
    if (stop.turn === 'L' || stop.turn === 'R') {
      ai.sig = stop.turn === 'R' ? 1 : -1;
      ai.sigT = 2.6;
    }
    ai.stops.shift();
    stop = ai.stops[0];
    ds = 1e9;
  }
  if (ai.turnLeft > 0) {
    ai.turnLeft -= Math.abs(sp) * dt;
    target = Math.min(target, ai.turnV + 1);
  }
  let hold = false;
  if (stop) {
    const vc = TR_TURNV[stop.turn];
    if (vc < 99) target = Math.min(target, Math.sqrt(vc * vc + 2 * 2.6 * Math.max(0, ds + 3)));
    if ((stop.turn === 'L' || stop.turn === 'R') && ds < 45) {
      ai.sig = stop.turn === 'R' ? 1 : -1;
      ai.sigT = 0.5;
    }
    if (ds < 60) {
      const n = stop.n;
      const st = n.nb.length >= 3 ? lightState(n, stop.ns, t) : 'g';
      if (st === 'r' || (st === 'y' && ds > (sp * sp) / (2 * 4.5) - 0.5)) hold = true;
      // turning left: let oncoming traffic through first
      if (!hold && stop.turn === 'L' && ds < 18) {
        for (const o of VEHICLES) {
          if (o === v || o.speed < 1.5) continue;
          const ax = o.pos.x - n.x,
            az = o.pos.z - n.z;
          const ahead = ax * stop.dx + az * stop.dz; // positive: on the far side of the junction
          if (ahead < -4 || ahead > 42 || Math.abs(ax * stop.dz - az * stop.dx) > 8) continue;
          if (o.vel.x * stop.dx + o.vel.z * stop.dz < -1.5) {
            hold = true;
            break;
          }
        }
      }
    }
  }
  // a siren coming across: wait at the line for it, whatever the light says
  if (!hold && stop && ds < 30 && ds > Math.max(1, (sp * sp) / 11) && !ai.flee && !ai.emerg)
    hold = TR_sirenAcross(v, stop);
  // a suspect on the run goes straight through
  if (hold && ai.flee) hold = false;
  // an ambulance on a call edges through a red light instead of waiting at it
  if (hold && ai.emerg) {
    hold = false;
    target = Math.min(target, Math.sqrt(49 + 2 * 2.6 * Math.max(0, ds - 4)));
  }
  // what is on our path
  const n = clamp(Math.ceil((sp * 2.4 + 12) / 2.4), 6, TR_NS);
  if (ai.goT > 0) {
    ai.goT -= dt;
    target = Math.min(target, 3); // (edging by)
  }
  let gap = TR_pathBlock(v, n);
  const ob = TR_OB.v;
  ai.obv = ob;
  // someone standing in the road: wait, honk, and after a while go round them as round a stalled car
  ai.pedT = TR_OB.ped && gap < 8 && sp < 0.5 ? (ai.pedT || 0) + dt : 0;
  const inWay = ai.pedT > 4.5,
    wx = ob ? ob.pos.x : TR_OB.x,
    wz = ob ? ob.pos.z : TR_OB.z;
  ai.waitT = sp < 0.3 && ob && gap < 6 ? (ai.waitT || 0) + dt : 0;
  // about to change lanes: let whoever is alongside in that lane go first
  if (ai.lcGo > 0) ai.lcGo -= dt;
  const P = ai.pts;
  const lc =
    P[ai.pi].lc ||
    (P[ai.pi + 1] && P[ai.pi + 1].lc && d2(v.pos.x, v.pos.z, P[ai.pi + 1].x, P[ai.pi + 1].z) < 100);
  if (lc) {
    const os = TR_alongside(v, lc);
    // (but not for good: whoever it is may be stopped there, a wreck or a parked car)
    if (os >= 0 && !(ai.lcGo > 0)) {
      target = Math.min(target, os * 0.6);
      ai.lcW = sp < 0.3 ? (ai.lcW || 0) + dt : 0;
      if (ai.lcW > 4) {
        ai.lcW = 0;
        ai.lcGo = 3;
      }
    }
  }
  // don't block the box: a queue right after the junction keeps us at the line
  if (stop && !hold && ob && ob.speed < 2 && ds > -1 && ds < 25 && gap > ds + 2 && gap < ds + 30) hold = true;
  if (hold && stop && ds > -1) {
    const dstop = Math.max(0, ds);
    target = Math.min(target, dstop < 0.4 ? 0 : Math.sqrt(2 * 3.6 * dstop) * 0.95);
  }
  if (gap < 1e8) {
    const lead = TR_OB.spd;
    target = Math.min(target, Math.sqrt(lead * lead + 2 * 3.8 * Math.max(0, gap - 0.6)));
    if (gap < 3 + sp * 0.9) target = Math.min(target, lead * 0.9);
    if (gap < 0.4) target = 0;
  }
  // sirens behind: slow down and keep to the kerb
  let siren = false;
  for (const c of TR_SIRENS) {
    if (!c.siren || c === v || ai.flee) continue;
    const dx = c.pos.x - v.pos.x,
      dz = c.pos.z - v.pos.z;
    if (dx * dx + dz * dz < 40 * 40 && dx * Math.sin(v.h) + dz * Math.cos(v.h) < 2) {
      siren = true;
      break;
    }
  }
  // stalled car or the player's car in our lane: wait, honk, then drive around it
  const stalled =
    inWay ||
    (ob &&
      ob.speed < 0.5 &&
      (!ob.ai || ob.driver !== 'ai' || ob.dead || ob.ai.mode === 'chase' || ob.ai.onScene || ai.emerg));
  if (stalled && gap < 14 && !hold) {
    ai.blockT += dt;
    if (ai.blockT > (ai.emerg ? 1 : 2.2) && ai.offT === 0 && (!stop || ds > 22 || ai.emerg || inWay)) {
      const sx = wx - v.pos.x,
        sz = wz - v.pos.z;
      const side = -sx * TR_T.dz + sz * TR_T.dx; // > 0: the obstacle sits right of our line
      let o = side > 0 ? -3.4 : 3.4;
      if (ai.laneEnd + o > 6.2) o = -3.4;
      // (right before a junction, only by the other lane on our own side)
      if (inWay && stop && ds <= 22) o = ai.laneEnd > 3.5 ? -3.4 : 3.4;
      // only pull into the oncoming lanes when they are clear
      if (ai.laneEnd + o < 0.5 && TR_oncoming(v, 55)) o = 0;
      if (o) {
        ai.offT = o;
        ai.offHold = 5;
        ai.offOb = ob;
        ai.sig = o > 0 ? 1 : -1;
        ai.sigT = 2;
      }
    }
  } else if (gap > 20 || (!ob && !TR_OB.ped)) ai.blockT = Math.max(0, ai.blockT - dt);
  if (ai.offHold > 0) {
    ai.offHold -= dt;
    const o = ai.offOb;
    // still alongside the stalled car: stay out a little longer
    if (
      ai.offHold <= 0 &&
      o &&
      (o.pos.x - v.pos.x) * Math.sin(v.h) + (o.pos.z - v.pos.z) * Math.cos(v.h) > -(v.def.len || 4)
    )
      ai.offHold = 0.5;
    if (ai.offHold <= 0 && Math.abs(ai.offT) > 2) {
      ai.offT = 0;
      ai.offOb = null;
      ai.sig = ai.off > 0 ? -1 : 1;
      ai.sigT = 1.5;
    }
  } else if (siren) {
    ai.offT = 1.1;
    target = Math.min(target, 4);
  } else if (ai.offT > 0 && ai.offT < 2) ai.offT = 0;
  if (stop && ds < 25 && Math.abs(ai.offT) > 0 && ai.offHold <= 0) ai.offT = 0;
  // pulling out around something: creep until we are clear of it
  if (Math.abs(ai.offT) > 2 && Math.abs(ai.offT - ai.off) > 0.8) target = Math.min(target, 3);
  // an engine coming out of the fire station: stop short of it
  if (FTK.out) target = Math.min(target, FTK_yield(v));
  // speed control: never hold the brake at a standstill (that means reverse)
  if (sp < target - 0.3) {
    C.thr = clamp((target - sp) * 0.35 + 0.08, 0.1, 1);
    C.brk = 0;
  } else if (sp > target + 0.25 && sp > 0.6) {
    C.thr = 0;
    C.brk = clamp((sp - target) * 0.22 + 0.06, 0.06, 1);
  } else {
    C.thr = target > 0.5 ? 0.12 : 0;
    C.brk = 0;
  }
  // wedged against something we can't see (a wall, a lamp post): back off and try again
  if (ai.rev > 0) {
    ai.rev -= dt;
    C.thr = 0;
    C.brk = 1;
    C.steer = -Math.sign(ps.alpha || 1);
  } else if (target > 2.5 && sp < 0.4) {
    ai.wallT += dt;
    if (ai.wallT > 1.6) {
      ai.wallT = 0;
      ai.rev = 1.1;
      ai.revN++;
    }
  } else ai.wallT = Math.max(0, ai.wallT - dt);
  // honk when stuck behind something for a while
  if (sp < 0.5 && target < 0.5 && gap < 10 && !hold) {
    ai.stuck += dt;
    if (ai.stuck > 3.5 && Math.random() < dt * 0.4 && typeof sfx === 'function')
      sfx('horn', Math.hypot(v.pos.x - camera.position.x, v.pos.z - camera.position.z));
  } else ai.stuck = Math.max(0, ai.stuck - dt);
  // indicators
  if (ai.sigT > 0) ai.sigT -= dt;
  else ai.sig = 0;
  TR_showSig(v, ai.sig, t);
}

// speed of a vehicle beside us in the next lane over (side 1: right, -1: left), or -1 if it is clear
function TR_alongside(v, side) {
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  let best = -1;
  for (const o of VEHICLES) {
    // (not one that is waiting for us: they stood there for ever, each letting the other go first)
    if (o === v || (o.ai && o.ai.obv === v)) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue;
    const along = dx * f + dz * c,
      lat = (-dx * c + dz * f) * side;
    if (along > -9 && along < 6 && lat > 1.6 && lat < 5.5) {
      const os = Math.max(0, o.vel.x * f + o.vel.z * c);
      if (best < 0 || os < best) best = os;
    }
  }
  return best;
}
function TR_oncoming(v, range) {
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  for (const o of VEHICLES) {
    if (o === v || o.speed < 1) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    const along = dx * f + dz * c;
    if (along < 0 || along > range || Math.abs(-dx * c + dz * f) > 9) continue;
    if (o.vel.x * f + o.vel.z * c < -0.5) return true;
  }
  return false;
}

/* ---------------- wanted level and police ---------------- */
const WANTED = { level: 0, lose: 0, seen: 0, cops: [], busting: 0, officers: [], boats: [] };
function TR_witness() {
  // the crime gives away where you are
  if (typeof playerXYZ !== 'function') return;
  const q = playerXYZ();
  WANTED.lkx = q.x;
  WANTED.lkz = q.z;
  WANTED.seen = true;
  WANTED.lose = 0;
  WANTED.graceT = 8; // word gets around: they know roughly where you are for a few seconds
}
function addWanted(n, why) {
  if (typeof missionNoCops === 'function' && missionNoCops()) return;
  const before = WANTED.level;
  WANTED.level = clamp(Math.max(WANTED.level, 0) + n, 0, 5);
  WANTED.lose = 0;
  TR_witness();
  if (WANTED.level > before && typeof onWanted === 'function') onWanted(WANTED.level, why);
}
function setWanted(n) {
  WANTED.level = clamp(n, 0, 5);
  WANTED.lose = 0;
  if (WANTED.level) TR_witness();
  if (typeof onWanted === 'function') onWanted(WANTED.level);
}
function nearestPedBlock(x, z) {
  let best = PED_BLOCKS[0],
    bd = 1e18;
  for (const b of PED_BLOCKS) {
    const d = d2(x, z, clamp(x, b.x0, b.x1), clamp(z, b.z0, b.z1));
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}
function TR_copLeave(c) {
  c.siren = false;
  if (c.ai) {
    c.ai.mode = 'leave';
    c.ai.search = false;
    c.ai.cruise = 11;
    c.ai.path = null;
    TR_reroute(c);
  }
}
function clearWanted() {
  WANTED.level = 0;
  WANTED.lose = 0;
  WANTED.busting = 0;
  for (const c of WANTED.cops) TR_copLeave(c);
  WANTED.cops = [];
  // (not the ones lying in the road: a new state got the shot dead back up to walk to their car; one only knocked
  // over gets up in its own time and then stands down)
  for (const o of WANTED.officers)
    if (o.state !== 'knocked') o.state = o.car && VEHICLES.includes(o.car) ? 'return' : 'walk';
  WANTED.officers = [];
}
function policeNear(x, z, r) {
  return VEHICLES.some((v) => v.def.police && !v.dead && d2(v.pos.x, v.pos.z, x, z) < r * r);
}
function spawnCop(px, pz) {
  // they come from where you were last seen, out of sight if possible; at five stars the army comes too, a
  // truck with a squad of soldiers in the back (fort.js)
  const army = WANTED.level >= 5 && typeof ARMY_wantTruck === 'function' && ARMY_wantTruck();
  const v = spawnTrafficCar(px, pz, { id: army ? 'armytruck' : 'patrol', min: 120, max: 230, mode: 'chase' });
  if (!v) return;
  v.siren = !army;
  v.ai.cruise = 26 + WANTED.level * 2.5;
  v.ai.path = null;
  v.ai.repath = 0;
  v.ai.out = 0;
  v.ai.losT = 0;
  v.ai.los = false;
  v.ai.role = WANTED.cops.length % 3;
  v.driverLook = army ? CAR_look('sold', () => SOLD_look(0), 2) : CAR_look('cop', TR_copLook, 3);
  WANTED.cops.push(v);
}
/* the marine unit: police cars stop at the shore, so when you run by sea with two or more stars a police boat
   (two at four or more) puts out after you, from out of sight where it can. It steers for where you are going,
   bears away from the shore ahead of it, eases off alongside you, and if you stop next to it you are busted.
   Once you are ashore or the heat is off it heads back out to sea and is gone when well away */
function TR_seaCops(dt, P) {
  WANTED.boats = WANTED.boats.filter((b) => VEHICLES.includes(b) && !b.dead);
  const want = P.inBoat && WANTED.level >= 2 ? (WANTED.level >= 4 ? 2 : 1) : 0;
  if (WANTED.boats.length < want && Math.random() < dt * 0.6) TR_spawnSeaCop(P);
  for (const b of WANTED.boats.slice()) {
    const A = b.ai,
      C = b.ctl,
      d = Math.hypot(P.x - b.pos.x, P.z - b.pos.z);
    A.chase = want > 0 && WANTED.boats.indexOf(b) < want;
    if (!A.chase && (d > 260 || (d > 120 && !TR_inView(b.pos.x, b.pos.z, 0.2)))) {
      b.remove();
      continue;
    }
    let tx, tz;
    if (A.chase) {
      // lead you by a second or so
      const lead = clamp(d / 30, 0, 1.6);
      tx = P.x + (P.vx || 0) * lead;
      tz = P.z + (P.vz || 0) * lead;
    } else {
      // off home: straight away from you
      tx = b.pos.x + (b.pos.x - P.x);
      tz = b.pos.z + (b.pos.z - P.z);
    }
    let want_h = Math.atan2(tx - b.pos.x, tz - b.pos.z);
    // keep off the shore and the piers: feel along the course (to the target, if that is nearer) and bear away
    // towards open water; out of a marina slip that means first out of its mouth, then round
    const look = Math.min(d + 4, 14 + Math.max(0, b.spd) * 0.9);
    let found = TR_seaClear(b.pos.x, b.pos.z, want_h, look);
    if (!found)
      for (const da of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.5, -2.5, 3, -3])
        if (TR_seaClear(b.pos.x, b.pos.z, want_h + da, look)) {
          want_h += da;
          found = true;
          break;
        }
    let diff = want_h - b.h;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // up against something (or boxed in): back off, swinging the bow the other way
    A.slow = b.spd < 2 && C.thr > 0.5 ? (A.slow || 0) + dt : 0;
    if ((A.slow > 1.2 || !found) && !(A.back > 0)) ((A.back = 1.4), (A.slow = 0));
    if (A.back > 0) {
      A.back -= dt;
      C.thr = 0;
      C.brk = 1;
      C.steer = -clamp(diff * 2.2, -1, 1);
      continue;
    }
    C.steer = clamp(diff * 2.2, -1, 1);
    /* flat out to close, then slow in time to come up about 8 m off you and keep your pace: a boat carries its
       way a long time with the throttle shut, so it brakes (astern) for the speed it can still stop from */
    const vWant = A.chase ? Math.sqrt(2 * 5.5 * Math.max(0, d - 8)) + Math.max(0, P.speed) : b.def.top;
    if (b.spd > vWant + 1.5) {
      C.thr = 0;
      C.brk = clamp((b.spd - vWant) / 5, 0.3, 1);
    } else {
      C.brk = 0;
      C.thr = b.spd < vWant - 1 ? 1 - Math.min(0.5, Math.abs(diff) * 0.3) : vWant > 2 ? 0.3 : 0;
    }
    // hopelessly stuck (beached): given up on where nobody sees it, to come round again
    A.stuck = b.speed < 1 ? (A.stuck || 0) + dt : 0;
    if (A.stuck > 10 && !TR_inView(b.pos.x, b.pos.z, 0.2)) b.remove();
  }
}
// is the water clear for a boat from (x, z) heading h for L metres: down the middle and either side of the hull
function TR_seaClear(x, z, h, L) {
  const s = Math.sin(h),
    c = Math.cos(h);
  for (let t = 2.5; t <= L; t += 2.5) {
    const px = x + s * t,
      pz = z + c * t;
    if (!isWater(px, pz) || !isWater(px + c * 1.6, pz - s * 1.6) || !isWater(px - c * 1.6, pz + s * 1.6))
      return false;
  }
  return true;
}
// open water out of sight, a couple of hundred metres from you, with room all round it (never in a marina slip)
function TR_spawnSeaCop(P) {
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * Math.PI * 2,
      r = 150 + Math.random() * 90;
    const x = P.x + Math.sin(a) * r,
      z = P.z + Math.cos(a) * r;
    let open = isWater(x, z);
    for (let j = 0; j < 12 && open; j++) open = TR_seaClear(x, z, (j * Math.PI) / 6, 24);
    if (!open) continue;
    if (k < 20 && TR_inView(x, z, 0.1)) continue;
    const v = new Vehicle('patrolboat', x, z, Math.atan2(P.x - x, P.z - z), {});
    v.driver = 'ai';
    v.ai = { mode: 'sea', chase: true, slow: 0 };
    v.siren = true;
    v.noBoard = true;
    v.driverLook = CAR_look('cop', TR_copLook, 3);
    WANTED.boats.push(v);
    return v;
  }
  return null;
}
// anyone in uniform has their hair cut or tied back, in a colour they were born with
function TR_uniform(o) {
  const L = Object.assign(randomLook(), o);
  L.hair = L.body === 'f' ? pick(['ponytail', 'bun', 'short']) : pick(['short', 'buzz', 'short', 'quiff']);
  if (!(L.hairCol <= 4)) L.hairCol = randi(0, 3);
  if (!o.pat) delete L.pat; // (issued plain, whatever they would have worn off duty)
  return L;
}
function TR_copLook() {
  return TR_uniform({
    top: 'polo',
    topCol: 0x1c2a4a,
    bottom: 'trousers',
    botCol: 0x182238,
    shoes: 'boots',
    shoeCol: 0x121214,
    hat: 'cap',
    hatCol: 0x182238,
    duty: true,
  });
}
// an officer steps out of the passenger side
function TR_officerOut(v, k) {
  const s = k % 2 ? 1 : -1; // -1: right (passenger) side
  const side = (v.def.wid || 1.8) / 2 + 0.6;
  const back = k >= 2 ? -1.2 : 0.2;
  const ox = v.pos.x + Math.cos(v.h) * side * s + Math.sin(v.h) * back,
    oz = v.pos.z - Math.sin(v.h) * side * s + Math.cos(v.h) * back;
  const ped = TR_officer(ox, v.pos.y, oz, v.h + s * 1.3, v);
  PEDS.push(ped);
  WANTED.officers.push(ped);
  if (k < 2) {
    ped.side = s;
    if (s > 0) v.drvOut = true;
    CLB_out(ped, v, s);
  }
  v.ai.out = (v.ai.out || 0) + 1;
  v.ai.outT = 0;
  v.officerOut = true;
}
// an officer on foot, in the scene but not yet among the people (the caller adds them); car: the one to go
// back to when it is over (null: they walk off)
function TR_officer(ox, oy, oz, h, car) {
  const P2 = makePerson(TR_copLook());
  P2.root.position.set(ox, oy, oz);
  PED_GROUP.add(P2.root);
  const pb = nearestPedBlock(ox, oz);
  return {
    P: P2,
    x: ox,
    z: oz,
    y: oy,
    vy: 0,
    b: pb,
    corners: [
      [pb.x0, pb.z0],
      [pb.x1, pb.z0],
      [pb.x1, pb.z1],
      [pb.x0, pb.z1],
    ],
    ci: 0,
    h,
    spd: rand(5.2, 5.9),
    state: 'chase',
    t: 0,
    idleT: 99,
    vx: 0,
    vz: 0,
    hp: 100,
    cop: true,
    car,
  };
}
const TR_CP = [];
// nearest point on the centre line of a road that exists
function TR_roadPoint(x, z) {
  let best = 1e18,
    bx = 0,
    bz = 0;
  const i = roadI(x),
    j = roadJ(z);
  for (let ii = i - 1; ii <= i + 1; ii++) {
    if (ii < 0 || ii >= NX) continue;
    const px = RX[ii],
      pz = clamp(z, RZ[0], RZ[NZ - 1]);
    const d = d2(x, z, px, pz);
    if (d < best && onRoad(px, pz)) {
      best = d;
      bx = px;
      bz = pz;
    }
  }
  for (let jj = j - 1; jj <= j + 1; jj++) {
    if (jj < 0 || jj >= NZ) continue;
    const px = clamp(x, RX[0], RX[NX - 1]),
      pz = RZ[jj];
    const d = d2(x, z, px, pz);
    if (d < best && onRoad(px, pz)) {
      best = d;
      bx = px;
      bz = pz;
    }
  }
  return best < 1e18 ? { x: bx, z: bz } : null;
}
function driveCop(v, dt, t, P) {
  const ai = v.ai,
    C = v.ctl;
  C.hb = 0;
  // the crew is out on foot: wait for them with the lights going
  if (ai.out > 0) {
    ai.outT = (ai.outT || 0) + dt;
    C.thr = 0;
    C.brk = v.spd > 0.6 ? 1 : 0;
    C.steer = 0;
    if (ai.outT > 45) ai.out = 0; // they wandered off: carry on without them
    return;
  }
  v.officerOut = v.drvOut = false;
  // (a Dock Vipers crew car drives the same way, on what its own crew has seen of you: fort.js GC)
  const crew = !!ai.crew,
    seenNow = crew ? ai.seen : WANTED.seen || WANTED.lose < 1.2;
  if (!crew && WANTED.lkx === undefined) TR_witness();
  const lkx = crew ? ai.lkx : WANTED.lkx,
    lkz = crew ? ai.lkz : WANTED.lkz;
  const dist = Math.hypot(P.x - v.pos.x, P.z - v.pos.z);
  // lost you: drive to where you were last seen, then cruise around looking
  if (!seenNow) {
    const gd = Math.hypot(lkx - v.pos.x, lkz - v.pos.z);
    if (gd < 25 || ai.search) {
      if (!ai.search) {
        ai.search = true;
        ai.saveCruise = ai.cruise;
        ai.cruise = 9;
        TR_reroute(v);
      }
      driveAI(v, dt, t);
      return;
    }
  } else if (ai.search) {
    ai.search = false;
    ai.cruise = ai.saveCruise || 28;
    ai.path = null;
    TR_showSig(v, 0, t);
  }
  const gx = seenNow ? P.x : lkx,
    gz = seenNow ? P.z : lkz;
  // where to aim: chase, cut off ahead, or take a slot around a slow car to box it in
  const psp = Math.hypot(P.vx || 0, P.vz || 0);
  let ax = gx,
    az = gz,
    stopAt = 0;
  if (seenNow) {
    const lead = clamp(dist / 28, 0.2, 1.4);
    ax += (P.vx || 0) * lead;
    az += (P.vz || 0) * lead;
    if (P.onFoot) stopAt = 8;
    else if (psp < 4 && dist < 35 && typeof PL !== 'undefined' && PL.veh) {
      const h = PL.veh.h,
        f = Math.sin(h),
        c = Math.cos(h);
      const role = ai.role || 0;
      const sl = role === 0 ? [7.5, 0] : role === 1 ? [-7.5, 0] : [0, ai.uidSide || 4.2];
      ax = P.x + f * sl[0] - c * sl[1];
      az = P.z + c * sl[0] + f * sl[1];
      stopAt = 0.5;
    } else if ((ai.role || 0) === 1 && psp > 7 && dist < 80) {
      ax += ((P.vx || 0) / psp) * 14;
      az += ((P.vz || 0) / psp) * 14;
    }
  }
  const gd = Math.hypot(ax - v.pos.x, az - v.pos.z);
  // direct line when close and nothing in between, otherwise along the roads
  ai.losT = (ai.losT || 0) - dt;
  if (ai.losT <= 0) {
    ai.losT = 0.35;
    ai.los = gd < 75 && segBlock(v.pos.x, v.pos.y + 1, v.pos.z, ax, v.pos.y + 1, az) >= 0.98;
  }
  let tx = ax,
    tz = az,
    cornerV = 99;
  if (!ai.los) {
    ai.repath = (ai.repath || 0) - dt;
    if (ai.repath <= 0 || !ai.path) {
      ai.path = roadPath(v.pos.x, v.pos.z, ax, az);
      // finish on the stretch of road closest to you
      const rp = ai.path && TR_roadPoint(ax, az);
      if (rp) ai.path.push(rp);
      ai.repath = 1.6;
    }
    const path = ai.path;
    if (path && path.length) {
      // skip points already behind us (we are on the stretch past them)
      while (path.length > 1) {
        const a = path[0],
          b = path[1];
        const ux = b.x - a.x,
          uz = b.z - a.z,
          l = Math.hypot(ux, uz) || 1;
        const along = ((v.pos.x - a.x) * ux + (v.pos.z - a.z) * uz) / l,
          side = Math.abs((v.pos.x - a.x) * uz - (v.pos.z - a.z) * ux) / l;
        if ((along > 0 && side < 8) || d2(v.pos.x, v.pos.z, a.x, a.z) < 64) path.shift();
        else break;
      }
      // pursuit point along the route
      TR_CP.length = 0;
      for (const p of path) TR_CP.push(p);
      let look = 9 + Math.abs(v.spd) * 0.5,
        px = v.pos.x,
        pz = v.pos.z;
      tx = TR_CP[TR_CP.length - 1].x;
      tz = TR_CP[TR_CP.length - 1].z;
      for (const p of TR_CP) {
        const l = Math.hypot(p.x - px, p.z - pz);
        if (l >= look) {
          tx = px + ((p.x - px) * look) / l;
          tz = pz + ((p.z - pz) * look) / l;
          break;
        }
        look -= l;
        px = p.x;
        pz = p.z;
      }
      // pushed off the road: get back onto it first
      if (!onRoad(v.pos.x, v.pos.z)) {
        const rp = TR_roadPoint(v.pos.x, v.pos.z);
        if (rp && d2(rp.x, rp.z, v.pos.x, v.pos.z) > 4 && d2(rp.x, rp.z, v.pos.x, v.pos.z) < 30 * 30) {
          tx = rp.x + Math.sin(v.h) * 4;
          tz = rp.z + Math.cos(v.h) * 4;
        }
      }
      // as close as the roads go and still no sight of you: wait there
      if (path.length === 1 && d2(v.pos.x, v.pos.z, path[0].x, path[0].z) < 10 * 10) cornerV = 0;
      // slow for the corner at the next junction
      if (path.length > 1) {
        const a = path[0],
          b = path[1];
        const turn = Math.abs(wrapA(Math.atan2(b.x - a.x, b.z - a.z) - v.h));
        const dn = Math.hypot(a.x - v.pos.x, a.z - v.pos.z);
        if (turn > 0.5) cornerV = Math.sqrt(11 * 11 + 2 * 7 * Math.max(0, dn - 9));
      }
    }
  }
  // swerve around traffic in the way
  const f = Math.sin(v.h),
    c = Math.cos(v.h);
  let blockGap = 1e9,
    blockSp = 0;
  for (const o of VEHICLES) {
    if (o === v || (typeof PL !== 'undefined' && o === PL.veh)) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    const along = dx * f + dz * c;
    if (along <= 0 || along > 22) continue;
    const side = -dx * c + dz * f;
    if (Math.abs(side) > 2.6) continue;
    const g = along - (o.half || 1.5) - (v.half || 1.5) - 1;
    if (g < blockGap) {
      blockGap = g;
      blockSp = Math.max(0, o.vel.x * f + o.vel.z * c);
      // steer to the far side of it
      const push = (side > 0 ? 1 : -1) * 3.4;
      tx += c * push;
      tz -= f * push;
    }
  }
  const ps = TR_steerTo(v, tx, tz);
  const err = ps.alpha;
  // reverse out when wedged: on the throttle and going nowhere, still short of where it means to stop (with you
  // on foot it pulls up 8 m off you, and wedged against a wall short of that it used to sit there flooring it)
  const wantGo = gd > Math.max(9, stopAt + 3) && cornerV > 0;
  if (ai.stuck >= 1.5)
    ai.stuck += dt; // reversing out: finish the move
  else ai.stuck = v.speed < 1.2 && wantGo && C.thr > 0.3 ? ai.stuck + dt : Math.max(0, ai.stuck - dt * 2);
  // scraping along a wall without getting anywhere counts as stuck too
  ai.progT = (ai.progT || 0) + dt;
  if (ai.progT > 2.5) {
    const moved = ai.progX === undefined ? 99 : Math.hypot(v.pos.x - ai.progX, v.pos.z - ai.progZ);
    if (moved < 4 && gd > Math.max(14, stopAt + 6) && cornerV > 0 && C.thr > 0.3 && ai.stuck < 1.5)
      ai.stuck = 1.6;
    ai.progX = v.pos.x;
    ai.progZ = v.pos.z;
    ai.progT = 0;
  }
  if (ai.stuck > 1.5) {
    C.thr = 0;
    C.brk = 1;
    C.steer = -Math.sign(err || 1);
    if (ai.stuck > 3) {
      ai.stuck = 0;
      ai.revN = (ai.revN || 0) + 1;
      ai.path = null;
      // it cannot get any nearer you on foot: the crew goes in on foot from here
      if (P.onFoot && seenNow && dist < 45 && ai.revN >= 2) (crew ? GC_out : TR_crewOut)(v);
    }
    return;
  }
  C.steer = ps.steer;
  let target = Math.abs(err) > 1.3 ? 8 : ai.cruise;
  target = Math.min(target, cornerV);
  if (stopAt) target = Math.min(target, Math.sqrt(2 * 5.5 * Math.max(0, gd - stopAt)));
  if (blockGap < 14)
    target = Math.min(target, Math.sqrt(blockSp * blockSp + 2 * 6 * Math.max(0, blockGap)) + 1);
  if (!seenNow && !ai.los) target = Math.min(target, 22);
  if (v.spd < target - 0.3) {
    C.thr = clamp((target - v.spd) * 0.4, 0.2, 1);
    C.brk = 0;
  } else if (v.spd > target + 0.5 && v.spd > 0.6) {
    C.thr = 0;
    C.brk = clamp((v.spd - target) * 0.35, 0.2, 1);
  } else {
    C.thr = 0;
    C.brk = 0;
  }
  C.hb = Math.abs(err) > 1.3 && v.spd > 14 ? 1 : 0;
  // you are on foot somewhere the car can't reach: after a moment they go in on foot
  ai.footT = cornerV === 0 && P.onFoot && dist < 70 && v.speed < 1 ? (ai.footT || 0) + dt : 0;
  // you are on foot close by: they stop and an officer gets out
  if ((P.onFoot && seenNow && dist < 18 && v.speed < 1.5 && ai.los) || ai.footT > 3) {
    ai.footT = 0;
    (crew ? GC_out : TR_crewOut)(v);
  }
}
// out of the car on foot: one or two officers, or the squad from the back of an army truck (fort.js). No more
// than a dozen on their feet at once (seven on Low): in a long stand-off every car that gave up waiting for its
// crew (45 s) pulled up and let out another pair, the first ones still there, until there were dozens about you
const TR_FOOT_CAP = () => (Q().env ? 12 : 7);
function TR_crewOut(v) {
  const truck = v.def.truck && typeof ARMY_dismount === 'function';
  let n = truck ? 4 : WANTED.level >= 3 ? 2 : 1; // (the ones knocked over count: they get back up)
  for (const o of WANTED.officers) if (!o.dead) n++;
  if (n > TR_FOOT_CAP()) return;
  if (truck) ARMY_dismount(v);
  else {
    const crew = WANTED.level >= 3 ? 2 : 1;
    for (let k = 0; k < crew; k++) TR_officerOut(v, k);
  }
}
function updatePolice(dt, t, P) {
  // P: {x,z,vx,vz,onFoot,inBoat,speed}
  TR_seaCops(dt, P);
  RB_update(dt, P);
  if (WANTED.level <= 0) {
    for (let i = WANTED.officers.length - 1; i >= 0; i--) {
      const o = WANTED.officers[i];
      if (o.state !== 'knocked') o.state = o.car && VEHICLES.includes(o.car) ? 'return' : 'walk';
    }
    WANTED.officers.length = 0;
    return null;
  }
  WANTED.cops = WANTED.cops.filter((c) => VEHICLES.includes(c) && !c.dead && c.ai && c.driver === 'ai');
  WANTED.officers = WANTED.officers.filter((o) => PEDS.includes(o));
  const want = Math.min(8, WANTED.level * 2 - (WANTED.level === 1 ? 1 : 0));
  if (WANTED.cops.length < want && Math.random() < dt * 0.8 && !P.inBoat) {
    const seen = WANTED.seen && WANTED.lkx !== undefined;
    spawnCop(seen ? P.x : WANTED.lkx, seen ? P.z : WANTED.lkz);
  }
  // are they on you? (line of sight checks a few times a second)
  WANTED.seeT = (WANTED.seeT || 0) - dt;
  if (WANTED.seeT <= 0) {
    WANTED.seeT = 0.25;
    let seen = false,
      nearest = 1e9;
    for (const c of WANTED.cops) {
      const d = Math.hypot(c.pos.x - P.x, c.pos.z - P.z);
      nearest = Math.min(nearest, d);
      if (seen || d > 95) continue;
      // much easier to spot you in front of the car than behind it
      const facing = ((P.x - c.pos.x) * Math.sin(c.h) + (P.z - c.pos.z) * Math.cos(c.h)) / (d || 1);
      if (
        (d < 30 || facing > -0.2) &&
        segBlock(c.pos.x, c.pos.y + 1.5, c.pos.z, P.x, (P.y || 0) + 1.5, P.z) >= 1 &&
        !SMK_blocks(c.pos.x, c.pos.y + 1.5, c.pos.z, P.x, (P.y || 0) + 1.5, P.z)
      )
        seen = true;
    }
    for (const o of WANTED.officers) {
      if (o.state === 'knocked' || seen) continue;
      const d = Math.hypot(o.x - P.x, o.z - P.z);
      if (
        d < 45 &&
        segBlock(o.x, o.y + 1.6, o.z, P.x, (P.y || 0) + 1.5, P.z) >= 1 &&
        !SMK_blocks(o.x, o.y + 1.6, o.z, P.x, (P.y || 0) + 1.5, P.z)
      )
        seen = true;
    }
    if (P.inBoat || P.inAir) seen = seen && nearest < 40;
    // the helicopter overhead keeps you in sight anywhere it can see down to you
    for (const U of typeof AIR_UNITS !== 'undefined' ? AIR_UNITS : []) {
      const hv = U.v;
      if (seen || !hv || hv.dead || hv.burn || !VEHICLES.includes(hv)) continue;
      const d = Math.hypot(hv.pos.x - P.x, hv.pos.z - P.z);
      // (a smoke cloud hides you from above as well)
      if (
        d < 140 &&
        segBlock(hv.pos.x, hv.pos.y - 0.5, hv.pos.z, P.x, (P.y || 0) + 1.5, P.z) >= 1 &&
        !SMK_blocks(hv.pos.x, hv.pos.y - 0.5, hv.pos.z, P.x, (P.y || 0) + 1.5, P.z)
      )
        seen = true;
    }
    // the fighter after you in the air has you on its radar
    if (!seen && P.inAir && typeof FTR !== 'undefined' && FTR.v && !FTR.v.dead && VEHICLES.includes(FTR.v))
      seen = Math.hypot(FTR.v.pos.x - P.x, FTR.v.pos.z - P.z) < 1500;
    // the marine unit keeps you in sight across open water
    for (const b of WANTED.boats) {
      if (seen || !b.ai.chase) continue;
      const d = Math.hypot(b.pos.x - P.x, b.pos.z - P.z);
      if (d < 110 && segBlock(b.pos.x, b.pos.y + 2, b.pos.z, P.x, (P.y || 0) + 1.5, P.z) >= 1) seen = true;
    }
    WANTED.seen = seen;
  }
  if (WANTED.graceT > 0) {
    WANTED.graceT -= dt;
    WANTED.seen = true;
  }
  if (WANTED.seen) {
    WANTED.lkx = P.x;
    WANTED.lkz = P.z;
  }
  if (!WANTED.seen) {
    WANTED.lose += dt * (P.inBoat ? 2.5 : 1);
    if (WANTED.lose > 7 + WANTED.level * 3.5) {
      WANTED.level--;
      WANTED.lose = 0;
      if (WANTED.level <= 0) {
        clearWanted();
        if (typeof onWanted === 'function') onWanted(0);
        return null;
      }
      if (typeof onWanted === 'function') onWanted(WANTED.level);
    }
  } else WANTED.lose = Math.max(0, WANTED.lose - dt * 2);
  // getting busted: stopped next to a cruiser, or caught by an officer on foot
  let busting = false;
  if (!P.onFoot && P.speed < 1.5)
    for (const c of WANTED.cops) if (Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < 7.5) busting = true;
  // at sea: stopped, or drifting along with the police boat at your side (it comes up fast and its wash, or a
  // nudge, set you drifting at 2 m/s with it for a minute and more, and it never took you in)
  if (P.inBoat && P.speed < 4)
    for (const b of WANTED.boats)
      if (
        b.ai.chase &&
        Math.hypot(b.pos.x - P.x, b.pos.z - P.z) < 9 &&
        (P.speed < 1.5 || Math.hypot(b.vel.x - (P.vx || 0), b.vel.z - (P.vz || 0)) < 1.5)
      )
        busting = true;
  for (const o of WANTED.officers) {
    if (o.state !== 'chase') continue;
    const d = Math.hypot(o.x - P.x, o.z - P.z);
    if (d < 1.6 && P.onFoot) busting = true;
  }
  WANTED.busting = busting ? WANTED.busting + dt : Math.max(0, WANTED.busting - dt * 2);
  if (WANTED.busting > (P.onFoot ? 0.8 : 2.5)) {
    WANTED.busting = 0;
    return 'busted';
  }
  return null;
}
/* ---- car alarms: about half the parked cars have one. A knock (a bat or a fist, a bullet, another car into
   it, a blast nearby) or a break-in sets it off: the siren cycling through its pattern and the hazard lights
   flashing, for a quarter of a minute ---- */
const ALARM = { list: [] };
function CAR_alarm(v, breakIn) {
  if (!v || v.dead || v.kind !== 'car' || v.owned || v.mission || v.def.police || v.def.army || v.siren)
    return;
  if (v.driver && !(breakIn && v === PL.veh)) return;
  if (v.alarmable === undefined) v.alarmable = Math.random() < 0.55;
  if (!v.alarmable) return;
  const a = ALARM.list.find((e) => e.v === v);
  if (a) a.t = Math.max(a.t, 10);
  else ALARM.list.push({ v, t: breakIn ? 9 : 15, ph: 0, pat: Math.floor(Math.random() * 3) });
}
function ALARM_update(dt, t) {
  for (let i = ALARM.list.length - 1; i >= 0; i--) {
    const a = ALARM.list[i],
      v = a.v;
    a.t -= dt;
    if (a.t <= 0 || v.dead || !VEHICLES.includes(v) || (v.driver && v.driver !== 'player')) {
      if (v.trSig) TR_showSig(v, 0, t);
      ALARM.list.splice(i, 1);
      continue;
    }
    TR_showSig(v, 2, t * 1.15);
    if ((a.ph -= dt) <= 0) {
      a.ph = [0.62, 0.5, 0.34][a.pat];
      sfx('caralarm' + a.pat, Math.hypot(v.pos.x - camera.position.x, v.pos.z - camera.position.z) * 0.7);
    }
  }
}
/* ---- witnesses: a crime the police did not see (a beating, a car broken into or smashed up) can still be
   reported. Someone nearby who saw it takes out their phone and calls it in, a phone over their head while they
   do: about six seconds. Knock them down, or get well away, and it comes to nothing; otherwise a star ---- */
const WIT = { p: null, t: 0, why: '', told: false, spr: null };
function WIT_report(x, z, why, victim) {
  if (WANTED.level > 0 || WIT.p || (typeof missionNoCops === 'function' && missionNoCops())) return;
  let best = null,
    bd = 32 * 32;
  for (const q of PEDS) {
    if (q === victim || q.cop || q.soldier || q.medic || q.mate || q.dead || q.gone) continue;
    if (q.state === 'knocked' || q.state === 'getup' || q.state === 'fight') continue;
    const d = d2(q.x, q.z, x, z);
    if (d > bd || d < 9) continue;
    if (segBlock(q.x, (q.y || 0) + 1.6, q.z, x, PL.y + 1.2, z) < 1) continue;
    if (SMK_blocks(q.x, (q.y || 0) + 1.6, q.z, x, PL.y + 1.2, z)) continue; // (nobody saw it through the smoke)
    best = q;
    bd = d;
  }
  if (!best) return;
  WIT.p = best;
  WIT.t = rand(5.5, 7);
  WIT.why = why;
  best.state = 'call';
  best.t = 0;
  best.thx = PL.x;
  best.thz = PL.z;
  if (!WIT.told) {
    WIT.told = true;
    toast('Someone saw that and is calling the police. Stop them, or get away from here.', 4500);
  }
}
function WIT_sprite() {
  if (WIT.spr) return WIT.spr;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#d8342c';
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.stroke();
  // a phone handset, earpiece up-right and mouthpiece down-left
  g.fillStyle = '#fff';
  g.translate(10, 10);
  g.scale(1.85, 1.85);
  g.fill(
    new Path2D(
      'M20 15.4c-1.2 0-2.4-.2-3.5-.6-.4-.1-.7 0-1 .2l-1.6 2c-2.8-1.4-5.5-3.9-6.9-6.8l2-1.7c.3-.3.4-.7.2-1-.4-1.1-.6-2.3-.6-3.5 0-.5-.4-1-1-1H4.2C3.6 3 3 3.2 3 4c0 9.3 7.7 17 17 17 .7 0 1-.6 1-1.2v-3.4c0-.5-.4-1-1-1z',
    ),
  );
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  WIT.spr = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      depthTest: false,
      transparent: true,
      toneMapped: false,
      fog: false,
    }),
  );
  WIT.spr.scale.setScalar(0.7);
  WIT.spr.renderOrder = 6;
  scene.add(WIT.spr);
  return WIT.spr;
}
function WIT_update(dt, t) {
  const p = WIT.p;
  if (!p) {
    if (WIT.spr) WIT.spr.visible = false;
    return;
  }
  if (
    !PEDS.includes(p) ||
    p.dead ||
    p.state !== 'call' ||
    WANTED.level > 0 ||
    d2(p.x, p.z, PL.x, PL.z) > 90 * 90
  ) {
    if (p.state === 'call') p.state = 'flee';
    if (p.state === 'knocked' || p.dead) toast('The witness never got through.', 2200);
    WIT.p = null;
    return;
  }
  const s = WIT_sprite();
  s.visible = true;
  s.position.set(p.x, (p.y || 0) + 2.25 + Math.sin(t * 5) * 0.05, p.z);
  if ((WIT.t -= dt) <= 0) {
    p.state = 'flee';
    p.t = 0;
    WIT.p = null;
    addWanted(1, WIT.why + ' (a witness called it in)');
  }
}
/* ---- the ambulance: someone left lying dead near a road, not far from you, and one comes for them with its
   siren going, by the shortest way through the streets (other traffic pulls over; it edges through red
   lights). It pulls up level with them, two paramedics get out of the back and hurry over, kneel and work on
   them, and bring them round; then they walk back and it drives off as ordinary traffic. Steal it, wreck it or
   scare the crew off and the call is over. One at a time ---- */
const AMB = {
  v: null,
  ph: '',
  p: null,
  crew: [],
  t: 0,
  treat: 0,
  cool: 20,
  e1: 0,
  e2: 0,
  rx: 0,
  rz: 0,
  dx: 0,
  dz: 0,
};
const AMB_HOP = new Int16Array(NX * NZ),
  AMB_PAR = new Int32Array(NX * NZ);
// shortest ways to junction e1 from everywhere, never through e2 (the far end of the patient's street)
function AMB_bfs(e1, e2) {
  AMB_HOP.fill(-1);
  AMB_HOP[e1] = 0;
  AMB_HOP[e2] = 999;
  const q = [e1];
  for (let i = 0; i < q.length; i++) {
    const id = q[i];
    for (const m of NODES[id].nb)
      if (AMB_HOP[m] === -1) {
        AMB_HOP[m] = AMB_HOP[id] + 1;
        AMB_PAR[m] = id;
        q.push(m);
      }
  }
  return q;
}
// from a junction to the patient's street and along it: [id, ..., e1, e2]
function AMB_path(id, U) {
  if (AMB_HOP[id] < 0 || id === U.e2) return null;
  const out = [id];
  while (id !== U.e1) out.push((id = AMB_PAR[id]));
  out.push(U.e2);
  return out;
}
function AMB_look() {
  return TR_uniform({
    top: 'polo',
    topCol: 0xf2f4f6,
    bottom: 'trousers',
    botCol: 0x1f2a3d,
    shoes: 'boots',
    shoeCol: 0x16171a,
    hat: 'none',
  });
}
// a body to collect: dead a while, outdoors and on land, near a road, neither too near you nor too far
function AMB_find(fx, fz) {
  for (const p of PEDS) {
    if (!p.dead || p.state !== 'knocked' || p.t < 6 || p.ambNo || p.gone) continue;
    const d = d2(p.x, p.z, fx, fz);
    if (d < 18 * 18 || d > 150 * 150) continue;
    if (isWater(p.x, p.z) || (p.y || 0) > groundAt(p.x, p.z) + 1.5) {
      p.ambNo = true;
      continue;
    }
    return p;
  }
  return null;
}
/* a call Fire Station 1 can take: one of the two engines standing in its bays goes, out over the apron, siren on, and
   into the street the way that is shorter. null if neither is there to go (they stand there only while you are within
   170 m or so) or it is too far; then one comes from out of sight as before */
const FTK_LEN = 30; // how far along the street it is in its lane
/* while it comes out, the street before the station is kept clear, as the signal outside a real one does: traffic
   both ways stops short of it, what is already there drives on, and the engine waits in its bay, siren going, until
   it can (it and the cars used to stop for each other, for good). FTK.out: 'bay' waiting, 'way' on its way out */
const FTK_ZONE = [-16, 13]; // the stretch kept clear, from the station's door
function FTK_yield(v) {
  const D = PLACE.fire.door,
    rz = PLACE.fire.rz;
  if (v === FTK.v || Math.abs(v.pos.z - rz) > 8.5) return 99;
  const s = Math.sin(v.h) > 0.7 ? 1 : Math.sin(v.h) < -0.7 ? -1 : 0;
  if (!s) return 99;
  const ds = (D.x + FTK_ZONE[s > 0 ? 0 : 1] - v.pos.x) * s - (v.def.len || 4) / 2;
  return ds < 0 || ds > 70 ? 99 : ds < 0.4 ? 0 : Math.sqrt(2 * 3.6 * ds) * 0.95;
}
function FTK_clear() {
  const x = PLACE.fire.door.x,
    rz = PLACE.fire.rz;
  return !VEHICLES.some((o) => {
    if (o.parked || o === FTK.v || o.kind === 'heli' || o.kind === 'plane') return false;
    const h = (o.def.len || 4) / 2,
      dx = o.pos.x - x;
    return Math.abs(o.pos.z - rz) < 9 && dx > FTK_ZONE[0] - h && dx < FTK_ZONE[1] + h && o.pos.y < 3;
  });
}
function FTK_rollout(U, mode) {
  const F = PLACE.fire;
  if (!F || !F.road) return null;
  const v = VEHICLES.find((o) => {
    const s = o.id === 'firetruck' && o.parked && !o.dead && !o.driver && PARKED[o.parkSpot];
    if (!s || s.model !== 'firetruck' || o.burn || o.flats || o.health < 60 || (PL.enter && PL.enter.v === o))
      return false;
    return d2(o.pos.x, o.pos.z, s.x, s.z) < 1 && d2(s.x, s.z, F.door.x, F.door.z) < 20 * 20;
  });
  const rp = v && TR_roadPoint(F.door.x, F.door.z + 9);
  if (!rp) return null;
  const j = RZ.indexOf(rp.z);
  let i = 0;
  while (i < NX - 2 && RX[i + 1] <= rp.x) i++;
  const w = NODES[nodeId(i, j)],
    e = NODES[nodeId(i + 1, j)];
  if (j < 0 || !w || !e || !w.nb.includes(e.id)) return null;
  F.rz = rp.z;
  // the way there: from either end of the station's street, and to either side of the call's (its own side unless
  // the other saves two blocks or more). No way round at all if it is further along this same street
  let best = null;
  for (const C of [U, U.alt]) {
    AMB_bfs(C.e1, C.e2);
    for (const [from, to] of [
      [e, w],
      [w, e],
    ]) {
      let p = null;
      if (from.id === C.e1 && to.id === C.e2) {
        if ((C.rx - v.pos.x) * C.dx > 24) p = [to.id];
      } else if (from.id !== C.e2 || to.id !== C.e1) p = AMB_path(to.id, C); // (not up its own street the wrong way)
      if (!p || p[1] === from.id || p.length > 8) continue;
      const n = p.length + (C === U ? 0 : 1.5);
      if (!best || n < best.n) best = { from, to, p, n, C };
    }
  }
  if (!best) return null;
  if (best.C !== U) Object.assign(U, U.alt);
  const ux = Math.sign(best.to.x - best.from.x),
    ai = TR_newAI({ ai: { mode } }, best.from.id, best.to.id, mode, best.p.slice(1)),
    x = v.pos.x,
    z = v.pos.z,
    lane = rp.z + ux * ai.laneEnd;
  // straight out until its tail is clear of the bay, then round, wide, as so long a thing has to
  ai.pts.unshift(
    ...(ux < 0
      ? [
          [0, -4],
          [0, F.door.z + 3.4 - z],
          [-2.6, rp.z - 5.2 - z],
          [-8.5, rp.z - 2.4 - z],
          [-FTK_LEN, lane - z],
        ]
      : [
          [0, -4],
          [0, F.door.z + 5 - z],
          [2, rp.z - 3 - z],
          [6.5, rp.z + 1.2 - z],
          [14, lane - z],
        ]
    ).map(([a, b]) => ({ x: x + a, z: z + b })),
  );
  ai.turnV = 4;
  ai.turnLeft = 26;
  ai.cruise = 16;
  ai.emerg = true;
  ai.replan = (to2) => (AMB_bfs(U.e1, U.e2), (AMB_path(to2, U) || []).slice(1));
  v.ai = ai;
  v.parked = false;
  PARKED[v.parkSpot].taken = true;
  v.driver = 'ai';
  U.out = 'bay';
  U.outT = 0;
  v.siren = true;
  return v;
}
/* send an emergency vehicle (U: AMB or FTK) to the street beside (x, z), stopping `back` metres short of it:
   works out the street and which way to come down it (on the side the call is), then sets off from the nearest
   junction it can come from unseen. null if there is no way; 0 if the spot it would start from is taken */
function EMS_send(U, id, mode, x, z, fx, fz, back) {
  const rp = TR_roadPoint(x, z);
  if (!rp || d2(rp.x, rp.z, x, z) > 20 * 20) return null;
  // the street: between which two junctions, and not right at one of them
  let a = null,
    b = null;
  const iv = RX.indexOf(rp.x);
  if (iv >= 0) {
    let j = 0;
    while (j < NZ - 2 && RZ[j + 1] <= rp.z) j++;
    a = NODES[nodeId(iv, j)];
    b = NODES[nodeId(iv, j + 1)];
  } else {
    const jh = RZ.indexOf(rp.z);
    if (jh < 0) return null;
    let i = 0;
    while (i < NX - 2 && RX[i + 1] <= rp.x) i++;
    a = NODES[nodeId(i, jh)];
    b = NODES[nodeId(i + 1, jh)];
  }
  if (!a || !b || !a.nb.includes(b.id)) return null;
  const near = back ? 8 : 14;
  if (d2(rp.x, rp.z, a.x, a.z) < near * near || d2(rp.x, rp.z, b.x, b.z) < near * near) return null;
  // come down the side of the street the call is on
  const dx = Math.sign(b.x - a.x),
    dz = Math.sign(b.z - a.z);
  if (-dz * (x - rp.x) + dx * (z - rp.z) < 0) [a, b] = [b, a];
  const ux0 = Math.sign(b.x - a.x),
    uz0 = Math.sign(b.z - a.z),
    // (at least 17 m from the corner it comes round, a little past the call if need be: any nearer and it was past
    // the spot before it had straightened up, and drove on for good; or it stood in the junction)
    stopAt = (p, sx, sz) => {
      const off = Math.min(back || 0, Math.hypot(rp.x - p.x, rp.z - p.z) - 17);
      return { rx: rp.x - sx * off, rz: rp.z - sz * off, dx: sx, dz: sz };
    };
  Object.assign(U, { e1: a.id, e2: b.id }, stopAt(a, ux0, uz0));
  // the same call from the other side of the street
  U.alt = { e1: b.id, e2: a.id, ...stopAt(b, -ux0, -uz0) };
  U.out = null;
  const own = id === 'firetruck' && FTK_rollout(U, mode);
  if (own) return own;
  let start = null;
  for (const nid of AMB_bfs(a.id, b.id)) {
    if (AMB_HOP[nid] < 2 || nid === b.id) continue;
    const n = NODES[nid],
      dp = Math.hypot(n.x - fx, n.z - fz);
    if (dp > 85 && dp < 280 && !(dp < 190 && TR_inView(n.x, n.z, 0.25))) {
      start = n;
      break;
    }
  }
  if (!start) return null;
  const path = AMB_path(start.id, U),
    to = NODES[path[1]];
  const ux = Math.sign(to.x - start.x),
    uz = Math.sign(to.z - start.z);
  const ai = TR_newAI({ ai: { mode } }, path[0], path[1], mode, path.slice(2));
  const s = rand(14, 24),
    sx = start.x + ux * s - uz * ai.laneEnd,
    sz = start.z + uz * s + ux * ai.laneEnd;
  if (VEHICLES.some((o) => d2(o.pos.x, o.pos.z, sx, sz) < 14 * 14)) return 0;
  const v = new Vehicle(id, sx, sz, Math.atan2(ux, uz));
  v.ai = ai;
  ai.cruise = 16;
  ai.emerg = true;
  ai.replan = (to2) => (AMB_bfs(U.e1, U.e2), (AMB_path(to2, U) || []).slice(1));
  ai.pts.unshift({
    x: start.x + ux * (s - 4) - uz * ai.laneEnd,
    z: start.z + uz * (s - 4) + ux * ai.laneEnd,
  });
  v.driver = 'ai';
  v.siren = true;
  v.vel.set(ux * 9, 0, uz * 9);
  v.spd = 9;
  return v;
}
function AMB_send(p, fx, fz) {
  p.ambNo = true; // one try each
  const v = EMS_send(AMB, 'ambulance', 'medic', p.x, p.z, fx, fz, 0);
  if (v === 0) p.ambNo = false;
  if (!v) return false;
  v.driverLook = CAR_look('medic', AMB_look, 2);
  Object.assign(AMB, { v, ph: 'go', p, crew: [], t: 0, treat: 0 });
  return true;
}
// still able to work? (jumping clear of a passing car is not leaving the job: it used to end the whole call)
function EMS_fit(m) {
  return !m.gone && !m.dead && (m.state === 'medic' || m.state === 'dodge');
}
function EMS_onJob(p) {
  return !!p.medic && (AMB.crew.includes(p) || FTK.crew.includes(p));
}
// one of the crew gets out by their own front door (or, too far off to see, is there beside it)
function AMB_crewOut(v, k, fire) {
  const fx = Math.sin(v.h),
    fz = Math.cos(v.h),
    s = (k ? 1 : -1) * (v.def.wid / 2 + 0.6),
    back = fire ? -3.4 : -0.6;
  const x = v.pos.x - fx * back + fz * s,
    z = v.pos.z - fz * back - fx * s;
  const P2 = makePerson(fire ? FTK_look() : AMB_look());
  P2.root.position.set(x, v.pos.y, z);
  PED_GROUP.add(P2.root);
  const pb = nearestPedBlock(x, z);
  const m = {
    P: P2,
    x,
    z,
    y: v.pos.y,
    vy: 0,
    b: pb,
    corners: [
      [pb.x0, pb.z0],
      [pb.x1, pb.z0],
      [pb.x1, pb.z1],
      [pb.x0, pb.z1],
    ],
    ci: 0,
    h: v.h + Math.PI,
    spd: 3.6,
    state: 'medic',
    t: 0,
    idleT: 99,
    vx: 0,
    vz: 0,
    hp: 100,
    medic: true,
    fire: !!fire,
    medicK: k,
    work: false,
    gx: x,
    gz: z,
    fh: 0,
    side: k ? 1 : -1,
  };
  PEDS.push(m);
  if (k) v.drvOut = true;
  CLB_out(m, v, m.side, { wait: k ? 0.24 : 0.5 });
  return m;
}
// where each kneels: either side of the patient's chest (two thirds of the way from the hips to the head, as
// they lie), facing them
const AMB_HIP = new THREE.Vector3(),
  AMB_HEAD = new THREE.Vector3();
function AMB_kneel(m, p, k) {
  p.P.hips.getWorldPosition(AMB_HIP);
  p.P.headC.getWorldPosition(AMB_HEAD);
  let ax = AMB_HEAD.x - AMB_HIP.x,
    az = AMB_HEAD.z - AMB_HIP.z;
  const l = Math.hypot(ax, az) || 1;
  const cx = AMB_HIP.x + ax * 0.62,
    cz = AMB_HIP.z + az * 0.62;
  ax /= l;
  az /= l;
  const s = k ? 0.66 : -0.66;
  m.gx = cx - az * s;
  m.gz = cz + ax * s;
  m.fh = Math.atan2(cx - m.gx, cz - m.gz);
}
// over: the crew who are still about go back to being people, and the van drives off with its lights off
function AMB_end() {
  const v = AMB.v;
  for (const m of AMB.crew)
    if (!m.gone && !m.dead && m.state === 'medic') {
      m.state = 'flee';
      m.thx = m.x;
      m.thz = m.z;
    }
  if (v && v.ai) {
    v.siren = false;
    v.ai.mode = 'traffic';
    v.ai.emerg = false;
    v.ai.onScene = false;
    v.ai.replan = null;
    v.ai.plan = null;
    v.ai.cruise = rand(10, 13);
  }
  if (v) v.drvOut = false;
  Object.assign(AMB, { v: null, ph: '', p: null, crew: [], cool: rand(25, 45) });
}
function AMB_update(dt, fx, fz) {
  if (!AMB.v) {
    if ((AMB.cool -= dt) > 0) return;
    AMB.cool = 2.5;
    if (WANTED.level >= 3 || (typeof missionNoCops === 'function' && missionNoCops())) return;
    const p = AMB_find(fx, fz);
    if (p) AMB_send(p, fx, fz);
    return;
  }
  const v = AMB.v,
    p = AMB.p;
  AMB.t += dt;
  // stolen, wrecked or gone; or it never got there
  if (v.dead || v.driver !== 'ai' || !VEHICLES.includes(v) || (AMB.ph === 'go' && AMB.t > 75))
    return AMB_end();
  if (AMB.ph === 'go') {
    if (!p.dead || p.gone) AMB_end();
    return;
  }
  if (AMB.ph === 'park') {
    AMB.crew = [AMB_crewOut(v, 0), AMB_crewOut(v, 1)];
    AMB.ph = 'work';
    AMB.t = 0;
  }
  for (const m of AMB.crew) if (!EMS_fit(m)) return AMB_end();
  if (AMB.ph === 'work') {
    if (p.gone || !p.dead) {
      AMB.ph = 'back';
      AMB.t = 0;
    } else {
      let at = 0;
      AMB.crew.forEach((m, k) => {
        AMB_kneel(m, p, k);
        m.work = !m.climb && !CLB_round(m, v, m.gx, m.gz) && d2(m.x, m.z, m.gx, m.gz) < 0.1;
        at += m.work;
      });
      if (at) AMB.treat += dt;
      // brought round after a few seconds' work (or given up on, if they cannot get to them)
      if (AMB.treat > 6.5) {
        p.dead = false;
        p.hp = 55;
        p.down = 0;
        p.burnT = 0;
        p.thx = PL.x;
        p.thz = PL.z;
        AMB.ph = 'back';
        AMB.t = 0;
      } else if (AMB.t > 30) {
        AMB.ph = 'back';
        AMB.t = 0;
      }
    }
    if (AMB.ph !== 'back') return;
  }
  // back to the van and in by their doors (or, where that can't be, in at the back)
  const bx = Math.sin(v.h),
    bz = Math.cos(v.h),
    back = v.def.len / 2 + 0.5;
  for (let k = AMB.crew.length - 1; k >= 0; k--) {
    const m = AMB.crew[k];
    m.work = false;
    let done = CLB_board(m, v, AMB.t);
    if (done === null) {
      CLB_round(m, v, v.pos.x - bx * back + bz * (m.medicK ? 0.5 : -0.5), v.pos.z - bz * back - bx * (m.medicK ? 0.5 : -0.5)); // prettier-ignore
      done = (!m.via && d2(m.x, m.z, m.gx, m.gz) < 0.36) || AMB.t > 28;
    }
    if (done) {
      const i = PEDS.indexOf(m);
      if (i >= 0) removePed(i);
      AMB.crew.splice(k, 1);
    }
  }
  if (!AMB.crew.length) AMB_end();
}
// driving to a call (U: AMB or FTK): flat out with the siren until on the right street heading the right way,
// then slowing to pull up at the spot; once there it waits, lights going, for the crew
function EMS_drive(v, dt, t, U) {
  const ai = v.ai;
  if (U.v !== v) {
    ai.mode = 'traffic';
    return driveAI(v, dt, t);
  }
  if (U.ph !== 'go') {
    ai.onScene = true;
    v.ctl.thr = 0;
    v.ctl.brk = v.spd > 0.4 ? 1 : 0;
    v.ctl.steer = 0;
    v.ctl.hb = v.spd < 0.4 ? 1 : 0;
    return;
  }
  if (U.out) {
    U.outT += dt;
    if (U.out === 'bay') {
      if (U.outT < 10 && (U.outT < 2 || !FTK_clear())) {
        Object.assign(v.ctl, { thr: 0, brk: 0, steer: 0, hb: 1 });
        return;
      }
      U.out = 'way';
      U.outT = 0;
    } else if (U.outT > 16 || Math.abs(v.pos.x - PARKED[v.parkSpot].x) > 22) U.out = null;
  }
  const ox = v.pos.x - U.rx,
    oz = v.pos.z - U.rz;
  const along = -(ox * U.dx + oz * U.dz),
    side = Math.abs(ox * U.dz - oz * U.dx),
    fwd = Math.sin(v.h) * U.dx + Math.cos(v.h) * U.dz;
  if (side < 8 && fwd > 0.6 && along > -30 && along < 50) {
    ai.cruise = clamp(Math.sqrt(2 * 3.4 * Math.max(0, along - 1)), 0, 16);
    // held up just short of it (a wreck or a stopped car in the way): close enough, pull up here
    U.slowT = v.spd < 0.6 && along < 25 ? (U.slowT || 0) + dt : 0;
    if ((along < 3 && v.spd < 2.5) || U.slowT > 2) {
      U.ph = 'park';
      return EMS_drive(v, dt, t, U);
    }
  } else ai.cruise = 16;
  driveAI(v, dt, t);
}
/* ---- the fire brigade: a wreck left burning (or any fire with a while still to burn) not far from you, and a
   fire engine comes for it the same way, stopping short of it. Two firefighters in turnout gear get down from
   the crew doors, walk up to a few metres off and play their hoses on it until it is out (it goes up in
   steam), then climb back in and the engine drives off. One at a time ---- */
const FTK = { v: null, ph: '', f: null, crew: [], t: 0, cool: 25, e1: 0, e2: 0, rx: 0, rz: 0, dx: 0, dz: 0 };
function FTK_look() {
  return TR_uniform({
    top: 'jacket',
    topCol: 0xb79a5c,
    bottom: 'trousers',
    botCol: 0xb19458,
    shoes: 'boots',
    shoeCol: 0x141414,
    hat: 'fire',
    hatCol: Math.random() < 0.5 ? 0x161616 : 0xe0b02a,
    glasses: 'none',
    shut: true,
    bands: true,
  });
}
function FTK_end() {
  const v = FTK.v;
  for (const m of FTK.crew)
    if (!m.gone && !m.dead && m.state === 'medic') {
      m.state = 'flee';
      m.thx = m.x;
      m.thz = m.z;
    }
  if (v && v.ai) {
    v.siren = false;
    v.ai.mode = 'traffic';
    v.ai.emerg = false;
    v.ai.onScene = false;
    v.ai.replan = null;
    v.ai.plan = null;
    v.ai.cruise = rand(9, 12);
  }
  if (v) v.drvOut = false;
  Object.assign(FTK, { v: null, ph: '', f: null, crew: [], cool: rand(30, 50), out: null });
}
const FTK_N = new THREE.Vector3();
function FTK_update(dt, fx, fz) {
  if (!FTK.v) {
    if ((FTK.cool -= dt) > 0) return;
    FTK.cool = 3;
    if (WANTED.level >= 3 || (typeof missionNoCops === 'function' && missionNoCops())) return;
    for (const f of FIRES) {
      if (!f.m.visible || f.ftNo || f.life - f.t < 25) continue;
      const d = d2(f.x, f.z, fx, fz);
      if (d < 25 * 25 || d > 160 * 160 || isWater(f.x, f.z)) continue;
      f.ftNo = true;
      const v = EMS_send(FTK, 'firetruck', 'fire', f.x, f.z, fx, fz, 15);
      if (v === 0) f.ftNo = false;
      if (!v) continue;
      v.driverLook = FTK_look();
      Object.assign(FTK, { v, ph: 'go', f, crew: [], t: 0 });
      break;
    }
    return;
  }
  const v = FTK.v,
    f = FTK.f;
  FTK.t += dt;
  if (v.dead || v.driver !== 'ai' || !VEHICLES.includes(v) || (FTK.ph === 'go' && FTK.t > 80))
    return FTK_end();
  const out = f.t >= f.life;
  if (FTK.ph === 'go') {
    if (out) FTK_end();
    return;
  }
  if (FTK.ph === 'park') {
    FTK.crew = [AMB_crewOut(v, 0, true), AMB_crewOut(v, 1, true)];
    FTK.ph = 'work';
    FTK.t = 0;
  }
  for (const m of FTK.crew) if (!EMS_fit(m)) return FTK_end();
  if (FTK.ph === 'work') {
    // stand off five metres from it, on the engine's side, a couple of metres apart, and play the hoses on it
    let ux = v.pos.x - f.x,
      uz = v.pos.z - f.z;
    const l = Math.hypot(ux, uz) || 1;
    ux /= l;
    uz /= l;
    FTK.crew.forEach((m, k) => {
      const s = k ? 1.4 : -1.4;
      m.gx = f.x + ux * 5.2 - uz * s;
      m.gz = f.z + uz * 5.2 + ux * s;
      m.fh = Math.atan2(f.x - m.gx, f.z - m.gz);
      m.work = !m.climb && !CLB_round(m, v, m.gx, m.gz) && d2(m.x, m.z, m.gx, m.gz) < 0.1;
      if (!m.work) return;
      FIRE_douse(f, dt * 2.4);
      // the jet: from the nozzle at the hip, arcing onto the base of the flames. Two drops a frame, one at the
      // nozzle and one already part way along, so the stream reads as one even at a low frame rate
      // (out of the branch's mouth, once it is up in their hands)
      if (!m.nozM || !m.nozM.visible) return;
      m.nozM.updateWorldMatrix(true, false);
      FTK_N.set(0, 0, 0.2).applyMatrix4(m.nozM.matrixWorld);
      const nx = FTK_N.x,
        ny = FTK_N.y,
        nz = FTK_N.z;
      FTK_N.set(f.x + rand(-0.5, 0.5) - nx, 0, f.z + rand(-0.5, 0.5) - nz);
      const D = FTK_N.length() || 1,
        T = D / 12,
        vx = (FTK_N.x / D) * 12,
        vz = (FTK_N.z / D) * 12,
        vy = (f.y + 0.4 - ny + 4.9 * T * T) / T;
      for (let q = MOBILE ? 2 : 0; q < 3; q++) {
        const u = q === 2 ? 0 : rand(0, T);
        FX_spawn(FX_KIND.jet, nx + vx * u, ny + vy * u - 4.9 * u * u, nz + vz * u, vx, vy - 9.8 * u, vz);
      }
    });
    if (out || FTK.t > 40) {
      FTK.ph = 'back';
      FTK.t = 0;
    } else if (Math.random() < dt * 6)
      emit('mist', f.x + rand(-1.2, 1.2), f.y + 0.6, f.z + rand(-1.2, 1.2), 0, rand(1, 2), 0, 1);
    if (FTK.ph !== 'back') return;
  }
  // back to their doors and up into the cab
  const bx = Math.sin(v.h),
    bz = Math.cos(v.h);
  for (let k = FTK.crew.length - 1; k >= 0; k--) {
    const m = FTK.crew[k],
      s = m.medicK ? 1.85 : -1.85;
    m.work = false;
    let done = CLB_board(m, v, FTK.t);
    if (done === null) {
      CLB_round(m, v, v.pos.x + bx * 3.4 + bz * s, v.pos.z + bz * 3.4 - bx * s);
      done = (!m.via && d2(m.x, m.z, m.gx, m.gz) < 0.36) || FTK.t > 28;
    }
    if (done) {
      const i = PEDS.indexOf(m);
      if (i >= 0) removePed(i);
      FTK.crew.splice(k, 1);
    }
  }
  if (!FTK.crew.length) FTK_end();
}
const TR_SIRENS = [];
function updateTraffic(dt, t, fx, fz, P) {
  TR_frameT = t;
  ALARM_update(dt, t);
  WIT_update(dt, t);
  AMB_update(dt, fx, fz);
  FTK_update(dt, fx, fz);
  camera.getWorldDirection(TR_CAMF);
  // sirens on the road, for drivers to pull over for: police cars, an ambulance on a call, yours on the job
  TR_SIRENS.length = 0;
  if (AMB.v && AMB.ph === 'go') TR_SIRENS.push(AMB.v);
  if (FTK.v && FTK.ph === 'go') TR_SIRENS.push(FTK.v);
  if (typeof PARA !== 'undefined' && PARA.on && PARA.car) TR_SIRENS.push(PARA.car);
  for (const c of WANTED.cops) TR_SIRENS.push(c);
  if (typeof VIG !== 'undefined' && VIG.on && VIG.car) TR_SIRENS.push(VIG.car);
  // people on or at the edge of the road, for drivers to look out for
  TR_ROADPEDS.length = 0;
  for (const p of PEDS) if (p.state === 'cross' || onRoad(p.x, p.z)) TR_ROADPEDS.push(p);
  let civ = 0;
  for (const v of VEHICLES) if (v.ai && v.ai.mode === 'traffic') civ++;
  if (civ < Q().traffic * (0.4 + 0.6 * TR_timeFactor()) && Math.random() < 0.25) spawnTrafficCar(fx, fz);
  for (let i = VEHICLES.length - 1; i >= 0; i--) {
    const v = VEHICLES[i];
    if (!v.ai || v.driver !== 'ai' || v.ai.mode === 'race' || v.ai.mode === 'sea' || v.ai.mode === 'air') {
      if (v.trSig) TR_showSig(v, 0, t);
      continue;
    }
    const far = d2(v.pos.x, v.pos.z, fx, fz);
    const ai = v.ai;
    // cars that are hopelessly stuck quietly go away when nobody is looking
    const hopeless = (ai.revN || 0) > 4 || (ai.stuck || 0) > 25;
    const unseen = far > 60 * 60 && !TR_inView(v.pos.x, v.pos.z, 0.2);
    if (
      (ai.mode === 'traffic' &&
        !v.vig &&
        (far > 320 * 320 || (far > 230 * 230 && !TR_inView(v.pos.x, v.pos.z, 0.2)))) ||
      (ai.mode === 'leave' && far > 200 * 200 && !ai.out) ||
      (v.dead && far > 150 * 150) ||
      ((ai.mode === 'chase' || ai.mode === 'crew') && far > 360 * 360 && !ai.out) ||
      (hopeless && (unseen || far > 160 * 160) && !ai.out && !v.vig)
    ) {
      v.remove();
      continue;
    }
    if (v.dead || v.sink) {
      v.ctl.thr = 0;
      v.ctl.brk = 1;
      continue;
    }
    if (ai.mode === 'medic' || ai.mode === 'fire') EMS_drive(v, dt, t, ai.mode === 'medic' ? AMB : FTK);
    else if (ai.mode === 'cabcall')
      EMS_drive(v, dt, t, CAB); // a cab you waved down (missions.js)
    else if ((ai.mode === 'chase' && WANTED.level > 0) || ai.mode === 'crew') driveCop(v, dt, t, P);
    else {
      if (ai.mode === 'chase') TR_copLeave(v);
      if (ai.out > 0) {
        // waiting for officers to walk back
        ai.outT = (ai.outT || 0) + dt;
        v.ctl.thr = 0;
        v.ctl.brk = v.spd > 0.6 ? 1 : 0;
        if (ai.outT > 40) ai.out = 0;
        continue;
      }
      v.drvOut = false;
      driveAI(v, dt, t);
    }
  }
}

/* ---- roadblocks: at three stars and up, while you are driving, the police block the road ahead of you: two
   cruisers parked across it nose to nose with their lights going, four armed officers behind them, and a spike
   strip (a folding stinger, as police forces use) laid across the gap between them. Through the gap you run over
   the spikes and the tyres go one by one; ram a cruiser and you knock it aside at the cost of the crash. Their
   own cars know where it is. Gone once you are well clear of it ---- */
const RB = { on: null, cool: 12, told: 0 },
  RB_STRIP_L = 6.4;
function RB_stripGeo() {
  if (GEO_CACHE.rbStrip) return GEO_CACHE.rbStrip;
  // a lattice of black links folding out across the road, two rows of steel spikes along it, an orange end
  // cap and a grey cord at each end
  const B = VH_geo(),
    L = RB_STRIP_L,
    n = 28,
    step = L / n;
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + step * (i + 0.5);
    for (const s of [-1, 1]) VH_box(B, 0x1b1c1e, 0.03, 0.035, step * 1.25, s * 0.09, 0.03, z, 0, s * 0.5, 0);
    VH_box(B, 0x2a2b2d, 0.36, 0.02, 0.025, 0, 0.012, z - step / 2);
    for (const x of [-0.12, 0.12])
      VH_cyl(
        B,
        0xb9bcc0,
        0.004,
        0.016,
        0.075,
        x,
        0.075,
        z + (x > 0 ? step * 0.25 : -step * 0.25),
        0,
        0,
        0,
        4,
      );
  }
  for (const s of [-1, 1]) VH_box(B, 0xe8742a, 0.38, 0.06, 0.12, 0, 0.03, s * (L / 2 + 0.06));
  return (GEO_CACHE.rbStrip = VH_build(B));
}
function RB_officer(x, z, h, car) {
  const P2 = makePerson(TR_copLook());
  const y = groundAt(x, z);
  P2.root.position.set(x, y, z);
  PED_GROUP.add(P2.root);
  const pb = nearestPedBlock(x, z);
  const ped = {
    P: P2,
    x,
    z,
    y,
    vy: 0,
    b: pb,
    corners: TR_cornersOf(pb),
    ci: 0,
    h,
    spd: rand(5.2, 5.9),
    state: 'block',
    t: 0,
    idleT: 99,
    vx: 0,
    vz: 0,
    hp: 100,
    cop: true,
    car,
    px: x,
    pz: z,
    bh: h,
  };
  PEDS.push(ped);
  return ped;
}
// a spot on the road you are on, about D ahead, clear of junctions and with road all the way across
function RB_spot(P, D) {
  const alongX = Math.abs(P.vx) > Math.abs(P.vz),
    sg = Math.sign(alongX ? P.vx : P.vz) || 1;
  let cx, cz;
  if (alongX) {
    const j = roadJ(P.z);
    if (Math.abs(P.z - RZ[j]) > HW) return null;
    cx = P.x + sg * D;
    cz = RZ[j];
    if (Math.abs(cx - RX[roadI(cx)]) < HW + 9) return null;
  } else {
    const i = roadI(P.x);
    if (Math.abs(P.x - RX[i]) > HW) return null;
    cx = RX[i];
    cz = P.z + sg * D;
    if (Math.abs(cz - RZ[roadJ(cz)]) < HW + 9) return null;
  }
  // d: the way you are going; n: across the road
  const dx = alongX ? sg : 0,
    dz = alongX ? 0 : sg,
    nx = dz,
    nz = -dx;
  for (const k of [-HW + 1, 0, HW - 1])
    for (const a of [-10, 0, 10]) if (!onRoad(cx + nx * k + dx * a, cz + nz * k + dz * a)) return null;
  // nothing big parked there already
  for (const v of VEHICLES) if (d2(v.pos.x, v.pos.z, cx, cz) < 14 * 14) return null;
  return { x: cx, z: cz, dx, dz, nx, nz };
}
function RB_make(S) {
  const cars = [],
    cops = [];
  for (const s of [-1, 1]) {
    // across the road, nose in towards the middle, angled a little to face you
    const fx = -S.nx * s * Math.cos(0.35) - S.dx * Math.sin(0.35),
      fz = -S.nz * s * Math.cos(0.35) - S.dz * Math.sin(0.35);
    const x = S.x + S.nx * s * 4.2,
      z = S.z + S.nz * s * 4.2;
    const v = new Vehicle('patrol', x, z, Math.atan2(fx, fz), { parked: true });
    v.siren = true;
    v.rb = true;
    v.vel.set(0, 0, 0);
    cars.push(v);
    // two officers behind it, guns towards you
    for (const k of [-1.1, 1.3])
      cops.push(RB_officer(x + S.dx * 3 + S.nx * k, z + S.dz * 3 + S.nz * k, Math.atan2(-S.dx, -S.dz), v));
  }
  const m = new THREE.Mesh(RB_stripGeo(), VH_MAT.trim);
  const sx = S.x - S.dx * 9,
    sz = S.z - S.dz * 9;
  m.position.set(sx, groundAt(sx, sz) + 0.01, sz);
  m.rotation.y = Math.atan2(S.nx, S.nz);
  m.receiveShadow = true;
  scene.add(m);
  RB.on = { ...S, cars, cops, m, sx, sz, t: 0 };
}
function RB_clear() {
  const R = RB.on;
  if (!R) return;
  for (const v of R.cars) if (v !== PL.veh && VEHICLES.includes(v)) v.remove();
  for (const p of R.cops) {
    const i = PEDS.indexOf(p);
    if (i >= 0) removePed(i);
  }
  scene.remove(R.m);
  RB.on = null;
  RB.cool = rand(25, 45);
}
function RB_update(dt, P) {
  const R = RB.on;
  if (!R) {
    if ((RB.cool -= dt) > 0 || WANTED.level < 3 || P.onFoot || P.inBoat || P.inAir) return;
    if (!PL.veh || (PL.veh.kind !== 'car' && PL.veh.kind !== 'bike') || P.speed < 9) return;
    RB.cool = 2; // (a few tries a second at most)
    for (const D of [190, 160, 220, 140]) {
      const S = RB_spot(P, D);
      if (!S) continue;
      RB_make(S);
      if (RB.told < 2) {
        RB.told++;
        toast(
          RB.told === 1
            ? 'Police roadblock ahead! Ram a cruiser aside or find another way: the spike strip in the gap shreds tyres'
            : 'Roadblock ahead!',
          3600,
        );
      }
      return;
    }
    return;
  }
  R.t += dt;
  const dme = Math.hypot(P.x - R.x, P.z - R.z);
  if ((dme > 300 && !TR_inView(R.x, R.z, 0.3)) || dme > 450 || (WANTED.level === 0 && dme > 140)) {
    RB_clear();
    return;
  }
  // the spikes: any wheel that rolls over the strip bursts (police cars steer round it)
  const ax = Math.sin(R.m.rotation.y),
    az = Math.cos(R.m.rotation.y);
  for (const v of VEHICLES) {
    if ((v.kind !== 'car' && v.kind !== 'bike') || v.dead || !v.ground || v.siren || !v.wheels) continue;
    if (d2(v.pos.x, v.pos.z, R.sx, R.sz) > 12 * 12 || Math.hypot(v.vel.x, v.vel.z) < 1.5) continue;
    const sh = Math.sin(v.h),
      ch = Math.cos(v.h),
      vp = (-v.vel.x * az + v.vel.z * ax) * dt; // how far it came across the strip this frame
    v.flat = v.flat || [];
    for (let k = 0; k < v.wheels.length; k++) {
      if (v.flat[k]) continue;
      const pv = v.wheels[k].parent.position,
        wx = v.pos.x + pv.x * ch + pv.z * sh - R.sx,
        wz = v.pos.z - pv.x * sh + pv.z * ch - R.sz,
        d = -wx * az + wz * ax;
      if (Math.abs(wx * ax + wz * az) > RB_STRIP_L / 2) continue;
      // on the strip, or crossed it since the last frame: at speed a wheel goes 1.6 m a frame (at 30 fps) and
      // jumped clean over the 0.6 m of spikes more often than not
      if (Math.abs(d) > 0.3 && d > 0 === d - vp > 0) continue;
      VH_burst(v, k);
    }
  }
}
// a tyre bursts: a bang, bits of rubber, and the wheel squats flat on the road
function VH_burst(v, k) {
  if (v.mods && v.mods.bpt) return; // run-flat tyres from the garage (places.js MOD)
  v.flat = v.flat || [];
  if (v.flat[k]) return;
  v.flat[k] = true;
  v.flats = (v.flats || 0) + 1;
  // (the wheel's mount is squashed, so the tyre bulges flat at the road, whichever way the wheel has turned)
  const piv = v.wheels[k].parent;
  piv.position.y -= v.def.wr * 0.18;
  piv.scale.y = 0.82;
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h),
    x = v.pos.x + piv.position.x * ch + piv.position.z * sh,
    z = v.pos.z - piv.position.x * sh + piv.position.z * ch;
  for (let i = 0; i < 5; i++) emit('chunk', x, v.pos.y + 0.3, z, rand(-3, 3), rand(1, 4), rand(-3, 3), 1);
  emit('dust', x, v.pos.y + 0.2, z, 0, 0.6, 0, 2);
  sfx('tyrepop', Math.hypot(x - camera.position.x, z - camera.position.z) * 0.4);
  if (v === PL.veh && !RB.flatTold) {
    RB.flatTold = true;
    toast(
      'Tyres shredded! The car will drag and wander: get a new one, or have it fixed at a repair shop',
      4200,
    );
  }
}
// a repair shop puts new tyres on
function VH_fixTyres(v) {
  if (!v.flats) return;
  for (let k = 0; k < v.wheels.length; k++)
    if (v.flat[k]) {
      v.wheels[k].parent.position.y += v.def.wr * 0.18;
      v.wheels[k].parent.scale.y = 1;
    }
  v.flat = [];
  v.flats = 0;
}
// a bullet into a tyre bursts it (the one nearest the hit, if the hit is down at the wheels)
const VH_TYRE_P = new V3();
function VH_shotTyre(v, x, y, z) {
  if ((v.kind !== 'car' && v.kind !== 'bike') || v.def.tank || v.dead || !v.wheels || !v.wheels.length)
    return;
  const r = v.def.wr || 0.35;
  if (y > v.pos.y + r * 2 + 0.15) return;
  let best = -1,
    bd = (r + 0.3) * (r + 0.3);
  for (let k = 0; k < v.wheels.length; k++) {
    if (v.flat && v.flat[k]) continue;
    v.wheels[k].parent.getWorldPosition(VH_TYRE_P);
    const d = (VH_TYRE_P.x - x) ** 2 + (VH_TYRE_P.y - y) ** 2 + (VH_TYRE_P.z - z) ** 2;
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  if (best >= 0) VH_burst(v, best);
}
