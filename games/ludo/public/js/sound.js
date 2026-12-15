// Little sound effects, made on the fly with the Web Audio API (no sound files to download).
import { save } from './store.js';

let ac = null;
function ctx() {
  if (!save.settings.sound) return null;
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
// Browsers only allow sound after a tap, so unlock on the first one.
addEventListener('pointerdown', () => ctx(), { once: true });

function tone(freq, dur, { type = 'sine', vol = 0.18, slide = 0, delay = 0 } = {}) {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(),
    g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.12, delay = 0) {
  const a = ctx();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur),
    b = a.createBuffer(1, len, a.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource(),
    g = a.createGain(),
    f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 2400;
  s.buffer = b;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination);
  s.start(a.currentTime + delay);
}

export const sfx = {
  dice() {
    for (let i = 0; i < 5; i++) noise(0.05, 0.16, i * 0.08);
  },
  hop(i = 0) {
    tone(520 + i * 30, 0.07, { type: 'triangle', vol: 0.12 });
  },
  capture() {
    tone(660, 0.35, { type: 'square', vol: 0.1, slide: -520 });
    noise(0.15, 0.1);
  },
  home() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.08 }));
  },
  six() {
    tone(880, 0.12, { type: 'triangle', vol: 0.12 });
    tone(1320, 0.18, { type: 'triangle', vol: 0.1, delay: 0.08 });
  },
  turn() {
    tone(740, 0.1, { vol: 0.1 });
    tone(990, 0.14, { vol: 0.1, delay: 0.09 });
  },
  coin() {
    tone(1318, 0.08, { type: 'square', vol: 0.06 });
    tone(1760, 0.2, { type: 'square', vol: 0.06, delay: 0.07 });
  },
  win() {
    [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', delay: i * 0.11 }));
  },
  click() {
    tone(420, 0.05, { type: 'triangle', vol: 0.08 });
  },
};

export function buzz(ms) {
  if (save.settings.vib && navigator.vibrate) navigator.vibrate(ms);
}
