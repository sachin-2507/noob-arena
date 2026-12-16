// Sounds made on the fly with Web Audio: hoofbeats, wind, hits, the crowd, a whinny. No files.

let ctx = null,
  master = null,
  noiseBuf = null,
  wind = null,
  crowd = null;
let enabled = true;

export function setSound(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.8 : 0;
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.8 : 0;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    wind = loopNoise('bandpass', 600, 0.6);
    crowd = loopNoise('bandpass', 1100, 0.9);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function loopNoise(type, freq, q) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = 0;
  src.connect(f).connect(g).connect(master);
  src.start();
  return { f, g };
}

function noise(t0, dur, type, freq, gain, q = 1, freqEnd) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + dur + 0.05);
}

function tone(t0, dur, type, f0, f1, gain) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

const ok = () => ctx && enabled && ctx.state === 'running';

export const sfx = {
  /** One hoof landing. Slow gaits give a crisp clip on packed dirt; a gallop is a deep, dull thud. */
  hoof(vol = 1, surface = 'dirt', gait = 'gallop') {
    if (!ok() || vol < 0.03) return;
    const t = ctx.currentTime;
    const r = Math.random();
    if (surface === 'water') {
      noise(t, 0.16 + r * 0.06, 'bandpass', 1500 + r * 600, 0.3 * vol, 0.8, 600);
      return;
    }
    if (surface === 'mud') {
      // a wet squelch: a low thud and a sucking sweep down
      tone(t, 0.09, 'sine', 95 + r * 20, 45, 0.45 * vol);
      noise(t + 0.01, 0.14, 'bandpass', 520, 0.3 * vol, 2.5, 180);
      return;
    }
    const heavy = gait === 'gallop' ? 1 : gait === 'canter' ? 0.8 : 0.55;
    const grass = surface === 'rough';
    tone(t, 0.06 + heavy * 0.03, 'sine', 120 + r * 40 - heavy * 30, 48, (grass ? 0.3 : 0.42) * vol * heavy);
    // the grit of the hoof biting into the ground: brighter at a walk, duller on grass
    noise(t, 0.05, 'lowpass', grass ? 450 : 1100 - heavy * 400 + r * 200, (grass ? 0.22 : 0.3) * vol);
    if (!grass && heavy < 1) noise(t, 0.025, 'bandpass', 2600 + r * 500, 0.08 * vol, 2);
  },
  jump() {
    if (!ok()) return;
    noise(ctx.currentTime, 0.35, 'bandpass', 500, 0.2, 0.8, 1600);
  },
  /** Landing over a fence: the front feet, then the hind feet a moment later. */
  land(vol = 1) {
    if (!ok() || vol < 0.03) return;
    const t = ctx.currentTime;
    tone(t, 0.12, 'sine', 115, 42, 0.6 * vol);
    noise(t, 0.1, 'lowpass', 600, 0.4 * vol);
    tone(t + 0.09, 0.14, 'sine', 100, 38, 0.55 * vol);
    noise(t + 0.09, 0.12, 'lowpass', 500, 0.35 * vol);
  },
  /** Ploughing through a fence: snapping brush and poles, then a heavy thump. */
  crash(vol = 1) {
    if (!ok() || vol < 0.03) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 6; k++)
      noise(
        t + k * 0.035 + Math.random() * 0.02,
        0.08,
        'bandpass',
        900 + Math.random() * 1800,
        0.35 * vol,
        1.5,
      );
    tone(t + 0.05, 0.3, 'sine', 90, 35, 0.8 * vol);
    noise(t + 0.05, 0.4, 'lowpass', 700, 0.4 * vol, 1, 200);
  },
  whoosh() {
    if (!ok()) return;
    noise(ctx.currentTime, 0.22, 'bandpass', 900, 0.25, 1.2, 2400);
  },
  poke(vol = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.12, 'bandpass', 1300, 0.6 * vol, 1.5);
    tone(t, 0.1, 'triangle', 320, 160, 0.35 * vol);
  },
  kick(vol = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.16, 'sine', 160, 50, 0.8 * vol);
    noise(t, 0.14, 'lowpass', 900, 0.5 * vol);
  },
  dodge() {
    if (!ok()) return;
    noise(ctx.currentTime, 0.25, 'bandpass', 2400, 0.2, 2, 800);
  },
  fall(vol = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.3, 'sawtooth', 260, 110, 0.12 * vol); // "oof"
    tone(t + 0.25, 0.2, 'sine', 90, 40, 0.7 * vol);
    noise(t + 0.25, 0.25, 'lowpass', 500, 0.5 * vol);
  },
  bump(vol = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.12, 'sine', 100, 60, 0.5 * vol);
  },
  /** A whinny: a nasal call that jumps up, flutters and falls away, then a snort. */
  neigh(vol = 1) {
    if (!ok() || vol < 0.03) return;
    const t = ctx.currentTime;
    const p = 0.9 + Math.random() * 0.25; // every horse sounds a little different
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520 * p, t);
    o.frequency.linearRampToValueAtTime(1250 * p, t + 0.12);
    o.frequency.linearRampToValueAtTime(1100 * p, t + 0.4);
    o.frequency.exponentialRampToValueAtTime(380 * p, t + 1.15);
    // the flutter: the voice breaks up into quick pulses that slow down as it falls
    const flut = ctx.createGain();
    flut.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(19, t);
    lfo.frequency.linearRampToValueAtTime(9, t + 1.15);
    const lg = ctx.createGain();
    lg.gain.value = 0.45;
    lfo.connect(lg).connect(flut.gain);
    // two vocal-tract resonances and a soft top end, so it isn't a buzzer
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.2 * vol, t + 0.06);
    env.gain.setValueAtTime(0.2 * vol, t + 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    for (const [f, q, g] of [
      [1000, 4, 1],
      [2400, 5, 0.6],
    ]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * p;
      bp.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = g;
      flut.connect(bp).connect(bg).connect(env);
    }
    o.connect(flut);
    env.connect(master);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.25);
    lfo.stop(t + 1.25);
    noise(t + 1.2, 0.22, 'bandpass', 700, 0.25 * vol, 0.9, 300); // snort
  },
  beep(high) {
    if (!ok()) return;
    tone(ctx.currentTime, high ? 0.5 : 0.22, 'square', high ? 880 : 440, 0, 0.12);
  },
  cheer(amount = 1) {
    if (!ok() || !crowd) return;
    const t = ctx.currentTime;
    crowd.g.gain.cancelScheduledValues(t);
    crowd.g.gain.setValueAtTime(crowd.g.gain.value, t);
    crowd.g.gain.linearRampToValueAtTime(0.35 * amount, t + 0.3);
    crowd.g.gain.linearRampToValueAtTime(0.05, t + 3.5);
  },
  /** Every frame: wind by speed, crowd by distance to the grandstand. */
  ambience(speed, crowdNear) {
    if (!ctx || !wind) return;
    const t = ctx.currentTime;
    wind.g.gain.setTargetAtTime(Math.min(0.22, speed * speed * 0.0008), t, 0.2);
    wind.f.frequency.setTargetAtTime(400 + speed * 60, t, 0.2);
    if (crowd.g.gain.value < 0.06) crowd.g.gain.setTargetAtTime(0.05 * crowdNear, t, 0.5);
  },
  silence() {
    if (!ctx || !wind) return;
    wind.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    crowd.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
  },
};
