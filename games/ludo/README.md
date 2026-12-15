# Ludo

The classic board game, online. Play with friends in a private room or against bots, earn coins by
winning and capturing, and spend them in the shop on new tokens, boards, dice and move trails.

**Play:** <https://ludo.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, mouse, keyboard or a game
controller.

## Rules

Standard Ludo, 2 to 4 players:

- Roll a 6 to bring a token out of your base. A 6 also gives you another roll; three 6s in a row lose the turn.
- Land on another player's token to send it back to their base (and roll again). Squares with a star,
  and each colour's start square, are safe.
- Go once round the board and up your home column. You need the exact number to reach home.
- First to get every token home wins; the others keep playing for 2nd and 3rd.

**Quick** mode uses 2 tokens that start already out, for games of a few minutes.

## Spectators

Up to 4 people play in an online room and up to 6 more can watch the game live. Anyone who joins when
the seats are full, or while a game is running, becomes a spectator automatically; you can also pick
**Just watch** when joining. Between games, spectators can take a free seat and players can switch to
watching. Spectators see every roll and move as it happens and can send emotes, but can't play and
don't earn coins.

## Controls

| Action       | Touch / mouse          | Keyboard       | Controller        |
| ------------ | ---------------------- | -------------- | ----------------- |
| Roll         | Tap your dice or board | Space / Enter  | A (bottom button) |
| Pick a token | Tap it                 | Arrows, or 1–4 | D-pad, LB / RB    |
| Move it      | Tap it (or its target) | Space / Enter  | A                 |
| Menu         | ☰ button              | Esc / P        | Start             |
| Back         | Back button            | Esc            | B (right button)  |

When only one move is possible it is made for you (turn this off in Settings).

## Coins and the shop

Coins are saved in the browser (localStorage), so they belong to that browser and device.

- Daily bonus: 50 coins on the first day, 10 more for each day in a row after that (up to 110).
- After a game: 120 / 60 / 25 / 10 coins by place in a 4-player game (less with fewer players),
  +10 per capture. Online games pay ×1.5; hard bots ×1.4, easy bots ×0.6; Quick mode ×0.6.
- Prices and items are in `public/js/skins.js`; payouts are in `public/js/store.js`.

## Run it

From the repository root:

```bash
npm install
npm run dev
```

Then open <http://localhost:8787/play/ludo/> (inside the lobby) and use two tabs to play online
against yourself. Each browser gets its own player id, so for the second player use another browser,
a private window, or the other address (`127.0.0.1` vs `localhost`).

Add `?debug` to the URL on localhost to get `window.LUDO`, a handle to the game for testing.

```bash
npm test          # rules and bot tests
```

## How it works

- **No build step.** The page loads `public/js/main.js` as an ES module, which imports the rest.
- **Shared rules.** `rules.js` (the game), `bots.js` (bot moves) and `driver.js` (turn timing, bot
  turns) run both in the browser for games against bots and on the server for online rooms.
- **Online rooms** (`src/worker.js`): one Durable Object per room code. The server owns the game: it
  rolls the dice (`crypto.getRandomValues`), checks every move and plays the bots, so a player can't
  cheat by changing the page. Players who drop out get their seat back when they reconnect (90 s);
  a player who misses two turns in a row is played by a bot until they act again. Spectators get the same live updates;
  the server ignores any roll or move they send.

| File                  | What's in it                                                  |
| --------------------- | ------------------------------------------------------------- |
| `public/js/rules.js`  | Board size, safe squares, rolling, moving, capturing, ranking |
| `public/js/bots.js`   | Bot move choice for easy, normal and hard                     |
| `public/js/driver.js` | Runs a game: turn order, delays, bot turns, timeouts          |
| `public/js/board.js`  | Where each square is on the 15×15 grid                        |
| `public/js/render.js` | Draws the board and tokens on a canvas, move animations       |
| `public/js/skins.js`  | Shop items, board themes, token drawings, trails              |
| `public/js/store.js`  | Coins, owned items, daily bonus, rewards (localStorage)       |
| `public/js/net.js`    | WebSocket connection with automatic reconnect                 |
| `public/js/main.js`   | Screens, game flow, input, shop and results                   |
| `src/worker.js`       | The online room server                                        |
