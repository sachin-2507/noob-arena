/* Vexx's robots: Scrapbots, Zappers, Shieldbots and the Junk Titan, plus their bolts and the pickups they drop. */

const SCRAP = ['#d9792f', '#2e2a3a', '#b8b3c6', '#8a6f9e', '#ffcc33'];

const MARKER_GEO = new THREE.CircleGeometry(0.9, 20).rotateX(-Math.PI / 2);
function removeMarker(b) {
  if (!b.marker) return;
  scene.remove(b.marker);
  b.marker.material.dispose();
  b.marker = null;
}
/** A slam warning ring on the floor: its shapes and materials are its own. */
// the boss's missile targets: one ring and one disc shape and one fill material for all of them (each salvo
// built and threw away six shapes and twelve materials); each ring keeps its own material, as it blinks on its
// own beat
const TARGET_RING = new THREE.RingGeometry(2.2, 2.6, 32).rotateX(-Math.PI / 2),
  TARGET_DISC = new THREE.CircleGeometry(2.6, 32).rotateX(-Math.PI / 2),
  TARGET_FILL_M = new THREE.MeshBasicMaterial({
    color: '#ff3a3a',
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
function freeTarget(q) {
  scene.remove(q.m, q.fill);
  q.m.material.dispose();
}
function spawnBot(type) {
  const t = BOTS[type],
    rig = gfxBatchRig(makeBot(type));
  const p = spawnSpot(P.pos);
  const b = {
    type,
    t,
    rig,
    pos: p.clone().setY(14),
    vel: new V3(0, -4, 0),
    yaw: Math.atan2(P.pos.x - p.x, P.pos.z - p.z),
    hp: t.hp,
    radius: t.radius,
    state: 'drop',
    st: 0,
    cd: rand(0.5, 1.5),
    stun: 0,
    flash: 0,
    shieldUp: !!t.shield,
    token: false,
    strafe: Math.random() < 0.5 ? 1 : -1,
    ph: rand(0, 6),
  };
  rig.root.position.copy(b.pos);
  scene.add(rig.root);
  // a shadow marker shows where it will land
  b.marker = new THREE.Mesh(
    MARKER_GEO, // one shape for every marker; each keeps its own material because it fades on its own
    new THREE.MeshBasicMaterial({ color: '#ff3a3a', transparent: true, opacity: 0.35, depthWrite: false }),
  );
  b.marker.position.set(p.x, 0.05, p.z);
  scene.add(b.marker);
  game.bots.push(b);
  return b;
}

// Damage a robot (or the boss). Returns true if it counted (not blocked).
function hitEnemy(e, dmg, from, kb = 4, lift = 0, kind = 'melee') {
  if (e.state === 'dead' || e.state === 'drop' || e.state === 'intro') return false;
  if (e.isBoss) return hitBoss(e, dmg, kind);
  const hx = from.x - e.pos.x,
    hz = from.z - e.pos.z;
  if (shieldBlocks(e, P.form, hx, hz, kind)) {
    SFX.block();
    sparks(
      e.pos.clone().add(new V3(Math.sin(e.yaw), 1.2, Math.cos(e.yaw))),
      ['#cfe3ff', '#ffffff', '#2a8cff'],
      10,
      6,
    );
    pop(e.pos.clone().setY(2.6), 'BLOCKED', 'blk');
    if (!game.shieldTip) {
      game.shieldTip = true;
      toast(
        P.unlocked.includes('boulderback')
          ? 'Shield! Hit it from behind, or become Boulderback to smash it.'
          : 'Shield! Hit it from behind.',
      );
    }
    e.vel.x -= (hx / (Math.hypot(hx, hz) || 1)) * 2;
    e.vel.z -= (hz / (Math.hypot(hx, hz) || 1)) * 2;
    return false;
  }
  if (e.shieldUp && FORMS[P.form].breaksShields) breakShield(e);
  game.combo++;
  game.comboT = 2.2;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const d = hitDamage(dmg, { combo: game.combo });
  e.hp -= d;
  e.flash = 0.12;
  pop(e.pos.clone().setY(2.2), d, d >= 25 ? 'big' : '');
  sfxAt(e.pos, SFX.clank);
  const l = Math.hypot(hx, hz) || 1;
  e.vel.x = (-hx / l) * kb;
  e.vel.z = (-hz / l) * kb;
  if (lift > 0) {
    e.vel.y = lift;
    e.state = 'air';
    e.st = 0;
  } else if (e.state !== 'air') {
    e.state = 'stagger';
    e.st = 0;
  }
  if (e.token) releaseToken(e);
  if (e.hp <= 0) killBot(e);
  hudCombo();
  return true;
}
function breakShield(e) {
  e.shieldUp = false;
  if (e.rig.shield) {
    const p = new V3();
    e.rig.shield.getWorldPosition(p);
    e.rig.root.remove(e.rig.shield);
    scrap(p, ['#cfe3ff', '#2a8cff', '#ffffff'], 12);
  }
  pop(e.pos.clone().setY(3), 'SHIELD BROKEN!', 'big');
  sfxAt(e.pos, SFX.boom);
}
function killBot(e) {
  e.state = 'dead';
  e.st = 0;
  game.kos++;
  game.score += e.t.score;
  const c = e.pos.clone().setY(1);
  scrap(c, SCRAP, 14);
  sparks(c, ['#ffcc33', '#ff7a1a', '#ffffff'], 16, 8);
  flash(c, '#ffd27a', 1.8, 0.22);
  sfxAt(c, SFX.boom);
  freeRig(e.rig.root);
  const r = Math.random();
  if (r < 0.3) dropPickup(c, 'energy');
  else if (r < 0.48) dropPickup(c, 'hp');
}

/* ---------- attack tokens: only two robots swing at you at once ---------- */
function takeToken(e) {
  if (e.token) return true;
  const n = game.bots.filter((b) => b.token).length;
  if (n >= 2) return false;
  e.token = true;
  return true;
}
function releaseToken(e) {
  e.token = false;
}

function updateBots(dt) {
  for (let i = game.bots.length - 1; i >= 0; i--) {
    const b = game.bots[i];
    b.st += dt;
    b.flash = Math.max(0, b.flash - dt);
    if (b.state === 'dead') {
      if (b.st > 0.1) {
        game.bots.splice(i, 1);
        removeMarker(b);
      }
      continue;
    }
    updateBot(b, dt);
  }
  // keep robots from standing inside each other
  const B = game.bots;
  for (let i = 0; i < B.length; i++)
    for (let j = i + 1; j < B.length; j++) {
      const a = B[i],
        c = B[j];
      if (a.state === 'drop' || c.state === 'drop') continue;
      const dx = c.pos.x - a.pos.x,
        dz = c.pos.z - a.pos.z,
        d = Math.hypot(dx, dz),
        m = a.radius + c.radius;
      if (d < m && d > 1e-4) {
        const push = (m - d) / 2;
        a.pos.x -= (dx / d) * push;
        a.pos.z -= (dz / d) * push;
        c.pos.x += (dx / d) * push;
        c.pos.z += (dz / d) * push;
      }
    }
}

function updateBot(b, dt) {
  const t = b.t,
    r = b.rig,
    toP = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z),
    dist = hdist(b.pos, P.pos) - b.radius - def().radius;
  let wantX = 0,
    wantZ = 0,
    spd = t.spd,
    face = toP,
    turn = b.type === 'shield' ? 3 : 8;
  if (b.stun > 0) b.stun -= dt;
  switch (b.state) {
    case 'drop':
      b.vel.y -= GRAV * 1.2 * dt;
      b.pos.y += b.vel.y * dt;
      b.marker.material.opacity = 0.2 + (1 - b.pos.y / 14) * 0.5;
      if (b.pos.y <= 0) {
        b.pos.y = 0;
        removeMarker(b);
        b.state = 'chase';
        b.st = 0;
        ring(b.pos, '#ffffff', 2.2, 0.3);
        sparks(b.pos.clone().setY(0.2), ['#d6d0e0', '#ffffff'], 8, 4);
        dust(b.pos, 6, 0.8);
        SFX.hit(false);
        if (dist < 1) hurtPlayer(6, b.pos, 6);
      }
      spd = 0;
      break;
    case 'air':
      b.vel.y -= GRAV * dt;
      if (b.pos.y <= 0 && b.vel.y < 0 && b.st > 0.1) {
        b.state = 'getup';
        b.st = 0;
        b.pos.y = 0;
        b.vel.y = 0;
        sparks(b.pos.clone().setY(0.2), ['#d6d0e0'], 5, 3);
        dust(b.pos, 4, 0.7);
      }
      spd = 0;
      turn = 0;
      break;
    case 'getup':
    case 'stagger':
      spd = 0;
      turn = 0;
      if (b.st > (b.state === 'getup' ? 0.6 : 0.3)) {
        b.state = 'chase';
        b.st = 0;
      }
      break;
    case 'chase': {
      if (b.stun > 0) {
        spd = 0;
        break;
      }
      b.cd -= dt;
      if (b.type === 'zapper') {
        // keep at a distance and shoot
        const want = dist < 7 ? -1 : dist > 12 ? 1 : 0;
        wantX = Math.sin(toP) * want + Math.cos(toP) * b.strafe * 0.6;
        wantZ = Math.cos(toP) * want - Math.sin(toP) * b.strafe * 0.6;
        if (b.cd <= 0 && dist < t.range + 4) {
          b.state = 'windup';
          b.st = 0;
        }
      } else if (dist > t.range + 0.2 || !takeToken(b)) {
        // walk in, or circle around while waiting for a turn to attack
        const circling = dist < 7 && !b.token;
        if (circling) {
          // spread out around the player: each waiting robot takes its own spot on a ring,
          // the first ones going for the player's sides and back
          const waiting = game.bots.filter((o) => o.state === 'chase' && !o.token && o.type !== 'zapper');
          const idx = Math.max(0, waiting.indexOf(b)),
            n = waiting.length;
          const slot = P.yaw + Math.PI + (idx - (n - 1) / 2) * ((Math.PI * 2) / Math.max(3, n + 1));
          b.slotAng = b.slotAng === undefined ? slot : turnTo(b.slotAng, slot, 1 - Math.exp(-1.5 * dt));
          const tx = P.pos.x + Math.sin(b.slotAng) * 4.3 - b.pos.x,
            tz = P.pos.z + Math.cos(b.slotAng) * 4.3 - b.pos.z,
            tl = Math.hypot(tx, tz);
          if (tl > 0.6) {
            wantX = tx / tl;
            wantZ = tz / tl;
            // step around the player rather than through them
            if (dist < 2.5) {
              wantX += Math.cos(toP) * b.strafe;
              wantZ -= Math.sin(toP) * b.strafe;
            }
          } else {
            // in position: shuffle side to side, ready to pounce
            wantX = Math.cos(toP) * b.strafe * 0.3;
            wantZ = -Math.sin(toP) * b.strafe * 0.3;
          }
          spd *= 0.7;
        } else {
          wantX = Math.sin(toP);
          wantZ = Math.cos(toP);
        }
      } else if (b.cd <= 0) {
        b.state = 'windup';
        b.st = 0;
      }
      if (Math.random() < dt * 0.3) b.strafe *= -1;
      break;
    }
    case 'windup': {
      spd = 0;
      const T = b.type === 'zapper' ? 0.8 : b.type === 'shield' ? 0.7 : 0.55;
      if (b.st > T) {
        b.state = 'strike';
        b.st = 0;
        if (b.type === 'zapper') shootBolt(b);
        else {
          b.vel.x = Math.sin(b.yaw) * 6;
          b.vel.z = Math.cos(b.yaw) * 6;
          sfxAt(b.pos, SFX.swing);
        }
      }
      if (b.type !== 'zapper') turn = 4;
      break;
    }
    case 'strike':
      spd = 0;
      turn = 0;
      if (b.type !== 'zapper' && b.st < 0.12) {
        const inFront = Math.abs(angDiff(b.yaw, toP)) < 1;
        if (dist < t.range && inFront && !b.hitP) {
          b.hitP = true;
          if (hurtPlayer(t.dmg, b.pos, b.type === 'shield' ? 10 : 7))
            sparks(P.pos.clone().setY(1.2), ['#ffffff', '#ffcc33'], 8, 5);
        }
      }
      if (b.st > 0.5) {
        b.state = 'chase';
        b.st = 0;
        b.hitP = false;
        b.cd = b.type === 'zapper' ? rand(1.8, 2.8) : rand(0.9, 1.6);
        releaseToken(b);
      }
      break;
  }
  // blocked by a crate, a bench or a lamp: walk round it for a moment (one side, then the other)
  if (b.detour > 0) {
    b.detour -= dt;
    if (b.state === 'chase') {
      const l = Math.max(0.7, Math.hypot(wantX, wantZ)),
        an = Math.atan2(wantX, wantZ) + b.side * 1.9;
      wantX = Math.sin(an) * l;
      wantZ = Math.cos(an) * l;
    }
  }
  if (b.state === 'air' || b.state === 'stagger' || b.state === 'getup' || b.state === 'strike') {
    const k = Math.exp(-(b.pos.y > 0 ? 0.8 : 6) * dt);
    b.vel.x *= k;
    b.vel.z *= k;
  } else if (b.state !== 'drop') {
    const a = 1 - Math.exp(-10 * dt);
    b.vel.x += (wantX * spd - b.vel.x) * a;
    b.vel.z += (wantZ * spd - b.vel.z) * a;
  }
  if (b.state !== 'drop') {
    const x0 = b.pos.x,
      z0 = b.pos.z;
    b.pos.x += b.vel.x * dt;
    b.pos.z += b.vel.z * dt;
    if (b.state === 'air') b.pos.y = Math.max(0, b.pos.y + b.vel.y * dt);
    collideWorld(b.pos, b.radius);
    if (b.state === 'chase') {
      const want = Math.hypot(b.vel.x, b.vel.z) * dt,
        got = Math.hypot(b.pos.x - x0, b.pos.z - z0);
      b.blocked =
        want > dt && got < want * 0.4 ? (b.blocked || 0) + dt : Math.max(0, (b.blocked || 0) - dt * 2);
      if (b.blocked > 0.35) {
        b.blocked = 0;
        b.detour = rand(0.7, 1.1);
        b.side = b.side ? -b.side : Math.random() < 0.5 ? 1 : -1;
      }
    }
    // push the player out of the way a little
    const dx = P.pos.x - b.pos.x,
      dz = P.pos.z - b.pos.z,
      d = Math.hypot(dx, dz),
      m = b.radius + def().radius;
    if (d < m && d > 1e-4 && P.state !== 'roll') {
      b.pos.x -= (dx / d) * (m - d);
      b.pos.z -= (dz / d) * (m - d);
    }
  }
  if (turn) b.yaw = turnTo(b.yaw, face, 1 - Math.exp(-turn * dt));

  animateBot(b, dt);
}

/* ---------- Zapper bolts ---------- */
const boltGeo = new THREE.SphereGeometry(0.28, 12, 8);
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7ff6ff').multiplyScalar(2.5) });
function shootBolt(b, from, dir, speed = 15, dmg) {
  const p = from || b.pos.clone().add(new V3(Math.sin(b.yaw) * 0.9, 1.1, Math.cos(b.yaw) * 0.9));
  let v;
  if (dir) v = dir.clone().multiplyScalar(speed);
  else {
    // aim at where the player will be
    const lead = P.pos
      .clone()
      .addScaledVector(P.vel, Math.min(0.6, hdist(p, P.pos) / speed) * 0.6)
      .setY(P.pos.y + 1);
    v = lead.sub(p).normalize().multiplyScalar(speed);
  }
  const m = new THREE.Mesh(boltGeo, boltMat);
  m.position.copy(p);
  scene.add(m);
  game.shots.push({ m, v, life: 3, dmg: dmg || (b ? b.t.dmg : 10) });
  sfxAt(p, SFX.laser);
}
function updateShots(dt) {
  for (let i = game.shots.length - 1; i >= 0; i--) {
    const s = game.shots[i];
    s.life -= dt;
    s.m.position.addScaledVector(s.v, dt);
    const p = s.m.position;
    if (Math.random() < 0.5) sparks(p, ['#7ff6ff'], 1, 1, 0.08, 0.25);
    const c = P.pos.clone().setY(P.pos.y + def().height * 0.5);
    let gone = s.life <= 0 || p.y < 0 || Math.abs(p.x) > ARENA + 4 || Math.abs(p.z) > ARENA + 4;
    if (!gone && p.distanceTo(c) < def().radius + 0.45) {
      hurtPlayer(s.dmg, p, 5);
      gone = true;
    }
    if (gone) {
      sparks(p, ['#7ff6ff', '#ffffff'], 8, 4);
      scene.remove(s.m);
      game.shots.splice(i, 1);
    }
  }
}

/* ---------- pickups ---------- */
const orbGeo = new THREE.OctahedronGeometry(0.35, 0);
const orbMat = {
  hp: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff4d7d', emissiveIntensity: 2 }),
  energy: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#3cf0ff', emissiveIntensity: 2 }),
};
function dropPickup(p, kind) {
  const m = new THREE.Mesh(orbGeo, orbMat[kind]);
  m.position.copy(p).setY(1);
  scene.add(m);
  game.pickups.push({ m, kind, vel: new V3(rand(-3, 3), 7, rand(-3, 3)), t: 0 });
}
function updatePickups(dt) {
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const o = game.pickups[i],
      p = o.m.position;
    o.t += dt;
    const c = P.pos.clone().setY(P.pos.y + 1),
      d = p.distanceTo(c);
    if (o.t > 0.5 && d < 5) {
      // pulled towards the player
      const dir = c.clone().sub(p).normalize();
      o.vel.lerp(dir.multiplyScalar(16), 1 - Math.exp(-6 * dt));
    } else {
      o.vel.y -= GRAV * dt;
      o.vel.x *= Math.exp(-2 * dt);
      o.vel.z *= Math.exp(-2 * dt);
    }
    p.addScaledVector(o.vel, dt);
    if (p.y < 0.7 && o.vel.y < 0) {
      p.y = 0.7;
      o.vel.y = 0;
    }
    o.m.rotation.y += dt * 3;
    o.m.position.y += Math.sin(o.t * 4) * 0.005;
    if (o.t > 0.5 && d < 1.3) {
      collect(o);
      scene.remove(o.m);
      game.pickups.splice(i, 1);
    } else if (o.t > 18) {
      scene.remove(o.m);
      game.pickups.splice(i, 1);
    }
  }
}
function collect(o) {
  SFX.pickup();
  sparks(P.pos.clone().setY(1.2), [o.kind === 'hp' ? '#ff4d7d' : '#3cf0ff', '#ffffff'], 10, 4);
  if (o.kind === 'hp') {
    if (transformed()) P.formHp = Math.min(def().hp, P.formHp + 30);
    else P.kiroHp = Math.min(FORMS.kiro.hp, P.kiroHp + 25);
    pop(P.pos.clone().setY(2.4), '+HP', 'heal');
  } else {
    if (transformed()) {
      P.formTime = Math.min(FORM_TIME, P.formTime + 4);
      pop(P.pos.clone().setY(2.4), '+4s', 'energy');
    } else if (P.recharge > 0) {
      P.recharge = Math.max(0.01, P.recharge - 3);
      pop(P.pos.clone().setY(2.4), 'CHARGE', 'energy');
    } else pop(P.pos.clone().setY(2.4), '+50', 'energy');
    game.score += 50;
  }
  hudHealth();
}

/* ================= the Junk Titan ================= */
function spawnBoss() {
  const rig = gfxBatchRig(makeTitan());
  scene.add(rig.root);
  const b = {
    isBoss: true,
    rig,
    pos: new V3(0, 30, -22),
    yaw: 0,
    hp: BOSS.hp,
    max: BOSS.hp,
    radius: BOSS.radius,
    state: 'intro',
    st: 0,
    alive: true,
    flash: 0,
    next: 0,
    count: 0,
    phase: 1,
    ph: 0,
    waves: [],
    targets: [],
  };
  game.boss = b;
  return b;
}
function hitBoss(b, dmg, kind) {
  const open = b.state === 'kneel';
  game.combo++;
  game.comboT = 2.2;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const d = hitDamage(dmg, { coreOpen: open, combo: game.combo });
  b.hp -= d;
  b.flash = 0.1;
  pop(b.pos.clone().setY(open ? 4.6 : 6), open ? d + '!' : d, open || d >= 25 ? 'big' : '');
  sfxAt(b.pos, SFX.clank);
  if (open)
    sparks(
      b.pos.clone().add(new V3(Math.sin(b.yaw) * 1.2, 3.5, Math.cos(b.yaw) * 1.2)),
      ['#3cf0ff', '#ffffff'],
      6,
      5,
    );
  if (b.phase === 1 && b.hp < b.max / 2) {
    b.phase = 2;
    b.state = 'roar';
    b.st = 0;
    for (let i = 0; i < 4; i++) later(0.6 + i * 0.4, () => b.alive && spawnBot(i % 2 ? 'zapper' : 'grunt'));
    banner('JUNK TITAN IS ANGRY!', 'It called for help!', 'boss', 1.8);
    SFX.roar();
  }
  if (b.hp <= 0) killBoss(b);
  hudCombo();
  hudBoss();
  return true;
}
function killBoss(b) {
  b.hp = 0;
  b.alive = false;
  b.state = 'dying';
  b.st = 0;
  game.score += BOSS.score;
  game.kos++;
  SFX.roar();
}
function bossMove(b, dt, spd) {
  const toP = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
  b.yaw = turnTo(b.yaw, toP, 1 - Math.exp(-1.6 * dt));
  if (spd) {
    b.pos.x += Math.sin(b.yaw) * spd * dt;
    b.pos.z += Math.cos(b.yaw) * spd * dt;
    collideWorld(b.pos, b.radius, true);
    b.ph += dt * spd * 1.4;
  }
}
function updateBoss(dt) {
  const b = game.boss;
  if (!b) return;
  const r = b.rig,
    fast = b.phase === 2 ? 1.3 : 1;
  b.st += dt * (b.state === 'kneel' || b.state === 'intro' || b.state === 'dying' ? 1 : fast);
  b.flash = Math.max(0, b.flash - dt);
  const dist = hdist(b.pos, P.pos);
  let legL = 0,
    legR = 0,
    armL = 0,
    armR = 0,
    bodyX = 0,
    bodyY = 3.6,
    armZ = 0;
  switch (b.state) {
    case 'intro':
      if (b.pos.y > 0) {
        b.pos.y = Math.max(0, 30 - b.st * b.st * 30);
        if (b.pos.y === 0) {
          SFX.slam();
          shake(1.2);
          ring(b.pos, '#ffffff', 14, 0.7, 0.15, true);
          scrap(b.pos.clone().setY(0.5), ['#c9c3d8', '#8a6f9e'], 20);
          b.landT = b.st;
        }
      } else {
        bodyY = 3.6 - Math.max(0, 0.6 - (b.st - b.landT)) * 1.5;
        if (b.st - b.landT > 0.7 && !b.roared) {
          b.roared = true;
          SFX.roar();
          shake(0.6);
        }
        if (b.st - b.landT > 2) {
          b.state = 'walk';
          b.st = 0;
          b.next = 1.5;
        }
      }
      bossMove(b, dt, 0);
      break;
    case 'walk': {
      bossMove(b, dt, dist > 7 ? 3.4 * fast : 0);
      b.next -= dt * fast;
      const s = Math.sin(b.ph);
      legL = s * 0.5;
      legR = -s * 0.5;
      armL = -s * 0.3;
      armR = s * 0.3;
      if (b.next <= 0) {
        b.count++;
        // stomp every third attack at least, so the core opens often
        const choice =
          b.count % 3 === 0
            ? 'stomp'
            : dist < 8.5
              ? pick(['sweep', 'stomp'])
              : pick(['missiles', 'missiles', 'stomp']);
        b.state = choice;
        b.st = 0;
        b.hitP = false;
        if (choice === 'missiles') SFX.wave();
      }
      break;
    }
    case 'stomp': {
      bossMove(b, dt, 0);
      const T = 0.95;
      if (b.st < T) {
        legR = -1.1 * (b.st / T);
        bodyX = -0.15;
        if (Math.random() < 0.3) sparks(b.pos.clone().setY(0.3), ['#ff3a3a'], 1, 2, 0.1, 0.3);
      } else if (!b.stomped) {
        b.stomped = true;
        SFX.slam();
        shake(1);
        b.waves.push({ r: 2, max: 24, hit: false });
        ring(b.pos, '#ff9a3a', 24, 1.4, 0.2, true);
        sparks(b.pos.clone().setY(0.4), ['#c9c3d8', '#ffcc33'], 20, 10);
      }
      if (b.st > T + 0.5) {
        b.stomped = false;
        b.state = 'kneel';
        b.st = 0;
        banner('CORE OPEN!', 'Hit it now for double damage!', 'core', 1.2);
      }
      break;
    }
    case 'kneel':
      bodyY = 2.4;
      bodyX = 0.35;
      armL = armR = 0.6;
      legL = legR = -0.6;
      if (b.st > 3) {
        b.state = 'walk';
        b.st = 0;
        b.next = rand(1.2, 2.2);
      }
      break;
    case 'missiles':
      bossMove(b, dt, 0);
      if (b.st > 0.6 && !b.fired) {
        b.fired = true;
        const n = b.phase === 2 ? 9 : 6;
        for (let i = 0; i < n; i++) {
          const a = rand(0, Math.PI * 2),
            rr = i === 0 ? 0 : rand(2, 8);
          const p = new V3(
            clamp(P.pos.x + Math.cos(a) * rr, -ARENA + 2, ARENA - 2),
            0,
            clamp(P.pos.z + Math.sin(a) * rr, -ARENA + 2, ARENA - 2),
          );
          const m = new THREE.Mesh(
            TARGET_RING,
            new THREE.MeshBasicMaterial({
              color: '#ff3a3a',
              transparent: true,
              opacity: 0.8,
              depthWrite: false,
            }),
          );
          const fill = new THREE.Mesh(TARGET_DISC, TARGET_FILL_M);
          m.position.set(p.x, 0.07, p.z);
          fill.position.set(p.x, 0.06, p.z);
          fill.scale.setScalar(0.01);
          scene.add(m, fill);
          b.targets.push({ p, m, fill, t: -i * 0.12, T: 1.4 });
        }
        for (const pod of r.pods)
          sparks(pod.getWorldPosition(new V3()).setY(7.2), ['#ffcc33', '#ff7a1a', '#ffffff'], 10, 6);
        sfxAt(b.pos, SFX.boom);
      }
      if (b.st > 1.4) {
        b.fired = false;
        b.state = 'walk';
        b.st = 0;
        b.next = rand(1.6, 2.6);
      }
      armL = armR = -0.3;
      break;
    case 'sweep': {
      const T = 0.75;
      if (b.st < T) {
        bossMove(b, dt, 0);
        armR = -1.4;
        armZ = -1.2 * (b.st / T);
        if (Math.random() < 0.4)
          sparks(
            b.pos.clone().add(new V3(Math.sin(b.yaw + 1) * 2.5, 3, Math.cos(b.yaw + 1) * 2.5)),
            ['#ff3a3a'],
            1,
            2,
            0.1,
            0.3,
          );
      } else {
        armR = -1.4;
        armZ = -1.2 + Math.min(1, (b.st - T) / 0.25) * 2.6;
        if (!b.hitP && b.st > T + 0.08) {
          b.hitP = true;
          sfxAt(b.pos, SFX.swing);
          shake(0.5);
          const a = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
          if (dist < 9 && Math.abs(angDiff(b.yaw, a)) < 1.8 && P.pos.y < 2.5) hurtPlayer(22, b.pos, 16);
          for (let i = 0; i < 8; i++) {
            const aa = b.yaw - 1.6 + (i / 7) * 3.2;
            sparks(
              b.pos.clone().add(new V3(Math.sin(aa) * 6, 1, Math.cos(aa) * 6)),
              ['#ffffff', '#ffcc33'],
              2,
              3,
              0.12,
              0.3,
            );
          }
        }
      }
      if (b.st > T + 0.8) {
        b.state = 'walk';
        b.st = 0;
        b.next = rand(1, 2);
      }
      break;
    }
    case 'roar':
      bodyX = -0.3;
      armL = armR = -2.2;
      if (Math.random() < 0.5) shake(0.15);
      if (b.st > 1.6) {
        b.state = 'walk';
        b.st = 0;
        b.next = 0.8;
      }
      break;
    case 'dying':
      bodyX = Math.min(1.4, b.st * 0.6);
      bodyY = Math.max(0.8, 3.6 - b.st * 1.2);
      if (Math.random() < dt * 12) {
        const p = b.pos.clone().add(new V3(rand(-2, 2), rand(1, 6), rand(-2, 2)));
        flash(p, '#ffcc33', 2, 0.3);
        scrap(p, SCRAP, 4);
        sfxAt(p, SFX.boom);
        shake(0.4);
      }
      if (b.st > 2.6 && !b.exploded) {
        b.exploded = true;
        flash(b.pos.clone().setY(3), '#ffffff', 10, 0.6);
        scrap(b.pos.clone().setY(3), SCRAP, 40);
        sparks(b.pos.clone().setY(3), ['#ffcc33', '#ff7a1a', '#ffffff', '#3cf0ff'], 60, 16, 0.25, 1);
        shake(1.5);
        freeRig(r.root);
        game.boss = null;
        hudBoss(); // the empty health bar goes with it
        for (let i = 0; i < 6; i++) dropPickup(b.pos.clone().setY(2), i % 2 ? 'hp' : 'energy');
        later(1.6, winGame);
        return;
      }
      break;
  }

  // shock waves from stomps: jump over them!
  for (let i = b.waves.length - 1; i >= 0; i--) {
    const w = b.waves[i];
    const before = w.r;
    w.r += dt * 17;
    const d = hdist(P.pos, b.pos);
    if (!w.hit && d >= before - 0.6 && d <= w.r + 0.6 && P.pos.y < 0.7) {
      w.hit = true;
      hurtPlayer(16, b.pos, 9);
    }
    for (const bot of game.bots)
      if (bot.state === 'chase' && Math.abs(hdist(bot.pos, b.pos) - w.r) < 0.6) bot.vel.y = 0;
    if (w.r > w.max) b.waves.splice(i, 1);
  }
  // missiles falling on the red circles
  for (let i = b.targets.length - 1; i >= 0; i--) {
    const q = b.targets[i];
    q.t += dt;
    const k = clamp(q.t / q.T, 0, 1);
    q.fill.scale.setScalar(Math.max(0.01, k));
    q.m.material.opacity = 0.5 + Math.sin(q.t * 20) * 0.3;
    if (q.t >= q.T) {
      flash(q.p.clone().setY(0.8), '#ff9a3a', 3, 0.3);
      sparks(q.p.clone().setY(0.5), ['#ff7a1a', '#ffcc33', '#2b2638'], 14, 9);
      ring(q.p, '#ff7a1a', 3, 0.35);
      shake(0.3);
      SFX.boom();
      if (hdist(P.pos, q.p) < 2.7 && P.pos.y < 3) hurtPlayer(18, q.p, 9);
      freeTarget(q);
      b.targets.splice(i, 1);
    }
  }

  // pose
  r.root.position.copy(b.pos);
  r.root.rotation.set(0, b.yaw, 0);
  const k = 1 - Math.exp(-10 * dt);
  r.legL.rotation.x = lerp(r.legL.rotation.x, legL, k);
  r.legR.rotation.x = lerp(r.legR.rotation.x, legR, k);
  r.armL.rotation.x = lerp(r.armL.rotation.x, armL, k);
  r.armR.rotation.x = lerp(r.armR.rotation.x, armR, k);
  r.armR.rotation.z = b.state === 'sweep' ? armZ : lerp(r.armR.rotation.z, 0, k);
  r.body.rotation.x = lerp(r.body.rotation.x, bodyX, k);
  r.body.position.y = lerp(r.body.position.y, bodyY, k);
  const open = b.state === 'kneel';
  r.coreM.emissive.set(b.flash > 0 ? '#ffffff' : open ? '#3cf0ff' : '#1a5a6a');
  r.coreM.emissiveIntensity = open ? 3 + Math.sin(game.time * 12) * 1.2 : 0.8;
  r.core.scale.setScalar(open ? 0.75 : 0.5);
  r.visorM.emissiveIntensity = b.state === 'stomp' || b.state === 'sweep' || b.state === 'missiles' ? 4 : 2.2;
}
function clearEnemies() {
  for (const b of game.bots) {
    freeRig(b.rig.root);
    removeMarker(b);
  }
  game.bots.length = 0;
  for (const s of game.shots) scene.remove(s.m);
  game.shots.length = 0;
  for (const o of game.pickups) scene.remove(o.m);
  game.pickups.length = 0;
  if (game.boss) {
    for (const q of game.boss.targets) freeTarget(q);
    freeRig(game.boss.rig.root);
    game.boss = null;
    hudBoss();
  }
}
