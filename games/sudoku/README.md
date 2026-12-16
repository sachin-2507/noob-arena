# Sudoku

Sudoku puzzles from Easy to Expert, plus a Daily puzzle that is the same for everyone each day.

**Play:** <https://sudoku.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, mouse, keyboard or a game
controller. Light and dark themes.

## Features

- Every puzzle is made fresh on your device and has exactly one solution. Levels are graded by the
  solving techniques they need, not just by how many numbers are given.
- Notes (pencil marks), auto-notes, hints, undo, and highlighting of the row, column, box and matching
  numbers.
- Three mistakes end the game (you get one second chance); the limit can be turned off in Settings.
- Your game is saved when you leave. Stats per level: games won, best and average time, streaks.

## Controls

| Action      | Touch / mouse      | Keyboard          | Controller      |
| ----------- | ------------------ | ----------------- | --------------- |
| Pick a cell | Tap it             | Arrows / WASD     | D-pad           |
| Enter       | Tap a number below | 1–9 (Shift: note) | LB / RB pick, A |
| Notes       | Pencil button      | N                 | X               |
| Erase       | Eraser button      | Backspace         | B               |
| Undo / hint | Buttons            | Z / H             | Back / Y        |
| Pause       | Pause button       | Esc / P           | Start           |

## How it works

`public/js/engine.js` has the solver (bitmask backtracking), the generator and the grader. Tests:
`npm test` from the repository root (`test/engine.test.mjs`).
