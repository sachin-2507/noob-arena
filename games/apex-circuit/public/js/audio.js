// Every sound is made here from numbers: engines out of single firing pulses that ring in their pipes, tyres, wind,
// gravel, kerbs, rain, the crowd. Nothing is loaded.
import { clamp, lerp, mulberry } from './track.js';

const TAU = Math.PI * 2;
// what the exhaust rings with, in Hz: [frequency, strength, how fast it dies]
const PIPE_ON = [
  [74, 1, 34],
  [148, 0.95, 46],
  [262, 0.85, 70],
  [430, 0.62, 95],
  [705, 0.46, 140],
  [1180, 0.3, 210],
  [1960, 0.17, 330],
  [3100, 0.085, 520],
];
const PIPE_OFF = [
  [68, 1, 30],
  [136, 0.8, 42],
  [240, 0.5, 70],
  [410, 0.24, 110],
  [760, 0.09, 180],
  [1500, 0.03, 300],
];
/** The engine turning at rpm, a loop of whole cycles. */
function engine(sr, rpm, on, seed) {
  const rnd = mulberry(seed);
  const cycle = 120 / rpm; // two turns: every cylinder once
  const n = Math.max(8, Math.round(1.1 / cycle));
  const len = Math.round(n * cycle * sr);
  const out = new Float32Array(len);
  const R = Math.round(0.085 * sr);
  const ring = [0, 1, 2].map((q) => {
    const a = new Float32Array(R);
    for (const [f, s, d] of on ? PIPE_ON : PIPE_OFF) {
      const w = (TAU * f * (1 + (q - 1) * 0.018)) / sr;
      for (let i = 0; i < R; i++) a[i] += s * Math.exp((-d * i) / sr) * Math.sin(w * i);
    }
    // the crack of the valve opening
    for (let i = 0; i < R; i++) a[i] += (rnd() * 2 - 1) * (on ? 0.5 : 0.14) * Math.exp((-i / sr) * 900);
    return a;
  });
  // eight cylinders that are not quite alike, and not evenly far from the end of the pipe
  const force = [1, 0.86, 1.06, 0.92, 0.84, 1.08, 0.95, 0.88];
  const late = [0, 0.05, -0.03, 0.02, 0.06, -0.04, 0.01, 0.04];
  for (let c = 0; c < n; c++)
    for (let k = 0; k < 8; k++) {
      const t = (c + (k + late[k] * 0.5) / 8 + (rnd() - 0.5) * 0.002) * cycle;
      const v = force[k] * (1 + (rnd() - 0.5) * (on ? 0.12 : 0.4));
      const a = ring[k % 3];
      let i = Math.round(t * sr);
      for (let j = 0; j < R; j++) out[(((i + j) % len) + len) % len] += a[j] * v;
      i = 0;
    }
  // breath in the pipes
  let b = 0;
  let most = 0;
  let mean = 0;
  for (let i = 0; i < len; i++) mean += out[i] / len;
  for (let i = 0; i < len; i++) {
    b += (rnd() * 2 - 1 - b) * 0.22;
    out[i] = Math.tanh((out[i] - mean) * (on ? 0.62 : 0.42)) + b * (on ? 0.07 : 0.03);
    most = Math.max(most, Math.abs(out[i]));
  }
  for (let i = 0; i < len; i++) out[i] /= most;
  return out;
}
/** Noise that loops without a seam; f shapes it: (white, i) => sample. */
function noiseLoop(sr, sec, make) {
  const n = Math.round(sr * sec);
  const x = Math.round(sr * 0.25);
  const a = new Float32Array(n + x);
  const f = make();
  for (let i = 0; i < n + x; i++) a[i] = f(i);
  const out = a.slice(0, n);
  for (let i = 0; i < x; i++) {
    const t = i / x;
    out[i] = a[i] * Math.sqrt(t) + a[n + i] * Math.sqrt(1 - t);
  }
  let most = 0;
  for (const v of out) most = Math.max(most, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] /= most || 1;
  return out;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.vol = 0.8;
    this.on = false;
  }
  /** Must be called from a click or key. */
  async wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let ctx;
    try {
      ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    const sr = ctx.sampleRate;
    const buf = (data) => {
      const b = ctx.createBuffer(1, data.length, sr);
      b.copyToChannel(data, 0);
      return b;
    };
    this.master = ctx.createGain();
    this.master.gain.value = this.vol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.world = ctx.createGain(); // all that belongs to the race: quiet when paused
    this.world.gain.value = 0;
    this.world.connect(this.master);
    const pause = () => new Promise((r) => setTimeout(r));

    /* ---------- engines ---------- */
    const rnd = mulberry(4);
    this.layers = [];
    this.own = ctx.createGain();
    this.own.gain.value = 0.55;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 5000;
    this.tone.Q.value = 0.4;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 190;
    body.gain.value = 5;
    body.Q.value = 0.8;
    this.body = body;
    this.tone.connect(body);
    body.connect(this.own);
    this.own.connect(this.world);
    const loops = {};
    for (const [rpm, isOn] of [
      [1700, 1],
      [3100, 1],
      [4900, 1],
      [7000, 1],
      [1900, 0],
      [4200, 0],
      [6700, 0],
    ]) {
      const b = buf(engine(sr, rpm, isOn, rpm + isOn));
      loops[`${rpm}${isOn}`] = b;
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(g);
      g.connect(this.tone);
      s.start(0, rnd() * b.duration);
      this.layers.push({ rpm, on: isOn, s, g: g.gain });
      await pause();
    }
    // straight-cut gears
    this.whine = ctx.createOscillator();
    this.whine.type = 'triangle';
    this.whineG = ctx.createGain();
    this.whineG.gain.value = 0;
    this.whine.connect(this.whineG);
    this.whineG.connect(this.world);
    this.whine.start();

    /* ---------- the others ---------- */
    this.voices = [];
    for (let i = 0; i < 4; i++) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const parts = ['31001', '49001', '42000'].map((k) => {
        const s = ctx.createBufferSource();
        s.buffer = loops[k];
        s.loop = true;
        const q = ctx.createGain();
        q.gain.value = 0;
        s.connect(q);
        q.connect(lp);
        s.start(0, rnd() * s.buffer.duration);
        return { s, g: q.gain, rpm: +k.slice(0, 4) };
      });
      lp.connect(g);
      if (pan) {
        g.connect(pan);
        pan.connect(this.world);
      } else g.connect(this.world);
      this.voices.push({ lp, g: g.gain, pan, parts, car: -1 });
    }

    /* ---------- beds of noise ---------- */
    const bed = (data, dest = this.world, type = null, freq = 1000, q = 0.7) => {
      const s = ctx.createBufferSource();
      s.buffer = buf(data);
      s.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      let f = null;
      if (type) {
        f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        s.connect(f);
        f.connect(g);
      } else s.connect(g);
      g.connect(dest);
      s.start(0, rnd() * s.buffer.duration);
      return { s, g: g.gain, f };
    };
    const white = () => () => rnd() * 2 - 1;
    const pink = () => {
      let [a, b, c] = [0, 0, 0];
      return () => {
        const w = rnd() * 2 - 1;
        a = 0.997 * a + w * 0.03;
        b = 0.96 * b + w * 0.1;
        c = 0.7 * c + w * 0.3;
        return a + b + c * 0.6;
      };
    };
    this.wind = bed(noiseLoop(sr, 3, pink), this.world, 'bandpass', 500, 0.5);
    this.road = bed(noiseLoop(sr, 2.4, pink), this.world, 'lowpass', 300);
    // tyres that slide: a chorus of slipping rubber blocks
    this.squeal = bed(
      noiseLoop(sr, 3.1, () => {
        const V = [610, 655, 890, 940, 1240, 1310].map((f, k) => ({
          f,
          p: rnd() * 9,
          w: rnd() * 9,
          a: [1, 0.8, 0.7, 0.55, 0.3, 0.25][k],
        }));
        let nz = 0;
        return (i) => {
          let y = 0;
          for (const v of V) {
            const vib =
              1 +
              0.016 * Math.sin((TAU * 5.3 * i) / sr + v.w) +
              0.02 * Math.sin((TAU * 1.7 * i) / sr + v.w * 3);
            v.p += (TAU * v.f * vib) / sr;
            y += v.a * (Math.sin(v.p) + 0.4 * Math.sin(v.p * 2) + 0.16 * Math.sin(v.p * 3));
          }
          nz += (rnd() * 2 - 1 - nz) * 0.4;
          return y * (0.75 + 0.25 * Math.sin((TAU * 23 * i) / sr)) * 0.3 + nz * 0.9;
        };
      }),
      this.world,
      'bandpass',
      950,
      0.45,
    );
    this.gravel = bed(
      noiseLoop(sr, 2.2, () => {
        let e = 0;
        let l = 0;
        return () => {
          if (rnd() < 900 / sr) e = 0.3 + rnd() * 0.7;
          e *= 0.992;
          l += ((rnd() * 2 - 1) * e - l) * 0.5;
          return l;
        };
      }),
    );
    // one rib of a kerb after another: a loop of twenty thuds, played faster as you go faster
    this.kerb = bed(
      noiseLoop(sr, 1, () => {
        let l = 0;
        return (i) => {
          const t = ((i / sr) * 20) % 1;
          l += ((rnd() * 2 - 1) * Math.exp(-t * 7) - l) * 0.12;
          return l * 0.8 + Math.sin(t * TAU * 1.5) * Math.exp(-t * 5) * 0.4;
        };
      }),
      this.world,
      'lowpass',
      900,
    );
    this.rain = bed(noiseLoop(sr, 3, white), this.world, 'highpass', 2600, 0.3);
    await pause();
    this.crowd = bed(
      noiseLoop(sr, 5, () => {
        // many throats: bands of noise that swell and fall on their own
        const B = Array.from({ length: 9 }, (_, k) => ({
          f: 330 + k * 170 + rnd() * 60,
          y1: 0,
          y2: 0,
          p: rnd() * 9,
          r: 0.3 + rnd() * 1.4,
        }));
        for (const b of B) {
          b.w = 2 * Math.cos((TAU * b.f) / sr) * 0.9925;
        }
        return (i) => {
          let y = 0;
          const w = rnd() * 2 - 1;
          for (const b of B) {
            const v = w + b.w * b.y1 - 0.985 * b.y2;
            b.y2 = b.y1;
            b.y1 = v;
            y += v * (0.6 + 0.4 * Math.sin(b.p + (TAU * b.r * i) / sr));
          }
          return y;
        };
      }),
    );
    this.white = buf(noiseLoop(sr, 1, white));
    this.thud = buf(noiseLoop(sr, 1, pink));
    this.on = true;
    this.setVol(this.vol);
    if (this.waiting) this.waiting();
  }
  setVol(v) {
    this.vol = v;
    if (this.master) this.master.gain.setTargetAtTime(v * v * 1.25, this.ctx.currentTime, 0.02);
  }
  /** Fades the race in or out (menus, pause). */
  play(on) {
    if (this.on) this.world.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? 0.12 : 0.06);
  }
  /**
   * me: { rpm, thr, speed, cut, squeal, surf [4], drive } of the car the camera is with; inside: in its cockpit;
   * others: [{ id, rpm, thr, dist, pan, rate }] nearest first; o: { wet, crowd 0..1, far: how far the camera is from me }.
   */
  frame(me, inside, others, o) {
    if (!this.on) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const to = (p, v, t = 0.03) => p.setTargetAtTime(v, now, t);
    const load = me.cut ? 0.1 : me.thr;
    const rpm = Math.max(700, me.rpm) * (me.rate || 1);
    /* between two loops, by ear: logarithmically */
    for (const isOn of [1, 0]) {
      const L = this.layers.filter((l) => l.on === isOn);
      const share = isOn ? Math.sqrt(load) : Math.sqrt(1 - load) * 0.62;
      L.forEach((l, i) => {
        const lo = i ? Math.log2(L[i - 1].rpm) : -9;
        const hi = i < L.length - 1 ? Math.log2(L[i + 1].rpm) : 99;
        const x = Math.log2(rpm);
        const c = Math.log2(l.rpm);
        const k =
          x < c
            ? lo < 0
              ? 1
              : clamp((x - lo) / (c - lo), 0, 1)
            : hi > 90
              ? 1
              : clamp((hi - x) / (hi - c), 0, 1);
        to(l.g, Math.sin((k * Math.PI) / 2) * share, 0.02);
        to(l.s.playbackRate, rpm / l.rpm, 0.012);
      });
    }
    const fall = 1 / (1 + ((o.far || 0) / 16) ** 1.4);
    to(this.own.gain, (inside ? 0.62 : 0.5) * (0.55 + 0.45 * clamp(rpm / 7500, 0, 1)) * fall, 0.03);
    to(
      this.tone.frequency,
      (inside ? 2300 : 3600) + load * (inside ? 3200 : 8000) - Math.min(2500, (o.far || 0) * 22),
      0.04,
    );
    to(this.body.gain, inside ? 9 : 4, 0.1);
    to(this.whine.frequency, 60 + me.speed * 10.6, 0.03);
    to(
      this.whineG.gain,
      (inside ? 0.035 : 0.006) * clamp(me.speed / 30, 0, 1) * (0.4 + 0.6 * load) * fall,
      0.05,
    );
    /* what rushes past */
    const v = me.speed;
    to(this.wind.g, clamp((v / 75) ** 2, 0, 1) * (inside ? 0.3 : 0.42) * fall, 0.08);
    to(this.wind.f.frequency, 300 + v * 11, 0.1);
    let [hard, gravel, grass, kerb] = [0, 0, 0, 0];
    for (const s of me.surf) {
      if (s === 3) gravel++;
      else if (s === 2) grass++;
      else if (s === 1) kerb++;
      else hard++;
    }
    const go = clamp(v / 40, 0, 1.3);
    to(this.road.g, (hard / 4) * go * (inside ? 0.6 : 0.34) * fall + (grass / 4) * go * 0.7 * fall, 0.06);
    to(this.road.f.frequency, grass > 1 ? 210 : 260 + v * 9, 0.08);
    to(this.gravel.g, (gravel / 4) * clamp(v / 14, 0, 1) * 1.1 * fall + (grass / 4) * go * 0.16 * fall, 0.04);
    to(this.gravel.s.playbackRate, 0.7 + v / 45, 0.05);
    to(this.kerb.g, Math.min(1, kerb / 2) * clamp(v / 18, 0, 1) * 0.95 * fall, 0.02);
    to(this.kerb.s.playbackRate, clamp(v / 0.3 / 20, 0.2, 9) * 0.42, 0.02);
    const sq = clamp(me.squeal, 0, 1) * clamp(v / 9, 0, 1) * (o.wet ? 0.12 : 1);
    to(this.squeal.g, sq * 0.36 * fall, 0.05);
    to(this.squeal.s.playbackRate, 0.8 + clamp(v / 60, 0, 1) * 0.22 + sq * 0.12, 0.08);
    to(this.rain.g, o.wet ? (inside ? 0.12 : 0.075) + clamp(v / 70, 0, 1) * 0.1 : 0, 0.2);
    to(this.crowd.g, clamp(o.crowd, 0, 1) * (inside ? 0.28 : 0.6), 0.25);
    /* the four nearest */
    this.voices.forEach((q) => {
      if (q.car >= 0 && !others.slice(0, 4).some((x) => x.id === q.car)) q.car = -1;
    });
    for (const x of others.slice(0, 4)) {
      let q = this.voices.find((y) => y.car === x.id);
      if (!q) {
        q = this.voices.find((y) => y.car < 0);
        if (!q) continue;
        q.car = x.id;
      }
      const near = 1 / (1 + (x.dist / 9) ** 1.5);
      to(q.g, near * (inside ? 0.55 : 0.95), 0.05);
      to(q.lp.frequency, clamp((inside ? 2600 : 9000) - x.dist * 45, 500, 12000), 0.06);
      if (q.pan) to(q.pan.pan, clamp(x.pan, -0.9, 0.9), 0.05);
      const r = x.rpm * x.rate;
      const u = clamp((Math.log2(r) - Math.log2(3100)) / (Math.log2(4900) - Math.log2(3100)), 0, 1);
      const [a, b, c] = q.parts;
      const s = Math.sqrt(x.thr);
      to(a.g, Math.cos((u * Math.PI) / 2) * (0.35 + 0.65 * s));
      to(b.g, Math.sin((u * Math.PI) / 2) * (0.25 + 0.75 * s));
      to(c.g, (1 - s) * 0.5);
      for (const p of q.parts) to(p.s.playbackRate, r / p.rpm, 0.02);
    }
    for (const q of this.voices) if (q.car < 0) to(q.g, 0, 0.12);
  }
  _shot(
    b,
    {
      type = 'lowpass',
      f0 = 1000,
      f1 = f0,
      q = 0.7,
      gain = 1,
      len = 0.3,
      rate = 1,
      delay = 0,
      pan = 0,
      dest = this.world,
    },
  ) {
    if (!this.on) return;
    const { ctx } = this;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f);
    f.connect(g);
    let end = g;
    if (pan && ctx.createStereoPanner) {
      end = ctx.createStereoPanner();
      end.pan.value = pan;
      g.connect(end);
    }
    end.connect(dest);
    s.start(t, Math.random() * 0.4);
    s.stop(t + len + 0.05);
  }
  /** A change of gear: the bang when it goes up, blips and crackle when it comes down. */
  shift(up, k = 1) {
    if (!this.on) return;
    this._shot(this.thud, { f0: 1500, f1: 220, gain: 0.85 * k, len: 0.1, rate: 1.3 });
    this._shot(this.white, { type: 'bandpass', f0: 2600, f1: 1500, gain: 0.14 * k, len: 0.03, q: 1.5 });
    if (!up)
      for (let i = 0; i < 3; i++) if (Math.random() < 0.6) this.pop(0.5 * k, 0.05 + Math.random() * 0.25);
  }
  /** Unburnt fuel that goes off in the pipe. */
  pop(k = 1, delay = 0) {
    this._shot(this.thud, {
      f0: 2400,
      f1: 260,
      gain: 0.8 * k,
      len: 0.07 + Math.random() * 0.05,
      rate: 0.9 + Math.random() * 0.7,
      delay,
    });
  }
  hit(v, pan = 0) {
    const k = clamp(v / 14, 0.08, 1);
    this._shot(this.thud, { f0: 700, f1: 70, gain: 1.6 * k, len: 0.34, rate: 0.7, pan });
    this._shot(this.white, { type: 'bandpass', f0: 2800, f1: 900, q: 0.8, gain: 0.5 * k, len: 0.22, pan });
    if (k > 0.35)
      for (let i = 0; i < 4; i++)
        this._shot(this.white, {
          type: 'bandpass',
          f0: 1500 + Math.random() * 3500,
          q: 9,
          gain: 0.5 * k,
          len: 0.12 + Math.random() * 0.2,
          delay: Math.random() * 0.2,
          pan,
        });
  }
  scrape(k, pan = 0) {
    this._shot(this.white, {
      type: 'bandpass',
      f0: 1900 + Math.random() * 1600,
      q: 3,
      gain: 0.35 * k,
      len: 0.12,
      pan,
    });
  }
  tone_(f, len, gain, type = 'sine', delay = 0) {
    if (!this.on) return;
    const { ctx } = this;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.setValueAtTime(gain, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  light() {
    this.tone_(620, 0.16, 0.12, 'triangle');
  }
  go() {
    this.tone_(930, 0.5, 0.15, 'triangle');
  }
  ui() {
    this.tone_(1250, 0.04, 0.05, 'triangle');
  }
  good() {
    [660, 880, 1320].forEach((f, i) => this.tone_(f, 0.16, 0.08, 'triangle', i * 0.09));
  }
  bad() {
    [420, 330].forEach((f, i) => this.tone_(f, 0.16, 0.09, 'triangle', i * 0.12));
  }
}
export { lerp };
