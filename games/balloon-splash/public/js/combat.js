/* Balloon flight, splashes, damage and abilities. */

/* ================= balloons ================= */
const bPool = [];
function getBMesh(type) {
  let m = bPool.pop();
  if (!m) {
    m = new THREE.Mesh(bGeo, bMats.water);
    m.castShadow = true;
    const k = new THREE.Mesh(knotGeo, bMats.water);
    k.position.y = -1.05;
    k.rotation.x = Math.PI;
    m.add(k);
    scene.add(m);
  }
  m.material = bMats[type];
  m.children[0].material = bMats[type];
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
    if (c.shield > 0 && !c.ko && b.pos.distanceTo(c.bub.position) < 1.1 + b.r) return { c, shield: true };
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
        sprayAt(b.pos, UP, 20, 0xffffff, 4);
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
          sprayAt(b.pos, _bn, 8, BT[b.type].c, 2.5);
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
  sprayAt(p, n, T.drops, T.c, big ? 9 : 5.5, big ? 0.09 : 0.06, hit ? b.vel : null);
  if (b.type === 'frost') sprayAt(p, n, 14, 0xffffff, 4, 0.05);
  sfx(big ? 'big' : 'splash', p, big ? 1.6 : 1);
  sfx('pop', p, 0.6);
  if (onWater) {
    ripple(p, big ? 2.5 : 1);
    if (big) ripple(p, 1.4);
    sprayAt(p, UP, big ? 60 : 20, 0xcfeeff, big ? 9 : 5, 0.06);
  } else if (!hit)
    decal(
      p,
      n,
      T.rad * (big ? 1.3 : 1.1) * (0.85 + Math.random() * 0.3),
      DECALC[b.type],
      b.type === 'water' ? 0.55 : 0.8,
    );
  if (hit) {
    const c = hit.c;
    if (hit.shield) {
      sprayAt(p, n, 20, 0xffffff, 4);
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
const waterMat = new THREE.MeshPhysicalMaterial({
  color: 0x2a8fd6,
  roughness: 0.05,
  transparent: true,
  opacity: 0.62,
  clearcoat: 1,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const foamMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.6,
  transparent: true,
  opacity: 0.85,
});
const waveGeo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true, -Math.PI * 0.3, Math.PI * 0.6),
  foamGeo = new THREE.TorusGeometry(1, 0.06, 6, 28, Math.PI * 0.6);
const vortGeo = new THREE.CylinderGeometry(6, 0.5, 3.6, 36, 4, true);
const cloudMat = new THREE.MeshStandardMaterial({ color: 0x6c7488, roughness: 1 });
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
    for (let i = 0; i < 110; i++)
      drop(
        pos.x + rand(-0.5, 0.5),
        pos.y + 0.1,
        pos.z + rand(-0.5, 0.5),
        rand(-2.5, 2.5),
        rand(8, 19),
        rand(-2.5, 2.5),
        rand(0.05, 0.11),
        0x8fdcff,
        rand(1, 2),
      );
    decal(_at.copy(pos), UP, 4, 0x16324a, 0.55);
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
    const g = new THREE.Group();
    const w = new THREE.Mesh(waveGeo, waterMat);
    const fm = new THREE.Mesh(foamGeo, foamMat);
    fm.rotation.set(Math.PI / 2, 0, Math.PI * 0.2);
    fm.position.y = 0.5;
    g.add(w, fm);
    scene.add(g);
    waves.push({ pos: pos.clone().addScaledVector(f, 1.2), dir: f, t: 0, owner: c, hit: new Set(), m: g });
    sfx('wave', pos, 1.4);
  } else if (a === 'whirl') {
    const m = new THREE.Mesh(vortGeo, waterMat);
    scene.add(m);
    const p = aim.clone();
    p.y = groundAt(p.x, p.z, p.y + 1);
    vortices.push({ pos: p, t: 0, owner: c, m, acc: 0 });
  } else if (a === 'rain') {
    const g = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(bGeo, cloudMat);
      const r = rand(1.6, 2.6);
      s.scale.set(r * 1.3, r * 0.7, r);
      s.position.set(rand(-3, 3), rand(-0.4, 0.6), rand(-3, 3));
      s.castShadow = true;
      g.add(s);
    }
    const p = aim.clone();
    p.y = groundAt(p.x, p.z, p.y + 1);
    g.position.set(p.x, p.y + 11, p.z);
    scene.add(g);
    clouds.push({ pos: p, t: 0, owner: c, m: g, acc: 0 });
    decal(_at.copy(p), UP, 11, 0x16324a, 0.6, 10);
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
    w.m.position
      .copy(w.pos)
      .addScaledVector(UP, -0.2)
      .addScaledVector(w.dir, -width * 0.55);
    w.m.scale.set(width * 0.95, ht, width * 0.95);
    w.m.rotation.y = Math.atan2(w.dir.x, w.dir.z);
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
        rand(0.05, 0.1),
        0xe6f6ff,
        rand(0.5, 1),
      );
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
      scene.remove(w.m);
      waves.splice(i, 1);
    }
  }
  for (let i = vortices.length - 1; i >= 0; i--) {
    const v = vortices[i];
    v.t += dt;
    const fade = Math.min(1, v.t * 3, (4.6 - v.t) * 2);
    v.m.position.copy(v.pos).addScaledVector(UP, 1.7);
    v.m.rotation.y += dt * 6;
    v.m.scale.setScalar(Math.max(0.05, fade));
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
        rand(0.04, 0.09),
        0x7fe8d6,
        0.5,
      );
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
      scene.remove(v.m);
      vortices.splice(i, 1);
    }
  }
  for (let i = clouds.length - 1; i >= 0; i--) {
    const cl = clouds[i];
    cl.t += dt;
    cl.m.position.y = cl.pos.y + 11 + Math.sin(cl.t * 2) * 0.3;
    cl.m.scale.setScalar(Math.min(1, cl.t * 2, (5.6 - cl.t) * 2) + 0.01);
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
          0.045,
          0xa8d8ff,
          1,
        );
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
    if (cl.t > 5.6) {
      scene.remove(cl.m);
      clouds.splice(i, 1);
    }
  }
}
