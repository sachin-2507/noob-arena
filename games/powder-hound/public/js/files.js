// Reads the packed files made by bake/ (see pack() in bake/lib.mjs): a JSON head, then lists of numbers.
const TYPES = { Float32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Int8Array };

function unstep(bytes, T, n, k) {
  const a = new T(n);
  const size = T.BYTES_PER_ELEMENT;
  for (let i = 0; i < n; i++) {
    let z = 0;
    for (let b = 0; b < size; b++) z |= bytes[b * n + i] << (8 * b);
    a[i] = ((z >>> 1) ^ -(z & 1)) + (i < k ? 0 : a[i - k]);
  }
  return a;
}

/** The lists in a packed file, by name: { data, ...what else the head says }. */
export function unpack(buffer) {
  const len = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)));
  const out = {};
  for (const h of head) {
    const T = TYPES[h.type];
    const at = 4 + len + h.at;
    out[h.key] = {
      ...h,
      data: h.step
        ? unstep(new Uint8Array(buffer, at, h.n * T.BYTES_PER_ELEMENT), T, h.n, h.step)
        : new T(buffer.slice(at, at + h.n * T.BYTES_PER_ELEMENT)),
    };
  }
  return out;
}

/** Downloads a packed file and opens it. */
export async function load(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const raw = await r.arrayBuffer();
  const h = new Uint8Array(raw, 0, 2);
  // (a server may already have undone the gzip)
  if (h[0] !== 0x1f || h[1] !== 0x8b) return unpack(raw);
  const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return unpack(await new Response(s).arrayBuffer());
}
