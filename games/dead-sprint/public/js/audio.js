// Rich layered Web Audio API sound effects for Dead Sprint (zero external audio files).
let ctx = null;
let vol = 0.7;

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

function tone(freq, dur, { type = 'sine', endFreq = null, gain = 0.14, delay = 0 } = {}) {
  if (!ctx || vol <= 0.01) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain * vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur = 0.08, gain = 0.12, freq = 1400, type = 'bandpass', delay = 0) {
  if (!ctx || vol <= 0.01) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.35);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain * vol;
  src.connect(f);
  f.connect(g);
  g.connect(ctx.destination);
  src.start(ctx.currentTime + delay);
}

export const sfx = {
  click() {
    tone(680, 0.045, { type: 'triangle', endFreq: 520, gain: 0.08 });
  },
  swap() {
    tone(320, 0.06, { type: 'triangle', endFreq: 520, gain: 0.07 });
    noise(0.04, 0.05, 2400, 'highpass', 0.02);
  },
  smg() {
    tone(290 + Math.random() * 45, 0.055, { type: 'sawtooth', endFreq: 75, gain: 0.11 });
    noise(0.05, 0.11, 2200 + Math.random() * 350);
    tone(110, 0.04, { type: 'sine', endFreq: 52, gain: 0.1 });
  },
  shotgun() {
    tone(145, 0.22, { type: 'sawtooth', endFreq: 34, gain: 0.24 });
    noise(0.2, 0.24, 780, 'lowpass');
    noise(0.08, 0.14, 2800, 'bandpass');
    tone(420, 0.05, { type: 'triangle', endFreq: 260, delay: 0.18, gain: 0.05 });
  },
  rifle() {
    tone(220, 0.18, { type: 'sawtooth', endFreq: 48, gain: 0.2 });
    noise(0.14, 0.2, 3100, 'bandpass');
    tone(880, 0.09, { type: 'triangle', endFreq: 210, gain: 0.11 });
  },
  reload() {
    tone(420, 0.05, { type: 'square', endFreq: 310, gain: 0.07 });
    tone(560, 0.06, { type: 'triangle', delay: 0.16, endFreq: 760, gain: 0.08 });
    tone(820, 0.05, { type: 'triangle', delay: 0.28, endFreq: 960, gain: 0.06 });
  },
  hit(head = false) {
    if (head) {
      tone(1420, 0.075, { type: 'triangle', endFreq: 1980, gain: 0.13 });
      tone(980, 0.05, { type: 'sine', delay: 0.03, endFreq: 1520, gain: 0.08 });
    } else {
      tone(760, 0.045, { type: 'sine', endFreq: 520, gain: 0.08 });
    }
  },
  kill() {
    tone(520, 0.08, { type: 'triangle', endFreq: 780, gain: 0.1 });
    tone(780, 0.11, { type: 'triangle', delay: 0.05, endFreq: 1040, gain: 0.1 });
  },
  hurt() {
    tone(130, 0.16, { type: 'sawtooth', endFreq: 48, gain: 0.18 });
    noise(0.11, 0.14, 520, 'lowpass');
  },
  cryoThrow() {
    tone(460, 0.12, { type: 'sine', endFreq: 920, gain: 0.1 });
  },
  cryoBoom() {
    tone(720, 0.36, { type: 'sine', endFreq: 95, gain: 0.19 });
    noise(0.32, 0.18, 2900, 'highpass');
    tone(1540, 0.28, { type: 'triangle', endFreq: 860, delay: 0.04, gain: 0.1 });
  },
  boost() {
    tone(320, 0.26, { type: 'sine', endFreq: 1240, gain: 0.14 });
    tone(480, 0.22, { type: 'triangle', delay: 0.06, endFreq: 1480, gain: 0.1 });
  },
  explosion() {
    tone(110, 0.45, { type: 'sawtooth', endFreq: 28, gain: 0.3 });
    tone(68, 0.55, { type: 'sine', endFreq: 22, gain: 0.28 });
    noise(0.48, 0.28, 420, 'lowpass');
    noise(0.22, 0.16, 1900, 'bandpass', 0.03);
  },
  overcharge() {
    [440, 660, 880, 1175].forEach((f, i) =>
      tone(f, 0.14, { type: 'triangle', delay: i * 0.045, gain: 0.12 }),
    );
  },
  growl() {
    tone(115 + Math.random() * 35, 0.28, { type: 'sawtooth', endFreq: 68, gain: 0.09 });
    noise(0.22, 0.06, 460, 'bandpass');
  },
  claw() {
    noise(0.11, 0.15, 1600);
    tone(240, 0.12, { type: 'sawtooth', endFreq: 82, gain: 0.11 });
  },
  infect() {
    tone(180, 0.32, { type: 'sawtooth', endFreq: 68, gain: 0.18 });
    tone(270, 0.28, { type: 'square', endFreq: 92, delay: 0.05, gain: 0.12 });
  },
  alarm() {
    tone(880, 0.13, { type: 'square', endFreq: 660, gain: 0.085 });
    tone(880, 0.13, { type: 'square', endFreq: 660, delay: 0.2, gain: 0.085 });
  },
  beaconOnline() {
    [440, 554, 659, 880].forEach((f, i) => tone(f, 0.22, { type: 'triangle', delay: i * 0.07, gain: 0.13 }));
  },
  gateOpen() {
    [440, 554, 659, 880].forEach((f, i) => tone(f, 0.22, { type: 'triangle', delay: i * 0.07, gain: 0.13 }));
  },
  pickup() {
    tone(587, 0.08, { type: 'triangle', gain: 0.11 });
    tone(880, 0.11, { type: 'triangle', delay: 0.065, gain: 0.12 });
  },
  chopper(scale = 1) {
    noise(0.11, 0.065 * Math.max(0.2, Math.min(1, scale)), 210, 'lowpass');
  },
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      tone(f, 0.26, { type: 'triangle', delay: i * 0.09, gain: 0.15 }),
    );
  },
  lose() {
    [280, 220, 165, 110].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', delay: i * 0.12, gain: 0.12 }));
  },
};
