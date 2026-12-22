/* Frame loop, automatic quality, start-up and the local debug hook. */

/* ================= main loop ================= */
function updateChar(c, dt, rdt) {
  if (!c.active) return;
  if (!owned(c)) {
    remoteUpdate(c, dt);
    return;
  }
  c.spawnProt -= dt;
  c.slow -= dt;
  c.frozen -= dt;
  if (c.shield > 0 && (c.shield -= dt) <= 0 && !c.ko) popBubble(c);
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
    if (c.frozen > 0 && Math.random() < dt * 6) mist(c.J[CH], UP, 1, 0.35, 0.22, 0xe8f6fb);
  }
  if (c.hp < 70 && !c.ko && Math.random() < dt * (1 - c.hp / 100) * 6) {
    const j = c.J[Math.floor(Math.random() * 15)];
    drop(j.x, j.y, j.z, Math.random() * 0.6 - 0.3, -0.5, Math.random() * 0.6 - 0.3, 0.026, BT.water.w, 0.8);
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
/** The soap bubble of a shield bursts: a ring of fine drops. */
function popBubble(c) {
  const p = c.J[CH];
  for (let i = 0; i < (LOWFX ? 16 : 40); i++) {
    const [a, h] = [rand(0, 6.28), rand(-1, 1)];
    const r = Math.sqrt(1 - h * h);
    const [x, y, z] = [Math.cos(a) * r, h, Math.sin(a) * r];
    drop(p.x + x, p.y - 0.12 + y, p.z + z, x * 1.6, y * 1.6, z * 1.6, rand(0.012, 0.03), 0xf2f6f8, 0.5);
  }
  sfx('pop', p, 0.7);
}
/** Fewer pixels, and in the end fewer drops, on a machine that cannot keep up. */
function keepPace(gap) {
  pace.tick(gap);
  if (pace.ratio < 0.72) LOWFX = true;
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
  updEffects(wdt, rdt);
  for (const p of pads) {
    p.wob = Math.max(0, p.wob - rdt * 2);
  }
  // what the fountain's jets break into (its water itself is in town.js)
  if (camera.position.distanceToSquared(FTN) < 1600)
    for (let i = 0; i < (LOWFX ? 1 : 3); i++) {
      const p = TOWNSCAPE.spouts[Math.floor(Math.random() * TOWNSCAPE.spouts.length)];
      const [dx, dz] = [p.x - FTN.x, p.z - FTN.z];
      const l = Math.hypot(dx, dz) || 1;
      drop(
        p.x,
        p.y,
        p.z,
        (dx / l) * rand(0.2, 1) + rand(-0.3, 0.3),
        rand(-1.5, 0.4),
        (dz / l) * rand(0.2, 1) + rand(-0.3, 0.3),
        rand(0.012, 0.035),
        BT.water.w,
        0.6,
      );
    }
  netTick(rdt);
}
/** Everything the eye sees that is not a rule of the game: grass, lake, boats, light, otters. */
const ahead = new V3();
function drawWorld(dt) {
  REAL.tick(state === 'paused' && !NET.on ? 0 : slowOwner ? dt * 0.3 : dt);
  drawChars(time);
  // the grass lies down under the otters near you
  PAWS.value.forEach((v, i) => {
    const c = seen[i];
    if (!c || c.away > 26) v.set(0, 0, 0);
    else v.set(c.pos.x, c.pos.z, c.onGround ? 1 : 0.3);
  });
  dome.position.copy(camera.position);
  // shadows where you look, a little ahead of you
  camera.getWorldDirection(ahead).setY(0);
  if (ahead.lengthSq() < 0.01) ahead.set(0, 0, 1);
  ahead.normalize();
  const f = state === 'menu' ? PREVIEW : player.state === 'ragdoll' ? player.J[PEL] : player.pos;
  const k = state === 'menu' ? 0 : LOWGFX ? 7 : 12;
  sun.follow(f.x + ahead.x * k, f.z + ahead.z * k, f.y);
  LAND.update();
  TOWNSCAPE.update(REAL.U.time.value);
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
    if (state === 'play') keepPace(gone);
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
  }
  if (state === 'menu') {
    const p = player;
    if (time - (p.waveT || -99) > 7) p.waveT = time + 0.5;
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.pos.copy(PREVIEW);
    p.here = true;
    p.pose(rdt);
    for (let i = 0; i < 15; i++) p.J[i].copy(p.T[i]);
    p.blink -= rdt;
    if (p.blink < 0) p.blink = 2 + Math.random() * 3;
  }
  updCamera(rdt);
  updTraj();
  drawWorld(rdt);
  $('slowv').style.opacity = slowOwner ? 1 : 0;
  if (bg) return;
  if (state === 'play' || state === 'paused') updHUD(rdt);
  updTags(rdt);
  drawFx(rdt);
  renderFrame();
}

/* ================= boot ================= */
/* The otters' shape comes in a file of its own; everything else is ready by now. */
async function boot() {
  NAV.build();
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
    $('tip').textContent =
      'Tip for iPhone and iPad: tap Share, then Add to Home Screen, to play full screen.';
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
  if (/^(127\.0\.0\.1|localhost|.*\.localhost)$/.test(location.hostname) && /debug/.test(location.search))
    window.BS = {
      renderer,
      scene,
      camera,
      chars,
      bots,
      crates,
      items,
      balls,
      balloons,
      NET,
      SET,
      GY,
      pace,
      useAbility,
      startMatch,
      openCrate,
      throwBalloon,
      launch,
      pollPad,
      spawnSupply,
      spawnFar,
      endMatch,
      damage,
      knockdown,
      ko,
      cycleType,
      applyItem,
      addItem,
      send,
      setGyro,
      pressUse,
      worldStep,
      frame,
      keys,
      toMenu,
      renderFrame,
      drawWorld,
      get player() {
        return player;
      },
      get state() {
        return state;
      },
      set state(v) {
        state = v;
      },
      get time() {
        return time;
      },
      get supply() {
        return supply;
      },
      get inputMode() {
        return inputMode;
      },
      get noLock() {
        return noLock;
      },
      set noLock(v) {
        noLock = v;
      },
      get camYaw() {
        return camYaw;
      },
      set camYaw(v) {
        camYaw = v;
      },
      get camPitch() {
        return camPitch;
      },
      set camPitch(v) {
        camPitch = v;
      },
      set mouse(v) {
        mouseL = v;
      },
      set release(v) {
        release = v;
      },
      get LOWFX() {
        return LOWFX;
      },
    };
  drawWorld(0.016);
  updCamera(1);
  chart ??= drawChart();
  orderShaders();
  await REAL.linked(renderer, (k) => ($('solo').textContent = `Loading ${Math.round(40 + k * 50)}%`));
  warmShaders();
  $('solo').disabled = $('create').disabled = $('join').disabled = false;
  $('solo').textContent = 'Play solo';
  if ($('joinInvite')) $('joinInvite').disabled = false;
  requestAnimationFrame(frame);
}
FUR.ready.then(boot).catch((e) => {
  console.error(e);
  $('solo').textContent = 'Could not load. Reload to try again';
  $('solo').disabled = false;
  $('solo').onclick = () => location.reload();
});
