// Numbers that look like nature: the same seed always gives the same mountain. No graphics in here, so the tests,
// the bake scripts and the game all share it.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Moves a towards b; `rate` per second, the same at any frame rate. */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

/** A row of random numbers, 0..1, the same row for the same seed. */
export function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gradient noise in two and three dimensions, about -1..1. */
export function makeNoise(seed) {
  const r = rng(seed);
  const P = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const GX = new Float32Array(256);
  const GY = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    GX[i] = Math.cos(a) * 1.5;
    GY[i] = Math.sin(a) * 1.5;
  }
  const n2 = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const X = xi & 255;
    const Y = yi & 255;
    const a = P[P[X] + Y];
    const b = P[P[X + 1] + Y];
    const c = P[P[X] + Y + 1];
    const d = P[P[X + 1] + Y + 1];
    const g0 = GX[a] * fx + GY[a] * fy;
    const g1 = GX[b] * (fx - 1) + GY[b] * fy;
    const g2 = GX[c] * fx + GY[c] * (fy - 1);
    const g3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const m = g0 + (g1 - g0) * u;
    return m + (g2 + (g3 - g2) * u - m) * v;
  };
  const grad = (h, x, y, z) => {
    switch (h & 15) {
      case 0:
        return x + y;
      case 1:
        return y - x;
      case 2:
        return x - y;
      case 3:
        return -x - y;
      case 4:
        return x + z;
      case 5:
        return z - x;
      case 6:
        return x - z;
      case 7:
        return -x - z;
      case 8:
        return y + z;
      case 9:
        return z - y;
      case 10:
        return y - z;
      case 11:
        return -y - z;
      case 12:
        return x + y;
      case 13:
        return z - y;
      case 14:
        return y - x;
      default:
        return -y - z;
    }
  };
  const n3 = (x, y, z) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const fx = x - xi;
    const fy = y - yi;
    const fz = z - zi;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const X = xi & 255;
    const Y = yi & 255;
    const Z = zi & 255;
    const A = P[X] + Y;
    const B = P[X + 1] + Y;
    const AA = P[A & 255] + Z;
    const AB = P[(A + 1) & 255] + Z;
    const BA = P[B & 255] + Z;
    const BB = P[(B + 1) & 255] + Z;
    const L = (a, b, t) => a + (b - a) * t;
    return L(
      L(
        L(grad(P[AA], fx, fy, fz), grad(P[BA], fx - 1, fy, fz), u),
        L(grad(P[AB], fx, fy - 1, fz), grad(P[BB], fx - 1, fy - 1, fz), u),
        v,
      ),
      L(
        L(grad(P[AA + 1], fx, fy, fz - 1), grad(P[BA + 1], fx - 1, fy, fz - 1), u),
        L(grad(P[AB + 1], fx, fy - 1, fz - 1), grad(P[BB + 1], fx - 1, fy - 1, fz - 1), u),
        v,
      ),
      w,
    );
  };
  return {
    n2,
    n3,
    /** Clouds: octaves of noise, each half as strong and twice as fine. */
    fbm2(x, y, oct, gain = 0.5, lac = 2.03) {
      let a = 1;
      let s = 0;
      let t = 0;
      for (let i = 0; i < oct; i++) {
        s += a * n2(x, y);
        t += a;
        a *= gain;
        x = x * lac + 17.13;
        y = y * lac + 9.71;
      }
      return s / t;
    },
    fbm3(x, y, z, oct, gain = 0.5, lac = 2.03) {
      let a = 1;
      let s = 0;
      let t = 0;
      for (let i = 0; i < oct; i++) {
        s += a * n3(x, y, z);
        t += a;
        a *= gain;
        x = x * lac + 17.13;
        y = y * lac + 9.71;
        z = z * lac + 5.37;
      }
      return s / t;
    },
    /** Ridges: sharp crests with valleys between them, 0..1. */
    ridge2(x, y, oct, gain = 0.5, lac = 2.07) {
      let a = 0.5;
      let s = 0;
      let w = 1;
      for (let i = 0; i < oct; i++) {
        let n = 1 - Math.abs(n2(x, y));
        n *= n * w;
        w = clamp(n * 1.8);
        s += n * a;
        a *= gain;
        const x0 = x;
        x = (x * 0.8 - y * 0.6) * lac + 13.7;
        y = (x0 * 0.6 + y * 0.8) * lac + 4.1;
      }
      return s;
    },
  };
}
