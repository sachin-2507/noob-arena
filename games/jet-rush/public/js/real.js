/* Scenery that looks real, shared by the Noob Arena games (the same file in each one that uses it): photographed
   and painted surfaces with true sizes, wet ground, street lamps that light what stands near them, buildings
   with real window reveals, trees, rocks, street furniture and skies.
   Uses the global THREE (r149). Everything hangs off the global REAL. All colours given as '#rrggbb' are what
   you see on screen; the module turns them into linear light itself, whatever the game's colour settings. */
/* global THREE */
(function () {
  'use strict';
  // (a game with a graphics setting of its own says which it is before this file loads)
  const LOW =
    window.LOW_GRAPHICS ??
    (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900);
  const PI = Math.PI;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  /** '#rrggbb' or 0xrrggbb to a THREE.Color in linear light. */
  const C = (hex, k = 1) => {
    if (hex && hex.isColor) return hex;
    if (Array.isArray(hex)) return new THREE.Color(...hex);
    const n = typeof hex === 'string' ? parseInt(hex.slice(1), 16) : hex;
    const c = new THREE.Color();
    c.r = toLin(((n >> 16) & 255) / 255) * k;
    c.g = toLin(((n >> 8) & 255) / 255) * k;
    c.b = toLin((n & 255) / 255) * k;
    return c;
  };
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (a, b = 0) => {
    let h = Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  /* ================================ painted surfaces ================================ */
  /* A recipe gets the pixel (0..511 across the tile) and fills o: o.v = brightness or o.r/g/b, o.h = height. */
  const S = 512;
  const fields = {};
  function noise(name, cx, cy, octaves, seed) {
    if (fields[name]) return fields[name];
    const out = new Float32Array(S * S);
    const rnd = rng(seed);
    let amp = 1;
    let sum = 0;
    for (let o = 0; o < octaves; o++) {
      const nx = Math.min(S, cx << o);
      const ny = Math.min(S, cy << o);
      const g = Float32Array.from({ length: nx * ny }, rnd);
      for (let y = 0; y < S; y++) {
        const fy = (y / S) * ny;
        const y0 = fy | 0;
        let ty = fy - y0;
        ty = ty * ty * (3 - 2 * ty);
        const a = y0 * nx;
        const b = ((y0 + 1) % ny) * nx;
        for (let x = 0; x < S; x++) {
          const fx = (x / S) * nx;
          const x0 = fx | 0;
          let tx = fx - x0;
          tx = tx * tx * (3 - 2 * tx);
          const x1 = (x0 + 1) % nx;
          const p = g[a + x0] + (g[a + x1] - g[a + x0]) * tx;
          const q = g[b + x0] + (g[b + x1] - g[b + x0]) * tx;
          out[y * S + x] += (p + (q - p) * ty) * amp;
        }
      }
      sum += amp;
      amp *= 0.55;
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return (fields[name] = out);
  }
  const cloud = () => noise('cloud', 4, 4, 5, 11);
  const grain = () => noise('grain', 128, 128, 2, 12);
  const streak = () => noise('streak', 64, 2, 4, 13);
  const blob = () => noise('blob', 16, 16, 3, 14);
  const at = (f, x, y) => f[(y & (S - 1)) * S + (x & (S - 1))];
  const fibre = () => noise('fibre', 256, 5, 3, 15);
  /** A field drawn with brush strokes on a tile that repeats: paint(g, r) in white on black. */
  function drawn(name, seed, paint) {
    if (fields[name]) return fields[name];
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    const r = rng(seed);
    // everything near an edge is drawn on the other side too
    paint(g, r, (x, y, R, f) => {
      for (const dx of x < R ? [0, S] : x > S - R ? [0, -S] : [0])
        for (const dy of y < R ? [0, S] : y > S - R ? [0, -S] : [0]) {
          g.save();
          g.translate(x + dx, y + dy);
          f();
          g.restore();
        }
    });
    const d = g.getImageData(0, 0, S, S).data;
    return (fields[name] = Float32Array.from({ length: S * S }, (_, i) => d[i * 4] / 255));
  }
  /** Blades of grass lying every way, the later ones over the earlier. */
  const blades = () =>
    drawn('blades', 21, (g, r, put) => {
      g.lineCap = 'round';
      const n = 7000;
      for (let i = 0; i < n; i++) {
        const l = 12 + r() * 26;
        const a = r() * 6.283;
        const k = (r() - 0.5) * 16;
        const v = Math.round(40 + 175 * (i / n) * (0.45 + r() * 0.55));
        const w = 0.9 + r() * 1.5;
        put(r() * S, r() * S, 40, () => {
          g.rotate(a);
          g.strokeStyle = `rgb(${v},${v},${v})`;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(l / 2, k, l, k * 0.4);
          g.stroke();
        });
      }
    });
  /** Loose stones of all sizes: bright on top, dark at the foot. */
  const stones = () =>
    drawn('stones', 22, (g, r, put) => {
      for (let i = 0; i < 900; i++) {
        const q = 1.2 + r() ** 5 * 13;
        const a = r() * 3.14;
        const e = 0.6 + r() * 0.35;
        const v = 120 + r() * 120;
        put(r() * S, r() * S, 20, () => {
          g.rotate(a);
          g.scale(1, e);
          const f = g.createRadialGradient(-q * 0.2, -q * 0.25, 0, 0, 0, q);
          f.addColorStop(0, `rgba(${v},${v},${v},1)`);
          f.addColorStop(0.7, `rgba(${v * 0.75},${v * 0.75},${v * 0.75},1)`);
          f.addColorStop(1, 'rgba(30,30,30,0)');
          g.fillStyle = f;
          g.beginPath();
          g.arc(0, 0, q, 0, 7);
          g.fill();
        });
      }
    });
  /** Crushed stone: sharp-edged pieces of n a side, each its own size, tilt and shade (field: height; .shade). */
  const crushed = (() => {
    let f = null;
    return () => {
      if (f) return f;
      const n = 30;
      const cell = S / n;
      const P = [];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const r = (k) => hash(i * 7.1 + k * 3.3, j * 5.7 + k * 9.1);
          P.push([
            (i + 0.12 + r(1) * 0.76) * cell,
            (j + 0.12 + r(2) * 0.76) * cell,
            r(3), // how high it lies
            (r(4) - 0.5) * 0.11,
            (r(5) - 0.5) * 0.11,
            r(6),
            0.75 + r(7) * 0.5,
          ]);
        }
      f = new Float32Array(S * S);
      f.shade = new Float32Array(S * S);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const ci = Math.floor(x / cell);
          const cj = Math.floor(y / cell);
          let d1 = 1e9;
          let d2 = 1e9;
          let b = null;
          let bx = 0;
          let by = 0;
          for (let v = -1; v <= 1; v++)
            for (let u = -1; u <= 1; u++) {
              const p = P[((cj + v + n) % n) * n + ((ci + u + n) % n)];
              let dx = x - p[0];
              let dy = y - p[1];
              if (dx > S / 2) dx -= S;
              else if (dx < -S / 2) dx += S;
              if (dy > S / 2) dy -= S;
              else if (dy < -S / 2) dy += S;
              // corners, not circles
              const d = (Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.45) * p[6];
              if (d < d1) {
                d2 = d1;
                d1 = d;
                b = p;
                bx = dx;
                by = dy;
              } else if (d < d2) d2 = d;
            }
          const e = clamp((d2 - d1) / 4.2);
          f[y * S + x] = clamp(e * (0.45 + b[2] * 0.4 + bx * b[3] * 0.55 + by * b[4] * 0.55));
          f.shade[y * S + x] = b[5];
        }
      return f;
    };
  })();
  /** Rock where it has broken: tilted faces of two sizes, some of the joints between them open (field: height; .crack). */
  const broken = (() => {
    let f = null;
    /** Faces, about n across; each a plane of its own. fn(index, height, distance to the next face). */
    const faces = (n, seed, squash, warp, fn) => {
      const P = [];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const r = (k) => hash(i * 5.3 + k * 7.7 + seed, j * 8.9 + k * 2.1 + seed);
          P.push([
            i + 0.05 + r(1) * 0.9,
            j + 0.05 + r(2) * 0.9,
            r(3),
            (r(4) - 0.5) * 1.5,
            (r(5) - 0.62) * 1.5,
            r(6),
          ]);
        }
      const cell = S / n;
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const px = (x + (at(cloud(), x + seed, y) - 0.5) * warp) / cell;
          const py = (y + (at(cloud(), x, y + 170 + seed) - 0.5) * warp) / cell;
          const ci = Math.floor(px);
          const cj = Math.floor(py);
          let [d1, d2, h, open] = [1e9, 1e9, 0, 0];
          for (let v = -2; v <= 2; v++)
            for (let u = -2; u <= 2; u++) {
              const p = P[((cj + v + n * 2) % n) * n + ((ci + u + n * 2) % n)];
              const dx = px - (ci + u + (p[0] % 1));
              const dy = py - (cj + v + (p[1] % 1));
              const d = Math.hypot(dx * (1 + squash), dy) + Math.abs(dx + dy) * 0.22;
              if (d < d1) {
                d2 = d1;
                d1 = d;
                h = p[2] + dx * p[3] + dy * p[4];
                open = p[5];
              } else if (d < d2) d2 = d;
            }
          fn(y * S + x, h, (d2 - d1) * cell, open);
        }
    };
    return () => {
      if (f) return f;
      f = new Float32Array(S * S);
      f.crack = new Float32Array(S * S).fill(1);
      faces(5, 11, 0.5, 90, (i, h, e, o) => {
        f[i] = h * 0.62;
        if (o > 0.35) f.crack[i] = smooth(0, 5, e);
      });
      faces(15, 37, 0.25, 46, (i, h, e, o) => {
        f[i] = clamp(f[i] + (h - 0.4) * 0.34 + 0.12);
        if (o > 0.7) f.crack[i] *= 0.45 + 0.55 * smooth(0, 2.6, e);
      });
      return f;
    };
  })();
  const woodPx = (o, x, y, ring = 1) => {
    const bend = at(cloud(), x, y >> 1) * 26;
    const s = at(streak(), x * 2 + bend, y);
    const rings = 0.5 + 0.5 * Math.sin((x + bend * 3 * ring) * 0.0982 * 2 + at(blob(), x, y >> 2) * 5);
    const f = at(fibre(), x + (bend >> 1), y);
    // long splits along the grain, and boards gone grey in patches
    const split = smooth(0.66, 0.78, at(fibre(), x + 170 + (bend >> 1), (y >> 1) + 90)) * smooth(0.4, 0.6, s);
    const old = at(blob(), x + 30, (y >> 1) + 60);
    o.v = 0.5 + s * 0.24 + f * 0.36 + rings * 0.07 - split * 0.42 + (old - 0.5) * 0.24;
    o.h = 0.5 + s * 0.1 + f * 0.22 - split * 0.5;
  };
  const rgb = (o, r, g, b, v = 1) => {
    o.r = (r / 255) * v;
    o.g = (g / 255) * v;
    o.b = (b / 255) * v;
  };
  const RECIPES = {
    wood: { tile: 0.8, rough: 0.6, bump: 0.6, px: (o, x, y) => woodPx(o, x, y) },
    planks: {
      tile: 1.28,
      rough: 0.72,
      bump: 1.2,
      px(o, x, y) {
        const col = Math.floor(x / 64);
        const yy = (y + Math.floor(hash(col) * S)) % S;
        const e = smooth(0.5, 3.5, Math.min(Math.min(x - col * 64, (col + 1) * 64 - x), yy, S - yy));
        woodPx(o, x + col * 97, y + col * 41);
        o.v = o.v * (0.8 + hash(col, 5) * 0.28) * (0.3 + 0.7 * e);
        o.h = o.h * 0.4 + e * 0.6;
      },
    },
    // round logs lying one on another, 0.32 m each
    logs: {
      tile: 1.28,
      rough: 0.86,
      bump: 3.4,
      px(o, x, y) {
        const row = Math.floor(y / 128);
        const t = ((y % 128) / 128) * 2 - 1;
        woodPx(o, y * 2 + row * 131, x + row * 57);
        const crack =
          smooth(0.6, 0.78, at(fibre(), y * 2 + row * 31, x)) * smooth(0.45, 0.6, at(blob(), x, y)) * 0.34;
        const round = Math.sqrt(Math.max(0, 1 - t * t * 0.96));
        o.v = (o.v - crack) * (0.34 + 0.66 * round) * (0.86 + hash(row, 3) * 0.2);
        o.h = round * 0.9 + o.h * 0.1 - crack * 0.4;
      },
    },
    plaster: {
      tile: 2.5,
      rough: 0.88,
      bump: 0.5,
      px(o, x, y) {
        const c = at(cloud(), x, y);
        const s = at(streak(), x, y >> 1);
        o.v = 0.86 + c * 0.13 - s * 0.05 - (at(grain(), x, y) > 0.8 ? 0.03 : 0);
        o.h = c * 0.5 + at(grain(), x, y) * 0.25;
      },
    },
    stone: {
      tile: 2.2,
      rough: 0.88,
      bump: 1.7,
      px(o, x, y) {
        const wob = (at(blob(), x, y) - 0.5) * 16;
        const xx = (x + wob + S) % S;
        const yy = (y + wob * 0.6 + S) % S;
        const row = Math.floor(yy / 128);
        const xs = (xx + (row % 2) * 85) % S;
        const col = Math.floor(xs / 170.6667);
        const ex = Math.min(xs - col * 170.6667, (col + 1) * 170.6667 - xs);
        const e = smooth(3, 13, Math.min(ex, yy - row * 128, (row + 1) * 128 - yy));
        const n = at(cloud(), x, y);
        o.v =
          (0.62 + hash(col, row) * 0.24 + (n - 0.5) * 0.34 + (at(grain(), x, y) - 0.5) * 0.14) *
          (0.5 + 0.5 * e);
        o.h = e * (0.7 + n * 0.3);
      },
    },
    rock: {
      tile: 2.4,
      rough: 0.93,
      bump: 2.6,
      px(o, x, y) {
        const f = broken();
        const i = (y & 511) * S + (x & 511);
        const n = at(cloud(), x + 60, y + 20);
        const g = at(grain(), x, y);
        const c = f.crack[i];
        const v = (0.62 + f[i] * 0.36 + (n - 0.5) * 0.34 + (g - 0.5) * 0.2) * (0.42 + 0.58 * c);
        const warm = smooth(0.45, 0.72, at(cloud(), x + 210, y + 330)); // iron in some of it
        rgb(o, lerp(218, 228, warm), lerp(217, 206, warm), lerp(212, 180, warm), v);
        o.h = f[i] * 0.86 * (0.5 + 0.5 * c) + g * 0.1;
      },
    },
    bark: {
      tile: 1.1,
      rough: 0.96,
      bump: 3.2,
      px(o, x, y) {
        const w = (at(cloud(), x, y) - 0.5) * 70;
        const f = at(streak(), x * 1.6 + w, y * 1.5);
        const plate = smooth(0.36, 0.6, f) * smooth(0.22, 0.5, at(blob(), x, y >> 1));
        const g = at(grain(), x, y);
        const v = 0.36 + plate * 0.52 + (g - 0.5) * 0.2;
        rgb(o, 232, 214, 196, v);
        o.h = plate * 0.85 + g * 0.15;
      },
    },
    grass: {
      tile: 2.2,
      rough: 0.97,
      bump: 1.8,
      px(o, x, y) {
        const l = at(blades(), x, y);
        const g = at(grain(), x, y);
        const n = at(cloud(), x + 200, y + 77);
        const dry = clamp(smooth(0.5, 0.74, n) + (at(blob(), x, y) - 0.5) * 0.7);
        rgb(o, lerp(84, 142, dry), lerp(98, 124, dry), lerp(48, 78, dry), 0.26 + l * 1.05 + (g - 0.5) * 0.16);
        o.h = l;
      },
    },
    dirt: {
      tile: 2.4,
      rough: 0.97,
      bump: 1.8,
      px(o, x, y) {
        const n = at(cloud(), x, y) * 0.6 + at(blob(), x, y) * 0.4;
        const g = at(grain(), x, y);
        const st = at(stones(), x, y);
        const k = smooth(0.12, 0.3, st);
        const v = 0.54 + n * 0.56 + (g - 0.5) * 0.36;
        // stones are greyer than the earth they lie in, with a dark rim where they sink into it
        const rim = 1 - smooth(0.02, 0.12, st) * (1 - k) * 0.4;
        rgb(o, lerp(128, 142, k), lerp(110, 136, k), lerp(90, 126, k), lerp(v, 0.45 + st * 0.75, k) * rim);
        o.h = n * 0.4 + g * 0.2 + st * 0.9;
      },
    },
    // the stones a railway lies on
    ballast: {
      tile: 1.7,
      rough: 0.95,
      bump: 4.2,
      px(o, x, y) {
        const F = crushed();
        const h = at(F, x, y);
        const k = at(F.shade, x, y);
        const g = at(grain(), x, y);
        const v = (0.42 + k * 0.42) * (0.32 + 0.78 * smooth(0, 0.34, h)) + (g - 0.5) * 0.1;
        const rust = smooth(0.62, 0.9, k) * 0.5 + at(blob(), x, y) * 0.24;
        rgb(o, 214, lerp(208, 186, rust), lerp(202, 160, rust), v);
        o.h = h;
      },
    },
    // small square tiles with rounded edges, eight to a picture
    tiles: {
      tile: 1.2,
      rough: 0.28,
      bump: 0.9,
      px(o, x, y) {
        const row = Math.floor(y / 64);
        const xs = (x + (row % 2) * 64) % S;
        const c = Math.floor(xs / 128);
        const e = smooth(0.8, 4, Math.min(xs - c * 128, (c + 1) * 128 - xs, y % 64, 64 - (y % 64)));
        const n = at(cloud(), x, y);
        o.v =
          lerp(0.42, 0.9 + hash(c, row) * 0.08 - smooth(0.6, 0.9, at(streak(), x, y >> 1)) * 0.1, e) -
          n * 0.05;
        o.h = e;
      },
    },
    // the floor of a wood: needles, twigs and moss
    forest: {
      tile: 2.6,
      rough: 0.98,
      bump: 2.2,
      px(o, x, y) {
        const n = at(cloud(), x, y);
        const tw = at(blades(), x * 1.0, y) * 0.75 + at(stones(), x + 90, y + 40) * 0.25;
        const g = at(grain(), x, y);
        const moss = smooth(0.5, 0.64, at(cloud(), x + 130, y + 260));
        const v = 0.36 + tw * 0.75 + (g - 0.5) * 0.28;
        rgb(o, lerp(128, 78, moss), lerp(98, 104, moss), lerp(66, 44, moss), v * (0.8 + n * 0.4));
        o.h = tw * 0.7 + g * 0.3;
      },
    },
    sand: {
      tile: 2.5,
      rough: 0.95,
      bump: 1,
      px(o, x, y) {
        const n = at(cloud(), x, y);
        const r = 0.5 + 0.5 * Math.sin(y * 0.0982 + (n - 0.5) * 14);
        rgb(o, 222, 198, 156, 0.78 + n * 0.2 + r * 0.06 + (at(grain(), x, y) - 0.5) * 0.16);
        o.h = r * 0.4 + at(grain(), x, y) * 0.3 + n * 0.3;
      },
    },
    fabric: {
      tile: 0.5,
      rough: 0.93,
      bump: 0.7,
      px(o, x, y) {
        const a = Math.sin(x * 0.3927) * Math.cos(y * 0.3927);
        o.v = 0.84 + a * 0.08 + at(cloud(), x, y) * 0.14;
        o.h = 0.5 + a * 0.4;
      },
    },
    roof: {
      tile: 1.6,
      rough: 0.9,
      bump: 2,
      px(o, x, y) {
        const row = Math.floor(y / 64);
        const xs = (x + (row % 2) * 32) % S;
        const col = Math.floor(xs / 64);
        const e = smooth(1, 4, Math.min(xs - col * 64, (col + 1) * 64 - xs));
        const t = (y % 64) / 64;
        const g = at(grain(), x, y);
        o.v =
          (0.62 + hash(col, row) * 0.3 + (g - 0.5) * 0.24) *
          (0.55 + 0.45 * e) *
          (0.55 + 0.45 * smooth(0, 0.12, t));
        o.h = (1 - t) * 0.7 * e + g * 0.1;
      },
    },
    steel: {
      tile: 1.4,
      rough: 0.42,
      metal: 0.9,
      bump: 0.25,
      px(o, x, y) {
        o.v = 0.84 + at(streak(), x * 3, y) * 0.12 + at(cloud(), x, y) * 0.08;
        o.h = at(streak(), x * 3, y) * 0.5;
      },
    },
    paint: {
      tile: 1.6,
      rough: 0.5,
      bump: 0.35,
      px(o, x, y) {
        const n = at(blob(), x, y) * 0.6 + at(cloud(), x + 50, y) * 0.4;
        const chip = smooth(0.66, 0.7, n);
        const s = at(streak(), x, y >> 1);
        const v = 0.92 + at(cloud(), x, y) * 0.1 - s * 0.1;
        rgb(o, lerp(255, 128, chip), lerp(255, 92, chip), lerp(255, 72, chip), v);
        o.h = 0.5 - chip * 0.5;
      },
    },
    leaf: {
      tile: 0.4,
      rough: 0.6,
      bump: 0.6,
      px(o, x, y) {
        const v = Math.abs((x % 256) - 128) < 5 ? 0.12 : 0;
        o.v = 0.78 + at(cloud(), x, y) * 0.26 + v;
        o.h = 0.5 + v * 2;
      },
    },
    ripple: {
      tile: 6,
      rough: 0.1,
      bump: 1.6,
      px(o, x, y) {
        o.v = 1;
        o.h = at(cloud(), x, y) * 0.6 + at(blob(), x + 90, y + 40) * 0.4;
      },
    },
    plain: { tile: 1, rough: 0.7, bump: 0 },
  };
  /* photographed surfaces (Poly Haven, CC0): colour, bumps, and occlusion + roughness + metal in one picture */
  const PHOTOS = {
    asphalt: { file: 'asphalt_02', tile: 3.2, rough: 0.95 },
    pavement: { file: 'pavement_02', tile: 2.6, rough: 1 },
    concrete: { file: 'concrete_wall_008', tile: 3, rough: 1 },
    concreteFloor: { file: 'concrete_floor_worn_001', tile: 3, rough: 1 },
    brick: { file: 'red_brick_03', tile: 2, rough: 1 },
    shutter: { file: 'painted_metal_shutter', tile: 1.6, rough: 1 },
    metalPlate: { file: 'metal_plate', tile: 1.4, rough: 1, grey: 34 },
    blueMetal: { file: 'blue_metal_plate', tile: 1.6, rough: 1 },
    rust: { file: 'rusty_metal_02', tile: 1.5, rough: 1 },
    metalSheet: { file: 'box_profile_metal_sheet', tile: 1.6, rough: 1, grey: 23.8 },
    leather: { file: 'fabric_leather_02', tile: 0.6, rough: 1 },
    grate: { file: 'metal_grate_rusty', tile: 1, rough: 1 },
  };
  // what a photographed surface looks like on average, for the moment before its picture has loaded
  const AVG = {
    asphalt: '#6d6c69',
    pavement: '#8a857c',
    concrete: '#8f8c85',
    concreteFloor: '#85827b',
    brick: '#7c5242',
    shutter: '#77807f',
    metalPlate: '#77777a',
    blueMetal: '#4d6478',
    rust: '#7a4c33',
    metalSheet: '#8b9095',
    leather: '#4a3428',
    grate: '#5e4a3c',
  };

  const cfg = { dir: '', aniso: LOW ? 2 : 6, side: LOW ? 256 : 512 };
  const texs = new Map();
  let waiting = 0;
  const waiters = [];
  const settle = () => {
    if (--waiting === 0) for (const f of waiters.splice(0)) f();
  };
  function dot(css) {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const g = c.getContext('2d');
    g.fillStyle = css;
    g.fillRect(0, 0, 4, 4);
    return c;
  }
  function wrap(t, srgb) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = cfg.aniso;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  }
  function photo(file, kind, css) {
    const url = `${cfg.dir}${file}_${kind}.jpg`;
    if (texs.has(url)) return texs.get(url);
    const t = wrap(new THREE.Texture(dot(css)), kind === 'diff');
    texs.set(url, t);
    const img = new Image();
    waiting++;
    img.onload = () => {
      t.dispose(); // (the stand-in was another size)
      t.image = img;
      t.needsUpdate = true;
      settle();
    };
    img.onerror = settle;
    img.src = url;
    return t;
  }
  function painted(name) {
    if (texs.has(name)) return texs.get(name);
    const s = RECIPES[name];
    const side = cfg.coarse && cfg.coarse.includes(name) ? Math.min(256, cfg.side) : cfg.side;
    const color = new Uint8Array(side * side * 4);
    const normal = new Uint8Array(side * side * 4);
    const h = new Float32Array(side * side);
    const step = S / side;
    const o = { v: -1, r: 0, g: 0, b: 0, h: 0 };
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const i = y * side + x;
        o.v = -1;
        s.px(o, x * step, y * step);
        const [r, g, b] = o.v >= 0 ? [o.v, o.v, o.v] : [o.r, o.g, o.b];
        color[i * 4] = clamp(r) * 255 + 0.5;
        color[i * 4 + 1] = clamp(g) * 255 + 0.5;
        color[i * 4 + 2] = clamp(b) * 255 + 0.5;
        color[i * 4 + 3] = 255;
        h[i] = o.h;
      }
    const k = s.bump * 3 * (side / 512);
    const m = side - 1;
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const i = y * side + x;
        const dx = (h[y * side + ((x - 1) & m)] - h[y * side + ((x + 1) & m)]) * k;
        const dy = (h[((y - 1) & m) * side + x] - h[((y + 1) & m) * side + x]) * k;
        const l = 1 / Math.hypot(dx, dy, 1);
        normal[i * 4] = (dx * l * 0.5 + 0.5) * 255;
        normal[i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255;
        normal[i * 4 + 2] = (l * 0.5 + 0.5) * 255;
        normal[i * 4 + 3] = 255;
      }
    const tex = (data, srgb) => {
      const t = wrap(new THREE.DataTexture(data, side, side, THREE.RGBAFormat), srgb);
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      return t;
    };
    const out = { map: tex(color, true), normalMap: tex(normal, false) };
    texs.set(name, out);
    return out;
  }
  /** A picture drawn on a canvas. */
  function canvas(w, h, draw, { srgb = true, repeat = false } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.anisotropy = cfg.aniso;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }

  /* ================================ the shader ================================ */
  const U = {
    time: { value: 0 },
    // light on the ground from lamps, fires and signs, seen from above (see lamps())
    lampMap: { value: null },
    lampBox: { value: new THREE.Vector4(0, 0, 1, 0) }, // centre x and z, 1 / width, strength
    wind: { value: 1 },
    // a world that slides past a player who stays put: how far it has come (see scroll())
    shift: { value: new THREE.Vector2(0, 0) }, // wrapped to the lamps' box, and the whole way
    // a stretch of the way that is under cover (a tunnel): from z, to z, how soft its ends are, strength
    cover: { value: new THREE.Vector4(0, 0, 1, 0) },
    coverSun: { value: new THREE.Vector3(0.2, 0.2, 0.2) }, // what is left of the sun in there
    coverSky: { value: new THREE.Vector3(0.2, 0.2, 0.2) }, // and of the light of the sky
    coverFog: { value: new THREE.Color(0, 0, 0) },
    coverAmb: { value: new THREE.Color(0, 0, 0) }, // light that is everywhere in there
    // two rows of strip lights overhead, seen again in whatever is shiny: x (left and right), height, how far
    // apart, half a tube's length; their colour
    rows: { value: new THREE.Vector4(6, 7, 12.5, 1.2) },
    rowGlow: { value: new THREE.Color(0, 0, 0) },
  };
  {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    U.lampMap.value = t;
  }
  const VERT_HEAD = `
varying vec3 vRlW;
#ifdef RL_OWN
varying vec3 vRlT;
#endif
uniform float rlTime, rlWind;
#ifdef RL_WORLD
uniform float rlTile;
#endif
`;
  const VERT_WIND = `
#ifdef RL_SWAY
{
  vec4 rlB = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    rlB = instanceMatrix * rlB;
  #endif
  #ifndef RL_OWN
  rlB = modelMatrix * rlB;
  #endif
  float rlS = sin( rlTime * 1.3 + rlB.x * 0.35 + rlB.z * 0.27 ) * 0.6 + sin( rlTime * 3.1 + rlB.x * 1.7 + rlB.y * 2.3 ) * 0.25;
  transformed.xz += vec2( 1.0, 0.6 ) * rlS * RL_SWAY * rlWind;
}
#endif
`;
  const VERT_END = `
{
  vec4 rlP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    rlP = instanceMatrix * rlP;
  #endif
  #ifdef RL_OWN
    vRlT = rlP.xyz;
    vRlW = ( modelMatrix * rlP ).xyz;
  #else
    rlP = modelMatrix * rlP;
    vRlW = rlP.xyz;
  #endif
  #ifdef RL_WORLD
    vec3 rlN = normal;
    #ifdef USE_INSTANCING
      rlN = mat3( instanceMatrix ) * rlN;
    #endif
    #ifndef RL_OWN
      rlN = mat3( modelMatrix ) * rlN;
    #endif
    rlN = normalize( rlN );
    vec3 rlA = abs( rlN );
    vUv = ( rlA.y > 0.72 ? vec2( rlP.x, -rlP.z )
      : rlA.x > rlA.z ? vec2( -rlP.z * sign( rlN.x ), rlP.y ) : vec2( rlP.x * sign( rlN.z ), rlP.y ) ) / rlTile;
  #endif
}
`;
  const FRAG_HEAD = `
varying vec3 vRlW;
#ifdef RL_OWN
varying vec3 vRlT; // where on the thing itself, wherever that has moved to
#else
#define vRlT vRlW
#endif
uniform sampler2D rlLampMap;
uniform vec4 rlLampBox, rlCover;
uniform vec2 rlShift;
uniform vec3 rlCovSun, rlCovSky, rlCovFog, rlCovAmb, rlRowGlow;
uniform vec4 rlRows;
float rlUnder() {
  // (a hall is never wider than 12.4 m either side, nor higher than 14.4)
  return rlCover.w * step( abs( vRlW.x ), 12.4 ) * step( vRlW.y, 14.4 ) * smoothstep( rlCover.x - rlCover.z, rlCover.x, vRlW.z ) * smoothstep( rlCover.y + rlCover.z, rlCover.y, vRlW.z );
}
#ifdef RL_MACRO
uniform vec4 rlLook; // macro variation, grime at the foot, wetness, puddles
#endif
float rlHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float rlNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rlHash( i ), rlHash( i + vec2( 1, 0 ) ), u.x ), mix( rlHash( i + vec2( 0, 1 ) ), rlHash( i + vec2( 1, 1 ) ), u.x ), u.y );
}
vec3 rlLampAt( vec2 p ) {
  vec2 q = ( p - vec2( 0.0, rlShift.x ) - rlLampBox.xy ) * rlLampBox.z + 0.5;
  vec3 c = texture2D( rlLampMap, q ).rgb;
  return c * c * rlLampBox.w;
}
`;
  const FRAG_MAP = `
float rlPud = 0.0;
#ifdef RL_GREY
  // the photo is of something painted: only its light and dark are used, the colour is the one asked for
  { float rlG = dot( sampledDiffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * RL_GREY;
  diffuseColor.rgb = diffuse * mix( 1.0, rlG, 0.8 ); }
#endif
#ifdef RL_SLAB
  // cast slabs: a joint all round, each its own shade, a corner cracked here and there, trodden gum
  {
    vec2 rlG2 = vRlT.xz / RL_SLAB, rlC2 = floor( rlG2 ), rlF2 = abs( fract( rlG2 ) - 0.5 );
    float rlA2 = fwidth( rlG2.x ) + fwidth( rlG2.y ), rlE2 = 0.5 - max( rlF2.x, rlF2.y );
    float rlH2 = rlHash( rlC2 );
    float rlJ = smoothstep( 0.004, 0.011 + rlA2, rlE2 ) * ( 0.8 + 0.2 * smoothstep( 0.0, 0.07, rlE2 ) );
    float rlFar = smoothstep( 0.02, 0.2, rlA2 );
    diffuseColor.rgb *= mix( mix( 0.34, 1.0, rlJ ) * ( 0.82 + 0.3 * rlH2 ), 0.95, rlFar );
    if ( rlH2 > 0.8 ) {
      vec2 q = fract( rlG2 ) - 0.5;
      float cr = abs( dot( q, normalize( vec2( rlH2 - 0.88, 0.07 ) ) ) - 0.12 + ( rlNoise( vRlT.xz * 5.0 ) - 0.5 ) * 0.16 );
      diffuseColor.rgb *= mix( 0.4, 1.0, max( rlFar, smoothstep( 0.002, 0.007 + rlA2, cr ) ) );
    }
    vec2 rlQ = floor( vRlT.xz * 1.9 );
    vec2 rlO = vec2( rlHash( rlQ + 3.1 ), rlHash( rlQ + 8.7 ) ) * 0.8 + 0.1;
    float rlGum = length( fract( vRlT.xz * 1.9 ) - rlO ) - 0.03 * rlHash( rlQ + 1.3 );
    diffuseColor.rgb *= mix( 0.55, 1.0, max( rlFar, smoothstep( 0.0, 0.012, rlGum ) ) );
  }
#endif
#ifdef RL_MACRO
{
  vec2 rlP = vRlT.xz + vRlT.y * vec2( 0.37, 0.61 );
  float rlN1 = rlNoise( rlP * 0.13 ) * 0.62 + rlNoise( rlP * 0.61 + 7.1 ) * 0.38;
  #ifdef RL_SEG
    // pieces of a way laid end to end: whatever is random dies down at the joints
    float rlEnd = smoothstep( 0.0, 5.0, min( -vRlT.z, RL_SEG + vRlT.z ) );
    rlN1 = mix( 0.5, rlN1, rlEnd );
  #endif
  diffuseColor.rgb *= 1.0 + ( rlN1 - 0.5 ) * 2.0 * rlLook.x;
  #ifdef RL_FOOT
    float rlF = smoothstep( 1.7, 0.0, vRlT.y + ( rlN1 - 0.5 ) * 1.6 );
    float rlRun = rlNoise( vec2( ( vRlT.x + vRlT.z ) * 3.1, vRlT.y * 0.22 ) );
    diffuseColor.rgb *= 1.0 - rlLook.y * ( rlF * 0.62 + smoothstep( 0.55, 0.85, rlRun ) * 0.3 );
  #endif
  #ifdef RL_WET
    float rlT = 0.72 - rlLook.w * 0.22;
    float rlW = rlNoise( vRlT.xz * 0.09 ) * 0.6 + rlNoise( vRlT.xz * 0.31 + 7.1 ) * 0.28 + rlNoise( vRlT.xz * 1.7 + 3.3 ) * 0.12;
    #ifdef RL_SEG
      rlW = mix( 0.4, rlW, rlEnd );
    #endif
    rlPud = rlLook.w > 0.0 ? smoothstep( rlT, rlT + 0.04, rlW ) : 0.0;
    float rlD = smoothstep( rlT - 0.18, rlT, rlW ) * rlLook.z;
    diffuseColor.rgb *= mix( 1.0, 0.6, max( rlPud, max( rlD * 0.65, rlLook.z * 0.25 ) ) );
  #endif
}
#endif
`;
  const FRAG_ROUGH = `
#ifdef RL_ARM
  diffuseColor.rgb *= mix( 1.0, texelRoughness.r, 0.8 );
#endif
#ifdef RL_WET
  roughnessFactor *= 1.0 - rlLook.z * 0.42;
  roughnessFactor = mix( roughnessFactor, 0.045, rlPud );
#endif
`;
  const FRAG_LAMP = `
{
  vec3 rlL = rlLampAt( vRlW.xz );
  #ifdef RL_COVER
    rlL *= rlUnder();
  #endif
  if ( rlLampBox.w > 0.0 && max( rlL.r, max( rlL.g, rlL.b ) ) > 0.002 ) {
    vec3 rlK = vec3( 0.4, 0.45, 0.15 );
    float rlC = dot( rlL, rlK );
    vec2 rlG = vec2( dot( rlLampAt( vRlW.xz + vec2( 1.2, 0.0 ) ), rlK ) - rlC, dot( rlLampAt( vRlW.xz + vec2( 0.0, 1.2 ) ), rlK ) - rlC );
    vec3 rlDir = normalize( vec3( rlG.x * 5.0, rlC * 1.6 + 0.004, rlG.y * 5.0 ) );
    vec3 rlWn = inverseTransformDirection( normal, viewMatrix );
    float rlD = 0.3 + 0.7 * max( dot( rlWn, rlDir ), 0.0 );
    rlL *= rlD * smoothstep( 9.0, 3.5, RL_LAMP_Y );
    reflectedLight.indirectDiffuse += rlL * material.diffuseColor;
    #ifdef RL_WET
      reflectedLight.indirectSpecular += rlL * rlPud * 0.05;
    #endif
  }
}
`;
  // under cover: little sun, little sky
  const FRAG_COVER = `
{
  float rlU = rlUnder();
  if ( rlU > 0.0 ) {
    vec3 rlS = mix( vec3( 1.0 ), rlCovSun, rlU ), rlK = mix( vec3( 1.0 ), rlCovSky, rlU );
    reflectedLight.directDiffuse *= rlS;
    reflectedLight.directSpecular *= rlS;
    #if defined( RE_IndirectDiffuse )
      irradiance = irradiance * rlK + rlCovAmb * rlU;
    #endif
    #if defined( RE_IndirectSpecular )
      iblIrradiance *= rlK;
      radiance = radiance * rlK + rlCovAmb * rlU * 0.12;
      {
        // where the reflected line of sight meets the height of the lamps, and how near a tube that is
        vec3 rlV = normalize( vRlW - cameraPosition );
        vec3 rlR = reflect( rlV, inverseTransformDirection( normal, viewMatrix ) );
        float rlT2 = ( rlRows.y - vRlW.y ) / ( abs( rlR.y ) < 0.001 ? 0.001 : rlR.y );
        if ( rlT2 > 0.0 && rlT2 < 90.0 ) {
          vec2 rlQ2 = vRlW.xz + rlR.xz * rlT2;
          float rlB2 = 0.12 + rlT2 * material.roughness * material.roughness * 1.5;
          float rlX2 = abs( abs( rlQ2.x ) - rlRows.x );
          float rlZ2 = abs( ( fract( ( rlQ2.y - rlShift.y ) / rlRows.z ) - 0.5 ) * rlRows.z );
          float rlE3 = smoothstep( rlB2 + 0.1, 0.0, rlX2 ) * smoothstep( rlRows.w + rlB2, max( 0.0, rlRows.w - rlB2 ), rlZ2 );
          radiance += rlRowGlow * rlU * rlE3 * ( 0.14 / ( 0.1 + rlB2 ) ) * smoothstep( 90.0, 30.0, rlT2 );
        }
      }
    #endif
  }
}
`;
  const FRAG_FOG = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  #ifdef RL_HAZE
    fogFactor = RL_HAZE; // far off and staying there: always as deep in the haze
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, rlCovFog, rlUnder() ), fogFactor );
#endif
`;
  /** Leaves right at the lens melt away, so that a branch never hides the game. */
  const FRAG_NEAR = `
#ifdef RL_NEAR
  if ( smoothstep( RL_NEAR * 0.35, RL_NEAR, length( vViewPosition ) ) < fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.001 ) discard;
#endif
`;
  /** Give any standard material the street lamps' light (and, with options, true-size tiling, wear and wet). */
  function patch(m, o = {}) {
    if (m.userData.real) return m;
    m.userData.real = true;
    const defs = { RL_LAMP_Y: cfg.lampY || 'vRlW.y' }; // (how high above the lit ground)
    if (o.world) defs.RL_WORLD = 1;
    if (cfg.own || o.own) defs.RL_OWN = 1;
    if (cfg.seg) defs.RL_SEG = cfg.seg.toFixed(1);
    if (cfg.cover) defs.RL_COVER = 1;
    if (o.macro || o.foot || o.wet || o.puddles) defs.RL_MACRO = 1;
    if (o.foot) defs.RL_FOOT = 1;
    if (o.wet || o.puddles) defs.RL_WET = 1;
    if (o.arm) defs.RL_ARM = 1;
    if (o.slab) defs.RL_SLAB = o.slab.toFixed(3);
    if (o.sway) defs.RL_SWAY = o.sway.toFixed(3);
    if (o.grey) defs.RL_GREY = o.grey.toFixed(3);
    if (o.haze) defs.RL_HAZE = o.haze.toFixed(3);
    if (o.matte) defs.RL_MATTE = 1;
    if (o.near) defs.RL_NEAR = o.near.toFixed(3);
    const look = { value: new THREE.Vector4(o.macro || 0, o.foot || 0, o.wet || 0, o.puddles || 0) };
    m.userData.look = look;
    const before = m.onBeforeCompile;
    const beforeKey = m.customProgramCacheKey;
    const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
    const head = Object.entries(defs)
      .map(([k, v]) => `#define ${k} ${v}\n`)
      .join('');
    m.onBeforeCompile = function (sh, r) {
      if (own) before.call(this, sh, r);
      sh.uniforms.rlTime = U.time;
      sh.uniforms.rlWind = U.wind;
      sh.uniforms.rlLampMap = U.lampMap;
      sh.uniforms.rlLampBox = U.lampBox;
      sh.uniforms.rlShift = U.shift;
      sh.uniforms.rlCover = U.cover;
      sh.uniforms.rlCovSun = U.coverSun;
      sh.uniforms.rlCovSky = U.coverSky;
      sh.uniforms.rlCovFog = U.coverFog;
      sh.uniforms.rlCovAmb = U.coverAmb;
      sh.uniforms.rlRows = U.rows;
      sh.uniforms.rlRowGlow = U.rowGlow;
      sh.uniforms.rlTile = { value: o.world || 1 };
      sh.uniforms.rlLook = look;
      sh.vertexShader = (head + VERT_HEAD + sh.vertexShader)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_WIND}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_END}`);
      sh.fragmentShader = (head + sh.fragmentShader)
        .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAG_NEAR}`)
        // (a shader that replaces this step itself says /*map*/ where the wear should go)
        .replace(/#include <map_fragment>|\/\*map\*\//, (q) => `${q}\n${FRAG_MAP}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
        .replace(
          '#include <lights_fragment_end>',
          `${defs.RL_COVER ? FRAG_COVER : ''}#include <lights_fragment_end>\n${FRAG_LAMP}`,
        ); // grass and loose earth have no skin to shine: without this they go white towards the sun
      if (defs.RL_MATTE)
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
#ifdef RL_WET
  { float k = max( 0.12, rlPud ); material.specularColor *= k; material.specularF90 = k; }
#else
  material.specularColor *= 0.12; material.specularF90 = 0.12;
#endif`,
        );
      if (defs.RL_COVER || defs.RL_HAZE)
        sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', FRAG_FOG);
      if (cfg.more) cfg.more(sh, o, m); // what a game adds to every surface
      if (defs.RL_WET)
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal = normalize( mix( normal, geometryNormal, rlPud * 0.94 ) );',
        );
    };
    m.customProgramCacheKey = function () {
      return `real${head}${own ? beforeKey.call(this) : ''}`;
    };
    m.needsUpdate = true;
    return m;
  }

  const mats = new Map();
  /**
   * A surface by name. o: color (tint), tile (metres a picture covers), rough, metal, nrm (bump strength),
   * local (use the shape's own uv), macro (large blotches), foot (grime low on walls), wet, puddles (0..1),
   * vc (vertex colours), env, side, alphaTest, sway, transparent, opacity, glow.
   */
  function mat(name, o = {}) {
    const key = name + JSON.stringify(o);
    if (mats.has(key)) return mats.get(key);
    const P = PHOTOS[name];
    const R = P || RECIPES[name];
    if (!R) throw new Error(`no surface called ${name}`);
    const p = {
      roughness: P ? (o.rough ?? 1) * R.rough : (o.rough ?? R.rough),
      metalness: o.metal ?? (P ? 1 : R.metal || 0),
      vertexColors: !!o.vc,
      envMapIntensity: o.env ?? 1,
    };
    if (P) {
      p.map = photo(P.file, 'diff', AVG[name]);
      p.normalMap = photo(P.file, 'nor', '#8080ff');
      p.roughnessMap = p.metalnessMap = photo(P.file, 'arm', '#ffcc00');
    } else if (R.px) {
      const t = painted(name);
      p.map = t.map;
      p.normalMap = t.normalMap;
    }
    if (p.normalMap) p.normalScale = new THREE.Vector2(o.nrm ?? 1, o.nrm ?? 1);
    if (o.side) p.side = THREE.DoubleSide;
    if (o.transparent) Object.assign(p, { transparent: true, opacity: o.opacity ?? 0.5 });
    const m = new THREE.MeshStandardMaterial(p);
    m.name = name;
    if (o.color) m.color.copy(C(o.color));
    if (o.glow) {
      m.emissive.copy(C(o.color || '#ffffff'));
      m.emissiveIntensity = o.glow;
    }
    patch(m, {
      slab: o.slab,
      world: o.local || !p.map ? 0 : o.tile || R.tile,
      macro: o.macro ?? (p.map ? 0.14 : 0),
      foot: o.foot,
      wet: o.wet,
      puddles: o.puddles,
      arm: !!P,
      grey: P && P.grey,
      sway: o.sway,
      haze: o.haze,
      matte: o.matte,
    });
    // every sort of plain paint in a Batch goes into one mesh: how rough and how metallic it is travels with its corners
    if (name === 'plain' && o.vc && Object.keys(o).every((k) => 'vc rough metal side'.includes(k)))
      Object.assign(m.userData, { into: paints(!!o.side), rm: [p.roughness, p.metalness] });
    mats.set(key, m);
    return m;
  }

  const paints = (both) =>
    madeOnce(`paints${both}`, () => {
      const m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        metalness: 1,
        side: both ? THREE.DoubleSide : THREE.FrontSide,
      });
      m.name = 'plain';
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = uv;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor = vRM.x;',
          )
          .replace(
            '#include <metalnessmap_fragment>',
            '#include <metalnessmap_fragment>\nmetalnessFactor = vRM.y;',
          );
      };
      m.customProgramCacheKey = () => 'paints';
      return patch(m, {});
    });

  /** Water with small waves running two ways. o: color (deep), rough, waves (height), env. */
  function water(o = {}) {
    const m = new THREE.MeshStandardMaterial({
      normalMap: painted('ripple').normalMap,
      roughness: o.rough ?? 0.07,
      metalness: 0.05,
      envMapIntensity: o.env ?? 1.4,
    });
    m.color.copy(C(o.color || '#20343c'));
    const amp = { value: o.waves ?? 0.5 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rlAmp = amp;
      sh.uniforms.rlTime = U.time;
      sh.uniforms.rlShift = U.shift;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float rlAmp, rlTime;')
        .replace(
          '#include <normal_fragment_maps>',
          `{
  vec2 q = vRlW.xz - vec2( 0.0, rlShift.y );
  vec3 a = texture2D( normalMap, q * 0.105 + rlTime * vec2( 0.021, 0.013 ) ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( normalMap, q.yx * 0.041 - rlTime * vec2( 0.009, 0.016 ) ).xyz * 2.0 - 1.0;
  vec3 c = texture2D( normalMap, q * 0.37 + rlTime * vec2( -0.04, 0.03 ) ).xyz * 2.0 - 1.0;
  vec2 n = ( a.xy + b.xy * 1.3 + c.xy * 0.6 ) * rlAmp;
  normal = normalize( ( viewMatrix * vec4( normalize( vec3( n.x, 1.0, n.y ) ), 0.0 ) ).xyz );
}`,
        );
    };
    m.customProgramCacheKey = () => 'water';
    return patch(m);
  }

  /** Lamps, fires and signs: {x, z, r (reach in metres), color, power}. They light the ground, walls, cars and
      people near them, as many as you like for one look-up in a picture. */
  /** Keeps a game smooth on a slow machine: give it every frame's length in seconds; when frames stay long it
      lowers .ratio (the pixel ratio) a step and calls set(). It never goes back up, so it cannot swing. */
  function governor({ max = LOW ? 1.35 : 2, min = 0.7, slow = 1 / 40, set }) {
    const g = { ratio: Math.min(max, window.devicePixelRatio || 1), tick };
    let sum = 0;
    let n = 0;
    function tick(gap) {
      if (gap > 0.25 || document.hidden) return (sum = n = 0); // a pause, not slowness
      sum += gap;
      if (++n < 90) return 0;
      if (sum / n > slow && g.ratio > min) {
        g.ratio = Math.max(min, g.ratio * 0.84);
        set(g.ratio);
      }
      return (sum = n = 0);
    }
    return g;
  }
  /* ---------------- shaders, all at once ---------------- */
  // three.js asks after each shader as soon as it has ordered it, so the browser makes them one after the other and the
  // page stands still for seconds the first time a game is opened. order() orders all a scene needs in one go and asks
  // nothing; the browser works on them (side by side, where it can) while the game goes on building. linked() waits for
  // them with the page alive; the first render() does it too, at once. What was made stays, also when no material uses
  // it for a while: a second race must not make it all again.
  const jobs = new WeakMap();
  const kept = new WeakSet();
  function order(r, scene, camera) {
    if (r.debug.checkShaderErrors || !r.properties) return r.compile(scene, camera); // (someone wants to hear about mistakes)
    const gl = r.getContext();
    const had = new Set(r.info.programs);
    gl.getProgramParameter = function (p, what) {
      return what === gl.ACTIVE_UNIFORMS
        ? 0
        : Object.getPrototypeOf(gl).getProgramParameter.call(gl, p, what);
    };
    try {
      r.compile(scene, camera);
    } finally {
      delete gl.getProgramParameter;
    }
    let job = jobs.get(r);
    if (!job) {
      jobs.set(r, (job = { programs: [], mats: new Set(), render: r.render }));
      r.render = (...a) => (finish(r), r.render(...a));
    }
    for (const p of r.info.programs) if (!had.has(p)) job.programs.push(p);
    scene.traverse((o) => o.material && [].concat(o.material).forEach((m) => job.mats.add(m)));
  }
  function finish(r) {
    const job = jobs.get(r);
    if (job) {
      jobs.delete(r);
      r.render = job.render;
      const gl = r.getContext();
      for (const p of job.programs) {
        const u = p.getUniforms();
        const real = new u.constructor(gl, p.program);
        u.seq = real.seq;
        u.map = real.map;
      }
      const fresh = new Set(job.programs);
      for (const m of job.mats) {
        const q = r.properties.get(m);
        if (!fresh.has(q.currentProgram)) continue;
        const u = q.currentProgram.getUniforms();
        q.uniformsList = u.constructor.seqWithValue(u.seq, q.uniforms);
      }
    }
    for (const p of r.info.programs)
      if (!kept.has(p)) {
        kept.add(p);
        p.usedTimes++;
      }
  }
  /** Waits until what was ordered is there; step(0..1) hears how far it is. */
  async function linked(r, step) {
    const job = jobs.get(r);
    const gl = r.getContext();
    const ext = job && gl.getExtension('KHR_parallel_shader_compile');
    if (ext) {
      const all = job.programs.map((p) => p.program);
      const end = performance.now() + 40000;
      for (let left = all; left.length && performance.now() < end && !gl.isContextLost();) {
        left = left.filter((p) => !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR));
        if (step) step(1 - left.length / all.length);
        if (left.length) await breathe();
      }
    }
    finish(r);
  }
  /** Lets the page draw itself and hear the player before the work goes on (a tab in the background gets no frames). */
  const breathe = () =>
    new Promise((ok) => {
      requestAnimationFrame(() => setTimeout(ok));
      setTimeout(ok, 90);
    });
  /** How far the world has slid past the player along +z, in metres. */
  function scroll(way) {
    const w = 1 / U.lampBox.value.z;
    U.shift.value.set(way % w, way);
  }
  /** The lamp light at one spot, for things drawn in a scene of their own (what the player holds). */
  function lampAt(x, z, out) {
    const t = U.lampMap.value;
    const box = U.lampBox.value;
    out.setRGB(0, 0, 0);
    if (!t || !box.w) return out;
    const n = t.image.width;
    const i = Math.floor(((x - box.x) * box.z + 0.5) * n);
    const j = Math.floor(((z - box.y) * box.z + 0.5) * n);
    if (i < 0 || j < 0 || i >= n || j >= n) return out;
    const d = t.image.data;
    const q = (j * n + i) * 4;
    const f = (k) => (d[q + k] / 255) ** 2 * box.w;
    return out.setRGB(f(0), f(1), f(2));
  }
  /** wrap: the picture repeats along z, for a way made of equal pieces (size is then one piece's length). */
  function lamps(list, { x = 0, z = 0, size = 170, side = 256, wrap = false } = {}) {
    if (U.lampMap.value && U.lampMap.value.userData.own) U.lampMap.value.dispose();
    const f = new Float32Array(side * side * 3);
    const px = size / side;
    for (const l of list) {
      const c = C(l.color || '#ffd9a0');
      const cx = (l.x - x) / px + side / 2;
      const cy = (l.z - z) / px + side / 2;
      const R = l.r / px;
      const w = l.power ?? 1;
      const j0 = wrap ? Math.floor(cy - R) : Math.max(0, Math.floor(cy - R));
      for (let j = j0; j < (wrap ? cy + R : Math.min(side, cy + R)); j++)
        for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(side, cx + R); i++) {
          const d2 = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) / (R * R);
          if (d2 >= 1) continue;
          const k = (w * (1 - d2) ** 2) / (1 + d2 * 5);
          const n = ((((j % side) + side) % side) * side + i) * 3;
          f[n] += c.r * k;
          f[n + 1] += c.g * k;
          f[n + 2] += c.b * k;
        }
    }
    const top = 6;
    const data = new Uint8Array(side * side * 4);
    for (let i = 0; i < side * side; i++) {
      for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.sqrt(Math.min(1, f[i * 3 + k] / top)) * 255 + 0.5;
      data[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(data, side, side, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    if (wrap) t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    t.userData = { own: true };
    U.lampMap.value = t;
    U.lampBox.value.set(x, z, 1 / size, list.length ? top : 0);
  }

  /* Shadows ask only for the shape: all that stands still throws its shadow as one mesh, not one for each material. */
  const knits = [];
  let knitting = false;
  function knit(renderer, group) {
    const sides = [0, 1].map(() => ({ pos: [], idx: [], from: [] }));
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material))
        return;
      const m = o.material;
      if (m.alphaTest > 0 || m.transparent || o.customDepthMaterial || m.userData.sway) return;
      sides[m.side === THREE.DoubleSide ? 1 : 0].from.push(o);
    });
    const v = new THREE.Vector3();
    const back = group.matrixWorld.clone().invert();
    const rel = new THREE.Matrix4();
    sides.forEach((s, side) => {
      if (s.from.length < 2) return;
      let [nv, ni] = [0, 0];
      for (const o of s.from) {
        nv += o.geometry.attributes.position.count;
        ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
      }
      const pos = new Float32Array(nv * 3);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let [a, b] = [0, 0];
      for (const o of s.from) {
        const { position: p } = o.geometry.attributes;
        const I = o.geometry.index;
        rel.multiplyMatrices(back, o.matrixWorld);
        for (let i = 0; i < p.count; i++)
          v.fromBufferAttribute(p, i)
            .applyMatrix4(rel)
            .toArray(pos, (a + i) * 3);
        if (I) for (let i = 0; i < I.count; i++) idx[b++] = a + I.getX(i);
        else for (let i = 0; i < p.count; i++) idx[b++] = a + i;
        a += p.count;
        o.castShadow = false;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.MeshBasicMaterial({ side: side ? THREE.DoubleSide : THREE.FrontSide });
      m.visible = false; // (only while the shadows are drawn)
      knits.push(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.name = 'shadow';
      mesh.castShadow = true;
      group.add(mesh);
    });
    if (!knitting) {
      knitting = true;
      const S = renderer.shadowMap;
      const draw = S.render;
      S.render = function (...args) {
        for (const m of knits) m.visible = true;
        draw.apply(this, args);
        for (const m of knits) m.visible = false;
      };
    }
    return group;
  }

  /* ================================ building with it ================================ */
  const tints = new Map();
  /** A colour that is only read, never changed (asked for tens of thousands of times while building). */
  const tint = (c) => {
    if (typeof c !== 'string') return C(c);
    let t = tints.get(c);
    if (!t) tints.set(c, (t = C(c)));
    return t;
  };
  /** Collects shapes and joins them into one mesh per material. Colours go into the vertices. */
  class Batch {
    constructor() {
      this.sets = new Map();
      this.m = new THREE.Matrix4();
      this.n = new THREE.Matrix3();
      this.stack = [];
    }
    /** Everything after this is placed relative to here (until pop). */
    at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
      this.stack.push(this.m.clone());
      const e = new THREE.Euler(rx, ry, rz, 'YXZ');
      const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : s;
      this.m.multiply(
        new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(e), sc),
      );
      this.n.getNormalMatrix(this.m);
      return this;
    }
    pop() {
      this.m.copy(this.stack.pop());
      this.n.getNormalMatrix(this.m);
      return this;
    }
    set(material) {
      const u = material.userData;
      if (u && u.into) material = u.into;
      let s = this.sets.get(material);
      if (!s) this.sets.set(material, (s = { pos: [], nor: [], uv: [], col: [], idx: [] }));
      s.rm = u && u.rm;
      return s;
    }
    _v(s, x, y, z, nx, ny, nz, u, v, c) {
      const e = this.m.elements;
      const k = this.n.elements;
      s.pos.push(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      );
      const a = k[0] * nx + k[3] * ny + k[6] * nz;
      const b = k[1] * nx + k[4] * ny + k[7] * nz;
      const d = k[2] * nx + k[5] * ny + k[8] * nz;
      const l = 1 / (Math.hypot(a, b, d) || 1);
      s.nor.push(a * l, b * l, d * l);
      if (s.rm) s.uv.push(s.rm[0], s.rm[1]);
      else s.uv.push(u, v);
      s.col.push(c.r, c.g, c.b);
    }
    /** Four corners, counter-clockwise seen from the front. uv = [u0, v0, u1, v1]. */
    quad(material, a, b, c, d, color, uv = UNIT) {
      const s = this.set(material);
      const i = s.pos.length / 3;
      const ux = b[0] - a[0];
      const uy = b[1] - a[1];
      const uz = b[2] - a[2];
      const vx = d[0] - a[0];
      const vy = d[1] - a[1];
      const vz = d[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const col = color ? tint(color) : WHITE;
      this._v(s, a[0], a[1], a[2], nx, ny, nz, uv[0], uv[1], col);
      this._v(s, b[0], b[1], b[2], nx, ny, nz, uv[2], uv[1], col);
      this._v(s, c[0], c[1], c[2], nx, ny, nz, uv[2], uv[3], col);
      this._v(s, d[0], d[1], d[2], nx, ny, nz, uv[0], uv[3], col);
      s.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      return this;
    }
    /** A box by its centre and size. skip: letters of faces to leave out (x X y Y z Z; small = negative side). */
    box(material, x, y, z, w, h, d, color, skip = '') {
      const X = w / 2;
      const Y = h / 2;
      const Z = d / 2;
      const p = (a, b, c) => [x + a * X, y + b * Y, z + c * Z];
      const c = color ? tint(color) : null;
      if (!skip.includes('Z')) this.quad(material, p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), c);
      if (!skip.includes('z')) this.quad(material, p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), c);
      if (!skip.includes('X')) this.quad(material, p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), c);
      if (!skip.includes('x')) this.quad(material, p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), c);
      if (!skip.includes('Y')) this.quad(material, p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), c);
      if (!skip.includes('y')) this.quad(material, p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), c);
      return this;
    }
    /** Any geometry (its own colours are kept and multiplied by color). */
    geo(material, g, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
      this.at(x, y, z, ry, rx, rz, s);
      const t = this.set(material);
      const { position, normal, uv, color: gc } = g.attributes;
      const c = color ? tint(color) : WHITE;
      const k = new THREE.Color();
      const base = t.pos.length / 3;
      for (let i = 0; i < position.count; i++) {
        k.r = c.r * (gc ? gc.getX(i) : 1);
        k.g = c.g * (gc ? gc.getY(i) : 1);
        k.b = c.b * (gc ? gc.getZ(i) : 1);
        this._v(
          t,
          position.getX(i),
          position.getY(i),
          position.getZ(i),
          normal.getX(i),
          normal.getY(i),
          normal.getZ(i),
          uv ? uv.getX(i) : 0,
          uv ? uv.getY(i) : 0,
          k,
        );
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) t.idx.push(base + g.index.getX(i));
      else for (let i = 0; i < position.count; i++) t.idx.push(base + i);
      return this.pop();
    }
    /** An upright (or turned) round post. */
    cyl(material, x, y, z, r0, r1, h, color, seg = 10, rx = 0, rz = 0, ry = 0) {
      const k = `cyl${r0}|${r1}|${h}|${seg}`;
      return this.geo(
        material,
        shape(k, () => new THREE.CylinderGeometry(r1, r0, h, seg)),
        color,
        x,
        y,
        z,
        ry,
        rx,
        rz,
      );
    }
    ball(material, x, y, z, r, color, seg = 12) {
      return this.geo(
        material,
        shape(`ball${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 1))),
        color,
        x,
        y,
        z,
        0,
        0,
        0,
        typeof r === 'number' ? r : new THREE.Vector3(...r),
      );
    }
    /** A round bar from a to b. */
    bar(material, a, b, r, color, seg = 6) {
      const A = new THREE.Vector3(...a);
      const d = new THREE.Vector3(...b).sub(A);
      const len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      const mid = A.addScaledVector(d, len / 2);
      return this.geo(
        material,
        shape(`bar${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg)),
        color,
        mid.x,
        mid.y,
        mid.z,
        e.y,
        e.x,
        e.z,
        new THREE.Vector3(r, len, r),
      );
    }
    /** The finished meshes in a group. cast: which materials throw a shadow (default: all solid ones). */
    build({ cast = true, receive = true, keep } = {}) {
      const g = new THREE.Group();
      for (const [material, s] of this.sets) {
        if (!s.idx.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
        geo.setIndex(s.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(s.idx, 1) : s.idx);
        const m = new THREE.Mesh(geo, material);
        m.castShadow = cast && !material.transparent && !material.userData.noShadow;
        m.receiveShadow = receive;
        if (keep) keep(geo);
        g.add(m);
      }
      this.sets.clear();
      return g;
    }
  }
  const UNIT = [0, 0, 1, 1];
  const WHITE = C('#ffffff');
  const shapes = new Map();
  const shape = (key, make) => {
    if (!shapes.has(key)) shapes.set(key, make());
    return shapes.get(key);
  };
  /** The materials a Batch paints with: vertex colours on. */
  const vm = (name, o = {}) => mat(name, { vc: true, ...o });

  /* ================================ buildings ================================ */
  const cell = (g, i, cols, size, draw) => {
    g.save();
    g.translate((i % cols) * size, Math.floor(i / cols) * size);
    g.beginPath();
    g.rect(0, 0, size, size);
    g.clip();
    draw(g, size);
    g.restore();
  };
  const rect = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  /* Sixteen windows in one picture: 0-7 sash windows, 8-15 office windows. In each eight: 0-3 dark, 4-5 with a
     light on, 6 broken, 7 boarded up. The second picture is their light, the third how shiny each part is. */
  const N = 256;
  function windowSheet() {
    const rnd = rng(77);
    const g = [0, 1, 2].map(() => {
      const c = document.createElement('canvas');
      c.width = c.height = N * 4;
      const x = c.getContext('2d');
      rect(x, '#000', 0, 0, N * 4, N * 4);
      return x;
    });
    const all = (i, fn) => g.forEach((x, k) => cell(x, i, 4, N, (q) => fn(q, k)));
    for (let i = 0; i < 16; i++) {
      const office = i > 7;
      const kind = i % 8;
      const lit = kind === 4 || kind === 5;
      const warm = kind === 4 ? ['#ffd9a0', '#c98a4a'] : ['#ffe9c9', '#b79468'];
      const seed = rnd();
      all(i, (q, k) => {
        if (k === 0) {
          const v = q.createLinearGradient(0, 0, 0, N);
          v.addColorStop(0, office ? '#3c4a54' : '#39424a');
          v.addColorStop(0.55, '#1d2328');
          v.addColorStop(1, '#12161a');
          q.fillStyle = v;
          q.fillRect(0, 0, N, N);
        } else rect(q, k === 2 ? '#0010b8' : '#000', 0, 0, N, N); // (green = roughness, blue = metal)
        if (lit) {
          const v = q.createLinearGradient(0, 0, 0, N);
          v.addColorStop(0, warm[0]);
          v.addColorStop(1, warm[1]);
          if (k === 0) rect(q, '#4a3a28', 0, 0, N, N);
          if (k === 1) {
            q.fillStyle = v;
            q.fillRect(0, 0, N, N);
            rect(q, 'rgba(70,40,20,.55)', 0, N * 0.62, N, N * 0.38); // furniture against the light
            rect(q, 'rgba(60,34,18,.7)', N * (0.15 + seed * 0.4), N * 0.4, N * 0.16, N * 0.6);
            rect(q, 'rgba(255,240,210,.8)', N * (0.6 + seed * 0.2), N * 0.12, N * 0.1, N * 0.05);
          }
          if (k === 2) rect(q, '#0040a0', 0, 0, N, N);
        }
        // curtains or blinds
        if (kind === 1 || kind === 4) {
          for (const side of [0, 1]) {
            const w = N * (0.2 + seed * 0.12);
            for (let x = 0; x < w; x += 7) {
              const f = 0.6 + 0.4 * Math.sin(x * 0.55);
              const c =
                k === 0 ? [168 * f, 156 * f, 138 * f] : k === 1 ? [150 * f, 98 * f, 48 * f] : [0, 230, 0];
              if (k === 1 && !lit) continue;
              rect(q, `rgb(${c.map(Math.round)})`, side ? N - x - 7 : x, 0, 7, N);
            }
          }
        }
        if (kind === 2 || kind === 5) {
          const low = N * (0.35 + seed * 0.45);
          for (let y = 0; y < low; y += 9) {
            if (k === 0) {
              rect(q, '#a39c8c', 0, y, N, 7);
              rect(q, '#4e4a42', 0, y + 7, N, 2);
            } else if (k === 1 && lit) rect(q, '#7a5a34', 0, y, N, 7);
            else if (k === 2) rect(q, '#00c800', 0, y, N, 9);
          }
        }
        if (kind === 6) {
          // broken: a black hole with splinters of glass left in the frame
          q.beginPath();
          const cx = N * 0.52;
          const cy = N * 0.45;
          for (let a = 0; a < 15; a++) {
            const r = N * (a % 2 ? 0.2 : 0.4) * (0.8 + hash(a, i) * 0.5);
            q.lineTo(cx + Math.cos((a / 15) * PI * 2) * r, cy + Math.sin((a / 15) * PI * 2) * r);
          }
          q.closePath();
          q.fillStyle = k === 0 ? '#050607' : k === 2 ? '#00ff00' : '#000';
          q.fill();
          if (k === 0) {
            q.strokeStyle = 'rgba(210,225,232,.5)';
            q.lineWidth = 2;
            q.stroke();
          }
        }
        if (kind === 7) {
          for (let b = 0; b < 5; b++) {
            q.save();
            q.translate(N / 2, N * (0.1 + b * 0.2));
            q.rotate((hash(b, i) - 0.5) * 0.12);
            const v = 0.72 + hash(b, i + 9) * 0.4;
            rect(
              q,
              k === 0 ? `rgb(${[124, 98, 70].map((c) => Math.round(c * v))})` : k === 2 ? '#00e800' : '#000',
              -N,
              -N * 0.085,
              N * 2,
              N * 0.17,
            );
            if (k === 0) {
              for (let l = 0; l < 7; l++)
                rect(q, 'rgba(40,26,14,.28)', -N, -N * 0.08 + l * N * 0.024, N * 2, 1.5);
              for (const s of [-1, 1]) rect(q, '#2a2420', s * N * 0.42, -3, 6, 6);
            }
            q.restore();
          }
        }
        if (k === 0 && kind < 4) {
          // the sky's reflection, falling across the pane
          const v = q.createLinearGradient(0, 0, N, N);
          v.addColorStop(0.2, 'rgba(170,196,214,0)');
          v.addColorStop(0.3 + seed * 0.2, 'rgba(170,196,214,.2)');
          v.addColorStop(0.5 + seed * 0.2, 'rgba(170,196,214,0)');
          q.fillStyle = v;
          q.fillRect(0, 0, N, N);
        }
        // frame and bars
        const f =
          k === 0 ? (office ? '#23272b' : '#cfc9bb') : k === 1 ? '#000' : office ? '#0060a0' : '#009a00';
        const b = N * (office ? 0.035 : 0.06);
        rect(q, f, 0, 0, N, b);
        rect(q, f, 0, N - b * 1.3, N, b * 1.3);
        rect(q, f, 0, 0, b, N);
        rect(q, f, N - b, 0, b, N);
        if (office) rect(q, f, N / 2 - b / 2, 0, b, N);
        else {
          rect(q, f, 0, N * 0.47, N, b);
          rect(q, f, N / 2 - b * 0.3, 0, b * 0.6, N);
          if (k === 0) rect(q, 'rgba(0,0,0,.35)', b, N * 0.47 + b, N - b * 2, 4);
        }
        if (k === 0) {
          rect(q, 'rgba(0,0,0,.4)', b, b, N - b * 2, 5);
          rect(q, 'rgba(0,0,0,.3)', b, b, 4, N - b * 2);
        }
      });
    }
    return g.map((x) => x.canvas);
  }
  const SHOPS = [
    ['CORNER MARKET', '#8c1f1a', '#f3ead2'],
    ['HARLOW PHARMACY', '#1d5a3c', '#eef3ea'],
    ['LAUNDRY 24H', '#1f3f66', '#e8eef4'],
    ['MILLER & SONS', '#26241f', '#d8b36a'],
    ['CAFE ROSA', '#5b2433', '#f1e2cf'],
    ['DINER', '#a3281f', '#fff2d8'],
    ['HARDWARE', '#3a3f2a', '#e6dfc4'],
    ['BOOKS', '#2c2f45', '#e9e2cf'],
  ];
  /* Four shop fronts (glass with a door, dark glass, shutter down, garage door) and eight signs above them. */
  function shopSheet() {
    const W = 1024;
    const g = [0, 1, 2].map(() => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = W;
      const x = c.getContext('2d');
      rect(x, '#000', 0, 0, W, W);
      return x;
    });
    const M = 512;
    for (let i = 0; i < 2; i++)
      g.forEach((x, k) => {
        x.save();
        x.translate(i * M, 0);
        const lit = i === 0;
        const v = x.createLinearGradient(0, 0, 0, M);
        if (k === 0) {
          v.addColorStop(0, lit ? '#5a4c38' : '#2b3339');
          v.addColorStop(1, lit ? '#2e2519' : '#101418');
        } else if (k === 1) {
          v.addColorStop(0, lit ? '#ffe2b0' : '#000');
          v.addColorStop(1, lit ? '#6e4c26' : '#000');
        } else {
          v.addColorStop(0, '#0014b0');
          v.addColorStop(1, '#0014b0');
        }
        x.fillStyle = v;
        x.fillRect(0, 0, M, M);
        // shelves and goods behind the glass
        const r = rng(5 + i);
        for (let s = 0; s < 4; s++) {
          const y = M * (0.34 + s * 0.15);
          for (let a = 12; a < M * 0.66;) {
            const w = 8 + r() * 22;
            const h = 18 + r() * 40;
            const c = [r(), r(), r()].map((q) => Math.round(60 + q * 120));
            if (k === 0) rect(x, `rgba(${c},${lit ? 0.85 : 0.3})`, a, y - h, w, h);
            if (k === 1 && lit) rect(x, `rgba(${c.map((q) => q >> 1)},.8)`, a, y - h, w, h);
            a += w + 2 + r() * 8;
          }
          if (k < 2) rect(x, 'rgba(20,14,8,.8)', 0, y, M * 0.68, 6);
        }
        if (k === 0) {
          const q = x.createLinearGradient(0, 0, M, M);
          q.addColorStop(0.25, 'rgba(180,205,220,0)');
          q.addColorStop(0.42, 'rgba(180,205,220,.16)');
          q.addColorStop(0.56, 'rgba(180,205,220,0)');
          x.fillStyle = q;
          x.fillRect(0, 0, M, M);
        }
        const f = ['#1b1d1f', '#000', '#0050a0'][k];
        const wall = ['#3b3b39', '#000', '#00d000'][k];
        rect(x, wall, 0, M * 0.86, M * 0.7, M * 0.14); // riser under the glass
        for (const a of [0, 0.345, 0.69, 0.965]) rect(x, f, M * a, 0, M * 0.02 + 6, M);
        rect(x, f, 0, 0, M, 12);
        rect(x, f, 0, M * 0.24, M, 9);
        rect(x, f, 0, M * 0.85, M * 0.7, 9);
        rect(x, f, M * 0.7, M * 0.93, M * 0.3, M * 0.07);
        rect(x, ['#b8b4a8', '#000', '#0060f0'][k], M * 0.735, M * 0.5, 7, M * 0.2);
        if (k === 0) rect(x, '#e7e2d2', M * 0.8, M * 0.4, M * 0.1, M * 0.06);
        x.restore();
      });
    // a plain steel door and a panelled wooden one share the third square; the fourth is a wall of posters
    g.forEach((x, k) => {
      x.save();
      x.translate(0, M);
      for (const [a, c] of [
        [0, '#4a3222'],
        [1, '#4c5457'],
      ]) {
        rect(x, [c, '#000', '#009000'][k], a * 256, 0, 256, M);
        if (k === 0) {
          for (const [px, py, pw, ph] of a
            ? [[30, 40, 196, 160]]
            : [
                [34, 40, 82, 170],
                [140, 40, 82, 170],
                [34, 250, 82, 220],
                [140, 250, 82, 220],
              ]) {
            rect(x, 'rgba(0,0,0,.45)', a * 256 + px, py, pw, ph);
            rect(x, 'rgba(255,255,255,.08)', a * 256 + px + 6, py + 6, pw - 8, ph - 8);
          }
          rect(x, 'rgba(0,0,0,.6)', a * 256, 0, 8, M);
          rect(x, 'rgba(0,0,0,.6)', a * 256 + 248, 0, 8, M);
          rect(x, '#b89a58', a * 256 + 222, M * 0.52, 12, 26);
        }
      }
      x.restore();
    });
    // signs
    SHOPS.forEach(([t, bg, ink], i) =>
      g.forEach((x, k) => {
        x.save();
        x.translate(M, M + i * 64);
        rect(x, [bg, '#000', '#007000'][k], 0, 0, M, 64);
        if (k === 0) {
          rect(x, 'rgba(255,255,255,.13)', 0, 0, M, 4);
          rect(x, 'rgba(0,0,0,.4)', 0, 58, M, 6);
        }
        if (k < 2) {
          x.fillStyle = ink;
          x.globalAlpha = k ? 0.6 : 1;
          x.font = `700 ${t.length > 12 ? 38 : 44}px Georgia, serif`;
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(t, M / 2, 33, M - 40);
        }
        x.restore();
      }),
    );
    return g.map((x) => x.canvas);
  }
  const sheets = {};
  /** The window or shop picture as a material; light: how bright the lit ones are. */
  function sheet(kind, light = 1) {
    const key = `${kind}${light}`;
    if (sheets[key]) return sheets[key];
    if (!sheets[kind]) {
      sheets[kind] = (kind === 'window' ? windowSheet() : shopSheet()).map((c, i) => {
        const t = new THREE.CanvasTexture(c);
        t.anisotropy = cfg.aniso;
        if (i < 2) t.encoding = THREE.sRGBEncoding;
        return t;
      });
    }
    const [map, emissiveMap, arm] = sheets[kind];
    const m = new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      roughnessMap: arm,
      metalnessMap: arm,
      roughness: 1,
      metalness: 0.75,
      vertexColors: true,
      envMapIntensity: 1.3,
    });
    m.emissive.setRGB(light, light, light);
    patch(m);
    m.userData.noShadow = true;
    return (sheets[key] = m);
  }
  const uvCell = (i, cols, pad = 0.004) => {
    const x = (i % cols) / cols;
    const y = 1 - (Math.floor(i / cols) + 1) / cols;
    return [x + pad, y + pad, x + 1 / cols - pad, y + 1 / cols - pad];
  };

  const STYLES = {
    brick: {
      wall: 'brick',
      trim: '#c3c2c4',
      bay: 2.7,
      fh: 3.3,
      ww: 1.2,
      wh: 1.8,
      deep: 0.17,
      win: 0,
      sill: 1,
      cornice: 1,
    },
    plaster: {
      wall: 'plaster',
      trim: '#d8d2c4',
      bay: 2.9,
      fh: 3.1,
      ww: 1.25,
      wh: 1.7,
      deep: 0.16,
      win: 0,
      sill: 1,
      cornice: 0.7,
    },
    office: {
      wall: 'concrete',
      trim: '#a3a4a8',
      bay: 3,
      fh: 3.4,
      ww: 2.55,
      wh: 2,
      deep: 0.32,
      win: 8,
      sill: 0.6,
      cornice: 0.4,
    },
    glass: {
      wall: 'plain',
      trim: '#2c3136',
      bay: 1.7,
      fh: 3.5,
      ww: 1.58,
      wh: 2.55,
      deep: 0.05,
      win: 8,
      sill: 0,
      cornice: 0.4,
      fins: true,
    },
    stone: {
      wall: 'stone',
      trim: '#a9a294',
      bay: 3,
      fh: 3.6,
      ww: 1.3,
      wh: 2.1,
      deep: 0.24,
      win: 0,
      sill: 1.2,
      cornice: 1.2,
    },
  };
  /**
   * One wall, standing along x from -L/2 to L/2 and facing +z, H high.
   * o: style, color, lit (share of windows with a light on), wreck (share broken or boarded), shop (height of a
   * shop floor, or 0), rnd, light (brightness of lit windows), door.
   */
  function wall(b, L, H, o) {
    const st = STYLES[o.style || 'brick'];
    const rnd = o.rnd || Math.random;
    const W = vm(st.wall, { foot: 0.7, macro: 0.2, rough: st.wall === 'plain' ? 0.35 : undefined });
    const T = vm('concrete', { macro: 0.1, tile: 2 });
    const win = sheet('window', o.light ?? 1.2);
    const col = o.color || '#ffffff';
    const G = o.shop || 0;
    const top = st.cornice ? 0.55 : 0.3;
    const n = Math.max(1, Math.round((H - G - top) / st.fh));
    const fh = (H - G - top) / n;
    const m = Math.max(1, Math.round((L - 0.5) / st.bay));
    const bw = (L - 0.5) / m;
    const ww = Math.min(st.ww, bw - 0.1);
    const wh = Math.min(st.wh, fh - 0.5);
    const sh = Math.min(fh - wh - 0.25, 0.95);
    const x0 = -L / 2;
    const flat = (xa, ya, xb, yb) => b.quad(W, [xa, ya, 0], [xb, ya, 0], [xb, yb, 0], [xa, yb, 0], col);
    if (G) shopRow(b, L, G, o, W, T, col);
    if (H - G - top < 2.2) {
      // a single storey: only the shop row with a band of wall above it
      flat(x0, G, -x0, H);
      b.box(T, 0, H - 0.08, 0.05, L + 0.1, 0.16, 0.14, st.trim, 'z');
      return;
    }
    for (let f = 0; f < n; f++) {
      const y = G + f * fh;
      flat(x0, y, -x0, y + sh);
      flat(x0, y + sh + wh, -x0, y + fh);
      let left = x0;
      for (let i = 0; i < m; i++) {
        const c = x0 + 0.25 + (i + 0.5) * bw;
        const a = c - ww / 2;
        const e = c + ww / 2;
        const lo = y + sh;
        const hi = lo + wh;
        const d = -st.deep;
        flat(left, lo, a, hi);
        left = e;
        // the sides of the opening
        b.quad(W, [a, lo, 0], [a, lo, d], [a, hi, d], [a, hi, 0], '#a8a8a8');
        b.quad(W, [e, lo, d], [e, lo, 0], [e, hi, 0], [e, hi, d], '#c4c4c4');
        b.quad(W, [a, hi, d], [e, hi, d], [e, hi, 0], [a, hi, 0], '#6e6e6e');
        b.quad(T, [a, lo, 0], [e, lo, 0], [e, lo, d], [a, lo, d], st.trim);
        const r = rnd();
        const k =
          r < (o.wreck || 0)
            ? 6 + (rnd() < 0.5 ? 1 : 0)
            : r > 1 - (o.lit || 0)
              ? 4 + (rnd() < 0.5 ? 1 : 0)
              : Math.floor(rnd() * 4);
        b.quad(win, [a, lo, d], [e, lo, d], [e, hi, d], [a, hi, d], null, uvCell(st.win + k, 4));
        if (st.sill) {
          b.box(T, c, lo - 0.05, 0.05 * st.sill, ww + 0.2, 0.1, 0.16 * st.sill, st.trim, 'z');
          if (st.win === 0) b.box(T, c, hi + 0.1, 0.02, ww + 0.24, 0.2, 0.08, st.trim, 'z');
        }
      }
      flat(left, y + sh, -x0, y + sh + wh);
      if (st.fins) b.box(vm('steel', { rough: 0.4 }), 0, y + fh - 0.12, 0.03, L, 0.24, 0.1, '#5a6167', 'z');
      else if (f && st.win === 8) b.box(T, 0, y, 0.05, L, 0.22, 0.12, st.trim, 'z');
    }
    if (st.fins)
      for (let i = 0; i <= m; i++)
        b.box(
          vm('steel', { rough: 0.4 }),
          x0 + 0.25 + i * bw,
          G + (H - G) / 2,
          0.06,
          0.07,
          H - G,
          0.14,
          '#6b737a',
          'zyY',
        );
    flat(x0, H - top, -x0, H);
    if (st.cornice) {
      const k = st.cornice;
      b.box(T, 0, H - 0.16, 0.12 * k, L + 0.24 * k, 0.2, 0.26 * k, st.trim, 'z');
      b.box(T, 0, H - 0.34, 0.07 * k, L + 0.14 * k, 0.16, 0.16 * k, st.trim, 'z');
      if (k >= 1)
        for (let x = x0 + 0.3; x < -x0; x += 0.7) b.box(T, x, H - 0.44, 0.08, 0.16, 0.14, 0.18, st.trim, 'z');
    }
  }
  function shopRow(b, L, G, o, W, T, col) {
    const rnd = o.rnd || Math.random;
    const m = Math.max(1, Math.round(L / 4.4));
    const bw = L / m;
    const shop = sheet('shop', o.light ?? 1.2);
    const shut = vm('shutter', { macro: 0.15 });
    const head = Math.min(0.8, G * 0.22);
    const hi = G - head;
    for (let i = 0; i < m; i++) {
      const c = -L / 2 + (i + 0.5) * bw;
      const a = c - bw / 2 + 0.28;
      const e = c + bw / 2 - 0.28;
      const d = -0.22;
      const pier = (x, w) => b.box(W, x, hi / 2, -0.11, w, hi, 0.22, col, 'zyY');
      pier(c - bw / 2 + 0.14, 0.28);
      pier(c + bw / 2 - 0.14, 0.28);
      b.quad(T, [a, hi, d], [e, hi, d], [e, hi, 0], [a, hi, 0], '#555555');
      const r = rnd();
      const closed = r < (o.shut ?? 0.4);
      if (closed)
        b.quad(
          shut,
          [a, 0, d],
          [e, 0, d],
          [e, hi, d],
          [a, hi, d],
          ['#9aa4a2', '#8b7d6a', '#7d8c97', '#a59a8a'][Math.floor(rnd() * 4)],
        );
      else {
        const k = rnd() < (o.lit ?? 0.2) * 1.6 ? 0 : 1;
        b.quad(shop, [a, 0, d], [e, 0, d], [e, hi, d], [a, hi, d], null, [
          k * 0.5 + 0.002,
          0.502,
          k * 0.5 + 0.498,
          0.998,
        ]);
      }
      const s = Math.floor(rnd() * 8);
      const y = 0.5 - (s + 1) / 16;
      b.box(T, c, G - head / 2, 0.04, bw, head, 0.1, '#7d7a73', 'z');
      b.quad(shop, [a, hi + 0.1, 0.1], [e, hi + 0.1, 0.1], [e, G - 0.1, 0.1], [a, G - 0.1, 0.1], null, [
        0.502,
        y + 0.002,
        0.998,
        y + 0.0605,
      ]);
      if (!closed && rnd() < 0.55 && o.awning !== false)
        awning(
          b,
          c,
          hi + 0.06,
          0.1,
          e - a,
          ['#8c2f28', '#2f5a48', '#33465e', '#8a6a34'][Math.floor(rnd() * 4)],
        );
    }
    b.box(T, 0, G + 0.02, 0.06, L + 0.1, 0.16, 0.18, '#9a958a', 'z');
  }
  function awning(b, x, y, z, w, color) {
    const F = vm('fabric', { side: true, tile: 0.7 });
    const n = Math.max(4, Math.round(w / 0.42));
    for (let i = 0; i < n; i++) {
      const a = x - w / 2 + (i / n) * w;
      const e = x - w / 2 + ((i + 1) / n) * w;
      const c = i % 2 ? '#e6dfcf' : color;
      b.quad(F, [a, y - 0.55, z + 1], [e, y - 0.55, z + 1], [e, y, z], [a, y, z], c);
      b.quad(F, [a, y - 0.76, z + 1], [e, y - 0.76, z + 1], [e, y - 0.55, z + 1], [a, y - 0.55, z + 1], c);
    }
  }
  /**
   * A whole building with its foot at y 0, centred, w along x and d along z.
   * o: as wall, plus seed, flat (a roof people walk on), escape (the side with a fire escape: n s e or w),
   * blank (sides left bare). Its outside never reaches past w and d by more than its ledges.
   */
  function building(b, w, h, d, o = {}) {
    const rnd = rng((o.seed ?? 1) * 7919 + 13);
    const p = { ...o, rnd };
    // (a side nobody can see, against the edge of the world, is a bare wall: o.blank = 'nsew')
    const bare = o.blank || '';
    const side = (k, x, z, ry, l, q) => {
      b.at(x, 0, z, ry);
      if (bare.includes(k))
        b.quad(
          vm(STYLES[o.style || 'brick'].wall, { foot: 0.7, macro: 0.2 }),
          [-l / 2, 0, 0],
          [l / 2, 0, 0],
          [l / 2, h, 0],
          [-l / 2, h, 0],
          o.color || '#ffffff',
        );
      else {
        wall(b, l, h, q);
        if (o.escape === k) fireEscape(b, l * 0.24, h, STYLES[o.style || 'brick'].fh, o.shop || 0);
      }
      b.pop();
    };
    const across = { ...p, shop: o.sideShop === false ? 0 : o.shop };
    side('s', 0, d / 2, 0, w, p);
    side('n', 0, -d / 2, PI, w, p);
    side('e', w / 2, 0, PI / 2, d, across);
    side('w', -w / 2, 0, -PI / 2, d, across);
    const R = vm('concreteFloor', { macro: 0.25, tile: 3.4, wet: 0.35, puddles: o.wet || 0 });
    b.quad(R, [-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], '#b8b5ae');
    const T = vm('concrete', { macro: 0.1, tile: 2 });
    if (o.flat) return;
    const k = 0.7;
    b.box(T, 0, h + k / 2, d / 2 - 0.15, w, k, 0.3, '#a29d92', 'y');
    b.box(T, 0, h + k / 2, -d / 2 + 0.15, w, k, 0.3, '#a29d92', 'y');
    b.box(T, w / 2 - 0.15, h + k / 2, 0, 0.3, k, d, '#a29d92', 'y');
    b.box(T, -w / 2 + 0.15, h + k / 2, 0, 0.3, k, d, '#a29d92', 'y');
    roofKit(b, w, h, d, rnd, o);
  }
  function acUnit(b, x, y, z, ry = 0, s = 1) {
    const M = vm('metalPlate', { rough: 0.9, macro: 0.2 });
    const D = vm('plain', { rough: 0.7 });
    b.at(x, y, z, ry, 0, 0, s);
    b.box(M, 0, 0.55, 0, 1.5, 0.95, 1, '#c3c6c4', 'y');
    b.box(D, 0, 0.05, 0, 1.3, 0.1, 0.8, '#2a2c2e');
    for (let i = 0; i < 6; i++) b.box(D, -0.15, 0.25 + i * 0.11, 0.51, 0.95, 0.05, 0.03, '#5b6062', 'z');
    b.cyl(D, 0, 1.05, 0, 0.38, 0.38, 0.08, '#1d1f21', 14);
    b.pop();
  }
  function waterTank(b, x, y, z, s = 1) {
    const P = vm('planks', { macro: 0.25, local: false });
    const M = vm('steel', { rough: 0.6 });
    b.at(x, y, z, 0.3, 0, 0, s);
    for (const a of [-1, 1])
      for (const c of [-1, 1]) {
        b.box(M, a * 0.85, 0.9, c * 0.85, 0.12, 1.8, 0.12, '#4a4d50', 'yY');
        b.bar(M, [a * 0.85, 0.1, c * 0.85], [-a * 0.85, 1.7, c * 0.85], 0.03, '#3d4043', 4);
      }
    b.box(M, 0, 1.84, 0, 2.2, 0.1, 2.2, '#4a4d50');
    b.cyl(P, 0, 3.1, 0, 1.25, 1.2, 2.4, '#8a6b4c', 20);
    for (const q of [2.2, 3, 3.8]) b.cyl(M, 0, q, 0, 1.28, 1.27, 0.06, '#33363a', 20);
    b.cyl(vm('roof', { local: false }), 0, 4.65, 0, 1.36, 0.02, 0.8, '#4b4640', 20);
    b.pop();
  }
  function roofKit(b, w, h, d, rnd, o) {
    const M = vm('steel', { rough: 0.6 });
    const y = h;
    acUnit(b, -w * 0.22, y, -d * 0.18, rnd() * 0.3);
    if (w > 9) acUnit(b, -w * 0.22 + 2.2, y, -d * 0.2, rnd() * 0.3, 0.9);
    if (o.tank ?? rnd() < 0.5) waterTank(b, w * 0.24, y, -d * 0.16);
    else {
      // the top of the stairs, with its door
      const W = vm(
        STYLES[o.style || 'brick'].wall === 'plain' ? 'concrete' : STYLES[o.style || 'brick'].wall,
        { macro: 0.2 },
      );
      b.box(W, w * 0.22, y + 1.35, -d * 0.12, 3, 2.7, 2.6, o.color, 'y');
      b.box(M, w * 0.22, y + 2.76, -d * 0.12, 3.3, 0.14, 2.9, '#55585b');
      b.quad(
        sheet('shop', o.light ?? 1.2),
        [w * 0.22 - 0.5, y, -d * 0.12 + 1.32],
        [w * 0.22 + 0.5, y, -d * 0.12 + 1.32],
        [w * 0.22 + 0.5, y + 2.1, -d * 0.12 + 1.32],
        [w * 0.22 - 0.5, y + 2.1, -d * 0.12 + 1.32],
        null,
        [0.252, 0.002, 0.498, 0.498],
      );
    }
    b.bar(M, [w * 0.05, y, d * 0.22], [w * 0.05, y + 4.2, d * 0.22], 0.035, '#6f757a', 5);
    for (let i = 0; i < 4; i++)
      b.bar(
        M,
        [w * 0.05 - 0.6 + i * 0.1, y + 3 + i * 0.3, d * 0.22],
        [w * 0.05 + 0.6 - i * 0.1, y + 3 + i * 0.3, d * 0.22],
        0.015,
        '#8b9196',
        4,
      );
    for (let i = 0; i < 3; i++) {
      const x = (rnd() - 0.5) * w * 0.6;
      const z = d * (0.1 + rnd() * 0.25);
      b.cyl(M, x, y + 0.4, z, 0.12, 0.12, 0.8, '#85898c', 8);
      b.cyl(M, x, y + 0.85, z, 0.2, 0.05, 0.16, '#6d7174', 8);
    }
  }
  function fireEscape(b, x, H, fh, G) {
    const M = vm('steel', { rough: 0.62, metal: 0.6 });
    const c = '#2b2a2a';
    const w = 3;
    const deep = 1.1;
    const n = Math.floor((H - G - 1.2) / fh);
    const base = G || fh;
    for (let i = 0; i < n; i++) {
      const y = base + i * fh + 0.3;
      if (y > H - 1.4) break;
      b.box(M, x, y, deep / 2, w, 0.06, deep, c);
      for (const [a, z0, z1] of [
        [-w / 2, 0, deep],
        [w / 2, 0, deep],
      ]) {
        b.box(M, x + a, y + 1, (z0 + z1) / 2, 0.04, 0.05, deep, c);
        b.box(M, x + a, y + 0.55, (z0 + z1) / 2, 0.03, 0.03, deep, c);
        b.bar(M, [x + a, y, 0.02], [x + a, y - 0.7, 0.02], 0.02, c, 4);
        b.bar(M, [x + a, y - 0.7, 0.02], [x + a, y, deep * 0.9], 0.02, c, 4);
      }
      b.box(M, x, y + 1, deep, w, 0.05, 0.04, c);
      b.box(M, x, y + 0.55, deep, w, 0.03, 0.03, c);
      for (let k = 0; k <= 10; k++)
        b.box(M, x - w / 2 + (k / 10) * w, y + 0.5, deep, 0.025, 1, 0.025, c, 'yY');
      if (i < n - 1 && y + fh < H - 1.4) {
        // the stair up to the next landing
        const s = i % 2 ? -1 : 1;
        const A = [x - s * w * 0.34, y, deep * 0.72];
        const B = [x + s * w * 0.34, y + fh, deep * 0.72];
        for (const z of [-0.24, 0.24]) b.bar(M, [A[0], A[1], A[2] + z], [B[0], B[1], B[2] + z], 0.03, c, 4);
        for (let k = 1; k < 9; k++)
          b.box(M, lerp(A[0], B[0], k / 9), lerp(A[1], B[1], k / 9), A[2], 0.2, 0.03, 0.46, c);
      }
    }
    // the ladder down to the street stops out of reach
    for (const s of [-0.22, 0.22])
      b.bar(
        M,
        [x + w * 0.3 + s, base + 0.3, deep],
        [x + w * 0.3 + s, Math.max(2.6, base - 1.4), deep],
        0.025,
        c,
        4,
      );
  }
  /** Buildings far away: one box each with its front painted on, in one of three ways (single windows, long bands of
   glass, glass between piers): whole city blocks for a few triangles. */
  let farTex = null;
  function farCity(list, { light = 0.8, color = '#ffffff', haze = 0 } = {}) {
    if (!farTex) {
      const draw = (kind, k) => (g, W) => {
        const r = rng(31 + kind * 7);
        rect(g, k ? '#000' : ['#9a958e', '#a3a29e', '#7d8790'][kind], 0, 0, W, W);
        const q = W / 16;
        const glass = (v) => `rgb(${[52, 62, 72].map((c) => Math.round(c * (0.75 + v * 0.6)))})`;
        for (let y = 0; y < 16; y++) {
          const row = r();
          const y0 = y * q;
          if (!k && kind === 1) rect(g, glass(row), 0, y0 + q * 0.3, W, q * 0.5);
          if (!k && kind === 2) rect(g, glass(row * 0.6 + 0.3), 0, y0 + q * 0.12, W, q * 0.8);
          for (let x = 0; x < 16; x++) {
            const v = r();
            const on = r() < 0.16;
            const w = [
              [0.24, 0.24, 0.5, 0.56],
              [0.04, 0.3, 0.92, 0.5],
              [0.1, 0.12, 0.8, 0.8],
            ][kind];
            const at = [x * q + w[0] * q, y0 + w[1] * q, w[2] * q, w[3] * q];
            if (k) {
              if (on) rect(g, `rgba(255,${200 + v * 40},${130 + v * 60},${0.4 + v * 0.6})`, ...at);
            } else if (kind === 0) rect(g, on ? '#7a6a52' : glass(v), ...at);
            else if (v > 0.6) rect(g, glass(v * 1.3), ...at);
          }
          // a band between the floors now and then
          if (!k && kind === 0 && y % 5 === 0) rect(g, '#b3aca2', 0, y0, W, q * 0.14);
        }
        // piers
        if (!k)
          for (let x = 0; x < 16; x += kind === 0 ? 4 : 1)
            rect(
              g,
              kind === 2 ? '#a7adb0' : kind ? 'rgba(150,150,146,.5)' : '#a8a298',
              x * q,
              0,
              q * (kind ? 0.09 : 0.2),
              W,
            );
      };
      const two = (kind) => [0, 1].map((k) => canvas(512, 512, draw(kind, k), { repeat: true }));
      farTex = [two(0), two(1), two(2)];
    }
    const ms = farTex.map(([map, emissiveMap], i) => {
      const m = new THREE.MeshStandardMaterial({
        map,
        emissiveMap,
        roughness: i === 2 ? 0.35 : 0.85,
        vertexColors: true,
      });
      m.color.copy(C(color));
      m.emissive.setRGB(light, light * 0.9, light * 0.75);
      patch(m, { world: 0, haze });
      return m;
    });
    const b = new Batch();
    const roof = vm('plain', haze ? { rough: 0.95, haze } : { rough: 0.95 });
    for (const [x, z, w, h, d, ry = 0, tint = '#8a8a8a', style] of list) {
      b.at(x, 0, z, ry);
      const u = (n) => Math.max(1, Math.round(n / 3)) / 16;
      const V = u(h);
      const o = hash(Math.round(x * 7), Math.round(z * 5));
      const m = ms[style ?? (h < 34 ? 0 : o < 0.45 ? 0 : o < 0.72 ? 1 : 2)];
      const f = (a, c, L) =>
        b.quad(m, a, c, [c[0], h, c[2]], [a[0], h, a[2]], tint, [o, o * 3, o + u(L), o * 3 + V]);
      f([-w / 2, 0, d / 2], [w / 2, 0, d / 2], w);
      f([w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], w);
      f([w / 2, 0, d / 2], [w / 2, 0, -d / 2], d);
      f([-w / 2, 0, -d / 2], [-w / 2, 0, d / 2], d);
      b.quad(roof, [-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], '#2e2f31');
      if (o > 0.5 && w > 4) b.box(roof, 0, h + 2, 0, w * 0.4, 4, d * 0.4, '#47484a', 'y');
      b.pop();
    }
    return b.build({ cast: false, receive: false });
  }

  /* ================================ trees, rocks, grass ================================ */
  /** A drawing with see-through parts, kept free of dark edges: the empty parts take the drawing's own colour. */
  function cutout(w, h, draw, tint) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    draw(g, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const o = ((h - 1 - y) * w + x) * 4;
        const a = d[i + 3];
        for (let k = 0; k < 3; k++) out[o + k] = a > 8 ? d[i + k] : tint[k];
        out[o + 3] = a;
      }
    const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = cfg.aniso;
    t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  }
  const LEAVES = {
    needle: () =>
      cutout(
        256,
        256,
        (g) => {
          const r = rng(3);
          g.lineCap = 'round';
          const twig = (x, y, a, len, w) => {
            const X = x + Math.cos(a) * len;
            const Y = y + Math.sin(a) * len;
            for (let i = 0; i < len / 1.5; i++) {
              const t = (i * 1.5) / len;
              const px = lerp(x, X, t);
              const py = lerp(y, Y, t);
              for (const s of [-1, 1]) {
                const q = a + s * (0.75 + r() * 0.35);
                const l = 13 * (1 - t * 0.45) * (0.75 + r() * 0.5);
                const v = 0.55 + r() * 0.6;
                g.strokeStyle = `rgb(${Math.round(62 * v)},${Math.round(92 * v)},${Math.round(50 * v)})`;
                g.lineWidth = 2.3;
                g.beginPath();
                g.moveTo(px, py);
                g.lineTo(px + Math.cos(q) * l, py + Math.sin(q) * l);
                g.stroke();
              }
            }
            g.strokeStyle = '#4a3a28';
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(X, Y);
            g.stroke();
          };
          for (let i = 0; i < 9; i++) {
            const x = 12 + i * 25;
            const l = (1 - i / 10) * 108 + 14;
            twig(x, 128, -0.72 - r() * 0.2, l, 2);
            twig(x + 8, 128, 0.72 + r() * 0.2, l, 2);
          }
          twig(2, 128, 0, 244, 4);
        },
        [46, 70, 38],
      ),
    broad: () =>
      cutout(
        256,
        256,
        (g) => {
          // a spray: twigs fanning out from the left edge, leaves along both sides of each
          const r = rng(9);
          const leaf = (x, y, a, l, v) => {
            g.save();
            g.translate(x, y);
            g.rotate(a);
            g.scale(1, 0.5 + r() * 0.35);
            g.fillStyle = `rgb(${Math.round((78 + r() * 34) * v)},${Math.round((100 + r() * 22) * v)},${Math.round((38 + r() * 14) * v)})`;
            g.beginPath();
            g.moveTo(0, 0);
            g.quadraticCurveTo(l * 0.45, -l * 0.5, l, 0);
            g.quadraticCurveTo(l * 0.45, l * 0.5, 0, 0);
            g.fill();
            g.strokeStyle = `rgba(${Math.round(150 * v)},${Math.round(160 * v)},${Math.round(98 * v)},.6)`;
            g.lineWidth = 0.9;
            g.beginPath();
            g.moveTo(0, 0);
            g.lineTo(l * 0.92, 0);
            g.stroke();
            g.restore();
          };
          for (let pass = 0; pass < 2; pass++)
            for (let t = 0; t < 9; t++) {
              const a0 = (t / 8 - 0.5) * 1.9 + (r() - 0.5) * 0.2;
              const L = 150 + r() * 84 - Math.abs(a0) * 38;
              const bend = (r() - 0.5) * 0.7;
              let x = 8;
              let y = 128;
              g.strokeStyle = '#4b3d2c';
              g.lineWidth = 2;
              for (let i = 0; i < 17; i++) {
                const a = a0 + bend * (i / 17);
                const x1 = x + (Math.cos(a) * L) / 17;
                const y1 = y + (Math.sin(a) * L) / 17;
                g.beginPath();
                g.moveTo(x, y);
                g.lineTo(x1, y1);
                g.stroke();
                x = x1;
                y = y1;
                if (i < 2) continue;
                const v = (pass ? 0.72 : 0.42) + r() * 0.42;
                for (const s of [-1, 1])
                  if (r() < 0.86) leaf(x, y, a + s * (0.5 + r() * 0.7), 15 + r() * 11, v);
                if (i === 16) leaf(x, y, a, 20, v);
              }
            }
        },
        [70, 96, 42],
      ),
    blades: () =>
      cutout(
        256,
        128,
        (g, w, h) => {
          const r = rng(21);
          for (let i = 0; i < 74; i++) {
            const x = 14 + r() * (w - 28);
            const l = h * (0.45 + r() * 0.52);
            const b = (r() - 0.5) * 46;
            const v = 0.6 + r() * 0.55;
            const dry = r() < 0.25;
            const q = g.createLinearGradient(0, h, 0, h - l);
            const c = dry ? [148, 136, 82] : [92, 122, 50];
            q.addColorStop(0, `rgb(${c.map((k) => Math.round(k * v * 0.5))})`);
            q.addColorStop(1, `rgb(${c.map((k) => Math.round(k * v * 1.15))})`);
            g.fillStyle = q;
            g.beginPath();
            g.moveTo(x - 2.6, h);
            g.quadraticCurveTo(x + b * 0.2, h - l * 0.6, x + b, h - l);
            g.quadraticCurveTo(x + b * 0.2 + 3, h - l * 0.55, x + 2.6, h);
            g.fill();
          }
        },
        [80, 104, 46],
      ),
    fern: () =>
      cutout(
        256,
        128,
        (g, w, h) => {
          const r = rng(8);
          for (let f = 0; f < 7; f++) {
            const a = -PI / 2 + ((f - 3) / 3) * 1.05;
            const L = h * (0.98 - Math.abs(f - 3) * 0.03) * (Math.abs(f - 3) > 1 ? 1.2 : 1);
            let x = w / 2;
            let y = h;
            for (let i = 0; i < 30; i++) {
              const t = i / 30;
              const q = a + (f - 3) * t * 0.28;
              x += (Math.cos(q) * L) / 30;
              y += (Math.sin(q) * L) / 30;
              const l = 20 * Math.sin(PI * (0.12 + t * 0.86));
              const v = 0.65 + r() * 0.45;
              g.strokeStyle = `rgb(${Math.round(82 * v)},${Math.round(118 * v)},${Math.round(50 * v)})`;
              g.lineWidth = 3;
              for (const s of [-1, 1]) {
                g.beginPath();
                g.moveTo(x, y);
                g.lineTo(x + Math.cos(q + s * 1.15) * l, y + Math.sin(q + s * 1.15) * l);
                g.stroke();
              }
            }
          }
        },
        [64, 92, 40],
      ),
  };
  const leafTex = {};
  /** Foliage: soft light whatever way a leaf card faces, and it moves in the wind. */ /** Leaf edges as smooth as any other edge, by how much of a pixel the leaf covers (the picture's own alpha stays
      1). Only for a game that draws with antialias: say so with init({ msaa: true }). */
  function coverage(m) {
    m.alphaToCoverage = true;
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.ZeroFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
    return m;
  }
  const softEdge = (sh) => {
    if (!cfg.msaa) return;
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#ifdef OPAQUE
  if ( diffuseColor.a < alphaTest ) discard;
#else  // (far off, a small picture of leaves goes thin: fill it out again)
  { vec2 q = vUv * vec2( textureSize( map, 0 ) ); vec2 a = dFdx( q ), b = dFdy( q );
    diffuseColor.a *= 1.0 + max( 0.0, 0.5 * log2( max( dot( a, a ), dot( b, b ) ) ) ) * 0.3; }
  diffuseColor.a = clamp( ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 0.0001 ) + 0.5, 0.0, 1.0 );
  if ( diffuseColor.a < 0.02 ) discard;
#endif`,
    );
  }; /** Blades and leaves have no hard skin, and the sun comes through them: brighter and warmer when looked at against
   *  the light, instead of white. */
  const thin = (sh, k = 0.7) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
material.specularColor *= 0.14; material.specularF90 = 0.14;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float rlB = max( 0.0, dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ) );
  reflectedLight.directDiffuse *= 1.0 + vec3( 1.0, 0.92, 0.35 ) * ${k.toFixed(2)} * rlB * rlB * rlB; }
#endif`,
      );
  };
  function leafMat(kind, o = {}) {
    return madeOnce(`leaf${kind}${JSON.stringify(o)}`, () => {
      const m = new THREE.MeshStandardMaterial({
        map: leafTex[kind] || (leafTex[kind] = LEAVES[kind]()),
        alphaTest: o.cut ?? 0.42,
        side: THREE.DoubleSide,
        roughness: 0.92,
        vertexColors: true,
        envMapIntensity: cfg.leaf ?? 0.7,
      });
      if (o.color) m.color.copy(C(o.color));
      if (cfg.msaa) coverage(m);
      m.onBeforeCompile = (sh) => {
        softEdge(sh);
        thin(sh, 0.55);
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
normal = normalize( vNormal );
// (a leaf turned away must not shine like a mirror seen edge-on)
{ vec3 rlE = normalize( vViewPosition ); float rlQ = dot( normal, rlE ); if ( rlQ < 0.3 ) normal = normalize( normal + rlE * ( 0.36 - rlQ ) ); }
geometryNormal = normal;`,
        );
      };
      m.customProgramCacheKey = () => 'leaf';
      return patch(m, { sway: o.sway ?? 0.05, near: 1 });
    });
  }
  const once = new Map();
  const madeOnce = (key, make) => {
    if (!once.has(key)) once.set(key, make());
    return once.get(key);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  /** One leaf card: from p along r (its length) and u (its width), lit as if facing n. */
  function card(b, m, p, r, u, n, color, uv = UNIT) {
    const s = b.set(m);
    const i = s.pos.length / 3;
    const c = color;
    const q = (a, k, U1, V1) =>
      b._v(
        s,
        p.x + r.x * a + u.x * k,
        p.y + r.y * a + u.y * k,
        p.z + r.z * a + u.z * k,
        n.x,
        n.y,
        n.z,
        U1,
        V1,
        c,
      );
    q(0, -0.5, uv[0], uv[1]);
    q(1, -0.5, uv[2], uv[1]);
    q(1, 0.5, uv[2], uv[3]);
    q(0, 0.5, uv[0], uv[3]);
    s.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** A bent, tapering limb through points [x,y,z,r]. */
  function limb(b, m, pts, color, seg = 7, repeat = 1) {
    const s = b.set(m);
    const c = color ? C(color) : WHITE;
    const base = s.pos.length / 3;
    let len = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)];
      const e = pts[Math.min(pts.length - 1, i + 1)];
      const t = V(e[0] - a[0], e[1] - a[1], e[2] - a[2]).normalize();
      const x = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      const u = V(0, 0, 0).crossVectors(t, x).normalize();
      const v = V(0, 0, 0).crossVectors(t, u);
      if (i) len += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
      for (let k = 0; k <= seg; k++) {
        const q = (k / seg) * PI * 2;
        const nx = -(u.x * Math.cos(q) + v.x * Math.sin(q));
        const ny = -(u.y * Math.cos(q) + v.y * Math.sin(q));
        const nz = -(u.z * Math.cos(q) + v.z * Math.sin(q));
        b._v(
          s,
          p[0] + nx * p[3],
          p[1] + ny * p[3],
          p[2] + nz * p[3],
          nx,
          ny,
          nz,
          (k / seg) * repeat,
          len / 1.1,
          c,
        );
      }
    }
    const w = seg + 1;
    for (let i = 0; i < pts.length - 1; i++)
      for (let k = 0; k < seg; k++) {
        const a = base + i * w + k;
        s.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
  }
  const barkMat = (o = {}) => vm('bark', { local: true, macro: 0.1, ...o });
  const TREES = {
    /* a spruce: whorls of drooping branches */
    pine(b, rnd, { h = 10 + rnd() * 4, r = 2.3 + rnd() * 0.7, bare = 1.5 } = {}) {
      const L = leafMat('needle');
      const lean = (rnd() - 0.5) * 0.3;
      limb(
        b,
        barkMat(),
        [
          [0, -0.2, 0, 0.26 * (h / 11)],
          [0, 0.5, 0, 0.2 * (h / 11)],
          [lean * 0.5, h * 0.5, 0, 0.12],
          [lean, h, 0, 0.02],
        ],
        '#8d7a68',
        8,
        2,
      );
      const step = LOW ? 0.62 : 0.46;
      for (let y = bare; y < h - 0.1; y += step) {
        const t = (y - bare) / (h - bare);
        const R = r * (1 - t) ** 0.85 + 0.22;
        const n = Math.max(4, Math.round((LOW ? 5 : 6.5) - t * 1.5));
        const o = rnd() * PI * 2;
        for (let i = 0; i < n; i++) {
          const a = o + (i / n) * PI * 2 + (rnd() - 0.5) * 0.5;
          const l = R * (0.82 + rnd() * 0.36);
          const dr = -0.34 - rnd() * 0.22 + t * 0.55;
          const out = V(Math.cos(a), dr, Math.sin(a)).normalize();
          const side = V(-Math.sin(a), (rnd() - 0.5) * 0.7, Math.cos(a)).normalize();
          const p = V(lean * t, y + (rnd() - 0.5) * 0.2, 0);
          const nn = V(out.x * 0.75, 0.7, out.z * 0.75).normalize();
          const v = 0.62 + t * 0.3 + rnd() * 0.24;
          const c = new THREE.Color(v * 0.96, v, v * 0.95);
          card(b, L, p, out.clone().multiplyScalar(l), side.multiplyScalar(l * 0.92), nn, c);
          if (!LOW || i % 2) {
            const dn = V(0, 0, 0)
              .crossVectors(out, V(-Math.sin(a), 0, Math.cos(a)))
              .normalize();
            card(
              b,
              L,
              p.clone().add(V(0, -l * 0.05, 0)),
              out.clone().multiplyScalar(l * 0.96),
              dn.multiplyScalar(l * 0.6),
              nn,
              c.clone().multiplyScalar(0.8),
            );
          }
        }
      }
      card(b, L, V(lean, h - 0.7, 0), V(0, 1.15, 0), V(0.5, 0, 0), V(0, 1, 0.3), new THREE.Color(1, 1, 1));
      card(b, L, V(lean, h - 0.7, 0), V(0, 1.15, 0), V(0, 0, 0.5), V(0.3, 1, 0), new THREE.Color(1, 1, 1));
    },
    /* a broad tree: trunk, limbs and clumps of leaves */
    oak(
      b,
      rnd,
      {
        h = 7 + rnd() * 2.5,
        r = 2.5 + rnd() * 0.7,
        leaf = 'broad',
        bark = '#9a8874',
        cards = 1,
        full = 0,
      } = {},
    ) {
      const L = leafMat(leaf); // full: a park tree, its crown a great dome that comes well down the trunk
      const th = h * (0.36 - full * 0.12);
      const B = barkMat();
      const top = [(rnd() - 0.5) * 0.4, th, (rnd() - 0.5) * 0.4];
      limb(
        b,
        B,
        [
          [0, -0.2, 0, 0.34 * (h / 8)],
          [0, 0.35, 0, 0.24 * (h / 8)],
          [top[0] * 0.5, th * 0.6, top[2] * 0.5, 0.2 * (h / 8)],
          [...top, 0.17 * (h / 8)],
        ],
        bark,
        9,
        2,
      );
      // the crown: many uneven sprays of leaves round a frame of limbs, thin enough underneath to see into
      const cy = th + (h - th) * 0.5;
      const ry = (h - th) * 0.5;
      const n = 15 + Math.round(full * (LOW ? 4 : 13));
      const o = rnd() * PI * 2;
      const clumps = [];
      for (let i = 0; i < n; i++) {
        const u = 1 - (1.62 + full * 0.22) * ((i + 0.5) / n); // from the top down to a little below the middle
        const q = Math.sqrt(1 - u * u);
        const a = o + i * 2.39996 + (rnd() - 0.5) * 0.8;
        const d = 0.6 + full * 0.08 + rnd() * 0.34;
        const x = Math.cos(a) * q * r * d + top[0];
        const z = Math.sin(a) * q * r * d + top[2];
        const y = cy + u * ry * (0.62 + rnd() * 0.26);
        clumps.push([x, y, z, r * (0.3 + rnd() * 0.17)]);
        if (i % 2 || !LOW)
          limb(
            b,
            B,
            [
              [...top, 0.1 * (h / 8)],
              [lerp(top[0], x, 0.4), lerp(th, y, 0.62), lerp(top[2], z, 0.4), 0.06],
              [x, y, z, 0.018],
            ],
            bark,
            5,
          );
      }
      clumps.push([top[0], cy + ry * 0.1, top[2], r * 0.42]);
      for (const [x, y, z, R] of clumps) {
        const k = Math.round((LOW ? 8 : 17) * cards * (1 + full * 0.55));
        for (let i = 0; i < k; i++) {
          const t = Math.acos(1 - 1.8 * ((i + 0.5) / k));
          const p = i * 2.39996 + rnd();
          const d = V(Math.sin(t) * Math.cos(p), Math.cos(t) * 0.62, Math.sin(t) * Math.sin(p));
          const c = V(x, y, z).addScaledVector(d, R * (0.45 + rnd() * 0.75));
          const n1 = c
            .clone()
            .sub(V(0, cy - ry * 0.7, 0))
            .normalize()
            .addScaledVector(d, 0.5)
            .normalize();
          // each spray hangs outwards and a little down
          const rt = V(
            d.x + (rnd() - 0.5) * 0.9,
            -0.12 + (rnd() - 0.5) * 0.7,
            d.z + (rnd() - 0.5) * 0.9,
          ).normalize();
          const w = 1 + full * 0.9;
          const up = V(0, 0, 0)
            .crossVectors(rt, V((rnd() - 0.5) * w, 1.2 - full * 0.25, (rnd() - 0.5) * w))
            .normalize();
          const s = (0.62 + R * (0.45 + rnd() * 0.5)) * (1 - full * 0.26);
          const low = clamp((c.y - th) / (h - th));
          const v = 0.3 + 0.4 * low + 0.2 * Math.max(0, d.y) + rnd() * 0.22;
          card(
            b,
            L,
            c.addScaledVector(rt, -s * 0.4),
            rt.multiplyScalar(s),
            up.multiplyScalar(s * 0.9),
            n1,
            new THREE.Color(v * (0.92 + rnd() * 0.2), v * 0.94, v * 0.84),
          );
        }
      }
    },
    birch: (b, rnd, o = {}) =>
      TREES.oak(b, rnd, { h: 8.5 + rnd() * 2, r: 1.8 + rnd() * 0.4, bark: '#e6e2d8', ...o }),
    bush(b, rnd, { r = 0.8 + rnd() * 0.4 } = {}) {
      const L = leafMat('broad');
      const k = LOW ? 14 : 24;
      for (let i = 0; i < k; i++) {
        const t = Math.acos(1 - 1.25 * ((i + 0.5) / k));
        const p = i * 2.39996;
        const d = V(Math.sin(t) * Math.cos(p), Math.cos(t) * 0.8 + 0.15, Math.sin(t) * Math.sin(p));
        const c = d.clone().multiplyScalar(r * (0.7 + rnd() * 0.3));
        const rt = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
          .cross(d)
          .normalize();
        const up = V(0, 0, 0).crossVectors(d, rt).normalize();
        const s = r * (0.85 + rnd() * 0.4);
        const v = 0.42 + 0.45 * Math.max(0, d.y) + rnd() * 0.2;
        card(
          b,
          L,
          c.addScaledVector(rt, -s / 2),
          rt.multiplyScalar(s),
          up.multiplyScalar(s),
          d
            .clone()
            .setY(d.y + 0.5)
            .normalize(),
          new THREE.Color(v, v, v * 0.85),
        );
      }
    },
    /* no leaves left */
    dead(b, rnd, { h = 6 + rnd() * 2 } = {}) {
      const B = barkMat();
      const grow = (x, y, z, dx, dy, dz, l, r, n) => {
        const e = [x + dx * l, y + dy * l, z + dz * l];
        limb(
          b,
          B,
          [
            [x, y, z, r],
            [
              lerp(x, e[0], 0.5) + (rnd() - 0.5) * l * 0.12,
              lerp(y, e[1], 0.5),
              lerp(z, e[2], 0.5) + (rnd() - 0.5) * l * 0.12,
              r * 0.8,
            ],
            [...e, r * 0.6],
          ],
          '#7d7166',
          n > 2 ? 7 : 4,
        );
        if (!n) return;
        const k = n > 2 ? 3 : 2;
        const o = rnd() * PI * 2;
        for (let i = 0; i < k; i++) {
          const a = o + (i / k) * PI * 2;
          const d = V(
            dx * 0.7 + Math.cos(a) * 0.62,
            dy * 0.75 + 0.18,
            dz * 0.7 + Math.sin(a) * 0.62,
          ).normalize();
          grow(...e, d.x, d.y, d.z, l * (0.62 + rnd() * 0.16), r * 0.58, n - 1);
        }
      };
      grow(0, -0.2, 0, 0, 1, 0, h * 0.36, 0.17, 4);
    },
  };
  /** Trees, bushes and the like, standing where you say, a couple of draw calls a kind.
      list: {kind, x, y, z, s (size), ry}. variants: how many different ones of a kind are grown. */
  function forest(list, { variants = LOW ? 2 : 3, opts = {}, cast = true } = {}) {
    const g = new THREE.Group();
    const kinds = new Map();
    list.forEach((t, i) => {
      const k = `${t.kind}|${i % variants}`;
      if (!kinds.has(k)) kinds.set(k, []);
      kinds.get(k).push(t);
    });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = V(0, 1, 0);
    const col = new THREE.Color();
    for (const [k, ts] of kinds) {
      const [kind, v] = k.split('|');
      const proto = madeOnce(`tree${k}${JSON.stringify(opts[kind] || {})}`, () => {
        const b = new Batch();
        TREES[kind](b, rng(+v * 37 + kind.length * 11 + 5), opts[kind]);
        return b.build().children.map((o) => [o.geometry, o.material]);
      });
      for (const [geo, material] of proto) {
        const im = new THREE.InstancedMesh(geo, material, ts.length);
        ts.forEach((t, i) => {
          const s = t.s ?? 1;
          m.compose(
            V(t.x, t.y || 0, t.z),
            q.setFromAxisAngle(up, t.ry ?? hash(i, 3) * 6.28),
            V(s, s * (t.sy ?? 1), s),
          );
          im.setMatrixAt(i, m);
          const w = 0.86 + hash(i, 7) * 0.26;
          im.setColorAt(i, col.setRGB(w * (0.96 + hash(i, 8) * 0.1), w, w * 0.96));
        });
        im.castShadow = cast;
        im.receiveShadow = true;
        im.frustumCulled = false;
        g.add(im);
      }
    }
    return g;
  }
  /** Tufts of grass or fern: spots = [x, y, z, size][], one draw call. */ /** A wood too big to draw: near you every tree is grown in full, farther off you see its picture, taken in the
      day's own light from all round when the wood was planted. list as for forest(). sun: the scene's light,
      sky: its hemisphere light, environment: its reflections. Call update(camera) every frame. */
  function grove(
    renderer,
    list,
    {
      near = LOW ? 32 : 50,
      variants = LOW ? 2 : 3,
      opts = {},
      sun,
      sky: hemi,
      environment = null,
      tile = LOW ? 128 : 256,
      sides = LOW ? 4 : 8,
      cast = true,
    } = {},
  ) {
    const g = new THREE.Group();
    const kinds = new Map();
    list.forEach((t, i) => {
      const k = `${t.kind}|${i % variants}`;
      if (!kinds.has(k)) kinds.set(k, []);
      kinds.get(k).push(t);
    });
    const col = new THREE.Color();
    const forms = [...kinds].map(([k, ts]) => {
      const [kind, v] = k.split('|');
      const proto = madeOnce(`tree${k}${JSON.stringify(opts[kind] || {})}`, () => {
        const b = new Batch();
        TREES[kind](b, rng(+v * 37 + kind.length * 11 + 5), opts[kind]);
        return b.build().children.map((o) => [o.geometry, o.material]);
      });
      let w = 0.1;
      let h = 0.1;
      for (const [geo] of proto) {
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          w = Math.max(w, Math.hypot(p.getX(i), p.getZ(i)));
          h = Math.max(h, p.getY(i));
        }
      }
      const meshes = proto.map(([geo, material]) => {
        const m = new THREE.InstancedMesh(geo, material, ts.length);
        m.setColorAt(0, col.setRGB(1, 1, 1));
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.castShadow = cast;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = 0;
        g.add(m);
        return m;
      });
      const q = new THREE.Quaternion();
      const m4 = new THREE.Matrix4();
      const spots = ts.map((t, i) => {
        const s = t.s ?? 1;
        m4.compose(
          V(t.x, t.y || 0, t.z),
          q.setFromAxisAngle(V(0, 1, 0), t.ry ?? hash(i, 3) * 6.28),
          V(s, s * (t.sy ?? 1), s),
        );
        const k2 = 0.86 + hash(i, 7) * 0.26;
        const tint = [k2 * (0.96 + hash(i, 8) * 0.1), k2, k2 * 0.96];
        return { x: t.x, y: t.y || 0, z: t.z, s, sy: t.sy ?? 1, m: m4.toArray(), tint };
      });
      return { proto, w: w * 1.05, h: h * 1.03, meshes, spots };
    });
    /* the pictures: one row a tree, one column a side */
    const rt = new THREE.WebGLRenderTarget(sides * tile, forms.length * tile, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      anisotropy: cfg.aniso,
    });
    const stage = new THREE.Scene();
    stage.environment = environment;
    stage.fog = new THREE.FogExp2('#000', 0);
    const key = new THREE.DirectionalLight(sun.color, sun.intensity);
    const way = sun.position.clone().sub(sun.target.position).normalize();
    key.position.copy(way).multiplyScalar(40);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.bias = -0.002;
    key.shadow.normalBias = 0.05;
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 90 });
    stage.add(key, key.target);
    if (hemi) stage.add(new THREE.HemisphereLight(hemi.color, hemi.groundColor, hemi.intensity));
    const eye = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 120);
    const [r0, a0] = [renderer.getRenderTarget(), renderer.getClearAlpha()];
    const c0 = renderer.getClearColor(new THREE.Color());
    renderer.setClearColor('#000', 0);
    rt.scissorTest = true; // (their soft edges are for the screen; in the pictures a leaf is there or it is not)
    const leafy = new Set(forms.flatMap((f) => f.proto.map((q) => q[1])).filter((m) => m.alphaToCoverage));
    for (const m of leafy) {
      m.alphaToCoverage = false;
      m.blending = THREE.NormalBlending;
    }
    forms.forEach((f, row) => {
      const model = new THREE.Group();
      for (const [geo, material] of f.proto) {
        const m = new THREE.InstancedMesh(geo, material, 1);
        m.setMatrixAt(0, new THREE.Matrix4());
        m.setColorAt(0, col.setRGB(1, 1, 1));
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        model.add(m);
      }
      key.target.position.set(0, f.h / 2, 0);
      key.position.copy(way).multiplyScalar(40).add(key.target.position);
      stage.add(model);
      Object.assign(eye, { left: -f.w, right: f.w, top: f.h, bottom: -0.03 * f.h });
      eye.updateProjectionMatrix();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * PI * 2;
        eye.position.set(Math.sin(a) * 50, 0, Math.cos(a) * 50);
        eye.lookAt(0, 0, 0);
        rt.viewport.set(i * tile, row * tile, tile, tile);
        rt.scissor.copy(rt.viewport);
        renderer.shadowMap.needsUpdate = true;
        if (row === forms.length - 1 && i === sides - 1) rt.texture.generateMipmaps = true;
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(stage, eye);
      }
      stage.remove(model);
      model.children.forEach((m) => m.dispose());
    });
    for (const m of leafy) {
      m.alphaToCoverage = true;
      m.blending = THREE.CustomBlending;
    }
    renderer.setRenderTarget(r0);
    renderer.setClearColor(c0, a0);
    key.shadow.map?.dispose();
    /* the far wood: one draw for all of it */
    const total = forms.reduce((n, f) => n + f.spots.length, 0);
    const at3 = new Float32Array(total * 3);
    const form = new Float32Array(total * 4);
    const tint = new Float32Array(total * 3);
    let n = 0;
    forms.forEach((f, row) => {
      for (const t of f.spots) {
        at3.set([t.x, t.y, t.z], n * 3);
        form.set([f.w * t.s, f.h * t.s * t.sy, row, 0], n * 4);
        tint.set(t.tint, n * 3);
        n++;
      }
    });
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -0.03, 0, 1, -0.03, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute('aAt', new THREE.InstancedBufferAttribute(at3, 3));
    quad.setAttribute('aForm', new THREE.InstancedBufferAttribute(form, 4));
    quad.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    quad.instanceCount = total;
    const uFrom = { value: new THREE.Vector3(1e6, 0, 1e6) };
    const pic = new THREE.ShaderMaterial({
      fog: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uPic: { value: rt.texture },
        uFrom,
        uSheet: { value: new THREE.Vector3(sides, forms.length, tile) },
      },
      vertexShader: `attribute vec3 aAt, aTint; attribute vec4 aForm;
uniform vec3 uFrom, uSheet; varying vec4 vAt; varying vec2 vIn; varying float vTurn, vHere; varying vec3 vTint;
#include <fog_pars_vertex>
void main() {
  vec3 d = cameraPosition - aAt; vec2 f = normalize( d.xz + vec2( 0.0, 1e-4 ) );
  vec3 p = aAt + vec3( f.y, 0.0, - f.x ) * position.x * aForm.x + vec3( 0.0, position.y * aForm.y, 0.0 );
  float k = fract( atan( f.x, f.y ) / 6.2831853 ) * uSheet.x; float k0 = floor( k );
  vTurn = k - k0; vTint = aTint;
  vec2 u = clamp( uv, 0.008, 0.992 );
  vIn = uv;
  vAt = vec4( ( k0 + u.x ) / uSheet.x, ( aForm.z + u.y ) / uSheet.y, ( mod( k0 + 1.0, uSheet.x ) + u.x ) / uSheet.x, 0.0 );
  vec4 mvPosition = viewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mvPosition;  // the picture comes in over the last few metres before the tree itself goes
  vHere = smoothstep( ${LOW ? '0.99' : '0.82'}, 0.99, distance( uFrom.xz, aAt.xz ) / uFrom.y );
  if ( vHere <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  #include <fog_vertex>
}`,
      fragmentShader: `uniform sampler2D uPic; uniform vec3 uSheet; varying vec4 vAt; varying vec2 vIn; varying float vTurn, vHere; varying vec3 vTint;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 s = vIn * uSheet.z; float lod = max( 0.0, log2( max( length( dFdx( s ) ), length( dFdy( s ) ) ) ) );
  vec4 c = mix( texture2D( uPic, vAt.xy ), texture2D( uPic, vAt.zy ), smoothstep( 0.25, 0.75, vTurn ) );
  // (small pictures of leaves go thin: fill them out again)
  float a = c.a * ( 1.0 + lod * 0.32 );
  float e = clamp( ( a - 0.42 ) / max( fwidth( a ), 0.0001 ) + 0.5, 0.0, 1.0 ) * vHere;
  if ( e < ${cfg.msaa ? '0.02' : '0.5'} ) discard;
  gl_FragColor = vec4( c.rgb / max( c.a, 0.05 ) * vTint, e );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`,
    });
    if (cfg.msaa) coverage(pic);
    const far = new THREE.Mesh(quad, pic);
    far.frustumCulled = false;
    g.add(far);
    /* who stands near enough to be drawn in full */
    const seen = new THREE.Vector3(1e6, 0, 0);
    const look = new THREE.Vector3();
    const lastLook = new THREE.Vector3();
    g.userData.update = (camera) => {
      const p = camera.position;
      camera.getWorldDirection(look);
      if (Math.hypot(p.x - seen.x, p.z - seen.z) < 1.5 && look.dot(lastLook) > 0.996) return;
      seen.copy(p);
      lastLook.copy(look);
      const l = Math.hypot(look.x, look.z) || 1;
      const [fx, fz] = [look.x / l, look.z / l];
      uFrom.value.set(p.x, near, p.z);
      for (const f of forms) {
        let c = 0;
        for (const t of f.spots) {
          const dx = t.x - p.x;
          const dz = t.z - p.z;
          const d = dx * dx + dz * dz;
          if (d >= near * near) continue;
          // behind you only those whose shadow could fall into view
          if (d > 1500 && dx * fx + dz * fz < Math.sqrt(d) * 0.3) continue;
          for (const m of f.meshes) {
            m.instanceMatrix.array.set(t.m, c * 16);
            m.instanceColor.array.set(t.tint, c * 3);
          }
          c++;
        }
        for (const m of f.meshes) {
          m.count = c;
          m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
        }
      }
    };
    g.userData.dispose = () => {
      rt.dispose();
      quad.dispose();
      pic.dispose();
      for (const f of forms) f.meshes.forEach((m) => m.dispose());
    };
    return g;
  }
  function tufts(spots, { kind = 'blades', color = '#ffffff', w = 0.9, h = 0.42, sway = 0.05 } = {}) {
    const geo = madeOnce(`tuft${w}${h}`, () => {
      const b = new Batch();
      const m = leafMat(kind);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * PI;
        const r = V(Math.cos(a) * w, 0, Math.sin(a) * w);
        const p = r.clone().multiplyScalar(-0.5);
        // (uv: u along the card, v up)
        const s = b.set(m);
        const n0 = s.pos.length / 3;
        for (const [t, y] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ])
          b._v(
            s,
            p.x + r.x * t,
            y * h,
            p.z + r.z * t,
            r.x * (t - 0.5) * 0.4,
            1,
            r.z * (t - 0.5) * 0.4,
            t,
            y,
            new THREE.Color(0.55 + y * 0.55, 0.55 + y * 0.55, 0.55 + y * 0.5),
          );
        s.idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
      }
      return b.build().children[0].geometry;
    });
    const im = new THREE.InstancedMesh(geo, leafMat(kind, { sway, color }), Math.max(1, spots.length));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    spots.forEach(([x, y, z, s = 1], i) => {
      m.compose(
        V(x, y, z),
        q.setFromAxisAngle(V(0, 1, 0), hash(i, 1) * 6.28),
        V(s, s * (0.8 + hash(i, 2) * 0.5), s),
      );
      im.setMatrixAt(i, m);
      const v = 0.72 + hash(i, 4) * 0.5;
      im.setColorAt(i, col.setRGB(v * (0.94 + hash(i, 5) * 0.2), v, v * 0.92));
    });
    im.count = spots.length;
    im.receiveShadow = true;
    im.frustumCulled = false;
    return im;
  }
  /** A boulder about 1 m across (geometry), flat enough underneath to lie on the ground. */
  function rock(seed = 1, detail = LOW ? 12 : 20) {
    return shape(`rock${seed}|${detail}`, () => {
      const r = rng(seed * 101 + 7);
      const bumps = Array.from({ length: 9 }, () => {
        const a = r() * PI * 2;
        const y = r() * 2 - 1;
        const q = Math.sqrt(1 - y * y);
        return [Math.cos(a) * q, y, Math.sin(a) * q, 0.62 + r() * 0.34];
      });
      const f = (x, y, z) => {
        // cut by random planes, as rock breaks, with a rough skin
        let d = 1;
        for (const [a, b, c, e] of bumps) {
          const k = x * a + y * b + z * c;
          if (k > 0.05) d = Math.min(d, (e * 0.9) / k + 0.02);
        }
        const n = Math.sin(x * 7.1 + seed) * Math.sin(y * 6.3 + 1.7) * Math.sin(z * 8.3 + seed * 2) * 0.05;
        const m = Math.sin(x * 17 + 2) * Math.sin(y * 19 + seed) * Math.sin(z * 15) * 0.018;
        return 0.55 * (d + n + m);
      };
      const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const P = (x, y, z) => {
        const k = f(x, y, z);
        return V(x * k, Math.max(-0.32, y * k), z * k);
      };
      const d = V(0, 0, 0);
      for (let i = 0; i < p.count; i++) {
        d.fromBufferAttribute(p, i).normalize();
        const t = (Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize();
        const u = V(0, 0, 0).crossVectors(d, t);
        const e = 0.07;
        const at2 = (a, k) => {
          const q = d.clone().addScaledVector(a, k).normalize();
          return P(q.x, q.y, q.z);
        };
        const A = at2(t, e).sub(at2(t, -e));
        const B = at2(u, e).sub(at2(u, -e));
        const N = A.cross(B).normalize();
        const w = P(d.x, d.y, d.z);
        p.setXYZ(i, w.x, w.y + 0.3, w.z);
        n.setXYZ(i, N.x, N.y, N.z);
      }
      return g;
    });
  }

  /* ================================ street furniture ================================ */
  const steel = (o) => vm('steel', { rough: 0.5, metal: 0.6, ...o });
  const plain = (o) => vm('plain', o);
  /** Lit glass, lamps and screens: the colour given is the light it sends out. */
  const glowMat = (k = 2.4) =>
    madeOnce(`glow${k}`, () => {
      const m = new THREE.MeshBasicMaterial({ vertexColors: true });
      m.color.setRGB(k, k, k);
      m.fog = !cfg.cover; // (lamps in a tunnel shine through what haze there is)
      m.userData.noShadow = true;
      return m;
    });
  const props = {
    /** A street light: pole, arm over the road (towards ry), lamp head. Gives where its light hangs. */
    lamp(b, x, y, z, ry = 0, { h = 6.6, arm = 1.7, on = true, color = '#ffd9a4' } = {}) {
      const M = steel();
      b.at(x, y, z, ry);
      b.cyl(M, 0, 0.35, 0, 0.17, 0.13, 0.7, '#565b5f', 10);
      b.cyl(M, 0, h / 2, 0, 0.095, 0.06, h, '#6d7276', 10);
      b.bar(M, [0, h - 0.1, 0], [0, h + 0.28, arm * 0.45], 0.045, '#6d7276');
      b.bar(M, [0, h + 0.28, arm * 0.45], [0, h + 0.34, arm], 0.04, '#6d7276');
      b.box(M, 0, h + 0.34, arm + 0.28, 0.26, 0.13, 0.72, '#4d5154');
      b.box(
        on ? glowMat() : plain({ rough: 0.2 }),
        0,
        h + 0.265,
        arm + 0.3,
        0.2,
        0.03,
        0.5,
        on ? color : '#aab0b2',
      );
      b.pop();
      return { x: x + Math.sin(ry) * (arm + 0.3), y: y + h + 0.2, z: z + Math.cos(ry) * (arm + 0.3) };
    },
    lantern(b, x, y, z, ry = 0, { h = 2.7, color = '#ffb45e' } = {}) {
      const W = vm('wood', { macro: 0.15 });
      const M = steel({ rough: 0.65 });
      b.at(x, y, z, ry);
      b.box(W, 0, h / 2, 0, 0.17, h, 0.17, '#6b523a', 'y');
      b.box(W, 0, h - 0.18, 0.36, 0.11, 0.11, 0.9, '#6b523a');
      b.bar(W, [0, h - 0.75, 0.05], [0, h - 0.22, 0.55], 0.04, '#604833', 5);
      b.bar(M, [0, h - 0.22, 0.66], [0, h - 0.4, 0.66], 0.012, '#222222', 4);
      b.cyl(M, 0, h - 0.45, 0.66, 0.14, 0.03, 0.12, '#1f1f20', 8);
      b.cyl(glowMat(2), 0, h - 0.62, 0.66, 0.075, 0.085, 0.22, color, 8);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI * 2 + 0.78;
        b.bar(
          M,
          [Math.cos(a) * 0.1, h - 0.74, 0.66 + Math.sin(a) * 0.1],
          [Math.cos(a) * 0.1, h - 0.5, 0.66 + Math.sin(a) * 0.1],
          0.01,
          '#1f1f20',
          4,
        );
      }
      b.cyl(M, 0, h - 0.76, 0.66, 0.13, 0.12, 0.05, '#1f1f20', 8);
      b.pop();
      return { x: x + Math.sin(ry) * 0.66, y: y + h - 0.62, z: z + Math.cos(ry) * 0.66 };
    },
    /** A steel drum. burn: the lid is off and it is sooty (put a fire in it). */
    drum(b, x, y, z, color = '#7d2b22', { h = 0.92, r = 0.3, burn = false, ry = 0 } = {}) {
      const g = shape(`drum${burn}`, () => {
        const p = [
          [0.0, 0],
          [0.97, 0],
          [1.03, 0.012],
          [1.03, 0.03],
          [0.98, 0.045],
          [0.98, 0.31],
          [1.035, 0.33],
          [1.035, 0.35],
          [0.98, 0.37],
          [0.98, 0.63],
          [1.035, 0.65],
          [1.035, 0.67],
          [0.98, 0.69],
          [0.98, 0.955],
          [1.03, 0.97],
          [1.03, 0.995],
          [0.97, 1],
          [0.95, burn ? 0.55 : 0.965],
          [0, burn ? 0.55 : 0.965],
        ];
        return new THREE.LatheGeometry(
          p.map(([q, v]) => new THREE.Vector2(Math.max(q, 0.0001), v)),
          22,
        );
      });
      const M = burn ? vm('rust', { macro: 0.3 }) : vm('paint', { macro: 0.2, rough: 0.42, metal: 0.25 });
      b.geo(M, g, color, x, y, z, ry, 0, 0, V(r, h, r));
      if (!burn) {
        b.cyl(steel(), x + r * 0.55, y + h * 0.975, z, 0.045, 0.045, 0.03, '#9a9d9f', 8);
        b.cyl(steel(), x - r * 0.6, y + h * 0.972, z + r * 0.1, 0.025, 0.025, 0.025, '#9a9d9f', 8);
      }
    },
    /** A shipping container, l long (z), w wide (x), h high, doors at +z. */
    container(b, x, y, z, ry, color, { w = 2.44, h = 2.59, l = 6.06, name = 0 } = {}) {
      const P = vm('metalSheet', { rough: 0.95, macro: 0.2, foot: 0.4, metal: 0.35, nrm: 1.5 });
      const M = vm('paint', { rough: 0.55, metal: 0.3, macro: 0.2 });
      const S2 = steel({ rough: 0.5 });
      b.at(x, y, z, ry);
      b.box(P, 0, h / 2, 0, w - 0.08, h - 0.16, l - 0.08, color, 'y');
      const e = 0.12;
      for (const a of [-1, 1]) {
        for (const c of [-1, 1])
          b.box(M, a * (w / 2 - e / 2), h / 2, c * (l / 2 - e / 2), e, h, e, color, 'yY');
        for (const v of [e / 2, h - e / 2]) {
          b.box(M, a * (w / 2 - e / 2), v, 0, e, e, l, color);
          b.box(M, 0, v, a * (l / 2 - e / 2), w, e, e, color);
        }
        for (const c of [-1, 1])
          for (const v of [0.07, h - 0.07])
            b.box(S2, a * (w / 2 - 0.08), v, c * (l / 2 - 0.08), 0.17, 0.13, 0.17, '#4b4d4f');
      }
      // doors: two leaves, four locking bars with their handles and hinges
      b.box(M, -w / 4 + 0.02, h / 2, l / 2 - 0.05, w / 2 - 0.16, h - 0.28, 0.06, color, 'zy');
      b.box(M, w / 4 - 0.02, h / 2, l / 2 - 0.05, w / 2 - 0.16, h - 0.28, 0.06, color, 'zy');
      for (const a of [-0.76, -0.3, 0.3, 0.76]) {
        const X = (a * w) / 2;
        b.cyl(S2, X, h / 2, l / 2 + 0.01, 0.018, 0.018, h - 0.2, '#b6babc', 6);
        b.box(S2, X + (a > 0 ? -0.12 : 0.12), h * 0.4, l / 2 + 0.03, 0.3, 0.035, 0.02, '#a7abad');
        for (const v of [0.25, h / 2, h - 0.25]) b.box(S2, X, v, l / 2 + 0.01, 0.09, 0.05, 0.05, '#8d9193');
      }
      const D = decals();
      const n = name % 6;
      const uv = [0.004, 1 - (n + 1) / 8 + 0.004, 0.996, 1 - n / 8 - 0.004];
      const q = Math.min(l * 0.62, 5.2);
      b.quad(
        D,
        [-w / 2 + 0.028, h * 0.52, -q / 2],
        [-w / 2 + 0.028, h * 0.52, q / 2],
        [-w / 2 + 0.028, h * 0.52 + q / 8, q / 2],
        [-w / 2 + 0.028, h * 0.52 + q / 8, -q / 2],
        null,
        uv,
      );
      b.quad(
        D,
        [w / 2 - 0.028, h * 0.52, q / 2],
        [w / 2 - 0.028, h * 0.52, -q / 2],
        [w / 2 - 0.028, h * 0.52 + q / 8, -q / 2],
        [w / 2 - 0.028, h * 0.52 + q / 8, q / 2],
        null,
        uv,
      );
      b.quad(
        D,
        [0.12, h * 0.7, l / 2 - 0.012],
        [w / 2 - 0.16, h * 0.7, l / 2 - 0.012],
        [w / 2 - 0.16, h * 0.7 + 0.2, l / 2 - 0.012],
        [0.12, h * 0.7 + 0.2, l / 2 - 0.012],
        null,
        [0.004, 0.13, 0.5, 0.246],
      );
      b.pop();
    },
    crate(b, x, y, z, ry, s = 1, color = '#a98a5e', h = s) {
      const W = vm('planks', { macro: 0.15, tile: 0.9 });
      b.at(x, y, z, ry);
      b.box(W, 0, h / 2, 0, s * 0.96, h * 0.96, s * 0.96, color, 'y');
      const e = s * 0.1;
      const c = '#8c6f47';
      for (const a of [-1, 1])
        for (const d of [-1, 1]) {
          b.box(W, a * (s / 2 - e / 2), h / 2, d * (s / 2 - e / 2), e, h, e, c, 'yY');
          b.box(W, 0, (a > 0 ? h : 0) - (a * e) / 2, d * (s / 2 - e / 4), s, e, e / 2, c);
          b.box(W, d * (s / 2 - e / 4), (a > 0 ? h : 0) - (a * e) / 2, 0, e / 2, e, s, c);
        }
      for (const [r, X, Z] of [
        [0, 0, s / 2 - e / 4],
        [PI / 2, s / 2 - e / 4, 0],
        [PI, 0, -s / 2 + e / 4],
        [-PI / 2, -s / 2 + e / 4, 0],
      ]) {
        b.at(X, h / 2, Z, r, 0, Math.atan2(h, s));
        b.box(W, 0, 0, 0, Math.hypot(h, s) * 0.86, e * 0.9, e / 2, c, 'z');
        b.pop();
      }
      b.pop();
    },
    /** A concrete road barrier, l long along x. */
    jersey(b, x, y, z, ry, l = 3, color = '#b4b1a9') {
      const M = vm('concrete', { macro: 0.25, foot: 0.9, tile: 1.6 });
      b.at(x, y, z, ry);
      const p = [
        [0.3, 0],
        [0.3, 0.08],
        [0.17, 0.32],
        [0.09, 0.82],
      ];
      for (let i = 0; i < 3; i++) {
        const [a, v] = p[i];
        const [c, w] = p[i + 1];
        b.quad(M, [-l / 2, v, a], [l / 2, v, a], [l / 2, w, c], [-l / 2, w, c], color);
        b.quad(M, [l / 2, v, -a], [-l / 2, v, -a], [-l / 2, w, -c], [l / 2, w, -c], color);
        b.quad(M, [l / 2, v, a], [l / 2, v, -a], [l / 2, w, -c], [l / 2, w, c], color);
        b.quad(M, [-l / 2, v, -a], [-l / 2, v, a], [-l / 2, w, c], [-l / 2, w, -c], color);
      }
      b.quad(
        M,
        [-l / 2, 0.82, 0.09],
        [l / 2, 0.82, 0.09],
        [l / 2, 0.82, -0.09],
        [-l / 2, 0.82, -0.09],
        color,
      );
      b.pop();
    },
    cone(b, x, y, z, rz = 0) {
      const P = plain({ rough: 0.55 });
      b.at(x, y, z, x * 3, 0, rz);
      b.box(P, 0, 0.02, 0, 0.4, 0.04, 0.4, '#d2501e');
      b.cyl(P, 0, 0.36, 0, 0.15, 0.03, 0.66, '#e2551c', 14);
      b.cyl(P, 0, 0.4, 0, 0.12, 0.088, 0.13, '#eceae2', 14);
      b.cyl(P, 0, 0.56, 0, 0.082, 0.058, 0.08, '#eceae2', 14);
      b.pop();
    },
    sandbags(b, x, y, z, ry, n = 5, rows = 3) {
      const F = vm('fabric', { tile: 0.35, macro: 0.25 });
      // a full sack: flat where it lies, pinched and sewn at the ends, creased by its own weight
      const bag = (k) =>
        shape(`bag${k}`, () => {
          const q = new THREE.SphereGeometry(1, 26, 14);
          const p = q.attributes.position;
          const r = (t) => Math.sin(t + k * 2.1);
          for (let i = 0; i < p.count; i++) {
            const s = (v, e) => Math.sign(v) * Math.abs(v) ** e;
            const X = s(p.getX(i), 0.62);
            const Y = s(p.getY(i), 0.8);
            const Z = s(p.getZ(i), 0.66);
            const end = Math.abs(X) ** 6;
            const fold = 1 + 0.05 * r(X * 9 + Z * 2) * (1 - Math.abs(Y)) + 0.035 * r(X * 23 + Z * 7);
            const thick = (1 - end * 0.72) * fold;
            p.setXYZ(
              i,
              X * (0.315 + end * 0.035),
              Y * 0.108 * thick * (Y < 0 ? 0.82 : 1) - 0.012 * (1 - X * X) * (Y > 0 ? 1 : 0),
              Z * 0.185 * (1 - end * 0.1) * fold,
            );
          }
          q.computeVertexNormals();
          return q;
        });
      b.at(x, y, z, ry);
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < n - (r % 2); i++) {
          const v = 0.8 + hash(i, r + n) * 0.3;
          b.geo(
            F,
            bag((i + r * 2) % 4),
            C(hash(i, r * 5) > 0.7 ? '#84775c' : '#93835f', v),
            (i - (n - 1) / 2 + (r % 2) / 2) * 0.6,
            0.088 + r * 0.168,
            (hash(r, i) - 0.5) * 0.07,
            (hash(i, r) - 0.5) * 0.24,
            0,
            (hash(i * 3, r) - 0.5) * 0.1,
          );
        }
      b.pop();
    },
    dumpster(b, x, y, z, ry, color = '#2f4a3c') {
      const M = vm('paint', { rough: 0.6, metal: 0.25, macro: 0.3, foot: 0.8 });
      const D = plain({ rough: 0.75 });
      b.at(x, y, z, ry);
      b.quad(M, [-0.95, 0.15, 0.5], [0.95, 0.15, 0.5], [0.95, 1.15, 0.68], [-0.95, 1.15, 0.68], color);
      b.quad(M, [0.95, 0.15, -0.6], [-0.95, 0.15, -0.6], [-0.95, 1.35, -0.6], [0.95, 1.35, -0.6], color);
      b.quad(M, [0.95, 0.15, 0.5], [0.95, 0.15, -0.6], [0.95, 1.35, -0.6], [0.95, 1.15, 0.68], color);
      b.quad(M, [-0.95, 0.15, -0.6], [-0.95, 0.15, 0.5], [-0.95, 1.15, 0.68], [-0.95, 1.35, -0.6], color);
      for (let i = -2; i <= 2; i++) b.box(M, i * 0.44, 0.65, 0.62, 0.07, 0.95, 0.09, color);
      b.box(D, -0.48, 1.3, 0.03, 0.94, 0.05, 1.42, '#1d2022');
      b.at(0.48, 1.42, 0, 0, -0.32);
      b.box(D, 0, 0, 0, 0.94, 0.05, 1.4, '#1d2022');
      b.pop();
      for (const a of [-0.7, 0.7])
        for (const c of [-0.4, 0.4]) b.cyl(D, a, 0.08, c, 0.08, 0.08, 0.06, '#141414', 10, 0, PI / 2);
      b.pop();
    },
    bags(b, x, y, z, n = 4) {
      const P = plain({ rough: 0.28, env: 1.3 });
      for (let i = 0; i < n; i++) {
        const a = hash(i, Math.round(x * 9)) * 6.28;
        const s = 0.26 + hash(i, 5) * 0.13;
        b.geo(
          P,
          rock(3 + (i % 3), 12),
          i % 3 ? '#17181a' : '#23262a',
          x + Math.cos(a) * 0.32 * (i ? 1 : 0),
          y - 0.03,
          z + Math.sin(a) * 0.32 * (i ? 1 : 0),
          a,
          0,
          0,
          V(s * 2, s * 1.9, s * 2),
        );
      }
    },
    hydrant(b, x, y, z, color = '#a8321f') {
      const M = vm('paint', { rough: 0.45, metal: 0.2, macro: 0.2 });
      b.cyl(M, x, y + 0.05, z, 0.17, 0.17, 0.1, color, 12);
      b.cyl(M, x, y + 0.36, z, 0.115, 0.105, 0.54, color, 12);
      b.cyl(M, x, y + 0.65, z, 0.15, 0.15, 0.05, color, 12);
      b.ball(M, x, y + 0.67, z, 0.115, color, 12);
      b.cyl(M, x, y + 0.8, z, 0.035, 0.035, 0.07, color, 6);
      for (const s of [-1, 1]) b.cyl(M, x + s * 0.14, y + 0.46, z, 0.055, 0.055, 0.12, color, 10, 0, PI / 2);
      b.cyl(M, x, y + 0.42, z + 0.14, 0.075, 0.075, 0.12, color, 10, PI / 2);
    },
    /** Traffic lights on a pole with an arm over the road. go: 0 red, 1 amber, 2 green, -1 dead. */
    signal(b, x, y, z, ry, { go = 0, arm = 4.2, h = 5.6 } = {}) {
      const M = steel();
      const D = plain({ rough: 0.5 });
      b.at(x, y, z, ry);
      b.cyl(M, 0, h / 2, 0, 0.1, 0.08, h, '#5e6366', 10);
      b.bar(M, [0, h - 0.25, 0], [0, h - 0.05, arm], 0.055, '#5e6366', 8);
      const head = (X, Y, Z, r) => {
        b.at(X, Y, Z, r);
        b.box(D, 0, 0, 0, 0.36, 1.04, 0.26, '#16181a');
        ['#ff3420', '#ffb020', '#3cff8a'].forEach((c, i) => {
          b.cyl(
            go === i ? glowMat(2) : plain({ rough: 0.25 }),
            0,
            0.32 - i * 0.32,
            0.14,
            0.115,
            0.115,
            0.02,
            go === i ? c : ['#4a120d', '#4a350d', '#0f3d22'][i],
            14,
            PI / 2,
          );
          b.box(D, 0, 0.45 - i * 0.32, 0.2, 0.26, 0.02, 0.18, '#16181a');
        });
        b.pop();
      };
      head(0, h - 0.62, arm - 0.3, PI / 2);
      head(0.0, 2.9, 0.22, PI / 2);
      b.pop();
    },
    bench(b, x, y, z, ry, color = '#8a6743') {
      const W = vm('wood', { macro: 0.15 });
      const M = steel({ rough: 0.6 });
      b.at(x, y, z, ry);
      for (let i = 0; i < 4; i++) b.box(W, 0, 0.45, -0.2 + i * 0.13, 1.7, 0.04, 0.11, color);
      for (let i = 0; i < 3; i++) b.box(W, 0, 0.62 + i * 0.14, -0.3 - i * 0.035, 1.7, 0.11, 0.035, color);
      for (const s of [-0.68, 0.68]) {
        b.bar(M, [s, 0, 0.18], [s, 0.44, 0.16], 0.025, '#2a2c2e');
        b.bar(M, [s, 0, -0.34], [s, 0.95, -0.4], 0.025, '#2a2c2e');
        b.bar(M, [s, 0.43, 0.2], [s, 0.43, -0.32], 0.025, '#2a2c2e');
        b.bar(M, [s, 0.66, 0.16], [s, 0.68, -0.34], 0.025, '#2a2c2e');
        b.bar(M, [s, 0.43, 0.18], [s, 0.66, 0.16], 0.025, '#2a2c2e');
      }
      b.pop();
    },
    bin(b, x, y, z, color = '#2c3b34') {
      const M = steel({ rough: 0.55 });
      b.cyl(M, x, y + 0.42, z, 0.24, 0.29, 0.84, color, 14);
      b.cyl(M, x, y + 0.88, z, 0.31, 0.3, 0.07, '#1d2422', 14);
      b.cyl(plain({ rough: 0.9 }), x, y + 0.925, z, 0.22, 0.22, 0.01, '#0b0c0c', 14);
    },
    tyre(b, x, y, z, rx = PI / 2, r = 0.33) {
      const g = shape('tyre', () => new THREE.TorusGeometry(0.72, 0.28, 10, 22));
      b.geo(plain({ rough: 0.9 }), g, '#191a1b', x, y, z, x * 5, rx, 0, r);
    },
    /** Chain-link fence along x, l long. */
    fence(b, x, y, z, ry, l = 6, h = 2.2) {
      const M = steel({ rough: 0.55 });
      const F = madeOnce('chain', () => {
        const t = cutout(
          64,
          64,
          (g) => {
            g.strokeStyle = '#9aa0a3';
            g.lineWidth = 5;
            g.beginPath();
            g.moveTo(-8, 24);
            g.lineTo(40, 72);
            g.moveTo(24, -8);
            g.lineTo(72, 40);
            g.moveTo(-8, 40);
            g.lineTo(40, -8);
            g.moveTo(24, 72);
            g.lineTo(72, 24);
            g.stroke();
          },
          [140, 146, 149],
        );
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        const m = new THREE.MeshStandardMaterial({
          map: t,
          alphaTest: 0.3,
          side: THREE.DoubleSide,
          roughness: 0.5,
          metalness: 0.5,
          vertexColors: true,
        });
        m.userData.noShadow = true;
        return patch(m);
      });
      b.at(x, y, z, ry);
      const n = Math.max(1, Math.round(l / 2.6));
      for (let i = 0; i <= n; i++)
        b.cyl(M, -l / 2 + (i / n) * l, h / 2, 0, 0.035, 0.035, h + 0.06, '#7b8184', 8);
      b.bar(M, [-l / 2, h, 0], [l / 2, h, 0], 0.025, '#7b8184');
      b.bar(M, [-l / 2, 0.06, 0], [l / 2, 0.06, 0], 0.02, '#7b8184');
      b.quad(F, [-l / 2, 0.05, 0], [l / 2, 0.05, 0], [l / 2, h, 0], [-l / 2, h, 0], null, [
        0,
        0,
        l / 0.16,
        h / 0.16,
      ]);
      b.pop();
    },
    /** Bricks, broken concrete and paper on the ground round a point. */
    rubble(b, x, y, z, r = 1.5, n = 14) {
      const K = vm('concrete', { macro: 0.1 });
      const B = vm('brick', { macro: 0.1 });
      const P = plain({ rough: 0.9 });
      for (let i = 0; i < n; i++) {
        const a = hash(i, Math.round(x * 13)) * 6.28;
        const d = Math.sqrt(hash(i, Math.round(z * 11))) * r;
        const X = x + Math.cos(a) * d;
        const Z = z + Math.sin(a) * d;
        const s = 0.08 + hash(i, 77) * 0.22 * (1 - d / r / 2);
        if (i % 4 === 3) b.box(P, X, y + 0.006, Z, 0.21, 0.004, 0.29, '#c9c4b4');
        else if (i % 3 === 1) {
          b.at(X, y + 0.04, Z, a * 3, hash(i, 4) * 0.5);
          b.box(B, 0, 0, 0, 0.21, 0.07, 0.1);
          b.pop();
        } else b.geo(K, rock(1 + (i % 4), 12), '#a8a49b', X, y - 0.02, Z, a, 0, 0, s * 1.6);
      }
    },
    powerPole(b, x, y, z, ry, h = 8) {
      const W = vm('wood', { macro: 0.2 });
      const M = steel({ rough: 0.6 });
      b.at(x, y, z, ry);
      b.cyl(W, 0, h / 2, 0, 0.16, 0.11, h, '#6d5742', 9);
      for (const [v, l] of [
        [h - 0.4, 2.2],
        [h - 1.2, 1.7],
      ]) {
        b.box(W, 0, v, 0, l, 0.12, 0.1, '#6d5742');
        for (const s of [-0.9, -0.4, 0.4, 0.9])
          b.cyl(plain({ rough: 0.2 }), (s * l) / 2, v + 0.13, 0, 0.045, 0.03, 0.14, '#6f8478', 8);
      }
      b.cyl(M, 0.32, h - 2, 0, 0.2, 0.2, 0.7, '#6f7477', 12);
      b.pop();
    },
  };
  const LINES = ['NORDLINE', 'OCEANA', 'PACIFICA', 'TRANSMAR', 'BLUE ANCHOR', 'KESTREL'];
  function decals() {
    return madeOnce('decals', () => {
      const t = cutout(
        1024,
        1024,
        (g, W) => {
          g.fillStyle = '#eeebe2';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          LINES.forEach((n, i) => {
            g.font = '900 104px Arial, sans-serif';
            g.fillText(n, W / 2, 68 + i * 128, W - 60);
          });
          g.font = '700 58px Arial, sans-serif';
          g.fillText('NLSU 482 017 6', W * 0.25, 832, W / 2 - 30);
          // chips and scratches in the paint
          g.globalCompositeOperation = 'destination-out';
          const r = rng(4);
          for (let i = 0; i < 900; i++) {
            g.globalAlpha = 0.9;
            g.fillRect(r() * W, r() * W, 1 + r() * 7, 1 + r() * 4);
          }
        },
        [238, 235, 226],
      );
      const m = new THREE.MeshStandardMaterial({
        map: t,
        alphaTest: 0.5,
        roughness: 0.6,
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      m.userData.noShadow = true;
      return patch(m);
    });
  }

  /* ================================ fire, smoke, glows ================================ */
  const NOISE3 = `
float h3( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float n3( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h3( i ), h3( i + vec2( 1, 0 ) ), f.x ), mix( h3( i + vec2( 0, 1 ) ), h3( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float f3( vec2 p ) { return n3( p ) * 0.55 + n3( p * 2.1 + 3.7 ) * 0.29 + n3( p * 4.3 + 9.1 ) * 0.16; }
`;
  /** Flames (or smoke) standing where you say, always turned to the camera: spots = [x, y, z, size][]. */
  function flames(spots, { smoke = false } = {}) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
    g.instanceCount = spots.length;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { t: U.time },
      vertexShader: `
attribute vec4 spot; varying vec2 vUv; varying float vS; varying float vD; uniform float t;
void main() {
  vUv = uv; vS = dot( spot.xyz, vec3( 1.7, 3.1, 2.3 ) );
  vec3 f = vec3( spot.xyz );
  vec3 to = cameraPosition - f; vec3 r = normalize( vec3( to.z, 0.0, - to.x ) );
  vec3 p = f + r * position.x * spot.w * ${smoke ? '( 1.2 + uv.y * 2.4 )' : '1.15'} + vec3( 0.0, position.y * spot.w * ${smoke ? '6.5' : '1.9'}, 0.0 );
  ${smoke ? 'p.xz += vec2( 0.9, 0.5 ) * uv.y * uv.y * spot.w * 2.2;' : ''}
  vec4 mv = viewMatrix * vec4( p, 1.0 ); vD = - mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `
varying vec2 vUv; varying float vS; varying float vD; uniform float t;
${NOISE3}
void main() {
  vec2 p = vUv; float x = p.x * 2.0 - 1.0;
  ${
    smoke
      ? `float n = f3( vec2( p.x * 2.2 + vS, p.y * 3.6 - t * 0.42 ) );
  float a = smoothstep( 1.0, 0.1, abs( x ) + ( n - 0.5 ) * 0.9 ) * smoothstep( 0.0, 0.1, p.y ) * smoothstep( 1.0, 0.35, p.y );
  a *= smoothstep( 0.3, 0.75, n + 0.12 ) * 0.62 * smoothstep( 140.0, 60.0, vD );
  gl_FragColor = vec4( mix( vec3( 0.03, 0.028, 0.026 ), vec3( 0.13, 0.125, 0.12 ), p.y + n * 0.3 ), a );`
      : `float n = f3( vec2( p.x * 3.0 + vS, p.y * 2.3 - t * 1.9 ) );
  float w = mix( 0.62, 0.08, pow( p.y, 0.8 ) );
  float d = abs( x + ( n - 0.5 ) * p.y * 1.3 ) / w;
  float a = smoothstep( 1.15, 0.0, d ) * smoothstep( 1.0, 0.25, p.y + ( n - 0.5 ) * 0.9 ) * smoothstep( 0.0, 0.06, p.y );
  float heat = a * ( 1.25 - p.y );
  vec3 c = mix( vec3( 1.0, 0.13, 0.012 ), vec3( 1.0, 0.5, 0.09 ), smoothstep( 0.15, 0.6, heat ) );
  c = mix( c, vec3( 1.0, 0.86, 0.5 ), smoothstep( 0.55, 1.05, heat ) );
  gl_FragColor = vec4( c * a * 2.1, a );`
  }
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
    });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.renderOrder = smoke ? 4 : 5;
    o.userData.flames = true;
    return o;
  }
  /** Worn white paint for lines on the ground, tinted by the vertices. */
  const linePaint = () =>
    madeOnce('linePaint', () => {
      // rubbed thin over the high stones of the road and dirtied by tyres, never cut out with hard edges
      const t = cutout(
        512,
        512,
        (g, W) => {
          const r = rng(9);
          g.fillStyle = 'rgba(214,211,201,.8)';
          g.fillRect(0, 0, W, W);
          for (let i = 0; i < 46; i++) {
            const x = r() * W;
            const y = r() * W;
            const R = 24 + r() * 80;
            const q = g.createRadialGradient(x, y, 0, x, y, R);
            q.addColorStop(0, `rgba(96,92,84,${0.06 + r() * 0.12})`);
            q.addColorStop(1, 'rgba(96,92,84,0)');
            g.fillStyle = q;
            g.fillRect(0, 0, W, W);
          }
          g.globalCompositeOperation = 'destination-out';
          for (let i = 0; i < 26; i++) {
            const x = r() * W;
            const y = r() * W;
            const R = 20 + r() * 60;
            const q = g.createRadialGradient(x, y, 0, x, y, R);
            q.addColorStop(0, `rgba(0,0,0,${0.1 + r() * 0.3})`);
            q.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = q;
            g.fillRect(0, 0, W, W);
          }
          g.fillStyle = '#000';
          for (let i = 0; i < 26000; i++) {
            g.globalAlpha = 0.12 + r() * 0.5;
            const s = 0.5 + r() * r() * 2;
            g.fillRect(r() * W, r() * W, s, s * (0.5 + r()));
          }
          g.lineCap = 'round';
          for (let i = 0; i < 7; i++) {
            g.globalAlpha = 0.35 + r() * 0.4;
            g.lineWidth = 0.6 + r() * 0.9;
            g.beginPath();
            let x = r() * W;
            let y = r() * W;
            g.moveTo(x, y);
            for (let k = 0; k < 16; k++) g.lineTo((x += (r() - 0.5) * 34), (y += (r() - 0.35) * 26));
            g.stroke();
          }
        },
        [214, 211, 201],
      );
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const m = new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        roughness: 0.55,
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      return patch(m, { world: 0 });
    });
  /** A painted line or box on the ground: centre, w along x, l along z, turned by ry. */
  function line(b, x, y, z, w, l, ry = 0, color = '#d9d6cc') {
    b.at(x, y, z, ry);
    const u = hash(Math.round(x * 7), Math.round(z * 7));
    b.quad(
      linePaint(),
      [-w / 2, 0, l / 2],
      [w / 2, 0, l / 2],
      [w / 2, 0, -l / 2],
      [-w / 2, 0, -l / 2],
      color,
      [u, u * 3, u + w / 2.2, u * 3 + l / 2.2],
    );
    b.pop();
  }
  /** A soft-edged sheet of one surface over another (dirt over grass, mud over stone).
      a(x, z) 0..1 says how thick it lies; only where it shows are there any triangles. */
  function cover(name, o, { x0, z0, x1, z1, step = 1.25, y = 0.012, a, color = '#ffffff' }) {
    const m = mat(name, { ...o, vc: true, transparent: true, opacity: 1 });
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
    const nx = Math.round((x1 - x0) / step) + 1;
    const nz = Math.round((z1 - z0) / step) + 1;
    const al = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) al[j * nx + i] = clamp(a(x0 + i * step, z0 + j * step));
    const id = new Int32Array(nx * nz).fill(-1);
    const pos = [];
    const col = [];
    const idx = [];
    const c = C(color);
    const at2 = (i, j) => {
      const k = j * nx + i;
      if (id[k] < 0) {
        id[k] = pos.length / 3;
        pos.push(x0 + i * step, y, z0 + j * step);
        col.push(c.r, c.g, c.b, al[k]);
      }
      return id[k];
    };
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i;
        if (al[k] + al[k + 1] + al[k + nx] + al[k + nx + 1] <= 0) continue;
        const A = at2(i, j);
        const B = at2(i + 1, j);
        const D = at2(i, j + 1);
        const E = at2(i + 1, j + 1);
        if ((i + j) % 2) idx.push(A, D, B, B, D, E);
        else idx.push(A, D, E, A, E, B);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
    const o2 = new THREE.Mesh(g, m);
    o2.receiveShadow = true;
    o2.renderOrder = -5;
    return o2;
  }
  /** Coiled razor wire along x, l long, h high (a see-through picture, two crossed sheets). */
  function razor(b, x, y, z, ry, l, h = 0.75) {
    const m = madeOnce('razor', () => {
      const t = cutout(
        256,
        128,
        (g, W, H) => {
          g.strokeStyle = '#a4a9ab';
          for (let i = -1; i < 9; i++) {
            const c = i * 32 + 16;
            g.lineWidth = 2.4;
            g.beginPath();
            g.ellipse(c + 10, H / 2, 30, H / 2 - 7, 0.12, 0, 7);
            g.stroke();
            g.lineWidth = 2;
            for (let k = 0; k < 14; k++) {
              const a = (k / 14) * 6.283;
              const X = c + 10 + Math.cos(a) * 30;
              const Y = H / 2 + Math.sin(a) * (H / 2 - 7);
              g.beginPath();
              g.moveTo(X - 4, Y - 3);
              g.lineTo(X + 4, Y + 3);
              g.stroke();
            }
          }
        },
        [150, 155, 157],
      );
      t.wrapS = THREE.RepeatWrapping;
      const q = new THREE.MeshStandardMaterial({
        map: t,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.4,
        metalness: 0.7,
        vertexColors: true,
      });
      q.userData.noShadow = true;
      return patch(q);
    });
    b.at(x, y, z, ry);
    for (const d of [-0.2, 0.2])
      b.quad(m, [-l / 2, 0, d], [l / 2, 0, d], [l / 2, h, -d * 0.4], [-l / 2, h, -d * 0.4], null, [
        0,
        0,
        l / (h * 2),
        1,
      ]);
    b.pop();
  }

  /** Soft halos round lamps: list = {x, y, z, r, color, power}. */
  function halos(list) {
    const g = new THREE.BufferGeometry();
    const pos = [];
    const col = [];
    const size = [];
    for (const l of list) {
      pos.push(l.x, l.y, l.z);
      const c = C(l.color || '#ffd9a4');
      const k = l.power ?? 0.5;
      col.push(c.r * k, c.g * k, c.b * k);
      size.push(l.r ?? 1.6);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { h: { value: 900 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 c; uniform float h;
void main() { c = color; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv;
  gl_PointSize = min( 512.0, size * h * projectionMatrix[1][1] / gl_Position.w ); c *= smoothstep( 0.4, 2.5, - mv.z ); }`,
      fragmentShader: `varying vec3 c;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; float a = max( 0.0, 1.0 - d ); a = a * a * a + 0.5 * smoothstep( 0.16, 0.0, d );
  gl_FragColor = vec4( c * a, a );
  #include <encodings_fragment>
}`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 6;
    p.onBeforeRender = (r) => {
      m.uniforms.h.value = r.domElement.height;
    };
    return p;
  }

  /** Rain, dust, embers or snow in the air round the camera, wherever it goes: one draw call. */
  function weather(kind, { n = LOW ? 260 : 700, box = 26, color, power = 1 } = {}) {
    const rain = kind === 'rain';
    const g = new THREE.BufferGeometry();
    const r = rng(12);
    const pos = [];
    const k = [];
    for (let i = 0; i < n; i++) {
      const p = [r() * box, r() * box, r() * box];
      const q = r();
      pos.push(...p);
      k.push(q, 0);
      if (rain) {
        pos.push(...p);
        k.push(q, 1);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('k', new THREE.Float32BufferAttribute(k, 2));
    const S2 = {
      rain: ['vec3( 1.1, - 15.0, 0.6 )', '#b9c6d2', 0.2, 0],
      dust: ['vec3( 0.25, - 0.06, 0.12 )', '#ffe9c4', 0.5, 0.022],
      embers: ['vec3( 0.5, 0.75, 0.3 )', '#ff8a3a', 1.2, 0.03],
      snow: ['vec3( 0.4, - 1.1, 0.25 )', '#ffffff', 0.85, 0.045],
      ash: ['vec3( 0.35, - 0.5, 0.2 )', '#b9b2aa', 0.5, 0.035],
    }[kind];
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: kind === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { t: U.time, c: { value: C(color || S2[1], power) }, h: { value: 900 } },
      vertexShader: `attribute vec2 k; uniform float t, h; varying float a;
void main() {
  float B = ${box.toFixed(1)};
  vec3 p = position + ${S2[0]} * t * ( 0.75 + k.x * 0.5 );
  ${rain ? '' : 'p += vec3( sin( t * 0.7 + k.x * 40.0 ), sin( t * 0.9 + k.x * 90.0 ), cos( t * 0.6 + k.x * 70.0 ) ) * 0.35;'}
  p = mod( p - cameraPosition, B ) - B * 0.5 + cameraPosition;
  a = smoothstep( B * 0.5, B * 0.3, distance( p, cameraPosition ) ) * smoothstep( ${rain ? '0.3, 1.2' : '1.2, 4.0'}, distance( p, cameraPosition ) );
  ${rain ? 'p -= vec3( 1.1, - 15.0, 0.6 ) * 0.03 * k.y;' : 'a *= 0.4 + 0.6 * k.x;'}
  a *= step( 0.02, p.y );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
  ${rain ? '' : `gl_PointSize = max( 1.5, ${S2[3].toFixed(3)} * h * projectionMatrix[1][1] / gl_Position.w * ( 0.6 + k.x ) );`}
}`,
      fragmentShader: `uniform vec3 c; varying float a;
void main() { float q = a * ${S2[2].toFixed(2)}; ${rain ? '' : 'q *= smoothstep( 0.5, 0.15, length( gl_PointCoord - 0.5 ) );'}
  gl_FragColor = vec4( c, q );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
    });
    const o = rain ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
    o.frustumCulled = false;
    o.renderOrder = 7;
    o.onBeforeRender = (q) => {
      m.uniforms.h.value = q.domElement.height;
    };
    return o;
  }

  /* ================================ sky ================================ */
  /**
   * The sky: a dome that is always infinitely far away.
   * o: top, mid, low (colours up the sky), ground, sun {dir [x,y,z], color, size, halo}, moon (draw it as a moon),
   * glow {dir [x,z], color, high}, clouds 0..1, cloud (lit colour), shade (their dark side), stars 0..1, gain.
   */
  function sky(o = {}) {
    const c = (h, d) => ({ value: C(h || d) });
    const sun = o.sun || {};
    const u = {
      t: U.time,
      top: c(o.top, '#2f64b0'),
      mid: c(o.mid, '#86b1de'),
      low: c(o.low, '#dfe9f0'),
      ground: c(o.ground, '#6f6a60'),
      sunD: { value: new THREE.Vector3(...(sun.dir || [0.4, 0.6, 0.3])).normalize() },
      sunC: { value: C(sun.color || '#fff2d8', sun.power ?? 1) },
      sunS: { value: new THREE.Vector3(Math.cos(sun.size ?? 0.02), sun.halo ?? 0.35, o.moon ? 1 : 0) },
      glowD: { value: new THREE.Vector3(o.glow?.dir?.[0] ?? 1, 0, o.glow?.dir?.[1] ?? 0).normalize() },
      glowC: { value: C(o.glow?.color || '#000000', o.glow?.power ?? 1) },
      glowH: { value: o.glow?.high ?? 0.25 },
      cl: { value: new THREE.Vector4(o.clouds ?? 0.4, o.cloudSize ?? 1, o.stars ?? 0, o.drift ?? 0.006) },
      clL: c(o.cloud, '#ffffff'),
      clD: c(o.shade, '#9aa6b4'),
      gain: { value: 1 },
    };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      uniforms: u,
      vertexShader: `varying vec3 d;
void main() { d = ( modelMatrix * vec4( position, 0.0 ) ).xyz; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * d, 1.0 ); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }`,
      fragmentShader: `varying vec3 d; uniform float t, glowH, gain; uniform vec3 top, mid, low, ground, sunD, sunC, sunS, glowD, glowC, clL, clD; uniform vec4 cl;
${NOISE3}
float cloudAt( vec2 p ) { float n = f3( p ) * 0.78 + n3( p * 9.7 + 4.1 ) * 0.14 + n3( p * 21.0 ) * 0.08; return smoothstep( 0.78 - cl.x * 0.55, 1.02 - cl.x * 0.42, n + 0.12 ); }
void main() {
  vec3 v = normalize( d ); float h = v.y;
  vec3 c = mix( low, mid, smoothstep( 0.0, 0.26, h ) ); c = mix( c, top, smoothstep( 0.16, 0.85, h ) );
  float az = max( 0.0, dot( normalize( vec3( v.x, 0.0001, v.z ) ), glowD ) );
  c += glowC * ( 0.25 + 0.75 * pow( az, 3.0 ) ) * exp( - max( h, 0.0 ) / glowH );
  float s = dot( v, sunD );
  c += sunC * sunS.y * ( pow( max( s, 0.0 ), 8.0 ) * 0.16 + pow( max( s, 0.0 ), 90.0 ) * 0.4 );
  if ( sunS.z < 0.5 ) c += sunC * ( pow( max( s, 0.0 ), 420.0 ) * 0.9 + pow( max( s, 0.0 ), 2600.0 ) * 5.0 );
  if ( cl.z > 0.0 && h > 0.0 ) {
    vec3 q = v * 210.0; vec3 i = floor( q ); float r = h3( i.xy + i.z * 17.3 );
    float st = smoothstep( 0.9975, 1.0, r ) * smoothstep( 0.62, 0.0, length( fract( q ) - 0.5 ) );
    c += vec3( 0.9, 0.95, 1.0 ) * st * cl.z * smoothstep( 0.03, 0.3, h ) * ( 0.6 + 0.4 * sin( t * 2.0 + r * 900.0 ) );
  }
  float disc = smoothstep( sunS.x - 0.00006, sunS.x + 0.00006, s );
  if ( sunS.z > 0.5 ) { vec3 a = normalize( cross( sunD, vec3( 0.0, 1.0, 0.0 ) ) ); vec2 m = vec2( dot( v, a ), dot( v, cross( a, sunD ) ) ) / sqrt( max( 1e-6, 1.0 - sunS.x * sunS.x ) );
    disc *= 0.62 + 0.38 * smoothstep( 0.35, 0.62, f3( m * 2.6 + 5.0 ) ); }
  c += sunC * disc * ( sunS.z > 0.5 ? 1.1 : 14.0 );
  if ( h > 0.005 && cl.x > 0.0 ) {
    vec2 p = v.xz / ( h + 0.16 ) * 1.15 * cl.y + vec2( 1.0, 0.35 ) * t * cl.w;
    float a = cloudAt( p );
    float lit = clamp( 0.62 + ( a - cloudAt( p + sunD.xz * 0.16 ) ) * 1.3, 0.0, 1.0 );
    vec3 k = mix( clD, clL, lit * ( 1.0 - a * 0.35 ) ) + sunC * pow( max( s, 0.0 ), 12.0 ) * 0.22 * ( 1.0 - a * 0.6 ) + glowC * exp( - h / glowH ) * 0.6 * pow( az, 2.0 );
    c = mix( c, k, a * smoothstep( 0.005, 0.16, h ) * 0.94 );
  }
  c = mix( c, ground, smoothstep( 0.0, -0.12, h ) );
  gl_FragColor = vec4( c * gain, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
    });
    const s = new THREE.Mesh(
      shape('dome', () => new THREE.SphereGeometry(1, 40, 24)),
      m,
    );
    s.frustumCulled = false;
    s.renderOrder = -1000;
    s.userData.sky = true;
    return s;
  }
  const envs = new Map();
  /** What shiny things reflect: made from a sky (and lit panels: [x, y, z, w, h, colour, power][]). */
  function env(renderer, dome, { gain = 1, panels = [], key = '' } = {}) {
    if (key && envs.has(key)) return envs.get(key);
    const scene = new THREE.Scene();
    const s = new THREE.Mesh(dome.geometry, dome.material);
    s.frustumCulled = false;
    scene.add(s);
    for (const [x, y, z, w, h, color, p = 1] of panels) {
      const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      m.color.copy(C(color, p));
      const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      q.position.set(x, y, z);
      q.lookAt(0, y * 0.4, 0);
      scene.add(q);
    }
    dome.material.uniforms.gain.value = gain;
    const pm = new THREE.PMREMGenerator(renderer);
    const t = pm.fromScene(scene, 0.012, 0.1, 100).texture;
    pm.dispose();
    dome.material.uniforms.gain.value = 1;
    if (key) envs.set(key, t);
    return t;
  }
  /** The sun or moon, its shadow kept sharp round one place: call follow(x, z) every frame. */
  function sunLight({
    dir = [0.5, 0.8, 0.3],
    color = '#ffffff',
    power = 1,
    span = 34,
    map = LOW ? 1024 : 2048,
    shadow = true,
  } = {}) {
    const l = new THREE.DirectionalLight(0xffffff, power);
    l.color.copy(C(color));
    const d = V(...dir).normalize();
    l.castShadow = shadow;
    l.shadow.mapSize.set(map, map);
    Object.assign(l.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 190 });
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.035;
    l.shadow.radius = 2.2;
    const right = V(0, 1, 0).cross(d).normalize();
    const up = V(0, 0, 0).crossVectors(d, right);
    const px = (span * 2) / map;
    l.follow = (x, z, y = 0) => {
      // move in whole shadow pixels, so edges do not crawl
      const p = V(x, y, z);
      const a = Math.round(p.dot(right) / px) * px - p.dot(right);
      const e = Math.round(p.dot(up) / px) * px - p.dot(up);
      p.addScaledVector(right, a).addScaledVector(up, e);
      l.target.position.copy(p);
      l.position.copy(p).addScaledVector(d, 95);
      l.target.updateMatrixWorld();
    };
    l.follow(0, 0);
    return l;
  }
  /** Every standard material under root gets the lamps' light. */
  function lit(root) {
    root.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (m && m.isMeshStandardMaterial) patch(m);
    });
    return root;
  }

  window.REAL = {
    LOW,
    U,
    C,
    rng,
    hash,
    noise: { cloud, grain, streak, blob, at },
    RECIPES,
    init(o) {
      Object.assign(cfg, o);
      return window.REAL;
    },
    /** Calls back when every photographed surface asked for so far has loaded. */
    ready: () => new Promise((ok) => (waiting ? waiters.push(ok) : ok())),
    tick(dt) {
      U.time.value += dt;
    },
    mat,
    vm,
    patch,
    lit,
    lamps,
    lampAt,
    scroll,
    governor,
    order,
    linked,
    breathe,
    canvas,
    cutout,
    Batch,
    shape,
    glowMat,
    decals,
    wall,
    building,
    awning,
    acUnit,
    waterTank,
    fireEscape,
    farCity,
    linePaint,
    line,
    cover,
    razor,
    sheet,
    STYLES,
    TREES,
    forest,
    grove,
    tufts,
    leafMat,
    thin,
    coverage: (m) => (cfg.msaa ? coverage(m) : m),
    softEdge,
    limb,
    card,
    rock,
    props,
    flames,
    halos,
    weather,
    water,
    sky,
    env,
    knit,
    sunLight,
  };
})();
