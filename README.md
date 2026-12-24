# Noob Arena

Free browser games to play with friends. No downloads, no sign-ups: open a link and play on a phone,
tablet, laptop or with a controller.

**Play:** <https://lobby.noob-arena.workers.dev>

| Game                                      | What it is                                                                                           | Live                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| [Stowaway](games/stowaway/)               | Hidden roles on a ship at night in 3D: up to 30 aboard, voice you only hear up close, bots.          | <https://stowaway.noob-arena.workers.dev>        |
| [Powder Hound](games/powder-hound/)       | Downhill snowboarding: three mountains of deep powder, tricks, rivals and an avalanche behind you.   | <https://powder-hound.noob-arena.workers.dev>    |
| [Apex Circuit](games/apex-circuit/)       | A realistic GT race: ten cars, one hillside circuit, sun or rain, a cockpit view and TV replays.     | <https://apex-circuit.noob-arena.workers.dev>    |
| [Knee Down](games/knee-down/)             | Grand prix motorcycles: five circuits, 12 on the grid, a championship, up to 8 friends online.       | <https://knee-down.noob-arena.workers.dev>       |
| [Hill Bomb](games/hill-bomb/)             | Downhill longboarding: three mountain roads, traffic, rivals, hand-down slides and close passes.     | <https://hill-bomb.noob-arena.workers.dev>       |
| [Trade Blows](games/trade-blows/)         | Eight craftspeople fight with their tools and knock each other off the stage. Bots or 4 online.      | <https://trade-blows.noob-arena.workers.dev>     |
| [Rocket Rustlers](games/rocket-rustlers/) | Outlaws with steam rocket packs: guns, dynamite, four modes, bots or up to 8 friends online.         | <https://rocket-rustlers.noob-arena.workers.dev> |
| [Cypher Club](games/cypher-club/)         | A hip hop club that never stops: 32 moves, your own routines, battles, a bar, up to 14 online.       | <https://cypher-club.noob-arena.workers.dev>     |
| [Rat Rollers](games/rat-rollers/)         | A fluffy rat on a rolling cheese wheel: 35 courses in six worlds, bots, or up to 8 friends online.   | <https://rat-rollers.noob-arena.workers.dev>     |
| [Chameleon Hide](games/chameleon-hide/)   | Paint your body to match the room and hide in plain sight. Five modes, bots or up to 10 friends.     | <https://chameleon-hide.noob-arena.workers.dev>  |
| [Squad Surge](games/squad-surge/)         | 3D superhero co-op: four heroes against robot armies and a giant mech, with bots or friends online.  | <https://squad-surge.noob-arena.workers.dev>     |
| [8 Ball Pool](games/pool/)                | 8-ball pool against the computer, pass-and-play, or online with a friend.                            | <https://pool.noob-arena.workers.dev>            |
| [Carrom](games/carrom/)                   | Classic carrom: pocket your coins and cover the queen. Computer, pass-and-play or online.            | <https://carrom.noob-arena.workers.dev>          |
| [Chess](games/chess/)                     | Chess with every rule. Four computer levels, pass-and-play, or online with clocks.                   | <https://chess.noob-arena.workers.dev>           |
| [Sudoku](games/sudoku/)                   | Fresh puzzles with one answer each, Easy to Expert, plus a Daily puzzle.                             | <https://sudoku.noob-arena.workers.dev>          |
| [Saddle Smash](games/saddle-smash/)       | A 3D horse race: gallop, jump fences and knock rival riders out of the saddle.                       | <https://saddle-smash.noob-arena.workers.dev>    |
| [Palmora](games/palmora/)                 | Open-world crime story by the sea: two partners, gunfights, robberies, police, cars, planes, boats.  | <https://palmora.noob-arena.workers.dev>         |
| [Jet Rush](games/jet-rush/)               | Hover-jet racing on five tracks with tunnels and bridges. Race bots or friends, upgrade your jet.    | <https://jet-rush.noob-arena.workers.dev>        |
| [Ludo](games/ludo/)                       | The classic board game online with friends or bots. Earn coins, upgrade your tokens, board and dice. | <https://ludo.noob-arena.workers.dev>            |
| [Balloon Splash](games/balloon-splash/)   | Online water-balloon fight with cute otters, loot crates, airdrops and abilities.                    | <https://balloon-splash.noob-arena.workers.dev>  |

The [lobby](lobby/) lists every game and can be installed as a home-screen app (iPhone: Safari → Share →
Add to Home Screen). Games open inside it, full screen.

Everything runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/): static files for the
games, plus a small Worker per game for online rooms.

## Project layout

```
noob-arena/
├── lobby/                     the games list (lobby.noob-arena.workers.dev)
│   ├── public/                page, styles, games list (js/games.js), app icons, offline support
│   ├── src/worker.js          serves the page and runs each game under /play/<game>/
│   └── wrangler.jsonc
├── games/
│   ├── balloon-splash/        one folder per game, each its own Worker
│   │   ├── public/            the game: index.html, css/, js/ (no build step)
│   │   ├── src/worker.js      online rooms (a Durable Object per room)
│   │   └── wrangler.jsonc
│   ├── jet-rush/              3D hover-jet racing, with test/ for the tracks and maths
│   ├── palmora/               open-world city (three.js, single player, no Durable Objects)
│   ├── saddle-smash/          3D horse race (three.js, bots), with test/ for the race physics
│   ├── squad-surge/           3D superhero co-op (three.js, bots, online rooms), test/ plays whole missions
│   ├── stowaway/              3D hidden-role game (three.js, bots, rooms for 30, voice), test/ plays whole rounds
│   ├── powder-hound/          3D downhill snowboarding (three.js, single player), test/ rides every mountain
│   ├── apex-circuit/          3D GT race (three.js, single player), with test/ for the cars and whole races
│   ├── knee-down/             3D motorcycle grand prix (three.js, bots, online rooms), test/ rides every circuit
│   ├── hill-bomb/             3D downhill longboarding (three.js, single player), test/ rides every road
│   ├── trade-blows/           3D platform brawler (three.js, bots, online rooms), with test/ for the fighting
│   ├── rocket-rustlers/       3D side-on shooter (three.js, bots, online rooms), with test/ for the physics
│   ├── cypher-club/           3D hip hop club (three.js, music made by code, bots, online rooms), with test/
│   ├── rat-rollers/           3D rats on cheese wheels (three.js, bots, online rooms), test/ rolls every course
│   ├── pool/, carrom/         8 Ball Pool and Carrom: deterministic physics, bots, online rooms, test/
│   ├── chess/, sudoku/        Chess (rules engine, bot, online clocks) and Sudoku (generator), test/
│   └── ludo/                  same layout, plus test/ for the rules and bots
├── scripts/                   dev.mjs (runs everything locally), check.mjs (checks before deploy)
└── .github/workflows/         CI: check every push, deploy pushes to main
```

## Getting started

You need [Node.js](https://nodejs.org/) 20 or newer (`.nvmrc` pins 24 for `nvm use`).

```bash
npm install
npm run dev
```

Then open <http://localhost:8787>. This runs the lobby and every game together, the same way they run
live, including online rooms (open the game in two tabs to play against yourself).

To work on one game alone: `npm run dev -w games/ludo` (or `games/balloon-splash`).

| Command          | What it does                                                  |
| ---------------- | ------------------------------------------------------------- |
| `npm run dev`    | Run the lobby and all games locally                           |
| `npm test`       | Run the unit tests (`games/*/test/*.test.mjs`)                |
| `npm run check`  | Formatting, tests, script checks and a dry-run build (CI)     |
| `npm run format` | Format everything with Prettier                               |
| `npm run deploy` | Deploy all Workers by hand (needs `npx wrangler login` first) |

## Deploying

Pushing to `main` deploys automatically. The [CI workflow](.github/workflows/ci.yml) runs
`npm run check` on every push and pull request, and when `main` passes it deploys the games first and then
the lobby.

It needs two repository secrets (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token made from the **Edit Cloudflare Workers** template.
- `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID (`npx wrangler whoami` shows it).

## Adding a game

1. Make a folder in `games/<your-game>/` with `public/`, `wrangler.jsonc` (a unique `name`) and a
   `package.json` with `dev`, `dry` and `deploy` scripts (copy them from Ludo or Balloon Splash).
   Plain `<script src>` files and ES modules (`<script type="module">`) both work; tests go in
   `games/<your-game>/test/*.test.mjs` and run with `npm test`.
2. Use relative URLs in the game (`css/style.css`, not `/css/style.css`), so it also works under
   `/play/<your-game>/` inside the lobby.
3. In the lobby:
   - add the game to `lobby/public/js/games.js` with a 16:9 picture in `lobby/public/img/` (960×540 JPEG,
     about 60–90 KB: it fills the lobby's banner when the game is picked), a `genre`, a `cat` (the
     lobby filter: `action`, `racing` or `board`), a `save` (the start of the game's localStorage key,
     so its NEW badge goes once a player has a save) and an `about` description (goal, how to play,
     controls) for the lobby's "How to play" button; put a 480×270 copy of the picture, same name, in
     `lobby/public/img/t/` (the game cards use it); add both pictures to `SHELL` in
     `lobby/public/sw.js` and bump its version, there and in the `?v=` numbers in
     `lobby/public/index.html`;
   - add a service binding in `lobby/wrangler.jsonc` and a line in the `GAMES` map in
     `lobby/src/worker.js`.
4. Run `npm install` once, so `package-lock.json` lists the new game (CI's `npm ci` fails otherwise),
   then `npm run check`. It fails if one of the lobby steps is missing.

## Contributing

Ideas, bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
