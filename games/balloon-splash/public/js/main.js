/* Frame loop, automatic quality, start-up and the local debug hook. */

/* ================= main loop ================= */
function updateChar(c, dt, rdt) {
  if (!c.active) return;
  if (!owned(c)) {
    remoteUpdate(c, dt);
    c.wetT -= rdt;
    if (c.wetT <= 0) {
      c.wetT = 0.15;
      wetLook(c);
    }
    return;
  }
  c.spawnProt -= dt;
  c.slow -= dt;
  c.frozen -= dt;
  c.shield -= dt;
  c.stun -= dt;
  c.squint -= dt;
  c.throwCd -= dt;
  c.abCd -= dt;
  c.throwAnim -= dt;
  c.blink -= dt;
  if (c.blink < 0) c.blink = 2 + Math.random() * 3;
  if (c.state === 'ragdoll') {
    c.acc += dt;
    let n = 0;
    while (c.acc >= H && n < 6) {
      ragStep(c);
      c.acc -= H;
      n++;
    }
    c.ragT += dt;
    c.pos.set(c.J[PEL].x, groundAt(c.J[PEL].x, c.J[PEL].z, c.J[PEL].y), c.J[PEL].z);
    c.vel.set(0, 0, 0);
    if (c.ko) {
      c.respawnT -= c.isPlayer ? rdt : dt;
      if (c.isPlayer && state !== 'menu')
        $('deadt').textContent = `Back in ${Math.max(0, c.respawnT).toFixed(1)}s`;
      if (c.respawnT <= 0 && state !== 'over') {
        if (c.isPlayer) {
          $('dead').hidden = true;
          if (state === 'play' || state === 'paused') {
            $('hud').hidden = false;
          }
        }
        spawnFar(c);
        if (c.isPlayer) {
          renderBar();
          renderAbil();
        }
      }
    } else if ((c.ragT > 1.4 && ragSpeed(c) < 1.2) || c.ragT > 4) {
      for (let i = 0; i < 15; i++) c.S[i].copy(c.J[i]);
      c.state = 'getup';
      c.gT = 0;
      const hd = c.J[HD],
        pe = c.J[PEL];
      c.yaw = Math.atan2(hd.x - pe.x, hd.z - pe.z);
      c.vel.set(0, 0, 0);
      c.hOff.set(0, 0, 0);
      c.tOff.set(0, 0, 0);
      c.onGround = true;
      c.pos.y = groundAt(c.pos.x, c.pos.z, c.pos.y + 1);
      physicsMove(c, 0);
    }
  } else {
    if (c.frozen > 0) {
      c.wish.set(0, 0, 0);
      c.wantJump = c.wantSprint = false;
      c.charging = false;
      c.wind = 0;
    } else if (c.state === 'alive') {
      if (c.isPlayer) playerControl(c, rdt);
      else botControl(c, dt);
    } else {
      c.wish.set(0, 0, 0);
      c.wantJump = false;
    }
    physicsMove(c, dt);
    springs(c, dt);
    if (c.frozen <= 0) c.pose(dt);
    if (c.state === 'getup') {
      c.gT += dt;
      const e = ease(Math.min(c.gT / 0.7, 1));
      for (let i = 0; i < 15; i++) c.J[i].lerpVectors(c.S[i], c.T[i], e);
      if (c.gT >= 0.7) c.state = 'alive';
    } else if (c.frozen <= 0) for (let i = 0; i < 15; i++) c.J[i].copy(c.T[i]);
    else {
      const dy = c.pos.y - (c.J[PEL].y - PH);
      if (Math.abs(dy) > 0.001) for (let i = 0; i < 15; i++) c.J[i].y += dy;
    }
    if (c.frozen > 0 && Math.random() < dt * 10) sprayAt(c.J[CH], UP, 1, 0xe8fbff, 1, 0.05);
  }
  c.wetT -= rdt;
  if (c.wetT <= 0) {
    c.wetT = 0.15;
    wetLook(c);
  }
  if (c.hp < 70 && !c.ko && Math.random() < dt * (1 - c.hp / 100) * 6) {
    const j = c.J[Math.floor(Math.random() * 15)];
    drop(j.x, j.y, j.z, Math.random() * 0.6 - 0.3, -0.5, Math.random() * 0.6 - 0.3, 0.035, 0x9fd4ff, 0.8);
  }
}
function sep() {
  for (let i = 0; i < chars.length; i++) {
    const a = chars[i];
    if (!a.active || a.state === 'ragdoll' || !owned(a)) continue;
    for (let j = 0; j < chars.length; j++) {
      if (i === j) continue;
      const b = chars[j];
      if (!b.active || b.state === 'ragdoll') continue;
      const dx = b.pos.x - a.pos.x,
        dz = b.pos.z - a.pos.z,
        d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 1e-4 && Math.abs(a.pos.y - b.pos.y) < 1.4) {
        const k = ((0.75 - d) / d) * 0.5;
        a.pos.x -= dx * k;
        a.pos.z -= dz * k;
      }
    }
  }
}
const Q = { t0: 0, n: 0, drops: 0, fps0: 0, lock: false, noUp: 0, good: 0 };
function setShadow(sz) {
  sun.shadow.mapSize.set(sz, sz);
  if (sun.shadow.map) {
    sun.shadow.map.dispose();
    sun.shadow.map = null;
  }
}
function qualityTick(now) {
  if (document.hidden || state === 'paused' || state === 'menu') {
    Q.t0 = 0;
    return;
  }
  if (!Q.t0) {
    Q.t0 = now;
    Q.n = 0;
    return;
  }
  Q.n++;
  const el = now - Q.t0;
  if (el < 2500) return;
  const fps = (Q.n * 1000) / el;
  Q.t0 = now;
  Q.n = 0;
  Q.noUp = Math.max(0, Q.noUp - 2.5);
  if (fps < 45) {
    Q.good = 0;
    if (Q.lock) return;
    if (Q.drops >= 2 && fps < Q.fps0 * 1.1) {
      Q.lock = true;
      LOWFX = true;
      if (qi !== Q.q0) {
        qi = Q.q0;
        renderer.setPixelRatio(QL[qi]);
        fitView();
      }
      return;
    }
    if (!Q.drops) {
      Q.fps0 = fps;
      Q.q0 = qi;
    }
    Q.drops++;
    Q.noUp = 40;
    if (qi < QL.length - 1) {
      qi++;
      renderer.setPixelRatio(QL[qi]);
      fitView();
    } else if (!LOWFX) {
      LOWFX = true;
    } else if (sun.shadow.mapSize.x > 512) setShadow(sun.shadow.mapSize.x / 2);
  } else {
    Q.drops = 0;
    if (fps > 57) {
      if (++Q.good >= 3 && Q.noUp <= 0 && qi > QBEST) {
        qi--;
        renderer.setPixelRatio(QL[qi]);
        fitView();
        Q.good = 0;
      }
    } else Q.good = 0;
  }
}
let touchShown = false,
  rotT = 0,
  wasPortrait = false;
function useTick() {
  const b = $('tUse');
  let l = '';
  if (editing) l = 'Open';
  else if (state === 'play' && player && player.state === 'alive' && player.active) {
    if (nearCrate(player)) l = 'Open';
    else if (swapTarget(player)) l = 'Swap';
  }
  if (b.hidden === !!l) b.hidden = !l;
  if (l && b.textContent !== l) b.textContent = l;
}
function uiTick(now) {
  useTick();
  if (editing) return;
  const want = isTouch() && state === 'play' && !$('hud').hidden;
  // also compare with the page itself: a splash hides the buttons directly, and if the player respawned
  // before this ran (an online match keeps going while the phone is in another app) they stayed hidden
  if (want !== touchShown || $('touch').hidden === want) {
    touchShown = want;
    $('touch').hidden = !want;
    if (!want) {
      tState.mx = tState.my = 0;
      tState.jump = false;
      if (!SET.stick) $('stick').style.display = 'none';
    } else applyLayout();
  }
  const portrait = isTouch() && state === 'play' && innerHeight > innerWidth * 1.1;
  if (portrait && !wasPortrait) rotT = now + 6000;
  wasPortrait = portrait;
  const r = $('rotate');
  const sh = portrait && now < rotT;
  if (r.hidden === sh) r.hidden = !sh;
}
/** Everything that moves, one step on: the match clock, otters, balloons, loot and the network. */
function worldStep(rdt) {
  time += rdt;
  const wdt = slowOwner ? rdt * 0.3 : rdt;
  // online the match keeps running while someone has the pause menu open
  const live = state === 'play' || (state === 'paused' && NET.on);
  if (live && isHost()) {
    matchT -= rdt;
    if (matchT <= 0) {
      const w = [...chars].filter((c) => c.active).sort((a, b) => b.kos - a.kos || a.deaths - b.deaths)[0];
      send({ t: 'end', w: w.id });
      endMatch(w);
    }
  } else if (live) matchT = Math.max(0, matchT - rdt);
  for (const c of chars) updateChar(c, c === slowOwner ? rdt : wdt, rdt);
  if (state !== 'play' && state !== 'paused' && isHost())
    for (const b of bots)
      if (!b.active && bots.indexOf(b) < clamp(10 - chars.filter((c) => c.kind !== 'bot').length, 4, 9))
        spawnFar(b);
  if (slowT > 0) {
    slowT -= rdt;
    if (slowT <= 0) slowOwner = null;
  }
  sep();
  updBalloons(wdt);
  updAbilities(wdt);
  updLoot(wdt);
  updBalls(wdt);
  updHydrants(wdt);
  updDrops(wdt);
  updDecals(rdt);
  updRipples(wdt);
  for (const p of pads) {
    p.wob = Math.max(0, p.wob - rdt * 2);
    const s = 1 + Math.sin(time * 30) * 0.18 * p.wob;
    p.mesh.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  }
  for (let i = 0; i < (LOWFX ? 2 : 3); i++) {
    const a = Math.random() * 6.28;
    drop(
      FTN.x + Math.cos(a) * 0.1,
      FTN.y + 3.2, // the jet off the bowl's finial
      FTN.z + Math.sin(a) * 0.3,
      Math.cos(a) * (1.2 + Math.random() * 0.8),
      4 + Math.random() * 2,
      Math.sin(a) * (1.2 + Math.random() * 0.8),
      0.04 + Math.random() * 0.03,
      0xd6f1ff,
      1.6,
    );
  }
  netTick(rdt);
}
let last = performance.now(),
  lastRaf = 0;
setInterval(() => {
  const n = performance.now();
  if (NET.on && n - lastRaf > 250) frame(n, true);
}, 100);
function frame(now, bg) {
  if (!bg) {
    requestAnimationFrame(frame);
    lastRaf = now;
  }
  if (innerWidth !== vw || innerHeight !== vh) fitView();
  const gone = (now - last) / 1000;
  const rdt = Math.min(gone, bg ? 0.1 : 0.05);
  last = now;
  if (rdt <= 0) return;
  if (!bg) {
    pollPad(rdt);
    qualityTick(now);
    uiTick(now);
    touchpadTick(rdt);
    gyroTick(rdt);
  }
  if (state !== 'paused' || NET.on) {
    worldStep(rdt);
    // a slow phone (under 20 frames a second) takes several steps per picture, so it plays at the same
    // speed as everyone else; it used to go in slow motion. A long stall is still dropped.
    let left = bg || gone > 1 ? 0 : Math.min(0.2, gone) - rdt;
    while (left > 0.003 && (state === 'play' || NET.on)) {
      const d = Math.min(0.05, left);
      left -= d;
      worldStep(d);
    }
    ftnSheetTex.offset.y = (time * 0.9) % 1; // the fountain's falling sheet flows down
    const wa = water.geometry.attributes.position,
      wb = water.userData.base;
    for (let i = 0; i < wa.count; i++) {
      const x = wb[i * 3],
        z = wb[i * 3 + 2];
      wa.setY(i, Math.sin(x * 0.35 + time * 1.3) * 0.06 + Math.sin(z * 0.27 + time * 1.7 + x * 0.1) * 0.05);
    }
    wa.needsUpdate = true;
    if (((time * 60) | 0) % 3 === 0) water.geometry.computeVertexNormals();
  }
  if (state === 'menu') {
    const p = player;
    if (time - (p.waveT || -99) > 7) p.waveT = time + 0.5;
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.pos.copy(PREVIEW);
    p.root.visible = true;
    p.pose(rdt);
    for (let i = 0; i < 15; i++) p.J[i].copy(p.T[i]);
    p.blink -= rdt;
    if (p.blink < 0) p.blink = 2 + Math.random() * 3;
    drawChar(p, time);
  }
  for (const c of chars) if (c.active) drawChar(c, time);
  updTraj();
  updCamera(rdt);
  const fo = state === 'menu' ? PREVIEW : player.pos;
  sun.position.copy(fo).addScaledVector(sunDir, 110);
  sun.target.position.copy(fo);
  sky.position.copy(camera.position);
  $('slowv').style.opacity = slowOwner ? 1 : 0;
  if (bg) return;
  if (state === 'play' || state === 'paused') updHUD(rdt);
  updTags(rdt);
  drawFx(rdt);
  renderer.render(scene, camera);
}

/* ================= boot ================= */
for (let i = 0; i < 9; i++) {
  const b = new Char('b' + i, 'bot', BOTN[i], {
    fur: randi(0, FURS.length - 1),
    acc: randi(0, 2),
    col: i % ACCENTS.length,
  });
  bots.push(b);
}
rng = Math.random;
player = new Char('me', 'me', 'You', LOOK);
renderPickers();
renderKeys();
applyLayout();
$('sens').value = SET.sens;
if (IOS && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
  $('tip').textContent = 'Tip for iPhone and iPad: tap Share, then Add to Home Screen, to play full screen.';
  $('tip').hidden = false;
}
for (const b of bots) spawnFar(b);
toMenu();
const qs = new URLSearchParams(location.search).get('room');
if (qs) {
  // an invite link: joining is the obvious next step (the big "Play solo" button used to catch friends,
  // who then played alone), so it gets the big button and solo becomes an ordinary one
  const code = qs.toUpperCase().slice(0, 8);
  $('code').value = code;
  note(`You were invited to room ${code}. Pick your otter, then join.`);
  const b = document.createElement('button');
  b.id = 'joinInvite';
  b.className = 'big';
  b.disabled = true;
  b.textContent = `Join room ${code}`;
  b.addEventListener('click', () => $('join').click());
  $('solo').classList.remove('big');
  $('solo').before(b);
}
if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && /debug/.test(location.search))
  window.BS = {
    renderer,
    scene,
    get player() {
      return player;
    },
    chars,
    bots,
    crates,
    items,
    NET,
    get state() {
      return state;
    },
    useAbility,
    startMatch,
    openCrate,
    throwBalloon,
    pollPad,
    camera,
    get camYaw() {
      return camYaw;
    },
    set camYaw(v) {
      camYaw = v;
    },
    set camPitch(v) {
      camPitch = v;
    },
    get camPitch() {
      return camPitch;
    },
    get inputMode() {
      return inputMode;
    },
    get balloons() {
      return balloons;
    },
    spawnSupply,
    endMatch,
    damage,
    cycleType,
    send,
    GY,
    setGyro,
    SET,
    get supplyN() {
      return supplyN;
    },
    set supplyN(v) {
      supplyN = v;
    },
    get supply() {
      return supply;
    },
    items,
    pressUse,
    get noLock() {
      return noLock;
    },
    set noLock(v) {
      noLock = v;
    },
    get keys() {
      return keys;
    },
    get qi() {
      return qi;
    },
    Q,
    get LOWFX() {
      return LOWFX;
    },
    qualityTick,
  };
$('solo').disabled = false;
$('solo').textContent = 'Play solo';
if ($('joinInvite')) $('joinInvite').disabled = false;
requestAnimationFrame(frame);
