// Apex Circuit: start-up, the menu, races, replays and the loop that draws them.
import { makeTrack, clamp, lerp, wrapA } from './track.js';
import { startWorld, buildWorld } from './world.js';
import { makeFleet, makeCockpit, MARK } from './car3d.js';
import { TEAMS, PAINTS, LOOKS as DESIGNS } from './livery.js';
import { Race, STEP } from './race.js';
import { makeRival } from './rivals.js';
import { keysToPedals } from './pedals.js';
import { Rig, Stance, Tape, F, FIELDS } from './rig.js';
import { makeFx } from './fx.js';
import { makePost } from './post.js';
import { Cams, VIEWS, VIEW_NAMES } from './cams.js';
import { Sound } from './audio.js';
import { Input, fingers } from './input.js';
import { Hud } from './hud.js';
import { Store, clock, signed, HZ } from './store.js';
import { makeGhost, timeAt } from './ghost.js';
/* global REAL */
const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const params = new URLSearchParams(location.search);
const DEBUG = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && params.has('debug');
const TOUCH = matchMedia('(pointer:coarse)').matches;
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = new Store();
const S = store.s;
if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

/* ================================ the picture ================================ */
// Low is for phones and slow computers: plain, straight to the screen. The others go through post.js.
const LOW = REAL.LOW || S.picture === 'low' || (S.picture === 'auto' && S.weak === 2);
const level = () =>
  LOW ? 'low' : S.picture === 'medium' || (S.picture === 'auto' && S.weak) ? 'medium' : 'high';
// At the edge of a triangle a pixel can come out as no number at all, and the blur would draw it out into a white dash:
// such a pixel stays dark. Every material ends with this chunk.
THREE.ShaderChunk.dithering_fragment += `
{ float nn = dot( gl_FragColor.rgb, vec3( 1.0 ) ); if ( ! ( nn > - 1e4 && nn < 1e5 ) ) gl_FragColor.rgb = vec3( 0.0 ); gl_FragColor.rgb = max( gl_FragColor.rgb, vec3( 0.0 ) ); }`;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: LOW, powerPreference: 'high-performance' });
} catch (e) {
  $('ldT').textContent =
    'This browser can’t draw 3D. Try another browser, or switch on hardware acceleration.';
  throw e;
}
renderer.debug.checkShaderErrors = DEBUG;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').append(renderer.domElement);
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
const camera = new THREE.PerspectiveCamera(58, 1, 0.3, 7000);
const most = () => ({ low: 1.35, medium: 1.25, high: 2 })[level()];
const pace = REAL.governor({ max: most(), min: 0.7, slow: 1 / 42, set: () => size() });
function size() {
  renderer.setPixelRatio(Math.min(most(), pace.ratio, devicePixelRatio || 1));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / Math.max(1, innerHeight);
  camera.updateProjectionMatrix();
}
addEventListener('resize', size);
size();
renderer.domElement.addEventListener('pointerdown', () => (input.touched = true));
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  $('ldT').textContent = 'The graphics card dropped the picture. Reload the page to go on.';
  $('load').classList.remove('off');
});

const say = (k, text) => {
  $('ldBar').style.transform = `scaleX(${k})`;
  if (text) $('ldT').textContent = text;
  return REAL.breathe();
};
const soon = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

await say(0.02);
await soon(
  Promise.all(
    ['italic 800', '600', '700', '800'].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`)),
  ).catch(() => {}),
  2500,
);
const T = makeTrack();
startWorld({ aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()), msaa: !LOW });
const world = await buildWorld(renderer, T, {
  low: LOW,
  look: S.look,
  step: (k) =>
    say(0.05 + k * 0.45, k > 0.55 ? 'Planting the woods' : k > 0.35 ? 'Filling the grandstands' : null),
});
world.setQuality(level());
const { scene, G } = world;
MARK.value = LOW ? 1 : 0;

/* ================================ cars ================================ */
const RIVALS = LOW ? 7 : 9;
const paintOf = () => ({ ...PAINTS[S.paint], look: S.design, num: S.num, name: '' });
await say(0.55, 'Rolling out the cars');
const fleet = makeFleet(
  scene,
  [{ paint: paintOf(), helmet: '#f0ede6' }, ...TEAMS.slice(0, RIVALS).map((t) => ({ paint: t }))],
  { low: LOW, size: LOW ? 512 : 1024, playerSize: LOW ? 1024 : 2048 },
);
await say(0.66);
const cockpit = makeCockpit();
scene.add(cockpit.g);
const ghost = makeGhost(scene, fleet);
const fx = makeFx(scene, { low: LOW });
const cams = new Cams(G, camera, { calm: CALM || S.shake === 'off' });
cams.view = S.view;
const COUNT = RIVALS + 1;
const rigs = Array.from({ length: COUNT }, () => new Rig());
const stances = Array.from({ length: COUNT }, () => new Stance());
const cur = new Float32Array(COUNT * FIELDS); // how every car is right now
const colorOf = (fi) => (fi ? TEAMS[fi - 1].a : PAINTS[S.paint].a);
const nameOf = (fi) => (fi ? TEAMS[fi - 1].name : 'You');

/* the mirror of the cockpit */
const mirror = LOW
  ? null
  : {
      cam: new THREE.PerspectiveCamera(17, 4.2, 0.5, 1200),
      rt: new THREE.WebGLRenderTarget(420, 100, { type: THREE.HalfFloatType, samples: 2 }),
      n: 0,
    };
if (mirror) {
  cockpit.mirror.map = mirror.rt.texture;
  cockpit.mirror.color.set(0xffffff);
  cockpit.mirror.toneMapped = false;
}

/* ================================ the state of things ================================ */
const input = new Input();
const sound = new Sound();
sound.vol = S.vol;
const hud = new Hud(T);
const g = {
  mode: 'load', // menu | intro | race | done | results | replay
  paused: false,
  race: null,
  tape: null,
  acc: 0,
  t: 0, // time for everything that only moves for the eye
  follow: 0, // which car the camera is with
  since: 0, // seconds in this mode
};
const me = { speed: 0, ax: 0, ay: 0, vx: 0, vz: 0, steer: 0, rough: 0, bend: 0, vF: 0, yaw: 0, was: 0 };
let crowd = 0;
const screens = ['menu', 'pause', 'results'];
function show(id) {
  for (const s of screens) $(s).hidden = s !== id;
  input.playing = !id;
  if (id && input.kind === 'pad') focusFirst($(id));
}
function mode(m) {
  g.mode = m;
  g.since = 0;
  document.body.classList.toggle('driving', m === 'race' || m === 'intro');
  hud.show(m === 'race' || m === 'done');
  $('replay').hidden = m !== 'replay';
  $('touch').hidden = !(m === 'race' && input.kind === 'touch');
  sound.play(m !== 'menu' && m !== 'load');
}

/* ---------------- on the grid, waiting in the menu ---------------- */
function park() {
  const c = new Race(T, {
    mode: 'race',
    laps: 1,
    wet: 0,
    level: 'club',
    player: {},
    rivals: [],
    grid: 1,
    seed: 1,
  }).player;
  for (const r of rigs) r.settle();
  cur.fill(0);
  rigs[0].read(c, 0.016, 0, cur, 0);
  stances.forEach((s, i) => (s.gone = i > 0));
  g.follow = 0;
}
function toMenu() {
  g.race = g.tape = null;
  g.paused = false;
  fx.clear();
  for (let i = 0; i < COUNT; i++) fleet.heal(i);
  world.setLook(S.look);
  relight();
  park();
  mode('menu');
  show('menu');
  record();
}
function relight() {
  fx.light(world.look, new V3(...world.look.sun.dir).normalize());
}
function record() {
  const b = store.best[S.look === 'rain' ? 'wet' : 'dry'];
  $('record').textContent = b
    ? `Your best lap ${S.look === 'rain' ? 'in the rain' : 'in the dry'}: ${clock(b.t)}`
    : '';
}

/* ---------------- a race ---------------- */
let laps = null; // what is measured along the player's lap
function start() {
  sound.wake();
  fx.clear();
  for (let i = 0; i < COUNT; i++) fleet.heal(i);
  world.setLook(S.look);
  relight();
  const race = S.mode === 'race';
  const seed = 1 + Math.floor(Math.random() * 1e6);
  // who stands where changes from race to race, the quick ones mostly in front
  const field = TEAMS.slice(0, RIVALS)
    .map((t, i) => ({
      name: t.name,
      color: t.a,
      num: t.num,
      fi: i + 1,
      k: i + Math.sin(seed * (i + 3)) * 2.4,
    }))
    .sort((a, b) => a.k - b.k)
    .map(({ k, ...r }) => (void k, r));
  g.race = new Race(T, {
    mode: S.mode,
    laps: S.laps,
    wet: S.look === 'rain' ? 1 : 0,
    level: S.level,
    player: {
      name: 'You',
      color: colorOf(0),
      num: S.num,
      aids: S.aids === 'on',
      auto: S.gears === 'auto',
      fi: 0,
    },
    rivals: race ? field : [],
    grid: { front: 1, middle: Math.ceil(COUNT / 2), back: COUNT }[S.grid],
    seed,
  });
  g.tape = new Tape(COUNT, { hz: HZ, minutes: LOW ? 6 : 15 });
  g.acc = 0;
  g.paused = false;
  g.follow = 0;
  g.saved = false;
  crowd = 0.2;
  for (const r of rigs) {
    r.settle();
    Object.assign(r, { heatF: 0, heatR: 0, dirt: 0, damage: 0 });
  }
  stances.forEach((s, i) => (s.gone = !g.race.cars.some((c) => c.fi === i)));
  const kind = S.look === 'rain' ? 'wet' : 'dry';
  laps = { kind, rows: [], old: store.best[kind], n: 0 };
  readCars(0.016);
  hud.start({
    cars: g.race.cars.map((c) => ({ fi: c.fi, name: nameOf(c.fi), color: colorOf(c.fi), player: !c.fi })),
    race,
    laps: S.laps,
  });
  world.place.lights(0);
  $('touch').classList.toggle('manual', S.gears === 'manual');
  cams.view = S.view;
  cams.cut();
  me.was = 0;
  show(null);
  input.arm();
  input.take();
  if (race && !CALM) mode('intro');
  else mode('race');
}
function readCars(dt) {
  for (const c of g.race.cars) rigs[c.fi].read(c, dt, g.acc, cur, c.fi * FIELDS);
}

/** The player's hands and feet, 240 times a second. */
function drive(c, dt) {
  if (c.ai) return;
  if (g.race.go && g.auto) return; // (tests drive on their own)
  const to = (v, w, k) => v + clamp(w - v, -k * dt, k * dt);
  if (input.kind === 'touch') {
    const t = input.touch;
    c.steerIn = to(c.steerIn, t.steer, 5.5);
    c.thr = to(c.thr, t.gas, 6);
    c.brk = to(c.brk, t.brake, 7);
    c.hand = t.hand;
  } else if (input.pad) {
    c.steerIn = to(c.steerIn, input.pad.steer, 7);
    c.thr = to(c.thr, input.pad.gas, 14);
    c.brk = to(c.brk, input.pad.brake, 14);
    c.hand = input.hand;
  } else {
    keysToPedals(c, input.keys, dt);
    c.hand = input.hand;
  }
}
function simulate(dt) {
  const R = g.race;
  const p = R.player;
  g.acc += dt;
  let n = 0;
  while (g.acc >= STEP && n++ < 60) {
    g.acc -= STEP;
    drive(p, STEP);
    R.step();
    /* the lap as it is driven, for the ghost and the difference to the best */
    if (
      R.go &&
      !p.done &&
      p.lap === laps.n &&
      (laps.rows.length ? R.t - p.lapT >= laps.rows.length / HZ : true)
    )
      laps.rows.push([p.x, rigs[0].y ?? p.y, p.z, p.yaw, p.dist - p.lap * T.length]);
    if (R.events.length) happen();
    // a new lap begins (also after the rolling one of a time attack, which tells nothing)
    if (p.lap !== laps.n) Object.assign(laps, { n: p.lap, rows: [] });
  }
  if (g.acc > STEP * 2) g.acc = 0;
}

/* ---------------- what happens in it ---------------- */
function happen() {
  const R = g.race;
  const p = R.player;
  const solo = S.mode === 'lap';
  for (const e of R.events.splice(0)) {
    if (e.type === 'light') {
      world.place.lights(e.n);
      if (!solo) {
        hud.lit(e.n);
        sound.light();
      }
    } else if (e.type === 'go') {
      world.place.lights(0);
      hud.lit(0, false);
      sound.go();
      hud.say(
        solo ? 'Out lap' : 'Go!',
        solo ? 'The clock starts at the line' : '',
        solo ? 3 : 1.2,
        solo ? 'small' : '',
      );
      crowd = 1;
    } else if (e.type === 'touch') {
      const mine = e.a === p || e.b === p;
      if (e.v > 2) {
        const [x, z] = [(e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2];
        V.set(x, e.a.roadY + 0.45, z);
        if (e.v > 3.5) fx.spark(V, e.a.vx, e.a.vz, e.v * 1.6);
        if (mine) g.touched = 1;
      }
    } else if (e.type === 'limits') {
      hud.say('Track limits', 'This lap won’t count as a best lap', 2.2, 'small');
      sound.bad();
    } else if (e.car === p && e.type === 'sector') {
      const old = laps.old;
      let diff = null;
      if (old) {
        const at = [0.36, 0.69, 1][e.n - 1] * T.length;
        const now = e.n === 3 ? null : R.t - p.lapT;
        if (now !== null) diff = now - timeAt(old.rows, at);
      }
      hud.sector(e.n, diff, e.best);
    } else if (e.car === p && e.type === 'lap') {
      const rows = laps.rows;
      const before = laps.old ? laps.old.t : Infinity;
      if (e.clean && store.lap(laps.kind, e.time, rows)) {
        laps.old = store.best[laps.kind];
        if (before < 1e6 || solo) {
          hud.say(
            clock(e.time),
            before < 1e6 ? `Your best lap yet, ${signed(e.time - before, 3)}` : 'Your first lap on the board',
            3,
            'small',
          );
          sound.good();
        }
      } else if (solo)
        hud.say(
          clock(e.time),
          e.clean ? `${signed(e.time - before, 3)} to your best` : 'Track limits: not counted',
          2.6,
          'small',
        );
      hud.newLap();
    } else if (e.type === 'finish' && e.car === p) {
      finish(e.place);
    }
    if (e.type === 'lap' && !solo && R.laps - e.n === 1 && e.car === p) hud.say('Last lap', '', 2, 'small');
  }
}
const V = new V3();
const W = new V3();
function finish(place) {
  const R = g.race;
  const p = R.player;
  // somebody else brings it home
  makeRival(p, { skill: 0.86, bold: 0.2, seed: 5 });
  p.mind.react = 0;
  p.ai = true;
  p.auto = true;
  store.races++;
  if (place === 1) store.wins++;
  store.save();
  hud.say(
    place === 1 ? 'You won!' : `P${place}`,
    place === 1 ? 'First across the line' : 'Across the line',
    4,
  );
  if (place <= 3) sound.good();
  crowd = place <= 3 ? 1.2 : 0.8;
  cams.cut();
  mode('done');
}
function results() {
  const R = g.race;
  const rows = R.results();
  const mine = rows.find((r) => !r.car.fi);
  const [a, b] = [mine.place, mine.up];
  $('resT').textContent = a === 1 ? 'You won' : `You finished P${a}`;
  $('resS').textContent =
    `${b > 0 ? `${b} ${b > 1 ? 'places' : 'place'} gained. ` : b < 0 ? `${-b} ${b < -1 ? 'places' : 'place'} lost. ` : ''}Best lap ${clock(mine.best)}.`;
  const fast = Math.min(...rows.map((r) => r.best));
  $('resB').textContent = '';
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.classList.toggle('me', !r.car.fi);
    const cell = (t, c) => {
      const d = document.createElement('td');
      d.textContent = t;
      if (c) d.className = c;
      tr.append(d);
      return d;
    };
    cell(String(r.place));
    const s = document.createElement('s');
    s.style.background = colorOf(r.car.fi);
    cell(nameOf(r.car.fi)).prepend(s);
    cell(r.place === 1 ? clock(r.total) : `+${r.gap.toFixed(r.car.done ? 3 : 1)}`, 'n');
    const q = cell(clock(r.best), 'n');
    if (r.best === fast) q.style.fontWeight = 800;
    $('resB').append(tr);
  }
}

/* ---------------- replay ---------------- */
const rep = { t: 0, on: true, rate: 1, tv: true };
function replay() {
  Object.assign(rep, { t: 0, on: true, rate: 1, tv: true });
  $('rPlay').textContent = 'Pause';
  $('rSlow').setAttribute('aria-pressed', 'false');
  $('rCam').textContent = 'TV cameras';
  fx.clear();
  g.follow = 0;
  cams.cut();
  show(null);
  mode('replay');
  world.place.lights(0);
}
function endReplay() {
  fx.clear();
  g.follow = 0;
  cams.cut();
  for (const r of rigs) r.settle();
  mode('results');
  show('results');
}
$('rPlay').onclick = () => {
  rep.on = !rep.on;
  $('rPlay').textContent = rep.on ? 'Pause' : 'Play';
};
$('rSlow').onclick = () => {
  rep.rate = rep.rate === 1 ? 0.25 : 1;
  $('rSlow').setAttribute('aria-pressed', String(rep.rate < 1));
};
const nextCam = () => {
  const i = rep.tv ? -1 : VIEWS.indexOf(cams.view);
  rep.tv = i + 1 >= VIEWS.length;
  if (!rep.tv) cams.view = VIEWS[i + 1];
  $('rCam').textContent = rep.tv ? 'TV cameras' : VIEW_NAMES[cams.view];
  cams.cut();
};
$('rCam').onclick = nextCam;
$('rCar').onclick = () => {
  for (let k = 1; k <= COUNT; k++) {
    const i = (g.follow + k) % COUNT;
    if (stances[i].gone) continue;
    g.follow = i;
    break;
  }
  hud.say('');
  cams.cut();
  $('rCar').textContent = nameOf(g.follow) === 'You' ? 'Your car' : nameOf(g.follow);
};
$('rEnd').onclick = endReplay;
$('rBar').oninput = () => {
  rep.t = (+$('rBar').value / 1000) * g.tape.length;
  fx.clear();
  cams.cut();
};

/* ================================ buttons ================================ */
const pause = (on) => {
  if (g.mode !== 'race' && g.mode !== 'intro') return;
  g.paused = on;
  sound.play(!on);
  show(on ? 'pause' : null);
  if (!on) input.arm();
};
const click = (id, f) => ($(id).onclick = () => (sound.wake(), sound.ui(), f()));
click('go', start);
click('resume', () => pause(false));
click('restart', start);
click('quit', toMenu);
click('again', start);
click('toMenu', toMenu);
click('watch', replay);
click('pauseBtn', () => pause(true));

function seg() {
  for (const box of document.querySelectorAll('.seg[data-k]'))
    for (const b of box.children)
      b.setAttribute('aria-pressed', String(String(S[box.dataset.k]) === b.dataset.v));
  for (const e of document.querySelectorAll('.only-race')) e.hidden = S.mode !== 'race';
  for (const e of document.querySelectorAll('.only-lap')) e.hidden = S.mode !== 'lap';
  [...$('paints').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === S.paint)));
  $('numV').textContent = S.num;
  $('go').textContent = S.mode === 'race' ? 'Go to the grid' : 'Drive out';
  record();
}
const NUMBERS = ['laps', 'design'];
DESIGNS.forEach((n, i) => {
  const b = document.createElement('button');
  b.dataset.v = i;
  b.textContent = n;
  $('designs').append(b);
});
PAINTS.forEach((p, i) => {
  const b = document.createElement('button');
  b.style.background = `linear-gradient(115deg, ${p.a} 62%, ${p.b} 62%)`;
  b.setAttribute('aria-label', p.name);
  b.title = p.name;
  b.onclick = () => ((S.paint = i), changed(true));
  $('paints').append(b);
});
let dye = 0;
function changed(car) {
  store.save();
  seg();
  if (!car) return;
  clearTimeout(dye);
  dye = setTimeout(() => fleet.repaint(0, paintOf()), 60);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.seg[data-k] button');
  if (!b) return;
  const k = b.parentElement.dataset.k;
  const old = S[k];
  S[k] = NUMBERS.includes(k) ? +b.dataset.v : b.dataset.v;
  sound.ui();
  if (k === 'picture') {
    S.weak = 0;
    store.save();
    // another kind of picture needs another world
    if ((S.picture === 'low') !== (LOW && !REAL.LOW) && !REAL.LOW && old !== S.picture)
      return location.reload();
    pace.ratio = Math.min(most(), devicePixelRatio || 1);
    world.setQuality(level());
    size();
  }
  if (k === 'shake') cams.calm = CALM || S.shake === 'off';
  if (k === 'look') {
    world.setLook(S.look);
    relight();
  }
  changed(k === 'design');
});
$('numDown').onclick = () => ((S.num = S.num > 1 ? S.num - 1 : 99), changed(true));
$('numUp').onclick = () => ((S.num = S.num < 99 ? S.num + 1 : 1), changed(true));
$('vol').value = Math.round(S.vol * 100);
$('vol').oninput = () => {
  S.vol = +$('vol').value / 100;
  sound.wake();
  sound.setVol(S.vol);
  store.save();
};
const tab = (id) => {
  for (const b of document.querySelectorAll('.tabs button'))
    b.setAttribute('aria-selected', String(b.dataset.tab === id));
  for (const p of document.querySelectorAll('.page')) p.hidden = p.dataset.page !== id;
  g.tab = id;
};
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => (sound.ui(), tab(b.dataset.tab));
addEventListener('pointerdown', () => sound.wake(), { capture: true });
addEventListener('keydown', () => sound.wake(), { capture: true });
addEventListener('blur', () => !DEBUG && pause(true));
const upright = matchMedia('(orientation: portrait)');
upright.addEventListener?.('change', () => upright.matches && input.kind === 'touch' && pause(true));
document.addEventListener('visibilitychange', () => document.hidden && !DEBUG && pause(true));
fingers(input, $('touch'));
if (TOUCH) input.kind = 'touch';
document.body.classList.toggle('fingers', TOUCH);

/* ---------------- menus with a controller ---------------- */
const reachable = (root) =>
  [...root.querySelectorAll('button, input, a')].filter((e) => e.offsetParent !== null);
function focusFirst(root) {
  const p = root.querySelector('.primary');
  if (p) p.focus();
}
function walk(way) {
  const root = screens.map($).find((s) => !s.hidden) || (g.mode === 'replay' ? $('replay') : null);
  if (!root) return;
  const at = document.activeElement;
  if (!root.contains(at) || at === document.body) return focusFirst(root);
  if (at.type === 'range' && (way === 'menu-left' || way === 'menu-right')) {
    at.value = +at.value + (way === 'menu-left' ? -5 : 5);
    at.oninput();
    return;
  }
  const a = at.getBoundingClientRect();
  const [ax, ay] = [a.x + a.width / 2, a.y + a.height / 2];
  let best = null;
  let bd = 1e9;
  for (const e of reachable(root)) {
    if (e === at) continue;
    const r = e.getBoundingClientRect();
    const [dx, dy] = [r.x + r.width / 2 - ax, r.y + r.height / 2 - ay];
    const [f, s] = {
      'menu-up': [-dy, dx],
      'menu-down': [dy, dx],
      'menu-left': [-dx, dy],
      'menu-right': [dx, dy],
    }[way];
    if (f < 6) continue;
    const d = f + Math.abs(s) * (way === 'menu-up' || way === 'menu-down' ? 0.35 : 4);
    if (d < bd) [bd, best] = [d, e];
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest' });
  }
}
function taps() {
  for (const t of input.take()) {
    const driving = g.mode === 'race' && !g.paused;
    if (t === 'mute') {
      S.vol = S.vol ? 0 : 0.8;
      sound.setVol(S.vol);
      $('vol').value = S.vol * 100;
      if (driving) hud.say(S.vol ? 'Sound on' : 'Sound off', '', 1, 'small');
      store.save();
    } else if (g.mode === 'intro' && !g.paused && t !== 'pause') mode('race');
    else if (t === 'pause') {
      if (g.mode === 'replay') endReplay();
      else pause(!g.paused);
    } else if (driving) {
      const p = g.race.player;
      if (t === 'camera') {
        cams.view = S.view = VIEWS[(VIEWS.indexOf(cams.view) + 1) % VIEWS.length];
        cams.cut();
        store.save();
        hud.say(VIEW_NAMES[cams.view], '', 1, 'small');
      } else if (t === 'up') p.ask = 1;
      else if (t === 'down') p.ask = -1;
      else if (t === 'reset' && g.race.go && g.race.t - (g.saved || -9) > 2) {
        g.saved = g.race.t;
        p.rescue();
        p.clean = false;
        rigs[0].settle();
        cams.cut();
      }
    } else if (g.mode === 'replay' && t === 'camera') nextCam();
    else if (t.startsWith('menu-')) walk(t);
    else if (t === 'ok' && document.activeElement && document.activeElement !== document.body)
      document.activeElement.click();
    else if (t === 'cancel' && g.paused) pause(false);
    else if (t === 'cancel' && g.mode === 'replay') endReplay();
  }
}

/* ================================ the loop ================================ */
let last = performance.now();
let slowRuns = 0;
let eased = false;
const flow = { dir: new V3(), k: 0 };
const eyeWas = new V3();
const eyeV = new V3();
const sideV = new V3();
const focus = new V3();
const heat = [0, 1, 2].map(() => ({ pos: new V3(), size: 1.1, k: 0 }));
const screen = { gear: 'N', rpm: 0, kmh: 0, time: '0:00.0', delta: '+0.00' };
const get = (fi, k) => cur[fi * FIELDS + F[k]];

/** From the numbers of the car we follow: how it is moving, for cameras and sound. */
function feel(dt) {
  const f = g.follow;
  const sp = get(f, 'speed');
  const yaw = get(f, 'yaw');
  me.vx = get(f, 'vx');
  me.vz = get(f, 'vz');
  me.vF = me.vx * Math.sin(yaw) + me.vz * Math.cos(yaw);
  if (dt > 0) {
    const w = clamp(wrapA(yaw - me.yaw) / dt, -3, 3);
    const k = Math.min(1, dt * 8);
    me.ax += (clamp((sp - me.speed) / dt, -25, 14) - me.ax) * k;
    me.ay += (clamp(w * me.vF, -22, 22) - me.ay) * k;
  }
  me.speed = sp;
  me.yaw = yaw;
  me.steer = get(f, 'steer');
  const surf = get(f, 'surf');
  let r = 0;
  for (let k = 0; k < 4; k++) {
    const s = Math.floor(surf / 8 ** k) % 8;
    r += s === 3 ? 1 : s === 2 ? 0.55 : s === 1 ? 0.5 : 0.02;
  }
  me.rough = (r / 4) * Math.min(1, sp / 25);
  const i = T.at(get(f, 's') + 14 + sp * 0.55);
  me.bend = T.K[i];
}

function frame(now) {
  requestAnimationFrame(frame);
  const gap = (now - last) / 1000;
  last = now;
  if (gap <= 0) return;
  tick(Math.min(gap, 0.2), gap);
}
function tick(dt, gap = dt) {
  input.read();
  taps();
  if (g.mode === 'load') return;
  g.since += g.paused ? 0 : dt;
  const run = g.paused ? 0 : dt;
  g.t += run;
  const R = g.race;
  const p = R && R.player;

  /* ---------- time goes on ---------- */
  let eye = run; // seconds that pass for what is seen
  if (g.mode === 'race' || g.mode === 'done' || g.mode === 'results') {
    if (run) simulate(run);
    readCars(run || 1e-4);
    if (R.go && run) g.tape.add(R.t, cur);
    hits();
  } else if (g.mode === 'replay') {
    const len = g.tape.length;
    const was = rep.t;
    if (rep.on) rep.t = Math.min(len, rep.t + dt * rep.rate);
    eye = Math.max(0, rep.t - was);
    if (rep.t >= len) rep.t = 0;
    g.tape.at(rep.t, cur);
    if (document.activeElement !== $('rBar') || rep.on) $('rBar').value = (rep.t / len) * 1000;
    $('rTime').textContent = clock(rep.t, 0);
  } else if (g.mode === 'intro') {
    readCars(run || 1e-4);
    // (whoever cannot wait puts a foot down)
    if (g.since > 3.4 || (g.since > 0.5 && !g.paused && (input.keys.g || input.hand || input.touched)))
      mode('race');
    input.touched = false;
  }
  for (let i = 0; i < COUNT; i++) {
    const s = stances[i];
    if (s.gone) continue;
    s.set(cur, i * FIELDS, eye, g.mode === 'replay' ? 0 : rigs[i].heave);
    s.lights = world.look.lamps;
    s.inside = false;
  }
  feel(eye);
  const st = stances[g.follow];

  /* ---------- where we look from ---------- */
  const look = input.look || input.padLook;
  if (g.mode === 'menu') {
    const wide = innerWidth > innerHeight * 1.05;
    const free = wide ? [Math.min(0.62, 430 / innerWidth), 0] : [0, 0.35];
    cams.round(st, g.t, free, g.tab === 'car' ? { from: 0.7, wide: 0.92 } : { from: 0.55 });
  } else if (g.mode === 'intro') cams.grid(st, clamp(g.since / 3.3, 0, 1));
  else if (g.mode === 'race' || (g.mode === 'replay' && !rep.tv)) {
    cams.back = look && g.mode === 'race';
    cams.ride(st, me, g.paused ? 0 : eye);
  } else cams.tv(st, me, eye, get(g.follow, 's'));
  st.inside = cams.inside;
  camera.updateMatrixWorld();
  if (eye > 0) eyeV.copy(camera.position).sub(eyeWas).divideScalar(eye);
  if (eyeV.length() > 110) eyeV.set(0, 0, 0); // (another camera, not a movement)
  eyeWas.copy(camera.position);
  world.wind = eyeV;

  /* ---------- what cars leave behind ---------- */
  const wet = !!world.look.wet;
  if (eye > 0 && g.mode !== 'menu') {
    for (let i = 0; i < COUNT; i++) {
      const s = stances[i];
      if (s.gone) continue;
      const d = s.pos.distanceTo(camera.position);
      // from the driver's seat what my own wheels throw up is behind me
      const near = clamp(1.25 - d / (LOW ? 70 : 130), 0, 1) * (s === st && cams.inside ? 0.25 : 1);
      fx.car(i, s, get(i, 'vx'), get(i, 'vz'), eye, near, wet);
    }
    pipes(eye);
  }
  fx.update(eye, stances);
  cockpit.g.visible = cams.inside;
  if (cams.inside) {
    screen.gear = gearName(g.follow);
    screen.rpm = get(g.follow, 'rpm');
    screen.kmh = me.speed * 3.6;
    screen.time = clock(p && R.go && g.mode === 'race' ? R.t - p.lapT : rep.t, 1);
    const d = delta();
    screen.delta = d === null ? '' : `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}`;
    cockpit.update(st.m, me.steer, screen);
  }
  ghost.update(
    g.mode === 'race' && S.mode === 'lap' && p.rolling ? laps.old : null,
    R ? R.t - p.lapT : 0,
    st.pos,
  );
  fleet.update(stances, camera.position);

  /* ---------- the picture ---------- */
  REAL.tick(run);
  const ahead = g.mode === 'menu' || cams.back ? 0 : 16;
  focus.set(st.pos.x + Math.sin(st.yaw) * ahead, st.pos.y, st.pos.z + Math.cos(st.yaw) * ahead);
  world.place.heat = crowd;
  if (mirror && cams.inside && mirror.n++ % 2 === 0) lookBack(st);
  world.update(camera, focus, g.t);
  draw(eye);
  if (!g.paused && document.visibilityState === 'visible') slowly(gap);

  /* ---------- over it, and what you hear ---------- */
  crowd = Math.max(noise(), crowd - dt * 0.16);
  if (g.mode === 'race' || g.mode === 'done') overlay(run);
  if (g.mode === 'done' && g.since > 4.5) {
    results();
    mode('results');
    show('results');
    g.table = 0;
  }
  if (
    g.mode === 'results' &&
    (g.table = (g.table || 0) + dt) > 1 &&
    !R.cars.every((c) => c.done && c.counted)
  ) {
    g.table = 0;
    for (const c of R.cars) c.counted = c.done;
    results();
  }
  hear(eye);
}
/** The stands are loudest where the cars are, and when it is close. */
function noise() {
  if (g.mode === 'menu') return 0.12;
  let k = 0.12;
  for (const s of world.place.stands) {
    const d = s.mid.distanceTo(stances[g.follow].pos);
    k = Math.max(k, 0.75 * (1 - clamp((d - 30) / 110, 0, 1)));
  }
  return k;
}
const gearName = (fi) => {
  const v = get(fi, 'gear');
  if (g.race && !g.race.go && g.mode === 'race') return 'N';
  return me.vF < -0.6 && fi === g.follow ? 'R' : String(v || 1);
};
function delta() {
  const p = g.race && g.race.player;
  if (g.mode !== 'race' || !laps.old || !g.race.go || p.done || (S.mode === 'lap' && !p.rolling)) return null;
  const d = p.dist - p.lap * T.length;
  return d < 30 ? null : g.race.t - p.lapT - timeAt(laps.old.rows, d);
}
function lookBack(st) {
  const c = mirror.cam;
  c.position.set(0, 1.0, -1.5).applyMatrix4(st.m);
  W.set(0, 0.9, -40).applyMatrix4(st.m);
  c.lookAt(W);
  world.sight(c);
  cockpit.g.visible = false;
  fx.clearView(true);
  const auto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(mirror.rt);
  renderer.render(scene, c);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = auto;
  fx.clearView(false);
  cockpit.g.visible = true;
}
let post = null;
const po = { sun: null, flow, heat, time: 0, grade: null, pan: cams.pan, rain: 0 };
function draw(dt, extra) {
  if (LOW) {
    if (extra && extra.order) return REAL.order(renderer, scene, camera);
    renderer.render(scene, camera);
    return;
  }
  if (!post) post = makePost(renderer, level() === 'high' ? 4 : 2);
  const L = world.look;
  const sp = me.speed;
  const riding = g.mode === 'race' || (g.mode === 'replay' && !rep.tv);
  flow.dir.set(me.vx, 0, me.vz);
  const l = flow.dir.length();
  if (l > 1) flow.dir.divideScalar(l);
  if (cams.back) flow.dir.negate();
  flow.k =
    riding && dt > 0 && !CALM ? clamp((sp - 14) / 70, 0, 1) * (cams.view === 'chase' ? 0.04 : 0.045) : 0;
  po.sun = world.shafts;
  po.time = g.t;
  po.grade = L.grade;
  po.rain = L.wet && riding ? (cams.inside ? 0.85 : 0.35) : 0;
  po.glass = cams.inside && cams.view === 'cockpit'; // (drops on the windscreen, not on the dash)
  po.pan = cams.pan;
  /* hot air behind the pipes of the three nearest */
  const by = [];
  for (let i = 0; i < COUNT; i++)
    if (!stances[i].gone) by.push([stances[i].pos.distanceToSquared(camera.position), i]);
  by.sort((a, b) => a[0] - b[0]);
  heat.forEach((h, k) => {
    h.k = 0;
    if (!by[k] || by[k][0] > 1600 || L.wet) return;
    const s = stances[by[k][1]];
    if (s.inside) return;
    // (over the road behind the car, so that its own tail stays straight)
    h.pos.set(0, 0.5, -3.5).applyMatrix4(s.m);
    h.size = 0.8;
    h.k = (0.1 + 0.2 * get(by[k][1], 'thr')) * clamp(by[k][0] / 60 - 0.5, 0, 1);
  });
  post.render(scene, camera, extra ? { ...po, ...extra } : po);
}
/** Fewer dots when frames come too slowly; next time a plainer world if that was not enough. */
function slowly(gap) {
  pace.tick(gap);
  if (LOW || S.picture !== 'auto' || g.mode !== 'race') return;
  if (pace.ratio <= 0.72 && gap > 1 / 28 && gap < 0.25) slowRuns++;
  else slowRuns = Math.max(0, slowRuns - 0.5);
  if (slowRuns > 240 && !eased) {
    eased = true;
    S.weak = Math.min(2, S.weak + 1);
    store.save();
    hud.say('This is a lot for your computer', 'Next time it starts with a lighter picture', 4, 'small');
  }
}

/* ---------------- knocks ---------------- */
function hits() {
  for (const c of g.race.cars) {
    const h = c.hit;
    c.hit = null;
    if (!h || h.v < 1) continue;
    const s = stances[c.fi];
    const d = s.pos.distanceTo(camera.position);
    const pan = panOf(s.pos);
    if (h.v > 2.4) {
      fleet.dent(c.fi, h.x, h.z, h.v);
      rigs[c.fi].damage = Math.min(1, rigs[c.fi].damage + h.v * 0.02);
    }
    V.set(h.x, 0.45, h.z).applyMatrix4(s.m);
    if (h.what === 'wall' && c.speed > 7) fx.spark(V, c.vx, c.vz, 3 + h.v * 2);
    if (h.v > 4) fx.burst(V, c.vx, c.vz, h.v);
    if (d < 90) sound.hit(h.v / (1 + d * 0.06), pan);
    if (!c.fi && g.mode === 'race') {
      cams.hit(h.v);
      input.rumble(h.v / 9, h.v / 5, 160);
    }
  }
}
const panOf = (at) => {
  sideV.setFromMatrixColumn(camera.matrixWorld, 0);
  W.copy(at).sub(camera.position);
  const l = W.length() || 1;
  return (W.dot(sideV) / l) * clamp(l / 4, 0, 1);
};
/** Gear changes and fuel that burns too late, heard and seen. */
const pipe = Array.from({ length: COUNT }, () => ({ gear: 1, thr: 0, hot: 0, wait: 0 }));
function pipes() {
  for (let i = 0; i < COUNT; i++) {
    if (stances[i].gone) continue;
    const q = pipe[i];
    const [gear, thr, rpm] = [get(i, 'gear'), get(i, 'thr'), get(i, 'rpm')];
    const d = stances[i].pos.distanceTo(camera.position);
    const mine = i === g.follow;
    if (gear !== q.gear) {
      const up = gear > q.gear;
      if (d < 60 && me.speed > 1) sound.shift(up, mine ? 1 / (1 + cams.far * 0.03) : 0.6 / (1 + d * 0.12));
      if (rpm > 5200 && Math.random() < (up ? 0.35 : 0.6)) fx.backfire(i, up ? 0.75 : 1.1);
    }
    q.hot = thr > 0.8 && rpm > 5600 ? 1 : q.hot;
    if (q.hot && thr < 0.15) {
      q.hot = 0;
      if (Math.random() < 0.75) {
        fx.backfire(i, 1.2);
        if (d < 60)
          for (let k = 0; k < 2 + Math.random() * 3; k++)
            sound.pop((mine ? 0.55 : 0.4) / (1 + d * 0.05), k * 0.06 + Math.random() * 0.05);
      }
    }
    q.gear = gear;
    q.thr = thr;
  }
}

/* ---------------- hearing it ---------------- */
const ear = { surf: [0, 0, 0, 0] };
function hear(dt) {
  if (!sound.on) return;
  if (g.mode === 'menu') return;
  const f = g.follow;
  const s = stances[f];
  const rate = (at, vx, vz) => {
    // what comes towards the ear sounds higher
    W.copy(at).sub(camera.position);
    const l = W.length();
    if (l < 2) return 1;
    W.divideScalar(l);
    const v = (vx - eyeV.x) * W.x + (vz - eyeV.z) * W.z;
    return clamp(1 / (1 + v / 343), 0.7, 1.45);
  };
  const slow = g.mode === 'replay' ? (rep.on ? (rep.rate < 1 ? 0.6 : 1) : 0) : 1;
  Object.assign(ear, {
    rpm: get(f, 'rpm') * (slow || 0.01),
    thr: slow ? get(f, 'thr') : 0,
    speed: slow ? me.speed : 0,
    cut: get(f, 'cut') > 0.5,
    squeal: slow ? get(f, 'squeal') : 0,
    surf: s.surf,
    rate: cams.inside || cams.far < 12 ? 1 : rate(s.pos, me.vx, me.vz),
  });
  const others = [];
  for (let i = 0; i < COUNT; i++) {
    if (i === f || stances[i].gone) continue;
    const at = stances[i].pos;
    const d = at.distanceTo(camera.position);
    if (d > 240) continue;
    others.push({
      id: i,
      rpm: get(i, 'rpm') * (slow || 0.01),
      thr: slow ? get(i, 'thr') : 0,
      dist: d,
      pan: panOf(at),
      rate: rate(at, get(i, 'vx'), get(i, 'vz')),
    });
  }
  others.sort((a, b) => a.dist - b.dist);
  sound.frame(ear, cams.inside, others, {
    wet: !!world.look.wet,
    crowd: clamp(crowd - 0.1, 0, 1),
    far: cams.far,
  });
}

/* ---------------- numbers on the screen ---------------- */
const dots = [];
let hint = 0;
function overlay(dt) {
  const R = g.race;
  const p = R.player;
  const order = R.order();
  dots.length = 0;
  for (const c of order.slice().reverse()) if (c.fi) dots.push({ x: c.x, z: c.z, color: colorOf(c.fi) });
  dots.push({ x: p.x, z: p.z, color: '#e5231b', me: true });
  const first = order[0];
  hud.frame(
    {
      t: R.go ? (p.done ? p.last : S.mode === 'lap' && !p.rolling ? 0 : R.t - p.lapT) : 0,
      lap: p.lap,
      out: !p.rolling && S.mode === 'lap',
      place: order.indexOf(p) + 1,
      order: order.map((c) => ({ fi: c.fi, gap: c.done && first.done ? c.total - first.total : c.gap })),
      dots,
      last: p.last,
      best: laps.old && laps.old.t < p.best ? laps.old.t : p.best,
      delta: delta(),
      kmh: p.speed * 3.6,
      gear: gearName(0),
      rpm: p.rpm,
      top: p.gear === 6 || p.auto,
      thr: p.thr,
      brk: p.brk,
      temps: p.wheels.map((w) => w.temp),
      tc: p.aids && (p.over > 0.6 || p.esc > 2500) && p.speed > 3,
      draft: p.draft,
    },
    dt,
  );
  $('touch').hidden = !(g.mode === 'race' && input.kind === 'touch');
  document.body.classList.toggle('fingers', input.kind === 'touch');
  hint += dt;
  $('keysHint').style.opacity = hint < 14 ? 1 : 0;
  if (g.mode !== 'race') return hud.warn('');
  // the wrong way, or stuck
  const lost = R.go && p.speed < 1.6 && (p.thr > 0.5 || p.brk > 0.5 || Math.abs(p.lat) > 8.5) && !p.done;
  g.stuck = lost ? (g.stuck || 0) + dt : 0;
  const key = input.kind === 'touch' ? 'Tap Reset' : input.kind === 'pad' ? 'Press Share' : 'Press R';
  hud.warn(p.wrong > 0.7 ? 'Wrong way' : g.stuck > 2.5 ? `${key} to get back on the road` : '');
  /* a controller feels the road */
  if (input.kind === 'pad' && dt > 0 && (g.buzz = (g.buzz || 0) + dt) > 0.09) {
    g.buzz = 0;
    if (me.rough > 0.08 || p.squeal > 0.25)
      input.rumble(me.rough * 0.7, Math.max(me.rough, p.squeal * 0.3), 110);
  }
}

/* ================================ ready ================================ */
await say(0.72, 'Warming the tyres');
seg();
tab('race');
await REAL.ready();
park();
relight();
g.mode = 'menu';
for (const s of stances) if (!s.gone) s.set(cur, 0, 0);
// everything that can appear is made ready now, so that nothing stutters later
{
  const all = [cockpit.g, ghost.g];
  for (const o of all) o.visible = true;
  cams.round(stances[0], 0);
  fleet.update(stances, camera.position);
  world.update(camera, stances[0].pos, 0);
  draw(0, { order: true });
  if (mirror) {
    renderer.setRenderTarget(mirror.rt);
    REAL.order(renderer, scene, mirror.cam);
    renderer.setRenderTarget(null);
  }
  await REAL.linked(renderer, (k) => say(0.75 + k * 0.23));
  for (const o of all) o.visible = false;
}
last = performance.now();
await say(1);
toMenu();
requestAnimationFrame(frame);
$('load').classList.add('off');
if (DEBUG)
  Object.assign(window, {
    g,
    post,
    draw,
    world,
    fleet,
    cams,
    S,
    store,
    sound,
    input,
    tick,
    start,
    toMenu,
    stances,
    rigs,
    cur,
    T,
    camera,
    renderer,
    me,
    hud,
    replay,
    results,
    fx,
    F,
    FIELDS,
    rep,
    pace,
    lerp,
  });
