/* Kiro and the creature forms: moving, attacking, special moves and the Morphband. */

const P = {
  form: 'kiro',
  rig: null,
  rigs: {},
  pos: new V3(0, 0, 14),
  vel: new V3(),
  yaw: Math.PI,
  onGround: true,
  kiroHp: 100,
  formHp: 0,
  formTime: 0,
  recharge: 0, // seconds until the Morphband is ready (0 = ready)
  state: 'free',
  st: 0, // time in the current state
  combo: 0,
  queued: false,
  hitDone: false,
  invuln: 0,
  airJumps: 0,
  powerCd: 0,
  dodgeCd: 0,
  blocking: false,
  hurtFlash: 0,
  walkPh: 0,
  rollHit: new Map(),
  unlocked: ['magmaw', 'zippit'],
  morphTo: null,
  falls: 0,
  lastForm: 'magmaw',
};
const def = () => FORMS[P.form];
const transformed = () => P.form !== 'kiro';
const playerHp = () => (transformed() ? P.formHp : P.kiroHp);

function buildRigs() {
  for (const id of ['kiro', ...FORM_IDS]) {
    const r = MODEL[id]();
    r.root.visible = false;
    scene.add(r.root);
    P.rigs[id] = r;
  }
}
function showRig(id) {
  for (const k in P.rigs) P.rigs[k].root.visible = k === id;
  P.rig = P.rigs[id];
  P.rig.root.position.copy(P.pos);
  P.rig.root.scale.setScalar(1);
}
function resetPlayer(full = true) {
  P.form = 'kiro';
  showRig('kiro');
  P.pos.set(0, 0, 14);
  P.vel.set(0, 0, 0);
  P.yaw = Math.PI;
  if (full) P.kiroHp = FORMS.kiro.hp;
  P.recharge = 0;
  P.state = 'free';
  P.st = 0;
  P.invuln = 1;
  P.powerCd = P.dodgeCd = 0;
  P.blocking = false;
  P.rollHit.clear();
}

/* ---------- the Morphband ---------- */
function canMorph() {
  return !transformed() && P.recharge <= 0 && P.state !== 'morph' && P.state !== 'dead';
}
function startMorph(id) {
  if (!canMorph() || !P.unlocked.includes(id)) return;
  P.state = 'morph';
  P.st = 0;
  P.morphTo = id;
  P.lastForm = id;
  P.vel.set(0, P.onGround ? 6 : P.vel.y, 0);
  P.onGround = false;
  SFX.morph();
  flash(P.pos.clone().setY(1), '#3cf0ff', 2.5, 0.5);
}
function finishMorph() {
  const id = P.morphTo;
  P.form = id;
  showRig(id);
  P.formHp = FORMS[id].hp;
  P.formTime = FORM_TIME;
  P.powerCd = 0;
  P.state = 'free';
  P.invuln = 0.8;
  const c = P.pos.clone().setY(1.2);
  flash(c, '#bffcff', 4, 0.45);
  ring(P.pos, '#3cf0ff', 9, 0.6);
  sparks(c, ['#3cf0ff', '#ffffff', FORMS[id].color], 40, 12, 0.18, 0.7);
  shake(0.5);
  // the burst of the transformation knocks nearby robots back
  for (const b of liveEnemies()) {
    const d = hdist(b.pos, P.pos);
    if (d < 6) hitEnemy(b, 8, P.pos, 9, 5, 'slam');
  }
  banner(FORMS[id].name.toUpperCase() + '!', FORMS[id].tag, 'form', 1.2);
  hudForm();
}
function unmorph(forced) {
  if (!transformed()) return;
  const c = P.pos.clone().setY(1.2);
  flash(c, '#3cf0ff', 3, 0.4);
  sparks(c, ['#3cf0ff', '#ffffff'], 26, 9);
  SFX.unmorph();
  P.form = 'kiro';
  showRig('kiro');
  P.state = 'free';
  P.st = 0;
  P.blocking = false;
  P.invuln = 1.6;
  P.recharge = RECHARGE + (forced ? 4 : 0);
  if (forced) toast('Your form ran out of health! The Morphband needs to recharge.');
  hudForm();
}

/* ---------- attacks ---------- */
function liveEnemies() {
  const out = game.bots.filter((b) => b.state !== 'dead' && b.state !== 'drop');
  if (game.boss && game.boss.alive && game.boss.state !== 'intro') out.push(game.boss);
  return out;
}
// Turn towards the closest robot in front, so attacks land on touch screens too.
function autoFace(range) {
  let best = null,
    bd = 1e9;
  for (const b of liveEnemies()) {
    const d = hdist(b.pos, P.pos) - b.radius;
    if (d > range) continue;
    const a = Math.atan2(b.pos.x - P.pos.x, b.pos.z - P.pos.z);
    const score = d + Math.abs(angDiff(P.yaw, a)) * 2.5;
    if (score < bd) {
      bd = score;
      best = a;
    }
  }
  if (best !== null) P.yaw = best;
}
// Hit everything in a cone in front (arc in radians) or all around (arc = 2π).
function strike(reach, arc, dmg, kb, lift, kind = 'melee') {
  let n = 0;
  for (const b of liveEnemies()) {
    const dx = b.pos.x - P.pos.x,
      dz = b.pos.z - P.pos.z,
      d = Math.hypot(dx, dz) - b.radius;
    if (d > reach) continue;
    const a = Math.atan2(dx, dz);
    if (Math.abs(angDiff(P.yaw, a)) > arc / 2 && d > 0.3) continue;
    if (hitEnemy(b, dmg, P.pos, kb, lift, kind)) n++;
  }
  // smash crates too
  for (const c of crates) {
    if (!c.alive) continue;
    const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z) - c.r;
    if (d < reach && Math.abs(angDiff(P.yaw, Math.atan2(c.x - P.pos.x, c.z - P.pos.z))) < arc / 2 + 0.3)
      breakCrate(c);
  }
  return n;
}
function breakCrate(c) {
  c.alive = false;
  scene.remove(c.mesh);
  const p = new V3(c.x, 0.6, c.z);
  scrap(p, ['#d99a4e', '#9a5f28', '#f0c27a'], 14);
  SFX.hit(false);
  dropPickup(p, Math.random() < 0.5 ? 'hp' : 'energy');
}
const COMBO_TIME = { kiro: 0.34, magmaw: 0.42, zippit: 0.2, boulderback: 0.62 };
function startAttack() {
  P.state = 'attack';
  P.st = 0;
  P.hitDone = false;
  P.queued = false;
  autoFace(def().reach + 3);
  const fwd = P.form === 'boulderback' ? 3 : P.form === 'zippit' ? 5 : 4;
  P.vel.x = Math.sin(P.yaw) * fwd;
  P.vel.z = Math.cos(P.yaw) * fwd;
  SFX.swing();
}
function attackHit() {
  const d = def(),
    i = P.combo,
    last = i === d.combo.length - 1,
    dmg = d.combo[i];
  const front = P.pos
    .clone()
    .add(new V3(Math.sin(P.yaw) * 1.4, P.form === 'zippit' ? 0.7 : 1.2, Math.cos(P.yaw) * 1.4));
  if (P.form === 'magmaw' && last) {
    // double-fist smash: a small fire ring in front
    const c = P.pos.clone().add(new V3(Math.sin(P.yaw) * 1.6, 0, Math.cos(P.yaw) * 1.6));
    ring(c, '#ff7a1a', 4, 0.4);
    sparks(c.clone().setY(0.4), ['#ff7a1a', '#ffd23a', '#ff3a10'], 24, 9, 0.16);
    shake(0.35);
    let n = 0;
    for (const b of liveEnemies())
      if (hdist(b.pos, c) - b.radius < 2.8 && hitEnemy(b, dmg, P.pos, 11, 7, 'slam')) n++;
    if (n) hitstop(0.08);
    SFX.hit(true);
    return;
  }
  const n = strike(d.reach, P.form === 'boulderback' ? 2.2 : 1.7, dmg, last ? 11 : 4, last ? 5 : 1.5);
  const col =
    P.form === 'zippit'
      ? ['#7fe9ff', '#ffffff', '#ffe23a']
      : P.form === 'magmaw'
        ? ['#ff7a1a', '#ffd23a']
        : ['#ffffff', '#ffe9b0'];
  if (n) {
    sparks(front, col, last ? 18 : 10, last ? 9 : 6);
    hitstop(last ? 0.09 : 0.04);
    shake(last ? 0.3 : 0.12);
    SFX.hit(last || P.form === 'boulderback');
    if (P.form === 'zippit') SFX.zap();
  } else if (P.form === 'magmaw') sparks(front, col, 5, 3);
}

/* ---------- special moves ---------- */
function startPower() {
  const pw = def().power;
  if (!pw) {
    if (P.recharge > 0) toast('No powers as Kiro. Wait for the Morphband to recharge!');
    else toast('Press Morph to turn into a creature first!');
    return;
  }
  if (P.powerCd > 0) return;
  P.powerCd = pw.cd;
  P.st = 0;
  P.hitDone = false;
  if (P.form === 'magmaw') {
    P.state = 'slam';
    P.vel.set(0, 11, 0);
    P.onGround = false;
    SFX.jump();
  } else if (P.form === 'zippit') {
    autoFace(14);
    P.state = 'dash';
    P.dashFrom = P.pos.clone();
    P.invuln = Math.max(P.invuln, 0.35);
    SFX.zap();
  } else if (P.form === 'boulderback') {
    P.state = 'roll';
    P.rollHit.clear();
    SFX.dodge();
  }
}
function lavaSlam() {
  const pw = FORMS.magmaw.power;
  ring(P.pos, '#ff7a1a', pw.radius, 0.55, 0.12, true);
  ring(P.pos, '#ffd23a', pw.radius * 0.7, 0.45);
  flash(P.pos.clone().setY(0.5), '#ff8a2a', 3, 0.3);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    sparks(
      P.pos.clone().add(new V3(Math.cos(a) * 3, 0.3, Math.sin(a) * 3)),
      ['#ff7a1a', '#ffd23a', '#ff3a10'],
      4,
      8,
      0.2,
      0.7,
    );
  }
  SFX.slam();
  shake(0.9);
  hitstop(0.1);
  for (const b of liveEnemies()) {
    const d = hdist(b.pos, P.pos) - b.radius;
    if (d < pw.radius) hitEnemy(b, Math.round(pw.dmg * (1 - (d / pw.radius) * 0.4)), P.pos, 8, 11, 'slam');
  }
  for (const c of crates) if (c.alive && Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < pw.radius) breakCrate(c);
}
function boltDash(dt) {
  const pw = FORMS.zippit.power;
  const sp = pw.dist / 0.2;
  const from = P.pos.clone();
  P.pos.x += Math.sin(P.yaw) * sp * dt;
  P.pos.z += Math.cos(P.yaw) * sp * dt;
  collideWorld(P.pos, def().radius);
  const moved = hdist(from, P.pos);
  if (P.st > 0.04 && moved < sp * dt * 0.3) P.st = 1; // hit a wall: stop early
  sparks(P.pos.clone().setY(0.6), ['#7fe9ff', '#ffffff'], 3, 3, 0.1, 0.3);
}
function endDash() {
  const a = P.dashFrom.clone().setY(0.7),
    b = P.pos.clone().setY(0.7);
  beam(a, b, '#9ff3ff', 0.7, 0.4);
  beam(a, b, '#ffffff', 0.25, 0.3);
  const ab = b.clone().sub(a),
    L = ab.length() || 1;
  let n = 0;
  for (const e of liveEnemies()) {
    const t = clamp(e.pos.clone().setY(0.7).sub(a).dot(ab) / (L * L), 0, 1);
    const q = a.clone().addScaledVector(ab, t);
    if (hdist(q, e.pos) - e.radius < 1.6 && hitEnemy(e, FORMS.zippit.power.dmg, P.dashFrom, 6, 4, 'dash')) {
      n++;
      e.stun = Math.max(e.stun || 0, 1.2);
    }
  }
  if (n) {
    SFX.hit(true);
    hitstop(0.08);
    shake(0.4);
  }
}

/* ---------- getting hit ---------- */
// Returns true if the hit landed.
function hurtPlayer(dmg, from, kb = 6) {
  if (P.invuln > 0 || P.state === 'dead' || P.state === 'morph' || game.state !== 'play') return false;
  if (P.state === 'roll' || P.state === 'dash') return false;
  const a = Math.atan2(from.x - P.pos.x, from.z - P.pos.z);
  if (P.blocking && Math.abs(angDiff(P.yaw, a)) < 1.6) {
    dmg = Math.ceil(dmg * 0.2);
    kb *= 0.2;
    SFX.block();
    sparks(P.pos.clone().add(new V3(Math.sin(a), 1.4, Math.cos(a))), ['#ffffff', '#cfe3ff'], 8, 5);
    pop(P.pos.clone().setY(2.8), 'BLOCK', 'blk');
  } else SFX.hurt();
  if (P.form === 'boulderback') kb *= 0.4;
  if (transformed()) P.formHp -= dmg;
  else P.kiroHp -= dmg;
  P.invuln = 0.55;
  P.hurtFlash = 0.3;
  game.combo = 0;
  const dx = P.pos.x - from.x,
    dz = P.pos.z - from.z,
    l = Math.hypot(dx, dz) || 1;
  P.vel.x = (dx / l) * kb;
  P.vel.z = (dz / l) * kb;
  shake(0.35);
  pop(P.pos.clone().setY(2.2), '-' + dmg, 'hurt');
  if (!P.blocking && P.state !== 'slam' && (P.form !== 'boulderback' || P.state !== 'attack')) {
    P.state = 'hurt';
    P.st = 0;
  }
  $('hurt').classList.remove('on');
  void $('hurt').offsetWidth;
  $('hurt').classList.add('on');
  if (transformed() && P.formHp <= 0) unmorph(true);
  else if (!transformed() && P.kiroHp <= 0) {
    P.kiroHp = 0;
    P.state = 'dead';
    P.st = 0;
    P.falls++;
    gameOver();
  }
  hudHealth();
  return true;
}

/* ---------- every frame ---------- */
function updatePlayer(dt) {
  const d = def();
  P.st += dt;
  P.invuln = Math.max(0, P.invuln - dt);
  P.powerCd = Math.max(0, P.powerCd - dt);
  P.dodgeCd = Math.max(0, P.dodgeCd - dt);
  P.hurtFlash = Math.max(0, P.hurtFlash - dt);
  if (!transformed() && P.recharge > 0) {
    P.recharge -= dt;
    if (P.recharge <= 0) {
      P.recharge = 0;
      SFX.ready();
      toast('Morphband ready!', 'ready');
    }
  }
  if (transformed() && P.state !== 'morph') {
    const before = P.formTime;
    P.formTime -= dt;
    if (P.formTime < 5 && Math.ceil(P.formTime) !== Math.ceil(before)) SFX.tick();
    if (P.formTime <= 0) unmorph(false);
  }

  // which way the stick points, turned to match the camera
  const fx = Math.sin(camYaw),
    fz = Math.cos(camYaw);
  let wx = fx * inp.my - fz * inp.mx,
    wz = fz * inp.my + fx * inp.mx;
  const wl = Math.hypot(wx, wz);
  if (wl > 1) {
    wx /= wl;
    wz /= wl;
  }
  const moving = wl > 0.1;

  // buttons
  const free = P.state === 'free';
  if (P.state !== 'dead' && P.state !== 'morph') {
    if (inp.down.attack) {
      if (free || (P.state === 'hurt' && P.st > 0.25)) {
        P.combo = 0;
        startAttack();
      } else if (P.state === 'attack') P.queued = true;
    }
    if (inp.down.power && (free || P.state === 'attack')) startPower();
    if (inp.down.jump && (free || P.state === 'attack')) {
      if (P.onGround) {
        P.vel.y = P.form === 'boulderback' ? 9 : P.form === 'magmaw' ? 10 : 10.5;
        P.onGround = false;
        P.airJumps = P.form === 'zippit' ? 1 : 0;
        P.state = 'free';
        SFX.jump();
      } else if (P.airJumps > 0) {
        P.airJumps--;
        P.vel.y = 10;
        sparks(P.pos.clone(), ['#7fe9ff', '#ffffff'], 8, 4);
        SFX.jump();
      }
    }
    P.blocking = P.form === 'boulderback' && inp.held.dodge && (free || P.state === 'block');
    if (P.form !== 'boulderback' && inp.down.dodge && (free || P.state === 'attack') && P.dodgeCd <= 0) {
      P.state = 'dodge';
      P.st = 0;
      P.dodgeCd = 0.55;
      P.invuln = Math.max(P.invuln, 0.32);
      if (moving) P.yaw = Math.atan2(wx, wz);
      SFX.dodge();
    }
  }

  // movement by state
  let spd = d.spd,
    steer = true,
    k = P.onGround ? 14 : 3;
  if (P.blocking) spd *= 0.35;
  switch (P.state) {
    case 'attack': {
      const T = COMBO_TIME[P.form];
      spd = 0;
      steer = false;
      k = 10;
      if (!P.hitDone && P.st > T * 0.4) {
        P.hitDone = true;
        attackHit();
      }
      if (P.st > T) {
        if (P.queued && P.combo < d.combo.length - 1) {
          P.combo++;
          startAttack();
        } else {
          P.state = 'free';
          P.combo = 0;
        }
      }
      break;
    }
    case 'dodge': {
      spd = 0;
      steer = false;
      const s = P.form === 'zippit' ? 22 : 15;
      P.vel.x = Math.sin(P.yaw) * s;
      P.vel.z = Math.cos(P.yaw) * s;
      k = 0;
      if (P.st > 0.3) P.state = 'free';
      break;
    }
    case 'slam':
      spd = 0;
      steer = false;
      if (P.st > 0.3 && P.vel.y > -30) P.vel.y = -32;
      if (P.onGround && P.st > 0.1) {
        lavaSlam();
        P.state = 'land';
        P.st = 0;
      }
      break;
    case 'land':
      spd = 0;
      if (P.st > 0.35) P.state = 'free';
      break;
    case 'dash':
      spd = 0;
      steer = false;
      P.vel.x = P.vel.z = 0;
      boltDash(dt);
      if (P.st >= 0.2) {
        endDash();
        P.state = 'free';
      }
      break;
    case 'roll': {
      spd = 0;
      steer = false;
      if (moving) P.yaw = turnTo(P.yaw, Math.atan2(wx, wz), 1 - Math.exp(-3.5 * dt));
      P.vel.x = Math.sin(P.yaw) * 17;
      P.vel.z = Math.cos(P.yaw) * 17;
      k = 0;
      for (const b of liveEnemies()) {
        if (hdist(b.pos, P.pos) < b.radius + 1.4 && (P.rollHit.get(b) || 0) < game.time) {
          P.rollHit.set(b, game.time + 0.45);
          if (hitEnemy(b, FORMS.boulderback.power.dmg, P.pos, 14, 7, 'roll')) {
            SFX.hit(true);
            shake(0.35);
            hitstop(0.05);
          }
        }
      }
      for (const c of crates) if (c.alive && Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 2) breakCrate(c);
      if (P.st > FORMS.boulderback.power.time) P.state = 'free';
      break;
    }
    case 'hurt':
      spd = 0;
      k = 4;
      if (P.st > 0.35) P.state = 'free';
      break;
    case 'morph':
      spd = 0;
      k = 6;
      if (P.st > 0.6) finishMorph();
      break;
    case 'dead':
      spd = 0;
      break;
  }
  if (steer && moving) P.yaw = turnTo(P.yaw, Math.atan2(wx, wz), 1 - Math.exp(-14 * dt));
  if (k > 0) {
    const a = 1 - Math.exp(-k * dt);
    P.vel.x += (wx * spd - P.vel.x) * a;
    P.vel.z += (wz * spd - P.vel.z) * a;
  }
  const g = P.state === 'morph' ? GRAV * 0.5 : GRAV;
  P.vel.y -= g * dt;
  const wasRoll = P.state === 'roll';
  const before = P.pos.clone();
  P.pos.addScaledVector(P.vel, dt);
  P.pos.y = Math.max(0, P.pos.y);
  collideWorld(P.pos, d.radius);
  if (game.boss && game.boss.alive) {
    const b = game.boss,
      dx = P.pos.x - b.pos.x,
      dz = P.pos.z - b.pos.z,
      l = Math.hypot(dx, dz),
      m = b.radius + d.radius;
    if (l < m && l > 1e-4) {
      P.pos.x = b.pos.x + (dx / l) * m;
      P.pos.z = b.pos.z + (dz / l) * m;
    }
  }
  if (wasRoll && hdist(before, P.pos) < 17 * dt * 0.5) P.yaw += Math.PI * 0.75; // bounce off walls
  if (P.pos.y <= 0) {
    if (!P.onGround && P.vel.y < -14 && P.form !== 'kiro') shake(0.15);
    P.pos.y = 0;
    P.vel.y = Math.max(0, P.vel.y);
    P.onGround = true;
  } else P.onGround = false;

  animatePlayer(dt, Math.hypot(P.vel.x, P.vel.z) / d.spd);
}

function animatePlayer(dt, sp) {
  const r = P.rig;
  r.root.position.copy(P.pos);
  r.root.rotation.set(0, P.yaw, 0);
  P.walkPh += dt * (P.form === 'zippit' ? 18 : P.form === 'boulderback' ? 7 : 11) * Math.min(1.3, sp);
  walkAnim(r, P.onGround ? Math.min(1, sp) : 0.2, P.walkPh, game.time);
  if (r.shell) r.shell.rotation.set(0, 0, 0);
  for (const l of [r.armL, r.armR, r.legL, r.legR]) l.visible = true;
  if (r.head) r.head.visible = true;
  r.root.scale.setScalar(1);
  if (!P.onGround && P.state === 'free') {
    r.legL.rotation.x = -0.6;
    r.legR.rotation.x = 0.3;
    r.armL.rotation.x = r.armR.rotation.x = -1.2;
  }
  if (r.tail) r.tail.rotation.y = Math.sin(game.time * 3) * 0.25;
  if (r.segs) r.segs.forEach((s, i) => (s.rotation.y = Math.sin(game.time * 6 - i) * 0.25));
  if (r.jaw) r.jaw.rotation.x = 0.05 + Math.sin(game.time * 1.7) * 0.04;
  switch (P.state) {
    case 'attack': {
      const T = COMBO_TIME[P.form],
        k = clamp(P.st / T, 0, 1),
        swing = k < 0.4 ? -k / 0.4 : -1 + (k - 0.4) * 1.4;
      const arm = P.combo % 2 ? r.armL : r.armR;
      const last = P.combo === def().combo.length - 1;
      if (P.form === 'magmaw' && last) {
        r.armL.rotation.x = r.armR.rotation.x = k < 0.4 ? -2.8 * (k / 0.4) : -2.8 + (k - 0.4) * 5;
      } else if (P.form === 'boulderback' && P.combo === 0) {
        r.body.rotation.x = k < 0.4 ? -0.3 : 0.5;
        r.head.position.z = 0.75 + (k > 0.4 ? 0.3 : 0);
      } else if (P.form === 'boulderback') {
        r.armL.rotation.x = r.armR.rotation.x = k < 0.4 ? -2.6 * (k / 0.4) : -2.6 + (k - 0.4) * 5;
      } else {
        arm.rotation.x = -1.6 + swing * -0.4 * (k < 0.4 ? 0 : 1) - (k < 0.4 ? k * 1.5 : 0);
        arm.rotation.z = (P.combo % 2 ? 1 : -1) * (k > 0.4 ? 0.5 : -0.2);
      }
      r.body.rotation.y = (P.combo % 2 ? 1 : -1) * (k < 0.4 ? -0.3 : 0.35);
      break;
    }
    case 'dodge':
      r.body.rotation.x = 1.0;
      r.root.scale.y = 0.8;
      break;
    case 'slam':
      r.armL.rotation.x = r.armR.rotation.x = -3;
      break;
    case 'land':
      r.armL.rotation.x = r.armR.rotation.x = -0.4;
      r.body.position.y = r.hip - 0.2;
      break;
    case 'dash':
      r.body.rotation.x = 1.1;
      r.root.scale.set(0.8, 0.8, 1.6);
      break;
    case 'roll':
      for (const l of [r.armL, r.armR, r.legL, r.legR]) l.visible = false;
      r.head.visible = false;
      r.body.position.y = 1.0;
      r.shell.rotation.x = P.st * 14;
      if (Math.random() < 0.4) sparks(P.pos.clone().setY(0.2), ['#c7ccd6', '#8a8f9a'], 2, 3, 0.15, 0.4);
      break;
    case 'hurt':
      r.body.rotation.x = -0.4;
      break;
    case 'morph': {
      const k = P.st / 0.6;
      r.root.rotation.y = P.yaw + k * 14;
      r.root.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.3);
      r.armL.rotation.x = -2.8;
      break;
    }
    case 'dead':
      r.body.rotation.x = -1.3;
      r.body.position.y = 0.3;
      break;
  }
  if (P.blocking) {
    r.armL.rotation.x = r.armR.rotation.x = -1.5;
    r.armL.rotation.z = 0.6;
    r.armR.rotation.z = -0.6;
  }
  // blink while invulnerable after a hit, glow the Morphband when it is ready
  r.root.visible = !(P.hurtFlash > 0 && Math.floor(game.time * 30) % 2);
  if (P.rigs.kiro.crystal) {
    const ready = canMorph();
    P.rigs.kiro.crystal.emissiveIntensity = ready ? 2 + Math.sin(game.time * 8) : 0.3;
  }
}
