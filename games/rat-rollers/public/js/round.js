// One round, whatever the mode: steps the physics, runs the bots, shows everyone, moves the camera and reports what
// happened. Online, your own rat (and on the host's device the bots) are worked out here; the others arrive as
// snapshots and are carried on along their path until the next one.
import * as THREE from 'three';
import {
  STEP,
  G,
  makeWorld,
  makeRat,
  stepRat,
  respawn,
  bump,
  shove,
  ground,
  SPAWN_T,
  FALL_T,
  TOP,
  REGROW,
} from './sim.js';
import { makeBot, botThink, botDrop } from './bot.js';
import { pose, clamp, lerp, wrap, jetHeight, gustForce } from './course.js';
import { STONY } from './skins.js';
import { viewOf, keep } from './scene.js';
import { worldOf } from './worlds.js';
import { Actor } from './actor.js';
import { WHEELS } from './looks.js';
import { near } from './near.js';
import { Teasing } from './tease.js';

const STATES = ['roll', 'tumble', 'fall', 'spawn', 'out'];
const A = { x: 0, y: 0, z: 0 },
  B = { x: 0, y: 0, z: 0 };
const NOINP = { x: 0, z: 0, jump: false, hold: false, dash: false };
const HOMEINP = { x: 0, z: 0, jump: false, hold: false, dash: false, home: true };
// (to the left, on from the line) in metres
const HOMES = [
  [0, 3.6],
  [2.3, 4],
  [-2.3, 4],
  [4.2, 5.4],
  [-4.2, 5.4],
  [3.4, 7.8],
  [-3.4, 7.8],
  [1.2, 1.4],
];
const r2 = (v) => Math.round(v * 100) / 100,
  r3 = (v) => Math.round(v * 1000) / 1000;

/** A soft round shadow right under the rat, so you can see where you will come down. */
let blob = null;
function blobMesh() {
  if (!blob) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(20,8,4,0.85)');
    gr.addColorStop(0.55, 'rgba(20,8,4,0.4)');
    gr.addColorStop(1, 'rgba(20,8,4,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    blob = {
      g: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      m: new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    };
  }
  const q = new THREE.Mesh(blob.g, blob.m.clone());
  q.renderOrder = 2;
  return q;
}

export class Round {
  /**
   * o: { kind: 'level' | 'race' | 'endless' | 'drop', course, racers: [{ seat, name, rat, wheel, me, bot, remote }],
   *      real, lives, count (seconds before the start), net: { now(), startAt, send(m) } }
   * on(event, data): 'go', 'count', 'cp', 'cheese', 'fall', 'finish', 'out', 'over', 'knock'...
   */
  constructor(stage, input, sound, o, on) {
    Object.assign(this, { stage, input, sound, o, on });
    this.course = o.course;
    this.kind = o.kind;
    this.drop = o.kind === 'drop';
    this.w = makeWorld(this.course);
    stage.sky.set(this.course.sky);
    sound.place(worldOf(this.course.sky).id, this.course.sky);
    this.view = viewOf(stage, this.course);
    if (this.view.life)
      this.view.life.splash = (x, y, z, k) => {
        const d = Math.hypot(x - this.focus.r.x, z - this.focus.r.z);
        stage.fx.splash('water', x, y, z, k);
        if (d < 30) this.sound.play('plop', 0.5 * (1 - d / 30));
      };
    this.T = o.net ? (o.net.now() - o.net.startAt) / 1000 : -(o.count ?? 3);
    this.t = Math.floor(this.T / STEP) * STEP; // simulated up to here
    this.lastCount = 9;
    this.started = false;
    this.paused = false;
    this.lives = o.lives || 0;
    this.shake = 0;
    this.hitStop = 0;
    this.seam = 0;
    this.sendAt = 0;
    const all = o.racers;
    this.racers = all.map((q, i) => {
      const seat = q.seat ?? i;
      const at = this.course.grid(seat);
      if (this.kind === 'level' || this.kind === 'endless') {
        // alone you stand in the middle
        at.x = this.course.grid0.x;
        at.z = this.course.grid0.z;
      }
      const r = makeRat(this.course, at);
      r.real = !!(q.me && o.real);
      r.lane = this.kind === 'race' ? ((seat % 4) - 1.5) * 0.9 : 0;
      if (q.me) r.got = new Set();
      const c = {
        ...q,
        seat,
        r,
        ev: [],
        inp: { ...NOINP },
        p: { x: r.x, y: r.y, z: r.z, yaw: r.yaw, roll: 0, tilt: 0 },
        err: null,
        snap: null,
        outAt: 0,
        hit: 0,
      };
      if (q.bot !== undefined && q.bot !== null && !q.remote)
        c.brain = makeBot(q.bot, 7 + seat * 13 + (o.seed || 0));
      c.actor = new Actor(
        stage.scene,
        {
          rat: q.rat,
          wheel: q.wheel,
          lod: q.me ? 0 : 1,
          shells: q.me ? (stage.hi ? 12 : 7) : stage.hi ? 6 : 4,
        },
        stage.tex,
        stage.renderer,
      );
      c.blob = blobMesh();
      stage.scene.add(c.blob);
      return c;
    });
    this.me = this.racers.find((c) => c.me) || null;
    this.focus = this.me || this.racers[0];
    this.teasing = new Teasing(this.racers, (e, c) => this.teased(e, c));
    const f = this.focus.r;
    this.camera = {
      yaw: f.yaw,
      off: 0,
      pitch: 0,
      y: f.y,
      x: f.x,
      z: f.z,
      quiet: 9,
      intro: 1,
      fov: 0,
      end: 0,
      side: 0,
      fall: 0,
    };
    this.placeCamera(0, 1);
    // everything on the card before the first frame, so the start doesn't stutter
    stage.renderer.compile(stage.scene, stage.cam);
    stage.settle();
  }

  get over() {
    return this._over;
  }
  dispose() {
    keep(this.view);
    for (const c of this.racers) {
      c.actor.dispose();
      c.blob.material.dispose();
      c.blob.removeFromParent();
    }
    this.stage.peep.show = null;
    this.sound.quiet();
  }

  // ---------------------------------------------------------------- a frame
  frame(dt) {
    const real = dt;
    if (this.o.net) {
      // the room's clock leads; small differences are walked off, big ones jumped over
      const want = (this.o.net.now() - this.o.net.startAt) / 1000;
      this.T += dt;
      const d = want - this.T;
      if (Math.abs(d) > 0.3) {
        this.T = want;
        if (this.T - this.t > 0.6) this.t = Math.floor(this.T / STEP) * STEP - STEP * 4;
      } else this.T += clamp(d, -0.12 * dt, 0.12 * dt);
    } else if (!this.paused) {
      if (this.hitStop > 0) {
        this.hitStop -= dt;
        dt *= 0.12;
      }
      this.T += Math.min(dt, 0.1);
    } else dt = 0;
    this.countdown();
    this.steer(real);
    let n = 0;
    while (this.t + STEP <= this.T && n++ < 12) this.step();
    if (this.t + STEP <= this.T) this.t = this.T - STEP; // too far behind: let it go
    // the one you were watching is home or has dropped out: on to the next
    const f = this.focus;
    if (f !== this.me && (f.r.st === 'out' || (f.r.done && !this.drop))) {
      this.stay = (this.stay || 0) + real;
      if (this.stay > (f.r.done ? 3 : 1.1)) {
        this.stay = 0;
        if (this.watch()) this.on('watch', this.focus);
      }
    } else this.stay = 0;
    const a = clamp((this.T - this.t) / STEP, 0, 1);
    this.draw(this.paused && !this.o.net ? 0 : dt, a);
    this.netSend();
  }

  countdown() {
    const s = Math.ceil(-this.T);
    if (this.T < 0) {
      if (s !== this.lastCount && s <= 3) {
        this.lastCount = s;
        this.on('count', s);
        this.sound.play('count');
      }
    } else if (!this.started) {
      this.started = true;
      if (this.T < 3) {
        this.on('count', 0);
        this.sound.play('go');
      }
      this.on('go');
    }
  }

  /** Reads the player's controls into world directions. */
  steer(dt) {
    const c = this.me,
      I = this.input;
    const look = I.takeLook();
    const cam = this.camera;
    if (look.x || look.y) {
      const k = 2.6 / Math.min(this.stage.w, this.stage.h * 1.6);
      cam.off = wrap(cam.off - look.x * k);
      cam.pitch = clamp(cam.pitch + look.y * k * 0.7, -0.45, 0.75);
      cam.quiet = 0;
    } else cam.quiet += dt;
    if (!c) return;
    if (I.blehQ && I.on && !this.paused) this.teasing.start(c);
    I.blehQ = false;
    const inp = c.inp;
    if (!I.on || this.T < 0 || (this.paused && !this.o.net)) {
      inp.x = inp.z = 0;
      inp.hold = false;
      I.jumpQ = I.dashQ = false;
      return;
    }
    const s = I.steer(),
      y = cam.yaw + cam.off;
    const sin = Math.sin(y),
      cos = Math.cos(y);
    inp.x = sin * s.y - cos * s.x;
    inp.z = cos * s.y + sin * s.x;
    inp.hold = I.hold;
    if (I.jumpQ) inp.jump = true;
    if (I.dashQ) inp.dash = true;
    I.jumpQ = I.dashQ = false;
  }

  // ---------------------------------------------------------------- one step of the physics
  step() {
    const t = (this.t += STEP),
      w = this.w;
    const live = t >= 0;
    for (const c of this.racers) {
      const r = c.r;
      const p = c.p;
      p.x = r.x;
      p.y = r.y;
      p.z = r.z;
      p.yaw = r.yaw;
      p.roll = r.roll;
      p.tilt = r.tilt;
      if (c.hit > 0) c.hit -= STEP;
      if (c.remote) {
        this.carry(c, t);
        continue;
      }
      let inp = c.inp;
      if (c.brain)
        inp = !live
          ? NOINP
          : this.drop
            ? botDrop(
                c.brain,
                r,
                w,
                t,
                STEP,
                this.racers.filter((q) => q !== c).map((q) => q.r),
              )
            : botThink(c.brain, r, w, t, STEP);
      if (r.done && !this.drop) inp = this.goHome(c);
      const st = r.st;
      stepRat(r, live ? inp : NOINP, w, t, STEP, c.ev);
      if (c.me) inp.jump = inp.dash = false;
      if (r.st === 'out' && st !== 'out') c.ev.push({ e: 'out' });
    }
    if (live) this.touching();
    for (const c of this.racers)
      if (c.ev.length) {
        const ev = c.ev;
        c.ev = [];
        for (const e of ev) this.happened(c, e, t);
      }
  }

  /** How loud something is that this rat does. */
  loud(c) {
    return c === this.me
      ? 1
      : c === this.focus
        ? 0.8
        : clamp(1 - Math.hypot(c.r.x - this.focus.r.x, c.r.z - this.focus.r.z) / 17, 0, 0.55);
  }
  /** Someone sticks out a tongue, or takes offence (see tease.js). */
  teased(e, c) {
    const vol = this.loud(c),
      T = this.teasing,
      fx = this.stage.fx,
      V = this.tv2 || (this.tv2 = new THREE.Vector3());
    if (e === 'bleh') {
      const to = c.bleh.to,
        f = this.focus;
      this.sound.play('bleh', to && to === f ? Math.max(vol, 0.8) : vol);
      if (c.me) this.input.buzz(14);
      // the close-up shows it when it is yours, or meant for you
      if (c === f || (to === f && !(T.peep && T.peep.c === f))) T.look(c);
      if (this.o.net && !c.remote) this.o.net.send({ t: 'bleh', seat: c.seat, to: to ? to.seat : -1 });
    } else if (e === 'cross') this.sound.play('cross', vol);
    else if (vol > 0.1 && c.actor.root.visible) {
      if (e === 'spit') {
        c.actor.on('k3', 0, 0, 0.04, V);
        const y = c.s.yaw + (c.look.blehYaw || 0);
        fx.spit(
          V.x,
          V.y,
          V.z,
          c.r.vx + Math.sin(y) * 1.3,
          c.r.vy * (c.r.on ? 0 : 1),
          c.r.vz + Math.cos(y) * 1.3,
        );
      } else
        for (const s of [1, -1]) {
          c.actor.on('head', 0.1 * s, 0.24, -0.02, V);
          const y = c.s.yaw + (c.look.madYaw || 0) + (s * Math.PI) / 2;
          fx.steam(V.x, V.y, V.z, c.r.vx + Math.sin(y) * 0.8, c.r.vz + Math.cos(y) * 0.8);
        }
    }
  }
  onBleh(seat, to) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || !c.remote) return;
    c.blehCd = 0;
    this.teasing.start(c, this.racers.find((q) => q.seat === to && q !== c) || null);
  }
  /** The round close-up at the side of the screen. */
  closeUp(dt) {
    const T = this.teasing,
      c = T.face,
      L = T.lens,
      P = this.stage.peep;
    P.show = null;
    if (!c) P.on = null;
    if (!c || L.size < 0.02 || this.aside || this.fade > 0.05 || !c.actor.root.visible) return;
    const { w, h } = this.stage,
      r = clamp(Math.min(w, h) * 0.17, 60, 122);
    const f = c.look;
    P.aim(
      c.actor,
      c.s.yaw + (L.cross ? clamp(f.madYaw || 0, -2.4, 2.4) : f.blehYaw || 0),
      L.cross ? 1 : f.wink || 1,
      dt,
    );
    P.show = {
      x: Math.max(12, w * 0.035) + r * 1.12,
      y: h * (w < h ? 0.4 : h < 480 ? 0.37 : 0.46),
      r,
      size: L.size,
      flip: L.flip,
      turn: Math.sin(this.teasing.peep.t * 9) * 0.05,
      cross: L.cross,
    };
  }

  /** Over the line everyone rolls to a place of their own round the big cheese, so nobody parks inside a friend. */
  goHome(c) {
    const e = this.course.end,
      r = c.r;
    if (!c.home) {
      const [a, f] = HOMES[c.seat % HOMES.length];
      const s = Math.sin(e.yaw),
        k = Math.cos(e.yaw);
      c.home = { x: e.x + s * f - k * a, z: e.z + k * f + s * a };
    }
    const dx = c.home.x - r.x,
      dz = c.home.z - r.z,
      d = Math.hypot(dx, dz),
      g = d < 0.35 ? 0 : clamp(d / 5, 0.14, 0.8) / d;
    HOMEINP.x = dx * g;
    HOMEINP.z = dz * g;
    return HOMEINP;
  }

  touching() {
    const L = this.racers;
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i],
          b = L[j];
        if (a.remote && b.remote) continue;
        if (Math.abs(a.r.x - b.r.x) > 1 || Math.abs(a.r.z - b.r.z) > 1) continue;
        if (this.kind !== 'drop' && (a.r.done || b.r.done)) continue;
        if (!a.remote && !b.remote) {
          bump(a.r, b.r, false, a.ev);
          continue;
        }
        // one of them is someone else's: whoever comes in faster decides, and tells the other
        const mine = a.remote ? b : a,
          far = a.remote ? a : b;
        const dx = far.r.x - mine.r.x,
          dz = far.r.z - mine.r.z,
          d = Math.hypot(dx, dz) || 0.01;
        const va = (mine.r.vx * dx + mine.r.vz * dz) / d,
          vb = -(far.r.vx * dx + far.r.vz * dz) / d;
        if (va < vb) {
          if (
            d < 0.92 &&
            Math.abs(far.r.y - mine.r.y) < 1.7 &&
            far.r.st !== 'spawn' &&
            mine.r.st !== 'spawn'
          ) {
            mine.r.x -= (dx / d) * (0.92 - d) * 0.6;
            mine.r.z -= (dz / d) * (0.92 - d) * 0.6;
          }
          continue;
        }
        const p = bump(mine.r, far.r, true, mine.ev);
        if (p && mine.hit <= 0) {
          mine.hit = 0.2;
          this.o.net.send({ t: 'push', to: far.seat, x: r2(p.x), z: r2(p.z), v: r2(p.v) });
        }
      }
  }

  // ---------------------------------------------------------------- what happened
  happened(c, e, t) {
    const r = c.r,
      S = this.sound,
      fx = this.stage.fx,
      me = c === this.me;
    const vol = this.loud(c);
    const cheese = WHEELS[c.wheel]?.face ?? 0xe39a24;
    const near = vol > 0.02;
    switch (e.e) {
      case 'jump':
        S.play('jump', vol);
        if (near) fx.dust(r.x, r.y, r.z, 5, 0.8);
        if (me) this.input.buzz(8);
        break;
      case 'land':
        S.play('land', vol * clamp(e.v / 11, 0.25, 1));
        c.land = e.v;
        if (near) {
          fx.dust(r.x, r.y, r.z, 4 + e.v * 0.5, clamp(e.v / 9, 0.6, 1.4));
          fx.crumbs(r.x, r.y, r.z, r.vx, r.vz, Math.round(e.v * 0.9), cheese);
        }
        if (me) {
          this.shake = Math.max(this.shake, clamp((e.v - 6) / 40, 0, 0.25));
          this.input.buzz(clamp(e.v * 1.6, 6, 26));
        }
        break;
      case 'knock':
        S.play('knock', vol);
        if (near) {
          fx.hit(r.x, r.y + 1, r.z);
          fx.crumbs(r.x, r.y + 0.6, r.z, r.vx, r.vz, 14, cheese, 4);
        }
        if (me) {
          this.shake = 0.5;
          this.hitStop = this.o.net ? 0 : 0.055;
          this.input.buzz(60);
          this.on('knock', e.by);
        }
        break;
      case 'tip':
        S.play('tip', vol);
        if (near) fx.dust(r.x, r.y, r.z, 10, 1.2);
        if (me) this.input.buzz(40);
        break;
      case 'up':
        S.play('up', vol);
        break;
      case 'snap':
        S.play('snap', Math.max(vol, near ? 0.3 : 0));
        this.view.snap.set(e.h, t);
        break;
      case 'sponge':
        S.play('sponge', vol);
        this.view.squash.set(e.h, t);
        if (me) this.input.buzz(24);
        break;
      case 'boost':
        S.play('boost', vol);
        break;
      case 'dash':
        S.play('dash', vol);
        if (near) fx.dust(r.x - Math.sin(r.yaw) * 0.3, r.y, r.z - Math.cos(r.yaw) * 0.3, 9, 1);
        if (me) this.input.buzz(18);
        break;
      case 'bump':
        S.play('bump', vol * clamp(e.v / 8, 0.3, 1));
        if (near) fx.crumbs(r.x, r.y + 0.6, r.z, r.vx, r.vz, 5, cheese);
        if (me) {
          this.shake = Math.max(this.shake, clamp(e.v / 30, 0, 0.3));
          this.input.buzz(22);
        }
        break;
      case 'rail':
        S.play('rail', vol * clamp(e.v / 9, 0.2, 0.8));
        break;
      case 'crack': {
        const p = this.course.pieces[e.p];
        S.play(e.n === 2 ? 'crumble' : 'crack', vol);
        if (near) fx.cracker(p.x, p.y, p.z, e.n === 2 ? 10 : 4, this.view.crumbs);
        if (this.o.net && !c.remote) this.o.net.send({ t: 'c', p: e.p, n: e.n, at: r3(t) });
        break;
      }
      case 'cp':
        if (me) {
          S.play('cp');
          const p = this.course.cps[e.i];
          fx.confetti(p.x, p.y + 2.6, p.z, 40, 2.4);
          this.on('cp', { i: e.i, t });
        }
        break;
      case 'cheese':
        if (me) {
          S.play('cheese');
          const q = this.course.cheese[e.i];
          this.view.taken.set(e.i, t);
          fx.spark(q.x, q.y, q.z);
          this.on('cheese', r.got.size);
        }
        break;
      case 'fall':
        if (near && !this.view.land) fx.cloud(r.x, r.y - 1.5, r.z);
        c.wet = false;
        S.play('fall', vol);
        if (me) {
          this.input.buzz(30);
          if (this.lives) this.lives--;
          this.on('fall', this.lives);
          if (this.o.lives && !this.lives) this.end({ kind: 'endless', dist: Math.floor(c.r.s) });
        }
        break;
      case 'spawn':
        if (me) {
          S.play('spawn');
          const k = this.camera;
          k.x = r.x;
          k.y = r.y;
          k.z = r.z;
          k.off = k.pitch = 0;
          k.yaw = r.yaw;
        }
        if (near) fx.dust(r.x, r.y, r.z, 8, 1.1, 0xf4ece6);
        break;
      case 'out':
        c.outAt = t;
        if (this.o.net && !c.remote) this.o.net.send({ t: 'out', seat: c.seat, at: r3(t) });
        this.on('out', c);
        this.checkDrop();
        break;
      case 'finish':
        if (me) {
          S.play('win');
          this.input.buzz(50);
        } else S.play('cp', vol);
        if (near) {
          const p = this.course.end;
          fx.confetti(p.x, p.y + 1.4, p.z, me ? 150 : 50, 3.4);
        }
        if (this.o.net && !c.remote) this.o.net.send({ t: 'fin', seat: c.seat, at: r3(r.time) });
        this.on('finish', c);
        break;
    }
  }

  /** Cracker Drop: the last rat still up wins. Online the server decides. */
  checkDrop() {
    if (this.o.net || this._over) return;
    const up = this.racers.filter((c) => c.r.st !== 'out' && c.r.st !== 'fall');
    if (up.length <= 1) {
      if (up[0] === this.me && this.me) {
        this.sound.play('win');
        const r = this.me.r;
        this.stage.fx.confetti(r.x, r.y + 2, r.z, 150, 3);
      }
      this.end({ kind: 'drop' });
    }
  }
  end(d) {
    if (this._over) return;
    this._over = true;
    this.on('over', d);
  }

  /** Everyone from first to last, as things stand. */
  order() {
    const L = this.racers.slice();
    if (this.drop)
      return L.sort(
        (a, b) => (b.r.st === 'out' ? b.outAt : 1e9) - (a.r.st === 'out' ? a.outAt : 1e9) || a.seat - b.seat,
      );
    return L.sort((a, b) => (a.r.done ? a.r.time : 1e9) - (b.r.done ? b.r.time : 1e9) || b.r.s - a.r.s);
  }

  // ---------------------------------------------------------------- online
  pack(c, t) {
    const r = c.r;
    return [
      r3(t),
      r2(r.x),
      r2(r.y),
      r2(r.z),
      r2(r.vx),
      r2(r.vy),
      r2(r.vz),
      r3(r.yaw),
      r2(r.tilt),
      r2(r.turn),
      r2(r.acc),
      STATES.indexOf(r.st),
      r2(r.tT),
      r.side,
      r.dash > 0 ? 1 : 0,
      r.on ? r.on.id : -1,
      r.cp,
      r2(r.s),
      r.inv > 0 ? 1 : 0,
      r.falls,
    ];
  }
  netSend() {
    if (!this.o.net || this.quietNet) return;
    const now = performance.now();
    if (now < this.sendAt) return;
    this.sendAt = now + 75;
    const L = [];
    for (const c of this.racers)
      if (!c.remote && !(c.r.st === 'out' && c.sentOut)) {
        L.push([c.seat, this.pack(c, this.t)]);
        c.sentOut = c.r.st === 'out';
      }
    if (L.length) this.o.net.send({ t: 's', r: L });
  }
  /** Numbers from someone else's device: use them only if they are numbers. */
  onState(seat, a) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || !c.remote || !Array.isArray(a) || a.length < 20 || !a.every(Number.isFinite)) return;
    if (c.snap && a[0] < c.snap[0]) return;
    const r = c.r;
    const was = STATES[clamp(a[11] | 0, 0, 4)];
    const old = r.st;
    c.snap = a;
    const p = this.ahead(c, Math.max(this.t, a[0]));
    const ex = r.x - p.x,
      ey = r.y - p.y,
      ez = r.z - p.z;
    c.err =
      Math.abs(ex) + Math.abs(ey) + Math.abs(ez) > 5 || was === 'spawn' || c.first === undefined
        ? { x: 0, y: 0, z: 0 }
        : { x: ex, y: ey, z: ez };
    c.first = 1;
    r.st = was;
    if (old !== was) {
      if (was === 'tumble') this.happened(c, { e: a[14] ? 'tip' : 'knock' }, this.t);
      if (was === 'fall') this.happened(c, { e: 'fall' }, this.t);
      if (was === 'spawn') this.happened(c, { e: 'spawn' }, this.t);
    }
    if (a[14] && !(r.dash > 0)) this.happened(c, { e: 'dash' }, this.t);
    r.dash = a[14] ? 0.2 : 0;
    r.tT = a[12];
    r.side = a[13];
    r.turn = a[9];
    r.acc = a[10];
    r.cp = a[16] | 0;
    r.s = a[17];
    r.inv = a[18] ? 0.3 : 0;
    r.falls = a[19] | 0;
  }
  /** Where that rat is by now, going on from its last snapshot. */
  ahead(c, t) {
    const a = c.snap,
      w = this.w,
      o = c.o || (c.o = { x: 0, y: 0, z: 0, air: false, slope: 0, vy: 0 });
    const dt = clamp(t - a[0], 0, 0.35);
    const st = STATES[a[11] | 0];
    o.x = a[1] + a[4] * dt;
    o.z = a[3] + a[6] * dt;
    o.y = a[2];
    o.vy = 0;
    o.slope = 0;
    const p = this.course.pieces[a[15]];
    if (p) {
      o.air = false;
      if (p.mv) {
        pose(p, a[0] + dt, A);
        pose(p, a[0], B);
        o.x += A.x - B.x;
        o.y += A.y - B.y;
        o.z += A.z - B.z;
      }
      if (p.spin) {
        const k = p.spin * dt,
          ex = o.x - p.x,
          ez = o.z - p.z;
        o.x = p.x + ex * Math.cos(k) + ez * Math.sin(k);
        o.z = p.z + ez * Math.cos(k) - ex * Math.sin(k);
      }
      const g = ground(w, o.x, o.z, o.y + 0.6, a[0] + dt);
      if (g.p && g.y > o.y - 0.7) {
        o.y = g.y;
        o.slope = g.slope;
      }
    } else if (st === 'roll' || st === 'tumble' || st === 'fall') {
      o.air = true;
      o.vy = a[5] - G * dt;
      o.y += a[5] * dt - 0.5 * G * dt * dt;
      if (st !== 'fall') {
        const g = ground(w, o.x, o.z, a[2] + 0.4, a[0] + dt);
        if (g.p && o.y < g.y) {
          o.y = g.y;
          o.air = false;
        }
      }
    }
    return o;
  }
  carry(c, t) {
    const r = c.r;
    if (!c.snap) return;
    const p = this.ahead(c, t),
      e = c.err,
      k = Math.exp(-9 * STEP);
    e.x *= k;
    e.y *= k;
    e.z *= k;
    if (r.dash > 0) r.dash -= STEP;
    const a = c.snap;
    const wasAir = c.air;
    r.x = p.x + e.x;
    r.y = p.y + e.y;
    r.z = p.z + e.z;
    r.vx = a[4];
    r.vz = a[6];
    r.vy = p.vy;
    r.slope = p.slope;
    r.on = p.air ? null : this.course.pieces[a[15]] || r.on;
    c.air = p.air;
    r.yaw = wrap(r.yaw + wrap(a[7] - r.yaw) * 0.3);
    r.tilt += (a[8] - r.tilt) * 0.25;
    r.roll += (Math.hypot(a[4], a[6]) * STEP) / 0.55;
    if (r.st === 'tumble') r.tT = Math.max(0, r.tT - STEP);
    if (wasAir && !p.air) c.land = 6;
    r.pi = this.course.locate(r.x, r.y, r.z, r.pi).i;
  }
  onPush(seat, m) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || c.remote || ![m.x, m.z].every(Number.isFinite) || c.r.st === 'spawn' || c.r.st === 'out')
      return;
    const l = Math.hypot(m.x, m.z),
      k = l > 14 ? 14 / l : 1;
    shove(c.r, { x: m.x * k, z: m.z * k });
    this.happened(c, { e: 'bump', v: clamp(+m.v || 4, 1, 14) }, this.t);
  }
  onCrack(m, quiet) {
    const p = this.course.pieces[m.p],
      w = this.w;
    if (!p || p.k !== 'cracker' || !Number.isFinite(m.at)) return;
    const fresh = m.n === 2 ? !gone(w, p, m.at) : w.crack[p.id] === Infinity;
    if (m.n === 2) {
      if (fresh) w.broken[p.id] = Math.min(m.at, w.sticky ? w.broken[p.id] : m.at);
    } else w.crack[p.id] = Math.min(w.crack[p.id], m.at);
    if (fresh && !quiet) {
      const d = Math.hypot(p.x - this.focus.r.x, p.z - this.focus.r.z);
      const vol = clamp(1 - d / 16, 0, 0.5);
      this.sound.play(m.n === 2 ? 'crumble' : 'crack', vol);
      if (vol > 0.02) this.stage.fx.cracker(p.x, p.y, p.z, m.n === 2 ? 8 : 3, this.view.crumbs);
    }
  }
  onFinish(seat, at) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || c.r.done || !Number.isFinite(at)) return;
    c.r.done = true;
    c.r.time = at;
    if (c.remote) this.happened(c, { e: 'finish' }, at);
  }
  onOut(seat, at) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || !c.remote || c.outAt) return;
    c.r.st = 'out';
    if (c.snap) c.snap[11] = 4;
    c.outAt = at;
    this.on('out', c);
  }
  /** The host has gone and this device takes over its bots; or a player left and nobody moves their rat. */
  takeOver(seat) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || !c.remote) return;
    c.remote = false;
    c.brain = makeBot(c.bot ?? 1, 7 + seat * 13);
    if (c.r.st === 'fall' || c.r.st === 'spawn') respawn(c.r, this.course);
    c.r.done = !!c.r.done;
  }
  /** Someone else's device moves this rat from now on. */
  release(seat) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || c.remote || c.me) return;
    c.remote = true;
    c.brain = c.snap = null;
    c.first = undefined;
  }
  /** Your own rat back from the bot (or after a reload): q is what the server knows of it. */
  regain(seat, q) {
    const c = this.racers.find((x) => x.seat === seat);
    if (!c || !c.me) return;
    c.remote = false;
    c.brain = c.snap = null;
    if (Array.isArray(q.last)) this.resume(seat, q.last);
    if (q.time) {
      c.r.done = true;
      c.r.time = q.time;
      const e = this.course.end;
      if (e) Object.assign(c.r, { x: e.x, y: e.y + 0.3, z: e.z, cp: this.course.cps.length - 1 });
    }
    if (q.out && this.drop) {
      c.r.st = 'out';
      c.outAt = q.out;
    }
  }
  /** Carry on where that rat was. */
  resume(seat, a) {
    const c = this.racers.find((q) => q.seat === seat);
    if (!c || c.remote || !Array.isArray(a) || a.length < 20 || !a.every(Number.isFinite)) return;
    const r = c.r;
    r.cp = clamp(a[16] | 0, 0, this.course.cps.length - 1);
    r.falls = a[19] | 0;
    if (this.drop) {
      r.x = a[1];
      r.y = a[2] + 0.6;
      r.z = a[3];
      if (a[11] === 4) {
        r.st = 'out';
        c.outAt = a[0];
      }
    } else respawn(r, this.course);
  }

  backToCheckpoint() {
    const c = this.me;
    if (!c || c.r.done || this.T < 0 || this.drop || c.r.st === 'fall' || c.r.st === 'spawn') return;
    if (this.o.lives) return;
    c.r.falls++;
    respawn(c.r, this.course, c.ev);
  }
  /** Look at someone who is still in, after you are out. */
  watch(dir = 1) {
    const L = this.racers.filter((c) => c.r.st !== 'out' && c !== this.me && !c.r.done);
    if (!L.length) return null;
    const i = L.indexOf(this.focus);
    this.focus = L[(i + dir + L.length) % L.length];
    return this.focus;
  }

  // ---------------------------------------------------------------- what you see
  draw(dt, a) {
    const t = this.T;
    this.teasing.update(dt, t > 1);
    const at = (c) => c.s || c.r,
      eye = this.stage.cam.position;
    for (const c of this.racers) {
      const r = c.r,
        p = c.p;
      const far = Math.abs(r.x - p.x) + Math.abs(r.z - p.z) > 3;
      const k = far ? 1 : a;
      const s = c.s || (c.s = {});
      s.x = lerp(p.x, r.x, k);
      s.y = lerp(p.y, r.y, k);
      s.z = lerp(p.z, r.z, k);
      s.yaw = p.yaw + wrap(r.yaw - p.yaw) * k;
      s.roll = lerp(p.roll, r.roll, k);
      s.tilt = lerp(p.tilt, r.tilt, k);
      s.v = r.vx * Math.sin(r.yaw) + r.vz * Math.cos(r.yaw);
      s.turn = r.turn;
      s.acc = r.acc;
      s.air = !r.on && r.st !== 'spawn' && t > 0;
      s.vy = r.vy;
      s.st = r.st;
      s.tT = r.tT;
      s.side = r.side;
      s.slope = r.on ? r.slope * (Math.sin(r.yaw) * r.on.sin + Math.cos(r.yaw) * r.on.cos) : 0;
      if (r.st === 'spawn') s.y += Math.max(0, r.tT - 0.25) * 1.6; // set down gently
      const blink = r.inv > 0 && r.st === 'roll' && !r.done && t > 0 ? Math.floor(t * 11) % 3 : 1;
      c.actor.update(dt, s, {
        land: c.land,
        win: r.done || (this._over && this.drop && r.st !== 'out'),
        noFace: !c.me || t < 0,
        face: this.teasing.pose(c, at, eye, dt, c.look || (c.look = {})),
      });
      c.land = 0;
      if (blink === 0) c.actor.root.visible = false;
      // down into whatever lies under the course here
      if (!s.air) c.wet = false;
      else if (!c.wet && this.view.land && r.st !== 'spawn') {
        const y = this.view.floor(s.x, s.z);
        if (s.y < y + 0.2) {
          c.wet = true;
          const kind = this.view.soft(s.x, s.z),
            vol = this.loud(c);
          if (vol > 0.02) this.stage.fx.splash(kind, s.x, y, s.z, 1);
          this.sound.play(kind === 'water' ? 'splash' : kind === 'lava' ? 'sizzle' : 'poof', vol);
        }
      }
      // the shadow straight below
      const g = r.st === 'out' ? null : ground(this.w, s.x, s.z, s.y + 0.4, t);
      const on = g && g.p && s.y - g.y < 9 && c.actor.root.visible;
      c.blob.visible = !!on;
      if (on) {
        const h = clamp((s.y - g.y) / 6, 0, 1);
        c.blob.position.set(s.x, g.y + 0.015, s.z);
        c.blob.scale.setScalar(0.9 + h * 0.7);
        c.blob.material.opacity = (c === this.focus ? 0.85 : 0.65) * (1 - h * 0.55);
      }
    }
    this.view.update(t, this.w, this.stage.cam, this.stage.h);
    this.hear(t);
    this.stage.fx.update(dt);
    this.placeCamera(dt, 0);
    this.closeUp(dt);
    const f = this.focus.r,
      v = Math.hypot(f.vx, f.vz);
    const rolling = !this.paused && f.on && f.st === 'roll';
    const surf = !f.on
      ? 'wood'
      : f.on.surf !== 'wood'
        ? f.on.surf
        : f.on.k === 'cracker'
          ? 'cracker'
          : STONY[this.view.world]
            ? f.on.k === 'beam'
              ? 'wood'
              : 'stone'
            : 'wood';
    this.sound.roll(this.paused ? 0 : v, rolling, surf);
    // the gaps between the boards tick under the wheel
    if (rolling && surf === 'sand' && v > 1.5 && Math.random() < dt * v * 3)
      this.stage.fx.dust(f.x, f.y, f.z, 1, 0.8, 0xe0ac7a);
    if (rolling && surf === 'ice' && Math.abs(f.turn) > 0.5 && v > 3 && Math.random() < dt * 30)
      this.stage.fx.dust(f.x, f.y, f.z, 1, 0.5, 0xffffff);
    if (rolling && surf !== 'ice' && surf !== 'sand') {
      this.seam += v * dt;
      if (this.seam > 1.45) {
        this.seam %= 1.45;
        this.sound.play('seam', clamp(v / 9, 0, 1));
      }
      if (v > 5 && Math.random() < dt * v * 0.5)
        this.stage.fx.crumbs(
          f.x,
          f.y,
          f.z,
          -f.vx * 0.4,
          -f.vz * 0.4,
          1,
          WHEELS[this.focus.wheel]?.face ?? 0xe39a24,
          1.6,
        );
    }
    this.stage.render(t, this.camPos || (this.camPos = new THREE.Vector3()), this.course.low);
  }

  /** Spouts and gusts close by. */
  hear(t) {
    if (this.paused) return;
    const f = this.focus.r;
    for (const h of this.course.haz) {
      if (h.k !== 'jet' && h.k !== 'gust') continue;
      const d = Math.hypot(h.x - f.x, h.z - f.z);
      const on = (h.k === 'jet' ? jetHeight(h, t) : gustForce(h, t)) > 0.22;
      if (on && !h.was && d < 24)
        this.sound.play(
          h.k === 'gust' ? 'gust' : this.view.world === 'lava' ? 'fire' : 'spout',
          clamp(1.1 - d / 22, 0, 1),
        );
      h.was = on;
    }
  }

  placeCamera(dt, first) {
    const k = this.camera,
      f = this.focus.s || this.focus.r,
      r = this.focus.r,
      cam = this.stage.cam;
    const c = this.course;
    const wide = this.stage.w / this.stage.h;
    // which way the course goes from here
    let goal = k.yaw;
    const done = (r.done || (this._over && this.drop && r.st !== 'out')) && !first;
    if (done) k.yaw = wrap(k.yaw + wrap(r.yaw - k.yaw) * (1 - Math.exp(-dt * 1.8)));
    else if (this.drop) {
      const v = Math.hypot(r.vx, r.vz);
      if (v > 1 && Math.abs(wrap(r.yaw - k.yaw)) < 2.2) goal = r.yaw;
      if (first) goal = k.yaw = this.focus.r.yaw;
      k.yaw = wrap(k.yaw + wrap(goal - k.yaw) * Math.min(1, dt * 0.9 * clamp(v / 6, 0, 1)));
    } else {
      const p = c.point(Math.min(c.len - 0.5, r.s + 5.5), (this.pt = this.pt || {}), r.pi),
        q = c.point(Math.min(c.len - 0.5, r.s + 1.5), (this.pq = this.pq || {}), r.pi);
      goal = Math.atan2(p.dx + q.dx, p.dz + q.dz);
      if (first) k.yaw = goal;
      k.yaw = wrap(k.yaw + wrap(goal - k.yaw) * (1 - Math.exp(-dt * 2.3)));
    }
    // your own look round fades away once you roll on
    if (k.quiet > 1.1 && Math.hypot(r.vx, r.vz) > 1.5 && this.input.mode !== 'free') {
      const e = Math.exp(-dt * 1.7);
      k.off = wrap(k.off) * e;
      k.pitch *= e;
    }
    const falling = r.st === 'fall';
    const e = (s) => (first ? 1 : 1 - Math.exp(-dt * s));
    if (!falling) {
      k.x += (f.x - k.x) * e(14);
      k.z += (f.z - k.z) * e(14);
      // hops don't shake the picture, climbs are followed
      k.y += (f.y - k.y) * e(r.on ? 9 : f.y < k.y ? 7 : 3.2);
    }
    k.fall += ((falling ? 1 : 0) - k.fall) * e(falling ? 4 : 20);
    // the start: from the rat's face round to its back; the finish: round to the front again
    const intro = clamp((-this.T - 0.55) / 2.1, 0, 1);
    const swing = intro * intro * (3 - 2 * intro);
    k.end += ((done ? 1 : 0) - k.end) * e(1.6);
    const yaw = k.yaw + k.off + swing * 2.75 + k.end * (2.72 + Math.sin(this.T * 0.35) * 0.3);
    const close = Math.max(swing, k.end);
    // (in the close views at the start and the finish the rat itself is that near)
    const n = Math.min(1, close * 1.6),
      n0 = k.end > swing ? 1.7 : 0.4;
    near.value.set(lerp(2.5, n0, n), lerp(3.3, n0 + 0.6, n));
    const v = Math.hypot(r.vx, r.vz);
    k.fov += (clamp((v - 7.5) / 7, 0, 1) * 9 - k.fov) * e(5);
    const tall = clamp(1.05 - wide, 0, 0.6);
    let back = (this.drop ? 6.4 : 4.7) + tall * 2.2 - close * 1.6,
      up = (this.drop ? 3.9 : 2.3) + tall * 1.1 - close * 0.75;
    const pitch = k.pitch;
    const h = Math.cos(pitch) * back - Math.sin(pitch) * up * 0.5;
    up = up + Math.sin(pitch) * back;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.5);
    const sh = this.shake * this.shake * 0.9,
      T = performance.now() / 1000;
    cam.position.set(
      k.x - Math.sin(yaw) * h + Math.sin(T * 61) * sh,
      k.y + up + Math.sin(T * 73) * sh,
      k.z - Math.cos(yaw) * h + Math.cos(T * 67) * sh,
    );
    // never under or inside a deck
    const g = ground(this.w, cam.position.x, cam.position.z, k.y + 6, this.T, 0.3);
    if (g.p && cam.position.y < g.y + 0.5 && g.y - k.y < 3) cam.position.y = g.y + 0.5;
    // and never under water or inside a hill
    const fl = this.view.floor(cam.position.x, cam.position.z) + 0.7;
    if (cam.position.y < fl) cam.position.y = fl;
    const ahead = 2.6 * (1 - close);
    const lookY = k.y + 1.35 - tall * 0.2 - close * 0.05;
    const tx = k.x + Math.sin(yaw) * ahead,
      tz = k.z + Math.cos(yaw) * ahead;
    const L = this.lk || (this.lk = new THREE.Vector3());
    // (eyes on the splash, not on what is under it)
    const sink = falling ? Math.max(f.y + 1, this.view.floor(f.x, f.z) + 0.5) : f.y + 1;
    L.set(lerp(tx, f.x, k.fall), lerp(lookY, sink, k.fall), lerp(tz, f.z, k.fall));
    cam.lookAt(L);
    cam.fov = 57 + tall * 22 + k.fov - close * 8;
    // the results lie beside your rat, not over it
    k.side += ((this.aside || done ? 1 : 0) - k.side) * e(2.2);
    if (k.side > 0.004) {
      const W = this.stage.w,
        H = this.stage.h;
      cam.setViewOffset(W, H, wide > 1.2 ? k.side * W * 0.2 : 0, wide > 1.2 ? 0 : k.side * H * 0.24, W, H);
    } else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    (this.camPos || (this.camPos = new THREE.Vector3())).set(
      k.x + Math.sin(yaw) * 5,
      k.y,
      k.z + Math.cos(yaw) * 5,
    );
  }

  /** Where a rat's name goes on the screen, or null. */
  tag(c) {
    const s = c.s;
    if (!s || c.r.st === 'out' || !c.actor.root.visible) return null;
    const v = this.tv || (this.tv = new THREE.Vector3());
    const d = Math.hypot(s.x - this.stage.cam.position.x, s.z - this.stage.cam.position.z);
    if (d > 42 || (d < 3.6 && !c.me)) return null;
    v.set(s.x, s.y + TOP + 0.36, s.z).project(this.stage.cam);
    if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
    return { x: (v.x * 0.5 + 0.5) * this.stage.w, y: (0.5 - v.y * 0.5) * this.stage.h, d };
  }
  /** How dark the screen is (0..1): it closes as you fall and opens at the checkpoint. */
  get fade() {
    const r = this.me?.r;
    if (!r || this.aside) return 0;
    if (r.st === 'fall') return clamp((FALL_T - r.tT - 0.38) / 0.3, 0, 1);
    if (r.st === 'spawn') return clamp((r.tT - SPAWN_T + 0.32) / 0.3, 0, 1);
    return 0;
  }
}
/** Is this cracker already going or gone? (In races a new one grows.) */
const gone = (w, p, at) => w.broken[p.id] !== Infinity && (w.sticky || at - w.broken[p.id] < REGROW);
