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
  camPitch = 0.42,
  camDist = 8;
const camTarget = new V3();

/* ---------- waves ---------- */
function startWave(i) {
  game.wave = i;
  const w = WAVES[i];
  game.killedThisWave = 0;
  game.toSpawn = [];
  if (w.unlock && !P.unlocked.includes(w.unlock)) {
    P.unlocked.push(w.unlock);
    banner(
      'NEW FORM UNLOCKED!',
      `${ICON[w.unlock]} ${FORMS[w.unlock].name}: ${FORMS[w.unlock].tag}`,
      'unlock',
      2.6,
    );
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
const CAM_DIST = { kiro: 7, zippit: 7.5, magmaw: 9, boulderback: 10 };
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
  if (game.boss) dist += 3.5;
  camDist = lerp(camDist, dist, 1 - Math.exp(-3 * dt));
  const h = def().height;
  const want = new V3(P.pos.x, P.pos.y * 0.6 + h * 0.75, P.pos.z);
  // during the boss fight, frame a little of the Titan too
  if (game.boss && game.boss.alive) want.lerp(game.boss.pos.clone().setY(3), 0.18);
  camTarget.lerp(want, 1 - Math.exp(-12 * dt));
  const cp = Math.cos(camPitch);
  camera.position.set(
    camTarget.x - Math.sin(camYaw) * cp * camDist,
    camTarget.y + Math.sin(camPitch) * camDist,
    camTarget.z - Math.cos(camYaw) * cp * camDist,
  );
  if (camera.position.y < 0.6) camera.position.y = 0.6;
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
  // keep the sun's shadow box around the player
  sun.position
    .copy(SUN_DIR)
    .multiplyScalar(70)
    .add(sun.target.position.set(P.pos.x, 0, P.pos.z));
}

/* ---------- title screen backdrop: a slow orbit around Kiro ---------- */
function menuCamera(t) {
  const a = t * 0.12;
  camera.position.set(Math.sin(a) * 16, 6 + Math.sin(t * 0.3), Math.cos(a) * 16 + 6);
  camera.lookAt(0, 1.5, 8);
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
  if (game.state === 'play') adaptTick(now - last);
  const gone = (now - last) / 1000;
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
    menuCamera(game.time);
    P.rig.root.position.set(0, 0, 8);
    P.rig.root.rotation.y = Math.sin(game.time * 0.5) * 0.6;
    walkAnim(P.rig, 0, 0, game.time);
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
buildRigs();
resetPlayer(true);
resetCrates();
hudForm();
renderControls();
showBest();
showScreen('menu');
requestAnimationFrame(frame);
