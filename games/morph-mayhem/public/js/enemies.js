/* Vexx's robots: Scrapbots, Zappers, Shieldbots and the Junk Titan, plus their bolts and the pickups they drop. */

const SCRAP = {
  grunt: ['#c25a24', '#8a4a28', '#4a4a4c', '#8b8780'],
  zapper: ['#5f8a80', '#c9c4b4', '#4a4a4c', '#7a5a3a'],
  shield: ['#4c5a38', '#3c442e', '#4a4a4c', '#8b8780'],
  titan: ['#a8382a', '#2f6f68', '#c98f2a', '#4a4a4c', '#8b8780'],
};
const WINDUP = { grunt: 0.55, zapper: 0.8, shield: 0.7 }; // seconds of warning before each kind strikes

/* ---------- wrecks: what is left of a robot lies about for a while ---------- */
const wrecks = [];
function addWreck(r, end, free) {
  wrecks.push({ r, t: 0, end, free });
  while (wrecks.length > (HQ ? 9 : 5)) endWreck(wrecks.shift());
}
const endWreck = (w) => {
  if (w.free) MECH.free(w.r);
};
const clang = (p, v) => {
  if (v > 3.5) sfxAt(new V3(p.x, 0, p.z), SFX.debris);
};
function updateWrecks(dt) {
  for (let i = wrecks.length - 1; i >= 0; i--) {
    const w = wrecks[i];
    w.t += dt;
    if (w.t > w.end) {
      endWreck(w);
      wrecks.splice(i, 1);
      continue;
    }
    MECH.fall(w.r, dt, w.t, clang);
    if (w.free && w.t < 2.2 && Math.random() < dt * 9 && w.r.wreck.length) {
      const b = pick(w.r.wreck).b;
      const p = b.getWorldPosition(new V3());
      puffs.add(p, '#2a2624', { n: 1, size: 0.35, grow: 3, life: 1.1, alpha: 0.4, speed: 0.3, rise: 1.2 });
      if (Math.random() < 0.3) sparks(p, ['#ffb04a', '#ffe0a0'], 4, 3, 0.09, 0.35);
    }
  }
}
function clearWrecks() {
  for (const w of wrecks) endWreck(w);
  wrecks.length = 0;
}

// where a robot is about to land: its shadow on the ground, and a thin line of light round it
const MARKER_GEO = new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2);
const MARKER_TEX = REAL.canvas(256, 256, (g, W) => {
  const c = W / 2;
  const l = g.createRadialGradient(c, c, 0, c, c, c * 0.8);
  l.addColorStop(0, 'rgba(0,0,0,.75)');
  l.addColorStop(0.5, 'rgba(0,0,0,.45)');
  l.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = l;
  g.fillRect(0, 0, W, W);
  g.strokeStyle = 'rgba(255,58,30,.95)';
  g.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(c, c, c * 0.86, (i * Math.PI) / 2 + 0.2, (i * Math.PI) / 2 + 1.37);
    g.stroke();
  }
});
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
// where a rocket will come down: a thin hot ring with marks, and a glow that spreads until it hits
const TARGET_RING = new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2),
  TARGET_TEX = REAL.canvas(256, 256, (g, W) => {
    g.translate(W / 2, W / 2);
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, W * 0.455, 0, 7);
    g.stroke();
    g.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(W * 0.35, 0);
      g.lineTo(W * 0.47, 0);
      g.stroke();
    }
  }),
  TARGET_FILL_M = new THREE.MeshBasicMaterial({
    color: REAL.C('#ff2408', 1.5),
    map: REAL.canvas(128, 128, (g, W) => {
      const l = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      l.addColorStop(0, 'rgba(255,255,255,.06)');
      l.addColorStop(0.8, 'rgba(255,255,255,.2)');
      l.addColorStop(0.96, 'rgba(255,255,255,.42)');
      l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l;
      g.fillRect(0, 0, W, W);
    }),
    transparent: true,
    depthWrite: false,
  });
function freeTarget(q) {
  scene.remove(q.m, q.fill);
  q.m.material.dispose();
  if (q.rocket) {
    scene.remove(q.rocket);
    ROCKETS.push(q.rocket);
  }
  q.rocket = null;
}
const ROCKETS = [];
const rocketShape = () => {
  const b = new REAL.Batch();
  const M = REAL.vm('paint', { rough: 0.45, metal: 0.4, tile: 0.6 });
  const S = REAL.vm('steel', { rough: 0.4, metal: 0.9, tile: 0.5 });
  b.cyl(M, 0, 0, 0, 0.13, 0.13, 0.9, '#a8a294', 14);
  b.cyl(M, 0, 0.6, 0, 0.02, 0.13, 0.32, '#a8382a', 14);
  b.cyl(S, 0, -0.5, 0, 0.12, 0.08, 0.12, '#3a3a3c', 14);
  for (let i = 0; i < 4; i++) {
    b.at(0, -0.34, 0, (i * Math.PI) / 2);
    b.box(S, 0.2, 0, 0, 0.18, 0.24, 0.02, '#5a5a5c');
    b.pop();
  }
  b.cyl(REAL.glowMat(5), 0, -0.57, 0, 0.09, 0.02, 0.05, '#ffb060', 12);
  return b.build();
};
let rocketProto;
const _up = new V3(0, 1, 0);
/** Up out of its pod with a tail of smoke, over the top, and down on its mark. */
function flyRocket(q, dt) {
  if (q.t < 0) return;
  if (!q.rocket) {
    q.rocket = ROCKETS.pop() || (rocketProto ||= rocketShape()).clone();
    scene.add(q.rocket);
    sfxAt(q.from, SFX.rocket);
    flash(q.from, '#ffb469', 1.2, 0.18);
    fire(q.from, 0.7, 3);
    q.at = q.from.clone();
  }
  const u = q.t / q.T;
  const [a, b] = [q.from, q.p];
  const p = new V3(lerp(a.x, b.x, u * u), 0, lerp(a.z, b.z, u * u));
  p.y = lerp(a.y, b.y, u) + 4 * u * (1 - u) * 17;
  const v = p.clone().sub(q.at);
  if (v.lengthSq() > 1e-6) q.rocket.quaternion.setFromUnitVectors(_up, v.normalize());
  // (its tail, laid along the way it came this moment)
  for (let i = 0; i < (HQ ? 3 : 1); i++) {
    const s = q.at.clone().lerp(p, i / 3);
    puffs.add(s, '#8d8882', { n: 1, size: 0.3, grow: 2.8, life: 0.75, alpha: 0.32, speed: 0.25, rise: 0.1 });
  }
  puffs.add(p, '#ff8a2e', { n: 1, size: 0.45, grow: 0.6, life: 0.12, alpha: 0.1, speed: 0, rise: 0, hot: 6 });
  q.at.copy(p);
  q.rocket.position.copy(p);
}
function spawnBot(type) {
  const t = BOTS[type],
    rig = makeBot(type);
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
    new THREE.MeshBasicMaterial({ map: MARKER_TEX, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  b.marker.position.set(p.x, 0.03, p.z);
  b.marker.renderOrder = 1;
  b.marker.scale.setScalar(type === 'shield' ? 1.3 : 1);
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
      e.pos.clone().add(new V3(Math.sin(e.yaw) * 0.9, 1.2, Math.cos(e.yaw) * 0.9)),
      ['#ffd9a0', '#ffffff', '#ffb04a'],
      18,
      8,
      0.1,
      0.35,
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
  const b = e.rig.shield;
  if (b) {
    // knocked off its arm: it spins away over the ground
    const p = new V3();
    e.rig.root.updateMatrixWorld(true);
    b.getWorldPosition(p);
    scene.attach(b);
    b.visible = false; // (no part of the robot any more)
    const a = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
    const piece = {
      b,
      r: 0.08,
      v: new V3(Math.sin(a) * 6 + rand(-2, 2), rand(6, 9), Math.cos(a) * 6 + rand(-2, 2)),
      w: new V3(rand(-7, 7), rand(-4, 4), rand(-7, 7)),
      rest: 0,
    };
    addWreck({ wreck: [piece], u: { char: { value: 0 } } }, 5, false);
    scrap(p, SCRAP.shield, 12);
    sparks(p, ['#ffb04a', '#ffffff'], 26, 11, 0.13, 0.5);
    flash(p, '#ffd9a0', 1.6, 0.2);
  }
  pop(e.pos.clone().setY(3), 'SHIELD BROKEN!', 'big');
  sfxAt(e.pos, SFX.crunch);
  shake(0.4);
}
function killBot(e) {
  e.state = 'dead';
  e.st = 0;
  game.kos++;
  game.score += e.t.score;
  const c = e.pos.clone().setY(Math.max(1, e.pos.y + 1));
  // comes apart the way the blow went
  const r = e.rig;
  MECH.wreck(r, Math.atan2(e.vel.x, e.vel.z), clamp(Math.hypot(e.vel.x, e.vel.z) / 9, 0.65, 1.5));
  addWreck(r, 5.4, true);
  scrap(c, SCRAP[e.type], 12);
  sparks(c, ['#ffb04a', '#ff6a1e', '#fff0c8'], 26, 10, 0.13, 0.55);
  fire(c, 1, 7);
  flash(c, '#ffb469', 2, 0.24);
  scorch(e.pos, 1.3);
  sfxAt(c, SFX.wreck);
  const k = Math.random();
  if (k < 0.3) dropPickup(c, 'energy');
  else if (k < 0.48) dropPickup(c, 'hp');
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

function windUp(b) {
  b.state = 'windup';
  b.st = 0;
  b.hand = !b.hand; // the other fist this time
  sfxAt(b.pos, b.type === 'zapper' ? SFX.charge : SFX.servo);
}
/** Where a Zapper's shot leaves its gun. */
function muzzle(b, out) {
  const D = b.rig.D;
  if (!D.muzzle) return out.copy(b.pos).add(new V3(Math.sin(b.yaw) * 0.9, 1.1, Math.cos(b.yaw) * 0.9));
  const bone = b.rig.by[D.muzzleOn];
  const at = b.rig.spec[D.muzzleOn].p;
  bone.updateWorldMatrix(true, false);
  return out
    .set(D.muzzle[0] - at[0], D.muzzle[1] - at[1], D.muzzle[2] - at[2])
    .applyMatrix4(bone.matrixWorld);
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
      b.marker.material.opacity = 0.35 + (1 - b.pos.y / 14) * 0.65;
      if (Math.random() < dt * 34)
        puffs.add(b.pos.clone().add(new V3(rand(-0.3, 0.3), 1.5, rand(-0.3, 0.3))), '#5a5652', {
          n: 1,
          size: 0.4,
          grow: 2.6,
          life: 0.6,
          alpha: 0.32,
          speed: 0.2,
          rise: 0.4,
        });
      if (b.pos.y <= 0) {
        b.pos.y = 0;
        removeMarker(b);
        b.state = 'chase';
        b.st = 0;
        b.rig.walk.bump(3.2);
        sparks(b.pos.clone().setY(0.1), ['#ffb04a', '#fff0c8'], 12, 6, 0.1, 0.35);
        dust(b.pos, 10, 1.1);
        scorch(b.pos, b.type === 'shield' ? 1.7 : 1.3);
        shake(0.16);
        sfxAt(b.pos, SFX.landed);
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
        sparks(b.pos.clone().setY(0.1), ['#ffb04a', '#fff0c8'], 8, 4, 0.08, 0.3);
        dust(b.pos, 6, 0.8);
        sfxAt(b.pos, SFX.debris);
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
          windUp(b);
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
      } else if (b.cd <= 0) windUp(b);
      if (Math.random() < dt * 0.3) b.strafe *= -1;
      break;
    }
    case 'windup': {
      spd = 0;
      const T = WINDUP[b.type];
      if (b.type === 'zapper' && Math.random() < dt * 26) {
        // it draws the charge in
        const p = muzzle(b, new V3());
        sparks(p, ['#8fe6ff', '#ffffff'], 2, 1.6, 0.08, 0.2);
        if (b.st > T * 0.5)
          beam(
            p,
            p.clone().add(new V3(rand(-0.35, 0.35), rand(-0.35, 0.35), rand(-0.35, 0.35))),
            '#8fe6ff',
            0.06,
            0.09,
          );
      }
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
            sparks(P.pos.clone().setY(1.2), ['#ffffff', '#ffcc7a'], 12, 6);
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

/* ---------- Zapper bolts: balls of lightning that crawl and spit ---------- */
const SHOTS = [];
function boltMesh() {
  const m = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  m.material.color.copy(REAL.C('#7fdcff', 3.4));
  m.renderOrder = 9;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial());
  core.material.color.setRGB(3, 3.6, 4);
  m.core = core;
  return m;
}
function shootBolt(b, from, dir, speed = 15, dmg) {
  const p = from || muzzle(b, new V3());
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
  const m = SHOTS.pop() || boltMesh();
  m.position.copy(p);
  m.core.position.copy(p);
  scene.add(m, m.core);
  game.shots.push({ m, v, life: 3, dmg: dmg || (b ? b.t.dmg : 10), arc: 0 });
  flash(p, '#8fe6ff', 0.9, 0.16);
  sparks(p, ['#8fe6ff', '#ffffff'], 10, 5, 0.09, 0.25);
  sfxAt(p, SFX.laser);
}
function endShot(s) {
  scene.remove(s.m, s.m.core);
  SHOTS.push(s.m);
}
function updateShots(dt) {
  for (let i = game.shots.length - 1; i >= 0; i--) {
    const s = game.shots[i];
    s.life -= dt;
    s.m.position.addScaledVector(s.v, dt);
    const p = s.m.position;
    s.m.core.position.copy(p);
    s.m.scale.setScalar(rand(0.85, 1.25));
    s.m.material.rotation = rand(0, 6);
    if ((s.arc -= dt) < 0) {
      s.arc = 0.05;
      const q = p.clone().addScaledVector(s.v, -0.035);
      beam(p.clone(), q.add(new V3(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4))), '#8fe6ff', 0.07, 0.1);
      sparks(p, ['#8fe6ff'], 1, 1.4, 0.08, 0.25);
    }
    const c = P.pos.clone().setY(P.pos.y + def().height * 0.5);
    let gone = s.life <= 0 || p.y < 0 || Math.abs(p.x) > ARENA + 4 || Math.abs(p.z) > ARENA + 4;
    if (!gone && p.distanceTo(c) < def().radius + 0.45) {
      hurtPlayer(s.dmg, p, 5);
      gone = true;
    }
    if (gone) {
      sparks(p, ['#8fe6ff', '#ffffff'], 18, 6, 0.1, 0.35);
      flash(p, '#8fe6ff', 1.2, 0.18);
      endShot(s);
      game.shots.splice(i, 1);
    }
  }
}

/* ---------- pickups: a repair cell (red) and a charge cell (cyan) out of a robot's chest ---------- */
const cell = (() => {
  const kinds = {};
  return (kind) => {
    if (!kinds[kind]) {
      const b = new REAL.Batch();
      const M = REAL.vm('steel', { rough: 0.35, metal: 0.9, tile: 0.5 });
      const G = REAL.glowMat(kind === 'hp' ? 2.4 : 2.6);
      const tint = kind === 'hp' ? '#ff3a3f' : '#38e0f5';
      b.cyl(G, 0, 0, 0, 0.125, 0.125, 0.3, tint, 16);
      for (const s of [-1, 1]) {
        b.cyl(M, 0, s * 0.185, 0, 0.165, 0.165, 0.08, '#8d8a84', 16);
        b.cyl(M, 0, s * 0.24, 0, 0.1, 0.1, 0.05, '#4a4a4c', 12);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        b.bar(
          M,
          [Math.cos(a) * 0.15, -0.17, Math.sin(a) * 0.15],
          [Math.cos(a) * 0.15, 0.17, Math.sin(a) * 0.15],
          0.013,
          '#5a5a5c',
          6,
        );
      }
      kinds[kind] = { shape: b.build(), tint };
    }
    const g = kinds[kind].shape.clone();
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    halo.material.color.copy(REAL.C(kinds[kind].tint, 0.8));
    halo.scale.setScalar(1.5);
    g.add(halo);
    g.halo = halo;
    return g;
  };
})();
const spareCells = { hp: [], energy: [] };
function endPickup(o) {
  scene.remove(o.m);
  spareCells[o.kind].push(o.m);
}
function dropPickup(p, kind) {
  const m = spareCells[kind].pop() || cell(kind);
  m.position.copy(p).setY(1);
  m.rotation.set(0.35, rand(0, 6), 0.2);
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
    p.x = clamp(p.x, -ARENA, ARENA);
    p.z = clamp(p.z, -ARENA, ARENA);
    if (p.y < 0.7 && o.vel.y < 0) {
      p.y = 0.7;
      o.vel.y = 0;
    }
    o.m.rotation.y += dt * 2.2;
    p.y += Math.sin(o.t * 4) * 0.005;
    // fades in and out before it goes
    o.m.visible = o.t < 15 || Math.sin(o.t * 22) > -0.3;
    o.m.halo.material.opacity = 0.75 + Math.sin(o.t * 5) * 0.25;
    if (o.t > 0.5 && d < 1.3) {
      collect(o);
      endPickup(o);
      game.pickups.splice(i, 1);
    } else if (o.t > 18) {
      endPickup(o);
      game.pickups.splice(i, 1);
    }
  }
}
function collect(o) {
  SFX.pickup();
  sparks(P.pos.clone().setY(1.2), [o.kind === 'hp' ? '#ff5a4d' : '#3cf0ff', '#ffffff'], 16, 5, 0.1, 0.5);
  flash(P.pos.clone().setY(1.2), o.kind === 'hp' ? '#ff5a4d' : '#3cf0ff', 1.1, 0.25);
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
  const rig = makeBot('titan');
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
    v: 0,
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
  const at = b.pos.clone().add(new V3(Math.sin(b.yaw) * 1.4, open ? 3.5 : 2.6, Math.cos(b.yaw) * 1.4));
  sparks(at, open ? ['#6cf0ff', '#ffffff'] : ['#ffb04a', '#fff0c8'], open ? 18 : 10, 8, 0.12, 0.4);
  if (open && HQ)
    beam(at, at.clone().add(new V3(rand(-1.6, 1.6), rand(-1, 1.6), rand(-1.6, 1.6))), '#6cf0ff', 0.14, 0.16);
  if (b.phase === 1 && b.hp < b.max / 2) {
    b.phase = 2;
    b.state = 'roar';
    b.st = 0;
    b.stomped = b.fired = false; // (the change may cut an attack short)
    fire(b.pos.clone().setY(6.5), 2.4, 10);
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
  b.v = spd;
  if (spd) {
    b.pos.x += Math.sin(b.yaw) * spd * dt;
    b.pos.z += Math.cos(b.yaw) * spd * dt;
    collideWorld(b.pos, b.radius, true);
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
  b.v = 0;
  switch (b.state) {
    case 'intro':
      if (b.pos.y > 0) {
        b.pos.y = Math.max(0, 30 - b.st * b.st * 30);
        if (b.pos.y === 0) {
          SFX.slam();
          shake(1.3);
          r.walk.bump(3);
          ring(b.pos, '#ffc890', 14, 0.7, 0.1);
          scrap(b.pos.clone().setY(0.5), ['#8f8678', '#7a7266', '#a39a8a'], 34);
          dust(b.pos, 22, 3);
          scorch(b.pos, 6.5);
          b.landT = b.st;
        }
      } else {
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
        if (b.st > 0.1 && !b.lifted) {
          b.lifted = true;
          sfxAt(b.pos, SFX.bigServo);
        }
      } else if (!b.stomped) {
        b.stomped = true;
        SFX.slam();
        shake(1);
        // from under the foot it stamped with
        const foot = b.pos
          .clone()
          .add(new V3(Math.cos(b.yaw) * 1 + Math.sin(b.yaw), 0, -Math.sin(b.yaw) * 1 + Math.cos(b.yaw)));
        b.waves.push({ r: 2, max: 24, hit: false, fx: shockwave(b.pos, 24) });
        sparks(foot.clone().setY(0.4), ['#ffb04a', '#fff0c8'], 26, 11);
        scrap(foot.clone().setY(0.3), ['#8f8678', '#7a7266', '#a39a8a'], 16);
        dust(foot, 14, 2);
        scorch(foot, 3.6, 0.9);
      }
      if (b.st > T + 0.5) {
        b.stomped = b.lifted = false;
        SFX.powerDown();
        b.state = 'kneel';
        b.st = 0;
        banner('CORE OPEN!', 'Hit it now for double damage!', 'core', 1.2);
      }
      break;
    }
    case 'kneel':
      if (Math.random() < dt * 9) {
        const p = b.pos
          .clone()
          .add(
            new V3(
              Math.sin(b.yaw) * 1.2 + rand(-0.8, 0.8),
              rand(2.6, 4.2),
              Math.cos(b.yaw) * 1.2 + rand(-0.8, 0.8),
            ),
          );
        sparks(p, ['#6cf0ff', '#ffffff'], 6, 4, 0.1, 0.35);
        beam(
          p,
          p.clone().add(new V3(rand(-0.9, 0.9), rand(-0.9, 0.9), rand(-0.9, 0.9))),
          '#6cf0ff',
          0.09,
          0.14,
        );
      }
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
              color: REAL.C('#ff2408', 3),
              map: TARGET_TEX,
              transparent: true,
              opacity: 0.8,
              depthWrite: false,
            }),
          );
          const fill = new THREE.Mesh(TARGET_RING, TARGET_FILL_M);
          m.position.set(p.x, 0.07, p.z);
          fill.position.set(p.x, 0.06, p.z);
          fill.scale.setScalar(0.01);
          scene.add(m, fill);
          const pod = r.D.pods[i % 2];
          const [sn, cs] = [Math.sin(b.yaw), Math.cos(b.yaw)];
          const from = new V3(
            b.pos.x + pod[0] * cs + pod[2] * sn,
            pod[1] + 0.4,
            b.pos.z - pod[0] * sn + pod[2] * cs,
          );
          b.targets.push({ p, m, fill, t: -i * 0.12, T: 1.4, from, rocket: null });
        }
      }
      if (b.st > 1.4) {
        b.fired = false;
        b.state = 'walk';
        b.st = 0;
        b.next = rand(1.6, 2.6);
      }

      break;
    case 'sweep': {
      const T = 0.75;
      if (b.st < T) {
        bossMove(b, dt, 0);
        if (!b.lifted) {
          b.lifted = true;
          sfxAt(b.pos, SFX.bigServo);
        }
      } else {
        if (!b.hitP && b.st > T + 0.08) {
          b.hitP = true;
          sfxAt(b.pos, SFX.bigSwing);
          shake(0.5);
          const a = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
          if (dist < 9 && Math.abs(angDiff(b.yaw, a)) < 1.8 && P.pos.y < 2.5) hurtPlayer(22, b.pos, 16);
          // the claws tear along the paving
          for (let i = 0; i < 12; i++) {
            const aa = b.yaw + 1.6 - (i / 11) * 3.2;
            const p = new V3(b.pos.x + Math.sin(aa) * 6, 0.25, b.pos.z + Math.cos(aa) * 6);
            sparks(p, ['#ffb04a', '#fff0c8'], 5, 7, 0.12, 0.4);
            puffs.add(p, '#a3937f', {
              n: 1,
              size: 0.9,
              grow: 2.4,
              life: 0.9,
              alpha: 0.3,
              speed: 1,
              rise: 0.9,
            });
          }
        }
      }
      if (b.st > T + 0.8) {
        b.lifted = false;
        b.state = 'walk';
        b.st = 0;
        b.next = rand(1, 2);
      }
      break;
    }
    case 'roar':
      if (Math.random() < 0.5) shake(0.15);
      if (b.st > 1.6) {
        b.state = 'walk';
        b.st = 0;
        b.next = 0.8;
      }
      break;
    case 'dying':
      if (Math.random() < dt * 9) {
        const p = b.pos.clone().add(new V3(rand(-1.8, 1.8), rand(1, 6), rand(-1.8, 1.8)));
        flash(p, '#ffb469', 2, 0.24);
        fire(p, 1.3, 5);
        sparks(p, ['#ffb04a', '#fff0c8'], 14, 9);
        scrap(p, SCRAP.titan, 4);
        sfxAt(p, SFX.wreck);
        shake(0.4);
      }
      if (b.st > 2.6 && !b.exploded) {
        b.exploded = true;
        const c = b.pos.clone().setY(3);
        flash(c, '#fff0d8', 10, 0.6);
        for (let i = 0; i < 6; i++)
          fire(c.clone().add(new V3(rand(-2, 2), rand(-1.5, 2.5), rand(-2, 2))), 2.4, 7);
        ring(b.pos, '#ffb469', 18, 0.8);
        dust(b.pos, 24, 3);
        scorch(b.pos, 8, 1.2);
        scrap(c, SCRAP.titan, 60);
        sparks(c, ['#ffb04a', '#ff6a1e', '#ffffff', '#6cf0ff'], 90, 18, 0.2, 1);
        shake(1.6);
        SFX.slam();
        SFX.wreck();
        MECH.wreck(r, Math.atan2(b.pos.x - P.pos.x, b.pos.z - P.pos.z), 0.55); // (it comes down where it stood)
        addWreck(r, 60, true);
        for (const w of b.waves) w.fx.end();
        for (const q of b.targets) freeTarget(q);
        game.boss = null;
        hudBoss(); // the empty health bar goes with it
        for (let i = 0; i < 6; i++) dropPickup(b.pos.clone().setY(2), i % 2 ? 'hp' : 'energy');
        later(2.4, winGame);
        return;
      }
      break;
  }

  // shock waves from stomps: jump over them!
  for (let i = b.waves.length - 1; i >= 0; i--) {
    const w = b.waves[i];
    const before = w.r;
    w.r += dt * 17;
    w.fx.at(w.r);
    const d = hdist(P.pos, b.pos);
    if (!w.hit && d >= before - 0.6 && d <= w.r + 0.6 && P.pos.y < 0.7) {
      w.hit = true;
      hurtPlayer(16, b.pos, 9);
    }
    for (const bot of game.bots)
      if (bot.state === 'chase' && Math.abs(hdist(bot.pos, b.pos) - w.r) < 0.6) bot.vel.y = 0;
    if (w.r > w.max) {
      w.fx.end();
      b.waves.splice(i, 1);
    }
  }
  // missiles falling on the red circles
  for (let i = b.targets.length - 1; i >= 0; i--) {
    const q = b.targets[i];
    q.t += dt;
    const k = clamp(q.t / q.T, 0, 1);
    q.fill.scale.setScalar(Math.max(0.01, k));
    q.m.material.opacity = 0.5 + Math.sin(q.t * 20) * 0.3;
    flyRocket(q, dt);
    if (q.t >= q.T) {
      blast(q.p.clone().setY(0.6), 1.25);
      scrap(q.p.clone().setY(0.4), ['#8f8678', '#7a7266', '#4a4a4c'], 8);
      ring(q.p, '#ff9a4a', 3.4, 0.35);
      shake(0.32);
      SFX.boom();
      if (hdist(P.pos, q.p) < 2.7 && P.pos.y < 3) hurtPlayer(18, q.p, 9);
      freeTarget(q);
      b.targets.splice(i, 1);
    }
  }

  animateBoss(b, dt);
}
function clearEnemies() {
  for (const b of game.bots) {
    if (b.state !== 'dead') MECH.free(b.rig); // (a dead one is among the wrecks)
    removeMarker(b);
  }
  game.bots.length = 0;
  clearWrecks();
  for (const s of game.shots) endShot(s);
  game.shots.length = 0;
  for (const o of game.pickups) endPickup(o);
  game.pickups.length = 0;
  if (game.boss) {
    for (const w of game.boss.waves) w.fx.end();
    for (const q of game.boss.targets) freeTarget(q);
    MECH.free(game.boss.rig);
    game.boss = null;
    hudBoss();
  }
}
