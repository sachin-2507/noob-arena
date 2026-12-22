# Chameleon Hide

Paint-to-hide party game in 3D. Everyone starts as a plain white figure. Chameleons find a spot, strike a pose
and paint their body until it looks like whatever is behind them; hunters walk through the rooms and shoot what
looks wrong. Alone with bots, or online with up to 10 people in a room.

**Play:** <https://chameleon-hide.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

The rules, phases and controls follow the party game _MECCHA CHAMELEON_ as closely as they can. The code,
bodies, maps, textures, sounds and texts are our own; this is a fan project and not connected with its makers.

## A round

1. **Start room.** Settings, body type and size. Practice painting on yourself.
2. **Selecting Hunters.** Whoever stands on the red circle hunts; if nobody does, someone is picked.
3. **Hide Time** (200 s). Chameleons look for a place, pose and paint. Hunters wait in the start room.
4. **Search Time** (300 s). Chameleons may still move, paint and run. One shot every two seconds for hunters.
5. **Answer Check** (30 s). The room goes dark: red bodies were never found, blue ones were. Give one like.

"Enough already!" ends Hide Time or the Answer Check early when everybody agrees.

**Missed-Spot points** grow while a hunter has a chameleon in view without shooting: more when close, nothing
while moving.

## Modes

| Mode                 | What happens                                                                        |
| -------------------- | ----------------------------------------------------------------------------------- |
| Basic                | Hunters win when everyone is found, chameleons when at least one is left            |
| Infection            | Whoever is found hunts too                                                          |
| Double               | Everyone hides a painted body, then everyone hunts; most finds win                  |
| Reverse Chicken Race | One disguise after the other is shown on a pedestal, then everyone looks for it     |
| Team Battle          | Two teams take turns hiding and hunting; the team with more Missed-Spot points wins |

More settings: number of hunters, all times, forced taunts, shells per hunter, ranking on or off, petit bodies,
filters for the hunters' view (Monochrome, Horror, Mosaic), number and skill of bots.

## Controls

| Action                       | Keyboard and mouse                   | Controller | Phone                  |
| ---------------------------- | ------------------------------------ | ---------- | ---------------------- |
| Move, look                   | WASD, mouse                          | Sticks     | Left stick, drag       |
| Jump, climb                  | Space (hold at a wall)               | A          | Jump                   |
| Run / let go of a wall       | Shift                                | L3 / B     | Stick to the edge      |
| Paint mode                   | F                                    | X          | Paint                  |
| Eyedropper, brush size, turn | Hold Space, right drag, wheel button | LT, D-pad  | Buttons, sliders, drag |
| Poses                        | Hold R                               | Y          | Pose                   |
| Rotation Lock, turn body     | Right click, left drag               | LT, RT     | Lock, Turn body        |
| Clone, clear clones          | Q, X                                 | LB, R3     | Clone button           |
| Taunt, X-ray, free camera    | 1, 3, 5                              | RB, D-pad  | Taunt, Look            |
| Shoot, first/third person    | Left click, right click              | RT, LT     | Fire, View             |

The full list is in the game under "How to play".

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first
table know nothing about the browser and are tested in `test/`.

| File          | What it does                                                                                |
| ------------- | ------------------------------------------------------------------------------------------- |
| `logic.js`    | Rules, modes, poses, colors, points, how fast bots get suspicious                           |
| `match.js`    | The phases of a round in every mode, votes, likes, reading another player's state           |
| `shape.js`    | Bodies: melted shapes turned into a skin, unfolded onto a paint sheet; poses; brush strokes |
| `world.js`    | The solid side of a map: rays, floors, walls, routes for bots, baked light                  |
| `builder.js`  | Turns boxes, tubes and soft shapes into meshes with solids                                  |
| `props.js`    | Furniture and everything else that stands around                                            |
| `maps.js`     | Hide-and-Seek Manor, Old Sewer, Yellow Rooms, Indoor Farm, the start room and the gallery   |
| `surfaces.js` | Drawn textures with bumps and shine                                                         |
| `walker.js`   | Walking, jumping, climbing walls and ceilings                                               |

| File                                       | What it does                                                          |
| ------------------------------------------ | --------------------------------------------------------------------- |
| `scene.js`                                 | Renderer materials, light and the uploaded maps                       |
| `avatar.js`, `actor.js`                    | A painted body on screen; a player, bot or clone                      |
| `bots.js`                                  | Bots that hide, paint, get nervous, hunt and chase                    |
| `game.js`                                  | Runs everything: phases, painting, shooting, cameras, online messages |
| `fx.js`, `audio.js`                        | Shots, smoke, name tags; all sounds are made by code                  |
| `controls.js`                              | Keyboard, mouse, touch and controller                                 |
| `paintpanel.js`, `posewheel.js`, `main.js` | Color panel, pose wheel, screens and the clock                        |
| `net.js`, `../src/worker.js`               | Online rooms: a relay per room, the oldest player's browser hosts     |
| `store.js`                                 | The save (`chameleon-hide-save` in `localStorage`)                    |

On localhost `window.CH` gives access to the running game. `scripts/e2e.mjs` plays a round in a real browser
(needs Playwright).
