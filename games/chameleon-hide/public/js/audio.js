// Pure Web Audio API sound effects for Chameleon Hide (no external audio files).
let ctx = null;
let vol = 0.7;
let near = null; // { loud, pan } while a sound from somewhere in the room is started

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function setVolume(v) {
  vol = Math.max(0, Math.min(1, Number(v) || 0));
}

/** A sound from a place in the room: loud 0..1, pan -1 (left) to 1 (right). */
export function playAt(name, loud, pan = 0, ...args) {
  if (loud < 0.02) return;
  near = { loud: Math.min(1, loud), pan: Math.max(-1, Math.min(1, pan)) };
  try {
    sfx[name](...args);
  } finally {
    near = null;
  }
}
function out(node) {
  if (!near || !near.pan || !ctx.createStereoPanner) return node.connect(ctx.destination);
  const p = ctx.createStereoPanner();
  p.pan.value = near.pan;
  node.connect(p);
  p.connect(ctx.destination);
}
const level = (g) => g * vol * (near ? near.loud : 1);

function tone(freq, dur, { type = 'sine', endFreq = null, gain = 0.16, delay = 0 } = {}) {
  if (!ctx || vol <= 0.01) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0001, level(gain)), t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  out(g);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur = 0.08, gain = 0.08, filterFreq = 1800) {
  if (!ctx || vol <= 0.01) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.value = level(gain);
  src.connect(f);
  f.connect(g);
  out(g);
  src.start();
}

let lastBrush = 0;
export const sfx = {
  click() {
    tone(620, 0.06, { type: 'triangle', endFreq: 480, gain: 0.1 });
  },
  brush() {
    const now = performance.now();
    if (now - lastBrush < 55) return;
    lastBrush = now;
    noiseBurst(0.055, 0.05, 1400 + Math.random() * 900);
  },
  pick() {
    tone(520, 0.07, { type: 'sine', endFreq: 880, gain: 0.12 });
    tone(1040, 0.09, { type: 'sine', delay: 0.05, gain: 0.09 });
  },
  pose() {
    tone(300, 0.08, { type: 'triangle', endFreq: 420, gain: 0.12 });
  },
  catch() {
    tone(440, 0.12, { type: 'triangle', gain: 0.16 });
    tone(660, 0.14, { type: 'triangle', delay: 0.07, gain: 0.16 });
    tone(880, 0.24, { type: 'triangle', delay: 0.14, gain: 0.18 });
  },
  heartbeat(intensity = 0.5) {
    const g = 0.08 + intensity * 0.12;
    tone(68, 0.09, { type: 'sine', endFreq: 46, gain: g });
    tone(62, 0.11, { type: 'sine', endFreq: 40, gain: g * 0.78, delay: 0.18 });
  },
  countdown(n) {
    tone(n === 0 ? 880 : 440, n === 0 ? 0.35 : 0.12, { type: 'triangle', gain: 0.15 });
  },
  whistle() {
    tone(920, 0.13, { type: 'sine', endFreq: 1380, gain: 0.13 });
    tone(1280, 0.16, { type: 'sine', endFreq: 860, gain: 0.11, delay: 0.12 });
  },
  shotgun() {
    tone(150, 0.22, { type: 'sawtooth', endFreq: 38, gain: 0.22 });
    noiseBurst(0.16, 0.18, 950);
    noiseBurst(0.08, 0.11, 2900);
  },
  overlook() {
    tone(880, 0.08, { type: 'sine', endFreq: 1175, gain: 0.065 });
  },
  step() {
    noiseBurst(0.05, 0.07, 260 + Math.random() * 120);
  },
  alarm() {
    tone(1180, 0.12, { type: 'square', endFreq: 900, gain: 0.07 });
    tone(1180, 0.12, { type: 'square', endFreq: 900, gain: 0.07, delay: 0.16 });
  },
  jump() {
    tone(240, 0.12, { type: 'sine', endFreq: 420, gain: 0.07 });
  },
  like() {
    tone(784, 0.1, { type: 'sine', gain: 0.12 });
    tone(1175, 0.16, { type: 'sine', delay: 0.08, gain: 0.12 });
  },
  clone() {
    tone(380, 0.09, { type: 'triangle', endFreq: 660, gain: 0.12 });
  },
  ko() {
    tone(520, 0.12, { type: 'square', endFreq: 160, gain: 0.14 });
    noiseBurst(0.14, 0.12, 1800);
  },
  horn() {
    tone(196, 0.5, { type: 'sawtooth', endFreq: 192, gain: 0.12 });
    tone(294, 0.55, { type: 'sawtooth', delay: 0.04, gain: 0.1 });
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', delay: i * 0.1, gain: 0.16 }));
  },
};
