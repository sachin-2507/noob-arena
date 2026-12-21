// Chameleon Hide UI, lobby/online room wiring, Pose Wheel, Overlook popups, and Game controller.
import {
  MAPS_META,
  POSES,
  BOT_NAMES,
  newCode,
  cleanCode,
  cleanName,
  shuffle,
  BODY_TYPES,
  MODES,
  fmtClock,
  hexToRgb,
  rgbToHex,
  rgbToHsv,
  hsvToRgb,
} from './logic.js';
import { Game } from './game.js';
import { Net } from './net.js';
import { save, persist } from './store.js';
import { unlockAudio, setVolume, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
let touchMode = matchMedia('(pointer: coarse)').matches;
const SCREENS = ['home', 'solo', 'online', 'how', 'pause', 'results'];
const SWATCHES = [
  '#f5f5f5',
  '#a16207',
  '#cfc27a',
  '#475569',
  '#e63946',
  '#facc15',
  '#22c55e',
  '#22d3ee',
  '#2563eb',
  '#a855f7',
];

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
setVolume(save.settings.sound);

const soloCfg = {
  mapId: 'manor',
  mode: 'classic',
  role: 'chameleon',
  bodyType: 'standard',
  ammoLimit: 8,
  diff: 'normal',
  bots: 5,
};
const room = {
  code: '',
  opts: { mapId: 'manor', mode: 'classic', hideTime: 90, ammoLimit: 8, bots: true, hunterMode: 'random' },
  err: '',
  bodies: new Map(), // the body each friend picked
};

// The HUD is refreshed every frame: touch the page only when something really changed
const seen = new Map();
const put = (id, prop, v, set) => {
  const key = id + prop;
  if (seen.get(key) === v) return;
  seen.set(key, v);
  const el = $(id);
  if (el) set(el, v);
};
const text = (id, v) => put(id, 'text', String(v), (el, x) => (el.textContent = x));
const hide = (id, v) => put(id, 'hidden', !!v, (el, x) => (el.hidden = x));
const cls = (id, c, v) => put(id, c, !!v, (el, x) => el.classList.toggle(c, x));
const off = (id, v) => put(id, 'off', !!v, (el, x) => (el.disabled = x));
/** Key names mean nothing on a phone. */
const label = (name, key) => (touchMode ? name : `${name} (${key})`);

let toastTimer = 0;
function toast(msg, ms = 2400) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}

let overlookTimer = 0;
function showOverlook(delta, total, label = 'OVERLOOK', hunterName = '', fromClone = false) {
  const el = $('overlookPop');
  const text = hunterName
    ? fromClone
      ? `Clone in ${hunterName}'s Line of Sight +${delta}`
      : `In ${hunterName}'s Line of Sight +${delta}`
    : `+${delta} ${label}!`;
  el.textContent = text;
  el.hidden = false;
  $('hOverlook').textContent = String(total);
  clearTimeout(overlookTimer);
  overlookTimer = setTimeout(() => (el.hidden = true), 1100);

  const feed = $('overlookFeed');
  if (feed) {
    const line = document.createElement('div');
    line.className = 'ovLine';
    line.innerHTML = hunterName
      ? fromClone
        ? `Clone in ${esc(hunterName)}'s Line of Sight <b>+${delta}</b>`
        : `In ${esc(hunterName)}'s Line of Sight <b>+${delta}</b>`
      : `${esc(label)} <b>+${delta}</b>`;
    feed.appendChild(line);
    while (feed.children.length > 4) feed.firstChild.remove();
    setTimeout(() => {
      line.style.opacity = '0';
      setTimeout(() => line.remove(), 460);
    }, 2600);
  }
}

let bannerTimer = 0;
function showBanner(title, sub = '') {
  const el = $('eventBanner');
  if (!el) return;
  $('ebTitle').textContent = title;
  $('ebSub').textContent = sub;
  el.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (el.hidden = true), 2200);
}

let killFeedTimer = 0;
function showKillFeed(text) {
  const el = $('killFeed');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(killFeedTimer);
  killFeedTimer = setTimeout(() => (el.hidden = true), 2800);
}

const MODE_INFO = {
  classic: {
    title: 'Classic',
    desc: 'Paint yourself & hide. Survive until the timer hits zero.',
  },
  infection: {
    title: 'Infection',
    desc: 'If you get caught, you become a hunter. Hide until the end to win.',
  },
  double: {
    title: 'Double',
    desc: 'Everyone hides a painted decoy first — then everyone hunts!',
  },
  chicken: {
    title: 'Reverse Chicken',
    desc: 'Hunters memorize your disguise before the search begins.',
  },
};

const STICK_SVG = (color) =>
  `<svg viewBox="0 0 20 30" width="18" height="28" aria-hidden="true">` +
  `<circle cx="10" cy="5.5" r="3.4" fill="${color}"/>` +
  `<path d="M10 10v9M10 11.5L5.5 16M10 11.5l4.5 4.5M10 19l-4 8.5M10 19l4 8.5" ` +
  `stroke="${color}" stroke-width="2.7" stroke-linecap="round" fill="none"/></svg>`;

let lastRankSig = '';
let lastRankUpdate = 0;
let lastIconsSig = '';

function showScreen(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  hide('hud', id !== null);
  hide('rightToggles', !(id === null || id === 'results'));
  syncCrosshair();
  if (id === 'home') renderHomeStats();
}

/** While painting, the body stands in the middle of the space the panel leaves free. */
function fitPaintView() {
  const r = $('paintStudio').getBoundingClientRect();
  if (!r.width) return game.setViewShift(0, 0);
  if (r.width > innerWidth * 0.7) game.setViewShift(0, (r.top - innerHeight) / 2 + 14);
  else game.setViewShift(r.right / 2, 0);
}
addEventListener('resize', () => fitPaintView());

function syncCrosshair() {
  const hunting = game.mode === 'match' && game.phase === 'hunt' && game.getLocal()?.role === 'hunter';
  hide('crosshair', !hunting || $('hud').hidden || game.freeCam);
}

function renderHomeStats() {
  const st = save.stats;
  $('homeStats').textContent = st.rounds
    ? `${st.wins}W · ${st.rounds} rounds · Best ${st.bestBlend}%`
    : 'Free · 4 Modes · 4 Maps · 1–8 Players';
}

const DEV_HOST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const urlParams = new URLSearchParams(location.search);
const urlSeed = urlParams.has('seed') ? parseInt(urlParams.get('seed'), 10) : null;
const urlHuntTime =
  DEV_HOST && urlParams.has('huntTime') ? Math.max(5, parseInt(urlParams.get('huntTime'), 10)) : null;
const urlDebug = DEV_HOST && urlParams.has('debug');

const debugErrors = [];
const debugWarnings = [];
if (DEV_HOST) {
  const pushLog = (arr, args) => {
    try {
      arr.push(
        args
          .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a)))
          .join(' ')
          .slice(0, 280),
      );
      if (arr.length > 50) arr.shift();
    } catch {}
  };
  const origErr = console.error.bind(console);
  const origWarn = console.warn.bind(console);
  console.error = (...args) => {
    pushLog(debugErrors, args);
    origErr(...args);
  };
  console.warn = (...args) => {
    pushLog(debugWarnings, args);
    origWarn(...args);
  };
  addEventListener('error', (e) => pushLog(debugErrors, [`window.error: ${e.message}`]));
  addEventListener('unhandledrejection', (e) => pushLog(debugErrors, [`unhandledrejection: ${e.reason}`]));
}

let wheelH = 32;
let wheelS = 90;
let wheelV = 63;

function drawColorWheel() {
  const c = $('psWheel');
  if (!c) return;
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(cx, cy) - 2;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= r) {
        let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (ang < 0) ang += 360;
        const sat = (dist / r) * 100;
        const [rr, gg, bb] = hsvToRgb(ang, sat, 100);
        const i = (y * w + x) * 4;
        d[i] = rr;
        d[i + 1] = gg;
        d[i + 2] = bb;
        d[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  // Subtle dimming overlay based on V
  if (wheelV < 99) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${((100 - wheelV) / 100) * 0.72})`;
    ctx.fill();
  }
  // Picker ring
  const rad = (wheelH * Math.PI) / 180;
  const px = cx + Math.cos(rad) * (wheelS / 100) * r;
  const py = cy + Math.sin(rad) * (wheelS / 100) * r;
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawValBar() {
  const c = $('psValBar');
  if (!c) return;
  const ctx = c.getContext('2d');
  const [rr, gg, bb] = hsvToRgb(wheelH, wheelS, 100);
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, `rgb(${rr},${gg},${bb})`);
  grad.addColorStop(1, '#000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  const y = Math.round(((100 - wheelV) / 100) * (c.height - 2));
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, Math.max(0, y - 1), c.width, 3);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, Math.max(0, y - 1), c.width, 3);
}

function drawAlphaBar() {
  const c = $('psAlphaBar');
  if (!c) return;
  const ctx = c.getContext('2d');
  for (let y = 0; y < c.height; y += 6) {
    for (let x = 0; x < c.width; x += 6) {
      ctx.fillStyle = (Math.floor(x / 6) + Math.floor(y / 6)) % 2 ? '#64748b' : '#cbd5e1';
      ctx.fillRect(x, y, 6, 6);
    }
  }
  const [rr, gg, bb] = hsvToRgb(wheelH, wheelS, wheelV);
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, `rgba(${rr},${gg},${bb},1)`);
  grad.addColorStop(1, `rgba(${rr},${gg},${bb},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  const op = +$('psOpacity').value;
  const y = Math.round((1 - op) * (c.height - 2));
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, Math.max(0, y - 1), c.width, 3);
}

function updateColorReadouts(hex, rgb, hsv) {
  wheelH = hsv.h;
  wheelS = hsv.s;
  wheelV = hsv.v;
  $('psColor').value = hex;
  if ($('psHex')) $('psHex').value = hex.toUpperCase();
  if ($('psPreview')) $('psPreview').style.background = hex;
  if ($('psR')) $('psR').value = rgb[0];
  if ($('psG')) $('psG').value = rgb[1];
  if ($('psB')) $('psB').value = rgb[2];
  if ($('psRVal')) $('psRVal').textContent = (rgb[0] / 255).toFixed(2);
  if ($('psGVal')) $('psGVal').textContent = (rgb[1] / 255).toFixed(2);
  if ($('psBVal')) $('psBVal').textContent = (rgb[2] / 255).toFixed(2);
  $('psHue').value = hsv.h;
  $('psSat').value = hsv.s;
  $('psVal').value = hsv.v;
  if ($('psHueVal')) $('psHueVal').textContent = String(Math.round(hsv.h));
  if ($('psSatVal')) $('psSatVal').textContent = (hsv.s / 100).toFixed(2);
  if ($('psValVal')) $('psValVal').textContent = (hsv.v / 100).toFixed(2);
  drawColorWheel();
  drawValBar();
  drawAlphaBar();
}

function syncHsvFromHex(hex) {
  const rgb = hexToRgb(hex);
  const hsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
  updateColorReadouts(rgbToHex(rgb[0], rgb[1], rgb[2]), rgb, hsv);
}

function syncHexFromHsv() {
  const h = +$('psHue').value;
  const s = +$('psSat').value;
  const v = +$('psVal').value;
  const rgb = hsvToRgb(h, s, v);
  const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
  updateColorReadouts(hex, rgb, { h, s, v });
  game.setBrushColor(hex);
}

function syncFromRgb() {
  const r = +$('psR').value;
  const g = +$('psG').value;
  const b = +$('psB').value;
  const hex = rgbToHex(r, g, b);
  const hsv = rgbToHsv(r, g, b);
  updateColorReadouts(hex, [r, g, b], hsv);
  game.setBrushColor(hex);
}

/* ---------- Game instance ---------- */
const game = new Game($('stage'), {
  onToast: (t) => toast(t),
  onOverlook: (d, tot, lbl, hunterName, fromClone) => showOverlook(d, tot, lbl, hunterName, fromClone),
  onBanner: (title, sub) => showBanner(title, sub),
  onKillFeed: (txt) => showKillFeed(txt),
  onPhase(phase, role) {
    $('hPhase').textContent =
      phase === 'explore'
        ? 'Free Paint'
        : phase === 'hide'
          ? 'Until Search Starts'
          : phase === 'showcase'
            ? 'Reverse Chicken'
            : phase === 'hunt'
              ? 'Search Time'
              : 'Answer Check';
    $('hRoleBadge').textContent = role.toUpperCase();
    syncCrosshair();
    lastRankUpdate = 0;
  },
  onLockLost: () => openPause(),
  onPaintMode(on) {
    $('paintStudio').hidden = !on || game.camoCheck;
    if ($('paintVignette')) $('paintVignette').hidden = !on || game.camoCheck;
    if ($('paintKeyHints')) $('paintKeyHints').hidden = !on || game.camoCheck;
    text('bPaintToggle', on ? `✓ ${label('Done', 'F')}` : `🎨 ${label('Paint', 'F')}`);
    if (on) {
      drawColorWheel();
      drawValBar();
      drawAlphaBar();
    }
    document.body.classList.toggle('painting', on);
    // (upright phones have only the top half free: start further out)
    if (on && innerWidth < innerHeight && innerWidth <= 680) game.paintZoom = Math.max(game.paintZoom, 4.4);
    fitPaintView();
  },
  onSpaceDropper(on) {
    if ($('pkSpace')) $('pkSpace').classList.toggle('active', !!on);
  },
  onShadows(on) {
    if ($('psShadows')) {
      $('psShadows').classList.toggle('active', !!on);
      $('psShadows').textContent = on ? 'V Shadow: ON' : 'V Shadow: OFF';
    }
    if ($('pkShadow')) $('pkShadow').classList.toggle('on', !!on);
    if ($('pkShadowLbl')) $('pkShadowLbl').textContent = on ? 'Shadow ON' : 'Shadow OFF';
  },
  onPoseWheel(on) {
    hide('poseWheel', !on);
    const me = on && game.getLocal();
    if (me) game.cb.onTilt(me.rotY, me.tiltRoll || 0, me.tiltPitch || 0);
  },
  onGlow(on) {
    $('psGlow').classList.toggle('glowOn', on);
    $('psGlow').textContent = on ? '✨ Glow: ON' : '✨ Glow: OFF';
  },
  onScreenLock(on) {
    cls('bLock', 'active', on);
    text('bLock', on ? '🔒 LOCKED' : `🔒 ${label('Lock', 'R-Click')}`);
  },
  onCamoCheck(on) {
    $('paintStudio').hidden = on || !game.paintMode;
    if ($('paintVignette')) $('paintVignette').hidden = on || !game.paintMode;
    if ($('paintKeyHints')) $('paintKeyHints').hidden = on || !game.paintMode;
    $('bExitCamoCheck').hidden = !on;
    text('bExitCamoCheck', `← ${label('Back to Paint', 'C')}`);
    fitPaintView();
  },
  onBrushSize(sz) {
    $('psSize').value = sz;
    if ($('psSizeVal')) $('psSizeVal').textContent = String(Math.round(sz));
    if ($('pkSize')) $('pkSize').textContent = `Brush Size ${Math.round(sz)}`;
  },
  onRevealFocus(rev) {
    $('rRevealBar').hidden = !rev;
    if (rev) {
      $('rRevLabel').textContent =
        `${rev.index + 1}/${rev.count}: ${rev.name} (${rev.overlook} ov · ${rev.blend}%)`;
    }
  },
  onTool(tool) {
    document.querySelectorAll('.tBtn[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
  },
  onPose(poseId) {
    document.querySelectorAll('.poseBtn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pose === poseId);
    });
  },
  onTilt(rotY, rollDeg, pitchDeg) {
    const yawDeg = Math.round((((((rotY * 180) / Math.PI) % 360) + 540) % 360) - 180);
    if ($('pwYaw')) $('pwYaw').value = yawDeg;
    if ($('pwYawVal')) $('pwYawVal').textContent = `${yawDeg}°`;
    if ($('pwRoll')) $('pwRoll').value = Math.round(rollDeg);
    if ($('pwRollVal')) $('pwRollVal').textContent = `${Math.round(rollDeg)}°`;
    if ($('pwPitch')) $('pwPitch').value = Math.round(pitchDeg);
    if ($('pwPitchVal')) $('pwPitchVal').textContent = `${Math.round(pitchDeg)}°`;
  },
  onPickColor(sample) {
    syncHsvFromHex(sample.hex);
    $('psRough').value = sample.rough;
    $('psMetal').value = sample.metal;
    if ($('psRoughVal')) $('psRoughVal').textContent = Number(sample.rough).toFixed(1);
    if ($('psMetalVal')) $('psMetalVal').textContent = Number(sample.metal).toFixed(1);
  },
  onBlindfold(on) {
    hide('blindfold', !on);
  },
  onFinishReset(r, m, resetPat = true) {
    $('psRough').value = r;
    $('psMetal').value = m;
    if ($('psRoughVal')) $('psRoughVal').textContent = Number(r).toFixed(1);
    if ($('psMetalVal')) $('psMetalVal').textContent = Number(m).toFixed(1);
    if (resetPat) {
      document.querySelectorAll('.pBtn').forEach((x) => {
        x.classList.toggle('active', x.dataset.pat === 'solid');
      });
    }
  },
  onDanger(intensity) {
    $('dangerVignette').style.boxShadow =
      intensity > 0
        ? `inset 0 0 ${70 + intensity * 60}px rgba(244,63,94,${(intensity * 0.45).toFixed(2)})`
        : 'inset 0 0 110px rgba(244,63,94,0)';
  },
  onSend(msg) {
    if (net.connected) net.send(msg);
  },
  onHud(h) {
    const clk = h.phase === 'explore' ? '∞' : fmtClock(h.timer);
    text('hTimer', clk);
    text('bfTimer', clk);
    text('hAlive', `${h.alive}/${h.total}`);
    hide('bSkipHide', !h.canSkipHide);

    // Iconic white/red stick-figure icons
    const hiders = h.hiderIcons || [];
    const iconsSig = `${hiders.map((x) => (x.caught ? '0' : '1')).join('')}|${h.hunterCount || 0}`;
    if (iconsSig !== lastIconsSig) {
      lastIconsSig = iconsSig;
      $('hHiderIcons').innerHTML = hiders
        .map((x) => `<span class="stickFig${x.caught ? ' caught' : ''}">${STICK_SVG('#ffffff')}</span>`)
        .join('');
      $('hHunterIcons').innerHTML = Array.from(
        { length: h.hunterCount || 0 },
        () => `<span class="stickFig">${STICK_SVG('#ff2e55')}</span>`,
      ).join('');
    }

    // Bottom-right Mode Badge (role-aware)
    const mInfo = MODE_INFO[h.matchMode] || MODE_INFO.classic;
    text('mbTitle', h.phase === 'explore' ? 'Free Paint' : mInfo.title);
    text(
      'mbDesc',
      h.phase === 'explore'
        ? 'No hunters, no clock. Try out paint, poses and hiding places.'
        : h.role === 'hunter' && h.matchMode !== 'double'
          ? 'Check every prop, wall and ceiling. Find them all before 0:00.'
          : mInfo.desc,
    );

    // Missed-Spot Ranking (top-left during Hunt when Paint Studio closed): a new look every three seconds
    const showMr = h.phase === 'hunt' && !h.paintMode && (h.missedRank || []).length > 0;
    hide('missedRank', !showMr);
    if (showMr) {
      const now = performance.now();
      const sig = `${h.missedRank.filter((r) => r.caught).length}/${h.missedRank.length}`;
      if (!lastRankUpdate || now - lastRankUpdate >= 3000 || sig !== lastRankSig) {
        lastRankUpdate = now;
        lastRankSig = sig;
        $('mrList').innerHTML = h.missedRank
          .map(
            (r, i) =>
              `<li class="${r.caught ? 'caught' : ''}"><span>#${i + 1} ${esc(r.name)}</span><em>${r.pts.toLocaleString()}</em></li>`,
          )
          .join('');
      }
      text('mrNext', `next update ${Math.max(1, Math.ceil(3 - (now - lastRankUpdate) / 1000))}`);
    }

    // Context Cling pills ([SHIFT] Detach, [Z] Move Down, [SPACE] Move Up) — hidden in Paint Mode!
    hide('clingHints', touchMode || !(h.role === 'chameleon' && !!h.stuck && !h.caught && !h.paintMode));

    // Right-side toggles: not for a hunter still looking (X-ray and flying would show everyone)
    cls('rightToggles', 'off', !h.canPeek);
    cls('tNameplates', 'on', h.nameplatesOn);
    cls('tXray', 'on', h.seeThrough || h.xrayOn);
    cls('tFreeCam', 'on', h.freeCam);

    const isCamo = h.role === 'chameleon';
    hide('hBlendWrap', !isCamo || h.caught || h.paintMode);
    hide('hCamoBar', !isCamo || h.caught);
    hide('hHunterWrap', isCamo || h.phase !== 'hunt');
    if (isCamo) {
      text('hBlendPct', `${h.blend}%`);
      put('hBlendFill', 'width', `${h.blend}%`, (el, v) => (el.style.width = v));
      text('hOverlook', h.overlookPts || 0);
      cls('bStick', 'active', h.stuck);
      text(
        'bStick',
        h.stuck === 'ceiling' ? '🧲 Ceiling!' : h.stuck ? '🧲 Clinging' : `🧲 ${label('Cling', 'G')}`,
      );
      text('bClone', `👥 ${label('Clone', 'Q')} ${h.clones}/2`);
      hide('bWhistle', h.phase !== 'hunt');
      text('bWhistle', h.whistleCool > 0 ? `🎵 ${h.whistleCool}s` : `🎵 ${label('Whistle', '1')}`);
      off('bWhistle', h.whistleCool > 0);
      cls('psTrace', 'active', h.seeThrough);
    } else {
      text('hAmmo', h.ammoUnlimited ? '🔫 ∞' : `🔫 ${h.ammo}/${h.ammoLimit}`);
      hide('bPing', !h.allowScan);
      text('bPing', h.pingCool > 0 ? `SCAN ${h.pingCool}s` : 'SCAN (F)');
      off('bPing', h.pingCool > 0);
    }
  },
  onRoundOver(res) {
    $('rTitle').textContent =
      res.winner === 'double'
        ? `${res.topName || 'Double'} Wins!`
        : res.winner === 'hunter'
          ? 'Hunter Wins!'
          : 'Chameleons Win!';
    $('rAgain').textContent = net.connected && !net.isHost ? 'Back to room' : 'Play again';
    $('rSub').textContent = res.reason
      ? `${res.reason} · ${res.rank}`
      : res.won
        ? `VICTORY · ${res.rank}`
        : `ANSWER TIME · ${res.rank}`;
    $('rBadges').innerHTML = [
      `<span class="badge">${res.won ? 'You won' : 'You lost'}</span>`,
      `<span class="badge">${res.points} pts</span>`,
      `<span class="badge">Overlook ${res.overlookPts || 0}</span>`,
      res.role === 'hunter'
        ? `<span class="badge">Top Blend ${res.maxBlend}%</span>`
        : `<span class="badge">Best Blend ${res.maxBlend}%</span>`,
    ].join('');
    $('rTable').innerHTML =
      '<thead><tr><th>Player</th><th>Role</th><th>Result</th><th>Overlook</th><th>Blend</th></tr></thead><tbody>' +
      res.rows
        .map(
          (r) =>
            `<tr><td>${esc(r.name)}</td><td>${
              r.role === 'double' ? 'Both' : r.infected ? 'Infected' : r.role === 'hunter' ? 'Hunter' : 'Camo'
            }</td><td>${
              r.role === 'double'
                ? `${r.catches} tags · ${
                    r.caught
                      ? '<span style="color:#38bdf8">Found</span>'
                      : '<span style="color:#ff4f79">Safe</span>'
                  }`
                : r.role === 'hunter'
                  ? `${r.catches} tags`
                  : r.caught
                    ? '<span style="color:#38bdf8">Caught</span>'
                    : '<span style="color:#ff4f79">Survived!</span>'
            }</td><td>${r.overlook || 0}</td><td>${r.role === 'hunter' ? '–' : `${r.blend}%`}</td></tr>`,
        )
        .join('') +
      '</tbody>';
    $('rRevealBar').hidden = !res.reveal;
    if (res.reveal) {
      $('rRevLabel').textContent =
        `${res.reveal.index + 1}/${res.reveal.count}: ${res.reveal.name} (${res.reveal.overlook} ov)`;
    }
    showScreen('results');
  },
});

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/* ---------- Dynamic UI ---------- */
const soloMaps = $('soloMaps');
MAPS_META.forEach((m) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mapCard${m.id === soloCfg.mapId ? ' sel' : ''}`;
  b.dataset.id = m.id;
  b.innerHTML = `<b style="color:${m.accent}">${esc(m.name)}</b><small>${esc(m.blurb)}</small>`;
  b.onclick = () => {
    sfx.click();
    soloCfg.mapId = m.id;
    soloMaps.querySelectorAll('.mapCard').forEach((c) => c.classList.toggle('sel', c.dataset.id === m.id));
  };
  soloMaps.appendChild(b);
});

const hPoses = $('hPoses');
POSES.forEach((p, idx) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `poseBtn${idx === 0 ? ' active' : ''}`;
  b.dataset.pose = p.id;
  b.textContent = `${p.name}`;
  b.onclick = () => {
    unlockAudio();
    game.setPose(p.id);
    game.togglePoseWheel(false);
  };
  hPoses.appendChild(b);
});

const psSwatches = $('psSwatches');
SWATCHES.forEach((col) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.style.background = col;
  b.setAttribute('aria-label', col);
  b.onclick = () => {
    game.setBrushColor(col);
    $('psColor').value = col;
    syncHsvFromHex(col);
    sfx.click();
  };
  psSwatches.appendChild(b);
});

function bindSeg(attr, onChange) {
  document.querySelectorAll(`[data-${attr}]`).forEach((seg) => {
    const k = seg.dataset[attr];
    seg.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        sfx.click();
        seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        onChange(k, b.dataset.v);
      };
    });
  });
}

bindSeg('solo', (k, v) => {
  soloCfg[k] = k === 'bots' || k === 'ammoLimit' ? +v : v;
  if (k === 'bodyType') {
    game.setShowroomBody(v);
    pressSeg('[data-me]', v);
  }
});
/** A friend in the room picks their own body; the host puts it in the round. */
bindSeg('me', (k, v) => {
  soloCfg.bodyType = v;
  game.setShowroomBody(v);
  pressSeg('[data-solo="bodyType"]', v);
  net.send({ t: 'body', b: v });
});
function pressSeg(sel, v) {
  document
    .querySelectorAll(`${sel} button`)
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
}
bindSeg('on', (k, v) => {
  room.opts[k] = k === 'hideTime' || k === 'ammoLimit' ? +v : v === 'true';
  if (net.isHost) net.send({ t: 'room', opts: room.opts });
});

document.querySelectorAll('[data-go]').forEach((b) => {
  b.addEventListener('click', () => {
    unlockAudio();
    sfx.click();
    showScreen(b.dataset.go);
  });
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
  startSoloMatch();
};

function startSoloMatch() {
  const isExplore = soloCfg.role === 'explore';
  const myRole = isExplore
    ? 'chameleon'
    : soloCfg.role === 'random'
      ? Math.random() < 0.5
        ? 'chameleon'
        : 'hunter'
      : soloCfg.role;
  const players = [
    { id: 'me', name: save.name || 'You', role: myRole, bodyType: soloCfg.bodyType, kind: 'local' },
  ];
  if (!isExplore) {
    const names = shuffle(BOT_NAMES);
    let needHunter = soloCfg.mode !== 'double' && myRole !== 'hunter';
    const bodyOpts = ['standard', 'cube', 'chubby'];
    for (let i = 0; i < soloCfg.bots; i++) {
      const role = needHunter ? 'hunter' : 'chameleon';
      needHunter = false;
      players.push({
        id: `bot${i}`,
        name: names[i % names.length],
        role,
        bodyType: bodyOpts[i % bodyOpts.length],
        kind: 'bot',
      });
    }
  }
  showScreen(null);
  game.startMatch({
    online: false,
    explore: isExplore,
    mode: soloCfg.mode,
    ammoLimit: soloCfg.ammoLimit,
    seed: Number.isFinite(urlSeed) ? urlSeed : null,
    huntTime: Number.isFinite(urlHuntTime) ? urlHuntTime : undefined,
    isHost: true,
    localId: 'me',
    mapId: soloCfg.mapId,
    diff: soloCfg.diff,
    players,
  });
}

/* ---------- HUD & Paint Studio Controls ---------- */
$('bPaintToggle').onclick = () => {
  unlockAudio();
  game.togglePaintMode();
};
$('bPoseWheel').onclick = () => {
  unlockAudio();
  game.togglePoseWheel();
};
$('pwClose').onclick = () => game.togglePoseWheel(false);
document.querySelectorAll('[data-tilt]').forEach((b) => {
  b.onclick = () => {
    const [r, p] = b.dataset.tilt.split(',').map(Number);
    game.setTilt(r, p);
    sfx.click();
  };
});
if ($('pwYaw')) {
  $('pwYaw').addEventListener('input', (e) => game.setYawDeg(+e.target.value));
}
if ($('pwRoll')) {
  $('pwRoll').addEventListener('input', (e) => game.setTilt(+e.target.value, +($('pwPitch')?.value || 0)));
}
if ($('pwPitch')) {
  $('pwPitch').addEventListener('input', (e) => game.setTilt(+($('pwRoll')?.value || 0), +e.target.value));
}
$('psClose').onclick = () => {
  $('paintStudio').hidden = true;
  $('bExitCamoCheck').hidden = true;
  game.togglePaintMode(false);
};
$('psTrace').onclick = () => game.toggleSeeThrough();
if ($('psShadows')) $('psShadows').onclick = () => game.toggleShadowsPreview();
if ($('pkShadow')) $('pkShadow').onclick = () => game.toggleShadowsPreview();
if ($('psEyeBtn')) $('psEyeBtn').onclick = () => game.setTool('dropper');
if ($('tNameplates')) $('tNameplates').onclick = () => game.toggleTeammateTags();
if ($('tXray')) $('tXray').onclick = () => game.toggleXRayOrTrace();
if ($('tFreeCam')) $('tFreeCam').onclick = () => game.toggleFreeCam();
$('psGlow').onclick = () => game.setGlowPaint(!game.glowPaint);
$('psCamoCheck').onclick = () => game.toggleCamoCheck(true);
$('bExitCamoCheck').onclick = () => game.toggleCamoCheck(false);
$('bRotLeft').onclick = () => game.rotateLocal(-Math.PI / 12);
$('bRotate').onclick = () => game.rotateLocal(Math.PI / 12);
$('bStick').onclick = () => {
  unlockAudio();
  game.toggleWallStick();
};
$('bClone').onclick = () => {
  unlockAudio();
  game.placeClone();
};
$('bLock').onclick = () => game.toggleScreenLock();
$('bWhistle').onclick = () => {
  unlockAudio();
  game.triggerWhistle();
};
$('bCamToggle').onclick = () => game.toggleHunterView();
// a button that keeps the focus would be pressed again by Space or Enter, and a slider would eat the arrow keys
for (const id of ['hud', 'rightToggles']) {
  $(id).addEventListener('click', (e) => e.target.closest('button')?.blur());
  $(id).addEventListener('change', (e) => e.target.matches('input[type="range"], select') && e.target.blur());
}
$('rPrevRev').onclick = () => {
  sfx.click();
  game.prevReveal();
};
$('rNextRev').onclick = () => {
  sfx.click();
  game.nextReveal();
};
$('bPing').onclick = () => game.triggerPing();
$('bShoot').onclick = () => game.shootShotgun();
$('bSkipHide').onclick = () => {
  unlockAudio();
  sfx.click();
  game.skipHidePhase();
};
$('bJumpTouch').onclick = () => {
  unlockAudio();
  game.jumpLocal();
};
$('psFillAll').onclick = () => game.fillAll();
$('psUndo').onclick = () => game.undoPaint();
$('psReset').onclick = () => game.resetWhite();

$('psColor').addEventListener('input', (e) => {
  game.setBrushColor(e.target.value);
  syncHsvFromHex(e.target.value);
});
if ($('psHex')) {
  const applyHex = (e) => {
    const v = e.target.value.trim();
    if (/^#?[0-9a-f]{6}$/i.test(v)) {
      const hex = v.startsWith('#') ? v : `#${v}`;
      game.setBrushColor(hex);
      syncHsvFromHex(hex);
    }
    e.target.blur();
  };
  $('psHex').addEventListener('change', applyHex);
  $('psHex').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyHex(e);
    } else if (e.key === 'Escape') {
      e.target.blur();
    }
  });
}
if ($('psR')) $('psR').addEventListener('input', syncFromRgb);
if ($('psG')) $('psG').addEventListener('input', syncFromRgb);
if ($('psB')) $('psB').addEventListener('input', syncFromRgb);
$('psHue').addEventListener('input', syncHexFromHsv);
$('psSat').addEventListener('input', syncHexFromHsv);
$('psVal').addEventListener('input', syncHexFromHsv);
$('psSize').addEventListener('input', (e) => {
  game.setBrushSize(+e.target.value);
  if ($('psSizeVal')) $('psSizeVal').textContent = e.target.value;
  if ($('pkSize')) $('pkSize').textContent = `Brush Size ${e.target.value}`;
});
$('psOpacity').addEventListener('input', (e) => {
  game.setBrushOpacity(+e.target.value);
  if ($('psOpVal')) $('psOpVal').textContent = Number(e.target.value).toFixed(2);
  drawAlphaBar();
});
$('psRough').addEventListener('input', (e) => {
  game.setFinish(+e.target.value, +$('psMetal').value);
  if ($('psRoughVal')) $('psRoughVal').textContent = Number(e.target.value).toFixed(1);
});
$('psMetal').addEventListener('input', (e) => {
  game.setFinish(+$('psRough').value, +e.target.value);
  if ($('psMetalVal')) $('psMetalVal').textContent = Number(e.target.value).toFixed(1);
});

// Interactive circular HSV Color Wheel + Value + Alpha canvas pickers
(function bindWheelPickers() {
  const wheel = $('psWheel');
  if (wheel) {
    let dragging = false;
    const pick = (e) => {
      const r = wheel.getBoundingClientRect();
      const cx = r.width / 2;
      const cy = r.height / 2;
      const dx = e.clientX - r.left - cx;
      const dy = e.clientY - r.top - cy;
      const maxR = Math.min(cx, cy) - 2;
      const dist = Math.min(maxR, Math.hypot(dx, dy));
      let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (ang < 0) ang += 360;
      const s = (dist / maxR) * 100;
      const rgb = hsvToRgb(ang, s, wheelV);
      const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
      updateColorReadouts(hex, rgb, { h: ang, s, v: wheelV });
      game.setBrushColor(hex);
    };
    wheel.addEventListener('pointerdown', (e) => {
      dragging = true;
      wheel.setPointerCapture?.(e.pointerId);
      pick(e);
    });
    wheel.addEventListener('pointermove', (e) => {
      if (dragging) pick(e);
    });
    wheel.addEventListener('pointerup', () => (dragging = false));
  }
  const valBar = $('psValBar');
  if (valBar) {
    let dragging = false;
    const pick = (e) => {
      const r = valBar.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      const v = Math.round((1 - t) * 100);
      const rgb = hsvToRgb(wheelH, wheelS, v);
      const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
      updateColorReadouts(hex, rgb, { h: wheelH, s: wheelS, v });
      game.setBrushColor(hex);
    };
    valBar.addEventListener('pointerdown', (e) => {
      dragging = true;
      valBar.setPointerCapture?.(e.pointerId);
      pick(e);
    });
    valBar.addEventListener('pointermove', (e) => {
      if (dragging) pick(e);
    });
    valBar.addEventListener('pointerup', () => (dragging = false));
  }
  const alphaBar = $('psAlphaBar');
  if (alphaBar) {
    let dragging = false;
    const pick = (e) => {
      const r = alphaBar.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      const op = Math.max(0.15, Math.min(1, +(1 - t).toFixed(2)));
      $('psOpacity').value = op;
      if ($('psOpVal')) $('psOpVal').textContent = op.toFixed(2);
      game.setBrushOpacity(op);
      drawAlphaBar();
    };
    alphaBar.addEventListener('pointerdown', (e) => {
      dragging = true;
      alphaBar.setPointerCapture?.(e.pointerId);
      pick(e);
    });
    alphaBar.addEventListener('pointermove', (e) => {
      if (dragging) pick(e);
    });
    alphaBar.addEventListener('pointerup', () => (dragging = false));
  }
})();

document.querySelectorAll('.tBtn[data-tool]').forEach((b) => {
  b.onclick = () => game.setTool(b.dataset.tool);
});
document.querySelectorAll('.pBtn[data-pat]').forEach((b) => {
  b.onclick = () => {
    game.setBrushPattern(b.dataset.pat);
    document.querySelectorAll('.pBtn').forEach((x) => x.classList.toggle('active', x === b));
    sfx.click();
  };
});

/* ---------- Pause & Results ---------- */
function openPause() {
  if (game.mode !== 'match' || game.paused || game.phase === 'over') return;
  game.setPaused(true);
  // online the others play on
  $('pauseTitle').textContent = game.isOnline ? 'Menu' : 'Paused';
  $('pauseNote').hidden = !game.isOnline;
  showScreen('pause');
}
function resume() {
  if (game.mode !== 'match') return;
  game.setPaused(false);
  showScreen(null);
}
function quitMatch() {
  game.leaveMatch();
  showScreen(net.connected ? 'online' : 'home');
  renderRoom();
}
$('bPause').onclick = openPause;
$('pResume').onclick = resume;
$('pQuit').onclick = quitMatch;
$('rMenu').onclick = quitMatch;
$('rAgain').onclick = () => {
  if (!net.connected) return startSoloMatch();
  if (net.isHost) return startOnlineMatch();
  quitMatch();
  toast('Waiting for the host to start the next round');
};

const applySens = () => (game.sens = save.settings.sens);
applySens();
$('setSound').value = save.settings.sound;
$('setSens').value = save.settings.sens;
$('setSound').addEventListener('input', (e) => {
  save.settings.sound = +e.target.value;
  setVolume(save.settings.sound);
  persist();
});
$('setSound').addEventListener('change', () => sfx.click());
$('setSens').addEventListener('input', (e) => {
  save.settings.sens = +e.target.value;
  applySens();
  persist();
});

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.repeat || game.mode !== 'match' || game.phase === 'over') return;
  if (game.paused) resume();
  else if (game.poseWheelOpen) game.togglePoseWheel(false);
  else if (game.paintMode) game.togglePaintMode(false);
  else openPause();
});

/* ---------- Mobile Touch Joystick ---------- */
let resetStick = () => {};
{
  const base = $('joyBase');
  const knob = $('joyKnob');
  let activeId = null;
  resetStick = () => {
    if (activeId === null) return;
    activeId = null;
    game.joy = { x: 0, y: 0 };
    knob.style.transform = '';
  };
  const updateJoy = (e) => {
    const r = base.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const k = Math.min(1, 32 / Math.max(1, Math.hypot(dx, dy)));
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    game.joy = { x: (dx * k) / 32, y: (dy * k) / 32 };
  };
  base.addEventListener('pointerdown', (e) => {
    if (activeId !== null) return;
    activeId = e.pointerId;
    base.setPointerCapture(activeId);
    updateJoy(e);
  });
  base.addEventListener('pointermove', (e) => {
    if (e.pointerId === activeId) updateJoy(e);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    base.addEventListener(ev, (e) => e.pointerId === activeId && resetStick());
  addEventListener('blur', () => resetStick());
}
function applyTouchMode(on) {
  touchMode = !!on;
  game.touch = touchMode;
  document.body.classList.toggle('touch-mode', touchMode);
  $('touchPad').hidden = !touchMode;
  if (!touchMode) resetStick();
  text('psTrace', touchMode ? 'Trace' : '3 Trace');
  text('bPoseWheel', `🕺 ${label('Pose', 'R')}`);
  text('bCamToggle', label('View', 'C'));
  text('bPaintToggle', game.paintMode ? `✓ ${label('Done', 'F')}` : `🎨 ${label('Paint', 'F')}`);
  text('bLock', game.screenLock ? '🔒 LOCKED' : `🔒 ${label('Lock', 'R-Click')}`);
}
// Touch controls come up on a touch, and go again when a real mouse is used, on devices with both
addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch' && !touchMode) applyTouchMode(true);
    else if (e.pointerType === 'mouse' && touchMode) applyTouchMode(false);
  },
  { passive: true, capture: true },
);
applyTouchMode(touchMode);

/* ---------- Controller ----------
   Hiding: left stick moves (L3 runs), right stick looks, A jumps (hold it into a wall to cling and climb), B crouches
   or lets go, X paint studio, Y poses, LB clone, RB whistle, LT locks the body.
   Painting: left stick moves the brush, RT paints, LT picks up the color under the brush, LB undo, RB next tool,
   Y paints everything, D-pad brush size and turning, X or B done.
   Hunting: RT fires, A jumps, Y changes the view. Menu pauses; in menus D-pad or left stick moves, A presses, B goes back. */
{
  const dead = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
  const TOOLS = ['brush', 'spray', 'eraser', 'fillPart'];
  const cursor = $('padCursor');
  const at = { x: 0, y: 0 };
  let prev = null;
  let running = false;
  let last = 0;
  let stick = false; // the pad is what is holding the move stick
  let nextMove = 0;
  let held = []; // keys the pad holds down

  const items = () =>
    [
      ...document.querySelectorAll(
        game.poseWheelOpen && $('pause').hidden
          ? '#poseWheel button'
          : '.screen:not([hidden]) :is(button, a, input, select)',
      ),
    ].filter((el) => !el.disabled && el.offsetParent);
  function moveFocus(dx, dy) {
    const all = items();
    const cur = all.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) return (all.find((el) => el.classList.contains('hot')) || all[0])?.focus();
    // a slider or a list under the cursor takes left and right for itself
    if (dx && cur.type === 'range') {
      cur.value = String(+cur.value + dx * +cur.step);
      return cur.dispatchEvent(new Event('input'));
    }
    if (dx && cur.tagName === 'SELECT') {
      cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx));
      return cur.dispatchEvent(new Event('change'));
    }
    const a = cur.getBoundingClientRect();
    let best = null;
    let bs = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const ex = b.left + b.width / 2 - (a.left + a.width / 2);
      const ey = b.top + b.height / 2 - (a.top + a.height / 2);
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
    if (!$('pause').hidden) resume();
    else if (game.poseWheelOpen) game.togglePoseWheel(false);
    else if (!$('results').hidden) quitMatch();
    else if (!$('online').hidden) $('onBack').click();
    else if (!$('solo').hidden || !$('how').hidden) showScreen('home');
  }
  function hold(key, on) {
    if (on === held.includes(key)) return;
    held = on ? [...held, key] : held.filter((k) => k !== key);
    if (on) game.keys.add(key);
    else game.keys.delete(key);
  }
  function letGo() {
    for (const k of [...held]) hold(k, false);
    if (stick) game.joy = { x: 0, y: 0 };
    stick = false;
    cursor.hidden = true;
  }
  function paintPad(dt, cur, hit, lx, ly) {
    if (cursor.hidden) {
      at.x = innerWidth / 2;
      at.y = innerHeight / 2;
      cursor.hidden = false;
    }
    at.x = Math.min(innerWidth, Math.max(0, at.x + lx * Math.abs(lx) * 620 * dt));
    at.y = Math.min(innerHeight, Math.max(0, at.y + ly * Math.abs(ly) * 620 * dt));
    cursor.style.transform = `translate(${at.x}px, ${at.y}px)`;
    if (lx || ly) {
      game.lastPtr = { x: at.x, y: at.y };
      game.updateBrushCursor(at.x, at.y);
    }
    if (hit(7)) game.paintDown(at.x, at.y);
    else if (game.paintingStroke && prev[7]) {
      if (cur[7]) game.paintAtClient(at.x, at.y);
      else game.endStroke();
    }
    if (hit(6)) game.pickColorAtClient(at.x, at.y);
    if (hit(4)) game.undoPaint();
    if (hit(5)) game.setTool(TOOLS[(TOOLS.indexOf(game.tool) + 1) % TOOLS.length]);
    if (hit(3)) game.fillAll();
    if (hit(12) || hit(13)) {
      game.setBrushSize(game.brushSize + (hit(12) ? 4 : -4));
      game.cb.onBrushSize(game.brushSize);
    }
    if (hit(14) || hit(15)) game.rotateLocal(((hit(15) ? 1 : -1) * Math.PI) / 12);
    if (hit(2) || hit(1)) game.togglePaintMode(false);
  }
  function poll(now) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    const g = pads.find((p) => p && p.connected && p.buttons.length >= 10);
    if (!g) {
      letGo();
      game.endStroke();
      running = false;
      prev = null;
      return;
    }
    requestAnimationFrame(poll);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const cur = g.buttons.map((b) => b.pressed || b.value > 0.4);
    // a button already held when the controller is first seen is not a press
    if (!prev) prev = cur;
    const hit = (i) => cur[i] && !prev[i];
    const lx = dead(g.axes[0] || 0);
    const ly = dead(g.axes[1] || 0);
    const rx = dead(g.axes[2] || 0, 0.12);
    const ry = dead(g.axes[3] || 0, 0.12);

    const playing = game.mode === 'match' && !game.paused && game.phase !== 'over' && !game.poseWheelOpen;
    if (playing) {
      const me = game.getLocal();
      const hiding = me?.role === 'chameleon' && !me.caught;
      // (squared, so a small push aims finely)
      if (rx || ry) game.look(rx * Math.abs(rx) * 900 * dt, ry * Math.abs(ry) * 700 * dt);
      if (game.paintMode) {
        for (const k of [...held]) hold(k, false);
        if (stick) game.joy = { x: 0, y: 0 };
        stick = false;
        paintPad(dt, cur, hit, lx, ly);
      } else {
        cursor.hidden = true;
        if (lx || ly || stick) game.joy = { x: lx, y: ly };
        stick = !!(lx || ly);
        hold(' ', cur[0]);
        hold('shift', cur[10]);
        if (hit(0)) game.jumpLocal();
        if (hiding) {
          if (hit(1)) {
            if (me.stuck) game.toggleWallStick();
            else game.setPose(me.pose === 'crouch' ? 'stand' : 'crouch');
          }
          if (hit(2)) game.togglePaintMode(true);
          if (hit(3)) game.togglePoseWheel(true);
          if (hit(4)) game.placeClone();
          if (hit(5)) game.triggerWhistle();
          if (hit(6)) game.toggleScreenLock();
        } else if (me?.role === 'hunter') {
          if (hit(7)) game.shootShotgun();
          if (hit(3)) game.toggleHunterView();
        }
        if (hit(8)) game.toggleFreeCam();
      }
      if (hit(9)) openPause();
    } else {
      letGo();
      if (hit(1)) back();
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

/* ---------- Online Multiplayer ---------- */
$('onName').value = save.name || '';
$('onName').addEventListener('change', () => {
  save.name = cleanName($('onName').value);
  $('onName').value = save.name;
  persist();
});

const net = new Net({
  welcome() {
    room.err = '';
    room.bodies.clear();
    net.send({ t: 'body', b: soloCfg.bodyType });
    renderRoom();
    const u = new URL(location.href);
    u.searchParams.set('room', room.code);
    history.replaceState(null, '', u.pathname + u.search);
  },
  join(m) {
    if (net.isHost) net.send({ t: 'room', opts: room.opts }, m.id);
    net.send({ t: 'body', b: soloCfg.bodyType }, m.id);
    renderRoom();
  },
  leave(m) {
    room.bodies.delete(m.id);
    if (game.isOnline) game.removePlayer(m.id);
    renderRoom();
  },
  msg(from, m) {
    if (m.t === 'room' && from === net.host) {
      takeOpts(m.opts);
      renderRoom();
    } else if (m.t === 'body') {
      if (BODY_TYPES.some((b) => b.id === m.b)) room.bodies.set(from, m.b);
    } else if (m.t === 'start') {
      // only the room's host starts a round, and only with this player in it
      if (from !== net.host || !Array.isArray(m.players)) return;
      const list = m.players
        .filter((p) => p && typeof p.id === 'string' && (p.bot || p.id === net.id || net.peers.has(p.id)))
        .slice(0, 8);
      if (!list.some((p) => p.id === net.id)) return;
      beginOnline(m, list);
    } else {
      game.applyNetMsg(from, m);
    }
  },
  status(s, why) {
    if (s !== 'closed') return;
    room.err = why || 'Disconnected.';
    room.code = '';
    history.replaceState(null, '', location.pathname);
    // the round went with the room (once it is over, the results can stay up)
    if (game.isOnline && game.phase !== 'over') {
      game.leaveMatch();
      showScreen('online');
      toast(room.err);
    } else if (game.isOnline) $('rAgain').textContent = 'Play again';
    renderRoom();
  },
});

/** Room settings from the host, each one checked. */
function takeOpts(o) {
  if (!o || typeof o !== 'object') return;
  const cur = room.opts;
  if (MAPS_META.some((m) => m.id === o.mapId)) cur.mapId = o.mapId;
  if (MODES.some((m) => m.id === o.mode)) cur.mode = o.mode;
  if (Number.isFinite(o.hideTime)) cur.hideTime = Math.min(300, Math.max(20, o.hideTime));
  if (Number.isFinite(o.ammoLimit)) cur.ammoLimit = Math.min(50, Math.max(0, o.ammoLimit));
  if (typeof o.bots === 'boolean') cur.bots = o.bots;
  if (['random', 'host', 'guest'].includes(o.hunterMode)) cur.hunterMode = o.hunterMode;
}

/** Every player starts the same round from the same message. */
function beginOnline(m, list) {
  takeOpts(m);
  showScreen(null);
  game.startMatch({
    online: true,
    isHost: net.isHost,
    localId: net.id,
    mapId: room.opts.mapId,
    mode: room.opts.mode,
    ammoLimit: room.opts.ammoLimit,
    hideTime: room.opts.hideTime,
    seed: Number.isFinite(m.seed) ? m.seed : 1,
    players: list.map((p) => ({
      id: p.id,
      name: cleanName(p.name) || 'Camo',
      role: p.role === 'hunter' ? 'hunter' : 'chameleon',
      bodyType: BODY_TYPES.some((b) => b.id === p.bodyType) ? p.bodyType : 'standard',
      kind: p.id === net.id ? 'local' : p.bot ? 'bot' : 'remote',
    })),
  });
}

$('onCreate').onclick = () => {
  unlockAudio();
  sfx.click();
  room.code = newCode();
  room.err = '';
  net.connect(room.code, save.name || 'Camo');
};
$('onJoinBtn').onclick = () => {
  unlockAudio();
  sfx.click();
  const c = cleanCode($('onCode').value);
  if (c.length < 4) {
    room.err = 'Enter a valid room code.';
    renderRoom();
    return;
  }
  room.code = c;
  room.err = '';
  net.connect(c, save.name || 'Camo');
};
$('onLeave').onclick = () => {
  sfx.click();
  net.disconnect();
  room.code = '';
  room.err = '';
  history.replaceState(null, '', location.pathname);
  renderRoom();
};
$('onBack').onclick = () => {
  // (still in the room, a new round would pull this player out of whatever they do next)
  if (net.connected) $('onLeave').click();
  else sfx.click();
  showScreen('home');
};
$('onMap').addEventListener('change', (e) => {
  room.opts.mapId = e.target.value;
  if (net.isHost) net.send({ t: 'room', opts: room.opts });
});
$('onMode').addEventListener('change', (e) => {
  room.opts.mode = e.target.value;
  if (net.isHost) net.send({ t: 'room', opts: room.opts });
});
$('onHunterRole').addEventListener('change', (e) => {
  room.opts.hunterMode = e.target.value;
  if (net.isHost) net.send({ t: 'room', opts: room.opts });
});
$('onShare').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${room.code}`;
  // the share sheet on phones; on a computer it is only in the way
  if (navigator.share && touchMode) {
    try {
      return await navigator.share({ title: 'Chameleon Hide', text: 'Play with me!', url });
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Invite link copied!');
  } catch {
    prompt('Copy this link:', url);
  }
};
$('onStart').onclick = () => startOnlineMatch();

function startOnlineMatch() {
  if (!net.isHost) return;
  const humans = [
    { id: net.id, name: save.name || 'Camo' },
    ...[...net.peers.entries()].map(([id, name]) => ({ id, name })),
  ];
  const hunterIdx =
    room.opts.hunterMode === 'host'
      ? 0
      : room.opts.hunterMode === 'guest' && humans.length > 1
        ? 1
        : Math.floor(Math.random() * humans.length);
  const players = humans.map((h, i) => ({
    id: h.id,
    name: h.name,
    role: room.opts.mode === 'double' ? 'chameleon' : i === hunterIdx ? 'hunter' : 'chameleon',
    bodyType: h.id === net.id ? soloCfg.bodyType : room.bodies.get(h.id) || 'standard',
    bot: false,
  }));
  if (room.opts.bots) {
    const names = shuffle(BOT_NAMES);
    const need = Math.max(0, 5 - players.length);
    for (let i = 0; i < need; i++) {
      players.push({
        id: `bot${i}`,
        name: names[i % names.length],
        role: 'chameleon',
        bodyType: ['standard', 'cube', 'chubby'][i % 3],
        bot: true,
      });
    }
  }
  if (players.length < 2) return toast('Turn on the bots, or wait for a friend to join.');
  const msg = { t: 'start', ...room.opts, seed: Math.floor(Math.random() * 1e9), players };
  net.send(msg);
  beginOnline(msg, players);
}

function renderRoom() {
  $('onJoin').hidden = net.connected;
  $('onRoom').hidden = !net.connected;
  $('onErr').textContent = room.err || '';
  if (!net.connected) return;
  $('onRoomCode').textContent = room.code;
  const list = [
    `${esc(save.name || 'Camo')} (you${net.isHost ? ' · host' : ''})`,
    ...[...net.peers.values()].map((n) => esc(n)),
  ];
  $('onPlayers').innerHTML = list.map((n) => `<li>${n}</li>`).join('');
  $('onHostOpts').hidden = !net.isHost;
  $('onMap').value = room.opts.mapId;
  $('onMode').value = room.opts.mode;
  $('onHunterRole').value = room.opts.hunterMode || 'random';
  for (const k of ['hideTime', 'ammoLimit', 'bots']) pressSeg(`[data-on="${k}"]`, room.opts[k]);
  $('onWait').textContent = net.isHost
    ? 'Share the room code or link with up to 7 friends.'
    : `Waiting for the host to start: ${MODES.find((m) => m.id === room.opts.mode)?.name} on ${
        MAPS_META.find((m) => m.id === room.opts.mapId)?.name
      }, ${room.opts.hideTime} seconds to hide.`;
}

const urlRoom = cleanCode(urlParams.get('room'));
syncHsvFromHex($('psColor').value);
renderHomeStats();

if (DEV_HOST) {
  const debugBridge = {
    game,
    net,
    room,
    getState: () => ({
      ...game.getDebugState(),
      errors: debugErrors.slice(),
      warnings: debugWarnings.slice(),
    }),
    projectEntityToScreen: (id) => game.projectEntityToScreen(id),
    raycastCenter: () => game.raycastCenter(),
    sampleBehindEntity: (id) => game.sampleBehindEntity(id),
    getNetStats: () => ({
      connected: net.connected,
      id: net.id,
      isHost: net.isHost,
      code: room.code,
      peers: [...net.peers.entries()],
    }),
    errors: debugErrors,
    warnings: debugWarnings,
    clearErrors() {
      debugErrors.length = 0;
      debugWarnings.length = 0;
    },
  };
  window.__GAME_DEBUG__ = debugBridge;
  window.__CH_DEBUG__ = debugBridge;

  const dbgEl = $('dbgOverlay');
  let dbgOn = urlDebug;
  dbgEl.hidden = !dbgOn;
  addEventListener('keydown', (e) => {
    if (e.key === 'F9') {
      dbgOn = !dbgOn;
      dbgEl.hidden = !dbgOn;
    }
  });
  setInterval(() => {
    if (!dbgOn) return;
    const s = game.getDebugState();
    const bg = s.local?.role === 'chameleon' ? game.sampleBehindEntity(s.local.id) : null;
    const rc = s.local?.role === 'hunter' ? game.raycastCenter() : null;
    const compact = {
      scene: s.scene,
      mode: s.matchMode,
      f: s.frame,
      t: s.phaseTimer,
      seed: s.seed,
      pm: s.paintMode,
      clones: s.cloneCount,
      cam: `${s.camera.x},${s.camera.y},${s.camera.z} d=${s.camera.dist}${s.camera.clipped ? '!' : ''}`,
      me: s.local
        ? `${s.local.role}(${s.local.bodyType}) ${s.local.x},${s.local.y},${s.local.z} ${s.local.pose} b=${s.local.blend}% ov=${s.local.overlookPts} ammo=${s.local.ammo} lck=${s.local.screenLock ? 1 : 0} trc=${s.local.seeThrough ? 1 : 0} xr=${s.xray ? 1 : 0} fc=${s.local.freeCam ? 1 : 0} stk=${s.local.stuck || 0} glw=${s.local.glow ? 1 : 0} ${s.local.tool}`
        : null,
      bg: bg ? `${bg.bgHex} rgb=${bg.bgRgb.join(',')} body=${bg.bodyRgb?.join(',')}` : undefined,
      rc: rc ? `${rc.kind}${rc.targetId ? ':' + rc.targetId : ''} d=${rc.dist}` : undefined,
      ents: s.entities.map(
        (e) =>
          `${e.name}(${e.role[0]}): ${e.x},${e.y},${e.z} ${e.pose} skin=${e.hasCustomSkin ? 1 : 0} glw=${e.hasGlowPaint ? 1 : 0} tag=${e.tagVisible ? 1 : 0} c=${e.caught ? 1 : 0} ov=${e.overlookPts} b=${e.maxBlend}%`,
      ),
      rev: s.reveal.active ? `${s.reveal.index + 1}/${s.reveal.count}:${s.reveal.currentName}` : undefined,
      err: debugErrors.length,
    };
    dbgEl.textContent = JSON.stringify(compact, null, 1);
  }, 220);
}
if (urlRoom.length >= 4) {
  $('onCode').value = urlRoom;
  showScreen('online');
  room.code = urlRoom;
  net.connect(urlRoom, save.name || 'Camo');
}
