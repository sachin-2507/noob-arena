// Noob Arena lobby service worker: keeps the lobby opening fast and lets it
// open even with a bad connection. Games (/play/...) and the visitor count (/api/...) always use the network.
const V = 'lobby-v28'; // bump when the files below change
const SHELL = [
  '/',
  '/css/lobby.css',
  '/js/games.js',
  '/js/lobby.js',
  '/manifest.webmanifest',
  '/icons/icon-180.png',
  '/icons/icon-192.png',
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
        .then((r) => {
          if (r.ok && !r.redirected) caches.open(V).then((c) => c.put('/', r.clone()));
          return r;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((r) => {
          if (r.ok) caches.open(V).then((c) => c.put(req, r.clone()));
          return r;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
