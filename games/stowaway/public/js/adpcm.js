// Voices made small: four bits a sample (IMA ADPCM), every piece whole in itself, so a lost one is only a short gap.
// Pure, so the tests can import it.
export const RATE = 16000;
export const FRAME = 960; // 60 ms
const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]; // prettier-ignore
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
const clip = (v, a, b) => (v < a ? a : v > b ? b : v);

function step(s, code) {
  const q = STEPS[s.i];
  let d = q >> 3;
  if (code & 4) d += q;
  if (code & 2) d += q >> 1;
  if (code & 1) d += q >> 2;
  s.p = clip(code & 8 ? s.p - d : s.p + d, -32768, 32767);
  s.i = clip(s.i + MOVE[code & 7], 0, 88);
}
/** Float samples (-1..1) to bytes: 4 of header, then two samples a byte. state.i carries on from piece to piece. */
export function encode(pcm, state) {
  const out = new Uint8Array(4 + (pcm.length >> 1));
  const s = { p: Math.round(clip(pcm[0], -1, 1) * 32767), i: state.i || 0 };
  out[0] = s.p & 255;
  out[1] = (s.p >> 8) & 255;
  out[2] = s.i;
  out[3] = 1; // the kind of piece
  for (let n = 0; n < pcm.length; n++) {
    let d = Math.round(clip(pcm[n], -1, 1) * 32767) - s.p;
    let code = 0;
    if (d < 0) {
      code = 8;
      d = -d;
    }
    let q = STEPS[s.i];
    if (d >= q) {
      code |= 4;
      d -= q;
    }
    q >>= 1;
    if (d >= q) {
      code |= 2;
      d -= q;
    }
    q >>= 1;
    if (d >= q) code |= 1;
    step(s, code);
    out[4 + (n >> 1)] |= n & 1 ? code << 4 : code;
  }
  state.i = s.i;
  return out;
}
export function decode(bytes) {
  if (bytes.length < 6 || bytes[3] !== 1) return null;
  const s = { p: ((bytes[0] | (bytes[1] << 8)) << 16) >> 16, i: Math.min(88, bytes[2]) };
  const out = new Float32Array((bytes.length - 4) * 2);
  for (let n = 0; n < out.length; n++) {
    step(s, (bytes[4 + (n >> 1)] >> (n & 1 ? 4 : 0)) & 15);
    out[n] = s.p / 32768;
  }
  return out;
}
