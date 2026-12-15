# Balloon Splash

An online water-balloon fight. Pick a cute otter, crack loot crates, grab airdrops and soak your friends
until they flop over. Up to 6 players per room, with bots filling the empty spots.

**Play:** <https://balloon-splash.noob-arena.workers.dev>

Works with mouse and keyboard, touch (with movable buttons and gyro aiming) and game controllers
(Xbox, PlayStation and Nintendo button names). All controls can be changed in **Controls & settings**.

## Run it

From the repository root:

```bash
npm install
npm run dev -w games/balloon-splash
```

Open <http://localhost:8787>. Add `?debug` to the URL on localhost to get `window.BS`, a handle to the
game state for testing in the browser console.

## How it works

- **No build step.** `public/index.html` loads [Three.js](https://threejs.org/) r149 from a CDN, then
  the files in `public/js/` in order. They are plain scripts sharing one global scope, so a file can use
  anything declared in a file loaded before it. `npm run check` fails if two files declare the same name.
- **Online play.** Each room code maps to a Durable Object in `src/worker.js` that only relays messages
  between players (max 6). The first player in a room is the host: their browser runs the bots, crates
  and airdrops and sends the results to everyone else. If the host leaves, the next player takes over.

## Code map (`public/js/`)

| File          | What's in it                                                |
| ------------- | ----------------------------------------------------------- |
| `core.js`     | Helpers, random numbers, device detection, the renderer     |
| `world.js`    | The lakeside town: sky, terrain, collisions, buildings      |
| `effects.js`  | Water spray and splash particles                            |
| `audio.js`    | Sound effects made with the Web Audio API                   |
| `defs.js`     | Balloon types and abilities                                 |
| `otters.js`   | The otter characters: model, poses, faces, ragdoll          |
| `state.js`    | Saved settings, default key and button bindings, game state |
| `combat.js`   | Balloon flight, splashes, damage, abilities                 |
| `loot.js`     | Crates, items, pickups, supply drops                        |
| `movement.js` | Character movement and collisions                           |
| `bots.js`     | Bot behaviour                                               |
| `player.js`   | Player controls, throwing, camera                           |
| `hud.js`      | On-screen HUD, minimap, prompts, kill feed                  |
| `match.js`    | Starting and ending matches                                 |
| `net.js`      | Online rooms and host sync                                  |
| `menu.js`     | Main menu, character picker, room screens, control hints    |
| `input.js`    | Keyboard, mouse and touch input                             |
| `gamepad.js`  | Controller input, menu navigation, rumble, aim assist       |
| `gyro.js`     | Gyro aiming on phones and tablets                           |
| `settings.js` | Controls & settings screen and the touch layout editor      |
| `main.js`     | Frame loop, automatic quality, start-up                     |
