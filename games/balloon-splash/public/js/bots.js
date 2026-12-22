/* Bot otters: choosing targets, dodging and throwing. */

/* ================= bots ================= */
const _bt = new V3(),
  _bp = new V3(),
  _bd = new V3(),
  _be = new V3(),
  _bf = new V3(),
  _bw = new V3();
/** Somewhere to go that it has not just given up on. */
const shunned = (c, p) => c.shunT > time && hdist(c.shun, p) < 1.5;
/** A power it would not swap its own for is not worth the walk. */
const wants = (c, d) => d.k !== 'ab' || !c.ability || c.ability === d.t || d.rar > 1;
function botThink(c) {
  c.aiT = 0.25 + Math.random() * 0.25;
  let best = null,
    bd = 1e9;
  _be.copy(c.pos).addScaledVector(UP, 1.1);
  for (const o of chars) {
    if (o === c || !o.active || o.ko || o.spawnProt > 0) continue;
    const d = c.pos.distanceTo(o.pos);
    if (d > 50) continue;
    let s = d;
    if (o === c.lastAttacker) s *= 0.5;
    if (o.kind !== 'bot' && diffKey === 'soaker') s *= 0.75;
    if (o.state === 'ragdoll') s *= 0.8;
    if (s < bd && (d < 6 || los(_be, o.J[CH]))) {
      bd = s;
      best = o;
    }
  }
  c.target = best;
  if (!best || c.hp < 40) {
    let bi = null,
      bdd = c.hp < 40 ? 45 : 35;
    for (const it of items) {
      const d = c.pos.distanceTo(it.pos);
      const w = it.d.k === 'towel' && c.hp < 60 ? 0.5 : 1;
      if (d * w < bdd && it.t > 0.5 && wants(c, it.d) && !shunned(c, it.pos) && NAV.reachable(it.pos)) {
        bdd = d * w;
        bi = it.pos;
      }
    }
    if (bi) {
      c.goal = bi.clone();
      if (c.hp < 40) c.target = null;
    } else if (!best) {
      let bc = null,
        bcd = 45;
      for (const cr of crates) {
        if (cr.open) continue;
        const d = c.pos.distanceTo(cr.pos);
        if (d < bcd && !shunned(c, cr.pos) && (cr.near ??= NAV.reachable(cr.pos))) {
          bcd = d;
          bc = cr.pos;
        }
      }
      if (bc) c.goal = bc.clone();
      else if (!c.goal || c.pos.distanceTo(c.goal) < 2) {
        // nobody in sight and nothing to pick up: half the time go looking for the nearest otter, so
        // matches have fights instead of bots wandering the whole map (10 otters scored ~27 splashes in
        // 6 minutes and nobody got near the goal of 15)
        let near = null,
          nd = 1e9;
        if (Math.random() < 0.5)
          for (const o of chars) {
            if (o === c || !o.active || o.ko) continue;
            const d = c.pos.distanceTo(o.pos);
            if (d < nd) {
              nd = d;
              near = o;
            }
          }
        c.goal = near
          ? near.pos.clone()
          : Math.random() < 0.6
            ? randSpot(1.5, (x, z) => hdist({ x, z }, { x: TOWN.x - 10, z: TOWN.z - 10 }) < 45)
            : randSpot(1.5, (x, z) => hdist({ x, z }, c.pos) < 45);
      }
    }
  }
  if (Math.random() < 0.3) c.strafe = pickR([-1, -0.6, 0.6, 1]);
  if (Math.random() < 0.2) c.range = 8 + Math.random() * 9;
  for (const b of balloons) {
    if (b.owner === c) continue;
    _bd.subVectors(c.J[CH], b.pos);
    const d = _bd.length();
    if (d > 11 || _bd.dot(b.vel) <= 0) continue;
    const sp = b.vel.length();
    const t = _bd.dot(b.vel) / (sp * sp);
    _bp.copy(b.pos).addScaledVector(b.vel, t);
    if (_bp.distanceTo(c.J[CH]) < 1.4 && Math.random() < DIFF.dodge) {
      c.dodgeT = 0.4;
      c.dodgeDir
        .set(-b.vel.z, 0, b.vel.x)
        .normalize()
        .multiplyScalar(Math.random() < 0.5 ? -1 : 1);
      if (Math.random() < 0.35 && c.onGround) c.jumpNow = true;
      break;
    }
  }
  if (c.ability && c.abCd <= 0) {
    const a = c.ability,
      t = c.target,
      d = t ? c.pos.distanceTo(t.pos) : 99;
    if (
      (a === 'shield' && c.hp < 65 && d < 25) ||
      (a === 'tidal' && d < 9) ||
      (a === 'geyser' && (c.jam > 1 || Math.random() < 0.04)) ||
      (a === 'slowmo' && d < 22 && Math.random() < 0.25) ||
      ((a === 'whirl' || a === 'rain') && t && d < 28 && d > 4)
    )
      useAbility(c, t ? t.pos : c.pos);
  }
}
function botControl(c, dt) {
  c.aiT -= dt;
  if (c.aiT <= 0) botThink(c);
  c.wish.set(0, 0, 0);
  c.wantJump = false;
  c.wantSprint = false;
  let face = null;
  const t = c.target && c.target.active && !c.target.ko ? c.target : null;
  if (!t) {
    c.target = null;
    c.wind = 0; // target gone mid wind-up: drop the throw
    c.charging = false;
  }
  if (t) {
    _bt.subVectors(t.pos, c.pos).setY(0);
    const d = _bt.length();
    _bt.divideScalar(d || 1);
    face = _bf.copy(_bt);
    if (d > c.range + 4) c.wish.add(NAV.toward(c, t.pos, dt, _bw));
    else if (d < c.range - 4) c.wish.sub(_bt);
    _bp.set(_bt.z, 0, -_bt.x);
    // sidesteps, but not into a wall
    if (
      !NAV.free(
        c.pos.x + _bp.x * Math.sign(c.strafe) * 0.7,
        c.pos.y,
        c.pos.z + _bp.z * Math.sign(c.strafe) * 0.7,
      )
    )
      c.strafe *= -1;
    c.wish.addScaledVector(_bp, c.strafe * 0.8);
    c.wantSprint = d > 26;
    if (c.wind > 0) {
      c.wind -= dt;
      c.charge = 1 - c.wind / 0.4;
      if (c.wind <= 0) {
        c.charging = false;
        botThrow(c, t);
      }
    } else if (c.throwCd <= 0 && d < 38 && c.stun <= 0 && c.frozen <= 0) {
      let ty = 'water';
      const sp = TYPES.filter((k) => k !== 'water' && c.ammo[k] > 0);
      if (sp.length && Math.random() < 0.45) ty = pickR(sp);
      c.sel = ty;
      c.wind = 0.4;
      c.charging = true;
    }
  } else if (c.goal) {
    _bt.subVectors(c.goal, c.pos).setY(0);
    const d = _bt.length();
    if (d < 0.8 && Math.abs(c.goal.y - c.pos.y) < 1.5) {
      // there; whatever is still lying here after this is not for the taking
      c.shun = c.goal.clone();
      c.shunT = time + 12;
      c.goal = null;
    } else {
      NAV.toward(c, c.goal, dt, _bt);
      c.wish.add(_bt);
      face = _bf.copy(_bt);
      c.wantSprint = d > 12;
    }
  }
  for (const cr of crates)
    if (!cr.open && hdist(cr.pos, c.pos) < 1.7 && Math.abs(cr.pos.y - c.pos.y) < 2) openCrate(cr);
  if (c.dodgeT > 0) {
    c.dodgeT -= dt;
    c.wish.addScaledVector(c.dodgeDir, 1.6);
  }
  if (c.jumpNow) {
    c.wantJump = true;
    c.jumpNow = false;
  }
  if (c.wish.lengthSq() > 1) c.wish.normalize();
  // wants to go somewhere and gets nowhere: a jump, then another way, then another place
  if (c.wish.lengthSq() < 0.25 || c.frozen > 0 || c.stun > 0 || c.state !== 'alive') c.stuckT = 0;
  else if ((c.stuckT += dt) > 0.7) {
    c.stuckT = 0;
    const m = (c.mark ??= new V3(1e9, 0, 0));
    if (hdist(m, c.pos) > 0.9) c.jam = 0;
    else {
      c.jam = (c.jam || 0) + 1;
      c.wantJump = true;
      c.strafe *= -1;
      if (c.route) c.route.t = c.route.look = c.route.i = c.route.list.length = 0;
      if (c.jam > 2) {
        c.jam = 0;
        if (c.goal && !c.target) {
          c.shun = c.goal.clone();
          c.shunT = time + 25;
        }
        c.goal = randSpot(1.5, (x, z) => hdist({ x, z }, c.pos) < 30);
        c.target = null;
        c.aiT = 2;
      }
    }
    m.copy(c.pos);
  }
  if (face) {
    const ty = Math.atan2(face.x, face.z);
    let dy = ty - c.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.yaw += dy * Math.min(1, dt * 7);
  }
}
function botThrow(c, t) {
  throwOrigin(c, _bp);
  let v = clamp(13 + c.pos.distanceTo(t.pos) * 0.5, 15, 29);
  if (c.sel === 'mega') v *= 0.9;
  _bt.copy(t.J[CH]);
  let tt = solveBallistic(_bp, _bt, v, _bd);
  if (tt > 0) {
    _bt.addScaledVector(t.vel, tt * DIFF.acc).addScaledVector(UP, -0.1);
    tt = solveBallistic(_bp, _bt, v, _bd);
  }
  if (tt < 0) {
    v = 30;
    tt = solveBallistic(_bp, _bt, v, _bd);
    if (tt < 0) return;
  }
  const err = (1 - DIFF.acc) * 0.13 + 0.012;
  _bd.x += rand(-err, err);
  _bd.y += rand(-err, err) * 0.7;
  _bd.z += rand(-err, err);
  _bd.normalize();
  throwBalloon(c, _bd, v, c.sel);
}
