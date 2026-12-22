/* Moving about: running, jumping, swimming, and walls, stairs, roofs and boats that are really there. */

/* ================= movement ================= */
const FLOAT = WATER_Y - DEEP; // where the feet hang when an otter floats
function physicsMove(c, dt) {
  // never more than a hand's breadth at a time, so nothing thin is ever jumped through
  const far = Math.max(Math.hypot(c.vel.x, c.vel.z), Math.abs(c.vel.y) * 0.5) * dt;
  const n = clamp(Math.ceil(far / 0.18), 1, 12);
  for (let i = 0; i < n; i++) moveStep(c, dt / n);
}
function moveStep(c, dt) {
  const wet = isWater(c.pos.x, c.pos.z);
  const inW = wet && c.pos.y < WATER_Y - 0.3;
  // out of its depth, with no deck, step or boat under it: it swims
  const deep = wet && groundAt(c.pos.x, c.pos.z, c.pos.y) < FLOAT - 0.03 && c.pos.y < FLOAT + 0.3;
  const swam = c.swim;
  c.swim = deep && c.state !== 'getup';
  let max = (c.wantSprint ? 8.4 : 5.4) * c.speedMul;
  if (c.slow > 0) max *= 0.5;
  if (c.swim) max *= 0.66;
  else if (inW) max *= 0.72;
  if (c.charging) max *= 0.72;
  if (c.state === 'getup' || c.frozen > 0) max = 0;
  const k = c.swim ? 4.5 : c.onGround ? (c.stun > 0 ? 2.5 : 12) : 2.2,
    a = 1 - Math.exp(-k * dt);
  c.vel.x += (c.wish.x * max - c.vel.x) * a;
  c.vel.z += (c.wish.z * max - c.vel.z) * a;
  if (c.wantJump && (c.onGround || c.swim) && c.frozen <= 0 && c.state === 'alive') {
    c.vel.y = c.swim ? 8.8 : 8.2;
    c.onGround = false;
    c.swim = false;
    c.wantJump = false;
    c.hop = 0.25;
  }
  c.hop = Math.max(0, (c.hop || 0) - dt);
  if (c.swim && !c.hop) {
    if (!swam && c.vel.y < -2.5) plunge(c);
    // held up by the water, with a little bob
    c.vel.y += ((FLOAT - c.pos.y) * 46 - c.vel.y * 6.5) * dt;
  } else c.vel.y -= G * 1.45 * dt;
  const [x0, y0, z0] = [c.pos.x, c.pos.y, c.pos.z];
  c.pos.addScaledVector(c.vel, dt);
  // twice round: out of one wall may be into another
  for (let pass = 0; pass < 2; pass++)
    for (const b of near(c.pos.x, c.pos.z)) {
      if (b.off || c.pos.y + 1.4 < b.min.y) continue;
      const cx = clamp(c.pos.x, b.min.x, b.max.x),
        cz = clamp(c.pos.z, b.min.z, b.max.z),
        dx = c.pos.x - cx,
        dz = c.pos.z - cz,
        d2 = dx * dx + dz * dz;
      if (d2 >= RAD * RAD || topOf(b, cx, cz) - c.pos.y < 0.45) continue;
      // coming up underneath it
      if (c.vel.y > 0 && c.pos.y < b.min.y - 0.9 && d2 < 0.01) {
        c.vel.y = 0;
        c.pos.y = Math.min(c.pos.y, b.min.y - 1.4);
        continue;
      }
      let nx, nz;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        nx = dx / d;
        nz = dz / d;
        c.pos.x = cx + nx * RAD;
        c.pos.z = cz + nz * RAD;
      } else {
        const l = c.pos.x - b.min.x,
          r = b.max.x - c.pos.x,
          f = c.pos.z - b.min.z,
          k2 = b.max.z - c.pos.z,
          m = Math.min(l, r, f, k2);
        nx = m === l ? -1 : m === r ? 1 : 0;
        nz = nx ? 0 : m === f ? -1 : 1;
        if (nx) c.pos.x = nx < 0 ? b.min.x - RAD : b.max.x + RAD;
        else c.pos.z = nz < 0 ? b.min.z - RAD : b.max.z + RAD;
      }
      const vn = c.vel.x * nx + c.vel.z * nz;
      if (vn < 0) {
        c.vel.x -= vn * nx;
        c.vel.z -= vn * nz;
      }
    }
  const g = groundAt(c.pos.x, c.pos.z, c.pos.y);
  const was = c.onGround;
  if (c.pos.y <= g) {
    if (c.vel.y < -4) c.land = Math.min(0.15, -c.vel.y * 0.011);
    if (c.vel.y < -13 && c.state === 'alive') {
      c.stun = 0.3;
      c.tVel.y -= 3;
      dust(c.pos);
    }
    c.pos.y = g;
    if (c.vel.y < 0) c.vel.y = 0;
    c.onGround = true;
  } else if (c.onGround && c.vel.y <= 0 && c.pos.y - g < 0.35 && !c.swim) {
    c.pos.y = g;
    c.vel.y = 0;
  } else c.onGround = false;
  // over a kerb or a step the feet go at once, the body follows
  if (was && c.onGround) {
    const up = c.pos.y - y0;
    if (Math.abs(up) > 0.03 + Math.hypot(c.pos.x - x0, c.pos.z - z0) * 1.2)
      c.lag = clamp((c.lag || 0) + up, -0.4, 0.4);
  }
  c.lag = (c.lag || 0) * Math.exp(-13 * dt);
  for (const a of ['x', 'z'])
    if (Math.abs(c.pos[a]) > EDGE) {
      c.pos[a] = Math.sign(c.pos[a]) * EDGE;
      c.vel[a] = 0;
    }
  if (c.onGround)
    for (const p of pads)
      if (hdist(c.pos, p.pos) < 1.35 && Math.abs(c.pos.y - p.pos.y) < 0.6) {
        if (c.isPlayer) rumble(0.3, 0.5, 140);
        c.vel.y = 21;
        c.onGround = false;
        p.wob = 1;
        sfx('boing', p.pos, 1.2);
        c.pos.y += 0.05;
      }
  const sp = Math.hypot(c.vel.x, c.vel.z);
  if ((inW || c.swim) && sp > 1 && Math.random() < dt * 9) {
    sprayAt(_ab.set(c.pos.x, WATER_Y, c.pos.z), UP, c.swim ? 4 : 6, 0xe4eef2, 2.2, 0.035);
    if (Math.random() < 0.4) ripple(c.pos, 0.35);
  }
}
/** Into the lake from a height. */
function plunge(c) {
  const v = Math.min(1, -c.vel.y / 14);
  _ab.set(c.pos.x, WATER_Y, c.pos.z);
  sprayAt(_ab, UP, Math.round(20 + 50 * v), 0xe4eef2, 3.5 + 5 * v, 0.055);
  ripple(c.pos, 0.8 + v);
  ripple(c.pos, 0.4);
  sfx('splash', _ab, 0.5 + v * 0.6);
  c.vel.y *= 0.45;
}
function springs(c, dt) {
  for (const [o, v] of [
    [c.hOff, c.hVel],
    [c.tOff, c.tVel],
  ]) {
    v.addScaledVector(o, -150 * dt).multiplyScalar(Math.exp(-11 * dt));
    o.addScaledVector(v, dt);
    if (o.length() > 0.34) o.setLength(0.34);
  }
}
