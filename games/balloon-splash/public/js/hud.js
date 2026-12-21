/* On-screen HUD: dryness bar, balloon bar, minimap, prompts, kill feed. */

/* ================= HUD ================= */
const fx = $('fx'),
  fg = fx.getContext('2d');
let FW = 0,
  FH = 0;
function fxResize() {
  FW = fx.width = Math.max(1, innerWidth >> 1);
  FH = fx.height = Math.max(1, innerHeight >> 1);
}
fxResize();
let vw = innerWidth,
  vh = innerHeight;
function fitView() {
  vw = innerWidth;
  vh = innerHeight;
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();
  fxResize();
}
addEventListener('resize', fitView);
const sdrops = [];
function screenSplash(n) {
  if (state !== 'play') return;
  for (let i = 0; i < n && sdrops.length < 80; i++)
    sdrops.push({
      x: Math.random() * FW,
      y: Math.random() * FH * 0.95,
      r: ((4 + Math.random() * 11) * FW) / 700,
      vy: Math.random() * 8,
      life: 1.1 + Math.random() * 1.5,
    });
}
let fxDirty = false;
function drawFx(dt) {
  if (!sdrops.length) {
    if (fxDirty) {
      fg.clearRect(0, 0, FW, FH);
      fxDirty = false;
    }
    return;
  }
  fxDirty = true;
  fg.clearRect(0, 0, FW, FH);
  for (let i = sdrops.length - 1; i >= 0; i--) {
    const d = sdrops[i];
    d.life -= dt;
    if (d.life <= 0) {
      sdrops.splice(i, 1);
      continue;
    }
    d.vy += dt * Math.random() * 40;
    d.y += d.vy * dt;
    const a = Math.min(1, d.life);
    const g = fg.createRadialGradient(d.x - d.r * 0.35, d.y - d.r * 0.35, d.r * 0.05, d.x, d.y, d.r);
    g.addColorStop(0, `rgba(255,255,255,${0.6 * a})`);
    g.addColorStop(0.45, `rgba(180,220,255,${0.12 * a})`);
    g.addColorStop(0.85, `rgba(20,60,100,${0.32 * a})`);
    g.addColorStop(1, 'rgba(20,60,100,0)');
    fg.fillStyle = g;
    fg.beginPath();
    fg.ellipse(d.x, d.y, d.r, d.r * 1.18, 0, 0, 7);
    fg.fill();
  }
}
function banner(t, s) {
  const b = $('banner');
  b.textContent = t;
  if (s) {
    const sm = document.createElement('small');
    sm.textContent = s;
    b.append(sm);
  }
  b.style.transition = 'none';
  b.style.opacity = 1;
  b.style.transform = 'translate(-50%,-50%) scale(1.25)';
  requestAnimationFrame(() => {
    b.style.transition = 'transform .25s, opacity .6s 1.1s';
    b.style.transform = 'translate(-50%,-50%) scale(1)';
    b.style.opacity = 0;
  });
}
let hmT = 0;
function hitMarker(h) {
  const m = $('hitm');
  m.className = 'hud' + (h ? ' h' : '');
  m.style.transition = 'none';
  m.style.opacity = 1;
  hmT = 0.12;
}
function dmgDir(src) {
  const a = Math.atan2(src.x - player.pos.x, src.z - player.pos.z);
  let d = a - camYaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const e = $('dmgdir');
  e.style.transition = 'none';
  e.style.transform = `rotate(${(-d * 180) / Math.PI}deg)`;
  e.style.opacity = 1;
  requestAnimationFrame(() => {
    e.style.transition = 'opacity .8s .3s';
    e.style.opacity = 0;
  });
}
function toast(t, col) {
  const d = document.createElement('div');
  d.textContent = t;
  d.style.borderLeftColor = col;
  $('toasts').prepend(d);
  setTimeout(() => d.remove(), 2600);
  while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
}
function feed(a, b, me, sys) {
  const d = document.createElement('div');
  if (sys) {
    d.textContent = b;
  } else if (a) {
    const x = document.createElement('b'),
      y = document.createElement('em');
    x.textContent = a;
    y.textContent = b;
    d.append(x, ' soaked ', y);
  } else {
    const y = document.createElement('em');
    y.textContent = b;
    d.append(y, ' washed out');
  }
  if (me) d.style.outline = '2px solid #ffd23f';
  $('feed').prepend(d);
  setTimeout(() => d.remove(), 5500);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
}
function floatNum(p, n, h) {
  const e = document.createElement('div');
  e.className = 'num' + (h ? ' h' : '');
  e.textContent = h ? n + '!' : n;
  $('tags').appendChild(e);
  floaters.push({
    e,
    p: p.clone().add(_kv.set(Math.random() * 0.6 - 0.3, 0.3, Math.random() * 0.6 - 0.3)),
    t: 0,
  });
}
function renderBar() {
  const p = player;
  $('bar').innerHTML = TYPES.map((t, i) => {
    const n = t === 'water' ? '∞' : p.ammo[t];
    return `<div class="slot${p.sel === t ? ' on' : ''}${t !== 'water' && !p.ammo[t] ? ' empty' : ''}" data-t="${t}"><span class="k">${i + 1}</span><div class="bl" style="background:${hexs(BT[t].c)}"></div><span class="n">${n}</span></div>`;
  }).join('');
}
function renderAbil() {
  const a = player.ability;
  $('abn').textContent = a ? AB[a].n : 'No ability';
  $('abs').textContent = a ? AB[a].d : 'Find one in loot crates';
  $('abil').querySelector('.ic').style.background = a ? AB[a].c : '#ffffff40';
  const tb = $('tAb');
  tb.style.opacity = a ? 1 : 0.4;
  tb.style.background = a ? AB[a].c + 'cc' : '';
}
const mapC = $('map').getContext('2d');
let mapT = 0,
  hudT = 0;
function drawMap() {
  const c = mapC,
    S = 340,
    sc = S / 130,
    p = player;
  c.clearRect(0, 0, S, S);
  c.save();
  c.beginPath();
  c.roundRect ? c.roundRect(0, 0, S, S, 30) : c.rect(0, 0, S, S);
  c.clip();
  c.fillStyle = '#2f5a2a';
  c.fillRect(0, 0, S, S);
  c.translate(S / 2, S / 2);
  c.rotate(camYaw - Math.PI);
  const ox = p.pos.x,
    oz = p.pos.z,
    X = (x) => (x - ox) * sc,
    Z = (z) => (z - oz) * sc;
  c.fillStyle = '#2378a8';
  c.beginPath();
  c.arc(X(LAKE.x), Z(LAKE.z), (LAKE.r - 1) * sc, 0, 7);
  c.fill();
  c.fillStyle = '#3c3f44';
  for (let k = -75; k <= 45; k += 30) {
    c.fillRect(X(TOWN.x + k - 3), Z(TOWN.z - 79), 6 * sc, 128 * sc);
    c.fillRect(X(TOWN.x - 79), Z(TOWN.z + k - 3), 128 * sc, 6 * sc);
  }
  c.fillStyle = '#e8dcc4';
  for (const b of boxes) {
    if (b.off || b.max.x - b.min.x < 2) continue;
    c.fillRect(X(b.min.x), Z(b.min.z), (b.max.x - b.min.x) * sc, (b.max.z - b.min.z) * sc);
  }
  for (const cr of crates)
    if (!cr.open) {
      c.fillStyle = cr.drop ? '#ffb700' : '#3aa0ff';
      c.fillRect(X(cr.pos.x) - 7, Z(cr.pos.z) - 7, 14, 14);
    }
  for (const it of items) {
    c.fillStyle = RAR[it.d.rar] || '#fff';
    c.beginPath();
    c.arc(X(it.pos.x), Z(it.pos.z), 5, 0, 7);
    c.fill();
  }
  if (supply && supply.falling) {
    c.fillStyle = '#ffb700';
    c.beginPath();
    c.arc(X(supply.pos.x), Z(supply.pos.z), 14, 0, 7);
    c.fill();
  }
  for (const o of chars) {
    if (o === p || !o.active) continue;
    c.fillStyle = o.ko ? '#ffffff60' : o.kind === 'remote' ? hexs(ACCENTS[o.look.col]) : '#ff4f6b';
    c.beginPath();
    c.arc(X(o.pos.x), Z(o.pos.z), o.kind === 'remote' ? 11 : 8, 0, 7);
    c.fill();
  }
  c.restore();
  c.save();
  c.translate(S / 2, S / 2);
  c.fillStyle = '#ffd23f';
  c.strokeStyle = '#062a4a';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(0, -18);
  c.lineTo(12, 14);
  c.lineTo(0, 7);
  c.lineTo(-12, 14);
  c.closePath();
  c.stroke();
  c.fill();
  c.restore();
}
const _hp = new V3();
function updHUD(dt) {
  const p = player;
  if (hmT > 0) {
    hmT -= dt;
    if (hmT <= 0) {
      const m = $('hitm');
      m.style.transition = 'opacity .25s';
      m.style.opacity = 0;
    }
  }
  $('chg').style.strokeDashoffset = 138.2 * (1 - (p.charging ? p.charge : 0));
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.1;
    $('hpfill').style.width = Math.max(0, p.hp) + '%';
    $('hpn').textContent = Math.max(0, Math.ceil(p.hp));
    const m = Math.max(0, Math.ceil(matchT));
    $('timer').textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    $('goal').textContent = `You ${p.kos} / ${GOAL} splashes · Score ${p.score}`;
    const bf = [];
    if (p.armor) bf.push(`Raincoat ${Math.round(p.armor * 100)}%`);
    if (p.speedMul > 1) bf.push('Sneakers');
    if (p.slow > 0) bf.push('Slimed');
    if (p.frozen > 0) bf.push('Frozen');
    if (p.shield > 0) bf.push('Bubble ' + p.shield.toFixed(1));
    if (p.spawnProt > 0) bf.push('Spawn guard');
    $('buffs').innerHTML = bf.map((s) => `<span>${s}</span>`).join('');
    const cd = $('abcd');
    if (p.ability && p.abCd > 0) {
      const f = p.abCd / AB[p.ability].cd;
      cd.style.background = `conic-gradient(#062a4ad8 ${f * 360}deg,transparent 0)`;
      $('abk').textContent = Math.ceil(p.abCd);
      $('tAb').textContent = Math.ceil(p.abCd);
    } else {
      cd.style.background = 'none';
      $('abk').textContent =
        inputMode === 'pad' ? padLabel(SET.pad.ability) : isTouch() ? 'Q' : keyLabel(SET.kb.ability);
      $('tAb').textContent = p.ability ? AB[p.ability].n.split(' ')[0] : 'Skill';
    }
    let pr = '';
    if (inputMode === 'kb' && !locked && !noLock && state === 'play')
      pr = 'Click the game to aim with the mouse';
    else if (p.state === 'alive') {
      const bc = nearCrate(p);
      const kk =
        inputMode === 'pad' ? padGlyph(SET.pad.use) : isTouch() ? '' : `<kbd>${keyLabel(SET.kb.use)}</kbd>`;
      if (bc) pr = `${kk}Open ${bc.drop ? 'supply drop' : 'loot crate'}`;
      else {
        const it = swapTarget(p);
        if (it) pr = `${kk}Swap to ${AB[it.d.t].n}`;
      }
    }
    const pe = $('prompt');
    pe.hidden = !pr;
    if (pr && pe.innerHTML !== pr) pe.innerHTML = pr;
  }
  mapT -= dt;
  if (mapT <= 0) {
    mapT = 0.1;
    drawMap();
  }
  if (!$('board').hidden) renderBoard();
}
function renderBoard() {
  const s = chars
    .filter((c) => c.active || c.kos || c.deaths)
    .sort((a, b) => b.kos - a.kos || a.deaths - b.deaths);
  $('board').innerHTML =
    '<h3>Splash board</h3><table><tr><td>Otter</td><td>Splashes</td><td>Soaked</td><td>Face hits</td></tr>' +
    s
      .map(
        (c) =>
          `<tr class="${c.isPlayer ? 'me' : ''}"><td>${esc(c.name)}${c.kind === 'bot' ? ' <small style="opacity:.6">bot</small>' : ''}</td><td>${c.kos}</td><td>${c.deaths}</td><td>${c.faces}</td></tr>`,
      )
      .join('') +
    '</table>';
}
function updTags(dt) {
  const w = innerWidth,
    h = innerHeight;
  for (const c of chars) {
    if (!c.tag) continue;
    const show = c.active && state !== 'menu' && !c.ko;
    let vis = false;
    if (show) {
      _hp.copy(c.J[HD]).addScaledVector(UP, 0.42);
      const d = camera.position.distanceTo(_hp);
      if (d < (c.kind === 'remote' ? 120 : 48)) {
        _hp.project(camera);
        if (_hp.z < 1) {
          vis = true;
          c.tag.style.transform = `translate(${(_hp.x * 0.5 + 0.5) * w}px,${(-_hp.y * 0.5 + 0.5) * h}px) translate(-50%,-100%)`;
          c.tag.style.opacity = clamp(1.6 - d / 30, c.kind === 'remote' ? 0.7 : 0.25, 1);
          c.tagBar.style.width = Math.max(0, c.hp) + '%';
        }
      }
    }
    c.tag.style.display = vis ? '' : 'none';
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.t += dt;
    if (f.t > 0.9) {
      f.e.remove();
      floaters.splice(i, 1);
      continue;
    }
    _hp
      .copy(f.p)
      .addScaledVector(UP, f.t * 1.2)
      .project(camera);
    f.e.style.display = _hp.z < 1 ? '' : 'none';
    f.e.style.opacity = 1 - f.t / 0.9;
    f.e.style.transform = `translate(${(_hp.x * 0.5 + 0.5) * w}px,${(-_hp.y * 0.5 + 0.5) * h}px) translate(-50%,-50%)`;
  }
}
