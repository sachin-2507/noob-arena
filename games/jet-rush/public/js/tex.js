// Textures painted on canvases at load time (no image files to download).
import { mulberry } from './logic.js';

let ANISO = 4;
export const setAniso = (n) => (ANISO = n);

const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
  if (o.srgb !== false) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = ANISO;
  return t;
}

// Tileable smooth noise in 0..1 (value noise, a few octaves).
function vnoise(w, h, cell, seed, oct = 3) {
  const out = new Float32Array(w * h);
  const rnd = mulberry(seed);
  let amp = 1,
    tot = 0;
  for (let o = 0; o < oct; o++) {
    const gw = Math.max(1, Math.round(w / cell)),
      gh = Math.max(1, Math.round(h / cell));
    const grid = new Float32Array(gw * gh).map(() => rnd());
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * gh,
        y0 = Math.floor(fy),
        ty = fy - y0,
        sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * gw,
          x0 = Math.floor(fx),
          tx = fx - x0,
          sx = tx * tx * (3 - 2 * tx);
        const a = grid[(y0 % gh) * gw + (x0 % gw)],
          b = grid[(y0 % gh) * gw + ((x0 + 1) % gw)],
          c = grid[((y0 + 1) % gh) * gw + (x0 % gw)],
          d = grid[((y0 + 1) % gh) * gw + ((x0 + 1) % gw)];
        out[y * w + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    tot += amp;
    amp *= 0.5;
    cell /= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

// Paints a palette over smooth noise with per-pixel grain.
function paintNoise(g, w, h, palette, cell, seed, grain = 18) {
  const n = vnoise(w, h, cell, seed),
    rnd = mulberry(seed + 7);
  const cols = palette.map(hex),
    img = g.getImageData(0, 0, w, h),
    p = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.min(0.999, Math.max(0, (n[i] - 0.2) / 0.6)) * (cols.length - 1);
    const a = cols[Math.floor(v)],
      b = cols[Math.min(cols.length - 1, Math.floor(v) + 1)],
      f = v - Math.floor(v),
      j = (rnd() - 0.5) * grain;
    p[i * 4] = a[0] + (b[0] - a[0]) * f + j;
    p[i * 4 + 1] = a[1] + (b[1] - a[1]) * f + j;
    p[i * 4 + 2] = a[2] + (b[2] - a[2]) * f + j;
    p[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// Speckles of light and dark grit (the aggregate in asphalt and concrete).
function grit(g, w, h, n, seed, dark = 0.14, light = 0.08) {
  const r = mulberry(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle =
      r() < 0.55 ? `rgba(0,0,0,${dark * (0.5 + r())})` : `rgba(255,255,255,${light * (0.5 + r())})`;
    const s = 1 + r() * 1.6;
    g.fillRect(r() * w, r() * h, s, s);
  }
}

// Where the lane centres and the jets' downwash bands sit across the road (u, 0..1).
const LANES = [1 / 6, 1 / 2, 5 / 6];
const BANDS = LANES.flatMap((c) => [c - 0.055, c + 0.055]);

/** Road surface: asphalt grit, polished bands, repairs, cracks and worn paint. One tile = 24 m. */
export function asphaltTex(theme) {
  const base = theme.night ? ['#26282d', '#2f3136', '#383a40'] : ['#37393e', '#414348', '#4b4d53'];
  return canvasTex(512, 1024, (g, w, h) => {
    paintNoise(g, w, h, base, 64, 11, 22);
    grit(g, w, h, 14000, 5);
    // darker, smoother bands where the jets' downwash has polished the surface
    for (const c of BANDS) {
      const x = w * c,
        gr = g.createLinearGradient(x - 18, 0, x + 18, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.5, 'rgba(0,0,0,0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - 18, 0, 36, h);
    }
    // repair patches: a slightly different tone with crisp edges
    const r = mulberry(6);
    for (let i = 0; i < 7; i++) {
      const x = r() * w * 0.9,
        y = r() * h,
        pw = 40 + r() * 90,
        ph = 50 + r() * 160;
      g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.035)';
      g.fillRect(x, y, pw, ph);
      g.strokeStyle = 'rgba(0,0,0,0.22)';
      g.lineWidth = 1.5;
      g.strokeRect(x, y, pw, ph);
    }
    // sealed cracks (black tar lines)
    g.strokeStyle = 'rgba(12,12,14,0.45)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      let x = r() * w,
        y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 7; k++) g.lineTo((x += (r() - 0.5) * 34), (y += r() * 28));
      g.stroke();
    }
    // paint: solid edge lines, dashed lane lines (3 m of every 8 m in the 24 m tile)
    g.fillStyle = theme.night ? '#d8d6cf' : '#efeee8';
    g.fillRect(14, 0, 12, h);
    g.fillRect(w - 26, 0, 12, h);
    for (let k = 0; k < 3; k++) {
      const y = (k * h) / 3;
      g.fillRect(w / 3 - 5, y, 10, h / 8);
      g.fillRect((2 * w) / 3 - 5, y, 10, h / 8);
    }
    // worn paint: grit and scuffs over the lines
    const r2 = mulberry(9);
    for (let i = 0; i < 2600; i++) {
      const x = [20, w - 20, w / 3, (2 * w) / 3][i % 4] + (r2() - 0.5) * 12;
      g.fillStyle = `rgba(40,40,44,${0.2 + r2() * 0.45})`;
      g.fillRect(x, r2() * h, 1 + r2() * 2.5, 1 + r2() * 3);
    }
  });
}

/** Roughness for the road (green channel, like three.js reads it): smoother bands and paint, puddles when wet. */
export function asphaltRoughTex(theme) {
  return canvasTex(
    128,
    256,
    (g, w, h) => {
      const v = (x) => `rgb(0,${Math.round(x * 255)},0)`;
      g.fillStyle = v(theme.wet ? 0.5 : 0.92);
      g.fillRect(0, 0, w, h);
      for (const c of BANDS) {
        g.fillStyle = v(theme.wet ? 0.34 : 0.74);
        g.fillRect(w * c - 4, 0, 8, h);
      }
      g.fillStyle = v(theme.wet ? 0.3 : 0.6);
      g.fillRect(3, 0, 4, h);
      g.fillRect(w - 7, 0, 4, h);
      if (theme.wet) {
        // puddles: mirror-smooth blobs that pick up the city lights
        const r = mulberry(14);
        for (let i = 0; i < 22; i++) {
          const x = r() * w,
            y = r() * h,
            rx = 4 + r() * 16,
            ry = 6 + r() * 30;
          const gr = g.createRadialGradient(x, y, 0, x, y, 1);
          gr.addColorStop(0, v(0.04));
          gr.addColorStop(0.7, v(0.1));
          gr.addColorStop(1, v(0.5));
          g.save();
          g.translate(x, y);
          g.scale(rx, ry);
          g.fillStyle = gr;
          g.beginPath();
          g.arc(0, 0, 1, 0, 7);
          g.fill();
          g.restore();
        }
      }
    },
    { srgb: false },
  );
}

/** Dark brake marks along the lanes (transparent), laid over the road before tight corners. */
export const skidTex = () =>
  canvasTex(256, 512, (g, w, h) => {
    const r = mulberry(17);
    for (let i = 0; i < 46; i++) {
      const c = BANDS[Math.floor(r() * BANDS.length)] + (r() - 0.5) * 0.06,
        len = h * (0.25 + r() * 0.6),
        y0 = r() * h,
        wd = 2 + r() * 4,
        a = 0.18 + r() * 0.3;
      let x = c * w;
      for (let y = 0; y < len; y += 4) {
        const f = Math.sin((y / len) * Math.PI);
        x += (r() - 0.5) * 0.8;
        g.fillStyle = `rgba(6,6,8,${a * f})`;
        g.fillRect(x, (y0 + y) % h, wd, 4);
      }
    }
  });

export const curbTex = (color = '#c8302c') =>
  canvasTex(32, 128, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#f0efea';
    g.fillRect(0, h / 2, w, h / 2);
    // the slope itself is real geometry now; the texture adds what a real kerb's surface has: shallow
    // transverse ribs across each block (a dark groove under a lit lip), worn paint and tyre rubber
    for (let y = 3; y < h; y += 8) {
      if (y % (h / 2) < 4) continue;
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.fillRect(0, y, w, 2);
      g.fillStyle = 'rgba(255,255,255,0.1)';
      g.fillRect(0, y + 2, w, 1);
    }
    for (let i = 0; i < 140; i++) {
      g.fillStyle = Math.random() < 0.6 ? 'rgba(20,18,18,0.16)' : 'rgba(255,255,255,0.08)';
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.32)';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, h / 2, w, 2);
  });

export const groundTex = (theme, repeat) =>
  canvasTex(512, 512, (g, w, h) => paintNoise(g, w, h, theme.ground, 128, 3, 22), {
    repeat: [repeat, repeat],
  });

export const gravelTex = (theme) =>
  canvasTex(256, 256, (g, w, h) => {
    const dark = theme.ground.map((c) => {
      const [r, gg, b] = hex(c);
      const m = (x) =>
        Math.round(x * 0.55 + 60)
          .toString(16)
          .padStart(2, '0');
      return '#' + m(r) + m(gg) + m(b);
    });
    paintNoise(g, w, h, dark, 16, 9, 40);
  });

export const rockTex = (theme) =>
  canvasTex(512, 512, (g, w, h) => {
    paintNoise(g, w, h, theme.rock, 96, 21, 30);
    // horizontal strata
    const r = mulberry(4);
    for (let y = 0; y < h; y += 6 + r() * 18) {
      g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.08})`;
      g.fillRect(0, y, w, 2 + r() * 4);
    }
  });

export const wallTex = () =>
  canvasTex(128, 256, (g, w, h) => {
    paintNoise(g, w, h, ['#c9ccd1', '#d8dbe0', '#e4e6ea'], 32, 2, 10);
    g.fillStyle = '#1f5fbf';
    g.fillRect(w * 0.45, 0, w * 0.22, h);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, 0, w * 0.12, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, h - 3, w, 3);
  });

export const concreteTex = () =>
  canvasTex(256, 256, (g, w, h) => {
    paintNoise(g, w, h, ['#8f9196', '#a3a5aa', '#b4b6bb'], 48, 17, 18);
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
  });

/**
 * Tunnel lining. u runs round the arch (0 = left foot, 1 = right foot), v along the tunnel, one tile =
 * one light spacing. `wall` is the u where the straight wall ends and the curved ceiling starts.
 */
export const tunnelTex = (wall = 0.1) =>
  canvasTex(512, 256, (g, w, h) => {
    // painted concrete ceiling
    paintNoise(g, w, h, ['#7c7a75', '#8b8984', '#999792'], 48, 31, 16);
    grit(g, w, h, 2500, 32, 0.1, 0.05);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 0, w, 3); // segment joint
    // glazed tiles on the straight walls (both sides), with grime low down
    for (const [x0, x1] of [
      [0, wall],
      [1 - wall, 1],
    ]) {
      const a = x0 * w,
        b = x1 * w;
      g.fillStyle = '#d9dcd8';
      g.fillRect(a, 0, b - a, h);
      g.strokeStyle = 'rgba(60,64,66,0.35)';
      g.lineWidth = 1;
      for (let y = 0; y < h; y += 16) {
        g.beginPath();
        g.moveTo(a, y + 0.5);
        g.lineTo(b, y + 0.5);
        g.stroke();
      }
      for (let x = a; x < b; x += 8) {
        g.beginPath();
        g.moveTo(x + 0.5, 0);
        g.lineTo(x + 0.5, h);
        g.stroke();
      }
      // dark kick plate and the amber reflective stripe at jet height
      const foot = x0 === 0 ? a : b - (b - a) * 0.24;
      g.fillStyle = '#34373b';
      g.fillRect(foot, 0, (b - a) * 0.24, h);
      const st = x0 === 0 ? a + (b - a) * 0.3 : b - (b - a) * 0.36;
      g.fillStyle = '#f0b43a';
      g.fillRect(st, 0, (b - a) * 0.06, h);
      const gr = g.createLinearGradient(x0 === 0 ? a : b, 0, x0 === 0 ? b : a, 0);
      gr.addColorStop(0, 'rgba(20,18,16,0.35)');
      gr.addColorStop(0.5, 'rgba(20,18,16,0.06)');
      gr.addColorStop(1, 'rgba(20,18,16,0)');
      g.fillStyle = gr;
      g.fillRect(a, 0, b - a, h);
    }
    // cable trays along the ceiling edge
    g.fillStyle = 'rgba(30,30,32,0.55)';
    g.fillRect(w * (wall + 0.04), 0, 5, h);
    g.fillRect(w * (1 - wall - 0.04) - 5, 0, 5, h);
  });

/**
 * Baked light for the tunnel lining (an emissive map): a bright patch round each ceiling light at
 * u = us[k], v = 0, washing down the walls. Lights sit one tile apart, so the rhythm matches.
 */
export const tunnelGlowTex = (us) =>
  canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const u of us)
      for (const y of [0, h]) {
        const blob = (rx, ry, a) => {
          g.save();
          g.translate(u * w, y);
          g.scale(rx, ry);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          gr.addColorStop(0, `rgba(255,255,255,${a})`);
          gr.addColorStop(0.35, `rgba(255,255,255,${a * 0.45})`);
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr;
          g.beginPath();
          g.arc(0, 0, 1, 0, 7);
          g.fill();
          g.restore();
        };
        blob(w * 0.07, h * 0.22, 0.9);
        blob(w * 0.3, h * 0.5, 0.35);
      }
  });

/** Pools of light on the tunnel road (additive), one row per tile at v = 0, matching the ceiling lights. */
export const tunnelPoolTex = (lat = 0.2) =>
  canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const u of [0.5 - lat, 0.5 + lat])
      for (const y of [0, h]) {
        g.save();
        g.translate(u * w, y);
        g.scale(w * 0.2, h * 0.42);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.2)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(0, 0, 1, 0, 7);
        g.fill();
        g.restore();
      }
  });

export const checkerTex = (cols = 16, rows = 2) =>
  canvasTex(cols * 16, rows * 16, (g) => {
    for (let x = 0; x < cols; x++)
      for (let y = 0; y < rows; y++) {
        g.fillStyle = (x + y) % 2 ? '#151515' : '#f4f4f4';
        g.fillRect(x * 16, y * 16, 16, 16);
      }
  });

export const bannerTex = (text, bg = '#d63b36') =>
  canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = (x / 32) % 2 ? '#111' : '#f4f4f4';
      g.fillRect(x, 0, 32, 14);
      g.fillRect(x + 16 - ((x / 32) % 2) * 0, h - 14, 32, 14);
    }
    g.fillStyle = '#fff';
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });

export const chevronTex = () => {
  const t = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = 'rgba(255,140,20,0.28)';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb43a';
    for (let k = 0; k < 4; k++) {
      const y = 6 + k * 64;
      g.beginPath();
      g.moveTo(10, y);
      g.lineTo(w / 2, y + 38);
      g.lineTo(w - 10, y);
      g.lineTo(w - 10, y + 18);
      g.lineTo(w / 2, y + 56);
      g.lineTo(10, y + 18);
      g.fill();
    }
  });
  return t;
};

export const glowTex = (inner = 'rgba(140,215,255,0.95)', mid = 'rgba(60,150,255,0.35)') =>
  canvasTex(
    128,
    128,
    (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, inner);
      r.addColorStop(0.45, mid);
      r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
    },
    { clamp: true },
  );

/** Four soft cumulus clouds in a 2 x 2 atlas: bright tops, greyer bellies. */
export const cloudTex = () =>
  canvasTex(
    512,
    256,
    (g) => {
      const r = mulberry(8);
      for (let c = 0; c < 4; c++) {
        const ox = (c % 2) * 256,
          oy = Math.floor(c / 2) * 128;
        g.save();
        g.beginPath();
        g.rect(ox, oy, 256, 128);
        g.clip();
        const n = 16 + c * 5;
        for (let i = 0; i < n; i++) {
          const t = r(),
            x = ox + 40 + t * 176,
            y = oy + 70 - Math.sin(t * Math.PI) * (20 + r() * 22) + r() * 14,
            rad = 14 + r() * 26 * (0.6 + Math.sin(t * Math.PI));
          const gr = g.createRadialGradient(x, y, 0, x, y, rad);
          gr.addColorStop(0, 'rgba(255,255,255,0.6)');
          gr.addColorStop(0.6, 'rgba(255,255,255,0.32)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        // shade the bellies
        g.globalCompositeOperation = 'source-atop';
        const sh = g.createLinearGradient(0, oy + 40, 0, oy + 110);
        sh.addColorStop(0, 'rgba(255,255,255,0)');
        sh.addColorStop(1, 'rgba(120,130,150,0.55)');
        g.fillStyle = sh;
        g.fillRect(ox, oy, 256, 128);
        g.restore();
      }
    },
    { clamp: true },
  );

export function windowsTex(seed, night) {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = night ? '#15171d' : '#5d636e';
    g.fillRect(0, 0, w, h);
    const r = mulberry(seed);
    const lit = ['#ffd98a', '#ffe7b8', '#bfe3ff', '#fff2d6', '#ffc46b'];
    for (let y = 4; y < h; y += 16)
      for (let x = 4; x < w; x += 16) {
        const on = r() < (night ? 0.42 : 0.15);
        g.fillStyle = on ? lit[Math.floor(r() * lit.length)] : night ? '#22262f' : '#3a4250';
        g.fillRect(x, y, 10, 11);
      }
  });
}

export const crowdTex = () =>
  canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#2b2f38';
    g.fillRect(0, 0, w, h);
    const r = mulberry(12);
    const cols = ['#d63b36', '#1d6fd6', '#f2d43a', '#ffffff', '#1d9e75', '#e04f8c', '#ef9f27', '#222'];
    for (let y = 6; y < h; y += 12)
      for (let x = 2; x < w; x += 7) {
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.beginPath();
        g.arc(x + r() * 2, y + r() * 2, 2.6, 0, 7);
        g.fill();
      }
  });

export function labelTex(text) {
  return canvasTex(
    256,
    64,
    (g) => {
      g.fillStyle = 'rgba(10,14,24,0.6)';
      g.beginPath();
      g.roundRect ? g.roundRect(28, 8, 200, 48, 14) : g.rect(28, 8, 200, 48);
      g.fill();
      g.fillStyle = '#fff';
      g.font = '700 30px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 128, 33);
    },
    { clamp: true },
  );
}

/** Ripples for water: a tileable normal map made from noise. */
export function waterNormalTex() {
  const w = 256,
    h = 256,
    n = vnoise(w, h, 32, 41, 4);
  return canvasTex(
    w,
    h,
    (g) => {
      const img = g.createImageData(w, h),
        p = img.data;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const dx = n[y * w + ((x + 1) % w)] - n[y * w + ((x - 1 + w) % w)];
          const dy = n[((y + 1) % h) * w + x] - n[((y - 1 + h) % h) * w + x];
          p[i * 4] = 128 + dx * 900;
          p[i * 4 + 1] = 128 + dy * 900;
          p[i * 4 + 2] = 255;
          p[i * 4 + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    },
    { srgb: false },
  );
}

/**
 * Advertising for made-up brands, one per row of an atlas (rows x 4:1). Each row has a dark frame;
 * `frame(row)` gives a uv inside it, for the backs and posts of boards.
 */
export const BRANDS = [
  { name: 'ZIPPLE', tag: 'FIZZ FASTER', bg: '#d8312c', fg: '#ffffff', mark: 'bubbles' },
  { name: 'VOLTRA', tag: 'POWER CELLS', bg: '#141b33', fg: '#ffd23f', mark: 'bolt' },
  { name: 'HOVERSNAX', tag: 'CRUNCH AT MACH 2', bg: '#f08a24', fg: '#2a1406', mark: 'ring' },
  { name: 'NEBULO', tag: 'JET FUEL', bg: '#5b2bb5', fg: '#ffffff', mark: 'star' },
  { name: 'KITEWAVE', tag: 'ALWAYS ON', bg: '#0f9c95', fg: '#ffffff', mark: 'wave' },
  { name: 'JET RUSH', tag: 'NOOB ARENA', bg: '#121418', fg: '#ff4d3a', mark: 'chev' },
  { name: 'GLIMMO', tag: 'SEE THE LINE', bg: '#f6d33c', fg: '#16161a', mark: 'ring' },
  { name: 'NOOB ARENA', tag: 'PLAY FREE', bg: '#1d6fd6', fg: '#ffffff', mark: 'star' },
];
export function adAtlas() {
  const W = 512,
    H = 128,
    n = BRANDS.length;
  const tex = canvasTex(W, H * n, (g) => {
    BRANDS.forEach((b, k) => {
      const y = k * H;
      g.fillStyle = b.bg;
      g.fillRect(0, y, W, H);
      const sh = g.createLinearGradient(0, y, 0, y + H);
      sh.addColorStop(0, 'rgba(255,255,255,0.16)');
      sh.addColorStop(0.5, 'rgba(255,255,255,0)');
      sh.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = sh;
      g.fillRect(0, y, W, H);
      // the mark
      g.fillStyle = b.fg;
      g.strokeStyle = b.fg;
      g.lineWidth = 7;
      const cx = 70,
        cy = y + H / 2;
      g.beginPath();
      if (b.mark === 'bolt') {
        g.moveTo(cx + 8, cy - 38);
        g.lineTo(cx - 20, cy + 6);
        g.lineTo(cx, cy + 6);
        g.lineTo(cx - 10, cy + 38);
        g.lineTo(cx + 22, cy - 8);
        g.lineTo(cx + 2, cy - 8);
        g.closePath();
        g.fill();
      } else if (b.mark === 'star') {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2,
            rr = i % 2 ? 15 : 36;
          g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
        g.closePath();
        g.fill();
      } else if (b.mark === 'bubbles') {
        for (const [dx, dy, rr] of [
          [-12, 12, 18],
          [14, -6, 12],
          [4, -30, 7],
        ]) {
          g.moveTo(cx + dx + rr, cy + dy);
          g.arc(cx + dx, cy + dy, rr, 0, 7);
        }
        g.stroke();
      } else if (b.mark === 'wave') {
        for (let i = 0; i < 3; i++) {
          g.moveTo(cx - 34, cy - 16 + i * 16);
          g.bezierCurveTo(cx - 12, cy - 34 + i * 16, cx + 12, cy + 2 + i * 16, cx + 34, cy - 16 + i * 16);
        }
        g.stroke();
      } else if (b.mark === 'chev') {
        for (let i = 0; i < 2; i++) {
          g.moveTo(cx - 30 + i * 26, cy - 30);
          g.lineTo(cx - 6 + i * 26, cy);
          g.lineTo(cx - 30 + i * 26, cy + 30);
        }
        g.lineWidth = 11;
        g.stroke();
      } else {
        g.arc(cx, cy, 30, 0, 7);
        g.stroke();
        g.beginPath();
        g.arc(cx, cy, 12, 0, 7);
        g.fill();
      }
      // name and tag line
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      let fs = 62;
      g.font = `900 ${fs}px system-ui, sans-serif`;
      while (g.measureText(b.name).width > W - 150 && fs > 30)
        g.font = `900 ${(fs -= 2)}px system-ui, sans-serif`;
      g.fillText(b.name, 122, cy - 10);
      g.globalAlpha = 0.8;
      g.font = '700 22px system-ui, sans-serif';
      g.fillText(b.tag, 125, cy + 34);
      g.globalAlpha = 1;
      // frame
      g.strokeStyle = '#2a2d33';
      g.lineWidth = 12;
      g.strokeRect(6, y + 6, W - 12, H - 12);
    });
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return {
    tex,
    rows: n,
    /** uv rectangle [u0, v0, u1, v1] of a brand's face (v up, three.js style). */
    rect: (k) => [0.02, 1 - (k + 1) / n + 0.02 / n, 0.98, 1 - k / n - 0.02 / n],
    /** a uv inside a row's dark frame. */
    frame: (k) => [0.004, 1 - (k + 0.5) / n],
  };
}

/** Flag cloth: white with a soft emblem, tinted per flag by instance colour. Pole side at u = 0. */
export const flagTex = () =>
  canvasTex(64, 32, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.beginPath();
    g.moveTo(w * 0.35, 0);
    g.lineTo(w * 0.62, 0);
    g.lineTo(w * 0.42, h);
    g.lineTo(w * 0.15, h);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, 0, 3, h);
  });

/** The bright end of a tunnel seen from inside (additive card over the opening): brightest low in the middle. */
export const exitGlowTex = () =>
  canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h);
      g.scale(w * 0.62, h * 1.05);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, '#fff');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.75)');
      gr.addColorStop(1, 'rgba(255,255,255,0.12)');
      g.fillStyle = gr;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    },
    { clamp: true },
  );
