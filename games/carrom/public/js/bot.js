// The computer player. For each coin it could pot and each pocket, it looks along its baseline for
// a striker spot with a clear line, tries the best ones in the real physics, and keeps the shot that
// works out best. Easier levels aim less precisely.
import { Sim, S, SR, CR, POCKETS, BASE_MIN, BASE_MAX, baseY, canPlace, WALL_E } from './physics.js';
import { applyShot, targets, colorOf } from './rules.js';

const LEVELS = {
  easy: { err: 1.7, powErr: 0.1, tries: 8, think: 900 },
  medium: { err: 1.0, powErr: 0.06, tries: 12, think: 800 },
  hard: { err: 0.3, powErr: 0.025, tries: 22, think: 700 },
};

function clear(pieces, p, q, ignore, r) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    l2 = dx * dx + dy * dy || 1;
  for (const c of pieces) {
    if (!c.on || c.n === 0 || ignore.includes(c.n)) continue;
    const t = ((c.x - p.x) * dx + (c.y - p.y) * dy) / l2;
    if (t < 0 || t > 1) continue;
    const px = p.x + dx * t,
      py = p.y + dy * t;
    if (Math.hypot(c.x - px, c.y - py) < r + CR - 0.5) return false;
  }
  return true;
}

/** Shots that could pot a target: [{ x (striker), dx, dy, d1, d2, cut, score }]. */
function potShots(state, seat) {
  const pieces = state.pieces;
  const y = baseY(seat);
  const out = [];
  for (const tn of targets(state, seat)) {
    const t = pieces[tn];
    for (const P of POCKETS) {
      let ux = P.x - t.x,
        uy = P.y - t.y;
      const d2 = Math.hypot(ux, uy);
      ux /= d2;
      uy /= d2;
      if (!clear(pieces, t, P, [tn], CR)) continue;
      const gx = t.x - ux * (SR + CR),
        gy = t.y - uy * (SR + CR);
      for (let k = 0; k <= 16; k++) {
        const x = BASE_MIN + ((BASE_MAX - BASE_MIN) * k) / 16;
        if (!canPlace(pieces, x, seat)) continue;
        let dx = gx - x,
          dy = gy - y;
        const d1 = Math.hypot(dx, dy);
        if (d1 < 5) continue;
        dx /= d1;
        dy /= d1;
        const cut = dx * ux + dy * uy;
        if (cut < 0.35) continue;
        if (!clear(pieces, { x, y }, { x: gx, y: gy }, [tn], SR)) continue;
        out.push({ x, dx, dy, d1, d2, cut, t: tn, score: d1 * 0.4 + d2 * 0.9 + (1 - cut) * 1100 });
      }
      // bank shots: off a side wall and into the coin. After a bounce the striker keeps 0.96 of
      // its speed along the wall and WALL_E of it across, which bends the path; aim for that
      if (gx < SR || gx > S - SR || gy < SR || gy > S - SR) continue;
      for (const xw of [SR, S - SR]) {
        for (let k = 0; k <= 8; k++) {
          const x = BASE_MIN + ((BASE_MAX - BASE_MIN) * k) / 8;
          if (!canPlace(pieces, x, seat)) continue;
          const A = Math.abs(xw - x),
            B = Math.abs(xw - gx);
          const kk = (gy - y) / (A + (0.96 / WALL_E) * B);
          const yb = y + kk * A;
          if (yb < SR || yb > S - SR) continue;
          const bx = Math.sign(xw - x);
          // arriving direction at the coin
          let ax = -bx * WALL_E,
            ay = kk * 0.96;
          const al = Math.hypot(ax, ay);
          ax /= al;
          ay /= al;
          const cut = ax * ux + ay * uy;
          if (cut < 0.5) continue;
          if (!clear(pieces, { x, y }, { x: xw, y: yb }, [], SR)) continue;
          if (!clear(pieces, { x: xw, y: yb }, { x: gx, y: gy }, [tn], SR)) continue;
          const l = Math.hypot(bx, kk);
          const d1 = Math.hypot(xw - x, yb - y) + Math.hypot(gx - xw, gy - yb) * 1.4;
          out.push({
            x,
            dx: bx / l,
            dy: kk / l,
            d1,
            d2,
            cut,
            t: tn,
            bank: true,
            score: 200 + d1 * 0.4 + d2 * 0.9 + (1 - cut) * 1100,
          });
        }
      }
    }
  }
  return out.sort((a, b) => a.score - b.score);
}

function powerFor(s) {
  const need = (s.d1 * 0.35 + s.d2 * 0.75) / 1000 / Math.max(0.4, s.cut);
  return Math.min(0.95, Math.max(0.25, 0.18 + need * 0.8));
}

function judge(state, sim, seat) {
  const next = applyShot(state, sim.result(), sim);
  if (next.over) return next.over.winner === seat ? 10000 : -10000;
  let v = 0;
  const L = next.last;
  if (L.foul) v -= 500;
  for (const n of L.potted) v += colorOf(n) === seat ? 120 : colorOf(n) === 1 - seat ? -90 : 60;
  if (L.queen === 'covered') v += 250;
  if (L.queen === 'lost') v -= 200;
  if (next.turn === seat) v += 150 + Math.min(4, potShots(next, seat).filter((s) => s.cut > 0.6).length) * 30;
  else v -= Math.min(4, potShots(next, 1 - seat).filter((s) => s.cut > 0.6).length) * 30;
  return v;
}

function rotate(dx, dy, deg) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [dx * c - dy * s, dx * s + dy * c];
}

/** Chooses a shot: { x (striker on the baseline), dx, dy, power, think }. */
export function chooseShot(state, level = 'medium', rnd = Math.random) {
  const L = LEVELS[level] || LEVELS.medium;
  const seat = state.turn;
  const y = baseY(seat);
  const withStriker = (x) => {
    const pieces = state.pieces.map((c) => (c.n === 0 ? { n: 0, x, y, on: true } : c));
    return { ...state, pieces };
  };
  let best = null;
  const tryShot = (x, dx, dy, power, base = 0) => {
    const st = withStriker(x);
    const sim = new Sim(st.pieces, { dx, dy, power }).run();
    const v = judge(st, sim, seat) + base;
    if (!best || v > best.v) best = { v, x, dx, dy, power };
  };

  // the opening shot: hard into the middle from near the centre of the line
  if (state.shots === 0) {
    const x = S / 2 + (rnd() - 0.5) * 60;
    const [dx, dy] = [(S / 2 - x) / Math.abs(S / 2 - y), Math.sign(S / 2 - y)];
    const l = Math.hypot(dx, dy);
    if (canPlace(state.pieces, x, seat))
      return { x, dx: dx / l, dy: dy / l, power: 0.85 + rnd() * 0.15, think: L.think };
  }

  const cands = potShots(state, seat).slice(0, L.tries);
  for (const c of cands) {
    const p0 = powerFor(c);
    for (const pm of [0.85, 1, 1.2]) tryShot(c.x, c.dx, c.dy, Math.min(1, p0 * pm));
  }

  // nothing good: hit one of our coins from a few spots to break things up
  if (!best || best.v < 100) {
    const tgts = targets(state, seat);
    for (let k = 0; k <= 4; k++) {
      const x = BASE_MIN + ((BASE_MAX - BASE_MIN) * k) / 4;
      if (!canPlace(state.pieces, x, seat)) continue;
      for (const tn of tgts.slice(0, 5)) {
        const t = state.pieces[tn];
        let dx = t.x - x,
          dy = t.y - y;
        const l = Math.hypot(dx, dy);
        dx /= l;
        dy /= l;
        // straight at it, and thinner hits either side
        for (const off of [-0.6, 0, 0.6]) {
          const ax = t.x - dy * off * (SR + CR) - x,
            ay = t.y + dx * off * (SR + CR) - y;
          const al = Math.hypot(ax, ay);
          for (const power of [0.45, 0.75]) tryShot(x, ax / al, ay / al, power, -40);
        }
      }
    }
    // boxed in: anything that moves
    if (!best)
      for (let k = 0; k < 24; k++) {
        const x = BASE_MIN + rnd() * (BASE_MAX - BASE_MIN);
        if (!canPlace(state.pieces, x, seat)) continue;
        const a = rnd() * Math.PI * 2;
        tryShot(x, Math.cos(a), Math.sin(a), 0.5, -100);
      }
  }
  if (!best) {
    // nowhere to put the striker at all (can't really happen): shoot from the first free spot
    for (let x = BASE_MIN; x <= BASE_MAX; x += 4)
      if (canPlace(state.pieces, x, seat))
        return { x, dx: 0, dy: y > S / 2 ? -1 : 1, power: 0.5, think: L.think };
    return { x: S / 2, dx: 0, dy: y > S / 2 ? -1 : 1, power: 0.5, think: L.think };
  }
  const [dx, dy] = rotate(best.dx, best.dy, (rnd() - 0.5) * 2 * L.err);
  const power = Math.min(1, Math.max(0.1, best.power * (1 + (rnd() - 0.5) * 2 * L.powErr)));
  return { x: best.x, dx, dy, power, think: L.think };
}
