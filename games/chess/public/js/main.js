// Chess app: menus, games against the computer, pass-and-play, online rooms, clocks, review.
import {
  Chess,
  START,
  typeOf,
  colorOf,
  PAWN,
  KNIGHT,
  BISHOP,
  ROOK,
  QUEEN,
  KING,
  BLACK,
  WHITE,
  CASTLE,
  EP,
  PROMO,
  CAPTURE,
} from './chess.js';
import { BoardView, THEMES } from './board.js';
import { drawPiece, PIECE_SETS } from './pieces.js';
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
const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
const LEVEL_HELP = {
  easy: 'Makes mistakes on purpose. Great for learning.',
  medium: 'Plays sensible moves but misses deeper ideas.',
  hard: 'Thinks several moves ahead. A real fight.',
  expert: 'Strong and patient. Takes a couple of seconds a move.',
};
const TIMES = { 0: [0, 0], 1: [60e3, 0], 3: [180e3, 2e3], 5: [300e3, 0], 10: [600e3, 0], 30: [1800e3, 0] };
const EMOTES = ['👍', '😂', '😮', '😎', '🤝', '😭', '🔥', '♟️'];
const VALUE = [0, 1, 3, 3, 5, 9, 0];
const other = (c) => (c === 'w' ? 'b' : 'w');
const colorName = (c) => (c === 'w' ? 'White' : 'Black');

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
  pauseLocalClock(!!topOverlay());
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
function segs(root, attr, value, onPick) {
  for (const seg of root.querySelectorAll(`[${attr}]`)) {
    const key = seg.getAttribute(attr);
    for (const b of seg.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(String(value[key]) === b.dataset.v));
      b.onclick = () => onPick(key, b.dataset.v);
    }
  }
}
const fmtClock = (ms) => {
  ms = Math.max(0, ms);
  if (ms < 10000) return (ms / 1000).toFixed(1);
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const setName = (v) => {
  save.name = String(v)
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .slice(0, 14);
  persist();
};

/* ================= home ================= */
function renderHome() {
  const g = save.bot || save.local;
  $('hContinue').hidden = !g;
  if (save.bot)
    $('contInfo').textContent =
      `vs Computer (${LEVEL_NAMES[save.bot.level]}) · move ${Math.floor(save.bot.moves.length / 2) + 1}`;
  else if (save.local)
    $('contInfo').textContent = `Pass & play · move ${Math.floor(save.local.moves.length / 2) + 1}`;
  const s = save.stats;
  const bw = ['easy', 'medium', 'hard', 'expert'].reduce((n, l) => n + s[l].w, 0);
  const o = s.online;
  const parts = [];
  if (bw) parts.push(`${bw} win${bw > 1 ? 's' : ''} vs computer`);
  if (o.w + o.l + o.d) parts.push(`Online ${o.w}W ${o.l}L ${o.d}D`);
  $('stats').textContent = parts.join(' · ');
  drawHero();
}
function drawHero() {
  const cv = $('heroArt');
  const dpr = Math.min(devicePixelRatio || 1, 3);
  cv.width = 300 * dpr;
  cv.height = 120 * dpr;
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const row = [
    [ROOK, false, 40, 74],
    [KNIGHT, true, 92, 70],
    [KING, false, 150, 100],
    [QUEEN, true, 208, 70],
    [BISHOP, false, 260, 74],
  ];
  for (const [t, b, x, s] of row) drawPiece(c, t, b, x, 120 - s / 2 - 4, s, save.settings.pieces);
}
$('hBot').onclick = () => {
  renderBotSetup();
  show('botSetup');
};
$('hLocal').onclick = () => {
  renderLocalSetup();
  show('localSetup');
};
$('hOnline').onclick = () => openOnline();
$('hSet').onclick = () => {
  settingsBack = 'home';
  show('settings');
};
$('hContinue').onclick = () => {
  if (save.bot) resumeBot();
  else if (save.local) resumeLocal();
};
for (const b of document.querySelectorAll('.screen .back'))
  b.addEventListener('click', () => {
    if (b.closest('#settings') && settingsBack === 'game') return show('game');
    show('home');
  });

/* ================= setup screens ================= */
const botOpts = { level: 'medium', color: 'w' };
function renderBotSetup() {
  segs($('botSetup'), 'data-opt', botOpts, (k, v) => {
    botOpts[k] = v;
    sfx.select();
    renderBotSetup();
  });
  $('levelHelp').textContent = LEVEL_HELP[botOpts.level];
  $('botWarn').hidden = !(save.bot && save.bot.moves.length >= 2); // see recordAbandon
}
$('botGo').onclick = () => {
  const color = botOpts.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : botOpts.color;
  if (save.bot) recordAbandon();
  startBot(botOpts.level, color, []);
};
const localOpts = { time: 0 };
function renderLocalSetup() {
  segs($('localSetup'), 'data-opt', localOpts, (k, v) => {
    localOpts[k] = +v;
    sfx.select();
    renderLocalSetup();
  });
  $('flipLocal').checked = save.settings.flipLocal;
}
$('flipLocal').onchange = (e) => {
  save.settings.flipLocal = e.target.checked;
  persist();
};
$('localGo').onclick = () => {
  const [base, inc] = TIMES[localOpts.time];
  startLocal([], base ? { w: base, b: base, inc } : null);
};
function recordAbandon() {
  // starting over in the middle of a game against the computer counts as a loss
  if (save.bot && save.bot.moves.length >= 2) save.stats[save.bot.level].l++;
  save.bot = null;
  persist();
}

/* ================= the game ================= */
let mode = null; // 'bot' | 'local' | 'online'
let chess = new Chess();
let me = 'w'; // whose side is at the bottom and who you are (bot / online)
let over = null; // { winner, reason }
let viewPly = -1; // -1 = live, else how many moves are shown while reviewing
let level = 'medium';
let thinking = false;
let aiReq = 0;
let hintsUsed = 0;
let counted = false; // this game's result is already in the stats (Undo after the end can't count twice)
let lclock = null; // pass-and-play clock { w, b, inc, run, stamp, paused }

const board = new BoardView($('board'), {
  movable: (sq) => {
    if (viewPly >= 0 || over || !myTurn()) return false;
    const p = chess.get(sq);
    return !!p && (colorOf(p) === BLACK ? 'b' : 'w') === chess.side;
  },
  targets: (sq) => [...new Set(chess.moves(sq).map((m) => m.to))],
  move: (from, to, dragged) => tryMove(from, to, dragged),
  tap: () => sfx.select(),
});
function applyLook() {
  board.theme = save.settings.theme;
  board.set = save.settings.pieces;
  board.showTargets = save.settings.targets;
  board.showCoords = save.settings.coords;
  board.dirty = true;
}
applyLook();

function myTurn() {
  if (mode === 'local') return true;
  if (mode === 'bot') return chess.side === me && !thinking;
  if (mode === 'online') return online.color === chess.side;
  return false;
}

async function tryMove(from, to, dragged) {
  const opts = chess.moves(from).filter((m) => m.to === to);
  if (!opts.length) return false;
  let promo = 0;
  if (opts[0].flags & PROMO) {
    promo = save.settings.autoQueen ? QUEEN : await pickPromotion(chess.side);
    if (!promo) return false;
  }
  const rec = chess.move({ from, to, promo });
  if (!rec) return false;
  board.hintMove = null;
  afterMove(rec, !dragged, true);
  return true;
}

function pickPromotion(side) {
  return new Promise((resolve) => {
    const box = $('promoBtns');
    box.innerHTML = '';
    for (const t of [QUEEN, ROOK, BISHOP, KNIGHT]) {
      const b = document.createElement('button');
      const cv = document.createElement('canvas');
      cv.width = cv.height = 120;
      drawPiece(cv.getContext('2d'), t, side === 'b', 60, 60, 110, save.settings.pieces);
      b.appendChild(cv);
      b.onclick = () => {
        overlay('promo', false);
        resolve(t);
      };
      box.appendChild(b);
    }
    overlay('promo');
    $('promo').onclick = (e) => {
      if (e.target === $('promo')) {
        overlay('promo', false);
        resolve(0);
      }
    };
  });
}

function animOf(rec) {
  const a = { from: rec.from, to: rec.to, captured: rec.captured, capSq: rec.to };
  if (rec.flags & EP) a.capSq = rec.color === 'w' ? rec.to + 8 : rec.to - 8;
  if (rec.flags & CASTLE)
    a.rook = rec.to > rec.from ? [rec.from + 3, rec.from + 1] : [rec.from - 4, rec.from - 1];
  return a;
}
function checkSquare(c = chess) {
  return c.inCheck() ? c.king[c.turn ? 1 : 0] : -1;
}
function playSound(rec) {
  if (rec.san.includes('#')) return sfx.check();
  if (rec.san.includes('+')) {
    buzz(25);
    return sfx.check();
  }
  if (rec.flags & PROMO) return sfx.promote();
  if (rec.flags & CASTLE) return sfx.castle();
  if (rec.flags & CAPTURE) {
    buzz(15);
    return sfx.capture();
  }
  sfx.move();
}

/** Everything that follows a move: board, sound, clocks, saving, the other side's reply. */
function afterMove(rec, animate, mine) {
  viewPly = -1;
  if (mode === 'local') tickLocalClock(rec.color);
  board.setPosition(chess.b, {
    last: { from: rec.from, to: rec.to },
    check: checkSquare(),
    anim: animate ? animOf(rec) : null,
  });
  playSound(rec);
  if (mine && mode === 'online')
    net.send({ t: 'move', from: rec.from, to: rec.to, promo: rec.promo, n: chess.history.length - 1 });
  const st = chess.status();
  if (st.over && mode !== 'online') finish(st.winner, st.reason);
  else if (mode === 'bot' && chess.side !== me) botMove();
  else if (mode === 'local' && save.settings.flipLocal && !st.over)
    setTimeout(() => {
      board.flipped = chess.side === 'b';
      board.dirty = true;
      renderBars();
    }, 380);
  saveGame();
  renderAll();
}

function saveGame() {
  const moves = chess.history.map((h) => ({ from: h.from, to: h.to, promo: h.promo }));
  if (mode === 'bot') save.bot = over ? null : { level, color: me, moves, hints: hintsUsed };
  if (mode === 'local')
    save.local = over
      ? null
      : { moves, clock: lclock ? { w: clockLeft('w'), b: clockLeft('b'), inc: lclock.inc } : null };
  persist();
}

function newBoard(moves) {
  chess = new Chess();
  for (const m of moves) if (!chess.move(m)) break;
  over = null;
  viewPly = -1;
  const last = chess.history.at(-1);
  board.clearSelection();
  board.hintMove = null;
  board.cursor = -1;
  board.setPosition(chess.b, { last: last ? { from: last.from, to: last.to } : null, check: checkSquare() });
}

/* ---------- against the computer ---------- */
let worker = null,
  workerBroken = false;
let aiWaiters = new Map();
function getWorker() {
  if (worker || workerBroken) return worker;
  try {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => onAi(e.data);
    // a browser that can't run the worker (old iOS, blocked script): think on the page instead,
    // including for any question the worker was already asked
    worker.onerror = (e) => {
      e.preventDefault?.();
      worker = null;
      workerBroken = true;
      const waiting = [...aiWaiters.values()];
      aiWaiters.clear();
      for (const w of waiting) thinkHere(w.msg, w.resolve);
    };
  } catch {
    worker = null;
    workerBroken = true;
  }
  return worker;
}
function onAi(d) {
  const w = aiWaiters.get(d.id);
  if (!w) return;
  aiWaiters.delete(d.id);
  w.resolve(d);
}
function thinkHere(msg, resolve) {
  import('./ai.js').then(({ think }) =>
    setTimeout(() => {
      const c = new Chess();
      for (const m of msg.moves) c.move(m);
      const m = think(c, msg.level);
      resolve({ id: msg.id, move: m ? { from: m & 63, to: (m >> 6) & 63, promo: (m >> 12) & 7 } : null });
    }, 30),
  );
}
/** Asks the computer for a move (in the worker, or on the page if workers aren't available). */
function askAi(lvl) {
  const id = ++aiReq;
  const msg = {
    id,
    start: START,
    moves: chess.history.map((h) => ({ from: h.from, to: h.to, promo: h.promo })),
    level: lvl,
  };
  return new Promise((resolve) => {
    const w = getWorker();
    if (w) {
      aiWaiters.set(id, { msg, resolve });
      w.postMessage(msg);
    } else thinkHere(msg, resolve);
  });
}

function startBot(lvl, color, moves, hints = 0) {
  mode = 'bot';
  level = lvl;
  me = color;
  hintsUsed = hints;
  counted = false;
  lclock = null;
  newBoard(moves);
  board.flipped = me === 'b';
  show('game');
  overlayOff();
  sfx.start();
  saveGame();
  renderAll();
  if (chess.side !== me && !chess.status().over) botMove();
}
function resumeBot() {
  const b = save.bot;
  startBot(b.level, b.color, b.moves, b.hints || 0);
}
async function botMove() {
  thinking = true;
  renderBars();
  const ply = chess.history.length;
  const t0 = performance.now();
  const d = await askAi(level);
  if (d.id !== aiReq || mode !== 'bot' || chess.history.length !== ply || over) return;
  // don't answer instantly: a short pause feels more natural
  const minWait = { easy: 500, medium: 450, hard: 350, expert: 250 }[level] + Math.random() * 300;
  const rest = minWait - (performance.now() - t0);
  if (rest > 0) await new Promise((r) => setTimeout(r, rest));
  if (d.id !== aiReq || mode !== 'bot' || chess.history.length !== ply || over) return;
  let mv = d.move;
  if (d.error || !mv) {
    // the worker failed on this position: try once more on the page
    const { think } = await import('./ai.js');
    if (d.id !== aiReq || mode !== 'bot' || chess.history.length !== ply || over) return;
    const m = think(chess, level);
    mv = m ? { from: m & 63, to: (m >> 6) & 63, promo: (m >> 12) & 7 } : null;
  }
  thinking = false;
  if (!mv) {
    renderAll();
    return toast('The computer got confused. Try Undo.');
  }
  const rec = chess.move(mv);
  if (rec) afterMove(rec, true, false);
  else renderAll();
}
function undoBot() {
  if (mode !== 'bot') return;
  if (!chess.history.some((h) => h.color === me)) return toast('Nothing to take back');
  aiReq++; // forget any move the computer was thinking about
  thinking = false;
  // take back moves until your own last move is gone (and so it is your turn again)
  while (chess.history.length) if (chess.undo().color === me) break;
  over = null;
  const last = chess.history.at(-1);
  board.hintMove = null;
  board.clearSelection();
  board.setPosition(chess.b, { last: last ? { from: last.from, to: last.to } : null, check: checkSquare() });
  sfx.move();
  saveGame();
  renderAll();
  if (chess.side !== me) botMove();
}
async function hint() {
  if (mode !== 'bot' || over || !myTurn()) return;
  $('actions').querySelector('[data-a=hint]')?.classList.add('on');
  const ply = chess.history.length;
  const d = await askAi('hard');
  if (chess.history.length !== ply || !d.move) return renderAll();
  hintsUsed++;
  board.hintMove = { from: d.move.from, to: d.move.to };
  board.dirty = true;
  sfx.notify();
  saveGame();
  renderAll();
}

/* ---------- pass and play ---------- */
function startLocal(moves, clock) {
  mode = 'local';
  me = 'w';
  newBoard(moves);
  lclock = clock ? { w: clock.w, b: clock.b, inc: clock.inc || 0, run: null, stamp: 0, paused: 0 } : null;
  if (lclock && chess.history.length >= 2) {
    lclock.run = chess.side;
    lclock.stamp = performance.now();
  }
  board.flipped = save.settings.flipLocal && chess.side === 'b';
  show('game');
  overlayOff();
  sfx.start();
  saveGame();
  renderAll();
}
function resumeLocal() {
  startLocal(save.local.moves, save.local.clock);
}
function clockLeft(c) {
  if (mode === 'online') {
    const s = online.state;
    if (!s || !s.clock) return 0;
    const run = s.running === c && !s.over ? performance.now() - online.recvAt : 0;
    return s.clock[c] - run;
  }
  if (!lclock) return 0;
  let v = lclock[c];
  if (lclock.run === c && !over) v -= (lclock.paused || performance.now()) - lclock.stamp;
  return v;
}
function tickLocalClock(moved) {
  if (!lclock) return;
  const now = performance.now();
  if (lclock.run === moved) lclock[moved] = clockLeft(moved) + lclock.inc;
  lclock.paused = 0;
  if (chess.history.length >= 2 && !chess.status().over) {
    lclock.run = chess.side;
    lclock.stamp = now;
  } else lclock.run = null;
}
function pauseLocalClock(on) {
  if (!lclock || mode !== 'local' || !lclock.run) return;
  const now = performance.now();
  if (on && !lclock.paused) lclock.paused = now;
  else if (!on && lclock.paused) {
    lclock.stamp += now - lclock.paused;
    lclock.paused = 0;
  }
}

// pass and play: the clock stops while the app is in the background (phone locked, other app)
document.addEventListener('visibilitychange', () => pauseLocalClock(document.hidden || !!topOverlay()));

/* ---------- end of the game ---------- */
function finish(winner, reason) {
  if (over) return;
  over = { winner, reason };
  thinking = false;
  aiReq++;
  board.clearSelection();
  if (lclock) {
    if (lclock.run) lclock[lclock.run] = clockLeft(lclock.run);
    lclock.run = null;
  }
  let title, icon, mood;
  if (mode === 'local') {
    title = winner ? `${colorName(winner)} wins!` : 'Draw';
    icon = winner ? '🏆' : '🤝';
    mood = winner ? 'win' : 'draw';
  } else {
    const mine = mode === 'online' ? online.color : me;
    if (!mine) {
      title = winner ? `${online.state.names[winner]} wins` : 'Draw';
      icon = winner ? '🏆' : '🤝';
      mood = 'draw';
    } else if (!winner) {
      title = 'Draw';
      icon = '🤝';
      mood = 'draw';
    } else if (winner === mine) {
      title = 'You win!';
      icon = '🏆';
      mood = 'win';
    } else {
      title = 'You lost';
      icon = '😔';
      mood = 'lose';
    }
    const rec = mode === 'online' ? save.stats.online : save.stats[level];
    if (mine && !counted) {
      counted = true;
      if (!winner) rec.d++;
      else if (winner === mine) rec.w++;
      else rec.l++;
    }
  }
  const why = {
    checkmate: 'by checkmate',
    resignation: 'by resignation',
    time: 'on time',
    abandoned: 'the other player left',
    stalemate: 'by stalemate',
    agreement: 'by agreement',
    'insufficient material': 'not enough pieces left to checkmate',
    '50-move rule': '50 moves without a capture or pawn move',
    'threefold repetition': 'the same position three times',
    'timeout vs insufficient material': 'time ran out, but the other side cannot checkmate',
  }[reason];
  $('overIcon').textContent = icon;
  $('overTitle').textContent = title;
  $('overReason').textContent = why ? (winner ? `${colorName(winner)} won ${why}` : `Draw: ${why}`) : '';
  if (reason === 'abandoned') $('overReason').textContent = 'The other player left the game.';
  $('overExtra').textContent =
    mode === 'bot' && hintsUsed ? `${hintsUsed} hint${hintsUsed > 1 ? 's' : ''} used` : '';
  $('overAgain').textContent = mode === 'online' ? 'Rematch' : 'Play again';
  $('overAgain').hidden = mode === 'online' && !online.color;
  saveGame();
  persist();
  setTimeout(() => {
    if (!over) return;
    if (mood === 'win') {
      sfx.win();
      confetti();
    } else if (mood === 'lose') sfx.lose();
    else sfx.draw();
    overlay('over');
  }, 650);
  renderAll();
}
$('overAgain').onclick = () => {
  overlay('over', false);
  if (mode === 'bot') {
    const color = botOpts.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : me;
    startBot(level, color, []);
  } else if (mode === 'local') {
    const [base, inc] = TIMES[localOpts.time];
    startLocal([], base ? { w: base, b: base, inc } : null);
  } else if (mode === 'online') {
    net.send({ t: 'rematch' });
    toast('Rematch asked. Waiting for your opponent…');
  }
};
$('overReview').onclick = () => overlay('over', false);
$('overHome').onclick = () => {
  overlay('over', false);
  leaveGame();
};
function overlayOff() {
  for (const o of document.querySelectorAll('.overlay')) o.hidden = true;
}

/* ================= rendering ================= */
function renderAll() {
  renderBars();
  renderMoves();
  renderActions();
  renderBanner();
  $('barTxt').textContent =
    mode === 'bot'
      ? `vs Computer · ${LEVEL_NAMES[level]}`
      : mode === 'local'
        ? 'Pass & play'
        : mode === 'online'
          ? `Room ${online.code}${online.color ? '' : ' · watching'}`
          : '';
  $('emoBtn').hidden = mode !== 'online';
}

function shownChess() {
  if (viewPly < 0) return chess;
  const c = new Chess();
  for (const h of chess.history.slice(0, viewPly)) c.move({ from: h.from, to: h.to, promo: h.promo });
  return c;
}

/** Pieces each side has taken (from the position shown), and the material difference. */
function captured(c) {
  const start = { 1: 8, 2: 2, 3: 2, 4: 2, 5: 1 };
  const have = { w: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, b: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
  let mat = { w: 0, b: 0 };
  for (const p of c.b) {
    if (!p || typeOf(p) === KING) continue;
    const col = colorOf(p) === BLACK ? 'b' : 'w';
    have[col][typeOf(p)]++;
    mat[col] += VALUE[typeOf(p)];
  }
  const took = { w: [], b: [] }; // pieces taken BY that colour
  for (const col of ['w', 'b']) {
    // a promoted pawn became an extra piece: it wasn't captured
    let promoted = 0;
    for (const t of [KNIGHT, BISHOP, ROOK, QUEEN]) promoted += Math.max(0, have[col][t] - start[t]);
    for (const t of [PAWN, KNIGHT, BISHOP, ROOK, QUEEN]) {
      const lost = Math.max(0, start[t] - have[col][t] - (t === PAWN ? promoted : 0));
      for (let i = 0; i < lost; i++) took[other(col)].push(t);
    }
  }
  return { took, diff: mat.w - mat.b };
}

function nameFor(c) {
  if (mode === 'bot') return c === me ? save.name || 'You' : `Computer`;
  if (mode === 'local') return colorName(c);
  if (mode === 'online' && online.state) return online.state.names[c];
  return colorName(c);
}

const capCache = new Map();
function pieceIcon(t, black) {
  const k = t + (black ? 'b' : 'w') + save.settings.pieces;
  if (!capCache.has(k)) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 48;
    drawPiece(cv.getContext('2d'), t, black, 24, 24, 46, save.settings.pieces);
    capCache.set(k, cv.toDataURL());
  }
  return capCache.get(k);
}

function renderBars() {
  if (!mode) return;
  const c = shownChess();
  const { took, diff } = captured(c);
  const topColor = board.flipped ? 'w' : 'b';
  for (const [el, col] of [
    [$('pTop'), topColor],
    [$('pBot'), other(topColor)],
  ]) {
    const turn = !over && chess.side === col;
    el.classList.toggle('turn', turn);
    let extra = '';
    if (mode === 'bot' && thinking && col !== me) extra = '<span class="thinking">thinking…</span>';
    if (mode === 'online' && online.state?.gone?.[col] && !over) extra = '<span class="off">offline</span>';
    el.querySelector('.pname').innerHTML = `<span class="dot ${col}"></span>${esc(nameFor(col))}${extra}`;
    const adv = col === 'w' ? diff : -diff;
    el.querySelector('.caps').innerHTML =
      took[col]
        .map((t) => `<img src="${pieceIcon(t, col === 'w')}" width="16" height="16" alt="">`)
        .join('') + (adv > 0 ? `<em>+${adv}</em>` : '');
  }
  renderClocks();
}

let lastTickSec = -1;
function renderClocks() {
  const has = mode === 'online' ? !!online.state?.clock : !!lclock;
  const topColor = board.flipped ? 'w' : 'b';
  for (const [el, col] of [
    [$('pTop'), topColor],
    [$('pBot'), other(topColor)],
  ]) {
    const ck = el.querySelector('.clock');
    if (!has) {
      ck.textContent = '';
      continue;
    }
    const left = clockLeft(col);
    ck.textContent = fmtClock(left);
    ck.classList.toggle('low', left < 20000);
    // ticking for your own last ten seconds
    const mine = mode === 'online' ? online.color === col : mode === 'local';
    const running = mode === 'online' ? online.state.running === col && !over : lclock?.run === col && !over;
    if (mine && running && left < 10000) {
      const s = Math.ceil(left / 1000);
      if (s !== lastTickSec) {
        lastTickSec = s;
        sfx.tick();
      }
    }
  }
}
setInterval(() => {
  if (cur !== 'game' || !mode) return;
  renderClocks();
  // pass-and-play flag
  if (mode === 'local' && lclock?.run && !over && !lclock.paused) {
    const side = lclock.run;
    if (clockLeft(side) <= 0) {
      lclock[side] = 0;
      const canMate = chess.canMate(side === 'w' ? BLACK : WHITE);
      finish(canMate ? other(side) : null, canMate ? 'time' : 'timeout vs insufficient material');
    }
  }
}, 100);

function renderMoves() {
  const el = $('moves');
  const h = chess.history;
  if (!h.length) {
    el.innerHTML = '<span class="empty">Moves will show here</span>';
  } else {
    let html = '';
    const shown = viewPly < 0 ? h.length : viewPly;
    for (let i = 0; i < h.length; i++) {
      if (i % 2 === 0) html += `<span class="num">${i / 2 + 1}.</span>`;
      html += `<span class="mv${i + 1 === shown ? ' cur' : ''}" data-ply="${i + 1}">${esc(h[i].san)}</span>`;
    }
    if (h.length % 2 === 1) html += '<span></span>';
    el.innerHTML = html;
    const curEl = el.querySelector('.cur');
    if (curEl) {
      const wide = $('arena').classList.contains('wide');
      if (wide) curEl.scrollIntoView({ block: 'nearest' });
      else el.scrollLeft = curEl.offsetLeft - el.clientWidth / 2;
    }
  }
  $('navPrev').disabled = (viewPly < 0 ? h.length : viewPly) === 0;
  $('navNext').disabled = viewPly < 0;
}
$('moves').addEventListener('click', (e) => {
  const m = e.target.closest('.mv');
  if (m) goPly(+m.dataset.ply);
});
function goPly(n) {
  const len = chess.history.length;
  n = Math.max(0, Math.min(len, n));
  viewPly = n === len ? -1 : n;
  board.clearSelection();
  const c = shownChess();
  const last = (viewPly < 0 ? chess.history : chess.history.slice(0, viewPly)).at(-1);
  board.setPosition(c.b, { last: last ? { from: last.from, to: last.to } : null, check: checkSquare(c) });
  sfx.move();
  renderBars();
  renderMoves();
  renderBanner();
}
$('navPrev').onclick = () => goPly((viewPly < 0 ? chess.history.length : viewPly) - 1);
$('navNext').onclick = () => goPly((viewPly < 0 ? chess.history.length : viewPly) + 1);

function renderActions() {
  const acts = [];
  const live = !over;
  if (mode === 'bot') {
    if (live) {
      acts.push(
        ['undo', '↶', 'Undo'],
        ['hint', '💡', 'Hint'],
        ['flip', '⇅', 'Flip'],
        ['resign', '🏳', 'Resign'],
      );
    } else acts.push(['undo', '↶', 'Undo'], ['flip', '⇅', 'Flip'], ['new', '＋', 'New game']);
  } else if (mode === 'local') {
    if (live)
      acts.push(
        ['undo', '↶', 'Undo'],
        ['flip', '⇅', 'Flip'],
        ['ldraw', '🤝', 'Draw'],
        ['resign', '🏳', 'Resign'],
      );
    else acts.push(['flip', '⇅', 'Flip'], ['new', '＋', 'New game']);
  } else if (mode === 'online') {
    if (live && online.color)
      acts.push(['draw', '🤝', 'Draw'], ['flip', '⇅', 'Flip'], ['resign', '🏳', 'Resign']);
    else if (online.color)
      acts.push(['rematch', '↻', 'Rematch'], ['flip', '⇅', 'Flip'], ['room', '👥', 'Room']);
    else acts.push(['flip', '⇅', 'Flip'], ['room', '👥', 'Room']);
  }
  $('actions').innerHTML = acts
    .map(([a, icon, label]) => `<button data-a="${a}"><b>${icon}</b>${label}</button>`)
    .join('');
  const undoBtn = $('actions').querySelector('[data-a=undo]');
  if (undoBtn) undoBtn.disabled = !chess.history.some((h) => h.color === me || mode === 'local');
  const drawBtn = $('actions').querySelector('[data-a=draw]');
  if (drawBtn && online.state?.draw === online.color) drawBtn.classList.add('on');
}
$('actions').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) doAction(b.dataset.a);
});
function doAction(a) {
  sfx.select();
  if (a === 'flip') {
    board.flipped = !board.flipped;
    board.dirty = true;
    renderBars();
  } else if (a === 'undo') {
    if (mode === 'bot') undoBot();
    else if (mode === 'local') undoLocal();
  } else if (a === 'hint') hint();
  else if (a === 'resign') {
    if (mode === 'local')
      ask('Resign?', `${colorName(chess.side)} gives up the game.`, 'Resign', () =>
        finish(other(chess.side), 'resignation'),
      );
    else if (mode === 'bot')
      ask('Resign?', 'Give up this game against the computer?', 'Resign', () =>
        finish(other(me), 'resignation'),
      );
    else if (mode === 'online')
      ask('Resign?', 'Give up this game?', 'Resign', () => net.send({ t: 'resign' }));
  } else if (a === 'ldraw')
    ask('Agree to a draw?', 'Both players agree to end the game as a draw.', 'Draw', () =>
      finish(null, 'agreement'),
    );
  else if (a === 'draw') {
    if (online.state?.draw === online.color) return toast('Draw offered. Waiting for an answer.');
    if (chess.history.length < 2) return toast('Play a few moves first.');
    net.send({ t: 'draw' });
    toast(online.state?.draw ? 'Draw accepted' : 'Draw offered');
  } else if (a === 'new') {
    if (mode === 'bot') {
      renderBotSetup();
      show('botSetup');
    } else {
      renderLocalSetup();
      show('localSetup');
    }
  } else if (a === 'rematch') {
    net.send({ t: 'rematch' });
    toast('Rematch asked. Waiting for your opponent…');
  } else if (a === 'room') showRoom();
}
function undoLocal() {
  if (!chess.history.length) return;
  chess.undo();
  over = null;
  const last = chess.history.at(-1);
  board.clearSelection();
  board.setPosition(chess.b, { last: last ? { from: last.from, to: last.to } : null, check: checkSquare() });
  if (lclock) {
    if (chess.history.length >= 2) {
      lclock.run = chess.side;
      lclock.stamp = performance.now();
    } else lclock.run = null;
  }
  if (save.settings.flipLocal) board.flipped = chess.side === 'b';
  sfx.move();
  saveGame();
  renderAll();
}

function renderBanner() {
  const el = $('banner');
  let html = '';
  if (viewPly >= 0)
    html = `<span>Reviewing move ${viewPly} of ${chess.history.length}</span><button data-b="live">Back to game</button>`;
  else if (mode === 'online' && online.state && !over) {
    const s = online.state;
    if (s.draw && s.draw !== online.color && online.color)
      html = `<span>${esc(s.names[s.draw])} offers a draw</span><button data-b="nodraw">No</button><button class="yes" data-b="yesdraw">Accept</button>`;
    else if (s.draw && s.draw === online.color) html = '<span>You offered a draw…</span>';
    else if (online.color && s.gone?.[other(online.color)])
      html = '<span>Your opponent lost connection. They have a minute to come back.</span>';
  } else if (mode === 'online' && online.state && over && online.color) {
    const s = online.state;
    const them = other(online.color);
    if (s.rematch?.includes(them) && !s.rematch.includes(online.color))
      html = `<span>${esc(s.names[them])} wants a rematch</span><button class="yes" data-b="rematch">Play</button>`;
    else if (s.rematch?.includes(online.color))
      html = '<span>Waiting for your opponent to accept the rematch…</span>';
  }
  el.innerHTML = html;
  el.hidden = !html;
}
$('banner').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.b === 'live') goPly(chess.history.length);
  if (b.dataset.b === 'nodraw') net.send({ t: 'nodraw' });
  if (b.dataset.b === 'yesdraw') net.send({ t: 'draw' });
  if (b.dataset.b === 'rematch') net.send({ t: 'rematch' });
});

/* ================= layout ================= */
function layout() {
  if (cur !== 'game') return;
  const W = innerWidth,
    H = innerHeight;
  const g = $('game');
  const cs = getComputedStyle(g);
  const padT = parseFloat(cs.paddingTop),
    padB = parseFloat(cs.paddingBottom),
    padL = parseFloat(cs.paddingLeft),
    padR = parseFloat(cs.paddingRight);
  const barH = $('bar').offsetHeight + 8;
  const availW = W - padL - padR,
    availH = H - padT - padB - barH;
  const wide = W > H * 1.1 && W >= 600;
  $('arena').classList.toggle('wide', wide);
  let bs;
  if (wide) bs = Math.min(availH, availW - 270 - 18);
  else bs = Math.min(availW, availH - 40 * 2 - 6 * 4 - 40 - 52 - 8, 720);
  bs = Math.max(240, Math.floor(bs / 8) * 8);
  document.documentElement.style.setProperty('--bs', bs + 'px');
  board.resize(bs);
}
addEventListener('resize', layout);

/* ================= menu ================= */
$('menuBtn').onclick = () => openMenu();
function openMenu() {
  const btns = [];
  if (mode === 'bot') btns.push(['mNew', 'New game']);
  if (mode === 'local') btns.push(['mNewL', 'New game']);
  if (mode === 'online') btns.push(['mRoom', 'Room']);
  btns.push(['mHome', mode === 'online' ? 'Leave the room' : 'Home']);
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
  if (m === 'mNew') {
    renderBotSetup();
    show('botSetup');
  } else if (m === 'mNewL') {
    renderLocalSetup();
    show('localSetup');
  } else if (m === 'mRoom') showRoom();
  else if (m === 'mHome') {
    if (mode === 'online' && online.color && !over)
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
  }
  aiReq++;
  thinking = false;
  saveGame();
  mode = null;
  show('home');
}

/* ================= settings ================= */
function renderSettings() {
  const s = save.settings;
  for (const inp of document.querySelectorAll('input[data-set]')) inp.checked = !!s[inp.dataset.set];
  const tl = $('themeList');
  tl.innerHTML = '';
  for (const [id, th] of Object.entries(THEMES)) {
    const b = document.createElement('button');
    b.setAttribute('aria-pressed', String(s.theme === id));
    const cv = document.createElement('canvas');
    cv.width = cv.height = 44;
    const c = cv.getContext('2d');
    for (let i = 0; i < 4; i++) {
      c.fillStyle = (i + (i >> 1)) % 2 ? th.dark : th.light;
      c.fillRect((i % 2) * 22, (i >> 1) * 22, 22, 22);
    }
    b.append(cv, th.label);
    b.onclick = () => {
      s.theme = id;
      persist();
      applyLook();
      renderSettings();
    };
    tl.appendChild(b);
  }
  $('pieceList').innerHTML = Object.entries(PIECE_SETS)
    .map(([id, p]) => `<button data-v="${id}" aria-pressed="${s.pieces === id}">${p.label}</button>`)
    .join('');
  for (const b of $('pieceList').children)
    b.onclick = () => {
      s.pieces = b.dataset.v;
      capCache.clear();
      persist();
      applyLook();
      renderSettings();
    };
}
for (const inp of document.querySelectorAll('input[data-set]'))
  inp.onchange = () => {
    save.settings[inp.dataset.set] = inp.checked;
    persist();
    applyLook();
  };

/* ================= online ================= */
const online = { code: null, state: null, room: null, color: null, gameId: null, recvAt: 0 };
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
  show('home');
};
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${online.code}`;
  const text = `Play chess with me! Room ${online.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Chess', text, url });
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
          `<li class="${p.gone ? 'gone' : ''}">♟ ${esc(p.name)}${p.pid === pid ? ' (you)' : ''}<span class="tag">${p.host ? 'host' : ''}${p.gone ? ' offline' : ''}</span></li>`,
      )
      .join('') +
    (players.length < 2 ? '<li class="gone">Waiting for a friend to join…</li>' : '') +
    watchers
      .map(
        (p) => `<li>👁 ${esc(p.name)}${p.pid === pid ? ' (you)' : ''}<span class="tag">watching</span></li>`,
      )
      .join('');
  $('hostOpts').hidden = !isHost || r.playing;
  segs($('hostOpts'), 'data-ropt', r.opts, (k, v) => net.send({ t: 'opts', [k]: k === 'time' ? +v : v }));
  $('startOnline').hidden = !isHost || r.playing;
  $('startOnline').disabled = players.length < 2;
  $('startOnline').textContent = online.state && online.state.over ? 'New game' : 'Start game';
  const t = r.opts.time ? (r.opts.time === 3 ? '3 min + 2 s' : `${r.opts.time} min`) : 'no clock';
  $('roomInfo').textContent = r.playing
    ? 'A game is on.'
    : isHost
      ? players.length < 2
        ? 'Send the code or the invite link to a friend.'
        : 'Ready when you are!'
      : `Waiting for the host to start (${t}).`;
  $('roleBtn').hidden = r.playing || !meP || (meP.watch && players.length >= 2);
  $('toGame').hidden = !online.state;
  $('roleBtn').textContent = meP?.watch ? 'Take a seat' : 'Just watch';
  if (r.playing && online.state && cur === 'online') $('startOnline').hidden = true;
}

function onNet(m) {
  if (m.t === 'room') {
    online.room = m;
    if (online.gameId && !m.game) {
      // the room lost its game (the server restarted): back to the room to start a new one
      online.state = null;
      online.gameId = null;
      if (mode === 'online') {
        for (const o of document.querySelectorAll('.overlay')) o.hidden = true;
        toast('The game was reset. Start a new one.');
        showRoom();
      }
    }
    renderRoom();
    if (cur === 'game' && mode === 'online') renderAll();
  } else if (m.t === 'state') onState(m);
  else if (m.t === 'err') {
    if (m.fatal) {
      $('onNote').textContent = m.m;
      $('onNote').hidden = false;
      online.code = null;
      $('joinBox').hidden = false;
      $('roomBox').hidden = true;
    } else toast(m.m);
  } else if (m.t === 'note') toast(m.m);
  else if (m.t === 'emote') showEmote(m);
}

function onState(s) {
  const prev = online.state;
  online.state = s;
  online.recvAt = performance.now();
  online.color = s.pids.w === pid ? 'w' : s.pids.b === pid ? 'b' : null;
  const fresh = s.id !== online.gameId;
  if (fresh) {
    online.gameId = s.id;
    counted = false;
    mode = 'online';
    me = online.color || 'w';
    newBoard(s.moves);
    board.flipped = online.color === 'b';
    overlayOff();
    show('game');
    if (!s.over) sfx.start();
    if (s.over) {
      over = s.over;
    }
    renderAll();
    return;
  }
  // same game: add the new move (with animation), or rebuild if we're out of step
  const n = chess.history.length;
  const same = (a, b) => a && b && a.from === b.from && a.to === b.to;
  const prefixOk = s.moves.length >= n && (n === 0 || same(s.moves[n - 1], chess.history[n - 1]));
  if (prefixOk && s.moves.length === n + 1) {
    const rec = chess.move(s.moves[n]);
    if (rec) {
      viewPly = -1;
      board.setPosition(chess.b, {
        last: { from: rec.from, to: rec.to },
        check: checkSquare(),
        anim: animOf(rec),
      });
      playSound(rec);
      if (online.color && rec.color !== online.color) buzz(20);
    }
  } else if (!prefixOk || s.moves.length !== n) {
    newBoard(s.moves);
  }
  if (s.over && !over) finish(s.over.winner, s.over.reason);
  if (prev && !prev.draw && s.draw && s.draw !== online.color) sfx.notify();
  renderAll();
}

function showEmote(m) {
  const el = document.createElement('div');
  el.className = 'emoPop';
  el.textContent = m.e;
  const bottomColor = board.flipped ? 'b' : 'w';
  el.style.top = m.color && m.color === bottomColor ? '62%' : m.color ? '10%' : '36%';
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

/* ================= keyboard & controller ================= */
function escapeScreen() {
  if (cur === 'online') return online.state ? show('game') : $('onBack').click();
  document.querySelector(`#${cur} .back`)?.click();
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const ov = topOverlay();
  if (ov) {
    if (e.key === 'Escape') {
      if (ov.id === 'promo') $('promo').click();
      else if (ov.id !== 'over') overlay(ov.id, false);
      else overlay('over', false);
    }
    return;
  }
  if (cur !== 'game') {
    if (e.key === 'Escape' && cur !== 'home') escapeScreen();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+F, Cmd+M and friends belong to the browser
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (dirs[k]) {
    e.preventDefault();
    board.moveCursor(...dirs[k]);
  } else if (k === ' ' || k === 'Enter') {
    e.preventDefault();
    board.pressCursor();
  } else if (k === 'Escape') {
    if (board.sel >= 0 || board.cursor >= 0) {
      board.clearSelection();
      board.cursor = -1;
    } else openMenu();
  } else if (e.repeat) return;
  else if (k === 'f') doAction('flip');
  else if (k === 'u') doAction('undo');
  else if (k === 'h') hint();
  else if (k === 'm') openMenu();
  else if (k === ',') $('navPrev').click();
  else if (k === '.') $('navNext').click();
});

let padUsed = false;
startPad((b) => {
  padUsed = true;
  const ov = topOverlay();
  const root = ov || (cur !== 'game' ? document.querySelector('.screen:not([hidden])') : null);
  if (root) {
    if (['up', 'down', 'left', 'right'].includes(b)) moveFocus(root, b);
    else if (b === 'a') document.activeElement?.click?.();
    else if (b === 'b' || b === 'start') {
      if (ov) {
        if (ov.id === 'promo') $('promo').click();
        else overlay(ov.id, false);
      } else if (cur !== 'home') escapeScreen();
    }
    return;
  }
  if (b === 'up') board.moveCursor(-1, 0);
  else if (b === 'down') board.moveCursor(1, 0);
  else if (b === 'left') board.moveCursor(0, -1);
  else if (b === 'right') board.moveCursor(0, 1);
  else if (b === 'a') board.pressCursor();
  else if (b === 'b') {
    board.clearSelection();
    board.cursor = -1;
  } else if (b === 'y') doAction('flip');
  else if (b === 'x') doAction(mode === 'bot' ? 'hint' : 'flip');
  else if (b === 'back') doAction('undo');
  else if (b === 'lb') $('navPrev').click();
  else if (b === 'rb') $('navNext').click();
  else if (b === 'start') openMenu();
});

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
