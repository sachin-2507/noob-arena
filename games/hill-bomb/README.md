# Hill Bomb

One longboard, no brakes, all the way down the mountain. Tuck on the straights, put a hand down in the bends, squeeze
past the station wagons and beat four other riders to the bottom. For one player.

**Play:** <https://hill-bomb.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## The ride

| Road           | What it is              | Gold | Silver | Bronze |
| -------------- | ----------------------- | ---- | ------ | ------ |
| Goldwater Road | Coast, last hour of sun | 1:19 | 1:27   | 1:39   |
| Ember Grade    | Red rock, afternoon     | 1:22 | 1:31   | 1:44   |
| Cloudpine Pass | High forest, mist       | 1:19 | 1:28   | 1:41   |

- **Tuck** for speed. A tucked board barely turns.
- **Slide** into a sharp bend: it takes speed off and turns tight. Red on the little map means slide.
- **Standing up straight above 57 mph** makes the board shake. Tuck or slide to calm it.
- **Points** come from close passes, long slides and overtaking. Each one within a few seconds of the last adds to the
  chain, up to ×5. A fall ends it, and costs a few seconds.
- **Kit:** all points together open shirts, helmets and wheels.

## Controls

| Action      | Keyboard              | Controller | Phone        |
| ----------- | --------------------- | ---------- | ------------ |
| Steer       | A D or left and right | Left stick | Left thumb   |
| Tuck        | W or up               | A or RT    | Tuck (hold)  |
| Slide       | Space, S or down      | X or LT    | Slide (hold) |
| Pause       | Esc                   | Start      | Pause button |
| Start again | R                     | Pause menu | Pause menu   |

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first
table know nothing about the browser, and `test/` rides whole roads with them.

| File      | What it does                                                             |
| --------- | ------------------------------------------------------------------------ |
| `data.js` | The three roads as lists of pieces, the medals, the rivals, the kit      |
| `road.js` | A road from its pieces: one sample every metre                           |
| `sim.js`  | The ride: rolling, turning, sliding, falling, points, traffic and rivals |

| File                             | What it does                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `human.js`, `real.js`, `cars.js` | The people, materials and cars shared with the other games. Keep them the same   |
| `rider.js`                       | A rider on a board: joints, poses, falls, clothes, helmet                        |
| `traffic.js`                     | The cars. It gives `cars.js` a size of its own and turns its SUV into a wagon    |
| `land.js`, `world.js`            | The ground (finer near you, joined into big tiles far off) and all that is on it |
| `looks.js`                       | Sky, light and colours of each road                                              |
| `air.js`, `post.js`              | Haze and far shadows; glow, speed blur and grading                               |
| `fx.js`, `audio.js`              | Smoke, dust and rubber lines; sound made by code                                 |
| `main.js`, `hud.js`, `input.js`  | Runs everything, the screens and the save (`hill-bomb-save`); numbers; controls  |

On localhost, `?debug` opens every part of the kit and puts the game on `window.HB`. Add `&auto` to let it ride by
itself, `&road=0`, `1` or `2` to pick the road and `&at=600` to start 600 metres down.
