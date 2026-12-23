// Knee Down: start-up, the renderer, the garage behind the menus, races (alone, a championship, online) and the main loop.
import {
  BIKES,
  TRACKS,
  THEMES,
  RIDERS,
  GRID,
  DIFFS,
  POINTS,
  PAINTS,
  TYRES,
  bikeStats,
  bikePhysics,
  raceReward,
} from './data.js';
import { buildPath } from './track.js';
import { lapTime } from './phys.js';
import { pace, autopilot, safeSpeeds } from './ride.js';
import { buildWorld, freeEnv, startWorld } from './world.js';
import { makePost } from './post.js';
import { MASK } from './mask.js';
import { makeBike } from './bikes.js';
import { makeGarage } from './garage.js';
import { Race } from './race.js';
import { Net, SnapBuffer } from './net.js';
import { save, persist, S, bikeDef, levels, paint, addCoins, ghostOf, keepGhost } from './store.js';
import { input, read, bindTouch, initTilt, clearInput, padFx, padFrame, stopRumble } from './input.js';
import {
  unlockAudio,
  setVolumes,
  playMusic,
  sfx,
  audioEvent,
  audioFrame,
  audioDebug,
  buzz,
} from './audio.js';
import { createFx } from './fx.js';
import { setAniso } from './tex.js';
import { cleanName, cleanCode, newCode, mulberry, clamp } from './logic.js';
import * as UI from './ui.js';
import * as HUD from './hud.js';

const $ = (id) => document.getElementById(id);
const MOBILE = matchMedia('(pointer:coarse)').matches;
const params = new URLSearchParams(location.search);
const DEBUG = /^(localhost|127\.0\.0\.1|.*\.localhost)$/.test(location.hostname) && params.has('debug');
// test switches (localhost ?debug): speed = how fast time runs, auto = the bike rides itself, noAutoPause = ignore blur
const dbg = { speed: 1, auto: 0, noAutoPause: false };
const LOOKS = 1; // goes up when the picture gets much heavier or lighter, so Auto takes a fresh look
THREE.ColorManagement.legacyMode = false;

/* ---------- renderer ---------- */
// on computers the picture goes through post.js, which smooths edges itself; phones and Low draw straight to the screen
const renderer = new THREE.WebGLRenderer({
  antialias: MOBILE && S.quality !== 'low',
  powerPreference: 'high-performance',
});
// the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
renderer.debug.checkShaderErrors = DEBUG;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
setAniso(ANISO);
startWorld({ aniso: ANISO, msaa: !MOBILE && S.quality !== 'low' && renderer.capabilities.isWebGL2 });
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 6500);
let post = null;
const usePost = () => !MOBILE && S.quality !== 'low';
/** Draws a scene, with the finishing touches where the device can afford them (see post.js for o). */
function draw(scene, cam, o = {}) {
  if (usePost()) {
    if (!post) post = makePost(renderer) || { render: null };
    MASK.value = 0;
    if (post.render) return post.render(scene, cam, o);
  }
  MASK.value = 1;
  renderer.setRenderTarget(null);
  if (o.order) return REAL.order(renderer, scene, cam);
  if (o.tiny) renderer.setViewport(0, 0, 8, 8);
  renderer.render(scene, cam);
  if (o.tiny) renderer.setViewport(0, 0, innerWidth, innerHeight);
}

/* ---------- graphics quality ----------
   Low / Medium / High are fixed. Auto builds tracks at Medium (phones) or High (computers) and then
   adapts while racing: it watches the frame time and steps the render resolution (and, at the bottom,
   how often shadows are redrawn and how many particles effects use) down when frames are missed and
   back up after a long run of smooth frames. Hysteresis: going up needs ~6 s of headroom, a level that
   failed right after going up becomes the ceiling, and a step down that didn't help (a 30 fps cap in
   battery saver, say) is undone and becomes the floor. What it learns is kept for the next visit. */
const QUALITY = {
  low: { pr: 0.75, shadow: 0, props: 0.45, clouds: false, fx: 0.4 },
  medium: { pr: 1.25, shadow: 1024, props: 0.7, clouds: true, fx: 0.75 },
  high: { pr: 2, shadow: 2048, props: 1, clouds: true, fx: 1 },
};
const DPR = () => Math.max(0.5, devicePixelRatio || 1);
const AUTO_LEVELS = (() => {
  const all = [
    // world: 'lean' keeps a small shadow map (never switching shadows off mid-race, which would recompile
    // every shader at the worst moment), 'medium' and 'high' as in world.js
    { pr: 0.6, world: 'lean', fx: 0.35 },
    { pr: 0.75, world: 'medium', fx: 0.55 },
    { pr: 1, world: 'medium', fx: 0.75 },
    { pr: 1.25, world: 'high', fx: 0.9 },
    { pr: 1.5, world: 'high', fx: 1 },
    { pr: 2, world: 'high', fx: 1 },
  ];
  // on a 1x screen several levels draw the same pixels: merge them, so every step down really saves GPU time
  const out = [];
  for (const l of all) {
    const k = { ...l, pr: Math.min(DPR(), l.pr) };
    const p = out[out.length - 1];
    if (p && p.pr === k.pr && p.world === k.world) p.fx = k.fx;
    else out.push(k);
  }
  return out;
})();
const autoTop = () => {
  // phones top out at 1.5x (sharper costs battery and heat for little gain)
  let i = AUTO_LEVELS.length - 1;
  while (MOBILE && i > 0 && AUTO_LEVELS[i].pr > 1.5) i--;
  return i;
};
const auto = {
  level: 0,
  floor: 0,
  ceil: 0,
  frames: new Float32Array(60),
  n: 0,
  skip: 45, // frames to ignore (shader compiles after a level change or a new track)
  good: 0, // windows in a row with headroom
  probe: 0, // windows since the last step up (a quick failure sets the ceiling)
  check: 0, // mean frame time before the last step down (to see whether it helped)
};
{
  const top = autoTop(),
    learned = save.perf && save.perf.dpr === DPR() && save.perf.look === LOOKS ? save.perf.level : undefined;
  auto.ceil = top;
  auto.level = Number.isInteger(learned) ? Math.max(0, Math.min(top, learned)) : top; // computers start at the top and step down if they must
  // phones start at Medium (1.25x)
  if (!Number.isInteger(learned) && MOBILE)
    while (auto.level > 0 && AUTO_LEVELS[auto.level].pr > 1.25) auto.level--;
}
const autoWorld = () => {
  const w = AUTO_LEVELS[auto.level].world;
  return MOBILE && w === 'high' ? 'medium' : w;
};
const qName = () => (S.quality === 'auto' ? (autoWorld() === 'high' ? 'high' : 'medium') : S.quality);
/** World detail (world.setQuality): the named level, or on Auto the level's own world detail. */
const worldTier = () => (S.quality === 'auto' ? autoWorld() : qName());
/** Settings for building a world: { pr, shadow, props, clouds, fx }. */
const Q = () => {
  const q = QUALITY[qName()] || QUALITY.high;
  return S.quality === 'auto' ? { ...q, pr: AUTO_LEVELS[auto.level].pr, fx: AUTO_LEVELS[auto.level].fx } : q;
};
/** Live quality for other modules (effects density): read quality.fx (0..1) when spawning particles. */
const quality = {
  get name() {
    return S.quality === 'auto' ? `auto:${auto.level}` : S.quality;
  },
  get fx() {
    return Q().fx;
  },
  /** The same as a name, for modules that take one (fx.js createFx / setQuality): low | medium | high. */
  get tier() {
    const f = Q().fx;
    return f < 0.5 ? 'low' : f < 0.85 ? 'medium' : 'high';
  },
  get pr() {
    return renderer.getPixelRatio();
  },
};
function applyQuality() {
  const q = Q();
  const pr = Math.min(DPR(), q.pr);
  if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.autoUpdate = true; // a bike's shadow is what puts it on the road: never let it stutter
  renderer.shadowMap.needsUpdate = true;
  // world detail: shadows, shadow map size, prop density, far scenery (cheap to change at any time)
  if (world && world.setQuality) {
    const wt = worldTier();
    if (world.quality !== wt) world.setQuality(wt);
  } else if (world && world.sun && world.sun.shadow && world.sun.shadow.map)
    world.sun.castShadow = q.shadow > 0;
  if (race) raceQuality();
}
function resize() {
  applyQuality();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  show.cam.aspect = camera.aspect;
  show.cam.updateProjectionMatrix();
}
function setAutoLevel(l, why) {
  l = Math.max(auto.floor, Math.min(auto.ceil, l));
  if (l === auto.level) return;
  auto.level = l;
  auto.skip = 30;
  auto.n = 0;
  save.perf = { look: LOOKS, level: l, dpr: DPR() };
  persist();
  applyQuality();
  if (DEBUG) console.log(`[quality] auto level ${l} (${why}): ${JSON.stringify(AUTO_LEVELS[l])}`);
}
/** One frame time (ms) while racing; decides once a second. */
function autoQuality(ms) {
  if (S.quality !== 'auto') return;
  if (ms > 250 || document.hidden) return; // a tab switch or a hitch from loading, not the GPU
  if (auto.skip > 0) {
    auto.skip--;
    return;
  }
  auto.frames[auto.n++] = ms;
  if (auto.n < auto.frames.length) return;
  auto.n = 0;
  let sum = 0,
    long = 0;
  for (const f of auto.frames) {
    sum += f;
    if (f > 27) long++; // a missed frame at 60 Hz
  }
  const mean = sum / auto.frames.length,
    longFrac = long / auto.frames.length;
  const slow = mean > 20.5 || longFrac > 0.12,
    fast = mean < 17.8 && longFrac < 0.03;
  if (auto.probe) auto.probe++;
  if (auto.check) {
    // did the last step down help? if not, the GPU isn't the limit: go back, and stay at least there
    const before = auto.check;
    auto.check = 0;
    if (mean > before * 0.93 && slow) {
      auto.floor = Math.min(auto.ceil, auto.level + 1);
      setAutoLevel(auto.level + 1, `no gain (${before.toFixed(1)} -> ${mean.toFixed(1)} ms)`);
      return;
    }
  }
  if (slow) {
    auto.good = 0;
    if (auto.probe && auto.probe <= 3) auto.ceil = Math.max(auto.floor, auto.level - 1); // just went up: too much
    auto.probe = 0;
    if (auto.level > auto.floor) {
      auto.check = mean;
      setAutoLevel(auto.level - 1, `slow ${mean.toFixed(1)} ms, ${Math.round(longFrac * 100)}% missed`);
    }
  } else if (fast) {
    if (++auto.good >= 6 && auto.level < auto.ceil) {
      auto.good = 0;
      auto.probe = 1;
      setAutoLevel(auto.level + 1, `headroom ${mean.toFixed(1)} ms`);
    }
  } else auto.good = 0;
}

/* ---------- circuits (their paths are cheap, made once) ---------- */
const paths = {};
for (const t of TRACKS) paths[t.id] = buildPath(t);

/* ---------- the garage behind the menus ---------- */
const show = {
  cam: new THREE.PerspectiveCamera(40, 1, 0.05, 1500),
  bike: null,
  key: '',
  view: 'home',
  garage: makeGarage(renderer, { low: S.quality === 'low' }),
  in: false, // whether the light in there is the garage's (a race changes it)
  spin: 0.62,
  look: null,
  from: null,
};
show.scene = show.garage.scene;
function showBike(id, color, no = save.no) {
  const k = `${id}${color}${no}`;
  if (show.key === k) return;
  show.key = k;
  if (show.bike) {
    show.bike.group.removeFromParent();
    show.bike.dispose();
  }
  show.bike = makeBike(bikeDef(id), {
    color,
    no,
    code: codeOf(save.name),
    show: true,
    quality: S.quality === 'low' ? 'low' : 'high',
    mine: true,
    dash: true,
  });
  show.bike.group.position.y = show.garage.ride;
  show.garage.turn.add(show.bike.group);
}
const codeOf = (name) => {
  const c = String(name || '')
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 3);
  return c.length === 3 ? c : 'YOU';
};
// where the camera stands for each menu: [turn of the bike, distance, height of the eye, where the bike sits: right, up]
const VIEWS = {
  home: [0.62, 3.9, 1.12, 0.62, 0.02],
  tracks: [2.3, 4.6, 1.3, 0, 0],
  garage: [0.95, 3.7, 1.0, -0.72, 0.05],
  season: [2.3, 4.4, 1.2, 0.5, 0],
  settings: [2.3, 4.6, 1.3, 0, 0],
  online: [0.62, 4.1, 1.1, 0.6, 0],
};
const _b = { lean: 0, u: 0, gas: 0, brake: 0, rpm: 0, gear: 0 };
function renderShowroom(dt, t) {
  if (!show.in) show.garage.enter();
  show.in = true;
  REAL.tick(dt);
  if (!show.bike) showBike(save.bike, paint(save.bike));
  show.bike.update(_b, dt, { t });
  const V = VIEWS[show.view] || VIEWS.home;
  const wide = innerWidth > innerHeight * 1.05;
  // in the garage the bike turns slowly; elsewhere it stands three quarters on, hardly moving
  if (show.view === 'garage')
    show.turnV = (show.turnV ?? 0) + (0.3 - (show.turnV ?? 0)) * Math.min(1, dt * 2);
  else show.turnV = 0;
  const goal = V[0] + Math.sin(t * 0.18) * 0.07;
  if (show.view === 'garage') show.spin += show.turnV * dt;
  else
    show.spin += Math.atan2(Math.sin(goal - show.spin), Math.cos(goal - show.spin)) * Math.min(1, dt * 2.2);
  show.garage.turn.rotation.y = show.spin;
  const asp = show.cam.aspect;
  const far = V[1] * (wide ? Math.max(1, (1.55 / asp) ** 0.85) : Math.max(1.35, (0.9 / asp) ** 0.7 * 1.5));
  const k = 1 - Math.exp(-dt * 3.4);
  const want = show.want || (show.want = [new THREE.Vector3(), new THREE.Vector3()]);
  const sway = Math.sin(t * 0.23) * 0.1;
  const side = wide ? -V[3] * Math.min(1.5, Math.max(1, asp / 1.5)) : 0;
  want[0].set(side * 0.55 + sway, V[2] + (wide ? 0 : 0.25), far);
  want[1].set(side, 0.72 + V[4] - (wide ? 0 : show.view === 'garage' ? 0.62 : 0.75), 0);
  if (!show.from) [show.from, show.look] = want.map((v) => v.clone());
  show.from.lerp(want[0], k);
  show.look.lerp(want[1], k);
  show.cam.position.copy(show.from);
  show.cam.lookAt(show.look);
  renderer.toneMappingExposure = 1;
  draw(show.scene, show.cam, { time: t, sun: show.garage.shafts, grade: show.garage.grade });
}

/* ---------- races ---------- */
let race = null;
let raceCfg = null;
let world = null;
let fx = null; // the effects of this race (fx.js)
let resultsShown = false;
/** One picture of the race. tiny: a warm-up frame nobody sees. */
const look = { flow: { dir: new THREE.Vector3(), k: 0 }, was: new THREE.Vector3(), t: 0 };
function drawRace(tiny = false) {
  const dt = Math.max(1 / 240, T - look.t);
  look.t = T;
  // where the camera is heading, and how fast: the world streaks past with it
  const v = look.flow.dir.copy(camera.position).sub(look.was);
  look.was.copy(camera.position);
  const speed = v.length() / dt;
  look.flow.k =
    S.blur === false || speed > 170 || race.paused ? 0 : Math.min(0.085, Math.max(0, speed - 16) * 0.0009);
  v.normalize();
  // through the visor the screen and the bars are a hand's breadth away
  const near = race.own === false ? 0.09 : 0.3;
  if (camera.near !== near) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  renderer.toneMappingExposure = world.exposure;
  draw(world.scene, camera, {
    tiny,
    time: T,
    sun: world.shafts,
    flow: look.flow,
    heat: race.heat(camera),
    grade: world.grade,
  });
}

/** How many ride: a full grid, fewer where the device has to work for it. */
const fieldSize = () => (S.quality === 'low' || (MOBILE && auto.level < 2) ? 8 : GRID);
const physicsFor = (e) => bikePhysics(bikeStats(bikeDef(e.bike), e.lv || {}));
const botEntry = (r) => ({
  id: r.code,
  name: r.name,
  code: r.code,
  no: r.no,
  bike: r.bike,
  color: r.color || bikeDef(r.bike).color,
  lv: {},
  pace: r.pace,
  tyre: 'medium',
  kind: 'bot',
  bot: true,
});
const myEntry = () => ({
  id: 'me',
  name: save.name || 'You',
  code: codeOf(save.name),
  no: save.no,
  bike: save.bike,
  color: paint(save.bike),
  lv: levels(save.bike),
  tyre: save.race.tyre,
  pace: 1,
  kind: 'player',
});

/** Everyone in the order they start in: the computer riders by the lap they can do, you by your best one. */
function soloGrid(cfg) {
  if (cfg.mode === 'trial') return [myEntry()];
  const path = paths[cfg.track];
  const rnd = mulberry(cfg.seed);
  const base = lapTime(pace(path, cfg.diff), path.M, path.ds);
  const bots = RIDERS.slice(0, fieldSize() - 1).map((r) => ({
    e: botEntry(r),
    t: (base / r.pace) * (0.996 + rnd() * 0.009),
  }));
  bots.sort((a, b) => a.t - b.t);
  const mine = save.best[cfg.track];
  let at = mine ? bots.findIndex((b) => b.t > mine) : -1;
  if (at < 0) at = mine ? bots.length : Math.round(bots.length * 0.7);
  const grid = bots.map((b) => b.e);
  grid.splice(at, 0, myEntry());
  for (const e of grid) if (e.bot) e.tyre = TYRES[Math.floor(rnd() * TYRES.length)].id;
  return grid;
}

function startRace(cfg) {
  unlockAudio();
  endRace();
  cfg = { ...cfg, seed: cfg.seed ?? Date.now() % 99991 };
  raceCfg = cfg;
  resultsShown = false;
  room.early.clear();
  UI.show(null);
  const t = TRACKS.find((q) => q.id === cfg.track);
  bootText(t.full, t.land);
  // let the loading screen paint before the (blocking) world build; a background tab gets no frames,
  // so a timer starts it there
  const token = (startRace.token = (startRace.token || 0) + 1);
  let built = false;
  const build = async () => {
    if (built || token !== startRace.token) return;
    built = true;
    try {
      buildTrack(cfg);
      draw(world.scene, camera, { order: true });
      // the photographed surfaces come over the network: nobody races on a road without its asphalt (a slow
      // line is not waited for longer than this; the surfaces then turn up during the race)
      await Promise.race([REAL.ready(), new Promise((r) => setTimeout(r, 7000))]);
      if (token === startRace.token) await buildRace(cfg, token);
    } catch (err) {
      if (token !== startRace.token) return;
      // never leave the player stuck on the loading screen
      console.error('Knee Down: could not start the race', err);
      endRace();
      UI.show(cfg.online ? 'online' : 'home');
      UI.toast('Sorry, that circuit could not be loaded. Please try again.', 4000);
    }
  };
  requestAnimationFrame(() => setTimeout(build, 30));
  setTimeout(build, 250);
}
function bootText(big, small) {
  const b = $('boot');
  b.classList.remove('gone');
  $('bootName').textContent = big;
  $('bootSub').textContent = small || '';
}

function buildTrack(cfg) {
  const def = TRACKS.find((t) => t.id === cfg.track);
  show.in = false;
  world = buildWorld(renderer, def, THEMES[def.theme], paths[def.id], {
    level: worldTier(),
    low: S.quality === 'low',
  });
  if (world.setQuality) world.setQuality(worldTier());
}

/** The race stands ready but is not run or drawn yet: its shaders are being made. */
let opening = false;
async function buildRace(cfg, token) {
  const def = TRACKS.find((t) => t.id === cfg.track);
  const path = paths[def.id];
  fx = createFx(world.scene, { quality: quality.tier });
  let list;
  if (cfg.online)
    // (whoever left while the circuit was loading does not get a bike)
    list = cfg.grid
      .filter((e) => e.bot || e.id === net.id || net.peers.has(e.id))
      .map((e) => ({ ...e, kind: e.id === net.id ? 'player' : e.bot ? 'bot' : 'remote' }));
  else list = soloGrid(cfg);
  const entries = list.map((e) => ({ ...e, bike: bikeDef(e.bike), ph: physicsFor(e) }));
  snaps.clear();
  race = new Race({
    renderer,
    camera,
    def,
    path,
    world,
    entries,
    laps: cfg.laps,
    diff: cfg.diff,
    mode: cfg.online ? 'online' : cfg.mode,
    simBots: !cfg.online || net.isHost,
    hold: !!cfg.online,
    seed: cfg.seed,
    ghost: cfg.mode === 'trial' ? ghostOf(cfg.track) : null,
    settings: S,
    quality,
    on: {
      msg: HUD.message,
      finish: onPlayerFinish,
      send: cfg.online ? (m) => net.send(m) : null,
      fx: raceFx,
    },
  });
  if (cfg.online) for (const id of room.early) dropOut(id);
  const plan = safeSpeeds(path);
  const hands = { steer: 0, gas: 0, brake: 0, low: false, digital: false };
  race.pilot = (r, w) => autopilot(r, Object.assign(w, { plan, digital: false }), hands, dbg.auto);
  // a new circuit gets a fresh look (keeping the level reached), skipping its first frames: they
  // compile shaders and upload textures, which says nothing about the GPU
  auto.skip = 45;
  auto.n = auto.good = auto.probe = auto.check = 0;
  auto.floor = 0;
  auto.ceil = autoTop();
  applyQuality();
  // Compile every shader (shadow passes included) now, behind the loading screen, with one real frame:
  // otherwise the first frame of the race compiles dozens of programs and freezes for most of a second on phones.
  // The warm-up frame draws the whole world, not only what the opening shot sees, so every shape is
  // already on the GPU when the camera swings to the grid.
  const culled = [];
  opening = true;
  try {
    race.draw(0, 1);
    draw(world.scene, camera, { order: true });
    await REAL.linked(renderer);
  } catch (e) {
    console.warn('shaders', e);
  }
  opening = false;
  if (token !== startRace.token || !race) return; // left while it was loading
  const hidden = [];
  try {
    world.scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      if (o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    drawRace(true);
  } catch (e) {
    console.warn('shader warm-up', e);
  }
  for (const o of culled) o.frustumCulled = true;
  for (const o of hidden) o.visible = false;
  HUD.open(race, path, { fresh: save.stats.races < 3, kind: input.kind, cfg });
  document.body.classList.add('racing');
  if (cfg.online) loaded();
  input.racing = true;
  clearInput();
  $('boot').classList.add('gone');
  playMusic('race');
}

/* ---------- race hooks ----------
   raceFx: whatever happens in the race (see race.js for the list). raceFrame: once per picture while a race is on
   (paused too), after everything has moved and before it is drawn. */
function raceFx(type, data) {
  audioEvent(type, data);
  if (fx) fx.event(type, data);
  padFx(type, data);
  HUD.event(type, data);
  const mine = data.r && data.r.kind === 'player';
  if (type === 'fall' && mine) {
    save.stats.falls++;
    buzz(220, S.vib);
  } else if (type === 'wall' && mine) buzz(Math.min(120, 30 + (data.hit || 0) * 6), S.vib);
  else if (type === 'bump' && ((data.a && data.a.kind === 'player') || (data.b && data.b.kind === 'player')))
    buzz(Math.min(90, 25 + (data.hit || 0) * 6), S.vib);
}
function raceFrame(dt) {
  padFrame(race);
  audioFrame(race, dt);
  if (fx) fx.update(race.paused ? 0 : dt, race);
}
/** The graphics quality changed (settings, or Auto stepping up or down). */
function raceQuality() {
  if (fx) fx.setQuality(quality.tier);
}

/* ---------- after the flag ---------- */
let shown = null;
function onPlayerFinish() {
  if (!race || resultsShown) return;
  resultsShown = true;
  const rows = race.results();
  const place = rows.findIndex((r) => r.kind === 'player') + 1;
  const p = race.player;
  const tid = race.def.id;
  const trial = race.mode === 'trial';
  const had = save.best[tid];
  const record = p.best > 0 && (!had || p.best < had);
  if (record) {
    save.best[tid] = p.best;
    if (race.bestLap) keepGhost(tid, race.bestLap);
  }
  const args = {
    place,
    laps: race.laps,
    diff: race.diff,
    passes: trial ? 0 : Math.max(0, (race.startPlace || place) - place),
    perfect: race.perfect,
    record: record && !!had,
    trial,
    clean: !p.falls && !p.pen,
  };
  const reward = raceReward(args);
  addCoins(reward.total);
  save.stats.races++;
  if (!trial) {
    if (place === 1) save.stats.wins++;
    if (place <= 3) save.stats.podiums++;
  }
  if (raceCfg.mode === 'champ') seasonPoints(rows);
  persist();
  const idx = TRACKS.findIndex((t) => t.id === tid);
  const next =
    trial || raceCfg.mode === 'champ'
      ? null
      : TRACKS.slice(idx + 1).find((t) => save.tracks.includes(t.id)) || null;
  const opts = {
    trial,
    champ: raceCfg.mode === 'champ',
    online: !!raceCfg.online,
    next,
    track: race.def,
    laps: race.laps,
    had,
    lapTimes: p.lapTimes.slice(),
    fastest: race.best.who && race.best.who.id,
  };
  shown = { order: rows.map((r) => r.id).join(), place, args, reward, opts };
  HUD.done();
  UI.showResults({ rows, reward, ...opts });
  sfx.results();
}
/* Online, the order can still change after you cross the line: racers still out there pass each other,
   and a rival's finish can arrive a moment after yours. A new order redraws the results and settles
   the coins and the numbers. */
function refreshResults() {
  if (!shown || !race) return;
  const rows = race.results();
  const order = rows.map((r) => r.id).join();
  if (order === shown.order) return UI.updateResultTimes(rows);
  shown.order = order;
  const place = rows.findIndex((r) => r.kind === 'player') + 1;
  if (place && place !== shown.place) {
    const reward = raceReward({ ...shown.args, place });
    addCoins(reward.total - shown.reward.total);
    save.stats.wins += (place === 1) - (shown.place === 1);
    save.stats.podiums += (place <= 3) - (shown.place <= 3);
    persist();
    shown.place = place;
    shown.reward = reward;
  }
  UI.reshowResults({ rows, reward: shown.reward, ...shown.opts });
}

/* ---------- the championship: five rounds, points for everyone ---------- */
const TITLE_COINS = [4000, 2000, 1200];
let lastSeason = null; // the one that has just ended, until you look away
function seasonPoints(rows) {
  const s = save.season;
  if (!s) return;
  rows.forEach((r, i) => (s.pts[r.id] = (s.pts[r.id] || 0) + (POINTS[i] || 0)));
  s.last = rows.map((r) => r.id);
  s.round++;
  if (s.round < TRACKS.length) return;
  const table = seasonTable(s);
  const place = table.findIndex((q) => q.me) + 1;
  const coins = Math.round((TITLE_COINS[place - 1] || 500) * DIFFS[s.diff].mult);
  addCoins(coins);
  if (place === 1) save.stats.titles++;
  lastSeason = { ...s, place, coins };
  save.season = null;
}
/** Everyone by points: [{ id, name, code, no, color, bike, pts, me }]. */
function seasonTable(s) {
  const me = myEntry();
  const all = [{ ...me, me: true }, ...RIDERS.slice(0, GRID - 1).map(botEntry)];
  const ids = Object.keys(s.pts);
  return all
    .filter((e) => e.me || !ids.length || ids.includes(e.id))
    .map((e) => ({ ...e, pts: s.pts[e.id] || 0 }))
    .sort((a, b) => b.pts - a.pts || (s.last || []).indexOf(a.id) - (s.last || []).indexOf(b.id));
}

function endRace() {
  startRace.token = (startRace.token || 0) + 1; // cancels a race that is still loading
  $('boot').classList.add('gone');
  document.body.classList.remove('racing');
  stopRumble();
  if (fx) {
    try {
      fx.dispose();
    } catch {}
    fx = null;
  }
  if (world && !race) {
    // the world was built but the race failed to start
    try {
      world.dispose();
    } catch {}
    world = null;
  }
  if (!race) return;
  try {
    race.destroy();
  } catch (err) {
    console.error(err);
  }
  race = null;
  world = null;
  shown = null;
  for (const t of room.lost.values()) clearTimeout(t);
  for (const k of ['lost', 'names', 'back', 'early']) room[k].clear();
  snaps.clear();
  input.racing = false;
  HUD.close();
  UI.showPause(false);
  renderer.toneMappingExposure = 1;
}

const app = {
  paths,
  startRace,
  view(id) {
    if (id) show.view = id;
    if (id && id !== 'garage') showBike(save.bike, paint(save.bike));
    if (id && id !== 'season') lastSeason = null;
    if (id && !race) playMusic('menu');
  },
  showBike,
  settingsChanged(k) {
    if (k === 'quality') {
      if (S.quality === 'auto') auto.floor = 0; // give Auto a fresh look at this device
      resize();
    }
    if (k === 'steer' || k === 'quality' || k === 'autogas' || k === 'gears') applyBodyClasses();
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
      UI.showPause(on, { camera: race.camMode, champ: raceCfg.mode === 'champ' });
    }
    if (on) {
      clearInput();
      stopRumble();
    }
    sfx.click();
  },
  /** Pauses a solo race that is running (window lost focus, app switch, controller unplugged). */
  autoPause() {
    if (!race || !raceCfg || raceCfg.online || race.paused || resultsShown || dbg.noAutoPause) return;
    if (race.state !== 'race' && race.state !== 'count') return;
    app.togglePause();
  },
  restart() {
    if (!raceCfg || raceCfg.online) return;
    // (a championship round counts once: the points are in, so there is no second go)
    if (raceCfg.mode === 'champ' && resultsShown) return;
    sfx.click();
    startRace({ ...raceCfg, seed: undefined });
  },
  quit() {
    sfx.back();
    const cfg = raceCfg || {};
    if (cfg.online) net.send({ t: 'out' });
    endRace();
    if (cfg.online) {
      room.state = 'lobby';
      if (net.isHost) net.send({ t: 'room', o: room.opts, state: room.state });
      UI.show('online');
    } else UI.show(cfg.mode === 'champ' ? 'season' : 'home');
  },
  nextTrack() {
    const idx = TRACKS.findIndex((t) => t.id === raceCfg.track);
    const next = TRACKS.slice(idx + 1).find((t) => save.tracks.includes(t.id));
    if (!next) return;
    save.race.track = next.id;
    persist();
    startRace({ ...raceCfg, track: next.id, seed: undefined });
  },
  cycleCamera() {
    if (!race) return S.camera;
    S.camera = race.cycleCamera();
    persist();
    return S.camera;
  },
  season: {
    /** What the championship screen shows: the one under way, the one just ended, or none. */
    get() {
      const s = save.season || lastSeason;
      return s ? { ...s, over: !save.season, table: seasonTable(s) } : null;
    },
    begin(diff, laps) {
      save.season = { round: 0, diff, laps, pts: {}, last: [] };
      lastSeason = null;
      persist();
    },
    drop() {
      save.season = lastSeason = null;
      persist();
    },
    race() {
      const s = save.season;
      if (s) startRace({ track: TRACKS[s.round].id, laps: s.laps, diff: s.diff, mode: 'champ' });
    },
  },
  online: null,
};

/* ---------- online rooms ---------- */
const MAX_FRIENDS = 8;
// Start handshake: everyone loads the circuit, tells the host "ready", and the host says "go" so all
// starts run together (a slow phone would otherwise start late and be behind on every screen).
function loaded() {
  if (net.isHost) {
    room.ready.add(net.id);
    clearTimeout(room.goTimer);
    room.goTimer = setTimeout(goAll, 15000); // never wait forever for a stuck phone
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
// the other riders (and the host's computer riders) are played back smoothly from their state packets
const snaps = new SnapBuffer();
function pumpNet() {
  if (!raceCfg || !raceCfg.online) return;
  const now = performance.now() / 1000;
  for (const r of race.racers) {
    if (r.kind === 'player' || (r.kind === 'bot' && race.simBots)) continue;
    const n = snaps.sample(r.id, now);
    if (n) race.applyNet(r.id, n);
  }
}
const room = {
  code: '',
  players: new Map(),
  opts: { track: TRACKS[0].id, laps: 3, bots: true, diff: 'normal' },
  state: 'lobby',
  err: '',
  ready: new Set(), // who has loaded the circuit (host only)
  go: false, // the host said go before this phone finished loading
  goTimer: 0,
  names: new Map(), // who came back under a new id after losing the connection -> the id they race under
  back: new Map(), // the id they race under -> the new one, said before the room noticed the old one was gone
  early: new Set(), // who gave up while this device was still loading the circuit
  lost: new Map(), // racing id -> timer: gone quiet, may be back in a moment
};
const racingAs = (id) => (id === net.id && race && race.player ? race.player.id : room.names.get(id) || id);
const friendsIn = () => race.racers.filter((r) => r.kind === 'remote' && !r.gone && !room.lost.has(r.id));
/** Who rides for the computer: the host, or when they are not in this race the first of those who are. */
function driver() {
  const ids = [race.player.id, ...friendsIn().map((r) => r.id)].sort();
  const host = racingAs(net.host);
  return ids.includes(host) ? host : ids[0];
}
/** After anyone comes or goes: riders without a connection leave the race unless they are back within seconds. */
function sortOut() {
  if (!race || !race.player || !raceCfg || !raceCfg.online) return;
  const here = new Set([...net.peers.keys()].map(racingAs));
  for (const r of race.racers) {
    if (r.kind !== 'remote' || r.gone) continue;
    if (here.has(r.id)) {
      clearTimeout(room.lost.get(r.id));
      room.lost.delete(r.id);
    } else if (!room.lost.has(r.id)) {
      const [of, id] = [race, r.id];
      r.ghost = 8; // nobody runs into the empty bike
      room.lost.set(
        id,
        setTimeout(() => (room.lost.delete(id), race === of && dropOut(id)), 8000),
      );
    }
  }
  race.simBots = driver() === race.player.id;
}
function dropOut(id) {
  clearTimeout(room.lost.get(id));
  room.lost.delete(id);
  snaps.drop(id);
  if (!race || !raceCfg || !raceCfg.online) return;
  race.removeRacer(id);
  sortOut();
}
/** A friend is back under a new id: the same bike carries on. */
function cameBack(from, was) {
  if (!race || !race.racers.some((r) => r.id === was && r.kind === 'remote' && !r.gone)) return;
  if ([...net.peers.keys()].some((id) => id !== from && racingAs(id) === was))
    return void room.back.set(was, from);
  room.back.delete(was);
  room.names.set(from, was);
  sortOut();
}
/** What a friend's device says about its rider, made safe: it ends up in everyone's race. */
function friend(id, m = {}) {
  const def = BIKES.find((b) => b.id === m.bike) || BIKES[0];
  const lv = {};
  for (const k of Object.keys(def.stats)) lv[k] = clamp(Math.floor(+(m.lv || {})[k]) || 0, 0, 5);
  const name = net.peers.get(id) || 'Rider';
  return {
    id,
    name,
    code: codeOf(name) === 'YOU' ? 'P' + String(id).slice(-2).toUpperCase() : codeOf(name),
    no: clamp(Math.floor(+m.no) || 1, 1, 99),
    bike: def.id,
    color: PAINTS.includes(m.color) || m.color === def.color ? m.color : def.color,
    lv,
    tyre: TYRES.some((t) => t.id === m.tyre) ? m.tyre : 'medium',
    pace: 1,
  };
}
const cleanEntry = (e) => {
  const bot = !!e.bot;
  const r = bot && RIDERS.find((q) => q.code === e.id);
  if (r) return { ...botEntry(r), tyre: TYRES.some((t) => t.id === e.tyre) ? e.tyre : 'medium' };
  if (bot) return null;
  if (e.id === net.id) return { ...myEntry(), id: net.id };
  return friend(e.id, e);
};
const net = new Net({
  welcome() {
    room.err = '';
    room.players.clear();
    sayHi();
    sortOut(); // (back after a lost connection, in the middle of a race)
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
      const was = racingAs(m.id);
      room.names.delete(m.id);
      if (room.back.has(was)) cameBack(room.back.get(was), was);
      sortOut();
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
      room.players.set(from, friend(from, m));
      if (typeof m.was === 'string' && m.was !== from) cameBack(from, m.was);
      renderRoom();
    } else if (m.t === 'out') {
      // stopped racing, still in the room
      if (race && race.held && from === net.host) race.release();
      if (race) dropOut(racingAs(from));
      else room.early.add(from);
    } else if (m.t === 'room' && from === net.host) {
      setRoom(m.o);
      room.state = m.state === 'race' ? 'race' : 'lobby';
      renderRoom();
    } else if (m.t === 'ready' && net.isHost) {
      room.ready.add(from);
      checkReady();
    } else if (m.t === 'go' && from === net.host) {
      room.go = true;
      if (race && raceCfg && raceCfg.online) race.release();
    } else if (m.t === 'start' && from === net.host && Array.isArray(m.grid)) {
      room.state = 'race';
      room.go = false;
      setRoom(m);
      const grid = m.grid.slice(0, GRID).map(cleanEntry).filter(Boolean);
      if (!grid.some((e) => e.id === net.id)) return;
      startRace({
        online: true,
        track: room.opts.track,
        laps: room.opts.laps,
        diff: room.opts.diff,
        seed: Math.floor(+m.seed) || 1,
        grid,
      });
    } else if (m.t === 's' && race) snaps.push(racingAs(from), m, performance.now() / 1000);
    else if (m.t === 'b' && race && race.player && racingAs(from) === driver() && Array.isArray(m.l)) {
      const now = performance.now() / 1000;
      for (const [id, d, x, v, l, fin, h, c] of m.l) snaps.push(id, { d, x, v, l, fin, h, c, tm: m.tm }, now);
    }
    if (race && raceCfg && raceCfg.online && resultsShown) refreshResults();
  },
  status(s, why) {
    if (s === 'closed') {
      room.err =
        why ||
        `Could not reach the room. It may be full (${MAX_FRIENDS} riders), or your connection dropped.`;
      room.code = '';
      if ((race || world) && raceCfg && raceCfg.online) {
        endRace();
        UI.show('online');
      }
      renderRoom();
    }
  },
});
function setRoom(o = {}) {
  const r = room.opts;
  if (TRACKS.some((t) => t.id === o.track)) r.track = o.track;
  if (Number.isInteger(o.laps) && o.laps >= 1 && o.laps <= 20) r.laps = o.laps;
  if (typeof o.bots === 'boolean') r.bots = o.bots;
  if (DIFFS[o.diff]) r.diff = o.diff;
}
const hiPacket = () => ({
  t: 'hi',
  bike: save.bike,
  color: paint(save.bike),
  lv: levels(save.bike),
  no: save.no,
  tyre: save.race.tyre,
  was: race && raceCfg.online && race.player ? race.player.id : undefined,
});
function sayHi(to) {
  net.send(hiPacket(), to);
}
const everyone = () => [net.id, ...net.peers.keys()].filter((id, i, a) => id && a.indexOf(id) === i);
function roomView() {
  return {
    connected: !!net.id && !!room.code,
    code: room.code,
    host: net.isHost,
    players: everyone().map((id) => {
      const p = id === net.id ? myEntry() : room.players.get(id) || friend(id);
      return {
        id,
        name: p.name,
        color: p.color,
        no: p.no,
        bike: bikeDef(p.bike).name,
        me: id === net.id,
        host: id === net.host,
      };
    }),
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
    net.send({ t: 'out' });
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
    const seed = 1 + (Date.now() % 99991);
    const rnd = mulberry(seed);
    const humans = everyone().map((id) =>
      id === net.id ? { ...myEntry(), id } : { ...friend(id, room.players.get(id)), id },
    );
    humans.sort(() => rnd() - 0.5);
    // the computer's riders line up in front, slowest last, so friends start side by side and have someone to chase
    const n = room.opts.bots ? Math.max(0, Math.min(fieldSize(), GRID) - humans.length) : 0;
    const bots = RIDERS.slice(0, n).map((r) => ({ ...botEntry(r), tyre: TYRES[Math.floor(rnd() * 3)].id }));
    const grid = [...bots, ...humans].map(({ kind, ...e }) => e);
    room.state = 'race';
    room.ready = new Set();
    room.go = false;
    const { track, laps, diff } = room.opts;
    net.send({ t: 'start', track, laps, diff, seed, grid });
    startRace({ online: true, track, laps, diff, seed, grid });
  },
};
function connect() {
  const nm = cleanName($('onName').value) || save.name || 'Rider';
  save.name = nm;
  persist();
  $('onName').value = nm;
  room.err = '';
  net.connect(room.code, nm);
}

/* ---------- body classes for touch layouts ---------- */
function applyBodyClasses() {
  const b = document.body;
  b.classList.toggle('touchui', input.kind === 'touch');
  b.classList.toggle('padui', input.kind === 'pad');
  b.classList.toggle('autogas', S.autogas !== false);
  b.classList.toggle('manual', S.gears === 'manual');
  for (const m of ['buttons', 'tilt', 'halves']) b.classList.toggle(`steer-${m}`, S.steer === m);
}
input.onKind = applyBodyClasses;
input.onPause = () => {
  // Esc / Start in settings opened from the pause menu goes back to it, not to the race behind it
  if (race && UI.screen() === 'settings') $('setBack').click();
  else if (race) app.togglePause();
  else if (UI.screen() && UI.screen() !== 'home') UI.show('home');
};
const CAMS = { chase: 'Chase', far: 'Far', helmet: 'Helmet' };
input.onCamera = () => {
  if (!race) return;
  S.camera = race.cycleCamera();
  persist();
  HUD.message(`${CAMS[S.camera]} camera`, 'info');
};
input.onPadLost = () => {
  if (race && input.kind === 'pad') app.autoPause();
};

/* ---------- GPU context lost (driver reset, too many tabs, phone memory pressure) ---------- */
const gpu = { lost: false, timer: 0 };
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); // lets the browser give the context back
  gpu.lost = true;
  app.autoPause();
  const boot = $('boot');
  boot.classList.remove('gone');
  boot.querySelector('p').textContent = 'Graphics are restarting…';
  clearTimeout(gpu.timer);
  gpu.timer = setTimeout(() => {
    if (!gpu.lost) return;
    boot.querySelector('p').textContent = 'Graphics stopped. Tap to reload.';
    boot.onclick = () => location.reload();
  }, 5000);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  // three.js uploads geometry and textures again by itself; maps that were rendered on the GPU
  // (reflections) are gone and are made again
  gpu.lost = false;
  clearTimeout(gpu.timer);
  const boot = $('boot');
  boot.onclick = null;
  boot.classList.add('gone');
  show.garage.light(renderer);
  if (world) {
    if (world.rebuildEnv) world.rebuildEnv(renderer);
    else if (world.scene.environment) {
      freeEnv(world.scene.environment);
      world.scene.environment = null; // better no reflections than black ones
    }
  }
  renderer.shadowMap.needsUpdate = true;
  applyQuality();
});

/* ---------- the main loop ----------
   The race itself runs in fixed steps of 1/60 s, as many as real time asks for (see Race.frame), at most 0.25 s
   worth per picture: after a tab switch or a hitch it carries on from where it was instead of fast-forwarding. */
const MAX_BACKLOG = 0.25;
let last = performance.now();
let fps = 60;
let T = 0;
let errors = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!dbg.hold) tick(now);
}
/** One picture: input, network, the race, drawing and the numbers. now: ms (rAF time).
 *  bg: a timer tick while the page gets no frames (online host only): no drawing, and my bike brakes. */
function tick(now, bg = false) {
  const raw = Math.max(0, now - last);
  last = now;
  const dt = Math.min(MAX_BACKLOG, raw / 1000);
  T += Math.min(0.1, dt);
  if (raw > 0 && raw < 250) fps = fps * 0.95 + (1000 / raw) * 0.05;
  try {
    const inp = read(dt);
    if (bg) {
      inp.steer = inp.gas = 0;
      inp.brake = 1;
    }
    if (opening && race) {
      // (behind the loading screen)
    } else if (race) {
      race.autopilot = dbg.auto ? race.pilot : null;
      race.rush = dbg.speed;
      pumpNet();
      race.frame(dt * dbg.speed, dbg.auto && race.state === 'intro' ? IDLE : inp);
      raceFrame(dt);
      if (!gpu.lost && !bg) drawRace();
      HUD.frame(race, Math.min(0.1, dt), fps);
      if (resultsShown && raceCfg.online) refreshResults();
      if (!race.paused && race.state !== 'intro' && !resultsShown && dbg.speed === 1) autoQuality(raw);
    } else {
      if (!gpu.lost && !world) renderShowroom(Math.min(0.1, dt), T);
      UI.tickSettings();
    }
    errors = 0;
  } catch (err) {
    // one bad frame is logged; a race that keeps failing is ended instead of freezing the game
    if (errors++ === 0) console.error('Knee Down: frame error', err);
    if (errors > 30 && race) {
      errors = 0;
      endRace();
      UI.show('home');
      UI.toast('Something went wrong in that race. Sorry! Please try again.', 4000);
    }
  }
}
const IDLE = { steer: 0, gas: 0, brake: 0, low: false, up: false, down: false, digital: true };
// Browsers stop animation frames in background tabs. In an online race the host rides for the computer's
// riders on everyone's screen, so while its frames are stopped it keeps the race going on a timer.
setInterval(() => {
  if (!race || opening || !raceCfg || !raceCfg.online || !race.simBots) return;
  const now = performance.now();
  if (now - last < 300) return; // frames are running
  // timers in a background tab may only fire once a second: catch up in steps the loop accepts
  for (let t = Math.min(now, last + 2000), n = 0; last < t && n < 12; n++)
    tick(Math.min(t, last + MAX_BACKLOG * 1000 - 1), true);
  last = now;
}, 100);

/* ---------- start ---------- */
// the lettering on the bikes is drawn with a web font: wait a moment for it, but not for ever
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function fonts() {
  const css = $('fontCss');
  for (let i = 0; i < 40 && css && css.media !== 'all'; i++) await wait(50);
  await Promise.all(
    [
      '900 20px "Exo 2"',
      'italic 900 20px "Exo 2"',
      'italic 800 20px "Exo 2"',
      '800 20px "Exo 2"',
      '700 20px "Exo 2"',
    ].map((f) => document.fonts.load(f)),
  );
}
UI.initUI(app);
HUD.init(app);
bindTouch();
initTilt();
applyBodyClasses();
setVolumes(S.sound, S.music);
addEventListener('resize', resize);
// a phone call, an app switch or clicking into another window pauses a solo race
document.addEventListener('visibilitychange', () => {
  if (document.hidden) app.autoPause();
});
addEventListener('blur', () => app.autoPause());
resize();
addEventListener('pointerdown', () => unlockAudio(), { capture: true });
addEventListener('keydown', () => unlockAudio(), { capture: true });
await Promise.race([fonts().catch(() => {}), wait(2500)]);
if (params.get('room')) {
  // an invite link (or a reload while in a room) goes straight into that room
  UI.show('online');
  $('onCode').value = cleanCode(params.get('room'));
  app.online.join($('onCode').value);
} else UI.show('home');
last = performance.now();
requestAnimationFrame(frame);
// the garage is drawn once behind the loading screen, so the first thing you see is not a freeze
requestAnimationFrame(() => setTimeout(() => !race && $('boot').classList.add('gone'), 60));
setTimeout(() => !race && !world && $('boot').classList.add('gone'), 3000);

if (DEBUG)
  window.KD = {
    get race() {
      return race;
    },
    get fx() {
      return fx;
    },
    get world() {
      return world;
    },
    get post() {
      return post;
    },
    save,
    S,
    net,
    room,
    input,
    dbg,
    app,
    startRace,
    paths,
    renderer,
    auto,
    quality,
    snaps,
    setAutoLevel,
    look,
    show,
    camera,
    draw,
    drawRace,
    tick, // KD.tick(performance.now()) runs one picture by hand (for tests while the tab gets no frames)
    audioDebug,
  };
