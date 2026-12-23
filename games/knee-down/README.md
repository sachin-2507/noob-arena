# Knee Down

Grand prix motorcycle racing: 290 hp, 64 degrees of lean and eleven rivals who want the same corner. Alone, over a
five-round championship, against the clock, or in a room with up to 8 friends.

**Play:** <https://knee-down.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## The racing

- **Circuits:** Collina (Italy), Costa Brisa (Portugal), Hochalp (Austria), Red Mesa (United States) and Marina Night
  (a harbour city under lamps). 2.9 to 3.6 km, 11 to 15 corners.
- **Modes:** a race over 2 to 8 laps, time attack against your own ghost, a championship with points for the first
  twelve, and online rooms with or without the computer's riders.
- **Rivals:** Rookie, Racer, Factory and Alien. They have their own pace, fight for places, make mistakes and fall.
- **Bikes:** five prototypes, V4 or inline four, with four parts to improve, paint and your own number.
- **Tyres:** soft, medium or hard. They start cold and wear out.

## Riding

| Do             | Keyboard     | Controller | Touch                         |
| -------------- | ------------ | ---------- | ----------------------------- |
| Lean           | Left / Right | Left stick | Arrows, tilt or screen halves |
| Gas            | Up           | RT         | By itself (or a button)       |
| Brake          | Down         | LT         | Brake                         |
| Lower the bike | Space        | A          | Low                           |
| Gears (manual) | E / Q        | RB / LB    | + / −                         |
| Camera, pause  | C, Esc       | Y, Start   | Pause button                  |

The arrows on the road show the line: green is gas, red is brake. **Aids:** Full brakes for corners with you and keeps
you on; Sport leaves the braking to you; Pro takes everything away. Too much gas while leaned over throws you over the
top, too much brake folds the front.

## How it is made

Everything is drawn in code when the game starts; only a few photographed surfaces are files.

| File                                                                     | What it does                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `phys.js`, `ride.js`                                                     | Engine, drag, grip, lean, slides, wheelies, falls; rivals' riding  |
| `track.js`, `data.js`                                                    | The circuits as curves, the best line round them; bikes and riders |
| `race.js`                                                                | A race: start, timing, penalties, crashes, cameras                 |
| `bikes.js`, `rider.js`, `shell.js`                                       | The motorcycles and the people on them                             |
| `world.js`, `course.js`, `venue.js`, `land.js`, `crowd.js`, `country.js` | Road, kerbs, stands, pits, hills, towns, people                    |
| `engine.js`, `audio.js`                                                  | Engine notes worked out from the firing order; all other sounds    |
| `hud.js`, `ui.js`, `garage.js`                                           | The broadcast graphics, the menus and the garage behind them       |
| `post.js`, `fx.js`, `air.js`                                             | Glow, speed blur, smoke, sparks, haze                              |
| `src/worker.js`                                                          | Rooms: passes messages between up to 8 players                     |

Riders, teams, sponsors and circuits are invented. The photographed surfaces in `public/assets/tex` are CC0 from
[Poly Haven](https://polyhaven.com).

## Development

```bash
npm run dev -w games/knee-down
npm test
```

On localhost, `?debug` puts a `KD` handle on `window`.
