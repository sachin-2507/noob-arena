/* What everybody's body is doing right now: picks the pose for the state Kiro, a creature or a robot is in and hands
   it to whatever moves the bones (motion.js, models.js). */

/** The nearest robot in front of us, for the head to turn to: [how far round, how far up]. */
function lookTarget(pos, yaw, range, eye) {
  let best = null,
    bd = range;
  for (const b of game.bots) {
    if (b.state === 'dead') continue;
    const d = hdist(pos, b.pos);
    if (d < bd) ((bd = d), (best = b));
  }
  let up = 1.5;
  if (game.boss && game.boss.hp > 0 && hdist(pos, game.boss.pos) < range * 1.8) {
    best = game.boss;
    up = 5.5;
  }
  if (!best) return [0, 0];
  const a = angDiff(yaw, Math.atan2(best.pos.x - pos.x, best.pos.z - pos.z));
  if (Math.abs(a) > 1.7) return [0, 0];
  const e = Math.atan2(best.pos.y + up - pos.y - eye, Math.max(1.5, hdist(pos, best.pos)));
  return [clamp(a, -1, 1), clamp(e, -0.35, 0.6)];
}

const ANIM = { yaw: 0, air: false, vy: 0 };
const POSE = MOTION.ACT;
// (the band is on the arm the poses call R, so the morph is played the other way round)
POSE.kiro.morphR = POSE.kiro.morph.map(([t, p, how]) => [t, MOTION.mirror(p), how]);
const smooth = (k) => k * k * (3 - 2 * k);

/** Which key poses this hit of the chain is, and what the body does besides. */
function attackPose(form, combo, last) {
  const A = POSE[form];
  if (last && A.big) return A.big;
  return A.hit[combo % A.hit.length];
}

function animatePlayer(dt, sp) {
  const r = P.rig;
  const w = r.walk;
  const A = POSE[P.form];
  const turn = angDiff(ANIM.yaw, P.yaw) / Math.max(dt, 1e-3);
  ANIM.yaw = P.yaw;
  if (ANIM.air && P.onGround) w.bump(clamp(-ANIM.vy * 0.17, 0.6, 3.4));
  ANIM.air = !P.onGround;
  if (!P.onGround) ANIM.vy = P.vel.y;
  const eye = def().height * 0.85;
  const [look, lookUp] = P.state === 'dead' ? [0, 0] : lookTarget(P.pos, P.yaw, 11, eye);
  const o = { vx: P.vel.x, vz: P.vel.z, yaw: P.yaw, turn, look, lookUp, rate: 16, feet: 1, arms: 1 };
  const to = Object.assign(w.to, w.base);
  const act = (list, k, rate = 30) => {
    MOTION.keys(to, w.base, list, clamp(k, 0, 1));
    o.feet = o.arms = 0;
    o.rate = rate;
  };
  const hold = (pose, rate = 16) => {
    Object.assign(to, pose);
    o.feet = o.arms = 0;
    o.rate = rate;
  };
  P.roarT = Math.max(0, (P.roarT || 0) - dt);
  switch (P.state) {
    case 'attack': {
      const k = P.st / COMBO_TIME[P.form];
      const last = P.combo === def().combo.length - 1;
      act(attackPose(P.form, P.combo, last), k, P.form === 'zippit' ? 48 : 34);
      // the gecko ends its chain with a lash of the tail, all the way round
      if (last && P.form === 'zippit') to.spin = Math.PI * 2 * smooth(clamp(k * 1.05, 0, 1));
      break;
    }
    case 'dodge':
      act(A.dodge, P.st / 0.3, 34);
      break;
    case 'slam':
      hold(P.vel.y > 0 ? A.rise : A.dive, P.vel.y > 0 ? 14 : 24);
      break;
    case 'land':
      act(A.land, P.st / 0.35, 40);
      break;
    case 'dash':
      hold(A.dash, 40);
      break;
    case 'roll':
      Object.assign(to, { tuck: 1 });
      o.feet = o.arms = 0;
      o.rate = 18;
      w.rolled = (w.rolled || 0) + (Math.hypot(P.vel.x, P.vel.z) / 1.1) * dt;
      break;
    case 'hurt':
      act(A.hurt, P.st / 0.35, 40);
      break;
    case 'morph':
      act(A.morphR, P.st / 0.6, 22);
      break;
    case 'dead':
      act(A.dead, P.st / 1.1, 20);
      break;
    default:
      if (P.blocking) {
        hold(A.block, 26);
        o.feet = 0.8;
      } else if (!P.onGround) {
        hold(P.vel.y > 1 ? A.up : A.fall, 12);
      } else if (P.roarT > 0) {
        // the first moment in a new body
        MOTION.keys(to, w.base, A.roar, 1 - P.roarT / P.roarFor);
        o.feet = 1;
        o.arms = clamp(sp * 1.2, 0, 0.85);
        o.rate = 16;
      } else if (P.form === 'kiro')
        o.mode =
          sp > 0.5 ? 'run' : sp > 0.06 ? 'walk' : game.state === 'menu' || !game.bots.length ? 'idle' : null;
  }
  if (P.state !== 'roll') w.rolled = 0;
  w.squint = P.state === 'attack' || P.state === 'hurt' || P.state === 'slam' ? 1 : 0;

  /* size and light: a creature bursts out of a glow, a blow lights it up for a blink */
  P.pop = Math.max(0, (P.pop || 0) - dt * 2.4);
  r.root.scale.setScalar(r.scale * (1 - 0.3 * P.pop * P.pop * Math.cos(P.pop * 5)));
  const hurt = P.hurtFlash > 0 ? P.hurtFlash / 0.3 : 0;
  if (P.state === 'morph') r.glow(Math.pow(P.st / 0.6, 2) * 1.5);
  else r.glow(Math.max(P.pop * P.pop * 2.2, hurt * hurt * 0.5), hurt > 0 && !P.pop);

  w.update(dt, P.pos, o);
  P.rigs.kiro.crystal.emissiveIntensity = canMorph()
    ? 2.4 + Math.sin(game.time * 5) * 1.1
    : P.state === 'morph'
      ? 9
      : 0.12;
}
/** Feet of whoever we are: sound, dust, and the ground shaking under the heavy ones. */
function footfall(side, v) {
  if (!P.onGround || P.state !== 'free' || game.state === 'menu') return;
  SFX.step(P.form);
  if (P.form === 'kiro') return;
  const s = side * (P.form === 'zippit' ? 0.1 : 0.4);
  const p = { x: P.pos.x + Math.cos(P.yaw) * s, y: 0.1, z: P.pos.z - Math.sin(P.yaw) * s };
  if (P.form === 'boulderback') {
    shake(0.09);
    dust(p, 4, 0.6);
  } else if (v > 5)
    puffs.add(p, '#a3937f', {
      n: 1,
      size: P.form === 'magmaw' ? 0.5 : 0.25,
      grow: 2.6,
      life: 0.6,
      alpha: 0.22,
      speed: 0.4,
      rise: 0.4,
    });
}

const EYE = { red: REAL.C('#ff1408'), cut: REAL.C('#ffb020'), dizzy: REAL.C('#58d8ff') };

function animateBot(b, dt) {
  const r = b.rig;
  const w = r.walk;
  const A = POSE[b.type];
  const Q = MOTION.BOT;
  if (!w.onStep)
    w.onStep = (side, v) => {
      if (b.state === 'chase' && v > 0.7 && hdist(b.pos, P.pos) < 16)
        sfxAt(b.pos, b.type === 'shield' ? SFX.heavyStep : SFX.botStep);
    };
  const turn = b.yaw0 === undefined ? 0 : angDiff(b.yaw0, b.yaw) / Math.max(dt, 1e-3);
  b.yaw0 = b.yaw;
  const o = { vx: b.vel.x, vz: b.vel.z, yaw: b.yaw, turn, rate: 14, feet: 1, arms: 1 };
  const to = Object.assign(w.to, w.base);
  const act = (list, k, rate) => {
    MOTION.keys(to, w.base, list, clamp(k, 0, 1));
    o.feet = o.arms = 0;
    o.rate = rate;
  };
  const T = WINDUP[b.type];
  let eyeK = 1.7;
  let eye = EYE.red;
  switch (b.state) {
    case 'drop':
      Object.assign(to, Q.drop);
      o.feet = o.arms = 0;
      break;
    case 'windup':
      act(b.hand && A.wind2 ? A.wind2 : A.wind, b.st / T, 22);
      eyeK = 2.4 + 5 * Math.max(0, Math.sin(b.st * 26)) * (b.st / T);
      eye = EYE.cut;
      break;
    case 'strike':
      act(b.hand && A.blow2 ? A.blow2 : A.blow, b.st / 0.5, 44);
      eyeK = 4;
      break;
    case 'air':
      Object.assign(to, Q.air);
      o.feet = o.arms = 0;
      o.rate = 11;
      break;
    case 'getup':
      act(Q.up, b.st / 0.6, 18);
      break;
    case 'stagger':
      act(A.hurt, b.st / 0.3, 36);
      break;
    default:
      if (b.stun > 0) {
        Object.assign(to, Q.stun);
        o.feet = o.arms = 0;
        o.rate = 9;
        to.hz += Math.sin(game.time * 23) * 0.05;
      } else {
        const a = angDiff(b.yaw, Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z));
        o.look = clamp(a, -0.9, 0.9);
      }
  }
  w.update(dt, b.pos, o);
  const u = r.u;
  if (b.stun > 0) {
    eye = EYE.dizzy;
    eyeK = Math.random() < 0.4 ? 0.2 : 2;
    if (Math.random() < dt * 9) {
      const p = b.pos.clone().add(new V3(rand(-0.4, 0.4), rand(0.5, 1.8), rand(-0.4, 0.4)));
      sparks(p, ['#8fe6ff', '#ffffff'], 4, 3, 0.09, 0.3);
      if (Math.random() < 0.4)
        beam(
          p,
          p.clone().add(new V3(rand(-0.6, 0.6), rand(-0.6, 0.6), rand(-0.6, 0.6))),
          '#8fe6ff',
          0.08,
          0.12,
        );
    }
  }
  u.eye.value.lerp(eye, 0.3);
  u.eyeK.value += (eyeK - u.eyeK.value) * 0.4;
  u.flash.value = b.flash > 0 ? b.flash / 0.12 : 0;
  // damage shows: a hurt robot smokes
  if (b.hp < b.t.hp * 0.45 && b.state !== 'drop' && Math.random() < dt * 7)
    puffs.add(
      { x: b.pos.x - Math.sin(b.yaw) * 0.3, y: b.pos.y + 1.35, z: b.pos.z - Math.cos(b.yaw) * 0.3 },
      '#2c2a29',
      { n: 1, size: 0.28, grow: 3.4, life: 1.1, alpha: 0.42, speed: 0.25, rise: 1.3 },
    );
}

const CORE = { shut: REAL.C('#16808f'), open: REAL.C('#48ecff') };
function animateBoss(b, dt) {
  const r = b.rig;
  const w = r.walk;
  const A = POSE.titan;
  if (!w.onStep)
    w.onStep = (side) => {
      if (!b.alive || b.state !== 'walk') return;
      SFX.titanStep();
      const near = clamp(1 - (hdist(b.pos, P.pos) - 6) / 26, 0.15, 1);
      shake(0.5 * near);
      const p = new V3(b.pos.x + Math.cos(b.yaw) * side * 1, 0, b.pos.z - Math.sin(b.yaw) * side * 1);
      dust(p, 7, 1.5);
      scorch(p, 1.5);
    };
  const turn = b.yaw0 === undefined ? 0 : angDiff(b.yaw0, b.yaw) / Math.max(dt, 1e-3);
  b.yaw0 = b.yaw;
  const v = b.v || 0;
  const o = { vx: Math.sin(b.yaw) * v, vz: Math.cos(b.yaw) * v, yaw: b.yaw, turn, rate: 9, feet: 1, arms: 1 };
  const to = Object.assign(w.to, w.base);
  const act = (list, k, rate = 14, feet = 0) => {
    MOTION.keys(to, w.base, list, k);
    o.feet = feet;
    o.arms = 0;
    o.rate = rate;
  };
  const hold = (pose, rate) => {
    Object.assign(to, pose);
    o.feet = o.arms = 0;
    o.rate = rate;
  };
  switch (b.state) {
    case 'intro': {
      const since = b.landT === undefined ? -1 : b.st - b.landT;
      if (since < 0) hold(A.fall, 12);
      else if (since < 0.7) hold(A.land, 24);
      else act(A.roar, clamp((since - 0.7) / 1.3, 0, 1), 10);
      break;
    }
    case 'stomp':
      act(A.stomp, Math.min(1.3, b.st / 0.95), b.st > 0.9 ? 30 : 12);
      break;
    case 'kneel':
      hold(A.kneel, 7);
      to.hz += Math.sin(game.time * 17) * 0.02;
      if (b.st > 2.6) o.rate = 5;
      break;
    case 'missiles':
      act(A.missiles, clamp(b.st / 1.4, 0, 1), 12);
      break;
    case 'sweep':
      act(A.sweep, clamp(b.st / 1.55, 0, 1), b.st > 0.7 ? 26 : 12);
      break;
    case 'roar':
      act(A.roar, clamp(b.st / 1.6, 0, 1), 10);
      break;
    case 'dying':
      act(A.dying, clamp(b.st / 2.6, 0, 1), 8);
      break;
    default: {
      const a = angDiff(b.yaw, Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z));
      o.look = clamp(a, -0.8, 0.8);
      o.lookUp = -0.25;
    }
  }
  w.update(dt, b.pos, o);
  const u = r.u;
  const open = b.state === 'kneel';
  const angry = b.state === 'stomp' || b.state === 'sweep' || b.state === 'missiles' || b.state === 'roar';
  u.core.value.lerp(open ? CORE.open : CORE.shut, 0.12);
  const coreK = b.alive ? (open ? 4.5 + Math.sin(game.time * 12) * 1.6 : 0.7) : Math.random() * 5;
  u.coreK.value += (coreK - u.coreK.value) * 0.25;
  u.eyeK.value += ((angry ? 5 : 2) - u.eyeK.value) * 0.2;
  u.flash.value = b.flash > 0 ? b.flash / 0.1 : 0;
  // smoke from the exhausts, and from everywhere once it is badly hurt
  if (Math.random() < dt * (b.phase === 2 ? 16 : 7)) {
    const back = new V3(
      b.pos.x - Math.sin(b.yaw) * 0.9,
      b.pos.y + (open ? 6 : 7.6),
      b.pos.z - Math.cos(b.yaw) * 0.9,
    );
    puffs.add(back, b.phase === 2 ? '#211e1c' : '#4a4643', {
      n: 1,
      size: 0.7,
      grow: 3.4,
      life: 1.6,
      alpha: 0.4,
      speed: 0.4,
      rise: 2.4,
      spread: 1.4,
    });
    if (b.phase === 2 && Math.random() < 0.3) sparks(back, ['#ffb04a', '#ff6a1e'], 6, 5, 0.12, 0.5);
  }
}

/** The title screen: Kiro waits by the fountain, the three he can turn into round him. */
const CAST = [
  ['magmaw', -2.35, -1.5, 0.42],
  ['boulderback', 2.45, -1.9, -0.42],
  ['zippit', 1.35, 0.55, -0.5],
];
const TITLE = { x: 0, z: 12.5, yaw: 0 };
function animateTitle(dt, t) {
  const at = new V3();
  for (const [id, x, z, ry] of CAST) {
    const r = P.rigs[id];
    r.root.visible = true;
    r.root.scale.setScalar(r.scale);
    r.glow(0);
    const w = r.walk;
    Object.assign(w.to, w.base);
    const turn = Math.sin(t * 0.37 + x) * 0.35;
    // now and then one of them roars
    const k = ((t * 0.09 + x * 0.21 + 3) % 1) * 11;
    let arms = 1;
    if (k < 1.5) {
      MOTION.keys(w.to, w.base, POSE[id].roar, k / 1.5);
      arms = 0;
    }
    w.squint = 0;
    w.update(dt, at.set(TITLE.x + x, 0, TITLE.z + z), {
      vx: 0,
      vz: 0,
      yaw: ry,
      look: turn,
      rate: 9,
      arms,
      feet: 1,
    });
  }
  const k = P.rigs.kiro;
  k.root.visible = true;
  k.root.scale.setScalar(k.scale);
  k.glow(0);
  k.crystal.emissiveIntensity = 2.4 + Math.sin(t * 2.4) * 1.1;
  // at ease, one arm up in front with the Morphband on it; now and then he looks down at it
  const down = clamp(Math.sin(t * 0.42) * 3 - 1.7, 0, 1);
  const breath = Math.sin(t * 1.7);
  Object.assign(k.walk.to, k.walk.base, {
    y: -0.012,
    lean: 0.01 + breath * 0.008,
    twist: 0.1,
    aRu: 0.42 + down * 0.22 + breath * 0.012,
    aRe: 1.35 + down * 0.35,
    aRo: 0.16,
    aLu: 0.02,
    aLe: 0.3 + breath * 0.02,
    aLo: 0.14,
    fRz: 0.05,
    fLz: -0.03,
    fRx: 0.05,
    fLx: 0.03,
    hy: 0,
  });
  k.walk.update(dt, at.set(TITLE.x - 0.35, 0, TITLE.z + 0.6), {
    yaw: 0.22,
    look: down ? 0.35 : Math.sin(t * 0.3) * 0.3,
    lookUp: -0.5 * down,
    rate: 4,
  });
}
