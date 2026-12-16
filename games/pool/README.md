# 8 Ball Pool

8-ball pool against the computer (Easy, Medium or Hard), with a friend on one device, or online with a
room code.

**Play:** <https://pool.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, mouse, keyboard or a game
controller.

## Rules

Standard 8-ball, kept simple:

- Break from behind the line. The first ball potted after the break makes you solids (1–7) or stripes
  (9–15).
- Pot one of your balls and you shoot again.
- Fouls give the other player ball in hand anywhere on the table: potting the white, hitting nothing,
  hitting the wrong group (or the 8) first, or no ball reaching a cushion after the hit.
- When your group is cleared, pot the 8 to win. Potting it early or with a foul loses. An 8 potted on the
  break goes back on its spot.
- Online, each shot has a 45 second clock; running out is a foul.

## Controls

| Action       | Touch / mouse                         | Keyboard           | Controller         |
| ------------ | ------------------------------------- | ------------------ | ------------------ |
| Aim          | Drag on the table (mouse: just point) | ← → (Shift: fine)  | Left stick / D-pad |
| Fine aim     | Slide the striped strip               | Shift + ← →        | LB / RB            |
| Shoot        | Pull the power bar and let go         | Hold Space, let go | Hold A, let go     |
| Ball in hand | Drag the white                        | WASD               | Right stick        |
| Spin         | Ball button                           |                    | Y                  |
| Menu         | ☰ button                             | Esc                | Start              |

## How it works

`public/js/physics.js` moves the balls in fixed time steps using only `+ - * /` and `sqrt`, so a shot ends
the same way on every device. Online, the room's Durable Object (`src/worker.js`) replays each shot,
applies the rules (`public/js/rules.js`) and sends the result to everyone; the phones replay the same
shot to animate it. The computer player (`public/js/bot.js`) tries its best pots in the real physics in a
Web Worker and picks the one that leaves it best placed.

Tests: `npm test` from the repository root (`test/pool.test.mjs`).
