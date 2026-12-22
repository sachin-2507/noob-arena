/* Ways through the town for the bots: every spot an otter can walk, climb, hop or swim to, found once by spreading out
   from the square; and the shortest way from one to another. */
const NAV = (() => {
  const C = 1.25, // metres between two spots
    N = Math.floor((EDGE * 2 - 2) / C),
    O = -((N - 1) * C) / 2,
    JUMP = 1.35;
  const X = [],
    Y = [],
    Z = [];
  const first = new Int32Array(N * N).fill(-1), // the spots in a square, one over the other
    above = [];
  const ways = []; // eight neighbours a spot: which, or -1
  const toll = []; // and what it costs to go there
  const DIR = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  const cell = (v) => Math.round((v - O) / C);
  /** Where the feet would be at (x, z), coming from height y. */
  const stand = (x, z, y) => {
    const g = groundAt(x, z, y);
    return g < FLOAT && isWater(x, z) ? FLOAT : g;
  };
  /** Nothing solid in the way of an otter standing there. */
  function free(x, y, z, r = RAD * 0.97) {
    for (const b of near(x, z)) {
      if (b.off || y + 1.4 < b.min.y || b.max.y - y < 0.45) continue;
      const cx = clamp(x, b.min.x, b.max.x),
        cz = clamp(z, b.min.z, b.max.z);
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r && topOf(b, cx, cz) - y >= 0.45) return false;
    }
    return true;
  }
  function spot(i, j, y) {
    const k = j * N + i;
    for (let n = first[k]; n >= 0; n = above[n]) if (Math.abs(Y[n] - y) < 0.4) return n;
    const n = X.length;
    X.push(O + i * C);
    Y.push(y);
    Z.push(O + j * C);
    above.push(first[k]);
    first[k] = n;
    for (let d = 0; d < 8; d++) {
      ways.push(-1);
      toll.push(0);
    }
    return n;
  }
  function build() {
    if (X.length) return;
    const i0 = cell(FTN.x + 6),
      j0 = cell(FTN.z + 6);
    spot(i0, j0, stand(O + i0 * C, O + j0 * C, 1));
    // (the list grows while it is walked through)
    for (let n = 0; n < X.length; n++) {
      const [i, j, y] = [cell(X[n]), cell(Z[n]), Y[n]];
      for (let d = 0; d < 4; d++) {
        const [p, q] = [i + DIR[d][0], j + DIR[d][1]];
        if (p < 0 || q < 0 || p >= N || q >= N) continue;
        const [x, z] = [O + p * C, O + q * C];
        const [mx, mz] = [(x + X[n]) / 2, (z + Z[n]) / 2];
        const my = stand(mx, mz, y);
        let g = stand(x, z, my);
        let cost = 1;
        if (!free(mx, my, mz) || !free(x, g, z)) {
          // up onto it, or over it, with a jump
          g = stand(x, z, y + JUMP);
          if (g < y + 0.3 || !free(x, g, z) || !free(mx, Math.max(g, y), mz)) {
            // or down from it, landing a little way off its side
            const [u, v] = [p + DIR[d][0], q + DIR[d][1]];
            if (u < 0 || v < 0 || u >= N || v >= N) continue;
            const [a, b] = [O + u * C, O + v * C];
            g = stand(a, b, y);
            if (g > y - 0.3 || !free(x, y, z) || !free(a, y, b) || !free(a, g, b)) continue;
            ways[n * 8 + d] = spot(u, v, g);
            toll[n * 8 + d] = 3;
            continue;
          }
          cost = 3.5;
        } else if (g === FLOAT) cost = 1.6;
        else if (y - g > 2) cost = 2;
        const k = spot(p, q, g);
        ways[n * 8 + d] = k;
        toll[n * 8 + d] = cost;
      }
    }
    // cutting a corner only where both ways round it are open
    for (let n = 0; n < X.length; n++)
      for (let d = 0; d < 4; d++) {
        const [a, b] = [d, (d + 1) % 4];
        const [p, q] = [ways[n * 8 + a], ways[n * 8 + b]];
        if (p < 0 || q < 0 || toll[n * 8 + a] > 1.6 || toll[n * 8 + b] > 1.6) continue;
        const r = ways[p * 8 + b];
        if (r >= 0 && r === ways[q * 8 + a] && toll[p * 8 + b] <= 1.6 && toll[q * 8 + a] <= 1.6) {
          ways[n * 8 + 4 + d] = r;
          toll[n * 8 + 4 + d] = 1.42 * toll[p * 8 + b];
        }
      }
    cameBy = new Int32Array(X.length);
    dist = new Float32Array(X.length);
    seenAt = new Int32Array(X.length);
  }
  /** The spot nearest to p, no more than `far` squares off and about as high; -1 if there is none. */
  function spotAt(p, far = 2, tall = 1.3) {
    const [i, j] = [cell(p.x), cell(p.z)];
    let [best, bd] = [-1, 1e9];
    for (let r = 0; r <= far && best < 0; r++)
      for (let b = -r; b <= r; b++)
        for (let a = -r; a <= r; a++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const [u, v] = [i + a, j + b];
          if (u < 0 || v < 0 || u >= N || v >= N) continue;
          for (let n = first[v * N + u]; n >= 0; n = above[n]) {
            const h = Math.abs(Y[n] - p.y);
            const d = (X[n] - p.x) ** 2 + (Z[n] - p.z) ** 2 + h * h * 4;
            if (h < tall && d < bd) [best, bd] = [n, d];
          }
        }
    return best;
  }
  /** Can p (a crate, a bottle) be walked up to at all? */
  const reachable = (p) => spotAt(p) >= 0;

  let cameBy, dist, seenAt;
  let round = 0;
  const heap = [],
    key = [];
  function push(n, k) {
    let i = heap.length;
    heap.push(n);
    key.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (key[p] <= k) break;
      heap[i] = heap[p];
      key[i] = key[p];
      i = p;
    }
    heap[i] = n;
    key[i] = k;
  }
  function pop() {
    const top = heap[0];
    const n = heap.pop(),
      k = key.pop();
    const len = heap.length;
    if (len) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= len) break;
        if (c + 1 < len && key[c + 1] < key[c]) c++;
        if (key[c] >= k) break;
        heap[i] = heap[c];
        key[i] = key[c];
        i = c;
      }
      heap[i] = n;
      key[i] = k;
    }
    return top;
  }
  /** The way from a to b as a list of spots, or as far towards b as a short search gets. */
  function find(a, b, most = 5000) {
    round++;
    heap.length = key.length = 0;
    const left = (n) => Math.hypot(X[n] - X[b], Z[n] - Z[b]) / C + Math.abs(Y[n] - Y[b]) * 0.5;
    dist[a] = 0;
    seenAt[a] = round;
    cameBy[a] = -1;
    push(a, left(a));
    let [best, bl] = [a, left(a)];
    while (heap.length && most-- > 0) {
      const n = pop();
      if (n === b) {
        best = b;
        break;
      }
      const l = left(n);
      if (l < bl) [best, bl] = [n, l];
      for (let d = 0; d < 8; d++) {
        const m = ways[n * 8 + d];
        if (m < 0) continue;
        const t = dist[n] + toll[n * 8 + d];
        if (seenAt[m] === round && dist[m] <= t) continue;
        seenAt[m] = round;
        dist[m] = t;
        cameBy[m] = n;
        push(m, t + left(m) * 1.05);
      }
    }
    const list = [];
    for (let n = best; n >= 0; n = cameBy[n]) list.push(n);
    return list.reverse();
  }
  /** Is it open ground all the way from p to (x, z)? */
  function open(p, x, z, far = 26) {
    const [dx, dz] = [x - p.x, z - p.z];
    const l = Math.hypot(dx, dz);
    if (l > far) return false;
    const n = Math.ceil(l / 0.55);
    let y = p.y;
    for (let i = 1; i <= n; i++) {
      const [u, v] = [p.x + (dx * i) / n, p.z + (dz * i) / n];
      const g = stand(u, v, y);
      if (y - g > 2.5 || !free(u, g, v)) return false;
      y = g;
    }
    return true;
  }
  let searched = -1;
  /** Which way c should go to get to p (a direction in out), round whatever is between. */
  function toward(c, p, dt, out) {
    const W = (c.route ??= { list: [], i: 0, t: 0, to: new V3(0, 1e9, 0), look: 0, clear: false });
    W.t -= dt;
    if ((W.look -= dt) <= 0) {
      W.look = 0.22 + Math.random() * 0.1;
      W.clear = Math.abs(p.y - c.pos.y) < 1.6 && open(c.pos, p.x, p.z);
      if (W.clear) W.list.length = 0;
    }
    if (W.clear) return out.subVectors(p, c.pos).setY(0).normalize();
    const moved = Math.hypot(W.to.x - p.x, W.to.z - p.z) + Math.abs(W.to.y - p.y);
    if ((W.t <= 0 && (moved > 3 || W.i >= W.list.length)) || moved > 14) {
      // one search a frame for all of them
      if (searched !== time) {
        searched = time;
        const [a, b] = [spotAt(c.pos, 3, 2.2), spotAt(p, 3, 2.2)];
        W.to.copy(p);
        W.i = 0;
        W.t = 0.8 + Math.random() * 0.5;
        W.list = a >= 0 && b >= 0 ? find(a, b) : [];
      }
    }
    const L = W.list;
    // passed, or already nearer to the one after it
    while (W.i < L.length) {
      const n = L[W.i];
      const d = Math.hypot(X[n] - c.pos.x, Z[n] - c.pos.z);
      if (d < 0.62 && Math.abs(Y[n] - c.pos.y) < 1.1) W.i++;
      else break;
    }
    if (W.i >= L.length) return out.subVectors(p, c.pos).setY(0).normalize();
    // straight to the furthest of the next few that can be seen from here
    let to = L[W.i];
    if (W.look > 0.2)
      for (let k = Math.min(L.length - 1, W.i + 7); k > W.i; k--)
        if (Math.abs(Y[L[k]] - c.pos.y) < 1 && open(c.pos, X[L[k]], Z[L[k]], 12)) {
          W.i = k;
          to = L[k];
          break;
        }
    out.set(X[to] - c.pos.x, 0, Z[to] - c.pos.z);
    const d = out.length() || 1;
    // up onto something: a jump just before it
    if (Y[to] > c.pos.y + 0.45 && d < 1.5 && c.onGround && !free(X[to], c.pos.y, Z[to])) c.wantJump = true;
    return out.divideScalar(d);
  }
  return { build, reachable, spotAt, find, open, free, toward, X, Y, Z, ways };
})();
