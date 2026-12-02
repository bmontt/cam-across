/* Runs in <head> before first paint, on every page (a classic script, so it blocks rendering):
   the theme and page colour, the last palette of the day, the hold on the page content until its
   glyph assembly draws (js/ascii.js), and the previous page's last swarm frame on a boot canvas.
   Moving between pages therefore never shows a bare or wrong-coloured frame. */
(function (d, w) {
  var t, h, i, pal, mq = function (q) { return !!w.matchMedia && matchMedia(q).matches; };
  try { t = JSON.parse(localStorage.getItem('camacross:v1:theme')); } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = mq('(prefers-color-scheme: light)') ? 'light' : 'dark';
  var bg = t === 'dark' ? '#1f1d1a' : '#fffdf8', m = document.querySelectorAll('meta[name="theme-color"]');
  d.setAttribute('data-theme', t); d.style.background = bg; d.style.colorScheme = t;
  for (i = 0; i < m.length; i++) { m[i].content = bg; m[i].removeAttribute('media'); }
  try { pal = JSON.parse(localStorage.getItem('camacross:v1:palette')); } catch (e) {}
  if (pal && typeof pal.css === 'string') {
    var s = document.createElement('style');
    s.id = 'ca-palette'; s.textContent = pal.css; document.head.appendChild(s);
    d.setAttribute('data-palette', pal.id);
  }
  if (mq('(prefers-reduced-motion: reduce)')) return;
  d.classList.add('ca-hold');
  setTimeout(function () { d.classList.remove('ca-hold'); if (w.__caBoot) w.__caBoot.stop(); }, 2500);
  try { h = JSON.parse(sessionStorage.getItem('camacross:handoff')); sessionStorage.removeItem('camacross:handoff'); } catch (e) {}
  if (!h || !h.p || !h.p.length || Date.now() - h.at > 3000 || h.w !== innerWidth || Math.abs(h.h - innerHeight) > 160) return;
  var W = innerWidth, H = innerHeight, r = Math.min(w.devicePixelRatio || 1, 2), c = document.createElement('canvas'), g, raf = 0, last = 0;
  c.className = 'ascii-overlay ca-boot'; c.width = W * r; c.height = H * r;
  c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:80';
  g = c.getContext('2d'); g.scale(r, r); g.textAlign = 'center'; g.textBaseline = 'middle';
  w.__caBoot = { parts: h.p, origin: h.o, stop: function () { cancelAnimationFrame(raf); c.remove(); w.__caBoot = null; } };
  (function draw(now) {
    var dt = last ? Math.min(3, (now - last) / 16.7) : 0, p;
    last = now || 1;
    g.clearRect(0, 0, W, H);
    for (i = 0; i < h.p.length; i++) {
      p = h.p[i]; // [x, y, size, glyph, colour, alpha]: keep drifting until the page takes over
      p[0] += Math.cos(i * 2.39996) * 0.3 * dt; p[1] += Math.sin(i * 2.39996) * 0.3 * dt;
      g.globalAlpha = p[5]; g.fillStyle = p[4];
      g.font = Math.round(Math.max(7, Math.min(30, p[2]))) + 'px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
      g.fillText(p[3], p[0], p[1]);
    }
    raf = requestAnimationFrame(draw);
  })(0);
  d.appendChild(c);
})(document.documentElement, window);
