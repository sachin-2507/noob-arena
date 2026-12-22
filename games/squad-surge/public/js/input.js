// Player input: mouse + keyboard (pointer lock), gamepad, and touch (virtual stick, look pad, buttons).
// Produces the input object hero.js reads each frame, plus camera look deltas.
//
//   const input = createInput(canvas, uiRoot, { settings })
//   input.frame(dt) → { mx, my, sprint, jump, jumpPressed, attack, attackPressed, p1Pressed, p2Pressed,
//                       ultPressed, interact, lookX, lookY, pause, scoreboard, ping }
//   input.lock() / input.unlock(), input.locked, input.mode ('kbm' | 'pad' | 'touch'), input.dispose()

const KEYS = {
  fwd: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  p1: ['KeyQ'],
  p2: ['KeyE'],
  ult: ['KeyR', 'KeyF'],
  interact: ['KeyG', 'KeyC'],
  scoreboard: ['Tab'],
  ping: ['KeyT'],
};

export function createInput(canvas, uiRoot, { settings = {} } = {}) {
  const down = new Set();
  const pressed = new Set();
  let mouseL = false;
  let mouseLPressed = false;
  let lookX = 0;
  let lookY = 0;
  let pausePressed = false;
  let mode = 'kbm';
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) mode = 'touch';

  const api = {
    get locked() {
      return document.pointerLockElement === canvas;
    },
    get mode() {
      return mode;
    },
    enabled: false,
    settings,
    lock() {
      if (mode === 'touch' || api.locked) return;
      try {
        const p = canvas.requestPointerLock({ unadjustedMovement: true });
        if (p && p.catch) p.catch(() => canvas.requestPointerLock()?.catch?.(() => {}));
      } catch {
        canvas.requestPointerLock?.();
      }
    },
    unlock() {
      if (document.pointerLockElement) document.exitPointerLock();
    },
  };

  const has = (k) => KEYS[k].some((c) => down.has(c));
  const was = (k) => KEYS[k].some((c) => pressed.has(c));

  const onKey = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.type === 'keydown') {
      if (e.code === 'Escape') pausePressed = true;
      if (!api.enabled) return;
      if (e.code === 'Tab') e.preventDefault();
      if (!e.repeat) pressed.add(e.code);
      down.add(e.code);
      mode = 'kbm';
    } else down.delete(e.code);
  };
  const onMouseMove = (e) => {
    if (!api.locked || !api.enabled) return;
    lookX += e.movementX || 0;
    lookY += e.movementY || 0;
    mode = 'kbm';
  };
  const onMouseDown = (e) => {
    if (!api.enabled) return;
    if (!api.locked) {
      api.lock();
      return;
    }
    if (e.button === 0) {
      mouseL = true;
      mouseLPressed = true;
    } else if (e.button === 2) pressed.add('KeyE');
    else if (e.button === 1) pressed.add('KeyQ');
  };
  const onMouseUp = (e) => {
    if (e.button === 0) mouseL = false;
  };
  const onBlur = () => {
    down.clear();
    mouseL = false;
    releaseTouch();
  };
  // Switching apps mid-touch: the fingers' pointerup never arrives, so let go of everything here
  // (otherwise the hero keeps running or firing after coming back).
  let releaseTouch = () => {};
  const onLockChange = () => {
    if (!api.locked) {
      down.clear();
      mouseL = false;
      if (api.enabled && mode === 'kbm') pausePressed = true; // Esc while locked: browsers eat the key
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);
  const onHide = () => document.hidden && onBlur(); // phones may switch apps without a blur
  document.addEventListener('visibilitychange', onHide);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', onLockChange);

  // ---------------------------------------------------------------------------- touch controls
  const touch = { stick: null, look: null, mx: 0, my: 0, buttons: {}, pressed: new Set(), held: new Set() };
  let touchEl = null;
  function buildTouch() {
    touchEl = document.createElement('div');
    touchEl.className = 'touch';
    touchEl.innerHTML = `
      <div class="t-stick"><div class="t-knob"></div></div>
      <div class="t-look"></div>
      <div class="t-btns">
        <button class="t-btn t-ult" data-b="ult">ULT</button>
        <button class="t-btn t-p2" data-b="p2">2</button>
        <button class="t-btn t-p1" data-b="p1">1</button>
        <button class="t-btn t-jump" data-b="jump">⤒</button>
        <button class="t-btn t-atk" data-b="attack">✦</button>
        <button class="t-btn t-use" data-b="interact">✚</button>
      </div>
      <button class="t-pause" data-b="pause">❚❚</button>`;
    uiRoot.appendChild(touchEl);
    const stick = touchEl.querySelector('.t-stick');
    const knob = touchEl.querySelector('.t-knob');
    const look = touchEl.querySelector('.t-look');
    stick.addEventListener('pointerdown', (e) => {
      try {
        stick.setPointerCapture(e.pointerId);
      } catch (_) {} // the pointer may already be gone
      touch.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      mode = 'touch';
    });
    stick.addEventListener('pointermove', (e) => {
      if (!touch.stick || touch.stick.id !== e.pointerId) return;
      const dx = e.clientX - touch.stick.x;
      const dy = e.clientY - touch.stick.y;
      const r = 56;
      const l = Math.hypot(dx, dy);
      const k = l > r ? r / l : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      touch.mx = (dx * k) / r;
      touch.my = (-dy * k) / r;
      touch.sprint = l > r * 1.25;
    });
    const endStick = (e) => {
      if (!touch.stick || touch.stick.id !== e.pointerId) return;
      touch.stick = null;
      touch.mx = touch.my = 0;
      touch.sprint = false;
      knob.style.transform = '';
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
    stick.addEventListener('lostpointercapture', endStick);
    look.addEventListener('pointerdown', (e) => {
      try {
        look.setPointerCapture(e.pointerId);
      } catch (_) {} // the pointer may already be gone
      touch.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    look.addEventListener('pointermove', (e) => {
      if (!touch.look || touch.look.id !== e.pointerId) return;
      lookX += (e.clientX - touch.look.x) * 2.2;
      lookY += (e.clientY - touch.look.y) * 2.2;
      touch.look.x = e.clientX;
      touch.look.y = e.clientY;
    });
    const endLook = (e) => {
      if (touch.look && touch.look.id === e.pointerId) touch.look = null;
    };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);
    look.addEventListener('lostpointercapture', endLook);
    for (const b of touchEl.querySelectorAll('[data-b]')) {
      const name = b.dataset.b;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try {
          b.setPointerCapture(e.pointerId);
        } catch (_) {} // the pointer may already be gone
        if (name === 'pause') pausePressed = true;
        touch.pressed.add(name);
        touch.held.add(name);
        b.classList.add('on');
        // the attack button doubles as a look pad: drag it to aim while firing
        if (name === 'attack') touch.atk = { id: e.pointerId, x: e.clientX, y: e.clientY };
      });
      b.addEventListener('pointermove', (e) => {
        if (name !== 'attack' || !touch.atk || touch.atk.id !== e.pointerId) return;
        lookX += (e.clientX - touch.atk.x) * 2.2;
        lookY += (e.clientY - touch.atk.y) * 2.2;
        touch.atk.x = e.clientX;
        touch.atk.y = e.clientY;
      });
      const up = () => {
        touch.held.delete(name);
        b.classList.remove('on');
        if (name === 'attack') touch.atk = null;
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    }
    releaseTouch = () => {
      touch.stick = touch.look = touch.atk = null;
      touch.mx = touch.my = 0;
      touch.sprint = false;
      knob.style.transform = '';
      touch.held.clear();
      for (const b of touchEl.querySelectorAll('[data-b].on')) b.classList.remove('on');
    };
  }
  if (isTouch) buildTouch();

  // ---------------------------------------------------------------------------- gamepad
  const padPrev = {};
  function readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') return p;
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }
  const dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);

  /** Every key, button and finger is let go (a menu opened over the game). */
  api.letGo = onBlur;
  api.showTouch = (on) => {
    if (touchEl) touchEl.style.display = on ? '' : 'none';
  };
  api.showTouch(false);

  /** Read everything once per frame. */
  api.frame = (dt) => {
    const sens = settings.sens ?? 1;
    const inv = settings.invertY ? -1 : 1;
    const out = {
      mx: 0,
      my: 0,
      sprint: false,
      jump: false,
      jumpPressed: false,
      attack: false,
      attackPressed: false,
      p1Pressed: false,
      p2Pressed: false,
      ultPressed: false,
      interact: false,
      lookX: 0,
      lookY: 0,
      pause: pausePressed,
      scoreboard: false,
      ping: false,
    };
    pausePressed = false;
    if (api.enabled) {
      // keyboard + mouse
      out.mx = (has('right') ? 1 : 0) - (has('left') ? 1 : 0);
      out.my = (has('fwd') ? 1 : 0) - (has('back') ? 1 : 0);
      out.sprint = has('sprint');
      out.jump = has('jump');
      out.jumpPressed = was('jump');
      out.attack = mouseL;
      out.attackPressed = mouseLPressed;
      out.p1Pressed = was('p1');
      out.p2Pressed = was('p2');
      out.ultPressed = was('ult');
      out.interact = has('interact');
      out.scoreboard = has('scoreboard');
      out.ping = was('ping');
      out.lookX = lookX * 0.0022 * sens;
      out.lookY = lookY * 0.0022 * sens * inv;
      // touch
      if (mode === 'touch') {
        out.mx = touch.mx;
        out.my = touch.my;
        out.sprint = touch.sprint;
        out.jump = touch.held.has('jump');
        out.jumpPressed = touch.pressed.has('jump');
        out.attack = touch.held.has('attack');
        out.attackPressed = touch.pressed.has('attack');
        out.p1Pressed = touch.pressed.has('p1');
        out.p2Pressed = touch.pressed.has('p2');
        out.ultPressed = touch.pressed.has('ult');
        out.interact = touch.held.has('interact');
      }
      // gamepad
      const pad = readPad();
      if (pad) {
        const ax = pad.axes;
        const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
        const bp = (i) => b(i) && !padPrev[i];
        const lx = dz(ax[0] || 0);
        const ly = dz(ax[1] || 0);
        const rx = dz(ax[2] || 0);
        const ry = dz(ax[3] || 0);
        const any = lx || ly || rx || ry || pad.buttons.some((x) => x.pressed);
        if (any) mode = 'pad';
        if (mode === 'pad') {
          out.mx = lx;
          out.my = -ly;
          out.sprint = b(10) || Math.hypot(lx, ly) > 0.95;
          out.jump = b(0);
          out.jumpPressed = bp(0);
          out.attack = b(7) || b(2);
          out.attackPressed = bp(7) || bp(2);
          out.p1Pressed = bp(4);
          out.p2Pressed = bp(5);
          out.ultPressed = bp(3) || (b(4) && b(5) && (bp(4) || bp(5)));
          out.interact = b(1);
          out.scoreboard = b(8);
          out.ping = bp(12);
          if (bp(9)) out.pause = true;
          // response curve: precise near the centre, fast at the edge
          const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
          out.lookX += curve(rx) * 3.4 * sens * dt;
          out.lookY += curve(ry) * 2.4 * sens * inv * dt;
        }
        pad.buttons.forEach((x, i) => (padPrev[i] = x.pressed));
      }
    }
    lookX = 0;
    lookY = 0;
    pressed.clear();
    touch.pressed.clear();
    mouseLPressed = false;
    return out;
  };

  /** A short rumble on gamepads that support it. */
  api.rumble = (strong = 0.5, ms = 120) => {
    const pad = readPad();
    const a = pad && pad.vibrationActuator;
    if (a && a.playEffect)
      a.playEffect('dual-rumble', {
        duration: ms,
        strongMagnitude: strong,
        weakMagnitude: strong * 0.6,
      }).catch(() => {});
    else if (mode === 'touch' && navigator.vibrate) navigator.vibrate(Math.min(60, ms / 2));
  };

  api.dispose = () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onHide);
    document.removeEventListener('pointerlockchange', onLockChange);
    touchEl?.remove();
  };
  return api;
}
