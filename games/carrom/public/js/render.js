// Draws the carrom board, coins, striker and aiming guide on a canvas. The board can be turned
// half a circle so each player sees their own baseline at the bottom.
import { S, CR, SR, PR, POCKETS, BASE, BASE_MIN, BASE_MAX, QUEEN } from './physics.js';

export const BOARDS = {
  maple: { label: 'Maple', a: '#f6dfae', b: '#e6c07e', frame: '#5a2e14', line: '#3b2412', accent: '#c8323c' },
  teak: { label: 'Teak', a: '#e8bf83', b: '#c99452', frame: '#3c1f0e', line: '#2b170a', accent: '#b3242f' },
  ash: { label: 'Ash', a: '#f3ece0', b: '#dccfb8', frame: '#4a4a52', line: '#30303a', accent: '#2f6fd0' },
  rose: { label: 'Rose', a: '#f8d9cf', b: '#e8b4a5', frame: '#6b2639', line: '#4a1626', accent: '#7c3aed' },
};
export const STRIKERS = {
  classic: { label: 'Classic', a: '#fafafa', b: '#cfd6de', ring: '#2f6fd0' },
  ruby: { label: 'Ruby', a: '#ffe1e1', b: '#f2a0a0', ring: '#c8323c' },
  jade: { label: 'Jade', a: '#e3fbe9', b: '#9fdcb0', ring: '#13804a' },
  gold: { label: 'Gold', a: '#fff6cf', b: '#f0cf63', ring: '#9a6b00' },
};
export const COIN_COLORS = { white: '#f3e7cc', black: '#262626', queen: '#d0283a' };

const F = 70; // frame width in board units

export class BoardView {
  constructor(canvas) {
    this.cv = canvas;
    this.c = canvas.getContext('2d');
    this.flip = false;
    this.scale = 1;
    this.board = 'maple';
    this.striker = 'classic';
  }

  fit(cssW, cssH, x, y, w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2.5);
    this.cv.width = Math.round(cssW * dpr);
    this.cv.height = Math.round(cssH * dpr);
    this.cv.style.width = cssW + 'px';
    this.cv.style.height = cssH + 'px';
    this.dpr = dpr;
    const full = S + 2 * F;
    this.scale = Math.min(w / full, h / full);
    this.ox = x + (w - full * this.scale) / 2;
    this.oy = y + (h - full * this.scale) / 2;
    this.box = { x: this.ox, y: this.oy, w: full * this.scale, h: full * this.scale };
  }
  toScreen(x, y) {
    if (this.flip) [x, y] = [S - x, S - y];
    return [this.ox + (x + F) * this.scale, this.oy + (y + F) * this.scale];
  }
  toBoard(sx, sy) {
    let x = (sx - this.ox) / this.scale - F,
      y = (sy - this.oy) / this.scale - F;
    if (this.flip) [x, y] = [S - x, S - y];
    return [x, y];
  }

  begin() {
    const c = this.c,
      d = this.dpr,
      s = this.scale;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    if (this.flip)
      c.setTransform(-s * d, 0, 0, -s * d, (this.ox + (S + F) * s) * d, (this.oy + (S + F) * s) * d);
    else c.setTransform(s * d, 0, 0, s * d, (this.ox + F * s) * d, (this.oy + F * s) * d);
  }

  drawBoard() {
    const c = this.c;
    const k = BOARDS[this.board] || BOARDS.maple;
    // frame
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = 40;
    c.shadowOffsetY = 12;
    c.fillStyle = k.frame;
    roundRect(c, -F, -F, S + 2 * F, S + 2 * F, 34);
    c.fill();
    c.restore();
    const fg = c.createLinearGradient(-F, -F, S + F, S + F);
    fg.addColorStop(0, 'rgba(255,255,255,0.14)');
    fg.addColorStop(0.5, 'rgba(255,255,255,0)');
    fg.addColorStop(1, 'rgba(0,0,0,0.2)');
    c.fillStyle = fg;
    roundRect(c, -F, -F, S + 2 * F, S + 2 * F, 34);
    c.fill();
    // playing surface with a soft grain
    const g = c.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.75);
    g.addColorStop(0, k.a);
    g.addColorStop(1, k.b);
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    c.save();
    c.beginPath();
    c.rect(0, 0, S, S);
    c.clip();
    c.strokeStyle = 'rgba(120, 70, 20, 0.06)';
    c.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const y0 = (i / 26) * S + 10;
      c.beginPath();
      c.moveTo(0, y0);
      c.bezierCurveTo(S * 0.3, y0 + 14 * Math.sin(i * 1.7), S * 0.7, y0 - 14 * Math.cos(i * 1.3), S, y0 + 6);
      c.stroke();
    }
    c.restore();
    // inner edge shadow
    c.strokeStyle = 'rgba(0,0,0,0.25)';
    c.lineWidth = 4;
    c.strokeRect(2, 2, S - 4, S - 4);

    c.strokeStyle = k.line;
    c.lineWidth = 2.5;
    // baselines on all four sides: two lines ending in red circles
    for (let side = 0; side < 4; side++) {
      c.save();
      c.translate(S / 2, S / 2);
      c.rotate((side * Math.PI) / 2);
      c.translate(-S / 2, -S / 2);
      const y = S - BASE;
      c.beginPath();
      c.moveTo(BASE_MIN, y - CR);
      c.lineTo(BASE_MAX, y - CR);
      c.moveTo(BASE_MIN, y + CR);
      c.lineTo(BASE_MAX, y + CR);
      c.stroke();
      for (const x of [BASE_MIN, BASE_MAX]) {
        c.fillStyle = k.accent;
        c.beginPath();
        c.arc(x, y, CR - 3, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(x, y, CR, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
    // corner arrows pointing at the pockets
    for (const P of POCKETS) {
      const sx = Math.sign(P.x - S / 2),
        sy = Math.sign(P.y - S / 2);
      const x0 = S / 2 + sx * 165,
        y0 = S / 2 + sy * 165;
      const x1 = P.x - sx * 80,
        y1 = P.y - sy * 80;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x1 - sx * 22, y1 - sy * 6);
      c.moveTo(x1, y1);
      c.lineTo(x1 - sx * 6, y1 - sy * 22);
      c.stroke();
      c.beginPath();
      c.arc(x0 + sx * 18, y0 + sy * 18, 18, 0, Math.PI * 2);
      c.stroke();
    }
    // centre circles and a flower
    c.beginPath();
    c.arc(S / 2, S / 2, 160, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(S / 2, S / 2, 150, 0, Math.PI * 2);
    c.stroke();
    c.save();
    c.translate(S / 2, S / 2);
    c.fillStyle = k.accent;
    c.globalAlpha = 0.85;
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(14, -40, 0, -70);
      c.quadraticCurveTo(-14, -40, 0, 0);
      c.fill();
    }
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(0, 0, CR + 4, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    // pockets
    for (const P of POCKETS) {
      const pg = c.createRadialGradient(P.x, P.y, 4, P.x, P.y, PR + 2);
      pg.addColorStop(0, '#000');
      pg.addColorStop(0.8, '#111');
      pg.addColorStop(1, '#3a3a3a');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(P.x, P.y, PR, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.5)';
      c.lineWidth = 3;
      c.stroke();
    }
  }

  drawCoin(n, x, y, { scale = 1, alpha = 1, ring = null } = {}) {
    const c = this.c;
    const r = CR * scale;
    const col = n === QUEEN ? COIN_COLORS.queen : n <= 9 ? COIN_COLORS.white : COIN_COLORS.black;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.beginPath();
    c.arc(x + 2.5, y + 3.5, r, 0, Math.PI * 2);
    c.fill();
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, lighten(col, n > 9 && n !== QUEEN ? 0.28 : 0.35));
    g.addColorStop(1, col);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    // carved rings
    c.strokeStyle = n > 9 && n !== QUEEN ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.2)';
    c.lineWidth = 1.6;
    for (const f of [0.78, 0.5]) {
      c.beginPath();
      c.arc(x, y, r * f, 0, Math.PI * 2);
      c.stroke();
    }
    if (n === QUEEN) {
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath();
      c.arc(x, y, r * 0.18, 0, Math.PI * 2);
      c.fill();
    }
    if (ring) {
      c.strokeStyle = ring;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, r + 4, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  drawStriker(x, y, { alpha = 1, bad = false, scale = 1 } = {}) {
    const c = this.c;
    const k = STRIKERS[this.striker] || STRIKERS.classic;
    const r = SR * scale;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.arc(x + 3, y + 4, r, 0, Math.PI * 2);
    c.fill();
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, k.a);
    g.addColorStop(1, k.b);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = k.ring;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, r * 0.72, 0, Math.PI * 2);
    c.stroke();
    // a small star in the middle
    c.fillStyle = k.ring;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? r * 0.16 : r * 0.38;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    if (bad) {
      c.strokeStyle = 'rgba(220,40,40,0.95)';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y, r + 4, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  /** The aiming line, a ghost striker where it touches, the coin's path; and the pull-back arrow. */
  drawGuide(sx, sy, dx, dy, info, power, ok, long) {
    const c = this.c;
    c.save();
    if (info) {
      c.strokeStyle = 'rgba(255,255,255,0.95)';
      c.shadowColor = 'rgba(0,0,0,0.5)';
      c.shadowBlur = 4;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(sx + dx * SR, sy + dy * SR);
      c.lineTo(info.x, info.y);
      c.stroke();
      c.beginPath();
      c.arc(info.x, info.y, SR, 0, Math.PI * 2);
      c.strokeStyle = ok ? 'rgba(255,255,255,0.95)' : 'rgba(230,50,50,0.95)';
      c.stroke();
      if (info.coin >= 0) {
        const bx = info.x + info.nx * (SR + CR),
          by = info.y + info.ny * (SR + CR);
        const len = long ? 220 : 80;
        c.strokeStyle = ok ? 'rgba(255,255,255,0.85)' : 'rgba(230,50,50,0.8)';
        c.setLineDash([10, 8]);
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx + info.nx * len, by + info.ny * len);
        c.stroke();
        c.setLineDash([]);
      }
    }
    // pull-back arrow showing power
    if (power > 0.01) {
      const L = 40 + power * 170;
      const col = power < 0.5 ? '#ffd23f' : power < 0.8 ? '#ff8a2b' : '#ff3b3b';
      c.shadowBlur = 0;
      c.strokeStyle = col;
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(sx - dx * (SR + 8), sy - dy * (SR + 8));
      c.lineTo(sx - dx * (SR + 8 + L), sy - dy * (SR + 8 + L));
      c.stroke();
    }
    c.restore();
  }
}

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  const f = (v) => Math.round(v + (255 - v) * amt);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
