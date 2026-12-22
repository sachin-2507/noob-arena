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
