/**
 * Writes the writing cards (post-<slug>) and for both themes.
 *   node scripts/v3/extras.mjs
 * Posts come from data/v3-posts.json (scripts/v3/posts.mjs).
 */
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, RADIUS, PX, TILE, tiersFor, tierCss, measure, fit, fa, icon, esc, svg, write } from './primer.mjs';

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
      if (measure(last && i < words.length - 1 ? next + '\u2026' : next, size, weight, { tnum: true }) <= max) { cur = next; i++; } else break;
    }
    if (!cur) { cur = fit(words[i], size, weight, max); i++; }
    if (last && i < words.length) cur = cur.replace(/[,;:.\s]+$/, '') + '\u2026';
    out.push(cur);
  }
  return out;
}

/** Pixel size of an embedded cover (JPEG or WebP), read from its header. */
function imgSize(b64) {
  const b = Buffer.from(b64, 'base64');
  if (b.toString('ascii', 0, 4) === 'RIFF') {
    const k = b.toString('ascii', 12, 16);
    if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i < b.length;) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error('cover size unknown');
}
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${SHORT[m - 1]} ${d}, ${y}`; };

/** Per-tier layout in rendered px: cover band height, side/top gap, title size, line height, lines. */
const TIERS = {
  M: { cover: 64, pad: 8, ts: PX.title, lh: 18, lines: 2, rad: 5 },
  S: { cover: 36, pad: 6, ts: PX.body, lh: 16, lines: 2, rad: 4 },
  XS: { cover: 34, pad: 7, ts: PX.meta, lh: 15, lines: 2, rad: 4 },
};

function postPlate(p, t) {
  const { w, h, pad } = CARD;
  const lines = wrap(p.title, 14, 600, w - 2 * pad, 2);
  const [iw, ih] = imgSize(p.cover);
  const id = `c-${t.name}`, cv = `cv-${t.name}`;
  /** The one embedded cover, drawn into the box (x, y, bw, bh) like preserveAspectRatio slice. */
  const cover = (x, y, bw, bh, clip) => {
    const k = Math.max(bw / iw, bh / ih);
    return `<g clip-path="url(#${clip})"><use href="#${cv}" transform="translate(${r2(x + (bw - iw * k) / 2)} ${r2(y + (bh - ih * k) / 2)}) scale(${k})"/></g>`;
  };
  const topClip = (cid, W, ch, rad) => `<clipPath id="${cid}"><path d="M1 ${ch} V${rad + 1} a${rad} ${rad} 0 0 1 ${rad} -${rad} H${W - 1 - rad} a${rad} ${rad} 0 0 1 ${rad} ${rad} V${ch} Z"/></clipPath>`;
  const ty = CARD.cover + 30;
  const text = lines.map((l, i) => `<text x="${pad}" y="${ty + i * 19}" font-size="14" ${fa(600)} fill="${t.fg}">${esc(l)}</text>`).join('');
  let defs = `<image id="${cv}" width="${iw}" height="${ih}" href="data:${p.coverType ?? 'image/jpeg'};base64,${p.cover}"/>` + topClip(id, w, CARD.cover, RADIUS);
  const L = `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>
${cover(1, 1, w - 2, CARD.cover - 1, id)}
<path d="M1 ${CARD.cover + 0.5} H${w - 1}" stroke="${t.line}"/>
${text}
<text x="${pad}" y="${h - pad}" font-size="12" ${fa(500)} fill="${t.fg3}">${longDate(p.date)}</text>
<text x="${w - pad - 16}" y="${h - pad}" text-anchor="end" font-size="12" ${fa(600)} fill="${t.accent}">Read</text>
${icon('arrow-right', w - pad - 12, h - pad - 10.5, 12, t.accent)}`;
  let tiers = '';
  for (const tier of tiersFor(w, TILE).slice(1)) {
    const N = tier.layout, C = TIERS[N], Wp = w / tier.k, Hp = h / tier.k, cid = `${id}-${tier.name}`;
    defs += topClip(cid, Wp, C.cover, C.rad);
    let b = `<rect x="0.5" y="0.5" width="${r2(Wp - 1)}" height="${r2(Hp - 1)}" rx="${C.rad}" fill="${t.raise}" stroke="${t.line}"/>` +
      cover(1, 1, Wp - 2, C.cover - 1, cid) + `<path d="M1 ${C.cover + 0.5} H${r2(Wp - 1)}" stroke="${t.line}"/>`;
    const ls = wrap(p.title, C.ts, 600, Wp - 2 * C.pad, C.lines);
    // cap height ~0.7 em: gap above the first line equals the side pad
    const b1 = C.cover + C.pad + (N === 'M' ? 4 : 2) + C.ts * 0.72;
    ls.forEach((l, i) => { b += `<text x="${C.pad}" y="${r2(b1 + i * C.lh)}" font-size="${C.ts}" ${fa(600)} fill="${t.fg}">${esc(l)}</text>`; });
    if (N === 'M') {
      b += `<text x="${C.pad}" y="${r2(Hp - C.pad)}" font-size="${PX.meta}" ${fa(500)} fill="${t.fg3}">${longDate(p.date).length > 15 ? shortDate(p.date) : longDate(p.date)}</text>`;
      b += `<text x="${r2(Wp - C.pad - 15)}" y="${r2(Hp - C.pad)}" text-anchor="end" font-size="${PX.meta}" ${fa(600)} fill="${t.accent}">Read</text>`;
      b += icon('arrow-right', Wp - C.pad - 12, Hp - C.pad - 10.5, 12, t.accent);
    } else if (N === 'S') {
      b += `<text x="${C.pad}" y="${r2(Hp - C.pad)}" font-size="${PX.meta}" ${fa(500)} fill="${t.fg3}">${shortDate(p.date)}</text>`;
      b += icon('arrow-right', Wp - C.pad - 12, Hp - C.pad - 10.5, 12, t.accent);
    } else {
      b += `<circle cx="${r2(Wp - 14)}" cy="${C.cover - 11}" r="8" fill="${t.raise}" stroke="${t.line}"/>` + icon('arrow-right', Wp - 14 - 5, C.cover - 11 - 5, 10, t.accent);
    }
    tiers += `<g class="t-${tier.name}"><g transform="scale(${tier.k})">${b}</g></g>`;
  }
  const body = `${tierCss(TILE)}<defs>${defs}</defs><g class="t-L">${L}</g>${tiers}`;
  return svg({ w, h, title: p.title, desc: `Writing card for the post "${p.title}", published ${longDate(p.date)}, with its cover image.`, body });
}
const r2 = (n) => Math.round(n * 100) / 100;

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
