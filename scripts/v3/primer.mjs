/**
 * Shared base for the v3 plates: GitHub's own Primer colours, Mona Sans
 * (GitHub's face) embedded from data/fonts-mona.json, text measurement from its
 * advance widths, and Octicons (@primer/octicons 19.43.0, MIT) from data/octicons.json.
 *
 * Every plate is drawn twice, once per theme, from the same function:
 *   for (const t of THEMES) write(`assets/v3/x-${t.name}.svg`, draw(t))
 *
 * Pure Node, no network, no npm dependencies. The embedded faces are cut down to
 * the characters each plate draws by scripts/v3/subset_font.py (fontTools); if
 * Python or fontTools is missing, the full faces are embedded instead.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const MONA = read('fonts-mona.json');
const ICONS = read('octicons.json');

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
/** Five steps: ground, midway to copper, copper, midway to the highlight, highlight. */
const ramp = (ground, copper, top) => [ground, mix(ground, copper, 0.5), copper, mix(copper, top, 0.5), top];

/** Palette tokens (Vesper). New names (base, raise, raise2, line, line2, fg2, fg3, accentDeep, accentSoft, data) mirror the
 *  site's @theme; the old Primer names stay as aliases so every plate keeps working. */
function theme(name, c) {
  return {
    name, ...c,
    // aliases used by the plates: cards are `bg` (raise) with a `border` (line) stroke
    bg: c.raise, bgMuted: c.raise2, fgMuted: c.fg2, border: c.line, borderMuted: c.line + 'b3',
    done: c.merged, doneEmphasis: c.merged, success: c.data, successEmphasis: c.data,
    attention: c.accent, severe: c.accentDeep, sponsors: c.accent,
  };
}
export const DARK = theme('dark', {
  // Vesper (MIT, raunofreiberg/vesper): near-black cards, one peach accent, mint for data
  base: '#0d1117', raise: '#121212', raise2: '#1a1a1a', line: '#262626', line2: '#383838',
  fg: '#ffffff', fg2: '#a0a0a0', fg3: '#707070',
  accent: '#ffc799', accentDeep: '#e0a370', accentSoft: '#2a2118', data: '#99ffe4', merged: '#ffc799',
  contrib: ['#1c1c1c', '#3d3024', '#7a5a3e', '#c9956b', '#ffc799'],
});
export const LIGHT = theme('light', {
  // Vesper, light counterpart derived for GitHub's white ground
  base: '#ffffff', raise: '#fbfaf8', raise2: '#f3f1ed', line: '#e6e2db', line2: '#cfc8bd',
  fg: '#171717', fg2: '#4f4f4f', fg3: '#7a7a7a',
  accent: '#b3612a', accentDeep: '#8c4a1f', accentSoft: '#f7e6d8', data: '#2f8f7a', merged: '#b3612a',
  contrib: ['#f3f1ed', '#f2d3b6', '#e3a877', '#c97f45', '#9a5524'],
});

export const THEMES = [LIGHT, DARK];

/** GitHub's language colours for the ones these plates show. */
export const LANG = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', Go: '#00ADD8',
  Rust: '#dea584', Java: '#b07219', Kotlin: '#A97BFF', PHP: '#4F5D95', Shell: '#89e051', HTML: '#e34c26', CSS: '#663399',
};

/** Type scale, in px, for plates shown at about 860 px wide. Weights: 400 body, 500 labels, 600 titles. */
export const SIZE = { meta: 13, label: 13, text: 15, body: 15, emph: 16, title: 18, h3: 20, display: 28, big: 32, h2: 24, h1: 32 };
export const FONT = "'Mona Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
export const RADIUS = 6; // GitHub's card radius

/** Face keys are weights: 400, 500, 600. Older role names still resolve so nothing breaks:
 *  display* -> 600/500, text* -> 400/500, mono* -> 500/400. Never italic, never serif, never mono. */
const COMPAT = { display500: 500, display600: 600, display500i: 500, text400: 400, text500: 500, text400i: 400, mono400: 500, mono500: 500 };
const key = (f) => { const k = COMPAT[f] ?? Number(f); return MONA.faces[k] ? String(k) : '400'; };

/** Presentation attributes for a face, e.g. fa(600) -> font-family="Mona Sans" font-weight="600". */
export function fa(face) {
  return `font-family="${MONA.family}" font-weight="${key(face)}"`;
}

/** Every character the body draws, from its <text> elements (tags stripped, entities decoded). */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function drawnText(body) {
  let s = '';
  for (const m of body.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) s += m[1].replace(/<[^>]+>/g, '');
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (e, k) => k[0] === '#' ? String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1))) : ENT[k] ?? e);
}

/** The faces cut to `text`, cached per (faces, characters). Falls back to the full faces. */
const SUBSETS = new Map();
let subsetBroken = false;
function subsetFaces(keys, text) {
  const chars = [...new Set(text)].sort().join('');
  const id = keys.join(',') + '|' + chars;
  if (SUBSETS.has(id)) return SUBSETS.get(id);
  let faces = Object.fromEntries(keys.map((k) => [k, MONA.faces[k]]));
  if (!subsetBroken && chars.trim()) {
    try {
      const out = execFileSync('python3', [join(ROOT, 'scripts', 'v3', 'subset_font.py')], { input: JSON.stringify({ faces, text: chars }), maxBuffer: 1 << 26 });
      faces = JSON.parse(out.toString());
    } catch (e) {
      subsetBroken = true;
      console.warn(`fonts: subsetting unavailable (${String(e.message).split('\n')[0]}), embedding full faces`);
    }
  }
  SUBSETS.set(id, faces);
  return faces;
}

/** One <style> block for the given faces. Embed once per SVG; svg() picks the faces from the body
 *  and, when `text` is given, keeps only the glyphs that text needs. */
export function fontCss(faces = [400], text = null) {
  const keys = [...new Set(faces.map(key))];
  const src = text === null ? Object.fromEntries(keys.map((k) => [k, MONA.faces[k]])) : subsetFaces(keys, text);
  return keys.map((k) =>
    `@font-face{font-family:'${MONA.family}';font-weight:${k};font-style:normal;src:url(data:font/woff2;base64,${src[k]}) format('woff2')}`).join('');
}

/* ---- responsive tiers ----
 * GitHub scales every plate to its column, so an 860-wide plate is drawn 293 px wide on a phone and
 * its 14-unit text lands at under 5 px. Each plate therefore carries one layout per range of rendered
 * width and switches between them with media queries inside the SVG: in an <img>, those see the width
 * the image is drawn at (Chrome, Safari and Firefox alike), whatever GitHub does around it.
 *
 * The widest tier is the desktop layout, drawn in plain units. Every narrower tier sets its type in units
 * that land on the shared PX scale at that tier's narrowest width (`at`), so text never drops below it.
 * Spacing in narrow tiers follows a 4 px grid, converted the same way: tier.u(px).
 */
export const PX = { meta: 12, body: 13, title: 15, display: 22, gap: 4 };
/** Rendered-width tiers for the 860-wide plates (README column: 278 to 846 px). */
export const WIDE = [{ name: 'L', min: 700 }, { name: 'M2', min: 590, as: 'M' }, { name: 'M', min: 480 }, { name: 'S', min: 360 }, { name: 'XS', min: 0, at: 276 }];
/** Rendered-width tiers for the 280-wide tiles that sit three to a row (89 to 271 px). */
export const TILE = [{ name: 'L', min: 240 }, { name: 'M2', min: 188, as: 'M' }, { name: 'M', min: 160 }, { name: 'S', min: 115 }, { name: 'XS', min: 0, at: 88 }];

/** The tiers for a plate `W` units wide: each gets `k` (units per rendered px), `u(px)` (px to units) and
 *  `layout`, the layout it draws. M2 draws the M layout again, anchored at the 1024 px screen's column
 *  (590 px, tiles 188 px), so text there is no larger than on desktop. `name` is the CSS class and id part. */
export function tiersFor(W, list) {
  return list.map((t, i) => {
    const k = i === 0 ? 1 : W / (t.at ?? t.min);
    return { ...t, layout: t.as ?? t.name, max: i ? list[i - 1].min : Infinity, k, u: (px) => Math.round(px * k * 100) / 100 };
  });
}

/** CSS that shows exactly one tier group (class t-<name>) for the rendered width. Widest shows by default. */
export function tierCss(list) {
  const all = list.map((t) => `.t-${t.name}`);
  let css = `${all.slice(1).join(',')}{display:none}`;
  list.forEach((t, i) => {
    if (!i) return;
    css += `@media (max-width:${list[i - 1].min - 0.02}px){${all.filter((_, j) => j !== i).join(',')}{display:none}.t-${t.name}{display:inline}}`;
  });
  return `<style>${css}</style>`;
}

/** Width in px of `text` at `size` px in `face`, from the face's advances. Pass `{ tnum: true }` for text
 *  drawn with tabular figures (the svg() default): every digit then takes the width of a 0, so a 1 no longer
 *  measures narrower than it draws. */
export function measure(text, size, face = 400, { tnum = false } = {}) {
  const m = MONA.metrics[key(face)];
  let w = 0;
  for (const ch of String(text)) w += (tnum && ch >= '0' && ch <= '9' ? m['0'] : m[ch]) ?? m['n'];
  return w * size;
}

/** Cut `text` with an ellipsis so it fits `max` px. */
export function fit(text, size, face, max) {
  if (measure(text, size, face) <= max) return text;
  let s = String(text);
  while (s.length > 1 && measure(s + '…', size, face) > max) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

/** An Octicon as a <path> group at (x, y), drawn at `px` (16 or 24 source). */
export function icon(name, x, y, px = 16, fill = 'currentColor') {
  const src = ICONS[name] ?? (() => { throw new Error(`no octicon ${name}`); })();
  const h = src[px] ? px : 16;
  const s = px / h;
  return `<g transform="translate(${r(x)} ${r(y)})${s === 1 ? '' : ` scale(${s})`}" fill="${fill}">${src[h].path}</g>`;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const r = (n) => Math.round(n * 100) / 100;

/** The SVG shell every plate uses: title and desc for screen readers, fonts, a transparent ground.
 *  The embedded faces are the ones the body uses (found from its font-family attributes). */
export function svg({ w, h, title, desc, body }) {
  const used = new Set();
  for (const m of body.matchAll(/font-weight="(\d+)"/g)) used.add(Number(m[1]));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t d" font-family="${FONT}">
<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>
<style>${fontCss([...used], drawnText(body))}text{font-feature-settings:'tnum'}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
${body}
</svg>
`;
}

export function write(rel, content) {
  const p = process.env.V3_OUT && rel.startsWith('assets/v3/') ? join(process.env.V3_OUT, rel.slice(10)) : join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
  return p;
}
