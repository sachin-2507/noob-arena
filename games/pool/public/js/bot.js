// The computer player. It lists the shots it could make (each target ball into each pocket), tries
// the most promising ones in the real physics, and picks the one that works out best, thinking
// about where the cue ball ends up. Easier levels aim less precisely.
import { Sim, R, W, H, HEAD_X, canPlace } from './physics.js';
import { applyShot, targets, groupOf } from './rules.js';

// where to send a ball into each pocket (a point a little inside the mouth)
const AIM = [
  { x: 6, y: 6 },
  { x: W / 2, y: -2 },
  { x: W - 6, y: 6 },
  { x: 6, y: H - 6 },
  { x: W / 2, y: H + 2 },
  { x: W - 6, y: H - 6 },
];
const LEVELS = {
  easy: { err: 2.6, powErr: 0.12, tries: 4, spins: [0], think: 900 },
  medium: { err: 1.1, powErr: 0.06, tries: 8, spins: [0, 0.6], think: 800 },
  hard: { err: 0.28, powErr: 0.025, tries: 14, spins: [0, 0.6, -0.6], think: 700 },
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Is the straight path from p to q clear of balls (ignoring some), for a ball of radius R? */
function clear(balls, p, q, ignore) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    l2 = dx * dx + dy * dy || 1;
  for (const b of balls) {
    if (!b.on || ignore.includes(b.n)) continue;
    let t = ((b.x - p.x) * dx + (b.y - p.y) * dy) / l2;
    if (t < 0 || t > 1) continue;
    const px = p.x + dx * t,
      py = p.y + dy * t;
    if (Math.hypot(b.x - px, b.y - py) < 2 * R - 0.5) return false;
  }
  return true;
}

/** Shots that could pot a target ball from a cue position: [{ t, p, dx, dy, cut, d1, d2, score }]. */
function potShots(state, cue, who) {
  const balls = state.balls;
  const out = [];
  for (const tn of targets(state, who)) {
    const t = balls[tn];
    if (!t.on) continue;
    for (let p = 0; p < 6; p++) {
      const aim = AIM[p];
      let ux = aim.x - t.x,
        uy = aim.y - t.y;
      const d2 = Math.hypot(ux, uy);
      ux /= d2;
      uy /= d2;
      // middle pockets don't take balls at a steep angle
      if ((p === 1 || p === 4) && Math.abs(uy) < 0.45) continue;
      const ghost = { x: t.x - ux * 2 * R, y: t.y - uy * 2 * R };
      let dx = ghost.x - cue.x,
        dy = ghost.y - cue.y;
      const d1 = Math.hypot(dx, dy);
      if (d1 < 1) continue;
      dx /= d1;
      dy /= d1;
      const cut = dx * ux + dy * uy; // 1 = straight in
      if (cut < 0.22) continue;
      if (!clear(balls, cue, ghost, [0, tn])) continue;
      if (!clear(balls, t, aim, [0, tn])) continue;
      const score = d1 * 0.5 + d2 * 1.1 + (1 - cut) * 900;
      out.push({ t: tn, p, dx, dy, cut, d1, d2, score });
    }
  }
  return out.sort((a, b) => a.score - b.score);
}

/** How many decent shots the player would have from where the cue ball is. */
function chances(state, who) {
  const cue = state.balls[0];
  if (!cue.on) return 0;
  return potShots(state, cue, who).filter((s) => s.cut > 0.55 && s.d1 + s.d2 < 900).length;
}

function powerFor(s) {
  const need = (s.d1 * 0.22 + s.d2 * 0.55) / 1000 / Math.max(0.35, s.cut);
  return Math.min(0.95, Math.max(0.12, 0.1 + need));
}

/** Scores the outcome of a shot for the player `who`. */
function judge(state, sim, who) {
  const next = applyShot(state, sim.result(), sim);
  if (next.over) return next.over.winner === who ? 10000 : -10000;
  let v = 0;
  if (next.last.foul) v -= 400;
  if (next.turn === who) {
    v += 300 + Math.min(4, chances(next, who)) * 40;
  } else {
    v -= Math.min(4, chances(next, 1 - who)) * 35; // leave the opponent little
    if (next.ballInHand) v -= 120;
  }
  const g = next.groups[who];
  for (const n of next.last.potted) if (g && groupOf(n) === g) v += 60;
  return v;
}

function rotate(dx, dy, deg) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [dx * c - dy * s, dx * s + dy * c];
}

/**
 * Chooses a shot: { cue: { x, y } or null, dx, dy, power, spinX, spinY }.
 * Works on its own copy of the state.
 */
export function chooseShot(state, level = 'medium', rnd = Math.random) {
  const L = LEVELS[level] || LEVELS.medium;
  const who = state.turn;
  const st = JSON.parse(JSON.stringify(state));
  const cue0 = st.balls[0];

  // the break: from behind the line, hard at the front ball
  if (st.breakShot) {
    const y = H / 2 + (rnd() - 0.5) * 120;
    const cue = { x: HEAD_X - 40, y };
    const apex = st.balls.filter((b) => b.on && b.n).sort((a, b) => a.x - b.x)[0];
    let dx = apex.x - cue.x,
      dy = apex.y - cue.y + (rnd() - 0.5) * 3;
    const l = Math.hypot(dx, dy);
    return { cue, dx: dx / l, dy: dy / l, power: 0.92 + rnd() * 0.08, spinX: 0, spinY: 0 };
  }

  // where could the cue ball go (ball in hand), or where is it
  const spots = [];
  if (st.ballInHand) {
    const tgts = targets(st, who);
    for (const tn of tgts) {
      const t = st.balls[tn];
      for (let p = 0; p < 6; p++) {
        const aim = AIM[p];
        let ux = aim.x - t.x,
          uy = aim.y - t.y;
        const l = Math.hypot(ux, uy);
        ux /= l;
        uy /= l;
        for (const back of [70, 140]) {
          const x = t.x - ux * (2 * R + back),
            y = t.y - uy * (2 * R + back);
          if (canPlace(st.balls, x, y, st.kitchen)) spots.push({ x, y });
        }
      }
    }
    if (!spots.length) {
      for (let k = 0; k < 60 && spots.length < 6; k++) {
        const x = R + rnd() * (W - 2 * R),
          y = R + rnd() * (H - 2 * R);
        if (canPlace(st.balls, x, y, st.kitchen)) spots.push({ x, y });
      }
    }
  } else spots.push({ x: cue0.x, y: cue0.y });

  // candidate pots from each spot
  let cands = [];
  for (const spot of spots.slice(0, 24)) {
    const balls = st.balls.map((b) => (b.n === 0 ? { ...b, x: spot.x, y: spot.y, on: true } : b));
    const s2 = { ...st, balls };
    for (const c of potShots(s2, spot, who).slice(0, 3)) cands.push({ ...c, spot, s2 });
  }
  cands.sort((a, b) => a.score - b.score);
  cands = cands.slice(0, L.tries);

  let best = null;
  const tryShot = (s2, spot, dx, dy, power, spinY, base = 0) => {
    const sim = new Sim(s2.balls, { dx, dy, power, spinX: 0, spinY }).run();
    const v = judge(s2, sim, who) + base;
    if (!best || v > best.v) best = { v, cue: st.ballInHand ? spot : null, dx, dy, power, spinY };
  };
  for (const c of cands) {
    const p0 = powerFor(c);
    for (const pm of [0.85, 1, 1.25])
      for (const sp of L.spins) tryShot(c.s2, c.spot, c.dx, c.dy, Math.min(1, p0 * pm), sp);
  }

  // nothing good: play safe. Hit one of our balls softly from a few angles, keep what works best
  if (!best || best.v < 100) {
    const spot = spots[0];
    const balls = st.balls.map((b) => (b.n === 0 ? { ...b, x: spot.x, y: spot.y, on: true } : b));
    const s2 = { ...st, balls };
    for (const tn of targets(st, who)) {
      const t = st.balls[tn];
      for (const off of [-0.7, 0, 0.7]) {
        let dx = t.x - spot.x,
          dy = t.y - spot.y;
        const l = Math.hypot(dx, dy);
        dx /= l;
        dy /= l;
        // aim at a point beside the ball centre for a thinner hit
        const ax = t.x + -dy * off * R - spot.x,
          ay = t.y + dx * off * R - spot.y;
        const al = Math.hypot(ax, ay);
        for (const power of [0.25, 0.45]) tryShot(s2, spot, ax / al, ay / al, power, 0, -50);
      }
    }
    // still nothing (blocked in): try every direction
    if (!best || best.v < -300)
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        tryShot(s2, spot, Math.cos(a), Math.sin(a), 0.4, 0, -100);
      }
  }

  // aim and power the way a player of this level would
  const [dx, dy] = rotate(best.dx, best.dy, (rnd() - 0.5) * 2 * L.err);
  const power = Math.min(1, Math.max(0.08, best.power * (1 + (rnd() - 0.5) * 2 * L.powErr)));
  return { cue: best.cue, dx, dy, power, spinX: 0, spinY: best.spinY || 0, think: L.think };
}
