# Carrom

Classic carrom against the computer (Easy, Medium or Hard), pass-and-play on one device, or online with
a room code.

**Play:** <https://carrom.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, mouse, keyboard or a game
controller.

## Rules

Two players: one plays the white coins from the bottom, the other the black coins from the top.

- Place the striker on your baseline and flick it. Pocket one of your coins and you go again.
- The red queen can be pocketed once you have pocketed a coin. Cover her by pocketing one of your coins on
  the same or the next shot, or she goes back to the centre.
- Pocketing the striker is a foul: your turn ends and one of your pocketed coins comes back.
- Coins of the other colour that you pocket count for your opponent.
- You can't pocket your last coin before the queen is covered (it comes back).
- Pocket all nine with the queen covered to win the board. The score is the coins your opponent has left,
  plus 3 if you covered the queen.

## Controls

| Action       | Touch / mouse                                        | Keyboard           | Controller         |
| ------------ | ---------------------------------------------------- | ------------------ | ------------------ |
| Move striker | Slide the bar under the board                        | A / D              | Left stick         |
| Aim          | Drag on the board (mouse: just point)                | ← → (Shift: fine)  | Right stick, D-pad |
| Shoot        | Pull the power bar, or pull the striker back, let go | Hold Space, let go | Hold A, let go     |
| Menu         | ☰ button                                            | Esc                | Start              |

## How it works

Same design as [8 Ball Pool](../pool/): deterministic physics (`public/js/physics.js`), rules in
`public/js/rules.js`, a computer player that tests shots (including bank shots) in the real physics, and a
Durable Object per online room that replays every shot.

Tests: `npm test` from the repository root (`test/carrom.test.mjs`).
