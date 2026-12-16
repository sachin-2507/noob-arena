/* Background music, made with the Web Audio API: a small step sequencer playing synthesized drums,
   bass, chords, an arpeggio and a lead melody. Three original tracks: menu (laid back), fight (driving)
   and boss (heavy). main.js calls musicStart(kind) with kind = 'menu' | 'fight' | 'boss' | 'win' | 'lose',
   and musicStop(). Win and lose stop the loop; their short tunes are sound effects (SFX.win / SFX.lose). */

const MUS = { want: null, kind: null, timer: 0, step: 0, next: 0, out: null, echo: null };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Each song: tempo, a chord per bar (root note + chord tones), and 16-step patterns.
// Drum strings: x = hit, o = soft hit (or open hi-hat), . = rest.
const SONGS = {
  menu: {
    bpm: 92,
    chords: [
      [48, [0, 4, 7, 11]],
      [45, [0, 3, 7, 10]],
      [41, [0, 4, 7, 11]],
      [43, [0, 4, 7, 10]],
    ],
    kick: 'x.....o...x.....',
    snare: '........o.......',
    hat: 'o.o.o.o.o.o.o.o.',
    bass: [0, null, null, null, null, null, 7, null, 0, null, null, null, 12, null, 7, null],
    arp: 'slow',
    pad: true,
    lead: null,
  },
  fight: {
    bpm: 126,
    chords: [
      [45, [0, 3, 7]],
      [41, [0, 4, 7]],
      [48, [0, 4, 7]],
      [43, [0, 4, 7]],
    ],
    kick: 'x...x...x...x.x.',
    snare: '....x.......x..o',
    hat: 'x.x.x.x.x.x.x.ox',
    bass: [0, null, 0, 12, null, 0, 7, null, 0, null, 0, 12, null, 7, 10, null],
    arp: 'fast',
    pad: false,
    stab: true,
    // A minor pentatonic melody over 4 bars: [bar, step, note, length in steps]
    lead: [
      [0, 0, 76, 3],
      [0, 4, 74, 2],
      [0, 6, 72, 2],
      [0, 8, 69, 4],
      [0, 14, 72, 2],
      [1, 0, 74, 3],
      [1, 4, 72, 2],
      [1, 6, 69, 2],
      [1, 8, 65, 6],
      [2, 0, 72, 3],
      [2, 4, 74, 2],
      [2, 6, 76, 2],
      [2, 8, 79, 4],
      [2, 12, 76, 4],
      [3, 0, 74, 6],
      [3, 8, 71, 2],
      [3, 10, 74, 2],
      [3, 12, 79, 4],
    ],
  },
  boss: {
    bpm: 140,
    chords: [
      [38, [0, 3, 7]],
      [34, [0, 4, 7]],
      [36, [0, 4, 7]],
      [33, [0, 4, 7]],
    ],
    kick: 'x...x...x...x.xx',
    snare: '....x.......x...',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: [0, 0, 12, 0, 0, 12, 0, 1, 0, 0, 12, 0, 0, 12, 13, 12],
    arp: null,
    pad: true,
    stab: true,
    lead: [
      [0, 0, 74, 6],
      [0, 8, 77, 4],
      [0, 12, 76, 4],
      [1, 0, 74, 8],
      [1, 8, 70, 8],
      [2, 0, 72, 6],
      [2, 8, 76, 4],
      [2, 12, 79, 4],
      [3, 0, 73, 8],
      [3, 8, 76, 8],
    ],
  },
};

/* ---------- instruments (t = start time in AudioContext seconds) ---------- */
function mEnv(t, a, peak, d, node) {
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
  node.connect(g);
  return g;
}
function mOsc(type, f, t, dur) {
  const o = AC.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.start(t);
  o.stop(t + dur + 0.1);
  return o;
}
function mNoise(t, dur) {
  const s = AC.createBufferSource();
  s.buffer = noiseBuf;
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
  return s;
}
function mFilter(type, f, q = 1) {
  const n = AC.createBiquadFilter();
  n.type = type;
  n.frequency.value = f;
  n.Q.value = q;
  return n;
}
const INST = {
  kick(t, v) {
    const o = mOsc('sine', 150, t, 0.4);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    mEnv(t, 0.003, 0.9 * v, 0.35, o).connect(MUS.out);
    const c = mNoise(t, 0.02); // click
    mEnv(t, 0.001, 0.15 * v, 0.02, c.connect(mFilter('highpass', 2000))).connect(MUS.out);
  },
  snare(t, v) {
    const n = mNoise(t, 0.2);
    mEnv(t, 0.002, 0.45 * v, 0.18, n.connect(mFilter('bandpass', 1900, 0.8))).connect(MUS.out);
    const o = mOsc('triangle', 220, t, 0.1);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    mEnv(t, 0.002, 0.3 * v, 0.08, o).connect(MUS.out);
  },
  hat(t, v, open) {
    const n = mNoise(t, open ? 0.25 : 0.05);
    mEnv(t, 0.001, 0.13 * v, open ? 0.22 : 0.04, n.connect(mFilter('highpass', 8000))).connect(MUS.out);
  },
  bass(t, m, dur, heavy) {
    const f = mtof(m),
      lp = mFilter('lowpass', heavy ? 700 : 480, 4);
    lp.frequency.setValueAtTime(heavy ? 1400 : 900, t);
    lp.frequency.exponentialRampToValueAtTime(heavy ? 300 : 220, t + dur);
    const o = mOsc('sawtooth', f, t, dur),
      s = mOsc('square', f / 2, t, dur);
    const g = mEnv(t, 0.005, 0.32, dur, o.connect(lp));
    mEnv(t, 0.005, 0.18, dur, s).connect(MUS.out);
    g.connect(MUS.out);
  },
  pad(t, notes, dur) {
    const lp = mFilter('lowpass', 1100, 0.5);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const m of notes)
      for (const det of [-7, 7]) {
        const o = mOsc('sawtooth', mtof(m), t, dur);
        o.detune.value = det;
        o.connect(lp);
      }
    lp.connect(g).connect(MUS.out);
    g.connect(verbSend);
  },
  stab(t, notes) {
    const lp = mFilter('lowpass', 2200, 2);
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.15);
    for (const m of notes) mOsc('sawtooth', mtof(m), t, 0.2).connect(lp);
    mEnv(t, 0.003, 0.08, 0.18, lp).connect(MUS.out);
  },
  pluck(t, m, v = 1) {
    const o = mOsc('triangle', mtof(m), t, 0.3);
    const g = mEnv(t, 0.002, 0.09 * v, 0.25, o);
    g.connect(MUS.out);
    g.connect(MUS.echo);
  },
  lead(t, m, dur) {
    const o = mOsc('square', mtof(m), t, dur),
      o2 = mOsc('sawtooth', mtof(m), t, dur);
    o2.detune.value = 8;
    const vib = mOsc('sine', 5.5, t, dur),
      vg = AC.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(9, t + dur);
    vib.connect(vg);
    vg.connect(o.detune);
    vg.connect(o2.detune);
    const lp = mFilter('lowpass', 2600, 1);
    o.connect(lp);
    o2.connect(lp);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.02);
    g.gain.setValueAtTime(0.06, t + Math.max(0.03, dur - 0.05));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    lp.connect(g);
    g.connect(MUS.out);
    g.connect(MUS.echo);
    g.connect(verbSend);
  },
};

/* ---------- the sequencer ---------- */
function playStep(song, step, t, sp) {
  const s = step % 16,
    bar = Math.floor(step / 16) % 4,
    cycle = Math.floor(step / 64);
  const [root, tones] = song.chords[bar];
  const drum = (pat, fn) => {
    const c = pat[s];
    if (c === 'x') fn(t, 1, false);
    else if (c === 'o') fn(t, 0.55, true);
  };
  // the first bar of the menu tune and the fight intro bring the drums in gently
  const intro = step < 16 && song !== SONGS.boss;
  if (!intro || s % 8 === 0) drum(song.kick, INST.kick);
  if (!intro) drum(song.snare, INST.snare);
  drum(song.hat, INST.hat);
  const b = song.bass[s];
  if (b !== null && b !== undefined) INST.bass(t, root + b, sp * 1.6, song === SONGS.boss);
  if (song.pad && s === 0)
    INST.pad(
      t,
      tones.map((n) => root + 24 + n),
      sp * 16,
    );
  if (song.stab && (s === 2 || s === 10) && cycle % 2 === 1)
    INST.stab(
      t,
      tones.map((n) => root + 24 + n),
    );
  if (song.arp === 'fast') {
    const order = [0, 1, 2, 1];
    INST.pluck(t, root + 36 + tones[order[s % 4] % tones.length] + (s >= 8 ? 12 : 0), 0.8);
  } else if (song.arp === 'slow' && s % 2 === 0)
    INST.pluck(t, root + 24 + tones[(s / 2) % tones.length] + 12, 0.9);
  // the lead comes in on every other 4-bar section, so the music breathes
  if (song.lead && cycle % 2 === 1)
    for (const [lb, ls, m, len] of song.lead) if (lb === bar && ls === s) INST.lead(t, m, len * sp);
}
function musicTick() {
  const song = SONGS[MUS.kind];
  if (!song || !AC) return;
  const sp = 60 / song.bpm / 4; // seconds per 16th note
  if (MUS.next < AC.currentTime - 0.25) MUS.next = AC.currentTime + 0.05; // tab was asleep: don't burst
  while (MUS.next < AC.currentTime + 0.15) {
    if (!muted) playStep(song, MUS.step, MUS.next, sp);
    MUS.step++;
    MUS.next += sp;
  }
}
function musicStart(kind) {
  MUS.want = kind;
  if (!AC) return; // starts once sound is unlocked (initAudio calls back)
  if (MUS.kind === kind && MUS.timer) return;
  musicStop(true);
  MUS.kind = kind;
  const song = SONGS[kind];
  if (!song) return; // win / lose: just silence the loop
  MUS.out = AC.createGain();
  MUS.out.gain.setValueAtTime(0.0001, AC.currentTime);
  MUS.out.gain.linearRampToValueAtTime(1, AC.currentTime + 0.6);
  MUS.out.connect(musicBus);
  // a tempo-synced echo for the plucks and lead
  MUS.echo = AC.createDelay(1);
  MUS.echo.delayTime.value = (60 / song.bpm) * 0.75;
  const fb = AC.createGain();
  fb.gain.value = 0.32;
  const damp = mFilter('lowpass', 2500);
  MUS.echo.connect(damp).connect(fb).connect(MUS.echo);
  damp.connect(MUS.out);
  MUS.step = 0;
  MUS.next = AC.currentTime + 0.1;
  musicTick();
  MUS.timer = setInterval(musicTick, 25);
}
function musicStop(keepWant) {
  if (MUS.timer) clearInterval(MUS.timer);
  MUS.timer = 0;
  if (MUS.out && AC) {
    const out = MUS.out;
    out.gain.cancelScheduledValues(AC.currentTime);
    out.gain.setValueAtTime(out.gain.value, AC.currentTime);
    out.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 0.35);
    setTimeout(() => out.disconnect(), 600); // audio cleanup only, not gameplay
  }
  MUS.out = null;
  MUS.kind = null;
  if (!keepWant) MUS.want = null;
}
