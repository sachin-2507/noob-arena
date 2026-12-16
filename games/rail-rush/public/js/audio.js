// Procedural Web Audio engine: layered synth groove, railway ambience, footsteps, Doppler horns & tactile SFX.
export function createAudio(initialOn = true) {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let enabled = !!initialOn;
  let paused = false;
  let coinStreak = 0;
  let lastCoinAt = 0;
  let bgmTimer = 0;
  let railDist = 0;
  let step = 0;

  function buildNoiseBuffer(c) {
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;
      master = ctx.createGain();
      master.gain.value = paused ? 0 : 0.9;
      master.connect(comp);
      comp.connect(ctx.destination);
      noiseBuf = buildNoiseBuffer(ctx);
    }
    if (!paused && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function out() {
    return master || ctx.destination;
  }

  function tone(freq, dur, type = 'triangle', gain = 0.12, slide = freq, delay = 0, filterFreq = 0) {
    const c = ensure();
    if (!c || paused) return;
    const now = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), now);
    if (slide !== freq) {
      o.frequency.exponentialRampToValueAtTime(Math.max(24, slide), now + Math.max(0.015, dur));
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    if (filterFreq > 0) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, now);
      o.connect(f);
      f.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(out());
    o.start(now);
    o.stop(now + dur + 0.03);
  }

  function noise(dur, filterType = 'bandpass', freq = 1800, q = 1.2, gain = 0.08, delay = 0, freqEnd = freq) {
    const c = ensure();
    if (!c || !noiseBuf || paused) return;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const f = c.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(Math.max(60, freq), now);
    if (freqEnd !== freq) {
      f.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + Math.max(0.015, dur));
    }
    f.Q.value = q;

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(f);
    f.connect(g);
    g.connect(out());
    src.start(now, Math.random() * 1.2);
    src.stop(now + dur + 0.03);
  }

  function railClack(surface = 'track') {
    if (surface === 'roof') {
      tone(155, 0.055, 'triangle', 0.03, 95, 0, 500);
      noise(0.04, 'bandpass', 780, 2.2, 0.022, 0);
      tone(145, 0.055, 'triangle', 0.026, 90, 0.068, 500);
    } else {
      noise(0.032, 'bandpass', 2100, 1.8, 0.028, 0);
      tone(108, 0.05, 'triangle', 0.036, 58, 0);
      noise(0.032, 'bandpass', 1850, 1.8, 0.024, 0.065);
      tone(98, 0.05, 'triangle', 0.032, 54, 0.065);
    }
  }

  return {
    unlock: ensure,
    setEnabled(v) {
      enabled = !!v;
      if (!enabled && ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      } else if (enabled) {
        ensure();
      }
    },
    isEnabled: () => enabled,
    setPaused(v) {
      paused = !!v;
      if (!ctx) return;
      if (master) master.gain.setTargetAtTime(paused ? 0 : 0.9, ctx.currentTime, 0.02);
      if (paused && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      } else if (!paused && enabled && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    },
    coin() {
      const now = performance.now();
      coinStreak = now - lastCoinAt < 450 ? Math.min(12, coinStreak + 1) : 0;
      lastCoinAt = now;
      const base = 780 + coinStreak * 42;
      tone(base, 0.1, 'sine', 0.1, base * 1.18);
      tone(base * 2, 0.085, 'triangle', 0.045, base * 2.2, 0.018);
    },
    deny() {
      tone(220, 0.09, 'square', 0.05, 180, 0, 900);
      tone(165, 0.12, 'square', 0.05, 140, 0.09, 900);
    },
    lane() {
      tone(270, 0.065, 'sine', 0.065, 430);
      noise(0.045, 'bandpass', 1400, 1.4, 0.025);
    },
    jump() {
      tone(285, 0.16, 'triangle', 0.12, 640);
      noise(0.08, 'highpass', 1100, 0.8, 0.03, 0, 2600);
    },
    roll() {
      tone(320, 0.12, 'sawtooth', 0.065, 125, 0, 900);
      noise(0.14, 'bandpass', 950, 1.1, 0.045, 0, 420);
    },
    drop() {
      tone(230, 0.12, 'triangle', 0.13, 82);
      noise(0.07, 'lowpass', 700, 1.0, 0.05);
    },
    footstep(surface = 'track') {
      if (!enabled || paused) return;
      if (surface === 'roof') {
        // Metallic train-roof footstep clang
        tone(285 + Math.random() * 24, 0.075, 'triangle', 0.042, 195, 0, 950);
        tone(435 + Math.random() * 28, 0.06, 'sine', 0.024, 320);
        noise(0.03, 'bandpass', 1450, 2.0, 0.022);
      } else {
        // Ballast gravel crunch + soft sole thump
        noise(0.05, 'bandpass', 2400 + Math.random() * 500, 1.4, 0.036);
        noise(0.04, 'highpass', 3900, 1.1, 0.02, 0.012);
        tone(96 + Math.random() * 12, 0.04, 'triangle', 0.038, 56);
      }
    },
    horn(pan = 0) {
      const c = ensure();
      if (!c || paused) return;
      const now = c.currentTime;
      const dur = 0.92;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.14);
      g.gain.setValueAtTime(0.14, now + 0.34);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, now);
      lp.frequency.exponentialRampToValueAtTime(720, now + dur);

      let dest = out();
      if (c.createStereoPanner) {
        const panner = c.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
        panner.connect(dest);
        dest = panner;
      }
      lp.connect(g);
      g.connect(dest);

      // Dual-tone locomotive horn with Doppler pitch drop as it approaches & passes
      for (const f0 of [293.66, 369.99, 440]) {
        const o = c.createOscillator();
        o.type = f0 === 440 ? 'triangle' : 'sawtooth';
        o.frequency.setValueAtTime(f0 * 1.07, now);
        o.frequency.setValueAtTime(f0 * 1.06, now + 0.24);
        o.frequency.exponentialRampToValueAtTime(f0 * 0.86, now + dur);
        const og = c.createGain();
        og.gain.value = f0 === 440 ? 0.25 : 0.42;
        o.connect(og);
        og.connect(lp);
        o.start(now);
        o.stop(now + dur + 0.04);
      }
    },
    boardDeploy() {
      // Pneumatic deploy hiss + repulsor swell + chime
      noise(0.24, 'bandpass', 3400, 1.1, 0.085, 0, 1100);
      tone(135, 0.22, 'triangle', 0.1, 270);
      tone(660, 0.1, 'sine', 0.08, 990, 0.04);
    },
    powerup() {
      tone(520, 0.1, 'triangle', 0.11, 780);
      tone(780, 0.16, 'sine', 0.11, 1140, 0.065);
    },
    closeCall() {
      tone(660, 0.08, 'sawtooth', 0.095, 990, 0, 2400);
      tone(990, 0.14, 'sine', 0.11, 1340, 0.055);
    },
    portal() {
      // Deep Gravity Warp hum + shimmering harmonic sweep
      tone(95, 0.48, 'sawtooth', 0.13, 52, 0, 480);
      tone(190, 0.42, 'sawtooth', 0.11, 680, 0, 1600);
      tone(523.25, 0.34, 'sine', 0.1, 261.6, 0.09);
      tone(783.99, 0.3, 'triangle', 0.06, 1046.5, 0.14);
      noise(0.36, 'bandpass', 600, 1.5, 0.05, 0, 2200);
    },
    overdrive() {
      tone(220, 0.2, 'sawtooth', 0.13, 880, 0, 2200);
      tone(440, 0.26, 'square', 0.08, 1080, 0.08, 2600);
      noise(0.22, 'highpass', 1800, 0.9, 0.06, 0.04);
    },
    smash() {
      // Heavy metallic crash + shattering debris bursts
      tone(135, 0.22, 'square', 0.15, 38, 0, 750);
      tone(340, 0.12, 'sawtooth', 0.1, 145, 0, 1800);
      noise(0.18, 'highpass', 1600, 0.9, 0.11, 0);
      noise(0.14, 'bandpass', 3600, 1.6, 0.07, 0.045);
      noise(0.12, 'highpass', 4500, 1.2, 0.055, 0.09);
    },
    stumble() {
      tone(230, 0.14, 'sawtooth', 0.12, 115, 0, 1100);
      noise(0.09, 'bandpass', 900, 1.2, 0.05);
    },
    crash() {
      tone(175, 0.34, 'sawtooth', 0.16, 42, 0, 1000);
      tone(112, 0.3, 'square', 0.12, 36, 0.08, 600);
      noise(0.28, 'lowpass', 1400, 0.9, 0.11, 0);
    },
    countdownTick(final = false) {
      if (final) {
        tone(587.33, 0.1, 'triangle', 0.11, 880);
        tone(880, 0.18, 'sine', 0.11, 1174.66, 0.05);
      } else {
        tone(523.25, 0.09, 'triangle', 0.09, 523.25);
      }
    },
    missionComplete() {
      tone(587.33, 0.1, 'triangle', 0.1);
      tone(783.99, 0.11, 'triangle', 0.1, 783.99, 0.075);
      tone(1046.5, 0.22, 'sine', 0.12, 1174.66, 0.15);
    },
    tickRail(dt, running, speed, surface = 'track') {
      if (!enabled || paused || !running || !ctx || ctx.state !== 'running') return;
      if (surface === 'air') return;
      railDist += speed * dt;
      if (railDist >= 13.5) {
        railDist %= 13.5;
        railClack(surface);
      }
    },
    tickBgm(dt, running, intense) {
      if (!enabled || paused || !running || !ctx || ctx.state !== 'running') return;
      const stepLen = intense ? 0.105 : 0.122;
      bgmTimer += dt;
      if (bgmTimer < stepLen) return;
      bgmTimer %= stepLen;

      const s = step % 16;
      const pitchShift = intense ? 1.122 : 1;

      // Kick on 0, 4, 8, 12 (+ syncopated 14 when intense)
      if (s % 4 === 0 || (intense && s === 14)) {
        tone(135, 0.09, 'sine', 0.11, 42);
      }
      // Snare/clap on 4 and 12
      if (s === 4 || s === 12) {
        noise(0.085, 'bandpass', 1850, 1.1, 0.042);
        tone(195, 0.065, 'triangle', 0.05, 120);
      }
      // Crisp hi-hats
      if (s % 2 === 1) {
        noise(0.028, 'highpass', 7200, 0.8, s % 4 === 3 ? 0.026 : 0.016);
      } else if (intense) {
        noise(0.02, 'highpass', 8200, 0.8, 0.012);
      }

      // Groovy bassline
      const bass = [
        110, 0, 110, 220, 130.81, 0, 146.83, 130.81, 164.81, 0, 164.81, 146.83, 130.81, 110, 98, 110,
      ];
      if (bass[s]) {
        tone(bass[s] * pitchShift, 0.095, 'triangle', 0.052, bass[s] * pitchShift, 0, 650);
      }

      // Bright arpeggiated synth lead
      const lead = [
        440, 0, 523.25, 0, 659.25, 587.33, 523.25, 0, 440, 0, 587.33, 659.25, 783.99, 0, 659.25, 523.25,
      ];
      if (lead[s]) {
        const lf = lead[s] * pitchShift * (intense ? 1.5 : 1);
        tone(lf, 0.08, 'sine', intense ? 0.036 : 0.028);
      }

      step = (step + 1) % 16;
    },
  };
}
