/* The game: waves, the boss, the camera, menus and the main loop. */

const game = {
  state: 'menu', // menu | play | dial | paused | over
  time: 0,
  wave: 0,
  toSpawn: [],
  spawnT: 0,
  killedThisWave: 0,
  between: 0,
  bots: [],
  shots: [],
  pickups: [],
  boss: null,
  kos: 0,
  score: 0,
  combo: 0,
  comboT: 0,
  bestCombo: 0,
  clock: 0, // play time in seconds
  shieldTip: false,
};
window.gameState = 'menu';
// Timers that run on game time, so they wait while the game is paused.
const timers = [];
function later(sec, fn) {
  timers.push({ t: sec, fn });
}
function updateTimers(dt) {
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
}
let camYaw = Math.PI,
  camPitch = 0.24,
  camDist = 8,
  camRoom = 99; // how far back it can go before something is in the way
const camTarget = new V3();

/* ---------- waves ---------- */
function startWave(i) {
  game.wave = i;
  const w = WAVES[i];
  game.killedThisWave = 0;
  game.toSpawn = [];
  if (w.unlock && !P.unlocked.includes(w.unlock)) {
    P.unlocked.push(w.unlock);
    banner('NEW FORM UNLOCKED!', `${FORMS[w.unlock].name}: ${FORMS[w.unlock].tag}`, 'unlock', 2.6);
    SFX.ready();
    if (!transformed()) P.recharge = 0;
    later(2.7, () => banner(w.title.toUpperCase(), w.tip, 'wave', 2.4));
  } else banner(w.title.toUpperCase(), w.tip, w.boss ? 'boss' : 'wave', 2.4);
  SFX.wave();
  if (w.boss) {
    later(1.8, () => {
      if (!game.boss) {
        spawnBoss();
        hudBoss();
        musicStart('boss');
      }
    });
  } else {
    for (const [type, n] of Object.entries(w.bots)) for (let k = 0; k < n; k++) game.toSpawn.push(type);
    // mix them up, but keep the tougher ones a little later
    game.toSpawn.sort(() => Math.random() - 0.5);
    game.toSpawn.sort((a, b) => (a === 'shield') - (b === 'shield'));
    game.spawnT = w.unlock ? 3.5 : 1.2;
  }
  hudWave();
}
function updateWaves(dt) {
  const w = WAVES[game.wave];
  if (!w || w.boss) return;
  const alive = game.bots.filter((b) => b.state !== 'dead').length;
  if (game.toSpawn.length) {
    game.spawnT -= dt;
    if (game.spawnT <= 0 && alive < 6) {
      spawnBot(game.toSpawn.shift());
      game.spawnT = 1.1;
    }
  }
  const killed = waveCount(w) - game.toSpawn.length - alive;
  if (killed !== game.killedThisWave) {
    game.killedThisWave = killed;
    hudWave();
  }
  if (!game.toSpawn.length && !alive && game.between <= 0) {
    game.between = 2.6;
    banner(
      'WAVE CLEAR!',
      `${WAVES[game.wave + 1].boss ? 'Something BIG is coming…' : 'Get ready…'}`,
      'clear',
      2,
    );
    SFX.win();
  }
  if (game.between > 0) {
    game.between -= dt;
    if (game.between <= 0) startWave(game.wave + 1);
  }
}

/* ---------- starting, pausing and ending ---------- */
function newGame(fromWave = 0) {
  timers.length = 0;
  clearEnemies();
  clearFx();
  resetCrates();
  resetPlayer(true);
  if (fromWave === 0) {
    P.unlocked = ['magmaw', 'zippit'];
    P.falls = 0;
    game.kos = game.score = game.bestCombo = 0;
    game.clock = 0;
  }
  for (const w of WAVES.slice(0, fromWave + 1))
    if (w.unlock && !P.unlocked.includes(w.unlock)) P.unlocked.push(w.unlock);
  game.combo = game.comboT = game.between = 0;
  $('combo').classList.remove('on');
  $('dial').hidden = true;
  game.shieldTip = false;
  camYaw = Math.PI;
  camPitch = 0.24;
  camRoom = 99;
  camTarget.copy(P.pos).setY(1.2);
  game.state = 'play';
  window.gameState = 'play';
  showScreen(null);
  $('hud').hidden = false;
  $('touch').hidden = inputMode !== 'touch';
  hudForm();
  hudBoss();
  startWave(fromWave);
  initAudio();
  musicStart('fight');
}
function pauseGame() {
  hudClearTargets();
  if (game.state !== 'play' && game.state !== 'dial') return;
  musicStop();
  if (game.state === 'dial') closeDial();
  game.state = 'paused';
  window.gameState = 'paused';
  showScreen('pause');
  if (document.pointerLockElement) document.exitPointerLock();
}
function resumeGame() {
  musicStart(game.boss ? 'boss' : 'fight');
  game.state = 'play';
  window.gameState = 'play';
  showScreen(null);
}
function toTitle() {
  hudClearTargets();
  document.body.classList.remove('lowhp');
  timers.length = 0;
  clearEnemies();
  clearFx();
  game.state = 'menu';
  window.gameState = 'menu';
  $('hud').hidden = true;
  $('touch').hidden = true;
  $('banner').className = '';
  resetPlayer(true);
  showBest();
  showScreen('menu');
  musicStart('menu');
}
function gameOver() {
  hudClearTargets();
  document.body.classList.remove('lowhp');
  SFX.lose();
  musicStart('lose');
  // on game time, so pausing right after the knockout doesn't bring the end screen up over the pause menu
  later(1.4, () => {
    if (P.state !== 'dead' || (game.state !== 'play' && game.state !== 'dial')) return;
    if (game.state === 'dial') closeDial();
    endScreen(false);
  });
}
function winGame() {
  hudClearTargets();
  document.body.classList.remove('lowhp');
  if (game.state !== 'play' && game.state !== 'dial') return;
  SFX.win();
  musicStart('win');
  const t = Math.round(game.clock),
    stars = starsFor(t, P.falls);
  const best = savedBest();
  if (!best || stars > best.stars || (stars === best.stars && t < best.time))
    store.set('best', { stars, time: t, score: game.score });
  endScreen(true, stars);
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
function endScreen(won, stars = 0) {
  game.state = 'over';
  window.gameState = 'over';
  if (document.pointerLockElement) document.exitPointerLock();
  $('endTitle').textContent = won ? 'City saved!' : 'Kiro got knocked out!';
  $('stars').innerHTML = won
    ? [1, 2, 3].map((i) => `<i class="${i <= stars ? 'on' : ''}">★</i>`).join('')
    : '';
  $('stats').innerHTML = [
    ['Time', fmt(game.clock)],
    ['Robots smashed', game.kos],
    ['Best combo', game.bestCombo],
    ['Score', game.score],
  ]
    .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
    .join('');
  $('retryBtn').hidden = won;
  $('againBtn').textContent = won ? 'Play again' : 'Start over';
  showScreen('end');
  if (!won) setTimeout(() => $('retryBtn').focus({ preventScroll: true }), 0);
}
/** The best run on this device, or null if there is none (or the save is damaged). */
function savedBest() {
  const b = store.get('best', null);
  const ok = (v) => Number.isInteger(v) && v >= 0;
  return b && ok(b.stars) && b.stars <= 3 && ok(b.time) && ok(b.score) ? b : null;
}
function showBest() {
  const b = savedBest();
  $('best').innerHTML = b
    ? `Best: ${'★'.repeat(b.stars)}${'☆'.repeat(3 - b.stars)} in ${fmt(b.time)} · ${b.score} points`
    : '';
}

$('playBtn').onclick = () => newGame(0);
$('howBtn').onclick = () => showScreen('how');
$('howBack').onclick = () => showScreen('menu');
$('resumeBtn').onclick = resumeGame;
$('restartBtn').onclick = () => newGame(0);
$('setBtn').onclick = () => openSettings('menu');
$('setBtn2').onclick = () => openSettings('pause');
$('quitBtn').onclick = toTitle;
$('againBtn').onclick = () => newGame(0);
$('retryBtn').onclick = () => newGame(game.wave);
$('titleBtn').onclick = toTitle;
$('pauseBtn').addEventListener('click', pauseGame);
$('pauseBtn').addEventListener('touchstart', (e) => {
  e.preventDefault();
  pauseGame();
});
const soundLabel = () => {
  $('soundBtn').textContent = $('soundBtn2').textContent = `Sound: ${muted ? 'off' : 'on'}`;
};
$('soundBtn').onclick = $('soundBtn2').onclick = () => {
  initAudio();
  setMuted(!muted);
  soundLabel();
};
soundLabel();
// Inside the Noob Arena lobby app, "Lobby" goes back to the lobby's own home screen.
if (location.pathname.startsWith('/play/'))
  $('lobbyLink').href = $('lobbyLink2').href = $('lobbyLink3').href = '/';
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});

/* ---------- camera ---------- */
const CAM_DIST = { kiro: 5, zippit: 5.6, magmaw: 7.4, boulderback: 8.2 };
function updateCamera(dt) {
  camYaw += inp.lookX * SETTINGS.sens;
  camPitch = clamp(camPitch - inp.lookY * SETTINGS.sens * (SETTINGS.invertY ? -1 : 1), 0.1, 1.05);
  // on touch screens, swing gently behind the player while they run
  if (
    inputMode === 'touch' &&
    performance.now() - inp.lastLook > 1200 &&
    Math.hypot(inp.mx, inp.my) > 0.3 &&
    P.state === 'free'
  ) {
    const want = Math.atan2(Math.sin(P.yaw), Math.cos(P.yaw));
    if (Math.abs(angDiff(camYaw, want)) < 2.4) camYaw = turnTo(camYaw, want, 1 - Math.exp(-0.9 * dt));
  }
  let dist = CAM_DIST[P.form] * (camera.aspect < 1 ? 1.35 : 1);
  if (game.boss) dist += 4.5;
  camDist = lerp(camDist, dist, 1 - Math.exp(-3 * dt));
  const h = def().height;
  const want = new V3(P.pos.x, P.pos.y * 0.6 + h * 0.75, P.pos.z);
  // during the boss fight, frame a little of the Titan too
  if (game.boss && game.boss.state === 'dying' && performance.now() - inp.lastLook > 400)
    camYaw = turnTo(
      camYaw,
      Math.atan2(game.boss.pos.x - P.pos.x, game.boss.pos.z - P.pos.z),
      1 - Math.exp(-2.5 * dt),
    ); // everyone wants to see it fall
  if (game.boss && (game.boss.alive || game.boss.state === 'dying')) {
    const to = game.boss.pos.clone().setY(3).sub(want).multiplyScalar(0.18);
    want.add(to.clampLength(0, 1.7)); // (never so far that the player slips out of the picture)
  }
  camTarget.lerp(want, 1 - Math.exp(-12 * dt));
  const cp = Math.cos(camPitch);
  const back = [-Math.sin(camYaw) * cp, Math.sin(camPitch), -Math.cos(camYaw) * cp];
  // never look through the fountain or a tree's crown: come closer instead
  let room = 99;
  for (const [x, z, r, y0, y1] of inTheWay) {
    const dx = camTarget.x - x,
      dz = camTarget.z - z;
    const a = cp * cp || 1e-6,
      h = dx * back[0] + dz * back[2],
      c = dx * dx + dz * dz - r * r;
    const q = h * h - a * c;
    if (q <= 0 || c <= 0) continue;
    const t = (-h - Math.sqrt(q)) / a;
    if (t < 0 || t > camDist) continue;
    const t1 = (-h + Math.sqrt(q)) / a;
    // (at what height the look passes through it)
    const lo = camTarget.y + back[1] * t,
      hi = camTarget.y + back[1] * Math.min(t1, camDist);
    if (hi > y0 && lo < y1)
      room = Math.min(room, Math.max(t, lo < y0 ? (y0 - camTarget.y) / Math.max(0.05, back[1]) : 0) - 0.35);
  }
  room = Math.max(3.2, room);
  camRoom =
    room < camRoom
      ? lerp(camRoom > 30 ? camDist : camRoom, room, 1 - Math.exp(-14 * dt))
      : Math.min(99, camRoom + dt * 9);
  const dist2 = Math.min(camDist, camRoom);
  camera.position.set(
    camTarget.x + back[0] * dist2,
    camTarget.y + back[1] * dist2,
    camTarget.z + back[2] * dist2,
  );
  if (camera.position.y < 0.5) camera.position.y = 0.5;
  if (FX.shake > 0) {
    const s = FX.shake * FX.shake * 0.6;
    camera.position.x += rand(-s, s);
    camera.position.y += rand(-s, s);
    camera.position.z += rand(-s, s);
  }
  camera.lookAt(camTarget);
  const fov = BASE_FOV() + FX.fov;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  // the shadows are sharpest round the player (a little ahead of them, where we look)
  sun.follow(P.pos.x + Math.sin(camYaw) * 7, P.pos.z + Math.cos(camYaw) * 7);
}

/* ---------- title screen backdrop: a slow drift in front of the four of them ---------- */
function menuCamera(t) {
  const tall = camera.aspect < 1;
  const a = Math.sin(t * 0.11) * 0.16 + 0.06;
  const d = tall ? 11.5 : 7.6;
  // leave the menu's side of the picture free: it is on the left, or at the bottom on a phone held upright
  const wide = clamp((camera.aspect - 1) * 1.6, 0, 1.9);
  const c = new V3(TITLE.x, 1.35, TITLE.z - 0.6);
  camera.position.set(
    c.x + Math.sin(a) * d - wide * 0.6,
    1.5 + Math.sin(t * 0.17) * 0.12,
    c.z + Math.cos(a) * d,
  );
  camera.lookAt(c.x - wide, tall ? -2.1 : 1.45, c.z);
  if (camera.fov !== (tall ? 60 : 40)) {
    camera.fov = tall ? 60 : 40;
    camera.updateProjectionMatrix();
  }
  sun.follow(TITLE.x, TITLE.z);
}

/* ---------- main loop ---------- */
function stepGame(dt) {
  if (game.state === 'dial') {
    updateDial();
    dt *= 0.12; // time slows down while picking a form
  } else if (inp.down.morph && P.state !== 'dead') openDial();
  else if (inp.quick && canMorph() && P.unlocked.includes(FORM_IDS[inp.quick - 1]))
    startMorph(FORM_IDS[inp.quick - 1]);
  if (FX.slow > 0) {
    FX.slow -= dt;
    dt *= FX.slowScale;
  }
  if (FX.hitstop > 0) {
    FX.hitstop -= dt;
    dt *= 0.05;
  }
  game.time += dt;
  if (P.state !== 'dead' && !(game.boss && game.boss.state === 'dying')) game.clock += dt;
  updatePlayer(dt);
  updateBots(dt);
  updateBoss(dt);
  updateWrecks(dt);
  updateShots(dt);
  updatePickups(dt);
  updateWaves(dt);
  updateTimers(dt);
  updateFx(dt);
  updateWorld(dt, game.time);
  ambienceTick(dt);
  updateCamera(dt);
  updateHud(dt);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const gone = (now - last) / 1000;
  if (game.state === 'play') pace.tick(gone);
  const dt = Math.min(0.05, Math.max(0, gone));
  last = now;
  readMove();
  if (inp.down.pause) {
    if (game.state === 'play') pauseGame();
    else if (game.state === 'paused') resumeGame();
  }
  if (game.state === 'menu' || game.state === 'paused' || game.state === 'over') {
    menuNav();
    if (inp.down.back && !$('settings').hidden) closeSettings();
    else if (inp.down.back && game.state === 'paused') resumeGame();
    if (inp.down.back && !$('how').hidden) showScreen('menu');
  }
  if (game.state === 'menu') {
    game.time += dt;
    animateTitle(dt, game.time);
    menuCamera(game.time);
    updateFx(dt);
    updateWorld(dt, game.time);
  } else if (game.state === 'play' || game.state === 'dial') {
    stepGame(dt);
    // a slow phone (under 20 frames a second) takes several steps per picture, so the fight keeps its real
    // speed there; it used to go in slow motion. A long stall is still dropped.
    let left = gone < 1 ? Math.min(0.2, gone) - dt : 0;
    while (left > 0.003 && (game.state === 'play' || game.state === 'dial')) {
      endFrameInput(); // a press counts once, in the first step
      const d = Math.min(0.05, left);
      left -= d;
      stepGame(d);
    }
  } else if (game.state === 'paused' || game.state === 'over') {
    updateFx(game.state === 'over' ? dt : 0);
    if (game.state === 'over') {
      game.time += dt;
      animatePlayer(dt, 0);
      updateCamera(dt);
    }
  }
  renderFrame();
  endFrameInput();
}

/* ---------- start ---------- */
/** Draws everything that will turn up later once, out of sight, so nothing stutters the first time it does. */
async function warmUp() {
  const far = new V3(0, 0, -20);
  const list = [];
  for (const type of ['grunt', 'zapper', 'shield', 'titan']) {
    const r = makeBot(type);
    r.root.position.copy(far);
    scene.add(r.root);
    list.push(r);
  }
  for (const id in P.rigs) P.rigs[id].root.visible = true;
  const [a, b] = [new V3(0, 1, -18), new V3(1, 2, -18)];
  const calm = SETTINGS.shake;
  beam(a, b, '#8fe6ff');
  ring(a, '#ffffff', 2);
  blast(a, 1);
  scrap(a, ['#888888'], 3);
  boards(a, 2);
  const cells = ['hp', 'energy'].map(cell);
  const extra = [...cells, boltMesh(), (rocketProto ||= rocketShape())];
  for (const o of extra) {
    o.position.copy(far);
    scene.add(o);
  }
  updateFx(0.02);
  camera.position.set(0, 3, -10);
  camera.lookAt(far);
  orderShaders();
  await REAL.linked(renderer, (k) => ($('bootMsg').textContent = `Loading ${Math.round(30 + k * 65)}%`));
  renderFrame();
  for (const r of list) MECH.free(r);
  for (const o of extra) scene.remove(o);
  spareCells.hp.push(cells[0]);
  spareCells.energy.push(cells[1]);
  SETTINGS.shake = calm;
  clearFx();
}
async function start() {
  orderShaders(); // the town is there already
  await Promise.all([BEAST.ready, Promise.race([REAL.ready(), new Promise((ok) => setTimeout(ok, 12000))])]);
  $('bootMsg').textContent = 'Loading 30%';
  await REAL.breathe();
  buildRigs();
  resetPlayer(true);
  resetCrates();
  hudForm();
  renderControls();
  showBest();
  await warmUp();
  showScreen('menu');
  $('boot').hidden = false;
  $('boot').classList.add('gone');
  setTimeout(() => ($('boot').hidden = true), 600);
  last = performance.now();
  requestAnimationFrame(frame);
}
start().catch((e) => {
  console.error(e);
  $('bootMsg').textContent = 'The game could not load. Check your internet and reload.';
});
