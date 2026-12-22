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

/** Struck metal: a handful of partials that do not agree with one another, the high ones dying first. */
function metal(f0, dur, vol, parts = [1, 1.52, 2.31, 3.43, 4.67], delay = 0, hit = 0.6) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay;
  const g = AC.createGain();
  g.gain.value = vol * SP.vol;
  const f1 = f0 * rand(0.93, 1.07);
  parts.forEach((p, i) => {
    const o = AC.createOscillator(),
      a = AC.createGain(),
      d = (dur * rand(0.8, 1.2)) / (1 + i * 0.55);
    o.frequency.value = Math.min(9000, f1 * p * rand(0.985, 1.015));
    a.gain.setValueAtTime(0.0001, t);
    a.gain.linearRampToValueAtTime(1 / (1.3 + i * 0.8), t + 0.002);
    a.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(a).connect(g);
    o.start(t);
    o.stop(t + d + 0.03);
  });
  sfxOut(g);
  if (hit) noise(0.035, vol * hit, 5200, 0.8, 'highpass', delay);
}
/** An electric motor or a pump, running up or down. */
function motor(f0, f1, dur, vol, cutoff = 1400, delay = 0) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay,
    f = AC.createBiquadFilter(),
    g = AC.createGain();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * SP.vol, t + dur * 0.2);
  g.gain.setValueAtTime(vol * SP.vol, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  for (const d of [1, 1.013, 2.02]) {
    const o = AC.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * d, t);
    o.frequency.exponentialRampToValueAtTime(f1 * d, t + dur);
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  sfxOut(f.connect(g));
}
/** Electricity breaking loose: a rattle of tiny snaps. */
function crackle(dur, vol, n = 9, delay = 0) {
  for (let i = 0; i < n; i++)
    noise(
      rand(0.008, 0.03),
      vol * rand(0.4, 1),
      rand(2500, 7000),
      1.5,
      'bandpass',
      delay + Math.random() * dur,
    );
}

const SFX = {
  swing: () => {
    noise(0.16, 0.14, 1500, 0.9, 'bandpass');
    noise(0.1, 0.06, 3200, 0.8, 'bandpass', 0.03);
  },
  bigSwing: () => {
    noise(0.5, 0.4, 420, 0.7, 'bandpass');
    noise(0.35, 0.16, 1300, 0.8, 'bandpass', 0.06);
  },
  hit: (big) => {
    tone('sine', big ? 130 : 170, 42, big ? 0.24 : 0.13, big ? 0.55 : 0.34);
    noise(big ? 0.16 : 0.08, big ? 0.5 : 0.32, big ? 900 : 1700);
    metal(big ? 210 : 340, big ? 0.4 : 0.2, big ? 0.13 : 0.08);
  },
  clank: () => {
    metal(rand(300, 460), 0.3, 0.1);
    noise(0.05, 0.12, 2600, 1, 'bandpass');
  },
  block: () => {
    metal(rand(190, 240), 0.75, 0.2, [1, 1.41, 2.17, 2.93, 4.1, 5.6]);
    tone('sine', 150, 70, 0.12, 0.2);
  },
  crate: () => {
    noise(0.07, 0.5, 1500, 0.7, 'bandpass');
    tone('triangle', 210, 90, 0.1, 0.3);
    for (let i = 0; i < 4; i++) tone('triangle', rand(260, 520), rand(140, 240), 0.05, 0.1, 0.05 + i * 0.05);
  },
  crunch: () => {
    metal(150, 0.9, 0.24, [1, 1.37, 1.9, 2.71, 3.8, 5.2]);
    noise(0.28, 0.5, 900);
    metal(420, 0.4, 0.1, undefined, 0.09);
    metal(300, 0.5, 0.08, undefined, 0.2);
  },
  wreck: () => {
    noise(0.55, 0.55, 520);
    tone('sine', 120, 32, 0.45, 0.5);
    metal(170, 0.7, 0.16, [1, 1.43, 2.2, 3.1, 4.4]);
    for (let i = 0; i < 4; i++)
      metal(rand(260, 700), 0.25, 0.06, undefined, 0.12 + i * rand(0.07, 0.13), 0.4);
  },
  debris: () => {
    metal(rand(240, 620), 0.22, 0.055);
    noise(0.05, 0.06, 1800, 1, 'bandpass');
  },
  landed: () => {
    tone('sine', 95, 34, 0.28, 0.5);
    noise(0.22, 0.4, 420);
    metal(180, 0.5, 0.13, [1, 1.5, 2.3, 3.3]);
    noise(0.4, 0.07, 2600, 0.7, 'bandpass', 0.05); // grit settling
  },
  boom: () => {
    noise(0.05, 0.5, 3500, 0.6, 'bandpass');
    noise(0.95, 0.65, 330);
    tone('sine', 110, 26, 0.7, 0.6);
    noise(0.9, 0.1, 1500, 0.6, 'bandpass', 0.12);
  },
  slam: () => {
    tone('sine', 82, 24, 0.95, 0.75);
    noise(0.75, 0.7, 260);
    noise(0.12, 0.4, 1600, 0.7, 'bandpass');
    noise(1.1, 0.12, 900, 0.6, 'bandpass', 0.1); // stones coming down
  },
  zap: () => {
    noise(0.05, 0.4, 4200, 0.6, 'bandpass');
    crackle(0.32, 0.3, 12);
    tone('sawtooth', 190, 60, 0.2, 0.12);
  },
  charge: () => {
    motor(90, 420, 0.75, 0.035, 1600);
    crackle(0.7, 0.09, 9, 0.1);
  },
  laser: () => {
    noise(0.06, 0.34, 3600, 0.7, 'bandpass');
    tone('sawtooth', 520, 90, 0.16, 0.1);
    crackle(0.14, 0.16, 5);
  },
  rocket: () => {
    noise(0.7, 0.24, 900, 0.7, 'bandpass');
    noise(0.12, 0.3, 260);
  },
  servo: () => motor(120, 210, 0.34, 0.03, 1100),
  bigServo: () => {
    motor(42, 88, 0.85, 0.14, 700);
    noise(0.6, 0.07, 2400, 1.2, 'bandpass', 0.1); // hydraulics
  },
  powerDown: () => {
    motor(150, 28, 1.3, 0.12, 900);
    noise(0.8, 0.14, 3000, 0.8, 'bandpass', 0.1);
    crackle(1.1, 0.16, 12, 0.2);
  },
  jump: () => {
    noise(0.13, 0.12, 700, 0.7, 'bandpass');
    tone('sine', 120, 70, 0.08, 0.12);
  },
  dodge: () => {
    noise(0.24, 0.16, 1100, 0.7, 'bandpass');
    noise(0.12, 0.1, 380, 1, 'lowpass', 0.09);
  },
  hurt: () => {
    tone('sine', 190, 60, 0.16, 0.42);
    noise(0.12, 0.34, 1100);
  },
  pickup: () => {
    metal(880, 0.4, 0.07, [1, 2.01, 3.02], 0, 0.2);
    motor(180, 520, 0.24, 0.03, 2200);
  },
  dial: () => {
    noise(0.03, 0.14, 2600, 2, 'bandpass');
    motor(110, 260, 0.2, 0.03, 1600);
  },
  tick: () => noise(0.018, 0.12, 2900, 3, 'bandpass'),
  morph: () => {
    motor(55, 640, 0.6, 0.1, 2600);
    tone('sine', 60, 190, 0.6, 0.4);
    noise(0.6, 0.26, 2200, 0.8, 'bandpass', 0.05);
    crackle(0.55, 0.22, 16, 0.05);
    tone('sine', 90, 30, 0.6, 0.6, 0.58);
    noise(0.4, 0.4, 700, 1, 'lowpass', 0.58);
  },
  unmorph: () => {
    motor(420, 50, 0.5, 0.08, 1800);
    noise(0.35, 0.22, 1200);
    crackle(0.35, 0.14, 8);
  },
  ready: () => {
    metal(660, 0.6, 0.07, [1, 2.0, 3.01], 0, 0.15);
    metal(990, 0.8, 0.06, [1, 2.0, 3.01], 0.12, 0.1);
  },
  win: () => {
    [262, 330, 392, 523].forEach((f, i) => metal(f, 1.6, 0.09, [1, 2, 3, 4.02], i * 0.1, 0.1));
  },
  lose: () => {
    tone('sine', 98, 40, 1.4, 0.4);
    [220, 185, 147].forEach((f, i) => metal(f, 1.4, 0.08, [1, 2, 3], i * 0.22, 0.1));
  },
  wave: () => {
    motor(70, 210, 0.9, 0.09, 900);
    motor(105, 315, 0.9, 0.06, 900, 0.05);
  },
  step: (form) => {
    if (form === 'boulderback') {
      tone('sine', 66, 32, 0.26, 0.42);
      noise(0.2, 0.2, 240);
      noise(0.12, 0.05, 1500, 1, 'bandpass', 0.02);
    } else if (form === 'magmaw') {
      tone('sine', 88, 42, 0.15, 0.24);
      noise(0.1, 0.12, 480);
      noise(0.04, 0.04, 2600, 2, 'bandpass', 0.015); // claws on stone
    } else if (form === 'zippit') noise(0.03, 0.055, 2700, 1.4, 'bandpass');
    else {
      noise(0.045, 0.09, 900, 0.9, 'bandpass');
      noise(0.05, 0.03, 3000, 1, 'bandpass', 0.02);
    }
  },
  botStep: () => {
    metal(rand(210, 270), 0.09, 0.022, [1, 1.6, 2.6], 0, 0.5);
    noise(0.05, 0.05, 700, 1, 'bandpass');
  },
  heavyStep: () => {
    tone('sine', 80, 40, 0.13, 0.13);
    metal(140, 0.16, 0.035, [1, 1.6, 2.6], 0, 0.6);
  },
  titanStep: () => {
    tone('sine', 62, 24, 0.5, 0.7);
    noise(0.35, 0.42, 220);
    metal(74, 0.6, 0.12, [1, 1.47, 2.2, 3.4, 5.1]);
    motor(40, 62, 0.4, 0.05, 500, 0.1);
  },
  formCry: (id) => {
    if (id === 'magmaw') {
      growl(120, 58, 1.1, 0.34, 520, 24);
      growl(74, 44, 1.2, 0.26, 360, 13);
      noise(1.0, 0.16, 1500, 0.6, 'bandpass', 0.05); // breath and embers
    } else if (id === 'zippit') {
      for (let i = 0; i < 5; i++) noise(0.03, 0.2, 2300 + i * 260, 6, 'bandpass', i * 0.055); // a gecko's chirp
      crackle(0.4, 0.18, 10, 0.1);
    } else if (id === 'boulderback') {
      growl(62, 38, 1.3, 0.4, 260, 8);
      noise(1.0, 0.26, 180, 1, 'lowpass', 0.05); // grinding rock
    }
  },
  whoosh: () => noise(0.35, 0.18, 900, 0.7, 'bandpass'),
  perfect: () => {
    noise(0.5, 0.2, 260, 1, 'lowpass');
    metal(1180, 0.7, 0.05, [1, 2.0, 2.99], 0, 0.1);
  },
  roar: () => {
    motor(58, 30, 1.5, 0.3, 620);
    growl(70, 38, 1.5, 0.34, 480, 15);
    noise(1.4, 0.4, 420, 1.4, 'bandpass');
    metal(88, 1.2, 0.1, [1, 1.47, 2.2, 3.4]);
  },
};
