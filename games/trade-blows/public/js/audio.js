// Every sound is made on the spot with Web Audio: whooshes, eight tools that each ring in their own way, and a small street
// band (bass, squeezebox, clarinet, and an anvil for the beat) that makes up its tune from a seed. No sound files.
const { random, min, max } = Math;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.vol = { sound: 0.8, music: 0.4 };
    this.plucks = new Map();
    this.ear = { x: 0, y: 0 };
    this.last = new Map();
  }
  /** Browsers only let sound start on a tap or a key. */
  wake() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      const c = (this.ctx = new C({ latencyHint: 'interactive' }));
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -12;
      lim.ratio.value = 7;
      lim.release.value = 0.16;
      lim.connect(c.destination);
      this.out = c.createGain();
      this.mus = c.createGain();
      this.out.connect(lim);
      this.mus.connect(lim);
      // walls and water answer: a short echo, dulled
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.19;
      const fb = c.createGain();
      fb.gain.value = 0.3;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1300;
      this.wet = c.createGain();
      this.wet.gain.value = 0.2;
      this.echo.connect(lp).connect(fb).connect(this.echo);
      lp.connect(this.wet).connect(this.out);
      const n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate));
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
      this.set(this.vol);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  set(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    this.out.gain.value = this.vol.sound;
    this.mus.gain.value = this.vol.music * 0.55;
  }
  pause(on) {
    if (!this.ctx) return;
    if (on) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }
  /** Louder the nearer, and from its own side. */
  at(x, y, reach = 30) {
    if (x === undefined) return [1, 0];
    const dx = x - this.ear.x;
    const d = Math.hypot(dx, y - this.ear.y);
    return [max(0, 1 - d / reach) ** 1.6, max(-0.85, min(0.85, dx / 16))];
  }
  chain(g, pan, wet = 0) {
    const c = this.ctx;
    const o = c.createGain();
    o.gain.value = g;
    const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (p.pan) p.pan.value = pan;
    o.connect(p).connect(this.out);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      p.connect(w).connect(this.echo);
    }
    return o;
  }
  hiss(to, { t = 0, a = 0.001, d = 0.2, g = 1, f = 1200, f1, q = 0.7, type = 'lowpass' }) {
    const c = this.ctx;
    const w = c.currentTime + t;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const b = c.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, w);
    if (f1) b.frequency.exponentialRampToValueAtTime(f1, w + d);
    const e = c.createGain();
    e.gain.setValueAtTime(0, w);
    e.gain.linearRampToValueAtTime(g, w + a);
    e.gain.exponentialRampToValueAtTime(0.0008, w + a + d);
    s.connect(b).connect(e).connect(to);
    s.start(w, random() * 1.5, a + d + 0.05);
  }
  tone(to, { t = 0, d = 0.15, g = 0.5, f = 200, f1, type = 'sine', a = 0.002 }) {
    const c = this.ctx;
    const w = c.currentTime + t;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, w);
    if (f1) o.frequency.exponentialRampToValueAtTime(max(10, f1), w + d);
    const e = c.createGain();
    e.gain.setValueAtTime(0, w);
    e.gain.linearRampToValueAtTime(g, w + a);
    e.gain.exponentialRampToValueAtTime(0.0008, w + a + d);
    o.connect(e).connect(to);
    o.start(w);
    o.stop(w + a + d + 0.03);
  }
  ready(name, gap = 0.03) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.vol.sound) return false;
    const t = this.ctx.currentTime;
    if (t - (this.last.get(name) ?? -9) < gap) return false;
    this.last.set(name, t);
    return true;
  }
  /** A tool cutting the air. */
  swing(tool, x, y, big, mine) {
    if (!this.ready('sw' + tool, 0.05)) return;
    const [v, p] = this.at(x, y, 34);
    if (v < 0.01) return;
    const o = this.chain(v * (big ? 0.5 : 0.3) * (mine ? 1 : 0.7), p);
    const f =
      {
        hammer: 420,
        mallet: 480,
        pan: 700,
        satchel: 560,
        rake: 900,
        lamp: 1000,
        harpoon: 1200,
        needle: 1900,
      }[tool] || 800;
    this.hiss(o, {
      a: big ? 0.05 : 0.025,
      d: big ? 0.2 : 0.11,
      f: f * 0.7,
      f1: f * 2.1,
      type: 'bandpass',
      q: 1.3,
    });
    if (tool === 'needle') this.tone(o, { d: 0.13, f: 2600, f1: 3900, g: 0.1 });
  }
  /** It lands: a thump for the body, and the ring of what it was hit with. k: how hard, 0..1.5 */
  blow(tool, x, y, k) {
    if (!this.ready('blow', 0.028)) return;
    const [v, p] = this.at(x, y, 44);
    if (v < 0.01) return;
    const o = this.chain(v * (0.42 + 0.42 * k), p, 0.25 + 0.3 * k);
    this.tone(o, { d: 0.12 + 0.14 * k, f: 190 - 50 * k, f1: 42, g: 1 });
    this.hiss(o, { d: 0.06 + 0.1 * k, f: 1500 + 900 * k, f1: 240, g: 0.9 });
    if (k > 0.75) this.hiss(o, { d: 0.45, f: 900, f1: 70, g: 0.7 });
    const ring = (f, m, d, g, type) => m.forEach((q, i) => this.tone(o, { d: d / (1 + i * 0.7), f: f * q * (0.985 + random() * 0.03), g: g / (1 + i), type })); // prettier-ignore
    switch (tool) {
      case 'hammer':
        return ring(760, [1, 2.71, 5.15], 0.5, 0.32);
      case 'pan':
        return ring(330, [1, 1.52, 2.74, 4.1], 0.8, 0.42);
      case 'harpoon':
        return ring(1250, [1, 2.4], 0.16, 0.2, 'triangle');
      case 'rake':
        return ring(520, [1, 2.3, 3.9], 0.12, 0.34, 'triangle');
      case 'lamp':
        return ring(1480, [1, 2.02, 3.4], 0.42, 0.2);
      case 'satchel':
        return this.hiss(o, { d: 0.1, f: 520, g: 0.8 });
      case 'mallet':
        return ring(410, [1, 1.9], 0.1, 0.6, 'triangle');
      case 'needle':
        return ring(2300, [1, 1.5, 2.9], 0.26, 0.14);
    }
  }
  play(name, x, y, k = 1) {
    if (!this.ready(name, name === 'step' ? 0.05 : 0.03)) return;
    const [v, p] = this.at(x, y, name === 'out' ? 999 : 30);
    if (v < 0.01) return;
    const o = this.chain(
      v * k * ({ out: 1.2, step: 0.11, ui: 0.28, gather: 0.12 }[name] ?? 0.42),
      p,
      name === 'out' ? 0.6 : 0.08,
    );
    switch (name) {
      case 'out':
        this.tone(o, { d: 0.9, f: 130, f1: 26, g: 1.2 });
        this.hiss(o, { d: 1.1, f: 2600, f1: 80, g: 1 });
        this.hiss(o, { a: 0.02, d: 0.5, f: 5200, f1: 900, type: 'bandpass', g: 0.35 });
        return [0, 1, 2].forEach((i) =>
          this.tone(o, { t: 0.05 + i * 0.07, d: 0.4, f: mtof(79 - i * 5), g: 0.2, type: 'triangle' }),
        );
      case 'dive':
        this.hiss(o, { a: 0.02, d: 0.7, f: 1300, f1: 300, g: 1 });
        return this.tone(o, { d: 0.25, f: 160, f1: 60, g: 0.7 });
      case 'step':
        return this.hiss(o, { d: 0.05, f: 620 + random() * 350, g: 0.9 });
      case 'land':
        this.tone(o, { d: 0.1, f: 95, f1: 48, g: 0.6 });
        return this.hiss(o, { d: 0.1, f: 800, g: 0.5 });
      case 'jump':
        return this.hiss(o, { a: 0.012, d: 0.12, f: 500, f1: 1300, type: 'bandpass', q: 1.1, g: 0.7 });
      case 'hop':
        this.tone(o, { d: 0.13, f: 300, f1: 560, g: 0.3, type: 'triangle' });
        return this.hiss(o, { a: 0.01, d: 0.13, f: 900, f1: 2200, type: 'bandpass', g: 0.5 });
      case 'dash':
        return this.hiss(o, { a: 0.02, d: 0.2, f: 2600, f1: 600, type: 'bandpass', q: 0.9, g: 0.9 });
      case 'slam':
        this.tone(o, { d: 0.3, f: 105, f1: 34, g: 1.2 });
        return this.hiss(o, { d: 0.26, f: 1100, f1: 160, g: 0.9 });
      case 'bounce':
        this.tone(o, { d: 0.14, f: 130, f1: 60, g: 0.9 });
        return this.hiss(o, { d: 0.09, f: 900, g: 0.6 });
      case 'gather':
        return this.tone(o, { d: 0.09, f: 240 + 420 * k, g: 0.6, type: 'triangle' });
      case 'shot':
        this.tone(o, { d: 0.12, f: 420, f1: 720, g: 0.3, type: 'triangle' });
        return this.hiss(o, { a: 0.01, d: 0.14, f: 1500, type: 'bandpass', g: 0.6 });
      case 'stamp':
        this.tone(o, { d: 0.1, f: 210, f1: 120, g: 0.8 });
        return [0, 4, 7, 12].forEach((n, i) =>
          this.tone(o, { t: 0.05 + i * 0.055, d: 0.28, f: mtof(76 + n), g: 0.26 }),
        );
      case 'mark':
        return [0, 7].forEach((n, i) => this.tone(o, { t: i * 0.06, d: 0.2, f: mtof(84 + n), g: 0.22 }));
      case 'back':
        return [0, 5, 9].forEach((n, i) =>
          this.tone(o, { t: i * 0.05, d: 0.16, f: mtof(69 + n), g: 0.24, type: 'triangle' }),
        );
      case 'lost':
        return [0, -3, -7].forEach((n, i) =>
          this.tone(o, { t: i * 0.12, d: 0.26, f: mtof(64 + n), g: 0.35, type: 'triangle' }),
        );
      case 'won':
        return [0, 4, 7, 12, 7, 12].forEach((n, i) => this.tone(o, { t: i * 0.11, d: i > 4 ? 0.8 : 0.2, f: mtof(67 + n), g: 0.32, type: 'triangle' })); // prettier-ignore
      case 'ui':
        return this.tone(o, { d: 0.05, f: 540, f1: 700, g: 0.5, type: 'triangle' });
      case 'bell':
        return [1, 2.76, 5.4].forEach((m, i) =>
          this.tone(o, { d: 1.6 / (i + 1), f: 523 * m, g: 0.42 / (i + 1) }),
        );
      case 'count':
        return this.tone(o, { d: 0.12, f: 440, g: 0.5, type: 'triangle' });
    }
  }

  /* ---------------- the band ---------------- */
  pluck(m) {
    // a string: a burst of noise going round a short delay, losing its edge
    if (this.plucks.has(m)) return this.plucks.get(m);
    const sr = 22050;
    const N = Math.round(sr / mtof(m));
    const len = sr * 0.9;
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const r = new Float32Array(N);
    for (let i = 0; i < N; i++) r[i] = random() * 2 - 1;
    for (let i = 0; i < len; i++) {
      const k = i % N;
      d[i] = r[k] * 0.8;
      r[k] = (r[k] + r[(k + 1) % N]) * 0.4975;
    }
    this.plucks.set(m, buf);
    return buf;
  }
  string(m, t, g, short = false) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.pluck(m);
    const e = c.createGain();
    e.gain.setValueAtTime(g, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + (short ? 0.13 : 0.8));
    s.connect(e).connect(this.mus);
    s.start(t);
    s.stop(t + 0.9);
  }
  /** A squeezebox chord: two reeds a hair apart for every note. */
  squeeze(notes, t, d, g) {
    const c = this.ctx;
    const e = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + 0.02);
    e.gain.setValueAtTime(g * 0.8, t + d * 0.7);
    e.gain.linearRampToValueAtTime(0, t + d);
    lp.connect(e).connect(this.mus);
    for (const n of notes)
      for (const q of [-7, 7]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(n);
        o.detune.value = q;
        o.connect(lp);
        o.start(t);
        o.stop(t + d + 0.02);
      }
  }
  reed(m, t, d, g) {
    const c = this.ctx;
    const o = c.createOscillator();
    const l = c.createOscillator();
    const lg = c.createGain();
    const lp = c.createBiquadFilter();
    const e = c.createGain();
    const f = mtof(m);
    o.type = 'square';
    o.frequency.setValueAtTime(f * 0.985, t);
    o.frequency.linearRampToValueAtTime(f, t + 0.03);
    l.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.007, t + min(d, 0.3));
    l.connect(lg).connect(o.frequency);
    lp.type = 'lowpass';
    lp.frequency.value = min(3000, f * 3.2);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + 0.025);
    e.gain.setValueAtTime(g * 0.85, t + d * 0.7);
    e.gain.linearRampToValueAtTime(0, t + d);
    o.connect(lp).connect(e).connect(this.mus);
    const w = c.createGain();
    w.gain.value = 0.4;
    e.connect(w).connect(this.echo);
    for (const x of [o, l]) {
      x.start(t);
      x.stop(t + d + 0.04);
    }
  }
  anvil(t, g) {
    const c = this.ctx;
    [1, 2.71, 5.15].forEach((m, i) => {
      const o = c.createOscillator();
      const e = c.createGain();
      o.frequency.value = 1180 * m;
      e.gain.setValueAtTime(g / (1 + i * 1.4), t);
      e.gain.exponentialRampToValueAtTime(0.0008, t + 0.22 / (1 + i * 0.5));
      o.connect(e).connect(this.mus);
      o.start(t);
      o.stop(t + 0.25);
    });
  }
  /** what: 'menu' or 'fight' (quicker, with a beat), or null to stop. */
  band(what, seed = 3) {
    this.tune = what;
    if (!what) return clearInterval(this.bandT);
    let s = (seed * 7919 + 71) % 2147483647;
    const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const scale = [0, 2, 4, 5, 7, 9, 12, 14, 16];
    const line = () => {
      // four bars, the third like the first, the last one coming home
      const L = [];
      let k = 2 + ((r() * 4) | 0);
      const bar = () => {
        const cut = [[0, 4, 6, 8, 12], [0, 2, 4, 8, 10, 12], [0, 6, 8, 12, 14], [0, 4, 8, 12]][(r() * 4) | 0]; // prettier-ignore
        return cut.map((at, i) => {
          k = max(0, min(8, k + [-2, -1, -1, 1, 1, 2, 3][(r() * 7) | 0]));
          return [at, scale[k], ((cut[i + 1] ?? 16) - at) * 0.86];
        });
      };
      const A = bar();
      const B = bar();
      const D = bar();
      D[D.length - 1][1] = scale[r() < 0.6 ? 0 : 4];
      [A, B, A, D].forEach((x, i) => x.forEach(([at, n, d]) => L.push([i * 16 + at, n, d])));
      return L;
    };
    this.form = [line(), line(), line()];
    this.key = 48 + ((r() * 6) | 0);
    // the chords under it: [root, third]
    this.chords = [[[0, 4], [5, 4], [7, 4], [0, 4]], [[0, 4], [9, 3], [5, 4], [7, 4]], [[0, 4], [0, 4], [2, 3], [7, 4]]][(r() * 3) | 0]; // prettier-ignore
    this.pos = 0;
    this.nextT = 0;
    clearInterval(this.bandT);
    this.bandT = setInterval(() => this.bars(), 90);
  }
  bars() {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.vol.music || !this.tune) return;
    if (this.nextT < c.currentTime) this.nextT = c.currentTime + 0.08;
    const hot = this.tune === 'fight';
    const six = 60 / (hot ? 128 : 100) / 4;
    while (this.nextT < c.currentTime + 0.28) {
      const p = this.pos % 16;
      const bar = (this.pos / 16) | 0;
      const [root, third] = this.chords[bar % 4];
      const k = this.key + root;
      // sixteenths lean a little: it swings
      const t = this.nextT + (this.pos % 2 ? six * 0.24 : 0);
      if (p === 0 || p === 8) this.string(k - 12 + (p ? 7 - (root > 6 ? 12 : 0) : 0), t, 0.62);
      if (hot && p === 14) this.string(k - 5, t, 0.3, true);
      if (p === 4 || p === 12) this.squeeze([k + 12, k + 12 + third, k + 19], t, six * 1.6, 0.055);
      if (hot && (p === 6 || p === 14)) this.squeeze([k + 12 + third, k + 19], t, six * 0.9, 0.035);
      if (hot && (p === 0 || p === 8 || p === 11)) this.drum(t, 105, p === 11 ? 0.25 : 0.5);
      if (hot && (p === 4 || p === 12)) (this.snap(t, 0.16), this.anvil(t, 0.05));
      if (p % 2 === 0) this.snap(t, p % 4 === 2 ? 0.045 : 0.018);
      const verse = (bar >> 2) % 8;
      const L = [0, 1, 0, 2, null, 0, 1, null][verse];
      if (L !== null)
        for (const [at, n, d] of this.form[L])
          if (at === this.pos % 64) this.reed(this.key + 24 + n, t, d * six, hot ? 0.05 : 0.06);
      this.pos++;
      this.nextT += six;
    }
  }
  drum(t, f, g) {
    const c = this.ctx;
    const o = c.createOscillator();
    const e = c.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.16);
    e.gain.setValueAtTime(g, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(e).connect(this.mus);
    o.start(t);
    o.stop(t + 0.25);
  }
  snap(t, g) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const b = c.createBiquadFilter();
    b.type = 'highpass';
    b.frequency.value = 3600;
    const e = c.createGain();
    e.gain.setValueAtTime(g, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    s.connect(b).connect(e).connect(this.mus);
    s.start(t, random(), 0.09);
  }
}
