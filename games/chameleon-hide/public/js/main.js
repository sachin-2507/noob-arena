// Everything around the game: menus, the room, the texts on screen, and the clock that drives it all.
import {
  BODY_TYPES,
  FIRE_DELAY,
  MAPS,
  MAX_CLONES,
  MAX_PLAYERS,
  MODES,
  SIZES,
  TIPS,
  clamp,
  cleanCode,
  cleanName,
  cleanRules,
  modeOf,
  newCode,
} from './logic.js';
import { Game } from './game.js';
import { Controls } from './controls.js';
import { PaintPanel } from './paintpanel.js';
import { PoseWheel, bodyPictures } from './posewheel.js';
import { Net } from './net.js';
import { LOW } from './scene.js';
import * as M from './match.js';
import { persist, recordRound, save } from './store.js';
import { setVolume, sfx, unlockAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const clock = (s) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const pick = (l) => l[Math.floor(Math.random() * l.length)];

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

/* ---------- the screens ---------- */

const SHEETS = ['rules', 'body', 'join', 'options', 'pause', 'how'];
let sheets = []; // open ones, the top one last
const ui = {
  dev: matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb',
  picking: false,
  bare: false, // Ctrl+Shift+H
  showRanks: true,
  get busy() {
    return sheets.length > 0 || !$('loading').hidden || ui.wheel.open;
  },
  get watching() {
    return game.view === 'watch';
  },
  device(d) {
    if (d === ui.dev) return;
    ui.dev = d;
    ui.refresh();
  },

  open(id) {
    if (sheets.includes(id)) return;
    sheets.push(id);
    $(id).hidden = false;
    controls.letGo();
    controls.unlock();
    sfx.click();
    const first = $(id).querySelector('button.main, input, button');
    if (ui.dev === 'pad') first?.focus();
    ui.refresh();
  },
  close(id = sheets.at(-1)) {
    if (!id) return;
    sheets = sheets.filter((s) => s !== id);
    $(id).hidden = true;
    document.activeElement?.blur?.();
    persist();
    if (!sheets.length) controls.lock();
    ui.refresh();
  },
  closeAll() {
    for (const s of SHEETS) $(s).hidden = true;
    sheets = [];
  },
  /** Esc, or B and Start on a controller. */
  back() {
    if (ui.wheel.open) ui.wheel.hide();
    else if (sheets.length) ui.close();
    else if (!game.playing) return;
    else if (game.paintMode) controls.paint();
    else if (!$('sayForm').hidden) ui.chat(false);
    else ui.open('pause');
  },
  focus(dx, dy) {
    const box = sheets.length ? $(sheets.at(-1)) : $('home');
    const list = [...box.querySelectorAll('button, input, a')].filter((e) => e.offsetParent && !e.disabled);
    const at = document.activeElement;
    if (!list.includes(at)) return list[0]?.focus();
    if (at.type === 'range' && dx) {
      at.value = Number(at.value) + dx * Number(at.step) * 1;
      at.dispatchEvent(new Event('input'));
      return;
    }
    const mid = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const [x, y] = mid(at);
    let best = null;
    for (const e of list) {
      if (e === at) continue;
      const [ex, ey] = mid(e);
      const along = (ex - x) * dx + (ey - y) * dy;
      const across = Math.abs((ex - x) * dy) + Math.abs((ey - y) * dx);
      if (along < 6) continue;
      const cost = along + across * 2.4;
      if (!best || cost < best.cost) best = { cost, e };
    }
    best?.e.focus();
    best?.e.scrollIntoView({ block: 'nearest' });
  },

  toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(ui.toastT);
    ui.toastT = setTimeout(() => t.classList.remove('on'), 2600);
  },

  /* paint mode */
  dropper(on) {
    if (on && !game.paintMode) return;
    if (!on && ui.picking && ui.peeked && ui.dev === 'kb') ui.panel.take(ui.peeked);
    ui.picking = on;
    ui.peeked = null;
    $('dropper').setAttribute('aria-pressed', on);
    $('ring').classList.toggle('drop', on);
    if (on && ui.dev === 'kb') ui.peek(controls.pointer.x, controls.pointer.y);
    ui.ring();
  },
  peek(x, y) {
    ui.peeked = game.sample(x, y);
    if (ui.peeked)
      $('ring').style.setProperty('--c', `rgb(${ui.peeked.rgb.map((v) => Math.round(v * 255)).join()})`);
  },
  pick(x, y) {
    ui.peek(x, y);
    ui.panel.take(ui.peeked);
    sfx.pick();
    ui.peeked = null;
    if (ui.dev === 'touch') ui.dropper(false);
  },
  ring(x = ui.rx ?? innerWidth / 2, y = ui.ry ?? innerHeight / 2) {
    ui.rx = x;
    ui.ry = y;
    const r = $('ring');
    r.style.transform = `translate(${x}px, ${y}px)`;
    const a = game.mine;
    if (!a) return;
    const d = game.orbit.dist * 0.92;
    const f = innerHeight / 2 / Math.tan((game.camera.fov * Math.PI) / 360);
    const px = ui.picking ? 34 : Math.max(5, (ui.panel.size * a.avatar.k * 2 * f) / d);
    r.lastElementChild.style.width = r.lastElementChild.style.height = `${px}px`;
  },

  poses(on) {
    if (on) {
      if (!game.active || game.mine?.hidden || game.view !== 'body') return;
      if (game.role() === 'hunter' && game.s.phase === 'search') return;
      ui.wheel.show();
      controls.letGo();
      if (ui.dev === 'kb') controls.held.add('r');
    } else if (ui.dev !== 'touch') ui.wheel.release();
    ui.refresh();
  },
  interact() {
    if (game.s.phase === 'lobby') ui.openRules();
  },
  openRules() {
    if (game.s.phase !== 'lobby') return;
    drawRules();
    ui.open('rules');
  },
  openBody() {
    if (game.s.phase !== 'lobby') return;
    drawBody();
    ui.open('body');
  },
  toggleRanking() {
    ui.showRanks = !ui.showRanks;
    ui.refresh();
  },
  hideAll() {
    ui.bare = !ui.bare;
    game.hideNames = ui.bare;
    document.body.classList.toggle('bare', ui.bare);
  },
  skip() {
    if (!$('skip').hidden) {
      game.vote();
      ui.refresh();
    }
  },
  chat(on = $('sayForm').hidden) {
    if (on && !game.net) return;
    $('sayForm').hidden = !on;
    if (on) {
      controls.letGo();
      controls.unlock();
      $('say').focus();
    } else {
      $('say').value = '';
      $('say').blur();
      controls.lock();
    }
  },
  refresh: () => hud(true),
};

/* ---------- the game ---------- */

const game = new Game($('stage'), {
  phase: (was) => phase(was),
  loading(on, work) {
    ui.loading = on;
    if (!on) return loaded();
    $('loading').hidden = false;
    controls.unlock();
    ui.closeAll();
    if (ui.wheel.open) ui.wheel.hide();
    $('loadWord').replaceChildren(
      ...[...'NOW LOADING'].map((c, i) => {
        const s = document.createElement('span');
        s.textContent = c === ' ' ? '\u00a0' : c;
        s.style.animationDelay = `${i * 0.09}s`;
        s.style.setProperty('--r', `${Math.round(Math.random() * 60 - 30)}deg`);
        return s;
      }),
    );
    $('tip').textContent = pick(TIPS);
    // the black screen has to be drawn before the work starts
    setTimeout(work, 320);
  },
  toast: ui.toast,
  feed(by, id, what) {
    const li = document.createElement('div');
    const mode = game.s.rules.mode;
    const text = what.includes('~') ? 'shot a clone of' : mode === 'infection' ? 'turned' : 'found';
    li.innerHTML = `<b class="red">${escape(game.nameOf(by))}</b> ${text} <b>${escape(game.nameOf(id))}</b>`;
    $('feed').prepend(li);
    setTimeout(() => li.remove(), 7000);
    while ($('feed').children.length > 5) $('feed').lastChild.remove();
  },
  chat(id, text) {
    const li = document.createElement('div');
    li.innerHTML = `<b>${escape(game.nameOf(id))}</b> ${escape(text)}`;
    $('lines').append(li);
    while ($('lines').children.length > 6) $('lines').firstChild.remove();
    setTimeout(() => li.classList.add('old'), 9000);
  },
  points(n) {
    const p = document.createElement('i');
    p.textContent = `+${n}`;
    p.style.setProperty('--x', `${Math.random() * 60 - 30}px`);
    $('points').append(p);
    setTimeout(() => p.remove(), 1300);
    sfx.overlook();
  },
  caught(by) {
    const { mode } = game.s.rules;
    if (mode === 'double' || mode === 'chicken') {
      ui.toast(`${game.nameOf(by)} found your disguise`);
      return;
    }
    title(mode === 'infection' ? 'You are a hunter now' : 'You were found!', 'red', 2600);
    controls.unlock();
    controls.lock();
  },
  over: () => endOfRound(),
});
ui.panel = new PaintPanel();
ui.wheel = new PoseWheel(game, (i) => {
  game.setPose(i);
  controls.held.delete('r');
  controls.lock();
  ui.refresh();
});
const controls = new Controls(game, ui);

function title(text, color = '', time = 3200) {
  const t = $('title');
  t.textContent = text;
  t.className = '';
  void t.offsetWidth;
  t.className = `on ${color}`;
  clearTimeout(title.t);
  if (time) title.t = setTimeout(() => (t.className = color), time);
}

/** The black screen stays until the map is there and the round goes on. */
function loaded() {
  if (ui.loading || game.s.phase === 'load') return;
  $('loading').hidden = true;
  controls.lock();
  hud(true);
}

/** Something about the round or the room changed. */
function phase(was) {
  const { s } = game;
  loaded();
  if (was !== undefined && was !== s.phase) {
    if (ui.wheel.open) ui.wheel.hide();
    if (s.phase !== 'lobby') {
      ui.closeAll();
      if (!game.paintMode) controls.lock();
    }
    const hunter = game.role() === 'hunter';
    $('title').className = '';
    if (s.phase === 'select') title('Selecting Hunters', '', 2600);
    if (s.phase === 'hide') title(hunter ? 'You are a hunter' : 'Hide Time', hunter ? 'red' : '');
    if (s.phase === 'show') title(s.target === game.me ? 'This is yours!' : "Let's guess", '', 2400);
    if (s.phase === 'search') title('Search Time', 'red');
    if (s.phase === 'lobby') $('feed').replaceChildren();
    if (s.phase === 'lobby' && was && game.net) ui.toast('Back in the room');
  }
  game.blocky = false;
  const filter =
    s.phase === 'search' && game.role() === 'hunter' && s.rules.filter !== 'off' ? s.rules.filter : '';
  game.canvas.className = filter;
  document.body.classList.toggle('horror', filter === 'horror');
  const blocky = filter === 'mosaic';
  if (blocky !== !!phase.blocky) {
    phase.blocky = blocky;
    game.blocky = blocky;
    game.resize();
  }
  game.blocky = blocky;
  if (!$('rules').hidden) drawRules();
  if (!$('body').hidden) drawBody();
  hud(true);
}

function winText() {
  const { s } = game;
  const w = s.winner;
  if (s.rules.mode === 'team' && s.half === 0) return ['Teams change sides', ''];
  if (w === 'hunters') return ['Hunters Win!', 'red'];
  if (w === 'chameleons')
    return [s.why === 'ammo' ? 'Out of shells! Chameleons Win!' : 'Chameleons Win!', 'green'];
  if (w === 'draw' || !Array.isArray(w) || !w.length) return ['Draw!', ''];
  if (s.rules.mode === 'team') return [`Team ${s.team[w[0]] === 0 ? 'A' : 'B'} Wins!`, 'green'];
  const names = w.slice(0, 3).map((id) => game.nameOf(id));
  return [`${names.join(' & ')} ${w.length > 1 ? 'Win' : 'Wins'}!`, 'green'];
}

function endOfRound() {
  const { s, me } = game;
  title(...winText(), 0);
  if (!s.role[me] || (s.rules.mode === 'team' && s.half === 0)) return;
  const role = s.role[me];
  const escaped = !M.isSolo(s) && role === 'hider';
  const won = Array.isArray(s.winner)
    ? s.winner.includes(me)
    : s.winner === 'hunters'
      ? role === 'hunter' && !s.found[me]
      : s.winner === 'chameleons' && (role === 'hider' || (role === 'out' && s.rules.mode === 'basic'));
  recordRound({ won, catches: s.finds[me] || 0, escaped, points: s.points[me] || 0 });
}

/* ---------- texts on the screen ---------- */

const PAD = {
  1: 'RB',
  R: 'Y',
  F: 'X',
  RMB: 'LT',
  Q: 'LB',
  X: 'R3',
  2: '▲',
  3: '▼',
  5: 'View',
  C: 'B',
  SPACE: 'A',
  SHIFT: 'L3',
  LMB: 'RT',
  G: '◀',
  N: '▶',
  E: 'A',
  B: '',
  6: '',
};
let last = {};
const put = (id, key, fn) => {
  if (last[id] === key) return;
  last[id] = key;
  fn($(id));
};
const text = (id, t) => put(id, t, (e) => (e.textContent = t));
const show = (id, on) => put(`${id}?`, on, () => ($(id).hidden = !on));

/** What the keys do right now: the column on the right and the line at the bottom. */
function hints() {
  const { s } = game;
  const me = game.role();
  const w = game.mine?.walker;
  const side = [];
  const low = [];
  const room = s.phase === 'lobby' || s.phase === 'select';
  if (game.paintMode) {
    low.push(['SPACE', '3D Eyedropper (Hold)'], ['RMB', '+ move  Brush Size'], ['V', 'Shadow']);
    low.push(['MMB', 'Rotate Camera'], ['WHEEL', 'Zoom'], ['F', 'Finish']);
    if (ui.dev === 'pad')
      return {
        side,
        low: [
          ['RT', 'Paint'],
          ['LT', 'Eyedropper (Hold)'],
          ['LB RB', 'Brush Size'],
          ['R', 'Rotate Camera'],
          ['▲ ▼', 'Zoom'],
          ['A', 'Shadow'],
          ['X', 'Finish'],
        ],
      };
    return { side, low };
  }
  const hunting = me === 'hunter' && s.phase === 'search';
  if (game.view === 'body' && game.active && !game.mine?.hidden) {
    if (hunting) {
      side.push(['RMB', 'cam', game.third ? 'First Person' : 'Third Person'], ['F', 'brush', 'Paint Mode']);
      side.push(['2', 'tag', 'Nameplate', game.names2]);
      low.push(['LMB', 'Shoot'], ['SPACE', 'Jump'], ['C', 'Crouch'], ['SHIFT', 'Run']);
    } else {
      if (!room) side.push(['1', 'bell', 'Taunt']);
      side.push(
        ['R', 'pose', 'Pose'],
        ['F', 'brush', 'Paint Mode'],
        ['RMB', 'lock', 'Rotation Lock', game.locked],
      );
      if (me === 'hider' && !M.isSolo(s) && !room) {
        side.push(['Q', 'clone', `Clone ${'◆'.repeat(MAX_CLONES - game.clones)}${'◇'.repeat(game.clones)}`]);
        if (game.clones) side.push(['X', 'clone', 'Clear Clones']);
      }
      if (!room) {
        side.push(['2', 'tag', 'Nameplate', game.names2]);
        if (me === 'hider') side.push(['3', 'xray', 'X-Ray', game.xray], ['5', 'cam', 'Free Camera']);
      }
      if (w?.on) low.push(['SHIFT', 'Detach'], ['C', 'Move Down'], ['SPACE', 'Move Up']);
      else {
        low.push(['C', 'Crouch'], ['SPACE', 'Jump  /  Hold at a wall: Climb']);
        if (game.stand) low.unshift(['E', game.host ? 'Room settings' : 'See the settings']);
      }
      low.push(['LMB', '+ move  Turn Body']);
    }
  } else if (s.phase !== 'show' && s.phase !== 'load') {
    if (game.canBody()) side.push(['5', 'cam', 'Back to Body']);
    else side.push(['5', 'cam', game.view === 'free' ? 'Watch Players' : 'Free Camera']);
    side.push(['2', 'tag', 'Nameplate', game.names2], ['3', 'xray', 'X-Ray', game.xray]);
    if (s.phase === 'answer' && !s.liked[game.me]) side.push(['G', 'like', 'Like']);
    if (game.view === 'free') low.push(['WASD', 'Fly'], ['SHIFT', 'Faster'], ['SPACE', 'Up'], ['C', 'Down']);
    else low.push(['Q', 'Previous'], ['E', 'Next']);
  }
  if (M.isSolo(s) === false && ['search'].includes(s.phase))
    side.push(['6', 'xray', 'Ranking', ui.showRanks]);
  if (ui.dev === 'pad')
    return {
      side: side.filter((k) => PAD[k[0]] !== '').map((k) => [PAD[k[0]] || k[0], ...k.slice(1)]),
      low: low.map((k) => [
        k[0] === 'WASD' ? 'L' : k[0] === 'Q' ? 'LB' : k[0] === 'E' ? 'RB' : PAD[k[0]] || k[0],
        k[1],
      ]),
    };
  return { side, low };
}

function touchButtons() {
  const { s } = game;
  const me = game.role();
  const tap = (fn) => (d) => d && fn();
  const w = game.mine?.walker;
  const list = [];
  const add = (id, icon, text, on, lit) => list.push({ id, icon, text, on, lit });
  if (game.paintMode) {
    add(
      'p1',
      'eye',
      ui.picking ? 'Tap a color' : 'Eyedropper',
      tap(() => ui.dropper(!ui.picking)),
      ui.picking,
    );
    add(
      'p2',
      'pose',
      'Pose',
      tap(() => ui.poses(true)),
    );
    add(
      'p3',
      'brush',
      'Done',
      tap(() => controls.paint()),
      true,
    );
    return list;
  }
  if (s.phase === 'show' || s.phase === 'load') return list;
  const hunting = me === 'hunter' && s.phase === 'search';
  if (game.view === 'body' && game.active && !game.mine?.hidden) {
    if (hunting) {
      add('p1 big', 'gun', 'Fire', (d) => controls.fire(d));
      add('p2', 'up', 'Jump', (d) => controls.jump(d));
      add(
        'p3',
        'cam',
        'View',
        tap(() => controls.rotationLock()),
        game.third,
      );
      add('p4', 'down', 'Crouch', (d) => controls.down(d));
      return list;
    }
    add('p1 big', 'up', w?.on ? 'Up' : 'Jump', (d) => controls.jump(d));
    add('p2', 'down', w?.on ? 'Down' : 'Crouch', (d) => controls.down(d));
    if (w?.on)
      add(
        'p3',
        'off',
        'Let go',
        tap(() => controls.detach()),
      );
    else add('p3', 'turn', 'Turn body', (d) => (game.input.hold = d));
    add(
      'p4',
      'brush',
      'Paint',
      tap(() => controls.paint()),
    );
    add(
      'p5',
      'pose',
      'Pose',
      tap(() => ui.poses(true)),
    );
    if (s.phase !== 'lobby' && s.phase !== 'select') {
      add(
        'p6',
        'bell',
        'Taunt',
        tap(() => game.taunt()),
      );
      if (me === 'hider' && !M.isSolo(s))
        add(
          'p7',
          'clone',
          '◆'.repeat(MAX_CLONES - game.clones) || 'Clear',
          tap(() => (game.clones < MAX_CLONES ? game.clone() : game.clearClones())),
        );
      add(
        'p8',
        'lock',
        'Lock',
        tap(() => controls.rotationLock()),
        game.locked,
      );
      if (me === 'hider')
        add(
          'p9',
          'cam',
          'Look',
          tap(() => game.freeCam()),
        );
    }
    return list;
  }
  add(
    'p1',
    'cam',
    game.canBody() ? 'Back' : game.view === 'free' ? 'Watch' : 'Fly',
    tap(() => game.freeCam()),
  );
  add(
    'p2',
    'xray',
    'X-Ray',
    tap(() => controls.toggle('xray')),
    game.xray,
  );
  return list;
}

function heads(id, n, all, sub) {
  put(id, `${n}/${all}/${sub}`, (e) => {
    e.innerHTML =
      Array.from(
        { length: all },
        (_, i) => `<svg class="${i < n ? '' : 'gone'}"><use href="#i-person"/></svg>`,
      ).join('') + (sub ? `<small>${sub}</small>` : '');
  });
}

let hudAt = 0;
function hud(now = false) {
  if (!now && performance.now() - hudAt < 90) return;
  hudAt = performance.now();
  const { s, playing } = game;
  show('hud', playing);
  show('home', !playing);
  document.body.dataset.dev = ui.dev;
  if (!playing) return;
  const { phase: ph } = s;
  const me = game.role();
  const room = ph === 'lobby' || ph === 'select';
  const list = game.players;
  const mode = modeOf(s.rules.mode);
  const free = !ui.busy;
  document.body.classList.toggle('painting', game.paintMode && free);
  document.body.classList.toggle('covered', !free);
  // the top line
  if (room) {
    heads('hiders', list.length, list.length, '');
    heads('hunters', 0, 0, '');
  } else {
    const hidden = M.hiddenBodies(s).length;
    const all = Object.keys(s.role).length;
    const hunters = M.huntersOf(s).length;
    const shells =
      s.rules.ammo && ph === 'search' && me === 'hunter' ? `${s.shells[game.me] ?? s.rules.ammo}` : '';
    if (s.rules.mode === 'double' && ph !== 'hide' && ph !== 'load') heads('hiders', hidden, all, '');
    else if (s.rules.mode === 'chicken')
      heads('hiders', ph === 'hide' ? all : hidden, ph === 'hide' ? all : 1, '');
    else heads('hiders', hidden, Math.max(hidden, all - hunters), '');
    heads('hunters', hunters, hunters, shells);
  }
  text('time', ph === 'lobby' ? '' : clock(s.left));
  $('clock').classList.toggle('soon', ph !== 'lobby' && s.left < 10.5);
  const beep = Math.ceil(s.left);
  if (['hide', 'search', 'select'].includes(ph) && beep <= 5 && beep > 0 && last.beep !== beep)
    sfx.countdown(1);
  last.beep = beep;
  text(
    'label',
    {
      lobby: game.host
        ? list.length > 1
          ? 'Ready when you are'
          : 'Waiting for players'
        : 'Waiting for the host',
      select: M.isSolo(s) || s.rules.mode === 'team' ? 'Get ready' : 'Selecting Hunters',
      load: '',
      hide: 'Until Search Starts',
      show: `Let's guess  ${s.turn + 1} / ${s.order.length}`,
      search:
        me === 'hider' && !M.isSolo(s) ? 'Keep hiding' : me === 'hunter' ? 'Find them all' : 'Search Time',
      answer: 'Answer Check',
    }[ph],
  );
  // keys
  const h = hints();
  put('keys', JSON.stringify(h.side), (e) => {
    e.innerHTML = h.side
      .map(
        ([k, icon, t, on]) =>
          `<li class="${on === false ? 'off' : on ? 'lit' : ''}"><kbd>${k}</kbd><svg><use href="#i-${icon}"/></svg><span>${t}</span></li>`,
      )
      .join('');
  });
  put('hints', JSON.stringify(h.low), (e) => {
    e.innerHTML = h.low.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('');
  });
  const watching =
    !room && ph !== 'show' && ph !== 'load' && (game.view !== 'body' || (!game.active && ph !== 'answer'));
  show('mode', !game.paintMode);
  if (watching && ph === 'search') {
    text('modeName', 'Players left');
    put(
      'modeLine',
      `n${M.hiddenBodies(s).length}`,
      (e) => (e.innerHTML = `<strong>${M.hiddenBodies(s).length}</strong>`),
    );
  } else {
    text('modeName', mode.name);
    let line = mode.lines.join('\n');
    if (ph === 'hide' && me === 'hunter')
      line = 'The others are hiding.\nYou can practice painting while you wait.';
    if (s.rules.mode === 'team' && me)
      line = `You are in Team ${s.team[game.me] === 0 ? 'A' : 'B'}.\n${mode.lines[1]}`;
    put('modeLine', line, (e) => (e.textContent = line));
  }
  // watching others
  show('watch', watching && free);
  if (watching) {
    text('watchKind', game.view === 'free' ? '' : ph === 'answer' ? 'Looking at' : 'Spectating');
    text('watchName', game.view === 'free' ? 'Free Camera' : game.nameOf(game.watching));
  }
  const look = ph === 'answer' && !s.liked[game.me] ? game.lookedAt() : '';
  show('likeBtn', !!look && look.split(/[~#]/)[0] !== game.me);
  // skipping
  const voters = game.humans.length;
  const canSkip = (ph === 'hide' || ph === 'answer') && !game.paintMode && s.left > 4;
  show('skip', canSkip);
  if (canSkip) {
    const did = s.votes.includes(game.me);
    const key = ui.dev === 'touch' ? '' : `<kbd>${ui.dev === 'pad' ? '▶' : 'N'}</kbd>`;
    const count = voters > 1 ? ` ${s.votes.length} / ${voters}` : '';
    put(
      'skip',
      key + did + count,
      (e) => (e.innerHTML = `${key}${did ? 'Waiting for the others' : 'Enough already!'}${count}`),
    );
  }
  // ranking
  const ranks = game.ranks;
  const allowed = me !== 'hunter' || s.rules.ranking || M.isSolo(s) || ph === 'answer';
  show(
    'rank',
    !room &&
      ph !== 'load' &&
      ph !== 'show' &&
      ph !== 'hide' &&
      !!ranks.length &&
      allowed &&
      ui.showRanks &&
      !game.paintMode,
  );
  put('rankList', JSON.stringify([ranks, s.found, s.likes]), (e) => {
    e.innerHTML = ranks
      .slice(0, 10)
      .map((r) => {
        const c = r.id === game.me ? 'me' : s.found[r.id] ? 'out' : '';
        return `<li class="${c}"><span>${escape(game.nameOf(r.id))}</span><b>${r.points}</b></li>`;
      })
      .join('');
  });
  text(
    'rankNote',
    me === 'hunter' && ph === 'search' && !M.isSolo(s) ? `Next update ${Math.ceil(s.left % 5) || 5}` : '',
  );
  // the hunter
  const hunting = me === 'hunter' && ph === 'search' && game.view === 'body' && !game.paintMode;
  show('cross', (hunting || (ph === 'answer' && game.view === 'free')) && free);
  const wait = clamp((game.nextShot - game.time) / FIRE_DELAY, 0, 1);
  show('reload', hunting && wait > 0);
  $('reload').firstElementChild.style.transform = `scaleX(${1 - wait})`;
  show('warn', game.buriedFor > 1 && me === 'hider');
  // the room
  show('roomBar', ph === 'lobby');
  text('bRules', game.host ? 'Room settings' : 'See the settings');
  $('bStart').hidden = !game.host;
  show('invite', ph === 'lobby' && !!game.net);
  show('bChat', !!game.net && ui.dev === 'touch');
  // painting
  show('paint', game.paintMode && free);
  show('ring', game.paintMode && free && ui.dev !== 'touch');
  if (game.paintMode) ui.ring();
  const touch = ui.dev === 'touch' && free;
  show('touch', touch);
  if (touch) {
    show(
      'stick',
      (game.active || game.view === 'free') && !game.paintMode && game.view !== 'watch' && ph !== 'show',
    );
    controls.buttons(touchButtons());
  }
}

/* ---------- room settings ---------- */

const RULE_ROWS = () => [
  ['mode', 'Game Mode', MODES.map((m) => [m.id, m.name])],
  ['hunters', 'Number of Hunters', [1, 2, 3, 4, 5].map((n) => [n, n])],
  [
    'hide',
    modeOf(game.s.rules.mode).waitLabel,
    [20, 40, 60, 90, 120, 150, 200, 240, 300, 420, 600].map((n) => [n, `${n} s`]),
  ],
  ['search', 'Search Time', [30, 45, 60, 90, 120, 180, 240, 300, 420, 600].map((n) => [n, `${n} s`])],
  ['answer', 'Answer Check', [10, 20, 30, 45, 60, 90].map((n) => [n, `${n} s`])],
  [
    'taunt',
    'Forced Taunt Interval',
    [0, 5, 10, 15, 20, 30, 45, 60, 90].map((n) => [n, n ? `${n} s` : 'Off']),
  ],
  ['ammo', 'Shells per Hunter', [0, 3, 5, 8, 10, 15, 20, 30].map((n) => [n, n || 'No limit'])],
  [
    'ranking',
    'Show Missed-Spot Ranking to Hunters',
    [
      [true, 'On'],
      [false, 'Off'],
    ],
  ],
  [
    'petit',
    'Allow Petit ×0.5',
    [
      [false, 'Off'],
      [true, 'On'],
    ],
  ],
  ['bots', 'Bots', Array.from({ length: MAX_PLAYERS }, (_, n) => [n, n])],
  [
    'skill',
    'Bot Skill',
    [
      ['easy', 'Easy'],
      ['normal', 'Normal'],
      ['hard', 'Hard'],
    ],
  ],
];
const FILTERS = [
  ['off', 'Normal', 'Hunters see the map as it is.'],
  ['mono', 'Monochrome', 'Hunters see no colors, only light and dark.'],
  ['horror', 'Horror', 'Hunters search in the dark with a small light.'],
  ['mosaic', 'Mosaic', 'Hunters see everything in big blocks.'],
];

function change(patch) {
  const r = game.s.rules;
  if (patch.mode && patch.mode !== r.mode) {
    // one disguise after the other: short searches
    if (patch.mode === 'chicken') patch.search = Math.min(r.search, 60);
    else if (r.mode === 'chicken' && r.search <= 60) patch.search = 300;
  }
  game.setRules(patch);
  if (game.net) save.friends = cleanRules(game.s.rules);
  else save.rules = cleanRules(game.s.rules);
  persist();
  sfx.click();
  drawRules();
}

function drawRules() {
  const r = game.s.rules;
  const can = game.host;
  const box = $('ruleList');
  const focus = document.activeElement?.dataset?.k;
  box.innerHTML = `<h3>${can ? 'Room settings' : 'The host chooses the settings'}</h3>`;
  for (const [key, name, values] of RULE_ROWS()) {
    if (key === 'hunters' && ['double', 'chicken', 'team'].includes(r.mode)) continue;
    let i = values.findIndex(([v]) => v === r[key]);
    if (i < 0)
      i = Math.max(
        0,
        values.findIndex(([v]) => v >= r[key]),
      );
    const row = document.createElement('div');
    row.className = 'step';
    row.innerHTML = `<span>${name}</span><button class="arrow" data-k="${key}-" aria-label="${name}: less">‹</button><b>${values[i][1]}</b><button class="arrow" data-k="${key}+" aria-label="${name}: more">›</button>`;
    const [, dn, , up] = row.children;
    dn.disabled = up.disabled = !can;
    dn.onclick = () => change({ [key]: values[(i - 1 + values.length) % values.length][0] });
    up.onclick = () => change({ [key]: values[(i + 1) % values.length][0] });
    box.append(row);
  }
  const m = document.createElement('p');
  m.className = 'dim';
  m.textContent = modeOf(r.mode).lines.join(' ');
  box.children[1].after(m);
  const choose = (id, items, now, key) =>
    $(id).replaceChildren(
      ...items.map(([v, name]) => {
        const b = document.createElement('button');
        b.textContent = name;
        b.dataset.k = `${key}${v}`;
        b.setAttribute('aria-pressed', v === now);
        b.disabled = !can;
        b.onclick = () => change({ [key]: v });
        return b;
      }),
    );
  choose('filters', FILTERS, r.filter, 'filter');
  $('filterNote').textContent = FILTERS.find((f) => f[0] === r.filter)[2];
  choose('mapList', [...MAPS.map((q) => [q.id, q.name]), ['random', 'Random']], r.map, 'map');
  $('mapPic').src = `img/${r.map}.jpg`;
  $('rulesStart').hidden = !can;
  if (focus) $('rules').querySelector(`[data-k="${focus}"]`)?.focus();
}

let bodyPics = null;
function drawBody() {
  bodyPics ||= bodyPictures(game);
  const a = game.mine;
  if (!a) return;
  const set = (type, size) => {
    game.reshape(a, type, size);
    save.settings.type = a.avatar.type;
    save.settings.size = a.avatar.size;
    persist();
    sfx.pose();
    drawBody();
  };
  $('types').replaceChildren(
    ...BODY_TYPES.map((t, i) => {
      const b = document.createElement('button');
      b.append(bodyPics[i], t.name);
      b.setAttribute('aria-pressed', a.avatar.type === t.id);
      b.onclick = () => set(t.id, a.avatar.size);
      return b;
    }),
  );
  $('sizes').replaceChildren(
    ...SIZES.map((z) => {
      const b = document.createElement('button');
      b.textContent = z.id < 1 ? 'Petit ×0.5' : z.name;
      b.setAttribute('aria-pressed', a.avatar.size === z.id);
      b.disabled = z.id < 1 && !game.s.rules.petit;
      b.onclick = () => set(a.avatar.type, z.id);
      return b;
    }),
  );
}

/* ---------- coming in and going out ---------- */

const myName = () => cleanName($('name').value) || 'Camo';
const look = () => ({ name: myName(), type: save.settings.type, size: save.settings.size });

function busyHome(on, note = '') {
  for (const b of $('home').querySelectorAll('button')) b.disabled = on;
  $('note').textContent = note;
}

function solo() {
  busyHome(true, 'Building the room…');
  setTimeout(() => {
    game.enter({ ...look(), rules: save.rules });
    busyHome(false);
    ui.openRules();
  }, 30);
}

let net = null;
let lost = 0; // when the connection last broke
let back = []; // waits before the next tries to get back into that room
function online(code) {
  busyHome(true, `Joining room ${code}…`);
  $('joinNote').textContent = 'Joining…';
  net?.disconnect();
  const n = new Net({
    welcome() {
      if (n !== net) return;
      back = [];
      ui.closeAll();
      busyHome(false);
      game.enter({ ...look(), rules: save.friends, net: n });
      $('code').textContent = code;
      $('copied').textContent = 'Tap to share';
      history.replaceState(null, '', `${location.pathname}?room=${code}`);
      hud(true);
    },
    join: (m) => {
      game.joined(m);
      ui.toast(`${cleanName(m.name) || 'Someone'} is here`);
      sfx.pick();
    },
    leave: (m) => game.left(m),
    msg: (from, m) => {
      try {
        game.message(from, m);
      } catch (e) {
        console.warn('bad message', e);
      }
    },
    status(_, why) {
      if (n !== net) return;
      net = null;
      busyHome(false, why);
      $('joinNote').textContent = why;
      if (game.playing) {
        // a phone that slept, a gap in the connection, a game update: walk back in
        back = Date.now() - lost > 20000 ? [1200, 4000, 9000] : [];
        lost = Date.now();
        goHome(back.length ? `${why} Getting back in…` : why);
      }
      const wait = back.shift();
      if (wait) setTimeout(() => !net && !game.playing && online(code), wait);
    },
  });
  net = n;
  n.connect(code, myName());
}

function goHome(note = '') {
  net?.disconnect();
  net = null;
  ui.closeAll();
  controls.unlock();
  $('lines').replaceChildren();
  $('feed').replaceChildren();
  $('title').className = '';
  ui.loading = false;
  $('loading').hidden = true;
  game.canvas.className = '';
  document.body.classList.remove('horror');
  history.replaceState(null, '', location.pathname);
  game.backdrop();
  busyHome(false, note);
  homeStats();
  hud(true);
}

function homeStats() {
  const s = save.stats;
  $('stats').textContent = s.rounds
    ? `${s.rounds} ${s.rounds === 1 ? 'round' : 'rounds'}  ·  ${s.wins} won  ·  ${s.catches} found  ·  best ${s.points} Missed-Spot points`
    : '';
}

/* ---------- buttons ---------- */

$('name').value = save.name;
$('name').onchange = () => {
  save.name = cleanName($('name').value);
  $('name').value = save.name;
  persist();
};
$('bSolo').onclick = solo;
$('bCreate').onclick = () => online(newCode());
$('bJoin').onclick = () => {
  ui.open('join');
  $('joinCode').focus();
};
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const c = cleanCode($('joinCode').value);
  if (c.length < 4) $('joinNote').textContent = 'A room code has 5 letters or numbers.';
  else online(c);
};
$('bHow').onclick = $('pHow').onclick = () => ui.open('how');
$('bOptions').onclick = $('pOptions').onclick = () => ui.open('options');
$('pLeave').onclick = () => goHome();
$('bRules').onclick = () => ui.openRules();
$('bBody').onclick = () => ui.openBody();
const start = () => {
  if (game.start()) ui.closeAll();
  ui.refresh();
};
$('bStart').onclick = start;
$('rulesStart').onclick = start;
$('bMenu').onclick = () => ui.open('pause');
$('bChat').onclick = () => ui.chat();
$('skip').onclick = () => ui.skip();
$('likeBtn').onclick = () => game.like();
$('watchPrev').onclick = () => game.watchNext(-1);
$('watchNext').onclick = () => game.watchNext(1);
$('paintDone').onclick = () => controls.paint();
$('paintFold').onclick = () => $('paint').classList.toggle('fold');
if (innerHeight > innerWidth) $('paint').classList.add('fold'); // an upright phone: leave room for the body
$('dropper').onclick = () => ui.dropper(!ui.picking);
$('sayForm').onsubmit = (e) => {
  e.preventDefault();
  game.say($('say').value);
  ui.chat(false);
};
$('invite').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${$('code').textContent}`;
  try {
    if (navigator.share && ui.dev === 'touch') await navigator.share({ title: 'Chameleon Hide', url });
    else {
      await navigator.clipboard.writeText(url);
      $('copied').textContent = 'Link copied';
    }
  } catch {
    $('copied').textContent = 'Send them this code';
  }
};
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => ui.close(b.closest('.sheet').id);
const { settings } = save;
$('oSound').value = settings.sound;
$('oSens').value = settings.sens;
$('oInvert').checked = settings.invert;
setVolume(settings.sound);
$('oSound').oninput = () => {
  settings.sound = Number($('oSound').value);
  setVolume(settings.sound);
};
$('oSound').onchange = () => sfx.click();
$('oSens').oninput = () => (settings.sens = Number($('oSens').value));
$('oInvert').onchange = () => (settings.invert = $('oInvert').checked);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlockAudio, { capture: true });

$('howModes').innerHTML = MODES.map((m) => `<dt>${m.name}</dt><dd>${m.lines.join(' ')}</dd>`).join('');
const KEYS = [
  ['Move', 'W A S D', 'Left stick', 'Left stick'],
  ['Look', 'Mouse', 'Right stick', 'Drag the screen'],
  ['Run / let go of a wall', 'Shift', 'L3 / B', 'Push the stick far / Let go'],
  ['Jump, climb up', 'Space', 'A', 'Jump'],
  ['Crouch, climb down', 'C or Ctrl', 'B', 'Crouch'],
  ['Paint mode', 'F', 'X', 'Paint'],
  ['Eyedropper while painting', 'Hold Space', 'Hold LT', 'Eyedropper'],
  ['Poses', 'Hold R', 'Hold Y', 'Pose'],
  ['Rotation Lock', 'Right click', 'LT', 'Lock'],
  ['Turn the body', 'Hold left click', 'Hold RT', 'Turn body'],
  ['Clone / clear clones', 'Q / X', 'LB / R3', 'Diamonds'],
  ['Taunt', '1', 'RB', 'Taunt'],
  ['Shoot', 'Left click', 'RT', 'Fire'],
  ['Names, X-Ray, free camera', '2, 3, 5', 'Up, down, View', 'X-Ray, Look'],
];
$('howKeys').innerHTML =
  `<table><tr><th></th><th>Keyboard</th><th>Controller</th><th>Phone</th></tr>${KEYS.map(
    (k) => `<tr>${k.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join('')}</tr>`,
  ).join('')}</table>`;

/* ---------- the clock ---------- */

let then = performance.now();
let debt = 0;
let painted = 0;
function frame(now) {
  requestAnimationFrame(frame);
  painted = performance.now();
  const dt = clamp((now - then) / 1000, 0, 0.1);
  then = now;
  const paused = !game.net && game.playing && (!$('pause').hidden || ui.loading || sheets.length > 1);
  controls.step();
  if (!paused) game.step(dt);
  game.draw(dt);
  hud();
}
// an online round goes on while this page is in the background (page timers sleep there, a worker's do not)
try {
  const tick = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)'])));
  tick.onmessage = () => {
    const now = performance.now();
    net?.ping();
    if (now - painted < 400 || !game.net) return;
    debt = Math.min(2, debt + (now - then) / 1000);
    then = now;
    for (; debt >= 0.05; debt -= 0.05) game.step(0.05);
  };
} catch {}

game.backdrop();
homeStats();
hud(true);
requestAnimationFrame(frame);
const invited = cleanCode(new URLSearchParams(location.search).get('room'));
if (invited.length >= 4) online(invited);

// for tests in a browser on this computer
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.CH = { game, ui, controls, M, save, LOW };
