# Apex Circuit

Ten GT cars, one circuit of 3.3 km in the hills, in low sun, at midday, under cloud or in the rain. Race the field, or
chase your own ghost in the time attack. For one player.

**Play:** <https://apex-circuit.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## The race

- **Tyres** grip as real ones do: too much angle or too much gas and they slide, cold ones hold less, and braking and
  turning share the same grip. The four marks beside the gear go from blue (cold) to green (ready) to red (too hot).
- **Slipstream:** close behind another car you go faster on the straights.
- **Rain** takes about a tenth off your speed, and more on kerbs and paint. Spray hides the car ahead.
- **Off the road:** grass is slippery, gravel holds you, barriers dent the car.
- **Track limits:** cut a corner and the lap does not count as a best lap.
- **Time attack:** the first lap is a run-up. After that your best lap drives along as a ghost.
- **Replay:** every race can be watched again from trackside cameras, from any car, in slow motion.

## Controls

| Action         | Keyboard         | Controller    | Phone                    |
| -------------- | ---------------- | ------------- | ------------------------ |
| Steer          | Left, right, A D | Left stick    | Left thumb               |
| Gas, brake     | Up, down, W S    | RT, LT        | Gas, Brake               |
| Handbrake      | Space            | B             |                          |
| Shift (manual) | E up, Q down     | RB, LB        | + and − (with manual on) |
| View           | C                | Y             | View                     |
| Look back      | V                | Stick (press) |                          |
| Back on track  | R                | View button   | Reset                    |
| Pause          | Esc              | Start         | Pause button             |

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first
table know nothing about the browser, and `test/` runs whole races with them, 240 steps a second.

| File        | What it does                                                                       |
| ----------- | ---------------------------------------------------------------------------------- |
| `track.js`  | The circuit as numbers: road, climb, banking, kerbs, gravel, barriers, racing line |
| `car.js`    | One car: tyres, weight, engine, gearbox, brakes, downforce, slipstream             |
| `rivals.js` | The other drivers: line, braking points, passing, mistakes                         |
| `race.js`   | Lights, laps, sectors, contact, places                                             |
| `pedals.js` | Turns keys that are only on or off into steering and pedals                        |
| `store.js`  | The save (`apex-circuit-save`): choices and best laps                              |

| File                               | What it does                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `human.js`, `real.js`              | The people and materials shared with the other games. Keep them the same             |
| `body.js`, `livery.js`, `car3d.js` | The shape of the car, its paint and stickers, and everything that is built from them |
| `rig.js`                           | From physics to a car that leans, dives and squats; the tape for the replay          |
| `land.js`, `place.js`, `world.js`  | The ground and road; pits, stands and crowd; light, weather and trees                |
| `air.js`, `post.js`                | Haze and far shadows; glow, blur, drops on the glass and grading                     |
| `fx.js`, `audio.js`                | Smoke, spray, skid marks and sparks; engines and all other sound, made by code       |
| `cams.js`, `input.js`, `hud.js`    | Cameras; keys, controller and touch; what is written over the picture                |
| `ghost.js`, `main.js`              | Your best lap as a car of light; everything together                                 |

On localhost, `?debug` puts the parts of the game on `window`.
