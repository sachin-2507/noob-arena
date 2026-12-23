// Hands on the game: keyboard and mouse, two thumbs, a controller. All of them end up as the same few numbers.
export const input = {
  x: 0, y: 0, jet: false, // moving; up is the rocket pack, down ducks
  aim: null, // an angle from a stick, or null: the mouse points
  mouse: { x: 0, y: 0, down: false, on: false },
  fire: false,
  kind: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys',
  active: false,
  on: () => {}, // (action): reload swap toss melee take scores menu
  tossing: false,
}; // prettier-ignore
const keys = new Set();
const KEYS = { KeyR: 'reload', KeyQ: 'swap', KeyG: 'toss', KeyE: 'take', KeyF: 'melee', KeyV: 'melee', Digit1: 'gun0', Digit2: 'gun1' }; // prettier-ignore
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
  if (e.code === 'Tab') {
    e.preventDefault();
    if (!e.repeat) input.on('scores', true);
    return;
  }
  keys.add(e.code);
  if (KEYS[e.code]) {
    if (!e.repeat) input.on(KEYS[e.code]);
    e.preventDefault();
  } else if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Tab') input.on('scores', false);
});
export function release() {
  keys.clear();
  input.mouse.down = false;
  for (const s of [L, R]) s.end();
  input.fire = input.jet = false;
  input.x = input.y = 0;
}
addEventListener('blur', () => release());
document.addEventListener('visibilitychange', () => document.hidden && release());

/* ---- the mouse ---- */
export function onCanvas(el) {
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (input.active && (Math.abs(e.movementX) + Math.abs(e.movementY) > 2 || input.kind === 'keys'))
      used('keys');
    input.mouse.x = (e.clientX / innerWidth) * 2 - 1;
    input.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    input.mouse.on = true;
  });
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || !input.active) return;
    used('keys');
    if (e.button === 0) input.mouse.down = true;
    else if (e.button === 2) input.on('toss');
    else if (e.button === 1) input.on('melee');
    e.preventDefault();
  });
  addEventListener(
    'pointerup',
    (e) => e.pointerType === 'mouse' && e.button === 0 && (input.mouse.down = false),
  );
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('wheel', (e) => input.active && Math.abs(e.deltaY) > 4 && performance.now() - wheelAt > 160 && ((wheelAt = performance.now()), input.on('swap')), { passive: true }); // prettier-ignore
}
let wheelAt = 0;

/* ---- two thumbs: a stick appears wherever each one comes down on its half of the screen ---- */
class Stick {
  constructor(zone, side) {
    this.zone = document.getElementById(zone);
    this.side = side;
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
    this.zone.classList.toggle('hot', this.side === 'r' && Math.min(1, l) > 0.62);
  }
  end() {
    this.id = null;
    this.x = this.y = 0;
    this.nub.style.transform = '';
    this.zone.classList.remove('held', 'hot');
    this.base.style.left = this.base.style.top = '';
  }
}
const size = () => +getComputedStyle(document.documentElement).getPropertyValue('--pad') || 1;
const L = new Stick('zoneL', 'l');
const R = new Stick('zoneR', 'r');
for (const b of document.querySelectorAll('#touch [data-do]'))
  b.addEventListener('pointerdown', (e) => {
    used('touch');
    e.preventDefault();
    e.stopPropagation();
    b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 130);
    input.on(b.dataset.do);
  });

/* ---- a controller ---- */
let was = null;
export let pad = null;
const dead = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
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
    if (input.active) {
      if (hit(2)) (input.on('reload'), input.on('take'));
      if (hit(3)) input.on('swap');
      if (hit(5) || hit(4)) input.on('toss');
      if (hit(1) || hit(11)) input.on('melee');
      if (now[8] !== was[8]) input.on('scores', now[8]);
      if (hit(9)) input.on('menu');
    } else {
      const ax = g.axes[0];
      const ay = g.axes[1];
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
let navAt = 0;
/** Call once a frame. */
export function read() {
  const p = pollPad();
  if (!input.active) return;
  if (input.kind === 'keys') {
    const k = (...c) => c.some((x) => keys.has(x));
    input.x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    input.y = k('KeyS', 'ArrowDown', 'ControlLeft', 'KeyC') ? -1 : 0;
    input.jet = k('KeyW', 'ArrowUp', 'Space');
    input.fire = input.mouse.down || k('KeyJ', 'Enter');
    input.aim = null;
  } else if (input.kind === 'touch') {
    input.x = Math.abs(L.x) < 0.2 ? 0 : Math.sign(L.x) * Math.min(1, (Math.abs(L.x) - 0.12) / 0.6);
    input.y = L.y;
    input.jet = false;
    const l = Math.hypot(R.x, R.y);
    if (l > 0.25) input.aim = Math.atan2(R.y, R.x);
    else if (R.id === null) input.aim = 'free';
    input.fire = l > 0.62;
  } else if (p) {
    const [ax, ay, bx, by] = [
      dead(p.g.axes[0]),
      -dead(p.g.axes[1]),
      dead(p.g.axes[2] || 0),
      -dead(p.g.axes[3] || 0),
    ];
    input.x = ax;
    input.y = ay < -0.5 ? ay : 0;
    input.jet = p.now[0] || p.now[6] || ay > 0.6;
    input.aim = Math.hypot(bx, by) > 0.3 ? Math.atan2(by, bx) : 'free';
    input.fire = p.now[7];
  }
}
export function rumble(k, ms) {
  if (input.kind === 'pad' && pad?.vibrationActuator) pad.vibrationActuator.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * 0.7) })?.catch?.(() => {}); // prettier-ignore
}
