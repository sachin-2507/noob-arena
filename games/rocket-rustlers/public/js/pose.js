// A pose as plain numbers: no graphics in here, so that the moves can be tested in Node.
/* ---- what a pose is made of ----
   Angles in radians, lengths in metres for a body 0.95 m at the hips. Sides: L is the dancer's left (+x), and every
   sideways number is "outwards", so the same numbers on both sides make a mirror image.
   hx hy hz   the hips, from where they are when standing    hp hw hr   lean forward, turn left, tip to the left
   sp sw sr / cp cw cr / np nw nr   the same for waist, chest and head
   hs         rolls the body about its own length            ry         turns everything about the spot
   gnd        1: the body rests on the floor        wk  the right eye shut (a wink)        ec  both eyes shut
   per foot:  x y z on the floor (y lift), w toes out, p heel up (minus: toes up), b 1: measured from the hips instead,
              k knee out, f toes pointed (when b)
   per hand:  x y z from the middle of the chest, b 1: on the floor, e elbow up, h wrist bent, s shoulder shrugged */
const BODY = ['hx', 'hy', 'hz', 'hp', 'hw', 'hr', 'hs', 'sp', 'sw', 'sr', 'cp', 'cw', 'cr', 'np', 'nw', 'nr', 'ry', 'gnd', 'wk', 'ec']; // prettier-ignore
const FOOT = ['x', 'y', 'z', 'w', 'p', 'b', 'k', 'f'];
const HAND = ['x', 'y', 'z', 'b', 'e', 'h', 's'];
export const CH = [
  ...BODY,
  ...FOOT.map((k) => `fL${k}`),
  ...FOOT.map((k) => `fR${k}`),
  ...HAND.map((k) => `aL${k}`),
  ...HAND.map((k) => `aR${k}`),
];
const REST = { fx: 0.11, fw: 0.18, ax: 0.27, ay: -0.2, az: 0.07 };
/** Standing at ease. */
export function rest(c = {}) {
  for (const k of CH) c[k] = 0;
  c.fLx = c.fRx = REST.fx;
  c.fLw = c.fRw = REST.fw;
  c.aLx = c.aRx = REST.ax;
  c.aLy = c.aRy = REST.ay;
  c.aLz = c.aRz = REST.az;
  c.hy = -0.012;
  return c;
}
const SIDE = new Set(['hx', 'hw', 'hr', 'hs', 'sw', 'sr', 'cw', 'cr', 'nw', 'nr', 'ry']);
/** The same pose the other way round. */
export function mirror(c) {
  for (const k of BODY) if (SIDE.has(k)) c[k] = -c[k];
  for (const k of FOOT) [c[`fL${k}`], c[`fR${k}`]] = [c[`fR${k}`], c[`fL${k}`]];
  for (const k of HAND) [c[`aL${k}`], c[`aR${k}`]] = [c[`aR${k}`], c[`aL${k}`]];
  return c;
}
