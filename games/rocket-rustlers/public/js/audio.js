// Every sound is made on the spot with Web Audio: shots from noise and a thump, steam, clinks, and a small band that
// plays a gallop of plucked strings with a whistled tune made up anew from a seed. No sound files.
const { random, min, max, sin, exp, PI } = Math;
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
      // a canyon answers: one long echo, dulled
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.27;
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
      this.steam();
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
  shot(id, x, y, mine) {
    if (!this.ready('shot' + id + (mine ? 'm' : ''), 0.035)) return;
    const [v, p] = this.at(x, y, 42);
    if (v < 0.01) return;
    const k = v * (mine ? 0.85 : 0.7);
    const T = {
      sixgun: [2600, 0.16, 150, 0.9], pepper: [3400, 0.08, 210, 0.6], lever: [3000, 0.2, 130, 1], coach: [1500, 0.32, 85, 1.3],
      crank: [2900, 0.075, 170, 0.62], longtom: [3600, 0.42, 95, 1.35], whistler: [700, 0.5, 70, 0.9], harpoon: [900, 0.16, 120, 0.8],
    }[id]; // prettier-ignore
    if (id === 'boiler')
      return this.hiss(this.chain(k * 0.32, p), { d: 0.12, f: 900, f1: 500, type: 'bandpass', q: 0.8 });
    if (id === 'coil') {
      const o = this.chain(k * 0.26, p);
      this.tone(o, { type: 'sawtooth', f: 90 + random() * 60, d: 0.07, g: 0.8 });
      return this.hiss(o, { d: 0.06, f: 5200, type: 'highpass', g: 0.7 });
    }
    if (id === 'shovel')
      return this.hiss(this.chain(k * 0.4, p), {
        a: 0.05,
        d: 0.14,
        f: 700,
        f1: 1900,
        type: 'bandpass',
        q: 1.4,
      });
    if (!T) return;
    const [f, d, low, g] = T;
    const o = this.chain(k * g * 0.62, p, 0.55);
    this.hiss(o, { d: 0.025, f: 7000, type: 'highpass', g: 0.7 });
    this.hiss(o, { d, f: f * (0.92 + random() * 0.16), f1: 260 });
    this.tone(o, { d: d * 0.8, f: low * 1.7, f1: low * 0.5, g: 0.9 });
    if (id === 'whistler') this.tone(o, { t: 0.04, d: 0.6, f: 900, f1: 1700, g: 0.16, a: 0.08 });
    if (id === 'lever' && mine) this.clack(0.2);
  }
  clack(t = 0, x, y) {
    const [v, p] = this.at(x, y);
    const o = this.chain(0.24 * v, p);
    this.hiss(o, { t, d: 0.03, f: 2600, type: 'bandpass', q: 3 });
    this.hiss(o, { t: t + 0.07, d: 0.04, f: 1700, type: 'bandpass', q: 3 });
  }
  play(name, x, y, k = 1) {
    if (!this.ready(name, name === 'step' ? 0.05 : 0.03)) return;
    const [v, p] = this.at(x, y, name === 'boom' ? 60 : 26);
    if (v < 0.01) return;
    const o = this.chain(
      v * k * ({ boom: 1.25, step: 0.13, hit: 0.5, click: 0.3, ui: 0.28 }[name] ?? 0.45),
      p,
      name === 'boom' ? 0.7 : 0.1,
    );
    switch (name) {
      case 'boom':
        this.hiss(o, { d: 0.9, f: 1500, f1: 60, g: 1.2 });
        this.tone(o, { d: 0.6, f: 110, f1: 28, g: 1.1 });
        return this.hiss(o, { t: 0.05, d: 0.5, f: 3800, f1: 500, type: 'bandpass', g: 0.3 });
      case 'step':
        return this.hiss(o, { d: 0.06, f: 500 + random() * 300, g: 0.9 });
      case 'land':
        this.tone(o, { d: 0.1, f: 90, f1: 45, g: 0.6 });
        return this.hiss(o, { d: 0.12, f: 700, g: 0.6 });
      case 'hit': // on somebody else: a dry tick, so you know it landed
        this.tone(o, { d: 0.05, f: 1500, f1: 900, g: 0.5, type: 'triangle' });
        return this.hiss(o, { d: 0.05, f: 2600, type: 'bandpass', q: 2, g: 0.6 });
      case 'head':
        this.tone(o, { d: 0.22, f: 2100, g: 0.45, type: 'triangle' });
        return this.tone(o, { d: 0.16, f: 3150, g: 0.25 });
      case 'ouch':
        this.tone(o, { d: 0.14, f: 170, f1: 80, g: 0.9 });
        return this.hiss(o, { d: 0.09, f: 900, g: 0.6 });
      case 'down':
        this.tone(o, { d: 0.16, f: 520, f1: 390, g: 0.4, type: 'triangle' });
        return this.tone(o, { t: 0.1, d: 0.34, f: 780, g: 0.42, type: 'triangle' });
      case 'dead':
        return this.tone(o, { d: 0.7, f: 240, f1: 55, g: 0.7, type: 'triangle' });
      case 'take':
        return [0, 1, 2].forEach((i) => this.tone(o, { t: i * 0.055, d: 0.12, f: mtof(72 + [0, 4, 9][i]), g: 0.35, type: 'triangle' })); // prettier-ignore
      case 'gold':
        return [0, 1, 2, 3].forEach((i) =>
          this.tone(o, { t: i * 0.07, d: 0.3, f: mtof(76 + [0, 4, 7, 12][i]), g: 0.3 }),
        );
      case 'fuse':
        return this.hiss(o, { a: 0.02, d: 0.3, f: 4200, type: 'highpass', g: 0.3 });
      case 'bounce':
        return this.tone(o, { d: 0.05, f: 260 + random() * 90, f1: 150, g: 0.6 });
      case 'dry':
      case 'click':
        return this.hiss(o, { d: 0.02, f: 3000, type: 'bandpass', q: 4 });
      case 'reload':
        this.hiss(o, { d: 0.04, f: 2100, type: 'bandpass', q: 3 });
        return this.hiss(o, { t: 0.18, d: 0.05, f: 1300, type: 'bandpass', q: 3 });
      case 'ui':
        return this.tone(o, { d: 0.06, f: 620, f1: 470, g: 0.5, type: 'triangle' });
      case 'bell':
        return [1, 2.76, 5.4].forEach((m, i) =>
          this.tone(o, { d: 1.5 / (i + 1), f: 392 * m, g: 0.4 / (i + 1) }),
        );
      case 'count':
        return this.tone(o, { d: 0.12, f: 440, g: 0.5, type: 'triangle' });
    }
  }
  /** The rocket pack's roar: one loop, opened and closed. */
  steam() {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const b = c.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = 420;
    b.Q.value = 0.6;
    this.roar = c.createGain();
    this.roar.gain.value = 0;
    this.roarF = b;
    s.connect(b).connect(this.roar).connect(this.out);
    s.start();
  }
  jet(k, others) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.roar.gain.setTargetAtTime(k * 0.34 + others * 0.16, t, 0.045);
    this.roarF.frequency.setTargetAtTime(k ? 520 : 330, t, 0.08);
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
  whistle(m, t, d, g) {
    const c = this.ctx;
    const o = c.createOscillator();
    const l = c.createOscillator();
    const lg = c.createGain();
    const e = c.createGain();
    const f = mtof(m);
    o.frequency.setValueAtTime(f * 0.97, t);
    o.frequency.linearRampToValueAtTime(f, t + 0.05);
    l.frequency.value = 5.6;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.009, t + min(d, 0.35));
    l.connect(lg).connect(o.frequency);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + 0.045);
    e.gain.setValueAtTime(g, t + d * 0.75);
    e.gain.linearRampToValueAtTime(0, t + d);
    o.connect(e).connect(this.mus);
    const w = c.createGain();
    w.gain.value = 0.5;
    e.connect(w).connect(this.echo);
    for (const x of [o, l]) {
      x.start(t);
      x.stop(t + d + 0.05);
    }
  }
  /** what: 'menu' or 'fight' (busier), or null to stop. */
  band(what, seed = 3) {
    this.tune = what;
    if (!what) return clearInterval(this.bandT);
    let s = (seed * 7919 + 17) % 2147483647;
    const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const scale = [0, 3, 5, 7, 10, 12, 15];
    const line = () => {
      // four bars: a question and its answer; short notes lead to long ones
      const L = [];
      let k = 2 + ((r() * 3) | 0);
      for (let b = 0; b < 4; b++) {
        const cut = [[0, 6, 8], [0, 3, 6, 12], [2, 4, 8], [0, 4, 6, 8, 14]][(r() * 4) | 0]; // prettier-ignore
        cut.forEach((at, i) => {
          k = max(0, min(6, k + ((r() * 5) | 0) - 2));
          if (b === 3 && i === cut.length - 1) k = 0;
          L.push([b * 16 + at, scale[k], ((cut[i + 1] ?? 16) - at) * 0.9]);
        });
      }
      return L;
    };
    this.form = [line(), line(), line()];
    this.key = 50 + ((r() * 5) | 0);
    this.chords = [[0, 0, -2, 0, 3, -2, -4, 0], [0, -4, -2, 0, 0, 3, -2, 0], [0, 3, -2, -4, 0, -4, -2, 0]][(r() * 3) | 0]; // prettier-ignore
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
    const six = 60 / (hot ? 138 : 104) / 4;
    while (this.nextT < c.currentTime + 0.28) {
      const p = this.pos % 16;
      const bar = (this.pos / 16) | 0;
      const ch = this.chords[(bar >> 1) % 8];
      const root = this.key + ch;
      const t = this.nextT;
      // the gallop: long, short short
      if (p % 4 === 0) this.string(root - 12, t, 0.5, hot);
      if (p % 4 === 2 || p % 4 === 3) this.string(root + (p % 8 > 4 ? 7 : 0), t, 0.24, true);
      if (p === 4 || p === 12)
        for (const [i, n] of [0, 7, 12, 15].entries()) this.string(root + n, t + i * 0.011, 0.17);
      if (hot && (p === 0 || p === 10)) this.drum(t, 95, 0.55);
      if (hot && (p === 4 || p === 12)) this.snap(t, 0.2);
      if (p % 2 === 0) this.snap(t, p % 4 === 2 ? 0.05 : 0.022);
      const verse = (bar >> 2) % 8;
      const L = verse === 0 || verse === 1 || verse === 4 ? this.form[0] : verse === 2 || verse === 5 ? this.form[1] : verse === 6 ? this.form[2] : null; // prettier-ignore
      if (L) for (const [at, n, d] of L) if (at === this.pos % 64) this.whistle(this.key + 24 + n, t, d * six, hot ? 0.075 : 0.1); // prettier-ignore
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
export { sin, exp, PI };
