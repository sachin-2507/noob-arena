// The game as a whole: loading, the menu, a ride from start to finish, and what is on screen meanwhile.
import { makeBody } from './body.js';
import { makeCamera } from './camera.js';
import { MODES, RIVALS, RUNS, WARDROBE } from './data.js';
import { BLANK, makeField, makePilot, makeRider } from './game.js';
import { makeInput } from './input.js';
import { KITS } from './kit.js';
import { MEDALS, clock, keepClose, makeSlide, medalFor, nth, placeOf } from './modes.js';
import { clamp, damp, lerp, sm } from './noise.js';
import { openSave } from './save.js';
import { makeSound } from './sound.js';
import { LEVELS, makeWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const S = openSave();
const D = S.d;
const sound = makeSound();
const input = makeInput(document);
const BODY = document.body;
if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';

let W = null;
let M = null;
let F = null;
let me = null;
let eye = null;
let rivals = [];
let slide = null;
let stage = ''; // the run that is built
let screen = 'load';
let mode = D.mode;
let t = 0;
let count = 0;
let over = 0;
let fade = 0;
const run = () => RUNS.find((r) => r.id === D.run) || RUNS[0];

/* ---------------- how fine a picture ---------------- */
const phone = matchMedia('(pointer: coarse)').matches;
const guess = () => D.set.found ?? (phone ? ((navigator.hardwareConcurrency || 4) >= 8 ? 2 : 1) : 3);
const gov = { slow: 0, fast: 0, wait: 3, ema: 16, cap: LEVELS.length - 1 };
/** Watches how long pictures take, and steps the quality down (soon) or up (carefully). */
function govern(ms, dt) {
  // (a window in the background gets a picture now and then: that says nothing about the device)
  if (D.set.level !== 'auto' || document.hidden || ms > 250) return;
  if (gov.wait > 0) return void (gov.wait -= dt);
  gov.ema += (Math.min(ms, 80) - gov.ema) * 0.06;
  gov.slow = gov.ema > 21 ? gov.slow + dt : Math.max(0, gov.slow - dt);
  gov.fast = gov.ema < 17.4 && gov.work < 6 ? gov.fast + dt : 0;
  if (gov.slow > 1.6 && W.level > 0) {
    gov.cap = W.level - 1;
    W.quality(W.level - 1);
  } else if (gov.fast > 9 && W.level < Math.min(gov.cap, phone ? 2 : 4)) W.quality(W.level + 1);
  else return;
  Object.assign(gov, { slow: 0, fast: 0, wait: 2.5, ema: 16 });
  D.set.found = W.level;
  S.keep();
}

/* ---------------- screens ---------------- */
const sheets = ['home', 'kit', 'how', 'set', 'pause', 'end'];
let back = 'home';
function show(name) {
  screen = name;
  BODY.dataset.screen = name;
  for (const s of sheets)
    $(s).hidden = s !== name && !(s === 'home' && ['how', 'set'].includes(name) && back === 'home');
  $('home').inert = name !== 'home';
  input.live = name === 'ride';
  const first = $(name)?.querySelector?.('.go');
  if (first && input.kind !== 'touch') first.focus({ preventScroll: true });
  if (name === 'ride' && document.activeElement) document.activeElement.blur();
}
const open = (name) => {
  if (['home', 'pause', 'end'].includes(screen)) back = screen;
  show(name);
};
const medalDot = (m) => (m ? `${MEDALS[m]} medal` : '');
function paintHome() {
  $('modeLine').textContent = MODES.find((m) => m.id === mode).line;
  $('modes').innerHTML = MODES.map(
    (m) =>
      `<button type="button" role="radio" data-mode="${m.id}" aria-checked="${m.id === mode}">${m.name}</button>`,
  ).join('');
  $('runs').innerHTML = RUNS.map((r) => {
    const b = D.best[`${r.id}.${mode}`];
    const small = b ? (mode === 'free' ? r.place : medalDot(b.m) || best(mode, b.v)) : r.place;
    return `<button type="button" role="radio" data-run="${r.id}" aria-checked="${r.id === D.run}"><b>${r.name}</b><small>${small}</small></button>`;
  }).join('');
}
const best = (m, v) =>
  m === 'race'
    ? clock(v)
    : m === 'tricks'
      ? `${v.toLocaleString('en')} points`
      : m === 'slide'
        ? `${Math.round(v * 100)}% down`
        : '';
function paintKits() {
  const n = S.medals();
  $('kitLine').textContent = n
    ? `${n} ${n === 1 ? 'medal' : 'medals'} so far. Medals open new outfits.`
    : 'Win medals in races, avalanches and trick runs to open more.';
  $('kits').innerHTML = WARDROBE.map(([k, need]) => {
    const c = KITS[k].in;
    const ok = n >= need;
    return `<button type="button" role="radio" data-kit="${k}" aria-checked="${k === D.kit}" ${ok ? '' : 'disabled'}><i>${[0, 1, 2, 4, 10].map((i) => `<s style="background:${c[i]}"></s>`).join('')}</i>${KITS[k].name}<small>${ok ? (k === D.kit ? 'Wearing it' : 'Ready') : `${need} ${need === 1 ? 'medal' : 'medals'}`}</small></button>`;
  }).join('');
}
const HOW = {
  touch: [
    ['Left thumb', 'Drag sideways to carve. Push up to tuck and go faster, pull down to brake.'],
    ['Jump', 'Hold to crouch, let go to pop. The longer you hold, the higher you fly.'],
    ['In the air', 'Drag sideways to spin, up or down to flip. Let go before you land.'],
    ['Grab', 'In the air the jump button grabs the board. The way your thumb points picks the grab.'],
    ['Boost', 'Tricks, deep carves and close calls fill the bar. Hold Boost to spend it.'],
  ],
  keys: [
    ['← →  or  A D', 'Carve. In the air: spin.'],
    ['↑  or  W', 'Tuck to go faster. In the air: front flip.'],
    ['↓  or  S', 'Brake. In the air: back flip.'],
    ['Space', 'Hold to crouch, let go to jump. In the air: grab the board. An arrow key picks the grab.'],
    ['Shift', 'Boost. Tricks, deep carves and close calls fill the bar.'],
    ['Esc', 'Pause.'],
  ],
  pad: [
    ['Left stick', 'Carve. In the air: spin and flip.'],
    ['A', 'Hold to crouch, let go to jump. In the air: grab.'],
    ['Right trigger', 'Tuck to go faster.'],
    ['Left trigger', 'Brake.'],
    ['X or RB', 'Boost. Tricks, deep carves and close calls fill the bar.'],
    ['Start', 'Pause.'],
  ],
};
const paintHow = () =>
  ($('howList').innerHTML = HOW[input.kind].map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join(''));
function paintSet() {
  $('sFx').value = D.set.fx;
  $('sMusic').value = D.set.music;
  $('sLevel').value = D.set.level;
  $('sShake').checked = D.set.shake;
  $('sSwap').checked = D.set.swap;
}
function applySet() {
  sound.vol.fx = D.set.fx;
  sound.vol.music = D.set.music;
  sound.levels();
  BODY.dataset.swap = D.set.swap ? '1' : '0';
}

/* ---------------- getting a mountain ready ---------------- */
const bar = (k, text) => {
  $('loadBar').style.transform = `scaleX(${k})`;
  if (text) $('loadText').textContent = text;
};
let building = null;
async function build() {
  const r = run();
  if (stage === r.id) return;
  screen = 'load';
  BODY.dataset.screen = 'load';
  if (me) {
    me = null;
    rivals = [];
  }
  $('load').classList.remove('gone');
  bar(stage ? 0 : 0.5, r.name);
  await new Promise((ok) => setTimeout(ok, stage ? 260 : 0));
  stage = '';
  M = await W.stage(r, (k) => bar(stage ? k : 0.5 + k * 0.45));
  F = makeField(M);
  eye = makeCamera(W.cam, M);
  stage = r.id;
  line('free');
  // draw once from here and there, so that nothing has to be prepared while riding
  for (const s of [40, M.L * 0.45, 10]) {
    me.r.place(s, 0, 5);
    eye.cut();
    W.spray.burst(me.r.x, me.r.y, me.r.z, 0, 0, 0, 1);
    frame(1 / 60);
    await new Promise((ok) => setTimeout(ok));
  }
  W.spray.clear();
  W.land.clear();
  bar(1);
  $('load').classList.add('gone');
  setTimeout(() => $('load').classList.add('veil'), 800);
}

const person = (kit, o, fine) => {
  const r = makeRider(M, F, o);
  const fig = W.join(kit, { fine });
  const body = makeBody(W, r, fig, o.who || 0);
  return { r, fig, body, pilot: null };
};
/** Everybody at the start. */
function line(m) {
  for (const p of [me, ...rivals]) if (p) W.drop(p.fig);
  rivals = [];
  slide = null;
  me = person(D.kit, { lane: m === 'race' ? 1.4 : 0, s: 6 }, true);
  if (m === 'race')
    rivals = RIVALS.map((q, i) => {
      const p = person(q.kit, { lane: [-4.4, -1.6, 4.4][i], s: 6, name: q.name, who: i + 1 }, false);
      p.pilot = makePilot(M, F, p.r, q);
      p.r.lead = q.lead;
      return p;
    });
  if (m === 'slide') slide = makeSlide();
  W.land.clear();
  W.spray.clear();
  eye.cut();
  for (const p of [me, ...rivals])
    for (let i = 0; i < 30; i++) p.body.update(1 / 30, t, { quiet: true, still: true });
}
async function drop() {
  sound.start();
  sound.click();
  await (building ||= build().finally(() => (building = null)));
  if (!M) return;
  mode = D.mode;
  BODY.dataset.mode = mode;
  line(mode);
  count = mode === 'free' ? 0.7 : 3.4;
  over = 0;
  fade = 0;
  lastWay = '';
  sayHint('');
  for (const id of ['toast', 'big']) $(id).textContent = '';
  $('way').innerHTML =
    `<s></s>${rivals.map((p) => `<s style="background:${KITS[RIVALS.find((q) => q.name === p.r.name).kit].in[0]}"></s>`).join('')}${slide ? '<s class="snow"></s>' : ''}`;
  hudWas = {};
  show('ride');
  if (D.rides < 3) teach();
}
let way = 0;
async function home() {
  mode = D.mode;
  if (stage !== D.run) {
    await (building ||= build().finally(() => (building = null)));
  } else line('free');
  // waiting for you: board across the slope, looking down the valley
  way = me.r.yaw;
  me.r.yaw = way - 1.22;
  fade = 0;
  paintHome();
  show('home');
}

/* ---------------- what the screen says ---------------- */
let hudWas = {};
const set = (id, v, f) => {
  if (hudWas[id] === v) return;
  hudWas[id] = v;
  f(v);
};
const text = (el) => (v) => (el.textContent = v);
const El = {
  place: $('place').querySelector('b'),
  nth: $('place').querySelector('i'),
  score: $('score').querySelector('b'),
  combo: $('score').querySelector('i'),
  chase: $('chase').querySelector('b'),
  flow: $('flow').querySelector('s'),
};
let lastWay = '';
let shown = 0;
function hud(dt) {
  const r = me.r;
  set('air', r.air ? '1' : '0', (v) => (BODY.dataset.air = v));
  if (mode === 'free') return;
  set('flow', Math.round(r.flow * 100), (v) => (El.flow.style.transform = `scaleX(${v / 100})`));
  if (mode === 'race') {
    const p = placeOf(
      r,
      rivals.map((q) => q.r),
    );
    set('place', p, text(El.place));
    set('nth', nth(p), text(El.nth));
  } else if (mode === 'tricks') {
    shown = damp(shown, r.score, 9, dt);
    if (r.score - shown < 6) shown = r.score;
    set('score', Math.round(shown).toLocaleString('en'), text(El.score));
    set('combo', r.combo > 1 ? `×${r.combo}` : '', text(El.combo));
  } else {
    set('chase', Math.max(0, Math.round(slide.gap)), text(El.chase));
    set('near', slide.gap < 22, (v) => $('chase').classList.toggle('near', v));
  }
  const all = [r, ...rivals.map((q) => q.r)].map((q) => clamp(q.s / (M.L - 40)));
  if (slide) all.push(clamp(slide.s / (M.L - 40)));
  const now = all.map((k) => (k * 100).toFixed(1)).join();
  if (now !== lastWay) {
    lastWay = now;
    [...$('way').children].forEach((e, i) => (e.style.left = `${(all[i] * 100).toFixed(1)}%`));
  }
}
let toastT = 0;
function toast(name, extra = '') {
  const d = document.createElement('div');
  d.textContent = name;
  if (extra) {
    const s = document.createElement('small');
    s.textContent = extra;
    d.append(s);
  }
  $('toast').replaceChildren(d);
  toastT = 1.8;
}
function shout(s) {
  const d = document.createElement('div');
  d.textContent = s;
  $('big').replaceChildren(d);
}
let hintT = 0;
function sayHint(s, sec = 4.5) {
  $('hint').classList.toggle('on', !!s);
  if (s) $('hint').textContent = s;
  hintT = s ? sec : 0;
}
let lesson = 0;
function teach() {
  lesson = 1;
}
const LESSON = {
  touch: [
    'Drag left or right with your left thumb to carve',
    'Hold Jump, then let go to pop',
    'In the air, drag to spin or flip, and hold Grab',
    'Let go before you touch the snow',
  ],
  keys: [
    'Arrow keys carve left and right',
    'Hold Space, then let go to pop',
    'In the air, arrows spin and flip, Space grabs',
    'Let go before you touch the snow',
  ],
  pad: [
    'The left stick carves',
    'Hold A, then let go to pop',
    'In the air, the stick spins and flips, A grabs',
    'Let go before you touch the snow',
  ],
};
function lessons() {
  if (!lesson || hintT > 0) return;
  const at = [0, 14, 95, 160, 290];
  if (lesson > 4) return void (lesson = 0);
  if (me.r.s > at[lesson]) (sayHint(LESSON[input.kind][lesson - 1], 4.4), lesson++);
}

/* ---------------- a ride ---------------- */
const f = new THREE.Vector3();
const wish = { ...BLANK };
function live(e, p, mine) {
  p.body.react(e);
  const far = mine ? 1 : clamp(1 - Math.hypot(p.r.x - me.r.x, p.r.z - me.r.z) / 30);
  if (!mine) {
    if (far > 0.4 && e.type === 'land') sound.land(clamp(e.into / 14) * far * 0.5, p.r.ice > 0.4);
    return;
  }
  const r = p.r;
  if (e.type === 'land') {
    const k = clamp(e.into / 13);
    sound.land(k, r.ice > 0.4);
    if (D.set.shake) eye.shake(k * 0.75);
    if (k > 0.2) input.rumble(k, 60 + 160 * k);
  } else if (e.type === 'off') e.popped && sound.pop(clamp(e.up / 6));
  else if (e.type === 'trick') {
    if (mode !== 'free' || !['Close Call', 'Deep Carve'].includes(e.name)) {
      const small = e.pts < 90 && mode !== 'tricks';
      if (!small) toast(e.name, mode === 'tricks' ? `+${e.pts}` : e.clean < 1 ? 'sketchy' : '');
    }
    if (e.pts > 150) sound.good(e.pts > 600 ? 2 : 1);
  } else if (e.type === 'bail') {
    sound.fall();
    if (D.set.shake) eye.shake(1);
    input.rumble(1, 260);
  } else if (e.type === 'brush') sound.brush();
  else if (e.type === 'knock') {
    sound.knock(e.kind === 'rock');
    if (D.set.shake) eye.shake(clamp(e.hit / 9));
    input.rumble(0.7, 120);
  }
}
let grabWas = '';
function ride(dt, c, moving) {
  const steps = Math.max(1, Math.ceil(dt * 120 - 0.2));
  const h = dt / steps;
  if (moving) {
    if (rivals.length)
      keepClose(
        rivals.map((p) => p.r),
        me.r,
      );
    for (const p of [me, ...rivals]) {
      const w = p === me ? c : p.r.done ? { ...BLANK, brake: true } : p.pilot(dt, p.r);
      p.r.tucking = w.tuck;
      p.r.braking = w.brake;
      for (let i = 0; i < steps; i++) p.r.step(w, h);
    }
    // shoulder to shoulder: nobody stands inside anybody
    for (const p of rivals) {
      const [dx, dz] = [me.r.x - p.r.x, me.r.z - p.r.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 0.001 && Math.abs(me.r.y - p.r.y) < 1.5 && me.r.down <= 0 && p.r.down <= 0) {
        const k = (0.95 - d) * 6;
        me.r.vx += (dx / d) * k * dt * 10;
        p.r.vx -= (dx / d) * k * dt * 10;
      }
    }
  }
  for (const p of [me, ...rivals]) {
    for (const e of p.r.events) live(e, p, p === me);
    p.r.events.length = 0;
    p.body.update(dt, t, { still: !moving, quiet: !moving });
    if (p !== me) {
      const d = Math.hypot(p.r.x - W.cam.position.x, p.r.z - W.cam.position.z);
      p.fig.near(d < 11, d < 260);
    }
  }
  if (me.r.grab !== grabWas) {
    if (me.r.grab) sound.grab();
    grabWas = me.r.grab;
  }
}
/** The avalanche in snow. Its middle is behind you, out of sight; but two arms run ahead of it down the sides,
 *  and the nearer it comes the further they reach past you. */
let roll = 0;
function tumble(dt) {
  const k = slide.danger;
  if (k <= 0.02) return;
  const R = Math.random;
  const reach = Math.max(4, slide.gap + lerp(-16, 24, sm(0.3, 0.92, k)));
  roll += dt * (14 + 64 * k) * LEVELS[W.level].spray;
  for (; roll > 1; roll--) {
    const f = R() ** 0.75; // 0 at the middle of the front, 1 at the tip of an arm
    const s = slide.s + f * reach;
    const side = (R() < 0.5 ? -1 : 1) * (lerp(1, 6.5, f) + R() ** 1.4 * lerp(20, 9, f));
    const x = me.r.x + side;
    const y = M.ground(x, -s);
    const big = lerp(3.4, 1.7, f) * (0.7 + 0.9 * R());
    const v = slide.v * (0.95 + 0.35 * R());
    const down = ((M.ground(x, -s - 3) - y) / 3) * v;
    const vx = (R() - 0.5) * 5 - Math.sign(side) * 1.2;
    W.spray.cloud(x, y + big * 0.3, -s, vx, down + 1 + 3 * R(), -v, big, 0.9 + 0.9 * R(), 0.9);
    for (let i = 0; i < 3; i++)
      W.spray.lump(
        x + (R() - 0.5) * 2,
        y + 0.4 + R(),
        -s + (R() - 0.5) * 3,
        vx + (R() - 0.5) * 6,
        down + 2 + 5 * R(),
        -v * (0.9 + 0.5 * R()),
        0.03 + 0.13 * R() * R(),
        0.7 + 0.8 * R(),
      );
  }
  if (D.set.shake) eye.shake(k * k * 0.3);
}

function finish() {
  const r = me.r;
  D.rides++;
  const part = clamp(r.s / (M.L - 40));
  const place =
    mode === 'race'
      ? placeOf(
          r,
          rivals.map((p) => p.r),
        )
      : 0;
  const o = { place, done: r.done && !slide?.caught, part, score: r.score };
  const medal = medalFor(run(), mode, o);
  let kicker = run().name;
  let title = 'What a line';
  const list = [];
  let got = null;
  const before = S.medals();
  if (mode === 'race') {
    title = place === 1 ? 'You won' : `${place}${nth(place)} place`;
    got = S.result(D.run, mode, r.time, medal, true);
    list.push(['Time', clock(r.time)], ['Best time', clock(D.best[`${D.run}.race`].v)]);
  } else if (mode === 'slide') {
    title = o.done ? 'You outran it' : 'Buried';
    got = S.result(D.run, mode, o.done ? 1 : part, medal);
    list.push(['Way down', `${Math.round((o.done ? 1 : part) * 100)}%`]);
    if (o.done) list.push(['Closest it came', `${Math.max(0, Math.round(slide.near))} m`]);
  } else if (mode === 'tricks') {
    title = r.score.toLocaleString('en');
    kicker = 'Trick Run';
    got = S.result(D.run, mode, r.score, medal);
    const next = run().medals.tricks[medal];
    list.push(
      ['Best trick', `+${r.best.toLocaleString('en')}`],
      ['Best run', D.best[`${D.run}.tricks`].v.toLocaleString('en')],
    );
    if (next) list.push([`${MEDALS[medal + 1]} from`, next.toLocaleString('en')]);
  } else S.result(D.run, mode, 1, 0);
  list.push(['Top speed', `${Math.round(r.top * 3.6)} km/h`], ['Falls', String(r.bails)]);
  if (got?.better) kicker = 'Your best yet';
  $('endKicker').textContent = kicker;
  $('endTitle').textContent = title;
  const opened = WARDROBE.filter(([, n]) => n > before && n <= S.medals()).map(([k]) => KITS[k].name);
  $('endMedal').innerHTML = medal
    ? `<i class="m${medal}"></i><span>${MEDALS[medal]}${opened.length ? `. New outfit: ${opened.join(', ')}` : ''}</span>`
    : '';
  $('endList').innerHTML = list.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  $('eNext').textContent = `Next: ${RUNS[(RUNS.indexOf(run()) + 1) % RUNS.length].name}`;
  S.keep();
  if (medal || o.done) sound.good(2);
  show('end');
}

/** One picture. */
function frame(dt) {
  if (!me || !W.M) return;
  t += dt;
  const r = me.r;
  const riding = screen === 'ride';
  const c = input.read(dt, r.air);
  if (toastT > 0) toastT -= dt;
  if (hintT > 0) {
    hintT -= dt;
    if (hintT <= 0) sayHint('');
  }
  if (riding || screen === 'end') {
    let moving = count <= 0;
    if (count > 0 && riding) {
      const n = Math.ceil(count - 0.4);
      count -= dt;
      const now = Math.ceil(count - 0.4);
      if (mode !== 'free' && now !== n && now >= 0) {
        shout(now ? String(now) : 'Go');
        sound.count(!now);
      }
      if (count <= 0) moving = true;
      if (mode !== 'free' && count < 0.4) moving = true;
    }
    if (screen === 'end' || over > 0) Object.assign(wish, BLANK, { brake: true });
    else Object.assign(wish, c);
    ride(dt, wish, moving);
    if (slide && moving && !slide.caught) {
      if (!r.done) slide.step(dt, r);
      tumble(dt);
      if (slide.caught) {
        r.fall(1, 'slide');
        over = 0.01;
      }
    }
    if (riding) {
      hud(dt);
      if (moving) lessons();
      if (r.done && over === 0) over = 0.01;
      if (over > 0) {
        over += dt;
        fade = slide?.caught ? sm(0, 0.9, over) * 0.92 : 0;
        if (over > (slide?.caught ? 1.4 : 1.7)) finish();
      }
    } else fade = damp(fade, 0, 1.2, dt);
    eye.follow(r, me.body.hips, dt, D.set.shake ? t : 0, { back: 1 });
  } else {
    // the menu: standing at the top, looking out over the valley
    me.body.update(dt, t, { quiet: true, still: true });
    const cam = W.cam;
    const tall = cam.aspect < 1;
    const kit = screen === 'kit';
    const a = way + (kit ? 2.75 : 0.5) + 0.13 * Math.sin(t * 0.13);
    const d = kit ? (tall ? 4.6 : 3.7) : tall ? 5.4 : 4.3;
    const h = me.body.hips;
    // the rider stands in the free part of the screen
    const aside = tall ? 0 : kit ? 0.8 : -0.95;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    cam.position.set(h.x - Math.sin(a) * d + cx * aside, 0, h.z + Math.cos(a) * d + cz * aside);
    cam.position.y = Math.max(
      M.ground(cam.position.x, cam.position.z) + 0.5,
      h.y + (kit ? 0.25 : 0.72) + 0.06 * Math.sin(t * 0.21),
    );
    f.set(h.x + cx * aside, h.y + (tall ? (kit ? -0.62 : -0.75) : kit ? 0 : 0.2), h.z + cz * aside);
    cam.lookAt(f);
    const fov = tall ? 56 : 42;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
  W.cam.getWorldDirection(f);
  W.spray.update(dt, W.cam.position, f, riding || screen === 'end' ? 1 : 0.7);
  W.spray.pass(riding ? r.vx : 0, riding ? r.vy : 0, riding ? r.vz : 0);
  sound.ride(r, slide && riding ? slide.danger : 0, riding || screen === 'end');
  sound.play(riding ? clamp(0.2 + r.speed / 60 + (r.combo - 1) * 0.1) : 0.12);
  W.draw(me.body.hips, {
    time: t,
    speed: riding ? clamp((r.speed - 17) * 0.0011, 0, 0.026) + r.boost * 0.012 : 0,
    fade,
  });
}

function pause() {
  if (screen !== 'ride' || over > 0) return;
  sound.quiet = true;
  back = 'pause';
  show('pause');
}
function resume() {
  sound.quiet = false;
  last = 0;
  show('ride');
}

let last = 0;
let still = '';
function loop(now) {
  requestAnimationFrame(loop);
  const ms = last ? now - last : 16.7;
  last = now;
  const h = input.hits;
  // (menus with a controller)
  if (screen !== 'ride') {
    if (screen !== 'load') input.read(0, false);
    if (h.move) step(h.move);
    if (h.ok) document.activeElement?.click?.();
    if (h.back || h.pause) escape_();
  } else if (h.pause) pause();
  h.move = 0;
  h.ok = h.back = h.pause = false;
  if (document.hidden || !W || !M || screen === 'load') return;
  const frozen = screen === 'pause' || (['how', 'set'].includes(screen) && back === 'pause');
  const size = `${innerWidth}x${innerHeight}`;
  if (frozen) {
    if (still === size) return;
    still = size;
    W.draw(me.body.hips, { time: t, fade });
    return;
  }
  still = '';
  const dt = Math.min(0.05, ms / 1000);
  const t0 = performance.now();
  frame(dt);
  gov.work = performance.now() - t0;
  if (screen === 'ride') govern(ms, dt);
}
function escape_() {
  if (['kit', 'how', 'set'].includes(screen)) show(back);
  else if (screen === 'pause') resume();
}
function step(d) {
  const box = $(screen);
  const all = [...(box?.querySelectorAll('button:not(:disabled), a, select, input') || [])];
  if (!all.length) return;
  const i = all.indexOf(document.activeElement);
  all[(i + d + all.length) % all.length].focus();
}

/* ---------------- buttons ---------------- */
const on = (id, fn) =>
  $(id).addEventListener('click', () => {
    sound.start();
    sound.click();
    fn();
  });
$('modes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  mode = D.mode = b.dataset.mode;
  S.keep();
  sound.start();
  sound.click();
  paintHome();
  $('modes').querySelector(`[data-mode='${mode}']`).focus({ preventScroll: true });
});
$('runs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-run]');
  if (!b || building) return;
  D.run = b.dataset.run;
  S.keep();
  sound.start();
  sound.click();
  paintHome();
  if (stage !== D.run) home();
});
$('kits').addEventListener('click', (e) => {
  const b = e.target.closest('[data-kit]');
  if (!b || b.disabled) return;
  D.kit = b.dataset.kit;
  S.keep();
  sound.click();
  me.fig.dress(D.kit);
  paintKits();
});
on('go', drop);
on('openKit', () => (paintKits(), open('kit')));
on('openHow', () => (paintHow(), open('how')));
on('openSet', () => (paintSet(), open('set')));
on('pHow', () => (paintHow(), open('how')));
on('pSet', () => (paintSet(), open('set')));
for (const b of document.querySelectorAll('.back'))
  b.addEventListener('click', () => (sound.click(), show(back)));
on('btnPause', pause);
on('pResume', resume);
const leave = (fn) => () => {
  sound.quiet = false;
  fn();
};
on('pAgain', leave(drop));
on('pHome', leave(home));
on('eAgain', drop);
on('eHome', home);
on('eNext', () => {
  D.run = RUNS[(RUNS.indexOf(run()) + 1) % RUNS.length].id;
  S.keep();
  drop();
});
$('sFx').addEventListener('input', (e) => ((D.set.fx = +e.target.value), applySet(), S.keep()));
$('sMusic').addEventListener('input', (e) => ((D.set.music = +e.target.value), applySet(), S.keep()));
$('sLevel').addEventListener('change', (e) => {
  D.set.level = e.target.value;
  if (D.set.level === 'auto') D.set.found = null;
  gov.cap = LEVELS.length - 1;
  W.quality(D.set.level === 'auto' ? guess() : +D.set.level);
  still = '';
  S.keep();
});
$('sShake').addEventListener('change', (e) => ((D.set.shake = e.target.checked), S.keep()));
$('sSwap').addEventListener('change', (e) => ((D.set.swap = e.target.checked), applySet(), S.keep()));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    sound.suspend();
  } else {
    last = 0;
    sound.resume();
  }
});
$('view').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  $('load').classList.remove('gone');
  bar(1, 'The picture was lost. Tap to start again.');
  $('load').addEventListener('click', () => location.reload(), { once: true });
});
addEventListener('contextmenu', (e) => e.target.closest('#pads, #view') && e.preventDefault());

/* ---------------- start ---------------- */
applySet();
paintHome();
BODY.dataset.mode = mode;
(async () => {
  try {
    if (!globalThis.THREE) throw new Error('three');
    W = await makeWorld($('view'), {
      level: D.set.level === 'auto' ? guess() : +D.set.level,
      tell: (k) => bar(k),
    });
    await home();
    requestAnimationFrame(loop);
    if (location.hostname === 'localhost')
      window.PH = {
        W,
        S,
        sound,
        input,
        frame,
        drop,
        home,
        finish,
        pause,
        resume,
        get me() {
          return me;
        },
        get M() {
          return M;
        },
        get rivals() {
          return rivals;
        },
        get slide() {
          return slide;
        },
        get screen() {
          return screen;
        },
      };
  } catch (e) {
    console.error(e);
    bar(
      0,
      globalThis.THREE
        ? 'This device could not draw the mountain. Try another browser.'
        : 'No connection. Check the internet and reload.',
    );
  }
})();
