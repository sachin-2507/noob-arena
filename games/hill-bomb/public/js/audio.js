// Every sound is made here, from noise and a few tones: urethane on tarmac, air in the ears, wheels let go sideways.
import { clamp, sm } from './road.js';

let ctx = null;
let out = null;
let vol = 0.8;
let N = null;
let bed = null;
let quiet = true;

function noise(sec, brown) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  let l = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    l = brown ? (l + 0.03 * w) / 1.03 : w;
    d[i] = brown ? l * 5 : w;
  }
  // (no click where it starts again)
  const f = 2000;
  for (let i = 0; i < f; i++) d[i] = d[i] * (i / f) + d[d.length - f + i] * (1 - i / f);
  return b;
}
const gain = (v, to) => {
  const g = ctx.createGain();
  g.gain.value = v;
  g.connect(to);
  return g;
};
const filt = (type, f, q, to) => {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  b.connect(to);
  return b;
};
const loop = (buf, to, rate = 1) => {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.playbackRate.value = rate;
  s.connect(to);
  s.start(0, Math.random() * buf.duration * 0.9);
  return s;
};

export function unlock() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ctx = new A();
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = -14;
    c.ratio.value = 5;
    c.connect(ctx.destination);
    out = gain(vol, c);
    N = { white: noise(2.7), brown: noise(3.9, true) };
    build();
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
}
export function setVolume(v) {
  vol = v;
  if (out) out.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
}
export function sleep(on) {
  if (!ctx) return;
  if (on) ctx.suspend();
  else ctx.resume();
}

function build() {
  const ride = gain(0, out);
  const b = { ride };
  // wheels: a low rumble and the hum above it
  b.rumble = gain(0, ride);
  b.rumbleF = filt('lowpass', 160, 0.6, b.rumble);
  loop(N.brown, b.rumbleF, 1.1);
  b.hum = gain(0, ride);
  b.humF = filt('bandpass', 700, 1.6, b.hum);
  b.humS = loop(N.white, b.humF, 0.8);
  // air
  b.wind = gain(0, ride);
  b.windF = filt('bandpass', 600, 0.5, b.wind);
  loop(N.white, b.windF, 0.6);
  b.flap = gain(0, ride);
  const ff = filt('lowpass', 420, 0.8, b.flap);
  loop(N.brown, ff, 2.6);
  // a slide: rough hiss with a howl in it
  b.skid = gain(0, ride);
  b.skidF = filt('bandpass', 1500, 1.1, b.skid);
  loop(N.white, b.skidF, 1);
  b.howl = gain(0, ride);
  b.howlF = filt('bandpass', 980, 14, b.howl);
  loop(N.white, b.howlF, 0.9);
  // gravel
  b.dirt = gain(0, ride);
  const df = filt('highpass', 900, 0.4, b.dirt);
  loop(N.white, df, 0.35);
  // the nearest car
  b.car = gain(0, ride);
  b.carP = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1, b.car);
  if (ctx.createStereoPanner) b.carP.connect(b.car);
  b.carF = filt('lowpass', 420, 0.7, b.carP);
  loop(N.brown, b.carF, 1.7);
  // the place
  b.place = gain(0, out);
  b.placeF = filt('lowpass', 520, 0.3, b.place);
  loop(N.white, b.placeF, 0.3);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.11;
  b.swell = gain(0.02, b.place.gain);
  lfo.connect(b.swell);
  lfo.start();
  bed = b;
}
const go = (p, v, t = 0.06) => p.setTargetAtTime(v, ctx.currentTime, t);

/** Every frame: o = { on, v, slide, tuck, off, down (on the ground), car: { d (metres), pan, v }, place }. */
export function hear(o) {
  if (!bed || ctx.state !== 'running') return;
  const b = bed;
  if (quiet === o.on) {
    quiet = !o.on;
    go(b.ride.gain, o.on ? 1 : 0, 0.15);
  }
  go(b.place.gain, o.place === 'sea' ? 0.05 : 0.026, 0.8);
  if (!o.on) return;
  const k = clamp(o.v / 30);
  const roll = o.down ? 0 : 1;
  go(b.rumble.gain, roll * (0.1 + k * 0.5) * (o.v > 0.5 ? 1 : 0));
  go(b.rumbleF.frequency, 110 + k * 330);
  go(b.hum.gain, roll * k * 0.05 * (1 - o.slide * 0.7));
  go(b.humF.frequency, 420 + k * 1150);
  go(b.wind.gain, 0.012 + k * k * (o.tuck ? 0.2 : 0.27));
  go(b.windF.frequency, 420 + k * 900 - o.tuck * 160);
  go(b.flap.gain, k * k * 0.4 * (1 - o.tuck * 0.7));
  const s = sm(0.35, 0.85, o.slide) * clamp(o.v / 9) * roll;
  go(b.skid.gain, s * 0.2, 0.035);
  go(b.skidF.frequency, 900 + o.v * 42, 0.09);
  go(b.howl.gain, s * 0.55, 0.05);
  go(b.howlF.frequency, 620 + o.v * 26 + Math.sin(ctx.currentTime * 31) * 26, 0.03);
  go(b.dirt.gain, o.off ? k * 0.32 + 0.05 : o.down ? clamp(o.v / 12) * 0.22 : 0);
  if (o.car) {
    go(b.car.gain, clamp(1 - o.car.d / 45) ** 2 * 1.15, 0.05);
    if (b.carP.pan) go(b.carP.pan, o.car.pan, 0.04);
    go(b.carF.frequency, 260 + clamp(1 - o.car.d / 30) * 700, 0.05);
  } else go(b.car.gain, 0, 0.2);
}

const live = () => ctx && ctx.state === 'running';
/** A burst of noise through a moving filter. */
function burst({
  t = 0,
  len = 0.3,
  f0 = 800,
  f1 = f0,
  q = 0.8,
  v = 0.3,
  type = 'bandpass',
  brown = false,
  pan = 0,
  soft = 0.005,
}) {
  const at = ctx.currentTime + t;
  const g = gain(0, out);
  let to = g;
  if (pan && ctx.createStereoPanner) {
    to = ctx.createStereoPanner();
    to.pan.value = pan;
    to.connect(g);
  }
  const f = filt(type, f0, q, to);
  f.frequency.setValueAtTime(f0, at);
  f.frequency.exponentialRampToValueAtTime(f1, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(v, at + soft);
  g.gain.exponentialRampToValueAtTime(0.0008, at + len);
  const s = loop(brown ? N.brown : N.white, f);
  s.stop(at + len + 0.05);
  s.onended = () => g.disconnect();
}
function tone({ t = 0, len = 0.2, f = 440, to = f, v = 0.1, type = 'sine', cut = 6000 }) {
  const at = ctx.currentTime + t;
  const g = gain(0, out);
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  o.frequency.exponentialRampToValueAtTime(to, at + len);
  o.connect(filt('lowpass', cut, 0.5, g));
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(v, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0006, at + len);
  o.start(at);
  o.stop(at + len + 0.03);
  o.onended = () => g.disconnect();
}

export const play = {
  points(mult) {
    if (!live()) return;
    const f = 520 * 2 ** ((mult - 1) / 6);
    tone({ f, len: 0.16, v: 0.07, type: 'triangle' });
    tone({ t: 0.07, f: f * 1.5, len: 0.3, v: 0.06, type: 'triangle' });
  },
  whoosh(side, k) {
    if (live())
      burst({ len: 0.42, f0: 1500, f1: 260, q: 0.6, v: 0.5 * k, pan: clamp(side, -1, 1) * 0.8, soft: 0.06 });
  },
  honk(pan) {
    if (!live()) return;
    for (const t of [0, 0.26])
      for (const f of [392, 494])
        tone({ t, f, len: t ? 0.55 : 0.2, v: 0.07, type: 'sawtooth', cut: 1700 + pan * 0 });
  },
  crash(hard) {
    if (!live()) return;
    burst({ len: 0.35, f0: 220, f1: 60, q: 0.5, v: 1.2, type: 'lowpass', brown: true });
    burst({ t: 0.02, len: 0.5, f0: 2400, f1: 500, v: 0.32 });
    for (const t of [0.16, 0.31, 0.52])
      burst({ t, len: 0.12, f0: 700, f1: 240, v: 0.3, brown: true, q: 0.4 });
    if (hard) {
      burst({ len: 0.25, f0: 900, f1: 200, v: 0.8, q: 2 });
      tone({ f: 150, to: 60, len: 0.3, v: 0.3, type: 'square', cut: 700 });
    }
  },
  bump() {
    if (live()) burst({ len: 0.14, f0: 300, f1: 120, v: 0.6, brown: true, type: 'lowpass' });
  },
  push() {
    if (live()) burst({ len: 0.2, f0: 500, f1: 900, v: 0.1, q: 0.7, soft: 0.05 });
  },
  tick(last) {
    if (live()) tone({ f: last ? 880 : 440, len: last ? 0.45 : 0.14, v: 0.1, type: 'triangle' });
  },
  tap() {
    if (live()) tone({ f: 340, to: 240, len: 0.06, v: 0.06, type: 'triangle' });
  },
  finish(place) {
    if (!live()) return;
    const n = place <= 1 ? [523, 659, 784, 1047] : place <= 3 ? [523, 659, 784] : [440, 523];
    n.forEach((f, i) => tone({ t: i * 0.11, f, len: 0.55, v: 0.09, type: 'triangle' }));
    for (let i = 0; i < 26; i++)
      burst({
        t: 0.1 + Math.random() * 1.6,
        len: 0.05,
        f0: 1200 + Math.random() * 1200,
        v: 0.05 + Math.random() * 0.05,
        q: 1.4,
      });
  },
};
