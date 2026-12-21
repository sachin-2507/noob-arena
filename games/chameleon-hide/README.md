# Chameleon Hide

Paint-to-hide 3D multiplayer camouflage party game. Chameleons start as blank white mannequins and paint themselves directly onto walls, murals, glossy pillars, and props to vanish in plain sight while the Hunter scans the room before time runs out.

**Play:** <https://chameleon-hide.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## How it works (Official _MECCHA CHAMELEON_ rules)

- **3 Body Types:** Choose **Standard**, **Cube**, or **Chubby** to fit doorways, crates, or cushions.
- **4 Modes:** **Classic**, **Infection** (caught Hiders become Hunters!), **Double** (everyone hides first, then everyone hunts!), and **Reverse Chicken** (Hunters see painted disguises first).
- **Hide & Paint Phase (60s–200s):** Walk freely, jump into any wall (`Space` / `G`) to **cling & climb up to the ceiling** (`W` / `S` or `Space` / `Z` climb, `Shift` lets go), open **Paint Studio** (`F` / `E` / `Tab`), hold **`Space`** for the **3D Eyedropper**, **Left-Click** to paint (Brush, Spray, **Eraser**, **Glow Paint**), **Right-Click + Drag** to resize brush, **drag beside the body** to turn, **`3`** for **See-Through Trace**, **`V`** for shadows, **`C`** for Seeker POV, **`4/5`** for Free Cam, and **`R`** for the **12-Pose Wheel**.
- **Clones (`Q` / `X`):** Drop up to 2 clones of your current paint + pose. Each clone farms **0.5× Overlook Points** — high risk: if a Hunter shoots ANY clone, **you are eliminated too!**
- **Hunt Phase:** Hiders can **Right-Click Screen Lock** to freeze their body and look around, press **`1`** to **Whistle** (+250 dare bonus + 6s ×1.5 Overlook boost), or sprint and flee! Live **Overlook Points** tick whenever a Hunter looks past you.
- **Paint Shotgun & Ammo Limit:** Hunters toggle **FPS/TPS (`C`)** with a 7-pellet Paint Shotgun (configurable `5 / 8 / 15 / ∞` shells). Static miss `-1`, hit `+1`, fleeing target `0` cost; `0` total shells = **Hiders win immediately!**
- **Answer Time:** Round end glows **RED (Survived)** and **BLUE (Caught)** across all players!

## Maps

- **Grand Manor** — Dense wood-paneled library, bookshelves, velvet sofas, dining table, stacked crates, framed portraits & low beamed ceiling (`4.8m`).
- **Yellow Office** — Liminal yellow patterned wallpaper, cubicles, desks, monitors, filing cabinets, boxes & glowing fluorescent ceiling (`4.4m`).
- **Metro Drain** — Grimy concrete channels, glossy metallic pipes, oil barrels, pallets, hazard strips & overhead pipes (`4.6m`).
- **Toy & Candy Loft** — Stacked ABC blocks, stepped shelves, plush cushions, rainbow rug & bold posters (`5.0m`).

## Code

Plain ES modules with no build step; [three.js](https://threejs.org/) r149 from a CDN.

| File                  | Purpose                                                                       |
| --------------------- | ----------------------------------------------------------------------------- |
| `public/js/logic.js`  | Pure helpers: color distance, blend score, poses, AI detect, AABB collision   |
| `public/js/maps.js`   | Procedural 3D maps with pixel-sampleable `CanvasTexture` metadata             |
| `public/js/avatar.js` | Non-overlapping UV atlas mannequin, 3D brush painting, undo, skin export      |
| `public/js/audio.js`  | Web Audio API synth effects (no audio files)                                  |
| `public/js/store.js`  | `localStorage` save (`chameleon-hide-save`)                                   |
| `public/js/net.js`    | Relative-URL WebSocket room client with keepalive                             |
| `public/js/game.js`   | Three.js renderer, cameras, AI Chameleons & Hunter, Paint Studio, online sync |
| `public/js/main.js`   | UI screens, showroom, controls, touch & gamepad wiring                        |
| `src/worker.js`       | Cloudflare Worker Durable Object room relay (up to 8 players)                 |

Run `npm test` to execute `test/game.test.mjs`.

## Dev Debug Bridge & Playwright E2E

On `localhost` / `127.0.0.1`, a dev-only debug bridge (`window.__GAME_DEBUG__` / `window.__CH_DEBUG__`) exposes:

- `getState()` — compact JSON snapshot (`scene`, `phase`, `frame`, `seed`, `player`, `entityCount`, `entities`, `camera`, `reveal`, `errors`, `warnings`)
- `projectEntityToScreen(id)`, `raycastCenter()`, `sampleBehindEntity(id)`
- Runtime traps for `console.error`, `window.onerror`, and `unhandledrejection`

To run the Playwright E2E test script (with `npm run dev` running and Playwright installed):

```bash
node games/chameleon-hide/scripts/e2e.mjs
```

Screenshots and JSON state/error dumps are written to `scripts/e2e-failure/` **only** on test failure or runtime errors.
