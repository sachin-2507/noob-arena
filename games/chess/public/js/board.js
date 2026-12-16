// The chess board on a canvas: squares, highlights, pieces, move animations, and input
// (tap a piece then a square, or drag it; a cursor for keyboard and controller).
import { drawPiece } from './pieces.js';
import { typeOf, colorOf, BLACK } from './chess.js';

export const THEMES = {
  green: { label: 'Green', light: '#eeeed2', dark: '#769656' },
  wood: { label: 'Wood', light: '#f0d9b5', dark: '#b58863' },
  blue: { label: 'Blue', light: '#dee3e6', dark: '#8ca2ad' },
  purple: { label: 'Purple', light: '#ece6f6', dark: '#8c74b9' },
  night: { label: 'Night', light: '#a3adbd', dark: '#4f5d75' },
};

const ease = (t) => 1 - Math.pow(1 - t, 3);

export class BoardView {
  /**
   * opts: {
   *   movable(sq): can the player pick up the piece on sq now?
   *   targets(sq): legal destination squares for the piece on sq
   *   move(from, to, dragged): the player made a move (return false if it didn't happen)
   *   tap(sq): sound/feedback hook
   * }
   */
  constructor(canvas, opts) {
    this.cv = canvas;
    this.c = canvas.getContext('2d');
    this.o = opts;
    this.pos = new Array(64).fill(0);
    this.flipped = false;
    this.sel = -1;
    this.targetsOf = [];
    this.last = null;
    this.check = -1;
    this.cursor = -1;
    this.hintMove = null;
    this.anims = [];
    this.fades = [];
    this.drag = null;
    this.size = 320;
    this.theme = 'green';
    this.set = 'classic';
    this.showTargets = true;
    this.showCoords = true;
    this.locked = false;
    this.dirty = true;
    this.bindInput();
    const loop = (now) => {
      if (this.dirty || this.anims.length || this.fades.length || this.drag) this.draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  resize(px) {
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.size = px;
    this.cv.style.width = this.cv.style.height = px + 'px';
    this.cv.width = this.cv.height = Math.round(px * dpr);
    this.c.setTransform(this.cv.width / px, 0, 0, this.cv.width / px, 0, 0);
    this.dirty = true;
  }

  /** Square index -> top-left pixel of that square. */
  xy(sq) {
    const q = this.size / 8;
    let f = sq & 7,
      r = sq >> 3;
    if (this.flipped) {
      f = 7 - f;
      r = 7 - r;
    }
    return [f * q, r * q];
  }
  sqAt(px, py) {
    const q = this.size / 8;
    let f = Math.floor(px / q),
      r = Math.floor(py / q);
    if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
    if (this.flipped) {
      f = 7 - f;
      r = 7 - r;
    }
    return r * 8 + f;
  }

  /**
   * Shows a position. With `anim` = { from, to, piece, captured, capSq, rook: [from, to] } the move
   * slides into place; pos must already be the position after the move.
   */
  setPosition(pos, { last = null, check = -1, anim = null, fast = false } = {}) {
    this.pos = pos.slice();
    this.last = last;
    this.check = check;
    this.anims = [];
    this.fades = [];
    if (anim) {
      const now = performance.now(),
        dur = fast ? 110 : 190;
      this.anims.push({ piece: pos[anim.to], from: anim.from, to: anim.to, t0: now, dur });
      if (anim.rook)
        this.anims.push({ piece: pos[anim.rook[1]], from: anim.rook[0], to: anim.rook[1], t0: now, dur });
      if (anim.captured)
        this.fades.push({ piece: anim.captured, sq: anim.capSq ?? anim.to, t0: now, dur: dur + 80 });
    }
    this.dirty = true;
  }

  select(sq) {
    this.sel = sq;
    this.targetsOf = sq >= 0 ? this.o.targets(sq) : [];
    this.dirty = true;
  }
  clearSelection() {
    this.select(-1);
  }

  bindInput() {
    const cv = this.cv;
    const local = (e) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    cv.addEventListener('pointerdown', (e) => {
      if (this.locked) return;
      e.preventDefault();
      const [x, y] = local(e);
      const sq = this.sqAt(x, y);
      if (sq < 0) return;
      this.cursor = -1;
      // a selected piece and a legal target: move there
      if (this.sel >= 0 && this.targetsOf.includes(sq)) {
        const from = this.sel;
        this.clearSelection();
        this.o.move(from, sq, false);
        return;
      }
      if (this.o.movable(sq)) {
        const already = this.sel === sq;
        this.select(sq);
        this.o.tap?.(sq);
        this.drag = { sq, x, y, sx: x, sy: y, moved: false, already, id: e.pointerId };
        try {
          try {
            cv.setPointerCapture(e.pointerId);
          } catch (_) {} // the pointer may already be gone
        } catch {}
        return;
      }
      this.clearSelection();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const [x, y] = local(e);
      this.drag.x = x;
      this.drag.y = y;
      if (Math.hypot(x - this.drag.sx, y - this.drag.sy) > this.size / 40) this.drag.moved = true;
      this.dirty = true;
    });
    const end = (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      this.dirty = true;
      if (e.type === 'pointercancel') return;
      const [x, y] = local(e);
      const sq = this.sqAt(x, y);
      if (d.moved) {
        if (sq >= 0 && sq !== d.sq && this.targetsOf.includes(sq)) {
          this.clearSelection();
          this.o.move(d.sq, sq, true);
        }
        // dropped somewhere else: keep it selected so a tap can finish the move
      } else if (d.already && sq === d.sq) this.clearSelection(); // tap a selected piece again to put it down
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  /** Keyboard / controller: move the cursor, then press to pick up or drop. */
  moveCursor(dr, df) {
    if (this.cursor < 0) this.cursor = this.sel >= 0 ? this.sel : this.flipped ? 11 : 52;
    let r = this.cursor >> 3,
      f = this.cursor & 7;
    if (this.flipped) {
      dr = -dr;
      df = -df;
    }
    r = Math.max(0, Math.min(7, r + dr));
    f = Math.max(0, Math.min(7, f + df));
    this.cursor = r * 8 + f;
    this.dirty = true;
  }
  pressCursor() {
    if (this.locked) return;
    if (this.cursor < 0) return this.moveCursor(0, 0);
    const sq = this.cursor;
    if (this.sel >= 0 && this.targetsOf.includes(sq)) {
      const from = this.sel;
      this.clearSelection();
      this.o.move(from, sq, false);
    } else if (this.o.movable(sq)) {
      this.select(this.sel === sq ? -1 : sq);
      this.o.tap?.(sq);
    } else this.clearSelection();
  }

  draw(now = performance.now()) {
    this.dirty = false;
    const c = this.c,
      S = this.size,
      q = S / 8;
    const th = THEMES[this.theme] || THEMES.green;
    // squares
    for (let sq = 0; sq < 64; sq++) {
      const [x, y] = this.xy(sq);
      const light = ((sq >> 3) + (sq & 7)) % 2 === 0;
      c.fillStyle = light ? th.light : th.dark;
      c.fillRect(x, y, q + 0.5, q + 0.5);
    }
    const tint = (sq, color) => {
      const [x, y] = this.xy(sq);
      c.fillStyle = color;
      c.fillRect(x, y, q + 0.5, q + 0.5);
    };
    if (this.last) {
      tint(this.last.from, 'rgba(255, 222, 50, 0.42)');
      tint(this.last.to, 'rgba(255, 222, 50, 0.5)');
    }
    if (this.hintMove) {
      tint(this.hintMove.from, 'rgba(60, 170, 255, 0.45)');
      tint(this.hintMove.to, 'rgba(60, 170, 255, 0.55)');
    }
    if (this.sel >= 0) tint(this.sel, 'rgba(20, 110, 60, 0.45)');
    if (this.check >= 0) {
      const [x, y] = this.xy(this.check);
      const g = c.createRadialGradient(x + q / 2, y + q / 2, q * 0.1, x + q / 2, y + q / 2, q * 0.72);
      g.addColorStop(0, 'rgba(255, 30, 30, 0.95)');
      g.addColorStop(0.5, 'rgba(230, 20, 20, 0.55)');
      g.addColorStop(1, 'rgba(200, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(x, y, q, q);
    }
    // coordinates
    if (this.showCoords) {
      c.font = `800 ${Math.max(9, q * 0.2)}px Nunito, system-ui, sans-serif`;
      for (let i = 0; i < 8; i++) {
        const fileSq = (this.flipped ? 0 : 56) + i; // bottom row
        const [fx, fy] = this.xy(fileSq);
        const light = ((fileSq >> 3) + (fileSq & 7)) % 2 === 0;
        c.fillStyle = light ? th.dark : th.light;
        c.textAlign = 'right';
        c.textBaseline = 'bottom';
        c.fillText('abcdefgh'[fileSq & 7], fx + q - q * 0.06, fy + q - q * 0.02);
        const rankSq = i * 8 + (this.flipped ? 7 : 0); // left column
        const [rx, ry] = this.xy(rankSq);
        const light2 = ((rankSq >> 3) + (rankSq & 7)) % 2 === 0;
        c.fillStyle = light2 ? th.dark : th.light;
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.fillText(String(8 - (rankSq >> 3)), rx + q * 0.06, ry + q * 0.04);
      }
    }
    // moving pieces are drawn on top, so leave their squares out for now
    const moving = new Set(this.anims.filter((a) => now - a.t0 < a.dur).map((a) => a.to));
    this.anims = this.anims.filter((a) => now - a.t0 < a.dur);
    const dragSq = this.drag && this.drag.moved ? this.drag.sq : -1;
    for (const f of this.fades) {
      const t = (now - f.t0) / f.dur;
      if (t >= 1) continue;
      const [x, y] = this.xy(f.sq);
      drawPiece(c, typeOf(f.piece), colorOf(f.piece) === BLACK, x + q / 2, y + q / 2, q, this.set, 1 - t);
    }
    this.fades = this.fades.filter((f) => now - f.t0 < f.dur);
    for (let sq = 0; sq < 64; sq++) {
      const p = this.pos[sq];
      if (!p || moving.has(sq) || sq === dragSq) continue;
      const [x, y] = this.xy(sq);
      drawPiece(c, typeOf(p), colorOf(p) === BLACK, x + q / 2, y + q / 2, q, this.set);
    }
    // legal move markers
    if (this.showTargets && this.sel >= 0)
      for (const t of this.targetsOf) {
        const [x, y] = this.xy(t);
        c.fillStyle = 'rgba(20, 30, 20, 0.22)';
        c.strokeStyle = 'rgba(20, 30, 20, 0.22)';
        if (this.pos[t]) {
          c.lineWidth = q * 0.09;
          c.beginPath();
          c.arc(x + q / 2, y + q / 2, q * 0.45, 0, Math.PI * 2);
          c.stroke();
        } else {
          c.beginPath();
          c.arc(x + q / 2, y + q / 2, q * 0.16, 0, Math.PI * 2);
          c.fill();
        }
      }
    if (this.drag && this.drag.moved) {
      const over = this.sqAt(this.drag.x, this.drag.y);
      if (over >= 0) {
        const [x, y] = this.xy(over);
        c.strokeStyle = 'rgba(255,255,255,0.75)';
        c.lineWidth = Math.max(2, q * 0.06);
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, q - c.lineWidth, q - c.lineWidth);
      }
    }
    if (this.cursor >= 0) {
      const [x, y] = this.xy(this.cursor);
      c.strokeStyle = '#ffd23f';
      c.lineWidth = Math.max(3, q * 0.07);
      c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, q - c.lineWidth, q - c.lineWidth);
    }
    for (const a of this.anims) {
      const t = ease(Math.min(1, (now - a.t0) / a.dur));
      const [x0, y0] = this.xy(a.from),
        [x1, y1] = this.xy(a.to);
      const p = a.piece;
      drawPiece(
        c,
        typeOf(p),
        colorOf(p) === BLACK,
        x0 + (x1 - x0) * t + q / 2,
        y0 + (y1 - y0) * t + q / 2,
        q,
        this.set,
      );
    }
    if (this.drag && this.drag.moved) {
      const p = this.pos[this.drag.sq];
      if (p)
        drawPiece(
          c,
          typeOf(p),
          colorOf(p) === BLACK,
          this.drag.x,
          this.drag.y - q * 0.15,
          q * 1.22,
          this.set,
        );
    }
    if (this.anims.length || this.fades.length) this.dirty = true;
  }
}
