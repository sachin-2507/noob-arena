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
  $('loading').hidden = true;
  showTitle();
  requestAnimationFrame(frame);
}

/* ---------------- title ---------------- */
function showTitle() {
  STATE = 'title';
  blockInput(true);
  $('title').hidden = false;
  $('hud').hidden = true;
  setTouchMode('none');
  $('btnContinue').hidden = !hasSave();
  PL.P.root.visible = false;
}
$('btnContinue').addEventListener('click', () => {
  initAudio();
  if (!loadGame()) return toast('Could not read the saved game.');
  startPlay(false);
});
$('btnNew').addEventListener('click', () => {
  initAudio();
  if (hasSave() && !confirm('Start a new game? Your saved game will be replaced.')) return;
  S = newSave();
  openCreator();
});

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
function renderCreator() {
  const L = CR.look;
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
    <label class="row">Name <input id="crName" maxlength="14" value="${esc(S.name === 'You' ? '' : S.name)}" placeholder="Your name" autocomplete="off"></label>
    <div class="row"><span>Body</span><button class="chip${L.body === 'm' ? ' on' : ''}" data-body="m">Build A</button><button class="chip${L.body === 'f' ? ' on' : ''}" data-body="f">Build B</button></div>
    <div class="row"><span>Skin</span>${sw(SKINS, 'skin', L.skin)}</div>
    <div class="row wrap"><span>Hair</span>${opts('hair', L.hair)}</div>
    <div class="row"><span>Hair colour</span>${sw(HAIR_COLS, 'hairCol', L.hairCol)}</div>
    <div class="row"><span>Eyes</span>${sw(EYE_COLS, 'eyeCol', L.eyeCol === undefined ? EYE_COLS[0] : L.eyeCol)}</div>
    <div class="row wrap"><span>Beard</span>${opts('beard', L.beard)}</div>
    <div class="row wrap"><span>Top</span>${opts('top', L.top, ['tee', 'tank', 'polo', 'hawaii', 'hoodie', 'dress'])}</div>
    <div class="row"><span></span>${sw(CLOTH_COLS, 'topCol', L.topCol)}</div>
    <div class="row wrap"><span>Bottom</span>${opts('bottom', L.bottom, ['jeans', 'shorts', 'cargo', 'skirt', 'swim'])}</div>
    <div class="row"><span></span>${sw(CLOTH_COLS, 'botCol', L.botCol)}</div>
    <div class="row wrap"><span>Shoes</span>${opts('shoes', L.shoes, ['sneakers', 'sandals', 'boots'])}</div>
    <p class="sub">You can buy many more clothes, haircuts and jewellery in the city.</p>`;
  const B = $('crBody');
  const upd = () => {
    setLook(PL.P, CR.look);
    renderCreator();
    sfx('click');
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
}
$('crRandom').addEventListener('click', () => {
  CR.look = randomLook();
  setLook(PL.P, CR.look);
  renderCreator();
});
$('crStart').addEventListener('click', () => {
  S.look = Object.assign({}, CR.look);
  for (const cat of ['top', 'bottom', 'shoes']) S.wardrobe.push(cat + ':' + S.look[cat]);
  $('creator').hidden = true;
  startPlay(true);
});

/* ---------------- playing ---------------- */
function startPlay(fresh) {
  STATE = 'play';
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
  placePlayer(sp.x, sp.z, sp.h || 0);
  CAM.yaw = sp.h || 0;
  if (S.health <= 0) S.health = 100;
  WEATHER.next = 4;
  blockInput(false);
  setTouchMode('foot');
  refreshGivers();
  refreshEnv(true);
  if (fresh) {
    bigMessage('PALMORA', `Welcome, ${S.name === 'You' ? 'stranger' : S.name}.`, 3500);
    setTimeout(() => {
      const m = storyMission();
      if (m) {
        const p = m.at();
        WAYPOINT = { x: p.x, z: p.z };
      }
      subtitle(
        'Rico',
        'Hey cousin, it is Rico! Meet me at Beach Burger. Follow the purple line on your map.',
        7,
      );
    }, 2500);
    setTimeout(
      () =>
        toast(
          MOBILE
            ? 'Left side: move. Right side: look. Buttons on the right do the rest.'
            : 'WASD to move, mouse to look (click the game first). F gets in cars. P opens your phone.',
          7000,
        ),
      6000,
    );
    writeSave();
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
  if (level > 0 && why) toast('🚨 ' + why, 2200);
  if (level === 0 && STATE === 'play') toast('You lost the cops.', 2200);
}
function onDeath(why) {
  if (STATE !== 'play') return;
  goDown('KNOCKED OUT', why || '');
}
function goDown(kind, why) {
  STATE = 'dead';
  deadKind = kind;
  deadT = 0;
  if (MS.cur) failMission(kind === 'BUSTED' ? 'You got busted' : 'You were knocked out');
  if (TAXI.on) stopTaxi();
  if (PL.veh) exitVehicle(false);
  PL.knock = 99;
  const el = $('dead');
  el.querySelector('h2').textContent = kind;
  el.querySelector('p').textContent = why;
  el.hidden = false;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  sfx(kind === 'BUSTED' ? 'busted' : 'fail');
}
function respawn() {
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
  STATE = 'play';
  toast(busted ? `Bail paid: ${money(fee)}.` : `Hospital bill: ${money(fee)}.`, 4000);
}

/* ---------------- keys for the menus ---------------- */
function onKeyUI(e) {
  if (STATE !== 'play') return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (SHOP.open) return closeShop(false);
    if (BM.open) return closeMap();
    if (PHONE.open) return closePhone();
  }
  if ((e.code === 'KeyM' || e.code === 'Tab') && BM.open) return closeMap();
}
$('tPhone').addEventListener('click', () => STATE === 'play' && !SHOP.open && openPhone());
$('tMap').addEventListener('click', () => STATE === 'play' && !SHOP.open && openMap());
$('phoneClose').addEventListener('click', closePhone);

/* ---------------- the loop ---------------- */
let last = performance.now();
const P_INFO = { x: 0, y: 0, z: 0, vx: 0, vz: 0, onFoot: true, inBoat: false, inAir: false, speed: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, (now - last) / 1000);
  last = now;
  pollInput(rdt);
  if (STATE === 'play' || STATE === 'dead') playTick(rdt);
  else menuTick(rdt);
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
    camera.position.set(PL.x + (innerWidth > innerHeight ? -1.1 : 0), PL.y + 1.4, PL.z - 3.4);
    camera.lookAt(PL.x + (innerWidth > innerHeight ? -1.1 : 0), PL.y + 1.0, PL.z);
    PL.P.root.rotation.y = Math.PI + Math.sin(T * 0.6) * 0.5;
    animPerson(PL.P, dt, 'idle', 0);
    updateEnv(dt, 10.5, { x: PL.x, y: PL.y, z: PL.z });
  }
  if ((envTick -= dt) <= 0) {
    envTick = 3;
    refreshEnv(true);
  }
  updateFX(dt);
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
      animPerson(PL.P, dt, 'lie', 0);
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
      if (d2(veh.pos.x, veh.pos.z, focus.x, focus.z) > 450 * 450 && veh !== PL.veh) continue;
      for (let k = 0; k < steps; k++) updateVehicle(veh, sdt, T);
      vehiclePeds(veh);
    }
    vehicleContacts();
    updatePeds(
      dt,
      focus.x,
      focus.z,
      VEHICLES.filter((x) => x.speed > 4 && d2(x.pos.x, x.pos.z, focus.x, focus.z) < 150 * 150),
    );
    updateParked(focus.x, focus.z);
    if (STATE === 'play' && !PL.indoor) {
      const r = updatePolice(dt, T, P_INFO);
      if (r === 'busted') goDown('BUSTED', 'The police caught you');
    }
    updateMission(dt, T);
    updateTaxi(dt, T);
    updateShells(dt, T);
    updateFX(dt);
    updateBoom(dt);
    if ((tlTick -= dt) <= 0) {
      tlTick = 0.5;
      updateTrafficLights(T);
    }
    if (BEACH.wheel) {
      BEACH.wheel.wheel.rotation.x += dt * 0.06;
      for (const c of BEACH.wheel.cabins) c.rotation.x = -BEACH.wheel.wheel.rotation.x;
    }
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
    const acts = [];
    placeActions(acts);
    missionActions(acts, dt, T);
    if (PL.state === 'foot' && !PL.indoor && !PL.para) {
      const v = nearestVehicle(3.2);
      if (v)
        acts.push({
          label: (v.driver === 'ai' ? 'Take the ' : 'Get in the ') + v.def.name,
          key: 'enter',
          pri: 1,
          run: () => {},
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
    const vis = acts.filter((a) => !a.hidden).sort((a, b) => b.pri - a.pri);
    const best = vis[0] || null;
    setPrompt(best);
    if (best && IN.pressed.act && best.key !== 'enter') best.run();
  } else setPrompt(null);
  // camera
  if (SHOP.open && SHOP.camera) {
    const c = SHOP.camera;
    camera.position.set(c.x, c.y, c.z);
    camera.lookAt(c.lx, c.ly, c.lz);
    if (SHOP.spin) SHOP.spin.rotation.y += rdt * 0.5;
  } else if (STATE === 'play' || STATE === 'dead') updateCamera(rdt);
  const q = playerXYZ();
  updateEnv(rdt, S.time, { x: q.x, y: q.y, z: q.z, indoor: !!PL.indoor });
  if ((envTick -= rdt) <= 0) {
    envTick = 2;
    refreshEnv(false);
  }
  updateHUD(rdt);
  hudTick(rdt);
  if (!paused) drawMinimap(rdt);
  // sound
  let sirenDist = 999;
  for (const c of WANTED.cops) sirenDist = Math.min(sirenDist, Math.hypot(c.pos.x - q.x, c.pos.z - q.z));
  const shore = Math.min(
    Math.abs(q.x - LAND.x1),
    Math.abs(q.z - LAND.z1),
    Math.abs(q.x - LAND.x0),
    Math.abs(q.z - LAND.z0),
  );
  updateAudio(rdt, {
    veh: PL.veh,
    speed: PL.veh ? PL.veh.speed : 0,
    falling: PL.state === 'foot' && !PL.ground && PL.vy < -10,
    shoreDist: PL.indoor ? 999 : shore,
    sirenDist,
    indoor: !!PL.indoor,
  });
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
requestAnimationFrame(() => setTimeout(boot, 30));
