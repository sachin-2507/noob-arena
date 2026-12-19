// Chameleon Hide UI, lobby/online room wiring, Pose Wheel, Overlook popups, and Game controller.
import {
  MAPS_META,
  POSES,
  BOT_NAMES,
  newCode,
  cleanCode,
  cleanName,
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
  players: new Map(),
  err: '',
  inMatch: false,
};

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
  $('hud').hidden = id !== null;
  if ($('rightToggles')) $('rightToggles').hidden = !(id === null || id === 'results');
  if (id === 'home') renderHomeStats();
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
    $('crosshair').hidden = !(role === 'hunter' && phase === 'hunt');
    lastRankUpdate = 0;
  },
  onPaintMode(on) {
    $('paintStudio').hidden = !on || game.camoCheck;
    if ($('paintVignette')) $('paintVignette').hidden = !on || game.camoCheck;
    if ($('paintKeyHints')) $('paintKeyHints').hidden = !on || game.camoCheck;
    $('bPaintToggle').textContent = on ? '✓ Done (F)' : '🎨 Paint (F)';
    if (on) {
      drawColorWheel();
      drawValBar();
      drawAlphaBar();
    }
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
    $('poseWheel').hidden = !on;
  },
  onGlow(on) {
    $('psGlow').classList.toggle('glowOn', on);
    $('psGlow').textContent = on ? '✨ Glow: ON' : '✨ Glow: OFF';
  },
  onScreenLock(on) {
    $('bLock').classList.toggle('active', on);
    $('bLock').textContent = on ? '🔒 LOCKED' : '🔒 Lock (R-Click)';
  },
  onCamoCheck(on) {
    $('paintStudio').hidden = on || !game.paintMode;
    if ($('paintVignette')) $('paintVignette').hidden = on || !game.paintMode;
    if ($('paintKeyHints')) $('paintKeyHints').hidden = on || !game.paintMode;
    $('bExitCamoCheck').hidden = !on;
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
    $('blindfold').hidden = !on;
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
    $('hTimer').textContent = clk;
    $('bfTimer').textContent = clk;
    $('hAlive').textContent = `${h.alive}/${h.total}`;
    $('bSkipHide').hidden = !h.canSkipHide;

    // Iconic white/red stick-figure icons
    const hiders = h.hiderIcons || [];
    const iconsSig = `${hiders.map((x) => (x.caught ? '0' : '1')).join('')}|${h.hunterCount || 0}`;
    if (iconsSig !== lastIconsSig) {
      lastIconsSig = iconsSig;
      if ($('hHiderIcons')) {
        $('hHiderIcons').innerHTML = hiders
          .map((x) => `<span class="stickFig${x.caught ? ' caught' : ''}">${STICK_SVG('#ffffff')}</span>`)
          .join('');
      }
      if ($('hHunterIcons')) {
        $('hHunterIcons').innerHTML = Array.from(
          { length: h.hunterCount || 0 },
          () => `<span class="stickFig">${STICK_SVG('#ff2e55')}</span>`,
        ).join('');
      }
    }

    // Bottom-right Mode Badge (role-aware for Classic Hunter)
    const mInfo = MODE_INFO[h.matchMode] || MODE_INFO.classic;
    if ($('mbTitle')) $('mbTitle').textContent = mInfo.title;
    if ($('mbDesc')) {
      $('mbDesc').textContent =
        h.matchMode === 'classic' && h.role === 'hunter'
          ? 'Scan every prop, wall & ceiling. Tag all Chameleons before 0:00.'
          : mInfo.desc;
    }

    // Missed-Spot Ranking (top-left during Hunt when Paint Studio closed)
    const mrEl = $('missedRank');
    if (mrEl) {
      const showMr = h.phase === 'hunt' && !h.paintMode && (h.missedRank || []).length > 0;
      mrEl.hidden = !showMr;
      if (showMr) {
        const now = performance.now();
        const rem = Math.max(0, Math.ceil(3 - (now - lastRankUpdate) / 1000));
        if ($('mrNext')) $('mrNext').textContent = `next update ${rem}`;
        const sig = h.missedRank.map((r) => `${r.name}:${r.pts}:${r.caught ? 1 : 0}`).join('|');
        if (now - lastRankUpdate >= 3000 || lastRankUpdate === 0 || sig !== lastRankSig) {
          lastRankUpdate = now;
          lastRankSig = sig;
          $('mrList').innerHTML = h.missedRank
            .map(
              (r, i) =>
                `<li class="${r.caught ? 'caught' : ''}"><span>#${i + 1} ${esc(r.name)}</span><em>${r.pts.toLocaleString()}</em></li>`,
            )
            .join('');
        }
      }
    }

    // Context Cling pills ([SHIFT] Detach, [CTRL] Move Down, [SPACE] Move Up) — hidden in Paint Mode!
    if ($('clingHints')) {
      $('clingHints').hidden = !(h.role === 'chameleon' && !!h.stuck && !h.caught && !h.paintMode);
    }

    // Right-side toggle highlights
    if ($('tNameplates')) $('tNameplates').classList.toggle('on', !!h.nameplatesOn);
    if ($('tXray')) $('tXray').classList.toggle('on', !!(h.seeThrough || h.xrayOn));
    if ($('tFreeCam')) $('tFreeCam').classList.toggle('on', !!h.freeCam);

    const isCamo = h.role === 'chameleon';
    $('hBlendWrap').hidden = !isCamo || h.caught || h.paintMode;
    $('hCamoBar').hidden = !isCamo || h.caught;
    $('hHunterWrap').hidden = isCamo || h.phase === 'hide' || h.phase === 'showcase' || h.phase === 'over';
    if (isCamo) {
      $('hBlendPct').textContent = `${h.blend}%`;
      $('hBlendFill').style.width = `${h.blend}%`;
      $('hOverlook').textContent = String(h.overlookPts || 0);
      $('bStick').classList.toggle('active', !!h.stuck);
      $('bStick').textContent =
        h.stuck === 'ceiling' ? '🧲 Ceiling!' : h.stuck ? '🧲 Clinging' : '🧲 Cling (G)';
      $('bClone').textContent = `👥 Clone (Q) ${h.clones}/2`;
      $('bWhistle').hidden = h.phase !== 'hunt';
      $('bWhistle').textContent = h.whistleCool > 0 ? `🎵 ${h.whistleCool}s` : '🎵 Whistle (1)';
      $('bWhistle').disabled = h.whistleCool > 0;
      $('psTrace').classList.toggle('active', !!h.seeThrough);
    } else {
      $('hAmmo').textContent = h.ammoUnlimited ? '🔫 ∞' : `🔫 ${h.ammo}/${h.ammoLimit}`;
      $('bPing').hidden = !h.allowScan;
      if (h.allowScan) {
        $('bPing').textContent = h.pingCool > 0 ? `SCAN ${h.pingCool}s` : 'SCAN (F)';
        $('bPing').disabled = h.pingCool > 0;
      }
    }
  },
  onRoundOver(res) {
    $('crosshair').hidden = true;
    $('paintStudio').hidden = true;
    $('poseWheel').hidden = true;
    $('blindfold').hidden = true;
    $('rTitle').textContent =
      res.winner === 'double'
        ? `${res.topName || 'Double'} Wins!`
        : res.winner === 'hunter'
          ? 'Hunter Wins!'
          : 'Chameleons Win!';
    $('rSub').textContent = res.reason
      ? `${res.reason} · ${res.rank}`
      : res.won
        ? `VICTORY · ${res.rank}`
        : `ANSWER TIME · ${res.rank}`;
    $('rBadges').innerHTML = [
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
              r.role === 'double' ? 'Both' : r.role === 'hunter' ? 'Hunter' : 'Camo'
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
  if (k === 'bodyType') game.setShowroomBody(v);
});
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
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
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
$('bLock').onclick = () => {
  game.screenLock = !game.screenLock;
  $('bLock').classList.toggle('active', game.screenLock);
  $('bLock').textContent = game.screenLock ? '🔒 LOCKED' : '🔒 Lock (R-Click)';
};
$('bWhistle').onclick = () => {
  unlockAudio();
  game.triggerWhistle();
};
$('bCamToggle').onclick = () => {
  const me = game.getLocal();
  if (!me || me.role !== 'hunter') return;
  game.hunterThirdPerson = !game.hunterThirdPerson;
  if (me.avatar.body) me.avatar.body.visible = game.hunterThirdPerson;
  game.fpShotgun.group.visible = !game.hunterThirdPerson;
};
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
$('bPause').onclick = () => {
  game.setPaused(true);
  showScreen('pause');
};
$('pResume').onclick = () => {
  game.setPaused(false);
  showScreen(null);
};
$('pQuit').onclick = () => {
  game.leaveMatch();
  room.inMatch = false;
  showScreen(net.connected ? 'online' : 'home');
};
$('rAgain').onclick = () => {
  if (net.connected) {
    if (net.isHost) startOnlineMatch();
    else showScreen('online');
  } else {
    startSoloMatch();
  }
};
$('rMenu').onclick = () => {
  game.leaveMatch();
  room.inMatch = false;
  showScreen(net.connected ? 'online' : 'home');
};

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && game.mode === 'match' && game.phase !== 'over') {
    if (game.poseWheelOpen) game.togglePoseWheel(false);
    else if (game.paintMode) game.togglePaintMode(false);
    else if (!game.paused) {
      game.setPaused(true);
      showScreen('pause');
    } else {
      game.setPaused(false);
      showScreen(null);
    }
  }
});

/* ---------- Mobile Touch Joystick ---------- */
if (matchMedia('(pointer:coarse)').matches) {
  $('touchPad').hidden = false;
  const base = $('joyBase');
  const knob = $('joyKnob');
  let activeId = null;
  base.addEventListener('pointerdown', (e) => {
    activeId = e.pointerId;
    base.setPointerCapture(activeId);
    updateJoy(e);
  });
  base.addEventListener('pointermove', (e) => {
    if (e.pointerId === activeId) updateJoy(e);
  });
  const end = () => {
    activeId = null;
    game.joy.x = 0;
    game.joy.y = 0;
    knob.style.transform = '';
  };
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  function updateJoy(e) {
    const r = base.getBoundingClientRect();
    const dx = Math.max(-32, Math.min(32, e.clientX - (r.left + r.width / 2)));
    const dy = Math.max(-32, Math.min(32, e.clientY - (r.top + r.height / 2)));
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    game.joy.x = dx / 32;
    game.joy.y = dy / 32;
  }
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
    renderRoom();
    const u = new URL(location.href);
    u.searchParams.set('room', room.code);
    history.replaceState(null, '', u.pathname + u.search);
  },
  join(m) {
    if (net.isHost) net.send({ t: 'room', opts: room.opts }, m.id);
    renderRoom();
  },
  leave(m) {
    if (room.inMatch && m?.id) game.removePlayer(m.id);
    renderRoom();
  },
  msg(from, m) {
    if (m.t === 'room' && from === net.host) {
      room.opts = { ...room.opts, ...m.opts };
      renderRoom();
    } else if (m.t === 'start' && from === net.host) {
      room.inMatch = true;
      showScreen(null);
      game.startMatch({
        online: true,
        isHost: false,
        localId: net.id,
        mapId: m.mapId,
        mode: m.mode,
        ammoLimit: m.ammoLimit,
        hideTime: m.hideTime,
        players: m.players.map((p) => ({ ...p, kind: p.id === net.id ? 'local' : p.bot ? 'bot' : 'remote' })),
      });
    } else {
      game.applyNetMsg(from, m);
    }
  },
  status(s, why) {
    if (s === 'closed') {
      room.err = why || 'Disconnected.';
      room.code = '';
      if (room.inMatch) {
        game.leaveMatch();
        room.inMatch = false;
      }
      renderRoom();
    }
  },
});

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
  history.replaceState(null, '', location.pathname);
  renderRoom();
};
$('onBack').onclick = () => {
  sfx.click();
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
  try {
    if (navigator.share) await navigator.share({ title: 'Chameleon Hide', text: 'Play with me!', url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Invite link copied!');
    }
  } catch {}
};
$('onStart').onclick = () => startOnlineMatch();

function startOnlineMatch() {
  if (!net.isHost) return;
  const humans = [
    { id: net.id, name: save.name || 'Host' },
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
    bodyType: soloCfg.bodyType,
    bot: false,
  }));
  if (room.opts.bots) {
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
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
  const msg = {
    t: 'start',
    mapId: room.opts.mapId,
    mode: room.opts.mode,
    ammoLimit: room.opts.ammoLimit,
    hideTime: room.opts.hideTime,
    players,
  };
  net.send(msg);
  room.inMatch = true;
  showScreen(null);
  game.startMatch({
    online: true,
    isHost: true,
    localId: net.id,
    mapId: msg.mapId,
    mode: msg.mode,
    ammoLimit: msg.ammoLimit,
    hideTime: msg.hideTime,
    players: msg.players.map((p) => ({ ...p, kind: p.id === net.id ? 'local' : p.bot ? 'bot' : 'remote' })),
  });
}

function renderRoom() {
  $('onJoin').hidden = net.connected;
  $('onRoom').hidden = !net.connected;
  $('onErr').textContent = room.err || '';
  if (!net.connected) return;
  $('onRoomCode').textContent = room.code;
  const list = [
    `${esc(save.name || 'You')} (you${net.isHost ? ' · host' : ''})`,
    ...[...net.peers.values()].map((n) => esc(n)),
  ];
  $('onPlayers').innerHTML = list.map((n) => `<li>${n}</li>`).join('');
  $('onHostOpts').hidden = !net.isHost;
  $('onMap').value = room.opts.mapId;
  $('onMode').value = room.opts.mode;
  $('onHunterRole').value = room.opts.hunterMode || 'random';
  $('onWait').textContent = net.isHost
    ? 'Share the room code or link with up to 7 friends.'
    : `Waiting for host (${room.opts.mode} · ${room.opts.mapId} · ${room.opts.hideTime}s)...`;
}

const urlRoom = cleanCode(urlParams.get('room'));
syncHsvFromHex($('psColor').value);
renderHomeStats();

if (DEV_HOST) {
  const debugBridge = {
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
