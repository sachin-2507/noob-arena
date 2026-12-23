// Controls: keyboard, touch buttons (or screen halves), tilt steering (gyroscope) and game controllers.
// read(dt) turns all of them into { steer -1..1, gas 0..1, brake 0..1, low, up, down, digital } once per frame;
// everything that smooths or ramps uses dt, so it feels the same at 30, 60 or 144 fps.
// Controllers also drive the menus (D-pad / stick moves the focus, A clicks, B goes back) and rumble
// (padFx / padFrame / rumble below).
import { tiltRoll, tiltSteer, clamp, damp } from './logic.js';
import { S, persist } from './store.js';

const $ = (id) => document.getElementById(id);
const KEYS = {
  ArrowLeft: 'l',
  KeyA: 'l',
  ArrowRight: 'r',
  KeyD: 'r',
  ArrowUp: 'g',
  KeyW: 'g',
  ArrowDown: 'k',
  KeyS: 'k',
  Space: 'h', // ride height device
  KeyE: 'u',
  ShiftLeft: 'u',
  ShiftRight: 'u',
  KeyQ: 'n',
  ControlLeft: 'n',
};
const keys = {},
  touch = { l: 0, r: 0, g: 0, k: 0, h: 0, u: 0, n: 0 },
  halves = new Map();
let dsteer = 0; // ramped digital steering (keys, buttons, screen halves, D-pad)

export const input = {
  steer: 0,
  gas: 0,
  brake: 0,
  low: false,
  up: false, // a gear up, down: true for one frame
  down: false,
  digital: true, // the steering comes from keys or buttons, not from a stick or the tilt of a phone
  kind: matchMedia('(pointer:coarse)').matches ? 'touch' : 'kb',
  racing: false,
  tilt: { on: false, seen: false, raw: 0, roll: 0 },
  pad: { connected: false, name: '', rumble: false },
  onPause: null,
  onCamera: null,
  onKind: null,
  onPadLost: null, // the controller in use was unplugged (main pauses a solo race)
};

const setKind = (k) => {
  if (input.kind === k) return;
  input.kind = k;
  if (input.onKind) input.onKind(k);
};

/* ---------- keyboard ---------- */
addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  setKind('kb');
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat && input.onPause) input.onPause();
    return;
  }
  if (e.code === 'KeyC' && input.racing) {
    if (!e.repeat && input.onCamera) input.onCamera();
    return;
  }
  const k = KEYS[e.code];
  if (k) {
    keys[e.code] = k;
    if (input.racing) e.preventDefault();
  }
});
addEventListener('keyup', (e) => {
  delete keys[e.code];
});
const held = (k) => {
  for (const c in keys) if (keys[c] === k) return true;
  return false;
};
function releaseAll() {
  for (const c of Object.keys(keys)) delete keys[c];
  for (const k in touch) touch[k] = 0;
  halves.clear();
  const z = $('tcZone');
  if (z) z.dataset.l = z.dataset.r = 0;
}
addEventListener('blur', releaseAll);

/* ---------- touch ---------- */
function hold(id, k) {
  const el = $(id);
  if (!el) return;
  const down = new Set();
  const sync = () => {
    touch[k] = down.size ? 1 : 0;
    el.classList.toggle('on', down.size > 0);
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType !== 'mouse') setKind('touch');
    down.add(e.pointerId);
    try {
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {} // the pointer may already be gone
    } catch {}
    sync();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    el.addEventListener(ev, (e) => {
      down.delete(e.pointerId);
      sync();
    });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
export function bindTouch() {
  hold('tcLeft', 'l');
  hold('tcRight', 'r');
  hold('tcGas', 'g');
  hold('tcBrake', 'k');
  hold('tcLow', 'h');
  hold('tcUp', 'u');
  hold('tcDown', 'n');
  const z = $('tcZone');
  if (!z) return;
  const upd = () => {
    let l = 0,
      r = 0;
    for (const x of halves.values()) x < innerWidth / 2 ? l++ : r++;
    z.dataset.l = l;
    z.dataset.r = r;
  };
  z.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') setKind('touch');
    halves.set(e.pointerId, e.clientX);
    try {
      try {
        z.setPointerCapture(e.pointerId);
      } catch (_) {} // the pointer may already be gone
    } catch {}
    upd();
  });
  z.addEventListener('pointermove', (e) => {
    if (halves.has(e.pointerId)) {
      halves.set(e.pointerId, e.clientX);
      upd();
    }
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    z.addEventListener(ev, (e) => {
      halves.delete(e.pointerId);
      upd();
    });
}
addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch') setKind('touch');
  },
  true,
);

/* ---------- tilt (gyroscope) ---------- */
const screenAngle = () => {
  if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
  if (typeof window.orientation === 'number') return ((window.orientation % 360) + 360) % 360;
  return 0;
};
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const first = !input.tilt.seen;
  input.tilt.seen = true;
  input.tilt.raw = tiltRoll(e.beta, e.gamma, screenAngle());
  if (first) input.tilt.roll = input.tilt.raw;
}
export const tiltSupported = () => typeof DeviceOrientationEvent !== 'undefined';
const needsPermission = () =>
  tiltSupported() && typeof DeviceOrientationEvent.requestPermission === 'function';

/** Starts listening to the gyroscope. On iPhone/iPad this must run from a tap (it asks permission). */
export async function enableTilt() {
  if (!tiltSupported()) return 'unsupported';
  if (needsPermission()) {
    let r = 'denied';
    try {
      r = await DeviceOrientationEvent.requestPermission();
    } catch {
      r = 'error';
    }
    if (r !== 'granted') {
      // some browsers have the permission call but answer "denied" without asking while sensors still
      // work: listen briefly and accept tilt if readings arrive
      if (input.tilt.on) return 'ok';
      addEventListener('deviceorientation', onOrient);
      const got = await new Promise((res) => {
        const t0 = performance.now();
        const poll = () =>
          input.tilt.seen ? res(true) : performance.now() - t0 > 900 ? res(false) : setTimeout(poll, 60);
        poll();
      });
      if (got) {
        input.tilt.on = true;
        return 'ok';
      }
      removeEventListener('deviceorientation', onOrient);
      return r;
    }
  }
  if (!input.tilt.on) {
    addEventListener('deviceorientation', onOrient);
    input.tilt.on = true;
  }
  return 'ok';
}
export function disableTilt() {
  removeEventListener('deviceorientation', onOrient);
  input.tilt.on = false;
}
/** Android starts at once; iPhone waits for the first tap. */
export function initTilt() {
  if (S.steer !== 'tilt' || !tiltSupported()) return;
  if (!needsPermission()) {
    enableTilt();
    return;
  }
  const once = () => {
    removeEventListener('pointerup', once, true);
    enableTilt();
  };
  addEventListener('pointerup', once, true);
}
/** "Set straight ahead": uses the filtered angle, so sensor jitter at the moment of the tap doesn't count. */
export function calibrateTilt() {
  S.tiltCentre = Math.round((input.tilt.seen ? input.tilt.roll : input.tilt.raw) * 10) / 10;
  persist();
}
/** Current tilt steering, -1..1, for the settings preview too. */
export const tiltValue = () => tiltSteer(input.tilt.roll, S.tiltCentre, S.tiltSens, S.tiltInvert);

// One-euro filter on the tilt angle: heavy smoothing while the phone is held still (no jitter on the
// straights), light smoothing while it is being turned (no lag in the corners).
const euro = { dx: 0, init: false };
const lpAlpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
function filterTilt(dt) {
  const t = input.tilt;
  if (!t.seen || dt <= 0) return;
  if (!euro.init) {
    euro.init = true;
    t.roll = t.raw;
    return;
  }
  const dx = (t.raw - t.roll) / dt;
  euro.dx += (dx - euro.dx) * lpAlpha(1.5, dt);
  const cutoff = 1.4 + 0.06 * Math.abs(euro.dx); // Hz; ~1.4 still, ~8 when turning at 110°/s
  t.roll += (t.raw - t.roll) * lpAlpha(cutoff, dt);
}

/* ---------- game controllers ---------- */
// Standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 12-15 D-pad.
const DZ = 0.14, // stick dead zone (radial)
  OUTER = 0.96, // full lock a little before the rim (worn sticks never reach 1)
  EXPO = 0.45; // response curve: fine control near centre, full lock at the edge
const pad = {
  idx: -1, // the controller used last (several can be plugged in)
  prev: [], // previous button states per controller, for presses
  steer: 0, // analog stick steering
  dig: 0, // D-pad -1/0/1 (ramped like keys)
  gas: 0,
  brake: 0,
  low: false,
  up: false,
  down: false,
  nav: { dir: '', next: 0 }, // menu navigation auto-repeat
  aLatch: false, // A clicked a menu button: no gas until it is let go
};
const btn = (p, i) => {
  const b = p.buttons[i];
  return b ? (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5) : false;
};
const bval = (p, i) => {
  const b = p.buttons[i];
  return b ? (typeof b === 'object' ? b.value || (b.pressed ? 1 : 0) : +b) : 0;
};
/** Stick x with a radial dead zone (pushing straight up doesn't steer) and an expo curve. */
export function stickSteer(ax, ay, dz = DZ, outer = OUTER, expo = EXPO) {
  const m = Math.hypot(ax, ay);
  if (m < dz) return 0;
  const k = clamp((m - dz) / (outer - dz), 0, 1) / m;
  const x = clamp(ax * k, -1, 1);
  return x * (1 - expo) + x * x * x * expo;
}
function padList() {
  try {
    return navigator.getGamepads ? navigator.getGamepads() : [];
  } catch {
    return []; // blocked by a permissions policy (e.g. inside some iframes)
  }
}
function activePad(list = padList()) {
  let first = null;
  for (const p of list) {
    if (!p || !p.connected) continue;
    if (p.index === pad.idx) return p;
    if (!first) first = p;
  }
  return first;
}
const busy = (p) => {
  for (let i = 0; i < p.buttons.length; i++) if (btn(p, i)) return true;
  for (let i = 0; i < Math.min(4, p.axes.length); i++) if (Math.abs(p.axes[i]) > 0.5) return true;
  return false;
};
function readPads(dt, now) {
  const list = padList();
  // whichever controller was touched last is the one that drives
  for (const p of list) if (p && p.connected && p.index !== pad.idx && busy(p)) pad.idx = p.index;
  const p = activePad(list);
  input.pad.connected = !!p;
  if (!p) {
    pad.steer = pad.dig = pad.gas = pad.brake = 0;
    pad.low = pad.up = pad.down = false;
    return;
  }
  pad.idx = p.index;
  input.pad.name = p.id;
  input.pad.rumble = !!(p.vibrationActuator || (p.hapticActuators && p.hapticActuators.length));
  const std = p.mapping === 'standard';
  const ax = p.axes[0] || 0,
    ay = p.axes[1] || 0;
  pad.steer = stickSteer(ax, ay);
  // D-pad: buttons on standard pads; many others report it as axes 6/7 (or a hat on axis 9)
  let dx = (btn(p, 15) ? 1 : 0) - (btn(p, 14) ? 1 : 0),
    dy = (btn(p, 13) ? 1 : 0) - (btn(p, 12) ? 1 : 0);
  if (!std && !dx && !dy && p.axes.length >= 8) {
    dx = Math.abs(p.axes[6]) > 0.5 ? Math.sign(p.axes[6]) : 0;
    dy = Math.abs(p.axes[7]) > 0.5 ? Math.sign(p.axes[7]) : 0;
  }
  pad.dig = dx;
  // triggers can be analog: a light squeeze is enough
  const rt = bval(p, 7),
    lt = bval(p, 6);
  const a = btn(p, 0);
  if (!a) pad.aLatch = false;
  const pull = (x) => clamp((x - 0.06) / 0.86, 0, 1);
  pad.gas = Math.max(a && !pad.aLatch ? 1 : 0, pull(rt));
  pad.brake = Math.max(btn(p, 1) ? 1 : 0, pull(lt));
  pad.low = btn(p, 2);
  pad.up = btn(p, 5);
  pad.down = btn(p, 4);
  const cur = { a, b: btn(p, 1), y: btn(p, 3), start: btn(p, 9), back: btn(p, 8) };
  const prev = pad.prev[p.index] || {};
  const pressed = (k) => cur[k] && !prev[k];
  pad.prev[p.index] = cur;
  if (pad.steer || dx || dy || pad.gas > 0.1 || pad.brake > 0.1 || pad.low || cur.start || cur.back)
    setKind('pad');
  if (pressed('start') && input.onPause) input.onPause();
  const menu = menuScreen();
  if (menu) {
    menuNav(menu, p, dx, dy, ax, ay, pressed, now);
    if (pad.aLatch) pad.gas = pull(rt); // A just clicked a button: not the gas too
  } else {
    pad.nav.dir = '';
    if ((pressed('y') || pressed('back')) && input.racing && input.onCamera) input.onCamera();
  }
}

/* ---------- menus with a controller ---------- */
/** The menu screen on show, or null while racing with no menu up. */
function menuScreen() {
  for (const s of document.querySelectorAll('.screen:not([hidden])'))
    if (s.getClientRects().length && getComputedStyle(s).visibility !== 'hidden') return s;
  return null;
}
const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
function focusables(root) {
  const out = [];
  for (const el of root.querySelectorAll(FOCUSABLE)) {
    if (el.disabled || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    out.push(el);
  }
  return out;
}
function focusEl(el) {
  try {
    el.focus({ preventScroll: true, focusVisible: true });
  } catch {
    el.focus();
  }
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** Moves the focus to the nearest control in a direction (dx, dy are -1/0/1). */
export function moveFocus(root, dx, dy) {
  const list = focusables(root);
  if (!list.length) return null;
  const cur = document.activeElement;
  if (!cur || !root.contains(cur) || !list.includes(cur)) {
    // start on the screen's first real choice, not its back button or the top bar
    const first = list.find((el) => !el.closest('.topBar') && !el.classList.contains('back')) || list[0];
    focusEl(first);
    return first;
  }
  const a = cur.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best = null,
    bestScore = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2,
      by = b.top + b.height / 2;
    const along = dx ? (bx - ax) * dx : (by - ay) * dy,
      across = dx ? Math.abs(by - ay) : Math.abs(bx - ax);
    // must be clearly in that direction (edges, not just centres, so rows of mixed sizes work)
    const gap = dx
      ? dx > 0
        ? b.left - a.right
        : a.left - b.right
      : dy > 0
        ? b.top - a.bottom
        : a.top - b.bottom;
    if (along <= 4 || gap < -Math.min(a.width, a.height) * 0.5) continue;
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) focusEl(best);
  return best;
}
function nudgeRange(el, dir) {
  if (dir > 0) el.stepUp();
  else el.stepDown();
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
function menuNav(root, p, dx, dy, ax, ay, pressed, now) {
  // stick works too, with a firm push
  if (!dx && !dy) {
    if (Math.abs(ax) > 0.6 && Math.abs(ax) > Math.abs(ay)) dx = Math.sign(ax);
    else if (Math.abs(ay) > 0.6) dy = Math.sign(ay);
  }
  const dir = dx ? `x${dx}` : dy ? `y${dy}` : '';
  if (!dir) pad.nav.dir = '';
  else if (dir !== pad.nav.dir || now >= pad.nav.next) {
    pad.nav.next = now + (dir !== pad.nav.dir ? 380 : 120); // first repeat waits, then it scrolls
    pad.nav.dir = dir;
    const el = document.activeElement;
    if (dx && el && el.type === 'range' && root.contains(el)) nudgeRange(el, dx);
    else moveFocus(root, dx, dy);
  }
  if (pressed('a')) {
    const el = document.activeElement;
    if (el && root.contains(el) && el !== document.body) {
      pad.aLatch = true;
      if (el.type === 'range') moveFocus(root, 0, 1);
      else el.click();
    } else moveFocus(root, 0, 0);
  }
  if (pressed('b')) {
    // B: back (the screen's back button), or resume from the pause menu
    if (root.id === 'pause') {
      if (input.onPause) input.onPause();
    } else {
      const back = root.querySelector('.back');
      if (back && back.getClientRects().length) back.click();
    }
  }
}

addEventListener('gamepadconnected', (e) => {
  if (pad.idx < 0) pad.idx = e.gamepad.index;
  input.pad.connected = true;
});
addEventListener('gamepaddisconnected', (e) => {
  delete pad.prev[e.gamepad.index];
  if (e.gamepad.index !== pad.idx) return;
  pad.idx = -1;
  pad.steer = pad.dig = pad.gas = pad.brake = 0;
  pad.low = pad.up = pad.down = false;
  input.pad.connected = !!activePad();
  if (input.onPadLost) input.onPadLost();
});

/* ---------- rumble ---------- */
const rum = { until: 0, level: 0, next: 0 };
/**
 * Rumbles the controller in use (if it can) and respects the Vibration setting.
 * strong: the big low motor, weak: the small fast one (0..1), ms: how long.
 * A weaker call doesn't cut short a stronger one that is still playing.
 */
export function rumble(strong, weak = strong, ms = 120) {
  if (!S.vib || pad.idx < 0) return false;
  const now = performance.now(),
    lvl = Math.max(strong, weak);
  if (now < rum.until && lvl < rum.level) return false;
  const p = activePad();
  if (!p) return false;
  const act = p.vibrationActuator;
  try {
    if (act && act.playEffect) {
      const pr = act.playEffect(act.type || 'dual-rumble', {
        startDelay: 0,
        duration: Math.round(clamp(ms, 10, 2000)),
        strongMagnitude: clamp(strong, 0, 1),
        weakMagnitude: clamp(weak, 0, 1),
      });
      if (pr && pr.catch) pr.catch(() => {});
    } else if (p.hapticActuators && p.hapticActuators[0]) p.hapticActuators[0].pulse(lvl, ms);
    else return false;
  } catch {
    return false;
  }
  rum.until = now + ms;
  rum.level = lvl;
  return true;
}
/** Stops any rumble at once (pause, quit). */
export function stopRumble() {
  rum.until = rum.level = 0;
  const p = activePad();
  const act = p && p.vibrationActuator;
  try {
    if (act && act.reset) {
      const pr = act.reset();
      if (pr && pr.catch) pr.catch(() => {});
    }
  } catch {}
}
/**
 * Rumble for a race event (the same events race.js sends to audio and effects): call it from the
 * race's on.fx hook. Only the local player's own hits rumble.
 */
export function padFx(type, d = {}) {
  if (pad.idx < 0) return;
  const me = (r) => r && r.kind === 'player';
  const hit = Math.max(0, d.hit || 0);
  if (type === 'fall' && me(d.r)) rumble(1, 1, 700);
  else if (type === 'wall' && me(d.r))
    rumble(clamp(hit / 14, 0.25, 1), clamp(hit / 10, 0.3, 1), 90 + Math.min(200, hit * 12));
  else if (type === 'bump' && (me(d.a) || me(d.b)))
    rumble(clamp(hit / 8, 0.2, 1), clamp(hit / 6, 0.25, 1), 80 + Math.min(160, hit * 14));
  else if (type === 'shift' && me(d.r)) rumble(0.1, 0.3, 45);
  else if (type === 'launch' && me(d.r)) rumble(0.35, 0.5, 260);
  else if (type === 'lights' && d.n > 0) rumble(0, 0.16, 50);
  else if (type === 'finish' && me(d.r)) rumble(0.5, 0.6, 350);
}
/** Continuous rumble from the player's state (kerbs, gravel, a sliding tyre): call once per frame. */
export function padFrame(race) {
  if (pad.idx < 0 || !S.vib || !race || !race.player || race.paused) return;
  const now = performance.now();
  if (now < rum.next) return;
  const p = race.player;
  if (race.state !== 'race' || p.done) return;
  const k = clamp(p.u / 45, 0, 1);
  let [strong, weak] = [[0, 0.1, 0, 0.14, 0.4][p.under || 0] * k, [0, 0.4, 0, 0.3, 0.6][p.under || 0] * k];
  if (p.crash) [strong, weak] = [0.3 * k, 0.4 * k];
  weak = Math.max(
    weak,
    Math.min(0.5, Math.abs(p.slide || 0) * 2.2),
    (p.shake || 0) * 0.5,
    p.risk > 0.4 ? p.risk * 0.6 : 0,
  );
  if (weak < 0.06) weak = 0;
  if (strong || weak) {
    rum.next = now + 90; // overlapping short pulses: smooth, and it stops by itself if frames stop
    rumble(strong, weak, 130);
  }
}

/* ---------- all together ---------- */
const RAMP = { kb: 4.5, touch: 6, pad: 6 }; // full lock in ~0.2 s
let lastKind = 'kb',
  navClock = 0;
/** Reads every device; call once per frame with the frame time. */
export function read(dt) {
  dt = clamp(dt || 0, 0, 0.1);
  navClock += dt * 1000; // menu auto-repeat runs on frame time
  readPads(dt, navClock);
  filterTilt(dt);
  let dig = (held('l') ? -1 : 0) + (held('r') ? 1 : 0) + (touch.l ? -1 : 0) + (touch.r ? 1 : 0) + pad.dig;
  if (S.steer === 'halves') {
    const z = $('tcZone');
    if (z) dig += (+z.dataset.r || 0 ? 1 : 0) - (+z.dataset.l || 0 ? 1 : 0);
  }
  dig = clamp(dig, -1, 1);
  if (dig) lastKind = input.kind;
  // digital steering ramps in (small taps make small corrections), snaps back through centre when
  // the other way is pressed, and lets go quickly
  const rate = !dig ? 10 : dsteer * dig < 0 ? 14 : RAMP[lastKind] || 5;
  dsteer += clamp(dig - dsteer, -dt * rate, dt * rate);
  let steer = dsteer * (0.55 + 0.45 * Math.abs(dsteer));
  if (Math.abs(pad.steer) > Math.abs(steer)) steer = pad.steer;
  if (S.steer === 'tilt' && input.tilt.on && input.tilt.seen && input.kind === 'touch') {
    const t = tiltValue();
    if (Math.abs(t) > Math.abs(steer)) steer = t;
  }
  input.steer = clamp(steer, -1, 1);
  input.digital = !(
    Math.abs(pad.steer) > 0.02 ||
    (S.steer === 'tilt' && input.tilt.on && input.kind === 'touch')
  );
  // keys and buttons squeeze on over a moment, a trigger is followed as it is
  const [g, k] = [held('g') || touch.g ? 1 : 0, held('k') || touch.k ? 1 : 0];
  const auto = input.kind === 'touch' && S.autogas !== false;
  dgas = damp(dgas, auto && !k ? 1 : g, g || auto ? 16 : 24, dt);
  dbrake = damp(dbrake, k, k ? 9 : 24, dt);
  input.gas = Math.max(dgas < 0.02 ? 0 : dgas, pad.gas);
  input.brake = Math.max(dbrake < 0.02 ? 0 : dbrake, pad.brake);
  input.low = !!(held('h') || touch.h || pad.low);
  const [up, down] = [!!(held('u') || touch.u || pad.up), !!(held('n') || touch.n || pad.down)];
  input.up = up && !was.up;
  input.down = down && !was.down;
  was.up = up;
  was.down = down;
  return input;
}
const was = { up: false, down: false };
let [dgas, dbrake] = [0, 0];

export function clearInput() {
  releaseAll();
  dsteer = dgas = dbrake = 0;
  pad.aLatch = true; // a button still held from a menu is not the gas
}
