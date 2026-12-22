// Squad Surge: boots the renderer and the city, runs the menus, and plays missions solo (local net,
// three bot heroes) or online (room code; the oldest player hosts the sim and the bots). Every
// player steps their own hero; the host steps the sim and bots and streams snapshots.
//
// Debug: ?debug=1 exposes window.G (state) and helpers: G.win(), G.lose(), G.god(), G.boss().
// Rooms: ?room=CODE joins a room directly.

import { createEngine } from './engine.js';
import { createLayout } from './city-layout.js';
import { buildCity } from './city.js';
import { loadStreet } from './street.js';
import { createCameraRig } from './camera.js';
import { createHeroModel, createPowerFx } from './hero-models.js';
import { loadBodies } from './bodies.js';
import { makePortraits } from './portraits.js';
import { createStage } from './stage.js';
import { createEnemyView } from './enemy-models.js';
import { createSim, decodeSnap } from './sim.js';
import { createBotBrain } from './bots.js';
import {
  createHero,
  stepHero,
  damageHero,
  applyAlly,
  creditKill,
  heroSnapshot,
  applyHeroSnapshot,
  HERO_HEIGHT,
} from './hero.js';
import { createInput } from './input.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createNet, createLocalNet } from './net.js';
import * as P from './protocol.js';
import store from './store.js';
import {
  HEROES,
  HERO_IDS,
  MISSIONS,
  missionById,
  missionStars,
  HERO_TICK,
  SNAP_TICK,
  MAX_PLAYERS,
} from './data.js';
import {
  newCode,
  cleanCode,
  validCode,
  cleanName,
  xpForMission,
  levelFromXp,
  heroLevelPerks,
} from './logic.js';

const CITY_SEED = 1;
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui');

const profile = store.get();
const settings = profile.settings;
const audio = createAudio(settings);
const ui = createUI(uiRoot, { store, audio });
ui.show('loading', { missionId: MISSIONS[0].id, text: 'Building the city' });

// ------------------------------------------------------------------------------------------- world
const engine = await createEngine(canvas, {
  quality: settings.quality,
  onProgress: (f) => ui.loading(0.1 + f * 0.6, 'Loading materials'),
});
const bodies = loadBodies({ low: engine.quality === 'low' });
let layout = createLayout(CITY_SEED);
const bindLayout = () => {
  engine.groundAt = layout.groundAt;
  engine.raycast = (from, dir, max) => layout.raycast(from, dir, max, { props: true });
};
bindLayout();
ui.loading(0.75, 'Raising buildings');
engine.street = await loadStreet({ low: engine.quality === 'low', time: engine.clock });
const city = buildCity(engine, layout);
const rig = createCameraRig(engine, layout);
const enemies = createEnemyView(engine);
const powerFx = createPowerFx(engine);
const input = createInput(canvas, uiRoot, { settings });
const fx = engine.fx;
await Promise.all([engine.mats.ready, bodies]);
engine.surroundings(0, 9, 24);
ui.loading(0.9, 'Warming up shaders');
// the four heroes stand behind the menus; the warm-up draws them too, so a mission's first frame does not build their shaders
const stage = createStage(engine, layout);
stage.show(true);
ui.on('shown', (name, heroId) => stage.choose(heroId));
{
  // one of everything a mission can bring, out of sight under the street, drawn once
  const under = { x: 0, y: -60, z: 40 };
  try {
    enemies.rehearse(under);
    powerFx.rehearse(under);
    for (const kind of ['pylon', 'evac']) city.addObjective(kind, under);
  } catch (e) {
    console.warn('rehearsal failed', e);
  }
  await engine.warm();
  enemies.clear();
  powerFx.clear();
  city.clearObjectives();
  fx.update(30, 30); // whatever still flies about has landed
  engine.setDesat(0);
  engine.timeScale = 1;
}
ui.loading(1, 'Ready');

// unlock audio on the first gesture
const unlockAudio = () => audio.unlock();
window.addEventListener('pointerdown', unlockAudio, { once: false });
window.addEventListener('keydown', unlockAudio, { once: false });
store.onChange(() => {
  audio.applyVolumes();
  if (settings.quality !== engine.quality && settings.quality !== 'auto') engine.setQuality(settings.quality);
});

// ------------------------------------------------------------------------------------------- state
let mode = 'menu'; // menu | lobby | mission | results
let net = null;
let lobby = null; // host-side lobby {players, missionId}
let lobbyView = null; // last lobby message
let G = null; // the running mission
let lastTime = performance.now();

const qs = (code) => {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  history.replaceState(null, '', u);
};

// ------------------------------------------------------------------------------------------- menus
function toTitle() {
  mode = 'menu';
  if (net) net.close();
  net = null;
  lobby = null;
  lobbyView = null;
  endMission();
  qs(null);
  input.enabled = false;
  input.unlock();
  input.showTouch(false);
  ui.show('title');
  audio.music(null);
}

const loadPortraits = () => makePortraits(engine).then((m) => ui.setPortraits(m));
ui.on('solo', () => {
  saveName();
  ui.show('solo');
  loadPortraits();
});
ui.on('online', () => {
  saveName();
  ui.show('online');
});
ui.on('menu', () => toTitle());
ui.on('settingsChanged', () => audio.applyVolumes());
function saveName() {
  const n = ui.nameValue;
  store.update((p) => (p.name = n || p.name || 'Hero' + Math.floor(100 + Math.random() * 899)));
}
const myName = () => store.get().name || 'Hero';

ui.on('startSoloGo', ({ heroId, missionId }) => {
  net = createLocalNet();
  net.connect('SOLO', myName());
  net.on('host', () => {
    const others = HERO_IDS.filter((h) => h !== heroId);
    const slots = [
      { id: net.id, heroId, name: myName() },
      ...others.map((h, i) => ({ id: null, heroId: h, name: HEROES[h].name, botId: 'b' + (i + 1) })),
    ];
    startMission({ missionId, seed: (Math.random() * 1e9) >>> 0, slots, solo: true });
  });
});

// ---- online
ui.on('create', () => joinRoom(newCode()));
ui.on('joinGo', (code) => joinRoom(code));
ui.on('leave', () => toTitle());
ui.on('copy', () => {
  const u = new URL(location.href);
  u.searchParams.set('room', net?.code || '');
  u.searchParams.delete('debug');
  navigator.clipboard?.writeText(u.toString()).then(
    () => ui.toast('Invite link copied'),
    () => ui.toast('Room code: ' + net?.code),
  );
});

function joinRoom(code) {
  code = cleanCode(code);
  if (!validCode(code)) return ui.toast('That room code is not valid');
  if (net) net.close();
  net = createNet();
  qs(code);
  mode = 'lobby';
  ui.show('loading', { missionId: MISSIONS[0].id, text: 'Connecting to room ' + code });
  net.on('status', (s, reason) => {
    if (s === 'offline' && reason === 'full') {
      ui.toast('That room is full (4 players)');
      toTitle();
    } else if (s === 'offline' && reason === 'lost') {
      ui.toast('Lost the connection');
      toTitle();
    } else if (s === 'retrying') ui.toast('Reconnecting…');
  });
  net.on('host', ({ isHost, prev }) => {
    if (isHost) {
      if (!lobby)
        lobby = {
          players: [...net.peers].map(([id, name]) => ({ id, name, heroId: null, ready: false })),
          missionId: lobbyView?.missionId || MISSIONS[0].id,
        };
      // inherit what the previous host told us
      if (lobbyView) lobby.players = lobbyView.players.filter((p) => net.peers.has(p.id));
      if (!lobby.players.some((p) => p.id === net.id))
        lobby.players.push({ id: net.id, name: myName(), heroId: null, ready: false });
      if (G && prev) takeOverHost();
      pushLobby();
    } else net.toHost(P.reqMsg(G ? 'start' : 'lobby'));
  });
  net.on('join', ({ id, name }) => {
    if (!net.isHost || !lobby) return;
    if (!lobby.players.some((p) => p.id === id))
      lobby.players.push({ id, name: cleanName(name) || 'Hero', heroId: null, ready: false });
    pushLobby();
    if (G) feedText(`<b>${esc(name)}</b> joined: they will drop in next mission`);
  });
  net.on('leave', ({ id }) => {
    if (G) dropPlayer(id);
    if (!net.isHost || !lobby) return;
    lobby.players = lobby.players.filter((p) => p.id !== id);
    pushLobby();
  });
  net.on(P.T.LOBBY, (m) => {
    lobbyView = m;
    if (!G && (mode !== 'results' || m.regroup)) showLobby();
  });
  net.on(P.T.REQ, (m, from) => {
    if (!net.isHost) return;
    pushLobby();
    if (G && m.what === 'start' && G.slots.some((s) => s.id === from))
      net.send(P.startMsg({ missionId: G.missionId, seed: G.seed, slots: G.slots, time: G.time }), from);
  });
  net.on(P.T.PICK, (m, from) => {
    if (!net.isHost || !lobby) return;
    const p = lobby.players.find((x) => x.id === from);
    if (!p) return;
    if (lobby.players.some((x) => x.id !== from && x.heroId === m.heroId)) return;
    p.heroId = m.heroId;
    pushLobby();
  });
  net.on(P.T.READY, (m, from) => {
    if (!net.isHost || !lobby) return;
    const p = lobby.players.find((x) => x.id === from);
    if (p) p.ready = m.on;
    pushLobby();
  });
  net.on(P.T.START, (m) => {
    if (G && G.seed === m.seed) return;
    startMission({ missionId: m.missionId, seed: m.seed, slots: m.slots, time: m.time });
  });
  net.on(P.T.CHAT, (m, from) => feedText(`<b>${esc(net.peers.get(from) || '?')}</b> ${esc(m.text)}`, 'chat'));
  net.connect(code, myName());
}
/** regroup: Play again after an online mission, which takes every results screen back to the room
    (other room updates leave the results alone). */
function pushLobby(regroup = false) {
  if (!net || !net.isHost || !lobby) return;
  const msg = P.lobbyMsg(lobby.players, lobby.missionId, !!G, regroup);
  net.send(msg);
  lobbyView = msg;
  if (!G && (mode !== 'results' || regroup)) showLobby();
}
function showLobby() {
  if (!lobbyView || !net) return;
  mode = 'lobby';
  loadPortraits();
  ui.show('lobby', {
    ...lobbyView,
    me: net.id,
    host: net.host,
    isHost: net.isHost,
    code: net.code,
    rtt: net.rtt,
  });
}
ui.on('pick', (heroId) => {
  store.update((p) => (p.heroId = heroId));
  if (net.isHost) {
    const me = lobby.players.find((p) => p.id === net.id);
    if (lobby.players.some((p) => p.id !== net.id && p.heroId === heroId)) return;
    me.heroId = heroId;
    pushLobby();
  } else net.toHost(P.pickMsg(heroId));
});
ui.on('ready', () => {
  const me = lobbyView.players.find((p) => p.id === net.id);
  net.toHost(P.readyMsg(!(me && me.ready)));
});
ui.on('mission', (id) => {
  if (!net.isHost) return;
  lobby.missionId = id;
  pushLobby();
});
ui.on('startOnline', () => {
  if (!net.isHost) return;
  const taken = new Set();
  const slots = [];
  for (const p of lobby.players.slice(0, MAX_PLAYERS)) {
    let h = p.heroId && !taken.has(p.heroId) ? p.heroId : HERO_IDS.find((x) => !taken.has(x));
    taken.add(h);
    slots.push({ id: p.id, heroId: h, name: p.name });
  }
  let b = 1;
  for (const h of HERO_IDS)
    if (!taken.has(h) && slots.length < MAX_PLAYERS)
      slots.push({ id: null, heroId: h, name: HEROES[h].name, botId: 'b' + b++ });
  const msg = P.startMsg({ missionId: lobby.missionId, seed: (Math.random() * 1e9) >>> 0, slots, time: 0 });
  net.send(msg);
  startMission({ missionId: msg.missionId, seed: msg.seed, slots });
});

// ------------------------------------------------------------------------------------------- mission
function startMission({ missionId, seed, slots, solo = false, time = 0 }) {
  endMission();
  mode = 'mission';
  stage.show(false);
  const mission = missionById(missionId);
  // a fresh copy of the city's collision for this mission (thrown cars, broken props)
  layout = createLayout(CITY_SEED);
  bindLayout();
  rig.layout = layout;
  city.resetProps();
  const area = layout.areas[mission.area];
  layout.placeObjective(mission.objective.type, mission.area);
  const heroCount = slots.length;
  G = {
    missionId,
    mission,
    seed,
    slots,
    solo,
    time,
    area,
    heroes: [],
    byId: new Map(),
    models: new Map(),
    disp: new Map(), // smoothed render positions of remote heroes
    brains: new Map(),
    sim: null,
    snap: null,
    lastSnapAt: 0,
    heroT: 0,
    snapT: 0,
    evBuf: [],
    paused: false,
    over: false,
    hurt: 0,
    downs: 0,
    pylons: new Map(),
    evac: null,
    propTargets: new Map(),
    myId: net.id,
    yaw: 0,
    pitch: -0.08,
    revivedBy: null,
    fpsT: 0,
    fpsN: 0,
    fps: 0,
    lastObjective: '',
    intensity: 0.3,
  };
  slots.forEach((s, i) => {
    const id = s.id || s.botId;
    const sp = area.heroSpawns[i % area.heroSpawns.length];
    const h = createHero({
      id,
      heroId: s.heroId,
      name: s.name,
      bot: !s.id,
      pos: { x: sp.x, y: layout.groundAt(sp.x, sp.z), z: sp.z },
    });
    h.yaw = sp.yaw ?? 0;
    // level perks for my own hero
    if (s.id === net.id) {
      const lv = levelFromXp(store.get().xp[s.heroId] || 0);
      const perks = heroLevelPerks(lv.level);
      h.maxHp = h.hp = Math.round(h.maxHp * perks.hp);
      h.perks = perks;
    }
    h.slot = i;
    G.heroes.push(h);
    G.byId.set(id, h);
    const m = createHeroModel(engine, s.heroId);
    engine.scene.add(m.root);
    G.models.set(id, m);
    G.disp.set(id, { ...h.pos });
  });
  G.me = G.byId.get(net.id);
  G.yaw = G.me.yaw;
  if (net.isHost) becomeHost(false);
  // objectives in the world
  if (mission.objective.type === 'destroy')
    for (const t of area.targets || [])
      G.pylons.set(
        `${t.x},${t.z}`,
        city.addObjective('pylon', { x: t.x, y: layout.groundAt(t.x, t.z), z: t.z }),
      );
  if (mission.objective.type === 'defend') {
    const d = area.defend || area.center;
    G.evac = city.addObjective('evac', { x: d.x, y: layout.groundAt(d.x, d.z), z: d.z });
  }
  rig.snap && rig.snap();
  ui.show('hud', {
    heroId: G.me.heroId,
    team: G.heroes.map((h) => ({ id: h.id, heroId: h.heroId, name: h.name })),
    missionId,
  });
  ui.banner('MISSION', mission.name, 3500);
  input.enabled = true;
  input.showTouch(input.mode === 'touch');
  input.lock();
  audio.unlock();
  audio.music(mission.music || 'tense');

  // network handlers for this mission
  G.offs = [
    net.on(P.T.HERO, (m) => {
      const s = m.s;
      if (!s || typeof s.id !== 'string') return;
      const h = G.byId.get(s.id);
      if (!h || owns(h)) return;
      applyHeroSnapshot(h, s.a);
      h.seen = performance.now();
    }),
    net.on(P.T.SNAP, (m) => {
      if (net.isHost) return;
      G.snap = decodeSnap(m.s);
      G.snapRaw = m.s;
      G.lastSnapAt = performance.now();
    }),
    net.on(P.T.HIT, (m, from) => {
      if (!net.isHost || !G.sim) return;
      const ev = { ...m };
      delete ev.t;
      G.sim.applyEvent(ev);
      void from;
    }),
    net.on(P.T.EV, (m) => {
      if (net.isHost) return;
      for (const ev of m.e) onSimEvent(ev);
    }),
    net.on(P.T.FX, (m) => {
      const ev = m.e;
      if (!ev || (G.byId.get(ev.by) && owns(G.byId.get(ev.by)))) return;
      playHeroFx(ev);
    }),
    net.on(P.T.ALLY, (m) => {
      const h = G.byId.get(m.e.heroId);
      if (h && owns(h)) applyAlly(h, m.e);
    }),
    net.on(P.T.END, (m) => {
      if (!net.isHost) showResults(m);
    }),
  ];
}

/** Is this hero simulated on this machine? (my hero; bots on the host) */
function owns(h) {
  return h.id === net.id || (h.bot && net.isHost);
}

function becomeHost(fromSnapshot) {
  if (!G) return;
  G.sim = createSim({ missionId: G.missionId, seed: G.seed, layout, heroCount: G.slots.length });
  if (fromSnapshot && G.snap) G.sim.load(G.snapRaw);
  for (const h of G.heroes)
    if (h.bot && !G.brains.has(h.id)) G.brains.set(h.id, createBotBrain(h, { seed: G.seed + h.slot }));
}
function takeOverHost() {
  feedText('You are now hosting the mission');
  becomeHost(true);
}
function dropPlayer(id) {
  const h = G.byId.get(id);
  if (!h) return;
  // the leaver's hero becomes a bot (run by the host)
  h.bot = true;
  feedText(`<b>${esc(h.name)}</b> left: a bot takes over`);
  if (net.isHost && !G.brains.has(h.id)) G.brains.set(h.id, createBotBrain(h, { seed: G.seed + h.slot }));
}

function endMission() {
  if (!G) return;
  for (const off of G.offs || []) off();
  for (const m of G.models.values()) m.dispose();
  enemies.clear();
  powerFx.clear();
  city.clearObjectives();
  G = null;
  ui.hideHud();
}

// ------------------------------------------------------------------------------------------- events
function heroEmit(h) {
  return (ev) => {
    switch (ev.type) {
      case 'fx':
        playHeroFx(ev);
        net.send(P.fxMsg(ev));
        break;
      case 'hit':
        if (ev.by === net.id) {
          ui.hitmarker(ev.combo ? 'kill' : 'hit');
          input.rumble(0.25, 60);
        }
        enemies.onEvent(ev);
        hitSound(ev);
      // fallthrough: the sim needs it
      case 'prop':
      case 'barrier':
      case 'zone':
        if (net.isHost) G.sim.applyEvent(ev);
        else net.toHost(P.hitMsg(ev));
        break;
      case 'ally': {
        const t = G.byId.get(ev.heroId);
        if (!t) break;
        if (owns(t)) applyAlly(t, ev);
        else net.send(P.allyMsg(ev), ownerOf(t));
        if (ev.kind === 'revive') feedText(`<b>${esc(h.name)}</b> revived <b>${esc(t.name)}</b>`);
        break;
      }
    }
  };
}
const ownerOf = (h) => (h.bot ? net.host : h.id);

const FX_SOUND = {
  voltPunch: 'punch',
  voltDash: 'bolt',
  voltChain: 'bolt',
  voltArc: 'zap',
  voltStorm: 'bolt',
  bulwarkBash: 'heavy',
  bulwarkWall: 'shield',
  bulwarkSlam: 'stomp',
  bulwarkDome: 'shield',
  graviaPulse: 'pulse',
  graviaImpact: 'impact',
  graviaLift: 'gravity',
  graviaHurl: 'whoosh',
  graviaHole: 'hum',
  morphClaw: 'punch',
  morphShift: 'roar',
  morphRaptor: 'whoosh',
  morphDive: 'stomp',
  morphRoar: 'roar',
  revived: 'heal',
  respawn: 'heal',
  heal: 'heal',
};
function playHeroFx(ev) {
  const model = G.models.get(ev.by);
  powerFx.play(ev, model);
  const snd = FX_SOUND[ev.kind];
  if (snd) audio.play(snd, ev.pos, { min: snd === 'pulse' ? 0.05 : 0.04 });
  if (ev.kind === 'land' && ev.heavy) audio.play('heavy', ev.pos);
  if (
    ev.kind === 'voltStorm' ||
    ev.kind === 'graviaHole' ||
    ev.kind === 'morphRoar' ||
    ev.kind === 'bulwarkDome'
  ) {
    const h = G.byId.get(ev.by);
    if (h)
      feedText(
        `<b>${esc(h.name)}</b> ${ev.kind === 'bulwarkDome' ? 'raised the Aegis' : 'unleashed their ultimate'}`,
      );
  }
}
function hitSound(ev) {
  const e = enemies.views.get(ev.enemyId);
  const pos = e ? e.pos : null;
  if (ev.dmg >= 40) audio.play('heavy', pos, { min: 0.05 });
  else audio.play('clank', pos, { min: 0.05, vol: 0.6 });
}

function onSimEvent(ev) {
  switch (ev.type) {
    case 'dmgHero': {
      const h = G.byId.get(ev.heroId);
      if (!h || !owns(h)) break;
      const was = h.down;
      const godMode = DEBUG && G.god && h.id === net.id;
      if (!godMode) damageHero(h, ev.dmg, { knock: ev.knock, from: ev.pos });
      if (h.id === net.id) {
        G.hurt = Math.min(1, G.hurt + ev.dmg / 60);
        if (ev.pos) ui.damageFrom(Math.atan2(ev.pos.x - h.pos.x, -(ev.pos.z - h.pos.z)) + G.yaw);
        input.rumble(Math.min(1, ev.dmg / 40), 120);
        fx.shake(Math.min(0.5, ev.dmg / 80));
        if (!was && h.down) {
          audio.play('down');
          engine.pulse && engine.pulse('down');
        }
      }
      if (!was && h.down) {
        G.downs++;
        feedText(`<b>${esc(h.name)}</b> is down!`);
      }
      break;
    }
    case 'death': {
      const by = ev.by && G.byId.get(ev.by);
      if (by && owns(by)) creditKill(by);
      if (ev.by === net.id) ui.hitmarker('kill');
      const big = ev.enemyType === 'brute' || ev.enemyType === 'titan';
      audio.play(
        ev.enemyType === 'bomber' || ev.enemyType === 'drone' || big ? 'explosion' : 'crash',
        ev.pos,
        { k: big ? 1.4 : 0.7, min: 0.04 },
      );
      break;
    }
    case 'shot':
      enemies.onEvent(ev);
      audio.play(ev.kind, ev.pos, { min: 0.035, vol: 0.8 });
      break;
    case 'impact':
      enemies.onEvent(ev);
      audio.play('impact', ev.pos, { min: 0.04, vol: 0.6 });
      break;
    case 'explode':
      enemies.onEvent(ev);
      audio.play(ev.kind === 'stomp' ? 'stomp' : 'explosion', ev.pos, {
        k: Math.min(1.6, (ev.radius || 5) / 6),
        min: 0.03,
      });
      break;
    case 'blocked':
      enemies.onEvent(ev);
      audio.play('shield', ev.pos, { min: 0.08, vol: 0.5 });
      break;
    case 'barrierDown':
      powerFx.killBarrier(ev.id);
      break;
    case 'spawn':
      if (ev.enemyType === 'titan') {
        ui.banner('WARNING', 'WARDEN-9 has entered the district', 4000);
        audio.play('alarm');
        fx.shake(0.6);
      }
      break;
    case 'wave':
      if (G.mission.objective.type === 'waves')
        ui.banner(`WAVE ${ev.n} / ${ev.of}`, ev.n === ev.of ? 'Final wave' : 'Hostiles inbound', 2400);
      audio.play('alarm', null, { min: 1 });
      break;
    case 'objective':
      if (ev.text && ev.text !== G.lastObjective) feedText(esc(ev.text), 'obj');
      G.lastObjective = ev.text;
      break;
    case 'boss':
      if (ev.attack === 'phase') {
        ui.banner('WARDEN-9', ev.phase >= 2 ? 'It is overheating!' : 'It adapts: new weapons online', 2600);
        engine.pulse && engine.pulse('boss');
      } else if (ev.attack === 'stagger') {
        ui.banner('CORE EXPOSED', 'Hit it now!', 2000);
        audio.play('alarm');
      } else if (ev.attack === 'rockets' || ev.attack === 'stomp' || ev.attack === 'charge')
        audio.play('beep', null, { min: 0.3 });
      break;
    case 'propBroken':
      audio.play('crash', ev.pos, { min: 0.05 });
      if (!net.isHost) layout.removeProp && layout.removeProp(ev.propId);
      break;
    case 'propLand':
      audio.play('crash', ev.pos, { min: 0.05, vol: Math.min(1, (ev.impact || 8) / 18) });
      fx.burst('dust', ev.pos, { scale: 0.8 });
      if (!net.isHost && layout.moveProp) layout.moveProp(ev.propId, ev.pos, null);
      break;
    case 'won':
    case 'lost':
      if (net.isHost) finishMission(ev.type === 'won', ev.reason);
      break;
  }
}

function finishMission(won, reason) {
  if (!G || G.over) return;
  const time = G.sim ? G.sim.state.time : G.time;
  const stars = missionStars({ won, downs: G.downs, time, missionId: G.missionId });
  const landed = G.sim ? G.sim.state.heroDmg : null;
  const stats = Object.fromEntries(
    G.heroes.map((h) => [h.id, { ...h.stats, ...(landed ? { dmg: Math.round(landed[h.id] || 0) } : {}) }]),
  );
  const msg = P.endMsg({ won, stars, time, stats });
  msg.reason = reason;
  net.send(msg);
  showResults({ ...msg, reason });
}

function showResults(m) {
  if (!G || G.over) return;
  G.over = true;
  const me = G.me;
  const myStats = (m.stats && m.stats[me.id]) || me.stats;
  const xp = xpForMission({
    missionId: G.missionId,
    won: m.won,
    stars: m.stars,
    time: m.time,
    stats: myStats,
  });
  const before = levelFromXp(store.get().xp[me.heroId] || 0);
  store.addXp(me.heroId, xp);
  if (m.won) store.recordStars(G.missionId, m.stars);
  const after = levelFromXp(store.get().xp[me.heroId] || 0);
  audio.play(m.won ? 'win' : 'lose');
  audio.music(null);
  const data = {
    missionId: G.missionId,
    won: m.won,
    reason: m.reason || (m.won ? '' : 'The squad was overwhelmed'),
    stars: m.stars,
    time: m.time,
    team: G.heroes.map((h) => ({
      id: h.id,
      name: h.name,
      heroId: h.heroId,
      me: h.id === me.id,
      stats: (m.stats && m.stats[h.id]) || h.stats,
    })),
    xp,
    heroId: me.heroId,
    level: after.level,
    levelUp: after.level > before.level,
    frac: after.frac,
    canAgain: G.solo || net.isHost,
  };
  // a beat of slow motion before the screen
  engine.timeScale = 0.35;
  const g = G;
  setTimeout(() => {
    engine.timeScale = 1;
    if (G !== g) return; // the room closed in the meantime
    input.enabled = false;
    input.unlock();
    input.showTouch(false);
    mode = 'results';
    const again = { missionId: G.missionId, solo: G.solo, slots: G.slots };
    endMission();
    ui.show('results', data);
    ui.__again = again;
  }, 1600);
}
ui.on('again', () => {
  const a = ui.__again;
  if (!a) return toTitle();
  if (a.solo)
    startMission({ missionId: a.missionId, seed: (Math.random() * 1e9) >>> 0, slots: a.slots, solo: true });
  else if (net && net.isHost) {
    // Play again online: everyone back to the room to ready up (it used to only reset the ready flags,
    // so the button seemed to do nothing on every screen)
    lobby.players.forEach((p) => p.id !== net.id && (p.ready = false));
    pushLobby(true);
  }
});

// pause
function resume() {
  if (!G) return;
  G.paused = false;
  ui.closeOverlay();
  ui.show('resume');
  input.enabled = true;
  input.lock();
}
ui.on('resume', resume);
// leaving the tab or app mid-mission: come back to the pause menu, not straight into a fight
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G && mode === 'mission' && !G.paused && !G.over && !G.auto) pause();
});
addEventListener('gamepaddisconnected', () => {
  if (input.mode === 'pad' && G && mode === 'mission' && !G.paused && !G.over) pause();
});
ui.on('chat', (text) => {
  if (!net || !G) return;
  net.send(P.chatMsg(text));
  feedText(`<b>${esc(myName())}</b> ${esc(text)}`, 'chat');
});
function pause() {
  if (!G || G.over) return;
  G.paused = true;
  input.enabled = false;
  input.letGo();
  input.unlock();
  ui.show('pause', { online: !G.solo });
}

// ------------------------------------------------------------------------------------------- frame
function feedText(html, cls) {
  ui.feed(html, cls);
}
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

function enemyList() {
  if (net.isHost && G.sim) return G.sim.views();
  return G.snap ? G.snap.enemies : [];
}

/** Teammates that walk between the camera and your hero (or right up to the lens) are hidden, so they
 *  never fill the screen. Uses the model root; models are re-shown as soon as they move clear. */
function hideOccluders(me) {
  const c = engine.camera.position;
  const tx = me.pos.x;
  const ty = me.pos.y + 1.2;
  const tz = me.pos.z;
  const sx = tx - c.x;
  const sy = ty - c.y;
  const sz = tz - c.z;
  const len2 = sx * sx + sy * sy + sz * sz || 1;
  for (const h of G.heroes) {
    if (h === me) continue;
    const m = G.models.get(h.id);
    if (!m) continue;
    const p = m.root.position;
    const px = p.x - c.x;
    const py = p.y + 1.1 - c.y;
    const pz = p.z - c.z;
    const t = Math.max(0, Math.min(1, (px * sx + py * sy + pz * sz) / len2));
    const dx = px - sx * t;
    const dy = py - sy * t;
    const dz = pz - sz * t;
    const off = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const toCam = Math.sqrt(px * px + py * py + pz * pz);
    const big = h.form === 'beast' ? 2 : 1;
    m.root.visible = !(toCam < 2.1 * big || (t < 0.92 && off < 0.9 * big));
  }
}

function step(dt, realDt, bg = false) {
  const inp = input.frame(realDt);
  if (inp.pause) {
    if (G.paused) resume();
    else pause();
  }
  if (!G) return;
  if (G.paused && G.solo) return renderOnly(realDt);
  G.time += dt;
  const me = G.me;
  // camera look
  if (!G.paused) {
    G.yaw -= inp.lookX;
    G.pitch = Math.max(-1.1, Math.min(1.2, G.pitch - inp.lookY));
  }
  const enemyViews = enemyList();
  const mission = G.mission;
  // ---- my hero
  const aimPoint = rig.aimPoint(90);
  let myInput = G.paused ? { yaw: G.yaw, pitch: G.pitch } : { ...inp, yaw: G.yaw, pitch: G.pitch, aimPoint };
  if (G.auto) {
    // debug autopilot: a bot brain drives my hero; the camera follows its aim
    const obj = net.isHost && G.sim ? objectiveForBots(G.sim.state.objective) : G.snap?.objective;
    myInput = G.auto.think({
      dt,
      heroes: G.heroes,
      enemies: enemyViews,
      layout,
      objective: obj,
      boss: G.sim ? G.sim.state.boss : G.snap?.boss,
    });
    G.yaw +=
      (((((myInput.yaw - G.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI) *
      Math.min(1, dt * 6);
    G.pitch += (Math.max(-0.5, Math.min(0.4, myInput.pitch || 0)) - 0.12 - G.pitch) * Math.min(1, dt * 3);
  }
  const ctxBase = {
    layout,
    enemies: enemyViews,
    heroes: G.heroes,
    time: G.time,
    aimAssist: settings.aimAssist,
  };
  stepHero(me, myInput, dt, {
    ...ctxBase,
    emit: heroEmit(me),
    respawn: G.area.heroSpawns[me.slot % G.area.heroSpawns.length],
  });
  // ---- host: bots + sim
  const snapObj = net.isHost && G.sim ? null : G.snap;
  const boss = bossInfo(enemyViews);
  if (net.isHost && G.sim) {
    const objective = G.sim.state.objective;
    for (const h of G.heroes) {
      if (!h.bot) continue;
      const brain =
        G.brains.get(h.id) || G.brains.set(h.id, createBotBrain(h, { seed: G.seed + h.slot })).get(h.id);
      const bi = brain.think({
        dt,
        heroes: G.heroes,
        enemies: enemyViews,
        layout,
        objective: objectiveForBots(objective),
        boss: G.sim.state.boss ? { ...G.sim.state.boss, beamOn: G.sim.state.boss.beamOn } : null,
      });
      stepHero(h, bi, dt, {
        ...ctxBase,
        emit: heroEmit(h),
        respawn: G.area.heroSpawns[h.slot % G.area.heroSpawns.length],
      });
    }
    if (!(G.paused && G.solo)) {
      const evs = G.sim.step(dt, G.heroes);
      for (const ev of evs) onSimEvent(ev);
      if (!G.solo && evs.length) G.evBuf.push(...evs.filter((e) => e.type !== 'won' && e.type !== 'lost'));
    }
  }
  if (!G) return; // finished inside an event
  // ---- network streams
  if (!G.solo) {
    G.heroT += dt;
    if (G.heroT >= HERO_TICK) {
      G.heroT = 0;
      for (const h of G.heroes) if (owns(h)) net.send(P.heroMsg({ id: h.id, a: heroSnapshot(h) }));
    }
    if (net.isHost && G.sim) {
      if (G.evBuf.length) {
        net.send(P.evMsg(G.evBuf.splice(0, 120)));
      }
      G.snapT += dt;
      if (G.snapT >= SNAP_TICK) {
        G.snapT = 0;
        const raw = G.sim.snapshot();
        net.send(P.snapMsg(raw));
      }
    }
  } else if (net.isHost && G.sim) {
    G.snapT += dt;
    if (G.snapT >= SNAP_TICK) {
      G.snapT = 0;
      G.snapRaw = G.sim.snapshot();
    }
  }
  // ---- world sync
  enemies.sync(enemyViews);
  const snapView = net.isHost && G.sim ? decodeSnapLite() : snapObj;
  if (snapView) enemies.syncShots(snapView.shots || []);
  syncProps(dt);
  syncObjectives(snapView);
  // ---- hero models
  for (const h of G.heroes) {
    const m = G.models.get(h.id);
    if (owns(h)) m.update(h, dt);
    else {
      const d = G.disp.get(h.id);
      // remote: extrapolate a little along velocity, then smooth
      const lead = Math.min(0.1, (performance.now() - (h.seen || 0)) / 1000);
      const tx = h.pos.x + h.vel.x * lead;
      const ty = h.pos.y + h.vel.y * lead;
      const tz = h.pos.z + h.vel.z * lead;
      const k = 1 - Math.exp(-14 * dt);
      d.x += (tx - d.x) * k;
      d.y += (ty - d.y) * k;
      d.z += (tz - d.z) * k;
      if (Math.hypot(tx - d.x, tz - d.z) > 6) Object.assign(d, { x: tx, y: ty, z: tz });
      m.update({ ...h, pos: d }, dt);
    }
  }
  // ---- camera
  const big = me.form === 'beast';
  rig.update(realDt, {
    target: me.pos,
    yaw: G.yaw,
    pitch: G.pitch,
    aiming: inp.attack && me.heroId === 'gravia',
    sprinting: me.state.sprinting,
    flying: me.form === 'raptor' || me.state.gliding,
    heroHeight: big ? 2.6 : HERO_HEIGHT,
    big,
    down: me.down,
  });
  hideOccluders(me);
  engine.shadowFocus(me.pos);
  audio.setListener(engine.camera.position, G.yaw);
  // ---- sound + music intensity
  const near = enemyViews.filter(
    (e) => e.state !== 'dead' && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < 30,
  ).length;
  G.intensity += ((boss ? 1 : Math.min(1, 0.25 + near * 0.08)) - G.intensity) * Math.min(1, dt * 0.5);
  audio.intensity(G.intensity);
  engine.setDesat && engine.setDesat(me.down ? 0.85 : me.hp / me.maxHp < 0.3 ? 0.35 : 0);
  // ---- HUD
  G.hurt = Math.max(0, G.hurt - dt * 1.6);
  if (!bg) G.fpsN++;
  G.fpsT += realDt;
  if (G.fpsT > 0.5) {
    G.fps = Math.round(G.fpsN / G.fpsT);
    G.fpsN = 0;
    G.fpsT = 0;
  }
  const objective = net.isHost && G.sim ? G.sim.state.objective : G.snap?.objective;
  const reviver = G.heroes.find((h) => h.state.reviving === me.id);
  const downedNear =
    !me.down &&
    G.heroes.find((h) => h !== me && h.down && Math.hypot(h.pos.x - me.pos.x, h.pos.z - me.pos.z) < 2.6);
  const bars = enemies.bars().map((b) => {
    const s = engine.worldToScreen(b.pos);
    const d = Math.hypot(b.pos.x - engine.camera.position.x, b.pos.z - engine.camera.position.z);
    return {
      ...b,
      screen: s.visible && d < 60 ? { x: s.x, y: s.y, scale: Math.max(0.5, Math.min(1.2, 14 / d)) } : null,
    };
  });
  const def = HEROES[me.heroId];
  ui.hud({
    dt: realDt,
    me: {
      hp: me.hp,
      maxHp: me.maxHp,
      ult: me.ult,
      cd: me.cd,
      cdMax: { attack: 1, p1: def.powers.p1.cd || 1, p2: def.powers.p2.cd || 1 },
      down: me.down,
      deadT: me.deadT,
      reviveT: me.reviveT,
      revivedBy: reviver ? reviver.name : null,
      form: me.form,
    },
    team: G.heroes.map((h) => ({
      id: h.id,
      heroId: h.heroId,
      name: h.name,
      hp: h.hp,
      maxHp: h.maxHp,
      down: h.down,
      deadT: h.deadT,
      bot: h.bot,
      stats: h.stats,
      rtt: h.id === net.id ? net.rtt : null,
    })),
    objective: objective
      ? { text: objective.text, progress: objective.progress }
      : { text: mission.brief, progress: 0 },
    boss,
    aimEnemy: aimingAtEnemy(enemyViews),
    spread: Math.min(14, Math.hypot(me.vel.x, me.vel.z) * 1.2 + (me.grounded ? 0 : 6)),
    prompt:
      !input.locked && input.mode === 'kbm' && !G.paused && !G.auto
        ? 'Click to take control'
        : downedNear
          ? `Hold <kbd>${input.mode === 'pad' ? 'B' : 'G'}</kbd> to revive ${esc(downedNear.name)}`
          : '',
    bars,
    hurt: G.hurt,
    fps: settings.showFps ? G.fps : null,
    scoreboard: inp.scoreboard,
  });
  if (inp.ping) {
    net.send(P.chatMsg('On me!'));
    feedText(`<b>${esc(myName())}</b> On me!`, 'chat');
  }
  // ---- update + render
  enemies.update(dt, { boss: boss ? boss.raw : null });
  powerFx.update(dt);
  city.update(dt, me.pos);
  audio.update();
  if (!bg) engine.render(realDt);
}

// The host's own view of things it would otherwise get from snapshots (shots, objective, boss).
function decodeSnapLite() {
  const sim = G.sim;
  return {
    shots: sim.shots().map((s) => ({ id: s.id, kind: s.kind, pos: s.pos, vel: s.vel })),
    objective: null,
    boss: null,
  };
}
function objectiveForBots(obj) {
  return {
    type: obj.type,
    text: obj.text,
    progress: obj.progress,
    defend: obj.defend ? { pos: obj.defend.pos } : null,
  };
}
function bossInfo(list) {
  const t = list.find((e) => e.type === 'titan' && e.state !== 'dead');
  if (!t) return null;
  const raw = net.isHost && G.sim ? G.sim.state.boss : G.snap?.boss;
  return {
    frac: Math.max(0, t.hp / t.maxHp),
    phase: raw ? raw.phase : 0,
    staggered: t.state === 'stagger',
    enraged: raw ? raw.phase >= 2 : false,
    raw: raw ? { ...raw, atkT: raw.atkT, beamOn: raw.beamOn, marks: raw.marks } : null,
  };
}
function aimingAtEnemy(list) {
  const cam = engine.camera.position;
  const f = rig.forward();
  for (const e of list) {
    if (e.state === 'dead' || e.type === 'pylon') continue;
    const cx = e.pos.x - cam.x;
    const cy = e.pos.y + (e.height || 1.8) * 0.5 - cam.y;
    const cz = e.pos.z - cam.z;
    const along = cx * f.x + cy * f.y + cz * f.z;
    if (along < 0 || along > 70) continue;
    const px = cx - f.x * along;
    const py = cy - f.y * along;
    const pz = cz - f.z * along;
    if (px * px + py * py + pz * pz < ((e.radius || 0.5) + 0.35) ** 2 + (e.type === 'titan' ? 9 : 0))
      return true;
  }
  return false;
}

function syncProps(dt) {
  if (net.isHost && G.sim) {
    for (const p of G.sim.props()) city.setPropState(p.id, p);
    return;
  }
  if (!G.snap) return;
  for (const p of G.snap.props) {
    let t = G.propTargets.get(p.id);
    if (!t) {
      t = { pos: { ...p.pos }, yaw: p.yaw, pitch: p.pitch, roll: p.roll, broken: p.broken, d: { ...p.pos } };
      G.propTargets.set(p.id, t);
    }
    Object.assign(t, { yaw: p.yaw, pitch: p.pitch, roll: p.roll, broken: p.broken });
    t.pos = p.pos;
  }
  const k = 1 - Math.exp(-12 * dt);
  for (const [id, t] of G.propTargets) {
    t.d.x += (t.pos.x - t.d.x) * k;
    t.d.y += (t.pos.y - t.d.y) * k;
    t.d.z += (t.pos.z - t.d.z) * k;
    city.setPropState(id, { pos: t.d, yaw: t.yaw, pitch: t.pitch, roll: t.roll, broken: t.broken });
  }
}

function syncObjectives() {
  const obj = net.isHost && G.sim ? G.sim.state.objective : G.snap?.objective;
  if (!obj) return;
  if (G.pylons.size) {
    const list =
      net.isHost && G.sim
        ? G.sim.views().filter((e) => e.type === 'pylon')
        : (G.snap.enemies || []).filter((e) => e.type === 'pylon');
    for (const [key, o] of G.pylons) {
      const [x, z] = key.split(',').map(Number);
      const e = list.find((p) => Math.abs(p.pos.x - x) < 1 && Math.abs(p.pos.z - z) < 1);
      if (!e || e.state === 'dead' || e.hp <= 0) {
        if (!o.dead) {
          o.dead = true;
          o.destroy && o.destroy();
          fx.burst('bigExplosion', { x, y: 6, z }, { scale: 0.8 });
          audio.play('explosion', { x, y: 6, z }, { k: 1.5 });
        }
      } else o.setHp && o.setHp(e.hp / e.maxHp);
    }
  }
  if (G.evac) {
    const hp = obj.defend ? (obj.defend.maxHp ? obj.defend.hp / obj.defend.maxHp : obj.defend.hp) : 1;
    G.evac.setHp && G.evac.setHp(hp);
  }
}

function renderOnly(dt) {
  enemies.update(0, {});
  powerFx.update(0);
  engine.render(dt);
}

// ------------------------------------------------------------------------------------------- menu scene
function menuFrame(dt) {
  const c = layout.areas.plaza.center;
  stage.show(true);
  stage.update(dt);
  city.update(dt, c);
  powerFx.update(dt);
  enemies.update(dt, {});
  audio.update();
  engine.render(dt);
}

function loop(now) {
  requestAnimationFrame(loop);
  const gone = Math.max(0, (now - lastTime) / 1000);
  const realDt = Math.min(0.05, gone);
  lastTime = now;
  try {
    if (G && mode === 'mission') {
      // a slow device (under 20 frames a second) takes several steps per picture: the mission used to run
      // in slow motion there. A long gap (another tab, a stall) is still dropped.
      if (gone > 0.05 && gone < 1) {
        let left = Math.min(0.2, gone);
        while (left > 0.05 && G && mode === 'mission') {
          left -= 0.05;
          step(0.05 * engine.timeScale, 0.05, true);
        }
        if (G && mode === 'mission') step(left * engine.timeScale, left);
      } else step(realDt * engine.timeScale, realDt);
    } else menuFrame(realDt);
  } catch (e) {
    console.error(e);
    if (DEBUG) throw e;
  }
}

// ------------------------------------------------------------------------------------------- go
toTitle();
const room = cleanCode(params.get('room') || '');
if (validCode(room)) {
  if (store.get().name) joinRoom(room);
  else {
    // first visit from an invite link: let them choose a callsign before everyone sees it
    ui.show('title', { invite: room });
    setTimeout(() => document.getElementById('nameIn')?.focus(), 0);
  }
}
ui.on('inviteJoin', (code) => {
  saveName();
  joinRoom(code);
});
requestAnimationFrame(loop);
window.__ssBooted = true; // the boot watchdog in index.html stands down

// Browsers stop animation frames in background tabs. An online host runs the robots and the mission for
// everyone, so while its frames are stopped it keeps simulating (without drawing) on a timer.
setInterval(() => {
  if (!G || mode !== 'mission' || G.solo || !net?.isHost) return;
  const now = performance.now();
  if (now - lastTime < 300) return; // frames are running
  let left = Math.min(1, (now - lastTime) / 1000);
  lastTime = now;
  try {
    while (left > 0 && G && mode === 'mission') {
      const dt = Math.min(1 / 30, left);
      left -= dt;
      step(dt * engine.timeScale, dt, true);
    }
  } catch (e) {
    console.error(e);
  }
}, 100);

if (DEBUG) {
  window.G = {
    get state() {
      return G;
    },
    engine,
    layout: () => layout,
    win: () => net?.isHost && G && finishMission(true),
    lose: () => net?.isHost && G && finishMission(false, 'Debug'),
    god: () => G && (G.god = true),
    /** Advance the mission by `secs` of game time at a fixed step (for testing in a hidden tab). */
    run: (secs = 1, dt = 1 / 30) => {
      for (let t = 0; t < secs && G && mode === 'mission'; t += dt) step(dt, dt);
      return G ? { t: G.time, phase: G.sim?.state.phase } : null;
    },
    auto: (on = true) => G && (G.auto = on ? createBotBrain(G.me, { seed: 99 }) : null),
    boss: () => G?.sim?.views().find((e) => e.type === 'titan'),
  };
}
