/* Sound effects, made on the fly with the Web Audio API. */

/* ================= audio ================= */
let AC = null,
  master = null,
  noiseBuf = null,
  muted = false;
function initAudio() {
  if (AC) {
    if (AC.state !== 'running' && AC.resume) AC.resume().catch(() => {});
    return;
  }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const sb = AC.createBufferSource();
      sb.buffer = AC.createBuffer(1, 1, 22050);
      sb.connect(AC.destination);
      sb.start(0);
    } catch (e) {}
    if (AC.resume) AC.resume().catch(() => {});
    master = AC.createGain();
    master.gain.value = SET.vol;
    master.connect(AC.destination);
    const n = AC.sampleRate;
    noiseBuf = AC.createBuffer(1, n, n);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) {
    AC = null;
  }
}
function sfx(kind, pos, vol = 1) {
  if (!AC || muted) return;
  let g = vol;
  if (pos) {
    const d = camera.position.distanceTo(pos);
    g = vol / (1 + d * 0.08);
    if (g < 0.03) return;
  }
  g = Math.min(g, 1.2);
  const t = AC.currentTime;
  const noise = (f0, f1, dur, type, q, a) => {
    const s = AC.createBufferSource();
    s.buffer = noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = AC.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const gg = AC.createGain();
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.exponentialRampToValueAtTime(Math.max(a * g, 0.0002), t + 0.008);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(gg);
    gg.connect(master);
    s.start(t, Math.random() * 0.4);
    s.stop(t + dur + 0.05);
  };
  const tone = (f0, f1, dur, type, a, dl = 0) => {
    const o = AC.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t + dl);
    o.frequency.exponentialRampToValueAtTime(f1, t + dl + dur);
    const gg = AC.createGain();
    gg.gain.setValueAtTime(0.0001, t + dl);
    gg.gain.exponentialRampToValueAtTime(Math.max(a * g, 0.0002), t + dl + 0.01);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + dl + dur);
    o.connect(gg);
    gg.connect(master);
    o.start(t + dl);
    o.stop(t + dl + dur + 0.05);
  };
  switch (kind) {
    case 'splash':
      noise(2600, 280, 0.45, 'lowpass', 0.7, 0.9);
      noise(7000, 2500, 0.12, 'highpass', 0.5, 0.3);
      tone(450 + Math.random() * 250, 110, 0.13, 'sine', 0.35);
      break;
    case 'big':
      noise(1800, 100, 1.2, 'lowpass', 0.6, 1.1);
      tone(150, 38, 0.6, 'sine', 0.8);
      break;
    case 'throw':
      noise(300, 1500, 0.22, 'bandpass', 2, 0.3);
      break;
    case 'boing':
      tone(140, 430, 0.28, 'sine', 0.5);
      tone(280, 860, 0.2, 'triangle', 0.15);
      break;
    case 'pop':
      noise(4000, 900, 0.06, 'highpass', 0.5, 0.5);
      break;
    case 'crate':
      tone(110, 48, 0.25, 'sine', 0.8);
      noise(900, 180, 0.28, 'lowpass', 1, 0.7);
      break;
    case 'pick':
      tone(660, 990, 0.09, 'sine', 0.35);
      tone(990, 1480, 0.12, 'sine', 0.3, 0.08);
      break;
    case 'ab':
      noise(200, 3000, 0.6, 'bandpass', 1.5, 0.6);
      tone(220, 880, 0.5, 'triangle', 0.22);
      break;
    case 'ko':
      tone(620, 85, 0.7, 'sawtooth', 0.14);
      noise(1500, 200, 0.8, 'lowpass', 0.8, 0.5);
      break;
    case 'hit':
      tone(1500, 1500, 0.04, 'square', 0.06);
      break;
    case 'wave':
      noise(300, 1400, 1.3, 'lowpass', 0.5, 1);
      break;
    case 'squeak':
      tone(900, 1500, 0.08, 'sine', 0.25);
      tone(1500, 1100, 0.08, 'sine', 0.2, 0.08);
      break;
  }
}
