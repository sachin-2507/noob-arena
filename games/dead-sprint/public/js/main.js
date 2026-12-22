// Dead Sprint UI wiring, Solo/Online setup, HUD, kill feed, touch controls & dev debug bridge.
import { MAPS_META, BOT_NAMES, newCode, cleanCode, cleanName, fmtClock } from './logic.js';
import { Game } from './game.js';
import { Net } from './net.js';
import { save, persist } from './store.js';
import { unlockAudio, setVolume, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['home', 'solo', 'online', 'how', 'pause', 'results', 'loading'];

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
setVolume(save.settings.sound);

const soloCfg = { mapId: 'city', role: 'human', diff: 'normal' };
const room = { code: '', err: '' };

const DEV_HOST = /(^|\.)localhost$|^127\.0\.0\.1$/.test(location.hostname);
const urlParams = new URLSearchParams(location.search);
const urlSeed = urlParams.has('seed') ? parseInt(urlParams.get('seed'), 10) : null;
const urlDebug = DEV_HOST && urlParams.has('debug');
const urlForceTouch = urlParams.get('touch') === '1';

// phones and tablets start with the touch controls. A laptop with a touchscreen starts with the mouse (counting
// any touchscreen as a phone left it with no mouse aim at all); touching the screen or moving the mouse switches
let touchMode = urlForceTouch || matchMedia('(pointer: coarse)').matches;

const debugErrors = [];
if (DEV_HOST) {
  const push = (args) => {
    try {
      debugErrors.push(
        args
          .map((a) => String(a))
          .join(' ')
          .slice(0, 240),
      );
      if (debugErrors.length > 40) debugErrors.shift();
    } catch {}
  };
  const orig = console.error.bind(console);
  console.error = (...a) => {
    push(a);
    orig(...a);
  };
  addEventListener('error', (e) => push([`window.error: ${e.message}`]));
  addEventListener('unhandledrejection', (e) => push([`unhandledrejection: ${e.reason}`]));
}

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

let toastT = 0;
function toast(msg, ms = 2200) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.hidden = true), ms);
}

let bannerT = 0;
function showBanner(title, sub = '') {
  $('ebTitle').textContent = title;
  $('ebSub').textContent = sub;
  $('eventBanner').hidden = false;
  clearTimeout(bannerT);
  const compact = touchMode || innerWidth < 700 || innerHeight < 500;
  bannerT = setTimeout(() => ($('eventBanner').hidden = true), compact ? 1850 : 2300);
}

function pushKillFeed(txt) {
  const el = document.createElement('div');
  el.className = 'kfLine';
  el.textContent = txt;
  $('killFeed').appendChild(el);
  const maxLines = touchMode || innerWidth < 700 || innerHeight < 500 ? 2 : 4;
  while ($('killFeed').children.length > maxLines) $('killFeed').firstChild.remove();
  setTimeout(() => el.remove(), 3200);
}

let hitT = 0;
function showHitmarker(head) {
  const hm = $('hitmarker');
  hm.classList.toggle('head', !!head);
  hm.hidden = false;
  clearTimeout(hitT);
  hitT = setTimeout(() => (hm.hidden = true), head ? 220 : 120);
}

let hurtT = 0;
function showHurtDir(angleRad) {
  const arc = $('hurtArc');
  if (!arc) return;
  arc.style.transform = `rotate(${((angleRad * 180) / Math.PI).toFixed(1)}deg)`;
  arc.hidden = false;
  clearTimeout(hurtT);
  hurtT = setTimeout(() => (arc.hidden = true), 420);
}

function spawnFloatText({ x, y, text, head }) {
  const layer = $('floatLayer');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = `floatDmg${head ? ' head' : ''}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 660);
}

let fullMapOpen = false;
function toggleFullMap(force) {
  fullMapOpen = typeof force === 'boolean' ? force : !fullMapOpen;
  $('fullMapModal').hidden = !fullMapOpen;
  game.setFullMapOpen(fullMapOpen);
  if (fullMapOpen) resetTouchUi();
  if (game.mode === 'match' && !game.paused && game.stagePhase !== 'over') {
    $('crosshair').hidden = fullMapOpen;
  }
  if (fullMapOpen) {
    renderWaypoints();
    const snap = game.getMinimapSnapshot();
    if (snap) drawFullMap(snap);
  }
}

/* The HUD is refreshed every frame, but the page is only touched where something changed: writing the same text
   or styles again still costs a phone layout work sixty times a second. */
const shownVal = new Map();
function put(key, val, apply) {
  if (shownVal.get(key) === val) return;
  shownVal.set(key, val);
  apply(val);
}
const text = (id, v) => put(`t:${id}`, String(v), (s) => ($(id).textContent = s));
const html = (id, v) => put(`h:${id}`, v, (s) => ($(id).innerHTML = s));
const hide = (id, v) => put(`x:${id}`, !!v, (s) => $(id).toggleAttribute('hidden', s));
const cls = (id, c, v) => put(`c:${id}:${c}`, !!v, (s) => $(id).classList.toggle(c, s));
const width = (id, pct) => put(`w:${id}`, `${Math.round(pct)}%`, (s) => ($(id).style.width = s));
const off = (id, v) => put(`d:${id}`, !!v, (s) => ($(id).disabled = s));

const wpTags = []; // reused from frame to frame
function renderWaypoints(list = []) {
  const layer = $('waypointsLayer');
  while (wpTags.length < list.length) {
    const el = document.createElement('div');
    el.innerHTML = '<span class="wpDiamond"></span><span class="wpLabel"></span>';
    layer.appendChild(el);
    wpTags.push(el);
  }
  wpTags.forEach((el, i) => {
    const w = list[i];
    el.hidden = !w;
    if (!w) return;
    const st = el.style;
    el.className = `wpTag${w.compact ? ' compact' : ''}`;
    st.left = `${w.x}px`;
    st.top = `${w.y}px`;
    st.color = w.color;
    st.opacity = w.opacity.toFixed(2);
    el.firstChild.style.background = w.color;
    const label = `${w.label} ${w.sub ? `${w.sub} · ` : ''}${w.dist}m`;
    if (el.lastChild.textContent !== label) el.lastChild.textContent = label;
  });
}

function showScreen(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  $('hud').hidden = id !== null;
  $('crosshair').hidden = id !== null;
  if (id !== null) {
    resetTouchUi();
    renderWaypoints();
    $('scopeOverlay').hidden = true;
    toggleFullMap(false);
  }
  if (id === 'home') renderHomeStats();
}

function renderHomeStats() {
  const st = save.stats;
  $('homeStats').textContent = st.runs
    ? `${st.escapes} Escapes · ${st.kills} Kills · Best ${st.bestScore}`
    : 'Free · 3 Maps · 1–8 Players';
}

function drawMinimap(snap) {
  const cv = $('minimap');
  if (!cv || !snap || !snap.player) return;
  const ctx = cv.getContext('2d');
  const w = cv.width;
  const h = cv.height;
  const cx = w / 2;
  const cy = h / 2;
  const scale = 1.45; // ~110m radar span centered on player
  const px = snap.player.x;
  const pz = snap.player.z;
  const toX = (wx) => cx + (wx - px) * scale;
  const toY = (wz) => cy + (wz - pz) * scale;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = snap.mapId === 'forest' ? '#1a1d14' : '#161615';
  ctx.fillRect(0, 0, w, h);

  // Harbor ocean strip on Docks map
  if (typeof snap.waterNorthZ === 'number') {
    const wy = toY(snap.waterNorthZ);
    if (wy > 0) {
      ctx.fillStyle = '#26333a';
      ctx.fillRect(0, 0, w, wy);
    }
  }

  // District boundary box
  const b = snap.bounds;
  ctx.strokeStyle = 'rgba(150,60,50,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(toX(b.minX), toY(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);

  // Roads
  ctx.fillStyle = snap.mapId === 'forest' ? '#3d3527' : '#2e2d2b';
  for (const r of snap.roads) {
    ctx.fillRect(toX(r.minX), toY(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
  }

  // Buildings & climbable rooftops
  for (const bd of snap.buildings) {
    ctx.fillStyle = bd.roof ? '#6b665e' : '#4a4742';
    ctx.fillRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * scale, (bd.maxZ - bd.minZ) * scale);
    if (bd.roof) {
      ctx.strokeStyle = 'rgba(217,210,195,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * scale, (bd.maxZ - bd.minZ) * scale);
    }
  }

  // Ramps
  ctx.fillStyle = 'rgba(217,210,195,0.55)';
  for (const rm of snap.ramps) {
    ctx.fillRect(toX(rm.minX), toY(rm.minZ), (rm.maxX - rm.minX) * scale, (rm.maxZ - rm.minZ) * scale);
  }

  // Loot pickups
  for (const p of snap.pickups) {
    ctx.fillStyle = p.kind === 'heal' ? '#a9b884' : p.kind === 'boost' ? '#d99a3a' : '#8fa3ad';
    ctx.fillRect(toX(p.x) - 2, toY(p.z) - 2, 4, 4);
  }

  // Evac Beacons (clamped slightly inside radar ring if far)
  for (const bc of snap.beacons) {
    let bx = toX(bc.x);
    let by = toY(bc.z);
    const d = Math.hypot(bx - cx, by - cy);
    if (d > cx - 8) {
      bx = cx + ((bx - cx) / d) * (cx - 8);
      by = cy + ((by - cy) / d) * (cy - 8);
    }
    const col = bc.state === 'online' ? '#a9b884' : bc.state === 'charging' ? '#d23c2c' : '#d99a3a';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#161615';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Evac Helipad LZ
  let lx = toX(snap.lz.x);
  let ly = toY(snap.lz.z);
  const ld = Math.hypot(lx - cx, ly - cy);
  if (ld > cx - 9) {
    lx = cx + ((lx - cx) / ld) * (cx - 9);
    ly = cy + ((ly - cy) / ld) * (cy - 9);
  }
  ctx.fillStyle = snap.lzActive ? '#a9b884' : 'rgba(169,184,132,0.45)';
  ctx.beginPath();
  ctx.arc(lx, ly, snap.lzActive ? 7 : 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#12140c';
  ctx.font = '900 9px "Barlow Semi Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', lx, ly + 0.5);

  // Zombies
  ctx.fillStyle = '#c2372b';
  for (const z of snap.zombies) {
    const zx = toX(z.x);
    const zy = toY(z.z);
    if (zx < 2 || zx > w - 2 || zy < 2 || zy > h - 2) continue;
    ctx.beginPath();
    ctx.arc(zx, zy, z.type === 'brute' ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Teammates / other actors
  for (const a of snap.actors) {
    ctx.fillStyle = a.role === 'zombie' ? '#c2372b' : '#d9d2c3';
    ctx.beginPath();
    ctx.arc(toX(a.x), toY(a.z), 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player directional arrow + vision cone
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-snap.player.yaw);
  ctx.fillStyle = 'rgba(255,240,214,0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-12, -26);
  ctx.lineTo(12, -26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = snap.player.role === 'zombie' ? '#a9b884' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle North label
  ctx.fillStyle = 'rgba(190,184,172,0.85)';
  ctx.font = '800 9px "Barlow Semi Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, 9);
}

function drawFullMap(snap) {
  const cv = $('fullMapCanvas');
  if (!cv || !snap || !snap.player) return;
  $('fmTitle').textContent = (snap.mapName || 'DISTRICT MAP').toUpperCase();
  const ctx = cv.getContext('2d');
  const w = cv.width;
  const h = cv.height;
  const b = snap.bounds;
  const pad = 22;
  const spanX = b.maxX - b.minX;
  const spanZ = b.maxZ - b.minZ;
  const sx = (w - pad * 2) / spanX;
  const sy = (h - pad * 2) / spanZ;
  const toX = (wx) => pad + (wx - b.minX) * sx;
  const toY = (wz) => pad + (wz - b.minZ) * sy;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = snap.mapId === 'forest' ? '#1a1d14' : '#161615';
  ctx.fillRect(0, 0, w, h);

  if (typeof snap.waterNorthZ === 'number') {
    ctx.fillStyle = '#26333a';
    ctx.fillRect(0, 0, w, pad);
    ctx.fillStyle = '#7f929a';
    ctx.font = '800 10px "Barlow Semi Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HARBOR WATERFRONT', w / 2, pad / 2 + 3);
  }

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(190,184,172,0.07)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gx = pad + (i * (w - pad * 2)) / 4;
    const gy = pad + (i * (h - pad * 2)) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, pad);
    ctx.lineTo(gx, h - pad);
    ctx.moveTo(pad, gy);
    ctx.lineTo(w - pad, gy);
    ctx.stroke();
  }

  // Quarantine perimeter
  ctx.strokeStyle = 'rgba(150,60,50,0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // Roads
  ctx.fillStyle = snap.mapId === 'forest' ? '#3d3527' : '#2e2d2b';
  for (const r of snap.roads) {
    ctx.fillRect(toX(r.minX), toY(r.minZ), (r.maxX - r.minX) * sx, (r.maxZ - r.minZ) * sy);
  }

  // Buildings & rooftop decks
  for (const bd of snap.buildings) {
    ctx.fillStyle = bd.roof ? '#6b665e' : '#4a4742';
    ctx.fillRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * sx, (bd.maxZ - bd.minZ) * sy);
    if (bd.roof) {
      ctx.strokeStyle = 'rgba(217,210,195,0.6)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * sx, (bd.maxZ - bd.minZ) * sy);
    }
  }

  // Ramps
  ctx.fillStyle = 'rgba(217,210,195,0.6)';
  for (const rm of snap.ramps) {
    ctx.fillRect(toX(rm.minX), toY(rm.minZ), (rm.maxX - rm.minX) * sx, (rm.maxZ - rm.minZ) * sy);
  }

  // Pickups
  for (const p of snap.pickups) {
    ctx.fillStyle = p.kind === 'heal' ? '#a9b884' : p.kind === 'boost' ? '#d99a3a' : '#8fa3ad';
    ctx.fillRect(toX(p.x) - 3, toY(p.z) - 3, 6, 6);
  }

  // Beacons + labels
  ctx.font = '800 10px "Barlow Semi Condensed", sans-serif';
  ctx.textAlign = 'center';
  for (const bc of snap.beacons) {
    const bx = toX(bc.x);
    const by = toY(bc.z);
    const col = bc.state === 'online' ? '#a9b884' : bc.state === 'charging' ? '#d23c2c' : '#d99a3a';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1eee7';
    ctx.fillText(bc.label || `B${bc.id + 1}`, bx, by - 11);
  }

  // Evac Helipad LZ
  const lx = toX(snap.lz.x);
  const ly = toY(snap.lz.z);
  ctx.fillStyle = snap.lzActive ? '#a9b884' : 'rgba(169,184,132,0.55)';
  ctx.beginPath();
  ctx.arc(lx, ly, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#12140c';
  ctx.font = '900 11px "Barlow Semi Condensed", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', lx, ly + 0.5);
  ctx.fillStyle = '#b9c49b';
  ctx.font = '800 10px "Barlow Semi Condensed", sans-serif';
  ctx.fillText('EVAC LZ', lx, ly - 15);

  // Zombies & Squad
  ctx.fillStyle = '#c2372b';
  for (const z of snap.zombies) {
    ctx.beginPath();
    ctx.arc(toX(z.x), toY(z.z), z.type === 'brute' ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const a of snap.actors) {
    ctx.fillStyle = a.role === 'zombie' ? '#c2372b' : '#d9d2c3';
    ctx.beginPath();
    ctx.arc(toX(a.x), toY(a.z), 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player arrow
  const px = toX(snap.player.x);
  const py = toY(snap.player.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-snap.player.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const game = new Game($('stage'), {
  onToast: toast,
  onBanner: showBanner,
  onKillFeed: pushKillFeed,
  onHitmarker: showHitmarker,
  onHurtDir: showHurtDir,
  onFloatText: spawnFloatText,
  onScope(on) {
    $('scopeOverlay').hidden = !on;
  },
  onPointerLock(locked) {
    $('aimHint').hidden =
      locked ||
      touchMode ||
      innerWidth < 760 ||
      game.mode !== 'match' ||
      game.paused ||
      fullMapOpen ||
      game.stagePhase === 'over';
  },
  onToggleFullMap: () => toggleFullMap(),
  onLockLost() {
    lockLostAt = performance.now();
    openPause();
  },
  onDanger(intensity) {
    put('danger', Math.round(intensity * 40) / 40, (v) => {
      $('dangerVignette').style.boxShadow =
        v > 0
          ? `inset 0 0 ${70 + v * 60}px rgba(120,10,6,${(v * 0.52).toFixed(2)})`
          : 'inset 0 0 120px rgba(120,10,6,0)';
    });
  },
  onInfected(on) {
    $('infectVignette').hidden = !on;
  },
  onSend(msg) {
    if (net.connected) net.send(msg);
  },
  onHud(h) {
    for (const b of h.beacons) {
      put(`pip${b.id}`, `${b.state}${b.pct}`, () => {
        const sp = document.querySelector(`#hStagePips [data-b="${b.id}"]`);
        sp.textContent = b.state === 'online' ? '✓' : b.state === 'charging' ? `${b.pct}%` : `B${b.id + 1}`;
        sp.classList.toggle('done', b.state === 'online');
        sp.classList.toggle('charging', b.state === 'charging');
        sp.classList.toggle('active', b.state === 'charging');
      });
    }
    put('lz', h.stagePhase, (ph) => {
      const lzPip = document.querySelector('#hStagePips [data-lz]');
      lzPip.classList.toggle('done', ph === 'extract' || ph === 'over');
      lzPip.classList.toggle('active', ph === 'extract');
    });
    text(
      'hObj',
      h.stagePhase === 'start'
        ? 'GET READY'
        : h.escaped
          ? 'ESCAPED!'
          : h.stagePhase === 'extract'
            ? h.role === 'zombie'
              ? 'STOP THE EVAC'
              : 'REACH EVAC LZ'
            : h.stagePhase === 'over'
              ? 'EVAC COMPLETE'
              : `BEACONS ${h.beaconsOnline}/3`,
    );
    text('hTimer', h.stagePhase === 'start' || h.stagePhase === 'extract' ? fmtClock(h.timer) : '');
    text('hCompass', h.nearestObj ? `${h.nearestObj.label} · ${h.bearing.dist}m ${h.bearing.cardinal}` : '');
    text('hHumans', h.humansAlive + h.extracted);
    text('hZombies', h.zombiesAlive);
    width('hHpFill', Math.max(0, Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100)));
    text('hHpVal', h.hp);
    width('hStFill', h.stamina);
    text('hStVal', h.boostT > 0 ? `${h.boostT}s` : h.stamina);
    hide('overchargePill', !(h.overchargeT > 0 && h.role === 'human'));
    if (h.overchargeT > 0) text('hOverVal', `${h.overchargeT}s`);
    // aboard the chopper there is nothing left to aim or press
    cls('hud', 'spectating', h.escaped);
    cls('crosshair', 'spectating', h.escaped);

    const isZ = h.role === 'zombie';
    hide('hHumanBar', isZ);
    hide('hZombieBar', !isZ);
    if (!isZ) {
      cls('wSmg', 'active', h.weapon === 'smg');
      cls('wShot', 'active', h.weapon === 'shotgun');
      cls('wRifle', 'active', h.weapon === 'rifle');
      cls('wFlash', 'active', h.flashlight);
      html('wCryo', h.cryoCool > 0 ? `<b>G</b> ${h.cryoCool}s` : '<b>G</b> Cryo');
      off('wCryo', h.cryoCool > 0);
      text('hAmmo', h.reloading ? '...' : h.ammo);
      text('hMag', `/${h.mag}`);
    } else {
      html('zRage', h.rageCool > 0 ? `<b>Q</b> ${h.rageCool}s` : '<b>Q</b> Rage Surge');
      off('zRage', h.rageCool > 0);
      text(
        'zTip',
        padMode
          ? 'RT Slash · A Leap · B Rage'
          : touchMode
            ? 'Hold SLASH · RAGE · LEAP'
            : 'LMB Slash · Space Leap',
      );
    }
    if (touchMode) {
      text('bFireTouch', isZ ? 'SLASH' : 'FIRE');
      cls('bFireTouch', 'zMode', isZ);
      text('bJumpTouch', isZ ? 'LEAP' : 'JUMP');
      cls('bCryoTouch', 'zMode', isZ);
      const cool = isZ ? h.rageCool : h.cryoCool;
      text('bCryoTouch', cool > 0 ? `${cool}s` : isZ ? 'RAGE' : 'CRYO');
      off('bCryoTouch', cool > 0);
      hide('bReloadTouch', isZ);
      cls('bReloadTouch', 'reloading', h.reloading);
      hide('bAdsTouch', isZ || h.weapon !== 'rifle');
      cls('bAdsTouch', 'active', game.adsHeld);
    }
    hide('reloadRing', !h.reloading);
    if (h.reloading)
      $('reloadRing').querySelector('circle').style.strokeDashoffset = String(94.25 * (1 - h.reloadRatio));
    renderWaypoints($('hud').hidden ? [] : h.waypoints);
    if (h.minimap) {
      drawMinimap(h.minimap);
      if (fullMapOpen) drawFullMap(h.minimap);
    }
  },
  onRoundOver(res) {
    $('crosshair').hidden = true;
    $('infectVignette').hidden = true;
    $('rTitle').textContent = res.winner === 'humans' ? 'EVACUATED!' : 'OVERRUN!';
    $('rSub').textContent = `${res.reason} · ${res.rank}`;
    $('rBadges').innerHTML = [
      `<span class="badge">${res.points} pts</span>`,
      res.role === 'zombie'
        ? `<span class="badge">${res.infections} Infected</span>`
        : `<span class="badge">${res.kills} Kills · ${res.dmgDealt} Dmg</span>`,
      `<span class="badge">Beacons ${res.beaconsOnline}/3</span>`,
    ].join('');
    $('rTable').innerHTML =
      '<thead><tr><th>Player</th><th>Role</th><th>Status</th><th>HP</th></tr></thead><tbody>' +
      res.rows
        .map(
          (r) =>
            `<tr><td>${esc(r.name)}</td><td>${r.role === 'zombie' ? 'Zombie' : 'Survivor'}</td><td>${
              r.escaped
                ? '<span style="color:#a9b884">Escaped!</span>'
                : r.role === 'zombie'
                  ? r.hp <= 0
                    ? '<span style="color:#d99a3a">Downed</span>'
                    : '<span style="color:#c2372b">Infected</span>'
                  : 'Left behind'
            }</td><td>${r.hp}</td></tr>`,
        )
        .join('') +
      '</tbody>';
    $('rAgain').textContent = res.online && !net.isHost ? 'Back to room' : 'Play again';
    showScreen('results');
  },
});

const net = new Net({
  onWelcome() {
    renderRoom();
  },
  onJoin() {
    renderRoom();
  },
  onLeave(msg) {
    inTurn(() => game.playerLeft(msg.id));
    renderRoom();
  },
  onError(msg) {
    room.err = msg;
    renderRoom();
  },
  onClose() {
    room.err = 'You were disconnected from the room.';
    inTurn(() => {
      if (game.mode === 'match' && game.isOnline && !game.finished)
        toast('Connection lost. You are on your own!');
      game.goSolo();
    });
    renderRoom();
  },
  onMsg(from, m) {
    if (m.t === 'quit') {
      inTurn(() => game.playerLeft(from));
    } else if (m.t === 'start') {
      // only the room's host starts a round, and only with this player in it
      if (from !== net.hostId || !Array.isArray(m.players)) return;
      const list = m.players
        .filter((p) => p && typeof p.id === 'string' && (p.id === net.id || net.peers.has(p.id)))
        .slice(0, 8);
      if (!list.some((p) => p.id === net.id)) return;
      launch({
        online: true,
        isHost: false,
        localId: net.id,
        mapId: m.mapId,
        diff: m.diff,
        players: list.map((p) => ({
          id: p.id,
          name: cleanName(p.name) || 'Runner',
          role: 'human',
          kind: p.id === net.id ? 'local' : 'remote',
        })),
      });
    } else {
      inTurn(() => game.applyNetMsg(from, m));
    }
  },
});

/* ---------- Dynamic Setup ---------- */
const soloMaps = $('soloMaps');
MAPS_META.forEach((m) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mapCard${m.id === soloCfg.mapId ? ' sel' : ''}`;
  b.innerHTML = `<img src="assets/maps/${m.id}.jpg" alt="" width="480" height="240" loading="lazy" /><span><b>${esc(m.name)}</b><small>${esc(m.blurb)}</small></span>`;
  b.onclick = () => {
    sfx.click();
    soloCfg.mapId = m.id;
    soloMaps.querySelectorAll('.mapCard').forEach((c) => c.classList.remove('sel'));
    b.classList.add('sel');
  };
  soloMaps.appendChild(b);
});

document.querySelectorAll('[data-solo]').forEach((seg) => {
  const k = seg.dataset.solo;
  seg.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      sfx.click();
      soloCfg[k] = b.dataset.v;
      seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    };
  });
});

document.querySelectorAll('[data-go]').forEach((b) => {
  b.onclick = () => {
    unlockAudio();
    sfx.click();
    showScreen(b.dataset.go);
  };
});

$('bSolo').onclick = () => {
  unlockAudio();
  sfx.click();
  showScreen('solo');
};
$('bOnline').onclick = () => {
  unlockAudio();
  sfx.click();
  showScreen('online');
  renderRoom();
};
$('bHow').onclick = () => {
  unlockAudio();
  sfx.click();
  showScreen('how');
};
$('bStartSolo').onclick = () => {
  unlockAudio();
  sfx.click();
  startSolo();
};

/**
 * Into a match: the loading picture first, then (once it is on the screen) the building, which holds everything up for a
 * moment. What the room says meanwhile waits its turn.
 */
let queue = null;
const inTurn = (fn) => (queue ? queue.push(fn) : fn());
function launch(cfg, lock) {
  if (queue) return;
  queue = [];
  const map = MAPS_META.find((m) => m.id === cfg.mapId) || MAPS_META[0];
  $('ldMap').textContent = map.name;
  $('ldPic').src = `assets/maps/${map.id}.jpg`;
  showScreen('loading');
  setTimeout(async () => {
    try {
      await game.startMatch(cfg);
      const waiting = queue;
      queue = null;
      showScreen(null);
      if (lock) game.tryPointerLock();
      for (const fn of waiting) fn();
    } catch (e) {
      console.error(e);
      queue = null;
      game.leaveMatch();
      showScreen('home');
      toast('That did not start. Please try again.');
    }
  }, 90);
}

function startSolo() {
  const players = [{ id: 'me', name: save.name || 'You', role: soloCfg.role, kind: 'local' }];
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < 4; i++) {
    players.push({ id: `bot${i}`, name: names[i % names.length], role: 'human', kind: 'bot' });
  }
  launch(
    {
      online: false,
      isHost: true,
      localId: 'me',
      mapId: soloCfg.mapId,
      diff: soloCfg.diff,
      seed: Number.isFinite(urlSeed) ? urlSeed : null,
      players,
    },
    true,
  );
}

function renderRoom() {
  $('onJoin').hidden = net.connected;
  $('onRoom').hidden = !net.connected;
  $('onErr').textContent = room.err || '';
  if (!net.connected) return;
  $('onRoomCode').textContent = room.code;
  const list = [
    `${esc(save.name || 'Runner')} (you${net.isHost ? ' · host' : ''})`,
    ...[...net.peers.values()].map((n) => esc(n)),
  ];
  $('onPlayers').innerHTML = list.map((n) => `<li>${n}</li>`).join('');
  $('onHostOpts').hidden = !net.isHost;
  $('onWait').textContent = net.isHost
    ? 'Share the room code with up to 7 friends.'
    : 'Waiting for host to launch evacuation...';
}

$('onName').value = save.name || '';
$('onName').onchange = () => {
  save.name = cleanName($('onName').value) || 'Runner';
  persist();
};
$('onCreate').onclick = () => {
  unlockAudio();
  room.err = '';
  room.code = newCode();
  net.connect(room.code, save.name || 'Runner');
};
$('onJoinBtn').onclick = () => {
  unlockAudio();
  const c = cleanCode($('onCode').value);
  if (c.length < 4) {
    room.err = 'Enter a valid room code.';
    return renderRoom();
  }
  room.err = '';
  room.code = c;
  net.connect(c, save.name || 'Runner');
};
$('onShare').onclick = async () => {
  const link = `${location.origin}${location.pathname}?room=${room.code}`;
  if (navigator.share && touchMode) {
    try {
      await navigator.share({ title: 'Dead Sprint', text: 'Escape the horde with me!', url: link });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(link);
    toast(`Room link copied: ${room.code}`);
  } catch {
    prompt('Copy this link:', link);
  }
};
$('onStart').onclick = () => {
  if (!net.isHost) return;
  const players = [{ id: net.id, name: save.name || 'Runner', role: 'human' }];
  for (const [id, name] of net.peers.entries()) players.push({ id, name, role: 'human' });
  const msg = { t: 'start', mapId: $('onMap').value, diff: $('onDiff').value, players };
  net.send(msg);
  launch(
    {
      online: true,
      isHost: true,
      localId: net.id,
      mapId: msg.mapId,
      diff: msg.diff,
      players: players.map((p) => ({ ...p, kind: p.id === net.id ? 'local' : 'remote' })),
    },
    true,
  );
};
$('onLeave').onclick = () => {
  net.close();
  renderRoom();
};
$('onBack').onclick = () => {
  net.close();
  showScreen('home');
};

/* ---------- Pause Settings & HUD Buttons ---------- */
game.setSensitivity(save.settings.sens ?? 1.0);
$('pVol').value = String(save.settings.sound ?? 0.7);
$('pSens').value = String(save.settings.sens ?? 1.0);
$('pVol').oninput = () => {
  save.settings.sound = parseFloat($('pVol').value);
  setVolume(save.settings.sound);
  persist();
};
$('pSens').oninput = () => {
  save.settings.sens = parseFloat($('pSens').value);
  game.setSensitivity(save.settings.sens);
  persist();
};
$('bPause').onclick = openPause;
$('pResume').onclick = resume;
function quitMatch() {
  // the others carry on without this player (whoever is next runs the horde if it was us)
  if (net.connected && game.isOnline && !game.finished) net.send({ t: 'quit' });
  game.leaveMatch();
  showScreen(net.connected ? 'online' : 'home');
  if (net.connected) renderRoom();
}
$('pQuit').onclick = quitMatch;
$('rMenu').onclick = quitMatch;
$('rAgain').onclick = () => {
  if (!net.connected) return startSolo();
  if (net.isHost) return $('onStart').click();
  // a guest waits in the room for the host (this used to start a solo game on the side)
  quitMatch();
  toast('Waiting for the host to start the next round');
};
$('wSmg').onclick = () => game.switchWeapon('smg');
$('wShot').onclick = () => game.switchWeapon('shotgun');
$('wRifle').onclick = () => game.switchWeapon('rifle');
$('wCryo').onclick = () => game.throwCryo();
$('wFlash').onclick = () => game.toggleFlashlight();
$('zRage').onclick = () => game.triggerRage();
$('bFullMap').onclick = () => toggleFullMap(true);
$('minimap').onclick = () => toggleFullMap(true);
$('fmClose').onclick = () => toggleFullMap(false);

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && game.mode === 'match' && game.stagePhase !== 'over') {
    if (fullMapOpen) {
      toggleFullMap(false);
      return;
    }
    // (letting go of the mouse has just paused it: some browsers send the Esc key as well)
    if (performance.now() - lockLostAt < 300) return;
    if (!game.paused) openPause();
    else resume();
  }
});

let lockLostAt = -1e9;
function openPause() {
  if (game.mode !== 'match' || game.finished) return;
  game.setPaused(true);
  $('pauseTitle').textContent = game.isOnline ? 'Menu' : 'Paused';
  $('pauseNote').hidden = !game.isOnline;
  showScreen('pause');
}
function resume() {
  game.setPaused(false);
  showScreen(null);
  game.tryPointerLock();
}

// Pro Multi-Touch Mobile FPS Controls (strict pointerId separation + aim-while-firing + auto-sprint)
let joyPtrId = null;
let joyCenter = { x: 0, y: 0 };
let lookPtrId = null;
let lookLast = { x: 0, y: 0 };
let firePtrId = null;
let fireLast = { x: 0, y: 0 };

function resetTouchUi() {
  joyPtrId = null;
  lookPtrId = null;
  firePtrId = null;
  const base = $('joyBase');
  const knob = $('joyKnob');
  if (base) {
    base.classList.remove('active', 'sprinting');
    base.style.transform = '';
  }
  if (knob) knob.style.transform = '';
  $('bFireTouch')?.classList.remove('pressed');
  game.clearInputs();
}

function applyTouchMode(on) {
  touchMode = !!on;
  document.body.classList.toggle('touch-mode', touchMode);
  $('touchPad').hidden = !touchMode;
  $('fmClose').textContent = touchMode ? 'Close' : 'Close (M)';
  if (!touchMode) resetTouchUi();
  game.setTouchMode(touchMode);
  if (touchMode) $('aimHint').hidden = true;
}

{
  const touchPad = $('touchPad');
  const lookZone = $('touchLookZone');
  const leftZone = $('touchLeftZone');
  const joyBase = $('joyBase');
  const joyKnob = $('joyKnob');
  const fireBtn = $('bFireTouch');
  const jumpBtn = $('bJumpTouch');
  const cryoBtn = $('bCryoTouch');
  const reloadBtn = $('bReloadTouch');
  const adsBtn = $('bAdsTouch');

  touchPad.addEventListener('contextmenu', (e) => e.preventDefault());

  // 1. Left Thumbstick (floating within left zone, circular clamp, auto-sprint on full forward tilt)
  const MAX_JOY_R = 40;
  const updateJoyFromPoint = (clientX, clientY) => {
    let dx = clientX - joyCenter.x;
    let dy = clientY - joyCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_JOY_R) {
      dx = (dx / dist) * MAX_JOY_R;
      dy = (dy / dist) * MAX_JOY_R;
    }
    joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const nx = dx / MAX_JOY_R;
    const ny = dy / MAX_JOY_R;
    const mag = Math.hypot(nx, ny);
    const sprinting = mag > 0.78 && ny < -0.55;
    joyBase.classList.toggle('sprinting', sprinting);
    game.setMoveStick(nx, ny, sprinting);
  };

  leftZone.addEventListener('pointerdown', (e) => {
    if (joyPtrId !== null) return;
    e.stopPropagation();
    e.preventDefault();
    joyPtrId = e.pointerId;
    leftZone.setPointerCapture?.(e.pointerId);
    const br = joyBase.getBoundingClientRect();
    const restCx = br.left + br.width / 2;
    const restCy = br.top + br.height / 2;
    // Allow subtle floating shift toward where the thumb lands while keeping stick inside zone
    const shiftX = Math.max(-28, Math.min(34, e.clientX - restCx));
    const shiftY = Math.max(-34, Math.min(24, e.clientY - restCy));
    joyBase.style.transform = `translate(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px)`;
    joyBase.classList.add('active');
    joyCenter = { x: restCx + shiftX, y: restCy + shiftY };
    updateJoyFromPoint(e.clientX, e.clientY);
  });

  leftZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPtrId) return;
    e.preventDefault();
    updateJoyFromPoint(e.clientX, e.clientY);
  });

  const endJoy = (e) => {
    if (e && e.pointerId !== joyPtrId) return;
    joyPtrId = null;
    joyBase.classList.remove('active', 'sprinting');
    joyBase.style.transform = '';
    joyKnob.style.transform = '';
    game.setMoveStick(0, 0, false);
  };
  leftZone.addEventListener('pointerup', endJoy);
  leftZone.addEventListener('pointercancel', endJoy);
  leftZone.addEventListener('lostpointercapture', endJoy);

  // 2. Open-Screen Camera Look Pad (smooth drag aiming, NEVER shoots bullets!)
  lookZone.addEventListener('pointerdown', (e) => {
    if (lookPtrId !== null) return;
    e.preventDefault();
    lookPtrId = e.pointerId;
    lookLast = { x: e.clientX, y: e.clientY };
    lookZone.setPointerCapture?.(e.pointerId);
  });

  lookZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookPtrId) return;
    e.preventDefault();
    const dx = e.clientX - lookLast.x;
    const dy = e.clientY - lookLast.y;
    lookLast = { x: e.clientX, y: e.clientY };
    game.applyLookDelta(dx, dy, 1.0);
  });

  const endLook = (e) => {
    if (e && e.pointerId !== lookPtrId) return;
    lookPtrId = null;
  };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', endLook);
  lookZone.addEventListener('lostpointercapture', endLook);

  // 3. Right-Thumb FIRE / SLASH Button (supports simultaneous aim-while-firing!)
  fireBtn.addEventListener('pointerdown', (e) => {
    if (firePtrId !== null) return;
    e.stopPropagation();
    e.preventDefault();
    firePtrId = e.pointerId;
    fireLast = { x: e.clientX, y: e.clientY };
    fireBtn.setPointerCapture?.(e.pointerId);
    fireBtn.classList.add('pressed');
    game.setFiring(true);
  });

  fireBtn.addEventListener('pointermove', (e) => {
    if (e.pointerId !== firePtrId) return;
    e.preventDefault();
    const dx = e.clientX - fireLast.x;
    const dy = e.clientY - fireLast.y;
    fireLast = { x: e.clientX, y: e.clientY };
    game.applyLookDelta(dx, dy, 0.85);
  });

  const endFire = (e) => {
    if (e && e.pointerId !== firePtrId) return;
    firePtrId = null;
    fireBtn.classList.remove('pressed');
    game.setFiring(false);
  };
  fireBtn.addEventListener('pointerup', endFire);
  fireBtn.addEventListener('pointercancel', endFire);
  fireBtn.addEventListener('lostpointercapture', endFire);

  // 4. Instant-response Action Arc Buttons (Jump/Leap, Cryo/Rage, Reload, Rifle Scope)
  jumpBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    game.jump();
  });
  cryoBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const me = game.getLocal();
    if (me && me.role === 'zombie') game.triggerRage();
    else game.throwCryo();
  });
  reloadBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    game.startReload();
  });
  adsBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    game.toggleAds();
  });

  // Touch controls come up on a touch, and go again when a real mouse is used, on devices with both
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' && !touchMode) applyTouchMode(true);
      else if (e.pointerType === 'mouse' && touchMode && !urlForceTouch) applyTouchMode(false);
    },
    { passive: true, capture: true },
  );
  addEventListener('blur', resetTouchUi);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetTouchUi();
  });
  applyTouchMode(touchMode);
}

/* ---------- Controller ----------
   In a match: left stick moves (L3 or full forward sprints), right stick looks, RT fires or slashes, LT scopes,
   LB / RB change weapon, A jumps, B cryo grenade or rage, X reloads, Y flashlight, View the map, Menu pauses.
   In the menus: D-pad or left stick moves, A presses, B goes back. */
let padMode = false;
{
  const dead = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
  const GUNS = ['smg', 'shotgun', 'rifle'];
  let prev = null;
  let running = false;
  let last = 0;
  let stick = false; // the pad is what is holding the move stick
  let trig = false;
  let nextMove = 0;

  const items = () =>
    [...document.querySelectorAll('.screen:not([hidden]) :is(button, a, input, select)')].filter(
      (el) => !el.disabled && el.offsetParent,
    );
  function moveFocus(dx, dy) {
    const all = items();
    const cur = all.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) return (all.find((el) => el.classList.contains('hot')) || all[0])?.focus();
    // a slider under the cursor takes left and right for itself
    if (dx && cur.type === 'range') {
      cur.value = String(+cur.value + dx * +cur.step);
      return cur.dispatchEvent(new Event('input'));
    }
    if (dx && cur.tagName === 'SELECT') {
      cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx));
      return;
    }
    const a = cur.getBoundingClientRect();
    let best = null;
    let bs = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2 - (a.left + a.width / 2);
      const ey = r.top + r.height / 2 - (a.top + a.height / 2);
      const along = dx ? ex * dx : ey * dy;
      if (along < 4) continue;
      const score = along + Math.abs(dx ? ey : ex) * 2.2;
      if (score < bs) {
        bs = score;
        best = el;
      }
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  }
  function back() {
    if (fullMapOpen) toggleFullMap(false);
    else if (!$('pause').hidden) resume();
    else if (!$('results').hidden) quitMatch();
    else if (!$('online').hidden) $('onBack').click();
    else if (!$('solo').hidden || !$('how').hidden) showScreen('home');
  }
  function poll(now) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    const g = pads.find((p) => p && p.connected && p.buttons.length >= 10);
    if (!g) {
      if (stick) game.setMoveStick(0, 0, false);
      if (trig) game.setFiring(false);
      stick = trig = running = padMode = false;
      prev = null;
      return;
    }
    requestAnimationFrame(poll);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const down = (i) => !!g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.4);
    const cur = g.buttons.map((_, i) => down(i));
    // a button already held when the controller is first seen is not a press
    if (!prev) prev = cur;
    const hit = (i) => cur[i] && !prev[i];
    const lx = dead(g.axes[0] || 0);
    const ly = dead(g.axes[1] || 0);
    const rx = dead(g.axes[2] || 0, 0.12);
    const ry = dead(g.axes[3] || 0, 0.12);
    if (cur.some(Boolean) || lx || ly || rx || ry) padMode = true;

    const playing = game.mode === 'match' && !game.paused && !game.finished;
    if (playing && !fullMapOpen) {
      const me = game.getLocal();
      const zombie = me?.role === 'zombie';
      if (lx || ly || stick) {
        const sprint = down(10) || (Math.hypot(lx, ly) > 0.92 && ly < -0.6);
        game.setMoveStick(lx, ly, sprint);
        stick = !!(lx || ly);
      }
      // (squared, so a small push aims finely)
      if (rx || ry) game.applyLookDelta(rx * Math.abs(rx) * 620 * dt, ry * Math.abs(ry) * 480 * dt);
      if (cur[7] !== trig) {
        trig = cur[7];
        game.setFiring(trig);
      }
      if (cur[6] !== prev[6]) game.adsHeld = cur[6] && !zombie && game.weapon === 'rifle';
      if (hit(0)) game.jump();
      if (hit(1)) zombie ? game.triggerRage() : game.throwCryo();
      if (hit(2)) game.startReload();
      if (hit(3)) game.toggleFlashlight();
      if (hit(4) || hit(5))
        game.switchWeapon(GUNS[(GUNS.indexOf(game.weapon) + (hit(5) ? 1 : 2)) % GUNS.length]);
      if (hit(8)) toggleFullMap(true);
      if (hit(9)) openPause();
    } else {
      trig = stick = false;
      if (hit(1) || (fullMapOpen && (hit(8) || hit(0)))) back();
      else if (hit(9) && !$('pause').hidden) resume();
      else if (hit(0)) {
        const el = document.activeElement;
        if (items().includes(el)) el.click();
        else moveFocus(0, 1);
      } else {
        const dx = cur[15] || lx > 0.5 ? 1 : cur[14] || lx < -0.5 ? -1 : 0;
        const dy = cur[13] || ly > 0.5 ? 1 : cur[12] || ly < -0.5 ? -1 : 0;
        if (!dx && !dy) nextMove = 0;
        else if (now > nextMove) {
          moveFocus(dy ? 0 : dx, dy);
          nextMove = now + (nextMove ? 140 : 320);
        }
      }
    }
    prev = cur;
  }
  const start = () => {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(poll);
  };
  addEventListener('gamepadconnected', start);
  start();
}

if (DEV_HOST) {
  window.__GAME_DEBUG__ = {
    getState: () => ({ ...game.getDebugState(), errors: debugErrors.slice() }),
    game,
    net,
    errors: debugErrors,
  };
  const dbg = $('dbgOverlay');
  let dbgOn = urlDebug;
  dbg.hidden = !dbgOn;
  addEventListener('keydown', (e) => {
    if (e.key === 'F9') {
      dbgOn = !dbgOn;
      dbg.hidden = !dbgOn;
    }
  });
  setInterval(() => {
    if (!dbgOn) return;
    dbg.textContent = JSON.stringify({ ...game.getDebugState(), err: debugErrors.length }, null, 1);
  }, 220);
}

renderHomeStats();
const urlRoom = cleanCode(urlParams.get('room'));
if (urlRoom.length >= 4) {
  $('onCode').value = urlRoom;
  showScreen('online');
  room.code = urlRoom;
  net.connect(urlRoom, save.name || 'Runner');
}
