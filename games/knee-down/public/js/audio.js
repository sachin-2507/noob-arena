// Sound: engines, wind, crashes, the crowd and the music, all made with the Web Audio API (no sound files).
//
// Graph (built once, on the first tap or key press):
//   one-shots / UI ─────────────────────────────┐
//   world (engines, wind, impacts) ─ helmet LP ─┤
//                    └─ walls send ─ echo FDN ──┴─ sfx (sound volume) ─ glue comp ─┐
//   music (music volume) ─ duck ───────────────────────────────────────────────────┴─ master ─ limiter ─ soft clip ─ out
//
// Per race: a "rig" with your engine (loops from engine.js at four speeds, on the gas and off it), wind, kerbs, grass
// and gravel, whatever scrapes along the road, brakes, the crowd, and the two bikes nearest to you with their
// pitch bent as they pass. audioFrame(race, dt) drives it every frame; audioEvent(type, data) plays what happens.
import { engineLoop, blend, LOOPS } from './engine.js';

let ctx = null,
  limiterNode,
  master,
  sfxG,
  musG,
  musDuck,
  world,
  tunLP,
  tunSend,
  noiseBuf,
  crackBuf;
const vol = { sound: 0.8, music: 0.5 };
const stats = { nodes: 0, live: 0, peakLive: 0, skipped: 0, music: 0 };
const MAX_LIVE = 40; // one-shot sources playing at once; past this, quiet sounds are dropped
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const nowMs = () => performance.now();

/* ---------- node helpers (every node made here is counted, to catch leaks) ---------- */
const cnt = (n) => {
  stats.nodes++;
  return n;
};
const gainNode = (to, v) => {
  const g = cnt(ctx.createGain());
  g.gain.value = v;
  if (to) g.connect(to);
  return g;
};
const filt = (type, f, q, to) => {
  const b = cnt(ctx.createBiquadFilter());
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  if (to) b.connect(to);
  return b;
};
const oscNode = (type, f, to) => {
  const o = cnt(ctx.createOscillator());
  o.type = type;
  o.frequency.value = f;
  if (to) o.connect(to);
  return o;
};
const loopNoise = (buf, to) => {
  const s = cnt(ctx.createBufferSource());
  s.buffer = buf;
  s.loop = true;
  if (to) s.connect(to);
  return s;
};
/** Smoothly move a parameter, skipping tiny changes so a frame doesn't queue dozens of automation events. */
function P(p, v, tau = 0.05) {
  if (p._v !== undefined && Math.abs(p._v - v) <= Math.abs(v) * 0.004 + 1e-5) return;
  p._v = v;
  p.setTargetAtTime(v, ctx.currentTime, tau);
}
/** Track a one-shot: when its source ends, disconnect its whole chain. */
function oneShot(srcNode, chain) {
  stats.live++;
  if (stats.live > stats.peakLive) stats.peakLive = stats.live;
  srcNode.onended = () => {
    stats.live--;
    for (const n of chain) n.disconnect();
  };
}
/** Same for music notes, counted apart so the music never crowds out effects. */
function musicShot(srcNode, a, b) {
  stats.music++;
  srcNode.onended = () => {
    stats.music--;
    a.disconnect();
    b.disconnect();
  };
}
const busy = (v) => {
  if (stats.live < MAX_LIVE || (v > 0.12 && stats.live < MAX_LIVE * 1.6)) return false;
  stats.skipped++;
  return true;
};

function build() {
  const limiter = (limiterNode = cnt(ctx.createDynamicsCompressor()));
  limiter.threshold.value = -4;
  limiter.knee.value = 2;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  // last-resort soft clip: straight up to 0.8, then a gentle tanh knee, never past 1
  const clip = cnt(ctx.createWaveShaper());
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 512 - 1) * 1.5,
      a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2));
  }
  clip.curve = curve;
  limiter.connect(clip);
  clip.connect(ctx.destination);
  master = gainNode(limiter, 0.75);
  const glue = cnt(ctx.createDynamicsCompressor());
  glue.threshold.value = -16;
  glue.knee.value = 8;
  glue.ratio.value = 3;
  glue.attack.value = 0.004;
  glue.release.value = 0.2;
  glue.connect(master);
  sfxG = gainNode(glue, vol.sound);
  musDuck = gainNode(master, 1);
  musG = gainNode(musDuck, vol.music * 0.9);
  // the world bus: everything that happens "outside" (engines, wind, crashes) goes through the tunnel acoustics
  world = gainNode(null, 1);
  tunLP = filt('lowpass', 20000, 0.5, sfxG);
  world.connect(tunLP);
  tunSend = gainNode(null, 0);
  world.connect(tunSend);
  // a tiny two-delay feedback network: dense flutter echoes like a concrete tube, darker each pass
  const dA = cnt(ctx.createDelay(0.3)),
    dB = cnt(ctx.createDelay(0.3));
  dA.delayTime.value = 0.061;
  dB.delayTime.value = 0.097;
  const wet = gainNode(sfxG, 0.7);
  tunSend.connect(dA);
  tunSend.connect(dB);
  const lA = filt('lowpass', 2600, 0.5),
    lB = filt('lowpass', 2100, 0.5);
  dA.connect(lA);
  dB.connect(lB);
  lA.connect(gainNode(dB, 0.52));
  lB.connect(gainNode(dA, 0.5));
  dA.connect(wet);
  dB.connect(wet);
  // noise, and a sparse "crackle" (popping exhaust) loop for the afterburner
  const sr = ctx.sampleRate,
    len = sr * 2;
  noiseBuf = ctx.createBuffer(1, len, sr);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  crackBuf = ctx.createBuffer(1, len, sr);
  const c = crackBuf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    if (Math.random() < 0.0009) {
      const n = 40 + ((Math.random() * 260) | 0),
        a = 0.4 + Math.random() * 0.6;
      for (let k = 0; k < n && i + k < len; k++)
        c[i + k] += (Math.random() * 2 - 1) * a * Math.exp((-k / n) * 4);
      i += n;
    }
  }
}

let kicked = false,
  wantMusic = null;
/** Browsers only allow sound after a tap or key press: call this from one. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      try {
        ctx = new AC();
      } catch {
        return;
      }
    }
    build();
  }
  // iOS: resume inside the gesture, and play one silent sample (older Safari only unlocks on a real start())
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  if (!kicked) {
    kicked = true;
    try {
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      s.connect(ctx.destination);
      s.start(0);
    } catch {}
    if (wantMusic) playMusic(wantMusic);
  }
}
const onHide = () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else if (kicked) ctx.resume().catch(() => {});
};
document.addEventListener('visibilitychange', onHide);
addEventListener('pagehide', () => ctx && ctx.suspend().catch(() => {}));
addEventListener('pageshow', onHide);

export function setVolumes(sound, music) {
  vol.sound = sound;
  vol.music = music;
  if (!ctx) return;
  sfxG.gain.setTargetAtTime(sound, ctx.currentTime, 0.05);
  musG.gain.setTargetAtTime(music * 0.9, ctx.currentTime, 0.05);
}

/* ---------- one-shot building blocks ---------- */
function tone(f, dur, o = {}) {
  if (!ctx || !vol.sound || busy(o.v || 0.2)) return;
  const t = ctx.currentTime + (o.at || 0);
  const osc = oscNode(o.type || 'sine', f),
    g = gainNode(o.dest || sfxG, 0);
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
  osc.detune.value = o.det || 0;
  osc.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.v || 0.2, t + (o.att || Math.min(0.02, dur / 4)));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.start(t);
  osc.stop(t + dur + 0.05);
  oneShot(osc, [osc, g]);
}

function noise(dur, o = {}) {
  if (!ctx || !vol.sound || busy(o.v || 0.2)) return;
  const t = ctx.currentTime + (o.at || 0);
  const src = cnt(ctx.createBufferSource());
  src.buffer = noiseBuf;
  const f = filt(o.type || 'bandpass', o.f || 1000, o.q || 1);
  f.frequency.setValueAtTime(o.f || 1000, t);
  if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur);
  const g = gainNode(o.dest || sfxG, 0);
  src.connect(f);
  f.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.v || 0.2, t + (o.att || 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.05);
  oneShot(src, [src, f, g]);
}

/* ---------- effects ---------- */
const sweep = (v, dest) => noise(0.3, { f: 600, fTo: 2400, q: 1, v, dest });
/** A knock: a dull thump, plastic and metal. lvl 0..1. */
function impact(lvl, hard) {
  lvl = clamp(lvl, 0, 1);
  if (lvl < 0.02) return;
  tone(hard ? 110 : 90, 0.16 + lvl * 0.25, {
    type: 'sine',
    to: 34,
    v: 0.2 + lvl * 0.5,
    att: 0.003,
    dest: world,
  });
  noise(0.08 + lvl * 0.2, { f: hard ? 1300 : 800, q: 0.7, v: 0.14 + lvl * 0.4, att: 0.002, dest: world });
  if (lvl > 0.12) {
    // carbon fibre cracks, a lever rings: never the same twice
    const base = 420 * (0.85 + Math.random() * 0.4);
    for (const [k, a] of [
      [1, 1],
      [2.71, 0.6],
      [5.1, 0.4],
    ])
      tone(base * k, 0.12 + lvl * 0.3, {
        type: 'triangle',
        v: (0.015 + lvl * 0.05) * a,
        att: 0.002,
        dest: world,
      });
    for (let i = 0; i < 3; i++)
      noise(0.05, {
        type: 'highpass',
        f: 2600 + Math.random() * 2500,
        q: 0.7,
        v: 0.05 + lvl * 0.14,
        att: 0.002,
        at: 0.02 + Math.random() * 0.12,
        dest: world,
      });
  }
}
/** Into the air fence: a big soft thud and the air going out. */
function fence(lvl) {
  tone(70, 0.4, { type: 'sine', to: 28, v: 0.3 + lvl * 0.5, att: 0.006, dest: world });
  noise(0.5, { type: 'lowpass', f: 500, fTo: 120, q: 0.8, v: 0.25 + lvl * 0.4, att: 0.01, dest: world });
}
/** Unburnt fuel going off in the pipe. */
function pop(v, at = 0) {
  noise(0.045 + Math.random() * 0.03, {
    f: 420 + Math.random() * 500,
    q: 0.8,
    v,
    att: 0.002,
    at,
    dest: world,
  });
  tone(150 + Math.random() * 60, 0.05, { type: 'square', to: 70, v: v * 0.35, att: 0.002, at, dest: world });
}
function cheer(v, dur = 2.6) {
  if (!ctx) return;
  noise(dur, { f: 700, fTo: 1000, q: 0.5, v, att: dur * 0.2 });
  noise(dur * 0.9, { f: 1500, fTo: 1250, q: 0.8, v: v * 0.6, att: dur * 0.25, at: 0.1 });
  for (let i = 0; i < 4; i++)
    tone(1900 + Math.random() * 900, 0.3 + Math.random() * 0.3, {
      type: 'sine',
      to: 2300 + Math.random() * 600,
      v: v * 0.05,
      at: 0.2 + Math.random() * dur * 0.6,
    });
}
function arp(notes, gap, dur, type, v, at = 0) {
  notes.forEach((f, i) => tone(f, dur, { type, v, at: at + i * gap }));
}

export const sfx = {
  click: () => {
    noise(0.03, { type: 'highpass', f: 2600, q: 0.7, v: 0.07, att: 0.002 });
    tone(620, 0.045, { type: 'triangle', v: 0.1, att: 0.002 });
  },
  back: () => {
    noise(0.03, { type: 'highpass', f: 1800, q: 0.7, v: 0.06, att: 0.002 });
    tone(410, 0.055, { type: 'triangle', v: 0.09, att: 0.002 });
  },
  buy: () => {
    // a ratchet and a clean note
    for (let i = 0; i < 5; i++)
      noise(0.02, { type: 'highpass', f: 3200, q: 1, v: 0.08, att: 0.001, at: i * 0.045 });
    tone(880, 0.3, { type: 'triangle', v: 0.13, at: 0.24 });
    tone(1319, 0.35, { type: 'sine', v: 0.08, at: 0.24 });
  },
  nope: () => tone(165, 0.18, { type: 'sawtooth', v: 0.09 }),
  results: () => sweep(0.1),
};

function fanfare(place, n) {
  setHype(false);
  const good = place <= 3;
  cheer(place === 1 ? 0.32 : good ? 0.24 : 0.12, place === 1 ? 4.5 : 3);
  if (place === 1) {
    arp([392, 523, 659, 784], 0.12, 0.24, 'triangle', 0.13);
    for (const [f, v] of [
      [784, 0.13],
      [988, 0.09],
      [1175, 0.08],
      [392, 0.08],
    ])
      tone(f, 1.4, { type: 'triangle', v, at: 0.5 });
  } else if (good || n === 1) {
    arp([392, 523, 659], 0.13, 0.22, 'triangle', 0.12);
    tone(784, 0.9, { type: 'triangle', v: 0.1, at: 0.42 });
  }
}

/* ---------- a race: your engine, the wind, the road, the others ---------- */
let rig = null;
const banks = {}; // the engine loops, by kind: { on: [buffers], off: [buffers] }
function bank(kind) {
  if (banks[kind]) return banks[kind];
  const sr = 32000; // (nothing in it above 12 kHz)
  const buf = (rpm, load) => {
    const d = engineLoop({ kind, rpm, load, sr });
    const b = ctx.createBuffer(1, d.length, sr);
    b.copyToChannel(d, 0);
    return b;
  };
  return (banks[kind] = { on: LOOPS.map((r) => buf(r, 1)), off: LOOPS.map((r) => buf(r, 0)) });
}
const kindOf = (r) => (r.def && r.def.shape && r.def.shape.pipes === 'i4' ? 'i4' : 'v4');

function makeRig(race) {
  const R = { dead: false };
  const bus = gainNode(world, 0); // gate: fades the whole rig for pause and end
  const t0 = ctx.currentTime;
  const srcs = [];
  const loop = (buf, to) => {
    const s = loopNoise(buf, to);
    srcs.push(s);
    return s;
  };
  const nz = loop(noiseBuf);
  const nz2 = loop(noiseBuf);
  /** An engine: eight loops, of which at most four are heard at once. */
  const engine = (kind, to, both = true) => {
    const B = bank(kind);
    const out = gainNode(to, 0);
    const V = [];
    for (const load of both ? ['on', 'off'] : ['on'])
      B[load].forEach((b, i) => {
        const g = gainNode(out, 0);
        V.push({ load, i, g, s: loop(b, g) });
      });
    return {
      out,
      /** rpm, load 0..1, level, doppler. */
      set(rpm, load, level, dop = 1, tau = 0.03) {
        const M = blend(clamp(rpm, 2600, 19500));
        for (const v of V) {
          const m = M.find((q) => q[0] === v.i);
          const w = both ? (v.load === 'on' ? Math.sqrt(load) : Math.sqrt(1 - load)) : 1;
          P(v.g.gain, m ? m[1] * w : 0, tau);
          if (m) P(v.s.playbackRate, m[2] * dop, tau);
        }
        P(out.gain, level, tau);
      },
    };
  };
  const me = race.player || race.focus;
  // yours: the pipe behind you, and the intake howling under your chin with the gas open
  const eq = filt('peaking', 2400, 0.8, bus);
  eq.gain.value = 2;
  const mine = engine(kindOf(me), eq);
  const inG = gainNode(bus, 0);
  const inF = filt('bandpass', 700, 1.4, inG);
  nz.connect(inF);
  // gears and chain: a thin whine that follows the road speed
  const whG = gainNode(bus, 0);
  const wh = oscNode('triangle', 900, whG);
  srcs.push(wh);
  // wind: a body that rises with speed, hiss at the top, and buffets in someone's wake
  const wiG = gainNode(bus, 0);
  const wiF = filt('bandpass', 500, 0.5, wiG);
  nz2.connect(wiF);
  const hiG = gainNode(bus, 0);
  nz.connect(filt('highpass', 4200, 0.5, hiG));
  // the road: kerbs drum, grass swishes, gravel rattles
  const kbG = gainNode(bus, 0);
  const kb = oscNode('sawtooth', 40, filt('lowpass', 260, 2, kbG));
  srcs.push(kb);
  const gsG = gainNode(bus, 0);
  nz2.connect(filt('bandpass', 1700, 0.7, gsG));
  const grG = gainNode(bus, 0);
  nz.connect(filt('lowpass', 300, 2, grG));
  const gcG = gainNode(bus, 0);
  loop(crackBuf, filt('highpass', 700, 0.7, gcG));
  // a knee on the road, a bike sliding on its side
  const knG = gainNode(bus, 0);
  nz.connect(filt('bandpass', 2700, 1.6, knG));
  const slG = gainNode(bus, 0);
  const slF = filt('bandpass', 2300, 2.2, slG);
  nz2.connect(slF);
  const smG = gainNode(bus, 0);
  const sm = oscNode('sawtooth', 240, filt('bandpass', 1500, 8, smG));
  srcs.push(sm);
  // a tyre letting go, carbon brakes
  const tyG = gainNode(bus, 0);
  const tyF = filt('bandpass', 1050, 7, tyG);
  nz2.connect(tyF);
  const brG = gainNode(bus, 0);
  nz.connect(filt('bandpass', 1900, 5, brG));
  // the crowd
  const crG = gainNode(bus, 0);
  nz2.connect(filt('bandpass', 760, 0.6, crG));
  // the two bikes nearest to you
  const hasPan = !!ctx.createStereoPanner;
  const voices = [0, 1].map(() => {
    const out = hasPan ? cnt(ctx.createStereoPanner()) : gainNode(null, 1);
    out.connect(bus);
    const lp = filt('lowpass', 3000, 0.6, out);
    return { r: null, out, lp, e: engine('v4', lp, false), pan: hasPan ? out.pan : null };
  });
  for (const s of srcs) s.start(t0, s.buffer ? Math.random() * s.buffer.duration * 0.9 : 0);

  const st = { t: 0, gear: 0, cut: 0, load: 0, pop: 0 };
  R.mix = {};
  /** Live levels, read only by audioDebug(). */
  R.probe = () => ({
    gate: bus.gain.value,
    engine: mine.out.gain.value,
    wind: wiG.gain.value,
    kerb: kbG.gain.value,
    grass: gsG.gain.value,
    gravel: grG.gain.value,
    knee: knG.gain.value,
    slide: slG.gain.value,
    tyre: tyG.gain.value,
    brake: brG.gain.value,
    crowd: crG.gain.value,
    voices: voices.map((v) => ({
      id: v.r && v.r.id,
      gain: v.e.out.gain.value,
      pan: v.pan ? v.pan.value : 0,
    })),
  });
  R.gate = (on) => P(bus.gain, on, on ? 0.12 : 0.07);
  /** Everything there is to hear of one moment of the race. */
  R.frame = (race, dt) => {
    st.t += dt;
    const p = race.player || race.focus;
    const u = p.u || 0;
    const sp = clamp(u / 95, 0, 1.15);
    const c = p.crash;
    const helmet = race.camMode === 'helmet' && race.own === false;
    const tv = race.cam && race.cam.mode === 'tv';
    const rough = 0.7 + Math.random() * 0.6;
    const gust =
      1 +
      0.16 * Math.sin(st.t * 0.7) +
      0.1 * Math.sin(st.t * 1.9 + 1) +
      (p.draft || 0) * 0.5 * Math.sin(st.t * 23);
    // the gas pedal of the sound: quick on, quick off, off for a blink at every gear change
    st.load += ((c ? 0 : p.gas || 0) - st.load) * (1 - Math.exp(-dt * 26));
    const cut = p.cut > 0 ? 0.25 : 1;
    const e = race.camera.position;
    const away = Math.hypot(p.pos.x - e.x, p.pos.y - e.y, p.pos.z - e.z);
    const near1 = 1 / (1 + (away / 16) ** 2);
    const alive = c ? clamp(1 - c.t * 0.9, 0, 1) : 1;
    const lvl =
      (0.13 + 0.17 * st.load + 0.08 * clamp(p.rpm / 18600, 0, 1)) * cut * alive * (tv ? 0.35 + near1 : 1);
    mine.set(p.rpm + (p.spin || 0) * 500 * Math.random(), st.load, lvl, 1, 0.02);
    P(inF.frequency, 380 + p.rpm * 0.055);
    P(inG.gain, st.load * 0.07 * clamp(p.rpm / 15000, 0, 1) * alive);
    P(wh.frequency, 260 + u * 26);
    P(whG.gain, (helmet ? 0.012 : 0.006) * smooth(4, 40, u) * alive);
    P(wiF.frequency, 260 + sp * 900);
    P(
      wiG.gain,
      (tv ? 0.02 : (0.012 + 0.24 * sp * sp * (1 - 0.35 * (p.tuck || 0))) * (helmet ? 1.25 : 0.8)) * gust,
    );
    P(hiG.gain, tv ? 0 : 0.03 * sp ** 3 * gust);
    // helmet on: the high notes stay outside
    P(tunLP.frequency, helmet ? 3800 : 20000, 0.1);
    const g = c ? c.y < 0.02 : true;
    const roll = smooth(2, 35, u);
    const under = p.under || 0;
    P(kb.frequency, clamp(u / 0.75, 8, 130));
    P(kbG.gain, under === 1 && g ? 0.34 * roll : 0, 0.03);
    P(gsG.gain, under === 3 && g ? 0.12 * roll * rough : 0, 0.03);
    P(grG.gain, under === 4 && g ? 0.55 * roll * rough : 0, 0.03);
    P(gcG.gain, under === 4 && g ? 0.7 * roll : 0, 0.03);
    const L = Math.abs(p.lean || 0);
    P(knG.gain, !c && p.under < 3 ? 0.05 * smooth(0.84, 1, L) * smooth(12, 30, u) * rough : 0, 0.04);
    const sl = c && g && under < 3 ? clamp(u / 30, 0, 1) : 0;
    P(slG.gain, sl * 0.4 * rough, 0.02);
    P(slF.frequency, 1700 + Math.random() * 1300, 0.02);
    P(smG.gain, sl * 0.08, 0.02);
    P(sm.frequency, 190 + u * 4 + Math.random() * 60, 0.02);
    P(
      tyG.gain,
      !c && under < 3
        ? clamp(Math.abs(p.slide || 0) * 5 + (p.stop || 0) * 6 + (p.risk || 0) * 0.5 - 0.12, 0, 1) *
            0.22 *
            smooth(8, 25, u)
        : 0,
      0.04,
    );
    P(tyF.frequency, 850 + u * 5 + Math.random() * 60);
    P(brG.gain, c ? 0 : (p.brake || 0) * 0.05 * smooth(12, 50, u));
    // off the gas high up, unburnt fuel goes off in the pipe
    if (!c && st.load < 0.25 && p.rpm > 9500 && u > 15) {
      st.pop -= dt;
      if (st.pop < 0) {
        st.pop = 0.05 + Math.random() * 0.24;
        pop((0.05 + Math.random() * 0.09) * (tv ? near1 + 0.2 : 1));
      }
    } else st.pop = 0.08;
    // people: along the start straight, and wherever else there are stands
    const half = race.L;
    const s = ((p.d % half) + half) % half;
    const line = Math.min(s, half - s);
    const crowd =
      race.state === 'intro' || race.state === 'count'
        ? 0.09
        : 0.02 + 0.12 * smooth(420, 60, line) + (race.state === 'finished' ? 0.06 : 0);
    P(crG.gain, crowd * (1 + 0.25 * Math.sin(st.t * 1.3) * Math.sin(st.t * 0.47)), 0.2);
    // walls close by throw it all back (the streets of the night circuit)
    P(tunSend.gain, race.def.theme === 'city' ? 0.2 : 0.05, 0.2);
    R.others(race, p);
    R.mix = { rpm: Math.round(p.rpm), load: +st.load.toFixed(2), u: +u.toFixed(1), lvl: +lvl.toFixed(3) };
  };
  /** The two nearest: panned, and their pitch bent as they come past. */
  R.others = (race, me) => {
    const E = race.camera.matrixWorld.elements;
    const [lx, ly, lz] = [E[12], E[13], E[14]];
    const list = [];
    for (const o of race.racers) {
      if (o.gone) continue;
      if (o === me || !o.pos) continue;
      const dd = (o.pos.x - lx) ** 2 + (o.pos.y - ly) ** 2 + (o.pos.z - lz) ** 2;
      if (dd > 170 * 170) continue;
      if (list.length < 2) list.push([dd, o]);
      else if (dd < Math.max(list[0][0], list[1][0])) list[list[0][0] > list[1][0] ? 0 : 1] = [dd, o];
    }
    // a bike keeps the voice it has, so its sound does not jump
    for (const v of voices) if (v.r && !list.some((q) => q[1] === v.r)) v.r = null;
    for (const [, o] of list) {
      if (voices.some((v) => v.r === o)) continue;
      const v = voices.find((q) => !q.r);
      if (v) ((v.r = o), (v.fresh = true));
    }
    const tv = race.cam && race.cam.mode === 'tv';
    for (const v of voices) {
      const o = v.r;
      if (!o) {
        P(v.e.out.gain, 0, 0.1);
        continue;
      }
      const [dx, dy, dz] = [o.pos.x - lx, o.pos.y - ly, o.pos.z - lz];
      const dist = Math.max(1, Math.hypot(dx, dy, dz));
      const vs = -(o.vel.x * dx + o.vel.y * dy + o.vel.z * dz) / dist; // coming closer: +
      const vl = tv ? 0 : (me.vel.x * dx + me.vel.y * dy + me.vel.z * dz) / dist;
      const dop = clamp((343 + vl) / (343 - vs), 0.6, 1.7);
      const tau = v.fresh ? 0.01 : 0.05;
      v.fresh = false;
      const q = dist / 11;
      v.e.set(
        o.crash ? 4000 : o.rpm || 6000,
        1,
        o.crash ? 0 : (0.16 + 0.14 * (o.gas || 0)) / (1 + q * q * 0.8),
        dop,
        tau,
      );
      P(v.lp.frequency, 900 + 9000 / (1 + dist / 16), tau);
      if (v.pan) P(v.pan, clamp(((dx * E[0] + dy * E[1] + dz * E[2]) / dist) * 0.8, -1, 1), 0.05);
    }
  };
  R.stop = () => {
    if (R.dead) return;
    R.dead = true;
    if (rig === R) rig = null;
    const t = ctx.currentTime;
    musDuck.gain.setTargetAtTime(1, t, 0.3);
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0, t, 0.12);
    P(tunSend.gain, 0, 0.3);
    P(tunLP.frequency, 20000, 0.3);
    for (const s of srcs) s.stop(t + 0.8);
    nz.onended = () => {
      bus.disconnect();
      for (const s of srcs) s.disconnect();
      for (const v of voices) v.out.disconnect();
    };
  };
  R.api = { _rig: R, stop: R.stop };
  return R;
}

let boundRace = null;
/** Call every frame while a race exists (after it has moved), paused or not. */
export function audioFrame(race, dt) {
  if (!ctx || !race) return;
  boundRace = race;
  let R = race.engine && race.engine._rig;
  if (!R || R.dead) {
    if (rig) rig.stop(); // one race, one engine
    setHype(false);
    rig = R = makeRig(race);
    race.engine = R.api; // (race.destroy() stops it)
  }
  if (race.paused) return R.gate(0);
  // after the flag the engines settle into the background behind the results
  R.fin = race.state === 'finished' ? (R.fin || 0) + dt : 0;
  R.gate((1 - 0.55 * smooth(3, 6, R.fin)) * (race.fade > 0.05 ? 1 - race.fade * 0.8 : 1));
  R.frame(race, clamp(dt || 1 / 60, 0.001, 0.1));
}

/* ---------- what happens in a race ---------- */
const lastEv = {};
function near(pos) {
  const f = boundRace && boundRace.camera;
  if (!f || !pos) return 0;
  const q = f.position.distanceTo(pos) / 13;
  return 1 / (1 + q * q);
}
const isMe = (r) => !!r && r.kind === 'player';
function limit(key, ms) {
  const t = nowMs();
  if (lastEv[key] && t - lastEv[key] < ms) return true;
  lastEv[key] = t;
  return false;
}
let hype = false;
function setHype(on) {
  hype = on;
  if (seq) seq.hype = on;
}

/** Race events (see race.js): plays what they sound like. */
export function audioEvent(type, d = {}) {
  if (!ctx) return;
  switch (type) {
    case 'lights':
      if (d.n > 0) {
        tone(494, 0.16, { type: 'square', v: 0.07 });
        tone(988, 0.14, { type: 'sine', v: 0.06 });
        musDuck.gain.setTargetAtTime(0.35, ctx.currentTime, 0.15);
      }
      break;
    case 'go':
      musDuck.gain.setTargetAtTime(1, ctx.currentTime + 0.5, 0.9);
      cheer(0.16, 3);
      break;
    case 'shift':
      if (!isMe(d.r)) {
        const a = near(d.r.pos);
        if (a > 0.2 && d.up) pop(a * 0.1);
        break;
      }
      // the ignition cuts for a blink: a crack from the pipe going up, a clunk going down
      if (d.up) pop(0.17);
      else noise(0.05, { f: 900, q: 1.2, v: 0.09, att: 0.002, dest: world });
      break;
    case 'fall': {
      const a = isMe(d.r) ? 1 : near(d.r.pos);
      if (a < 0.05) break;
      impact((d.kind === 'low' ? 0.45 : 0.85) * a, true);
      noise(0.7, { f: 2600, fTo: 1500, q: 1.4, v: 0.3 * a, att: 0.01, dest: world });
      if (isMe(d.r)) {
        musDuck.gain.setTargetAtTime(0.25, ctx.currentTime, 0.08);
        musDuck.gain.setTargetAtTime(1, ctx.currentTime + 2.6, 0.7);
        noise(1.6, { f: 620, fTo: 420, q: 0.7, v: 0.1, att: 0.2 }); // the stands gasp
      }
      break;
    }
    case 'scrape': {
      const a = isMe(d.r) ? 1 : near(d.r.pos);
      if (a > 0.06 && !limit(`scrape${d.r.id}`, 90)) impact(clamp((d.hit || 1) / 9, 0.1, 0.8) * a, true);
      break;
    }
    case 'wall':
    case 'bump': {
      const mine = type === 'wall' ? isMe(d.r) : isMe(d.a) || isMe(d.b);
      const a = mine ? 1 : near(d.pos) * 0.8;
      const lvl = clamp((d.hit || 0) / 14, 0, 1) * a;
      const who = type === 'wall' ? d.r && d.r.id : `${d.a && d.a.id}|${d.b && d.b.id}`;
      if (lvl < 0.03 || limit(type + who, 90)) break;
      if (type === 'wall' && d.soft) fence(lvl);
      else impact(type === 'bump' ? lvl * 0.7 + 0.08 * a : lvl, type === 'wall');
      break;
    }
    case 'sector':
      if (isMe(d.r) && (d.col === 'purple' || d.col === 'green') && d.own)
        tone(d.col === 'purple' ? 1568 : 1175, 0.12, { type: 'sine', v: 0.05 });
      break;
    case 'lap': {
      if (!isMe(d.r)) break;
      const laps = boundRace && boundRace.laps;
      if (laps && d.lap >= laps) break; // the finish has a sound of its own
      if (laps && d.lap === laps - 1 && boundRace.mode !== 'trial') {
        setHype(true);
        // the bell for the last lap
        for (const at of [0, 0.34, 0.68])
          for (const [k, v] of [
            [1, 0.13],
            [2.76, 0.06],
            [5.4, 0.03],
          ])
            tone(1245 * k, 0.7, { type: 'sine', v, att: 0.002, at });
      } else if (d.fastest) arp([784, 988, 1319], 0.08, 0.2, 'triangle', 0.09);
      break;
    }
    case 'finish':
      if (isMe(d.r)) fanfare(d.place || 9, boundRace && boundRace.racers.length);
      break;
    case 'launch':
      if (isMe(d.r) && d.grade === 'perfect') arp([880, 1319], 0.07, 0.16, 'triangle', 0.08);
      break;
    case 'limit':
      if (isMe(d.r)) tone(330, 0.16, { type: 'square', v: 0.05 });
      break;
    case 'overtake':
      if (!isMe(d.r) || limit('overtake', 400)) break;
      if (d.gained > 0) arp([784, 1047], 0.06, 0.1, 'triangle', 0.07);
      else tone(440, 0.16, { type: 'triangle', to: 349, v: 0.05 });
      break;
  }
}

/** Debug numbers: nodes ever made, one-shots playing, and the current engine mix. */
let meterA = null,
  meterBuf = null;
function meterPeak() {
  if (!meterA) {
    meterA = ctx.createAnalyser();
    meterA.fftSize = 2048;
    meterBuf = new Float32Array(2048);
    limiterNode.connect(meterA);
  }
  meterA.getFloatTimeDomainData(meterBuf);
  let pk = 0,
    sq = 0;
  for (let i = 0; i < meterBuf.length; i++) {
    pk = Math.max(pk, Math.abs(meterBuf[i]));
    sq += meterBuf[i] * meterBuf[i];
  }
  return { peak: pk, rms: Math.sqrt(sq / meterBuf.length) };
}
/** pass meter = true to also get the peak level after the limiter over the last ~40 ms */
export function audioDebug(meter) {
  if (meter && !ctx) meter = false;
  return {
    state: ctx ? ctx.state : 'none',
    time: ctx ? ctx.currentTime : 0,
    nodes: stats.nodes,
    live: stats.live,
    musicLive: stats.music,
    peakLive: stats.peakLive,
    skipped: stats.skipped,
    meter: meter ? meterPeak() : undefined,
    rig: rig ? { mix: { ...rig.mix }, live: rig.probe() } : null,
    music: seq ? { kind: seq.kind, hype: seq.hype } : null,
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
  wantMusic = kind;
  if (!ctx || !kicked) return; // starts on the first tap
  if (seq && seq.kind === kind) return;
  stopMusic();
  wantMusic = kind;
  const race = kind === 'race';
  const bpm = race ? 128 : 96,
    step = 60 / bpm / 4;
  // shared buses, so a note is just an oscillator and a gain
  const bus = gainNode(musG, 0);
  bus.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
  const pump = gainNode(bus, 1); // ducks under the kick (sidechain feel)
  const bassF = filt('lowpass', race ? 650 : 500, race ? 4 : 1, pump);
  const padF = filt('lowpass', race ? 1100 : 1500, 0.7, pump);
  const leadIn = gainNode(bus, 1);
  const echo = cnt(ctx.createDelay(1));
  echo.delayTime.value = step * 3;
  const echoF = filt('lowpass', 2400, 0.5),
    echoOut = gainNode(bus, 0.28);
  leadIn.connect(echo);
  echo.connect(echoF);
  echoF.connect(gainNode(echo, 0.33));
  echoF.connect(echoOut);
  const hatF = filt('highpass', 7000, 0.7, bus),
    snF = filt('bandpass', 1800, 0.9, bus);
  const s = { kind, bus, next: ctx.currentTime + 0.1, n: 0, timer: 0, hype: race && hype };
  s.nodes = [bus, pump, bassF, padF, leadIn, echo, echoF, echoOut, hatF, snF];
  const note = (m, t, dur, type, v, to, det = 0) => {
    const o = oscNode(type, mtof(m)),
      g = gainNode(to, 0);
    o.detune.value = det;
    o.connect(g);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.05);
    musicShot(o, o, g);
  };
  const hit = (t, dur, v, to) => {
    const src = cnt(ctx.createBufferSource()),
      g = gainNode(to, 0);
    src.buffer = noiseBuf;
    src.connect(g);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    musicShot(src, src, g);
  };
  const kick = (t) => {
    const o = oscNode('sine', 140),
      g = gainNode(bus, 0);
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    o.connect(g);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.start(t);
    o.stop(t + 0.35);
    musicShot(o, o, g);
    pump.gain.setValueAtTime(0.5, t);
    pump.gain.linearRampToValueAtTime(1, t + step * 2.5);
  };
  const tick = () => {
    if (ctx.state !== 'running') return;
    if (s.next < ctx.currentTime - 0.05) s.next = ctx.currentTime + 0.02; // timers were throttled: skip, don't burst
    while (s.next < ctx.currentTime + 0.15) {
      const t = s.next,
        n = s.n,
        bar = Math.floor(n / 16) % 4,
        st = n % 16,
        ch = CHORDS[bar],
        hy = s.hype;
      if (race) {
        if (st % 4 === 0) kick(t);
        if (st === 4 || st === 12) {
          hit(t, 0.2, 0.32, snF);
          note(ch[0] + 12, t, 0.08, 'triangle', 0.05, bus);
        }
        if (st % 2 === 0 || hy)
          hit(t, st % 4 === 2 ? 0.09 : 0.04, st % 4 === 2 ? 0.16 : hy ? 0.05 : 0.08, hatF);
        const bass = [0, 0, 12, 0, 0, 12, 0, 7][st % 8];
        note(ch[0] - 24 + bass, t, step * 0.9, 'sawtooth', 0.18, bassF);
        if (st % 4 === 2) note(ch[((st / 2) % 3) | 0] + 12, t, step * 1.5, 'square', 0.035, leadIn);
        if (hy && st % 2 === 1) note(ch[(n >> 1) % 3] + 24, t, step * 0.8, 'square', 0.022, leadIn);
        if (st === 0) {
          ch.forEach((m) => note(m, t, step * 15, 'sawtooth', 0.022, padF, -7));
          ch.forEach((m) => note(m, t, step * 15, 'sawtooth', 0.018, padF, 7));
          padF.frequency.setValueAtTime(hy ? 1600 : 900, t);
          padF.frequency.linearRampToValueAtTime(hy ? 2600 : 1500, t + step * 14);
        }
      } else {
        if (st === 0) ch.forEach((m) => note(m, t, step * 16, 'triangle', 0.06, padF));
        if (st % 2 === 0)
          note(ch[(st / 2) % 3] + 12 + (st % 8 === 6 ? 7 : 0), t, step * 1.8, 'sine', 0.05, leadIn);
        if (st % 8 === 0) note(ch[0] - 12, t, step * 7, 'sine', 0.12, bassF);
        if (st % 4 === 2) hit(t, 0.04, 0.03, hatF);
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
  wantMusic = null;
  if (!seq) return;
  const s = seq;
  seq = null;
  clearInterval(s.timer);
  if (ctx) {
    s.bus.gain.cancelScheduledValues(ctx.currentTime);
    s.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    setTimeout(() => s.nodes.forEach((n) => n.disconnect()), 1500);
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
