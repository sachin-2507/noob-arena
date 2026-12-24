// Talking to people near you. The microphone is only ever opened when the player asks for it; pieces of voice go
// through the server, which hands them only to those who may hear them, so no player learns another's address.
import { RATE, FRAME, encode, decode } from './adpcm.js';

const TAP = `
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.k = sampleRate / ${RATE}; this.pos = 0; this.sum = 0; this.n = 0; this.out = new Float32Array(${FRAME}); this.at = 0; }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.n++; this.pos += 1;
      if (this.pos >= this.k) {
        this.pos -= this.k;
        this.out[this.at++] = this.sum / this.n;
        this.sum = this.n = 0;
        if (this.at === ${FRAME}) { this.port.postMessage(this.out.slice()); this.at = 0; }
      }
    }
    return true;
  }
}
registerProcessor('tap', Tap);`;

export class Voice {
  /** o: { ctx() the game's AudioContext, out() where sound goes, send(bytes), place(i) -> {gain, pan, dull} } */
  constructor(o) {
    Object.assign(this, o);
    this.on = false;
    this.mode = 'open'; // open: whenever you speak; push: while a key is held
    this.held = false;
    this.muted = new Set();
    this.level = 0;
    this.talking = false;
    this.heard = new Map(); // player -> when last heard
    this.people = new Map();
    this.enc = { i: 0 };
    this.floor = 0.006;
    this.hang = 0;
  }
  /** Asks for the microphone. Returns '' or why it did not work. */
  async start() {
    if (this.on) return '';
    if (!navigator.mediaDevices?.getUserMedia) return 'This browser has no microphone access here.';
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      return e?.name === 'NotFoundError'
        ? 'No microphone found.'
        : 'The microphone is blocked. Allow it for this site in your browser, then try again.';
    }
    try {
      const ctx = this.ctx();
      await ctx.resume();
      if (!this.tapped) {
        const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
        await ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        this.tapped = true;
      }
      this.src = ctx.createMediaStreamSource(stream);
      this.low = ctx.createBiquadFilter();
      this.low.type = 'lowpass';
      this.low.frequency.value = 7000;
      this.node = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 0 });
      this.node.port.onmessage = (e) => this.piece(e.data);
      this.src.connect(this.low).connect(this.node);
    } catch {
      for (const t of stream.getTracks()) t.stop();
      return 'Voice does not work in this browser.';
    }
    this.stream = stream;
    stream.getTracks()[0].onended = () => this.stop();
    this.on = true;
    return '';
  }
  stop() {
    this.on = this.talking = false;
    this.level = 0;
    for (const t of this.stream?.getTracks() || []) t.stop();
    this.node?.port.close?.();
    this.src?.disconnect();
    this.low?.disconnect();
    this.stream = this.src = this.node = null;
  }
  piece(pcm) {
    if (!this.on) return;
    let e = 0;
    for (const v of pcm) e += v * v;
    e = Math.sqrt(e / pcm.length);
    this.level += (Math.min(1, e * 7) - this.level) * 0.5;
    // the room's own hum is learnt slowly; speech stands out from it
    this.floor += (Math.min(e, 0.03) - this.floor) * (e < this.floor ? 0.2 : 0.004);
    if (e > Math.max(0.008, this.floor * 2.6)) this.hang = 6;
    else if (this.hang > 0) this.hang--;
    this.talking = this.mode === 'push' ? this.held : this.hang > 0;
    if (this.talking) this.send(encode(pcm, this.enc));
  }
  /** A piece of someone's voice from the server: the speaker, then the sound. */
  hear(buf) {
    const b = new Uint8Array(buf);
    const i = b[0];
    if (this.muted.has(i)) return;
    const pcm = decode(b.subarray(1));
    if (!pcm) return;
    const ctx = this.ctx();
    if (ctx.state !== 'running') return;
    let q = this.people.get(i);
    if (!q) {
      q = { gain: ctx.createGain(), dull: ctx.createBiquadFilter(), pan: ctx.createStereoPanner?.(), at: 0, last: 0, frac: 0 }; // prettier-ignore
      q.dull.type = 'lowpass';
      q.dull.frequency.value = 9000;
      q.gain.gain.value = 0;
      q.dull.connect(q.gain);
      if (q.pan) q.gain.connect(q.pan).connect(this.out());
      else q.gain.connect(this.out());
      this.people.set(i, q);
    }
    this.heard.set(i, performance.now());
    this.set(i, q, 0.02);
    // to the sound card's own rate, carrying on exactly where the last piece ended
    const k = RATE / ctx.sampleRate;
    const n = Math.floor((pcm.length - q.frac) / k);
    const buf2 = ctx.createBuffer(1, n, ctx.sampleRate);
    const o = buf2.getChannelData(0);
    let x = q.frac;
    for (let s = 0; s < n; s++, x += k) {
      const j = Math.floor(x);
      const a = j > 0 ? pcm[j - 1] : q.last;
      o[s] = a + (pcm[Math.min(j, pcm.length - 1)] - a) * (x - j);
    }
    q.frac = Math.max(0, x - pcm.length);
    q.last = pcm[pcm.length - 1];
    const now = ctx.currentTime;
    if (q.at < now + 0.01) {
      q.at = now + 0.11; // a first piece waits a little, so that late ones still fit
      for (let s = 0; s < 200 && s < n; s++) o[s] *= s / 200;
    } else if (q.at > now + 0.6) return; // far behind: skip
    const src = ctx.createBufferSource();
    src.buffer = buf2;
    src.connect(q.dull);
    src.start(q.at);
    q.at += n / ctx.sampleRate;
  }
  set(i, q, t = 0.08) {
    const p = this.place(i) || { gain: 0, pan: 0, dull: 9000 };
    const now = this.ctx().currentTime;
    q.gain.gain.setTargetAtTime(p.gain, now, t);
    q.dull.frequency.setTargetAtTime(p.dull, now, t);
    q.pan?.pan.setTargetAtTime(p.pan, now, t);
  }
  /** Once a frame: voices follow the people they belong to. */
  tick() {
    const now = performance.now();
    for (const [i, q] of this.people) if (now - (this.heard.get(i) || 0) < 900) this.set(i, q);
  }
  speaking(i) {
    return performance.now() - (this.heard.get(i) || -1e9) < 260;
  }
}
