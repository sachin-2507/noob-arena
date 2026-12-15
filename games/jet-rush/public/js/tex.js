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

export function asphaltTex(theme) {
  const base = theme.night ? ['#2a2c31', '#34363c', '#3d3f46'] : ['#393b40', '#43454b', '#4c4e55'];
  return canvasTex(512, 1024, (g, w, h) => {
    paintNoise(g, w, h, base, 64, 11, 26);
    // worn darker tyre lines in each lane
    g.fillStyle = 'rgba(0,0,0,0.10)';
    for (const c of [1 / 6, 1 / 2, 5 / 6])
      for (const o of [-0.05, 0.05]) g.fillRect(w * (c + o) - 10, 0, 20, h);
    // a few patches and cracks
    const r = mulberry(5);
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`;
      g.fillRect(r() * w, r() * h, 30 + r() * 80, 20 + r() * 120);
    }
    g.strokeStyle = 'rgba(20,20,22,0.35)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      let x = r() * w,
        y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 30), (y += r() * 25));
      g.stroke();
    }
    // lines: solid edges, dashed lanes
    g.fillStyle = theme.night ? '#d8d6cf' : '#efeee8';
    g.fillRect(14, 0, 12, h);
    g.fillRect(w - 26, 0, 12, h);
    g.fillRect(w / 3 - 5, 0, 10, h * 0.45);
    g.fillRect((2 * w) / 3 - 5, 0, 10, h * 0.45);
  });
}

export const curbTex = () =>
  canvasTex(32, 128, (g, w, h) => {
    g.fillStyle = '#c8302c';
    g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#f0efea';
    g.fillRect(0, h / 2, w, h / 2);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    g.fillRect(0, 0, 3, h);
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

export const tunnelTex = () =>
  canvasTex(512, 256, (g, w, h) => {
    paintNoise(g, w, h, ['#9a9890', '#aeaca4', '#bdbbb3'], 48, 31, 14);
    g.strokeStyle = 'rgba(40,40,40,0.25)';
    g.lineWidth = 2;
    for (let x = 0; x < w; x += 64) g.strokeRect(x, 0, 64, h);
    // reflective safety stripe low on the walls (u runs across the arch)
    g.fillStyle = '#e8b23a';
    g.fillRect(w * 0.06, 0, w * 0.025, h);
    g.fillRect(w * 0.915, 0, w * 0.025, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 0, w * 0.05, h);
    g.fillRect(w * 0.95, 0, w * 0.05, h);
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

export const cloudTex = () =>
  canvasTex(
    256,
    128,
    (g) => {
      const r = mulberry(8);
      for (let i = 0; i < 26; i++) {
        const x = 40 + r() * 176,
          y = 50 + r() * 40,
          rad = 18 + r() * 34;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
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
