// Carrom app: menus, placing and flicking the striker, the computer player, pass-and-play and online rooms.
import { S, SR, STEP, BASE_MIN, BASE_MAX, POCKETS, QUEEN, Sim, canPlace, baseY, aimInfo } from './physics.js';
import { newGame, applyShot, targets, onBoard, colorOf } from './rules.js';
import { BoardView, BOARDS, STRIKERS, COIN_COLORS } from './render.js';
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
  medium: 'Pockets the easy ones and knows a bank shot or two.',
  hard: 'Rarely misses. Bring your best game.',
};
const EMOTES = ['👍', '😂', '😮', '😎', '🔥', '😭', '👑', '👏'];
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
const view = new BoardView($('board'));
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
  c.setTransform(dpr * 1.1, 0, 0, dpr * 1.1, 0, 0);
  const fake = Object.create(BoardView.prototype);
  fake.c = c;
  fake.striker = save.settings.striker;
  fake.drawStriker(42, 50);
  [1, QUEEN, 10, 2].forEach((n, i) => fake.drawCoin(n, 108 + i * 48, 50 + (i % 2 ? -4 : 4)));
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
const aim = { x: S / 2, a: -Math.PI / 2, power: 0 };
let shotRun = null; // { before, shot, sim, t0, after, evIndex }
let drops = []; // coins falling into pockets
let otherAim = null; // the online opponent's striker { x, a, p }
let botRun = null; // the computer's move animation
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
const placeOk = () => canPlace(st.pieces, aim.x, st.turn);

/** Where the striker is drawn before the shot. */
function strikerPos() {
  const y = baseY(st.turn);
  if (myTurn()) return { x: aim.x, y };
  if (botRun) return { x: botRun.x, y };
  if (otherAim) return { x: otherAim.x, y };
  return { x: aim.x, y };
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
  if (st.over) gameOver();
}

/** The board faces the player whose turn it is in pass-and-play, and you online. */
function setFlip() {
  if (mode === 'local') view.flip = st.turn === 1;
  else if (mode === 'online') view.flip = online.seat === 1;
  else view.flip = false;
}

function resetAim() {
  aim.power = 0;
  // the middle of the line, or the nearest free spot to it
  let x = S / 2;
  if (!canPlace(st.pieces, x, st.turn)) {
    for (let d = 4; d < BASE_MAX - BASE_MIN; d += 4) {
      if (canPlace(st.pieces, S / 2 - d, st.turn)) {
        x = S / 2 - d;
        break;
      }
      if (canPlace(st.pieces, S / 2 + d, st.turn)) {
        x = S / 2 + d;
        break;
      }
    }
  }
  aim.x = x;
  aim.a = st.turn === 0 ? -Math.PI / 2 : Math.PI / 2;
  setFlip();
  renderSlider();
}

function saveGame() {
  if (mode === 'bot') save.bot = st.over ? null : { level, st };
  if (mode === 'local') save.local = st.over ? null : { st };
  persist();
}

function nameOf(seat) {
  return mode !== 'local' && seat === mySeat() ? 'You' : names[seat];
}

function onTurn(first = false) {
  renderHud();
  setControls();
  if (st.over) return;
  if (first && st.shots === 0)
    message(
      mode === 'local'
        ? `${names[st.turn]} starts (${st.turn === 0 ? 'white' : 'black'})`
        : st.turn === mySeat()
          ? `You start. You play ${mySeat() === 0 ? 'white' : 'black'}.`
          : `${names[st.turn]} starts.`,
    );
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
  if (!placeOk()) {
    toast('Move the striker off the coins first');
    return;
  }
  const shot = { dx: Math.cos(aim.a), dy: Math.sin(aim.a), power: aim.power };
  const pieces = st.pieces.map((c) => (c.n === 0 ? { n: 0, x: aim.x, y: baseY(st.turn), on: true } : c));
  if (mode === 'online') net.send({ t: 'shot', seq: st.shots, x: aim.x, ...shot });
  playShot({ ...st, pieces }, shot, null);
}

function playShot(before, shot, after) {
  phase = 'shoot';
  otherAim = null;
  const now = performance.now();
  shotRun = { before, shot, sim: null, t0: now, after, evIndex: 0 };
  sfx.strike(shot.power);
  buzz(Math.round(10 + shot.power * 30));
  setControls();
  renderPower();
  message('');
}

function stepShot(now) {
  const run = shotRun;
  if (!run.sim) {
    if (now < run.t0 + 60) return;
    run.sim = new Sim(run.before.pieces, run.shot);
    run.simStart = now;
  }
  const sim = run.sim;
  // real time: 480 steps a second (catching up after a slow frame, but never more than half a second)
  const want = Math.min(sim.steps + 240, Math.floor((now - run.simStart) / 1000 / STEP));
  while (sim.moving && sim.steps < want) {
    sim.step();
    for (; run.evIndex < sim.events.length; run.evIndex++) {
      const e = sim.events[run.evIndex];
      if (e.k === 'hit') sfx.hit(e.v);
      else if (e.k === 'wall') e.v > 80 && sfx.wall(e.v);
      else if (e.k === 'pot') {
        const c = sim.b[e.a];
        const P = POCKETS[e.pocket];
        drops.push({ n: e.a, x: c.x, y: c.y, px: P.x, py: P.y, t0: now });
        sfx.pot();
        buzz(20);
      }
    }
  }
  if (!sim.moving) finishShot();
}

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
  const me = mode !== 'local' && L.who === mySeat();
  const who = nameOf(L.who);
  const turnTxt = mode === 'local' || st.turn !== mySeat() ? `${names[st.turn]}'s turn.` : 'Your turn.';
  if (L.foul) {
    sfx.foul();
    let t =
      L.foul === 'Time ran out' ? `${who} ran out of time.` : me ? `Foul! ${L.foul}.` : `Foul by ${who}.`;
    if (L.penalty) t += ` A ${L.penalty <= 9 ? 'white' : 'black'} coin goes back.`;
    if (L.queen === 'lost') t += ' The queen goes back.';
    message(`${t} ${turnTxt}`, 'foul');
    return;
  }
  if (L.queen === 'covered')
    return message(`${who} covered the queen! ${L.again ? (me ? 'Go again.' : '') : turnTxt}`, 'good');
  if (L.queen === 'potted')
    return message(
      `${who} pocketed the queen! ${me ? 'Now cover her: pocket' : 'Next shot must pocket'} a coin.`,
      'good',
    );
  if (L.queen === 'lost') return message(`The queen wasn't covered and goes back. ${turnTxt}`, 'foul');
  if (L.queen === 'early')
    return message(`Pocket a coin before the queen. She goes back. ${turnTxt}`, 'foul');
  if (L.again) return message(me ? 'Nice! Shoot again.' : `${who} pocketed a coin and goes again.`, 'good');
  const theirs = L.potted.filter((n) => colorOf(n) === 1 - L.who).length;
  if (theirs)
    return message(
      `${who} pocketed ${theirs > 1 ? theirs + ' coins' : 'a coin'} for ${nameOf(1 - L.who)}. ${turnTxt}`,
    );
  message(mode === 'local' || st.turn !== mySeat() ? `${names[st.turn]}'s turn` : 'Your turn');
}
let msgTimer = 0;
function message(text, kind = '') {
  const el = $('msg');
  el.textContent = text.trim();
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
    icon = '👑';
    win = false;
  } else {
    win = o.winner === meSeat;
    title = win ? 'You win!' : 'You lost';
    icon = win ? '🏆' : '😔';
    const rec = mode === 'online' ? save.stats.online : save.stats[level];
    if (!counted) rec[win ? 'w' : 'l']++;
  }
  counted = true;
  const loser = nameOf(1 - o.winner);
  const why = {
    'cleared the board': `${nameOf(o.winner)} pocketed every coin${o.points ? ` · ${o.points} points` : ''}.`,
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
/** A plain shot straight up the board from the first free spot, if choosing a shot ever fails. */
function simpleShot(state) {
  let x = S / 2;
  for (let d = 0; d < BASE_MAX - BASE_MIN; d += 4) {
    if (canPlace(state.pieces, S / 2 - d, state.turn)) {
      x = S / 2 - d;
      break;
    }
    if (canPlace(state.pieces, S / 2 + d, state.turn)) {
      x = S / 2 + d;
      break;
    }
  }
  return { x, dx: 0, dy: state.turn === 0 ? -1 : 1, power: 0.55, think: 600 };
}
async function runBot() {
  const t0 = performance.now();
  const stAt = st;
  const d = await askBot(st);
  if (mode !== 'bot' || st !== stAt || phase !== 'aim' || d.id !== botReq) return;
  if (d.error || !d.shot) d.shot = simpleShot(st); // never leave the game stuck on the computer's turn
  const shot = d.shot;
  const wait = Math.max(0, (shot.think || 700) - (performance.now() - t0));
  botRun = {
    shot,
    start: performance.now() + wait,
    x0: aim.x,
    x: aim.x,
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
  // 1. slide the striker along the line, 2. turn to aim, 3. pull back, 4. flick
  b.x = b.x0 + (s.x - b.x0) * ease(clamp(t / 600, 0, 1));
  const t2 = t - 650;
  let da = b.a1 - b.a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  aim.a = b.a0 + da * ease(clamp(t2 / 700, 0, 1));
  aim.power = s.power * ease(clamp((t2 - 750) / 450, 0, 1));
  if (t2 > 1300) {
    botRun = null;
    aim.x = s.x;
    aim.a = b.a1;
    const pieces = st.pieces.map((c) => (c.n === 0 ? { n: 0, x: s.x, y: baseY(st.turn), on: true } : c));
    playShot({ ...st, pieces }, { dx: s.dx, dy: s.dy, power: s.power }, null);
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
  view.board = save.settings.board;
  view.striker = save.settings.striker;
  view.begin();
  view.drawBoard();
  const mine = canAct();
  const tset = mine ? new Set(targets(st)) : null;
  if (shotRun?.sim) {
    for (const c of shotRun.sim.b)
      if (c.on) c.n === 0 ? view.drawStriker(c.x, c.y) : view.drawCoin(c.n, c.x, c.y);
  } else {
    const pieces = shotRun ? shotRun.before.pieces : st.pieces;
    for (const c of pieces)
      if (c.on && c.n) view.drawCoin(c.n, c.x, c.y, { ring: tset && tset.has(c.n) && pulseRing(now) });
  }
  drops = drops.filter((d) => now - d.t0 < 260);
  for (const d of drops) {
    const k = (now - d.t0) / 260;
    const x = d.x + (d.px - d.x) * k,
      y = d.y + (d.py - d.y) * k;
    if (d.n === 0) view.drawStriker(x, y, { alpha: 1 - k, scale: 1 - k * 0.5 });
    else view.drawCoin(d.n, x, y, { scale: 1 - k * 0.5, alpha: 1 - k });
  }
  if (phase === 'aim' && !st.over) {
    const p = strikerPos();
    const ok = canPlace(st.pieces, p.x, st.turn);
    const a = otherAim && !myTurn() && !botRun ? otherAim.a : aim.a;
    const pw = otherAim && !myTurn() && !botRun ? otherAim.p : aim.power;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    if (mine) {
      const info = aimInfo(st.pieces, p.x, p.y, dx, dy);
      const good = !info || info.coin < 0 || tset.has(info.coin);
      view.drawGuide(p.x, p.y, dx, dy, info, pw, good && ok, save.settings.guide);
    } else if (botRun || otherAim) view.drawGuide(p.x, p.y, dx, dy, null, pw, true, false);
    view.drawStriker(p.x, p.y, { bad: mine && !ok });
  } else if (shotRun && !shotRun.sim) {
    const s = shotRun.before.pieces[0];
    view.drawStriker(s.x, s.y);
  }
}
const pulseRing = (now) => `rgba(255, 220, 90, ${0.35 + 0.25 * Math.sin(now / 260)})`;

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
    const box = el.querySelector('.pballs');
    if (!st) {
      box.textContent = '';
      continue;
    }
    const col = seat === 0 ? COIN_COLORS.white : COIN_COLORS.black;
    const left = onBoard(st, seat);
    const queen =
      st.queen?.by === seat ? `<i style="background-color:${COIN_COLORS.queen}" title="Queen"></i>` : '';
    box.innerHTML = `<i style="background-color:${col}"></i>&nbsp;${9 - left}/9 ${queen}${
      st.queen?.by === seat && !st.queen.covered ? ' cover!' : ''
    }`;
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
  for (const id of ['power', 'fine', 'slider']) $(id).classList.toggle('off', !on);
  renderPower();
  renderSlider();
}

/* ================= layout ================= */
function layout() {
  if (cur !== 'game') return;
  const w = innerWidth,
    h = innerHeight;
  const hud = $('hud');
  const top = hud.getBoundingClientRect().bottom + 6;
  const safeL = parseFloat(getComputedStyle(hud).left) - 8;
  const safeR = w - parseFloat(getComputedStyle(hud).right) - 8;
  const bottom = h - 8 - bottomSafe();
  const portrait = h > w * 1.15;
  $('controls').classList.toggle('port', portrait);
  const P = $('power').style,
    F = $('fine').style,
    L = $('slider').style;
  if (portrait) {
    // board, then the striker slider, then fine aim and power side by side
    const rowH = 56,
      slH = 46;
    const avail = bottom - rowH - 10 - slH - 10 - top;
    // the board and its controls sit together in the middle of the screen
    const size = Math.min(safeR - safeL - 12, avail);
    const y0 = top + Math.max(0, (avail - size) / 2);
    view.fit(w, h, safeL + 6, y0, safeR - safeL - 12, size);
    const b = view.box;
    const y1 = b.y + b.h + 8;
    Object.assign(L, { left: b.x + 'px', width: b.w + 'px', top: y1 + 'px' });
    const y2 = y1 + slH + 10;
    const fw = Math.min(110, b.w * 0.3);
    Object.assign(F, { left: b.x + 'px', width: fw + 'px', top: y2 + 'px', height: rowH + 'px' });
    Object.assign(P, {
      left: b.x + fw + 10 + 'px',
      width: b.w - fw - 10 + 'px',
      top: y2 + 'px',
      height: rowH + 'px',
    });
  } else {
    const side = 62,
      slH = 46;
    const x0 = safeL + 8 + side + 10,
      x1 = safeR - 8 - side - 10;
    view.fit(w, h, x0, top, x1 - x0, bottom - slH - 8 - top);
    const b = view.box;
    Object.assign(L, { left: b.x + b.w * 0.12 + 'px', width: b.w * 0.76 + 'px', top: b.y + b.h + 6 + 'px' });
    Object.assign(P, {
      left: b.x - side - 10 + 'px',
      width: side + 'px',
      top: b.y + 'px',
      height: b.h + 'px',
    });
    Object.assign(F, {
      left: b.x + b.w + 10 + 'px',
      width: side - 10 + 'px',
      top: b.y + 'px',
      height: b.h + 'px',
    });
  }
  renderSlider();
  renderPower();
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

/* ================= striker slider ================= */
const slider = $('slider');
function sliderFrac(x) {
  // the slider runs left to right on screen, whichever way the board is turned
  const f = (x - BASE_MIN) / (BASE_MAX - BASE_MIN);
  return view.flip ? 1 - f : f;
}
function renderSlider() {
  if (!st) return;
  const r = slider.getBoundingClientRect();
  const p = strikerPos();
  const f = sliderFrac(p.x);
  $('sliderThumb').style.left = 26 + f * (r.width - 52) + 'px';
  $('sliderThumb').classList.toggle('bad', canAct() && !placeOk());
}
function moveStriker(x) {
  const nx = clamp(x, BASE_MIN, BASE_MAX);
  if (Math.abs(nx - aim.x) > 6) sfx.slide();
  aim.x = nx;
  renderSlider();
  sendAim();
}
let slideDrag = null;
slider.addEventListener('pointerdown', (e) => {
  if (!canAct()) return;
  e.preventDefault();
  try {
    try {
      slider.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  } catch {}
  slideDrag = e.pointerId;
  slideTo(e);
});
function slideTo(e) {
  const r = slider.getBoundingClientRect();
  let f = clamp((e.clientX - r.left - 26) / (r.width - 52), 0, 1);
  if (view.flip) f = 1 - f;
  moveStriker(BASE_MIN + f * (BASE_MAX - BASE_MIN));
}
slider.addEventListener('pointermove', (e) => slideDrag === e.pointerId && slideTo(e));
const slideEnd = (e) => {
  if (slideDrag === e.pointerId) slideDrag = null;
};
slider.addEventListener('pointerup', slideEnd);
slider.addEventListener('pointercancel', slideEnd);

/* ================= input: board ================= */
const cvs = $('board');
let drag = null;
function aimAt(bx, by) {
  const p = strikerPos();
  if (Math.hypot(bx - p.x, by - p.y) < SR * 0.6) return;
  aim.a = Math.atan2(by - p.y, bx - p.x);
  sendAim();
}
cvs.addEventListener('pointerdown', (e) => {
  if (!canAct()) return;
  const [bx, by] = view.toBoard(e.clientX, e.clientY);
  try {
    try {
      cvs.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  } catch {}
  const p = strikerPos();
  if (Math.hypot(bx - p.x, by - p.y) < SR * 2.2) {
    // pull the striker back like a catapult
    drag = { kind: 'pull', id: e.pointerId };
    return;
  }
  drag = { kind: 'aim', id: e.pointerId };
  aimAt(bx, by);
});
cvs.addEventListener('pointermove', (e) => {
  const [bx, by] = view.toBoard(e.clientX, e.clientY);
  if (drag && drag.id === e.pointerId) {
    if (drag.kind === 'pull') {
      const p = strikerPos();
      const dx = p.x - bx,
        dy = p.y - by;
      const d = Math.hypot(dx, dy);
      if (d > SR * 0.8) aim.a = Math.atan2(dy, dx);
      aim.power = clamp((d - SR) / 240, 0, 1);
      renderPower();
      sendAim();
    } else aimAt(bx, by);
  } else if (
    e.pointerType === 'mouse' &&
    !e.buttons &&
    canAct() &&
    bx > -40 &&
    bx < S + 40 &&
    by > -40 &&
    by < S + 40
  )
    aimAt(bx, by);
});
const endDrag = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag;
  drag = null;
  if (d.kind === 'pull') {
    if (e.type === 'pointerup' && aim.power >= 0.04) shoot();
    else {
      aim.power = 0;
      renderPower();
    }
  }
};
cvs.addEventListener('pointerup', endDrag);
cvs.addEventListener('pointercancel', endDrag);

/* ================= input: power bar, fine aim ================= */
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
  const mineNow = phase === 'aim' && myTurn();
  const pct = (mineNow ? aim.power * 100 : 0) + '%';
  const fill = $('powerFill').style;
  fill.width = port ? pct : '';
  fill.height = port ? '' : pct;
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
  fineDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, off: 0 };
});
fine.addEventListener('pointermove', (e) => {
  if (!fineDrag || fineDrag.id !== e.pointerId) return;
  const port = $('controls').classList.contains('port');
  const d = port ? e.clientX - fineDrag.x : e.clientY - fineDrag.y;
  fineDrag.x = e.clientX;
  fineDrag.y = e.clientY;
  aim.a += d * 0.0011;
  fineDrag.off = (fineDrag.off + d) % 36;
  $('fineTex').style.transform = port ? `translateX(${fineDrag.off}px)` : `translateY(${fineDrag.off}px)`;
  sendAim();
});
const fineEnd = (e) => {
  if (fineDrag && fineDrag.id === e.pointerId) fineDrag = null;
};
fine.addEventListener('pointerup', fineEnd);
fine.addEventListener('pointercancel', fineEnd);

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
    ask('Restart?', 'Start a new board.', 'Restart', () => {
      if (mode === 'bot') {
        if (st.shots > 1 && !st.over) save.stats[level].l++;
        startBot(level, newGame(Math.random, 0));
      } else startLocal(newGame(Math.random, 0));
    });
  else if (m === 'resign')
    ask('Give up?', 'Your opponent wins this board.', 'Give up', () => net.send({ t: 'resign' }));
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
  $('boardList').innerHTML = '';
  for (const [id, f] of Object.entries(BOARDS)) {
    const b = document.createElement('button');
    b.setAttribute('aria-pressed', String(s.board === id));
    b.innerHTML = `<span style="display:block;width:40px;height:40px;border-radius:6px;background:radial-gradient(${f.a},${f.b});box-shadow:inset 0 0 0 5px ${f.frame}"></span>${f.label}`;
    b.onclick = () => {
      s.board = id;
      persist();
      renderSettings();
    };
    $('boardList').appendChild(b);
  }
  $('strikerList').innerHTML = Object.entries(STRIKERS)
    .map(([id, c]) => `<button data-v="${id}" aria-pressed="${s.striker === id}">${c.label}</button>`)
    .join('');
  for (const b of $('strikerList').children)
    b.onclick = () => {
      s.striker = b.dataset.v;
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
  const text = `Play carrom with me! Room ${online.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Carrom', text, url });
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
          `<li class="${p.gone ? 'gone' : ''}">🎯 ${esc(p.name)}${p.pid === pid ? ' (you)' : ''}<span class="tag">${p.host ? 'host' : ''}${p.gone ? ' offline' : ''}</span></li>`,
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
        : 'Ready when you are! Who starts is decided by a coin toss.'
      : 'Waiting for the host to start.';
  $('roleBtn').hidden = r.playing || !meP || (meP.watch && players.length >= 2);
  $('roleBtn').textContent = meP?.watch ? 'Take a seat' : 'Just watch';
  $('toGame').hidden = !online.state;
}

function onNet(m) {
  if (m.t === 'room') {
    online.room = m;
    if (online.gameId && !m.game) {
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
    if (mode === 'online' && st && !myTurn() && phase === 'aim') {
      otherAim = { x: m.x ?? strikerPos().x, a: m.a, p: m.p };
      renderSlider();
    }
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
    return;
  }
  if (shotRun) {
    if (m.st.shots > shotRun.before.shots) shotRun.after = m.st;
    else if (m.st.shots === shotRun.before.shots && !shotRun.after) {
      // my shot was refused (the striker was on a coin): take the server's word
      shotRun = null;
      st = m.st;
      phase = 'aim';
      resetAim();
      onTurn();
    }
  } else {
    const changed = !st || st.turn !== m.st.turn || st.shots !== m.st.shots;
    st = m.st;
    if (st.over && phase !== 'over') {
      phase = 'over';
      gameOver();
    } else if (!st.over) {
      phase = 'aim';
      if (changed) {
        if (st.last?.foul === 'Time ran out') announce();
        resetAim();
        onTurn();
      }
    }
  }
  renderHud();
  const s = online.state;
  if (st?.over && online.seat >= 0) {
    const them = 1 - online.seat;
    if (s.rematch.includes(them) && !s.rematch.includes(online.seat))
      message(`${names[them]} wants a rematch!`, 'good');
  }
}

function onShot(m) {
  if (m.id !== online.gameId) return;
  if (shotRun && shotRun.before.shots === m.seq) {
    shotRun.after = m.after;
    if (shotRun.waiting) finishShot();
    return;
  }
  if (shotRun) {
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
  net.send({ t: 'aim', a: +aim.a.toFixed(4), p: +aim.power.toFixed(3), x: +aim.x.toFixed(1) });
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
  // on screen "right" is the other way when the board is turned round
  const dir = view.flip ? -1 : 1;
  let turn = 0;
  if (keys.has('ArrowLeft')) turn -= 1;
  if (keys.has('ArrowRight')) turn += 1;
  if (turn) {
    aim.a += turn * dt * 1.2 * fineK;
    sendAim();
  }
  let mx = 0;
  if (keys.has('a')) mx -= 1;
  if (keys.has('d')) mx += 1;
  if (mx) moveStriker(aim.x + mx * dir * dt * 320 * fineK);
  if (charging) {
    aim.power = Math.min(1, (now - charging) / 1300);
    renderPower();
    sendAim();
  }
}

/* ================= controller ================= */
let padUsed = false;
startPad((b) => {
  padUsed = true;
  const ov = topOverlay();
  const root = ov || (cur !== 'game' ? document.querySelector('.screen:not([hidden])') : null);
  if (!root) {
    if (b === 'start') openMenu();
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
  const dir = view.flip ? -1 : 1;
  const lx = Math.abs(gp.axes[0]) > 0.18 ? gp.axes[0] : 0;
  if (lx) moveStriker(aim.x + lx * dir * 340 * dt);
  const rx = Math.abs(gp.axes[2]) > 0.18 ? gp.axes[2] : 0;
  let turn = rx * 1.4;
  if (gp.buttons[14]?.pressed) turn -= 0.5;
  if (gp.buttons[15]?.pressed) turn += 0.5;
  if (gp.buttons[4]?.pressed) turn -= 0.06;
  if (gp.buttons[5]?.pressed) turn += 0.06;
  if (turn) {
    aim.a += turn * dt;
    sendAim();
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
