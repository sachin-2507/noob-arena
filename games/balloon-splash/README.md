# Balloon Splash

An online water-balloon fight in a town by a mountain lake. Pick an otter, crack loot crates, grab airdrops and
soak your friends until they flop over. Up to 6 players per room, with bots filling the empty spots.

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

| File          | What's in it                                                                         |
| ------------- | ------------------------------------------------------------------------------------ |
| `core.js`     | Helpers, random numbers, device detection                                            |
| `real.js`     | Real-looking surfaces, light, sky, trees and grass (shared with the other games)     |
| `cars.js`     | The parked cars and vans (shared with the other games)                               |
| `flesh.js`    | Skin and bodies on bones (shared with Morph Mayhem)                                  |
| `fur.js`      | The otters' bodies: real fur, wet and dry, and wet eyes                              |
| `stage.js`    | The renderer, camera, sky and sunlight                                               |
| `post.js`     | The last touch on every picture: glow, colours, drops of water on the lens           |
| `map.js`      | The lie of the land and everything solid: heights, houses, stairs, props, collisions |
| `far.js`      | The mountains, woods and far shore round the lake                                    |
| `land.js`     | The ground, the lake, grass, flowers and trees                                       |
| `houses.js`   | How the houses look                                                                  |
| `town.js`     | Everything else that stands in the town: square, market, harbour, beach, farm        |
| `effects.js`  | Splashes, drops, puddles, burst balloons                                             |
| `audio.js`    | Sound effects made with the Web Audio API                                            |
| `defs.js`     | Balloon types and abilities                                                          |
| `otters.js`   | How the otters move: walking, galloping, swimming, faces, ragdoll                    |
| `state.js`    | Saved settings, default key and button bindings, game state                          |
| `powers.js`   | How the abilities look: wave, whirlpool, geyser, storm cloud                         |
| `combat.js`   | Balloon flight, splashes, damage, abilities                                          |
| `goods.js`    | How crates, items and beach balls look                                               |
| `loot.js`     | Crates, items, pickups, supply drops                                                 |
| `movement.js` | Character movement and collisions                                                    |
| `nav.js`      | Ways through the town for the bots                                                   |
| `bots.js`     | Bot behaviour                                                                        |
| `player.js`   | Player controls, throwing, camera                                                    |
| `hud.js`      | On-screen HUD, minimap, prompts, kill feed                                           |
| `match.js`    | Starting and ending matches                                                          |
| `net.js`      | Online rooms and host sync                                                           |
| `menu.js`     | Main menu, character picker, room screens, control hints                             |
| `input.js`    | Keyboard, mouse and touch input                                                      |
| `gamepad.js`  | Controller input, menu navigation, rumble, aim assist                                |
| `gyro.js`     | Gyro aiming on phones and tablets                                                    |
| `settings.js` | Controls & settings screen and the touch layout editor                               |
| `main.js`     | Frame loop, automatic quality, start-up                                              |

`test/map.mjs` walks the whole map without a browser: nobody can get stuck anywhere, nothing solid can be run or thrown
through, every stair leads onto its roof, and there is a way to every crate.

## The otters

`sculpt/` holds the tool the otter was made with: its shape is worked out from soft blobs and lines in the browser and
saved to `public/assets/otter/`. The game only loads the finished files.

## Credits

Asphalt, concrete, brick, paving and metal textures: [Poly Haven](https://polyhaven.com) (CC0). Everything else (otters,
town, water, sounds) is made in code.
