/* Palmora HUD: minimap with GPS route, the full city map, money, wanted stars, clock, speedometer,
   objectives, prompts, subtitles, big messages, and the phone (garage, missions, stats, settings). */
'use strict';

/* ---------------- map image, drawn once ---------------- */
const MAPB = { x0: -880, z0: -1120, size: 2240, px: 1400 };
const MAP_IMG = document.createElement('canvas');
const BLIP_ICON = {
  clothes: '👕',
  barber: '✂️',
  mart: '🛒',
  diner: '🍔',
  pizza: '🍕',
  jewel: '💎',
  cars: '🚗',
  boats: '⛵',
  planes: '✈️',
  spray: '🎨',
  hospital: '🏥',
  police: '🚓',
  home: '🏠',
  bank: '🏦',
  rico: '🔧',
};
function drawMapImage() {
  MAP_IMG.width = MAP_IMG.height = MAPB.px;
  const g = MAP_IMG.getContext('2d'),
    k = MAPB.px / MAPB.size;
  const X = (x) => (x - MAPB.x0) * k,
    Z = (z) => (z - MAPB.z0) * k;
  g.fillStyle = '#1c6a86';
  g.fillRect(0, 0, MAPB.px, MAPB.px);
  g.fillStyle = '#e3d3a6';
  g.fillRect(X(LAND.x0), Z(LAND.z0), (LAND.x1 - LAND.x0) * k, (LAND.z1 - LAND.z0) * k);
  g.fillStyle = '#a9c58c';
  g.fillRect(X(LAND.x0), Z(LAND.z0), (CITY.x1 - LAND.x0) * k, (CITY.z1 - LAND.z0) * k);
  g.beginPath();
  g.arc(X(ISLAND.x), Z(ISLAND.z), ISLAND.r * k, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e3d3a6';
  g.beginPath();
  g.arc(X(ISLAND.x), Z(ISLAND.z), ISLAND.r * k, 0, Math.PI * 2);
  g.lineWidth = 6;
  g.strokeStyle = '#e3d3a6';
  g.stroke();
  g.fillStyle = '#3f4448';
  g.fillRect(X(CITY.x0), Z(CITY.z0), (CITY.x1 - CITY.x0) * k, (CITY.z1 - CITY.z0) * k);
  const ZC = {
    downtown: '#9fa4ab',
    midtown: '#c7c2b8',
    suburb: '#b6cf98',
    park: '#86ba63',
    beach: '#ddd0b0',
    industrial: '#aaa49a',
    airport: '#a8c08e',
  };
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ - 1; j++) {
      const z = zone(i, j),
        r = blockRect(i, j);
      g.fillStyle = ZC[z];
      let x1 = r.x1,
        z1 = r.z1;
      if (MERGED[z] && zone(i + 1, j) === z) x1 = RX[i + 1] + HW;
      if (MERGED[z] && zone(i, j + 1) === z) z1 = RZ[j + 1] + HW;
      g.fillRect(X(r.x0), Z(r.z0), (x1 - r.x0) * k + 0.5, (z1 - r.z0) * k + 0.5);
    }
  // buildings as darker footprints
  g.fillStyle = 'rgba(40,40,50,0.22)';
  for (const c of COLS)
    if (!c.r && c.y1 > 5 && c.x0 > MAPB.x0 && c.x1 - c.x0 > 4)
      g.fillRect(X(c.x0), Z(c.z0), (c.x1 - c.x0) * k, (c.z1 - c.z0) * k);
  if (AIRPORT.rwy) {
    const r = AIRPORT.rwy;
    g.fillStyle = '#4a4f55';
    g.fillRect(X(r.x0), Z(r.z - r.w / 2), (r.x1 - r.x0) * k, r.w * k);
  }
  g.fillStyle = '#7a5a3a';
  for (const p of PIERS) g.fillRect(X(p.x0), Z(p.z0), (p.x1 - p.x0) * k + 1, (p.z1 - p.z0) * k + 1);
  g.font = `700 ${Math.round(MAPB.px / 70)}px system-ui`;
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.textAlign = 'center';
  g.fillText('DOWNTOWN', X(0), Z(-420));
  g.fillText('PALM HEIGHTS', X(-560), Z(-200));
  g.fillText('OCEAN BEACH', X(690), Z(-500));
  g.fillText('AIRPORT', X(-490), Z(700));
  g.fillText('PORTSIDE', X(360), Z(780));
  g.fillText('SANDBAR ISLAND', X(ISLAND.x), Z(ISLAND.z - ISLAND.r - 12));
}
const mm = $('mm'),
  mmg = mm.getContext('2d');
let gpsPath = null,
  gpsT = 0;
function worldToMap(x, z, cx, cy, px, pz, s, rot) {
  const dx = (x - px) * s,
    dz = (z - pz) * s;
  const c = Math.cos(rot),
    sn = Math.sin(rot);
  return [cx + dx * c - dz * sn, cy + dx * sn + dz * c];
}
function drawMinimap(dt) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size = mm.clientWidth;
  if (size < 20) return; // hidden
  if (mm.width !== Math.round(size * dpr)) mm.width = mm.height = Math.round(size * dpr);
  const W = mm.width,
    R = W / 2;
  const q = me(),
    v = PL.veh;
  const view = v ? clamp(110 + v.speed * 3, 110, 380) : 90;
  const s = R / view;
  const rot = -Math.PI / 2 - Math.atan2(Math.cos(CAM.yaw), Math.sin(CAM.yaw));
  const g = mmg;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, W);
  g.save();
  g.beginPath();
  g.arc(R, R, R - 2 * dpr, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#1c6a86';
  g.fillRect(0, 0, W, W);
  g.translate(R, R);
  g.rotate(rot);
  g.scale(s, s);
  g.translate(-q.x, -q.z);
  g.drawImage(MAP_IMG, MAPB.x0, MAPB.z0, MAPB.size, MAPB.size);
  // gps route
  if (WAYPOINT) {
    gpsT -= dt;
    if (gpsT <= 0) {
      gpsT = 1.2;
      gpsPath = PL.indoor ? null : roadPath(q.x, q.z, WAYPOINT.x, WAYPOINT.z);
    }
    g.strokeStyle = '#b44dff';
    g.lineWidth = 7 / s;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(q.x, q.z);
    if (gpsPath && !(v && (v.kind === 'plane' || v.kind === 'heli' || v.kind === 'boat')))
      for (const p of gpsPath) g.lineTo(p.x, p.z);
    g.lineTo(WAYPOINT.x, WAYPOINT.z);
    g.stroke();
  }
  g.restore();
  // blips (drawn unrotated so icons stay upright)
  const blip = (x, z, draw, keepEdge) => {
    let [bx, by] = worldToMap(x, z, R, R, q.x, q.z, s, rot);
    const dx = bx - R,
      dy = by - R,
      d = Math.hypot(dx, dy),
      max = R - 10 * dpr;
    if (d > max) {
      if (!keepEdge) return;
      bx = R + (dx / d) * max;
      by = R + (dy / d) * max;
    }
    draw(bx, by);
  };
  g.font = `${13 * dpr}px system-ui`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const p of PLACES)
    if (p.door && BLIP_ICON[p.type]) blip(p.door.x, p.door.z, (x, y) => g.fillText(BLIP_ICON[p.type], x, y));
  for (const gm of giverMarks)
    blip(
      gm.p.x,
      gm.p.z,
      (x, y) => dot(g, x, y, 6 * dpr, gm.story ? '#ffd23f' : '#37b6ff', gm.story ? '★' : '•'),
      gm.story,
    );
  for (const o of VEHICLES) {
    if (o.def.police && !o.dead)
      blip(o.pos.x, o.pos.z, (x, y) =>
        dot(g, x, y, 4 * dpr, Math.floor(performance.now() / 250) % 2 ? '#ff3b3b' : '#3b6bff'),
      );
    else if (o.owned && o !== v) blip(o.pos.x, o.pos.z, (x, y) => dot(g, x, y, 4 * dpr, '#4be08a'));
  }
  if (TAXI.on && TAXI.mark)
    blip(TAXI.mark.position.x, TAXI.mark.position.z, (x, y) => dot(g, x, y, 6 * dpr, '#37b6ff'), true);
  if (WAYPOINT) blip(WAYPOINT.x, WAYPOINT.z, (x, y) => dot(g, x, y, 6 * dpr, '#b44dff', '◆'), true);
  // player arrow: heading relative to the map rotation
  const h = (v ? v.h : PL.h) - CAM.yaw;
  g.save();
  g.translate(R, R);
  g.rotate(-h);
  g.fillStyle = '#fff';
  g.strokeStyle = '#000';
  g.lineWidth = 1.5 * dpr;
  g.beginPath();
  g.moveTo(0, -9 * dpr);
  g.lineTo(6 * dpr, 7 * dpr);
  g.lineTo(0, 3 * dpr);
  g.lineTo(-6 * dpr, 7 * dpr);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  // north marker
  const [nx, ny] = (() => {
    const a = rot - Math.PI / 2;
    return [R + Math.cos(a) * (R - 9 * dpr), R + Math.sin(a) * (R - 9 * dpr)];
  })();
  g.fillStyle = '#fff';
  g.font = `900 ${11 * dpr}px system-ui`;
  g.fillText('N', nx, ny);
}
function dot(g, x, y, r, c, ch) {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 1.5;
  g.stroke();
  if (ch) {
    g.fillStyle = '#000';
    g.font = `900 ${r * 1.4}px system-ui`;
    g.fillText(ch, x, y + 0.5);
  }
}

/* ---------------- big map ---------------- */
const BM = { open: false, cx: 0, cz: 0, zoom: 1, drag: null };
function openMap() {
  BM.open = true;
  const q = me();
  BM.cx = q.x;
  BM.cz = q.z;
  BM.zoom = 0.7;
  $('bigmap').hidden = false;
  blockInput(true);
  drawBigMap();
}
function closeMap() {
  BM.open = false;
  $('bigmap').hidden = true;
  blockInput(false);
}
function drawBigMap() {
  const c = $('bmc'),
    dpr = Math.min(2, devicePixelRatio || 1);
  c.width = c.clientWidth * dpr;
  c.height = c.clientHeight * dpr;
  const g = c.getContext('2d'),
    W = c.width,
    H = c.height;
  const s = (Math.min(W, H) / 900) * BM.zoom;
  g.fillStyle = '#1c6a86';
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(s, s);
  g.translate(-BM.cx, -BM.cz);
  g.drawImage(MAP_IMG, MAPB.x0, MAPB.z0, MAPB.size, MAPB.size);
  if (WAYPOINT && gpsPath) {
    g.strokeStyle = '#b44dff';
    g.lineWidth = 6 / s;
    g.beginPath();
    const q = me();
    g.moveTo(q.x, q.z);
    for (const p of gpsPath) g.lineTo(p.x, p.z);
    g.lineTo(WAYPOINT.x, WAYPOINT.z);
    g.stroke();
  }
  g.restore();
  const P = (x, z) => [W / 2 + (x - BM.cx) * s, H / 2 + (z - BM.cz) * s];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${18 * dpr}px system-ui`;
  for (const p of PLACES)
    if (p.door && BLIP_ICON[p.type]) g.fillText(BLIP_ICON[p.type], ...P(p.door.x, p.door.z));
  for (const gm of giverMarks)
    dot(g, ...P(gm.p.x, gm.p.z), 8 * dpr, gm.story ? '#ffd23f' : '#37b6ff', gm.story ? '★' : '•');
  for (const o of VEHICLES) if (o.owned) dot(g, ...P(o.pos.x, o.pos.z), 5 * dpr, '#4be08a');
  if (WAYPOINT) dot(g, ...P(WAYPOINT.x, WAYPOINT.z), 8 * dpr, '#b44dff', '◆');
  const q = me();
  const [px, py] = P(q.x, q.z);
  g.save();
  g.translate(px, py);
  g.rotate(-(PL.veh ? PL.veh.h : PL.h) + Math.PI);
  g.fillStyle = '#fff';
  g.strokeStyle = '#000';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -12 * dpr);
  g.lineTo(8 * dpr, 9 * dpr);
  g.lineTo(0, 4 * dpr);
  g.lineTo(-8 * dpr, 9 * dpr);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  BM.s = s;
  BM.W = W;
  BM.H = H;
  BM.dpr = dpr;
}
(() => {
  const c = $('bmc');
  let moved = 0,
    pinch = null;
  const down = (x, y) => {
    BM.drag = { x, y, cx: BM.cx, cz: BM.cz };
    moved = 0;
  };
  const move = (x, y) => {
    if (!BM.drag) return;
    const dx = x - BM.drag.x,
      dy = y - BM.drag.y;
    moved = Math.max(moved, Math.hypot(dx, dy));
    BM.cx = BM.drag.cx - (dx * BM.dpr) / BM.s;
    BM.cz = BM.drag.cz - (dy * BM.dpr) / BM.s;
    drawBigMap();
  };
  const up = (x, y) => {
    if (BM.drag && moved < 6) {
      const r = c.getBoundingClientRect();
      const wx = BM.cx + ((x - r.left) * BM.dpr - BM.W / 2) / BM.s,
        wz = BM.cz + ((y - r.top) * BM.dpr - BM.H / 2) / BM.s;
      if (WAYPOINT && Math.hypot(WAYPOINT.x - wx, WAYPOINT.z - wz) < 30 / BM.zoom) {
        WAYPOINT = null;
        toast('Waypoint cleared');
      } else {
        WAYPOINT = { x: wx, z: wz };
        gpsT = 0;
        toast('Waypoint set. Follow the purple line.');
      }
      sfx('click');
      setTimeout(drawBigMap, 50);
    }
    BM.drag = null;
  };
  c.addEventListener('mousedown', (e) => down(e.clientX, e.clientY));
  addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
  addEventListener('mouseup', (e) => up(e.clientX, e.clientY));
  c.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        pinch = {
          d: Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY,
          ),
          z: BM.zoom,
        };
        BM.drag = null;
      } else down(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true },
  );
  c.addEventListener(
    'touchmove',
    (e) => {
      if (pinch && e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        BM.zoom = clamp((pinch.z * d) / pinch.d, 0.5, 6);
        drawBigMap();
      } else move(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true },
  );
  c.addEventListener('touchend', (e) => {
    if (pinch) {
      if (e.touches.length < 2) pinch = null;
      return;
    }
    const t = e.changedTouches[0];
    up(t.clientX, t.clientY);
  });
  c.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      BM.zoom = clamp(BM.zoom * (e.deltaY > 0 ? 0.85 : 1.18), 0.5, 6);
      drawBigMap();
    },
    { passive: false },
  );
  $('bmZin').addEventListener('click', () => ((BM.zoom = clamp(BM.zoom * 1.4, 0.5, 6)), drawBigMap()));
  $('bmZout').addEventListener('click', () => ((BM.zoom = clamp(BM.zoom / 1.4, 0.5, 6)), drawBigMap()));
  $('bmClose').addEventListener('click', closeMap);
  $('bmMe').addEventListener('click', () => {
    const q = me();
    BM.cx = q.x;
    BM.cz = q.z;
    drawBigMap();
  });
})();

/* ---------------- HUD values ---------------- */
let shownMoney = -1,
  shownStars = -1;
function onMoney(n, why) {
  const el = document.createElement('div');
  el.className = 'moneyPop ' + (n >= 0 ? 'plus' : 'minus');
  el.textContent = (n >= 0 ? '+' : '−') + money(Math.abs(n)).slice(1).replace(/^/, '$');
  $('moneyPops').appendChild(el);
  setTimeout(() => el.remove(), 2200);
  void why;
}
function updateHUD(dt) {
  if (shownMoney !== Math.round(S.money)) {
    shownMoney = Math.round(S.money);
    $('money').textContent = money(shownMoney);
  }
  if (shownStars !== WANTED.level || WANTED.level) {
    shownStars = WANTED.level;
    const blink = WANTED.level && !WANTED.seen && Math.floor(performance.now() / 300) % 2;
    $('wanted').innerHTML = WANTED.level
      ? '★'
          .repeat(WANTED.level)
          .split('')
          .map((s) => `<b class="${blink ? 'dim' : ''}">${s}</b>`)
          .join('') +
        '<i>' +
        '★'.repeat(5 - WANTED.level) +
        '</i>'
      : '';
  }
  const h = Math.floor(S.time) % 24,
    m = Math.floor((S.time % 1) * 60);
  $('clock').textContent =
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${WEATHER.kind === 'rain' ? '🌧' : WEATHER.kind === 'cloudy' ? '⛅' : NIGHTF > 0.5 ? '🌙' : '☀️'}`;
  $('hpfill').style.width = S.health + '%';
  $('hpfill').className = S.health < 30 ? 'low' : '';
  const v = PL.veh;
  const sp = $('speedo');
  if (v) {
    sp.hidden = false;
    const kmh = Math.round(Math.abs(v.kind === 'plane' ? v.spd : v.spd || v.speed) * 3.6);
    let extra = '';
    if (v.kind === 'plane')
      extra = `<small>ALT ${Math.round(v.pos.y)} m · THR ${Math.round(v.thr * 100)}%</small>`;
    else if (v.kind === 'heli')
      extra = `<small>ALT ${Math.round(v.pos.y - Math.max(0, groundAt(v.pos.x, v.pos.z)))} m</small>`;
    sp.innerHTML = `<b>${kmh}</b><span>km/h</span>${extra}<div class="dmg"><i style="width:${Math.max(0, v.health)}%"></i></div>`;
  } else sp.hidden = true;
  $('stam').style.width = PL.stamina * 100 + '%';
  $('stamWrap').style.opacity = PL.stamina < 0.98 && !PL.veh ? 1 : 0;
}
function setObjective(t) {
  const el = $('obj');
  el.textContent = t || '';
  el.hidden = !t;
}
function setTimer(sec) {
  const el = $('timer');
  if (sec === null || sec === undefined) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const s = Math.max(0, Math.ceil(sec));
  el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  el.className = s <= 15 ? 'warn' : '';
}
let subT = 0;
function subtitle(who, text, sec) {
  const el = $('sub');
  if (!text) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = (who ? `<b>${esc(who)}:</b> ` : '') + esc(text);
  subT = sec || 4;
}
let bigT = null;
function bigMessage(title, sub, ms) {
  const el = $('big');
  el.innerHTML = `<h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(bigT);
  bigT = setTimeout(() => el.classList.remove('show'), ms || 3000);
}
function setPrompt(a) {
  const el = $('prompt');
  if (!a) {
    el.hidden = true;
    $('tAct').hidden = true;
    return;
  }
  const key =
    IN.mode === 'pad'
      ? a.key === 'enter'
        ? 'Ⓨ'
        : '◀▶'
      : IN.mode === 'touch'
        ? ''
        : a.key === 'enter'
          ? 'F'
          : 'E';
  el.hidden = IN.mode === 'touch';
  el.innerHTML = key ? `<kbd>${key}</kbd> ${esc(a.label)}` : esc(a.label);
  $('tAct').hidden = false;
  $('tAct').textContent = a.label.length > 22 ? a.label.split(':')[0].split('·')[0].slice(0, 22) : a.label;
}
function flashHurt() {
  const el = $('hurt');
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}
function hudTick(dt) {
  if (subT > 0) {
    subT -= dt;
    if (subT <= 0) $('sub').hidden = true;
  }
}

/* ---------------- phone ---------------- */
const PHONE = { open: false, app: 'home' };
function openPhone(app) {
  PHONE.open = true;
  PHONE.app = app || 'home';
  $('phone').hidden = false;
  blockInput(true);
  renderPhone();
}
function closePhone() {
  PHONE.open = false;
  $('phone').hidden = true;
  blockInput(false);
}
function renderPhone() {
  const el = $('phoneBody');
  const app = PHONE.app;
  let h = '';
  if (app === 'home') {
    const apps = [
      ['map', '🗺️', 'Map'],
      ['missions', '★', 'Missions'],
      ['garage', '🚗', 'Garage'],
      ['homes', '🏠', 'Property'],
      ['stats', '📊', 'Stats'],
      ['settings', '⚙️', 'Settings'],
      ['help', '❓', 'Controls'],
      ['save', '💾', 'Save'],
    ];
    h = `<div class="phoneTop"><span>${$('clock').textContent}</span><b>${money(S.money)}</b></div><div class="apps">${apps.map((a) => `<button class="app" data-app="${a[0]}"><i>${a[1]}</i><span>${a[2]}</span></button>`).join('')}</div><button class="ghost wide" data-act="resume">Back to the game</button><button class="ghost wide" data-act="quit">Quit to title</button>`;
  } else if (app === 'missions') {
    h = '<h3>Story</h3><ol class="mlist">';
    for (const m of MISSIONS)
      h += `<li class="${S.done[m.id] ? 'done' : m.order === S.story ? 'next' : 'locked'}">${S.done[m.id] ? '✓ ' : m.order === S.story ? '★ ' : ''}${m.order <= S.story ? esc(m.name) : '???'}${m.order === S.story ? ' <button data-wp="m">Show on map</button>' : ''}</li>`;
    h += '</ol><h3>Things to do</h3><ul class="mlist">';
    for (const a of SIDE)
      h += `<li class="${S.story >= a.needStory ? '' : 'locked'}">${esc(a.name)}${S.story >= a.needStory ? ` <button data-wp="${a.id}">Show</button>` : ' (unlocks later)'}</li>`;
    h += `<li>Taxi fares: get in any yellow taxi</li><li>Golden shells found: ${S.shells.length}/${SHELLS.length}</li><li>Stunt jumps done: ${S.jumps.length}/${RAMPS.length}</li></ul>`;
  } else if (app === 'garage') {
    h = '<h3>Your vehicles</h3>';
    if (!S.garage.length)
      h +=
        '<p class="sub">You do not own anything yet. Buy one at Palmora Motors, the marina or Skylark Aviation, or finish missions.</p>';
    h += '<div class="glist">';
    S.garage.forEach((g, i) => {
      const d = VDEFS[g.id];
      h += `<div class="gi"><i class="sw" style="background:#${g.color.toString(16).padStart(6, '0')}"></i><span>${esc(d.name)}<small>${d.kind === 'boat' ? 'delivered to the marina' : d.kind === 'plane' ? 'delivered to the airport runway' : d.kind === 'heli' ? 'delivered to a helipad' : 'delivered to the nearest road'}</small></span><button data-deliver="${i}">Deliver</button></div>`;
    });
    h += '</div>';
  } else if (app === 'homes') {
    h = '<h3>Property</h3><div class="glist">';
    for (const p of PLACES.filter((x) => x.type === 'home')) {
      const own = S.homes.includes(p.id);
      h += `<div class="gi"><span>${esc(p.name)}<small>${own ? (S.home === p.id ? 'Your home · you wake up here' : 'Owned') : 'For sale · ' + money(p.price) + (p.id === 'villa' ? ' (or earn it in the story)' : '')}</small></span><button data-wpx="${p.door.x}" data-wpz="${p.door.z}">Show</button></div>`;
    }
    h +=
      '</div><p class="sub">Walk up to a home’s door to buy it. Sleep in your bed to save the game and skip time.</p>';
  } else if (app === 'stats') {
    const st = S.stats;
    const km = (m) => (m / 1000).toFixed(1) + ' km';
    h = `<h3>Stats · day ${S.day}</h3><table class="stats">
      <tr><td>Story progress</td><td>${S.story}/${MISSIONS.length}</td></tr>
      <tr><td>Side jobs done</td><td>${st.jobs}</td></tr>
      <tr><td>Golden shells</td><td>${S.shells.length}/${SHELLS.length}</td></tr>
      <tr><td>Stunt jumps</td><td>${S.jumps.length}/${RAMPS.length}</td></tr>
      <tr><td>Walked</td><td>${km(st.walked)}</td></tr><tr><td>Driven</td><td>${km(st.driven)}</td></tr><tr><td>Flown</td><td>${km(st.flown)}</td></tr>
      <tr><td>Money earned</td><td>${money(st.earned)}</td></tr><tr><td>Money spent</td><td>${money(st.spent)}</td></tr>
      <tr><td>Times busted</td><td>${st.busted}</td></tr><tr><td>Times knocked out</td><td>${st.wasted}</td></tr>
      <tr><td>Vehicles owned</td><td>${S.garage.length}</td></tr><tr><td>Homes owned</td><td>${S.homes.length}</td></tr></table>`;
  } else if (app === 'settings') {
    h = `<h3>Settings</h3>
      <label class="set">Graphics <select id="sQual"><option value="low">Low (fastest)</option><option value="medium">Medium</option><option value="high">High (best looking)</option></select></label>
      <label class="set">Look sensitivity <input id="sSens" type="range" min="0.3" max="2.5" step="0.1" value="${SET.sens}"></label>
      <label class="set">Invert look up/down <input id="sInv" type="checkbox" ${SET.invert ? 'checked' : ''}></label>
      <label class="set">Volume <input id="sVol" type="range" min="0" max="1" step="0.05" value="${SET.volume}"></label>
      <label class="set">Radio station <select id="sRadio">${STATIONS.map((s, i) => `<option value="${i}">${s ? esc(s.name) : 'Off'}</option>`).join('')}</select></label>`;
  } else if (app === 'help') {
    h = `<h3>Controls</h3><table class="stats keys">
      <tr><th></th><th>Keyboard</th><th>Controller</th></tr>
      <tr><td>Move / steer</td><td>WASD</td><td>Left stick</td></tr>
      <tr><td>Look</td><td>Mouse</td><td>Right stick</td></tr>
      <tr><td>Sprint / jump</td><td>Shift / Space</td><td>X / A</td></tr>
      <tr><td>Get in or out</td><td>F</td><td>Y</td></tr>
      <tr><td>Use, shop, talk</td><td>E</td><td>D-pad left/right</td></tr>
      <tr><td>Gas / brake</td><td>W / S</td><td>RT / LT</td></tr>
      <tr><td>Handbrake / horn</td><td>Space / H</td><td>A / B</td></tr>
      <tr><td>Camera / radio</td><td>C / R</td><td>D-pad down / up</td></tr>
      <tr><td>Map / phone</td><td>M / P or Esc</td><td>Back / Start</td></tr>
      <tr><td>Plane</td><td colspan="2">W/S pitch, A/D roll, Q/E rudder, Shift throttle up, Z throttle down</td></tr>
      <tr><td>Helicopter</td><td colspan="2">W/S forward/back, A/D turn, Shift or Space up, Z down</td></tr>
      <tr><td>Parachute</td><td colspan="2">Jump out high up, then press F or Space</td></tr>
      <tr><td>Quit a mission</td><td>G</td><td></td></tr></table>`;
  }
  if (app !== 'home') h = `<button class="back" data-app="home">‹ Back</button>` + h;
  el.innerHTML = h;
  el.querySelectorAll('[data-app]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx('click');
      if (b.dataset.app === 'map') {
        closePhone();
        openMap();
        return;
      }
      if (b.dataset.app === 'save') {
        S.pos = savePos();
        toast(writeSave() ? 'Game saved.' : 'Could not save (storage is full or blocked).');
        return;
      }
      PHONE.app = b.dataset.app;
      renderPhone();
    }),
  );
  el.querySelectorAll('[data-act]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.act === 'resume') closePhone();
      else if (b.dataset.act === 'quit') {
        S.pos = savePos();
        writeSave();
        location.reload();
      }
    }),
  );
  el.querySelectorAll('[data-deliver]').forEach((b) =>
    b.addEventListener('click', () => {
      const g = S.garage[+b.dataset.deliver];
      if (PL.indoor) return toast('Step outside first.');
      const v = deliverVehicle(g, null);
      WAYPOINT = { x: v.pos.x, z: v.pos.z };
      toast(`${VDEFS[g.id].name} delivered. Follow the purple line.`);
      closePhone();
    }),
  );
  el.querySelectorAll('[data-wp]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.wp;
      const p = id === 'm' ? storyMission().at() : SIDE.find((a) => a.id === id).at();
      WAYPOINT = { x: p.x, z: p.z };
      closePhone();
      toast('Waypoint set.');
    }),
  );
  el.querySelectorAll('[data-wpx]').forEach((b) =>
    b.addEventListener('click', () => {
      WAYPOINT = { x: +b.dataset.wpx, z: +b.dataset.wpz };
      closePhone();
      toast('Waypoint set.');
    }),
  );
  if (app === 'settings') {
    $('sQual').value = SET.quality;
    $('sRadio').value = SET.radio;
    $('sQual').addEventListener('change', (e) => {
      SET.quality = e.target.value;
      saveSettings();
      applyQuality();
      refreshEnv(true);
      toast('Graphics: ' + SET.quality + (SET.quality === 'high' ? ' (reload for smoother edges)' : ''));
    });
    $('sSens').addEventListener('input', (e) => ((SET.sens = +e.target.value), saveSettings()));
    $('sInv').addEventListener('change', (e) => ((SET.invert = e.target.checked), saveSettings()));
    $('sVol').addEventListener('input', (e) => (setVolume(+e.target.value), saveSettings()));
    $('sRadio').addEventListener('change', (e) => ((SET.radio = +e.target.value), saveSettings()));
  }
}
function savePos() {
  if (PL.indoor)
    return { x: PL.indoor.place.door.x, z: PL.indoor.place.door.z, h: PL.indoor.place.face || 0 };
  const q = PL.veh ? PL.veh.pos : PL;
  if (PL.veh && (PL.veh.kind === 'boat' || PL.veh.kind === 'plane' || PL.veh.kind === 'heli')) return null;
  return { x: q.x, z: q.z, h: PL.veh ? PL.veh.h : PL.h };
}
