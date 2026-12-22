// One body in the round: a player, a bot, a clone ("id~0") or a body left behind ("id#").
import { POSES, angleDiff, clamp } from './logic.js';
import { Avatar } from './avatar.js';
import { CEILING, FLOOR, WALL, Walker } from './walker.js';
import { NameTag } from './fx.js';

export const ownerOf = (id) => id.split(/[~#]/)[0];
const r3 = (v) => Math.round(v * 1000) / 1000;

export class Actor {
  constructor(id, { name = '', type = 'standard', size = 1, bot = false, kind = 'player' } = {}) {
    this.id = id;
    this.owner = ownerOf(id);
    this.name = name;
    this.bot = bot;
    this.kind = kind;
    this.avatar = new Avatar({ type, size });
    this.walker = new Walker();
    this.place = 'start';
    this.hidden = false;
    this.gun = false;
    this.aim = 0;
    this.run = false;
    this.alarm = false; // too deep in a wall: the body flashes
    this.speed = 0;
    this.net = null; // where the owner last said it is
    this.shotAt = -9;
    this.tag = new NameTag();
    this.avatar.root.add(this.tag.sprite);
  }

  get pos() {
    return this.walker.p;
  }
  get body() {
    const a = this.avatar;
    const pose = a.pose;
    const tall = pose ? clamp(a.hipHeight() + a.reach([0, 1, 0]), 0.3, 2.6) : a.tall;
    return { r: Math.min(a.radius, 0.24), tall, reach: (d) => a.reach(d) };
  }
  get moving() {
    return this.speed > 0.25;
  }
  /** Where the eyes are when this body looks around. */
  eye() {
    const [x, y, z] = this.pos;
    return [x, y + this.avatar.tall * (this.walker.crouch ? 0.62 : 0.9), z];
  }

  setPose(i) {
    this.avatar.pose = clamp(i | 0, 0, POSES.length - 1);
    if (!this.avatar.pose) this.avatar.pitch = 0;
  }

  put(p, yaw = this.avatar.yaw) {
    this.walker.place(p);
    this.avatar.yaw = yaw;
    this.avatar.pitch = 0;
    this.avatar.ceiling = false;
    this.net = null;
    this.speed = 0;
    this.avatar.pos = [...p];
    this.avatar.snap();
  }

  /** Small enough to send often. */
  pack() {
    const a = this.avatar;
    const w = this.walker;
    const flags = (w.crouch ? 1 : 0) | (this.run ? 2 : 0) | (w.air ? 4 : 0) | (this.alarm ? 8 : 0);
    const at = this.place === 'start' ? 0 : 1;
    return [...w.p.map(r3), r3(a.yaw), r3(a.pitch), w.on, a.pose, flags, r3(this.aim), at, ...w.n.map(r3)];
  }
  unpack(v) {
    if (!Array.isArray(v) || v.length !== 13 || !v.every(Number.isFinite)) return;
    if ((v[9] ? 'map' : 'start') !== this.place) return; // sent just before everyone moved to another place
    const first = !this.net;
    this.net = { p: v.slice(0, 3), yaw: v[3], pitch: v[4], aim: v[8], t: 0 };
    this.walker.on = [FLOOR, WALL, CEILING][v[5]] ?? FLOOR;
    this.walker.crouch = !!(v[7] & 1);
    this.run = !!(v[7] & 2);
    this.walker.air = !!(v[7] & 4);
    this.alarm = !!(v[7] & 8);
    this.walker.n = v.slice(10, 13);
    if (this.avatar.pose !== v[6]) this.setPose(v[6]);
    this.avatar.ceiling = this.walker.on === CEILING;
    if (first || Math.hypot(...v.slice(0, 3).map((x, i) => x - this.pos[i])) > 4) {
      this.walker.p = this.net.p.slice();
      this.avatar.yaw = this.net.yaw;
      this.avatar.snap();
    }
  }

  /** Slides a body that someone else moves to where it was last seen. */
  follow(dt) {
    const g = this.net;
    if (!g) {
      this.speed = 0;
      return;
    }
    const k = 1 - Math.exp(-dt * 13);
    const p = this.walker.p;
    const old = [...p];
    for (let i = 0; i < 3; i++) p[i] += (g.p[i] - p[i]) * k;
    this.avatar.yaw += angleDiff(this.avatar.yaw, g.yaw) * k;
    this.avatar.pitch += angleDiff(this.avatar.pitch, g.pitch) * k;
    this.aim += (g.aim - this.aim) * k;
    const v = dt > 0 ? Math.hypot(p[0] - old[0], p[1] - old[1], p[2] - old[2]) / dt : 0;
    this.speed += (v - this.speed) * Math.min(1, dt * 12);
    if (v < 0.03) this.speed = 0;
  }

  draw(dt) {
    const a = this.avatar;
    a.pos = this.walker.p;
    a.ceiling = this.walker.on === CEILING;
    const flat = Math.hypot(this.walker.v[0], this.walker.v[2]);
    a.update(dt, {
      speed: this.net || this.walker.on ? this.speed : Math.min(this.speed, flat + 0.2),
      crouch: this.walker.crouch,
      gun: this.gun,
      aim: this.aim,
      still: this.kind !== 'player',
    });
    this.tag.sprite.position.y = a.ceiling ? 0.25 : Math.max(a.k * 0.5, this.body.tall) + 0.2;
  }

  arm(on) {
    this.gun = on;
    this.avatar.setGun(on);
  }

  dispose() {
    this.avatar.dispose();
    this.tag.dispose();
  }
}
