// Hands on the game: keyboard and mouse, touch, controller. Everything becomes the same few actions.
export const input = {
  mx: 0, // walking, camera's right and ahead, -1..1
  my: 0,
  lx: 0, // looking, in radians since last asked
  ly: 0,
  soft: false, // walking quietly
  talk: false, // the talk key is held
  kind: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', // what was used last: 'keys', 'touch', 'pad'
  on: () => {}, // (action, value)
  active: false, // the game takes keys only while it is being played
  sens: 1,
  invert: false,
};
const keys = new Set();
const KEYS = {
  KeyE: 'use', Space: 'use', KeyQ: 'kill', KeyR: 'report', KeyF: 'duct', KeyM: 'map', Tab: 'map', KeyC: 'view', KeyG: 'guide',
  KeyT: 'chat', Enter: 'chat', KeyN: 'mic', KeyX: 'sab', PageUp: 'up', PageDown: 'down', BracketRight: 'up', BracketLeft: 'down',
}; // prettier-ignore
const used = (kind) => {
  if (input.kind === kind) return;
  input.kind = kind;
  document.body.dataset.kind = kind;
  input.on('kind', kind);
};
document.body.dataset.kind = input.kind;
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') && e.target.type !== 'range' && e.target.type !== 'checkbox'; // prettier-ignore
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (!e.repeat) input.on('menu', 0);
    e.preventDefault();
    return;
  }
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyV') input.talk = true;
  if (!input.active) {
    const nav = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
    if (nav && e.target?.type !== 'range') {
      used('keys');
      input.on('nav', nav);
      e.preventDefault();
    } else if (!e.repeat && (e.code === 'Tab' || e.code === 'KeyM') && input.on('close', e.code))
      e.preventDefault();
    else if (e.code === 'Space' || e.code === 'Enter') {
      if (input.on('hold', !e.repeat ? 1 : 2)) e.preventDefault();
    }
    return;
  }
  used('keys');
  keys.add(e.code);
  const k = KEYS[e.code];
  if (k) {
    if (!e.repeat) input.on(k, 0);
    e.preventDefault();
  } else if (/^Arrow/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyV') input.talk = false;
  if (e.code === 'Space' || e.code === 'Enter') input.on('hold', 0);
});
export const release = () => {
  keys.clear();
  stick.id = look.id = null;
  stick.x = stick.y = 0;
  input.talk = false;
  input.on('stick', null);
};
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => document.hidden && release());

/* ---- mouse and fingers on the picture itself: left part a stick, the rest looks round ---- */
const stick = { id: null, x: 0, y: 0, x0: 0, y0: 0 };
const look = { id: null, x: 0, y: 0 };
let lockOk = true;
export const locked = () => !!document.pointerLockElement;
export function lock(el) {
  if (!lockOk || locked() || input.kind !== 'keys') return;
  try {
    el.requestPointerLock()?.catch?.(() => {});
  } catch {
    lockOk = false;
  }
}
export const unlock = () => locked() && document.exitPointerLock();
export function onCanvas(el) {
  const turn = (dx, dy, k) => {
    input.lx -= dx * k * input.sens;
    input.ly -= dy * k * input.sens * (input.invert ? -1 : 1) * 0.9;
  };
  el.addEventListener('pointerdown', (e) => {
    if (!input.active) return;
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      used('keys');
      if (locked()) {
        if (e.button === 0) input.on('use', 0);
        return;
      }
      lock(el);
    } else used('touch');
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
    const left = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.42;
    if (left && stick.id === null) {
      Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
      input.on('stick', stick);
    } else if (look.id === null) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
  });
  el.addEventListener('pointermove', (e) => {
    if (locked()) {
      // (some browsers now and then report one wild jump)
      if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) turn(e.movementX, e.movementY, 0.0021);
    } else if (e.pointerId === stick.id) {
      const R = 54;
      let [x, y] = [(e.clientX - stick.x0) / R, (e.clientY - stick.y0) / R];
      const l = Math.hypot(x, y);
      if (l > 1) {
        // the stick follows a thumb that slides away
        stick.x0 += (x - x / l) * R;
        stick.y0 += (y - y / l) * R;
        x /= l;
        y /= l;
      }
      stick.x = x;
      stick.y = y;
      input.on('stick', stick);
    } else if (e.pointerId === look.id) {
      turn(e.clientX - look.x, e.clientY - look.y, e.pointerType === 'mouse' ? 0.0042 : 0.0058);
      look.x = e.clientX;
      look.y = e.clientY;
    }
  });
  const up = (e) => {
    if (e.pointerId === stick.id) {
      stick.id = null;
      stick.x = stick.y = 0;
      input.on('stick', null);
    }
    if (e.pointerId === look.id) look.id = null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => input.on('lock', locked()));
  document.addEventListener('pointerlockerror', () => (lockOk = false));
}

/* ---- controller ---- */
const DEAD = 0.16;
const pads = new Map(); // which buttons were down: a button already held when a pad is first seen does nothing
const axis = (v) => (Math.abs(v || 0) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));
const PAD = { 0: 'use', 2: 'kill', 3: 'report', 1: 'duct', 4: 'chat', 5: 'guide', 8: 'map', 11: 'view', 12: 'up', 13: 'down', 14: 'mic', 15: 'sab' }; // prettier-ignore
function pad(dt) {
  let out = null;
  for (const g of navigator.getGamepads?.() || []) {
    if (!g || !g.connected || g.buttons.length < 10) continue;
    const now = g.buttons.map((b) => b.pressed || b.value > 0.5);
    const was = pads.get(g.index) || now.map(() => true);
    const hit = (i) => now[i] && !was[i];
    const [ax, ay, bx, by] = [axis(g.axes[0]), axis(g.axes[1]), axis(g.axes[2]), axis(g.axes[3])];
    if (now.some((v, i) => v && !was[i]) || ax || ay || bx || by) used('pad');
    if (input.kind === 'pad') {
      if (hit(9)) input.on('menu', 0);
      if (now[7] !== was[7]) input.talk = now[7];
      if (input.active) {
        for (const [i, a] of Object.entries(PAD)) if (hit(+i)) input.on(a, 0);
        // slow for small movements, quick at the edge
        const c = (v) => Math.sign(v) * (Math.abs(v) * 0.45 + Math.abs(v) ** 3 * 0.55);
        input.lx -= c(bx) * dt * 3.4 * input.sens;
        input.ly -= c(by) * dt * 2.3 * input.sens * (input.invert ? -1 : 1);
        out = [ax, ay];
      } else {
        // menus: the stick or the cross moves between buttons
        const t = performance.now();
        const [dx, dy] = [now[15] - now[14] || (Math.abs(ax) > 0.6 ? Math.sign(ax) : 0), now[13] - now[12] || (Math.abs(ay) > 0.6 ? Math.sign(ay) : 0)]; // prettier-ignore
        if ((dx || dy) && t > (pad.next || 0)) {
          input.on('nav', [dx, dy]);
          pad.next = t + (pad.held ? 130 : 330);
          pad.held = true;
        } else if (!dx && !dy) {
          pad.held = false;
          pad.next = 0;
        }
        if (hit(0)) input.on('press', 0);
        if (now[0] !== was[0]) input.on('hold', now[0] ? 1 : 0);
        if (hit(1)) input.on('menu', 0);
        if (hit(8)) input.on('close', 'pad');
        if (hit(4)) input.on('page', -1);
        if (hit(5)) input.on('page', 1);
      }
    }
    pads.set(g.index, now);
  }
  return out;
}
/** Call once a frame. */
export function poll(dt) {
  const p = pad(dt);
  let [x, y] = [0, 0];
  if (input.active) {
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x;
    y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y;
    if (p) {
      x += p[0];
      y -= p[1];
    }
  }
  const l = Math.hypot(x, y);
  // a thumb on glass is never quite still
  if (l < 0.14) [x, y] = [0, 0];
  input.mx = l > 1 ? x / l : x;
  input.my = l > 1 ? y / l : y;
  input.soft = keys.has('ShiftLeft') || keys.has('ShiftRight');
}
/** A buzz in the hands, when there is something to buzz. */
export function buzz(strong = 0.4, ms = 90) {
  if (input.kind === 'pad')
    for (const g of navigator.getGamepads?.() || [])
      g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.7 })?.catch?.(() => {}); // prettier-ignore
  else if (input.kind === 'touch') navigator.vibrate?.(Math.min(60, ms * 0.3));
}
