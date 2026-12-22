/* Palmora places: walk-in interiors for shops and homes, and the menus for buying clothes, haircuts,
   jewellery, food, vehicles and property. Interiors are built far from the city the first time you enter.
   Every room is merged into a handful of meshes (one per material, vertex coloured) so a furnished room
   costs about as much to draw as a single building. */
'use strict';

const ROOM_LIGHT = new THREE.PointLight(0xfff1dc, 0, 40, 1.4);
scene.add(ROOM_LIGHT);
const ROOMS = {};
let roomN = 0;
const ENTERABLE = {
  clothes: 1,
  barber: 1,
  mart: 1,
  gas: 1, // Palm Petrol's store: a corner mart inside
  diner: 1,
  pizza: 1,
  jewel: 1,
  guns: 1,
  cars: 1,
  boats: 1,
  planes: 1,
  home: 1,
};

/* ---------------- canvas textures for interiors (drawn once, the first time a room is built) ---------------- */
const PLC_r = seeded(90210);
const PLC_rr = (a, b) => a + PLC_r() * (b - a);
const PLC_rgb = (r, g, b, a) =>
  a === undefined ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
function PLC_blots(g, w, h, n, rad, light, a) {
  for (let i = 0; i < n; i++) {
    const x = PLC_r() * w,
      y = PLC_r() * h,
      r = rad * PLC_rr(0.5, 1.4),
      v = light ? 255 : 0;
    for (const dx of [-w, 0, w])
      for (const dy of [-h, 0, h]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, PLC_rgb(v, v, v, a));
        gr.addColorStop(1, PLC_rgb(v, v, v, 0));
        g.fillStyle = gr;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
  }
}
function PLC_grid(g, w, h, nx, ny, col, lw) {
  g.fillStyle = col;
  for (let i = 0; i <= nx; i++) g.fillRect((i * w) / nx - lw / 2, 0, lw, h);
  for (let j = 0; j <= ny; j++) g.fillRect(0, (j * h) / ny - lw / 2, w, lw);
}
const PLC_DRAW = {
  wood(g, w, h) {
    // oak planks: 8 rows; the texture spans 1.6 m on floors
    const rows = 8,
      ph = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -PLC_r() * w * 0.6;
      const end = x + w;
      while (x < end - 1) {
        const len = Math.min(end - x, w * PLC_rr(0.45, 0.95));
        const l = PLC_rr(0.84, 1.08);
        for (const sx of [0, w]) {
          const X = x + sx,
            Y = r * ph;
          g.fillStyle = PLC_rgb(200 * l, 156 * l, 110 * l);
          g.fillRect(X, Y, len, ph);
          for (let k = 0; k < 9; k++) {
            g.strokeStyle = PLC_rgb(92, 56, 26, PLC_rr(0.05, 0.16));
            g.lineWidth = PLC_rr(0.6, 1.8);
            const y0 = Y + PLC_rr(2, ph - 2),
              f = PLC_rr(0.01, 0.05),
              ph0 = PLC_r() * 6;
            g.beginPath();
            g.moveTo(X, y0);
            for (let s = 1; s <= 12; s++) g.lineTo(X + (len * s) / 12, y0 + Math.sin(s * f * 40 + ph0) * 1.4);
            g.stroke();
          }
          if (PLC_r() < 0.25) {
            g.fillStyle = PLC_rgb(90, 55, 25, 0.35);
            g.beginPath();
            g.ellipse(X + PLC_rr(10, len - 10), Y + ph / 2, PLC_rr(3, 7), PLC_rr(2, 3.5), 0, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = 'rgba(48,28,12,0.45)';
          g.fillRect(X, Y, 2, ph);
        }
        x += len;
      }
      g.fillStyle = 'rgba(48,28,12,0.5)';
      g.fillRect(0, r * ph, w, 2);
    }
    noise(g, w, h, 2500, 0.05);
  },
  grain(g, w, h) {
    // long, seamless grain for furniture (no plank joints)
    g.fillStyle = '#c99c6c';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 70; k++) {
      const y0 = PLC_r() * h,
        a = PLC_rr(0.04, 0.16),
        ph0 = PLC_r() * 6,
        f = PLC_rr(1, 3);
      g.strokeStyle = PLC_r() < 0.5 ? PLC_rgb(110, 70, 36, a) : PLC_rgb(235, 200, 160, a * 0.7);
      g.lineWidth = PLC_rr(0.6, 2.2);
      for (const dy of [-h, 0, h]) {
        g.beginPath();
        for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + dy + Math.sin((x / w) * Math.PI * 2 * f + ph0) * 3);
        g.stroke();
      }
    }
    noise(g, w, h, 1500, 0.04);
  },
  check(g, w, h) {
    const n = 4,
      s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const dark = (i + j) % 2,
          v = PLC_rr(-6, 6);
        g.fillStyle = dark ? PLC_rgb(30 + v, 30 + v, 33 + v) : PLC_rgb(240 + v, 238 + v, 230 + v);
        g.fillRect(i * s, j * s, s, s);
      }
    PLC_grid(g, w, h, n, n, 'rgba(120,118,112,0.9)', 2);
    noise(g, w, h, 2500, 0.07);
    noise(g, w, h, 1200, 0.06, true);
  },
  vinyl(g, w, h) {
    const n = 2,
      s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = 222 + PLC_rr(-7, 5);
        g.fillStyle = PLC_rgb(v, v - 1, v - 5);
        g.fillRect(i * s, j * s, s, s);
      }
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = PLC_r() < 0.6 ? 'rgba(90,92,96,0.35)' : 'rgba(150,140,120,0.3)';
      g.fillRect(PLC_r() * w, PLC_r() * h, PLC_rr(1, 2.5), PLC_rr(1, 2.5));
    }
    PLC_grid(g, w, h, n, n, 'rgba(160,158,150,0.9)', 2);
    noise(g, w, h, 1500, 0.04);
  },
  terra(g, w, h) {
    const n = 4,
      s = w / n;
    g.fillStyle = '#d8cab2';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const l = PLC_rr(0.86, 1.08);
        g.fillStyle = PLC_rgb(184 * l, 98 * l, 62 * l);
        g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        const gr = g.createRadialGradient(
          i * s + s / 2,
          j * s + s / 2,
          s * 0.1,
          i * s + s / 2,
          j * s + s / 2,
          s * 0.75,
        );
        gr.addColorStop(0, 'rgba(255,220,190,0.08)');
        gr.addColorStop(1, 'rgba(60,20,5,0.18)');
        g.fillStyle = gr;
        g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      }
    noise(g, w, h, 3000, 0.08);
  },
  marble(g, w, h) {
    g.fillStyle = '#f1efea';
    g.fillRect(0, 0, w, h);
    PLC_blots(g, w, h, 18, 70, false, 0.04);
    for (let i = 0; i < 16; i++) {
      let x = PLC_r() * w,
        y = PLC_r() * h,
        a = PLC_r() * Math.PI * 2;
      const lw = PLC_rr(0.5, 2.4),
        al = PLC_rr(0.12, 0.38);
      g.strokeStyle = PLC_rgb(108, 110, 118, al);
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 40; s++) {
        a += PLC_rr(-0.5, 0.5);
        x += Math.cos(a) * 9;
        y += Math.sin(a) * 9;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    PLC_grid(g, w, h, 2, 2, 'rgba(160,156,150,0.6)', 1.5);
  },
  carpet(g, w, h) {
    g.fillStyle = '#c8c8c8';
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 6000, 0.16);
    noise(g, w, h, 3000, 0.12, true);
  },
  bigtile(g, w, h) {
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const v = 222 + PLC_rr(-6, 4);
        g.fillStyle = PLC_rgb(v, v, v - 2);
        g.fillRect((i * w) / 2, (j * h) / 2, w / 2, h / 2);
      }
    PLC_blots(g, w, h, 10, 50, false, 0.03);
    PLC_grid(g, w, h, 2, 2, 'rgba(150,150,148,0.9)', 2);
    noise(g, w, h, 1200, 0.03);
  },
  concrete(g, w, h) {
    g.fillStyle = '#b6b6b3';
    g.fillRect(0, 0, w, h);
    PLC_blots(g, w, h, 26, 40, false, 0.07);
    PLC_blots(g, w, h, 16, 40, true, 0.06);
    noise(g, w, h, 6000, 0.09);
    noise(g, w, h, 2000, 0.06, true);
  },
  plaster(g, w, h) {
    g.fillStyle = '#ececec';
    g.fillRect(0, 0, w, h);
    PLC_blots(g, w, h, 20, 50, false, 0.035);
    PLC_blots(g, w, h, 12, 40, true, 0.04);
    noise(g, w, h, 4000, 0.035);
  },
  brick(g, w, h) {
    const rows = 8,
      cols = 4,
      bh = h / rows,
      bw = w / cols;
    g.fillStyle = '#cbbfae';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++)
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0),
          y = r * bh,
          l = PLC_rr(0.78, 1.1);
        g.fillStyle = PLC_rgb(168 * l, 78 * l, 56 * l);
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        g.fillStyle = 'rgba(40,10,0,0.18)';
        g.fillRect(x + 2, y + bh - 6, bw - 4, 4);
      }
    noise(g, w, h, 5000, 0.12);
    noise(g, w, h, 1500, 0.08, true);
  },
  subway(g, w, h) {
    const rows = 8,
      cols = 4,
      bh = h / rows,
      bw = w / cols;
    g.fillStyle = '#c9c9c4';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++)
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0),
          y = r * bh;
        const gr = g.createLinearGradient(0, y, 0, y + bh);
        gr.addColorStop(0, '#fdfdfb');
        gr.addColorStop(1, '#e4e4e0');
        g.fillStyle = gr;
        g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.fillRect(x + 3, y + 3, bw - 8, 2);
      }
  },
  panel(g, w, h) {
    g.fillStyle = '#e2e2e2';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = (i * w) / 4;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, 0, 2, h);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(x + 2, 0, 1, h);
    }
    noise(g, w, h, 1500, 0.04);
  },
  ceil(g, w, h) {
    g.fillStyle = '#ecebe8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = 'rgba(80,80,80,0.22)';
      g.fillRect(PLC_r() * w, PLC_r() * h, 1, 1);
    }
    PLC_grid(g, w, h, 2, 2, 'rgba(0,0,0,0.14)', 6);
    PLC_grid(g, w, h, 2, 2, '#f9f9f7', 4);
  },
  fabric(g, w, h) {
    g.fillStyle = '#d4d4d4';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = PLC_rgb(0, 0, 0, PLC_rr(0.02, 0.07));
      g.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = PLC_rgb(255, 255, 255, PLC_rr(0.02, 0.07));
      g.fillRect(x, 0, 1, h);
    }
    noise(g, w, h, 2000, 0.06);
  },
  corr(g, w, h) {
    for (let x = 0; x < w; x++) {
      const v = 180 + 50 * Math.sin((x / w) * Math.PI * 2 * 8);
      g.fillStyle = PLC_rgb(v, v, v + 3);
      g.fillRect(x, 0, 1, h);
    }
    noise(g, w, h, 1500, 0.05);
  },
  products(g, w, h) {
    // a 4 x 4 sheet of made-up packaging, picked per box with uv
    const cols = [
      '#d62f3f',
      '#2fa84f',
      '#ffd23f',
      '#2d6cdf',
      '#f28b1d',
      '#f4f1ea',
      '#7b3fbf',
      '#1fb5a8',
      '#b8322a',
      '#efe2c8',
      '#333a45',
      '#ff6fa8',
      '#8bc34a',
      '#8d5a3b',
      '#00a6c8',
      '#ffe45c',
    ];
    const s = w / 4;
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * s,
        y = Math.floor(i / 4) * s;
      g.fillStyle = cols[i];
      g.fillRect(x, y, s, s);
      g.fillStyle = i % 3 ? 'rgba(255,255,255,0.92)' : 'rgba(20,20,20,0.85)';
      g.fillRect(x, y + s * 0.38, s, s * 0.3);
      g.fillStyle = i % 3 ? 'rgba(30,30,30,0.7)' : 'rgba(255,255,255,0.8)';
      for (let k = 0; k < 3; k++)
        g.fillRect(x + s * 0.15, y + s * (0.43 + k * 0.08), s * PLC_rr(0.35, 0.7), 2);
      g.fillStyle = cols[(i + 5) % 16];
      g.beginPath();
      g.arc(x + s * 0.5, y + s * 0.2, s * 0.12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x, y + s * 0.86, s, s * 0.14);
    }
  },
  mirror(g, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#e2e9ee');
    gr.addColorStop(0.55, '#c3ced6');
    gr.addColorStop(1, '#9fadb8');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,110,100,0.18)';
    g.fillRect(0, h * 0.62, w, h * 0.38);
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(w * PLC_rr(0.1, 0.9), 0);
      g.rotate(0.45);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(0, -h, PLC_rr(6, 22), h * 3);
      g.restore();
    }
  },
  outside(g, w, h) {
    // what you see through shop glass: sky, the city across the street, palms, the sidewalk
    const gr = g.createLinearGradient(0, 0, 0, h * 0.62);
    gr.addColorStop(0, '#7fbbe8');
    gr.addColorStop(1, '#e4f2fa');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w;) {
      const bw = PLC_rr(28, 70),
        bh = PLC_rr(0.25, 0.55) * h;
      const v = PLC_rr(0.9, 1.05);
      g.fillStyle = PLC_rgb(196 * v, 212 * v, 226 * v);
      g.fillRect(x, h * 0.66 - bh, bw - 3, bh);
      g.fillStyle = 'rgba(120,150,175,0.35)';
      for (let yy = h * 0.66 - bh + 6; yy < h * 0.64; yy += 9)
        for (let xx = x + 4; xx < x + bw - 8; xx += 8) g.fillRect(xx, yy, 4, 5);
      x += bw;
    }
    g.fillStyle = '#cfc7b6';
    g.fillRect(0, h * 0.66, w, h * 0.34);
    g.fillStyle = '#7a7d82';
    g.fillRect(0, h * 0.72, w, h * 0.14);
    g.fillStyle = '#f2f2f2';
    for (let x = 10; x < w; x += 46) g.fillRect(x, h * 0.785, 22, 2);
    for (const px of [70, 250, 430]) {
      g.strokeStyle = '#6d5a43';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(px, h * 0.7);
      g.quadraticCurveTo(px + 8, h * 0.4, px + 2, h * 0.16);
      g.stroke();
      g.strokeStyle = '#4f8a5c';
      g.lineWidth = 4;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        g.beginPath();
        g.moveTo(px + 2, h * 0.16);
        g.quadraticCurveTo(
          px + 2 + Math.cos(a) * 24,
          h * 0.1,
          px + 2 + Math.cos(a) * 40,
          h * 0.16 + Math.abs(Math.sin(a)) * 26,
        );
        g.stroke();
      }
    }
    for (let i = 0; i < 2; i++) {
      g.save();
      g.translate(w * (0.25 + i * 0.45), 0);
      g.rotate(0.5);
      g.fillStyle = 'rgba(255,255,255,0.13)';
      g.fillRect(0, -h, 34 + i * 20, h * 3);
      g.restore();
    }
  },
  art(g, w, h) {
    // four made-up paintings in a 2 x 2 sheet
    const s = w / 2;
    const cell = (cx, cy, fn) => {
      g.save();
      g.translate(cx * s, cy * s);
      g.fillStyle = '#f3efe6';
      g.fillRect(0, 0, s, s);
      g.beginPath();
      g.rect(8, 8, s - 16, s - 16);
      g.clip();
      fn();
      g.restore();
    };
    cell(0, 0, () => {
      const gr = g.createLinearGradient(0, 8, 0, s * 0.6);
      gr.addColorStop(0, '#ff8a5b');
      gr.addColorStop(1, '#ffd27a');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#fff3c4';
      g.beginPath();
      g.arc(s / 2, s * 0.58, 22, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2f6f8f';
      g.fillRect(0, s * 0.6, s, s);
      g.fillStyle = 'rgba(255,230,170,0.6)';
      for (let k = 0; k < 6; k++) g.fillRect(s / 2 - 20 + k * 3, s * 0.64 + k * 7, 40 - k * 6, 2);
    });
    cell(1, 0, () => {
      g.fillStyle = '#efe6d2';
      g.fillRect(0, 0, s, s);
      const c = ['#e2574c', '#f2b134', '#2a6f97', '#1d3557', '#88b04b'];
      for (let k = 0; k < 7; k++) {
        g.fillStyle = c[k % c.length];
        if (k % 2) g.fillRect(PLC_rr(10, s - 60), PLC_rr(10, s - 60), PLC_rr(20, 60), PLC_rr(20, 60));
        else {
          g.beginPath();
          g.arc(PLC_rr(20, s - 20), PLC_rr(20, s - 20), PLC_rr(10, 30), 0, Math.PI * 2);
          g.fill();
        }
      }
    });
    cell(0, 1, () => {
      g.fillStyle = '#1f6f6b';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = '#9ee6a8';
      g.lineWidth = 3;
      for (let k = 0; k < 9; k++) {
        g.beginPath();
        g.moveTo(s * 0.5, s * 0.95);
        g.quadraticCurveTo(s * (0.2 + k * 0.08), s * 0.4, s * (0.05 + k * 0.11), s * 0.1);
        g.stroke();
      }
    });
    cell(1, 1, () => {
      g.fillStyle = '#f7f7f2';
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 7; k++) {
        g.strokeStyle = k % 2 ? '#3b82c4' : '#8fc9e8';
        g.lineWidth = 5;
        g.beginPath();
        for (let x = 0; x <= s; x += 4) g.lineTo(x, 20 + k * 15 + Math.sin(x / 14 + k) * 6);
        g.stroke();
      }
    });
  },
  screen(g, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#46a3e8');
    gr.addColorStop(0.55, '#bfe6ff');
    gr.addColorStop(0.56, '#1f86b8');
    gr.addColorStop(1, '#0d5c84');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff1b0';
    g.beginPath();
    g.arc(w * 0.75, h * 0.3, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2e3c0';
    g.fillRect(0, h * 0.82, w, h * 0.18);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(w * 0.3, h * 0.55);
    g.lineTo(w * 0.42, h * 0.55);
    g.lineTo(w * 0.36, h * 0.25);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(4, h - 12, w * 0.4, 6);
  },
  pole(g, w, h) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    const c = ['#d22f3a', '#ffffff', '#2d5bd2', '#ffffff'];
    for (let i = -4; i < 8; i++) {
      g.fillStyle = c[((i % 4) + 4) % 4];
      g.beginPath();
      g.moveTo(i * 16, h);
      g.lineTo(i * 16 + 16, h);
      g.lineTo(i * 16 + 16 + h, 0);
      g.lineTo(i * 16 + h, 0);
      g.fill();
    }
  },
  pizza(g, w, h) {
    g.fillStyle = '#c98a45';
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c0392b';
    g.beginPath();
    g.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 40; i++) {
      g.fillStyle = PLC_rgb(250, 215 + PLC_rr(-20, 20), 120, 0.85);
      g.beginPath();
      const a = PLC_r() * 6.28,
        r = PLC_r() * w * 0.36;
      g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, PLC_rr(5, 11), 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = '#9e2a22';
      g.beginPath();
      const a = PLC_r() * 6.28,
        r = PLC_r() * w * 0.32;
      g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 7, 0, Math.PI * 2);
      g.fill();
    }
  },
  gingham(g, w, h) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(200,40,40,0.55)';
    for (let i = 0; i < 4; i += 2) {
      g.fillRect((i * w) / 4, 0, w / 4, h);
      g.fillRect(0, (i * h) / 4, w, h / 4);
    }
  },
  aoLin(g, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.35, '#777');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  },
  blob(g, w, h) {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.5, '#999');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  },
  glow(g, w, h) {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.4, '#666');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  },
  scallop(g, w, h) {
    // the soft arch a downlight throws on the wall below it
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.save();
    g.scale(1, 2.4);
    const gr = g.createRadialGradient(w / 2, 4, 0, w / 2, 4, w / 2);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.5, '#555');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.restore();
    const fade = g.createLinearGradient(0, 0, 0, 10);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, w, 10);
  },
};
const PLC_TSIZE = {
  wood: [512, 512],
  marble: [512, 512],
  outside: [512, 256],
  carpet: [128, 128],
  panel: [128, 128],
  fabric: [128, 128],
  corr: [128, 128],
  mirror: [128, 256],
  screen: [128, 64],
  pole: [64, 64],
  pizza: [128, 128],
  gingham: [64, 64],
  aoLin: [4, 64],
  blob: [64, 64],
  glow: [64, 64],
  scallop: [64, 128],
};
const PLC_LINEAR = { aoLin: 1, blob: 1, glow: 1, scallop: 1 };
const PLC_TX = {};
function PLC_tx(name) {
  if (!PLC_TX[name]) {
    const sz = PLC_TSIZE[name] || [256, 256];
    PLC_TX[name] = canvasTex(sz[0], sz[1], PLC_DRAW[name], PLC_LINEAR[name] ? { srgb: false } : undefined);
    if (PLC_LINEAR[name]) PLC_TX[name].wrapS = PLC_TX[name].wrapT = THREE.ClampToEdgeWrapping;
  }
  return PLC_TX[name];
}
/* a sign, menu board or label drawn once per room */
function PLC_signTex(text, bg, fg, sub) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, 0, w, h * 0.45);
    g.fillStyle = fg;
    let fs = sub ? 54 : 66;
    g.font = `800 ${fs}px "Trebuchet MS", "Segoe UI", sans-serif`;
    while (g.measureText(text).width > w - 40 && fs > 20) {
      fs -= 2;
      g.font = `800 ${fs}px "Trebuchet MS", "Segoe UI", sans-serif`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, sub ? h * 0.4 : h / 2);
    if (sub) {
      g.font = '600 22px "Trebuchet MS", "Segoe UI", sans-serif';
      g.globalAlpha = 0.8;
      g.fillText(sub, w / 2, h * 0.8);
      g.globalAlpha = 1;
    }
  });
}
function PLC_menuTex(title, items, board) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = board || '#22282a';
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 3000, 0.08, true);
    g.fillStyle = '#ffd36b';
    g.font = '800 34px "Trebuchet MS", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.fillText(title, w / 2, 44);
    g.font = '600 25px "Trebuchet MS", "Segoe UI", sans-serif';
    items.forEach((it, i) => {
      const y = 92 + i * (150 / Math.max(3, items.length));
      g.fillStyle = '#f4f1e8';
      g.textAlign = 'left';
      g.fillText(it.name, 34, y);
      g.textAlign = 'right';
      g.fillStyle = '#9ff0b4';
      g.fillText('$' + it.price, w - 34, y);
    });
  });
}

/* ---------------- materials: one per surface kind, tinted per object with vertex colours ---------------- */
const PLC_MDEF = {
  paint: { r: 0.8 },
  satin: { r: 0.5 },
  gloss: { r: 0.25 },
  metal: { r: 0.35, m: 0.75 },
  chrome: { r: 0.14, m: 1 },
  gold: { r: 0.22, m: 1 },
  leather: { r: 0.42 },
  wood: { map: 'grain', r: 0.55 },
  fwood: { map: 'wood', r: 0.38 },
  fabric: { map: 'fabric', r: 0.95 },
  carpet: { map: 'carpet', r: 1 },
  plaster: { map: 'plaster', r: 0.93 },
  brick: { map: 'brick', r: 0.92 },
  subway: { map: 'subway', r: 0.22 },
  panel: { map: 'panel', r: 0.55 },
  ceil: { map: 'ceil', r: 0.95 },
  corr: { map: 'corr', r: 0.45, m: 0.5 },
  check: { map: 'check', r: 0.28 },
  vinyl: { map: 'vinyl', r: 0.32 },
  terra: { map: 'terra', r: 0.62 },
  marble: { map: 'marble', r: 0.14 },
  bigtile: { map: 'bigtile', r: 0.16 },
  concrete: { map: 'concrete', r: 0.5 },
  products: { map: 'products', r: 0.55 },
  art: { map: 'art', r: 0.75 },
  pizza: { map: 'pizza', r: 0.7 },
  gingham: { map: 'gingham', r: 0.85 },
  pole: { map: 'pole', r: 0.3 },
  mirror: { basic: true, map: 'mirror' },
  glass: { r: 0.05, m: 0.2, glass: true },
  emit: { basic: true, bright: true },
  win: { basic: true, map: 'outside' },
  screen: { basic: true, map: 'screen', bright: true },
  ao: { alpha: 'aoLin', op: 0.42 },
  blob: { alpha: 'blob', op: 0.5 },
  glow: { add: 'glow' },
  scallop: { add: 'scallop' },
};
const PLC_MAT = {};
function PLC_m(key) {
  let m = PLC_MAT[key];
  if (m) return m;
  const d = PLC_MDEF[key];
  if (d.alpha) {
    m = new THREE.MeshBasicMaterial({
      color: 0x000000,
      alphaMap: PLC_tx(d.alpha),
      transparent: true,
      opacity: d.op,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
  } else if (d.add) {
    m = new THREE.MeshBasicMaterial({
      map: PLC_tx(d.add),
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
  } else if (d.basic) {
    m = new THREE.MeshBasicMaterial({ vertexColors: true, map: d.map ? PLC_tx(d.map) : null });
    if (d.bright) m.toneMapped = false;
  } else {
    m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: d.map ? PLC_tx(d.map) : null,
      roughness: d.r === undefined ? 0.8 : d.r,
      // without a sky reflection (low quality) full metal reads black, so keep it part-diffuse there
      metalness: (d.m || 0) * (Q().env ? 1 : 0.45),
    });
    if (d.glass) {
      m.transparent = true;
      m.opacity = 0.2;
      m.depthWrite = false;
    }
  }
  PLC_MAT[key] = m;
  return m;
}

/* ---------------- the merge kit: shapes are baked into one buffer per material ---------------- */
const PLC_G = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0),
  cone: new THREE.CylinderGeometry(0.2, 0.5, 1, 16).translate(0, 0.5, 0),
  sph: new THREE.SphereGeometry(0.5, 14, 10),
  dome: new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  plane: new THREE.PlaneGeometry(1, 1),
  ring: new THREE.TorusGeometry(0.5, 0.12, 6, 18),
  hoop: new THREE.TorusGeometry(0.5, 0.035, 5, 28),
  oct: new THREE.OctahedronGeometry(0.5),
  led: new THREE.TorusGeometry(0.5, 0.004, 4, 72),
  can: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true).translate(0, 0.5, 0),
};
const PLC_NO = {};
const _plcM = new THREE.Matrix4(),
  _plcQ = new THREE.Quaternion(),
  _plcE = new THREE.Euler(0, 0, 0, 'YXZ'),
  _plcS = new V3(),
  _plcP = new V3(),
  _plcV = new V3(),
  _plcN3 = new THREE.Matrix3(),
  _plcC = new THREE.Color();
class PLC_Kit {
  constructor() {
    this.b = {};
  }
  bucket(mk) {
    // built straight into 4-byte typed arrays (W_Buf, world.js), like the city's buckets
    return (
      this.b[mk] ||
      (this.b[mk] = {
        p: new W_Buf(Float32Array),
        n: new W_Buf(Float32Array),
        u: new W_Buf(Float32Array),
        c: new W_Buf(Float32Array),
        i: new W_Buf(Uint32Array),
        v: 0,
      })
    );
  }
  // add a template shape: position (x,y,z), scale (sx,sy,sz); o: rx/ry/rz, c colour, tile (world uv size), uv rect
  add(geo, mk, x, y, z, sx, sy, sz, o) {
    o = o || PLC_NO;
    const B = this.bucket(mk);
    _plcE.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
    _plcQ.setFromEuler(_plcE);
    _plcM.compose(_plcP.set(x, y, z), _plcQ, _plcS.set(sx, sy, sz));
    _plcN3.getNormalMatrix(_plcM);
    _plcC.setHex(o.c === undefined ? 0xffffff : o.c);
    const P = geo.attributes.position,
      N = geo.attributes.normal,
      U = geo.attributes.uv,
      I = geo.index,
      t = o.tile,
      R = o.uv;
    for (let k = 0; k < P.count; k++) {
      _plcV.fromBufferAttribute(P, k).applyMatrix4(_plcM);
      const px = _plcV.x,
        py = _plcV.y,
        pz = _plcV.z;
      B.p.push(px, py, pz);
      _plcV.fromBufferAttribute(N, k).applyMatrix3(_plcN3).normalize();
      B.n.push(_plcV.x, _plcV.y, _plcV.z);
      let u, v;
      if (t) {
        const ax = Math.abs(_plcV.x),
          ay = Math.abs(_plcV.y),
          az = Math.abs(_plcV.z);
        if (ay >= ax && ay >= az) ((u = px), (v = -pz));
        else if (ax >= az) ((u = _plcV.x > 0 ? -pz : pz), (v = py));
        else ((u = _plcV.z > 0 ? px : -px), (v = py));
        u /= t;
        v /= t;
      } else {
        u = U.getX(k);
        v = U.getY(k);
        if (R) {
          u = R[0] + u * (R[2] - R[0]);
          v = R[1] + v * (R[3] - R[1]);
        }
      }
      B.u.push(u, v);
      B.c.push(_plcC.r, _plcC.g, _plcC.b);
    }
    if (I) for (let k = 0; k < I.count; k++) B.i.push(I.getX(k) + B.v);
    else for (let k = 0; k < P.count; k++) B.i.push(k + B.v);
    B.v += P.count;
  }
  // a box standing on y (w along x, d along z before rotation)
  box(mk, x, y, z, w, h, d, c, o) {
    this.add(PLC_G.box, mk, x, y, z, w, h, d, o ? Object.assign({ c }, o) : { c });
  }
  // a flat four-corner patch; n is the side it should face
  quad(mk, a, b, c2, d, o) {
    const B = this.bucket(mk);
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c2[0] - a[0],
      vy = c2[1] - a[1],
      vz = c2[2] - a[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    let flip = false;
    if (o.n && nx * o.n[0] + ny * o.n[1] + nz * o.n[2] < 0) {
      flip = true;
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _plcC.setHex(o.c === undefined ? 0xffffff : o.c);
    const pts = [a, b, c2, d],
      uvs = o.uv || [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    for (let k = 0; k < 4; k++) {
      const p = pts[k];
      B.p.push(p[0], p[1], p[2]);
      B.n.push(nx, ny, nz);
      if (o.tile) {
        const ax = Math.abs(nx),
          ay = Math.abs(ny),
          az = Math.abs(nz);
        let u, v;
        if (ay >= ax && ay >= az) ((u = p[0]), (v = -p[2]));
        else if (ax >= az) ((u = nx > 0 ? -p[2] : p[2]), (v = p[1]));
        else ((u = nz > 0 ? p[0] : -p[0]), (v = p[1]));
        B.u.push(u / o.tile, v / o.tile);
      } else B.u.push(uvs[k][0], uvs[k][1]);
      B.c.push(_plcC.r, _plcC.g, _plcC.b);
    }
    const s = B.v;
    if (flip) B.i.push(s, s + 2, s + 1, s, s + 3, s + 2);
    else B.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
    B.v += 4;
  }
  build(parent) {
    for (const key in this.b) {
      const B = this.b[key];
      if (!B.v) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(B.p.take(), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(B.n.take(), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(B.u.take(), 2));
      geo.setAttribute('color', new THREE.BufferAttribute(B.c.take(), 3));
      geo.setIndex(new THREE.BufferAttribute(B.i.take(B.v > 65535 ? Uint32Array : Uint16Array), 1));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, PLC_m(key));
      const d = PLC_MDEF[key];
      if (d.alpha) m.renderOrder = 1;
      if (d.add) m.renderOrder = 2;
      if (d.glass) m.renderOrder = 3;
      parent.add(m);
    }
    this.b = {};
  }
}

/* ---------------- room building helpers ---------------- */
// walls: b = back (+z), f = front (-z, the door), l = left (-x), r = right (+x). ry turns local +z into the room.
const PLC_WRY = { b: Math.PI, f: 0, l: Math.PI / 2, r: -Math.PI / 2 };
const PLC_WN = { b: [0, 0, -1], f: [0, 0, 1], l: [1, 0, 0], r: [-1, 0, 0] };
function PLC_room(p, W, D, H) {
  const ox = 5000 + roomN * 80,
    oz = 5000;
  roomN++;
  const g = new THREE.Group();
  g.position.set(ox, 0, oz);
  g.visible = false;
  const k = new PLC_Kit();
  const R = {
    g,
    k,
    ox,
    oz,
    W,
    D,
    H,
    hw: W / 2,
    hd: D / 2,
    exit: { x: ox, z: oz - D / 2 + 1.6 },
    counter: null,
    spots: [],
    npcs: [],
    light: { x: 0, z: 0, i: 1.6, dist: Math.max(W, D) * 1.5, decay: 1.2 },
  };
  return R;
}
// a point on a wall: a = position along the wall, out = distance into the room
function PLC_wp(R, side, a, out) {
  if (side === 'b') return [a, R.hd - out];
  if (side === 'f') return [a, -R.hd + out];
  if (side === 'l') return [-R.hw + out, a];
  return [R.hw - out, a];
}
// solid box in room coordinates (centre x,z; size w,d; top y1). cam = the camera bumps into it too
function PLC_solid(R, x, z, w, d, y1, cam) {
  addCol({
    x0: R.ox + x - w / 2,
    x1: R.ox + x + w / 2,
    z0: R.oz + z - d / 2,
    z1: R.oz + z + d / 2,
    y1,
    noCam: !cam,
  });
}
function PLC_solidW(R, side, a, len, depth, y1, out) {
  const [x, z] = PLC_wp(R, side, a, (out || 0) + depth / 2);
  if (side === 'b' || side === 'f') PLC_solid(R, x, z, len, depth, y1);
  else PLC_solid(R, x, z, depth, len, y1);
}
// a box against a wall: len along the wall, depth out of it
function PLC_wbox(R, mk, side, a, y, len, h, depth, c, out, o) {
  const [x, z] = PLC_wp(R, side, a, (out || 0) + depth / 2);
  R.k.box(mk, x, y, z, len, h, depth, c, Object.assign({ ry: PLC_WRY[side] }, o || PLC_NO));
}
// a flat picture on a wall (centre height yc)
function PLC_wpic(R, mk, side, a, yc, w, h, out, o) {
  const [x, z] = PLC_wp(R, side, a, out || 0.012);
  R.k.add(PLC_G.plane, mk, x, yc, z, w, h, 1, Object.assign({ ry: PLC_WRY[side] }, o || PLC_NO));
}
// framed picture / mirror / window
function PLC_framed(R, mk, side, a, yc, w, h, frameC, o) {
  PLC_wpic(R, mk, side, a, yc, w, h, 0.045, o);
  const t = 0.06;
  PLC_wbox(R, 'satin', side, a, yc + h / 2, w + t * 2, t, 0.06, frameC);
  PLC_wbox(R, 'satin', side, a, yc - h / 2 - t, w + t * 2, t, 0.06, frameC);
  const s = side === 'b' || side === 'l' ? -1 : 1;
  PLC_wbox(R, 'satin', side, a - s * (w / 2 + t / 2), yc - h / 2, t, h, 0.06, frameC);
  PLC_wbox(R, 'satin', side, a + s * (w / 2 + t / 2), yc - h / 2, t, h, 0.06, frameC);
}
function PLC_art(R, side, a, yc, w, h, cell, frameC) {
  const cx = cell % 2,
    cy = cell >> 1;
  // cell 0 is the top-left of the canvas (v is flipped)
  PLC_framed(R, 'art', side, a, yc, w, h, frameC === undefined ? 0x2b2622 : frameC, {
    uv: [cx * 0.5, 1 - (cy + 1) * 0.5, cx * 0.5 + 0.5, 1 - cy * 0.5],
  });
}
function PLC_window(R, side, a, y0, w, h, frameC, sill) {
  PLC_wpic(R, 'win', side, a, y0 + h / 2, w, h, 0.02);
  const fc = frameC === undefined ? 0xf2f2f0 : frameC;
  const t = 0.08;
  PLC_wbox(R, 'satin', side, a, y0 + h - 0.01, w + t * 2, t, 0.1, fc);
  PLC_wbox(R, 'satin', side, a, y0 - t + 0.01, w + t * 2, t, sill ? 0.22 : 0.1, fc);
  const s = side === 'b' || side === 'l' ? -1 : 1;
  PLC_wbox(R, 'satin', side, a - s * (w / 2 + t / 2), y0, t, h, 0.1, fc);
  PLC_wbox(R, 'satin', side, a + s * (w / 2 + t / 2), y0, t, h, 0.1, fc);
  const n = Math.max(1, Math.round(w / 1.6));
  for (let i = 1; i < n; i++) PLC_wbox(R, 'satin', side, a - w / 2 + (i * w) / n, y0, 0.05, h, 0.06, fc);
}
/* floor, walls, ceiling, skirting, soft corner shading and colliders */
function PLC_shell(R, s) {
  const { k, hw, hd, H } = R;
  k.quad(s.floor, [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], {
    n: [0, 1, 0],
    tile: s.ftile || 1.6,
    c: s.fc,
  });
  k.quad(s.ceil || 'plaster', [-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd], {
    n: [0, -1, 0],
    tile: s.ctile || 2.4,
    c: s.cc === undefined ? 0xf3f1ec : s.cc,
  });
  for (const side of ['b', 'f', 'l', 'r']) {
    const len = side === 'b' || side === 'f' ? R.W : R.D,
      a0 = -len / 2,
      a1 = len / 2,
      n = PLC_WN[side];
    const P = (a, out, y) => {
      const [x, z] = PLC_wp(R, side, a, out);
      return [x, y, z];
    };
    const wain = s.wain && !(s.wainSkip && s.wainSkip[side]) ? s.wain : null;
    const wy = wain ? wain.h : 0;
    const mk = (s.wallMk && s.wallMk[side]) || s.wall || 'plaster',
      wc = (s.wallC && s.wallC[side]) !== undefined ? s.wallC[side] : s.wc;
    const wt = (s.wallTile && s.wallTile[side]) || s.wtile || 2;
    k.quad(mk, P(a0, 0, wy), P(a1, 0, wy), P(a1, 0, H), P(a0, 0, H), { n, tile: wt, c: wc });
    if (wain) {
      k.quad(wain.mk, P(a0, 0, 0), P(a1, 0, 0), P(a1, 0, wy), P(a0, 0, wy), {
        n,
        tile: wain.tile || 1,
        c: wain.c,
      });
      PLC_wbox(R, wain.railMk || 'satin', side, 0, wy - 0.03, len, 0.07, 0.035, wain.rail || 0xf0ece4);
    }
    // skirting board and (optional) crown moulding
    PLC_wbox(R, 'satin', side, 0, 0, len, 0.11, 0.025, s.skirt === undefined ? 0xf4f2ee : s.skirt);
    if (s.crown !== undefined) PLC_wbox(R, 'satin', side, 0, H - 0.09, len, 0.09, 0.04, s.crown);
    // soft shading where surfaces meet: cheap stand-in for real bounce light
    const ao = {
      n: [0, 1, 0],
      uv: [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    };
    k.quad('ao', P(a0, 0, 0.004), P(a1, 0, 0.004), P(a1, 0.55, 0.004), P(a0, 0.55, 0.004), ao);
    k.quad('ao', P(a0, 0.004, 0), P(a1, 0.004, 0), P(a1, 0.004, 0.45), P(a0, 0.004, 0.45), {
      n,
      uv: ao.uv,
    });
    k.quad('ao', P(a0, 0.004, H), P(a1, 0.004, H), P(a1, 0.004, H - 0.55), P(a0, 0.004, H - 0.55), {
      n,
      uv: ao.uv,
    });
    k.quad('ao', P(a0, 0, H - 0.004), P(a1, 0, H - 0.004), P(a1, 0.5, H - 0.004), P(a0, 0.5, H - 0.004), {
      n: [0, -1, 0],
      uv: ao.uv,
    });
    for (const e of [a0, a1]) {
      const sg = e === a0 ? 1 : -1;
      k.quad('ao', P(e, 0.004, 0), P(e, 0.004, H), P(e + sg * 0.4, 0.004, H), P(e + sg * 0.4, 0.004, 0), {
        n,
        uv: [
          [0, 1],
          [0, 1],
          [0, 0],
          [0, 0],
        ],
      });
    }
    // walls you cannot walk (or film) through
    const [cx, cz] = PLC_wp(R, side, 0, -0.15);
    const horiz = side === 'b' || side === 'f';
    addCol({
      x0: R.ox + cx - (horiz ? hw + 0.3 : 0.15),
      x1: R.ox + cx + (horiz ? hw + 0.3 : 0.15),
      z0: R.oz + cz - (horiz ? 0.15 : hd + 0.3),
      z1: R.oz + cz + (horiz ? 0.15 : hd + 0.3),
      y0: -1,
      y1: H + 0.5,
    });
  }
  addCol({ x0: R.ox - hw, x1: R.ox + hw, z0: R.oz - hd, z1: R.oz + hd, y0: H, y1: H + 0.4, noTop: true });
}
/* the way out: a framed door (glass doors for shops, a wooden one at home), a mat and an exit sign */
function PLC_door(R, shop) {
  const { k, hd } = R;
  const z = -hd;
  if (shop) {
    for (const s of [-1, 1]) {
      k.add(PLC_G.plane, 'win', s * 0.45, 1.3, z + 0.03, 0.82, 2.5, 1, { uv: [0.3, 0, 0.7, 0.8] });
      k.box('metal', s * 0.45, 0.02, z + 0.06, 0.9, 0.12, 0.06, 0x3b4148);
      k.box('metal', s * 0.45, 2.5, z + 0.06, 0.9, 0.1, 0.06, 0x3b4148);
      k.box('metal', s * 0.87, 0.02, z + 0.06, 0.06, 2.55, 0.06, 0x3b4148);
      k.box('chrome', s * 0.15, 0.9, z + 0.14, 0.04, 0.5, 0.04, 0xd8dde2);
    }
    k.box('metal', 0, 0, z + 0.06, 0.04, 2.6, 0.06, 0x3b4148);
    k.box('metal', 0, 2.6, z + 0.05, 2.0, 0.16, 0.1, 0x2d3238);
    // exit sign
    k.box('paint', 0, 2.95, z + 0.06, 0.5, 0.2, 0.08, 0xeeeeee);
    k.add(PLC_G.plane, 'emit', 0, 3.05, z + 0.105, 0.44, 0.14, 1, { c: 0x2fd16b });
  } else {
    k.box('wood', 0, 0, z + 0.03, 1.0, 2.2, 0.06, 0x8a5a36, { tile: 1 });
    for (const y of [0.25, 1.25]) k.box('wood', 0, y, z + 0.06, 0.8, 0.8, 0.02, 0x7a4c2c, { tile: 1 });
    k.add(PLC_G.sph, 'chrome', 0.38, 1.05, z + 0.1, 0.07, 0.07, 0.07, { c: 0xd9c38a });
    k.box('satin', -0.56, 0, z + 0.04, 0.1, 2.3, 0.08, 0xf2f0ea);
    k.box('satin', 0.56, 0, z + 0.04, 0.1, 2.3, 0.08, 0xf2f0ea);
    k.box('satin', 0, 2.2, z + 0.04, 1.22, 0.1, 0.08, 0xf2f0ea);
  }
  k.box('carpet', 0, 0, z + 0.75, 1.6, 0.015, 0.9, 0x3d3a36, { tile: 1 });
}
// the soft pool of light a lamp throws on the floor (the additive 'glow'), over x0..x1, z0..z1
function PLC_pool(k, x0, z0, x1, z1, c) {
  k.quad('glow', [x0, 0.006, z0], [x1, 0.006, z0], [x1, 0.006, z1], [x0, 0.006, z1], { n: [0, 1, 0], c });
}
function PLC_downlight(R, x, z, pool) {
  const { k, H } = R;
  k.add(PLC_G.cyl, 'paint', x, H - 0.015, z, 0.3, 0.015, 0.3, { c: 0xf4f4f2 });
  k.add(PLC_G.cyl, 'emit', x, H - 0.022, z, 0.2, 0.01, 0.2, { c: 0xfff3dc });
  if (pool !== false) PLC_pool(k, x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0x16120c);
}
// downlights along a wall throw soft arches of light down it
function PLC_wallWash(R, side, a0, a1, step, warm) {
  const len = a1 - a0,
    n = Math.max(1, Math.round(len / step));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5) * len) / n;
    const [x, z] = PLC_wp(R, side, a, 0.45);
    PLC_downlight(R, x, z, false);
    PLC_wpic(R, 'scallop', side, a, R.H - 1.25, 1.5, 2.5, 0.008, { c: warm || 0x2a2116 });
  }
}
function PLC_pendant(R, x, z, y, shadeC, bulbC) {
  const { k, H } = R;
  k.add(PLC_G.cyl8, 'paint', x, y + 0.25, z, 0.015, H - y - 0.25, 0.015, { c: 0x222222 });
  k.add(PLC_G.cone, 'satin', x, y, z, 0.5, 0.28, 0.5, { c: shadeC === undefined ? 0x1f2326 : shadeC });
  k.add(PLC_G.sph, 'emit', x, y + 0.02, z, 0.13, 0.13, 0.13, { c: bulbC || 0xffe2b0 });
  PLC_pool(k, x - 1.4, z - 1.4, x + 1.4, z + 1.4, 0x1c140a);
}
/* a ceiling fan, as nearly every home in a warm city has over its living room: a canopy at the ceiling, a
   downrod, the motor, five blades (a 52-inch fan, about 1.4 m across) on brackets, and a frosted light bowl
   underneath. It has its own little mesh so it can turn slowly while you are in (PLC_tick) */
function PLC_fan(R, x, z, luxe) {
  const g = new THREE.Group(),
    k = new PLC_Kit(),
    body = luxe ? 0xc9ced3 : 0xf4f2ee,
    blade = luxe ? 0x3a2a1e : 0xa8784f;
  k.add(PLC_G.cyl, 'satin', 0, 0.47, 0, 0.16, 0.08, 0.16, { c: body }); // canopy, at the ceiling
  k.add(PLC_G.cyl8, 'satin', 0, 0.15, 0, 0.032, 0.33, 0.032, { c: body }); // downrod
  k.add(PLC_G.cyl, 'satin', 0, 0, 0, 0.34, 0.16, 0.34, { c: body }); // motor
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2,
      c = Math.cos(a),
      sn = Math.sin(a);
    k.box('metal', c * 0.235, 0.03, sn * 0.235, 0.14, 0.014, 0.035, body, { ry: -a });
    k.box('wood', c * 0.46, 0.044, sn * 0.46, 0.46, 0.01, 0.13, blade, { ry: -a, tile: 1 });
  }
  k.add(PLC_G.sph, 'satin', 0, -0.04, 0, 0.22, 0.14, 0.22, { c: 0xf4f1ea }); // the light's frosted bowl
  k.build(g);
  g.position.set(x, R.H - 0.55, z);
  R.g.add(g);
  R.fan = g;
  PLC_pool(R.k, x - 1.4, z - 1.4, x + 1.4, z + 1.4, 0x1c140a); // the light it throws on the floor below
}
/* the indoor unit of a split air conditioner high on a wall: a white casing with a lighter front panel, the
   dark slot of the louvre along the bottom with its blade, and a small green power light */
function PLC_aircon(R, side, a) {
  const y = R.H - 0.62;
  PLC_wbox(R, 'satin', side, a, y, 0.92, 0.3, 0.2, 0xeeeeea);
  PLC_wbox(R, 'satin', side, a, y + 0.075, 0.9, 0.215, 0.012, 0xf7f7f4, 0.2); // front panel
  PLC_wbox(R, 'gloss', side, a, y + 0.012, 0.84, 0.05, 0.012, 0x2e3236, 0.192); // louvre slot
  PLC_wbox(R, 'satin', side, a, y + 0.03, 0.82, 0.018, 0.03, 0xe4e4df, 0.2); // louvre blade
  const [x, z] = PLC_wp(R, side, a + 0.36, 0.213);
  R.k.add(PLC_G.sph, 'emit', x, y + 0.11, z, 0.014, 0.014, 0.014, { c: 0x48e06a });
}
/* a duplex power outlet (or, with sw, a light switch) on a wall, as fitted in every real room: the 7 x 11.5
   cm plate, and on it either the two outlets with their dark slots and earth hole or the rocker */
function PLC_outlet(R, side, a, y, sw) {
  PLC_wbox(R, 'satin', side, a, y, 0.07, 0.115, 0.008, 0xf3f2ee);
  if (sw) {
    PLC_wbox(R, 'satin', side, a, y + 0.035, 0.026, 0.045, 0.01, 0xe9e7e1, 0.008);
    return;
  }
  for (const oy of [0.012, 0.062]) {
    PLC_wbox(R, 'satin', side, a, y + oy, 0.042, 0.042, 0.006, 0xeceae4, 0.008); // the outlet's face
    for (const s of [-1, 1])
      PLC_wbox(R, 'paint', side, a + s * 0.008, y + oy + 0.02, 0.003, 0.012, 0.002, 0x2a2a2a, 0.014);
    PLC_wbox(R, 'paint', side, a, y + oy + 0.006, 0.006, 0.008, 0.002, 0x2a2a2a, 0.014);
  }
}
function PLC_blob(R, x, z, w, d, op) {
  const c = Math.round(255 * (op === undefined ? 1 : op));
  R.k.quad(
    'blob',
    [x - w / 2, 0.005, z - d / 2],
    [x + w / 2, 0.005, z - d / 2],
    [x + w / 2, 0.005, z + d / 2],
    [x - w / 2, 0.005, z + d / 2],
    {
      n: [0, 1, 0],
      c: (c << 16) | (c << 8) | c,
    },
  );
}
function PLC_plant(R, x, z, s, tall) {
  const k = R.k;
  s = s || 1;
  const potH = 0.42 * s;
  k.add(PLC_G.cyl, 'satin', x, 0, z, 0.42 * s, potH, 0.42 * s, { c: tall ? 0xe9e5dc : 0xb8673f });
  k.add(PLC_G.cyl, 'paint', x, potH - 0.03, z, 0.38 * s, 0.03, 0.38 * s, { c: 0x3a2a1c });
  const top = tall ? potH + 0.9 * s : potH;
  if (tall) k.add(PLC_G.cyl8, 'paint', x, potH, z, 0.05, 0.95 * s, 0.05, { c: 0x6b4f35 });
  const n = tall ? 14 : 10;
  for (let i = 0; i < n; i++) {
    const ry = i * 2.39996 + PLC_r(),
      tilt = -(tall ? PLC_rr(0.1, 1.0) : PLC_rr(0.5, 1.1)),
      len = PLC_rr(0.35, 0.55) * s,
      y0 = top + (tall ? PLC_rr(-0.45, 0.15) * s : 0.02);
    const dx = Math.sin(ry) * Math.cos(-tilt),
      dz = Math.cos(ry) * Math.cos(-tilt),
      dy = Math.sin(-tilt);
    const g = 0.75 + PLC_r() * 0.35;
    k.add(
      PLC_G.sph,
      'gloss',
      x + (dx * len) / 2,
      y0 + (dy * len) / 2,
      z + (dz * len) / 2,
      0.16 * s,
      0.03,
      len,
      {
        ry,
        rx: tilt,
        c: new THREE.Color(0.18 * g, 0.42 * g, 0.2 * g).getHex(),
      },
    );
  }
  PLC_blob(R, x, z, 0.8 * s, 0.8 * s, 0.8);
  PLC_solid(R, x, z, 0.45 * s, 0.45 * s, tall ? 1.6 : 0.8);
}
// a clerk or customer: a full person from people.js, posed once
function PLC_person(R, x, z, h, mode, y) {
  const P = makePerson(randomLook());
  P.root.position.set(x, y || 0, z);
  P.root.rotation.y = h;
  for (let i = 0; i < 4; i++) animPerson(P, 0.5, mode || 'idle', 0);
  R.g.add(P.root);
  P.home = { x, z, h };
  return P;
}
function PLC_clerk(R, x, z, h) {
  R.clerk = PLC_person(R, x, z, h);
  R.clerkH = h;
  addCol({ cx: R.ox + x, cz: R.oz + z, r: 0.3, y1: 1.8, noCam: true });
  PLC_blob(R, x, z, 0.9, 0.9, 0.7);
}
function PLC_sign(R, side, a, yc, w, text, bg, fg, sub) {
  const tex = PLC_signTex(text, bg, fg, sub);
  const m = new THREE.Mesh(
    PLC_G.plane,
    new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    }),
  );
  const [x, z] = PLC_wp(R, side, a, 0.06);
  m.position.set(x, yc, z);
  m.rotation.y = PLC_WRY[side];
  m.scale.set(w, w / 4, 1);
  R.g.add(m);
  PLC_wbox(R, 'satin', side, a, yc - w / 8 - 0.04, w + 0.12, w / 4 + 0.08, 0.05, 0x1d1f22);
}
function PLC_menu(R, side, a, yc, w, title, items, board) {
  const tex = PLC_menuTex(title, items, board);
  const m = new THREE.Mesh(
    PLC_G.plane,
    new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.25,
      roughness: 0.8,
    }),
  );
  const [x, z] = PLC_wp(R, side, a, 0.06);
  m.position.set(x, yc, z);
  m.rotation.y = PLC_WRY[side];
  m.scale.set(w, w / 2, 1);
  R.g.add(m);
  PLC_wbox(R, 'wood', side, a, yc - w / 4 - 0.06, w + 0.12, w / 2 + 0.12, 0.05, 0x5a3a22, 0, { tile: 1 });
}
// a shop counter: body, overhanging top and a till
function PLC_counter(R, x, z, w, d, ry, bodyMk, bodyC, topMk, topC, till) {
  const k = R.k;
  const along = Math.abs(Math.sin(ry)) > 0.5;
  k.box(bodyMk, x, 0, z, w, 1.0, d, bodyC, { ry, tile: 1 });
  k.box(topMk, x, 1.0, z, w + 0.08, 0.05, d + 0.1, topC, { ry, tile: 1.2 });
  k.box('paint', x, 0, z, w - 0.06, 0.08, d - 0.06, 0x1d1d1d, { ry });
  if (till) {
    // till faces the customer side (local +z)
    const fx = Math.sin(ry),
      fz = Math.cos(ry),
      off = till === true ? 0 : till,
      tx = x - fx * 0.12 + Math.cos(ry) * off,
      tz = z - fz * 0.12 - Math.sin(ry) * off;
    k.box('gloss', tx, 1.05, tz, 0.42, 0.09, 0.36, 0x2a2d31, { ry });
    k.box('gloss', tx - fx * 0.1, 1.14, tz - fz * 0.1, 0.36, 0.26, 0.05, 0x2a2d31, { ry });
    k.add(PLC_G.plane, 'screen', tx - fx * 0.074, 1.27, tz - fz * 0.074, 0.31, 0.2, 1, { ry, c: 0x9fc9ff });
    k.box('gloss', tx + Math.cos(ry) * 0.42, 1.05, tz - Math.sin(ry) * 0.42, 0.09, 0.03, 0.15, 0x1f2124, {
      ry,
    });
  }
  PLC_blob(R, x, z, (along ? d : w) + 0.6, (along ? w : d) + 0.6, 0.8);
  PLC_solid(R, x, z, along ? d + 0.1 : w + 0.1, along ? w + 0.1 : d + 0.1, 1.05);
}
function PLC_chair(R, x, z, ry, seatC, frameC, mk) {
  const k = R.k,
    c = Math.cos(ry),
    s = Math.sin(ry);
  const L = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
  for (const [dx, dz] of [
    [-0.19, -0.19],
    [0.19, -0.19],
    [-0.19, 0.19],
    [0.19, 0.19],
  ]) {
    const [px, pz] = L(dx, dz);
    k.add(PLC_G.cyl8, mk || 'wood', px, 0, pz, 0.04, 0.45, 0.04, { c: frameC });
  }
  k.box(mk === 'chrome' ? 'leather' : 'wood', x, 0.45, z, 0.46, 0.05, 0.46, seatC, { ry, tile: 1 });
  const [bx, bz] = L(0, -0.21);
  k.box(mk === 'chrome' ? 'leather' : 'wood', bx, 0.5, bz, 0.44, 0.45, 0.04, seatC, {
    ry,
    tile: 1,
    rx: -0.08,
  });
  PLC_blob(R, x, z, 0.8, 0.8, 0.6);
  PLC_solid(R, x, z, 0.5, 0.5, 0.5);
}
function PLC_bottle(R, x, y, z, c, s) {
  const k = R.k;
  s = s || 1;
  k.add(PLC_G.cyl8, 'gloss', x, y, z, 0.07 * s, 0.2 * s, 0.07 * s, { c });
  k.add(PLC_G.cyl8, 'gloss', x, y + 0.2 * s, z, 0.03 * s, 0.07 * s, 0.03 * s, { c });
  k.add(PLC_G.cyl8, 'paint', x, y + 0.27 * s, z, 0.032 * s, 0.02 * s, 0.032 * s, { c: 0xeeeeee });
}
// a row of boxed goods along x (or z when alongZ), sitting on height y
function PLC_goods(R, a0, a1, fixed, y, depth, alongZ, hmax) {
  const k = R.k;
  let a = a0 + 0.02;
  while (a < a1 - 0.08) {
    const cell = Math.floor(PLC_r() * 16),
      w = PLC_rr(0.09, 0.2),
      h = Math.min(hmax || 0.34, PLC_rr(0.13, 0.32)),
      d = Math.min(depth, PLC_rr(0.16, 0.3)),
      reps = 1 + Math.floor(PLC_r() * 3);
    const uv = [
      (cell % 4) / 4,
      1 - (Math.floor(cell / 4) + 1) / 4,
      (cell % 4) / 4 + 0.25,
      1 - Math.floor(cell / 4) / 4,
    ];
    for (let r = 0; r < reps && a + w < a1; r++) {
      const ca = a + w / 2;
      if (alongZ) k.box('products', fixed, y, ca, d, h, w, 0xffffff, { uv, ry: Math.PI / 2 });
      else k.box('products', ca, y, fixed, w, h, d, 0xffffff, { uv });
      a += w + 0.012;
    }
    a += 0.02;
  }
}
// one garment on a hanger, hanging flat across the rail direction
function PLC_garment(R, x, yTop, z, ry, c, len, wide) {
  const k = R.k;
  const w = wide || 0.48;
  k.box('chrome', x, yTop - 0.03, z, 0.02, 0.04, 0.02, 0xcfd4d8, { ry });
  k.box('metal', x, yTop - 0.09, z, w * 0.85, 0.02, 0.02, 0x2a2a2a, { ry: ry + Math.PI / 2 });
  k.box('fabric', x, yTop - 0.09 - len, z, w, len, 0.045, c, { ry: ry + Math.PI / 2, tile: 0.5 });
}
function PLC_tint(c, f) {
  _plcC.setHex(c).multiplyScalar(f);
  return _plcC.getHex();
}
function PLC_mannequin(R, x, z, ry, topC, botC) {
  const k = R.k,
    c = Math.cos(ry),
    s = Math.sin(ry),
    W = 0xece8e2;
  const L = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
  k.add(PLC_G.cyl, 'wood', x, 0, z, 0.9, 0.08, 0.9, { c: 0xf2efe8, tile: 1 });
  for (const sd of [-1, 1]) {
    const [lx, lz] = L(sd * 0.09, 0);
    k.add(PLC_G.cyl8, 'fabric', lx, 0.1, lz, 0.13, 0.78, 0.13, { c: botC, tile: 0.5 });
    k.add(PLC_G.box, 'gloss', lx, 0.08, lz, 0.1, 0.05, 0.22, { c: 0x2a2a2a, ry });
    const [ax, az] = L(sd * 0.25, 0);
    k.add(PLC_G.cyl8, 'gloss', ax, 0.88, az, 0.085, 0.58, 0.085, { c: W, ry, rz: sd * 0.12 });
  }
  k.add(PLC_G.cyl8, 'fabric', x, 0.82, z, 0.36, 0.22, 0.22, { c: botC, ry, tile: 0.5 });
  k.add(PLC_G.cyl, 'fabric', x, 1.02, z, 0.42, 0.44, 0.24, { c: topC, ry, tile: 0.5 });
  k.add(PLC_G.sph, 'fabric', x, 1.46, z, 0.5, 0.16, 0.26, { c: topC, ry, tile: 0.5 });
  k.add(PLC_G.cyl8, 'gloss', x, 1.5, z, 0.09, 0.12, 0.09, { c: W });
  k.add(PLC_G.sph, 'gloss', x, 1.74, z, 0.21, 0.27, 0.22, { c: W, ry });
  PLC_blob(R, x, z, 1.1, 1.1, 0.7);
  PLC_solid(R, x, z, 0.7, 0.7, 1.8);
}

/* ---------------- furniture used in several rooms ---------------- */
function PLC_L(x, z, ry) {
  const c = Math.cos(ry),
    s = Math.sin(ry);
  return (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
}
function PLC_sofa(R, x, z, ry, len, c, legC) {
  const k = R.k,
    L = PLC_L(x, z, ry);
  const o = (extra) => Object.assign({ ry, c, tile: 0.6 }, extra || PLC_NO);
  k.box('fabric', x, 0.1, z, len, 0.3, 0.9, c, o());
  const n = len > 2.2 ? 3 : 2,
    cw = (len - 0.36) / n;
  for (let i = 0; i < n; i++) {
    const [cx, cz] = L(-len / 2 + 0.18 + cw * (i + 0.5), 0.08);
    k.box('fabric', cx, 0.4, cz, cw - 0.03, 0.14, 0.7, PLC_tint(c, 1.06), o());
    const [bx, bz] = L(-len / 2 + 0.18 + cw * (i + 0.5), -0.3);
    k.box('fabric', bx, 0.44, bz, cw - 0.03, 0.42, 0.2, PLC_tint(c, 1.04), o({ rx: -0.16 }));
  }
  const [kx, kz] = L(0, -0.38);
  k.box('fabric', kx, 0.1, kz, len, 0.72, 0.16, c, o());
  for (const sd of [-1, 1]) {
    const [ax, az] = L(sd * (len / 2 - 0.09), 0);
    k.box('fabric', ax, 0.1, az, 0.18, 0.5, 0.9, c, o());
    const [px, pz] = L(sd * (len / 2 - 0.42), -0.12);
    k.box(
      'fabric',
      px,
      0.5,
      pz,
      0.42,
      0.36,
      0.13,
      sd > 0 ? 0xe8c872 : 0xf1ece2,
      o({ rx: -0.3, ry: ry + sd * 0.2 }),
    );
    for (const fz of [-0.38, 0.38]) {
      const [lx, lz] = L(sd * (len / 2 - 0.08), fz);
      k.add(PLC_G.cyl8, 'wood', lx, 0, lz, 0.05, 0.1, 0.05, { c: legC || 0x2b2118 });
    }
  }
  const along = Math.abs(Math.sin(ry)) > 0.5;
  PLC_blob(R, x, z, (along ? 0.9 : len) + 0.6, (along ? len : 0.9) + 0.6, 0.9);
  PLC_solid(R, x, z, along ? 0.95 : len + 0.05, along ? len + 0.05 : 0.95, 0.75);
}
function PLC_armchair(R, x, z, ry, c) {
  const k = R.k,
    L = PLC_L(x, z, ry);
  k.box('fabric', x, 0.12, z, 0.82, 0.32, 0.8, c, { ry, tile: 0.6 });
  const [bx, bz] = L(0, -0.32);
  k.box('fabric', bx, 0.12, bz, 0.82, 0.74, 0.16, c, { ry, tile: 0.6, rx: -0.08 });
  for (const sd of [-1, 1]) {
    const [ax, az] = L(sd * 0.36, 0);
    k.box('fabric', ax, 0.12, az, 0.12, 0.5, 0.8, c, { ry, tile: 0.6 });
    for (const fz of [-0.32, 0.32]) {
      const [lx, lz] = L(sd * 0.34, fz);
      k.add(PLC_G.cyl8, 'gold', lx, 0, lz, 0.04, 0.12, 0.04, { c: 0xc9a24a });
    }
  }
  PLC_blob(R, x, z, 1.2, 1.2, 0.8);
  PLC_solid(R, x, z, 0.85, 0.85, 0.75);
}
// a simple table with four legs (top centred at x,z; w along x, d along z)
function PLC_table(R, mk, x, z, w, d, h, c, legC, legMk) {
  const k = R.k;
  k.box(mk, x, h - 0.04, z, w, 0.04, d, c, { tile: 1 });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      k.box(
        legMk || mk,
        x + sx * (w / 2 - 0.06),
        0,
        z + sz * (d / 2 - 0.06),
        0.05,
        h - 0.04,
        0.05,
        legC === undefined ? c : legC,
        { tile: 1 },
      );
  PLC_blob(R, x, z, w + 0.5, d + 0.5, 0.7);
  PLC_solid(R, x, z, w, d, h);
}
// a straight chrome or wooden rail from a to b (axis-aligned)
function PLC_rod(R, mk, x0, y0, z0, x1, y1, z1, r, c) {
  const k = R.k;
  if (Math.abs(x1 - x0) > 1e-3)
    k.add(PLC_G.cyl8, mk, Math.min(x0, x1), y0, z0, r * 2, Math.abs(x1 - x0), r * 2, { rz: -Math.PI / 2, c });
  else if (Math.abs(z1 - z0) > 1e-3)
    k.add(PLC_G.cyl8, mk, x0, y0, Math.min(z0, z1), r * 2, Math.abs(z1 - z0), r * 2, { rx: Math.PI / 2, c });
  else k.add(PLC_G.cyl8, mk, x0, Math.min(y0, y1), z0, r * 2, Math.abs(y1 - y0), r * 2, { c });
}
// a run of hanging clothes on a wall rail, in colour blocks like a real shop
function PLC_wallRail(R, side, a0, a1, y, len, wide) {
  const [x0, z0] = PLC_wp(R, side, a0, 0.32),
    [x1, z1] = PLC_wp(R, side, a1, 0.32);
  PLC_rod(R, 'chrome', x0, y, z0, x1, y, z1, 0.018, 0xd8dde2);
  for (const a of [a0, a1]) PLC_wbox(R, 'chrome', side, a, y - 0.02, 0.03, 0.04, 0.32, 0xd8dde2);
  const along = side === 'l' || side === 'r';
  let col = pick(CLOTH_COLS),
    run = 0;
  for (let a = a0 + 0.08; a < a1 - 0.05; a += 0.085) {
    if (run-- <= 0) {
      col = pick(CLOTH_COLS);
      run = 3 + Math.floor(PLC_r() * 5);
    }
    const [x, z] = PLC_wp(R, side, a, 0.32);
    PLC_garment(
      R,
      x,
      y,
      z,
      along ? Math.PI / 2 : 0,
      PLC_tint(col, PLC_rr(0.92, 1.05)),
      len * PLC_rr(0.92, 1.04),
      wide,
    );
  }
}
function PLC_folded(R, x, y, z, c, n) {
  for (let i = 0; i < n; i++)
    R.k.box(
      'fabric',
      x + PLC_rr(-0.015, 0.015),
      y + i * 0.055,
      z + PLC_rr(-0.015, 0.015),
      0.34,
      0.05,
      0.3,
      PLC_tint(c, PLC_rr(0.95, 1.04)),
      {
        ry: PLC_rr(-0.05, 0.05),
        tile: 0.5,
      },
    );
}
function PLC_shoe(R, x, y, z, ry, c) {
  const k = R.k,
    L = PLC_L(x, z, ry);
  for (const sd of [-0.06, 0.06]) {
    const [sx, sz] = L(sd, 0);
    k.box('leather', sx, y, sz, 0.09, 0.07, 0.26, c, { ry });
    const [hx, hz] = L(sd, -0.07);
    k.box('leather', hx, y + 0.07, hz, 0.085, 0.05, 0.1, c, { ry });
    k.box('paint', sx, y, sz, 0.095, 0.015, 0.27, 0xf2f2f0, { ry });
  }
}
// glass display case with jewellery: along x (alongZ = false) or z
function PLC_case(R, x, z, len, alongZ, n0) {
  const k = R.k,
    ry = alongZ ? Math.PI / 2 : 0,
    L = PLC_L(x, z, ry),
    dep = 0.62;
  k.box('wood', x, 0, z, len, 0.86, dep, 0x2a1f1a, { ry, tile: 1 });
  k.box('gold', x, 0.84, z, len + 0.02, 0.03, dep + 0.02, 0xc9a24a, { ry });
  k.box('fabric', x, 0.87, z, len - 0.04, 0.02, dep - 0.04, 0x2b2350, { ry, tile: 0.4 });
  k.box('glass', x, 0.89, z, len, 0.36, dep, 0xffffff, { ry });
  k.box('gold', x, 1.25, z, len + 0.02, 0.02, dep + 0.02, 0xc9a24a, { ry });
  const [ex, ez] = L(0, -dep / 2 + 0.04);
  k.box('emit', ex, 1.22, ez, len - 0.06, 0.015, 0.02, 0xfff1d6, { ry });
  const n = Math.floor(len / 0.3);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5,
      kind = (i + (n0 || 0)) % 4;
    const [ix, iz] = L(t * len, 0.02);
    if (kind === 0) {
      k.add(PLC_G.cyl, 'fabric', ix, 0.89, iz, 0.09, 0.06, 0.09, { c: 0x1f1a3a });
      k.add(PLC_G.ring, 'gold', ix, 1.0, iz, 0.08, 0.08, 0.08, { ry, c: 0xe6b84a });
      k.add(PLC_G.oct, 'emit', ix, 1.045, iz, 0.03, 0.03, 0.03, {
        c: pick([0xbfe9ff, 0xff5d73, 0x5dffb0, 0xffffff]),
      });
    } else if (kind === 1) {
      k.add(PLC_G.hoop, 'gold', ix, 0.895, iz, 0.2, 0.2, 0.2, { rx: Math.PI / 2, c: 0xe6b84a });
      k.add(PLC_G.oct, 'emit', ix, 0.905, iz + 0.1 * (alongZ ? 0 : 1), 0.035, 0.035, 0.035, { c: 0x6fd0ff });
    } else if (kind === 2) {
      k.add(PLC_G.cyl, 'chrome', ix, 0.89, iz, 0.08, 0.02, 0.08, { c: 0xd8dde2 });
      k.add(PLC_G.cyl, 'emit', ix, 0.91, iz, 0.06, 0.004, 0.06, { c: 0xf4f4f0 });
      k.box('leather', ix, 0.89, iz, 0.035, 0.01, 0.2, 0x3a2418, { ry });
    } else {
      k.add(PLC_G.cyl, 'fabric', ix, 0.89, iz, 0.14, 0.03, 0.14, { c: 0x1f1a3a });
      k.add(PLC_G.oct, 'emit', ix, 0.96, iz, 0.06, 0.07, 0.06, { c: pick([0x9ff0ff, 0xff8fb0, 0xc3a6ff]) });
    }
  }
  PLC_blob(R, x, z, (alongZ ? dep : len) + 0.5, (alongZ ? len : dep) + 0.5, 0.8);
  PLC_solid(R, x, z, alongZ ? dep : len, alongZ ? len : dep, 1.25);
}
function PLC_gunCase(R, x, z, len) {
  const k = R.k,
    dep = 0.66;
  k.box('wood', x, 0, z, len, 0.86, dep, 0x2b211b, { tile: 1 });
  k.box('chrome', x, 0.84, z, len + 0.02, 0.03, dep + 0.02, 0xb8bec4);
  k.box('fabric', x, 0.87, z, len - 0.04, 0.02, dep - 0.04, 0x39443a, { tile: 0.4 });
  k.box('glass', x, 0.89, z, len, 0.3, dep, 0xffffff);
  k.box('chrome', x, 1.19, z, len + 0.02, 0.02, dep + 0.02, 0xb8bec4);
  k.box('emit', x, 1.16, z + dep / 2 - 0.05, len - 0.06, 0.015, 0.02, 0xf4f6ff);
  const n = Math.floor(len / 0.42);
  for (let i = 0; i < n; i++) {
    const gx = x - len / 2 + (i + 0.5) * (len / n),
      gz = z - 0.04,
      slide = [0x2a2c2f, 0x3a3d42, 0xb9bec4, 0x1c1d1f][i % 4],
      frame = i % 4 === 2 ? 0x1c1d1f : slide,
      ry = (i % 2 ? 0.12 : -0.1) + Math.PI;
    const L = PLC_L(gx, gz, ry);
    // on its side: slide and frame along the case, the grip raked back below them
    k.box('metal', gx, 0.89, gz, 0.19, 0.028, 0.032, slide, { ry });
    let [px, pz] = L(0.01, -0.03);
    k.box('gloss', px, 0.89, pz, 0.16, 0.026, 0.028, frame, { ry });
    [px, pz] = L(-0.055, -0.085);
    k.box('gloss', px, 0.89, pz, 0.046, 0.026, 0.1, frame, { ry: ry + 0.22 });
    [px, pz] = L(0.02, 0.13);
    k.box('paint', px, 0.89, pz, 0.07, 0.004, 0.04, 0xf6f3ea, { ry });
  }
  PLC_blob(R, x, z, len + 0.5, dep + 0.5, 0.8);
  PLC_solid(R, x, z, len, dep, 1.2);
}
function PLC_barberChair(k, x, z, ry, seatC) {
  const L = PLC_L(x, z, ry);
  const P = (dx, dz) => L(dx, dz);
  k.add(PLC_G.cyl, 'chrome', x, 0, z, 0.64, 0.05, 0.64, { c: 0xd8dde2 });
  k.add(PLC_G.cyl, 'chrome', x, 0.05, z, 0.14, 0.35, 0.14, { c: 0xd8dde2 });
  k.box('chrome', x, 0.38, z, 0.5, 0.05, 0.5, 0xd8dde2, { ry });
  k.box('leather', x, 0.42, z, 0.56, 0.14, 0.54, seatC, { ry });
  let [px, pz] = P(0, -0.29);
  k.box('leather', px, 0.5, pz, 0.54, 0.78, 0.11, seatC, { ry, rx: -0.12 });
  [px, pz] = P(0, -0.39);
  k.box('leather', px, 1.32, pz, 0.3, 0.15, 0.09, seatC, { ry, rx: -0.12 });
  for (const sd of [-1, 1]) {
    [px, pz] = P(sd * 0.32, 0.02);
    k.box('leather', px, 0.7, pz, 0.08, 0.06, 0.46, seatC, { ry });
    [px, pz] = P(sd * 0.32, 0.16);
    k.box('chrome', px, 0.46, pz, 0.04, 0.25, 0.04, 0xd8dde2, { ry });
  }
  [px, pz] = P(0, 0.44);
  k.box('chrome', px, 0.14, pz, 0.42, 0.03, 0.18, 0xd8dde2, { ry });
  [px, pz] = P(0, 0.3);
  k.box('chrome', px, 0.14, pz, 0.05, 0.3, 0.04, 0xd8dde2, { ry, rx: 0.7 });
}
// a turntable for vehicles; the top disc spins with the vehicle on it
function PLC_turntable(R, r, z) {
  const k = R.k;
  k.add(PLC_G.cyl, 'metal', 0, 0, z, r * 2 + 0.3, 0.1, r * 2 + 0.3, { c: 0x30353c });
  k.add(PLC_G.led, 'emit', 0, 0.1, z, r * 2 + 0.15, r * 2 + 0.15, r * 2 + 0.15, {
    rx: Math.PI / 2,
    c: 0x8fd8ff,
  });
  const tt = new THREE.Group();
  tt.position.set(0, 0, z);
  const kt = new PLC_Kit();
  kt.add(PLC_G.cyl, 'gloss', 0, 0, 0, r * 2, 0.15, r * 2, { c: 0x2b2e33 });
  for (let i = 0; i < 4; i++)
    kt.box('metal', 0, 0.15, 0, r * 2 - 0.3, 0.004, 0.06, 0xcfd4d8, { ry: (i * Math.PI) / 4 });
  kt.add(PLC_G.cyl, 'metal', 0, 0.15, 0, 1.2, 0.006, 1.2, { c: 0xcfd4d8 });
  R.tt = tt;
  R.ttKit = kt;
  R.ttY = 0.15;
  R.g.add(tt);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    PLC_downlight(R, Math.cos(a) * r * 0.7, z + Math.sin(a) * r * 0.7, true);
  }
  addCol({ cx: R.ox, cz: R.oz + z, r: r - 0.4, y1: 1.2, noCam: true });
}
// a desk for sales staff, the clerk behind it facing the customer (-z)
function PLC_desk(R, x, z) {
  const k = R.k;
  k.box('wood', x, 0.72, z, 2.2, 0.05, 0.85, 0xf2efe8, { tile: 1 });
  k.box('satin', x, 0, z - 0.38, 2.1, 0.72, 0.05, 0xffffff);
  for (const sx of [-1, 1]) k.box('satin', x + sx * 1.02, 0, z, 0.06, 0.72, 0.8, 0xffffff);
  k.box('gloss', x + 0.3, 0.77, z + 0.15, 0.16, 0.12, 0.12, 0x202326);
  k.box('gloss', x + 0.3, 0.86, z + 0.13, 0.62, 0.38, 0.04, 0x202326);
  k.add(PLC_G.plane, 'screen', x + 0.3, 1.05, z + 0.105, 0.56, 0.32, 1, { ry: Math.PI, c: 0x7fa0c0 });
  k.box('gloss', x + 0.3, 0.77, z - 0.12, 0.46, 0.02, 0.16, 0x2a2d31);
  k.box('products', x - 0.6, 0.77, z - 0.1, 0.3, 0.03, 0.22, 0xffffff, { uv: [0, 0.75, 0.25, 1], ry: 0.2 });
  k.box('products', x - 0.62, 0.8, z - 0.1, 0.3, 0.03, 0.22, 0xffffff, { uv: [0.25, 0.75, 0.5, 1], ry: 0.1 });
  PLC_blob(R, x, z, 2.8, 1.4, 0.8);
  PLC_solid(R, x, z, 2.2, 0.85, 0.78);
  for (const sx of [-0.55, 0.55]) PLC_chair(R, x + sx, z - 0.95, 0, 0x30353c, 0xd8dde2, 'chrome');
}

/* ---------------- the rooms ---------------- */
const PLC_BUILD = {
  clothes(p) {
    const R = PLC_room(p, 18, 14, 4.2),
      k = R.k,
      hd = 7;
    PLC_shell(R, { floor: 'fwood', fc: 0xf4e6d0, wc: 0xf3ebe1, wallC: { b: 0xc98d78 }, skirt: 0xf6f2ec });
    PLC_door(R, true);
    for (const s of [-1, 1]) {
      PLC_window(R, 'f', s * 5.2, 0.5, 6.2, 2.6, 0x2d3238);
      PLC_wbox(R, 'wood', 'f', s * 5.2, 0, 6.4, 0.45, 0.55, 0xe9dcc6, 0, { tile: 1 });
      PLC_solidW(R, 'f', s * 5.2, 6.4, 0.55, 0.45);
      for (let i = 0; i < 5; i++)
        PLC_folded(R, s * (3 + i * 1.1), 0.45, -hd + 0.28, pick(CLOTH_COLS), 3 + (i % 3));
    }
    // wall rails: tops and bottoms on the left, dresses and shoes beyond
    PLC_wallRail(R, 'l', -5.8, -1.4, 2.1, 0.7);
    PLC_wallRail(R, 'l', -5.8, -1.4, 1.15, 0.55);
    PLC_wallRail(R, 'l', -0.6, 2.9, 2.05, 1.15, 0.5);
    PLC_wbox(R, 'wood', 'l', -1.6, 2.5, 8.8, 0.04, 0.42, 0xe9dcc6, 0, { tile: 1 });
    for (let a = -5.4; a < 2.6; a += 0.7) {
      const [fx, fz] = PLC_wp(R, 'l', a, 0.22);
      PLC_folded(R, fx, 2.54, fz, pick(CLOTH_COLS), 3 + Math.floor(PLC_r() * 3));
    }
    PLC_solidW(R, 'l', -1.45, 8.9, 0.62, 2.3);
    PLC_wallRail(R, 'r', -5.8, -1.4, 1.85, 0.72);
    PLC_wbox(R, 'wood', 'r', -3.6, 2.3, 4.6, 0.04, 0.42, 0xe9dcc6, 0, { tile: 1 });
    for (let a = -5.4; a < -1.6; a += 0.7) {
      const [fx, fz] = PLC_wp(R, 'r', a, 0.22);
      PLC_folded(R, fx, 2.34, fz, pick(CLOTH_COLS), 3 + Math.floor(PLC_r() * 3));
    }
    PLC_wbox(R, 'paint', 'r', 1.2, 0, 3.6, 2.3, 0.03, 0xece4d8);
    for (let s = 0; s < 5; s++) {
      const y = 0.25 + s * 0.42;
      PLC_wbox(R, 'wood', 'r', 1.2, y, 3.6, 0.03, 0.36, 0xd9c4a5, 0.03, { tile: 1 });
      for (let a = -0.4; a < 2.9; a += 0.42) {
        const [sx, sz] = PLC_wp(R, 'r', a, 0.22);
        PLC_shoe(
          R,
          sx,
          y + 0.03,
          sz,
          -Math.PI / 2 + PLC_rr(-0.15, 0.15),
          pick([0x2a2a2a, 0xf4f4f0, 0x8d5a3b, 0xc0392b, 0x2d6cdf, 0xe8c872, 0x5c6b73]),
        );
      }
    }
    PLC_solidW(R, 'r', -1.45, 8.9, 0.62, 2.3);
    // round racks, folded tables, mannequins
    for (const s of [-1, 1]) {
      const cx = s * 3.9,
        cz = -3.3;
      k.add(PLC_G.cyl, 'chrome', cx, 0, cz, 0.7, 0.04, 0.7, { c: 0xd8dde2 });
      k.add(PLC_G.cyl8, 'chrome', cx, 0, cz, 0.05, 1.42, 0.05, { c: 0xd8dde2 });
      k.add(PLC_G.hoop, 'chrome', cx, 1.42, cz, 1.3, 1.3, 1.3, { rx: Math.PI / 2, c: 0xd8dde2 });
      let col = pick(CLOTH_COLS);
      for (let i = 0; i < 22; i++) {
        if (i % 6 === 0) col = pick(CLOTH_COLS);
        const a = (i / 22) * Math.PI * 2;
        PLC_garment(
          R,
          cx + Math.cos(a) * 0.65,
          1.42,
          cz + Math.sin(a) * 0.65,
          Math.atan2(-Math.cos(a), -Math.sin(a)),
          col,
          0.72,
        );
      }
      PLC_blob(R, cx, cz, 2.2, 2.2, 0.8);
      addCol({ cx: R.ox + cx, cz: R.oz + cz, r: 0.95, y1: 1.45, noCam: true });
      const tx = s * 3.7,
        tz = 1.0;
      PLC_table(R, 'wood', tx, tz, 1.5, 0.9, 0.78, 0xd9c4a5, 0xd9c4a5);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++)
          PLC_folded(
            R,
            tx - 0.45 + i * 0.45,
            0.78,
            tz - 0.2 + j * 0.4,
            pick(CLOTH_COLS),
            2 + Math.floor(PLC_r() * 4),
          );
      PLC_mannequin(
        R,
        s * 2.0,
        -1.0,
        Math.PI,
        pick(CLOTH_COLS),
        pick([0x2d3a55, 0x2a2a2a, 0xd8c8a8, 0x5c6b73]),
      );
    }
    // fitting mirror (the try-on spot) at the back
    const mz = hd - 0.55;
    k.add(PLC_G.plane, 'mirror', 0, 1.2, mz, 0.9, 2.0, 1, { ry: Math.PI });
    k.box('satin', 0, 0.15, mz + 0.03, 1.02, 2.12, 0.05, 0x1d1f22);
    for (const s of [-1, 1]) {
      const [px, pz] = [s * 0.86, mz - 0.27];
      k.add(PLC_G.plane, 'mirror', px, 1.2, pz, 0.7, 2.0, 1, { ry: Math.PI - s * 0.62 });
      const ry = Math.PI - s * 0.62;
      k.box('satin', px - Math.sin(ry) * 0.03, 0.15, pz - Math.cos(ry) * 0.03, 0.76, 2.12, 0.04, 0x1d1f22, {
        ry,
      });
    }
    k.add(PLC_G.cyl, 'carpet', 0, 0, hd - 2.0, 1.6, 0.012, 1.6, { c: 0x8a6f5c, tile: 1 });
    PLC_solid(R, 0, mz - 0.1, 2.3, 0.8, 2.2);
    // fitting rooms in the back-left corner
    const fx0 = -9,
      fx1 = -5.2,
      fz0 = 3.2;
    k.box('panel', -7.1, 0, (fz0 + hd) / 2, 0.06, 2.3, hd - fz0, 0xf3efe8, { tile: 1 });
    k.box('panel', fx1, 0, (fz0 + hd) / 2, 0.06, 2.3, hd - fz0, 0xf3efe8, { tile: 1 });
    k.box('satin', (fx0 + fx1) / 2, 2.3, fz0 + 0.05, fx1 - fx0, 0.3, 0.1, 0x1d1f22);
    for (const cx of [-8.05, -6.15]) {
      for (let i = 0; i < 6; i++)
        k.box(
          'fabric',
          cx - 0.9 + 0.07 + i * 0.12,
          0.08,
          fz0 + 0.12 + (i % 2) * 0.05,
          0.13,
          2.14,
          0.04,
          0x7a2f3a,
          { tile: 0.5 },
        );
      k.add(PLC_G.cyl, 'wood', cx + 0.35, 0, fz0 + 1.6, 0.36, 0.45, 0.36, { c: 0xd9c4a5, tile: 1 });
      PLC_wpic(R, 'mirror', 'b', cx, 1.35, 0.7, 1.5, 0.02);
    }
    PLC_solid(R, (fx0 + fx1) / 2, (fz0 + hd) / 2, fx1 - fx0, hd - fz0, 2.4);
    // counter and the wall behind it
    PLC_counter(R, 5.2, 4.4, 3.4, 0.75, Math.PI, 'wood', 0xf1ece4, 'marble', 0xffffff, 0.6);
    for (let i = 0; i < 3; i++)
      k.box('paint', 6.3 + i * 0.02, 1.05, 4.35, 0.36, 0.42, 0.12, 0xf3e6c8, { ry: 0.1 * i });
    for (let i = 0; i < 4; i++) k.box('gloss', 4.0 + i * 0.13, 1.05, 4.2, 0.1, 0.03, 0.05, 0x111111);
    PLC_wbox(R, 'wood', 'b', 5.2, 0, 3.6, 0.9, 0.45, 0xe9dcc6, 0, { tile: 1 });
    for (const y of [1.5, 2.05]) {
      PLC_wbox(R, 'wood', 'b', 5.2, y, 3.6, 0.04, 0.34, 0xe9dcc6, 0, { tile: 1 });
      PLC_goods(R, 3.5, 6.9, hd - 0.2, y + 0.04, 0.3, false, 0.22);
    }
    PLC_clerk(R, 5.2, 5.45, Math.PI);
    // hat stand
    k.add(PLC_G.cyl, 'chrome', 7.9, 0, 4.8, 0.5, 0.03, 0.5, { c: 0xd8dde2 });
    k.add(PLC_G.cyl8, 'chrome', 7.9, 0, 4.8, 0.04, 1.7, 0.04, { c: 0xd8dde2 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57,
        hx = 7.9 + Math.cos(a) * 0.22,
        hz = 4.8 + Math.sin(a) * 0.22,
        y = 1.2 + (i % 2) * 0.35,
        c = pick(CLOTH_COLS);
      k.add(PLC_G.cyl, 'fabric', hx, y, hz, 0.36, 0.025, 0.36, { c, tile: 0.5 });
      k.add(PLC_G.cyl, 'fabric', hx, y, hz, 0.22, 0.13, 0.22, { c, tile: 0.5 });
    }
    PLC_solid(R, 7.9, 4.8, 0.6, 0.6, 1.7);
    PLC_sign(R, 'b', 0, 3.25, 3.4, p.name, '#1d1f22', '#f6efe6', 'CLOTHING · SHOES · ACCESSORIES');
    PLC_art(R, 'l', -3.6, 3.3, 1.5, 0.95, 1);
    PLC_art(R, 'r', 1.2, 3.2, 1.3, 0.85, 0);
    PLC_plant(R, -8.3, -6.2, 1.2, true);
    PLC_plant(R, 8.3, -6.2, 1.2, true);
    PLC_wallWash(R, 'l', -6, 3, 2.2);
    PLC_wallWash(R, 'r', -6, 3, 2.2);
    for (const x of [-4.5, 0, 4.5]) for (const z of [-4, 0]) PLC_downlight(R, x, z);
    PLC_downlight(R, 0, 4.2);
    PLC_downlight(R, 5.2, 4.4);
    if (Q().peds > 10) {
      const n = PLC_person(R, -7.75, -3.4, -Math.PI / 2);
      R.npcs.push(n);
      addCol({ cx: R.ox - 7.75, cz: R.oz - 3.4, r: 0.3, y1: 1.8, noCam: true });
    }
    R.counter = { x: R.ox + 5.2, z: R.oz + 3.35 };
    R.fit = { x: 0, z: hd - 2.0, h: Math.PI, frame: 'body' };
    R.spots = [
      [0, hd - 2.2],
      [-7.9, -3.6],
      [-7.9, 1.2],
      [7.9, -3.6],
      [7.9, 1.2],
      [-3.9, -2.0],
      [3.9, -2.0],
      [-3.7, 0.0],
      [3.7, 0.0],
    ];
    R.light = { x: 0, z: 0.5, i: 1.45, dist: 28, decay: 1.2 };
    return R;
  },

  barber(p) {
    const R = PLC_room(p, 12, 12, 3.8),
      k = R.k,
      hw = 6,
      hd = 6;
    PLC_shell(R, {
      floor: 'check',
      ftile: 1.2,
      wc: 0x6fa8a3,
      wallMk: { b: 'brick' },
      wallC: { b: 0xffffff },
      wallTile: { b: 0.9 },
      wainSkip: { b: true },
      wain: { mk: 'subway', c: 0xffffff, h: 1.3, tile: 0.6, rail: 0x1d1f22 },
      skirt: 0x1d1f22,
      cc: 0x34383d,
    });
    PLC_door(R, true);
    for (const s of [-1, 1]) PLC_window(R, 'f', s * 3.4, 0.6, 3.4, 2.2, 0x1d1f22);
    // three stations on the right wall
    const seatC = 0x5e1a1a;
    for (const a of [-3, 0, 3]) {
      PLC_framed(R, 'mirror', 'r', a, 1.75, 1.0, 1.3, 0x1d1f22);
      PLC_wbox(R, 'wood', 'r', a, 0, 1.4, 0.9, 0.48, 0x3a2a1e, 0, { tile: 1 });
      PLC_wbox(R, 'marble', 'r', a, 0.9, 1.46, 0.04, 0.5, 0x2a2a2e, 0, { tile: 1.2 });
      for (let i = 0; i < 4; i++) {
        const [bx, bz] = PLC_wp(R, 'r', a - 0.5 + i * 0.16, 0.14);
        PLC_bottle(R, bx, 0.94, bz, pick([0x1f6f8b, 0xd9a441, 0x2c2c2c, 0xb03a2e, 0xf4f4f0]), 0.8);
      }
      const [jx, jz] = PLC_wp(R, 'r', a + 0.45, 0.2);
      k.add(PLC_G.cyl, 'glass', jx, 0.94, jz, 0.14, 0.26, 0.14, { c: 0xffffff });
      k.add(PLC_G.cyl, 'gloss', jx, 0.94, jz, 0.12, 0.18, 0.12, { c: 0x3a8fd6 });
      const [cx, cz] = PLC_wp(R, 'r', a + 0.2, 0.3);
      k.box('gloss', cx, 0.94, cz, 0.06, 0.05, 0.16, 0x111111);
      PLC_solidW(R, 'r', a, 1.46, 0.5, 0.95);
      PLC_pendant(R, hw - 1.6, a, 2.55, 0x1d1f22);
      if (a !== 0) {
        PLC_barberChair(k, hw - 1.3, a, Math.PI / 2, seatC);
        addCol({ cx: R.ox + hw - 1.3, cz: R.oz + a, r: 0.42, y1: 0.6, noCam: true });
      }
      for (let i = 0; i < 6; i++)
        PLC_blob(R, hw - 1.3 + PLC_rr(-0.6, 0.4), a + PLC_rr(-0.5, 0.5), 0.16, 0.12, 0.9);
    }
    // the client chair spins round to face you when you sit down
    const chair = new THREE.Group(),
      kc = new PLC_Kit();
    PLC_barberChair(kc, 0, 0, 0, seatC);
    kc.build(chair);
    chair.position.set(hw - 1.3, 0, 0);
    chair.rotation.y = Math.PI / 2;
    R.g.add(chair);
    R.chair = chair;
    addCol({ cx: R.ox + hw - 1.3, cz: R.oz, r: 0.42, y1: 0.6, noCam: true });
    // barber pole by the door
    const [px, pz] = PLC_wp(R, 'l', -hd + 0.9, 0.2);
    k.add(PLC_G.cyl, 'pole', px, 1.3, pz, 0.2, 1.0, 0.2, { uv: [0, 0, 1, 2.5] });
    k.add(PLC_G.cyl, 'glass', px, 1.3, pz, 0.26, 1.0, 0.26);
    for (const y of [1.22, 2.3]) k.add(PLC_G.cyl, 'chrome', px, y, pz, 0.3, 0.08, 0.3, { c: 0xd8dde2 });
    k.add(PLC_G.sph, 'chrome', px, 2.42, pz, 0.16, 0.16, 0.16, { c: 0xd8dde2 });
    PLC_wbox(R, 'chrome', 'l', -hd + 0.9, 1.7, 0.06, 0.06, 0.1, 0xd8dde2);
    // waiting bench, table, coat stand, posters
    PLC_wbox(R, 'metal', 'l', -2, 0, 3.0, 0.4, 0.5, 0x2a2d31);
    PLC_wbox(R, 'leather', 'l', -2, 0.4, 3.0, 0.1, 0.5, 0x1d1f22);
    PLC_wbox(R, 'leather', 'l', -2, 0.55, 3.0, 0.5, 0.1, 0x1d1f22);
    PLC_solidW(R, 'l', -2, 3.0, 0.52, 0.5);
    PLC_blob(R, -hw + 0.3, -2, 1.2, 3.6, 0.8);
    PLC_table(R, 'wood', -4.4, -2.0, 0.55, 1.0, 0.42, 0x3a2a1e);
    for (let i = 0; i < 3; i++)
      k.box(
        'products',
        -4.4 + PLC_rr(-0.1, 0.1),
        0.42 + i * 0.012,
        -2.2 + i * 0.25,
        0.22,
        0.01,
        0.3,
        0xffffff,
        {
          ry: PLC_rr(-0.4, 0.4),
          uv: [(i % 4) / 4, 0.5, (i % 4) / 4 + 0.25, 0.75],
        },
      );
    k.add(PLC_G.cyl, 'metal', -5.4, 0, 1.0, 0.45, 0.03, 0.45, { c: 0x1d1f22 });
    k.add(PLC_G.cyl8, 'metal', -5.4, 0, 1.0, 0.05, 1.8, 0.05, { c: 0x1d1f22 });
    k.box('fabric', -5.4, 0.95, 1.1, 0.45, 0.75, 0.14, 0x3b4a5a, { tile: 0.5, ry: 0.3 });
    PLC_solid(R, -5.4, 1.0, 0.5, 0.5, 1.8);
    PLC_art(R, 'l', -3.0, 2.3, 0.8, 1.0, 2, 0x1d1f22);
    PLC_art(R, 'l', -1.0, 2.3, 0.8, 1.0, 3, 0x1d1f22);
    PLC_plant(R, -5.4, 2.6, 1.0, true);
    // reception
    PLC_counter(R, -2.8, 4.3, 2.4, 0.7, Math.PI, 'wood', 0x2b2118, 'marble', 0x2a2a2e, true);
    for (const y of [1.45, 1.95]) {
      PLC_wbox(R, 'wood', 'b', -2.8, y, 2.4, 0.04, 0.28, 0x3a2a1e, 0, { tile: 1 });
      for (let i = 0; i < 9; i++) {
        const [bx, bz] = PLC_wp(R, 'b', -3.8 + i * 0.25, 0.14);
        PLC_bottle(R, bx, y + 0.04, bz, pick([0x1f6f8b, 0xd9a441, 0x2c2c2c, 0xb03a2e, 0xf4f4f0]), 0.7);
      }
    }
    PLC_sign(R, 'b', 2.4, 2.85, 2.8, p.name, '#13161a', '#f2e6c8', 'CUTS · SHAVES · STYLE');
    PLC_downlight(R, -2.5, -3.5);
    PLC_downlight(R, -2.5, 0.2);
    PLC_downlight(R, 1.2, -2.5);
    PLC_downlight(R, 1.2, 2.5);
    PLC_downlight(R, -2.8, 4.0);
    PLC_clerk(R, 3.4, -1.5, -2.3);
    if (Q().peds > 10) {
      const n = PLC_person(R, hw - 1.3, 3, Math.PI / 2, 'sit', 0.22);
      n.sit = true;
    }
    R.counter = { x: R.ox + 3.6, z: R.oz };
    R.spots = [[-2.8, 3.3]];
    R.fit = { x: hw - 1.3, z: 0, h: -Math.PI / 2, frame: 'head', seat: true };
    R.light = { x: 0.5, z: 0, i: 1.55, dist: 20, decay: 1.2 };
    return R;
  },

  guns(p) {
    const R = PLC_room(p, 12, 10, 3.4),
      k = R.k,
      hw = 6,
      hd = 5;
    PLC_shell(R, {
      floor: 'concrete',
      ftile: 2,
      fc: 0xa8a49b,
      wc: 0xd8d2c6,
      wallMk: { b: 'brick' },
      wallC: { b: 0x9a7d68 },
      wallTile: { b: 1.4 },
      wain: { mk: 'panel', c: 0x4a3a2c, h: 1.0, rail: 0x2b211b, railMk: 'wood' },
      wainSkip: { b: true },
      skirt: 0x2b211b,
      ceil: 'ceil',
      ctile: 1.2,
      cc: 0xffffff,
    });
    PLC_door(R, true);
    // shop windows with the steel bars every real gun shop has
    for (const s of [-1, 1]) {
      PLC_window(R, 'f', s * 3.6, 0.95, 3.0, 1.55, 0x2a2c2e);
      PLC_wbox(R, 'wood', 'f', s * 3.6, 0, 3.0, 0.95, 0.4, 0x2b211b, 0, { tile: 1 });
      PLC_solidW(R, 'f', s * 3.6, 3.0, 0.4, 0.95);
      for (let i = 0; i < 9; i++)
        PLC_wbox(R, 'metal', 'f', s * 3.6 - 1.4 + i * 0.35, 0.95, 0.025, 1.55, 0.025, 0x2a2c2e, 0.1);
    }
    // ceiling strip lights
    for (const x of [-3.6, 0, 3.6])
      for (const z of [-2.4, 0.4, 3.0]) {
        k.box('paint', x, R.H - 0.04, z, 1.4, 0.04, 0.3, 0xf4f4f2);
        k.box('emit', x, R.H - 0.05, z, 1.3, 0.02, 0.2, 0xf2f6ff);
      }
    // behind the counter: long guns stood upright in a walnut rack along the back wall
    PLC_wbox(R, 'wood', 'b', 0, 1.05, 9.6, 1.55, 0.06, 0x3a2a1e, 0, { tile: 1 });
    PLC_wbox(R, 'wood', 'b', 0, 1.0, 9.6, 0.07, 0.24, 0x2b211b, 0, { tile: 1 });
    PLC_wbox(R, 'chrome', 'b', 0, 2.36, 9.6, 0.025, 0.12, 0xb8bec4, 0.06);
    for (let i = 0; i < 15; i++) {
      const a = -4.4 + i * 0.63,
        rifle = i % 3 !== 1,
        [gx, gz] = PLC_wp(R, 'b', a, 0.13),
        ry = Math.PI;
      const stockC = rifle && i % 2 ? 0x1f2022 : 0x6b4428;
      k.box(rifle && i % 2 ? 'gloss' : 'wood', gx, 1.07, gz, 0.05, 0.36, 0.12, stockC, { ry, tile: 1 });
      k.box('metal', gx, 1.43, gz, 0.05, 0.26, 0.075, 0x26282b, { ry });
      if (rifle) k.box('metal', gx, 1.5, gz - 0.07, 0.035, 0.17, 0.05, 0x1c1d1f, { ry, rx: 0.2 });
      k.box(rifle ? 'gloss' : 'wood', gx, 1.69, gz, 0.048, 0.28, 0.065, rifle ? 0x2a2c2f : 0x6b4428, {
        ry,
        tile: 1,
      });
      k.box('metal', gx, 1.97, gz, 0.022, rifle ? 0.42 : 0.56, 0.022, 0x3a3d42, { ry });
      if (rifle && i % 2 === 0) k.box('metal', gx, 1.66, gz + 0.02, 0.04, 0.05, 0.22, 0x1c1d1f, { ry }); // a scope
    }
    PLC_solidW(R, 'b', 0, 9.6, 0.3, 2.6);
    PLC_sign(R, 'b', 0, 2.92, 2.1, p.name, '#26221d', '#ff922b', 'FIREARMS · AMMO · RANGE GEAR');
    // the glass counter with the handguns, the clerk behind it
    PLC_gunCase(R, -1.9, 2.3, 3.4);
    PLC_gunCase(R, 1.9, 2.3, 3.4);
    PLC_counter(R, 4.6, 2.3, 1.6, 0.66, 0, 'wood', 0x2b211b, 'gloss', 0x1d1f22, 0.3);
    PLC_clerk(R, 0.2, 3.35, Math.PI);
    // ammunition on steel shelving down the left wall
    PLC_wbox(R, 'paint', 'l', -0.4, 0, 6.2, 2.1, 0.04, 0x6a6f73);
    for (const y of [0.1, 0.55, 1.0, 1.45, 1.9]) {
      PLC_wbox(R, 'metal', 'l', -0.4, y, 6.2, 0.03, 0.42, 0x8d9296, 0.02);
      if (y > 1.8) continue;
      for (let a = -3.3; a < 2.6; a += 0.21) {
        const [bx, bz] = PLC_wp(R, 'l', a, 0.24),
          c = [0x2f7d32, 0xb02a2a, 0xd9a21a, 0x1f4e8c, 0x3a3d42][Math.floor(PLC_r() * 5)];
        k.box('paint', bx, y + 0.03, bz, 0.16, 0.1 + PLC_r() * 0.05, 0.17, c);
      }
    }
    PLC_solidW(R, 'l', -0.4, 6.2, 0.46, 2.1);
    // paper range targets on the right wall
    for (const a of [-2.6, -1.2, 0.2]) {
      PLC_wpic(R, 'paint', 'r', a, 1.75, 0.6, 0.9, 0.012, { c: 0xf4f1e8 });
      PLC_wpic(R, 'paint', 'r', a, 1.62, 0.34, 0.48, 0.016, { c: 0x26282b });
      PLC_wpic(R, 'paint', 'r', a, 2.0, 0.17, 0.19, 0.016, { c: 0x26282b });
      PLC_wpic(R, 'paint', 'r', a, 1.68, 0.12, 0.12, 0.02, { c: 0xd23b2f });
    }
    PLC_plant(R, -hw + 0.6, -hd + 0.7, 0.7);
    PLC_pool(k, -3.8, 1.6, 3.8, 3.0, 0x1c160c);
    R.counter = { x: R.ox + 0.2, z: R.oz + 1.7 };
    R.spots = [
      [-1.9, 1.6],
      [1.9, 1.6],
      [4.6, 1.6],
    ];
    R.light = { x: 0, z: 0, i: 1.35, dist: 20, decay: 1.1 };
    return R;
  },
  jewel(p) {
    const R = PLC_room(p, 12, 10, 3.6),
      k = R.k,
      hd = 5;
    PLC_shell(R, {
      floor: 'marble',
      ftile: 2.4,
      fc: 0xffffff,
      wc: 0x6a5a82,
      wallC: { b: 0x4a3f60 },
      wain: { mk: 'panel', c: 0x3b3350, h: 1.0, rail: 0xc9a24a, railMk: 'gold' },
      skirt: 0x2a2238,
      crown: 0xc9a24a,
      cc: 0xf1ece4,
    });
    PLC_door(R, true);
    k.box('carpet', 0, 0, -1.4, 1.6, 0.012, 6.6, 0x5a1f2e, { tile: 1 });
    for (const s of [-1, 1]) {
      PLC_window(R, 'f', s * 3.5, 0.95, 3.2, 1.9, 0xc9a24a);
      PLC_wbox(R, 'wood', 'f', s * 3.5, 0, 3.2, 0.9, 0.5, 0x2a1f1a, 0, { tile: 1 });
      PLC_solidW(R, 'f', s * 3.5, 3.2, 0.5, 0.9);
      for (const d of [-0.8, 0.8]) {
        const bx = s * 3.5 + d;
        k.add(PLC_G.cyl8, 'fabric', bx, 0.9, -hd + 0.25, 0.1, 0.3, 0.1, { c: 0x1f1a3a });
        k.add(PLC_G.sph, 'fabric', bx, 1.25, -hd + 0.25, 0.3, 0.2, 0.16, { c: 0x1f1a3a });
        k.add(PLC_G.hoop, 'gold', bx, 1.2, -hd + 0.34, 0.22, 0.26, 0.22, { c: 0xe6b84a });
      }
    }
    PLC_case(R, -3.8, -0.4, 3.2, true, 0);
    PLC_case(R, 3.8, -0.4, 3.2, true, 2);
    PLC_case(R, 0, 2.9, 4.4, false, 1);
    PLC_clerk(R, 0, 3.9, Math.PI);
    // lit wall niches either side of the sign
    for (const s of [-1, 1]) {
      const a = s * 3.6;
      PLC_wbox(R, 'wood', 'b', a, 0.9, 1.7, 1.7, 0.36, 0x2a1f1a, 0, { tile: 1 });
      PLC_wpic(R, 'emit', 'b', a, 1.75, 1.5, 1.5, 0.37, { c: 0xc9b089 });
      for (const y of [1.3, 1.8, 2.3]) {
        PLC_wbox(R, 'gold', 'b', a, y, 1.5, 0.02, 0.3, 0xc9a24a, 0.04);
        for (let i = 0; i < 4; i++) {
          const [ix, iz] = PLC_wp(R, 'b', a - 0.5 + i * 0.33, 0.25);
          k.add(i % 2 ? PLC_G.ring : PLC_G.oct, i % 2 ? 'gold' : 'emit', ix, y + 0.12, iz, 0.17, 0.17, 0.17, {
            c: i % 2 ? 0xe6b84a : 0xbfe9ff,
          });
        }
      }
      PLC_wpic(R, 'glass', 'b', a, 1.75, 1.6, 1.6, 0.38);
      PLC_solidW(R, 'b', a, 1.7, 0.4, 2.6);
    }
    PLC_sign(R, 'b', 0, 2.9, 2.6, p.name, '#2a2238', '#f2d27a', 'FINE JEWELLERY · WATCHES');
    // chandelier
    k.add(PLC_G.cyl8, 'gold', 0, 2.9, -1.6, 0.02, 0.7, 0.02, { c: 0xc9a24a });
    k.add(PLC_G.hoop, 'gold', 0, 2.85, -1.6, 1.1, 1.1, 1.1, { rx: Math.PI / 2, c: 0xc9a24a });
    k.add(PLC_G.hoop, 'gold', 0, 2.65, -1.6, 0.7, 0.7, 0.7, { rx: Math.PI / 2, c: 0xc9a24a });
    k.add(PLC_G.sph, 'emit', 0, 2.75, -1.6, 0.22, 0.22, 0.22, { c: 0xfff1d6 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2,
        r = i % 2 ? 0.35 : 0.55;
      k.add(
        PLC_G.oct,
        'emit',
        Math.cos(a) * r,
        2.55 - (i % 3) * 0.08,
        -1.6 + Math.sin(a) * r,
        0.05,
        0.09,
        0.05,
        {
          c: 0xe8f4ff,
        },
      );
    }
    PLC_pool(k, -2.2, -3.8, 2.2, 0.6, 0x20180c);
    PLC_armchair(R, -5.0, -3.1, Math.PI / 2 - 0.3, 0x5a1f2e);
    PLC_table(R, 'gold', -5.1, -1.95, 0.45, 0.45, 0.5, 0xc9a24a);
    PLC_plant(R, 5.3, -1.9, 0.8);
    // a standing mirror to admire yourself in
    k.add(PLC_G.plane, 'mirror', 5.2, 1.15, -3.3, 0.6, 1.5, 1, { ry: -Math.PI / 2 - 0.4 });
    k.box('gold', 5.2, 0.35, -3.3, 0.68, 1.6, 0.03, 0xc9a24a, { ry: -Math.PI / 2 - 0.4 });
    k.add(PLC_G.cyl, 'gold', 5.2, 0, -3.3, 0.5, 0.03, 0.5, { c: 0xc9a24a });
    PLC_solid(R, 5.2, -3.3, 0.6, 0.6, 1.9);
    for (const z of [-1.6, 0.8]) {
      PLC_downlight(R, -3.8, z);
      PLC_downlight(R, 3.8, z);
    }
    PLC_downlight(R, -1.4, 2.9);
    PLC_downlight(R, 1.4, 2.9);
    PLC_wallWash(R, 'l', -3, 3, 2.2, 0x22180e);
    PLC_wallWash(R, 'r', -3, 3, 2.2, 0x22180e);
    R.counter = { x: R.ox, z: R.oz + 2.0 };
    R.spots = [
      [-2.9, -0.4],
      [2.9, -0.4],
    ];
    R.fit = { x: 0, z: 1.0, h: Math.PI, frame: 'head' };
    R.light = { x: 0, z: 0.5, i: 1.6, dist: 20, decay: 1.15 };
    return R;
  },

  mart(p) {
    const R = PLC_room(p, 16, 14, 3.6),
      k = R.k,
      hw = 8,
      hd = 7;
    PLC_shell(R, {
      floor: 'vinyl',
      ftile: 1.2,
      fc: 0xffffff,
      wc: 0xeef0ec,
      ceil: 'ceil',
      ctile: 1.2,
      cc: 0xffffff,
      skirt: 0x7c8288,
    });
    PLC_door(R, true);
    for (const sd of ['l', 'r', 'f'])
      PLC_wbox(R, 'paint', sd, 0, 2.4, sd === 'f' ? 16 : 14, 0.3, 0.02, 0x2fa84f);
    PLC_window(R, 'f', -4.8, 0.45, 5.6, 1.8, 0x3b4148);
    PLC_window(R, 'f', 4.9, 0.45, 5.2, 1.8, 0x3b4148);
    for (const x of [-5.6, -2.8, 0, 2.8, 5.6])
      for (const z of [-4.5, -1.5, 1.5, 4.5]) {
        k.box('paint', x, R.H - 0.04, z, 1.3, 0.04, 0.4, 0xf4f4f2);
        k.box('emit', x, R.H - 0.05, z, 1.2, 0.02, 0.3, 0xf2f6ff);
      }
    // wall shelving down the left side
    const shelfRun = (side, a, len) => {
      PLC_wbox(R, 'paint', side, a, 0, len, 2.0, 0.04, 0xd5d9dc);
      PLC_wbox(R, 'paint', side, a, 0, len, 0.12, 0.5, 0x5d6368);
      for (const y of [0.12, 0.55, 0.98, 1.41, 1.84]) {
        PLC_wbox(R, 'metal', side, a, y, len, 0.03, 0.48, 0xe4e7ea, 0.02);
        PLC_wbox(R, 'paint', side, a, y - 0.02, len, 0.05, 0.01, 0xffd23f, 0.5);
        if (y < 1.8) {
          const [fx, fz] = PLC_wp(R, side, 0, 0.27);
          if (side === 'l' || side === 'r') PLC_goods(R, a - len / 2, a + len / 2, fx, y + 0.03, 0.42, true);
          else PLC_goods(R, a - len / 2, a + len / 2, fz, y + 0.03, 0.42, false);
        }
      }
      PLC_solidW(R, side, a, len, 0.52, 2.0);
    };
    shelfRun('l', 1.9, 8.8);
    // gondolas
    for (const gx of [-4.6, -1.4, 1.8]) {
      const gz = 1.3,
        len = 5.8;
      k.box('paint', gx, 0, gz, 1.0, 0.12, len, 0x5d6368);
      k.box('paint', gx, 0, gz, 0.06, 1.62, len, 0xd5d9dc);
      for (const y of [0.12, 0.55, 0.98, 1.41]) {
        k.box('metal', gx, y, gz, 0.98, 0.03, len, 0xe4e7ea);
        for (const s of [-1, 1]) {
          k.box('paint', gx + s * 0.49, y - 0.02, gz, 0.01, 0.05, len, 0xffd23f);
          PLC_goods(R, gz - len / 2, gz + len / 2, gx + s * 0.25, y + 0.03, 0.4, true);
        }
      }
      for (const s of [-1, 1]) {
        const ez = gz + s * (len / 2 + 0.3);
        k.box('paint', gx, 0, ez, 0.9, 0.1, 0.55, 0x5d6368);
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 2; j++)
            k.box('products', gx - 0.28 + i * 0.28, 0.1 + j * 0.3, ez, 0.26, 0.28, 0.4, 0xffffff, {
              uv: [(i % 4) / 4, 0.25, (i % 4) / 4 + 0.25, 0.5],
            });
        k.box(
          'paint',
          gx,
          1.62,
          gz + s * (len / 2 - 0.05),
          1.0,
          0.3,
          0.05,
          pick([0xd62f3f, 0x2d6cdf, 0xf28b1d]),
        );
      }
      PLC_blob(R, gx, gz, 1.8, len + 1.6, 0.6);
      PLC_solid(R, gx, gz, 1.0, len + 1.1, 1.65);
    }
    // fridges along the back
    const fa = -1.8,
      flen = 10.8,
      fd = 0.85;
    PLC_wbox(R, 'satin', 'b', fa, 0, flen, 0.3, fd, 0x3b4148);
    PLC_wbox(R, 'satin', 'b', fa, 2.1, flen, 0.3, fd, 0xf0f2f4);
    PLC_wbox(R, 'emit', 'b', fa, 2.16, flen - 0.4, 0.16, 0.01, 0x2fa84f, fd);
    PLC_wpic(R, 'emit', 'b', fa, 1.2, flen, 1.8, 0.02, { c: 0x8ea4b4 });
    const nd = 10,
      dw = flen / nd;
    for (let i = 0; i <= nd; i++)
      PLC_wbox(R, 'metal', 'b', fa - flen / 2 + i * dw, 0.3, 0.05, 1.8, fd, 0xcfd4d8);
    const drink = [0x7a1f1f, 0xf28b1d, 0x2fa84f, 0x8fd0ff, 0xffd23f, 0x2d6cdf, 0xe6e6e6];
    for (const y of [0.3, 0.75, 1.2, 1.65]) {
      PLC_wbox(R, 'metal', 'b', fa, y, flen, 0.02, 0.6, 0xd8dde2, 0.05);
      let c = pick(drink);
      for (let x = fa - flen / 2 + 0.1, n = 0; x < fa + flen / 2 - 0.08; x += 0.11, n++) {
        if (n % 6 === 0) c = pick(drink);
        for (const dz of [0.25, 0.45]) {
          const [bx, bz] = PLC_wp(R, 'b', x, dz);
          // light bottles: there are hundreds behind the glass
          k.add(PLC_G.can, 'gloss', bx, y + 0.02, bz, 0.08, 0.24, 0.08, { c });
          k.add(PLC_G.can, 'gloss', bx, y + 0.26, bz, 0.035, 0.07, 0.035, { c: 0xf2f2f2 });
        }
      }
    }
    for (let i = 0; i < nd; i++) {
      const a = fa - flen / 2 + (i + 0.5) * dw;
      PLC_wpic(R, 'glass', 'b', a, 1.2, dw - 0.06, 1.8, fd + 0.01);
      PLC_wbox(R, 'chrome', 'b', a + dw * 0.38, 0.8, 0.03, 0.8, 0.04, 0xd8dde2, fd + 0.01);
    }
    PLC_solidW(R, 'b', fa, flen, fd + 0.08, 2.4);
    // coffee corner and flowers on the right
    PLC_wbox(R, 'wood', 'r', 4.8, 0, 3.0, 0.9, 0.6, 0x7a4a2a, 0, { tile: 1 });
    PLC_wbox(R, 'marble', 'r', 4.8, 0.9, 3.05, 0.04, 0.62, 0x2a2a2e, 0, { tile: 1.2 });
    for (const a of [3.8, 4.6]) {
      const [mx, mz] = PLC_wp(R, 'r', a, 0.3);
      k.box('gloss', mx, 0.94, mz, 0.4, 0.55, 0.4, 0x1d1f22, { ry: -Math.PI / 2 });
      k.box('chrome', mx, 1.2, mz - 0.0, 0.3, 0.06, 0.42, 0xd8dde2, { ry: -Math.PI / 2 });
    }
    for (let i = 0; i < 6; i++) {
      const [cx, cz] = PLC_wp(R, 'r', 5.6 + (i % 3) * 0.12, 0.2 + Math.floor(i / 3) * 0.12);
      k.add(PLC_G.cyl8, 'satin', cx, 0.94, cz, 0.09, 0.12 + i * 0.0, 0.09, { c: 0xf4f1ea });
    }
    PLC_solidW(R, 'r', 4.8, 3.0, 0.62, 0.95);
    shelfRun('r', 0.9, 3.2);
    for (let i = 0; i < 3; i++) {
      const bx = 7.1,
        bz = -1.6 + i * 0.5;
      k.add(PLC_G.cyl, 'metal', bx, 0, bz, 0.4, 0.45, 0.4, { c: 0x5d6368 });
      for (let j = 0; j < 5; j++)
        k.add(
          PLC_G.sph,
          'gloss',
          bx + PLC_rr(-0.12, 0.12),
          0.5 + PLC_rr(0, 0.2),
          bz + PLC_rr(-0.12, 0.12),
          0.13,
          0.13,
          0.13,
          {
            c: pick([0xff5d73, 0xffd23f, 0xf4f4f0, 0xc77dff, 0xff8a3a]),
          },
        );
    }
    PLC_solid(R, 7.1, -1.1, 0.6, 1.6, 0.8);
    // checkout facing the shop floor
    PLC_counter(R, 4.4, -4.6, 2.6, 0.8, -Math.PI / 2, 'satin', 0xdfe3e6, 'gloss', 0x30353c, -0.5);
    k.box('gloss', 4.35, 1.05, -4.0, 0.5, 0.02, 1.2, 0x1d1f22);
    k.box('wood', 6.9, 0, -4.6, 0.5, 1.0, 2.6, 0x7a4a2a, { tile: 1 });
    for (const y of [1.3, 1.75]) PLC_goods(R, -5.8, -3.4, 7.0, y, 0.25, true, 0.2);
    k.box('wood', 6.9, 1.28, -4.6, 0.5, 0.02, 2.6, 0x7a4a2a, { tile: 1 });
    k.box('wood', 6.9, 1.73, -4.6, 0.5, 0.02, 2.6, 0x7a4a2a, { tile: 1 });
    PLC_solid(R, 6.9, -4.6, 0.5, 2.6, 2.0);
    k.box('metal', 4.4, 0, -6.2, 0.6, 1.2, 0.4, 0x5d6368);
    for (const y of [0.3, 0.65, 1.0]) PLC_goods(R, 4.12, 4.68, -6.2, y, 0.3, false, 0.15);
    PLC_solid(R, 4.4, -6.2, 0.6, 0.4, 1.2);
    PLC_clerk(R, 5.45, -4.6, -Math.PI / 2);
    // baskets by the door
    for (let i = 0; i < 5; i++) k.box('gloss', -1.7, i * 0.07, -5.9, 0.5, 0.22, 0.36, 0xd62f3f);
    k.box('chrome', -1.7, 0.5, -5.9, 0.02, 0.18, 0.3, 0xd8dde2);
    PLC_solid(R, -1.7, -5.9, 0.55, 0.4, 0.6);
    PLC_sign(R, 'l', -5.2, 2.95, 3.0, p.name, '#2fa84f', '#ffffff', 'OPEN 24 HOURS');
    R.counter = { x: R.ox + 3.45, z: R.oz - 4.4 };
    R.spots = [
      [-6.5, 5.4],
      [-3.0, 5.4],
      [0.5, 5.4],
      [-7.0, 1.0],
      [-3.0, 1.3],
      [0.2, 1.3],
      [3.3, 1.3],
      [6.5, 4.8],
      [6.6, -1.1],
    ];
    R.light = { x: 0, z: 0, i: 1.35, dist: 26, decay: 1.1 };
    return R;
  },

  diner(p) {
    const R = PLC_room(p, 16, 12, 4.0),
      k = R.k,
      hw = 8,
      hd = 6;
    PLC_shell(R, {
      floor: 'check',
      ftile: 1.2,
      wc: 0xf6e7cf,
      wain: { mk: 'panel', c: 0xb8322a, h: 1.1, rail: 0xd8dde2, railMk: 'chrome' },
      skirt: 0x1d1d1d,
      crown: 0xb8322a,
      cc: 0xf3efe8,
    });
    PLC_door(R, true);
    for (const sd of ['l', 'r', 'b'])
      PLC_wbox(R, 'emit', sd, 0, 3.3, sd === 'b' ? 16 : 12, 0.04, 0.03, 0xff4d6d, 0.02);
    for (const s of [-1, 1]) PLC_window(R, 'f', s * 4.8, 0.95, 5.2, 1.8, 0xd8dde2);
    // counter and stools
    PLC_counter(R, -0.6, 2.6, 8, 0.7, Math.PI, 'panel', 0xb8322a, 'gloss', 0xeae6dc, true);
    k.box('chrome', -0.6, 0.52, 2.25, 8, 0.06, 0.02, 0xd8dde2);
    for (const x of [-4.0, -2.9, -1.8, 0.6, 1.7, 2.8]) {
      k.add(PLC_G.cyl, 'chrome', x, 0, 1.85, 0.4, 0.03, 0.4, { c: 0xd8dde2 });
      k.add(PLC_G.cyl8, 'chrome', x, 0, 1.85, 0.07, 0.7, 0.07, { c: 0xd8dde2 });
      k.add(PLC_G.cyl, 'leather', x, 0.7, 1.85, 0.42, 0.1, 0.42, { c: 0xc0392b });
      k.add(PLC_G.cyl, 'chrome', x, 0.68, 1.85, 0.44, 0.03, 0.44, { c: 0xd8dde2 });
      addCol({ cx: R.ox + x, cz: R.oz + 1.85, r: 0.22, y1: 0.8, noCam: true });
    }
    // back bar
    PLC_wbox(R, 'metal', 'b', -0.6, 0, 9, 0.92, 0.6, 0xc9ced3);
    PLC_wbox(R, 'gloss', 'b', -0.6, 0.92, 9.05, 0.04, 0.62, 0xeae6dc);
    PLC_solidW(R, 'b', -0.6, 9, 0.62, 1.0);
    const bar = (a, out) => PLC_wp(R, 'b', a, out);
    let [bx, bz] = bar(-4.0, 0.3);
    k.box('gloss', bx, 0.96, bz, 0.55, 0.5, 0.4, 0x1d1f22);
    k.box('chrome', bx, 1.1, bz - 0.21, 0.4, 0.12, 0.05, 0xd8dde2);
    for (let i = 0; i < 4; i++)
      k.add(PLC_G.cyl8, 'satin', bx - 0.4 - i * 0.11, 0.96, bz + 0.05, 0.08, 0.1, 0.08, { c: 0xf4f1ea });
    [bx, bz] = bar(-2.6, 0.3);
    for (let i = 0; i < 3; i++) {
      k.box('chrome', bx - 0.25 + i * 0.25, 0.96, bz, 0.18, 0.45, 0.22, 0xd8dde2);
      k.add(PLC_G.cyl8, 'chrome', bx - 0.25 + i * 0.25, 1.06, bz - 0.12, 0.1, 0.2, 0.1, { c: 0xd8dde2 });
    }
    [bx, bz] = bar(1.2, 0.3);
    k.add(PLC_G.cyl, 'chrome', bx, 0.96, bz, 0.5, 0.03, 0.5, { c: 0xd8dde2 });
    k.add(PLC_G.cyl, 'paint', bx, 0.99, bz, 0.36, 0.14, 0.36, { c: 0xf2d6a2 });
    k.add(PLC_G.cyl, 'paint', bx, 1.13, bz, 0.37, 0.02, 0.37, { c: 0xc0392b });
    k.add(PLC_G.dome, 'glass', bx, 0.99, bz, 0.48, 0.5, 0.48);
    [bx, bz] = bar(3.0, 0.3);
    k.box('chrome', bx, 0.96, bz, 0.8, 0.6, 0.4, 0xd8dde2);
    for (let i = 0; i < 4; i++)
      k.box(
        'emit',
        bx - 0.3 + i * 0.2,
        1.4,
        bz - 0.21,
        0.14,
        0.1,
        0.01,
        pick([0xff4d6d, 0xffd23f, 0x2fa84f, 0x3fa9ff]),
      );
    PLC_menu(R, 'b', -0.6, 2.55, 2.6, 'MENU', FOOD.diner);
    PLC_sign(R, 'b', 4.9, 2.55, 2.4, p.name, '#b8322a', '#fff4dc', 'BURGERS · SHAKES · FRIES');
    PLC_sign(R, 'b', -5.6, 2.55, 2.0, 'OPEN LATE', '#1d1f22', '#ff6f91');
    // booths
    for (const s of [-1, 1])
      for (const zc of [-3.9, -1.1, 1.7]) {
        const tx = s * (hw - 0.85);
        k.box('gloss', tx, 0.72, zc, 1.3, 0.04, 0.8, 0xeae6dc);
        k.box('chrome', tx, 0.7, zc, 1.32, 0.03, 0.82, 0xd8dde2);
        k.add(PLC_G.cyl, 'chrome', tx, 0, zc, 0.12, 0.72, 0.12, { c: 0xd8dde2 });
        k.add(PLC_G.cyl, 'chrome', tx, 0, zc, 0.5, 0.03, 0.5, { c: 0xd8dde2 });
        for (const d of [-1, 1]) {
          const bz2 = zc + d * 0.95,
            bkz = zc + d * 1.22,
            bxc = s * (hw - 0.75);
          k.box('panel', bxc, 0, bz2, 1.5, 0.3, 0.5, 0x8a231d, { tile: 1 });
          k.box('leather', bxc, 0.3, bz2, 1.5, 0.15, 0.5, 0xc0392b);
          k.box('leather', bxc, 0.3, bkz, 1.5, 0.85, 0.16, 0xc0392b);
          k.box('chrome', bxc, 1.15, bkz, 1.52, 0.04, 0.18, 0xd8dde2);
        }
        const ix = tx + s * 0.45;
        k.box('chrome', ix, 0.76, zc - 0.15, 0.08, 0.13, 0.12, 0xd8dde2);
        k.add(PLC_G.cyl8, 'gloss', ix, 0.76, zc + 0.05, 0.05, 0.17, 0.05, { c: 0xc0392b });
        k.add(PLC_G.cyl8, 'gloss', ix, 0.76, zc + 0.13, 0.05, 0.17, 0.05, { c: 0xf2c230 });
        PLC_blob(R, s * (hw - 0.8), zc, 2.0, 3.0, 0.8);
        PLC_solid(R, s * (hw - 0.78), zc, 1.56, 2.6, 1.2);
        PLC_pendant(R, s * (hw - 1.0), zc, 2.6, 0xb8322a);
      }
    // jukebox
    const jx = hw - 0.9,
      jz = hd - 0.7,
      jr = -Math.PI / 2 - 0.6;
    k.box('wood', jx, 0, jz, 0.9, 1.25, 0.55, 0x6b3a1e, { ry: jr, tile: 1 });
    k.add(PLC_G.sph, 'gloss', jx, 1.25, jz, 0.9, 0.55, 0.55, { ry: jr, c: 0xffb347 });
    const JL = PLC_L(jx, jz, jr);
    for (let i = 0; i < 5; i++) {
      const [ex, ez] = JL(-0.32 + i * 0.16, 0.28);
      k.box('emit', ex, 0.15, ez, 0.07, 1.05, 0.02, [0xff4d6d, 0xffb347, 0xffe45c, 0x5dffb0, 0x3fa9ff][i], {
        ry: jr,
      });
    }
    PLC_solid(R, jx, jz, 0.9, 0.9, 1.6);
    PLC_plant(R, -hw + 0.7, hd - 0.7, 1.1, true);
    PLC_downlight(R, -3.5, 2.6);
    PLC_downlight(R, -0.6, 2.6);
    PLC_downlight(R, 2.4, 2.6);
    PLC_downlight(R, 0, -2.6);
    PLC_downlight(R, 0, 0);
    PLC_clerk(R, 0.2, 3.45, Math.PI);
    if (Q().peds > 10) {
      PLC_person(R, -(hw - 0.75), -1.1 - 0.95, 0, 'sit', 0.0);
      PLC_person(R, hw - 0.75, -3.9 + 0.95, Math.PI, 'sit', 0.0);
    }
    R.counter = { x: R.ox - 0.6, z: R.oz + 1.6 };
    R.light = { x: 0, z: 0, i: 1.4, dist: 24, decay: 1.15 };
    return R;
  },

  pizza(p) {
    const R = PLC_room(p, 12, 10, 3.8),
      k = R.k,
      hw = 6,
      hd = 5;
    PLC_shell(R, {
      floor: 'terra',
      ftile: 1.6,
      fc: 0xffffff,
      wc: 0xf2e2c4,
      wallMk: { b: 'brick' },
      wallC: { b: 0xffffff },
      wallTile: { b: 0.9 },
      wainSkip: { b: true },
      wain: { mk: 'panel', c: 0x6b4428, h: 1.0, rail: 0x4a2f1c, railMk: 'wood' },
      skirt: 0x4a2f1c,
      cc: 0xefe6d6,
    });
    PLC_door(R, true);
    for (const z of [-3.6, -1.2, 1.2, 3.6])
      k.box('wood', 0, R.H - 0.22, z, 12, 0.22, 0.2, 0x4a2f1c, { tile: 1 });
    for (const s of [-1, 1]) PLC_window(R, 'f', s * 3.6, 0.9, 3.2, 1.8, 0x4a2f1c);
    // counter with a pizza display
    PLC_counter(R, 0.8, 1.9, 4.6, 0.75, Math.PI, 'panel', 0x7a4a2a, 'marble', 0x3a3634, -1.5);
    k.box('glass', 0.3, 1.05, 1.95, 1.6, 0.34, 0.55, 0xffffff);
    for (let i = 0; i < 3; i++) {
      const px = -0.2 + i * 0.5;
      k.add(PLC_G.cyl, 'metal', px, 1.05, 1.95, 0.46, 0.012, 0.46, { c: 0xcfd4d8 });
      k.add(PLC_G.cyl, 'pizza', px, 1.062, 1.95, 0.42, 0.02, 0.42, { ry: i });
    }
    // wood-fired oven
    const oz = hd - 0.85;
    k.box('brick', 0, 0, oz, 2.2, 1.0, 1.5, 0xffffff, { tile: 0.9 });
    k.add(PLC_G.dome, 'brick', 0, 1.0, oz, 2.0, 1.6, 1.4, { tile: 0.9 });
    k.box('paint', 0, 1.0, oz - 0.72, 0.84, 0.55, 0.1, 0x140c08);
    k.box('brick', 0, 1.55, oz - 0.72, 1.0, 0.14, 0.16, 0xffffff, { tile: 0.9 });
    k.box('marble', 0, 0.94, oz - 0.95, 2.3, 0.06, 0.4, 0x3a3634, { tile: 1.2 });
    k.add(PLC_G.cyl, 'brick', 0, 1.6, oz + 0.1, 0.55, R.H - 1.6, 0.55, { tile: 0.9 });
    const fire = new THREE.Mesh(
      PLC_G.plane,
      new THREE.MeshBasicMaterial({ color: 0xff8a3a, toneMapped: false }),
    );
    fire.position.set(0, 1.27, oz - 0.778);
    fire.rotation.y = Math.PI;
    fire.scale.set(0.7, 0.4, 1);
    R.g.add(fire);
    R.fire = fire.material;
    PLC_pool(k, -1.4, oz - 2.2, 1.4, oz - 0.6, 0x2a1406);
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 4 - r; i++)
        k.add(
          PLC_G.cyl8,
          'wood',
          1.4,
          0.09 + r * 0.16,
          hd - 0.85 + (i - 1.5 + r * 0.5) * 0.17,
          0.16,
          0.7,
          0.16,
          { rz: -Math.PI / 2, c: 0x6b4a2e },
        );
    k.box('wood', -1.5, 0, hd - 0.12, 0.25, 1.7, 0.03, 0x9a6a3a, { rx: 0.12 });
    PLC_solid(R, 0.2, oz, 2.8, 1.6, 2.2);
    PLC_menu(R, 'b', -3.6, 2.3, 2.2, 'MENU', FOOD.pizza, '#2a1d14');
    PLC_sign(R, 'b', 3.6, 2.75, 2.2, p.name, '#1e5a35', '#fff3dc', 'WOOD-FIRED PIZZA');
    for (const y of [1.25, 1.75]) {
      PLC_wbox(R, 'wood', 'b', 3.6, y, 2.0, 0.04, 0.3, 0x4a2f1c, 0, { tile: 1 });
      for (let i = 0; i < 7; i++) {
        const [jx, jz] = PLC_wp(R, 'b', 2.8 + i * 0.27, 0.15);
        if (i % 2)
          k.add(PLC_G.cyl8, 'metal', jx, y + 0.04, jz, 0.15, 0.2, 0.15, {
            c: pick([0xc0392b, 0x2fa84f, 0xf2c230]),
          });
        else {
          k.add(PLC_G.cyl8, 'glass', jx, y + 0.04, jz, 0.14, 0.24, 0.14);
          k.add(PLC_G.cyl8, 'gloss', jx, y + 0.04, jz, 0.12, 0.16, 0.12, {
            c: pick([0x9e2a22, 0x6b8e23, 0xe0b040]),
          });
        }
      }
    }
    // tables with gingham cloths
    for (const s of [-1, 1])
      for (const z of [-2.6, 0.0]) {
        const tx = s * 3.9;
        k.box('gingham', tx, 0.72, z, 0.88, 0.03, 0.88, 0xffffff, { tile: 0.3 });
        k.box('gingham', tx, 0.5, z, 0.9, 0.22, 0.9, 0xffffff, { tile: 0.3 });
        k.add(PLC_G.cyl8, 'wood', tx, 0, z, 0.1, 0.5, 0.1, { c: 0x3a2a1e });
        k.add(PLC_G.cyl8, 'gloss', tx, 0.75, z, 0.07, 0.22, 0.07, { c: 0x2e6b3a });
        k.add(PLC_G.sph, 'emit', tx, 0.99, z, 0.025, 0.05, 0.025, { c: 0xffc46b });
        PLC_solid(R, tx, z, 0.9, 0.9, 0.78);
        PLC_blob(R, tx, z, 1.4, 2.2, 0.7);
        PLC_chair(R, tx, z - 0.65, 0, 0x6b4428, 0x4a2f1c);
        PLC_chair(R, tx, z + 0.65, Math.PI, 0x6b4428, 0x4a2f1c);
        PLC_pendant(R, tx, z, 2.3, 0x2d4a2f);
      }
    PLC_plant(R, -hw + 0.6, -hd + 0.7, 1.0, true);
    PLC_plant(R, hw - 0.6, -hd + 0.7, 1.0, true);
    PLC_downlight(R, 0.8, 1.9);
    PLC_downlight(R, 0, -2.5);
    PLC_clerk(R, 2.2, 2.75, Math.PI);
    if (Q().peds > 10) {
      PLC_person(R, -3.9, -0.65, 0, 'sit', 0.0);
      PLC_person(R, 3.9, -2.6 + 0.65, Math.PI, 'sit', 0.0);
    }
    R.counter = { x: R.ox + 2.3, z: R.oz + 0.95 };
    R.light = { x: 0, z: 0, i: 1.4, dist: 20, decay: 1.15 };
    return R;
  },

  cars(p) {
    return PLC_showroom(p, 'cars');
  },
  boats(p) {
    return PLC_showroom(p, 'boats');
  },
  planes(p) {
    return PLC_showroom(p, 'planes');
  },
  home(p) {
    return PLC_home(p);
  },
};

/* vehicle showrooms: cars, boats and aircraft share a layout with a turntable in the middle */
function PLC_showroom(p, t) {
  const S3 = {
    cars: { W: 28, D: 22, H: 6, r: 4.2 },
    boats: { W: 20, D: 16, H: 5, r: 4.4 },
    planes: { W: 30, D: 26, H: 8, r: 7.3 },
  }[t];
  const R = PLC_room(p, S3.W, S3.D, S3.H),
    k = R.k,
    hw = S3.W / 2,
    hd = S3.D / 2,
    H = S3.H;
  if (t === 'cars')
    PLC_shell(R, {
      floor: 'bigtile',
      ftile: 2.4,
      fc: 0xf2f2f2,
      wc: 0xe9ebec,
      wallC: { b: 0x30353c },
      cc: 0xf7f7f5,
      skirt: 0x30353c,
    });
  else if (t === 'boats')
    PLC_shell(R, {
      floor: 'fwood',
      ftile: 1.4,
      fc: 0xd9b48a,
      wc: 0xf4f6f8,
      wain: { mk: 'panel', c: 0x1f3a5f, h: 1.2, rail: 0xffffff },
      cc: 0xf7f7f5,
      skirt: 0x1f3a5f,
    });
  else
    PLC_shell(R, {
      floor: 'concrete',
      ftile: 4,
      fc: 0xc4c7ca,
      wall: 'corr',
      wtile: 1.2,
      wc: 0xdfe2e5,
      wallC: { b: 0xc9ccd0 },
      ceil: 'corr',
      ctile: 1.5,
      cc: 0x9aa0a6,
      skirt: 0x3b4148,
    });
  PLC_door(R, true);
  const glazeH = t === 'cars' ? 4.8 : t === 'boats' ? 3.4 : 6.0;
  for (const s of [-1, 1]) {
    const w = hw - 2.2;
    PLC_window(
      R,
      'f',
      s * (1.6 + w / 2),
      t === 'boats' ? 0.5 : 0.15,
      w,
      glazeH,
      t === 'boats' ? 0xffffff : 0x30353c,
    );
  }
  PLC_turntable(R, S3.r, 0.5);
  // ceiling lights
  if (t === 'planes') {
    for (const z of [-9, -3, 3, 9]) k.box('metal', 0, H - 0.5, z, S3.W, 0.5, 0.25, 0x5b6168);
    for (const x of [-9, 0, 9])
      for (const z of [-6, 0, 6]) {
        k.add(PLC_G.cone, 'satin', x, H - 1.6, z, 1.0, 0.5, 1.0, { c: 0x3b4148 });
        k.add(PLC_G.cyl, 'emit', x, H - 1.61, z, 0.8, 0.02, 0.8, { c: 0xf6f8ff });
        k.add(PLC_G.cyl8, 'paint', x, H - 1.1, z, 0.03, 0.6, 0.03, { c: 0x222222 });
      }
    // painted safety lines
    const ly = 0.004,
      Y = 0xf2c230;
    for (const s of [-1, 1]) {
      k.box('paint', s * 8.4, 0, 0.5, 0.14, ly, 16.8, Y);
      k.box('paint', 0, 0, 0.5 + s * 8.4, 16.8, ly, 0.14, Y);
      k.box('paint', s * 1.8, 0, -hd + 2.6, 0.12, ly, 5, Y);
    }
  } else {
    for (let x = -hw + 4; x < hw - 2; x += 5)
      for (let z = -hd + 3.5; z < hd - 2; z += 4.5) {
        k.box('paint', x, H - 0.04, z, 2.5, 0.04, 0.6, 0xf4f4f2);
        k.box('emit', x, H - 0.05, z, 2.4, 0.02, 0.5, 0xf6f8ff);
      }
  }
  // sales desk at the front right, the agent behind it
  const dx = hw - 5.5,
    dz = -hd + 4.2;
  PLC_desk(R, dx, dz);
  PLC_clerk(R, dx, dz + 0.9, Math.PI);
  PLC_plant(R, hw - 0.8, -hd + 0.8, 1.2, true);
  PLC_plant(R, -hw + 0.8, -hd + 0.8, 1.2, true);
  PLC_plant(R, -hw + 0.8, hd - 0.8, 1.2, true);
  // waiting area at the front left
  PLC_sofa(R, -hw + 4.5, -hd + 2.0, 0, 2.4, t === 'boats' ? 0x1f3a5f : 0x5c6670);
  PLC_table(R, 'wood', -hw + 4.5, -hd + 3.3, 1.2, 0.6, 0.4, 0x2b2118);
  k.box('carpet', -hw + 4.5, 0, -hd + 2.8, 3.4, 0.012, 2.4, 0x8d8d88, { tile: 1 });
  if (t === 'cars') {
    PLC_sign(R, 'b', 0, 3.9, 7, p.name, '#30353c', '#ffffff', 'NEW & PRE-OWNED · MOTORBIKES');
    // wheels on the wall
    for (const a of [-2, 0.2, 2.4]) {
      const [wx, wz] = PLC_wp(R, 'l', a, 0.2);
      k.add(PLC_G.ring, 'gloss', wx, 1.6, wz, 0.75, 0.75, 1.6, { ry: Math.PI / 2, c: 0x1a1a1a });
      k.add(PLC_G.cyl, 'chrome', wx - 0.03, 1.6, wz, 0.5, 0.12, 0.5, { rz: -Math.PI / 2, c: 0xd8dde2 });
      PLC_wbox(R, 'metal', 'l', a, 1.1, 0.6, 0.04, 0.3, 0x30353c);
    }
    PLC_art(R, 'r', -1, 3.2, 3.4, 2.1, 0, 0x30353c);
    PLC_art(R, 'r', 5, 3.2, 3.4, 2.1, 3, 0x30353c);
    // two cars and a bike on show
    if (typeof Vehicle === 'function') {
      const cars = SHOP_CARS.filter((id) => VDEFS[id].kind === 'car').sort(
          (a, b) => VDEFS[a].price - VDEFS[b].price,
        ),
        bikes = SHOP_CARS.filter((id) => VDEFS[id].kind === 'bike');
      const show = [
        [cars[cars.length - 1], -8.5, 4.0, 0.6],
        [cars[cars.length - 2], 8.5, 4.0, -0.6],
        [bikes[0], -9.0, -4.2, 1.1],
      ];
      for (const [id, x, z, ry] of show) {
        if (!id) continue;
        k.box('gloss', x, 0, z, 6.2, 0.08, 3.4, 0xf4f4f4, { ry });
        const v = new Vehicle(id, 0, 0, 0, { color: pick(PAINTS) });
        v.remove();
        v.root.position.set(x, 0.08, z);
        v.root.rotation.y = ry + Math.PI / 2;
        R.g.add(v.root);
        PLC_blob(R, x, z, 4.4, 4.4, 0.9);
        addCol({ cx: R.ox + x, cz: R.oz + z, r: 2.6, y1: 1.3, noCam: true });
        PLC_downlight(R, x, z);
      }
    }
  } else if (t === 'boats') {
    PLC_sign(R, 'b', 3, 3.6, 4.4, p.name, '#1f3a5f', '#ffffff', 'BOATS · JET SKIS · MOORINGS');
    // cradle on the turntable
    for (const cz of [-1.0, 1.0]) R.ttKit.box('wood', 0, 0.15, cz, 1.3, 0.3, 0.3, 0x6b4a2e, { tile: 1 });
    R.ttY = 0.75;
    // life rings, a ship's wheel, oars, rope and bunting
    for (const a of [-3.5, 3.5]) {
      const [lx, lz] = PLC_wp(R, 'l', a, 0.12);
      k.add(PLC_G.ring, 'gloss', lx, 2.4, lz, 0.8, 0.8, 0.8, { ry: Math.PI / 2, c: 0xe0392b });
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI * 2 + Math.PI / 4;
        k.box(
          'gloss',
          lx + 0.02,
          2.4 + Math.sin(an) * 0.4 - 0.06,
          lz + Math.cos(an) * 0.4,
          0.12,
          0.12,
          0.14,
          0xffffff,
          { rx: -an },
        );
      }
    }
    const [sx, sz] = PLC_wp(R, 'b', -5.5, 0.1);
    k.add(PLC_G.hoop, 'wood', sx, 2.6, sz, 1.3, 1.3, 3.0, { c: 0x7a4a2a });
    k.add(PLC_G.cyl, 'wood', sx, 2.6, sz - 0.08, 0.22, 0.14, 0.22, { rx: Math.PI / 2, c: 0x5a3a22 });
    for (let i = 0; i < 4; i++)
      k.add(PLC_G.sph, 'wood', sx, 2.6, sz, 0.07, 1.75, 0.07, { rz: (i * Math.PI) / 4, c: 0x7a4a2a });
    for (const s of [-1, 1]) {
      const [ox2, oz2] = PLC_wp(R, 'r', 2.5, 0.12);
      k.add(PLC_G.sph, 'wood', ox2, 2.6, oz2, 0.06, 2.6, 0.06, { rx: s * 0.6, c: 0xb07a4a });
      k.box('wood', ox2, 2.6 + 1.05, oz2 + s * 0.71, 0.03, 0.5, 0.18, 0xb07a4a, { rx: s * 0.6 });
    }
    for (let i = 0; i < 4; i++)
      k.add(PLC_G.ring, 'fabric', hw - 1.2, 0.05 + i * 0.09, hd - 1.2, 0.7 - i * 0.05, 0.7 - i * 0.05, 0.7, {
        rx: Math.PI / 2,
        c: 0xc8b48a,
      });
    PLC_solid(R, hw - 1.2, hd - 1.2, 0.8, 0.8, 0.4);
    for (const bz of [1.0, 5.0]) {
      PLC_rod(R, 'paint', -hw, H - 0.4, bz, hw, H - 0.4, bz, 0.01, 0x333333);
      for (let x = -hw + 0.4, i = 0; x < hw - 0.4; x += 0.55, i++) {
        const c = [0xe0392b, 0xffffff, 0x1f6fd2, 0xf2c230][i % 4];
        for (const n of [-1, 1])
          k.quad(
            'paint',
            [x, H - 0.4, bz],
            [x + 0.3, H - 0.4, bz],
            [x + 0.15, H - 0.72, bz],
            [x + 0.15, H - 0.72, bz],
            { n: [0, 0, n], c },
          );
      }
    }
    // a model yacht
    PLC_wbox(R, 'wood', 'b', 3, 1.4, 1.6, 0.05, 0.4, 0x5a3a22, 0, { tile: 1 });
    const [mx, mz] = PLC_wp(R, 'b', 3, 0.2);
    k.add(PLC_G.sph, 'gloss', mx, 1.55, mz, 1.0, 0.2, 0.22, { c: 0xffffff });
    k.add(PLC_G.cyl8, 'wood', mx, 1.55, mz, 0.02, 0.9, 0.02, { c: 0x7a4a2a });
    for (const n of [-1, 1])
      k.quad(
        'fabric',
        [mx + 0.05, 1.7, mz],
        [mx + 0.4, 1.7, mz],
        [mx + 0.05, 2.4, mz],
        [mx + 0.05, 2.4, mz],
        { n: [0, 0, n], c: 0xf6f2ea },
      );
  } else {
    PLC_sign(R, 'b', 0, 5.4, 8, p.name, '#3b4148', '#ffffff', 'AIRCRAFT SALES · FLIGHT SCHOOL');
    // propeller on the back wall
    const [px, pz] = PLC_wp(R, 'b', -9, 0.15);
    k.add(PLC_G.cyl, 'chrome', px, 3.6, pz, 0.4, 0.25, 0.4, { rx: Math.PI / 2, c: 0xd8dde2 });
    for (let i = 0; i < 3; i++)
      k.add(PLC_G.sph, 'satin', px, 3.6, pz - 0.1, 0.28, 3.4, 0.06, {
        rz: (i * Math.PI * 2) / 3,
        c: 0x2a2d31,
      });
    // tool chests and fuel drums
    for (let i = 0; i < 3; i++) {
      PLC_wbox(R, 'gloss', 'r', 3 + i * 1.3, 0, 1.2, 1.1, 0.6, 0xc0392b);
      for (let j = 0; j < 4; j++)
        PLC_wbox(R, 'chrome', 'r', 3 + i * 1.3, 0.2 + j * 0.24, 0.8, 0.02, 0.02, 0xd8dde2, 0.6);
    }
    PLC_solidW(R, 'r', 4.3, 3.9, 0.62, 1.1);
    for (let i = 0; i < 4; i++)
      k.add(
        PLC_G.cyl,
        'gloss',
        hw - 1.2 - (i % 2) * 0.65,
        0,
        hd - 1.4 - Math.floor(i / 2) * 0.65,
        0.6,
        0.9,
        0.6,
        { c: 0x2d6cdf },
      );
    PLC_solid(R, hw - 1.5, hd - 1.7, 1.3, 1.3, 0.9);
    PLC_art(R, 'l', 0, 4.2, 4.0, 2.4, 0, 0x3b4148);
  }
  PLC_wallWash(R, 'b', -hw + 3, hw - 3, 4.5, 0x1c1812);
  R.counter = { x: R.ox + dx, z: R.oz + dz - 1.6 };
  R.spots = [
    [0, 0.5 - S3.r - 0.9],
    [-S3.r - 0.9, 0.5],
    [S3.r + 0.9, 0.5],
  ];
  R.light = { x: 0, z: 0, i: t === 'planes' ? 1.7 : 1.55, dist: Math.max(S3.W, S3.D) * 1.6, decay: 1.0 };
  return R;
}

/* homes: open-plan living room, kitchen, dining and bedroom; nicer homes get nicer finishes */
function PLC_home(p) {
  const V = {
    apt: {
      W: 14,
      D: 12,
      H: 3.2,
      floor: 'fwood',
      fc: 0xf2e4cc,
      wc: 0xefe9df,
      acc: 0x8fa9a3,
      sofa: 0x5d6d7e,
      duvet: 0xe8e2d6,
      head: 0x6b7f8f,
      cab: 0xf4f2ee,
      rug: 0x8c8378,
    },
    house: {
      W: 16,
      D: 13,
      H: 3.4,
      floor: 'fwood',
      fc: 0xb98a5e,
      wc: 0xe9e2d4,
      acc: 0x6f8f8a,
      sofa: 0x8a5a44,
      duvet: 0xdcd3c3,
      head: 0x4f5d55,
      cab: 0x5f6f66,
      rug: 0xb5a58c,
    },
    penthouse: {
      W: 20,
      D: 15,
      H: 3.8,
      floor: 'marble',
      fc: 0xffffff,
      wc: 0xf1f0ed,
      acc: 0x2f3440,
      sofa: 0xdedad2,
      duvet: 0xf2f0ec,
      head: 0x2f3440,
      cab: 0x2a2d31,
      rug: 0x6e6a64,
      luxe: true,
    },
    villa: {
      W: 20,
      D: 15,
      H: 3.8,
      floor: 'bigtile',
      fc: 0xf3eadb,
      wc: 0xf7f2e8,
      acc: 0xc98b5b,
      sofa: 0xf0ebe0,
      duvet: 0xf4efe6,
      head: 0xa8774f,
      cab: 0xe9e1d2,
      rug: 0xc9b89a,
      luxe: true,
    },
  }[p.id] || {
    W: 14,
    D: 12,
    H: 3.2,
    floor: 'fwood',
    fc: 0xf2e4cc,
    wc: 0xefe9df,
    acc: 0x8fa9a3,
    sofa: 0x5d6d7e,
    duvet: 0xe8e2d6,
    head: 0x6b7f8f,
    cab: 0xf4f2ee,
    rug: 0x8c8378,
  };
  const R = PLC_room(p, V.W, V.D, V.H),
    k = R.k,
    hw = V.W / 2,
    hd = V.D / 2,
    H = V.H;
  PLC_shell(R, {
    floor: V.floor,
    ftile: V.floor === 'fwood' ? 1.6 : 2.4,
    fc: V.fc,
    wc: V.wc,
    wallC: { l: V.acc },
    skirt: 0xf6f4ef,
    crown: V.luxe ? 0xf6f4ef : undefined,
  });
  PLC_door(R, false);
  // kitchen along the right wall
  const ka = -hd + 2.4,
    kl = 3.6,
    top = V.luxe ? 'marble' : 'wood';
  PLC_wbox(R, 'satin', 'r', ka, 0.08, kl, 0.82, 0.62, V.cab);
  PLC_wbox(R, 'paint', 'r', ka, 0, kl, 0.08, 0.56, 0x2a2a2a);
  PLC_wbox(R, top, 'r', ka, 0.9, kl + 0.04, 0.05, 0.66, V.luxe ? 0xffffff : 0xb98a5e, 0, { tile: 1.2 });
  PLC_wbox(R, 'subway', 'r', ka, 0.95, kl, 0.55, 0.012, 0xffffff, 0, { tile: 0.6 });
  PLC_wbox(R, 'satin', 'r', ka, 1.5, kl, 0.7, 0.36, V.cab);
  for (let i = 0; i <= 6; i++) {
    PLC_wbox(R, 'paint', 'r', ka - kl / 2 + i * (kl / 6), 0.12, 0.012, 0.76, 0.01, 0x333333, 0.62);
    PLC_wbox(R, 'paint', 'r', ka - kl / 2 + i * (kl / 6), 1.52, 0.012, 0.66, 0.01, 0x333333, 0.36);
  }
  for (let i = 0; i < 6; i++) {
    PLC_wbox(R, 'chrome', 'r', ka - kl / 2 + (i + 0.5) * (kl / 6), 0.78, 0.16, 0.02, 0.025, 0xd8dde2, 0.62);
    PLC_wbox(R, 'chrome', 'r', ka - kl / 2 + (i + 0.5) * (kl / 6), 1.56, 0.16, 0.02, 0.025, 0xd8dde2, 0.36);
  }
  const [sx, sz] = PLC_wp(R, 'r', ka - 1.0, 0.32);
  k.box('chrome', sx, 0.95, sz, 0.42, 0.012, 0.6, 0x8d949b, { ry: -Math.PI / 2 });
  const [tx2, tz2] = PLC_wp(R, 'r', ka - 1.0, 0.06);
  k.add(PLC_G.cyl8, 'chrome', tx2, 0.95, tz2, 0.04, 0.32, 0.04, { c: 0xd8dde2 });
  k.box('chrome', tx2 - 0.1, 1.25, tz2, 0.2, 0.03, 0.03, 0xd8dde2);
  const [cx, cz] = PLC_wp(R, 'r', ka + 0.9, 0.33);
  k.box('gloss', cx, 0.95, cz, 0.58, 0.012, 0.6, 0x111111, { ry: -Math.PI / 2 });
  for (const [bx, bz] of [
    [-0.14, -0.13],
    [0.14, -0.13],
    [-0.14, 0.13],
    [0.14, 0.13],
  ])
    k.add(PLC_G.hoop, 'metal', cx + bx, 0.965, cz + bz, 0.16, 0.16, 0.16, { rx: Math.PI / 2, c: 0x555555 });
  PLC_wbox(R, 'chrome', 'r', ka + 0.9, 1.38, 0.7, 0.12, 0.5, 0xc9ced3);
  PLC_wbox(R, 'chrome', 'r', ka + kl / 2 + 0.45, 0, 0.85, 1.95, 0.72, 0xc9ced3);
  PLC_wbox(R, 'paint', 'r', ka + kl / 2 + 0.45, 1.25, 0.85, 0.01, 0.01, 0x555555, 0.72);
  PLC_wbox(R, 'chrome', 'r', ka + kl / 2 + 0.15, 0.7, 0.03, 0.4, 0.04, 0xeeeeee, 0.72);
  PLC_wbox(R, 'chrome', 'r', ka + kl / 2 + 0.15, 1.35, 0.03, 0.4, 0.04, 0xeeeeee, 0.72);
  for (let i = 0; i < 3; i++) {
    const [fx, fz] = PLC_wp(R, 'r', ka + 0.3 + i * 0.12, 0.2);
    k.add(PLC_G.cyl8, 'satin', fx, 0.95, fz, 0.1, 0.14, 0.1, { c: [0xf4f1ea, 0xc0392b, 0x2d6cdf][i] });
  }
  PLC_solidW(R, 'r', ka + 0.45, kl + 0.9, 0.74, 1.95);
  PLC_blob(R, hw - 0.6, ka + 0.45, 1.8, kl + 1.6, 0.6);
  R.fridge = { x: R.ox + hw - 1.3, z: R.oz + ka + kl / 2 + 0.45 };
  // dining table
  const dx = hw - 2.6,
    dz = -hd + 2.5;
  PLC_table(R, 'wood', dx, dz, 0.9, 1.5, 0.75, V.luxe ? 0x2b2118 : 0xc49a6c);
  for (const s of [-1, 1])
    for (const z of [-0.38, 0.38])
      PLC_chair(R, dx + s * 0.72, dz + z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0xe9e1d2, 0x3a2a1e);
  k.add(PLC_G.cyl, 'satin', dx, 0.75, dz, 0.34, 0.08, 0.34, { c: 0xf4f1ea });
  for (let i = 0; i < 4; i++)
    k.add(PLC_G.sph, 'gloss', dx + PLC_rr(-0.07, 0.07), 0.83, dz + PLC_rr(-0.07, 0.07), 0.09, 0.09, 0.09, {
      c: pick([0xff8a3a, 0xffd23f, 0x8bc34a, 0xd62f3f]),
    });
  PLC_pendant(R, dx, dz, H - 1.25, V.luxe ? 0x2f3440 : 0xd9c4a5);
  // living room: TV wall, sofa, coffee table, rug, lamp
  const la = -hd + 3.4;
  PLC_wbox(R, 'wood', 'l', la, 0, 2.3, 0.48, 0.45, 0x3a2a1e, 0, { tile: 1 });
  PLC_solidW(R, 'l', la, 2.3, 0.46, 0.5);
  PLC_wbox(R, 'gloss', 'l', la, 0.95, 1.7, 0.96, 0.05, 0x111111, 0.02);
  PLC_wpic(R, 'screen', 'l', la, 1.43, 1.6, 0.88, 0.072);
  PLC_wbox(R, 'gloss', 'l', la, 0.5, 1.0, 0.08, 0.1, 0x1a1a1a, 0.18);
  for (let i = 0; i < 3; i++) {
    const [bx, bz] = PLC_wp(R, 'l', la + 0.8 + i * 0.04, 0.22);
    k.box('products', bx, 0.48, bz, 0.25, 0.18 + i * 0.02, 0.04, 0xffffff, {
      ry: Math.PI / 2,
      uv: [i * 0.25, 0.25, i * 0.25 + 0.25, 0.5],
    });
  }
  k.box('carpet', -hw + 3.0, 0, la, 3.4, 0.012, 3.8, V.rug, { tile: 1 });
  PLC_sofa(R, -hw + 4.3, la, -Math.PI / 2, 2.6, V.sofa);
  PLC_table(R, 'wood', -hw + 2.6, la, 0.6, 1.1, 0.4, 0x2b2118);
  k.box('products', -hw + 2.6, 0.4, la - 0.2, 0.22, 0.05, 0.3, 0xffffff, {
    uv: [0.5, 0.5, 0.75, 0.75],
    ry: 0.3,
  });
  k.add(PLC_G.cyl8, 'satin', -hw + 2.6, 0.4, la + 0.25, 0.12, 0.14, 0.12, { c: 0xf4f1ea });
  k.add(PLC_G.sph, 'gloss', -hw + 2.6, 0.6, la + 0.25, 0.22, 0.16, 0.22, { c: 0x3f7f4a });
  const lx = -hw + 4.3,
    lz = la + 1.75;
  k.add(PLC_G.cyl, 'metal', lx, 0, lz, 0.32, 0.03, 0.32, { c: 0x2a2a2a });
  k.add(PLC_G.cyl8, 'metal', lx, 0, lz, 0.03, 1.45, 0.03, { c: 0x2a2a2a });
  k.add(PLC_G.cone, 'satin', lx, 1.42, lz, 0.45, 0.3, 0.45, { c: 0xf3e9d6 });
  k.add(PLC_G.sph, 'emit', lx, 1.5, lz, 0.12, 0.12, 0.12, { c: 0xffd9a0 });
  PLC_pool(k, lx - 1.3, lz - 1.3, lx + 1.3, lz + 1.3, 0x241a0c);
  PLC_solid(R, lx, lz, 0.32, 0.32, 1.7);
  // bedroom corner
  const bx = -hw + 2.6,
    bz = hd - 1.2;
  k.box('wood', bx, 0, bz, 1.9, 0.32, 2.15, 0x5a4030, { tile: 1 });
  k.box('fabric', bx, 0.32, bz, 1.84, 0.22, 2.05, 0xf4f4f2, { tile: 0.5 });
  k.box('fabric', bx, 0.5, bz - 0.32, 1.96, 0.1, 1.5, V.duvet, { tile: 0.5 });
  k.box('fabric', bx, 0.48, bz - 1.04, 1.96, 0.1, 0.08, PLC_tint(V.duvet, 0.9), { tile: 0.5 });
  k.box('fabric', bx, 0.6, bz + 0.2, 1.9, 0.05, 0.25, PLC_tint(V.duvet, 0.92), { tile: 0.5 });
  for (const s of [-0.45, 0.45])
    k.box('fabric', bx + s, 0.54, bz + 0.72, 0.66, 0.16, 0.4, 0xffffff, { tile: 0.5, rx: -0.35 });
  k.box('fabric', bx, 0.2, hd - 0.08, 2.1, 1.15, 0.1, V.head, { tile: 0.5 });
  for (const s of [-1, 1]) {
    const nx = bx + s * 1.3,
      nz = hd - 0.32;
    k.box('wood', nx, 0, nz, 0.5, 0.5, 0.42, 0x5a4030, { tile: 1 });
    k.add(PLC_G.cyl8, 'satin', nx, 0.5, nz, 0.12, 0.3, 0.12, { c: 0xe9e1d2 });
    k.add(PLC_G.cone, 'fabric', nx, 0.78, nz, 0.36, 0.26, 0.36, { c: 0xf3e9d6 });
    k.add(PLC_G.sph, 'emit', nx, 0.84, nz, 0.1, 0.1, 0.1, { c: 0xffd9a0 });
    PLC_wpic(R, 'glow', 'b', nx, 1.15, 1.1, 1.3, 0.01, { c: 0x2a1c0c });
    PLC_solid(R, nx, nz, 0.5, 0.42, 0.55);
  }
  k.box('carpet', bx, 0, bz - 1.4, 2.6, 0.012, 1.4, V.rug, { tile: 1 });
  PLC_blob(R, bx, bz, 2.6, 2.8, 0.9);
  PLC_solid(R, bx, bz - 0.05, 1.96, 2.2, 0.62);
  PLC_art(R, 'b', bx, 1.95, 1.3, 0.75, 1, 0x2b2622);
  R.bed = { x: R.ox + bx, z: R.oz + bz - 1.6 };
  // wardrobe and a long mirror at the back right
  const wa = hw - 1.6;
  PLC_wbox(R, 'wood', 'b', wa, 0, 2.4, 2.25, 0.62, V.luxe ? 0x3a2a1e : 0xe9dcc6, 0, { tile: 1 });
  for (let i = 1; i < 3; i++)
    PLC_wbox(R, 'paint', 'b', wa - 1.2 + i * 0.8, 0.05, 0.012, 2.15, 0.01, 0x333333, 0.62);
  for (let i = 0; i < 3; i++)
    PLC_wbox(R, 'chrome', 'b', wa - 1.2 + i * 0.8 + 0.68, 0.9, 0.025, 0.4, 0.03, 0xd8dde2, 0.62);
  PLC_solidW(R, 'b', wa, 2.4, 0.64, 2.25);
  PLC_blob(R, hw - 1.6, hd - 0.5, 3, 1.4, 0.8);
  PLC_framed(R, 'mirror', 'b', hw - 3.5, 1.1, 0.6, 1.6, 0x2b2622);
  R.wardrobe = { x: R.ox + wa, z: R.oz + hd - 1.5 };
  R.fit = { x: wa, z: hd - 2.1, h: Math.PI, frame: 'body' };
  // bookshelf (or a big window in the nicer homes) between bed and wardrobe
  if (V.luxe) {
    PLC_window(R, 'b', 0.5, 0.15, 3.6, H - 0.6, 0x2b2622);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        PLC_wbox(
          R,
          'fabric',
          'b',
          0.5 + s * (2.1 + i * 0.1),
          0.04,
          0.11,
          H - 0.25,
          0.06,
          0xe9e1d2,
          0.1 + (i % 2) * 0.05,
          { tile: 0.5 },
        );
  } else {
    // every real flat has a window: a wide one on the free stretch of the left wall, between the TV and the
    // bed, with a sill, a rail and full-length curtains drawn back either side
    const wa2 = 1.6,
      ww = 2.6;
    PLC_window(R, 'l', wa2, 0.9, ww, 1.5, 0xf2f2f0, true);
    PLC_wbox(R, 'chrome', 'l', wa2, H - 0.2, ww + 1.4, 0.03, 0.03, 0x5a5a5a, 0.12);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        PLC_wbox(
          R,
          'fabric',
          'l',
          wa2 + s * (ww / 2 + 0.18 + i * 0.12),
          0.04,
          0.13,
          H - 0.28,
          0.06,
          PLC_tint(V.acc, 1.15),
          0.1 + (i % 2) * 0.05,
          { tile: 0.5 },
        );
    const ba = 0.4;
    PLC_wbox(R, 'wood', 'b', ba, 0, 1.6, 1.95, 0.02, 0x4a3426, 0, { tile: 1 });
    for (const s of [-1, 1])
      PLC_wbox(R, 'wood', 'b', ba + s * 0.78, 0, 0.04, 1.95, 0.32, 0x5a4030, 0, { tile: 1 });
    PLC_wbox(R, 'wood', 'b', ba, 1.92, 1.6, 0.04, 0.32, 0x5a4030, 0, { tile: 1 });
    PLC_wbox(R, 'wood', 'b', ba, 0, 1.6, 0.08, 0.32, 0x5a4030, 0, { tile: 1 });
    for (const y of [0.4, 0.85, 1.3]) {
      PLC_wbox(R, 'wood', 'b', ba, y, 1.5, 0.03, 0.3, 0x6b4a36, 0.02, { tile: 1 });
      let a = ba - 0.7;
      while (a < ba + 0.68) {
        const w = PLC_rr(0.03, 0.06),
          h = PLC_rr(0.22, 0.34);
        const [px, pz] = PLC_wp(R, 'b', a + w / 2, 0.2);
        k.box(
          'satin',
          px,
          y + 0.03,
          pz,
          w,
          h,
          0.22,
          pick([0x7a1f1f, 0x1f3a5f, 0x2f5d3a, 0xd9c4a5, 0x30353c, 0xc98b5b]),
          { ry: Math.PI },
        );
        a += w + 0.005;
        if (PLC_r() < 0.08) a += 0.15;
      }
    }
    PLC_solidW(R, 'b', ba, 1.6, 0.34, 1.95);
  }
  if (V.luxe) {
    // a second seating group under the big window, and a sideboard by the door
    k.box('carpet', 0.4, 0, 0.6, 4.2, 0.012, 3.2, V.rug, { tile: 1 });
    PLC_armchair(R, -0.9, 0.6, Math.PI / 2, V.sofa);
    PLC_armchair(R, 1.7, 0.6, -Math.PI / 2, V.sofa);
    k.add(PLC_G.cyl, 'marble', 0.4, 0.36, 0.6, 1.0, 0.05, 1.0, { c: 0xffffff, tile: 1.2 });
    k.add(PLC_G.cyl8, 'gold', 0.4, 0, 0.6, 0.12, 0.36, 0.12, { c: 0xc9a24a });
    k.add(PLC_G.cyl8, 'glass', 0.4, 0.41, 0.6, 0.14, 0.26, 0.14);
    for (let i = 0; i < 7; i++)
      k.add(
        PLC_G.sph,
        'gloss',
        0.4 + PLC_rr(-0.1, 0.1),
        0.72 + PLC_rr(0, 0.1),
        0.6 + PLC_rr(-0.1, 0.1),
        0.1,
        0.1,
        0.1,
        {
          c: pick([0xff8fb0, 0xffffff, 0xffd23f, 0xc77dff]),
        },
      );
    PLC_solid(R, 0.4, 0.6, 0.9, 0.9, 0.41);
    PLC_wbox(R, 'wood', 'f', hw - 3.0, 0, 2.4, 0.8, 0.45, 0x2b2118, 0, { tile: 1 });
    PLC_solidW(R, 'f', hw - 3.0, 2.4, 0.45, 0.8);
    PLC_art(R, 'f', hw - 3.0, 1.75, 1.6, 1.0, 0, 0xc9a24a);
  }
  // windows with curtains on the side walls
  const win = (side, a, w) => {
    PLC_window(R, side, a, 0.9, w, Math.min(1.7, H - 1.3), 0xf6f4ef, true);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        PLC_wbox(
          R,
          'fabric',
          side,
          a + s * (w / 2 + 0.25 + i * 0.1),
          0.05,
          0.11,
          H - 0.35,
          0.05,
          0xe9e1d2,
          0.12 + (i % 2) * 0.05,
          { tile: 0.5 },
        );
    PLC_wbox(R, 'chrome', side, a, H - 0.3, w + 1.0, 0.03, 0.03, 0xd8dde2, 0.15);
  };
  const lA = (-hd + 4.7 + hd - 2.6) / 2;
  win('l', lA, Math.min(2.4, hd - 2.6 - (-hd + 4.7) - 1.2));
  const rA = (ka + kl / 2 + 1.0 + hd - 0.8) / 2;
  win('r', rA, Math.min(2.4, hd - 0.8 - (ka + kl / 2 + 1.0) - 1.2));
  PLC_art(R, 'f', -hw + 2.6, 1.7, 1.4, 0.95, 3, 0x2b2622);
  PLC_plant(R, -hw + 0.6, -hd + 0.7, 1.1, true);
  PLC_plant(R, -hw + 0.55, hd - 2.9, 0.8);
  PLC_fan(R, -hw + 3.2, la, V.luxe);
  // the air conditioner over the bed, the light switch by the door, and outlets by the worktop, the TV and the bed
  PLC_aircon(R, 'l', hd - 1.25);
  PLC_outlet(R, 'f', 0.82, 1.1, true);
  PLC_outlet(R, 'r', ka - 0.25, 1.0);
  PLC_outlet(R, 'l', la + 1.45, 0.28);
  PLC_outlet(R, 'b', bx + 1.75, 0.28);
  PLC_downlight(R, 0, 0);
  PLC_downlight(R, 0, -hd + 2);
  PLC_downlight(R, hw - 1.6, hd - 2.2);
  R.light = { x: 0, z: 0, i: 1.3, dist: Math.max(V.W, V.D) * 1.6, decay: 1.15 };
  return R;
}

function PLC_key(p) {
  return p.type === 'home' ? 'home:' + p.id : p.type + ':' + p.name;
}
function buildRoom(p) {
  const key = PLC_key(p);
  if (ROOMS[key]) return ROOMS[key];
  const R = PLC_BUILD[p.type](p);
  R.k.build(R.g);
  if (R.ttKit) R.ttKit.build(R.tt);
  R.k = R.ttKit = null;
  scene.add(R.g);
  ROOMS[key] = R;
  return R;
}

/* ---------------- staff: greetings, thanks, and turning to look at you ---------------- */
const PLC_TALK = {
  clothes: [
    'Shop assistant',
    (n) => `Hi, welcome to ${n}! The fitting mirror is at the back. Try anything on.`,
    'That really suits you!',
  ],
  barber: ['Barber', () => 'Hey there! Take the free chair when you are ready.', 'Fresh cut. Looking sharp!'],
  mart: ['Cashier', () => 'Hi. Shout if you need anything.', 'Thanks, have a good one.'],
  gas: ['Cashier', () => 'Hi there. Fill up outside, pay in here.', 'Thanks. Drive safe out there.'],
  diner: ['Server', (n) => `Welcome to ${n}! Order at the counter, hon.`, 'Coming right up!'],
  pizza: ['Pizza chef', () => 'Ciao! Slices are fresh out of the oven.', 'Enjoy, my friend!'],
  guns: [
    'Clerk',
    () => 'Afternoon. Everything behind the counter is for sale. Ask if you want a closer look.',
    'Keep it safe out there.',
  ],
  jewel: [
    'Jeweller',
    () => 'Good day. Everything in the cases can be tried on.',
    'A beautiful piece. Wear it well.',
  ],
  cars: [
    'Sales agent',
    (n) => `Welcome to ${n}! Come to my desk or the turntable to browse.`,
    'Congratulations! She is all yours.',
  ],
  boats: [
    'Sales agent',
    () => 'Ahoy! Every boat here is ready for the water.',
    'Fair winds! She is waiting at the marina.',
  ],
  planes: [
    'Sales agent',
    () => 'Welcome! Every aircraft here is cleared to fly.',
    'Congratulations! Blue skies.',
  ],
};
let PLC_said = null; // who last spoke in a shop, so leaving clears their line (it hung on out in the street)
function PLC_say(type, which, name) {
  const T = PLC_TALK[type];
  if (!T || typeof subtitle !== 'function') return;
  subtitle(T[0], which === 'hi' ? T[1](name || '') : T[2], 3.5);
  PLC_said = T[0];
}
let PLC_last = 0;
function PLC_tick() {
  const now = performance.now(),
    dt = Math.min(0.1, (now - PLC_last) / 1000);
  PLC_last = now;
  if (!PL.indoor) return;
  const R = PL.indoor.room;
  const C = R.clerk;
  if (C) {
    animPerson(C, dt, ROB.on && ROB.R === R ? 'hands' : 'idle', 0);
    // turn towards you when you come close, never fully round
    const wx = R.ox + C.root.position.x,
      wz = R.oz + C.root.position.z;
    let want = C.home.h;
    if (d2(PL.x, PL.z, wx, wz) < 36)
      want = C.home.h + clamp(wrapA(Math.atan2(PL.x - wx, PL.z - wz) - C.home.h), -1.1, 1.1);
    C.root.rotation.y += wrapA(want - C.root.rotation.y) * Math.min(1, dt * 4);
  }
  for (const n of R.npcs) animPerson(n, dt, 'idle', 0);
  ROB_tick(R, dt);
  if (R.fan) R.fan.rotation.y -= dt * 3.4; // about 32 turns a minute, anticlockwise seen from below
  if (PLC_TX.pole) PLC_TX.pole.offset.y = (PLC_TX.pole.offset.y + dt * 0.25) % 1;
  if (R.fire) {
    const f = 0.85 + Math.sin(now * 0.011) * 0.08 + Math.sin(now * 0.027) * 0.06;
    R.fire.color.setRGB(1.6 * f, 0.62 * f, 0.18 * f);
  }
}
// the view through windows follows the time of day
function PLC_daylight() {
  const t = S.time % 24;
  const day = clamp(Math.sin(((t - 6) / 12) * Math.PI) * 1.8, 0, 1);
  const dusk = clamp(1 - Math.abs(t - 18.5) / 1.5, 0, 1) + clamp(1 - Math.abs(t - 6.3) / 1.2, 0, 1);
  const m = PLC_m('win');
  m.color.setRGB(
    0.1 + day * 0.9 + dusk * 0.25,
    0.12 + day * 0.88 + dusk * 0.05,
    0.24 + day * 0.76 - dusk * 0.1,
  );
}

/* ---------------- going in and out ---------------- */
function enterPlace(p) {
  ROB.on = false; // (a hold-up cut short by quitting to the title does not carry on in here)
  const R = buildRoom(p);
  fadeThen(() => {
    for (const k in ROOMS) ROOMS[k].g.visible = ROOMS[k] === R;
    PL.indoor = { place: p, room: R };
    placePlayer(R.exit.x, R.exit.z + 1.8, 0, 0);
    CAM.yaw = 0;
    CAM.pitch = 0.16;
    const L = R.light;
    ROOM_LIGHT.position.set(R.ox + L.x, R.H - 0.5, R.oz + L.z);
    ROOM_LIGHT.intensity = L.i;
    ROOM_LIGHT.distance = L.dist;
    ROOM_LIGHT.decay = L.decay;
    PLC_daylight();
    PLC_last = performance.now();
    sfx('door');
    setTouchMode('foot');
    setTimeout(() => PL.indoor && PL.indoor.room === R && PLC_say(p.type, 'hi', p.name), 700);
  });
}
function leavePlace() {
  const p = PL.indoor.place,
    R = PL.indoor.room;
  if (ROB.on) ROB_end(true);
  fadeThen(() => {
    PL.indoor = null;
    ROOM_LIGHT.intensity = 0;
    const sub = $('sub').querySelector('b');
    if (PLC_said && sub && sub.textContent === PLC_said) subtitle('');
    PLC_said = null;
    R.g.visible = false;
    const back = p.face === undefined ? 0 : p.face;
    placePlayer(p.door.x + Math.sin(back) * 1.8, p.door.z + Math.cos(back) * 1.8, back);
    sfx('door');
    // after a hold-up the alarm is ringing and the police are on their way to the door
    if (ROB.hot) {
      ROB.hot = false;
      WPN_crime(2, 'Armed robbery');
      WANTED.graceT = Math.max(WANTED.graceT || 0, 5);
      sfx('caralarm1');
    }
  });
}

/* ---------------- hold-ups: in a corner mart, or Palm Petrol's, with a gun on you, at the counter. The cashier's
   hands go up and they empty the till for you over a few seconds while you keep them covered; walk off early and
   you get what is in the bag by then. They hit the silent alarm under the counter as they do, so the police are
   coming when you step back out. A till takes a few minutes to fill again ---------------- */
const ROB = { on: false, p: null, R: null, t: 0, dur: 6, total: 0, take: 0, hot: false, subT: 0, until: {} };
const ROB_BEG = [
  "Okay, okay! Don't shoot!",
  'Please! Take it, just take it!',
  'Easy, easy! It is all yours!',
];
function ROB_gun() {
  const ok = (id) =>
    !!id && !WPN_DEFS[id].melee && !WPN_DEFS[id].thrown && WPN_ammo(id) + (WPN.mag[id] || 0) > 0;
  return ok(WPN.cur) ? WPN.cur : WPN_owned().find(ok) || null;
}
function ROB_can(p, R) {
  return (
    (p.type === 'mart' || p.type === 'gas') &&
    !!R.clerk &&
    !!R.counter &&
    !(ROB.until[p.id] > performance.now()) &&
    !!ROB_gun() &&
    (!S.biz.includes(p.id) || !!MS.cur) && // (not your own store)
    !(typeof missionNoCops === 'function' && missionNoCops())
  );
}
function ROB_start(p, R) {
  const g = ROB_gun();
  if (!g) return;
  if (WPN.cur !== g) WPN_select(g, true);
  Object.assign(ROB, { on: true, p, R, t: 0, take: 0, subT: 0.9 });
  ROB.total = Math.round((rand(160, 380) * (p.type === 'gas' ? 1.3 : 1)) / 5) * 5;
  sfx('draw');
  subtitle('Cashier', pick(ROB_BEG), 2.4);
  PLC_said = 'Cashier';
}
function ROB_tick(R, dt) {
  if (!ROB.on || ROB.R !== R) return;
  const C = R.clerk,
    cx = R.ox + C.root.position.x,
    cz = R.oz + C.root.position.z;
  // you keep them covered: facing them, the camera over your shoulder on them
  PL.h = Math.atan2(cx - PL.x, cz - PL.z);
  camera.getWorldDirection(ROB_V);
  CAM.yaw += wrapA(PL.h - Math.atan2(ROB_V.x, ROB_V.z)) * Math.min(1, dt * 5);
  ROB.t += dt;
  ROB.take = Math.round((ROB.total * clamp((ROB.t - 0.9) / ROB.dur, 0, 1)) / 5) * 5;
  if (ROB.t > 0.9 && (ROB.subT -= dt) <= 0) {
    ROB.subT = 0.45;
    subtitle('Till', `Emptying the till: ${money(ROB.take)}`, 1);
    if (ROB.take < ROB.total) sfx('click');
  }
  if (d2(PL.x, PL.z, R.counter.x, R.counter.z) > 3.6 * 3.6) ROB_end(true);
  else if (ROB.t >= ROB.dur + 0.9) ROB_end(false);
}
const ROB_V = new V3();
PLC_BUILD.gas = (p) => PLC_BUILD.mart(p); // Palm Petrol's store is a corner mart inside
function ROB_end(early) {
  ROB.on = false;
  const n = ROB.take;
  if (n > 0) {
    ROB.until[ROB.p.id] = performance.now() + 6 * 60e3;
    MS.events.push('robbed');
    earn(n, 'Store hold-up');
    sfx('cash');
    bigMessage(
      early ? 'GRABBED WHAT YOU COULD' : 'STORE ROBBED',
      `+${money(n)} · the alarm is ringing`,
      2600,
    );
    ROB.hot = true;
  }
  subtitle('Cashier', early ? 'Get out! Just get out!' : 'That is all of it! Now go, please!', 2.4);
  PLC_said = 'Cashier';
}
function fadeThen(fn) {
  const f = $('fade');
  f.classList.add('on');
  setTimeout(() => {
    fn();
    setTimeout(() => f.classList.remove('on'), 80);
  }, 280);
}

/* ---------------- shop camera: frame you (or the goods) in the part of the screen the menu leaves free ---------------- */
function PLC_view() {
  const W = innerWidth,
    H = innerHeight,
    port = H > W;
  const tanV = Math.tan(((port ? 75 : 62) * Math.PI) / 360),
    tanH = (tanV * W) / H;
  if (port) return { nx: 0, ny: 0.55, fw: 1, fh: 0.45, tanV, tanH };
  const pw = Math.min(430, W * 0.48) / W;
  return { nx: -pw, ny: 0, fw: 1 - pw, fh: 1, tanV, tanH };
}
// how far a camera can back away from (x,z) along heading h before hitting the room's walls
function PLC_reach(R, x, z, h) {
  const fx = Math.sin(h),
    fz = Math.cos(h);
  const lx = x - R.ox,
    lz = z - R.oz;
  let t = 99;
  if (fx > 1e-3) t = Math.min(t, (R.hw - lx) / fx);
  if (fx < -1e-3) t = Math.min(t, (-R.hw - lx) / fx);
  if (fz > 1e-3) t = Math.min(t, (R.hd - lz) / fz);
  if (fz < -1e-3) t = Math.min(t, (-R.hd - lz) / fz);
  return t - 0.35;
}
// subject at (x,y,z) faces heading h; span = height/width that must fit; lift = how much to look down
function PLC_frame(R, x, y, z, h, spanH, spanW, lift, depth) {
  const v = PLC_view();
  // depth: how far the subject reaches out towards the camera (a car's nose), kept out of the span maths
  let dist = Math.max(spanH / (2 * v.tanV * v.fh * 0.86), spanW / (2 * v.tanH * v.fw * 0.86)) + (depth || 0);
  dist = Math.min(dist, PLC_reach(R, x, z, h));
  const fx = Math.sin(h),
    fz = Math.cos(h),
    rx = Math.cos(h),
    rz = -Math.sin(h);
  const ox = -v.nx * dist * v.tanH,
    oy = -v.ny * dist * v.tanV;
  const bx = x + rx * ox,
    bz = z + rz * ox;
  // sideways the camera slides; up and down it tilts, so it never sinks into the floor
  const cy = clamp(y + dist * (lift || 0.08), 0.5, R.H - 0.3);
  return { x: bx + fx * dist, y: cy, z: bz + fz * dist, lx: bx, ly: y + oy + (cy - y) * 0.15, lz: bz };
}
function PLC_shopCam() {
  const p = SHOP.p,
    R = PL.indoor && PL.indoor.room;
  if (!R) return null;
  if (['clothes', 'barber', 'jewel', 'wardrobe'].includes(p.type)) {
    PL.P.root.updateMatrixWorld(true);
    const head = SHOP.head || p.type === 'barber' || p.type === 'jewel';
    if (head) {
      const hp = PL.P.headC.getWorldPosition(_plcV);
      return PLC_frame(
        R,
        hp.x,
        hp.y - (p.type === 'jewel' ? 0.42 : 0.12),
        hp.z,
        PL.h,
        p.type === 'jewel' ? 1.5 : 1.1,
        0.9,
        0.06,
      );
    }
    return PLC_frame(R, PL.x, PL.y + 0.95, PL.z, PL.h, 2.05, 0.9, 0.1);
  }
  if (['cars', 'boats', 'planes'].includes(p.type)) {
    const v = SHOP.preview && SHOP.preview.def;
    const len = v ? Math.max(v.len, v.wid || 0) : p.type === 'planes' ? 11 : 5;
    const hgt = v ? v.hgt || 1.5 : 1.5;
    return PLC_frame(
      R,
      R.ox,
      (R.ttY || 0.15) + hgt * 0.4,
      R.oz + 0.5,
      Math.PI + 0.75,
      hgt * 2.2,
      len * 1.1,
      0.3,
      len * 0.65,
    );
  }
  if (R.clerk) {
    // over the counter: the clerk, the till and the menu board behind
    const C = R.clerk.home;
    return PLC_frame(R, R.ox + C.x, 1.6, R.oz + C.z, C.h, 2.3, 2.6, 0.12);
  }
  return null;
}
addEventListener('resize', () => {
  if (SHOP.open && SHOP.camera) SHOP.camera = PLC_shopCam() || SHOP.camera;
});
// step into the try-on spot (or sit in the barber's chair) facing the camera
function PLC_toFit(R) {
  const F = R.fit;
  if (!F) return;
  PL.x = R.ox + F.x;
  PL.z = R.oz + F.z;
  PL.h = F.h;
  PL.vx = PL.vz = 0;
  PL.P.root.rotation.y = F.h;
  if (F.seat && R.chair) {
    R.chair.rotation.y = -Math.PI / 2;
    PL.y = 0.24;
    for (let i = 0; i < 4; i++) animPerson(PL.P, 0.5, 'sit', 0);
    if (R.clerk) {
      R.clerk.root.position.set(F.x + 0.85, 0, F.z + 0.35);
      R.clerk.root.rotation.y = -Math.PI / 2 - 0.5;
    }
  } else {
    PL.y = 0;
    for (let i = 0; i < 4; i++) animPerson(PL.P, 0.5, 'idle', 0);
  }
  PL.P.root.position.set(PL.x, PL.y, PL.z);
  SHOP.fitR = R;
}
function PLC_fromFit() {
  const R = SHOP.fitR;
  SHOP.fitR = null;
  if (!R) return;
  const F = R.fit;
  if (F.seat && R.chair) {
    R.chair.rotation.y = Math.PI / 2;
    PL.x = R.ox + F.x - 1.05;
    PL.y = 0;
    if (R.clerk) {
      const h = R.clerk.home;
      R.clerk.root.position.set(h.x, 0, h.z);
      R.clerk.root.rotation.y = h.h;
    }
  }
  CAM.yaw = PL.h;
  PL.P.root.position.set(PL.x, PL.y, PL.z);
}

/* ---------------- what you can do here: prompts for the E / Use button ---------------- */
function placeActions(list) {
  if (PL.state === 'dead') return;
  if (PL.indoor) {
    PLC_tick();
    const { place: p, room: R } = PL.indoor;
    if (d2(PL.x, PL.z, R.exit.x, R.exit.z) < 1.6 * 1.6)
      list.push({ label: 'Leave', run: leavePlace, pri: 2 });
    if (ROB.on) return;
    if (ROB_can(p, R) && d2(PL.x, PL.z, R.counter.x, R.counter.z) < 2.6 * 2.6)
      list.push({ label: 'Hold up the cashier', run: () => ROB_start(p, R), pri: 3 });
    let near = R.counter && d2(PL.x, PL.z, R.counter.x, R.counter.z) < 2.2 * 2.2;
    if (!near && p.type !== 'home')
      for (const sp of R.spots) if (d2(PL.x, PL.z, R.ox + sp[0], R.oz + sp[1]) < 1.9 * 1.9) near = true;
    // (a cashier you have just held up is not selling you anything)
    if (near && !(ROB.until[p.id] > performance.now()))
      list.push({ label: shopVerb(p.type), run: () => openShop(p), pri: 3 });
    if (R.fridge && d2(PL.x, PL.z, R.fridge.x, R.fridge.z) < 1.8 * 1.8)
      list.push({ label: 'Grab a snack', run: PLC_snack, pri: 3 });
    if (R.bed && d2(PL.x, PL.z, R.bed.x, R.bed.z) < 2.2 * 2.2)
      list.push({ label: 'Sleep and save', run: sleepHere, pri: 3 });
    if (R.wardrobe && d2(PL.x, PL.z, R.wardrobe.x, R.wardrobe.z) < 2.2 * 2.2)
      list.push({ label: 'Wardrobe', run: () => openShop({ type: 'wardrobe', name: 'Wardrobe' }), pri: 3 });
    return;
  }
  for (const p of PLACES) {
    if (!p.door) continue;
    if (p.type === 'spray') {
      if (PL.veh && (PL.veh.kind === 'car' || PL.veh.kind === 'bike') && PL.veh.paint) {
        // (only what has paint: the fire engine, the army truck, the tank and the bus have none)
        if (d2(PL.veh.pos.x, PL.veh.pos.z, p.door.x, p.door.z) < 7 * 7)
          list.push({ label: 'Repair and respray', run: () => openShop(p), pri: 3 });
      }
      continue;
    }
    if (PL.state !== 'foot') continue;
    if (d2(PL.x, PL.z, p.door.x, p.door.z) > 2.4 * 2.4) continue;
    if (p.type === 'home' && !S.homes.includes(p.id))
      list.push({ label: `Buy ${p.name} · ${money(p.price)}`, run: () => buyHome(p), pri: 3 });
    else if (ENTERABLE[p.type]) list.push({ label: 'Enter ' + p.name, run: () => enterPlace(p), pri: 3 });
    else if (p.type === 'hospital')
      list.push({ label: 'Get patched up · $100', run: () => heal(100, 100), pri: 3 });
  }
}
function shopVerb(t) {
  return (
    {
      clothes: 'Shop clothes',
      barber: 'Get a haircut',
      mart: 'Buy something',
      gas: 'Buy something',
      diner: 'Order food',
      pizza: 'Order pizza',
      jewel: 'Browse jewellery',
      guns: 'Browse weapons',
      cars: 'Browse vehicles',
      boats: 'Browse boats',
      planes: 'Browse aircraft',
    }[t] || 'Shop'
  );
}
function PLC_snack() {
  if (S.health >= 100) return toast('You are not hungry.');
  S.health = Math.min(100, S.health + 25);
  sfx('click');
  toast('A quick snack from the fridge · health ' + Math.round(S.health));
}
function heal(cost, to) {
  if (S.health >= to) return toast('You are already feeling fine.');
  if (!spend(cost)) return toast('Not enough money.');
  S.health = to;
  sfx('cash');
  toast('All patched up.');
}
function buyHome(p) {
  if (!spend(p.price)) return toast(`You need ${money(p.price)} for ${p.name}.`);
  S.homes.push(p.id);
  S.home = p.id;
  sfx('pass');
  bigMessage('PROPERTY BOUGHT', p.name + ' is yours. Sleep there to save.');
  S.pos = savePos();
  writeSave();
}
function sleepHere() {
  fadeThen(() => {
    const h = S.time % 24;
    S.time += h < 8 ? 8 - h : h < 20 ? 20 - h : 32 - h;
    if (S.time >= 24) {
      S.time -= 24;
      S.day++;
    }
    S.health = 100;
    S.home = PL.indoor ? PL.indoor.place.id : S.home;
    // where you are: it saved wherever the last autosave was, so a tab the phone closed under you came back
    // somewhere across town instead of at the home you slept in
    S.pos = savePos();
    writeSave();
    toast('You slept well. Game saved.');
  });
}

/* ---------------- shop menus ---------------- */
const SHOP = { open: false, p: null, tab: 0, sel: null, col: null, before: null, preview: null };
const MART_ITEMS = [
  { name: 'Bottle of water', price: 2, hp: 10 },
  { name: 'Snack bar', price: 5, hp: 25 },
  { name: 'Sandwich', price: 9, hp: 50 },
  { name: 'Energy drink', price: 6, hp: 15, stamina: true },
  { name: 'Lottery scratch card', price: 10, lottery: true },
  { name: 'Bunch of flowers', price: 25, flowers: true },
  { name: 'Fishing magazine', price: 8, flowers: true },
];
const FOOD = {
  diner: [
    { name: 'Coffee', price: 4, hp: 10 },
    { name: 'Milkshake', price: 6, hp: 20 },
    { name: 'Beach Burger meal', price: 12, hp: 60 },
    { name: 'Triple stack', price: 18, hp: 100 },
  ],
  pizza: [
    { name: 'Slice of pizza', price: 4, hp: 25 },
    { name: 'Garlic bread', price: 5, hp: 20 },
    { name: 'Whole pizza', price: 15, hp: 100 },
  ],
};
function tabsFor(t) {
  if (t === 'guns')
    return [
      ['guns', 'Weapons'],
      ['ammo', 'Ammunition'],
    ];
  if (t === 'clothes')
    return [
      ['top', 'Tops & dresses'],
      ['bottom', 'Bottoms'],
      ['shoes', 'Shoes'],
      ['hat', 'Hats'],
      ['glasses', 'Glasses'],
    ];
  if (t === 'barber')
    return [
      ['hair', 'Hairstyle'],
      ['hairCol', 'Hair colour'],
      ['beard', 'Beard'],
    ];
  if (t === 'jewel') return [['jewel', 'Jewellery']];
  if (t === 'wardrobe')
    return [
      ['top', 'Tops'],
      ['bottom', 'Bottoms'],
      ['shoes', 'Shoes'],
      ['hat', 'Hats'],
      ['glasses', 'Glasses'],
      ['jewel', 'Jewellery'],
    ];
  if (t === 'cars')
    return [
      ['cars', 'Cars'],
      ['bikes', 'Motorbikes'],
    ];
  if (t === 'boats') return [['boats', 'Boats']];
  if (t === 'planes') return [['air', 'Aircraft']];
  if (t === 'spray')
    return PL.veh && PL.veh.kind === 'car'
      ? [
          ['spray', 'Paint'],
          ['perf', 'Performance'],
          ['armr', 'Protection'],
          ['neon', 'Neon'],
        ]
      : [
          ['spray', 'Paint'],
          ['perf', 'Performance'],
        ];
  return [['food', 'Menu']];
}
const COL_KEY = { top: 'topCol', bottom: 'botCol', shoes: 'shoeCol', hat: 'hatCol' };
function openShop(p) {
  SHOP.open = true;
  SHOP.p = p;
  SHOP.tab = 0;
  SHOP.sel = null;
  SHOP.col = null;
  SHOP.before = Object.assign({}, S.look);
  blockInput(true);
  sfx('click');
  $('shop').hidden = false;
  SHOP.head = false;
  SHOP.spin = null;
  const R = PL.indoor && PL.indoor.room;
  if (['clothes', 'barber', 'jewel', 'wardrobe'].includes(p.type)) {
    // step into the try-on spot facing the camera; otherwise face the camera where you stand
    if (R && R.fit) PLC_toFit(R);
    else {
      PL.h = CAM.yaw + Math.PI;
      PL.P.root.rotation.y = PL.h;
      for (let i = 0; i < 4; i++) animPerson(PL.P, 0.5, 'idle', 0);
    }
  } else if (R) PL.P.root.visible = false; // counters and showrooms: see past yourself
  SHOP.camera = PLC_shopCam();
  SHOP.camAt = null; // cut to it on opening, glide after
  renderShop();
}
function closeShop(bought) {
  if (!bought && SHOP.before) applyLook(SHOP.before);
  // a colour or a neon only tried, not paid for, comes off again (Done after picking one kept it for free)
  if (!bought && SHOP.p && SHOP.p.type === 'spray' && PL.veh) {
    if (PL.veh.paint && PL.veh.color !== undefined) PL.veh.paint.color.setHex(PL.veh.color);
    VH_neon(PL.veh, (PL.veh.mods && PL.veh.mods.neon) || 0);
  }
  if (SHOP.preview) {
    SHOP.preview.root.parent && SHOP.preview.root.parent.remove(SHOP.preview.root);
    SHOP.preview = null;
  }
  PLC_fromFit();
  PL.P.root.visible = true;
  SHOP.spin = null;
  SHOP.open = false;
  SHOP.camera = SHOP.camAt = null;
  $('shop').hidden = true;
  blockInput(false);
}
function applyLook(L) {
  S.look = Object.assign({}, L);
  setLook(PL.P, S.look);
}
function ownedKey(cat, id) {
  return cat + ':' + id;
}
function isOwned(cat, id) {
  return S.wardrobe.includes(ownedKey(cat, id)) || id === 'none';
}
function shopItems(t, tabKey) {
  if (['top', 'bottom', 'shoes', 'hat', 'glasses', 'hair', 'beard', 'jewel'].includes(tabKey)) {
    let items = CAT[tabKey];
    if (t === 'wardrobe') items = items.filter((it) => isOwned(tabKey, it.id) || S.look[tabKey] === it.id);
    return items.map((it) => ({
      key: it.id,
      name: it.name,
      price: t === 'wardrobe' ? 0 : it.price,
      cat: tabKey,
    }));
  }
  if (tabKey === 'hairCol')
    return HAIR_COLS.map((c, i) => ({
      key: i,
      name: [
        'Black',
        'Dark brown',
        'Brown',
        'Auburn',
        'Blonde',
        'Silver',
        'Red',
        'Pink',
        'Blue',
        'Green',
        'Purple',
        'Orange',
      ][i],
      price: 20,
      swatch: c,
      cat: 'hairCol',
    }));
  if (tabKey === 'guns')
    return WPN_LIST.map((id) => ({
      key: id,
      name: WPN_DEFS[id].name,
      price: WPN_DEFS[id].price,
      gun: true,
      sub:
        WPN_DEFS[id].blurb +
        (WPN_DEFS[id].melee
          ? ''
          : WPN_DEFS[id].thrown
            ? ` · a box of ${WPN_DEFS[id].give}`
            : WPN_DEFS[id].flamer
              ? ' · comes with 3 canisters of fuel'
              : ` · comes with ${WPN_DEFS[id].mag * 3} rounds`),
    })).concat({
      key: 'armour',
      name: 'Body armour',
      price: 650,
      armour: true,
      sub:
        S.armour >= 100
          ? 'Plate carrier · yours is as good as new'
          : `Plate carrier · takes most of a bullet or a blast until it is spent${S.armour > 0 ? ` · yours is at ${Math.round(S.armour)}%` : ''}`,
    });
  if (tabKey === 'ammo')
    return WPN_owned()
      .filter((id) => !WPN_DEFS[id].melee)
      .map((id) => ({
        key: id,
        name: WPN_DEFS[id].flamer
          ? 'Fuel canister'
          : `${WPN_DEFS[id].ammoName || WPN_DEFS[id].name + ' rounds'} ×${WPN_DEFS[id].box}`,
        price: WPN_DEFS[id].boxPrice,
        ammo: true,
        sub: WPN_DEFS[id].flamer
          ? `You carry ${(WPN_ammo(id) / WPN_DEFS[id].mag).toFixed(1)} of ${WPN_DEFS[id].max / WPN_DEFS[id].mag} canisters`
          : `You carry ${WPN_ammo(id)} of ${WPN_DEFS[id].max}`,
      }));
  if (tabKey === 'cars' || tabKey === 'bikes')
    return SHOP_CARS.filter((id) => (VDEFS[id].kind === 'bike') === (tabKey === 'bikes')).map((id) => ({
      key: id,
      name: VDEFS[id].name,
      price: VDEFS[id].price,
      veh: true,
    }));
  if (tabKey === 'boats')
    return SHOP_BOATS.map((id) => ({ key: id, name: VDEFS[id].name, price: VDEFS[id].price, veh: true }));
  if (tabKey === 'air')
    return SHOP_AIR.map((id) => ({ key: id, name: VDEFS[id].name, price: VDEFS[id].price, veh: true }));
  if (tabKey === 'spray')
    return PAINTS.map((c, i) => ({ key: c, name: 'Colour ' + (i + 1), price: 0, swatch: c }));
  if (MOD_ITEMS[tabKey]) return MOD_ITEMS[tabKey];
  const list = t === 'mart' || t === 'gas' ? MART_ITEMS : FOOD[t] || [];
  return list.map((it, i) => ({ key: i, name: it.name, price: it.price, item: it }));
}
function vehStats(id) {
  const d = VDEFS[id];
  if (d.kind === 'plane' || d.kind === 'heli')
    return `Top speed ${Math.round(d.top * 3.6)} km/h · ${d.kind === 'plane' ? 'needs a runway' : 'lands anywhere flat'}`;
  return `Top speed ${Math.round(d.top * 3.6)} km/h · acceleration ${'●'.repeat(Math.round(d.accel / 3.5))}`;
}
function renderShop() {
  const p = SHOP.p,
    tabs = tabsFor(p.type);
  const tabKey = tabs[SHOP.tab][0];
  // trying on hats or glasses, the camera comes in on the face as a shop mirror would (SHOP.head was never set,
  // so it stayed on the whole body and a pair of glasses was a few pixels)
  const head = tabKey === 'hat' || tabKey === 'glasses';
  if (head !== SHOP.head) {
    SHOP.head = head;
    if (SHOP.camera) SHOP.camera = PLC_shopCam() || SHOP.camera; // main.js glides the camera there
  }
  const items = shopItems(p.type, tabKey);
  const L = S.look;
  let h = `<div class="shopHead"><h2>${esc(p.name)}</h2><span class="cash">${money(S.money)}</span></div>`;
  if (p.type === 'spray') {
    const v = PL.veh;
    const cost = 80 + Math.round((100 - v.health) * 3) + (WANTED.level ? 150 : 0);
    h += `<p class="sub">${
      tabKey === 'spray'
        ? `Fix every dent and pick a new colour. ${WANTED.level ? 'A fresh coat also makes the police lose your description.' : ''}`
        : MOD_SUB[tabKey] +
          (v.garageUid
            ? ' It stays on this car.'
            : ' (Buy the car to keep it: on one you took, it goes when the car does.)')
    }</p>`;
    SHOP.sprayCost = cost;
  }
  if (tabs.length > 1)
    h += `<div class="tabs">${tabs.map((tb, i) => `<button class="tab${i === SHOP.tab ? ' on' : ''}" data-tab="${i}">${esc(tb[1])}</button>`).join('')}</div>`;
  h += '<div class="items">';
  for (const it of items) {
    const cur =
      (it.cat && it.cat !== 'hairCol' && L[it.cat] === it.key) ||
      (it.cat === 'hairCol' && L.hairCol === it.key) ||
      (p.type === 'spray' && PL.veh && PL.veh.color === it.key);
    const sel = SHOP.sel !== null && SHOP.sel.key === it.key;
    const owned = it.cat && it.cat !== 'hairCol' && isOwned(it.cat, it.key);
    const tag = it.mod
      ? MOD_have(PL.veh, it)
        ? 'Fitted'
        : it.price
          ? money(it.price)
          : ''
      : cur
        ? 'Wearing'
        : it.gun && S.guns.includes(it.key)
          ? 'Owned'
          : it.armour && S.armour >= 100
            ? 'Worn'
            : it.veh && S.garage.some((g) => g.id === it.key)
              ? 'Owned'
              : owned && p.type !== 'barber'
                ? 'Owned'
                : it.price
                  ? money(it.price)
                  : '';
    h += `<button class="item${sel ? ' on' : ''}" data-k="${esc(it.key)}">${it.swatch !== undefined ? `<i class="sw" style="background:#${it.swatch.toString(16).padStart(6, '0')}"></i>` : ''}<span>${esc(it.name)}${it.veh || it.sub ? `<small>${esc(it.veh ? vehStats(it.key) : it.sub)}</small>` : ''}</span><b>${esc(tag)}</b></button>`;
  }
  h += '</div>';
  if (tabKey === 'ammo' && !items.length)
    h += '<p class="sub">Buy a weapon first: its rounds are sold here.</p>';
  const ck = COL_KEY[tabKey];
  if (ck || (tabKey !== 'spray' && SHOP.sel && SHOP.sel.veh)) {
    h += `<div class="cols">${(ck ? CLOTH_COLS : PAINTS).map((c) => `<button class="sw${(ck ? L[ck] : SHOP.col) === c ? ' on' : ''}" data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="colour"></button>`).join('')}</div>`;
  }
  const total = shopTotal();
  // if it costs more than you have, say how much is missing instead of offering to buy
  const short = total > 0 && total > S.money;
  const label =
    total === null
      ? SHOP.sel && SHOP.sel.mod
        ? 'Already fitted'
        : 'Pick something'
      : short
        ? 'Need ' + money(total - S.money) + ' more'
        : total > 0
          ? 'Buy · ' + money(total)
          : 'Use this';
  h += `<div class="shopFoot"><button id="shopBuy" class="big${short ? ' short' : ''}"${total === null || short ? ' disabled' : ''}>${label}</button><button id="shopDone" class="ghost">Done</button></div>`;
  $('shop').innerHTML = h;
  $('shop')
    .querySelectorAll('.tab')
    .forEach((b) =>
      b.addEventListener('click', () => {
        SHOP.tab = +b.dataset.tab;
        SHOP.sel = null;
        sfx('click');
        renderShop();
      }),
    );
  $('shop')
    .querySelectorAll('.item')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const it = items.find((x) => String(x.key) === b.dataset.k);
        SHOP.sel = it;
        sfx('click');
        previewSel(tabKey, it);
        renderShop();
      }),
    );
  $('shop')
    .querySelectorAll('.cols .sw')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const c = +b.dataset.c;
        if (ck) {
          S.look[ck] = c;
          setLook(PL.P, S.look);
        } else {
          SHOP.col = c;
          if (SHOP.preview && SHOP.preview.paint) SHOP.preview.paint.color.setHex(c);
        }
        sfx('click');
        renderShop();
      }),
    );
  $('shopBuy').addEventListener('click', buySel);
  $('shopDone').addEventListener('click', () => closeShop(false));
}
function previewSel(tabKey, it) {
  const p = SHOP.p;
  if (it.cat === 'hairCol') {
    S.look.hairCol = it.key;
    setLook(PL.P, S.look);
  } else if (it.cat) {
    S.look[it.cat] = it.key;
    if (it.cat === 'top' && it.key === 'suit' && S.look.bottom === 'swim') S.look.bottom = 'trousers';
    setLook(PL.P, S.look);
  } else if (it.veh) {
    const R = PL.indoor.room;
    if (SHOP.preview) SHOP.preview.root.parent && SHOP.preview.root.parent.remove(SHOP.preview.root);
    SHOP.col = SHOP.col === null ? pick(PAINTS) : SHOP.col;
    const v = new Vehicle(it.key, R.ox, R.oz + 0.5, -0.6, { color: SHOP.col });
    v.remove();
    if (R.tt) {
      // it rides the turntable
      R.tt.add(v.root);
      v.root.position.set(0, R.ttY, 0);
      v.root.rotation.y = 0;
      SHOP.spin = R.tt;
    } else {
      VEH_GROUP.add(v.root);
      v.root.position.set(R.ox, 0.2, R.oz + 0.5);
      SHOP.spin = v.root;
    }
    SHOP.preview = v;
    SHOP.camera = PLC_shopCam() || SHOP.camera;
  } else if (it.mod === 'neon' && PL.veh) VH_neon(PL.veh, it.lvl);
  else if (p.type === 'spray' && PL.veh) PL.veh.paint.color.setHex(it.key);
}
function shopTotal() {
  const p = SHOP.p;
  if (p.type === 'spray') {
    if (SHOP.sel && SHOP.sel.mod) return MOD_have(PL.veh, SHOP.sel) ? null : SHOP.sel.price;
    return tabsFor(p.type)[SHOP.tab][0] === 'spray' ? SHOP.sprayCost : null;
  }
  if (p.type === 'wardrobe') return 0;
  const B = SHOP.before,
    L = S.look;
  if (['clothes', 'barber', 'jewel'].includes(p.type)) {
    let n = 0,
      any = false;
    for (const cat of ['top', 'bottom', 'shoes', 'hat', 'glasses', 'hair', 'beard', 'jewel']) {
      if (L[cat] !== B[cat]) {
        any = true;
        if (p.type === 'barber' || !isOwned(cat, L[cat])) n += CAT[cat].find((x) => x.id === L[cat]).price;
      }
    }
    for (const ck of ['topCol', 'botCol', 'shoeCol', 'hatCol'])
      if (L[ck] !== B[ck]) {
        any = true;
        n += 5;
      }
    if (L.hairCol !== B.hairCol) {
      any = true;
      n += 20;
    }
    return any ? n : null;
  }
  if (!SHOP.sel) return null;
  if (SHOP.sel.gun && S.guns.includes(SHOP.sel.key)) return null; // one of each is plenty
  if (SHOP.sel.armour && S.armour >= 100) return null;
  return SHOP.sel.price;
}
function buySel() {
  const p = SHOP.p,
    total = shopTotal();
  if (total === null) return;
  if (total > S.money) {
    toast('Not enough money.');
    sfx('fail');
    return;
  }
  if (p.type === 'spray' && SHOP.sel && SHOP.sel.mod) return MOD_buy(SHOP.sel, total);
  if (p.type === 'spray') {
    spend(total);
    const v = PL.veh;
    v.health = 100;
    // put out a fire and knock the dents back out too (and new tyres)
    v.burn = 0;
    VH_fixTyres(v);
    if (typeof VH_undent === 'function' && v.ownGeo) VH_undent(v);
    v.color = v.paint.color.getHex();
    // a respray starts with a wash, so the car comes out clean
    if (v.dirt !== undefined) v.dirt = 0;
    const g = S.garage.find((x) => x.uid === v.garageUid);
    if (g) {
      g.color = v.color;
      if (v.dirt !== undefined) g.dirt = 0;
    }
    if (WANTED.level) {
      clearWanted();
      if (typeof onWanted === 'function') onWanted(0);
    }
    sfx('cash');
    closeShop(true);
    toast('Good as new.');
    return;
  }
  if (['clothes', 'barber', 'jewel', 'wardrobe'].includes(p.type)) {
    spend(total);
    for (const cat of ['top', 'bottom', 'shoes', 'hat', 'glasses', 'jewel'])
      if (!isOwned(cat, S.look[cat])) S.wardrobe.push(ownedKey(cat, S.look[cat]));
    SHOP.before = Object.assign({}, S.look);
    if (total) sfx('cash');
    toast(total ? 'Looking good. ' + money(total) + ' spent.' : 'Outfit changed.');
    if (total) PLC_say(p.type, 'buy');
    if (typeof onBought === 'function') onBought(p.type);
    renderShop();
    return;
  }
  const it = SHOP.sel;
  if (it.armour) {
    spend(total);
    S.armour = 100;
    toast('Body armour on. It shows as the blue bar over your health.', 3000);
    sfx('cash');
    PLC_say('guns', 'buy');
    renderShop();
    return;
  }
  if (it.gun || it.ammo) {
    const id = it.key,
      d = WPN_DEFS[id];
    if (it.ammo && WPN_ammo(id) >= d.max) {
      toast('You cannot carry any more.');
      sfx('fail');
      return;
    }
    spend(total);
    if (it.gun) {
      const n = d.give || d.mag * 3;
      WPN_give(id, n);
      WPN_select(id, true);
      toast(
        d.knife
          ? `${d.name} bought. FIRE stabs; from behind, one is enough. It also cuts tyres.`
          : d.melee
            ? `${d.name} bought. It is in your hand when you step outside: FIRE swings it.`
            : d.thrown
              ? `${n} ${d.ammoName.toLowerCase()} bought. Aim to see where one will land, then throw.`
              : d.flamer
                ? `${d.name} bought, with 3 canisters of fuel. Stand well back from what you light.`
                : `${d.name} bought, with ${n} rounds. It is in your hand when you step outside.`,
        3500,
      );
    } else {
      WPN_addAmmo(id, d.box);
      toast(
        d.flamer
          ? `+1 canister of fuel (${(WPN_ammo(id) / d.mag).toFixed(1)} carried).`
          : `+${d.box} ${d.thrown ? d.ammoName.toLowerCase() : 'rounds'} (${WPN_ammo(id)} carried).`,
      );
    }
    sfx('cash');
    PLC_say('guns', 'buy');
    if (typeof onBought === 'function') onBought('guns');
    renderShop();
    return;
  }
  if (it.veh) {
    spend(total);
    const col = SHOP.col !== null ? SHOP.col : pick(PAINTS);
    const g = { id: it.key, color: col, uid: Date.now() % 1e9 };
    S.garage.push(g);
    sfx('pass');
    closeShop(true);
    PLC_say(p.type, 'buy');
    deliverVehicle(g, p);
    bigMessage(
      'NEW ' +
        (VDEFS[it.key].kind === 'plane' || VDEFS[it.key].kind === 'heli'
          ? 'AIRCRAFT'
          : VDEFS[it.key].kind === 'boat'
            ? 'BOAT'
            : 'RIDE'),
      `${VDEFS[it.key].name} is waiting for you outside.`,
    );
    writeSave();
    if (typeof onBought === 'function') onBought(p.type);
    return;
  }
  // food and shop items
  const item = it.item;
  spend(total);
  sfx('cash');
  if (item.hp) S.health = Math.min(100, S.health + item.hp);
  if (item.stamina) PL.stamina = 1;
  if (item.lottery) {
    const r = Math.random();
    if (r < 0.02) {
      earn(5000, 'Lottery');
      bigMessage('JACKPOT!', 'You won $5,000 on a scratch card.');
    } else if (r < 0.15) {
      earn(50, 'Lottery');
      toast('Small win: $50.');
    } else toast('No luck this time.');
  } else if (item.flowers) toast('Nice. ' + item.name + ' bought.');
  else toast(item.name + ' · health ' + Math.round(S.health));
  PLC_say(p.type, 'buy');
  if (typeof onBought === 'function') onBought(p.type);
  renderShop();
}
/* bring an owned vehicle to the right kind of place */
function deliverVehicle(g, place) {
  const d = VDEFS[g.id];
  let spot;
  if (d.kind === 'boat') {
    const docks = PLACE.boats.dock.concat(S.homes.includes('villa') ? PLACE.villa.dock : []);
    spot = docks.find((s) => !VEHICLES.some((v) => d2(v.pos.x, v.pos.z, s.x, s.z) < 16)) || docks[0];
  } else if (d.kind === 'plane') spot = PLACE.planes.runway;
  else if (d.kind === 'heli') {
    const pads = [PLACE.planes.pad].concat(
      S.homes.includes('penthouse') ? [PLACE.penthouse.pad] : [],
      S.homes.includes('villa') ? [PLACE.villa.pad] : [],
    );
    spot = place && place.pad ? place.pad : pads[0];
  } else {
    const r = (place && place.road) || nearestRoadSpot(PL.x, PL.z);
    spot = { x: r.x, z: r.z, h: r.h !== undefined ? r.h : Math.PI / 2 };
  }
  for (const v of VEHICLES) if (v.garageUid === g.uid) v.remove();
  const v = new Vehicle(g.id, spot.x, spot.z, spot.h || 0, { owned: true, color: g.color });
  v.garageUid = g.uid;
  if (g.mods) VH_applyMods(v, g.mods);
  if (g.dirt !== undefined && v.paint && v.paint.userData.dirtU) v.dirt = g.dirt;
  if (spot.y) v.pos.y = spot.y;
  v.root.position.copy(v.pos);
  return v;
}
function nearestRoadSpot(x, z) {
  const n = nearestNode(x, z);
  const to = NODES[n.nb[0]];
  const e = laneEnds(n, to, 5.2);
  return { x: lerp(e.sx, e.ex, 0.3), z: lerp(e.sz, e.ez, 0.3), h: Math.atan2(e.dx, e.dz) };
}

/* ---- the garage's other work: engine and brakes, armour plating and tyres that do not go flat, neon under the
   body. Fitted to the car you drove in (and kept with it in your garage when it is one of yours) ---- */
const MOD_NEON = [
  ['Off', 0],
  ['Teal', 0x19f5e0],
  ['Pink', 0xff3fb4],
  ['Blue', 0x3a7bff],
  ['Green', 0x3dff6e],
  ['Purple', 0xa64dff],
  ['Red', 0xff2a2a],
  ['White', 0xeaf2ff],
];
const MOD_ITEMS = {
  perf: [
    {
      key: 'eng1',
      mod: 'eng',
      lvl: 1,
      price: 1500,
      name: 'Engine: street tune',
      sub: '+12% acceleration, +5% top speed',
    },
    {
      key: 'eng2',
      mod: 'eng',
      lvl: 2,
      price: 4000,
      name: 'Engine: sport tune',
      sub: '+24% acceleration, +10% top speed',
    },
    {
      key: 'eng3',
      mod: 'eng',
      lvl: 3,
      price: 9000,
      name: 'Engine: race tune',
      sub: '+36% acceleration, +15% top speed',
    },
    {
      key: 'brk1',
      mod: 'brk',
      lvl: 1,
      price: 900,
      name: 'Brakes: sport',
      sub: 'Stops in about four fifths of the distance',
    },
    {
      key: 'brk2',
      mod: 'brk',
      lvl: 2,
      price: 2400,
      name: 'Brakes: race',
      sub: 'Stops in about two thirds of the distance',
    },
  ],
  armr: [
    {
      key: 'arm1',
      mod: 'arm',
      lvl: 1,
      price: 2000,
      name: 'Armour plating: light',
      sub: 'Takes 20% less damage',
    },
    {
      key: 'arm2',
      mod: 'arm',
      lvl: 2,
      price: 5000,
      name: 'Armour plating: medium',
      sub: 'Takes 40% less damage',
    },
    {
      key: 'arm3',
      mod: 'arm',
      lvl: 3,
      price: 10000,
      name: 'Armour plating: heavy',
      sub: 'Takes 60% less damage',
    },
    {
      key: 'bpt',
      mod: 'bpt',
      lvl: 1,
      price: 3500,
      name: 'Bulletproof tyres',
      sub: 'Run-flat: bullets, blades and spike strips do not stop it',
    },
  ],
  neon: MOD_NEON.map(([n, c]) => ({
    key: 'neon' + c,
    mod: 'neon',
    lvl: c,
    price: c ? 750 : 0,
    name: n === 'Off' ? 'No neon' : n + ' neon',
    swatch: c || undefined,
  })),
};
const MOD_SUB = {
  perf: 'Engine and brake work, done while you wait.',
  armr: 'Steel in the doors and run-flat tyres.',
  neon: 'Lights under the body that wash the road in colour, brightest at night.',
};
// fitted already (this level, or a better one; for neon, this colour)
function MOD_have(v, it) {
  const m = (v && v.mods) || {};
  return it.mod === 'neon' ? (m.neon || 0) === it.lvl : (m[it.mod] || 0) >= it.lvl;
}
function MOD_buy(it, total) {
  const v = PL.veh;
  spend(total);
  const m = Object.assign({}, v.mods || {});
  m[it.mod] = it.lvl;
  VH_applyMods(v, m);
  const g = S.garage.find((x) => x.uid === v.garageUid);
  if (g) {
    g.mods = m;
    writeSave();
  }
  if (total) sfx('cash');
  else sfx('click');
  toast(it.mod === 'neon' ? (it.lvl ? it.name + ' fitted.' : 'Neon taken off.') : it.name + ' fitted.', 2200);
  renderShop();
}

/* ---- the car wash at Palm Petrol: a drive-through tunnel. Drive into the bay and pay, and the conveyor takes the
   car through: the spray arch soaks it, the side brushes swing in to scrub the doors and the top brush rides
   over the bonnet, roof and boot; then the rinse, and out of the far end clean ---- */
const CW = { on: false, v: null, dir: -1, t: 0, mesh: null, spin: 0, side: [0, 0, 0, 0], top: [0, 0], fx: 0 };
const CW_PRICE = 15,
  CW_SPEED = 2;
function CW_rect() {
  const r = blockRect(GAS_BLOCK.i, GAS_BLOCK.j),
    X1 = r.x1 - SWK,
    Z0 = r.z0 + SWK;
  return { x0: X1 - 11, x1: X1 - 3, z0: Z0 + 3, z1: Z0 + 23, cx: X1 - 7, G: CURB, bz: [Z0 + 10, Z0 + 15] };
}
// a brush: a steel shaft with soft cloth strips, sixteen to a ring and a ring every 30 cm, in blues and violet,
// of a few lengths, so it turns as a shaggy drum; a motor on the end
function CW_geo(len) {
  const B = VH_geo(),
    n = Math.round(len / 0.3),
    cols = [0x3f8fe0, 0x7b5cd6, 0x5aa6ff];
  VH_cyl(B, 0xdfe3e6, 0.07, 0.07, len + 0.2, 0, 0, 0, 0, 0, 0, 8);
  VH_box(B, 0x4a5056, 0.34, 0.22, 0.34, 0, len / 2 + 0.2, 0);
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + t * 0.7,
        L = 0.4 + (0.08 * ((k * 7 + t * 3) % 5)) / 4;
      VH_box(
        B,
        cols[(k + t) % 3],
        0.035,
        0.27,
        L,
        Math.sin(a) * (0.08 + L / 2),
        -len / 2 + 0.15 + t * 0.3,
        Math.cos(a) * (0.08 + L / 2),
        0,
        a,
        0,
      );
    }
  return VH_build(B);
}
function CW_build() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  CW.mesh = new THREE.InstancedMesh(CW_geo(2.4), mat, 4);
  CW.meshT = new THREE.InstancedMesh(CW_geo(6), mat, 2);
  for (const m of [CW.mesh, CW.meshT]) {
    m.frustumCulled = false;
    m.castShadow = Q().shadows;
    scene.add(m);
  }
  const R = CW_rect();
  CW.side = [R.x0 + 0.9, R.x1 - 0.9, R.x0 + 0.9, R.x1 - 0.9];
  CW.top = [R.G + 2.65, R.G + 2.65];
}
const CW_M = new THREE.Matrix4(),
  CW_Q = new THREE.Quaternion(),
  CW_E = new THREE.Euler(),
  CW_P = new THREE.Vector3(),
  CW_S = new THREE.Vector3();
function CW_update(dt) {
  // the car you drive picks up dirt as it goes: slowly on the road, fast off it, faster in the wet
  const pv = PL.veh;
  if (pv && pv.dirt !== undefined && !CW.on && pv.ground && !pv.dead && pv.speed > 1)
    pv.dirt = Math.min(
      1,
      pv.dirt +
        pv.speed * dt * (onRoad(pv.pos.x, pv.pos.z) ? 1 / 12000 : 1 / 4000) * (WEATHER.wet > 0.3 ? 2.2 : 1),
    );
  const R = CW_rect(),
    me = playerXYZ();
  const near = d2(me.x, me.z, R.cx, (R.z0 + R.z1) / 2) < 160 * 160 && !PL.indoor;
  if (!CW.mesh) {
    if (!near) return;
    CW_build();
  }
  CW.mesh.visible = CW.meshT.visible = near;
  if (!near && !CW.on) return;
  // the wash running: the car on the conveyor, out of your hands
  const v = CW.v;
  if (CW.on) {
    if (PL.veh !== v || v.dead || STATE !== 'play') return CW_end(false);
    CW.t += dt;
    const zEnd = CW.dir < 0 ? R.z0 - v.def.len / 2 - 0.6 : R.z1 + v.def.len / 2 + 0.6;
    if (CW.t > 1.2) CW.z += CW.dir * CW_SPEED * dt;
    v.pos.z = CW.z;
    v.pos.x += (R.cx - v.pos.x) * Math.min(1, dt * 3);
    v.h += wrapA((CW.dir < 0 ? Math.PI : 0) - v.h) * Math.min(1, dt * 3);
    v.vel.set(0, 0, 0);
    if (v.angVel !== undefined) v.angVel = 0;
    for (const k in v.ctl) v.ctl[k] = 0;
    v.root.position.copy(v.pos);
    v.root.rotation.set(0, v.h, 0);
    // under the brushes the dirt comes off
    const scrub = R.bz.some((z) => Math.abs(v.pos.z - z) < v.def.len / 2 + 0.3);
    if (scrub) v.dirt = Math.max(0, v.dirt - dt * 0.16);
    // the spray arches and the brushes throw water
    if ((CW.fx -= dt) <= 0) {
      CW.fx = 0.05;
      for (const z of R.bz) {
        const az = z - 2.55;
        if (Math.abs(v.pos.z - az) < v.def.len / 2 + 1.5)
          for (const sx of [-1, 1])
            emit('spray', R.cx + sx * 3.3, R.G + 1 + Math.random() * 1.8, az, -sx * 5, 0.5, 0, 1);
        if (Math.abs(v.pos.z - z) < v.def.len / 2 + 0.3)
          emit('mist', R.cx + rand(-1.5, 1.5), R.G + rand(0.4, 2), z + rand(-0.5, 0.5), 0, 0.3, 0, 1);
      }
    }
    if (CW.dir * (v.pos.z - zEnd) > 0) CW_end(true);
  }
  // the brushes: still until a car comes through; then they turn, the side ones swing in to the car's sides and
  // the top one comes down onto it
  if (CW.on) CW.spin += dt * 9;
  const k = Math.min(1, dt * 4);
  R.bz.forEach((z, i) => {
    const on = CW.on && Math.abs(v.pos.z - z) < v.def.len / 2 + 0.35;
    for (const s of [0, 1]) {
      const j = i * 2 + s,
        rest = s ? R.x1 - 0.9 : R.x0 + 0.9,
        want = on ? v.pos.x + (s ? 1 : -1) * (v.def.wid / 2 + 0.42) : rest;
      CW.side[j] += (want - CW.side[j]) * k;
      CW_M.compose(
        CW_P.set(CW.side[j], R.G + 1.5, z),
        CW_Q.setFromEuler(CW_E.set(0, (s ? -1 : 1) * CW.spin, 0)),
        CW_S.set(1, 1, 1),
      );
      CW.mesh.setMatrixAt(j, CW_M);
    }
    const wantY = on ? R.G + v.def.hgt + 0.38 : R.G + 2.65;
    CW.top[i] += (wantY - CW.top[i]) * k;
    CW_M.compose(
      CW_P.set(R.cx, CW.top[i], z),
      CW_Q.setFromEuler(CW_E.set(0, CW.spin, Math.PI / 2, 'ZYX')),
      CW_S.set(1, 1, 1),
    );
    CW.meshT.setMatrixAt(i, CW_M);
  });
  CW.mesh.instanceMatrix.needsUpdate = CW.meshT.instanceMatrix.needsUpdate = true;
}
function CW_end(done) {
  const v = CW.v;
  CW.on = false;
  CW.v = null;
  if (!v) return;
  if (done) {
    v.dirt = 0;
    const g = S.garage.find((x) => x.uid === v.garageUid);
    if (g) g.dirt = 0;
    toast('Squeaky clean.', 2000);
  }
}
// the bay's mouth: a car lined up with it, slow, with room under the roof
function CW_actions(list) {
  const v = PL.veh;
  // (cars and vans: the top brush cannot rise over anything taller)
  if (CW.on || !v || v.kind !== 'car' || v.dead || WANTED.level > 0 || v.def.hgt > 2.6) return;
  const R = CW_rect();
  if (v.pos.x < R.x0 + 0.6 || v.pos.x > R.x1 - 0.6 || v.pos.z < R.z0 - 3 || v.pos.z > R.z1 + 4) return;
  if (v.speed > 4 || Math.abs(Math.cos(v.h)) < 0.85) return;
  list.push({ label: `Car wash · ${money(CW_PRICE)}`, run: CW_start, pri: 6 });
}
function CW_start() {
  const v = PL.veh;
  if (!v) return;
  if (!spend(CW_PRICE)) {
    toast('Not enough cash for the wash.');
    sfx('fail');
    return;
  }
  sfx('cash');
  // through the way the car faces, from wherever it is in the bay
  CW.dir = Math.cos(v.h) < 0 ? -1 : 1;
  CW.v = v;
  CW.on = true;
  CW.t = 0;
  CW.z = v.pos.z;
  toast('Hands off the wheel: the conveyor takes it from here.', 2600);
}
