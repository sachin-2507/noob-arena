/* Palmora audio: every sound is synthesised with Web Audio (no files): engines, tyres, wind, sirens,
   one-shot effects, ocean ambience and three generative radio stations that play in vehicles. */
'use strict';

let AC = null,
  MASTER = null,
  NOISE = null;
const SND = {};
function initAudio() {
  if (AC) {
    if (AC.state === 'suspended') AC.resume();
    return;
  }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    return;
  }
  MASTER = AC.createGain();
  MASTER.gain.value = SET.volume;
  MASTER.connect(AC.destination);
  NOISE = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
  const d = NOISE.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loopNoise = (type, freq, q) => {
    const s = AC.createBufferSource();
    s.buffer = NOISE;
    s.loop = true;
    const f = AC.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q || 1;
    const g = AC.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(MASTER);
    s.start();
    return { s, f, g };
  };
  // engine: saw + square an octave down through a low-pass
  const eg = AC.createGain();
  eg.gain.value = 0;
  const ef = AC.createBiquadFilter();
  ef.type = 'lowpass';
  ef.frequency.value = 600;
  const o1 = AC.createOscillator(),
    o2 = AC.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'square';
  o1.connect(ef);
  o2.connect(ef);
  ef.connect(eg).connect(MASTER);
  o1.start();
  o2.start();
  SND.engine = { g: eg, f: ef, o1, o2 };
  SND.tire = loopNoise('bandpass', 1800, 3);
  SND.wind = loopNoise('lowpass', 500, 0.5);
  SND.ocean = loopNoise('lowpass', 420, 0.7);
  SND.rotor = loopNoise('lowpass', 180, 1);
  const sg = AC.createGain();
  sg.gain.value = 0;
  const so = AC.createOscillator();
  so.type = 'sine';
  so.frequency.value = 800;
  so.connect(sg).connect(MASTER);
  so.start();
  SND.siren = { g: sg, o: so };
  RADIO.bus = AC.createGain();
  RADIO.bus.gain.value = 0;
  const rf = AC.createBiquadFilter();
  rf.type = 'lowpass';
  rf.frequency.value = 5000;
  RADIO.bus.connect(rf).connect(MASTER);
  RADIO.filter = rf;
}
function setVolume(v) {
  SET.volume = v;
  if (MASTER) MASTER.gain.value = v;
}
function env(g, t, a, peak, dec) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function tone(type, f0, f1, dur, vol, when) {
  if (!AC) return;
  const t = (when || AC.currentTime) + 0.005;
  const o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, 0.01, vol, dur);
  o.connect(g).connect(MASTER);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function burst(type, freq, dur, vol, when, out) {
  if (!AC) return;
  const t = (when || AC.currentTime) + 0.005;
  const s = AC.createBufferSource();
  s.buffer = NOISE;
  const f = AC.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = AC.createGain();
  env(g, t, 0.005, vol, dur);
  s.connect(f)
    .connect(g)
    .connect(out || MASTER);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}
function sfx(name, dist) {
  if (!AC) return;
  const fall = dist === undefined ? 1 : clamp(1 - dist / 120, 0, 1);
  if (fall <= 0) return;
  const t = AC.currentTime;
  switch (name) {
    case 'horn':
      tone('square', 392, 0, 0.35, 0.08 * fall);
      tone('square', 494, 0, 0.35, 0.06 * fall);
      break;
    case 'thud':
      burst('lowpass', 300, 0.25, 0.5 * fall);
      tone('sine', 120, 50, 0.2, 0.3 * fall);
      break;
    case 'crash':
      burst('lowpass', 900, 0.4, 0.6 * fall);
      burst('highpass', 3000, 0.25, 0.25 * fall);
      break;
    case 'boom':
      burst('lowpass', 500, 1.6, 0.9 * fall);
      tone('sine', 90, 30, 1.2, 0.6 * fall);
      break;
    case 'splash':
      burst('highpass', 1200, 0.6, 0.35 * fall);
      break;
    case 'cash':
      tone('square', 1318, 0, 0.08, 0.06);
      tone('square', 1760, 0, 0.12, 0.06, t + 0.08);
      break;
    case 'click':
      tone('triangle', 880, 0, 0.05, 0.05);
      break;
    case 'door':
      burst('lowpass', 700, 0.12, 0.25);
      tone('sine', 220, 140, 0.1, 0.12, t + 0.05);
      break;
    case 'check':
      tone('sine', 988, 0, 0.12, 0.12);
      tone('sine', 1318, 0, 0.2, 0.12, t + 0.1);
      break;
    case 'pass':
      [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, 0, 0.3, 0.12, t + i * 0.12));
      break;
    case 'fail':
      [392, 330, 262].forEach((f, i) => tone('triangle', f, 0, 0.35, 0.12, t + i * 0.18));
      break;
    case 'busted':
      tone('sawtooth', 300, 150, 0.8, 0.1);
      break;
    case 'jump':
      tone('sine', 300, 600, 0.15, 0.05);
      break;
    case 'step':
      burst('lowpass', 500, 0.05, 0.04 * fall);
      break;
  }
}
/* continuous sounds, set every frame from the player's situation */
function updateAudio(dt, st) {
  if (!AC) return;
  const t = AC.currentTime,
    k = 0.08;
  const E = SND.engine;
  const v = st.veh;
  let eng = 0,
    f = 50;
  if (v && !v.dead) {
    const rpm = v.rpm || 0;
    if (v.kind === 'car') {
      const gear = rpm * 5,
        inG = gear - Math.floor(gear);
      f = 45 + (Math.floor(gear) * 8 + inG * 70) * (v.def.top > 55 ? 1.25 : 1);
      eng = 0.06 + rpm * 0.08 + (v.ctl.thr > 0 ? 0.04 : 0);
    } else if (v.kind === 'bike') {
      f = 70 + rpm * 260;
      eng = 0.05 + rpm * 0.08;
    } else if (v.kind === 'boat') {
      f = 55 + rpm * 120;
      eng = 0.05 + rpm * 0.08;
    } else if (v.kind === 'plane') {
      f = 70 + rpm * 110;
      eng = 0.05 + rpm * 0.1;
    } else {
      f = 40;
      eng = 0.02;
    }
  }
  E.o1.frequency.setTargetAtTime(f, t, k);
  E.o2.frequency.setTargetAtTime(f * 0.5, t, k);
  E.f.frequency.setTargetAtTime(300 + f * 4, t, k);
  E.g.gain.setTargetAtTime(eng, t, k);
  SND.tire.g.gain.setTargetAtTime(v && v.skidding ? 0.12 : 0, t, 0.05);
  SND.wind.g.gain.setTargetAtTime(clamp((st.speed - 8) / 60, 0, 1) * 0.12 + (st.falling ? 0.15 : 0), t, 0.2);
  SND.ocean.g.gain.setTargetAtTime(
    clamp(1 - st.shoreDist / 120, 0, 1) * (0.05 + 0.03 * Math.sin(performance.now() / 1300)),
    t,
    0.3,
  );
  SND.rotor.g.gain.setTargetAtTime(
    v && v.kind === 'heli' && !v.dead ? 0.25 * (0.5 + 0.5 * Math.sin(performance.now() / 45)) * v.thr : 0,
    t,
    0.02,
  );
  SND.siren.g.gain.setTargetAtTime(st.sirenDist < 150 ? 0.05 * (1 - st.sirenDist / 150) : 0, t, 0.2);
  SND.siren.o.frequency.setTargetAtTime(700 + 400 * Math.sin(performance.now() / 300), t, 0.05);
  // radio only in vehicles
  const on = !!v && SET.radio > 0 && !st.indoor;
  RADIO.bus.gain.setTargetAtTime(on ? 0.5 : 0, t, 0.3);
  if (on) radioTick();
}

/* ---------------- radio ---------------- */
const STATIONS = [
  null,
  {
    name: 'Palmora FM · pop',
    bpm: 118,
    key: 0,
    prog: [0, 7, 9, 5],
    minor: false,
    drums: 'four',
    lead: 'square',
  },
  {
    name: 'Night Drive · synthwave',
    bpm: 96,
    key: -3,
    prog: [0, 8, 3, 10],
    minor: true,
    drums: 'back',
    lead: 'sawtooth',
  },
  {
    name: 'Beach Breeze · chill',
    bpm: 84,
    key: 2,
    prog: [0, 5, 9, 7],
    minor: false,
    drums: 'chill',
    lead: 'triangle',
  },
];
const RADIO = { bus: null, next: 0, step: 0, st: 0 };
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function radioTick() {
  const S = STATIONS[SET.radio];
  if (!S) return;
  if (RADIO.st !== SET.radio) {
    RADIO.st = SET.radio;
    RADIO.step = 0;
    RADIO.next = AC.currentTime + 0.1;
  }
  const sp = 60 / S.bpm / 4;
  while (RADIO.next < AC.currentTime + 0.25) {
    const s = RADIO.step,
      t = RADIO.next,
      bar = Math.floor(s / 16) % 4,
      inBar = s % 16;
    const root = 48 + S.key + S.prog[bar];
    const third = S.minor && S.prog[bar] !== 3 && S.prog[bar] !== 8 && S.prog[bar] !== 10 ? 3 : 4;
    const out = RADIO.bus;
    // drums
    if (
      S.drums === 'four'
        ? inBar % 4 === 0
        : S.drums === 'back'
          ? inBar === 0 || inBar === 10
          : inBar === 0 || inBar === 7
    ) {
      const o = AC.createOscillator(),
        g = AC.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      env(g, t, 0.003, 0.5, 0.18);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.25);
    }
    if (inBar === 4 || inBar === 12) burst('bandpass', S.drums === 'chill' ? 1500 : 2200, 0.15, 0.25, t, out);
    if (inBar % 2 === 0 || S.drums === 'four')
      burst('highpass', 7000, 0.04, inBar % 4 === 2 ? 0.12 : 0.06, t, out);
    // bass
    if (inBar % (S.drums === 'chill' ? 8 : 4) === 0 || (S.drums === 'back' && inBar % 2 === 0)) {
      const o = AC.createOscillator(),
        g = AC.createGain(),
        f = AC.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = midi(root - 12);
      f.type = 'lowpass';
      f.frequency.value = 400;
      env(g, t, 0.005, 0.22, sp * 3);
      o.connect(f).connect(g).connect(out);
      o.start(t);
      o.stop(t + sp * 4);
    }
    // chord pad on each bar
    if (inBar === 0)
      for (const n of [0, third, 7, 12]) {
        const o = AC.createOscillator(),
          g = AC.createGain();
        o.type = 'triangle';
        o.frequency.value = midi(root + 12 + n);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.035, t + 0.15);
        g.gain.linearRampToValueAtTime(0.0001, t + sp * 15);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + sp * 16);
      }
    // a simple melody from the chord tones
    const mel = [0, 2, third, 7, 9, 12];
    if ((inBar % 2 === 0 && Math.sin(s * 1.7 + bar) > 0.1) || inBar === 0) {
      const o = AC.createOscillator(),
        g = AC.createGain();
      o.type = S.lead;
      o.frequency.value = midi(
        root + 24 + mel[Math.abs(Math.floor(Math.sin(s * 3.1 + bar * 2) * 6)) % mel.length],
      );
      env(g, t, 0.01, 0.045, sp * 1.8);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + sp * 2.2);
    }
    RADIO.step++;
    RADIO.next += sp;
  }
}
