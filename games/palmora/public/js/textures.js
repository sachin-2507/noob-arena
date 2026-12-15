/* Palmora textures: every surface is drawn on a canvas at load time, so the game ships no image files. */
'use strict';

const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function canvasTex(w, h, draw, opts) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  if (!opts || opts.srgb !== false) t.encoding = THREE.sRGBEncoding;
  return t;
}
function noise(g, w, h, n, a, light) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

/* ---- building facades: each texture tile is 12 m wide and 10.5 m tall (3 windows x 3 floors) ---- */
function facadePair(kind) {
  const W = 256,
    H = 224;
  const lit = [];
  for (let i = 0; i < 9; i++) lit.push(Math.random() < 0.42);
  const win = (draw) => {
    for (let fy = 0; fy < 3; fy++)
      for (let fx = 0; fx < 3; fx++) draw(fx * (W / 3), fy * (H / 3), W / 3, H / 3, fy * 3 + fx);
  };
  const map = canvasTex(W, H, (g) => {
    if (kind === 'glass') {
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#8fb4cc');
      gr.addColorStop(0.5, '#5d87a6');
      gr.addColorStop(1, '#a9c6d8');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#e8eef2';
      for (let x = 0; x <= W; x += W / 6) g.fillRect(x - 2, 0, 4, H);
      for (let y = 0; y <= H; y += H / 3) g.fillRect(0, y - 3, W, 6);
    } else if (kind === 'office') {
      g.fillStyle = '#e9e5dc';
      g.fillRect(0, 0, W, H);
      noise(g, W, H, 900, 0.08);
      win((x, y, w, h) => {
        g.fillStyle = '#3e5568';
        g.fillRect(x + 6, y + 14, w - 12, h - 30);
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.fillRect(x + 6, y + 14, w - 12, 6);
      });
    } else if (kind === 'brick') {
      g.fillStyle = '#9a5642';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(60,30,20,0.35)';
      for (let y = 0; y < H; y += 7) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
        for (let x = (y / 7) % 2 ? 0 : 8; x < W; x += 16) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x, y + 7);
          g.stroke();
        }
      }
      noise(g, W, H, 1500, 0.12);
      win((x, y, w, h) => {
        g.fillStyle = '#e7dfcf';
        g.fillRect(x + 16, y + 12, w - 32, h - 22);
        g.fillStyle = '#2f3f4c';
        g.fillRect(x + 20, y + 16, w - 40, h - 30);
        g.fillStyle = '#e7dfcf';
        g.fillRect(x + w / 2 - 2, y + 16, 4, h - 30);
      });
    } else if (kind === 'stucco') {
      g.fillStyle = '#f4efe6';
      g.fillRect(0, 0, W, H);
      noise(g, W, H, 1200, 0.06);
      win((x, y, w, h) => {
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(x + 10, y + h - 14, w - 20, 5);
        g.fillStyle = '#4d7f95';
        g.fillRect(x + 14, y + 14, w - 28, h - 34);
        g.fillStyle = 'rgba(255,255,255,0.3)';
        g.fillRect(x + 14, y + 14, w - 28, 5);
        g.fillStyle = '#ffffff';
        g.fillRect(x + 8, y + h - 18, w - 16, 4);
      });
    } else if (kind === 'house') {
      g.fillStyle = '#f2ece1';
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 2);
      win((x, y, w, h, i) => {
        if (i % 2) return;
        g.fillStyle = '#ffffff';
        g.fillRect(x + 18, y + 14, w - 36, h - 30);
        g.fillStyle = '#3a5566';
        g.fillRect(x + 22, y + 18, w - 44, h - 38);
      });
    } else if (kind === 'warehouse') {
      g.fillStyle = '#c9cdd1';
      g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 8) {
        g.fillStyle = x % 16 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)';
        g.fillRect(x, 0, 4, H);
      }
      noise(g, W, H, 700, 0.1);
      g.fillStyle = '#6f7f8c';
      g.fillRect(0, 10, W, 14);
    } else if (kind === 'shop') {
      // ground-floor storefront: one 12 m tile = big windows + a door
      g.fillStyle = '#ece6da';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#2b3d4a';
      g.fillRect(8, 60, W - 16, H - 60);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      for (let x = 8; x < W - 8; x += 60) g.fillRect(x, 60, 3, H - 60);
      g.fillStyle = '#1b262e';
      g.fillRect(W / 2 - 22, 90, 44, H - 90);
      g.fillStyle = '#c94f3d';
      g.fillRect(0, 34, W, 22);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let x = 0; x < W; x += 20) g.fillRect(x, 34, 10, 22);
    }
  });
  const emis = canvasTex(W, H, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    if (kind === 'glass') {
      for (let i = 0; i < 18; i++) {
        if (Math.random() < 0.5) continue;
        g.fillStyle = Math.random() < 0.7 ? '#ffe2a8' : '#cfe6ff';
        g.fillRect((i % 6) * (W / 6) + 3, Math.floor(i / 6) * (H / 3) + 4, W / 6 - 6, H / 3 - 8);
      }
    } else if (kind === 'shop') {
      g.fillStyle = '#ffd9a0';
      g.fillRect(8, 60, W - 16, H - 60);
    } else if (kind !== 'warehouse') {
      win((x, y, w, h, i) => {
        if (!lit[i] || (kind === 'house' && i % 2)) return;
        g.fillStyle = Math.random() < 0.8 ? '#ffd79a' : '#bcd8ff';
        if (kind === 'office') g.fillRect(x + 6, y + 14, w - 12, h - 30);
        else if (kind === 'brick') g.fillRect(x + 20, y + 16, w - 40, h - 30);
        else if (kind === 'stucco') g.fillRect(x + 14, y + 14, w - 28, h - 34);
        else g.fillRect(x + 22, y + 18, w - 44, h - 38);
      });
    }
  });
  return { map, emis };
}

/* ---- ground ---- */
const TX = {};
TX.asphalt = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#3b3e42';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 5000, 0.25);
  noise(g, w, h, 1500, 0.08, true);
  for (let i = 0; i < 4; i++) {
    g.strokeStyle = 'rgba(20,20,20,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    let x = Math.random() * w,
      y = Math.random() * h;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo((x += rand(-20, 20)), (y += rand(-20, 20)));
    g.stroke();
  }
});
TX.sidewalk = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#bdb8ae';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 3000, 0.1);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);
  for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 2);
});
TX.plaza = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d4cbbb';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32)
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,100,80' : '255,255,255'},${Math.random() * 0.12})`;
      g.fillRect(x + 1, y + 1, 30, 30);
    }
  noise(g, w, h, 2000, 0.08);
});
TX.grass = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5f8f3e';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random();
    g.fillStyle =
      v < 0.5 ? 'rgba(40,80,20,0.35)' : v < 0.8 ? 'rgba(140,180,80,0.3)' : 'rgba(120,110,50,0.25)';
    g.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 3);
  }
});
TX.sand = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d9c08e';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 8000, 0.12);
  noise(g, w, h, 3000, 0.2, true);
});
TX.roof = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#7b7d80';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 4000, 0.25);
  noise(g, w, h, 1500, 0.15, true);
});
TX.tiles = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#b5553b';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, y + 13, w, 3);
    for (let x = (y / 16) % 2 ? 0 : 8; x < w; x += 16) g.fillRect(x, y, 2, 16);
  }
  noise(g, w, h, 1500, 0.15);
});
TX.wood = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a6440';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, y, w, 2);
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(60,35,15,${Math.random() * 0.3})`;
    g.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 1);
  }
});
TX.runway = canvasTex(64, 512, (g, w, h) => {
  g.fillStyle = '#34373a';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 3000, 0.25);
  g.fillStyle = '#f2f2f2';
  for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 2, y, 4, 34);
  g.fillRect(2, 0, 3, h);
  g.fillRect(w - 5, 0, 3, h);
});
TX.waterN = canvasTex(
  256,
  256,
  (g, w, h) => {
    // a soft bumpy normal map built from overlapping blobs
    const img = g.createImageData(w, h);
    const hgt = new Float32Array(w * h);
    for (let k = 0; k < 140; k++) {
      const cx = Math.random() * w,
        cy = Math.random() * h,
        r = 6 + Math.random() * 22,
        a = Math.random() < 0.5 ? 1 : -1;
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) {
          const d = Math.hypot(x, y) / r;
          if (d > 1) continue;
          const px = (Math.floor(cx + x) + w) % w,
            py = (Math.floor(cy + y) + h) % h;
          hgt[py * w + px] += a * Math.cos(d * Math.PI * 0.5);
        }
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const hx = hgt[y * w + ((x + 1) % w)] - hgt[y * w + ((x - 1 + w) % w)];
        const hy = hgt[((y + 1) % h) * w + x] - hgt[((y - 1 + h) % h) * w + x];
        const i = (y * w + x) * 4;
        img.data[i] = clamp(128 - hx * 40, 0, 255);
        img.data[i + 1] = clamp(128 - hy * 40, 0, 255);
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  },
  { srgb: false },
);
TX.cloud = canvasTex(256, 128, (g, w, h) => {
  for (let i = 0; i < 26; i++) {
    const x = w * 0.15 + Math.random() * w * 0.7,
      y = h * 0.35 + Math.random() * h * 0.35,
      r = 18 + Math.random() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});
TX.glow = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
});
TX.frond = canvasTex(64, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = '#3c6e2a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(w / 2, 0);
  g.lineTo(w / 2, h);
  g.stroke();
  for (let y = 6; y < h - 4; y += 5) {
    const len = (w / 2 - 2) * Math.sin((y / h) * Math.PI) + 4;
    g.strokeStyle = Math.random() < 0.5 ? '#4f8a35' : '#5f9c3e';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w / 2, y);
    g.lineTo(w / 2 - len, y + 10);
    g.moveTo(w / 2, y);
    g.lineTo(w / 2 + len, y + 10);
    g.stroke();
  }
});

/* billboards: made-up brands only */
function adTex(i) {
  const ads = [
    ['SUNNY COLA', 'Taste the sunshine', '#ff4f5e', '#ffd23f'],
    ['PALMORA FM', '104.2 · all hits, all day', '#3a2aa8', '#36e0ff'],
    ['BEACH BURGER', 'Double stack. Double happy.', '#f28b1d', '#fff3d6'],
    ['VORTEX', 'Built for speed', '#111418', '#ff3d6e'],
    ['SKYLARK AIR', 'Fly the coast today', '#0a6fb8', '#ffffff'],
    ['FRESH THREADS', 'New season drop', '#e9e4da', '#d6336c'],
  ];
  const a = ads[i % ads.length];
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = a[2];
    g.fillRect(0, 0, w, h);
    g.fillStyle = a[3];
    g.font = '900 72px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(a[0], w / 2, h / 2 + 4);
    g.font = '700 30px system-ui, sans-serif';
    g.globalAlpha = 0.85;
    g.fillText(a[1], w / 2, h / 2 + 56);
  });
}
function signTex(text, bg, fg) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4, w - 30);
  });
}
