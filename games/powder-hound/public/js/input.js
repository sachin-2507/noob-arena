// Keyboard, controller and touch, all turned into the same few wishes (see BLANK in game.js).
import { BLANK } from './game.js';
import { clamp } from './noise.js';

const KEYS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
  KeyJ: 'grab',
  KeyG: 'grab',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  KeyK: 'boost',
};
/** Which grab a direction means. */
export const pickGrab = (x, y) => {
  if (Math.hypot(x, y) < 0.4) return 'indy';
  if (x < -0.35 && Math.abs(y) > 0.35) return 'method';
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'melon' : 'stale';
  return y > 0 ? 'nose' : 'tail';
};

/** Keeps a finger's events coming while it slides off. (Refused when the finger is already gone: no harm.) */
const follow = (el, id) => {
  try {
    el.setPointerCapture(id);
  } catch {
    // lifted in the meantime
  }
};

export function makeInput(root) {
  const down = new Set();
  const c = { ...BLANK };
  const stick = { on: false, id: null, x: 0, y: 0, ox: 0, oy: 0 };
  const touch = { jump: false, boost: false };
  let kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let grab = '';
  let steer = 0;
  let live = false;
  const pad = { x: 0, y: 0, jump: false, boost: false, tuck: false, brake: false, was: {} };
  const hits = { pause: false, ok: false, back: false, move: 0, any: false };
  const el = (id) => root.querySelector(`#${id}`);
  const use = (k) => {
    if (kind !== k) {
      kind = k;
      document.body.dataset.input = k;
    }
  };
  document.body.dataset.input = kind;
  addEventListener('keydown', (e) => {
    const k = KEYS[e.code];
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) hits.pause = true;
      return;
    }
    if (!k || !live || e.ctrlKey || e.metaKey || e.altKey) return;
    use('keys');
    down.add(k);
    e.preventDefault();
  });
  addEventListener('keyup', (e) => KEYS[e.code] && down.delete(KEYS[e.code]));
  const drop = () => {
    down.clear();
    stick.on = false;
    stick.id = null;
    stick.x = stick.y = 0;
    touch.jump = touch.boost = false;
    knob();
  };
  addEventListener('blur', drop);
  document.addEventListener('visibilitychange', () => document.hidden && drop());

  // ---- touch: the left part of the screen is a stick that appears under the thumb
  const zone = el('stickZone');
  const base = el('stick');
  const nub = el('nub');
  const REACH = 58;
  function knob() {
    if (!base) return;
    base.classList.toggle('on', stick.on);
    nub.style.transform = `translate(${stick.x * REACH}px, ${-stick.y * REACH}px)`;
  }
  zone.addEventListener('pointerdown', (e) => {
    if (stick.id !== null) return;
    use(e.pointerType === 'mouse' ? kind : 'touch');
    stick.id = e.pointerId;
    stick.on = true;
    [stick.ox, stick.oy] = [e.clientX, e.clientY];
    base.style.left = `${e.clientX}px`;
    base.style.top = `${e.clientY}px`;
    follow(zone, e.pointerId);
    knob();
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    const [dx, dy] = [e.clientX - stick.ox, e.clientY - stick.oy];
    stick.x = clamp(dx / REACH, -1, 1);
    stick.y = clamp(-dy / REACH, -1, 1);
    // the base follows a thumb that wanders off, so that turning back is always at once
    if (Math.abs(dx) > REACH) stick.ox += dx - Math.sign(dx) * REACH;
    if (Math.abs(dy) > REACH) stick.oy += dy - Math.sign(dy) * REACH;
    base.style.left = `${stick.ox}px`;
    base.style.top = `${stick.oy}px`;
    knob();
  });
  const let_ = (e) => {
    if (e.pointerId !== stick.id) return;
    stick.id = null;
    stick.on = false;
    stick.x = stick.y = 0;
    knob();
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, let_);
  for (const [id, key] of [
    ['btnJump', 'jump'],
    ['btnBoost', 'boost'],
  ]) {
    const b = el(id);
    const set = (v) => (e) => {
      if (v) {
        use(e.pointerType === 'mouse' ? kind : 'touch');
        follow(b, e.pointerId);
        e.preventDefault();
      }
      touch[key] = v;
      b.classList.toggle('on', v);
    };
    b.addEventListener('pointerdown', set(true));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(false));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  const readPad = () => {
    let p = null;
    for (const q of navigator.getGamepads?.() || []) if (q && q.connected) p = p || q;
    if (!p)
      return void Object.assign(pad, {
        x: 0,
        y: 0,
        jump: false,
        boost: false,
        tuck: false,
        brake: false,
        grab: false,
      });
    const b = (i) => !!p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4);
    const dead = (v) => (Math.abs(v || 0) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    pad.x = clamp(dead(p.axes[0]) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), -1, 1);
    pad.y = clamp(-dead(p.axes[1]) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0), -1, 1);
    pad.jump = b(0);
    pad.grab = b(1) || b(3) || b(4);
    pad.boost = b(2) || b(5);
    pad.tuck = b(7);
    pad.brake = b(6);
    const now = {
      ok: b(0),
      back: b(1),
      pause: b(9),
      up: pad.y > 0.6,
      down: pad.y < -0.6,
      left: pad.x < -0.6,
      right: pad.x > 0.6,
    };
    for (const k of Object.keys(now))
      if (now[k] && !pad.was[k]) {
        use('pad');
        if (k === 'up' || k === 'left') hits.move = -1;
        else if (k === 'down' || k === 'right') hits.move = 1;
        else hits[k] = true;
      }
    pad.was = now;
  };
  return {
    c,
    hits,
    drop,
    get kind() {
      return kind;
    },
    set live(v) {
      live = v;
      if (!v) drop();
    },
    /** Reads everything; air: is the rider flying (the jump button grabs up there). */
    read(dt, air) {
      readPad();
      const key = (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0);
      const ky = (down.has('up') ? 1 : 0) - (down.has('down') ? 1 : 0);
      // keys are all or nothing: ease them in, so that a tap is a small turn
      steer += clamp(key - steer, -dt * (key ? 7 : 11), dt * (key ? 7 : 11));
      const bend = (v) => Math.sign(v) * Math.abs(v) ** 1.35;
      const x = clamp(steer + bend(stick.x) + bend(pad.x), -1, 1);
      const y = clamp(ky + stick.y + pad.y, -1, 1);
      c.steer = x;
      const press = down.has('jump') || touch.jump || pad.jump;
      const hold = down.has('grab') || pad.grab;
      if (air) {
        const g = press || hold;
        if (g && !grab) grab = pickGrab(clamp(key + stick.x + pad.x, -1, 1), y);
        if (!g) grab = '';
        c.grab = grab;
        c.jump = false;
        c.flip = Math.abs(y) > 0.35 ? y : 0;
        c.tuck = c.brake = false;
      } else {
        grab = '';
        c.grab = '';
        c.jump = press;
        c.flip = 0;
        c.tuck = y > 0.5 || pad.tuck;
        c.brake = y < -0.6 || pad.brake;
      }
      c.boost = down.has('boost') || touch.boost || pad.boost;
      return c;
    },
    rumble(strong, ms) {
      if (kind === 'touch') navigator.vibrate?.(Math.round(ms * 0.5));
      if (kind !== 'pad') return;
      for (const p of navigator.getGamepads?.() || [])
        p?.vibrationActuator
          ?.playEffect?.('dual-rumble', {
            duration: ms,
            strongMagnitude: strong,
            weakMagnitude: strong * 0.7,
          })
          .catch?.(() => {});
    },
  };
}
