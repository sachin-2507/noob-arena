/* The Controls & settings screen and the touch layout editor. */

/* ================= settings ================= */
let bindWait = null,
  setFrom = null,
  editing = false,
  editSel = null,
  drag = null;
const TB_IDS = ['tThrow', 'tJump', 'tAb', 'tUse', 'tSwap', 'tMenu', 'stick'];
const TB_NAMES = {
  tThrow: 'Throw',
  tJump: 'Jump',
  tAb: 'Ability',
  tUse: 'Use',
  tSwap: 'Type',
  tMenu: 'Pause',
  stick: 'Joystick',
};
const oKey = () => (innerWidth >= innerHeight ? 'land' : 'port');
function applyLayout() {
  const L = SET.layout[oKey()] || {},
    W = innerWidth,
    Hh = innerHeight;
  document.getElementById('touch').style.setProperty('--tbo', SET.tbo);
  const st = $('stick');
  st.classList.toggle('fixed', !!SET.stick);
  for (const id of TB_IDS) {
    const el = $(id),
      c = L[id];
    if (id === 'stick') {
      if (c && SET.stick) {
        st.style.left = c.x * W + 'px';
        st.style.top = c.y * Hh + 'px';
        st.style.width = st.style.height = c.s + 'px';
      } else if (SET.stick) {
        const sz = Hh < 520 ? 104 : 124;
        st.style.left = sz / 2 + 28 + 'px';
        st.style.top = Hh - sz / 2 - (Hh < 520 ? 60 : 120) + 'px';
        st.style.width = st.style.height = sz + 'px';
      } else {
        st.style.width = st.style.height = '';
      }
      continue;
    }
    if (c) {
      el.style.left = Math.round(c.x * W - c.s / 2) + 'px';
      el.style.top = Math.round(c.y * Hh - c.s / 2) + 'px';
      el.style.right = el.style.bottom = 'auto';
      el.style.margin = '0';
      el.style.width = el.style.height = c.s + 'px';
    } else {
      el.style.left =
        el.style.top =
        el.style.right =
        el.style.bottom =
        el.style.margin =
        el.style.width =
        el.style.height =
          '';
    }
  }
}
addEventListener('resize', () => setTimeout(applyLayout, 50));
function setTab(t) {
  document
    .querySelectorAll('#settings .tabs button')
    .forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('#settings [data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== t));
  stopBind();
}
function renderBinds() {
  $('kbList').innerHTML = Object.keys(KB_NAMES)
    .map(
      (a) =>
        `<div class="srow"><span>${KB_NAMES[a]}</span><button class="bind" data-kind="kb" data-act="${a}">${esc(keyLabel(SET.kb[a]))}</button></div>`,
    )
    .join('');
  $('padList').innerHTML = Object.keys(PAD_NAMES)
    .map(
      (a) =>
        `<div class="srow"><span>${PAD_NAMES[a]}</span><button class="bind" data-kind="pad" data-act="${a}">${esc(padLabel(SET.pad[a]))}</button></div>`,
    )
    .join('');
}
function startBind(kind, act, btn) {
  stopBind();
  bindWait = { kind, act, btn, t: setTimeout(stopBind, 6000) };
  btn.classList.add('wait');
  btn.textContent = kind === 'kb' ? 'Press a key…' : 'Press a button…';
}
function stopBind() {
  if (!bindWait) return;
  clearTimeout(bindWait.t);
  const b = bindWait.btn;
  bindWait = null;
  if (b) {
    b.classList.remove('wait');
    renderBinds();
  }
}
function assignBind(kind, act, v) {
  const M = kind === 'kb' ? SET.kb : SET.pad;
  const other = Object.keys(M).find((k) => k !== act && M[k] === v);
  if (other) M[other] = M[act];
  M[act] = v;
  saveSet();
  const f = bindWait && bindWait.btn;
  stopBind();
  renderKeys();
  if (player) {
    renderAbil();
    hudT = 0;
  }
  if (f) {
    const nb = document.querySelector(`.bind[data-kind="${kind}"][data-act="${act}"]`);
    if (nb && inputMode === 'pad') nb.focus();
  }
  if (other) toastSet(`Swapped with ${(kind === 'kb' ? KB_NAMES : PAD_NAMES)[other]}`);
}
function toastSet(t) {
  const n = $('padnote');
  n.textContent = t;
  n.hidden = false;
  n.style.zIndex = 11;
  clearTimeout(padNoteT);
  padNoteT = setTimeout(() => (n.hidden = true), 2200);
}
function openSettings(from) {
  setFrom = from;
  $('settings').hidden = false;
  if (from === 'pause') $('pause').hidden = true;
  renderGyro();
  gyroMsg('');
  $('gyroSeg').closest('.srow').hidden = !HAS_MOTION;
  $('sens').value = SET.sens;
  $('sInv').checked = SET.invert;
  $('sAssist').checked = SET.assist;
  $('sVib').checked = SET.vib;
  $('sVol').value = SET.vol;
  $('sStick').checked = SET.stick;
  renderPadStyle();
  $('sTbo').value = SET.tbo;
  renderBinds();
  setTab(inputMode === 'pad' ? 'pad' : isTouch() ? 'touch' : 'gen');
  padFocus('closeSet');
}
function closeSettings() {
  stopBind();
  saveSet();
  $('settings').hidden = true;
  if (setFrom === 'pause' && state === 'paused') {
    $('pause').hidden = false;
    padFocus('resume');
  } else padFocus();
}
$('openSet').addEventListener('click', () => openSettings('menu'));
$('pSet').addEventListener('click', () => openSettings('pause'));
$('closeSet').addEventListener('click', closeSettings);
document.querySelector('#settings .tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setTab(b.dataset.tab);
});
$('settings').addEventListener('click', (e) => {
  const b = e.target.closest('.bind');
  if (b) startBind(b.dataset.kind, b.dataset.act, b);
});
$('sens').addEventListener('input', (e) => {
  sens = SET.sens = +e.target.value;
  saveSet();
});
$('sInv').addEventListener('change', (e) => {
  SET.invert = e.target.checked;
  saveSet();
});
$('gfxSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.dataset.g === SET.gfx) return;
  SET.gfx = b.dataset.g;
  saveSet();
  showGfx();
});
$('gfxNow').addEventListener('click', () => location.reload());
/** The world is built for one of the two, so a change waits for a reload (never in the middle of a match by itself). */
function showGfx() {
  for (const b of $('gfxSeg').children) b.setAttribute('aria-pressed', b.dataset.g === SET.gfx);
  $('gfxNote').hidden = SET.gfx === GFX;
}
showGfx();
$('sAssist').addEventListener('change', (e) => {
  SET.assist = e.target.checked;
  saveSet();
});
$('sVib').addEventListener('change', (e) => {
  SET.vib = e.target.checked;
  saveSet();
  if (SET.vib) rumble(0.5, 0.5, 120);
});
$('sVol').addEventListener('input', (e) => {
  SET.vol = +e.target.value;
  if (master) master.gain.value = SET.vol;
  saveSet();
});
$('sVol').addEventListener('change', () => {
  initAudio();
  sfx('splash', null, 1);
});
$('sStick').addEventListener('change', (e) => {
  SET.stick = e.target.checked;
  saveSet();
  applyLayout();
  $('stick').style.display = SET.stick ? '' : 'none';
});
$('sTbo').addEventListener('input', (e) => {
  SET.tbo = +e.target.value;
  saveSet();
  applyLayout();
});
function renderPadStyle() {
  $('padStyleSeg')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === (SET.padStyle || 'auto')));
  $('padStyleNote').textContent =
    SET.padStyle === 'auto' || !SET.padStyle
      ? `Auto: ${PAD_STYLE_NAMES[padDetected]} letters. Pick another if they don't match your controller.`
      : 'Match the letters printed on your controller';
}
$('padStyleSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  SET.padStyle = b.dataset.s;
  saveSet();
  renderPadStyle();
  renderBinds();
  renderKeys();
});
$('gyroSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setGyro(b.dataset.g);
});
$('sGyroS').addEventListener('input', (e) => {
  SET.gyroSens = +e.target.value;
  saveSet();
});
$('sGyroX').addEventListener('change', (e) => {
  SET.gyroInvX = e.target.checked;
  saveSet();
});
$('sGyroY').addEventListener('change', (e) => {
  SET.gyroInvY = e.target.checked;
  saveSet();
});
$('resetTouch').addEventListener('click', () => {
  delete SET.layout[oKey()];
  saveSet();
  applyLayout();
  toastSet('Touch layout reset');
});
$('resetBinds').addEventListener('click', () => {
  SET.kb = Object.assign({}, KB_DEF);
  SET.pad = Object.assign({}, PAD_DEF);
  saveSet();
  renderBinds();
  renderKeys();
  toastSet('Keyboard and controller reset to default');
});
/* touch layout editor */
function selectTB(id) {
  editSel = id;
  for (const i of TB_IDS) $(i).classList.toggle('sel', i === id);
  $('editLbl').textContent = id
    ? `${TB_NAMES[id]} selected. Drag to move, or change its size.`
    : 'Drag buttons to move them. Tap one to pick it.';
}
function seedLayout() {
  const k = oKey();
  if (!SET.layout[k]) SET.layout[k] = {};
  const L = SET.layout[k];
  for (const id of TB_IDS) {
    if (L[id]) continue;
    const r = $(id).getBoundingClientRect();
    if (!r.width) continue;
    L[id] = {
      x: (r.left + r.width / 2) / innerWidth,
      y: (r.top + r.height / 2) / innerHeight,
      s: Math.round(r.width),
    };
  }
}
let editHid = [];
function openEditor() {
  editing = true;
  $('tUse').hidden = false;
  $('settings').hidden = true;
  editHid = ['menu', 'pause', 'over'].filter((i) => !$(i).hidden);
  editHid.forEach((i) => ($(i).hidden = true));
  document.body.classList.add('editing', 'touch');
  $('touch').hidden = false;
  if (!SET.stick) $('stick').style.display = 'block';
  applyLayout();
  if (!SET.stick) {
    const st = $('stick');
    st.style.left = '96px';
    st.style.top = innerHeight - 150 + 'px';
  }
  seedLayout();
  if (!SET.stick) delete SET.layout[oKey()].stick;
  applyLayout();
  $('edit').hidden = false;
  selectTB(null);
}
function closeEditor() {
  editing = false;
  drag = null;
  selectTB(null);
  document.body.classList.remove('editing');
  document.body.classList.toggle('touch', isTouch());
  $('edit').hidden = true;
  if (!SET.stick) $('stick').style.display = 'none';
  saveSet();
  applyLayout();
  touchShown = null;
  editHid.forEach((i) => ($(i).hidden = false));
  editHid = [];
  $('settings').hidden = false;
}
$('editTouch').addEventListener('click', openEditor);
$('eMove').addEventListener('click', () => $('edit').classList.toggle('low'));
$('eDone').addEventListener('click', closeEditor);
$('eReset').addEventListener('click', () => {
  delete SET.layout[oKey()];
  applyLayout();
  seedLayout();
  if (!SET.stick) delete SET.layout[oKey()].stick;
  applyLayout();
  toastSet('Layout reset');
});
function resizeSel(f) {
  if (!editSel) return toastSet('Tap a button first');
  const L = SET.layout[oKey()],
    c = L && L[editSel];
  if (!c) return;
  c.s = Math.round(clamp(c.s * f, 34, editSel === 'stick' ? 200 : 170));
  applyLayout();
}
$('eSmall').addEventListener('click', () => resizeSel(1 / 1.15));
$('eBig').addEventListener('click', () => resizeSel(1.15));
for (const id of TB_IDS)
  $(id).addEventListener('pointerdown', (e) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    if (id === 'stick' && !SET.stick) return toastSet('Turn on Fixed joystick to place it');
    selectTB(id);
    const r = $(id).getBoundingClientRect();
    drag = { id, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) };
    try {
      try {
        $(id).setPointerCapture(e.pointerId);
      } catch (_) {} // the pointer may already be gone
    } catch (x) {}
  });
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const L = SET.layout[oKey()],
    c = L[drag.id];
  if (!c) return;
  const h = c.s / 2;
  c.x = clamp(e.clientX - drag.dx, h, innerWidth - h) / innerWidth;
  c.y = clamp(e.clientY - drag.dy, h, innerHeight - h) / innerHeight;
  applyLayout();
});
addEventListener('pointerup', () => {
  if (drag) {
    drag = null;
    saveSet();
  }
});
addEventListener('pointercancel', () => {
  drag = null;
});
