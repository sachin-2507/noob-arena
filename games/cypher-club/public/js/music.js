// The band: plays the playlist from songs.js in step with the shared clock, and the club's own sounds.
import { at, swung, timeOf, countSec, EPOCH } from './songs.js';
import { makers, room } from './synth.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const MIX = {
  kick: 0.95, kick808: 0.9, snare: 0.66, clap: 0.52, rim: 0.42, hat: 0.25, open: 0.24, shaker: 0.16, crash: 0.26,
  conga: 0.32, tabla: 0.36, bayan: 0.6, dhol: 0.5, dholt: 0.24,
}; // prettier-ignore
const PAN = {
  hat: 0.18,
  open: 0.22,
  shaker: -0.35,
  conga: -0.3,
  rim: 0.12,
  tabla: 0.24,
  bayan: -0.1,
  dholt: 0.3,
};
const WET = { snare: 0.16, clap: 0.22, rim: 0.2, conga: 0.18, tabla: 0.16, crash: 0.2, dholt: 0.14 };
// each instrument: which bus, how much room, how long it rings after the note is let go
const VOICE = {
  upright: { bus: 'bass', gain: 0.62, rel: 0.09 },
  moog: { bus: 'bass', gain: 0.46, rel: 0.05 },
  sub808: { bus: 'bass', gain: 0.62, rel: 0.09 },
  rhodes: { bus: 'keys', gain: 0.2, rel: 0.22, wet: 0.2 },
  piano: { bus: 'keys', gain: 0.3, rel: 0.3, wet: 0.3 },
  bell: { bus: 'keys', gain: 0.3, rel: 0.5, wet: 0.4, pan: 0.15 },
  strings: { bus: 'keys', gain: 0.2, rel: 0.5, wet: 0.35 },
  horns: { bus: 'keys', gain: 0.24, rel: 0.09, wet: 0.24, pan: -0.15 },
  guitar: { bus: 'keys', gain: 0.24, rel: 0.05, wet: 0.14, pan: 0.32 },
  clav: { bus: 'keys', gain: 0.32, rel: 0.04, wet: 0.08, pan: -0.24 },
  tumbi: { bus: 'keys', gain: 0.4, rel: 0.1, wet: 0.16, pan: 0.1 },
  sitar: { bus: 'keys', gain: 0.3, rel: 0.4, wet: 0.25, pan: -0.2 },
  flute: { bus: 'keys', gain: 0.32, rel: 0.12, wet: 0.36, pan: 0.08 },
  reed: { bus: 'keys', gain: 0.34, rel: 0.08, wet: 0.3 },
  whine: { bus: 'keys', gain: 0.3, rel: 0.1, wet: 0.34, slide: 0.07 },
};

/** Works on a live or an offline audio context, so a song can also be rendered and measured. */
export class Band {
  constructor(ctx) {
    this.ctx = ctx;
    this.buf = new Map();
    this.multi = new Map(); // instrument -> its recorded notes
    const g = (v, to) => {
      const n = ctx.createGain();
      n.gain.value = v;
      if (to) n.connect(to);
      return n;
    };
    // out: volume <- the door (a low pass while you stand outside) <- soft clip <- glue
    this.volume = g(0.8, ctx.destination);
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -2;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.002;
    limit.release.value = 0.08;
    limit.connect(this.volume);
    this.door = ctx.createBiquadFilter();
    this.door.type = 'lowpass';
    this.door.frequency.value = 20000;
    this.door.Q.value = 0.4;
    this.doorGain = g(1, limit);
    this.door.connect(this.doorGain);
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) {
      const x = (i / 512 - 1) * 1.5;
      curve[i] = Math.tanh(x);
    }
    clip.curve = curve;
    clip.connect(this.door);
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -13;
    glue.ratio.value = 2;
    glue.attack.value = 0.018;
    glue.release.value = 0.16;
    glue.knee.value = 8;
    glue.connect(clip);
    this.music = g(0.6, glue);
    this.drums = g(0.92, this.music);
    this.sweep = ctx.createBiquadFilter(); // the DJ's filter on intros and outros
    this.sweep.type = 'highpass';
    this.sweep.frequency.value = 10;
    this.sweep.connect(this.music);
    this.duck = g(1, this.sweep); // basses and keys dip under the kick
    this.bass = g(0.62, this.duck);
    this.keys = g(1.35, this.duck);
    this.vox = g(0.42, this.music);
    // the club's own sounds: not the record, so not through its filters
    this.fx = g(0.8, limit);
    this.crowd = g(0.55, this.door);
    const rev = ctx.createConvolver();
    rev.buffer = room(ctx);
    this.wet = g(1, rev);
    rev.connect(g(0.5, clip));
    this.kits = new Map();
  }
  /** Makes every sound, a few at a time. progress(0..1). */
  async load(progress = () => {}) {
    const list = makers(this.ctx.sampleRate);
    let t = performance.now();
    for (let i = 0; i < list.length; i++) {
      const [name, make] = list[i];
      const a = make();
      const b = this.ctx.createBuffer(1, a.length, this.ctx.sampleRate);
      b.copyToChannel(a, 0);
      this.buf.set(name, b);
      const m = /^(\w+):(\d+)$/.exec(name);
      if (m) {
        if (!this.multi.has(m[1])) this.multi.set(m[1], []);
        this.multi.get(m[1]).push({ midi: Number(m[2]), b });
      }
      if (performance.now() - t > 24) {
        progress((i + 1) / list.length);
        await new Promise((ok) => setTimeout(ok));
        t = performance.now();
      }
    }
    this.ready = true;
    progress(1);
  }
  /** One sound, now or at a time. */
  play(name, { t = 0, gain = 1, rate = 1, to = this.fx, pan = 0, wet = 0, loop = false } = {}) {
    const b = this.buf.get(name);
    if (!b) return null;
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    s.loop = loop;
    const g = c.createGain();
    g.gain.value = gain;
    s.connect(g);
    let end = g;
    if (pan && c.createStereoPanner) {
      end = c.createStereoPanner();
      end.pan.value = clamp(pan, -1, 1);
      g.connect(end);
    }
    end.connect(to);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      end.connect(w);
      w.connect(this.wet);
    }
    s.start(Math.max(t, c.currentTime));
    return { s, g };
  }
  /** One note of an instrument. */
  note(voice, midi, t, len, vel, to = 0) {
    const V = VOICE[voice];
    const c = this.ctx;
    const set = this.multi.get(voice);
    let q = set[0];
    for (const o of set) if (Math.abs(o.midi - midi) < Math.abs(q.midi - midi)) q = o;
    const s = c.createBufferSource();
    s.buffer = q.b;
    const rate = 2 ** ((midi - q.midi) / 12);
    if (V.slide) {
      // the lead slides into each note from the one before
      s.loop = true;
      const from = this.last && t - this.last.end < 0.06 ? this.last.rate : rate * 0.94;
      s.playbackRate.setValueAtTime(from, t);
      s.playbackRate.exponentialRampToValueAtTime(rate, t + V.slide);
      this.last = { rate, end: t + len };
    } else s.playbackRate.setValueAtTime(rate, t);
    if (to) {
      const k = Math.min(len * 0.5, 0.35);
      s.playbackRate.setValueAtTime(rate, t + len - k);
      s.playbackRate.exponentialRampToValueAtTime(2 ** ((to - q.midi) / 12), t + len - k * 0.35);
    }
    const g = c.createGain();
    const v = V.gain * vel;
    g.gain.setValueAtTime(V.slide ? 0 : v, t);
    if (V.slide) g.gain.linearRampToValueAtTime(v, t + 0.02);
    g.gain.setValueAtTime(v, t + len);
    g.gain.setTargetAtTime(0, t + len, V.rel / 2.5);
    s.connect(g);
    let end = g;
    if (V.pan && c.createStereoPanner) {
      end = c.createStereoPanner();
      end.pan.value = V.pan;
      g.connect(end);
    }
    end.connect(this[V.bus]);
    if (V.wet) {
      const w = c.createGain();
      w.gain.value = V.wet;
      end.connect(w);
      w.connect(this.wet);
    }
    s.start(t);
    s.stop(t + len + V.rel * 2.4);
  }
  /** Schedules one sixteenth of a song. when(step in the bar) gives its audio time. */
  step(song, section, bar, sectionBar, step, when) {
    const six = song.barMs / 16000;
    const last = sectionBar === section.bars - 1;
    const kit = song.drums[last && section.drums === 'main' && song.drums.fill ? 'fill' : section.drums];
    for (const [name, lane] of Object.entries(kit.lanes)) {
      const k = (sectionBar * 16 + step) % lane.len;
      for (const h of lane.hits) {
        if (Math.floor(h.s) !== k) continue;
        const t = when(step + (h.s - k));
        const tune =
          name === 'conga'
            ? h.v > 0.9
              ? 0.78
              : h.v > 0.5
                ? 1
                : 1.26
            : name === 'tabla' && h.v < 0.6
              ? 1.34
              : 1;
        // no two hits by a person are the same
        const hum = 1 + (((h.s * 7 + bar * 3) % 5) - 2) * 0.012;
        this.play(name, {
          t,
          gain: MIX[name] * h.v * (section.drums === 'soft' ? 0.8 : 1),
          rate: tune * hum,
          to: this.drums,
          pan: PAN[name] || 0,
          wet: (WET[name] || 0) * h.v,
        });
        if ((name === 'kick' || name === 'kick808' || name === 'dhol') && h.v > 0.6) {
          this.duck.gain.setTargetAtTime(name === 'dhol' ? 0.8 : 0.55, t, 0.004);
          this.duck.gain.setTargetAtTime(1, t + 0.05, 0.075);
        }
      }
    }
    for (const id of section.on) {
      const p = song.parts[id];
      const k = (sectionBar * 16 + step) % p.len;
      for (const n of p.notes) {
        if (n.s !== k) continue;
        const t = when(step);
        n.n.forEach((m, i) =>
          this.note(p.voice, m, t + (n.n.length > 2 ? i * 0.007 : 0), n.l * six * 0.96, n.v * p.gain, n.to),
        );
      }
    }
    const t = when(step);
    if (step === 0 && sectionBar === 0) {
      if (section.crash) this.play('crash', { t, gain: MIX.crash, to: this.drums, pan: -0.2, wet: 0.2 });
      if (section.drop) this.play('boom', { t, gain: 0.5, to: this.music });
      const f = this.sweep.frequency;
      if (section.filter) {
        const d = section.bars * song.barMs * 0.001;
        f.cancelScheduledValues(t);
        f.setValueAtTime(section.filter > 0 ? 420 : 12, t);
        f.exponentialRampToValueAtTime(section.filter > 0 ? 14 : 520, t + d * 0.97);
        f.setValueAtTime(12, t + d);
      } else f.setValueAtTime(12, t);
    }
    if (
      section.rise &&
      sectionBar === Math.max(0, section.bars - Math.round(4 / (song.barMs / 1000))) &&
      step === 0
    )
      this.play('rise', { t, gain: 0.32, to: this.music, wet: 0.2 });
    // the crowd shouts on the second and fourth beat of every other bar
    if (section.vox && sectionBar % 4 === 3 && (step === 4 || step === 12))
      this.play(section.vox, { t, gain: 0.8, to: this.vox, wet: 0.25, rate: 1 + (bar % 3) * 0.02 });
    if (section.scratch && section.scratch.includes((sectionBar % 2) * 16 + step) && sectionBar % 4 > 1)
      this.play(`scratch${(bar + step) % 3}`, { t, gain: 0.3, to: this.keys, pan: 0.2, wet: 0.1 });
  }
}

/** Keeps the band in time with the server's clock. now() is the server time in ms. */
export class Player {
  constructor(now) {
    this.now = now;
    this.epoch = EPOCH;
    this.ctx = null;
    this.band = null;
    this.vol = { music: 0.8, fx: 0.8 };
    this.inside = false;
  }
  /** Makes the sound system, silent until the first tap: the sounds can be cooked meanwhile. */
  prepare() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.band = new Band(this.ctx);
      this.apply();
      this.muffle(!this.inside, 0);
    }
  }
  /** Must be called from a tap or a key press. */
  unlock() {
    this.prepare();
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  async load(progress) {
    if (!this.band || this.band.ready) return progress?.(1);
    if (!this.loading) this.loading = this.band.load(progress);
    await this.loading;
    if (!this.timer) {
      this.next = null;
      this.timer = setInterval(() => this.pump(), 40);
      this.beds();
    }
  }
  /** What is heard this moment, on the server's clock: the sound comes out a little after it is asked for. */
  heard() {
    const lat = this.ctx ? (this.ctx.outputLatency || this.ctx.baseLatency || 0) * 1000 : 0;
    return this.now() - clamp(lat, 0, 300);
  }
  /** Audio time of a moment on the server's clock. */
  audioTime(ms) {
    const off = this.ctx.currentTime * 1000 - this.now();
    // the clocks drift a hair and jump when the machine sleeps: follow slowly, unless it is far out
    if (this.off === undefined || Math.abs(off - this.off) > 60) this.off = off;
    else this.off += (off - this.off) * 0.02;
    return (ms + this.off) / 1000;
  }
  setEpoch(e) {
    if (e === this.epoch) return;
    this.epoch = e;
    if (!this.band) return;
    // fade the old song out under a scratch, and start afresh
    const old = this.band.music;
    const t = this.ctx.currentTime;
    old.gain.setTargetAtTime(0, t, 0.05);
    if (this.band.ready) this.band.play('scratch2', { gain: 0.5 });
    this.next = null;
    this.hush = this.now() + 420;
    setTimeout(() => old.gain.setTargetAtTime(0.6, this.ctx.currentTime, 0.02), 400);
  }
  pump() {
    const { ctx, band } = this;
    if (!band?.ready || ctx.state !== 'running') {
      this.next = null;
      return;
    }
    this.audioTime(0);
    const now = this.now();
    const ahead = document.hidden ? 1600 : 220; // a hidden page only gets a turn once a second
    if (this.next === null || this.next < now - 400) {
      // start at the coming sixteenth
      const p = at(Math.max(now + 30, this.hush || 0), this.epoch);
      const six = p.song.barMs / 16;
      this.next = Math.max(now + 30, this.hush || 0) + (Math.ceil(p.step) - p.step) * six;
      this.hush = 0;
    }
    let guard = 0;
    while (this.next < now + ahead && guard++ < 64) {
      const p = at(this.next + 2, this.epoch);
      const six = p.song.barMs / 16;
      const step = Math.min(15, Math.floor(p.step + 0.02));
      const barStart = this.next - step * six;
      band.step(p.song, p.section, p.bar, p.sectionBar, step, (s) =>
        Math.max(ctx.currentTime, this.audioTime(barStart + swung(s, p.song.swing) * six)),
      );
      if (this.vinyl) this.vinyl.g.gain.setTargetAtTime((p.song.vinyl || 0) * 0.12, ctx.currentTime, 0.5);
      this.next = barStart + (step + 1) * six;
    }
  }
  beds() {
    const b = this.band;
    this.vinyl = b.play('vinyl', { gain: 0, to: b.music, loop: true });
    this.talk = b.play('chatter', { gain: 0.34, to: b.crowd, loop: true });
    this.talk2 = b.play('chatter', { gain: 0.24, to: b.crowd, loop: true, rate: 1.13, pan: 0.6 });
  }
  /** Outside, the club is a thump through the wall. */
  muffle(on, sec = 1.4) {
    if (!this.band) return;
    const t = this.ctx.currentTime;
    const f = this.band.door.frequency;
    const g = this.band.doorGain.gain;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(20, f.value), t);
    f.exponentialRampToValueAtTime(on ? 210 : 20000, t + Math.max(0.01, sec));
    g.cancelScheduledValues(t);
    g.setTargetAtTime(on ? 0.7 : 1, t, Math.max(0.01, sec / 3));
  }
  apply() {
    if (!this.band) return;
    const t = this.ctx.currentTime;
    this.band.volume.gain.setTargetAtTime(this.vol.music * 1.05, t, 0.05);
    const k = this.vol.music > 0.02 ? this.vol.fx / Math.max(0.25, this.vol.music) : this.vol.fx;
    this.band.fx.gain.setTargetAtTime(Math.min(2, k) * 0.8, t, 0.05);
  }
  sfx(name, o) {
    if (this.band?.ready && this.ctx.state === 'running') return this.band.play(name, o);
    return null;
  }
  /** A sound on a coming count. */
  onCount(name, count, o = {}) {
    if (!this.band?.ready || this.ctx.state !== 'running') return;
    this.band.play(name, { ...o, t: this.audioTime(timeOf(count, this.epoch)) });
  }
  sec() {
    return countSec(at(this.now(), this.epoch).song);
  }
}
