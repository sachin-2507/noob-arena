// The jobs, done by hand on a panel: a small drawing with things on it to press, hold, turn and rub. Every one works
// with a mouse, a finger, the arrow keys with Space, or a controller.
import { fx } from './sound.js';

const W = 720;
const H = 440;
const TAU = Math.PI * 2;
const INK = '#10181d';
const CREAM = '#f3ead2';
const BRASS = '#c9a45a';
const RED = '#d8412f';
const GREEN = '#4cae7a';
const rnd = (a, b) => a + Math.random() * (b - a);
const int = (a, b) => Math.floor(rnd(a, b + 1));
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------- drawing ---------------- */
const box = (g, x, y, w, h, r, c, line, lw = 2) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (c) {
    g.fillStyle = c;
    g.fill();
  }
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = lw;
    g.stroke();
  }
};
const disc = (g, x, y, r, c, line, lw = 2) => {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  if (c) {
    g.fillStyle = c;
    g.fill();
  }
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = lw;
    g.stroke();
  }
};
const text = (g, s, x, y, size = 22, c = CREAM, align = 'center', weight = 600) => {
  g.font = `${weight} ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = c;
  g.fillText(s, x, y);
};
const shade = (g, x, y, w, h, a, b) => {
  const s = g.createLinearGradient(x, y, x, y + h);
  s.addColorStop(0, a);
  s.addColorStop(1, b);
  return s;
};
const ball = (g, x, y, r, a, b) => {
  const s = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  s.addColorStop(0, a);
  s.addColorStop(1, b);
  return s;
};
const steel = (g, c1 = '#5d6b6f', c2 = '#3c484c') => {
  g.fillStyle = shade(g, 0, 0, W, H, c1, c2);
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.05;
  g.fillStyle = '#fff';
  for (let y = 0; y < H; y += 3) if ((y * 7919) % 5 < 2) g.fillRect(0, y, W, 1);
  g.globalAlpha = 1;
  for (const [x, y] of [[20, 20], [W - 20, 20], [20, H - 20], [W - 20, H - 20]]) disc(g, x, y, 8, ball(g, x, y, 8, '#cfd6d6', '#59666a'), 'rgba(0,0,0,.5)', 1.5); // prettier-ignore
};
const wood = (g, c1 = '#7a4a2a', c2 = '#4f2d17') => {
  g.fillStyle = shade(g, 0, 0, W, H, c1, c2);
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(0,0,0,.14)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    for (let x = 0; x <= W; x += 30) g.lineTo(x, i * 17 + Math.sin(x * 0.011 + i * 1.7) * 5);
    g.stroke();
  }
};
const lampAt = (g, x, y, r, on, c = GREEN) => {
  if (on) {
    g.save();
    g.shadowColor = c;
    g.shadowBlur = 22;
    disc(g, x, y, r, c);
    g.restore();
  }
  disc(g, x, y, r, on ? ball(g, x, y, r, '#fff', c) : ball(g, x, y, r, '#5b5148', '#201c19'), '#15110e', 2.5);
};
const gauge = (g, x, y, r, v, lo, hi, label) => {
  disc(g, x, y, r + 9, ball(g, x, y, r + 9, '#f0d28a', '#7a5a24'), '#1b140a', 2);
  disc(g, x, y, r, '#f4eedd');
  const a = (t) => Math.PI * 0.8 + t * Math.PI * 1.4;
  g.lineWidth = r * 0.16;
  g.strokeStyle = GREEN;
  g.beginPath();
  g.arc(x, y, r * 0.78, a(lo), a(hi));
  g.stroke();
  for (let i = 0; i <= 10; i++) {
    g.strokeStyle = '#26221b';
    g.lineWidth = i % 5 ? 1.5 : 3;
    g.beginPath();
    g.moveTo(x + Math.cos(a(i / 10)) * r * 0.92, y + Math.sin(a(i / 10)) * r * 0.92);
    g.lineTo(x + Math.cos(a(i / 10)) * r * 0.76, y + Math.sin(a(i / 10)) * r * 0.76);
    g.stroke();
  }
  if (label) text(g, label, x, y + r * 0.5, r * 0.2, '#5a5346');
  g.strokeStyle = '#a3221a';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x - Math.cos(a(v)) * r * 0.18, y - Math.sin(a(v)) * r * 0.18);
  g.lineTo(x + Math.cos(a(v)) * r * 0.8, y + Math.sin(a(v)) * r * 0.8);
  g.stroke();
  disc(g, x, y, r * 0.09, '#2a2620');
};
const wheel = (g, x, y, r, a, c = '#b3261b') => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.lineWidth = r * 0.2;
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.arc(3, 6, r, 0, TAU);
  g.stroke();
  g.strokeStyle = c;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();
  g.lineWidth = r * 0.15;
  for (let i = 0; i < 3; i++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.moveTo(-r, 0);
    g.lineTo(r, 0);
    g.stroke();
  }
  disc(g, 0, 0, r * 0.24, ball(g, 0, 0, r * 0.24, '#e8e4d8', '#6a6c68'));
  g.restore();
};
const plateBtn = (g, p, hot, down, c = '#24333a') => {
  const d = down ? 3 : 0;
  box(g, p.x, p.y + 5, p.w, p.h, 12, 'rgba(0,0,0,.4)');
  box(
    g,
    p.x,
    p.y + d,
    p.w,
    p.h,
    12,
    shade(g, p.x, p.y, p.w, p.h, c, '#131c21'),
    hot ? '#fff' : BRASS,
    hot ? 4 : 2,
  );
  if (p.label) text(g, p.label, p.x + p.w / 2, p.y + p.h / 2 + d, p.size || 24, CREAM);
};

/* ---------------- the panel ---------------- */
export class Panel {
  /** el: the canvas; done(): the job is finished; mem: what this player has noted down (the safe's number). */
  constructor(el) {
    this.el = el;
    this.g = el.getContext('2d');
    this.job = null;
    this.at = -1;
    const pos = (e) => {
      const r = el.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    };
    el.addEventListener('pointerdown', (e) => {
      if (!this.job || this.over) return;
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      const [x, y] = pos(e);
      this.rubbing = true;
      this.last = [x, y];
      this.job.rub?.(x, y, x, y);
      const p = this.hit(x, y, e.pointerType === 'mouse' ? 4 : 16);
      this.at = -1;
      if (p) this.press(p, x, y);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.job) return;
      const [x, y] = pos(e);
      el.style.cursor = this.hit(x, y, 4) ? 'pointer' : 'default';
      if (!this.rubbing) return;
      this.job.rub?.(x, y, ...this.last);
      this.down?.drag?.(x, y);
      this.last = [x, y];
    });
    const up = () => {
      this.rubbing = false;
      this.release();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  hit(x, y, more) {
    let [best, bd] = [null, 1e9];
    for (const p of this.job.parts) {
      if (p.off?.()) continue;
      const [cx, cy] = [p.x + p.w / 2, p.y + p.h / 2];
      const [dx, dy] = [Math.max(0, Math.abs(x - cx) - p.w / 2), Math.max(0, Math.abs(y - cy) - p.h / 2)];
      const d = Math.hypot(dx, dy);
      const c = Math.hypot(x - cx, y - cy);
      if (d <= more && d * 100 + c < bd) [best, bd] = [p, d * 100 + c];
    }
    return best;
  }
  press(p, x, y) {
    this.down = p;
    p.press?.(x ?? p.x + p.w / 2, y ?? p.y + p.h / 2);
  }
  release() {
    const p = this.down;
    this.down = null;
    if (p && this.job) p.release?.();
  }
  /** Arrow keys and the cross of a controller: to the next thing that way. */
  nav([dx, dy]) {
    if (!this.job || this.over) return;
    const list = this.job.parts.filter((p) => !p.off?.());
    const cur = this.job.parts[this.at];
    if (cur?.turn && dx) return cur.turn(dx);
    if (!list.length) return;
    if (!cur || cur.off?.()) {
      this.at = this.job.parts.indexOf(list[0]);
      return;
    }
    const [cx, cy] = [cur.x + cur.w / 2, cur.y + cur.h / 2];
    let [best, bd] = [null, 1e9];
    for (const p of list) {
      if (p === cur) continue;
      const [x, y] = [p.x + p.w / 2 - cx, p.y + p.h / 2 - cy];
      const along = x * dx + y * dy;
      const side = Math.abs(x * dy) + Math.abs(y * dx);
      if (along < 6) continue;
      const d = along + side * 2.4;
      if (d < bd) [best, bd] = [p, d];
    }
    if (best) this.at = this.job.parts.indexOf(best);
    fx('tick', null, { gain: 0.1 });
  }
  hold(on) {
    if (!this.job || this.over) return;
    if (on) {
      if (on === 2) return;
      let p = this.job.parts[this.at];
      if (!p || p.off?.()) {
        this.nav([0, 1]);
        p = this.job.parts[this.at];
      }
      if (p) this.press(p);
    } else this.release();
  }
  open(id, o) {
    this.release();
    this.job = null;
    this.over = 0;
    this.shake = 0;
    this.at = -1;
    this.finish = o.done;
    const j = { parts: [], t: 0, hint: '', at: o.at, mem: o.mem || {}, send: o.send, live: o.live, done: () => this.win(), fail: () => ((this.shake = 0.4), fx('bad', null, { gain: 0.35 })) }; // prettier-ignore
    JOBS[id](j);
    this.job = j;
    return j;
  }
  win() {
    if (this.over) return;
    this.over = 0.001;
    this.release();
    fx('good', null, { gain: 0.5 });
  }
  close() {
    this.release();
    this.job?.end?.();
    this.job = null;
  }
  tick(dt) {
    const j = this.job;
    if (!j) return;
    const { el, g } = this;
    const k = Math.min(2, devicePixelRatio || 1) * Math.min(1.4, el.clientWidth / W || 1);
    const [w, h] = [Math.round(W * k), Math.round(H * k)];
    if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
    j.t += dt;
    if (!this.over) j.tick?.(dt);
    this.shake = Math.max(0, this.shake - dt);
    g.setTransform(k, 0, 0, k, Math.sin(this.shake * 60) * this.shake * 22 * k, 0);
    j.draw(g);
    for (const p of j.parts)
      if (!p.off?.()) p.draw?.(g, p, this.at >= 0 && j.parts[this.at] === p, this.down === p);
    // what the keys or the controller are on
    const p = j.parts[this.at];
    if (p && !p.off?.()) {
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.setLineDash([10, 6]);
      g.lineDashOffset = -j.t * 20;
      box(g, p.x - 5, p.y - 5, p.w + 10, p.h + 10, p.round ? (p.w + 10) / 2 : 12, null, '#fff', 3);
      g.setLineDash([]);
    }
    if (this.over) {
      this.over += dt;
      g.fillStyle = `rgba(12,24,20,${Math.min(0.72, this.over * 3)})`;
      g.fillRect(-20, -20, W + 40, H + 40);
      const s = Math.min(1, this.over * 5);
      g.strokeStyle = '#7fe0ac';
      g.lineWidth = 20;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(W / 2 - 70, H / 2);
      g.lineTo(W / 2 - 20, H / 2 + 50);
      if (s > 0.4) g.lineTo(W / 2 - 20 + 100 * ((s - 0.4) / 0.6), H / 2 + 50 - 110 * ((s - 0.4) / 0.6));
      g.stroke();
      if (this.over > 0.65) {
        this.job = null;
        this.finish?.();
      }
    }
  }
}

/* ---------------- kinds of job ---------------- */
const at = (x, y, r, o) => ({ x: x - r, y: y - r, w: r * 2, h: r * 2, round: true, ...o });
/** Press the marked ones (and only those). */
function pick(j, items, need, { wrong = true } = {}) {
  let left = need.size;
  items.forEach((p, i) =>
    j.parts.push({
      ...p,
      press() {
        if (p.got) return;
        if (!need.has(i)) return wrong && j.fail();
        p.got = this.got = true;
        fx('click', null, { gain: 0.5 });
        if (--left === 0) j.done();
      },
    }),
  );
}
/** Press them one after the other. */
function order(j, items, { on } = {}) {
  let n = 0;
  j.n = () => n;
  items.forEach((p, i) =>
    j.parts.push({
      ...p,
      press() {
        if (i < n) return;
        if (i !== n) return j.fail();
        n++;
        fx(on || 'click', null, { gain: 0.5 });
        if (n === items.length) j.done();
      },
    }),
  );
}
/** Hold until it is full. */
function hold(j, part, secs, { sound = 'water', back = 0.35 } = {}) {
  j.v = 0;
  let beat = 0;
  const p = { ...part, press: () => (j.on = true), release: () => (j.on = false) };
  j.parts.push(p);
  j.tick = (dt) => {
    if (j.on) {
      j.v += dt / secs;
      if ((beat -= dt) < 0) {
        beat = 0.13;
        fx(sound, null, { gain: 0.35 });
      }
      if (j.v >= 1) j.done();
    } else j.v = Math.max(0, j.v - dt * back);
  };
  return p;
}
/** Strike when the marker is inside the mark. */
function timing(j, times, { speed = 0.55, wide = 0.15, sound = 'ratchet', btn }) {
  j.m = 0;
  j.hits = 0;
  j.lo = rnd(0.15, 0.7);
  j.wide = wide;
  let dir = 1;
  j.tick = (dt) => {
    j.m += dir * dt * (speed + j.hits * 0.08);
    if (j.m > 1) [j.m, dir] = [1, -1];
    if (j.m < 0) [j.m, dir] = [0, 1];
  };
  j.parts.push({
    ...btn,
    press() {
      if (j.m < j.lo - 0.015 || j.m > j.lo + wide + 0.015) return j.fail();
      fx(sound, null, { gain: 0.7 });
      j.hits++;
      j.lo = rnd(0.1, 0.75);
      if (j.hits >= times) j.done();
    },
  });
  j.bar = (g, x, y, w, h) => {
    box(g, x, y, w, h, h / 2, '#0c1316', '#000', 3);
    box(g, x + j.lo * w, y + 3, wide * w, h - 6, 6, GREEN);
    box(g, x + j.m * w - 4, y - 7, 8, h + 14, 4, CREAM, INK, 2);
    for (let i = 0; i < times; i++) lampAt(g, x + w / 2 + (i - (times - 1) / 2) * 34, y - 34, 10, i < j.hits);
  };
}
/** Turn a knob along until it sits right. */
function tuner(j, { good, face, draw }) {
  j.goal = rnd(0.18, 0.85);
  j.v = Math.abs(j.goal - 0.5) < 0.2 ? 0.02 : 0.5;
  j.lock = 0;
  const [x0, x1, y] = [90, 630, 360];
  const set = (x) => {
    const v = clamp((x - x0) / (x1 - x0), 0, 1);
    if (Math.floor(v * 40) !== Math.floor(j.v * 40)) fx('tick', null, { gain: 0.15 });
    j.v = v;
  };
  const k = {
    x: 0, y: y - 34, w: 68, h: 68, round: true,
    press: (x) => set(x), drag: (x) => set(x), turn: (d) => set(x0 + (j.v + d * 0.012) * (x1 - x0)),
    draw(g) {
      disc(g, this.x + 34, y, 30, ball(g, this.x + 34, y, 30, '#6d7a7e', '#1b2326'), BRASS, 3);
    },
  }; // prettier-ignore
  j.parts.push({ x: x0 - 20, y: y - 26, w: x1 - x0 + 40, h: 52, off: () => false, press: (x) => set(x), drag: (x) => set(x), turn: k.turn }, k); // prettier-ignore
  j.tick = (dt) => {
    k.x = x0 + j.v * (x1 - x0) - 34;
    j.near = Math.max(0, 1 - Math.abs(j.v - j.goal) * 7);
    j.lock = Math.abs(j.v - j.goal) < (good || 0.022) ? j.lock + dt : 0;
    if (j.lock > 0.75) j.done();
  };
  j.draw = (g) => {
    face(g);
    draw(g);
    box(g, x0 - 14, y - 6, x1 - x0 + 28, 12, 6, '#0c1316', '#000', 2);
    for (let i = 0; i <= 18; i++) g.fillStyle = CREAM, g.fillRect(x0 + ((x1 - x0) * i) / 18 - 1, y - 24, 2, i % 3 ? 8 : 14); // prettier-ignore
    lampAt(g, 676, 60, 13, j.lock > 0);
  };
}

const JOBS = {
  fuses(j) {
    j.hint = 'Switch every dead fuse back on';
    const dead = new Set(shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 5));
    const items = Array.from({ length: 8 }, (_, i) => ({
      x: 96 + (i % 4) * 138, y: 74 + Math.floor(i / 4) * 166, w: 106, h: 136, on: !dead.has(i),
      draw(g, p, hot, down) {
        const on = p.got || p.on;
        box(g, p.x, p.y, p.w, p.h, 10, '#1a2226', '#0a0e10', 3);
        lampAt(g, p.x + p.w / 2, p.y + 24, 9, on, on ? GREEN : RED);
        box(g, p.x + 34, p.y + 46, 38, 78, 8, '#0b0f11');
        box(g, p.x + 37, p.y + (on ? 48 : 86), 32, 36, 6, shade(g, 0, p.y, 0, p.h, '#f1e7cf', '#a59c85'), '#000', 1.5);
      },
    })); // prettier-ignore
    pick(j, items, dead, { wrong: false });
    j.draw = (g) => steel(g);
  },
  valve(j) {
    j.hint = 'Hold the wheel until the needle drops into the green, then let go';
    j.v = 0.96;
    j.a = 0;
    j.parts.push(at(500, 230, 104, {
      press: () => (j.on = true),
      release() {
        j.on = false;
        if (j.v > 0.36 && j.v < 0.56) j.done();
        else if (j.v <= 0.36) j.fail();
      },
      draw: (g) => wheel(g, 500, 230, 92, j.a),
    })); // prettier-ignore
    let beat = 0;
    j.tick = (dt) => {
      j.v = clamp(j.v + (j.on ? -0.34 : 0.12) * dt, 0.04, 0.97);
      if (j.on) {
        j.a += dt * 3;
        if ((beat -= dt) < 0) ((beat = 0.16), fx('water', null, { gain: 0.4 }));
      }
    };
    j.draw = (g) => {
      steel(g, '#6a7a6f', '#3e4a42');
      g.fillStyle = shade(g, 0, 200, 0, 60, '#c4483c', '#5e1712');
      g.fillRect(0, 205, W, 50);
      gauge(g, 210, 210, 112, j.v + (j.on ? 0 : Math.sin(j.t * 40) * 0.004), 0.36, 0.56, 'BAR');
    };
  },
  tune(j) {
    j.hint = 'Slide along the dial until the two waves lie on each other';
    tuner(j, {
      face: (g) => wood(g),
      draw(g) {
        box(g, 80, 44, 560, 236, 14, '#07120e', BRASS, 5);
        const w = (c, f, a, o, lw) => {
          g.strokeStyle = c;
          g.lineWidth = lw;
          g.beginPath();
          for (let x = 0; x <= 540; x += 5)
            g.lineTo(90 + x, 162 + Math.sin(x * f + j.t * 3 + o) * a * Math.sin((x / 540) * Math.PI));
          g.stroke();
        };
        w('rgba(255,157,92,.95)', 0.03 + j.goal * 0.05, 74, 0, 5);
        w('#8ff0c0', 0.03 + j.v * 0.05, 74, (j.v - j.goal) * 9, 3);
        if (j.near < 0.9) for (let i = 0; i < 90 * (1 - j.near); i++) (g.fillStyle = 'rgba(190,255,220,.4)'), g.fillRect(rnd(88, 632), rnd(52, 272), 2, 2); // prettier-ignore
      },
    });
  },
  course(j) {
    j.hint = 'Mark the way in order, from 1 to 6';
    const pts = Array.from({ length: 6 }, (_, i) => [90 + i * 108 + rnd(-24, 24), clamp(220 + Math.sin(i * 1.9 + rnd(0, 2)) * 130, 80, 370)]); // prettier-ignore
    order(j, pts.map(([x, y], i) => at(x, y, 32, { draw(g) { disc(g, x, y, 25, i < j.n() ? GREEN : '#f3ead2', '#5a2a1a', 3); text(g, i + 1, x, y + 1, 28, i < j.n() ? '#fff' : '#5a2a1a', 'center', 700); } }))); // prettier-ignore
    j.draw = (g) => {
      g.fillStyle = '#c9bf9c';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(60,80,90,.28)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        for (let x = 0; x <= W; x += 24) g.lineTo(x, i * 54 + Math.sin(x * 0.012 + i * 0.8) * 26);
        g.stroke();
      }
      g.fillStyle = '#9d9468';
      for (const [x, y, r] of [
        [40, 40, 90],
        [690, 420, 120],
        [360, 440, 60],
      ])
        disc(g, x, y, r, '#a89d6e', '#7a7048', 3);
      g.strokeStyle = '#a3221a';
      g.lineWidth = 4;
      g.setLineDash([14, 8]);
      g.beginPath();
      pts.slice(0, Math.max(1, j.n())).forEach((p) => g.lineTo(...p));
      g.stroke();
      g.setLineDash([]);
    };
  },
  sonar(j) {
    j.hint = 'Press each echo while the beam lights it up';
    const need = 4;
    const pts = [];
    while (pts.length < need) {
      const [a, r] = [rnd(0, TAU), rnd(60, 165)];
      const p = [360 + Math.cos(a) * r, 220 + Math.sin(a) * r, a];
      if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 74)) pts.push(p);
    }
    const lit = (a) => 1 - ((((j.t * 1.9 - a) % TAU) + TAU) % TAU) / (TAU * 0.62);
    let left = need;
    pts.forEach(([x, y, a]) => j.parts.push(at(x, y, 28, {
      press() {
        if (this.got) return;
        if (lit(a) < 0) return;
        this.got = true;
        fx('scan', null, { gain: 0.5 });
        if (!--left) j.done();
      },
      draw(g, p) {
        const k = p.got ? 1 : Math.max(0, lit(a));
        g.globalAlpha = k;
        disc(g, x, y, 11, p.got ? '#ffb040' : '#9dffc6');
        if (p.got) disc(g, x, y, 22, null, '#ffb040', 3);
        g.globalAlpha = 1;
      },
    }))); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#48565b', '#273135');
      disc(g, 360, 220, 200, '#04150d', BRASS, 6);
      for (const r of [60, 115, 170]) disc(g, 360, 220, r, null, '#1f7d4b', 2);
      const a = j.t * 1.9;
      for (let i = 0; i < 26; i++) {
        g.fillStyle = `rgba(70,255,150,${0.24 * (1 - i / 26)})`;
        g.beginPath();
        g.moveTo(360, 220);
        g.arc(360, 220, 196, a - (i + 1) * 0.035, a - i * 0.035);
        g.fill();
      }
    };
  },
  steer(j) {
    j.hint = 'Hold left or right to keep the needle in the green';
    j.v = rnd(0.2, 0.3);
    j.s = 0;
    j.good = 0;
    j.a = 0;
    let push = 0;
    for (const [x, d, label] of [[50, -1, '◀'], [560, 1, '▶']]) j.parts.push({ x, y: 300, w: 110, h: 100, label, size: 44, press: () => (push = d), release: () => (push = 0), draw: plateBtn }); // prettier-ignore
    j.tick = (dt) => {
      j.s += (push * 0.75 + Math.sin(j.t * 1.1) * 0.3 + Math.sin(j.t * 2.3 + 1) * 0.16) * dt;
      j.s *= Math.exp(-1.6 * dt);
      j.v = clamp(j.v + j.s * dt, 0, 1);
      j.a += j.s * dt * 5;
      if (Math.abs(j.v - 0.5) < 0.11) j.good += dt;
      if (j.good > 4.5) j.done();
    };
    j.draw = (g) => {
      wood(g, '#6b4024', '#3d2211');
      box(g, 80, 40, 560, 70, 14, '#f4eedd', BRASS, 5);
      g.fillStyle = GREEN;
      g.fillRect(80 + 560 * 0.39, 43, 560 * 0.22, 64);
      for (let i = 0; i <= 28; i++)
        ((g.fillStyle = '#26221b'), g.fillRect(80 + i * 20 - 1, 43, 2, i % 4 ? 14 : 26));
      box(g, 80 + j.v * 560 - 5, 34, 10, 82, 4, '#a3221a', '#300', 1);
      wheel(g, 360, 280, 104, j.a, '#8a5a30');
      box(g, 240, 408, 240, 14, 7, '#0c1316');
      box(g, 240, 408, 240 * Math.min(1, j.good / 4.5), 14, 7, GREEN);
    };
  },
  dishes(j) {
    j.hint = 'Rub the plates clean';
    const dirt = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rnd(-0.3, 0.3);
      dirt.push([140 + k * 220 + Math.cos(a) * rnd(24, 62), 220 + Math.sin(a) * rnd(24, 62), rnd(17, 25)]);
    } // prettier-ignore
    rubber(j, dirt, '#6b4a26');
    j.draw = (g) => {
      g.fillStyle = shade(g, 0, 0, 0, H, '#9fb8bd', '#5f7d84');
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) disc(g, (i * 97) % W, 40 + ((i * 61) % 380) + Math.sin(j.t + i) * 4, 5 + ((i * 7) % 14), 'rgba(255,255,255,.2)'); // prettier-ignore
      for (let k = 0; k < 3; k++) {
        disc(g, 144 + k * 220, 228, 100, 'rgba(0,0,0,.22)');
        disc(g, 140 + k * 220, 220, 98, ball(g, 140 + k * 220, 220, 98, '#fff', '#d5d2c8'), '#b9b5a8', 2);
        disc(g, 140 + k * 220, 220, 66, null, '#3f6a86', 4);
      }
    };
  },
  scrub(j) {
    j.hint = 'Rub the stains off the deck';
    rubber(j, Array.from({ length: 13 }, (_, i) => [70 + (i % 5) * 144 + rnd(-30, 30), 80 + Math.floor(i / 5) * 140 + rnd(-30, 30), rnd(24, 38)]), 'rgba(46,58,40,.86)'); // prettier-ignore
    j.draw = (g) => {
      for (let i = 0; i < 9; i++) {
        g.fillStyle = shade(
          g,
          0,
          i * 49,
          0,
          49,
          i % 2 ? '#b08d62' : '#a5815a',
          i % 2 ? '#8f6e48' : '#846341',
        );
        g.fillRect(0, i * 49, W, 47);
        g.fillStyle = '#2c2118';
        g.fillRect(0, i * 49 + 47, W, 2);
      }
    };
  },
  sort(j) {
    j.hint = 'Send each crate to the hatch with the same mark';
    const marks = [['▲', '#c4483c'], ['●', '#3f7fa8'], ['■', '#5a9a4a']]; // prettier-ignore
    let [k, n, x] = [int(0, 2), 0, -120];
    marks.forEach(([m, c], i) => j.parts.push({
      x: 70 + i * 205, y: 290, w: 170, h: 116,
      press() {
        if (x < 200) return;
        if (i !== k) return j.fail();
        fx('ratchet', null, { gain: 0.6 });
        if (++n >= 6) return j.done();
        k = int(0, 2);
        x = -120;
      },
      draw(g, p, hot, down) {
        plateBtn(g, p, hot, down);
        text(g, m, p.x + 85, p.y + 60, 74, c);
      },
    })); // prettier-ignore
    j.tick = (dt) => (x = Math.min(360, x + dt * 1150));
    j.draw = (g) => {
      steel(g);
      box(g, 0, 214, W, 34, 0, '#1b2326');
      for (let i = 0; i < 16; i++)
        disc(g, i * 48 + 10, 231, 12, ball(g, i * 48 + 10, 231, 12, '#a9b2b4', '#454f52'));
      box(g, x - 76, 62, 152, 152, 6, shade(g, 0, 62, 0, 152, '#b98d5a', '#7d5830'), '#4a3218', 5);
      for (const y of [82, 188]) ((g.fillStyle = '#8f6a40'), g.fillRect(x - 72, y - 10, 144, 20));
      text(g, marks[k][0], x, 140, 92, marks[k][1]);
      text(g, `${n} / 6`, 660, 40, 28);
    };
  },
  wash(j) {
    j.hint = 'Press two socks that match';
    const kinds = [['#c4483c', 0], ['#3f7fa8', 1], ['#5a9a4a', 2], ['#e6dfca', 1], ['#d8903a', 0]]; // prettier-ignore
    const list = shuffle([0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
    let first = null;
    let left = 5;
    list.forEach((k, i) => j.parts.push({
      x: 56 + (i % 5) * 126, y: 56 + Math.floor(i / 5) * 172, w: 100, h: 144, off() { return this.gone; },
      press() {
        if (first === this) return (first = null);
        fx('click', null, { gain: 0.4 });
        if (!first) return (first = this);
        if (first.k !== k) {
          first = null;
          return j.fail();
        }
        first.gone = this.gone = true;
        first = null;
        if (!--left) j.done();
      },
      k,
      draw(g, p) {
        const [c, s] = kinds[k];
        g.save();
        g.translate(p.x + 50, p.y + 70 - (first === p ? 10 : 0));
        g.rotate(((i * 37) % 11) * 0.02 - 0.1);
        g.beginPath();
        g.moveTo(-22, -62); g.lineTo(20, -62); g.lineTo(20, 14); g.quadraticCurveTo(22, 60, -26, 60); g.quadraticCurveTo(-52, 56, -42, 34); g.lineTo(-22, 16); g.closePath();
        g.fillStyle = c;
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = 'rgba(255,255,255,.65)';
        if (s === 0) for (let y = -40; y < 60; y += 24) g.fillRect(-60, y, 120, 9);
        if (s === 1) for (let q = 0; q < 14; q++) disc(g, -34 + (q % 4) * 20, -42 + Math.floor(q / 4) * 26, 5, k === 3 ? '#a5281e' : 'rgba(255,255,255,.75)');
        if (s === 2) g.fillRect(-60, -62, 120, 18), g.fillRect(-60, 38, 60, 40);
        g.restore();
        g.strokeStyle = first === p ? '#fff' : 'rgba(0,0,0,.45)';
        g.lineWidth = first === p ? 5 : 2.5;
        g.stroke();
        g.restore();
      },
    })); // prettier-ignore
    j.draw = (g) => {
      g.fillStyle = shade(g, 0, 0, 0, H, '#dfe6e6', '#a9bcc2');
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(60,90,100,.2)';
      g.lineWidth = 2;
      for (let i = 1; i < 12; i++)
        (g.strokeRect(-4, i * 40, W + 8, 0.01), g.strokeRect(i * 62, -4, 0.01, H + 8));
    };
  },
  boat(j) {
    const all = [['Water', '#4f8fb0'], ['Flares', '#c4483c'], ['Biscuits', '#b98d5a'], ['Blanket', '#6d7f5a'], ['Oars', '#a5764a'], ['Radio', '#5a6468'], ['Teapot', '#8a7f9a'], ['Skates', '#7fa3ad'], ['Lamp', '#c9a45a']]; // prettier-ignore
    const list = shuffle(all.map((_, i) => i));
    const need = shuffle(list.slice()).slice(0, 4);
    j.hint = 'Load what is on the list';
    pick(j, list.map((k, i) => ({
      x: 256 + (i % 3) * 148, y: 30 + Math.floor(i / 3) * 130, w: 132, h: 114,
      draw(g, p, hot) {
        if (p.got) return box(g, p.x, p.y, p.w, p.h, 8, 'rgba(0,0,0,.25)');
        box(g, p.x, p.y, p.w, p.h, 8, shade(g, 0, p.y, 0, p.h, all[k][1], '#2a2620'), hot ? '#fff' : '#1b140a', 3);
        text(g, all[k][0], p.x + p.w / 2, p.y + p.h / 2, 28, '#fff', 'center', 700);
      },
    })), new Set(need.map((k) => list.indexOf(k)))); // prettier-ignore
    j.draw = (g) => {
      wood(g);
      g.save();
      g.translate(126, 210);
      g.rotate(-0.04);
      box(g, -92, -160, 184, 320, 4, '#efe6cc', '#8f8466', 2);
      text(g, 'LIFEBOAT', 0, -128, 27, '#5a2a1a', 'center', 700);
      need.forEach((k, i) => {
        const got = j.parts[list.indexOf(k)].got;
        text(g, all[k][0], -70, -72 + i * 56, 29, got ? '#8f8466' : '#26221b', 'left');
        if (got) ((g.fillStyle = '#8f2a1e'), g.fillRect(-74, -73 + i * 56, 130, 3));
      });
      g.restore();
    };
  },
  chill(j) {
    j.hint = 'Set the cold store to −18°';
    let v = int(0, 1) ? int(-10, -6) : int(-29, -25);
    let calm = 0;
    for (const [x, d, label] of [[110, -1, '−'], [470, 1, '+']]) j.parts.push({ x, y: 280, w: 140, h: 110, label, size: 80, press: () => ((v += d), (calm = 0), fx('tick', null, { gain: 0.5 })), draw: plateBtn }); // prettier-ignore
    j.tick = (dt) => {
      calm = v === -18 ? calm + dt : 0;
      if (calm > 0.6) j.done();
    };
    j.draw = (g) => {
      steel(g, '#b8c8ce', '#7f949c');
      box(g, 190, 46, 340, 190, 16, '#06141a', '#2a3a40', 6);
      text(g, `${v}°`.replace('-', '−'), 360, 146, 130, v === -18 ? '#7fffc0' : '#7fd6ff', 'center', 700);
    };
  },
  lamp(j) {
    j.hint = 'Watch the flashes, then answer with short and long ones';
    const code = Array.from({ length: 4 }, () => int(0, 1));
    if (code.every((c) => c === code[0])) code[int(0, 3)] ^= 1;
    let [n, start] = [0, 0.5];
    const len = (c) => (c ? 0.75 : 0.22);
    const total = code.reduce((s, c) => s + len(c) + 0.38, 0);
    const show = () => {
      let t = j.t - start;
      if (n || t < 0) return false;
      t %= total + 1.5;
      for (const c of code) {
        if (t < len(c)) return true;
        t -= len(c) + 0.38;
        if (t < 0) return false;
      }
      return false;
    };
    let mine = 0;
    [['Short', 0], ['Long', 1]].forEach(([label, c], i) => j.parts.push({
      x: 130 + i * 250, y: 310, w: 210, h: 92,
      press() {
        mine = len(c);
        fx('ratchet', null, { gain: 0.5 });
        if (code[n] !== c) {
          n = 0;
          start = j.t + 0.7;
          return j.fail();
        }
        if (++n === 4) j.done();
      },
      draw(g, p, hot, down) {
        plateBtn(g, p, hot, down);
        box(g, p.x + p.w / 2 - (c ? 50 : 9), p.y + 24, c ? 100 : 18, 18, 9, '#ffe2a8');
        text(g, label, p.x + p.w / 2, p.y + 66, 26);
      },
    })); // prettier-ignore
    j.tick = (dt) => (mine = Math.max(0, mine - dt));
    j.draw = (g) => {
      g.fillStyle = shade(g, 0, 0, 0, H, '#0b1626', '#1b2a38');
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#0a121a';
      g.fillRect(0, 236, W, H);
      g.fillStyle = '#05080b';
      g.fillRect(300, 196, 170, 40);
      g.fillRect(350, 160, 60, 40);
      lampAt(g, 380, 140, 18, show(), '#fff1c0');
      lampAt(g, 90, 250, 24, mine > 0, '#ffd070');
      for (let i = 0; i < 4; i++) lampAt(g, 300 + i * 40, 278, 9, i < n);
    };
  },
  wind(j) {
    j.hint = 'Pull when the marker is in the green';
    timing(j, 4, {
      speed: 0.6,
      btn: { x: 270, y: 310, w: 180, h: 96, label: 'Pull', size: 38, draw: plateBtn },
    });
    j.draw = (g) => {
      steel(g, '#6b5a4e', '#33291f');
      const o = j.hits * 46;
      for (let i = -2; i < 14; i++) {
        const x = i * 62 + ((o * 1.4) % 62);
        g.lineWidth = 13;
        g.strokeStyle = i % 2 ? '#93847a' : '#6e625a';
        g.beginPath();
        g.ellipse(x, 90, 36, i % 2 ? 24 : 10, 0, 0, TAU);
        g.stroke();
      }
      j.bar(g, 90, 222, 540, 34);
    };
  },
  mix(j) {
    j.hint = 'Pour in the order on the card';
    const all = [['Rum', '#8a5216'], ['Lime', '#8ccc2a'], ['Mint', '#2f8a52'], ['Cola', '#3a1c10'], ['Cherry', '#b3261b'], ['Milk', '#f1ece0']]; // prettier-ignore
    const card = shuffle([0, 1, 2, 3, 4, 5]).slice(0, 4);
    let n = 0;
    all.forEach(([name, c], i) => j.parts.push({
      x: 214 + i * 82, y: 60, w: 74, h: 220,
      press() {
        if (card[n] !== i) {
          n = 0;
          return j.fail();
        }
        fx('water', null, { gain: 0.6 });
        if (++n === 4) j.done();
      },
      draw(g, p, hot) {
        box(g, p.x + 24, p.y, 26, 80, 7, c, '#0008');
        box(g, p.x + 6, p.y + 62, 62, 150, 14, shade(g, 0, p.y, 0, 210, c, '#14100c'), hot ? '#fff' : 'rgba(255,255,255,.35)', 2.5);
        box(g, p.x + 10, p.y + 112, 54, 46, 3, '#efe6cc');
        text(g, name, p.x + 37, p.y + 136, 21, '#26221b', 'center', 700);
      },
    })); // prettier-ignore
    j.draw = (g) => {
      wood(g, '#5c3219', '#2a1409');
      box(g, 30, 50, 156, 220, 4, '#efe6cc', '#8f8466', 2);
      card.forEach((k, i) =>
        text(g, `${i + 1}. ${all[k][0]}`, 50, 90 + i * 48, 28, i < n ? '#a89d80' : '#26221b', 'left'),
      );
      box(g, 300, 312, 120, 108, 10, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.6)', 3);
      for (let i = 0; i < n; i++) ((g.fillStyle = all[card[i]][1]), g.fillRect(304, 394 - i * 24, 112, 24));
    };
  },
  film(j) {
    j.hint = 'Thread the film over the rollers, 1 to 7';
    const pts = [[120, 110], [250, 70], [360, 170], [250, 280], [400, 340], [510, 210], [610, 110]]; // prettier-ignore
    order(j, pts.map(([x, y], i) => at(x, y, 34, { draw(g) { disc(g, x, y, i % 6 ? 26 : 44, ball(g, x, y, 40, '#b8c0c2', '#3f484b'), '#14181a', 3); text(g, i + 1, x, y + 1, 27, i < j.n() ? '#1a7a48' : '#14181a', 'center', 700); } })), { on: 'ratchet' }); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#4b5255', '#23282a');
      const line = pts.slice(0, j.n());
      if (line.length > 1) {
        for (const [c, w, d] of [
          ['#1a1210', 16, []],
          ['#c9a45a', 3, [5, 7]],
        ]) {
          // prettier-ignore
          g.strokeStyle = c;
          g.lineWidth = w;
          g.setLineDash(d);
          g.beginPath();
          line.forEach((p) => g.lineTo(...p));
          g.stroke();
        }
        g.setLineDash([]);
      }
    };
  },
  water(j) {
    j.hint = 'Hold a pot to water it up to the mark. Not too much!';
    const pots = [0, 1, 2].map((i) => ({ v: 0, mark: rnd(0.45, 0.72), x: 130 + i * 230, ok: false }));
    let on = null;
    let beat = 0;
    pots.forEach((q) => j.parts.push({
      x: q.x - 80, y: 190, w: 160, h: 210, off: () => q.ok,
      press: () => (on = q),
      release() {
        on = null;
        if (Math.abs(q.v - q.mark) < 0.1) {
          q.ok = true;
          fx('click', null, { gain: 0.5 });
          if (pots.every((p) => p.ok)) j.done();
        } else if (q.v > q.mark) {
          q.v = 0;
          j.fail();
        }
      },
    })); // prettier-ignore
    j.tick = (dt) => {
      if (!on) return;
      on.v = Math.min(1, on.v + dt * 0.42);
      if ((beat -= dt) < 0) ((beat = 0.12), fx('water', null, { gain: 0.35 }));
    };
    j.draw = (g) => {
      g.fillStyle = shade(g, 0, 0, 0, H, '#cfd9c0', '#8fa58a');
      g.fillRect(0, 0, W, H);
      for (const q of pots) {
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI / 2 + (i - 4) * 0.33;
          g.strokeStyle = i % 2 ? '#3f6b34' : '#4a7a3a';
          g.lineWidth = 13;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(q.x, 200);
          g.quadraticCurveTo(q.x + Math.cos(a) * 60, 200 + Math.sin(a) * 110, q.x + Math.cos(a) * 104, 210 + Math.sin(a) * (q.ok ? 150 : 104)); // prettier-ignore
          g.stroke();
        }
        g.fillStyle = shade(g, 0, 200, 0, 200, '#b5633f', '#6d3520');
        g.beginPath();
        g.moveTo(q.x - 74, 200);
        g.lineTo(q.x + 74, 200);
        g.lineTo(q.x + 54, 400);
        g.lineTo(q.x - 54, 400); // prettier-ignore
        g.fill();
        box(g, q.x - 16, 222, 32, 164, 8, '#1b2326', '#000', 2);
        box(g, q.x - 12, 382 - q.v * 156, 24, q.v * 156, 5, q.ok ? GREEN : '#4f9fc4');
        g.fillStyle = CREAM;
        g.fillRect(q.x - 24, 380 - q.mark * 156, 48, 4);
        g.fillStyle = 'rgba(76,174,122,.4)';
        g.fillRect(q.x - 16, 380 - (q.mark + 0.1) * 156, 32, 0.2 * 156);
      }
    };
  },
  gear(j) {
    j.hint = 'Pick out the torn life jackets';
    const torn = new Set(shuffle(Array.from({ length: 10 }, (_, i) => i)).slice(0, 4));
    pick(j, Array.from({ length: 10 }, (_, i) => ({
      x: 44 + (i % 5) * 128, y: 40 + Math.floor(i / 5) * 190, w: 120, h: 170,
      draw(g, p, hot) {
        if (p.got) return;
        const [x, y] = [p.x + 60, p.y + 84];
        g.fillStyle = shade(g, 0, p.y, 0, p.h, '#f08a3a', '#a84d14');
        g.beginPath();
        g.moveTo(x - 46, y - 74); g.lineTo(x - 14, y - 74); g.lineTo(x, y - 36); g.lineTo(x + 14, y - 74); g.lineTo(x + 46, y - 74); g.lineTo(x + 52, y + 76); g.lineTo(x - 52, y + 76); g.closePath(); // prettier-ignore
        g.fill();
        g.strokeStyle = '#4a2008';
        g.lineWidth = 3;
        g.stroke();
        for (const q of [0, 40]) (g.fillStyle = '#e9e5da'), g.fillRect(x - 50, y - 4 + q, 100, 13);
        if (torn.has(i)) {
          g.strokeStyle = '#1b0d04';
          g.lineWidth = 5;
          g.beginPath();
          [[-34, -50], [-22, -30], [-32, -14], [-16, 6], [-26, 26]].forEach(([a, b]) => g.lineTo(x + a + ((i * 13) % 34), y + b)); // prettier-ignore
          g.stroke();
          disc(g, x - 24 + ((i * 13) % 34), y - 14, 10, '#f3ead2');
        }
      },
    })), torn); // prettier-ignore
    j.draw = (g) => steel(g, '#5f7f8e', '#33505c');
  },
  fill(j) {
    j.hint = 'Hold the tap until the can is full';
    hold(j, { x: 400, y: 60, w: 200, h: 110, draw: (g, p, hot, down) => { box(g, 340, 96, 110, 36, 8, '#8b9092', '#000', 2); wheel(g, 520, 114, 46, j.v * 9, '#c9a02a'); if (down) box(g, 338, 130, 16, 150, 6, '#c98a2a'); } }, 2.8); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#8a6a24', '#4a3610');
      can(g, 346, 280, j.v);
    };
  },
  pour(j) {
    j.hint = 'Hold to pour the fuel in';
    hold(j, { x: 60, y: 40, w: 330, h: 240, draw: (g, p, hot, down) => { g.save(); g.translate(240, 150); g.rotate(down ? 0.55 : 0.1); can(g, 0, -70, 1 - j.v); g.restore(); if (down) { g.strokeStyle = '#c98a2a'; g.lineWidth = 14; g.beginPath(); g.moveTo(330, 160); g.quadraticCurveTo(430, 170, 440, 300); g.stroke(); } } }, 2.8); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#54705f', '#2c3d33');
      box(g, 380, 296, 124, 40, 8, '#8b9092', '#000', 3);
      gauge(g, 600, 160, 74, j.v, 0.9, 1, 'FUEL');
    };
  },
  code(j) {
    j.hint = 'The number of the safe is written in this book. It will be on your list';
    j.mem.code ||= Array.from({ length: 4 }, () => int(1, 9)).join('');
    j.parts.push({ x: 270, y: 356, w: 180, h: 64, label: 'Got it', size: 30, off: () => j.t < 0.8, press: () => j.done(), draw: plateBtn }); // prettier-ignore
    j.draw = (g) => {
      wood(g, '#5c3219', '#2f180a');
      box(g, 100, 30, 520, 310, 6, '#5a1f18', '#000', 3);
      for (const x of [116, 364]) box(g, x, 40, 240, 290, 3, shade(g, 0, 40, 0, 290, '#f1e9d0', '#d9cdaa'));
      g.fillStyle = 'rgba(60,50,30,.35)';
      for (let i = 0; i < 9; i++) g.fillRect(136, 70 + i * 26, 150 + ((i * 41) % 50), 4);
      text(g, 'Safe', 484, 100, 34, '#5a2a1a', 'center', 700);
      text(g, j.mem.code.split('').join(' '), 484, 180, 74, '#26221b', 'center', 700);
    };
  },
  safe(j) {
    j.mem.code ||= '4719';
    j.hint = `Type in ${j.mem.code.split('').join(' ')}`;
    let typed = '';
    for (let i = 0; i < 9; i++) j.parts.push({
      x: 350 + (i % 3) * 104, y: 60 + Math.floor(i / 3) * 112, w: 92, h: 98, label: String(i + 1), size: 48, draw: plateBtn,
      press() {
        fx('tick', null, { gain: 0.5 });
        typed += i + 1;
        if (!j.mem.code.startsWith(typed)) {
          typed = '';
          return j.fail();
        }
        if (typed === j.mem.code) j.done();
      },
    }); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#3a4449', '#1c2327');
      box(g, 56, 70, 250, 100, 10, '#0b1a12', BRASS, 4);
      text(g, typed.padEnd(4, '·').split('').join(' '), 181, 122, 66, '#8ff0c0');
      wheel(g, 181, 300, 70, typed.length * 0.8, '#c9a45a');
    };
  },
  trash(j) {
    j.hint = 'Press again and again to tie the bag up';
    mash(j, 8, { x: 230, y: 90, w: 260, h: 270 }, 'click');
    j.draw = (g) => {
      steel(g, '#c4c9c8', '#8d9594');
      const k = 1 - j.v * 0.35 + Math.max(0, j.kick) * 0.05;
      disc(g, 360, 350, 110 * k + 16, 'rgba(0,0,0,.2)');
      g.save();
      g.translate(360, 250);
      g.scale(k, 1 - j.v * 0.12);
      g.fillStyle = ball(g, 0, 0, 140, '#5a6468', '#14181a');
      g.beginPath();
      g.moveTo(-30, -104);
      g.bezierCurveTo(-190, -20, -140, 118, 0, 118);
      g.bezierCurveTo(140, 118, 190, -20, 30, -104); // prettier-ignore
      g.fill();
      g.restore();
      box(g, 318, 126, 84, 18, 8, j.v > 0.5 ? RED : '#2a3135');
      dots(g, 8, j.v);
    };
  },
  chute(j) {
    j.hint = 'Hold the lever until the chute is empty';
    hold(j, { x: 480, y: 70, w: 130, h: 290, draw(g, p, hot, down) { box(g, 530, 90, 30, 250, 14, '#0b0f11'); const y = down ? 290 : 110; box(g, 500, y, 90, 40, 14, shade(g, 0, y, 0, 40, '#e2564a', '#7d1d14'), '#000', 2); } }, 2, { sound: 'whirr' }); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#7e8b8e', '#434e52');
      box(g, 100, 60, 300, 320, 14, '#0c1316', '#000', 4);
      for (let i = 0; i < 9; i++) {
        const y = 330 - Math.floor(i / 3) * 84 + j.v * 460 * (1 + (i % 3) * 0.12);
        if (y < 420)
          disc(g, 170 + (i % 3) * 78, y, 38, ball(g, 170 + (i % 3) * 78, y, 38, '#59646a', '#171c1f'));
      }
      box(g, 100, 366, 300, 30, 0, '#5d6a6e');
    };
  },
  lathe(j) {
    j.hint = 'Cut when the tool is over the green';
    timing(j, 4, { speed: 0.5, wide: 0.13, sound: 'whirr', btn: { x: 270, y: 320, w: 180, h: 90, label: 'Cut', size: 38, draw: plateBtn } }); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#54705f', '#2c3d33');
      box(g, 40, 60, 90, 120, 8, '#8b9092', '#000', 3);
      for (let i = 0; i < 27; i++) {
        const r = 40 - (i % 7 === 3 && i / 7 < j.hits ? 16 : 0);
        g.fillStyle = shade(g, 0, 120 - r, 0, r * 2, '#f0f3f3', '#596266');
        g.fillRect(130 + i * 19, 120 - r, 19.5, r * 2);
      }
      g.fillStyle = 'rgba(255,255,255,.25)';
      g.fillRect(130, 96 + ((j.t * 300) % 40), 513, 3);
      j.bar(g, 130, 262, 510, 30);
    };
  },
  part(j) {
    j.hint = 'Tighten the bolts in order, 1 to 6';
    const seq = [0, 3, 1, 4, 2, 5];
    order(j, seq.map((k, n) => {
      const a = (k / 6) * TAU - Math.PI / 2;
      const [x, y] = [360 + Math.cos(a) * 138, 220 + Math.sin(a) * 138];
      return at(x, y, 38, { draw(g) {
        const ok = n < j.n();
        g.save();
        g.translate(x, y);
        g.rotate(ok ? 0.5 : 0);
        g.beginPath();
        for (let i = 0; i < 6; i++) g.lineTo(Math.cos((i / 6) * TAU) * 32, Math.sin((i / 6) * TAU) * 32);
        g.closePath();
        g.fillStyle = ok ? '#4cae7a' : '#aab2b5';
        g.fill();
        g.strokeStyle = '#1b2326';
        g.lineWidth = 3;
        g.stroke();
        g.restore();
        text(g, n + 1, x, y + 1, 30, '#14181a', 'center', 700);
      } });
    }), { on: 'ratchet' }); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#54705f', '#2c3d33');
      disc(g, 360, 220, 196, ball(g, 360, 220, 196, '#8d9a9d', '#4a5558'), '#1b2326', 4);
      disc(g, 360, 220, 74, ball(g, 360, 220, 74, '#2a3236', '#0b0f11'), '#1b2326', 6);
    };
  },
  bilge(j) {
    j.hint = 'Hold to draw water into the bottle';
    hold(j, { x: 90, y: 60, w: 260, h: 300, draw: (g, p, hot, down) => { box(g, 170, 170, 100, 190, 10, shade(g, 0, 170, 0, 190, '#3f86a6', '#1d4a60'), '#0b1a22', 3); const y = down ? 90 + Math.abs(Math.sin(j.t * 7)) * 50 : 90; box(g, 210, y, 20, 90, 4, '#c4c9c8'); box(g, 150, y - 16, 140, 26, 12, '#a5281e', '#000', 2); } }, 2.6); // prettier-ignore
    j.draw = (g) => {
      steel(g, '#5a6a70', '#2f3b40');
      box(g, 265, 300, 210, 22, 6, '#8b9092');
      box(g, 450, 130, 130, 250, 22, 'rgba(255,255,255,.1)', 'rgba(255,255,255,.7)', 4);
      box(g, 456, 374 - j.v * 220, 118, j.v * 220, 14, 'rgba(110,150,110,.75)');
    };
  },
  samples(j) {
    j.hint = 'Wait for the colour, then press the bottle that turns red';
    const bad = int(0, 4);
    for (let i = 0; i < 5; i++) j.parts.push({
      x: 70 + i * 122, y: 80, w: 92, h: 270, off: () => j.t < 3,
      press() {
        if (i === bad) j.done();
        else j.fail();
      },
    }); // prettier-ignore
    let beep = 0;
    j.tick = () => {
      if (j.t < 3 && Math.floor(j.t * 2) !== beep)
        ((beep = Math.floor(j.t * 2)), fx('tick', null, { gain: 0.3 }));
    };
    j.draw = (g) => {
      g.fillStyle = shade(g, 0, 0, 0, H, '#e6ecea', '#a9bcba');
      g.fillRect(0, 0, W, H);
      box(g, 50, 290, 620, 80, 8, '#7a4a2a', '#4a2814', 3);
      const k = clamp((j.t - 1.8) / 1.2, 0, 1);
      for (let i = 0; i < 5; i++) {
        const x = 70 + i * 122;
        box(g, x + 16, 90, 60, 230, 26, 'rgba(255,255,255,.5)', '#6d7a7e', 3);
        const c = i === bad ? [Math.round(90 + 110 * k), Math.round(150 - 110 * k), Math.round(170 - 130 * k)] : [90, 150 + (i % 3) * 12, 170]; // prettier-ignore
        box(g, x + 20, 180, 52, 136, 22, `rgb(${c})`);
      }
      box(g, 180, 396, 360, 18, 9, '#3c484c');
      box(g, 180, 396, 360 * clamp(j.t / 3, 0, 1), 18, 9, GREEN);
    };
  },

  /* ---- putting trouble right ---- */
  breaker(j) {
    j.hint = 'Turn every switch on';
    for (let i = 0; i < 6; i++) j.parts.push({
      x: 66 + i * 102, y: 120, w: 84, h: 220,
      press() {
        fx('ratchet', null, { gain: 0.8 });
        j.send({ t: 'fix', at: 'breaker', s: i });
      },
      draw(g, p) {
        const on = j.live()?.sw?.[i];
        box(g, p.x, p.y, p.w, p.h, 10, '#1a2226', '#0a0e10', 3);
        box(g, p.x + 32, p.y + 30, 20, 160, 10, '#050708');
        box(g, p.x + 12, p.y + (on ? 24 : 132), 60, 62, 10, shade(g, 0, p.y, 0, 220, '#e2564a', '#7d1d14'), '#000', 2);
        lampAt(g, p.x + 42, 84, 14, on, on ? GREEN : RED);
      },
    }); // prettier-ignore
    j.draw = (g) => steel(g, '#8a6a24', '#4a3610');
  },
  cooler(j, at) {
    j.hint = 'Hold it open, while someone holds the other one';
    j.a = 0;
    j.parts.push({ x: 250, y: 90, w: 220, h: 220, round: true, press: () => ((j.on = true), j.send({ t: 'fix', at: j.at, on: true })), release: () => ((j.on = false), j.send({ t: 'fix', at: j.at, on: false })), draw: (g) => wheel(g, 360, 200, 92, j.a) }); // prettier-ignore
    let beat = 0;
    j.tick = (dt) => {
      if (!j.on) return;
      j.a += dt * 2.4;
      if ((beat -= dt) < 0) ((beat = 0.18), fx('water', null, { gain: 0.5 }));
    };
    j.end = () => j.on && j.send({ t: 'fix', at: j.at, on: false });
    j.draw = (g) => {
      steel(g, '#7a4038', '#3a1a16');
      const h = j.live()?.hold || {};
      ['coolP', 'coolS'].forEach((k, i) => {
        const x = 110 + i * 500;
        lampAt(g, x, 170, 26, !!h[k], h[k] ? GREEN : RED);
        text(g, i ? 'Starboard' : 'Port', x, 222, 27);
        text(g, k === j.at ? '(this one)' : '', x, 252, 21, '#d9c9a8');
      });
    };
  },
  pump(j) {
    j.hint = 'Pump! Press again and again';
    mash(j, 14, { x: 220, y: 60, w: 280, h: 300 }, 'water');
    j.draw = (g) => {
      steel(g, '#4a6470', '#22323a');
      const y = 100 + Math.max(0, j.kick) * 90;
      box(g, 350, y, 20, 180, 4, '#c4c9c8');
      box(g, 262, y - 20, 196, 34, 16, '#a5281e', '#000', 3);
      box(g, 290, 230, 140, 150, 12, shade(g, 0, 230, 0, 150, '#3f86a6', '#1d4a60'), '#0b1a22', 3);
      box(g, 596, 70, 60, 300, 10, '#0c1316', '#000', 3);
      box(g, 600, 74 + j.v * 292, 52, (1 - j.v) * 292, 8, '#3f7fa8');
    };
  },
  antenna(j) {
    JOBS.tune(j);
    j.hint = 'Find the signal again';
  },
};
function can(g, x, y, v) {
  box(g, x - 66, y, 132, 140, 10, shade(g, 0, y, 0, 140, '#c4483c', '#6d1d14'), '#1b0d04', 3);
  box(g, x - 40, y - 24, 80, 26, 8, null, '#7d1d14', 10);
  box(g, x + 38, y + 16, 16, 108, 5, '#1b0d04');
  box(g, x + 40, y + 122 - v * 104, 12, v * 104, 4, '#e8b04a');
}
function rubber(j, dirt, c) {
  let left = dirt.length;
  const wipe = (p) => {
    if (p.gone) return;
    p.life -= 0.34;
    if (p.life > 0.05) return;
    p.gone = true;
    fx('water', null, { gain: 0.5 });
    if (!--left) j.done();
  };
  for (const [x, y, r] of dirt) j.parts.push(at(x, y, Math.max(24, r), {
    life: 1, off() { return this.gone; }, press() { wipe(this); },
    draw(g, p) {
      g.globalAlpha = 0.35 + p.life * 0.6;
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const q = r * (0.78 + 0.26 * Math.sin(i * 2.3 + x));
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
      g.globalAlpha = 1;
    },
  })); // prettier-ignore
  let go = 0;
  j.rub = (x, y, x0, y0) => {
    go += Math.hypot(x - x0, y - y0);
    if (go < 16) return;
    go = 0;
    for (const p of j.parts)
      if (!p.gone && Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y) < p.w / 2 + 16) wipe(p);
  };
}
function mash(j, n, part, sound) {
  j.v = 0;
  j.kick = 0;
  j.parts.push({
    ...part,
    press() {
      j.v = Math.min(1, j.v + 1 / n);
      j.kick = 1;
      fx(sound, null, { gain: 0.6 });
      if (j.v >= 0.999) j.done();
    },
  });
  j.tick = (dt) => (j.kick -= dt * 6);
}
function dots(g, n, v) {
  for (let i = 0; i < n; i++) lampAt(g, 360 + (i - (n - 1) / 2) * 34, 404, 9, i < Math.round(v * n));
}

/** Which panel belongs to a job's step at a station. */
export function panelFor(task, step, at) {
  if (task === 'fuel') return step ? 'pour' : 'fill';
  if (task === 'safe') return step ? 'safe' : 'code';
  if (task === 'trash') return step ? 'chute' : 'trash';
  if (task === 'part') return step ? 'part' : 'lathe';
  if (task === 'sample') return step ? 'samples' : 'bilge';
  return JOBS[task] ? task : at;
}
export const REPAIR = { breaker: 'breaker', coolP: 'cooler', coolS: 'cooler', bilgeA: 'pump', bilgeB: 'pump', antenna: 'antenna' }; // prettier-ignore
export const KINDS = Object.keys(JOBS);
