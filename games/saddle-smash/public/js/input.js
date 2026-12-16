// Controls: keyboard and mouse, touch (stick on the left, buttons on the right), game controllers, and
// tilt steering on phones. pollInput() turns them all into one set of controls for the rider.

const keys = new Set();
const edges = new Set();
const touch = { steer: 0, rein: false, urge: false, held: new Set(), edges: new Set() };
let pad = { idx: null, prev: null, style: 'xbox' }; // prev stays null until the first poll: buttons held then aren't presses
let tilt = { on: false, steer: 0, zero: null, angle: 0, seen: false };
let mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb';
let hooks = {};

export const getMode = () => mode;
export const padStyle = () => pad.style;
function setMode(m) {
  if (m === mode) return;
  mode = m;
  document.body.dataset.input = m;
  hooks.onMode && hooks.onMode(m);
}

const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'urge',
  KeyW: 'urge',
  ArrowDown: 'rein',
  KeyS: 'rein',
  Space: 'jump',
  KeyJ: 'poke',
  KeyK: 'kick',
  KeyL: 'duck',
  ShiftLeft: 'duck',
  ShiftRight: 'duck',
};

export function initInput(h) {
  hooks = h;
  document.body.dataset.input = mode;
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    setMode('kb');
    const k = KEYMAP[e.code];
    if (e.code === 'Escape' || e.code === 'KeyP') {
      hooks.onPause && hooks.onPause();
      return;
    }
    if (!hooks.playing()) {
      if (e.code === 'Escape' || e.code === 'Backspace') hooks.onBack && hooks.onBack();
      return;
    }
    if (k) {
      e.preventDefault();
      if (!e.repeat) edges.add(k);
      keys.add(k);
    }
  });
  addEventListener('keyup', (e) => {
    const k = KEYMAP[e.code];
    if (k) keys.delete(k);
  });
  const releaseAll = () => {
    keys.clear();
    touch.held.clear();
    touch.steer = 0;
    touch.urge = touch.rein = false;
    for (const b of document.querySelectorAll('[data-act].on')) b.classList.remove('on');
  };
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => document.hidden && releaseAll()); // phones may skip blur
  const canvas = h.canvas;
  canvas.addEventListener('mousedown', (e) => {
    if (!hooks.playing()) return;
    setMode('kb');
    if (e.button === 0) edges.add('poke');
    if (e.button === 2) edges.add('kick');
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // touch stick: anywhere on the left part of the screen
  const zone = document.getElementById('stickZone');
  const base = document.getElementById('stick'),
    knob = document.getElementById('knob');
  let sid = null,
    sx = 0,
    sy = 0;
  const R = 56;
  zone.addEventListener('pointerdown', (e) => {
    if (sid !== null) return;
    setMode('touch');
    sid = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    base.style.left = sx + 'px';
    base.style.top = sy + 'px';
    base.hidden = false;
    knob.style.transform = 'translate(-50%,-50%)';
    try {
      zone.setPointerCapture(e.pointerId);
    } catch (_) {} // the pointer may already be gone
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - sx,
      dy = e.clientY - sy;
    const l = Math.hypot(dx, dy);
    if (l > R) {
      dx *= R / l;
      dy *= R / l;
    }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const x = dx / R;
    touch.steer = Math.abs(x) < 0.12 ? 0 : -Math.sign(x) * Math.min(1, (Math.abs(x) - 0.12) / 0.75);
    touch.rein = dy / R > 0.55;
    touch.urge = dy / R < -0.55;
  });
  const end = (e) => {
    if (e.pointerId !== sid) return;
    sid = null;
    base.hidden = true;
    touch.steer = 0;
    touch.rein = touch.urge = false;
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
  zone.addEventListener('lostpointercapture', end);
  // switching apps mid-touch: the finger's pointerup never comes, so free the stick for the next one
  const freeStick = () => {
    sid = null;
    base.hidden = true;
  };
  addEventListener('blur', freeStick);
  document.addEventListener('visibilitychange', () => document.hidden && freeStick());
  for (const b of document.querySelectorAll('[data-act]')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setMode('touch');
      touch.held.add(act);
      touch.edges.add(act);
      b.classList.add('on');
      if (navigator.vibrate && hooks.vibe && hooks.vibe()) navigator.vibrate(8);
    });
    const up = () => {
      touch.held.delete(act);
      b.classList.remove('on');
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
  }

  addEventListener('gamepadconnected', (e) => {
    pad.idx = e.gamepad.index;
    pad.style = /054c|playstation|dualsense|dualshock|wireless controller/i.test(e.gamepad.id)
      ? 'ps'
      : 'xbox';
    setMode('pad');
    hooks.onPad && hooks.onPad(true);
  });
  addEventListener('gamepaddisconnected', (e) => {
    if (e.gamepad.index !== pad.idx) return;
    pad.idx = null;
    hooks.onPad && hooks.onPad(false);
    if (hooks.playing()) hooks.onPause && hooks.onPause();
    setMode(matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb');
  });
  addEventListener('deviceorientation', onOrient);
}

// ---- tilt steering
const screenAngle = () => {
  const a =
    screen.orientation && typeof screen.orientation.angle === 'number'
      ? screen.orientation.angle
      : typeof window.orientation === 'number'
        ? window.orientation
        : 0;
  return ((a % 360) + 360) % 360;
};
function onOrient(e) {
  if (e.beta == null) return;
  tilt.seen = true;
  const a = screenAngle();
  // how far the phone is turned like a steering wheel, in degrees (+ = turned right)
  let roll = a === 90 ? e.beta : a === 270 ? -e.beta : a === 180 ? -e.gamma : e.gamma;
  if (tilt.angle !== a || tilt.zero === null) {
    tilt.angle = a;
    tilt.zero = roll;
  }
  let d = roll - tilt.zero;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  const dz = 2.5,
    full = 22;
  tilt.steer = Math.abs(d) < dz ? 0 : -Math.sign(d) * Math.min(1, (Math.abs(d) - dz) / (full - dz));
}
export async function enableTilt(on) {
  tilt.on = on;
  tilt.zero = null;
  if (
    on &&
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission === 'function'
  ) {
    try {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') tilt.on = false;
    } catch {
      tilt.on = false;
    }
  }
  return tilt.on;
}
export const recenterTilt = () => (tilt.zero = null);
export const tiltAvailable = () =>
  typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// ---- controllers
function getPad() {
  const ps = navigator.getGamepads ? navigator.getGamepads() : [];
  if (pad.idx !== null && ps[pad.idx] && ps[pad.idx].connected) return ps[pad.idx];
  for (const g of ps)
    if (g && g.connected) {
      pad.idx = g.index;
      pad.style = /054c|playstation|dualsense|dualshock|wireless controller/i.test(g.id) ? 'ps' : 'xbox';
      return g;
    }
  return null;
}
let navHold = { dir: '', t: 0 };
function readPad(dt, out) {
  const g = getPad();
  if (!g) return;
  const b = (i) => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.3));
  if (!pad.prev) pad.prev = g.buttons.map((_, i) => b(i));
  const prev = pad.prev;
  const down = (i) => b(i) && !prev[i];
  let any = false;
  for (let i = 0; i < g.buttons.length; i++) if (b(i)) any = true;
  const ax = g.axes[0] || 0,
    ay = g.axes[1] || 0;
  if (any || Math.abs(ax) > 0.4 || Math.abs(ay) > 0.4) setMode('pad');
  if (down(9) || down(8)) hooks.onPause && hooks.onPause();
  if (hooks.playing()) {
    let steer = Math.abs(ax) < 0.15 ? 0 : -Math.sign(ax) * Math.min(1, (Math.abs(ax) - 0.15) / 0.8);
    if (b(14)) steer = 1;
    if (b(15)) steer = -1;
    if (steer) out.steer = steer;
    if (b(7) || b(12) || ay < -0.75) out.urge = true;
    if (b(6) || b(13) || ay > 0.75) out.rein = true;
    if (down(0)) out.jump = true;
    if (down(2)) out.poke = true;
    if (down(1)) out.kick = true;
    if (down(3) || down(4) || down(5)) out.duck = true;
  } else {
    // menus: d-pad or stick moves, A presses, B goes back
    let dir = '';
    if (b(12) || ay < -0.6) dir = 'up';
    else if (b(13) || ay > 0.6) dir = 'down';
    else if (b(14) || ax < -0.6) dir = 'left';
    else if (b(15) || ax > 0.6) dir = 'right';
    if (dir) {
      if (dir !== navHold.dir) {
        navHold = { dir, t: 0.4 };
        hooks.onNav && hooks.onNav(dir);
      } else if ((navHold.t -= dt) <= 0) {
        navHold.t = 0.14;
        hooks.onNav && hooks.onNav(dir);
      }
    } else navHold.dir = '';
    if (down(0)) hooks.onOk && hooks.onOk();
    if (down(1)) hooks.onBack && hooks.onBack();
  }
  pad.prev = g.buttons.map((_, i) => b(i));
}

export function rumble(strong, weak, ms) {
  if (mode === 'touch') {
    if (navigator.vibrate && strong > 0.2) navigator.vibrate(Math.round(Math.min(ms, 120)));
    return;
  }
  const g = getPad();
  const a = g && g.vibrationActuator;
  if (a && a.playEffect)
    a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(
      () => {},
    );
}

let keySteer = 0;
export function pollInput(dt) {
  const out = { steer: 0, urge: false, rein: false, jump: false, poke: false, kick: false, duck: false };
  // keyboard: keys are all-or-nothing, so the steering eases in (a tap is a gentle turn) and snaps back
  const want = (keys.has('left') ? 1 : 0) - (keys.has('right') ? 1 : 0);
  if (want === 0 || Math.sign(want) !== Math.sign(keySteer)) keySteer = want === 0 ? 0 : want * 0.25;
  else keySteer += (want - keySteer) * Math.min(1, dt * 4);
  out.steer = keySteer;
  if (keys.has('urge')) out.urge = true;
  if (keys.has('rein')) out.rein = true;
  for (const e of edges)
    if (e in out && e !== 'urge' && e !== 'rein' && e !== 'left' && e !== 'right') out[e] = true;
  edges.clear();
  // touch
  if (touch.steer) out.steer = touch.steer;
  else if (tilt.on && mode === 'touch') out.steer = tilt.steer;
  if (touch.urge || touch.held.has('urge')) out.urge = true;
  if (touch.rein) out.rein = true;
  for (const e of touch.edges) if (e !== 'urge') out[e] = true;
  touch.edges.clear();
  readPad(dt, out);
  out.steer = Math.max(-1, Math.min(1, out.steer));
  return out;
}

export function clearInput() {
  keys.clear();
  edges.clear();
  touch.edges.clear();
}
