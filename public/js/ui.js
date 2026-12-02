// Small shared UI pieces: one-line text, the toast and the screen-reader announcer.

/**
 * Keep text on one line: shrink the font from `max` toward `min` until it fits.
 * @returns {boolean} false if it still overflows at `min` (the caller then clips or scrolls it)
 */
export function fitText(box, max, min, overflows = () => box.scrollWidth > box.clientWidth + 0.5) {
  box.style.fontSize = `${max}px`;
  if (!overflows()) return true;
  const guess = Math.max(min, Math.floor(max * (box.clientWidth / Math.max(1, box.scrollWidth)) * 2) / 2);
  for (let size = guess; size >= min; size -= 0.5) {
    box.style.fontSize = `${size}px`;
    if (!overflows()) return true;
  }
  box.style.fontSize = `${min}px`;
  return false;
}

let announceTimer = 0;
/**
 * Say a message to screen readers through the polite live region #live. The region is emptied
 * first, so the same message twice in a row is read twice; the latest message wins.
 * @param {string} message
 */
export function announce(message) {
  const el = document.getElementById('live');
  if (!el) return;
  clearTimeout(announceTimer);
  el.textContent = '';
  announceTimer = setTimeout(() => { el.textContent = message; }, 60);
}

let toastTimer = 0;
/**
 * Show a short message in #toast, and announce it.
 * @param {string} message
 * @param {{ label: string, run: () => void }} [action] an optional button, for example Undo
 */
export function toast(message, action) {
  const el = document.getElementById('toast');
  if (!el) return;
  announce(message);
  el.textContent = message;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.addEventListener('click', () => { action.run(); el.classList.remove('show'); });
    el.append(b);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 6000 : 2200);
}
