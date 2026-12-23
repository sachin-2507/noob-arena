// Textures painted on canvases at load time (no image files to download).

let ANISO = 4;
export const setAniso = (n) => (ANISO = n);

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

export const checkerTex = (cols = 16, rows = 2) =>
  canvasTex(cols * 16, rows * 16, (g) => {
    for (let x = 0; x < cols; x++)
      for (let y = 0; y < rows; y++) {
        g.fillStyle = (x + y) % 2 ? '#151515' : '#f4f4f4';
        g.fillRect(x * 16, y * 16, 16, 16);
      }
  });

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

/**
 * Advertising for made-up brands, one per row of an atlas (rows x 4:1). Each row has a dark frame;
 * `frame(row)` gives a uv inside it, for the backs and posts of boards.
 */
export const BRANDS = [
  { name: 'OILIX', tag: 'RACING OILS', bg: '#c8201c', fg: '#ffffff', mark: 'drop' },
  { name: 'GRIPPA', tag: 'TYRES THAT HOLD', bg: '#16171a', fg: '#f0c62c', mark: 'ring' },
  { name: 'BRAKKO', tag: 'STOP LATER', bg: '#eeece6', fg: '#b3161c', mark: 'disc' },
  { name: 'KINTEKO', tag: 'MOTORCYCLES', bg: '#143a96', fg: '#ffffff', mark: 'wave' },
  { name: 'TURNWERK', tag: 'PRECISION PARTS', bg: '#e8e6e0', fg: '#1a1c20', mark: 'chev' },
  { name: 'KNEE DOWN', tag: 'NOOB ARENA', bg: '#131316', fg: '#ff4338', mark: 'chev' },
  { name: 'VELOTTI', tag: 'HELMETS', bg: '#0f6b4e', fg: '#ffffff', mark: 'star' },
  { name: 'NORDLYS', tag: 'BATTERIES', bg: '#123645', fg: '#d6f0f2', mark: 'bolt' },
  { name: 'VOLTRA', tag: 'POWER CELLS', bg: '#d9580f', fg: '#ffffff', mark: 'bolt' },
  { name: 'NOOB ARENA', tag: 'PLAY FREE', bg: '#f2efe8', fg: '#131316', mark: 'star' },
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
      } else if (b.mark === 'drop') {
        g.moveTo(cx, cy - 38);
        g.bezierCurveTo(cx + 8, cy - 16, cx + 28, cy - 2, cx + 28, cy + 12);
        g.arc(cx, cy + 12, 28, 0, Math.PI);
        g.bezierCurveTo(cx - 28, cy - 2, cx - 8, cy - 16, cx, cy - 38);
        g.fill();
      } else if (b.mark === 'disc') {
        g.arc(cx, cy, 32, 0, 7);
        g.arc(cx, cy, 13, 0, 7, true);
        g.fill();
        g.fillStyle = b.bg;
        for (let i = 0; i < 12; i++) {
          g.beginPath();
          g.arc(cx + Math.cos(i * 0.5236) * 23, cy + Math.sin(i * 0.5236) * 23, 3, 0, 7);
          g.fill();
        }
        g.fillStyle = b.fg;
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
      g.font = `italic 900 ${fs}px "Exo 2", system-ui, sans-serif`;
      while (g.measureText(b.name).width > W - 150 && fs > 30)
        g.font = `italic 900 ${(fs -= 2)}px "Exo 2", system-ui, sans-serif`;
      g.fillText(b.name, 122, cy - 10);
      g.globalAlpha = 0.8;
      g.font = '700 22px "Exo 2", system-ui, sans-serif';
      g.fillText(b.tag, 125, cy + 34);
      g.globalAlpha = 1;
      // frame
      g.strokeStyle = 'rgba(20,21,24,.55)';
      g.lineWidth = 5;
      g.strokeRect(3, y + 3, W - 6, H - 6);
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
