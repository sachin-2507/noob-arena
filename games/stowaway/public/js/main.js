/* global THREE, HUMAN, REAL */
import { Stage } from './stage.js';
import { People, dress, lookFrom, turn } from './people.js';
import { PLACES, STATIONS, station, taskById, DUCTS, CAMS, SEATS, DOORS, makeWorld, whereAt, roomIndex, deckY } from './ship.js'; // prettier-ignore
import { SPEED, HEAR, KILL_REACH, USE_REACH, REPORT_REACH, EYE, cleanConfig, CONFIG } from './sim.js';
import { Nav } from './nav.js';
import { stepOf } from './shipview.js';
import { Net, Solo, newCode, cleanCode } from './net.js';
import { Voice } from './voice.js';
import { input, onCanvas, poll, lock, unlock, locked, buzz } from './input.js';
import { Panel, panelFor, REPAIR } from './tasks.js';
import { makeUI, ROLE, $ } from './ui.js';
import { save, keep } from './store.js';
import * as snd from './sound.js';
const { fx } = snd;

const view = $('view');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now();
const MESS = roomIndex.get('mess');
const AFT = roomIndex.get('aft');

/** Everything this browser knows about the game. */
const G = {
  state: 'load', net: { solo: true, code: '' }, me: -1, phase: 'lobby', roster: new Map(), host: -1, cfg: { ...CONFIG }, open: false,
  role: null, alive: true, mates: new Set(), tasks: [], bar: { d: 0, n: 0 }, killAt: 0, killAll: 1, sabAt: 0, bells: 0, sab: null, sabEnd: 0,
  dead: new Set(), aboard: new Set(), shut: [], meet: null, meetEnd: 0, you: { x: -4, y: 3.2, z: 4, ry: Math.PI }, pitch: 0, duct: -1, cam: -1,
  pick: null, mem: {}, muted: new Set(), lost: false, sail: 0, lastRoom: MESS,
}; // prettier-ignore
const you = G.you;
let st, ppl, nav, panel, ui, voice, arrows;
const world = makeWorld();
let folded = false;
let mapOn = false;
let chatOn = false;
let working = null; // { task, at, repair, fake }
let scanning = 0;
let bob = 0;
let stepAt = 0;
let sentAt = 0;
let sent = '';
let fall = 0; // the last thing the dead see
let scene = null; // someone goes overboard
let lunge = 0;
let use = null;
let victim = null;
let body = null;
let duct = null;
const offs = { n: 0, set: false };

/* ---------------- what buttons and keys do ---------------- */
const inPlay = () => G.phase === 'play' && G.state === 'game';
const act = {
  use() {
    if (working || !use) return;
    use.go();
  },
  kill() {
    if (!victim || G.killAt > now() || !G.alive) return;
    G.net.send({ t: 'pos', ...where() });
    G.net.send({ t: 'kill', v: victim.i });
    lunge = 1;
  },
  report() {
    if (body !== null && G.alive) G.net.send({ t: 'report', b: body });
  },
  duct() {
    if (G.duct >= 0) G.net.send({ t: 'duct', a: 'out' });
    else if (duct !== null) G.net.send({ t: 'duct', a: 'in', i: duct });
  },
  up: () => deck(1),
  down: () => deck(-1),
  sab() {
    if (G.role === 'stow') act.map();
  },
  map() {
    if (!inPlay() && G.phase !== 'lobby') return;
    mapOn = !mapOn;
    if (mapOn) stopWork();
    act.focus();
  },
  sabotage(k) {
    G.net.send({ t: 'sab', k });
    fx('click');
  },
  doors(r) {
    if (r < 0 || !ui.canShut(r)) return ui.toast('That place has no doors');
    if ((G.shutAt?.[r] || 0) > now())
      return ui.toast(`Those doors need ${Math.ceil((G.shutAt[r] - now()) / 1000)} s more`);
    (G.shutAt ||= {})[r] = now() + 26000;
    G.net.send({ t: 'sab', k: 'doors', r });
  },
  chat(v) {
    if (G.phase === 'play' && G.alive && v !== false)
      return ui.toast('The living talk by voice, or at the table');
    chatOn = v ?? !chatOn;
    act.focus();
    if (chatOn) ui.focusType();
  },
  say: (o) => G.net.send({ t: 'say', ...o }),
  vote: (v) => {
    if (!G.meet || G.meet.mine !== undefined) return;
    G.meet.mine = v;
    G.net.send({ t: 'vote', v });
    ui.meet();
  },
  async mic() {
    if (G.net.solo) return ui.toast('Bots do not talk. Voice works on a ship of your own.');
    if (G.open) return ui.toast('There is no voice on public ships');
    if (G.cfg.voice === 'off') return ui.toast('Voice is off on this ship');
    if (voice.on) return voice.stop();
    const why = await voice.start();
    ui.toast(why || (save.push ? 'Hold V to talk' : 'People near you can hear you now'));
  },
  mute(i) {
    if (!G.muted.delete(i)) G.muted.add(i);
  },
  menu() {
    if (G.state !== 'game') return ui.unsheet();
    if (ui.unsheet()) return;
    if (!$('end').hidden) return ui.endOff();
    if (working) return stopWork();
    if (mapOn) return act.map();
    if (chatOn && !G.meet) return act.chat(false);
    if (G.cam >= 0) return leaveCam();
    ui.menu();
  },
  view() {
    save.view = save.view === 1 ? 3 : 1;
    keep();
  },
  guide() {
    save.guide = !save.guide;
    keep();
    ui.toast(save.guide ? 'Arrows on' : 'Arrows off', 1400);
  },
  cfg(c) {
    G.net.send({ t: 'cfg', c });
    save.cfg = { ...(save.cfg || {}), ...c };
    keep();
  },
  start: () => G.net.send({ t: 'start' }),
  again: () => G.net.send({ t: 'again' }),
  fold() {
    folded = !folded;
    ui.fold(folded);
    act.focus();
    if (!folded) return;
    lock(view);
  },
  async link() {
    const url = `${location.origin}${location.pathname}?ship=${G.net.code}`;
    try {
      if (navigator.share && input.kind === 'touch')
        await navigator.share({ title: 'Stowaway', text: 'Come aboard', url });
      else {
        await navigator.clipboard.writeText(url);
        ui.toast('Link copied');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') ui.toast(url, 9000);
    }
  },
  leave() {
    G.net.close?.();
    voice.stop();
    home();
  },
  apply() {
    input.sens = save.sens;
    input.invert = save.invert;
    snd.volume(save.vol, save.voiceVol);
    if (voice) voice.mode = save.push ? 'push' : 'open';
    if (ppl) ppl.names = save.names;
  },
  /** Who has the keys: the game, or something lying over it. */
  focus() {
    const over = working || mapOn || G.meet || !$('sheet').hidden || !$('end').hidden || (G.phase === 'lobby' && !folded) || chatOn; // prettier-ignore
    const was = input.active;
    input.active = G.state === 'game' && !over && !scene;
    $('map').hidden = !mapOn;
    ui.chat(
      G.state === 'game' && (chatOn || (!!G.meet && G.meet.step !== 'gather' && G.meet.step !== 'out')),
      !!G.meet,
    );
    if (!input.active) unlock();
    else if (!was && input.kind === 'keys' && document.activeElement?.blur) document.activeElement.blur();
  },
};
function deck(d) {
  if (G.alive || !inPlay()) return;
  you.y = clamp(you.y + d * 3.2, 0, 6.4);
}
const where = () => ({ x: +you.x.toFixed(2), y: +you.y.toFixed(2), z: +you.z.toFixed(2), r: +you.ry.toFixed(2), m: mode() }); // prettier-ignore
const mode = () => (scanning ? 5 : working ? 3 : you.v > 2.6 ? 2 : you.v > 0.3 ? 1 : 0);

input.on = (a, v) => {
  if (a === 'kind') return ui?.port();
  if (a === 'stick') return ui?.stick(v);
  if (a === 'menu') return act.menu();
  if (a === 'lock') {
    // the mouse was let go with Escape: that is the menu
    if (!v && input.active && G.state === 'game' && document.hasFocus() && !working) act.menu();
    return;
  }
  if (a === 'nav') return working ? panel.nav(v) : ui.nav(v);
  if (a === 'hold') return working ? (panel.hold(v), true) : false;
  if (a === 'press') return !working && document.activeElement?.click?.();
  if (a === 'close') {
    if (mapOn) return (act.map(), true);
    if (working) return (stopWork(), true);
    return false;
  }
  if (G.cam >= 0 || G.duct >= 0) {
    if (a === 'use' && G.cam >= 0) return leaveCam();
    if (a === 'use' || a === 'duct') return act.duct();
  }
  if (!input.active) return;
  act[a]?.(v);
};
for (const b of document.querySelectorAll('[data-e]')) {
  b.onclick = () => {
    const w = +b.dataset.e;
    if (G.cam >= 0) return w ? seeCam((G.cam + w + CAMS.length) % CAMS.length) : leaveCam();
    G.net.send(w ? { t: 'duct', a: 'go', w } : { t: 'duct', a: 'out' });
  };
}

/* ---------------- jobs ---------------- */
function startWork(o) {
  working = o;
  scanning = 0;
  $('work').hidden = false;
  $('work-title').textContent = o.title;
  const j = panel.open(o.kind, {
    mem: G.mem, at: o.at, send: (m) => G.net.send(m), live: () => G.sab,
    done() {
      if (o.task && !o.fake) G.net.send({ t: 'task', k: o.task });
      if (o.fix) G.net.send({ t: 'fix', at: o.at, ok: 1 });
      stopWork();
    },
  }); // prettier-ignore
  $('work-hint').textContent = j.hint;
  act.focus();
}
function stopWork() {
  if (!working) return;
  working = null;
  panel.close();
  $('work').hidden = true;
  act.focus();
}
function seeCam(i) {
  G.cam = i;
  G.net.send({ t: 'cam', i });
  fx('click', null, { gain: 0.4 });
}
function leaveCam() {
  if (G.cam < 0) return;
  G.cam = -1;
  G.net.send({ t: 'cam', i: -1 });
}

/** Everything that can be done from here, the nearest thing first. */
const reach = (s, r = USE_REACH - 0.15) =>
  Math.hypot(you.x - s.sx, you.z - s.sz) < r && Math.abs(you.y - s.y) < 1.4;
function look() {
  use = victim = body = duct = null;
  if (!inPlay() || G.role === 'watch' || G.duct >= 0 || G.cam >= 0 || fall > 0) return;
  const eye = { x: you.x, y: you.y + 1.3, z: you.z };
  const sees = (x, y, z) => world.clear(eye, { x, y, z });
  const list = [];
  const add = (d, short, label, go) => list.push({ d, short, label, go });
  if (G.sab && G.alive) {
    const need = {
      lights: ['breaker'],
      jam: ['antenna'],
      heat: ['coolP', 'coolS'],
      flood: ['bilgeA', 'bilgeB'],
    }[G.sab.k];
    for (const id of need) {
      if (G.sab.fixed?.[id] || !reach(station[id], USE_REACH + 0.2)) continue;
      add(-1, 'Fix', { lights: 'Switch the lights on', jam: 'Tune the radio', heat: 'Hold the cooling valve', flood: 'Pump the water out' }[G.sab.k], () => startWork({ kind: REPAIR[id], at: id, repair: G.sab.k, fix: G.sab.k === 'flood' || G.sab.k === 'jam', title: PLACES[roomIndex.get(station[id].room)].name })); // prettier-ignore
    }
  }
  for (const t of G.tasks) {
    if (t.at >= t.steps.length) continue;
    const s = station[t.steps[t.at]];
    if (!reach(s)) continue;
    const def = taskById[t.id];
    const fake = G.role === 'stow' || G.role === 'castaway';
    const d = Math.hypot(you.x - s.sx, you.z - s.sz) - (G.pick === t.id ? 1 : 0);
    if (t.id === 'scan') {
      if (!scanning) add(d, fake ? 'Pretend' : 'Use', def.name, () => ((scanning = 0.001), fx('scan')));
    } else add(d, fake ? 'Pretend' : 'Use', fake ? `Pretend: ${def.name.toLowerCase()}` : def.name, () => startWork({ kind: panelFor(t.id, t.at, s.id), at: s.id, task: t.id, fake, title: def.name })); // prettier-ignore
  }
  if (G.alive && !G.sab && G.bells > 0 && Math.hypot(you.x + 4, you.z) < 1.95 && Math.abs(you.y - 3.2) < 1) add(1.2, 'Ring', 'Ring the bell and call everybody', () => G.net.send({ t: 'bell' })); // prettier-ignore
  if (G.alive && G.sab?.k !== 'jam' && reach(station.cams, 2.4))
    add(1.6, 'Watch', 'Look at the cameras', () => seeCam(0));
  use = list.sort((a, b) => a.d - b.d)[0] || null;
  if (!G.alive) return;
  let bd = REPORT_REACH;
  for (const b of ppl.bodies.values()) {
    const d = Math.hypot(b.x - you.x, b.z - you.z);
    if (d < bd && Math.abs(b.y - you.y) < 2 && sees(b.x, b.y + 0.5, b.z)) [body, bd] = [b.i, d];
  }
  if (G.role === 'stow') {
    let vd = KILL_REACH;
    for (const f of ppl.map.values()) {
      if (!f.seen || f.own || f.ghost || G.mates.has(f.i) || G.dead.has(f.i)) continue;
      const d = Math.hypot(f.x - you.x, f.z - you.z);
      if (d < vd && Math.abs(f.y - you.y) < 1.2 && sees(f.x, f.y + 1.2, f.z)) [victim, vd] = [f, d];
    }
  }
  if (G.role === 'stow' || G.role === 'engineer') {
    let dd = 1.7;
    for (const q of DUCTS) {
      const d = Math.hypot(q.x - you.x, q.z - you.z);
      if (d < dd && Math.abs(q.y - you.y) < 1) [duct, dd] = [q.i, d];
    }
  }
}

/* ---------------- what the ship says ---------------- */
const on = {
  welcome(m) {
    G.me = m.you;
    G.open = m.open;
    G.phase = m.phase;
    G.role = null;
    G.alive = true;
    G.lost = false;
    G.duct = G.cam = -1;
    G.meet = null;
    [you.x, you.y, you.z, you.ry] = m.at;
    offs.set = false;
    ppl.clear();
  },
  roster(m) {
    G.host = m.host;
    G.cfg = m.cfg;
    G.roster = new Map(m.list.map((p) => [p.i, p]));
    for (const i of [...ppl.map.keys()]) if (!G.roster.has(i)) ppl.remove(i);
    ui.port();
    ui.meet();
  },
  role(m) {
    const first = G.phase === 'reveal';
    Object.assign(G, { role: m.role, alive: m.alive, mates: new Set(m.mates), tasks: m.tasks.map(([id, steps, at]) => ({ id, steps, at })), bells: m.bells, killAt: now() + m.kill, sabAt: now() + m.sab }); // prettier-ignore
    if (first) {
      Object.assign(G, {
        pick: null,
        mem: {},
        dead: new Set(),
        aboard: new Set(G.roster.keys()),
        shutAt: {},
      });
      const [name, text] = ROLE[m.role];
      const mates = [...G.mates].filter((i) => i !== G.me).map(ui.name);
      ui.card(name, `${text}\n${m.role === 'stow' ? (mates.length ? `With you: ${mates.join(', ')}` : 'You are alone.') : `${m.n === 1 ? 'There is one stowaway' : `There are ${m.n} stowaways`} aboard.`}`, 'black' + (m.role === 'stow' ? ' red' : ''), 6300); // prettier-ignore
      fx(m.role === 'stow' ? 'sting' : 'horn');
    }
    ui.jobs();
    ui.meet();
  },
  phase(m) {
    const was = G.phase;
    G.phase = m.p;
    if (m.p !== 'meeting') G.meet = null;
    if (m.p === 'reveal') {
      stopWork();
      G.dead = new Set();
      ppl.setBodies([], () => null);
      ui.endOff();
      ui.unsheet();
      mapOn = chatOn = false;
      fall = 0;
    }
    if (m.p === 'play' && was !== 'play') {
      scene = null;
      ui.card('');
      if (was === 'reveal')
        ui.toast(
          G.role === 'stow' ? 'Blend in. Your chance comes soon.' : 'Follow the arrows to your first job',
          5000,
        );
    }
    if (m.p === 'end') {
      stopWork();
      mapOn = false;
      scene = null;
      ui.card('');
      G.duct = G.cam = -1;
      const won = ui.end(m);
      fx(won ? 'win' : 'lose');
      if (G.role && G.role !== 'watch') {
        save.rounds++;
        if (won) save.wins++;
        if (G.role === 'stow') (save.stowRounds++, won && save.stowWins++);
        keep();
      }
    }
    if (m.p === 'lobby') {
      Object.assign(G, { role: null, alive: true, tasks: [], sab: null, dead: new Set(), duct: -1, cam: -1 });
      folded = false;
      ui.fold(false);
      ppl.setBodies([], () => null);
      for (const f of ppl.map.values()) f.ghost = false;
    }
    ui.port();
    ui.meet();
    ui.jobs();
    act.focus();
  },
  at(m) {
    const far = Math.hypot(m.x - you.x, m.z - you.z);
    Object.assign(you, { x: m.x, y: m.y, z: m.z });
    if (m.ry !== undefined) you.ry = m.ry;
    if (far > 3) G.pitch = 0;
  },
  auto(m) {
    G.sail = now() + m.left;
  },
  s(m) {
    const off = m.n - now();
    offs.n = !offs.set || Math.abs(off - offs.n) > 1500 ? off : Math.max(off, offs.n - 0.4);
    offs.set = true;
    const here = new Set();
    let made = 0;
    for (const [i, x, y, z, ry, mo, flags] of m.p) {
      const info = G.roster.get(i);
      if (!info || i === G.me) continue;
      here.add(i);
      // (a figure takes a moment to make: a full ship comes in a few at a time)
      if (!ppl.map.has(i) && ++made > 3) continue;
      const f = ppl.get(i, info, !!(flags & 1));
      const p = { n: m.n, x: x / 100, y: y / 100, z: z / 100, ry: ry / 100, m: mo };
      if (!f.seen || !f.q.length) Object.assign(f, { x: p.x, y: p.y, z: p.z, ry: p.ry, q: [p], spd: 0 });
      else f.q.push(p);
      if (f.q.length > 12) f.q.shift();
      // (a page lying behind others draws nothing, but voices still need to know where everybody is)
      if (document.hidden) Object.assign(f, { x: p.x, y: p.y, z: p.z });
      f.seen = !(flags & 2);
    }
    for (const [i, f] of ppl.map) if (!here.has(i) && !f.own) f.seen = false;
    ppl.setBodies(m.b.map(([i, x, y, z, ry]) => [i, x / 100, y / 100, z / 100, ry / 100]), (i) => G.roster.get(i)); // prettier-ignore
    G.watched = m.c;
  },
  cool(m) {
    if (m.kill !== undefined) [G.killAt, G.killAll] = [now() + m.kill, Math.max(1, m.kill)];
    if (m.sab !== undefined) G.sabAt = now() + m.sab;
  },
  killed(m) {
    G.alive = false;
    G.dead.add(G.me);
    stopWork();
    mapOn = false;
    leaveCam();
    fall = 0.001;
    $('toast').textContent = '';
    fx('sting');
    buzz(1, 400);
    ui.card('You are dead', `${ui.name(m.by)} was the one. Your ghost can still finish your jobs, and walk through walls.`, 'red', 5200); // prettier-ignore
    act.focus();
  },
  fx(m) {
    const p = m.d !== undefined ? DUCTS[m.d] : m.v === G.me ? null : ppl.map.get(m.v);
    if (m.k === 'kill') {
      fx('kill', p, { gain: 0.8, reach: 22 });
      if (m.a === G.me) (save.kills++, keep(), buzz(0.8, 160));
    } else {
      fx('clank', p, { gain: 0.6, reach: 20 });
      if (m.d !== undefined) st.ship.flap(m.d);
    }
  },
  duct(m) {
    G.duct = m.i;
    if (m.i >= 0) Object.assign(you, { x: DUCTS[m.i].x, y: DUCTS[m.i].y, z: DUCTS[m.i].z });
    fx('clank', null, { gain: 0.35 });
    G.pitch = 0;
  },
  task(m) {
    const t = G.tasks.find((q) => q.id === m.k);
    if (!t) return;
    t.at = m.at;
    if (t.at >= t.steps.length) {
      save.jobs++;
      keep();
      if (G.pick === t.id) G.pick = null;
      if (G.tasks.every((q) => q.at >= q.steps.length))
        ui.toast('All your jobs are done. Watch the others now.');
    }
    ui.jobs();
  },
  bar(m) {
    G.bar = m;
    ui.jobs();
  },
  sab(m) {
    const was = G.sab?.k;
    G.sab = m.k ? m : null;
    G.sabEnd = now() + (m.left || 0);
    if (m.k && m.k !== was) {
      fx(m.k === 'lights' ? 'down' : 'alarm');
      if (m.k === 'jam') leaveCam();
    } else if (!m.k && was) {
      fx(was === 'lights' ? 'up' : 'good');
      if (working?.repair) stopWork();
      if (G.phase === 'play') ui.toast({ lights: 'The lights are back', jam: 'The radio works again', heat: 'The engines are cooling down', flood: 'The water is out' }[was]); // prettier-ignore
    }
  },
  doors(m) {
    const old = new Set(G.shut);
    G.shut = m.shut;
    world.shut.fill(0);
    for (const i of m.shut) world.shut[i] = 1;
    st.ship.setDoors(m.shut);
    const d = m.shut.find((i) => !old.has(i)) ?? G.shut.find((i) => !m.shut.includes(i));
    if (d !== undefined || old.size > m.shut.length)
      fx('door', DOORS[d ?? [...old][0]], { gain: 0.8, reach: 18 });
  },
  meet(m) {
    const first = !G.meet;
    G.phase = 'meeting';
    if (first) {
      G.lastRoom = whereAt(you.x, you.y, you.z);
      if (G.lastRoom < 0) G.lastRoom = MESS;
      stopWork();
      mapOn = chatOn = false;
      G.cam = G.duct = -1;
      scanning = 0;
      ui.clearLog();
      ui.unsheet();
      for (const i of m.fresh) G.dead.add(i);
      const by = m.by === G.me ? 'You' : ui.name(m.by);
      if (m.body >= 0) {
        ui.card(`${ui.name(m.body)} is dead`, `${by} found the body in the ${ui.room(m.room)}.`, 'red', 3900);
        fx('sting');
      } else {
        ui.card('Everybody to the table', `${by} rang the bell.`, '', 3900);
        fx('bell');
      }
      ui.note(
        m.body >= 0 ? `${by} found ${ui.name(m.body)} in the ${ui.room(m.room)}.` : `${by} rang the bell.`,
      );
      const more = m.fresh.filter((i) => i !== m.body);
      if (more.length) ui.note(`Also gone: ${more.map(ui.name).join(', ')}.`);
    }
    const old = G.meet || {};
    G.meet = { ...old, step: m.step, voted: m.voted, body: m.body, room: m.room };
    if (first && m.by === G.me && m.body >= 0) G.meet.found = m.body;
    G.meetEnd = now() + m.left;
    if (m.step === 'vote') fx('toll');
    ui.meet();
    ui.jobs();
    act.focus();
  },
  voted(m) {
    if (!G.meet) return;
    if (!G.meet.voted.includes(m.i)) G.meet.voted = [...G.meet.voted, m.i];
    fx('vote', null, { gain: 0.3 });
    ui.meet();
  },
  count(m) {
    Object.assign(G.meet || {}, { step: 'result', votes: m.votes, out: m.out, tie: m.tie });
    G.meetEnd = now() + m.left;
    ui.meet();
    fx('toll');
  },
  out(m) {
    if (G.meet) G.meet.step = 'out';
    const info = G.roster.get(m.i);
    ui.meet();
    if (info) overboard(info, m);
    act.focus();
  },
  dead(m) {
    for (const i of m.list) G.dead.add(i);
    ui.meet();
  },
  note(m) {
    if (m.k === 'few') ui.toast('At least four are needed. Add some bots.');
    if (m.k === 'bellsab') ui.toast('Put the trouble right first');
    if (m.k === 'bellwait') ui.toast('The bell has only just been rung');
    if (m.k === 'ductwait') ui.toast(`You need ${m.s} s to catch your breath`);
    if (m.k === 'doctor') ui.note(`Doctor: ${ui.name(m.p)} died about ${m.s} seconds before being found.`);
  },
  say(m) {
    if (!G.muted.has(m.i)) ui.say(m);
  },
};
const hooks = {
  msg: (m) => on[m.t]?.(m),
  voice: (b) => voice.hear(b),
  state(s) {
    if (s === 'open') G.lost = false;
    if (s === 'lost') G.lost = true;
    if (s === 'closed' || s === 'full' || s === 'elsewhere') {
      const why = { closed: 'The ship cannot be reached. Look at your connection and try again.', full: 'That ship is full.', elsewhere: 'You came aboard in another tab.' }[s]; // prettier-ignore
      act.leave();
      ui.toast(why, 6000);
    }
  },
};

/* ---------------- aboard and ashore ---------------- */
const me = () => ({ name: save.name || 'Sailor', look: save.look || {}, key: save.seat });
function enter() {
  G.state = 'game';
  G.roster = new Map();
  G.sab = G.meet = null;
  G.shut = [];
  world.shut.fill(0);
  ppl.clear();
  folded = mapOn = chatOn = false;
  ui.fold(false);
  ui.clearLog();
  ui.jobs();
  $('home').hidden = true;
  $('hud').hidden = false;
  snd.wake();
  act.apply();
}
function solo() {
  enter();
  nav ||= new Nav(world, SEATS[0]);
  const cfg = cleanConfig({ bots: save.bots, ...(save.cfg || {}) });
  if (cfg.bots < 5) cfg.bots = 11;
  // (it gets a world of its own: doors shut there first, and here when word comes)
  G.net = new Solo(hooks, me(), cfg, { nav });
  G.net.tick();
  G.net.send({ t: 'start' });
  act.focus();
}
function board(code) {
  enter();
  nav ||= new Nav(world, SEATS[0]);
  G.phase = 'lobby';
  G.net = new Net(hooks);
  G.net.connect(code, me());
  history.replaceState(null, '', /^SHIP\d$/.test(code) ? location.pathname : `?ship=${code}`);
  act.focus();
}
function home() {
  $('toast').textContent = '';
  G.state = 'home';
  G.phase = 'lobby';
  G.net = { solo: true, code: '', send() {}, tick() {}, close() {} };
  G.sab = G.meet = null;
  scene = null;
  fall = 0;
  working && stopWork();
  mapOn = chatOn = false;
  ppl.clear();
  st.ship.setDoors([]);
  for (const id of ['hud', 'port', 'meet', 'end', 'eyes', 'chat', 'map']) $(id).hidden = true;
  ui.card('');
  $('home').hidden = false;
  history.replaceState(null, '', location.pathname);
  act.focus();
  Net.ships().then((s) => ($('h-count').textContent = !s ? 'No connection just now' : s.n ? `${s.n} waiting aboard` : 'Sails with whoever is there')); // prettier-ignore
}

/* ---------------- somebody goes overboard ---------------- */
const DROPS = 150;
let splash = null;
/** The splash, made once while loading. */
function makeSplash() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const s = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  s.addColorStop(0, 'rgba(255,255,255,1)');
  s.addColorStop(0.45, 'rgba(255,255,255,.55)');
  s.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  const o = { color: 0x9fb6c2, map, transparent: true, depthWrite: false };
  const drops = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ ...o, size: 0.17, opacity: 0.8 })); // prettier-ignore
  drops.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
  drops.frustumCulled = false;
  const foam = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ ...o, opacity: 0.5, depthTest: false }),
  );
  foam.rotation.x = -Math.PI / 2;
  st.scene.add(drops, foam);
  splash = { drops, foam, show: (on) => (drops.visible = foam.visible = on) };
}
function overboard(info, m) {
  const f = ppl.make(info.i, info.n, info.l);
  f.tag.visible = false;
  HUMAN.near(f.P, true);
  splash.show(false);
  // (most of the water goes up in a crown, some of it straight up behind the body)
  const v = Array.from({ length: DROPS }, (_, i) => [Math.random() * 7, i % 3 ? 0.5 + Math.random() * 0.6 : Math.random() * 0.25, (i % 3 ? 1.8 : 3.4) + Math.random() * 3.2]); // prettier-ignore
  scene = { t: 0, f, m, info, v };
}
function endScene() {
  ppl.drop(scene.f);
  splash.show(false);
  scene = null;
}
function playScene(dt) {
  const s = scene;
  const old = s.t;
  s.t += dt;
  const r = s.f.P.root;
  const [x, z] = [-26, -10.2];
  const T = 1.9;
  const t = s.t - T;
  const c = st.cam;
  const y = t < 0 ? deckY(2) + 1.08 : deckY(2) + 1.08 + 1.4 * t - 4.6 * t * t;
  r.visible = y > 0.2;
  r.position.set(x - Math.max(0, t) * 0.7, y, z - Math.max(0, t) * 1.1);
  r.rotation.set(t < 0 ? Math.sin(s.t * 5) * 0.09 : t * 1.9, Math.PI + (t > 0 ? t * 0.7 : 0), 0, 'YXZ');
  HUMAN.anim(s.f.P, dt, t < 0 ? 'idle' : 'air', 0);
  const hit = 1.33;
  if (t > hit) {
    if (old - T <= hit) {
      fx('splash', null, { gain: 0.9 });
      splash.show(true);
    }
    const a = splash.drops.geometry.attributes.position;
    const q = t - hit;
    s.v.forEach(([d, k, up], i) => a.setXYZ(i, x - 0.9 + Math.cos(d) * k * 2.4 * q, 1 + up * q - 5 * q * q, z - 1.5 + Math.sin(d) * k * 2.4 * q)); // prettier-ignore
    a.needsUpdate = true;
    splash.drops.visible = q < 1.6;
    splash.foam.position.set(x - 0.9, 1.12, z - 1.5);
    splash.foam.scale.setScalar(1.4 + 3.2 * Math.sqrt(q));
    splash.foam.material.opacity = 0.55 * Math.max(0, 1 - q / 3.6);
  }
  const k = Math.min(1, s.t / 9);
  c.position.set(-20.6 + k * 1.2, 6.9 - k * 0.5, -15.6 - k * 1.6);
  c.lookAt(x + 0.5, 6.9 - Math.min(1.2, Math.max(0, t)) * 2.6, z);
  // lightning, just as they go
  if (old < T - 0.25 && s.t >= T - 0.25) st.bolt = 1;
  if (s.t > 4.1 && !s.told) {
    s.told = true;
    const { stow, left, i } = s.m;
    const n = i === G.me ? 'You were' : `${s.info.n} was`;
    ui.card(stow < 0 ? 'Overboard' : stow ? 'A stowaway' : 'Not a stowaway', stow < 0 ? `${s.info.n} is gone.` : `${n} ${stow ? '' : 'not '}one of them. ${left ? `${left} still aboard.` : 'None are left.'}`, `low${stow > 0 ? '' : ' red'}`); // prettier-ignore
  }
}

/* ---------------- arrows on the floor ---------------- */
class Arrows {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    const v = [[0, 0.2], [0.17, -0.02], [0.17, -0.16], [0, 0.06], [-0.17, -0.16], [-0.17, -0.02]]; // prettier-ignore
    g.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(([x, z]) => [x, 0, z]), 3)); // prettier-ignore
    g.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 5, 3, 4, 5].flatMap((q, i, a) => (i % 3 ? [] : [a[i], a[i + 2], a[i + 1], a[i], a[i + 1], a[i + 2]]))); // prettier-ignore
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); // prettier-ignore
    this.mat.color.copy(REAL.C('#ffd9a0', 0.9));
    this.mesh = new THREE.InstancedMesh(g, this.mat, 14);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.goals = new Map();
    this.next = 0;
    this.o = new THREE.Object3D();
    this.way = [];
  }
  goal() {
    if (!inPlay() || !save.guide || G.duct >= 0) return null;
    if (G.sab && G.alive && G.role !== 'stow') {
      const need = { lights: ['breaker'], jam: ['antenna'], heat: ['coolP', 'coolS'], flood: ['bilgeA', 'bilgeB'] }[G.sab.k].filter((id) => !G.sab.fixed?.[id] && !G.sab.hold?.[id]); // prettier-ignore
      return this.near(need);
    }
    const open = G.tasks.filter((t) => t.at < t.steps.length);
    const one = open.find((t) => t.id === G.pick);
    if (one) return one.steps[one.at];
    return G.role === 'stow' ? null : this.near(open.map((t) => t.steps[t.at]));
  }
  near(ids) {
    let [best, bd] = [null, 1e9];
    for (const id of ids) {
      const d = nav.far(you.x, you.y, you.z, this.node(id)) - (id === this.last ? 4 : 0);
      if (d < bd) [best, bd] = [id, d];
    }
    return best;
  }
  node(id) {
    if (!this.goals.has(id)) this.goals.set(id, nav.at(station[id].sx, station[id].y, station[id].sz));
    return this.goals.get(id);
  }
  tick(t) {
    if (t > this.next) {
      this.next = t + 260;
      const id = (this.last = nav ? this.goal() : null);
      this.way = [];
      if (id) {
        const f = nav.field(this.node(id));
        let n = nav.at(you.x, you.y, you.z);
        let dist = 0;
        let from = null;
        for (let i = 0; i < 60 && n >= 0 && f[n] > 0 && this.way.length < 14; i++) {
          let best = n;
          for (const m of nav.links[n]) if (f[m] < f[best]) best = m;
          if (best === n) break;
          const [a, b] = [nav.nodes[n], nav.nodes[best]];
          dist += Math.hypot(b.x - a.x, b.z - a.z);
          if (dist > 1.3 && (!from || Math.hypot(b.x - from.x, b.z - from.z) > 0.85)) {
            const c = nav.nodes[nav.links[best].reduce((q, m) => (f[m] < f[q] ? m : q), best)];
            if (c !== b) this.way.push([b.x, b.y, b.z, Math.atan2(c.x - a.x, c.z - a.z)]);
            from = b;
          }
          n = best;
        }
      }
    }
    const { o, mesh } = this;
    this.way.forEach(([x, y, z, r], i) => {
      const d = Math.hypot(x - you.x, z - you.z);
      o.position.set(x, y + 0.02, z);
      o.rotation.y = r;
      // a ripple running ahead
      o.scale.setScalar(Math.min(1, Math.max(0.01, (d - 0.7) * 1.4)) * (0.8 + 0.25 * Math.max(0, Math.sin(t / 170 - i * 0.7)))); // prettier-ignore
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.count = this.way.length;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ---------------- every frame ---------------- */
function move(dt) {
  const ghost = !G.alive;
  const free = (inPlay() || G.phase === 'lobby') && G.duct < 0 && G.cam < 0 && !working && !fall && !scene;
  const mx = free ? input.mx : 0;
  const my = free ? input.my : 0;
  if (G.cam < 0) {
    you.ry += input.lx;
    G.pitch = clamp(G.pitch + input.ly, -1.35, 1.3);
  }
  input.lx = input.ly = 0;
  const top = SPEED * G.cfg.speed * (ghost ? 1.7 : input.soft ? 0.48 : 1);
  const [s, c] = [Math.sin(you.ry), Math.cos(you.ry)];
  // the way you look is (s, c); your right hand is (-c, s)
  const [wx, wz] = [(s * my - c * mx) * top, (c * my + s * mx) * top];
  const k = 1 - Math.exp(-14 * dt);
  you.vx = (you.vx || 0) + (wx - (you.vx || 0)) * k;
  you.vz = (you.vz || 0) + (wz - (you.vz || 0)) * k;
  const old = [you.x, you.z];
  if (ghost && G.phase !== 'lobby') {
    you.x = clamp(you.x + you.vx * dt, -57, 57);
    you.z = clamp(you.z + you.vz * dt, -13, 13);
    const f = world.floor(you.x, you.z, you.y);
    if (f > -50) you.y += (f - you.y) * Math.min(1, dt * 9);
  } else if (G.duct < 0 && (Math.abs(you.vx) + Math.abs(you.vz) > 0.02 || free))
    world.walk(you, you.vx, you.vz, dt);
  const v = Math.hypot(you.x - old[0], you.z - old[1]) / Math.max(dt, 0.001);
  you.v = v > 12 ? 0 : (you.v || 0) + (v - (you.v || 0)) * Math.min(1, dt * 12);
  // steps
  if (!ghost && you.v > 0.6) {
    bob += dt * (3.4 + you.v * 1.15);
    if (Math.floor(bob / Math.PI) !== stepAt) {
      stepAt = Math.floor(bob / Math.PI);
      fx('step', null, { gain: you.v > 2.6 ? 0.16 : 0.05, arg: stepOf(G.at) });
    }
  }
  // the health check
  if (scanning) {
    if (!reach(station.scan, 1.3) || you.v > 0.6 || !inPlay()) {
      scanning = 0;
      ui.toast('Stand still on the plate');
    } else {
      const o = Math.floor(scanning);
      scanning += dt;
      if (Math.floor(scanning) !== o) fx('scan', null, { gain: 0.3 });
      if (scanning > 7) {
        scanning = 0;
        G.net.send({ t: 'task', k: 'scan' });
        fx('good');
      }
    }
  }
  const t = now();
  const w = where();
  const key = JSON.stringify(w);
  if (t - sentAt > 1000 || (t - sentAt > 66 && key !== sent)) {
    sentAt = t;
    sent = key;
    if (G.me >= 0 && G.phase !== 'end') G.net.send({ t: 'pos', ...w });
  }
}

/** Everybody else, a little behind the truth so that they move smoothly. */
function others(dt) {
  const rt = now() + offs.n - 190;
  const dark = G.sab?.k === 'lights' && G.role !== 'stow' && G.alive;
  for (const f of ppl.map.values()) {
    if (f.own) continue;
    const q = f.q;
    while (q.length > 2 && q[1].n <= rt) q.shift();
    if (!q.length) continue;
    const a = q[0];
    const b = q[1] || a;
    const k = b === a ? 1 : clamp((rt - a.n) / (b.n - a.n), 0, 1);
    const [ox, oz] = [f.x, f.z];
    const far = Math.hypot(b.x - a.x, b.z - a.z) > 3;
    f.x = far ? b.x : a.x + (b.x - a.x) * k;
    f.y = far ? b.y : a.y + (b.y - a.y) * k;
    f.z = far ? b.z : a.z + (b.z - a.z) * k;
    f.ry = turn(f.ry, turn(a.ry, b.ry, k), 1 - Math.exp(-16 * dt));
    f.mode = b.m;
    const v = Math.hypot(f.x - ox, f.z - oz) / Math.max(dt, 0.004);
    f.spd += ((v > 14 ? 0 : v) - f.spd) * Math.min(1, dt * 9);
    if (f.seen && !f.ghost && f.spd > 0.6) {
      const s = f.step;
      f.step += dt * (3.4 + f.spd * 1.15);
      if (f.spd > 2.5 && Math.floor(f.step / Math.PI) !== Math.floor(s / Math.PI)) fx('step', f, { gain: 0.34, reach: 11, arg: stepOf(whereAt(f.x, f.y, f.z)) }); // prettier-ignore
    }
    if (dark && f.seen) f.tag.material.opacity = 0;
  }
}

const eye = new THREE.Vector3();
const dir = { x: 0, y: 0, z: 0 };
let own = null;
/** Puts the camera where the player's eyes (or the camera behind them) are. */
function camera(dt) {
  const c = st.cam;
  let show = -1;
  let third = false;
  if (scene) {
    playScene(dt);
    show = AFT;
  } else if (G.state === 'home') {
    const t = now() / 1000;
    if (!$('sheet').hidden && $('sheet').classList.contains('look')) {
      // in front of the mirror
      const wide = innerWidth > innerHeight;
      c.position.set(wide ? 0.95 : 1.7, deckY(1) + 1.3, 4.2 - (wide ? 0.5 : 0));
      c.rotation.set(wide ? -0.16 : -0.42, Math.PI / 2, 0, 'YXZ');
      show = MESS;
    } else {
      const a = 0.9 + Math.sin(t * 0.03) * 0.5;
      c.position.set(16 + Math.sin(a) * 62, 13 + Math.sin(t * 0.07) * 3, Math.cos(a) * 52);
      c.lookAt(-6 - Math.sin(a) * 22, 6.4, -Math.cos(a) * 6);
      show = -3;
    }
  } else if (G.cam >= 0) {
    const q = CAMS[G.cam];
    c.position.set(q.x, q.y, q.z);
    c.lookAt(q.tx + Math.sin(now() / 2600) * 1.4, q.ty, q.tz);
    show = whereAt(q.x, q.y - 1.2, q.z);
  } else if (G.meet || G.phase === 'reveal') {
    const t = now() / 1000;
    c.position.set(-4 + Math.sin(t * 0.06) * 5.6, deckY(1) + 2.25, Math.cos(t * 0.06) * 5.6);
    c.lookAt(-4, deckY(1) + 0.95, 0);
    // (beside the panels, not behind them)
    if (innerWidth > innerHeight && G.meet) c.rotateY(0.12);
    show = MESS;
    third = true;
  } else {
    const b = Math.min(1, (you.v || 0) / 4);
    let h = EYE + Math.sin(bob * 2) * 0.022 * b;
    let roll = Math.sin(bob) * 0.0035 * b;
    let pitch = G.pitch;
    if (G.duct >= 0) h = 0.2;
    if (fall) {
      fall = Math.min(1, fall + dt * 1.1);
      const e = Math.min(1, fall * fall * 2.2);
      h = EYE - e * 1.36;
      roll = e * 1.15;
      if (fall >= 1) {
        fall = 0;
        G.pitch = 0;
      }
    }
    // the ship rolls a little in the swell
    const t = now() / 1000;
    roll += Math.sin(t * 0.55) * 0.007;
    pitch += Math.sin(t * 0.43 + 1) * 0.004;
    eye.set(you.x, you.y + h, you.z);
    third = save.view === 3 && G.duct < 0 && !fall && !working;
    lunge = Math.max(0, lunge - dt * 3.2);
    const cp = Math.cos(pitch);
    const f = [Math.sin(you.ry) * cp, Math.sin(pitch), Math.cos(you.ry) * cp];
    if (third) {
      // over the right shoulder, drawn in where a wall is behind
      Object.assign(dir, { x: -f[0] * 0.93 - Math.cos(you.ry) * 0.2, y: -f[1] * 0.93 + 0.16, z: -f[2] * 0.93 + Math.sin(you.ry) * 0.2 }); // prettier-ignore
      const l = Math.hypot(dir.x, dir.y, dir.z);
      for (const k of ['x', 'y', 'z']) dir[k] /= l;
      const room = Math.max(0.25, world.ray(eye, dir, 2.9, true) - 0.22);
      G.back = Math.min(room, (G.back ?? room) + dt * 4);
      eye.x += dir.x * G.back;
      eye.y += dir.y * G.back;
      eye.z += dir.z * G.back;
      if (G.back < 0.7) third = false;
    } else {
      const k = 0.09 + Math.sin(lunge * Math.PI) * 0.4;
      eye.x += Math.sin(you.ry) * k;
      eye.z += Math.cos(you.ry) * k;
    }
    c.position.copy(eye);
    c.rotation.set(pitch, you.ry + Math.PI, roll);
    show = whereAt(eye.x, you.y + 0.4, eye.z);
    if (show < 0) show = whereAt(you.x, you.y + 0.4, you.z);
    if (G.alive === false && show < 0) show = -4;
  }
  // which rooms to draw
  const sh = st.ship;
  if (show >= 0) sh.show(show);
  else if (sh.at !== show) {
    // from outside the ship: the open decks and the rooms behind the windows
    sh.at = show;
    sh.on = new Set(PLACES.flatMap((p, i) => (p.out || p.deck === 2 ? [i] : [])));
    sh.groups.forEach((g, i) => (g.visible = sh.on.has(i)));
    sh.open = sh.outer.visible = true;
  }
  st.outside = show < 0 || !!PLACES[show].out || !!scene;
  G.at = show;
  // my own figure, for third person and the table
  const info = G.state === 'home' ? { n: save.name || 'Sailor', l: save.look } : G.roster.get(G.me);
  const id = G.state === 'home' ? 0 : G.me;
  const want = info && (third || (show === MESS && G.state === 'home')) && G.phase !== 'reveal' && (G.alive || G.phase === 'lobby' || !G.meet); // prettier-ignore
  if (want) {
    own = ppl.get(id, info, !G.alive && G.state === 'game');
    Object.assign(own, { own: true, seen: true, mode: mode(), spd: G.meet ? 0 : you.v || 0 });
    if (G.state === 'home') Object.assign(own, { x: -1.2, y: deckY(1), z: 4.2, ry: Math.PI / 2 - 0.25, spd: 0, mode: 0 });
    else Object.assign(own, { x: you.x, y: you.y, z: you.z, ry: G.meet ? Math.atan2(-4 - you.x, -you.z) : own.ry === undefined ? you.ry : turn(own.ry, you.v > 0.5 ? Math.atan2(you.vx, you.vz) : you.ry, Math.min(1, dt * 10)) }); // prettier-ignore
  } else if (own) own.seen = false;
}

let power = 1;
let red = 0;
function light(dt) {
  const out = G.sab?.k === 'lights' && G.state === 'game' && !G.meet && !scene;
  const alarm = G.state === 'game' && G.sab?.left && !G.meet && !scene;
  const stow = G.role === 'stow' || !G.alive;
  // they flicker as they go
  const to = out ? (stow ? 0.24 : 0) : alarm ? 0.55 : 1;
  power += (to - power) * Math.min(1, dt * 5);
  let p = power;
  if (Math.abs(power - to) > 0.06 && Math.sin(now() * 0.05) > 0.2) p *= 0.4;
  red += ((alarm ? 0.55 + 0.45 * Math.sin(now() / 190) : out ? 0.22 : 0) - red) * Math.min(1, dt * 8);
  st.ship.lights(+p.toFixed(3), +red.toFixed(3));
  const torch = out && !stow && G.cam < 0 && G.duct < 0;
  st.torch.intensity += ((torch ? 3.6 : 0) - st.torch.intensity) * Math.min(1, dt * 7);
  // (seen from behind, it is held in front of you)
  st.torch.position.z = save.view === 3 && !G.meet && !scene ? -(G.back || 0) - 0.4 : 0;
  st.film.exposure = G.cam >= 0 ? 0.75 : 0.88;
  st.film.flash = fall ? Math.max(0, 1 - fall * 5) * 1.5 : 0;
  st.film.fade = fall > 0.8 ? 1 - (fall - 0.8) * 4 : Math.min(1, st.film.fade + dt * 2);
}

let slow = 0;
let alarmAt = 0;
let last = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const gap = Math.min(0.25, (t - last) / 1000 || 0.016);
  last = t;
  const dt = Math.min(0.06, gap);
  poll(dt);
  const paused = G.net.solo && !$('sheet').hidden && G.state === 'game';
  G.net.tick?.(paused);
  if (G.state === 'game') {
    if (!paused) move(gap > 0.06 ? 0.06 : dt);
    others(dt);
  } else input.lx = input.ly = 0;
  camera(paused ? 0 : dt);
  if (scene && G.phase !== 'meeting') endScene();
  const c = st.cam.position;
  const sh = st.ship;
  ppl.tick(dt, c, (x, y, z) => {
    const w = whereAt(x, y + 0.4, z);
    return w < 0 || sh.on.has(w);
  }, (i) => voice.speaking(i)); // prettier-ignore
  light(dt);
  arrows.tick(t);
  panel.tick(dt);
  voice.held = input.talk;
  voice.tick();
  // where the listener is
  if (G.state === 'game' && !scene) snd.listen(you.x, you.y, you.z, you.ry);
  else snd.listen(c.x, c.y, c.z, 0);
  slow += gap;
  if (slow > 0.09) {
    slow = 0;
    often();
  }
  st.draw(paused ? 0.0001 : dt, gap);
}
/** About ten times a second. */
function often() {
  const t = now();
  const at = PLACES[G.at];
  const deep = G.state !== 'game' ? 0 : at?.id === 'engine' ? 1 : at?.deck === 0 ? 0.55 - Math.min(0.35, Math.abs(you.x + 40) / 200) : at?.deck === 1 ? 0.22 : 0.06; // prettier-ignore
  snd.place(!at || at.out ? 1 : at.deck === 2 ? 0.28 : 0.08, scene ? 0 : deep, G.duct >= 0);
  if (G.state !== 'game') return;
  look();
  // someone who works a repair that is no longer needed, or was called away
  if (working && (G.phase !== 'play' || !reach(station[working.at], USE_REACH + 0.6))) stopWork();
  if (G.cam >= 0 && G.phase !== 'play') G.cam = -1;
  const play = inPlay();
  $('tools').hidden = !!G.meet;
  $('acts').hidden = !play || G.duct >= 0 || G.cam >= 0 || !!working || G.role === 'watch';
  $('dot').hidden = !play || G.duct >= 0 || G.cam >= 0 || !!working || save.view === 3;
  if (play)
    ui.acts({ play, alive: G.alive, ghost: !G.alive, stow: G.role === 'stow', body, victim, use, duct: duct !== null, killIn: Math.max(0, G.killAt - t), killAll: G.killAll }); // prettier-ignore
  else ui.acts({});
  ui.alarm(G.sabEnd - t);
  ui.scan(scanning ? scanning / 7 : null);
  const eyes = $('eyes');
  eyes.hidden = G.cam < 0 && G.duct < 0;
  eyes.className = G.cam >= 0 ? 'cam' : 'duct';
  const name = G.cam >= 0 ? CAMS[G.cam].name : G.duct >= 0 ? `Under the ${PLACES[roomIndex.get(DUCTS[G.duct].room)].name}` : ''; // prettier-ignore
  if ($('eyes-name').textContent !== name) $('eyes-name').textContent = name;
  if (G.sab?.left && !G.meet && t > alarmAt) {
    alarmAt = t + 1900;
    fx('alarm', null, { gain: 0.3 });
  }
  if (mapOn) ui.map(G.sabAt - t);
  if (G.meet) {
    ui.meetTime(G.meetEnd - t);
    ui.meetTalk((i) => (i === G.me ? voice.talking : voice.speaking(i)));
  }
  const sail = $('sail');
  if (sail) sail.textContent = `in ${Math.max(0, Math.ceil((G.sail - t) / 1000))} s`;
  ui.mic({ on: voice.on, mode: voice.mode, held: voice.held, talking: voice.talking, level: voice.level });
  ui.talkers(G.meet ? [] : [...voice.heard.keys()].filter((i) => voice.speaking(i)));
}

/** How a voice sounds from where I stand. */
function placeVoice(i) {
  const f = ppl.map.get(i);
  const free = G.phase !== 'play';
  if (G.muted.has(i)) return { gain: 0, pan: 0, dull: 9000 };
  if (free || !G.alive) return { gain: 0.9, pan: 0, dull: 9000 };
  if (!f) return { gain: 0, pan: 0, dull: 9000 };
  const [dx, dz] = [f.x - you.x, f.z - you.z];
  const d = Math.hypot(dx, dz);
  const open = world.clear({ x: you.x, y: you.y + EYE, z: you.z }, { x: f.x, y: f.y + EYE, z: f.z });
  const side = d > 0.5 ? (-dx * Math.cos(you.ry) + dz * Math.sin(you.ry)) / d : 0;
  return {
    gain: clamp(1.1 - d / HEAR, 0, 1) ** 1.4 * (open ? 1 : 0.42),
    pan: side * 0.7,
    dull: open ? 9000 : 850,
  };
}

/* ---------------- setting out ---------------- */
async function main() {
  const bar = document.querySelector('#load .line i');
  const step = (v) => (bar.style.width = `${Math.round(v * 100)}%`);
  if (!window.THREE) throw new Error('three');
  st = new Stage(view);
  if (!st.r.capabilities.isWebGL2) throw new Error('webgl2');
  await st.build((v) => step(v * 0.7));
  ppl = new People(st.scene);
  arrows = new Arrows(st.scene);
  panel = new Panel($('desk'));
  ui = makeUI(G, act);
  voice = new Voice({ ctx: snd.audio, out: snd.voiceOut, send: (b) => G.net.voice?.(b), place: placeVoice });
  voice.muted = G.muted;
  save.look ||= lookFrom(Math.floor(Math.random() * 1e5));
  keep();
  // one of each sort of person, so that nobody's shaders are missing when they first walk in
  const cast = [0, 16].map((i) => ppl.get(i, { n: 'x', l: lookFrom(i) }, false));
  ppl.get(3, { n: 'x', l: lookFrom(9) }, true);
  for (const f of ppl.map.values()) Object.assign(f, { seen: true, x: -4, y: 3.2, z: 3 });
  ppl.tick(0.02, st.cam.position, () => true);
  arrows.mesh.count = 1;
  makeSplash();
  await st.warm((v) => step(0.7 + 0.28 * v));
  ppl.clear();
  void cast;
  splash.show(false);
  onCanvas(view);
  st.onBolt = () =>
    setTimeout(() => st.outside && fx('thunder', null, { gain: 0.5 }), 900 + Math.random() * 1600);
  $('work-x').onclick = stopWork;
  $('h-name').value = save.name;
  $('h-name').oninput = (e) => {
    save.name = e.target.value
      .replace(/[^\p{L}\p{N} _.-]/gu, '')
      .trim()
      .slice(0, 14);
    keep();
  };
  $('h-solo').onclick = solo;
  $('h-open').onclick = async () => {
    $('h-count').textContent = 'Looking for a ship';
    const s = await Net.ships();
    if (!s) return ($('h-count').textContent = 'No connection just now');
    board(s.code);
  };
  $('h-new').onclick = () => {
    board(newCode());
  };
  $('h-join').onsubmit = (e) => {
    e.preventDefault();
    const c = cleanCode($('h-code').value);
    if (c.length < 4) return ui.toast('A ship’s code has five letters');
    board(c);
  };
  $('h-how').onclick = ui.how;
  $('h-set').onclick = ui.settings;
  $('h-look').onclick = () => ui.look(save.look, keep, () => {
    keep();
    ppl.clear();
  }); // prettier-ignore
  addEventListener('pointerdown', () => snd.wake(), { passive: true });
  addEventListener('keydown', () => snd.wake());
  document.addEventListener('visibilitychange', () => {
    // (friends' voices go on while the page is hidden; alone, everything rests)
    if (G.net.solo) snd.sleep(document.hidden);
  });
  addEventListener('pagehide', () => G.net.close?.());
  act.apply();
  home();
  const code = cleanCode(new URLSearchParams(location.search).get('ship') || G.invite);
  requestAnimationFrame((t) => ((last = t), frame(t)));
  $('load').classList.add('gone');
  setTimeout(() => ($('load').hidden = true), 800);
  if (code.length >= 4) board(code);
}
G.invite = new URLSearchParams(location.search).get('ship') || '';
main().catch((e) => {
  console.error(e);
  $('load-note').textContent = e.message === 'webgl2' ? 'This browser cannot draw the ship (it needs WebGL 2).' : 'The ship could not be made ready. Check your connection and load the page again.'; // prettier-ignore
});
// (for tests and for looking into things)
if (/[?&]debug/.test(location.search)) window.GAME = { G, act, you, step: (n = 1, d = 16) => { for (let i = 0; i < n; i++) frame((last += d)); }, get st() { return st; }, get ppl() { return ppl; }, get ui() { return ui; }, get nav() { return nav; }, get voice() { return voice; }, get panel() { return panel; }, startWork, stopWork, world, save, STATIONS, dress, locked }; // prettier-ignore
