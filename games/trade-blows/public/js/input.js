// Hands on the game: keyboard and mouse, two thumbs, a controller. All of them end up as one stick and four buttons.
export const input = {
  x: 0, y: 0, held: false, // the stick, and whether the big attack is being held back
  want: { jump: false, light: false, heavy: false, dodge: false }, // pressed since the game last looked
  kind: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys',
  active: false,
  on: () => {}, // (what): menu, kind, padlost, nav, ok, back
}; // prettier-ignore
const keys = new Set();
const KEYS = {
  KeyW: 'jump', ArrowUp: 'jump', Space: 'jump', KeyJ: 'light', KeyX: 'light', KeyK: 'heavy', KeyC: 'heavy', KeyL: 'dodge', KeyZ: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge',
}; // prettier-ignore
const used = (k) => {
  if (input.kind === k) return;
  input.kind = k;
  document.body.dataset.hands = k;
  input.on('kind');
};
document.body.dataset.hands = input.kind;
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if (e.code === 'Escape' || (e.code === 'KeyP' && input.active)) {
    if (!e.repeat) input.on('menu');
    e.preventDefault();
    return;
  }
  if (!input.active || e.ctrlKey || e.metaKey || e.altKey) return;
  used('keys');
  keys.add(e.code);
  if (KEYS[e.code] && !e.repeat) input.want[KEYS[e.code]] = true;
  if (KEYS[e.code] || /^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
let mouse = false;
export function release() {
  keys.clear();
  mouse = false;
  L.end();
  for (const b of hold) b.classList.remove('hit');
  hold.clear();
  input.held = false;
  input.x = input.y = 0;
  for (const k in input.want) input.want[k] = false;
}
addEventListener('blur', () => release());
document.addEventListener('visibilitychange', () => document.hidden && release());

/* ---- the mouse, for those who like it: left quick, right big ---- */
export function onCanvas(el) {
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || !input.active) return;
    used('keys');
    if (e.button === 0) input.want.light = true;
    if (e.button === 2) input.want.heavy = mouse = true;
    e.preventDefault();
  });
  addEventListener('pointerup', (e) => e.pointerType === 'mouse' && e.button === 2 && (mouse = false));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* ---- thumbs: a stick appears where the left one comes down; four buttons for the right one ---- */
class Stick {
  constructor(zone) {
    this.zone = document.getElementById(zone);
    this.base = this.zone.querySelector('.base');
    this.nub = this.zone.querySelector('.nub');
    this.id = null;
    this.x = this.y = 0;
    this.zone.addEventListener('pointerdown', (e) => {
      if (this.id !== null || e.pointerType === 'mouse') return;
      used('touch');
      this.id = e.pointerId;
      try {
        this.zone.setPointerCapture(e.pointerId);
      } catch {}
      const r = this.zone.getBoundingClientRect();
      const m = 62 * size();
      this.cx = Math.min(r.right - m, Math.max(r.left + m, e.clientX));
      this.cy = Math.min(r.bottom - m, Math.max(r.top + m, e.clientY));
      this.base.style.left = `${this.cx - r.left}px`;
      this.base.style.top = `${this.cy - r.top}px`;
      this.zone.classList.add('held');
      this.move(e);
      e.preventDefault();
    });
    this.zone.addEventListener('pointermove', (e) => e.pointerId === this.id && this.move(e));
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) this.zone.addEventListener(n, (e) => e.pointerId === this.id && this.end()); // prettier-ignore
  }
  move(e) {
    const r = 56 * size();
    let x = (e.clientX - this.cx) / r;
    let y = -(e.clientY - this.cy) / r;
    const l = Math.hypot(x, y);
    if (l > 1) {
      // the base comes along when the thumb wanders off, so a turn back is felt at once
      if (l > 1.35) {
        this.cx += (x - (x / l) * 1.35) * r;
        this.cy -= (y - (y / l) * 1.35) * r;
        const q = this.zone.getBoundingClientRect();
        this.base.style.left = `${this.cx - q.left}px`;
        this.base.style.top = `${this.cy - q.top}px`;
      }
      x /= l;
      y /= l;
    }
    this.x = x;
    this.y = y;
    this.nub.style.transform = `translate(${x * r * 0.72}px, ${-y * r * 0.72}px)`;
  }
  end() {
    this.id = null;
    this.x = this.y = 0;
    this.nub.style.transform = '';
    this.zone.classList.remove('held');
    this.base.style.left = this.base.style.top = '';
  }
}
const size = () => +getComputedStyle(document.documentElement).getPropertyValue('--pad') || 1;
const L = new Stick('zoneL');
const hold = new Set();
/* The right thumb may slide from one button to the next, so the whole corner listens and looks which one is nearest. */
{
  const zone = document.getElementById('zoneR');
  const btn = [...zone.querySelectorAll('[data-do]')];
  const at = new Map();
  const near = (e) => {
    let best = null;
    let bd = 1e9;
    for (const b of btn) {
      const r = b.getBoundingClientRect();
      const d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) - r.width / 2;
      if (d < bd) [bd, best] = [d, b];
    }
    return bd < 34 ? best : null;
  };
  const set = (e, b) => {
    const was = at.get(e.pointerId);
    if (was === b) return;
    if (was) {
      was.classList.remove('hit');
      hold.delete(was);
    }
    at.set(e.pointerId, b);
    if (!b) return;
    b.classList.add('hit');
    hold.add(b);
    input.want[b.dataset.do] = true;
  };
  zone.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    used('touch');
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {}
    set(e, near(e));
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (!at.has(e.pointerId)) return;
    const b = near(e);
    if (b) set(e, b);
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, (e) => (set(e, null), at.delete(e.pointerId))); // prettier-ignore
}

/* ---- a controller ---- */
let was = null;
export let pad = null;
const dead = (v) => (Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8);
let navAt = 0;
function pollPad() {
  const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((p) => p && p.connected && p.buttons.length > 9) || null; // prettier-ignore
  if (!g) {
    if (pad) input.on('padlost');
    pad = was = null;
    return null;
  }
  pad = g;
  const now = g.buttons.map((b) => b.pressed || b.value > 0.4);
  if (!was) was = now;
  const hit = (i) => now[i] && !was[i];
  if (now.some((v, i) => v && !was[i]) || g.axes.some((a) => Math.abs(a) > 0.5)) used('pad');
  if (input.kind === 'pad') {
    const W = input.want;
    if (input.active) {
      if (hit(0)) W.jump = true;
      if (hit(2)) W.light = true;
      if (hit(3)) W.heavy = true;
      if (hit(1) || hit(5) || hit(7) || hit(4) || hit(6)) W.dodge = true;
      if (hit(9)) input.on('menu');
    } else {
      const [ax, ay] = g.axes;
      const dx = now[15] || ax > 0.6 ? 1 : now[14] || ax < -0.6 ? -1 : 0;
      const dy = now[13] || ay > 0.6 ? 1 : now[12] || ay < -0.6 ? -1 : 0;
      const t = performance.now();
      if (!dx && !dy) navAt = 0;
      else if (t > navAt) {
        input.on('nav', [dx, dx ? 0 : dy]);
        navAt = t + (navAt ? 150 : 330);
      }
      if (hit(0)) input.on('ok');
      if (hit(1)) input.on('back');
      if (hit(9)) input.on('menu');
    }
  }
  was = now;
  return { g, now };
}
/** Call once a frame. */
export function read() {
  const p = pollPad();
  if (!input.active) return;
  if (input.kind === 'keys') {
    const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0);
    input.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    input.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    input.held = mouse || !!k('KeyK', 'KeyC');
  } else if (input.kind === 'touch') {
    const a = Math.abs(L.x);
    input.x = a < 0.24 ? 0 : Math.sign(L.x) * Math.min(1, (a - 0.1) / 0.55);
    input.y = Math.abs(L.y) < 0.3 ? 0 : L.y;
    input.held = [...hold].some((b) => b.dataset.do === 'heavy');
  } else if (p) {
    const n = p.now;
    input.x = n[15] ? 1 : n[14] ? -1 : dead(p.g.axes[0]);
    input.y = n[12] ? 1 : n[13] ? -1 : -dead(p.g.axes[1]);
    input.held = n[3];
  }
}
export function rumble(k, ms) {
  if (input.kind === 'pad' && pad?.vibrationActuator) pad.vibrationActuator.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * 0.7) })?.catch?.(() => {}); // prettier-ignore
}
