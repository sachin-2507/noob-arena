// Board geometry on a 15 x 15 grid (x right, y down), in the standard orientation where red's
// base is bottom-left. Coordinates are cell centres, so (0.5, 0.5) is the top-left cell.
import { START, HOME, LAST_TRACK } from './rules.js';

// The shared track, starting on red's start square and going clockwise.
const RUN = [
  [6, 13, 0, -1, 5], // up the bottom arm
  [5, 8, -1, 0, 6], // left along the left arm
  [0, 7, 0, -1, 1],
  [0, 6, 1, 0, 6], // right
  [6, 5, 0, -1, 6], // up the top arm
  [7, 0, 1, 0, 1],
  [8, 0, 0, 1, 6], // down
  [9, 6, 1, 0, 6], // right along the right arm
  [14, 7, 0, 1, 1],
  [14, 8, -1, 0, 6], // left
  [8, 9, 0, 1, 6], // down the bottom arm
  [7, 14, -1, 0, 2],
];
export const TRACK_CELLS = [];
for (const [x, y, dx, dy, n] of RUN) for (let i = 0; i < n; i++) TRACK_CELLS.push([x + dx * i, y + dy * i]);

// Each color's home column (5 cells) runs from the edge toward the centre.
const HOME_COL = [
  [7, 13, 0, -1],
  [1, 7, 1, 0],
  [7, 1, 0, 1],
  [13, 7, -1, 0],
];
export const BASES = [
  [0, 9],
  [0, 0],
  [9, 0],
  [9, 9],
]; // top-left cell of each 6 x 6 base
export const CENTRE_SPOT = [
  [7.5, 8.6],
  [6.4, 7.5],
  [7.5, 6.4],
  [8.6, 7.5],
]; // where finished tokens gather (inside their colour's triangle)

/** Centre of the cell for color c at position p (base spots for p = -1 need the token index k). */
export function cellFor(c, p, k = 0) {
  if (p === -1) {
    const [bx, by] = BASES[c];
    return [bx + 1.75 + (k % 2) * 2.5, by + 1.75 + Math.floor(k / 2) * 2.5];
  }
  if (p <= LAST_TRACK) {
    const [x, y] = TRACK_CELLS[(START[c] + p) % 52];
    return [x + 0.5, y + 0.5];
  }
  if (p < HOME) {
    const [x, y, dx, dy] = HOME_COL[c];
    const i = p - LAST_TRACK - 1;
    return [x + dx * i + 0.5, y + dy * i + 0.5];
  }
  return CENTRE_SPOT[c];
}

/** Rotate a board point so that color `me` sits bottom-left (quarter turns anticlockwise). */
export function rotate([x, y], me) {
  for (let i = 0; i < me; i++) [x, y] = [y, 15 - x];
  return [x, y];
}
