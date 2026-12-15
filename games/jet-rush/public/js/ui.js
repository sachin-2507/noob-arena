// Menus, garage, settings, online room, pause, results and the race HUD (all plain DOM).
import { JETS, TRACKS, THEMES, PARTS, PAINTS, MAX_LVL, upgradeCost, jetStats, ordinal } from './data.js';
import {
  save,
  persist,
  S,
  jetDef,
  ownsJet,
  jetLevels,
  jetPaint,
  buyJet,
  buyUpgrade,
  setPaint,
  buyTrack,
  resetProgress,
} from './store.js';
import { fmtTime, clamp } from './logic.js';
import { input, enableTilt, disableTilt, calibrateTilt, tiltValue, tiltSupported } from './input.js';
import { sfx, setVolumes } from './audio.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let app = null,
  current = null,
  prevScreen = 'home',
  gIndex = 0;
const SCREENS = ['home', 'tracks', 'garage', 'settings', 'online', 'pause', 'results'];

export function initUI(a) {
  app = a;
  if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
  document.querySelectorAll('[data-go]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.back();
      show(b.dataset.go);
    }),
  );
  $('bRace').onclick = () => go('tracks');
  $('bOnline').onclick = () => go('online');
  $('bGarage').onclick = () => go('garage');
  $('bSettings').onclick = () => {
    prevScreen = 'home';
    go('settings');
  };
  $('setBack').onclick = () => {
    sfx.back();
    if (prevScreen === 'pause') {
      show(null);
      $('pause').hidden = false;
      current = 'pause';
    } else show(prevScreen);
  };
  initTracks();
  initGarage();
  initSettings();
  initOnline();
  initPause();
  $('bPause').addEventListener('click', () => app.togglePause());
  refreshCoins();
}

function go(id) {
  sfx.click();
  show(id);
}

export function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  current = id;
  if (id === 'home') renderHome();
  if (id === 'tracks') renderTracks();
  if (id === 'garage') renderGarage();
  if (id === 'settings') renderSettings();
  if (id === 'online') app.online.render();
  if (app) app.view(id);
  refreshCoins();
}
export const screen = () => current;

export function refreshCoins() {
  document.querySelectorAll('.coinN').forEach((e) => (e.textContent = save.coins.toLocaleString()));
}

export function toast(text, ms = 2600) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), ms);
}

function segs(root, attr, get, set) {
  root.querySelectorAll(`[data-${attr}]`).forEach((seg) => {
    const key = seg.dataset[attr];
    seg.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        set(key, b.dataset.v);
        mark(seg, get(key));
      }),
    );
    mark(seg, get(key));
  });
}
const mark = (seg, v) =>
  seg
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
const refreshSegs = (root, attr, get) =>
  root.querySelectorAll(`[data-${attr}]`).forEach((seg) => mark(seg, get(seg.dataset[attr])));

/* ---------- home ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function renderHome() {
  const s = save.stats;
  $('homeStats').textContent = s.races
    ? `${plural(s.races, 'race')} · ${plural(s.wins, 'win')} · ${plural(s.podiums, 'podium')}`
    : 'Pick a track, hold BOOST, and fly.';
}

/* ---------- tracks ---------- */
function thumb(canvas, def) {
  const path = app.paths[def.id],
    th = THEMES[def.theme];
  const g = canvas.getContext('2d'),
    w = (canvas.width = 320),
    h = (canvas.height = 200);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, th.skyTop);
  grd.addColorStop(1, th.skyHor);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.fillStyle = th.ground[0];
  g.globalAlpha = 0.55;
  g.fillRect(0, h * 0.18, w, h);
  g.globalAlpha = 1;
  let a = 1e9,
    b = -1e9,
    c = 1e9,
    d = -1e9;
  for (let i = 0; i < path.M; i += 8) {
    a = Math.min(a, path.X[i]);
    b = Math.max(b, path.X[i]);
    c = Math.min(c, path.Z[i]);
    d = Math.max(d, path.Z[i]);
  }
  const k = Math.min((w - 40) / (b - a), (h - 40) / (d - c));
  const P = (i) => [w / 2 + (path.X[i] - (a + b) / 2) * k, h / 2 + (path.Z[i] - (c + d) / 2) * k];
  const stroke = (col, wd, test) => {
    g.strokeStyle = col;
    g.lineWidth = wd;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    let on = false;
    for (let i = 0; i <= path.M; i += 4) {
      const ok = test ? test(i % path.M) : true;
      const [x, y] = P(i % path.M);
      if (ok && on) g.lineTo(x, y);
      else if (ok) g.moveTo(x, y);
      on = ok;
    }
    g.stroke();
  };
  stroke('rgba(0,0,0,0.45)', 11);
  stroke('#f4f4f4', 6);
  stroke('#3a3d45', 6.5, (i) => path.TUN[i]);
  stroke('#ffb13d', 6, (i) => path.Y[i] > 3);
  const [sx, sy] = P(0);
  g.fillStyle = '#ff5a2a';
  g.beginPath();
  g.arc(sx, sy, 6, 0, 7);
  g.fill();
}

function initTracks() {
  const list = $('trackList');
  TRACKS.forEach((t) => {
    const b = document.createElement('button');
    b.className = 'tcard';
    b.dataset.id = t.id;
    b.innerHTML = `<canvas></canvas><div class="tInfo"><h3>${esc(t.name)}</h3><p>${esc(t.blurb)}</p><div class="tBest"></div></div><div class="lock"><i class="coin"></i><b>${t.cost.toLocaleString()}</b></div>`;
    thumb(b.querySelector('canvas'), t);
    b.onclick = () => {
      sfx.click();
      save.race.track = t.id;
      persist();
      renderTracks();
    };
    list.appendChild(b);
  });
  segs(
    $('tracks'),
    'opt',
    (k) => save.race[k],
    (k, v) => {
      save.race[k] = k === 'laps' ? +v : v;
      persist();
      renderTracks();
    },
  );
  $('bStart').onclick = () => {
    const t = TRACKS.find((x) => x.id === save.race.track);
    if (!save.tracks.includes(t.id)) {
      if (buyTrack(t.id)) {
        sfx.buy();
        toast(`${t.name} unlocked!`);
        refreshCoins();
        renderTracks();
      } else {
        sfx.nope();
        toast(`You need ${(t.cost - save.coins).toLocaleString()} more coins. Win races to earn them.`);
      }
      return;
    }
    sfx.click();
    app.startRace({ track: t.id, laps: save.race.laps, diff: save.race.diff, mode: save.race.mode });
  };
}
function renderTracks() {
  document.querySelectorAll('.tcard').forEach((c) => {
    const id = c.dataset.id,
      owned = save.tracks.includes(id);
    c.classList.toggle('sel', id === save.race.track);
    c.querySelector('.lock').hidden = owned;
    c.querySelector('.tBest').textContent = save.best[id]
      ? `Best lap ${fmtTime(save.best[id])}`
      : owned
        ? 'No lap time yet'
        : 'Locked';
  });
  refreshSegs($('tracks'), 'opt', (k) => save.race[k]);
  $('diffOpt').style.visibility = save.race.mode === 'trial' ? 'hidden' : 'visible';
  const t = TRACKS.find((x) => x.id === save.race.track);
  const owned = save.tracks.includes(t.id);
  $('bStart').textContent = owned ? 'Start' : `Unlock · ${t.cost.toLocaleString()}`;
  $('bStart').classList.toggle('locked', !owned && save.coins < t.cost);
  const sel = document.querySelector('.tcard.sel');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* ---------- garage ---------- */
function initGarage() {
  gIndex = Math.max(
    0,
    JETS.findIndex((j) => j.id === save.jet),
  );
  $('gPrev').onclick = () => {
    sfx.click();
    gIndex = (gIndex + JETS.length - 1) % JETS.length;
    renderGarage();
  };
  $('gNext').onclick = () => {
    sfx.click();
    gIndex = (gIndex + 1) % JETS.length;
    renderGarage();
  };
  $('gBuy').onclick = () => {
    const j = JETS[gIndex];
    if (ownsJet(j.id)) {
      save.jet = j.id;
      persist();
      sfx.click();
      toast(`${j.name} selected`);
    } else if (buyJet(j.id)) {
      sfx.buy();
      toast(`${j.name} is yours!`);
    } else {
      sfx.nope();
      toast(`You need ${(j.cost - save.coins).toLocaleString()} more coins.`);
    }
    refreshCoins();
    renderGarage();
  };
  const sw = $('gPaint');
  PAINTS.forEach((c) => {
    const b = document.createElement('button');
    b.style.background = c;
    b.dataset.c = c;
    b.setAttribute('aria-label', `Paint ${c}`);
    b.onclick = () => {
      const j = JETS[gIndex];
      if (!ownsJet(j.id)) {
        sfx.nope();
        toast('Buy this jet first to paint it.');
        return;
      }
      sfx.click();
      setPaint(j.id, c);
      renderGarage();
    };
    sw.appendChild(b);
  });
}
function renderGarage() {
  const j = JETS[gIndex],
    owned = ownsJet(j.id),
    lv = jetLevels(j.id);
  $('gName').textContent = j.name;
  $('gBlurb').textContent = j.blurb;
  const st = jetStats(j, lv),
    base = j.stats;
  $('gStats').innerHTML = PARTS.map(
    (p) =>
      `<span>${esc(p.stat)}</span><div class="bar"><i class="up" style="width:${(st[p.id] / 12) * 100}%"></i><i style="width:${(base[p.id] / 12) * 100}%"></i></div>`,
  ).join('');
  const b = $('gBuy');
  if (owned) {
    b.textContent = save.jet === j.id ? 'Selected' : 'Select';
    b.disabled = save.jet === j.id;
  } else {
    b.disabled = false;
    b.innerHTML = `Buy · <i class="coin" style="width:16px;height:16px;vertical-align:-2px"></i> ${j.cost.toLocaleString()}`;
  }
  b.classList.toggle('locked', !owned && save.coins < j.cost);
  const up = $('gUpg');
  up.innerHTML = '';
  PARTS.forEach((p) => {
    const l = lv[p.id] || 0,
      row = document.createElement('div');
    row.className = 'upg';
    const cost = upgradeCost(gIndex, l);
    row.innerHTML = `<div>${esc(p.name)}<small>${esc(p.stat)}</small></div><div class="pips">${Array.from({ length: MAX_LVL }, (_, k) => `<i class="${k < l ? 'on' : ''}"></i>`).join('')}</div>`;
    const btn = document.createElement('button');
    btn.className = 'btn small';
    if (!owned) {
      btn.textContent = 'Locked';
      btn.disabled = true;
    } else if (l >= MAX_LVL) {
      btn.textContent = 'Max';
      btn.disabled = true;
    } else {
      btn.innerHTML = `<i class="coin"></i>${cost.toLocaleString()}`;
      btn.classList.toggle('locked', save.coins < cost);
      btn.onclick = () => {
        if (buyUpgrade(j.id, p.id)) {
          sfx.buy();
          toast(`${p.name} upgraded to level ${l + 1}`);
        } else {
          sfx.nope();
          toast(`You need ${(cost - save.coins).toLocaleString()} more coins.`);
        }
        refreshCoins();
        renderGarage();
      };
    }
    row.appendChild(btn);
    up.appendChild(row);
  });
  const paint = jetPaint(j.id);
  $('gPaint')
    .querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(owned && x.dataset.c === paint)));
  app.showroomJet(j.id, owned ? paint : j.color);
}

/* ---------- settings ---------- */
function initSettings() {
  segs(
    $('settings'),
    'set',
    (k) => String(S[k]),
    (k, v) => {
      const val = v === 'true' ? true : v === 'false' ? false : v;
      if (k === 'steer' && v === 'tilt') return chooseTilt();
      S[k] = val;
      persist();
      app.settingsChanged(k);
      renderSettings();
    },
  );
  const range = (id, key) => {
    const el = $(id);
    el.addEventListener('input', () => {
      S[key] = +el.value;
      persist();
      setVolumes(S.sound, S.music);
    });
  };
  range('sSound', 'sound');
  range('sMusic', 'music');
  range('sTiltSens', 'tiltSens');
  $('sCalib').onclick = () => {
    calibrateTilt();
    sfx.click();
    tiltMsg('Straight ahead is set. Hold the device like this to fly straight.', true);
  };
  $('sReset').onclick = () => {
    if ($('sReset').dataset.sure !== '1') {
      $('sReset').dataset.sure = '1';
      $('sReset').textContent = 'Tap again to erase coins, jets and records';
      return;
    }
    resetProgress();
    $('sReset').dataset.sure = '';
    $('sReset').textContent = 'Reset progress';
    toast('Progress reset');
    refreshCoins();
  };
  $('vibRow').hidden = !navigator.vibrate;
}
const tiltMsg = (t, ok) => {
  $('tiltMsg').textContent = t || '';
  $('tiltMsg').className = 'note' + (ok ? ' ok' : t ? ' err' : '');
};
async function chooseTilt() {
  if (!tiltSupported()) {
    tiltMsg('This browser has no motion sensor support.');
    return;
  }
  const r = await enableTilt();
  if (r !== 'ok') {
    tiltMsg(
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
        ? 'Motion access was not allowed. On iPhone/iPad: close this page, open it again and tap Allow. If no popup appears, turn on Settings → Apps → Safari → Motion & Orientation Access, then reload.'
        : 'Motion sensors are blocked for this site. Allow "Motion sensors" in the site settings (the icon by the address), then try again.',
    );
    return;
  }
  S.steer = 'tilt';
  persist();
  app.settingsChanged('steer');
  renderSettings();
  tiltMsg('');
  setTimeout(() => {
    if (S.steer !== 'tilt') return;
    if (!input.tilt.seen) tiltMsg('No gyroscope found on this device, so tilt steering will not work here.');
    else tiltMsg('Tilt is working. Turn the device like a steering wheel to move the dot.', true);
  }, 1200);
}
function renderSettings() {
  refreshSegs($('settings'), 'set', (k) => String(S[k]));
  $('sSound').value = S.sound;
  $('sMusic').value = S.music;
  $('sTiltSens').value = S.tiltSens;
  $('tiltOpts').hidden = S.steer !== 'tilt';
  if (S.steer !== 'tilt' && input.tilt.on) disableTilt();
}
/** Moves the dot in the tilt preview (called every frame while settings are open). */
export function tickSettings() {
  if (current !== 'settings' || S.steer !== 'tilt') return;
  $('tiltDot').style.left = `calc(${50 + tiltValue() * 45}% - 10px)`;
}
export function openSettingsFromPause() {
  prevScreen = 'pause';
  $('pause').hidden = true;
  show('settings');
}

/* ---------- online ---------- */
function initOnline() {
  $('onName').value = save.name || '';
  $('onName').addEventListener('change', () => {
    save.name = $('onName').value.trim().slice(0, 14);
    persist();
  });
  $('onCreate').onclick = () => {
    sfx.click();
    app.online.create();
  };
  $('onJoinBtn').onclick = () => {
    sfx.click();
    app.online.join($('onCode').value);
  };
  $('onCode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') app.online.join($('onCode').value);
  });
  $('onBack').onclick = () => {
    sfx.back();
    show('home');
  };
  $('onLeave').onclick = () => {
    sfx.back();
    app.online.leave();
  };
  $('onStart').onclick = () => {
    sfx.click();
    app.online.start();
  };
  $('onShare').onclick = async () => {
    const url = app.online.link();
    try {
      if (navigator.share) await navigator.share({ title: 'Jet Rush', text: 'Race me in Jet Rush!', url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch {}
  };
  segs(
    $('onRoom'),
    'on',
    (k) => String(app.online.opts()[k]),
    (k, v) => app.online.setOpt(k, k === 'laps' ? +v : v === 'true'),
  );
  $('onTrack').addEventListener('change', () => app.online.setOpt('track', $('onTrack').value));
}
/** r: { connected, code, host (am I), players: [{ id, name, color, jet, me, host }], opts, state, err } */
export function renderRoom(r) {
  $('onJoin').hidden = r.connected;
  $('onRoom').hidden = !r.connected;
  $('onErr').textContent = r.err || '';
  if (!r.connected) return;
  $('onRoomCode').textContent = r.code;
  $('onPlayers').innerHTML = r.players
    .map(
      (p) =>
        `<li><span class="dot" style="background:${esc(p.color)}"></span>${esc(p.name)}${p.me ? ' (you)' : ''}<span class="tag">${esc(p.jet)}${p.host ? ' · host' : ''}</span></li>`,
    )
    .join('');
  $('onHostOpts').hidden = !r.host;
  if (r.host) {
    const sel = $('onTrack');
    const ids = TRACKS.filter((t) => save.tracks.includes(t.id));
    if (sel.options.length !== ids.length)
      sel.innerHTML = ids.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    sel.value = r.opts.track;
    refreshSegs($('onRoom'), 'on', (k) => String(r.opts[k]));
  }
  $('onWait').textContent =
    r.state === 'race'
      ? 'A race is on. You will join the next one.'
      : r.host
        ? r.players.length < 2
          ? 'Share the code. Friends can join from their phone or computer.'
          : ''
        : `Waiting for the host to start (${TRACKS.find((t) => t.id === r.opts.track)?.name || ''}, ${r.opts.laps} laps).`;
}

/* ---------- pause and results ---------- */
function initPause() {
  $('pResume').onclick = () => app.togglePause();
  $('pRestart').onclick = () => app.restart();
  $('pQuit').onclick = () => app.quit();
  $('pSettings').onclick = () => openSettingsFromPause();
  $('pCamera').onclick = () => {
    sfx.click();
    $('pCamera').textContent = `Camera: ${cap(app.cycleCamera())}`;
  };
  $('rAgain').onclick = () => app.restart();
  $('rMenu').onclick = () => app.quit();
  $('rNext').onclick = () => app.nextTrack();
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export function showPause(on, o = {}) {
  $('pause').hidden = !on;
  current = on ? 'pause' : null;
  $('pRestart').hidden = !!o.online;
  $('pCamera').textContent = `Camera: ${cap(o.camera || S.camera)}`;
}
export function showResults(o) {
  const me = o.rows.findIndex((r) => r.kind === 'player');
  $('rTitle').textContent = o.trial ? 'Time trial' : `${ordinal(me + 1)} place${me === 0 ? '!' : ''}`;
  const winner = o.rows[0];
  $('rTable').innerHTML = o.rows
    .map((r, i) => {
      const t =
        i === 0 || !r.done ? (r.done ? fmtTime(r.time) : 'racing…') : '+' + (r.time - winner.time).toFixed(3);
      return `<tr class="${r.kind === 'player' ? 'me' : ''}"><td>${i + 1}</td><td><span class="dot" style="background:${esc(r.color)}"></span>${esc(r.name)}</td><td class="t">${t}</td><td class="t">${r.best ? fmtTime(r.best) : ''}</td></tr>`;
    })
    .join('');
  $('rReward').innerHTML =
    o.reward.items
      .map(([l, c]) => `<div><span>${esc(l)}</span><b>+${c.toLocaleString()}</b></div>`)
      .join('') +
    `<div class="total"><span>Coins earned</span><b>+${o.reward.total.toLocaleString()}</b></div>`;
  $('rAgain').hidden = !!o.online;
  $('rNext').hidden = !!o.online || !o.next;
  $('rMenu').textContent = o.online ? 'Back to room' : 'Menu';
  for (const s of SCREENS) $(s).hidden = s !== 'results';
  current = 'results';
  refreshCoins();
}
export function updateResultTimes(rows) {
  if (current !== 'results') return;
  const winner = rows[0];
  const trs = $('rTable').querySelectorAll('tr');
  rows.forEach((r, i) => {
    const td = trs[i] && trs[i].querySelector('td.t');
    if (td)
      td.textContent =
        i === 0 || !r.done ? (r.done ? fmtTime(r.time) : 'racing…') : '+' + (r.time - winner.time).toFixed(3);
  });
}

/* ---------- HUD ---------- */
let hudT = 0,
  boardKey = '',
  mapBase = null;
export function hudShow(on, path) {
  $('hud').hidden = !on;
  $('touch').hidden = !on;
  if (on && path) mapBase = drawMapBase(path);
}
function drawMapBase(path) {
  const c = document.createElement('canvas');
  c.width = c.height = 150;
  const g = c.getContext('2d');
  let a = 1e9,
    b = -1e9,
    cc = 1e9,
    d = -1e9;
  for (let i = 0; i < path.M; i += 8) {
    a = Math.min(a, path.X[i]);
    b = Math.max(b, path.X[i]);
    cc = Math.min(cc, path.Z[i]);
    d = Math.max(d, path.Z[i]);
  }
  const k = 128 / Math.max(b - a, d - cc);
  const map = (x, z) => [75 + (x - (a + b) / 2) * k, 75 + (z - (cc + d) / 2) * k];
  g.lineCap = g.lineJoin = 'round';
  for (const [col, w] of [
    ['rgba(0,0,0,0.5)', 9],
    ['rgba(255,255,255,0.85)', 4.5],
  ]) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    for (let i = 0; i <= path.M; i += 6) {
      const [x, y] = map(path.X[i % path.M], path.Z[i % path.M]);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    g.stroke();
  }
  return { c, map };
}
export function hud(race, dt, fps) {
  // minimap every frame, text a few times a second
  const m = $('hMap').getContext('2d');
  if (mapBase) {
    m.clearRect(0, 0, 150, 150);
    m.drawImage(mapBase.c, 0, 0);
    const tmp = {};
    for (const r of race.racers.slice().reverse()) {
      const o = race.path.at(r.d, tmp),
        [x, y] = mapBase.map(o.x, o.z);
      m.fillStyle = r.color;
      m.beginPath();
      m.arc(x, y, r.kind === 'player' ? 6 : 4, 0, 7);
      m.fill();
      if (r.kind === 'player') {
        m.strokeStyle = '#fff';
        m.lineWidth = 2;
        m.stroke();
      }
    }
  }
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 1 / 15;
  const h = race.hud();
  $('hPos').textContent = h.pos;
  $('hOf').textContent = h.of;
  $('hLap').textContent = `${h.lap}/${h.laps}`;
  $('hTime').textContent = fmtTime(h.total);
  $('hLapT').textContent = fmtTime(h.lapTime);
  $('hBest').textContent = h.best ? fmtTime(h.best) : '–';
  const mph = S.units === 'mph';
  $('hSpd').textContent = Math.round(h.v * (mph ? 1.864 : 3)); // a little faster-feeling than real m/s
  $('hUnit').textContent = mph ? 'mph' : 'km/h';
  $('hBoost').style.width = `${clamp(h.boost, 0, 1) * 100}%`;
  $('hBoost').parentElement.classList.toggle('on', h.boosting);
  $('hCoins').querySelector('b').textContent = h.coins;
  const key = h.order.map((r) => r.id).join(',');
  if (key !== boardKey) {
    boardKey = key;
    $('hBoard').innerHTML = h.order
      .map(
        (r, i) =>
          `<li class="${r.kind === 'player' ? 'me' : ''}"><b>${i + 1}</b><i style="background:${esc(r.color)}"></i>${esc(r.name)}</li>`,
      )
      .join('');
  }
  $('hFps').hidden = !S.fps;
  if (S.fps) $('hFps').textContent = `${Math.round(fps)} fps`;
  const portrait = matchMedia('(pointer:coarse)').matches && innerHeight > innerWidth;
  $('hRotate').hidden = !portrait || race.clock > 8;
}
export function hudMsg(text, kind) {
  const el = $('hMsg');
  el.textContent = text;
  el.className = `hMsg show ${kind || ''}`;
  clearTimeout(hudMsg.t);
  hudMsg.t = setTimeout(() => (el.className = `hMsg ${kind || ''}`), kind === 'draft' ? 700 : 1300);
}
export function flash() {
  const f = $('flash');
  f.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
}
