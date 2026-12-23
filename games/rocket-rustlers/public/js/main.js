// Rocket Rustlers: menus, modes and online rooms. The game itself is in game.js.
import { save, persist, cleanName } from './store.js';
import { MODES, WHO, GUNS, EXTRA } from './rules.js';
import { MAPS } from './maps.js';
import { WAVE_SEATS } from './match.js';
import { BANDITS } from './rules.js';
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
let after = 'home'; // where the settings and the rustler picker go back to
let last = null; // how to play the same thing again
let result = null;
const timers = new Set();
const later = (f, ms) => {
  const t = setTimeout(() => (timers.delete(t), f()), ms);
  timers.add(t);
};
const stopTimers = () => (timers.forEach(clearTimeout), timers.clear());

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
  if (name && name !== 'home' && name !== 'boot' && !history.state?.rr) history.pushState({ rr: 1 }, '');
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
/** Back to the menus, with your rustler standing there. */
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
    await game.show(Math.max(0, save.game.map), save.who);
    curtain(false);
  }
  go(name);
}
function paint() {
  const w = WHO[save.who];
  $('hWho').textContent = w.name;
  $('hPic').src = face(save.who);
  const s = save.stats;
  $('hStats').textContent = s.games
    ? `${s.wins} won of ${s.games}, ${s.kills} takedowns`
    : 'Four ways to play, four places to do it';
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
const pick = (a) => a[(Math.random() * a.length) | 0];
/** Fills the seats of a match on this device. */
function seatsFor(mode, bots, skill) {
  const def = MODES.find((m) => m.id === mode);
  const hold = mode === 'holdout';
  const L = [{ name: save.name || WHO[save.who].name.split(' ')[0], who: save.who, bot: null }];
  const free = WHO.map((_, i) => i).filter((i) => i !== save.who).sort(() => Math.random() - 0.5); // prettier-ignore
  for (let i = 0; i < bots; i++) L.push({ name: WHO[free[i % free.length]].name.split(' ')[0], who: free[i % free.length], bot: skill }); // prettier-ignore
  L.forEach((s, i) => (s.team = hold ? 0 : def.teams ? i % 2 : i));
  if (hold)
    for (let i = 0; i < WAVE_SEATS; i++)
      L.push({ name: BANDITS[i % BANDITS.length], who: 100 + i, bot: skill, team: 1 });
  L.forEach((s, i) => (s.seat = i));
  return L;
}
let opening = 0;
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
  hud.start(game);
  $('curtain').hidden = true;
  $('hPause').textContent = o.net ? 'Menu' : 'Paused';
  sound.band('fight', o.map + 5);
  wake(true);
  go(null);
  hud.big(MAPS[o.map].name, MODES.find((m) => m.id === o.mode).line, 'long');
  if (!save.seen) {
    save.seen = true;
    persist();
    later(() => tips(), 3600);
  }
  return true;
}
function solo(again) {
  const s = save.game;
  const map =
    s.map < 0 ? (again && last ? (last.map + 1) % MAPS.length : (Math.random() * MAPS.length) | 0) : s.map;
  last = { map };
  const bots = s.mode === 'holdout' ? Math.min(3, s.bots) : s.bots;
  play({ mode: s.mode, map, seats: seatsFor(s.mode, bots, s.skill), me: 0, count: again ? 2.2 : 3.4 });
}
function tips() {
  const T = {
    touch: 'Left thumb: move, push up to fly. Right thumb: aim, push further to shoot.',
    keys: 'A and D to run, W or Space to fly, mouse to aim and shoot, G for dynamite.',
    pad: 'Left stick to run, A to fly, right stick to aim, RT to shoot, RB for dynamite.',
  };
  hud.note(T[input.kind], 7000);
}
const WORDS = {
  2: 'Two in a row',
  3: 'Three in a row',
  4: 'Four in a row',
  5: 'Unstoppable',
  7: 'Wanted dead or alive',
  10: 'A legend is born',
};
const events = {
  size() {
    document.documentElement.style.setProperty('--pad', String(save.set.size));
  },
  begin() {},
  count(n) {
    hud.big(n ? String(n) : 'Draw!', '', 'n');
  },
  alive() {
    $('fallen').hidden = true;
  },
  rumble(k, ms) {
    rumble(k, ms);
    if (save.set.buzz && input.kind === 'touch' && ms > 100) navigator.vibrate?.(Math.min(60, 60 * k));
  },
  hurt(d, a) {
    hud.hurt(d, a);
    if (save.set.buzz) {
      rumble(Math.min(1, d / 40), 120);
      if (input.kind === 'touch') navigator.vibrate?.(Math.min(45, 10 + d * 0.6));
    }
  },
  landed(d, head, p) {
    hud.number(d, head, p);
  },
  shot(G) {
    hud.shot(G);
  },
  got(w) {
    hud.note(w < 100 ? GUNS[w].name : EXTRA[w], 1300);
  },
  down(p, by, m) {
    const me = game.me;
    hud.feed(by, m.g, m.h, p, me);
    hud.scores();
    if (p === me) {
      save.stats.deaths++;
      $('fallen').hidden = false;
      $('fallenT').textContent = by ? `${by.name} got you` : 'That was your own doing';
      $('fallenBar').style.animation = 'none';
      void $('fallenBar').offsetWidth;
      $('fallenBar').style.animation = '';
      if (game.mode.id === 'holdout') $('fallenBar').hidden = game.lives <= 0;
      else $('fallenBar').hidden = false;
    } else if (by && by === me) {
      save.stats.kills++;
      save.stats.streak = Math.max(save.stats.streak, m.n);
      sound.play('down');
      hud.note(WORDS[m.n] ? `${WORDS[m.n]}!` : m.h ? `Clean shot on ${p.name}` : `You got ${p.name}`, 1500);
      events.rumble(0.5, 90);
    }
  },
  lives(n) {
    hud.scores();
    if (n === 0) hud.note('No lives left. Stay up!', 2600);
  },
  gold(m, was) {
    const me = game.me;
    hud.scores();
    const by = game.P[m.by];
    const mine = (p) => me && p && p.team === me.team;
    if (m.bank !== undefined) {
      const p = game.P[m.bank];
      hud.big(
        p === me ? 'Gold is home!' : mine(p) ? 'Our gold!' : 'They got one',
        `${m.points[0]} : ${m.points[1]}`,
      );
    } else if (by)
      hud.note(by === me ? 'You have the gold. Fly it to your wagon!' : mine(by) ? `${by.name} has the gold. Cover them!` : `${by.name} has the gold. Stop them!`, 2600); // prettier-ignore
    else if (was >= 0) hud.note('The gold is on the ground', 1600);
  },
  wave(n, c) {
    hud.big(`Wave ${n}`, `${c} bandits`);
    hud.scores();
    save.stats.wave = Math.max(save.stats.wave, n);
  },
  clear(n, lives) {
    hud.big('Wave cleared', lives > 1 ? `${lives} lives` : 'One life');
    hud.scores();
  },
  hurry() {
    hud.note('30 seconds left', 2400);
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
    $('fallen').hidden = true;
    const place = me ? m.table.findIndex((x) => x.seat === me.seat) + 1 : 0;
    const won =
      !!me && (m.mode === 'shootout' ? place === 1 : m.mode === 'holdout' ? m.wave >= 5 : m.win === me.team);
    save.stats.games++;
    if (won) save.stats.wins++;
    persist();
    const T = m.mode === 'holdout' ? `You held out to wave ${m.wave}` : m.mode === 'shootout' ? (won ? 'You win!' : `${m.table[0].name} wins`) : m.win < 0 ? 'A draw' : won ? 'Your posse wins!' : m.win ? 'Blue posse wins' : 'Red posse wins'; // prettier-ignore
    hud.big(T, '', 'long');
    result = { m, T, won, place };
    later(showResult, 2300);
  },
};
function showResult() {
  if (!result) return;
  const { m, T, won, place } = result;
  const mode = MODES.find((x) => x.id === m.mode);
  const me = game.me;
  $('resT').textContent = T;
  const mine = me && m.table.find((x) => x.seat === me.seat);
  $('resLine').textContent =
    m.mode === 'holdout'
      ? `${m.downed} bandits sent home. Your best is wave ${save.stats.wave}.`
      : mine
        ? `${m.mode === 'shootout' && !won ? `You came ${nth(place)}. ` : ''}${mine.kills} takedowns, best run ${mine.best}.`
        : '';
  $('resTable').replaceChildren(...table(m.table, mode, m.points, me ? me.seat : -1));
  $('resAgain').hidden = !!online;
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
      b.onclick = () => (set(v), mark());
      return b;
    }),
  );
  const mark = () => {
    for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(get())));
  };
  mark();
  return mark;
}
const HARD = [[0, 'Greenhorn'], [1, 'Gunhand'], [2, 'Outlaw']]; // prettier-ignore
const marks = [];
function cards(id, list, get, set) {
  const box = $(id);
  box.replaceChildren(
    ...list.map((o) => {
      const b = h('button', 'pickCard', o.img && pic(o.img, ''), h('b', '', o.name), h('small', '', o.line));
      b.type = 'button';
      b.dataset.v = String(o.v);
      b.onclick = () => {
        set(o.v);
        mark();
      };
      return b;
    }),
  );
  const mark = () => {
    for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(get())));
  };
  mark();
  return mark;
}
const MAPL = [...MAPS.map((m, i) => ({ v: i, name: m.name, line: m.line, img: `img/maps/${m.id}.jpg` })), { v: -1, name: 'Surprise me', line: 'A different one every time.', img: 'img/maps/any.jpg' }]; // prettier-ignore
function setup() {
  const s = save.game;
  const bots = () => {
    const hold = s.mode === 'holdout';
    $('gBotsL').textContent = hold ? 'Partners' : 'Bots';
    marks[0] = seg('gBots', (hold ? [0, 1, 2, 3] : [1, 2, 3, 5, 7]).map((n) => [n, n || 'None']), () => (hold ? Math.min(3, s.bots === 5 || s.bots === 7 ? 3 : s.bots) : s.bots), (v) => ((s.bots = v), persist())); // prettier-ignore
  };
  cards('gMode', MODES.map((m) => ({ v: m.id, name: m.name, line: m.line })), () => s.mode, (v) => ((s.mode = v), persist(), bots())); // prettier-ignore
  cards(
    'gMap',
    MAPL,
    () => s.map,
    (v) => ((s.map = v), persist()),
  );
  seg(
    'gHard',
    HARD,
    () => s.skill,
    (v) => ((s.skill = v), persist()),
  );
  bots();
}
function picker() {
  $('pRow').replaceChildren(
    ...WHO.map((w, i) => {
      const b = h('button', '', pic(face(i), '', w.name));
      b.type = 'button';
      b.onclick = () => choose(i);
      return b;
    }),
  );
  choose(save.who, true);
}
function choose(i, first) {
  save.who = i;
  persist();
  [...$('pRow').children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  $('pName').textContent = WHO[i].name;
  $('pLine').textContent = WHO[i].line;
  if (!first) {
    game.dress(i);
    sound.play('reload');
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
  seg(
    'sAssist',
    yes,
    () => s.assist,
    (v) => ((s.assist = v), persist()),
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
  touch: [['Left thumb', 'Move, up to fly, down to duck'], ['Right thumb', 'Aim, push further to shoot'], ['Buttons', 'Dynamite, other gun, reload, shovel']],
  keys: [['A D', 'Run'], ['W or Space', 'Fly'], ['S', 'Duck, drop through planks'], ['Mouse', 'Aim and shoot'], ['G or right click', 'Dynamite'], ['Q or wheel', 'Other gun'], ['R', 'Reload'], ['F', 'Shovel'], ['E', 'Take a gun'], ['Tab', 'Scores']],
  pad: [['Left stick', 'Run'], ['A or LT', 'Fly'], ['Right stick', 'Aim'], ['RT', 'Shoot'], ['RB', 'Dynamite'], ['Y', 'Other gun'], ['X', 'Reload, take'], ['B', 'Shovel']],
}; // prettier-ignore
function keysNow() {
  for (const e of document.querySelectorAll('.keys')) e.replaceChildren(...KEYS[input.kind].map(([k, t]) => h('p', '', h('kbd', '', k), h('span', '', t)))); // prettier-ignore
}

/* ---------------------------------------------------------------- online */
let online = null; // { code, room, id }
const net = new Net({
  msg: heard,
  status(s, text) {
    $('link').hidden = s !== 'reconnecting';
    if (s === 'closed') {
      if (online) quit(text || 'The room is closed.');
    }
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
  if (m.t === 'emote') {
    const p = online.room?.people.find((x) => x.pid === m.pid);
    if (p) toast(`${p.name} ${m.e}`, 1600);
    return;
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
      game.heard({ t: 'seat', s: s.seat, pid: s.pid, name: s.name, who: s.who, bot: s.bot });
    if (m.back) game.back(m.back);
    return;
  }
  online.id = m.id;
  queue = [];
  result = null;
  const ok = await play({ mode: m.mode, map: m.map, seats: m.seats, me: m.seats.findIndex((s) => s.pid === pid), pid, net, runs: online.room?.run === pid, startAt: m.startAt, back: m.back }); // prettier-ignore
  if (!ok || !online) return;
  const q = queue;
  queue = null;
  for (const x of q) game.heard(x);
}
function connect(code) {
  online = { code, room: null, id: null };
  net.connect(code, { name: save.name || WHO[save.who].name.split(' ')[0], who: save.who });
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
  const L = r.people.map((p) => {
    const e = h('li', p.away ? 'away' : '', pic(face(p.who), 'face'), h('b', '', p.name), p.pid === r.host && h('small', '', 'host'), p.wins > 0 && h('small', '', `${p.wins} won`)); // prettier-ignore
    if (host && p.pid !== pid) {
      const x = h('button', 'x', '×');
      x.setAttribute('aria-label', `Remove ${p.name}`);
      x.onclick = () => net.send({ t: 'kick', pid: p.pid });
      e.append(x);
    }
    return e;
  });
  $('people').replaceChildren(...L);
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
      'oMap',
      [...MAPS.map((m, i) => [i, m.name]), [-1, 'Surprise']],
      () => S.map,
      (v) => set({ map: v }),
    );
    seg('oBots', Array.from({ length: 9 - r.people.length }, (_, i) => [i, i || 'None']).filter((x) => x[0] < 8), () => S.bots, (v) => set({ bots: v })); // prettier-ignore
    seg(
      'oHard',
      HARD,
      () => S.skill,
      (v) => set({ skill: v }),
    );
    for (const b of $('roomSet').querySelectorAll('button')) b.disabled = !host;
    $('oLine').textContent = MODES.find((m) => m.id === S.mode).line;
  }
  $('roomGo').hidden = !host;
  $('roomGo').disabled = r.playing;
  $('roomMsg').textContent = r.playing ? 'A match is on.' : host ? (r.people.length < 2 ? 'Send the link to your friends, or start with bots.' : '') : 'The host starts the match.'; // prettier-ignore
}

/* ---------------------------------------------------------------- buttons */
const on = (id, f) => ($(id).onclick = (e) => (sound.wake(), sound.play('ui'), f(e)));
function pause() {
  if (!game || !['count', 'play'].includes(game.state) || opening < 0) return;
  $('pAgain').hidden = !!online;
  keysNow();
  hud.board(false);
  go('pause');
  if (!online) sound.jet(0, 0);
}
function resume() {
  go(null);
}
function back() {
  if (screen === 'pause') return resume();
  if (screen === 'settings') return go(after);
  if (screen === 'pick') {
    if (after === 'room')
      net.send({ t: 'me', name: save.name || WHO[save.who].name.split(' ')[0], who: save.who });
    return go(after);
  }
  if (screen === 'room') return quit('');
  if (screen === 'result') return online ? menus('room') : menus('home');
  if (screen === 'setup' || screen === 'online') return go('home');
}
for (const b of document.querySelectorAll('.back'))
  b.addEventListener('click', () => (sound.wake(), sound.play('ui'), back()));
on('bPlay', () => (setup(), go('setup')));
on('bOnline', () => {
  $('oName').value = save.name;
  $('oErr').textContent = '';
  go('online');
});
on('bWho', () => ((after = 'home'), picker(), go('pick')));
on('bSettings', () => ((after = 'home'), settings(), keysNow(), go('settings')));
on('gGo', () => solo());
on('bPause', pause);
on('pGo', resume);
on('pAgain', () => solo(true));
on('pSettings', () => ((after = 'pause'), settings(), keysNow(), go('settings')));
on('pQuit', () => (online ? quit('') : menus('home')));
on('resAgain', () => solo(true));
on('resRoom', () => menus('room'));
on('resHome', () => (online ? quit('') : menus('home')));
on('roomGo', () => net.send({ t: 'start' }));
on('roomWho', () => ((after = 'room'), picker(), go('pick')));
on('roomLink', async () => {
  const url = location.href;
  try {
    if (navigator.share && input.kind === 'touch') await navigator.share({ title: 'Rocket Rustlers', url });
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
$('score').onclick = () => hud.board($('board').hidden);
$('lostGo').onclick = () => location.reload();
addEventListener('popstate', () => {
  if (screen === null) {
    pause();
    history.pushState({ rr: 1 }, '');
  } else back();
});
input.on = (what, v) => {
  if (what === 'kind') return keysNow();
  if (what === 'menu') return screen === null ? pause() : back();
  if (what === 'scores') return hud.board(!!v);
  if (what === 'padlost') return screen === null && !online && pause();
  if (what === 'nav') return nav(v);
  if (what === 'ok') return (sound.wake(), document.activeElement?.click?.());
  if (what === 'back') return back();
  if (screen === null) game.press(what);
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
    const go = (u - x) * dx + (w - y) * dy;
    if (go < 4) continue;
    const k = go + 2.4 * Math.abs((u - x) * dy + (w - y) * dx);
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
  window.RR = { game, save, solo, sound, input }; // for the tests in the browser
  events.size();
  paint();
  await game.show(Math.max(0, save.game.map), save.who);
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
