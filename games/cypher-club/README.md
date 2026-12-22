# Cypher Club

A hip hop club in 3D where the music never stops. Walk in off the street, find a place on the floor and dance:
32 moves from a bounce to a backflip, your own routines, battles, a bar and a crowd that answers. Alone with
the regulars, on the open floor with whoever is in tonight, or in a room with friends.

**Play:** <https://cypher-club.noob-arena.workers.dev> (or from the [lobby](https://lobby.noob-arena.workers.dev))

## A night

- **The beat.** Six songs play one after the other, the same bar at the same moment for everybody. Start a move
  as the ring round your feet closes: _Perfect_, _Good_ or _Off beat_. A move always begins on a count, so
  everybody on the floor is in time.
- **The circle.** Moves in the middle count for more, and the light finds you there.
- **Hype.** Good moves in a row, and not the same one twice, fill the bar. Full means you are on fire.
- **Your own routine.** Put up to four moves together under "My moves" and do them with one button.
- **Battles.** Call out whoever stands near you. Two turns each, sixteen counts a turn; the crowd decides.
- **Emotes.** Blow a kiss, wink, make a heart, go shy, or ask somebody for a dance; the regulars answer too. If they
  say yes, the two of you dance it together. "Not tonight" keeps somebody away, and the settings can turn it all off.
- **The bar.** Order a drink, sit down on a stool or a sofa, pick the next record at the booth.
- **My dancer.** Woman or man, face, hair, clothes, shoes, chains, glasses, hats.

"Soft lights" in the settings takes out the flashes. Shouts are fixed phrases; there is no free chat.

## Controls

| Action                 | Keyboard and mouse | Controller              | Phone                   |
| ---------------------- | ------------------ | ----------------------- | ----------------------- |
| Walk, look             | WASD, drag         | Sticks                  | Left thumb, right thumb |
| Moves on the page      | 1 to 8             | A B X Y, with RT 5 to 8 | Tap a move              |
| Turn the page          | Q, E               | LB, RB                  | Tabs                    |
| Your routine, call out | R, B               | LT, cross left          | Buttons                 |
| Emotes, use            | T then 1 to 6, X   | Right stick, cross down | Buttons                 |
| Other side, backflip   | M, Space           | Press the left stick, – | Other side              |
| Film camera, photo     | C, P               | Cross right, View       | Buttons                 |

## Code

Plain ES modules without a build step; [three.js](https://threejs.org/) r149 from a CDN. The files in the first
table know nothing about the browser and are tested in `test/`.

| File          | What it does                                                                        |
| ------------- | ----------------------------------------------------------------------------------- |
| `songs.js`    | The six songs as notes, and the clock that says which bar everybody is hearing      |
| `moves.js`    | Every move as a function of the count                                               |
| `pose.js`     | What a pose is made of                                                              |
| `logic.js`    | Timing, points, battles, where the regulars stand, checking other players' messages |
| `wardrobe.js` | Everything there is to wear, packed into a short text                               |
| `store.js`    | The save (`cypher-club-save` in `localStorage`)                                     |

| File                                     | What it does                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| `synth.js`, `music.js`                   | Drums, bass, keys and scratches made by code; the mixing desk and room    |
| `human.js`, `real.js`, `cars.js`         | The people, materials and cars shared with the other games                |
| `rig.js`, `looks.js`, `people.js`        | Joints for dancing with hands and feet that stay put; clothes; a person   |
| `crowd.js`                               | The regulars, the DJ, the bartender and the guests                        |
| `kit.js`, `club.js`, `street.js`         | Building blocks; the club; the street outside                             |
| `flirt.js`                               | Kisses and hearts in the air                                              |
| `lights.js`, `post.js`                   | Beams, lasers, LED wall, smoke, confetti; wet floor, glow and film look   |
| `game.js`, `ui.js`, `input.js`, `net.js` | Runs everything; screens; keyboard, touch and controller; the online side |
| `../src/worker.js`                       | Rooms: one clock and one song for everybody, and a relay                  |

On localhost `window.G` gives access to the running game.
