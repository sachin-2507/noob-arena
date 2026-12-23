// Hill Bomb: a longboard, a mountain road and no brakes. This file holds the pieces together: loading a road, the
// screens, the camera and the loop. The ride is worked out in sim.js, the country in world.js, the people in rider.js.
import { ROADS, RIVALS, SHIRTS, HELMETS, WHEELS, MPH, LANE } from './data.js';
import { makeRoad, clamp, lerp, damp, sm } from './road.js';
import { Sim, autopilot } from './sim.js';
import { startWorld, makeWorld, GUST } from './world.js';
import { makePost } from './post.js';
import { makeRider, SOLID } from './rider.js';
import { makeTraffic, frame } from './traffic.js';
import { makeFx } from './fx.js';
import { makeInput, TOUCH } from './input.js';
import { hud, clock, num } from './hud.js';
import * as snd from './audio.js';
/* global REAL */

THREE.ColorManagement.legacyMode = false;
const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const params = new URLSearchParams(location.search);
const DEBUG = /^(localhost|127\.0\.0\.1|.*\.localhost)$/.test(location.hostname) && params.has('debug');
const PHONE = TOUCH && Math.min(screen.width, screen.height) < 900;

/* ================================ what is kept ================================ */
const KEY = 'hill-bomb-save';
const save = {
  road: 0,
  best: {}, // road id -> { time, score, place }
  points: 0,
  runs: 0,
  shirt: 'dawn',
  helmet: 'stripe',
  wheels: 'red',
  body: 'm',
  skin: 2,
  knows: { tuck: 0, slide: 0 },
  set: { sound: 0.8, quality: 'auto', metric: false, blur: true, rivals: true },
};
try {
  const old = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k in save)
    if (old[k] !== undefined && typeof old[k] === typeof save[k])
      save[k] = save[k] && typeof save[k] === 'object' ? { ...save[k], ...old[k] } : old[k];
  save.road = clamp(save.road | 0, 0, ROADS.length - 1);
} catch {
  /* a broken save starts afresh */
}
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* private window: nothing is kept */
  }
};

/* ================================ the picture ================================ */
const low = () => save.set.quality === 'low';
const usePost = () => !PHONE && !low();
const renderer = new THREE.WebGLRenderer({ antialias: !usePost(), powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = DEBUG;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
startWorld({
  aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  msaa: usePost() && renderer.capabilities.isWebGL2,
});
const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 9000);
let post = null;
function draw(scene, o = {}) {
  if (usePost()) {
    post ||= makePost(renderer) || {};
    if (post.render) {
      SOLID.value = 0;
      return post.render(scene, camera, o);
    }
  }
  SOLID.value = 1;
  renderer.setRenderTarget(null);
  if (o.order) return REAL.order(renderer, scene, camera);
  renderer.render(scene, camera);
}
const most = () => {
  const d = window.devicePixelRatio || 1;
  if (low()) return Math.min(1, d);
  if (save.set.quality === 'high') return Math.min(2, d);
  return Math.min(PHONE ? 1.5 : 1.6, d);
};
/**
 * Sharpness follows the frame rate: down a step when it is slow, and up again when it has been quick for a while.
 * If a step up turns out too much, it goes back and stays there.
 */
function governor(max, min) {
  const g = { ratio: Math.min(max, window.devicePixelRatio || 1), rest: 1 };
  const N = 90;
  let [sum, n, quick, since, tries] = [0, 0, 0, 99, 0];
  const set = (r) => {
    g.ratio = r;
    renderer.setPixelRatio(r);
    resize();
  };
  g.tick = (gap) => {
    if (gap > 0.25 || document.hidden) return 0; // a pause or a hiccup says nothing either
    if (g.rest > 0) return (g.rest -= gap); // just loaded: the first second says nothing
    sum += gap;
    if (++n < N && sum < 2) return 0; // (a slow device must not wait for that many frames)
    const mean = sum / n;
    sum = n = 0;
    since++;
    quick = mean < 1 / 56 ? quick + 1 : 0;
    if (mean > 1 / 48 && g.ratio > min) {
      if (since < 4) tries = 9;
      set(Math.max(min, g.ratio * 0.84));
    } else if (quick > 4 && g.ratio < max && tries < 3) {
      tries++;
      quick = since = 0;
      set(Math.min(max, g.ratio / 0.84));
    }
    return 0;
  };
  return g;
}
let gov = null;
function tune() {
  gov = governor(most(), PHONE ? 0.75 : 0.7);
  renderer.setPixelRatio(gov.ratio);
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
/** Upright phones see as much of the road's width as the others. */
function fov(v) {
  const a = camera.aspect;
  if (a >= 1.25) return v;
  const h = 2 * Math.atan(Math.tan((v * Math.PI) / 360) * 1.25);
  return Math.min(92, (2 * Math.atan(Math.tan(h / 2) / a) * 180) / Math.PI);
}

/* ================================ a road, loaded ================================ */
let stage = null; // { i, road, world, traffic, fx }
let me = null; // the player's figure
let others = [];
let sim = null;
let mode = 'boot'; // boot menu kit intro ride pause over result
let from = 'menu';
let T = 0;

const wear = (list, id) => list.find((x) => x.id === id) || list[0];
function dress() {
  const s = wear(SHIRTS, save.shirt);
  const h = wear(HELMETS, save.helmet);
  const next = makeRider({
    body: save.body,
    skin: save.skin,
    shirt: s.base,
    art: s.art,
    legs: '#33415a',
    helmet: h,
    wheels: wear(WHEELS, save.wheels).color,
  });
  if (me) me.dispose();
  me = next;
  if (stage) stage.world.scene.add(me.root);
}
function crew() {
  others = RIVALS.map((r) =>
    makeRider({
      body: r.body,
      skin: r.skin,
      shirt: r.shirt,
      legs: r.legs,
      helmet: { a: r.helmet[0], b: r.helmet[1], c: r.helmet[1] },
      wheels: r.wheels,
    }),
  );
}
const TIPS = [
  'Tuck on the straights, slide before the bend.',
  'Red on the map means slide. Amber means hold on.',
  'Three close passes in a row and everything counts double.',
  'The board shakes when you stand up too fast. Tuck to calm it.',
  'Long slides keep a chain alive.',
];
let loading = null;
async function load(i) {
  const def = ROADS[i];
  const boot = $('boot');
  $('bootName').textContent = stage || i ? def.name : 'Hill Bomb';
  $('bootText').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const bar = (k) => ($('bar').style.transform = `scaleX(${k})`);
  bar(0.02);
  boot.classList.remove('gone');
  await REAL.breathe();
  await REAL.breathe();
  if (stage) {
    me.root.removeFromParent();
    for (const o of others) o.root.removeFromParent();
    stage.fx.dispose();
    stage.traffic.dispose();
    stage.world.dispose();
    stage = null;
  }
  const road = makeRoad(def);
  let t = performance.now();
  const run = async (it, a, b) => {
    for (;;) {
      const n = it.next();
      if (n.done) return n.value;
      if (performance.now() - t > 24) {
        bar(lerp(a, b, n.value || 0));
        await REAL.breathe();
        t = performance.now();
      }
    }
  };
  const world = await run(makeWorld({ renderer, road, low: low() || PHONE }), 0.04, 0.7);
  const traffic = await run(makeTraffic(world.scene), 0.7, 0.78);
  const fx = makeFx(world.scene, { dust: road.look.dust.map((v) => v * 2.2) });
  if (!me) dress();
  await REAL.breathe();
  if (!others.length) crew();
  world.scene.add(me.root);
  for (const o of others) world.scene.add(o.root);
  await REAL.ready();
  bar(0.84);
  stage = { i, road, world, traffic, fx };
  demo();
  step(0.016, true);
  renderer.toneMappingExposure = world.exposure;
  // everything the road will ever need is made and sent to the graphics card now, not in the middle of a bend
  const hid = [];
  world.scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints) return;
    hid.push([o, o.visible, o.frustumCulled]);
    o.frustumCulled = false;
    o.visible = true;
  });
  const cars = traffic.all?.filter((c) => !c.root.visible) || [];
  for (const c of cars) c.root.visible = true;
  try {
    draw(world.scene, { order: true });
    await REAL.linked(renderer, (k) => bar(0.84 + k * 0.14));
    draw(world.scene, { sun: world.shafts, grade: world.look.grade, tiny: true });
  } catch (e) {
    console.warn('shaders', e);
  }
  for (const c of cars) c.root.visible = false;
  for (const [o, v, f] of hid) {
    o.visible = v;
    o.frustumCulled = f;
  }
  bar(1);
  gap0 = 0;
}
/** One at a time: a second press while a road loads waits for the first. */
function bring(i) {
  loading = (loading || Promise.resolve()).then(() => (stage && stage.i === i ? null : load(i)));
  return loading;
}

/* ================================ the camera ================================ */
const cam = {
  d: LANE,
  roll: 0,
  fov: 60,
  dist: 4.2,
  h: 1.5,
  look: new V3(),
  shake: 0,
  t: 0,
  cut: true,
  side: 1,
};
const [v1, v2, v3] = [0, 0, 0].map(() => new V3());
const m4 = new THREE.Matrix4();
const jit = (t, a) =>
  Math.sin(t * 13.7 + a) * 0.5 + Math.sin(t * 23.1 + a * 2.3) * 0.32 + Math.sin(t * 41.3 + a * 5.1) * 0.18;

function chase(dt) {
  const r = sim.me;
  const { road } = stage;
  const cut = cam.cut;
  const go = (k, to, rate) => (cam[k] = cut ? to : damp(cam[k], to, rate, dt));
  const k = clamp(r.v / 30);
  const bail = r.state === 'bail';
  const sl = r.slide;
  go('d', r.d * 0.86 + Math.sin(r.a) * 2.2 + 0.1, 4.2);
  go('dist', bail ? 5.2 : 3.15 + k * 0.45 - sl * 0.2 + (r.state === 'done' ? 1 : 0), 4);
  go('h', bail ? 2.0 : 1.55 - r.tuck * 0.1 - sl * 0.3, 5);
  go('roll', clamp((r.grip || 0) / 9.8, -1.2, 1.2) * 0.075, 3.6);
  go('fov', 52 + k * k * 19 + r.tuck * k * 4 - sl * 2, 3);
  const s = Math.max(1, r.s - cam.dist);
  road.pos(s, cam.d, v1);
  camera.position.copy(v1);
  camera.position.y += cam.h;
  // eyes on the road past the rider, a little into the bend
  road.pos(r.s + 12, cam.d * 0.55 + r.d * 0.12, v2);
  v2.y += 0.95 - sl * 0.2;
  if (bail) {
    road.pos(r.s, r.d, v3);
    v3.y += 0.6;
    v2.lerp(v3, 0.45);
  }
  if (cut) cam.look.copy(v2);
  else cam.look.lerp(v2, 1 - Math.exp(-16 * dt));
  aim(r, k, dt);
}
function aim(r, k, dt) {
  cam.t += dt;
  cam.shake = Math.max(0, cam.shake - dt * 1.7);
  camera.lookAt(cam.look);
  const a = 0.0011 * k + 0.0032 * k ** 4 + (r.wob || 0) ** 2 * 0.011 + cam.shake ** 2 * 0.045;
  camera.rotateX(jit(cam.t, 0) * a);
  camera.rotateY(jit(cam.t, 9) * a);
  camera.rotateZ(cam.roll + jit(cam.t, 4) * a * 1.4);
  lens(cam.fov);
}
function lens(f) {
  const want = fov(f);
  if (Math.abs(camera.fov - want) > 0.02) {
    camera.fov = want;
    camera.updateProjectionMatrix();
  }
}
/** Round the rider: turn (0 behind, PI in front), out, up, aimed at height. */
function orbit(turn, out, up, high, f, dt) {
  const r = sim.me;
  const { road } = stage;
  road.pos(r.s, r.d, v1);
  const th = road.th(r.s) + turn;
  v2.set(v1.x + Math.sin(th) * out, 0, v1.z + Math.cos(th) * out);
  // (never inside the hill)
  const along = Math.cos(turn) * out;
  const y = road.y(clamp(r.s - along, 1, road.len - 1));
  const g = Math.max(y, stage.world.field.height(v2.x, v2.z));
  camera.position.set(v2.x, Math.max(g + 0.35, lerp(v1.y, y, 0.6) + up), v2.z);
  cam.look.set(v1.x, v1.y + high, v1.z);
  cam.roll = 0;
  cam.fov = f;
  aim(r, clamp(r.v / 30) * 0.4, dt);
}
const shift = (k) => {
  // the figure stands clear of the writing on the left
  if (k > 0 && camera.aspect > 1.25)
    camera.setViewOffset(
      1000 * camera.aspect,
      1000,
      -1000 * camera.aspect * k,
      0,
      1000 * camera.aspect,
      1000,
    );
  else if (camera.aspect <= 1.25 && k > 0)
    camera.setViewOffset(1000 * camera.aspect, 1000, 0, 1000 * k, 1000 * camera.aspect, 1000);
  else if (camera.view) camera.clearViewOffset();
};

/* ================================ every frame ================================ */
const waiting = { steer: 0, tuck: 0, slide: 0, side: 1, push: 0, wob: 0, grip: 0, v: 0, state: 'wait', t: 0 };
let v0 = 0;
const q0 = new THREE.Quaternion();
const UP = new V3(0, 1, 0);
function stand(fig, r, dt) {
  frame(stage.road, r.s, r.d, m4);
  fig.root.position.setFromMatrixPosition(m4);
  fig.root.quaternion.setFromRotationMatrix(m4).multiply(q0.setFromAxisAngle(UP, r.a || 0));
  // off the tarmac the ground is not where the road would be
  const out = Math.abs(r.d) - 4.6;
  if (out > 0)
    fig.root.position.y = lerp(
      fig.root.position.y,
      stage.world.field.height(fig.root.position.x, fig.root.position.z),
      clamp(out / 0.7),
    );
  if (dt >= 0) fig.update(dt, r);
}
const sound = { on: false, v: 0, slide: 0, tuck: 0, off: false, down: false, car: null, place: 'wind' };
const carS = { d: 0, pan: 0 };

function step(dt, first) {
  const { road, world, traffic, fx } = stage;
  const quietly = mode === 'intro';
  /* the ride */
  if (mode === 'ride' || mode === 'over' || mode === 'result') {
    const o = AUTO && mode === 'ride' ? autopilot(sim) : input.read();
    sim.step(dt, o);
    if (mode === 'ride') learn(o, dt);
  } else if (mode === 'menu' || mode === 'kit' || mode === 'boot') {
    sim.step(dt, autopilot(sim, { skill: 0.94 }));
    if (sim.me.s > road.finish - 60) demo();
  } else if (quietly) sim.stepCars(dt);
  const r = sim.me;
  events();
  /* figures */
  if (r.state !== 'bail') v0 = r.v;
  stand(me, quietly ? Object.assign(waiting, { s: r.s, d: r.d, a: 0 }) : Object.assign(r, { v0 }), dt);
  for (let i = 0; i < others.length; i++) {
    const o = others[i];
    const q = sim.rivals[i];
    const near = q && Math.abs(q.s - r.s) < 240 && q.s > r.s - 30;
    o.root.visible = !!near;
    if (near) stand(o, quietly ? { ...q, state: 'wait', v: 0 } : q, dt);
  }
  traffic.sync(sim.cars, road, dt);
  /* what they leave behind */
  if (!first && !quietly) {
    fx.wheels(dt, {
      key: 'me',
      root: me.root,
      board: me.board,
      slide: r.state === 'bail' ? 0 : r.slide,
      v: r.v,
      off: r.state === 'bail' ? 0 : Math.abs(r.d) - 4.2,
    });
    for (let i = 0; i < others.length; i++) {
      const q = sim.rivals[i];
      if (q && others[i].root.visible && q.s - r.s < 90)
        fx.wheels(dt, {
          key: `r${i}`,
          root: others[i].root,
          board: others[i].board,
          slide: q.slide,
          v: q.v,
          off: 0,
          light: true,
        });
    }
    if (r.state === 'bail' && r.v > 3) {
      dustT += dt * r.v * 1.6;
      road.pos(r.s, r.d, v1);
      v1.y += 0.12;
      for (; dustT > 1; dustT--) fx.cloud(v1, 1);
    }
  }
  renderer.getDrawingBufferSize(buf);
  fx.step(dt, buf.y);
  road.pos(r.s, r.d, v1);
  GUST.value.set(v1.x, v1.y, v1.z, clamp(r.v / 22));
  /* the camera */
  view(dt);
  world.update(camera, r.s, dt);
  /* the sound */
  let c = null;
  for (const o of sim.cars) {
    const d = Math.hypot(o.s - r.s, o.d - r.d);
    if (!c || d < c.d) {
      c = carS;
      c.d = d;
      c.pan = clamp((o.d - r.d) / 5, -1, 1) * clamp(1.4 - Math.abs(o.s - r.s) / 24);
    }
  }
  Object.assign(sound, {
    on: mode === 'ride' || mode === 'over',
    v: r.v,
    slide: r.state === 'ride' || r.state === 'done' ? r.slide : 0,
    tuck: r.tuck,
    off: r.state === 'ride' && Math.abs(r.d) > 4.35,
    down: r.state === 'bail',
    car: c,
    place: world.look.sound,
  });
  snd.hear(sound);
}
let dustT = 0;
const buf = new THREE.Vector2();

function view(dt) {
  if (mode === 'ride') {
    shift(0);
    chase(dt);
  } else if (mode === 'intro') {
    // round from the side to the place it rides from
    const k = sm(0, 1, clamp(T / 2.3));
    shift(0);
    cam.cut = true;
    chase(dt);
    if (k < 1) {
      v3.copy(camera.position);
      const q = camera.quaternion.clone();
      const f = camera.fov;
      orbit(lerp(2.5, 0.25, k), lerp(4.4, 4.6, k), lerp(0.7, 1.5, k), 0.95, 46, 0);
      camera.position.lerp(v3, k ** 3);
      camera.quaternion.slerp(q, k ** 3);
      camera.fov = lerp(camera.fov, f, k ** 3);
      camera.updateProjectionMatrix();
    }
  } else if (mode === 'over') {
    shift(0);
    if (T < 1.1) chase(dt);
    else orbit(lerp(0.2, 2.2, sm(1.1, 4.5, T)) * cam.side, 5, 1.4, 0.9, 50, dt);
  } else if (mode === 'result') {
    shift(0.17);
    orbit((2.2 + T * 0.05) * cam.side, 4.4, 1.2, 0.9, 46, dt);
  } else if (mode === 'kit') {
    shift(0.19);
    orbit(0.35 + T * 0.42, 3.1, 1.25, 0.85, 42, dt);
  } else {
    // behind the menu: a few places to watch from
    shift(0.17);
    const n = Math.floor(T / 8) % 3;
    const u = (T % 8) / 8;
    if (n === 0) orbit(lerp(-0.55, -0.15, u), 4.6, lerp(1.7, 1.2, u), 0.85, 52, dt);
    else if (n === 1) orbit(lerp(3.6, 3.95, u), 4.4, 0.85, 0.85, 50, dt);
    else orbit(lerp(1.35, 0.9, u), 4.9, 1.0, 0.85, 50, dt);
  }
  cam.cut = false;
}

const WHY = {
  wobble: ['Speed wobble', 'Tuck or slide to steady the board'],
  off: ['Off the road', 'Slide sooner, the verge grabs the wheels'],
  car: ['Into a wagon', 'Go round them, not through'],
};
function events() {
  const list = sim.events;
  if (!list.length) return;
  sim.events = [];
  const { fx, road } = stage;
  const live = mode === 'ride' || mode === 'over';
  for (const e of list) {
    if (e.t === 'bail') {
      road.pos(sim.me.s, sim.me.d, v1);
      v1.y += 0.2;
      frame(road, sim.me.s, sim.me.d, m4);
      v2.setFromMatrixColumn(m4, 2).multiplyScalar(e.v);
      fx.cloud(v1, 14);
      fx.sparks(v1, v2, 16);
      fx.marks.lift();
      cam.shake = 1;
      if (navigator.vibrate && live && input.kind === 'touch') navigator.vibrate([60, 40, 90]);
    }
    if (!live) continue;
    if (e.t === 'points') {
      hud.pop(`+${num(e.pts * e.mult)}`, e.label);
      if (e.up) hud.up();
      snd.play.points(e.mult);
    } else if (e.t === 'bail') {
      hud.pop(...WHY[e.why], true);
      snd.play.crash(e.why === 'car');
    } else if (e.t === 'whoosh') {
      snd.play.whoosh(e.side, clamp(1.15 - e.gap / 3.4, 0.12));
      if (e.gap < 1.4) cam.shake = Math.max(cam.shake, 0.42);
    } else if (e.t === 'honk') snd.play.honk(0);
    else if (e.t === 'bump') {
      snd.play.bump();
      cam.shake = Math.max(cam.shake, 0.4);
    } else if (e.t === 'slide' && e.ft > 60) save.knows.slide++;
    else if (e.t === 'finish') finish(e);
  }
}

/* ---------- a word in the ear, until it is no longer needed ---------- */
const SAY = {
  keys: {
    steer: '<kbd>A</kbd> <kbd>D</kbd> to steer',
    tuck: 'Hold <kbd>W</kbd> to tuck and go faster',
    slide: 'Sharp bend: hold <kbd>Space</kbd> to slide',
  },
  pad: {
    steer: 'Left stick to steer',
    tuck: 'Hold <kbd>A</kbd> to tuck and go faster',
    slide: 'Sharp bend: hold <kbd>X</kbd> to slide',
  },
  touch: {
    steer: 'Slide your left thumb to steer',
    tuck: 'Hold Tuck to go faster',
    slide: 'Sharp bend: hold Slide',
  },
};
let tucked = 0;
function learn(o, dt) {
  const r = sim.me;
  const { road } = stage;
  const say = SAY[input.kind];
  if (o.tuck) tucked += dt;
  if (tucked > 1.5 && !save.knows.tuck) save.knows.tuck = 1;
  let h = '';
  if (r.state === 'ride') {
    let k = 0;
    for (let q = 4; q < r.v * 1.7; q += 6) k = Math.max(k, Math.abs(road.k(r.s + q)));
    if (k > 0.016 && r.v > 13 && save.knows.slide < 3) h = say.slide;
    else if (sim.time < 5 && save.runs < 2) h = say.steer;
    else if (k < 0.004 && r.v > 9 && !save.knows.tuck) h = say.tuck;
  }
  hud.hint(h);
}

/* ================================ screens ================================ */
const SCREENS = ['menu', 'kit', 'help', 'settings', 'pause', 'result'];
function open(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  const riding = !id && ['intro', 'ride', 'over'].includes(mode);
  $('hud').hidden = !(riding || id === 'pause' || (mode === 'pause' && id));
  $('touch').hidden = !(riding && input.kind === 'touch' && mode !== 'over');
  document.body.classList.toggle('touch', input.kind === 'touch');
  input.live = riding;
  if (!riding) input.clear();
  if (id) {
    const f = $(id).querySelector('.go');
    if (f && input.kind !== 'touch') f.focus({ preventScroll: true });
    $(id).scrollTop = 0;
  } else if (document.activeElement) document.activeElement.blur();
}
function demo() {
  sim = new Sim(stage.road, { seed: 5 + Math.floor(Math.random() * 90), rivals: false, warm: true });
  sim.me.s = stage.road.start + 60 + Math.random() * stage.road.len * 0.5;
  sim.me.v = 15;
  sim.cars = [];
  cam.cut = true;
  me.snap();
  stage.fx.clear();
}
function menu() {
  mode = 'menu';
  T = 0;
  if (stage) demo();
  roads();
  open('menu');
}
const DOT = ['gold', 'silver', 'bronze'];
const medal = (def, t) => def.medals.findIndex((m) => t <= m);
function roads() {
  $('roads').replaceChildren(
    ...ROADS.map((def, i) => {
      const b = document.createElement('button');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(i === save.road));
      const best = save.best[def.id];
      const m = best ? medal(def, best.time) : -1;
      const add = (tag, txt, cls, to = b) => {
        const e = document.createElement(tag);
        if (txt) e.textContent = txt;
        if (cls) e.className = cls;
        to.append(e);
        return e;
      };
      add('b', def.name);
      add('small', def.place);
      const s = add('span');
      if (best) {
        if (m >= 0) add('i', '', `dot ${DOT[m]}`, s);
        s.append(clock(best.time));
        add('small', ` ${num(best.score)} pts`, '', s);
      } else add('small', `Gold ${clock(def.medals[0])}`, '', s);
      b.onclick = () => {
        const same = save.road === i;
        save.road = i;
        keep();
        roads();
        $('roads').children[i].focus({ preventScroll: true });
        snd.play.tap();
        if (same && stage && stage.i === i) return;
      };
      b.ondblclick = start;
      return b;
    }),
  );
}
let busy = false;
async function start() {
  if (busy) return;
  busy = true;
  try {
    snd.unlock();
    if (!stage || stage.i !== save.road) {
      open('');
      mode = 'boot';
      await bring(save.road);
      $('boot').classList.add('gone');
    }
    ride();
  } finally {
    busy = false;
  }
}
function ride() {
  const { road } = stage;
  sim = new Sim(road, { seed: 1 + Math.floor(Math.random() * 1e6), rivals: save.set.rivals });
  if (DEBUG && params.has('at')) sim.me.s = road.start + +params.get('at');
  mode = 'intro';
  gov.rest = 1;
  T = 0;
  tucked = 0;
  cam.cut = true;
  cam.shake = 0;
  cam.side = Math.random() > 0.5 ? 1 : -1;
  me.snap();
  for (const o of others) o.snap();
  stage.fx.clear();
  const b = save.best[road.def.id];
  hud.reset(b && b.time, save.set.metric);
  open('');
  gap0 = 0;
}
function finish(e) {
  mode = 'over';
  T = 0;
  hud.hint('');
  open('');
  const def = stage.road.def;
  const old = save.best[def.id];
  const better = !old || e.time < old.time;
  hud.pop(clock(e.time), better && old ? 'New best' : save.set.rivals ? place(e.place) : 'Finish');
  snd.play.finish(save.set.rivals ? e.place : 1);
  save.best[def.id] = {
    time: better ? e.time : old.time,
    score: Math.max(sim.score, old ? old.score : 0),
    place: Math.min(e.place, old ? old.place : 9),
  };
  const was = save.points;
  save.points += Math.round(sim.score);
  save.runs++;
  keep();
  /* what to say about it */
  const m = medal(def, e.time);
  $('resRoad').textContent = save.set.rivals
    ? `${def.name}. ${place(e.place)} of ${RIVALS.length + 1}`
    : def.name;
  $('resTime').textContent = clock(e.time);
  const md = $('resMedal');
  md.replaceChildren();
  if (m >= 0) {
    const i = document.createElement('i');
    i.className = `dot ${DOT[m]}`;
    md.append(i, `${['Gold', 'Silver', 'Bronze'][m]}${better && old ? ', your best yet' : ''}`);
  } else md.append(`Bronze is ${clock(def.medals[2])}`);
  const b = sim.best;
  const met = save.set.metric;
  const rows = [
    ['Score', num(sim.score)],
    ['Top speed', `${Math.round(b.speed * (met ? 1.60934 : 1))} ${met ? 'km/h' : 'mph'}`],
    [
      'Longest slide',
      b.slide > 1 ? `${Math.round(b.slide * (met ? 0.3048 : 1))} ${met ? 'm' : 'ft'}` : 'None',
    ],
    ['Close passes', String(b.passes)],
    ['Falls', String(b.bails)],
  ];
  $('resStats').replaceChildren(...rows.flatMap(([a, c]) => [tag('dt', a), tag('dd', c)]));
  const fresh = [...SHIRTS, ...HELMETS, ...WHEELS].filter((x) => x.at > was && x.at <= save.points);
  $('resUnlock').textContent = fresh.length ? `New in your kit: ${fresh.map((x) => x.name).join(', ')}` : '';
}
const tag = (t, x) => Object.assign(document.createElement(t), { textContent: x });
const place = (n) => `${n}${['th', 'st', 'nd', 'rd'][n] || 'th'}`;

function pause() {
  if (mode === 'pause') {
    if (!$('pause').hidden) resume();
    return;
  }
  if (mode !== 'ride' && mode !== 'intro') return;
  from = mode;
  mode = 'pause';
  open('pause');
  snd.sleep(true);
}
function resume() {
  if (mode !== 'pause') return;
  mode = from;
  snd.sleep(false);
  open('');
  gap0 = 0;
}
function kit() {
  mode = 'kit';
  T = 0;
  open('kit');
  rows();
}
function rows() {
  const next = [...SHIRTS, ...HELMETS, ...WHEELS]
    .filter((x) => x.at > save.points)
    .sort((a, b) => a.at - b.at)[0];
  $('kitPoints').textContent = next
    ? `${num(save.points)} points earned. ${next.name} opens at ${num(next.at)}.`
    : `${num(save.points)} points earned. Everything is open.`;
  const row = (name, list, now, color, pick) => {
    const d = document.createElement('div');
    d.className = 'kitrow';
    const in0 = document.createElement('div');
    for (const x of list) {
      const b = document.createElement('button');
      const i = document.createElement('i');
      i.style.setProperty('--c', color(x));
      const shut = x.at > save.points && !DEBUG;
      b.append(i, shut ? num(x.at) : x.name);
      if (shut) b.setAttribute('aria-label', `${x.name}, opens at ${num(x.at)} points`);
      b.disabled = shut;
      b.setAttribute('aria-pressed', String(x.id === now));
      b.onclick = () => {
        pick(x.id);
        keep();
        dress();
        snd.play.tap();
        rows();
      };
      in0.append(b);
    }
    d.append(tag('h3', name), in0);
    return d;
  };
  const SK = ['#f0cdb4', '#deac88', '#c08a62', '#8d5c3c', '#5b3a28'].map((c, id) => ({
    id,
    name: ['Fair', 'Light', 'Tan', 'Brown', 'Deep'][id],
    c,
    at: 0,
  }));
  $('kitRows').replaceChildren(
    row(
      'Shirt',
      SHIRTS,
      save.shirt,
      (x) => x.base,
      (id) => (save.shirt = id),
    ),
    row(
      'Helmet',
      HELMETS,
      save.helmet,
      (x) => `linear-gradient(90deg, ${x.a} 38%, ${x.b} 38% 62%, ${x.a} 62%)`,
      (id) => (save.helmet = id),
    ),
    row(
      'Wheels',
      WHEELS,
      save.wheels,
      (x) => x.color,
      (id) => (save.wheels = id),
    ),
    row(
      'Rider',
      [
        { id: 'm', name: 'Him', at: 0 },
        { id: 'f', name: 'Her', at: 0 },
      ],
      save.body,
      () => SK[save.skin].c,
      (id) => (save.body = id),
    ),
    row(
      'Skin',
      SK,
      save.skin,
      (x) => x.c,
      (id) => (save.skin = id),
    ),
  );
}

/* ---------- settings ---------- */
function seg(id, opts, get, set) {
  const box = $(id);
  const paint = () =>
    [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === get())));
  box.replaceChildren(
    ...opts.map(([v, name]) => {
      const b = tag('button', name);
      b.onclick = () => {
        set(v);
        keep();
        paint();
        snd.play.tap();
      };
      return b;
    }),
  );
  paint();
}
const S = save.set;
seg(
  'setQuality',
  [
    ['auto', 'Auto'],
    ['high', 'High'],
    ['low', 'Low'],
  ],
  () => S.quality,
  (v) => ((S.quality = v), tune()),
);
seg(
  'setUnits',
  [
    [false, 'mph'],
    [true, 'km/h'],
  ],
  () => S.metric,
  (v) => ((S.metric = v), ($('unit').textContent = v ? 'km/h' : 'mph')),
);
seg(
  'setBlur',
  [
    [true, 'On'],
    [false, 'Off'],
  ],
  () => S.blur,
  (v) => (S.blur = v),
);
seg(
  'setRivals',
  [
    [true, 'On'],
    [false, 'Off'],
  ],
  () => S.rivals,
  (v) => (S.rivals = v),
);
$('setSound').value = S.sound;
$('setSound').oninput = (e) => {
  S.sound = +e.target.value;
  snd.setVolume(S.sound);
  keep();
};
const HELP = {
  keys: [
    ['Steer', 'A D or ← →'],
    ['Tuck', 'W or ↑'],
    ['Slide', 'Space, S or ↓'],
    ['Pause', 'Esc'],
    ['Start again', 'R'],
  ],
  pad: [
    ['Steer', 'Left stick'],
    ['Tuck', 'A or RT'],
    ['Slide', 'X or LT'],
    ['Pause', 'Start'],
  ],
  touch: [
    ['Steer', 'Left thumb, side to side'],
    ['Tuck', 'Tuck button'],
    ['Slide', 'Slide button'],
  ],
};
let back = 'menu';
function sheet(id) {
  back = SCREENS.find((s) => !$(s).hidden) || 'menu';
  if (id === 'help')
    $('keys').replaceChildren(...HELP[input.kind].flatMap(([a, b]) => [tag('dt', a), tag('dd', b)]));
  open(id);
}
for (const b of document.querySelectorAll('[data-back]'))
  b.onclick = () => {
    if (mode === 'kit') return menu();
    open(back);
  };
const on = (id, f) =>
  ($(id).onclick = () => {
    snd.unlock();
    snd.play.tap();
    f();
  });
on('btnGo', start);
on('btnKit', kit);
on('btnHelp', () => sheet('help'));
on('btnSet', () => sheet('settings'));
on('btnPSet', () => sheet('settings'));
on('btnResume', resume);
on('btnAgain', () => {
  snd.sleep(false);
  ride();
});
on('btnRetry', ride);
on('btnQuit', () => {
  snd.sleep(false);
  menu();
});
on('btnMenu', menu);
on('btnNext', () => {
  save.road = (save.road + 1) % ROADS.length;
  keep();
  start();
});
$('btnPause').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  pause();
});

/* ---------- arrows and a gamepad move through the screens ---------- */
function move(dx, dy) {
  const s = SCREENS.find((x) => !$(x).hidden);
  if (!s) return false;
  const all = [...$(s).querySelectorAll('button:not([disabled]), input')];
  const now = document.activeElement;
  if (!all.includes(now)) {
    all[0]?.focus();
    return true;
  }
  const a = now.getBoundingClientRect();
  const c = [a.left + a.width / 2, a.top + a.height / 2];
  let best = null;
  for (const e of all) {
    if (e === now) continue;
    const b = e.getBoundingClientRect();
    const x = clamp(c[0], b.left, b.right) - c[0];
    const y = clamp(c[1], b.top, b.bottom) - c[1];
    const far = x * dx + y * dy;
    if (far < 4) continue;
    const score = far + Math.abs(dx ? y : x) * 2.4;
    if (!best || score < best[0]) best = [score, e];
  }
  if (best) {
    best[1].focus();
    best[1].scrollIntoView({ block: 'nearest' });
  }
  return true;
}
addEventListener('keydown', (e) => {
  if (e.target.type === 'range' && /Left|Right/.test(e.code)) return;
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
  if (d && !input.live && move(...d)) e.preventDefault();
});

const input = makeInput({
  pause() {
    if (mode === 'kit') return menu();
    if (!$('settings').hidden || !$('help').hidden) return open(back);
    pause();
  },
  restart() {
    if (mode === 'ride' || mode === 'over') ride();
  },
  kind() {
    document.body.classList.toggle('touch', input.kind === 'touch');
    $('touch').hidden = !(input.live && input.kind === 'touch');
  },
});
addEventListener('resize', resize);
addEventListener('blur', () => !AUTO && pause());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!AUTO) pause();
    snd.sleep(true);
  } else if (mode !== 'pause') snd.sleep(false);
});
for (const e of ['pointerdown', 'keydown']) addEventListener(e, snd.unlock, { capture: true });
document.addEventListener('contextmenu', (e) => e.preventDefault());
/* the graphics card was taken away (a sleeping laptop, too many tabs): start clean, nothing is lost but this run */
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  mode = 'boot';
  $('bootText').textContent = 'The graphics card took a break. One moment…';
  $('boot').classList.remove('gone');
  setTimeout(() => location.reload(), 1200);
});

/* ================================ the loop ================================ */
const AUTO = DEBUG && params.has('auto');
const flow = { dir: new V3(), k: 0 };
let gap0 = 0;
let counted = 0;
function tick(now) {
  requestAnimationFrame(tick);
  if (!gap0) {
    gap0 = now;
    return;
  }
  const gap = (now - gap0) / 1000;
  gap0 = now;
  if (!stage || mode === 'boot') return;
  if (mode === 'pause') {
    const p = (input.read(), input.pad);
    if (p) padMenu(p);
    return;
  }
  if (gap <= 0) return;
  const dt = Math.min(gap, 0.1);
  T += dt;
  if (mode === 'intro') {
    const n = 3 - Math.floor(T / 0.75);
    if (n !== counted) {
      counted = n;
      if (n > 0) {
        hud.count(String(n));
        snd.play.tick(false);
      }
    }
    if (T >= 2.25) {
      mode = 'ride';
      T = 0;
      counted = 0;
      sim.on = true;
      hud.count('');
      snd.play.tick(true);
      snd.play.push();
    }
  } else if (mode === 'over' && T > 3.4) {
    mode = 'result';
    T = 0;
    open('result');
  }
  step(dt);
  if (!$('hud').hidden) hud.show(sim, save.set.metric, dt);
  if (mode !== 'ride' && mode !== 'intro') {
    if (mode !== 'over' && mode !== 'result') input.read();
    if (input.pad) padMenu(input.pad);
  }
  paint();
  gov.tick(gap);
}
function paint() {
  const { world, road } = stage;
  const r = sim.me;
  const th = road.th(r.s) + r.a * 0.6;
  const gr = road.grade(r.s);
  flow.dir.set(-Math.sin(th), -gr, -Math.cos(th)).normalize();
  flow.k =
    save.set.blur && (mode === 'ride' || mode === 'over' || mode === 'menu')
      ? clamp(r.v / 30) ** 1.3 * 0.17
      : 0;
  renderer.toneMappingExposure = world.exposure;
  draw(world.scene, { sun: world.shafts, flow, time: performance.now() / 1000, grade: world.look.grade });
}
function padMenu(p) {
  if (p.up) move(0, -1);
  if (p.dn) move(0, 1);
  if (p.lf) move(-1, 0);
  if (p.rt) move(1, 0);
  if (p.ok && document.activeElement?.click && document.activeElement !== document.body)
    document.activeElement.click();
  if (p.back) {
    if (mode === 'kit') menu();
    else if (!$('settings').hidden || !$('help').hidden) open(back);
  }
}

if (DEBUG)
  window.HB = {
    get sim() { return sim; },
    get stage() { return stage; },
    get me() { return me; },
    get mode() { return mode; },
    get gov() { return gov; },
    renderer, camera, cam, save, draw, start, ride, menu, kit, input, THREE,
    /** Runs the ride on by hand (a hidden tab gets no frames): seconds, then one picture. */
    run(sec, how) {
      for (let t = 0; t < sec; t += 1 / 60) {
        T += 1 / 60;
        if (mode === 'intro') { mode = 'ride'; sim.on = true; hud.count(''); }
        if (how) Object.assign(sim.me, how);
        step(1 / 60);
      }
      if (!$('hud').hidden) hud.show(sim, save.set.metric, 1 / 60);
      paint();
      return { mode, s: Math.round(sim.me.s), d: +sim.me.d.toFixed(2), v: Math.round(sim.me.v * MPH), st: sim.me.state, t: +sim.time.toFixed(1), score: Math.round(sim.score), place: sim.place() };
    },
  }; // prettier-ignore

snd.setVolume(S.sound);
tune();
if (DEBUG && params.has('road')) save.road = +params.get('road');
requestAnimationFrame(tick);
bring(save.road).then(
  () => {
    $('boot').classList.add('gone');
    if (AUTO) ride();
    else menu();
  },
  (e) => {
    console.error(e);
    $('bootText').textContent = 'This road would not load. Reload the page to try again.';
  },
);
