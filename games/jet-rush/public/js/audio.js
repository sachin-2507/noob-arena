// Sound: effects, the engine and music, all made with the Web Audio API (no sound files).

let ctx = null,
  master,
  sfxG,
  musG,
  noiseBuf;
const vol = { sound: 0.8, music: 0.5 };

const gainNode = (to, v) => {
  const g = ctx.createGain();
  g.gain.value = v;
  g.connect(to);
  return g;
};

/** Browsers only allow sound after a tap or key press: call this from one. */
export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return;
    }
    master = gainNode(ctx.destination, 0.9);
    sfxG = gainNode(master, vol.sound);
    musG = gainNode(master, vol.music * 0.55);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else ctx.resume().catch(() => {});
});

export function setVolumes(sound, music) {
  vol.sound = sound;
  vol.music = music;
  if (!ctx) return;
  sfxG.gain.setTargetAtTime(sound, ctx.currentTime, 0.05);
  musG.gain.setTargetAtTime(music * 0.55, ctx.currentTime, 0.05);
}

function tone(f, dur, o = {}) {
  if (!ctx || !vol.sound) return;
  const t = ctx.currentTime + (o.at || 0);
  const osc = ctx.createOscillator(),
    g = gainNode(o.dest || sfxG, 0);
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  osc.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.v || 0.2, t + Math.min(0.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(dur, o = {}) {
  if (!ctx || !vol.sound) return;
  const t = ctx.currentTime + (o.at || 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = o.type || 'bandpass';
  f.frequency.setValueAtTime(o.f || 1000, t);
  if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur);
  f.Q.value = o.q || 1;
  const g = gainNode(o.dest || sfxG, 0);
  src.connect(f);
  f.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.v || 0.2, t + (o.att || 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

export const sfx = {
  click: () => tone(880, 0.06, { type: 'triangle', v: 0.12 }),
  back: () => tone(520, 0.07, { type: 'triangle', v: 0.1 }),
  count: () => tone(660, 0.25, { type: 'square', v: 0.13 }),
  go: () => tone(1320, 0.6, { type: 'square', v: 0.14 }),
  coin: () => {
    tone(1568, 0.08, { type: 'square', v: 0.08 });
    tone(2093, 0.18, { type: 'square', v: 0.08, at: 0.07 });
  },
  pad: () => {
    noise(0.7, { f: 400, fTo: 4000, q: 2, v: 0.35 });
    tone(220, 0.6, { type: 'sawtooth', to: 880, v: 0.07 });
  },
  boost: () => noise(0.5, { f: 300, fTo: 2500, q: 1.5, v: 0.22 }),
  thud: () => {
    tone(90, 0.25, { type: 'sine', to: 40, v: 0.45 });
    noise(0.15, { f: 600, q: 0.7, v: 0.3 });
  },
  lap: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.18, { type: 'triangle', v: 0.14, at: i * 0.09 })),
  final: () => [659, 659, 988].forEach((f, i) => tone(f, 0.22, { type: 'square', v: 0.1, at: i * 0.16 })),
  finish: () =>
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      tone(f, i === 5 ? 0.8 : 0.2, { type: 'triangle', v: 0.16, at: i * 0.13 }),
    ),
  buy: () => {
    tone(1047, 0.1, { type: 'triangle', v: 0.14 });
    tone(1568, 0.25, { type: 'triangle', v: 0.14, at: 0.08 });
  },
  nope: () => tone(180, 0.2, { type: 'sawtooth', v: 0.1 }),
  perfect: () =>
    [880, 1109, 1319, 1760].forEach((f, i) => tone(f, 0.15, { type: 'triangle', v: 0.12, at: i * 0.06 })),
};

/** The player's engine: a hum that rises with speed, a roar when boosting, echo in tunnels. */
export function createEngine() {
  if (!ctx) return { set() {}, stop() {}, scrape() {} };
  const out = gainNode(sfxG, 0);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2;
  lp.connect(out);
  const o1 = ctx.createOscillator(),
    o2 = ctx.createOscillator(),
    o3 = ctx.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'square';
  o3.type = 'sine';
  o2.detune.value = 9;
  const g2 = gainNode(lp, 0.35);
  o1.connect(lp);
  o2.connect(g2);
  o3.connect(out);
  // rushing air
  const air = ctx.createBufferSource();
  air.buffer = noiseBuf;
  air.loop = true;
  const af = ctx.createBiquadFilter();
  af.type = 'bandpass';
  af.Q.value = 0.8;
  const ag = gainNode(out, 0);
  air.connect(af);
  af.connect(ag);
  // tunnel echo
  const dl = ctx.createDelay(1),
    fb = gainNode(dl, 0.38),
    wet = gainNode(sfxG, 0);
  dl.delayTime.value = 0.11;
  out.connect(dl);
  dl.connect(fb);
  dl.connect(wet);
  // wall scrape
  const sc = ctx.createBufferSource();
  sc.buffer = noiseBuf;
  sc.loop = true;
  const sf = ctx.createBiquadFilter();
  sf.type = 'bandpass';
  sf.frequency.value = 2600;
  sf.Q.value = 3;
  const sg = gainNode(sfxG, 0);
  sc.connect(sf);
  sf.connect(sg);
  const t0 = ctx.currentTime;
  for (const s of [o1, o2, o3, air, sc]) s.start(t0);
  out.gain.setTargetAtTime(0.16, t0, 0.3);
  let alive = true;
  return {
    set(v01, boost, tunnel) {
      if (!alive) return;
      const t = ctx.currentTime,
        f = 48 + v01 * 120 + (boost ? 38 : 0);
      o1.frequency.setTargetAtTime(f, t, 0.08);
      o2.frequency.setTargetAtTime(f * 1.5, t, 0.08);
      o3.frequency.setTargetAtTime(f / 2, t, 0.08);
      lp.frequency.setTargetAtTime(300 + v01 * 1500 + (boost ? 1800 : 0), t, 0.1);
      af.frequency.setTargetAtTime(600 + v01 * 1800 + (boost ? 1500 : 0), t, 0.1);
      ag.gain.setTargetAtTime(v01 * 0.22 + (boost ? 0.25 : 0), t, 0.1);
      out.gain.setTargetAtTime(0.1 + v01 * 0.08 + (boost ? 0.05 : 0), t, 0.1);
      wet.gain.setTargetAtTime(tunnel * 0.55, t, 0.15);
    },
    scrape(level) {
      if (alive) sg.gain.setTargetAtTime(level * 0.28, ctx.currentTime, 0.04);
    },
    stop() {
      if (!alive) return;
      alive = false;
      const t = ctx.currentTime;
      out.gain.setTargetAtTime(0, t, 0.15);
      sg.gain.setTargetAtTime(0, t, 0.05);
      wet.gain.setTargetAtTime(0, t, 0.3);
      for (const s of [o1, o2, o3, air, sc]) s.stop(t + 1.2);
    },
  };
}

/* ---------- music: a small step sequencer ---------- */
const CHORDS = [
  [57, 60, 64], // A minor
  [53, 57, 60], // F
  [48, 52, 55], // C
  [55, 59, 62], // G
];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let seq = null;

export function playMusic(kind) {
  if (!ctx) return;
  if (seq && seq.kind === kind) return;
  stopMusic();
  const race = kind === 'race';
  const bpm = race ? 128 : 96,
    step = 60 / bpm / 4;
  const bus = gainNode(musG, 0);
  bus.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
  const s = { kind, bus, next: ctx.currentTime + 0.1, n: 0, timer: 0 };
  const note = (m, t, dur, type, v, cut) => {
    const o = ctx.createOscillator(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    o.type = type;
    o.frequency.value = mtof(m);
    f.type = 'lowpass';
    f.frequency.value = cut;
    o.connect(f);
    f.connect(g);
    g.connect(bus);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.05);
  };
  const hit = (t, dur, f, v, type = 'highpass') => {
    const src = ctx.createBufferSource(),
      fl = ctx.createBiquadFilter(),
      g = ctx.createGain();
    src.buffer = noiseBuf;
    fl.type = type;
    fl.frequency.value = f;
    src.connect(fl);
    fl.connect(g);
    g.connect(bus);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  };
  const kick = (t) => {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    o.connect(g);
    g.connect(bus);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.start(t);
    o.stop(t + 0.35);
  };
  const tick = () => {
    while (s.next < ctx.currentTime + 0.15) {
      const t = s.next,
        n = s.n,
        bar = Math.floor(n / 16) % 4,
        st = n % 16,
        ch = CHORDS[bar];
      if (race) {
        if (st % 4 === 0) kick(t);
        if (st === 4 || st === 12) hit(t, 0.18, 1800, 0.28, 'bandpass');
        if (st % 2 === 0) hit(t, 0.05, 7000, st % 4 === 2 ? 0.14 : 0.07);
        const bass = [0, 0, 12, 0, 0, 12, 0, 7][st % 8];
        note(ch[0] - 24 + bass, t, step * 0.9, 'sawtooth', 0.16, 700);
        if (st % 4 === 2) note(ch[((st / 2) % 3) | 0] + 12, t, step * 1.5, 'square', 0.035, 2400);
        if (st === 0) ch.forEach((m) => note(m, t, step * 15, 'sawtooth', 0.025, 1200));
      } else {
        if (st === 0) ch.forEach((m) => note(m, t, step * 16, 'triangle', 0.06, 1400));
        if (st % 2 === 0)
          note(ch[(st / 2) % 3] + 12 + (st % 8 === 6 ? 7 : 0), t, step * 1.8, 'sine', 0.05, 3000);
        if (st % 8 === 0) note(ch[0] - 12, t, step * 7, 'sine', 0.12, 500);
        if (st % 4 === 2) hit(t, 0.04, 8000, 0.03);
      }
      s.next += step;
      s.n++;
    }
  };
  tick();
  s.timer = setInterval(tick, 30);
  seq = s;
}

export function stopMusic() {
  if (!seq) return;
  const s = seq;
  seq = null;
  clearInterval(s.timer);
  if (ctx) {
    s.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    setTimeout(() => s.bus.disconnect(), 1500);
  }
}

/** Short buzz on phones that support it (Android), if vibration is on. */
export function buzz(ms, on) {
  // phones only, and only after the player has touched the page (browsers block it before that)
  const touched = !navigator.userActivation || navigator.userActivation.hasBeenActive;
  if (on && navigator.vibrate && touched && matchMedia('(pointer:coarse)').matches) {
    try {
      navigator.vibrate(ms);
    } catch {}
  }
}
