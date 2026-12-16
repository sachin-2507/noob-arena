/* Animation: how Kiro, the creature forms and the Scrapbots move their bodies each frame.
   (Models are built in models.js; game logic lives in player.js and enemies.js.)

   Each frame we build a target pose from scratch (walk cycle + the current action), then blend every
   joint from last frame's pose toward it. The blend keeps changes between actions smooth, without
   slowing down the fast parts of a punch. */

const ANIM_JOINTS = ['body', 'head', 'armL', 'armR', 'legL', 'legR'];
function animJoints(r) {
  if (r._joints) return r._joints;
  const j = [];
  for (const k of ANIM_JOINTS) if (r[k]) j.push(r[k]);
  for (const k of ['armL', 'armR']) if (r[k] && r[k].elbow) j.push(r[k].elbow);
  for (const k of ['legL', 'legR']) if (r[k] && r[k].knee) j.push(r[k].knee, r[k].end);
  return (r._joints = j);
}
// Put every joint back to its rest angle before building this frame's pose.
function poseReset(r) {
  for (const j of animJoints(r)) {
    const p = j.userData.p || (j.userData.p = j.rotation.clone());
    p.copy(j.rotation); // remember last frame's (blended) pose
    j.rotation.set(0, 0, 0);
  }
}
// Blend from last frame's pose toward the new one. rate is how fast (per second).
function poseBlend(r, dt, rate) {
  const a = 1 - Math.exp(-rate * dt);
  for (const j of animJoints(r)) {
    const p = j.userData.p;
    if (!p || j.userData.fresh === undefined) {
      j.userData.fresh = false;
      continue;
    }
    j.rotation.set(lerp(p.x, j.rotation.x, a), lerp(p.y, j.rotation.y, a), lerp(p.z, j.rotation.z, a));
  }
}

/* A walk / run cycle shared by every two-legged model, with knees and elbows.
   speed 0..1, ph = walk phase, time drives idle breathing. Positive rotation.x on a hip swings the leg back. */
function walkAnim(r, speed, ph, time, swing = 0.9) {
  const s = Math.sin(ph),
    c = Math.cos(ph),
    A = swing * speed;
  r.legL.rotation.x = -s * A;
  r.legR.rotation.x = s * A;
  r.armL.rotation.x = s * A * 0.8;
  r.armR.rotation.x = -s * A * 0.8;
  r.armL.rotation.z = -0.06 - speed * 0.05;
  r.armR.rotation.z = 0.06 + speed * 0.05;
  // the knee folds while the leg swings forward, and stays slightly soft while it carries weight
  if (r.legL.knee) {
    r.legL.knee.rotation.x = 0.08 + Math.max(0, c) * 1.3 * speed;
    r.legR.knee.rotation.x = 0.08 + Math.max(0, -c) * 1.3 * speed;
    for (const l of [r.legL, r.legR]) l.end.rotation.x = -(l.rotation.x + l.knee.rotation.x) * 0.8;
  }
  if (r.armL.elbow) {
    r.armL.elbow.rotation.x = -0.25 - speed * 0.9 - Math.max(0, s) * 0.3 * speed;
    r.armR.elbow.rotation.x = -0.25 - speed * 0.9 - Math.max(0, -s) * 0.3 * speed;
  }
  // the body bobs twice per cycle, breathes when standing still and twists against the legs
  r.body.position.y =
    r.hip + Math.abs(c) * 0.08 * speed - 0.03 * speed + Math.sin(time * 2) * 0.015 * (1 - speed);
  r.body.rotation.x = speed * 0.14;
  r.body.rotation.y = s * 0.12 * speed;
  r.body.rotation.z = 0;
  if (r.head) {
    r.head.rotation.y = -s * 0.1 * speed;
    r.head.rotation.x = -speed * 0.08 + Math.sin(time * 2) * 0.02 * (1 - speed);
  }
}

// Tails and tail-chains swing behind the body: they react to turning and sway on their own.
function swingTail(segs, dt, time, turn, speed, amp = 0.18) {
  if (!segs) return;
  segs.forEach((g, i) => {
    const target =
      Math.sin(time * (3 + speed * 6) - i * 0.7) * amp * (0.5 + speed) - turn * 0.06 * (1 + i * 0.4);
    g.rotation.y += (clamp(target, -0.7, 0.7) - g.rotation.y) * (1 - Math.exp(-dt * (10 - i * 1.4)));
    g.rotation.x = Math.sin(time * 2 - i) * 0.04;
  });
}

// The nearest robot in front of us, for the head to look at.
function lookTarget(pos, yaw, range) {
  let best = null,
    bd = range;
  for (const b of game.bots) {
    if (b.state === 'dead') continue;
    const d = hdist(pos, b.pos);
    if (d < bd) ((bd = d), (best = b));
  }
  if (game.boss && game.boss.hp > 0 && hdist(pos, game.boss.pos) < range * 1.5) best = game.boss;
  if (!best) return 0;
  let a = Math.atan2(best.pos.x - pos.x, best.pos.z - pos.z) - yaw;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) < 1.6 ? clamp(a, -0.9, 0.9) : 0;
}

const ANIM = { yaw: 0, turn: 0, squash: 0, air: false, look: 0 };
function animatePlayer(dt, sp) {
  const r = P.rig;
  r.root.position.copy(P.pos);
  r.root.rotation.set(0, P.yaw, 0);
  // how fast we are turning, for leaning and the tail
  let dy = P.yaw - ANIM.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  ANIM.yaw = P.yaw;
  ANIM.turn += (clamp(dy / Math.max(dt, 1e-3), -8, 8) - ANIM.turn) * (1 - Math.exp(-dt * 10));
  // landing squash
  if (ANIM.air && P.onGround) ANIM.squash = Math.max(ANIM.squash, P.form === 'boulderback' ? 1 : 0.7);
  ANIM.air = !P.onGround;
  ANIM.squash = Math.max(0, ANIM.squash - dt * 5);

  poseReset(r);
  const speed = P.onGround ? Math.min(1, sp) : 0.2;
  const ph0 = P.walkPh;
  P.walkPh += dt * (P.form === 'zippit' ? 17 : P.form === 'boulderback' ? 7 : 10.5) * Math.min(1.3, 0.3 + sp);
  // a footstep each time a foot comes down
  if (
    Math.floor(P.walkPh / Math.PI) !== Math.floor(ph0 / Math.PI) &&
    P.onGround &&
    sp > 0.25 &&
    P.state === 'free'
  ) {
    SFX.step(P.form);
    if (P.form === 'boulderback') {
      shake(0.05);
      dust(P.pos, 3, 0.7);
    }
  }
  walkAnim(r, speed, P.walkPh, game.time, P.form === 'boulderback' ? 0.6 : 0.9);
  r.body.rotation.z = -ANIM.turn * 0.035 * speed; // lean into turns
  if (r.shell) r.shell.rotation.set(0, 0, 0);
  for (const l of [r.armL, r.armR, r.legL, r.legR]) l.visible = true;
  if (r.head) r.head.visible = true;
  r.root.scale.setScalar(1);
  // look at the nearest robot
  ANIM.look += (lookTarget(P.pos, P.yaw, 9) - ANIM.look) * (1 - Math.exp(-dt * 6));
  if (r.head) r.head.rotation.y += ANIM.look * 0.7;
  r.body.rotation.y += ANIM.look * 0.2;
  swingTail(r.tailSegs || r.segs, dt, game.time, ANIM.turn, speed);
  if (r.jaw) r.jaw.rotation.x = 0.05 + Math.sin(game.time * 1.7) * 0.04;
  let rate = 16;
  if (P.form === 'boulderback') r.head.position.z = 0.82;

  if (!P.onGround && P.state === 'free') {
    // airborne: tuck one leg, reach with the arms
    const up = P.vel.y > 0;
    r.legL.rotation.x = -0.9;
    r.legR.rotation.x = 0.2;
    if (r.legL.knee) {
      r.legL.knee.rotation.x = 1.4;
      r.legR.knee.rotation.x = up ? 0.4 : 0.9;
    }
    r.armL.rotation.x = r.armR.rotation.x = up ? -2.2 : -1.0;
    r.armL.rotation.z = -0.5;
    r.armR.rotation.z = 0.5;
    r.body.rotation.x = up ? -0.1 : 0.2;
  }
  switch (P.state) {
    case 'attack': {
      rate = 30;
      const T = COMBO_TIME[P.form],
        k = clamp(P.st / T, 0, 1),
        wind = k < 0.35,
        e = wind ? k / 0.35 : 1 - Math.min(1, (k - 0.35) / 0.65);
      const left = P.combo % 2;
      const arm = left ? r.armL : r.armR,
        other = left ? r.armR : r.armL,
        side = left ? 1 : -1;
      const last = P.combo === def().combo.length - 1;
      // plant the feet in a fighting stance
      r.legL.rotation.x = -0.35;
      r.legR.rotation.x = 0.3;
      if (r.legL.knee) r.legL.knee.rotation.x = r.legR.knee.rotation.x = 0.35;
      r.body.position.y = r.hip - 0.05;
      if (
        (P.form === 'magmaw' || P.form === 'boulderback') &&
        (last || (P.form === 'boulderback' && P.combo > 0))
      ) {
        // two-handed overhead smash
        const a = wind ? -2.9 * e : -2.9 + Math.min(1, (k - 0.35) / 0.25) * 3.4;
        r.armL.rotation.x = r.armR.rotation.x = a;
        if (r.armL.elbow) r.armL.elbow.rotation.x = r.armR.elbow.rotation.x = wind ? -1.2 : -0.2;
        r.body.rotation.x = wind ? -0.25 * e : 0.45;
      } else if (P.form === 'boulderback' && P.combo === 0) {
        // shell bash: lean back, then throw the whole body forward
        r.body.rotation.x = wind ? -0.35 : 0.55;
        r.head.position.z = 0.82 + (wind ? -0.1 : 0.3);
      } else {
        // a punch or claw swipe: pull the fist back, then drive it forward with the hips
        arm.rotation.x = wind ? 0.5 * e : -1.55;
        arm.rotation.z = side * (wind ? 0.2 : -0.25);
        if (arm.elbow) arm.elbow.rotation.x = wind ? -1.9 : -0.15 - (1 - e) * 0.2;
        other.rotation.x = -0.9;
        if (other.elbow) other.elbow.rotation.x = -1.7; // guard up
      }
      r.body.rotation.y = side * (wind ? -0.45 * e : 0.4);
      break;
    }
    case 'dodge':
      rate = 30;
      r.body.rotation.x = 1.0;
      r.legL.rotation.x = -1.2;
      r.legR.rotation.x = -0.9;
      if (r.legL.knee) r.legL.knee.rotation.x = r.legR.knee.rotation.x = 2;
      r.armL.rotation.x = r.armR.rotation.x = -1.2;
      r.root.scale.y = 0.85;
      break;
    case 'slam':
      r.armL.rotation.x = r.armR.rotation.x = -3;
      if (r.armL.elbow) r.armL.elbow.rotation.x = r.armR.elbow.rotation.x = -0.6;
      r.legL.rotation.x = r.legR.rotation.x = -0.8;
      if (r.legL.knee) r.legL.knee.rotation.x = r.legR.knee.rotation.x = 1.6;
      break;
    case 'land':
      rate = 40;
      r.armL.rotation.x = r.armR.rotation.x = 0.4;
      r.armL.rotation.z = -0.7;
      r.armR.rotation.z = 0.7;
      r.legL.rotation.x = r.legR.rotation.x = -0.7;
      if (r.legL.knee) r.legL.knee.rotation.x = r.legR.knee.rotation.x = 1.3;
      r.body.rotation.x = 0.4;
      r.body.position.y = r.hip - 0.28;
      break;
    case 'dash':
      r.body.rotation.x = 1.1;
      r.armL.rotation.x = r.armR.rotation.x = 1.2;
      r.root.scale.set(0.85, 0.85, 1.5);
      break;
    case 'roll':
      for (const l of [r.armL, r.armR, r.legL, r.legR]) l.visible = false;
      r.head.visible = false;
      r.body.position.y = 1.0;
      r.shell.rotation.x = P.st * 14;
      if (Math.random() < 0.4) sparks(P.pos.clone().setY(0.2), ['#c7ccd6', '#8a8f9a'], 2, 3, 0.15, 0.4);
      break;
    case 'hurt':
      rate = 40;
      r.body.rotation.x = -0.45;
      if (r.head) r.head.rotation.x = -0.4;
      r.armL.rotation.x = r.armR.rotation.x = -0.6;
      r.armL.rotation.z = -0.6;
      r.armR.rotation.z = 0.6;
      break;
    case 'morph': {
      const k = P.st / 0.6;
      r.root.rotation.y = P.yaw + k * 14;
      r.root.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.3);
      r.armL.rotation.x = -2.8;
      break;
    }
    case 'dead':
      rate = 6;
      r.body.rotation.x = -1.3;
      r.body.position.y = 0.3;
      r.armL.rotation.z = -1.2;
      r.armR.rotation.z = 1.2;
      break;
  }
  if (P.blocking) {
    r.armL.rotation.x = r.armR.rotation.x = -1.4;
    r.armL.rotation.z = 0.5;
    r.armR.rotation.z = -0.5;
    if (r.armL.elbow) r.armL.elbow.rotation.x = r.armR.elbow.rotation.x = -1.6;
  }
  poseBlend(r, dt, rate);
  // landing squash and stretch (applied after the blend so it stays snappy)
  if (ANIM.squash > 0 && P.state !== 'morph') {
    const q = ANIM.squash * 0.18;
    r.root.scale.set(
      r.root.scale.x * (1 + q * 0.5),
      r.root.scale.y * (1 - q),
      r.root.scale.z * (1 + q * 0.5),
    );
  }
  // blink while invulnerable after a hit, glow the Morphband when it is ready
  r.root.visible = !(P.hurtFlash > 0 && Math.floor(game.time * 30) % 2);
  if (P.rigs.kiro.crystal) {
    const ready = canMorph();
    P.rigs.kiro.crystal.emissiveIntensity = ready ? 2 + Math.sin(game.time * 8) : 0.3;
  }
}

function animateBot(b, dt) {
  const r = b.rig,
    t = b.t;
  r.root.position.copy(b.pos);
  r.root.rotation.set(0, b.yaw, 0);
  const sp = Math.hypot(b.vel.x, b.vel.z) / t.spd;
  const ph0 = b.ph;
  b.ph += dt * 10 * Math.min(1.2, 0.2 + sp);
  if (sp > 0.3 && Math.floor(b.ph / Math.PI) !== Math.floor(ph0 / Math.PI) && hdist(b.pos, P.pos) < 14)
    sfxAt(b.pos, SFX.botStep);
  poseReset(r);
  walkAnim(r, Math.min(1, sp), b.ph, game.time + b.ph, 0.7);
  // a slightly mechanical twitch in the head
  r.head.rotation.y += Math.sin(game.time * 1.3 + b.ph) > 0.97 ? 0.4 : 0;
  // a pure red at a moderate glow: brighter, the tone mapping washed the eye out to a flat peach disc
  r.eyeM.emissiveIntensity = b.state === 'windup' ? 2.6 + Math.sin(b.st * 40) * 1.2 : 1.5;
  r.eyeM.emissive.set(b.flash > 0 ? '#ffffff' : b.stun > 0 ? '#7fe9ff' : '#ff1206');
  let rate = 14;
  if (b.state === 'windup') {
    rate = 20;
    if (b.type === 'zapper') {
      r.armR.rotation.x = -1.5;
      if (r.armR.elbow) r.armR.elbow.rotation.x = -0.1;
    } else {
      r.armR.rotation.x = r.armL.rotation.x = -2.5;
      if (r.armL.elbow) r.armL.elbow.rotation.x = r.armR.elbow.rotation.x = -1.2;
      r.body.rotation.x = -0.3;
    }
  } else if (b.state === 'strike' && b.type !== 'zapper') {
    rate = 40;
    r.armR.rotation.x = r.armL.rotation.x = -1.1;
    if (r.armL.elbow) r.armL.elbow.rotation.x = r.armR.elbow.rotation.x = -0.1;
    r.body.rotation.x = 0.4;
  } else if (b.state === 'air' || b.state === 'getup') {
    rate = 20;
    r.body.rotation.x = b.state === 'air' ? -0.8 : -1.2 + b.st * 2;
    r.armL.rotation.x = r.armR.rotation.x = -2;
    r.legL.rotation.x = -0.5;
  } else if (b.state === 'stagger') {
    rate = 30;
    r.body.rotation.x = -0.45;
    r.head.rotation.x = -0.4;
    r.armL.rotation.z = -0.7;
    r.armR.rotation.z = 0.7;
  }
  if (b.flash > 0) {
    // flinch from a hit
    r.body.rotation.x -= 0.25;
    r.head.rotation.x -= 0.3;
    rate = 40;
  }
  poseBlend(r, dt, rate);
  if (b.stun > 0 && Math.random() < dt * 8) sparks(b.pos.clone().setY(1.6), ['#7fe9ff'], 2, 2, 0.08, 0.3);
  r.root.scale.setScalar(b.flash > 0 ? 1.06 : 1);
}
