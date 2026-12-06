/**
 * Shared base for the v3 plates: GitHub's own Primer tokens (standard light
 * and dark, @primer/primitives 11.10.0), Mona Sans embedded from
 * data/fonts-mona.json, text measurement from its advance widths, and Octicons
 * (@primer/octicons 19.43.0, MIT) from data/octicons.json.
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

/** Primer functional tokens, copied verbatim from the published CSS. */
export const LIGHT = {
  name: 'light',
  bg: '#ffffff', bgMuted: '#f6f8fa', fg: '#1f2328', fgMuted: '#59636e',
  border: '#d1d9e0', borderMuted: '#d1d9e0b3',
  accent: '#0969da', done: '#8250df', success: '#1a7f37', attention: '#9a6700', severe: '#bc4c00', sponsors: '#bf3989',
  doneEmphasis: '#8250df', successEmphasis: '#1f883d',
  contrib: ['#eff2f5', '#aceebb', '#4ac26b', '#2da44e', '#116329'],
};
export const DARK = {
  name: 'dark',
  bg: '#0d1117', bgMuted: '#151b23', fg: '#f0f6fc', fgMuted: '#9198a1',
  border: '#3d444d', borderMuted: '#3d444db3',
  accent: '#4493f8', done: '#ab7df8', success: '#3fb950', attention: '#d29922', severe: '#db6d28', sponsors: '#db61a2',
  doneEmphasis: '#8957e5', successEmphasis: '#238636',
  contrib: ['#151b23', '#033a16', '#196c2e', '#2ea043', '#56d364'],
};
export const THEMES = [LIGHT, DARK];

/** GitHub's language colours for the ones these plates show. */
export const LANG = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', Go: '#00ADD8',
  Rust: '#dea584', Java: '#b07219', Kotlin: '#A97BFF', PHP: '#4F5D95', Shell: '#89e051', HTML: '#e34c26', CSS: '#663399',
};

/** Type scale, in px, matching github.com: 12 meta, 14 body, 16 title, 20 and 24 display. */
export const SIZE = { meta: 12, body: 14, title: 16, h3: 20, h2: 24, h1: 32 };
export const FONT = "'Mona Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif";
export const RADIUS = 6; // Primer borderRadius-medium, the radius of every card on github.com

/** One <style> block with the weights a plate uses. Embed once per SVG. */
export function fontCss(weights = [400, 500, 600]) {
  return weights.map((w) =>
    `@font-face{font-family:'Mona Sans';font-weight:${w};font-style:normal;src:url(data:font/woff2;base64,${MONA.faces[w]}) format('woff2')}`).join('');
}

/** Width in px of `text` at `size` px and `weight`, from Mona Sans advances. */
export function measure(text, size, weight = 400) {
  const m = MONA.metrics[String(weight)];
  let w = 0;
  for (const ch of String(text)) w += m[ch] ?? m['n'];
  return w * size;
}

/** Cut `text` with an ellipsis so it fits `max` px. */
export function fit(text, size, weight, max) {
  if (measure(text, size, weight) <= max) return text;
  let s = String(text);
  while (s.length > 1 && measure(s + '…', size, weight) > max) s = s.slice(0, -1);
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

/** The SVG shell every plate uses: title and desc for screen readers, fonts, a transparent ground. */
export function svg({ w, h, title, desc, body, weights }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t d" font-family="${FONT}">
<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>
<style>${fontCss(weights)}text{font-feature-settings:'tnum'}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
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
