// All sound is made on the spot with Web Audio: the wheel's rumble over the boards, squeaks, cheese plings, and a
// small tune on plucked strings. No sound files.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// the same little band plays everywhere, but each world has its own chords, scale and speed
// (kick: a soft drum, box: how much the music box plays, up: the strums)
const TUNES = {
  sky: {
    bpm: 116,
    chords: [
      [0, 4, 7],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
      [0, 4, 7],
      [4, 7, 11],
      [5, 9, 12],
      [7, 11, 17],
    ],
    scale: [0, 2, 4, 7, 9, 12, 14, 16, 19],
    root: 0,
  },
  jungle: {
    bpm: 122,
    chords: [
      [0, 3, 7],
      [0, 3, 7],
      [5, 8, 12],
      [3, 7, 10],
      [0, 3, 7],
      [10, 14, 17],
      [5, 8, 12],
      [7, 10, 14],
    ],
    scale: [0, 3, 5, 7, 10, 12, 15, 17, 19],
    root: -3,
    kick: 1,
    wood: 1,
  },
  snow: {
    bpm: 104,
    chords: [
      [0, 4, 7],
      [7, 11, 14],
      [9, 12, 16],
      [4, 7, 11],
      [5, 9, 12],
      [0, 4, 7],
      [2, 5, 9],
      [7, 11, 14],
    ],
    scale: [0, 2, 4, 7, 9, 12, 14, 16, 19],
    root: 5,
    box: 1,
  },
  sea: {
    bpm: 112,
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [0, 4, 7],
      [7, 11, 14],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
      [0, 4, 7],
    ],
    scale: [0, 2, 4, 7, 9, 12, 14, 16, 19],
    root: 2,
    kick: 1,
  },
  desert: {
    bpm: 118,
    chords: [
      [0, 4, 7],
      [1, 5, 8],
      [0, 4, 7],
      [10, 13, 17],
      [0, 4, 7],
      [1, 5, 8],
      [5, 8, 12],
      [1, 5, 8],
    ],
    scale: [0, 1, 4, 5, 7, 8, 10, 12, 13],
    root: 4,
    kick: 1,
  },
  lava: {
    bpm: 128,
    chords: [
      [0, 3, 7],
      [8, 12, 15],
      [3, 7, 10],
      [10, 14, 17],
      [0, 3, 7],
      [8, 12, 15],
      [5, 8, 12],
      [7, 11, 14],
    ],
    scale: [0, 2, 3, 5, 7, 8, 11, 12, 14],
    root: -3,
    kick: 2,
  },
};
// what a wheel sounds like on it: [rumble, rattle, how high the rattle is]
const FLOORS = {
  wood: [0.42, 0.075, 560],
  cracker: [0.42, 0.13, 1500],
  stone: [0.5, 0.05, 900],
  ice: [0.16, 0.07, 3400],
  sand: [0.12, 0.17, 1900],
};

export class Sound {
  constructor(set) {
    this.set = set;
    this.ac = null;
    this.playing = false;
    const go = () => this.start();
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, go, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ac) return;
      document.hidden ? this.ac.suspend() : this.ac.resume();
    });
  }
  start() {
    if (this.ac) {
      if (this.ac.state !== 'running' && !document.hidden) this.ac.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = (this.ac = new AC());
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.connect(ac.destination);
    this.fx = ac.createGain();
    this.mu = ac.createGain();
    this.fx.connect(comp);
    this.mu.connect(comp);
    // a small room for the echo
    const len = ac.sampleRate * 1.3,
      ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
    }
    const rev = ac.createConvolver();
    rev.buffer = ir;
    this.wet = ac.createGain();
    this.wet.gain.value = 0.2;
    this.wet.connect(rev);
    rev.connect(comp);
    // noise, once, for everything rough
    const nb = (this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate));
    const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // the wheel: low rumble plus a woody rattle; and the wind
    const loop = (type, f, q) => {
      const s = ac.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      s.loopStart = Math.random();
      const fl = ac.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = ac.createGain();
      g.gain.value = 0;
      s.connect(fl).connect(g).connect(this.fx);
      s.start();
      return { s, fl, g };
    };
    this.rum = loop('lowpass', 130, 1.2);
    this.rat = loop('bandpass', 620, 1.6);
    this.wind = loop('bandpass', 420, 0.7);
    // what you hear of the world itself: something wide and low, and something bright
    this.wide = loop('lowpass', 300, 0.4);
    this.airy = loop('bandpass', 4200, 1.2);
    this.world ||= 'sky';
    this.call = ac.currentTime + 2;
    this.levels();
    this.next = ac.currentTime + 0.2;
    this.beat = 0;
    this.clock = setInterval(() => this.tune(), 90);
  }
  levels() {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.fx.gain.setTargetAtTime(this.set.sound * 0.9, t, 0.05);
    this.mu.gain.setTargetAtTime(this.set.music * 0.5, t, 0.1);
  }
  /** Every frame: how fast the wheel rolls on what, and how fast the air goes by. */
  roll(v, ground, kind = 'wood') {
    if (!this.ac) return;
    const t = this.ac.currentTime,
      k = ground ? clamp(Math.abs(v) / 8, 0, 1.7) : 0;
    const F = FLOORS[kind] || FLOORS.wood;
    this.rum.g.gain.setTargetAtTime(Math.pow(k, 1.2) * F[0], t, 0.04);
    this.rum.fl.frequency.setTargetAtTime(80 + k * 120, t, 0.05);
    this.rum.s.playbackRate.setTargetAtTime(0.5 + k * 0.5, t, 0.05);
    this.rat.g.gain.setTargetAtTime(k * k * F[1], t, 0.04);
    this.rat.fl.frequency.setTargetAtTime(F[2] + k * 260, t, 0.05);
    this.wind.g.gain.setTargetAtTime(clamp(Math.abs(v) / 14, 0, 1) ** 2 * 0.1 + (ground ? 0 : 0.03), t, 0.12);
    this.wind.fl.frequency.setTargetAtTime(330 + Math.abs(v) * 40, t, 0.15);
  }
  quiet() {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    for (const l of [this.rum, this.rat, this.wind]) l.g.gain.setTargetAtTime(0, t, 0.08);
  }
  /** Which world this is: it changes the birds, the sea, the wind and the tune. */
  place(world, sky) {
    this.world = world;
    this.wetDay = sky === 'monsoon';
  }
  /** Waves, wind, rumbling; and now and then somebody calls. Runs with the tune. */
  nature() {
    const ac = this.ac,
      t = ac.currentTime,
      w = this.playing ? this.world : 'sky';
    let a = 0,
      fa = 300,
      b = 0,
      fb = 4200;
    if (w === 'sea') {
      const s = Math.sin(t * 0.52) * 0.5 + 0.5,
        s2 = Math.sin(t * 0.33 + 2) * 0.5 + 0.5;
      a = 0.05 + 0.1 * s * s;
      fa = 420 + 500 * s;
      b = 0.004 + 0.018 * s2 * s2 * s2;
      fb = 3000 + 900 * s2;
    } else if (w === 'jungle') {
      a = this.wetDay ? 0.05 : 0.02;
      fa = 500;
      b = this.wetDay ? 0.045 : 0.012 * (0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 0.7));
      fb = this.wetDay ? 2600 : 5600;
    } else if (w === 'snow' || w === 'desert') {
      const s = Math.sin(t * 0.41) * 0.5 + Math.sin(t * 0.93 + 1) * 0.3 + 0.6;
      a = 0.03 + 0.03 * s;
      fa = 380 + 200 * s;
      b = 0.008 + 0.012 * Math.max(0, s - 0.5);
      fb = 900 + 700 * s;
    } else if (w === 'lava') {
      a = 0.13 + 0.05 * Math.sin(t * 0.7) * Math.sin(t * 0.23);
      fa = 110;
      b = 0.01;
      fb = 1500;
    }
    this.wide.g.gain.setTargetAtTime(a, t, 0.25);
    this.wide.fl.frequency.setTargetAtTime(fa, t, 0.25);
    this.airy.g.gain.setTargetAtTime(b, t, 0.2);
    this.airy.fl.frequency.setTargetAtTime(fb, t, 0.2);
    if (t < this.call) return;
    this.call = t + 1.4 + Math.random() * 4;
    if (this.set.sound < 0.02) return;
    const r = Math.random(),
      v = 0.012 + Math.random() * 0.026;
    if (w === 'jungle') {
      if (this.wetDay && r < 0.2) this.burst('lowpass', 140, 0.5, 2.6, 0.34, { a: 0.25, to: 60 });
      else if (r < 0.45)
        for (let i = 0, f = 1700 + r * 2600; i < 3 + r * 6; i++)
          this.tone(f, f * 1.35, 0.07, v, { at: i * 0.13, wet: true });
      else if (r < 0.75)
        for (let i = 0; i < 4; i++)
          this.tone(760 - i * 40, 980, 0.13, v * 0.9, { at: i * 0.21, wet: true, type: 'triangle' });
      else
        for (let i = 0; i < 6; i++)
          this.tone(420 + i * 45, 640 + i * 50, 0.09, v * 1.2, { at: i * 0.12, wet: true, type: 'triangle' });
    } else if (w === 'sea') {
      for (let i = 0, n = 2 + Math.floor(r * 3); i < n; i++)
        this.tone(1250 + r * 200, 780, 0.24, v, {
          at: i * 0.32,
          wet: true,
          type: 'sawtooth',
          vib: 24,
          vibAmt: 0.04,
        });
    } else if (w === 'desert') {
      if (r < 0.5) this.tone(2300, 1500, 1.1, v * 0.8, { wet: true, vib: 11, vibAmt: 0.03, a: 0.08 });
      else for (let i = 0; i < 9; i++) this.burst('highpass', 5200, 1, 0.025, v * 1.5, { at: i * 0.06 });
    } else if (w === 'snow') {
      if (r < 0.35) this.tone(1900, 1400, 0.9, v * 0.7, { wet: true, vib: 9, vibAmt: 0.03, a: 0.06 });
      else if (r < 0.6)
        for (let i = 0; i < 5; i++)
          this.tone(2090 + (i % 3) * 420, 2090 + (i % 3) * 420, 0.4, v * 0.35, { at: i * 0.17, wet: true });
    } else if (w === 'lava') {
      if (r < 0.4) this.burst('lowpass', 95, 0.7, 2.2, 0.55, { a: 0.3, to: 45 });
      else
        for (let i = 0; i < 3; i++)
          this.tone(90 + Math.random() * 60, 210 + Math.random() * 90, 0.09, v * 5, {
            at: i * 0.19 + Math.random() * 0.1,
          });
    }
  }
  env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  tone(f0, f1, dur, vol, o = {}) {
    const ac = this.ac;
    if (!ac) return;
    const t = ac.currentTime + (o.at || 0);
    const s = ac.createOscillator(),
      g = ac.createGain();
    s.type = o.type || 'sine';
    s.frequency.setValueAtTime(f0, t);
    s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (o.vib) {
      const l = ac.createOscillator(),
        lg = ac.createGain();
      l.frequency.value = o.vib;
      lg.gain.value = f0 * (o.vibAmt || 0.05);
      l.connect(lg).connect(s.frequency);
      l.start(t);
      l.stop(t + dur + 0.1);
    }
    this.env(g, t, o.a || 0.006, vol, dur);
    s.connect(g);
    g.connect(o.out || this.fx);
    if (o.wet) g.connect(this.wet);
    s.start(t);
    s.stop(t + dur + (o.a || 0.006) + 0.05);
  }
  burst(type, f, q, dur, vol, o = {}) {
    const ac = this.ac;
    if (!ac) return;
    const t = ac.currentTime + (o.at || 0);
    const s = ac.createBufferSource(),
      fl = ac.createBiquadFilter(),
      g = ac.createGain();
    s.buffer = this.noise;
    fl.type = type;
    fl.frequency.setValueAtTime(f, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    fl.Q.value = q;
    this.env(g, t, o.a || 0.003, vol, dur);
    s.connect(fl).connect(g).connect(this.fx);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.1);
  }
  /** A rat's voice: short, high, with a wobble. */
  squeak(hi = 1, dur = 0.09, vol = 0.12, at = 0) {
    const f = (1500 + Math.random() * 260) * hi;
    this.tone(f, f * 1.55, dur, vol, { type: 'triangle', vib: 38, vibAmt: 0.07, at, wet: true });
    this.tone(f * 2.02, f * 3, dur * 0.8, vol * 0.3, { at });
  }
  /** Air through a floppy tongue: a buzz and some hiss, chopped up by the flapping. */
  raspberry(at, dur, vol) {
    const ac = this.ac;
    const t = ac.currentTime + at;
    const out = ac.createGain(),
      flap = ac.createGain(),
      lfo = ac.createOscillator(),
      amt = ac.createGain();
    lfo.type = 'sawtooth';
    lfo.frequency.setValueAtTime(31, t);
    lfo.frequency.linearRampToValueAtTime(23, t + dur);
    amt.gain.value = 0.5;
    flap.gain.value = 0.5;
    lfo.connect(amt).connect(flap.gain);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    out.gain.setValueAtTime(vol, t + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const buzz = ac.createOscillator(),
      f1 = ac.createBiquadFilter(),
      f2 = ac.createBiquadFilter();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(250, t);
    buzz.frequency.linearRampToValueAtTime(330, t + dur * 0.3);
    buzz.frequency.linearRampToValueAtTime(175, t + dur);
    f1.type = f2.type = 'bandpass';
    f1.frequency.value = 760;
    f1.Q.value = 1.1;
    f2.frequency.value = 2300;
    f2.Q.value = 0.8;
    const air = ac.createBufferSource(),
      ag = ac.createGain();
    air.buffer = this.noise;
    ag.gain.value = 0.5;
    buzz.connect(f1).connect(flap);
    air.connect(f2).connect(ag).connect(flap);
    flap.connect(out);
    out.connect(this.fx);
    out.connect(this.wet);
    for (const s of [lfo, buzz]) s.start(t);
    air.start(t, Math.random());
    for (const s of [lfo, buzz, air]) s.stop(t + dur + 0.05);
  }
  knockWood(f, vol) {
    this.tone(f, f * 0.55, 0.12, vol, { type: 'triangle' });
    this.burst('bandpass', f * 4, 1.5, 0.05, vol * 0.8);
  }
  play(e, k = 1) {
    if (!this.ac || this.ac.state !== 'running') return;
    const vol = clamp(k, 0, 1);
    if (vol < 0.03) return;
    switch (e) {
      case 'jump':
        this.squeak(1, 0.075, 0.1 * vol);
        this.burst('bandpass', 500, 0.8, 0.12, 0.1 * vol, { to: 1400 });
        break;
      case 'land':
        this.knockWood(120, 0.42 * vol);
        this.burst('lowpass', 420, 0.8, 0.14, 0.4 * vol);
        break;
      case 'seam':
        this.burst('lowpass', 260, 2, 0.035, 0.16 * vol);
        break;
      case 'cheese': {
        const p = [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, this.run || 0)];
        const now = this.ac.currentTime;
        this.run = now - (this.lastC || 0) < 1.3 ? (this.run || 0) + 1 : 0;
        this.lastC = now;
        const f = 1046 * Math.pow(2, p / 12);
        this.tone(f, f, 0.24, 0.15 * vol, { wet: true });
        this.tone(f * 1.5, f * 1.5, 0.3, 0.09 * vol, { at: 0.055, wet: true });
        this.tone(f * 3, f * 3, 0.1, 0.03 * vol);
        break;
      }
      case 'dash':
        this.burst('bandpass', 380, 0.7, 0.34, 0.42 * vol, { to: 2200, a: 0.02 });
        this.squeak(1.15, 0.12, 0.09 * vol, 0.02);
        break;
      case 'boost':
        this.burst('bandpass', 300, 0.8, 0.6, 0.4 * vol, { to: 3200, a: 0.04 });
        this.tone(220, 880, 0.42, 0.12 * vol, { type: 'sawtooth' });
        break;
      case 'sponge':
        this.tone(130, 520, 0.3, 0.42 * vol, { type: 'sine', vib: 17, vibAmt: 0.1 });
        this.squeak(1.1, 0.16, 0.1 * vol, 0.06);
        break;
      case 'knock':
        this.knockWood(170, 0.6 * vol);
        this.burst('lowpass', 900, 0.7, 0.2, 0.5 * vol);
        this.squeak(1.25, 0.26, 0.16 * vol, 0.03);
        break;
      case 'bleh':
        // "eh", then a long wet raspberry, then it giggles
        this.squeak(0.8, 0.12, 0.12 * vol);
        this.raspberry(0.1, 0.95, 0.5 * vol);
        for (let i = 0; i < 4; i++) this.squeak(1.05 + (i % 2) * 0.16, 0.055, 0.085 * vol, 1.16 + i * 0.095);
        break;
      case 'cross':
        // a small, furious rat: chattering, then a huff
        for (let i = 0; i < 5; i++)
          this.tone(980 - i * 30, 620, 0.05, 0.12 * vol, {
            type: 'square',
            at: 0.08 + i * 0.075,
            vib: 60,
            vibAmt: 0.12,
          });
        this.squeak(0.72, 0.24, 0.13 * vol, 0.5);
        this.burst('bandpass', 900, 0.7, 0.34, 0.2 * vol, { at: 0.72, to: 420, a: 0.05 });
        break;
      case 'tip':
        this.squeak(1.05, 0.14, 0.12 * vol);
        this.squeak(0.9, 0.2, 0.12 * vol, 0.13);
        this.knockWood(95, 0.45 * vol);
        break;
      case 'up':
        this.tone(420, 760, 0.12, 0.1 * vol);
        this.knockWood(210, 0.2 * vol);
        break;
      case 'snap':
        this.burst('highpass', 2400, 0.7, 0.05, 0.8 * vol);
        this.tone(1900, 700, 0.16, 0.16 * vol, { type: 'square' });
        this.knockWood(260, 0.6 * vol);
        break;
      case 'bump':
        this.knockWood(230, 0.42 * vol);
        this.squeak(1.1, 0.07, 0.06 * vol);
        break;
      case 'rail':
        this.tone(180, 250, 0.16, 0.16 * vol, { type: 'triangle', vib: 26, vibAmt: 0.1 });
        break;
      case 'crack':
        for (let i = 0; i < 4; i++)
          this.burst('highpass', 1700 + Math.random() * 1500, 1, 0.03, 0.34 * vol, {
            at: i * 0.017 + Math.random() * 0.02,
          });
        break;
      case 'crumble':
        for (let i = 0; i < 8; i++)
          this.burst('bandpass', 900 + Math.random() * 1700, 1.4, 0.06, 0.3 * vol, {
            at: i * 0.035 + Math.random() * 0.03,
          });
        break;
      case 'fall':
        this.tone(1500, 260, 0.85, 0.13 * vol, { type: 'triangle', vib: 9, vibAmt: 0.05, wet: true });
        this.burst('lowpass', 700, 0.5, 0.8, 0.25 * vol, { to: 160, a: 0.3 });
        break;
      case 'splash':
        this.burst('lowpass', 1500, 0.6, 0.75, 0.7 * vol, { to: 320, a: 0.006 });
        this.burst('bandpass', 3200, 0.8, 0.5, 0.3 * vol, { at: 0.05, to: 1300, a: 0.03 });
        for (let i = 0; i < 5; i++)
          this.tone(260 + Math.random() * 300, 700 + Math.random() * 500, 0.07, 0.1 * vol, {
            at: 0.22 + i * 0.08 + Math.random() * 0.04,
          });
        break;
      case 'plop':
        this.burst('bandpass', 1300, 0.7, 0.34, 0.35 * vol, { to: 500, a: 0.01 });
        break;
      case 'sizzle':
        this.burst('lowpass', 420, 0.7, 0.4, 0.6 * vol, { to: 120 });
        this.burst('highpass', 3000, 0.6, 1.1, 0.42 * vol, { a: 0.05, to: 6500 });
        this.squeak(1.4, 0.3, 0.12 * vol, 0.02);
        break;
      case 'poof':
        this.burst('lowpass', 900, 0.5, 0.42, 0.55 * vol, { to: 200, a: 0.015 });
        break;
      case 'spout':
        this.burst('bandpass', 700, 0.6, 1.0, 0.3 * vol, { a: 0.12, to: 2200 });
        break;
      case 'fire':
        this.burst('lowpass', 260, 0.6, 1.1, 0.7 * vol, { a: 0.1, to: 900 });
        this.burst('bandpass', 1500, 0.6, 0.8, 0.16 * vol, { a: 0.1, to: 600 });
        break;
      case 'gust':
        this.burst('bandpass', 420, 1.6, 1.5, 0.5 * vol, { a: 0.45, to: 1000 });
        break;
      case 'spawn':
        this.tone(520, 1040, 0.16, 0.09 * vol, { wet: true });
        break;
      case 'cp':
        [784, 988, 1175].forEach((f, i) =>
          this.tone(f, f, 0.3, 0.14 * vol, { at: i * 0.075, wet: true, type: 'triangle' }),
        );
        break;
      case 'count':
        this.tone(523, 523, 0.18, 0.24 * vol, { type: 'triangle', wet: true });
        break;
      case 'go':
        [784, 1046, 1568].forEach((f) => this.tone(f, f, 0.5, 0.13 * vol, { type: 'triangle', wet: true }));
        break;
      case 'win':
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => {
          this.tone(f, f, 0.34, 0.16 * vol, { at: i * 0.115, type: 'triangle', wet: true });
          this.tone(f * 2, f * 2, 0.26, 0.05 * vol, { at: i * 0.115, wet: true });
        });
        this.squeak(1.1, 0.1, 0.12 * vol, 0.9);
        this.squeak(1.25, 0.14, 0.12 * vol, 1.04);
        break;
      case 'lose':
        [523, 466, 392].forEach((f, i) =>
          this.tone(f, f * 0.98, 0.36, 0.14 * vol, { at: i * 0.2, type: 'triangle', wet: true }),
        );
        break;
      case 'star':
        this.tone(1318, 1318, 0.4, 0.15 * vol, { wet: true });
        this.tone(1976, 1976, 0.5, 0.09 * vol, { at: 0.07, wet: true });
        break;
      case 'click':
        this.tone(640, 420, 0.05, 0.14 * vol, { type: 'triangle' });
        this.burst('bandpass', 1500, 2, 0.02, 0.12 * vol);
        break;
    }
  }

  // ---- the tune: four bars of ukulele, a bass and a music box that wanders over the chord
  pluck(f, at, vol, dur) {
    const ac = this.ac,
      s = ac.createOscillator(),
      s2 = ac.createOscillator(),
      g = ac.createGain(),
      fl = ac.createBiquadFilter();
    s.type = 'triangle';
    s2.type = 'sawtooth';
    s.frequency.value = f;
    s2.frequency.value = f * 1.002;
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(f * 7, at);
    fl.frequency.exponentialRampToValueAtTime(f * 1.6, at + dur * 0.5);
    const g2 = ac.createGain();
    g2.gain.value = 0.22;
    s.connect(fl);
    s2.connect(g2).connect(fl);
    fl.connect(g);
    g.connect(this.mu);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    for (const o of [s, s2]) {
      o.start(at);
      o.stop(at + dur + 0.05);
    }
  }
  bell(f, at, vol) {
    const ac = this.ac;
    for (const [m, v, d] of [
      [1, 1, 0.9],
      [2.76, 0.35, 0.4],
      [5.4, 0.12, 0.18],
    ]) {
      const s = ac.createOscillator(),
        g = ac.createGain();
      s.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol * v, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      s.connect(g);
      g.connect(this.mu);
      g.connect(this.wet);
      s.start(at);
      s.stop(at + d + 0.05);
    }
  }
  drum(at, vol) {
    const ac = this.ac,
      s = ac.createOscillator(),
      g = ac.createGain();
    s.frequency.setValueAtTime(130, at);
    s.frequency.exponentialRampToValueAtTime(48, at + 0.12);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    s.connect(g).connect(this.mu);
    s.start(at);
    s.stop(at + 0.22);
  }
  shake(at, vol) {
    const ac = this.ac,
      s = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = 6000;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    s.connect(f).connect(g).connect(this.mu);
    s.start(at, Math.random());
    s.stop(at + 0.08);
  }
  tune() {
    const ac = this.ac;
    if (!ac || ac.state !== 'running') return;
    this.nature();
    if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
    const T = (this.playing && TUNES[this.world]) || TUNES.sky;
    const step = 60 / (this.playing ? T.bpm : 96) / 2; // quavers
    const CH = T.chords,
      SC = T.scale;
    while (this.next < ac.currentTime + 0.3) {
      const n = this.beat++,
        bar = Math.floor(n / 8),
        q = n % 8;
      const ch = CH[bar % 8];
      const at = this.next + (q % 2 ? step * 0.16 : 0); // a little swing
      const N = (s, o) => 261.63 * Math.pow(2, (s + T.root) / 12 + o);
      if (this.set.music > 0.01) {
        if (q === 0 || q === 4) this.pluck(N(ch[q ? 2 : 0], -2), at, 0.34, 0.5);
        if ([1, 2, 3, 5, 6, 7].includes(q) && !(q === 5 && bar % 2))
          ch.forEach((c, i) => this.pluck(N(c, 0), at + i * 0.011, q % 2 ? 0.085 : 0.12, 0.26));
        if (T.kick && (q === 0 || q === 4 || (T.kick > 1 && (q === 3 || q === 6))))
          this.drum(at, q % 4 ? 0.12 : 0.22);
        if (T.kick && q % 4 === 2) this.shake(at, 0.05);
        if (T.wood && (q === 3 || q === 6 || q === 7)) this.pluck(N(ch[q % 3], 1), at, 0.05, 0.12);
        if (T.box && q % 2 === 0) this.bell(N(ch[(q / 2) % 3], 1), at, 0.035);
        if (bar % 16 >= 4) {
          const r = Math.sin(bar * 12.9 + q * 7.7) * 43758.5;
          const p = r - Math.floor(r);
          if (p > (q % 2 ? 0.72 : 0.42)) {
            const base = ch[0] % 12;
            const near = SC.reduce((a, b) =>
              Math.abs(b - (base + p * 9)) < Math.abs(a - (base + p * 9)) ? b : a,
            );
            this.bell(N(q === 0 ? ch[Math.floor(p * 3)] : near, 1), at, 0.09);
          }
        }
      }
      this.next += step;
    }
  }
}
