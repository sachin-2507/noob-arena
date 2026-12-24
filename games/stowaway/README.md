# Stowaway

A hidden-role game in 3D on a ship at night, in a storm. Up to thirty people are aboard and some of them are not
crew. Do your jobs, talk to whoever is near you, and find the stowaways before they find you.

**Play:** <https://stowaway.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## A voyage

- **The crew** has a list of jobs all over the ship. Arrows on the floor lead to the nearest one. They win when all the
  work is done or the last stowaway is overboard.
- **The stowaways** look like everybody else. They kill when nobody is watching, slip through the ducts, put out the
  lights, shut doors, jam the radio, overheat the engines and flood the ship. They win when they are as many as the rest.
- **The table.** Whoever finds a body reports it, and anybody can ring the bell once. Everybody meets in the mess hall,
  talks and votes. The one with the most votes goes over the rail.
- **Others.** The doctor learns how old a reported body is, the engineer may use the ducts, and the castaway (off unless
  the captain wants one) wins by being voted out.
- **The dead** walk through walls, finish their jobs and talk among themselves.

Play at once with bots, board a public ship that sails by itself, or make your own ship and send friends the link.
The captain of a private ship sets the number of bots and stowaways, the times, the jobs, the speed and the roles.

## Voice

Only on ships of your own, and only after you turn the microphone on. During a round people hear you up to 15 metres
away on the same deck, quieter with distance and muffled by walls. At the table and in port everybody hears everybody.
Voices go through the server, which passes each piece only to those who may hear it: nobody learns another player's
address, and nobody can listen in on the far end of the ship or on the dead. Anyone can be muted. Public ships have no
voice and no free text, only set phrases.

## Controls

| Action           | Keyboard and mouse | Controller      | Phone                   |
| ---------------- | ------------------ | --------------- | ----------------------- |
| Walk, look       | WASD, mouse        | Sticks          | Left thumb, right thumb |
| Walk quietly     | Shift              | Half stick      | Half stick              |
| Do a job, repair | E or Space         | A               | Button                  |
| Report, kill     | R, Q               | Y, X            | Buttons                 |
| Duct, sabotage   | F, X               | B, cross right  | Buttons                 |
| Map, chat        | M, T               | View, LB        | Buttons                 |
| Microphone, talk | N, hold V          | Cross left      | Button                  |
| Camera, arrows   | C, G               | Right stick, RB | Settings                |

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first table
know nothing about the browser: they run on the server, in the page when you play alone, and in `test/`.

| File            | What it does                                                                   |
| --------------- | ------------------------------------------------------------------------------ |
| `ship.js`       | The whole ship as data: rooms, walls, doors, stairs, furniture, jobs, ducts    |
| `world.js`      | Walking, floors, and what blocks a line of sight                               |
| `nav.js`        | The ways through the ship, for bots and for the arrows                         |
| `sim.js`        | The rules: roles, jobs, kills, sabotage, meetings, votes, who may see and hear |
| `bots.js`       | Bots that work, watch, remember, suspect, lie and vote                         |
| `adpcm.js`      | The voice codec, 32 kbit/s                                                     |
| `src/worker.js` | One Durable Object per ship; tells each player only what that player may know  |

| File                                     | What it does                                                        |
| ---------------------------------------- | ------------------------------------------------------------------- |
| `shipview.js`, `props.js`, `stage.js`    | The ship you see, the furniture, sea, sky and rain                  |
| `light.js`, `lightgrid.js`, `pvs.js`     | The baked light, and which rooms can be seen from which             |
| `people.js`, `human.js`, `real.js`       | The people; bodies and materials shared with the other games        |
| `tasks.js`                               | The panels for the jobs and repairs                                 |
| `voice.js`, `sound.js`                   | The microphone and other people's voices; every sound, made by code |
| `main.js`, `ui.js`, `input.js`, `net.js` | Runs everything; screens; controls; the online side                 |

After changing `ship.js`, run both of these again:

```bash
node scripts/pvs.mjs    # which rooms can be seen from which -> public/js/pvs.js
node scripts/bake.mjs   # the light of all lamps -> public/assets/light.bin.gz
```

`npm run dev` starts it alone, `node --test test/game.test.mjs` runs the tests. The textures are from
[Poly Haven](https://polyhaven.com/) (CC0).
