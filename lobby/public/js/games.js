/* ===== Add new games here (newest first). =====
   id: short name, url: the game's own link (used for Share), path: where it runs inside the lobby app
   (also add it to src/worker.js and wrangler.jsonc), img: picture in public/img (16:9),
   added: date it went live (shows a NEW badge for 21 days). */
const GAMES = [
  {
    id: 'ludo',
    name: 'Ludo',
    url: 'https://ludo.noob-arena.workers.dev/',
    path: '/play/ludo/',
    img: '/img/ludo.jpg',
    pitch:
      'The classic board game, online. Roll, race and capture with friends or bots, earn coins and upgrade your tokens, board and dice.',
    tags: ['online', 'players:1–4', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
  },
  {
    id: 'balloon-splash',
    name: 'Balloon Splash',
    url: 'https://balloon-splash.noob-arena.workers.dev/',
    path: '/play/balloon-splash/',
    img: '/img/balloon-splash.jpg',
    pitch:
      'Cute otters, jelly water balloons and wild abilities. Crack loot crates, grab airdrops and soak your friends until they flop over.',
    tags: ['online', 'players:1–6', 'phone', 'pad', 'kb'],
    added: '2026-12-15',
  },
];
