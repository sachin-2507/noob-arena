// Menus, championship, garage, settings, online room, pause and results (all plain DOM). The race's own screen is hud.js.
import {
  BIKES,
  TRACKS,
  PARTS,
  PAINTS,
  MAX_LVL,
  DIFFS,
  POINTS,
  upgradeCost,
  bikeStats,
  bikePhysics,
  ordinal,
} from './data.js';
import {
  save,
  persist,
  S,
  LAPS,
  bikeDef,
  owns,
  levels,
  paint,
  buyBike,
  buyUpgrade,
  setPaint,
  buyTrack,
  resetProgress,
} from './store.js';
import { fmtTime, clamp } from './logic.js';
import { input, enableTilt, disableTilt, calibrateTilt, tiltValue, tiltSupported } from './input.js';
import { sfx, setVolumes } from './audio.js';
import { thrust, drag } from './phys.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let app = null;
let current = null;
let prevScreen = 'home';
let gIndex = 0;
const SCREENS = ['home', 'tracks', 'season', 'garage', 'settings', 'online', 'pause', 'results'];
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Restarts a CSS animation by toggling a class (rare events only: it forces a layout). */
function replay(el, ...cls) {
  el.classList.remove(...cls);
  void el.offsetWidth;
  el.classList.add(...cls);
}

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
  $('bSeason').onclick = () => go('season');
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
      focusFirst('pause');
    } else show(prevScreen);
  };
  initTracks();
  initSeason();
  initGarage();
  initSettings();
  initOnline();
  initPause();
  initNav();
  refreshCoins();
}

function go(id) {
  sfx.click();
  show(id);
}
export function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  current = id;
  if (app) app.view(id);
  if (id === 'home') renderHome();
  if (id === 'tracks') renderTracks();
  if (id === 'season') renderSeason();
  if (id === 'garage') renderGarage();
  if (id === 'settings') renderSettings();
  if (id === 'online') app.online.render();
  refreshCoins();
  if (id) focusFirst(id);
}
export const screen = () => current;

export function refreshCoins() {
  document.querySelectorAll('.coinN').forEach((e) => (e.textContent = save.coins.toLocaleString()));
}
export function toast(text, ms = 2600) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  replay(t, 'in');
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

/* ---------- keyboard and controller navigation in menus ----------
   Arrow keys / D-pad / left stick move the focus to the nearest control in that direction,
   A (or Enter/Space) presses it, B goes back. Touch and mouse are unaffected. */
const FOCUSABLE = 'button:not([disabled]), a[href], input, select';
let navMode = false; // the last menu input was a key or a controller, so screens take focus
function navItems() {
  const root = current && $(current);
  if (!root) return [];
  return [...root.querySelectorAll(FOCUSABLE)].filter(
    (e) => !e.closest('[hidden]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden',
  );
}
const PRIMARY = {
  home: 'bRace',
  tracks: 'bStart',
  season: 'sRace',
  garage: 'gBuy',
  settings: 'setBack',
  pause: 'pResume',
  online: 'onCreate',
};
function focusFirst(id) {
  if (!navMode && !document.body.classList.contains('padui')) return;
  const pick = () => {
    if (current !== id) return;
    let el =
      id === 'results' ? document.querySelector('#results .rewardPanel .btn:not([hidden])') : $(PRIMARY[id]);
    if (!el || el.disabled || !el.getClientRects().length) el = navItems()[0];
    if (el) el.focus();
  };
  requestAnimationFrame(pick);
}
function moveFocus(dx, dy) {
  const items = navItems();
  if (!items.length) return;
  const cur = document.activeElement;
  if (!items.includes(cur)) {
    items[0].focus();
    return;
  }
  if (cur.type === 'range' && dx) {
    const step = +cur.step || 0.05;
    cur.value = clamp(+cur.value + dx * step * 2, +cur.min, +cur.max);
    cur.dispatchEvent(new Event('input'));
    return;
  }
  const a = cur.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best = null,
    bs = 1e9;
  for (const e of items) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect();
    const ex = dx ? (dx > 0 ? b.left : b.right) : b.left + b.width / 2;
    const ey = dy ? (dy > 0 ? b.top : b.bottom) : b.top + b.height / 2;
    const ddx = (dx ? ex : b.left + b.width / 2) - (dx ? (dx > 0 ? a.right : a.left) : ax),
      ddy = (dy ? ey : b.top + b.height / 2) - (dy ? (dy > 0 ? a.bottom : a.top) : ay);
    const along = ddx * dx + ddy * dy;
    if (along < -2) continue;
    const perp = Math.abs(ddx * dy - ddy * dx);
    const score = along + perp * 2.2;
    if (score < bs) {
      bs = score;
      best = e;
    }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    sfx.click && sfx.click();
  }
}
function initNav() {
  addEventListener('pointerdown', () => (navMode = false), true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Tab') navMode = true;
    if (!current) return;
    const tag = (e.target && e.target.tagName) || '';
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key];
    if (!d) return;
    if (tag === 'SELECT' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    if (tag === 'INPUT' && d[0]) return; // a slider handles left/right itself
    navMode = true;
    e.preventDefault();
    moveFocus(d[0], d[1]);
  });
  // controllers are handled by input.js (menuNav), which drives the same focus model
}

/* ---------- home ---------- */
function renderHome() {
  const s = save.stats;
  $('homeStats').innerHTML = s.races
    ? [
        plural(s.races, 'race'),
        plural(s.wins, 'win'),
        plural(s.podiums, 'podium'),
        s.titles ? plural(s.titles, 'title') : '',
        plural(s.falls, 'fall'),
      ]
        .filter(Boolean)
        .map((x) => `<span>${esc(x)}</span>`)
        .join('')
    : '';
  const c = save.season;
  $('homeSeason').textContent = c ? `Round ${c.round + 1} of ${TRACKS.length}: ${TRACKS[c.round].name}` : '';
}

/* ---------- circuits ---------- */
/** A photograph taken on the circuit, and the way it runs in the corner. */
function thumb(canvas, def, pic) {
  const path = app.paths[def.id];
  const g = canvas.getContext('2d');
  const [w, h] = [(canvas.width = 480), (canvas.height = 300)];
  const sky = {
    valley: ['#5d86b3', '#d9c9a8'],
    coast: ['#3f86bd', '#cfe3ea'],
    alps: ['#5a8fc4', '#e2ebf0'],
    canyon: ['#7291b5', '#e5b98a'],
    city: ['#0c1220', '#40395a'],
  }[def.theme] || ['#5d86b3', '#d9c9a8'];
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, sky[0]);
  grd.addColorStop(1, sky[1]);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  if (!pic) {
    const im = new Image();
    im.onload = () => thumb(canvas, def, im);
    im.src = `assets/cards/${def.id}.jpg`;
  } else g.drawImage(pic, 0, 0, w, h);
  const vg = g.createLinearGradient(w * 0.45, 0, w, 0);
  vg.addColorStop(0, 'rgba(12,12,14,0)');
  vg.addColorStop(1, 'rgba(12,12,14,0.62)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  let [a, b, c, d] = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < path.M; i += 6) {
    a = Math.min(a, path.X[i]);
    b = Math.max(b, path.X[i]);
    c = Math.min(c, path.Z[i]);
    d = Math.max(d, path.Z[i]);
  }
  const k = Math.min(178 / (b - a), 236 / (d - c));
  const [ox, oy] = [w - 112, h / 2];
  const P = (i) => [ox + (path.X[i] - (a + b) / 2) * k, oy + (path.Z[i] - (c + d) / 2) * k];
  const stroke = (col, wd) => {
    g.strokeStyle = col;
    g.lineWidth = wd;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= path.M; i += 3) g.lineTo(...P(i % path.M));
    g.stroke();
  };
  stroke('rgba(10,10,11,0.8)', 12);
  stroke('#f6f2ec', 5);
  const [x, y] = P(0);
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(path.SZ[0], path.SX[0]));
  g.fillStyle = '#ff4338';
  g.fillRect(-11, -2.5, 22, 5);
  g.restore();
}
const lengthOf = (t) => `${(app.paths[t.id].L / 1000).toFixed(2)} km`;
const cornersOf = (t) => plural(app.paths[t.id].corners.length, 'corner');

function initTracks() {
  const list = $('trackList');
  TRACKS.forEach((t) => {
    const b = document.createElement('button');
    b.className = 'tcard';
    b.dataset.id = t.id;
    b.innerHTML = `<div class="tThumb"><canvas aria-hidden="true"></canvas></div><div class="tInfo"><small>${esc(t.land)}</small><h3>${esc(t.name)}</h3><p>${esc(t.blurb)}</p><div class="tMeta"><span>${lengthOf(t)}</span><span>${cornersOf(t)}</span><span class="tBest"></span></div></div><div class="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z"/></svg><i class="coin"></i><b>${t.cost.toLocaleString()}</b></div>`;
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
        toast(`${t.name} unlocked`);
        refreshCoins();
        renderTracks();
      } else {
        sfx.nope();
        replay($('bStart'), 'shake');
        toast(`You need ${(t.cost - save.coins).toLocaleString()} more coins. Finish races to earn them.`);
      }
      return;
    }
    sfx.click();
    app.startRace({ track: t.id, laps: save.race.laps, diff: save.race.diff, mode: save.race.mode });
  };
}
function renderTracks() {
  document.querySelectorAll('.tcard').forEach((c) => {
    const id = c.dataset.id;
    const owned = save.tracks.includes(id);
    c.classList.toggle('sel', id === save.race.track);
    c.classList.toggle('locked', !owned);
    c.setAttribute('aria-pressed', String(id === save.race.track));
    c.querySelector('.lock').hidden = owned;
    c.querySelector('.tBest').textContent = save.best[id] ? `Best ${fmtTime(save.best[id])}` : '';
  });
  refreshSegs($('tracks'), 'opt', (k) => save.race[k]);
  $('diffOpt').classList.toggle('dim', save.race.mode === 'trial');
  const t = TRACKS.find((x) => x.id === save.race.track);
  const owned = save.tracks.includes(t.id);
  $('bStart').innerHTML = owned ? 'Start' : `Unlock <i class="coin"></i> ${t.cost.toLocaleString()}`;
  $('bStart').classList.toggle('locked', !owned && save.coins < t.cost);
  const sel = document.querySelector('.tcard.sel');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* ---------- championship ---------- */
const pick = { diff: 'normal', laps: 3 };
function initSeason() {
  pick.diff = save.race.diff;
  pick.laps = save.race.laps;
  for (const [id, k] of [
    ['sDiff', 'diff'],
    ['sLaps', 'laps'],
  ]) {
    const seg = $(id);
    seg.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        pick[k] = k === 'laps' ? +b.dataset.v : b.dataset.v;
        mark(seg, pick[k]);
      }),
    );
    mark(seg, pick[k]);
  }
  $('sBegin').onclick = () => {
    sfx.click();
    app.season.begin(pick.diff, LAPS.includes(pick.laps) ? pick.laps : 3);
    renderSeason();
    focusFirst('season');
  };
  $('sRace').onclick = () => {
    sfx.click();
    const s = app.season.get();
    if (s && !s.over) app.season.race();
    else {
      app.season.drop();
      renderSeason();
    }
  };
  $('sDrop').onclick = () => {
    const b = $('sDrop');
    if (b.dataset.sure !== '1') {
      b.dataset.sure = '1';
      b.textContent = 'Give up this season?';
      return;
    }
    sfx.back();
    app.season.drop();
    renderSeason();
  };
}
function renderSeason() {
  const s = app.season.get();
  $('sNew').hidden = !!s;
  $('sRun').hidden = !s;
  $('sDrop').dataset.sure = '';
  $('sDrop').textContent = 'Give up';
  $('sRounds').innerHTML = TRACKS.map((t, i) => {
    const st = !s ? '' : i < s.round ? 'done' : i === s.round ? 'next' : '';
    return `<li class="${st}"><b>${i + 1}</b><div><strong>${esc(t.full)}</strong><span>${esc(t.land)} · ${lengthOf(t)}</span></div></li>`;
  }).join('');
  if (!s) return;
  const me = s.table.findIndex((e) => e.me) + 1;
  const title = s.over
    ? me === 1
      ? `<h3 class="champ">World champion</h3><p class="note">Five rounds, ${s.table[0].pts} points. ${s.coins.toLocaleString()} coins prize money.</p>`
      : `<h3>${ordinal(me)} in the championship</h3><p class="note">${esc(s.table[0].name)} takes the title. ${s.coins.toLocaleString()} coins prize money.</p>`
    : `<h3>${s.round ? `${ordinal(me)} after ${plural(s.round, 'round')}` : 'Round 1 of 5'}</h3><p class="note">${esc(DIFFS[s.diff].name)} rivals, ${plural(s.laps, 'lap')} a race.</p>`;
  $('sTitle').innerHTML = title;
  const lead = s.table[0].pts;
  $('sTable').innerHTML =
    '<thead><tr><th>#</th><th>Rider</th><th class="hideS">Bike</th><th class="t">Points</th><th class="t">Gap</th></tr></thead><tbody>' +
    s.table
      .map(
        (e, i) =>
          `<tr class="${e.me ? 'me' : ''}"><td>${i + 1}</td><td><i class="bar" style="background:${esc(e.color)}"></i><span class="no">${e.no}</span>${esc(e.me ? save.name || 'You' : e.name)}</td><td class="hideS">${esc(bikeDef(e.bike).name)}</td><td class="t"><b>${e.pts}</b></td><td class="t">${i && e.pts < lead ? e.pts - lead : ''}</td></tr>`,
      )
      .join('') +
    '</tbody>';
  $('sRace').textContent = s.over ? 'New season' : `Race at ${TRACKS[s.round].name}`;
  $('sDrop').hidden = s.over;
}

/* ---------- garage ---------- */
// Stat rows are built once and updated in place, so the bars slide when you change bike or upgrade.
const statRows = {};
let gPreview = null;
/** Real numbers for the stats: how fast it goes, 0-200, how hard it leans and stops. */
const numbers = new Map();
function statValue(pid, st) {
  const mph = S.units === 'mph';
  const key = `${st.speed},${st.accel},${st.handling},${st.brakes}`;
  let n = numbers.get(key);
  if (!n) {
    const ph = bikePhysics(st);
    let [u, t, t200] = [1, 0, 0];
    for (; t < 60; t += 0.02) {
      const a = Math.min(thrust(u, ph), 11) * ph.drive - drag(u, ph);
      if (a < 0.02) break;
      u += a * 0.02;
      if (!t200 && u > 55.6) t200 = t;
    }
    n = {
      top: u,
      t200,
      lean: (Math.atan(ph.grip * 1.02) * 180) / Math.PI,
      stop: (55.6 * 55.6) / (2 * 12.9 * ph.brake),
    };
    numbers.set(key, n);
  }
  if (pid === 'speed')
    return {
      n: n.top * (mph ? 2.237 : 3.6),
      f: (x) => `${Math.round(x)} ${mph ? 'mph' : 'km/h'}`,
      d: 0,
      u: mph ? ' mph' : ' km/h',
    };
  if (pid === 'accel')
    return { n: n.t200, f: (x) => `${x.toFixed(2)} s`, d: 2, less: true, u: ' s', what: '0 to 200 km/h' };
  if (pid === 'handling') return { n: n.lean, f: (x) => `${x.toFixed(1)}°`, d: 1, u: '°', what: 'Lean' };
  return { n: n.stop, f: (x) => `${Math.round(x)} m`, d: 0, less: true, u: ' m', what: '200 to 0 km/h' };
}
const signed = (x, digits) => {
  const v = +x.toFixed(digits);
  return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(digits);
};
const STAT_NAMES = { speed: 'Top speed', accel: '0–200 km/h', handling: 'Lean angle', brakes: '200–0 km/h' };
function initGarage() {
  gIndex = Math.max(
    0,
    BIKES.findIndex((j) => j.id === save.bike),
  );
  const step = (k) => {
    sfx.click();
    gIndex = (gIndex + BIKES.length + k) % BIKES.length;
    renderGarage();
    replay($('gName'), 'swap');
  };
  $('gPrev').onclick = () => step(-1);
  $('gNext').onclick = () => step(1);
  $('gDots').innerHTML = BIKES.map(() => '<i></i>').join('');
  const gs = $('gStats');
  gs.innerHTML = '';
  for (const p of PARTS) {
    const label = document.createElement('span');
    label.className = 'sl';
    label.textContent = STAT_NAMES[p.id];
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.innerHTML = '<i class="b"></i><i class="u"></i><i class="p"></i><b class="cmp"></b>';
    const val = document.createElement('span');
    val.className = 'sv';
    gs.append(label, bar, val);
    statRows[p.id] = {
      b: bar.children[0],
      u: bar.children[1],
      p: bar.children[2],
      cmp: bar.children[3],
      val,
    };
  }
  $('gBuy').onclick = () => {
    const j = BIKES[gIndex];
    if (owns(j.id)) {
      save.bike = j.id;
      persist();
      sfx.click();
      toast(`You ride the ${j.name}`);
    } else if (buyBike(j.id)) {
      sfx.buy();
      toast(`The ${j.name} is yours`);
    } else {
      sfx.nope();
      replay($('gBuy'), 'shake');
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
      const j = BIKES[gIndex];
      if (!owns(j.id)) {
        sfx.nope();
        toast('Buy this bike first to paint it.');
        return;
      }
      sfx.click();
      setPaint(j.id, c);
      renderGarage();
    };
    sw.appendChild(b);
  });
  const num = (k) => {
    sfx.click();
    save.no = ((save.no - 1 + k + 99) % 99) + 1;
    persist();
    renderGarage();
  };
  $('gNoDown').onclick = () => num(-1);
  $('gNoUp').onclick = () => num(1);
}
/** Bars: what the bike has, what the upgrades add, the next one on preview, and a mark where yours is. */
function renderStats() {
  const j = BIKES[gIndex];
  const lv = levels(j.id);
  const st = bikeStats(j, lv);
  const mine = bikeDef(save.bike);
  const myStats = bikeStats(mine, levels(mine.id));
  const other = mine.id !== j.id;
  let next = null;
  if (gPreview) next = bikeStats(j, { ...lv, [gPreview]: Math.min(MAX_LVL, (lv[gPreview] || 0) + 1) });
  $('gCmp').textContent = gPreview
    ? 'With the next upgrade'
    : other
      ? `Against your ${mine.name}`
      : 'Your bike';
  for (const p of PARTS) {
    const row = statRows[p.id];
    const pct = (v) => clamp((v / 12.5) * 100, 0, 100);
    row.b.style.width = `${pct(j.stats[p.id])}%`;
    row.u.style.left = `${pct(j.stats[p.id])}%`;
    row.u.style.width = `${pct(st[p.id]) - pct(j.stats[p.id])}%`;
    const pv = next && next[p.id] > st[p.id];
    row.p.style.left = `${pct(st[p.id])}%`;
    row.p.style.width = pv ? `${pct(next[p.id]) - pct(st[p.id])}%` : '0%';
    row.cmp.hidden = !other;
    row.cmp.style.left = `${pct(myStats[p.id])}%`;
    const v = statValue(p.id, st);
    const than = pv ? statValue(p.id, next) : other ? statValue(p.id, myStats) : null;
    let delta = '';
    if (than) {
      const dd = pv ? than.n - v.n : v.n - than.n;
      if (Math.abs(+dd.toFixed(v.d)) > 0)
        delta = `<em class="${dd > 0 !== !!v.less ? 'up' : 'down'}">${signed(dd, v.d)}</em>`;
    }
    row.val.innerHTML = `${esc(v.f(v.n))}${delta}`;
  }
}
function renderGarage() {
  const j = BIKES[gIndex];
  const owned = owns(j.id);
  const lv = levels(j.id);
  gPreview = null;
  $('gMaker').textContent = `${j.maker} · ${j.from}`;
  $('gName').textContent = j.name;
  $('gBlurb').textContent = j.blurb;
  $('gEngine').textContent = j.engine;
  $('gNo').textContent = save.no;
  $('gDots')
    .querySelectorAll('i')
    .forEach((d, i) => (d.className = (i === gIndex ? 'on ' : '') + (owns(BIKES[i].id) ? 'own' : '')));
  renderStats();
  const b = $('gBuy');
  b.disabled = owned && save.bike === j.id;
  if (owned) b.textContent = b.disabled ? 'This is your bike' : 'Ride this one';
  else b.innerHTML = `Buy <i class="coin"></i> ${j.cost.toLocaleString()}`;
  b.classList.toggle('locked', !owned && save.coins < j.cost);
  const up = $('gUpg');
  up.innerHTML = '';
  PARTS.forEach((p) => {
    const l = lv[p.id] || 0;
    const row = document.createElement('div');
    row.className = 'upg';
    const cost = upgradeCost(gIndex, l);
    let gain = 'As good as it gets';
    if (l < MAX_LVL) {
      const a = statValue(p.id, bikeStats(j, lv));
      const n = statValue(p.id, bikeStats(j, { ...lv, [p.id]: l + 1 }));
      gain = `${STAT_NAMES[p.id]} ${signed(n.n - a.n, a.d || 1)}${a.u}`;
    }
    row.innerHTML = `<div class="un">${esc(p.name)}<small>${esc(gain)}</small></div><div class="pips" aria-label="Level ${l} of ${MAX_LVL}">${Array.from({ length: MAX_LVL }, (_, k) => `<i class="${k < l ? 'on' : ''}"></i>`).join('')}</div>`;
    const btn = document.createElement('button');
    btn.className = 'btn small';
    if (!owned || l >= MAX_LVL) {
      btn.textContent = owned ? 'Full' : 'Locked';
      btn.disabled = true;
    } else {
      btn.innerHTML = `<i class="coin"></i>${cost.toLocaleString()}`;
      btn.setAttribute('aria-label', `Upgrade ${p.name} for ${cost} coins`);
      btn.classList.toggle('locked', save.coins < cost);
      const on = () => {
        gPreview = p.id;
        renderStats();
      };
      const off = () => {
        if (gPreview !== p.id) return;
        gPreview = null;
        renderStats();
      };
      btn.addEventListener('pointerenter', on);
      btn.addEventListener('focus', on);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('blur', off);
      btn.onclick = () => {
        if (buyUpgrade(j.id, p.id)) {
          sfx.buy();
          toast(`${p.name}: level ${l + 1}`);
        } else {
          sfx.nope();
          replay(btn, 'shake');
          toast(`You need ${(cost - save.coins).toLocaleString()} more coins.`);
          return;
        }
        refreshCoins();
        const focused = document.activeElement === btn;
        renderGarage();
        // keyboard and controller focus stays on the same row
        const nrow = $('gUpg').children[PARTS.indexOf(p)];
        const nbtn = nrow && nrow.querySelector('button');
        if (focused && nbtn) (nbtn.disabled ? $('gPrev') : nbtn).focus();
        if (nrow) replay(nrow, 'bought');
      };
    }
    row.appendChild(btn);
    up.appendChild(row);
  });
  const col = paint(j.id);
  $('gPaint')
    .querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(owned && x.dataset.c === col)));
  $('gPaint').classList.toggle('dim', !owned);
  app.showBike(j.id, owned ? col : j.color, save.no);
}

/* ---------- settings ---------- */
const AID_NOTES = {
  full: 'Brakes for corners by itself, steers with you, hard to fall',
  sport: 'You brake. Traction control and ABS catch the rest',
  pro: 'Nothing helps. Too much gas or brake and you are off',
};
function initSettings() {
  segs(
    $('settings'),
    'set',
    (k) => String(S[k]),
    (k, v) => {
      if (k === 'steer' && v === 'tilt') return chooseTilt();
      S[k] = v === 'true' ? true : v === 'false' ? false : v;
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
      fillRange(el);
    });
  };
  range('sSound', 'sound');
  range('sMusic', 'music');
  range('sTiltSens', 'tiltSens');
  $('sCalib').onclick = () => {
    calibrateTilt();
    sfx.click();
    tiltMsg('Straight ahead is set. Hold the device like this to ride straight.', true);
  };
  $('sReset').onclick = () => {
    const b = $('sReset');
    if (b.dataset.sure !== '1') {
      b.dataset.sure = '1';
      b.textContent = 'Tap again to erase coins, bikes and records';
      return;
    }
    resetProgress();
    b.dataset.sure = '';
    b.textContent = 'Reset progress';
    toast('Progress reset');
    refreshCoins();
  };
  $('vibRow').hidden = !navigator.vibrate;
}
/** Paints the filled part of a slider track (the CSS reads --f). */
const fillRange = (el) =>
  el.style.setProperty('--f', `${((+el.value - +el.min) / (+el.max - +el.min)) * 100}%`);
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
    else tiltMsg('Tilt is working. Turn the device like a steering wheel to lean.', true);
  }, 1200);
}
function renderSettings() {
  refreshSegs($('settings'), 'set', (k) => String(S[k]));
  $('aidNote').textContent = AID_NOTES[S.aids];
  $('sSound').value = S.sound;
  $('sMusic').value = S.music;
  $('sTiltSens').value = S.tiltSens;
  for (const id of ['sSound', 'sMusic', 'sTiltSens']) fillRange($(id));
  $('tiltOpts').hidden = S.steer !== 'tilt';
  $('sReset').dataset.sure = '';
  $('sReset').textContent = 'Reset progress';
  if (S.steer !== 'tilt' && input.tilt.on) disableTilt();
}
/** Moves the dot in the tilt preview (called every frame while settings are open). */
export function tickSettings() {
  if (current !== 'settings' || S.steer !== 'tilt') return;
  $('tiltDot').style.left = `calc(${50 + tiltValue() * 45}% - 10px)`;
}
function openSettingsFromPause() {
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
      if (navigator.share) await navigator.share({ title: 'Knee Down', text: 'Race me in Knee Down', url });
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
    (k, v) => app.online.setOpt(k, k === 'laps' ? +v : k === 'bots' ? v === 'true' : v),
  );
  $('onTrack').addEventListener('change', () => app.online.setOpt('track', $('onTrack').value));
}
/** r: { connected, code, host (am I), players: [{ id, name, color, no, bike, me, host }], opts, state, err } */
export function renderRoom(r) {
  $('onJoin').hidden = r.connected;
  $('onRoom').hidden = !r.connected;
  $('onErr').textContent = r.err || '';
  if (!r.connected) return;
  $('onRoomCode').textContent = r.code;
  $('onPlayers').innerHTML = r.players
    .map(
      (p) =>
        `<li><i class="bar" style="background:${esc(p.color)}"></i><span class="no">${esc(p.no)}</span>${esc(p.name)}${p.me ? ' (you)' : ''}<span class="tag">${esc(p.bike)}${p.host ? ' · host' : ''}</span></li>`,
    )
    .join('');
  $('onHostOpts').hidden = !r.host;
  if (r.host) {
    const sel = $('onTrack');
    const ids = TRACKS.filter((t) => save.tracks.includes(t.id));
    if (sel.options.length !== ids.length)
      sel.innerHTML = ids.map((t) => `<option value="${t.id}">${esc(t.full)}</option>`).join('');
    sel.value = r.opts.track;
    refreshSegs($('onRoom'), 'on', (k) => String(r.opts[k]));
    $('onDiff').classList.toggle('dim', !r.opts.bots);
  }
  const track = TRACKS.find((t) => t.id === r.opts.track);
  $('onWait').textContent =
    r.state === 'race'
      ? 'A race is on. You will be in the next one.'
      : r.host
        ? r.players.length < 2
          ? 'Share the code. Friends can join from a phone or a computer.'
          : ''
        : `Waiting for the host to start: ${track ? track.full : ''}, ${plural(r.opts.laps, 'lap')}.`;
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
  if (on) focusFirst('pause');
}
const gapText = (r, i, first, live) => {
  if (live && !r.done) return 'on track';
  return i === 0 ? fmtTime(r.time) : `+${(r.time - first.time).toFixed(3)}`;
};
let shownOnline = false;
/** o: { rows, reward, trial, champ, online, next, track, laps, had (best lap before), lapTimes, fastest, redraw } */
export function showResults(o) {
  const me = o.rows.findIndex((r) => r.kind === 'player');
  const place = me + 1;
  const first = o.rows[0];
  const mine = o.rows[me] || first;
  shownOnline = !!o.online;
  $('results').className =
    `screen overlay${o.redraw ? ' redraw' : ''}${place <= 3 && !o.trial ? ' podium' : ''}`;
  $('rSub').textContent = [
    o.track.full,
    plural(o.laps, 'lap'),
    o.trial ? 'Time attack' : o.champ ? 'Championship' : o.online ? 'With friends' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  $('rPlace').textContent = o.trial ? '' : `P${place}`;
  $('rPlace').hidden = !!o.trial;
  $('rTitle').textContent = o.trial
    ? mine.best
      ? fmtTime(mine.best)
      : 'No clean lap'
    : place === 1
      ? 'Winner'
      : place <= 3
        ? 'On the podium'
        : `${ordinal(place)} place`;
  const badges = [];
  if (mine.best && (!o.had || mine.best < o.had - 1e-6))
    badges.push([o.had ? `New best lap ${fmtTime(mine.best)}` : `Best lap ${fmtTime(mine.best)}`, 'hot']);
  else if (mine.best && !o.trial) badges.push([`Best lap ${fmtTime(mine.best)}`, '']);
  if (!o.trial && o.fastest && o.fastest === mine.id) badges.push(['Fastest lap of the race', 'purple']);
  if (mine.pen) badges.push([`+${mine.pen} s track limits`, '']);
  if (mine.falls) badges.push([plural(mine.falls, 'fall'), '']);
  $('rBadges').innerHTML = badges.map(([t, c]) => `<span class="badge ${c}">${esc(t)}</span>`).join('');
  if (o.trial) {
    const laps = o.lapTimes || [];
    const best = mine.best || 0;
    $('rTable').innerHTML =
      '<thead><tr><th>Lap</th><th class="t">Time</th><th class="t">Gap</th></tr></thead><tbody>' +
      laps
        .map(
          (t, i) =>
            `<tr class="${t === best ? 'me' : ''}"><td>${i + 1}</td><td class="t">${fmtTime(t)}</td><td class="t">${t === best ? 'Best' : best ? `${t < best ? 'Not counted' : `+${(t - best).toFixed(3)}`}` : 'Not counted'}</td></tr>`,
        )
        .join('') +
      '</tbody>';
  } else {
    $('rTable').innerHTML =
      `<thead><tr><th>#</th><th>Rider</th><th class="hideS">Bike</th><th class="t">Time</th><th class="t">Best lap</th>${o.champ ? '<th class="t">Pts</th>' : ''}</tr></thead><tbody>` +
      o.rows
        .map(
          (r, i) =>
            `<tr class="${r.kind === 'player' ? 'me' : ''}"><td>${i + 1}</td><td><i class="bar" style="background:${esc(r.color)}"></i><span class="no">${esc(r.no)}</span>${esc(r.name)}</td><td class="hideS">${esc(r.bike)}</td><td class="t time">${gapText(r, i, first, o.online)}</td><td class="t${r.id === o.fastest ? ' purple' : ''}">${r.best ? fmtTime(r.best) : ''}</td>${o.champ ? `<td class="t"><b>+${POINTS[i] || 0}</b></td>` : ''}</tr>`,
        )
        .join('') +
      '</tbody>';
  }
  $('rReward').innerHTML =
    o.reward.items
      .map(([l, c]) => `<div><span>${esc(l)}</span><b>+${c.toLocaleString()}</b></div>`)
      .join('') +
    `<div class="total"><span>Coins</span><b><i class="coin"></i><u id="rTotal">+${o.reward.total.toLocaleString()}</u></b></div>`;
  if (!o.redraw) countUp($('rTotal'), o.reward.total);
  // the obvious next step comes first
  const nextOk = !o.online && !o.champ && !!o.next;
  $('rAgain').hidden = !!o.online || !!o.champ;
  $('rNext').hidden = !nextOk;
  $('rAgain').textContent = o.trial ? 'Go again' : 'Race again';
  $('rNext').textContent = o.next ? `Next: ${o.next.name}` : 'Next circuit';
  const nextFirst = nextOk && !o.trial && place <= 3;
  $('rNext').className = `btn wide ${nextFirst ? 'hot' : ''}`;
  $('rAgain').className = `btn wide ${nextFirst ? '' : 'hot'}`;
  $('rMenu').className = `btn wide${o.online || o.champ ? ' hot' : ''}`;
  $('rMenu').textContent = o.online ? 'Back to the room' : o.champ ? 'Standings' : 'Menu';
  for (const s of SCREENS) $(s).hidden = s !== 'results';
  current = 'results';
  refreshCoins();
  if (!o.redraw) {
    $('rTable').parentElement.scrollTop = 0;
    focusFirst('results');
  }
}
function countUp(el, total) {
  if (reducedMotion() || total <= 0) return;
  const t0 = performance.now() + 450,
    dur = 900;
  el.textContent = '+0';
  const tick = (now) => {
    if (!el.isConnected) return;
    const k = clamp((now - t0) / dur, 0, 1),
      e = 1 - (1 - k) ** 3;
    el.textContent = '+' + Math.round(total * e).toLocaleString();
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(
    () => el.isConnected && (el.textContent = '+' + total.toLocaleString()),
    t0 - performance.now() + dur + 600,
  );
}
/** Redraw the results with a new order (online), only while they are on screen. */
export function reshowResults(o) {
  if (current === 'results') showResults({ ...o, redraw: true });
}
export function updateResultTimes(rows) {
  if (current !== 'results' || !shownOnline) return;
  const trs = $('rTable').querySelectorAll('tbody tr');
  rows.forEach((r, i) => {
    const td = trs[i] && trs[i].querySelector('td.time');
    const t = gapText(r, i, rows[0], true);
    if (td && td.textContent !== t) td.textContent = t;
  });
}
