// Draws the pool table, balls, cue stick and aiming guide on a canvas. In portrait the table
// stands upright (rotated a quarter turn); toScreen / toTable convert between the two.
import { W, H, R, POCKETS, MOUTH, HEAD_X, FOOT } from './physics.js';

export const BALL_COLORS = [
  '#fbfbf4',
  '#f6c40f',
  '#1f53d6',
  '#e0262b',
  '#6a2db5',
  '#f2741c',
  '#0f8a44',
  '#8c1d23',
  '#111114',
];
for (let n = 9; n <= 15; n++) BALL_COLORS[n] = BALL_COLORS[n - 8];

export const FELTS = {
  green: { label: 'Green', a: '#1f8a4c', b: '#136237', rail: '#16703c' },
  blue: { label: 'Blue', a: '#1f6fb3', b: '#124b80', rail: '#155a93' },
  red: { label: 'Red', a: '#b0303a', b: '#7c1d25', rail: '#922630' },
  purple: { label: 'Purple', a: '#6a3fb0', b: '#45277a', rail: '#553090' },
  black: { label: 'Black', a: '#333842', b: '#1c1f26', rail: '#262a33' },
};
export const CUES = {
  classic: { label: 'Classic', shaft: '#f1d9a6', butt: '#5a2d12', ring: '#e8c15a' },
  ebony: { label: 'Ebony', shaft: '#efe7d8', butt: '#151515', ring: '#c9c9c9' },
  neon: { label: 'Neon', shaft: '#e6fbff', butt: '#0aa6c8', ring: '#ff3ea5' },
  gold: { label: 'Gold', shaft: '#fff2cc', butt: '#b8860b', ring: '#fff' },
};

const FRAME = 46; // wooden frame around the cushions, in table units

export class TableView {
  constructor(canvas) {
    this.cv = canvas;
    this.c = canvas.getContext('2d');
    this.portrait = false;
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.felt = 'green';
    this.cue = 'classic';
  }

  /** Fits the table (with its frame) into a w x h box at (x, y) in CSS pixels. */
  fit(cssW, cssH, x, y, w, h, portrait) {
    const dpr = Math.min(devicePixelRatio || 1, 2.5);
    this.cv.width = Math.round(cssW * dpr);
    this.cv.height = Math.round(cssH * dpr);
    this.cv.style.width = cssW + 'px';
    this.cv.style.height = cssH + 'px';
    this.dpr = dpr;
    this.portrait = portrait;
    const tw = W + FRAME * 2,
      th = H + FRAME * 2;
    const [fw, fh] = portrait ? [th, tw] : [tw, th];
    this.scale = Math.min(w / fw, h / fh);
    this.ox = x + (w - fw * this.scale) / 2;
    this.oy = y + (h - fh * this.scale) / 2;
    this.box = { x: this.ox, y: this.oy, w: fw * this.scale, h: fh * this.scale };
  }

  toScreen(x, y) {
    const s = this.scale;
    if (this.portrait) return [this.ox + (H + FRAME - y) * s, this.oy + (x + FRAME) * s];
    return [this.ox + (x + FRAME) * s, this.oy + (y + FRAME) * s];
  }
  toTable(sx, sy) {
    const s = this.scale;
    if (this.portrait) return [(sy - this.oy) / s - FRAME, H + FRAME - (sx - this.ox) / s];
    return [(sx - this.ox) / s - FRAME, (sy - this.oy) / s - FRAME];
  }

  /** Sets the canvas transform so drawing uses table units. */
  begin() {
    const c = this.c,
      d = this.dpr,
      s = this.scale;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    if (this.portrait)
      c.setTransform(0, s * d, -s * d, 0, (this.ox + (H + FRAME) * s) * d, (this.oy + FRAME * s) * d);
    else c.setTransform(s * d, 0, 0, s * d, (this.ox + FRAME * s) * d, (this.oy + FRAME * s) * d);
  }

  drawTable() {
    const c = this.c;
    const f = FELTS[this.felt] || FELTS.green;
    // frame
    const wood = c.createLinearGradient(0, -FRAME, 0, H + FRAME);
    wood.addColorStop(0, '#7a4423');
    wood.addColorStop(0.5, '#5b2f17');
    wood.addColorStop(1, '#3f1f0e');
    c.fillStyle = wood;
    roundRect(c, -FRAME, -FRAME, W + FRAME * 2, H + FRAME * 2, 30);
    c.fill();
    c.strokeStyle = 'rgba(255,220,170,0.18)';
    c.lineWidth = 2;
    roundRect(c, -FRAME + 4, -FRAME + 4, W + FRAME * 2 - 8, H + FRAME * 2 - 8, 26);
    c.stroke();
    // the bed under the cushions and inside the pocket mouths
    c.fillStyle = f.b;
    c.fillRect(-20, -20, W + 40, H + 40);
    // felt
    const g = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, f.a);
    g.addColorStop(1, f.b);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // pockets
    for (const p of POCKETS) {
      const pr = p.r - (p.y < -12 || p.y > H + 12 ? 3 : 7);
      const pg = c.createRadialGradient(p.x, p.y, 2, p.x, p.y, pr);
      pg.addColorStop(0, '#000');
      pg.addColorStop(0.8, '#0a0a0a');
      pg.addColorStop(1, '#262626');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(p.x, p.y, pr, 0, Math.PI * 2);
      c.fill();
    }
    // cushions, with the angled jaws the physics uses
    const { C, M, J } = MOUTH;
    const T = 20; // cushion width
    const quads = [];
    for (const [y, s] of [
      [0, -1],
      [H, 1],
    ]) {
      quads.push([C - J, y + s * J, C, y, W / 2 - M, y, W / 2 - M + 5, y + s * J, s, 'h']);
      quads.push([W / 2 + M - 5, y + s * J, W / 2 + M, y, W - C, y, W - C + J, y + s * J, s, 'h']);
    }
    for (const [x, s] of [
      [0, -1],
      [W, 1],
    ])
      quads.push([x + s * J, C - J, x, C, x, H - C, x + s * J, H - C + J, s, 'v']);
    for (const [x1, y1, x2, y2, x3, y3, x4, y4, s, o] of quads) {
      c.fillStyle = f.rail;
      c.beginPath();
      c.moveTo(x2, y2);
      c.lineTo(x3, y3);
      c.lineTo(x4, y4);
      if (o === 'h') {
        c.lineTo(x4, y2 + s * T);
        c.lineTo(x1, y2 + s * T);
      } else {
        c.lineTo(x2 + s * T, y4);
        c.lineTo(x2 + s * T, y1);
      }
      c.lineTo(x1, y1);
      c.closePath();
      c.fill();
      // the nose of the cushion
      c.strokeStyle = 'rgba(0,0,0,0.3)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.lineTo(x3, y3);
      c.lineTo(x4, y4);
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.08)';
      c.lineWidth = 2;
      c.beginPath();
      if (o === 'h') {
        c.moveTo(x2, y2 + s * 6);
        c.lineTo(x3, y3 + s * 6);
      } else {
        c.moveTo(x2 + s * 6, y2);
        c.lineTo(x3 + s * 6, y3);
      }
      c.stroke();
    }
    // diamonds on the frame
    c.fillStyle = 'rgba(255, 236, 200, 0.75)';
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue;
      const x = (W / 8) * i;
      diamond(c, x, -FRAME / 2 - 6);
      diamond(c, x, H + FRAME / 2 + 6);
    }
    for (let i = 1; i < 4; i++) {
      const y = (H / 4) * i;
      diamond(c, -FRAME / 2 - 6, y);
      diamond(c, W + FRAME / 2 + 6, y);
    }
    // head string and foot spot
    c.strokeStyle = 'rgba(255,255,255,0.12)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(HEAD_X, 0);
    c.lineTo(HEAD_X, H);
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath();
    c.arc(FOOT.x, FOOT.y, 3, 0, Math.PI * 2);
    c.fill();
  }

  /** A ball at table position; scale < 1 while it drops into a pocket. */
  drawBall(n, x, y, { scale = 1, alpha = 1, ring = null, roll = 0 } = {}) {
    const c = this.c,
      r = R * scale;
    c.save();
    c.globalAlpha = alpha;
    // shadow
    c.fillStyle = 'rgba(0,0,0,0.32)';
    c.beginPath();
    c.ellipse(x + 3, y + 4, r * 1.02, r * 0.9, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.save();
    c.clip();
    if (n >= 9) {
      c.fillStyle = '#f7f5ec';
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
      c.fillStyle = BALL_COLORS[n];
      // the stripe turns a little as the ball rolls
      c.save();
      c.translate(x, y);
      c.rotate(roll);
      c.fillRect(-r, -r * 0.56, 2 * r, r * 1.12);
      c.restore();
    } else {
      c.fillStyle = BALL_COLORS[n];
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    if (n > 0) {
      c.fillStyle = '#fbfbf4';
      c.beginPath();
      c.arc(x, y, r * 0.46, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#16161a';
      c.font = `900 ${r * (n > 9 ? 0.56 : 0.66)}px Nunito, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.save();
      c.translate(x, y + r * 0.04);
      if (this.portrait) c.rotate(-Math.PI / 2);
      c.fillText(String(n), 0, 0);
      c.restore();
    } else {
      // a red dot on the cue ball, like a practice ball
      c.fillStyle = 'rgba(220, 40, 40, 0.7)';
      c.beginPath();
      c.arc(x + r * 0.25, y - r * 0.15, r * 0.12, 0, Math.PI * 2);
      c.fill();
    }
    // shading and shine
    const sh = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
    sh.addColorStop(0, 'rgba(255,255,255,0.55)');
    sh.addColorStop(0.25, 'rgba(255,255,255,0.08)');
    sh.addColorStop(0.75, 'rgba(0,0,0,0.05)');
    sh.addColorStop(1, 'rgba(0,0,0,0.42)');
    c.fillStyle = sh;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
    c.restore();
    if (ring) {
      c.strokeStyle = ring;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(x, y, r + 3.5, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  /** Aiming guide: line to the contact point, ghost ball, and where both balls go. */
  drawGuide(cue, info, ok, long = true) {
    if (!info) return;
    const c = this.c;
    c.save();
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 2;
    c.setLineDash([]);
    c.beginPath();
    c.moveTo(cue.x, cue.y);
    c.lineTo(info.x, info.y);
    c.stroke();
    c.beginPath();
    c.arc(info.x, info.y, R, 0, Math.PI * 2);
    c.strokeStyle = ok ? 'rgba(255,255,255,0.9)' : 'rgba(255,80,80,0.95)';
    c.stroke();
    if (!ok) {
      c.beginPath();
      c.moveTo(info.x - 6, info.y - 6);
      c.lineTo(info.x + 6, info.y + 6);
      c.moveTo(info.x + 6, info.y - 6);
      c.lineTo(info.x - 6, info.y + 6);
      c.stroke();
    }
    if (info.ball >= 0 && ok) {
      const len = long ? 50 + 110 * Math.max(0.2, info.cut) : 40; // the thinner the cut, the further the cue ball goes
      const bx = info.x + info.nx * 2 * R,
        by = info.y + info.ny * 2 * R;
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + info.nx * (long ? 140 : 60), by + info.ny * (long ? 140 : 60));
      c.stroke();
      if (info.tx || info.ty) {
        c.strokeStyle = 'rgba(255,255,255,0.4)';
        c.setLineDash([5, 5]);
        c.beginPath();
        c.moveTo(info.x, info.y);
        c.lineTo(info.x + info.tx * len, info.y + info.ty * len);
        c.stroke();
      }
    }
    c.restore();
  }

  /** The cue stick behind the cue ball, pointing along (dx, dy), pulled back by `pull` table units. */
  drawCue(cue, dx, dy, pull) {
    const c = this.c;
    const k = CUES[this.cue] || CUES.classic;
    const start = R + 5 + pull,
      len = 560;
    const ax = cue.x - dx * start,
      ay = cue.y - dy * start;
    const bx = cue.x - dx * (start + len),
      by = cue.y - dy * (start + len);
    const nx = -dy,
      ny = dx;
    c.save();
    // shadow
    c.strokeStyle = 'rgba(0,0,0,0.3)';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ax + 6, ay + 8);
    c.lineTo(bx + 6, by + 8);
    c.stroke();
    // tapered stick
    const tip = 3.2,
      butt = 7.5;
    const part = (t0, t1, color) => {
      const p = (t) => [ax + (bx - ax) * t, ay + (by - ay) * t, tip + (butt - tip) * t];
      const [x0, y0, w0] = p(t0),
        [x1, y1, w1] = p(t1);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x0 + nx * w0, y0 + ny * w0);
      c.lineTo(x1 + nx * w1, y1 + ny * w1);
      c.lineTo(x1 - nx * w1, y1 - ny * w1);
      c.lineTo(x0 - nx * w0, y0 - ny * w0);
      c.closePath();
      c.fill();
    };
    part(0, 0.012, '#2b6fd6'); // chalked tip
    part(0.012, 0.03, '#f8f8f2'); // ferrule
    part(0.03, 0.62, k.shaft);
    part(0.62, 0.64, k.ring);
    part(0.64, 1, k.butt);
    part(0.9, 0.92, k.ring);
    c.restore();
  }

  /** A soft circle showing where the cue ball can be placed. */
  drawPlacing(x, y, ok) {
    const c = this.c;
    c.save();
    c.strokeStyle = ok ? 'rgba(255,255,255,0.85)' : 'rgba(255,70,70,0.95)';
    c.lineWidth = 2.5;
    c.setLineDash([6, 5]);
    c.beginPath();
    c.arc(x, y, R + 9, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  drawKitchen() {
    const c = this.c;
    c.save();
    c.fillStyle = 'rgba(255,255,255,0.06)';
    c.fillRect(0, 0, HEAD_X, H);
    c.restore();
  }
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
function diamond(c, x, y) {
  c.beginPath();
  c.moveTo(x, y - 5);
  c.lineTo(x + 4, y);
  c.lineTo(x, y + 5);
  c.lineTo(x - 4, y);
  c.closePath();
  c.fill();
}
