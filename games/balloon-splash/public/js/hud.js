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
  renderer.setPixelRatio(pace.ratio);
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();
  fxResize();
}
addEventListener('resize', fitView);
fitView();
const sdrops = [];
function screenSplash(n) {
  if (state !== 'play') return;
  for (let i = 0; i < n && sdrops.length < 80; i++) {
    const big = Math.random() ** 2.4;
    sdrops.push({
      x: Math.random(),
      y: Math.random() * 0.95,
      r: 0.006 + big * 0.03, // in screen heights
      vy: 0,
      runs: big > 0.3 && Math.random() < 0.6, // heavy enough to run down the glass
      wait: Math.random() * 0.6,
      k: Math.floor(Math.random() * 4),
      life: 1.2 + Math.random() * 1.8,
    });
  }
}
/* A drop, four sorts of it: red and green say which way it bends the light, blue is the glint in it. */
const dropPics = (() => {
  const S = 96;
  return [0, 1, 2, 3].map((q) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const d = g.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const [u, v] = [(x / S) * 2.2 - 1.1, (y / S) * 2.2 - 1.1];
        const a = Math.atan2(v, u);
        const R =
          0.86 + 0.09 * Math.sin(a * 2 + q * 2.1) + 0.05 * Math.sin(a * 3 + q * 4.7) + (v > 0 ? 0.05 : 0);
        const r = Math.hypot(u, v) / R;
        const k = (y * S + x) * 4;
        const bend = Math.min(1, r) ** 1.6 / (Math.hypot(u, v) || 1);
        const glint =
          Math.max(0, 1 - Math.hypot(u + 0.3, v + 0.42) * 5) +
          0.45 * Math.max(0, 1 - Math.abs(r - 0.86) * 9) * (v > 0.2 ? 1 : 0);
        d.data[k] = 127.5 + 127 * u * bend;
        d.data[k + 1] = 127.5 + 127 * v * bend;
        d.data[k + 2] = Math.min(1, glint) * 255;
        d.data[k + 3] = clamp((1 - r) * 9, 0, 1) * 255;
      }
    g.putImageData(d, 0, 0);
    return c;
  });
})();
let fxDirty = false;
function drawFx(dt) {
  if (!sdrops.length && !fxDirty) return;
  // on High the picture itself is bent by them (post.js); on Low they are painted over it
  const c = gfxPost ? gfxPost.lens : fx;
  const g = gfxPost ? (c.g ??= c.getContext('2d')) : fg;
  const [w, h] = [c.width, c.height];
  g.clearRect(0, 0, w, h);
  const wide = (w * vh) / (h * vw); // (the picture may be squeezed)
  for (let i = sdrops.length - 1; i >= 0; i--) {
    const d = sdrops[i];
    d.life -= dt;
    if (d.life <= 0 || d.y > 1.1) {
      sdrops.splice(i, 1);
      continue;
    }
    if (d.runs && (d.wait -= dt) < 0) {
      d.vy += dt * (0.25 + Math.random() * 0.9);
      if (Math.random() < dt * 5) d.vy *= 0.3; // catches, and runs on
      d.y += d.vy * dt;
    }
    const r = d.r * h * Math.min(1, d.life * 2.5);
    const long = 1.1 + Math.min(1.3, d.vy * 3);
    const [x, y, rx, ry] = [d.x * w, d.y * h, r * wide * (1.12 - long * 0.12), r * long];
    if (gfxPost) g.drawImage(dropPics[d.k], x - rx * 1.1, y - ry * 1.1, rx * 2.2, ry * 2.2);
    else {
      const p = g.createRadialGradient(x - rx * 0.3, y - ry * 0.4, r * 0.05, x, y, r);
      const a = Math.min(1, d.life);
      p.addColorStop(0, `rgba(255,255,255,${0.55 * a})`);
      p.addColorStop(0.3, `rgba(226,236,236,${0.1 * a})`);
      p.addColorStop(0.86, `rgba(18,34,38,${0.3 * a})`);
      p.addColorStop(1, 'rgba(18,34,38,0)');
      g.fillStyle = p;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, 7);
      g.fill();
    }
  }
  fxDirty = sdrops.length > 0;
  if (gfxPost) gfxPost.wet(sdrops.length);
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
  if (me) d.style.outline = '1px solid #ee8a58';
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
    return `<div class="slot${p.sel === t ? ' on' : ''}${t !== 'water' && !p.ammo[t] ? ' empty' : ''}" data-t="${t}"><span class="k">${i + 1}</span><div class="bl" style="--c:${hexs(BT[t].c)}"></div><span class="n">${n}</span></div>`;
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
/** The whole place from above, drawn once from the real ground, streets and roofs. */
let chart = null;
function drawChart() {
  const S = 2 * W;
  const base = document.createElement('canvas');
  base.width = base.height = S;
  const g = base.getContext('2d');
  const px = g.createImageData(S, S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const [x, z] = [i - W + 0.5, j - W + 0.5];
      const h = terrainH(x, z);
      let c;
      const way = paved(x, z);
      if (inLake(x, z) && h < WATER_Y) c = h > WATER_Y - 1.1 ? [70, 132, 130] : [32, 86, 96];
      else if (way === 1) c = [88, 90, 91];
      else if (way && !LAND.lawnAt(x, z)) c = [178, 160, 138];
      else if (Math.abs(shoreD(x, z)) < 9 && h < 1.4) c = [212, 194, 152];
      else {
        const l = way ? LAND.lawnAt(x, z) : 1 - LAND.pathAt(x, z);
        c = [150 - 58 * l, 128 - 6 * l, 92 - 30 * l];
      }
      // slopes facing the sun are lighter
      const s = way === 1 ? 1 : clamp(1 + (h - terrainH(x + 1.5, z + 1.5)) * 0.28, 0.72, 1.25);
      const k = (j * S + i) * 4;
      for (let n = 0; n < 3; n++) px.data[k + n] = c[n] * s;
      px.data[k + 3] = 255;
    }
  g.putImageData(px, 0, 0);
  const big = document.createElement('canvas');
  const q = 4;
  big.width = big.height = S * q;
  const b = big.getContext('2d');
  b.imageSmoothingQuality = 'high';
  b.drawImage(base, 0, 0, S * q, S * q);
  b.scale(q, q);
  b.translate(W, W);
  for (const d of MAP.decks) {
    b.fillStyle = d.kind === 'slip' ? '#a59a8a' : '#a98a62';
    b.fillRect(Math.min(d.x0, d.x1), Math.min(d.z0, d.z1), Math.abs(d.x1 - d.x0), Math.abs(d.z1 - d.z0));
  }
  for (const t of MAP.trees) {
    b.fillStyle = '#3f5c30';
    b.beginPath();
    b.arc(t.x, t.z, 1.7, 0, 7);
    b.fill();
  }
  for (const h of MAP.houses) {
    const [x, z] = [h.x - h.w / 2, h.z - h.d / 2];
    b.fillStyle = h.roof === 'flat' ? '#d5c8b0' : '#bb6644';
    b.fillRect(x, z, h.w, h.d);
    if (h.roof !== 'flat') {
      // the side of the roof away from the sun
      b.fillStyle = '#00000038';
      if (h.roof === 'x') b.fillRect(x, z, h.w, h.d / 2);
      else b.fillRect(x, z, h.w / 2, h.d);
    }
    b.strokeStyle = '#3a2418';
    b.lineWidth = 0.35;
    b.strokeRect(x, z, h.w, h.d);
  }
  return big;
}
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
  c.fillStyle = '#1d4d55';
  c.fillRect(0, 0, S, S);
  c.translate(S / 2, S / 2);
  c.rotate(camYaw - Math.PI);
  const ox = p.pos.x,
    oz = p.pos.z,
    X = (x) => (x - ox) * sc,
    Z = (z) => (z - oz) * sc;
  chart ??= drawChart();
  c.drawImage(chart, X(-W), Z(-W), 2 * W * sc, 2 * W * sc);
  for (const cr of crates)
    if (!cr.open) {
      c.fillStyle = cr.drop ? '#e2683a' : '#c79a5c';
      c.fillRect(X(cr.pos.x) - 7, Z(cr.pos.z) - 7, 14, 14);
    }
  for (const it of items) {
    c.fillStyle = RAR[it.d.rar] || '#fff';
    c.beginPath();
    c.arc(X(it.pos.x), Z(it.pos.z), 5, 0, 7);
    c.fill();
  }
  if (supply && supply.falling) {
    c.fillStyle = '#e2683a';
    c.beginPath();
    c.arc(X(supply.pos.x), Z(supply.pos.z), 14, 0, 7);
    c.fill();
  }
  for (const o of chars) {
    if (o === p || !o.active) continue;
    c.fillStyle = o.ko ? '#ffffff60' : o.kind === 'remote' ? hexs(ACCENTS[o.look.col]) : '#d9532c';
    c.beginPath();
    c.arc(X(o.pos.x), Z(o.pos.z), o.kind === 'remote' ? 11 : 8, 0, 7);
    c.fill();
  }
  c.restore();
  c.save();
  c.translate(S / 2, S / 2);
  c.fillStyle = '#f5ecdb';
  c.strokeStyle = '#0c262c';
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
    $('goal').textContent = `You\u00a0${p.kos}\u00a0/\u00a0${GOAL}\u00a0splashes · Score\u00a0${p.score}`;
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
      cd.style.background = `conic-gradient(#0c262cd8 ${f * 360}deg,transparent 0)`;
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
