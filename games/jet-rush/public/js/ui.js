// Menus, garage, settings, online room, pause, results and the race HUD (all plain DOM).
import {
  JETS,
  TRACKS,
  THEMES,
  PARTS,
  PAINTS,
  MAX_LVL,
  upgradeCost,
  jetStats,
  jetPhysics,
  ordinal,
} from './data.js';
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
import { fmtTime, clamp, damp } from './logic.js';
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
  initGarage();
  initSettings();
  initOnline();
  initPause();
  initHud();
  initNav();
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
      id === 'results' ? document.querySelector('#results .resBtns .hot:not([hidden])') : $(PRIMARY[id]);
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
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function renderHome() {
  const s = save.stats;
  $('homeStats').innerHTML = s.races
    ? [plural(s.races, 'race'), plural(s.wins, 'win'), plural(s.podiums, 'podium')]
        .map((x) => `<span>${esc(x)}</span>`)
        .join('')
    : '<span>Pick a track, hold BOOST, and fly.</span>';
}

/* ---------- tracks ---------- */
function thumb(canvas, def, pic) {
  const path = app.paths[def.id],
    th = THEMES[def.theme];
  const g = canvas.getContext('2d'),
    w = (canvas.width = 480),
    h = (canvas.height = 300);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, th.skyTop);
  grd.addColorStop(1, th.skyHor);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  // a photograph taken on the track, and the way it runs on a small dark plate in the corner
  if (!pic) {
    const im = new Image();
    im.onload = () => thumb(canvas, def, im);
    im.src = `assets/cards/${def.id}.jpg`;
  } else g.drawImage(pic, 0, 0, w, h);
  const vg = g.createLinearGradient(0, h * 0.55, 0, h);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  const [pw, ph] = [150, 112],
    [px, py] = [w - pw - 12, h - ph - 12];
  g.fillStyle = 'rgba(14,14,15,0.72)';
  g.beginPath();
  if (g.roundRect) g.roundRect(px, py, pw, ph, 12);
  else g.rect(px, py, pw, ph);
  g.fill();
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
  const k = Math.min((pw - 24) / (b - a), (ph - 24) / (d - c));
  const P = (i) => [px + pw / 2 + (path.X[i] - (a + b) / 2) * k, py + ph / 2 + (path.Z[i] - (c + d) / 2) * k];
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
  stroke('#f4f4f4', 5);
  stroke('#6d6f75', 5.4, (i) => path.TUN[i]);
  stroke('#e8624a', 5, (i) => path.Y[i] > 3);
  const [sx, sy] = P(0);
  g.fillStyle = '#e0321f';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(sx, sy, 5, 0, 7);
  g.fill();
  g.stroke();
}

function trackMeta(t) {
  const path = app.paths[t.id];
  const n = (x, w) => (x ? `<span>${plural(x, w)}</span>` : '');
  return (
    `<span>${(path.L / 1000).toFixed(1)} km</span>` +
    n((t.tunnels || []).length, 'tunnel') +
    n((t.elev || []).length, 'bridge') +
    n((t.pads || []).length, 'pad')
  );
}

function initTracks() {
  const list = $('trackList');
  TRACKS.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'tcard';
    b.dataset.id = t.id;
    b.style.setProperty('--i', i);
    b.innerHTML = `<div class="tThumb"><canvas></canvas><span class="tCheck" aria-hidden="true">✓</span></div><div class="tInfo"><h3>${esc(t.name)}</h3><p>${esc(t.blurb)}</p><div class="tMeta">${trackMeta(t)}</div><div class="tBest"></div></div><div class="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z"/></svg><i class="coin"></i><b>${t.cost.toLocaleString()}</b></div>`;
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
        replay($('bStart'), 'shake');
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
    c.classList.toggle('locked', !owned);
    c.setAttribute('aria-pressed', String(id === save.race.track));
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
  $('bStart').innerHTML = owned ? 'Start' : `Unlock <i class="coin"></i> ${t.cost.toLocaleString()}`;
  $('bStart').classList.toggle('locked', !owned && save.coins < t.cost);
  const sel = document.querySelector('.tcard.sel');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* ---------- garage ---------- */
// Stat rows are built once and updated in place, so the bars slide when you change jet or upgrade.
const statRows = {};
let gPreview = null;
function statValue(pid, st) {
  const ph = jetPhysics(st),
    mph = S.units === 'mph';
  if (pid === 'speed')
    return { n: ph.top * (mph ? 2.237 : 3.6), f: (n) => `${Math.round(n)} ${mph ? 'mph' : 'km/h'}`, d: 0 };
  if (pid === 'boost') return { n: ph.boostCap, f: (n) => `${n.toFixed(1)} s`, d: 1 };
  return { n: st[pid], f: (n) => n.toFixed(1), d: 1 };
}
const signed = (x, digits) => {
  const v = +x.toFixed(digits);
  return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(digits);
};
function initGarage() {
  gIndex = Math.max(
    0,
    JETS.findIndex((j) => j.id === save.jet),
  );
  const step = (k) => {
    sfx.click();
    gIndex = (gIndex + JETS.length + k) % JETS.length;
    renderGarage();
    replay($('gName'), 'swap');
  };
  $('gPrev').onclick = () => step(-1);
  $('gNext').onclick = () => step(1);
  $('gDots').innerHTML = JETS.map(() => '<i></i>').join('');
  const gs = $('gStats');
  gs.innerHTML = '';
  for (const p of PARTS) {
    const label = document.createElement('span');
    label.className = 'sl';
    label.textContent = p.stat;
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
/** Bars: base stat (orange), upgrades (green), the next upgrade level on preview (pulsing), and a
 *  marker where your current jet sits when you look at another one. */
function renderStats() {
  const j = JETS[gIndex],
    lv = jetLevels(j.id),
    st = jetStats(j, lv);
  const mine = jetDef(save.jet),
    myStats = jetStats(mine, jetLevels(mine.id)),
    other = mine.id !== j.id;
  let next = null;
  if (gPreview) next = jetStats(j, { ...lv, [gPreview]: Math.min(MAX_LVL, (lv[gPreview] || 0) + 1) });
  $('gCmp').textContent = gPreview
    ? 'Next upgrade'
    : other
      ? `vs your ${mine.name}`
      : ownsJet(j.id)
        ? 'Your jet'
        : '';
  for (const p of PARTS) {
    const row = statRows[p.id],
      pct = (v) => clamp((v / 12) * 100, 0, 100);
    row.b.style.width = `${pct(j.stats[p.id])}%`;
    row.u.style.left = `${pct(j.stats[p.id])}%`;
    row.u.style.width = `${pct(st[p.id]) - pct(j.stats[p.id])}%`;
    const pv = next && next[p.id] > st[p.id];
    row.p.style.left = `${pct(st[p.id])}%`;
    row.p.style.width = pv ? `${pct(next[p.id]) - pct(st[p.id])}%` : '0%';
    row.cmp.hidden = !other;
    row.cmp.style.left = `${pct(myStats[p.id])}%`;
    const v = statValue(p.id, st);
    let delta = '';
    if (pv) {
      const nv = statValue(p.id, next);
      delta = `<em class="up">${signed(nv.n - v.n, v.d)}</em>`;
    } else if (other) {
      const mv = statValue(p.id, myStats),
        dd = v.n - mv.n;
      if (Math.abs(+dd.toFixed(v.d)) > 0)
        delta = `<em class="${dd > 0 ? 'up' : 'down'}">${signed(dd, v.d)}</em>`;
    }
    row.val.innerHTML = `${esc(v.f(v.n))}${delta}`;
  }
}
function renderGarage() {
  const j = JETS[gIndex],
    owned = ownsJet(j.id),
    lv = jetLevels(j.id);
  gPreview = null;
  $('gName').textContent = j.name;
  $('gBlurb').textContent = j.blurb;
  $('gDots')
    .querySelectorAll('i')
    .forEach((d, i) => {
      d.className = (i === gIndex ? 'on ' : '') + (ownsJet(JETS[i].id) ? 'own' : '');
    });
  renderStats();
  const b = $('gBuy');
  if (owned) {
    b.textContent = save.jet === j.id ? '✓ Selected' : 'Select';
    b.disabled = save.jet === j.id;
  } else {
    b.disabled = false;
    b.innerHTML = `Buy <i class="coin"></i> ${j.cost.toLocaleString()}`;
  }
  b.classList.toggle('locked', !owned && save.coins < j.cost);
  const up = $('gUpg');
  up.innerHTML = '';
  PARTS.forEach((p) => {
    const l = lv[p.id] || 0,
      row = document.createElement('div');
    row.className = 'upg';
    const cost = upgradeCost(gIndex, l);
    let gain = '';
    if (l < MAX_LVL) {
      const a = statValue(p.id, jetStats(j, lv)),
        n = statValue(p.id, jetStats(j, { ...lv, [p.id]: l + 1 }));
      gain = `${p.stat} ${signed(n.n - a.n, a.d)}${p.id === 'speed' ? (S.units === 'mph' ? ' mph' : ' km/h') : p.id === 'boost' ? ' s' : ''}`;
    } else gain = `${p.stat} maxed`;
    row.innerHTML = `<div class="un">${esc(p.name)}<small>${esc(gain)}</small></div><div class="pips" aria-label="Level ${l} of ${MAX_LVL}">${Array.from({ length: MAX_LVL }, (_, k) => `<i class="${k < l ? 'on' : ''}"></i>`).join('')}</div>`;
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
      btn.setAttribute('aria-label', `Upgrade ${p.name} for ${cost} coins`);
      btn.classList.toggle('locked', save.coins < cost);
      const on = () => {
        gPreview = p.id;
        row.classList.add('preview');
        renderStats();
      };
      const off = () => {
        if (gPreview !== p.id) return;
        gPreview = null;
        row.classList.remove('preview');
        renderStats();
      };
      btn.addEventListener('pointerenter', on);
      btn.addEventListener('focus', on);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('blur', off);
      btn.onclick = () => {
        if (buyUpgrade(j.id, p.id)) {
          sfx.buy();
          toast(`${p.name} upgraded to level ${l + 1}`);
        } else {
          sfx.nope();
          replay(btn, 'shake');
          toast(`You need ${(cost - save.coins).toLocaleString()} more coins.`);
          return;
        }
        refreshCoins();
        const focused = document.activeElement === btn;
        renderGarage();
        // keep keyboard/controller focus on the same row
        if (focused) {
          const nb = $('gUpg').children[PARTS.indexOf(p)];
          const nbtn = nb && nb.querySelector('button');
          if (nbtn) (nbtn.disabled ? $('gBuy') : nbtn).focus();
        }
        const nrow = $('gUpg').children[PARTS.indexOf(p)];
        if (nrow) replay(nrow, 'bought');
      };
    }
    row.appendChild(btn);
    up.appendChild(row);
  });
  const paint = jetPaint(j.id);
  $('gPaint')
    .querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(owned && x.dataset.c === paint)));
  $('gPaint').classList.toggle('dim', !owned);
  app.showroomJet(j.id, owned ? paint : j.color);
}

/* ---------- settings ---------- */
// shake/quality may be missing from saves made before those settings existed
const setGet = (k) =>
  k === 'shake' ? String(S.shake !== false) : k === 'quality' ? String(S.quality || 'auto') : String(S[k]);
function initSettings() {
  segs($('settings'), 'set', setGet, (k, v) => {
    const val = v === 'true' ? true : v === 'false' ? false : v;
    if (k === 'steer' && v === 'tilt') return chooseTilt();
    S[k] = val;
    persist();
    app.settingsChanged(k);
    renderSettings();
  });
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
    else tiltMsg('Tilt is working. Turn the device like a steering wheel to move the dot.', true);
  }, 1200);
}
function renderSettings() {
  refreshSegs($('settings'), 'set', setGet);
  $('sSound').value = S.sound;
  $('sMusic').value = S.music;
  $('sTiltSens').value = S.tiltSens;
  for (const id of ['sSound', 'sMusic', 'sTiltSens']) fillRange($(id));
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
        : `Waiting for the host to start (${TRACKS.find((t) => t.id === r.opts.track)?.name || ''}, ${r.opts.laps} ${r.opts.laps === 1 ? 'lap' : 'laps'}).`;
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
const gapText = (r, i, winner) =>
  i === 0 || !r.done ? (r.done ? fmtTime(r.time) : 'racing…') : '+' + (r.time - winner.time).toFixed(3);
let lastRace = null; // { id, name, laps, mode, rec0, race } of the race the HUD last showed
export function showResults(o) {
  const me = o.rows.findIndex((r) => r.kind === 'player'),
    place = me + 1,
    info = lastRace || {};
  const winner = o.rows[0],
    mine = o.rows[me] || winner;
  const panel = document.querySelector('#results .resPanel');
  panel.className = `panel resPanel ${o.trial ? 'trial' : `p${Math.min(place, 4)}`}${o.redraw ? ' redraw' : ''}`;
  $('rSub').textContent = [
    info.name,
    info.laps ? plural(info.laps, 'lap') : '',
    o.trial ? 'Time trial' : o.online ? 'Online race' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  $('rTitle').textContent = o.trial
    ? 'Time trial'
    : place === 1
      ? 'Victory!'
      : `${ordinal(place)} place${place <= 3 ? '!' : ''}`;
  // badges: lap record and best lap
  const badges = [];
  if (mine && mine.best) {
    if (info.rec0 && mine.best < info.rec0 - 1e-6)
      badges.push(`<span class="badge gold">New lap record · ${fmtTime(mine.best)}</span>`);
    else badges.push(`<span class="badge">Best lap ${fmtTime(mine.best)}</span>`);
  }
  $('rBadges').innerHTML = badges.join('');
  // podium (race) or a big time card (time trial)
  if (o.trial) {
    $('rPodium').innerHTML =
      `<div class="trialCard"><span>Total time</span><b>${mine.done ? fmtTime(mine.time) : '–'}</b></div>`;
  } else {
    const top = o.rows.slice(0, 3);
    const order = [1, 0, 2].filter((i) => top[i]);
    $('rPodium').innerHTML = order
      .map((i) => {
        const r = top[i];
        return `<div class="pod pod${i + 1}${r.kind === 'player' ? ' me' : ''}" style="--c:${esc(r.color)}"><span class="pName">${esc(r.name)}</span><span class="pTime">${gapText(r, i, winner)}</span><div class="pBlock"><b>${i + 1}</b></div></div>`;
      })
      .join('');
  }
  // table: everyone in a race, your laps in a time trial
  if (o.trial) {
    const laps = (info.race && info.race.player && info.race.player.lapTimes) || [];
    const best = laps.length ? Math.min(...laps) : 0;
    $('rTable').innerHTML =
      '<thead><tr><th>Lap</th><th class="t">Time</th><th class="t">vs best</th></tr></thead><tbody>' +
      laps
        .map(
          (t, i) =>
            `<tr class="${t === best ? 'me' : ''}"><td>${i + 1}</td><td class="t">${fmtTime(t)}</td><td class="t">${t === best ? 'best' : '+' + (t - best).toFixed(3)}</td></tr>`,
        )
        .join('') +
      '</tbody>';
  } else {
    $('rTable').innerHTML =
      '<thead><tr><th>#</th><th>Pilot</th><th class="t">Time</th><th class="t">Best lap</th></tr></thead><tbody>' +
      o.rows
        .map(
          (r, i) =>
            `<tr class="${r.kind === 'player' ? 'me' : ''}" style="--d:${i}"><td>${i + 1}</td><td><span class="dot" style="background:${esc(r.color)}"></span>${esc(r.name)}</td><td class="t">${gapText(r, i, winner)}</td><td class="t">${r.best ? fmtTime(r.best) : ''}</td></tr>`,
        )
        .join('') +
      '</tbody>';
  }
  $('rReward').innerHTML =
    o.reward.items
      .map(
        ([l, c], i) =>
          `<div style="--d:${i}"><span>${esc(l)}</span><b><i class="coin"></i>+${c.toLocaleString()}</b></div>`,
      )
      .join('') +
    `<div class="total"><span>Coins earned</span><b><i class="coin"></i><u id="rTotal">+${o.reward.total.toLocaleString()}</u></b></div>`;
  if (!o.redraw) countUp($('rTotal'), o.reward.total);
  // buttons: the obvious next step is the big orange one
  const nextOk = !o.online && !!o.next;
  $('rAgain').hidden = !!o.online;
  $('rNext').hidden = !nextOk;
  $('rAgain').textContent = o.trial ? 'Try again' : place === 1 ? 'Race again' : 'Retry';
  $('rNext').textContent = o.next ? `Next: ${o.next.name}` : 'Next track';
  const nextFirst = nextOk && !o.trial && place <= 3;
  $('rAgain').className = `btn ${nextFirst ? '' : 'hot'}`;
  $('rNext').className = `btn ${nextFirst ? 'hot' : 'cool'}`;
  $('rMenu').className = `btn${o.online ? ' hot' : ''}`;
  $('rMenu').textContent = o.online ? 'Back to room' : 'Menu';
  for (const s of SCREENS) $(s).hidden = s !== 'results';
  current = 'results';
  refreshCoins();
  focusFirst('results');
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
  if (current !== 'results' || lastRace?.mode === 'trial') return;
  const winner = rows[0];
  const trs = $('rTable').querySelectorAll('tbody tr');
  rows.forEach((r, i) => {
    const td = trs[i] && trs[i].querySelector('td.t');
    const t = gapText(r, i, winner);
    if (td && td.textContent !== t) td.textContent = t;
  });
  $('rPodium')
    .querySelectorAll('.pod')
    .forEach((el) => {
      const i = +el.className.match(/pod(\d)/)[1] - 1,
        r = rows[i],
        sp = el.querySelector('.pTime');
      if (r && sp) {
        const t = gapText(r, i, winner);
        if (sp.textContent !== t) sp.textContent = t;
      }
    });
}

/* ---------- HUD ----------
   Everything is read straight from the race each frame (no events needed). DOM writes only happen
   when a shown value changes; the minimap redraws at 30 Hz and text at 15 Hz. */
const H = {};
const GA = 0.75 * 2 * Math.PI * 80, // speed arc length (270° of r=80)
  GB = 0.75 * 2 * Math.PI * 64; // boost arc length (r=64)
let hudT = 0,
  mapT = 0,
  boardKey = '',
  mapBase = null,
  hs = null; // per-race HUD state
function initHud() {
  for (const id of [
    'hud',
    'hPos',
    'hPosSfx',
    'hPosBox',
    'hOf',
    'hLap',
    'hSplit',
    'hCoins',
    'hBoard',
    'hIntro',
    'hIntroSub',
    'hIntroName',
    'hCount',
    'hCountN',
    'hWrong',
    'hDraft',
    'hDraftF',
    'hAir',
    'hAirT',
    'hGravel',
    'hTime',
    'hLapT',
    'hBest',
    'hMap',
    'hGauge',
    'hSpdArc',
    'hBoost',
    'hSpd',
    'hUnit',
    'hMsg',
    'hFps',
    'hRotate',
  ])
    H[id] = $(id);
  H.coinB = H.hCoins.querySelector('b');
  H.lamps = [...H.hCount.querySelectorAll('.lamps i')];
  // gauge tick marks: 270° from bottom-left to bottom-right
  let ticks = '';
  for (let i = 0; i <= 20; i++) {
    const a = ((135 + i * 13.5) * Math.PI) / 180,
      major = i % 4 === 0,
      r0 = major ? 86 : 89;
    const c = Math.cos(a),
      s = Math.sin(a);
    ticks += `<line x1="${(100 + c * r0).toFixed(1)}" y1="${(100 + s * r0).toFixed(1)}" x2="${(100 + c * 94).toFixed(1)}" y2="${(100 + s * 94).toFixed(1)}"${major ? ' class="mj"' : ''}/>`;
  }
  $('hTicks').innerHTML = ticks;
  for (const [el, len] of [
    [H.hSpdArc, GA],
    [H.hBoost, GB],
  ])
    (el.setAttribute('stroke-dasharray', `0 999`), (el.dataset.len = len));
  document.querySelectorAll('.gTrack').forEach((e) => e.setAttribute('stroke-dasharray', `${GA} 999`));
  document.querySelectorAll('.gBTrack').forEach((e) => e.setAttribute('stroke-dasharray', `${GB} 999`));
}
export function hudShow(on, path) {
  H.hud.hidden = !on;
  $('touch').hidden = !on;
  if (!on) {
    hs = null;
    return;
  }
  if (path) mapBase = drawMapBase(path);
  hs = {
    init: false,
    pos: 0,
    laps: 0,
    split: 0,
    cmode: null,
    sv: 0,
    qS: -1,
    qB: -1,
    boosting: null,
    wrong: false,
    draft: -1,
    air: -1,
    airHold: 0,
    airMax: 0,
    gravel: false,
  };
  hudT = mapT = 0;
  boardKey = '';
  H.hSplit.hidden = true;
  H.hWrong.hidden = H.hDraft.hidden = H.hAir.hidden = H.hGravel.hidden = true;
  H.hCount.hidden = H.hIntro.hidden = true;
  H.hPosBox.classList.remove('up', 'down');
  H.hMsg.className = 'hMsg';
}
function drawMapBase(path) {
  const s = Math.min(2, Math.max(1, devicePixelRatio || 1)),
    N = 150,
    W = Math.round(N * s);
  H.hMap.width = H.hMap.height = W;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.scale(s, s);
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
  const k = 124 / Math.max(b - a, d - cc),
    cx = (a + b) / 2,
    cz = (cc + d) / 2;
  const mx = (x) => N / 2 + (x - cx) * k,
    mz = (z) => N / 2 + (z - cz) * k;
  g.lineCap = g.lineJoin = 'round';
  const line = (col, w, test) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    let on = false;
    for (let i = 0; i <= path.M; i += 4) {
      const j = i % path.M,
        ok = test ? test(j) : true;
      if (ok && on) g.lineTo(mx(path.X[j]), mz(path.Z[j]));
      else if (ok) g.moveTo(mx(path.X[j]), mz(path.Z[j]));
      on = ok;
    }
    g.stroke();
  };
  line('rgba(0,0,0,0.55)', 10);
  line('rgba(255,255,255,0.9)', 4.5);
  line('rgba(44,45,49,0.95)', 3.5, (i) => path.TUN[i]);
  line('rgba(232,98,74,0.95)', 3.5, (i) => path.Y[i] > 3);
  // start/finish line across the road
  const x0 = mx(path.X[0]),
    z0 = mz(path.Z[0]),
    sx = path.SX[0] * 7,
    sz = path.SZ[0] * 7;
  g.strokeStyle = '#e0321f';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x0 - sx, z0 - sz);
  g.lineTo(x0 + sx, z0 + sz);
  g.stroke();
  return { c, s, k, cx, cz, N };
}
function drawMap(race, me) {
  const m = H.hMap.getContext('2d'),
    B = mapBase;
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.clearRect(0, 0, H.hMap.width, H.hMap.height);
  m.drawImage(B.c, 0, 0);
  m.setTransform(B.s, 0, 0, B.s, 0, 0);
  const rs = race.racers;
  m.lineWidth = 1.5;
  m.strokeStyle = 'rgba(0,0,0,0.7)';
  for (let i = rs.length - 1; i >= 0; i--) {
    const r = rs[i];
    if (r === me || r.gone) continue;
    m.fillStyle = r.color;
    m.beginPath();
    m.arc(B.N / 2 + (r.pos.x - B.cx) * B.k, B.N / 2 + (r.pos.z - B.cz) * B.k, 3.6, 0, 7);
    m.fill();
    m.stroke();
  }
  if (!me) return;
  // you: an arrow pointing where the nose points
  const x = B.N / 2 + (me.pos.x - B.cx) * B.k,
    y = B.N / 2 + (me.pos.z - B.cz) * B.k;
  let fx = me.fwd.x,
    fz = me.fwd.z;
  const l = Math.hypot(fx, fz) || 1;
  fx /= l;
  fz /= l;
  m.fillStyle = me.color;
  m.strokeStyle = '#fff';
  m.lineWidth = 2;
  m.beginPath();
  m.moveTo(x + fx * 8, y + fz * 8);
  m.lineTo(x - fx * 5 - fz * 5.5, y - fz * 5 + fx * 5.5);
  m.lineTo(x - fx * 2.5, y - fz * 2.5);
  m.lineTo(x - fx * 5 + fz * 5.5, y - fz * 5 - fx * 5.5);
  m.closePath();
  m.fill();
  m.stroke();
}
const suffix = (n) => ordinal(n).slice(String(n).length);
function firstFrame(race, p) {
  hs.init = true;
  const def = race.def || {};
  hs.rec0 = (def.id && save.best[def.id]) || 0;
  hs.vmax = ((p && p.ph && p.ph.top) || 110) * 1.42;
  hs.trial = race.mode === 'trial';
  lastRace = { id: def.id, name: def.name, laps: race.laps, mode: race.mode, rec0: hs.rec0, race };
  H.hud.classList.toggle('trial', hs.trial);
  H.hIntroName.textContent = def.name || '';
  H.hIntroSub.textContent = `${race.mode === 'trial' ? 'Time trial' : race.mode === 'online' ? 'Online race' : 'Race'} · ${plural(race.laps, 'lap')}`;
}
function setCount(race) {
  let mode = '';
  if (race.state === 'intro') mode = 'intro';
  else if (race.state === 'count') {
    const lit = clamp(Math.floor((3 - race.cd) / 0.6) + 1, 0, 5);
    mode = `c${lit}${Math.max(1, Math.ceil(race.cd))}`;
  } else if (race.state === 'race' && race.t < 1.1) mode = 'go';
  if (mode === hs.cmode) return;
  const prev = hs.cmode || '';
  hs.cmode = mode;
  H.hIntro.hidden = mode !== 'intro';
  H.hCount.hidden = !mode || mode === 'intro';
  if (mode === 'go') {
    H.hCount.classList.add('go');
    H.lamps.forEach((l) => (l.className = 'go'));
    H.hCountN.textContent = 'GO!';
    replay(H.hCountN, 'pop');
  } else if (mode[0] === 'c') {
    H.hCount.classList.remove('go');
    const lit = +mode[1],
      n = mode[2];
    H.lamps.forEach((l, i) => (l.className = i < lit ? 'on' : ''));
    if (prev[2] !== n) {
      H.hCountN.textContent = n;
      replay(H.hCountN, 'pop');
    }
  }
}
function showSplit(p) {
  const n = p.lapTimes.length,
    lt = p.lapTimes[n - 1];
  let ref = hs.rec0;
  for (let i = 0; i < n - 1; i++) ref = ref ? Math.min(ref, p.lapTimes[i]) : p.lapTimes[i];
  let html = `<b>${fmtTime(lt)}</b>`;
  if (ref) {
    const d = lt - ref;
    html += `<em class="${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(3)}</em>`;
  }
  H.hSplit.innerHTML = html;
  H.hSplit.hidden = false;
  replay(H.hSplit, 'in');
  hs.split = 5;
}
const show1 = (el, on) => {
  if (el.hidden === on) el.hidden = !on;
};
export function hud(race, dt, fps) {
  if (!hs) return;
  const p = race.player || race.focus;
  if (!hs.init) firstFrame(race, p);
  const racing = race.state === 'race';
  // every frame: gauge, countdown, callouts (each only writes when its shown value changes)
  hs.sv = damp(hs.sv, p.v || 0, 14, dt);
  const f = clamp(hs.sv / hs.vmax, 0, 1),
    q = Math.round(f * 300);
  if (q !== hs.qS) {
    hs.qS = q;
    H.hSpdArc.setAttribute('stroke-dasharray', `${(f * GA).toFixed(1)} 999`);
  }
  const bv = clamp(p.bt > 0 ? 1 : p.boost, 0, 1),
    qb = Math.round(bv * 200);
  if (qb !== hs.qB) {
    hs.qB = qb;
    H.hBoost.setAttribute('stroke-dasharray', `${(bv * GB).toFixed(1)} 999`);
    H.hGauge.classList.toggle('full', bv > 0.995);
    H.hGauge.classList.toggle('low', bv < 0.15);
  }
  if (!!p.boosting !== hs.boosting) {
    hs.boosting = !!p.boosting;
    H.hGauge.classList.toggle('on', hs.boosting);
  }
  setCount(race);
  if (p.lapTimes.length > hs.laps) {
    hs.laps = p.lapTimes.length;
    showSplit(p);
  }
  if (hs.split > 0 && (hs.split -= dt) <= 0) H.hSplit.hidden = true;
  const wrong = (p.wrong || 0) > 0.6 && !p.done;
  if (wrong !== hs.wrong) show1(H.hWrong, (hs.wrong = wrong));
  const dr = racing && !p.done && (p.draft || 0) > 0.12 ? Math.round(p.draft * 20) : -1;
  if (dr !== hs.draft) {
    hs.draft = dr;
    show1(H.hDraft, dr >= 0);
    if (dr >= 0) H.hDraftF.style.width = `${dr * 5}%`;
  }
  const air = p.air || 0;
  if (air > 0) hs.airMax = Math.max(hs.airMax, air);
  else if (hs.airMax > 0) {
    hs.airHold = hs.airMax > 0.45 ? 1.3 : 0;
    hs.lastAir = hs.airMax;
    hs.airMax = 0;
  }
  if (hs.airHold > 0) hs.airHold -= dt;
  const airShown =
    air > 0.3 ? Math.round(air * 10) : hs.airHold > 0 ? Math.round(hs.lastAir * 10) + 1000 : -1;
  if (airShown !== hs.air) {
    hs.air = airShown;
    show1(H.hAir, airShown >= 0);
    if (airShown >= 0) {
      H.hAirT.textContent = ((airShown % 1000) / 10).toFixed(1);
      H.hAir.classList.toggle('landed', airShown >= 1000);
    }
  }
  const gravel = racing && !p.done && !air && Math.abs(p.x) > 1.02;
  if (gravel !== hs.gravel) show1(H.hGravel, (hs.gravel = gravel));
  // minimap at 30 Hz
  mapT -= dt;
  if (mapBase && mapT <= 0) {
    mapT = 1 / 30;
    drawMap(race, race.player || race.focus);
  }
  // text a few times a second
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 1 / 15;
  const h = race.hud();
  if (h.pos !== hs.pos) {
    if (hs.pos && racing && race.t > 1) {
      H.hPosBox.classList.remove('up', 'down');
      replay(H.hPosBox, h.pos < hs.pos ? 'up' : 'down');
    }
    hs.pos = h.pos;
    H.hPos.textContent = h.pos;
    H.hPosSfx.textContent = suffix(h.pos);
  }
  setText(H.hOf, h.of);
  setText(H.hLap, `${h.lap}/${h.laps}`);
  H.hLap.parentElement.classList.toggle('final', h.laps > 1 && h.lap === h.laps && !p.done);
  setText(H.hTime, fmtTime(h.total));
  setText(H.hLapT, fmtTime(h.lapTime));
  setText(H.hBest, h.best ? fmtTime(h.best) : '–');
  const mph = S.units === 'mph';
  setText(H.hSpd, Math.round(h.v * (mph ? 2.237 : 3.6))); // real speed from m/s
  setText(H.hUnit, mph ? 'mph' : 'km/h');
  setText(H.coinB, h.coins);
  const key = h.order.map((r) => r.id).join(',');
  if (key !== boardKey) {
    boardKey = key;
    H.hBoard.innerHTML = h.order
      .map(
        (r, i) =>
          `<li class="${r.kind === 'player' ? 'me' : ''}"><b>${i + 1}</b><i style="background:${esc(r.color)}"></i>${esc(r.name)}</li>`,
      )
      .join('');
  }
  show1(H.hFps, !!S.fps);
  if (S.fps) setText(H.hFps, `${Math.round(fps)} fps`);
  const portrait = matchMedia('(pointer:coarse)').matches && innerHeight > innerWidth;
  show1(H.hRotate, portrait && race.clock < 8);
}
function setText(el, t) {
  t = String(t);
  if (el.textContent !== t) el.textContent = t;
}
// The HUD shows these itself (countdown, wrong-way banner, slipstream and air chips).
const OWN_MSG = /^(Wrong way|Slipstream|Air \d)/i;
export function hudMsg(text, kind) {
  if (kind === 'go' || OWN_MSG.test(text)) return;
  const el = H.hMsg || $('hMsg');
  const k = /final lap/i.test(text) ? 'lap final' : kind || '';
  el.textContent = text;
  el.className = `hMsg ${k}`;
  void el.offsetWidth;
  el.className = `hMsg show ${k}`;
  clearTimeout(hudMsg.t);
  hudMsg.t = setTimeout(
    () => (el.className = `hMsg ${k}`),
    kind === 'draft' ? 900 : kind === 'finish' ? 3000 : 1400,
  );
}
export function flash() {
  const f = $('flash');
  f.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
}
