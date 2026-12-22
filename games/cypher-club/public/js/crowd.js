// The regulars: who is in tonight, where they are and what they do, worked out from the count (see logic.js), so that
// everybody in a room sees the same people. Only small things (a cheer for you) are this screen's own.
import { Person, drink, turnTo } from './people.js';
import { stranger, STAFF } from './wardrobe.js';

import { homes, groove, starOf, hash, clamp } from './logic.js';
import { LOW } from './kit.js';
import { STAGE, BARX, SPOTS } from './club.js';

const PI = Math.PI;
const near = (a) => turnTo(0, a, 1); // an angle, the short way round
export const DANCERS = LOW ? 9 : 14;
const FIRST = ['Meera', 'Zoya', 'Kavi', 'Nila', 'Tara', 'Dev', 'Isha', 'Remy', 'Aria', 'Bo', 'Lena', 'Omar', 'Priya', 'Jay']; // prettier-ignore

export class Crowd {
  constructor(scene) {
    this.scene = scene;
    this.homes = homes(DANCERS);
    this.dancers = [];
    this.still = [];
    this.count = 0;
    this.cheerUntil = -1;
    this.star = null;
    this.free = SPOTS.map(() => true);
    this.order = null;
  }
  /** Brings them in a few at a time, so nothing stalls. step(k) is told how far it is, 0..1. */
  async fill(step = () => {}) {
    const jobs = [];
    this.homes.forEach((h, i) =>
      jobs.push(() => {
        const p = new Person(stranger(i), { seed: i * 0.173 });
        Object.assign(p, { x: h.x, z: h.z, i, home: h, name: FIRST[i % FIRST.length], bot: true });
        p.ry = Math.atan2(-h.x, -h.z) + (hash(i * 3) - 0.5) * 0.5;
        this.dancers.push(p);
        return p;
      }),
    );
    const put = (look, x, z, ry, idle, o = {}) =>
      jobs.push(() => {
        const p = new Person(look, { seed: this.still.length * 0.29 + 0.11, y: o.y || 0 });
        Object.assign(p, { x, z, ry, idle, spot: ry, ...o });
        if (o.glass !== undefined) p.hold(drink(o.glass));
        this.still.push(p);
        return p;
      });
    put(STAFF.dj, 0, -7.66, 0, 'dj', { y: STAGE.y, dj: true });
    put(STAFF.bar, BARX + 1.32, 0.3, -PI / 2, 'bartend', { bar: true });
    // on stools and sofas, women and men about evenly; look numbers after the dancers'
    const sit = (k, n, glass, turn = 0) => {
      const s = SPOTS[k];
      if (!s) return;
      this.free[k] = false;
      put(
        stranger(n),
        s.x,
        s.z,
        s.ry + turn,
        s.kind === 'stool' ? 'stool' : glass === undefined ? 'sit' : 'sitdrink',
        { glass, turn },
      );
    };
    const stools = SPOTS.map((s, i) => (s.kind === 'stool' ? i : -1)).filter((i) => i >= 0);
    const sofas = SPOTS.map((s, i) => (s.kind === 'sofa' ? i : -1)).filter((i) => i >= 0);
    sit(stools[1], 20, 0, 0.5);
    sit(stools[2], 21, 3, -0.5);
    if (!LOW) sit(stools[5], 22, 2, 0.15);
    sit(sofas[0], 23, undefined, -0.3);
    sit(sofas[1], 24, 1, 0.3);
    if (!LOW) {
      sit(sofas[7], 25, 4, -0.25);
      sit(sofas[8], 26, undefined, 0.25);
      put(stranger(27), -2.02, 7.74, PI, 'lean');
      put(stranger(28), 5.75, 5.7, 0.9, 'hold', { glass: 2 });
      put(stranger(29), 6.45, 6.25, -2.2, 'hold', { glass: 5 });
    }
    for (let k = 0; k < jobs.length; k++) {
      const p = jobs[k]();
      this.scene.add(p.root);
      step((k + 1) / jobs.length);
      if (k % 2) await new Promise((ok) => setTimeout(ok));
    }
  }
  /** Everybody but the hidden, for collisions and name tags. */
  get bodies() {
    return this.dancers.filter((p) => p.root.visible);
  }
  /** Hands go up for a while. */
  cheer(count, long = 6) {
    this.cheerUntil = Math.max(this.cheerUntil, count + long);
  }
  /** Someone wants a drink at z: the bartender walks over. */
  serve(z, now) {
    this.order = { z: clamp(z, -4, 3.4), until: now + 9 };
  }
  /** o: {count, sec, epoch, cam, players: how many real people dance here, taken: someone has the circle, clear: at once, rival} */
  update(dt, o) {
    const { count, sec, epoch, cam } = o;
    const n = Math.max(LOW ? 3 : 5, this.dancers.length - o.players);
    const st = starOf(count, n);
    this.star = null;
    const far = (p) => Math.hypot(p.x - cam.x, 1.2 - cam.y, p.z - cam.z);
    for (const p of this.dancers) {
      const show = p.i < n || p === o.rival;
      p.root.visible = show;
      if (!show) continue;
      if (p === o.rival) {
        p.update(dt, count, sec, far(p));
        continue;
      }
      if (p.react && count < p.react.until) {
        // busy with somebody: a smile back, or a dance for two
        const { to, spot } = p.react;
        const [dx, dz] = spot ? [spot.x - p.x, spot.z - p.z] : [0, 0];
        const L = Math.hypot(dx, dz);
        if (L > 0.06 && !p.busy(count)) {
          p.v = Math.min(2.6, 0.7 + L * 2.2);
          p.act = null;
          if (p.parts) p.parts.i = -1; // (joins in with whatever part it is when it gets there)
          p.x += (dx / L) * Math.min(L, p.v * dt);
          p.z += (dz / L) * Math.min(L, p.v * dt);
          p.ry = turnTo(p.ry, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
        } else {
          p.v = 0;
          p.ry = turnTo(p.ry, Math.atan2(to.x - p.x, to.z - p.z), 1 - Math.exp(-dt * 6));
        }
        p.update(dt, count, sec, far(p));
        continue;
      }
      p.react = null;
      // home, or in the circle when it is their turn and nobody real wants it
      let [tx, tz, face] = [p.home.x, p.home.z, null];
      let act = null;
      if (st && st.i === p.i && (!o.taken || (p.inside && !o.clear))) {
        const t = count - st.from;
        if (t < st.out + 0.6 && t >= 0) {
          p.inside = true;
          [tx, tz] = [0.15 * Math.sin(p.i), 0.1];
          face = 0.2 * Math.sin(p.i * 2);
          if (t >= 3.2) {
            const q = [...st.tricks].reverse().find((s) => t >= s.at - 0.8);
            if (q) act = { id: q.id, start: st.from + q.at, mirror: 0 };
            this.star = p;
          }
        } else p.inside = false;
      } else p.inside = false;
      const [dx, dz] = [tx - p.x, tz - p.z];
      const L = Math.hypot(dx, dz);
      const walking = L > (p.v > 0.12 ? 0.05 : 0.3) && !p.busy(count);
      if (walking) {
        const v = Math.min(1.9, 0.5 + L * 1.6);
        p.v += (v - p.v) * (1 - Math.exp(-dt * 8));
        const s = Math.min(L, p.v * dt);
        p.x += (dx / L) * s;
        p.z += (dz / L) * s;
        p.ry = turnTo(p.ry, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
        p.wx = 0;
        p.wz = 1;
      } else {
        p.v = 0;
        if (!act) {
          // towards whoever has the circle, else each their own way, turning now and then
          const w = o.focus || this.starWas;
          const own =
            Math.atan2(-p.x, -p.z) + Math.sin(count * 0.05 + p.i * 2.3) * 1.1 + (p.i % 4 === 0 ? 2.4 : 0);
          face = w ? Math.atan2(w.x - p.x, w.z - p.z) + (hash(p.i * 7) - 0.5) * 0.3 : own;
          const g = groove(p.i, count, epoch);
          const wild = count < this.cheerUntil && hash(p.i * 13 + Math.floor(this.cheerUntil)) < 0.75;
          act = wild
            ? { id: p.i % 3 ? 'handsup' : 'clap', start: Math.floor(this.cheerUntil) - 12, mirror: 0 }
            : g;
        }
        p.ry = turnTo(p.ry, face, 1 - Math.exp(-dt * (p.inside ? 6 : 1.8)));
      }
      const was = p.act;
      if (!was || was.id !== act?.id || was.start !== act?.start) p.act = act;
      p.update(dt, count, sec, far(p));
    }
    this.starWas = this.star;
    for (const p of this.still) {
      if (p.bar) this.tend(p, dt, count, o.now);
      else if (p.look && count < p.look.until)
        p.nod = turnTo(p.nod || 0, clamp(near(Math.atan2(p.look.to.x - p.x, p.look.to.z - p.z) - p.ry), -0.9, 0.9), 1 - Math.exp(-dt * 5)); // prettier-ignore
      else if (p.nod) p.nod = Math.abs(p.nod) < 0.01 ? 0 : p.nod * Math.exp(-dt * 3);
      else if (p.idle === 'hold') p.ry = p.spot + 0.25 * Math.sin(count * 0.06 + p.seed * 9);
      p.update(dt, count, sec, far(p));
    }
  }
  /** The bartender goes up and down behind the counter, or to whoever has ordered. */
  tend(p, dt, count, now) {
    if (this.order && now > this.order.until) this.order = null;
    const places = [0.3, -2.4, 2.1, -1.0, 3.0];
    const k = Math.floor(count / 48);
    const z = this.order ? this.order.z : places[Math.floor(hash(k * 41) * places.length)];
    const d = z - p.z;
    if (Math.abs(d) > (p.v > 0.12 ? 0.04 : 0.25)) {
      p.v += (Math.min(1.7, 0.4 + Math.abs(d)) - p.v) * (1 - Math.exp(-dt * 7));
      p.z += Math.sign(d) * Math.min(Math.abs(d), p.v * dt);
      p.ry = turnTo(p.ry, d > 0 ? 0 : PI, 1 - Math.exp(-dt * 8));
    } else {
      p.v = 0;
      p.ry = turnTo(p.ry, -PI / 2, 1 - Math.exp(-dt * 7));
    }
  }
  show(on) {
    for (const p of [...this.dancers, ...this.still]) p.root.visible = on;
  }
}
