// The players the host moves: they look for a place, paint themselves to match it, and hunt with their eyes.
import {
  DIFFS,
  FIRE_DELAY,
  angleDiff,
  clamp,
  hsvToRgb,
  poseIndex,
  rgbToHsv,
  suspicionRate,
} from './logic.js';
import { huntersOf, like } from './match.js';
import { HUNT_CIRCLE } from './maps.js';
import { FLOOR, WALL, buried } from './walker.js';

const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const AT_WALL = [
  'stand',
  'pole',
  'lean',
  'tpose',
  'cactus',
  'statue',
  'arrow',
  'hero',
  'teapot',
  'wave',
  'kneel',
];
const LOW_DOWN = ['hug', 'ball', 'curl', 'sit', 'cross', 'squat', 'fold', 'chair'];
const UP_HIGH = ['stand', 'pole', 'tpose', 'hang', 'arrow', 'star', 'cactus'];

export class Bots {
  constructor(game) {
    this.game = game;
    this.brains = new Map();
    this.noise = null; // the last whistle hunters heard: { p, t }
  }

  brain(id) {
    if (!this.brains.has(id)) this.brains.set(id, { id, think: rnd(0.4), wait: rnd(2) });
    return this.brains.get(id);
  }
  /** Everyone starts thinking afresh when a phase begins. */
  reset() {
    this.brains.clear();
    this.noise = null;
    this.seen = new Map(); // squares hunters looked at, and when
  }
  hear(p) {
    this.noise = { p: [...p], t: this.game.time };
  }

  update(dt) {
    const { game } = this;
    const { s } = game;
    this.skill = DIFFS[s.rules.skill] || DIFFS.normal;
    for (const a of game.actors.values()) {
      if (!a.bot || a.kind !== 'player') continue;
      const b = this.brain(a.id);
      const role = s.role[a.id];
      const world = game.worldOf(a.place);
      if (!world?.nav) continue;
      a.speed = 0;
      if (s.phase === 'lobby' || s.phase === 'select' || (s.phase === 'hide' && role === 'hunter'))
        this.stroll(a, b, dt, world);
      else if (s.phase === 'hide' && role === 'hider') this.hide(a, b, dt, world);
      else if (s.phase === 'search' && role === 'hunter') this.hunt(a, b, dt, world);
      else if (s.phase === 'search' && role === 'hider' && s.rules.mode !== 'chicken')
        this.stay(a, b, dt, world);
      else if (s.phase === 'answer') this.clap(a, b, dt);
    }
  }

  /* ---------- getting around ---------- */

  move(a, dt, world, x, z, run = false, more = {}) {
    const l = Math.hypot(x, z);
    const pace = this.skill.speed * (this.game.s.phase === 'search' ? 0.92 : 1);
    a.run = run;
    a.walker.step(dt, world, { x: l > 1 ? x / l : x, z: l > 1 ? z / l : z, run, ...more }, a.body, pace);
    a.speed = a.walker.speed;
  }

  /** Follows a route; true when there. */
  go(a, b, to, dt, world, run) {
    if (!b.path || b.to !== to) {
      b.path = world.path(a.pos, to);
      b.to = to;
      b.stuck = 0;
      if (!b.path) return true;
    }
    const p = a.pos;
    while (b.path.length && Math.hypot(b.path[0][0] - p[0], b.path[0][2] - p[2]) < 0.32) b.path.shift();
    if (!b.path.length) {
      this.move(a, dt, world, 0, 0);
      return true;
    }
    const [x, , z] = b.path[0];
    const l = Math.hypot(x - p[0], z - p[2]) || 1;
    this.move(a, dt, world, (x - p[0]) / l, (z - p[2]) / l, run);
    if (!b.eyes)
      a.avatar.yaw += angleDiff(a.avatar.yaw, Math.atan2(x - p[0], z - p[2])) * Math.min(1, dt * 9);
    b.stuck = a.speed < 0.3 ? b.stuck + dt : 0;
    if (b.stuck > 0.7) {
      b.path.shift();
      b.stuck = 0.2;
      b.jams = (b.jams || 0) + 1;
      if (b.jams > 5) {
        b.jams = 0;
        b.path = null;
        return true;
      }
    }
    return false;
  }

  stroll(a, b, dt, world) {
    const { game } = this;
    const { s } = game;
    // someone has to hunt: bots step onto the red circle when nobody else does
    if (s.phase === 'select' && ['basic', 'infection'].includes(s.rules.mode)) {
      const list = [...game.actors.values()].filter((o) => o.bot && o.kind === 'player');
      const free = s.rules.hunters - game.volunteers().filter((id) => !game.actors.get(id)?.bot).length;
      const i = list.indexOf(a);
      if (i < free) {
        b.circle ||= [HUNT_CIRCLE.x + Math.cos(i * 2.2) * 0.8, 0.16, HUNT_CIRCLE.z + Math.sin(i * 2.2) * 0.8];
        a.setPose(0);
        if (this.go(a, b, b.circle, dt, world, true)) this.move(a, dt, world, 0, 0);
        return;
      }
      if (Math.hypot(a.pos[0] - HUNT_CIRCLE.x, a.pos[2] - HUNT_CIRCLE.z) < HUNT_CIRCLE.r + 0.3) {
        const n = pick(world.walk);
        b.goal = [n.x, n.y, n.z];
        b.wait = 0;
      }
    }
    if (b.wait > 0) {
      b.wait -= dt;
      this.move(a, dt, world, 0, 0);
      return;
    }
    if (!b.goal) {
      const n = pick(world.walk);
      b.goal = [n.x, n.y, n.z];
      if (n.y > 0.4 || Math.hypot(n.x - HUNT_CIRCLE.x, n.z - HUNT_CIRCLE.z) < HUNT_CIRCLE.r + 0.4)
        b.goal = null;
      a.setPose(0);
      return;
    }
    if (this.go(a, b, b.goal, dt, world, false)) {
      b.goal = null;
      b.wait = rnd(5, 1.5);
      if (Math.random() < 0.45) a.setPose(1 + Math.floor(rnd(30)));
    }
  }

  /* ---------- hiding ---------- */

  spots(a, world) {
    const { game } = this;
    const { map } = game.stages.map;
    const taken = [...game.actors.values()].filter((o) => o !== a && o.place === 'map').map((o) => o.pos);
    for (const q of this.brains.values()) if (q.spot && q.id !== a.id) taken.push(q.spot.p);
    const free = (p) => taken.every((t) => Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) > 2.6);
    const away = (p) => Math.min(1, Math.hypot(p[0] - map.hunt[0], p[2] - map.hunt[2]) / 12);
    const out = [];
    for (const q of map.spots)
      if (free(q.p) && Math.random() < 0.6)
        out.push({
          p: q.p,
          yaw: q.yaw,
          pose: q.pose,
          n: null,
          score: away(q.p) + rnd(0.7) + (q.under ? 0.35 : 0.1),
        });
    for (let i = 0; i < 40; i++) {
      const n = pick(world.walk);
      const c = [n.x, n.y, n.z];
      if (!free(c)) continue;
      let wall = null;
      let sides = 0;
      for (let k = 0; k < 8; k++) {
        const an = (k / 8) * Math.PI * 2;
        const hit = world.castSolid([n.x, n.y + 0.5, n.z], [Math.sin(an), 0, Math.cos(an)], 1.1);
        if (!hit || Math.abs(hit.n[1]) > 0.5 || hit.s.y1 < n.y + 0.9) continue;
        sides++;
        if (!wall || hit.t < wall.t) wall = { ...hit, d: [Math.sin(an), 0, Math.cos(an)] };
      }
      if (!wall) continue;
      const flat = Math.hypot(wall.n[0], wall.n[2]) || 1;
      const w = [wall.n[0] / flat, 0, wall.n[2] / flat];
      const at = [n.x + wall.d[0] * wall.t, n.y, n.z + wall.d[2] * wall.t];
      const tall = wall.s.y1 - n.y;
      const high = tall > 2.4 && Math.random() < 0.28;
      const pose =
        tall < 1.6 ? pick(LOW_DOWN) : high ? pick(UP_HIGH) : pick(Math.random() < 0.65 ? AT_WALL : LOW_DOWN);
      const yaw = Math.atan2(w[0], w[2]) + (Math.random() < 0.5 ? 0 : Math.PI) + rnd(0.3, -0.3);
      out.push({
        p: at,
        from: c,
        yaw,
        pose,
        n: w,
        high,
        score: away(c) + rnd(0.8) + Math.min(4, sides) * 0.12,
      });
    }
    return out.sort((p, q) => q.score - p.score);
  }

  /** Puts the body where it will stay. False when it does not fit there. */
  settle(a, q, world) {
    const v = a.avatar;
    const keep = [...a.pos];
    const was = v.yaw;
    a.setPose(poseIndex(q.pose));
    v.yaw = q.yaw;
    const w = a.walker;
    w.on = FLOOR;
    if (q.n) {
      const far = v.reach([-q.n[0], 0, -q.n[2]]) - 0.01;
      w.p = [q.p[0] + q.n[0] * far, q.p[1], q.p[2] + q.n[2] * far];
      if (q.high) {
        const roof = world.roof(w.p[0], w.p[2], w.p[1] + 0.8, 0.15);
        const y = w.p[1] + rnd(0.5, 0.25) * Math.max(0, roof - w.p[1] - a.body.tall);
        const o = [w.p[0] + q.n[0] * 0.3, y + 0.6, w.p[2] + q.n[2] * 0.3];
        const hit = world.castSolid(o, [-q.n[0], 0, -q.n[2]], 1.4);
        if (hit && Math.abs(hit.t - 0.3 - far) < 0.1) {
          w.p[1] = y;
          w.on = WALL;
          w.n = q.n;
        }
      }
    } else w.p = [...q.p];
    if (w.on === FLOOR) {
      const f = world.floor(w.p[0], w.p[2], w.p[1] + 0.05, 0.12, 0.1);
      if (f > -50) w.p[1] = f;
    }
    v.pos = w.p;
    if (buried(world, a.avatar.points(5)) < 0.16) {
      a.speed = 0;
      return true;
    }
    w.place(keep);
    a.setPose(0);
    v.yaw = was;
    return false;
  }

  hide(a, b, dt, world) {
    const left = this.game.s.left;
    if (b.done) return;
    if (!b.spot) {
      b.list ||= this.spots(a, world);
      b.spot = b.list.shift();
      if (!b.spot) {
        // nowhere fits: curl up right here
        b.spot = { p: [...a.pos], yaw: a.avatar.yaw, pose: 'ball', n: null };
        b.here = true;
      }
      b.path = null;
    }
    if (!b.here) {
      const goal = b.spot.from || b.spot.p;
      if (!this.go(a, b, goal, dt, world, left < 60 || b.run)) {
        b.walked = (b.walked || 0) + dt;
        if (b.walked < Math.max(6, left * 0.55)) return;
      }
      b.walked = 0;
      if (!this.settle(a, b.spot, world)) {
        b.spot = null;
        if (left > 8) return;
        b.spot = { p: [...a.pos], yaw: a.avatar.yaw, pose: 'ball', n: null };
        a.setPose(poseIndex('ball'));
      }
      b.here = true;
      return;
    }
    b.plan ||= this.plan(a, b.spot);
    // a few dabs at a time, so it looks like someone painting
    b.dabs = (b.dabs || 0) + dt * Math.max(26, b.plan.length / Math.max(1, left - 5));
    const list = [];
    while (b.dabs >= 1 && b.plan.length) {
      b.dabs--;
      const st = b.plan.pop()();
      if (st) list.push(st);
    }
    for (const st of list) this.game.paint(a, st);
    if (!b.plan.length) b.done = true;
  }

  /** The strokes that make a body look like what is behind it. */
  plan(a, spot) {
    const { game } = this;
    const stage = game.stages.map;
    const v = a.avatar;
    const c = v.center();
    const care = clamp(this.skill.paint + rnd(0.14, -0.14), 0.2, 0.98);
    const n = spot.n || [Math.sin(v.yaw), 0, Math.cos(v.yaw)];
    const eye = [c[0] + n[0] * 3.4, c[1] + (spot.n ? 0.6 : 2.2), c[2] + n[2] * 3.4];
    const off = {
      h: rnd(1, -1) * (1 - care) * 34,
      s: 1 + rnd(1, -1) * (1 - care) * 0.7,
      v: 1 + rnd(1, -1) * (1 - care) * 0.8,
    };
    const miss = (q) => {
      const [h, s, w] = rgbToHsv(...q);
      return hsvToRgb((h + off.h + 360) % 360, clamp(s * off.s, 0, 1), clamp(w * off.v, 0, 1));
    };
    const body = v.body;
    const r = 0.036 + (1 - care) * 0.03;
    const behind = (q) => {
      const d = [q.p[0] - eye[0], q.p[1] - eye[1], q.p[2] - eye[2]];
      const l = Math.hypot(...d) || 1;
      const u = d.map((x) => x / l);
      const turned = q.n[0] * u[0] + q.n[1] * u[1] + q.n[2] * u[2];
      if (turned < 0.12)
        return stage.look(
          q.p.map((x, i) => x + u[i] * 0.04),
          u,
          14,
        );
      const w = [-n[0], -0.02, -n[2]];
      return stage.look(
        q.p.map((x, i) => x + (i === 1 ? 0 : n[i] * 0.35)),
        w,
        6,
      );
    };
    const pts = v.points(1);
    const dabs = pts.map((q) => () => {
      const bg = behind(q);
      if (!bg || (Math.random() > care + 0.25 && Math.random() < 0.6)) return null;
      const at = [0, 1, 2].map((i) => body.position[q.v * 3 + i]);
      return {
        a: at,
        b: at,
        n: [0, 1, 2].map((i) => body.normal[q.v * 3 + i]),
        radius: r,
        rgb: miss(bg.rgb),
        alpha: 1,
        rough: bg.rough,
        metal: bg.metal,
        glow: false,
      };
    });
    // one coat all over first
    const base = pts.slice(0, 40).map(behind).filter(Boolean);
    const mean = [0, 1, 2].map((i) => base.reduce((t, q) => t + q.rgb[i], 0) / (base.length || 1));
    const coat = () => ({
      a: [0, 0, 0],
      b: [0, 1, 0],
      n: null,
      radius: 0.4,
      rgb: base.length ? miss(mean) : [0.5, 0.45, 0.4],
      alpha: 1,
      rough: base[0]?.rough ?? 0.7,
      metal: 0,
      glow: false,
    });
    return [...dabs, coat];
  }

  /** While hunters search: keep still, whistle now and then, and sometimes lose your nerve. */
  stay(a, b, dt, world) {
    const { game } = this;
    b.next ??= rnd(70, 25);
    if ((b.next -= dt) < 0) {
      b.next = rnd(80, 30);
      if (game.s.left < game.s.rules.search - 25) game.taunt(a.id);
    }
    if (b.flee) {
      a.run = true;
      if (this.go(a, b, b.flee, dt, world, true)) {
        b.flee = null;
        a.setPose(poseIndex(pick(LOW_DOWN)));
      }
      return;
    }
    if ((b.think -= dt) > 0) return;
    b.think = 0.5;
    if (b.brave) return;
    for (const id of huntersOf(game.s)) {
      const h = game.actors.get(id);
      const d = h && Math.hypot(h.pos[0] - a.pos[0], h.pos[2] - a.pos[2]);
      if (!h || d > 4 || !game.world.sees(h.eye(), a.avatar.center(), 0.4)) continue;
      const sure = h.bot ? this.brain(id).sure?.get(a.id) || 0 : 0.2;
      // a shot that only just missed is a good reason to run
      if (Math.random() > 0.01 + sure * 0.08 + (game.time - h.shotAt < 1.2 ? 0.25 : 0)) continue;
      b.brave = Math.random() < 0.6; // most only run once
      const n = pick(world.walk.filter((q) => Math.hypot(q.x - h.pos[0], q.z - h.pos[2]) > 9));
      if (!n) continue;
      a.setPose(0);
      a.walker.on = FLOOR;
      b.flee = [n.x, n.y, n.z];
      b.path = null;
      return;
    }
  }

  /* ---------- hunting ---------- */

  /** How much a body stands out against what is behind it, 0..1. */
  contrast(h, t) {
    const { game } = this;
    const eye = h.eye();
    const key = `${t.avatar.version}|${t.avatar.pose}|${[...t.pos, ...eye].map((v) => Math.round(v / 1.2)).join()}`;
    if (t.look?.key === key) return t.look.c;
    const stage = game.stages.map;
    let sum = 0;
    let n = 0;
    for (const q of t.avatar.points(9)) {
      const d = [q.p[0] - eye[0], q.p[1] - eye[1], q.p[2] - eye[2]];
      const l = Math.hypot(...d) || 1;
      const u = d.map((x) => x / l);
      if (q.n[0] * u[0] + q.n[1] * u[1] + q.n[2] * u[2] > -0.05) continue;
      const bg = stage.look(
        q.p.map((x, i) => x + u[i] * 0.05),
        u,
        16,
      );
      if (!bg) continue;
      const c = t.avatar.paintAt(q.v);
      const diff = Math.hypot(c.rgb[0] - bg.rgb[0], c.rgb[1] - bg.rgb[1], c.rgb[2] - bg.rgb[2]) / 1.732;
      sum += diff + (c.metal > 0.5 !== bg.metal > 0.5 ? 0.06 : 0);
      n++;
    }
    const c = n ? sum / n : 0.1;
    t.look = { key, c };
    return c;
  }

  hunt(a, b, dt, world) {
    const { game } = this;
    const now = game.time;
    b.sure ||= new Map();
    b.eyes = true;
    b.sweep = (b.sweep ?? rnd(6)) + dt;
    const eye = a.eye();
    // look around
    if ((b.think -= dt) <= 0) {
      const step = 0.2;
      b.think = step;
      const look = [Math.sin(a.avatar.yaw), Math.cos(a.avatar.yaw)];
      const seen = new Set();
      for (const t of game.targets(a.id)) {
        const c = t.avatar.center();
        const d = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]];
        const dist = Math.hypot(...d);
        const level = Math.hypot(d[0], d[2]) || 1;
        if (dist > 20 || (dist > 1.2 && (d[0] * look[0] + d[2] * look[1]) / level < 0.62)) continue;
        const pts = t.avatar.points(60);
        const open = pts.filter((q) => world.sees(eye, q.p, 0.22)).length / pts.length;
        if (open < 0.12) continue;
        seen.add(t.id);
        const more = suspicionRate({
          contrast: this.contrast(a, t),
          dist: dist / clamp(t.avatar.size, 0.6, 1.4),
          moving: t.moving,
          cover: Math.min(1, open * 1.6),
          // on show first: they know exactly what to look for
          skill: this.skill.see * (game.s.rules.mode === 'chicken' ? 3 : 1),
        });
        b.sure.set(t.id, Math.min(1.3, (b.sure.get(t.id) || 0) + more * step));
      }
      for (const [id, v] of b.sure) if (!seen.has(id)) b.sure.set(id, Math.max(0, v - 0.09 * step));
      const best = [...b.sure].sort((p, q) => q[1] - p[1])[0];
      const prey = best && best[1] > 0.8 ? game.actors.get(best[0]) : null;
      b.prey = prey && game.targets(a.id).includes(prey) ? prey : null;
      const cell = `${Math.floor(a.pos[0] / 3)},${Math.floor(a.pos[1] / 2.4)},${Math.floor(a.pos[2] / 3)}`;
      this.seen.set(cell, now);
    }
    if (b.prey) return this.chase(a, b, dt, world, eye);
    // follow a whistle, or go where nobody looked for longest
    if (this.noise && now - this.noise.t < 1 && b.heard !== this.noise.t) {
      b.heard = this.noise.t;
      if (Math.random() < 0.75) {
        b.goal = [this.noise.p[0] + rnd(5, -5), this.noise.p[1], this.noise.p[2] + rnd(5, -5)];
        b.path = null;
      }
    }
    if (!b.goal) {
      let top = -1e9;
      for (let i = 0; i < 14; i++) {
        const n = pick(world.walk);
        const age =
          now -
          (this.seen.get(`${Math.floor(n.x / 3)},${Math.floor(n.y / 2.4)},${Math.floor(n.z / 3)}`) ??
            now - 200);
        const v = Math.min(age, 200) * 0.12 - Math.hypot(n.x - a.pos[0], n.z - a.pos[2]) * 0.55 + rnd(4);
        if (v > top) {
          top = v;
          b.goal = [n.x, n.y, n.z];
        }
      }
      b.path = null;
    }
    if (b.pause > 0) {
      b.pause -= dt;
      this.move(a, dt, world, 0, 0);
      a.avatar.yaw += Math.sin(b.sweep * 0.9) * dt * 1.5;
    } else {
      const there = this.go(a, b, b.goal, dt, world, false);
      const v = a.walker.v;
      if (Math.hypot(v[0], v[2]) > 0.4) {
        const want = Math.atan2(v[0], v[2]) + Math.sin(b.sweep * 1.1) * 0.75;
        a.avatar.yaw += angleDiff(a.avatar.yaw, want) * Math.min(1, dt * 4.5);
      }
      if (there) {
        b.goal = null;
        b.pause = rnd(3.2, 1);
      }
    }
    a.aim += (Math.sin(b.sweep * 0.6) * 0.18 - a.aim) * Math.min(1, dt * 3);
    // now and then a shot at something odd, like people do
    b.odd = (b.odd ?? rnd(45, 18)) - dt;
    if (b.odd < 0 && b.pause > 0 && !game.s.rules.ammo && now - a.shotAt > FIRE_DELAY) {
      b.odd = rnd(60, 25);
      const y = a.avatar.yaw + rnd(0.3, -0.3);
      const p = rnd(0.15, -0.35);
      game.shoot(a, eye, [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)]);
    }
  }

  chase(a, b, dt, world, eye) {
    const { game } = this;
    const t = b.prey;
    const c = t.avatar.center();
    const d = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]];
    const dist = Math.hypot(...d);
    const yaw = Math.atan2(d[0], d[2]);
    const turn = angleDiff(a.avatar.yaw, yaw);
    a.avatar.yaw += turn * Math.min(1, dt * 6);
    a.aim += (Math.asin(clamp(d[1] / dist, -1, 1)) - a.aim) * Math.min(1, dt * 7);
    const open = world.sees(eye, c, 0.35);
    b.goal = null;
    if (dist > 5.5 || !open || t.moving) {
      if (!b.path || Math.hypot(b.to[0] - t.pos[0], b.to[2] - t.pos[2]) > 1) b.path = null;
      const to = b.path ? b.to : [...t.pos];
      if (this.go(a, b, to, dt, world, t.moving) && !open) {
        b.sure.set(t.id, 0.3);
        b.prey = null;
      }
    } else this.move(a, dt, world, 0, 0);
    // not sure after a good look? One shot settles it
    if (b.staring !== t.id) {
      b.staring = t.id;
      b.stare = 0;
    }
    b.stare += dt;
    if (b.stare > 9) {
      b.sure.set(t.id, 0);
      b.prey = b.staring = null;
      return;
    }
    if (((b.sure.get(t.id) || 0) < 1 && b.stare < 2.6) || !open || Math.abs(turn) > 0.12) return;
    b.ready = (b.ready || 0) + dt;
    if (b.ready < 0.45 / this.skill.speed || game.time - a.shotAt < FIRE_DELAY) return;
    b.ready = 0;
    const err = 0.026 * this.skill.aim * (t.moving ? 2 : 1);
    const q = pick(t.avatar.points(40).filter((o) => world.sees(eye, o.p, 0.2))) || { p: c };
    const e = q.p.map((v, i) => v - eye[i]);
    const l = Math.hypot(...e) || 1;
    const u = e.map((v) => v / l + rnd(err, -err));
    const len = Math.hypot(...u);
    const hit = game.shoot(
      a,
      eye,
      u.map((v) => v / len),
    );
    b.staring = null;
    if (hit === t.id) {
      b.sure.delete(t.id);
      b.missed = 0;
    } else if ((b.missed = (b.missed || 0) + 1) % 4 === 0) {
      // keeps missing: maybe it was only a lamp. Look elsewhere and come back later
      b.sure.set(t.id, 0);
      b.prey = null;
    } else b.sure.set(t.id, 0.66);
  }

  clap(a, b, dt) {
    const { s } = this.game;
    b.like ??= rnd(12, 3);
    if ((b.like -= dt) > 0 || b.liked) return;
    b.liked = true;
    const ids = Object.keys(s.role).filter((id) => id !== a.id && (s.role[id] === 'hider' || s.found[id]));
    if (!ids.length) return;
    // the best hidden ones get most of the likes
    ids.sort((p, q) => (s.points[q] || 0) - (s.points[p] || 0));
    if (like(s, a.id, ids[Math.floor(Math.random() ** 2 * ids.length)])) this.game.sync();
  }
}
