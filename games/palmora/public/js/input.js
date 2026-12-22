/* Palmora input: keyboard + mouse, touch (a joystick, a look pad and buttons) and game controllers all
   write into IN. held = keys down now, pressed = went down this frame (cleared after each frame). */
'use strict';

const IN = {
  mx: 0,
  my: 0,
  lx: 0,
  ly: 0,
  held: {},
  pressed: {},
  blocked: true,
  mode: MOBILE ? 'touch' : 'kb',
  lastLook: 0,
};
const KEYMAP = {
  KeyF: 'enter',
  Enter: 'enter',
  KeyE: 'act',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Space: 'jump',
  KeyH: 'horn',
  KeyC: 'cam',
  KeyR: 'radio',
  KeyM: 'map',
  Tab: 'map',
  KeyP: 'phone',
  Escape: 'phone',
  KeyZ: 'down',
  KeyQ: 'yawL',
  KeyG: 'mission',
  KeyX: 'skip',
  KeyB: 'back',
  KeyV: 'flare',
  KeyY: 'duo',
  KeyN: 'duoFollow',
};
const keys = {};
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
    e.preventDefault();
  IN.mode = 'kb';
  // keys pressed while a menu has the input (phone, shop, map) must not also act in the game
  if (!keys[e.code] && !IN.blocked) {
    const k = KEYMAP[e.code];
    if (k) IN.pressed[k] = true;
    if (e.code === 'KeyE') IN.pressed.yawR = true;
  }
  keys[e.code] = true;
  if (typeof onKeyUI === 'function') onKeyUI(e);
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
/* losing focus (alt-tab, a call coming in, the app going to the background) must never leave a key,
   a button or the stick held down */
function PLR_releaseAll() {
  for (const k in keys) keys[k] = false;
  for (const k in touchHeld) touchHeld[k] = false;
  document.querySelectorAll('#touch .tb.on').forEach((b) => b.classList.remove('on'));
  TOUCH.stick = null;
  TOUCH.look = null;
  TOUCH.run = false;
  if (stickEl) stickEl.style.display = 'none';
}
addEventListener('blur', PLR_releaseAll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) PLR_releaseAll();
});

/* mouse look with pointer lock */
const canvas = renderer.domElement;
canvas.addEventListener('click', () => {
  if (IN.blocked || MOBILE) return;
  if (canvas.requestPointerLock) {
    // some browsers (embedded frames, some phones) refuse mouse lock: drag-to-look still works
    const r = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => {});
  }
});
const PLR_drag = { on: false, x: 0, y: 0 };
canvas.addEventListener('mousedown', (e) => {
  if (IN.blocked || MOBILE) return;
  PLR_drag.on = true;
  PLR_drag.x = e.clientX;
  PLR_drag.y = e.clientY;
});
addEventListener('mouseup', () => (PLR_drag.on = false));
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) {
    // ignore the odd huge jump some browsers report when the lock starts
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    IN.lx += e.movementX;
    IN.ly += e.movementY;
    IN.lastLook = performance.now();
  } else if (PLR_drag.on && !IN.blocked) {
    // no pointer lock (refused, or not granted yet): drag with the button held to look around
    IN.lx += e.clientX - PLR_drag.x;
    IN.ly += e.clientY - PLR_drag.y;
    PLR_drag.x = e.clientX;
    PLR_drag.y = e.clientY;
    IN.lastLook = performance.now();
  }
});
canvas.addEventListener('wheel', (e) => {
  if (typeof onWheel === 'function') onWheel(e.deltaY);
});

/* ---------------- touch ---------------- */
const TOUCH = { stick: null, look: null, sx: 0, sy: 0, x: 0, y: 0, run: false };
const PLR_STICK_R = 55; // px the knob can travel
const touchHeld = {};
const stickEl = $('stick'),
  knobEl = $('knob');
function touchOn(el) {
  return el && el.closest && el.closest('.tb, .ui, button, input, .panel');
}
addEventListener(
  'touchstart',
  (e) => {
    IN.mode = 'touch';
    PLR_touchHeal(e);
    // a touch screen on a laptop: bring the on-screen controls up the first time it is used
    const tr = $('touch');
    if (tr && tr.hidden && tr.dataset.mode && tr.dataset.mode !== 'none') tr.hidden = false;
    if (IN.blocked) return;
    for (const t of e.changedTouches) {
      if (touchOn(t.target)) continue;
      if (t.clientX < innerWidth * 0.42 && TOUCH.stick === null) {
        TOUCH.stick = t.identifier;
        TOUCH.sx = t.clientX;
        TOUCH.sy = t.clientY;
        TOUCH.x = TOUCH.sx;
        TOUCH.y = TOUCH.sy;
        stickEl.style.display = 'block';
        stickEl.style.left = TOUCH.sx + 'px';
        stickEl.style.top = TOUCH.sy + 'px';
        knobEl.style.transform = 'translate(-50%,-50%)';
      } else if (TOUCH.look === null) {
        TOUCH.look = t.identifier;
        TOUCH.lx = t.clientX;
        TOUCH.ly = t.clientY;
      }
    }
  },
  { passive: true },
);
addEventListener(
  'touchmove',
  (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === TOUCH.stick) {
        TOUCH.x = t.clientX;
        TOUCH.y = t.clientY;
        let dx = TOUCH.x - TOUCH.sx,
          dy = TOUCH.y - TOUCH.sy,
          l = Math.hypot(dx, dy);
        const m = PLR_STICK_R;
        // dragging well past the ring runs; dragging further pulls the whole stick along
        TOUCH.run = l > m * 1.35;
        if (l > m * 1.9) {
          const pull = l - m * 1.9;
          TOUCH.sx += (dx / l) * pull;
          TOUCH.sy += (dy / l) * pull;
          dx = TOUCH.x - TOUCH.sx;
          dy = TOUCH.y - TOUCH.sy;
          l = Math.hypot(dx, dy);
          stickEl.style.left = TOUCH.sx + 'px';
          stickEl.style.top = TOUCH.sy + 'px';
        }
        const k = l > m ? m / l : 1;
        knobEl.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
        stickEl.classList.toggle('run', TOUCH.run);
      } else if (t.identifier === TOUCH.look) {
        IN.lx += (t.clientX - TOUCH.lx) * 1.6;
        IN.ly += (t.clientY - TOUCH.ly) * 1.6;
        TOUCH.lx = t.clientX;
        TOUCH.ly = t.clientY;
        IN.lastLook = performance.now();
      }
    }
  },
  { passive: true },
);
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === TOUCH.stick) {
      TOUCH.stick = null;
      TOUCH.run = false;
      stickEl.style.display = 'none';
      stickEl.classList.remove('run');
    }
    if (t.identifier === TOUCH.look) TOUCH.look = null;
  }
  PLR_touchHeal(e);
}
/* forget any finger the browser no longer reports (a lost touchend would otherwise leave the stick stuck) */
function PLR_touchHeal(e) {
  const live = e.touches;
  if (!live) return;
  const has = (id) => {
    for (let i = 0; i < live.length; i++) if (live[i].identifier === id) return true;
    return false;
  };
  if (TOUCH.stick !== null && !has(TOUCH.stick)) {
    TOUCH.stick = null;
    TOUCH.run = false;
    stickEl.style.display = 'none';
  }
  if (TOUCH.look !== null && !has(TOUCH.look)) TOUCH.look = null;
  if (live.length === 0)
    for (const k in touchHeld)
      if (touchHeld[k]) {
        touchHeld[k] = false;
        const b = document.querySelector(`#touch .tb[data-k="${k}"]`);
        if (b) b.classList.remove('on');
      }
}
addEventListener('touchend', touchEnd, { passive: true });
addEventListener('touchcancel', touchEnd, { passive: true });
document.querySelectorAll('#touch .tb').forEach((b) => {
  const k = b.dataset.k;
  const down = (e) => {
    e.preventDefault();
    if (e.type === 'mousedown' && e.button !== 0) return;
    if (e.type === 'touchstart') IN.mode = 'touch';
    if (!touchHeld[k]) IN.pressed[k] = true;
    touchHeld[k] = true;
    b.classList.add('on');
    const ua = navigator.userActivation;
    if (navigator.vibrate && e.type === 'touchstart' && (!ua || ua.hasBeenActive)) {
      try {
        navigator.vibrate(8);
      } catch (err) {}
    }
  };
  const up = (e) => {
    e.preventDefault();
    touchHeld[k] = false;
    b.classList.remove('on');
  };
  b.addEventListener('touchstart', down, { passive: false });
  b.addEventListener('touchend', up, { passive: false });
  b.addEventListener('touchcancel', up, { passive: false });
  b.addEventListener('mousedown', down);
  b.addEventListener('mouseup', up);
  b.addEventListener('mouseleave', up);
});
function setTouchMode(mode) {
  // mode: foot, car, boat, plane, heli, none
  const root = $('touch');
  root.dataset.mode = mode;
  root.hidden = !(IN.mode === 'touch' || MOBILE) || mode === 'none';
}

/* ---------------- gamepad ---------------- */
const PAD = { prev: null, id: '' }; // prev stays null until the first read: buttons held then aren't presses
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let p = null;
  for (const g of pads) if (g && g.connected) p = p || g;
  PAD.s = PAD.hit = null;
  if (!p) return null;
  const dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
  // the right stick gets a curve: fine aim near the centre, fast turns at the edge
  const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
  const b = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
  const s = {
    lx: dz(p.axes[0] || 0),
    ly: dz(p.axes[1] || 0),
    rx: curve(dz(p.axes[2] || 0)),
    ry: curve(dz(p.axes[3] || 0)),
    b: [],
  };
  for (let i = 0; i < 17; i++) s.b[i] = b(i);
  if (!PAD.prev) PAD.prev = s.b.slice();
  const active =
    Math.abs(s.lx) + Math.abs(s.ly) + Math.abs(s.rx) + Math.abs(s.ry) > 0.2 || s.b.some((x) => x > 0.5);
  if (active) IN.mode = 'pad';
  const map = {
    0: 'jump',
    1: 'horn',
    2: 'sprint',
    3: 'enter',
    4: 'yawL',
    5: 'yawR',
    8: 'map',
    9: 'phone',
    12: 'radio',
    13: 'cam',
    14: 'act',
    15: 'act',
    11: 'back',
  };
  for (const i in map) if (s.b[i] > 0.5 && !(PAD.prev[i] > 0.5)) IN.pressed[map[i]] = true;
  // this frame's state and fresh presses, for finding a way through the menus
  PAD.hit = s.b.map((v, i) => v > 0.5 && !(PAD.prev[i] > 0.5));
  PAD.s = s;
  PAD.prev = s.b.slice();
  PAD.id = p.id;
  return s;
}

/* called once per frame before the game reads IN */
function pollInput(dt) {
  const k = (c) => !!keys[c];
  let mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  let my = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
  const H = IN.held;
  H.sprint = k('ShiftLeft') || k('ShiftRight') || !!touchHeld.sprint;
  H.jump = k('Space') || !!touchHeld.jump;
  H.horn = k('KeyH') || !!touchHeld.horn;
  H.up = k('ShiftLeft') || k('ShiftRight') || k('Space') || !!touchHeld.up;
  H.down = k('KeyZ') || !!touchHeld.down;
  H.yawL = k('KeyQ') || !!touchHeld.yawL;
  H.yawR = k('KeyE') || !!touchHeld.yawR;
  H.gas = !!touchHeld.gas;
  H.brake = !!touchHeld.brake;
  H.hb = k('Space') || !!touchHeld.hb;
  H.back = k('KeyB');
  if (TOUCH.stick !== null) {
    // round stick with a small dead zone, rescaled so small moves still creep
    const dx = TOUCH.x - TOUCH.sx,
      dy = TOUCH.y - TOUCH.sy,
      l = Math.hypot(dx, dy) / PLR_STICK_R;
    if (l > 0.12) {
      const m = Math.min(1, (l - 0.12) / 0.8) / l;
      mx = (dx / PLR_STICK_R) * m;
      my = (-dy / PLR_STICK_R) * m;
    } else mx = my = 0;
    if (TOUCH.run) H.sprint = true;
  }
  const pad = readPad();
  if (pad) {
    if (Math.abs(pad.lx) > Math.abs(mx)) mx = pad.lx;
    if (Math.abs(pad.ly) > Math.abs(my)) my = -pad.ly;
    if (pad.rx || pad.ry) {
      IN.lx += pad.rx * 900 * dt;
      IN.ly += pad.ry * 600 * dt;
      IN.lastLook = performance.now();
    }
    H.gas = H.gas || pad.b[7] > 0.1;
    H.brake = H.brake || pad.b[6] > 0.1;
    H.gasV = pad.b[7];
    H.brakeV = pad.b[6];
    H.up = H.up || pad.b[7] > 0.3;
    H.down = H.down || pad.b[6] > 0.3;
    H.hb = H.hb || pad.b[0] > 0.5;
    H.jump = H.jump || pad.b[0] > 0.5;
    H.sprint = H.sprint || pad.b[2] > 0.5;
    H.horn = H.horn || pad.b[1] > 0.5;
    H.yawL = H.yawL || pad.b[4] > 0.5;
    H.yawR = H.yawR || pad.b[5] > 0.5;
    H.sprint = H.sprint || pad.b[10] > 0.5;
    H.back = H.back || pad.b[11] > 0.5;
  } else {
    H.gasV = H.gas ? 1 : 0;
    H.brakeV = H.brake ? 1 : 0;
  }
  IN.mx = mx;
  IN.my = my;
}
function endInputFrame() {
  IN.pressed = {};
  IN.lx = 0;
  IN.ly = 0;
}
function blockInput(on) {
  IN.blocked = on;
  if (on) {
    if (document.pointerLockElement) document.exitPointerLock();
    PLR_releaseAll();
    PLR_drag.on = false;
  }
}
