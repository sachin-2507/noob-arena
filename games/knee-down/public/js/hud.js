// The race on the screen, the way television shows it: the timing tower with gaps, lap and sector times, the circuit
// from above, start lights, flags and messages, and your own dash: gear, speed, revs, lean, tyres.
// Everything is read from the race once per picture; the page is only touched where a shown value has changed.
import { ordinal } from './data.js';
import { save, S } from './store.js';
import { fmtTime, clamp } from './logic.js';
import { RPM_MAX } from './phys.js';

const $ = (id) => document.getElementById(id);
const H = {};
const LEDS = 16;
const NS = 'http://www.w3.org/2000/svg';
let app = null;
let hs = null; // what is shown now, for this race
let base = null; // the drawn map

const setText = (el, t) => {
  t = String(t);
  if (el._t !== t) el.textContent = el._t = t;
};
const setShown = (el, on) => {
  if (el.hidden === on) el.hidden = !on;
};
const setClass = (el, c, on) => {
  const k = `_${c}`;
  if (el[k] !== on) el.classList.toggle(c, (el[k] = on));
};
/** Restarts a CSS animation (rare events only: it forces a layout). */
function replay(el, c) {
  el.classList.remove(c);
  void el.offsetWidth;
  el.classList.add(c);
}
const arc = (r, a0, a1) => {
  const p = (a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  return `M${p(a0)}A${r} ${r} 0 0 ${a1 > a0 ? 1 : 0} ${p(a1)}`;
};
const RAD = Math.PI / 180;

export function init(a) {
  app = a;
  for (const id of [
    'hud',
    'hFade',
    'hTower',
    'hPos',
    'hOf',
    'hLap',
    'hLapW',
    'hRows',
    'hLights',
    'hFlag',
    'hMsg',
    'hSplit',
    'hSplitN',
    'hSplitT',
    'hSplitD',
    'hLapT',
    'hLast',
    'hBest',
    'hSecs',
    'hMap',
    'hDash',
    'lgFill',
    'lgBike',
    'lgDeg',
    'hRpm',
    'hGear',
    'hSpd',
    'hUnit',
    'hGas',
    'hBrk',
    'hTyre',
    'hLow',
    'hWake',
    'hIntro',
    'hInLand',
    'hInName',
    'hInLow',
    'hHelp',
    'hFps',
    'hRotate',
  ])
    H[id] = $(id);
  $('lgTrack').setAttribute('d', arc(66, -66 * RAD, 66 * RAD));
  for (let d = -60; d <= 60; d += 10) {
    const l = document.createElementNS(NS, 'path');
    const [s, c] = [Math.sin(d * RAD), -Math.cos(d * RAD)];
    const r = d % 30 ? 71 : 74;
    l.setAttribute(
      'd',
      `M${(s * 69).toFixed(2)} ${(c * 69).toFixed(2)}L${(s * r).toFixed(2)} ${(c * r).toFixed(2)}`,
    );
    $('lgTicks').appendChild(l);
  }
  H.hRpm.innerHTML = '<i></i>'.repeat(LEDS);
  H.leds = [...H.hRpm.children];
  H.lamps = [...H.hLights.children];
  H.secs = [...H.hSecs.children];
  H.tyreB = H.hTyre.querySelector('b');
  H.tyreI = H.hTyre.querySelector('i');
  H.tyreE = H.hTyre.querySelector('em');
  $('bPause').addEventListener('click', () => app.togglePause());
}

/** o: { fresh (new to the game), kind: 'kb' | 'pad' | 'touch', cfg } */
export function open(race, path, o = {}) {
  hs = {
    race,
    rows: new Map(),
    led: -1,
    lean: 999,
    textT: 0,
    mapT: 0,
    split: 0,
    help: 0,
    pos: 0,
    slots: 0,
    falls: 0,
  };
  H.hud.className = `mode-${race.mode}`;
  H.hud._crash = undefined;
  H.hRows.innerHTML = '';
  for (const r of race.racers) hs.rows.set(r.id, row(r));
  base = drawBase(path);
  for (const i of H.secs) i.className = '';
  for (const id of ['hSplit', 'hFlag', 'hLights', 'hIntro', 'hHelp', 'hRotate']) H[id].hidden = true;
  H.hMsg.className = 'hMsg';
  setText(H.hOf, race.racers.length);
  setText(H.hLapW, race.mode === 'trial' ? 'Attack' : 'Lap');
  const me = race.player;
  setText(H.tyreB, me ? me.tyre.tag : 'M');
  H.hTyre.style.setProperty('--c', me ? me.tyre.color : '#fff');
  // the caption under the opening shots
  setText(H.hInLand, race.def.land);
  setText(H.hInName, race.def.full);
  const from = race.racers.indexOf(me) + 1;
  const bits = [
    `${(race.L / 1000).toFixed(2)} km`,
    `${path.corners.length} corners`,
    race.laps === 1 ? '1 lap' : `${race.laps} laps`,
  ];
  if (o.cfg && o.cfg.mode === 'champ' && save.season) bits.unshift(`Round ${save.season.round + 1} of 5`);
  if (race.mode === 'trial')
    bits.push(save.best[race.def.id] ? `Your best: ${fmtTime(save.best[race.def.id])}` : 'No time set yet');
  else if (me) bits.push(`You start ${ordinal(from)}`);
  H.hInLow.innerHTML = '';
  for (const b of bits)
    H.hInLow.appendChild(Object.assign(document.createElement('span'), { textContent: b }));
  if (o.fresh) help(o.kind);
  H.hud.hidden = false;
  $('touch').hidden = false;
}
export function close() {
  H.hud.hidden = true;
  $('touch').hidden = true;
  hs = null;
}
/** The results are up: only the picture stays. */
export function done() {
  H.hud.classList.add('over');
  $('touch').hidden = true;
}

function help(kind) {
  const full = S.aids === 'full';
  const K = {
    kb: [
      ['↑', 'Gas'],
      ['↓', 'Brake'],
      ['← →', 'Lean'],
      ['Space', 'Lower the bike out of a corner'],
    ],
    pad: [
      ['RT', 'Gas'],
      ['LT', 'Brake'],
      ['Left stick', 'Lean'],
      ['A', 'Lower the bike out of a corner'],
    ],
    touch: [
      [S.steer === 'tilt' ? 'Tilt' : S.steer === 'halves' ? 'Screen halves' : '‹ ›', 'Lean'],
      ['Brake', 'Slows you down'],
      ['Low', 'Drives out of corners'],
    ],
  }[kind || 'kb'];
  H.hHelp.innerHTML =
    K.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('') +
    `<p>${full ? 'Aids are on Full: the bike brakes for corners by itself. ' : ''}Follow the arrows on the road: green is gas, red is brake.</p>`;
  hs.help = 16;
}

/* ---------- the timing tower ---------- */
function row(r) {
  const li = document.createElement('li');
  li.style.setProperty('--c', r.color);
  const b = document.createElement('b');
  const c = document.createElement('span');
  const g = document.createElement('em');
  c.textContent =
    r.kind === 'remote'
      ? r.name.slice(0, 9)
      : r.kind === 'player'
        ? r.code === 'YOU'
          ? 'You'
          : r.code
        : r.code;
  li.append(b, document.createElement('i'), c, g);
  if (r.kind === 'player') li.className = 'me';
  H.hRows.appendChild(li);
  return { li, b, g, slot: -2 };
}
function tower(race, h) {
  const list = h.order;
  const room = innerHeight < 430 ? 5 : innerHeight < 620 || innerWidth < 560 ? 7 : 12;
  const n = Math.min(room, list.length);
  // everyone, or the leaders and those around you
  let show = list;
  if (list.length > n) {
    const top = n > 5 ? 3 : 1;
    const from = clamp(h.pos - 1 - Math.floor((n - top) / 2), top, list.length - (n - top));
    show = [...list.slice(0, top), ...list.slice(from, from + n - top)];
  }
  if (hs.slots !== n) H.hRows.style.setProperty('--n', (hs.slots = n));
  const lead = list[0];
  for (const [id, q] of hs.rows) if (!list.some((r) => r.id === id)) (q.li.remove(), hs.rows.delete(id));
  list.forEach((r, i) => {
    const q = hs.rows.get(r.id);
    if (!q) return;
    const slot = show.indexOf(r);
    if (slot !== q.slot) {
      q.slot = slot;
      setClass(q.li, 'off', slot < 0);
      if (slot >= 0) q.li.style.transform = `translateY(${slot * 100}%)`;
    }
    if (slot < 0) return;
    setText(q.b, i + 1);
    setClass(q.li, 'down', !!r.crash);
    setClass(q.li, 'home', !!r.done);
    let t;
    if (r.crash) t = 'Fall';
    else if (r === lead) t = r.done ? 'Winner' : 'Leader';
    else {
      const g = h.gap(r, lead);
      t = g === null ? '' : g > 99 ? '+1 lap' : `+${Math.max(0, g).toFixed(g < 9.95 ? 2 : 1)}`;
    }
    setText(q.g, t);
  });
}

/* ---------- the map ---------- */
function drawBase(path) {
  const s = clamp(devicePixelRatio || 1, 1, 2);
  const N = 150;
  H.hMap.width = H.hMap.height = Math.round(N * s);
  const c = document.createElement('canvas');
  c.width = c.height = H.hMap.width;
  const g = c.getContext('2d');
  g.scale(s, s);
  const { X, Z, M } = path;
  let [a, b, u, v] = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < M; i += 6) {
    a = Math.min(a, X[i]);
    b = Math.max(b, X[i]);
    u = Math.min(u, Z[i]);
    v = Math.max(v, Z[i]);
  }
  // long circuits lie on their side: the map is turned so that it fills its square best
  const k = 126 / Math.max(b - a, v - u);
  const [cx, cz] = [(a + b) / 2, (u + v) / 2];
  const at = (x, z) => [N / 2 + (x - cx) * k, N / 2 + (z - cz) * k];
  g.lineJoin = g.lineCap = 'round';
  const line = (i0, i1, col, w) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    for (let i = i0; i <= i1; i += 3) g.lineTo(...at(X[i % M], Z[i % M]));
    g.lineTo(...at(X[i1 % M], Z[i1 % M]));
    g.stroke();
  };
  line(0, M, 'rgba(10,10,11,0.75)', 8);
  line(0, M, '#f6f2ec', 3);
  // the three sectors meet at small gaps, the line is red
  for (const f of [1 / 3, 2 / 3]) line(Math.round(M * f) - 1, Math.round(M * f) + 2, '#131315', 5);
  const [x, y] = at(X[0], Z[0]);
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(path.SZ[0], path.SX[0]));
  g.fillStyle = '#ff4338';
  g.fillRect(-7, -1.5, 14, 3);
  g.restore();
  return { c, s, at };
}
function drawMap(race) {
  const g = H.hMap.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, H.hMap.width, H.hMap.height);
  g.drawImage(base.c, 0, 0);
  g.setTransform(base.s, 0, 0, base.s, 0, 0);
  const me = race.player || race.focus;
  g.lineWidth = 1.4;
  const dot = (r, q, rim) => {
    const [x, y] = base.at(r.pos.x, r.pos.z);
    g.beginPath();
    g.arc(x, y, q, 0, 7);
    g.fillStyle = r.color;
    g.strokeStyle = rim;
    g.fill();
    g.stroke();
  };
  for (const r of race.racers)
    if (r !== me && !r.gone) dot(r, 3.1, r.crash ? '#ffcf33' : 'rgba(10,10,11,0.85)');
  if (!me) return;
  g.lineWidth = 2.2;
  dot(me, 4.8, '#ffffff');
}

/* ---------- every picture ---------- */
export function frame(race, dt, fps) {
  if (!hs) return;
  const p = race.player || race.focus;
  const running = race.state === 'race' || race.state === 'finished';
  H.hFade.style.opacity = race.fade > 0.004 ? Math.min(1, race.fade * 1.3).toFixed(2) : 0;
  setClass(H.hud, 'intro', race.state === 'intro');
  setClass(H.hud, 'crash', !!p.crash);
  setShown(H.hIntro, race.state === 'intro');

  // your dash moves with every picture
  const v = p.v && p.v.u !== undefined ? p.v : p;
  const led = Math.round(clamp((p.rpm / RPM_MAX - 0.42) / 0.56, 0, 1) * LEDS);
  if (led !== hs.led) {
    for (let i = 0; i < LEDS; i++) H.leds[i].className = i < led ? 'on' : '';
    hs.led = led;
    setClass(H.hRpm, 'shift', led >= LEDS);
  }
  const lean = Math.round(clamp(v.lean, -1.2, 1.2) / RAD);
  if (lean !== hs.lean && !p.crash) {
    hs.lean = lean;
    H.lgBike.setAttribute('transform', `rotate(${lean})`);
    H.lgFill.setAttribute('d', lean ? arc(66, 0, clamp(lean, -66, 66) * RAD) : '');
    setText(H.lgDeg, `${Math.abs(lean)}°`);
    setClass(H.hDash, 'deep', Math.abs(lean) >= 55);
  }
  const ped = (el, x) => {
    const q = Math.round(x * 20) / 20;
    if (el._q !== q) el.style.transform = `scaleY(${(el._q = q)})`;
  };
  ped(H.hGas, p.gas || 0);
  ped(H.hBrk, p.brake || 0);

  // five red lights, and out
  const on = race.state === 'count' && race.lights > 0;
  setShown(H.hLights, on);
  if (on && hs.lit !== race.lights) {
    hs.lit = race.lights;
    H.lamps.forEach((l, i) => (l.className = i < race.lights ? 'on' : ''));
  }
  setShown(H.hFlag, !!race.yellow && !p.done);
  if (hs.split > 0 && (hs.split -= dt) <= 0) H.hSplit.hidden = true;
  if (hs.help > 0) {
    if (race.state !== 'intro' || race.introT > 2.5) hs.help -= race.paused ? 0 : dt;
    setShown(H.hHelp, hs.help > 0 && race.state !== 'finished');
  }

  hs.mapT -= dt;
  if (hs.mapT <= 0) {
    hs.mapT = 1 / 30;
    drawMap(race);
  }
  hs.textT -= dt;
  if (hs.textT > 0) return;
  hs.textT = 1 / 14;
  const h = race.hud();
  if (h.pos !== hs.pos) {
    if (hs.pos && running) replay(H.hTower, h.pos < hs.pos ? 'up' : 'dn');
    hs.pos = h.pos;
  }
  setText(H.hPos, h.pos);
  setText(H.hOf, h.of);
  setText(H.hLap, `${h.lap}/${h.laps}`);
  tower(race, h);
  setText(H.hLapT, h.lapTime ? fmtTime(h.lapTime) : '0:00.000');
  setClass(H.hLapT, 'void', !!p.bad && running && !p.done);
  setText(H.hLast, h.last ? fmtTime(h.last) : '–');
  setText(H.hBest, h.best ? fmtTime(h.best) : '–');
  const mph = S.units === 'mph';
  setText(H.hSpd, Math.round((p.u || 0) * (mph ? 2.237 : 3.6)));
  setText(H.hUnit, mph ? 'mph' : 'km/h');
  setText(H.hGear, running && p.u > 1 ? (p.gear || 0) + 1 : race.state === 'count' ? 1 : 'N');
  // tyres: cold, ready, worn
  const w = p.wear || 0;
  const cold = (p.heat || 0) < 0.5;
  setText(H.tyreE, cold ? 'Cold' : w > 0.7 ? 'Worn' : `${Math.round((1 - w) * 100)}%`);
  setClass(H.hTyre, 'cold', cold);
  setClass(H.hTyre, 'worn', !cold && w > 0.7);
  H.tyreI.style.setProperty('--w', `${Math.round((1 - w) * 100)}%`);
  setClass(H.hLow, 'on', (p.low || 0) > 0.5);
  setClass(H.hWake, 'on', (p.draft || 0) > 0.25);
  setShown(H.hFps, !!S.fps);
  if (S.fps) setText(H.hFps, `${Math.round(fps)} fps`);
  setShown(
    H.hRotate,
    document.body.classList.contains('touchui') && innerHeight > innerWidth && race.clock < 9,
  );
}

/* ---------- what happens ---------- */
const COL = { purple: 'purple', green: 'green', yellow: 'yellow' };
export function event(type, d = {}) {
  if (!hs) return;
  if (type === 'sector' && d.r === hs.race.player) {
    if (d.n === 0) for (const i of H.secs) i.className = '';
    H.secs[d.n].className = COL[d.col] || '';
    // the lap itself is shown when it is over
    if (d.n < 2) split(`Sector ${d.n + 1}`, d.time, d.own ? d.time - d.own : null, d.col);
  }
  if (type === 'lap' && d.r === hs.race.player)
    split(
      d.counts ? `Lap ${d.lap}` : 'Not counted',
      d.time,
      d.was ? d.time - d.was : null,
      !d.counts ? 'yellow' : d.fastest ? 'purple' : !d.was || d.time < d.was ? 'green' : 'yellow',
    );
}
function split(name, time, delta, col) {
  setText(H.hSplitN, name);
  setText(H.hSplitT, fmtTime(time));
  setText(
    H.hSplitD,
    delta === null || Math.abs(delta) < 5e-4 ? '' : `${delta < 0 ? '−' : '+'}${Math.abs(delta).toFixed(3)}`,
  );
  H.hSplit.className = `hSplit ${COL[col] || ''}`;
  H.hSplit.hidden = false;
  replay(H.hSplit, 'in');
  hs.split = 4.2;
}
const LONG = { finish: 3400, last: 2600, gold: 2000, bad: 2300 };
export function message(text, kind) {
  const el = H.hMsg || $('hMsg');
  if (!el) return;
  el.textContent = text;
  el.className = `hMsg ${kind || ''}`;
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(message.t);
  message.t = setTimeout(() => el.classList.remove('show'), LONG[kind] || 1500);
}
