// Everything you hear, made on the spot: the engine through the floor, the sea, steps, alarms.
let ctx = null;
let main = null;
let voice = null;
let noise = null;
const S = { vol: 0.8, voiceVol: 1 };
export const audio = () => ctx || start();
export const voiceOut = () => (audio(), voice);
function start() {
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  main = ctx.createGain();
  voice = ctx.createGain();
  const press = ctx.createDynamicsCompressor();
  press.threshold.value = -14;
  press.ratio.value = 5;
  main.connect(press).connect(ctx.destination);
  voice.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  volume(S.vol, S.voiceVol);
  beds();
  return ctx;
}
export function volume(v, w) {
  S.vol = v;
  S.voiceVol = w;
  if (!ctx) return;
  main.gain.setTargetAtTime(v * v, ctx.currentTime, 0.05);
  voice.gain.setTargetAtTime(w * 1.5, ctx.currentTime, 0.05);
}
export function wake() {
  if (audio().state !== 'running') ctx.resume().catch(() => {});
}
export function sleep(on) {
  if (!ctx) return;
  if (on) ctx.suspend().catch(() => {});
  else ctx.resume().catch(() => {});
}
const loop = (type, freq, q, gain = 0) => {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  s.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  s.connect(f).connect(g).connect(main);
  s.start(0, Math.random() * 2);
  return { f, g };
};
const bed = {};
function beds() {
  bed.sea = loop('lowpass', 420, 0.3);
  bed.rain = loop('highpass', 2600, 0.2);
  bed.wind = loop('bandpass', 380, 1.4);
  bed.air = loop('lowpass', 240, 0.4);
  // the engine: two low notes, beating slowly, with the thump of the pistons
  const g = ctx.createGain();
  g.gain.value = 0;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 160;
  for (const [hz, a, type] of [
    [41, 0.5, 'sawtooth'],
    [41.6, 0.4, 'triangle'],
    [82.5, 0.2, 'sawtooth'],
  ]) {
    // prettier-ignore
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    const k = ctx.createGain();
    k.gain.value = a;
    o.connect(k).connect(f);
    o.start();
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.2;
  const depth = ctx.createGain();
  depth.gain.value = 0.35;
  const trem = ctx.createGain();
  trem.gain.value = 0.7;
  lfo.connect(depth).connect(trem.gain);
  lfo.start();
  f.connect(trem).connect(g).connect(main);
  bed.engine = { g, f };
}
/** Where the listener is: out 0..1 open deck, deep 0..1 how near the engines, inside a duct. */
export function place(out, deep, duct = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const set = (p, v, k = 0.35) => p.setTargetAtTime(v, t, k);
  const gust = 0.6 + 0.4 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1);
  set(bed.sea.g.gain, 0.05 + out * 0.42);
  set(bed.sea.f.frequency, 180 + out * 520);
  set(bed.rain.g.gain, 0.002 + out * 0.075);
  set(bed.wind.g.gain, (0.01 + out * 0.2) * gust);
  set(bed.wind.f.frequency, 300 + gust * 240);
  set(bed.air.g.gain, duct ? 0.3 : 0.07 * (1 - out));
  set(bed.engine.g.gain, 0.05 + deep * deep * 0.5);
  set(bed.engine.f.frequency, 90 + deep * 330);
}
/* ---------------- single sounds ---------------- */
let ear = { x: 0, y: 0, z: 0, r: 0 };
export const listen = (x, y, z, r) => (ear = { x, y, z, r });
/** Loudness and side of something at p (none: right here). */
function spot(p, reach) {
  if (!p) return [1, 0];
  const [dx, dz] = [p.x - ear.x, p.z - ear.z];
  const d = Math.hypot(dx, dz, (p.y - ear.y) * 2.2);
  if (d > reach) return [0, 0];
  // (r is the way the listener looks: 0 is +z)
  const side = d > 0.4 ? (-dx * Math.cos(ear.r) + dz * Math.sin(ear.r)) / Math.max(1, d) : 0;
  return [(1 - d / reach) ** 1.6, Math.max(-0.85, Math.min(0.85, side))];
}
function out(gain, p, reach = 16) {
  const [k, pan] = spot(p, reach);
  if (k * gain < 0.002) return null;
  const g = ctx.createGain();
  g.gain.value = k * gain;
  if (ctx.createStereoPanner && pan) {
    const s = ctx.createStereoPanner();
    s.pan.value = pan;
    g.connect(s).connect(main);
  } else g.connect(main);
  return g;
}
function hiss(to, { t = 0, len = 0.1, type = 'bandpass', f = 1000, f2 = f, q = 1, a = 0.002, g = 1 }) {
  const at = ctx.currentTime + t;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.Q.value = q;
  b.frequency.setValueAtTime(f, at);
  b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), at + len);
  const e = ctx.createGain();
  e.gain.setValueAtTime(0.0001, at);
  e.gain.exponentialRampToValueAtTime(g, at + a);
  e.gain.exponentialRampToValueAtTime(0.0001, at + len);
  s.connect(b).connect(e).connect(to);
  s.start(at, Math.random() * 2, len + 0.05);
}
function tone(to, { t = 0, len = 0.2, f = 440, f2 = f, type = 'sine', a = 0.004, g = 0.5 }) {
  const at = ctx.currentTime + t;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), at + len);
  const e = ctx.createGain();
  e.gain.setValueAtTime(0.0001, at);
  e.gain.exponentialRampToValueAtTime(g, at + a);
  e.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(e).connect(to);
  o.start(at);
  o.stop(at + len + 0.02);
}
const bellAt = (o, f, t = 0, g = 0.4, len = 2.6) => {
  for (const [k, a, l] of [[1, 1, 1], [2.02, 0.5, 0.7], [2.98, 0.35, 0.5], [4.2, 0.2, 0.32], [5.4, 0.12, 0.2]]) tone(o, { t, f: f * k, g: g * a, len: len * l }); // prettier-ignore
};
const FX = {
  step(o, floor) {
    const k = 0.85 + Math.random() * 0.3;
    if (floor === 'metal') {
      tone(o, { f: 190 * k, f2: 120, len: 0.09, type: 'triangle', g: 0.35 });
      hiss(o, { f: 1500 * k, len: 0.07, q: 3, g: 0.5 });
    } else if (floor === 'soft') hiss(o, { f: 260 * k, len: 0.09, type: 'lowpass', g: 0.8 });
    else if (floor === 'tile') hiss(o, { f: 1900 * k, len: 0.045, q: 1.2, g: 0.55 });
    else {
      tone(o, { f: 130 * k, f2: 80, len: 0.08, g: 0.6 });
      hiss(o, { f: 700 * k, len: 0.05, q: 1, g: 0.35 });
    }
  },
  click: (o) => hiss(o, { f: 2400, len: 0.03, q: 2, g: 0.5 }),
  tick: (o) => tone(o, { f: 900, f2: 700, len: 0.05, type: 'triangle', g: 0.3 }),
  good(o) {
    tone(o, { f: 660, len: 0.16, type: 'triangle', g: 0.35 });
    tone(o, { t: 0.09, f: 990, len: 0.28, type: 'triangle', g: 0.35 });
  },
  bad: (o) => tone(o, { f: 170, f2: 110, len: 0.22, type: 'sawtooth', g: 0.25 }),
  clank(o) {
    for (const f of [310, 470, 810])
      tone(o, { f: f * (0.95 + Math.random() * 0.1), len: 0.32, type: 'square', g: 0.09 });
    hiss(o, { f: 2100, len: 0.16, q: 2, g: 0.6 });
  },
  door(o) {
    hiss(o, { f: 380, f2: 900, len: 0.22, q: 1.4, g: 0.6 });
    tone(o, { t: 0.2, f: 92, f2: 50, len: 0.3, type: 'triangle', g: 0.9 });
    hiss(o, { t: 0.2, f: 900, len: 0.12, g: 0.8 });
  },
  kill(o) {
    hiss(o, { f: 3000, f2: 500, len: 0.14, g: 0.9 });
    tone(o, { t: 0.05, f: 120, f2: 42, len: 0.5, type: 'sine', g: 1.1 });
    hiss(o, { t: 0.45, f: 240, type: 'lowpass', len: 0.28, g: 1 });
  },
  sting(o) {
    for (const [f, t] of [[196, 0], [207.6, 0], [293.7, 0.02], [98, 0]]) tone(o, { t, f, f2: f * 0.97, len: 2.2, type: 'sawtooth', a: 0.02, g: 0.15 }); // prettier-ignore
    hiss(o, { f: 200, type: 'lowpass', len: 1.4, g: 0.6 });
  },
  bell(o) {
    for (let i = 0; i < 6; i++) bellAt(o, 784, i * 0.24, 0.32, 2.2);
  },
  toll: (o) => bellAt(o, 392, 0, 0.4, 3.4),
  alarm(o) {
    tone(o, { f: 440, f2: 620, len: 0.42, type: 'square', a: 0.03, g: 0.1 });
    tone(o, { t: 0.45, f: 440, f2: 330, len: 0.42, type: 'square', a: 0.03, g: 0.1 });
  },
  down: (o) => (tone(o, { f: 300, f2: 38, len: 1.5, type: 'sawtooth', g: 0.3 }), hiss(o, { f: 1200, f2: 60, len: 1.1, g: 0.5 })), // prettier-ignore
  up: (o) => (tone(o, { f: 50, f2: 240, len: 0.9, type: 'sawtooth', g: 0.24 }), FX.good(o)),
  splash(o) {
    hiss(o, { f: 900, f2: 260, type: 'lowpass', len: 1.6, a: 0.02, g: 1.3 });
    hiss(o, { t: 0.08, f: 3800, f2: 900, len: 1.1, q: 0.5, a: 0.03, g: 0.5 });
  },
  thunder(o) {
    hiss(o, { f: 130, f2: 55, type: 'lowpass', len: 4.2, a: 0.12, g: 1.5 });
    hiss(o, { t: 0.5, f: 210, f2: 60, type: 'lowpass', len: 2.6, a: 0.3, g: 0.9 });
  },
  horn(o) {
    for (const f of [110, 138.6, 164.8]) tone(o, { f, len: 2.6, type: 'sawtooth', a: 0.18, g: 0.14 });
  },
  water: (o) => hiss(o, { f: 700 + Math.random() * 500, len: 0.16, q: 2.4, g: 0.35 }),
  ratchet: (o) => (
    hiss(o, { f: 1300, len: 0.035, q: 4, g: 0.8 }),
    tone(o, { f: 220, len: 0.04, type: 'square', g: 0.1 })
  ),
  whirr: (o) => tone(o, { f: 210 + Math.random() * 30, len: 0.14, type: 'sawtooth', a: 0.03, g: 0.09 }),
  scan: (o) => tone(o, { f: 880, f2: 1320, len: 0.3, a: 0.05, g: 0.14 }),
  win(o) {
    [392, 523.3, 659.3, 784, 1046.5].forEach((f, i) =>
      tone(o, { t: i * 0.13, f, len: 0.9, type: 'triangle', g: 0.28 }),
    );
  },
  lose(o) {
    [311, 293.7, 233, 155.6].forEach((f, i) =>
      tone(o, { t: i * 0.24, f, len: 1.3, type: 'sawtooth', a: 0.03, g: 0.12 }),
    );
  },
  say: (o) => tone(o, { f: 520, f2: 640, len: 0.07, type: 'sine', g: 0.22 }),
  vote: (o) => (hiss(o, { f: 1600, len: 0.05, g: 0.7 }), tone(o, { f: 300, f2: 200, len: 0.1, g: 0.35 })),
};
export function fx(name, p = null, { gain = 0.5, reach = 16, arg } = {}) {
  if (!ctx || ctx.state !== 'running') return;
  const o = out(gain, p, reach);
  if (o) FX[name](o, arg);
}
