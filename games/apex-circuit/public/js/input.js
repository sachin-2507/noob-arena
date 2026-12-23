// Keys, controllers and fingers, all turned into the same few wishes: steer, gas, brake, handbrake, gears, buttons.
import { clamp } from './track.js';

const KEYS = {
  ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'g', KeyW: 'g', ArrowDown: 'b', KeyS: 'b', Space: 'h',
}; // prettier-ignore
const TAPS = {
  KeyC: 'camera', KeyV: 'back', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyE: 'up', ShiftLeft: 'up', ShiftRight: 'up', KeyQ: 'down', KeyM: 'mute', KeyH: 'hud',
}; // prettier-ignore

export class Input {
  constructor() {
    this.held = new Set();
    this.taps = [];
    this.keys = { l: 0, r: 0, g: 0, b: 0 };
    this.hand = false;
    this.look = false;
    this.pad = null; // { steer, gas, brake } while a controller is in use
    this.touch = { on: false, steer: 0, gas: 0, brake: 0, hand: false };
    this.kind = 'kb';
    this.was = [];
    this.idle = new Set(); // buttons that were down when the race began count only once let go
    addEventListener('keydown', (e) => {
      if (
        e.target &&
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) &&
        e.target.type !== 'range' &&
        e.target.type !== 'checkbox'
      )
        return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (KEYS[e.code]) {
        this.held.add(e.code);
        this.kind = 'kb';
        if (this.playing) e.preventDefault();
      }
      if (TAPS[e.code] && !e.repeat) {
        this.kind = 'kb';
        if (TAPS[e.code] === 'back') this.look = true;
        else this.taps.push(TAPS[e.code]);
        if (this.playing) e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      if (e.code === 'KeyV') this.look = false;
    });
    const drop = () => this.release();
    addEventListener('blur', drop);
    document.addEventListener('visibilitychange', () => document.hidden && drop());
  }
  release() {
    this.held.clear();
    this.look = false;
    Object.assign(this.touch, { steer: 0, gas: 0, brake: 0, hand: false });
  }
  /** What was tapped since last time. */
  take() {
    const t = this.taps;
    this.taps = [];
    return t;
  }
  /** The buttons already down now do nothing until they have been let go. */
  arm() {
    this.idle = new Set(this.was);
  }
  read() {
    const k = { l: 0, r: 0, g: 0, b: 0 };
    this.hand = false;
    for (const c of this.held) {
      if (KEYS[c] === 'h') this.hand = true;
      else k[KEYS[c]] = 1;
    }
    this.keys = k;
    /* controllers */
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null;
    for (const q of pads)
      if (q && q.connected && (q.mapping === 'standard' || (q.axes.length > 1 && q.buttons.length > 7)))
        p = p || q;
    if (!p) {
      if (this.kind === 'pad') this.kind = 'kb';
      this.pad = null;
      this.was = [];
      return this;
    }
    const val = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    const down = [];
    for (let i = 0; i < p.buttons.length; i++) if (val(i) > 0.5) down.push(i);
    for (const i of this.idle) if (!down.includes(i)) this.idle.delete(i);
    const ok = (i) => (this.idle.has(i) ? 0 : val(i));
    const x = p.axes[0] || 0;
    const dead = 0.09;
    let s = Math.abs(x) < dead ? 0 : (Math.abs(x) - dead) / (1 - dead);
    s = -Math.sign(x) * s ** 1.45;
    if (ok(14)) s = 1;
    if (ok(15)) s = -1;
    const gas = Math.max(ok(7), ok(0));
    const brake = Math.max(ok(6), ok(2));
    if (s || gas > 0.05 || brake > 0.05 || down.length) this.kind = 'pad';
    const press = (i) => down.includes(i) && !this.was.includes(i) && !this.idle.has(i);
    if (press(3)) this.taps.push('camera');
    if (press(9)) this.taps.push('pause');
    if (press(5)) this.taps.push('up');
    if (press(4)) this.taps.push('down');
    if (press(8)) this.taps.push('reset');
    if (press(12)) this.taps.push('menu-up');
    if (press(13)) this.taps.push('menu-down');
    if (press(14)) this.taps.push('menu-left');
    if (press(15)) this.taps.push('menu-right');
    if (press(0)) this.taps.push('ok');
    if (press(1)) this.taps.push('cancel');
    this.hand = this.hand || ok(1) > 0.5;
    this.padLook = ok(11) > 0.5 || ok(10) > 0.5;
    this.was = down;
    this.pad = this.kind === 'pad' ? { steer: s, gas, brake } : null;
    this.gamepad = p;
    return this;
  }
  /** A shake of the controller. */
  rumble(strong, weak, ms) {
    const p = this.kind === 'pad' && this.gamepad;
    const a = p && p.vibrationActuator;
    if (a && a.playEffect)
      a.playEffect('dual-rumble', {
        duration: ms,
        strongMagnitude: clamp(strong, 0, 1),
        weakMagnitude: clamp(weak, 0, 1),
      }).catch(() => {});
  }
}

/** Fingers: a pad to steer on the left, pedals on the right. root holds the elements. */
export function fingers(input, root) {
  const T = input.touch;
  const steer = root.querySelector('#t-steer');
  const knob = steer.querySelector('i');
  let id = null;
  let x0 = 0;
  const reach = () => Math.min(110, steer.clientWidth * 0.36);
  const show = (v) => (knob.style.transform = `translateX(${-v * reach()}px)`);
  const move = (e) => {
    if (e.pointerId !== id) return;
    const d = (e.clientX - x0) / reach();
    // it follows a finger that goes too far, so that turning back answers at once
    if (d > 1.15) x0 = e.clientX - reach() * 1.15;
    if (d < -1.15) x0 = e.clientX + reach() * 1.15;
    const v = clamp(d, -1, 1);
    T.steer = -Math.sign(v) * Math.abs(v) ** 1.3;
    show(-v);
    e.preventDefault();
  };
  steer.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId;
    x0 = e.clientX;
    try {
      steer.setPointerCapture(id);
    } catch {}
    use();
    e.preventDefault();
  });
  steer.addEventListener('pointermove', move);
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    T.steer = 0;
    show(0);
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) steer.addEventListener(n, up);
  const use = () => {
    input.kind = 'touch';
    T.on = true;
  };
  for (const b of root.querySelectorAll('[data-t]')) {
    const k = b.dataset.t;
    const set = (v) => {
      b.classList.toggle('on', !!v);
      if (k === 'gas' || k === 'brake') T[k] = v;
      else if (k === 'hand') T.hand = !!v;
      else if (k === 'back') input.look = !!v;
      else if (v) input.taps.push(k);
    };
    b.addEventListener('pointerdown', (e) => {
      use();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {}
      set(1);
      e.preventDefault();
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(0));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  steer.addEventListener('contextmenu', (e) => e.preventDefault());
}
