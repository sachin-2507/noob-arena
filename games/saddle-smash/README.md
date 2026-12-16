# Saddle Smash

A 3D horse race where the track is also a battlefield. Six riders, three laps of a countryside course with
fences to jump, a muddy stretch and a stream to wade through. Win by being fastest, or by knocking the
other riders out of the saddle on the way.

Play it at https://saddle-smash.noob-arena.workers.dev or in the [lobby](https://lobby.noob-arena.workers.dev).

## How it plays

- **Riding:** horses have weight and momentum and move through real gaits (walk, trot, canter, gallop).
  Galloping drains **stamina**; a tired horse can't hold top speed. Turning hard at a gallop makes the
  horse skid, and the rider can slide off. Slopes, mud, water and the grass off the track all slow you.
- **Jumps:** press jump a few metres before a fence. Too early or too late and the horse clips it or
  crashes; too slow and it refuses.
- **Fighting:** poke riders beside or ahead of you with a padded lance, kick a rider right next to you,
  barge them with your horse, and duck when someone winds up a poke at you. Every hit lowers a rider's
  **balance**; at zero they fall off, tumble as a ragdoll and climb back on a few seconds later.
- **Bots:** Easy, Normal or Hard. They pick racing lines, save stamina for the end, time their jumps
  (the easy ones badly) and pick fights.

## Controls

| Action    | Keyboard         | Controller         | Touch                                     |
| --------- | ---------------- | ------------------ | ----------------------------------------- |
| Steer     | A / D or ← / →   | Left stick / D-pad | Drag on the left side, or tilt (Settings) |
| Gallop    | W or ↑           | RT / R2            | Gallop button                             |
| Slow down | S or ↓           | LT / L2            | Drag down                                 |
| Jump      | Space            | A / ✕              | Jump                                      |
| Poke      | J or left click  | X / □              | Poke                                      |
| Kick      | K or right click | B / ○              | Kick                                      |
| Duck      | L or Shift       | Y / △, LB, RB      | Duck                                      |
| Pause     | Esc or P         | Start / Options    | ❚❚                                        |

## How it's built

Everything is drawn in code with [Three.js](https://threejs.org) (no model or image files) and runs in the
browser; the worker only serves the files.

- `public/js/course.js`: the track (a spline loop), the height of the ground everywhere, the jumps, the
  mud and the stream.
- `public/js/sim.js`: the race simulation at a fixed 60 steps a second: horse movement, grip and skids,
  stamina, jumps, pokes, kicks, collisions, falls and laps. It has no 3D or DOM code, so the tests run it
  in Node.
- `public/js/bots.js`: the computer riders.
- `public/js/horse.js` and `rider.js`: the horse (legs placed by inverse kinematics so the hooves land on
  the ground) and the jockey, who becomes a ragdoll when knocked off.
- `public/js/world.js`, `fx.js`, `audio.js`, `input.js`, `main.js`: scenery, particles, synthesized
  sound, controls, screens and the game loop.

Run it locally with `npm run dev` in this folder (or `npm run dev` at the repo root for all games), and
the tests with `npm test` at the repo root. On a local server, `?debug` adds a `window.SS` handle for
testing.
