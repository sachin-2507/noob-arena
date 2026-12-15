// Controls: keyboard, touch buttons (or screen halves), tilt steering (gyroscope) and game controllers.
// read() turns all of them into { steer -1..1, boost, brake }.
import { tiltRoll, tiltSteer, clamp, damp } from './logic.js';
import { S, persist } from './store.js';

const $ = (id) => document.getElementById(id);
const KEYS = {
  ArrowLeft: 'l',
  KeyA: 'l',
  ArrowRight: 'r',
  KeyD: 'r',
  Space: 'b',
  ShiftLeft: 'b',
  ShiftRight: 'b',
  ArrowUp: 'b',
  KeyW: 'b',
  ArrowDown: 'k',
  KeyS: 'k',
};
const keys = {},
  touch = { l: 0, r: 0, b: 0, k: 0 },
  halves = new Map();
let dsteer = 0,
  padPrev = [];

export const input = {
  steer: 0,
  boost: false,
  brake: false,
  kind: matchMedia('(pointer:coarse)').matches ? 'touch' : 'kb',
  racing: false,
  tilt: { on: false, seen: false, raw: 0, roll: 0 },
  onPause: null,
  onCamera: null,
  onKind: null,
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
    if (input.onPause) input.onPause();
    return;
  }
  if (e.code === 'KeyC' && input.racing) {
    if (input.onCamera) input.onCamera();
    return;
  }
  const k = KEYS[e.code];
  if (k) {
    keys[k] = true;
    if (input.racing) e.preventDefault();
  }
});
addEventListener('keyup', (e) => {
  const k = KEYS[e.code];
  if (k) keys[k] = false;
});
addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  touch.l = touch.r = touch.b = touch.k = 0;
  halves.clear();
});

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
      el.setPointerCapture(e.pointerId);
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
  hold('tcBoost', 'b');
  hold('tcBrake', 'k');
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
      z.setPointerCapture(e.pointerId);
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
  input.tilt.seen = true;
  input.tilt.raw = tiltRoll(e.beta, e.gamma, screenAngle());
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
export function calibrateTilt() {
  S.tiltCentre = Math.round(input.tilt.raw * 10) / 10;
  persist();
}
/** Current tilt steering, -1..1, for the settings preview too. */
export const tiltValue = () => tiltSteer(input.tilt.roll, S.tiltCentre, S.tiltSens, S.tiltInvert);

/* ---------- game controllers ---------- */
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p || !p.connected) continue;
    const b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4));
    const ax = p.axes[0] || 0;
    const steer =
      Math.abs(ax) > 0.15 ? (ax - Math.sign(ax) * 0.15) / 0.85 : (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    const st = { steer, boost: b(0) || b(7) || b(5), brake: b(1) || b(6) || b(4), pause: b(9), cam: b(3) };
    const prev = padPrev[p.index] || {};
    if (st.pause && !prev.pause && input.onPause) input.onPause();
    if (st.cam && !prev.cam && input.racing && input.onCamera) input.onCamera();
    padPrev[p.index] = st;
    if (steer || st.boost || st.brake || st.pause) setKind('pad');
    return st;
  }
  return null;
}

export function read(dt) {
  const pad = readPad();
  input.tilt.roll = damp(input.tilt.roll, input.tilt.raw, 14, dt);
  let dig = (keys.l ? -1 : 0) + (keys.r ? 1 : 0) + (touch.l ? -1 : 0) + (touch.r ? 1 : 0);
  if (S.steer === 'halves') {
    const z = $('tcZone');
    if (z) dig += (+z.dataset.r || 0 ? 1 : 0) - (+z.dataset.l || 0 ? 1 : 0);
  }
  dig = clamp(dig, -1, 1);
  dsteer += clamp(dig - dsteer, -dt * (dig ? 5 : 9), dt * (dig ? 5 : 9));
  let steer = dsteer;
  if (pad && Math.abs(pad.steer) > Math.abs(steer)) steer = pad.steer;
  if (S.steer === 'tilt' && input.tilt.on && input.tilt.seen && input.kind === 'touch') {
    const t = tiltValue();
    if (Math.abs(t) > Math.abs(steer)) steer = t;
  }
  input.steer = clamp(steer, -1, 1);
  input.boost = !!(keys.b || touch.b || (pad && pad.boost));
  input.brake = !!(keys.k || touch.k || (pad && pad.brake));
  return input;
}

export function clearInput() {
  for (const k of Object.keys(keys)) keys[k] = false;
  touch.l = touch.r = touch.b = touch.k = 0;
  halves.clear();
  dsteer = 0;
}
