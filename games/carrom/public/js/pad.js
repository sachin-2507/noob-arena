// Game controller support: turns the standard gamepad layout into simple button presses
// (with key-repeat on the D-pad and left stick), plus moving focus between buttons in menus.

const NAMES = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'back', 9: 'start' };
const DIRS = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export function startPad(onPress) {
  const held = new Map(); // name -> { since, next }
  let primed = false; // buttons already down when the pad first shows up (say, A from the lobby) are not presses
  const tick = (now) => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const down = new Set();
    for (const gp of pads) {
      gp.buttons.forEach((b, i) => {
        if (!b.pressed) return;
        if (NAMES[i]) down.add(NAMES[i]);
        if (DIRS[i]) down.add(DIRS[i]);
      });
      const [x = 0, y = 0] = gp.axes;
      if (x < -0.55) down.add('left');
      if (x > 0.55) down.add('right');
      if (y < -0.55) down.add('up');
      if (y > 0.55) down.add('down');
    }
    if (!primed && pads.length) {
      primed = true;
      for (const name of down) held.set(name, { next: Infinity });
    }
    for (const name of down) {
      const h = held.get(name);
      const isDir = ['up', 'down', 'left', 'right'].includes(name);
      if (!h) {
        held.set(name, { next: now + 320 });
        onPress(name);
      } else if (isDir && now >= h.next) {
        h.next = now + 95;
        onPress(name);
      }
    }
    for (const name of [...held.keys()]) if (!down.has(name)) held.delete(name);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Moves focus to the nearest visible button in a direction, inside `root`. */
export function moveFocus(root, dir) {
  const items = [...root.querySelectorAll('button, input, a[href], label.tog')].filter(
    (el) => el.offsetParent !== null && !el.disabled && !el.closest('[hidden]'),
  );
  if (!items.length) return;
  const cur = document.activeElement;
  if (!items.includes(cur)) return setFocus(items[0]);
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best = null,
    bestD = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax,
      dy = b.top + b.height / 2 - ay;
    const along = { up: -dy, down: dy, left: -dx, right: dx }[dir];
    const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (along <= 2) continue;
    const d = along + across * 2.2;
    if (d < bestD) {
      bestD = d;
      best = el;
    }
  }
  if (best) setFocus(best);
}

export function setFocus(el) {
  for (const x of document.querySelectorAll('.padFocus')) x.classList.remove('padFocus');
  el.classList.add('padFocus');
  el.focus({ preventScroll: false });
  el.addEventListener('blur', () => el.classList.remove('padFocus'), { once: true });
}
