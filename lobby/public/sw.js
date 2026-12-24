// Noob Arena lobby service worker: keeps the lobby opening fast and lets it
// open even with a bad connection. Games (/play/...) and the visitor count (/api/...) always use the network.
const V = 'lobby-v57'; // bump when the files below change, with the ?v= numbers in index.html
// the page asks for its styles and scripts by version: a returning player gets the newest page from the network,
// and without the number it got the last version's saved styles and script to go with it, once after every update
const Q = '?v=' + V.slice('lobby-v'.length);
const SHELL = [
  '/',
  '/css/lobby.css' + Q,
  '/js/games.js' + Q,
  '/js/lobby.js' + Q,
  '/icons/icon-180.png' + Q,
  '/manifest.webmanifest',
  '/icons/icon-180.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/img/stowaway.jpg',
  '/img/t/stowaway.jpg',
  '/img/powder-hound.jpg',
  '/img/t/powder-hound.jpg',
  '/img/apex-circuit.jpg',
  '/img/knee-down.jpg',
  '/img/hill-bomb.jpg',
  '/img/trade-blows.jpg',
  '/img/rocket-rustlers.jpg',
  '/img/cypher-club.jpg',
  '/img/rat-rollers.jpg',
  '/img/dead-sprint.jpg',
  '/img/chameleon-hide.jpg',
  '/img/squad-surge.jpg',
  '/img/pool.jpg',
  '/img/carrom.jpg',
  '/img/chess.jpg',
  '/img/sudoku.jpg',
  '/img/saddle-smash.jpg',
  '/img/rail-rush.jpg',
  '/img/balloon-splash.jpg',
  '/img/ludo.jpg',
  '/img/jet-rush.jpg',
  '/img/palmora.jpg',
  '/img/morph-mayhem.jpg',
  // the game cards' small copies
  '/img/t/apex-circuit.jpg',
  '/img/t/knee-down.jpg',
  '/img/t/hill-bomb.jpg',
  '/img/t/trade-blows.jpg',
  '/img/t/rocket-rustlers.jpg',
  '/img/t/cypher-club.jpg',
  '/img/t/rat-rollers.jpg',
  '/img/t/dead-sprint.jpg',
  '/img/t/chameleon-hide.jpg',
  '/img/t/squad-surge.jpg',
  '/img/t/pool.jpg',
  '/img/t/carrom.jpg',
  '/img/t/chess.jpg',
  '/img/t/sudoku.jpg',
  '/img/t/saddle-smash.jpg',
  '/img/t/rail-rush.jpg',
  '/img/t/balloon-splash.jpg',
  '/img/t/ludo.jpg',
  '/img/t/jet-rush.jpg',
  '/img/t/palmora.jpg',
  '/img/t/morph-mayhem.jpg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(V)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
// keep a copy of a response for next time. The copy is taken at once: after a wait the page may already be
// reading the original, and copying it then fails
function keep(e, key, r) {
  const copy = r.clone();
  e.waitUntil(
    caches
      .open(V)
      .then((c) => c.put(key, copy))
      .catch(() => {}),
  );
  return r;
}
self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (
    req.method !== 'GET' ||
    url.origin !== location.origin ||
    url.pathname.startsWith('/play/') ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (req.mode === 'navigate') {
    // newest lobby when online, saved copy when offline
    e.respondWith(
      fetch(req)
        // (only the lobby page itself: a picture opened on its own must not become the offline lobby)
        .then((r) => (r.ok && !r.redirected && url.pathname === '/' ? keep(e, '/', r) : r))
        .catch(() => caches.match('/')),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((r) => (r.ok ? keep(e, req, r) : r))
        .catch(() => hit || new Response('', { status: 503, statusText: 'Offline' }));
      if (hit) e.waitUntil(net);
      return hit || net;
    }),
  );
});
