// The solve: the celebration over the board, then the result card. Both work on the page as it
// is (the board's cells, the card's elements), so anything can play them.
import { assemble, burst, decode, sweep, reduced } from './ascii.js';

/** From the first hop to the card: the sweep ends as the last bursts settle. */
const CARD_AFTER_MS = 1150;

/**
 * The grid hops in a diagonal wave under a sweep of lit glyphs, then three glyph bursts.
 * @param {HTMLElement} board the board element; its white cells hold their letter in `.ch` (data-letter)
 * @returns {Promise<void>} resolves when the result card should appear (at once under reduced motion)
 */
export function celebrate(board) {
  if (reduced()) return Promise.resolve();
  const white = [...board.querySelectorAll('.cell:not(.black)')];
  const size = Math.round(Math.sqrt(board.childElementCount));
  for (const el of white) {
    const i = +el.dataset.i;
    const ch = el.querySelector('.ch');
    setTimeout(() => {
      el.classList.remove('wave');
      void el.offsetWidth;
      el.classList.add('wave');
      decode(ch, ch.dataset.letter ?? ch.textContent, 2, 30); // the letter itself, not a glyph of a decode in flight
    }, (Math.floor(i / size) + (i % size)) * 60);
  }
  sweep(white, { ms: 1100, origin: [0, 0] });
  const b = board.getBoundingClientRect();
  [[0.5, 0.45], [0.2, 0.3], [0.8, 0.3]].forEach(([fx, fy], k) => {
    setTimeout(() => burst(b.left + b.width * fx, b.top + b.height * fy, { count: k ? 60 : 110, spread: k ? 0.8 : 1.15 }), 500 + k * 260);
  });
  return new Promise((resolve) => setTimeout(resolve, CARD_AFTER_MS));
}

/**
 * Fill the result card and assemble it out of glyphs.
 * @param {{ time: string, info: string, best?: boolean }} result `best` shows the fastest-solve line
 */
export function openCard({ time, info, best = false }) {
  document.getElementById('doneTime').textContent = time;
  document.getElementById('doneInfo').textContent = info;
  document.getElementById('doneBest').hidden = !best;
  const modal = document.getElementById('doneModal');
  modal.hidden = false;
  assemble(modal.querySelector('.card'), { ms: 800, origin: [0.5, 0.3] });
}
