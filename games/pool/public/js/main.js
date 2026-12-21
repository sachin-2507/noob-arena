// 8 Ball Pool app: menus, aiming and shooting, the computer player, pass-and-play and online rooms.
import { W, H, R, Sim, STEP, canPlace, aimInfo, FOOT } from './physics.js';
import { newGame, applyShot, targets, groupOf, left } from './rules.js';
import { TableView, BALL_COLORS, FELTS, CUES } from './render.js';
import { save, persist } from './store.js';
import { sfx, buzz } from './sound.js';
import { confetti } from './fx.js';
import { startPad, moveFocus, setFocus } from './pad.js';
import { Net, newCode, pid } from './net.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEVEL_HELP = {
  easy: 'Misses a fair bit. Good for a relaxed game.',
  medium: 'Pots the easy ones and sometimes plays safe.',
  hard: 'Rarely misses and plans the next shot.',
};
const EMOTES = ['👍', '😂', '😮', '😎', '🔥', '😭', '🎱', '👏'];
const SHOT_MS = 45000;

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

/* ================= helpers ================= */
let cur = 'home',
  settingsBack = 'home';
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  cur = id;
  if (id === 'home') renderHome();
  if (id === 'settings') renderSettings();
  if (id === 'game') requestAnimationFrame(layout);
}
function overlay(id, on = true) {
  $(id).hidden = !on;
  if (on && padUsed) {
    const b = $(id).querySelector('button:not([hidden])');
    if (b) setFocus(b);
  }
}
const topOverlay = () => [...document.querySelectorAll('.overlay')].find((o) => !o.hidden);
function toast(t, ms = 2400) {
  const el = $('toast');
  el.textContent = t;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), ms);
}
let confirmYes = null;
function ask(title, text, yes, fn) {
  $('cTitle').textContent = title;
  $('cText').textContent = text;
  $('cYes').textContent = yes;
  confirmYes = fn;
  overlay('confirm');
}
$('cYes').onclick = () => {
  overlay('confirm', false);
  const f = confirmYes;
  confirmYes = null;
  f?.();
};
$('cNo').onclick = () => overlay('confirm', false);
const setName = (v) => {
  save.name = String(v)
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .slice(0, 14);
  persist();
};

/* ================= home ================= */
const view = new TableView($('table'));
function renderHome() {
  $('hContinue').hidden = !(save.bot || save.local);
  if (save.bot)
    $('contInfo').textContent =
      `vs Computer (${save.bot.level[0].toUpperCase() + save.bot.level.slice(1)}) · shot ${save.bot.st.shots + 1}`;
  else if (save.local) $('contInfo').textContent = `Pass & play · shot ${save.local.st.shots + 1}`;
  const s = save.stats;
  const w = s.easy.w + s.medium.w + s.hard.w;
  const parts = [];
  if (w) parts.push(`${w} win${w > 1 ? 's' : ''} vs computer`);
  if (s.online.w + s.online.l) parts.push(`Online ${s.online.w}W ${s.online.l}L`);
  $('stats').textContent = parts.join(' · ');
  drawHero();
}
function drawHero() {
  const cv = $('heroArt');
  const dpr = Math.min(devicePixelRatio || 1, 3);
  cv.width = 320 * dpr;
  cv.height = 110 * dpr;
  const c = cv.getContext('2d');
  c.setTransform(dpr * 2.2, 0, 0, dpr * 2.2, 0, 0);
  const fake = Object.create(TableView.prototype);
  fake.c = c;
  fake.portrait = false;
  const rack = [
    [8, 72, 25],
    [1, 49, 13],
    [11, 49, 37],
    [3, 95, 13],
    [14, 95, 37],
  ];
  for (const [n, x, y] of rack) fake.drawBall(n, x, y);
  fake.drawBall(0, 20, 25);
  fake.drawBall(9, 122, 25);
}
$('hBot').onclick = () => {
  renderBotSetup();
  show('botSetup');
};
$('hLocal').onclick = () => {
  save.local = null;
  startLocal(newGame(Math.random, 0));
};
$('hOnline').onclick = () => openOnline();
$('hSet').onclick = () => {
  settingsBack = 'home';
  show('settings');
};
$('hContinue').onclick = () => {
  if (save.bot) startBot(save.bot.level, save.bot.st);
  else if (save.local) startLocal(save.local.st);
};
for (const b of document.querySelectorAll('.screen .back'))
  b.addEventListener('click', () => {
    if (b.closest('#settings') && settingsBack === 'game') return show('game');
    show('home');
  });

const botOpts = { level: 'medium' };
function renderBotSetup() {
  for (const b of document.querySelectorAll('[data-opt=level] button')) {
    b.setAttribute('aria-pressed', String(b.dataset.v === botOpts.level));
    b.onclick = () => {
      botOpts.level = b.dataset.v;
      sfx.click();
      renderBotSetup();
    };
  }
  $('levelHelp').textContent = LEVEL_HELP[botOpts.level];
  $('botWarn').hidden = !(save.bot && save.bot.st.shots > 1); // starting over counts it as a loss
}
$('botGo').onclick = () => {
  if (save.bot && save.bot.st.shots > 1) save.stats[save.bot.level].l++; // quitting a game counts as a loss
  startBot(botOpts.level, newGame(Math.random, 0));
};

/* ================= game state ================= */
let mode = null; // 'bot' | 'local' | 'online'
let st = null; // the rules state (see rules.js)
let level = 'medium';
let names = ['You', 'Computer'];
let phase = 'idle'; // 'aim' | 'shoot' | 'over'
const aim = { a: 0, power: 0, spinX: 0, spinY: 0 };
let place = null; // { x, y, ok } where you're putting the cue ball (ball in hand)
let shotRun = null; // { before, shot, sim, t0, strikeAt, after, evIndex }
let drops = []; // balls falling into pockets { n, x, y, px, py, t0 }
let otherAim = null; // the online opponent's cue { a, p, x, y }
let botRun = null; // the computer's aim animation
let botReq = 0;
let counted = false;

function mySeat() {
  if (mode === 'bot') return 0;
  if (mode === 'local') return st ? st.turn : 0;
  return online.seat;
}
function myTurn() {
  if (!st || st.over) return false;
  if (mode === 'local') return true;
  if (mode === 'bot') return st.turn === 0;
  return online.seat === st.turn;
}
const canAct = () => phase === 'aim' && myTurn() && !botRun && !topOverlay();

function cuePos() {
  if (place && st.ballInHand && myTurn()) return place;
  if (otherAim && otherAim.x != null && st.ballInHand && !myTurn()) return { x: otherAim.x, y: otherAim.y };
  if (botRun && botRun.cue) return botRun.cue;
  return st.balls[0];
}
function ballsNow() {
  if (shotRun?.sim) return shotRun.sim.b;
  const c = cuePos();
  return st.balls.map((b) => (b.n === 0 ? { ...b, x: c.x, y: c.y, on: true } : b));
}

function startBot(lvl, state) {
  mode = 'bot';
  level = lvl;
  names = [save.name || 'You', 'Computer'];
  begin(state);
}
function startLocal(state) {
  mode = 'local';
  names = ['Player 1', 'Player 2'];
  begin(state);
}
function begin(state) {
  st = state;
  phase = st.over ? 'over' : 'aim';
  shotRun = null;
  drops = [];
  botRun = null;
  otherAim = null;
  counted = false;
  botReq++;
  for (const o of document.querySelectorAll('.overlay')) o.hidden = true;
  show('game');
  resetAim();
  saveGame();
  onTurn(true);
}

function resetAim() {
  aim.power = 0;
  aim.spinX = aim.spinY = 0;
  const c = st.balls[0];
  if (st.ballInHand) {
    let x = c.x,
      y = c.y;
    if (!c.on || !canPlace(st.balls, x, y, st.kitchen)) [x, y] = [W * 0.2, H / 2];
    if (!canPlace(st.balls, x, y, st.kitchen)) {
      for (let k = 0; k < 200; k++) {
        x = R + Math.random() * (st.kitchen ? W * 0.25 - 2 * R : W - 2 * R);
        y = R + Math.random() * (H - 2 * R);
        if (canPlace(st.balls, x, y, st.kitchen)) break;
      }
    }
    place = { x, y, ok: true, lastX: x, lastY: y };
  } else place = null;
  // point at the rack on the break, otherwise at the nearest ball we may hit
  const from = place || c;
  let tx = FOOT.x,
    ty = FOOT.y;
  if (!st.breakShot) {
    const ts = targets(st)
      .map((n) => st.balls[n])
      .filter((b) => b.on);
    ts.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
    if (ts[0]) [tx, ty] = [ts[0].x, ts[0].y];
  }
  aim.a = Math.atan2(ty - from.y, tx - from.x);
  updateSpinDot();
}

function saveGame() {
  if (mode === 'bot') save.bot = st.over ? null : { level, st };
  if (mode === 'local') save.local = st.over ? null : { st };
  persist();
}

/** A turn begins (or the game was loaded): HUD, messages, and the computer's move. */
function onTurn(first = false) {
  renderHud();
  setControls();
  if (st.over) return;
  if (first) {
    const who = names[st.turn];
    if (st.breakShot) message(st.turn === mySeat() && mode !== 'local' ? 'You break!' : `${who} breaks!`);
  }
  if (mode === 'bot' && st.turn === 1) runBot();
  else if (mode === 'online' && myTurn() && !first) {
    sfx.turn();
    buzz(30);
  }
}

/* ================= shooting ================= */
function shoot() {
  if (!canAct()) return;
  if (aim.power < 0.02) return;
  let balls = st.balls,
    cue = null;
  if (st.ballInHand) {
    if (!place || !canPlace(st.balls, place.x, place.y, st.kitchen)) {
      toast('Put the cue ball somewhere free first');
      return;
    }
    cue = { x: place.x, y: place.y };
    balls = st.balls.map((b) => (b.n === 0 ? { n: 0, x: cue.x, y: cue.y, on: true } : b));
  }
  const shot = {
    dx: Math.cos(aim.a),
    dy: Math.sin(aim.a),
    power: aim.power,
    spinX: aim.spinX,
    spinY: aim.spinY,
  };
  if (mode === 'online') net.send({ t: 'shot', seq: st.shots, cue, ...shot });
  playShot({ ...st, balls }, shot, null);
}

/** Animates a shot from a position; `after` is the server's result online (or null). */
function playShot(before, shot, after) {
  phase = 'shoot';
  place = null;
  otherAim = null;
  const now = performance.now();
  shotRun = {
    before,
    shot,
    sim: null,
    t0: now,
    strikeAt: now + 120,
    after,
    evIndex: 0,
    steps: 0,
    pull: aim.power,
  };
  sfx.cue(shot.power);
  buzz(Math.round(10 + shot.power * 30));
  setControls();
  message('');
}

function stepShot(now) {
  const run = shotRun;
  if (!run.sim) {
    if (now < run.strikeAt) return;
    run.sim = new Sim(run.before.balls, run.shot);
    run.simStart = now;
  }
  const sim = run.sim;
  // real time: 480 steps a second (catching up after a slow frame, but never more than half a second)
  const want = Math.min(sim.steps + 240, Math.floor((now - run.simStart) / 1000 / STEP));
  while (sim.moving && sim.steps < want) {
    sim.step();
    for (; run.evIndex < sim.events.length; run.evIndex++) {
      const e = sim.events[run.evIndex];
      if (e.k === 'hit') sfx.clack(e.v);
      else if (e.k === 'rail') e.v > 60 && sfx.rail(e.v);
      else if (e.k === 'pot') {
        const b = sim.b[e.a];
        const P = POCKET_XY[e.pocket];
        drops.push({ n: e.a, x: b.x, y: b.y, px: P.x, py: P.y, t0: now });
        sfx.pot();
        buzz(20);
      }
    }
  }
  if (!sim.moving) finishShot();
}
const POCKET_XY = [
  { x: -9, y: -9 },
  { x: W / 2, y: -15 },
  { x: W + 9, y: -9 },
  { x: -9, y: H + 9 },
  { x: W / 2, y: H + 15 },
  { x: W + 9, y: H + 9 },
];

function finishShot() {
  const run = shotRun;
  let next;
  if (mode === 'online') {
    if (!run.after) {
      run.waiting = true; // the server's verdict hasn't arrived yet
      return;
    }
    next = run.after;
  } else next = applyShot(run.before, run.sim.result(), run.sim);
  shotRun = null;
  st = next;
  phase = st.over ? 'over' : 'aim';
  announce();
  saveGame();
  if (st.over) return gameOver();
  resetAim();
  onTurn();
}

function announce() {
  const L = st.last;
  if (!L) return;
  const who = names[L.who];
  const me = L.who === mySeat() && mode !== 'local';
  const nextName = names[st.turn];
  if (L.foul) {
    sfx.foul();
    const youNext = st.turn === mySeat() && mode !== 'local';
    message(
      `${me ? 'Foul! ' + L.foul : `Foul by ${who}: ${L.foul.replace(/^You /, '').replace(/^The /, 'the ')}`}. ${youNext ? 'You have' : nextName + ' has'} ball in hand.`,
      'foul',
    );
    return;
  }
  if (L.assigned) {
    const g = L.assigned;
    message(`${me ? 'You are' : who + ' is'} ${g}${L.again ? ', go again!' : '.'}`, 'good');
    return;
  }
  if (L.respot) return message('The 8 went in on the break, so it goes back on the spot.');
  if (L.again) {
    const n = L.potted.length;
    message(
      me ? 'Nice! Shoot again.' : `${who} potted ${n > 1 ? n + ' balls' : 'a ball'} and goes again.`,
      'good',
    );
    return;
  }
  message(mode === 'local' || st.turn !== mySeat() ? `${nextName}'s turn` : 'Your turn');
}
let msgTimer = 0;
function message(text, kind = '') {
  const el = $('msg');
  el.textContent = text;
  el.className = kind;
  clearTimeout(msgTimer);
  if (text) msgTimer = setTimeout(() => (el.textContent = ''), kind === 'foul' ? 5000 : 3500);
}

function gameOver() {
  phase = 'over';
  setControls();
  renderHud();
  const o = st.over;
  const meSeat = mySeat();
  let title, icon, win;
  if (mode === 'local') {
    title = `${names[o.winner]} wins!`;
    icon = '🏆';
    win = true;
    if (!counted) save.stats.local.games++;
  } else if (mode === 'online' && online.seat < 0) {
    title = `${names[o.winner]} wins`;
    icon = '🎱';
    win = false;
  } else {
    win = o.winner === meSeat;
    title = win ? 'You win!' : 'You lost';
    icon = win ? '🏆' : '😔';
    const rec = mode === 'online' ? save.stats.online : save.stats[level];
    if (!counted) rec[win ? 'w' : 'l']++;
  }
  counted = true;
  const nameOf = (seat) => (mode !== 'local' && seat === meSeat ? 'You' : names[seat]);
  const loser = nameOf(1 - o.winner);
  const why = {
    'potted the 8': `${nameOf(o.winner)} potted the 8.`,
    'potted the 8 with a foul': `${loser} potted the 8 with a foul.`,
    'potted the 8 too early': `${loser} potted the 8 too early.`,
    resigned: `${loser} gave up.`,
    'left the game': `${loser} left the game.`,
  }[o.reason];
  $('overIcon').textContent = icon;
  $('overTitle').textContent = title;
  $('overReason').textContent = why || '';
  $('overAgain').textContent = mode === 'online' ? 'Rematch' : 'Play again';
  $('overAgain').hidden = mode === 'online' && online.seat < 0;
  saveGame();
  setTimeout(() => {
    if (phase !== 'over') return;
    if (win) {
      sfx.win();
      confetti();
    } else sfx.lose();
    overlay('over');
  }, 900);
}
$('overAgain').onclick = () => {
  overlay('over', false);
  if (mode === 'bot') startBot(level, newGame(Math.random, st.over.winner === 0 ? 1 : 0));
  else if (mode === 'local') startLocal(newGame(Math.random, 1 - st.over.winner));
  else if (mode === 'online') {
    net.send({ t: 'rematch' });
    message('Rematch asked. Waiting for your opponent…');
  }
};
$('overHome').onclick = () => {
  overlay('over', false);
  leaveGame();
};

/* ================= the computer ================= */
let worker = null,
  workerBroken = false;
const botWaiters = new Map();
function thinkHere(id, state, resolve) {
  import('./bot.js').then(({ chooseShot }) =>
    setTimeout(() => {
      try {
        resolve({ id, shot: chooseShot(state, level) });
      } catch (err) {
        resolve({ id, error: String(err && err.message) });
      }
    }, 20),
  );
}
function askBot(state) {
  const id = ++botReq;
  return new Promise((resolve) => {
    if (workerBroken) return thinkHere(id, state, resolve);
    try {
      if (!worker) {
        worker = new Worker(new URL('./bot-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = (e) => {
          const f = botWaiters.get(e.data.id);
          botWaiters.delete(e.data.id);
          f?.resolve(e.data);
        };
        // a browser that can't run the worker (old iOS): think on the page instead
        worker.onerror = (e) => {
          e.preventDefault?.();
          worker = null;
          workerBroken = true;
          const waiting = [...botWaiters.entries()];
          botWaiters.clear();
          for (const [wid, w] of waiting) thinkHere(wid, w.state, w.resolve);
        };
      }
      botWaiters.set(id, { resolve, state });
      worker.postMessage({ id, state, level });
    } catch {
      workerBroken = true;
      thinkHere(id, state, resolve);
    }
  });
}
/** A plain shot at the nearest ball the computer may hit, if choosing a shot ever fails. */
function simpleShot(state) {
  const c = state.balls[0];
  const from = state.ballInHand || !c.on ? { x: W * 0.2, y: H / 2 } : c;
  const t = targets(state)
    .map((n) => state.balls[n])
    .filter((b) => b.on)
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
  const tx = t ? t.x : FOOT.x,
    ty = t ? t.y : FOOT.y;
  const l = Math.hypot(tx - from.x, ty - from.y) || 1;
  const cue = state.ballInHand && canPlace(state.balls, from.x, from.y, state.kitchen) ? from : null;
  return { cue, dx: (tx - from.x) / l, dy: (ty - from.y) / l, power: 0.5, spinX: 0, spinY: 0 };
}
async function runBot() {
  const t0 = performance.now();
  const stAt = st;
  const d = await askBot(st);
  if (mode !== 'bot' || st !== stAt || phase !== 'aim' || d.id !== botReq) return;
  if (d.error || !d.shot) d.shot = simpleShot(st); // never leave the game stuck on the computer's turn
  const shot = d.shot;
  const wait = Math.max(0, (shot.think || 700) - (performance.now() - t0));
  const start = performance.now() + wait;
  const c0 = st.balls[0];
  botRun = {
    shot,
    start,
    from: { x: c0.on ? c0.x : W * 0.2, y: c0.on ? c0.y : H / 2 },
    cue: st.ballInHand ? { x: c0.on ? c0.x : W * 0.2, y: c0.on ? c0.y : H / 2 } : null,
    a0: aim.a,
    a1: Math.atan2(shot.dy, shot.dx),
  };
}
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
function stepBot(now) {
  const b = botRun;
  const t = now - b.start;
  if (t < 0) return;
  const s = b.shot;
  // 1. carry the cue ball to its spot, 2. turn the cue, 3. pull back, 4. strike
  if (b.cue && s.cue) {
    const k = ease(clamp(t / 500, 0, 1));
    b.cue = { x: b.from.x + (s.cue.x - b.from.x) * k, y: b.from.y + (s.cue.y - b.from.y) * k };
  }
  const t2 = t - (s.cue ? 550 : 0);
  let da = b.a1 - b.a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  aim.a = b.a0 + da * ease(clamp(t2 / 800, 0, 1));
  aim.power = s.power * ease(clamp((t2 - 850) / 450, 0, 1));
  if (t2 > 1400) {
    botRun = null;
    aim.a = b.a1;
    let balls = st.balls;
    if (s.cue) balls = st.balls.map((x) => (x.n === 0 ? { n: 0, x: s.cue.x, y: s.cue.y, on: true } : x));
    playShot(
      { ...st, balls },
      { dx: s.dx, dy: s.dy, power: s.power, spinX: s.spinX || 0, spinY: s.spinY || 0 },
      null,
    );
  }
}

/* ================= drawing ================= */
function frame(now) {
  requestAnimationFrame(frame);
  if (cur !== 'game' || !st) return;
  if (shotRun) stepShot(now);
  if (botRun) stepBot(now);
  pollGamepad(now);
  keyAim(now);
  draw(now);
  tickTimer();
}
requestAnimationFrame(frame);

function draw(now) {
  view.felt = save.settings.felt;
  view.cue = save.settings.cue;
  view.begin();
  view.drawTable();
  const mine = canAct();
  if (st.ballInHand && st.kitchen && phase === 'aim') view.drawKitchen();
  const balls = ballsNow();
  for (const b of balls) if (b.on) view.drawBall(b.n, b.x, b.y);
  drops = drops.filter((d) => now - d.t0 < 260);
  for (const d of drops) {
    const k = (now - d.t0) / 260;
    view.drawBall(d.n, d.x + (d.px - d.x) * k, d.y + (d.py - d.y) * k, { scale: 1 - k * 0.55, alpha: 1 - k });
  }
  if (phase === 'aim' && !st.over) {
    const c = cuePos();
    const dx = Math.cos(aim.a),
      dy = Math.sin(aim.a);
    if (mine && st.ballInHand && place) view.drawPlacing(place.x, place.y, place.ok);
    // aiming line for you (and for the friend next to you in pass-and-play)
    if (mine) {
      const info = aimInfo(balls, dx, dy);
      const ok = !info || info.ball < 0 || st.breakShot || targets(st).includes(info.ball);
      view.drawGuide(c, info, ok, save.settings.guide);
    }
    if (mine || botRun) view.drawCue(c, dx, dy, 6 + aim.power * 95);
    else if (otherAim) view.drawCue(c, Math.cos(otherAim.a), Math.sin(otherAim.a), 6 + otherAim.p * 95);
  } else if (shotRun && !shotRun.sim) {
    // the strike: the cue darts forward
    const k = clamp((now - shotRun.t0) / 120, 0, 1);
    const c = shotRun.before.balls[0];
    view.drawCue(c, shotRun.shot.dx, shotRun.shot.dy, (6 + shotRun.pull * 95) * (1 - k) - 4 * k);
  }
}

/* ================= HUD ================= */
function renderHud() {
  for (const seat of [0, 1]) {
    const el = $('pl' + seat);
    el.classList.toggle('turn', !!st && !st.over && st.turn === seat);
    const nm = names[seat] || '';
    el.querySelector('.av b').textContent = (nm.trim()[0] || '?').toUpperCase();
    let off = '';
    if (mode === 'online' && online.state?.gone?.[seat]) off = ' <span class="off">offline</span>';
    el.querySelector('.pname').innerHTML = esc(nm) + off;
    const g = st?.groups[seat];
    const box = el.querySelector('.pballs');
    if (!g) box.textContent = st?.breakShot ? '' : 'open table';
    else {
      const nums = g === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
      const done = left(st, g) === 0;
      box.innerHTML =
        nums
          .map((n) => {
            const on = st.balls[n].on;
            return `<i class="${n > 8 ? 'st ' : ''}${on ? '' : 'gone'}" style="background-color:${BALL_COLORS[n]}"></i>`;
          })
          .join('') + (done ? `<i style="background-color:#111"></i>` : '');
    }
  }
  $('emoBtn').hidden = mode !== 'online';
}
function tickTimer() {
  for (const seat of [0, 1]) {
    const ring = $('pl' + seat).querySelector('.ring');
    let frac = 0;
    if (mode === 'online' && online.state && !st.over && st.turn === seat && phase === 'aim') {
      const left = online.left - (performance.now() - online.recvAt);
      frac = clamp(left / SHOT_MS, 0, 1);
      ring.classList.toggle('low', left < 10000);
      if (seat === online.seat && left < 8000 && left > 0) {
        const s = Math.ceil(left / 1000);
        if (s !== tickTimer.s) {
          tickTimer.s = s;
          sfx.tick();
        }
      }
    }
    ring.style.strokeDashoffset = String(113.1 * (1 - frac));
  }
}

function setControls() {
  const on = canAct();
  for (const id of ['power', 'fine', 'spinBtn']) $(id).classList.toggle('off', !on);
  $('powerTxt').textContent = on ? 'PULL' : '';
}

/* ================= layout ================= */
function layout() {
  if (cur !== 'game') return;
  const w = innerWidth,
    h = innerHeight;
  const cs = getComputedStyle(document.documentElement);
  const px = (v) => parseFloat(v) || 0;
  const probe = $('hud').getBoundingClientRect();
  const top = probe.bottom + 6;
  const sb = px(getComputedStyle($('game')).paddingBottom);
  void cs;
  const portrait = h > w * 1.05;
  const ctl = $('controls');
  ctl.classList.toggle('port', portrait);
  const safeL = parseFloat(getComputedStyle($('hud')).left) - 8;
  const safeR = w - parseFloat(getComputedStyle($('hud')).right) - 8;
  const P = $('power').style,
    F = $('fine').style,
    S = $('spinBtn').style;
  if (portrait) {
    const ch = 66;
    const bottom = h - 10 - Math.max(sb, 0) - bottomSafe();
    view.fit(w, h, 6, top, w - 12, bottom - ch - 8 - top, true);
    Object.assign(P, {
      left: '84px',
      right: '12px',
      top: bottom - ch + 'px',
      height: ch + 'px',
      width: 'auto',
    });
    Object.assign(F, { left: '84px', right: '12px', top: bottom - ch - 0 + 'px', height: '0px' });
    // fine aim strip sits above the power bar, spin button on the left
    Object.assign(F, { top: bottom - ch - 44 + 'px', height: '36px' });
    Object.assign(S, { left: '14px', top: bottom - ch + 6 + 'px' });
    view.fit(w, h, 6, top, w - 12, bottom - ch - 52 - top, true);
  } else {
    const side = 64;
    const x0 = safeL + 8 + side + 8,
      x1 = safeR - 8 - side - 8;
    view.fit(w, h, x0, top, x1 - x0, h - top - 10 - bottomSafe(), false);
    const b = view.box;
    Object.assign(P, {
      left: safeL + 10 + 'px',
      width: side - 6 + 'px',
      top: b.y + 'px',
      height: b.h + 'px',
      right: 'auto',
    });
    Object.assign(F, {
      left: safeR - side + 'px',
      width: side - 14 + 'px',
      top: b.y + 'px',
      height: b.h - 70 + 'px',
      right: 'auto',
    });
    Object.assign(S, { left: safeR - side - 2 + 'px', top: b.y + b.h - 56 + 'px' });
  }
}
function bottomSafe() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(el);
  const v = el.getBoundingClientRect().height;
  el.remove();
  return v;
}
addEventListener('resize', () => layout());

/* ================= input: table ================= */
const cvs = $('table');
let drag = null;
function tablePoint(e) {
  return view.toTable(e.clientX, e.clientY);
}
function aimAt(tx, ty) {
  const c = cuePos();
  if (Math.hypot(tx - c.x, ty - c.y) < R * 0.8) return;
  aim.a = Math.atan2(ty - c.y, tx - c.x);
  sendAim();
}
cvs.addEventListener('pointerdown', (e) => {
  if (!canAct()) return;
  const [tx, ty] = tablePoint(e);
  try {
    try {
      cvs.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  } catch {}
  if (st.ballInHand && place && Math.hypot(tx - place.x, ty - place.y) < R * 3.2) {
    drag = { kind: 'place', id: e.pointerId, ox: place.x - tx, oy: place.y - ty };
    return;
  }
  drag = { kind: 'aim', id: e.pointerId };
  aimAt(tx, ty);
});
cvs.addEventListener('pointermove', (e) => {
  const [tx, ty] = tablePoint(e);
  if (drag && drag.id === e.pointerId) {
    if (drag.kind === 'place') movePlace(tx + drag.ox, ty + drag.oy);
    else aimAt(tx, ty);
  } else if (
    e.pointerType === 'mouse' &&
    !e.buttons &&
    canAct() &&
    tx > -40 &&
    tx < W + 40 &&
    ty > -40 &&
    ty < H + 40
  )
    aimAt(tx, ty);
});
const endDrag = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  if (drag.kind === 'place' && place && !place.ok) {
    place.x = place.lastX;
    place.y = place.lastY;
    place.ok = true;
  }
  drag = null;
};
cvs.addEventListener('pointerup', endDrag);
cvs.addEventListener('pointercancel', endDrag);

function movePlace(x, y) {
  if (!place) return;
  x = clamp(x, R, st.kitchen ? W * 0.25 : W - R);
  y = clamp(y, R, H - R);
  place.x = x;
  place.y = y;
  place.ok = canPlace(st.balls, x, y, st.kitchen);
  if (place.ok) {
    place.lastX = x;
    place.lastY = y;
  }
  sendAim();
}

/* ================= input: power bar, fine aim, spin ================= */
let powerDrag = null;
const pw = $('power');
pw.addEventListener('pointerdown', (e) => {
  if (!canAct()) return;
  e.preventDefault();
  try {
    try {
      pw.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  } catch {}
  powerDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
pw.addEventListener('pointermove', (e) => {
  if (!powerDrag || powerDrag.id !== e.pointerId) return;
  const r = pw.getBoundingClientRect();
  const port = $('controls').classList.contains('port');
  const d = port ? e.clientX - powerDrag.x : e.clientY - powerDrag.y;
  aim.power = clamp(d / ((port ? r.width : r.height) * 0.85), 0, 1);
  renderPower();
  sendAim();
});
const powerEnd = (e) => {
  if (!powerDrag || powerDrag.id !== e.pointerId) return;
  powerDrag = null;
  if (e.type === 'pointerup' && aim.power >= 0.02) shoot();
  else aim.power = 0;
  renderPower();
};
pw.addEventListener('pointerup', powerEnd);
pw.addEventListener('pointercancel', powerEnd);
function renderPower() {
  const port = $('controls').classList.contains('port');
  const pct = aim.power * 100 + '%';
  $('powerFill').style[port ? 'width' : 'height'] = phase === 'aim' && myTurn() ? pct : '0%';
  $('powerFill').style[port ? 'height' : 'width'] = '';
  $('powerTxt').textContent = !canAct() ? '' : aim.power > 0.02 ? Math.round(aim.power * 100) + '%' : 'PULL';
}

let fineDrag = null;
const fine = $('fine');
fine.addEventListener('pointerdown', (e) => {
  if (!canAct()) return;
  e.preventDefault();
  try {
    try {
      fine.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  } catch {}
  fineDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
fine.addEventListener('pointermove', (e) => {
  if (!fineDrag || fineDrag.id !== e.pointerId) return;
  const port = $('controls').classList.contains('port');
  const d = port ? e.clientX - fineDrag.x : e.clientY - fineDrag.y;
  fineDrag.x = e.clientX;
  fineDrag.y = e.clientY;
  aim.a += d * 0.0011;
  const tex = $('fineTex');
  fineDrag.off = ((fineDrag.off || 0) + d) % 36;
  tex.style.transform = port ? `translateX(${fineDrag.off}px)` : `translateY(${fineDrag.off}px)`;
  sendAim();
});
const fineEnd = (e) => {
  if (fineDrag && fineDrag.id === e.pointerId) fineDrag = null;
};
fine.addEventListener('pointerup', fineEnd);
fine.addEventListener('pointercancel', fineEnd);

$('spinBtn').onclick = () => {
  if (!canAct()) return;
  overlay('spin');
  updateSpinDot();
};
const pad = $('spinPad');
let spinDrag = false;
function setSpinFrom(e) {
  const r = pad.getBoundingClientRect();
  let x = ((e.clientX - r.left) / r.width) * 2 - 1,
    y = ((e.clientY - r.top) / r.height) * 2 - 1;
  const l = Math.hypot(x, y);
  if (l > 0.8) {
    x *= 0.8 / l;
    y *= 0.8 / l;
  }
  aim.spinX = +(x / 0.8).toFixed(2);
  aim.spinY = +(-y / 0.8).toFixed(2);
  updateSpinDot();
}
pad.addEventListener('pointerdown', (e) => {
  spinDrag = true;
  try {
    try {
      pad.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  } catch {}
  setSpinFrom(e);
});
pad.addEventListener('pointermove', (e) => spinDrag && setSpinFrom(e));
pad.addEventListener('pointerup', () => (spinDrag = false));
$('spinReset').onclick = () => {
  aim.spinX = aim.spinY = 0;
  updateSpinDot();
};
$('spinDone').onclick = () => overlay('spin', false);
$('spin').addEventListener('click', (e) => e.target === $('spin') && overlay('spin', false));
function updateSpinDot() {
  for (const [id, k] of [
    ['spinDot', 0.8],
    ['spinPadDot', 0.8],
  ]) {
    const el = $(id);
    el.style.left = 50 + aim.spinX * k * 50 + '%';
    el.style.top = 50 - aim.spinY * k * 50 + '%';
  }
}

/* ================= menu ================= */
$('menuBtn').onclick = () => openMenu();
function openMenu() {
  const btns = [];
  if (mode === 'bot' || mode === 'local') btns.push(['restart', 'Restart']);
  if (mode === 'online' && online.seat >= 0 && !st.over) btns.push(['resign', 'Give up']);
  if (mode === 'online') btns.push(['room', 'Room']);
  btns.push(['home', mode === 'online' ? 'Leave the room' : 'Home']);
  $('menuBtns').innerHTML = btns
    .map(([id, t]) => `<button class="mid" data-m="${id}">${t}</button>`)
    .join('');
  overlay('menu');
}
$('menuBtns').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  overlay('menu', false);
  const m = b.dataset.m;
  if (m === 'restart')
    ask('Restart?', 'Start a new rack from the break.', 'Restart', () => {
      if (mode === 'bot') {
        if (st.shots > 1 && !st.over) save.stats[level].l++;
        startBot(level, newGame(Math.random, 0));
      } else startLocal(newGame(Math.random, 0));
    });
  else if (m === 'resign')
    ask('Give up?', 'Your opponent wins this game.', 'Give up', () => net.send({ t: 'resign' }));
  else if (m === 'room') showRoom();
  else if (m === 'home') {
    if (mode === 'online' && online.seat >= 0 && !st.over)
      ask('Leave the game?', 'Leaving now loses the game.', 'Leave', () => leaveGame());
    else leaveGame();
  }
});
$('mResume').onclick = () => overlay('menu', false);
$('mSettings').onclick = () => {
  overlay('menu', false);
  settingsBack = 'game';
  show('settings');
};
function leaveGame() {
  if (mode === 'online') {
    net.leave();
    online.code = null;
    online.state = null;
    online.gameId = null;
    history.replaceState(null, '', location.pathname);
  }
  botReq++;
  botRun = null;
  shotRun = null;
  if (st && (mode === 'bot' || mode === 'local')) saveGame();
  mode = null;
  st = null;
  show('home');
}

/* ================= settings ================= */
function renderSettings() {
  const s = save.settings;
  for (const inp of document.querySelectorAll('input[data-set]')) inp.checked = !!s[inp.dataset.set];
  $('feltList').innerHTML = '';
  for (const [id, f] of Object.entries(FELTS)) {
    const b = document.createElement('button');
    b.setAttribute('aria-pressed', String(s.felt === id));
    b.innerHTML = `<span style="display:block;width:44px;height:30px;border-radius:6px;background:radial-gradient(${f.a},${f.b});box-shadow:inset 0 0 0 4px #5b2f17"></span>${f.label}`;
    b.onclick = () => {
      s.felt = id;
      persist();
      renderSettings();
    };
    $('feltList').appendChild(b);
  }
  $('cueList').innerHTML = Object.entries(CUES)
    .map(([id, c]) => `<button data-v="${id}" aria-pressed="${s.cue === id}">${c.label}</button>`)
    .join('');
  for (const b of $('cueList').children)
    b.onclick = () => {
      s.cue = b.dataset.v;
      persist();
      renderSettings();
    };
}
for (const inp of document.querySelectorAll('input[data-set]'))
  inp.onchange = () => {
    save.settings[inp.dataset.set] = inp.checked;
    persist();
  };

/* ================= online ================= */
const online = { code: null, state: null, room: null, seat: -1, gameId: null, left: 0, recvAt: 0 };
const net = new Net({
  msg: (m) => onNet(m),
  status: (s, text) => {
    $('conn').hidden = s !== 'reconnecting';
    if (s === 'closed' && text) {
      toast(text);
      leaveGame();
    }
  },
});
function openOnline(code = '') {
  $('onName').value = save.name;
  $('code').value = code;
  $('joinBox').hidden = !!online.code;
  $('roomBox').hidden = !online.code;
  $('onNote').hidden = true;
  show('online');
}
$('onName').addEventListener('input', (e) => setName(e.target.value));
$('create').onclick = () => connect(newCode());
$('join').onclick = () => {
  const code = $('code')
    .value.toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) {
    $('onNote').textContent = 'Type the room code your friend sent you.';
    $('onNote').hidden = false;
    return;
  }
  connect(code);
};
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && $('join').click());
function connect(code) {
  $('onNote').hidden = true;
  online.code = code;
  online.state = null;
  online.gameId = null;
  $('roomCode').textContent = code;
  $('joinBox').hidden = true;
  $('roomBox').hidden = false;
  $('people').innerHTML = '<li>Connecting…</li>';
  net.connect(code, { name: save.name || 'Player' });
  history.replaceState(null, '', `?room=${code}`);
}
$('onBack').onclick = () => {
  if (online.code) {
    net.leave();
    online.code = null;
    online.state = null;
    online.gameId = null;
    history.replaceState(null, '', location.pathname);
  }
  mode = null;
  st = null;
  show('home');
};
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${online.code}`;
  const text = `Play 8 ball pool with me! Room ${online.code}`;
  try {
    if (navigator.share) await navigator.share({ title: '8 Ball Pool', text, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Link copied. Send it to a friend!');
    }
  } catch {}
};
$('startOnline').onclick = () => net.send({ t: 'start' });
$('toGame').onclick = () => show('game');
$('roleBtn').onclick = () => {
  const meP = online.room?.people.find((p) => p.pid === pid);
  if (meP) net.send({ t: 'role', watch: !meP.watch });
};
function showRoom() {
  $('joinBox').hidden = true;
  $('roomBox').hidden = false;
  renderRoom();
  show('online');
}
function renderRoom() {
  const r = online.room;
  if (!r) return;
  const meP = r.people.find((p) => p.pid === pid);
  const isHost = !!meP?.host;
  const players = r.people.filter((p) => !p.watch),
    watchers = r.people.filter((p) => p.watch);
  $('people').innerHTML =
    players
      .map(
        (p) =>
          `<li class="${p.gone ? 'gone' : ''}">🎱 ${esc(p.name)}${p.pid === pid ? ' (you)' : ''}<span class="tag">${p.host ? 'host' : ''}${p.gone ? ' offline' : ''}</span></li>`,
      )
      .join('') +
    (players.length < 2 ? '<li class="gone">Waiting for a friend to join…</li>' : '') +
    watchers
      .map(
        (p) => `<li>👁 ${esc(p.name)}${p.pid === pid ? ' (you)' : ''}<span class="tag">watching</span></li>`,
      )
      .join('');
  $('startOnline').hidden = !isHost || r.playing;
  $('startOnline').disabled = players.length < 2;
  $('startOnline').textContent = online.state ? 'New game' : 'Start game';
  $('roomInfo').textContent = r.playing
    ? 'A game is on.'
    : isHost
      ? players.length < 2
        ? 'Send the code or the invite link to a friend.'
        : 'Ready when you are! Who breaks is decided by a coin toss.'
      : 'Waiting for the host to start.';
  $('roleBtn').hidden = r.playing || !meP || (meP.watch && players.length >= 2);
  $('roleBtn').textContent = meP?.watch ? 'Take a seat' : 'Just watch';
  $('toGame').hidden = !online.state;
}

function onNet(m) {
  if (m.t === 'room') {
    online.room = m;
    if (online.gameId && m.game !== online.gameId && !m.game) {
      // the room lost its game (the server restarted): back to the room to start a new one
      online.state = null;
      online.gameId = null;
      if (mode === 'online') {
        shotRun = null;
        st = null;
        mode = null;
        for (const o of document.querySelectorAll('.overlay')) o.hidden = true;
        toast('The game was reset. Start a new one.');
        showRoom();
      }
    }
    renderRoom();
    if (cur === 'game' && mode === 'online') renderHud();
  } else if (m.t === 'state') onState(m);
  else if (m.t === 'shot') onShot(m);
  else if (m.t === 'aim') {
    if (mode === 'online' && st && !myTurn() && phase === 'aim') otherAim = m;
  } else if (m.t === 'err') {
    if (m.fatal) {
      $('onNote').textContent = m.m;
      $('onNote').hidden = false;
      online.code = null;
      $('joinBox').hidden = false;
      $('roomBox').hidden = true;
    } else toast(m.m);
  } else if (m.t === 'emote') showEmote(m);
}

function onState(m) {
  online.state = m;
  online.left = m.left;
  online.recvAt = performance.now();
  online.seat = m.pids.indexOf(pid);
  const fresh = m.id !== online.gameId;
  online.gameId = m.id;
  if (fresh) {
    mode = 'online';
    names = m.names.slice();
    for (const o of document.querySelectorAll('.overlay')) o.hidden = true;
    st = m.st;
    phase = st.over ? 'over' : 'aim';
    shotRun = null;
    drops = [];
    otherAim = null;
    counted = !!st.over;
    show('game');
    resetAim();
    onTurn(true);
    renderRoomBanner();
    return;
  }
  // my shot was refused, or a time foul / reconnect: take the server's word
  if (shotRun) {
    if (m.st.shots > shotRun.before.shots) shotRun.after = m.st;
    else if (m.st.shots === shotRun.before.shots && !shotRun.after) {
      shotRun = null;
      st = m.st;
      phase = 'aim';
      resetAim();
      onTurn();
    }
  } else {
    const turnChanged = !st || st.turn !== m.st.turn || st.shots !== m.st.shots;
    st = m.st;
    if (st.over && phase !== 'over') {
      phase = 'over';
      gameOver();
    } else if (!st.over) {
      phase = 'aim';
      if (turnChanged) {
        if (st.last?.foul === 'Time ran out')
          message(
            st.turn === online.seat
              ? `${names[1 - st.turn]} ran out of time. You have ball in hand.`
              : `${online.seat >= 0 ? 'You' : names[1 - st.turn]} ran out of time. ${names[st.turn]} has ball in hand.`,
            'foul',
          );
        resetAim();
        onTurn();
      }
    }
  }
  renderHud();
  renderRoomBanner();
}
function renderRoomBanner() {
  const s = online.state;
  if (!s || !st?.over || online.seat < 0) return;
  const them = 1 - online.seat;
  if (s.rematch.includes(them) && !s.rematch.includes(online.seat))
    message(`${names[them]} wants a rematch!`, 'good');
}

function onShot(m) {
  if (m.id !== online.gameId) return;
  if (shotRun && shotRun.before.shots === m.seq) {
    // my own shot coming back: keep animating, use the server's result at the end
    shotRun.after = m.after;
    if (shotRun.waiting) finishShot();
    return;
  }
  if (shotRun) {
    // a shot arrived while another was still rolling (slow phone): finish that one now
    st = shotRun.after || st;
    shotRun = null;
  }
  online.left = SHOT_MS + m.ms + 1200;
  online.recvAt = performance.now();
  playShot(m.before, m.shot, m.after);
}

let lastAimSent = 0;
function sendAim() {
  if (mode !== 'online' || !myTurn()) return;
  const now = performance.now();
  if (now - lastAimSent < 70) return;
  lastAimSent = now;
  const out = { t: 'aim', a: +aim.a.toFixed(4), p: +aim.power.toFixed(3) };
  if (st.ballInHand && place) Object.assign(out, { x: +place.x.toFixed(1), y: +place.y.toFixed(1) });
  net.send(out);
}

function showEmote(m) {
  const el = document.createElement('div');
  el.className = 'emoPop';
  el.textContent = m.e;
  const r = $('pl' + Math.max(0, m.seat)).getBoundingClientRect();
  el.style.left = r.left + r.width / 2 + 'px';
  el.style.top = r.bottom + 6 + 'px';
  $('emoFloat').appendChild(el);
  setTimeout(() => el.remove(), 1900);
}
$('emoBar').innerHTML = EMOTES.map((e) => `<button data-e="${e}">${e}</button>`).join('');
$('emoBtn').onclick = () => ($('emoBar').hidden = !$('emoBar').hidden);
$('emoBar').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  net.send({ t: 'emote', e: b.dataset.e });
  $('emoBar').hidden = true;
});

/* ================= keyboard ================= */
const keys = new Set();
let charging = 0; // when Space went down (0 = not held)
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const ov = topOverlay();
  if (ov) {
    if (e.key === 'Escape') overlay(ov.id, false);
    return;
  }
  if (cur !== 'game') {
    if (e.key === 'Escape' && cur !== 'home') escapeScreen();
    return;
  }
  keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if (e.key === 'Escape') openMenu();
  if (e.key === ' ' || e.key === 'Enter') {
    // Space / Enter charge the shot: they must not also press a button that still has focus (Menu, Spin)
    e.preventDefault();
    if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
  }
  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && canAct()) {
    charging = performance.now();
    aim.power = 0;
  }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if ((e.key === ' ' || e.key === 'Enter') && charging) {
    if (canAct()) aim.power = Math.min(1, (performance.now() - charging) / 1300);
    charging = 0;
    if (aim.power >= 0.02) shoot();
    renderPower();
  }
});
addEventListener('blur', () => {
  keys.clear();
  charging = 0;
});
let lastKeyT = 0;
function keyAim(now) {
  const dt = Math.min(0.05, (now - (lastKeyT || now)) / 1000);
  lastKeyT = now;
  if (!canAct()) return;
  const fineK = keys.has('Shift') ? 0.06 : 1;
  let turn = 0;
  if (keys.has('ArrowLeft')) turn -= 1;
  if (keys.has('ArrowRight')) turn += 1;
  if (turn) {
    aim.a += turn * dt * 1.4 * fineK;
    sendAim();
  }
  if (charging) {
    // hold to build power: full after 1.3 seconds
    aim.power = Math.min(1, (now - charging) / 1300);
    sendAim();
  }
  if (st.ballInHand && place) {
    let mx = 0,
      my = 0;
    if (keys.has('a')) mx -= 1;
    if (keys.has('d')) mx += 1;
    if (keys.has('w')) my -= 1;
    if (keys.has('s')) my += 1;
    if (mx || my) movePlace(place.x + mx * dt * 260, place.y + my * dt * 260);
  }
  renderPower();
}

/* ================= controller ================= */
let padUsed = false;
startPad((b) => {
  padUsed = true;
  const ov = topOverlay();
  const root = ov || (cur !== 'game' ? document.querySelector('.screen:not([hidden])') : null);
  if (!root) {
    if (b === 'start') openMenu();
    if (b === 'y' && canAct()) $('spinBtn').click();
    return;
  }
  if (ov?.id === 'spin') {
    const step = 0.25;
    if (b === 'left') aim.spinX = clamp(aim.spinX - step, -1, 1);
    if (b === 'right') aim.spinX = clamp(aim.spinX + step, -1, 1);
    if (b === 'up') aim.spinY = clamp(aim.spinY + step, -1, 1);
    if (b === 'down') aim.spinY = clamp(aim.spinY - step, -1, 1);
    updateSpinDot();
    if (b === 'a' || b === 'b' || b === 'y') overlay('spin', false);
    return;
  }
  if (['up', 'down', 'left', 'right'].includes(b)) moveFocus(root, b);
  else if (b === 'a') document.activeElement?.click?.();
  else if (b === 'b' || b === 'start') {
    if (ov) overlay(ov.id, false);
    else if (cur !== 'home') escapeScreen();
  }
});
let padCharge = 0;
let padAWas = true; // A must go down while you can shoot: an A that pressed a menu button doesn't charge a shot
let lastPadT = 0;
function pollGamepad(now) {
  // real time, so aiming turns equally fast on a 60 and a 144 Hz screen
  const dt = Math.min(0.05, (now - (lastPadT || now)) / 1000);
  lastPadT = now;
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  const aDown = !!gp?.buttons[0]?.pressed;
  const aFresh = aDown && !padAWas;
  padAWas = aDown;
  if (!gp || !canAct()) {
    if (padCharge) aim.power = 0;
    padCharge = 0;
    return;
  }
  const ax = Math.abs(gp.axes[0]) > 0.18 ? gp.axes[0] : 0;
  let turn = ax * 1.6;
  if (gp.buttons[14]?.pressed) turn -= 0.5;
  if (gp.buttons[15]?.pressed) turn += 0.5;
  if (gp.buttons[4]?.pressed) turn -= 0.06;
  if (gp.buttons[5]?.pressed) turn += 0.06;
  if (turn) {
    aim.a += turn * dt;
    sendAim();
  }
  if (st.ballInHand && place) {
    const rx = Math.abs(gp.axes[2]) > 0.2 ? gp.axes[2] : 0,
      ry = Math.abs(gp.axes[3]) > 0.2 ? gp.axes[3] : 0;
    if (rx || ry) movePlace(place.x + rx * 300 * dt, place.y + ry * 300 * dt);
  }
  const a = aDown;
  if (aFresh && !padCharge) {
    padCharge = now;
    aim.power = 0;
  } else if (a && padCharge) {
    aim.power = Math.min(1, (now - padCharge) / 1300);
    renderPower();
    sendAim();
  } else if (!a && padCharge) {
    padCharge = 0;
    if (aim.power >= 0.02) shoot();
  }
}
function escapeScreen() {
  if (cur === 'online') return online.state ? show('game') : $('onBack').click();
  document.querySelector(`#${cur} .back`)?.click();
}

/* ================= start ================= */
const params = new URLSearchParams(location.search);
const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
show('home');
if (roomParam.length >= 4) {
  openOnline(roomParam);
  if (save.name) connect(roomParam);
  else {
    // first time here from an invite link: type your name first, then Join
    $('onNote').textContent = `You're invited to room ${roomParam}! Type your name, then tap Join.`;
    $('onNote').hidden = false;
    $('onName').focus();
  }
}
