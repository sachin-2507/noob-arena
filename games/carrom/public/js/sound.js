// Carrom sounds made with the Web Audio API (no files to download), and vibration.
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
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}
function noise(dur, vol, freq, q = 1, delay = 0) {
  const a = ctx();
  if (!a) return;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate),
    d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.value = vol;
  s.buffer = buf;
  s.connect(f).connect(g).connect(a.destination);
  s.start(a.currentTime + delay);
}

let lastClack = 0;
export const sfx = {
  /** Coin on coin: a dry wooden click, louder for harder hits. */
  hit(v) {
    const now = performance.now();
    if (now - lastClack < 25) return;
    lastClack = now;
    const vol = Math.min(0.8, 0.07 + v / 2200);
    noise(0.025, vol, 2300, 3);
    tone(1500, 0.03, { type: 'triangle', vol: vol * 0.18 });
  },
  wall(v) {
    noise(0.06, Math.min(0.5, 0.05 + v / 3500), 380, 1);
    tone(140, 0.06, { vol: Math.min(0.12, v / 9000) });
  },
  pot() {
    noise(0.1, 0.3, 500, 0.8);
    tone(210, 0.16, { type: 'sine', vol: 0.16, slide: -90, delay: 0.03 });
  },
  strike(power) {
    noise(0.03, 0.25 + power * 0.5, 1200, 1.5);
    tone(700, 0.04, { type: 'triangle', vol: 0.05 + power * 0.08 });
  },
  slide() {
    noise(0.03, 0.05, 3000, 1);
  },
  foul() {
    tone(240, 0.22, { type: 'square', vol: 0.06, slide: -80 });
  },
  turn() {
    tone(740, 0.09, { vol: 0.07 });
    tone(988, 0.12, { vol: 0.07, delay: 0.08 });
  },
  tick() {
    tone(1400, 0.03, { type: 'square', vol: 0.035 });
  },
  click() {
    tone(600, 0.04, { type: 'triangle', vol: 0.05 });
  },
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      tone(f, 0.24, { type: 'triangle', vol: 0.11, delay: i * 0.1 }),
    );
  },
  lose() {
    [440, 392, 330, 262].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.1, delay: i * 0.15 }));
  },
};

export function buzz(ms) {
  // phones only allow vibration after the player has tapped the page
  if (save.settings.vib && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false)
    navigator.vibrate(ms);
}
