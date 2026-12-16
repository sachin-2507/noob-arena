/* Controller support: button mapping, menus, rumble and aim assist. */

/* ================= gamepad ================= */
let padIdx = null,
  padPrev = null, // null until the first poll, so buttons already held then don't count as presses
  padBlock = [], // buttons held while a menu closed: ignored in play until released
  padWasPlay = false,
  padJump = false,
  padThrow = false,
  padAim = false,
  navT = 0,
  navDir = '';
const padMove = { x: 0, y: 0 };
function setMode(m) {
  if (inputMode === m) return;
  const was = inputMode;
  inputMode = m;
  document.body.classList.toggle('pad', m === 'pad');
  document.body.classList.toggle('touch', m === 'touch');
  if (was === 'touch') {
    tState.mx = tState.my = 0;
    $('stick').style.display = 'none';
    if (mouseL && !padThrow) {
      mouseL = false;
    }
  }
  renderKeys();
  if (player) {
    renderAbil();
    renderBar();
    hudT = 0;
  }
}
function getPad() {
  const ps = navigator.getGamepads ? navigator.getGamepads() : [];
  if (padIdx !== null && ps[padIdx] && ps[padIdx].connected) return ps[padIdx];
  for (const g of ps)
    if (g && g.connected) {
      padIdx = g.index;
      padDetected = padStyleFor(g.id);
      return g;
    }
  return null;
}
let padNoteT = 0;
function padNote(t) {
  const n = $('padnote');
  n.textContent = t;
  n.hidden = false;
  clearTimeout(padNoteT);
  padNoteT = setTimeout(() => (n.hidden = true), 2800);
}
addEventListener('gamepadconnected', (e) => {
  padIdx = e.gamepad.index;
  padDetected = padStyleFor(e.gamepad.id);
  padNote(`Controller connected. Press ${padLabel(0)} to start`);
  renderKeys();
  if (!$('settings').hidden) renderPadStyle();
  setMode('pad');
  if (state === 'menu' || state === 'over') padFocus();
});
addEventListener('gamepaddisconnected', (e) => {
  if (e.gamepad.index !== padIdx) return;
  padIdx = null;
  padRelease();
  padNote('Controller disconnected');
  if (state === 'play') pause();
  setMode(MOBILE ? 'touch' : 'kb');
});
function rumble(strong, weak, ms) {
  if (!SET.vib) return;
  if (inputMode === 'touch') {
    if (strong > 0.2 && navigator.vibrate)
      try {
        navigator.vibrate(Math.round(Math.min(ms, 140) * Math.min(1, strong + 0.2)));
      } catch (e) {}
    return;
  }
  if (inputMode !== 'pad') return;
  const g = getPad(),
    a = g && g.vibrationActuator;
  if (!a || !a.playEffect) return;
  try {
    const r = a.playEffect('dual-rumble', {
      startDelay: 0,
      duration: ms,
      strongMagnitude: clamp(strong, 0, 1),
      weakMagnitude: clamp(weak, 0, 1),
    });
    if (r && r.catch) r.catch(() => {});
  } catch (e) {}
}
function padRelease() {
  padMove.x = padMove.y = 0;
  padJump = false;
  if (padThrow) {
    padThrow = false;
    mouseL = false;
    release = false;
  }
  if (padAim) {
    padAim = false;
    mouseR = false;
  }
}
function navRoot() {
  if (!$('settings').hidden) return $('settings');
  if (!$('over').hidden) return $('over');
  if (!$('pause').hidden) return $('pause');
  if (!$('menu').hidden) return $('menu');
  return null;
}
function navItems(root) {
  return [...root.querySelectorAll('button,input')].filter(
    (e) => !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden',
  );
}
function padFocus(id) {
  if (inputMode !== 'pad') return;
  setTimeout(() => {
    const root = navRoot();
    if (!root) return;
    const its = navItems(root);
    const el =
      id && $(id) && its.includes($(id)) ? $(id) : its.find((e) => e.classList.contains('big')) || its[0];
    if (el) el.focus({ preventScroll: false });
  }, 30);
}
function navMove(dx, dy) {
  const root = navRoot();
  if (!root) return;
  const its = navItems(root);
  if (!its.length) return;
  const cur = document.activeElement;
  if (!its.includes(cur)) {
    padFocus();
    return;
  }
  if (cur.type === 'range' && dx) {
    const st = +cur.step || 0.1;
    cur.value = clamp(+cur.value + dx * st * 3, +cur.min, +cur.max);
    cur.dispatchEvent(new Event('input'));
    return;
  }
  const r = cur.getBoundingClientRect(),
    cx = r.left + r.width / 2,
    cy = r.top + r.height / 2;
  let best = null,
    bs = 1e9;
  for (const e of its) {
    if (e === cur) continue;
    const q = e.getBoundingClientRect(),
      x = q.left + q.width / 2 - cx,
      y = q.top + q.height / 2 - cy,
      along = x * dx + y * dy;
    if (along <= 6) continue;
    const sc = along + Math.abs(x * dy - y * dx) * 2.2;
    if (sc < bs) {
      bs = sc;
      best = e;
    }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    sfx('pop', null, 0.25);
  }
}
function navActivate() {
  const el = document.activeElement,
    root = navRoot();
  if (!root) return;
  if (!el || !navItems(root).includes(el)) {
    padFocus();
    return;
  }
  if (el.tagName === 'BUTTON' || el.type === 'checkbox') {
    initAudio();
    el.click();
  } else if (el.type === 'text') {
    el.select && el.select();
  }
}
const _aa = new V3();
function aimAssist() {
  if (!SET.assist) return 1;
  aimDir(camF);
  let k = 1;
  for (const c of chars) {
    if (c === player || !c.active || c.ko) continue;
    _aa.subVectors(c.J[CH], camera.position);
    const d = _aa.length();
    if (d > 50 || d < 1) continue;
    const ang = Math.acos(clamp(_aa.dot(camF) / d, -1, 1)),
      lim = Math.max(0.04, 0.7 / d);
    if (ang < lim) k = Math.min(k, 0.45 + (0.55 * ang) / lim);
  }
  return k;
}
const dz = (v, d) => {
  const a = Math.abs(v);
  return a < d ? 0 : (Math.sign(v) * (a - d)) / (1 - d);
};
const curve = (v) => Math.sign(v) * (0.3 * Math.abs(v) + 0.7 * v * v);
const trigSeen = {};
function readPad(g) {
  const raw = g.buttons || [],
    A = g.axes || [],
    V = [],
    Pr = [];
  const rb = (i) => {
    const b = raw[i];
    return b === undefined
      ? [0, false]
      : typeof b === 'object'
        ? [b.value || 0, !!b.pressed || (b.value || 0) > 0.5]
        : [+b, +b > 0.5];
  };
  if (g.mapping === 'standard' || A.length < 6 || raw.length < 10) {
    for (let i = 0; i < 17; i++) {
      const [v, p] = rb(i);
      V[i] = v;
      Pr[i] = p;
    }
    return { V, Pr, ax: [A[0] || 0, A[1] || 0, A[2] || 0, A[3] || 0] };
  }
  const map = [0, 1, 2, 3, 4, 5, -1, -1, 6, 7, 9, 10];
  for (let i = 0; i < 12; i++) {
    if (map[i] < 0) continue;
    const [v, p] = rb(map[i]);
    V[i] = v;
    Pr[i] = p;
  }
  for (const [i, a] of [
    [6, 2],
    [7, 5],
  ]) {
    const x = A[a] || 0;
    if (x !== 0) trigSeen[g.index + ':' + a] = 1;
    const v = trigSeen[g.index + ':' + a] ? (x + 1) / 2 : 0;
    V[i] = v;
    Pr[i] = v > 0.5;
  }
  const dx = A[6] || 0,
    dy = A[7] || 0;
  [
    [12, dy < -0.5],
    [13, dy > 0.5],
    [14, dx < -0.5],
    [15, dx > 0.5],
  ].forEach(([i, p]) => {
    V[i] = p ? 1 : 0;
    Pr[i] = p;
  });
  V[16] = 0;
  Pr[16] = false;
  return { V, Pr, ax: [A[0] || 0, A[1] || 0, A[3] || 0, A[4] || 0] };
}
function pollPad(dt) {
  const g = getPad();
  if (!g) return;
  const NP = readPad(g);
  if (!padPrev) padPrev = NP.Pr.slice();
  if (bindWait && bindWait.kind === 'pad') {
    for (let i = 0; i < 17; i++)
      if (NP.Pr[i] && !padPrev[i]) {
        assignBind('pad', bindWait.act, i);
        break;
      }
    padPrev = NP.Pr.slice();
    return;
  }
  const playing = state === 'play';
  if (playing && !padWasPlay) padBlock = NP.Pr.slice();
  padWasPlay = playing;
  for (let i = 0; i < NP.Pr.length; i++) if (!NP.Pr[i]) padBlock[i] = false;
  const bv = (i) => (padBlock[i] ? 0 : NP.V[i] || 0);
  const now = NP.Pr.map((b, i) => b && !padBlock[i]);
  const P = (i) => now[i] && !padPrev[i];
  const ax = NP.ax;
  let lx = ax[0] || 0,
    ly = ax[1] || 0;
  const lm = Math.hypot(lx, ly);
  if (lm < 0.18) {
    lx = ly = 0;
  } else {
    const k = Math.min(1, (lm - 0.18) / 0.78) / lm;
    lx *= k;
    ly *= k;
  }
  const rx = dz(ax[2] || 0, 0.13),
    ry = dz(ax[3] || 0, 0.13);
  const active = now.some(Boolean) || lx || ly || rx || ry;
  if (active && inputMode !== 'pad') setMode('pad');
  if (now.some((b, i) => b && !padPrev[i])) initAudio();
  if (state === 'play') {
    const B = SET.pad,
      bound = new Set(Object.values(B));
    padMove.x = lx;
    padMove.y = ly;
    padJump = now[B.jump];
    if (rx || ry) {
      const k = (1 - aimBlend * 0.5) * aimAssist() * sens;
      camYaw -= curve(rx) * 3.6 * k * dt;
      camPitch = clamp(camPitch - curve(ry) * 2.5 * k * dt * IY(), -1.2, 1.3);
    }
    if (now[12] && !bound.has(12)) camPitch = clamp(camPitch + dt * 1.2, -1.2, 1.3);
    if (now[13] && !bound.has(13)) camPitch = clamp(camPitch - dt * 1.2, -1.2, 1.3);
    const rt = bv(B.throw) > 0.3;
    if (rt && !padThrow) {
      padThrow = true;
      mouseL = true;
    } else if (!rt && padThrow) {
      padThrow = false;
      if (mouseL) release = true;
      mouseL = false;
    }
    const lt = bv(B.aim) > 0.3;
    if (lt !== padAim) {
      padAim = lt;
      mouseR = lt;
    }
    if (P(B.use)) pressUse();
    if (P(B.ability)) pressAbility();
    if (P(B.swap) || P(B.next) || (P(15) && !bound.has(15))) cycleType(1);
    if (P(B.prev) || (P(14) && !bound.has(14))) cycleType(-1);
    if (now[B.board] !== !!padPrev[B.board]) $('board').hidden = !now[B.board];
    if (P(B.pause) || (P(9) && !bound.has(9))) {
      padPrev = now;
      pause();
      return;
    }
  } else {
    padRelease();
    let d = '';
    if (now[12] || ly < -0.6) d = 'u';
    else if (now[13] || ly > 0.6) d = 'd';
    else if (now[14] || lx < -0.6) d = 'l';
    else if (now[15] || lx > 0.6) d = 'r';
    navT -= dt;
    if (d && (d !== navDir || navT <= 0)) {
      navT = d !== navDir ? 0.38 : 0.13;
      navDir = d;
      navMove(d === 'l' ? -1 : d === 'r' ? 1 : 0, d === 'u' ? -1 : d === 'd' ? 1 : 0);
    }
    if (!d) navDir = '';
    if (P(0)) navActivate();
    if (P(1)) {
      if (!$('settings').hidden) closeSettings();
      else if (editing) closeEditor();
      else if (state === 'paused') resume();
      else if (document.activeElement && document.activeElement.type === 'text') padFocus();
    }
    if (P(9)) {
      if (state === 'paused') resume();
      else if (state === 'menu' && !NET.on) {
        initAudio();
        ($('joinInvite') || $('solo')).click(); // Start: the main button (Join on an invite link)
      } else navActivate();
    }
  }
  padPrev = now;
}
