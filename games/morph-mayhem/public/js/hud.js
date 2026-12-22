/* On-screen info: health, the Morphband, waves, combo, banners, the form dial and the menus. */

const face = (id) => `url(assets/ui/${id}.jpg)`; // a picture of each of them, taken in the game
let toastT = 0,
  bannerT = 0;

function banner(big, small = '', cls = '', dur = 1.6) {
  const el = $('banner');
  el.querySelector('b').textContent = big;
  el.querySelector('small').textContent = small;
  el.className = 'on ' + cls;
  bannerT = dur;
}
function toast(msg, cls = '') {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'on ' + cls;
  toastT = 3;
}
function hudForm() {
  const f = def();
  $('formName').textContent = f.name;
  $('bandIc').style.backgroundImage = face(P.form);
  document.body.dataset.form = P.form;
  $('band').style.setProperty('--fc', f.color);
  hudHealth();
}
function hudHealth() {
  const max = def().hp,
    hp = Math.max(0, playerHp());
  $('hpFill').style.width = $('hpTrail').style.width = (hp / max) * 100 + '%';
  document.body.classList.toggle('lowhp', game.state === 'play' && (hp / max < 0.3 || P.kiroHp < 30));
  $('hpTxt').textContent = Math.ceil(hp);
  $('hpFill').classList.toggle('low', hp / max < 0.3);
  $('kiroFill').style.width = (P.kiroHp / FORMS.kiro.hp) * 100 + '%';
}
function hudCombo() {
  const el = $('combo');
  $('comboN').textContent = game.combo;
  el.classList.toggle('on', game.combo >= 3);
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}
function hudBoss() {
  const b = game.boss;
  $('bossBar').hidden = !b;
  if (b) $('bossFill').style.width = $('bossTrail').style.width = (Math.max(0, b.hp) / b.max) * 100 + '%';
}
function hudWave() {
  const w = WAVES[game.wave];
  $('waveTxt').textContent = w ? w.title : '';
  const left = w && !w.boss ? waveCount(w) - game.killedThisWave : 0;
  $('leftTxt').textContent = w && !w.boss ? `${left} robot${left === 1 ? '' : 's'} left` : '';
}
// Every frame: the Morphband ring, timers and the score.
function updateHud(dt) {
  const arc = $('bandArc'),
    band = $('band');
  let frac,
    sub,
    ready = false;
  if (transformed()) {
    frac = P.formTime / FORM_TIME;
    sub = `${Math.ceil(P.formTime)}s left`;
    band.classList.toggle('low', P.formTime < 5);
  } else if (P.recharge > 0) {
    frac = 1 - P.recharge / (RECHARGE + 4);
    sub = `Recharging… ${Math.ceil(P.recharge)}s`;
    band.classList.remove('low');
  } else {
    frac = 1;
    ready = true;
    sub = 'Morphband ready!';
    band.classList.remove('low');
  }
  arc.style.strokeDashoffset = 100 - clamp(frac, 0, 1) * 100;
  band.classList.toggle('ready', ready);
  band.classList.toggle('on', transformed());
  if ($('formSub').textContent !== sub) $('formSub').textContent = sub;
  $('score').textContent = game.score;
  const pw = def().power,
    cd = $('powerCd');
  cd.textContent = pw ? (P.powerCd > 0 ? `${pw.name} ${P.powerCd.toFixed(1)}s` : `${pw.name} ready`) : '';
  cd.classList.toggle('ready', !!pw && P.powerCd <= 0);
  document.querySelector('.tb.pow').classList.toggle('cool', !pw || P.powerCd > 0);
  if (game.comboT > 0) {
    game.comboT -= dt;
    if (game.comboT <= 0) {
      game.combo = 0;
      $('combo').classList.remove('on');
    }
  }
  hudTargets();
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').classList.remove('on');
}

/* ---------- lock-on reticle and arrows to robots off screen ---------- */
const hudV = new V3();
// Screen position (pixels) of a world point, plus whether it is in front of the camera.
function toScreen(p) {
  hudV.copy(p).project(camera);
  const front = hudV.z < 1;
  return {
    x: (hudV.x * 0.5 + 0.5) * innerWidth,
    y: (-hudV.y * 0.5 + 0.5) * innerHeight,
    nx: hudV.x,
    ny: hudV.y,
    front,
  };
}
const arrowEls = [];
function hudTargets() {
  // the reticle sits on the robot the next attack will turn towards
  const ret = $('reticle'),
    t = game.state === 'play' && P.state !== 'dead' ? softTarget(def().reach + 3) : null;
  if (t) {
    const s = toScreen(t.pos.clone().setY(t === game.boss ? 4.5 : 1.3));
    ret.style.transform = `translate(${s.x}px, ${s.y}px)`;
  }
  ret.classList.toggle('on', !!t);
  ret.classList.toggle('counter', P.counter > 0);
  // arrows at the edge of the screen for robots we can't see
  let n = 0;
  const cx = innerWidth / 2,
    cy = innerHeight / 2,
    rx = cx - 34,
    ry = cy - 34;
  if (game.state === 'play')
    for (const e of liveEnemies()) {
      const s = toScreen(e.pos.clone().setY(1.2));
      if (s.front && Math.abs(s.nx) < 0.95 && Math.abs(s.ny) < 0.95) continue;
      let dx = s.nx,
        dy = -s.ny;
      if (!s.front) {
        dx = -dx;
        dy = Math.abs(dy) + 0.6; // behind us: point down-ish, toward the back
      }
      const a = Math.atan2(dy * ry, dx * rx);
      let el = arrowEls[n];
      if (!el) {
        el = arrowEls[n] = document.createElement('div');
        $('arrows').appendChild(el);
      }
      el.className = 'arr' + (e === game.boss ? ' boss' : e.type === 'zapper' ? ' zap' : '');
      el.style.transform = `translate(${cx + Math.cos(a) * rx}px, ${cy + Math.sin(a) * ry}px) rotate(${a}rad)`;
      el.hidden = false;
      if (++n >= 10) break;
    }
  for (let i = n; i < arrowEls.length; i++) arrowEls[i].hidden = true;
}

// Hide the reticle and arrows (when the game is paused or over).
function hudClearTargets() {
  for (const a of arrowEls) a.hidden = true;
  $('reticle').classList.remove('on');
}

/* ---------- settings ---------- */
const SET_OPTS = [
  ['sens', 'Camera speed', [0.5, 0.75, 1, 1.25, 1.5, 2], (v) => v + 'x'],
  ['invertY', 'Invert camera up/down', [false, true], (v) => (v ? 'On' : 'Off')],
  ['shake', 'Screen shake', [0, 0.5, 1, 1.5], (v) => (v ? Math.round(v * 100) + '%' : 'Off')],
  ['music', 'Music volume', [0, 0.35, 0.7, 1], (v) => (v ? Math.round(v * 100) + '%' : 'Off')],
  ['quality', 'Graphics', ['low', 'high'], (v) => (v === 'high' ? 'High' : 'Low (faster)')],
  ['haptics', 'Vibration', [true, false], (v) => (v ? 'On' : 'Off')],
];
let setFrom = 'menu';
function openSettings(from) {
  setFrom = from;
  $('setNote').textContent = '';
  renderSettings();
  showScreen('settings');
}
function renderSettings() {
  $('setList').innerHTML = SET_OPTS.filter(
    ([k]) => k !== 'haptics' || (inputMode === 'touch' && 'vibrate' in navigator),
  )
    .map(
      ([k, label, vals, fmt]) =>
        `<button class="btn sm" data-set="${k}"><span>${label}</span><b>${fmt(SETTINGS[k])}</b></button>`,
    )
    .join('');
}
$('setList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-set]');
  if (!b) return;
  const [k, , vals] = SET_OPTS.find((o) => o[0] === b.dataset.set);
  const i = vals.indexOf(SETTINGS[k]);
  SETTINGS[k] = vals[(i + 1) % vals.length];
  saveSettings();
  SFX.tick();
  renderSettings();
  const again = $('setList').querySelector(`[data-set="${k}"]`);
  if (inputMode !== 'touch') again.focus({ preventScroll: true });
  if (k === 'quality') $('setNote').textContent = 'Graphics change after the game reloads.';
  if (k === 'haptics' && SETTINGS.haptics) buzz(40);
});
$('setBack').onclick = () => closeSettings();
function closeSettings() {
  if ($('setNote').textContent && SETTINGS.quality !== (HQ ? 'high' : 'low') && game.state === 'menu')
    location.reload();
  else showScreen(setFrom);
}

/* ---------- the Morphband dial ---------- */
let dialSel = 0;
function openDial() {
  if (!canMorph()) {
    if (transformed()) toast(`Already ${def().name}! ${Math.ceil(P.formTime)}s left.`);
    else if (P.recharge > 0) toast(`The Morphband is recharging: ${Math.ceil(P.recharge)}s`);
    return;
  }
  game.state = 'dial';
  window.gameState = 'dial';
  const ring = $('dialRing');
  ring.innerHTML = FORM_IDS.map((id, i) => {
    const f = FORMS[id],
      locked = !P.unlocked.includes(id);
    return `<button class="opt${locked ? ' locked' : ''}" data-form="${id}" style="--fc:${f.color};--i:${i}" ${locked ? 'disabled' : ''}>
      <span class="pic" style="background-image:${face(id)}"></span><b>${locked ? '???' : f.name}</b><small>${locked ? 'Locked' : f.tag}</small>
      <em>${i + 1}</em></button>`;
  }).join('');
  dialSel = Math.max(0, FORM_IDS.indexOf(P.lastForm));
  if (!P.unlocked.includes(FORM_IDS[dialSel])) dialSel = 0;
  $('dialHint').textContent =
    inputMode === 'touch'
      ? 'Tap a creature'
      : inputMode === 'pad'
        ? '◀ ▶ to pick, A to morph, B to cancel'
        : '1 2 3 or A / D to pick, Enter or J to morph, Esc to cancel';
  $('dial').hidden = false;
  markDial();
  SFX.dial();
}
function markDial() {
  [...$('dialRing').children].forEach((b, i) => b.classList.toggle('sel', i === dialSel));
}
function closeDial(pickId) {
  $('dial').hidden = true;
  game.state = 'play';
  window.gameState = 'play';
  if (pickId) startMorph(pickId);
}
$('dialRing').addEventListener('click', (e) => {
  const b = e.target.closest('.opt');
  if (b && !b.disabled) closeDial(b.dataset.form);
});
$('dial').addEventListener('click', (e) => {
  if (e.target === $('dial')) closeDial();
});
function updateDial() {
  const n = FORM_IDS.length;
  const step = (d) => {
    for (let k = 1; k <= n; k++) {
      const j = (dialSel + d * k + n * 3) % n;
      if (P.unlocked.includes(FORM_IDS[j])) {
        dialSel = j;
        break;
      }
    }
    markDial();
    SFX.tick();
  };
  if (inp.down.left || inp.down.up) step(-1);
  if (inp.down.right || inp.down.down) step(1);
  if (inp.quick && P.unlocked.includes(FORM_IDS[inp.quick - 1])) return closeDial(FORM_IDS[inp.quick - 1]);
  if (inp.down.confirm || inp.down.attack || inp.down.morph) return closeDial(FORM_IDS[dialSel]);
  if (inp.down.back || inp.down.pause || inp.down.dodge) closeDial();
}

/* ---------- menus ---------- */
const CONTROLS = {
  kb: [
    ['WASD', 'Move'],
    ['Mouse', 'Look around'],
    ['Click / J', 'Attack'],
    ['Right click / K', 'Power move'],
    ['Space', 'Jump'],
    ['Shift', 'Dodge (Boulderback: block)'],
    ['E', 'Morphband'],
    ['1 2 3', 'Quick morph'],
    ['Esc', 'Pause'],
  ],
  pad: [
    ['Left stick', 'Move'],
    ['Right stick', 'Look around'],
    ['X', 'Attack'],
    ['Y', 'Power move'],
    ['A', 'Jump'],
    ['B', 'Dodge (Boulderback: block)'],
    ['LB / RB', 'Morphband'],
    ['Start', 'Pause'],
  ],
  touch: [
    ['Left side', 'Move'],
    ['Right side drag', 'Look around'],
    ['Big button', 'Attack'],
    ['Burst button', 'Power move'],
    ['Up button', 'Jump'],
    ['Turn button', 'Dodge (Boulderback: block)'],
    ['Morphband (top left)', 'Pick a creature'],
  ],
};
function renderControls() {
  const html = CONTROLS[inputMode].map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('');
  $('ctlList').innerHTML = html;
  $('ctlList2').innerHTML = html;
  $('bandKey').textContent = inputMode === 'pad' ? 'LB' : inputMode === 'kb' ? 'E' : '';
}
window.onInputMode = renderControls;
$('formCards').innerHTML = FORM_IDS.map(
  (id) =>
    `<div class="fc" style="--fc:${FORMS[id].color}"><span class="pic" style="background-image:${face(id)}"></span><b>${FORMS[id].name}</b><small>${FORMS[id].tag}</small></div>`,
).join('');

function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  const first = id && $(id).querySelector('.btn:not([hidden])');
  if (first && inputMode !== 'touch') first.focus({ preventScroll: true });
}
// Arrow keys / D-pad move between menu buttons, Enter / A presses them.
function menuNav() {
  const scr = [...document.querySelectorAll('.screen')].find((s) => !s.hidden && s.id !== 'boot');
  if (!scr) return;
  const btns = [...scr.querySelectorAll('.btn, .allGames')].filter((b) => !b.hidden && b.offsetParent);
  if (!btns.length) return;
  let i = btns.indexOf(document.activeElement);
  const mv = (d) => {
    i = i < 0 ? 0 : (i + d + btns.length) % btns.length;
    btns[i].focus();
    SFX.tick();
  };
  if (inp.down.down || inp.down.right) mv(1);
  if (inp.down.up || inp.down.left) mv(-1);
  if (inputMode === 'pad' && inp.down.confirm) (i < 0 ? btns[0] : btns[i]).click();
}
