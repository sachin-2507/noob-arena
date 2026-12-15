/* Animation: how Kiro, the creature forms and the Scrapbots move their bodies each frame.
   (Models are built in models.js; game logic lives in player.js and enemies.js.) */

/* A simple walk / idle animation shared by every two-legged model.
   speed 0..1, ph = walk phase, breathe = time. */
function walkAnim(r, speed, ph, time, swing = 0.9) {
  const s = Math.sin(ph) * swing * speed;
  r.legL.rotation.x = s;
  r.legR.rotation.x = -s;
  r.armL.rotation.x = -s * 0.8;
  r.armR.rotation.x = s * 0.8;
  r.armL.rotation.z = r.armR.rotation.z = 0;
  r.body.position.y = r.hip + Math.abs(Math.cos(ph)) * 0.08 * speed + Math.sin(time * 2) * 0.02 * (1 - speed);
  r.body.rotation.x = speed * 0.12;
  r.body.rotation.z = 0;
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

function animateBot(b, dt) {
  const r = b.rig,
    t = b.t;
  r.root.position.copy(b.pos);
  r.root.rotation.set(0, b.yaw, 0);
  const sp = Math.hypot(b.vel.x, b.vel.z) / t.spd;
  b.ph += dt * 10 * Math.min(1.2, sp);
  walkAnim(r, Math.min(1, sp), b.ph, game.time + b.ph, 0.7);
  r.eyeM.emissiveIntensity = b.state === 'windup' ? 4 + Math.sin(b.st * 40) * 2 : 2.2;
  r.eyeM.emissive.set(b.flash > 0 ? '#ffffff' : b.stun > 0 ? '#7fe9ff' : '#ff2a2a');
  if (b.state === 'windup') {
    if (b.type === 'zapper') r.armR.rotation.x = -1.5;
    else {
      r.armR.rotation.x = r.armL.rotation.x = -2.4;
      r.body.rotation.x = -0.25;
    }
  } else if (b.state === 'strike' && b.type !== 'zapper') {
    r.armR.rotation.x = r.armL.rotation.x = -1.2;
    r.body.rotation.x = 0.35;
  } else if (b.state === 'air' || b.state === 'getup') {
    r.body.rotation.x = b.state === 'air' ? -0.8 : -1.2 + b.st * 2;
  } else if (b.state === 'stagger') r.body.rotation.x = -0.4;
  if (b.stun > 0 && Math.random() < dt * 8) sparks(b.pos.clone().setY(1.6), ['#7fe9ff'], 2, 2, 0.08, 0.3);
  r.root.scale.setScalar(b.flash > 0 ? 1.08 : 1);
}
