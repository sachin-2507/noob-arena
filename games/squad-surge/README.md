# Squad Surge

A 3D superhero co-op game. Four heroes defend a city at night against robot armies and, in the last
mission, a giant mech. Play with three bot heroes or with up to three friends online; bots fill any
empty seat.

Play it at https://squad-surge.noob-arena.workers.dev or in the [lobby](https://lobby.noob-arena.workers.dev).

## The heroes

| Hero        | Role    | Attack         | Power 1      | Power 2         | Ultimate    |
| ----------- | ------- | -------------- | ------------ | --------------- | ----------- |
| **Volt**    | Speed   | Shock Fists    | Arc Dash     | Chain Lightning | Overload    |
| **Bulwark** | Tank    | Shield Bash    | Barrier Wall | Ground Slam     | Aegis Dome  |
| **Gravia**  | Control | Graviton Pulse | Lift         | Hurl            | Singularity |
| **Morph**   | Brawler | Rend           | Beast Form   | Raptor Flight   | Primal Roar |

Powers have cooldowns. The ultimate charges as you deal damage.

## Missions

1. **Nightfall:** hold the downtown plaza against three waves.
2. **Blackout:** destroy the four relay pylons draining the city's power grid while robots guard them.
3. **Last Line:** guard the evac zone until the transport arrives.
4. **Iron Titan:** bring down WARDEN-9. Its plating shrugs off most damage until it staggers; watch the
   red rings for rockets and stomps, and get out of the beam.

## Controls

| Action   | Keyboard and mouse | Controller       | Touch              |
| -------- | ------------------ | ---------------- | ------------------ |
| Move     | WASD               | Left stick       | Left stick         |
| Aim      | Mouse              | Right stick      | Drag on the right  |
| Attack   | Left click         | RT or X          | ✦                  |
| Power 1  | Q or middle click  | LB               | 1                  |
| Power 2  | E or right click   | RB               | 2                  |
| Ultimate | R or F             | Y, or LB + RB    | ULT                |
| Jump     | Space              | A                | ⤒                  |
| Sprint   | Shift              | Left stick click | Push the stick far |
| Revive   | Hold G             | Hold B           | Hold ✚             |
| Pause    | Esc                | Start            | ❚❚                 |

## How it works

- **Rendering:** three.js with physically based materials, an HDR night sky for lighting, ambient
  occlusion, bloom and colour grading. Textures and skies are CC0 from [Poly Haven](https://polyhaven.com).
  Heroes and robots are built in code and rigidly skinned, so a whole character costs a few draw calls.
- **Online:** a Durable Object relays messages for each room. The host runs the robots and the mission
  and streams snapshots; every player simulates their own hero and sends hits to the host.
- **Bots:** hero bots revive teammates, guard objectives and dodge the titan's attacks. Robots share
  attack tokens so only a few shoot at one hero at a time.

## Develop

```bash
npm run dev -w games/squad-surge
```

Tests (`npm test` from the repo root) check the city layout, the network protocol, and play every mission
headless with four bot heroes. Open the page with `?debug=1` to get a `G` object in the console with
`G.auto()` (a bot plays your hero), `G.win()` and `G.god()`.
