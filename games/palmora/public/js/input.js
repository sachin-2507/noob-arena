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
};
const keys = {};
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
    e.preventDefault();
  IN.mode = 'kb';
  if (!keys[e.code]) {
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
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

/* mouse look with pointer lock */
const canvas = renderer.domElement;
canvas.addEventListener('click', () => {
  if (IN.blocked || MOBILE) return;
  if (canvas.requestPointerLock) canvas.requestPointerLock();
});
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) {
    IN.lx += e.movementX;
    IN.ly += e.movementY;
    IN.lastLook = performance.now();
  }
});
canvas.addEventListener('wheel', (e) => {
  if (typeof onWheel === 'function') onWheel(e.deltaY);
});

/* ---------------- touch ---------------- */
const TOUCH = { stick: null, look: null, sx: 0, sy: 0, x: 0, y: 0 };
const stickEl = $('stick'),
  knobEl = $('knob');
function touchOn(el) {
  return el && el.closest && el.closest('.tb, .ui, button, input, .panel');
}
addEventListener(
  'touchstart',
  (e) => {
    IN.mode = 'touch';
    if (IN.blocked) return;
    for (const t of e.changedTouches) {
      if (touchOn(t.target)) continue;
      if (t.clientX < innerWidth * 0.42 && !TOUCH.stick) {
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
        const dx = TOUCH.x - TOUCH.sx,
          dy = TOUCH.y - TOUCH.sy,
          l = Math.hypot(dx, dy),
          m = 55;
        const k = l > m ? m / l : 1;
        knobEl.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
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
      stickEl.style.display = 'none';
    }
    if (t.identifier === TOUCH.look) TOUCH.look = null;
  }
}
addEventListener('touchend', touchEnd, { passive: true });
addEventListener('touchcancel', touchEnd, { passive: true });
const touchHeld = {};
document.querySelectorAll('#touch .tb').forEach((b) => {
  const k = b.dataset.k;
  const down = (e) => {
    e.preventDefault();
    IN.mode = 'touch';
    touchHeld[k] = true;
    IN.pressed[k] = true;
    b.classList.add('on');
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
const PAD = { prev: [], id: '' };
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let p = null;
  for (const g of pads) if (g && g.connected) p = p || g;
  if (!p) return null;
  const dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
  const b = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
  const s = {
    lx: dz(p.axes[0] || 0),
    ly: dz(p.axes[1] || 0),
    rx: dz(p.axes[2] || 0),
    ry: dz(p.axes[3] || 0),
    b: [],
  };
  for (let i = 0; i < 17; i++) s.b[i] = b(i);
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
  };
  for (const i in map) if (s.b[i] > 0.5 && !(PAD.prev[i] > 0.5)) IN.pressed[map[i]] = true;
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
  H.down = k('KeyZ') || k('ControlLeft') || !!touchHeld.down;
  H.yawL = k('KeyQ') || !!touchHeld.yawL;
  H.yawR = k('KeyE') || !!touchHeld.yawR;
  H.gas = !!touchHeld.gas;
  H.brake = !!touchHeld.brake;
  H.hb = k('Space') || !!touchHeld.hb;
  if (TOUCH.stick !== null) {
    const dx = TOUCH.x - TOUCH.sx,
      dy = TOUCH.y - TOUCH.sy;
    mx = clamp(dx / 55, -1, 1);
    my = clamp(-dy / 55, -1, 1);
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
    for (const k in touchHeld) touchHeld[k] = false;
    TOUCH.stick = null;
    TOUCH.look = null;
    stickEl.style.display = 'none';
  }
}
