// Draws the board, the tokens and their animations on a canvas.
// The board is turned so the local player's color always sits bottom-left.
import { START, SAFE, HOME, LAST_TRACK } from './rules.js';
import { TRACK_CELLS, BASES, cellFor, rotate } from './board.js';
import { theme, drawToken, spawnTrail, drawTrail } from './skins.js';

const STEP_MS = 130;
const ease = (t) => t * t * (3 - 2 * t);

export class BoardView {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = 0;
    this.me = 0;
    this.theme = 'classic';
    this.looks = [{}, {}, {}, {}]; // per color: { token, trail }
    this.view = null; // the state currently shown
    this.anim = null; // the move being animated
    this.flying = []; // captured tokens flying home
    this.particles = [];
    this.hint = []; // movable tokens to highlight: [{ k, to }]
    this.sel = -1; // selected token (keyboard / controller)
    this.boardImg = null;
  }

  resize(css) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.size = css;
    this.dpr = dpr;
    this.cv.style.width = this.cv.style.height = css + 'px';
    this.cv.width = this.cv.height = Math.round(css * dpr);
    this.boardImg = null;
  }

  setTheme(id) {
    if (id !== this.theme) this.boardImg = null;
    this.theme = id;
  }

  /** Board point (grid units) to canvas pixels (CSS px), after turning the board for this player. */
  px(pt) {
    const [x, y] = rotate(pt, this.me);
    const u = this.size / 15;
    return [x * u, y * u];
  }

  drawBoard() {
    const S = Math.round(this.size * this.dpr),
      u = S / 15,
      th = theme(this.theme);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const col = th.colors;
    const rr = (x, y, w, h, r) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
    };
    rr(0, 0, S, S, u * 0.6);
    g.fillStyle = th.board;
    g.fill();
    // bases
    BASES.forEach(([bx, by], i) => {
      rr(bx * u + u * 0.15, by * u + u * 0.15, u * 5.7, u * 5.7, u * 0.55);
      g.fillStyle = col[i];
      if (th.glow) {
        g.shadowColor = col[i];
        g.shadowBlur = u * 0.6;
      }
      g.fill();
      g.shadowBlur = 0;
      rr((bx + 0.9) * u, (by + 0.9) * u, u * 4.2, u * 4.2, u * 0.5);
      g.fillStyle = th.cell;
      g.fill();
      for (let k = 0; k < 4; k++) {
        const [x, y] = cellFor(i, -1, k);
        g.beginPath();
        g.arc(x * u, y * u, u * 0.62, 0, Math.PI * 2);
        g.fillStyle = col[i];
        g.globalAlpha = 0.22;
        g.fill();
        g.globalAlpha = 1;
        g.lineWidth = u * 0.07;
        g.strokeStyle = col[i];
        g.stroke();
      }
    });
    // track cells
    const cell = (x, y, fill) => {
      g.fillStyle = fill;
      g.fillRect(x * u, y * u, u, u);
      g.strokeStyle = th.line;
      g.lineWidth = Math.max(1, u * 0.045);
      g.strokeRect(x * u, y * u, u, u);
    };
    TRACK_CELLS.forEach(([x, y]) => cell(x, y, th.cell));
    for (let c4 = 0; c4 < 4; c4++) {
      const [sx, sy] = TRACK_CELLS[START[c4]];
      cell(sx, sy, col[c4]);
      for (let p = LAST_TRACK + 1; p < HOME; p++) {
        const [x, y] = cellFor(c4, p);
        cell(x - 0.5, y - 0.5, col[c4]);
      }
    }
    // stars on safe squares that aren't start squares
    g.fillStyle = th.star;
    for (const sq of SAFE) {
      if (START.includes(sq)) continue;
      const [x, y] = TRACK_CELLS[sq];
      const cx = (x + 0.5) * u,
        cy = (y + 0.5) * u;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (Math.PI / 5) * i,
          r = i % 2 ? u * 0.15 : u * 0.36;
        g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
    }
    // white arrows on start squares
    for (let c4 = 0; c4 < 4; c4++) {
      const [x, y] = TRACK_CELLS[START[c4]];
      const [nx, ny] = TRACK_CELLS[START[c4] + 1];
      g.save();
      g.translate((x + 0.5) * u, (y + 0.5) * u);
      g.rotate(Math.atan2(ny - y, nx - x));
      g.beginPath();
      g.moveTo(u * 0.28, 0);
      g.lineTo(-u * 0.18, -u * 0.25);
      g.lineTo(-u * 0.18, u * 0.25);
      g.closePath();
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.fill();
      g.restore();
    }
    // centre: four triangles
    const tri = [
      [
        [6, 9],
        [9, 9],
      ],
      [
        [6, 6],
        [6, 9],
      ],
      [
        [6, 6],
        [9, 6],
      ],
      [
        [9, 6],
        [9, 9],
      ],
    ];
    tri.forEach(([a, b], i) => {
      g.beginPath();
      g.moveTo(a[0] * u, a[1] * u);
      g.lineTo(b[0] * u, b[1] * u);
      g.lineTo(7.5 * u, 7.5 * u);
      g.closePath();
      g.fillStyle = col[i];
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,.12)';
      g.lineWidth = u * 0.04;
      g.stroke();
    });
    // outer edge
    rr(u * 0.04, u * 0.04, S - u * 0.08, S - u * 0.08, u * 0.6);
    g.lineWidth = u * (th.gold ? 0.16 : 0.08);
    g.strokeStyle = th.edge;
    g.stroke();
    this.boardImg = c;
  }

  /** Start animating a move action; resolves when it has finished. */
  animateMove(a, speed = 1) {
    return new Promise((done) => {
      const path = [];
      if (a.from === -1) path.push(cellFor(a.c, -1, a.tok), cellFor(a.c, 0));
      else for (let p = a.from; p <= a.to; p++) path.push(cellFor(a.c, p));
      const dur = (path.length - 1) * STEP_MS * speed;
      let finished = false;
      const end = () => {
        if (finished) return;
        finished = true;
        if (this.anim?.done === end) this.anim = null;
        done();
      };
      this.anim = { a, path, t0: performance.now(), dur, done: end };
      // browsers stop drawing in hidden tabs, so don't rely on draw() alone to finish
      setTimeout(end, dur + 300);
    });
  }

  flyHome(caps, speed = 1) {
    const now = performance.now();
    for (const c of caps)
      this.flying.push({
        ...c,
        t0: now,
        dur: 520 * speed,
        from: cellFor(c.c, c.from),
        to: cellFor(c.c, -1, c.tok),
      });
    return new Promise((r) => setTimeout(r, 560 * speed));
  }

  draw(now, dt) {
    const ctx = this.ctx,
      S = this.size,
      th = theme(this.theme);
    if (!S || !this.view) return;
    if (!this.boardImg) this.drawBoard();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate((-this.me * Math.PI) / 2);
    ctx.drawImage(this.boardImg, -S / 2, -S / 2, S, S);
    ctx.restore();

    const u = S / 15,
      r = u * 0.36,
      s = this.view,
      t = now / 1000;
    // where each token sits; tokens sharing a square get squeezed side by side
    const spots = new Map();
    const anim = this.anim;
    const list = [];
    for (const c of s.seats)
      s.tokens[c].forEach((p, k) => {
        if (anim && anim.a.c === c && anim.a.tok === k) return;
        if (this.flying.some((f) => f.c === c && f.tok === k)) return;
        const pt = cellFor(c, p, k);
        const key = p === -1 ? `b${c}${k}` : p === HOME ? `h${c}` : pt.join();
        if (!spots.has(key)) spots.set(key, []);
        spots.get(key).push({ c, k, p, pt });
      });
    for (const group of spots.values()) {
      const n = group.length;
      group.forEach((tk, i) => {
        let [x, y] = this.px(tk.pt);
        let rr = r;
        if (n > 1) {
          const home = tk.p === HOME;
          rr = r * (home ? 0.55 : n > 2 ? 0.62 : 0.72);
          const off = home ? u * 0.32 : u * 0.22;
          const ang = (Math.PI * 2 * i) / n - Math.PI / 4;
          x += Math.cos(ang) * off;
          y += Math.sin(ang) * off;
        }
        list.push({ ...tk, x, y, r: rr });
      });
    }
    // highlights for tokens that can move
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    for (const h of this.hint) {
      const tk = list.find((x) => x.c === s.turn && x.k === h.k);
      if (!tk) continue;
      const sel = this.sel === h.k;
      ctx.beginPath();
      ctx.arc(tk.x, tk.y, tk.r * (1.25 + pulse * 0.18), 0, Math.PI * 2);
      ctx.fillStyle = sel ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.3)';
      ctx.fill();
      ctx.lineWidth = sel ? 3.5 : 2.5;
      ctx.strokeStyle = sel ? '#fff' : th.colors[s.turn];
      ctx.stroke();
      if (sel) {
        // ghost on the target square
        const [gx, gy] = this.px(cellFor(s.turn, h.to, h.k));
        ctx.globalAlpha = 0.45 + pulse * 0.2;
        drawToken(ctx, this.looks[s.turn].token, th.colors[s.turn], gx, gy, r * 0.8, t);
        ctx.globalAlpha = 1;
      }
    }
    list.sort((a, b) => a.y - b.y);
    for (const tk of list) drawToken(ctx, this.looks[tk.c].token, th.colors[tk.c], tk.x, tk.y, tk.r, t);

    // flying captured tokens
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      const k = Math.max(0, Math.min(1, (now - f.t0) / f.dur));
      const [ax, ay] = this.px(f.from),
        [bx, by] = this.px(f.to);
      const e = ease(k);
      const x = ax + (bx - ax) * e,
        y = ay + (by - ay) * e - Math.sin(k * Math.PI) * u * 2.2;
      drawToken(ctx, this.looks[f.c].token, th.colors[f.c], x, y, r * (1 + Math.sin(k * Math.PI) * 0.3), t);
      if (k >= 1) this.flying.splice(i, 1);
    }
    // the moving token hops square to square
    if (anim) {
      const k = anim.dur ? Math.max(0, Math.min(1, (now - anim.t0) / anim.dur)) : 1;
      const segs = anim.path.length - 1,
        f = k * segs,
        i = Math.min(segs - 1, Math.floor(f)),
        local = f - i;
      const [ax, ay] = this.px(anim.path[i]),
        [bx, by] = this.px(anim.path[i + 1]);
      const hop = Math.sin(local * Math.PI);
      const x = ax + (bx - ax) * ease(local),
        y = ay + (by - ay) * ease(local) - hop * u * 0.45;
      spawnTrail(this.particles, this.looks[anim.a.c].trail || 'none', x, y + r * 0.3, r);
      drawToken(ctx, this.looks[anim.a.c].token, th.colors[anim.a.c], x, y, r * (1 + hop * 0.18), t);
      if (anim.lastStep !== i) {
        anim.lastStep = i;
        this.onStep?.(i);
      }
      if (k >= 1) {
        this.anim = null;
        anim.done();
      }
    }
    drawTrail(ctx, this.particles, dt);
    this.tokens = list; // for tapping
  }

  /** The movable token under a tap (canvas CSS px), or -1. */
  hit(x, y) {
    if (!this.tokens || !this.view) return -1;
    let best = -1,
      bd = Infinity;
    const u = this.size / 15;
    for (const h of this.hint) {
      for (const tk of this.tokens) {
        if (tk.c !== this.view.turn || tk.k !== h.k) continue;
        const d = Math.hypot(tk.x - x, tk.y - y);
        if (d < u * 0.9 && d < bd) {
          bd = d;
          best = h.k;
        }
      }
      // tapping the target square also works
      const [gx, gy] = this.px(cellFor(this.view.turn, h.to, h.k));
      const d = Math.hypot(gx - x, gy - y);
      if (d < u * 0.55 && d < bd) {
        bd = d;
        best = h.k;
      }
    }
    return best;
  }
}
