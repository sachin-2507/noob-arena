// Dead Sprint UI wiring, Solo/Online setup, HUD, kill feed, touch controls & dev debug bridge.
import { MAPS_META, BOT_NAMES, newCode, cleanCode, cleanName, fmtClock } from './logic.js';
import { Game } from './game.js';
import { Net } from './net.js';
import { save, persist } from './store.js';
import { unlockAudio, setVolume, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['home', 'solo', 'online', 'how', 'pause', 'results'];

if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
setVolume(save.settings.sound);

const soloCfg = { mapId: 'city', role: 'human', diff: 'normal' };
const room = { code: '', opts: { mapId: 'city', diff: 'normal' }, err: '', inMatch: false };

const DEV_HOST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const urlParams = new URLSearchParams(location.search);
const urlSeed = urlParams.has('seed') ? parseInt(urlParams.get('seed'), 10) : null;
const urlDebug = DEV_HOST && urlParams.has('debug');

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
  bannerT = setTimeout(() => ($('eventBanner').hidden = true), 2300);
}

function pushKillFeed(txt) {
  const el = document.createElement('div');
  el.className = 'kfLine';
  el.textContent = txt;
  $('killFeed').appendChild(el);
  while ($('killFeed').children.length > 4) $('killFeed').firstChild.remove();
  setTimeout(() => el.remove(), 3500);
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
  if (game.mode === 'match' && !game.paused && game.stagePhase !== 'over') {
    $('crosshair').hidden = fullMapOpen;
  }
  if (fullMapOpen) {
    $('waypointsLayer').innerHTML = '';
    const snap = game.getMinimapSnapshot();
    if (snap) drawFullMap(snap);
  }
}

function renderWaypoints(list) {
  const layer = $('waypointsLayer');
  if (!layer) return;
  if (!list || !list.length) {
    layer.innerHTML = '';
    return;
  }
  layer.innerHTML = list
    .map(
      (w) =>
        `<div class="wpTag" style="left:${w.x}px;top:${w.y}px;color:${w.color};opacity:${
          w.offscreen ? '0.82' : '1'
        }"><span class="wpDiamond" style="background:${w.color}"></span><span class="wpLabel">${esc(
          w.label,
        )} ${w.sub ? `${esc(w.sub)} · ` : ''}${w.dist}m</span></div>`,
    )
    .join('');
}

function showScreen(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  $('hud').hidden = id !== null;
  $('crosshair').hidden = id !== null;
  if (id !== null) {
    $('waypointsLayer').innerHTML = '';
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
  ctx.fillStyle = snap.mapId === 'forest' ? '#0d1d15' : '#090f1d';
  ctx.fillRect(0, 0, w, h);

  // Harbor ocean strip on Docks map
  if (typeof snap.waterNorthZ === 'number') {
    const wy = toY(snap.waterNorthZ);
    if (wy > 0) {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(0, 0, w, wy);
    }
  }

  // District boundary box
  const b = snap.bounds;
  ctx.strokeStyle = 'rgba(248,113,113,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(toX(b.minX), toY(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);

  // Roads
  ctx.fillStyle = snap.mapId === 'forest' ? '#4a3a28' : '#1e293b';
  for (const r of snap.roads) {
    ctx.fillRect(toX(r.minX), toY(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
  }

  // Buildings & climbable rooftops
  for (const bd of snap.buildings) {
    ctx.fillStyle = bd.roof ? '#475569' : '#334155';
    ctx.fillRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * scale, (bd.maxZ - bd.minZ) * scale);
    if (bd.roof) {
      ctx.strokeStyle = 'rgba(34,211,238,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * scale, (bd.maxZ - bd.minZ) * scale);
    }
  }

  // Ramps
  ctx.fillStyle = 'rgba(34,211,238,0.55)';
  for (const rm of snap.ramps) {
    ctx.fillRect(toX(rm.minX), toY(rm.minZ), (rm.maxX - rm.minX) * scale, (rm.maxZ - rm.minZ) * scale);
  }

  // Loot pickups
  for (const p of snap.pickups) {
    ctx.fillStyle = p.kind === 'heal' ? '#4ade80' : p.kind === 'boost' ? '#facc15' : '#38bdf8';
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
    const col = bc.state === 'online' ? '#4ade80' : bc.state === 'charging' ? '#ff2e55' : '#facc15';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090f1d';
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
  ctx.fillStyle = snap.lzActive ? '#4ade80' : 'rgba(74,222,128,0.45)';
  ctx.beginPath();
  ctx.arc(lx, ly, snap.lzActive ? 7 : 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#052216';
  ctx.font = '900 9px "Exo 2", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', lx, ly + 0.5);

  // Zombies
  ctx.fillStyle = '#fb7185';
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
    ctx.fillStyle = a.role === 'zombie' ? '#f43f5e' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(toX(a.x), toY(a.z), 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player directional arrow + vision cone
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-snap.player.yaw);
  ctx.fillStyle = 'rgba(224,242,254,0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-12, -26);
  ctx.lineTo(12, -26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = snap.player.role === 'zombie' ? '#4ade80' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle North label
  ctx.fillStyle = 'rgba(148,163,184,0.85)';
  ctx.font = '800 9px "Exo 2", sans-serif';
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
  ctx.fillStyle = snap.mapId === 'forest' ? '#0d1d15' : '#090f1d';
  ctx.fillRect(0, 0, w, h);

  if (typeof snap.waterNorthZ === 'number') {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, w, pad);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 10px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HARBOR WATERFRONT', w / 2, pad / 2 + 3);
  }

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(148,163,184,0.08)';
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
  ctx.strokeStyle = 'rgba(248,113,113,0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // Roads
  ctx.fillStyle = snap.mapId === 'forest' ? '#4a3a28' : '#1e293b';
  for (const r of snap.roads) {
    ctx.fillRect(toX(r.minX), toY(r.minZ), (r.maxX - r.minX) * sx, (r.maxZ - r.minZ) * sy);
  }

  // Buildings & rooftop decks
  for (const bd of snap.buildings) {
    ctx.fillStyle = bd.roof ? '#475569' : '#334155';
    ctx.fillRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * sx, (bd.maxZ - bd.minZ) * sy);
    if (bd.roof) {
      ctx.strokeStyle = 'rgba(34,211,238,0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(toX(bd.minX), toY(bd.minZ), (bd.maxX - bd.minX) * sx, (bd.maxZ - bd.minZ) * sy);
    }
  }

  // Ramps
  ctx.fillStyle = 'rgba(34,211,238,0.68)';
  for (const rm of snap.ramps) {
    ctx.fillRect(toX(rm.minX), toY(rm.minZ), (rm.maxX - rm.minX) * sx, (rm.maxZ - rm.minZ) * sy);
  }

  // Pickups
  for (const p of snap.pickups) {
    ctx.fillStyle = p.kind === 'heal' ? '#4ade80' : p.kind === 'boost' ? '#facc15' : '#38bdf8';
    ctx.fillRect(toX(p.x) - 3, toY(p.z) - 3, 6, 6);
  }

  // Beacons + labels
  ctx.font = '800 10px "Exo 2", sans-serif';
  ctx.textAlign = 'center';
  for (const bc of snap.beacons) {
    const bx = toX(bc.x);
    const by = toY(bc.z);
    const col = bc.state === 'online' ? '#4ade80' : bc.state === 'charging' ? '#ff2e55' : '#facc15';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(bc.label || `B${bc.id + 1}`, bx, by - 11);
  }

  // Evac Helipad LZ
  const lx = toX(snap.lz.x);
  const ly = toY(snap.lz.z);
  ctx.fillStyle = snap.lzActive ? '#4ade80' : 'rgba(74,222,128,0.55)';
  ctx.beginPath();
  ctx.arc(lx, ly, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#052216';
  ctx.font = '900 11px "Exo 2", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', lx, ly + 0.5);
  ctx.fillStyle = '#86efac';
  ctx.font = '800 10px "Exo 2", sans-serif';
  ctx.fillText('EVAC LZ', lx, ly - 15);

  // Zombies & Squad
  ctx.fillStyle = '#fb7185';
  for (const z of snap.zombies) {
    ctx.beginPath();
    ctx.arc(toX(z.x), toY(z.z), z.type === 'brute' ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const a of snap.actors) {
    ctx.fillStyle = a.role === 'zombie' ? '#f43f5e' : '#22d3ee';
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
    const isCoarse = matchMedia('(pointer: coarse)').matches;
    $('aimHint').hidden =
      locked || isCoarse || game.mode !== 'match' || game.paused || fullMapOpen || game.stagePhase === 'over';
  },
  onToggleFullMap: () => toggleFullMap(),
  onDanger(intensity) {
    $('dangerVignette').style.boxShadow =
      intensity > 0
        ? `inset 0 0 ${70 + intensity * 60}px rgba(244,63,94,${(intensity * 0.52).toFixed(2)})`
        : 'inset 0 0 120px rgba(244,63,94,0)';
  },
  onInfected(on) {
    $('infectVignette').hidden = !on;
  },
  onSend(msg) {
    if (net.connected) net.send(msg);
  },
  onHud(h) {
    document.querySelectorAll('#hStagePips [data-b]').forEach((sp) => {
      const idx = +sp.dataset.b;
      const b = h.beacons[idx];
      if (!b) return;
      sp.textContent = b.state === 'online' ? '✓' : b.state === 'charging' ? `${b.pct}%` : `B${idx + 1}`;
      sp.classList.toggle('done', b.state === 'online');
      sp.classList.toggle('charging', b.state === 'charging');
      sp.classList.toggle('active', b.state === 'charging');
    });
    const lzPip = document.querySelector('#hStagePips [data-lz]');
    if (lzPip) {
      lzPip.classList.toggle('done', h.stagePhase === 'extract' || h.stagePhase === 'over');
      lzPip.classList.toggle('active', h.stagePhase === 'extract');
    }

    const objText =
      h.stagePhase === 'start'
        ? 'GET READY'
        : h.stagePhase === 'extract'
          ? 'REACH EVAC LZ'
          : h.stagePhase === 'over'
            ? 'EVAC COMPLETE'
            : `BEACONS ${h.beaconsOnline}/3`;
    $('hObj').textContent = objText;
    $('hTimer').textContent = h.stagePhase === 'start' || h.stagePhase === 'extract' ? fmtClock(h.timer) : '';
    $('hCompass').textContent = h.nearestObj
      ? `${h.nearestObj.label} · ${h.bearing.dist}m ${h.bearing.cardinal}`
      : '';
    $('hHumans').textContent = String(h.humansAlive + h.extracted);
    $('hZombies').textContent = String(h.zombiesAlive);
    $('hHpFill').style.width = `${Math.max(0, Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100))}%`;
    $('hHpVal').textContent = String(h.hp);
    $('hStFill').style.width = `${h.stamina}%`;
    $('hStVal').textContent = h.boostT > 0 ? `⚡${h.boostT}s` : String(h.stamina);
    $('overchargePill').hidden = !(h.overchargeT > 0 && h.role === 'human');
    if (h.overchargeT > 0) $('hOverVal').textContent = `${h.overchargeT}s`;

    const isZ = h.role === 'zombie';
    $('hHumanBar').hidden = isZ;
    $('hZombieBar').hidden = !isZ;
    if (!isZ) {
      $('wSmg').classList.toggle('active', h.weapon === 'smg');
      $('wShot').classList.toggle('active', h.weapon === 'shotgun');
      $('wRifle').classList.toggle('active', h.weapon === 'rifle');
      $('wFlash').classList.toggle('active', !!h.flashlight);
      $('wCryo').textContent = h.cryoCool > 0 ? `G ${h.cryoCool}s` : 'G Cryo';
      $('wCryo').disabled = h.cryoCool > 0;
      $('hAmmo').textContent = h.reloading ? '...' : String(h.ammo);
      $('hMag').textContent = `/${h.mag}`;
    } else {
      $('zRage').textContent = h.rageCool > 0 ? `Q ${h.rageCool}s` : 'Q Rage Surge';
      $('zRage').disabled = h.rageCool > 0;
    }
    const ring = $('reloadRing');
    if (ring) {
      ring.toggleAttribute('hidden', !h.reloading);
      if (h.reloading) {
        const c = ring.querySelector('circle');
        if (c) c.style.strokeDashoffset = String(94.25 * (1 - (h.reloadRatio || 0)));
      }
    }
    renderWaypoints(h.waypoints);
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
                ? '<span style="color:#4ade80">Escaped!</span>'
                : r.role === 'zombie'
                  ? r.hp <= 0
                    ? '<span style="color:#f59e0b">Downed</span>'
                    : '<span style="color:#fb7185">Infected</span>'
                  : 'In Field'
            }</td><td>${r.hp}</td></tr>`,
        )
        .join('') +
      '</tbody>';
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
  onLeave() {
    renderRoom();
  },
  onError(msg) {
    room.err = msg;
    renderRoom();
  },
  onClose() {
    renderRoom();
  },
  onMsg(from, m) {
    if (m.t === 'start') {
      room.inMatch = true;
      showScreen(null);
      game.startMatch({
        online: true,
        isHost: net.isHost,
        localId: net.id,
        mapId: m.mapId,
        diff: m.diff,
        players: m.players.map((p) => ({
          ...p,
          kind: p.id === net.id ? 'local' : p.bot ? 'bot' : 'remote',
        })),
      });
    } else {
      game.applyNetMsg(from, m);
    }
  },
});

/* ---------- Dynamic Setup ---------- */
const soloMaps = $('soloMaps');
MAPS_META.forEach((m) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mapCard${m.id === soloCfg.mapId ? ' sel' : ''}`;
  b.innerHTML = `<b style="color:${m.accent}">${esc(m.name)}</b><small>${esc(m.blurb)}</small>`;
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

function startSolo() {
  const players = [{ id: 'me', name: save.name || 'You', role: soloCfg.role, kind: 'local' }];
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < 4; i++) {
    players.push({ id: `bot${i}`, name: names[i % names.length], role: 'human', kind: 'bot' });
  }
  showScreen(null);
  game.startMatch({
    online: false,
    isHost: true,
    localId: 'me',
    mapId: soloCfg.mapId,
    diff: soloCfg.diff,
    seed: Number.isFinite(urlSeed) ? urlSeed : null,
    players,
  });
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
$('onShare').onclick = () => {
  const link = `${location.origin}${location.pathname}?room=${room.code}`;
  navigator.clipboard?.writeText(link).catch(() => {});
  toast(`Room link copied: ${room.code}`);
};
$('onStart').onclick = () => {
  if (!net.isHost) return;
  const players = [{ id: net.id, name: save.name || 'Runner', role: 'human' }];
  for (const [id, name] of net.peers.entries()) players.push({ id, name, role: 'human' });
  const msg = { t: 'start', mapId: $('onMap').value, diff: $('onDiff').value, players };
  net.send(msg);
  showScreen(null);
  game.startMatch({
    online: true,
    isHost: true,
    localId: net.id,
    mapId: msg.mapId,
    diff: msg.diff,
    players: players.map((p) => ({ ...p, kind: p.id === net.id ? 'local' : 'remote' })),
  });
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
  showScreen(net.connected ? 'online' : 'home');
};
$('rAgain').onclick = () => {
  if (net.connected && net.isHost) $('onStart').click();
  else startSolo();
};
$('rMenu').onclick = () => {
  game.leaveMatch();
  showScreen(net.connected ? 'online' : 'home');
};
$('wSmg').onclick = () => game.switchWeapon('smg');
$('wShot').onclick = () => game.switchWeapon('shotgun');
$('wRifle').onclick = () => game.switchWeapon('rifle');
$('wCryo').onclick = () => game.throwCryo();
$('wFlash').onclick = () => game.toggleFlashlight();
$('zRage').onclick = () => game.triggerRage();
$('bFullMap').onclick = () => toggleFullMap(true);
$('fmClose').onclick = () => toggleFullMap(false);

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && game.mode === 'match' && game.stagePhase !== 'over') {
    if (fullMapOpen) {
      toggleFullMap(false);
      return;
    }
    if (!game.paused) {
      game.setPaused(true);
      showScreen('pause');
    } else {
      game.setPaused(false);
      showScreen(null);
    }
  }
});

// Touch controls
if (matchMedia('(pointer: coarse)').matches) {
  $('touchPad').hidden = false;
  const base = $('joyBase');
  const knob = $('joyKnob');
  let active = false;
  base.addEventListener('pointerdown', (e) => {
    active = true;
    base.setPointerCapture?.(e.pointerId);
  });
  base.addEventListener('pointermove', (e) => {
    if (!active) return;
    const r = base.getBoundingClientRect();
    const dx = Math.max(-32, Math.min(32, e.clientX - r.left - r.width / 2));
    const dy = Math.max(-32, Math.min(32, e.clientY - r.top - r.height / 2));
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    game.joy.x = dx / 32;
    game.joy.y = dy / 32;
  });
  const end = () => {
    active = false;
    knob.style.transform = '';
    game.joy.x = 0;
    game.joy.y = 0;
  };
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  $('bFireTouch').addEventListener('pointerdown', () => {
    game.firing = true;
    game.performPrimaryAction();
  });
  $('bFireTouch').addEventListener('pointerup', () => (game.firing = false));
  const touchWeapons = ['smg', 'shotgun', 'rifle'];
  $('bSwapTouch').onclick = () => {
    const idx = (touchWeapons.indexOf(game.weapon) + 1) % touchWeapons.length;
    game.switchWeapon(touchWeapons[idx]);
  };
  $('bReloadTouch').onclick = () => game.startReload();
  $('bCryoTouch').onclick = () => game.throwCryo();
  $('bJumpTouch').onclick = () => {
    const me = game.getLocal();
    if (me && me.grounded) {
      me.vy = 8.4;
      me.grounded = false;
    }
  };
}

if (DEV_HOST) {
  window.__GAME_DEBUG__ = {
    getState: () => ({ ...game.getDebugState(), errors: debugErrors.slice() }),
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
