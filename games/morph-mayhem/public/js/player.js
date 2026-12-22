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
  pop: 0, // how much of the burst into a new body is still to come (1..0)
  roarT: 0, // seconds left of a creature's first roar
  roarFor: 1,
  rollHit: new Map(),
  unlocked: ['magmaw', 'zippit'],
  morphTo: null,
  falls: 0,
  lastForm: 'magmaw',
  counter: 0, // seconds left to land a counter-attack after a perfect dodge
  perfect: false,
  blockAt: -9,
};
// Button presses are remembered for a moment, so a press made just before an action ends still counts.
const BUF = { attack: 0, power: 0, jump: 0, dodge: 0 };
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
  P.rig.root.scale.setScalar(P.rig.scale);
  P.rig.walk.reset();
  P.rig.walk.onStep = footfall;
  ANIM.yaw = P.yaw;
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
  P.counter = P.pop = P.roarT = P.hurtFlash = 0;
  for (const k in BUF) BUF[k] = 0;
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
  flash(P.pos.clone().setY(1), '#5ce9ff', 1.8, 0.4);
  scorch(P.pos, 1.6, 0.5, '#38c8ff');
}
/** While the Morphband works: lightning runs up out of it and round him. */
function morphing(dt) {
  if (Math.random() > dt * 42) return;
  const a = rand(0, 6.283);
  const k = P.st / 0.6;
  const r = lerp(1.7, 0.5, k);
  const p = P.pos.clone().add(new V3(Math.cos(a) * r, rand(0, 0.4), Math.sin(a) * r));
  const q = P.pos.clone().add(new V3(Math.cos(a + 1.2) * 0.35, rand(0.9, 1.9), Math.sin(a + 1.2) * 0.35));
  beam(p, q, '#5ce9ff', 0.1, 0.12);
  sparks(q, ['#8ff2ff', '#ffffff'], 5, 4, 0.1, 0.3);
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
  P.pop = 1;
  P.roarT = P.roarFor = id === 'zippit' ? 0.75 : 1.15;
  flash(c, '#a8f4ff', 3.4, 0.4);
  ring(P.pos, '#5ce9ff', 9, 0.6);
  sparks(c, ['#8ff2ff', '#ffffff', FORMS[id].color], 46, 13, 0.16, 0.7);
  dust(P.pos, 14, 1.6);
  scorch(P.pos, 2.2);
  if (id === 'magmaw') fire(c, 1.6, 12);
  else if (id === 'zippit')
    for (let i = 0; i < 6; i++)
      beam(c, c.clone().add(new V3(rand(-3, 3), rand(-1, 1.6), rand(-3, 3))), '#8fe6ff', 0.2, 0.3);
  else scrap(P.pos.clone().setY(0.4), ['#8f8678', '#7a7266', '#6d7a4c'], 22);
  shake(0.5);
  fovPunch(9);
  buzz(30);
  // the burst of the transformation knocks nearby robots back
  for (const b of liveEnemies()) {
    const d = hdist(b.pos, P.pos);
    if (d < 6) hitEnemy(b, 8, P.pos, 9, 5, 'slam');
  }
  banner(FORMS[id].name.toUpperCase() + '!', FORMS[id].tag, 'form', 1.2);
  SFX.formCry(id);
  hudForm();
}
function unmorph(forced) {
  if (!transformed()) return;
  const c = P.pos.clone().setY(1.2);
  flash(c, '#5ce9ff', 2.4, 0.35);
  sparks(c, ['#8ff2ff', '#ffffff'], 34, 9);
  puffs.add(c, '#5f6468', {
    n: 9,
    size: 0.8,
    grow: 2.4,
    life: 0.9,
    alpha: 0.4,
    speed: 1.6,
    rise: 0.8,
    spread: 1,
  });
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
// The robot an attack would turn towards: close, and roughly in front.
function softTarget(range) {
  let best = null,
    bd = 1e9;
  for (const b of liveEnemies()) {
    const d = hdist(b.pos, P.pos) - b.radius;
    if (d > range) continue;
    const score = d + Math.abs(angDiff(P.yaw, Math.atan2(b.pos.x - P.pos.x, b.pos.z - P.pos.z))) * 2.5;
    if (score < bd) {
      bd = score;
      best = b;
    }
  }
  return best;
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
  removeCrateMesh(c);
  const p = new V3(c.x, 0.6, c.z);
  boards(p, 16, Math.atan2(c.x - P.pos.x, c.z - P.pos.z));
  puffs.add(p, '#a08a68', {
    n: 5,
    size: 0.7,
    grow: 2.2,
    life: 0.8,
    alpha: 0.34,
    speed: 1.2,
    rise: 0.6,
    spread: 0.8,
  });
  sfxAt(p, SFX.crate);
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
    counter = P.counter > 0;
  // a counter-attack right after a perfect dodge does double damage
  const dmg = d.combo[i] * (counter ? 2 : 1);
  if (counter) {
    P.counter = 0;
    pop(P.pos.clone().setY(3), 'COUNTER!', 'crit');
    fovPunch(5);
  }
  const front = P.pos
    .clone()
    .add(new V3(Math.sin(P.yaw) * 1.4, P.form === 'zippit' ? 0.7 : 1.2, Math.cos(P.yaw) * 1.4));
  if (P.form === 'magmaw' && last) {
    // double-fist smash: a small fire ring in front
    const c = P.pos.clone().add(new V3(Math.sin(P.yaw) * 1.6, 0, Math.cos(P.yaw) * 1.6));
    ring(c, '#ff7a1a', 4, 0.4);
    sparks(c.clone().setY(0.4), ['#ff7a1a', '#ffd23a', '#ff3a10'], 30, 10, 0.16);
    scorch(c, 2.2, 1);
    scrap(c.clone().setY(0.2), ['#8f8678', '#7a7266'], 9);
    fire(c.clone().setY(0.4), 1.2, 8);
    dust(c, 10, 1.2);
    shake(0.35);
    fovPunch(3);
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
    hitstop(last || counter ? 0.09 : 0.04);
    shake(last ? 0.3 : 0.12);
    if (last) fovPunch(2.5);
    if (P.form === 'boulderback') {
      dust(front.clone().setY(0), 6, 1.1);
      flash(front, '#ffe0b0', 1.1, 0.14);
    } else if (P.form === 'magmaw') fire(front, 0.8, 5);
    else if (P.form === 'kiro')
      puffs.add(front, '#a3937f', {
        n: 2,
        size: 0.25,
        grow: 2.4,
        life: 0.35,
        alpha: 0.25,
        speed: 0.8,
        rise: 0.2,
      });
    if (P.form === 'zippit')
      for (let i = 0; i < (last ? 5 : 2); i++)
        beam(
          front,
          front.clone().add(new V3(rand(-1.3, 1.3), rand(-0.5, 0.9), rand(-1.3, 1.3))),
          '#8fe6ff',
          0.12,
          0.14,
        );
    SFX.hit(last || P.form === 'boulderback');
    if (P.form === 'zippit') SFX.zap();
  } else if (P.form === 'magmaw') {
    sparks(front, col, 6, 3);
    fire(front, 0.45, 2);
  } else if (P.form === 'boulderback' && last) {
    // both fists into the ground
    const c = front.clone().setY(0);
    dust(c, 9, 1.3);
    scorch(c, 1.7);
    shake(0.3);
    SFX.hit(true);
  }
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

  flash(P.pos.clone().setY(0.5), '#ff9a3a', 3.4, 0.35);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    sparks(
      P.pos.clone().add(new V3(Math.cos(a) * 3, 0.3, Math.sin(a) * 3)),
      ['#ff7a1a', '#ffd23a', '#ff3a10'],
      4,
      8,
      0.16,
      0.7,
    );
  }
  SFX.slam();
  shake(0.9);
  hitstop(0.1);
  fovPunch(8);
  buzz(60);
  scorch(P.pos, pw.radius * 0.72, 1.5);
  dust(P.pos, 16, 2);
  scrap(P.pos.clone().setY(0.3), ['#8f8678', '#7a7266', '#5a4a40'], 24);
  fire(P.pos.clone().setY(0.5), 2, 10);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand(-0.2, 0.2);
    const r = rand(2.4, 5);
    later(0.03 + r * 0.02, () =>
      fire(new V3(P.pos.x + Math.cos(a) * r, 0.2, P.pos.z + Math.sin(a) * r), 0.9, 4),
    );
  }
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
  sparks(P.pos.clone().setY(0.6), ['#8fe6ff', '#ffffff'], 4, 3, 0.1, 0.35);
  const c = P.pos.clone().setY(0.5);
  beam(c, c.clone().add(new V3(rand(-1.6, 1.6), rand(-0.5, 1.4), rand(-1.6, 1.6))), '#8fe6ff', 0.14, 0.2);
}
function endDash() {
  const a = P.dashFrom.clone().setY(0.7),
    b = P.pos.clone().setY(0.7);
  beam(a, b, '#5cc4ff', 0.32, 0.42);
  beam(a, b, '#a8e4ff', 0.16, 0.3);
  flash(b, '#8fe6ff', 1.6, 0.22);
  for (let i = 1; i < 6; i++)
    scorch(
      a
        .clone()
        .lerp(b, i / 5)
        .setY(0),
      0.7,
      0.7,
      '#3aa8ff',
    );
  dust(b, 6, 0.8);
  const ab = b.clone().sub(a),
    L = ab.length() || 1;
  let n = 0;
  for (const e of liveEnemies()) {
    const t = clamp(e.pos.clone().setY(0.7).sub(a).dot(ab) / (L * L), 0, 1);
    const q = a.clone().addScaledVector(ab, t);
    if (hdist(q, e.pos) - e.radius < 1.6 && hitEnemy(e, FORMS.zippit.power.dmg, P.dashFrom, 6, 4, 'dash')) {
      n++;
      beam(q, e.pos.clone().setY(1.2), '#8fe6ff', 0.3, 0.3);
      e.stun = Math.max(e.stun || 0, 1.2);
    }
  }
  fovPunch(5);
  if (n) {
    SFX.hit(true);
    hitstop(0.08);
    shake(0.4);
  }
}

/* ---------- getting hit ---------- */
// Returns true if the hit landed.
function hurtPlayer(dmg, from, kb = 6) {
  if (game.state !== 'play' || P.state === 'dead' || P.state === 'morph') return false;
  // dodging just as the hit arrives, or raising the shell just in time, is a perfect dodge
  const a0 = Math.atan2(from.x - P.pos.x, from.z - P.pos.z);
  if (!P.perfect && P.state === 'dodge' && P.st < 0.2) return (perfectDodge(), false);
  if (P.blocking && game.time - P.blockAt < 0.25 && Math.abs(angDiff(P.yaw, a0)) < 1.6) {
    perfectDodge(true);
    sparks(
      P.pos.clone().add(new V3(Math.sin(a0), 1.4, Math.cos(a0))),
      ['#ffffff', '#ffd9a0'],
      26,
      9,
      0.12,
      0.4,
    );
    return false;
  }
  if (P.invuln > 0) return false;
  if (P.state === 'roll' || P.state === 'dash') return false;
  const a = Math.atan2(from.x - P.pos.x, from.z - P.pos.z);
  if (P.blocking && Math.abs(angDiff(P.yaw, a)) < 1.6) {
    dmg = Math.ceil(dmg * 0.2);
    kb *= 0.2;
    SFX.block();
    sparks(P.pos.clone().add(new V3(Math.sin(a), 1.4, Math.cos(a))), ['#ffffff', '#ffd9a0'], 14, 7);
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
  buzz(45);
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

// A perfect dodge (or a perfect block as Boulderback): time slows down, and the next hit is a counter.
function perfectDodge(block = false) {
  P.perfect = true;
  P.counter = 1.4;
  P.invuln = Math.max(P.invuln, 0.5);
  P.powerCd = Math.max(0, P.powerCd - 1.5);
  slowMo(0.55, 0.25);
  fovPunch(-6);

  pop(P.pos.clone().setY(3), block ? 'PERFECT BLOCK!' : 'PERFECT DODGE!', 'crit');
  SFX.perfect();
  buzz(20);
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

  // buttons (remembered for a moment by BUF)
  for (const k in BUF) BUF[k] = inp.down[k] ? 0.2 : Math.max(0, BUF[k] - dt);
  P.counter = Math.max(0, P.counter - dt);
  const free = P.state === 'free';
  if (P.state !== 'dead' && P.state !== 'morph') {
    if (BUF.attack > 0) {
      if (free || (P.state === 'hurt' && P.st > 0.25)) {
        BUF.attack = 0;
        P.combo = 0;
        startAttack();
      } else if (P.state === 'attack') {
        BUF.attack = 0;
        P.queued = true;
      }
    }
    if (BUF.power > 0 && (free || P.state === 'attack')) {
      BUF.power = 0;
      startPower();
    }
    if (BUF.jump > 0 && (free || P.state === 'attack') && (P.onGround || P.airJumps > 0)) {
      BUF.jump = 0;
      if (P.onGround) {
        P.vel.y = P.form === 'boulderback' ? 9 : P.form === 'magmaw' ? 10 : 10.5;
        P.onGround = false;
        P.airJumps = P.form === 'zippit' ? 1 : 0;
        P.state = 'free';
        SFX.jump();
      } else if (P.airJumps > 0) {
        P.airJumps--;
        P.vel.y = 10;
        sparks(P.pos.clone(), ['#8fe6ff', '#ffffff'], 14, 5);
        ring(P.pos, '#8fe6ff', 1.4, 0.25, P.pos.y);
        SFX.jump();
      }
    }
    const wasBlocking = P.blocking;
    P.blocking = P.form === 'boulderback' && inp.held.dodge && (free || P.state === 'block');
    if (P.blocking && !wasBlocking) P.blockAt = game.time;
    if (P.form !== 'boulderback' && BUF.dodge > 0 && (free || P.state === 'attack') && P.dodgeCd <= 0) {
      BUF.dodge = 0;
      P.state = 'dodge';
      P.st = 0;
      P.perfect = false;
      dust(P.pos, 5, P.form === 'magmaw' ? 1 : 0.6);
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
      if (Math.random() < dt * 40) {
        const p = P.pos.clone().setY(0.1);
        sparks(p, ['#ffd9a0', '#ffb04a'], 3, 5, 0.1, 0.35);
        dust(p, 1, 1.2);
        if (Math.random() < 0.4) scrap(p, ['#8f8678', '#7a7266'], 2);
      }
      if ((P.rumble = (P.rumble || 0) - dt) < 0) {
        P.rumble = 0.13;
        SFX.step('boulderback');
        shake(0.12);
      }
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
      morphing(dt);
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
    if (!P.onGround && P.vel.y < -6)
      dust(
        P.pos,
        P.form === 'boulderback' ? 10 : 6,
        P.form === 'boulderback' ? 1.5 : P.form === 'kiro' || P.form === 'zippit' ? 0.6 : 1,
      );
    P.pos.y = 0;
    P.vel.y = Math.max(0, P.vel.y);
    P.onGround = true;
  } else P.onGround = false;

  animatePlayer(dt, Math.hypot(P.vel.x, P.vel.z) / d.spd);
}
