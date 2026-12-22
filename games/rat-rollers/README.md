# Rat Rollers

A small, very fluffy rat balances on a wheel of cheese, and the wheel rolls. Take it through 35 courses in
six worlds, race up to seven bots, or open a room for up to eight friends.

**Play:** <https://rat-rollers.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

Works on phones (portrait and landscape), tablets and computers, with touch, keyboard and mouse or a game
controller.

## Modes

- **Courses:** one star for finishing, one for the gold time, one for all the cheese. Checkpoints show how
  you compare with your best run.
- **Race the bots:** one to seven rivals on any course. Shoving is allowed.
- **Endless Roll:** three lives, a new world and a new course every time, slowly getting meaner.
- **Cracker Drop:** four boards of crackers, one below the other. Each cracker holds you once. The last rat
  up wins.
- **Play online:** races and Cracker Drop with a room code or a link. Bots fill the free places, and take
  over for anyone who loses the connection until they are back.

Eight rats to choose from, and seven wheels. The cheese you collect pays for the wheels.

## Worlds

| World         | What is special there                                              |
| ------------- | ------------------------------------------------------------------ |
| Cloud Sky     | Mallets, rolling pins, cat paws and crackers above a sea of clouds |
| Lost Jungle   | Mossy ruins, swinging logs, coconuts, toadstools and a tiger's paw |
| Snow Peaks    | Ice you slide on, gusts of wind and rolling snowballs              |
| Coral Bay     | Piers above the sea, crab claws, anchors and water spouts          |
| Red Canyon    | Deep sand that holds you back, boulders and dust storms            |
| Fire Mountain | Black rock over a lake of lava, fire jets and an erupting volcano  |

## Controls

| Action                    | Touch                   | Keyboard and mouse | Controller  |
| ------------------------- | ----------------------- | ------------------ | ----------- |
| Roll                      | Left side of the screen | WASD or arrow keys | Left stick  |
| Jump (hold for higher)    | Up arrow                | Space              | A           |
| Dash and shove            | Double arrow            | Shift              | X or RT     |
| Tease the rat next to you | Tongue                  | E                  | B           |
| Look round                | Drag on the right side  | Drag               | Right stick |
| Back to the checkpoint    |                         | R                  | Y           |
| Pause                     | Pause button            | Esc                | Start       |

**Balance** (in the settings) is Relaxed by default: the wheel helps you stay up. Set to Real, it tips over
in a wild turn unless you steer against it in time.

## How it works

The rules know nothing about 3D: `public/js/course.js` and `levels.js` describe the courses as plain data,
`sim.js` moves the rats in fixed steps of 1/60 s, and `bot.js` steers the computer's rats through the same
physics. Everything that moves on a course (mallets, paws, spouts, wind) is a function of the race clock
alone, so it stands in the same place on every device.

`scene.js` builds what you see from that data. The looks of the worlds are in `sky.js` (light and clouds),
`land.js` (ground, water, lava), `flora.js` and `wild.js` (plants and rocks), `life.js` (weather, animals,
landmarks) and `skins.js` (decks and obstacles). There are no model or picture files for any of it: it is
all worked out when a course opens. The pictures in `img/` are only for the menus.

Online, each device moves its own rat, and one of them the bots as well. The room's Durable Object
(`src/worker.js`) passes positions on, keeps the clock, the order and the points, and hands rats over when
someone leaves or comes back.

Tests: `npm test` from the repository root (`test/rat.test.mjs`). Among other things, bots of every strength
have to finish every course.
