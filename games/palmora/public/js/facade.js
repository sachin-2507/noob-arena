/* Palmora's walls close up. Each wall is still one flat face with a painted pattern (textures.js), which is what you
   see from far off and on Low. Nearer than a few hundred metres the material works the wall out for itself instead:
   windows set back in their openings, sills, shades, fins and shutters standing out from it, the sun's shadow of
   every one of them, glass that mirrors the sky, and behind it a room with its own walls, furniture, blinds and
   lamps. None of it costs a triangle. A window lit at night far away is the same one that is lit close to */
'use strict';

const FAC_U = { facSun: { value: new V3(0, 1, 0) }, facDay: { value: 1 } };
/* what each kind of wall is made of. tile: metres one repeat of the pattern covers. cell: one window's share of it
   (floor: a storey's height, where that is another).
   win: the opening (x0, y0, x1, y1). deep: how far back the glass is. room: 0 offices, 1 homes. gl: how strongly
   the glass mirrors */
const FAC_KIND = {
  office: {
    n: 0,
    tile: [12, 10.5],
    cell: [4, 3.5],
    win: [0.281, 0.75, 3.719, 2.75],
    deep: 0.16,
    gl: 0.13,
    room: 0,
  },
  brick: {
    n: 1,
    tile: [12, 10.5],
    cell: [4, 3.5],
    win: [1.031, 0.656, 2.969, 2.75],
    deep: 0.17,
    gl: 0.08,
    room: 1,
  },
  stucco: { n: 2, tile: [12, 10.5], cell: [4, 3.5], win: [0.75, 0.844, 3.25, 2.844], deep: 0.15, gl: 0.08, room: 1 }, // prettier-ignore
  deco: {
    n: 3,
    tile: [12, 10.5],
    cell: [4, 3.5],
    win: [0.938, 0.656, 3.063, 2.75],
    deep: 0.14,
    gl: 0.08,
    room: 1,
  },
  apart: { n: 4, tile: [12, 10.5], cell: [4, 3.5], win: [0.844, 0.938, 3.156, 2.656], deep: 0.14, gl: 0.08, room: 1 }, // prettier-ignore
  house: { n: 5, tile: [8, 7], cell: [8 / 3, 7 / 3], floor: 3.2, win: [0.75, 0.625, 1.917, 1.771], deep: 0.07, gl: 0.07, room: 1 }, // prettier-ignore
  glass: {
    n: 6,
    tile: [12, 10.5],
    cell: [2, 3.5],
    win: [0.06, 0.62, 1.94, 3.44],
    deep: 0.03,
    gl: 0.3,
    room: 0,
  },
  glass2: {
    n: 7,
    tile: [12, 10.5],
    cell: [3, 3.5],
    win: [0.08, 0.84, 2.92, 3.2],
    deep: 0.05,
    gl: 0.24,
    room: 0,
  },
  shop: {
    n: 8,
    tile: [12, 4.5],
    cell: [12, 4.5],
    win: [0.469, 0.683, 3.969, 3.174],
    deep: 0.16,
    gl: 0.07,
    room: 0,
  },
};
const FAC_f = (x) => (Number.isInteger(x) ? x + '.0' : x.toFixed(4));

const FAC_COMMON = `
varying vec3 vFP;
varying vec3 vFN;
flat varying vec3 vFC;
uniform vec3 facSun;
uniform float facDay;
vec3 facE = vec3(0.0), facNrm = vec3(0.0);
float facK = 0.0, facG = 0.0, facS = 1.0, facR = 0.9, facGate = 1.0;
float fcH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float fcN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fcH(i), fcH(i + vec2(1.0, 0.0)), f.x), mix(fcH(i + vec2(0.0, 1.0)), fcH(i + vec2(1.0, 1.0)), f.x), f.y);
}
// how much of a pixel a line of half width w covers, d from its middle
float fcL(float d, float w, float f) { return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f + 0.35); }
float fcIn(vec2 p, vec4 r) { return min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y)); }

/* things standing out from the wall by e: a ray going into it by s for each metre, looked for between -e and 0.
   fcT how far along it is met, fcD the way that side faces (x, y, or 0 for its front), fcI what it is */
float fcT, fcI;
vec2 fcD;
void fcBox(vec2 q, vec2 s, vec4 r, float e, float id) {
  vec2 g = vec2(abs(s.x) < 1e-4 ? 1e-4 : s.x, abs(s.y) < 1e-4 ? 1e-4 : s.y),
    a = (r.xy - q) / g, b = (r.zw - q) / g, lo = min(a, b), hi = max(a, b);
  float t = max(max(lo.x, lo.y), -e), u = min(min(hi.x, hi.y), 0.0);
  if (t >= u || t >= fcT) return;
  fcT = t;
  fcI = id;
  fcD = t == -e ? vec2(0.0) : lo.x > lo.y ? vec2(-sign(g.x), 0.0) : vec2(0.0, -sign(g.y));
}
`;
// what stands out from each kind of wall. bh: a number of the building's own; wh: of the window's
const FAC_BOXES = [
  // office: concrete fins between the windows on some, ledges along the floors on others
  `if (bh < 0.55) { fcBox(q, s, vec4(-0.14, -9.0, 0.14, 9.0), 0.3 * k, 0.0); fcBox(q, s, vec4(CELL.x - 0.14, -9.0, CELL.x + 0.14, 9.0), 0.3 * k, 0.0); }
  else fcBox(q, s, vec4(-9.0, 3.06, 9.0, 3.3), 0.34 * k, 0.0);
  fcBox(q, s, vec4(w.x - 0.04, w.y - 0.1, w.z + 0.04, w.y), 0.09 * k, 2.0);`,
  // brick: a stone sill, a stone head over the window
  `fcBox(q, s, vec4(w.x - 0.14, w.y - 0.13, w.z + 0.14, w.y), 0.12 * k, 1.0);
  fcBox(q, s, vec4(w.x - 0.2, w.w, w.z + 0.2, w.w + 0.24), 0.045 * k, 1.0);`,
  // stucco: a sill; on half of them a concrete shade over the window, on others a pair of shutters
  `fcBox(q, s, vec4(w.x - 0.12, w.y - 0.1, w.z + 0.12, w.y), 0.1 * k, 1.0);
  if (bh < 0.5) fcBox(q, s, vec4(w.x - 0.2, w.w + 0.1, w.z + 0.2, w.w + 0.2), 0.45 * k, 1.0);
  else if (bh < 0.8) { fcBox(q, s, vec4(w.x - 0.56, w.y - 0.04, w.x - 0.06, w.w + 0.04), 0.05 * k, 3.0); fcBox(q, s, vec4(w.z + 0.06, w.y - 0.04, w.z + 0.56, w.w + 0.04), 0.05 * k, 3.0); }`,
  // deco: a rounded shade over every window, ribs between them, a band at each floor
  `fcBox(q, s, vec4(w.x - 0.24, w.w + 0.08, w.z + 0.24, w.w + 0.24), 0.55 * k, 1.0);
  fcBox(q, s, vec4(w.x - 0.1, w.y - 0.09, w.z + 0.1, w.y), 0.08 * k, 1.0);
  for (float i = -1.0; i < 2.0; i += 1.0) { fcBox(q, s, vec4(i * 0.26 - 0.08, -9.0, i * 0.26 + 0.08, 9.0), 0.1 * k, 0.0); fcBox(q, s, vec4(CELL.x + i * 0.26 - 0.08, -9.0, CELL.x + i * 0.26 + 0.08, 9.0), 0.1 * k, 0.0); }`,
  // apartments: a sill, and some people's air conditioners
  `if (!door) { fcBox(q, s, vec4(w.x - 0.1, w.y - 0.09, w.z + 0.1, w.y), 0.09 * k, 1.0);
    if (wh < 0.3) fcBox(q, s, vec4(w.x + 0.3, w.y - 0.62, w.x + 1.06, w.y - 0.12), 0.34 * k, 4.0); }`,
  // houses: a sill under the white surround, and shutters
  `if (door) { fcBox(q, s, vec4(w.x - 0.14, w.y - 0.15, w.z + 0.14, w.y - 0.1), 0.07 * k, 1.0);
    fcBox(q, s, vec4(w.x - 0.42, w.y - 0.09, w.x - 0.13, w.w + 0.09), 0.04 * k, 3.0); fcBox(q, s, vec4(w.z + 0.13, w.y - 0.09, w.z + 0.42, w.w + 0.09), 0.04 * k, 3.0); }`,
  // a curtain wall: the mullions' caps
  `fcBox(q, s, vec4(-0.035, -9.0, 0.035, 9.0), 0.13 * k, 2.0); fcBox(q, s, vec4(CELL.x - 0.035, -9.0, CELL.x + 0.035, 9.0), 0.13 * k, 2.0);
  fcBox(q, s, vec4(-9.0, 0.55, 9.0, 0.6), 0.05 * k, 2.0);`,
  // the other: a blade of aluminium along every floor to keep the sun off
  `fcBox(q, s, vec4(-9.0, 3.28, 9.0, 3.36), 0.5 * k, 2.0);
  fcBox(q, s, vec4(-0.04, -9.0, 0.04, 9.0), 0.07 * k, 2.0); fcBox(q, s, vec4(CELL.x - 0.04, -9.0, CELL.x + 0.04, 9.0), 0.07 * k, 2.0);`,
];
// the bare wall of each kind: its colour (tint the building's paint), its roughness and small relief
const FAC_WALL = [
  // office: cast panels, one to a window, their joints and stains
  `vec3 c = vec3(0.83, 0.8, 0.735) * tint * (0.95 + 0.08 * fcH(cell + 3.0));
  float j = max(fcL(min(q.x, CELL.x - q.x), 0.009, fx), fcL(min(q.y, CELL.y - q.y), 0.009, fy));
  c *= 1.0 - 0.55 * j; r = 0.8; n.xy += (grain - 0.5) * 0.12 * near;`,
  // brick: every brick its own shade, the mortar set back
  `vec2 b = vec2(along / 0.215, vFP.y / 0.075);
  float row = floor(b.y); b.x += mod(row, 2.0) * 0.5;
  vec2 bf = fract(b); float bi = fcH(vec2(floor(b.x), row) + bh * 40.0);
  float mo = max(fcL(min(bf.x, 1.0 - bf.x) * 0.215, 0.0055, fx * kx), fcL(min(bf.y, 1.0 - bf.y) * 0.075, 0.0055, fy * ky));
  float bk = 1.0 - smoothstep(0.03, 0.08, max(fx, fy));
  vec3 c = mix(vec3(0.36, 0.115, 0.07), mix(vec3(0.47, 0.17, 0.1), vec3(0.24, 0.075, 0.05), bi) * (0.92 + 0.16 * grain), bk) * mix(vec3(1.0), tint, 0.6);
  c = mix(c, vec3(0.5, 0.46, 0.4), mix(0.2, mo, bk) * 0.85); r = 0.92;
  n.y += (smoothstep(0.14, 0.0, bf.y) * -1.0 + smoothstep(0.86, 1.0, bf.y)) * 0.6 * near; n.xy += (vec2(bi, fract(bi * 7.0)) - 0.5) * 0.14 * near;`,
  // stucco: trowelled plaster
  `vec3 c = vec3(0.92, 0.88, 0.8) * tint; r = 0.93;
  n.xy += (vec2(grain, fcN(m * 31.0 + 9.0)) - 0.5) * 0.45 * near; c *= 0.96 + 0.06 * fcN(m * 5.0);`,
  // deco: smooth plaster with three grooves under every floor's line
  `vec3 c = vec3(0.92, 0.88, 0.8) * tint; r = 0.88;
  float gy = 1e3; for (float i = 0.0; i < 3.0; i += 1.0) gy = min(gy, abs(q.y - 0.12 - i * 0.12));
  c *= 1.0 - 0.45 * fcL(gy, 0.018, fy); n.xy += (vec2(grain, fcN(m * 31.0 + 9.0)) - 0.5) * 0.25 * near;`,
  // apartments: painted render, a line at each floor
  `vec3 c = vec3(0.92, 0.88, 0.8) * tint; r = 0.93;
  c *= 1.0 - 0.35 * fcL(min(q.y, CELL.y - q.y), 0.014, fy); n.xy += (vec2(grain, fcN(m * 31.0 + 9.0)) - 0.5) * 0.35 * near;`,
  // houses: overlapping boards
  `float lp = vFP.y / 0.18, lf = fract(lp), lk = 1.0 - smoothstep(0.025, 0.07, fy * ky);
  vec3 c = vec3(0.91, 0.87, 0.785) * tint * (0.98 + 0.03 * fcH(vec2(floor(lp), floor(along / 3.6 + fcH(vec2(floor(lp), 1.0)) * 3.0))));
  c *= mix(0.95, 1.0 - 0.42 * fcL(min(lf, 1.0 - lf) * 0.18, 0.009, fy * ky) - 0.08 * lf, lk); n.y -= 0.1 * lk; r = 0.75;
  c *= 1.0 - 0.06 * near * smoothstep(0.35, 0.8, fcN(vec2(m.x * 1.6, m.y * 60.0)));`,
  // curtain wall: dark glass over the floor's edge
  `vec3 c = vec3(0.07, 0.1, 0.125) * mix(vec3(1.0), tint, 0.5); r = 0.12; g = 0.75;`,
  `vec3 c = vec3(0.4, 0.42, 0.42) * tint; r = 0.45; c *= 1.0 - 0.3 * fcL(q.y - 0.42, 0.008, fy);`,
];
const FAC_MAIN = `
{
  vec3 N = normalize(vFN), T = cross(vec3(0.0, 1.0, 0.0), N), V = vFP - cameraPosition;
  vec2 m = vUv * TILE;
  float along = dot(vFP, T);
  vec2 dx = dFdx(m), dy = dFdy(m);
  float fx = length(vec2(dx.x, dy.x)) + 1e-6, fy = length(vec2(dx.y, dy.y)) + 1e-6,
    kx = clamp(length(vec2(dFdx(along), dFdy(along))) / fx, 0.1, 10.0),
    ky = clamp(length(vec2(dFdx(vFP.y), dFdy(vFP.y))) / fy, 0.1, 10.0),
    f = max(fx, fy);
  vec2 cell = floor(m / CELL);
  float bh = fract(dot(vFC, vec3(913.7, 517.3, 711.1))), fh = fract(dot(N.xz, vec2(0.37, 0.71)) + bh * 3.0) * 60.0;
  vec2 cid = cell + vec2(fh, bh * 71.0);
  facGate = mix(step(fcH(cid * 1.7 + 5.0), 0.8), 0.8, smoothstep(0.8, 1.6, f));
  facNrm = N;
  facK = abs(N.y) > 0.5 ? 0.0 : 1.0 - smoothstep(FARF * 0.55, FARF, f);
  if (facK > 0.0) {
    float k = 1.0 - smoothstep(0.05, 0.13, f), near = 1.0 - smoothstep(0.004, 0.02, f), zi = max(-dot(V, N), 0.02);
    vec2 s = clamp(vec2(dot(V, T) / kx, V.y / ky) / zi, -12.0, 12.0), q = m - cell * CELL;
    s = mix(s, vec2(2e-4), vec2(lessThan(abs(s), vec2(1e-4)))); // (never quite straight on: it is divided by)
    vec3 l = vec3(dot(facSun, T) / kx, facSun.y / ky, dot(facSun, N));
    vec2 ls = -l.xy / max(l.z, 0.03);
    vec3 tint = vColor, col = vec3(0.0), n = vec3(0.0, 0.0, 1.0), em = vec3(0.0);
    float r = 0.9, g = 0.0, dep = 0.0;
    vec2 hp = q, c0 = cell;
    // what stands out: looked for in this window's share of the wall and in the one the eye's ray comes in over
    fcT = 0.0; fcI = -1.0; fcD = vec2(0.0);
    if (k > 0.01) {
      vec2 c1 = floor((m - s * 0.4) / CELL);
      for (int i = 0; i < 2; i++) {
        vec2 cc = i == 0 ? cell : c1;
        if (i == 1 && cc == cell) break;
        float was = fcT;
        fcAll(m - cc * CELL, s, cc, cc + vec2(fh, bh * 71.0), bh, k);
        if (fcT < was) c0 = cc;
      }
    }
    if (fcT < 0.0) {
      dep = fcT;
      hp = m + s * dep - c0 * CELL;
      n = vec3(fcD, fcD == vec2(0.0) ? 1.0 : 0.0);
      float grain = fcN(m * 60.0);
      vec4 w = fcWin(c0);
      if (fcI < 0.5) { col = STANDC * tint * (0.96 + 0.06 * grain); r = 0.85; }
      else if (fcI < 1.5) { col = vec3(0.86, 0.84, 0.79) * mix(vec3(1.0), tint, 0.35) * (0.95 + 0.08 * grain); r = 0.85; }
      else if (fcI < 2.5) { col = vec3(0.5, 0.52, 0.54) * mix(1.0, 0.35, step(bh, 0.35)); r = 0.35; }
      else if (fcI < 3.5) {
        // shutters: louvres in a frame, one colour to a building
        float lf = fract(hp.y / 0.06), ly = 1.0 - smoothstep(0.012, 0.035, fy);
        float sh = fract(bh * 11.0);
        col = sh < 0.24 ? vec3(0.035, 0.07, 0.11) : sh < 0.42 ? vec3(0.05, 0.13, 0.11) : sh < 0.58 ? vec3(0.17, 0.035, 0.03) : sh < 0.84 ? vec3(0.025, 0.027, 0.03) : vec3(0.07, 0.11, 0.05);
        col *= mix(0.85, 0.55 + 0.6 * lf, ly); n.y += (0.5 - lf) * 0.8 * ly; r = 0.6;
      } else if (fcI > 4.5) {
        col = vec3(0.75, 0.72, 0.62); r = 0.4; em = vec3(1.0, 0.72, 0.4) * emissive * 1.3;
      } else {
        // an air conditioner: its grille and the coil's slots
        col = vec3(0.62, 0.62, 0.58);
        if (fcD == vec2(0.0)) { vec2 a = hp - vec2(w.x + 0.3, w.y - 0.62); float gr = step(0.06, a.x) * step(a.x, 0.7) * step(0.06, a.y) * step(a.y, 0.44); col *= 1.0 - gr * mix(0.35, step(0.5, fract(a.y / 0.035)) * 0.75, 1.0 - smoothstep(0.01, 0.03, fy)); }
        else col *= 0.9;
        r = 0.6;
      }
    } else {
      vec4 w = fcWin(cell);
      bool ent = fcEnt(cell);
      float in0 = fcIn(q, w), cov = w.x > w.z ? 0.0 : clamp(min(min(q.x - w.x, w.z - q.x) / fx, min(q.y - w.y, w.w - q.y) / fy) + 0.5, 0.0, 1.0);
      vec3 wc = vec3(0.0), wn = n, wcol = vec3(0.0);
      if (cov < 1.0) {
        float grain = near > 0.0 ? fcN(m * 60.0) : 0.5;
        WALLCODE
        // rain runs down from the sills' ends, dust gathers at the pavement, and no wall is one even colour
        if (w.x < w.z) {
          float dr = smoothstep(w.y - 1.0, w.y - 0.05, q.y) * step(q.y, w.y), ex = min(abs(q.x - w.x), abs(q.x - w.z));
          c *= 1.0 - 0.2 * dr * smoothstep(0.35, 0.0, ex) * fcN(vec2(m.x * 14.0, m.y * 0.7)) * (1.0 - g);
        }
        c *= 0.93 + 0.12 * fcN(m * 0.45 + fh);
        if (vFP.y < 1.3) c *= 1.0 - 0.3 * smoothstep(1.3, 0.1, vFP.y) * (0.5 + 0.5 * fcN(vec2(m.x * 2.0, m.y * 3.0)));
        wcol = c;
      }
      col = wcol;
      if (cov > 0.0) {
        float D = DEEP * k;
        vec2 h = q + s * D, u = vec2(s.x > 0.0 ? w.z - q.x : w.x - q.x, s.y > 0.0 ? w.w - q.y : w.y - q.y) / s;
        vec3 gc; vec3 gn = vec3(0.0, 0.0, 1.0); float gr = 0.05, gg = 1.0;
        if (min(u.x, u.y) < D && in0 > 0.0) {
          // the opening's own side, top or sill
          float t = min(u.x, u.y);
          h = q + s * t; dep = t;
          gn = u.x < u.y ? vec3(-sign(s.x), 0.0, 0.0) : vec3(0.0, -sign(s.y), 0.0);
          gc = REVEALC * (1.0 - 0.45 * t / max(D, 0.01)); gr = 0.85; gg = 0.0;
        } else {
          dep = D;
          h = clamp(h, w.xy, w.zw);
          vec2 z = w.zw - w.xy, p = (h - w.xy) / z;
          // the frame, and the bars that divide the glass
          float fr = max(fcL(min(h.x - w.x, w.z - h.x), FRAMEW, fx), fcL(min(h.y - w.y, w.w - h.y), FRAMEW, fy)), wh = fcH(cid + 0.7);
          vec2 pane = vec2(0.0);
          BARS
          if (ent) {
            // two glazed doors: their stiles, a kick plate, a light over them, a pull handle on each
            float mx = abs(h.x - (w.x + w.z) * 0.5);
            fr = max(fcL(min(h.x - w.x, w.z - h.x), 0.07, fx), fcL(w.w - h.y, 0.07, fy));
            fr = max(fr, max(fcL(mx, 0.06, fx), max(fcL(h.y - 2.2, 0.05, fy), clamp((0.42 - h.y) / fy + 0.5, 0.0, 1.0))));
            fr = max(fr, fcL(mx - 0.15, 0.018, fx) * step(abs(h.y - 1.15), 0.32));
            pane = vec2(step(0.5, p.x), step(2.2, h.y));
          }
          float pr = fcH(cid * 3.1 + pane);
          // the room: a box as wide as the window's share of the wall (offices run on across several)
          vec2 ro = vec2(ROOMW > CELL.x ? mod(m.x + s.x * D, ROOMW) : h.x, h.y);
          vec3 lo = vec3(0.05, 0.12, 0.0), hi = vec3(ROOMW - 0.05, CELL.y - 0.32, 3.4 + 2.2 * fcH(cid + 2.0));
          vec2 rc = ROOMW > CELL.x ? vec2(floor(m.x / ROOMW), cell.y) + fh : cid;
          vec2 tt = (mix(lo.xy, hi.xy, step(0.0, s)) - ro) / s;
          float t = min(min(tt.x, tt.y), hi.z), rh = fcH(rc + 9.0);
          vec3 e = vec3(ro + s * t, t), paint = mix(vec3(0.75, 0.7, 0.6), rh < 0.3 ? vec3(0.45, 0.55, 0.6) : rh < 0.55 ? vec3(0.7, 0.52, 0.42) : vec3(0.72, 0.72, 0.68), 0.6), rm;
          if (t == hi.z) {
            // the far wall: a door, a picture or shelves
            rm = paint;
            float dx0 = hi.x * (0.15 + 0.5 * rh);
            if (e.x > dx0 && e.x < dx0 + 0.85 && e.y < 2.2) rm = vec3(0.22, 0.15, 0.1);
            else if (e.x > dx0 + 1.2 && e.x < dx0 + 2.0 && e.y > 1.35 && e.y < 2.0) rm = mix(vec3(0.5, 0.2, 0.12), vec3(0.12, 0.3, 0.4), fract(rh * 9.0));
          } else if (t == tt.y) rm = s.y > 0.0 ? vec3(0.8) + (ROOMK < 0.5 ? step(0.72, fract(e.z * 0.62)) * step(0.3, fract(e.x * 0.5)) * 1.4 : step(length(vec2(e.x - hi.x * 0.5, e.z - 1.8)), 0.22) * 2.0) : (ROOMK < 0.5 ? vec3(0.2, 0.22, 0.25) : vec3(0.3, 0.17, 0.09) * (0.8 + 0.3 * step(0.5, fract(e.x * 5.0))));
          else rm = paint * 0.8;
          // furniture: seen edge on, a little way in
          float fz = 1.0 + 1.3 * fract(rh * 5.0);
          vec2 fp = ro + s * fz;
          if (t > fz) {
            float x = fp.x - hi.x * (0.3 + 0.3 * fract(rh * 3.0)), y = fp.y - lo.y;
            if (ROOMK < 0.5) {
              if (abs(x) < 0.8 && y > 0.68 && y < 0.74) rm = vec3(0.5, 0.38, 0.25);
              else if (abs(abs(x) - 0.74) < 0.04 && y < 0.7) rm = vec3(0.12);
              else if (abs(x + 0.2) < 0.3 && y > 0.84 && y < 1.2) rm = vec3(0.03, 0.04, 0.06) + vec3(0.1, 0.2, 0.32) * step(rh, 0.6);
              else if (abs(x - 0.5) < 0.24 && y > 0.45 && y < 1.15) rm = vec3(0.06, 0.07, 0.09);
            } else {
              if (abs(x) < 0.95 && y < (abs(x) > 0.75 ? 0.62 : 0.8)) rm = mix(vec3(0.35, 0.33, 0.3), rh < 0.5 ? vec3(0.14, 0.24, 0.28) : vec3(0.42, 0.2, 0.12), 0.7) * (0.8 + 0.2 * step(0.42, y));
              else if (abs(x - 1.25) < 0.025 && y < 1.35) rm = vec3(0.1);
              else if (abs(x - 1.25) < 0.2 - (y - 1.3) * 0.2 && y >= 1.3 && y < 1.62) rm = vec3(1.2, 1.0, 0.7);
            }
          }
          vec3 lamp = texture2DLodEXT(emissiveMap, (cell * CELL + (w.xy + w.zw) * 0.5) / TILE, 0.0).rgb * facGate;
          if (ent) lamp = vec3(0.95, 0.72, 0.45);
          float zc = min(t, t > fz ? fz : t);
          vec3 inside = rm * (facDay * (0.3 * exp(-0.55 * e.z) + 0.035) * GLASST + lamp * emissive * 1.15 * exp(-0.1 * e.z) + vec3(0.004, 0.005, 0.008));
          gc = vec3(0.0); gg = 1.0;
          // blinds part-way down, or curtains, hung just inside
          vec2 bp = h + s * 0.07;
          float bk = ent ? 0.5 : fcH(cid * 2.3 + 11.0), bl = 0.0; vec3 bc = vec3(0.0);
          if (bk < BLINDS) {
            float y0 = w.w - z.y * (0.2 + 0.75 * fract(bk * 37.0)), sl = fract(bp.y / 0.05), sk = 1.0 - smoothstep(0.01, 0.03, fy);
            if (bp.y > y0) { bl = 1.0; bc = vec3(0.7, 0.67, 0.58) * mix(0.8, 0.6 + 0.4 * sl, sk); }
          } else if (bk > CURTAINS) {
            float cw = z.x * (0.14 + 0.16 * fract(bk * 53.0)), x = min(bp.x - w.x, w.z - bp.x);
            if (x < cw) { bl = 1.0; bc = (bk > 0.93 ? vec3(0.5, 0.42, 0.33) : bk > 0.86 ? vec3(0.3, 0.38, 0.43) : vec3(0.72, 0.68, 0.6)) * (0.72 + 0.28 * sin(bp.x * 46.0 + sin(bp.y * 1.7) * 0.6)); }
          }
          vec3 ie = mix(inside, bc * (lamp * emissive * 0.8 + 0.003), bl);
          gc = bc * bl * 0.42 * GLASST;
          // no sheet of glass is quite flat: every pane tips the reflection its own way
          gn.xy = (vec2(pr, fract(pr * 17.0)) - 0.5) * 0.022 + (vec2(fcN(h * 1.3 + pr * 9.0), fcN(h * 1.1 + pr * 5.0 + 7.0)) - 0.5) * 0.02 * k;
          // the frame is in front of all that
          gc = mix(gc, FRAMEC, fr); ie *= 1.0 - fr; gg = 1.0 - fr; gr = mix(0.05, 0.45, fr);
          em = ie * cov;
        }
        col = mix(wcol, gc, cov); g = mix(g, gg, cov); r = mix(r, gr, cov); n = normalize(mix(n, gn, step(0.5, cov)));
        hp = mix(q, h, step(0.5, cov)); dep *= step(0.5, cov);
      }
    }
    // the sun: whatever stands out, or the opening's own edge, may be in its way
    if (l.z > 0.0 && k > 0.0) {
      vec2 qs = hp - ls * dep;
      if (dep > 0.0) facS = clamp(fcIn(qs, fcWin(c0)) / 0.02 + 0.5, 0.0, 1.0);
      vec2 mw = qs + c0 * CELL, ca = floor(mw / CELL), cb = floor((mw - ls * 0.4) / CELL);
      float lim = min(dep, 0.0) - 0.004;
      for (int i = 0; i < 2; i++) {
        vec2 cc = i == 0 ? ca : cb;
        if (i == 1 && cc == ca) break;
        fcT = 0.0;
        fcAll(mw - cc * CELL, ls, cc, cc + vec2(fh, bh * 71.0), bh, k);
        if (fcT < lim) facS = 0.0;
      }
      facS = mix(1.0, facS, k);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, col, facK);
    facNrm = normalize(T * n.x + vec3(0.0, n.y, 0.0) + N * n.z);
    facG = g; facR = r; facE = em;
    // what the glass mirrors: open sky above, the dark shapes of the buildings opposite below a broken skyline
    if (g > 0.0) {
      vec3 rf = reflect(normalize(V), facNrm);
      float az = atan(rf.x, rf.z) * 7.0 + dot(vFP.xz, vec2(0.021, 0.017)), sky = (0.08 + 0.42 * fcH(vec2(floor(az), 3.0))) * clamp(1.0 - vFP.y / 80.0, 0.0, 1.0);
      facG *= mix(0.22, 1.0, smoothstep(sky - 0.012, sky + 0.012, rf.y));
    }
  }
}`;
// the shops at the foot of a building: the painted display stands a good way back behind the glass
const FAC_SHOP = `
{
  vec3 N = normalize(vFN), T = cross(vec3(0.0, 1.0, 0.0), N), V = vFP - cameraPosition;
  vec2 m = vUv * TILE, dx = dFdx(m), dy = dFdy(m);
  float f = max(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))) + 1e-6;
  facNrm = N;
  facK = abs(N.y) > 0.5 ? 0.0 : 1.0 - smoothstep(FARF * 0.4, FARF * 0.7, f);
  if (facK > 0.0) {
    vec2 q = vec2(mod(m.x, TILE.x), m.y), s = clamp(vec2(dot(V, T), V.y) / max(-dot(V, N), 0.02), -9.0, 9.0);
    s = mix(s, vec2(2e-4), vec2(lessThan(abs(s), vec2(1e-4))));
    vec4 w = q.x < 4.5 ? vec4(0.469, 0.683, 3.969, 3.174) : q.x > 7.4 ? vec4(7.844, 0.683, 11.344, 3.174) : vec4(5.06, 0.33, 6.75, 2.97);
    float in0 = fcIn(q, w), day = facDay, grain = fcN(m * 60.0);
    diffuseColor.rgb *= 0.94 + 0.1 * fcN(m * vec2(3.0, 5.0));
    if (in0 > 0.0) {
      vec2 h = q + s * DEEP;
      facG = 1.0; facR = 0.05;
      vec3 l = vec3(dot(facSun, T), facSun.y, dot(facSun, N));
      if (fcIn(h, w) < 0.0) {
        vec2 u = vec2(s.x > 0.0 ? w.z - q.x : w.x - q.x, s.y > 0.0 ? w.w - q.y : w.y - q.y) / s;
        facNrm = u.x < u.y ? -sign(s.x) * T : vec3(0.0, -sign(s.y), 0.0);
        diffuseColor.rgb = vec3(0.035, 0.04, 0.045); facG = 0.0; facR = 0.5;
      } else {
        // the window is a box 1.3 m deep: the display at its back, boarded sides and floor, a white ceiling.
        // (the door is only a door: painted, at the back of its own opening)
        bool shut = q.x > 4.5 && q.x < 7.4;
        vec2 tt = (mix(w.xy, w.zw, step(0.0, s)) - h) / s;
        float t = shut ? 0.0 : min(min(tt.x, tt.y), 1.3), bar = shut ? 0.0 : fcL(min(min(h.x - w.x, w.z - h.x), min(h.y - w.y, w.w - h.y)), 0.045, f);
        vec2 p = h + s * t;
        vec3 c, e = vec3(0.0);
        if (shut || t == 1.3) {
          vec2 uv = (p + vec2(m.x - q.x, 0.0)) / TILE;
          c = textureGrad(map, uv, dFdx(vUv), dFdy(vUv)).rgb;
          e = textureGrad(emissiveMap, uv, dFdx(vUv), dFdy(vUv)).rgb;
        } else {
          float gone = 1.0 - smoothstep(0.02, 0.06, f), lit = 0.62 + 0.38 * smoothstep(0.0, 1.1, t);
          if (t == tt.y) {
            c = s.y > 0.0 ? vec3(0.78, 0.76, 0.72) : vec3(0.3, 0.19, 0.11) * (1.0 - 0.5 * fcL(abs(fract(p.x / 0.14) - 0.5) * 0.14 - 0.07, 0.004, f)) * (0.85 + 0.25 * fcH(vec2(floor(p.x / 0.14), 5.0)));
            if (s.y > 0.0) lit += 1.5 * step(length(vec2(mod(p.x, 0.9) - 0.45, t - 0.7)), 0.06);
          } else {
            // the sides: painted boards, a skirting, a rail along the top, a bill or two stuck up
            c = vec3(0.56, 0.5, 0.42) * (1.0 - 0.3 * gone * fcL(abs(fract(t / 0.13) - 0.5) * 0.13 - 0.065, 0.005, f));
            if (p.y < w.y + 0.12) c *= 0.6;
            if (abs(p.y - 2.75) < 0.025) c *= 0.55;
            float bill = fcH(vec2(floor(m.x / 4.0) + step(0.0, s.x) * 0.37, floor(vFC.x * 900.0)));
            if (bill < 0.4 && t > 0.45 && t < 0.86 && p.y > 1.45 && p.y < 2.05) c = mix(bill < 0.13 ? vec3(0.75, 0.16, 0.12) : bill < 0.27 ? vec3(0.1, 0.3, 0.42) : vec3(0.12, 0.12, 0.13), vec3(0.85, 0.8, 0.66), step(0.08, abs(p.y - 1.86)) * step(0.05, min(t - 0.45, 0.86 - t)));
          }
          c *= lit;
          e = c * vec3(0.8, 0.62, 0.4);
        }
        facE = (c * day * (shut ? 0.3 : 0.42) + e * emissive) * (1.0 - bar);
        diffuseColor.rgb = vec3(0.03) * bar;
        facG = 1.0 - bar; facR = mix(0.05, 0.4, bar);
        float pr = fcH(vec2(floor(m.x / 4.0), 1.0) + vFC.xy * 90.0);
        facNrm = normalize(N + T * (pr - 0.5) * 0.02 + vec3(0.0, (fract(pr * 9.0) - 0.5) * 0.02, 0.0));
        vec3 rf = reflect(normalize(V), facNrm);
        float az = atan(rf.x, rf.z) * 7.0 + dot(vFP.xz, vec2(0.021, 0.017)), sky = 0.08 + 0.42 * fcH(vec2(floor(az), 3.0));
        facG *= mix(0.22, 1.0, smoothstep(sky - 0.012, sky + 0.012, rf.y));
      }
      if (l.z > 0.0) { vec2 qs = h + l.xy / max(l.z, 0.03) * DEEP; facS = clamp(fcIn(qs, w) / 0.02 + 0.5, 0.0, 1.0); }
    }
  }
}`;
const FAC_BARS = {
  office: `fr = max(fr, fcL(h.x - (w.x + w.z) * 0.5, 0.03, fx)); fr = max(fr, fcL(h.y - w.y - z.y * 0.3, 0.022, fy)); pane = vec2(step(0.5, p.x), step(0.3, p.y));`, // prettier-ignore
  brick: `fr = max(fr, max(fcL(h.y - w.y - z.y * 0.5, 0.035, fy), fcL(abs(h.x - (w.x + w.z) * 0.5), 0.03, fx))); pane = step(0.5, p);`, // prettier-ignore
  stucco: `fr = max(fr, fcL(h.x - (w.x + w.z) * 0.5, 0.032, fx)); if (bh > 0.4) fr = max(fr, fcL(h.y - w.y - z.y * 0.68, 0.022, fy)); pane = vec2(step(0.5, p.x), 0.0);`, // prettier-ignore
  deco: `vec2 b3 = vec2(abs(fract(p.x * 4.0 + 0.5) - 0.5) * z.x / 4.0, abs(fract(p.y * 4.0 + 0.5) - 0.5) * z.y / 4.0); fr = max(fr, max(fcL(b3.x, 0.016, fx), fcL(b3.y, 0.016, fy))); pane = floor(p * 4.0);`, // prettier-ignore
  apart: `fr = max(fr, fcL(h.x - (w.x + w.z) * 0.5, 0.034, fx)); if (mod(cell.x, 3.0) == 1.0) fr = max(fr, fcL(h.y - w.y, 0.12, fy)); pane = vec2(step(0.5, p.x), 0.0);`, // prettier-ignore
  house: `fr = max(fr, max(fcL(h.y - w.y - z.y * 0.5, 0.026, fy), fcL(h.x - (w.x + w.z) * 0.5, 0.014, fx))); fr = max(fr, max(fcL(h.y - w.y - z.y * 0.25, 0.01, fy), fcL(h.y - w.y - z.y * 0.75, 0.01, fy))); pane = step(0.5, p);`, // prettier-ignore
  glass: '',
  glass2: `fr = max(fr, fcL(h.x - (w.x + w.z) * 0.5, 0.022, fx)); pane = vec2(step(0.5, p.x), 0.0);`,
};
function W_facadeMat(name, m) {
  const K = FAC_KIND[name];
  if (!K) return m;
  const full = () => Q().env && renderer.capabilities.isWebGL2,
    v = (a) => `vec${a.length}(${a.map(FAC_f).join(', ')})`,
    home = K.room > 0.5;
  m.onBeforeCompile = (sh) => {
    // a lit window carries further through the haze than the wall round it: a skyline at night is its windows
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float facHz = smoothstep(fogNear, fogFar, vFogDepth);
        facHz *= 1.0 - 0.8 * clamp(dot(totalEmissiveRadiance, vec3(0.5)), 0.0, 1.0) * (1.0 - facHz * facHz * facHz);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, facHz);
      #endif`,
    );
    if (!full()) return;
    Object.assign(sh.uniforms, FAC_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFP;\nvarying vec3 vFN;\nflat varying vec3 vFC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFP = (modelMatrix * vec4(position, 1.0)).xyz;\nvFN = mat3(modelMatrix) * normal;\nvFC = color.rgb;'); // prettier-ignore
    const shop = name === 'shop',
      win =
        name === 'apart'
          ? 'return mod(c.x, 3.0) == 1.0 ? vec4(1.031, 0.52, 2.969, 3.0) : WIN;'
          : name === 'house'
            ? 'return c.y < 300.0 && (mod(c.x, 3.0) != 1.0 || mod(c.y, 3.0) == 1.0) ? WIN : vec4(9.0, 9.0, -9.0, -9.0);'
            : 'return WIN;',
      door = name === 'apart' ? 'mod(c.x, 3.0) == 1.0' : name === 'house' ? 'w.x < w.z' : 'false',
      defs =
        `
#define TILE ${v(K.tile)}
#define CELL ${v(K.cell)}
#define WIN ${v(K.win)}
#define DEEP ${FAC_f(K.deep)}
#define FARF 0.45
#define ROOMK ${FAC_f(K.room)}
#define ROOMW ${name === 'glass' || name === 'glass2' ? '6.0' : 'CELL.x'}
#define GLASST ${name === 'glass' ? 'vec3(0.45, 0.6, 0.72)' : name === 'glass2' ? 'vec3(0.42, 0.62, 0.62)' : name === 'office' ? 'vec3(0.72, 0.82, 0.86)' : 'vec3(1.0)'}
#define BLINDS ${home ? '0.26' : '0.34'}
#define CURTAINS ${home ? '0.62' : '1.1'}
#define FRAMEW ${name === 'glass' ? '0.03' : name === 'house' ? '0.045' : '0.055'}
#define FRAMEC ${['office', 'glass', 'glass2'].includes(name) ? '(bh < 0.35 ? vec3(0.03, 0.034, 0.038) : vec3(0.32, 0.34, 0.36))' : name === 'stucco' || name === 'apart' ? '(fract(bh * 5.0) < 0.35 ? vec3(0.05, 0.055, 0.06) : vec3(0.78, 0.77, 0.74))' : 'vec3(0.8, 0.79, 0.76)'}
#define REVEALC ${name === 'brick' ? 'vec3(0.3, 0.1, 0.065)' : name === 'house' ? 'vec3(0.8)' : '(vec3(0.8, 0.77, 0.7) * tint)'}
#define STANDC ${name === 'deco' ? 'vec3(0.95, 0.93, 0.88)' : 'vec3(0.83, 0.8, 0.735)'}
` +
        FAC_COMMON +
        (shop
          ? ''
          : `bool fcEnt(vec2 c) { return ${name === 'house' ? 'false' : 'c.y == 0.0 && mod(c.x, 6.0) == 1.0'}; }
vec4 fcWin(vec2 c) {
  if (fcEnt(c)) return vec4(max(CELL.x * 0.5 - 1.05, 0.06), -0.5, min(CELL.x * 0.5 + 1.05, CELL.x - 0.06), 2.62);
  ${win}
}
void fcAll(vec2 q, vec2 s, vec2 c, vec2 id, float bh, float k) {
  vec4 w = fcWin(c);
  bool door = ${door};
  float wh = fcH(id + 0.7);
  if (fcEnt(c)) {
    // a way in from the street: a canopy over it, a lamp either side
    fcBox(q, s, vec4(w.x - 0.4, w.w + 0.1, w.z + 0.4, w.w + 0.26), 0.75 * k, 2.0);
    if (w.x > 0.4) { fcBox(q, s, vec4(w.x - 0.3, 1.75, w.x - 0.16, 2.1), 0.12 * k, 5.0); fcBox(q, s, vec4(w.z + 0.16, 1.75, w.z + 0.3, 2.1), 0.12 * k, 5.0); }
    return;
  }
  ${FAC_BOXES[K.n]}
}`),
      body = shop ? FAC_SHOP : FAC_MAIN.replace('WALLCODE', FAC_WALL[K.n]).replace('BARS', FAC_BARS[name]);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + defs)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + body)
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, facR, facK);',
      ) // prettier-ignore
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - facK;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nif (facK > 0.0) normal = normalize((viewMatrix * vec4(facNrm, 0.0)).xyz);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 facFar = totalEmissiveRadiance * texture2D(emissiveMap, vUv).rgb${shop ? '' : ' * facGate'};
totalEmissiveRadiance = mix(facFar, facE${shop ? ' + facFar * (1.0 - step(0.001, facG + (1.0 - facS)))' : ''}, facK);`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(${FAC_f(K.gl)}), facG * facK);`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, geometry, directLight );',
          'getDirectionalLightInfo( directionalLight, geometry, directLight );\ndirectLight.color *= mix(1.0, facS, facK);',
        ),
      );
  };
  m.customProgramCacheKey = () => 'fac-' + (full() ? name : 'flat');
  return m;
}
