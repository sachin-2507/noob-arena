/* Balloon flight, splashes, damage and abilities. */

/* ================= balloons ================= */
const bPool = [];
function getBMesh(type) {
  let m = bPool.pop();
  if (!m) {
    m = new THREE.Mesh(balloonGeo, bMats.water);
    m.castShadow = true;
    scene.add(m);
  }
  m.material = bMats[type];
  m.visible = true;
  return m;
}
function launch(owner, type, pos, vel) {
  if (!BT[type]) type = 'water';
  const b = {
    type,
    owner,
    pos: pos.clone(),
    vel: vel.clone(),
    age: 0,
    r: BT[type].r,
    bounces: BT[type].bounce || 0,
    spd0: vel.length(),
    mesh: getBMesh(type),
  };
  balloons.push(b);
  return b;
}
const _o = new V3(),
  _tv = new V3(),
  _tr = new V3();
function throwOrigin(c, out) {
  const f = c.fwd(_tv);
  return out
    .copy(c.J[CH])
    .addScaledVector(UP, 0.16)
    .addScaledVector(_tr.set(-Math.cos(c.yaw), 0, Math.sin(c.yaw)), 0.26)
    .addScaledVector(f, 0.32);
}
function throwBalloon(c, dir, speed, type) {
  if (type !== 'water') {
    if (!(c.ammo[type] > 0)) type = 'water';
    else {
      c.ammo[type]--;
      if (c.ammo[type] <= 0 && c.sel === type) {
        c.sel = 'water';
      }
    }
  }
  throwOrigin(c, _o);
  if (type === 'mega') _o.addScaledVector(dir, 0.35);
  _tv.copy(dir).multiplyScalar(speed).addScaledVector(c.vel, 0.4);
  launch(c, type, _o, _tv);
  if (NET.on) send({ t: 'th', c: c.id, o: v3(_o), v: v3(_tv), ty: type });
  if (c.isPlayer) rumble(type === 'mega' ? 0.5 : 0, 0.22, type === 'mega' ? 160 : 55);
  c.throwAnim = 0.3;
  c.charging = false;
  c.charge = 0;
  c.throwCd = c.isPlayer ? (type === 'mega' ? 0.8 : 0.3) : (0.8 + Math.random() * 0.7) * DIFF.cd;
  sfx('throw', c.pos, 0.8);
  if (c.isPlayer) renderBar();
}
function solveBallistic(from, to, v, out) {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    h = Math.hypot(dx, dz),
    dy = to.y - from.y;
  if (h < 0.1) {
    out.set(0, 1, 0);
    return 0.5;
  }
  const v2 = v * v,
    disc = v2 * v2 - G * (G * h * h + 2 * dy * v2);
  if (disc < 0) return -1;
  const a = Math.atan((v2 - Math.sqrt(disc)) / (G * h));
  out.set((dx / h) * Math.cos(a), Math.sin(a), (dz / h) * Math.cos(a));
  return h / (v * Math.cos(a));
}
const SEGS = [
  [PEL, CH, 0.25],
  [LP, LK, 0.1],
  [LK, LF, 0.09],
  [RP, RK, 0.1],
  [RK, RF, 0.09],
  [LS, LE, 0.08],
  [LE, LH, 0.07],
  [RS, RE, 0.08],
  [RE, RH, 0.07],
];
const _sa = new V3(),
  _sp = new V3();
function segDist(p, a, b) {
  _sa.subVectors(b, a);
  const t = clamp(_sp.subVectors(p, a).dot(_sa) / (_sa.lengthSq() || 1), 0, 1);
  return _sp.copy(a).addScaledVector(_sa, t).distanceTo(p);
}
function hitChar(b) {
  for (const c of chars) {
    if (!c.active || c === b.owner || (c.ko && c.ragT > 3)) continue;
    const J = c.J;
    if (b.pos.distanceToSquared(J[PEL]) > (c.shield > 0 ? 5 : 3.2)) continue;
    if (c.shield > 0 && !c.ko && b.pos.distanceTo(_sp.copy(c.J[CH]).addScaledVector(UP, -0.12)) < 1.1 + b.r)
      return { c, shield: true };
    if (b.pos.distanceTo(J[HD]) < 0.245 + b.r) return { c, head: true };
    for (const [a, e, r] of SEGS) if (segDist(b.pos, J[a], J[e]) < r + b.r) return { c, head: false };
  }
  return null;
}
const _bn = new V3(),
  _bq = new V3();
function updBalloons(dt) {
  for (let i = balloons.length - 1; i >= 0; i--) {
    const b = balloons[i];
    b.age += dt;
    let dead = false;
    const n = Math.max(1, Math.ceil((b.vel.length() * dt) / 0.14)),
      h = dt / n;
    for (let s = 0; s < n && !dead; s++) {
      b.vel.y -= G * h;
      b.pos.addScaledVector(b.vel, h);
      const hit = hitChar(b);
      if (hit) {
        burst(b, b.pos, _bn.copy(b.vel).normalize().negate(), hit);
        dead = true;
        break;
      }
      for (const ball of balls)
        if (b.pos.distanceTo(ball.pos) < ball.r + b.r) {
          ball.vel.addScaledVector(b.vel, 0.35);
          burst(b, b.pos, _bn.subVectors(b.pos, ball.pos).normalize(), null);
          dead = true;
          break;
        }
      if (dead) break;
      if (supply && supply.falling && supply.nb > 0 && b.pos.distanceTo(supply.bc) < 1.9) {
        supply.nb--;
        supply.fallV += 1.6;
        sfx('pop', b.pos, 1);
        burst(b, b.pos, _bn.set(0, -1, 0), null);
        dead = true;
        break;
      }
      for (const bx of near(b.pos.x, b.pos.z)) {
        if (bx.off) continue;
        const pen = sphereBox(b.pos, b.r, bx, _bn);
        if (pen >= 0) {
          b.pos.addScaledVector(_bn, pen + 0.001);
          if (b.bounces > 0 && b.vel.length() > 4) {
            b.vel.addScaledVector(_bn, -1.75 * b.vel.dot(_bn));
            b.vel.multiplyScalar(0.72);
            b.bounces--;
            sfx('boing', b.pos, 0.6);
          } else {
            burst(b, b.pos, _bn, null);
            dead = true;
          }
          break;
        }
      }
      if (dead) break;
      const g = terrainH(b.pos.x, b.pos.z);
      if (g < WATER_Y && b.pos.y < WATER_Y + b.r * 0.3) {
        burst(b, _bq.set(b.pos.x, WATER_Y, b.pos.z), _bn.set(0, 1, 0), null, true);
        dead = true;
        break;
      }
      if (b.pos.y - b.r < g) {
        tNormal(b.pos.x, b.pos.z, _bn);
        b.pos.y = g + b.r;
        if (b.bounces > 0 && b.vel.length() > 4) {
          b.vel.addScaledVector(_bn, -1.7 * b.vel.dot(_bn));
          b.vel.multiplyScalar(0.72);
          b.bounces--;
          sfx('boing', b.pos, 0.6);
          sprayAt(b.pos, _bn, 8, BT[b.type].w, 2.5);
        } else {
          burst(b, _bq.set(b.pos.x, g, b.pos.z), _bn, null);
          dead = true;
        }
      }
    }
    if (!dead && (b.age > 9 || Math.abs(b.pos.x) > W + 20 || Math.abs(b.pos.z) > W + 20)) dead = true;
    if (dead) {
      b.mesh.visible = false;
      bPool.push(b.mesh);
      balloons.splice(i, 1);
      continue;
    }
    const sp = b.vel.length(),
      w = Math.sin(b.age * 30) * 0.16 * Math.exp(-b.age * 2.5),
      st = 1 + Math.min(sp * 0.006, 0.14) + w;
    b.mesh.position.copy(b.pos);
    if (sp > 0.01) b.mesh.quaternion.setFromUnitVectors(UP, _bq.copy(b.vel).divideScalar(sp));
    b.mesh.scale.set(b.r / Math.sqrt(st), b.r * st, b.r / Math.sqrt(st));
  }
}
/* ================= splash & damage ================= */
const _sd = new V3(),
  _sv = new V3(),
  _cp = new V3(),
  _kv = new V3();
function burst(b, pos, n, hit, onWater) {
  const T = BT[b.type],
    big = b.type === 'mega';
  const p = _cp.copy(pos);
  const w = hit ? b.vel : null;
  sprayAt(p, n, T.drops, T.w, big ? 9 : 5.5, big ? 0.11 : 0.07, w);
  // the skin tears, the water keeps going as a sheet that breaks into threads and drops
  const k = big ? 3 : T.r / 0.17;
  sheet(p, n, k * 1.05, k * (hit ? 0.95 : 0.7), T.w, big ? 0.62 : 0.4, w);
  if (big) sheet(p, n, 1.6, 3.6, T.w, 0.7);
  mist(p, n, big ? 10 : 3, big ? 0.85 : 0.42, big ? 0.2 : 0.26, b.type === 'jelly' ? 0x9cc468 : 0xf2f6f8);
  if (b.type === 'frost') mist(p, n, 6, 0.7, 0.36, 0xe8f6fb);
  shreds(p, b.vel, T.c, T.r);
  sfx(big ? 'big' : 'splash', p, big ? 1.6 : 1);
  sfx('pop', p, 0.6);
  if (onWater) {
    ripple(p, big ? 2.5 : 1);
    if (big) ripple(p, 1.4);
    sprayAt(p, UP, big ? 60 : 20, BT.water.w, big ? 9 : 5, 0.06);
  } else if (!hit) {
    const [ink, op, rough] = MARK[b.type];
    decal(p, n, T.rad * (big ? 1.5 : 1.25) * (0.85 + Math.random() * 0.3), ink, op, big ? 24 : 15, rough);
  } else if (!hit.shield) {
    // what runs off the one it hit
    const [ink, op, rough] = MARK[b.type];
    _bq.set(p.x + b.vel.x * 0.03, groundAt(p.x, p.z, p.y), p.z + b.vel.z * 0.03);
    if (p.y - _bq.y < 2.2 && !isWater(p.x, p.z)) decal(_bq, UP, T.rad * 0.8, ink, op * 0.9, 12, rough);
  }
  if (hit) {
    const c = hit.c;
    if (hit.shield) {
      sprayAt(p, n, 20, BT.water.w, 4);
    } else {
      const dir = _sd.copy(b.vel).normalize();
      const ch = Math.min(b.spd0 / 30, 1);
      damage(
        c,
        T.dmg * (hit.head ? 1.6 : 1) * (0.7 + 0.3 * ch),
        b.owner,
        dir,
        T.push * (0.6 + 0.6 * ch),
        hit.head,
        b,
      );
      if (owned(c)) {
        if (b.type === 'jelly') c.slow = Math.max(c.slow, 3);
        if (b.type === 'frost' && !c.ko && c.state === 'alive') {
          c.frozen = 1.6;
          c.vel.set(0, c.vel.y, 0);
        }
      }
      if (c.isPlayer || camera.position.distanceTo(p) < 3) screenSplash(18);
    }
  }
  for (const c of chars) {
    if (!c.active || c === b.owner || (hit && c === hit.c)) continue;
    const d = c.J[CH].distanceTo(p);
    if (d > T.rad) continue;
    const f = 1 - d / T.rad;
    _sv.subVectors(c.J[CH], p).setY(0).normalize();
    _sv.y = 0.35;
    _sv.normalize();
    if (c.state === 'ragdoll') ragPush(c, _sv.clone().multiplyScalar(T.push * f * 1.4), p, T.rad);
    if (c.shield > 0) continue;
    damage(c, T.spl * f, b.owner, _sv, big ? T.push * f + 4 : T.push * f * 0.5, false, null);
    if (owned(c)) {
      if (b.type === 'jelly') c.slow = Math.max(c.slow, 1.5);
      if (b.type === 'frost') c.slow = Math.max(c.slow, 2);
    }
    if (c.isPlayer) screenSplash(8);
  }
  if (!hit && camera.position.distanceTo(p) < T.rad + 1.5) screenSplash(big ? 30 : 10);
  for (const ball of balls) {
    const d = ball.pos.distanceTo(p);
    if (d < T.rad * 1.5) {
      _sv.subVectors(ball.pos, p).normalize();
      ball.vel.addScaledVector(_sv, T.push * (1 - d / (T.rad * 1.5)) * 1.5);
      ball.vel.y += 2;
    }
  }
  for (const hy of hydrants)
    if (hy.t <= 0 && hy.cd <= 0 && p.distanceTo(hy.pos) < 1.6 + T.rad * 0.3) {
      hy.t = 6;
      hy.cd = 22;
      sfx('big', hy.pos, 1);
    }
  if (b.type === 'cluster')
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28;
      launch(
        b.owner,
        'mini',
        _sv.copy(p).addScaledVector(n, 0.35),
        _sd.set(Math.cos(a) * 4 + n.x * 3, 6.5, Math.sin(a) * 4 + n.z * 3),
      );
    }
  if (big) shake = Math.max(shake, camera.position.distanceTo(p) < 20 ? 0.6 : 0.2);
}
function hitFeedback(c, amt, head, src) {
  if (src !== player || c === player) return;
  rumble(0, head ? 0.55 : 0.3, head ? 110 : 70);
  hitMarker(head);
  player.score += head ? 25 : Math.round(amt * 0.4);
  floatNum(c.J[HD], Math.round(amt), head);
  if (head) banner('FACE SPLASH!', c.name);
  sfx('hit', null, 1);
}
function damage(c, amt, src, dir, push, head, b) {
  if (!c.active || c.ko || c.spawnProt > 0 || c.shield > 0 || !owned(c)) return;
  if (c.isPlayer && state === 'over') return; // the bots play on behind the results screen
  if (src && src.kind === 'bot' && c.kind === 'me') amt *= DIFF.dmg;
  amt *= 1 - c.armor;
  c.hp -= amt;
  if (src && src !== c) c.lastAttacker = src;
  if (c.state !== 'ragdoll') {
    if (head) {
      c.hVel.addScaledVector(dir, 9);
      c.hVel.y += 2.5;
      c.tVel.addScaledVector(dir, 2.5);
      c.squint = 0.7;
      if (Math.random() < 0.5) sfx('squeak', c.J[HD], 0.8);
    } else c.tVel.addScaledVector(dir, 4.5 * Math.min(1, push / 3));
    if (c.frozen <= 0) {
      c.vel.x += dir.x * push;
      c.vel.z += dir.z * push;
      if (push > 3) c.vel.y += push * 0.3;
    }
    c.stun = Math.max(c.stun, 0.15 + push * 0.02);
  }
  if (NET.on && amt > 0.3)
    send({
      t: 'dm',
      v: c.id,
      s: src ? src.id : null,
      a: Math.round(amt * 10) / 10,
      d: v3(dir),
      h: head ? 1 : 0,
    });
  if (head && src) src.faces++;
  c.jigT = time;
  if (src && src !== c && (head || amt > 15)) src.happyT = time;
  hitFeedback(c, amt, head, src);
  if (c.isPlayer) {
    rumble(Math.min(1, 0.25 + push * 0.05 + (head ? 0.3 : 0)), 0.6, head ? 240 : 150);
    $('vig').style.opacity = 0.9;
    setTimeout(() => ($('vig').style.opacity = clamp(1 - c.hp / 100, 0, 1) * 0.6), 140);
    shake = Math.max(shake, 0.12 + push * 0.02);
    if (src && src !== c) dmgDir(src.pos);
  }
  if (c.hp <= 0) ko(c, src, dir, push);
  else if (push >= 9 || (head && b && b.spd0 >= 24)) knockdown(c, dir, Math.max(push, 6), head);
}
function knockdown(c, dir, push, head) {
  const was = c.state === 'ragdoll';
  startRagdoll(c);
  for (let i = 0; i < 15; i++) {
    let w = 0.55;
    if (i === HD) w = head ? 1.9 : 1;
    else if (i === CH || i === LS || i === RS) w = head ? 1.2 : 0.9;
    else if (i >= LP) w = head ? -0.25 : 0.4;
    _kv.copy(dir).multiplyScalar(push * w);
    _kv.y += push * (head ? 0.15 : 0.35) * (i < LP ? 1 : 0.5);
    c.P[i].addScaledVector(_kv, -H);
  }
  if (!was) c.ragT = 0;
}
function ko(c, src, dir, push) {
  c.hp = 0;
  c.ko = true;
  c.deaths++;
  knockdown(c, dir, Math.max(push, 7), false);
  c.ragT = 0;
  sfx('ko', c.J[CH], 1);
  if (src && src !== c) {
    src.kos++;
    src.happyT = time;
    src.waveT = time + 0.15;
    if (owned(src) && src.onGround && src.state === 'alive') {
      src.vel.y = 4.2;
      src.onGround = false;
    }
    if (src.isPlayer) {
      src.score += 100;
      banner('SOAKED!', c.name);
    }
  }
  if (NET.on) send({ t: 'ko', v: c.id, s: src ? src.id : null });
  feed(src && src !== c ? src.name : null, c.name, c.isPlayer || (src && src.isPlayer));
  const drops = [];
  for (const t of ['jelly', 'frost', 'cluster', 'mega'])
    if (c.ammo[t] > 0)
      drops.push({
        k: 'ammo',
        t,
        n: Math.max(1, Math.ceil(c.ammo[t] / 2)),
        rar: t === 'mega' ? 3 : t === 'cluster' ? 1 : 0,
      });
  if (c.ability) drops.push({ k: 'ab', t: c.ability, rar: abRar(c.ability) });
  if (Math.random() < 0.5) drops.push({ k: 'towel', n: 30, rar: 0 });
  const its = drops.map((d) => ({
    id: newId(),
    d,
    p: v3(c.J[CH]),
    v: [r2(rand(-3, 3)), r2(rand(4, 7)), r2(rand(-3, 3))],
  }));
  its.forEach(addItem);
  if (NET.on && its.length) send({ t: 'it', it: its });
  if (c.isPlayer) {
    rumble(1, 1, 480);
    c.respawnT = 4;
    $('deadby').textContent =
      src && src !== c
        ? `${src.name} got you. They have ${src.kos} splash${src.kos === 1 ? '' : 'es'}.`
        : 'You got washed out.';
    $('dead').hidden = false;
    $('hud').hidden = true;
    $('touch').hidden = true;
  } else c.respawnT = 5;
  checkWin();
}
const abRar = (a) => (a === 'slowmo' ? 3 : ['tidal', 'whirl', 'rain'].includes(a) ? 2 : 1);
/* ================= abilities ================= */
const _ab = new V3(),
  _ar = new V3(),
  _at = new V3();
function useAbility(c, aim) {
  const a = c.ability;
  if (!a || c.abCd > 0 || c.ko || c.state !== 'alive' || c.frozen > 0) return false;
  c.abCd = AB[a].cd;
  const f = c.fwd(_ab);
  if (a === 'geyser') {
    c.vel.y = 17.5;
    c.vel.x += f.x * 7;
    c.vel.z += f.z * 7;
    c.onGround = false;
  }
  abilityFx(c, a, aim, c.pos, c.yaw);
  if (NET.on) send({ t: 'ab', c: c.id, a, aim: v3(aim), p: v3(c.pos), y: r2(c.yaw) });
  if (c.isPlayer) renderAbil();
  return true;
}
function abilityFx(c, a, aim, pos, yaw) {
  sfx('ab', pos, 1.2);
  const f = new V3(Math.sin(yaw), 0, Math.cos(yaw));
  if (a === 'geyser') {
    POWERS.geyser(pos);
    if (isWater(pos.x, pos.z)) ripple(pos, 2);
    else decal(_at.copy(pos).setY(groundAt(pos.x, pos.z, pos.y + 0.3)), UP, 4.4, MARK.water[0], 0.55, 18);
    for (const o of chars) {
      if (o === c || !o.active) continue;
      const d = o.pos.distanceTo(pos);
      if (d < 3.8) {
        _ar.subVectors(o.pos, pos).setY(0).normalize();
        _ar.y = 0.6;
        damage(o, 12, c, _ar.normalize(), 9, false, null);
      }
    }
  } else if (a === 'shield') {
    c.shield = 5;
  } else if (a === 'tidal') {
    waves.push({
      pos: pos.clone().addScaledVector(f, 1.2),
      dir: f,
      t: 0,
      owner: c,
      hit: new Set(),
      m: POWERS.wave(),
    });
    sfx('wave', pos, 1.4);
  } else if (a === 'whirl') {
    const p = aim.clone();
    p.y = groundAt(p.x, p.z, p.y + 1);
    if (isWater(p.x, p.z)) p.y = Math.max(p.y, WATER_Y);
    vortices.push({ pos: p, t: 0, owner: c, m: POWERS.whirl(p), acc: 0 });
  } else if (a === 'rain') {
    const p = aim.clone();
    p.y = groundAt(p.x, p.z, p.y + 1);
    clouds.push({ pos: p, t: 0, owner: c, acc: 0 });
    POWERS.cloud(p, 5.6);
    if (!isWater(p.x, p.z)) decal(_at.copy(p), UP, 11, MARK.water[0], 0.5, 22);
  } else if (a === 'slowmo') {
    slowOwner = c;
    slowT = 4.5;
    banner('HYDRO TIME', c.isPlayer ? 'The world slows down' : `${c.name} slowed the world`);
  }
}
function updAbilities(dt) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.t += dt;
    w.pos.addScaledVector(w.dir, 17 * dt);
    w.pos.y = terrainH(w.pos.x, w.pos.z);
    const k = w.t;
    const width = 3 + w.t * 9,
      ht = Math.max(0.1, 2.8 * (1 - k * k));
    w.m.position.copy(w.pos);
    w.m.rotation.y = Math.atan2(w.dir.x, w.dir.z);
    const U = w.m.material.uniforms;
    U.uT.value = w.t;
    U.uW.value = width / 2;
    U.uH.value = ht;
    U.uFade.value = Math.min(1, w.t * 9, (1 - w.t) * 5);
    // the ground stays wet where it has been
    if ((w.wet = (w.wet || 0) - dt) <= 0 && !isWater(w.pos.x, w.pos.z)) {
      w.wet = 0.16;
      decal(w.pos, UP, width * 0.95, MARK.water[0], 0.5, 20);
    }
    _ar.set(-w.dir.z, 0, w.dir.x);
    for (let j = 0; j < (LOWFX ? 8 : 14); j++) {
      const s = rand(-0.5, 0.5) * width * 0.9;
      drop(
        w.pos.x + _ar.x * s,
        w.pos.y + ht * rand(0.6, 1),
        w.pos.z + _ar.z * s,
        w.dir.x * rand(10, 16) + rand(-1, 1),
        rand(1, 5),
        w.dir.z * rand(10, 16) + rand(-1, 1),
        rand(0.03, 0.1),
        BT.water.w,
        rand(0.5, 1),
      );
      if (j < (LOWFX ? 1 : 3))
        puff(w.pos.x + _ar.x * s, w.pos.y + ht * rand(0.3, 1), w.pos.z + _ar.z * s, {
          vx: w.dir.x * 11,
          vy: rand(0.5, 2),
          vz: w.dir.z * 11,
          size: rand(0.3, 0.6),
          grow: 1.2,
          life: rand(0.35, 0.7),
          a: 0.34,
          drag: 1.4,
        });
    }
    for (const c of chars) {
      if (c === w.owner || !c.active || w.hit.has(c)) continue;
      _at.subVectors(c.J[CH], w.pos);
      const along = _at.dot(w.dir),
        side = Math.abs(_at.x * _ar.x + _at.z * _ar.z);
      if (along > -1.8 && along < 1.4 && side < width / 2 && Math.abs(c.pos.y - w.pos.y) < 3.5) {
        w.hit.add(c);
        _at.copy(w.dir);
        _at.y = 0.3;
        if (c.state === 'ragdoll') ragPush(c, _at.clone().multiplyScalar(14));
        damage(c, 26, w.owner, _at.normalize(), 13, false, null);
      }
    }
    for (const b of balls)
      if (b.pos.distanceTo(w.pos) < width / 2) b.vel.addScaledVector(w.dir, 20 * dt).y += 8 * dt;
    if (w.t > 1) {
      POWERS.rest(w.m);
      waves.splice(i, 1);
    }
  }
  for (let i = vortices.length - 1; i >= 0; i--) {
    const v = vortices[i];
    v.t += dt;
    const fade = Math.min(1, v.t * 3, (4.6 - v.t) * 2);
    const U = v.m.material.uniforms;
    U.uT.value = v.t;
    U.uW.value = Math.max(0.05, fade);
    U.uFade.value = clamp(fade * 1.4, 0, 1);
    for (let j = 0; j < (LOWFX ? 6 : 10); j++) {
      const a = rand(0, 6.28),
        r = rand(0.6, 6) * fade;
      drop(
        v.pos.x + Math.cos(a) * r,
        v.pos.y + rand(0, 3) * (1 - r / 7),
        v.pos.z + Math.sin(a) * r,
        -Math.sin(a) * 12 + -Math.cos(a) * 3,
        rand(1, 5),
        Math.cos(a) * 12 - Math.sin(a) * 3,
        rand(0.03, 0.08),
        BT.water.w,
        0.5,
      );
      if (j === 0 && Math.random() < (LOWFX ? 0.25 : 0.6))
        puff(v.pos.x + Math.cos(a) * r * 0.5, v.pos.y + rand(0.2, 3), v.pos.z + Math.sin(a) * r * 0.5, {
          vx: -Math.sin(a) * 6,
          vy: rand(0.5, 2),
          vz: Math.cos(a) * 6,
          size: 0.4,
          grow: 0.9,
          life: 0.6,
          a: 0.22,
        });
    }
    v.acc += dt;
    const tick = v.acc > 0.5;
    if (tick) v.acc = 0;
    for (const c of chars) {
      if (c === v.owner || !c.active || !owned(c)) continue;
      _at.subVectors(v.pos, c.J[PEL]);
      _at.y = 0;
      const d = _at.length();
      if (d > 7.5 || d < 0.01) continue;
      _at.divideScalar(d);
      _ar.set(-_at.z, 0, _at.x);
      if (c.state === 'ragdoll') {
        _ab.copy(_at).multiplyScalar(9).addScaledVector(_ar, 16);
        _ab.y = d < 3 ? 13 : 3;
        ragPush(c, _ab.multiplyScalar(dt));
      } else {
        c.vel.addScaledVector(_at, 16 * dt).addScaledVector(_ar, 12 * dt);
        if (d < 3.2 && c.shield <= 0 && c.spawnProt <= 0) knockdown(c, _ab.copy(_ar), 6, false);
      }
      if (tick) damage(c, 6, v.owner, _at, 0, false, null);
    }
    if (v.t > 4.6) {
      if (!isWater(v.pos.x, v.pos.z)) decal(v.pos, UP, 9, MARK.water[0], 0.5, 22);
      POWERS.rest(v.m);
      vortices.splice(i, 1);
    }
  }
  for (let i = clouds.length - 1; i >= 0; i--) {
    const cl = clouds[i];
    cl.t += dt;
    if (cl.t > 0.4 && cl.t < 5.2)
      for (let j = 0; j < (LOWFX ? 9 : 16); j++) {
        const a = rand(0, 6.28),
          r = Math.sqrt(Math.random()) * 5;
        drop(
          cl.pos.x + Math.cos(a) * r,
          cl.pos.y + 10,
          cl.pos.z + Math.sin(a) * r,
          0,
          -22,
          0,
          0.04,
          BT.water.w,
          1,
        );
        if (j % 4 === 0) {
          // each drop that lands throws up a few small ones
          const [x, z] = [cl.pos.x + Math.sin(a) * r, cl.pos.z + Math.cos(a) * r];
          const y = Math.max(groundAt(x, z, cl.pos.y + 3), isWater(x, z) ? WATER_Y : -9);
          for (let n = 0; n < 2; n++)
            drop(x, y + 0.04, z, rand(-1, 1), rand(1, 2.4), rand(-1, 1), 0.018, BT.water.w, 0.4);
          if (isWater(x, z) && Math.random() < 0.3) ripple(_at.set(x, 0, z), 0.3);
        }
      }
    cl.acc += dt;
    if (cl.acc > 0.4 && cl.t > 0.6) {
      cl.acc = 0;
      for (const c of chars) {
        if (c === cl.owner || !c.active || !owned(c)) continue;
        if (hdist(c.pos, cl.pos) < 5.5) {
          c.slow = Math.max(c.slow, 1);
          damage(c, 5, cl.owner, _at.set(0, -1, 0), 0, false, null);
          if (c.isPlayer) screenSplash(5);
        }
      }
    }
    if (cl.t > 5.6) clouds.splice(i, 1);
  }
}
