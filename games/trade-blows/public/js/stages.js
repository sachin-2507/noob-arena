// Where they fight: a few solid blocks, and ledges you can jump up through, some of which move with the match's clock
// (so they stand in the same place on every device).
const { sin, cos, PI } = Math;
/* solid: [left, right, top, bottom]. ledge: { x, y, l (half its length), at(t) -> [dx, dy] }. edge: how far out you may
   fly: left/right, up, down. */
const DEFS = [
  {
    id: 'quay', name: 'Crane Quay', line: 'A barge, two loading decks and a pallet that will not hang still.',
    solid: [[-10.5, 10.5, 0, -2.2]],
    ledge: [{ x: -6.4, y: 3.5, l: 2.3 }, { x: 6.4, y: 3.5, l: 2.3 }, { x: 0, y: 6.7, l: 2, at: (t) => [sin(t * 0.55) * 4.4, sin(t * 1.1) * 0.35] }],
  },
  {
    id: 'loft', name: 'Clock Loft', line: 'Behind the face of the town clock. Mind the time.',
    solid: [[-9.3, 9.3, 0, -1.8]],
    ledge: [{ x: -6.2, y: 4, l: 2, at: (t) => [0, sin(t * 0.7) * 1.1] }, { x: 6.2, y: 4, l: 2, at: (t) => [0, -sin(t * 0.7) * 1.1] }, { x: 0, y: 6.9, l: 2.4 }],
  },
  {
    id: 'roofs', name: 'Market Roofs', line: 'Two roofs, one alley, and an awning over the gap.',
    solid: [[-12.6, -2.7, 0, -9], [2.7, 12.6, 0, -9]],
    ledge: [{ x: 0, y: 3.4, l: 2.7 }, { x: -8.4, y: 3.9, l: 1.9 }, { x: 8.4, y: 3.9, l: 1.9 }],
  },
  {
    id: 'mill', name: 'Windmill Hill', line: 'Four sails, always turning. Pick one and hold on.',
    solid: [[-9.8, 9.8, 0, -2.4]],
    ledge: [0, 1, 2, 3].map((i) => ({ x: 0, y: 6.5, l: 1.5, arm: i, at: (t) => { const a = t * 0.26 + (i * PI) / 2 + 0.4; return [cos(a) * 4.2, sin(a) * 4.2]; } })),
  },
]; // prettier-ignore
const EDGE = { x: 20.5, up: 15.5, down: -11.5 };
export const STAGES = DEFS.map((d, i) => ({ i, edge: EDGE, spawn: d.id === 'roofs' ? [-8, 8, -4.4, 4.4] : [-6.5, 6.5, -2.4, 2.4], ...d })); // prettier-ignore
export const stageAt = (i) => STAGES[Math.max(0, Math.min(STAGES.length - 1, i | 0))];
/** Where a ledge is at time t (seconds). */
export function ledgeAt(p, t, o) {
  if (p.at) {
    const d = p.at(t);
    o.x = p.x + d[0];
    o.y = p.y + d[1];
  } else {
    o.x = p.x;
    o.y = p.y;
  }
  return o;
}
/** Is there floor somewhere below x (not only air)? */
export const overFloor = (S, x) => S.solid.some((s) => x > s[0] && x < s[1]);
