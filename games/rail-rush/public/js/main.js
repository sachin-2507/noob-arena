// Main game loop, HUD, live 3D shop, missions and run orchestration for Rail Rush.
import {
  GRAVITY,
  FAST_DROP_VEL,
  ROLL_DUR,
  CHUNK_LEN,
  TRAIN_H,
  OVERDRIVE_MAX,
  OVERDRIVE_DUR,
  GRAVITY_DUR,
  HOVERBOARD_DUR,
  STUMBLE_DUR,
  MAX_UPGRADE_LVL,
  RUNNERS,
  BOARDS,
  UPGRADES,
} from './data.js';
import {
  speedAt,
  biomeAt,
  upgradeCost,
  powerDuration,
  tickCoyote,
  consumeJump,
  generateChunk,
  generateJetpackCoins,
  upcomingTrainAlert,
  resolvePlayerObstacles,
  createMissions,
  advanceMissions,
  laneX,
} from './rules.js';
import { loadSave, writeSave } from './store.js';
import { createWorld } from './world.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

const $ = (id) => document.getElementById(id);

if (location.pathname.startsWith('/play/')) {
  $('lobbyLink').href = '/';
  $('lobbyLink2').href = '/';
}

let save = loadSave();
const findRunner = (id) => RUNNERS.find((r) => r.id === id) || RUNNERS[0];
const findBoard = (id) => BOARDS.find((b) => b.id === id) || BOARDS[0];
const runnerStyle = () => findRunner(save.runner);
const boardStyle = () => findBoard(save.board);

const world = createWorld($('game'), runnerStyle(), boardStyle());
const audio = createAudio(save.sound);

let phase = 'menu'; // 'menu' | 'play' | 'countdown' | 'pause' | 'end'
let shopTab = 'runners';
let returnToEnd = false;
let previewRunnerId = save.runner;
let previewBoardId = save.board;
let hitstop = 0;
let stepTimer = 0;
let resumeCountdown = 0;
let lastCountdownShown = 0;
let bannerTimer = 0;
let missionToastTimer = 0;
let scoreRollRaf = 0;

let state = makeInitialState();
// test hook (?debug only): read-only access to the run, as the other games have
if (new URLSearchParams(location.search).has('debug'))
  window.RR = {
    get state() {
      return state;
    },
    get phase() {
      return phase;
    },
    world: world.debug,
    save,
    left: world.left,
    play: () => startRun(),
    /** One step of the game by hand (a tab in the background gets no frames). */
    step(dt = 1 / 60, draw = true) {
      if (phase === 'play') updateRun(dt);
      if (draw) world.render(state, dt, (RR.t = (RR.t || 0) + dt));
    },
  };

function makeInitialState() {
  return {
    zNext: 48,
    safeLane: 1, // the open lane of the last chunk made (the runner starts in the middle)
    dodgeLane: null, // the lane beside that chunk's gravity portal, if it had one
    lastBarrier: null, // where the last barrier in each lane ended (generateChunk keeps them spaced)
    endOpen: null, // lanes open at the end of the last chunk made
    portalNextZ: 420,
    obstacles: [],
    coins: [],
    pickups: [],
    portals: [],
    score: 0,
    runCoins: 0,
    closeCalls: 0,
    smashes: 0,
    odCharge: 0,
    gravityTimer: 0,
    magnetTimer: 0,
    x2Timer: 0,
    sneakersTimer: 0,
    boardCd: 0,
    shopPreview: false,
    shopPreviewBoard: false,
    running: false, // a run is on (the world makes nothing new in the meantime)
    over: '', // how it ended: 'crash' or 'caught'
    player: {
      z: 0,
      y: 0,
      vy: 0,
      x: 0,
      lane: 1,
      prevLane: 1,
      laneSwitchTimer: 0,
      laneTilt: 0,
      onGround: true,
      coyoteTimer: 0,
      rolling: false,
      rollTimer: 0,
      overdrive: 0,
      jetpack: 0,
      board: 0,
      stumble: 0,
      invuln: 0,
    },
  };
}

function popup(text) {
  const host = $('pops');
  const el = document.createElement('div');
  el.className = 'pop';
  el.style.top = `${28 + (host.children.length % 3) * 5}%`;
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function showBanner(title, sub = '') {
  const b = $('banner');
  b.querySelector('b').textContent = title;
  b.querySelector('small').textContent = sub;
  b.classList.add('on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('on'), 1900);
}

function showMissionToast(m) {
  $('missionToastText').textContent = m.label;
  $('missionToastReward').textContent = `+${m.reward} ★`;
  const toast = $('missionToast');
  toast.hidden = false;
  clearTimeout(missionToastTimer);
  missionToastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2600);
}

function resetRunEffects() {
  $('pops').innerHTML = '';
  $('flash').className = '';
  $('banner').classList.remove('on');
  clearTimeout(bannerTimer);
  clearTimeout(missionToastTimer);
  $('missionToast').hidden = true;
  $('trainAlert').hidden = true;
  $('countdown').hidden = true;
  cancelAnimationFrame(scoreRollRaf);
  hitstop = 0;
  stepTimer = 0;
  resumeCountdown = 0;
  lastCountdownShown = 0;
}

function showScreen(name) {
  for (const id of ['menu', 'shop', 'missions', 'how', 'pause', 'end']) {
    $(id).hidden = id !== name;
  }
  $('hud').hidden = name !== 'hud';
}

function refreshMenuMeta() {
  $('bankCoins').textContent = save.coins;
  $('shopCoins').textContent = save.coins;
  const snd = `Sound: ${audio.isEnabled() ? 'ON' : 'OFF'}`;
  $('soundBtn').textContent = snd;
  $('soundBtn2').textContent = snd;
  $('bestLine').textContent =
    save.bestScore > 0 ? `Best: ${save.bestScore.toLocaleString()} pts · ${save.bestDist} m` : '';
}

function trackMission(event, amount = 1, absolute = false) {
  const done = advanceMissions(save.missions, event, amount, absolute);
  if (!done.length) return;
  for (const m of done) {
    save.coins += m.reward;
    showMissionToast(m);
  }
  audio.missionComplete();
  // Replace completed missions immediately so the player always has fresh goals
  const left = save.missions.filter((m) => !m.done);
  save.missions = left.concat(
    createMissions(
      Math.random,
      done.length,
      left.map((m) => m.event),
    ),
  );
  writeSave(save);
}

function startRun() {
  resetRunEffects();
  audio.unlock();
  audio.setPaused(false);
  input.clear();
  world.clearEntities();
  state = makeInitialState();
  // Pre-generate 3 chunks ahead
  for (let i = 0; i < 3; i++) spawnNextChunk();
  phase = 'play';
  state.running = true;
  showScreen('hud');
  showBanner('Run!', 'Dodge close to fill Overdrive');
}

function goMenu() {
  resetRunEffects();
  audio.setPaused(false);
  world.clearEntities();
  state = makeInitialState();
  previewRunnerId = save.runner;
  previewBoardId = save.board;
  world.rebuildRunner(runnerStyle(), boardStyle());
  phase = 'menu';
  refreshMenuMeta();
  showScreen('menu');
}

function spawnNextChunk() {
  const spawnPortal = state.zNext >= state.portalNextZ && state.gravityTimer <= 0;
  const ch = generateChunk(state.zNext, state.player.z, Math.random, {
    spawnPortal,
    prevSafe: state.safeLane,
    prevDodge: state.dodgeLane,
    lastBarrier: state.lastBarrier,
    prevOpen: state.endOpen,
  });
  state.lastBarrier = ch.lastBarrier;
  state.endOpen = ch.endOpen;
  // a portal is only placed where it can be stepped round; if this chunk had no room, try the next one
  if (ch.portals.length) state.portalNextZ = state.zNext + 440;
  state.safeLane = ch.safeLane;
  state.dodgeLane = ch.dodgeLane;
  state.obstacles.push(...ch.obstacles);
  state.coins.push(...ch.coins);
  state.pickups.push(...ch.pickups);
  state.portals.push(...ch.portals);
  state.zNext = ch.z1;
}

function spawnJetpackCoinStream(zStart, durSec) {
  const count = Math.max(18, Math.round(durSec * 4.2));
  state.coins.push(...generateJetpackCoins(zStart, count));
}

function activateBoard() {
  if (phase !== 'play') return;
  const p = state.player;
  if (p.board > 0 || state.boardCd > 0 || p.jetpack > 0) return;
  p.board = HOVERBOARD_DUR;
  audio.boardDeploy();
  popup('Hoverboard');
  world.spawnBurst(p.x, p.y + 0.3, 0, boardStyle().color, 14, 9);
}

function pauseGame() {
  if (phase !== 'play' && phase !== 'countdown') return;
  phase = 'pause';
  resumeCountdown = 0;
  lastCountdownShown = 0;
  $('countdown').hidden = true;
  audio.setPaused(true);
  refreshMenuMeta();
  showScreen('pause');
}

function showCountdownNum(n) {
  const cd = $('countdown');
  const num = $('countdownNum');
  cd.hidden = false;
  num.textContent = String(n);
  // Restart pop animation cleanly
  num.style.animation = 'none';
  void num.offsetWidth;
  num.style.animation = '';
}

function resumeGame() {
  if (phase !== 'pause') return;
  audio.unlock();
  audio.setPaused(false);
  input.clear();
  phase = 'countdown';
  resumeCountdown = 1.95;
  lastCountdownShown = 3;
  showScreen('hud');
  showCountdownNum(3);
  audio.countdownTick(false);
}

const input = createInput({
  onBoard: activateBoard,
  onPause: () => {
    if (phase === 'play' || phase === 'countdown') pauseGame();
    else if (phase === 'pause') resumeGame();
  },
});

function handleActions() {
  const p = state.player;
  const flipped = world.isFlipped();

  input.consume((act) => {
    if (phase !== 'play') return true;
    if (act === 'left' || act === 'right') {
      const rawDir = act === 'left' ? -1 : 1;
      const dir = flipped ? -rawDir : rawDir;
      const target = Math.max(0, Math.min(2, p.lane + dir));
      if (target !== p.lane) {
        p.prevLane = p.lane;
        p.lane = target;
        p.laneSwitchTimer = 0.24;
        p.laneTilt = dir * 0.45;
        audio.lane();
      }
      return true;
    }
    if (act === 'jump') {
      if (p.jetpack > 0) return true;
      if (consumeJump(p, state.sneakersTimer > 0)) {
        audio.jump();
        world.spawnDust?.(p.x, p.y, 0, 4);
        return true;
      }
      return false; // keep buffered briefly until landing
    }
    if (act === 'roll') {
      if (p.jetpack > 0) return true;
      if (!p.onGround && p.vy > FAST_DROP_VEL * 0.5) {
        p.vy = FAST_DROP_VEL;
        p.rolling = true;
        p.rollTimer = ROLL_DUR;
        audio.drop();
      } else {
        p.rolling = true;
        p.rollTimer = ROLL_DUR;
        audio.roll();
      }
      return true;
    }
    return true;
  });
}

function addOverdriveCharge(baseAmount) {
  const p = state.player;
  if (p.overdrive > 0) return;
  const bonus = 1 + (runnerStyle().closeCallBonus || 0) + (p.board > 0 ? boardStyle().chargeBoost || 0 : 0);
  state.odCharge = Math.min(OVERDRIVE_MAX, state.odCharge + baseAmount * bonus);
  if (state.odCharge >= OVERDRIVE_MAX) {
    state.odCharge = 0;
    p.overdrive = OVERDRIVE_DUR + (runnerStyle().overdriveBonus || 0);
    hitstop = 0.05;
    audio.overdrive();
    world.addShake(0.5);
    world.spawnBurst(p.x, p.y + 1, 0, 0xffe2ac, 22, 14);
    world.spawnShockwave?.(p.x, p.y + 0.8, 0, 0xffe2ac);
    showBanner('Overdrive!', 'Nothing can stop you now');
  }
}

function animateEndStats(finalScore, dist, runCoins, closeCalls) {
  cancelAnimationFrame(scoreRollRaf);
  const elScore = $('statScore');
  const elDist = $('statDist');
  const elCoins = $('statCoins');
  const elClose = $('statClose');
  const start = performance.now();
  const dur = 620;

  const step = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const ease = 1 - Math.pow(1 - t, 3);
    if (elScore) elScore.textContent = Math.round(finalScore * ease).toLocaleString();
    if (elDist) elDist.textContent = `${Math.round(dist * ease)} m`;
    if (elCoins) elCoins.textContent = `+${Math.round(runCoins * ease)}`;
    if (elClose) elClose.textContent = String(Math.round(closeCalls * ease));
    if (t < 1 && phase === 'end') {
      scoreRollRaf = requestAnimationFrame(step);
    }
  };
  scoreRollRaf = requestAnimationFrame(step);
}

function finishRun() {
  phase = 'end';
  state.running = false;
  state.over = state.player.stumble > 0 ? 'caught' : 'crash';
  $('trainAlert').hidden = true;
  $('countdown').hidden = true;
  audio.crash();
  world.addShake(0.85);

  const finalScore = Math.floor(state.score);
  const dist = Math.floor(state.player.z);
  const isNewBest = finalScore > save.bestScore;
  if (isNewBest) save.bestScore = finalScore;
  if (dist > save.bestDist) save.bestDist = dist;
  save.coins += state.runCoins;
  writeSave(save);

  $('endTitle').textContent = state.player.stumble > 0 ? 'Caught!' : 'Wiped out';
  $('endBadge').hidden = !isNewBest;
  $('stats').innerHTML = `
    <div class="stat"><small>Score</small><b id="statScore">0</b></div>
    <div class="stat"><small>Distance</small><b id="statDist">0 m</b></div>
    <div class="stat"><small>Coins</small><b id="statCoins">+0</b></div>
    <div class="stat"><small>Close calls</small><b id="statClose">0</b></div>
  `;
  refreshMenuMeta();
  showScreen('end');
  animateEndStats(finalScore, dist, state.runCoins, state.closeCalls);
}

function updateTrainAlert(p, flipped) {
  const alertObj = upcomingTrainAlert(p, state.obstacles, 76);
  if (alertObj && alertObj.train && !alertObj.train._horned) {
    alertObj.train._horned = true;
    const pan = (laneX(alertObj.lane) - p.x) / 6.4;
    audio.horn(flipped ? -pan : pan);
  }

  // Also trigger a softer Doppler horn if an oncoming train rushes past in an adjacent lane
  for (const ob of state.obstacles) {
    if (ob.smashed || ob.kind !== 'train' || !(ob.speed > 0) || ob._horned) continue;
    const dz = ob.z0 - p.z;
    if (dz > 8 && dz < 54) {
      ob._horned = true;
      const pan = (laneX(ob.lane) - p.x) / 6.4;
      audio.horn(flipped ? -pan : pan);
    }
  }

  const box = $('trainAlert');
  if (!alertObj) {
    box.hidden = true;
    return;
  }

  box.hidden = false;
  const dots = $('trainLaneDots').children;
  const visualLane = flipped ? 2 - alertObj.lane : alertObj.lane;
  for (let i = 0; i < 3; i++) {
    dots[i].classList.toggle('hot', i === visualLane);
  }
  $('trainAlertText').textContent = 'EXPRESS IN YOUR LANE!';
}

/** Change a HUD text only when it's different: this runs every step. */
function put(id, v) {
  const el = $(id);
  const s = String(v);
  if (el.textContent !== s) el.textContent = s;
}
let chipsShown = null;
function updateRun(dt) {
  if (hitstop > 0) {
    hitstop -= dt;
    return;
  }

  handleActions();
  const p = state.player;
  const spd = speedAt(p.z, p.overdrive > 0, p.jetpack > 0);
  p.z += spd * dt;

  // Move oncoming trains
  for (const ob of state.obstacles) {
    if (ob.speed > 0 && !ob.smashed) {
      ob.z0 -= ob.speed * dt;
      ob.z1 -= ob.speed * dt;
    }
  }

  // Smooth lateral lane lerp
  const targetX = laneX(p.lane);
  p.x += (targetX - p.x) * Math.min(1, dt * 16);
  p.laneTilt *= Math.max(0, 1 - dt * 10);
  if (p.laneSwitchTimer > 0) p.laneSwitchTimer = Math.max(0, p.laneSwitchTimer - dt);

  // Timers
  if (p.rollTimer > 0) {
    p.rollTimer -= dt;
    if (p.rollTimer <= 0) p.rolling = false;
  }
  if (p.overdrive > 0) p.overdrive = Math.max(0, p.overdrive - dt);
  if (p.jetpack > 0) p.jetpack = Math.max(0, p.jetpack - dt);
  if (p.board > 0) {
    p.board = Math.max(0, p.board - dt);
    if (p.board === 0) state.boardCd = 8;
  }
  if (state.boardCd > 0) state.boardCd = Math.max(0, state.boardCd - dt);
  if (p.stumble > 0) p.stumble = Math.max(0, p.stumble - dt);
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (state.gravityTimer > 0) state.gravityTimer = Math.max(0, state.gravityTimer - dt);
  if (state.magnetTimer > 0) state.magnetTimer = Math.max(0, state.magnetTimer - dt);
  if (state.x2Timer > 0) state.x2Timer = Math.max(0, state.x2Timer - dt);
  if (state.sneakersTimer > 0) state.sneakersTimer = Math.max(0, state.sneakersTimer - dt);

  // Resolve obstacles & roof support
  const wasOnGround = p.onGround;
  const { supportY, events } = resolvePlayerObstacles(p, state.obstacles);

  if (p.jetpack > 0) {
    p.y += (8.5 - p.y) * Math.min(1, dt * 6);
    p.vy = 0;
    p.onGround = false;
  } else {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= supportY) {
      if (!wasOnGround && p.vy < -10) {
        world.spawnDust?.(p.x, supportY, 0, 5);
        if (p.rolling) world.spawnSparks?.(p.x, supportY + 0.1, 0, 0, 8);
      }
      p.y = supportY;
      p.vy = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
    }
  }
  tickCoyote(p, dt);

  // Footstep sounds & rail clickety-clack ambience (footstep dust runs in world.render)
  const surface = p.jetpack > 0 || !p.onGround ? 'air' : p.y >= TRAIN_H - 0.8 ? 'roof' : 'track';
  audio.tickRail(dt, true, spd, surface);
  if (p.onGround && !p.rolling && p.jetpack <= 0 && p.board <= 0) {
    stepTimer += dt * (spd / 24);
    if (stepTimer >= 0.21) {
      stepTimer %= 0.21;
      audio.footstep(surface);
    }
  }

  // Multiplier
  const mult = save.multBonus * (state.x2Timer > 0 ? 2 : 1) * (state.gravityTimer > 0 ? 2 : 1);
  state.score += spd * dt * 2.2 * mult;
  trackMission('distance', Math.floor(p.z), true);

  // Process obstacle events
  for (const ev of events) {
    if (ev.type === 'roof') {
      trackMission('roof', 1);
    } else if (ev.type === 'close_call') {
      state.closeCalls++;
      state.score += 100 * mult;
      addOverdriveCharge(24);
      audio.closeCall();
      popup(`Close call +${100 * mult}`);
      world.spawnBurst(p.x, p.y + 1.1, 0, 0xdfeaf2, 10, 9);
      trackMission('close_call', 1);
    } else if (ev.type === 'smash') {
      state.smashes++;
      state.score += 150 * mult;
      hitstop = 0.04;
      audio.smash();
      world.addShake(0.45);
      world.spawnBurst(p.x, p.y + 1.4, -1, 0xffe2ac, 18, 15);
      world.spawnSparks?.(p.x, p.y + 1.2, -1, 0, 14);
      world.spawnShockwave?.(p.x, p.y + 1.2, -1, 0xffe2ac, 14);
      popup(`Smash +${150 * mult}`);
      trackMission('smash', 1);
    } else if (ev.type === 'stumble') {
      if (p.invuln > 0) continue;
      if (p.stumble > 0) {
        finishRun();
        return;
      }
      p.stumble = STUMBLE_DUR;
      p.invuln = 0.8;
      audio.stumble();
      world.addShake(0.35);
      world.spawnSparks?.(p.x, p.y + 1.0, 0, Math.sign(p.x - laneX(p.prevLane)) || 1, 14);
      popup('Watch out!');
    } else if (ev.type === 'board_blast') {
      const blast = boardStyle().blastRadius || 18;
      p.board = 0;
      state.boardCd = 8;
      p.invuln = 1.4;
      for (const ob of state.obstacles) {
        if (Math.abs(ob.z0 - p.z) < blast) ob.smashed = true;
      }
      audio.smash();
      world.addShake(0.6);
      world.spawnBurst(p.x, p.y + 1.2, 0, boardStyle().color, 26, 16);
      world.spawnShockwave?.(p.x, p.y + 1.0, 0, boardStyle().color, blast);
      popup('Board took the hit');
    } else if (ev.type === 'crash') {
      if (p.invuln > 0) continue;
      finishRun();
      return;
    }
  }

  // Collect coins (with Magnet or Mag-Glider pull)
  const magnetRange =
    state.magnetTimer > 0 ? 14 : p.board > 0 && boardStyle().builtInMagnet ? boardStyle().builtInMagnet : 0;
  const coinVal = Math.round(1 * (1 + (runnerStyle().coinBonus || 0)));

  for (const c of state.coins) {
    if (c.collected) continue;
    const dz = c.z - p.z;
    if (dz < -2.5 || dz > 16) continue;
    const cx = c.mx !== undefined ? c.mx : laneX(c.lane);
    const cy = c.my !== undefined ? c.my : c.y;
    const distToPlayer = Math.hypot(cx - p.x, cy - (p.y + 1.0), dz);
    if (magnetRange > 0 && distToPlayer < magnetRange) {
      c.mx = cx + (p.x - cx) * Math.min(1, dt * 14);
      c.my = cy + (p.y + 1.0 - cy) * Math.min(1, dt * 14);
      c.z += (p.z - c.z) * Math.min(1, dt * 14);
    }
    if (Math.hypot((c.mx ?? cx) - p.x, (c.my ?? cy) - (p.y + 1.0), c.z - p.z) < 1.55) {
      c.collected = true;
      state.runCoins += coinVal;
      state.score += 10 * mult;
      addOverdriveCharge(2.2);
      audio.coin();
      trackMission('coins', coinVal);
    }
  }

  // Collect pickups
  for (const pu of state.pickups) {
    if (pu.collected) continue;
    if (pu.lane === p.lane && Math.abs(pu.z - p.z) < 1.8 && Math.abs(pu.y - (p.y + 1.0)) < 2.2) {
      pu.collected = true;
      audio.powerup();
      world.spawnBurst(p.x, p.y + 1.2, 0, 0xffe9b0, 14, 10);
      if (pu.kind === 'magnet') {
        state.magnetTimer = powerDuration('magnet', save.upgrades.magnet);
        popup('Coin magnet');
      } else if (pu.kind === 'jetpack') {
        const dur = powerDuration('jetpack', save.upgrades.jetpack);
        p.jetpack = dur;
        spawnJetpackCoinStream(p.z, dur);
        popup('Jetpack');
      } else if (pu.kind === 'sneakers') {
        state.sneakersTimer = powerDuration('sneakers', save.upgrades.sneakers);
        popup('Super sneakers');
      } else if (pu.kind === 'x2') {
        state.x2Timer = powerDuration('mult', save.upgrades.mult);
        popup('Double score');
      } else if (pu.kind === 'board') {
        p.board = HOVERBOARD_DUR;
        state.boardCd = 0;
        audio.boardDeploy();
        popup('Free hoverboard');
      }
    }
  }

  // Enter Gravity Portals (warned a moment before, so flipping upside down is never a surprise)
  for (const pt of state.portals) {
    if (pt.triggered) continue;
    if (!pt.warned && pt.z - p.z < speedAt(p.z) * 2.2 && pt.z > p.z) {
      pt.warned = true;
      showBanner('Gravity ring ahead', 'Run through to flip the world for 2× score, or step round it');
    }
    if (pt.lane === p.lane && Math.abs(pt.z - p.z) < 2.0 && p.y < 3.6) {
      pt.triggered = true;
      state.gravityTimer = GRAVITY_DUR;
      addOverdriveCharge(25);
      audio.portal();
      world.addShake(0.45);
      world.spawnBurst(p.x, p.y + 1.5, 0, 0xbfe0ff, 24, 14);
      world.spawnShockwave?.(p.x, p.y + 1.5, 0, 0xbfe0ff);
      const fl = $('flash');
      fl.className = 'warp';
      setTimeout(() => (fl.className = ''), 320);
      showBanner('Upside down', 'Double score while it lasts');
      trackMission('portal', 1);
    }
  }

  // Spawn ahead & prune behind
  while (state.zNext < p.z + CHUNK_LEN * 2.4) spawnNextChunk();
  const cutoff = p.z - 28;
  if (state.obstacles.length > 40)
    state.obstacles = state.obstacles.filter((o) => o.z1 > cutoff && !o.smashed);
  if (state.coins.length > 140) state.coins = state.coins.filter((c) => c.z > cutoff && !c.collected);
  if (state.pickups.length > 20) state.pickups = state.pickups.filter((x) => x.z > cutoff && !x.collected);
  if (state.portals.length > 8) state.portals = state.portals.filter((x) => x.z > cutoff && !x.triggered);

  // Update HUD
  put('scoreVal', Math.floor(state.score).toLocaleString());
  put('multBadge', `×${mult}`);
  put('runCoins', state.runCoins);
  put('biomeTag', state.gravityTimer > 0 ? 'Upside down' : biomeAt(p.z).current.name);
  put('speedVal', `${Math.round(spd * 3.6)} km/h`);
  put('distVal', `${Math.floor(p.z)} m`);

  updateTrainAlert(p, world.isFlipped());

  const odWrap = $('odFill').parentElement.parentElement;
  if (p.overdrive > 0) {
    put('odTitle', `Smash! ${p.overdrive.toFixed(1)}s`);
    $('odFill').style.width = `${(p.overdrive / OVERDRIVE_DUR) * 100}%`;
    odWrap.classList.add('hot');
  } else {
    put('odTitle', 'Overdrive');
    $('odFill').style.width = `${state.odCharge}%`;
    odWrap.classList.remove('hot');
  }

  const chips = [];
  if (state.gravityTimer > 0)
    chips.push(`<span class="chip grav">Gravity 2× ${Math.ceil(state.gravityTimer)}s</span>`);
  if (p.jetpack > 0) chips.push(`<span class="chip">Jetpack ${Math.ceil(p.jetpack)}s</span>`);
  if (state.magnetTimer > 0) chips.push(`<span class="chip">Magnet ${Math.ceil(state.magnetTimer)}s</span>`);
  if (state.sneakersTimer > 0)
    chips.push(`<span class="chip">Sneakers ${Math.ceil(state.sneakersTimer)}s</span>`);
  if (state.x2Timer > 0) chips.push(`<span class="chip">2× ${Math.ceil(state.x2Timer)}s</span>`);
  const chipHtml = chips.join('');
  if (chipHtml !== chipsShown) $('timers').innerHTML = chipsShown = chipHtml;

  const bb = $('boardBtn');
  bb.classList.toggle('active', p.board > 0);
  bb.classList.toggle('cd', state.boardCd > 0 && p.board <= 0);
  put(
    'boardSub',
    p.board > 0 ? `${Math.ceil(p.board)}s` : state.boardCd > 0 ? `${Math.ceil(state.boardCd)}s` : 'Ready',
  );

  if (p.stumble > 0) $('flash').classList.add('danger');
  else $('flash').classList.remove('danger');
}

// Shop rendering & live 3D preview
function updateShopPreview() {
  const r = findRunner(previewRunnerId);
  const b = findBoard(previewBoardId);
  const rOwned = save.ownedRunners.includes(r.id);
  const bOwned = save.ownedBoards.includes(b.id);
  const tag = !rOwned || !bOwned ? ' (Preview)' : '';
  $('shopPreviewLabel').textContent = `${r.name} · ${b.name}${tag}`;
}

function renderShop() {
  state.shopPreviewBoard = shopTab === 'boards';
  $('shopCoins').textContent = save.coins;
  for (const b of $('shopTabs').querySelectorAll('.tab')) {
    b.classList.toggle('on', b.dataset.tab === shopTab);
  }
  updateShopPreview();
  const el = $('shopList');
  if (shopTab === 'runners') {
    el.innerHTML = RUNNERS.map((r) => {
      const owned = save.ownedRunners.includes(r.id);
      const eq = save.runner === r.id;
      const prev = previewRunnerId === r.id && !eq;
      const btn = eq
        ? `<button class="buyBtn on" type="button" disabled>Equipped</button>`
        : owned
          ? `<button class="buyBtn eq" type="button" data-kind="runner" data-id="${r.id}">Equip</button>`
          : `<button class="buyBtn" type="button" data-kind="runner" data-id="${r.id}" ${save.coins < r.cost ? `aria-disabled="true" data-short="${r.cost - save.coins}"` : ''}>${r.cost} ★</button>`;
      return `<div class="shopRow ${prev ? 'previewing' : ''}" data-preview-kind="runner" data-preview-id="${r.id}"><div><b>${r.name}, ${r.title}</b><small>${r.perk}</small></div>${btn}</div>`;
    }).join('');
  } else if (shopTab === 'boards') {
    el.innerHTML = BOARDS.map((b) => {
      const owned = save.ownedBoards.includes(b.id);
      const eq = save.board === b.id;
      const prev = previewBoardId === b.id && !eq;
      const btn = eq
        ? `<button class="buyBtn on" type="button" disabled>Equipped</button>`
        : owned
          ? `<button class="buyBtn eq" type="button" data-kind="board" data-id="${b.id}">Equip</button>`
          : `<button class="buyBtn" type="button" data-kind="board" data-id="${b.id}" ${save.coins < b.cost ? `aria-disabled="true" data-short="${b.cost - save.coins}"` : ''}>${b.cost} ★</button>`;
      return `<div class="shopRow ${prev ? 'previewing' : ''}" data-preview-kind="board" data-preview-id="${b.id}"><div><b>${b.name}</b><small>${b.desc}</small></div>${btn}</div>`;
    }).join('');
  } else {
    el.innerHTML = UPGRADES.map((u) => {
      const lvl = save.upgrades[u.id] || 1;
      const cost = upgradeCost(lvl);
      const dur = powerDuration(u.id, lvl).toFixed(1);
      const btn =
        lvl >= MAX_UPGRADE_LVL
          ? `<button class="buyBtn on" type="button" disabled>MAX</button>`
          : `<button class="buyBtn" type="button" data-kind="upg" data-id="${u.id}" ${save.coins < cost ? `aria-disabled="true" data-short="${cost - save.coins}"` : ''}>${cost} ★</button>`;
      return `<div class="shopRow"><div><b>${u.name} (Lv.${lvl}/${MAX_UPGRADE_LVL})</b><small>${u.desc} · ${dur}s</small></div>${btn}</div>`;
    }).join('');
  }
}

$('shopTabs').addEventListener('click', (e) => {
  const b = e.target.closest('.tab');
  if (!b) return;
  shopTab = b.dataset.tab;
  renderShop();
});

$('shopList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-kind]');
  if (b) {
    if (b.disabled) return;
    if (b.dataset.short) {
      // too few stars: say how many more (a disabled button gave no reason and ignored the tap)
      clearTimeout(b._need);
      b.classList.remove('need');
      void b.offsetWidth;
      b.classList.add('need');
      b._label ??= b.textContent;
      b.textContent = `Need ${b.dataset.short} ★`;
      b._need = setTimeout(() => {
        b.classList.remove('need');
        b.textContent = b._label;
      }, 1500);
      audio.deny();
      return;
    }
    const { kind, id } = b.dataset;
    if (kind === 'runner') {
      const r = RUNNERS.find((x) => x.id === id);
      if (!save.ownedRunners.includes(id)) {
        if (save.coins < r.cost) return;
        save.coins -= r.cost;
        save.ownedRunners.push(id);
      }
      save.runner = id;
      previewRunnerId = id;
      world.rebuildRunner(findRunner(previewRunnerId), findBoard(previewBoardId));
    } else if (kind === 'board') {
      const bd = BOARDS.find((x) => x.id === id);
      if (!save.ownedBoards.includes(id)) {
        if (save.coins < bd.cost) return;
        save.coins -= bd.cost;
        save.ownedBoards.push(id);
      }
      save.board = id;
      previewBoardId = id;
      world.setBoardColors(findBoard(previewBoardId));
    } else if (kind === 'upg') {
      const lvl = save.upgrades[id] || 1;
      const cost = upgradeCost(lvl);
      if (lvl >= MAX_UPGRADE_LVL || save.coins < cost) return;
      save.coins -= cost;
      save.upgrades[id] = lvl + 1;
    }
    audio.powerup();
    writeSave(save);
    refreshMenuMeta();
    renderShop();
    return;
  }

  const row = e.target.closest('.shopRow[data-preview-kind]');
  if (!row) return;
  const { previewKind, previewId } = row.dataset;
  if (previewKind === 'runner') {
    previewRunnerId = previewId;
    world.rebuildRunner(findRunner(previewRunnerId), findBoard(previewBoardId));
    audio.lane();
    renderShop();
  } else if (previewKind === 'board') {
    previewBoardId = previewId;
    world.setBoardColors(findBoard(previewBoardId));
    audio.lane();
    renderShop();
  }
});

function renderMissions() {
  $('missList').innerHTML = save.missions
    .map((m) => {
      const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
      return `<div class="missRow"><div class="missTop"><b>${m.label} (${m.progress}/${m.target})</b><span>+${m.reward} ★</span></div><div class="missBar"><i style="width:${pct}%"></i></div></div>`;
    })
    .join('');
}

function openShop(fromEnd) {
  returnToEnd = fromEnd;
  if (fromEnd) {
    world.clearEntities();
    state = makeInitialState();
  }
  previewRunnerId = save.runner;
  previewBoardId = save.board;
  state.shopPreview = true;
  world.rebuildRunner(findRunner(previewRunnerId), findBoard(previewBoardId));
  renderShop();
  showScreen('shop');
}

function closeShop() {
  state.shopPreview = false;
  state.shopPreviewBoard = false;
  if (previewRunnerId !== save.runner || previewBoardId !== save.board) {
    previewRunnerId = save.runner;
    previewBoardId = save.board;
    world.rebuildRunner(runnerStyle(), boardStyle());
  }
  showScreen(returnToEnd ? 'end' : 'menu');
}

// Button bindings
$('playBtn').onclick = startRun;
$('againBtn').onclick = startRun;
$('pauseBtn').onclick = pauseGame;
$('resumeBtn').onclick = resumeGame;
$('restartBtn').onclick = startRun;
$('boardBtn').onclick = activateBoard;

$('quitBtn').onclick = $('menuBtn').onclick = goMenu;
$('shopBtn').onclick = () => openShop(false);
$('endShopBtn').onclick = () => openShop(true);
$('shopBack').onclick = closeShop;
$('missBtn').onclick = () => {
  renderMissions();
  showScreen('missions');
};
$('missBack').onclick = () => showScreen('menu');
$('howBtn').onclick = () => showScreen('how');
$('howBack').onclick = () => showScreen('menu');

function toggleSound() {
  audio.setEnabled(!audio.isEnabled());
  save.sound = audio.isEnabled();
  writeSave(save);
  refreshMenuMeta();
}
$('soundBtn').onclick = toggleSound;
$('soundBtn2').onclick = toggleSound;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (phase === 'play' || phase === 'countdown') pauseGame();
    audio.setPaused(true);
  } else if (phase !== 'pause') {
    audio.setPaused(false);
  }
});

// ---------- controller in menus
// D-pad / left stick moves between buttons, A presses, B goes back (or resumes), Start plays from the menu
// and runs again from the results. Gameplay reads the pad in input.js.
const MENU_SCREENS = ['menu', 'shop', 'missions', 'how', 'pause', 'end'];
const MENU_BACK = { shop: 'shopBack', missions: 'missBack', how: 'howBack', pause: 'resumeBtn' };
let padPrevM = null; // null until the first poll, so buttons held then (from the lobby) aren't presses
input.onPadLost(() => (padPrevM = null)); // nor ones held as a pad is plugged back in
let padNav = { dir: '', t: 0 };
let padEl = null;
let padKey = '';
let padUsed = false;
let padScreen = '';
let padScreenAt = 0;
const padKeyOf = (el) =>
  el.id ||
  (el.dataset.tab && 't:' + el.dataset.tab) ||
  (el.dataset.kind && 'b:' + el.dataset.id) ||
  (el.dataset.previewId && 'r:' + el.dataset.previewId) ||
  '';
function padItems(root) {
  return [...root.querySelectorAll('button, a[href], .shopRow[data-preview-kind]')].filter(
    (el) => !el.disabled && el.offsetParent !== null,
  );
}
function setPadFocus(el) {
  padEl?.classList.remove('padFocus');
  padEl = el;
  padKey = el ? padKeyOf(el) : '';
  if (!el) return;
  el.classList.add('padFocus');
  el.scrollIntoView({ block: 'nearest' });
}
function padMove(dir, items) {
  if (!padEl) return setPadFocus(items.find((el) => el.classList.contains('playBtn')) || items[0]);
  const a = padEl.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best = null;
  let bd = Infinity;
  for (const el of items) {
    if (el === padEl) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const ok = dir === 'up' ? dy < -4 : dir === 'down' ? dy > 4 : dir === 'left' ? dx < -4 : dx > 4;
    if (!ok) continue;
    const vert = dir === 'up' || dir === 'down';
    const d = (vert ? Math.abs(dy) : Math.abs(dx)) + (vert ? Math.abs(dx) : Math.abs(dy)) * 2;
    if (d < bd) {
      bd = d;
      best = el;
    }
  }
  if (best) {
    setPadFocus(best);
    audio.lane();
  }
}
function pollMenuPad(dt) {
  const gp = input.pad();
  if (!gp) return;
  const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
  if (!padPrevM) padPrevM = gp.buttons.map((_, i) => b(i));
  const hit = (i) => b(i) && !padPrevM[i];
  const ax = gp.axes[0] || 0;
  const ay = gp.axes[1] || 0;
  if (gp.buttons.some((_, i) => hit(i)) || Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5) padUsed = true;
  const name = phase === 'play' || phase === 'countdown' ? '' : MENU_SCREENS.find((id) => !$(id).hidden);
  if (name !== padScreen) {
    padScreen = name;
    padScreenAt = performance.now();
  }
  // a fresh screen ignores presses for a moment (mashing jump as you crash shouldn't skip the results)
  const settled = performance.now() - padScreenAt > 450;
  if (name) {
    const items = padItems($(name));
    if (padEl && !items.includes(padEl)) {
      // the screen changed or was redrawn: keep the same item if it is still there
      const same = padKey && items.find((el) => padKeyOf(el) === padKey);
      setPadFocus(same || null);
    }
    if (padUsed && !padEl) setPadFocus(items.find((el) => el.classList.contains('playBtn')) || items[0]);
    let dir = '';
    if (b(12) || ay < -0.6) dir = 'up';
    else if (b(13) || ay > 0.6) dir = 'down';
    else if (b(14) || ax < -0.6) dir = 'left';
    else if (b(15) || ax > 0.6) dir = 'right';
    if (dir) {
      if (dir !== padNav.dir) {
        padNav = { dir, t: 0.4 };
        padMove(dir, items);
      } else if ((padNav.t -= dt) <= 0) {
        padNav.t = 0.14;
        padMove(dir, items);
      }
    } else padNav.dir = '';
    if (settled) {
      if (hit(0) && padEl) {
        audio.unlock();
        padEl.click();
      } else if (hit(1) && MENU_BACK[name]) $(MENU_BACK[name]).click();
      else if (hit(9) && name === 'menu') $('playBtn').click();
      else if (hit(9) && name === 'end') $('againBtn').click();
    }
  } else if (padEl) setPadFocus(null);
  padPrevM = gp.buttons.map((_, i) => b(i));
}
addEventListener('pointerdown', () => {
  padUsed = false;
  setPadFocus(null);
});

// Animation loop
let lastTs = performance.now();
refreshMenuMeta();
showScreen('menu');

function loop(now) {
  requestAnimationFrame(loop);
  const gone = (now - lastTs) / 1000;
  const dt = Math.min(0.05, Math.max(0.001, gone));
  lastTs = now;
  input.pollGamepad();
  pollMenuPad(dt);

  if (phase === 'play') {
    // a slow phone (under 20 frames a second) takes several steps per picture, so the run keeps its real
    // speed there; it used to go in slow motion. A long stall is still dropped.
    let left = gone < 1 ? Math.min(0.2, gone) : 0;
    while (left > 0.05 && phase === 'play') {
      updateRun(0.05);
      left -= 0.05;
    }
    if (phase === 'play') updateRun(Math.max(0.001, left));
    audio.tickBgm(dt, true, state.player.overdrive > 0 || state.gravityTimer > 0);
  } else if (phase === 'countdown') {
    resumeCountdown -= dt;
    if (resumeCountdown <= 0) {
      $('countdown').hidden = true;
      phase = 'play';
      audio.countdownTick(true);
      showBanner('Go!', '');
    } else {
      const n = Math.max(1, Math.ceil(resumeCountdown / 0.65));
      if (n !== lastCountdownShown) {
        lastCountdownShown = n;
        showCountdownNum(n);
        audio.countdownTick(false);
      }
    }
  } else if (phase === 'menu' || (phase === 'end' && state.shopPreview)) {
    // Gentle idle showcase scroll on the live 3D background
    state.player.z += (state.shopPreview ? 6 : 12) * dt;
    while (state.zNext < state.player.z + CHUNK_LEN * 2) spawnNextChunk();
    const cutoff = state.player.z - 20;
    if (state.obstacles.length > 30) state.obstacles = state.obstacles.filter((o) => o.z1 > cutoff);
    if (state.coins.length > 90) state.coins = state.coins.filter((c) => c.z > cutoff);
    if (state.pickups.length > 16) state.pickups = state.pickups.filter((x) => x.z > cutoff);
    if (state.portals.length > 6) state.portals = state.portals.filter((x) => x.z > cutoff);
  }

  world.render(state, dt, now / 1000);
}
world.open(state).finally(() =>
  requestAnimationFrame((t) => {
    lastTs = t;
    loop(t);
  }),
);
