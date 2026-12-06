/**
 * Writes the writing cards (post-<slug>) and the toolkit row for both themes.
 *   node scripts/v3/extras.mjs
 * Posts come from data/v3-posts.json (scripts/v3/posts_data.py).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, SIZE, RADIUS, measure, esc, r, svg, write } from './primer.mjs';

const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const POSTS = read('v3-posts.json');
const ICONS = read('simple-icons.json').icons;

const CARD = { w: 280, h: 236, cover: 150, pad: 16 };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

/** Greedy word wrap by measured width; throws when it needs more than `maxLines`. */
function wrap(text, size, weight, max, maxLines) {
  const lines = []; let cur = '';
  for (const word of text.split(' ')) {
    const t = cur ? `${cur} ${word}` : word;
    if (measure(t, size, weight) <= max || !cur) cur = t; else { lines.push(cur); cur = word; }
  }
  lines.push(cur);
  if (lines.length > maxLines || lines.some((l) => measure(l, size, weight) > max)) throw new Error(`does not fit: ${text}`);
  return lines;
}

function postPlate(p, t) {
  const { w, h, pad } = CARD;
  const title = p.shortTitle ?? p.title;
  const lines = wrap(title, SIZE.body, 600, w - 2 * pad, 2);
  const id = `c-${t.name}`;
  const ty = CARD.cover + 28;
  const text = lines.map((l, i) => `<text x="${pad}" y="${ty + i * 20}" font-size="${SIZE.body}" font-weight="600" fill="${t.fg}">${esc(l)}</text>`).join('');
  const body = `<defs><clipPath id="${id}"><path d="M1 ${CARD.cover} V${RADIUS + 1} a${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} -${RADIUS} H${w - 1 - RADIUS} a${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} ${RADIUS} V${CARD.cover} Z"/></clipPath></defs>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${RADIUS}" fill="${t.bg}" stroke="${t.border}"/>
<image x="1" y="1" width="${w - 2}" height="${CARD.cover - 1}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})" href="data:image/jpeg;base64,${p.cover}"/>
<path d="M1 ${CARD.cover + 0.5} H${w - 1}" stroke="${t.border}"/>
${text}
<text x="${pad}" y="${h - pad - 2}" font-size="${SIZE.meta}" font-weight="400" fill="${t.fgMuted}">${longDate(p.date)}</text>`;
  return svg({ w, h, title: p.title, desc: `Writing card for the post "${p.title}", published ${longDate(p.date)}, with its cover image.`, body, weights: [400, 600] });
}

const TOOLKIT = ['typescript', 'go', 'python', 'rust', 'react', 'nextdotjs', 'nodedotjs', 'postgresql', 'redis', 'docker', 'kubernetes', 'cloudflare', 'googlecloud', 'opentelemetry', 'anthropic', 'googlegemini'];
function toolkitPlate(t) {
  const W = 860, H = 56, S = 24, n = TOOLKIT.length;
  const gap = (W - n * S) / (n + 1); // equal space at both ends and between
  const marks = TOOLKIT.map((k, i) => {
    const ic = ICONS[k] ?? (() => { throw new Error(`no icon ${k}`); })();
    return `<g transform="translate(${r(gap + i * (S + gap))} ${(H - S) / 2}) scale(1)" fill="${t.fgMuted}"><path d="${ic.path}"/></g>`;
  }).join('\n');
  const names = TOOLKIT.map((k) => ICONS[k].title);
  return svg({ w: W, h: H, title: 'Toolkit', desc: `Marks of the tools and models he works with: ${names.join(', ')}.`, body: marks, weights: [] });
}

const out = [];
for (const t of THEMES) {
  for (const p of POSTS) out.push(write(`assets/v3/post-${p.slug}-${t.name}.svg`, postPlate(p, t)));
  out.push(write(`assets/v3/toolkit-${t.name}.svg`, toolkitPlate(t)));
}
for (const f of out) console.log(f);
