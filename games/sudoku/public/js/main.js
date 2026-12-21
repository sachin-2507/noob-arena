// Sudoku app: screens, the board, input (touch, mouse, keyboard, controller), timer, stats.
import { generate, PEERS, ROW, COL, BOX, UNITS, LEVELS, rng, seedFrom, conflicts } from './engine.js';
import { save, persist, resetStats, today, dailyStreak } from './store.js';
import { sfx, buzz } from './sound.js';
import { confetti } from './fx.js';
import { startPad, moveFocus, setFocus } from './pad.js';

const $ = (id) => document.getElementById(id);
const MAX_MISTAKES = 3;
const DAILY_LEVELS = ['hard', 'easy', 'medium', 'medium', 'hard', 'medium', 'expert']; // Sun..Sat

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

const fmt = (ms) => {
  const s = Math.floor(ms / 1000),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* ================= theme ================= */
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = save.settings.theme;
  const dark = t === 'dark' || (t === 'auto' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#111725' : '#f3efe6';
}
darkQuery.addEventListener?.('change', applyTheme);
applyTheme();

/* ================= screens ================= */
let cur = 'home',
  settingsBack = 'home';
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  cur = id;
  if (id === 'home') renderHome();
  if (id === 'stats') renderStats();
  if (id === 'settings') renderSettings();
  if (id === 'game') {
    layout();
    render();
  }
  tickClock();
}
function overlay(id, on = true) {
  $(id).hidden = !on;
  if (on) {
    const first = $(id).querySelector('button');
    if (padUsed && first) setFocus(first);
  } else if (
    // closing the level picker after running out of mistakes goes back to "out of mistakes", not to the board
    id === 'levels' &&
    cur === 'game' &&
    game &&
    !game.over &&
    save.settings.limit &&
    save.settings.check &&
    game.mist >= MAX_MISTAKES
  )
    overlay('lost');
}
const topOverlay = () => [...document.querySelectorAll('.overlay')].find((o) => !o.hidden);
function toast(t, ms = 2200) {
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

/* ================= home ================= */
const LOGO = [5, 0, 3, 0, 7, 0, 9, 1, 0];
function renderHome() {
  const g = save.cur;
  $('hContinue').hidden = !g || g.over;
  if (g && !g.over) $('contInfo').textContent = `${cap(g.level)} · ${fmt(g.time)}`;
  const d = today(),
    done = save.dailyDone[d],
    lvl = DAILY_LEVELS[new Date().getDay()];
  const streak = dailyStreak();
  $('dailyInfo').textContent = done
    ? `Solved in ${fmt(done)} ✓${streak > 1 ? ` · ${streak}-day streak 🔥` : ''}`
    : save.daily && save.daily.date === d
      ? `${cap(lvl)} · in progress, ${fmt(save.daily.time)}`
      : `Today: ${cap(lvl)}${streak ? ` · ${streak}-day streak 🔥` : ''}`;
}
(function logo() {
  const el = $('logoGrid');
  el.innerHTML = LOGO.map((d) => `<span class="${d ? 'g' : ''}">${d || ''}</span>`).join('');
  const spans = [...el.children];
  let k = 0;
  setInterval(() => {
    if (cur !== 'home' || document.hidden) return;
    const empties = spans.filter((_, i) => !LOGO[i]);
    const s = empties[k++ % empties.length];
    const used = new Set(spans.map((x) => +x.textContent).filter(Boolean));
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !used.has(d) || +s.textContent === d);
    s.textContent = free[Math.floor(Math.random() * free.length)];
    s.classList.add('pop');
    setTimeout(() => s.classList.remove('pop'), 300);
  }, 900);
})();

$('hContinue').onclick = () => {
  game = save.cur;
  startPlaying();
};
$('hNew').onclick = () => openLevels();
$('hDaily').onclick = () => startDaily();
$('hStats').onclick = () => show('stats');
$('hSet').onclick = () => {
  settingsBack = 'home';
  show('settings');
};
function openLevels() {
  $('levelWarn').hidden = !(save.cur && !save.cur.over && save.cur.mist + save.cur.hist.length > 0);
  overlay('levels');
}
for (const b of document.querySelectorAll('[data-level]'))
  b.onclick = () => {
    newGame(b.dataset.level);
    overlay('levels', false);
  };
for (const b of document.querySelectorAll('.overlay .close'))
  b.onclick = () => overlay(b.closest('.overlay').id, false);

/* ================= games ================= */
let game = null; // the game on screen (same object as save.cur or save.daily)
let sel = 40,
  notesMode = false,
  padDigit = 1,
  paused = false;

function makeGame(level, daily = null) {
  const r = daily ? rng(seedFrom('noob-arena-sudoku-' + daily)) : Math.random;
  const p = generate(level, r);
  return {
    id: Math.random().toString(36).slice(2, 10),
    level,
    daily,
    puz: p.puzzle,
    sol: p.solution,
    val: p.puzzle.slice(),
    notes: new Array(81).fill(0),
    hinted: [],
    mist: 0,
    hints: 0,
    time: 0,
    hist: [],
    over: false,
    sel: 40,
  };
}
function abandonCurrent() {
  const g = save.cur;
  if (g && !g.over) save.stats[g.level].streak = 0; // giving up ends the win streak
}
function newGame(level) {
  abandonCurrent();
  game = save.cur = makeGame(level);
  save.stats[level].started++;
  persist();
  startPlaying();
}
function startDaily() {
  const d = today();
  if (save.dailyDone[d]) {
    toast(`Today's puzzle is solved. A new one comes at midnight!`);
    return;
  }
  if (!save.daily || save.daily.date !== d) {
    const g = makeGame(DAILY_LEVELS[new Date().getDay()], d);
    g.date = d;
    save.daily = g;
    persist();
  }
  game = save.daily;
  startPlaying();
}
function startPlaying() {
  sel = game.sel ?? 40;
  notesMode = false;
  paused = false;
  $('pausedCover').hidden = true;
  buildBoard();
  show('game');
  if (save.settings.limit && save.settings.check && game.mist >= MAX_MISTAKES) overlay('lost');
}

/* ================= board ================= */
const board = $('board');
let cells = [];
function buildBoard() {
  board.innerHTML = '';
  const boxes = [];
  for (let b = 0; b < 9; b++) {
    const el = document.createElement('div');
    el.className = 'box';
    board.appendChild(el);
    boxes.push(el);
  }
  cells = [];
  for (let i = 0; i < 81; i++) {
    const el = document.createElement('div');
    el.className = 'cell';
    el.setAttribute('role', 'gridcell');
    el.dataset.i = i;
    cells[i] = el;
  }
  // add cells in box order so each box's grid places them right
  for (let b = 0; b < 9; b++) for (const i of UNITS[18 + b]) boxes[b].appendChild(cells[i]);
  const pad = $('pad');
  pad.innerHTML = '';
  for (let d = 1; d <= 9; d++) {
    const k = document.createElement('button');
    k.className = 'key';
    k.dataset.d = d;
    k.innerHTML = `${d}<small></small>`;
    k.onclick = () => input(d);
    pad.appendChild(k);
  }
}
board.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.cell');
  if (!el || paused || game.over) return;
  select(+el.dataset.i);
  sfx.tap();
});

const isLocked = (i) => !!game.puz[i] || game.hinted.includes(i);
const isWrong = (i) => game.val[i] && game.val[i] !== game.sol[i];

function render(fresh = null) {
  if (!game || !cells.length) return;
  const s = save.settings;
  const g = game;
  const selVal = g.val[sel];
  const clash = conflicts(g.val);
  const highlightNote = s.same && selVal ? 1 << selVal : 0;
  for (let i = 0; i < 81; i++) {
    const el = cells[i],
      v = g.val[i];
    const cls = ['cell'];
    if (g.puz[i]) cls.push('g');
    if (g.hinted.includes(i)) cls.push('hinted');
    if (i === sel) cls.push('sel');
    else if (s.same && selVal && v === selVal) cls.push('same');
    else if (s.area && (ROW[i] === ROW[sel] || COL[i] === COL[sel] || BOX[i] === BOX[sel])) cls.push('area');
    if (v && ((s.check && isWrong(i)) || clash.has(i))) cls.push('bad');
    if (fresh?.put === i) cls.push('put');
    if (fresh?.shake === i) cls.push('shake');
    const want = cls.join(' ');
    if (el.className !== want) {
      el.className = want;
      if (fresh?.put === i || fresh?.shake === i) void el.offsetWidth; // restart the animation
    }
    // content: a number, or the notes grid
    const key = v ? 'v' + v : 'n' + g.notes[i] + ':' + (highlightNote & g.notes[i]);
    if (el.dataset.k !== key) {
      el.dataset.k = key;
      if (v) el.innerHTML = `<span class="v">${v}</span>`;
      else if (g.notes[i]) {
        let h = '<div class="notes">';
        for (let d = 1; d <= 9; d++)
          h += `<i class="${highlightNote & (1 << d) ? 'hl' : ''}">${g.notes[i] & (1 << d) ? d : ''}</i>`;
        el.innerHTML = h + '</div>';
      } else el.innerHTML = '';
    }
    el.setAttribute('aria-label', `Row ${ROW[i] + 1}, column ${COL[i] + 1}, ${v || 'empty'}`);
    el.setAttribute('aria-selected', String(i === sel));
  }
  // number pad: how many of each digit are still to place
  const counts = new Array(10).fill(0);
  for (let i = 0; i < 81; i++) if (g.val[i] && g.val[i] === g.sol[i]) counts[g.val[i]]++;
  for (const k of $('pad').children) {
    const d = +k.dataset.d,
      left = 9 - counts[d];
    k.classList.toggle('done', s.hideDone && left === 0);
    k.querySelector('small').textContent = left > 0 ? left : '';
    k.classList.toggle('padSel', padUsed && d === padDigit);
  }
  $('pad').classList.toggle('notesOn', notesMode);
  $('tNotes').classList.toggle('on', notesMode);
  $('notesTag').textContent = notesMode ? 'ON' : 'OFF';
  $('tUndo').disabled = !g.hist.length || g.over;
  $('tHint').querySelector('b.cnt')?.remove();
  if (g.hints) $('tHint').insertAdjacentHTML('beforeend', `<b class="cnt">${g.hints}</b>`);
  $('gLevel').textContent = (g.daily ? 'Daily · ' : '') + g.level;
  const lim = s.limit && s.check;
  $('gMist').textContent = s.check ? `Mistakes ${g.mist}${lim ? '/' + MAX_MISTAKES : ''}` : '';
  $('gMist').classList.toggle('bad', g.mist > 0);
  $('gTime').hidden = !s.timer;
  $('gTime').textContent = fmt(g.time);
}

function select(i) {
  sel = (i + 81) % 81;
  game.sel = sel;
  render();
}

/** Records cells' old values and notes so Undo can put them back. */
function snapshot(list) {
  return list.map((i) => ({ i, v: game.val[i], n: game.notes[i] }));
}
function pushHist(entry) {
  game.hist.push(entry);
  if (game.hist.length > 400) game.hist.shift();
}

function input(d) {
  if (!game || game.over || paused) return;
  padDigit = d;
  const i = sel,
    g = game;
  if (isLocked(i)) {
    // tapping a number on a given cell just highlights that number
    sfx.tap();
    render({ shake: g.val[i] === d ? null : i });
    return;
  }
  if (notesMode) {
    if (g.val[i]) {
      render({ shake: i });
      return;
    }
    pushHist(snapshot([i]));
    g.notes[i] ^= 1 << d;
    sfx.note();
    persist();
    render();
    return;
  }
  if (g.val[i] === d) {
    // same number again: take it out
    if (save.settings.check && !isWrong(i)) return render({ shake: i });
    pushHist(snapshot([i]));
    g.val[i] = 0;
    sfx.erase();
    persist();
    render();
    return;
  }
  if (save.settings.check && g.val[i] && !isWrong(i)) return render({ shake: i }); // already right
  const touched = [i];
  if (save.settings.autoNotes) for (const p of PEERS[i]) if (g.notes[p] & (1 << d)) touched.push(p);
  pushHist(snapshot(touched));
  g.val[i] = d;
  g.notes[i] = 0;
  if (save.settings.autoNotes) for (const p of PEERS[i]) g.notes[p] &= ~(1 << d);
  const wrong = d !== g.sol[i];
  if (wrong && save.settings.check) {
    g.mist++;
    sfx.wrong();
    buzz([30, 40, 30]);
    persist();
    render({ put: i, shake: i });
    if (save.settings.limit && g.mist >= MAX_MISTAKES) lose();
    return;
  }
  sfx.put();
  buzz(8);
  persist();
  render({ put: i });
  if (!wrong) celebrate(i, d);
}

function erase() {
  if (!game || game.over || paused) return;
  const i = sel,
    g = game;
  if (isLocked(i) || (save.settings.check && g.val[i] && !isWrong(i))) return render({ shake: i });
  if (!g.val[i] && !g.notes[i]) return;
  pushHist(snapshot([i]));
  g.val[i] = 0;
  g.notes[i] = 0;
  sfx.erase();
  persist();
  render();
}

function undo() {
  if (!game || game.over || paused) return;
  const e = game.hist.pop();
  if (!e) return;
  for (const { i, v, n } of e) {
    if (isLocked(i)) continue; // hints stay
    game.val[i] = v;
    game.notes[i] = n;
  }
  sel = e[0].i;
  game.sel = sel;
  sfx.erase();
  persist();
  render();
}

function hint() {
  if (!game || game.over || paused) return;
  const g = game;
  let i = sel;
  if (isLocked(i) || g.val[i] === g.sol[i]) {
    // pick the empty (or wrong) cell with the fewest possibilities: the easiest next step
    let best = -1,
      bestN = 99;
    for (let k = 0; k < 81; k++) {
      if (g.val[k] === g.sol[k]) continue;
      const used = new Set(PEERS[k].map((p) => g.val[p]).filter(Boolean));
      const n = 9 - used.size;
      if (n < bestN) {
        bestN = n;
        best = k;
      }
    }
    if (best < 0) return;
    i = best;
  }
  const d = g.sol[i];
  for (const p of PEERS[i]) g.notes[p] &= ~(1 << d);
  g.val[i] = d;
  g.notes[i] = 0;
  g.hinted.push(i);
  g.hints++;
  sel = i;
  g.sel = i;
  sfx.hint();
  persist();
  render({ put: i });
  celebrate(i, d);
}

/** After a right number: flash finished rows/columns/boxes, mark finished digits, check for a win. */
function celebrate(i, d) {
  const g = game;
  const units = [UNITS[ROW[i]], UNITS[9 + COL[i]], UNITS[18 + BOX[i]]].filter((u) =>
    u.every((k) => g.val[k] === g.sol[k]),
  );
  const done = g.val.every((v, k) => v === g.sol[k]);
  if (done) return win();
  if (units.length) {
    const wave = new Set(units.flat());
    for (const k of wave) {
      const el = cells[k];
      const dist = Math.abs(ROW[k] - ROW[i]) + Math.abs(COL[k] - COL[i]);
      el.style.setProperty('--d', dist * 0.04 + 's');
      el.classList.remove('wave');
      void el.offsetWidth;
      el.classList.add('wave');
      setTimeout(() => el.classList.remove('wave'), 900 + dist * 40);
    }
    sfx.unit();
  } else if (g.val.filter((v, k) => v === d && g.sol[k] === d).length === 9) sfx.digit();
}

function win() {
  const g = game;
  g.over = true;
  const st = save.stats[g.level];
  let best = false;
  if (g.daily) {
    save.dailyDone[g.daily] = g.time;
    save.daily = null;
  } else {
    st.won++;
    st.total += g.time;
    st.streak++;
    st.bestStreak = Math.max(st.bestStreak, st.streak);
    if (!g.mist && !g.hints) st.perfect++;
    if (!st.best || g.time < st.best) {
      best = st.won > 1;
      st.best = g.time;
    }
  }
  persist();
  render();
  // ripple across the whole board, then the results
  for (let k = 0; k < 81; k++) {
    const el = cells[k];
    el.style.setProperty('--d', (ROW[k] + COL[k]) * 0.035 + 's');
    el.classList.remove('wave');
    void el.offsetWidth;
    el.classList.add('wave');
  }
  sfx.win();
  buzz([20, 60, 20, 60, 40]);
  setTimeout(() => {
    if (game !== g) return;
    confetti();
    $('wTitle').textContent = g.daily ? 'Daily puzzle solved!' : 'Solved!';
    $('wonGrid').innerHTML =
      `<div><b>${fmt(g.time)}</b><small>Time</small></div>` +
      `<div><b>${g.mist}</b><small>Mistakes</small></div>` +
      `<div><b>${g.hints}</b><small>Hints</small></div>`;
    const streak = dailyStreak();
    $('wNote').innerHTML = g.daily
      ? streak > 1
        ? `${streak}-day streak 🔥 Come back tomorrow!`
        : 'Come back tomorrow for a new one!'
      : best
        ? `<span class="newBest">New best time for ${g.level}!</span>`
        : st.best
          ? `Best ${g.level} time: ${fmt(st.best)}`
          : '';
    overlay('won');
  }, 1300);
}

function lose() {
  game.lostOnce = true;
  sfx.lose();
  buzz(200);
  setTimeout(() => overlay('lost'), 450);
}
$('lSecond').onclick = () => {
  overlay('lost', false);
  game.mist = MAX_MISTAKES - 1;
  persist();
  render();
};
$('lNew').onclick = () => {
  overlay('lost', false);
  if (game.daily) {
    toast('The daily puzzle keeps going. Here is a new regular game instead.');
  }
  openLevels();
};
$('lHome').onclick = () => {
  overlay('lost', false);
  game.mist = MAX_MISTAKES - 1; // coming back later gives you the second chance
  persist();
  show('home');
};
$('wNew').onclick = () => {
  overlay('won', false);
  openLevels();
};
$('wHome').onclick = () => {
  overlay('won', false);
  show('home');
};

/* ================= tools & top bar ================= */
$('tUndo').onclick = undo;
$('tErase').onclick = erase;
$('tHint').onclick = hint;
$('tNotes').onclick = () => {
  notesMode = !notesMode;
  sfx.tap();
  render();
};
$('gBack').onclick = () => {
  persist();
  show('home');
};
function pause(on) {
  if (!game || game.over) return;
  paused = on;
  $('pausedCover').hidden = !on;
  if (on) {
    $('pauseInfo').textContent = `${cap(game.level)}${game.daily ? ' daily puzzle' : ''} · ${fmt(game.time)}`;
    overlay('pause');
  } else overlay('pause', false);
}
$('gPause').onclick = () => pause(true);
$('pResume').onclick = $('coverResume').onclick = () => pause(false);
$('pRestart').onclick = () =>
  ask('Restart?', 'Clear every number you entered and start this puzzle again.', 'Restart', () => {
    const g = game;
    g.val = g.puz.slice();
    g.notes.fill(0);
    g.hinted = [];
    g.hist = [];
    g.mist = 0;
    g.hints = 0;
    g.time = 0;
    persist();
    pause(false);
    render();
  });
$('pSettings').onclick = () => {
  overlay('pause', false);
  settingsBack = 'game';
  show('settings');
};
$('pNew').onclick = () => {
  overlay('pause', false);
  paused = false;
  $('pausedCover').hidden = true;
  openLevels();
};
$('pHome').onclick = () => {
  overlay('pause', false);
  paused = false;
  $('pausedCover').hidden = true;
  persist();
  show('home');
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && cur === 'game' && game && !game.over && !paused && !topOverlay()) pause(true);
  if (document.hidden) persist();
});

/* ================= timer ================= */
let lastTick = performance.now();
function tickClock() {
  lastTick = performance.now();
}
setInterval(() => {
  const now = performance.now();
  const dt = now - lastTick;
  lastTick = now;
  if (cur !== 'game' || !game || game.over || paused || document.hidden || topOverlay()) return;
  game.time += Math.min(dt, 2000);
  if (save.settings.timer) $('gTime').textContent = fmt(game.time);
  if (Math.floor(game.time / 5000) !== Math.floor((game.time - dt) / 5000)) persist();
}, 250);

/* ================= layout ================= */
function layout() {
  const W = innerWidth,
    H = innerHeight;
  const top = $('game').querySelector('.gameTop').getBoundingClientRect().bottom + 12;
  const padB = parseFloat(getComputedStyle($('game')).paddingBottom) || 14;
  const availH = H - top - padB;
  const wide = W > H * 1.15 && W >= 560;
  $('game').querySelector('.play').classList.toggle('wide', wide);
  let bs;
  if (wide) bs = Math.min(availH, W - Math.min(300, W * 0.38) - 70, 640);
  else {
    // room for the tools row and the number pad under the board
    const byW = Math.min(W - 24, 560);
    bs = Math.min(byW, (availH - 76) / (1 + 1 / 7.2 + 0.02));
  }
  document.documentElement.style.setProperty('--bs', Math.max(220, Math.floor(bs)) + 'px');
}
addEventListener('resize', () => cur === 'game' && layout());

/* ================= stats ================= */
let statTab = 'easy';
function renderStats() {
  $('statTabs').innerHTML = [...LEVELS, 'daily']
    .map((l) => `<button data-t="${l}" aria-pressed="${l === statTab}">${cap(l)}</button>`)
    .join('');
  for (const b of $('statTabs').children)
    b.onclick = () => {
      statTab = b.dataset.t;
      renderStats();
    };
  const box = (v, label) => `<div><b>${v}</b><small>${label}</small></div>`;
  if (statTab === 'daily') {
    const times = Object.values(save.dailyDone);
    $('statGrid').innerHTML =
      box(times.length, 'Daily puzzles solved') +
      box(dailyStreak(), 'Current streak') +
      box(times.length ? fmt(Math.min(...times)) : '–', 'Best time') +
      box(times.length ? fmt(times.reduce((a, b) => a + b, 0) / times.length) : '–', 'Average time');
    return;
  }
  const s = save.stats[statTab];
  $('statGrid').innerHTML =
    box(s.started, 'Games started') +
    box(s.won, 'Games won') +
    box(s.started ? Math.round((100 * s.won) / s.started) + '%' : '–', 'Win rate') +
    box(s.perfect, 'Perfect wins (no mistakes or hints)') +
    box(s.best ? fmt(s.best) : '–', 'Best time') +
    box(s.won ? fmt(s.total / s.won) : '–', 'Average time') +
    box(s.streak, 'Current win streak') +
    box(s.bestStreak, 'Best win streak');
}
$('resetStats').onclick = () =>
  ask(
    'Reset statistics?',
    'This clears every level and your daily record. It cannot be undone.',
    'Reset',
    () => {
      resetStats();
      renderStats();
      toast('Statistics cleared');
    },
  );

/* ================= settings ================= */
function renderSettings() {
  const s = save.settings;
  for (const inp of document.querySelectorAll('input[data-set]')) inp.checked = !!s[inp.dataset.set];
  for (const seg of document.querySelectorAll('.seg[data-set]'))
    for (const b of seg.children) b.setAttribute('aria-pressed', String(s[seg.dataset.set] === b.dataset.v));
}
for (const inp of document.querySelectorAll('input[data-set]'))
  inp.onchange = () => {
    save.settings[inp.dataset.set] = inp.checked;
    persist();
    sfx.tap();
  };
for (const seg of document.querySelectorAll('.seg[data-set]'))
  for (const b of seg.children)
    b.onclick = () => {
      save.settings[seg.dataset.set] = b.dataset.v;
      persist();
      applyTheme();
      renderSettings();
    };
for (const b of document.querySelectorAll('.screen .back'))
  b.onclick = () => {
    if (b.closest('#settings') && settingsBack === 'game') return show('game');
    show('home');
  };

/* ================= keyboard ================= */
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.key;
  const ov = topOverlay();
  if (ov) {
    if (k === 'Escape') {
      if (ov.id === 'pause') pause(false);
      else if (ov.id === 'levels' || ov.id === 'confirm') overlay(ov.id, false);
    }
    return;
  }
  if (cur !== 'game') {
    if (k === 'Escape' && cur !== 'home') show('home');
    return;
  }
  if (paused) {
    if (k === 'Escape' || k === ' ' || k === 'Enter') pause(false);
    return;
  }
  const move = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1, w: -9, s: 9, a: -1, d: 1 }[
    k.length === 1 ? k.toLowerCase() : k
  ];
  if (move !== undefined && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    moveSel(move);
    return;
  }
  if (e.altKey || ((e.ctrlKey || e.metaKey) && k.toLowerCase() !== 'z')) return; // Ctrl+1, Alt+2: the browser's
  const digit = /^Digit([1-9])$/.exec(e.code)?.[1] || /^Numpad([1-9])$/.exec(e.code)?.[1];
  if (digit) {
    e.preventDefault();
    if (e.shiftKey && !notesMode) {
      notesMode = true;
      input(+digit);
      notesMode = false;
      render();
    } else input(+digit);
    return;
  }
  const lk = k.toLowerCase();
  if (k === 'Backspace' || k === 'Delete' || k === '0') erase();
  else if (lk === 'z') undo();
  else if (lk === 'n') $('tNotes').click();
  else if (lk === 'h') hint();
  else if (k === 'Escape' || lk === 'p') pause(true);
  else return;
  e.preventDefault();
});
function moveSel(step) {
  let r = ROW[sel],
    c = COL[sel];
  if (step === -9) r = (r + 8) % 9;
  if (step === 9) r = (r + 1) % 9;
  if (step === -1) c = (c + 8) % 9;
  if (step === 1) c = (c + 1) % 9;
  select(r * 9 + c);
}

/* ================= controller ================= */
let padUsed = false;
startPad((b) => {
  if (!padUsed) {
    padUsed = true;
    if (cur === 'game') render();
  }
  const ov = topOverlay();
  const root = ov || (cur !== 'game' || paused ? document.querySelector('.screen:not([hidden])') : null);
  if (root) {
    if (['up', 'down', 'left', 'right'].includes(b)) moveFocus(root, b);
    else if (b === 'a') document.activeElement?.click?.();
    else if (b === 'b' || b === 'start') {
      if (ov?.id === 'pause') pause(false);
      else if (ov && (ov.id === 'levels' || ov.id === 'confirm')) overlay(ov.id, false);
      else if (!ov && cur !== 'home') show('home');
    }
    return;
  }
  if (b === 'up') moveSel(-9);
  else if (b === 'down') moveSel(9);
  else if (b === 'left') moveSel(-1);
  else if (b === 'right') moveSel(1);
  else if (b === 'lb' || b === 'lt') {
    padDigit = padDigit === 1 ? 9 : padDigit - 1;
    sfx.tap();
    render();
  } else if (b === 'rb' || b === 'rt') {
    padDigit = padDigit === 9 ? 1 : padDigit + 1;
    sfx.tap();
    render();
  } else if (b === 'a') input(padDigit);
  else if (b === 'x') $('tNotes').click();
  else if (b === 'b') erase();
  else if (b === 'y') hint();
  else if (b === 'back') undo();
  else if (b === 'start') pause(true);
});

/* ================= start ================= */
// a daily puzzle from an earlier day can't be finished any more
if (save.daily && save.daily.date !== today()) {
  save.daily = null;
  persist();
}
show('home');
