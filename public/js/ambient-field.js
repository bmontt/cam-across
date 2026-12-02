// ── ambient-field ── the glyph-field renderer behind the header ──────────────────
// Draws a grid of glyph cells with one WebGL fragment shader and a glyph atlas built at run time
// (the brodymontag.com ASCII pass: snap each pixel to its cell, quantise the cell's height to a level,
// stamp that level's glyph, then light it). It knows nothing about scenes: the engine (ambient.js)
// hands it two RGBA byte textures, one texel per cell.
//   data0  r height (0 to 1)   g light facing (0 to 1)   b palette coordinate (0 to 1)   a cover (0 to 1)
//   data1  r glyph slot        g ink alpha               b tint (accent) alpha            a hot alpha
// Glyph slot 0 means "from the height": the level picks · ∘ ╌ ┼ ◆, and the light and the palette
// coordinate colour it (fog in ink, luminous in the accent, white-hot or deep accent at the crest).
// Colour model: ink is the alpha of the fog colour; tint takes a glyph from the fog colour to the full
// accent of its palette coordinate and nothing else; hot is the separate crest channel (a glow around
// the glyph and its colour over the accent: white-hot in dark, a deep version of the accent in light).
// A ramp glyph is lit by the light as well, and only the light's brightest peaks glow.
// A slot from 1 to GLYPHS.length is that glyph; LETTER_BASE + 0..25 is a letter A to Z spread over the
// 3 x 3 cells inside a lattice square; BLANK is an empty cell.
// Without WebGL (no context, or a shader that does not build) `createRenderer` returns null; the engine
// then uses the Canvas 2D renderer of ambient-field-2d.js, which takes the same two textures.

/** The cell glyphs, by slot: slot 1 is the first character. The first seven are drawn as shapes. The digits 0 to 9 are in it, so a scene can show numbers. */
export const GLYPHS = '·∘╌┼◆╎■.,:;\'"-_=+*^~|/\\<>()[]{}#%@&$oO0xX●○◇▲△▼▽░▒▓█°•123456789';
/** The slot of the first letter of the 3 x 3 cell letters (A is this slot, Z is 25 more). */
export const LETTER_BASE = 200;
/** The slot of an empty cell: nothing is drawn, whatever the height. */
export const BLANK = 255;

const VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';

// the functions that both fragment shaders use: how a cell's glyph, ink, accent and crest become a premultiplied colour
const FRAG_HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uGlyphs, uData0, uData1;
uniform vec2 uRes, uOrigin, uGrid, uAtlas;
uniform float uCell, uAlpha, uSolved, uDark, uLit;
uniform vec3 uInk, uHot, uAcc0, uAcc1, uAcc2, uAcc3;

// ampToLevel of ascii-effect.ts, without its top cut-off
float level(float a) {
  return a < 0.05 ? 0.0 : a < 0.14 ? 1.0 : a < 0.28 ? 2.0 : a < 0.46 ? 3.0 : a < 0.65 ? 4.0 : 5.0;
}
vec4 over(vec4 acc, vec3 c, float a) { return vec4(acc.rgb * (1.0 - a) + c * a, acc.a * (1.0 - a) + a); }
// alphas are eased so that the middle of the range already reads: 0.3 shows as .63, 0.5 as .86
float ease(float a) { return 1.0 - pow(1.0 - clamp(a, 0.0, 1.0), 2.8); }
float glyph(float slot, vec2 off) { return texture2D(uGlyphs, vec2(slot * uCell + off.x, off.y) / uAtlas).a; }
// the palette coordinate picks the accent: flat bands with narrow joins
vec3 accentOf(float hue) {
  vec3 accent = mix(uAcc0, uAcc1, smoothstep(0.38, 0.42, hue));
  accent = mix(accent, uAcc2, smoothstep(0.58, 0.62, hue));
  return mix(accent, uAcc3, smoothstep(0.78, 0.82, hue));
}

// one cell's glyph pixel: a = (height, facing, palette coordinate, cover), b = (glyph slot, ink, tint, hot) as bytes
// in 0 to 1, lvl the ramp level of the height, off the pixel in the cell, lc the cell in its lattice square, k the
// overall opacity; tScale and hScale thin the accent and the crest (the calm level of a depth layer)
vec4 glyphPixel(vec4 a, vec4 b, float lvl, vec2 off, vec2 lc, float k, float tScale, float hScale) {
  float slot = floor(b.r * 255.0 + 0.5);
  float cov = 0.0, baseA = 0.0, lit = b.b, light = 0.0, gs = 0.0;
  if (slot > 254.5) {
    return vec4(0.0);
  } else if (slot > 199.5) {
    vec2 at = vec2((slot - 200.0) * 3.0 * uCell + (lc.x - 1.0) * uCell + off.x, uCell + (lc.y - 1.0) * uCell + off.y);
    cov = texture2D(uGlyphs, at / uAtlas).a;
    baseA = ease(b.g);
  } else if (slot > 0.5) {
    gs = slot - 1.0;
    cov = glyph(gs, off);
    baseA = ease(b.g);
  } else if (lvl > 0.5) {
    gs = lvl - 1.0;
    cov = glyph(gs, off);
    baseA = 0.24 + 0.08 * lvl;
    if (lvl >= 3.0) { light = pow(a.g, 2.0) * uLit * (1.45 + 0.4 * uSolved + 0.45 * uDark); lit = max(lit, light); }
  }
  if (cov <= 0.0) return vec4(0.0);
  vec3 accent = accentOf(a.b);
  float glow = max(smoothstep(0.6, 1.0, light), b.a * hScale);
  vec3 hot = mix(accent * 0.55, mix(accent, uHot, 0.8), uDark);
  vec4 acc = over(vec4(0.0), uInk, cov * baseA * k);
  acc = over(acc, accent, cov * ease(lit) * tScale * k);
  if (glow > 0.0) {
    float halo = slot > 199.5 ? 0.0 : glyph(gs, off + vec2(1.0, 0.0)) + glyph(gs, off - vec2(1.0, 0.0))
               + glyph(gs, off + vec2(0.0, 1.0)) + glyph(gs, off - vec2(0.0, 1.0));
    acc = over(acc, hot, clamp(halo * glow * 0.1, 0.0, 1.0) * k);
    acc = over(acc, hot, cov * glow * 0.75 * k);
  }
  return acc;
}
`;

const FRAG = `${FRAG_HEAD}
void main() {
  vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uOrigin;
  vec2 cell = floor(q / uCell), off = q - cell * uCell, lc = mod(cell, 4.0);
  vec2 gp = (cell + 0.5) / uGrid;
  vec4 a = texture2D(uData0, gp);
  float k = a.a * uAlpha;
  if (k < 0.004) { gl_FragColor = vec4(0.0); return; }
  vec4 b = texture2D(uData1, gp);
  gl_FragColor = glyphPixel(a, b, level(a.r), off, lc, k, 1.0, 1.0);
}`;

// the layered scene: the screen's own cells (actors, particles) in front, then the depth layers from the nearest
// back. A layer's cell is sampled at the pixel plus the layer's offset, so it drifts by whole pixels. A cell with a
// body (r of plane 0) hides every layer behind it. uPlane = (period, offset px, first atlas row, rows), uSpan = the first
// and last row with anything in the layer, uCalm = how far the calm level thins the accent and the crest.
const MAX_PLANES = 6;
const FRAG_PLANES = `${FRAG_HEAD}
uniform sampler2D uPlanes;
uniform vec2 uPlaneAtlas, uCalm;
uniform vec4 uPlane[${MAX_PLANES}];
uniform vec2 uSpan[${MAX_PLANES}];
uniform float uCount, uSurge;

void main() {
  vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uOrigin;
  vec2 cell = floor(q / uCell), off = q - cell * uCell, lc = mod(cell, 4.0);
  vec2 gp = (cell + 0.5) / uGrid;
  vec4 a = texture2D(uData0, gp);
  float k = a.a * uAlpha;
  if (k < 0.004) { gl_FragColor = vec4(0.0); return; }
  vec4 b = texture2D(uData1, gp);
  vec4 acc = glyphPixel(a, b, level(a.r), off, lc, k, 1.0, 1.0);
  for (int j = 0; j < ${MAX_PLANES}; j++) {
    if (float(j) >= uCount || acc.a > 0.995) break;
    if (cell.y < uSpan[j].x || cell.y > uSpan[j].y) continue;
    vec4 pl = uPlane[j];
    float x = q.x + pl.y, pc = floor(x / uCell);
    vec2 pa = vec2((mod(pc, pl.x) + 0.5) / uPlaneAtlas.x, (pl.z + cell.y + 0.5) / uPlaneAtlas.y);
    vec4 d0 = texture2D(uPlanes, pa);
    vec4 d1 = texture2D(uPlanes, pa + vec2(0.0, pl.w / uPlaneAtlas.y));
    if (d0.r + d1.r < 0.002) continue;
    float taken = d0.b * (1.0 - uSurge), m = 1.0 - taken;
    vec4 px = glyphPixel(vec4(0.0, 0.0, d0.g, 0.0), d1, 0.0, vec2(x - pc * uCell, off.y), mod(vec2(pc, cell.y), 4.0), k * m, 1.0 - uCalm.x * taken, 1.0 - uCalm.y * taken);
    float body = d0.r * m * k;
    if (body > 0.0) {
      vec3 wash = accentOf(d0.g) * body;
      px = vec4(px.rgb + wash * (1.0 - px.a), px.a + body * (1.0 - px.a));
    }
    acc += (1.0 - acc.a) * px;
    if (d0.r > 0.0) break;
  }
  gl_FragColor = acc;
}`;

/**
 * @typedef {object} RenderLayout
 * @property {number} cols grid columns
 * @property {number} rows grid rows
 * @property {number} cell the cell size in device px
 * @property {number[]} origin the device px of the first cell's top-left corner (zero or negative)
 * @property {string} mono the CSS font family for letters and text glyphs
 */

/**
 * @typedef {object} RenderFrame
 * @property {Uint8Array} data0 height, facing, palette coordinate and cover per cell
 * @property {Uint8Array} data1 glyph slot, ink, tint and hot per cell
 * @property {number} alpha overall opacity (0 to 1)
 * @property {number} solved how rich the solved state is (0 to 1)
 * @property {number} lit the strength of the light on the surface
 * @property {boolean} dark the page is in its dark theme
 * @property {number[]} ink the fog colour, rgb 0 to 1
 * @property {number[]} hot the white-hot crest colour of the dark theme, rgb 0 to 1 (the light theme's crest is a deep version of each accent)
 * @property {number[][]} acc the four accents, rgb 0 to 1
 * @property {object[]} [planes] the depth layers, back to front (see `makeDepth` in scenes/depth.js): each has `cols`, `rows`, `offset` (device px), `span`, `version`, `dirty` and the planes `cur0` and `cur1`
 * @property {number[]} [calm] with `planes`: how far the calm level thins the accent and the crest of a layer's cell
 * @property {number} [surge] with `planes`: how far a reaction has lifted the calm level off the layers, 0 to 1
 */

/**
 * The glyph atlas, white on transparent: row one holds the cell glyphs, one cell each in the order of
 * `GLYPHS`; the three rows under it hold the letters A to Z, each 3 x 3 cells.
 * @param {RenderLayout} layout the cell size and the font family
 * @returns {HTMLCanvasElement} 78 cells wide (more when `GLYPHS` is longer) and 4 cells high
 */
export function buildAtlas({ cell: s, mono }) {
  const t = Math.max(1, s * 0.1), m = s / 2;
  const a = document.createElement('canvas');
  a.width = Math.max(GLYPHS.length, 78) * s; a.height = 4 * s;
  const g = a.getContext('2d');
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineWidth = t;
  const at = (i) => i * s;
  g.beginPath(); g.arc(at(0) + m, m, Math.max(0.9, s * 0.11), 0, 7); g.fill(); // ·
  g.beginPath(); g.arc(at(1) + m, m, s * 0.26, 0, 7); g.stroke(); // ∘
  g.fillRect(at(2) + s * 0.06, m - t / 2, s * 0.34, t); g.fillRect(at(2) + s * 0.6, m - t / 2, s * 0.34, t); // ╌
  g.fillRect(at(3) + s * 0.07, m - t / 2, s * 0.86, t); g.fillRect(at(3) + m - t / 2, s * 0.07, t, s * 0.86); // ┼
  g.beginPath(); g.moveTo(at(4) + m, m - s * 0.36); g.lineTo(at(4) + m + s * 0.36, m); g.lineTo(at(4) + m, m + s * 0.36); g.lineTo(at(4) + m - s * 0.36, m); g.fill(); // ◆
  g.fillRect(at(5) + m - t / 2, s * 0.06, t, s * 0.34); g.fillRect(at(5) + m - t / 2, s * 0.6, t, s * 0.34); // ╎
  g.fillRect(at(6), 0, s, s); // ■ fills the whole cell, so neighbours join
  g.font = `${Math.round(s * 1.25)}px ${mono}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 7; i < GLYPHS.length; i++) {
    g.save(); g.beginPath(); g.rect(at(i), 0, s, s); g.clip();
    g.fillText(GLYPHS[i], at(i) + m, m + s * 0.04);
    g.restore();
  }
  g.font = `700 ${Math.round(s * 2.8)}px ${mono}`;
  for (let i = 0; i < 26; i++) g.fillText(String.fromCharCode(65 + i), i * 3 * s + 1.5 * s, 2.5 * s + s * 0.05);
  return a;
}

/**
 * How much of its cell each glyph inks: the mean alpha of its cell in the atlas, 0 to 1, by slot (slot 0 is unused).
 * The engine reads it to hold a heavy glyph (a block, a hash) quieter than a light one at the same contrast.
 * @param {RenderLayout} layout the cell size and the font family
 * @returns {Float32Array} `GLYPHS.length + 1` values
 */
export function glyphWeights(layout) {
  const { cell: s } = layout, atlas = buildAtlas(layout), out = new Float32Array(GLYPHS.length + 1);
  const data = atlas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, GLYPHS.length * s, s).data, row = GLYPHS.length * s * 4;
  for (let i = 0; i < GLYPHS.length; i++) {
    let sum = 0;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) sum += data[y * row + (i * s + x) * 4 + 3];
    out[i + 1] = sum / (255 * s * s);
  }
  return out;
}

/**
 * The WebGL renderer of a glyph field on a canvas, or null when the canvas has no WebGL context or the
 * shader does not build. Without depth layers it draws the cells of the two textures; with `planes` set
 * it draws those layers behind the cells (see `FRAG_PLANES`), from one texture that holds the layers'
 * bytes one under the other.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ layout(l: RenderLayout): void, planes(list: {cols: number, rows: number}[]): void, draw(f: RenderFrame): void } | null}
 */
export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  let plain, layered, glyphTex, dataTex0, dataTex1, planeTex, atlasSize = [1, 1], planeSize = [1, 1], current = null, shape = [];
  const seen = [];

  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const texture = (unit, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };

  const upload = () => {
    const { cols, rows } = current;
    texture(0, glyphTex);
    const atlas = buildAtlas(current);
    atlasSize = [atlas.width, atlas.height];
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    for (const [unit, tex] of [[1, dataTex0], [2, dataTex1]]) {
      texture(unit, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  // the texture of the layers: each layer's two planes, one under the other, `2 * rows` texel rows a layer
  const allocPlanes = () => {
    texture(3, planeTex);
    seen.length = 0;
    planeSize = shape.length ? [Math.max(...shape.map((p) => p.cols)), shape.reduce((n, p) => n + 2 * p.rows, 0)] : [1, 1];
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, planeSize[0], planeSize[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  };

  const program = (frag) => {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const loc = {};
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      loc[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform1i(loc.uGlyphs, 0); gl.uniform1i(loc.uData0, 1); gl.uniform1i(loc.uData1, 2);
    if (loc.uPlanes) gl.uniform1i(loc.uPlanes, 3);
    return { prog, loc };
  };

  const setup = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    plain = program(FRAG);
    if (!plain) return false;
    layered = program(FRAG_PLANES);
    glyphTex = gl.createTexture(); dataTex0 = gl.createTexture(); dataTex1 = gl.createTexture(); planeTex = gl.createTexture();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (current) { upload(); if (shape.length) allocPlanes(); }
    return true;
  };

  if (!setup()) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return null; }
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', setup);

  // send a layer's bytes to its place in the texture: all of them when it was painted again, else the rows that changed
  const sendPlane = (p, k) => {
    const top = shape.slice(0, k).reduce((n, s) => n + 2 * s.rows, 0), whole = seen[k] !== p.version, [from, to] = whole ? [0, p.rows - 1] : p.dirty;
    if (to < from) return;
    texture(3, planeTex);
    for (const [bytes, y] of [[p.cur0, top], [p.cur1, top + p.rows]]) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y + from, p.cols, to - from + 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes.subarray(from * p.cols * 4, (to + 1) * p.cols * 4));
    }
    seen[k] = p.version; p.dirty[0] = p.rows; p.dirty[1] = -1;
  };

  return {
    layout(l) { current = l; if (!gl.isContextLost()) { upload(); if (shape.length) allocPlanes(); } },
    planes(list) { shape = list; if (current && !gl.isContextLost()) allocPlanes(); },
    draw(f) {
      if (!current || gl.isContextLost()) return;
      const front = f.planes ? f.planes.length : 0, { prog, loc } = front ? layered : plain;
      gl.useProgram(prog);
      const u = (n, ...v) => gl[`uniform${v.length}f`](loc[n], ...v);
      u('uRes', canvas.width, canvas.height); u('uOrigin', current.origin[0], current.origin[1]);
      u('uGrid', current.cols, current.rows); u('uAtlas', atlasSize[0], atlasSize[1]);
      u('uCell', current.cell); u('uAlpha', f.alpha); u('uSolved', f.solved); u('uDark', f.dark ? 1 : 0); u('uLit', f.lit);
      u('uInk', ...f.ink); u('uHot', ...f.hot);
      f.acc.forEach((v, i) => u(`uAcc${i}`, ...v));
      for (const [unit, tex, bytes] of [[1, dataTex0, f.data0], [2, dataTex1, f.data1]]) {
        texture(unit, tex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, current.cols, current.rows, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      }
      if (front) {
        const rect = new Float32Array(4 * MAX_PLANES), span = new Float32Array(2 * MAX_PLANES);
        f.planes.forEach((p, k) => {
          sendPlane(p, k);
          const j = front - 1 - k, top = shape.slice(0, k).reduce((n, s) => n + 2 * s.rows, 0);
          rect.set([p.cols, p.offset, top, p.rows], 4 * j); span.set(p.span, 2 * j);
        });
        gl.uniform4fv(loc['uPlane[0]'], rect); gl.uniform2fv(loc['uSpan[0]'], span);
        u('uPlaneAtlas', planeSize[0], planeSize[1]); u('uCalm', ...f.calm); u('uCount', front); u('uSurge', f.surge);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
