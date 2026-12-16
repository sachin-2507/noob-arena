/* Sound effects, made with the Web Audio API (no sound files to download). */

let AC = null,
  master = null,
  sfxBus = null,
  musicBus = null,
  ambBus = null,
  verbSend = null,
  noiseBuf = null,
  muted = store.get('muted', false) === true;
const SP = { pan: 0, vol: 1 }; // where the next sound comes from (set by sfxAt)
// A synthetic room: decaying stereo noise used as a reverb impulse, so sounds sit in the city square.
function makeImpulse(sec, decay) {
  const n = Math.floor(AC.sampleRate * sec),
    b = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
  }
  return b;
}
function initAudio() {
  if (AC) {
    if (AC.state === 'suspended') AC.resume();
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  AC = new C();
  master = AC.createGain();
  master.gain.value = muted ? 0 : 0.6;
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(AC.destination);
  sfxBus = AC.createGain();
  sfxBus.connect(master);
  musicBus = AC.createGain();
  musicBus.gain.value = 0.38 * SETTINGS.music;
  musicBus.connect(master);
  ambBus = AC.createGain();
  ambBus.gain.value = 0.5;
  ambBus.connect(master);
  const verb = AC.createConvolver();
  verb.buffer = makeImpulse(1.8, 3);
  verbSend = AC.createGain();
  verbSend.gain.value = 0.22;
  verbSend.connect(verb).connect(master);
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  startAmbience();
  if (typeof MUS !== 'undefined' && MUS.want) musicStart(MUS.want);
}
addEventListener('settings', () => {
  if (musicBus) musicBus.gain.value = 0.38 * SETTINGS.music;
});
function setMuted(m) {
  muted = m;
  store.set('muted', m);
  if (master) master.gain.value = m ? 0 : 0.6;
}
// The end of every sound effect: through a stereo panner (if positioned) into the effects bus and the reverb.
function sfxOut(node) {
  let n = node;
  if (SP.pan && AC.createStereoPanner) {
    const p = AC.createStereoPanner();
    p.pan.value = SP.pan;
    n = n.connect(p);
  }
  n.connect(sfxBus);
  n.connect(verbSend);
}
// Play fn's sounds as if they came from world position p (panned left/right, quieter when far away).
function sfxAt(p, fn) {
  if (!AC) return;
  const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
  const a = SP.pan,
    b = SP.vol;
  SP.pan = clamp(v.x / 10, -0.85, 0.85);
  SP.vol = clamp(1.25 - v.length() / 35, 0.12, 1);
  fn();
  SP.pan = a;
  SP.vol = b;
}
function tone(type, f0, f1, dur, vol = 0.3, delay = 0, out = sfxOut) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay,
    o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * SP.vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  out(o.connect(g));
  o.start(t);
  o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.3, freq = 1200, q = 1, type = 'lowpass', delay = 0, out = sfxOut) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay,
    s = AC.createBufferSource(),
    f = AC.createBiquadFilter(),
    g = AC.createGain();
  s.buffer = noiseBuf;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(vol * SP.vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  out(s.connect(f).connect(g));
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}
// A growl: a sawtooth through a wobbling low-pass filter.
function growl(f0, f1, dur, vol, cutoff = 700, wob = 18) {
  if (!AC || muted) return;
  const t = AC.currentTime,
    o = AC.createOscillator(),
    f = AC.createBiquadFilter(),
    g = AC.createGain(),
    lfo = AC.createOscillator(),
    lg = AC.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  f.Q.value = 6;
  lfo.frequency.value = wob;
  lg.gain.value = cutoff * 0.5;
  lfo.connect(lg).connect(f.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * SP.vol, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  sfxOut(o.connect(f).connect(g));
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
}

/* City ambience: a soft traffic rumble, the fountain, and now and then a distant horn or birds. */
function startAmbience() {
  const s = AC.createBufferSource(),
    f = AC.createBiquadFilter(),
    g = AC.createGain();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = 'lowpass';
  f.frequency.value = 260;
  g.gain.value = 0.09;
  s.connect(f).connect(g).connect(ambBus);
  s.start();
  const w = AC.createBufferSource(),
    wf = AC.createBiquadFilter(),
    wg = AC.createGain();
  w.buffer = noiseBuf;
  w.loop = true;
  w.playbackRate.value = 0.7;
  wf.type = 'bandpass';
  wf.frequency.value = 2600;
  wf.Q.value = 0.6;
  wg.gain.value = 0.025;
  w.connect(wf).connect(wg).connect(ambBus);
  w.start();
}
function ambienceTick(dt) {
  if (!AC || muted || Math.random() > dt * 0.12) return;
  const amb = (n) => n.connect(ambBus) && n.connect(verbSend);
  if (Math.random() < 0.5) {
    const f = rand(380, 470); // a far-off car horn
    tone('square', f, f, 0.25, 0.012, 0, amb);
    tone('square', f * 1.26, f * 1.26, 0.25, 0.01, 0, amb);
  } else
    for (let i = 0; i < 3; i++) {
      const f = rand(2800, 4200); // birds
      tone('sine', f, f * 1.3, 0.07, 0.02, i * 0.11, amb);
    }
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
  step: (form) => {
    if (form === 'boulderback') {
      tone('sine', 70, 35, 0.25, 0.35);
      noise(0.18, 0.18, 220);
    } else if (form === 'magmaw') {
      tone('sine', 95, 45, 0.16, 0.22);
      noise(0.12, 0.1, 500);
    } else if (form === 'zippit') noise(0.04, 0.05, 3500, 1, 'bandpass');
    else noise(0.06, 0.07, 1400, 1, 'bandpass');
  },
  botStep: () => {
    tone('square', 180, 120, 0.05, 0.025);
    noise(0.05, 0.04, 2500, 2, 'bandpass');
  },
  formCry: (id) => {
    if (id === 'magmaw') {
      growl(130, 70, 0.9, 0.22, 600, 22);
      noise(0.8, 0.12, 1800, 0.6, 'bandpass', 0.1); // crackling fire
    } else if (id === 'zippit') {
      tone('square', 1800, 2600, 0.08, 0.08);
      tone('square', 2200, 3200, 0.08, 0.08, 0.1);
      noise(0.35, 0.12, 6000, 2, 'highpass', 0.05);
    } else if (id === 'boulderback') {
      growl(70, 45, 1.1, 0.28, 300, 9);
      noise(0.9, 0.2, 180, 1, 'lowpass', 0.1); // grinding rock
    }
  },
  whoosh: () => noise(0.35, 0.18, 900, 0.7, 'bandpass'),
  perfect: () => {
    tone('sine', 1200, 1800, 0.25, 0.1);
    tone('sine', 1800, 2700, 0.3, 0.07, 0.06);
    noise(0.4, 0.1, 400, 1, 'lowpass');
  },
  roar: () => {
    tone('sawtooth', 90, 45, 1.2, 0.3);
    noise(1.2, 0.35, 500, 2, 'bandpass');
  },
};
