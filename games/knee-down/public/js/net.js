// Online rooms: one WebSocket to a room code. The server only relays messages (src/worker.js);
// the first player in the room is the host: it picks the track, starts races and runs the bots.

export class Net {
  /** on: { welcome(m), join(m), leave(m), msg(from, m), status(s) } */
  constructor(on) {
    this.on = on;
    this.ws = null;
    this.want = false;
    this.id = null;
    this.host = null;
    this.peers = new Map(); // id -> name
    // a phone that was asleep or lost its network reconnects as soon as it is back
    this.wake = () => {
      if (this.want && (!this.ws || this.ws.readyState > 1) && !document.hidden) {
        this.tries = 0;
        this.open();
      }
    };
    if (typeof addEventListener === 'function') {
      addEventListener('online', this.wake);
      addEventListener('visibilitychange', this.wake);
    }
  }

  connect(code, name) {
    this.code = code;
    this.name = name;
    this.want = true;
    this.tries = 0;
    this.open();
  }

  open() {
    clearTimeout(this.retry);
    if (this.ws) {
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {}
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const base = location.pathname.replace(/[^/]*$/, ''); // works inside the lobby at /play/knee-down/ too
    const ws = new WebSocket(
      `${proto}//${location.host}${base}ws/${this.code}?name=${encodeURIComponent(this.name)}`,
    );
    this.ws = ws;
    // keepalive: the room drops players that go quiet, and a connection that died without closing
    // (a phone that lost its signal) is noticed here and reconnected
    let lastRx = Date.now();
    const keep = setInterval(() => {
      if (ws !== this.ws || ws.readyState > 1) return clearInterval(keep);
      if (ws.readyState !== 1) return;
      if (Date.now() - lastRx > 25000) {
        clearInterval(keep);
        const h = ws.onclose;
        ws.onclose = null;
        try {
          ws.close();
        } catch {}
        if (h) h({ code: 1006, reason: '' });
        return;
      }
      try {
        ws.send('{"t":"ping"}');
      } catch {}
    }, 10000);
    ws.onopen = () => {
      this.tries = 0;
      lastRx = Date.now();
      this.on.status('online');
    };
    ws.onmessage = (e) => {
      lastRx = Date.now();
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.t === 'welcome') {
        this.id = m.id;
        this.host = m.host;
        this.peers = new Map(m.peers.map((p) => [p.id, p.name]));
        this.on.welcome(m);
      } else if (m.t === 'join') {
        this.peers.set(m.id, m.name);
        this.host = m.host;
        this.on.join(m);
      } else if (m.t === 'leave') {
        this.peers.delete(m.id);
        this.host = m.host;
        this.on.leave(m);
      } else if (m.f && m.m) this.on.msg(m.f, m.m);
    };
    ws.onclose = (e) => {
      if (ws !== this.ws) return;
      if (!this.want) return;
      if (e.code === 1008 || this.tries > 4) {
        this.want = false;
        this.on.status('closed', e.reason || '');
        return;
      }
      this.on.status('reconnecting');
      this.retry = setTimeout(() => this.open(), Math.min(4000, 600 * 2 ** this.tries++));
    };
  }

  get isHost() {
    return this.id && this.id === this.host;
  }

  send(obj, to) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(to ? { ...obj, to } : obj));
  }

  leave() {
    this.want = false;
    clearTimeout(this.retry);
    if (this.ws) {
      this.ws.onclose = null;
      try {
        this.ws.close(1000, 'bye');
      } catch {}
    }
    this.ws = null;
    this.id = null;
    this.peers.clear();
  }
}

/* ---------- smoothing the other riders ----------
   State packets ('s' from each player, 'b' with the host's bots) arrive about 12 times a second, with
   jitter, and sometimes several at once after a stall. SnapBuffer keeps the last ones per rider and plays
   them back a little in the past (interpolation), so bikes glide between packets instead of jumping:
   - sender time: the packet's `tm` (sender's race clock, s) when it has one; otherwise it is worked out
     from the distance covered (d grows at v m/s), so a burst of packets is spread back out in time;
   - clock offset: the fastest packet seen sets it (lowest delay), drifting slowly if clocks drift;
   - delay: about one packet interval plus 2.5x the jitter, between 70 and 300 ms;
   - when packets stop, it extrapolates along the track for at most 0.3 s, then holds;
   - the result is then projected forward along the track by the playback delay (speed is smooth, so
     this stays smooth), which puts the bike about where its last packet says it is now;
   - any jump left (packets back after a stall) fades out over ~0.4 s instead of teleporting the bike.
   Pure maths (no DOM, no Three.js), so it can be tested in Node. */
const lerp = (a, b, t) => a + (b - a) * t;
const wrapPi = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class SnapBuffer {
  constructor(o = {}) {
    this.maxExtra = o.maxExtra ?? 0.3; // s of extrapolation before holding still
    this.minDelay = o.minDelay ?? 0.07;
    this.maxDelay = o.maxDelay ?? 0.3;
    // project the smooth playback forward along the track by the playback delay, so a friend is
    // shown where it is now (as far as the last packet knows), not where it was 150 ms ago
    this.lead = o.lead ?? true;
    this.settleTime = o.settleTime ?? 0.4; // s for a hidden jump to fade out
    this.maxSettle = o.maxSettle ?? 90; // m: bigger jumps snap

    this.riders = new Map();
  }

  clear() {
    this.riders.clear();
  }

  drop(id) {
    this.riders.delete(id);
  }

  /** A packet for one rider: { d, x, v, h? (heading), l? (lean), c? (0 up, 1 down, 2 thrown), fin?, tm? }. now: local time in seconds. */
  push(id, n, now) {
    if (!n || !isFinite(n.d) || !isFinite(n.x)) return;
    let j = this.riders.get(id);
    if (!j) {
      j = {
        list: [],
        offs: [],
        off: 0,
        jit: 0,
        gap: 1 / 12,
        last: 0,
        out: { ip: 1 },
        fin: 0,
        play: null,
        at: 0,
      };
      this.riders.set(id, j);
    }
    const prev = j.list[j.list.length - 1];
    let tm;
    if (isFinite(n.tm)) tm = +n.tm;
    else if (!prev) tm = now;
    else {
      // no sender clock: time from distance (robust to bursts), from arrival if the bike is nearly stopped
      const v = ((n.v || 0) + (prev.v || 0)) / 2;
      const dd = n.d - prev.d;
      tm = v > 4 && dd > 0 ? prev.tm + Math.min(1, dd / v) : Math.max(prev.tm + 0.005, now - j.off);
    }
    if (prev && tm <= prev.tm - 1) {
      // the sender's clock went back (a new race): start over
      j.list.length = 0;
      j.fin = 0;
      j.play = null;
      j.td = undefined;
    } else if (prev && tm <= prev.tm) return; // duplicate or out of order
    const off = now - tm;
    // the offset is the smallest one seen over the last 2.5 s: a faster packet lowers it at once, and if the
    // sender's clock falls behind (its tab was throttled, a route change) it rises again within 2.5 s
    if (!j.list.length) j.offs.length = 0;
    j.offs.push(now, off);
    while (j.offs.length > 2 && j.offs[0] < now - 2.5) j.offs.splice(0, 2);
    let lo = Infinity;
    for (let i = 1; i < j.offs.length; i += 2) lo = Math.min(lo, j.offs[i]);
    if (!j.list.length) {
      j.off = lo;
      j.jit = 0;
    } else {
      j.gap += (Math.min(0.5, tm - prev.tm) - j.gap) * 0.1;
      j.off = lo;
      j.jit += (Math.min(0.15, Math.abs(off - j.off)) - j.jit) * 0.1; // one stall doesn't blow it up
    }
    if (n.fin) j.fin = n.fin;
    j.list.push({ tm, d: +n.d, x: +n.x, v: +n.v || 0, h: +n.h || 0, l: +n.l || 0, c: +n.c || 0 });
    if (j.list.length > 40) j.list.splice(0, j.list.length - 40);
    j.last = now;
  }

  /** Playback delay for a rider, in seconds. */
  delay(id) {
    const j = this.riders.get(id);
    if (!j) return this.minDelay;
    return Math.min(this.maxDelay, Math.max(this.minDelay, j.gap * 1.1 + j.jit * 2.5));
  }

  /** Smoothed state of a rider at local time now (seconds), or null if nothing has arrived yet. */
  sample(id, now) {
    const j = this.riders.get(id);
    if (!j || !j.list.length) return null;
    const L = j.list,
      o = j.out;
    // playback clock: runs at real speed and eases toward its target (at most 15% fast or slow), so
    // changes in the measured delay or offset never make a rider jump or run backwards
    const want = now - j.off - this.delay(id),
      dtp = j.play === null ? 0 : Math.max(0, now - j.at);
    if (j.play === null || Math.abs(want - j.play) > 0.5) j.play = want;
    else {
      j.play += dtp * (1 + Math.max(-0.15, Math.min(0.15, (want - j.play) * 3)));
    }
    j.at = now;
    const t = j.play;
    // drop packets that are no longer needed (keep the one just before t)
    let k = 0;
    while (k + 1 < L.length && L[k + 1].tm <= t) k++;
    if (k > 0) L.splice(0, k);
    const a = L[0],
      b = L[1];
    if (b && t >= a.tm) {
      const f = (t - a.tm) / (b.tm - a.tm);
      o.d = lerp(a.d, b.d, f);
      o.x = lerp(a.x, b.x, f);
      o.v = lerp(a.v, b.v, f);
      o.h = a.h + wrapPi(b.h - a.h) * f;
      o.l = lerp(a.l, b.l, f);
      o.c = f < 0.5 ? a.c : b.c;
      o.extra = 0;
    } else if (t < a.tm) {
      Object.assign(o, a);
      o.extra = 0;
    } else {
      // past the newest packet: carry on along the track for a moment
      const e = Math.min(this.maxExtra, t - a.tm);
      o.d = a.d + a.v * e;
      o.x = a.x;
      o.v = a.v;
      o.h = a.h;
      o.l = a.l;
      o.c = a.c;
      o.extra = t - a.tm;
    }
    if (this.lead) {
      // the lead eases toward the current delay, so it never jumps either
      const dl = this.delay(id);
      j.lead = j.lead === undefined ? dl : j.lead + (dl - j.lead) * Math.min(1, dtp * 2);
      o.d +=
        o.v * Math.max(0, Math.min(j.lead, this.maxExtra + this.maxDelay - Math.min(o.extra, this.maxExtra)));
    }
    if (o.extra > this.maxExtra) o.v = 0; // no news for a while: hold still
    this.settle(j, o, dtp);
    o.fin = j.fin;
    o.ip = 1;
    delete o.tm;
    return o;
  }

  /**
   * Hides jumps in the played-back path (packets back after a stall, a burst that moves the playback
   * clock, a correction from the sender): a step that is far from what the speed predicts is turned
   * into an offset that fades out over ~0.4 s, so the bike catches up quickly instead of teleporting or
   * sliding backwards. Normal motion passes straight through (no added lag); a jump too big to hide
   * (a new race, a long outage) snaps.
   */
  settle(j, o, dt) {
    if (j.td === undefined || dt > 1) {
      j.td = o.d;
      j.tx = o.x;
      j.ed = j.ex = 0;
      return;
    }
    if (dt <= 0) {
      // sampled twice at the same moment: same answer
      j.td = o.d;
      j.tx = o.x;
      o.d += j.ed;
      o.x += j.ex;
      return;
    }
    const k = Math.exp(-dt / this.settleTime);
    j.ed *= k;
    j.ex *= k;
    const jd = j.td + o.v * dt - o.d, // how far this step is off what the speed predicts
      jx = j.tx - o.x;
    if (Math.abs(jd) > 0.5) j.ed += jd;
    if (Math.abs(jx) > 0.4) j.ex += jx;
    if (Math.abs(j.ed) > this.maxSettle) j.ed = 0;
    if (Math.abs(j.ex) > 7) j.ex = 0;
    j.td = o.d;
    j.tx = o.x;
    o.d += j.ed;
    o.x += j.ex;
  }

  /** Seconds since the last packet from a rider (Infinity if none). */
  age(id, now) {
    const j = this.riders.get(id);
    return j && j.list.length ? now - j.last : Infinity;
  }
}
