/* Sound effects, made with the Web Audio API (no sound files to download). */

let AC = null,
  master = null,
  noiseBuf = null,
  muted = store.get('muted', false);
function initAudio() {
  if (AC) {
    if (AC.state === 'suspended') AC.resume();
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  AC = new C();
  master = AC.createGain();
  master.gain.value = muted ? 0 : 0.55;
  const comp = AC.createDynamicsCompressor();
  master.connect(comp).connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function setMuted(m) {
  muted = m;
  store.set('muted', m);
  if (master) master.gain.value = m ? 0 : 0.55;
}
function tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay,
    o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.3, freq = 1200, q = 1, type = 'lowpass', delay = 0) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay,
    s = AC.createBufferSource(),
    f = AC.createBiquadFilter(),
    g = AC.createGain();
  s.buffer = noiseBuf;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}
const SFX = {
  swing: () => noise(0.12, 0.12, 2400, 0.7, 'bandpass'),
  hit: (big) => {
    noise(big ? 0.25 : 0.12, big ? 0.5 : 0.32, big ? 700 : 1400);
    tone('square', big ? 160 : 260, 50, big ? 0.2 : 0.1, big ? 0.25 : 0.15);
  },
  clank: () => {
    tone('square', 900, 600, 0.08, 0.12);
    tone('triangle', 1500, 1100, 0.12, 0.1);
  },
  block: () => {
    tone('triangle', 1800, 1200, 0.15, 0.15);
    noise(0.08, 0.15, 4000, 2, 'highpass');
  },
  boom: () => {
    noise(0.7, 0.6, 400);
    tone('sine', 120, 30, 0.6, 0.5);
  },
  slam: () => {
    noise(0.9, 0.7, 300);
    tone('sawtooth', 90, 25, 0.7, 0.35);
  },
  zap: () => {
    tone('sawtooth', 1400, 200, 0.25, 0.14);
    noise(0.2, 0.18, 5000, 3, 'highpass');
  },
  laser: () => tone('square', 1200, 300, 0.18, 0.08),
  jump: () => tone('sine', 300, 620, 0.14, 0.12),
  dodge: () => noise(0.18, 0.16, 1800, 0.8, 'bandpass'),
  hurt: () => {
    tone('square', 320, 120, 0.22, 0.18);
    noise(0.15, 0.2, 900);
  },
  pickup: () => {
    tone('sine', 700, 1300, 0.12, 0.15);
    tone('sine', 1000, 1800, 0.14, 0.12, 0.07);
  },
  dial: () => tone('triangle', 520, 900, 0.1, 0.12),
  tick: () => tone('square', 1300, 1300, 0.04, 0.06),
  morph: () => {
    tone('sawtooth', 200, 1600, 0.55, 0.16);
    tone('sine', 400, 2400, 0.6, 0.18, 0.05);
    noise(0.6, 0.3, 3000, 1, 'bandpass', 0.1);
    tone('triangle', 1600, 1600, 0.4, 0.12, 0.45);
  },
  unmorph: () => {
    tone('sawtooth', 1400, 150, 0.5, 0.14);
    noise(0.3, 0.2, 1500);
  },
  ready: () => {
    [660, 880, 1320].forEach((f, i) => tone('triangle', f, f, 0.14, 0.13, i * 0.08));
  },
  win: () => {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f * 1.01, 0.3, 0.16, i * 0.12));
  },
  lose: () => {
    [440, 370, 311, 220].forEach((f, i) => tone('triangle', f, f * 0.98, 0.35, 0.15, i * 0.18));
  },
  wave: () => {
    tone('sawtooth', 220, 440, 0.3, 0.12);
    tone('sawtooth', 330, 660, 0.3, 0.1, 0.15);
  },
  roar: () => {
    tone('sawtooth', 90, 45, 1.2, 0.3);
    noise(1.2, 0.35, 500, 2, 'bandpass');
  },
};
