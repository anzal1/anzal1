/**
 * Writes the writing cards (post-<slug>) and for both themes.
 *   node scripts/v3/extras.mjs
 * Posts come from data/v3-posts.json (scripts/v3/posts.mjs).
 */
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, RADIUS, measure, fit, fa, icon, esc, svg, write } from './primer.mjs';

const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const POSTS = read('v3-posts.json');

const CARD = { w: 280, h: 244, cover: 150, pad: 16 };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

/** Wrap to `maxLines`; overflow ends the last line at a word boundary plus an ellipsis. */
function wrap(text, size, weight, max, maxLines) {
  const words = text.split(/\s+/), out = [];
  let i = 0;
  while (out.length < maxLines && i < words.length) {
    const last = out.length === maxLines - 1;
    let cur = '';
    while (i < words.length) {
      const next = cur ? `${cur} ${words[i]}` : words[i];
      if (measure(last && i < words.length - 1 ? next + '\u2026' : next, size, weight) <= max) { cur = next; i++; } else break;
    }
    if (!cur) { cur = fit(words[i], size, weight, max); i++; }
    if (last && i < words.length) cur = cur.replace(/[,;:.\s]+$/, '') + '\u2026';
    out.push(cur);
  }
  return out;
}

function postPlate(p, t) {
  const { w, h, pad } = CARD;
  const title = p.title;
  const lines = wrap(title, 14, 600, w - 2 * pad, 2);
  const id = `c-${t.name}`;
  const ty = CARD.cover + 30;
  const text = lines.map((l, i) => `<text x="${pad}" y="${ty + i * 19}" font-size="14" ${fa(600)} fill="${t.fg}">${esc(l)}</text>`).join('');
  const body = `<defs><clipPath id="${id}"><path d="M1 ${CARD.cover} V${RADIUS + 1} a${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} -${RADIUS} H${w - 1 - RADIUS} a${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} ${RADIUS} V${CARD.cover} Z"/></clipPath></defs>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>
<image x="1" y="1" width="${w - 2}" height="${CARD.cover - 1}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})" href="data:${p.coverType ?? 'image/jpeg'};base64,${p.cover}"/>
<path d="M1 ${CARD.cover + 0.5} H${w - 1}" stroke="${t.line}"/>
${text}
<text x="${pad}" y="${h - pad}" font-size="12" ${fa(500)} fill="${t.fg3}">${longDate(p.date)}</text>
<text x="${w - pad - 16}" y="${h - pad}" text-anchor="end" font-size="12" ${fa(600)} fill="${t.accent}">Read</text>
${icon('arrow-right', w - pad - 12, h - pad - 10.5, 12, t.accent)}`;
  return svg({ w, h, title: p.title, desc: `Writing card for the post "${p.title}", published ${longDate(p.date)}, with its cover image.`, body });
}

const out = [];
for (const t of THEMES) {
  for (const p of POSTS) out.push(write(`assets/v3/post-${p.slug}-${t.name}.svg`, postPlate(p, t)));
}
// Drop plates of posts that left the newest list.
const keep = new Set(POSTS.flatMap((p) => THEMES.map((t) => `post-${p.slug}-${t.name}.svg`)));
for (const f of readdirSync(join(ROOT, 'assets/v3'))) {
  if (/^post-.*-(light|dark)\.svg$/.test(f) && !keep.has(f)) { unlinkSync(join(ROOT, 'assets/v3', f)); console.log(`removed ${f}`); }
}
for (const f of out) console.log(f);
