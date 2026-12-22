// Jet Rush: start-up, the renderer, the garage showroom, races (solo and online) and the main loop.
import { JETS, TRACKS, THEMES, BOT_NAMES, PAINTS, HOVER, jetStats, jetPhysics, raceReward } from './data.js';
import { buildPath } from './track.js';
import { buildWorld, freeEnv, startWorld } from './world.js';
import { makePost } from './post.js';
import { makeJet, HULL_ALPHA } from './jets.js';
import { makeHangar } from './hangar.js';
import { Race } from './race.js';
import { Net, SnapBuffer } from './net.js';
import { save, persist, S, jetDef, jetLevels, jetPaint, addCoins } from './store.js';
import { input, read, bindTouch, initTilt, clearInput, padFx, padFrame, stopRumble } from './input.js';
import { unlockAudio, setVolumes, playMusic, sfx, audioEvent, audioFrame, buzz } from './audio.js';
import { createFx } from './fx.js';
import { setAniso } from './tex.js';
import { cleanName, cleanCode, newCode, mulberry, standings, clamp } from './logic.js';
import * as UI from './ui.js';

const $ = (id) => document.getElementById(id);
const MOBILE = matchMedia('(pointer:coarse)').matches;
const params = new URLSearchParams(location.search);
const DEBUG = /^(localhost|127\.0\.0\.1|.*\.localhost)$/.test(location.hostname) && params.has('debug');
// test switches (localhost ?debug): speed = sim speed, auto = autopilot, noAutoPause = ignore blur
const dbg = { speed: 1, auto: false, noAutoPause: false };
THREE.ColorManagement.legacyMode = false;

/* ---------- renderer ---------- */
// on computers the picture goes through post.js, which smooths edges itself; phones and Low draw straight to
// the screen without antialiasing (cost)
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
// the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
startWorld({
  aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  msaa: !MOBILE && S.quality !== 'low' && renderer.capabilities.isWebGL2,
});
const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 6500);
let post = null;
const usePost = () => !MOBILE && S.quality !== 'low';
/** Draws a scene, with the finishing touches where the device can afford them (see post.js for o). */
function draw(scene, cam, o = {}) {
  if (usePost()) {
    if (!post) post = makePost(renderer) || { render: null };
    HULL_ALPHA.value = 0;
    if (post.render) return post.render(scene, cam, o);
  }
  HULL_ALPHA.value = 1;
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
  renderer.shadowMap.autoUpdate = true; // a jet's shadow is its main grounding cue: never let it stutter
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

/* ---------- track paths (cheap, made once) ---------- */
const paths = {};
for (const t of TRACKS) paths[t.id] = buildPath(t);

/* ---------- the hangar behind the menus ---------- */
const show = {
  cam: new THREE.PerspectiveCamera(40, 1, 0.1, 1200),
  jet: null,
  key: '',
  view: 'home',
  hangar: makeHangar(renderer, { low: S.quality === 'low' }),
  in: false, // whether the light in there is the hangar's (a race changes it)
};
show.scene = show.hangar.scene;
function showroomJet(id, color) {
  const k = id + color;
  if (show.key === k) return;
  show.key = k;
  if (show.jet) {
    show.scene.remove(show.jet.group);
    show.jet.dispose();
  }
  show.jet = makeJet(jetDef(id), color, { show: true, quality: S.quality === 'low' ? 'low' : 'high' });
  show.jet.group.position.y = HOVER + 0.3;
  show.jet.group.rotation.y = show.rot || 0.6;
  show.scene.add(show.jet.group);
}
/** One picture of the race. tiny: a warm-up frame nobody sees. */
const look = { flow: { dir: new THREE.Vector3(), k: 0 }, was: new THREE.Vector3(), t: 0, heat: [] };
function drawRace(tiny = false) {
  const dt = Math.max(1 / 240, T - look.t);
  look.t = T;
  // where the camera is heading, and how fast
  const v = look.flow.dir.copy(camera.position).sub(look.was);
  look.was.copy(camera.position);
  const speed = v.length() / dt;
  look.flow.k =
    S.blur === false || speed > 260 || race.paused ? 0 : Math.min(0.1, Math.max(0, speed - 18) * 0.00072);
  v.normalize();
  renderer.toneMappingExposure = world.exposure * world.eyes;
  draw(world.scene, camera, {
    tiny,
    time: T,
    sun: world.shafts,
    flow: look.flow,
    heat: race.heat ? race.heat(camera) : [],
    grade: world.grade,
  });
}
function renderShowroom(dt, t) {
  if (!show.in) show.hangar.enter();
  show.in = true;
  REAL.tick(dt);
  if (!show.jet) showroomJet(save.jet, jetPaint(save.jet));
  const g = show.jet.group;
  show.rot = (show.rot || 0.6) + dt * 0.35;
  g.rotation.y = show.rot;
  g.position.y = HOVER + 0.3 + Math.sin(t * 1.6) * 0.12;
  show.jet.update({ hv: g.position.y, tilt: Math.sin(t * 0.9) * 0.06, v01: 0.15, boost: false, t });
  // frame the jet next to the menu (no allocations per frame)
  const wide = innerWidth > innerHeight * 1.1,
    target = show.target || (show.target = new THREE.Vector3());
  // garage on narrow or near-square screens: pull back so the whole jet fits beside / above the stats
  // card (19 m crops it there); 16:9 and wider stay as they were
  const zWant =
    show.view === 'garage' ? 19 * Math.max(1, (wide ? 1.6 : 0.9) / show.cam.aspect) ** 0.8 : wide ? 17 : 19;
  show.z = show.z ? show.z + (zWant - show.z) * (1 - Math.exp(-dt * 4)) : zWant;
  if (show.view === 'garage') wide ? target.set(3.6, 1.2, 0) : target.set(0, -1.6, 0);
  else if (show.view === 'home')
    wide ? target.set(-3.6 * Math.max(1, (camera.aspect / 1.33) ** 0.9), 1.1, 0) : target.set(0, -3.4, 0);
  else target.set(0, 1.2, 0);
  if (!show.look) show.look = target.clone();
  else show.look.lerp(target, 1 - Math.exp(-dt * 4));
  show.cam.position.set(show.look.x * 0.4 + 3, 3.6, show.z);
  show.cam.lookAt(show.look);
  renderer.toneMappingExposure = 0.92;
  draw(show.scene, show.cam, { time: t, sun: show.hangar.shafts, grade: show.hangar.grade });
}

/* ---------- races ---------- */
let race = null,
  raceCfg = null,
  world = null,
  fx = null, // particle effects for the current race (fx.js)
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
      console.error('Jet Rush: could not start the race', err);
      endRace();
      UI.show(cfg.online ? 'online' : 'home');
      UI.toast('Sorry, that track could not be loaded. Please try again.', 4000);
    }
  };
  requestAnimationFrame(() => setTimeout(build, 30));
  setTimeout(build, 250);
}

function buildTrack(cfg) {
  const def = TRACKS.find((t) => t.id === cfg.track),
    theme = THEMES[def.theme],
    path = paths[def.id];
  show.in = false;
  world = buildWorld(renderer, def, theme, path, {
    level: worldTier(),
    low: S.quality === 'low',
  });
  if (world.setQuality) world.setQuality(worldTier());
}

/** The race stands ready but is not run or drawn yet: its shaders are being made. */
let opening = false;
async function buildRace(cfg, token) {
  const def = TRACKS.find((t) => t.id === cfg.track),
    theme = THEMES[def.theme],
    path = paths[def.id];
  fx = createFx(world.scene, { quality: quality.tier });
  renderer.toneMappingExposure = theme.exposure || 1;
  let list;
  if (cfg.online)
    // (whoever left while the track was loading does not get a jet)
    list = cfg.grid
      .filter((e) => e.bot || e.id === net.id || net.peers.has(e.id))
      .map((e) => ({ ...e, kind: e.id === net.id ? 'player' : e.bot ? 'bot' : 'remote' }));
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
  snaps.clear();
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
    quality,
    // audio.js and fx.js handle the race events: race.js keeps only its engine fallback (paused fade)
    ownSfx: false,
    ownFx: false,
    on: {
      msg: UI.hudMsg,
      flash: UI.flash,
      finish: onPlayerFinish,
      send: cfg.online ? (m) => net.send(m) : null,
      fx: raceFx,
    },
  });
  loop.reset();
  // a new track gets a fresh look (keeping the level reached), skipping its first frames: they
  // compile shaders and upload textures, which says nothing about the GPU
  auto.skip = 45;
  auto.n = auto.good = auto.probe = auto.check = 0;
  auto.floor = 0;
  auto.ceil = autoTop();
  applyQuality();
  // Compile every shader (shadow passes included) now, behind the loading screen, with one real frame:
  // otherwise the first frame of the race compiles ~30 programs and freezes for most of a second on phones.
  // The warm-up frame draws the whole world, not only what the opening shot sees, so every shape is
  // already on the GPU when the camera swings to the grid (else ~20 uploads land in the countdown).
  const culled = [];
  opening = true;
  try {
    race.render(0);
    draw(world.scene, camera, { order: true });
    await REAL.linked(renderer);
  } catch (e) {
    console.warn('shaders', e);
  }
  opening = false;
  if (token !== startRace.token || !race) return; // left while it was loading
  try {
    world.scene.traverse((o) => {
      if (o.frustumCulled && (o.isMesh || o.isPoints || o.isLine)) {
        culled.push(o);
        o.frustumCulled = false;
      }
    });
    drawRace(true);
  } catch (e) {
    console.warn('shader warm-up', e);
  }
  for (const o of culled) o.frustumCulled = true;
  UI.hudShow(true, path);
  if (cfg.online) loaded();
  input.racing = true;
  clearInput();
  $('boot').classList.add('gone');
  playMusic('race');
}

/* ---------- race hooks ----------
   raceFx: every race event (race.js calls on.fx(type, data); see the list there: boost, pad, wall,
   bump, takeoff, land, lap, finish, countdown, overtake). raceFrame: once per rendered frame while a
   race is on (paused too: check race.paused), after physics, before drawing; dt = real frame time (s).
   Jets and the camera are already at their interpolated, drawn transforms there, so effects that read
   jet.group / ship.matrixWorld line up with what is on screen (r.pos is the last physics step, up to
   one step ahead). Sound and visual effects hook in here; controller rumble already does. */
function raceFx(type, data) {
  audioEvent(type, data);
  if (fx) fx.event(type, data);
  padFx(type, data);
  // phones: race.js already buzzes on wall hits and bumps; a hard landing gets one too
  if (type === 'land' && data.r && data.r.kind === 'player' && (data.hit > 6 || data.air > 0.8))
    buzz(Math.min(90, 25 + data.hit * 4 + data.air * 20), S.vib);
}
function raceFrame(dt) {
  padFrame(race);
  audioFrame(race, dt);
  if (fx) fx.update(race.paused ? 0 : dt, race);
}
/** The graphics quality changed (settings, or Auto stepping up or down): quality.fx is the new
    effects density 0..1 and quality.tier the same as 'low' | 'medium' | 'high'. */
function raceQuality() {
  if (fx) fx.setQuality(quality.tier);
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
  const args = {
    place,
    laps: race.laps,
    diff: race.diff,
    pickups: race.pickups,
    perfect: race.perfect,
    record: record && hadRecord,
    trial: race.mode === 'trial',
  };
  const reward = raceReward(args);
  addCoins(reward.total);
  save.stats.races++;
  if (race.mode !== 'trial') {
    if (place === 1) save.stats.wins++;
    if (place <= 3) save.stats.podiums++;
  }
  persist();
  const idx = TRACKS.findIndex((t) => t.id === tid);
  const next = TRACKS.slice(idx + 1).find((t) => save.tracks.includes(t.id)) || null;
  const opts = { trial: race.mode === 'trial', online: !!raceCfg.online, next };
  shown = { order: rows.map((r) => r.id).join(), place, args, reward, opts };
  UI.showResults({ rows, reward, ...opts });
  sfx.buy();
}
/* Online, the order can still change after you cross the line: racers still out there pass each other,
   and a rival's finish can arrive a moment after yours. The table used to keep its first order of names
   while the times re-sorted under them (every row wrong), and your place, title and coins stayed those
   of the first order. Now a new order redraws the results and settles the coins and stats. */
let shown = null;
function refreshResults() {
  if (!shown || !race) return;
  const rows = race.results(),
    order = rows.map((r) => r.id).join();
  if (order === shown.order) return UI.updateResultTimes(rows);
  shown.order = order;
  const place = rows.findIndex((r) => r.kind === 'player') + 1;
  if (place && place !== shown.place) {
    const reward = raceReward({ ...shown.args, place });
    addCoins(reward.total - shown.reward.total);
    if (!shown.opts.trial) {
      save.stats.wins += (place === 1) - (shown.place === 1);
      save.stats.podiums += (place <= 3) - (shown.place <= 3);
    }
    persist();
    shown.place = place;
    shown.reward = reward;
  }
  UI.reshowResults({ rows, reward: shown.reward, ...shown.opts });
}

function endRace() {
  startRace.token = (startRace.token || 0) + 1; // cancels a race that is still loading
  $('boot').classList.add('gone');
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
  snaps.clear();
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
    if (k === 'quality') {
      if (S.quality === 'auto') auto.floor = 0; // give Auto a fresh look at this device
      resize();
    }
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
// other players' jets (and the host's bots) are played back smoothly from their state packets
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
    snaps.drop(m.id);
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
    } else if (m.t === 's' && race) snaps.push(from, m, performance.now() / 1000);
    else if (m.t === 'b' && race && from === net.host && Array.isArray(m.l)) {
      const now = performance.now() / 1000;
      for (const [id, d, x, v, b, fin, h] of m.l) snaps.push(id, { d, x, v, b, fin, h, tm: m.tm }, now);
    }
    if (race && raceCfg && raceCfg.online && resultsShown) refreshResults();
  },
  status(s, why) {
    if (s === 'closed') {
      room.err = why || 'Could not reach the room. It may be full (6 players), or your connection dropped.';
      room.code = '';
      if ((race || world) && raceCfg && raceCfg.online) {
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
  b.classList.toggle('padui', input.kind === 'pad');
  for (const m of ['buttons', 'tilt', 'halves']) b.classList.toggle(`steer-${m}`, S.steer === m);
}
input.onKind = applyBodyClasses;
input.onPause = () => {
  // Esc / Start in settings opened from the pause menu goes back to it (it used to resume the race
  // behind the settings screen)
  if (race && UI.screen() === 'settings') $('setBack').click();
  else if (race) app.togglePause();
  else if (UI.screen() && UI.screen() !== 'home') UI.show('home');
};
input.onCamera = () => {
  if (race) {
    S.camera = race.cycleCamera();
    persist();
    UI.hudMsg(`Camera: ${S.camera}`, 'draft');
  }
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
  show.hangar.light(renderer);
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

/* ---------- start ---------- */
UI.initUI(app);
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
if (params.get('room')) {
  // an invite link (or a reload while in a room) goes straight into that room: the big "Create a room"
  // button on this screen used to catch friends, who then sat alone in a room of their own
  UI.show('online');
  $('onCode').value = cleanCode(params.get('room'));
  app.online.join($('onCode').value);
} else UI.show('home');
$('boot').classList.add('gone');

/* ---------- the main loop ----------
   Physics runs in fixed steps of 1/60 s (the same on every screen: 30, 60, 120 or 144 Hz), as many as
   real time asks for, at most 0.25 s worth per frame (after a tab switch or a hitch the race simply
   pauses for the rest instead of fast-forwarding). The jets and the camera are drawn interpolated
   between the last two steps, so motion stays smooth when frames and steps don't line up. */
const STEP = 1 / 60,
  MAX_BACKLOG = 0.25;
const loop = {
  acc: 0,
  objs: [], // [object3d, prevPos, prevQuat, curPos, curQuat]
  key: null,
  reset() {
    this.acc = 0;
    this.key = null;
  },
  /** Things that move every step: the camera and every jet. */
  track() {
    const n = race.racers.length + 1;
    if (this.key === race && this.objs.length === n) return;
    this.key = race;
    while (this.objs.length < n)
      this.objs.push([
        null,
        new THREE.Vector3(),
        new THREE.Quaternion(),
        new THREE.Vector3(),
        new THREE.Quaternion(),
      ]);
    this.objs.length = n;
    this.objs[0][0] = camera;
    race.racers.forEach((r, i) => (this.objs[i + 1][0] = r.jet.group));
    this.save(1);
    this.save(3);
  },
  fov: [66, 66], // the camera's zoom changes with speed too: blend it like the transforms
  save(at) {
    for (const o of this.objs) {
      o[at].copy(o[0].position);
      o[at + 1].copy(o[0].quaternion);
    }
    this.fov[at === 1 ? 0 : 1] = camera.fov;
  },
  /** Puts the exact last-step transforms back (before stepping again). */
  restore() {
    for (const o of this.objs) {
      o[0].position.copy(o[3]);
      o[0].quaternion.copy(o[4]);
    }
    camera.fov = this.fov[1];
  },
  blend(a) {
    for (const o of this.objs) {
      o[0].position.lerpVectors(o[1], o[3], a);
      o[0].quaternion.slerpQuaternions(o[2], o[4], a);
    }
    const f = this.fov[0] + (this.fov[1] - this.fov[0]) * a;
    if (f !== camera.fov) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  },
};
function stepRace(dt, inp) {
  if (race.paused) {
    // paused: one zero-length step keeps the camera and sounds settled
    race.step(0, inp);
    loop.reset();
    return;
  }
  loop.track();
  loop.restore();
  loop.acc += dt * (dbg.speed || 1);
  if (loop.acc > MAX_BACKLOG * Math.max(1, dbg.speed)) loop.acc = MAX_BACKLOG * Math.max(1, dbg.speed);
  const n = Math.floor(loop.acc / STEP + 1e-6);
  for (let i = 0; i < n; i++) {
    if (i === n - 1) loop.save(1);
    race.step(STEP, inp);
    loop.acc -= STEP;
    if (loop.key !== race || loop.objs.length !== race.racers.length + 1) loop.track(); // racer left
  }
  if (n) loop.save(3);
  loop.blend(clamp(loop.acc / STEP, 0, 1));
}

let last = performance.now(),
  fps = 60,
  T = 0,
  errors = 0;
function frame(now) {
  requestAnimationFrame(frame);
  tick(now);
}
/** One frame: input, network, physics steps, drawing and the HUD. now: ms (rAF time).
 *  bg: a timer tick while the page gets no frames (online host only): no drawing, and my jet brakes. */
function tick(now, bg = false) {
  const raw = Math.max(0, now - last);
  last = now;
  const dt = Math.min(MAX_BACKLOG, raw / 1000);
  T += Math.min(0.1, dt);
  if (raw > 0 && raw < 250) fps = fps * 0.95 + (1000 / raw) * 0.05;
  try {
    const inp = read(dt);
    if (bg) {
      inp.steer = 0;
      inp.boost = false;
      inp.brake = true;
    }
    if (opening && race) {
      // (behind the loading screen)
    } else if (race) {
      if (dbg.auto && race.player && !race.player.done) autopilot(inp);
      pumpNet();
      stepRace(dt, inp);
      raceFrame(dt);
      if (!gpu.lost && !bg) {
        drawRace();
      }
      UI.hud(race, Math.min(0.1, dt), fps);
      if (resultsShown && raceCfg.online) refreshResults();
      if (!race.paused && race.state !== 'intro' && !resultsShown) autoQuality(raw);
    } else {
      if (!gpu.lost && !world) renderShowroom(Math.min(0.1, dt), T);
      UI.tickSettings();
    }
    errors = 0;
  } catch (err) {
    // one bad frame is logged; a race that keeps failing is ended instead of freezing the game
    if (errors++ === 0) console.error('Jet Rush: frame error', err);
    if (errors > 30 && race) {
      errors = 0;
      endRace();
      UI.show('home');
      UI.toast('Something went wrong in that race. Sorry! Please try again.', 4000);
    }
  }
}
requestAnimationFrame(frame);
// Browsers stop animation frames in background tabs. In an online race the host runs the bots for
// everyone, so while its frames are stopped it keeps the race going on a timer.
setInterval(() => {
  if (!race || opening || !raceCfg || !raceCfg.online || !net.isHost) return;
  const now = performance.now();
  if (now - last < 300) return; // frames are running
  // timers in a background tab may only fire once a second: catch up in steps the loop accepts
  for (let t = Math.min(now, last + 2000), n = 0; last < t && n < 12; n++)
    tick(Math.min(t, last + MAX_BACKLOG * 1000 - 1), true);
  last = now;
}, 100);

// Test helper (localhost with ?debug): steer like a bot so a whole race can run by itself.
function autopilot(inp) {
  const p = race.player,
    c = race.aiInput(p, p.ph.top, 0.92);
  inp.steer = c.steer;
  inp.brake = c.brake;
  inp.boost = p.boost > 0.3 && c.throttle > 0 && Math.abs(race.path.at(p.d + 60).k) < 0.004;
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
    mk: (i, c) => makeJet(JETS[i], c, { show: true }),
    paths,
    renderer,
    standings,
    auto,
    quality,
    snaps,
    loop,
    setAutoLevel,
    raceFx,
    get fx() {
      return fx;
    },
    look,
    get world() {
      return world;
    },
    get post() {
      return post;
    },
    camera,
    draw,
    drawRace,
    tick, // JR.tick(performance.now()) runs one frame by hand (for tests while the tab gets no frames)
    autoQuality,
  };
