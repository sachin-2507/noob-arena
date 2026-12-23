# Trade Blows

Eight craftspeople settle it with the tools of their trade. Hurt somebody enough and the next big swing sends them
flying off the stage. Alone against bots, up the Ladder, or in a room with up to 4 friends.

**Play:** <https://trade-blows.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## The games

| Game          | What it is                                                |
| ------------- | --------------------------------------------------------- |
| The Ladder    | Seven fights, each harder than the last.                  |
| Bout          | Three falls each. Last one on the stage wins.             |
| Pairs         | Two against two, no hitting your partner.                 |
| Rush Hour     | Two minutes. A knock-off is a point, a fall costs one.    |
| Practice yard | One sack of flour, no clock, and a list of things to try. |

- **Hurt:** the number by your face. The higher it is, the further you fly. It is gone after a fall.
- **Fighters:** blacksmith, cook, fisher, gardener, lamplighter, courier, carpenter, tailor. Each has their own
  weight, speed, reach and big moves: up, down, sideways, standing, rising and diving.
- **Coming home:** two jumps in the air, one rising move, a wall to kick off and the edge of the stage to hold on to.
- **The master's stamp** turns up now and then: it makes your next big move hit harder.
- **Stages:** Crane Quay, Clock Loft, Market Roofs, Windmill Hill. All of them move a little.

## Controls

| Action                          | Keyboard       | Controller | Phone         |
| ------------------------------- | -------------- | ---------- | ------------- |
| Move, drop, fall faster         | WASD or arrows | Left stick | Left thumb    |
| Jump, and twice more in the air | Space or W     | A          | Arrow button  |
| Quick swing, three in a row     | J              | X          | Hammer button |
| Big swing, hold it for more     | K              | Y          | Star button   |
| Dodge, the way you push         | L or Shift     | B          | Shield button |
| Pause                           | Esc            | Start      | Pause button  |

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first
table know nothing about the browser and are tested in `test/`; the room's server runs the same `match.js`.

| File        | What it does                                                    |
| ----------- | --------------------------------------------------------------- |
| `rules.js`  | Every fighter, every move, how far a hit throws, the game modes |
| `stages.js` | The four stages and how their ledges move                       |
| `sim.js`    | Sixty steps a second: running, jumping, swinging, being thrown  |
| `match.js`  | Falls, points, who wins                                         |
| `bot.js`    | The bots: apprentice, journeyman and master                     |

| File                              | What it does                                                          |
| --------------------------------- | --------------------------------------------------------------------- |
| `human.js`, `real.js`             | The people and materials shared with the other games                  |
| `rig.js`, `pose.js`, `actor.js`   | Joints, hands that hold what they hold, and one fighter on the screen |
| `looks.js`, `tools.js`, `sack.js` | Clothes; the tools; the sack of flour                                 |
| `world.js`, `fx.js`               | The four stages to look at; hits, dust, sparks                        |
| `game.js`                         | Runs everything: every device moves its own player, the server counts |
| `hud.js`, `main.js`, `input.js`   | Screens; keyboard, touch and controller                               |
| `audio.js`, `net.js`, `store.js`  | Sound made by code; the online side; the save (`trade-blows-save`)    |

`src/worker.js` keeps one Durable Object per room.
