/* ===== Add new games here (newest first). =====
   id: short name, url: the game's own link (used for Share), path: where it runs inside the lobby app
   (also add it to src/worker.js and wrangler.jsonc), img: picture in public/img (16:9, shown in the big
   banner when the game is picked; the game cards use its small copy in img/t), added: date it went live
   (the three latest games get a NEW badge for up to 21 days, gone for each player once they have played
   them). save: the start of the game's own localStorage key(s): a save there means this player has played
   it (say through a friend's invite link), so its NEW badge goes too. cat: the filter it is listed under:
   action | racing | board (board and puzzle games). tags: 'online' also lists it under "With friends".
   genre: a couple of words. about: what "How to play" shows: the goal, how to play (a few short lines)
   and the controls on each kind of device. */
const GAMES = [
  {
    id: 'stowaway',
    name: 'Stowaway',
    url: 'https://stowaway.noob-arena.workers.dev/',
    path: '/play/stowaway/',
    img: '/img/stowaway.jpg',
    genre: 'Hidden roles on a night ship',
    cat: 'action',
    pitch:
      'Up to thirty people on a ship in a storm, and some of them are not crew. Do your jobs, talk to whoever is near you, and vote the stowaways overboard.',
    tags: ['online', 'players:1–30', 'phone', 'pad', 'kb'],
    added: '2026-12-24',
    save: 'stowaway-save',
    about: {
      goal: 'Crew: finish the work or find the stowaways. Stowaway: get rid of the crew without being caught.',
      how: [
        'Everybody gets a secret role. The arrows on the floor lead to your next job, on three decks from the engine room to the bridge.',
        'Found a body? Report it. Everybody meets in the mess hall, talks and votes, and whoever gets the most votes goes over the rail.',
        'Stowaways slip through the ducts, put out the lights, shut doors, flood the ship and lie at the table.',
        'On a ship of your own you can talk by voice: people hear you only when they are near, and walls muffle you. The dead talk among themselves.',
        'Play at once with bots, board a public ship, or send friends a link to yours.',
      ],
      controls: {
        phone: 'Left thumb walks, right thumb looks round. Buttons for everything else.',
        pad: 'Left stick walks, right stick looks. A does a job, Y reports, X kills.',
        kb: 'WASD walks, the mouse looks, Shift is quiet. E does a job, R reports, Q kills, F for ducts, M is the map, N the microphone, C the camera.',
      },
    },
  },
  {
    id: 'powder-hound',
    name: 'Powder Hound',
    url: 'https://powder-hound.noob-arena.workers.dev/',
    path: '/play/powder-hound/',
    img: '/img/powder-hound.jpg',
    genre: 'Downhill snowboarding',
    cat: 'racing',
    pitch:
      'Three kilometres of deep powder from the summit to the valley. Lean until your hand drags through the snow, and send it off every ridge.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-23',
    save: 'powder-hound-save',
    about: {
      goal: 'Ride a whole mountain, your way: just for the feeling, for the win, or for your life.',
      how: [
        'Free Ride has no clock and nothing on the screen. Race three rivals, outrun an avalanche, or go for tricks.',
        'Hold a turn to dig the edge in. Deep carves, tricks and close calls fill the boost.',
        'Hold Jump to crouch and let go at the lip. In the air: spin, flip and grab, then straighten up to land.',
        'Three mountains: a golden evening, a cold blue morning, and a full moon with falling snow.',
        'Medals open new outfits.',
      ],
      controls: {
        phone:
          'Left thumb carves, tucks and brakes; right thumb has Jump and Boost. In the air Jump becomes Grab.',
        pad: 'Left stick carves, spins and flips, A jumps and grabs, RT tucks, LT brakes, X boosts, Start pauses.',
        kb: 'Left and right carve and spin, up tucks, down brakes, Space jumps and grabs, Shift boosts, Esc pauses.',
      },
    },
  },
  {
    id: 'apex-circuit',
    name: 'Apex Circuit',
    url: 'https://apex-circuit.noob-arena.workers.dev/',
    path: '/play/apex-circuit/',
    img: '/img/apex-circuit.jpg',
    genre: 'GT racing',
    cat: 'racing',
    pitch:
      'Ten GT cars and one hillside circuit, in low sun or pouring rain. Brake late, use the kerbs and tuck in behind the car ahead to get past.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-23',
    save: 'apex-circuit-save',
    about: {
      goal: 'Win the race, or beat your own best lap in the time attack.',
      how: [
        'Brake in a straight line before the bend, let go as you turn in, and squeeze the gas on the way out.',
        'Close behind another car the air is thinner: you go faster on the straights. Use it to pass.',
        'Tyres need some heat before they grip. Four green marks beside the gear mean they are ready.',
        'Rain makes everything longer: brake sooner and keep off the painted kerbs.',
        'In a time attack your best lap drives along as a ghost. Afterwards, watch the race again from the TV cameras.',
      ],
      controls: {
        phone: 'Hold the phone sideways. Left thumb steers, right thumb has Gas and Brake.',
        pad: 'Left stick steers, RT is gas, LT brakes, B is the handbrake, Y changes the view, LB and RB shift.',
        kb: 'Arrows or WASD drive, Space is the handbrake, C changes the view, V looks back, R resets, Q and E shift, Esc pauses.',
      },
    },
  },
  {
    id: 'knee-down',
    name: 'Knee Down',
    url: 'https://knee-down.noob-arena.workers.dev/',
    path: '/play/knee-down/',
    img: '/img/knee-down.jpg',
    genre: 'Motorcycle grand prix',
    cat: 'racing',
    pitch:
      'Grand prix bikes at 350 km/h, 64 degrees of lean and eleven rivals who want the same corner. Brake late, get your elbow down, stay on.',
    tags: ['online', 'players:1–8', 'phone', 'pad', 'kb'],
    added: '2026-12-23',
    save: 'knee-down-save',
    about: {
      goal: 'Be first over the line, and still be on the bike when you get there.',
      how: [
        'Five circuits: Tuscan hills, a coast, the Alps, a red canyon and a harbour city at night.',
        'Follow the arrows on the road: green is gas, red is brake. Lower the bike to pull it out of a corner.',
        'Riding aids on Full brake for the corners with you. On Pro, too much gas while leaned over throws you off.',
        'Sit close behind someone on the straight for the slipstream. Tyres start cold and wear out.',
        'Race, try to beat your own ghost, ride the championship, or make a room for up to 8 friends.',
        'Prize money buys new bikes, parts and circuits.',
      ],
      controls: {
        phone:
          'Arrows, tilt or screen halves lean the bike. The gas is automatic; hold Brake, and Low out of corners.',
        pad: 'Left stick leans, RT gas, LT brake, A lowers the bike, Y changes the camera, Start pauses.',
        kb: 'Left and right lean, up is gas, down is brake, Space lowers the bike, C changes the camera, Esc pauses.',
      },
    },
  },
  {
    id: 'hill-bomb',
    name: 'Hill Bomb',
    url: 'https://hill-bomb.noob-arena.workers.dev/',
    path: '/play/hill-bomb/',
    img: '/img/hill-bomb.jpg',
    genre: 'Downhill longboarding',
    cat: 'racing',
    pitch:
      'One board, no brakes, all the way down. Tuck on the straights, put a hand down in the bends and squeeze past the station wagons at 60 mph.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-23',
    save: 'hill-bomb-save',
    about: {
      goal: 'Get to the bottom of the mountain first, and in one piece.',
      how: [
        'Three roads: a coast in the last sun, red desert rock and a misty forest pass. Each has a bronze, silver and gold time.',
        'Tuck on the straights for speed. A tucked board barely turns, so stand up before the bend.',
        'Slide into sharp bends: it takes speed off and turns you tight. Red on the little map means slide.',
        'Close passes, long slides and overtaking Nico and the others build a chain, up to ×5. A fall ends it.',
        'Your points open new shirts, helmets and wheels in the Kit.',
      ],
      controls: {
        phone: 'Left thumb steers. Hold Tuck for speed and Slide for the bends.',
        pad: 'Left stick steers, A or RT tucks, X or LT slides, Start pauses.',
        kb: 'A and D or the arrows steer, W tucks, Space or S slides, R starts again, Esc pauses.',
      },
    },
  },
  {
    id: 'trade-blows',
    name: 'Trade Blows',
    url: 'https://trade-blows.noob-arena.workers.dev/',
    path: '/play/trade-blows/',
    img: '/img/trade-blows.jpg',
    genre: 'Platform brawler',
    cat: 'action',
    pitch:
      'A blacksmith, a cook, a tailor and five more settle it with the tools of their trade. Hit hard, jump far and knock everybody else off the stage.',
    tags: ['online', 'players:1–4', 'phone', 'pad', 'kb'],
    added: '2026-12-23',
    save: 'trade-blows-save',
    about: {
      goal: 'Knock the others off the stage. The more somebody is hurt, the further they fly.',
      how: [
        'Pick one of 8 craftspeople. Each has their own tool, weight and big moves: hammer, frying pan, harpoon, rake, lamp pole, satchel, mallet or needle.',
        'Quick swings hurt, big swings send them flying. Hold a big one to make it stronger, and push up, down or sideways for a different move.',
        'Thrown off? You have two more jumps in the air, a rising move and the edge of the stage to grab.',
        'Climb the Ladder in seven fights, or play Bout, Pairs and Rush Hour on a quay, in a clock tower, over the roofs and on a windmill.',
        'Play online: make a room and send friends the link. Up to 4, and bots fill the free places.',
      ],
      controls: {
        phone:
          'Left thumb moves, down drops through a ledge. Buttons for a quick swing, a big swing, jump and dodge.',
        pad: 'Left stick moves, A jumps, X is a quick swing, Y a big one (hold it), B dodges, Start pauses.',
        kb: 'WASD or arrows move, Space jumps, J is a quick swing, K a big one (hold it), L or Shift dodges, Esc pauses.',
      },
    },
  },
  {
    id: 'rocket-rustlers',
    name: 'Rocket Rustlers',
    url: 'https://rocket-rustlers.noob-arena.workers.dev/',
    path: '/play/rocket-rustlers/',
    img: '/img/rocket-rustlers.jpg',
    genre: 'Rocket pack shooter',
    cat: 'action',
    pitch:
      'Outlaws, steam rocket packs and far too much dynamite. Fly through the canyon, grab a better gun and win the shootout, alone or with friends.',
    tags: ['online', 'players:1–8', 'phone', 'pad', 'kb'],
    added: '2026-12-23',
    save: 'rocket-rustlers-save',
    about: {
      goal: 'Fly, aim and shoot faster than the other rustlers. First to the goal wins.',
      how: [
        'Your rocket pack burns steam. Let go of it for a moment and the tank fills again, quickest with both boots on the ground.',
        'You start with a six-shooter. Crank gun, rocket launcher, storm coil, harpoon and more lie around the map: carry two at a time.',
        'Throw dynamite round corners, pick up vests and canteens, and use the shovel when somebody gets too close.',
        'Four games: Shootout, Posse War, Gold Rush and Holdout against waves of bandits. Four maps: a canyon, a gold mine, a snowy pass and a forest with waterfalls.',
        'Play online: make a room and send friends the link. Up to 8, and bots fill the free places.',
      ],
      controls: {
        phone:
          'Left thumb moves, push up to fly. Right thumb aims, push further to shoot. Buttons for dynamite, other gun, reload and shovel.',
        pad: 'Left stick runs, A or LT flies, right stick aims, RT shoots, RB throws dynamite, Y other gun, X reloads, B shovel.',
        kb: 'A and D run, W or Space flies, the mouse aims and shoots, G or right click throws dynamite, Q other gun, R reloads, F shovel.',
      },
    },
  },
  {
    id: 'cypher-club',
    name: 'Cypher Club',
    url: 'https://cypher-club.noob-arena.workers.dev/',
    path: '/play/cypher-club/',
    img: '/img/cypher-club.jpg',
    genre: 'Hip hop dance club',
    cat: 'action',
    pitch:
      'A hip hop club where the beat never stops. Walk in, find your spot on the floor and throw down your own moves, from the two step to the backflip.',
    tags: ['online', 'players:1–14', 'phone', 'pad', 'kb'],
    added: '2026-12-22',
    save: 'cypher-club-save',
    about: {
      goal: 'Dance on the beat, fill the hype and own the circle. Or just hang out: there is a bar, a DJ and a crowd that answers.',
      how: [
        'A ring closes round your feet on every beat. Start a move right as it shuts for a Perfect.',
        '32 moves on four pages: grooves, old school, power moves and floor work. Put four together and you have your own routine.',
        'Moves in the circle count for more. A full hype bar sets you on fire: double points and the Double Backflip.',
        'Call somebody out for a battle, two turns each. Or use the emotes: blow a kiss, wink, ask for a dance and do it as a pair.',
        'Walk in on the open floor, make a room for up to 14 friends, or dance with the regulars. Dress your dancer in the mirror first.',
      ],
      controls: {
        phone: 'Left thumb walks, right thumb looks round. Tap a move to dance it, swap pages with the tabs.',
        pad: 'Left stick walks, A B X Y are the moves, with RT the other four. LB and RB turn the page, LT your routine, press the right stick for emotes.',
        kb: 'WASD walks, 1 to 8 are the moves, Q and E turn the page, Space is a backflip, R your routine, T emotes, B battle, X drink or sit.',
      },
    },
  },
  {
    id: 'rat-rollers',
    name: 'Rat Rollers',
    url: 'https://rat-rollers.noob-arena.workers.dev/',
    path: '/play/rat-rollers/',
    img: '/img/rat-rollers.jpg',
    genre: 'Rat on a cheese wheel',
    cat: 'racing',
    pitch:
      'A fluffy little rat, a rolling wheel of cheese and a very long way down. Roll through clouds, jungle, snow, sea, canyon and a volcano, alone or with friends.',
    tags: ['online', 'players:1–8', 'phone', 'pad', 'kb'],
    added: '2026-12-22',
    save: 'rat-rollers-save',
    about: {
      goal: 'Keep your rat on its cheese wheel and roll to the big cheese at the end. In a race, be there first.',
      how: [
        'Pick one of 8 rats, then any of 35 courses in 6 worlds. Earn a star for finishing, one for the gold time and one for all the cheese.',
        'Jump the gaps and mind the mallets, paws, boulders, ice, wind and fire. Fall, and you go on from the last checkpoint.',
        'Tease button: your rat sticks its tongue out at the one next to it. That one gets cross.',
        'Race up to 7 bots, roll as far as you can in Endless Roll, or be the last rat up in Cracker Drop.',
        'Play online: make a room and send friends the link. Up to 8 rats, and bots fill the free places.',
      ],
      controls: {
        phone:
          'Left side of the screen rolls, drag on the right to look. Buttons to jump (hold for higher), dash and tease.',
        pad: 'Left stick rolls, right stick looks, A jumps, X or RT dashes, B teases, Y goes back to the checkpoint, Start pauses.',
        kb: 'WASD or arrows roll, Space jumps, Shift dashes, E teases, R goes back to the checkpoint, drag to look, Esc pauses.',
      },
    },
  },
  {
    id: 'dead-sprint',
    name: 'Dead Sprint',
    url: 'https://dead-sprint.noob-arena.workers.dev/',
    path: '/play/dead-sprint/',
    img: '/img/dead-sprint.jpg',
    genre: 'Open-world zombie',
    cat: 'action',
    pitch:
      'Zombies own the streets. Power up three beacons with your squad, then run for the rescue chopper before it leaves without you.',
    tags: ['online', 'players:1–8', 'phone', 'pad', 'kb'],
    added: '2026-12-20',
    save: 'dead-sprint-save',
    about: {
      goal: 'Survivors: switch on the 3 beacons in any order, then reach the helipad with the green lights before the chopper leaves. Zombies: hunt down and infect the whole squad.',
      how: [
        'Pick a map: Quarantine City, Harbor Lockdown or Pinewood Outbreak. Follow the minimap and the tall light beams to each beacon.',
        'Stand by a beacon until it is powered. The noise brings the horde, so cover each other.',
        'You carry an SMG, a shotgun and a scoped rifle, plus a cryo grenade that slows zombies down. Headshots do double damage.',
        'White first aid cases heal, green ammo tins refill your guns and orange cases make you faster. Look on the rooftops too.',
        'Anyone the horde takes down joins it. Zombies slash, leap and go into a rage. Play with bots, or with up to 8 friends online.',
      ],
      controls: {
        phone: 'Left stick moves, drag anywhere else to look. Buttons for fire, cryo, jump and reload.',
        pad: 'Left stick moves, right stick looks, RT fires, LT scopes, LB and RB swap weapons, A jumps, B throws cryo, X reloads, Y flashlight, View opens the map.',
        kb: 'WASD move, Shift sprint, Space jump, mouse look, left click fires, right click scopes, 1 2 3 weapons, G cryo, R reload, F flashlight, M map, Q zombie rage, Esc pause.',
      },
    },
  },
  {
    id: 'chameleon-hide',
    name: 'Chameleon Hide',
    url: 'https://chameleon-hide.noob-arena.workers.dev/',
    path: '/play/chameleon-hide/',
    img: '/img/chameleon-hide.jpg',
    genre: '3D paint hide & seek',
    cat: 'action',
    pitch:
      'You are a plain white figure. Paint your body to match the room, strike a pose and hide in plain sight while the hunter walks right past.',
    tags: ['online', 'players:1–10', 'phone', 'pad', 'kb'],
    added: '2026-12-19',
    save: 'chameleon-hide-save',
    about: {
      goal: 'Chameleons: find a spot, paint yourself to match it and stay unseen until the search time runs out. Hunters: find every one of them before it does.',
      how: [
        'Everyone meets in the start room. Stand on the red circle if you want to hunt. The others get 200 seconds to hide in one of 4 maps.',
        'Pick up colors from the room with the eyedropper, match the shine as well, and paint them on. Choose from 30 poses, and climb walls and ceilings.',
        'During the search you may still move, paint and run. The longer a hunter looks past you, the more Missed-Spot points you earn. Whistle if you dare.',
        'Up to 2 clones make it more confusing, but if one is hit you are out as well. When it is over, everyone who was never found glows red.',
        'Five modes: Basic, Infection (the found start hunting too), Double (everyone hides, then everyone hunts), Reverse Chicken Race and Team Battle.',
      ],
      controls: {
        phone:
          'Left stick moves, drag anywhere else to look. In paint mode, drag on your body to paint, beside it to turn, and pinch to zoom.',
        pad: 'Left stick moves, right stick looks, A jumps and climbs, X paints, Y poses, B crouches, LB clone, RB whistle, LT locks your body, RT fires.',
        kb: 'WASD move, Shift run, Space jump and climb, C crouch, F paint, hold R for poses, Q clone, 1 whistle, right click locks your body, 5 free camera, left click fires, Esc menu.',
      },
    },
  },
  {
    id: 'squad-surge',
    name: 'Squad Surge',
    url: 'https://squad-surge.noob-arena.workers.dev/',
    path: '/play/squad-surge/',
    img: '/img/squad-surge.jpg',
    genre: '3D superhero co-op',
    cat: 'action',
    pitch:
      'Four superheroes, one city at night and an army of robots. Team up with bots or up to three friends online and take down a giant mech.',
    tags: ['online', 'players:1–4', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'squad-surge/v1',
    about: {
      goal: 'Clear four missions as a squad of four heroes: hold off robot waves, destroy the relay pylons draining the power grid, guard an evac zone, then bring down the WARDEN-9 titan.',
      how: [
        'Pick a hero. Volt is fast lightning, Bulwark is a hard-light tank, Gravia throws enemies and cars around, and Morph turns into a beast or a raptor.',
        'Every hero has a basic attack, two powers on cooldowns and an ultimate that charges as you deal damage.',
        'Bots fill any empty seat. Online, up to four players share a room code; the host runs the robots.',
        'A downed hero gets back up if a teammate holds revive next to them. If the whole squad goes down, the mission fails.',
        'The titan shrugs off most damage. Hurt it enough and it staggers, exposing its core. Watch the red rings on the ground.',
      ],
      controls: {
        phone:
          'Left stick moves, drag on the right to look. Buttons for attack, both powers, ultimate, jump and revive.',
        pad: 'Left stick moves, right stick aims. RT or X attacks, LB and RB powers, Y (or LB + RB) ultimate, A jumps, B revives, Start pauses.',
        kb: 'WASD move, mouse aims, left click attacks. Q and E (or middle and right click) are powers, R ultimate, Space jump, Shift sprint, G revive, Tab scores, Esc pauses.',
      },
    },
  },
  {
    id: 'pool',
    name: '8 Ball Pool',
    url: 'https://pool.noob-arena.workers.dev/',
    path: '/play/pool/',
    img: '/img/pool.jpg',
    genre: 'Pool',
    cat: 'board',
    pitch:
      'Break the rack, pot your solids or stripes and sink the black 8 to win. Play the computer, a friend on the same phone, or anyone online.',
    tags: ['online', 'players:1–2', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'pool-save',
    about: {
      goal: 'Pot all of your group (solids 1–7 or stripes 9–15), then pot the black 8 before your opponent does.',
      how: [
        'The first ball potted after the break decides who is solids and who is stripes.',
        'Pot one of your balls and you shoot again. Miss, and it is the other player’s turn.',
        'Fouls give the other player ball in hand: potting the white, hitting nothing, hitting the wrong ball first, or no ball reaching a cushion.',
        'Pot the 8 early, or with a foul, and you lose. An 8 on the break goes back on its spot.',
        'Online, each shot has a 45 second clock. Run out and your opponent gets ball in hand.',
      ],
      controls: {
        phone:
          'Drag on the table to aim, slide the strip for fine aim, then pull the power bar and let go. Drag the white when you have ball in hand. The ball button adds spin.',
        pad: 'Left stick or D-pad aims, LB / RB fine aim, hold A and let go to shoot. Right stick moves the white in hand, Y spin, Start menu.',
        kb: '← → aim (hold Shift for fine aim), hold Space and let go to shoot. WASD moves the white in hand, Esc menu. A mouse aims and drags the power bar.',
      },
    },
  },
  {
    id: 'carrom',
    name: 'Carrom',
    url: 'https://carrom.noob-arena.workers.dev/',
    path: '/play/carrom/',
    img: '/img/carrom.jpg',
    genre: 'Board game',
    cat: 'board',
    pitch:
      'Flick the striker, pocket your coins and cover the red queen. Classic carrom against the computer, pass-and-play, or online with a friend.',
    tags: ['online', 'players:1–2', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'carrom-save',
    about: {
      goal: 'Pocket all nine of your coins (white or black) after the queen has been covered.',
      how: [
        'Place the striker on your baseline, aim, and flick it. Pocket one of your coins and you go again.',
        'The red queen can be pocketed once you have one coin in. Then pocket a coin of yours on the same or the next shot to cover her, or she goes back.',
        'Pocketing the striker is a foul: you lose your turn and one of your coins comes back to the middle.',
        'Coins of the other colour that you pocket count for your opponent.',
        'Online, each shot has a 45 second clock.',
      ],
      controls: {
        phone:
          'Slide the bar under the board to move the striker. Drag on the board to aim and pull the power bar, or pull the striker back like a catapult and let go.',
        pad: 'Left stick moves the striker, right stick or D-pad aims, LB / RB fine aim, hold A and let go to shoot, Start menu.',
        kb: 'A / D move the striker, ← → aim (Shift for fine), hold Space and let go to shoot, Esc menu.',
      },
    },
  },
  {
    id: 'chess',
    name: 'Chess',
    url: 'https://chess.noob-arena.workers.dev/',
    path: '/play/chess/',
    img: '/img/chess.jpg',
    genre: 'Board game',
    cat: 'board',
    pitch:
      'Real chess with every rule. Beat the computer from Easy to Expert, pass-and-play on one device, or play friends online with clocks, draw offers and rematches.',
    tags: ['online', 'players:1–2', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'chess-save',
    about: {
      goal: 'Checkmate the other king: attack it so it has no safe move left.',
      how: [
        'Tap a piece to see where it can go, then tap a square (or drag it there).',
        'All the rules are in: castling, en passant, promotion, stalemate, threefold repetition and the 50-move rule.',
        'Against the computer you can take moves back and ask for a hint.',
        'Online, pick a time control (or none), offer a draw or resign, and ask for a rematch with colours swapped.',
      ],
      controls: {
        phone: 'Tap a piece, then tap where it goes. You can also drag pieces.',
        pad: 'D-pad or left stick moves the cursor, A picks up and drops, B cancels, X hints, Y flips the board, Start opens the menu.',
        kb: 'Arrow keys move the cursor, Space or Enter picks up and drops, U undoes, H hints, F flips, Esc menu. A mouse works too.',
      },
    },
  },
  {
    id: 'sudoku',
    name: 'Sudoku',
    url: 'https://sudoku.noob-arena.workers.dev/',
    path: '/play/sudoku/',
    img: '/img/sudoku.jpg',
    genre: 'Puzzle',
    cat: 'board',
    pitch:
      'Fresh puzzles with exactly one answer, from Easy to Expert, plus a Daily puzzle. Notes, hints, undo and stats for your best times.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'sudoku-save',
    about: {
      goal: 'Fill the grid so every row, every column and every 3×3 box has the numbers 1 to 9 once each.',
      how: [
        'Pick a cell, then a number. Wrong numbers count as mistakes: three and the game is over (you get one second chance).',
        'Turn on Notes to pencil in the numbers a cell could be.',
        'Stuck? A hint fills in one cell for you. Undo takes back your last move.',
        'The Daily puzzle is the same for everyone each day. Keep your streak going!',
      ],
      controls: {
        phone: 'Tap a cell, then tap a number below the grid. The pencil button switches notes on and off.',
        pad: 'D-pad moves around the grid, LB / RB pick a number, A enters it, B erases, X switches notes, Y hints, Back undoes, Start pauses.',
        kb: 'Arrow keys or WASD move, 1–9 enter a number (Shift for a note), N switches notes, Backspace erases, Z undoes, H hints, Esc pauses.',
      },
    },
  },
  {
    id: 'saddle-smash',
    name: 'Saddle Smash',
    url: 'https://saddle-smash.noob-arena.workers.dev/',
    path: '/play/saddle-smash/',
    img: '/img/saddle-smash.jpg',
    genre: '3D horse race',
    cat: 'racing',
    pitch:
      'Gallop three laps of a countryside course, jump the fences and knock rival riders out of the saddle with a padded lance and a well-aimed kick.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'saddle-smash',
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
    cat: 'racing',
    pitch:
      'Run the tracks of an old city railway: over the trains, under the gates, through the tiled stations and out across the bay, with the guard right behind you.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'rail-rush-save',
    about: {
      goal: 'Outrun the guard and the police drone, rack up close calls and set the highest score through Sunset Yards, the subway and over Meridian Bridge.',
      how: [
        'Swipe or steer across 3 tracks, jump over the red and white barriers, slide under the yellow and black gates and climb ramps onto train roofs.',
        'Dodge trains and barriers at the last split-second to score Close Calls and charge Overdrive.',
        'When Overdrive fills, you automatically smash straight through every train and barrier in your path!',
        'Run through a gravity ring to turn the whole world upside down for a double score.',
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
    cat: 'action',
    pitch:
      'Kiro found the Morphband! Turn into a lava crocodile, a lightning gecko or a rock tortoise and smash a robot army, then take down the giant Junk Titan.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-16',
    save: 'mm-',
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
    cat: 'action',
    pitch:
      'An open-world crime story by the sea. Two partners against the Dock Vipers: rob stores, win gunfights, outrun the police, drive, fly and sail anything, and buy up the city.',
    tags: ['players:1', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    save: 'palmora.',
    about: {
      goal: 'Make it big in Palmora: finish the eleven story missions, take the docks from the Vipers, and own the city’s best businesses, cars, planes and homes.',
      how: [
        'Follow the yellow ★ on your map to the next story mission. Blue markers are races, jobs and challenges.',
        'Your partner runs, rides and shoots beside you. Switch between the two of you at any time, even across the city.',
        'Draw a gun at a shop counter to rob it, wipe out Viper corners to take their turf, or buy businesses that pay you.',
        'Walk into shops to buy clothes, haircuts, jewellery and food. Buy cars, boats and planes at the dealers.',
        'Get in any vehicle, even one that is not yours. Steal one and the police come after you: get out of sight to lose them.',
        'Your in-game phone lists everything there is to do, and has the garage, your crew and cheats. The game saves by itself.',
      ],
      controls: {
        phone:
          'Left side of the screen moves, right side looks. Buttons on the right: shoot, aim, get in, gas, brake, jump. The buttons at the top open your phone and the map, and switch partner.',
        pad: 'Left stick moves, right stick looks. Y gets in, RT/LT shoot and aim, or gas and brake, A jumps. Press both sticks in to switch partner. Back opens the map, Start the phone.',
        kb: 'WASD moves, mouse aims and shoots, F gets in, E uses, Space jumps, Shift sprints, Q picks a weapon, Y switches partner. M opens the map, P the phone.',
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
    cat: 'racing',
    pitch:
      'Hover-jet racing a few feet above the road. Five tracks with tunnels and bridges, boost pads, slipstreams, upgrades and races with friends.',
    tags: ['online', 'players:1–6', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    save: 'jet-rush-save',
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
    cat: 'board',
    pitch:
      'The classic board game, online. Roll, race and capture with friends or bots, earn coins and upgrade your tokens, board and dice.',
    tags: ['online', 'players:1–4', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    save: 'ludo-',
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
    cat: 'action',
    pitch:
      'Cute otters, jelly water balloons and wild abilities. Crack loot crates, grab airdrops and soak your friends until they flop over.',
    tags: ['online', 'players:1–6', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
    save: 'bs-',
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
