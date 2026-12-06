/**
 * Shared base for the v3 plates: GitHub's own Primer colours, Mona Sans
 * (GitHub's face) embedded from data/fonts-mona.json, text measurement from its
 * advance widths, and Octicons (@primer/octicons 19.43.0, MIT) from data/octicons.json.
 *
 * Every plate is drawn twice, once per theme, from the same function:
 *   for (const t of THEMES) write(`assets/v3/x-${t.name}.svg`, draw(t))
 *
 * Pure Node, no network, no dependencies, like scripts/plates.mjs.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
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

/** Portfolio tokens. New names (base, raise, raise2, line, line2, fg2, fg3, accentDeep, accentSoft, data) mirror the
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
  // Rose Pine (MIT, rosepinetheme.com), cards on GitHub's own dark ground
  base: '#0d1117', raise: '#191724', raise2: '#1f1d2e', line: '#26233a', line2: '#403d52',
  fg: '#e0def4', fg2: '#908caa', fg3: '#6e6a86',
  accent: '#c4a7e7', accentDeep: '#9a7fc4', accentSoft: '#2a273f', data: '#9ccfd8', merged: '#ebbcba',
  gold: '#f6c177', love: '#eb6f92', pine: '#31748f', foam: '#9ccfd8', iris: '#c4a7e7', rose: '#ebbcba',
  contrib: ['#1f1d2e', '#21404f', '#31748f', '#5fa3b6', '#9ccfd8'],
});
export const LIGHT = theme('light', {
  // Rose Pine Dawn
  base: '#ffffff', raise: '#fffaf3', raise2: '#faf4ed', line: '#f2e9e1', line2: '#dfdad9',
  fg: '#575279', fg2: '#797593', fg3: '#86819a',
  accent: '#907aa9', accentDeep: '#76608f', accentSoft: '#f2e9e1', data: '#56949f', merged: '#d7827e',
  gold: '#ea9d34', love: '#b4637a', pine: '#286983', foam: '#56949f', iris: '#907aa9', rose: '#d7827e',
  contrib: ['#f2e9e1', '#c3dde1', '#7fb2bb', '#56949f', '#286983'],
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

/** One <style> block for the given faces. Embed once per SVG; svg() picks the faces from the body. */
export function fontCss(faces = [400]) {
  return [...new Set(faces.map(key))].map((k) =>
    `@font-face{font-family:'${MONA.family}';font-weight:${k};font-style:normal;src:url(data:font/woff2;base64,${MONA.faces[k]}) format('woff2')}`).join('');
}

/** Width in px of `text` at `size` px in `face`, from the face's advances. */
export function measure(text, size, face = 400) {
  const m = MONA.metrics[key(face)];
  let w = 0;
  for (const ch of String(text)) w += m[ch] ?? m['n'];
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
<style>${fontCss([...used])}text{font-feature-settings:'tnum'}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
${body}
</svg>
`;
}

export function write(rel, content) {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
  return p;
}
