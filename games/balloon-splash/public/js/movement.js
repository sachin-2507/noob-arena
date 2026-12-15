/* Character movement and collision with the world. */

/* ================= movement ================= */
function physicsMove(c, dt) {
  const inW = isWater(c.pos.x, c.pos.z) && c.pos.y < WATER_Y - 0.3;
  let max = (c.wantSprint ? 8.4 : 5.4) * c.speedMul;
  if (c.slow > 0) max *= 0.5;
  if (inW) max *= 0.55;
  if (c.charging) max *= 0.72;
  if (c.state === 'getup' || c.frozen > 0) max = 0;
  const k = c.onGround ? (c.stun > 0 ? 2.5 : 12) : 2.2,
    a = 1 - Math.exp(-k * dt);
  c.vel.x += (c.wish.x * max - c.vel.x) * a;
  c.vel.z += (c.wish.z * max - c.vel.z) * a;
  if (c.wantJump && c.onGround && c.frozen <= 0 && c.state === 'alive') {
    c.vel.y = 8.2;
    c.onGround = false;
  }
  c.vel.y -= G * 1.45 * dt;
  c.pos.addScaledVector(c.vel, dt);
  for (const b of near(c.pos.x, c.pos.z)) {
    if (b.off) continue;
    if (c.pos.y + 1.4 < b.min.y || b.max.y - c.pos.y < 0.45) continue;
    const cx = clamp(c.pos.x, b.min.x, b.max.x),
      cz = clamp(c.pos.z, b.min.z, b.max.z),
      dx = c.pos.x - cx,
      dz = c.pos.z - cz,
      d2 = dx * dx + dz * dz;
    if (d2 < RAD * RAD) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2),
          nx = dx / d,
          nz = dz / d;
        c.pos.x = cx + nx * RAD;
        c.pos.z = cz + nz * RAD;
        const vn = c.vel.x * nx + c.vel.z * nz;
        if (vn < 0) {
          c.vel.x -= vn * nx;
          c.vel.z -= vn * nz;
        }
      } else {
        const l = c.pos.x - b.min.x,
          r = b.max.x - c.pos.x,
          f = c.pos.z - b.min.z,
          bk = b.max.z - c.pos.z,
          m = Math.min(l, r, f, bk);
        if (m === l) c.pos.x = b.min.x - RAD;
        else if (m === r) c.pos.x = b.max.x + RAD;
        else if (m === f) c.pos.z = b.min.z - RAD;
        else c.pos.z = b.max.z + RAD;
      }
    }
    if (
      c.vel.y > 0 &&
      c.pos.y + 1.5 > b.min.y &&
      c.pos.y < b.min.y &&
      c.pos.x > b.min.x &&
      c.pos.x < b.max.x &&
      c.pos.z > b.min.z &&
      c.pos.z < b.max.z
    ) {
      c.vel.y = 0;
    }
  }
  const g = groundAt(c.pos.x, c.pos.z, c.pos.y);
  if (c.pos.y <= g) {
    if (c.vel.y < -13 && c.state === 'alive') {
      c.stun = 0.3;
      c.tVel.y -= 3;
      sprayAt(c.pos, UP, 10, 0xd9c79a, 2);
    }
    c.pos.y = g;
    if (c.vel.y < 0) c.vel.y = 0;
    c.onGround = true;
  } else if (c.onGround && c.vel.y <= 0 && c.pos.y - g < 0.35) {
    c.pos.y = g;
    c.vel.y = 0;
  } else c.onGround = false;
  const lim = W - 34;
  if (Math.abs(c.pos.x) > lim) {
    c.pos.x = Math.sign(c.pos.x) * lim;
    c.vel.x = 0;
  }
  if (Math.abs(c.pos.z) > lim) {
    c.pos.z = Math.sign(c.pos.z) * lim;
    c.vel.z = 0;
  }
  if (c.onGround)
    for (const p of pads)
      if (hdist(c.pos, p.pos) < 1.5 && Math.abs(c.pos.y - p.pos.y) < 0.6) {
        if (c.isPlayer) rumble(0.3, 0.5, 140);
        c.vel.y = 21;
        c.onGround = false;
        p.wob = 1;
        sfx('boing', p.pos, 1.2);
        c.pos.y += 0.05;
      }
  if (inW && c.onGround && Math.hypot(c.vel.x, c.vel.z) > 1 && Math.random() < dt * 8) {
    sprayAt(_ab.set(c.pos.x, WATER_Y, c.pos.z), UP, 6, 0xcfeeff, 2.5, 0.05);
    if (Math.random() < 0.3) ripple(c.pos, 0.4);
  }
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
