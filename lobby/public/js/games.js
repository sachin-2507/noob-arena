/* ===== Add new games here (newest first). =====
   id: short name, url: the game's own link (used for Share), path: where it runs inside the lobby app
   (also add it to src/worker.js and wrangler.jsonc), img: picture in public/img (16:9, shown in the
   game list and in the big "Selected game" card), added: date it went live (shows a NEW badge for 21 days).
   genre: a couple of words. about: what the (i) button next to the clock shows: the goal, how to play
   (a few short lines) and the controls on each kind of device. */
const GAMES = [
  {
    id: 'saddle-smash',
    name: 'Saddle Smash',
    url: 'https://saddle-smash.noob-arena.workers.dev/',
    path: '/play/saddle-smash/',
    img: '/img/saddle-smash.jpg',
    genre: '3D horse race',
    pitch:
      'Gallop three laps of a countryside course, jump the fences and knock rival riders out of the saddle with a padded lance and a well-aimed kick.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    about: {
      goal: 'Win a three-lap race against five riders, by being the fastest or by knocking the others off their horses on the way.',
      how: [
        "Hold gallop to go fast, but it uses your horse's stamina: ease off to a canter to get it back.",
        'Turning hard at a gallop makes your horse skid, and you can slide off. Slow down before tight bends.',
        'Press jump a few metres before each fence. Too late, too early or too slow and your horse clips it, crashes or refuses.',
        'Poke riders near you with your lance, kick the one right beside you, and duck when someone winds up a poke at you.',
        "Every hit shakes a rider's balance. At zero they fall off and climb back on a few seconds later.",
      ],
      controls: {
        phone:
          'Drag on the left side to steer, hold Gallop to go fast, and tap Jump, Poke, Kick and Duck. You can also steer by tilting (Settings).',
        pad: 'Left stick steers, RT gallops, LT slows down. A jumps, X pokes, B kicks, Y ducks, Start pauses.',
        kb: 'A/D or ←/→ steer, W or ↑ gallops, S or ↓ slows. Space jumps, J pokes, K kicks, L ducks, Esc pauses.',
      },
    },
  },
  {
    id: 'rail-rush',
    name: 'Rail Rush',
    url: 'https://rail-rush.noob-arena.workers.dev/',
    path: '/play/rail-rush/',
    img: '/img/rail-rush.jpg',
    genre: '3D runner',
    pitch:
      'Dash across subway train roofs, dodge oncoming express cars, flip 180° upside-down through Gravity Portals and unleash Overdrive Smash!',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    about: {
      goal: 'Outrun the Robo-Warden, rack up Close Calls and set the highest score across Sunset Yards, Neon Subway and Sky Bridge.',
      how: [
        'Swipe or steer across 3 tracks, jump over red barriers, roll under yellow gates and climb ramps onto train roofs.',
        'Dodge trains and barriers at the last split-second to score Close Calls and charge Overdrive.',
        'When Overdrive fills, you automatically smash straight through every train and barrier in your path!',
        'Enter glowing cyan-magenta Gravity Portals to flip the entire city 180° upside-down for 2× Score.',
        'Double-tap or press Shift / E to ride your Hoverboard shield, and spend coins on runners, boards and power-up upgrades.',
      ],
      controls: {
        phone:
          'Swipe left/right to switch lanes, swipe up to jump, swipe down to roll or fast-drop. Double-tap or tap BOARD for your hoverboard.',
        pad: 'D-pad or left stick steers, jumps and rolls. X or RB activates your hoverboard, Start pauses.',
        kb: 'Arrow keys or WASD steer, jump (also Space) and roll/fast-drop. Shift or E activates your hoverboard, P or Esc pauses.',
      },
    },
  },
  {
    id: 'morph-mayhem',
    name: 'Morph Mayhem',
    url: 'https://morph-mayhem.noob-arena.workers.dev/',
    path: '/play/morph-mayhem/',
    img: '/img/morph-mayhem.jpg',
    genre: 'Action brawler',
    pitch:
      'Kiro found the Morphband! Turn into a lava crocodile, a lightning gecko or a rock tortoise and smash a robot army, then take down the giant Junk Titan.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    about: {
      goal: 'Save the city: smash three waves of Scrapbots, then beat the giant Junk Titan.',
      how: [
        'When the Morphband glows, press Morph and pick a creature. A form lasts 30 seconds, then the band recharges.',
        'Magmaw (lava crocodile) has fire punches and a Lava Slam that hits everything around him.',
        'Zippit (lightning gecko) is super fast, can double jump and Bolt Dash through a line of robots.',
        'Boulderback (rock tortoise) unlocks in wave 3: he smashes Shieldbot shields, blocks hits and rolls over everything.',
        'Jump over the Titan’s stomp waves. After a stomp its core opens: hit it for double damage!',
        'Robots and crates drop pink orbs (health) and blue orbs (Morphband charge).',
      ],
      controls: {
        phone:
          'Left side of the screen moves, drag on the right to look. Big button attacks, ⚡ power move, ↑ jumps, ↻ dodges. Tap the Morphband (top left) to transform.',
        pad: 'Left stick moves, right stick looks. X attacks, Y power move, A jumps, B dodges, LB or RB opens the Morphband.',
        kb: 'WASD moves, mouse looks. Click or J attacks, right click or K power move, Space jumps, Shift dodges, E opens the Morphband, 1–3 morph straight away.',
      },
    },
  },
  {
    id: 'palmora',
    name: 'Palmora',
    url: 'https://palmora.noob-arena.workers.dev/',
    path: '/play/palmora/',
    img: '/img/palmora.jpg',
    genre: 'Open world',
    pitch:
      'A sunny city by the sea that is all yours. Drive, ride, sail and fly, shop for clothes and haircuts, buy cars and homes, take on missions and dodge the police.',
    tags: ['phone', 'pad', 'kb'],
    added: '2026-12-15',
    about: {
      goal: 'Make it big in Palmora: finish Rico’s seven story missions, earn money and own the city’s best cars, boats, planes and homes.',
      how: [
        'Follow the yellow ★ on your map to the next story mission. Blue markers are races, jobs and challenges.',
        'Walk into shops to buy clothes, haircuts, jewellery and food. Buy cars, boats and planes at the dealers.',
        'Get in any vehicle, even one that is not yours. Steal one and the police come after you: get out of sight to lose them.',
        'Drive a yellow taxi to take fares, deliver pizzas, hit stunt jumps and hunt for 30 hidden golden shells.',
        'Sleep in a home you own to save and skip time. Your game also saves by itself.',
      ],
      controls: {
        phone:
          'Left side of the screen moves, right side looks. Buttons on the right: get in, gas, brake, jump. 📱 opens your phone, 🗺️ the map.',
        pad: 'Left stick moves, right stick looks. Y gets in, RT/LT gas and brake, A jumps, d-pad uses shops. Back opens the map, Start the phone.',
        kb: 'WASD moves, mouse looks, F gets in, E uses, Space jumps, Shift sprints. M opens the map, P the phone.',
      },
    },
  },
  {
    id: 'jet-rush',
    name: 'Jet Rush',
    url: 'https://jet-rush.noob-arena.workers.dev/',
    path: '/play/jet-rush/',
    img: '/img/jet-rush.jpg',
    genre: '3D racing',
    pitch:
      'Hover-jet racing a few feet above the road. Five tracks with tunnels and bridges, boost pads, slipstreams, upgrades and races with friends.',
    tags: ['online', 'players:1–6', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    about: {
      goal: 'Finish first. Win races to earn coins for faster jets, upgrades and new tracks.',
      how: [
        'Your jet speeds up by itself: steer through the corners and keep off the gravel.',
        'Hold boost to burn your boost tank. Fly over the glowing pads for a free boost.',
        'Tuck in right behind another jet to catch its slipstream, then pass it.',
        'Press boost just as the lights go out for a perfect start.',
        'Spend coins in the garage on 5 jets, 4 upgrades each and paint, and unlock 5 tracks.',
        'Race bots on Easy, Normal or Hard, try a time trial, or make a room for up to 6 friends.',
      ],
      controls: {
        phone:
          'Tap ‹ › to steer, or turn on tilt steering in settings and turn your phone like a wheel. Hold BOOST, tap BRAKE.',
        pad: 'Left stick steers, A or RT boosts, B or LT brakes, Y changes the camera, Start pauses.',
        kb: '← → or A D steer, Space or ↑ boosts, ↓ brakes, C changes the camera, Esc pauses.',
      },
    },
  },
  {
    id: 'ludo',
    name: 'Ludo',
    url: 'https://ludo.noob-arena.workers.dev/',
    path: '/play/ludo/',
    img: '/img/ludo.jpg',
    genre: 'Board game',
    pitch:
      'The classic board game, online. Roll, race and capture with friends or bots, earn coins and upgrade your tokens, board and dice.',
    tags: ['online', 'players:1–4', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    about: {
      goal: 'Be the first to bring all your tokens around the board and into your home.',
      how: [
        'Roll a 6 to bring a token out, then move it forward by what you roll.',
        "Land on someone else's token to capture it and send it back to start. Star and start squares are safe.",
        'A 6, a capture or reaching home gives you another roll. Three 6s in a row loses your turn.',
        'Classic: 4 tokens each. Quick: 2 tokens that start out on the board.',
        'Win games and capture tokens to earn coins, then spend them in the shop on new tokens, boards and dice.',
      ],
      controls: {
        phone: 'Tap your dice to roll, then tap a glowing token.',
        pad: 'A rolls and moves, D-pad picks a token, Start opens the menu.',
        kb: 'Space rolls and moves, ← → pick a token, 1–4 move that token, Esc opens the menu.',
      },
    },
  },
  {
    id: 'balloon-splash',
    name: 'Balloon Splash',
    url: 'https://balloon-splash.noob-arena.workers.dev/',
    path: '/play/balloon-splash/',
    img: '/img/balloon-splash.jpg',
    genre: 'Party shooter',
    pitch:
      'Cute otters, jelly water balloons and wild abilities. Crack loot crates, grab airdrops and soak your friends until they flop over.',
    tags: ['online', 'players:1–6', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    about: {
      goal: 'Soak the other otters with water balloons. The first to 15 splashes wins the match.',
      how: [
        'Throw balloons at other otters. Soaked otters flop over, then jump back in a few seconds later.',
        'Hold to charge a throw for more distance. Switch between water, jelly, frost, cluster and mega balloons.',
        'Open loot crates and grab supply drops to find abilities like Tidal Wave and Whirlpool.',
        'Play against bots, or make a room and send the link to up to 5 friends.',
      ],
      controls: {
        phone:
          'Left side of the screen moves, drag on the right to look. Tap Throw and Jump. Gyro aiming can be turned on in settings.',
        pad: 'Sticks move and look. Every button can be changed in settings.',
        kb: 'WASD move, mouse looks, hold left click to throw, right click aims, Space jumps, Shift sprints, 1–5 picks a balloon, Q uses your ability, E opens a crate.',
      },
    },
  },
];
