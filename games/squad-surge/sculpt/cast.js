/* The four heroes: what each wears. Metres, facing +z, right half (see heroes.js). */
/* global HEROES, SCULPT, REAL */
window.CAST = (() => {
  const { poly, zig, both, lim, and, or, hairline, strands, fog, step, mix, clamp, smax, smin } = HEROES;
  const at = [0, 1.697, 0.012];
  const len = Math.hypot;
  const armOf = (F) => (x, y, z) => {
    const [dx, l, dz] = F.onArm(x, y, z);
    return { dx, l, dz, arm: x > 0.15 && l > -0.12 && dx > -0.09 && (l > 0.02 || dx > -0.02) };
  };
  /** How wide the head is at a height v and a depth w. */
  const wide = (sk, v, w) => {
    let u = 0.15;
    for (let i = 0; i < 12; i++) u -= sk(u, at[1] + v, at[2] + w);
    return u;
  };
  /** Hard armour of the shoulder goes half with the arm, half with the chest. */
  const SHOULDER = { upR: 0.55, chest: 0.45 };
  const mid = (y) => (y > 1.26 ? { chest: 1 } : y > 1.1 ? { spine: 1 } : { hips: 1 });

  /* ================================ Volt: a sprinter in a thin racing suit ================================ */
  const volt = () => {
    const [BLUE, DEEP, STEEL, DARK] = ['#1b4fb4', '#123a86', '#aab4c0', '#12161d'];
    const H = 0.095;
    const bolt = poly([
      [0.018, 0.056],
      [-0.034, -0.006],
      [-0.004, -0.004],
      [-0.02, -0.06],
      [0.036, 0.012],
      [0.006, 0.01],
    ]);
    return HEROES.hero({
      sw: 0.2,
      hip: H,
      m: 0.95,
      head: { body: 'm', hair: 'bald', skin: 2 },
      look(q, L, F) {
        const { dx, l, dz } = armOf(F)(q.x, q.y, q.z);
        Object.assign(L, { c: BLUE, rough: 0.52, metal: 0.05, kind: 'cloth' });
        const arm = step(0.0, 0.05, l) * step(0.17, 0.2, q.x);
        const leg = step(0.93, 0.87, q.y) * (1 - arm);
        // the dark of the sides, of the inside of the arms and legs, and of the gloves
        const inside = smax(-0.014 - dx - 0.35 * Math.abs(dz), l - 0.525, 0.01);
        const side = q.x - (0.085 + 0.045 * step(1.12, 1.34, q.y)) - 0.014 * step(0.02, -0.02, q.z);
        const thigh = -0.016 - (q.x - H) - 0.2 * Math.max(0, q.z);
        L.panel = mix(mix(smax(side, q.y - 1.49, 0.01), thigh, leg), inside, arm);
        const rib = q.y - 1.075 - 0.25 * q.x;
        L.seam = mix(both(L.panel, mix(rib, -0.03, leg)), both(inside, l - 0.525), arm);
        if (arm > 0.5)
          Object.assign(L, { trace: dz - zig(l, 0.1, 0.012), run: -and(lim(l, 0.09, 0.33), 0.012 - dx) });
        if (leg > 0.5) {
          L.trace = q.z - 0.004 - zig(q.y, 0.12, 0.017);
          L.run = -and(lim(q.y, 0.56, 0.86), 0.022 - (q.x - H));
        }
      },
      plates(F) {
        const A = armOf(F);
        const S = F.S;
        const paint = (more) => (q, L) => {
          Object.assign(L, { c: BLUE, rough: 0.3, metal: 0.45, wear: 0.4 });
          if (more) more(q, L);
        };
        return [
          {
            // chest
            h: (x, y) => 0.013 + 0.005 * step(0.0, 0.05, x) - 0.004 * step(1.4, 1.47, y),
            where: (x, y, z) =>
              and(
                1.245 - 0.42 * Math.max(0, x - 0.03) - y,
                y - 1.468 + 0.32 * x,
                -0.02 - z,
                F.off(x, y, z, 0.078),
              ),
            box: [[0.24], [1.12, 1.5], [-0.05, 0.2]],
            look: paint((q, L) => {
              const v = q.y - 1.262 - 0.55 * q.x;
              L.panel = -v - 0.0;
              L.c = BLUE;
              L.seam = v;
              L.trace = v - 0.014;
              L.run = q.x - 0.055;
            }),
          },
          {
            // back
            h: 0.012,
            where: (x, y, z) => and(1.2 + 0.3 * x - y, y - 1.47 + 0.25 * x, z + 0.028, F.off(x, y, z, 0.078)),
            box: [[0.24], [1.15, 1.5], [-0.2, 0.0]],
            look: paint((q, L) => {
              L.panel = q.x - 0.1;
              L.seam = q.x - 0.1;
            }),
          },
          {
            // the conduit down the spine
            h: (x, y) => 0.022 + 0.004 * Math.cos((y - 1.2) * 130),
            where: (x, y, z) => and(x - 0.026, lim(y, 1.1, 1.45), z + 0.02),
            box: [[0.05], [1.07, 1.48], [-0.21, -0.02]],
            cell: 0.006,
            look: (q, L) => Object.assign(L, { c: '#5a626c', rough: 0.34, metal: 0.85, trace: q.X, run: 1 }),
          },
          {
            // shoulders
            h: 0.012,
            on: SHOULDER,
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return and(l - 0.088 - 0.5 * dx, -0.052 - l, -0.012 - dx + 0.12 * Math.abs(dz), 0.142 - x);
            },
            box: [[0.33], [1.32, 1.56], [-0.13, 0.13]],
            look: paint((q, L) => {
              const { dx, l } = A(q.x, q.y, q.z);
              L.panel = l - 0.062 - 0.5 * dx;
              L.seam = L.panel;
            }),
          },
          {
            // gauntlets, drawn out to a point over the elbow
            h: (x, y, z) => 0.012 + 0.008 * step(0.44, 0.36, A(x, y, z).l),
            on: { foR: 1 },
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return x < 0.2
                ? 0.1
                : and(0.372 - 0.075 * step(-0.01, 0.045, dx - 0.4 * Math.abs(dz)) - l, l - 0.512);
            },
            box: [[0.52], [0.93, 1.24], [-0.09, 0.09]],
            look: paint((q, L) => {
              const { dx, l, dz } = A(q.x, q.y, q.z);
              L.panel = -0.014 - dx;
              L.seam = both(l - 0.49, L.panel);
              L.trace = dz;
              L.run = -and(-dx, lim(l, 0.35, 0.475));
            }),
          },
          {
            // belt
            h: 0.011,
            on: { hips: 1 },
            where: (x, y) => and(lim(y, 0.985 - 0.02 * step(0.05, 0, x), 1.022), x - 0.25),
            box: [[0.21], [0.94, 1.05], [-0.18, 0.18]],
            look: (q, L) => {
              Object.assign(L, { c: '#3b424c', rough: 0.38, metal: 0.8 });
              L.seam = 0.008 * Math.sin((q.x + 0.02) * 125);
              if (q.x < 0.03 && q.nz > 0.3)
                Object.assign(L, { c: STEEL, seam: -1, glow: 0.008 - Math.abs(q.y - 1.0) - 0.35 * q.x });
            },
          },
          {
            // knees
            h: 0.014,
            on: { thR: 0.4, knR: 0.6 },
            where: (x, y, z) => and(len((x - H) * 1.1, (y - 0.5) * 0.72) - 0.05, 0.012 - z),
            box: [[0.18], [0.4, 0.6], [-0.02, 0.12]],
            look: (q, L) =>
              Object.assign(L, {
                c: STEEL,
                rough: 0.32,
                metal: 0.8,
                wear: 0.5,
                seam: Math.abs(q.x - H) - 0.02,
              }),
          },
          {
            // boots: a pointed shin, a racing sole
            h: (x, y, z) => 0.011 + 0.006 * step(0.06, 0.02, y),
            where: (x, y, z) => and(y - 0.31 - 0.1 * step(0.0, 0.05, z - 0.6 * Math.abs(x - H)), 0.002 - y),
            box: [[0.2], [-0.015, 0.46], [-0.12, 0.24]],
            round: 0.007,
            look: paint((q, L) => {
              const heel = -q.z - 0.012 + 0.1 * (0.2 - q.y);
              L.panel = heel;
              L.seam = both(q.y - 0.034, heel);
              L.trace = q.z + 0.006 - zig(q.y + 0.02, 0.11, 0.012);
              L.run = -and(0.12 - q.y, H + 0.012 - q.x);
              if (q.y < 0.018)
                Object.assign(L, { c: '#15171a', rough: 0.85, metal: 0, panel: -1, kind: 'cloth' });
            }),
          },
          {
            // the bolt on the chest
            h: 0.0225,
            on: { chest: 1 },
            where: (x, y, z) => and(len(x, y - 1.375) - 0.062, -z),
            box: [[0.09], [1.29, 1.46], [0.04, 0.17]],
            cell: 0.0048,
            round: 0.005,
            look: (q, L) => {
              Object.assign(L, {
                c: '#0d1016',
                rough: 0.22,
                metal: 0.6,
                glow: -bolt(q.X, q.y - 1.375) - 0.001,
              });
              L.seam = len(q.x, q.y - 1.375) - 0.055;
            },
          },
        ];
      },
      wear(sk) {
        const ear = wide(sk, 0, -0.006);
        const open = (u, v, w) => and(v + 0.026 + 0.3 * u, 0.026 - w, u - 0.062 - 0.25 * (v + 0.06)); // the bare lower face
        const lens = (u, v) => len((u - 0.036) / 1.55, v + 0.008 - 0.16 * (u - 0.03)) - 0.0205;
        return [
          {
            cell: 0.005,
            on: (x, y) => (y > 1.6 ? { head: 1 } : { head: 0.5, neck: 0.5 }),
            hides: (u, v, w) => open(u, v, w) > 0.012 && v > -0.12,
            shape: (u, v, w, d) =>
              smax(
                smax(d - 0.0055, -(d + 0.004), 0.002),
                smax(-open(u, v, w), -0.1 - v + 0.35 * Math.max(0, w), 0.004),
                0.004,
              ),
            look: (q, L) => {
              const [u, v, w] = [q.x, q.y - at[1], q.z - at[2]];
              Object.assign(L, { c: BLUE, rough: 0.4, metal: 0.15 });
              // a dark band over the top, dark below the ears, a thread of light on either side of the band
              const band = 0.019 + 0.012 * step(0.05, -0.08, w) - u;
              const low = -0.03 - 0.4 * w - v;
              const t = step(-0.005, 0.02, v);
              L.panel = mix(low, band, t);
              L.seam = mix(both(low, open(u, v, w) - 0.006), band, t);
              L.trace = band + 0.007;
              L.run = -and(0.012 - v, -0.05 - w);
            },
          },
          {
            // goggles
            cell: 0.0042,
            box: [[0.12], [at[1] - 0.05, at[1] + 0.05], [at[2], at[2] + 0.14]],
            shape: (u, v, w, d) => {
              const l = lens(u, v);
              const frame = smax(smax(d - 0.0165, l - 0.0085, 0.004), -(l + 0.0005), 0.003);
              const glass = smax(d - 0.0135, l - 0.002, 0.004);
              const bridge = smax(d - 0.013, and(u - 0.02, lim(v + 0.004, -0.007, 0.007)), 0.004);
              return smax(smin(smin(frame, glass, 0.001), bridge, 0.006), -(d - 0.003), 0.002);
            },
            look: (q, L) => {
              const [u, v] = [q.x, q.y - at[1]];
              const l = lens(u, v);
              if (l < 0.0003)
                Object.assign(L, {
                  c: '#0a1420',
                  rough: 0.05,
                  metal: 0.92,
                  trace: v - 0.0065 - 0.2 * (u - 0.036),
                  run: 0.008 - Math.abs(u - 0.043),
                });
              else Object.assign(L, { c: '#2a3038', rough: 0.35, metal: 0.7 });
            },
          },
          {
            // ear pieces, drawn back into fins
            cell: 0.0046,
            box: [[0.15], [at[1] - 0.06, at[1] + 0.13], [at[2] - 0.18, at[2] + 0.06]],
            shape: (u, v, w) => {
              const pod = (len((u - ear - 0.004) / 0.5, v + 0.004, (w + 0.006) * 0.95) - 0.034) * 0.7;
              const t = clamp((0.03 - w) / 0.17);
              const fin = and(
                Math.abs(u - ear - 0.012 + 0.012 * t) - 0.0085 * (1 - t * 0.6),
                Math.abs(v - 0.002 - 0.085 * t ** 1.25) - 0.022 * (1 - t) - 0.005,
                w - 0.03,
                -0.125 - w,
              );
              return smin(pod, fin * 0.75, 0.008);
            },
            look: (q, L) => {
              const [v, w] = [q.y - at[1], q.z - at[2]];
              const r = len(v + 0.004, w + 0.006);
              Object.assign(L, { c: STEEL, rough: 0.3, metal: 0.85, wear: 0.4, seam: r - 0.022 });
              L.trace = r - 0.013;
              L.run = q.nx * Math.sign(q.X || 1) > 0.3 ? 0.02 - r : -1;
            },
          },
        ];
      },
    });
  };

  /* ================================ Bulwark: a walking wall ================================ */
  const bulwark = () => {
    const [BRONZE, IRON, DARK, STEEL] = ['#a8691c', '#4a4f55', '#23262a', '#9aa1a8'];
    const H = 0.115;
    const hex = (x, y, r) => Math.max(Math.abs(x) * 0.866 + Math.abs(y) * 0.5, Math.abs(y)) - r;
    return HEROES.hero({
      sw: 0.25,
      hip: H,
      m: 1.75,
      wide: 1.2,
      deep: 1.18,
      limb: 1.22,
      glove: 1.22,
      head: { body: 'm', hair: 'bald', beard: 'full', hairCol: 1, skin: 3 },
      headSize: 0.86,
      look(q, L, F) {
        const { dx, l, dz } = armOf(F)(q.x, q.y, q.z);
        Object.assign(L, { c: DARK, rough: 0.7, metal: 0.05, kind: 'cloth' });
        const arm = step(0.0, 0.05, l) * step(0.2, 0.23, q.x);
        // quilted under-armour
        const rows = 0.009 * Math.sin((arm > 0.5 ? l : q.y) * 105);
        L.seam = rows;
        L.panel = arm > 0.5 ? l - 0.53 : -1;
        if (l > 0.52 && arm > 0.5) L.seam = l - 0.53;
        void dx;
        void dz;
      },
      plates(F) {
        const A = armOf(F);
        const S = F.S;
        const paint =
          (more, c = BRONZE) =>
          (q, L) => {
            Object.assign(L, { c, rough: 0.34, metal: c === BRONZE ? 0.7 : 0.8, wear: 0.7 });
            if (more) more(q, L);
          };
        const angle = (x, y, z) => {
          const { dx, dz } = A(x, y, z);
          return Math.atan2(dz, dx);
        };
        return [
          {
            // the breastplate, in two halves
            h: (x, y, z) =>
              0.034 +
              0.012 * step(0.0, 0.03, x) * step(1.24, 1.36, y) -
              0.012 * step(1.42, 1.5, y) -
              0.014 * step(0.03, -0.03, z),
            where: (x, y, z) =>
              and(1.235 - 0.22 * x - y, y - 1.5 + 0.22 * x, -0.03 - z, F.off(x, y, z, 0.09), 0.0035 - x),
            box: [[0.31], [1.12, 1.55], [-0.06, 0.25]],
            round: 0.014,
            on: { chest: 1 },
            look: paint((q, L) => {
              const v = q.y - 1.288 - 0.1 * q.x;
              L.seam = both(v, q.y - 1.462 + 0.2 * q.x);
              L.panel = -v;
              L.trace = v + 0.018;
              L.run = -lim(q.x, 0.06, 0.17);
            }),
          },
          {
            // back plate
            h: 0.026,
            where: (x, y, z) => and(1.18 - y, y - 1.5 + 0.2 * x, z + 0.036, F.off(x, y, z, 0.09)),
            box: [[0.31], [1.14, 1.54], [-0.24, 0.0]],
            round: 0.012,
            on: { chest: 1 },
            look: paint((q, L) => {
              L.seam = q.x - 0.13;
              L.panel = q.x - 0.13;
            }),
          },
          // three hoops over the belly
          ...[0, 1, 2].map((i) => ({
            h: (x, y) => 0.017 + 0.007 * step(1.2 - i * 0.062, 1.15 - i * 0.062, y),
            where: (x, y) => lim(y + 0.12 * Math.min(x, 0.12), 1.158 - i * 0.062, 1.222 - i * 0.062),
            box: [[0.24], [1.0, 1.25], [-0.21, 0.24]],
            round: 0.007,
            cell: 0.0082,
            look: paint(
              (q, L) => {
                L.seam = q.x - 0.055;
                L.panel = q.x - 0.1;
              },
              i === 1 ? IRON : IRON,
            ),
          })),
          {
            // belt with its buckle
            h: (x, y, z) => 0.026 + 0.012 * step(0.05, 0.035, x) * step(0.02, 0.06, z),
            on: { hips: 1 },
            where: (x, y, z) => lim(y, 0.965 - 0.02 * step(0.06, 0.03, x) * step(0, 0.05, z), 1.028),
            box: [[0.26], [0.92, 1.05], [-0.21, 0.24]],
            look: (q, L) => {
              Object.assign(L, { c: '#2c2f33', rough: 0.5, metal: 0.6, seam: 0.009 * Math.sin(q.x * 80) });
              if (q.x < 0.045 && q.z > 0.05)
                Object.assign(L, {
                  c: STEEL,
                  metal: 0.85,
                  rough: 0.3,
                  wear: 0.5,
                  seam: hex(q.x, q.y - 0.992, 0.024),
                  trace: hex(q.x, q.y - 0.992, 0.015),
                  run: 1,
                });
            },
          },
          {
            // tassets: plates that hang over the hips
            h: 0.026,
            on: { hips: 0.45, thR: 0.55 },
            where: (x, y, z) =>
              and(lim(y, 0.8 + 0.05 * step(0.0, -0.05, z), 0.96), 0.075 - x, z - 0.085, -0.1 - z),
            box: [[0.27], [0.76, 0.99], [-0.14, 0.14]],
            round: 0.012,
            look: paint((q, L) => {
              L.seam = q.y - 0.832;
              L.panel = 0.832 - q.y;
            }),
          },
          // shoulders: a great cap, and a second one under it
          {
            h: (x, y, z) => 0.052 - 0.1 * Math.max(0, len(z) - 0.06),
            on: { upR: 0.45, chest: 0.55 },
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return and(l - 0.055 - 0.35 * dx, -0.1 - l, 0.165 - x + 0.1 * Math.abs(dz), -0.05 - dx);
            },
            box: [[0.46], [1.32, 1.66], [-0.19, 0.19]],
            round: 0.016,
            look: paint((q, L) => {
              const { dx, l } = A(q.x, q.y, q.z);
              const v = l - 0.022 - 0.35 * dx;
              L.seam = v;
              L.panel = v;
              L.trace = v - 0.017;
              L.run = 0.07 - Math.abs(q.z);
            }),
          },
          {
            h: 0.026,
            on: { upR: 0.85, chest: 0.15 },
            where: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return and(l - 0.125 - 0.4 * dx, 0.02 - l, -0.02 - dx);
            },
            box: [[0.46], [1.22, 1.56], [-0.14, 0.14]],
            look: paint(null, IRON),
          },
          {
            // the upper arm
            h: 0.014,
            on: { upR: 1 },
            where: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return and(lim(l, 0.1, 0.225), -0.02 - dx);
            },
            box: [[0.46], [1.15, 1.42], [-0.12, 0.12]],
            look: paint((q, L) => (L.seam = A(q.x, q.y, q.z).l - 0.2)),
          },
          {
            // elbow
            h: 0.022,
            on: { upR: 0.4, foR: 0.6 },
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return and(len(l - 0.298, dx * 0.8) - 0.045, dz + 0.004);
            },
            box: [[0.5], [1.08, 1.28], [-0.12, 0.02]],
            look: paint(null, STEEL),
          },
          {
            // great gauntlets
            h: (x, y, z) => {
              const { l } = A(x, y, z);
              return 0.024 + 0.012 * step(0.43, 0.36, l) + 0.007 * step(0.5, 0.515, l);
            },
            on: { foR: 1 },
            where: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return x < 0.24 ? 0.1 : and(0.352 - 0.045 * step(0.0, 0.05, dx) - l, l - 0.53);
            },
            box: [[0.6], [0.88, 1.26], [-0.13, 0.13]],
            round: 0.011,
            look: paint((q, L) => {
              const { dx, l } = A(q.x, q.y, q.z);
              const a = Math.abs(angle(q.x, q.y, q.z));
              L.seam = both(l - 0.502, l - 0.385);
              L.panel = both(l - 0.502, l - 0.385) * (l > 0.45 ? 1 : 1);
              L.trace = dx > 0 ? (a - 0.62) * 0.05 : 1;
              L.run = -and(-dx, lim(l, 0.402, 0.485));
            }),
          },
          {
            // the back of the hand
            h: 0.013,
            on: { haR: 1 },
            where: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return and(lim(l, 0.555, 0.64), 0.012 - dx);
            },
            box: [[0.66], [0.82, 1.02], [-0.08, 0.08]],
            cell: 0.0065,
            look: paint((q, L) => (L.seam = 0.007 * Math.sin(A(q.x, q.y, q.z).dz * 150)), IRON),
          },
          {
            // thighs
            h: (x, y) => 0.019 + 0.006 * step(0.62, 0.58, y),
            on: { thR: 1 },
            where: (x, y, z) =>
              and(
                lim(y, 0.575 + 0.03 * step(0.03, -0.03, z), 0.8),
                H - 0.034 - x - 0.4 * Math.max(0, z - 0.03),
                -0.045 - z,
              ),
            box: [[0.27], [0.54, 0.84], [-0.09, 0.15]],
            round: 0.011,
            look: paint((q, L) => {
              const v = q.y - 0.615;
              L.seam = v;
              L.panel = -v;
            }),
          },
          {
            // knees
            h: 0.032,
            on: { thR: 0.35, knR: 0.65 },
            where: (x, y, z) => and(len((x - H) * 1.05, (y - 0.5) * 0.85) - 0.055, 0.0 - z),
            box: [[0.21], [0.4, 0.6], [-0.03, 0.15]],
            round: 0.014,
            look: paint((q, L) => {
              const r = len(q.x - H, q.y - 0.5);
              L.seam = r - 0.032;
              L.trace = r - 0.021;
              L.run = 1;
            }, IRON),
          },
          {
            // greaves
            h: (x, y, z) => 0.02 + 0.01 * step(0.3, 0.38, y) + 0.008 * step(0.02, 0.05, z),
            on: { knR: 1 },
            where: (x, y, z) => lim(y, 0.125, 0.405 + 0.03 * step(0, 0.05, z) - 0.02 * step(0, -0.05, z)),
            box: [[0.24], [0.09, 0.47], [-0.13, 0.14]],
            round: 0.011,
            look: paint((q, L) => {
              const v = q.z + 0.03 - 0.1 * (q.y - 0.25);
              L.seam = both(v, q.y - 0.36);
              L.panel = -v;
            }),
          },
          {
            // boots
            h: (x, y, z) => 0.016 + 0.012 * step(0.05, 0.02, y) + 0.008 * step(0.06, 0.1, z),
            where: (x, y) => and(y - 0.135, 0.002 - y),
            box: [[0.22], [-0.015, 0.17], [-0.14, 0.26]],
            round: 0.01,
            look: paint((q, L) => {
              L.seam = both(q.z - 0.075, q.y - 0.04);
              if (q.y < 0.026) Object.assign(L, { c: '#131415', rough: 0.9, metal: 0, kind: 'cloth' });
            }, IRON),
          },
          {
            // the hexagon on the chest: where the hard light comes from
            h: 0.056,
            on: { chest: 1 },
            where: (x, y, z) => and(hex(x, y - 1.36, 0.052), -z),
            box: [[0.09], [1.28, 1.44], [0.06, 0.24]],
            cell: 0.0052,
            round: 0.006,
            look: (q, L) => {
              const h = hex(q.x, q.y - 1.36, 0.05);
              Object.assign(L, {
                c: '#33373c',
                rough: 0.3,
                metal: 0.8,
                seam: h + 0.008,
                glow: and(-h - 0.034, -Math.abs(h + 0.0215) + 0.0058),
              });
            },
          },
          {
            // collar
            h: (x, y) => 0.024 + 0.008 * step(1.5, 1.54, y),
            on: { chest: 1 },
            where: (x, y, z) => and(lim(y - 0.12 * Math.min(0, z), 1.475, 1.54), x - 0.13),
            box: [[0.16], [1.43, 1.6], [-0.17, 0.14]],
            round: 0.01,
            look: paint(null, IRON),
          },
        ];
      },
      wear(sk) {
        const ear = wide(sk, 0, -0.006);
        const open = (u, v, w) =>
          and(
            0.004 - w,
            v - 0.034 + 0.12 * u,
            u - 0.04 - 0.35 * Math.max(0, v + 0.03) - 0.25 * Math.max(0, -0.045 - v),
          );
        return [
          {
            // the helmet
            soft: true,
            hides: (u, v, w) => (v > 0.05 || w < -0.02) && open(u, v, w) > 0.012 && v > -0.09,
            shape: (u, v, w, d) => {
              const ridge = 0.012 * step(0.02, 0.006, u) * step(-0.12, 0.02, w) * step(0.03, 0.06, v);
              const brow = 0.007 * Math.exp(-(((v - 0.047 + 0.1 * u) / 0.012) ** 2)) * step(0, 0.04, w);
              const cheek = 0.004 * step(0.0, -0.03, v);
              return smax(
                smax(d - 0.02 - ridge - brow - cheek, -(d + 0.002), 0.002),
                smax(-open(u, v, w), -0.108 - v + 0.3 * Math.max(0, w) - 0.25 * Math.min(0, w), 0.005),
                0.006,
              );
            },
            look: (q, L) => {
              const [u, v, w] = [q.x, q.y - at[1], q.z - at[2]];
              Object.assign(L, { c: BRONZE, rough: 0.34, metal: 0.7, wear: 0.7 });
              const band = u - 0.03 - 0.1 * Math.max(0, -w);
              const t = step(0.03, 0.055, v);
              L.panel = mix(-1, -1, t);
              L.panel = mix(-0.02, -band, t) - 0.0;
              L.seam = mix(-v - 0.028 - 0.3 * w, band, t);
              L.trace = v - 0.056 + 0.12 * u;
              L.run = -and(0.05 - w, lim(u, 0.02, 0.062));
            },
          },
          {
            cell: 0.0048,
            box: [[0.16], [at[1] - 0.07, at[1] + 0.07], [at[2] - 0.08, at[2] + 0.06]],
            shape: (u, v, w) => {
              const h = hex(v + 0.004, w + 0.008, 0.034);
              return smax(h, and(u - ear - 0.027, ear - u), 0.005);
            },
            look: (q, L) => {
              const h = hex(q.y - at[1] + 0.004, q.z - at[2] + 0.008, 0.034);
              Object.assign(L, {
                c: IRON,
                rough: 0.32,
                metal: 0.85,
                wear: 0.5,
                seam: h + 0.01,
                trace: h + 0.02,
                run: q.nx * Math.sign(q.X || 1) > 0.4 ? 1 : -1,
              });
            },
          },
          {
            // the pack on the back: two cells between ribs
            cell: 0.0075,
            on: { chest: 1 },
            box: [[0.2], [1.16, 1.52], [-0.36, -0.1]],
            shape: (u, v, w) => {
              const [y, z] = [v + at[1] - 1.34, w + at[2] + 0.2];
              const box = smax(
                smax(Math.abs(u) - 0.13, Math.abs(y) - 0.125, 0.03),
                Math.abs(z) - 0.055,
                0.02,
              );
              const cell = smax(len(u - 0.065, z + 0.055) - 0.038, Math.abs(y) - 0.14, 0.012);
              return smin(box, cell, 0.004);
            },
            look: (q, L) => {
              const y = q.y - 1.34;
              const onCell = len(q.x - 0.065, q.z + 0.255) < 0.04;
              Object.assign(L, {
                c: IRON,
                rough: 0.4,
                metal: 0.75,
                wear: 0.7,
                seam: both(q.x - 0.112, Math.abs(y) - 0.1),
              });
              if (onCell)
                Object.assign(L, {
                  c: '#1a1c1f',
                  rough: 0.25,
                  seam: 0.008 * Math.sin(y * 125),
                  trace: 0.0085 * Math.sin(y * 62),
                  run: 0.09 - Math.abs(y),
                });
            },
          },
        ];
      },
    });
  };

  /* ================================ Gravia: a dancer among the planets ================================ */
  const gravia = () => {
    const [VIOLET, SILVER, NIGHT] = ['#43207f', '#b9bccb', '#17131f'];
    const H = 0.1;
    return HEROES.hero({
      sw: 0.18,
      hip: H,
      m: 0.5,
      fem: 1,
      limb: 0.86,
      open: 1,
      glove: 0.92,
      foot: 0.86,
      headSize: 0.79,
      headAt: [0, 1.692, 0.008],
      head: { body: 'f', hair: 'bald', hairCol: 1, skin: 2 },
      look(q, L, F) {
        const { dx, l, dz } = armOf(F)(q.x, q.y, q.z);
        Object.assign(L, { c: VIOLET, rough: 0.5, metal: 0.05, kind: 'cloth' });
        const arm = step(0.0, 0.05, l) * step(0.15, 0.18, q.x);
        const leg = step(0.93, 0.87, q.y) * (1 - arm);
        const side = q.x - (0.1 - 0.028 * Math.cos((q.y - 1.13) * 16));
        const thigh = q.x - H - 0.012 - 0.16 * (q.y - 0.75);
        L.panel = mix(mix(side, thigh, leg), l - 0.3 + 0.4 * dx, arm);
        L.seam = L.panel;
        // thin orbits round the thigh and the upper arm
        if (leg > 0.5) Object.assign(L, { trace: q.y - 0.74 - 0.55 * q.z + 0.1 * (q.x - H), run: 1 });
        if (arm > 0.5) Object.assign(L, { trace: l - 0.18 - 0.5 * dz, run: 1 });
      },
      plates(F) {
        const A = armOf(F);
        const S = F.S;
        const metal =
          (more, c = SILVER) =>
          (q, L) => {
            Object.assign(L, {
              c,
              rough: c === SILVER ? 0.24 : 0.3,
              metal: c === SILVER ? 0.9 : 0.45,
              wear: 0.25,
            });
            if (more) more(q, L);
          };
        return [
          {
            // the bodice
            h: (x, y, z) =>
              0.0085 + 0.003 * step(0.004, 0.02, Math.abs(x - 0.052 - 0.35 * Math.abs(y - 1.13))),
            where: (x, y, z) =>
              and(
                1.06 - 0.35 * x * step(-0.05, 0.02, z) + 0.0 - y,
                y - mix(1.36, 1.385 + 0.25 * x - 4.6 * x * x, step(-0.03, 0.04, z)),
                F.off(x, y, z, 0.062),
              ),
            box: [[0.2], [0.98, 1.44], [-0.14, 0.17]],
            cell: 0.0068,
            round: 0.005,
            look: metal((q, L) => {
              const v = q.x - 0.052 - 0.35 * Math.abs(q.y - 1.13);
              L.seam = v;
              L.panel = q.z > -0.02 ? -v : -1;
              L.panel = mix(-0.02, -v, step(-0.03, 0.02, q.z));
              L.trace = v + 0.009;
              L.run = -and(-q.z, lim(q.y, 1.08, 1.33));
            }, VIOLET),
          },
          {
            // the collar, open at the throat
            h: (x, y) => 0.008 + 0.014 * step(1.5, 1.57, y),
            on: (x, y) => ({ chest: 1 - 0.6 * step(1.48, 1.56, y), neck: 0.6 * step(1.48, 1.56, y) }),
            where: (x, y, z) =>
              and(
                lim(y, 1.462 + 0.25 * Math.max(0, x - 0.06), 1.575 - 0.5 * Math.max(0, z)),
                (0.03 + 0.45 * (y - 1.47) - x - 0.9 * Math.max(0, -z + 0.03)) * 0.8,
                x - 0.13,
              ),
            box: [[0.15], [1.43, 1.61], [-0.13, 0.11]],
            cell: 0.006,
            round: 0.005,
            look: metal((q, L) => {
              L.trace = 1.562 - 0.5 * Math.max(0, q.z) - q.y;
              L.run = 1;
            }, VIOLET),
          },
          {
            // shoulders like the wings of a bird
            h: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return 0.01 + 0.03 * step(0.02, -0.05, l) * step(0.0, 0.05, dx + 0.3 * -l);
            },
            on: SHOULDER,
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return and(
                l - 0.105 - 0.7 * dx + 0.9 * Math.abs(dz),
                -0.075 - l,
                0.112 - x + 0.35 * Math.abs(z),
                -0.02 - dx,
              );
            },
            box: [[0.32], [1.3, 1.6], [-0.12, 0.12]],
            cell: 0.0066,
            round: 0.006,
            look: metal((q, L) => {
              const { dx, l, dz } = A(q.x, q.y, q.z);
              const v = l - 0.082 - 0.7 * dx + 0.9 * Math.abs(dz);
              Object.assign(L, { seam: v, trace: v + 0.012, run: 1 });
            }),
          },
          {
            // bracers
            h: (x, y, z) => 0.008 + 0.012 * step(0.42, 0.34, A(x, y, z).l),
            on: { foR: 1 },
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return x < 0.18
                ? 0.1
                : and(0.385 - 0.085 * step(-0.01, 0.035, dx - 0.5 * Math.abs(dz)) - l, l - 0.522);
            },
            box: [[0.5], [0.95, 1.24], [-0.08, 0.08]],
            cell: 0.0064,
            round: 0.005,
            look: metal((q, L) => {
              const { dx, l, dz } = A(q.x, q.y, q.z);
              const e = 0.385 - 0.085 * step(-0.01, 0.035, dx - 0.5 * Math.abs(dz)) - l;
              Object.assign(L, { seam: both(l - 0.503, e + 0.012), trace: l - 0.488, run: 1 });
            }),
          },
          {
            // the girdle: a crescent over the hips
            h: (x, y, z) => 0.012 + 0.006 * step(0.04, 0.0, x) * step(0, 0.05, z),
            on: { hips: 1 },
            where: (x, y, z) => {
              const c =
                0.965 +
                0.45 * x * step(-0.02, 0.05, z) +
                0.07 * step(0.05, -0.02, z) -
                0.9 * x * x * step(-0.02, 0.05, z);
              return Math.abs(y - c) - 0.017 - 0.02 * step(0.05, 0.0, x) * step(0, 0.05, z);
            },
            box: [[0.2], [0.89, 1.08], [-0.16, 0.14]],
            cell: 0.0066,
            round: 0.006,
            look: metal((q, L) => {
              const c =
                0.965 +
                0.45 * q.x * step(-0.02, 0.05, q.z) +
                0.07 * step(0.05, -0.02, q.z) -
                0.9 * q.x * q.x * step(-0.02, 0.05, q.z);
              L.seam = Math.abs(q.y - c) - 0.011;
              L.seam = -1;
              if (q.z > 0.03 && q.x < 0.04) Object.assign(L, { glow: 0.0095 - len(q.x, q.y - 0.965) });
            }),
          },
          {
            // long plates at the sides, down over the thighs
            h: 0.012,
            on: { hips: 0.35, thR: 0.65 },
            where: (x, y, z) => and(y - 0.955 - 0.1 * z, 0.74 + 2.2 * Math.abs(z + 0.005) - y, 0.09 - x),
            box: [[0.24], [0.7, 0.99], [-0.12, 0.12]],
            cell: 0.0068,
            round: 0.006,
            look: metal((q, L) => {
              const v = 0.765 + 2.2 * Math.abs(q.z + 0.005) - q.y;
              Object.assign(L, {
                seam: v * 0.42,
                panel: v * 0.42,
                trace: q.z + 0.005,
                run: -and(0.8 - q.y, q.y - 0.92),
              });
            }, VIOLET),
          },
          {
            // boots to over the knee
            h: (x, y, z) =>
              0.0085 +
              0.007 * step(0.05, 0.02, y) +
              0.004 * step(0.05, 0.02, Math.abs(y - 0.5)) * step(0, 0.03, z),
            where: (x, y, z) => and(y - 0.53 - 0.09 * step(0.0, 0.045, z - 0.7 * Math.abs(x - H)), 0.002 - y),
            box: [[0.19], [-0.015, 0.66], [-0.11, 0.24]],
            round: 0.006,
            cell: 0.0082,
            look: metal((q, L) => {
              const top = 0.53 + 0.09 * step(0.0, 0.045, q.z - 0.7 * Math.abs(q.x - H)) - q.y;
              const side = q.z + 0.012;
              Object.assign(L, { c: NIGHT, rough: 0.28, metal: 0.3 });
              L.seam = both(top - 0.014, both(side, q.y - 0.03));
              L.trace = top - 0.022;
              L.run = 1;
              if (q.y < 0.016) Object.assign(L, { c: '#121214', rough: 0.85, metal: 0, kind: 'cloth' });
            }, VIOLET),
          },
          {
            // the stone at the heart, in its ring
            h: (x, y) => 0.017 + 0.009 * Math.sqrt(Math.max(0, 1 - (len(x, y - 1.375) / 0.02) ** 2)),
            on: { chest: 1 },
            where: (x, y, z) => and(len(x, y - 1.375) - 0.034, -z),
            box: [[0.06], [1.32, 1.43], [0.03, 0.17]],
            cell: 0.0042,
            round: 0.004,
            look: metal((q, L) => {
              const d = len(q.x, q.y - 1.375);
              Object.assign(L, { glow: 0.0185 - d, seam: d - 0.021 });
            }),
          },
        ];
      },
      wear(sk) {
        const HAIR = '#cfc8c6';
        const [BROW, SIDE, NAPE] = [0.068, 0.0, -0.075];
        const Y = 1.692;
        return [
          {
            // hair: swept back from the brow, down behind the shoulders
            shade: 0.05,
            on: (x, y) => {
              const t = step(1.62, 1.44, y);
              return { head: 1 - t, neck: 0.35 * t, chest: 0.65 * t };
            },
            box: [[0.16], [1.28, 1.92], [-0.24, 0.13]],
            cell: 0.0058,
            shape: (u, v, w, d) => {
              const s = strands(u, v, w) - 0.5;
              const back = step(0.03, -0.07, w);
              const thick =
                0.012 +
                0.012 * step(0.02, 0.1, v) +
                0.016 * back +
                0.004 * s +
                0.0018 * Math.sin(u * 260 + 3 * Math.sin(w * 30));
              // (the parting, a little hollow in the middle)
              const part = 0.007 * Math.exp(-((u / 0.007) ** 2)) * step(-0.05, 0.02, w);
              const cap = smax(
                smax(d - thick + part, -(d + 0.003), 0.002),
                hairline(u, v, w, [BROW, SIDE, NAPE]),
                0.008,
              );
              // the fall of it, in locks that end where they like
              const t = clamp((0.0 - v) / 0.36);
              const c = -0.078 - 0.03 * step(0.1, 0.5, t) - 0.042 * step(0.45, 0.85, t);
              const half = 0.088 - 0.012 * t + 0.012 * Math.sin(t * 3.1) - 0.03 * step(0.8, 1.05, t);
              const lock =
                0.0034 * Math.sin(u * 230 + 4 * Math.sin(v * 11)) +
                0.0025 * Math.sin(u * 90 + v * 9) +
                0.003 * s;
              const fall = and(
                (len(u / half, (w - c) / 0.03) - 1) * 0.026 - lock * 0.8,
                v - 0.03,
                -0.35 + 0.03 * Math.sin(u * 105 + 1) + 0.3 * u - v,
              );
              // a lock on each side of the face, over the collar bone
              const k = clamp((0.045 - v) / 0.27);
              const x = 0.083 + 0.012 * Math.sin(k * 3.4) + 0.006 * k;
              const z = 0.03 - 0.034 * Math.sin(k * 3.1) + 0.05 * k * k;
              const side = and(
                (len((u - x) / 0.55, w - z) - 0.021 * (1 - 0.62 * k * k)) * 0.62 -
                  0.001 * Math.sin((u * 1.4 + w) * 330 + v * 14),
                v - 0.045,
                -0.225 - v,
              );
              return smin(smin(cap, fall, 0.03), side, 0.018);
            },
            under: (X, y, z) => sk(Math.abs(X), y, z) < -0.004,
            look: (q, L) => {
              const s = strands(q.x, q.y - Y, q.z);
              Object.assign(L, { c: HAIR, rough: 0.42 + 0.08 * s, kind: 'hair' });
            },
          },
          {
            // a thin circlet with a stone
            soft: true,
            cell: 0.0038,
            box: [[0.12], [Y - 0.01, Y + 0.09], [0.0, 0.14]],
            shape: (u, v, w, d) => {
              const band = smax(
                Math.abs(d - 0.005) - 0.0052,
                and(Math.abs(v - 0.05 + 0.32 * u) - 0.0052, 0.02 - w),
                0.003,
              );
              const stone = len(u / 0.8, (v - 0.047) / 1.35, w - 0.107) - 0.0088;
              return Math.min(
                band,
                sk.soft(0, Y + 0.047, 0.1) > -1
                  ? smax(len(u / 0.8, (v - 0.045) / 1.4) - 0.0085, Math.abs(d - 0.005) - 0.007, 0.003)
                  : stone,
              );
            },
            look: (q, L) => {
              Object.assign(L, { c: SILVER, rough: 0.2, metal: 0.95 });
              L.glow = 0.0065 - len(q.x / 0.8, (q.y - Y - 0.045) / 1.4);
            },
          },
        ];
      },
    });
  };

  /* ================================ Morph: half a person, half every animal ================================ */
  const morph = () => {
    const [GREEN, SHELL, HORN, DARK] = ['#1d5f3c', '#2c6a3f', '#c9bfa0', '#10201a'];
    const H = 0.1;
    /** Plates in rows, each lying on the next: how high the skin is here (0..1). t: in rows. */
    const row = (t) => {
      const f = t - Math.floor(t);
      return f < 0.84 ? f / 0.84 : (1 - f) / 0.16;
    };
    return HEROES.hero({
      sw: 0.205,
      hip: H,
      m: 1.3,
      wide: 1.03,
      limb: 1.05,
      glove: 1.08,
      open: 1,
      headSize: 0.83,
      head: { body: 'm', hair: 'bald', beard: 'stubble', hairCol: 0, skin: 4 },
      look(q, L, F) {
        const { dx, l, dz } = armOf(F)(q.x, q.y, q.z);
        Object.assign(L, { c: GREEN, rough: 0.55, metal: 0.05, kind: 'cloth' });
        const arm = step(0.0, 0.05, l) * step(0.17, 0.2, q.x);
        const leg = step(0.93, 0.87, q.y) * (1 - arm);
        const wave = 0.012 * Math.sin(q.y * 26);
        const side = q.x - 0.092 - 0.03 * step(1.12, 1.34, q.y) - wave;
        const thigh = -0.01 - (q.x - H) - wave - 0.25 * q.z;
        const inside = -0.008 - dx - 0.012 * Math.sin(l * 30);
        L.panel = mix(mix(side, thigh, leg), smax(inside, l - 0.53, 0.01), arm);
        L.seam = L.panel;
        L.trace = mix(
          mix(side - 0.013, q.z - 0.018 * Math.sin(q.y * 24), leg),
          dz - 0.012 * Math.sin(l * 34),
          arm,
        );
        L.run =
          arm > 0.5
            ? -and(lim(l, 0.12, 0.31), 0.012 - dx)
            : leg > 0.5
              ? -and(lim(q.y, 0.57, 0.86), 0.022 - (q.x - H))
              : -lim(q.y, 0.94, 1.22);
      },
      plates(F) {
        const A = armOf(F);
        const shell = (more) => (q, L) => {
          Object.assign(L, { c: SHELL, rough: 0.36, metal: 0.2, wear: 0.7 });
          if (more) more(q, L);
        };
        return [
          {
            // the chest: scales like a pangolin's
            h: (x, y) => 0.011 + 0.011 * row((1.5 - y + 0.42 * x) / 0.078),
            where: (x, y, z) =>
              and(
                1.26 - 0.5 * Math.max(0, x - 0.04) - 0.1 * step(0.05, 0, x) - y,
                y - 1.475 + 0.3 * x,
                -0.02 - z,
                F.off(x, y, z, 0.08),
              ),
            box: [[0.25], [1.1, 1.52], [-0.06, 0.2]],
            cell: 0.007,
            round: 0.007,
            look: shell(),
          },
          {
            // the back, the same
            h: (x, y) => 0.011 + 0.012 * row((1.5 - y - 0.5 * x) / 0.084),
            where: (x, y, z) => and(1.08 + 0.9 * x - y, y - 1.48 + 0.25 * x, z + 0.026, F.off(x, y, z, 0.08)),
            box: [[0.25], [1.04, 1.52], [-0.21, 0.0]],
            cell: 0.0068,
            round: 0.007,
            look: shell(),
          },
          {
            // shoulders: three plates, one over the other
            h: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return 0.012 + 0.014 * row((l + 0.09 - 0.35 * dx) / 0.066);
            },
            on: SHOULDER,
            where: (x, y, z) => {
              const { dx, l, dz } = A(x, y, z);
              return and(
                l - 0.125 - 0.45 * dx + 0.2 * Math.abs(dz),
                -0.07 - l,
                -0.012 - dx + 0.12 * Math.abs(dz),
                0.142 - x,
              );
            },
            box: [[0.37], [1.28, 1.59], [-0.14, 0.14]],
            round: 0.007,
            cell: 0.0068,
            look: shell(),
          },
          {
            // forearms
            h: (x, y, z) => {
              const { l } = A(x, y, z);
              return 0.011 + 0.01 * row((l - 0.34) / 0.06) + 0.005 * step(0.44, 0.36, l);
            },
            on: { foR: 1 },
            where: (x, y, z) => {
              const { dx, l } = A(x, y, z);
              return x < 0.2 ? 0.1 : and(0.35 - 0.03 * step(0, 0.05, dx) - l, l - 0.52, -0.022 - dx);
            },
            box: [[0.54], [0.93, 1.24], [-0.1, 0.1]],
            round: 0.007,
            cell: 0.0062,
            look: shell(),
          },
          {
            // the belt of hide
            h: (x, y) => 0.012 + 0.004 * Math.sin(y * 260),
            on: { hips: 1 },
            where: (x, y) => lim(y, 0.975 - 0.03 * step(0.06, 0, x), 1.03),
            box: [[0.22], [0.92, 1.05], [-0.18, 0.18]],
            look: (q, L) => {
              Object.assign(L, { c: '#2b2018', rough: 0.6, metal: 0.05, kind: 'cloth', wear: 0.7 });
              if (q.x < 0.032 && q.z > 0.05)
                Object.assign(L, {
                  c: HORN,
                  rough: 0.4,
                  kind: 'paint',
                  glow:
                    0.0075 -
                    Math.abs(q.x - 0.014 - 0.25 * (q.y - 0.99)) -
                    0.12 * Math.abs(q.y - 0.99) -
                    0.002,
                });
            },
          },
          {
            // thighs, on the outside
            h: (x, y, z) => 0.01 + 0.011 * row((0.9 - y + 0.5 * Math.abs(z)) / 0.08),
            on: { thR: 1 },
            where: (x, y, z) => and(lim(y, 0.6 + 1.1 * Math.abs(z), 0.87 - 0.2 * Math.abs(z)), H + 0.018 - x),
            box: [[0.24], [0.56, 0.9], [-0.12, 0.12]],
            round: 0.007,
            cell: 0.0068,
            look: shell(),
          },
          {
            // shins and knees
            h: (x, y, z) =>
              0.011 +
              0.011 * row((0.56 - y + 0.4 * Math.abs(x - H)) / 0.075) +
              0.012 * Math.exp(-(((y - 0.5) / 0.03) ** 2)),
            on: (x, y) => (y > 0.47 ? { thR: 0.35, knR: 0.65 } : { knR: 1 }),
            where: (x, y, z) =>
              and(lim(y, 0.12, 0.55 - 0.9 * Math.abs(x - H)), -0.004 - z + 0.3 * Math.max(0, y - 0.45)),
            box: [[0.2], [0.09, 0.58], [-0.04, 0.13]],
            round: 0.007,
            cell: 0.0066,
            look: shell(),
          },
          {
            // boots
            h: (x, y, z) => 0.011 + 0.007 * step(0.05, 0.02, y),
            where: (x, y) => and(y - 0.2, 0.002 - y),
            box: [[0.2], [-0.015, 0.23], [-0.12, 0.24]],
            round: 0.007,
            look: (q, L) => {
              Object.assign(L, {
                c: DARK,
                rough: 0.5,
                metal: 0.1,
                wear: 0.5,
                seam: both(q.y - 0.035, q.z - 0.07),
              });
              if (q.y < 0.02) Object.assign(L, { c: '#131313', rough: 0.9, metal: 0, kind: 'cloth' });
            },
          },
        ];
      },
      bits(F, f) {
        const list = [];
        const horn = (a, b, r, bend, on, both = true, up) =>
          list.push({
            g: SCULPT.claw(a, b, r, bend, up),
            on,
            both,
            color: HORN,
            rough: 0.34,
            scale: 1,
            s: [0, 0, 0.75, 1],
          });
        // blades along the forearms
        for (let i = 0; i < 3; i++) {
          const l = 0.375 + i * 0.05;
          horn(
            F.arm(0.036 - i * 0.003, l, -0.012),
            F.arm(0.082 - i * 0.012, l - 0.052 + i * 0.006, -0.022),
            0.0105 - i * 0.001,
            0.12,
            'foR',
          );
        }
        // thorns on the shoulders
        horn(F.arm(0.05, -0.03, -0.01), F.arm(0.085, -0.095, -0.03), 0.014, 0.12, 'chest');
        horn(F.arm(0.074, 0.02, -0.008), F.arm(0.112, -0.03, -0.026), 0.0125, 0.12, 'upR');
        // and down the spine
        for (let i = 0; i < 6; i++) {
          const y = 1.45 - i * 0.066;
          const [, , z] = SCULPT.press(f, [0, y, -0.12], 0.004);
          horn(
            [0, y, z],
            [0, y + 0.035, z - 0.062 + i * 0.006],
            0.013 - i * 0.0009,
            -0.1,
            y > 1.26 ? 'chest' : 'spine',
            false,
            [1, 0, 0],
          );
        }
        // claws at the toes
        for (const [x, z] of [
          [-0.022, 0.186],
          [0.004, 0.197],
          [0.03, 0.189],
        ])
          horn(
            [H + 0.012 + x, 0.034, z - 0.012],
            [H + 0.014 + x * 1.15, 0.006, z + 0.03],
            0.0085,
            0.14,
            'ftR',
          );
        // and over the fingers
        for (const z of [0.031, 0.01, -0.011, -0.031])
          horn(
            F.arm(0.006, 0.69 - Math.abs(z) * 0.2, z),
            F.arm(-0.022, 0.735 - Math.abs(z) * 0.3, z),
            0.0062,
            -0.16,
            'haR',
          );
        return list;
      },
      wear(sk) {
        const HAIR = '#16110e';
        return [
          {
            // short, thick, brushed up and forward
            shade: 0.018,
            cell: 0.0052,
            shape: (u, v, w, d) => {
              const tuft = at2(u * 900 + v * 260, w * 620 - v * 300);
              const top = step(0.03, 0.11, v);
              const front = step(0.0, 0.08, w) * step(0.05, 0.1, v);
              const h = 0.0055 + 0.013 * top + 0.014 * front + (0.004 + 0.016 * top) * (tuft - 0.45);
              return smax(smax(d - h, -(d + 0.003), 0.002), hairline(u, v, w, [0.056, 0.004, -0.07]), 0.005);
            },
            under: (X, y, z) => sk(Math.abs(X), y, z) < -0.002,
            look: (q, L) => Object.assign(L, { c: HAIR, rough: 0.5, kind: 'hair' }),
          },
          {
            // the collar of scales
            cell: 0.006,
            on: { chest: 0.7, neck: 0.3 },
            box: [[0.14], [1.44, 1.62], [-0.14, 0.1]],
            shape: (u, v, w) => {
              const [y, z] = [v + at[1], w + at[2]];
              const c = -0.012 - 0.2 * Math.max(0, 1.55 - y);
              const r = len(u, (z - c) * 1.02);
              const R = 0.072 + 0.32 * Math.max(0, 1.53 - y) + 0.12 * Math.max(0, y - 1.53);
              return smax(
                Math.abs(r - R) * 0.9 - 0.0055 - 0.006 * row((1.6 - y) / 0.045),
                and(1.475 - y, y - 1.585 + 0.35 * Math.max(0, z)),
                0.005,
              );
            },
            look: (q, L) => Object.assign(L, { c: SHELL, rough: 0.36, metal: 0.2, wear: 0.7 }),
          },
        ];
      },
    });
  };
  /** Lumps, 0..1. */
  const at2 = (x, y) => {
    const n = REAL.noise;
    return n.at(n.cloud(), Math.round(x + 900), Math.round(y + 900));
  };

  return { volt, bulwark, gravia, morph };
})();
