# Jet Rush

Hover-jet racing a few feet above the road. Race bots or friends on five tracks with tunnels, bridges,
boost pads and slipstreams, earn coins, and spend them on faster jets, upgrades and paint.

**Play:** <https://jet-rush.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (best in landscape), tablets and computers, with touch, tilt (gyroscope), keyboard or a
game controller.

## Racing

- Jets speed up by themselves; **brake** before the tight corners. Braking cuts the engine and any boost
  and opens air brakes, so it works the same on every jet, even right after a boost pad. Each jet is a real rigid body on an
  air cushion: thrust against air drag sets the top speed, the hover pads only grip sideways up to a
  limit (6–8 g, more with better handling), and past it the jet slides wide in a drift with its nose
  pointing into the corner. Let go of the steering and the tail fins swing the nose back in line.
- The hover cushion is a spring that only pushes: go over the top of a bridge fast and the road drops
  away faster than gravity, so the jet flies for a moment and lands. Slopes slow you going up.
- Bumps between jets keep momentum: heavier jets shove lighter ones, and an off-centre hit spins you.
  Walls bounce you off and scrape speed away; gravel past the kerbs adds drag and cuts grip. A jet a lap
  down is still solid.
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

**Settings → Display:** Graphics quality (Auto adapts to the frame rate; Low and High are fixed),
Speed blur and Camera shake on or off.

## Online

**Race with friends** makes a room with a short code and a link to share; up to 6 players join from any
device. The host picks the track and laps and can fill the grid with bots. Everyone's countdown starts
together once all players have loaded the track. If the host leaves, another player takes over and the
race carries on.

## Code

Plain ES modules with no build step; [three.js](https://threejs.org/) r149 from a CDN.

| File                     | What it does                                                             |
| ------------------------ | ------------------------------------------------------------------------ |
| `public/js/data.js`      | Jets, upgrades, tracks, themes and rewards                               |
| `public/js/track.js`     | Builds a track path (curve, bridges, tunnels, pads, coins) and checks it |
| `public/js/world.js`     | Puts a track's world together: light, sky, weather, quality levels       |
| `public/js/land.js`      | The ground: hills, cliffs, water, and what grows where                   |
| `public/js/course.js`    | Road, kerbs, walls, tunnels, bridges, stands, crowd, pads and coins      |
| `public/js/country.js`   | What stands around the track: woods, farms, a city, a village, a beach   |
| `public/js/air.js`       | Sunlight baked over the land, haze, and light inside tunnels             |
| `public/js/real.js`      | Materials, textures, trees and props shared by the Noob Arena games      |
| `public/js/post.js`      | Bloom, heat shimmer, motion blur, colour and edges (computers only)      |
| `public/js/airframes.js` | The five jets' shapes in numbers                                         |
| `public/js/jets.js`      | Builds a jet from them: hull, livery, engines, cockpit and pilot         |
| `public/js/hangar.js`    | The hangar behind the menus                                              |
| `public/js/fx.js`        | Pooled particles: dust, drift smoke, boost embers, sparks, landings      |
| `public/js/audio.js`     | Web Audio engine, wind, tunnels, impacts and music (no sound files)      |
| `public/js/race.js`      | One race: physics, bots, collisions, laps, camera and effects            |
| `public/js/input.js`     | Keyboard, touch buttons, tilt and controllers                            |
| `public/js/ui.js`        | Menus, garage, settings, online room, results and the race HUD           |
| `public/js/main.js`      | Start-up, the garage showroom, races, online rooms, quality and wiring   |
| `public/js/net.js`       | Room connection and smooth playback of other players' jets               |
| `src/worker.js`          | Online rooms: a Durable Object per room that relays messages             |

`npm test` runs `test/game.test.mjs`: every track is checked for overlaps, tight corners and tunnel
clearance, plus tilt steering maths, upgrades and rewards. Open the game on localhost with `?debug` to
get `window.JR` for testing.

## Credits

Asphalt, concrete, brick, paving, shutter and metal textures: [Poly Haven](https://polyhaven.com) (CC0).
Everything else (jets, land, trees, buildings, crowd, sounds) is made in code.
