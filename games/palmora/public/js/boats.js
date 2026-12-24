/* Palmora's boats, drawn from photographs of each kind: a deep-V sports boat with a cockpit let into its deck, a jet ski,
   and the marine unit's launch. (They were flat slabs with boxes stood on top.) A hull is a surface worked out from three
   lines, as a boat builder draws it: the keel, the chine where the bottom turns up into the side, and the sheer along the
   top; the side flares out over the bow, and the stem rakes forward. What each part is made of goes with its points
   (CAR_K and CAR_TRIM in cars.js), so a boat is a couple of meshes; the outboard swings on its bracket with the wheel.
   Left is +x (port, a red light), the bow +z; afloat, the water stands about 0.15 up */
'use strict';

const BTS_GEL = [0.17, 0], // polished gelcoat
  BTS_WHITE = 0xf1f3f3,
  BTS_VINYL = 0xe9e4d8;
const BTS_mir = (p) => [-p[0], p[1], p[2]];
const BTS_form = (B, hex, rows, p, o = {}) => BK_form(B, hex, rows, p, o);

/* the lines of a hull: L and W its size, k its proportions. side(u, v) runs from the stern (u 0) to the stem and from the
   chine (v 0) up to the sheer; bottom(u, v) from the keel out to the chine */
function BTS_lines(L, W, k) {
  const hw = W / 2,
    sx = CAR_cv([[0, 0.93], [0.3, 1], [0.55, 0.985], [0.75, 0.82], [0.9, 0.47], [1, 0.03]]), // prettier-ignore
    cx = CAR_cv([[0, 0.83], [0.35, 0.84], [0.6, 0.71], [0.8, 0.4], [0.93, 0.14], [1, 0.004]]), // prettier-ignore
    sy = CAR_cv(k.sheer),
    cy = CAR_cv(k.chine),
    ky = CAR_cv(k.keel),
    rk = k.rake, // how far the stem leans out, from the keel's end to the sheer's
    sheer = (u) => [hw * Math.max(0.01, sx(u)), sy(u), -L / 2 + u * L],
    chine = (u) => [hw * Math.max(0, cx(u)), cy(u), -L / 2 + u * (L - rk * 0.5)],
    keel = (u) => [0, ky(u), -L / 2 + u * (L - rk)];
  return {
    L,
    W,
    sheer,
    chine,
    keel,
    side: (u, v) => {
      const a = chine(u),
        b = sheer(u),
        // hollow under the bow, a touch full aft
        f = (sstep(0.35, 0.8, u) * 0.075 - 0.012) * W * Math.sin(Math.PI * v) * (1 - sstep(0.9, 1, u) * 0.75);
      return [Math.max(0, a[0] + (b[0] - a[0]) * v - f), a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v];
    },
    bottom: (u, v) => {
      const a = keel(u),
        b = chine(u);
      return CAR_mix(a, b, v);
    },
    // half its width at a given z and height, for what stands inside it
    wide: (z, y) => {
      let w = 0;
      for (let i = 0, a = clamp((z + L / 2) / L, 0, 1); i <= 12; i++) {
        // (a point of the side leans aft of its sheer: look a little further on for it)
        const v = i / 12,
          u = Math.min(1, a * (1 + ((1 - v) * rk * 0.5) / L)),
          p = [chine(u), sheer(u)],
          q = p[0][1] + (p[1][1] - p[0][1]) * v;
        if (q >= y || i === 12) {
          const f = (sstep(0.35, 0.8, u) * 0.075 - 0.012) * W * Math.sin(Math.PI * v);
          w = p[0][0] + (p[1][0] - p[0][0]) * v - f;
          break;
        }
      }
      return w;
    },
    // the sheer at a given z
    at: (z) => sheer(clamp((z + L / 2) / L, 0, 1)),
  };
}
// a sheet on both sides alike
function BTS_two(B, hex, S, o) {
  for (const s of [1, -1])
    BK_sheet(B, hex, s > 0 ? S : (u, v) => BTS_mir(S(u, v)), {
      ...o,
      out: typeof o.out === 'function' ? (p) => o.out(p, s) : [o.out[0] * s, o.out[1], o.out[2]],
    });
}
/* the shell: bottom, topsides in bands ([from, to, 'paint' or a colour]), transom, and the rubbing strake along the sheer */
function BTS_shell(T, P, H, bands, q, stern) {
  const nu = q > 1 ? 26 : 14;
  CAR_as(T, BTS_GEL);
  BTS_two(T, 0xdfe3e4, H.bottom, { nu, nv: 1, out: [0.4, -1, 0] });
  for (const [a, b, hex] of bands)
    BTS_two(hex === 'paint' ? P : T, hex === 'paint' ? 0xffffff : hex, H.side, {
      nu,
      nv: Math.max(1, Math.round((b - a) * (q > 1 ? 7 : 4))),
      v: [a, b],
      out: [1, 0.05, 0.05],
    });
  // the flat of the chine, which throws the spray down, and two strakes along the bottom
  if (q > 1)
    for (const s of [1, -1])
      for (const v of [0.96, 0.62, 0.34]) {
        const pts = [];
        // (stepped with the hull's own sections, so they lie on it, and sunk into it at the forward end)
        const end = v > 0.9 ? 20 : v > 0.5 ? 18 : 16;
        for (let i = 0; i <= end; i += 2) {
          const p = H.bottom(i / nu, v);
          pts.push([p[0] * s, p[1] - 0.004 + (i > end - 5 ? 0.012 * (i - end + 4) : 0), p[2]]);
        }
        BK_pipe(T, 0xe8ebec, pts, 0.017, { n: 5, sub: 1 });
      }
  // the transom: the hull's own section, closed
  const N = [0, 0, -1],
    a = H.keel(0),
    c = H.chine(0),
    row = (v) => H.side(0, v);
  CAR_quad(T, [a, c, [0, c[1], c[2]], BTS_mir(c)], [N, N, N, N], stern || 0xdfe3e4);
  // (the topsides' colours carried round it, unless it has one of its own)
  for (const [from, to, hex] of bands)
    for (let i = 0; i < 2; i++) {
      const p = row(from + ((to - from) * i) / 2),
        r = row(from + ((to - from) * (i + 1)) / 2),
        on = !stern && hex === 'paint';
      CAR_quad(on ? P : T, [p, r, BTS_mir(r), BTS_mir(p)], [N, N, N, N], stern || (on ? 0xffffff : hex));
    }
  // the rubber all round, with a bright bead let into it
  const line = [];
  for (let i = 0; i <= 14; i++) line.push(H.sheer(i / 14));
  const all = [...line.map((p) => [p[0] + 0.012, p[1] - 0.018, p[2]]), ...line.slice(0, -1).reverse().map((p) => [-p[0] - 0.012, p[1] - 0.018, p[2]])]; // prettier-ignore
  // (its ends turned in round the corners of the transom)
  const cut = line[0],
    tuck = (s) => [s * (cut[0] - 0.07), cut[1] - 0.018, cut[2] - 0.012];
  all.unshift(tuck(1));
  all.push(tuck(-1));
  CAR_as(T, CAR_K.rubber);
  BK_pipe(T, 0x1b1c1f, all, H.L > 5 ? 0.034 : 0.026, { n: 6, sub: q > 1 ? 2 : 1 });
  if (q > 1 && H.L > 5) {
    CAR_as(T, CAR_K.chrome);
    BK_pipe(T, 0xc3c8cd, all.map((p) => [p[0] + Math.sign(p[0]) * 0.03, p[1], p[2]]), 0.011, { n: 5, sub: 2 }); // prettier-ignore
  }
}
/* the deck of a boat with a cockpit let into it, from z0 (aft) to z1: the side decks (w wide), the liner down to the sole
   at yf, the after deck, and the foredeck with a crown to it */
function BTS_deck(T, H, z0, z1, w, yf, q) {
  const L = H.L,
    zs = -L / 2,
    U = (z) => (z + L / 2) / L,
    inn = (z) => {
      const p = H.at(z);
      return [p[0] - w, p[1] + 0.012, z];
    };
  CAR_as(T, BTS_GEL);
  // side decks, rolled over at the cockpit's edge
  BTS_two(T, BTS_WHITE, (u, v) => {
    const z = z0 - 0.03 + (z1 + 0.03 - z0) * u,
      a = H.at(z),
      b = inn(z);
    return v < 0.75
      ? CAR_mix(a, b, v / 0.75).map((x, i) => (i === 1 ? x + Math.sin((v / 0.75) * Math.PI) * 0.01 : x))
      : [b[0] - Math.sin((v - 0.75) * 2 * Math.PI) * 0.03, b[1] - (1 - Math.cos((v - 0.75) * 2 * Math.PI)) * 0.03, z];
  }, { nu: 10, nv: q > 1 ? 8 : 4, out: (p, s) => [-0.6 * s, 1, 0] }); // prettier-ignore
  // grey non-slip panels let into the side decks, a gap between one and the next
  CAR_as(T, CAR_K.cloth);
  const skid = Math.max(1, Math.round((z1 - z0) / 1.15));
  for (let i = 0; i < skid; i++)
    BTS_two(
      T,
      0xb9c0c3,
      (u, v) => {
        const z = z0 + ((z1 - z0) * (i + 0.04 + 0.92 * u)) / skid,
          p = CAR_mix(H.at(z), inn(z), 0.3 + 0.5 * v);
        return [p[0], p[1] + 0.013, z];
      },
      { nu: 3, nv: 2, out: [0, 1, 0] },
    );
  // the liner, padded along its upper half; it narrows towards the sole as the hull round it does
  const sole = (z) => Math.min(inn(z)[0] - 0.046, H.wide(z, yf) - 0.032),
    down = (v0, v1) => (u, v) => {
      const z = z0 + (z1 - z0) * u,
        b = inn(z),
        k = v0 + (v1 - v0) * v,
        y = b[1] - 0.018 + (yf - b[1] + 0.018) * k;
      return [Math.min(b[0] - 0.024 - 0.04 * k, H.wide(z, y) - 0.05), y, z];
    };
  BTS_two(T, 0xdcdedd, down(0.5, 1), { nu: 14, nv: 3, out: [-1, 0.2, 0] });
  CAR_as(T, CAR_K.leather);
  BTS_two(T, BTS_VINYL, (u, v) => {
    const p = down(0, 0.5)(u, v);
    p[0] -= Math.sin(v * Math.PI) * 0.035;
    return p;
  }, { nu: 14, nv: q > 1 ? 5 : 2, out: [-1, 0.2, 0] }); // prettier-ignore
  // the sole: planks of teak-coloured decking with dark seams
  CAR_as(T, CAR_K.poly);
  const n = q > 1 ? 15 : 1,
    m = 7,
    wd = sole((z0 + z1) / 2),
    up = [0, 1, 0],
    plank = (a, b, y, hex) => {
      for (let i = 0; i < m; i++) {
        const c = z0 + ((z1 - z0) * i) / m,
          d = z0 + ((z1 - z0) * (i + 1)) / m,
          x = (e, z) => clamp(e, -sole(z), sole(z));
        CAR_quad(T, [[x(a, c), y, c], [x(a, d), y, d], [x(b, d), y, d], [x(b, c), y, c]], [up, up, up, up], hex); // prettier-ignore
      }
    };
  plank(-3, 3, yf - 0.004, n > 1 ? 0x2b2723 : 0x8d6a47);
  if (n > 1)
    for (let i = 0; i < n; i++) {
      const a = -wd + (i / n) * wd * 2,
        k = 0.94 + 0.12 * W_hash(i * 7.3, L);
      plank(a + 0.006, a + (wd * 2) / n - 0.006, yf, new THREE.Color(0xa27a52).multiplyScalar(k).getHex());
    }
  // the cockpit's ends
  CAR_as(T, BTS_GEL);
  for (const [z, s, hex] of [
    [z1, -1, 0xd3d6d6],
    [z0, 1, 0xdcdedd],
  ]) {
    const N = [0, 0, s],
      f = down(0, 1),
      u = z === z1 ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const a = f(u, i / 4),
        b = f(u, (i + 1) / 4);
      CAR_quad(T, [a, b, BTS_mir(b), BTS_mir(a)], [N, N, N, N], hex);
    }
    const t = inn(z),
      b = f(u, 0);
    CAR_quad(T, [t, b, BTS_mir(b), BTS_mir(t)], [N, N, N, N], hex);
  }
  // the after deck
  BK_sheet(T, BTS_WHITE, (u, v) => {
    const z = zs + (z0 + 0.004 - zs) * u,
      p = H.at(z);
    return [p[0] * (1 - 2 * v), p[1] + 0.012 * Math.sin(v * Math.PI), z];
  }, { nu: 2, nv: 6, out: up }); // prettier-ignore
  // the foredeck, crowned, running out to nothing at the stem
  const fore = (u, v) => {
    const z = z1 + (L / 2 - z1) * u,
      p = H.sheer(U(z)),
      x = 1 - 2 * v,
      c = k0 * (1 - sstep(0.1, 1, u) * 0.8);
    return [p[0] * x, p[1] + c * (1 - x * x) * (1.25 - 0.25 * x * x), z];
  };
  const k0 = 0.11;
  BK_sheet(T, BTS_WHITE, fore, { nu: q > 1 ? 14 : 8, nv: q > 1 ? 14 : 8, out: up });
  // the bulkhead under it, carried up to the crown (the sea showed through the gap from the helm)
  const B = [0, 0, -1],
    foot = inn(z1)[1] - 0.03;
  for (let i = 0; i < 8; i++) {
    const p = fore(0, i / 8),
      r = fore(0, (i + 1) / 8);
    CAR_quad(T, [[p[0], foot, z1], [p[0], p[1], z1], [r[0], r[1], z1], [r[0], foot, z1]], [B, B, B, B], 0xdcdedd); // prettier-ignore
  }
  return { fore, inn };
}
// a mooring cleat, lying along the boat
function BTS_cleat(T, x, y, z, yaw = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (a, h) => [x + s * a, y + h, z + c * a];
  CAR_as(T, CAR_K.chrome);
  BK_pipe(T, 0xc8cdd2, [at(-0.11, 0.045), at(-0.05, 0.04), at(0.05, 0.04), at(0.11, 0.045)], 0.0095, { n: 6, sub: 1 }); // prettier-ignore
  for (const a of [-0.032, 0.032]) VH_cyl(T, 0xc0c5ca, 0.011, 0.016, 0.04, ...at(a, 0.02), 0, 0, 0, 7);
}
/* a bucket seat facing the bow, its cushion's top at y: a pedestal, a bolstered cushion and back in cream, their middles
   in the boat's colour, and piping */
function BTS_seat(T, P, x, y, z, yf, w = 0.52) {
  CAR_as(T, CAR_K.alu);
  BK_turn(T, 0xaeb4ba, [[0, 0.15], [0.02, 0.15], [0.03, 0.055], [y - yf - 0.14, 0.05]], BK_ax([x, yf, z - 0.02], [0, 1, 0]), 14); // prettier-ignore
  CAR_as(T, CAR_K.leather);
  BK_box(T, 0x26272a, w * 0.9, 0.05, 0.46, 0.02, x, y - 0.135, z);
  BK_box(T, BTS_VINYL, w, 0.13, 0.5, 0.05, x, y - 0.07, z + 0.01);
  BK_box(T, BTS_VINYL, w, 0.56, 0.12, 0.05, x, y + 0.26, z - 0.27, -0.16);
  for (const s of [-1, 1]) {
    // bolsters
    BK_box(T, BTS_VINYL, 0.085, 0.11, 0.48, 0.04, x + s * (w / 2 - 0.035), y - 0.01, z + 0.01);
    BK_box(T, BTS_VINYL, 0.085, 0.5, 0.13, 0.04, x + s * (w / 2 - 0.035), y + 0.27, z - 0.23, -0.16);
  }
  BK_box(P, 0xffffff, w - 0.17, 0.05, 0.4, 0.02, x, y - 0.018, z + 0.02);
  BK_box(P, 0xffffff, w - 0.17, 0.4, 0.05, 0.02, x, y + 0.27, z - 0.215, -0.16);
  // the back of the shell, with a grab bar
  CAR_as(T, CAR_K.poly);
  BK_box(T, 0x2a2c2f, w * 0.82, 0.44, 0.05, 0.02, x, y + 0.25, z - 0.34, -0.16);
}
/* an outboard, its pivot at the origin (y as in the boat): the cowl, taller than it is wide and raked back at the top, on
   its pan; the leg tapering down through the plate over the propeller to the gearcase, its skeg and three blades */
function BTS_motor(T, q) {
  const n = q > 1 ? 20 : 12,
    loft = (hex, rings, p, sub = 3) => {
      const g = BOD_loft(rings.slice().reverse(), { n, sub: q > 1 ? sub : 1, p }); // (from the top down: that way it faces outwards)
      VH_add(T, g, hex);
      g.dispose();
    };
  const Z = -0.3;
  CAR_as(T, [0.1, 0.15]);
  loft(0x15171b, [[0.6, 0.17, 0.25, 0.27, 0, Z], [0.63, 0.2, 0.29, 0.31, 0, Z], [0.8, 0.222, 0.315, 0.34, 0, Z], [1.0, 0.222, 0.305, 0.345, 0, Z - 0.005], [1.16, 0.2, 0.255, 0.33, 0, Z - 0.012], [1.27, 0.15, 0.17, 0.28, 0, Z - 0.02], [1.315, 0.09, 0.08, 0.19, 0, Z - 0.03], [1.325, 0.01, 0.01, 0.02, 0, Z - 0.05]], 2.7); // prettier-ignore
  // its bright flash, and the seam where it lifts off
  CAR_as(T, CAR_K.alu);
  loft(0xb4babf, [[0.84, 0.229, 0.321, 0.348, 0, Z], [0.872, 0.229, 0.321, 0.349, 0, Z]], 2.7, 1); // prettier-ignore
  loft(0x7d848b, [[0.885, 0.229, 0.32, 0.349, 0, Z], [0.893, 0.229, 0.32, 0.349, 0, Z]], 2.7, 1); // prettier-ignore
  CAR_as(T, CAR_K.poly);
  loft(
    0x0b0c0d,
    [
      [0.575, 0.15, 0.23, 0.25, 0, Z],
      [0.605, 0.188, 0.272, 0.292, 0, Z],
    ],
    2.7,
    1,
  );
  CAR_as(T, [0.4, 0.3]);
  loft(0x2a2d32, [[0.4, 0.1, 0.14, 0.17, 0, Z], [0.5, 0.15, 0.21, 0.24, 0, Z], [0.58, 0.186, 0.262, 0.285, 0, Z]], 2.6, 2); // prettier-ignore
  loft(0x25282c, [[-0.46, 0.045, 0.13, 0.12, 0, Z - 0.02], [-0.3, 0.05, 0.14, 0.16, 0, Z - 0.01], [0.0, 0.062, 0.13, 0.17, 0, Z], [0.42, 0.1, 0.14, 0.17, 0, Z]], 2.2, 2); // prettier-ignore
  BK_box(T, 0x25282c, 0.27, 0.022, 0.46, 0.01, 0, -0.27, Z - 0.07); // the plate
  BTS_form(T, 0x25282c, [[Z + 0.24, 0.012, -0.47, -0.5], [Z + 0.12, 0.05, -0.43, -0.54], [Z - 0.05, 0.062, -0.42, -0.55], [Z - 0.22, 0.05, -0.435, -0.535]], 2); // prettier-ignore
  BK_box(T, 0x25282c, 0.016, 0.2, 0.2, 0.006, 0, -0.62, Z - 0.02, 0.25); // the skeg
  // the clamp that holds it to the transom, and the tilt ram
  for (const s of [-1, 1]) BK_box(T, 0x1f2226, 0.045, 0.42, 0.13, 0.015, s * 0.1, 0.42, -0.06);
  CAR_as(T, CAR_K.chrome);
  VH_tube(T, 0xc3c8cd, 0.018, [0, 0.2, -0.05], [0, 0.48, -0.17]);
  // the propeller, stainless
  BK_turn(T, 0xb9bfc5, [[0, 0.048], [0.12, 0.045], [0.16, 0.02], [0.165, 0]], BK_ax([0, -0.485, Z - 0.22], [0, 0, -1]), 10); // prettier-ignore
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2,
      g = new THREE.SphereGeometry(1, 8, 5).scale(0.085, 0.012, 0.055).rotateZ(0.0).rotateX(0.55); // prettier-ignore
    g.translate(0.11, 0, 0)
      .rotateZ(a)
      .translate(0, -0.485, Z - 0.29);
    VH_add(T, g, 0xc3c9ce);
    g.dispose();
  }
}
/* a screen round a cockpit's front: rows of points from one side to the other along its foot and along its top, smoked
   acrylic in a bright frame */
function BTS_screen(T, G, foot, top, bars, q) {
  const S = BK_surf([foot, top]);
  BK_sheet(G, 0xffffff, S, { nu: 2, nv: q > 1 ? 24 : 12, out: (p) => [p[0] * 0.8, 0.3, 1], back: 0xffffff, th: 0.008 }); // prettier-ignore
  CAR_as(T, CAR_K.chrome);
  BK_pipe(T, 0xc6cbd0, top, 0.013, { n: 7, sub: 4 });
  BK_pipe(T, 0xb4bac0, foot, 0.012, { n: 6, sub: 4 });
  for (const v of bars) VH_tube(T, 0xc0c5ca, 0.011, S(0, v), S(1, v));
}
// the lights a boat shows after dark, as soft glows: [x, y, z, colour, facing]
function BTS_nav(G, list) {
  for (const [x, y, z, c, f] of list) VH_quad(G, c, 0.7, 0.7, x, y, z, f);
}
const BTS_RED = { r: 1, g: 0.08, b: 0.05 },
  BTS_GREEN = { r: 0.05, g: 1, b: 0.25 },
  BTS_LAMP = { r: 0.9, g: 0.9, b: 0.82 };

/* ---- the sports boat ---- */
function BTS_sport(K, q) {
  const { T, P, W: G, N } = K,
    L = 7,
    W = 2.4,
    yf = 0.34,
    z0 = -2.5,
    z1 = 0.98,
    H = BTS_lines(L, W, {
      sheer: [[0, 0.84], [0.35, 0.86], [0.7, 0.99], [1, 1.2]], // prettier-ignore
      chine: [[0, 0.1], [0.4, 0.11], [0.65, 0.2], [0.85, 0.44], [1, 0.8]], // prettier-ignore
      keel: [[0, -0.3], [0.5, -0.3], [0.72, -0.17], [0.88, 0.14], [1, 0.58]], // prettier-ignore
      rake: 0.75,
    });
  BTS_shell(T, P, H, [[0, 0.64, 'paint'], [0.64, 0.69, 0x1b1d21], [0.69, 1, BTS_WHITE]], q); // prettier-ignore
  const { fore } = BTS_deck(T, H, z0, z1, 0.2, yf, q);
  // the sun pad on the foredeck: three cushions with the deck's own curve, welted in the boat's colour
  const pad = (B, hex, v0, v1, u0, u1, off, rise) =>
    BK_sheet(B, hex, (u, v) => {
      const p = fore(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v),
        e = Math.min(1, Math.min(u, 1 - u) * 9) * Math.min(1, Math.min(v, 1 - v) * 6);
      return [p[0], p[1] + off + rise * Math.sqrt(e), p[2]];
    }, { nu: q > 1 ? 14 : 7, nv: q > 1 ? 8 : 4, out: [0, 1, 0] }); // prettier-ignore
  CAR_as(T, CAR_K.leather);
  for (const [a, b] of [[0.2, 0.395], [0.605, 0.8]]) pad(T, BTS_VINYL, a, b, 0.17, 0.58, -0.004, 0.055); // prettier-ignore
  pad(P, 0xffffff, 0.402, 0.598, 0.17, 0.62, -0.004, 0.05);
  // the anchor locker's lid, the bow eye, cleats and the stemhead fitting
  CAR_as(T, BTS_GEL);
  pad(T, 0xe2e6e7, 0.3, 0.7, 0.72, 0.88, -0.002, 0.012);
  CAR_as(T, CAR_K.chrome);
  {
    const e = H.side(1, 0.35);
    VH_tor(T, 0xc3c8cd, 0.03, 0.009, 0, e[1], e[2] + 0.02, 0, Math.PI / 2);
  }
  BK_box(T, 0xc6cbd0, 0.09, 0.03, 0.2, 0.012, 0, 1.225, L / 2 - 0.09);
  for (const s of [-1, 1]) {
    for (const z of [2.45, 0.3, -3.1]) {
      const p = H.at(z);
      BTS_cleat(T, s * (p[0] - 0.075), p[1] + 0.01, z, z > 2 ? -s * 0.45 : 0);
    }
    // the rail round the foredeck, on its stanchions
    const rail = [1.35, 1.75, 2.2, 2.65, 3.0, 3.22].map((z, i) => {
      const p = H.at(z);
      return [s * (p[0] - 0.05), p[1] + [0.02, 0.17, 0.2, 0.2, 0.19, 0.16][i], z];
    });
    CAR_as(T, CAR_K.chrome);
    BK_pipe(T, 0xc6cbd0, rail, 0.0125, { n: 7, sub: 3 });
    for (const i of [2, 4]) VH_tube(T, 0xc0c5ca, 0.01, [rail[i][0], rail[i][1] - 0.2, rail[i][2]], rail[i]);
    // a grab rail by each after seat, and a round vent and a cup holder on the side deck
    const a = H.at(-1.9);
    BK_pipe(T, 0xc6cbd0, [[s * (a[0] - 0.12), a[1] + 0.01, -2.15], [s * (a[0] - 0.12), a[1] + 0.06, -2.1], [s * (a[0] - 0.12), a[1] + 0.06, -1.7], [s * (a[0] - 0.12), a[1] + 0.01, -1.65]], 0.011, { n: 6, sub: 3 }); // prettier-ignore
    for (const z of [-0.75, -1.2]) {
      const p = H.at(z);
      BK_turn(T, (i) => (i > 1 ? 0x0c0d0e : 0xc3c8cd), [[0, 0.046], [0.006, 0.044], [0.006, 0.036], [-0.02, 0]], BK_ax([s * (p[0] - 0.1), p[1] + 0.012, z], [0, 1, 0]), 14); // prettier-ignore
    }
  }
  // the screen: from beside the seats, round in front of the dash
  const foot = [],
    top = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * 2 - 1,
      e = Math.abs(a) ** 2.4,
      z = 1.42 - 1.25 * e,
      p = H.at(z),
      x = Math.sin((a * Math.PI) / 2) * (p[0] - 0.13),
      u = (z - z1) / (L / 2 - z1),
      y = u > 0 ? fore(u, 0.5 - (x / p[0]) * 0.5)[1] : p[1] + 0.015;
    foot.push([-x, y, z]);
    top.push([-x * 0.93, 1.42 - 0.13 * Math.abs(a) ** 4, z - 0.42 + 0.12 * e]);
  }
  BTS_screen(T, G, foot, top, [0, 0.3, 0.7, 1], q);
  // the dash: a moulded cowl under the screen, with the helm to starboard (-x) and a locker to port
  CAR_as(T, CAR_K.poly);
  const dw = H.at(0.8)[0] - 0.24;
  BK_sheet(T, 0x2c2e32, [
    [[-dw, 1.0, 1.02], [0, 1.09, 1.12], [dw, 1.0, 1.02]],
    [[-dw, 1.03, 0.86], [0, 1.1, 0.9], [dw, 1.03, 0.86]],
    [[-dw, 1.0, 0.72], [0, 1.02, 0.78], [dw, 1.0, 0.72]],
    [[-dw, 0.84, 0.72], [0, 0.84, 0.8], [dw, 0.84, 0.72]],
  ], { nu: 8, nv: 10, out: [0, 0.6, -1] }); // prettier-ignore
  CAR_as(T, CAR_K.poly);
  BK_box(T, 0x1a1c1f, 0.62, 0.24, 0.12, 0.04, -0.45, 1.02, 0.72, 0.35);
  // the instruments: two big dials and three small, each in a bright ring, and a row of switches
  for (const [x, y, r] of [
    [-0.13, 0.045, 0.058],
    [0.13, 0.045, 0.058],
    [0, 0.06, 0.036],
    [-0.235, -0.05, 0.028],
    [0.235, -0.05, 0.028],
  ]) {
    // prettier-ignore
    const at = [-0.45 + x, 1.02 + y * 0.94 + 0.02, 0.655 + y * 0.34];
    CAR_as(T, CAR_K.chrome);
    BK_turn(T, 0xb9bec4, [[0, r], [0.012, r], [0.014, r - 0.006]], BK_ax(at, [0, 0.343, -0.94]), 18); // prettier-ignore
    CAR_as(T, CAR_K.gloss);
    BK_turn(T, 0xeceee9, [[0.011, r - 0.005], [0.0112, 0]], BK_ax(at, [0, 0.343, -0.94]), 18); // prettier-ignore
    CAR_as(T, CAR_K.poly);
    const f = x * 9 + 0.9;
    VH_tube(T, 0xc22a1c, 0.0025, [at[0], at[1] + 0.005, at[2] - 0.0125], [at[0] + Math.sin(f) * r * 0.75, at[1] + 0.005 + Math.cos(f) * r * 0.7, at[2] - 0.0125 + Math.cos(f) * r * 0.26]); // prettier-ignore
  }
  if (q > 1)
    for (let i = 0; i < 6; i++) BK_box(T, i === 4 ? 0xb02318 : 0x3a3d42, 0.022, 0.03, 0.014, 0.004, -0.6 + i * 0.06, 0.93, 0.625, 0.35); // prettier-ignore
  // the throttle, on the side by the driver's right hand
  CAR_as(T, CAR_K.poly);
  const tx = -(H.at(0.3)[0] - 0.29);
  BK_box(T, 0x202226, 0.07, 0.14, 0.2, 0.025, tx, 0.86, 0.32);
  CAR_as(T, CAR_K.chrome);
  BK_pipe(T, 0xc3c8cd, [[tx + 0.03, 0.88, 0.32], [tx + 0.05, 0.96, 0.33], [tx + 0.05, 1.06, 0.36]], 0.011, { n: 7, sub: 2 }); // prettier-ignore
  CAR_as(T, CAR_K.rubber);
  BK_box(T, 0x111214, 0.035, 0.045, 0.09, 0.016, tx + 0.05, 1.075, 0.365);
  // port side: the locker's lid and a grab handle
  CAR_as(T, CAR_K.poly);
  BK_box(T, 0x34373b, 0.42, 0.13, 0.03, 0.012, 0.47, 0.93, 0.722, 0.1);
  CAR_as(T, CAR_K.chrome);
  BK_pipe(T, 0xc6cbd0, [[0.3, 1.02, 0.7], [0.32, 1.035, 0.64], [0.62, 1.035, 0.64], [0.64, 1.02, 0.7]], 0.011, { n: 6, sub: 3 }); // prettier-ignore
  // seats: two buckets, and a bench across the stern with a sun pad behind it
  for (const x of [-0.46, 0.46]) BTS_seat(T, P, x, 0.8, 0.0, yf);
  const bw = H.at(-2.2)[0] - 0.27;
  CAR_as(T, BTS_GEL);
  BK_box(T, 0xdcdedd, bw * 2, 0.32, 0.5, 0.03, 0, yf + 0.16, -2.22);
  CAR_as(T, CAR_K.leather);
  for (let i = -1; i <= 1; i++) {
    const c = i ? T : P,
      w3 = (bw * 2) / 3;
    BK_box(c, i ? BTS_VINYL : 0xffffff, w3 - 0.012, 0.13, 0.52, 0.045, i * w3, yf + 0.38, -2.2);
    BK_box(c, i ? BTS_VINYL : 0xffffff, w3 - 0.012, 0.44, 0.13, 0.045, i * w3, yf + 0.62, -2.46, -0.14);
    // the pad over the after deck
    if (i) BK_box(T, BTS_VINYL, 0.62, 0.09, 0.74, 0.04, i * 0.55, 0.9, -2.93);
  }
  // the ski pole's eye and the white light on its staff
  CAR_as(T, CAR_K.chrome);
  VH_tube(T, 0xc6cbd0, 0.011, [0.86, 0.86, -3.25], [0.86, 1.62, -3.3]);
  CAR_as(T, CAR_K.lens);
  VH_cyl(T, 0xf4f4ea, 0.026, 0.026, 0.055, 0.86, 1.64, -3.302, 0, 0, 0, 10);
  // the two halves of the bow light
  VH_box(T, 0xd01818, 0.04, 0.045, 0.09, 0.024, 1.265, L / 2 - 0.1);
  VH_box(T, 0x12b050, 0.04, 0.045, 0.09, -0.024, 1.265, L / 2 - 0.1);
  BTS_nav(N, [[0.07, 1.265, L / 2 - 0.1, BTS_RED, 's'], [-0.07, 1.265, L / 2 - 0.1, BTS_GREEN, 's'], [0.86, 1.64, -3.34, BTS_LAMP, 'b'], [0.86, 1.64, -3.26, BTS_LAMP, 'f']]); // prettier-ignore
  // the bathing platforms each side of the engine, decked like the sole, and the ladder folded on one of them
  for (const s of [-1, 1]) {
    CAR_as(T, BTS_GEL);
    BK_box(T, 0xe9ecec, 0.62, 0.1, 0.52, 0.04, s * 0.68, 0.31, -L / 2 - 0.24);
    CAR_as(T, CAR_K.poly);
    for (let i = 0; i < 5; i++) BK_box(T, 0xa27a52, 0.1, 0.012, 0.42, 0.004, s * 0.68 + (i - 2) * 0.108, 0.364, -L / 2 - 0.25); // prettier-ignore
  }
  CAR_as(T, CAR_K.chrome);
  for (const x of [0.57, 0.8]) BK_pipe(T, 0xc6cbd0, [[x, 0.37, -L / 2 - 0.08], [x, 0.41, -L / 2 - 0.12], [x, 0.41, -L / 2 - 0.44], [x, 0.36, -L / 2 - 0.52]], 0.013, { n: 6, sub: 2 }); // prettier-ignore
  for (const z of [0.2, 0.36]) VH_tube(T, 0xc6cbd0, 0.012, [0.57, 0.41, -L / 2 - z], [0.8, 0.41, -L / 2 - z]);
  // the bracket the engine hangs from
  CAR_as(T, BTS_GEL);
  BK_box(T, 0xdfe3e4, 0.5, 0.4, 0.2, 0.05, 0, 0.42, -L / 2 - 0.05);
  K.motors = [[0, 0, -L / 2 - 0.16]];
  K.wheel = [-0.45, 1.05, 0.5];
  K.seat = { x: -0.46, y: 0.5, z: -0.02 };
}

/* ---- the marine unit's launch: the same kind of hull, longer, in white with a navy band and POLICE down each side; a
   console amidships under a hard top on four posts, which carries the lights, the radar and the aerials ---- */
function BTS_patrol(K, q) {
  const { T, P, W: G, N } = K,
    L = 8,
    W = 2.7,
    yf = 0.4,
    z0 = -3.1,
    z1 = 1.75,
    H = BTS_lines(L, W, {
      sheer: [[0, 0.94], [0.35, 0.96], [0.7, 1.12], [1, 1.4]], // prettier-ignore
      chine: [[0, 0.1], [0.4, 0.11], [0.65, 0.2], [0.85, 0.48], [1, 0.92]], // prettier-ignore
      keel: [[0, -0.34], [0.5, -0.34], [0.72, -0.2], [0.88, 0.14], [1, 0.66]], // prettier-ignore
      rake: 0.85,
    });
  BTS_shell(T, P, H, [[0, 0.68, BTS_WHITE], [0.68, 0.92, 'paint'], [0.92, 1, BTS_WHITE]], q); // prettier-ignore
  const { fore } = BTS_deck(T, H, z0, z1, 0.19, yf, q),
    STEEL = 0xc6cbd0,
    pipe = (pts, r = 0.02, sub = 3) => BK_pipe(T, STEEL, pts, r, { n: 7, sub });
  // non-slip panels on the foredeck, the towing post and the fairlead
  CAR_as(T, CAR_K.cloth);
  for (const [a, b] of [[0.14, 0.47], [0.53, 0.86]]) BK_sheet(T, 0x9aa1a6, (u, v) => { const p = fore(0.06 + 0.6 * u, a + (b - a) * v); return [p[0], p[1] + 0.004, p[2]]; }, { nu: 8, nv: 5, out: [0, 1, 0] }); // prettier-ignore
  CAR_as(T, CAR_K.chrome);
  const f0 = fore(0.8, 0.5);
  VH_cyl(T, STEEL, 0.035, 0.045, 0.2, 0, f0[1] + 0.1, f0[2], 0, 0, 0, 12);
  VH_tube(T, STEEL, 0.016, [-0.11, f0[1] + 0.14, f0[2]], [0.11, f0[1] + 0.14, f0[2]]);
  const eye = H.side(1, 0.35);
  VH_tor(T, STEEL, 0.034, 0.01, 0, eye[1], eye[2] + 0.02, 0, Math.PI / 2);
  // rails: round the bow, and along each side aft of it
  for (const s of [-1, 1]) {
    const at = (z, h, k = 0.06) => {
      const p = H.at(z);
      return [s * (p[0] - k), p[1] + h, z];
    };
    CAR_as(T, CAR_K.chrome);
    pipe([at(1.5, 0.02), at(1.75, 0.34), at(2.4, 0.42), at(3.0, 0.42), at(3.5, 0.4), at(3.78, 0.34, 0.02)], 0.0165); // prettier-ignore
    for (const z of [2.2, 2.9, 3.5]) VH_tube(T, STEEL, 0.013, at(z, 0), at(z, 0.41));
    pipe([at(-0.2, 0.02), at(-0.35, 0.26), at(-1.4, 0.28), at(-2.6, 0.28), at(-2.85, 0.02)], 0.016);
    VH_tube(T, STEEL, 0.013, at(-1.4, 0), at(-1.4, 0.28));
    for (const z of [3.05, 0.6, -3.45]) BTS_cleat(T, s * (H.at(z)[0] - 0.09), H.at(z)[1] + 0.01, z, z > 2 ? -s * 0.4 : 0); // prettier-ignore
    // fenders hung along the side
    CAR_as(T, CAR_K.rubber);
    for (const z of [0.95, -3.05]) {
      const p = H.at(z);
      BK_turn(T, 0x23262c, [[0, 0], [0.02, 0.05], [0.07, 0.085], [0.38, 0.085], [0.43, 0.05], [0.46, 0.018], [0.5, 0]], BK_ax([s * (p[0] + 0.11), p[1] - 0.5, z], [0, 1, 0]), 12); // prettier-ignore
      VH_tube(T, 0xe8e6de, 0.008, [s * (p[0] + 0.11), p[1] - 0.02, z], [s * (p[0] - 0.05), p[1] + 0.03, z]);
    }
  }
  // the console: a moulded box with a sloping dash, a screen on it, and its door
  CAR_as(T, BTS_GEL);
  BTS_form(T, 0xe6e9ea, [[1.32, 0.5, 0.95, yf], [1.18, 0.6, 1.2, yf], [0.85, 0.63, 1.34, yf], [0.62, 0.63, 1.3, yf], [0.55, 0.6, 1.24, yf]], 5); // prettier-ignore
  CAR_as(T, CAR_K.poly);
  BK_box(T, 0x1a1c1f, 1.16, 0.3, 0.06, 0.025, 0, 1.17, 0.56, 0.35);
  // a chart plotter, dials and switches
  CAR_as(T, CAR_K.gloss);
  BK_box(T, 0x0b1a24, 0.34, 0.2, 0.012, 0.006, 0.06, 1.185, 0.525, 0.35);
  BK_box(T, 0x1f6f86, 0.29, 0.155, 0.004, 0.002, 0.06, 1.187, 0.5185, 0.35);
  for (const x of [0.34, 0.47]) {
    CAR_as(T, CAR_K.chrome);
    BK_turn(T, 0xb9bec4, [[0, 0.05], [0.012, 0.05], [0.014, 0.044]], BK_ax([x, 1.19, 0.53], [0, 0.343, -0.94]), 16); // prettier-ignore
    CAR_as(T, CAR_K.gloss);
    BK_turn(T, 0xeceee9, [[0.011, 0.045], [0.0112, 0]], BK_ax([x, 1.19, 0.53], [0, 0.343, -0.94]), 16); // prettier-ignore
  }
  CAR_as(T, CAR_K.poly);
  BK_box(T, 0x202226, 0.1, 0.1, 0.12, 0.02, -0.12, 1.12, 0.51, 0.35);
  CAR_as(T, CAR_K.chrome);
  for (const s of [-1, 1])
    VH_tube(T, STEEL, 0.01, [-0.12 + s * 0.025, 1.15, 0.47], [-0.12 + s * 0.025, 1.27, 0.5]);
  const foot = [],
    top = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * 2 - 1,
      e = Math.abs(a) ** 3;
    foot.push([-Math.sin((a * Math.PI) / 2) * 0.62, 1.33 - e * 0.02, 1.0 - e * 0.36]);
    top.push([-Math.sin((a * Math.PI) / 2) * 0.6, 1.83, 0.82 - e * 0.32]);
  }
  BTS_screen(T, G, foot, top, [0, 1], q);
  // two seats at the helm and a locker aft of them; a bench across the stern
  for (const x of [-0.42, 0.42]) BTS_seat(T, P, x, yf + 0.5, -0.08, yf, 0.54);
  CAR_as(T, BTS_GEL);
  BK_box(T, 0xdfe2e3, 1.0, 0.42, 0.55, 0.04, 0, yf + 0.21, -1.05);
  const bw = H.at(-2.8)[0] - 0.26;
  BK_box(T, 0xdcdedd, bw * 2, 0.34, 0.46, 0.03, 0, yf + 0.17, -2.84);
  CAR_as(T, CAR_K.leather);
  BK_box(T, 0x2b2e34, 0.96, 0.08, 0.52, 0.035, 0, yf + 0.46, -1.05);
  BK_box(T, 0x2b2e34, bw * 2 - 0.02, 0.1, 0.46, 0.04, 0, yf + 0.39, -2.83);
  // the hard top: four raked posts with braces, a cambered white roof with a navy edge
  const yR = 2.52,
    z2 = -0.78,
    z3 = 1.05,
    xp = 0.8;
  CAR_as(T, CAR_K.chrome);
  for (const s of [-1, 1]) {
    pipe(
      [
        [s * xp, yf, z3 + 0.16],
        [s * xp, 1.4, z3 + 0.05],
        [s * xp, yR - 0.05, z3 - 0.1],
      ],
      0.026,
      2,
    );
    pipe(
      [
        [s * xp, yf, z2 - 0.14],
        [s * xp, 1.4, z2 - 0.05],
        [s * xp, yR - 0.05, z2 + 0.06],
      ],
      0.026,
      2,
    );
    pipe(
      [
        [s * xp, 1.42, z2 - 0.05],
        [s * xp, 1.42, z3 + 0.05],
      ],
      0.018,
      1,
    );
    pipe(
      [
        [s * xp, 2.1, z3 - 0.03],
        [s * xp, 2.3, z3 - 0.25],
        [s * xp, yR - 0.05, z3 - 0.5],
      ],
      0.018,
      2,
    );
  }
  CAR_as(T, BTS_GEL);
  BTS_form(T, 0xf1f3f4, [[z3 + 0.42, 0.7, yR + 0.02, yR - 0.02], [z3 + 0.34, 1.0, yR + 0.07, yR - 0.045], [0.2, 1.08, yR + 0.11, yR - 0.05], [z2 - 0.3, 1.03, yR + 0.07, yR - 0.045], [z2 - 0.4, 0.86, yR + 0.02, yR - 0.02]], 5); // prettier-ignore
  BTS_form(P, 0xffffff, [[z3 + 0.43, 0.71, yR + 0.012, yR - 0.03], [z3 + 0.345, 1.012, yR + 0.015, yR - 0.035], [0.2, 1.092, yR + 0.02, yR - 0.035], [z2 - 0.305, 1.042, yR + 0.015, yR - 0.035], [z2 - 0.41, 0.87, yR + 0.01, yR - 0.03]], 5); // prettier-ignore
  // on it: the radar's dome, a searchlight, two whips, the masthead light and the base of the light bar
  CAR_as(T, BTS_GEL);
  BK_turn(T, 0xf1f3f5, [[0, 0.2], [0.03, 0.27], [0.12, 0.28], [0.2, 0.23], [0.24, 0.12], [0.25, 0]], BK_ax([0, yR + 0.1, z2 + 0.12], [0, 1, 0]), 20); // prettier-ignore
  CAR_as(T, CAR_K.poly);
  for (const s of [-1, 1]) BK_pipe(T, 0x1d1f22, [[s * 0.8, yR + 0.05, z2 + 0.0], [s * 0.84, yR + 0.9, z2 - 0.08], [s * 0.92, yR + 1.75, z2 - 0.24]], [0.016, 0.009, 0.004], { n: 5, sub: 2 }); // prettier-ignore
  BK_box(T, 0x1d1f22, 1.36, 0.06, 0.28, 0.02, 0, yR + 0.13, z3 - 0.05);
  BK_turn(T, 0x26282c, [[0, 0.05], [0.03, 0.085], [0.17, 0.095], [0.18, 0.085]], BK_ax([0.72, yR + 0.2, z3 + 0.12], [0, 0, 1]), 14); // prettier-ignore
  CAR_as(T, CAR_K.lens);
  BK_turn(
    T,
    0xf2f3ea,
    [
      [0.175, 0.086],
      [0.18, 0],
    ],
    BK_ax([0.72, yR + 0.2, z3 + 0.12], [0, 0, 1]),
    14,
  );
  VH_cyl(T, 0xf4f4ea, 0.03, 0.03, 0.07, 0, yR + 0.4, z2 + 0.12, 0, 0, 0, 10);
  VH_box(T, 0xd01818, 0.05, 0.06, 0.12, 1.02, yR + 0.09, 0.62);
  VH_box(T, 0x12b050, 0.05, 0.06, 0.12, -1.02, yR + 0.09, 0.62);
  BTS_nav(N, [[1.06, yR + 0.1, 0.62, BTS_RED, 's'], [-1.06, yR + 0.1, 0.62, BTS_GREEN, 's'], [0, yR + 0.42, z2 + 0.06, BTS_LAMP, 'b'], [0, yR + 0.42, z2 + 0.18, BTS_LAMP, 'f']]); // prettier-ignore
  // brackets for the two engines
  CAR_as(T, BTS_GEL);
  BK_box(T, 0xdfe3e4, 1.5, 0.42, 0.22, 0.05, 0, 0.42, -L / 2 - 0.05);
  // the lettering, laid on the side's own curve
  const D = VH_geo(),
    U = VH_UV.police,
    nn = 10;
  for (const s of [1, -1])
    for (let i = 0; i < nn; i++) {
      const c = [
        [i, 0],
        [i + 1, 0],
        [i + 1, 1],
        [i, 1],
      ].map(([a, b]) => {
        // prettier-ignore
        const p = H.side(0.2 + 0.3 * (a / nn), 0.12 + 0.46 * b),
          t = s > 0 ? 1 - a / nn : a / nn; // (it reads from left to right on both sides)
        return [[s * (p[0] + 0.006), p[1], p[2]], [U[0] + (U[2] - U[0]) * t, U[1] + (U[3] - U[1]) * b]]; // prettier-ignore
      });
      const n = CAR_unit([s, -0.25, 0]);
      CAR_quad(D, c.map((e) => e[0]), [n, n, n, n], 0xffffff, c.map((e) => e[1])); // prettier-ignore
    }
  K.decal = VH_build(D);
  K.motors = [[-0.45, 0, -L / 2 - 0.16], [0.45, 0, -L / 2 - 0.16]]; // prettier-ignore
  K.wheel = [-0.42, 1.13, 0.4];
  K.seat = { x: -0.42, y: yf + 0.2, z: -0.1 };
  K.bar = [yR + 0.22, z3 - 0.05];
}

/* ---- the jet ski: a short hull with a rubber bumper round it, footwells each side of a long stepped saddle, the
   bonnet swept up to the handlebars, and the jet's nozzle at the stern ---- */
function BTS_ski(K, q) {
  const { T, P } = K,
    L = 3,
    W = 1.12,
    H = BTS_lines(L, W, {
      sheer: [[0, 0.33], [0.3, 0.35], [0.65, 0.45], [1, 0.58]], // prettier-ignore
      chine: [[0, 0.06], [0.4, 0.07], [0.65, 0.12], [0.85, 0.26], [1, 0.42]], // prettier-ignore
      keel: [[0, -0.16], [0.5, -0.17], [0.72, -0.1], [0.88, 0.06], [1, 0.3]], // prettier-ignore
      rake: 0.32,
    });
  BTS_shell(
    T,
    P,
    H,
    [
      [0, 0.4, 0x1d1f23],
      [0.4, 1, 'paint'],
    ],
    q,
    0x1d1f23,
  );
  const up = [0, 1, 0];
  // the gunwales: up from the bumper, over, and down into the footwells
  const fz = 0.42,
    rim = (z) => 0.09 * sstep(-1.35, -0.7, z) + 0.05;
  CAR_as(T, BTS_GEL);
  BTS_two(P, 0xffffff, (u, v) => {
    const z = -1.42 + (fz + 0.12 + 1.42) * u,
      p = H.at(z),
      r = rim(z);
    if (v < 0.5) return [p[0] - v * 0.08, p[1] + Math.sin(v * Math.PI) * r, z];
    const k = (v - 0.5) * 2;
    return [p[0] - 0.04 - Math.sin((k * Math.PI) / 2) * 0.075, p[1] + r - (1 - Math.cos((k * Math.PI) / 2)) * 0.05, z];
  }, { nu: 12, nv: 8, out: (p, s) => [s * (Math.abs(p[0]) > H.at(p[2])[0] - 0.05 ? 0.5 : -0.5), 1, 0] }); // prettier-ignore
  CAR_as(T, CAR_K.poly);
  BTS_two(T, 0x232529, (u, v) => {
    const z = -1.42 + (fz + 0.12 + 1.42) * u,
      p = H.at(z),
      y = p[1] + rim(z) - 0.05;
    return [p[0] - 0.115 - v * 0.03, y + (0.24 - y) * v, z];
  }, { nu: 8, nv: 1, out: [-1, 0.2, 0] }); // prettier-ignore
  // the wells' floors, ribbed for grip, and the boarding deck across the stern
  CAR_as(T, CAR_K.rubber);
  BK_sheet(T, 0x1a1b1e, (u, v) => {
    const z = -1.5 + 2.1 * u,
      p = H.at(z),
      k = 1 - sstep(0.02, 0.16, u);
    return [(p[0] - 0.12) * (1 - 2 * v), 0.24 + k * (p[1] - 0.24 + 0.02), z];
  }, { nu: 14, nv: 2, out: up }); // prettier-ignore
  if (q > 1) {
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) BK_box(T, 0x2c2e32, 0.17, 0.01, 0.022, 0.004, s * 0.32, 0.246, -0.9 + i * 0.13); // prettier-ignore
    for (let i = 0; i < 3; i++) BK_box(T, 0x2c2e32, 0.72, 0.012, 0.022, 0.004, 0, 0.352, -1.46 + i * 0.045);
  }
  // the deck round the bonnet, up to the stem
  BK_sheet(P, 0xffffff, (u, v) => {
    const z = fz + (L / 2 - fz) * u,
      p = H.at(z),
      x = 1 - 2 * v,
      e = Math.min(1, (1 - Math.abs(x)) * 6);
    return [p[0] * x, p[1] + (0.09 - 0.05 * u) * Math.sin((e * Math.PI) / 2) + 0.05 * (1 - x * x) * (1 - u), z];
  }, { nu: 12, nv: 16, out: up }); // prettier-ignore
  // the front ends of the footwells
  CAR_as(T, CAR_K.poly);
  for (const s of [-1, 1]) BK_box(T, 0x232529, 0.3, 0.26, 0.04, 0.012, s * 0.32, 0.36, fz + 0.02, -0.35);
  // the pedestal under the saddle and the bonnet, with dark cheeks and vents
  BTS_form(T, 0x25272b, [[0.5, 0.25, 0.7, 0.2], [0.2, 0.22, 0.68, 0.2], [-0.4, 0.2, 0.64, 0.2], [-0.95, 0.19, 0.66, 0.2], [-1.12, 0.17, 0.6, 0.26], [-1.17, 0.13, 0.5, 0.3]], 3.4); // prettier-ignore
  BTS_form(P, 0xffffff, [[1.36, 0.05, 0.6, 0.52], [1.24, 0.17, 0.665, 0.5], [1.0, 0.3, 0.76, 0.46], [0.72, 0.36, 0.86, 0.44], [0.48, 0.33, 0.93, 0.46], [0.34, 0.22, 0.95, 0.6], [0.28, 0.12, 0.93, 0.74]], 2.5, { n: 20 }); // prettier-ignore
  CAR_as(T, CAR_K.gloss);
  BTS_form(T, 0x141517, [[1.2, 0.05, 0.692, 0.6], [1.0, 0.13, 0.782, 0.68], [0.76, 0.17, 0.872, 0.76], [0.56, 0.15, 0.935, 0.84]], 2.6); // prettier-ignore
  for (const s of [-1, 1]) {
    CAR_as(T, CAR_K.poly);
    for (let i = 0; i < 3; i++) BK_box(T, 0x0d0e10, 0.02, 0.03, 0.13, 0.006, s * (0.338 - i * 0.004), 0.7 - i * 0.05, 0.66 - i * 0.03, 0.25, 0, s * 0.18); // prettier-ignore
    // the paint carried back along the pedestal, under the saddle
    BK_sheet(P, 0xffffff, (u, v) => {
      const z = 0.46 - 1.42 * u,
        k = clamp((0.5 - z) / 1.45, 0, 1),
        wd = z > 0.2 ? 0.22 + (z - 0.2) * 0.1 : z > -0.4 ? 0.2 + (z + 0.4) / 30 : 0.19 + (z + 0.95) / 55,
        mid = 0.45 - 0.02 * k,
        y = 0.61 - 0.02 * k - v * (0.15 - 0.09 * k);
      return [s * (wd * Math.pow(1 - Math.pow(Math.min(0.98, Math.abs(y - mid) / 0.225), 3.4), 1 / 3.4) + 0.007), y, z];
    }, { nu: 14, nv: 3, out: [s, 0, 0] }); // prettier-ignore
    // sponsons low on the hull
    BK_box(T, 0x17181b, 0.05, 0.05, 0.8, 0.02, s * 0.5, 0.1, -0.95);
    // mirrors, standing on the bonnet's shoulders
    BK_mirror(T, (k) => CAR_as(T, CAR_K[k]), [s * 0.24, 0.86, 0.62], [s * 0.33, 0.93, 0.6], [s * 0.4, 0.955, 0.56], { w: 0.075, h: 0.045 }); // prettier-ignore
  }
  // the saddle: the rider's part, and a step up to the passenger's
  CAR_as(T, CAR_K.leather);
  BTS_form(T, 0x1b1c1f, [[0.3, 0.09, 0.8, 0.62], [0.14, 0.13, 0.795, 0.62], [-0.2, 0.17, 0.775, 0.61], [-0.44, 0.185, 0.785, 0.61], [-0.54, 0.185, 0.85, 0.61], [-0.62, 0.183, 0.865, 0.61], [-0.98, 0.172, 0.87, 0.62], [-1.1, 0.15, 0.84, 0.64], [-1.14, 0.08, 0.77, 0.68]], 3, { n: 18 }); // prettier-ignore
  CAR_as(T, CAR_K.cloth);
  BTS_form(T, 0x5b5f66, [[0.12, 0.05, 0.8, 0.74], [-0.2, 0.11, 0.782, 0.72], [-0.42, 0.12, 0.79, 0.72], [-0.47, 0.1, 0.79, 0.74]], 3); // prettier-ignore
  // the grab bar round the back, a tow eye, and the nozzle
  CAR_as(T, CAR_K.poly);
  BK_pipe(T, 0x17181b, [[0.17, 0.72, -0.98], [0.16, 0.79, -1.16], [0, 0.8, -1.24], [-0.16, 0.79, -1.16], [-0.17, 0.72, -0.98]], 0.017, { n: 7, sub: 3 }); // prettier-ignore
  CAR_as(T, CAR_K.chrome);
  VH_tor(T, 0xc3c8cd, 0.022, 0.007, 0, 0.24, -L / 2 - 0.02, 0, 0);
  const eye = H.side(1, 0.3);
  VH_tor(T, 0xc3c8cd, 0.02, 0.007, 0, eye[1], eye[2] + 0.012, 0, Math.PI / 2);
  CAR_as(T, CAR_K.poly);
  BK_turn(T, (i) => (i > 1 ? 0x050505 : 0x1b1c1f), [[0, 0.085], [0.14, 0.066], [0.15, 0.058], [0.02, 0.05]], BK_ax([0, 0.03, -L / 2], [0, 0, -1]), 16); // prettier-ignore
  // the instrument pod, and a low screen before it
  BK_box(T, 0x141517, 0.17, 0.08, 0.09, 0.025, 0, 0.965, 0.44, 0.6);
  CAR_as(T, CAR_K.gloss);
  BK_box(T, 0x0d2230, 0.12, 0.055, 0.01, 0.004, 0, 0.985, 0.398, 0.6);
  BK_box(T, 0x3c93ab, 0.095, 0.036, 0.004, 0.002, 0, 0.987, 0.3925, 0.6);
  K.bars = [0, 0.9, 0.3];
  K.seat = { x: 0, y: 0.25, z: -0.2 };
}
// the handlebars, turning on their own stem: at the origin, leant back with it
function BTS_bars(T) {
  const as = (k) => CAR_as(T, CAR_K[k]);
  as('poly');
  BTS_form(
    T,
    0x17181b,
    [
      [0.06, 0.05, 0.1, -0.03],
      [0.0, 0.07, 0.125, -0.03],
      [-0.06, 0.055, 0.12, 0.02],
    ],
    2.8,
  );
  as('gloss');
  BK_pipe(T, 0x1b1c1f, [[-0.27, 0.12, -0.06], [-0.12, 0.1, 0.01], [0, 0.095, 0.015], [0.12, 0.1, 0.01], [0.27, 0.12, -0.06]], 0.013, { n: 8, sub: 3 }); // prettier-ignore
  as('leather');
  BK_box(T, 0x232529, 0.17, 0.05, 0.06, 0.022, 0, 0.12, 0.005);
  for (const s of [-1, 1]) BK_grip(T, as, s, [0.31, 0.125, -0.072]);
}

/* ---- each kind's shapes, made once and shared (they were rebuilt, and never freed, on every spawn). On Low the engine
   and the wheel are part of the boat, which then draws fewer pieces ---- */
function BOAT_geo(v) {
  const q = Q().env ? 2 : 1,
    key = 'boat|' + v.id + q;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const d = v.def,
    K = { T: CAR_kit(), P: CAR_kit(), W: CAR_kit(), N: VH_geo(), motors: [], wheel: null, bars: null },
    lv = BK_LV;
  BK_LV = q;
  (d.body === 'jetski' ? BTS_ski : d.police ? BTS_patrol : BTS_sport)(K, q);
  // a part that moves on its own, or (on Low) set into the boat where it stands
  const part = (fn, at) => {
    const B = q > 1 ? CAR_kit() : K.T,
      a = B.pos.length;
    fn(B);
    if (q > 1) return CAR_bake(B);
    for (let i = a; i < B.pos.length; i++) B.pos[i] += at[(i - a) % 3];
    return null;
  };
  const G = { seat: K.seat, motors: K.motors, wheelAt: K.wheel, bars: K.bars, bar: K.bar, decal: K.decal || null }; // prettier-ignore
  if (K.motors.length) {
    if (q > 1) G.motor = part((B) => BTS_motor(B, q), [0, 0, 0]);
    else for (const m of K.motors) part((B) => BTS_motor(B, q), m);
  }
  if (K.wheel) {
    if (q > 1) G.wheel = part((B) => CAR_helm(B, 0, 0, 0, 0, q), [0, 0, 0]);
    else CAR_helm(K.T, ...K.wheel, VH_WHEEL_TILT, q);
  }
  if (K.bars) G.grips = part(BTS_bars, K.bars);
  G.trim = CAR_bake(K.T);
  G.paint = CAR_bake(K.P);
  G.glass = K.W.pos.length ? CAR_bake(K.W) : null;
  G.nav = K.N.pos.length ? VH_build(K.N) : null;
  BK_LV = lv;
  return (GEO_CACHE[key] = G);
}
function buildBoat(v) {
  const d = v.def,
    G = BOAT_geo(v),
    paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.16, metalness: 0.12 });
  v.paint = paint;
  VH_mesh(v.vis, G.trim, CAR_TRIM, true);
  VH_mesh(v.vis, G.paint, paint, true);
  if (G.glass) VH_mesh(v.vis, G.glass, VH_MAT.airGlass);
  if (G.nav) {
    v.navGlow = VH_mesh(v.vis, G.nav, VH_MAT.glowNav);
    v.navGlow.visible = false;
  }
  if (G.decal) VH_mesh(v.vis, G.decal, VH_MAT.decal);
  // what turns with the wheel: the outboards on their brackets, the wheel itself, or the ski's bars
  v.helm = { motors: [], wheel: null, bars: null };
  if (G.motor)
    for (const m of G.motors) {
      const o = VH_mesh(v.vis, G.motor, CAR_TRIM, true);
      o.position.set(m[0], m[1], m[2]);
      v.helm.motors.push(o);
    }
  if (G.wheel) {
    v.helm.wheel = VH_mesh(v.vis, G.wheel, CAR_TRIM);
    v.helm.wheel.position.set(...G.wheelAt);
    v.helm.wheel.rotation.x = VH_WHEEL_TILT;
  }
  if (G.wheelAt) v.hold = { o: v.vis, c: G.wheelAt, r: 0.16 };
  if (G.bars) {
    const o = new THREE.Group();
    o.position.set(...G.bars);
    v.vis.add(o);
    if (G.grips) VH_mesh(o, G.grips, CAR_TRIM, true);
    if (G.grips) v.helm.bars = o;
    v.hold = { o, bar: [0.31, 0.125, -0.072] };
  }
  if (G.bar)
    // the light bar's lit halves, parts of their own that flash with the siren
    v.lightbar = [VMAT.red, VMAT.blue].map((m, i) =>
      part(v.vis, BOX, m, i ? -0.34 : 0.34, G.bar[0], G.bar[1], 0.62, 0.12, 0.25),
    );
  v.seat = { ...G.seat };
  v.radius = d.wid / 2;
  v.half = d.len / 2 - d.wid / 2;
}
// every frame, from updateBoat (vehicles.js)
function BTS_steer(v) {
  const h = v.helm,
    s = clamp(v.steer || 0, -1, 1);
  if (!h) return;
  for (const m of h.motors) m.rotation.y = -s * 0.42;
  if (h.wheel) h.wheel.rotation.z = -s * 0.9;
  if (h.bars) h.bars.rotation.y = s * 0.42;
}

/* ---- the wake: as each boat runs, a ribbon is laid on the water behind it, as wide as its waves have spread by then.
   What shows on it is worked out from how old each stretch is: the churn behind the screw, white at first over
   milky green water full of bubbles, then breaking up; and the two arms of the V, which last longer. The noise is
   fixed to the sea, so the foam lies where it was made. The sheets of water a planing hull throws off its sides
   are part of the same mesh, which is one draw for every boat, and none when nothing moves ---- */
const WKE_T = MOBILE ? 3 : 5, // boats with a wake at once
  WKE_S = 40, // stretches to each
  WKE_X = [-1.12, -0.86, -0.5, 0, 0.5, 0.86, 1.12],
  WKE_H = 9, // points along each sheet of spray
  WKE_V = WKE_T * (WKE_S * 7 + WKE_H * 2 * 3),
  WKE_LIFE = 7;
const WKE = {
  list: [],
  live: false,
  pos: new Float32Array(WKE_V * 3),
  dat: new Float32Array(WKE_V * 4), // metres from the middle, half the width, age, strength (below 0: spray)
  lit: { value: new THREE.Color(1, 1, 1) },
};
const WKE_MESH = (() => {
  const g = new THREE.BufferGeometry(),
    idx = [];
  const grid = (at, nu, nv) => {
    for (let i = 0; i < nu - 1; i++)
      for (let j = 0; j < nv - 1; j++) {
        const a = at + i * nv + j;
        idx.push(a, a + nv, a + 1, a + 1, a + nv, a + nv + 1);
      }
  };
  for (let t = 0; t < WKE_T; t++) {
    const at = t * (WKE_S * 7 + WKE_H * 6);
    grid(at, WKE_S, 7);
    grid(at + WKE_S * 7, WKE_H, 3);
    grid(at + WKE_S * 7 + WKE_H * 3, WKE_H, 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(WKE.pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aWk', new THREE.BufferAttribute(WKE.dat, 4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const mt = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  mt.onBeforeCompile = (sh) => {
    sh.uniforms.fxNoise = FX_WATER_U.fxNoise;
    sh.uniforms.fxTime = FX_WATER_U.fxTime;
    sh.uniforms.wkLit = WKE.lit;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aWk; varying vec4 vWk; varying vec2 vWp;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWk = aWk; vWp = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vWk; varying vec2 vWp; uniform sampler2D fxNoise; uniform float fxTime; uniform vec3 wkLit;',
      )
      .replace(
        '#include <map_fragment>',
        `{
          float n2 = texture2D(fxNoise, vWp * 0.37).g, n3 = texture2D(fxNoise, vWp * 1.3 + 0.37).r;
          vec3 col; float al;
          if (vWk.w < 0.0) {
            // a sheet of spray: streaks torn along it, thinning towards its edge (vWk.y) and its end (vWk.z)
            vec2 q = vec2(vWk.x * 0.22 + vWk.y * 0.25, vWk.y * 0.45);
            float st = texture2D(fxNoise, q).g * 0.4 + texture2D(fxNoise, q * vec2(3.1, 2.3) + 0.4).r * 0.35 + texture2D(fxNoise, q * vec2(9.0, 6.0)).g * 0.25;
            st = clamp((st - 0.5) * 3.0 + 0.5, 0.0, 1.0);
            float f = -vWk.w * (1.0 - 0.75 * vWk.y) * smoothstep(0.0, 0.25, vWk.z) * (1.0 - smoothstep(0.55, 1.0, vWk.z));
            al = smoothstep(0.0, 0.5, f * 1.25 - (1.0 - st)) * 0.8 + f * 0.16;
            col = vec3(0.74 + 0.24 * st);
          } else {
            float n = texture2D(fxNoise, vWp * 0.085).r * 0.22 + n2 * 0.32 + n3 * 0.26 + texture2D(fxNoise, vWp * 3.7 + 0.11).g * 0.2;
            n = clamp((n - 0.5) * 3.0 + 0.5, 0.0, 1.0);
            float x = abs(vWk.x), hw = vWk.y, age = vWk.z, cw = min(hw, 0.75 + 0.55 * age);
            float churn = (1.0 - smoothstep(cw * 0.35, cw * 1.25, x)) * (0.2 * exp(-age * 5.0) + 0.8 * exp(-age * 0.42));
            float k = (x - hw * 0.92) / (0.28 + 0.16 * age);
            float arm = exp(-k * k) * exp(-age * 0.36) * 0.78;
            float lace = 0.5 * exp(-age * 0.6) * (1.0 - smoothstep(0.75, 0.98, x / hw));
            float f = max(max(churn, arm), lace) * vWk.w;
            float foam = smoothstep(0.0, 0.34, f * 1.12 - (1.0 - n));
            float milk = max(churn, lace * 0.7) * vWk.w * 0.6;
            al = max(foam * 0.93, milk);
            col = mix(vec3(0.36, 0.68, 0.72), vec3(0.7, 0.75, 0.78) + vec3(0.27, 0.23, 0.2) * smoothstep(0.35, 0.65, n3 * 0.6 + n2 * 0.4), foam / max(al, 0.001) * step(0.001, al));
            al *= 1.0 - smoothstep(${(WKE_LIFE * 0.7).toFixed(1)}, ${WKE_LIFE.toFixed(1)}, age);
          }
          diffuseColor = vec4(clamp(col, 0.0, 1.0) * wkLit, al);
        }`,
      );
  };
  mt.customProgramCacheKey = () => 'wake-2';
  const m = new THREE.Mesh(g, mt);
  m.frustumCulled = false;
  m.renderOrder = 2;
  m.visible = false;
  scene.add(m);
  return m;
})();
// a boat's side of it, from updateBoat: x, z where it is, sh, ch the way it points, plane how far up on its lines
function BTS_wake(v, dt, sh, ch, plane, inW) {
  const d = v.def,
    sp = v.speed,
    ski = d.body === 'jetski',
    x = v.pos.x - sh * (d.len * 0.5 - 0.25),
    z = v.pos.z - ch * (d.len * 0.5 - 0.25);
  if (sp > 1.2 && inW) {
    let w = v.wakeR;
    if (!w || !WKE.list.includes(w)) {
      if (WKE.list.length >= WKE_T) {
        // the furthest one gives way to a nearer one
        const me = playerXYZ(),
          far = (q) => (q.x - me.x) ** 2 + (q.z - me.z) ** 2;
        let k = 0;
        WKE.list.forEach((q, i) => far(q) > far(WKE.list[k]) && (k = i));
        if (far(WKE.list[k]) <= far({ x, z })) return;
        WKE.list.splice(k, 1);
      }
      w = v.wakeR = { v, pts: [], x, z, plane: 0, d: 0 };
      WKE.list.push(w);
    }
    const out = Math.min(6.5, sp * 0.3),
      cut = { x, z, rx: ch, rz: -sh, t: 0, hw: d.wid * 0.42, out, k: Math.min(1, sp / 9) * (ski ? 0.92 : 1) },
      P = w.pts;
    // the newest cut stays at the stern until the boat has left it far enough behind
    if (P.length > 1 && Math.hypot(P[1].x - x, P[1].z - z) < Math.max(0.9, sp * 0.11)) P[0] = cut;
    else P.unshift(cut);
    if (P.length > WKE_S) P.pop();
    w.x = x;
    w.z = z;
  }
  if (v.wakeR) {
    v.wakeR.plane = inW ? plane : 0;
    v.wakeR.d += sp * dt;
  }
  if (sp < 3 || !inW) return;
  // what flies: fine drops and a haze over the churn, and off the chines
  if (Math.random() < dt * 34 * (0.35 + plane))
    emit('fleck', x + rand(-0.4, 0.4), WATER_Y + 0.15, z + rand(-0.4, 0.4), v.vel.x * 0.35 + rand(-1, 1), 1.6 + plane * 2.6, v.vel.z * 0.35 + rand(-1, 1), 2); // prettier-ignore
  if (Math.random() < dt * 22 * plane)
    emit('spume', x - sh * 0.8, WATER_Y + 0.25, z - ch * 0.8, v.vel.x * 0.3, 1.2 + plane, v.vel.z * 0.3, 1);
  if (plane > 0.35)
    for (const s of [-1, 1])
      if (Math.random() < dt * 20 * plane) {
        const a = rand(-0.25, 0.12) * d.len;
        emit('fleck', v.pos.x + sh * a + s * ch * d.wid * 0.6, WATER_Y + 0.15, v.pos.z + ch * a - s * sh * d.wid * 0.6, v.vel.x * 0.55 + s * ch * 3, 1.8, v.vel.z * 0.55 - s * sh * 3, 1); // prettier-ignore
      }
  // the jet ski's plume, from the nozzle
  if (ski && v.ctl.thr > 0.4 && Math.random() < dt * 40)
    emit('plume', x - sh * 0.4, WATER_Y + 0.2, z - ch * 0.4, v.vel.x * 0.45 - sh, 3.6 + plane * 2.6, v.vel.z * 0.45 - ch, 1); // prettier-ignore
}
// once a frame (vehicles.js): older, wider, and written out for the card
function WKE_update(dt) {
  if (!WKE.list.length) {
    WKE_MESH.visible = false;
    return;
  }
  const { pos, dat } = WKE,
    y = WATER_Y + 0.05;
  dat.fill(0);
  let i = 0;
  const put = (x, h, z, a, b, c, k) => {
    pos[i * 3] = x;
    pos[i * 3 + 1] = h;
    pos[i * 3 + 2] = z;
    dat[i * 4] = a;
    dat[i * 4 + 1] = b;
    dat[i * 4 + 2] = c;
    dat[i * 4 + 3] = k;
    i++;
  };
  for (const w of WKE.list) for (const p of w.pts) p.t += dt;
  for (const w of WKE.list) while (w.pts.length && w.pts[w.pts.length - 1].t > WKE_LIFE) w.pts.pop();
  WKE.list = WKE.list.filter((w) => w.pts.length > 1 || (w.v.speed > 1.2 && VEHICLES.includes(w.v)));
  WKE.list.forEach((w, n) => {
    i = n * (WKE_S * 7 + WKE_H * 6);
    const P = w.pts,
      last = P[P.length - 1];
    for (let s = 0; s < WKE_S; s++) {
      const p = P[s] || last,
        hw = p.hw + (p.out * (1 - Math.exp(-0.9 * p.t))) / 0.9,
        k = P[s] && s < P.length - 1 ? p.k : 0;
      for (const e of WKE_X) put(p.x + p.rx * hw * e, y, p.z + p.rz * hw * e, hw * e, hw, p.t, k);
    }
    // the sheets off its sides, along the chine from a little ahead of amidships to the stern
    const v = w.v,
      d = v.def,
      on = VEHICLES.includes(v) && !v.dead ? sstep(0.15, 0.6, w.plane) : 0,
      sh = Math.sin(v.h),
      ch = Math.cos(v.h);
    for (const s of [-1, 1])
      for (let a = 0; a < WKE_H; a++) {
        const u = a / (WKE_H - 1),
          l = d.len * (0.2 - 0.72 * u),
          b = d.wid * (0.34 + 0.12 * Math.min(1, u * 3)),
          o = on * d.wid * (0.12 + 0.5 * u),
          h = on * d.wid * 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.08));
        for (let j = 0; j < 3; j++) {
          const f = j / 2,
            q = b + o * f;
          put(v.pos.x + sh * l + s * ch * q, y + h * Math.sin((f * Math.PI) / 1.7), v.pos.z + ch * l - s * sh * q, l + w.d * 0.5, f, u, on ? -on : -0.0001); // prettier-ignore
        }
      }
  });
  WKE_MESH.visible = WKE.list.length > 0;
  // as bright as what lights it: white by day, a dim grey-blue after dark
  WKE.lit.value.setRGB(1, 1, 1).lerp(WKE_NIGHT, NIGHTF);
  const g = WKE_MESH.geometry;
  g.attributes.position.needsUpdate = g.attributes.aWk.needsUpdate = true;
  g.setDrawRange(0, WKE.list.length * ((WKE_S - 1) * 6 * 6 + (WKE_H - 1) * 2 * 6 * 2));
}
const WKE_NIGHT = new THREE.Color(0.07, 0.085, 0.115);
