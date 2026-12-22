/* Settings storage, difficulty and the main game state variables. */

/* ================= game state ================= */
const DIFFS = {
  chill: { acc: 0.45, cd: 1.6, dmg: 0.7, dodge: 0.25 },
  normal: { acc: 0.72, cd: 1.15, dmg: 1, dodge: 0.45 },
  soaker: { acc: 0.93, cd: 0.8, dmg: 1.25, dodge: 0.7 },
};
const KB_DEF = {
  fwd: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  throw: 'KeyF',
  ability: 'KeyQ',
  use: 'KeyE',
  swap: 'KeyR',
  board: 'Tab',
  pause: 'KeyP',
};
const KB_NAMES = {
  fwd: 'Move forward',
  back: 'Move back',
  left: 'Move left',
  right: 'Move right',
  jump: 'Jump',
  sprint: 'Sprint',
  throw: 'Throw (hold to charge)',
  ability: 'Ability',
  use: 'Open crate / swap',
  swap: 'Next balloon type',
  board: 'Scoreboard (hold)',
  pause: 'Pause',
};
const PAD_DEF = {
  jump: 0,
  use: 1,
  ability: 2,
  swap: 3,
  prev: 4,
  next: 5,
  aim: 6,
  throw: 7,
  board: 8,
  pause: 9,
};
const PAD_NAMES = {
  jump: 'Jump',
  use: 'Open crate / swap',
  ability: 'Ability',
  swap: 'Next balloon type',
  prev: 'Previous balloon type',
  next: 'Next balloon type (2)',
  aim: 'Aim closer',
  throw: 'Throw (hold to charge)',
  board: 'Scoreboard (hold)',
  pause: 'Pause',
};
// Button names per controller family. Index = W3C "standard" gamepad button, so 0 is always the
// bottom face button: Xbox calls it A, Nintendo calls it B, PlayStation calls it Cross.
const DPAD = ['D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
const PAD_STYLES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', ...DPAD, 'Home'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS', ...DPAD, 'Home'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', ...DPAD, 'PS'],
};
const PAD_STYLE_NAMES = { xbox: 'Xbox', nintendo: 'Nintendo', ps: 'PlayStation' };
let padDetected = 'xbox'; // guessed from the connected controller's name, see padStyleFor()
function padStyleFor(id) {
  const s = String(id || '').toLowerCase();
  if (/057e|nintendo|pro controller|joy-?con|switch/.test(s)) return 'nintendo';
  // Sony pads often just say "Wireless Controller", so go by Sony's USB vendor id (054c).
  if (/054c|dualsense|dualshock|playstation|ps[345] /.test(s)) return 'ps';
  return 'xbox';
}
const padStyle = () => (PAD_STYLES[SET.padStyle] ? SET.padStyle : padDetected);
const SET = (() => {
  let j = {};
  try {
    j = JSON.parse(localStorage.getItem('bs-settings')) || {};
  } catch (e) {}
  const d = {
    sens: 1,
    invert: false,
    assist: true,
    vib: true,
    vol: 0.5,
    tbo: 0.9,
    stick: false,
    padStyle: 'auto',
    layout: {},
    gyro: 'off',
    gyroSens: 1.6,
    gyroInvX: false,
    gyroInvY: false,
    gfx: GFX, // (core.js reads it before anything is drawn)
  };
  // field by field, only values of the right kind: a damaged save must not stop the sound, the
  // menus (key names) or the touch buttons from working
  if (!j || typeof j !== 'object') j = {};
  const o = d;
  for (const k of Object.keys(d))
    if (k !== 'layout' && typeof j[k] === typeof d[k] && (typeof d[k] !== 'number' || isFinite(j[k])))
      o[k] = j[k];
  if (o.gfx !== 'high' && o.gfx !== 'low') o.gfx = GFX;
  o.sens = clamp(o.sens, 0.2, 3);
  o.vol = clamp(o.vol, 0, 1);
  o.tbo = clamp(o.tbo, 0.2, 1);
  o.gyroSens = clamp(o.gyroSens, 0.2, 4);
  o.kb = { ...KB_DEF };
  if (j.kb && typeof j.kb === 'object')
    for (const k in KB_DEF) if (typeof j.kb[k] === 'string') o.kb[k] = j.kb[k];
  o.pad = { ...PAD_DEF };
  if (j.pad && typeof j.pad === 'object')
    for (const k in PAD_DEF)
      if (Number.isInteger(j.pad[k]) && j.pad[k] >= 0 && j.pad[k] < 32) o.pad[k] = j.pad[k];
  const fin = (v) => typeof v === 'number' && isFinite(v);
  for (const or of ['land', 'port']) {
    const L = j.layout && j.layout[or];
    if (!L || typeof L !== 'object') continue;
    const out = {};
    for (const id in L) {
      const c = L[id];
      if (c && fin(c.x) && fin(c.y) && fin(c.s))
        out[id] = { x: clamp(c.x, 0, 1), y: clamp(c.y, 0, 1), s: clamp(c.s, 34, 200) };
    }
    o.layout[or] = out;
  }
  return o;
})();
function saveSet() {
  try {
    localStorage.setItem('bs-settings', JSON.stringify(SET));
  } catch (e) {}
}
const IY = () => (SET.invert ? -1 : 1);
function keyLabel(c) {
  if (!c) return '—';
  if (c.startsWith('Key')) return c.slice(3);
  if (c.startsWith('Digit')) return c.slice(5);
  if (c.startsWith('Numpad')) return 'Num ' + c.slice(6);
  return (
    {
      Space: 'Space',
      ShiftLeft: 'L-Shift',
      ShiftRight: 'R-Shift',
      ControlLeft: 'L-Ctrl',
      ControlRight: 'R-Ctrl',
      AltLeft: 'L-Alt',
      AltRight: 'R-Alt',
      Tab: 'Tab',
      Enter: 'Enter',
      Backspace: 'Backspace',
      CapsLock: 'Caps',
      ArrowUp: 'Up',
      ArrowDown: 'Down',
      ArrowLeft: 'Left',
      ArrowRight: 'Right',
      Backquote: '`',
      Minus: '-',
      Equal: '=',
      BracketLeft: '[',
      BracketRight: ']',
      Semicolon: ';',
      Quote: "'",
      Comma: ',',
      Period: '.',
      Slash: '/',
      Backslash: '\\',
    }[c] || c
  );
}
const padLabel = (i) => PAD_STYLES[padStyle()][i] || 'Button ' + i;
let diffKey = 'normal',
  DIFF = DIFFS.normal,
  state = 'menu',
  time = 0,
  matchT = 360,
  slowOwner = null,
  slowT = 0,
  shake = 0,
  sens = SET.sens,
  itemSeq = 0,
  supplyN = 0;
const GOAL = 15;
const balloons = [],
  waves = [],
  vortices = [],
  clouds = [],
  items = [],
  crates = [],
  balls = [],
  floaters = [];
let supply = null,
  supplyT = 25;
const NET = { on: false, ws: null, id: null, host: null, room: null, sendT: 0, snapT: 0 };
const isHost = () => !NET.on || NET.host === NET.id;
const owned = (c) => c.kind === 'me' || (c.kind === 'bot' && isHost());
const r2 = (x) => Math.round(x * 100) / 100,
  v3 = (v) => [r2(v.x), r2(v.y), r2(v.z)],
  V = (a) => new V3(a[0], a[1], a[2]);
function send(m) {
  if (NET.on && NET.ws && NET.ws.readyState === 1) {
    try {
      NET.ws.send(JSON.stringify(m));
    } catch (e) {}
  }
}
const newId = () => (NET.id || 'L') + '-' + ++itemSeq;
