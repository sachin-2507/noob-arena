/* PALMORA: how vehicles ride. Each wheel follows the ground under it, up a kerb and down again one at a time, its
   tyre rolling over the edge; the body rides above them on springs, so it nods when you brake, leans out of a
   bend, squats when you pull away, rocks when someone gets in and comes down hard on its stops after a jump.
   What it weighs and how it is sprung depends on what it is: a saloon wallows a little, a van leans, a supercar
   hardly moves. Two wheels ride the same way: the front up the kerb first, then the back.
   For vehicles near enough to see it; further off they keep to the simpler ride in vehicles.js updateCar */
// how fast the body bobs (a second), how soon that dies away (1: at once), and how much it leans and dives
const SPR_KIND = {
  sedan: [1.55, 0.4, 1, 1],
  hatch: [1.75, 0.42, 0.9, 1],
  muscle: [1.65, 0.36, 0.95, 1.3],
  super: [2.4, 0.6, 0.45, 0.5],
  suv: [1.4, 0.36, 1.45, 1.25],
  pickup: [1.5, 0.34, 1.35, 1.3],
  van: [1.45, 0.4, 1.5, 1.1],
  police: [1.9, 0.48, 0.8, 0.95],
  heavy: [1.25, 0.45, 1.1, 0.7], // buses, lorries
};
function SPR_of(v) {
  const d = v.def;
  return SPR_KIND[d.police ? 'police' : d.body in SPR_KIND ? d.body : 'heavy'];
}
const SPR_flat = (v, k) => (v.flat && v.flat[k] ? v.def.wr * 0.18 : 0);
function SPR_new(v) {
  const S = {
    on: false,
    y: 0, // the body: its height (in the world), nose down, left side up, and how fast each is changing
    p: 0,
    r: 0,
    yv: 0,
    pv: 0,
    rv: 0,
    thr: 0,
    k: SPR_of(v),
    w: v.wheels.map((m, k) => {
      // (a burst tyre's mount already sits lower: traffic.js VH_burst)
      const p = m.parent.position;
      return { g: m.parent, x: p.x, z: p.z, r: p.y + SPR_flat(v, k), y: 0 };
    }),
  };
  let zf = 0,
    zr = 0,
    nf = 0,
    nr = 0,
    x = 0;
  for (const w of S.w) {
    if (w.z > 0) ((zf += w.z), nf++);
    else ((zr += w.z), nr++);
    x = Math.max(x, Math.abs(w.x));
  }
  S.zf = zf / nf;
  S.zr = zr / nr;
  S.nf = nf;
  S.nr = nr;
  S.tr = x * 2;
  return S;
}
// the height a tyre stands at over a place: it meets a step with its tread, before its middle gets there
function SPR_tyre(x, z, fx, fz, r, y) {
  const o = r * 0.7,
    e = r * 0.286;
  return Math.max(
    groundAt(x, z, y),
    groundAt(x + fx * o, z + fz * o, y) - e,
    groundAt(x - fx * o, z - fz * o, y) - e,
  );
}
// the small unevenness of a surface: next to nothing on asphalt, more on sand and grass
const SPR_rough = (x, z) =>
  (Math.sin(x * 2.1 + z * 1.3) + Math.sin(x * 0.7 - z * 3.1) + Math.sin(x * 4.3 + z * 0.4)) / 3;
const SPR_far = MOBILE ? 32 : 55;

/* one step of it. ay: how hard it is cornering, to its right (m/s2); air: the nose's way through the air.
   False if this one is too far off to bother */
function SPR_tick(v, dt, ay, air) {
  const S = v.spr || (v.spr = SPR_new(v));
  const near =
    v === PL.veh ||
    d2(v.pos.x, v.pos.z, camera.position.x, camera.position.z) < SPR_far * SPR_far * (S.on ? 1.3 : 1);
  if (!near || v.sink || v.dead || dt <= 0) {
    if (S.on) {
      S.on = false;
      S.w.forEach((w, k) => (w.g.position.y = w.r - SPR_flat(v, k)));
    }
    return false;
  }
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h),
    ref = v.pos.y + 0.5,
    [hz, zeta, lean, dive] = S.k;
  const fresh = !S.on || Math.abs(S.y - v.pos.y) > 1.2;
  if (fresh) {
    S.on = true;
    S.y = v.pos.y;
    S.p = v.pitchV;
    S.r = S.yv = S.pv = S.rv = 0;
    S.py = v.pos.y;
    for (const w of S.w) w.y = v.pos.y;
  }
  const spd = Math.abs(v.spd || 0),
    bump =
      spd > 1
        ? (inCity(v.pos.x, v.pos.z) || onRoad(v.pos.x, v.pos.z) ? 0.0025 : 0.015) * Math.min(1, spd / 10)
        : 0;
  let F = 0,
    B = 0,
    L = 0,
    R = 0;
  S.w.forEach((w, k) => {
    if (v.ground) {
      const x = v.pos.x + w.x * ch + w.z * sh,
        z = v.pos.z - w.x * sh + w.z * ch;
      let t = SPR_tyre(x, z, sh, ch, w.r, ref);
      if (Math.abs(t - v.pos.y) > 0.45) t = v.pos.y; // (over an edge: held up by the others)
      if (bump) t += SPR_rough(x, z) * bump;
      if (fresh) w.y = t;
      // (the tyre gives a little, and it takes a moment to climb)
      w.y += (t - w.y) * Math.min(1, dt * 30);
    }
    const y = w.y - (v.flat && v.flat[k] ? 0.07 : 0);
    if (w.z > 0) F += y / S.nf;
    else B += y / S.nr;
    if (w.x > 0) L += y;
    else R += y;
  });
  const n = S.w.length / 2;
  if (v.dip) {
    S.yv -= v.dip[1];
    S.rv -= v.dip[0] * v.dip[1] * 0.8;
    v.dip = null;
  }
  if (v.ground) {
    // the wheels' own plane, and the body's lean away from it
    const pT = -(F - B) / (S.zf - S.zr),
      yT = F + pT * S.zf,
      rT = (L - R) / n / S.tr;
    const kk = (hz * 6.283) ** 2,
      c = 2 * zeta * hz * 6.283;
    const nod = clamp(-v.axS * 0.0042 * dive, -0.075, 0.075),
      tip = clamp(-ay * 0.0045 * lean, -0.1, 0.1);
    S.yv += ((yT - S.y) * kk - S.yv * c) * dt;
    S.pv += ((pT + nod - S.p) * kk * 1.25 - S.pv * c * 1.15) * dt;
    S.rv += ((rT + tip - S.r) * kk * 1.1 - S.rv * c * 1.1) * dt;
    // a big engine rocks the car as it is blipped
    const th = v.ctl.thr || 0;
    if (th > S.thr + 0.3 && spd < 4 && v.driver) S.rv -= 0.12 * dive;
    S.thr = th;
    S.y += S.yv * dt;
    S.p += S.pv * dt;
    S.r += S.rv * dt;
    // the ends of the springs' travel
    const lo = yT - 0.15,
      hi = yT + 0.13;
    if (S.y < lo) ((S.y = lo), (S.yv = Math.abs(S.yv) * 0.15));
    else if (S.y > hi) ((S.y = hi), (S.yv = 0));
  } else {
    // off the ground the body goes with the car, its springs at full stretch and the wheels hanging
    S.y += v.pos.y - S.py;
    S.y += (v.pos.y + 0.05 - S.y) * Math.min(1, dt * 5);
    S.p += (air - S.p) * Math.min(1, dt * 5);
    S.r *= Math.exp(-0.8 * dt);
    S.yv = v.vy;
    S.pv = S.rv = 0;
  }
  S.py = v.pos.y;
  S.w.forEach((w, k) => {
    const b = S.y - S.p * w.z + S.r * w.x;
    if (!v.ground) w.y += (b - 0.1 - w.y) * Math.min(1, dt * 14);
    w.y = clamp(w.y, b - 0.17, b + 0.15);
    w.g.position.y = w.r - SPR_flat(v, k) + w.y - v.pos.y;
  });
  return true;
}
// how the body stands over the place the car is at (vehicles.js updateVehicle)
function SPR_show(v) {
  const S = v.spr;
  if (!S || !S.on) return false;
  v.vis.rotation.set(S.p, 0, S.r);
  v.vis.position.y = S.y - v.pos.y;
  v.wg.rotation.x = 0;
  v.wg.position.y = 0;
  return true;
}
// someone's weight on or off it at a side (1 the driver's, -1 the other), k metres a second
function SPR_dip(v, side, k) {
  if (v.wg && v.kind === 'car') v.dip = [side, k / Math.max(1, v.def.len / 5)];
}

/* two wheels: how far up the bike rides and how it tips, from the ground under each tyre (v.spr.y, v.spr.p) */
function SPR_bike(v, dt) {
  const S = v.spr || (v.spr = { on: false, y: 0, p: 0, f: 0, b: 0, yv: 0 });
  const near = v === PL.veh || d2(v.pos.x, v.pos.z, camera.position.x, camera.position.z) < SPR_far * SPR_far;
  if (!near || !v.ground || v.sink || v.dead || v.down) {
    S.on = false;
    return false;
  }
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h),
    r = v.def.wr || 0.3,
    z = v.bikeG ? v.bikeG.zf : v.def.len * 0.32,
    y = v.pos.y;
  const at = (s) => {
    const t = SPR_tyre(v.pos.x + sh * z * s, v.pos.z + ch * z * s, sh, ch, r, y + 0.5);
    return Math.abs(t - y) > 0.45 ? y : t;
  };
  const f = at(1),
    b = at(-1);
  if (!S.on || Math.abs(S.f - f) > 0.8) ((S.on = true), (S.f = f), (S.b = b), (S.y = 0), (S.yv = 0));
  const k = Math.min(1, dt * 26);
  S.f += (f - S.f) * k;
  S.b += (b - S.b) * k;
  S.p = -Math.atan2(S.f - S.b, z * 2);
  return true;
}
