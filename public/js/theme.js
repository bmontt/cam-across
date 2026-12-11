// Light or dark, and the palette of the day. Both reach the page as CSS custom properties; the
// glyph effects read the palette's four accents from them.
import { store } from './store.js';
import { cssVar, setPalette } from './ascii.js';
import { paletteFor, paletteById, paletteCss, applyPalette } from './palette.js';

/** Give the glyph effects the accents of the current palette and theme. */
function syncGlyphColors() {
  setPalette(['--a1', '--a2', '--a3', '--a4'].map(cssVar));
}

/** The tab icon: the corner of the logo (C, R over A) in the palette of the day. */
function syncFavicon() {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  const [accent, onAccent, tint, onTint] = ['--accent', '--on-accent', '--hl-cell', '--on-hl'].map(cssVar);
  const tile = (x, y, fill) => `<rect x="${x}" y="${y}" width="13.5" height="13.5" rx="2" fill="${fill}"/>`;
  const letter = (x, y, fill, ch) => `<text x="${x}" y="${y}" fill="${fill}">${ch}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#24211d"/>`
    + tile(2, 2, accent) + tile(16.5, 2, '#ffffff') + tile(2, 16.5, tint)
    + `<g font-family="Helvetica,Arial,sans-serif" font-weight="800" font-size="10.5" text-anchor="middle">`
    + letter(8.75, 12.6, onAccent, 'C') + letter(23.25, 12.6, '#202124', 'R') + letter(8.75, 27.1, onTint, 'A') + '</g></svg>';
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Set the stored theme (or the system's) on the page. */
export function applyTheme() {
  const t = store.get('theme', null) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const root = document.documentElement;
  root.dataset.theme = t;
  // js/boot.js painted the page colour before the CSS loaded; keep it in step with the theme
  const bg = cssVar('--bg');
  root.style.background = bg;
  root.style.colorScheme = t;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = bg; m.removeAttribute('media'); });
  syncGlyphColors();
  syncFavicon();
  return t;
}

/** Wire the header's theme button. */
export function initTheme() {
  applyTheme();
  document.getElementById('themeBtn')?.addEventListener('click', () => {
    store.set('theme', document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
    applyTheme();
  });
}

/**
 * Put a palette on the page and remember it, so the next page paints with it from its first frame.
 * @param {import('./palette.js').Palette} palette
 * @param {boolean} [remember] false for a palette that only this page shows for a while (the About page's seasons)
 */
export function showPalette(palette, remember = true) {
  applyPalette(palette);
  if (remember) store.set('palette', { id: palette.id, css: paletteCss(palette) });
  syncGlyphColors();
  syncFavicon();
  return palette;
}

/**
 * The palette for a date: its holiday's, else its puzzle's mood, else an everyday one.
 * ?palette=<id> shows any palette instead (a preview).
 * @param {string} date YYYY-MM-DD
 * @param {string|null} [mood] the puzzle's mood tag
 */
export function usePalette(date, mood = null) {
  const asked = paletteById(new URLSearchParams(location.search).get('palette'));
  return showPalette(asked || paletteFor(date, mood));
}
