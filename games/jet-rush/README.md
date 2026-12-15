# Jet Rush

Hover-jet racing a few feet above the road. Race bots or friends on five tracks with tunnels, bridges,
boost pads and slipstreams, earn coins, and spend them on faster jets, upgrades and paint.

**Play:** <https://jet-rush.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (best in landscape), tablets and computers, with touch, tilt (gyroscope), keyboard or a
game controller.

## Racing

- Jets speed up by themselves. Steer through the corners: the faster you go, the more a corner pulls you
  wide. The gravel past the kerbs slows you down and the walls scrape your speed away.
- **Boost** burns your boost tank (it refills slowly, faster in a slipstream). The glowing chevron pads
  on the road give a free boost.
- **Slipstream:** sit right behind another jet to go a little faster and refill boost.
- **Perfect start:** press boost just as the lights go out (not before).
- Modes: **Race** against 5 bots (Easy, Normal or Hard), **Time trial** alone, 1 to 5 laps.

## Tracks

| Track         | Cost  | Features                                                  |
| ------------- | ----- | --------------------------------------------------------- |
| Sunset Valley | free  | Fields, a river bridge and one long tunnel                |
| Neon City     | 800   | Night streets, glowing towers, two underpasses, a flyover |
| Frost Peaks   | 1,800 | Snowy pines, a frozen lake and the longest tunnel         |
| Canyon Run    | 3,500 | Red rock and mesas, two tunnels and a river gorge bridge  |
| Palm Coast    | 6,000 | An island loop by the sea with palms and a seaside tunnel |

## Garage

Five jets (Falcon is free; Viper, Raptor, Phantom and Nova cost coins), each with four upgrades (Engine:
top speed, Thrusters: acceleration, Stabilizers: handling, Boost tank) up to level 5, and 12 paints.
Coins come from race places, coins picked up on the track, perfect starts and lap records.

## Controls

| Action | Touch                               | Keyboard   | Controller         |
| ------ | ----------------------------------- | ---------- | ------------------ |
| Steer  | ‹ › buttons, tilt, or screen halves | ← → or A D | Left stick / D-pad |
| Boost  | Hold BOOST                          | Space or ↑ | A, RT or RB        |
| Brake  | BRAKE                               | ↓ or S     | B, LT or LB        |
| Camera | Pause menu                          | C          | Y                  |
| Pause  | ❚❚ button                           | Esc or P   | Start              |

**Tilt steering** (Settings → Steer with → Tilt): turn the phone like a steering wheel, left and right
only. Hold it the way you like and tap **Set straight ahead** to calibrate. iPhone and iPad ask for motion
permission the first time.

## Online

**Race with friends** makes a room with a short code and a link to share; up to 6 players join from any
device. The host picks the track and laps and can fill the grid with bots. Everyone's countdown starts
together once all players have loaded the track. If the host leaves, another player takes over and the
race carries on.

## Code

Plain ES modules with no build step; [three.js](https://threejs.org/) r149 from a CDN.

| File                 | What it does                                                             |
| -------------------- | ------------------------------------------------------------------------ |
| `public/js/data.js`  | Jets, upgrades, tracks, themes and rewards                               |
| `public/js/track.js` | Builds a track path (curve, bridges, tunnels, pads, coins) and checks it |
| `public/js/world.js` | Builds the 3D world: road, tunnels, bridges, scenery, sky and lights     |
| `public/js/jets.js`  | Builds a jet model                                                       |
| `public/js/race.js`  | One race: physics, bots, collisions, laps, camera and effects            |
| `public/js/input.js` | Keyboard, touch buttons, tilt and controllers                            |
| `public/js/ui.js`    | Menus, garage, settings, online room, results and the race HUD           |
| `public/js/main.js`  | Start-up, the garage showroom, races and online rooms                    |
| `src/worker.js`      | Online rooms: a Durable Object per room that relays messages             |

`npm test` runs `test/game.test.mjs`: every track is checked for overlaps, tight corners and tunnel
clearance, plus tilt steering maths, upgrades and rewards. Open the game on localhost with `?debug` to
get `window.JR` for testing.
