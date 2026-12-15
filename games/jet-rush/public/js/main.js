// Jet Rush: start-up, the renderer, the garage showroom, races (solo and online) and the main loop.
import { JETS, TRACKS, THEMES, BOT_NAMES, PAINTS, HOVER, jetStats, jetPhysics, raceReward } from './data.js';
import { buildPath } from './track.js';
import { buildWorld } from './world.js';
import { makeJet } from './jets.js';
import { Race } from './race.js';
import { Net } from './net.js';
import { save, persist, S, jetDef, jetLevels, jetPaint, addCoins } from './store.js';
import { input, read, bindTouch, initTilt, clearInput } from './input.js';
import { unlockAudio, setVolumes, playMusic, stopMusic, sfx } from './audio.js';
import { setAniso, glowTex, canvasTex } from './tex.js';
import { cleanName, cleanCode, newCode, mulberry, standings } from './logic.js';
import * as UI from './ui.js';

const $ = (id) => document.getElementById(id);
const MOBILE = matchMedia('(pointer:coarse)').matches;
THREE.ColorManagement.legacyMode = false;

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 3200);

const QUALITY = {
  low: { pr: 0.75, shadow: 0, props: 0.45, clouds: false },
  medium: { pr: 1.25, shadow: 1024, props: 0.7, clouds: true },
  high: { pr: 2, shadow: 2048, props: 1, clouds: true },
};
const qName = () => (S.quality === 'auto' ? (MOBILE ? 'medium' : 'high') : S.quality);
const Q = () => QUALITY[qName()];
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q().pr));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  show.cam.aspect = camera.aspect;
  show.cam.updateProjectionMatrix();
}

/* ---------- track paths (cheap, made once) ---------- */
const paths = {};
for (const t of TRACKS) paths[t.id] = buildPath(t);

/* ---------- garage showroom ---------- */
const show = {
  scene: new THREE.Scene(),
  cam: new THREE.PerspectiveCamera(40, 1, 0.1, 400),
  jet: null,
  key: '',
  view: 'home',
  spin: 0.6,
};
{
  const s = show.scene;
  s.background = new THREE.Color('#0a1020');
  s.fog = new THREE.Fog('#0a1020', 30, 90);
  // studio reflections: a dark room with bright light panels
  const pm = new THREE.PMREMGenerator(renderer),
    room = new THREE.Scene();
  room.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(30, 14, 30),
      new THREE.MeshBasicMaterial({ color: '#10141f', side: THREE.BackSide }),
    ),
  );
  for (const [w, h, x, y, z, rx, ry, c] of [
    [18, 6, 0, 6.9, 0, Math.PI / 2, 0, '#ffffff'],
    [10, 5, -14.9, 3, 0, 0, Math.PI / 2, '#9fd4ff'],
    [8, 4, 14.9, 3, 4, 0, -Math.PI / 2, '#ffd2a8'],
    [12, 2, 0, 2, -14.9, 0, 0, '#ffffff'],
  ]) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }),
    );
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, 0);
    room.add(p);
  }
  s.environment = pm.fromScene(room, 0.03).texture;
  pm.dispose();
  s.add(new THREE.HemisphereLight('#bcd2ff', '#20242e', 0.7));
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(6, 10, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  s.add(key);
  const rim = new THREE.DirectionalLight('#5fc4ff', 1.6);
  rim.position.set(-8, 4, -10);
  s.add(rim);
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#121826';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,170,255,0.16)';
    g.lineWidth = 2;
    for (let i = 0; i <= w; i += 32) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, h);
      g.moveTo(0, i);
      g.lineTo(w, i);
      g.stroke();
    }
  });
  floorTex.repeat.set(6, 6);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: floorTex, metalness: 0.6, roughness: 0.35 }),
  );
  floor.receiveShadow = true;
  s.add(floor);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 6, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.7 }),
  );
  ring.position.y = 0.02;
  s.add(ring);
}
function showroomJet(id, color) {
  const k = id + color;
  if (show.key === k) return;
  show.key = k;
  if (show.jet) {
    show.scene.remove(show.jet.group);
    show.jet.group.traverse((o) => o.geometry && o.geometry.dispose());
  }
  show.jet = makeJet(jetDef(id), color, {});
  show.jet.group.position.y = HOVER + 0.3;
  show.jet.group.rotation.y = show.rot || 0.6;
  show.scene.add(show.jet.group);
}
function renderShowroom(dt, t) {
  if (!show.jet) showroomJet(save.jet, jetPaint(save.jet));
  const g = show.jet.group;
  show.rot = (show.rot || 0.6) + dt * 0.35;
  g.rotation.y = show.rot;
  g.position.y = HOVER + 0.3 + Math.sin(t * 1.6) * 0.12;
  show.jet.update({ hv: g.position.y, tilt: Math.sin(t * 0.9) * 0.06, v01: 0.15, boost: false, t });
  // frame the jet next to the menu
  const wide = innerWidth > innerHeight * 1.1;
  let target;
  if (show.view === 'garage') target = wide ? new THREE.Vector3(3.6, 1.2, 0) : new THREE.Vector3(0, -2.6, 0);
  else if (show.view === 'home')
    target = wide
      ? new THREE.Vector3(-3.6 * Math.max(1, (camera.aspect / 1.33) ** 0.9), 1.1, 0)
      : new THREE.Vector3(0, -3.4, 0);
  else target = new THREE.Vector3(0, 1.2, 0);
  show.look = show.look ? show.look.lerp(target, 1 - Math.exp(-dt * 4)) : target.clone();
  show.cam.position.set(show.look.x * 0.4 + 3, 3.6, 19);
  show.cam.lookAt(show.look);
  renderer.render(show.scene, show.cam);
}

/* ---------- races ---------- */
let race = null,
  raceCfg = null,
  world = null,
  resultsShown = false;

function botEntries(n, seed, avoid = []) {
  const r = mulberry(seed),
    names = BOT_NAMES.filter((x) => !avoid.includes(x));
  const out = [];
  for (let i = 0; i < n; i++) {
    const jet = JETS[Math.floor(r() * Math.min(JETS.length, 3 + Math.floor(i / 2)))];
    const color = PAINTS[Math.floor(r() * PAINTS.length)];
    const name = names.splice(Math.floor(r() * names.length), 1)[0] || `Bot ${i + 1}`;
    out.push({ id: `bot${i}`, name, jet: jet.id, color, lv: {}, bot: true });
  }
  return out;
}
const physicsFor = (e) => jetPhysics(jetStats(jetDef(e.jet), e.lv || {}));
const myEntry = () => ({
  id: 'me',
  name: save.name || 'You',
  jet: save.jet,
  color: jetPaint(save.jet),
  lv: jetLevels(save.jet),
});

function startRace(cfg) {
  unlockAudio();
  endRace();
  raceCfg = cfg;
  resultsShown = false;
  UI.show(null);
  $('boot').classList.remove('gone');
  $('boot').querySelector('p').textContent = `Loading ${TRACKS.find((t) => t.id === cfg.track).name}…`;
  // let the loading screen paint before the (blocking) world build; a background tab gets no frames,
  // so a timer starts it there
  const token = (startRace.token = (startRace.token || 0) + 1);
  let built = false;
  const build = () => {
    if (built || token !== startRace.token) return;
    built = true;
    {
      const def = TRACKS.find((t) => t.id === cfg.track),
        theme = THEMES[def.theme],
        path = paths[def.id];
      world = buildWorld(renderer, def, theme, path, Q());
      renderer.toneMappingExposure = theme.exposure || 1;
      let list;
      if (cfg.online)
        list = cfg.grid.map((e) => ({ ...e, kind: e.id === net.id ? 'player' : e.bot ? 'bot' : 'remote' }));
      else if (cfg.mode === 'trial') list = [{ ...myEntry(), kind: 'player' }];
      else
        list = [...botEntries(5, Date.now() % 9999), { ...myEntry(), kind: 'player' }].map((e) => ({
          kind: 'bot',
          ...e,
        }));
      const entries = list.map((e) => ({
        id: e.id,
        name: e.name,
        kind: e.kind,
        color: e.color,
        jet: jetDef(e.jet),
        ph: physicsFor(e),
      }));
      race = new Race({
        renderer,
        camera,
        def,
        path,
        world,
        entries,
        laps: cfg.laps,
        diff: cfg.online ? 'normal' : cfg.diff,
        mode: cfg.online ? 'online' : cfg.mode,
        simBots: !cfg.online || net.isHost,
        hold: !!cfg.online,
        settings: S,
        on: {
          msg: UI.hudMsg,
          flash: UI.flash,
          finish: onPlayerFinish,
          send: cfg.online ? (m) => net.send(m) : null,
        },
      });
      UI.hudShow(true, path);
      if (cfg.online) loaded();
      input.racing = true;
      clearInput();
      $('boot').classList.add('gone');
      playMusic('race');
    }
  };
  requestAnimationFrame(() => setTimeout(build, 30));
  setTimeout(build, 250);
}

function onPlayerFinish() {
  if (!race || resultsShown) return;
  resultsShown = true;
  const rows = race.results(),
    place = rows.findIndex((r) => r.kind === 'player') + 1;
  const p = race.player,
    tid = race.def.id;
  const record = p.best > 0 && (!save.best[tid] || p.best < save.best[tid]);
  const hadRecord = !!save.best[tid];
  if (record) save.best[tid] = p.best;
  const reward = raceReward({
    place,
    laps: race.laps,
    diff: race.diff,
    pickups: race.pickups,
    perfect: race.perfect,
    record: record && hadRecord,
    trial: race.mode === 'trial',
  });
  addCoins(reward.total);
  save.stats.races++;
  if (race.mode !== 'trial') {
    if (place === 1) save.stats.wins++;
    if (place <= 3) save.stats.podiums++;
  }
  persist();
  const idx = TRACKS.findIndex((t) => t.id === tid);
  const next = TRACKS.slice(idx + 1).find((t) => save.tracks.includes(t.id)) || null;
  UI.showResults({ rows, reward, trial: race.mode === 'trial', online: !!raceCfg.online, next });
  sfx.buy();
}

function endRace() {
  startRace.token = (startRace.token || 0) + 1; // cancels a race that is still loading
  $('boot').classList.add('gone');
  if (!race) return;
  race.destroy();
  race = null;
  world = null;
  input.racing = false;
  UI.hudShow(false);
  UI.showPause(false);
  renderer.toneMappingExposure = 1;
}

const app = {
  paths,
  startRace,
  view(id) {
    if (id) show.view = id;
    if (id && id !== 'garage') showroomJet(save.jet, jetPaint(save.jet));
    if (id && !race) playMusic('menu');
  },
  showroomJet,
  settingsChanged(k) {
    if (k === 'quality') resize();
    if (k === 'steer' || k === 'quality') applyBodyClasses();
    if (k === 'camera' && race) race.camMode = S.camera;
  },
  togglePause() {
    if (!race || race.state === 'intro' || resultsShown) return;
    const on = !race.paused && UI.screen() !== 'pause';
    if (raceCfg.online) {
      race.paused = false; // online races keep going
      UI.showPause(on, { online: true, camera: race.camMode });
    } else {
      race.paused = on;
      UI.showPause(on, { camera: race.camMode });
    }
    if (on) clearInput();
    sfx.click();
  },
  restart() {
    if (!raceCfg || raceCfg.online) return;
    sfx.click();
    startRace(raceCfg);
  },
  quit() {
    sfx.back();
    const online = raceCfg && raceCfg.online;
    endRace();
    if (online) {
      room.state = 'lobby';
      if (net.isHost) net.send({ t: 'room', o: room.opts, state: room.state });
      UI.show('online');
    } else UI.show('home');
  },
  nextTrack() {
    const idx = TRACKS.findIndex((t) => t.id === raceCfg.track);
    const next = TRACKS.slice(idx + 1).find((t) => save.tracks.includes(t.id));
    if (!next) return;
    save.race.track = next.id;
    persist();
    startRace({ ...raceCfg, track: next.id });
  },
  cycleCamera() {
    if (!race) return S.camera;
    S.camera = race.cycleCamera();
    persist();
    return S.camera;
  },
  online: null,
};

/* ---------- online rooms ---------- */
// Start handshake: everyone loads the track, tells the host "ready", and the host says "go" so all
// countdowns run together (a slow phone would otherwise start late and be behind on every screen).
function loaded() {
  if (net.isHost) {
    room.ready.add(net.id);
    clearTimeout(room.goTimer);
    room.goTimer = setTimeout(goAll, 12000); // never wait forever for a stuck phone
    checkReady();
  } else {
    net.send({ t: 'ready' }, net.host);
    if (room.go) race.release();
  }
}
function checkReady() {
  if (!race || !race.held || !raceCfg || !raceCfg.online) return;
  const humans = raceCfg.grid.filter((e) => !e.bot && (e.id === net.id || net.peers.has(e.id)));
  if (humans.every((e) => room.ready.has(e.id))) goAll();
}
function goAll() {
  clearTimeout(room.goTimer);
  if (!net.isHost || !race || !race.held) return;
  net.send({ t: 'go' });
  race.release();
}
const room = {
  code: '',
  players: new Map(),
  opts: { track: 'valley', laps: 3, bots: true },
  state: 'lobby',
  err: '',
  ready: new Set(), // who has loaded the track (host only)
  go: false, // the host said go before this phone finished loading
  goTimer: 0,
};
const net = new Net({
  welcome() {
    room.err = '';
    room.players.clear();
    sayHi();
    renderRoom();
    history.replaceState(null, '', `?room=${room.code}`);
  },
  join(m) {
    sayHi(m.id);
    if (net.isHost) net.send({ t: 'room', o: room.opts, state: room.state }, m.id);
    renderRoom();
  },
  leave(m) {
    room.players.delete(m.id);
    if (race && raceCfg && raceCfg.online) {
      race.removeRacer(m.id);
      if (net.isHost && !race.simBots) race.simBots = true; // the new host runs the bots
      if (net.isHost && race.held) {
        if (!room.ready.has(net.id))
          goAll(); // I just took over as host: no ready list, so start now
        else checkReady();
      }
    }
    renderRoom();
  },
  msg(from, m) {
    if (m.t === 'hi') {
      room.players.set(from, {
        name: net.peers.get(from) || 'Pilot',
        jet: m.jet,
        color: m.color,
        lv: m.lv || {},
      });
      renderRoom();
    } else if (m.t === 'room' && from === net.host) {
      room.opts = { ...room.opts, ...m.o };
      room.state = m.state;
      renderRoom();
    } else if (m.t === 'ready' && net.isHost) {
      room.ready.add(from);
      checkReady();
    } else if (m.t === 'go' && from === net.host) {
      room.go = true;
      if (race && raceCfg && raceCfg.online) race.release();
    } else if (m.t === 'start' && from === net.host) {
      room.state = 'race';
      room.go = false;
      room.opts.track = m.track;
      room.opts.laps = m.laps;
      startRace({ online: true, track: m.track, laps: m.laps, grid: m.grid });
    } else if (m.t === 's' && race) race.applyNet(from, m);
    else if (m.t === 'b' && race && from === net.host)
      for (const [id, d, x, v, b, fin] of m.l) race.applyNet(id, { d, x, v, b, fin });
    if (race && raceCfg && raceCfg.online && resultsShown) UI.updateResultTimes(race.results());
  },
  status(s, why) {
    if (s === 'closed') {
      room.err = why || 'Could not reach the room. It may be full (6 players), or your connection dropped.';
      room.code = '';
      if (race && raceCfg && raceCfg.online) {
        endRace();
        UI.show('online');
      }
      renderRoom();
    }
  },
});
function sayHi(to) {
  net.send({ t: 'hi', jet: save.jet, color: jetPaint(save.jet), lv: jetLevels(save.jet) }, to);
}
function roomView() {
  const list = [];
  const me = { id: net.id, name: save.name || 'Pilot', jet: save.jet, color: jetPaint(save.jet) };
  const ids = [net.id, ...net.peers.keys()].filter((id, i, a) => id && a.indexOf(id) === i);
  for (const id of ids) {
    const p =
      id === net.id
        ? me
        : room.players.get(id) || { name: net.peers.get(id) || 'Pilot', jet: 'falcon', color: '#888' };
    list.push({
      id,
      name: p.name,
      color: p.color,
      jet: jetDef(p.jet).name,
      me: id === net.id,
      host: id === net.host,
    });
  }
  return {
    connected: !!net.id && !!room.code,
    code: room.code,
    host: net.isHost,
    players: list,
    opts: room.opts,
    state: room.state,
    err: room.err,
  };
}
const renderRoom = () => UI.renderRoom(roomView());
app.online = {
  render: renderRoom,
  opts: () => room.opts,
  link: () => `${location.origin}${location.pathname}?room=${room.code}`,
  create() {
    unlockAudio();
    room.code = newCode();
    connect();
  },
  join(code) {
    unlockAudio();
    const c = cleanCode(code);
    if (c.length < 4) {
      room.err = 'Type the room code your friend sent you.';
      renderRoom();
      return;
    }
    room.code = c;
    connect();
  },
  leave() {
    net.leave();
    room.code = '';
    room.players.clear();
    history.replaceState(null, '', location.pathname);
    renderRoom();
  },
  setOpt(k, v) {
    if (!net.isHost) return;
    if (k === 'track' && !save.tracks.includes(v)) return;
    room.opts[k] = v;
    net.send({ t: 'room', o: room.opts, state: room.state });
    renderRoom();
  },
  start() {
    if (!net.isHost) return;
    const humans = [net.id, ...net.peers.keys()].filter((id, i, a) => id && a.indexOf(id) === i);
    const grid = [];
    const taken = humans.map((id) => (id === net.id ? save.name : net.peers.get(id)));
    if (room.opts.bots && humans.length < 6)
      grid.push(...botEntries(6 - humans.length, Date.now() % 9999, taken));
    for (const id of humans) {
      const p =
        id === net.id
          ? { name: save.name || 'Pilot', jet: save.jet, color: jetPaint(save.jet), lv: jetLevels(save.jet) }
          : room.players.get(id) || {
              name: net.peers.get(id) || 'Pilot',
              jet: 'falcon',
              color: '#d63b36',
              lv: {},
            };
      grid.push({ id, name: p.name, jet: p.jet, color: p.color, lv: p.lv });
    }
    room.state = 'race';
    room.ready = new Set();
    const m = { t: 'start', track: room.opts.track, laps: room.opts.laps, grid };
    net.send(m);
    startRace({ online: true, track: m.track, laps: m.laps, grid });
  },
};
function connect() {
  const nm = cleanName($('onName').value) || save.name || 'Pilot';
  save.name = nm;
  persist();
  $('onName').value = nm;
  room.err = '';
  if (!net.isHost && !TRACKS.some((t) => t.id === room.opts.track)) room.opts.track = 'valley';
  net.connect(room.code, nm);
}

/* ---------- body classes for touch layouts ---------- */
function applyBodyClasses() {
  const b = document.body;
  b.classList.toggle('touchui', input.kind === 'touch');
  for (const m of ['buttons', 'tilt', 'halves']) b.classList.toggle(`steer-${m}`, S.steer === m);
}
input.onKind = applyBodyClasses;
input.onPause = () => {
  if (race) app.togglePause();
  else if (UI.screen() && UI.screen() !== 'home') UI.show('home');
};
input.onCamera = () => {
  if (race) {
    S.camera = race.cycleCamera();
    persist();
    UI.hudMsg(`Camera: ${S.camera}`, 'draft');
  }
};

/* ---------- start ---------- */
UI.initUI(app);
bindTouch();
initTilt();
applyBodyClasses();
setVolumes(S.sound, S.music);
addEventListener('resize', resize);
// a phone call or app switch pauses a solo race
document.addEventListener('visibilitychange', () => {
  if (document.hidden && race && !race.paused && !raceCfg.online && race.state === 'race' && !resultsShown)
    app.togglePause();
});
resize();
addEventListener('pointerdown', () => unlockAudio(), { capture: true });
addEventListener('keydown', () => unlockAudio(), { capture: true });
const params = new URLSearchParams(location.search);
if (params.get('room')) {
  UI.show('online');
  $('onCode').value = cleanCode(params.get('room'));
} else UI.show('home');
$('boot').classList.add('gone');

let last = performance.now(),
  fps = 60,
  T = 0;
const DEBUG = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && params.has('debug');
const dbg = { speed: 1, auto: false };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  T += dt;
  fps = fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
  const inp = read(dt);
  if (race) {
    if (dbg.auto && race.player && !race.player.done) autopilot(inp);
    const n = dbg.speed > 1 ? Math.round(dbg.speed) : 1;
    for (let i = 0; i < n; i++) race.step(dt, inp);
    renderer.render(world.scene, camera);
    UI.hud(race, dt, fps);
    if (resultsShown && raceCfg.online) UI.updateResultTimes(race.results());
  } else {
    renderShowroom(dt, T);
    UI.tickSettings();
  }
}
requestAnimationFrame(frame);

// Test helper (localhost with ?debug): steer like a bot so a whole race can run by itself.
function autopilot(inp) {
  const p = race.player,
    a = race.path.at(p.d + 30 + p.v * 0.45);
  const tx = Math.max(-0.6, Math.min(0.6, a.k * 46));
  inp.steer = Math.max(-1, Math.min(1, (tx - p.x) * 3 + (a.k * p.v * p.v * 0.0033) / p.ph.grip / p.ph.steer));
  inp.boost = p.boost > 0.3 && Math.abs(a.k) < 0.006;
}
if (DEBUG)
  window.JR = {
    get race() {
      return race;
    },
    save,
    S,
    net,
    room,
    input,
    dbg,
    startRace,
    paths,
    renderer,
    standings,
  };
