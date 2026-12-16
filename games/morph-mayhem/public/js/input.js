/* Controls: keyboard and mouse, touch screen and game controllers all fill the same `inp` state. */

const BTN = [
  'attack',
  'power',
  'jump',
  'dodge',
  'morph',
  'pause',
  'confirm',
  'back',
  'left',
  'right',
  'up',
  'down',
];
const inp = {
  mx: 0,
  my: 0, // move: x right, y forward (-1..1)
  lookX: 0,
  lookY: 0, // camera turn this frame (radians)
  held: {},
  down: {},
  quick: 0, // 1..3 when a number key picks a form directly
  lastLook: 0,
};
let inputMode = MOBILE ? 'touch' : 'kb';
function setInputMode(m) {
  if (m === inputMode) return;
  inputMode = m;
  document.body.dataset.input = m;
  if (window.onInputMode) onInputMode(m);
}
document.body.dataset.input = inputMode;
function press(b) {
  if (!inp.held[b]) inp.down[b] = true;
  inp.held[b] = true;
}
function release(b) {
  inp.held[b] = false;
}
function endFrameInput() {
  inp.down = {};
  inp.lookX = inp.lookY = 0;
  inp.quick = 0;
}

/* ---------- keyboard and mouse ---------- */
const keys = {};
const KEYMAP = {
  KeyJ: 'attack',
  KeyK: 'power',
  Space: 'jump',
  ShiftLeft: 'dodge',
  ShiftRight: 'dodge',
  KeyL: 'dodge',
  KeyE: 'morph',
  KeyQ: 'morph',
  Escape: 'pause',
  KeyP: 'pause',
  Enter: 'confirm',
  Backspace: 'back',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
};
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input')) return;
  initAudio();
  setInputMode('kb');
  keys[e.code] = true;
  const b = KEYMAP[e.code];
  if (b && !e.repeat) press(b);
  if (/^Digit[1-3]$/.test(e.code)) inp.quick = +e.code[5];
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code))
    e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  const b = KEYMAP[e.code];
  if (b) {
    // a button bound to two keys stays held while either is down
    const still = Object.entries(KEYMAP).some(([k, v]) => v === b && keys[k]);
    if (!still) release(b);
  }
});
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  for (const b of BTN) release(b);
});
const canvas = renderer.domElement;
let mouseDrag = false;
canvas.addEventListener('mousedown', (e) => {
  initAudio();
  setInputMode('kb');
  if (window.gameState === 'play' && !document.pointerLockElement && canvas.requestPointerLock) {
    try {
      const r = canvas.requestPointerLock();
      if (r && r.catch) r.catch(() => {});
    } catch {}
  }
  if (e.button === 0) press('attack');
  if (e.button === 2) press('power');
  mouseDrag = true;
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) release('attack');
  if (e.button === 2) release('power');
  mouseDrag = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || mouseDrag) {
    inp.lookX -= e.movementX * 0.0032;
    inp.lookY -= e.movementY * 0.0026;
    inp.lastLook = performance.now();
  }
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && window.gameState === 'play' && window.pauseGame) pauseGame();
});
function keyMove() {
  let x = 0,
    y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y += 1;
  if (keys.KeyS || keys.ArrowDown) y -= 1;
  const l = Math.hypot(x, y);
  return l ? [x / l, y / l] : [0, 0];
}

/* ---------- touch ---------- */
const touch = { sid: null, sx: 0, sy: 0, mx: 0, my: 0, lid: null, lx: 0, ly: 0 };
{
  const zone = $('touch'),
    stick = $('stick'),
    knob = $('knob');
  zone.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      initAudio();
      setInputMode('touch');
      // a finger whose touchend never came (the app was switched mid-touch) must not keep the stick
      const on = (id) => [...e.touches].some((t) => t.identifier === id);
      if (touch.sid !== null && !on(touch.sid)) end({ changedTouches: [{ identifier: touch.sid }] });
      if (touch.lid !== null && !on(touch.lid)) touch.lid = null;
      for (const t of e.changedTouches) {
        if (touch.sid === null && t.clientX < innerWidth * 0.45) {
          touch.sid = t.identifier;
          touch.sx = t.clientX;
          touch.sy = t.clientY;
          stick.style.left = t.clientX + 'px';
          stick.style.top = t.clientY + 'px';
          stick.classList.add('on');
          knob.style.transform = '';
        } else if (touch.lid === null) {
          touch.lid = t.identifier;
          touch.lx = t.clientX;
          touch.ly = t.clientY;
        }
      }
    },
    { passive: false },
  );
  zone.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === touch.sid) {
          let dx = t.clientX - touch.sx,
            dy = t.clientY - touch.sy;
          const R = 56,
            l = Math.hypot(dx, dy);
          if (l > R) {
            // drag the stick along so it never feels stuck
            touch.sx += (dx * (l - R)) / l;
            touch.sy += (dy * (l - R)) / l;
            stick.style.left = touch.sx + 'px';
            stick.style.top = touch.sy + 'px';
            dx *= R / l;
            dy *= R / l;
          }
          touch.mx = dx / R;
          touch.my = -dy / R;
          knob.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (t.identifier === touch.lid) {
          inp.lookX -= (t.clientX - touch.lx) * 0.0068;
          inp.lookY -= (t.clientY - touch.ly) * 0.005;
          touch.lx = t.clientX;
          touch.ly = t.clientY;
          inp.lastLook = performance.now();
        }
      }
    },
    { passive: false },
  );
  function end(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === touch.sid) {
        touch.sid = null;
        touch.mx = touch.my = 0;
        stick.classList.remove('on');
      }
      if (t.identifier === touch.lid) touch.lid = null;
    }
  }
  zone.addEventListener('touchend', end);
  zone.addEventListener('touchcancel', end);
  for (const el of document.querySelectorAll('[data-btn]')) {
    const b = el.dataset.btn;
    el.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        initAudio();
        setInputMode('touch');
        el.classList.add('on');
        press(b);
      },
      { passive: false },
    );
    const up = (e) => {
      e.preventDefault();
      el.classList.remove('on');
      release(b);
    };
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up);
    // mouse clicks on the on-screen buttons too (tablets with a mouse, testing on a computer)
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      press(b);
      setTimeout(() => release(b), 120);
    });
  }
}

/* ---------- game controllers ---------- */
const PAD = {
  0: 'jump',
  1: 'dodge',
  2: 'attack',
  3: 'power',
  4: 'morph',
  5: 'morph',
  7: 'morph',
  6: 'dodge',
  9: 'pause',
  8: 'pause',
};
const padPrev = {};
let padMove = [0, 0];
function pollPads() {
  padMove = [0, 0];
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p || !p.connected) continue;
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    const lx = dz(p.axes[0] || 0),
      ly = dz(p.axes[1] || 0),
      rx = dz(p.axes[2] || 0),
      ry = dz(p.axes[3] || 0);
    if (!padPrev[p.index]) {
      // first sight of this controller: buttons already held (A from the lobby) aren't presses
      const first = (padPrev[p.index] = {});
      p.buttons.forEach((b, i) => {
        const on = b.pressed || b.value > 0.5;
        first[i] = on;
        if (PAD[i]) first['n' + PAD[i]] = first['n' + PAD[i]] || on;
      });
      continue;
    }
    const prev = padPrev[p.index];
    let any = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) > 0.3;
    if (lx || ly) padMove = [lx, -ly];
    if (rx || ry) {
      inp.lookX -= rx * 0.045;
      inp.lookY -= ry * 0.03;
      inp.lastLook = performance.now();
    }
    const pressedNow = {};
    p.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.5;
      if (on) any = true;
      const name = PAD[i];
      if (name) pressedNow[name] = pressedNow[name] || on;
      if (i === 0 && on && !prev[i]) press('confirm');
      if (i === 1 && on && !prev[i]) press('back');
      if (i === 14 && on && !prev[i]) press('left');
      if (i === 15 && on && !prev[i]) press('right');
      if (i === 12 && on && !prev[i]) press('up');
      if (i === 13 && on && !prev[i]) press('down');
      prev[i] = on;
    });
    // stick flicks count as left / right in menus
    const sx = lx > 0.6 ? 1 : lx < -0.6 ? -1 : 0,
      sy = ly > 0.6 ? 1 : ly < -0.6 ? -1 : 0;
    if (sx !== (prev.sx || 0) && sx) press(sx > 0 ? 'right' : 'left');
    if (sy !== (prev.sy || 0) && sy) press(sy > 0 ? 'down' : 'up');
    prev.sx = sx;
    prev.sy = sy;
    for (const name of new Set(Object.values(PAD))) {
      if (pressedNow[name] && !prev['n' + name]) press(name);
      if (!pressedNow[name] && prev['n' + name]) release(name);
      prev['n' + name] = pressedNow[name];
    }
    if (any) setInputMode('pad');
  }
}
addEventListener('gamepadconnected', () => setInputMode('pad'));

// Combine every source into inp.mx / inp.my.
function readMove() {
  pollPads();
  let [x, y] = keyMove();
  if (!x && !y) [x, y] = padMove;
  if (!x && !y && touch.sid !== null) [x, y] = [touch.mx, touch.my];
  inp.mx = clamp(x, -1, 1);
  inp.my = clamp(y, -1, 1);
}
