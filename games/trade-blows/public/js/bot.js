// A bot's head: come back to the stage first, keep out of trouble second, hit somebody third. It presses the same buttons
// a player has. How good it is: 0 apprentice, 1 journeyman, 2 master (the ladder goes in between).
import { ledgeAt, overFloor } from './stages.js';
import { BODY, reach } from './sim.js';

const { min, max, abs, sign, hypot, random } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const L = { x: 0, y: 0 };

export class Bot {
  constructor(skill = 1) {
    const k = max(0, min(1, skill / 2));
    this.k = k;
    this.wait = lerp(0.42, 0.07, k); // how long it takes to notice
    this.eager = lerp(0.35, 0.95, k);
    this.dodges = lerp(0.08, 0.72, k);
    this.think = random() * 0.4;
    this.want = 0;
    this.pause = 0.4 + random() * 0.6;
    this.hold = 0;
    this.o = { x: 0, y: 0, jump: false, light: false, heavy: false, dodge: false, held: false };
    this.jumpT = 0;
  }
  /** me: { seat, b }, w: { S, t, bodies, friendly, token, shots } */
  tick(dt, me, w) {
    const { b } = me;
    const o = this.o;
    o.jump = o.light = o.heavy = o.dodge = false;
    this.think -= dt;
    this.pause -= dt;
    this.jumpT -= dt;
    this.hold -= dt;
    o.held = this.hold > 0;
    if (b.stun > 0) {
      // lean against the throw
      o.x = this.k > 0.3 ? -sign(b.vx) : 0;
      o.y = this.k > 0.6 ? 0.6 : 0;
      this.pause = max(this.pause, this.wait * 0.6);
      return o;
    }
    if (this.home(b, w, o)) return o;
    /* who */
    let foe = null;
    let fd = 1e9;
    for (const q of w.bodies) {
      if (q.seat === me.seat || q.dead || w.friendly(me.seat, q.seat)) continue;
      const d = hypot(q.b.x - b.x, (q.b.y - b.y) * 1.4) - (q === this.foe ? 1.5 : 0) + (q.safe ? 9 : 0);
      if (d < fd) [fd, foe] = [d, q];
    }
    this.foe = foe;
    if (!foe) {
      o.x = o.y = 0;
      return o;
    }
    const q = foe.b;
    const dx = q.x - b.x;
    const dy = q.y - b.y;
    /* get out of the way of a swing or something flying */
    if (b.rest <= 0 && !b.move && this.think <= 0) {
      const near =
        q.move &&
        q.move.t * 60 < q.move.M.s + q.move.M.a &&
        q.move.M.at.some(([ax, ay, r]) => reach(b, q.x + q.face * ax, q.y + ay, r + 0.35) < 0);
      const fly = w.shots.some(
        (s) =>
          s.seat !== me.seat &&
          !w.friendly(me.seat, s.seat) &&
          hypot(s.x - b.x, s.y - b.y - 0.9) < 2.2 &&
          sign(s.vx) === sign(b.x - s.x),
      );
      if (near || fly) {
        this.think = this.wait;
        if (random() < this.dodges) {
          const s = overFloor(w.S, b.x + sign(dx) * 3.6) && random() < 0.55 ? sign(dx) : -sign(dx);
          o.x = overFloor(w.S, b.x + s * 3) ? s : 0;
          o.y = 0;
          o.dodge = true;
          return o;
        }
      }
    }
    /* a stamp lying about is worth a walk */
    let tx = q.x;
    let ty = q.y;
    const t = w.token;
    if (t && !b.stamp && abs(t.x - b.x) < 9 && abs(t.x - b.x) < fd + 2 && this.k > 0.2) [tx, ty] = [t.x, t.y];
    const keep = 0.75 + 0.35 * b.F.reach;
    let go = tx - b.x;
    if (tx === q.x) go = abs(dx) > keep + 0.4 ? dx : abs(dx) < keep * 0.5 ? -dx * 0.6 : 0;
    o.x = abs(go) < 0.18 ? 0 : max(-1, min(1, go * 0.9));
    o.y = 0;
    // not over the edge for nothing
    if (
      b.ground &&
      o.x &&
      !overFloor(w.S, b.x + sign(o.x) * 1.1) &&
      !this.bridge(w, b, sign(o.x)) &&
      !(this.k > 0.7 && abs(dx) < 3 && q.stun > 0)
    ) {
      const far = w.S.solid.some((s) => (sign(o.x) > 0 ? s[0] > b.x : s[1] < b.x));
      if (far) {
        if (this.jumpT <= 0) {
          o.jump = true;
          this.jumpT = 0.4;
        }
      } else o.x = 0;
    }
    if (ty > b.y + 1.5 && this.jumpT <= 0 && abs(dx) < 6 && (b.ground || (b.vy < 1 && b.jumps > 0))) {
      o.jump = true;
      this.jumpT = 0.32 + random() * 0.25;
    } else if (ty < b.y - 1.2 && b.ground && b.ledge) o.y = -1;
    else if (ty < b.y - 2 && !b.ground && b.vy < 2 && overFloor(w.S, b.x) && this.k > 0.4) o.y = -1;

    /* swing when it would land */
    if (b.move || this.pause > 0) return o;
    const face = sign(dx) || 1;
    const qx = q.x + q.vx * 0.1;
    const qy = q.y + q.vy * 0.08;
    const lands = (key) => {
      const M = b.F.m[key];
      const run = M.go ? face * M.go[0] * 0.06 : 0;
      return M.at.some(([ax, ay, r]) => reach({ x: qx, y: qy }, b.x + run + (b.vx * M.s) / 90 + face * ax, b.y + ay + (b.ground ? 0 : (b.vy * M.s) / 90), r) < 0.02 + 0.1 * (1 - this.k)); // prettier-ignore
    };
    const can = (b.ground ? ['j1', 'ls', 'ld', 'hs', 'hn', 'hd'] : ['an', 'as', 'ad', 'gp', 'up']).filter(
      lands,
    );
    const far = b.ground && abs(dy) < 1.2 && abs(dx) > 4 && abs(dx) < 10;
    const shot = far && ['hn', 'hd'].find((k) => b.F.m[k].shot);
    if (shot && random() < dt * 1.1 * this.eager) return this.press(o, shot, face);
    if (!can.length || random() > this.eager * dt * 26) return o;
    // finish somebody who is badly hurt with something heavy
    const heavy = foe.d > 75 || b.stamp;
    const big = can.filter((k) => k[0] === 'h' || k === 'gp' || k === 'up');
    const little = can.filter((k) => !big.includes(k));
    if (b.y < -0.5) return o;
    let key =
      heavy && big.length && random() < 0.4 + 0.5 * this.k
        ? pick(big)
        : little.length
          ? pick(little)
          : random() < 0.5
            ? pick(big)
            : null;
    if (key === 'gp' && !overFloor(w.S, b.x)) key = null;
    if (key === 'up' && !overFloor(w.S, b.x)) key = null;
    if (!key) return o;
    return this.press(o, key, face);
  }
  press(o, key, face) {
    const big = key[0] === 'h' || key === 'gp' || key === 'up';
    o.x = key === 'ls' || key === 'as' || key === 'hs' ? face : key === 'j1' || key === 'an' ? 0 : face * 0.3;
    o.y = key === 'ld' || key === 'ad' || key === 'hd' || key === 'gp' ? -1 : 0;
    o[big ? 'heavy' : 'light'] = true;
    if (key[0] === 'h' && random() < 0.4) this.hold = random() * 0.5;
    o.held = this.hold > 0;
    // jabs come in threes
    this.pause = key === 'j1' && random() < 0.75 ? 0.02 : lerp(0.75, 0.16, this.k) * (0.6 + random() * 0.9);
    return o;
  }
  bridge(w, b, s) {
    return w.S.ledge.some((p) => {
      ledgeAt(p, w.t, L);
      return abs(L.y - b.y) < 0.6 && abs(b.x + s * 1.1 - L.x) < p.l;
    });
  }
  /** Off the stage: back on to it, with everything it has. */
  home(b, w, o) {
    if (b.ground || overFloor(w.S, b.x)) {
      if (b.y > -0.3) return false;
    }
    const S = w.S;
    // under the stage: out from below it first, or the head hits the boards
    const roof = S.solid.find((s) => b.x > s[0] - 0.45 && b.x < s[1] + 0.45 && b.y + BODY.h * 0.6 < s[3]);
    if (roof) {
      const s = b.x < (roof[0] + roof[1]) / 2 ? -1 : 1;
      const rim = s < 0 ? roof[0] : roof[1];
      o.x = s;
      o.y = 0;
      if (this.jumpT <= 0 && b.vy < -4 && !b.move && b.y < roof[3] - 3.4) {
        this.jumpT = 0.3;
        if (b.jumps > 0) o.jump = true;
        else if (abs(rim - b.x) < 1 && b.ups > 0) o.heavy = true;
      }
      return true;
    }
    // the nearest rim
    let rx = 0;
    let best = 1e9;
    let top = 0;
    for (const s of S.solid)
      for (const e of [s[0] + 0.8, s[1] - 0.8]) {
        // half way over a gap: on to the side where the others are, as long as there is height for it
        const on = this.foe && b.y > s[2] - 0.8 && (this.foe.b.x - b.x) * (e - b.x) > 0 ? 3.4 : 0;
        const d = abs(e - b.x);
        if (d - on < best) [best, rx, top] = [d - on, e, s[2]];
      }
    best = abs(rx - b.x);
    if (b.ground) return false;
    // still high above it: carry on fighting if good enough
    if (b.y > top + 2.4 && best < 2.5 && this.k > 0.55 && b.jumps > 0) return false;
    o.x = sign(rx - b.x);
    o.y = 0;
    const low = b.y < top + 0.4 || best > 5;
    if (b.wall) {
      o.x = b.wall;
      if (this.jumpT <= 0 && b.y < top - 0.2) {
        o.jump = true;
        this.jumpT = 0.26;
      }
      return true;
    }
    if (!low || b.vy > 1.5 || b.move) return true;
    if (this.jumpT > 0) return true;
    // a slow head notices late
    this.jumpT = 0.18 + (1 - this.k) * 0.16 * random();
    if (b.jumps > 0) o.jump = true;
    else if (b.ups > 0) o.heavy = true;
    else if (b.rest <= 0) {
      o.dodge = true;
      o.y = b.y < top ? 0.8 : 0;
    }
    return true;
  }
}
const pick = (a) => a[(random() * a.length) | 0];
export { BODY };
