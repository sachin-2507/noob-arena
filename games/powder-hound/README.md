# Powder Hound

Snowboard down a whole mountain: three kilometres of deep powder, a rock gorge, snowed-in pines, a frozen
river and a ridge full of jumps. Carve hard enough and your hand drags through the snow, with a wall of
powder behind you.

**Play:** <https://powder-hound.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, keyboard or a game controller.

## Ways to ride

- **Free Ride:** no clock and nothing on the screen. Just the mountain.
- **Race:** Frost, Birch and Coral want to be down first. Medals for the first three.
- **Avalanche:** the mountain comes down behind you. It never tires, and it runs along both sides when it is
  close.
- **Trick Run:** spins, flips and grabs. Different tricks in a row are worth more, the same one again less.

Medals open new outfits.

## Mountains

| Mountain    | Light                                 |
| ----------- | ------------------------------------- |
| Ember Peak  | The last hour of sun, gold mist       |
| First Light | A cold, clear morning with a blue sky |
| Moon Run    | A full moon, stars and falling snow   |

## Controls

| Action                      | Touch               | Keyboard       | Controller     |
| --------------------------- | ------------------- | -------------- | -------------- |
| Carve; spin in the air      | Left thumb sideways | Left and right | Left stick     |
| Tuck; front flip in the air | Left thumb up       | Up             | RT; stick up   |
| Brake; back flip in the air | Left thumb down     | Down           | LT; stick down |
| Jump (hold, then let go)    | Jump                | Space          | A              |
| Grab, in the air            | Grab (same button)  | Space          | A, B, Y or LB  |
| Boost                       | Boost               | Shift          | X or RB        |
| Pause                       | Pause button        | Esc            | Start          |

The way you point while grabbing picks the grab: indy, melon, method, stalefish, nose or tail.

## How it works

The rules know nothing about 3D, so the tests can ride whole mountains without a screen:

- `mountain.js` makes a mountain from a few numbers in `data.js`: the ground, the way down, the river, and
  where every rock and tree stands. `build.js` does it on several cores at once.
- `game.js` is the riding: edges, slipping, jumps, tricks, falls, and the robot riders. `modes.js` has the
  races, the avalanche and the medals.
- `pose.js` turns what the rider does into 17 bones, `body.js` adds balance, bumps, tracks and flying snow.

What you see is drawn with shaders of its own on top of three.js: `light.js` (sun, sky light, haze and
shadows, shared by everything), `land.js` (snow, tracks, rock and ice), `trees.js`, `rocks.js`, `rider.js`,
`spray.js` (powder), `sky.js` and `post.js`. All sounds and the music are made by code in `sound.js`.

The sculpted rocks, the rider, the needles and the far mountains in `public/assets/` are made by the scripts in
`bake/`, from formulas too. They only need to be run again when their shapes change:

```bash
node bake/all.mjs
```

The picture quality follows the frame rate by itself, or can be set by hand in the settings.
