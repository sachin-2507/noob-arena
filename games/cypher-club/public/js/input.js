// Hands on the game: keyboard and mouse, touch, controller. Everything becomes the same few actions.
export const input = {
  mx: 0, // walking, camera's right and ahead, -1..1
  my: 0,
  lx: 0, // looking, in radians since last asked
  ly: 0,
  zoom: 0,
  run: false,
  kind: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', // what was used last: 'keys', 'touch', 'pad'
  on: () => {}, // (action, value)
  active: false, // the game takes keys only while it is being played
  turning: false, // in front of the mirror a drag turns your dancer
};
const keys = new Set();
const KEYS = {
  Space: ['quick', 0],
  KeyQ: ['page', -1],
  KeyE: ['page', 1],
  KeyF: ['hype', 0],
  KeyB: ['battle', 0],
  KeyC: ['camera', 0],
  KeyX: ['use', 0],
  KeyR: ['routine', 0],
  KeyM: ['mirror', 0],
  KeyP: ['photo', 0],
  KeyT: ['emotes', 0],
  Tab: ['who', 0],
};
for (let i = 1; i <= 8; i++) {
  KEYS[`Digit${i}`] = ['move', i - 1];
  KEYS[`Numpad${i}`] = ['move', i - 1];
}
const used = (kind) => {
  if (input.kind === kind) return;
  input.kind = kind;
  input.on('kind', kind);
};
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if (e.code === 'Escape' || (e.code === 'Backspace' && !input.active)) {
    if (!e.repeat) input.on('menu', 0);
    e.preventDefault();
    return;
  }
  if (!input.active || e.ctrlKey || e.metaKey || e.altKey) return;
  used('keys');
  keys.add(e.code);
  const k = KEYS[e.code];
  if (k) {
    if (!e.repeat) input.on(...k);
    e.preventDefault();
  } else if (/^Arrow/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
const release = () => {
  keys.clear();
  stick.id = look.id = null;
  stick.x = stick.y = 0;
  input.on('stick', null);
};
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => document.hidden && release());

/* ---- mouse and fingers on the picture itself: left part a stick, the rest looks round ---- */
const stick = { id: null, x: 0, y: 0, x0: 0, y0: 0 };
const look = { id: null, x: 0, y: 0 };
const pinch = new Map();
export function onCanvas(el) {
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' ? e.button > 2 : false) return;
    if (!input.active && !input.turning) return;
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
    if (e.pointerType !== 'mouse') used('touch');
    const left =
      input.active &&
      e.pointerType !== 'mouse' &&
      e.clientX < innerWidth * 0.45 &&
      e.clientY > innerHeight * 0.3;
    if (left && stick.id === null) {
      Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
      input.on('stick', stick);
    } else if (look.id === null) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
    else if (e.pointerType !== 'mouse') pinch.set(e.pointerId, [e.clientX, e.clientY]);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.id) {
      const R = 52;
      let [x, y] = [(e.clientX - stick.x0) / R, (e.clientY - stick.y0) / R];
      const l = Math.hypot(x, y);
      if (l > 1) {
        // the stick follows a thumb that slides away
        stick.x0 += (x - x / l) * R;
        stick.y0 += (y - y / l) * R;
        x /= l;
        y /= l;
      }
      stick.x = x;
      stick.y = y;
      input.on('stick', stick);
    } else if (e.pointerId === look.id) {
      const p = [...pinch.values()][0];
      if (p)
        input.zoom +=
          (Math.hypot(look.x - p[0], look.y - p[1]) - Math.hypot(e.clientX - p[0], e.clientY - p[1])) * 0.01;
      const k = e.pointerType === 'mouse' ? 0.0045 : 0.006;
      input.lx -= (e.clientX - look.x) * k;
      input.ly += (e.clientY - look.y) * k * 0.8;
      look.x = e.clientX;
      look.y = e.clientY;
    } else if (pinch.has(e.pointerId)) pinch.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const up = (e) => {
    if (e.pointerId === stick.id) {
      stick.id = null;
      stick.x = stick.y = 0;
      input.on('stick', null);
    }
    if (e.pointerId === look.id) look.id = null;
    pinch.delete(e.pointerId);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener(
    'wheel',
    (e) => {
      if (!input.active) return;
      e.preventDefault();
      input.zoom += Math.sign(e.deltaY) * 0.35;
    },
    { passive: false },
  );
}

/* ---- controller ---- */
const DEAD = 0.18;
const pads = new Map(); // which buttons were down: a button already held when a pad is first seen does nothing
const axis = (v) => (Math.abs(v || 0) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));
function pad(dt) {
  let out = null;
  for (const g of navigator.getGamepads?.() || []) {
    if (!g || !g.connected || g.buttons.length < 10) continue;
    const now = g.buttons.map((b) => b.pressed || b.value > 0.5);
    const was = pads.get(g.index) || now.map(() => true);
    const hit = (i) => now[i] && !was[i];
    const [ax, ay, bx, by] = [axis(g.axes[0]), axis(g.axes[1]), axis(g.axes[2]), axis(g.axes[3])];
    if (now.some((v, i) => v && !was[i]) || ax || ay || bx || by) used('pad');
    if (input.kind === 'pad') {
      if (hit(9)) input.on('menu', 0);
      if (input.active) {
        const more = now[7] ? 4 : 0; // the right trigger turns the four buttons into the other four
        if (now[7] !== was[7]) input.on('shift', now[7]);
        [0, 1, 2, 3].forEach((b) => hit(b) && input.on('move', b + more));
        if (hit(4)) input.on('page', -1);
        if (hit(5)) input.on('page', 1);
        if (hit(6)) input.on('routine', 0);
        if (hit(12)) input.on('hype', 0);
        if (hit(13)) input.on('use', 0);
        if (hit(14)) input.on('battle', 0);
        if (hit(15)) input.on('camera', 0);
        if (hit(8)) input.on('photo', 0);
        if (hit(10)) input.on('mirror', 0);
        if (hit(11)) input.on('emotes', 0);
        input.lx -= bx * dt * 2.6;
        input.ly += by * dt * 1.7;
        out = [ax, ay];
      } else {
        // menus: the stick or the cross moves between buttons
        const t = performance.now();
        const [dx, dy] = [now[15] - now[14] || (Math.abs(ax) > 0.6 ? Math.sign(ax) : 0), now[13] - now[12] || (Math.abs(ay) > 0.6 ? Math.sign(ay) : 0)]; // prettier-ignore
        if ((dx || dy) && t > (pad.next || 0)) {
          input.on('nav', [dx, dy]);
          pad.next = t + (pad.held ? 130 : 330);
          pad.held = true;
        } else if (!dx && !dy) {
          pad.held = false;
          pad.next = 0;
        }
        if (hit(0)) input.on('press', 0);
        if (hit(1)) input.on('menu', 0);
        if (hit(4)) input.on('tab', -1);
        if (hit(5)) input.on('tab', 1);
      }
    }
    pads.set(g.index, now);
  }
  return out;
}
/** Call once a frame. */
export function poll(dt) {
  const p = pad(dt);
  let [x, y] = [0, 0];
  if (input.active) {
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x;
    y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y;
    if (p) {
      x += p[0];
      y -= p[1];
    }
  }
  const l = Math.hypot(x, y);
  input.mx = l > 1 ? x / l : x;
  input.my = l > 1 ? y / l : y;
  input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || (input.kind !== 'keys' && l > 0.93);
}
/** A buzz in the hands, when there is something to buzz. */
export function buzz(strong = 0.4, ms = 90) {
  if (input.kind === 'pad')
    for (const g of navigator.getGamepads?.() || [])
      g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.7 })?.catch?.(() => {}); // prettier-ignore
  else if (input.kind === 'touch') navigator.vibrate?.(Math.min(40, ms * 0.3));
}
