// Soft sound effects made with the Web Audio API (no files to download), and vibration.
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
// Browsers only allow sound after a tap or key press.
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
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

export const sfx = {
  tap() {
    tone(660, 0.05, { type: 'triangle', vol: 0.06 });
  },
  put() {
    tone(520, 0.09, { type: 'triangle', vol: 0.12, slide: 140 });
  },
  note() {
    tone(980, 0.04, { type: 'sine', vol: 0.06 });
  },
  erase() {
    tone(420, 0.08, { type: 'triangle', vol: 0.08, slide: -160 });
  },
  wrong() {
    tone(190, 0.22, { type: 'square', vol: 0.06, slide: -60 });
  },
  hint() {
    tone(784, 0.1, { vol: 0.1 });
    tone(1175, 0.16, { vol: 0.08, delay: 0.08 });
  },
  unit() {
    [659, 784, 988].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.09, delay: i * 0.06 }));
  },
  digit() {
    [880, 1109, 1319].forEach((f, i) => tone(f, 0.14, { type: 'sine', vol: 0.08, delay: i * 0.05 }));
  },
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      tone(f, 0.24, { type: 'triangle', vol: 0.11, delay: i * 0.1 }),
    );
  },
  lose() {
    [392, 330, 262].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.1, delay: i * 0.14 }));
  },
};

export function buzz(ms) {
  // phones only allow vibration after the player has tapped the page
  if (save.settings.vib && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false)
    navigator.vibrate(ms);
}
