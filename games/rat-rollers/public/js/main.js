// Rat Rollers: menus, modes and online rooms. The game itself is in round.js.
import { save, persist, cleanName, totalStars } from './store.js';
import { RATS, WHEELS } from './looks.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Hud, $, h, face, clock, nth, toast } from './hud.js';
import { LEVELS, buildLevel, buildEndless, buildDrop } from './levels.js';
import { WORLDS, worldOf } from './worlds.js';
import { LEVELS as BOTS } from './bot.js';
import { Net, pid, newCode } from './net.js';

const LOGO = `<span>Rat </span><span>R<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46" fill="#c8730f" stroke="#33150c" stroke-width="13"/><circle r="37" fill="#eaa62c"/><g fill="#a8590f"><circle cx="-19" cy="-17" r="7"/><circle cx="20" cy="-20" r="4.500"/><circle cx="24" cy="8" r="6.500"/><circle cx="-9" cy="26" r="6"/><circle cx="-28" cy="7" r="4"/><circle cx="13" cy="25" r="3.500"/></g><circle r="9" fill="#45190f"/></svg>llers</span>`;
document.querySelectorAll('.logo').forEach((e) => (e.innerHTML = LOGO));
if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

const input = new Input($('game'), save);
const sound = new Sound(save.set);
const hud = new Hud(input);
let stage, Round, Showcase;
let show = null, // the scene behind the menus
  round = null,
  last = null, // how to play the same thing again
  screen = 'boot',
  after = 'home'; // where the settings and the rat picker go back to
let timers = [];
const later = (f, ms) => timers.push(setTimeout(f, ms));

// ---------------------------------------------------------------- screens
function go(name, focus = true) {
  screen = name;
  document.body.dataset.screen = name || 'play';
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== name;
  input.on = !!round && !name;
  if (!input.on) input.release();
  $('hud').hidden = !round || name === 'result';
  if (round) round.aside = name === 'result';
  if (name === 'result') $('resAgain').hidden = !!online || round?.kind !== 'level';
  if (show) show.mode = name === 'home' ? 0 : name === 'pick' ? 1 : 2;
  if (name && name !== 'home' && !history.state?.rat) history.pushState({ rat: 1 }, '');
  if (name && focus && input.mode !== 'phone') {
    const e =
      $(name).querySelector('.main:not(:disabled):not([hidden])') ||
      $(name).querySelector('button, a, input');
    e?.focus({ preventScroll: true, focusVisible: input.mode === 'pad' });
  } else document.activeElement?.blur?.();
}
function menus(name) {
  if (round) {
    round.dispose();
    round = null;
    hud.stop();
  }
  timers.forEach(clearTimeout);
  timers = [];
  hud.tip(false);
  sound.playing = false;
  if (!show) {
    show = new Showcase(stage, input, sound, firstOf(WORLDS[save.world]));
    show.set(save.rat, save.wheel);
  }
  wake(false);
  if (name === 'home') home();
  go(name);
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
function home() {
  const n = Object.values(save.levels).filter((l) => l.stars & 1).length;
  $('hProgress').textContent = n
    ? `${n} of ${LEVELS.length} courses, ${totalStars()} of ${LEVELS.length * 3} stars`
    : `${LEVELS.length} courses in six worlds`;
  $('hEndless').textContent = save.endless ? `Your best: ${save.endless} m` : 'Three lives';
  $('hDrop').textContent = save.drops
    ? `Won ${save.drops} time${save.drops > 1 ? 's' : ''}`
    : 'Last rat up wins';
  $('hRat').textContent = RATS[save.rat].name;
  $('hRatPic').src = face(save.rat);
}

// ---------------------------------------------------------------- playing
const mine = () => ({ name: save.name || RATS[save.rat].name, rat: save.rat, wheel: save.wheel, me: true });
function rivals(n, level) {
  const L = RATS.map((_, i) => i)
    .filter((i) => i !== save.rat)
    .sort(() => Math.random() - 0.5);
  return L.slice(0, n).map((i) => ({
    name: RATS[i].name,
    rat: i,
    wheel: Math.floor(Math.random() * WHEELS.length),
    bot: level,
  }));
}
/**
 * Building a course keeps the page busy for a moment. A rolling wheel covers that: it goes on turning meanwhile, so
 * it never looks stuck, and a second tap can't start a second round.
 */
let opening = false;
function curtain(f) {
  if (opening) return;
  opening = true;
  $('curtain').hidden = false;
  let ran = false;
  const go_ = () => {
    if (ran) return;
    ran = true;
    try {
      f();
    } finally {
      opening = false;
      // up again once the first pictures are there
      const up = () => ($('curtain').hidden = true);
      requestAnimationFrame(() => requestAnimationFrame(up));
      setTimeout(up, 400);
    }
  };
  requestAnimationFrame(() => setTimeout(go_, 20));
  setTimeout(go_, 300); // (a page out of sight draws no frames)
}
function play(o, hudO, on) {
  if (o.net) return start(o, hudO, on);
  curtain(() => start(o, hudO, on));
}
function start(o, hudO, on) {
  if (show) {
    show.dispose();
    show = null;
  }
  if (round) round.dispose();
  timers.forEach(clearTimeout);
  timers = [];
  round = new Round(stage, input, sound, { real: save.set.real, ...o }, on);
  hud.start(round, hudO);
  sound.playing = true;
  wake(true);
  go(null);
  if (!save.seen || o.first) {
    hud.tip(true);
    later(() => hud.tip(false), 11000);
    save.seen = true;
    persist();
  } else hud.tip(false);
}
const count = (n) => hud.big(n ? String(n) : 'Go!');

/** The world you were in last: the menu opens there. */
function beenIn(sky) {
  save.world = WORLDS.indexOf(worldOf(sky));
}
let lastSky = '';
/** Any light of any world, but not the world of last time. */
function anySky() {
  const L = WORLDS.filter((w) => w !== worldOf(lastSky || WORLDS[save.world].skies[0]));
  const w = L[Math.floor(Math.random() * L.length)];
  return (lastSky = w.skies[Math.floor(Math.random() * w.skies.length)]);
}

function playLevel(i, again = false) {
  beenIn(LEVELS[i].sky);
  const L = LEVELS[i],
    s = save.levels[L.id] || {};
  const course = buildLevel(i);
  const splits = [];
  last = () => playLevel(i, true);
  play(
    {
      kind: 'level',
      course,
      racers: [mine()],
      count: again ? 1.3 : 3,
      first: i === 0 && !(s.stars & 1) && !again,
    },
    { best: s.best ? `best ${clock(s.best)}` : `gold ${clock(L.gold, 0)}` },
    (e, d) => {
      if (e === 'count') count(d);
      else if (e === 'go') !again && hud.note(3600, L.hint);
      else if (e === 'cheese') {
        hud.cheese(d);
        save.cheese++;
      } else if (e === 'cp') {
        splits[d.i] = d.t;
        const b = s.splits?.[d.i],
          k = b ? d.t - b : 0;
        hud.note(
          1700,
          'Checkpoint ',
          b ? [k <= 0 ? 'up' : 'dn', `${k <= 0 ? '−' : '+'}${Math.abs(k).toFixed(2)}`] : '',
        );
      } else if (e === 'finish') later(() => levelDone(i, d, splits), 1900);
    },
  );
}
function levelDone(i, c, splits) {
  const L = LEVELS[i],
    old = save.levels[L.id] || { best: 0, stars: 0, cheese: 0 };
  const time = Math.floor(c.r.time * 100) / 100,
    all = round.course.cheese.length,
    got = c.r.got.size;
  const stars = 1 | (time <= L.gold ? 2 : 0) | (got === all ? 4 : 0);
  const best = !old.best || time < old.best;
  save.levels[L.id] = {
    best: best ? time : old.best,
    stars: old.stars | stars,
    cheese: Math.max(old.cheese, got),
    splits: best ? Array.from(splits, (x) => x || 0) : old.splits || [],
  };
  persist();
  $('resT').textContent = L.name;
  // each star says what it is for
  const names = ['Finished', `Under ${clock(L.gold, 0)}`, 'All the cheese'];
  $('resStars').replaceChildren(
    ...[1, 2, 4].map((b, n) =>
      h(
        'span',
        {},
        h('i', { class: `star${stars & b ? ' on' : ''}`, style: `animation-delay:${0.15 + n * 0.28}s` }),
        h('small', {}, names[n]),
      ),
    ),
  );
  [1, 2, 4].forEach(
    (b, n) => stars & b && later(() => screen === 'result' && sound.play('star'), 200 + n * 280),
  );
  $('resLine').textContent =
    `${clock(time)}${best && old.best ? ', a new best!' : ''}\n${got} of ${all} cheese`;
  $('resTable').replaceChildren();
  unlocked(got);
  const next = i + 1 < LEVELS.length;
  button(
    'resNext',
    next ? 'Next course' : 'All courses',
    next ? () => playLevel(i + 1) : () => curtain(() => (levelList(), menus('levels'))),
  );
  go('result');
}
/** Tells you about a wheel this round's cheese has paid for. */
function unlocked(got) {
  const w = WHEELS.find((q) => q.cost && save.cheese >= q.cost && save.cheese - got < q.cost);
  $('resNew').textContent = w ? `New wheel: ${w.name}!` : '';
}
function button(id, label, f) {
  const e = $(id);
  e.firstElementChild.textContent = label;
  e.onclick = f;
}

function playRace() {
  const { bots, hard } = save.race;
  const level = save.race.level < 0 ? Math.floor(Math.random() * LEVELS.length) : save.race.level;
  const L = LEVELS[level];
  beenIn(L.sky);
  last = playRace;
  const racers = [...rivals(bots, hard), mine()].sort(() => Math.random() - 0.5);
  play(
    { kind: 'race', course: buildLevel(level), racers, seed: (Math.random() * 1e6) | 0, count: 3.4 },
    {},
    (e, d) => {
      if (e === 'count') count(d);
      else if (e === 'go') hud.note(2200, L.name);
      else if (e === 'cp') hud.note(1300, 'Checkpoint');
      else if (e === 'cheese') save.cheese++;
      else if (e === 'finish' && d.me) {
        const n = round.order().indexOf(d) + 1;
        hud.big(`${n}${nth(n)}`);
        if (n === 1 && bots) save.wins++;
        persist();
        later(() => raceDone(d, n), 2100);
      }
    },
  );
}
function raceDone(d, n) {
  $('resT').textContent = n === 1 ? 'You won!' : `You came ${n}${nth(n)}`;
  $('resStars').replaceChildren();
  $('resLine').textContent = '';
  const fill = () => {
    if (screen !== 'result' || !round) return;
    table(
      round.order().map((c) => ({
        rat: c.rat,
        name: c.name,
        me: c.me,
        right: c.r.done
          ? clock(c.r.time)
          : `${Math.min(99, Math.floor((c.r.s / round.course.end.s) * 100))}%`,
      })),
    );
    later(fill, 400);
  };
  unlocked(d.r.got.size);
  button('resNext', 'Race again', playRace);
  go('result');
  fill();
}
const table = (rows) =>
  $('resTable').replaceChildren(
    ...rows.map((r, i) =>
      h(
        'li',
        { class: r.me ? 'me' : '' },
        h('b', {}, String(i + 1)),
        h('img', { src: face(r.rat), alt: '' }),
        h('span', {}, r.name),
        h('b', {}, r.right),
      ),
    ),
  );

function playEndless() {
  last = playEndless;
  // a new world each time: the seed decides which
  let seed;
  do seed = ((Math.random() * 99991) | 0) + 1;
  while (WORLDS[seed % WORLDS.length] === worldOf(lastSky));
  const course = buildEndless(seed);
  lastSky = course.sky;
  play(
    { kind: 'endless', course, racers: [mine()], lives: 3, count: 2.2 },
    { best: save.endless ? `best ${save.endless} m` : '' },
    (e, d) => {
      if (e === 'count') count(d);
      else if (e === 'cheese') save.cheese++;
      else if (e === 'fall' && d) hud.note(1800, d === 1 ? 'Last life' : `${d} lives left`);
      else if (e === 'over')
        later(() => {
          const got = round.me.r.got.size,
            top = d.dist > save.endless;
          $('resT').textContent = `${d.dist} m`;
          $('resStars').replaceChildren();
          $('resTable').replaceChildren();
          $('resLine').textContent =
            top && save.endless
              ? 'Further than ever before!'
              : save.endless
                ? `Your best is ${Math.max(save.endless, d.dist)} m`
                : `${got} cheese on the way`;
          save.endless = Math.max(save.endless, d.dist);
          persist();
          unlocked(got);
          button('resNext', 'Roll again', playEndless);
          go('result');
        }, 900);
    },
  );
}

function playDrop() {
  last = playDrop;
  const racers = [...rivals(stage.hi ? 7 : 5, save.race.hard), mine()].sort(() => Math.random() - 0.5);
  let shown = false;
  const done = (n) => {
    if (shown) return;
    shown = true;
    if (n === 1) save.drops++;
    persist();
    later(
      () => {
        $('resT').textContent = n === 1 ? 'Last rat rolling!' : `${n}${nth(n)} of ${racers.length}`;
        $('resStars').replaceChildren();
        $('resLine').textContent = '';
        $('resNew').textContent = '';
        const fill = () => {
          if (screen !== 'result' || !round) return;
          table(
            round.order().map((c) => ({
              rat: c.rat,
              name: c.name,
              me: c.me,
              right: c.outAt ? clock(c.outAt, 1) : 'rolling',
            })),
          );
          later(fill, 400);
        };
        button('resNext', 'Drop again', playDrop);
        go('result');
        fill();
      },
      n === 1 ? 2600 : 900,
    );
  };
  play(
    { kind: 'drop', course: buildDrop(anySky()), racers, seed: (Math.random() * 1e6) | 0, count: 3.4 },
    {},
    (e, d) => {
      if (e === 'count') count(d);
      else if (e === 'go') hud.note(3600, 'Crackers hold you once. Keep moving!');
      else if (e === 'out') {
        const left = round.racers.filter((c) => c.r.st !== 'out').length;
        if (d.me) {
          sound.play('lose');
          round.watch();
          done(left + 1);
        } else if (left > 1) hud.note(1300, `${d.name} is out`);
      } else if (e === 'over' && round.me.r.st !== 'out' && round.me.r.st !== 'fall') done(1);
    },
  );
}

// ---------------------------------------------------------------- pause
function pause() {
  if (screen === 'pause') return resume();
  if (screen === 'settings' || screen === 'pick') return back();
  if (!round || screen) return screen !== 'home' && screen !== 'boot' && screen !== 'result' && back();
  if (round.me?.r.done || round.over) return;
  round.paused = true;
  $('pauseT').textContent = online ? 'Still rolling' : 'Paused';
  $('pAgain').hidden = !!online;
  $('pQuit').firstElementChild.textContent = online ? 'Leave the room' : 'Quit';
  keys($('keys'));
  go('pause');
}
function resume() {
  if (!round) return;
  round.paused = false;
  go(null);
}
function keys(e) {
  const rows =
    input.mode === 'phone'
      ? [
          ['Left side', 'roll'],
          ['Up arrow', 'jump, hold for higher'],
          ['Double arrow', 'dash and shove'],
          ['Tongue', 'tease the rat next to you'],
          ['Drag right side', 'look round'],
        ]
      : input.mode === 'pad'
        ? [
            ['Left stick', 'roll'],
            ['A', 'jump, hold for higher'],
            ['X or RT', 'dash and shove'],
            ['B', 'tease the rat next to you'],
            ['Right stick', 'look round'],
            ['Y', 'back to the checkpoint'],
          ]
        : [
            ['W A S D', 'roll (or the arrows)'],
            ['Space', 'jump, hold for higher'],
            ['Shift', 'dash and shove'],
            ['E', 'tease the rat next to you'],
            ['Drag', 'look round'],
            ['R', 'back to the checkpoint'],
            ['Esc', 'pause'],
          ];
  e.replaceChildren(...rows.flatMap(([a, b]) => [h('b', {}, a), h('span', {}, b)]));
}
function back() {
  sound.play('click');
  if (screen === 'settings' || screen === 'pick') {
    if (screen === 'pick') sendMe();
    const to = after;
    after = 'home';
    if (to === 'home') home();
    if (to === 'room') drawRoom();
    return go(to);
  }
  if (screen === 'room' || (screen === 'online' && online)) return leaveRoom();
  if (screen === 'pause') return resume();
  if (screen === 'result') return quit();
  home();
  go('home');
}
function quit() {
  persist();
  if (online) return leaveRoom();
  curtain(() => menus('home'));
}

// ---------------------------------------------------------------- choosing a rat and a wheel
let tab = 'rat';
function openPick(from) {
  after = from;
  tab = 'rat';
  drawPick();
  go('pick');
  $('pRow').querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
const open = (i) => save.cheese >= WHEELS[i].cost;
function drawPick() {
  $('tabRat').setAttribute('aria-selected', tab === 'rat');
  $('tabWheel').setAttribute('aria-selected', tab === 'wheel');
  const L = tab === 'rat' ? RATS : WHEELS;
  $('pRow').replaceChildren(
    ...L.map((q, i) => {
      const locked = tab === 'wheel' && !open(i);
      const b = h(
        'button',
        {
          'aria-pressed': String(i === save[tab]),
          'aria-label': locked ? `${q.name}, needs ${q.cost} cheese` : q.name,
          class: locked ? 'locked' : '',
          onclick: () => pick(i),
        },
        h('img', { src: tab === 'rat' ? face(i) : `img/wheels/${q.id}.webp`, alt: '', draggable: false }),
      );
      if (locked) b.dataset.need = `${q.cost} cheese`;
      return b;
    }),
  );
  who(save[tab]);
}
function who(i) {
  const q = (tab === 'rat' ? RATS : WHEELS)[i];
  $('pName').textContent = q.name;
  $('pLine').textContent =
    tab === 'rat'
      ? q.line
      : open(i)
        ? `You have collected ${save.cheese} cheese so far`
        : `Collect ${q.cost - save.cheese} more cheese to roll on this one`;
  $('pOkT').textContent = `Roll with ${RATS[save.rat].name}`;
}
function pick(i) {
  sound.play('click');
  if (tab === 'wheel' && !open(i)) {
    who(i);
    show?.set(save.rat, i); // you may look
    return;
  }
  save[tab] = i;
  persist();
  if (tab === 'rat') sound.squeak?.(1.05, 0.09, sound.ac ? 0.12 : 0);
  show?.set(save.rat, save.wheel);
  for (const [n, b] of [...$('pRow').children].entries()) b.setAttribute('aria-pressed', n === i);
  who(i);
}

const starsOf = (L) => {
  const n = save.levels[L.id]?.stars || 0;
  return (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
};
function levelList() {
  $('lStars').textContent = `${totalStars()} / ${LEVELS.length * 3} stars`;
  const own = (w) => LEVELS.map((L, i) => [L, i]).filter(([L]) => worldOf(L.sky) === w);
  $('lWorlds').replaceChildren(
    ...WORLDS.map((w, n) =>
      h(
        'button',
        {
          'aria-pressed': String(n === save.world),
          style: `background-image:url(img/worlds/${w.id}.webp)`,
          onclick: () => {
            sound.play('click');
            save.world = n;
            persist();
            levelList();
            $('lWorlds').children[n].focus({ preventScroll: true, focusVisible: input.mode === 'pad' });
          },
        },
        h('b', {}, w.name),
        h('small', {}, `${own(w).reduce((a, [L]) => a + starsOf(L), 0)} / ${own(w).length * 3}`),
      ),
    ),
  );
  // (only the row of worlds may move, not the page behind it)
  const at = $('lWorlds').children[save.world];
  setTimeout(
    () => ($('lWorlds').scrollLeft = at.offsetLeft - ($('lWorlds').clientWidth - at.offsetWidth) / 2),
  );
  $('lLine').textContent = WORLDS[save.world].line;
  $('lGrid').replaceChildren(
    ...own(WORLDS[save.world]).map(([L, i], n) => {
      const s = save.levels[L.id];
      return h(
        'button',
        { class: `level ${L.sky}`, onclick: () => (sound.play('click'), playLevel(i)) },
        h('em', {}, String(n + 1)),
        h('b', {}, L.name),
        h(
          'div',
          {},
          h(
            'div',
            { class: 'stars' },
            ...[1, 2, 4].map((b) => h('i', { class: `star${s && s.stars & b ? ' on' : ''}` })),
          ),
          h('small', {}, s?.best ? clock(s.best) : `gold ${clock(L.gold, 0)}`),
        ),
      );
    }),
  );
}

// ---------------------------------------------------------------- settings
/** A row of choices. opts: [[value, label], ...] */
function seg(id, opts, get, set) {
  const e = $(id);
  const draw = () => {
    const v = get();
    [...e.children].forEach((b, i) => b.setAttribute('aria-pressed', opts[i][0] === v));
  };
  e.replaceChildren(
    ...opts.map(([v, t]) =>
      h('button', { type: 'button', onclick: () => (sound.play('click'), set(v), draw()) }, t),
    ),
  );
  draw();
  return draw;
}
function settings(from) {
  after = from;
  const s = save.set;
  $('sSound').value = s.sound;
  $('sMusic').value = s.music;
  $('sLook').value = s.look;
  const bal = () =>
    ($('sBalT').textContent = s.real ? 'It can tip over: steer to save it' : 'The wheel helps you stay up');
  seg(
    'sBal',
    [
      [false, 'Relaxed'],
      [true, 'Real'],
    ],
    () => s.real,
    (v) => {
      s.real = v;
      if (round?.me) round.me.r.real = v;
      bal();
      persist();
    },
  );
  bal();
  seg(
    'sGfx',
    [
      ['auto', 'Auto'],
      ['high', 'High'],
      ['fast', 'Fast'],
    ],
    () => s.gfx,
    (v) => {
      if (v === s.gfx) return;
      if (round) return toast('Finish or quit this round first');
      s.gfx = v;
      persist();
      location.reload();
    },
  );
  seg(
    'sBuzz',
    [
      [true, 'On'],
      [false, 'Off'],
    ],
    () => s.buzz,
    (v) => {
      s.buzz = v;
      persist();
      input.buzz(30);
    },
  );
  const flip = $('sFlip');
  flip.replaceChildren(
    ...[
      ['flipX', 'Left / right'],
      ['flipY', 'Up / down'],
    ].map(([k, t]) => {
      const b = h(
        'button',
        {
          type: 'button',
          'aria-pressed': String(s[k]),
          onclick: () => (
            (s[k] = !s[k]),
            b.setAttribute('aria-pressed', s[k]),
            sound.play('click'),
            persist()
          ),
        },
        t,
      );
      return b;
    }),
  );
  keys($('keys2'));
  go('settings');
}
for (const [id, k] of [
  ['sSound', 'sound'],
  ['sMusic', 'music'],
  ['sLook', 'look'],
]) {
  $(id).addEventListener('input', (e) => {
    save.set[k] = +e.target.value;
    sound.levels();
  });
  $(id).addEventListener('change', () => (persist(), k === 'sound' && sound.play('cheese')));
}

// ---------------------------------------------------------------- online
let online = null, // { code, room, id, seats }
  net = null;
const amHost = () => online?.room?.host === pid;
const runBots = () => online?.room?.run === pid; // this device moves the bots
function join(code) {
  save.name = cleanName($('oName').value);
  persist();
  $('oErr').textContent = '';
  const me = mine();
  online = { code, room: null, id: null, seats: null };
  net ||= new Net({ msg: onNet, status: onStatus });
  net.connect(code, { name: me.name, rat: me.rat, wheel: me.wheel });
  $('roomCode').textContent = code;
  toast('Knocking on the door…', 1500);
}
function sendMe() {
  if (!online) return;
  const m = mine();
  net.hello = { name: m.name, rat: m.rat, wheel: m.wheel };
  net.send({ t: 'me', ...net.hello });
}
function leaveRoom(msg) {
  net?.leave();
  online = null;
  $('emotes').hidden = true;
  if (location.search) history.replaceState(history.state, '', location.pathname);
  menus(msg ? 'online' : 'home');
  $('oErr').textContent = msg || '';
}
function onStatus(s, text) {
  if (!online) return;
  if (s === 'reconnecting') toast('Connection lost. Trying again…', 4000);
  else if (s === 'closed') leaveRoom(online.err || text || 'The room closed the connection.');
}
function link() {
  return `${location.origin}${location.pathname}?room=${online.code}`;
}
function onNet(m) {
  if (!online) return;
  switch (m.t) {
    case 'err':
      if (m.fatal) online.err = m.m;
      else toast(m.m);
      return;
    case 'room': {
      const first = !online.room;
      online.room = m;
      if (first && !round) {
        if (!location.search.includes(online.code))
          history.replaceState(history.state, '', `?room=${online.code}`);
        go('room');
      }
      if (!m.playing && online.id) {
        // the room has forgotten this round (its server started afresh, or it ended while the line was down)
        online.id = null;
        toast('That round is over. Start another one.', 4000);
        $('emotes').hidden = true;
        menus('room');
      }
      claim();
      if (screen === 'room') drawRoom();
      return;
    }
    case 'wait':
      online.wait = true;
      if (screen === 'room') drawRoom();
      return;
    case 'go':
      return startOnline(m);
    case 's':
      if (round && online.id) for (const [seat, a] of m.r) round.onState(seat, a);
      return;
    case 'push':
      return round && online.id && round.onPush(m.to, m);
    case 'bleh':
      return round && online.id && round.onBleh(m.seat, m.to);
    case 'c':
      return round && online.id && round.onCrack(m);
    case 'fin':
      return round && online.id && round.onFinish(m.seat, m.at);
    case 'out':
      return round && online.id && round.onOut(m.seat, m.at);
    case 'last':
      if (round && !round.me?.r.done) hud.note(4000, `${Math.round(m.ms / 1000)} seconds to get home!`);
      return;
    case 'bot': {
      const s = online.seats?.find((q) => q.seat === m.seat);
      if (s) s.pid = null;
      return claim();
    }
    case 'seat': {
      // someone is back and gets their rat from the bot again
      const s = online.seats?.find((q) => q.seat === m.seat);
      if (s) s.pid = m.pid;
      if (m.pid === pid) round?.regain(m.seat, m);
      return claim();
    }
    case 'emote': {
      const s = online.seats?.find((q) => q.pid === m.pid);
      if (round && s) hud.emote(s.seat, m.e);
      else if (screen === 'room') {
        const p = online.room?.people.find((q) => q.pid === m.pid);
        if (p) toast(`${p.name} ${m.e}`, 1500);
      }
      return;
    }
    case 'end':
      return endOnline(m);
  }
}
/** Hands every rat to the device that moves it now. */
function claim() {
  if (!round || !online?.seats || !online.id) return;
  for (const s of online.seats) !s.pid && runBots() ? round.takeOver(s.seat) : round.release(s.seat);
}
function startOnline(m) {
  online.wait = false;
  if (online.id === m.id && round) {
    // back after a dropped line, in the same round
    online.seats = m.seats;
    catchUp(m.back, true);
    return claim();
  }
  online.id = m.id;
  online.seats = m.seats;
  const drop = m.mode === 'drop';
  const racers = m.seats.map((s) => ({
    seat: s.seat,
    name: s.name,
    rat: s.rat,
    wheel: s.wheel,
    me: s.pid === pid,
    bot: s.bot,
    remote: s.pid ? s.pid !== pid : !runBots(),
  }));
  play(
    {
      kind: drop ? 'drop' : 'race',
      course: drop ? buildDrop(LEVELS[m.level]?.sky) : buildLevel(m.level),
      racers,
      net: { now: () => net.now(), startAt: m.startAt, send: (o) => net.send(o) },
    },
    {},
    (e, d) => {
      if (e === 'count') count(d);
      else if (e === 'go')
        hud.note(2600, drop ? 'Crackers hold you once. Keep moving!' : LEVELS[m.level].name);
      else if (e === 'cp') hud.note(1300, 'Checkpoint');
      else if (e === 'cheese') save.cheese++;
      else if (e === 'finish') {
        const n = round.order().indexOf(d) + 1;
        if (d.me) hud.big(`${n}${nth(n)}`);
        else if (!round.me?.r.done) hud.note(1800, `${d.name} is home, ${n}${nth(n)}`);
        if (d.me) later(watching, 3200);
      } else if (e === 'watch') $('wName').textContent = `Watching ${d.name}`;
      else if (e === 'out') {
        if (d.me) {
          sound.play('lose');
          later(watching, 900);
        } else hud.note(1300, `${d.name} is out`);
      }
    },
  );
  $('emotes').hidden = false;
  catchUp(m.back);
}
function catchUp(b, same) {
  if (!b || !round) return;
  for (const [p, n, at] of b.cracks) round.onCrack({ p, n, at }, true);
  for (const s of b.seats) {
    if (s.last) {
      round.onState(s.seat, s.last);
      // (your own rat only stayed where it was if the page did too, and no bot rolled it on)
      const mine = round.me?.seat === s.seat;
      if (mine && (!same || b.lent)) round.regain(s.seat, s);
      else if (!mine && !same) round.resume(s.seat, s.last);
    }
    if (s.time) round.onFinish(s.seat, s.time);
    if (s.out) round.onOut(s.seat, s.out);
  }
}
/** Finished or fallen: watch the others until the round is over. */
function watching() {
  if (!round || !online?.id) return;
  const c = round.watch();
  $('watch').hidden = !c;
  if (c) $('wName').textContent = `Watching ${c.name}`;
}
function endOnline(m) {
  if (online.id !== m.id) return;
  online.id = null;
  if (round) round.quietNet = true;
  const me = m.table.findIndex((r) => r.pid === pid);
  const finish = () => {
    if (!online) return;
    $('watch').hidden = true;
    $('emotes').hidden = true;
    // back from the others to your own rat, or to the one that is still up
    if (round)
      round.focus = round.racers.find((c) => (m.mode === 'race' ? c.me : c.r.st !== 'out')) || round.focus;
    $('resT').textContent =
      me === 0 ? 'You won!' : me > 0 ? `You came ${me + 1}${nth(me + 1)}` : 'Round over';
    $('resStars').replaceChildren();
    $('resNew').textContent = '';
    $('resLine').textContent = '';
    table(
      m.table.map((r) => ({
        rat: r.rat,
        name: r.name,
        me: r.pid === pid,
        right: `${m.mode === 'race' ? (r.time ? clock(r.time) : 'not home') : r.time ? clock(r.time, 1) : 'last up'}  +${r.pts}`,
      })),
    );
    button('resNext', 'Back to the room', () => {
      menus('room');
      drawRoom();
    });
    go('result');
  };
  if (me === 0) {
    sound.play('win');
    if (round?.me) round.stage.fx.confetti(round.me.r.x, round.me.r.y + 2, round.me.r.z, 120, 3);
    save.wins++;
  }
  persist();
  later(finish, 1500);
}
let copied = 0;
function drawRoom() {
  const r = online?.room;
  if (!r) return;
  const host = amHost();
  $('people').replaceChildren(
    ...r.people.map((p) =>
      h(
        'li',
        { class: `${p.pid === pid ? 'me' : ''} ${p.gone ? 'gone' : ''}` },
        h('img', { src: face(p.rat), alt: '' }),
        h('b', {}, p.name),
        h(
          'i',
          {},
          `${p.away ? 'away' : p.pid === r.host ? 'host' : ''}${p.pts ? ` ${p.pts} pts` : ''}`.trim(),
        ),
        host && p.pid !== pid && !r.playing
          ? h('button', { onclick: () => net.send({ t: 'kick', pid: p.pid }) }, 'Remove')
          : null,
      ),
    ),
    ...(r.people.length < 2 ? [h('li', { class: 'free' }, 'Send the link to a friend')] : []),
  );
  const set = (o) => host && net.send({ t: 'set', ...r.set, ...o });
  const lockAll = (id) => [...$(id).children].forEach((b) => (b.disabled = !host));
  seg(
    'oMode',
    [
      ['race', 'Race'],
      ['drop', 'Cracker Drop'],
    ],
    () => r.set.mode,
    (v) => set({ mode: v }),
  );
  seg(
    'oBots',
    [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n, String(n)]),
    () => r.set.bots,
    (v) => set({ bots: v }),
  );
  seg(
    'oHard',
    BOTS.map((b, i) => [i, b.name]),
    () => r.set.hard,
    (v) => set({ hard: v }),
  );
  ['oMode', 'oBots', 'oHard'].forEach(lockAll);
  [...$('oBots').children].forEach((b, i) => (b.disabled ||= i > 8 - r.people.length));
  const drop = r.set.mode === 'drop';
  if ($('oLevel').dataset.for !== r.set.mode) {
    $('oLevel').dataset.for = r.set.mode;
    $('oLevel').replaceChildren(...choices('Surprise us', drop));
    $('oLevelL').textContent = drop ? 'World' : 'Course';
  }
  $('oLevel').value = drop && r.set.level >= 0 ? firstOf(worldOf(LEVELS[r.set.level].sky)) : r.set.level;
  $('oLevel').disabled = !host;
  $('oHardF').hidden = !r.set.bots;
  const enough = r.people.filter((p) => !p.gone).length + r.set.bots > 1;
  $('roomGo').disabled = !host || r.playing || !enough;
  $('roomGo').firstElementChild.textContent = r.playing
    ? 'Round running…'
    : host
      ? 'Start'
      : 'Waiting for the host';
  $('roomMsg').textContent = r.playing
    ? 'A round is on. You are in from the next one.'
    : !enough
      ? 'You need at least one more rat: a friend or a bot.'
      : host && r.people.length < 2 && !copied
        ? 'Friends join with the link or the code.'
        : '';
}

// ---------------------------------------------------------------- wiring
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-go]');
  if (b) {
    sound.play('click');
    const to = b.dataset.go;
    if (to === 'levels') levelList();
    if (to === 'race') raceForm();
    if (to === 'online') {
      $('oName').value = save.name;
      $('oErr').textContent = '';
    }
    if (to === 'pick') return openPick('home');
    return go(to);
  }
  if (e.target.closest?.('.back')) back();
});
function raceForm() {
  seg(
    'rBots',
    [1, 2, 3, 5, 7].map((n) => [n, String(n)]),
    () => save.race.bots,
    (v) => (save.race.bots = v),
  );
  seg(
    'rHard',
    BOTS.map((b, i) => [i, b.name]),
    () => save.race.hard,
    (v) => (save.race.hard = v),
  );
  $('rLevel').value = save.race.level;
}
/** All courses, world by world; or for Cracker Drop just the worlds (each stands for its first course). */
const firstOf = (w) => LEVELS.findIndex((L) => worldOf(L.sky) === w);
const choices = (any, drop) => [
  h('option', { value: '-1' }, any),
  ...WORLDS.map((w) =>
    drop
      ? h('option', { value: String(firstOf(w)) }, w.name)
      : h(
          'optgroup',
          { label: w.name },
          ...LEVELS.map((L, i) => [L, i])
            .filter(([L]) => worldOf(L.sky) === w)
            .map(([L, i]) => h('option', { value: String(i) }, L.name)),
        ),
  ),
];
$('rLevel').append(...choices('Surprise me'));
$('rLevel').onchange = (e) => (save.race.level = +e.target.value);
$('oLevel').onchange = (e) => net.send({ t: 'set', ...online.room.set, level: +e.target.value });
$('rGo').onclick = () => (persist(), playRace());
$('bEndless').onclick = () => playEndless();
$('bDrop').onclick = () => playDrop();
$('bSettings').onclick = () => settings('home');
$('bPause').onclick = () => pause();
$('pGo').onclick = () => resume();
$('pAgain').onclick = () => last?.();
$('pSettings').onclick = () => settings('pause');
$('pQuit').onclick = () => quit();
$('resAgain').onclick = () => last?.();
$('resHome').onclick = () => quit();
$('tabRat').onclick = () => ((tab = 'rat'), show?.set(save.rat, save.wheel), drawPick());
$('tabWheel').onclick = () => ((tab = 'wheel'), drawPick());
$('oNew').onclick = () => join(newCode());
$('oJoin').onsubmit = (e) => {
  e.preventDefault();
  // a whole invite link may be pasted too
  const c = ($('oCode').value.match(/room=([A-Za-z0-9]{4,8})/)?.[1] || $('oCode').value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (c.length < 4 || c.length > 8) return ($('oErr').textContent = 'A room code has 5 letters or numbers.');
  join(c);
};
$('oCode').maxLength = 200;
$('roomLeave').onclick = () => leaveRoom();
$('roomRat').onclick = () => openPick('room');
$('roomGo').onclick = () => net.send({ t: 'start' });
$('roomLink').onclick = async () => {
  copied = 1;
  if (input.touch && navigator.share) {
    try {
      return await navigator.share({ title: 'Rat Rollers', text: 'Come and roll with me!', url: link() });
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(link());
    toast('Link copied. Send it to your friends.');
  } catch {
    toast(link(), 9000);
  }
};
$('wPrev').onclick = () => ($('wName').textContent = `Watching ${round?.watch(-1)?.name || ''}`);
$('wNext').onclick = () => ($('wName').textContent = `Watching ${round?.watch(1)?.name || ''}`);
const EMOTES = ['👋', '😂', '😱', '🧀', '❤️', '😎'];
$('emotes').append(
  ...EMOTES.map((e, i) =>
    h(
      'button',
      { 'aria-label': `Send ${e} (key ${i + 1})`, tabIndex: -1, onclick: () => net?.send({ t: 'emote', e }) },
      e,
    ),
  ),
);
addEventListener('keydown', (e) => {
  const n = /^Digit([1-6])$/.exec(e.code)?.[1];
  if (n && online?.id && !screen) net.send({ t: 'emote', e: EMOTES[n - 1] });
  if (e.code === 'KeyE' && !round && show && (screen === 'home' || screen === 'pick') && !e.repeat)
    show.tease();
});

input.cb = {
  pause,
  respawn: () => round && !screen && round.backToCheckpoint(),
  mode: (m) => {
    document.body.dataset.input = m;
    if (!$('tip').hidden) hud.tip(true);
  },
  menu(d) {
    if (!screen || screen === 'boot') return;
    if (d === 'back') return screen !== 'home' && back();
    const e = document.activeElement,
      in_ = $(screen).contains(e) ? e : null;
    if (d === 'ok') return in_?.click();
    if (in_?.matches('input[type=range]') && (d === 'left' || d === 'right')) {
      in_.value = +in_.value + (d === 'left' ? -1 : 1) * (+in_.step || 1);
      in_.dispatchEvent(new Event('input'));
      return in_.dispatchEvent(new Event('change'));
    }
    if (in_?.matches('select') && (d === 'left' || d === 'right') && !in_.disabled) {
      in_.selectedIndex = Math.max(0, Math.min(in_.length - 1, in_.selectedIndex + (d === 'left' ? -1 : 1)));
      return in_.dispatchEvent(new Event('change'));
    }
    const all = [...$(screen).querySelectorAll('button, a, select, input')].filter(
      (q) => !q.disabled && q.offsetParent !== null,
    );
    if (!in_) return all[0]?.focus({ focusVisible: true });
    // the nearest one that way
    const a = in_.getBoundingClientRect(),
      ax = a.left + a.width / 2,
      ay = a.top + a.height / 2;
    let best = null,
      top = Infinity;
    for (const q of all) {
      if (q === in_) continue;
      const b = q.getBoundingClientRect(),
        dx = b.left + b.width / 2 - ax,
        dy = b.top + b.height / 2 - ay;
      const [f, s] = d === 'up' ? [-dy, dx] : d === 'down' ? [dy, dx] : d === 'left' ? [-dx, dy] : [dx, dy];
      if (f < 4) continue;
      const k = f + Math.abs(s) * 1.7;
      if (k < top) {
        top = k;
        best = q;
      }
    }
    best?.focus({ focusVisible: true });
    best?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  },
};
document.body.dataset.input = input.mode;
// turning the rat round with a finger or the mouse
{
  let id = null,
    x = 0,
    x0 = 0;
  const el = $('game');
  el.addEventListener('pointerdown', (e) => {
    if (show && !round && screen === 'home') show.tease();
    if (show && screen === 'pick') {
      id = e.pointerId;
      x = x0 = e.clientX;
      show.dragging = true;
      el.setPointerCapture(id);
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === id && show) {
      show.spin += (e.clientX - x) * 0.011;
      x = e.clientX;
    }
  });
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    if (show) {
      show.dragging = false;
      if (Math.abs(e.clientX - x0) < 8) show.tease(); // a tap, not a turn
    }
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
addEventListener('popstate', () => {
  // the phone's back button works like the back button here
  if (screen === 'home' || screen === 'boot') return;
  if (!screen) pause();
  else back();
  if (screen !== 'home') history.pushState({ rat: 1 }, '');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (round && !screen && !online) pause();
    persist();
  } else if (round && !screen) wake(true);
});
addEventListener('pagehide', persist);

// ---------------------------------------------------------------- start
let then = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - then;
  then = now;
  const dt = Math.min(0.25, Math.max(0.001, ms / 1000));
  input.pollPad(dt);
  if (round) {
    round.frame(dt);
    hud.frame(dt);
  } else if (show) show.frame(Math.min(dt, 0.05));
  stage.pace(ms);
}
/** Whether this page has already reloaded itself once; remembers the new answer. */
function again(v) {
  try {
    const old = sessionStorage.getItem('rat-rollers-again');
    sessionStorage.setItem('rat-rollers-again', v);
    return !!old;
  } catch {
    return true;
  }
}
async function boot() {
  try {
    // the lettering is painted onto the wheels, so wait for it a moment
    await Promise.race([
      document.fonts?.load?.('800 90px Grandstander').catch(() => {}),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
    const [a, b, c] = await Promise.all([
      import('./stage.js'),
      import('./round.js'),
      import('./showcase.js'),
    ]);
    Round = b.Round;
    Showcase = c.Showcase;
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    stage = new a.Stage($('game'), save.set.gfx);
    stage.onLost = () => {
      $('bootMsg').textContent = 'The graphics stopped. Reload the page to go on.';
      go('boot');
    };
    if (!open(save.wheel)) save.wheel = 0;
    menus('home');
    then = performance.now();
    requestAnimationFrame(loop);
    again('');
    const code = new URLSearchParams(location.search).get('room');
    if (code && /^[A-Za-z0-9]{4,8}$/.test(code)) {
      $('oName').value = save.name;
      $('oCode').value = code.toUpperCase();
      go('online');
      if (save.name) join(code.toUpperCase());
      else $('oErr').textContent = 'Pick a name, then press Join.';
    }
  } catch (e) {
    console.error(e);
    const cut = /import|fetch|module/i.test(e?.message || ''); // a file that did not arrive
    if (cut && navigator.onLine !== false && !again('1')) return setTimeout(() => location.reload(), 700);
    again('');
    $('bootMsg').textContent =
      navigator.onLine === false
        ? 'You are offline. Connect and reload the page.'
        : cut
          ? 'The game did not load fully. Check your connection and reload the page.'
          : 'This device could not start the 3D graphics. Try another browser, or reload.';
  }
}
window.__rr = {
  get opening() {
    return opening;
  },
  get round() {
    return round;
  },
  get stage() {
    return stage;
  },
  get show() {
    return show;
  },
  save,
  input,
};
boot();
