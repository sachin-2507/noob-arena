/* Main menu, character customisation and room screens. */

/* ================= menu ================= */
function note(t, err) {
  const n = $('mnote');
  n.textContent = t || '';
  n.className = 'note' + (err ? ' err' : '');
}
const LOOK = (() => {
  try {
    const j = JSON.parse(localStorage.getItem('bs-look'));
    if (j && typeof j.fur === 'number') return j;
  } catch (e) {}
  return {
    fur: Math.floor(Math.random() * 4),
    acc: 0,
    col: Math.floor(Math.random() * ACCENTS.length),
    name: '',
  };
})();
function saveLook() {
  LOOK.name = $('nm').value;
  try {
    localStorage.setItem('bs-look', JSON.stringify(LOOK));
  } catch (e) {}
  if (player) {
    player.setLook(LOOK);
    if (NET.on) sayHi();
  }
}
function renderPickers() {
  const fa = document.activeElement,
    fp =
      fa && fa.parentElement && ['furs', 'accs', 'cols'].includes(fa.parentElement.id)
        ? [fa.parentElement.id, fa.dataset.i]
        : null;
  $('furs').innerHTML = FURS.map(
    (c, i) =>
      `<button class="sw" style="background:${hexs(c)}" aria-label="${FURN[i]} fur" aria-pressed="${LOOK.fur === i}" data-i="${i}"></button>`,
  ).join('');
  $('accs').innerHTML = ACCS.map(
    (a, i) => `<button aria-pressed="${LOOK.acc === i}" data-i="${i}">${a}</button>`,
  ).join('');
  $('cols').innerHTML = ACCENTS.map(
    (c, i) =>
      `<button class="sw" style="background:${hexs(c)}" aria-label="Colour ${i + 1}" aria-pressed="${LOOK.col === i}" data-i="${i}"></button>`,
  ).join('');
  if (fp) {
    const b = $(fp[0]).querySelector(`[data-i="${fp[1]}"]`);
    if (b) b.focus();
  }
}
$('furs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  LOOK.fur = +b.dataset.i;
  renderPickers();
  saveLook();
});
$('accs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  LOOK.acc = +b.dataset.i;
  renderPickers();
  saveLook();
});
$('cols').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  LOOK.col = +b.dataset.i;
  renderPickers();
  saveLook();
});
$('nm').value = LOOK.name || '';
$('nm').addEventListener('change', saveLook);
function showLobby() {
  const on = NET.on;
  $('main').hidden = on;
  $('lobby').hidden = !on;
  if (on) updateLobby();
}
function updateLobby() {
  if (!NET.on) return;
  $('rcode').textContent = NET.room;
  $('rlink').value = location.origin + location.pathname + '?room=' + NET.room;
  const list = chars.filter((c) => c.kind !== 'bot');
  $('plist').innerHTML = list
    .map(
      (c) =>
        `<li><span style="color:${hexs(ACCENTS[c.look.col])}">${esc(c.isPlayer ? myName() + ' (you)' : c.name)}</span><i>${c.id === NET.host ? 'host' : ''}</i></li>`,
    )
    .join('');
  $('startm').hidden = !isHost();
  $('lwait').hidden = isHost();
}
function roomCode() {
  const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
document.querySelectorAll('.seg').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('.seg').forEach((x) => x.setAttribute('aria-pressed', x === b));
    diffKey = b.dataset.d;
    DIFF = DIFFS[diffKey];
  }),
);
function goFull() {
  if (!MOBILE) return;
  const d = document.documentElement,
    rf = d.requestFullscreen || d.webkitRequestFullscreen;
  if (!rf || document.fullscreenElement || document.webkitFullscreenElement) return;
  try {
    const r = rf.call(d, { navigationUI: 'hide' });
    const lock = () => {
      try {
        const o = screen.orientation;
        if (o && o.lock) o.lock('landscape').catch(() => {});
      } catch (e) {}
    };
    if (r && r.then) r.then(lock, () => {});
    else lock();
  } catch (e) {}
}
$('solo').addEventListener('click', () => {
  initAudio();
  goFull();
  saveLook();
  if (NET.on || NET.ws || NET.rejoin) netClose(); // also stops a pending reconnect
  startMatch();
});
$('create').addEventListener('click', () => {
  initAudio();
  goFull();
  saveLook();
  netConnect(roomCode());
});
$('join').addEventListener('click', () => {
  initAudio();
  goFull();
  saveLook();
  netConnect($('code').value);
});
$('code').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('join').click();
});
$('copy').addEventListener('click', () => {
  const t = $('rlink').value;
  const ok = () => {
    $('copy').textContent = 'Copied';
    setTimeout(() => ($('copy').textContent = 'Copy link'), 1500);
  };
  try {
    navigator.clipboard.writeText(t).then(ok, () => {
      $('rlink').select();
      ok();
    });
  } catch (e) {
    $('rlink').select();
  }
});
$('startm').addEventListener('click', () => {
  if (!isHost()) return;
  initAudio();
  goFull();
  send({ t: 'go', d: diffKey });
  startMatch();
});
$('leave').addEventListener('click', () => {
  netClose();
  note('');
});
$('again').addEventListener('click', () => {
  initAudio();
  goFull();
  if (NET.on) {
    if (isHost()) {
      send({ t: 'go', d: diffKey });
      startMatch();
    }
  } else startMatch();
});
$('tomenu').addEventListener('click', toMenu);
// input.js (where resume lives) loads after this file; until then `resume` is the #resume element itself
$('resume').addEventListener('click', () => resume());
$('quit').addEventListener('click', () => {
  toMenu();
});
const padKey = (b) => `<kbd class="pk W">${b}</kbd>`;
const padGlyph = (i) =>
  i < 4 ? `<kbd class="pk f${i} s-${padStyle()}">${padLabel(i)}</kbd>` : padKey(padLabel(i), 1);
const KEYS_TOUCH =
  '<span>Left thumb: move</span><span>Right thumb: look</span><span>Hold Throw: charge</span><span>Open/Swap pops up near crates</span><span>Move buttons in Controls</span>';
const kk = (a) => `<kbd>${keyLabel(SET.kb[a])}</kbd>`;
function keysKB() {
  const K = SET.kb;
  return [
    [`<kbd>${keyLabel(K.fwd) + keyLabel(K.left) + keyLabel(K.back) + keyLabel(K.right)}</kbd>`, 'Move'],
    ['<kbd>Mouse</kbd>', 'Look'],
    [`<kbd>Hold L</kbd>${kk('throw')}`, 'Charge throw'],
    ['<kbd>R-click</kbd>', 'Aim closer'],
    [kk('jump'), 'Jump'],
    [kk('sprint'), 'Sprint'],
    ['<kbd>1-5</kbd>', 'Balloon type'],
    [kk('ability'), 'Ability'],
    [kk('use'), 'Open crate'],
    [kk('board'), 'Scores'],
  ]
    .map(([k, t]) => `<span>${k}${t}</span>`)
    .join('');
}
function keysPAD() {
  const B = SET.pad;
  return [
    [padKey('LS', 1), 'Move'],
    [padKey('RS', 1), 'Look'],
    [padGlyph(B.throw), 'Hold to charge throw'],
    [padGlyph(B.aim), 'Aim closer'],
    [padGlyph(B.jump), 'Jump'],
    [padGlyph(B.use), 'Open crate'],
    [padGlyph(B.ability), 'Ability'],
    [padGlyph(B.swap), 'Balloon type'],
    [padGlyph(B.pause), 'Pause'],
    [padGlyph(B.board), 'Scores'],
  ]
    .map(([k, t]) => `<span>${k}${t}</span>`)
    .join('');
}
function renderKeys() {
  $('keys').innerHTML = inputMode === 'pad' ? keysPAD() : isTouch() ? KEYS_TOUCH : keysKB();
}
