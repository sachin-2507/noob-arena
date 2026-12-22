# Rail Rush

An endless run along the tracks of an old city railway: through the yards at sunset, the tiled stations underground
and out over the bay, with the guard and a police drone right behind you.

- **Over, under, round**: jump the barriers, slide under the low gates, take the ramps up onto the train roofs.
- **Close calls** fill **Overdrive**; when it is full you smash through everything.
- **Gravity rings** turn the world upside down for a double score; you can always step round one.
- **Hoverboards** take one crash for you. Coins buy four runners, four boards and longer power-ups.

Run it inside the lobby from the repository root with `npm run dev`, or standalone with `npm run dev -w rail-rush`.

## How it is drawn

Everything is built in code while the menu is up, a piece at a time, so nothing is made during a run:

- `real.js` (surfaces, buildings, trees, sky, light), `human.js` (people), `cars.js` and `fx.js` (sparks, smoke) are
  shared with Dead Sprint, where the originals live: change them there and copy them here.
- `people.js` the runners, the guard, the boards and the jetpack; `trains.js` the trains; `signs.js` every sign,
  poster and neon; `models.js` barriers, ramps, coins, power-ups, the ring and the drone.
- `scenery.js` the pieces of the way; `world.js` lays them in order, moves the camera and draws.

Phones get fewer triangles and smaller textures, and the picture's sharpness follows the frame rate.

The photographed surfaces in `public/assets/tex` are CC0 from [Poly Haven](https://polyhaven.com).

`?debug` puts the game on `window.RR` (state, one step at a time, the world's pieces).
