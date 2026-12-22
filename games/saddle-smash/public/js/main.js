// Saddle Smash: screens, the game loop, camera, HUD and the glue between the simulation and the 3D.
import './setup.js';
import { buildCourse, LAPS, TRACK_W } from './course.js';
import { C, makeRace, stepRace, standings, jumpVy } from './sim.js';
import { botInput, botStats, BOT_NAMES, rngFrom } from './bots.js';
import { Horse, COATS } from './horse.js';
import { Rider, SILKS } from './rider.js';
import './look.js';
import { buildWorld } from './world.js';
import { Particles } from './fx.js';
import { sfx, unlockAudio, setSound } from './audio.js';
import {
  initInput,
  pollInput,
  rumble as padRumble,
  getMode,
  padStyle,
  enableTilt,
  recenterTilt,
  tiltAvailable,
  clearInput,
} from './input.js';

const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STEP = 1 / 60;
const KEY = 'saddle-smash';
const COARSE = matchMedia('(pointer: coarse)').matches;
if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

// ---------- saved settings and rider
function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}
const save = {
  name: '',
  coat: 0,
  silk: 0,
  level: 1,
  sound: 1,
  vib: 1,
  tilt: 0,
  cam: 0,
  gfx: COARSE ? 0 : 1,
  best: null,
  wins: 0,
  races: 0,
};
{
  // only values the menus could have saved: a damaged save falls back to the defaults, field by field
  const j = load();
  const int = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  if (typeof j.name === 'string') save.name = j.name.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14);
  if (int(j.coat, COATS.length)) save.coat = j.coat;
  if (int(j.silk, SILKS.length)) save.silk = j.silk;
  if (int(j.level, 3)) save.level = j.level;
  for (const k of ['sound', 'vib', 'tilt', 'cam', 'gfx']) if (int(j[k], 2)) save[k] = j[k];
  if (Number.isFinite(j.best) && j.best > 0) save.best = j.best;
  for (const k of ['wins', 'races']) if (int(j[k], 1e9)) save[k] = j[k];
}
const store = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
};
setSound(!!save.sound);

// ---------- renderer and scene
const hi = save.gfx === 1;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: hi, powerPreference: 'high-performance' });
} catch (err) {
  $('loading').textContent =
    'Saddle Smash needs WebGL. Try another browser, or turn on hardware acceleration.';
  $('loading').classList.add('fail');
  throw err;
}

// the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = hi ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.15, 2600);
HUMAN.quality(hi);
// draws fewer pixels on a machine that cannot keep up
const pace = REAL.governor({ max: hi ? 2 : 1.25, min: 0.7, set: () => resize() });

const course = buildCourse();
/** How far the loading is (0..1); lets the page draw itself before the work goes on. */
const step = (k) => (($('ldBar').style.transform = `scaleX(${k})`), REAL.breathe());
const world = await buildWorld(scene, course, renderer, camera, step);
const ground = course.ground;
const fx = new Particles(scene, ground);

let mount = null; // the horse in the menu
let area = null; // the part of the screen the menu leaves free: [middle x, middle y, width, height]

function resize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(pace.ratio);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fx.setScale(h * renderer.getPixelRatio());
  area = null;
}
addEventListener('resize', resize);
resize();

// ---------- state
let state = 'menu'; // menu | play | paused | results
let debugAuto = false; // local testing only: a bot rides for you
let autoUsed = false; // the bot rode for you at some point in this race: it doesn't count for records
let debugCam = null; // local testing only: move the camera yourself
let debugSpeed = 1; // local testing only: fast-forward
let race = null,
  actors = [],
  me = null,
  rng = rngFrom(1);
let acc = 0,
  simT = 0,
  lastCount = 99,
  resultsAt = 0,
  playerIn = { jump: false, poke: false, kick: false, duck: false };
const cam = {
  pos: V(0, 10, -20),
  look: V(),
  yaw: 0,
  y: 0, // the chase camera's height follows the horse more softly than its position, so jumps don't jolt
  shake: 0,
  fov: 62,
  target: 0,
  switchT: 0,
  orbit: 0,
};

// every rumble and buzz respects the vibration setting
const rumble = (...a) => save.vib && padRumble(...a);
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const suffix = (n) => ordinal(n).slice(String(n).length);
const fmt = (t) => {
  const m = Math.floor(t / 60),
    s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
};
const css = (n) => '#' + n.toString(16).padStart(6, '0');
/** A jacket in a stable's colours, as it is drawn on a race card. */
function silkIcon(i) {
  const { a, b, cut } = SILKS[i];
  const [A, B] = [css(a), css(b)];
  const body = 'M11 6 L16 8 L21 6 L23 10 L22 28 H10 L9 10 Z';
  const bar = (d, w = 3) => `<path d="${d}" stroke="${B}" stroke-width="${w}" fill="none"/>`;
  const dots = (r) =>
    [13, 19]
      .map((y) => [12.5, 19.5].map((x) => r(x, y)))
      .flat(2)
      .join('') +
    r(16, 16) +
    r(16, 22.5) +
    r(12.5, 25.5) +
    r(19.5, 25.5);
  const deco = {
    hoops: () => bar('M8 13H24M8 19H24M8 25H24', 2.8),
    sash: () => bar('M9 8L24 27', 4.4),
    cross: () => bar('M9 9L24 27M23 9L8 27', 3.2),
    chevrons: () => bar('M8 16L16 11L24 16M8 22L16 17L24 22M8 28L16 23L24 28', 2.4),
    halved: () => `<rect x="8" y="17" width="16" height="12" fill="${B}"/>`,
    belt: () => bar('M8 19H24', 5),
    spots: () => dots((x, y) => `<circle cx="${x}" cy="${y}" r="1.5" fill="${B}"/>`),
    diamonds: () => dots((x, y) => `<path d="M${x} ${y - 2.2}l1.6 2.2l-1.6 2.2l-1.6-2.2z" fill="${B}"/>`),
  }[cut]();
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><clipPath id="sk${i}"><path d="${body}"/></clipPath><path d="M11 6L3.5 19L7.5 21.5L11.5 14ZM21 6L28.5 19L24.5 21.5L20.5 14Z" fill="${B}" stroke="#0006" stroke-width=".6"/><path d="${body}" fill="${A}"/><g clip-path="url(#sk${i})">${deco}</g><path d="${body}" fill="none" stroke="#0006" stroke-width=".6"/></svg>`;
}
/** A horse's head in its colours. */
const coatIcon = (c) =>
  `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12.5 3.2L15 7C19 8 20.500 11 22.500 14.500L27.500 22C28.300 23.500 27.500 25.800 25.500 26C23.500 26.300 22 25.200 20.800 23.700C18.500 22.500 16.800 21.800 15.500 20.500C15.800 23.500 17 26 18.500 30H4C4.500 20 5.500 11 11.300 7.200Z" fill="${css(c.body)}" stroke="#0007" stroke-width=".7"/><path d="M12.500 3.200L12 7C7 10 5.500 19 4 30H1.800C2.500 18 4 9.500 10.800 6Z" fill="${css(c.mane)}" stroke="#0007" stroke-width=".5"/><circle cx="17.700" cy="13.200" r="1.150" fill="#0b0806"/><circle cx="25.700" cy="23.200" r=".75" fill="#0009"/></svg>`;
const silkCss = (i) => '#' + SILKS[i].a.toString(16).padStart(6, '0');
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

// ---------- actors (a horse and rider in 3D for each rider in the race)
function clearActors() {
  for (const a of actors) {
    a.horse.dispose();
    a.rider.dispose();
    a.tag.remove();
  }
  actors = [];
}

function spawn(withPlayer) {
  clearActors();
  rng = rngFrom((Math.random() * 1e9) | 0);
  const names = BOT_NAMES.slice().sort(() => rng() - 0.5);
  const silks = [0, 1, 2, 3, 4, 5, 6, 7]
    .filter((s) => !withPlayer || s !== save.silk)
    .sort(() => rng() - 0.5);
  const coats = [0, 1, 2, 3, 4, 5].sort(() => rng() - 0.5);
  const youAt = 4; // second row, in the middle
  const entrants = [];
  for (let k = 0; k < 6; k++) {
    if (withPlayer && k === youAt) {
      entrants.push({ name: save.name || 'You', human: true, coat: save.coat, silk: save.silk, skin: 0 });
      continue;
    }
    const st = botStats(withPlayer ? save.level : 1, rng);
    entrants.push({ name: names.pop(), coat: coats[k % 6], silk: silks.pop(), skin: (k * 3) % 5, ...st });
  }
  race = makeRace(course, entrants);
  me = withPlayer ? race.riders[youAt] : null;
  for (const r of race.riders) {
    const e = entrants[r.id];
    const horse = new Horse(r.coat, { number: r.id + 1, a: SILKS[r.silk].a, b: SILKS[r.silk].b });
    horse.attach(scene);
    const rider = new Rider(r.silk, e.skin);
    scene.add(rider.group);
    const tag = document.createElement('div');
    tag.className = 'ntag';
    tag.innerHTML = `<i style="background:${silkCss(r.silk)}"></i>${esc(r.name)}`;
    $('tags').appendChild(tag);
    const a = {
      r,
      horse,
      rider,
      tag,
      view: {},
      prev: { x: r.x, y: r.y, z: r.z, yaw: r.yaw },
      slip: V(),
      hold: 0,
    };
    horse.onStep = (k, p, speed) => onHoof(a, p, speed);
    actors.push(a);
  }
  fx.clear();
  world.fences.reset();
  acc = 0;
  simT = 0;
  lastCount = 99;
  resultsAt = 0;
  playerIn = { jump: false, poke: false, kick: false, duck: false };
  const focus = me ? actors[me.id] : actors[0];
  syncView(1);
  for (const a of actors) {
    a.horse.update(a.view, 0, ground, 0);
    a.rider.update(a.view, a.horse, 0, 0, ground, race);
  }
  cam.yaw = focus.r.yaw;
  cam.pos.set(focus.r.x - Math.sin(cam.yaw) * 8, focus.r.y + 3.5, focus.r.z - Math.cos(cam.yaw) * 8);
  cam.y = focus.r.y;
  cam.shake = 0;
  cam.target = 0;
  cam.switchT = 0;
  autoUsed = false;
}

function onHoof(a, p, speed) {
  const d = camera.position.distanceTo(p);
  if (d > 70) return;
  let surface = a.r.off ? 'rough' : a.r.surface;
  // (the stream is wider than the stretch that slows a horse down)
  if (p.y < course.water.y - 0.02 && course.distToStream(p.x, p.z).d < 12) surface = 'water';
  if (speed > 6 || surface === 'water' || surface === 'mud')
    fx.dust(p.x, p.y, p.z, a.r.vx, a.r.vz, surface === 'water' ? 3 : speed > 12 ? 2 : 1, surface);
  if (state === 'play' || state === 'results')
    sfx.hoof(Math.min(1, 6 / (d + 2)) * (a.r === me ? 0.9 : 0.6), surface, a.horse.gait, speed);
}

// ---------- the loop
let last = performance.now();
let animT = 0;
let mapT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  frame(now);
}
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  const prev = last;
  last = now;
  const inp = pollInput(dt);
  if (state === 'play') for (const k of ['jump', 'poke', 'kick', 'duck']) if (inp[k]) playerIn[k] = true;
  if (state === 'play' && debugAuto) autoUsed = true;

  if (state !== 'paused' && race) {
    acc += dt * debugSpeed;
    let steps = 0;
    while (acc >= STEP && steps < 6 * debugSpeed) {
      for (const a of actors) {
        a.prev.x = a.r.x;
        a.prev.y = a.r.y;
        a.prev.z = a.r.z;
        a.prev.yaw = a.r.yaw;
      }
      const inputs = race.riders.map((r) => {
        // after the results come up, a bot takes your reins so your horse doesn't wander
        if (r !== me || debugAuto || state !== 'play') return botInput(race, r, STEP, rng);
        const o = { ...inp, ...playerIn };
        playerIn = { jump: false, poke: false, kick: false, duck: false };
        return o;
      });
      const news = stepRace(race, STEP, inputs);
      for (const a of actors) {
        // a horse that refuses is put back a few metres: let it back away instead of blinking there
        const [dx, dz] = [a.prev.x - a.r.x, a.prev.z - a.r.z];
        if (dx * dx + dz * dz > 4) {
          a.slip.set(a.slip.x + dx, a.slip.y + a.prev.y - a.r.y, a.slip.z + dz);
          a.prev.x = a.r.x;
          a.prev.y = a.r.y;
          a.prev.z = a.r.z;
        }
      }
      handleEvents(news);
      acc -= STEP;
      steps++;
      simT += STEP;
    }
    if (steps >= 6 * debugSpeed) acc = 0;
    syncView(acc / STEP, dt);
  }

  // 3D
  // while paused everything holds still: legs, riders, dust and the clock that drives them
  const pdt = state === 'paused' ? 0 : dt;
  animT += pdt;
  const t = animT;
  for (const a of actors) {
    a.horse.update(a.view, pdt, ground, t);
    a.rider.update(a.view, a.horse, pdt, t, ground, race);
  }
  fx.update(pdt);
  if (state === 'play' && me) updateChase(dt, race.phase === 'count');
  else if (state === 'menu') updateParade(dt);
  else if (state !== 'paused') updateCinematic(dt);
  if (debugCam) debugCam(camera, actors, dt);
  for (const a of actors) {
    const d = Math.hypot(a.view.x - camera.position.x, a.view.z - camera.position.z);
    // (a little slack, so nobody flickers between the two)
    const on = d < (a.close ? 25 : 21) * (hi ? 1 : 0.55);
    if (on !== a.close) {
      a.close = on;
      a.horse.near(on);
      a.rider.near(on);
    }
  }
  world.update(
    camera,
    cam.look,
    t,
    pdt,
    actors.map((a) => a.view),
    cheerFor(me || (race && standings(race)[0])),
  );
  renderer.render(scene, camera);
  if (state !== 'paused' && !window.SS) pace.tick((now - prev) / 1000);

  if (race) {
    updateTags();
    if (state === 'play') updateHud(dt);
    if ((mapT -= dt) <= 0) {
      mapT = 0.1;
      drawMap();
    }
  }
  if (state === 'menu' && race && race.phase === 'done' && race.t > 0) spawn(false);
  if (state === 'play' && resultsAt && simT > resultsAt) showResults();
  if (state !== 'paused')
    sfx.ambience(state === 'play' && me ? me.speed : 0, state === 'play' && me ? crowdNear(me) : 0);
}

function syncView(alpha, dt = 0) {
  for (const a of actors) {
    const r = a.r,
      v = Object.assign(a.view, r);
    v.x = a.prev.x + (r.x - a.prev.x) * alpha;
    v.y = a.prev.y + (r.y - a.prev.y) * alpha;
    v.z = a.prev.z + (r.z - a.prev.z) * alpha;
    let dy = r.yaw - a.prev.yaw;
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    v.yaw = a.prev.yaw + dy * alpha;
    if (a.slip.lengthSq() > 1e-4) {
      const k = Math.min(1, dt * 2.1) * (0.35 + Math.min(1, a.slip.length() / 3));
      v.vx -= a.slip.x * 2;
      v.vz -= a.slip.z * 2;
      a.slip.multiplyScalar(1 - Math.min(1, k));
      v.x += a.slip.x;
      v.y += a.slip.y;
      v.z += a.slip.z;
    } else overFence(a, v);
    // what the going leaves on its legs
    const h = a.horse;
    const wants = r.surface === 'mud' && !r.air ? 1 : r.surface === 'water' ? 0.1 : 0.3;
    const rate = r.surface === 'mud' ? 0.35 : r.surface === 'water' ? 0.7 : 0.012;
    h.mud += (wants - h.mud) * Math.min(1, dt * rate * (r.speed > 1 ? 1 : 0));
  }
}

/** Horses are solid and so are fences: one that did not jump high enough scrambles over the top, and one that means
 *  to refuse stops with its nose short of it. (The race itself is worked out in sim.js; this is only how it looks.) */
function overFence(a, v) {
  if (Math.abs(v.d) > TRACK_W / 2 + 1.5) return;
  for (const j of course.jumps) {
    const ds = ((v.s - j.s + course.L * 1.5) % course.L) - course.L / 2;
    if (Math.abs(ds) > 3) continue;
    const i = course.index(j.s);
    const f = v.vx * course.tx[i] + v.vz * course.tz[i];
    if (!v.air && v.state === 'ride' && Math.abs(f) < C.refuseV + 0.3 && ds * f <= 0 && Math.abs(ds) < 2.3) {
      const back = (2.3 - Math.abs(ds)) * (ds < 0 ? -1 : 1);
      v.x += course.tx[i] * back;
      v.z += course.tz[i] * back;
      return;
    }
    const w = 1 - Math.min(1, Math.max(0, (Math.abs(ds) - 0.7) / 2));
    const top = course.py[i] + (j.h * 0.98 + 0.1) * w * w * (3 - 2 * w);
    if (top > v.y) {
      v.y = top;
      if (w > 0.25 && !v.air) {
        v.air = true;
        v.vy = ds * f < 0 ? 2.4 : -2.4;
      }
    }
    return;
  }
}

/** How excited the stand is: the race coming past, most of all on the last lap. */
function cheerFor(r) {
  if (!r || !race || race.phase === 'count') return 0.12;
  return Math.min(1, crowdNear(r) * (r.lap >= LAPS - 1 || r.finished ? 1.3 : 0.75));
}
function crowdNear(r) {
  const s = Math.abs(((r.s + course.L / 2) % course.L) - course.L / 2);
  return Math.max(0, 1 - s / 120);
}

// ---------- cameras
const _v = V(),
  _l = V(),
  _p = V();
function lerpAngle(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
// smooth wobble in about -1..1 for shakes (random numbers every frame jitter badly on fast screens)
const wob = (t, k) => Math.sin(t * 17.3 + k) * 0.6 + Math.sin(t * 31.9 + k * 2.7) * 0.4;

// raise a camera so neither the ground under it nor a hill between it and what it looks at is in the way
function clearView(pos, look, above) {
  let lift = ground(pos.x, pos.z) + above - pos.y;
  for (let k = 1; k < 6; k++) {
    const f = k / 6; // a point on the line from the target (0) to the camera (1)
    const x = look.x + (pos.x - look.x) * f,
      z = look.z + (pos.z - look.z) * f,
      y = look.y + (pos.y - look.y) * f;
    const need = ground(x, z) + 0.5 - y;
    if (need > 0) lift = Math.max(lift, need / f); // raising the camera by L lifts that point by L * f
  }
  if (lift > 0) pos.y += lift;
}

function updateChase(dt, still = false) {
  const a = actors[me.id];
  const r = a.view;
  const speed = me.speed;
  const fallen = me.state === 'fallen';
  cam.yaw = lerpAngle(cam.yaw, r.yaw, 1 - Math.exp(-dt * (fallen ? 1 : 3.5)));
  // follow the horse's height firmly on the ground but softly in the air, so jumps don't jolt the view
  cam.y = still ? r.y : cam.y + (r.y - cam.y) * (1 - Math.exp(-dt * (r.air ? 2.5 : 9)));
  const far = save.cam === 1;
  const portrait = innerHeight > innerWidth;
  const dist = (far ? 7.4 : 5.4) + speed * 0.05 + (portrait ? 1.4 : 0);
  const height = (far ? 3.2 : 2.55) + (portrait ? 0.5 : 0);
  if (fallen) {
    const p = a.rider.j[2];
    _l.set(p.x, p.y + 0.4, p.z);
  } else _l.set(r.x + Math.sin(cam.yaw) * 5, cam.y + 1.75, r.z + Math.cos(cam.yaw) * 5);
  _v.set(r.x - Math.sin(cam.yaw) * dist, cam.y + height, r.z - Math.cos(cam.yaw) * dist);
  _p.set(r.x, cam.y + 1.6, r.z); // the rider's head: keep the line from the camera to it clear
  clearView(_v, _p, 1.3);
  if (still) cam.pos.copy(_v);
  else cam.pos.lerp(_v, 1 - Math.exp(-dt * 7));
  cam.look.lerp(_l, still ? 1 : 1 - Math.exp(-dt * 10));
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  camera.position.copy(cam.pos);
  // a hit shakes the view; a flat-out gallop gives it a faint drumming
  const t = animT;
  const s = cam.shake * cam.shake * 0.25 + Math.min(1, Math.max(0, speed - 10) / 6) * 0.035;
  if (s > 0.001) {
    camera.position.x += wob(t, 0) * s;
    camera.position.y += wob(t, 4) * s;
  }
  camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 0.6);
  camera.lookAt(cam.look);
  const base = portrait ? 70 : 56;
  const fov = base + Math.min(8, Math.max(0, speed - 9) * 1.1) + (me.boostT > 0 ? 4 : 0);
  cam.fov += (fov - cam.fov) * (still ? 1 : 1 - Math.exp(-dt * 3));
  if (Math.abs(camera.fov - cam.fov) > 0.01) {
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
  }
}

/* the menu: your own horse, in your colours, standing on the verge by the winning post while the others race past */
function dropMount() {
  if (!mount) return;
  mount.horse.dispose();
  mount.rider.dispose();
  mount = null;
  camera.clearViewOffset();
}
function parade() {
  const old = mount;
  const [s, d] = [-9, 14.6];
  const i = course.index((s + course.L) % course.L);
  const [x, z] = [course.px[i] + course.nx[i] * d, course.pz[i] + course.nz[i] * d];
  const own = makeRace(course, [{ name: '', human: true, coat: save.coat, silk: save.silk, skin: 0 }]);
  const view = Object.assign({}, own.riders[0], {
    x,
    z,
    y: ground(x, z),
    yaw: Math.atan2(course.tx[i], course.tz[i]) + 2.5,
    speed: 0,
    vx: 0,
    vz: 0,
  });
  const silk = SILKS[save.silk];
  const horse = new Horse(save.coat, { number: 5, a: silk.a, b: silk.b });
  const rider = new Rider(save.silk, 0);
  if (old) dropMount();
  horse.attach(scene);
  scene.add(rider.group);
  mount = { horse, rider, view, race: own, yaw: view.yaw, t: old ? old.t : 0 };
  area = null;
}
function freeArea() {
  const b = document.querySelector('.homeCol').getBoundingClientRect();
  const [w, h] = [innerWidth, innerHeight];
  if (!b.width) return [w / 2, h / 2, w, h];
  if (w > h) return [(b.right + w) / 2, h * 0.5, w - b.right, h];
  const top = Math.max(h * 0.3, b.top);
  return [w / 2, top / 2 + 14, w, top];
}
function updateParade(dt) {
  if (!mount) parade();
  if (!area) area = freeArea();
  const m = mount;
  m.t += dt;
  m.horse.update(m.view, dt, ground, animT);
  m.rider.update(m.view, m.horse, dt, animT, ground, m.race);
  const [w, h] = [innerWidth, innerHeight];
  const [ax, ay, aw, ah] = area;
  const D = 7.6;
  const px = Math.min(aw / 3.9, ah / 3.9); // pixels to a metre, so the horse just fills the free part
  const fov = Math.min(80, Math.max(14, (Math.atan(h / px / 2 / D) * 360) / Math.PI));
  const ang = m.yaw - 0.62 + Math.sin(m.t * 0.13) * 0.3;
  const v = m.view;
  _l.set(v.x + Math.sin(v.yaw) * 0.25, v.y + 1.55, v.z + Math.cos(v.yaw) * 0.25);
  _v.set(_l.x + Math.sin(ang) * D, v.y + 1.75, _l.z + Math.cos(ang) * D);
  _v.y = Math.max(_v.y, ground(_v.x, _v.z) + 0.8);
  camera.position.copy(_v);
  cam.pos.copy(_v);
  cam.look.copy(_l);
  camera.lookAt(_l);
  camera.fov = cam.fov = fov;
  camera.setViewOffset(w, h, w / 2 - ax, h / 2 - ay, w, h);
}

function updateCinematic(dt) {
  if (!actors.length) return;
  cam.switchT -= dt;
  if (cam.switchT <= 0) {
    // follow someone near the front, or you once you've raced
    const st = standings(race);
    const pick = me && state === 'results' ? me : st[Math.floor(Math.random() * Math.min(3, st.length))];
    cam.target = pick.id;
    cam.switchT = 9;
    cam.orbit = Math.random() * Math.PI * 2;
  }
  const a = actors[cam.target];
  const r = a.view;
  cam.orbit += dt * 0.18;
  const ang = r.yaw + Math.PI * 0.75 + Math.sin(cam.orbit) * 0.9;
  _v.set(r.x + Math.sin(ang) * 9, r.y + 2.6 + Math.sin(cam.orbit * 0.7) * 0.8, r.z + Math.cos(ang) * 9);
  _l.set(r.x, r.y + 1.5, r.z);
  clearView(_v, _l, 1.2);
  if (cam.switchT > 8.95) {
    cam.pos.copy(_v);
    cam.look.copy(_l);
  } else {
    cam.pos.lerp(_v, 1 - Math.exp(-dt * 3));
    cam.look.lerp(_l, 1 - Math.exp(-dt * 8));
  }
  camera.position.copy(cam.pos);
  camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 0.6);
  camera.lookAt(cam.look);
  const fov = innerHeight > innerWidth ? 70 : 52;
  if (camera.fov !== fov) {
    camera.fov = cam.fov = fov;
    camera.updateProjectionMatrix();
  }
}

// ---------- events from the simulation
let skidTips = 0;
function feed(text, cls = '') {
  if (state !== 'play') return;
  const f = $('feed');
  // the same news twice in a row just stays up longer
  let el = f.firstElementChild;
  if (!el || el.textContent !== text) {
    el = document.createElement('div');
    el.textContent = text;
    if (cls) el.className = cls;
    f.prepend(el);
    while (f.children.length > 3) f.lastChild.remove();
  }
  clearTimeout(el.timer);
  el.timer = setTimeout(() => el.remove(), 3200);
}
let msgTimer = 0;
function msg(text, ms = 1600) {
  const m = $('msg');
  m.textContent = text;
  m.classList.add('show');
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => m.classList.remove('show'), ms);
}
const _n = V();
const near = (id) => {
  const r = race.riders[id];
  return camera.position.distanceTo(_n.set(r.x, r.y, r.z));
};
const vol = (id) => Math.min(1, 8 / (near(id) + 3));
const live = () => state === 'play' || state === 'results';

// what knocked you off, in a few words
const FALL_MSG = {
  skid: 'You slid off!',
  crash: 'Crashed into the fence!',
  clip: 'Clipped the fence and fell!',
  land: 'Bad landing!',
  balk: 'Thrown when your horse refused!',
  miss: 'Overbalanced on the kick!',
  fence: 'Hit the rails!',
};

/** A fence was hit: its top pole comes down, or straw and twigs fly. */
function knock(e, k) {
  const { r } = actors[e.id];
  const j = course.jumps.find((q) => q.id === e.jump);
  if (!j) return;
  world.fences.hit(j.id, Math.hypot(r.vx, r.vz) + 4 * k, r.d);
  if (near(e.id) < 60) fx.bits(j.kind, r.x, course.py[course.index(j.s)], r.z, r.vx, r.vz, j.h);
}

function handleEvents(evs) {
  for (const e of evs) {
    const mine = me && e.id === me.id;
    switch (e.type) {
      case 'go':
        if (state === 'play') {
          countShow('GO!', true);
          sfx.beep(true);
          sfx.cheer(1);
          setTimeout(() => sfx.neigh(0.7), 300);
        }
        break;
      case 'boost':
        if (mine) feed('Flying start!', 'good');
        break;
      case 'jump':
        if (mine) sfx.jump();
        break;
      case 'land': {
        const a = actors[e.id];
        if (near(e.id) < 50)
          for (const L of a.horse.legs)
            fx.dust(L.world.x, L.world.y, L.world.z, a.r.vx, a.r.vz, 2, a.r.surface);
        if (mine) sfx.land(1);
        else if (live()) sfx.land(vol(e.id) * 0.6);
        break;
      }
      case 'clip':
        if (mine) {
          feed('Clipped the fence!', 'bad');
          cam.shake = 0.7;
          rumble(0.6, 0.3, 200);
        }
        if (live()) sfx.bump(vol(e.id));
        knock(e, 0.5);
        break;
      case 'crash':
        knock(e, 1);
        if (mine) cam.shake = 1;
        if (live()) sfx.crash(mine ? 1 : vol(e.id));
        break;
      case 'balk':
        if (mine) feed('Your horse refused! Ride at fences faster.', 'bad');
        break;
      case 'windup':
        if (live() && near(e.id) < 25) sfx.whoosh();
        break;
      case 'poke':
      case 'kick': {
        if (e.res === 'hit') {
          const t = race.riders[e.to];
          const ta = actors[e.to];
          const p = ta.rider.j[1];
          fx.burst(p.x, p.y, p.z, e.type === 'kick' ? 16 : 10, e.type === 'kick' ? 3 : 2.2);
          ta.rider.flinch((e.side || 1) * (e.type === 'kick' ? 4 : 2.5));
          if (live()) (e.type === 'kick' ? sfx.kick : sfx.poke)(vol(e.to));
          if (me && e.to === me.id) {
            cam.shake = e.type === 'kick' ? 0.9 : 0.55;
            rumble(e.type === 'kick' ? 0.9 : 0.5, 0.4, 220);
            if (me.state === 'ride')
              feed(`${race.riders[e.id].name} ${e.type === 'kick' ? 'kicked' : 'poked'} you!`, 'bad');
          } else if (mine && t.state === 'ride')
            feed(`${e.type === 'kick' ? 'Kicked' : 'Poked'} ${t.name}!`, 'good');
        } else if (e.res === 'dodge') {
          if (live() && near(e.to) < 30) sfx.dodge();
          if (me && e.to === me.id) feed('Dodged!', 'good');
          else if (mine) feed(`${race.riders[e.to].name} ducked under it`);
        } else if (mine && e.type === 'kick') {
          feed('Missed the kick!', 'bad');
          actors[e.id].rider.flinch((e.side || 1) * 2);
        }
        break;
      }
      case 'bump':
        if (live() && e.v > 2.5) sfx.bump(Math.min(1, vol(e.a) * e.v * 0.2));
        if (me && (e.a === me.id || e.b === me.id) && e.v > 3) {
          cam.shake = Math.max(cam.shake, 0.35);
          rumble(0.4, 0.2, 120);
        }
        break;
      case 'fall': {
        const a = actors[e.id];
        a.rider.fallDX = e.dx || 0;
        a.rider.fallDZ = e.dz || 0;
        if (live()) {
          sfx.fall(vol(e.id));
          if (Math.random() < 0.5) setTimeout(() => sfx.neigh(vol(e.id) * 0.5), 200);
        }
        const p = a.rider.j[2];
        fx.dust(p.x, p.y, p.z, 0, 0, 8, a.r.surface);
        if (mine) {
          msg(FALL_MSG[e.why] || 'Knocked off!');
          cam.shake = 1.1;
          rumble(1, 0.8, 400);
        } else if (me && e.by === me.id) {
          msg('SMASH!', 1000);
          feed(`You knocked ${race.riders[e.id].name} off!`, 'good');
          rumble(0.5, 0.6, 160);
        } else if (state === 'play' && near(e.id) < 60)
          feed(
            e.by >= 0
              ? `${race.riders[e.by].name} knocked ${race.riders[e.id].name} off`
              : `${race.riders[e.id].name} fell off`,
          );
        break;
      }
      case 'remount':
        if (mine) feed('Back in the saddle!');
        break;
      case 'lap':
        if (mine) {
          msg(e.lap === LAPS - 1 ? 'Final lap!' : `Lap ${e.lap + 1}`);
          sfx.cheer(0.6);
        }
        break;
      case 'skid':
        if (mine && skidTips < 2) {
          skidTips++;
          feed('Skidding! Ease off before tight corners', 'bad');
        }
        break;
      case 'fence':
        if (mine) {
          cam.shake = Math.max(cam.shake, 0.4);
          rumble(0.4, 0.2, 120);
        }
        if (live()) sfx.bump(Math.min(1, vol(e.id) * e.v * 0.15));
        break;
      case 'finish':
        if (mine) {
          msg(e.place === 1 ? 'You won!' : `${ordinal(e.place)} place`, 2500);
          sfx.cheer(e.place === 1 ? 1.4 : 0.8);
          resultsAt = simT + 2.8;
        } else if (state === 'play') feed(`${race.riders[e.id].name} finished ${ordinal(e.place)}`);
        break;
      case 'done':
        if (state === 'play' && !resultsAt) resultsAt = simT + 1.5;
        break;
    }
  }
}

function countShow(text, go = false) {
  const c = $('count');
  c.className = go ? 'go' : '';
  c.innerHTML = `<span class="pop">${text}</span>`;
}

// ---------- HUD
function updateHud(dt) {
  if (race.phase === 'count') {
    const n = Math.ceil(race.countT);
    if (n !== lastCount && n <= 3 && n >= 1) {
      countShow(String(n));
      sfx.beep(false);
    }
    lastCount = n;
  }
  const st = standings(race);
  const place = st.indexOf(me) + 1;
  $('posN').textContent = place;
  $('posS').textContent = suffix(place);
  $('lapN').textContent = me.finished ? 'Finished' : `Lap ${Math.min(LAPS, me.lap + 1)}/${LAPS}`;
  $('raceT').textContent = fmt(me.finished ? me.time : race.phase === 'count' ? 0 : race.t);
  $('stamF').style.transform = `scaleX(${me.stamina.toFixed(3)})`;
  $('seatF').style.transform = `scaleX(${Math.max(0, me.balance).toFixed(3)})`;
  $('stamBar').classList.toggle('low', me.stamina < C.tired);
  $('seatBar').classList.toggle('low', me.balance < 0.35 && me.state === 'ride');
  const h = actors[me.id].horse;
  let g =
    me.state === 'fallen'
      ? 'On the ground…'
      : me.wrongT > 1
        ? 'Wrong way!'
        : h.gait[0].toUpperCase() + h.gait.slice(1);
  if (me.state === 'ride' && me.stamina < C.tired && !me.finished) g += ' · tired';
  $('gait').textContent = g;
  if (me.wrongT > 1.2 && race.phase === 'race') msg('Wrong way!', 600);

  // jump cue: when to press jump for the next fence
  const cue = $('cue');
  let cls = '',
    txt = '';
  if (
    me.state === 'ride' &&
    !me.finished &&
    race.phase === 'race' &&
    !me.air &&
    Math.abs(me.d) < TRACK_W / 2 + 1.5
  ) {
    const nj = course.nextJump(me.s);
    const v = Math.max(0, me.vx * Math.sin(me.yaw) + me.vz * Math.cos(me.yaw));
    if (nj.jump && nj.dist < 45 && v > 1) {
      const vy = jumpVy(v);
      const H = nj.jump.h * 0.95;
      const disc = vy * vy - 2 * C.g * H;
      const t1 = (vy - Math.sqrt(Math.max(0, disc))) / C.g,
        t2 = (vy + Math.sqrt(Math.max(0, disc))) / C.g;
      const lo = v * t1 + 0.4,
        hi2 = v * t2 - 0.6;
      if (v < C.refuseV) {
        cls = 'late';
        txt = 'Too slow to jump!';
      } else if (nj.dist <= hi2 && nj.dist >= lo) {
        cls = 'now';
        txt = getMode() === 'touch' ? 'JUMP!' : `JUMP! (${jumpKey()})`;
      } else if (nj.dist < lo) {
        cls = 'late';
        txt = 'Too close!';
      } else {
        cls = 'ahead';
        txt = `Fence in ${Math.round(nj.dist)} m`;
      }
    }
  }
  cue.className = cls;
  cue.textContent = txt;
  // someone is winding up a poke at you
  const threat = race.riders.some(
    (r) => r !== me && r.pokeT >= 0 && r.pokeT < C.pokeWind && r.pokeTarget === me.id,
  );
  $('duckCue').hidden = !threat || me.state !== 'ride';
  if (threat) $('duckCue').textContent = getMode() === 'touch' ? 'Duck!' : `Duck! (${duckKey()})`;
}

const jumpKey = () => (getMode() === 'pad' ? (padStyle() === 'ps' ? '✕' : 'A') : 'Space');
const duckKey = () => (getMode() === 'pad' ? (padStyle() === 'ps' ? '△' : 'Y') : 'L');

function updateTags() {
  const w = innerWidth,
    h = innerHeight;
  for (const a of actors) {
    const r = a.r;
    if (r === me || state === 'paused' || state === 'menu') {
      a.tag.style.display = 'none';
      continue;
    }
    const j = a.rider.j[0];
    _p.set(j.x, j.y + 0.45, j.z);
    const d = camera.position.distanceTo(_p);
    _p.project(camera);
    if (_p.z > 1 || d > (state === 'menu' ? 30 : 70) || Math.abs(_p.x) > 1.1 || Math.abs(_p.y) > 1.1) {
      a.tag.style.display = 'none';
      continue;
    }
    a.tag.style.display = '';
    a.tag.style.transform = `translate(${((_p.x + 1) / 2) * w}px, ${((1 - _p.y) / 2) * h}px) translate(-50%, -100%)`;
    const warn = me && r.pokeT >= 0 && r.pokeTarget === me.id;
    a.tag.classList.toggle('warn', !!warn);
    a.tag.style.opacity = r.state === 'fallen' ? 0.6 : 1;
  }
}

// minimap: the track seen from above, north up, riders as dots
const mapC = $('map'),
  mctx = mapC.getContext('2d');
let mapPath = null;
function drawMap() {
  if (state !== 'play') return;
  const W = mapC.width,
    H = mapC.height;
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < course.N; i++) {
    minX = Math.min(minX, course.px[i]);
    maxX = Math.max(maxX, course.px[i]);
    minZ = Math.min(minZ, course.pz[i]);
    maxZ = Math.max(maxZ, course.pz[i]);
  }
  const sc = (W - 40) / Math.max(maxX - minX, maxZ - minZ);
  const ox = W / 2 - ((minX + maxX) / 2) * sc,
    oz = H / 2 + ((minZ + maxZ) / 2) * sc;
  // x to the right means looking from above with +z up the screen... mirror x so left turns look left
  const X = (x) => W - (ox + x * sc),
    Z = (z) => oz - z * sc;
  if (!mapPath) {
    mapPath = new Path2D();
    for (let i = 0; i <= course.N; i += 4) {
      const k = i % course.N;
      if (i === 0) mapPath.moveTo(X(course.px[k]), Z(course.pz[k]));
      else mapPath.lineTo(X(course.px[k]), Z(course.pz[k]));
    }
    mapPath.closePath();
  }
  mctx.clearRect(0, 0, W, H);
  mctx.lineJoin = 'round';
  mctx.strokeStyle = 'rgba(0,0,0,0.45)';
  mctx.lineWidth = 22;
  mctx.stroke(mapPath);
  mctx.strokeStyle = 'rgba(255,236,200,0.85)';
  mctx.lineWidth = 10;
  mctx.stroke(mapPath);
  // start line and fences
  const mark = (s, col, r) => {
    const i = course.index(s);
    mctx.fillStyle = col;
    mctx.beginPath();
    mctx.arc(X(course.px[i]), Z(course.pz[i]), r, 0, Math.PI * 2);
    mctx.fill();
  };
  mark(0, '#111', 7);
  for (const j of course.jumps) mark(j.s, '#2f7a3a', 5);
  for (const r of race.riders) {
    if (r === me) continue;
    mctx.fillStyle = silkCss(r.silk);
    mctx.strokeStyle = '#000';
    mctx.lineWidth = 2;
    mctx.beginPath();
    mctx.arc(X(r.x), Z(r.z), 8, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
  if (me) {
    mctx.fillStyle = silkCss(me.silk);
    mctx.strokeStyle = '#fff';
    mctx.lineWidth = 4;
    mctx.beginPath();
    mctx.arc(X(me.x), Z(me.z), 12, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
}

// ---------- screens
const screens = ['home', 'how', 'settings', 'pause', 'results'];
let backTo = 'home';
function show(id) {
  for (const s of screens) $(s).hidden = s !== id;
  if (getMode() === 'pad') focusFirst();
}
function hideScreens() {
  for (const s of screens) $(s).hidden = true;
}

function startRace() {
  dropMount();
  unlockAudio();
  hideScreens();
  clearInput();
  spawn(true);
  state = 'play';
  skidTips = 0;
  $('hud').hidden = false;
  $('feed').innerHTML = '';
  $('count').innerHTML = '';
  $('msg').classList.remove('show');
  mapPath = null;
  recenterTilt();
  renderKeys();
  save.races++;
  store();
  if (COARSE && innerHeight > innerWidth) {
    $('rotate').hidden = false;
    setTimeout(() => ($('rotate').hidden = true), 4000);
  }
}

function toMenu() {
  state = 'menu';
  $('hud').hidden = true;
  $('count').innerHTML = '';
  $('rotate').hidden = true;
  sfx.silence();
  spawn(false);
  show('home');
  renderHome();
}

function pause() {
  if (state !== 'play') return;
  state = 'paused';
  sfx.silence();
  show('pause');
}
function resume() {
  if (state !== 'paused') return;
  hideScreens();
  state = 'play';
  clearInput();
  last = performance.now();
}

function showResults() {
  resultsAt = 0;
  state = 'results';
  $('hud').hidden = true;
  $('count').innerHTML = '';
  const st = standings(race);
  const place = st.indexOf(me) + 1;
  $('resTitle').textContent = me.finished
    ? place === 1
      ? 'You won!'
      : `You finished ${ordinal(place)}`
    : 'Race over';
  const best = me.laps.length ? Math.min(...me.laps) : null;
  const bits = [];
  if (me.finished) bits.push(`Time ${fmt(me.time)}`);
  if (best) bits.push(`best lap ${fmt(best)}`);
  bits.push(`${me.smashes} rider${me.smashes === 1 ? '' : 's'} knocked off`);
  if (me.falls) bits.push(`fell ${me.falls}×`);
  let line = bits.join(' · ');
  // a race the test autopilot rode doesn't count for your records
  if (!autoUsed) {
    if (me.finished && (!save.best || me.time < save.best)) {
      if (save.best) line += ' · New best!';
      save.best = me.time;
    }
    if (me.finished && place === 1) save.wins++;
    store();
  }
  $('resSub').textContent = line;
  const lead = st[0];
  $('ranks').innerHTML = st
    .map((r, i) => {
      let t;
      if (r.finished) t = i === 0 ? fmt(r.time) : '+' + (r.time - lead.time).toFixed(1) + 's';
      else t = `lap ${Math.min(LAPS, r.lap + 1)}/${LAPS}`;
      return `<li class="${r === me ? 'me' : ''}"><span class="pl">${ordinal(i + 1)}</span><i class="dot">${silkIcon(r.silk)}</i><b>${esc(r.name)}</b><small>${r.smashes ? `knocked off ${r.smashes} · ` : ''}${t}</small></li>`;
    })
    .join('');
  cam.switchT = 0;
  show('results');
}

// ---------- home screen
function renderHome() {
  $('nameIn').value = save.name;
  const coats = $('coats');
  coats.innerHTML = COATS.map(
    (c, i) =>
      `<button class="sw${i === save.coat ? ' on' : ''}" data-i="${i}" title="${c.name}" aria-label="${c.name} horse">${coatIcon(c)}</button>`,
  ).join('');
  $('silks').innerHTML = SILKS.map(
    (s, i) =>
      `<button class="sw${i === save.silk ? ' on' : ''}" data-i="${i}" title="${s.name}" aria-label="${s.name} silks">${silkIcon(i)}</button>`,
  ).join('');
  $('coatName').textContent = COATS[save.coat].name;
  $('silkName').textContent = SILKS[save.silk].name;
  for (const b of $('levelSeg').children) b.classList.toggle('on', +b.dataset.v === save.level);
  $('bestLine').textContent = save.best
    ? `Best time ${fmt(save.best)} · ${save.wins} win${save.wins === 1 ? '' : 's'}`
    : '';
}
$('coats').addEventListener('click', (e) => {
  const b = e.target.closest('.sw');
  if (!b) return;
  save.coat = +b.dataset.i;
  parade();
  store();
  renderHome();
  $('coats').children[save.coat].focus();
});
$('silks').addEventListener('click', (e) => {
  const b = e.target.closest('.sw');
  if (!b) return;
  save.silk = +b.dataset.i;
  parade();
  store();
  renderHome();
  $('silks').children[save.silk].focus();
});
$('levelSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  save.level = +b.dataset.v;
  store();
  renderHome();
});
$('nameIn').addEventListener('input', (e) => {
  save.name = e.target.value.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14);
  store();
});
$('nameIn').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.target.blur();
});
$('raceBtn').onclick = startRace;
$('howBtn').onclick = () => {
  renderKeys();
  backTo = 'home';
  show('how');
};
$('setBtn').onclick = () => {
  backTo = 'home';
  openSettings();
};
$('pauseBtn').onclick = pause;
$('resumeBtn').onclick = resume;
$('restartBtn').onclick = startRace;
$('quitBtn').onclick = toMenu;
$('pSetBtn').onclick = () => {
  backTo = 'pause';
  openSettings();
};
$('againBtn').onclick = startRace;
$('menuBtn').onclick = toMenu;
for (const b of document.querySelectorAll('.back')) b.onclick = goBack;

let gfxAtOpen = save.gfx;
function openSettings() {
  gfxAtOpen = save.gfx;
  $('tiltRow').hidden = !tiltAvailable();
  renderSettings();
  show('settings');
}
function renderSettings() {
  for (const seg of document.querySelectorAll('[data-set]'))
    for (const b of seg.children) b.classList.toggle('on', +b.dataset.v === +save[seg.dataset.set]);
  $('gfxNote').hidden = save.gfx === gfxAtOpen;
}
for (const seg of document.querySelectorAll('[data-set]'))
  seg.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = seg.dataset.set,
      v = +b.dataset.v;
    save[k] = v;
    if (k === 'sound') {
      setSound(!!v);
      unlockAudio();
    }
    if (k === 'tilt') save.tilt = (await enableTilt(!!v)) ? 1 : 0;
    store();
    renderSettings();
  });
function goBack() {
  if (!$('settings').hidden && save.gfx !== gfxAtOpen) {
    location.reload();
    return;
  }
  if (!$('how').hidden || !$('settings').hidden) show(backTo);
  else if (!$('pause').hidden) resume();
}

function renderKeys() {
  const m = getMode();
  const ps = padStyle() === 'ps';
  let rows;
  if (m === 'pad')
    rows = [
      ['Left stick / D-pad', 'Steer (up: gallop, down: slow)'],
      [ps ? 'R2' : 'RT', 'Gallop'],
      [ps ? 'L2' : 'LT', 'Slow down'],
      [ps ? '✕' : 'A', 'Jump'],
      [ps ? '□' : 'X', 'Poke'],
      [ps ? '○' : 'B', 'Kick'],
      [ps ? '△ / L1 / R1' : 'Y / LB / RB', 'Duck'],
      [ps ? 'Options' : 'Menu', 'Pause'],
    ];
  else if (m === 'touch')
    rows = [
      ['Left side', 'Drag to steer (push up to gallop, down to slow)'],
      ['Gallop', 'Hold to go fast'],
      ['Jump · Poke · Kick · Duck', 'The round buttons'],
      ['Tilt', 'Turn it on in Settings to steer by tilting the phone'],
    ];
  else
    rows = [
      ['A / D or ← / →', 'Steer'],
      ['W or ↑', 'Gallop (hold)'],
      ['S or ↓', 'Slow down'],
      ['Space', 'Jump'],
      ['J or left click', 'Poke'],
      ['K or right click', 'Kick'],
      ['L or Shift', 'Duck'],
      ['Esc or P', 'Pause'],
    ];
  $('keyTable').innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  $('keysHint').innerHTML =
    m === 'kb'
      ? 'W gallop · A/D steer · Space jump<br>J poke · K kick · L duck · Esc pause'
      : m === 'pad'
        ? `${ps ? 'R2' : 'RT'} gallop · ${ps ? '✕' : 'A'} jump · ${ps ? '□' : 'X'} poke · ${ps ? '○' : 'B'} kick · ${ps ? '△' : 'Y'} duck`
        : '';
}

// ---------- controller / keyboard navigation in menus
function focusables() {
  const s = screens.map($).find((el) => !el.hidden);
  if (!s) return [];
  return [...s.querySelectorAll('button, input, a')].filter((el) => el.offsetParent !== null && !el.disabled);
}
function focusFirst() {
  const f = focusables();
  const pri = f.find((el) => el.classList.contains('primary')) || f[0];
  if (pri) pri.focus();
}
function nav(dir) {
  const f = focusables();
  if (!f.length) return;
  const cur = document.activeElement;
  if (!f.includes(cur)) return focusFirst();
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best = null,
    bd = Infinity;
  for (const el of f) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax,
      dy = b.top + b.height / 2 - ay;
    const ok = dir === 'up' ? dy < -4 : dir === 'down' ? dy > 4 : dir === 'left' ? dx < -4 : dx > 4;
    if (!ok) continue;
    const main = dir === 'up' || dir === 'down' ? Math.abs(dy) : Math.abs(dx);
    const off = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    const d = main + off * 2;
    if (d < bd) {
      bd = d;
      best = el;
    }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest' });
  }
}

initInput({
  canvas: renderer.domElement,
  playing: () => state === 'play',
  vibe: () => !!save.vib,
  onPause: () => {
    if (state === 'play') pause();
    else if (state === 'paused' && !$('pause').hidden) resume();
    else goBack();
  },
  onBack: () => {
    if (state === 'results') return;
    goBack();
  },
  onNav: nav,
  onOk: () => {
    const el = document.activeElement;
    if (el && el.tagName === 'INPUT') return;
    if (el && focusables().includes(el)) el.click();
    else focusFirst();
  },
  onMode: (m) => {
    renderKeys();
    if (m === 'pad' && state !== 'play') focusFirst();
  },
  onPad: () => renderKeys(),
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
addEventListener('pointerdown', () => unlockAudio(), { once: false });
if (save.tilt) enableTilt(true).then((on) => (save.tilt = on ? 1 : 0));

/* Behind the loading screen, draw the whole scene once with everything shown and nothing culled, so
   every shader (shadow passes too) is built and every shape is on the GPU before the first race:
   otherwise things that come into view mid-race (dust, hidden effects, far fences) stall a frame. */
async function warmUp() {
  REAL.order(renderer, scene, camera);
  await REAL.linked(renderer, (k) => ($('ldBar').style.transform = `scaleX(${0.78 + k * 0.2})`));
  const shown = [],
    culled = [];
  scene.traverse((o) => {
    if (!o.visible) {
      shown.push(o);
      o.visible = true;
    }
    if (o.frustumCulled) {
      culled.push(o);
      o.frustumCulled = false;
    }
  });
  try {
    renderer.render(scene, camera);
  } catch (e) {
    console.warn('warm-up', e);
  }
  for (const o of shown) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
}

// ---------- go
renderHome();
spawn(false);
await step(0.78);
await warmUp();
requestAnimationFrame((t) => {
  last = t;
  loop(t);
  $('loading').hidden = true;
});

// a handle for testing on a local server: ?debug
if (/^(localhost|127\.0\.0\.1|[\w-]+\.localhost)$/.test(location.hostname) && /debug/.test(location.search)) {
  window.SS = {
    get race() {
      return race;
    },
    get me() {
      return me;
    },
    get actors() {
      return actors;
    },
    get state() {
      return state;
    },
    course,
    world,
    fx,
    cam,
    camera,
    renderer,
    scene,
    startRace,
    showResults,
    set auto(v) {
      debugAuto = v;
    },
    set cam(f) {
      debugCam = f;
    },
    set speed(v) {
      debugSpeed = v;
    },
    toMenu,
    save,
    C,
    /** Run n frames of dt seconds right now (for testing when the page is in the background). */
    tick(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) frame(last + dt * 1000);
    },
    /** Don't pause when the page is hidden (testing in a background tab). */
    stayAwake() {
      document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
    },
  };
}
