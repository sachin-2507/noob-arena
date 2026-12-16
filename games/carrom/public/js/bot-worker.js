// Runs the computer player off the main thread, so the table stays smooth while it thinks.
import { chooseShot } from './bot.js';

onmessage = (e) => {
  const { id, state, level } = e.data;
  try {
    postMessage({ id, shot: chooseShot(state, level) });
  } catch (err) {
    postMessage({ id, error: String(err && err.message) });
  }
};
