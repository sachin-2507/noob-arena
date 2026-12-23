// A bot's head: it looks round, picks somebody to fight or something to fetch, finds a way there through the air,
// and presses the same buttons a player has. How good it is: 0 greenhorn, 1 gunhand, 2 outlaw.
import { GUNS, GUN, CANTEEN, TINVEST, BUNDLE, TNT } from './rules.js';
import { NAV } from './maps.js';
import { shoulder } from './sim.js';

const { min, max, abs, hypot, cos, sin, atan2, random, floor } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const SKILL = [
  {
    see: 24,
    wait: 0.62,
    miss: 0.17,
    turn: 5.2,
    lead: 0.3,
    rest: 0.55,
    burst: [0.35, 0.75],
    toss: 0.1,
    wits: 0.55,
  },
  {
    see: 30,
    wait: 0.36,
    miss: 0.085,
    turn: 8.5,
    lead: 0.7,
    rest: 0.3,
    burst: [0.5, 1.2],
    toss: 0.3,
    wits: 0.3,
  },
  {
    see: 36,
    wait: 0.2,
    miss: 0.04,
    turn: 13,
    lead: 0.95,
    rest: 0.14,
    burst: [0.8, 1.8],
    toss: 0.55,
    wits: 0.18,
  },
];
// how far off each gun likes to be, and how much a bot wants it
const LIKE = { shovel: [1, 0], sixgun: [10, 2], pepper: [8, 3], lever: [14, 5], coach: [4.5, 5], crank: [10, 7], longtom: [21, 5], whistler: [12, 7], boiler: [3.6, 5], coil: [6, 6], harpoon: [12, 5] }; // prettier-ignore

/* ---------------- finding a way: A* over the map's squares; climbing costs fuel, so it costs more ---------------- */
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]; // prettier-ignore
let G, from, mark, stamp = 0; // prettier-ignore
const heapK = [];
const heapV = [];
function push(k, v) {
  let i = heapK.length;
  heapK.push(k);
  heapV.push(v);
  while (i) {
    const p = (i - 1) >> 1;
    if (heapK[p] <= k) break;
    heapK[i] = heapK[p];
    heapV[i] = heapV[p];
    i = p;
  }
  heapK[i] = k;
  heapV[i] = v;
}
function pop() {
  const v = heapV[0];
  const k = heapK.pop();
  const w = heapV.pop();
  const n = heapK.length;
  if (n) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && heapK[c + 1] < heapK[c]) c++;
      if (heapK[c] >= k) break;
      heapK[i] = heapK[c];
      heapV[i] = heapV[c];
      i = c;
    }
    heapK[i] = k;
    heapV[i] = w;
  }
  return v;
}
function near(nav, x, y) {
  const i = clamp(floor(x / NAV), 0, nav.w - 1);
  const j = clamp(floor(y / NAV), 0, nav.h - 1);
  for (let r = 0; r < 4; r++)
    for (let b = -r; b <= r; b++)
      for (let a = -r; a <= r; a++) {
        if (max(abs(a), abs(b)) !== r) continue;
        const u = i + a;
        const v = j + b;
        if (u >= 0 && v >= 0 && u < nav.w && v < nav.h && nav.ok[v * nav.w + u]) return v * nav.w + u;
      }
  return -1;
}
export function route(M, ax, ay, bx, by) {
  const nav = M.nav;
  const n = nav.w * nav.h;
  if (!G || G.length < n) {
    G = new Float32Array(n);
    from = new Int32Array(n);
    mark = new Uint32Array(n);
    stamp = 0;
  }
  const A = near(nav, ax, ay + 0.9);
  const B = near(nav, bx, by + 0.9);
  if (A < 0 || B < 0) return null;
  stamp += 2;
  heapK.length = heapV.length = 0;
  const tx = B % nav.w;
  const ty = (B / nav.w) | 0;
  G[A] = 0;
  from[A] = -1;
  mark[A] = stamp;
  push(0, A);
  let seen = 0;
  while (heapK.length && seen++ < 5200) {
    const c = pop();
    if (c === B) break;
    if (mark[c] === stamp + 1) continue;
    mark[c] = stamp + 1;
    const cx = c % nav.w;
    const cy = (c / nav.w) | 0;
    for (const [dx, dy] of DIRS) {
      const u = cx + dx;
      const v = cy + dy;
      if (u < 0 || v < 0 || u >= nav.w || v >= nav.h) continue;
      const k = v * nav.w + u;
      if (!nav.ok[k] || mark[k] === stamp + 1) continue;
      if (dx && dy && (!nav.ok[cy * nav.w + u] || !nav.ok[v * nav.w + cx])) continue;
      const g = G[c] + (dx && dy ? 1.42 : 1) * (dy > 0 ? 1.5 : dy < 0 ? 0.9 : 1);
      if (mark[k] === stamp && g >= G[k]) continue;
      G[k] = g;
      from[k] = c;
      mark[k] = stamp;
      push(g + hypot(tx - u, ty - v), k);
    }
  }
  if (mark[B] !== stamp && mark[B] !== stamp + 1) return null;
  const P = [];
  for (let c = B, i = 0; c >= 0 && i < 600; c = from[c], i++) P.push([((c % nav.w) + 0.5) * NAV, (((c / nav.w) | 0) + 0.5) * NAV]); // prettier-ignore
  P.reverse();
  // cut the corners it can see across
  const out = [P[0]];
  let i = 0;
  while (i < P.length - 1) {
    let j = min(P.length - 1, i + 14);
    while (j > i + 1 && !M.clear(P[i][0], P[i][1], P[j][0], P[j][1], 0.5)) j--;
    out.push(P[j]);
    i = j;
  }
  return out;
}

export class Bot {
  constructor(skill = 1) {
    this.k = SKILL[clamp(skill, 0, 2)];
    this.a = 0;
    this.think = random() * 0.3;
    this.err = 0;
    this.errT = 0;
    this.saw = 0;
    this.hold = 0;
    this.pause = 0;
    this.path = null;
    this.goal = null;
    this.side = random() < 0.5 ? -1 : 1;
    this.sideT = 0;
    this.stuck = 0;
    this.rest = false;
    this.out = {
      x: 0,
      y: 0,
      jet: false,
      a: 0,
      fire: false,
      reload: false,
      toss: null,
      swap: -1,
      melee: false,
    };
  }
  /**
   * me: { seat, b, hp, vest, guns: [{ g, mag, spare }], cur, tnt, dead }
   * w: { M, bodies, friendly, items: [what], mode, gold, home, team }
   */
  tick(dt, me, w) {
    const { M } = w;
    const { b } = me;
    const o = this.out;
    const K = this.k;
    o.toss = null;
    o.swap = -1;
    o.melee = o.reload = o.jet = false;
    this.think -= dt;
    if (this.think <= 0) {
      this.think = K.wits + random() * 0.12;
      this.decide(me, w);
    }
    const foe = this.foe && !this.foe.dead ? this.foe : null;
    const gun = me.guns[me.cur];
    const G = GUNS[gun ? gun.g : 0];
    const y = shoulder(b);
    const dx = foe ? foe.b.x - b.x : 0;
    const dy = foe ? foe.b.y + 0.95 - y : 0;
    const d = foe ? hypot(dx, dy) : 99;
    const sees = foe && d < K.see * 1.25 && M.clear(b.x, y, foe.b.x, foe.b.y + 0.95);
    this.saw = sees ? this.saw + dt : 0;

    /* the aim swings round to where the other one will be, with a hand that is not quite steady */
    this.errT -= dt;
    if (this.errT <= 0) {
      this.errT = 0.25 + random() * 0.45;
      this.errTo =
        (random() + random() - 1) * K.miss * (1 + min(1, hypot(foe ? foe.b.vx : 0, foe ? foe.b.vy : 0) / 8));
    }
    this.err += ((this.errTo || 0) - this.err) * min(1, dt * 7);
    let want = this.a;
    if (sees) {
      const t = G.speed ? (d / G.speed) * K.lead : 0;
      const fx = foe.b.x + foe.b.vx * t;
      let fy = foe.b.y + 0.95 + foe.b.vy * t * 0.7;
      fy += 0.5 * (G.drop || (G.kind === 'ball' ? 3.2 : 0)) * t * t;
      if (G.kind === 'rocket' && foe.b.ground) fy -= 0.6;
      want = atan2(fy - y, fx - b.x) + this.err;
    } else if (this.path && this.path.length)
      want = atan2((this.path[0][1] - b.y - 0.9) * 0.35, this.path[0][0] - b.x || b.face);
    let da = atan2(sin(want - this.a), cos(want - this.a));
    this.a += clamp(da, -K.turn * dt, K.turn * dt);
    o.a = this.a;

    /* the trigger */
    da = abs(atan2(sin(want - this.a), cos(want - this.a)));
    this.hold -= dt;
    this.pause -= dt;
    const reach = G.kind === 'flame' ? 5 : G.reach || (G.pellets ? 13 : G.id === 'longtom' ? 60 : 32);
    let fire = sees && this.saw > K.wait && d < reach && da < 0.09 + 0.5 / max(1, d);
    if (fire && this.pause > 0) fire = false;
    if (fire && this.hold < -0.25) this.hold = K.burst[0] + random() * (K.burst[1] - K.burst[0]);
    if (fire && this.hold <= 0) {
      this.pause = K.rest * (0.6 + random());
      this.hold = -1;
      fire = false;
    }
    // not at its own feet with something that goes bang
    if (G.kind === 'rocket' && (d < 3.4 || M.ray(b.x, y, b.x + cos(this.a) * 4, y + sin(this.a) * 4) < 3))
      fire = false;
    o.fire = fire;
    if (gun && gun.mag === 0) {
      const other = me.guns.findIndex((x, i) => i !== me.cur && x.mag > 0);
      if (other >= 0 && sees) o.swap = other;
      else o.reload = true;
    } else if (gun && !sees && G.mag && gun.mag < G.mag * 0.5 && gun.spare > 0) o.reload = true;
    if (sees && d < 1.75) o.melee = random() < dt * 5;
    if (me.tnt > 0 && foe && d > 5 && d < 15 && this.saw !== 0 && random() < K.toss * dt * 0.7)
      o.toss = this.lob(b, y, foe);

    this.steer(dt, me, w, foe, sees, d, G, o);
    return o;
  }
  /** Which way and how hard to throw dynamite to land it by somebody. */
  lob(b, y, foe) {
    const dx = foe.b.x + foe.b.vx * 0.5 - b.x;
    const dy = foe.b.y + 0.3 - y;
    const t = clamp(abs(dx) / 11, 0.45, 1.25);
    const vx = dx / t;
    const vy = dy / t + 10 * t;
    return { a: atan2(vy, vx), v: clamp(hypot(vx, vy), 6, 17) };
  }
  decide(me, w) {
    const { M } = w;
    const { b } = me;
    const K = this.k;
    /* who to fight */
    let best = null;
    let bs = 1e9;
    for (const p of w.bodies) {
      if (p.dead || p.seat === me.seat || w.friendly(me.seat, p.seat)) continue;
      const d = hypot(p.b.x - b.x, p.b.y - b.y);
      const see = M.clear(b.x, b.y + 1.2, p.b.x, p.b.y + 0.95);
      let k = d * (see ? 0.55 : 1.5) - (p === this.foe ? 4 : 0);
      if (w.gold && w.gold.by === p.seat) k -= 26;
      if (k < bs) {
        bs = k;
        best = p;
      }
    }
    this.foe = best;
    const gun = me.guns[me.cur];
    const has = me.guns.reduce((n, x) => max(n, x.mag + x.spare > 0 ? LIKE[GUNS[x.g].id][1] : 0), 0);
    /* what to go for: someone to shoot, or something worth fetching on the way */
    let goal = null;
    let gs = 0.4;
    if (best) {
      goal = { x: best.b.x, y: best.b.y, foe: true };
      gs = 1;
    }
    w.items.forEach((what, i) => {
      if (what === null || (i === this.skip && this.skipT > 0)) return;
      const p = M.items[i];
      let want = 0;
      if (what === CANTEEN) want = me.hp < 75 ? (100 - me.hp) / 16 : 0;
      else if (what === TINVEST) want = me.vest < 20 ? 2.4 : 0;
      else if (what === BUNDLE) want = me.tnt < 2 ? 1.6 : 0;
      else if (what < 100)
        want =
          max(0, LIKE[GUNS[what].id][1] - has) + (has < 4 ? 2 : 0) + (gun && gun.mag + gun.spare < 6 ? 3 : 0);
      if (!want) return;
      const d = hypot(p.x - b.x, p.y - b.y);
      const k = (want * 9) / (6 + d);
      if (k > gs) {
        gs = k;
        goal = { x: p.x, y: p.y, item: i };
      }
    });
    if (w.gold) {
      const g = w.gold;
      const mine = g.by >= 0 && w.friendly(me.seat, g.by);
      if (g.by === me.seat) goal = { x: w.home.x, y: w.home.y };
      else if (
        g.by < 0 &&
        (me.seat % 3 !== 2 || hypot(g.x - b.x, g.y - b.y) < 16) &&
        !(goal && goal.item !== undefined && gs > 4)
      )
        goal = { x: g.x, y: g.y };
      else if (mine && me.seat % 2 === 0) {
        const c = w.bodies.find((p) => p.seat === g.by);
        if (c) goal = { x: c.b.x, y: c.b.y, guard: true };
      }
    }
    if (!goal) {
      if (!this.roam || hypot(this.roam.x - b.x, this.roam.y - b.y) < 3)
        this.roam = M.spawn[floor(random() * M.spawn.length)];
      goal = this.roam;
    }
    this.goal = goal;
    const far =
      !this.path ||
      !this.end ||
      hypot(this.end.x - goal.x, this.end.y - goal.y) > 2.5 ||
      (this.age = (this.age || 0) + K.wits) > 1.6;
    if (far) {
      this.path = route(M, b.x, b.y, goal.x, goal.y);
      if (this.path) this.path.shift();
      this.end = { x: goal.x, y: goal.y };
      this.age = 0;
    }
    /* the gun for the job */
    if (best) {
      const d = hypot(best.b.x - b.x, best.b.y - b.y);
      let bi = me.cur;
      let bq = -1e9;
      me.guns.forEach((x, i) => {
        if (x.mag + x.spare <= 0) return;
        const [r, q] = LIKE[GUNS[x.g].id];
        const s = q * 1.2 - abs(d - r) * 0.42 + (i === me.cur ? 1.6 : 0) - (x.mag ? 0 : 2.5);
        if (s > bq) {
          bq = s;
          bi = i;
        }
      });
      if (bi !== me.cur) this.out.swap = bi;
    }
  }
  steer(dt, me, w, foe, sees, d, G, o) {
    const { M } = w;
    const { b } = me;
    let tx = b.x;
    let ty = b.y;
    let close = false;
    const like = LIKE[G.id][0];
    const fight = sees && this.goal && this.goal.foe;
    if (fight && d < like * 1.25) {
      /* in a fight: keep the distance the gun likes, weaving */
      this.sideT -= dt;
      if (this.sideT <= 0) {
        this.sideT = 0.5 + random() * 1.1;
        this.side = random() < 0.5 ? -1 : 1;
        this.lift = random() * 3.4 - 0.6;
      }
      const away = d < like * 0.6 ? -1 : d > like ? 1 : 0;
      tx = b.x + (away ? Math.sign(foe.b.x - b.x) * away * 4 : this.side * 4);
      ty = max(b.y - 2, foe.b.y + (this.lift || 0));
      if (M.at(b.x + Math.sign(tx - b.x) * 1.1, b.y + 1) < 0.4) this.side *= -1;
    } else if (this.path && this.path.length) {
      const p = this.path[0];
      const last = this.path.length === 1;
      tx = p[0];
      ty = p[1] - 0.9;
      if (last && this.goal) {
        tx = this.goal.x;
        ty = this.goal.y;
        close = true;
      }
      if (hypot(tx - b.x, ty - b.y) < (last ? 0.5 : 1.15)) this.path.shift();
    }
    const ex = tx - b.x;
    const ey = ty - b.y;
    o.x = abs(ex) < 0.22 ? 0 : clamp(ex * 1.4, -1, 1);
    o.y = 0;
    // enough steam? wait on the ground until there is, unless somebody is shooting
    if (b.fuel < 9) this.rest = true;
    else if (b.fuel > (sees ? 34 : 72)) this.rest = false;
    const rise = ey > 0.7 || (ey > 0.25 && !b.ground) || (!b.ground && b.vy < -7 && ey > -2.5);
    if (rise && !(this.rest && b.ground)) o.jet = b.vy < 2 + ey * 2.2;
    if (this.rest && b.ground && ey > 1.5 && !sees) o.x = 0;
    // through a wooden ledge
    if (ey < -1.2 && b.ground && b.plat) o.y = -1;
    // held up by a corner: hop, then look for another way
    if (abs(o.x) > 0.3 && abs(b.vx) < 0.7) this.stuck += dt;
    else this.stuck = max(0, this.stuck - dt * 2);
    if (this.stuck > 0.35) o.jet = b.fuel > 4;
    if (this.stuck > 1.3) {
      this.stuck = 0;
      this.path = null;
      this.roam = null;
      this.think = 0;
    }
    // dodge a stick of dynamite
    for (const t of w.tnt || [])
      if (hypot(t.x - b.x, t.y - b.y) < TNT.blast + 0.6 && t.t > 0.5 && random() < 0.75) {
        o.x = b.x < t.x ? -1 : 1;
        o.jet = b.fuel > 5;
      }
    // standing on something it does not get: leave it for a while
    this.skipT = (this.skipT || 0) - dt;
    const it = this.goal && this.goal.item;
    if (
      it !== undefined &&
      it !== null &&
      it !== false &&
      hypot(this.goal.x - b.x, this.goal.y - b.y) < 1.2
    ) {
      this.at = (this.at || 0) + dt;
      if (this.at > 1.4) {
        this.skip = it;
        this.skipT = 6;
        this.at = 0;
        this.think = 0;
      }
    } else this.at = 0;
    if (close && this.goal && this.goal.item === undefined && !this.goal.foe && abs(ex) < 0.4 && abs(ey) < 1)
      this.path = null;
  }
}
export { GUN };
