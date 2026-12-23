// Trade Blows: menus, the ladder and online rooms. The fight itself is in game.js.
import { save, persist, cleanName } from './store.js';
import { MODES, FIGHTERS, YARD, modeOf } from './rules.js';
import { STAGES } from './stages.js';
import { input, onCanvas, read, release, rumble } from './input.js';
import { Sound } from './audio.js';
import { Hud, $, h, face, pic, table, toast, nth } from './hud.js';
import { Net, pid, newCode } from './net.js';
import { Game } from './game.js';

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
const sound = new Sound();
sound.set({ sound: save.set.sound, music: save.set.music });
let hud;
let game;
let screen = 'boot';
let after = 'home'; // where the settings and the fighter picker go back to
let last = null; // how to play the same thing again
let result = null;
let opening = 0;
let online = null; // { code, room, id }
const timers = new Set();
const later = (f, ms) => {
  const t = setTimeout(() => (timers.delete(t), f()), ms);
  timers.add(t);
};
const stopTimers = () => (timers.forEach(clearTimeout), timers.clear());
const first = (who) => FIGHTERS[who].name.split(' ')[0];

/* ---------------------------------------------------------------- screens */
function go(name) {
  screen = name;
  document.body.dataset.screen = name || 'play';
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== name;
  input.active = !name && !!game && ['count', 'play', 'end'].includes(game.state);
  if (name) release();
  if (game) {
    game.paused = !!name;
    game.close = name === 'pick';
  }
  if (name && name !== 'home' && name !== 'boot' && !history.state?.tb) history.pushState({ tb: 1 }, '');
  if (name && input.kind !== 'touch') {
    const e =
      $(name).querySelector('.main:not(:disabled):not([hidden])') ||
      $(name).querySelector('button, a, input');
    e?.focus({ preventScroll: true, focusVisible: input.kind === 'pad' });
  } else document.activeElement?.blur?.();
}
let lock = null;
async function wake(on) {
  try {
    if (on && !lock) lock = (await navigator.wakeLock?.request('screen')) || null;
    else if (!on && lock) {
      lock.release();
      lock = null;
    }
  } catch {}
}
/** Back to the menus, with your fighter standing there. */
async function menus(name) {
  stopTimers();
  hud.stop();
  wake(false);
  sound.band('menu', 3);
  paint();
  if (game.state !== 'show') {
    game.leave();
    curtain(true, 0.1);
    await REAL.breathe();
    await game.show(Math.max(0, save.game.stage), save.who, save.alt);
    curtain(false);
  }
  go(name);
}
function paint() {
  const w = FIGHTERS[save.who];
  $('hWho').textContent = w.name;
  $('hPic').src = face(save.who);
  const s = save.stats;
  $('hStats').textContent = s.games
    ? `${s.wins} won of ${s.games}, ${s.kos} sent off the stage`
    : 'Eight trades, one stage, and nobody leaves politely';
  $('hLadder').textContent = save.ladder.at
    ? `Fight ${save.ladder.at + 1} of 7`
    : save.ladder.done.length
      ? `${save.ladder.done.length} of 8 made it to the top`
      : 'Seven fights to the top';
}
function curtain(on, k = 0) {
  $('curtain').hidden = !on;
  $('bar').style.setProperty('--v', String(k));
}
const step = async (k) => {
  $('bar').style.setProperty('--v', String(Math.round(k * 100) / 100));
  await REAL.breathe();
};

/* ---------------------------------------------------------------- playing */
const mix = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]); // prettier-ignore
const others = () => mix(FIGHTERS.map((_, i) => i).filter((i) => i !== save.who));
const you = () => ({ name: save.name || first(save.who), who: save.who, alt: save.alt, bot: null });
/** Fills the seats of a match on this device. */
function seatsFor(mode, foes, skill) {
  const L = [you()];
  if (mode === 'yard') L.push({ name: 'Flour', who: 0, sack: 1, bot: 0 });
  else {
    const free = others();
    const n = mode === 'pairs' ? 3 : foes;
    for (let i = 0; i < n; i++) L.push({ name: first(free[i]), who: free[i], alt: 0, bot: skill });
  }
  L.forEach((s, i) => Object.assign(s, { seat: i, team: modeOf(mode).teams ? i % 2 : i }));
  return L;
}
async function play(o) {
  const n = ++opening;
  stopTimers();
  sound.wake();
  curtain(true, 0.02);
  for (const s of document.querySelectorAll('.screen')) s.hidden = true;
  hud.stop();
  await REAL.breathe();
  const ok = await game.open({ ...o, step });
  if (!ok || n !== opening) return false;
  result = null;
  hud.start(game);
  $('curtain').hidden = true;
  $('hPause').textContent = o.net ? 'Menu' : 'Paused';
  sound.band('fight', o.stage + 5);
  wake(true);
  go(null);
  hud.big(o.title || STAGES[o.stage].name, o.line || modeOf(o.mode).line, 'long');
  if (o.mode === 'yard') {
    tried.clear();
    moves();
  }
  if (!save.seen) {
    save.seen = true;
    persist();
    later(() => tips(), 3600);
  }
  return true;
}
function solo(again) {
  const s = save.game;
  const N = STAGES.length;
  const stage =
    s.stage < 0
      ? again && last?.stage !== undefined
        ? (last.stage + 1) % N
        : (Math.random() * N) | 0
      : s.stage;
  last = { stage, go: solo };
  play({ mode: s.mode, stage, seats: seatsFor(s.mode, s.foes, s.skill), me: 0, count: again ? 2.2 : 3.1 });
}
function tips() {
  const T = {
    touch: 'Quick hits push the hurt up. A big one sends them off the stage.',
    keys: 'J is quick, K is big, Space jumps, L dodges. Hurt them first, then go big.',
    pad: 'X is quick, Y is big, A jumps, B dodges. Hurt them first, then go big.',
  };
  hud.note(T[input.kind], 6500);
}

/* ---------------------------------------------------------------- the ladder */
/** The seven others, always in the same order for the same climb; harder the higher it goes. */
function rungs() {
  let s = save.ladder.seed;
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const L = FIGHTERS.map((_, i) => i).filter((i) => i !== save.who);
  for (let i = L.length - 1; i > 0; i--) {
    const k = (r() * (i + 1)) | 0;
    [L[i], L[k]] = [L[k], L[i]];
  }
  const st = (r() * 4) | 0;
  return L.map((who, i) => ({
    who,
    stage: (st + i) % STAGES.length,
    skill: [0, 0.35, 0.7, 0.8, 1.2, 1.6, 2][i],
    with: i === 3 ? L[0] : i === 5 ? L[2] : -1,
  }));
}
function ladder() {
  const l = save.ladder;
  if (!l.at && l.seed === 1) l.seed = 1 + ((Math.random() * 1e9) | 0);
  persist();
  const R = rungs();
  $('lRow').replaceChildren(
    ...R.map((x, i) => {
      const e = h(
        'li',
        i < l.at ? 'done' : i === l.at ? 'now' : '',
        pic(face(x.who), 'face'),
        h('b', '', FIGHTERS[x.who].name.split(' ')[0]),
      );
      if (x.with >= 0) e.append(pic(face(x.with), 'face second'));
      return e;
    }),
  );
  const x = R[l.at];
  $('lTitle').textContent = `Fight ${l.at + 1} of 7`;
  $('lLine').textContent =
    `${FIGHTERS[x.who].name}${x.with >= 0 ? ` and ${FIGHTERS[x.with].name}, both at once,` : ''} on ${STAGES[x.stage].name}. ${x.with >= 0 ? 'One fall each, two for you.' : l.at === 6 ? 'Three falls for the last one, two for you.' : 'Two falls each.'}`;
  $('lNew').hidden = !l.at;
  $('lWho').src = face(save.who);
  $('lWhoN').textContent = FIGHTERS[save.who].name;
  $('lPick').disabled = false;
}
function climb() {
  const l = save.ladder;
  const x = rungs()[l.at];
  const S = [
    { ...you(), lives: 2 },
    { name: first(x.who), who: x.who, alt: 1, bot: x.skill, lives: x.with >= 0 ? 1 : l.at === 6 ? 3 : 2 },
  ];
  if (x.with >= 0) S.push({ name: first(x.with), who: x.with, alt: 1, bot: x.skill * 0.7, lives: 1 });
  // the two of them do not hit each other
  S.forEach((s, i) => Object.assign(s, { seat: i, team: i ? 1 : 0 }));
  last = { go: climb };
  play({
    mode: 'ladder',
    stage: x.stage,
    seats: S,
    me: 0,
    title: `Fight ${l.at + 1}`,
    line: `${FIGHTERS[x.who].name}, ${FIGHTERS[x.who].trade}`,
    count: 2.8,
  });
}

/* ---------------------------------------------------------------- what the game tells us */
let stampSeen = false;
const events = {
  size() {
    document.documentElement.style.setProperty('--pad', String(save.set.size));
  },
  count(n) {
    if (n === 3) stampSeen = false;
    hud.big(n ? String(n) : 'Fight!', '', 'n');
  },
  rumble(k, ms) {
    if (!save.set.buzz) return;
    rumble(k, ms);
    if (input.kind === 'touch') navigator.vibrate?.(Math.min(60, 12 + 40 * k));
  },
  hurt(p, m, by) {
    const me = game.me;
    hud.hurt(p);
    if (by && by === me && p.combo > 1) {
      hud.combo(p.combo, p.comboD);
      save.stats.combo = Math.max(save.stats.combo, p.combo);
    }
    if (by === me && game.mode.id === 'yard') lit(m.m);
  },
  fell(p, by, m) {
    const me = game.me;
    hud.seats();
    if (game.mode.id === 'yard') return;
    if (p === me) {
      save.stats.falls++;
      hud.note(by ? `${by.name} sent you off` : 'You fell', 1800);
      events.rumble(1, 260);
      if (m.out) $('gone').hidden = false;
    } else if (by === me) {
      save.stats.kos++;
      hud.note(m.out ? `${p.name} is out!` : `You sent ${p.name} off!`, 1600);
      events.rumble(0.7, 160);
    } else if (m.out) hud.note(`${p.name} is out`, 1600);
  },
  token(q) {
    if (!q) {
      if (!stampSeen) hud.note("A master's stamp! It makes your next big swing hit much harder.", 3000);
      stampSeen = true;
    } else if (q === game.me) hud.note('Stamped. Make the next big swing count.', 1900);
  },
  dodged(p, q) {
    if (q === game.me && !(q.dodgeT > game.t)) {
      q.dodgeT = game.t + 0.6;
      game.fx.sparkle(q.v.x, q.v.y + 1, [0.9, 1.1, 1.3], 8);
    }
  },
  hurry() {
    hud.note('30 seconds left', 2000);
  },
  seats() {
    hud.seats();
  },
  frame(dt) {
    hud.frame(dt);
  },
  lost() {
    $('lost').hidden = false;
  },
  end(m) {
    const me = game.me;
    release();
    $('gone').hidden = true;
    const place = me ? m.table.findIndex((x) => x.seat === me.seat) + 1 : 0;
    const won = !!me && (modeOf(m.mode).teams ? m.win === me.team : place === 1);
    save.stats.games++;
    if (won) save.stats.wins++;
    let T =
      m.mode === 'ladder'
        ? won
          ? 'You win!'
          : 'Knocked off'
        : modeOf(m.mode).teams
          ? won
            ? 'Your pair wins!'
            : m.win
              ? 'The blue pair wins'
              : 'The red pair wins'
          : won
            ? 'You win!'
            : `${m.table[0].name} wins`;
    if (m.mode === 'ladder') {
      const l = save.ladder;
      if (won) {
        l.at++;
        l.best = Math.max(l.best, l.at);
        if (l.at >= 7) {
          T = 'Top of the ladder!';
          if (!l.done.includes(save.who)) l.done.push(save.who);
          l.at = 0;
          l.seed = 1;
        }
      }
    }
    persist();
    result = { m, T, won, place, top: T === 'Top of the ladder!', sacks: null };
    hud.big(T, '', 'long');
    later(() => sound.play(won ? 'won' : 'lost'), 500);
    later(showResult, 2900);
  },
};
function showResult() {
  if (!result) return;
  const { m, T, won, place, top } = result;
  const me = game.me;
  const mine = me && m.table.find((x) => x.seat === me.seat);
  const lad = m.mode === 'ladder';
  $('resT').textContent = T;
  $('resLine').textContent = top
    ? `${FIGHTERS[save.who].name} beat everybody in town. ${save.ladder.done.length < 8 ? `${8 - save.ladder.done.length} more to take up there.` : 'All eight have done it now.'}`
    : lad && !won
      ? 'No harm done. The same fight is waiting for you.'
      : lad
        ? `${7 - save.ladder.at} to go.`
        : mine
          ? `${!modeOf(m.mode).teams && !won ? `You came ${nth(place)}. ` : ''}You sent ${mine.kos || 'nobody'} off and ${mine.fell ? `fell ${mine.fell < 3 ? ['once', 'twice'][mine.fell - 1] : `${mine.fell} times`}` : 'never fell'}.`
          : '';
  $('resTable').replaceChildren(...table(m.table, m.mode, me ? me.seat : -1));
  $('resAgain').hidden = !!online;
  $('resAgain').firstChild.textContent = lad
    ? won
      ? top
        ? 'Climb again'
        : 'Next fight'
      : 'Try again'
    : 'Play again';
  $('resRoom').hidden = !online;
  $('hud').hidden = true;
  sound.band('menu', 3);
  go('result');
}

/* ---------------------------------------------------------------- choosing */
function seg(id, list, get, set) {
  const box = $(id);
  box.replaceChildren(
    ...list.map(([v, t]) => {
      const b = h('button', '', t);
      b.type = 'button';
      b.dataset.v = String(v);
      b.onclick = () => (set(v), sound.play('ui'), mark());
      return b;
    }),
  );
  const mark = () => {
    for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(get())));
  };
  mark();
  return mark;
}
const HARD = [[0, 'Apprentice'], [1, 'Journeyman'], [2, 'Master']]; // prettier-ignore
function cards(id, list, get, set) {
  const box = $(id);
  box.replaceChildren(
    ...list.map((o) => {
      const b = h('button', 'pickCard', o.img && pic(o.img, ''), h('b', '', o.name), h('small', '', o.line));
      b.type = 'button';
      b.dataset.v = String(o.v);
      b.onclick = () => (set(o.v), sound.play('ui'), mark());
      return b;
    }),
  );
  const mark = () => {
    for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(get())));
  };
  mark();
}
const STAGEL = [...STAGES.map((m, i) => ({ v: i, name: m.name, line: m.line, img: `img/stages/${m.id}.jpg` })), { v: -1, name: 'Surprise me', line: 'A different one every time.', img: 'img/stages/any.jpg' }]; // prettier-ignore
function setup() {
  const s = save.game;
  const rows = () => {
    $('gFoesRow').hidden = s.mode === 'pairs' || s.mode === 'yard';
    $('gHardRow').hidden = s.mode === 'yard';
  };
  cards('gMode', [...MODES, YARD].map((m) => ({ v: m.id, name: m.name, line: m.line })), () => s.mode, (v) => ((s.mode = v), persist(), rows())); // prettier-ignore
  cards(
    'gStage',
    STAGEL,
    () => s.stage,
    (v) => ((s.stage = v), persist()),
  );
  seg('gFoes', [[1, 'One'], [2, 'Two'], [3, 'Three']], () => s.foes, (v) => ((s.foes = v), persist())); // prettier-ignore
  seg(
    'gHard',
    HARD,
    () => s.skill,
    (v) => ((s.skill = v), persist()),
  );
  rows();
}
function picker() {
  $('pRow').replaceChildren(
    ...FIGHTERS.map((w, i) => {
      const b = h('button', save.ladder.done.includes(i) ? 'top' : '', pic(face(i), '', w.name));
      b.type = 'button';
      b.onclick = () => choose(i, 0);
      return b;
    }),
  );
  choose(save.who, save.alt, true);
}
const bar = (name, k) => {
  const e = h('p', '', h('span', '', name), h('i', '', h('u')));
  e.lastChild.firstChild.style.setProperty(
    '--v',
    String(Math.round(Math.max(0.08, Math.min(1, k)) * 100) / 100),
  );
  return e;
};
function choose(i, alt, quiet) {
  save.who = i;
  save.alt = alt;
  persist();
  const F = FIGHTERS[i];
  [...$('pRow').children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  $('pName').textContent = F.name;
  $('pTrade').textContent = `${F.trade}. ${F.line}`;
  $('pBars').replaceChildren(bar('Power', (F.heft - 0.6) / 0.85), bar('Speed', (F.run - 0.8) / 0.38), bar('Reach', (F.reach - 0.3) / 1.2), bar('Weight', (F.mass - 78) / 40)); // prettier-ignore
  seg('pAlt', [0, 1, 2, 3].map((n) => [n, String(n + 1)]), () => save.alt, (v) => choose(save.who, v)); // prettier-ignore
  if (!quiet) {
    game.dress(i, alt);
    sound.play('ui');
    later(() => game.strut('hs'), 260);
  }
  paint();
}
function settings() {
  const s = save.set;
  const slide = (id, key, f) => {
    $(id).value = s[key];
    $(id).oninput = () => {
      s[key] = +$(id).value;
      persist();
      f?.();
    };
  };
  const vol = () => sound.set({ sound: s.sound, music: s.music });
  slide('sSound', 'sound', vol);
  slide('sMusic', 'music', vol);
  slide('sShake', 'shake');
  slide('sSize', 'size', events.size);
  const yes = [[true, 'On'], [false, 'Off']]; // prettier-ignore
  seg(
    'sBuzz',
    yes,
    () => s.buzz,
    (v) => ((s.buzz = v), persist()),
  );
  seg('sGfx', [['auto', 'Auto'], ['high', 'Best'], ['fast', 'Fast']], () => s.gfx, (v) => {
    if (s.gfx === v) return;
    s.gfx = v;
    persist();
    if (online || game.state === 'play') toast('You will see it the next time you open the game');
    else location.reload();
  }); // prettier-ignore
}
const KEYS = {
  touch: [['Left thumb', 'Move, down to drop or fall faster'], ['Hammer', 'Quick swing, three in a row'], ['Star', 'Big swing, hold it to make it stronger'], ['Arrow up', 'Jump, and twice more in the air'], ['Shield', 'Dodge, the way you push']],
  keys: [['A D', 'Move'], ['Space or W', 'Jump, and twice more in the air'], ['S', 'Drop through, fall faster'], ['J', 'Quick swing, three in a row'], ['K', 'Big swing, hold it to make it stronger'], ['L or Shift', 'Dodge, the way you push']],
  pad: [['Left stick', 'Move, down to drop or fall faster'], ['A', 'Jump, and twice more in the air'], ['X', 'Quick swing, three in a row'], ['Y', 'Big swing, hold it to make it stronger'], ['B', 'Dodge, the way you push']],
}; // prettier-ignore
function keysNow() {
  for (const e of document.querySelectorAll('.keys')) e.replaceChildren(...KEYS[input.kind].map(([k, t]) => h('p', '', h('kbd', '', k), h('span', '', t))), h('p', 'wide', 'A push sideways, a push down or being in the air turns each swing into another one.')); // prettier-ignore
  if (hud && game?.mode?.id === 'yard') moves();
}
/** The list of moves in the practice yard; each lights up when it lands. */
const MOVES = [['j1', 'q', ''], ['ls', 'q', '→'], ['ld', 'q', '↓'], ['an', 'q', 'air'], ['ad', 'q', 'air ↓'], ['hn', 'b', ''], ['hs', 'b', '→'], ['hd', 'b', '↓'], ['up', 'b', 'air'], ['gp', 'b', 'air ↓']]; // prettier-ignore
const tried = new Set();
function moves() {
  const [q, b] = { touch: ['Quick', 'Big'], keys: ['J', 'K'], pad: ['X', 'Y'] }[input.kind];
  $('yardL').replaceChildren(...MOVES.map(([k, w, how]) => Object.assign(h('li', tried.has(k) ? 'done' : '', h('span', '', how || 'still'), h('kbd', '', w === 'q' ? q : b)), { id: 'mv-' + k }))); // prettier-ignore
}
function lit(m) {
  const S = {
    spark: 'hd',
    pancake: 'hn',
    hook: 'hn',
    thorn: 'hn',
    flame: 'hn',
    parcel: 'hn',
    saw: 'hd',
    button: 'hd',
  };
  let k = m[0] === '*' ? S[m.slice(1)] : m;
  if (k[0] === 'j') k = 'j1';
  if (k === 'as') k = 'an';
  tried.add(k);
  $('mv-' + k)?.classList.add('done');
}

/* ---------------------------------------------------------------- online */
const net = new Net({
  msg: heard,
  status(s, text) {
    $('link').hidden = s !== 'reconnecting';
    if (s === 'closed' && online) quit(text || 'The room is closed.');
  },
});
let queue = null;
function heard(m) {
  if (m.t === 'err') {
    if (m.fatal) return quit(m.m);
    return ($('roomMsg').textContent = m.m);
  }
  if (!online) return;
  if (m.t === 'room') {
    online.room = m;
    game.setRun(m.run === pid);
    if (!m.playing && !queue && game.net && (game.state === 'play' || game.state === 'count')) {
      // the room itself has been started afresh (an update, say) and knows nothing of this match any more
      toast('The connection to the room was lost, and that match with it.');
      menus('room');
    }
    return room();
  }
  if (m.t === 'go') return begin(m);
  if (queue) {
    if (m.t !== 's') queue.push(m);
    return;
  }
  game.heard(m);
}
async function begin(m) {
  if (online.id === m.id && !queue && ['count', 'play'].includes(game.state)) {
    // the line was down for a moment: take the state as it is now
    for (const s of m.seats)
      game.heard({ t: 'seat', s: s.seat, pid: s.pid, name: s.name, who: s.who, alt: s.alt, bot: s.bot });
    if (m.back) game.back(m.back);
    return;
  }
  online.id = m.id;
  queue = [];
  const ok = await play({ mode: m.mode, stage: m.stage, seats: m.seats, me: m.seats.findIndex((s) => s.pid === pid), pid, net, runs: online.room?.run === pid, startAt: m.startAt, back: m.back }); // prettier-ignore
  if (!ok || !online) return;
  const q = queue;
  queue = null;
  for (const x of q) game.heard(x);
}
const hello = () => ({ name: save.name || first(save.who), who: save.who, alt: save.alt });
function connect(code) {
  online = { code, room: null, id: null };
  net.connect(code, hello());
  $('roomCode').textContent = code;
  $('roomMsg').textContent = 'Opening the room…';
  $('people').replaceChildren();
  const u = new URL(location.href);
  u.searchParams.set('room', code);
  history.replaceState(history.state, '', u);
  go('room');
}
function quit(text) {
  const was = online;
  if (online) net.leave();
  online = null;
  queue = null;
  opening++;
  $('link').hidden = true;
  const u = new URL(location.href);
  u.searchParams.delete('room');
  history.replaceState(history.state, '', u);
  if (!was) return;
  menus('online').then(() => ($('oErr').textContent = text || ''));
}
let roomKey = '';
function room() {
  const r = online?.room;
  if (!r) return;
  const host = r.host === pid;
  $('people').replaceChildren(
    ...r.people.map((p) => {
      const e = h('li', p.away ? 'away' : '', pic(face(p.who), 'face'), h('b', '', p.name), p.pid === r.host && h('small', '', 'host'), p.wins > 0 && h('small', '', `${p.wins} won`)); // prettier-ignore
      if (host && p.pid !== pid) {
        const x = h('button', 'x', '×');
        x.setAttribute('aria-label', `Remove ${p.name}`);
        x.onclick = () => net.send({ t: 'kick', pid: p.pid });
        e.append(x);
      }
      return e;
    }),
  );
  const S = r.set;
  const key = JSON.stringify([S, host, r.people.length]);
  if (key !== roomKey) {
    roomKey = key;
    const set = (o) => net.send({ t: 'set', ...S, ...o });
    seg(
      'oMode',
      MODES.map((m) => [m.id, m.name]),
      () => S.mode,
      (v) => set({ mode: v }),
    );
    seg(
      'oStage',
      [...STAGES.map((m, i) => [i, m.name]), [-1, 'Surprise']],
      () => S.stage,
      (v) => set({ stage: v }),
    );
    seg('oBots', Array.from({ length: 5 - r.people.length }, (_, i) => [i, i || 'None']), () => S.bots, (v) => set({ bots: v })); // prettier-ignore
    seg(
      'oHard',
      HARD,
      () => S.skill,
      (v) => set({ skill: v }),
    );
    $('oBotsRow').hidden = S.mode === 'pairs';
    for (const b of $('roomSet').querySelectorAll('button')) b.disabled = !host;
    $('oLine').textContent = modeOf(S.mode).line + (S.mode === 'pairs' ? ' Bots fill the empty places.' : '');
  }
  $('roomGo').hidden = !host;
  $('roomGo').disabled = r.playing;
  $('roomMsg').textContent = r.playing ? 'A match is on.' : host ? (r.people.length < 2 ? 'Send the link to your friends, or start with bots.' : '') : 'The host starts the match.'; // prettier-ignore
}

/* ---------------------------------------------------------------- buttons */
const on = (id, f) => ($(id).onclick = (e) => (sound.wake(), sound.play('ui'), f(e)));
function pause() {
  if (!game || !['count', 'play'].includes(game.state)) return;
  $('pAgain').hidden = !!online;
  keysNow();
  go('pause');
}
function back() {
  if (screen === 'pause') return go(null);
  if (screen === 'settings') return go(after);
  if (screen === 'pick') {
    if (after === 'room') net.send({ t: 'me', ...hello() });
    if (after === 'ladder') ladder();
    return go(after);
  }
  if (screen === 'room') return quit('');
  if (screen === 'result') return online ? menus('room') : menus('home');
  if (['setup', 'online', 'ladder'].includes(screen)) return (paint(), go('home'));
}
for (const b of document.querySelectorAll('.back'))
  b.addEventListener('click', () => (sound.wake(), sound.play('ui'), back()));
on('bPlay', () => (setup(), go('setup')));
on('bLadder', () => (ladder(), go('ladder')));
on('bOnline', () => {
  $('oName').value = save.name;
  $('oErr').textContent = '';
  go('online');
});
on('bWho', () => ((after = 'home'), picker(), go('pick')));
on('bSettings', () => ((after = 'home'), settings(), keysNow(), go('settings')));
on('gGo', () => solo());
on('lGo', climb);
on('lNew', () => {
  save.ladder.at = 0;
  save.ladder.seed = 1;
  ladder();
});
on('lPick', () => ((after = 'ladder'), picker(), go('pick')));
on('bPause', pause);
on('pGo', () => go(null));
on('pAgain', () => last.go(true));
on('pSettings', () => ((after = 'pause'), settings(), keysNow(), go('settings')));
on('pQuit', () => (online ? quit('') : menus('home')));
on('resAgain', () => (result?.top ? menus('ladder').then(ladder) : last.go(true)));
on('resRoom', () => menus('room'));
on('resHome', () => (online ? quit('') : menus('home')));
on('roomGo', () => net.send({ t: 'start' }));
on('roomWho', () => ((after = 'room'), picker(), go('pick')));
on('roomLink', async () => {
  const url = location.href;
  try {
    if (navigator.share && input.kind === 'touch') await navigator.share({ title: 'Trade Blows', url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    }
  } catch {}
});
const named = () => {
  save.name = cleanName($('oName').value);
  persist();
};
on('oNew', () => (named(), connect(newCode())));
$('oJoin').onsubmit = (e) => {
  e.preventDefault();
  const c = $('oCode')
    .value.toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (c.length < 4) return ($('oErr').textContent = 'A code has at least four letters or numbers.');
  sound.wake();
  named();
  connect(c);
};
$('lostGo').onclick = () => location.reload();
addEventListener('popstate', () => {
  if (screen === null) {
    pause();
    history.pushState({ tb: 1 }, '');
  } else back();
});
input.on = (what, v) => {
  if (what === 'kind') return keysNow();
  if (what === 'menu') return screen === null ? pause() : back();
  if (what === 'padlost') return screen === null && !online && pause();
  if (what === 'nav') return nav(v);
  if (what === 'ok') return (sound.wake(), document.activeElement?.click?.());
  if (what === 'back') return back();
};
/** The controller in the menus: to the nearest button that way. */
function nav([dx, dy]) {
  const root = $(screen);
  if (!root) return;
  const L = [...root.querySelectorAll('button:not(:disabled), a, input')].filter((e) => e.offsetParent);
  const at = document.activeElement;
  if (!L.includes(at)) return L[0]?.focus({ focusVisible: true });
  if (at.type === 'range' && dx) {
    at[dx > 0 ? 'stepUp' : 'stepDown']();
    return at.dispatchEvent(new Event('input'));
  }
  const c = (e) => {
    const r = e.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const [x, y] = c(at);
  let best = null;
  let bk = 1e9;
  for (const e of L) {
    if (e === at) continue;
    const [u, w] = c(e);
    const f = (u - x) * dx + (w - y) * dy;
    if (f < 4) continue;
    const k = f + 2.4 * Math.abs((u - x) * dy + (w - y) * dx);
    if (k < bk) [bk, best] = [k, e];
  }
  best?.focus({ focusVisible: true });
  best?.scrollIntoView({ block: 'nearest' });
}
addEventListener('pointerdown', () => sound.wake(), true);
addEventListener('keydown', () => sound.wake(), true);
document.addEventListener('visibilitychange', () => {
  sound.pause(document.hidden);
  if (document.hidden) {
    persist();
    if (screen === null && !online) pause();
  }
});
addEventListener('pagehide', persist);

/* ---------------------------------------------------------------- the loop */
let was = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.25, (t - was) / 1000 || 0.016);
  was = t;
  read();
  if (!$('curtain').hidden && screen !== null) return;
  game.tick(dt);
}
async function boot() {
  try {
    game = new Game($('game'), input, sound, events);
  } catch {
    $('bootMsg').textContent = 'This browser cannot draw 3D (WebGL). Try another one, or update it.';
    $('bar').hidden = true;
    return;
  }
  hud = new Hud(input);
  onCanvas($('game'));
  game.showStep = step;
  window.TB = { game, save, solo, climb, sound, input, play, seatsFor }; // for the tests in the browser
  events.size();
  paint();
  await game.show(Math.max(0, save.game.stage), save.who, save.alt);
  sound.band('menu', 3);
  requestAnimationFrame(loop);
  curtain(false);
  document.body.classList.add('ready');
  const code = (new URLSearchParams(location.search).get('room') || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (code.length >= 4) connect(code.slice(0, 8));
  else go('home');
}
boot();
