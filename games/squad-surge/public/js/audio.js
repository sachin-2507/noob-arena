// Sound, synthesised live with Web Audio (no files to download): impacts, electricity, gravity hums,
// gunfire, explosions with distance-filtered booms, the city's ambience, and an adaptive score that
// rises with the fight. Sounds are placed in 3D (pan + distance + air absorption) around the camera.

export function createAudio(settings) {
  let ctx = null;
  let master, musicBus, sfxBus, comp, reverb, reverbSend;
  let noiseBuf = null;
  let listener = { x: 0, y: 0, z: 0, yaw: 0 };
  let ambience = null;
  let music = null;
  const last = new Map(); // rate-limit per sound name

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    master = ctx.createGain();
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus.connect(master);
    // a short city-street reverb (generated impulse)
    reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // early slap off the buildings, then a long tail
        const slap = i > ctx.sampleRate * 0.06 && i < ctx.sampleRate * 0.075 ? 0.5 : 0;
        d[i] = (Math.random() * 2 - 1) * (Math.pow(1 - t, 3.2) * 0.6 + slap);
      }
    }
    reverb.buffer = ir;
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.28;
    reverbSend.connect(reverb).connect(sfxBus);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    applyVolumes();
    return ctx;
  }

  function applyVolumes() {
    if (!ctx) return;
    master.gain.value = settings.master ?? 0.8;
    sfxBus.gain.value = settings.sfx ?? 0.9;
    musicBus.gain.value = (settings.music ?? 0.5) * 0.55;
  }

  /** A 3D output chain for one sound at pos (or 2D when pos is null). */
  function chain(pos, gain = 1) {
    const g = ctx.createGain();
    g.gain.value = gain;
    let node = g;
    if (pos) {
      const dx = pos.x - listener.x;
      const dz = pos.z - listener.z;
      const dy = (pos.y || 0) - listener.y;
      const d = Math.hypot(dx, dy, dz);
      const att = 1 / (1 + Math.pow(d / 9, 1.35));
      g.gain.value = gain * att;
      if (att < 0.015) return null;
      // pan: angle relative to where the camera looks
      const ang = Math.atan2(dx, -dz) + listener.yaw;
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.9, Math.min(0.9, Math.sin(ang) * Math.min(1, d / 4)));
      // air absorbs highs over distance
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(900, 18000 / (1 + d / 25));
      g.connect(lp).connect(pan);
      node = pan;
      const send = ctx.createGain();
      send.gain.value = Math.min(1, 0.25 + d / 60);
      pan.connect(send).connect(reverbSend);
    } else {
      const send = ctx.createGain();
      send.gain.value = 0.2;
      g.connect(send).connect(reverbSend);
    }
    node.connect(sfxBus);
    return g;
  }

  function noise(out, t, dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, a = 0.002, vol = 1 } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }
  function tone(out, t, dur, { type = 'sine', f0 = 200, f1 = f0, a = 0.003, vol = 1, curve = 'exp' } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    else o.frequency.linearRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  function crackle(out, t, dur, vol = 0.5) {
    // electricity: many tiny clicks through a resonant band
    const n = Math.floor(dur * 90);
    for (let i = 0; i < n; i++) {
      const tt = t + Math.random() * dur;
      noise(out, tt, 0.012 + Math.random() * 0.02, {
        type: 'bandpass',
        f0: 2500 + Math.random() * 5000,
        q: 2,
        vol: vol * (0.4 + Math.random() * 0.6),
        a: 0.001,
      });
    }
  }

  const SOUNDS = {
    punch(o, t, k = 1) {
      tone(o, t, 0.16, { f0: 140 * k, f1: 45, vol: 0.9 });
      noise(o, t, 0.09, { type: 'lowpass', f0: 2200, f1: 300, vol: 0.7 });
      noise(o, t, 0.03, { type: 'highpass', f0: 3000, vol: 0.25 });
    },
    heavy(o, t) {
      tone(o, t, 0.35, { f0: 90, f1: 30, vol: 1 });
      noise(o, t, 0.25, { type: 'lowpass', f0: 1400, f1: 120, vol: 0.9 });
      noise(o, t + 0.01, 0.4, { type: 'bandpass', f0: 600, f1: 200, q: 0.7, vol: 0.4 });
    },
    zap(o, t) {
      crackle(o, t, 0.18, 0.5);
      tone(o, t, 0.15, { type: 'sawtooth', f0: 1800, f1: 300, vol: 0.12 });
    },
    bolt(o, t) {
      crackle(o, t, 0.35, 0.7);
      noise(o, t, 0.3, { type: 'bandpass', f0: 4000, f1: 900, q: 1.5, vol: 0.5 });
      tone(o, t, 0.25, { type: 'square', f0: 120, f1: 60, vol: 0.12 });
    },
    whoosh(o, t) {
      noise(o, t, 0.35, { type: 'bandpass', f0: 400, f1: 2400, q: 1.2, vol: 0.5, a: 0.08 });
    },
    gravity(o, t) {
      tone(o, t, 0.6, { type: 'sine', f0: 60, f1: 140, vol: 0.6, a: 0.05 });
      tone(o, t, 0.6, { type: 'triangle', f0: 240, f1: 90, vol: 0.15, a: 0.05 });
      noise(o, t, 0.5, { type: 'bandpass', f0: 200, f1: 900, q: 4, vol: 0.25, a: 0.05 });
    },
    pulse(o, t) {
      tone(o, t, 0.12, { type: 'sine', f0: 520, f1: 160, vol: 0.35 });
      noise(o, t, 0.06, { type: 'bandpass', f0: 1800, q: 3, vol: 0.2 });
    },
    hum(o, t) {
      tone(o, t, 1.2, { type: 'sawtooth', f0: 55, f1: 50, vol: 0.12, a: 0.1 });
      tone(o, t, 1.2, { type: 'sine', f0: 110, f1: 112, vol: 0.2, a: 0.1 });
    },
    roar(o, t) {
      noise(o, t, 1.1, { type: 'bandpass', f0: 300, f1: 140, q: 1.4, vol: 0.9, a: 0.06 });
      tone(o, t, 1.0, { type: 'sawtooth', f0: 95, f1: 60, vol: 0.3, a: 0.06 });
      tone(o, t, 1.0, { type: 'sawtooth', f0: 98, f1: 62, vol: 0.25, a: 0.06 });
    },
    shield(o, t) {
      tone(o, t, 0.5, { type: 'triangle', f0: 300, f1: 900, vol: 0.25, a: 0.02 });
      tone(o, t, 0.5, { type: 'sine', f0: 600, f1: 1800, vol: 0.12, a: 0.02 });
    },
    laser(o, t) {
      tone(o, t, 0.16, { type: 'sawtooth', f0: 2400, f1: 400, vol: 0.18 });
      tone(o, t, 0.12, { type: 'square', f0: 1200, f1: 300, vol: 0.06 });
    },
    plasma(o, t) {
      tone(o, t, 0.14, { type: 'square', f0: 700, f1: 140, vol: 0.12 });
      noise(o, t, 0.1, { type: 'bandpass', f0: 1200, f1: 400, q: 2, vol: 0.3 });
    },
    rocket(o, t) {
      noise(o, t, 0.8, { type: 'bandpass', f0: 600, f1: 1800, q: 0.8, vol: 0.5, a: 0.02 });
    },
    impact(o, t) {
      noise(o, t, 0.08, { type: 'bandpass', f0: 2500, f1: 800, q: 1, vol: 0.35 });
    },
    explosion(o, t, k = 1) {
      tone(o, t, 1.2 * k, { type: 'sine', f0: 70, f1: 24, vol: 1, a: 0.005 });
      noise(o, t, 1.6 * k, { type: 'lowpass', f0: 3500, f1: 90, q: 0.5, vol: 1, a: 0.004 });
      noise(o, t + 0.02, 0.4, { type: 'highpass', f0: 2000, f1: 600, vol: 0.4 });
      // debris rattle
      for (let i = 0; i < 6; i++)
        noise(o, t + 0.15 + Math.random() * 0.8, 0.05, {
          type: 'bandpass',
          f0: 1500 + Math.random() * 3000,
          q: 3,
          vol: 0.15,
        });
    },
    stomp(o, t) {
      tone(o, t, 0.9, { type: 'sine', f0: 48, f1: 20, vol: 1 });
      noise(o, t, 0.7, { type: 'lowpass', f0: 600, f1: 60, vol: 0.9 });
    },
    servo(o, t) {
      tone(o, t, 0.22, { type: 'sawtooth', f0: 180, f1: 260, vol: 0.05, curve: 'lin' });
    },
    clank(o, t) {
      tone(o, t, 0.3, { type: 'triangle', f0: 310, f1: 290, vol: 0.2 });
      tone(o, t, 0.25, { type: 'triangle', f0: 777, f1: 760, vol: 0.1 });
      noise(o, t, 0.05, { type: 'highpass', f0: 4000, vol: 0.2 });
    },
    beep(o, t) {
      tone(o, t, 0.08, { type: 'square', f0: 1600, vol: 0.12 });
    },
    alarm(o, t) {
      for (let i = 0; i < 3; i++)
        tone(o, t + i * 0.22, 0.18, { type: 'sawtooth', f0: 880, f1: 660, vol: 0.12 });
    },
    heal(o, t) {
      [523, 659, 784].forEach((f, i) =>
        tone(o, t + i * 0.06, 0.5, { type: 'sine', f0: f, vol: 0.15, a: 0.02 }),
      );
    },
    down(o, t) {
      tone(o, t, 0.8, { type: 'sine', f0: 300, f1: 80, vol: 0.4 });
    },
    ui(o, t) {
      tone(o, t, 0.05, { type: 'sine', f0: 900, f1: 1200, vol: 0.12 });
    },
    uiBack(o, t) {
      tone(o, t, 0.06, { type: 'sine', f0: 700, f1: 500, vol: 0.12 });
    },
    win(o, t) {
      [392, 523, 659, 784].forEach((f, i) =>
        tone(o, t + i * 0.12, 1.2, { type: 'triangle', f0: f, vol: 0.18, a: 0.02 }),
      );
    },
    lose(o, t) {
      [392, 349, 311, 262].forEach((f, i) =>
        tone(o, t + i * 0.18, 1.2, { type: 'triangle', f0: f, vol: 0.16, a: 0.02 }),
      );
    },
    crash(o, t) {
      noise(o, t, 0.6, { type: 'bandpass', f0: 1200, f1: 300, q: 0.6, vol: 0.9 });
      tone(o, t, 0.4, { type: 'sine', f0: 80, f1: 35, vol: 0.7 });
      for (let i = 0; i < 8; i++)
        noise(o, t + Math.random() * 0.4, 0.04, {
          type: 'highpass',
          f0: 3000 + Math.random() * 4000,
          vol: 0.3,
        }); // glass
    },
  };

  /** Play a sound by name at a world position (or null for 2D). `min` rate-limits per name. */
  function play(name, pos = null, { vol = 1, k, min = 0.03, delay = 0 } = {}) {
    if (!ctx || ctx.state !== 'running') return;
    const fn = SOUNDS[name];
    if (!fn) return;
    const now = ctx.currentTime;
    if (min > 0 && now - (last.get(name) || 0) < min) return;
    last.set(name, now);
    const out = chain(pos, vol);
    if (!out) return;
    fn(out, now + delay, k);
  }

  // ---------------------------------------------------------------------------- ambience + music
  function startAmbience() {
    if (!ctx || ambience) return;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(sfxBus);
    // distant traffic rumble and wind between the towers
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;
    const src2 = ctx.createBufferSource();
    src2.buffer = noiseBuf;
    src2.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 0.4;
    const wind = ctx.createGain();
    wind.gain.value = 0.15;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.1;
    lfo.connect(lfoG).connect(wind.gain);
    src.connect(lp).connect(g);
    src2.connect(bp).connect(wind).connect(g);
    src.start();
    src2.start();
    lfo.start();
    g.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 3);
    ambience = { g, nextSiren: ctx.currentTime + 8 };
  }
  function siren() {
    // a far-off siren doppler-ing across the city
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.55;
    const lg = ctx.createGain();
    lg.gain.value = 180;
    lfo.connect(lg).connect(o.frequency);
    o.frequency.value = 760;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.025, t + 2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 9);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.8, t);
    pan.pan.linearRampToValueAtTime(0.8, t + 9);
    o.connect(lp).connect(g).connect(pan).connect(reverbSend);
    o.start(t);
    lfo.start(t);
    o.stop(t + 9.2);
    lfo.stop(t + 9.2);
  }

  // Generative score: a low pulse in D minor whose layers come in with intensity (0..1).
  const NOTES = [38, 41, 45, 43, 38, 46, 45, 41]; // midi
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function startMusic(style = 'tense') {
    if (!ctx) return;
    stopMusic();
    music = {
      style,
      step: 0,
      next: ctx.currentTime + 0.1,
      intensity: 0.3,
      target: 0.3,
      bpm: style === 'boss' ? 132 : style === 'action' ? 124 : 112,
      out: ctx.createGain(),
    };
    music.out.gain.value = 0.0001;
    music.out.connect(musicBus);
    music.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
  }
  function stopMusic() {
    if (!music) return;
    const m = music;
    m.out.gain.cancelScheduledValues(ctx.currentTime);
    m.out.gain.setValueAtTime(m.out.gain.value, ctx.currentTime);
    m.out.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    setTimeout(() => m.out.disconnect(), 1500);
    music = null;
  }
  function scheduleMusic() {
    if (!music) return;
    const m = music;
    m.intensity += (m.target - m.intensity) * 0.02;
    const spb = 60 / m.bpm / 2; // eighth notes
    while (m.next < ctx.currentTime + 0.25) {
      const t = m.next;
      const step = m.step++;
      const bar = Math.floor(step / 16);
      const root = NOTES[bar % NOTES.length];
      const I = m.intensity;
      // bass ostinato
      if (step % 2 === 0) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(root - 12 + (step % 8 === 6 ? 7 : 0));
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(220 + 900 * I, t);
        f.frequency.exponentialRampToValueAtTime(120, t + spb * 1.6);
        f.Q.value = 6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.32, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + spb * 1.8);
        o.connect(f).connect(g).connect(m.out);
        o.start(t);
        o.stop(t + spb * 2);
      }
      // kick + low taiko on the beat, more with intensity
      if (step % 4 === 0 || (I > 0.6 && step % 8 === 7)) {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5 * (0.4 + I), t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g).connect(m.out);
        o.start(t);
        o.stop(t + 0.4);
      }
      // ticking hats when things heat up
      if (I > 0.35 && step % 2 === 1) {
        const s = ctx.createBufferSource();
        s.buffer = noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06 * I, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        s.connect(f).connect(g).connect(m.out);
        s.start(t, Math.random());
        s.stop(t + 0.06);
      }
      // a dark pad every bar
      if (step % 16 === 0) {
        for (const iv of [0, 3, 7]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = mtof(root + 12 + iv);
          o.detune.value = (Math.random() - 0.5) * 14;
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = 500 + 1200 * I;
          const g = ctx.createGain();
          const len = spb * 16;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.045, t + len * 0.3);
          g.gain.linearRampToValueAtTime(0.0001, t + len);
          o.connect(f).connect(g).connect(m.out);
          o.start(t);
          o.stop(t + len + 0.1);
        }
      }
      // brass stabs in boss / high intensity
      if ((m.style === 'boss' || I > 0.8) && step % 32 === 24) {
        for (const iv of [0, 7, 12]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = mtof(root + iv);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.09, t + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, t + spb * 6);
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = 1400;
          o.connect(f).connect(g).connect(m.out);
          o.start(t);
          o.stop(t + spb * 6.2);
        }
      }
      m.next += spb;
    }
  }

  return {
    /** Call from a user gesture (click/key) so the browser lets audio start. */
    unlock() {
      init();
      if (ctx && ctx.state === 'suspended') ctx.resume();
      if (ctx) startAmbience();
    },
    play,
    setListener(pos, yaw) {
      listener = { x: pos.x, y: pos.y, z: pos.z, yaw };
    },
    music(style) {
      if (style) startMusic(style);
      else stopMusic();
    },
    intensity(v) {
      if (music) music.target = Math.max(0, Math.min(1, v));
    },
    update() {
      if (!ctx || ctx.state !== 'running') return;
      scheduleMusic();
      if (ambience && ctx.currentTime > ambience.nextSiren) {
        ambience.nextSiren = ctx.currentTime + 25 + Math.random() * 40;
        siren();
      }
    },
    applyVolumes,
    get ready() {
      return !!ctx && ctx.state === 'running';
    },
  };
}
