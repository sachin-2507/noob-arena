// All sound is made here, none of it recorded: wind, the hiss of the edge, ice, landings, the avalanche, and a quiet
// tune that never repeats itself.
import { clamp, lerp } from './noise.js';

export function makeSound() {
  let A = null;
  let out, fx, tune, wind, windF, edge, edgeF, ice, iceF, roar, roarF, echo;
  let noise = null;
  let beat = 0;
  let next = 0;
  const vol = { fx: 0.9, music: 0.55 };
  let quiet = false;
  let chord = 0;
  const loop = (type, f, q) => {
    const s = A.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const b = A.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    const g = A.createGain();
    g.gain.value = 0;
    s.connect(b).connect(g).connect(fx);
    s.start(0, Math.random() * 3);
    return [g, b];
  };
  const start = () => {
    if (A) {
      if (A.state !== 'running') A.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    A = new AC({ latencyHint: 'interactive' });
    noise = A.createBuffer(1, A.sampleRate * 4, A.sampleRate);
    const d = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b = 0.97 * b + 0.03 * w;
      d[i] = w * 0.45 + b * 2.4;
    }
    const press = A.createDynamicsCompressor();
    press.threshold.value = -16;
    press.ratio.value = 5;
    out = A.createGain();
    out.connect(press).connect(A.destination);
    fx = A.createGain();
    fx.connect(out);
    tune = A.createGain();
    tune.connect(out);
    // a small space for the tune to ring in
    echo = A.createDelay(1.5);
    echo.delayTime.value = 0.52;
    const back = A.createGain();
    back.gain.value = 0.42;
    const soft = A.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    echo.connect(soft).connect(back).connect(echo);
    soft.connect(tune);
    [wind, windF] = loop('bandpass', 420, 0.6);
    [edge, edgeF] = loop('bandpass', 1500, 0.5);
    [ice, iceF] = loop('bandpass', 3100, 1.6);
    [roar, roarF] = loop('lowpass', 130, 0.4);
    levels();
  };
  const levels = () => {
    if (!A) return;
    const t = A.currentTime;
    fx.gain.setTargetAtTime(quiet ? 0 : vol.fx, t, 0.08);
    tune.gain.setTargetAtTime(quiet ? 0 : vol.music * 0.5, t, 0.3);
  };
  const hit = (f, len, gain, type = 'lowpass', q = 0.7, slide = 1) => {
    if (!A || quiet) return;
    const t = A.currentTime;
    const s = A.createBufferSource();
    s.buffer = noise;
    const b = A.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + len);
    const g = A.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(b).connect(g).connect(fx);
    s.start(t, Math.random() * 3, len + 0.05);
  };
  const thump = (f, len, gain) => {
    if (!A || quiet) return;
    const t = A.currentTime;
    const o = A.createOscillator();
    const g = A.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.4, t + len);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(fx);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  const note = (f, t, len, gain, type = 'triangle') => {
    const o = A.createOscillator();
    const o2 = A.createOscillator();
    const g = A.createGain();
    o.type = type;
    o2.type = 'sine';
    o.frequency.value = f;
    o2.frequency.value = f * 2.003;
    const g2 = A.createGain();
    g2.gain.value = 0.25;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02 + len * 0.02);
    g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    o.connect(g);
    o2.connect(g2).connect(g);
    g.connect(tune);
    g.connect(echo);
    for (const q of [o, o2]) {
      q.start(t);
      q.stop(t + len + 0.05);
    }
  };
  const ROOTS = [
    [0, 7, 12, 16, 19],
    [-4, 3, 8, 12, 19],
    [-7, 0, 5, 9, 16],
    [-5, 2, 7, 11, 14],
  ];
  const hz = (n) => 196 * 2 ** (n / 12);
  return {
    vol,
    start,
    levels,
    set quiet(v) {
      quiet = v;
      levels();
    },
    suspend: () => A?.suspend().catch(() => {}),
    resume: () => A?.resume().catch(() => {}),
    /** Every picture: r is the rider; danger 0..1 the avalanche. */
    ride(r, danger = 0, on = true) {
      if (!A) return;
      const t = A.currentTime;
      const v = on ? r.speed : 0;
      const k = clamp(v / 32);
      const to = (p, x, s = 0.07) => p.setTargetAtTime(x, t, s);
      to(wind.gain, on ? 0.035 + 0.38 * k * k * (r.air ? 1.25 : 1) : 0.02, 0.15);
      to(windF.frequency, 260 + 900 * k + (r.air ? 160 : 0), 0.15);
      const on_ = !r.air && r.down <= 0 ? 1 : 0;
      const bite = clamp(Math.abs(r.edge) * 0.75 + Math.abs(r.slip) * 0.07 + (r.braking ? 0.5 : 0));
      to(edge.gain, on_ * (1 - r.ice) * k ** 0.6 * (0.07 + 0.42 * bite), 0.04);
      to(edgeF.frequency, lerp(750, 2300, bite) * (0.8 + 0.3 * k));
      to(ice.gain, on_ * r.ice * k ** 0.5 * (0.07 + 0.24 * bite), 0.04);
      to(iceF.frequency, 2400 + 1900 * bite);
      to(roar.gain, danger * danger * 1.7, 0.25);
      to(roarF.frequency, 90 + 210 * danger, 0.3);
    },
    /** The tune: slow, wide chords and single notes that wander; a little more of it when things go well. */
    play(energy = 0.3) {
      if (!A || quiet || vol.music <= 0 || A.state !== 'running') return;
      const t = A.currentTime;
      if (next < t - 1) next = t + 0.1;
      while (next < t + 0.3) {
        const c = ROOTS[chord % 4];
        if (beat % 16 === 0) {
          for (const n of c.slice(0, 4)) note(hz(n - 12), next, 7.5, 0.055, 'sine');
          note(hz(c[0] - 24), next, 6, 0.1, 'sine');
        }
        if (Math.random() < 0.34 + energy * 0.4) {
          const n = c[(Math.random() * c.length) | 0] + (Math.random() < 0.3 ? 12 : 0);
          note(
            hz(n),
            next + (Math.random() < 0.15 ? 0.13 : 0),
            1.8 + Math.random(),
            0.05 + 0.035 * Math.random(),
          );
        }
        if (energy > 0.55 && beat % 4 === 0) note(hz(c[0] - 24), next, 0.5, 0.075);
        next += 0.26;
        if (++beat % 16 === 0) chord++;
      }
    },
    land: (k, icy) => {
      hit(icy ? 1500 : 520, 0.28 + 0.25 * k, 0.35 + 0.75 * k, 'lowpass', 0.7, 0.3);
      thump(icy ? 150 : 95, 0.2, 0.25 + 0.55 * k);
    },
    pop: (k) => hit(900, 0.16, 0.25 + 0.3 * k, 'bandpass', 0.8, 2.2),
    grab: () => hit(420, 0.09, 0.4, 'bandpass', 1.6, 0.8),
    fall: () => {
      hit(380, 0.9, 1, 'lowpass', 0.6, 0.35);
      thump(80, 0.35, 0.8);
    },
    brush: () => hit(2600, 0.45, 0.3, 'highpass', 0.4, 0.6),
    knock: (rock) => {
      thump(rock ? 210 : 130, 0.14, 0.7);
      hit(rock ? 2400 : 700, 0.12, 0.5, 'bandpass', 1.2, 0.6);
    },
    good: (k = 0) => {
      if (!A || quiet) return;
      const t = A.currentTime;
      const c = ROOTS[chord % 4];
      [0, 2, 3 + (k > 1 ? 1 : 0)].forEach((i, j) => note(hz(c[i % 5] + 12), t + j * 0.075, 1.1, 0.075));
    },
    click: () => hit(1900, 0.05, 0.16, 'bandpass', 2, 0.7),
    count: (last) => {
      if (!A || quiet) return;
      note(last ? 784 : 392, A.currentTime, last ? 0.9 : 0.35, 0.18);
    },
  };
}
