# Rocket Rustlers

Outlaws with steam rocket packs in side-on gunfights through a canyon, a gold mine, a snowy pass and a forest full
of waterfalls. Fly, aim, throw dynamite and grab a better gun before somebody else does. Alone with bots, or in a
room with up to 8 friends.

**Play:** <https://rocket-rustlers.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## The games

| Game      | What it is                                                                 |
| --------- | -------------------------------------------------------------------------- |
| Shootout  | Every rustler for themselves. First to 20 wins.                            |
| Posse War | Two posses. First to 40 takedowns wins.                                    |
| Gold Rush | Grab the gold in the middle and fly it home to your own wagon. First to 5. |
| Holdout   | Bandits come in waves, more every time. Your posse shares its lives.       |

- **The pack** burns steam. It fills again when it rests, quickest with both boots on the ground.
- **Guns:** everybody starts with a six-shooter and a shovel and carries two guns. Pepperbox, lever repeater, coach
  gun, crank gun, Long Tom, Whistler (rockets), Boiler Burner, Storm Coil and harpoon lie around the maps.
- **Also lying around:** canteens, vests, dynamite and steam tanks.
- **Rustlers:** eight of them. They only look different; nobody has an advantage.

## Controls

| Action             | Keyboard and mouse | Controller      | Phone                         |
| ------------------ | ------------------ | --------------- | ----------------------------- |
| Run, duck          | A D, S             | Left stick      | Left thumb                    |
| Fly                | W or Space         | A or LT         | Left thumb up                 |
| Aim, shoot         | Mouse              | Right stick, RT | Right thumb, further to shoot |
| Dynamite           | G or right click   | RB              | Button                        |
| Other gun, reload  | Q or wheel, R      | Y, X            | Buttons                       |
| Shovel, take a gun | F, E               | B, X            | Buttons                       |
| Scores, pause      | Tab, Esc           | View, Start     | Pause button                  |

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first
table know nothing about the browser and are tested in `test/`; the room's server runs the same `match.js`.

| File       | What it does                                                         |
| ---------- | -------------------------------------------------------------------- |
| `rules.js` | Every gun, game mode and rustler                                     |
| `maps.js`  | The four maps as shapes, and rays through them                       |
| `sim.js`   | Running, flying, shots, dynamite                                     |
| `match.js` | Who is hurt, who is back, the score, the gold, the waves             |
| `bot.js`   | The bots: they find their way with the pack, and miss like people do |

| File                             | What it does                                                           |
| -------------------------------- | ---------------------------------------------------------------------- |
| `human.js`, `real.js`            | The people and materials shared with the other games                   |
| `rig.js`, `pose.js`, `actor.js`  | Joints, hands that hold what they hold, and one rustler on the screen  |
| `looks.js`, `arms.js`            | Clothes and packs; the guns                                            |
| `world.js`, `fx.js`              | Rock, planks, plants, sky, water; fire, smoke, sparks                  |
| `game.js`                        | Runs everything: every device moves its own player, the server counts  |
| `hud.js`, `main.js`, `input.js`  | Screens; keyboard, mouse, touch and controller                         |
| `audio.js`, `net.js`, `store.js` | Sound made by code; the online side; the save (`rocket-rustlers-save`) |

`src/worker.js` keeps one Durable Object per room.
