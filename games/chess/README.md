# Chess

Chess with every rule, against the computer (Easy, Medium, Hard or Expert), pass-and-play on one device,
or online with friends.

**Play:** <https://chess.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, mouse, keyboard or a game
controller.

## Features

- All the rules: castling, en passant, promotion (pick the piece), check, checkmate, stalemate, threefold
  repetition, the 50-move rule and insufficient material.
- Against the computer: take moves back, ask for a hint, and your game is saved if you close the page.
- Online rooms: choose a clock (none, 1, 3+2, 5, 10 or 30 minutes), offer a draw, resign, ask for a
  rematch with colours swapped. Up to 6 people can watch. A player whose connection drops has 60 seconds
  to come back.
- Look back through the moves, board and piece themes, and sounds.

## Controls

| Action      | Touch / mouse                       | Keyboard                   | Controller |
| ----------- | ----------------------------------- | -------------------------- | ---------- |
| Move        | Tap a piece, tap a square (or drag) | Arrows, then Space / Enter | D-pad, A   |
| Cancel      | Tap the piece again                 | Esc                        | B          |
| Undo / hint | Buttons under the board             | U / H                      | X hints    |
| Flip board  | Menu                                | F                          | Y          |
| Look back   | Tap a move in the list              | , and .                    |            |
| Menu        | ☰ button                           | M / Esc                    | Start      |

## How it works

`public/js/chess.js` is the rules engine (checked against the standard perft counts in
`test/chess.test.mjs`). `public/js/ai.js` is the computer player, an alpha-beta search with a
transposition table that runs in a Web Worker. Online, the room's Durable Object (`src/worker.js`) checks
every move and runs the clocks.
