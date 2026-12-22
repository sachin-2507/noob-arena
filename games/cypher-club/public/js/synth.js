// Every sound in the club is made here from numbers when the game loads: drums, basses, keys, horns, tabla, voices.
// Each maker returns a Float32Array; voices() lists them all, so they can be made one by one without a stall.
const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function makers(sr) {
  let seed = 7;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; // -1..1
  };
  const make = (sec, fn) => {
    const n = Math.floor(sec * sr);
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = fn(i / sr, i);
    return o;
  };
  const noise = (sec) => make(sec, rnd);
  /** A second-order filter over the whole sound. type: lp hp bp. f may be a function of time. */
  function filt(a, type, f, q = 0.707) {
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    let [b0, b1, b2, a1, a2] = [0, 0, 0, 0, 0];
    const live = typeof f === 'function';
    const set = (fr) => {
      const w = (TAU * Math.min(sr * 0.46, Math.max(15, fr))) / sr;
      const c = Math.cos(w);
      const al = Math.sin(w) / (2 * q);
      const n = 1 / (1 + al);
      if (type === 'lp') [b0, b1, b2] = [(1 - c) / 2, 1 - c, (1 - c) / 2];
      else if (type === 'hp') [b0, b1, b2] = [(1 + c) / 2, -1 - c, (1 + c) / 2];
      else [b0, b1, b2] = [al, 0, -al];
      b0 *= n;
      b1 *= n;
      b2 *= n;
      a1 = -2 * c * n;
      a2 = (1 - al) * n;
    };
    if (!live) set(f);
    for (let i = 0; i < a.length; i++) {
      if (live && (i & 15) === 0) set(f(i / sr));
      const x = a[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      a[i] = y;
    }
    return a;
  }
  const env = (a, fn) => {
    for (let i = 0; i < a.length; i++) a[i] *= fn(i / sr);
    return a;
  };
  const sum = (...list) => {
    // (an array has an .at of its own, so only look for the delay on { a, at, g })
    const wait = (q) => Math.floor((q.a ? q.at || 0 : 0) * sr);
    const o = new Float32Array(Math.max(...list.map((q) => (q.a || q).length + wait(q))));
    for (const q of list) {
      const a = q.a || q;
      const g = q.g ?? 1;
      const d = wait(q);
      for (let i = 0; i < a.length; i++) o[i + d] += a[i] * g;
    }
    return o;
  };
  const drive = (a, k) => {
    const n = Math.tanh(k);
    for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k) / n;
    return a;
  };
  /** Loudest point at peak, the last few ms faded so nothing clicks. */
  const done = (a, peak = 0.9, fade = 0.012) => {
    let m = 1e-6;
    for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
    const f = Math.floor(fade * sr);
    for (let i = 0; i < a.length; i++) a[i] *= (peak / m) * Math.min(1, (a.length - 1 - i) / f);
    return a;
  };
  const saw = (p) => 2 * (p - Math.floor(p + 0.5));
  // a saw without the harsh edge that whistles at high notes
  const blep = (t, d) => {
    if (t < d) {
      t /= d;
      return t + t - t * t - 1;
    }
    if (t > 1 - d) {
      t = (t - 1) / d;
      return t * t + t + t + 1;
    }
    return 0;
  };
  function sawtooth(sec, f, phase = 0) {
    let p = phase;
    const live = typeof f === 'function';
    return make(sec, (t) => {
      const d = (live ? f(t) : f) / sr;
      p += d;
      p -= Math.floor(p);
      return 2 * p - 1 - blep(p, d);
    });
  }
  /** A plucked string: a burst of noise going round a delay line that dulls it a little on each trip. */
  function string(sec, f, { bright = 0.5, decay = 0.996, pick = 0.2, buzz = 0 } = {}) {
    const n = sr / f - 0.5;
    const L = Math.floor(n);
    const fr = n - L;
    const line = new Float32Array(L + 2);
    let lp = 0;
    for (let i = 0; i < L; i++) {
      lp += (rnd() - lp) * (0.15 + bright * 0.85);
      line[i] = lp;
    }
    // where it is plucked takes some of the overtones away
    const pk = Math.max(1, Math.floor(L * pick));
    const c = line.slice();
    for (let i = 0; i < L; i++) line[i] = c[i] - c[(i + pk) % L] * 0.8;
    let k = 0;
    let last = 0;
    let ap = 0;
    let apx = 0;
    const g = (1 - fr) / (1 + fr);
    return make(sec, () => {
      const x = line[k];
      let y = (x + last) * 0.5 * decay;
      last = x;
      if (buzz) y += buzz * Math.max(0, y) * (1 - Math.min(1, Math.abs(y) * 2)) * 0.02;
      const z = g * y + apx - g * ap;
      apx = y;
      ap = z;
      line[k] = z;
      k = (k + 1) % L;
      return x;
    });
  }
  /** A voice: a buzzing throat through the mouth's resonances. f(t) pitch, form(t) -> [f1, f2, f3]. */
  function voice(sec, f, form, { breath = 0.05, tone = 1 } = {}) {
    let p = Math.abs(rnd());
    const src = make(sec, (t) => {
      p += f(t) / sr;
      p -= Math.floor(p);
      // the opening and quick closing of the vocal cords
      const o = p < 0.6 ? Math.sin((Math.PI * p) / 0.6) ** 2 : 0;
      return o * tone - 0.3 + rnd() * breath;
    });
    filt(src, 'hp', 140);
    const out = new Float32Array(src.length);
    [1, 0.75, 0.42].forEach((g, i) => {
      const b = filt(src.slice(), 'bp', (t) => form(t)[i], [7, 9, 10][i]);
      for (let j = 0; j < b.length; j++) out[j] += b[j] * g;
    });
    return out;
  }
  const metal = (sec, base) => {
    const r = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];
    const p = r.map(() => Math.abs(rnd()));
    return make(sec, () => {
      let v = 0;
      for (let i = 0; i < 6; i++) {
        p[i] += (base * r[i]) / sr;
        v += p[i] % 1 < 0.5 ? 1 : -1;
      }
      return v / 6;
    });
  };
  const ex = (t, d) => Math.exp(-t / d);
  const glide = (t, a, b, d) => b + (a - b) * Math.exp(-t / d);
  const sweep = (sec, a, b, d, dec) => {
    let p = 0;
    return make(sec, (t) => {
      p += glide(t, a, b, d) / sr;
      return Math.sin(TAU * p) * ex(t, dec);
    });
  };

  /* ---- many people shouting one word ---- */
  function shout(word, people = 9) {
    const F = {
      hey: {
        f: (t) => [560 - 190 * Math.min(1, t / 0.22), 1750 + 450 * Math.min(1, t / 0.2), 2600],
        d: 0.34,
      },
      ho: { f: (t) => [520 - 90 * Math.min(1, t / 0.25), 900 - 130 * Math.min(1, t / 0.25), 2450], d: 0.36 },
      hoi: {
        f: (t) => {
          const k = Math.min(1, Math.max(0, (t - 0.1) / 0.16));
          return [540 - 210 * k, 860 + 1200 * k, 2500];
        },
        d: 0.38,
      },
      woo: { f: (t) => [360 - 40 * Math.min(1, t / 0.3), 820 - 120 * Math.min(1, t / 0.4), 2300], d: 0.75 },
    }[word];
    const list = [];
    for (let i = 0; i < people; i++) {
      const fem = i % 3 === 1;
      const base = (fem ? 235 : 128) * 2 ** ((rnd() * 4) / 12);
      const size = fem ? 1.15 : 0.98 + rnd() * 0.06;
      const up = word === 'woo';
      const len = F.d + 0.12 + Math.abs(rnd()) * 0.08;
      const v = voice(
        len,
        (t) =>
          base *
          (up
            ? 1.6 + 0.9 * Math.min(1, t / 0.35) - 0.5 * Math.max(0, t - 0.4)
            : 1.35 - 0.42 * Math.min(1, t / 0.3)) *
          (1 + 0.012 * Math.sin(t * 34 + i)),
        (t) => F.f(t).map((q) => q * size),
        { breath: 0.12 },
      );
      env(v, (t) => Math.min(1, t / 0.022) * ex(Math.max(0, t - F.d * 0.55), 0.075));
      // the breath of the h in front
      const h = env(filt(noise(0.09), 'bp', 1500 * size, 1.2), (t) => Math.sin((Math.PI * t) / 0.09) * 0.5);
      list.push({ a: v, at: 0.04 + Math.abs(rnd()) * 0.035, g: 0.5 + Math.abs(rnd()) * 0.5 });
      if (!up) list.push({ a: h, at: Math.abs(rnd()) * 0.03, g: 0.25 });
    }
    return sum(...list);
  }

  const strings = (m) => {
    const o = [-0.11, -0.06, -0.02, 0.03, 0.07, 0.12].map((d) => sawtooth(4.6, hz(m + d), Math.abs(rnd())));
    return done(
      env(filt(sum(...o), 'lp', 2100, 0.6), (t) => Math.min(1, t / 0.28)),
      0.7,
      0.1,
    );
  };
  const multi = (name, list, fn) => list.map((m) => [`${name}:${m}`, () => fn(m)]);

  const all = [
    /* drums */
    [
      'kick',
      () => {
        const click = env(filt(noise(0.03), 'lp', 3800), (t) => ex(t, 0.006));
        const body = sweep(0.42, 190, 52, 0.028, 0.13);
        const dust = env(filt(noise(0.16), 'bp', 420, 0.7), (t) => ex(t, 0.045));
        return done(drive(sum({ a: body, g: 1.1 }, { a: click, g: 0.5 }, { a: dust, g: 0.25 }), 1.8), 0.98);
      },
    ],
    [
      'kick808',
      () => {
        const click = env(filt(noise(0.02), 'bp', 2600, 0.8), (t) => ex(t, 0.004));
        return done(
          drive(sum({ a: sweep(0.5, 230, 47, 0.022, 0.15), g: 1.1 }, { a: click, g: 0.6 }), 2.2),
          0.98,
        );
      },
    ],
    [
      'snare',
      () => {
        const body = sum(sweep(0.25, 260, 185, 0.012, 0.075), {
          a: sweep(0.2, 420, 332, 0.01, 0.045),
          g: 0.6,
        });
        const wires = env(
          filt(filt(noise(0.34), 'hp', 1500), 'lp', 8500),
          (t) => 0.75 * ex(t, 0.075) + 0.4 * ex(t, 0.012),
        );
        const crack = env(filt(noise(0.05), 'bp', 2900, 1.1), (t) => ex(t, 0.009));
        return done(drive(sum({ a: body, g: 0.95 }, { a: wires, g: 0.95 }, { a: crack, g: 1.1 }), 1.7), 0.95);
      },
    ],
    [
      'clap',
      () => {
        const one = (d) => env(filt(filt(noise(0.3), 'bp', 1350, 0.9), 'hp', 650), (t) => ex(t, d));
        return done(
          sum(
            { a: one(0.006) },
            { a: one(0.006), at: 0.011, g: 0.9 },
            { a: one(0.007), at: 0.021, g: 0.95 },
            { a: one(0.07), at: 0.031, g: 1 },
          ),
          0.92,
        );
      },
    ],
    [
      'rim',
      () =>
        done(
          sum(
            sweep(0.09, 1850, 1700, 0.01, 0.012),
            { a: sweep(0.1, 520, 470, 0.01, 0.018), g: 0.8 },
            { a: env(filt(noise(0.03), 'bp', 3400, 1), (t) => ex(t, 0.004)), g: 0.7 },
          ),
          0.8,
        ),
    ],
    [
      'hat',
      () =>
        done(
          env(filt(sum(metal(0.1, 420), { a: noise(0.1), g: 0.55 }), 'hp', 7200, 0.9), (t) => ex(t, 0.019)),
          0.7,
        ),
    ],
    [
      'open',
      () =>
        done(
          env(
            filt(sum(metal(0.42, 420), { a: noise(0.42), g: 0.6 }), 'hp', 6600, 0.8),
            (t) => ex(t, 0.13) * Math.min(1, t / 0.002),
          ),
          0.7,
        ),
    ],
    [
      'crash',
      () =>
        done(
          env(
            filt(
              sum(metal(2.2, 310), { a: metal(2.2, 467), g: 0.8 }, { a: noise(2.2), g: 1 }),
              'hp',
              3600,
              0.6,
            ),
            (t) => (0.6 * ex(t, 0.5) + 0.5 * ex(t, 0.08)) * Math.min(1, t / 0.003),
          ),
          0.75,
        ),
    ],
    [
      'shaker',
      () =>
        done(
          env(
            filt(noise(0.1), 'bp', 6400, 0.8),
            (t) => Math.min(1, t / 0.018) * ex(Math.max(0, t - 0.018), 0.02),
          ),
          0.6,
        ),
    ],
    [
      'conga',
      () =>
        done(
          sum(sweep(0.36, 330, 268, 0.02, 0.095), {
            a: env(filt(noise(0.05), 'bp', 1500, 0.9), (t) => ex(t, 0.008)),
            g: 0.7,
          }),
          0.85,
        ),
    ],
    [
      // the right-hand tabla: a ringing, tuned skin
      'tabla',
      () => {
        const f = 294 * 1.5;
        const r = make(0.5, (t) => {
          let v = 0;
          [
            [1, 0.7, 0.05],
            [2, 1, 0.12],
            [3.01, 0.6, 0.09],
            [4.02, 0.28, 0.05],
            [5.04, 0.14, 0.035],
          ].forEach(([h, g, d]) => (v += g * Math.sin(TAU * f * h * t * 0.5) * ex(t, d)));
          return v;
        });
        return done(
          sum(r, { a: env(filt(noise(0.03), 'bp', 3000, 0.8), (t) => ex(t, 0.004)), g: 0.8 }),
          0.85,
        );
      },
    ],
    [
      // the left-hand one: a deep note the palm bends upward
      'bayan',
      () => {
        let p = 0;
        const b = make(0.55, (t) => {
          p += (78 + 46 * Math.min(1, Math.max(0, t - 0.03) / 0.16) + 60 * ex(t, 0.012)) / sr;
          return (Math.sin(TAU * p) + 0.25 * Math.sin(TAU * p * 2)) * ex(t, 0.19);
        });
        return done(sum(b, { a: env(filt(noise(0.04), 'lp', 900), (t) => ex(t, 0.008)), g: 0.6 }), 0.95);
      },
    ],
    [
      'dhol',
      () => {
        const skin = env(filt(noise(0.2), 'bp', 240, 1), (t) => ex(t, 0.05));
        const stick = env(filt(noise(0.03), 'bp', 1400, 1), (t) => ex(t, 0.005));
        return done(
          drive(sum(sweep(0.45, 150, 74, 0.03, 0.15), { a: skin, g: 0.8 }, { a: stick, g: 0.5 }), 1.8),
          0.95,
        );
      },
    ],
    [
      'dholt',
      () => {
        const ring = make(
          0.2,
          (t) => Math.sin(TAU * 420 * t) * ex(t, 0.03) + 0.6 * Math.sin(TAU * 790 * t) * ex(t, 0.022),
        );
        const stick = env(filt(noise(0.06), 'bp', 2700, 0.9), (t) => ex(t, 0.011));
        return done(sum(ring, { a: stick, g: 1.5 }), 0.85);
      },
    ],
    /* basses */
    ...multi('sub808', [30, 38], (m) => {
      let p = 0;
      const f = hz(m);
      const a = make(2.4, (t) => {
        p += (f * (1 + 3.2 * ex(t, 0.012))) / sr;
        return Math.sin(TAU * p) * (0.25 * ex(t, 0.05) + ex(t, 0.95)) * Math.min(1, t / 0.002);
      });
      return done(filt(drive(a, 2.6), 'lp', 1800), 0.95, 0.05);
    }),
    ...multi('upright', [31, 38, 45], (m) => {
      const f = hz(m);
      const body = make(1.5, (t) => {
        let v = 0;
        for (let h = 1; h < 9; h++)
          v += (Math.sin(TAU * f * h * t * (1 + 0.00025 * h * h)) * ex(t, 0.62 / (1 + h * 0.55))) / h ** 1.15;
        return v * Math.min(1, t / 0.006);
      });
      const finger = env(filt(noise(0.05), 'bp', 700, 0.8), (t) => ex(t, 0.01));
      return done(drive(sum(body, { a: finger, g: 0.5 }), 1.3), 0.9, 0.05);
    }),
    ...multi('moog', [33, 42], (m) => {
      const a = sum(
        sawtooth(1.3, hz(m)),
        { a: sawtooth(1.3, hz(m) * 1.006, 0.3), g: 0.8 },
        {
          a: make(1.3, (t) => Math.sin(TAU * hz(m - 12) * t)),
          g: 0.9,
        },
      );
      const cut = (t) => 190 + 1300 * ex(t, 0.11);
      return done(drive(filt(filt(a, 'lp', cut, 1.5), 'lp', cut, 0.7), 1.5), 0.9, 0.04);
    }),
    /* keys and strings */
    ...multi('rhodes', [52, 59, 65, 71], (m) => {
      const f = hz(m);
      return done(
        make(2.8, (t) => {
          const i = 1.5 * ex(t, 0.45) + 0.35;
          const tine = 0.16 * Math.sin(TAU * f * 14 * t) * ex(t, 0.05);
          const v =
            Math.sin(TAU * f * t + i * Math.sin(TAU * f * t) + tine) +
            0.25 * Math.sin(TAU * f * 2 * t) * ex(t, 0.3);
          return (
            v * ex(t, 1.05) * Math.min(1, t / 0.004) * (1 - 0.14 * (0.5 + 0.5 * Math.sin(TAU * 4.6 * t)))
          );
        }),
        0.8,
        0.1,
      );
    }),
    ...multi('piano', [50, 60, 69, 76], (m) => {
      const f = hz(m);
      const n = Math.min(14, Math.floor(9000 / f));
      const d = 1.6 * 2 ** ((60 - m) / 20);
      const hammer = env(filt(noise(0.05), 'lp', 2400), (t) => ex(t, 0.008));
      const tone = make(2.6, (t) => {
        let v = 0;
        for (let h = 1; h <= n; h++) {
          const q = f * h * Math.sqrt(1 + 0.0004 * h * h);
          v +=
            ((Math.sin(TAU * q * t) + 0.6 * Math.sin(TAU * q * 1.0011 * t)) * ex(t, d / (0.7 + h * 0.42))) /
            h ** 1.35;
        }
        return v * Math.min(1, t / 0.002);
      });
      return done(sum(tone, { a: hammer, g: 0.45 }), 0.85, 0.1);
    }),
    ...multi('bell', [67, 74, 80], (m) => {
      const f = hz(m);
      return done(
        make(1.9, (t) => {
          const a = Math.sin(TAU * f * t + 1.9 * ex(t, 0.28) * Math.sin(TAU * f * 3.5 * t));
          return (
            (a + 0.4 * Math.sin(TAU * f * 2.003 * t) * ex(t, 0.35)) * ex(t, 0.5) * Math.min(1, t / 0.002)
          );
        }),
        0.75,
        0.1,
      );
    }),
    ...multi('strings', [54, 61], strings),
    ...multi('horns', [57, 64, 70], (m) => {
      const o = [-0.08, 0, 0.07].map((d) =>
        sawtooth(
          1.1,
          (t) => hz(m + d - 0.7 * ex(t, 0.018)) * (1 + 0.004 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 4)),
        ),
      );
      const cut = (t) => 700 + 3400 * Math.min(1, t / 0.035) * (0.35 + 0.65 * ex(t, 0.22));
      return done(
        drive(
          env(
            filt(filt(sum(...o), 'lp', cut, 0.9), 'hp', 170),
            (t) => Math.min(1, t / 0.018) * (0.55 + 0.45 * ex(t, 0.16)),
          ),
          1.6,
        ),
        0.85,
        0.05,
      );
    }),
    ...multi('guitar', [62, 69], (m) =>
      done(filt(string(0.5, hz(m), { bright: 0.75, decay: 0.985, pick: 0.14 }), 'hp', 260), 0.8),
    ),
    ...multi('clav', [57, 64], (m) =>
      done(
        drive(
          filt(
            filt(string(0.7, hz(m), { bright: 0.95, decay: 0.988, pick: 0.09 }), 'hp', 220),
            'bp',
            1500,
            0.35,
          ),
          2.4,
        ),
        0.8,
      ),
    ),
    ...multi('tumbi', [74, 80], (m) =>
      done(filt(string(0.8, hz(m), { bright: 1, decay: 0.9915, pick: 0.07 }), 'bp', 2300, 0.4), 0.85),
    ),
    ...multi('sitar', [50, 58], (m) => {
      const f = hz(m);
      const s = string(2.8, f, { bright: 0.9, decay: 0.9985, pick: 0.06, buzz: 1 });
      // the flat bridge: overtones that open up one after another as the string settles
      const jaw = make(2.8, (t) => {
        let v = 0;
        for (let h = 3; h < 16; h++)
          v += Math.sin(TAU * f * h * t) * Math.exp(-(((h - 13 + t * 7) / 3) ** 2)) * ex(t, 0.8);
        return v;
      });
      return done(sum(s, { a: jaw, g: 0.13 }), 0.8, 0.1);
    }),
    ...multi('flute', [67, 74, 81], (m) => {
      const f = hz(m);
      let p = 0;
      const tone = make(3, (t) => {
        p +=
          (f *
            (1 +
              0.006 * Math.sin(TAU * 5.1 * t) * Math.min(1, Math.max(0, t - 0.18) * 4) -
              0.02 * ex(t, 0.025))) /
          sr;
        return Math.sin(TAU * p) + 0.32 * Math.sin(TAU * 2 * p) + 0.13 * Math.sin(TAU * 3 * p);
      });
      const air = filt(noise(3), 'bp', f * 2, 1.4);
      return done(
        env(
          sum(tone, { a: air, g: 0.3 }),
          (t) => Math.min(1, t / 0.05) * (0.86 + 0.14 * Math.sin(TAU * 5.1 * t)),
        ),
        0.7,
        0.1,
      );
    }),
    ...multi('reed', [64, 71], (m) => {
      const f = hz(m);
      let p = 0;
      const o = make(2.4, (t) => {
        p +=
          (f *
            (1 +
              0.009 * Math.sin(TAU * 5.6 * t) * Math.min(1, Math.max(0, t - 0.12) * 5) -
              0.05 * ex(t, 0.03))) /
          sr;
        return saw(p) * 0.6 + (p % 1 < 0.22 ? 0.7 : -0.2);
      });
      const a = sum(
        filt(o.slice(), 'bp', 1150, 1.4),
        { a: filt(o.slice(), 'bp', 2700, 2), g: 0.8 },
        {
          a: filt(o, 'lp', 900),
          g: 0.35,
        },
      );
      return done(
        env(a, (t) => Math.min(1, t / 0.03)),
        0.7,
        0.08,
      );
    }),
    [
      // one turn of a wave, played round and round for the sliding lead
      'whine:69',
      () => {
        const n = Math.round(sr / hz(69)) * 8;
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const p = (i / n) * 8 * TAU;
          o[i] = 0.75 * Math.sin(p) + 0.12 * Math.sin(2 * p) + 0.1 * Math.sin(3 * p);
        }
        return o;
      },
    ],
    /* people */
    [
      // a kiss: lips let go with a small squeak
      'kiss',
      () => {
        let p = 0;
        const squeak = make(0.13, (t) => {
          p += (1050 + 2100 * (t / 0.13) ** 2) / sr;
          return Math.sin(TAU * p) * Math.sin((Math.PI * t) / 0.13) ** 1.4;
        });
        const pop = env(filt(noise(0.09), 'bp', 2700, 1.8), (t) => Math.min(1, t / 0.003) * ex(t, 0.014));
        return done(sum({ a: squeak, g: 0.3 }, { a: pop, at: 0.112, g: 1 }), 0.7);
      },
    ],
    ['hey', () => done(shout('hey'), 0.8)],
    ['ho', () => done(shout('ho'), 0.8)],
    ['hoi', () => done(shout('hoi', 11), 0.8)],
    ['woo', () => done(filt(shout('woo', 7), 'hp', 260), 0.75)],
    [
      'cheer',
      () => {
        const list = [];
        for (let i = 0; i < 4; i++)
          list.push({ a: shout('woo', 5), at: 0.05 + i * 0.28 + Math.abs(rnd()) * 0.2, g: 0.9 });
        for (let i = 0; i < 3; i++) list.push({ a: shout('hey', 4), at: 0.1 + i * 0.36, g: 0.4 });
        // two wolf whistles over it
        for (const at of [0.35, 1.05]) {
          let p = 0;
          list.push({
            a: make(0.42, (t) => {
              p += (1500 + 1500 * Math.min(1, t / 0.12) - 1100 * Math.max(0, t - 0.2) * 4) / sr;
              return Math.sin(TAU * p) * Math.sin((Math.PI * t) / 0.42) ** 0.6;
            }),
            at,
            g: 0.16,
          });
        }
        const roar = env(
          filt(noise(2.4), 'bp', 900, 0.6),
          (t) => Math.min(1, t / 0.15) * ex(Math.max(0, t - 0.7), 0.6),
        );
        list.push({ a: roar, g: 0.35 });
        return done(sum(...list), 0.8, 0.2);
      },
    ],
    [
      'applause',
      () => {
        const list = [];
        for (let k = 0; k < 110; k++) {
          const f = 900 + Math.abs(rnd()) * 1500;
          const t0 = Math.abs(rnd()) ** 1.3 * 2.2;
          list.push({
            a: env(filt(noise(0.05), 'bp', f, 1.3), (t) => ex(t, 0.007)),
            at: t0,
            g: 0.3 + 0.7 * Math.abs(rnd()),
          });
        }
        return done(sum(...list), 0.6, 0.2);
      },
    ],
    [
      // a room full of people talking, too far off to make out
      'chatter',
      () => {
        const len = 7;
        const o = new Float32Array(Math.floor(len * sr));
        const V = [
          [700, 1200],
          [400, 2000],
          [300, 2300],
          [500, 900],
          [350, 800],
          [600, 1700],
        ];
        for (let who = 0; who < 9; who++) {
          const base = who % 2 ? 205 : 118;
          let t0 = Math.abs(rnd()) * 0.5;
          while (t0 < len - 0.4) {
            const d = 0.1 + Math.abs(rnd()) * 0.13;
            const [a, b] = [V[Math.floor(Math.abs(rnd()) * 5.99)], V[Math.floor(Math.abs(rnd()) * 5.99)]];
            const p = base * (1 + rnd() * 0.22);
            const v = voice(
              d,
              () => p,
              (t) => [a[0] + ((b[0] - a[0]) * t) / d, a[1] + ((b[1] - a[1]) * t) / d, 2600],
            );
            const at = Math.floor(t0 * sr);
            const g = 0.35 + 0.65 * Math.abs(rnd());
            for (let i = 0; i < v.length; i++) o[at + i] += v[i] * g * Math.sin((Math.PI * i) / v.length);
            t0 += d + (rnd() > 0.72 ? 0.35 + Math.abs(rnd()) : 0.01);
          }
        }
        return done(filt(o, 'lp', 1700), 0.6, 0.3);
      },
    ],
    [
      'clink',
      () =>
        done(
          make(0.6, (t) =>
            [2130, 3480, 5620, 7300].reduce(
              (v, f, i) => v + (Math.sin(TAU * f * t) * ex(t, 0.17 / (1 + i * 0.6))) / (1 + i * 0.5),
              0,
            ),
          ),
          0.5,
        ),
    ],
    [
      'pour',
      () => {
        let p = 0;
        return done(
          env(
            sum(
              filt(noise(1.3), 'bp', (t) => 700 + t * 900, 2.5),
              {
                a: make(1.3, (t) => {
                  p += (420 + t * 520 + 90 * Math.sin(t * 71) * Math.sin(t * 23)) / sr;
                  return Math.sin(TAU * p) * (0.5 + 0.5 * Math.sin(t * 97));
                }),
                g: 0.16,
              },
            ),
            (t) => Math.min(1, t / 0.1) * Math.min(1, (1.3 - t) / 0.2),
          ),
          0.4,
        );
      },
    ],
    [
      'door',
      () =>
        done(
          sum(
            sweep(0.5, 120, 58, 0.03, 0.12),
            { a: env(filt(noise(0.3), 'bp', 480, 0.8), (t) => ex(t, 0.05)), g: 0.7 },
            { a: env(metal(0.5, 190), (t) => ex(t, 0.09)), g: 0.12 },
            { a: env(filt(noise(0.05), 'bp', 2400, 1.5), (t) => ex(t, 0.01)), at: 0.05, g: 0.5 },
          ),
          0.8,
        ),
    ],
    [
      'jet',
      () =>
        done(
          env(
            filt(filt(noise(1.7), 'hp', 700), 'lp', (t) => 9000 * ex(t, 1) + 1500),
            (t) => Math.min(1, t / 0.02) * ex(Math.max(0, t - 0.5), 0.35),
          ),
          0.6,
          0.2,
        ),
    ],
    [
      'rise',
      () =>
        done(
          env(
            filt(noise(4), 'bp', (t) => 300 + 5200 * (t / 4) ** 2, 1.6),
            (t) => (t / 4) ** 1.6,
          ),
          0.55,
          0.02,
        ),
    ],
    [
      'boom',
      () =>
        done(
          drive(
            sum(sweep(1.8, 95, 32, 0.12, 0.55), {
              a: env(filt(noise(0.4), 'lp', 300), (t) => ex(t, 0.1)),
              g: 0.6,
            }),
            1.6,
          ),
          0.95,
          0.1,
        ),
    ],
    [
      'stomp',
      () =>
        done(
          sum(sweep(0.2, 130, 62, 0.02, 0.05), {
            a: env(filt(noise(0.09), 'lp', 1300), (t) => ex(t, 0.018)),
            g: 0.8,
          }),
          0.8,
        ),
    ],
    [
      'squeak',
      () => {
        let p = 0;
        return done(
          make(0.12, (t) => {
            p += (1500 + 900 * Math.sin(t * 40) + rnd() * 160) / sr;
            return saw(p) * Math.sin((Math.PI * t) / 0.12) ** 2;
          }),
          0.35,
        );
      },
    ],
    [
      'whoosh',
      () =>
        done(
          env(
            filt(noise(0.5), 'bp', (t) => 350 + 1700 * Math.sin((Math.PI * t) / 0.5) ** 2, 1.1),
            (t) => Math.sin((Math.PI * t) / 0.5) ** 2,
          ),
          0.5,
        ),
    ],
    [
      // vinyl: a soft hiss with crackle, looped under the older sounding songs
      'vinyl',
      () => {
        const o = filt(noise(3.7), 'bp', 3200, 0.4);
        for (let i = 0; i < o.length; i++) o[i] *= 0.1;
        for (let k = 0; k < 120; k++) {
          const at = Math.floor(Math.abs(rnd()) * (o.length - 400));
          const g = Math.abs(rnd()) ** 3;
          for (let i = 0; i < 40; i++) o[at + i] += rnd() * g * Math.exp(-i / 6);
        }
        return done(o, 0.5, 0.001);
      },
    ],
    ['tick', () => done(sweep(0.05, 2100, 1900, 0.01, 0.009), 0.5)],
    [
      'good',
      () =>
        done(
          make(
            0.5,
            (t) =>
              (Math.sin(TAU * 1046 * t) + 0.5 * Math.sin(TAU * 1568 * t)) *
              ex(t, 0.12) *
              Math.min(1, t / 0.003),
          ),
          0.5,
        ),
    ],
    [
      'win',
      () =>
        done(
          sum(
            ...[62, 66, 69, 74, 78].map((m, i) => ({
              a: env(
                filt(sawtooth(1.6 - i * 0.12, hz(m)), 'lp', 3200),
                (t) => Math.min(1, t / 0.01) * ex(t, 0.45),
              ),
              at: i * 0.12,
              g: 0.6,
            })),
          ),
          0.75,
          0.1,
        ),
    ],
  ];
  /* The DJ's hand on a record: a shout pushed back and forth under the needle. */
  const scratch = (moves) => () => {
    const src = sum(shout('hey', 1), { a: env(filt(noise(0.5), 'bp', 1800, 0.8), () => 0.25) });
    const total = moves.reduce((n, q) => n + q[0], 0);
    let k = 0;
    let t0 = 0;
    const o = make(total, (t) => {
      while (k < moves.length - 1 && t > t0 + moves[k][0]) t0 += moves[k++][0];
      const [d, a, b, cut = 1] = moves[k];
      const u = Math.min(1, (t - t0) / d);
      const pos = (a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * u))) * sr;
      const i = Math.floor(pos);
      const v = i + 1 < src.length ? src[i] + (src[i + 1] - src[i]) * (pos - i) : 0;
      return v * (u > cut ? 0 : 1) * Math.min(1, u * 14, (1 - u) * 14 + 0.2);
    });
    return done(filt(o, 'hp', 240), 0.7);
  };
  all.push(
    [
      'scratch0',
      scratch([
        [0.13, 0.03, 0.26],
        [0.13, 0.26, 0.03],
        [0.1, 0.03, 0.2],
        [0.1, 0.2, 0.03],
        [0.3, 0.03, 0.42],
      ]),
    ],
    [
      'scratch1',
      scratch([
        [0.08, 0.05, 0.2, 0.7],
        [0.08, 0.05, 0.22, 0.7],
        [0.16, 0.3, 0.02],
        [0.24, 0.02, 0.36],
      ]),
    ],
    [
      'scratch2',
      scratch([
        [0.2, 0.02, 0.32],
        [0.16, 0.32, 0.05],
        [0.07, 0.05, 0.18],
        [0.07, 0.18, 0.05],
        [0.07, 0.05, 0.18],
        [0.12, 0.18, 0.02],
      ]),
    ],
  );
  return all;
}

/** The sound of the room itself: a short dark tail, different in each ear. */
export function room(ctx, sec = 1.25) {
  const n = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const k = 0.75 - 0.6 * t; // the walls eat the highs first
      lp += ((Math.random() * 2 - 1) * Math.exp(-t * 6.2) - lp) * k;
      d[i] = lp * (i < 300 ? i / 300 : 1);
    }
    for (const ms of [11, 17, 23, 31, 43])
      d[Math.floor(((ms + c * 3) / 1000) * ctx.sampleRate)] += 0.5 * Math.exp(-ms / 30);
  }
  return b;
}
