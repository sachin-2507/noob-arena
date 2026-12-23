// What is written over the picture: places, times, the map, the dash, the lights and short messages.
import { clamp } from './track.js';
import { clock, signed } from './store.js';

const $ = (id) => document.getElementById(id);
const put = (el, v) => {
  if (el.dataset.v !== v) {
    el.dataset.v = v;
    el.textContent = v;
  }
};
const TYRES = ['tFL', 'tFR', 'tRL', 'tRR'];

export class Hud {
  constructor(T) {
    this.T = T;
    this.rows = new Map();
    this.el = {};
    for (const id of [
      'hud', 'tower', 'lapN', 'posN', 'posOf', 'posBox', 'time', 'delta', 'last', 'best', 'map', 'gear', 'speed', 'revs', 'pThr', 'pBrk', 'lights', 'note', 'noteSub', 'flag', 'split', 'aid', 'draft', ...TYRES,
    ]) this.el[id] = $(id); // prettier-ignore
    for (let i = 0; i < 16; i++) this.el.revs.append(document.createElement('i'));
    this.leds = [...this.el.revs.children];
    this.bulbs = [...this.el.lights.children];
    this.sectors = [...document.querySelectorAll('#sectors i')];
    this.noteT = 0;
    this.slow = 0;
    this.base = null;
  }
  /** cars: [{ fi, name, color, player }] */
  start({ cars, race, laps }) {
    this.el.tower.textContent = '';
    this.rows.clear();
    this.race = race;
    this.laps = laps;
    this.el.hud.classList.toggle('solo', !race);
    if (race)
      for (const c of cars) {
        const li = document.createElement('li');
        const n = document.createElement('b');
        const s = document.createElement('s');
        s.style.background = c.color;
        const name = document.createElement('span');
        name.textContent = c.name;
        const gap = document.createElement('em');
        li.append(n, s, name, gap);
        li.classList.toggle('me', !!c.player);
        this.el.tower.append(li);
        this.rows.set(c.fi, { li, n, gap });
      }
    put(this.el.posOf, `/${cars.length}`);
    for (const s of this.sectors) s.className = '';
    this.el.split.className = '';
    this.el.split.textContent = '';
    this.el.flag.hidden = true;
    this.lit(0);
    this.say('');
    this.el.lights.classList.remove('on');
    this.slow = 0;
  }
  show(on) {
    this.el.hud.hidden = !on;
  }
  lit(n, on = n > 0) {
    this.el.lights.classList.toggle('on', on);
    this.bulbs.forEach((b, i) => b.classList.toggle('red', i < n));
  }
  say(text, sub = '', sec = 2.2, kind = '') {
    put(this.el.note, text);
    put(this.el.noteSub, sub);
    this.el.note.parentElement.className = text ? `on ${kind}` : '';
    this.noteT = sec;
  }
  warn(text) {
    const f = this.el.flag;
    f.hidden = !text;
    if (text) put(f, text);
  }
  /** One of the three parts of the lap is done. */
  sector(n, diff, best) {
    this.sectors[n - 1].className = best ? 'good' : 'slow';
    if (diff !== null) this.tell(diff);
  }
  tell(diff) {
    const s = this.el.split;
    s.textContent = signed(diff, 3);
    s.className = `on ${diff < 0 ? 'good' : 'slow'}`;
    this.splitT = 3;
  }
  newLap() {
    this.clear = 2.5;
  }
  /**
   * v: { t, lap, place, order: [{ fi, gap, done }], dots: [{ x, z, color, me }], last, best, delta, kmh, gear, rpm, thr, brk, temps, tc, abs, draft }
   */
  frame(v, dt) {
    const { el } = this;
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.say('');
    if (this.splitT > 0 && (this.splitT -= dt) <= 0) el.split.className = '';
    if (this.clear > 0 && (this.clear -= dt) <= 0) for (const s of this.sectors) s.className = '';
    put(el.time, clock(v.t, 2));
    put(el.speed, String(Math.round(v.kmh)));
    put(el.gear, v.gear);
    const k = clamp((v.rpm - 3400) / (7950 - 3400), 0, 1) * 16;
    const flash = v.rpm > 7800 && v.top !== true;
    this.leds.forEach((l, i) => {
      const c = i < k ? (flash ? 'f' : i > 12 ? 'c' : i > 7 ? 'b' : 'a') : '';
      if (l.className !== c) l.className = c;
    });
    el.pThr.style.transform = `scaleY(${v.thr.toFixed(2)})`;
    el.pBrk.style.transform = `scaleY(${v.brk.toFixed(2)})`;
    if (v.delta === null) put(el.delta, '');
    else {
      put(el.delta, signed(v.delta));
      el.delta.className = v.delta < 0 ? 'good' : 'slow';
    }
    this.slow -= dt;
    if (this.slow > 0) return;
    this.slow = 0.12;
    put(el.last, clock(v.last || NaN));
    put(el.best, clock(v.best));
    put(el.lapN, this.race ? `Lap ${Math.min(v.lap + 1, this.laps)}/${this.laps}` : v.out ? 'Out lap' : `Lap ${v.lap}`);
    put(el.posN, String(v.place));
    const step = 1 / Math.max(1, v.order.length);
    v.order.forEach((o, i) => {
      const r = this.rows.get(o.fi);
      if (!r) return;
      r.li.style.transform = `translateY(${i * 100}%)`;
      put(r.n, String(i + 1));
      put(r.gap, i ? (o.gap ? `+${o.gap.toFixed(1)}` : '') : '');
    });
    void step;
    TYRES.forEach((id, i) => {
      const t = v.temps[i];
      // blue when cold, green when they grip, red when they are done
      const h = t < 80 ? 205 - clamp((t - 60) / 20, 0, 1) * 70 : 135 - clamp((t - 98) / 26, 0, 1) * 135;
      el[id].style.background = `hsl(${h | 0} 62% 46%)`;
    });
    el.aid.className = v.tc ? 'on' : '';
    el.draft.className = v.draft > 0.25 ? 'on' : '';
    this.map(v.dots);
  }
  map(dots) {
    const c = this.el.map;
    const w = c.clientWidth;
    if (!w) return;
    const px = Math.round(w * Math.min(2, devicePixelRatio || 1));
    const { T } = this;
    if (!this.base || this.base.width !== px) {
      let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
      for (let i = 0; i < T.N; i++) {
        x0 = Math.min(x0, T.PX[i]);
        x1 = Math.max(x1, T.PX[i]);
        z0 = Math.min(z0, T.PZ[i]);
        z1 = Math.max(z1, T.PZ[i]);
      }
      const k = (px * 0.88) / Math.max(x1 - x0, z1 - z0);
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      // seen from above: x to the left is left when z is up
      this.at = (x, z) => [px / 2 - (x - mx) * k, px / 2 - (z - mz) * k];
      this.base = document.createElement('canvas');
      this.base.width = this.base.height = c.width = c.height = px;
      const g = this.base.getContext('2d');
      g.lineJoin = 'round';
      for (const [lw, col] of [
        [px * 0.05, 'rgba(8,9,11,.55)'],
        [px * 0.026, '#f3f1ea'],
      ]) {
        g.beginPath();
        for (let i = 0; i <= T.N; i += 4) g.lineTo(...this.at(T.PX[i % T.N], T.PZ[i % T.N]));
        g.closePath();
        g.lineWidth = lw;
        g.strokeStyle = col;
        g.stroke();
      }
      const [a, b] = [this.at(T.PX[0] + T.LX[0] * 24, T.PZ[0] + T.LZ[0] * 24), this.at(T.PX[0] - T.LX[0] * 24, T.PZ[0] - T.LZ[0] * 24)];
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.lineWidth = px * 0.014;
      g.strokeStyle = '#e5231b';
      g.stroke();
    }
    const g = c.getContext('2d');
    g.clearRect(0, 0, px, px);
    g.drawImage(this.base, 0, 0);
    for (const d of dots) {
      g.beginPath();
      g.arc(...this.at(d.x, d.z), px * (d.me ? 0.032 : 0.021), 0, 7);
      g.fillStyle = d.color;
      g.fill();
      g.lineWidth = px * (d.me ? 0.013 : 0.008);
      g.strokeStyle = d.me ? '#fff' : '#0b0c0e';
      g.stroke();
    }
  }
}
