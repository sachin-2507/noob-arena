// Procedural PBR canvas textures (diffuse, bump, roughness) for Rail Rush tracks, trains, barriers, buildings and neon ceiling.
const THREE = window.THREE;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toTex(c, repeatX = 1, repeatY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (srgb) {
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    else t.encoding = THREE.sRGBEncoding;
  }
  t.anisotropy = 4;
  return t;
}

export function createTextures() {
  const laneCenters = [100, 256, 412];
  const rng = makeRng(1337);

  // 1. 3-lane railway ballast + weathered wood sleepers + iron tie plates + gleaming steel rails
  const [tc, tx] = makeCanvas(512, 512);
  const [tb, tbx] = makeCanvas(512, 512);
  const [tr, trx] = makeCanvas(512, 512);

  tx.fillStyle = '#16141b';
  tx.fillRect(0, 0, 512, 512);
  tbx.fillStyle = '#1e1e1e';
  tbx.fillRect(0, 0, 512, 512);
  trx.fillStyle = '#ebebeb';
  trx.fillRect(0, 0, 512, 512);

  // Crushed granite ballast, as on a real track bed: irregular angular stones (5-7 sided), each with a dark
  // shadow edge, a lit upper facet and dark gaps between them; drawn wrapped so the tile repeats seamlessly
  const stoneColors = ['#323037', '#3b3940', '#45434a', '#4f4d53', '#2c2a31', '#423d3b', '#39353a'];
  const poly = (ctx, pts, ox, oy, k, dx, dy) => {
    ctx.beginPath();
    pts.forEach(([px, py], j) => {
      const x = ox + dx + px * k,
        y = oy + dy + py * k;
      if (j) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
  };
  for (let i = 0; i < 9000; i++) {
    const sx = rng() * 512,
      sy = rng() * 512,
      r = 2.2 + rng() * 2.8,
      n = 5 + ((rng() * 3) | 0),
      a0 = rng() * 6.28;
    const pts = [];
    for (let j = 0; j < n; j++) {
      const a = a0 + (j / n) * 6.283 + (rng() - 0.5) * 0.7;
      const rr = r * (0.65 + rng() * 0.45);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.85]);
    }
    const col = stoneColors[(rng() * stoneColors.length) | 0];
    const bVal = 110 + ((rng() * 70) | 0);
    for (const ox of [0, -512, 512])
      for (const oy of [0, -512, 512]) {
        const x = sx + ox,
          y = sy + oy;
        if (x < -8 || x > 520 || y < -8 || y > 520) continue;
        tx.fillStyle = 'rgba(6,5,10,0.55)';
        poly(tx, pts, x, y, 1.08, 0.7, 0.9); // shadow edge, down-right
        tx.fillStyle = col;
        poly(tx, pts, x, y, 1, 0, 0);
        tx.fillStyle = 'rgba(255,250,245,0.13)';
        poly(tx, pts, x, y, 0.55, -r * 0.22, -r * 0.25); // lit facet
        tbx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        poly(tbx, pts, x, y, 1, 0, 0);
        tbx.fillStyle = `rgb(${bVal + 55},${bVal + 55},${bVal + 55})`;
        poly(tbx, pts, x, y, 0.5, -r * 0.2, -r * 0.22);
      }
  }

  for (const cx of laneCenters) {
    // Recessed darker ballast trough under each track
    const grad = tx.createLinearGradient(cx - 64, 0, cx + 64, 0);
    grad.addColorStop(0, 'rgba(10,8,16,0.0)');
    grad.addColorStop(0.2, 'rgba(10,8,16,0.45)');
    grad.addColorStop(0.5, 'rgba(12,10,18,0.35)');
    grad.addColorStop(0.8, 'rgba(10,8,16,0.45)');
    grad.addColorStop(1, 'rgba(10,8,16,0.0)');
    tx.fillStyle = grad;
    tx.fillRect(cx - 64, 0, 128, 512);

    // Subtle third-rail / cable conduit alongside track
    tx.fillStyle = '#2c303f';
    tx.fillRect(cx + 49, 0, 6, 512);
    tbx.fillStyle = '#9a9a9a';
    tbx.fillRect(cx + 49, 0, 6, 512);

    // Weathered creosote wood sleepers with wood grain & iron tie plates
    for (let y = 0; y < 512; y += 32) {
      // Drop shadow under sleeper
      tx.fillStyle = 'rgba(0,0,0,0.42)';
      tx.fillRect(cx - 52, y + 18, 104, 5);

      // Sleeper timber body
      tx.fillStyle = '#473127';
      tx.fillRect(cx - 52, y + 6, 104, 14);
      tbx.fillStyle = '#b4b4b4';
      tbx.fillRect(cx - 52, y + 6, 104, 14);
      trx.fillStyle = '#d6d6d6';
      trx.fillRect(cx - 52, y + 6, 104, 14);

      // Wood grain streaks & beveled edge
      tx.fillStyle = '#5e4234';
      tx.fillRect(cx - 52, y + 6, 104, 3);
      tx.fillStyle = '#2f1e17';
      tx.fillRect(cx - 52, y + 17, 104, 3);
      for (let g = 0; g < 3; g++) {
        tx.fillStyle = 'rgba(22,12,8,0.45)';
        tx.fillRect(cx - 48 + g * 12, y + 9 + (g % 2) * 3, 28, 1.5);
      }

      // Iron tie plates & spikes under both rails
      for (const dx of [-34, 34]) {
        tx.fillStyle = '#3d4352';
        tx.fillRect(cx + dx - 8, y + 5, 16, 16);
        tbx.fillStyle = '#d4d4d4';
        tbx.fillRect(cx + dx - 8, y + 5, 16, 16);
        trx.fillStyle = '#7c7c7c';
        trx.fillRect(cx + dx - 8, y + 5, 16, 16);
        // 4 rail spikes/clips
        tx.fillStyle = '#8b96ab';
        tx.fillRect(cx + dx - 6, y + 7, 2, 2);
        tx.fillRect(cx + dx + 4, y + 7, 2, 2);
        tx.fillRect(cx + dx - 6, y + 17, 2, 2);
        tx.fillRect(cx + dx + 4, y + 17, 2, 2);
      }
    }

    // Twin steel rails (rusted web + polished gleaming running crown)
    for (const dx of [-34, 34]) {
      const rx = cx + dx;
      // Rail base / shadow
      tx.fillStyle = 'rgba(0,0,0,0.45)';
      tx.fillRect(rx - 6, 0, 12, 512);
      // Rusted steel web
      tx.fillStyle = '#4e3f3b';
      tx.fillRect(rx - 4, 0, 8, 512);
      // Polished steel rail crown
      const railG = tx.createLinearGradient(rx - 3, 0, rx + 3, 0);
      railG.addColorStop(0, '#7888a4');
      railG.addColorStop(0.35, '#eef5ff');
      railG.addColorStop(0.65, '#cfdcf2');
      railG.addColorStop(1, '#687690');
      tx.fillStyle = railG;
      tx.fillRect(rx - 2.5, 0, 5, 512);

      // High bump & low roughness (shiny!) on the rail crown
      tbx.fillStyle = '#ffffff';
      tbx.fillRect(rx - 3, 0, 6, 512);
      trx.fillStyle = '#282828';
      trx.fillRect(rx - 3, 0, 6, 512);
    }
  }

  const track = toTex(tc, 1, 6, true);
  const trackBump = toTex(tb, 1, 6, false);
  const trackRough = toTex(tr, 1, 6, false);

  // 2. Corrugated stainless-steel subway train sides + multi-layer graffiti + bump/roughness
  const palettes = [
    { base: '#a9b5c9', livery: '#1478d6', accent: '#ff3b7f', pop: '#ffd23f', tag: 'RUSH' },
    { base: '#b2bccb', livery: '#e85d22', accent: '#ffd23f', pop: '#18d4be', tag: 'VOLT' },
    { base: '#9ca8bd', livery: '#6929e6', accent: '#00f0ff', pop: '#ff4f8b', tag: 'APEX' },
    { base: '#adb8c7', livery: '#11a367', accent: '#00e5ff', pop: '#ffe45e', tag: 'FLOW' },
  ];

  // Shared train side bump & roughness maps (corrugated steel ribs, panel seams, window recesses)
  const [tsb, tsbx] = makeCanvas(512, 256);
  const [tsr, tsrx] = makeCanvas(512, 256);
  tsbx.fillStyle = '#808080';
  tsbx.fillRect(0, 0, 512, 256);
  tsrx.fillStyle = '#686868';
  tsrx.fillRect(0, 0, 512, 256);

  // Horizontal stainless steel corrugation fluting
  for (let y = 18; y < 204; y += 5) {
    tsbx.fillStyle = '#b8b8b8';
    tsbx.fillRect(0, y, 512, 2);
    tsbx.fillStyle = '#4c4c4c';
    tsbx.fillRect(0, y + 2, 512, 2);
  }
  // Vertical panel seams & rivets
  for (let x = 0; x < 512; x += 128) {
    tsbx.fillStyle = '#383838';
    tsbx.fillRect(x, 0, 2, 256);
    for (let y = 24; y < 200; y += 16) {
      tsbx.fillStyle = '#e0e0e0';
      tsbx.fillRect(x + 4, y, 2, 2);
    }
  }
  // Lower chassis skirt (matte)
  tsbx.fillStyle = '#525252';
  tsbx.fillRect(0, 206, 512, 50);
  tsrx.fillStyle = '#c8c8c8';
  tsrx.fillRect(0, 206, 512, 50);

  // Window & door recesses in bump/roughness
  for (let x = 22; x < 484; x += 62) {
    const isDoor = ((x - 22) / 62) % 3 === 1;
    if (isDoor) {
      tsbx.fillStyle = '#404040';
      tsbx.fillRect(x - 2, 34, 48, 168);
      tsbx.fillStyle = '#1f1f1f';
      tsbx.fillRect(x + 21, 34, 2, 168);
      tsbx.fillStyle = '#252525';
      tsbx.fillRect(x + 3, 44, 16, 72);
      tsbx.fillRect(x + 25, 44, 16, 72);
      tsrx.fillStyle = '#181818';
      tsrx.fillRect(x + 3, 44, 16, 72);
      tsrx.fillRect(x + 25, 44, 16, 72);
    } else {
      tsbx.fillStyle = '#282828';
      tsbx.fillRect(x, 44, 44, 68);
      tsrx.fillStyle = '#161616';
      tsrx.fillRect(x + 3, 47, 38, 62);
    }
  }

  const trainSideBump = toTex(tsb, 1, 1, false);
  const trainSideRough = toTex(tsr, 1, 1, false);

  const trainSides = palettes.map((pal, pIdx) => {
    const [c, g] = makeCanvas(512, 256);
    const prng = makeRng(900 + pIdx * 71);

    // Brushed stainless steel body gradient
    const steelG = g.createLinearGradient(0, 0, 0, 206);
    steelG.addColorStop(0, '#cad3e2');
    steelG.addColorStop(0.18, pal.base);
    steelG.addColorStop(0.55, '#8c99af');
    steelG.addColorStop(0.88, pal.base);
    steelG.addColorStop(1, '#6f7b91');
    g.fillStyle = steelG;
    g.fillRect(0, 0, 512, 206);

    // Corrugation shading lines
    for (let y = 18; y < 204; y += 5) {
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect(0, y, 512, 1.5);
      g.fillStyle = 'rgba(15,20,35,0.18)';
      g.fillRect(0, y + 2, 512, 1.5);
    }

    // Livery stripe band
    g.fillStyle = pal.livery;
    g.fillRect(0, 126, 512, 34);
    g.fillStyle = pal.accent;
    g.fillRect(0, 160, 512, 8);
    g.fillStyle = '#1b2030';
    g.fillRect(0, 206, 512, 50);

    // Undercarriage louver vents & equipment boxes
    for (let vx = 18; vx < 490; vx += 88) {
      g.fillStyle = '#121520';
      g.fillRect(vx, 214, 62, 30);
      g.fillStyle = '#2d354c';
      for (let vy = 217; vy < 242; vy += 5) {
        g.fillRect(vx + 4, vy, 54, 2);
      }
    }

    // Multi-layer street graffiti mural across lower & mid side
    g.save();
    // Layer 1: soft spray halo + paint drips
    for (let i = 0; i < 14; i++) {
      const gx = 30 + prng() * 450;
      const gy = 135 + prng() * 62;
      const rad = 22 + prng() * 26;
      const rg = g.createRadialGradient(gx, gy, 2, gx, gy, rad);
      rg.addColorStop(0, i % 2 ? pal.accent : pal.pop);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.38;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(gx, gy, rad, 0, Math.PI * 2);
      g.fill();
    }
    // Layer 2: wildstyle throwie letters / bold geometric blobs with dark shadow outline
    g.globalAlpha = 0.94;
    for (let i = 0; i < 7; i++) {
      const lx = 55 + i * 64 + (prng() - 0.5) * 14;
      const ly = 166 + (prng() - 0.5) * 18;
      const rw = 28 + prng() * 14;
      const rh = 19 + prng() * 10;
      const rot = (prng() - 0.5) * 0.55;
      // Drop shadow outline
      g.fillStyle = '#10101b';
      g.beginPath();
      g.ellipse(lx + 3, ly + 4, rw + 3, rh + 3, rot, 0, Math.PI * 2);
      g.fill();
      // Main spray fill
      const fillG = g.createLinearGradient(lx - rw, ly - rh, lx + rw, ly + rh);
      fillG.addColorStop(0, i % 2 === 0 ? pal.pop : pal.accent);
      fillG.addColorStop(1, i % 2 === 0 ? pal.accent : pal.livery);
      g.fillStyle = fillG;
      g.beginPath();
      g.ellipse(lx, ly, rw, rh, rot, 0, Math.PI * 2);
      g.fill();
      // Crisp white highlight slash
      g.fillStyle = 'rgba(255,255,255,0.72)';
      g.beginPath();
      g.ellipse(lx - 5, ly - 5, rw * 0.45, rh * 0.22, rot - 0.2, 0, Math.PI * 2);
      g.fill();
      // Spray drips
      g.fillStyle = i % 2 === 0 ? pal.pop : pal.accent;
      g.fillRect(lx - 6, ly + rh * 0.7, 2.5, 12 + prng() * 16);
      g.fillRect(lx + 7, ly + rh * 0.6, 2, 8 + prng() * 14);
    }
    // Layer 3: bold tag lettering overlay
    g.font = '900 32px sans-serif';
    g.lineWidth = 6;
    g.strokeStyle = '#0e0e18';
    g.strokeText(pal.tag, 26 + pIdx * 18, 186);
    g.fillStyle = '#ffffff';
    g.fillText(pal.tag, 26 + pIdx * 18, 186);
    g.restore();

    // Vertical panel seams & weathered grime streaks
    for (let x = 0; x < 512; x += 128) {
      g.fillStyle = 'rgba(10,14,24,0.5)';
      g.fillRect(x, 0, 2, 206);
    }

    // Passenger doors & darkened reflective tinted windows
    for (let x = 22; x < 484; x += 62) {
      const isDoor = ((x - 22) / 62) % 3 === 1;
      if (isDoor) {
        // Double subway sliding door frame
        g.fillStyle = '#4b556b';
        g.fillRect(x - 2, 34, 48, 168);
        g.fillStyle = '#181e2c';
        g.fillRect(x + 21, 34, 2, 168);
        for (const dx of [3, 25]) {
          g.fillStyle = '#111622';
          g.fillRect(x + dx - 2, 42, 20, 76);
          const wg = g.createLinearGradient(x + dx, 44, x + dx + 16, 116);
          wg.addColorStop(0, '#3a5f7a');
          wg.addColorStop(0.4, '#132236');
          wg.addColorStop(1, '#090e18');
          g.fillStyle = wg;
          g.fillRect(x + dx, 44, 16, 72);
          g.fillStyle = 'rgba(180,235,255,0.28)';
          g.fillRect(x + dx + 2, 46, 5, 58);
        }
      } else {
        // Recessed rubber gasket + darkened reflective car window
        g.fillStyle = '#131722';
        g.fillRect(x, 44, 44, 68);
        const wg = g.createLinearGradient(x + 3, 47, x + 41, 109);
        wg.addColorStop(0, '#5889ab');
        wg.addColorStop(0.35, '#192a40');
        wg.addColorStop(0.7, '#0d1522');
        wg.addColorStop(1, '#1b2c44');
        g.fillStyle = wg;
        g.fillRect(x + 3, 47, 38, 62);
        // Subtle interior ceiling bar + diagonal sky reflection
        g.fillStyle = 'rgba(255, 224, 160, 0.16)';
        g.fillRect(x + 5, 52, 34, 6);
        g.fillStyle = 'rgba(210, 245, 255, 0.28)';
        g.beginPath();
        g.moveTo(x + 5, 49);
        g.lineTo(x + 17, 49);
        g.lineTo(x + 9, 106);
        g.lineTo(x + 5, 106);
        g.closePath();
        g.fill();
      }
    }

    // Roof drip rail highlight
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillRect(0, 0, 512, 10);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 10, 512, 4);

    return toTex(c, 1, 1, true);
  });

  // 3. Train front face (dark reflective cab windshield, wipers, LED header, headlights, anticlimber)
  const destNames = ['EXPRESS', 'DOWNTOWN', 'MIDTOWN', 'AIRPORT'];
  const trainFronts = palettes.map((pal, idx) => {
    const [c, g] = makeCanvas(256, 256);
    const fg = g.createLinearGradient(0, 0, 0, 256);
    fg.addColorStop(0, '#c6d0e0');
    fg.addColorStop(0.55, pal.base);
    fg.addColorStop(1, '#5d6980');
    g.fillStyle = fg;
    g.fillRect(0, 0, 256, 256);

    // Livery front stripe
    g.fillStyle = pal.livery;
    g.fillRect(0, 134, 256, 30);
    g.fillStyle = pal.accent;
    g.fillRect(0, 164, 256, 6);

    // Dark cab windshield surround
    g.fillStyle = '#121622';
    g.fillRect(20, 34, 216, 94);
    // Split cab glass with darkened reflective gradient + center pillar
    const glassG = g.createLinearGradient(28, 40, 228, 120);
    glassG.addColorStop(0, '#4f7c9e');
    glassG.addColorStop(0.35, '#132235');
    glassG.addColorStop(0.7, '#0a101b');
    glassG.addColorStop(1, '#1e354d');
    g.fillStyle = glassG;
    g.fillRect(28, 40, 200, 80);
    // Subtle warm console glow inside cab
    g.fillStyle = 'rgba(0, 230, 255, 0.22)';
    g.fillRect(40, 106, 68, 8);
    // Diagonal windshield reflection
    g.fillStyle = 'rgba(215, 245, 255, 0.25)';
    g.beginPath();
    g.moveTo(34, 42);
    g.lineTo(74, 42);
    g.lineTo(48, 118);
    g.lineTo(34, 118);
    g.closePath();
    g.fill();
    // Center rubber mullion + twin wiper blades
    g.fillStyle = '#121622';
    g.fillRect(124, 38, 8, 84);
    g.strokeStyle = '#0a0c12';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(64, 118);
    g.lineTo(96, 56);
    g.moveTo(164, 118);
    g.lineTo(196, 56);
    g.stroke();

    // Glowing LED destination header box
    g.fillStyle = '#0b0d14';
    g.fillRect(54, 9, 148, 21);
    g.fillStyle = pal.accent;
    g.font = 'bold 14px monospace';
    g.textAlign = 'center';
    g.fillText(destNames[idx % destNames.length], 128, 24);
    g.textAlign = 'left';

    // Recessed headlight housings & tail markers
    for (const hx of [46, 210]) {
      g.fillStyle = '#181e2c';
      g.beginPath();
      g.arc(hx, 190, 20, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff9d6';
      g.beginPath();
      g.arc(hx, 190, 13, 0, Math.PI * 2);
      g.fill();
    }
    // Red marker lights near upper corners
    g.fillStyle = '#ff2947';
    g.fillRect(12, 42, 6, 14);
    g.fillRect(238, 42, 6, 14);

    // Ribbed steel anticlimber bumper
    g.fillStyle = '#1c2130';
    g.fillRect(0, 216, 256, 40);
    g.fillStyle = '#384159';
    for (let y = 220; y < 252; y += 6) {
      g.fillRect(10, y, 236, 3);
    }
    return toTex(c, 1, 1, true);
  });

  // 4. Corrugated Train Roof
  const [trc, trcg] = makeCanvas(256, 512);
  const [trb, trbg] = makeCanvas(256, 512);
  trcg.fillStyle = '#9aa6ba';
  trcg.fillRect(0, 0, 256, 512);
  trbg.fillStyle = '#808080';
  trbg.fillRect(0, 0, 256, 512);
  for (let x = 16; x < 240; x += 10) {
    trcg.fillStyle = 'rgba(255,255,255,0.22)';
    trcg.fillRect(x, 0, 3, 512);
    trcg.fillStyle = 'rgba(20,25,38,0.22)';
    trcg.fillRect(x + 4, 0, 3, 512);
    trbg.fillStyle = '#c8c8c8';
    trbg.fillRect(x, 0, 4, 512);
    trbg.fillStyle = '#484848';
    trbg.fillRect(x + 4, 0, 4, 512);
  }
  // Center anti-slip maintenance walkway
  trcg.fillStyle = '#586276';
  trcg.fillRect(92, 0, 72, 512);
  for (let y = 0; y < 512; y += 64) {
    trcg.fillStyle = 'rgba(0,0,0,0.35)';
    trcg.fillRect(0, y, 256, 3);
    trbg.fillStyle = '#303030';
    trbg.fillRect(0, y, 256, 3);
  }
  const trainRoof = toTex(trc, 1, 1, true);
  const trainRoofBump = toTex(trb, 1, 1, false);

  // 5. Weathered hazard stripes + bump
  const [hzb, hzbx] = makeCanvas(256, 128);
  hzbx.fillStyle = '#888888';
  hzbx.fillRect(0, 0, 256, 128);
  for (let x = 8; x < 256; x += 60) {
    hzbx.fillStyle = '#e0e0e0';
    hzbx.fillRect(x, 8, 4, 4);
    hzbx.fillRect(x, 116, 4, 4);
  }
  const hazardBump = toTex(hzb, 1, 1, false);

  function makeHazard(c1, c2, seed) {
    const [c, g] = makeCanvas(256, 128);
    const hr = makeRng(seed);
    g.fillStyle = c1;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = c2;
    for (let x = -128; x < 384; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 24, 0);
      g.lineTo(x + 88, 128);
      g.lineTo(x + 64, 128);
      g.closePath();
      g.fill();
    }
    // Industrial scuffing & metallic wear chips
    for (let i = 0; i < 180; i++) {
      g.fillStyle = i % 3 === 0 ? 'rgba(180,190,205,0.28)' : 'rgba(12,12,18,0.22)';
      g.fillRect(hr() * 256, hr() * 128, 2 + hr() * 8, 1 + hr() * 3);
    }
    // Top/bottom steel border trim
    g.fillStyle = 'rgba(20,24,34,0.65)';
    g.fillRect(0, 0, 256, 6);
    g.fillRect(0, 122, 256, 6);
    return toTex(c, 1, 1, true);
  }
  const hazardYellow = makeHazard('#f5c427', '#1a1822', 401);
  const hazardRed = makeHazard('#ea334e', '#eef2f7', 402);

  // 6. Steel-grate boarding ramp with hazard curbs
  const [rgc, rgg] = makeCanvas(256, 512);
  const [rgb, rgbg] = makeCanvas(256, 512);
  rgg.fillStyle = '#333b4d';
  rgg.fillRect(0, 0, 256, 512);
  rgbg.fillStyle = '#404040';
  rgbg.fillRect(0, 0, 256, 512);
  // Steel grating crossbars
  for (let y = 0; y < 512; y += 16) {
    rgg.fillStyle = '#5f6c85';
    rgg.fillRect(22, y, 212, 4);
    rgbg.fillStyle = '#c8c8c8';
    rgbg.fillRect(22, y, 212, 4);
  }
  for (let x = 28; x < 230; x += 22) {
    rgg.fillStyle = '#4c566e';
    rgg.fillRect(x, 0, 5, 512);
    rgbg.fillStyle = '#b4b4b4';
    rgbg.fillRect(x, 0, 5, 512);
  }
  // Yellow/black hazard edge curbs
  for (const ex of [0, 234]) {
    rgg.fillStyle = '#f2bf24';
    rgg.fillRect(ex, 0, 22, 512);
    rgg.fillStyle = '#181a24';
    for (let y = 0; y < 512; y += 32) {
      rgg.fillRect(ex, y, 22, 14);
    }
    rgbg.fillStyle = '#e0e0e0';
    rgbg.fillRect(ex, 0, 22, 512);
  }
  const rampGrate = toTex(rgc, 1, 2, true);
  const rampGrateBump = toTex(rgb, 1, 2, false);

  // 7. Urban brick/concrete/glass building facade + bump
  const [bc, bg] = makeCanvas(256, 512);
  const [bb, bbg] = makeCanvas(256, 512);
  const brng = makeRng(707);

  bg.fillStyle = '#252236';
  bg.fillRect(0, 0, 256, 512);
  bbg.fillStyle = '#9a9a9a';
  bbg.fillRect(0, 0, 256, 512);

  // Concrete/brick horizontal courses
  for (let y = 0; y < 512; y += 16) {
    bg.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0.14)';
    bg.fillRect(0, y, 256, 2);
    bbg.fillStyle = '#686868';
    bbg.fillRect(0, y, 256, 2);
  }
  // Vertical architectural pilasters
  for (const px of [0, 124, 246]) {
    bg.fillStyle = '#332f4a';
    bg.fillRect(px, 0, 10, 512);
    bbg.fillStyle = '#d4d4d4';
    bbg.fillRect(px, 0, 10, 512);
  }

  for (let y = 20; y < 488; y += 40) {
    for (let x = 18; x < 232; x += 36) {
      if (x > 110 && x < 136) continue; // keep center pilaster clean
      // Stone lintel & sill
      bg.fillStyle = '#403b59';
      bg.fillRect(x - 2, y - 4, 26, 4);
      bg.fillRect(x - 2, y + 26, 26, 4);
      bbg.fillStyle = '#e0e0e0';
      bbg.fillRect(x - 2, y - 4, 26, 4);
      bbg.fillRect(x - 2, y + 26, 26, 4);

      // Window recess
      bg.fillStyle = '#0e101c';
      bg.fillRect(x, y, 22, 26);
      bbg.fillStyle = '#282828';
      bbg.fillRect(x, y, 22, 26);

      const roll = brng();
      if (roll < 0.42) {
        // Warm lit apartment window
        bg.fillStyle = roll < 0.2 ? '#ffcf6e' : '#ffe39e';
        bg.fillRect(x + 2, y + 2, 18, 22);
        // Window muntin cross
        bg.fillStyle = '#282230';
        bg.fillRect(x + 10, y + 2, 2, 22);
        bg.fillRect(x + 2, y + 12, 18, 2);
      } else if (roll < 0.68) {
        // Cool cyan/office glow
        bg.fillStyle = '#5ccfff';
        bg.fillRect(x + 2, y + 2, 18, 22);
        bg.fillStyle = '#1b2840';
        bg.fillRect(x + 2, y + 2, 18, 7); // blinds
      } else {
        // Dark reflective glass
        const dg = bg.createLinearGradient(x, y, x + 20, y + 24);
        dg.addColorStop(0, '#2a3d5a');
        dg.addColorStop(1, '#0b0e18');
        bg.fillStyle = dg;
        bg.fillRect(x + 2, y + 2, 18, 22);
      }
    }
  }
  const building = toTex(bc, 1, 2, true);
  const buildingBump = toTex(bb, 1, 2, false);

  // 8. Platform concrete with tactile yellow edge strip
  const [cc, cg] = makeCanvas(256, 512);
  const [cb, cbg] = makeCanvas(256, 512);
  cg.fillStyle = '#38334c';
  cg.fillRect(0, 0, 256, 512);
  cbg.fillStyle = '#909090';
  cbg.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) {
    cg.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    cg.fillRect(rng() * 256, rng() * 512, 3, 3);
  }
  for (let y = 0; y < 512; y += 64) {
    cg.fillStyle = 'rgba(0,0,0,0.35)';
    cg.fillRect(0, y, 256, 3);
    cbg.fillStyle = '#404040';
    cbg.fillRect(0, y, 256, 3);
  }
  // Tactile yellow warning strip on edges
  cg.fillStyle = '#e8b923';
  cg.fillRect(0, 0, 14, 512);
  cg.fillRect(242, 0, 14, 512);
  const concrete = toTex(cc, 1, 4, true);
  const concreteBump = toTex(cb, 1, 4, false);

  // 9. Crisp cyberpunk neon ceiling grid (Gravity Portal dimension)
  const [nc, ng] = makeCanvas(512, 512);
  ng.fillStyle = '#070518';
  ng.fillRect(0, 0, 512, 512);
  // Subtle ceiling coffer recessed squares
  ng.fillStyle = '#0d092b';
  for (let y = 8; y < 512; y += 64) {
    for (let x = 8; x < 512; x += 64) {
      ng.fillRect(x, y, 48, 48);
    }
  }
  // Glowing cyan structural grid
  ng.strokeStyle = 'rgba(0, 240, 255, 0.55)';
  ng.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ng.beginPath();
    ng.moveTo(i, 0);
    ng.lineTo(i, 512);
    ng.stroke();
    ng.beginPath();
    ng.moveTo(0, i);
    ng.lineTo(512, i);
    ng.stroke();
  }
  // Bright intersection nodes
  ng.fillStyle = '#8ef8ff';
  for (let y = 0; y <= 512; y += 64) {
    for (let x = 0; x <= 512; x += 64) {
      ng.fillRect(x - 3, y - 3, 6, 6);
    }
  }
  // Magenta inverted track guideways
  for (const cx of laneCenters) {
    ng.fillStyle = 'rgba(255, 46, 147, 0.65)';
    ng.fillRect(cx - 36, 0, 5, 512);
    ng.fillRect(cx + 31, 0, 5, 512);
    ng.fillStyle = 'rgba(255, 160, 220, 0.85)';
    ng.fillRect(cx - 35, 0, 2, 512);
    ng.fillRect(cx + 32, 0, 2, 512);
  }
  const neonGrid = toTex(nc, 1, 6, true);

  return {
    track,
    trackBump,
    trackRough,
    trainSides,
    trainSideBump,
    trainSideRough,
    trainFronts,
    trainRoof,
    trainRoofBump,
    hazardYellow,
    hazardRed,
    hazardBump,
    rampGrate,
    rampGrateBump,
    building,
    buildingBump,
    concrete,
    concreteBump,
    neonGrid,
  };
}
