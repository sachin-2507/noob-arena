/* Palmora main: start-up, the title screen and character creator, the game loop, getting busted or
   knocked out, and autosaving. */
'use strict';

let STATE = 'loading';
let T = 0,
  envTick = 0,
  tlTick = 0,
  autoSave = 60,
  deadT = 0,
  deadKind = '';
const DAY_SECONDS = 24 * 60; // one game day = 24 real minutes

/* ---------------- start-up ---------------- */
function boot() {
  buildWorld();
  buildPads();
  applyQuality();
  drawMapImage();
  buildShells();
  initPlayer(defaultLook());
  updateEnv(0.016, 18.3, { x: 0, y: 0, z: 0 });
  refreshEnv(true);
  updateTrafficLights(0);
  warmUp();
  $('loading').hidden = true;
  showTitle();
  requestAnimationFrame(frame);
}

/* Behind the loading screen, draw the whole island once with nothing culled, so every shape, texture
   and shader is on the GPU before the title. Without this the first frames of play sent ~700 shapes
   (11 MB) and compiled 6 shaders: a ~90 ms freeze just as the player arrived. */
function warmUp() {
  if (MIR_can()) MIR_build(); // (before culling goes off below: it takes that from the shapes it copies)
  const culled = [],
    shown = [];
  scene.traverse((o) => {
    if ((o.isMesh || o.isPoints || o.isLine) && o.frustumCulled) {
      o.frustumCulled = false;
      culled.push(o);
    }
  });
  for (const o of [...W_CULL, PL.P.root])
    if (!o.visible) {
      o.visible = true;
      shown.push(o);
    }
  try {
    renderer.compile(scene, camera);
    if (MIR_can()) {
      renderer.compile(MIR.scene, camera);
      MIR_render(camera, true);
    }
    renderer.render(scene, camera);
  } catch (e) {
    console.warn('warm-up skipped', e);
  }
  for (const o of culled) o.frustumCulled = true;
  for (const o of shown) o.visible = false;
}

/* ---------------- title ---------------- */
function showTitle() {
  STATE = 'title';
  blockInput(true);
  $('title').hidden = false;
  $('hud').hidden = true;
  setTouchMode('none');
  $('btnContinue').hidden = !hasSave();
  $('UI_saveInfo').textContent = UI_saveSummary();
  $('UI_newAsk').hidden = true;
  document.querySelector('#title .menu').classList.remove('asking');
  PL.P.root.visible = false;
}
// "Day 4 · $12,300" for the Continue button, read without touching the live game
function UI_saveSummary() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d) return '';
    return `${d.name && d.name !== 'You' ? d.name + ' · ' : ''}Day ${d.day || 1} · ${money(d.money || 0)}`;
  } catch (e) {
    return '';
  }
}
$('UI_btnSettings').addEventListener('click', () => {
  initAudio();
  openPhone('settings');
});
// the title's buttons are in the page from the start: ignore them (a click, or Enter on a focused one) until
// the world and the player are built and the title is really showing, or starting threw on a missing player
$('btnContinue').addEventListener('click', () => {
  if (STATE !== 'title') return;
  initAudio();
  if (!loadGame()) return toast('Could not read the saved game.');
  startPlay(false);
});
// replacing a save is asked on the title card, not with confirm(): in-app browsers can swallow confirm()
// (it answers no, so New game did nothing), and on phones it throws the game out of full screen
function UI_askNew(on) {
  $('UI_newAsk').hidden = !on;
  document.querySelector('#title .menu').classList.toggle('asking', on);
  if (on)
    $('UI_newAskSave').textContent = UI_saveSummary() ? `Your game (${UI_saveSummary()})` : 'Your saved game';
  (on ? $('UI_newNo') : $('btnNew')).focus({ preventScroll: true });
}
function UI_startNew() {
  S = newSave();
  openCreator();
}
$('btnNew').addEventListener('click', () => {
  if (STATE !== 'title') return;
  initAudio();
  if (hasSave()) return UI_askNew(true);
  UI_startNew();
});
$('UI_newYes').addEventListener('click', () => {
  if (STATE !== 'title') return;
  $('UI_newAsk').hidden = true;
  document.querySelector('#title .menu').classList.remove('asking');
  UI_startNew();
});
$('UI_newNo').addEventListener('click', () => UI_askNew(false));

/* ---------------- character creator ---------------- */
const CR = { look: null };
function openCreator() {
  STATE = 'create';
  $('title').hidden = true;
  $('creator').hidden = false;
  CR.look = defaultLook(false);
  CR.look.topCol = 0xff7f6e;
  const sp = PLACE.apt.door;
  placePlayer(sp.x, sp.z - 3, Math.PI);
  PL.P.root.visible = true;
  setLook(PL.P, CR.look);
  renderCreator();
}
// what the character creator offers; the rest is bought in the city
const CR_OFFER = {
  top: ['tee', 'tank', 'polo', 'hawaii', 'hoodie', 'dress'],
  bottom: ['jeans', 'shorts', 'cargo', 'skirt', 'swim'],
  shoes: ['sneakers', 'sandals', 'boots'],
};
function renderCreator() {
  const L = CR.look;
  const keep = $('crBody').scrollTop;
  const sw = (list, key, cur) =>
    list
      .map(
        (c, i) =>
          `<button class="sw${cur === (key === 'skin' || key === 'hairCol' ? i : c) ? ' on' : ''}" data-${key}="${key === 'skin' || key === 'hairCol' ? i : c}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`,
      )
      .join('');
  const opts = (cat, cur, filter) =>
    CAT[cat]
      .filter((x) => !filter || filter.includes(x.id))
      .map(
        (x) =>
          `<button class="chip${cur === x.id ? ' on' : ''}" data-cat="${cat}" data-id="${x.id}">${esc(x.name)}</button>`,
      )
      .join('');
  $('crBody').innerHTML = `
    <label class="row name"><span>Name</span><input id="crName" maxlength="14" value="${esc(S.name === 'You' ? '' : S.name)}" placeholder="Your name" autocomplete="off" enterkeyhint="done"></label>
    <h4>Looks</h4>
    <div class="row"><span>Body</span><button class="chip${L.body === 'm' ? ' on' : ''}" data-body="m">Build A</button><button class="chip${L.body === 'f' ? ' on' : ''}" data-body="f">Build B</button></div>
    <div class="row"><span>Skin</span>${sw(SKINS, 'skin', L.skin)}</div>
    <div class="row wrap"><span>Hair</span>${opts('hair', L.hair)}</div>
    <div class="row"><span>Hair colour</span>${sw(HAIR_COLS, 'hairCol', L.hairCol)}</div>
    <div class="row"><span>Eyes</span>${sw(EYE_COLS, 'eyeCol', L.eyeCol === undefined ? EYE_COLS[0] : L.eyeCol)}</div>
    <div class="row wrap"><span>Beard</span>${opts('beard', L.beard)}</div>
    <h4>Clothes</h4>
    <div class="row wrap"><span>Top</span>${opts('top', L.top, CR_OFFER.top)}</div>
    <div class="row"><span>Colour</span>${sw(CLOTH_COLS, 'topCol', L.topCol)}</div>
    <div class="row wrap"><span>Bottom</span>${opts('bottom', L.bottom, CR_OFFER.bottom)}</div>
    <div class="row"><span>Colour</span>${sw(CLOTH_COLS, 'botCol', L.botCol)}</div>
    <div class="row wrap"><span>Shoes</span>${opts('shoes', L.shoes, CR_OFFER.shoes)}</div>
    <p class="sub">You can buy many more clothes, haircuts and jewellery in the city.</p>`;
  const B = $('crBody');
  B.scrollTop = keep;
  const upd = () => {
    setLook(PL.P, CR.look);
    renderCreator();
  };
  B.querySelectorAll('[data-body]').forEach((b) =>
    b.addEventListener('click', () => ((CR.look.body = b.dataset.body), upd())),
  );
  for (const k of ['skin', 'hairCol', 'eyeCol', 'topCol', 'botCol'])
    B.querySelectorAll(`[data-${k}]`).forEach((b) =>
      b.addEventListener('click', () => ((CR.look[k] = +b.getAttribute(`data-${k}`)), upd())),
    );
  B.querySelectorAll('[data-cat]').forEach((b) =>
    b.addEventListener('click', () => ((CR.look[b.dataset.cat] = b.dataset.id), upd())),
  );
  $('crName').addEventListener('input', (e) => (S.name = e.target.value.trim().slice(0, 14) || 'You'));
  $('crName').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
}
// back out of a new game: nothing has been saved yet, so the old game is still there to continue
$('crBack').addEventListener('click', () => {
  $('fade').classList.add('on');
  setTimeout(() => location.reload(), 320);
});
$('crRandom').addEventListener('click', () => {
  // a townsperson's look, kept to what the creator offers (no free suit, hat or sunglasses) in its colours
  const L = randomLook(),
    near = (c) => {
      let best = CLOTH_COLS[0],
        bd = 1e9;
      for (const x of CLOTH_COLS) {
        const d =
          ((x >> 16) - (c >> 16)) ** 2 +
          (((x >> 8) & 255) - ((c >> 8) & 255)) ** 2 +
          ((x & 255) - (c & 255)) ** 2;
        if (d < bd) ((bd = d), (best = x));
      }
      return best;
    };
  for (const cat in CR_OFFER) if (!CR_OFFER[cat].includes(L[cat])) L[cat] = CR_OFFER[cat][0];
  L.topCol = near(L.topCol);
  L.botCol = near(L.botCol);
  L.hat = 'none';
  L.glasses = 'none';
  CR.look = L;
  setLook(PL.P, CR.look);
  renderCreator();
});
$('crStart').addEventListener('click', () => {
  S.look = Object.assign({}, CR.look);
  for (const cat of ['top', 'bottom', 'shoes']) S.wardrobe.push(cat + ':' + S.look[cat]);
  $('creator').hidden = true;
  startPlay(true);
});
// frame the character in the part of the screen the creator panel leaves free
function UI_creatorView(on) {
  if (!on) return camera.clearViewOffset();
  const W = innerWidth,
    H = innerHeight;
  if (W > H) camera.setViewOffset(W, H, Math.min(460, W * 0.52) / 2, 0, W, H);
  else camera.setViewOffset(W, H, 0, H * 0.27, W, H);
}

/* ---------------- playing ---------------- */
function startPlay(fresh) {
  STATE = 'play';
  UI_creatorView(false);
  // come in from black
  const fd = $('fade');
  fd.classList.add('UI_cut', 'on');
  void fd.offsetWidth;
  fd.classList.remove('UI_cut');
  setTimeout(() => fd.classList.remove('on'), 60);
  $('title').hidden = true;
  $('hud').hidden = false;
  if (!S.look) S.look = defaultLook();
  setLook(PL.P, S.look);
  PL.P.root.visible = true;
  const home = PLACE[S.home] || PLACE.apt;
  const sp = S.pos || {
    x: home.door.x + Math.sin(home.face || 0) * 2,
    z: home.door.z + Math.cos(home.face || 0) * 2,
    h: home.face || 0,
  };
  // back on whatever you stood on (a roof, a pier): the ground under you counting the tops you were level with
  placePlayer(sp.x, sp.z, sp.h || 0, sp.y !== undefined ? groundAt(sp.x, sp.z, sp.y + 0.3) : undefined);
  CAM.yaw = sp.h || 0;
  if (S.health <= 0) S.health = 100;
  WEATHER.next = 4;
  blockInput(false);
  setTouchMode('foot');
  DUO_start();
  refreshGivers();
  refreshEnv(true);
  if (fresh) {
    // straight into it: the deal at the docks (story.js), the two of you side by side
    writeSave();
    startMission(storyMission());
    setTimeout(
      () =>
        toast(
          MOBILE
            ? 'Left side: move. Right side: look. Buttons on the right do the rest.'
            : 'WASD to move, mouse to look (click the game first). E skips a line. P opens your phone.',
          6000,
        ),
      1500,
    );
  } else {
    // bring your most recent car to your door
    const car = [...S.garage]
      .reverse()
      .find((g) => VDEFS[g.id].kind === 'car' || VDEFS[g.id].kind === 'bike');
    if (car && !PL.indoor) deliverVehicle(car, { road: nearestRoadSpot(PL.x, PL.z) });
    bigMessage('PALMORA', `Day ${S.day} · ${money(S.money)}`, 2500);
  }
}
function onWanted(level, why) {
  if (level > 0 && why) toast('Wanted: ' + why, 2200);
  if (level === 0 && STATE === 'play') toast('You lost the cops.', 2200);
}
function onDeath(why) {
  if (STATE !== 'play') return;
  GMV_mine(); // (what you were holding falls)
  goDown('KNOCKED OUT', why || '');
}
function goDown(kind, why) {
  STATE = 'dead';
  deadKind = kind;
  deadT = 0;
  // out of the car first: a mission car you go down in is towed away with the mission (it stayed where you
  // were busted, and trying again put the new one on top of it: you could take the wrong car and the mission
  // waited for you forever)
  if (PL.veh) exitVehicle(false);
  if (MS.cur) failMission(kind === 'BUSTED' ? 'You got busted' : 'You were knocked out');
  if (TAXI.on) stopTaxi();
  PL.knock = 99;
  const el = $('dead');
  el.querySelector('h2').textContent = kind;
  el.querySelector('p').textContent = why;
  const busted = kind === 'BUSTED';
  const fee = Math.min(S.money, Math.round(busted ? 300 + S.money * 0.05 : 150 + S.money * 0.03));
  $('UI_deadFee').textContent = busted
    ? `Bail ${money(fee)} · you will be released at the police station`
    : `Hospital bill ${money(fee)} · you will wake up at the hospital`;
  el.className = busted ? 'busted' : 'ko';
  document.body.classList.add('UI_down');
  el.hidden = false;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  sfx(kind === 'BUSTED' ? 'busted' : 'fail');
}
function respawn() {
  WPN_select(null, true);
  const busted = deadKind === 'BUSTED';
  const p = busted ? PLACE.police : PLACE.hospital;
  const fee = Math.min(S.money, Math.round(busted ? 300 + S.money * 0.05 : 150 + S.money * 0.03));
  S.money -= fee;
  S.stats[busted ? 'busted' : 'wasted']++;
  clearWanted();
  S.health = 100;
  PL.knock = 0;
  PL.state = 'foot';
  placePlayer(p.door.x, p.door.z - 2.5, Math.PI);
  $('dead').hidden = true;
  document.body.classList.remove('UI_down');
  STATE = 'play';
  toast(busted ? `Bail paid: ${money(fee)}.` : `Hospital bill: ${money(fee)}.`, 4000);
}

/* ---------------- keys for the menus ---------------- */
function onKeyUI(e) {
  if (STATE === 'title' && PHONE.open && e.code === 'Escape') return closePhone();
  if (STATE === 'title' && !$('UI_newAsk').hidden && e.code === 'Escape') return UI_askNew(false);
  if (STATE !== 'play') return;
  // the same key press must not reopen what it just closed
  const done = () => {
    IN.pressed.phone = false;
    IN.pressed.map = false;
  };
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (SHOP.open) return (closeShop(false), done());
    if (BM.open) return (closeMap(), done());
    if (PHONE.open) return (closePhone(), done());
  }
  if ((e.code === 'KeyM' || e.code === 'Tab') && BM.open) return (closeMap(), done());
}
/* ---------------- a controller in the menus ----------------
   The title, the new-game question, the character creator, the phone and the shops were mouse, touch and
   keyboard only: a controller could open the phone but pick nothing in it. Now the D-pad or the left stick
   moves to the nearest button in that direction (held, it repeats), A presses it, B goes back, and left /
   right move a slider or a list. */
const UI_NAV = { dir: '', t: 0, root: null, last: {} };
function UI_navRoot() {
  if (SHOP.open) return $('shop');
  if (PHONE.open) return $('phone');
  if (STATE === 'title') return $('title');
  if (STATE === 'create') return $('creator');
  return null;
}
function UI_navBack() {
  if (SHOP.open) return closeShop(false);
  if (PHONE.open) return closePhone();
  if (STATE === 'title' && !$('UI_newAsk').hidden) return UI_askNew(false);
  if (STATE === 'create') $('crBack').click();
}
function UI_navFocus(el) {
  document.body.classList.add('UI_pad');
  for (const o of document.querySelectorAll('.UI_padOn')) o.classList.remove('UI_padOn');
  el.classList.add('UI_padOn');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const root = UI_navRoot();
  if (root) UI_NAV.last[root.id] = UI_navKey(el); // to come back to after a menu opened from here closes
}
// the list a control scrolls in (the creator's options, a long phone app), or the menu itself
function UI_navScroller(el, root) {
  for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return root;
}
// a way to find a control again after its menu is redrawn (picking a colour redraws the creator)
function UI_navKey(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  const d = Object.entries(el.dataset)
    .map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`)
    .join('');
  return d ? el.tagName.toLowerCase() + d : null;
}
function UI_navMove(root, dx, dy) {
  const all = [...root.querySelectorAll('button, a[href], input, select')].filter(
    (el) => !el.disabled && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden',
  );
  if (!all.length) return;
  const cur = document.activeElement;
  // where a controller starts: the title's main button, else the first control that is not a close or back
  // button (the creator's first option, the phone's first app)
  if (!all.includes(cur))
    return UI_navFocus(
      (root.id === 'title' && all.find((el) => el.classList.contains('big'))) ||
        all.find((el) => !/close|back/i.test(el.id)) ||
        all[0],
    );
  // a slider or a list takes left / right for itself
  if (dx && cur.type === 'range') {
    const st = +cur.step || 1;
    cur.value = Math.min(+cur.max, Math.max(+cur.min, +cur.value + dx * st));
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    return cur.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (dx && cur.tagName === 'SELECT') {
    cur.selectedIndex = Math.min(cur.options.length - 1, Math.max(0, cur.selectedIndex + dx));
    return cur.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const a = cur.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  // first within the list it scrolls in (options scrolled out of sight are still that way), then out of it to
  // what is in sight: so Down runs through the creator's options before reaching its buttons, never back and forth
  const home = UI_navScroller(cur, root);
  const inSight = (el) => {
    const s = UI_navScroller(el, root);
    if (s === root) return true;
    const r = el.getBoundingClientRect(),
      v = s.getBoundingClientRect();
    return r.bottom > v.top && r.top < v.bottom;
  };
  const pick = (list) => {
    let best = null,
      bs = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(),
        cx = r.left + r.width / 2,
        cy = r.top + r.height / 2;
      const along = dx ? (cx - ax) * dx : (cy - ay) * dy,
        across = dx ? Math.abs(cy - ay) : Math.abs(cx - ax);
      if (along <= 4) continue; // not that way
      const sc = along + across * 2.5;
      if (sc < bs) {
        bs = sc;
        best = el;
      }
    }
    return best;
  };
  const best =
    pick(all.filter((el) => UI_navScroller(el, root) === home)) ||
    pick(all.filter((el) => UI_navScroller(el, root) !== home && inSight(el)));
  if (best) UI_navFocus(best);
}
function UI_padNav(dt) {
  const root = UI_navRoot(),
    p = PAD.s;
  if (!root || !p || !PAD.hit) return (UI_NAV.dir = '');
  const hit = PAD.hit;
  if (hit[0]) {
    const cur = document.activeElement;
    if (cur && root.contains(cur) && cur !== document.body && cur.matches('button, a[href], input, select')) {
      const key = UI_navKey(cur);
      document.body.classList.add('UI_pad');
      cur.click();
      // redrawn by the click: stay on the same control in the new menu
      const again = !cur.isConnected && key && UI_navRoot()?.querySelector(key);
      if (again) UI_navFocus(again);
    } else UI_navMove(root, 0, 1);
  } else if (hit[1]) UI_navBack();
  // the D-pad, or the stick pushed well over: one step, then repeats while held
  const dir =
    p.b[12] > 0.5 || p.ly < -0.6
      ? 'u'
      : p.b[13] > 0.5 || p.ly > 0.6
        ? 'd'
        : p.b[14] > 0.5 || p.lx < -0.6
          ? 'l'
          : p.b[15] > 0.5 || p.lx > 0.6
            ? 'r'
            : '';
  if (dir !== UI_NAV.dir) UI_NAV.t = 0;
  UI_NAV.dir = dir;
  if (dir && (UI_NAV.t -= dt) <= 0) {
    UI_NAV.t = UI_NAV.t === 0 ? 0.38 : 0.12;
    UI_navMove(root, dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0);
  }
  // a menu opened from here closed (B, or its own button): back to the control that opened it
  const now = UI_navRoot();
  if (now && now !== UI_NAV.root && UI_NAV.root && !now.contains(document.activeElement)) {
    const k = UI_NAV.last[now.id],
      el = k && now.querySelector(k);
    if (el && el.getClientRects().length) UI_navFocus(el);
  }
  UI_NAV.root = now;
  // what the menu used is not also a horn, a camera change or a radio station in the game behind it
  for (const k of ['jump', 'horn', 'act', 'cam', 'radio']) IN.pressed[k] = false;
}
addEventListener('pointermove', () => document.body.classList.remove('UI_pad'), { passive: true });
$('tPhone').addEventListener('click', () => STATE === 'play' && !SHOP.open && !DUO.sw && openPhone());
$('tMap').addEventListener('click', () => STATE === 'play' && !SHOP.open && !DUO.sw && openMap());
$('phoneClose').addEventListener('click', closePhone);

/* ---------------- the loop ---------------- */
let last = performance.now();
const P_INFO = { x: 0, y: 0, z: 0, vx: 0, vz: 0, onFoot: true, inBoat: false, inAir: false, speed: 0 };
// reused every frame, so playing makes no garbage for the phone to stop and collect
const MAIN_threats = [],
  MAIN_acts = [],
  MAIN_envAt = { x: 0, y: 0, z: 0, indoor: false },
  MAIN_noop = () => {};
function frame(now) {
  requestAnimationFrame(frame);
  const rawMs = now - last;
  // below 20 pictures a second the city takes several steps per picture (up to a fifth of a second), so a slow
  // phone plays at the right speed; it used to go in slow motion. A long stall is still dropped.
  const rdt = rawMs > 1000 ? 0.05 : Math.min(0.2, rawMs / 1000);
  last = now;
  pollInput(rdt);
  UI_padNav(rdt);
  if (STATE === 'play' && !SHOP.open && !PHONE.open && !BM.open) autoQualityTick(rawMs);
  if (STATE === 'play' || STATE === 'dead') {
    let left = rdt;
    do {
      const d = Math.min(0.05, left);
      left -= d;
      playTick(d);
      if (left > 0.003) endInputFrame(); // a press or a look around counts once, not in every step
    } while (left > 0.003 && (STATE === 'play' || STATE === 'dead'));
  } else menuTick(Math.min(0.05, rdt));
  MIR_render();
  renderer.render(scene, camera);
  endInputFrame();
}
function menuTick(dt) {
  T += dt;
  if (STATE === 'title') {
    const a = T * 0.04;
    camera.position.set(Math.cos(a) * 420 + 100, 150, Math.sin(a) * 420 - 150);
    camera.lookAt(80, 30, -150);
    updateEnv(dt, 18.6, { x: 0, y: 0, z: -150 });
  } else if (STATE === 'create') {
    UI_creatorView(true);
    const far = innerWidth > innerHeight ? 3.6 : 3.9;
    camera.position.set(PL.x, PL.y + 1.25, PL.z - far);
    camera.lookAt(PL.x, PL.y + 0.92, PL.z);
    PL.P.root.rotation.y = Math.PI + Math.sin(T * 0.6) * 0.5;
    animPerson(PL.P, dt, 'idle', 0);
    updateEnv(dt, 10.5, { x: PL.x, y: PL.y, z: PL.z });
    // gentle street ambience behind the character creator
    UI_AUD.veh = null;
    UI_AUD.speed = 0;
    UI_AUD.paused = false;
    UI_AUD.shoreDist = 300;
    UI_AUD.sirenDist = 999;
    UI_AUD.indoor = false;
    UI_AUD.passer = null;
    UI_AUD.cityF = 0.8;
    updateAudio(dt, UI_AUD);
  }
  if ((envTick -= dt) <= 0) {
    envTick = 3;
    refreshEnv(true);
  }
  updateFX(dt);
}
// moving vehicles near you, for people on foot to get out of the way of
function MAIN_nearMovers(f) {
  MAIN_threats.length = 0;
  for (const v of VEHICLES)
    if (v.speed > 4 && d2(v.pos.x, v.pos.z, f.x, f.z) < 150 * 150) MAIN_threats.push(v);
  return MAIN_threats;
}
function playTick(rdt) {
  const paused = SHOP.open || PHONE.open || BM.open;
  // UI toggles
  if (!paused && STATE === 'play') {
    if (IN.pressed.map) openMap();
    else if (IN.pressed.phone) openPhone();
  } else if (BM.open && IN.pressed.map) closeMap();
  if (IN.pressed.mission && MS.cur && STATE === 'play') failMission('You quit');
  let dt = paused ? 0 : rdt;
  if (!paused && WPN_wheelTick()) dt *= 0.3; // the weapon wheel slows time while you choose
  if (dt > 0 && STATE === 'play') dt *= updateJumps(dt);
  T += dt;
  const hours = (dt * 24) / DAY_SECONDS;
  S.time += hours;
  if (S.time >= 24) {
    S.time -= 24;
    S.day++;
  }
  updateWeather(hours);
  if (dt > 0) {
    if (STATE === 'play') updatePlayer(dt, T);
    else if (STATE === 'dead') {
      deadT += rdt;
      if (PL.indoor || PL.veh) animPerson(PL.P, dt, 'lie', 0);
      else PLR_fall(dt, PL.P);
      if (deadT > 4) respawn();
    }
    const q = playerXYZ();
    const focus = PL.indoor ? PL.indoor.place.door : q;
    const v = PL.veh;
    Object.assign(P_INFO, {
      x: q.x,
      y: q.y,
      z: q.z,
      vx: v ? v.vel.x : PL.vx,
      vz: v ? v.vel.z : PL.vz,
      onFoot: !v,
      inBoat: v && v.kind === 'boat',
      inAir: v && (v.kind === 'plane' || v.kind === 'heli') && !v.ground,
      speed: v ? v.speed : Math.hypot(PL.vx, PL.vz),
    });
    if (PL.indoor) P_INFO.x = 1e5;
    // vehicles: AI first, then physics in small steps
    updateTraffic(dt, T, focus.x, focus.z, P_INFO);
    const steps = Math.ceil(dt / (1 / 60));
    const sdt = dt / steps;
    for (const veh of VEHICLES) {
      if (veh.driver === null && veh.parked && veh.speed < 0.01 && veh.ground && !veh.burn) continue;
      // far-away cars sleep, except race rivals: they must keep racing even when you fall behind; a plane or
      // helicopter still in the air comes down first (one you bailed out of froze in the sky; a wreck shot down
      // too), and a vehicle on fire burns out (it froze mid-fire and went up when you came back)
      if (
        d2(veh.pos.x, veh.pos.z, focus.x, focus.z) > 450 * 450 &&
        veh !== PL.veh &&
        !(veh.ai && veh.ai.mode === 'race') &&
        !((!veh.dead && veh.burn > 0) || ((veh.kind === 'plane' || veh.kind === 'heli') && !veh.ground))
      )
        continue;
      for (let k = 0; k < steps; k++) updateVehicle(veh, sdt, T);
      vehiclePeds(veh);
    }
    vehicleContacts();
    updatePeds(dt, focus.x, focus.z, MAIN_nearMovers(focus));
    updateParked(focus.x, focus.z);
    if (STATE === 'play' && !PL.indoor) {
      const r = updatePolice(dt, T, P_INFO);
      if (r === 'busted') goDown('BUSTED', 'The police caught you');
    }
    updateWeapons(dt);
    updateMission(dt, T);
    CRW_trail();
    DUO_update(dt);
    STY_update(dt);
    BIZ_update();
    updateTaxi(dt, T);
    updatePara(dt, T);
    updateFDJ(dt, T);
    BUSJ_update(dt);
    updateVIG(dt, T);
    updateCAB(dt);
    MET_update(dt);
    CW_update(dt);
    BRD_update(dt);
    BUS_update(dt);
    DOG_update(dt);
    STRAY_update(dt);
    AL_update(dt);
    DOL_update(dt);
    GRS_update(dt);
    TREE_update(dt);
    VEND_update(dt);
    BCH_update(dt);
    updateShells(dt, T);
    updateFX(dt);
    updatePAPI();
    updateBoom(dt);
    if ((tlTick -= dt) <= 0) {
      tlTick = 0.5;
      updateTrafficLights(T);
    }
    if (BEACH.wheel) BEACH.wheel.spin(dt);
    // autosave every minute when it is safe
    autoSave -= rdt;
    if (autoSave <= 0 && STATE === 'play' && !MS.cur && !WANTED.level) {
      autoSave = 60;
      S.pos = savePos();
      writeSave();
    }
  }
  // what can you do right here?
  if (STATE === 'play' && !paused) {
    const acts = MAIN_acts;
    acts.length = 0;
    placeActions(acts);
    missionActions(acts, dt, T);
    DUO_actions(acts);
    if (PL.state === 'foot' && !PL.indoor && !PL.para && !MET.ride) {
      const v = nearestVehicle(3.2);
      if (v)
        acts.push({
          label: (v.driver === 'ai' ? 'Take the ' : `Get ${MS_inOn(v)} the `) + v.def.name, // on a bike or boat
          key: 'enter',
          pri: 1,
          run: MAIN_noop,
        });
    }
    if (PL.veh && (PL.veh.kind === 'plane' || PL.veh.kind === 'heli') && SET.help && !PL.veh.helped) {
      PL.veh.helped = true;
      toast(
        PL.veh.kind === 'plane'
          ? MOBILE
            ? 'Plane: THR+ to speed up, stick to steer, pull down to lift off.'
            : 'Plane: Shift = throttle, S = pull up, A/D = roll, Q/E = rudder.'
          : MOBILE
            ? 'Helicopter: UP to rise, stick to fly and turn.'
            : 'Helicopter: Shift/Space = up, Z = down, W/S = fly, A/D = turn.',
        6000,
      );
    }
    // the most important one you can see (the first of equals); nothing while someone is talking to you: E
    // skips their lines (the actions are still gathered, as gathering them also runs the room you are in)
    let best = null;
    if (!MS_busy()) for (const a of acts) if (!a.hidden && (!best || a.pri > best.pri)) best = a;
    setPrompt(best);
    if (best && IN.pressed.act && best.key !== 'enter') best.run();
  } else setPrompt(null);
  // camera
  if (SHOP.open && SHOP.camera) {
    // glide to a new framing (body to face for hats and glasses, a new car on the turntable); cut on opening
    const c = SHOP.camera,
      a = SHOP.camAt || (SHOP.camAt = { ...c }),
      k = 1 - Math.exp(-rdt * 6);
    for (const n of ['x', 'y', 'z', 'lx', 'ly', 'lz']) a[n] += (c[n] - a[n]) * k;
    camera.position.set(a.x, a.y, a.z);
    camera.lookAt(a.lx, a.ly, a.lz);
    if (SHOP.spin) SHOP.spin.rotation.y += rdt * 0.5;
  } else if (DUO.sw && !paused) DUO_cam(rdt);
  else if (STATE === 'play' || STATE === 'dead') updateCamera(rdt);
  const q = playerXYZ();
  MAIN_envAt.x = q.x;
  MAIN_envAt.y = q.y;
  MAIN_envAt.z = q.z;
  MAIN_envAt.indoor = !!PL.indoor;
  updateEnv(rdt, S.time, MAIN_envAt);
  if ((envTick -= rdt) <= 0) {
    envTick = 2;
    refreshEnv(false);
  }
  updateHUD(rdt);
  hudTick(rdt);
  if (!paused) drawMinimap(rdt);
  // sound
  UI_audioState(rdt, q, paused);
  updateAudio(rdt, UI_AUD);
}
/* everything the sound engine needs to know this frame (reused object, no garbage) */
const UI_AUD = {
  veh: null,
  speed: 0,
  falling: false,
  shoreDist: 999,
  sirenDist: 999,
  sirenVr: 0,
  indoor: false,
  paused: false,
  inAir: false,
  cityF: 1,
  passer: null,
  passerDist: 999,
  passerVr: 0,
};
const UI_CITYF = {
  downtown: 1,
  midtown: 0.9,
  industrial: 0.7,
  suburb: 0.45,
  airport: 0.4,
  beach: 0.35,
  park: 0.3,
};
// speed at which a source closes in on the listener (positive = approaching), for the doppler shift
function UI_closing(src, sv, lx, lz, lvx, lvz) {
  const dx = lx - src.x,
    dz = lz - src.z,
    d = Math.hypot(dx, dz) || 1;
  return ((sv.x - lvx) * dx + (sv.z - lvz) * dz) / d;
}
function UI_audioState(dt, q, paused) {
  const A = UI_AUD,
    v = PL.veh;
  const lvx = v ? v.vel.x : PL.vx,
    lvz = v ? v.vel.z : PL.vz;
  A.veh = v;
  A.speed = v ? v.speed : 0;
  A.falling = PL.state === 'foot' && !PL.ground && PL.vy < -10;
  A.indoor = !!PL.indoor;
  A.paused = !!paused || STATE === 'dead';
  A.inAir = !!(v && (v.kind === 'plane' || v.kind === 'heli') && !v.ground);
  // nearest police car (or boat) with its doppler
  let sd = 999,
    cop = null;
  for (const L of [WANTED.cops, WANTED.boats])
    for (const c of L) {
      const d = Math.hypot(c.pos.x - q.x, c.pos.z - q.z);
      if (d < sd) {
        sd = d;
        cop = c;
      }
    }
  for (const c of [
    AMB.v && AMB.ph === 'go' ? AMB.v : null,
    FTK.v && FTK.ph === 'go' ? FTK.v : null,
    PARA.on ? PARA.car : null,
    FDJ.on ? FDJ.car : null,
  ]) {
    const d = c ? Math.hypot(c.pos.x - q.x, c.pos.z - q.z) : 1e9;
    if (d < sd) {
      sd = d;
      cop = c;
    }
  }
  A.sirenDist = sd;
  A.sirenVr = cop ? UI_closing(cop.pos, cop.vel, q.x, q.z, lvx, lvz) : 0;
  // nearest moving car that is not yours
  let pd = 45,
    pv = null;
  if (!PL.indoor)
    for (const o of VEHICLES) {
      if (o === v || o.dead || o.speed < 2 || (o.kind !== 'car' && o.kind !== 'bike')) continue;
      const d = Math.hypot(o.pos.x - q.x, o.pos.z - q.z);
      if (d < pd) {
        pd = d;
        pv = o;
      }
    }
  A.passer = pv;
  A.passerDist = pd;
  A.passerVr = pv ? UI_closing(pv.pos, pv.vel, q.x, q.z, lvx, lvz) : 0;
  // how busy the streets around you are
  let cf = 0;
  if (inCity(q.x, q.z)) cf = UI_CITYF[zoneAt(q.x, q.z)] || 0.6;
  A.cityF = damp(A.cityF, cf, 0.5, dt);
  // distance to the water's edge (zero out on the water), plus height: the sea fades as you climb
  const isl = Math.hypot(q.x - ISLAND.x, q.z - ISLAND.z);
  let shore;
  if (q.x > LAND.x0 && q.x < LAND.x1 && q.z > LAND.z0 && q.z < LAND.z1)
    shore = Math.min(q.x - LAND.x0, LAND.x1 - q.x, q.z - LAND.z0, LAND.z1 - q.z);
  else if (q.x > FORT.x0 && q.x < FORT.x1 && q.z > FORT.z0 && q.z < FORT.z1)
    shore = Math.min(q.x - FORT.x0, FORT.x1 - q.x, q.z - FORT.z0);
  else if (isl < ISLAND.r) shore = ISLAND.r - isl;
  else shore = 0;
  A.shoreDist = PL.indoor ? 999 : shore + Math.max(0, (q.y || 0) - 4) * 1.5;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && STATE === 'play') {
    S.pos = savePos();
    writeSave();
    if (!PHONE.open && !SHOP.open && !BM.open) openPhone();
    if (AC) AC.suspend();
  } else if (AC) AC.resume();
});
addEventListener('pagehide', () => {
  if (STATE === 'play') {
    S.pos = savePos();
    writeSave();
  }
});

// let the loading screen paint before the heavy city build
requestAnimationFrame(() =>
  setTimeout(() => {
    try {
      boot();
    } catch (e) {
      $('loadmsg').textContent = 'Palmora could not start. Please reload the page.';
      $('loading').querySelector('.bar').hidden = true;
      throw e;
    }
  }, 30),
);
