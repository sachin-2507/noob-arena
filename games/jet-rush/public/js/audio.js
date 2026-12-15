// Sound: effects, the jets' engines, wind, tunnels and music, all made with the Web Audio API (no sound files).
//
// Graph (built once, on the first tap or key press):
//   one-shots / UI ──────────────────────────────┐
//   world (engines, wind, impacts) ─ tunnel LP ──┤
//                    └─ tunnel send ─ echo FDN ──┴─ sfx (sound volume) ─ glue comp ─┐
//   music (music volume) ─ duck ────────────────────────────────────────────────────┴─ master ─ limiter ─ soft clip ─ out
//
// Per race: createEngine() builds one "rig" (the player's turbine, rumble, exhaust, afterburner, cushion, wind,
// gravel, scrape, drift and air-brake layers plus two pass-by voices for nearby jets). audioFrame(race, dt)
// drives it every frame from the physics state; without audioFrame the old engine.set() calls still work.
// audioEvent(type, data) plays the race events (impacts, landings, boosts, pads, countdown, laps, finish...).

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

/* ---------- legacy effects (menus use these; race ones step aside once audioEvent is wired) ---------- */
const wired = {}; // event groups race.js already sends
const legacyAt = {};
const legacy = (group, fn) => () => {
  if (wired[group]) return; // race.js sends this event now: audioEvent plays the richer version
  legacyAt[group] = nowMs();
  fn();
};

function beep(final) {
  tone(final ? 1320 : 660, final ? 0.75 : 0.26, { type: 'square', v: 0.11 });
  tone(final ? 1980 : 1320, final ? 0.6 : 0.2, { type: 'sine', v: 0.07 });
  if (final) {
    tone(1660, 0.7, { type: 'triangle', v: 0.06 });
    noise(0.6, { f: 1200, fTo: 6000, q: 0.8, v: 0.08 });
  }
}
function padWhoosh(v = 1, dest = world) {
  noise(0.75, { f: 380, fTo: 5200, q: 2, v: 0.34 * v, dest });
  tone(220, 0.6, { type: 'sawtooth', to: 880, v: 0.05 * v, dest });
  tone(1760, 0.35, { type: 'triangle', v: 0.035 * v, at: 0.05, dest });
}
function ignite() {
  tone(55, 0.45, { type: 'sine', to: 160, v: 0.32, dest: world });
  noise(0.09, { type: 'lowpass', f: 900, q: 0.7, v: 0.35, att: 0.003, dest: world }); // the pop
  noise(0.6, { f: 220, fTo: 2600, q: 1.2, v: 0.3, att: 0.02, dest: world });
}
function impact(lvl, metal) {
  lvl = clamp(lvl, 0, 1);
  if (lvl < 0.02) return;
  tone(metal ? 120 : 95, 0.18 + lvl * 0.25, {
    type: 'sine',
    to: 36,
    v: 0.2 + lvl * 0.5,
    att: 0.003,
    dest: world,
  });
  noise(0.1 + lvl * 0.22, { f: metal ? 1100 : 700, q: 0.8, v: 0.12 + lvl * 0.38, att: 0.002, dest: world });
  if (lvl > 0.15) {
    // a clang of a few inharmonic partials: bent metal, never the same twice
    const base = (metal ? 380 : 240) * (0.9 + Math.random() * 0.2);
    for (const [k, a] of [
      [1, 1],
      [2.76, 0.7],
      [5.4, 0.45],
    ])
      tone(base * k, 0.2 + lvl * 0.45, {
        type: 'triangle',
        v: (0.02 + lvl * 0.06) * a,
        att: 0.002,
        dest: world,
      });
    noise(0.25 + lvl * 0.2, {
      type: 'highpass',
      f: 3500,
      q: 0.7,
      v: 0.05 + lvl * 0.1,
      att: 0.004,
      dest: world,
    });
  }
}
function land(air, hit) {
  const lvl = clamp(air / 1.4, 0, 1) * 0.6 + clamp(hit / 14, 0, 1) * 0.4;
  tone(85, 0.25 + lvl * 0.2, { type: 'sine', to: 30, v: 0.22 + lvl * 0.45, att: 0.004, dest: world });
  noise(0.22 + lvl * 0.15, { type: 'lowpass', f: 320, q: 1, v: 0.15 + lvl * 0.35, att: 0.004, dest: world });
  noise(0.45, { f: 1500, fTo: 400, q: 1.2, v: 0.1 + lvl * 0.08, dest: world }); // the air cushion catching
}
function arp(notes, gap, dur, type, v, at = 0) {
  notes.forEach((f, i) => tone(f, dur, { type, v, at: at + i * gap }));
}

export const sfx = {
  click: () => tone(880, 0.06, { type: 'triangle', v: 0.12 }),
  back: () => tone(520, 0.07, { type: 'triangle', v: 0.1 }),
  count: legacy('countdown', () => beep(false)),
  go: legacy('countdown', () => beep(true)),
  coin: () => {
    tone(1568, 0.08, { type: 'square', v: 0.07 });
    tone(2093, 0.2, { type: 'square', v: 0.07, at: 0.07 });
  },
  pad: legacy('pad', () => padWhoosh(1, sfxG)),
  boost: legacy('boost', () => (ctx ? ignite() : 0)),
  thud: legacy('impact', () => (ctx ? impact(0.45, false) : 0)),
  lap: legacy('lap', () => arp([784, 988, 1175], 0.09, 0.18, 'triangle', 0.14)),
  final: () => {
    setHype(true);
    legacy('lap', () => arp([659, 659, 988], 0.16, 0.22, 'square', 0.1))();
  },
  finish: legacy('finish', () => fanfare(1)),
  buy: () => {
    tone(1047, 0.1, { type: 'triangle', v: 0.14 });
    tone(1568, 0.25, { type: 'triangle', v: 0.14, at: 0.08 });
  },
  nope: () => tone(180, 0.2, { type: 'sawtooth', v: 0.1 }),
  perfect: () => arp([880, 1109, 1319, 1760], 0.06, 0.15, 'triangle', 0.12),
};

function fanfare(place) {
  setHype(false);
  if (place === 1) {
    arp([523, 659, 784, 1047], 0.11, 0.22, 'triangle', 0.15);
    arp([392, 523, 659, 784], 0.11, 0.22, 'square', 0.04);
    tone(1047, 1.1, { type: 'triangle', v: 0.15, at: 0.5 });
    tone(1319, 1.1, { type: 'triangle', v: 0.1, at: 0.5 });
    tone(1568, 1.1, { type: 'sine', v: 0.08, at: 0.5 });
    noise(1.2, { type: 'highpass', f: 6000, q: 0.5, v: 0.05, at: 0.5 });
  } else if (place <= 3) {
    arp([523, 659, 784], 0.12, 0.2, 'triangle', 0.14);
    tone(1047, 0.8, { type: 'triangle', v: 0.12, at: 0.38 });
    tone(784, 0.8, { type: 'sine', v: 0.07, at: 0.38 });
  } else {
    arp([523, 494], 0.16, 0.25, 'triangle', 0.12);
    tone(440, 0.7, { type: 'triangle', v: 0.1, at: 0.32 });
  }
}

/* ---------- the player's engine rig ---------- */
let rig = null;

function makeRig() {
  const R = { dead: false, framed: false, frameAt: -1e9, race: null };
  const bus = gainNode(world, 0); // gate: fades the whole rig for pause / end
  const eng = gainNode(bus, 1);
  const nz = loopNoise(noiseBuf),
    nz2 = loopNoise(noiseBuf),
    cr = loopNoise(crackBuf);
  // turbine whine: a sine and an inharmonic triangle (blade pass), with a little shimmer
  const wG = gainNode(eng, 0);
  const w1 = oscNode('sine', 700, wG),
    w2 = oscNode('triangle', 1050, gainNode(wG, 0.22));
  const lfo = oscNode('sine', 6.3);
  lfo.connect(gainNode(w1.detune, 7));
  // low rumble: a sawtooth through a lowpass, plus a sub sine
  const rG = gainNode(eng, 0);
  const rLP = filt('lowpass', 200, 1.3, rG);
  const r1 = oscNode('sawtooth', 40, rLP),
    r2 = oscNode('sine', 20, gainNode(rG, 0.7));
  // exhaust roar
  const exG = gainNode(eng, 0),
    exF = filt('bandpass', 500, 0.8, exG);
  nz.connect(exF);
  // afterburner: dark roaring noise, a sub saw and popping crackle
  const abG = gainNode(eng, 0),
    abF = filt('lowpass', 700, 0.7, abG);
  nz2.connect(abF);
  const abSub = oscNode('sawtooth', 45, gainNode(abF, 0.35));
  const crG = gainNode(eng, 0);
  cr.connect(filt('bandpass', 1700, 0.6, crG));
  // the air cushion under the jet (ground effect), gone in the air
  const cuG = gainNode(bus, 0);
  nz.connect(filt('lowpass', 380, 0.8, cuG));
  // wind: a body that rises in pitch with speed, plus top-end hiss at high speed
  const wiG = gainNode(bus, 0),
    wiF = filt('bandpass', 600, 0.6, wiG);
  nz2.connect(wiF);
  const whG = gainNode(bus, 0);
  nz.connect(filt('highpass', 5200, 0.6, whG));
  // gravel: low rumble plus crunch
  const grG = gainNode(bus, 0),
    gcG = gainNode(bus, 0);
  nz.connect(filt('lowpass', 240, 3, grG));
  nz2.connect(filt('bandpass', 1100, 1.4, gcG));
  // wall scrape: bright hiss and a screeching metallic ring
  const scG = gainNode(bus, 0),
    scF = filt('bandpass', 3200, 3, scG);
  nz2.connect(scF);
  const smG = gainNode(bus, 0);
  const sm = oscNode('sawtooth', 210, filt('bandpass', 1500, 9, smG));
  // drift / slide hiss and air brakes
  const drG = gainNode(bus, 0),
    drF = filt('bandpass', 3600, 0.9, drG);
  nz.connect(drF);
  const brG = gainNode(bus, 0);
  nz2.connect(filt('bandpass', 650, 1.2, brG));
  // pass-by voices for the nearest two other jets
  const hasPan = !!ctx.createStereoPanner;
  const voices = [0, 1].map(() => {
    const out = hasPan ? cnt(ctx.createStereoPanner()) : gainNode(null, 1);
    out.connect(world);
    const g = gainNode(out, 0),
      lp = filt('lowpass', 3000, 0.7, g);
    const saw = oscNode('sawtooth', 60, gainNode(lp, 0.5)),
      wh = oscNode('sine', 1200, gainNode(lp, 0.12)),
      nf = filt('bandpass', 800, 0.9, gainNode(lp, 0.9));
    nz.connect(nf);
    return { r: null, out, g, lp, saw, wh, nf, pan: hasPan ? out.pan : null };
  });
  const srcs = [nz, nz2, cr, w1, w2, lfo, r1, r2, abSub, sm, ...voices.flatMap((v) => [v.saw, v.wh])];
  const t0 = ctx.currentTime;
  nz.start(t0, 0);
  nz2.start(t0, 0.9);
  cr.start(t0, Math.random());
  for (const s of srcs.slice(3)) s.start(t0);
  bus.gain.setTargetAtTime(1, t0, 0.25);

  const st = { rpm: 0, lastU: 0, acc: 0, lift: 0, t: 0, boost: 0, sc: 0, fin: 0 };
  R.mix = {};
  // live AudioParam values, read only by audioDebug()
  R.probe = () => ({
    gate: bus.gain.value,
    whineHz: w1.frequency.value,
    whine: wG.gain.value,
    rumbleHz: r1.frequency.value,
    rumble: rG.gain.value,
    exhaust: exG.gain.value,
    burner: abG.gain.value,
    crackle: crG.gain.value,
    cushion: cuG.gain.value,
    wind: wiG.gain.value,
    gravel: grG.gain.value,
    scrape: scG.gain.value,
    drift: drG.gain.value,
    brake: brG.gain.value,
    tunnelLP: tunLP.frequency.value,
    tunnelSend: tunSend.gain.value,
    voices: voices.map((v) => ({
      id: v.r && v.r.id,
      gain: v.g.gain.value,
      whineHz: v.wh.frequency.value,
      pan: v.pan ? v.pan.value : 0,
    })),
  });
  /** Apply a mix: every level 0..1-ish. */
  R.apply = (m, dt) => {
    st.t += dt;
    const rpm = (st.rpm +=
      (m.rpmT - st.rpm) * (1 - Math.exp(-dt / (m.rpmT > st.rpm ? (m.boost ? 0.3 : 0.55) : 0.9))));
    st.lift += ((m.air ? 1 : 0) - st.lift) * (1 - Math.exp(-dt / (m.air ? 0.25 : 0.08)));
    st.boost += ((m.boost ? 1 : 0) - st.boost) * (1 - Math.exp(-dt / (m.boost ? 0.06 : 0.35)));
    const lift = st.lift,
      b = st.boost,
      sp = m.speed,
      gust = 1 + 0.18 * Math.sin(st.t * 0.73) + 0.12 * Math.sin(st.t * 1.91 + 1.3),
      rough = 0.75 + Math.random() * 0.5;
    const wf = (650 + rpm * 2300) * (1 + 0.06 * lift);
    P(w1.frequency, wf);
    P(w2.frequency, wf * 1.507);
    P(wG.gain, 0.012 + 0.04 * rpm);
    P(r1.frequency, 32 + rpm * 46);
    P(r2.frequency, 16 + rpm * 23);
    P(rLP.frequency, 140 + rpm * 520 + b * 500);
    P(rG.gain, (0.12 + 0.11 * rpm) * (1 - 0.35 * lift));
    P(exF.frequency, 260 + rpm * 1200);
    P(exG.gain, 0.035 + 0.1 * rpm * rpm);
    P(abG.gain, b * 0.34);
    P(abF.frequency, 500 + 700 * b * rpm);
    P(abSub.frequency, 38 + rpm * 22);
    P(crG.gain, b * 0.3);
    P(cuG.gain, (0.04 + 0.09 * Math.min(1, sp)) * (1 - lift));
    P(wiF.frequency, 350 + Math.min(1.4, sp) * 1300);
    const s2 = Math.min(1.3, sp);
    P(wiG.gain, (0.02 + 0.15 * s2 * s2 + b * 0.04) * gust);
    P(whG.gain, 0.035 * s2 * s2 * s2 * gust);
    P(grG.gain, m.gravel * 0.5 * rough, 0.03);
    P(gcG.gain, m.gravel * 0.16 * rough, 0.03);
    st.sc += (m.scrape - st.sc) * (1 - Math.exp(-dt / (m.scrape > st.sc ? 0.02 : 0.08)));
    P(scG.gain, st.sc * 0.3 * rough, 0.02);
    P(scF.frequency, 2600 + 900 * Math.random(), 0.02);
    P(smG.gain, st.sc * 0.05, 0.02);
    P(sm.frequency, 170 + sp * 90 + Math.random() * 40, 0.02);
    P(drG.gain, m.drift * 0.16);
    P(drF.frequency, 2800 + m.drift * 2200);
    P(brG.gain, m.brake * 0.2);
    const tun = m.tunnel;
    P(tunLP.frequency, 2800 * Math.pow(20000 / 2800, 1 - tun), 0.12);
    P(tunSend.gain, tun * 0.55, 0.12);
    P(bus.gain, m.gate, m.gate ? 0.15 : 0.08);
    R.mix = m;
    R.rpm = rpm;
  };
  /** Nearby jets: pick the two closest, pan them, and bend their pitch with the doppler shift. */
  R.voices = (race, me) => {
    let b1 = null,
      b2 = null,
      d1 = 140 * 140,
      d2 = 140 * 140;
    const lx = me.pos.x,
      ly = me.pos.y,
      lz = me.pos.z;
    for (const o of race.racers) {
      if (o === me || o.gone || !o.pos) continue;
      const dx = o.pos.x - lx,
        dy = o.pos.y - ly,
        dz = o.pos.z - lz,
        dd = dx * dx + dy * dy + dz * dz;
      if (dd < d1) {
        b2 = b1;
        d2 = d1;
        b1 = o;
        d1 = dd;
      } else if (dd < d2) {
        b2 = o;
        d2 = dd;
      }
    }
    // keep a jet on the voice it already has, so its sound doesn't jump
    const [v0, v1] = voices;
    if (v0.r !== b1 && v0.r !== b2) v0.r = null;
    if (v1.r !== b1 && v1.r !== b2) v1.r = null;
    for (let k = 0; k < 2; k++) {
      const o = k ? b2 : b1;
      if (o && v0.r !== o && v1.r !== o) {
        const v = v0.r ? v1 : v0;
        v.r = o;
        v.fresh = true;
      }
    }
    const e = race.camera && race.camera.matrixWorld.elements;
    const mv = me.v || 0,
      mt = me.trav || me.fwd;
    for (const v of voices) {
      const o = v.r;
      if (!o) {
        P(v.g.gain, 0, 0.1);
        continue;
      }
      const dx = o.pos.x - lx,
        dy = o.pos.y - ly,
        dz = o.pos.z - lz,
        dist = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
      // radial speeds along the line from the other jet to us (positive = closing in)
      const ot = o.trav || o.fwd,
        ov = o.v || 0;
      const vs = -(ot.x * dx + ot.y * dy + ot.z * dz) * (ov / dist),
        vl = (mt.x * dx + mt.y * dy + mt.z * dz) * (mv / dist);
      const dop = clamp((343 + vl) / (343 - vs), 0.6, 1.7);
      const rp = 0.3 + 0.7 * clamp(ov / 100, 0, 1) + (o.boosting ? 0.25 : 0);
      const tau = v.fresh ? 0.01 : 0.06;
      v.fresh = false;
      P(v.saw.frequency, (36 + rp * 50) * dop, tau);
      P(v.wh.frequency, (750 + rp * 1900) * dop, tau);
      P(v.nf.frequency, (450 + rp * 900) * dop, tau);
      P(v.lp.frequency, 700 + 6000 / (1 + dist / 18), tau);
      const q = dist / 10;
      P(v.g.gain, ((o.boosting ? 0.75 : 0.55) * (0.3 + 0.7 * clamp(ov / 60, 0, 1))) / (1 + q * q), 0.05);
      if (v.pan && e) P(v.pan, clamp(((dx * e[0] + dy * e[1] + dz * e[2]) / dist) * 0.85, -1, 1), 0.05);
    }
  };
  R.silenceVoices = () => {
    for (const v of voices) {
      v.r = null;
      P(v.g.gain, 0, 0.08);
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
      for (const v of voices) v.out.disconnect();
    };
  };
  // the old API (race.js): used until audioFrame takes over, and while the race is paused
  const leg = {
    speed: 0,
    rpmT: 0,
    boost: false,
    air: false,
    tunnel: 0,
    gravel: 0,
    scrape: 0,
    drift: 0,
    brake: 0,
    gate: 1,
  };
  let lastSet = 0;
  R.api = {
    _rig: R,
    set(v01, boost, tunnel) {
      if (R.dead) return;
      const t = nowMs(),
        dt = clamp((t - lastSet) / 1000, 0.001, 0.1);
      lastSet = t;
      if (t - R.frameAt < 250) return; // audioFrame is driving
      if (R.framed) {
        // audioFrame was driving but stopped (paused or race over): hold the sound, gate it off
        R.silenceVoices();
        R.apply({ ...R.mix, gate: 0 }, dt);
        return;
      }
      leg.speed = v01;
      leg.rpmT = 0.25 + v01 * 0.75 + (boost ? 0.25 : 0);
      leg.boost = boost;
      leg.tunnel = tunnel;
      leg.scrape = leg.scr || 0;
      R.apply(leg, dt);
    },
    scrape(level) {
      leg.scr = level;
    },
    stop: R.stop,
  };
  return R;
}

/** The player's engine. Returns { set(v01, boost, tunnel), scrape(level), stop() }. */
export function createEngine() {
  if (!ctx) return { set() {}, stop() {}, scrape() {} };
  if (rig) rig.stop(); // one race, one engine
  setHype(false);
  rig = makeRig();
  return rig.api;
}

/* ---------- per-frame race sound ---------- */
let boundRace = null;
const frameMix = {
  speed: 0,
  rpmT: 0,
  boost: false,
  air: false,
  tunnel: 0,
  gravel: 0,
  scrape: 0,
  drift: 0,
  brake: 0,
  gate: 1,
};

/** Call every frame while a race exists (after race.step), paused or not. */
export function audioFrame(race, dt) {
  if (!ctx || !race) return;
  boundRace = race;
  let R = race.engine && race.engine._rig;
  if (!R) {
    // the race was made before the first tap: give it a real engine now (race.destroy() stops it)
    race.engine = createEngine();
    R = race.engine._rig;
  }
  if (!R || R.dead) return;
  if (!(dt > 0)) dt = 1 / 60;
  dt = Math.min(dt, 0.1);
  R.framed = true;
  R.frameAt = nowMs();
  R.race = race;
  const p = race.player || race.focus,
    m = frameMix;
  if (!p || race.paused) {
    R.silenceVoices();
    R.apply({ ...R.mix, rpmT: R.rpm || 0, gate: 0 }, dt);
    return;
  }
  const st = race.state,
    racing = st === 'race' || st === 'finished';
  const top = (p.ph && p.ph.top) || 100,
    u = p.u !== undefined ? p.u : p.v || 0,
    v = p.v || 0,
    air = (p.air || 0) > 0;
  // longitudinal acceleration (smoothed) tells us when the air brakes are on
  const acc = (u - (R.lastU === undefined ? u : R.lastU)) / dt;
  R.lastU = u;
  R.acc = (R.acc || 0) + (acc - (R.acc || 0)) * Math.min(1, dt * 10);
  const scraping = (p.scrape || 0) > 0,
    onGravel = Math.abs(p.x || 0) > 1.02;
  // what thrust against drag alone would do (see race.js integrate); much less than that = air brakes
  const A = (p.P && p.P.A) || 40,
    q = u / top,
    expect =
      A * ((p.boosting ? 1.9 : 1) - q * Math.abs(q) * (1 - 0.22 * (p.draft || 0)) * (onGravel ? 1.9 : 1));
  m.brake = racing && !p.done && !air && !scraping && u > 8 ? clamp((expect - R.acc - 16) / 14, 0, 1) : 0;
  m.speed = clamp(Math.abs(u) / top, 0, 1.5);
  m.boost = !!p.boosting;
  m.air = air;
  const thr = !racing ? 0 : p.done ? 0.6 : 1 - m.brake * 0.6;
  m.rpmT = 0.22 + 0.48 * Math.min(1, m.speed) + 0.3 * thr + (m.boost ? 0.28 : 0);
  let tun = 0;
  if (race.path) {
    if (race.path.tunnelDepth) tun = smooth(0.5, 16, race.path.tunnelDepth(p.d));
    else if (race.path.at) tun = race.path.at(p.d, R.tmp || (R.tmp = {})).tun ? 1 : 0;
  }
  m.tunnel = tun;
  m.gravel = Math.abs(p.x || 0) > 1.02 && !air ? clamp(v / 40, 0, 1) : 0;
  m.scrape = scraping ? clamp(0.35 + v / 70, 0, 1) : 0;
  m.drift = air ? 0 : clamp((Math.abs(p.w || 0) - 2) / 14, 0, 1) * clamp(v / 30, 0, 1);
  // after the flag the engine settles into the background behind the results
  if (st === 'finished' && p.done) R.fin = (R.fin || 0) + dt;
  else R.fin = 0;
  m.gate = 1 - 0.5 * smooth(1, 4, R.fin);
  R.apply(m, dt);
  if (race.racers && p.pos) R.voices(race, p);
}

/* ---------- race events ---------- */
const lastEv = {};
function near(pos) {
  const f = boundRace && (boundRace.player || boundRace.focus);
  if (!f || !f.pos || !pos) return 0;
  const dx = pos.x - f.pos.x,
    dy = pos.y - f.pos.y,
    dz = pos.z - f.pos.z,
    q = Math.sqrt(dx * dx + dy * dy + dz * dz) / 14;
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

/** Race events from race.js (see the shared contract): plays the matching sound, if any. */
export function audioEvent(type, d = {}) {
  if (!ctx) return;
  const group = {
    countdown: 'countdown',
    pad: 'pad',
    boost: 'boost',
    wall: 'impact',
    bump: 'impact',
    land: 'impact',
    lap: 'lap',
    finish: 'finish',
  }[type];
  // the old race.js sound for the same moment just played (first event before wiring took over)
  if (group) {
    wired[group] = true;
    if (legacyAt[group] && nowMs() - legacyAt[group] < 120) return;
  }
  switch (type) {
    case 'countdown':
      if (d.n > 0) {
        beep(false);
        musDuck.gain.setTargetAtTime(0.55, ctx.currentTime, 0.1);
      } else {
        beep(true);
        musDuck.gain.setTargetAtTime(1, ctx.currentTime + 0.4, 0.6);
      }
      break;
    case 'boost':
      if (!isMe(d.r)) break;
      if (d.on) ignite();
      else noise(0.45, { f: 1400, fTo: 300, q: 1, v: 0.07, dest: world });
      break;
    case 'pad': {
      const a = isMe(d.r) ? 1 : near(d.r && d.r.pos) * 0.5;
      if (a > 0.04) padWhoosh(a);
      break;
    }
    case 'wall':
    case 'bump': {
      const mine = type === 'wall' ? isMe(d.r) : isMe(d.a) || isMe(d.b);
      const a = mine ? 1 : near(d.pos) * 0.8;
      const lvl = clamp((d.hit || 0) / 22, 0, 1) * a;
      const who = type === 'wall' ? d.r && d.r.id : (d.a && d.a.id) + '|' + (d.b && d.b.id);
      if (lvl < 0.03 || limit(type + who, 90)) break;
      impact(lvl, type === 'wall');
      break;
    }
    case 'takeoff':
      if (isMe(d.r)) noise(0.4, { f: 500, fTo: 1800, q: 1, v: 0.06, dest: world });
      break;
    case 'land':
      if (isMe(d.r) && !limit('land', 150)) land(d.air || 0, d.hit || 0);
      break;
    case 'lap': {
      if (!isMe(d.r)) break;
      const laps = boundRace && boundRace.laps;
      if (laps && d.lap >= laps) break; // the finish has its own stinger
      if (laps && d.lap === laps - 1) {
        setHype(true);
        arp([659, 659, 988], 0.16, 0.22, 'square', 0.1);
        tone(1319, 0.5, { type: 'triangle', v: 0.08, at: 0.32 });
      } else arp([784, 988, 1175], 0.09, 0.18, 'triangle', 0.14);
      break;
    }
    case 'finish':
      if (isMe(d.r)) fanfare(d.place || 9);
      break;
    case 'start':
      // race.js only plays sfx.perfect() itself while it owns the race sounds (ownSfx)
      if (isMe(d.r) && d.grade === 'perfect') sfx.perfect();
      break;
    case 'overtake':
      if (!isMe(d.r) || limit('overtake', 250)) break;
      if (d.gained > 0) {
        tone(988, 0.08, { type: 'square', v: 0.05 });
        tone(1319, 0.14, { type: 'square', v: 0.05, at: 0.06 });
      } else tone(523, 0.18, { type: 'triangle', to: 392, v: 0.06 });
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
    wired: Object.keys(wired),
    meter: meter ? meterPeak() : undefined,
    rig: rig ? { rpm: rig.rpm, framed: rig.framed, mix: { ...rig.mix }, live: rig.probe() } : null,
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
