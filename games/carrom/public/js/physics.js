// Carrom board physics. Fixed time steps and only + - * / and sqrt, so a shot plays out exactly the
// same way on every phone and on the server: the server replays each shot to decide what happened,
// and the players' screens replay it to show it.
//
// Board units: the playing surface is 1000 x 1000, (0, 0) is the top-left corner. Piece 0 is the
// striker, 1-9 white coins, 10-18 black coins, 19 the queen.

export const S = 1000; // board size
export const CR = 22; // coin radius
export const SR = 29; // striker radius
export const STEP = 1 / 480; // seconds per physics step
export const MAX_SPEED = 3300; // striker speed at full power, units per second
const FRICTION = 430; // sliding friction, units/s^2
const DRAG = 0.7; // speed-proportional slowdown, 1/s
const DISC_E = 0.9; // coin-coin restitution
export const WALL_E = 0.72; // rebound off the frame
const STOP = 5; // below this speed a piece stops
const STRIKER_MASS = 2.6; // a striker is heavier than a coin

export const PR = 40; // pocket radius
export const POCKETS = [
  { x: PR + 3, y: PR + 3 },
  { x: S - PR - 3, y: PR + 3 },
  { x: PR + 3, y: S - PR - 3 },
  { x: S - PR - 3, y: S - PR - 3 },
];
export const BASE = 140; // baseline distance from the edge
export const BASE_HALF = 318; // half the baseline's length
export const BASE_MIN = S / 2 - BASE_HALF,
  BASE_MAX = S / 2 + BASE_HALF;
export const CENTER = { x: S / 2, y: S / 2 };

export const radius = (n) => (n === 0 ? SR : CR);
export const isWhite = (n) => n >= 1 && n <= 9;
export const isBlack = (n) => n >= 10 && n <= 18;
export const QUEEN = 19;

/** The opening position: the queen in the middle, two rings of coins around her. */
export function setup(rnd = Math.random) {
  const p = [{ n: 0, x: S / 2, y: S - BASE, on: false }];
  for (let n = 1; n <= 19; n++) p.push({ n, x: 0, y: 0, on: true });
  const d = 2 * CR + 0.4;
  const put = (n, x, y) => Object.assign(p[n], { x: S / 2 + x, y: S / 2 + y });
  put(QUEEN, 0, 0);
  // inner ring of 6, alternating colours
  const inner = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    inner.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  // outer ring of 12: six straight out from the inner ones and six in the gaps
  const outer = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    outer.push([Math.cos(a) * d * 2, Math.sin(a) * d * 2]);
    const b = a + Math.PI / 6;
    const r2 = d * Math.sqrt(3);
    outer.push([Math.cos(b) * r2, Math.sin(b) * r2]);
  }
  // the classic pattern: whites and blacks alternate round the inner ring; in the outer ring each
  // coin straight out from an inner one is the other colour, the gap coins alternate
  const turn = rnd() < 0.5 ? 0 : 1;
  let w = 1,
    b = 10;
  for (let k = 0; k < 6; k++) {
    const white = (k + turn) % 2 === 0;
    put(white ? w++ : b++, inner[k][0], inner[k][1]);
  }
  for (let k = 0; k < 12; k++) {
    const white = k % 2 === 0 ? (k / 2 + turn) % 2 === 1 : ((k - 1) / 2 + turn) % 2 === 0;
    put(white ? w++ : b++, outer[k][0], outer[k][1]);
  }
  return p;
}

/** The baseline y for a seat: seat 0 plays from the bottom, seat 1 from the top. */
export const baseY = (seat) => (seat === 0 ? S - BASE : BASE);

/** Can the striker go at x on this seat's baseline (inside the line, not on a coin)? */
export function canPlace(pieces, x, seat) {
  if (!(x >= BASE_MIN && x <= BASE_MAX)) return false;
  const y = baseY(seat);
  for (const c of pieces)
    if (
      c.n !== 0 &&
      c.on &&
      (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < (SR + CR + 0.5) * (SR + CR + 0.5)
    )
      return false;
  return true;
}

/** A free spot as near (x, y) as possible, for coins that go back to the centre. */
export function freeSpot(pieces, x, y, r = CR) {
  const ok = (px, py) => {
    if (px < r + 1 || px > S - r - 1 || py < r + 1 || py > S - r - 1) return false;
    for (const c of pieces)
      if (
        c.on &&
        (c.x - px) * (c.x - px) + (c.y - py) * (c.y - py) < (r + radius(c.n) + 0.5) * (r + radius(c.n) + 0.5)
      )
        return false;
    return true;
  };
  if (ok(x, y)) return { x, y };
  for (let ring = 1; ring < 40; ring++) {
    const rr = ring * 8;
    const steps = 8 + ring * 4;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * rr,
        py = y + Math.sin(a) * rr;
      if (ok(px, py)) return { x: px, y: py };
    }
  }
  return { x, y };
}

/**
 * A shot in progress. new Sim(pieces, shot) copies the pieces (the striker must be on); step()
 * advances one time step and returns false when everything has stopped.
 * shot = { dx, dy (unit direction), power 0..1 }
 */
export class Sim {
  constructor(pieces, shot) {
    this.b = pieces.map((c) => ({ n: c.n, x: c.x, y: c.y, vx: 0, vy: 0, on: c.on, r: radius(c.n) }));
    const st = this.b[0];
    const power = clamp(shot.power, 0, 1);
    const sp = MAX_SPEED * (0.06 + 0.94 * power * power);
    let dx = +shot.dx || 0,
      dy = +shot.dy || 0;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    st.vx = (dx / l) * sp;
    st.vy = (dy / l) * sp;
    this.events = [];
    this.potted = []; // in the order they went down
    this.firstHit = -1;
    this.steps = 0;
    this.moving = true;
  }

  step() {
    if (!this.moving) return false;
    this.steps++;
    const bs = this.b,
      dt = STEP;
    let any = false;
    for (const c of bs) {
      if (!c.on) continue;
      const sp = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
      if (sp === 0) continue;
      const dec = (FRICTION + DRAG * sp) * dt;
      if (sp <= dec || sp < STOP) {
        c.vx = c.vy = 0;
        continue;
      }
      const k = (sp - dec) / sp;
      c.vx *= k;
      c.vy *= k;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      any = true;
    }
    // disc - disc, a few passes so a hit travels through touching coins in one go
    const n = bs.length;
    for (let pass = 0; pass < 8; pass++) {
      let resolved = 0;
      for (let i = 0; i < n; i++) {
        const a = bs[i];
        if (!a.on) continue;
        for (let j = i + 1; j < n; j++) {
          const b = bs[j];
          if (!b.on) continue;
          const rr = a.r + b.r;
          const dx = b.x - a.x,
            dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= (rr + 0.1) * (rr + 0.1) || d2 === 0) continue;
          const d = Math.sqrt(d2),
            nx = dx / d,
            ny = dy / d;
          const ma = a.n === 0 ? STRIKER_MASS : 1,
            mb = b.n === 0 ? STRIKER_MASS : 1;
          if (d < rr) {
            const over = rr - d;
            a.x -= nx * over * (mb / (ma + mb));
            a.y -= ny * over * (mb / (ma + mb));
            b.x += nx * over * (ma / (ma + mb));
            b.y += ny * over * (ma / (ma + mb));
          }
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rel <= 0.001) continue;
          resolved++;
          const imp = ((1 + DISC_E) * rel) / (1 / ma + 1 / mb);
          a.vx -= (imp / ma) * nx;
          a.vy -= (imp / ma) * ny;
          b.vx += (imp / mb) * nx;
          b.vy += (imp / mb) * ny;
          if (this.firstHit < 0 && (a.n === 0 || b.n === 0)) this.firstHit = a.n === 0 ? b.n : a.n;
          if (rel > 1) this.events.push({ k: 'hit', a: a.n, b: b.n, t: this.steps, v: rel });
          any = true;
        }
      }
      if (!resolved) break;
    }
    // the frame
    for (const c of bs) {
      if (!c.on) continue;
      const r = c.r;
      let hit = 0;
      if (c.x < r) {
        c.x = r;
        if (c.vx < 0) ((hit = -c.vx), (c.vx = -c.vx * WALL_E), (c.vy *= 0.96));
      } else if (c.x > S - r) {
        c.x = S - r;
        if (c.vx > 0) ((hit = c.vx), (c.vx = -c.vx * WALL_E), (c.vy *= 0.96));
      }
      if (c.y < r) {
        c.y = r;
        if (c.vy < 0) ((hit = -c.vy), (c.vy = -c.vy * WALL_E), (c.vx *= 0.96));
      } else if (c.y > S - r) {
        c.y = S - r;
        if (c.vy > 0) ((hit = c.vy), (c.vy = -c.vy * WALL_E), (c.vx *= 0.96));
      }
      if (hit) {
        this.events.push({ k: 'wall', a: c.n, t: this.steps, v: hit });
        any = true;
      }
    }
    // pockets: a piece drops when its centre is over the hole
    for (const c of bs) {
      if (!c.on) continue;
      for (let p = 0; p < 4; p++) {
        const P = POCKETS[p];
        const lim = c.n === 0 ? PR - 4 : PR;
        if ((c.x - P.x) * (c.x - P.x) + (c.y - P.y) * (c.y - P.y) < lim * lim) {
          c.on = false;
          c.vx = c.vy = 0;
          this.potted.push(c.n);
          this.events.push({ k: 'pot', a: c.n, pocket: p, t: this.steps });
          break;
        }
      }
    }
    if (!any || this.steps > 480 * 30) {
      for (const c of bs) c.vx = c.vy = 0;
      this.moving = false;
    }
    return this.moving;
  }

  run() {
    while (this.step());
    return this;
  }

  /** Where the pieces ended up: [{ n, x, y, on }]. */
  result() {
    return this.b.map((c) => ({ n: c.n, x: c.x, y: c.y, on: c.on }));
  }
}

function clamp(v, a, b) {
  v = +v;
  if (!(v === v)) return 0;
  return v < a ? a : v > b ? b : v;
}

/**
 * Aiming help: what the striker at (x, y) going in direction (dx, dy) touches first.
 * { x, y (striker centre at contact), coin (number or -1 for the frame), nx, ny (coin direction) }
 */
export function aimInfo(pieces, sx, sy, dx, dy) {
  let best = Infinity,
    hit = null;
  for (const c of pieces) {
    if (c.n === 0 || !c.on) continue;
    const rr = SR + CR;
    const fx = sx - c.x,
      fy = sy - c.y;
    const bq = fx * dx + fy * dy;
    const cc = fx * fx + fy * fy - rr * rr;
    const disc = bq * bq - cc;
    if (disc < 0) continue;
    const t = -bq - Math.sqrt(disc);
    if (t > 0 && t < best) {
      best = t;
      hit = c;
    }
  }
  let tw = Infinity;
  if (dx > 0) tw = Math.min(tw, (S - SR - sx) / dx);
  if (dx < 0) tw = Math.min(tw, (SR - sx) / dx);
  if (dy > 0) tw = Math.min(tw, (S - SR - sy) / dy);
  if (dy < 0) tw = Math.min(tw, (SR - sy) / dy);
  if (hit && best < tw) {
    const x = sx + dx * best,
      y = sy + dy * best;
    let nx = hit.x - x,
      ny = hit.y - y;
    const l = Math.sqrt(nx * nx + ny * ny) || 1;
    return { x, y, coin: hit.n, nx: nx / l, ny: ny / l };
  }
  if (tw === Infinity) return null;
  return { x: sx + dx * tw, y: sy + dy * tw, coin: -1 };
}
