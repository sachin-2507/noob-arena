// Blehh! One button: your rat turns to whoever is next to it, wiggles its fingers beside its ears and sticks its
// tongue out. The other one can't stand that. It is only for fun: nobody is slowed down or pushed.
// Who does what and when is worked out here (no three.js); rat.js knows the faces, peep.js draws the close-up.
export const TEASE_T = 1.55; // how long the tongue is out
export const CROSS_AT = 0.8; // when the other one has noticed
export const CROSS_T = 1.7;
export const TEASE_CD = 2.6;
export const REACH = 7; // metres
const CUT = 1.3; // the close-up goes over to the other rat's face
const PEEP_T = 2.4;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Can this rat make faces just now, or be made faces at? */
export const free = (c) => c.r.st === 'roll';

/** The rat right next to this one: the nearest, and rather one beside it than one up or down a deck. */
export function neighbour(c, all, reach = REACH) {
  let best = null,
    top = reach;
  for (const q of all) {
    if (q === c || !free(q)) continue;
    const d = Math.hypot(q.r.x - c.r.x, q.r.z - c.r.z) + Math.abs(q.r.y - c.r.y) * 2;
    if (d < top) {
      top = d;
      best = q;
    }
  }
  return best;
}

export class Teasing {
  /** on(what, c): 'bleh' (tongue out), 'cross' (someone took offence), 'steam' and 'spit' (little puffs and drops). */
  constructor(all, on, rnd = Math.random) {
    this.all = all;
    this.on = on;
    this.rnd = rnd;
    this.peep = null; // { c, to, t }: the close-up
    for (const c of all)
      Object.assign(c, { bleh: null, cross: null, blehCd: 0, blehIn: 5 + rnd() * 11, back: null });
  }

  /** Tongue out! `to`: at whom; left out, it is the nearest rat, and with nobody about it is you behind the screen. */
  start(c, to) {
    if (!free(c) || c.blehCd > 0) return false;
    if (to === undefined) to = neighbour(c, this.all);
    c.bleh = { t: 0, to: to || null, wink: this.rnd() < 0.5 ? 1 : -1, yaw: null, spit: 0 };
    c.cross = null;
    c.blehCd = TEASE_CD;
    this.on('bleh', c);
    return true;
  }

  /** Every frame. bots: do the bots here make faces of their own accord? */
  update(dt, bots) {
    for (const c of this.all) {
      if (c.blehCd > 0) c.blehCd = Math.max(0, c.blehCd - dt);
      const b = c.bleh;
      if (b) {
        const was = b.t;
        b.t += dt;
        if (was < CROSS_AT && b.t >= CROSS_AT && b.to && free(b.to) && !b.to.bleh) {
          b.to.cross = { t: 0, by: c, steam: 0 };
          this.on('cross', b.to);
          // a bot can't always leave it at that
          if (b.to.brain && this.rnd() < 0.45)
            Object.assign(b.to, { back: c, blehIn: 1.2 + this.rnd() * 0.8 });
        }
        if (b.t > 0.25 && b.t < TEASE_T - 0.3 && (b.spit -= dt) <= 0) {
          b.spit = 0.09;
          this.on('spit', c);
        }
        if (b.t > TEASE_T || !free(c)) c.bleh = null;
      }
      const x = c.cross;
      if (x) {
        x.t += dt;
        if (x.t > 0.3 && x.t < 1.2 && (x.steam -= dt) <= 0) {
          x.steam = 0.07;
          this.on('steam', c);
        }
        if (x.t > CROSS_T || !free(c)) c.cross = null;
      }
      if (bots && c.brain && (c.blehIn -= dt) <= 0) {
        const to = c.back && free(c.back) ? c.back : neighbour(c, this.all, 4.2);
        c.back = null;
        c.blehIn = to && this.start(c, to) ? 9 + this.rnd() * 15 : 0.8;
      }
    }
    const p = this.peep;
    if (p) {
      p.t += dt;
      // cut short when either of them drops out of the picture
      if (p.t > (p.to ? PEEP_T : TEASE_T) || !free(this.face)) this.peep = null;
    }
  }

  /** Shows this one's tease in the close-up. */
  look(c) {
    this.peep = { c, to: c.bleh?.to || null, t: 0 };
  }
  /** Whose face is in the close-up, or null. */
  get face() {
    const p = this.peep;
    return p && (p.to && p.t > CUT ? p.to : p.c);
  }
  /** How the close-up is shown: size (0 to about 1.1) and width (it flips over like a coin at the cut). */
  get lens() {
    const p = this.peep;
    if (!p) return null;
    const end = p.to ? PEEP_T : TEASE_T;
    const q = clamp(p.t / 0.3, 0, 1) - 1;
    const size = (1 + 2.4 * q * q * q + 1.4 * q * q) * (1 - ss(end - 0.2, end, p.t));
    const flip = p.to ? Math.max(0.02, Math.min(1, Math.abs(p.t - CUT) / 0.13)) : 1;
    return { size: Math.max(0, size), flip, cross: !!p.to && p.t > CUT };
  }

  /**
   * What rat.js needs to make the face. at(c): where that rat is drawn ({ x, z, yaw }); eye: where the camera is, for a
   * tease meant for you.
   */
  pose(c, at, eye, dt, out) {
    out.bleh = out.mad = 0;
    const s = at(c);
    const turn = (q, to) => {
      const want = wrap(Math.atan2(to.x - s.x, to.z - s.z) - s.yaw);
      // the short way round first, then it stays on that side
      q.yaw = q.yaw == null ? want : clamp(q.yaw + wrap(want - q.yaw) * Math.min(1, dt * 12), -3.3, 3.3);
      return q.yaw;
    };
    const b = c.bleh,
      x = c.cross;
    if (b) {
      out.bleh = ss(0, 0.17, b.t) * (1 - ss(TEASE_T - 0.26, TEASE_T, b.t));
      out.blehT = b.t;
      out.wink = b.wink;
      out.blehYaw = turn(b, b.to ? at(b.to) : eye);
    }
    if (x) {
      out.mad = ss(0, 0.2, x.t) * (1 - ss(CROSS_T - 0.35, CROSS_T, x.t));
      out.madYaw = turn(x, at(x.by));
    }
    return out;
  }
}
