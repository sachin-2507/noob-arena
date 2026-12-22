# Morph Mayhem

A 3D brawler. Kiro finds the Morphband, turns into creatures and tears a robot army apart in a city square: three
waves of robots, then the Junk Titan.

Play it at https://morph-mayhem.noob-arena.workers.dev or in the [lobby](https://lobby.noob-arena.workers.dev).

## How it plays

- **Kiro** is quick but weak. When the Morphband glows, pick a creature; the form lasts 30 seconds, then the band
  recharges.
- **Magmaw**, a crocodile with lava under its skin: heavy punches, and a Lava Slam that hits everything round it.
- **Zippit**, a gecko: very fast claws, a double jump, and a Bolt Dash through everything in a line.
- **Boulderback**, a tortoise: slow and huge. It breaks shields, blocks, and rolls over robots as a cannonball.
- **Robots:** Scrapbots swing at you, Zappers shoot from a distance, Shieldbots must be broken open or hit from
  behind. Only two attack at once.
- **The Junk Titan** stomps (jump over the wave), sweeps and fires rockets (get out of the rings). After a stomp it
  kneels with its core open: hits there do double damage.
- Dodging at the last moment slows time for a second and makes your next hit count double.

## Controls

| Action         | Keyboard and mouse | Controller  | Touch           |
| -------------- | ------------------ | ----------- | --------------- |
| Move           | W A S D            | Left stick  | Drag, left side |
| Look           | Mouse              | Right stick | Drag, right     |
| Attack         | Left click or J    | X / □       | Claw button     |
| Power move     | Right click or K   | Y / △       | Burst button    |
| Jump           | Space              | A / ✕       | Up button       |
| Dodge or block | Shift or L         | B / ○, LT   | Turn button     |
| Morphband      | E or Q, or 1 2 3   | LB, RB, RT  | The band        |
| Pause          | Esc or P           | Start       | Pause button    |

## How it's built

[Three.js](https://threejs.org), plain scripts, no build step; the worker only serves the files. Everything is made
for the game in code. The paving, asphalt, brick, concrete, plate and shutters are photographs, CC0 from
[Poly Haven](https://polyhaven.com), in `public/assets/tex`.

- `public/js/rules.js`: forms, robots, waves and scoring. No 3D, so the tests run it in Node.
- `public/js/beasts.js`, `flesh.js`: the three creatures. Their bodies are modelled as muscle and bone and baked into
  `public/assets/beasts` (see below); scales, lava and eyes are drawn in the shader.
- `public/js/mech.js`: the robots and the Titan, built plate by plate, and how they come apart.
- `public/js/motion.js`, `anim.js`, `models.js`: how each of them walks, fights and falls. Feet stay where they are put.
- `public/js/world.js`, `stage.js`: the square and the streets round it, what is solid, sky and light.
- `public/js/fx.js`, `post.js`, `audio.js`, `music.js`: fire, dust, lightning, bloom, and synthesized sound.
- `public/js/player.js`, `enemies.js`, `main.js`, `input.js`, `hud.js`: the game itself.
- `public/js/human.js`, `real.js`, `cars.js`: people, surfaces, buildings and cars, shared with Dead Sprint and Rail
  Rush (the originals are in `games/dead-sprint`).

### Changing a creature

The shapes are in `sculpt/beasts.js`. Serve this folder with any static server and open `/sculpt/`: it makes the files
the game loads (a detailed one of each, and a `-low` one for phones). Save them into `public/assets/beasts`.

Settings has High and Low graphics; phones start on Low.
