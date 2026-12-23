// Keys, gamepad and thumbs, all turned into the same three things: steer (-1 left .. 1 right), tuck, slide.
import { clamp } from './road.js';

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const TUCK = ['ArrowUp', 'KeyW'];
const SLIDE = ['Space', 'ArrowDown', 'KeyS', 'ShiftLeft', 'ShiftRight'];

export const TOUCH = matchMedia('(pointer: coarse)').matches;

/** on: { pause(), restart(), kind(k) } */
export function makeInput(on) {
  const down = new Set();
  const any = (l) => l.some((k) => down.has(k));
  const now = { steer: 0, tuck: false, slide: false };
  const I = { kind: TOUCH ? 'touch' : 'keys', live: false };
  const kind = (k) => {
    if (I.kind === k) return;
    I.kind = k;
    on.kind(k);
  };
  const game = [...LEFT, ...RIGHT, ...TUCK, ...SLIDE];
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (I.live && game.includes(e.code)) {
      e.preventDefault();
      kind('keys');
      down.add(e.code);
    }
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') on.pause();
    if (e.code === 'KeyR' && I.live) on.restart();
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => down.clear());

  /* thumbs: the left one steers by sliding sideways from wherever it lands, the right one presses */
  const stick = document.getElementById('stick');
  const knob = stick.firstElementChild;
  const T = { id: null, x0: 0, x: 0, tuck: null, slide: null };
  const REACH = 58;
  const show = () => (knob.style.transform = `translateX(${T.x * 52}px)`);
  const layer = document.getElementById('game');
  layer.addEventListener('pointerdown', (e) => {
    if (!I.live || e.pointerType === 'mouse') return;
    kind('touch');
    if (e.clientX < innerWidth * 0.55 && T.id === null) {
      Object.assign(T, { id: e.pointerId, x0: e.clientX, x: 0 });
      show();
    }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== T.id) return;
    const dx = e.clientX - T.x0;
    // (the middle follows a thumb that goes too far, so turning back answers at once)
    if (Math.abs(dx) > REACH) T.x0 = e.clientX - Math.sign(dx) * REACH;
    T.x = clamp((e.clientX - T.x0) / REACH, -1, 1);
    show();
  });
  const up = (e) => {
    if (e.pointerId === T.id) {
      T.id = null;
      T.x = 0;
      show();
    }
    for (const k of ['tuck', 'slide'])
      if (T[k] === e.pointerId) {
        T[k] = null;
        btn[k].classList.remove('on');
      }
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  const btn = { tuck: document.getElementById('tTuck'), slide: document.getElementById('tSlide') };
  for (const k in btn)
    btn[k].addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch') kind('touch');
      T[k] = e.pointerId;
      btn[k].classList.add('on');
      if (navigator.vibrate) navigator.vibrate(8);
    });

  /* gamepad */
  const was = {};
  function pad() {
    const p = [...(navigator.getGamepads?.() || [])].find(
      (q) => q && q.connected && q.mapping === 'standard',
    );
    if (!p) return null;
    const b = (i) => p.buttons[i]?.pressed || (p.buttons[i]?.value || 0) > 0.4;
    const hit = (i) => {
      const n = b(i);
      const h = n && !was[i];
      was[i] = n;
      return h;
    };
    let x = Math.abs(p.axes[0]) > 0.14 ? (p.axes[0] - Math.sign(p.axes[0]) * 0.14) / 0.86 : 0;
    if (b(14)) x = -1;
    if (b(15)) x = 1;
    const o = {
      x,
      tuck: b(0) || b(7),
      slide: b(2) || b(1) || b(6),
      start: hit(9),
      ok: hit(0),
      back: hit(1),
      up: hit(12),
      dn: hit(13),
      lf: hit(14),
      rt: hit(15),
    };
    if (Math.abs(x) > 0.3 || o.tuck || o.slide) kind('pad');
    return o;
  }
  I.read = () => {
    const p = pad();
    I.pad = p;
    const k = (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
    now.steer = k || (p && p.x) || Math.sign(T.x) * Math.abs(T.x) ** 1.25;
    now.tuck = any(TUCK) || !!(p && p.tuck) || T.tuck !== null;
    now.slide = any(SLIDE) || !!(p && p.slide) || T.slide !== null;
    if (p && p.start) on.pause();
    return now;
  };
  I.clear = () => {
    down.clear();
    Object.assign(T, { id: null, x: 0, tuck: null, slide: null });
    show();
    for (const k in btn) btn[k].classList.remove('on');
  };
  return I;
}
