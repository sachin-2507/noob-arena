/* Palmora audio: every sound is synthesised with Web Audio (no files).
   Buses: effects (engines, tyres, one-shots), ambience (city, birds, crickets, sea, wind, rain) and music
   (three generative radio stations that play in vehicles), all through a gentle compressor. */
'use strict';

let AC = null,
  MASTER = null,
  NOISE = null;
const SND = {};
// extra volume settings (kept in SET so they save with the rest)
if (SET.vSfx === undefined) SET.vSfx = 1;
if (SET.vMusic === undefined) SET.vMusic = 0.7;
if (SET.vAmb === undefined) SET.vAmb = 0.8;
const UI_BUS = { sfx: null, amb: null, music: null, ambLP: null };
function initAudio() {
  UI_unlockAudio();
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    return;
  }
  // iPhones can create the context already paused, even inside a tap
  UI_unlockAudio();
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  MASTER = AC.createGain();
  MASTER.gain.value = SET.volume;
  MASTER.connect(comp).connect(AC.destination);
  UI_BUS.sfx = AC.createGain();
  UI_BUS.sfx.gain.value = SET.vSfx;
  UI_BUS.sfx.connect(MASTER);
  // ambience goes through a low-pass so it can be muffled indoors and inside cars
  UI_BUS.ambLP = AC.createBiquadFilter();
  UI_BUS.ambLP.type = 'lowpass';
  UI_BUS.ambLP.frequency.value = 12000;
  UI_BUS.amb = AC.createGain();
  UI_BUS.amb.gain.value = SET.vAmb;
  UI_BUS.ambLP.connect(UI_BUS.amb).connect(MASTER);
  UI_BUS.music = AC.createGain();
  UI_BUS.music.gain.value = SET.vMusic;
  UI_BUS.music.connect(MASTER);

  // two seconds of white noise and of soft brown noise, shared by everything
  NOISE = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
  const d = NOISE.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SND.brown = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate);
  const b = SND.brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < b.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    b[i] = last * 3.5;
  }
  const loopNoise = (type, freq, q, out, buf) => {
    const s = AC.createBufferSource();
    s.buffer = buf || NOISE;
    s.loop = true;
    const f = AC.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q || 1;
    const g = AC.createGain();
    g.gain.value = 0;
    s.connect(f)
      .connect(g)
      .connect(out || UI_BUS.sfx);
    s.start(0, Math.random() * 1.5);
    return { s, f, g };
  };
  const lfo = (freq, type, depth, target) => {
    const o = AC.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const g = AC.createGain();
    g.gain.value = depth;
    o.connect(g).connect(target);
    o.start();
    return { o, g };
  };

  /* engine: three detuned oscillators, a little distortion, a load-dependent low-pass and an exhaust
     rasp (noise) whose loudness follows the throttle */
  const shaper = AC.createWaveShaper();
  const curve = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const x = (i / 511) * 2 - 1;
    curve[i] = Math.tanh(x * 2.2);
  }
  shaper.curve = curve;
  const ef = AC.createBiquadFilter();
  ef.type = 'lowpass';
  ef.frequency.value = 600;
  ef.Q.value = 2.2;
  const eg = AC.createGain();
  eg.gain.value = 0;
  const pre = AC.createGain();
  pre.gain.value = 0.5;
  const o1 = AC.createOscillator(),
    o2 = AC.createOscillator(),
    o3 = AC.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'square';
  o3.type = 'sawtooth';
  const g2 = AC.createGain(),
    g3 = AC.createGain();
  g2.gain.value = 0.6;
  g3.gain.value = 0.35;
  o1.connect(pre);
  o2.connect(g2).connect(pre);
  o3.connect(g3).connect(pre);
  pre.connect(shaper).connect(ef).connect(eg).connect(UI_BUS.sfx);
  // firing pulses: the gain wobbles at the firing rate so idle sounds lumpy, not like a buzzer
  const pulse = AC.createGain();
  pulse.gain.value = 0.75;
  eg.disconnect();
  eg.connect(pulse).connect(UI_BUS.sfx);
  const pl = lfo(10, 'sine', 0.25, pulse.gain);
  [o1, o2, o3].forEach((o) => o.start());
  const rasp = loopNoise('bandpass', 400, 1.4);
  SND.engine = { g: eg, f: ef, o1, o2, o3, pulse: pl, rasp };
  // a second, quieter engine for the nearest car driving past you
  const tg = AC.createGain();
  tg.gain.value = 0;
  const tf = AC.createBiquadFilter();
  tf.type = 'lowpass';
  tf.frequency.value = 500;
  const to = AC.createOscillator(),
    to2 = AC.createOscillator();
  to.type = 'sawtooth';
  to2.type = 'square';
  const to2g = AC.createGain();
  to2g.gain.value = 0.5;
  to.connect(tf);
  to2.connect(to2g).connect(tf);
  tf.connect(tg).connect(UI_BUS.sfx);
  to.start();
  to2.start();
  SND.pass = { g: tg, f: tf, o: to, o2: to2, road: loopNoise('bandpass', 700, 0.8) };

  SND.tire = loopNoise('bandpass', 1500, 6);
  // a squeal tone on top of the tyre noise
  const sq = AC.createOscillator(),
    sqg = AC.createGain();
  sq.type = 'triangle';
  sq.frequency.value = 1150;
  sqg.gain.value = 0;
  sq.connect(sqg).connect(UI_BUS.sfx);
  sq.start();
  lfo(7, 'sine', 35, sq.frequency);
  SND.squeal = { o: sq, g: sqg };
  SND.road = loopNoise('lowpass', 140, 0.7, UI_BUS.sfx, SND.brown);
  SND.wind = loopNoise('bandpass', 500, 0.6);
  SND.water = loopNoise('bandpass', 900, 0.8);
  SND.hose = loopNoise('bandpass', 1700, 0.6); // the fire engine's water cannon
  // the Skyline going over: a deep rumble off the guideway, and the hiss (and on the curves the squeal) of steel
  // wheels on the rails
  SND.train = loopNoise('lowpass', 210, 0.9, UI_BUS.sfx, SND.brown);
  SND.trainHi = loopNoise('bandpass', 2600, 4);

  // helicopter: low thumps from a rotor-rate LFO on filtered noise, plus a turbine whine
  const rotor = loopNoise('lowpass', 240, 1.2);
  const rmod = AC.createGain();
  rmod.gain.value = 0;
  rotor.g.disconnect();
  rotor.g.gain.value = 1;
  rotor.g.connect(rmod).connect(UI_BUS.sfx);
  const rl = lfo(5, 'sawtooth', 0, rmod.gain);
  const tw = AC.createOscillator(),
    twg = AC.createGain();
  tw.type = 'sine';
  tw.frequency.value = 900;
  twg.gain.value = 0;
  tw.connect(twg).connect(UI_BUS.sfx);
  tw.start();
  SND.rotor = { g: rmod, lfo: rl, tw, twg };

  // police siren: two voices (wail / yelp) with doppler done through detune
  const sg = AC.createGain();
  sg.gain.value = 0;
  const sf = AC.createBiquadFilter();
  sf.type = 'lowpass';
  sf.frequency.value = 3000;
  const so = AC.createOscillator();
  so.type = 'sawtooth';
  so.frequency.value = 950;
  const sl = lfo(0.25, 'triangle', 380, so.frequency);
  const sb = AC.createBiquadFilter();
  sb.type = 'bandpass';
  sb.frequency.value = 1100;
  sb.Q.value = 0.7;
  so.connect(sb).connect(sf).connect(sg).connect(UI_BUS.sfx);
  so.start();
  SND.siren = { g: sg, o: so, f: sf, lfo: sl, mode: 0, t: 0 };

  /* ambience */
  const amb = UI_BUS.ambLP;
  SND.city = loopNoise('lowpass', 260, 0.6, amb, SND.brown);
  SND.cityHi = loopNoise('bandpass', 1100, 0.5, amb);
  SND.ocean = loopNoise('lowpass', 520, 0.7, amb, SND.brown);
  SND.foam = loopNoise('highpass', 2200, 0.5, amb);
  // waves: the sea swells and breaks on a slow, uneven cycle
  const swell = AC.createGain();
  swell.gain.value = 0;
  SND.ocean.g.disconnect();
  SND.foam.g.disconnect();
  SND.ocean.g.gain.value = 1;
  SND.foam.g.gain.value = 0.35;
  SND.ocean.g.connect(swell);
  SND.foam.g.connect(swell);
  const swellMod = AC.createGain();
  swellMod.gain.value = 0.6;
  swell.connect(swellMod).connect(amb);
  lfo(0.11, 'sine', 0.3, swellMod.gain);
  lfo(0.067, 'sine', 0.15, swellMod.gain);
  SND.sea = { g: swell };
  SND.rain = loopNoise('bandpass', 2600, 0.35, amb);
  SND.rainLow = loopNoise('lowpass', 500, 0.5, amb, SND.brown);
  // crickets: a high tone chopped fast, then grouped into chirps
  const cr = AC.createGain();
  cr.gain.value = 0;
  cr.connect(amb);
  for (const [fr, rate, grp] of [
    [4300, 31, 0.9],
    [4700, 27, 1.3],
  ]) {
    const o = AC.createOscillator();
    o.frequency.value = fr;
    const a = AC.createGain(),
      bg = AC.createGain();
    a.gain.value = 0.5;
    bg.gain.value = 0.5;
    o.connect(a).connect(bg).connect(cr);
    lfo(rate, 'square', 0.5, a.gain);
    lfo(grp, 'square', 0.5, bg.gain);
    o.start();
  }
  SND.crickets = { g: cr };

  RADIO.bus = AC.createGain();
  RADIO.bus.gain.value = 0;
  const rf = AC.createBiquadFilter();
  rf.type = 'lowpass';
  rf.frequency.value = 5000;
  RADIO.bus.connect(rf).connect(UI_BUS.music);
  RADIO.filter = rf;
}
/* iPhone and iPad (Safari) only play web audio when it is started from a tap, pause it after a call,
   an app switch or the lock screen (state "suspended" or "interrupted"), and mute it with the
   ring/silent switch. So: every tap restarts a paused context, and the page asks to be treated as
   media playback, which the silent switch does not mute. */
let UI_silentEl = null;
function UI_unlockAudio() {
  // iOS 17+: say this page plays media, so the silent switch does not mute the game
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback')
      navigator.audioSession.type = 'playback';
  } catch (e) {}
  // older iOS: a looping silent <audio> element switches the page to media playback the same way
  if (
    !navigator.audioSession &&
    /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) &&
    'ontouchend' in document
  ) {
    if (!UI_silentEl) {
      // half a second of 8 kHz 8-bit silence, built here so there is no file to load
      const n = 4000,
        b = new Uint8Array(44 + n),
        dv = new DataView(b.buffer),
        str = (o, t) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
      str(0, 'RIFF');
      dv.setUint32(4, 36 + n, true);
      str(8, 'WAVEfmt ');
      dv.setUint32(16, 16, true);
      dv.setUint16(20, 1, true);
      dv.setUint16(22, 1, true);
      dv.setUint32(24, 8000, true);
      dv.setUint32(28, 8000, true);
      dv.setUint16(32, 1, true);
      dv.setUint16(34, 8, true);
      str(36, 'data');
      dv.setUint32(40, n, true);
      b.fill(128, 44);
      UI_silentEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
      UI_silentEl.loop = true;
      UI_silentEl.setAttribute('playsinline', '');
    }
    if (UI_silentEl.paused && !document.hidden) UI_silentEl.play().catch(() => {});
  }
  if (!AC || AC.state === 'running' || document.hidden) return;
  const p = AC.resume();
  if (p && p.catch) p.catch(() => {});
  // older Safari also wants a sound started inside the tap itself: one silent sample does it
  try {
    const s = AC.createBufferSource();
    s.buffer = AC.createBuffer(1, 1, 22050);
    s.connect(AC.destination);
    s.start(0);
  } catch (e) {}
}
for (const ev of ['touchend', 'pointerup', 'click', 'keydown'])
  addEventListener(
    ev,
    () => ((AC && AC.state !== 'running') || (UI_silentEl && UI_silentEl.paused)) && UI_unlockAudio(),
    true,
  );
// the silent element must stop when the game is hidden, or the phone shows it as playing media
document.addEventListener('visibilitychange', () => {
  if (UI_silentEl) {
    if (document.hidden) UI_silentEl.pause();
    else if (AC) UI_silentEl.play().catch(() => {});
  }
});
function setVolume(v) {
  SET.volume = v;
  if (MASTER) MASTER.gain.setTargetAtTime(v, AC.currentTime, 0.05);
}
function UI_setBusVolume(which, v) {
  const key = { sfx: 'vSfx', music: 'vMusic', amb: 'vAmb' }[which];
  if (!key) return;
  SET[key] = v;
  if (AC && UI_BUS[which]) UI_BUS[which].gain.setTargetAtTime(v, AC.currentTime, 0.05);
}
function env(g, t, a, peak, dec) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function tone(type, f0, f1, dur, vol, when, out) {
  if (!AC) return;
  const t = (when || AC.currentTime) + 0.005;
  const o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, 0.01, vol, dur);
  o.connect(g).connect(out || UI_BUS.sfx);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function burst(type, freq, dur, vol, when, out, q, f1) {
  if (!AC) return;
  const t = (when || AC.currentTime) + 0.005;
  const s = AC.createBufferSource();
  s.buffer = NOISE;
  const f = AC.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (q) f.Q.value = q;
  const g = AC.createGain();
  env(g, t, 0.005, vol, dur);
  s.connect(f)
    .connect(g)
    .connect(out || UI_BUS.sfx);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.05);
}
// a person's voice, synthesised: a buzzing source like the vocal folds, shaped by the throat and mouth's
// resonances (the formants of an open 'ah', raised in a scream), its pitch leaping up and wavering, with the
// fast rough flutter (60 to 90 Hz) that makes a scream read as one, and a little breath through it.
// kind: 'scream' (fear: long and high), 'yelp' (pain: short and falling), 'gasp' (a breathy shock).
// fem: a woman's voice (higher, and her formants a little higher); pm: this person's own pitch
const VOX = { last: 0, live: 0 };
function sfxVoice(kind, fem, dist, pm) {
  if (!AC || !UI_BUS.sfx || AC.state !== 'running') return;
  const fall = dist === undefined ? 1 : clamp(1 - dist / 90, 0, 1) ** 1.5;
  if (!(fall >= 0.03)) return;
  const now = AC.currentTime;
  // no wall of screaming: a few voices at once, spaced out
  if (VOX.live >= 3 || now - VOX.last < (kind === 'scream' ? 0.3 : 0.12)) return;
  VOX.last = now;
  VOX.live++;
  const t = now + 0.01 + Math.random() * 0.05,
    scream = kind === 'scream',
    gasp = kind === 'gasp',
    dur = scream ? rand(0.7, 1.15) : gasp ? rand(0.2, 0.3) : rand(0.22, 0.36),
    fp = (fem ? 640 : 380) * (pm || 1) * (scream ? 1 : gasp ? 0.7 : 0.82);
  const o = AC.createOscillator(),
    f = o.frequency;
  o.type = 'sawtooth';
  if (scream) {
    f.setValueAtTime(fp * 0.7, t);
    f.exponentialRampToValueAtTime(fp, t + 0.09);
    f.linearRampToValueAtTime(fp * rand(0.95, 1.07), t + dur * 0.7);
    f.exponentialRampToValueAtTime(fp * 0.66, t + dur);
  } else {
    f.setValueAtTime(fp * (gasp ? 0.9 : 1.12), t);
    f.exponentialRampToValueAtTime(fp * (gasp ? 1.1 : 0.6), t + dur);
  }
  const vib = AC.createOscillator(),
    vg = AC.createGain();
  vib.frequency.value = rand(5, 7.5);
  vg.gain.value = fp * 0.035;
  vib.connect(vg).connect(f);
  // the roughness: the voice's loudness fluttering fast
  const ro = AC.createOscillator(),
    rg = AC.createGain(),
    am = AC.createGain(),
    depth = scream ? 0.38 : 0.2;
  ro.frequency.value = rand(60, 90);
  rg.gain.value = depth;
  am.gain.value = 1 - depth;
  ro.connect(rg).connect(am.gain);
  o.connect(am);
  const env = AC.createGain(),
    lp = AC.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2600 + 7400 * fall; // far off, only the body of it carries
  env.connect(lp).connect(UI_BUS.sfx);
  const k = fem ? 1.14 : 1,
    F = scream
      ? [
          [980, 7, 1],
          [1620, 9, 0.55],
          [2950, 12, 0.32],
          [3900, 14, 0.18],
        ]
      : [
          [760, 6, 1],
          [1260, 8, 0.5],
          [2650, 11, 0.26],
          [3550, 14, 0.12],
        ];
  for (const [fr, q, g] of F) {
    const b = AC.createBiquadFilter(),
      bg = AC.createGain();
    b.type = 'bandpass';
    b.frequency.value = fr * k;
    b.Q.value = q;
    bg.gain.value = g * (gasp ? 0.35 : 1);
    am.connect(b).connect(bg).connect(env);
  }
  // breath
  const n = AC.createBufferSource(),
    nb = AC.createBiquadFilter(),
    ng = AC.createGain();
  n.buffer = NOISE;
  nb.type = 'bandpass';
  nb.frequency.value = 2300 * k;
  nb.Q.value = 1.1;
  ng.gain.value = gasp ? 0.55 : 0.07;
  n.connect(nb).connect(ng).connect(env);
  const peak = (scream ? 0.65 : gasp ? 0.33 : 0.65) * fall; // (under a gunshot, about a car alarm's level)
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(peak, t + (gasp ? 0.03 : 0.045));
  env.gain.linearRampToValueAtTime(peak * 0.8, t + dur - 0.1);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const end = t + dur + 0.05;
  for (const x of [o, vib, ro]) {
    x.start(t);
    x.stop(end);
  }
  n.start(t, Math.random() * 1.5);
  n.stop(end);
  o.onended = () => VOX.live--;
}
// what the player is standing on, for footsteps
function UI_surface() {
  if (PL.indoor) return 'wood';
  if (PL.swim || PL.y < WATER_Y + 0.2) return 'water';
  if (onPier(PL.x, PL.z)) return 'wood';
  if (WEATHER.wet > 0.4) return 'wet'; // a wet pavement, road or beach all splash underfoot
  if (inCity(PL.x, PL.z)) return onRoad(PL.x, PL.z) ? 'road' : 'stone';
  return 'sand';
}
function sfx(name, dist) {
  if (!AC) return;
  const fall = dist === undefined ? 1 : clamp(1 - dist / 120, 0, 1) ** 1.5;
  if (!(fall > 0)) return; // (and a distance that came out NaN: a sound dropped, not the whole frame)
  const t = AC.currentTime;
  switch (name) {
    case 'horn': {
      // two slightly sour reeds, like a real car horn
      const v = dist === undefined ? PL.veh : null;
      const base = v ? (v.kind === 'bike' ? 520 : v.def.top < 40 ? 300 : 400) : pick([330, 380, 420, 460]);
      for (const [f, a] of [
        [base, 0.07],
        [base * 1.26, 0.055],
      ]) {
        const o = AC.createOscillator(),
          g = AC.createGain(),
          bp = AC.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.value = f;
        bp.type = 'bandpass';
        bp.frequency.value = f * 2.2;
        bp.Q.value = 1.2;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(a * fall * 2.2, t + 0.02);
        g.gain.setValueAtTime(a * fall * 2.2, t + 0.32);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        o.connect(bp).connect(g).connect(UI_BUS.sfx);
        o.start(t);
        o.stop(t + 0.45);
      }
      break;
    }
    case 'shot':
      // a 9 mm: the sharp crack, the low boom behind it and the slap back off the buildings
      burst('highpass', 2600, 0.05, 0.85 * fall);
      burst('lowpass', 1100, 0.32, 0.75 * fall, 0, 0, 0, 140);
      tone('sine', 150, 48, 0.2, 0.5 * fall);
      if (!PL.indoor && inCity(PL.x, PL.z)) burst('bandpass', 900, 0.45, 0.14 * fall, t + 0.11, 0, 0.7, 300);
      tone('triangle', rand(3800, 4600), 0, 0.04, 0.02 * fall, t + rand(0.45, 0.6)); // the case lands
      break;
    case 'smg':
      // lighter and snappier than the pistol, fast enough to run together into a rattle
      burst('highpass', 3200, 0.04, 0.6 * fall);
      burst('lowpass', 1400, 0.15, 0.48 * fall, 0, 0, 0, 220);
      tone('sine', 190, 70, 0.1, 0.28 * fall);
      break;
    case 'rifle':
      // a rifle's sharper, heavier crack, rolling back off the buildings
      burst('highpass', 3000, 0.05, 0.9 * fall);
      burst('lowpass', 1500, 0.3, 0.8 * fall, 0, 0, 0, 150);
      tone('sine', 170, 52, 0.22, 0.5 * fall);
      if (!PL.indoor && inCity(PL.x, PL.z)) burst('bandpass', 1000, 0.5, 0.16 * fall, t + 0.12, 0, 0.7, 320);
      break;
    case 'flame':
      // the roar of burning fuel thrown out under pressure, a crackle through it
      burst('lowpass', 650, 0.16, 0.3 * fall, 0, 0, 0, 260);
      if (Math.random() < 0.35) burst('highpass', 2800, 0.03, 0.08 * fall);
      break;
    case 'mini':
      // one round of a rotary gun's stream: short and hard, so they run together into a tearing roar
      burst('highpass', 2600, 0.035, 0.55 * fall);
      burst('lowpass', 900, 0.09, 0.5 * fall, 0, 0, 0, 160);
      break;
    case 'spinup':
    case 'spindown': {
      // the electric motor winding the barrels up to speed (or down from it): a whine sliding up or down
      const up = name === 'spinup',
        o = AC.createOscillator(),
        g = AC.createGain(),
        f0 = up ? 90 : 420,
        f1 = up ? 420 : 70,
        len = up ? 0.55 : 1.5;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06 * fall, t + 0.06);
      g.gain.setValueAtTime(0.06 * fall, t + len * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      const lp = AC.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      o.connect(lp).connect(g).connect(UI_BUS.sfx);
      o.start(t);
      o.stop(t + len + 0.05);
      break;
    }
    case 'sniper':
      // a full-power rifle round: a hard crack, a heavy boom rolling away; then the bolt worked, up, back, forward
      burst('highpass', 2600, 0.06, 1.0 * fall);
      burst('lowpass', 1200, 0.5, 0.95 * fall, 0, 0, 0, 120);
      tone('sine', 150, 40, 0.32, 0.65 * fall);
      if (!PL.indoor) burst('bandpass', 800, 0.9, 0.22 * fall, t + 0.15, 0, 0.6, 260);
      if (dist === undefined) {
        burst('bandpass', 2400, 0.04, 0.2, t + 0.5, 0, 2);
        burst('bandpass', 1600, 0.06, 0.26, t + 0.66, 0, 2);
        burst('bandpass', 1900, 0.05, 0.24, t + 0.84, 0, 2);
      }
      break;
    case 'shotgun':
      // the deep boom, then the pump racked back and forward
      burst('highpass', 2000, 0.06, 0.85 * fall);
      burst('lowpass', 800, 0.55, 0.95 * fall, 0, 0, 0, 90);
      tone('sine', 110, 38, 0.36, 0.7 * fall);
      if (!PL.indoor && inCity(PL.x, PL.z)) burst('bandpass', 600, 0.6, 0.18 * fall, t + 0.14, 0, 0.7, 220);
      burst('bandpass', 1800, 0.05, 0.3, t + 0.38, 0, 2);
      burst('bandpass', 1250, 0.06, 0.32, t + 0.52, 0, 2);
      break;
    case 'pin':
      // the pin pulled, the ring's chink
      tone('triangle', 3100, 2400, 0.06, 0.08);
      burst('highpass', 4200, 0.03, 0.14, t + 0.02);
      break;
    case 'throw':
      burst('bandpass', 700, 0.22, 0.16, 0, 0, 1.4, 1500); // the arm's swing
      tone('triangle', 2600, 1800, 0.18, 0.05, t + 0.03); // the lever springing off
      break;
    // a remote charge: the receiver arming (two short beeps); stuck down (a soft slap and a beep); the
    // detonator pressed (its click and the receivers answering)
    case 'chgarm':
      tone('square', 2900, 2900, 0.045, 0.035);
      tone('square', 2900, 2900, 0.045, 0.035, t + 0.09);
      break;
    case 'chgstick':
      burst('lowpass', 900, 0.05, 0.22 * fall, 0, 0, 1.2);
      tone('square', 3300, 3300, 0.05, 0.03 * fall, t + 0.06);
      break;
    case 'chgdet':
      burst('highpass', 2800, 0.015, 0.2);
      for (let i = 0; i < 3; i++) tone('square', 3600, 3600, 0.04, 0.03, t + 0.05 + i * 0.07);
      break;
    case 'clink':
      tone('triangle', rand(1700, 2300), rand(900, 1200), 0.09, 0.14 * fall);
      burst('bandpass', rand(2500, 3400), 0.04, 0.16 * fall, 0, 0, 2);
      break;
    case 'dry':
      tone('square', 1900, 0, 0.018, 0.05);
      burst('highpass', 3500, 0.02, 0.12);
      break;
    // loading, a piece at a time (gunmove.js)
    case 'magout':
      burst('bandpass', 2600, 0.035, 0.22, 0, 0, 2);
      tone('square', 1500, 0, 0.012, 0.03);
      break;
    case 'magin':
      burst('bandpass', 1700, 0.05, 0.3, 0, 0, 2);
      tone('triangle', 420, 240, 0.05, 0.1);
      break;
    case 'rack':
      burst('highpass', 3000, 0.03, 0.22);
      burst('highpass', 2400, 0.03, 0.26, t + 0.09);
      tone('square', 1100, 0, 0.025, 0.05, t + 0.1);
      break;
    case 'shellin':
      burst('bandpass', 2100, 0.03, 0.2, 0, 0, 2);
      tone('triangle', 700, 480, 0.03, 0.07);
      break;
    // and what lands on the ground
    case 'magdrop':
      tone('triangle', rand(900, 1200), rand(500, 700), 0.05, 0.12 * fall);
      burst('bandpass', rand(1500, 2200), 0.04, 0.24 * fall, 0, 0, 1.6);
      break;
    case 'gundrop':
      tone('triangle', rand(420, 560), rand(240, 320), 0.08, 0.16 * fall);
      burst('bandpass', rand(1100, 1600), 0.06, 0.36 * fall, 0, 0, 1.3);
      break;
    case 'reload':
      burst('bandpass', 2600, 0.035, 0.22, t + 0.05, 0, 2); // magazine out
      burst('bandpass', 1700, 0.05, 0.3, t + 0.6, 0, 2); // the new one in
      burst('highpass', 3000, 0.03, 0.26, t + 1.05); // the slide
      tone('square', 1100, 0, 0.025, 0.05, t + 1.08);
      break;
    case 'draw':
      burst('bandpass', 1400, 0.12, 0.12, 0, 0, 1.2, 2600);
      burst('highpass', 3200, 0.025, 0.16, t + 0.12);
      break;
    case 'holster':
      burst('bandpass', 1200, 0.14, 0.1, 0, 0, 1.2, 600);
      break;
    case 'hitflesh':
      burst('lowpass', 500, 0.08, 0.32 * fall);
      break;
    case 'ricochet':
      tone('sine', rand(2200, 2800), rand(900, 1300), 0.14, 0.07 * fall);
      burst('highpass', 4200, 0.04, 0.22 * fall);
      break;
    case 'impact':
      burst('bandpass', rand(1000, 1500), 0.06, 0.24 * fall, 0, 0, 1.5);
      break;
    case 'thud':
      burst('lowpass', 260, 0.22, 0.55 * fall);
      tone('sine', 110, 45, 0.22, 0.35 * fall);
      break;
    case 'vball':
      // a volleyball off forearms or a palm: a short hollow slap
      burst('bandpass', 1100, 0.07, 0.5 * fall);
      tone('sine', 240, 150, 0.08, 0.22 * fall);
      break;
    case 'crash':
      // body thump, bent metal ringing and a little glass
      burst('lowpass', 800, 0.45, 0.6 * fall, 0, 0, 0, 200);
      tone('sine', 95, 40, 0.3, 0.4 * fall);
      for (const f of [317, 529, 853, 1244])
        tone('triangle', f * rand(0.9, 1.1), 0, rand(0.25, 0.5), 0.05 * fall);
      for (let i = 0; i < 4; i++) burst('highpass', 5000, 0.06, 0.12 * fall, t + 0.05 + i * rand(0.03, 0.08));
      break;
    case 'boom':
      burst('lowpass', 700, 2.2, 0.9 * fall, 0, 0, 0, 90);
      tone('sine', 80, 28, 1.6, 0.7 * fall);
      burst('bandpass', 1800, 0.5, 0.25 * fall);
      for (let i = 0; i < 5; i++) burst('highpass', 3000, 0.08, 0.1 * fall, t + 0.3 + i * rand(0.08, 0.25));
      break;
    case 'cannon':
      // the tank's main gun: a hard, flat crack you feel in the chest, then the boom rolling away
      burst('highpass', 1800, 0.12, 1.0 * fall);
      burst('lowpass', 520, 1.8, 1.0 * fall, 0, 0, 0, 55);
      tone('sine', 72, 26, 1.1, 0.95 * fall);
      if (!PL.indoor && inCity(PL.x, PL.z)) burst('bandpass', 700, 1.1, 0.22 * fall, t + 0.16, 0, 0.6, 180);
      break;
    case 'jetgun':
      // an aircraft's rotary cannon: the rounds run together into one tearing, buzzing roar
      burst('bandpass', 900, 0.16, 0.55 * fall, 0, 0, 1.2, 380);
      burst('lowpass', 500, 0.2, 0.6 * fall, 0, 0, 0, 120);
      tone('sawtooth', 95, 80, 0.15, 0.09 * fall);
      break;
    case 'swing':
      // a fist through the air
      burst('bandpass', 900, 0.12, 0.1, 0, 0, 1.2, 600);
      break;
    case 'caralarm0':
    case 'caralarm1':
    case 'caralarm2': {
      // a car alarm, one cycle of its pattern: a rising whoop, a two-tone warble, or a fast chirp. Held notes
      // (not the plucked envelope of tone()), square-ish through a small speaker
      const pat = name.charCodeAt(8) - 48,
        o = AC.createOscillator(),
        f = AC.createBiquadFilter(),
        g = AC.createGain(),
        v = 0.06 * fall,
        t0 = t + 0.005;
      o.type = 'square';
      f.type = 'bandpass';
      f.frequency.value = 1500;
      f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(v, t0 + 0.015);
      if (pat === 0) {
        o.frequency.setValueAtTime(520, t0);
        o.frequency.exponentialRampToValueAtTime(1550, t0 + 0.52);
        g.gain.setValueAtTime(v, t0 + 0.5);
        g.gain.linearRampToValueAtTime(0.0001, t0 + 0.58);
      } else if (pat === 1) {
        o.frequency.setValueAtTime(1150, t0);
        o.frequency.setValueAtTime(880, t0 + 0.25);
        g.gain.setValueAtTime(v, t0 + 0.47);
        g.gain.linearRampToValueAtTime(0.0001, t0 + 0.5);
      } else {
        o.frequency.setValueAtTime(1900, t0);
        o.frequency.exponentialRampToValueAtTime(1300, t0 + 0.12);
        g.gain.setValueAtTime(v, t0 + 0.12);
        g.gain.linearRampToValueAtTime(0.0001, t0 + 0.16);
      }
      o.connect(f).connect(g).connect(UI_BUS.sfx);
      o.start(t0);
      o.stop(t0 + [0.6, 0.52, 0.18][pat]);
      break;
    }
    case 'batswing':
      // a heavier whoosh: the bat cutting the air
      burst('bandpass', 520, 0.2, 0.16, 0, 0, 1.4, 380);
      break;
    case 'bathit':
      // the wooden thock of the bat landing
      burst('lowpass', 700, 0.06, 0.55 * fall);
      tone('triangle', 240, 140, 0.08, 0.32 * fall);
      tone('sine', 95, 55, 0.12, 0.3 * fall);
      break;
    case 'punch':
      // a solid, dull smack
      burst('lowpass', 420, 0.07, 0.5 * fall);
      tone('sine', 110, 60, 0.09, 0.3 * fall);
      burst('bandpass', 1800, 0.025, 0.14 * fall, t + 0.005, 0, 2);
      break;
    case 'lighter':
      // a lighter's wheel, and the rag catching
      burst('highpass', 5200, 0.05, 0.2);
      burst('bandpass', 900, 0.3, 0.12, t + 0.08, 0, 0.8);
      break;
    case 'glass':
      // a bottle breaking: a sharp crack and the tinkle of pieces
      burst('highpass', 3000, 0.08, 0.7 * fall);
      for (let i = 0; i < 6; i++)
        tone('triangle', rand(2600, 5200), 0, rand(0.04, 0.1), 0.06 * fall, t + 0.03 + i * rand(0.02, 0.05));
      break;
    case 'ignite':
      // the fuel going up: a soft, deep whoomp
      burst('lowpass', 420, 0.7, 0.8 * fall, t + 0.04, 0, 0, 900);
      tone('sine', 70, 38, 0.5, 0.35 * fall, t + 0.04);
      break;
    case 'crackle':
      for (let i = 0; i < 3; i++)
        burst('bandpass', rand(1500, 3500), 0.02, 0.12 * fall, t + i * rand(0.04, 0.12), 0, 3);
      burst('lowpass', 500, 0.4, 0.08 * fall);
      break;
    case 'tyrepop':
      // a tyre bursting: a sharp bang, then the air hissing out
      burst('bandpass', 1800, 0.06, 0.9 * fall, 0, 0, 0.6, 400);
      tone('sine', 120, 50, 0.12, 0.35 * fall);
      burst('highpass', 3500, 0.5, 0.18 * fall, t + 0.05);
      break;
    case 'aagun':
      // an anti-aircraft gun: a deep, hard double thump
      burst('lowpass', 700, 0.22, 0.75 * fall, 0, 0, 0, 90);
      burst('highpass', 1600, 0.05, 0.45 * fall);
      tone('sine', 95, 40, 0.25, 0.4 * fall);
      break;
    case 'flak':
      // a shell bursting in the air: a dull, flat crack
      burst('bandpass', 600, 0.35, 0.6 * fall, 0, 0, 0.8, 120);
      tone('sine', 70, 30, 0.3, 0.25 * fall);
      break;
    case 'jetpass':
      // a fighter going by close: a rushing roar rising and falling away, the turbine's whine in it
      burst('lowpass', 900, 2.4, 0.75 * fall, 0, 0, 0, 160);
      burst('bandpass', 2600, 1.6, 0.2 * fall, 0, 0, 0.8, 900);
      tone('sawtooth', 210, 120, 1.8, 0.05 * fall);
      break;
    case 'mwarn':
      // the missile warning in the headset: a fast, high, insistent tone
      tone('square', 1650, 1650, 0.11, 0.045);
      break;
    case 'flare':
      // the dispensers firing: a string of sharp pops
      for (let i = 0; i < 6; i++) burst('highpass', 2200, 0.05, 0.25, t + i * 0.05);
      break;
    case 'seek':
      // a missile's seeker growling in the headset
      tone('square', 820, 820, 0.06, 0.035);
      break;
    case 'lockon':
      tone('square', 1350, 1350, 0.3, 0.04);
      break;
    case 'rocket':
      // the motor lighting with a crack and tearing away in a hiss
      burst('highpass', 2400, 0.12, 0.5 * fall);
      burst('bandpass', 1300, 0.9, 0.45 * fall, 0, 0, 0.7, 260);
      tone('sawtooth', 190, 70, 0.4, 0.07 * fall);
      break;
    case 'clank':
      // a track link coming round the sprocket
      burst('bandpass', rand(1100, 1600), 0.045, 0.1 * fall, 0, 0, 4);
      tone('triangle', rand(420, 620), 0, 0.05, 0.03 * fall);
      break;
    case 'splash':
      burst('bandpass', 2400, 0.7, 0.35 * fall, 0, 0, 0.8, 500);
      burst('lowpass', 400, 0.35, 0.3 * fall);
      break;
    case 'cash':
      tone('sine', 1568, 0, 0.09, 0.07);
      tone('sine', 2093, 0, 0.18, 0.07, t + 0.07);
      burst('highpass', 6000, 0.05, 0.05);
      break;
    case 'click':
      burst('bandpass', 3200, 0.025, 0.12, 0, 0, 3);
      tone('sine', 1250, 900, 0.04, 0.035);
      break;
    case 'open':
      burst('bandpass', 900, 0.18, 0.08, 0, 0, 1.2, 2600);
      tone('sine', 660, 990, 0.09, 0.04, t + 0.03);
      break;
    case 'close':
      burst('bandpass', 2400, 0.16, 0.07, 0, 0, 1.2, 700);
      tone('sine', 880, 600, 0.08, 0.035, t + 0.02);
      break;
    case 'notify':
      tone('sine', 1046, 0, 0.12, 0.035);
      tone('sine', 1568, 0, 0.2, 0.03, t + 0.07);
      break;
    case 'waypoint':
      tone('sine', 784, 0, 0.08, 0.05);
      tone('sine', 1175, 0, 0.16, 0.05, t + 0.06);
      break;
    case 'error':
      tone('square', 220, 180, 0.16, 0.03);
      break;
    case 'dooropen':
      // the latch, then the check strap
      burst('bandpass', 2300, 0.025, 0.24 * fall, 0, 0, 2);
      tone('square', 900, 500, 0.02, 0.04 * fall);
      burst('lowpass', 520, 0.09, 0.16 * fall, t + 0.16, 0, 1.2);
      break;
    case 'door':
      burst('lowpass', 600, 0.1, 0.3 * fall);
      tone('sine', 180, 90, 0.12, 0.18 * fall, t + 0.04);
      burst('bandpass', 2500, 0.03, 0.08 * fall, t + 0.06, 0, 2);
      break;
    case 'check':
      tone('sine', 988, 0, 0.12, 0.1);
      tone('sine', 1318, 0, 0.25, 0.1, t + 0.1);
      break;
    case 'pass':
      [523, 659, 784, 1046].forEach((f, i) => {
        tone('triangle', f, 0, 0.45, 0.1, t + i * 0.11);
        tone('sine', f * 2, 0, 0.3, 0.03, t + i * 0.11);
      });
      tone('triangle', 784, 0, 1.2, 0.06, t + 0.45);
      tone('triangle', 1046, 0, 1.2, 0.06, t + 0.45);
      break;
    case 'fail':
      [392, 349, 294, 262].forEach((f, i) => tone('triangle', f, f * 0.97, 0.45, 0.1, t + i * 0.2));
      break;
    case 'busted':
      tone('sawtooth', 300, 150, 0.9, 0.06);
      tone('sine', 150, 75, 1.2, 0.15);
      break;
    case 'jump':
      burst('lowpass', 500, 0.08, 0.12);
      break;
    case 'land':
      burst('lowpass', 300, 0.12, 0.3 * fall);
      break;
    case 'touchdown':
      // an airliner's mains meeting the runway: the tyres' chirp as they spin up, a thump under it, twice
      for (const [w, a] of [
        [0, 1],
        [0.16, 0.7],
      ]) {
        burst('bandpass', 1500, 0.22, 0.1 * a * fall, t + w, UI_BUS.ambLP, 3, 800);
        burst('lowpass', 160, 0.18, 0.2 * a * fall, t + w, UI_BUS.ambLP);
      }
      break;
    case 'start': {
      // starter motor cranking, then the engine catches
      for (let i = 0; i < 4; i++) {
        burst('bandpass', 260, 0.09, 0.2, t + i * 0.11, 0, 2);
        tone('sawtooth', 70, 55, 0.08, 0.05, t + i * 0.11);
      }
      burst('lowpass', 500, 0.35, 0.3, t + 0.45);
      break;
    }
    case 'shift':
      burst('bandpass', 1800, 0.05, 0.05, 0, 0, 2);
      break;
    case 'step': {
      const s = UI_surface(),
        run = Math.hypot(PL.vx, PL.vz) > 5.5,
        v = (run ? 1.4 : 1) * rand(0.8, 1.1);
      if (s === 'water') burst('bandpass', 1300, 0.22, 0.12 * v, 0, 0, 0.8, 500);
      else if (s === 'sand') burst('bandpass', 1800, 0.12, 0.07 * v, 0, 0, 0.6, 900);
      else if (s === 'wood') {
        burst('lowpass', 350, 0.06, 0.18 * v);
        tone('triangle', rand(170, 200), 0, 0.07, 0.05 * v);
      } else {
        // heel then toe: a dull knock with a small scuff
        burst('lowpass', rand(220, 300), 0.05, 0.16 * v);
        burst('bandpass', rand(2500, 3500), 0.035, (s === 'wet' ? 0.06 : 0.03) * v, t + 0.03, 0, 1.5);
        // on a wet surface the sole slaps the water film: a short, bright splash on top
        if (s === 'wet') burst('bandpass', rand(1400, 1900), 0.08, 0.05 * v, t + 0.01, 0, 0.9, 700);
      }
      break;
    }
    case 'bird': {
      // a short song: two to four rising chirps
      const n = randi(2, 4),
        f = rand(2600, 3800),
        out = UI_BUS.ambLP,
        a = 0.04 * fall;
      for (let i = 0; i < n; i++)
        tone('sine', f * rand(0.92, 1.05), f * rand(1.25, 1.5), 0.07, a, t + i * 0.13, out);
      break;
    }
    case 'thunder':
      burst('lowpass', 220, 3.5, 0.5 * fall, t + rand(0, 0.4), UI_BUS.ambLP, 0, 60);
      burst('lowpass', 700, 0.6, 0.25 * fall, t, UI_BUS.ambLP);
      break;
    case 'bark': {
      // a dog's bark: a rough yelp falling away, a throaty burst under it; once or twice
      const n = randi(1, 2);
      for (let i = 0; i < n; i++) {
        const w = t + i * rand(0.22, 0.3);
        tone('sawtooth', rand(520, 640), rand(300, 360), 0.11, 0.06 * fall, w, UI_BUS.ambLP);
        burst('bandpass', rand(700, 900), 0.08, 0.07 * fall, w, UI_BUS.ambLP, 2);
      }
      break;
    }
    case 'meow': {
      // a cat's mew: rising and falling, nasal, a softer voice under it
      const w = t + rand(0, 0.08),
        f = rand(0.9, 1.15);
      tone('sawtooth', 520 * f, 880 * f, 0.15, 0.022 * fall, w, UI_BUS.ambLP);
      tone('sawtooth', 880 * f, 470 * f, 0.32, 0.022 * fall, w + 0.14, UI_BUS.ambLP);
      tone('triangle', 1040 * f, 940 * f, 0.4, 0.016 * fall, w + 0.02, UI_BUS.ambLP);
      break;
    }
    case 'dolphin': {
      // a bottlenose calling: a whistle sweeping up high and wavering, then a short train of clicks
      const f0 = rand(5200, 7600),
        d = rand(0.35, 0.6);
      tone('sine', f0, f0 * rand(1.4, 1.9), d, 0.02 * fall, t, UI_BUS.ambLP);
      tone('sine', f0 * 1.9, f0 * 1.5, d * 0.6, 0.008 * fall, t + d * 0.4, UI_BUS.ambLP);
      for (let i = 0; i < 7; i++)
        burst('highpass', 3600, 0.006, 0.05 * fall, t + d + 0.15 + i * 0.05, UI_BUS.ambLP);
      break;
    }
    case 'rope':
      // someone fast-roping: the hiss of a rope running through gloves, rising as they speed up
      burst('bandpass', 1300, 2.2, 0.06 * fall, t, UI_BUS.ambLP, 1.6, 2400);
      break;
    case 'smokepop':
      // the fuse going: a pop, and the canister catching with a rush
      burst('bandpass', 900, 0.05, 0.25 * fall, t);
      burst('highpass', 1800, 0.7, 0.1 * fall, t + 0.05, UI_BUS.ambLP, 0.5);
      break;
    case 'smokehiss':
      // a smoke canister burning: a steady breathy rush
      burst('highpass', 2200, 1.6, 0.045 * fall, t, UI_BUS.ambLP, 0.5);
      break;
    case 'hiss':
      // a cat's hiss: a breathy rush of high noise with a short spit at the start
      burst('highpass', 2600, 0.55, 0.05 * fall, t, UI_BUS.ambLP, 0.6);
      burst('bandpass', 3800, 0.06, 0.06 * fall, t, UI_BUS.ambLP, 1.2);
      break;
    case 'flap':
      // a flock of pigeons going up: a clatter of wing claps, quickly fading as they get away
      for (let i = 0; i < 10; i++)
        burst(
          'bandpass',
          rand(600, 1300),
          0.03,
          0.1 * fall * (1 - i / 13),
          t + i * rand(0.045, 0.07),
          UI_BUS.ambLP,
          1.2,
        );
      break;
    case 'gull':
      tone('sawtooth', 1500, 1050, 0.25, 0.035 * fall, 0, UI_BUS.ambLP);
      tone('sawtooth', 1450, 1000, 0.3, 0.035 * fall, t + 0.32, UI_BUS.ambLP);
      break;
  }
}

/* ---------------- engines ---------------- */
// how each vehicle sounds: firing frequency at idle and at the red line, gears, tone
function UI_engineProfile(v) {
  const d = v.def,
    id = v.id;
  // a jet: the turbine's rising whine over a broad roar (the rasp, a band of noise) that the afterburner swells
  if (d.jet) return { lo: 70, hi: 190, gears: 0, bright: 2.4, vol: 0.13, saw: 0.25, rasp: 1.8 };
  if (v.kind === 'plane') return { lo: 32, hi: 98, gears: 0, bright: 1.2, vol: 0.12, saw: 0.35, rasp: 0.5 };
  if (v.kind === 'heli') return { lo: 20, hi: 40, gears: 0, bright: 0.4, vol: 0.04, saw: 0.2, rasp: 0.2 };
  if (v.kind === 'boat')
    return d.top < 35
      ? { lo: 60, hi: 250, gears: 0, bright: 1.3, vol: 0.1, saw: 0.5, rasp: 0.8 }
      : { lo: 36, hi: 170, gears: 0, bright: 1, vol: 0.12, saw: 0.4, rasp: 0.7 };
  if (v.kind === 'bike') {
    if (d.top < 30) return { lo: 70, hi: 230, gears: 0, bright: 1.4, vol: 0.08, saw: 0.6, rasp: 0.9 };
    if (d.top > 60) return { lo: 46, hi: 360, gears: 6, bright: 1.5, vol: 0.11, saw: 0.5, rasp: 0.8 };
    return { lo: 26, hi: 150, gears: 5, bright: 0.8, vol: 0.12, saw: 0.9, rasp: 0.6 };
  }
  // the tank: a big diesel's deep, uneven rumble with no gears to hear
  if (d.tank) return { lo: 15, hi: 58, gears: 0, bright: 0.45, vol: 0.17, saw: 1, rasp: 1 };
  if (id === 'hauler' || id === 'van' || d.top < 40)
    return { lo: 22, hi: 118, gears: 5, bright: 0.6, vol: 0.12, saw: 0.8, rasp: 1 };
  if (d.top > 55) return { lo: 38, hi: 270, gears: 6, bright: 1.4, vol: 0.13, saw: 0.6, rasp: 0.9 };
  return { lo: 28, hi: 185, gears: 5, bright: 1, vol: 0.11, saw: 0.6, rasp: 0.6 };
}
const UI_ENG = { v: null, p: null, rpm: 0, gear: 1, shiftT: 0, prevKind: '' };
function UI_engineTick(dt, v, paused) {
  const E = SND.engine,
    t = AC.currentTime;
  if (paused && v) {
    E.g.gain.setTargetAtTime(0, t, 0.1);
    E.rasp.g.gain.setTargetAtTime(0, t, 0.1);
    return;
  }
  if (!v || v.dead) {
    E.g.gain.setTargetAtTime(0, t, 0.15);
    E.rasp.g.gain.setTargetAtTime(0, t, 0.15);
    UI_ENG.v = null;
    return;
  }
  if (UI_ENG.v !== v) {
    UI_ENG.v = v;
    UI_ENG.p = UI_engineProfile(v);
    UI_ENG.rpm = 0;
    UI_ENG.gear = 1;
    if (v.kind !== 'plane' && v.kind !== 'heli') sfx('start');
    UI_ENG.startT = 0.5;
  }
  const P = UI_ENG.p,
    C = v.ctl || {};
  const thr = v.kind === 'plane' || v.kind === 'heli' ? v.thr || 0 : Math.max(C.thr || 0, 0);
  const brk = C.brk || 0;
  const sf = clamp(Math.abs(v.kind === 'boat' ? v.speed : v.spd || v.speed) / (v.def.top || 40), 0, 1.1);
  let target;
  if (P.gears) {
    // a simple automatic gearbox with hysteresis
    const n = P.gears,
      top = (g) => (g / n) ** 0.85 * 1.02;
    const lo = UI_ENG.gear > 1 ? top(UI_ENG.gear - 1) : 0,
      hi = top(UI_ENG.gear);
    if (sf > hi && UI_ENG.gear < n) {
      UI_ENG.gear++;
      UI_ENG.shiftT = 0.16;
      if (thr > 0.3) sfx('shift');
    } else if (sf < lo - 0.04 && UI_ENG.gear > 1) UI_ENG.gear--;
    const g0 = UI_ENG.gear > 1 ? top(UI_ENG.gear - 1) : 0,
      g1 = top(UI_ENG.gear);
    const inG = clamp((sf - g0) / (g1 - g0), 0, 1);
    target = UI_ENG.gear === 1 ? 0.08 + inG * 0.85 : 0.42 + inG * 0.53;
    if (sf < 0.04) target = 0.06 + thr * 0.4; // free revving at a standstill
    if ((!v.ground || C.hb > 0) && thr > 0) target = Math.max(target, 0.4 + thr * 0.5);
    if ((v.spd || 0) < -0.5) {
      UI_ENG.gear = 1;
      target = 0.1 + sf * 2.2;
    }
  } else if (v.kind === 'plane' || v.kind === 'heli') target = 0.1 + thr * 0.9;
  else target = clamp(0.05 + sf * 0.55 + thr * 0.4, 0, 1); // boats and scooters: no gears
  if (UI_ENG.shiftT > 0) {
    UI_ENG.shiftT -= dt;
    target *= 0.82;
  }
  if (v.sink > 0) target = 0;
  UI_ENG.rpm = damp(UI_ENG.rpm, target, UI_ENG.shiftT > 0 ? 18 : thr > 0 ? 7 : 4, dt);
  const rpm = UI_ENG.rpm,
    f = P.lo + rpm * (P.hi - P.lo);
  const load = clamp(thr * 0.8 + (UI_ENG.shiftT > 0 ? -0.5 : 0) + (brk > 0 ? -0.2 : 0), 0, 1);
  let vol = P.vol * (0.5 + rpm * 0.35 + load * 0.45) * (v.sink > 0 ? 0 : 1);
  if (UI_ENG.startT > 0) {
    UI_ENG.startT -= dt;
    vol *= 0.2;
  }
  const k = 0.04;
  E.o1.frequency.setTargetAtTime(f, t, k);
  E.o2.frequency.setTargetAtTime(f * 0.5, t, k);
  E.o3.frequency.setTargetAtTime(f * 1.006, t, k);
  E.pulse.o.frequency.setTargetAtTime(Math.max(4, f * 0.5), t, k);
  E.pulse.g.gain.setTargetAtTime(clamp(0.4 - rpm * 0.35, 0.05, 0.4), t, 0.1);
  E.f.frequency.setTargetAtTime(clamp((180 + f * (2 + load * 5)) * P.bright, 120, 9000), t, k);
  E.g.gain.setTargetAtTime(vol, t, 0.06);
  E.rasp.f.frequency.setTargetAtTime(clamp(f * 3, 150, 4000), t, k);
  E.rasp.g.gain.setTargetAtTime(vol * P.rasp * (0.15 + load * 0.6), t, 0.06);
}

/* ---------------- continuous sounds, set every frame ---------------- */
const UI_AMB = { bird: 4, thunder: 20, gull: 8, horn: 10, sirenT: 0 };
function updateAudio(dt, st) {
  if (!AC) return;
  const t = AC.currentTime;
  const v = st.veh && !st.veh.dead ? st.veh : null;
  const paused = !!st.paused;
  UI_engineTick(dt, v, paused);
  const ground = v && (v.kind === 'car' || v.kind === 'bike') && v.ground;
  const spd = st.speed || 0;
  // tyres: slide noise and a squeal, also when braking hard
  const C = v ? v.ctl : null;
  let slide = 0;
  if (ground && !paused) {
    if (v.skidding) slide = clamp(spd / 20, 0.3, 1);
    else if (C.brk > 0.6 && v.spd > 12) slide = 0.45;
  }
  SND.tire.g.gain.setTargetAtTime(slide * 0.1, t, 0.05);
  SND.tire.f.frequency.setTargetAtTime(1200 + spd * 25, t, 0.1);
  SND.squeal.g.gain.setTargetAtTime(slide * 0.018, t, 0.05);
  SND.squeal.o.frequency.setTargetAtTime(900 + spd * 12, t, 0.1);
  // rolling road noise and engine-off coasting
  const offroad = ground && !onRoad(v.pos.x, v.pos.z);
  SND.road.g.gain.setTargetAtTime(
    ground && !paused ? clamp(spd / 40, 0, 1) * (offroad ? 0.5 : 0.28) : 0,
    t,
    0.2,
  );
  // the fire engine's water cannon: a roaring hiss while it sprays
  SND.hose.g.gain.setTargetAtTime(
    !paused &&
      ((typeof FT_spray !== 'undefined' && FT_spray) || (typeof CW !== 'undefined' && CW.on && CW.t > 0.4))
      ? 0.12
      : 0,
    t,
    0.06,
  );
  const met = !paused && STATE === 'play' && typeof MET !== 'undefined' ? MET.sndK : 0;
  SND.train.g.gain.setTargetAtTime(met * 0.55, t, 0.3);
  SND.trainHi.g.gain.setTargetAtTime(met * (0.012 + 0.045 * (MET.sndArc || 0)), t, 0.3);
  // boats: water rushing along the hull
  const boat = v && v.kind === 'boat';
  SND.water.g.gain.setTargetAtTime(boat && !paused ? clamp(spd / 25, 0, 1) * 0.12 : 0, t, 0.2);
  SND.water.f.frequency.setTargetAtTime(500 + spd * 30, t, 0.2);
  // wind rises with speed (and when falling); open vehicles and flying get more
  const open = !v || v.kind === 'bike' || v.kind === 'boat';
  const wspd = paused ? 0 : spd + (st.falling ? 30 : 0);
  const w = clamp((wspd - 6) / 55, 0, 1);
  SND.wind.g.gain.setTargetAtTime(w * w * (open || st.inAir ? 0.22 : 0.08), t, 0.25);
  SND.wind.f.frequency.setTargetAtTime(300 + w * 1400, t, 0.3);
  // helicopter
  let heli = v && v.kind === 'heli' && !paused,
    thr = heli ? v.thr || 0 : 0,
    hv = 1;
  // or the police helicopter overhead, fading with distance
  const ph = !heli && !paused && typeof AIR_near === 'function' ? AIR_near() : null;
  if (ph && !ph.dead) {
    const d = Math.hypot(
      ph.pos.x - camera.position.x,
      ph.pos.y - camera.position.y,
      ph.pos.z - camera.position.z,
    );
    hv = clamp(1 - d / 260, 0, 1) ** 2 * 0.85 * (st.indoor ? 0.2 : 1);
    if (hv > 0.005) {
      heli = true;
      thr = 1;
    }
  }
  SND.rotor.lfo.o.frequency.setTargetAtTime(3 + thr * 3.5, t, 0.3);
  SND.rotor.lfo.g.gain.setTargetAtTime(heli ? 0.22 * (0.3 + thr) * hv : 0, t, 0.1);
  SND.rotor.g.gain.setTargetAtTime(heli ? 0.2 * (0.3 + thr) * hv : 0, t, 0.1);
  SND.rotor.twg.gain.setTargetAtTime(heli ? (0.006 + thr * 0.006) * hv : 0, t, 0.3);
  SND.rotor.tw.frequency.setTargetAtTime(700 + thr * 500, t, 0.5);
  // a car driving past
  const pv = paused ? null : st.passer;
  if (pv) {
    const d = st.passerDist,
      a = clamp(1 - d / 45, 0, 1) ** 2;
    const pf = 28 + clamp(pv.speed / (pv.def.top || 40), 0, 1) * 120;
    const dop = 1200 * Math.log2(clamp(343 / (343 - (st.passerVr || 0)), 0.8, 1.25));
    SND.pass.o.frequency.setTargetAtTime(pf, t, 0.1);
    SND.pass.o2.frequency.setTargetAtTime(pf * 0.5, t, 0.1);
    SND.pass.o.detune.setTargetAtTime(dop, t, 0.1);
    SND.pass.o2.detune.setTargetAtTime(dop, t, 0.1);
    SND.pass.f.frequency.setTargetAtTime(250 + pf * 3, t, 0.1);
    SND.pass.g.gain.setTargetAtTime(a * 0.06 * (st.indoor ? 0 : 1), t, 0.1);
    SND.pass.road.g.gain.setTargetAtTime(a * clamp(pv.speed / 25, 0, 1) * 0.06, t, 0.1);
  } else {
    SND.pass.g.gain.setTargetAtTime(0, t, 0.2);
    SND.pass.road.g.gain.setTargetAtTime(0, t, 0.2);
  }
  // sirens: switch between a slow wail and a fast yelp every few seconds
  const S2 = SND.siren;
  S2.t -= dt;
  if (S2.t <= 0) {
    S2.mode = 1 - S2.mode;
    S2.t = S2.mode ? rand(2, 3.5) : rand(4, 7);
    S2.lfo.o.frequency.setTargetAtTime(S2.mode ? 3.6 : 0.24, t, 0.05);
    S2.lfo.g.gain.setTargetAtTime(S2.mode ? 300 : 380, t, 0.05);
  }
  const sd = st.sirenDist;
  const sv = !paused && sd < 220 ? (1 - sd / 220) ** 1.6 : 0;
  S2.g.gain.setTargetAtTime(sv * 0.09, t, 0.15);
  S2.f.frequency.setTargetAtTime(1200 + sv * 4000, t, 0.2);
  S2.o.detune.setTargetAtTime(1200 * Math.log2(clamp(343 / (343 - (st.sirenVr || 0)), 0.8, 1.25)), t, 0.1);

  /* ambience */
  const outdoor = !st.indoor;
  const day = 1 - (typeof NIGHTF === 'number' ? NIGHTF : 0);
  // the patter follows rain that is falling now, not puddles still drying after it stops
  const wet = typeof WEATHER === 'object' ? (WEATHER.rain !== undefined ? WEATHER.rain : WEATHER.wet) : 0;
  const city = clamp(st.cityF === undefined ? 1 : st.cityF, 0, 1);
  const cabin = v && (v.kind === 'car' || v.kind === 'plane' || v.kind === 'heli');
  UI_BUS.ambLP.frequency.setTargetAtTime(st.indoor ? 450 : cabin ? 1600 : 12000, t, 0.3);
  const ambK = paused ? 0.35 : 1;
  SND.city.g.gain.setTargetAtTime(
    (outdoor ? 0.1 : 0.05) * city * (0.45 + day * 0.55) * (st.inAir ? 0.3 : 1) * ambK,
    t,
    0.6,
  );
  SND.cityHi.g.gain.setTargetAtTime(outdoor ? 0.012 * city * day * ambK : 0, t, 0.6);
  const sea = outdoor ? clamp(1 - st.shoreDist / 190, 0, 1) : 0;
  SND.sea.g.gain.setTargetAtTime(sea * sea * 0.2 * ambK, t, 0.5);
  SND.rain.g.gain.setTargetAtTime(wet * (outdoor ? 0.09 : 0.03) * ambK, t, 0.8);
  SND.rainLow.g.gain.setTargetAtTime(wet * (outdoor ? 0.08 : 0.04) * ambK, t, 0.8);
  const night = 1 - day;
  SND.crickets.g.gain.setTargetAtTime(
    outdoor && !st.inAir ? night * (1 - wet) * (1 - city * 0.6) * 0.016 * ambK : 0,
    t,
    1,
  );
  if (!paused && outdoor && !st.inAir) {
    if ((UI_AMB.bird -= dt) <= 0) {
      UI_AMB.bird = rand(3, 9) * (1 + city);
      if (day > 0.6 && wet < 0.3) sfx('bird', rand(10, 60));
    }
    if ((UI_AMB.gull -= dt) <= 0) {
      UI_AMB.gull = rand(8, 20);
      if (day > 0.5 && sea > 0.4) sfx('gull', rand(30, 80));
    }
    if ((UI_AMB.horn -= dt) <= 0) {
      UI_AMB.horn = rand(12, 35);
      if (city > 0.6 && day > 0.3) sfx('horn', rand(70, 110));
    }
  }
  // thunder comes from the lightning in env.js, so every rumble has a flash before it
  // radio only in vehicles
  const on = !!v && SET.radio > 0 && !st.indoor && !paused;
  RADIO.bus.gain.setTargetAtTime(on ? (cabin ? 0.5 : 0.35) : 0, t, 0.3);
  if (on) radioTick();
  else RADIO.st = -1;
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
if (!(SET.radio >= 0 && SET.radio < STATIONS.length)) SET.radio = 1; // a station from an older version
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
  // after a long pause, skip ahead instead of playing a pile of notes at once
  if (RADIO.next < AC.currentTime - 0.5) RADIO.next = AC.currentTime + 0.05;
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
