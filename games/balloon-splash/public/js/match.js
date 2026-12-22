/* Starting, ending and restarting matches. */

/* ================= match flow ================= */
function spawnFar(c) {
  const p = randSpot(1.5, (x, z) => {
    for (const o of chars) if (o !== c && o.active && !o.ko && hdist({ x, z }, o.pos) < 22) return false;
    return true;
  });
  c.spawn(p);
  if (c.isPlayer) {
    camYaw = Math.atan2(TOWN.x - p.x, TOWN.z - p.z);
    c.yaw = camYaw;
    camPitch = 0.1;
  }
}
function syncBots() {
  if (!isHost()) return;
  const humans = chars.filter((c) => c.kind !== 'bot').length;
  const n = clamp(10 - humans, 4, 9);
  bots.forEach((b, i) => {
    if (i < n) {
      if (!b.active) spawnFar(b);
    } else if (b.active) b.hide();
  });
}
function clearWorld() {
  for (const b of balloons) {
    b.mesh.visible = false;
    bPool.push(b.mesh);
  }
  balloons.length = 0;
  for (const it of items) scene.remove(it.m);
  items.length = 0;
  for (const w of [...waves, ...vortices]) POWERS.rest(w.m);
  clearEffects();
  waves.length = vortices.length = clouds.length = 0;
  clearSupply();
  supplyT = 25;
  for (const cr of crates) crateBack(cr);
  slowOwner = null;
  slowT = 0;
}
function gyroTip() {
  if (!MOBILE || !HAS_MOTION || SET.gyro !== 'off') return;
  try {
    if (localStorage.getItem('bs-gyrotip')) return;
    localStorage.setItem('bs-gyrotip', '1');
  } catch (e) {
    return;
  }
  setTimeout(() => {
    if (state === 'play' && isTouch())
      padNote('New: aim by turning your phone! Turn on Gyro aiming in Pause → Controls → Touch.');
  }, 4000);
}
if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
function startMatch() {
  gyroTip();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  clearWorld();
  matchT = 360;
  for (const c of chars) {
    c.kos = c.deaths = c.faces = c.score = 0;
  }
  if (isHost()) {
    for (const b of bots) b.hide();
    syncBots();
    for (const b of bots) if (b.active) spawnFar(b);
  }
  spawnFar(player);
  renderBar();
  renderAbil();
  $('feed').innerHTML = '';
  state = 'play';
  document.body.classList.add('play');
  $('menu').hidden = $('over').hidden = $('pause').hidden = $('dead').hidden = true;
  $('hud').hidden = false;
  lockPointer();
  banner('SPLASH!', `First to ${GOAL} splashes wins`);
}
/* Everything there is is drawn once, very small, before the first match can start: shaders are built, pictures and
   shapes go to the graphics card. Hidden things (the aim line, splashes, powers) would otherwise each stop the game
   for a moment the first time they show. */
function warmShaders() {
  const hidden = [],
    culled = [];
  // one of everything a crate can hold, which would otherwise be sewn and blown when the first one falls out
  const things = [
    ...Object.keys(BT).map((t) => ({ k: 'ammo', t, n: 1 })),
    ...Object.keys(AB).map((t) => ({ k: 'ab', t })),
    { k: 'towel' },
    { k: 'coat' },
    { k: 'coat', gold: true },
    { k: 'shoes' },
  ].map((d, i) => GOODS.item({ ...d, rar: i % 4 }));
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
    if (o.frustumCulled) {
      culled.push(o);
      o.frustumCulled = false;
    }
  });
  try {
    renderFrame(true);
  } catch (e) {
    console.error(e);
  }
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
  for (const o of things) scene.remove(o);
}
function checkWin() {
  if (!(state === 'play' || (state === 'paused' && NET.on)) || !isHost()) return;
  const top = [...chars].sort((a, b) => b.kos - a.kos)[0];
  if (top.kos >= GOAL) {
    send({ t: 'end', w: top.id });
    endMatch(top);
  }
}
function endMatch(win) {
  if (state === 'over') return;
  if (!win) win = [...chars].filter((c) => c.active).sort((a, b) => b.kos - a.kos || a.deaths - b.deaths)[0];
  state = 'over';
  document.body.classList.remove('play');
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  $('hud').hidden = true;
  $('touch').hidden = true;
  $('dead').hidden = true;
  $('pause').hidden = true;
  $('over').hidden = false;
  const nobody = !win.kos; // time ran out before anyone landed a splash
  $('ovt').textContent = nobody ? "Time's up!" : win.isPlayer ? 'You win!' : `${win.name} wins`;
  const p = player,
    rank =
      [...chars]
        .filter((c) => c.active || c.kos)
        .sort((a, b) => b.kos - a.kos || a.deaths - b.deaths)
        .indexOf(p) + 1;
  $('ovs').textContent = nobody
    ? 'Nobody got splashed this time.'
    : win.isPlayer
      ? 'Driest otter in town.'
      : `You finished #${rank}.`;
  $('stats').innerHTML = [
    ['Splashes', p.kos],
    ['Face hits', p.faces],
    ['Soaked', p.deaths],
    ['Score', p.score],
  ]
    .map(([a, b]) => `<div><b>${b}</b>${a}</div>`)
    .join('');
  padFocus(overButtons() ? 'again' : 'tomenu');
}
/** Only the host (or a solo player) can start the next match; call again when the host changes. */
function overButtons() {
  const canStart = !NET.on || isHost();
  $('again').hidden = !canStart;
  $('owait').hidden = canStart;
  return canStart;
}
function toMenu() {
  state = 'menu';
  document.body.classList.remove('play');
  $('pause').hidden = $('over').hidden = $('dead').hidden = true;
  $('hud').hidden = true;
  $('touch').hidden = true;
  $('menu').hidden = false;
  player.hide();
  player.here = true;
  player.state = 'alive';
  player.ko = false;
  player.hp = 100;
  player.pos.copy(PREVIEW);
  player.vel.set(0, 0, 0);
  player.yaw = PREVIEW_YAW + 0.34;
  player.onGround = true;
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  showLobby();
}
