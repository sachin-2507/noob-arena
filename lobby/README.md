# Noob Arena lobby

The games list at <https://lobby.noob-arena.workers.dev>. It is an installable web app: on iPhone,
open it in Safari → Share → **Add to Home Screen**; on Android, Chrome offers **Install**.

- `public/js/games.js`: the list of games shown on the page. Edit this to add a game.
- `public/js/lobby.js`: draws the cards, sharing, install banner, controller navigation.
- `public/sw.js`: service worker that keeps the lobby opening offline. Bump `V` when you change the
  files listed in it, together with the `?v=` numbers in `public/index.html` (`npm run check` compares them).
- `public/splash/`, `public/icons/`: iPhone/iPad splash screens and app icons.
- `src/worker.js`: serves `/play/<game>/` by forwarding to that game's Worker through a
  [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/),
  so games open inside the installed app instead of leaving it.

Run it together with the games from the repository root with `npm run dev`.
