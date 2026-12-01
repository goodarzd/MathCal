// Finds a day's best answer off the main thread, so the page never freezes while it searches.
import { DailyPuzzle, dateFromKey, solveBest } from './logic.js';

self.onmessage = (event) => {
  const { id, key, mode } = event.data;
  const solution = solveBest(new DailyPuzzle(dateFromKey(key), mode));
  self.postMessage({ id, solution });
};
