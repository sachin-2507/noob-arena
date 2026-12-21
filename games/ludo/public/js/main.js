// Ludo app: screens, games against bots and online, animations, coins and the shop.
import { newGame, legalMoves, results, seatsFor, MODES, HOME } from './rules.js';
import { Driver } from './driver.js';
import { BoardView } from './render.js';
import { SHOP, KINDS, THEMES, item, theme, drawToken, spawnTrail, drawTrail } from './skins.js';
import { save, persist, owns, buy, equip, dailyBonus, reward } from './store.js';
import { sfx, buzz } from './sound.js';
import { Net, newCode, pid } from './net.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pickR = (a) => a[Math.floor(Math.random() * a.length)];
const COLOR_NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
const BOT_NAMES = [
  'Captain Dice',
  'Lucky Lou',
  'Token Tom',
  'Sneaky Pete',
  'Rolly Polly',
  'Six Machine',
  'Dice Queen',
  'Pawn Star',
];
const MEDALS = ['🥇', '🥈', '🥉', '4th'];
const EMOTES = ['😀', '😂', '😎', '😡', '😭', '👍', '🔥', '🎲'];
const MODE_HELP = { classic: '4 tokens, roll a 6 to start', quick: '2 tokens, already out: fast games' };
const TURN_MS = 20000;

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

/* ================= screens ================= */
let cur = 'home', // which screen is showing
  backTo = 'home';
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  cur = id;
  if (id === 'home') renderHome();
  if (id === 'shop') renderShop();
  if (id === 'settings') renderSettings();
  if (id === 'game') requestAnimationFrame(layout);
  document.body.style.setProperty('--bg1', theme(save.equip.board).page[0]);
  document.body.style.setProperty('--bg2', theme(save.equip.board).page[1]);
}
function toast(t, ms = 2400) {
  const el = $('toast');
  el.textContent = t;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), ms);
}
function setCoins() {
  for (const el of document.querySelectorAll('.coinN')) el.textContent = save.coins.toLocaleString();
}
function segs(root, attr, value, onPick) {
  for (const seg of root.querySelectorAll(`[${attr}]`)) {
    const key = seg.getAttribute(attr);
    for (const b of seg.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(String(value[key]) === b.dataset.v));
      b.onclick = () => onPick(key, b.dataset.v);
    }
  }
  for (const h of root.querySelectorAll('.modeHelp')) h.textContent = MODE_HELP[value.mode] || '';
}

/* ================= home ================= */
const homeCtx = $('homeToks').getContext('2d');
function renderHome() {
  setCoins();
  $('name').value = save.name;
  const st = save.stats;
  $('stats').textContent = st.games ? `${st.wins} wins · ${st.games} games · ${st.caps} captures` : '';
  const d = dailyBonus(true);
  if (d) {
    $('dailyTxt').textContent =
      `Day ${d.streak} in a row${d.streak < 7 ? '. Come back tomorrow for more!' : '!'}`;
    $('dailyN').textContent = '+' + d.coins;
    $('daily').hidden = false;
  }
}
function drawHomeToks(t) {
  const c = homeCtx,
    th = theme(save.equip.board);
  c.clearRect(0, 0, 320, 80);
  for (let i = 0; i < 4; i++) {
    const y = 44 - Math.abs(Math.sin(t * 2.2 + i * 0.8)) * 10;
    drawToken(c, save.equip.token, th.colors[i], 52 + i * 72, y, 24, t);
  }
}
for (const id of ['name', 'onName'])
  $(id).addEventListener('input', (e) => {
    save.name = e.target.value.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14);
    persist();
  });
$('dailyGo').onclick = () => {
  const n = dailyBonus();
  $('daily').hidden = true;
  if (n) {
    sfx.coin();
    coinBurst(innerWidth / 2, innerHeight / 2, 14);
    toast(`+${n} coins!`);
    setCoins();
  }
};
$('bSolo').onclick = () => {
  renderSolo();
  show('solo');
};
$('bOnline').onclick = () => openOnline();
$('bShop').onclick = $('coinBtn').onclick = () => show('shop');
$('bSet').onclick = () => {
  backTo = 'home';
  show('settings');
};
for (const b of document.querySelectorAll('.screen .back'))
  b.addEventListener('click', () => {
    if (b.id === 'onBack') return;
    show(b.closest('#settings') ? backTo : 'home');
    if (b.closest('#settings') && backTo === 'game') $('pause').hidden = false;
  });

/* ================= solo setup ================= */
const soloOpts = { players: 4, mode: 'classic', level: 'normal' };
try {
  // only values the buttons can set: a damaged save must not start a 7-player game
  const j = JSON.parse(localStorage.getItem('ludo-solo') || '{}') || {};
  if ([2, 3, 4].includes(j.players)) soloOpts.players = j.players;
  if (['classic', 'quick'].includes(j.mode)) soloOpts.mode = j.mode;
  if (['easy', 'normal', 'hard'].includes(j.level)) soloOpts.level = j.level;
} catch {}
function renderSolo() {
  segs($('solo'), 'data-opt', soloOpts, (k, v) => {
    soloOpts[k] = k === 'players' ? +v : v;
    try {
      localStorage.setItem('ludo-solo', JSON.stringify(soloOpts));
    } catch {}
    renderSolo();
  });
}
$('soloGo').onclick = () => startSolo();

/* ================= game session ================= */
const view = new BoardView($('board'));
let G = null; // the game being played

function newSession(mode) {
  if (G?.driver) G.driver.stop();
  G = {
    mode, // 'solo' | 'online'
    s: null, // latest state
    me: 0,
    names: ['', '', '', ''],
    looks: [0, 1, 2, 3].map(() => ({ ...save.equip })),
    bots: new Set(),
    driver: null,
    queue: [],
    busy: false,
    acted: -1,
    turnKey: '',
    turnAt: 0,
    rewarded: false,
    players: 0,
  };
  view.hint = [];
  view.anim = null;
  view.flying = [];
  view.particles = [];
  return G;
}

function randomLook() {
  return {
    token: pickR(SHOP.token).id,
    dice: pickR(SHOP.dice).id,
    trail: Math.random() < 0.5 ? 'none' : pickR(SHOP.trail).id,
  };
}

function startSolo() {
  const o = soloOpts;
  const s = newGame({ players: o.players, mode: o.mode, id: 'solo-' + Date.now().toString(36) });
  s.turn = pickR(s.seats);
  newSession('solo');
  G.level = o.level;
  G.me = G.eye = 0;
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (const c of s.seats) {
    if (c === G.me) {
      G.names[c] = save.name || 'You';
      G.looks[c] = { ...save.equip };
    } else {
      G.names[c] = names.pop();
      G.looks[c] = randomLook();
      G.bots.add(c);
    }
  }
  G.driver = new Driver(s, {
    isBot: (c) => c !== G.me,
    shouldSettle: (st) => st.ranks.includes(G.me), // you're done: rank the bots, no need to watch
    level: o.level,
    speed: save.settings.fast ? 0.6 : 1,
    update: (st, a) => receive(st, a),
  });
  begin(s);
  G.driver.start();
}

function begin(s) {
  G.s = s;
  G.players = s.seats.length + (s.forfeits || []).length;
  view.me = G.eye; // whose corner is at the bottom-left (spectators: the first player's)
  view.setTheme(save.equip.board);
  view.looks = G.looks;
  view.view = structuredClone(s);
  $('over').hidden = $('pause').hidden = true;
  $('emoBtn').hidden = false;
  show('game');
  buildPanels();
  layout();
  idle();
}

/** A new state arrives (from the local driver or the server): animate it, in order. */
function receive(s, a) {
  G.s = s;
  G.queue.push({ s: structuredClone(s), a });
  if (!G.busy) pump();
}

async function pump() {
  G.busy = true;
  view.hint = [];
  while (G && G.queue.length) {
    const g = G;
    const { s, a } = g.queue.shift();
    const sp = g.queue.length > 2 ? 0.35 : save.settings.fast ? 0.6 : 1;
    // catching up after the tab was hidden (or a slow phone): jump straight to the latest state
    const skip = document.hidden || g.queue.length > 4;
    try {
      if (a && !skip) await play(a, s, sp);
    } catch (e) {
      console.error(e);
    }
    if (g !== G) return;
    view.view = s;
    updatePanels();
  }
  if (G) {
    G.busy = false;
    idle();
  }
}

async function play(a, s, sp) {
  if (a.k === 'roll') {
    sfx.dice();
    await rollDice(a.c, a.v, sp);
    if (a.v === 6) sfx.six();
    if (a.three6) message('Three sixes! Turn lost', 1300);
    else if (!a.moves.length && a.c === G.me)
      message(
        G.s.tokens[a.c].some((p) => p >= 0 && p < HOME)
          ? 'No moves this time'
          : 'Roll a 6 to bring a token out',
        1300,
      );
  } else if (a.k === 'move') {
    view.onStep = (i) => i > 0 && sfx.hop(i);
    await view.animateMove(a, sp);
    if (a.caps.length) {
      const fly = view.flyHome(a.caps, sp);
      view.view = s;
      sfx.capture();
      buzz(a.c === G.me || a.caps.some((x) => x.c === G.me) ? 120 : 0);
      if (a.c === G.me) message('Captured! Roll again', 1100);
      else if (a.caps.some((x) => x.c === G.me)) message('Your token was captured!', 1300);
      botReact(a);
      await fly;
    }
    if (a.home) {
      sfx.home();
      if (a.c === G.me) message(a.finished ? 'All tokens home!' : 'Token home! Roll again', 1100);
    }
  } else if (a.k === 'forfeit') {
    toast(`${G.names[a.c] || COLOR_NAMES[a.c]} left the game`);
  }
}

function rollDice(c, v, sp) {
  const d = panelDice(c);
  if (!d) return wait(300);
  d.classList.add('rolling');
  d.classList.remove('me');
  const end = performance.now() + 520 * sp;
  return new Promise((r) => {
    const tick = () => {
      if (performance.now() >= end) {
        d.classList.remove('rolling');
        d.dataset.v = v;
        return r();
      }
      d.dataset.v = 1 + Math.floor(Math.random() * 6);
      setTimeout(tick, 70);
    };
    tick();
  });
}

/** Called whenever the animations have caught up with the game. */
function idle() {
  const s = G.s;
  if (!s) return;
  updatePanels();
  const key = `${s.turn}:${s.phase}:${s.n}`;
  if (key !== G.turnKey) {
    G.turnKey = key;
    G.turnAt = performance.now();
  }
  if (s.phase === 'over') return finish();
  const mine = s.turn === G.me && !G.bots.has(G.me);
  view.hint = [];
  if (mine && s.phase === 'roll') {
    if (G.lastNotified !== s.n) {
      G.lastNotified = s.n;
      sfx.turn();
      buzz(30);
    }
  }
  if (mine && s.phase === 'move' && G.acted !== s.n) {
    const moves = legalMoves(s);
    view.hint = moves;
    if (!moves.some((m) => m.k === view.sel)) view.sel = moves[0]?.k ?? -1;
    // only one real choice (or every token would land the same way): move it for the player
    const same = moves.every((m) => m.from === moves[0].from && m.to === moves[0].to);
    if (save.settings.auto && moves.length && same)
      setTimeout(() => G && G.s === s && doMove(moves[0].k), 380);
  }
}

function canAct(phase) {
  const s = G?.s;
  return (
    s &&
    !G.busy &&
    !G.queue.length &&
    s.turn === G.me &&
    s.phase === phase &&
    G.acted !== s.n &&
    cur === 'game' &&
    $('pause').hidden &&
    $('over').hidden
  );
}
function doRoll() {
  if (!canAct('roll')) return;
  G.acted = G.s.n;
  panelDice(G.me)?.classList.remove('me');
  if (G.mode === 'solo') G.driver.roll(G.me);
  else net.send({ t: 'roll' });
}
function doMove(k) {
  if (!canAct('move') || !view.hint.some((m) => m.k === k)) return;
  G.acted = G.s.n;
  view.hint = [];
  if (G.mode === 'solo') G.driver.move(G.me, k);
  else net.send({ t: 'move', k });
}

function message(t, ms = 1200) {
  const el = $('msg');
  el.textContent = t;
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(message.t);
  message.t = setTimeout(() => (el.hidden = true), ms);
}

/* ================= player panels ================= */
const corner = (c) => (c - G.eye + 4) % 4; // 0 bottom-left, 1 top-left, 2 top-right, 3 bottom-right
function buildPanels() {
  const s = G.s,
    box = $('panels'),
    th = theme(save.equip.board);
  box.innerHTML = '';
  for (const c of [...s.seats, ...(s.forfeits || [])].sort()) {
    const q = corner(c);
    const el = document.createElement('div');
    el.className = 'pp' + (q >= 2 ? ' right' : '');
    el.dataset.c = c;
    el.dataset.q = q;
    el.style.setProperty('--pc', th.colors[c]);
    el.innerHTML = `<div class="ring"></div><canvas width="84" height="84"></canvas><div class="pn"><b>${esc(G.names[c] || COLOR_NAMES[c])}</b><small></small></div><div class="dslot"><div class="dice d-${esc(G.looks[c].dice || 'white')}" data-v="0">${'<span></span>'.repeat(9)}</div></div><div class="emo"></div>`;
    const cv = el.querySelector('canvas').getContext('2d');
    drawToken(cv, G.looks[c].token, th.colors[c], 42, 40, 26, 0);
    el.querySelector('.dice').addEventListener('click', () => c === G.me && doRoll());
    box.appendChild(el);
  }
}
const panel = (c) => $('panels').querySelector(`.pp[data-c="${c}"]`);
const panelDice = (c) => panel(c)?.querySelector('.dice');

function updatePanels() {
  const s = view.view;
  if (!s || !G) return;
  for (const el of $('panels').children) {
    const c = +el.dataset.c;
    const turn = s.turn === c && s.phase !== 'over';
    el.classList.toggle('turn', turn);
    const left = (s.forfeits || []).includes(c);
    const place = s.ranks.indexOf(c);
    el.classList.toggle('out', left);
    let sub = '';
    if (left) sub = 'Left the game';
    else if (place >= 0) sub = `Finished ${MEDALS[place]}`;
    else if (G.offline?.has(c)) sub = 'Reconnecting…';
    else if (turn) sub = c === G.me ? (s.phase === 'roll' ? 'Your turn!' : 'Pick a token') : 'Playing…';
    else if (G.bots.has(c)) sub = 'Bot';
    else if (c === G.me) sub = 'You';
    const home = s.tokens[c] ? s.tokens[c].filter((p) => p === HOME).length : 0;
    if (!left && place < 0 && home) sub += ` · ${home} home`;
    el.querySelector('small').textContent = sub;
    const d = el.querySelector('.dice');
    el.querySelector('.dslot').hidden = !turn;
    if (!d.classList.contains('rolling')) {
      d.dataset.v = turn && s.phase !== 'roll' ? s.dice || 0 : 0;
      d.classList.toggle(
        'me',
        turn && c === G.me && s.phase === 'roll' && !G.busy && G.s.phase === 'roll' && G.s.turn === c,
      );
    }
  }
  $('barTxt').textContent =
    G.mode === 'online'
      ? G.spec
        ? `👁 Watching · Room ${G.code}`
        : `Room ${G.code} · ${MODES[G.s.mode].name}${G.watching ? ` · 👁 ${G.watching}` : ''}`
      : `${MODES[G.s.mode].name} · ${G.level} bots`;
}

/* ================= layout ================= */
function layout() {
  if (cur !== 'game' || !G) return;
  const W = innerWidth,
    H = innerHeight;
  const cs = getComputedStyle(document.documentElement);
  const st = parseFloat(cs.getPropertyValue('--st')) || 0;
  const sb = parseFloat(cs.getPropertyValue('--sb')) || 0;
  const sl = parseFloat(cs.getPropertyValue('--sl')) || 0;
  const sr = parseFloat(cs.getPropertyValue('--sr')) || 0;
  const top = 60 + st,
    bot = 10 + sb,
    left = 10 + sl,
    right = 10 + sr;
  const aw = W - left - right,
    ah = H - top - bot;
  const portrait = ah > aw * 1.15 || aw < 620;
  let B, bx, by, PH;
  const pos = {};
  // tall panels put the dice on its own row under the name; phones in portrait usually have room
  const tall = !portrait || ah - 2 * (130 + 10) >= Math.min(aw, 560);
  if (portrait) {
    PH = tall ? 130 : 68;
    const gap = 10;
    B = Math.floor(Math.min(aw, ah - 2 * (PH + gap)));
    bx = left + (aw - B) / 2;
    by = top + (ah - B) / 2;
    const pw = Math.min(B / 2 - 5, 230);
    pos[1] = [bx, by - PH - gap, pw];
    pos[2] = [bx + B - pw, by - PH - gap, pw];
    pos[0] = [bx, by + B + gap, pw];
    pos[3] = [bx + B - pw, by + B + gap, pw];
  } else {
    const PW = Math.min(210, Math.max(150, (aw - ah) / 2 - 16)),
      gap = 14;
    B = Math.floor(Math.min(ah, aw - 2 * (PW + gap)));
    bx = left + (aw - B) / 2;
    by = top + (ah - B) / 2;
    pos[1] = [bx - PW - gap, by, PW];
    pos[0] = [bx - PW - gap, by + B - 70, PW];
    pos[2] = [bx + B + gap, by, PW];
    pos[3] = [bx + B + gap, by + B - 70, PW];
  }
  B = Math.max(220, B);
  view.resize(B);
  Object.assign($('board').style, { left: bx + 'px', top: by + 'px' });
  // Panels grow when it's that player's turn (the dice appears), so the ones under or beside the
  // bottom of the board are pinned by their bottom edge and grow upward.
  for (const el of $('panels').children) {
    const q = +el.dataset.q,
      [x, y, w] = pos[q];
    const pinBottom = portrait ? q === 1 || q === 2 : q === 0 || q === 3;
    const yEdge = pinBottom ? y + (portrait ? PH : 70) : y;
    el.classList.toggle('tall', tall);
    Object.assign(el.style, {
      left: x + 'px',
      width: w + 'px',
      top: pinBottom ? 'auto' : yEdge + 'px',
      bottom: pinBottom ? H - yEdge + 'px' : 'auto',
    });
  }
  $('msg').style.top = by + B / 2 + 'px';
}
addEventListener('resize', layout);
window.screen.orientation?.addEventListener?.('change', () => setTimeout(layout, 120));

/* ================= input ================= */
$('board').addEventListener('pointerdown', (e) => {
  if (!G) return;
  const r = $('board').getBoundingClientRect();
  const k = view.hit(e.clientX - r.left, e.clientY - r.top);
  if (k >= 0) doMove(k);
  else if (canAct('roll')) doRoll();
});
function cycle(dir) {
  if (!view.hint.length) return;
  const ks = view.hint.map((m) => m.k);
  const i = ks.indexOf(view.sel);
  view.sel = ks[(i + dir + ks.length) % ks.length];
  sfx.click();
}
function act() {
  if (canAct('roll')) doRoll();
  else if (canAct('move')) doMove(view.sel);
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (cur === 'game' && $('pause').hidden && $('over').hidden) {
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!e.repeat) act(); // holding the key must not play the whole turn by itself
      e.preventDefault();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') cycle(-1);
    else if (e.code === 'ArrowRight' || e.code === 'ArrowDown') cycle(1);
    else if (/^Digit[1-4]$/.test(e.code)) doMove(+e.code.slice(5) - 1);
    else if (e.code === 'Escape' || e.code === 'KeyP') openPause();
    return;
  }
  if (e.code === 'Escape') padBack();
  else if (e.code.startsWith('Arrow') && document.activeElement?.tagName === 'BUTTON') {
    navFocus(e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1);
    e.preventDefault();
  }
});

/* controller */
let padPrev = null, // null until the pad is first seen: buttons already held then are not presses
  padRep = 0;
function focusables() {
  const root = [...document.querySelectorAll('.overlay')].find((o) => !o.hidden) || $(cur);
  return [...root.querySelectorAll('button, input, a')].filter((b) => !b.disabled && b.offsetParent !== null);
}
function navFocus(d) {
  const f = focusables();
  if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  f[(i + d + f.length) % f.length].focus();
}
function padBack() {
  if (!$('pause').hidden) return closePause();
  const back = $(cur)?.querySelector('.back');
  if (back) back.click();
}
function pollPad(dt) {
  const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
  if (!gp) return;
  const b = gp.buttons.map((x) => x.pressed || x.value > 0.5);
  if (!padPrev) padPrev = b;
  const ax = gp.axes[0] || 0,
    ay = gp.axes[1] || 0;
  const dir =
    b[12] || ay < -0.6 ? -1 : b[13] || ay > 0.6 ? 1 : b[14] || ax < -0.6 ? -1 : b[15] || ax > 0.6 ? 1 : 0;
  const pressed = (i) => b[i] && !padPrev[i];
  const inGame = cur === 'game' && $('pause').hidden && $('over').hidden;
  padRep -= dt;
  if (dir && padRep <= 0) {
    padRep = padRep < -1 ? 0.35 : 0.18;
    if (inGame) cycle(dir);
    else navFocus(dir);
  }
  if (!dir) padRep = -2;
  if (pressed(4)) cycle(-1);
  if (pressed(5)) cycle(1);
  if (pressed(0)) {
    if (inGame) act();
    else if (document.activeElement && document.activeElement !== document.body)
      document.activeElement.click();
    else {
      // nothing picked yet: highlight the first button rather than press something unseen (like "All games")
      const f = focusables();
      (f.find((x) => x.tagName === 'BUTTON') || f[0])?.focus();
    }
  }
  if (pressed(1)) padBack();
  if (pressed(9)) {
    if (inGame) openPause();
    else if (!$('pause').hidden) closePause();
  }
  padPrev = b;
}
addEventListener('gamepadconnected', () => toast('Controller connected: A to roll, D-pad to pick a token'));

/* ================= menu (pause) ================= */
$('menuBtn').onclick = openPause;
function openPause() {
  if (!G) return;
  $('pauseNote').textContent = G.spec
    ? "You're watching this game. Leaving takes you out of the room."
    : G.mode === 'online'
      ? 'The game keeps going for the others while this menu is open.'
      : '';
  $('pause').hidden = false;
  if (G.mode === 'solo') G.driver.stop();
  $('resume').focus();
}
function closePause() {
  $('pause').hidden = true;
  if (!G) return;
  if (G.mode === 'solo' && G.s.phase !== 'over') G.driver.next(0);
  idle();
}
$('resume').onclick = closePause;
$('pSettings').onclick = () => {
  $('pause').hidden = true;
  backTo = 'game';
  show('settings');
};
$('quit').onclick = () => {
  $('pause').hidden = true;
  leaveGame();
};
function leaveGame() {
  if (G?.mode === 'online') net.leave();
  if (G?.driver) G.driver.stop();
  G = null;
  show('home');
}

/* emotes */
$('emoBar').innerHTML = EMOTES.map((e) => `<button>${e}</button>`).join('');
$('emoBtn').onclick = () => ($('emoBar').hidden = !$('emoBar').hidden);
$('emoBar').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $('emoBar').hidden = true;
  if (G?.mode === 'online') net.send({ t: 'emote', e: b.textContent });
  else showEmote(G.me, b.textContent);
});
function showEmote(c, e) {
  const el = panel(c)?.querySelector('.emo');
  if (!el) return;
  el.textContent = e;
  el.classList.add('show');
  clearTimeout(el.t);
  el.t = setTimeout(() => el.classList.remove('show'), 2400);
}
/** The spectator icon: an eye on a soft disc (emoji eyes are too faint on some phones). */
function drawEye(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  const w = r * 0.78,
    h = r * 0.48;
  ctx.beginPath(); // almond-shaped eye
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x, y - h * 2, x + w, y);
  ctx.quadraticCurveTo(x, y + h * 2, x - w, y);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.fillStyle = '#3d8bff';
  ctx.beginPath();
  ctx.arc(x, y, h * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10203a';
  ctx.beginPath();
  ctx.arc(x, y, h * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x - h * 0.3, y - h * 0.3, h * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
function spectatorEmote(name, e) {
  const el = document.createElement('div');
  el.className = 'specEmo';
  el.innerHTML = `<span>${esc(e)}</span><small>${esc(name || 'Spectator')}</small>`;
  el.style.left = 12 + Math.random() * 60 + '%';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
function botReact(a) {
  if (Math.random() < 0.6 && G.bots.has(a.c))
    setTimeout(() => showEmote(a.c, pickR(['😎', '😂', '🔥'])), 400);
  for (const x of a.caps)
    if (G.bots.has(x.c) && Math.random() < 0.6) setTimeout(() => showEmote(x.c, pickR(['😭', '😡'])), 700);
}

/* ================= results and coins ================= */
function finish() {
  if (!$('over').hidden || G.shownOver === G.s.n) return;
  G.shownOver = G.s.n;
  const s = G.s,
    order = results(s);
  const place = order.indexOf(G.me);
  const left = (s.forfeits || []).includes(G.me);
  $('overTitle').textContent = G.spec
    ? `${G.names[order[0]] || COLOR_NAMES[order[0]]} wins! 🏆`
    : place === 0
      ? 'You win! 🏆'
      : left
        ? 'You left the game'
        : `You came ${['1st', '2nd', '3rd', '4th'][place]}`;
  const th = theme(save.equip.board);
  $('ranks').innerHTML = order
    .map(
      (c, i) =>
        `<li class="${c === G.me ? 'me' : ''}"><span class="medal${i > 2 ? ' txt' : ''}">${MEDALS[i]}</span><canvas width="64" height="64" data-c="${c}"></canvas><b>${esc(G.names[c] || COLOR_NAMES[c])}${c === G.me && G.names[c] !== 'You' ? ' (you)' : ''}</b><small>${(s.forfeits || []).includes(c) ? 'left' : s.caps[c] + (s.caps[c] === 1 ? ' capture' : ' captures')}</small></li>`,
    )
    .join('');
  for (const cv of $('ranks').querySelectorAll('canvas'))
    drawToken(cv.getContext('2d'), G.looks[+cv.dataset.c].token, th.colors[+cv.dataset.c], 32, 30, 20);
  const r =
    left || G.spec
      ? null // spectators and players who left earn nothing
      : reward({
          id: s.id,
          place,
          players: G.players,
          caps: s.caps[G.me],
          online: G.mode === 'online',
          level: G.level,
          mode: s.mode,
        });
  if (r) {
    $('earn').hidden = false;
    $('earn').innerHTML =
      r.lines
        .map(
          ([t, n]) => `<div class="line"><span>${esc(t)}</span><span>${n >= 0 ? '+' : ''}${n}</span></div>`,
        )
        .join('') +
      `<div class="tot"><span>Coins earned</span><span><i class="coin"></i><b id="earnN">0</b></span></div>`;
    countUp($('earnN'), r.total);
  } else $('earn').hidden = true;
  setCoins();
  $('again').textContent = G.mode === 'online' ? 'Back to room' : 'Play again';
  $('over').hidden = false;
  if (place === 0) {
    sfx.win();
    confetti();
  }
  $('again').focus();
}
function countUp(el, n) {
  const t0 = performance.now(),
    dur = 900;
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    el.textContent = Math.round(n * k);
    if (Math.floor(k * 8) !== countUp.last) {
      countUp.last = Math.floor(k * 8);
      sfx.coin();
    }
    if (k < 1) requestAnimationFrame(step);
  };
  step();
  const r = el.getBoundingClientRect();
  coinBurst(r.left + 20, r.top, 12);
}
$('again').onclick = () => {
  $('over').hidden = true;
  if (G?.mode === 'online') {
    G = null;
    show('online');
    renderRoom();
  } else startSolo();
};
$('toHome').onclick = () => {
  $('over').hidden = true;
  leaveGame();
};

/* ================= online ================= */
const room = { code: '', people: [], opts: {}, playing: false, joined: false };
const net = new Net({
  msg: onNet,
  status(st, text) {
    $('conn').hidden = st !== 'reconnecting' || cur !== 'game';
    if (st === 'reconnecting' && cur === 'online') note('Connection lost. Reconnecting…');
    if (st === 'online') note('');
    if (st === 'closed' && text) {
      toast(text, 4000);
      if (cur === 'game') leaveGame();
    }
  },
});
function note(t) {
  $('onNote').textContent = t;
  $('onNote').hidden = !t;
}
function myHello() {
  return {
    name: save.name || 'Player',
    watch: !!room.wantWatch,
    look: { token: save.equip.token, dice: save.equip.dice, trail: save.equip.trail },
  };
}
function openOnline(code) {
  show('online');
  if (room.joined) return renderRoom();
  $('joinBox').hidden = false;
  $('roomBox').hidden = true;
  $('onName').value = save.name;
  note('');
  if (code) $('code').value = code;
}
function joinRoom(code) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) return note('Room codes have 4 to 8 letters.');
  room.code = code;
  room.joined = true;
  note('Connecting…');
  net.connect(code, myHello());
  history.replaceState(null, '', location.pathname + '?room=' + code);
}
$('create').onclick = () => {
  room.wantWatch = false;
  joinRoom(newCode());
};
$('join').onclick = () => {
  room.wantWatch = false;
  joinRoom($('code').value);
};
$('watchJoin').onclick = () => {
  room.wantWatch = true;
  joinRoom($('code').value);
};
$('roleBtn').onclick = () => {
  const me = room.people.find((p) => p.pid === pid);
  if (!me) return;
  room.wantWatch = !me.watch;
  net.hello.watch = room.wantWatch; // so a reconnect keeps the choice
  net.send({ t: 'role', watch: room.wantWatch });
  sfx.click();
};
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && joinRoom($('code').value));
$('onBack').onclick = () => {
  if (room.joined) {
    net.leave();
    room.joined = false;
    history.replaceState(null, '', location.pathname);
  }
  show('home');
};
$('share').onclick = async () => {
  const url = location.origin + location.pathname + '?room=' + room.code;
  const text = `Play Ludo with me! Room ${room.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Ludo', text, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Invite link copied');
    }
  } catch {}
};
$('startOnline').onclick = () => net.send({ t: 'start' });

function onNet(m) {
  if (m.t === 'room') {
    Object.assign(room, {
      people: m.people,
      opts: m.opts,
      playing: m.playing,
      bots: m.bots,
      maxWatchers: m.maxWatchers,
    });
    if (G?.mode === 'online' && !m.playing && G.srvPhase && G.srvPhase !== 'over') {
      // the room has no game any more (the server restarted mid-game): back to the room screen
      // instead of waiting forever on a turn nobody will play
      $('pause').hidden = $('over').hidden = true;
      G = null;
      show('online');
      renderRoom();
      toast('The game was reset. Start a new one.', 3500);
    } else if (G?.mode === 'online') {
      G.offline = new Set(m.people.filter((p) => p.gone && p.color !== null).map((p) => p.color));
      G.isHost = m.people.find((p) => p.pid === pid)?.host;
      G.watching = m.people.filter((p) => p.watch && !p.gone).length;
      updatePanels();
    }
    if (cur === 'online') renderRoom();
  } else if (m.t === 'game') {
    if (!G || G.mode !== 'online' || G.s?.id !== m.s.id) startOnline(m.s);
    else receive(m.s, m.a);
    if (G) G.srvPhase = m.s.phase; // the server's latest, ahead of the animations
  } else if (m.t === 'emote') {
    if (G?.mode !== 'online' && cur !== 'online') return;
    if (m.color !== null && G?.mode === 'online') showEmote(m.color, m.e);
    else spectatorEmote(m.name, m.e); // from someone watching (or anyone, in the room screen)
  } else if (m.t === 'err') {
    note(m.m);
    if (m.fatal) room.joined = false;
    toast(m.m, 3500);
  }
}

function startOnline(s) {
  newSession('online');
  G.code = room.code;
  const me = room.people.find((p) => p.pid === pid);
  const seat = me && !me.watch && me.color !== null && s.seats.concat(s.forfeits || []).includes(me.color);
  G.spec = !seat; // watching: no colour of your own, the board is seen from the first player's side
  G.me = seat ? me.color : -1;
  G.eye = seat ? me.color : s.seats[0];
  G.watching = room.people.filter((p) => p.watch && !p.gone).length;
  G.isHost = me?.host;
  G.level = room.opts.level;
  const botNames = BOT_NAMES.slice();
  for (const c of [0, 1, 2, 3]) {
    const p = room.people.find((x) => x.color === c && !x.watch);
    if (p) {
      G.names[c] = p.name;
      G.looks[c] = { ...p.look };
    } else {
      G.names[c] = `${botNames[(c + s.id.charCodeAt(0)) % botNames.length]} (bot)`;
      G.looks[c] = { token: 'classic', dice: 'white', trail: 'none' };
      if (s.seats.includes(c)) G.bots.add(c);
    }
  }
  G.offline = new Set();
  begin(s);
}

function renderRoom() {
  $('joinBox').hidden = true;
  $('roomBox').hidden = false;
  $('roomCode').textContent = room.code;
  const me = room.people.find((p) => p.pid === pid);
  const host = !!me?.host;
  const th = theme(save.equip.board);
  const seats = room.opts.players || 4;
  const players = room.people.filter((p) => !p.watch);
  const watchers = room.people.filter((p) => p.watch);
  const row = (p, i, list) =>
    `<li><canvas width="72" height="72" data-list="${list}" data-i="${i}"></canvas><b>${esc(p.name)}${p.pid === pid ? ' (you)' : ''}</b>${p.host ? '<small>host</small>' : ''}${p.gone ? '<small>offline</small>' : ''}</li>`;
  let html = players.map((p, i) => row(p, i, 'p')).join('');
  for (let i = players.length; i < Math.max(seats, players.length); i++)
    html += `<li class="empty">${room.opts.bots ? 'Bot will play this seat' : 'Empty seat'}</li>`;
  $('people').innerHTML = html;
  $('pCount').textContent = `${players.length}/${seats}`;
  $('watchers').innerHTML =
    watchers.map((p, i) => row(p, i, 'w')).join('') ||
    '<li class="empty">Nobody yet. Friends who join when the seats are full can watch here.</li>';
  $('wCount').textContent = `${watchers.length}/${room.maxWatchers || 6}`;
  const colors = seatsFor(Math.max(seats, players.length, 2));
  for (const cv of $('roomBox').querySelectorAll('canvas')) {
    const list = cv.dataset.list === 'p' ? players : watchers;
    const p = list[+cv.dataset.i];
    const color = cv.dataset.list === 'p' ? (colors[+cv.dataset.i] ?? 0) : null;
    const ctx = cv.getContext('2d');
    if (color === null) drawEye(ctx, 36, 36, 28);
    else drawToken(ctx, p.look.token, th.colors[color], 36, 34, 22);
  }
  // play / watch switch (between games)
  const rb = $('roleBtn');
  rb.hidden = !me || room.playing;
  if (me) {
    const seatFree = players.length < seats;
    rb.textContent = me.watch
      ? seatFree
        ? '🎲 Take a seat and play'
        : 'All seats are taken'
      : '👁 Just watch instead';
    rb.disabled = me.watch && !seatFree;
  }
  $('hostOpts').hidden = !host;
  $('startOnline').hidden = !host;
  $('waitHost').hidden = host;
  $('waitHost').textContent = room.playing
    ? 'A game is running in this room…'
    : me?.watch
      ? "You're watching. The game shows here live when the host starts it."
      : 'Waiting for the host to start the game…';
  $('startOnline').disabled = room.playing || !players.length;
  // seats can't go below the number of people who want to play
  for (const b of $('hostOpts').querySelectorAll('[data-ropt=players] button'))
    b.disabled = +b.dataset.v < players.length;
  segs($('hostOpts'), 'data-ropt', { ...room.opts, bots: room.opts.bots ? 1 : 0 }, (k, v) => {
    const o = { t: 'opts' };
    o[k] = k === 'players' ? +v : k === 'bots' ? v === '1' : v;
    net.send(o);
  });
}

/* ================= shop ================= */
let shopTab = 'token';
const previews = [];
function renderShop() {
  setCoins();
  $('shopTabs').innerHTML = Object.entries(KINDS)
    .map(([k, n]) => `<button data-k="${k}" aria-selected="${k === shopTab}">${n}</button>`)
    .join('');
  for (const b of $('shopTabs').children)
    b.onclick = () => {
      shopTab = b.dataset.k;
      sfx.click();
      renderShop();
    };
  previews.length = 0;
  $('shopGrid').innerHTML = SHOP[shopTab]
    .map((it) => {
      const own = owns(shopTab, it.id),
        on = save.equip[shopTab] === it.id;
      const btn = on
        ? '<button disabled>Equipped</button>'
        : own
          ? `<button data-use="${it.id}">Use</button>`
          : `<button class="buy ${save.coins < it.price ? 'poor' : ''}" data-buy="${it.id}"><i class="coin"></i>${it.price}</button>`;
      const pv =
        shopTab === 'dice'
          ? `<div class="dice d-${it.id}" data-v="5">${'<span></span>'.repeat(9)}</div>`
          : `<canvas width="240" height="180" data-id="${it.id}"></canvas>`;
      return `<div class="item ${on ? 'on' : ''}"><div class="pv">${pv}</div><b>${esc(it.name)}</b>${btn}</div>`;
    })
    .join('');
  for (const cv of $('shopGrid').querySelectorAll('canvas'))
    previews.push({ cv, id: cv.dataset.id, parts: [] });
  for (const b of $('shopGrid').querySelectorAll('[data-use]'))
    b.onclick = () => {
      equip(shopTab, b.dataset.use);
      sfx.click();
      renderShop();
      show('shop');
    };
  for (const b of $('shopGrid').querySelectorAll('[data-buy]'))
    b.onclick = () => {
      const it = item(shopTab, b.dataset.buy);
      if (buy(shopTab, it)) {
        sfx.coin();
        const r = b.getBoundingClientRect();
        coinBurst(r.left + r.width / 2, r.top, 16);
        toast(`${it.name} unlocked and equipped!`);
        renderShop();
        show('shop');
      } else {
        b.classList.remove('shake');
        void b.offsetWidth;
        b.classList.add('shake');
        toast(`You need ${it.price - save.coins} more coins. Win games to earn them!`);
      }
    };
}
const boardThumbs = {};
function boardThumb(id) {
  if (boardThumbs[id]) return boardThumbs[id];
  const bv = new BoardView(document.createElement('canvas'));
  bv.setTheme(id);
  bv.size = 160;
  bv.dpr = 1;
  bv.drawBoard();
  return (boardThumbs[id] = bv.boardImg);
}
function drawPreviews(t, dt) {
  const th = theme(save.equip.board);
  for (const p of previews) {
    const c = p.cv.getContext('2d');
    c.clearRect(0, 0, 240, 180);
    if (shopTab === 'token') {
      [
        [72, 52],
        [168, 52],
        [72, 130],
        [168, 130],
      ].forEach(([x, y], i) => drawToken(c, p.id, th.colors[i], x, y, 34, t + i));
    } else if (shopTab === 'board') {
      c.drawImage(boardThumb(p.id), 40, 10, 160, 160);
    } else if (shopTab === 'trail') {
      const x = 120 + Math.sin(t * 2) * 70,
        y = 100 + Math.cos(t * 4) * 18;
      spawnTrail(p.parts, p.id, x, y + 10, 26);
      drawTrail(c, p.parts, dt);
      drawToken(c, save.equip.token, th.colors[0], x, y, 32, t);
    }
  }
}

/* ================= settings ================= */
function renderSettings() {
  for (const el of document.querySelectorAll('[data-set]')) {
    el.checked = !!save.settings[el.dataset.set];
    el.onchange = () => {
      save.settings[el.dataset.set] = el.checked;
      persist();
      if (G?.driver) G.driver.o.speed = save.settings.fast ? 0.6 : 1;
      sfx.click();
    };
  }
}

/* ================= confetti and coins ================= */
const fx = $('fx'),
  fctx = fx.getContext('2d');
const bits = [];
function fxSize() {
  const d = Math.min(devicePixelRatio || 1, 2);
  fx.width = innerWidth * d;
  fx.height = innerHeight * d;
  fctx.setTransform(d, 0, 0, d, 0, 0);
}
fxSize();
addEventListener('resize', fxSize);
function confetti() {
  const cols = theme(save.equip.board).colors;
  for (let i = 0; i < 140; i++)
    bits.push({
      x: Math.random() * innerWidth,
      y: -20 - Math.random() * innerHeight * 0.5,
      vx: (Math.random() - 0.5) * 120,
      vy: 120 + Math.random() * 200,
      r: Math.random() * 6,
      s: 5 + Math.random() * 6,
      c: pickR(cols),
      life: 4,
    });
}
function coinBurst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2,
      v = 150 + Math.random() * 220;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, r: 0, s: 9, coin: true, life: 1.2 });
  }
}
function drawFx(dt) {
  fctx.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.life -= dt;
    if (b.life <= 0 || b.y > innerHeight + 30) {
      bits.splice(i, 1);
      continue;
    }
    b.vy += (b.coin ? 900 : 60) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.r += dt * 6;
    fctx.save();
    fctx.translate(b.x, b.y);
    if (b.coin) {
      fctx.scale(Math.abs(Math.cos(b.r)), 1);
      fctx.fillStyle = '#ffd23a';
      fctx.beginPath();
      fctx.arc(0, 0, b.s, 0, Math.PI * 2);
      fctx.fill();
      fctx.strokeStyle = '#c98a05';
      fctx.lineWidth = 2;
      fctx.stroke();
    } else {
      fctx.rotate(b.r);
      fctx.fillStyle = b.c;
      fctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
    }
    fctx.restore();
  }
}

/* ================= frame loop ================= */
let last = performance.now(),
  fxDirty = false;
function frame(now) {
  requestAnimationFrame(frame); // first, so one bad frame can never stop the loop
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  pollPad(dt);
  if (cur === 'game' && G) {
    view.draw(now, dt);
    if (G.mode === 'online' && G.s && G.s.phase !== 'over') {
      const el = panel(G.s.turn);
      const left = 1 - Math.min(1, (now - G.turnAt) / TURN_MS);
      for (const p of $('panels').children) p.style.setProperty('--t', p === el ? left.toFixed(3) : 0);
    }
  } else if (cur === 'home') drawHomeToks(t);
  else if (cur === 'shop') drawPreviews(t, dt);
  if (bits.length || fxDirty) {
    drawFx(dt); // one extra pass after the last bit clears the canvas
    fxDirty = bits.length > 0;
  }
}
requestAnimationFrame(frame);

/* ================= start ================= */
document.body.style.setProperty('--bg1', THEMES[save.equip.board]?.page[0] || '#0b3b66');
const invite = new URLSearchParams(location.search).get('room');
if (invite) {
  // an invite link opens straight on the join screen (the daily bonus waits for the home screen)
  openOnline(invite.toUpperCase());
  note(`You're invited to room ${invite.toUpperCase()}! Type your name, then tap Join.`);
  $('onName').focus();
} else show('home');

// Local testing hook: add ?debug on localhost to reach the game from the browser console.
if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && /debug/.test(location.search))
  window.LUDO = {
    get G() {
      return G;
    },
    view,
    save,
    room,
    net,
    startSolo,
    soloOpts,
    doRoll,
    doMove,
    show,
  };
