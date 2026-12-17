// Responsive touch swipes (instant 22px touchmove), desktop mouse-drag swipes, keyboard, gamepad, and 140ms action buffer.
export function createInput(handlers = {}) {
  const queue = [];
  const BUFFER_MS = 140;
  const SWIPE_PX = 22;

  function push(act) {
    const exp = performance.now() + BUFFER_MS;
    // Refresh jump/roll buffer if already queued so mashing doesn't trigger a stray second action on landing,
    // while keeping left/right distinct so rapid double-lane switches stay snappy.
    if (act === 'jump' || act === 'roll') {
      const existing = queue.find((item) => item.act === act);
      if (existing) {
        existing.exp = exp;
        return;
      }
    }
    queue.push({ act, exp });
  }

  function consume(fn) {
    const now = performance.now();
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].exp < now) {
        queue.splice(i, 1);
        i--;
        continue;
      }
      if (fn(queue[i].act)) {
        queue.splice(i, 1);
        i--;
      }
    }
  }

  function ignoreTarget(t) {
    return !!(
      t &&
      t.closest &&
      t.closest('button, a, input, select, textarea, .card, .shopRow, .missRow, .tab')
    );
  }

  // Ensure game container & canvas never trigger mobile browser scroll/zoom/bounce
  const gameEl = typeof document !== 'undefined' ? document.getElementById('game') : null;
  if (gameEl) {
    gameEl.style.touchAction = 'none';
    const canvas = gameEl.querySelector('canvas');
    if (canvas) canvas.style.touchAction = 'none';
  }

  // Keyboard
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.code;
    if (k === 'ArrowLeft' || k === 'KeyA') {
      e.preventDefault();
      push('left');
    } else if (k === 'ArrowRight' || k === 'KeyD') {
      e.preventDefault();
      push('right');
    } else if (k === 'ArrowUp' || k === 'KeyW' || k === 'Space') {
      e.preventDefault();
      push('jump');
    } else if (k === 'ArrowDown' || k === 'KeyS') {
      e.preventDefault();
      push('roll');
    } else if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'KeyE') {
      handlers.onBoard?.();
    } else if (k === 'Escape' || k === 'KeyP') {
      handlers.onPause?.();
    }
  });

  // Touch swipes (instant 22px threshold on touchmove with gesture lock) + double-tap
  let touchId = null;
  let sx = 0;
  let sy = 0;
  let fired = false;
  let lastTapAt = 0;

  window.addEventListener(
    'touchstart',
    (e) => {
      if (ignoreTarget(e.target)) return;
      if (touchId === null && e.changedTouches.length) {
        const t = e.changedTouches[0];
        touchId = t.identifier;
        sx = t.clientX;
        sy = t.clientY;
        fired = false;
      }
    },
    { passive: true },
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      if (touchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== touchId) continue;
        if (e.cancelable) e.preventDefault();
        if (fired) break;
        const dx = t.clientX - sx;
        const dy = t.clientY - sy;
        if (Math.abs(dx) < SWIPE_PX && Math.abs(dy) < SWIPE_PX) break;
        fired = true;
        if (Math.abs(dx) > Math.abs(dy)) push(dx < 0 ? 'left' : 'right');
        else push(dy < 0 ? 'jump' : 'roll');
        break;
      }
    },
    { passive: false },
  );

  function endTouch(e, allowDoubleTap) {
    for (const t of e.changedTouches) {
      if (t.identifier !== touchId) continue;
      if (allowDoubleTap && !fired && !ignoreTarget(e.target)) {
        const now = performance.now();
        if (now - lastTapAt < 280) {
          handlers.onBoard?.();
          lastTapAt = 0;
        } else {
          lastTapAt = now;
        }
      }
      touchId = null;
      fired = false;
      break;
    }
  }

  window.addEventListener('touchend', (e) => endTouch(e, true), { passive: true });
  window.addEventListener('touchcancel', (e) => endTouch(e, false), { passive: true });

  // Desktop mouse-drag swipe (ignoring UI buttons/cards)
  let mouseDown = false;
  let msx = 0;
  let msy = 0;
  let mouseFired = false;

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || ignoreTarget(e.target)) return;
    mouseDown = true;
    msx = e.clientX;
    msy = e.clientY;
    mouseFired = false;
  });

  window.addEventListener('mousemove', (e) => {
    if (!mouseDown || mouseFired) return;
    const dx = e.clientX - msx;
    const dy = e.clientY - msy;
    if (Math.abs(dx) < SWIPE_PX && Math.abs(dy) < SWIPE_PX) return;
    mouseFired = true;
    if (Math.abs(dx) > Math.abs(dy)) push(dx < 0 ? 'left' : 'right');
    else push(dy < 0 ? 'jump' : 'roll');
  });

  function resetPointerState() {
    mouseDown = false;
    mouseFired = false;
  }

  window.addEventListener('mouseup', resetPointerState);
  window.addEventListener('blur', () => {
    resetPointerState();
    touchId = null;
    fired = false;
    queue.length = 0;
  });

  // Gamepad polling: only while a pad is plugged in (most players never connect one, and this runs every
  // frame), and a pad that was unplugged with a button held doesn't come back with that button stuck
  let prevButtons = [];
  let stickLockX = false;
  let stickLockY = false;
  const firstPad = () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads) if (g && g.connected) return g;
    return null;
  };
  let padLive = !!firstPad();
  window.addEventListener('gamepadconnected', () => (padLive = true));
  window.addEventListener('gamepaddisconnected', () => {
    padLive = !!firstPad();
    prevButtons = [];
    stickLockX = stickLockY = false;
  });

  function pollGamepad() {
    if (!padLive) return;
    const gp = firstPad();
    if (!gp) return;
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const hit = (i) => btn(i) && !prevButtons[i];

    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    if (hit(14) || (!stickLockX && ax < -0.55)) {
      push('left');
      stickLockX = true;
    } else if (hit(15) || (!stickLockX && ax > 0.55)) {
      push('right');
      stickLockX = true;
    } else if (Math.abs(ax) < 0.25) stickLockX = false;

    if (hit(0) || hit(12) || (!stickLockY && ay < -0.55)) {
      push('jump');
      stickLockY = true;
    } else if (hit(1) || hit(13) || (!stickLockY && ay > 0.55)) {
      push('roll');
      stickLockY = true;
    } else if (Math.abs(ay) < 0.25) stickLockY = false;

    if (hit(2) || hit(5)) handlers.onBoard?.();
    if (hit(9)) handlers.onPause?.();

    prevButtons = gp.buttons.map((b) => !!b.pressed);
  }

  // the menus read the same pad, and skip the browser's pad list too while none is plugged in
  const pad = () => (padLive ? firstPad() : null);
  const onPadLost = (fn) => window.addEventListener('gamepaddisconnected', fn);
  return { consume, pollGamepad, pad, onPadLost, clear: () => (queue.length = 0) };
}
