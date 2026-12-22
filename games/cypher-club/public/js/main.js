// Opens the doors.
import { UI } from './ui.js';
import { Game } from './game.js';
import { input, onCanvas } from './input.js';
import { save } from './store.js';

const ui = new UI();
const canvas = document.getElementById('view');
async function start() {
  if (!window.THREE || !window.REAL || !window.HUMAN) throw new Error('offline');
  const game = new Game(ui, canvas);
  ui.game = game;
  Object.assign(game.player.vol, { music: save.settings.music, fx: save.settings.fx });
  onCanvas(canvas);
  input.on = (a, v) => ui.act(a, v);
  // the first touch of anything turns the sound on
  const wake = () => game.player.unlock();
  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true });
  let t = 0;
  addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(() => game.film && game.resize(), 80);
  });
  await game.boot((k, word) => ui.loading(k, word));
  ui.ready();
  if (/localhost|127\.0\.0\.1/.test(location.hostname)) window.G = game;
}
start().catch((e) => {
  console.error(e);
  ui.failed(
    e.message === 'offline'
      ? 'No connection. Check your internet and try again.'
      : 'The club could not open on this device.',
  );
});
