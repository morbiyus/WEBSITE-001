// VAZEDGAME — computer opponent in a background thread, so the page stays
// responsive while it thinks.
import { decide } from './decide.js';

self.addEventListener('message', (event) => {
  const { id, game, state, level, seat } = event.data || {};
  let move = null;
  try {
    move = decide(game, state, level, seat);
  } catch {
    move = null;
  }
  self.postMessage({ id, move });
});
