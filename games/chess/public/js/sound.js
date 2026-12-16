// Sound effects made with the Web Audio API (no files to download), and vibration.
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
addEventListener('pointerdown', () => ctx(), { once: true });
addEventListener('keydown', () => ctx(), { once: true });

function tone(freq, dur, { type = 'sine', vol = 0.15, slide = 0, delay = 0 } = {}) {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(),
    g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

/** A short wooden knock: filtered noise plus a low body tone. */
function knock(vol = 0.5, pitch = 1, delay = 0) {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const len = Math.floor(a.sampleRate * 0.08);
  const buf = a.createBuffer(1, len, a.sampleRate),
    d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const s = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain();
  f.type = 'bandpass';
  f.frequency.value = 1100 * pitch;
  f.Q.value = 1.4;
  g.gain.value = vol;
  s.buffer = buf;
  s.connect(f).connect(g).connect(a.destination);
  s.start(t);
  tone(190 * pitch, 0.07, { type: 'sine', vol: vol * 0.35, delay });
}

export const sfx = {
  move() {
    knock(0.55, 1);
  },
  capture() {
    knock(0.7, 0.8);
    knock(0.45, 1.3, 0.04);
  },
  castle() {
    knock(0.5, 1);
    knock(0.5, 1.1, 0.12);
  },
  check() {
    knock(0.55, 1);
    tone(880, 0.12, { type: 'triangle', vol: 0.09, delay: 0.03 });
    tone(1175, 0.16, { type: 'triangle', vol: 0.08, delay: 0.1 });
  },
  promote() {
    knock(0.5, 1);
    [784, 988, 1319].forEach((f, i) =>
      tone(f, 0.13, { type: 'triangle', vol: 0.08, delay: 0.05 + i * 0.06 }),
    );
  },
  select() {
    tone(620, 0.04, { type: 'triangle', vol: 0.05 });
  },
  illegal() {
    tone(220, 0.14, { type: 'square', vol: 0.05, slide: -40 });
  },
  start() {
    tone(523, 0.12, { type: 'triangle', vol: 0.09 });
    tone(784, 0.18, { type: 'triangle', vol: 0.09, delay: 0.1 });
  },
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      tone(f, 0.24, { type: 'triangle', vol: 0.11, delay: i * 0.1 }),
    );
  },
  lose() {
    [440, 392, 330, 262].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.1, delay: i * 0.15 }));
  },
  draw() {
    [523, 523, 659].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.09, delay: i * 0.12 }));
  },
  tick() {
    tone(1500, 0.03, { type: 'square', vol: 0.04 });
  },
  notify() {
    tone(988, 0.1, { vol: 0.09 });
    tone(1319, 0.14, { vol: 0.08, delay: 0.09 });
  },
};

export function buzz(ms) {
  // phones only allow vibration after the player has tapped the page
  if (save.settings.vib && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false)
    navigator.vibrate(ms);
}
