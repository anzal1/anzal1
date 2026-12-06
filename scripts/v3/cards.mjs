/**
 * Draws the GitHub-native cards from data/v3.json (run fetch.mjs first):
 *
 *   assets/v3/repo-<name>-<theme>.svg   a pinned-repository card, 424 x 112
 *   assets/v3/upstream-<theme>.svg      merged pull requests by project, 860 wide
 *
 * Offline: numbers and avatars are read from the data file, text from
 * data/v3-copy.json, tokens and fonts from primer.mjs.
 */
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, LANG, SIZE, RADIUS, measure, fit, fa, icon, esc, r, svg, write } from './primer.mjs';

const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const COPY = read('v3-copy.json');
const DATA = read('v3.json');

/** Greedy wrap by measured width, at most `lines` lines; the last line is cut with an ellipsis. */
function wrap(text, size, weight, max, lines) {
  const words = text.split(/\s+/);
  const out = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (measure(next, size, weight) <= max) { cur = next; continue; }
    out.push(cur);
    cur = words[i];
    if (out.length === lines - 1) { cur = words.slice(i).join(' '); break; }
  }
  out.push(fit(cur, size, weight, max));
  return out;
}

/* ---- pinned repo card, 280 x 128 ---- */

const clean = (s) => String(s).replace(/\s+[\u2014\u2013]\s+/g, ', ').replace(/[\u2014\u2013]/g, ', ');

/** Wrap to `lines` lines; when text overflows, the last line ends at a word boundary plus an ellipsis. */
function wrapWords(text, size, weight, max, lines) {
  const words = text.split(/\s+/);
  const out = [];
  let i = 0;
  while (out.length < lines && i < words.length) {
    const last = out.length === lines - 1;
    let cur = '';
    while (i < words.length) {
      const next = cur ? `${cur} ${words[i]}` : words[i];
      const more = last && i < words.length - 1;
      if (measure(more ? next + '\u2026' : next, size, weight) <= max) { cur = next; i++; } else break;
    }
    if (!cur) { cur = fit(words[i], size, weight, max); i++; }
    if (last && i < words.length) cur = cur.replace(/[,;:.\s]+$/, '') + '\u2026';
    out.push(cur);
  }
  return out;
}

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
const hash = (str) => { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
/** One tint per repo: its language colour pulled toward the theme accent. */
const tintOf = (t, R) => mix(LANG[R.language] ?? t.fg2, t.accent, 0.45);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monYear = (iso) => `${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** 32 px emblem: rounded tile, 2 to 3 shapes on a 2 x 2 grid chosen from the repo name. */
function emblem(t, R, x, y) {
  const tint = tintOf(t, R), h = hash(`${R.owner}/${R.name}`);
  const S = 32, cell = 9, gap = 2, o = (S - cell * 2 - gap) / 2;
  const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const kinds = ['circle', 'square', 'quarter', 'diamond'];
  const count = 2 + (h % 2), order = [...cells].sort((p, q) => hash(`${h}${p}`) - hash(`${h}${q}`)).slice(0, count);
  let g = `<rect x="${x + .5}" y="${y + .5}" width="${S - 1}" height="${S - 1}" rx="8" fill="${mix(t.raise, tint, 0.16)}" stroke="${mix(t.line, tint, 0.4)}"/>`;
  order.forEach(([cx, cy], i) => {
    const px = x + o + cx * (cell + gap), py = y + o + cy * (cell + gap);
    const kind = kinds[(h >>> (3 + i * 2)) % 4], fill = i === 0 ? tint : mix(tint, t.raise, 0.4);
    const c = cell / 2;
    if (kind === 'circle') g += `<circle cx="${px + c}" cy="${py + c}" r="${c}" fill="${fill}"/>`;
    else if (kind === 'square') g += `<rect x="${px}" y="${py}" width="${cell}" height="${cell}" rx="2" fill="${fill}"/>`;
    else if (kind === 'diamond') g += `<path d="M${px + c} ${py}L${px + cell} ${py + c}L${px + c} ${py + cell}L${px} ${py + c}Z" fill="${fill}"/>`;
    else { const rot = (h >>> (11 + i)) % 4; const d = [`M${px} ${py}H${px + cell}A${cell} ${cell} 0 0 1 ${px} ${py + cell}Z`, `M${px + cell} ${py}V${py + cell}A${cell} ${cell} 0 0 1 ${px} ${py}Z`, `M${px + cell} ${py + cell}H${px}A${cell} ${cell} 0 0 1 ${px + cell} ${py}Z`, `M${px} ${py + cell}V${py}A${cell} ${cell} 0 0 1 ${px + cell} ${py + cell}Z`][rot]; g += `<path d="${d}" fill="${fill}"/>`; }
  });
  return g;
}

function repoCard(t, R) {
  const copy = COPY.repos[`${R.owner}/${R.name}`];
  const blurb = clean(copy || R.description || R.name);
  const W = 280, H = 140, PAD = 16, tint = tintOf(t, R);
  const foreign = R.owner !== 'anzal1';
  const title = foreign ? `${R.owner}/${R.name}` : R.name;
  const lines = wrapWords(blurb, 13, 400, W - PAD * 2, 2);
  const id = `k-${R.slug}-${t.name}`, tx = PAD + 32 + 12, tw = W - PAD - tx;
  let body = `<defs><clipPath id="${id}"><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}"/></clipPath></defs>`;
  body += `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>`;
  body += `<rect x="0" y="0" width="${W}" height="2" fill="${tint}" clip-path="url(#${id})"/>`;
  body += emblem(t, R, PAD, PAD + 2);
  const ty = PAD + 2 + 21;
  if (foreign) {
    const own = `${R.owner}/`, ow = measure(own, 15, 600);
    body += `<text x="${tx}" y="${ty}" font-size="15" ${fa(600)}><tspan fill="${t.fg3}">${esc(own)}</tspan><tspan fill="${t.fg}">${esc(fit(R.name, 15, 600, tw - ow))}</tspan></text>`;
  } else body += `<text x="${tx}" y="${ty}" font-size="15" ${fa(600)} fill="${t.fg}">${esc(fit(title, 15, 600, tw))}</text>`;
  lines.forEach((l, i) => { body += `<text x="${PAD}" y="${72 + i * 18}" font-size="13" ${fa(400)} fill="${t.fg2}">${esc(l)}</text>`; });
  const cy = H - PAD - 7, base = cy + 4.5;
  const upd = `updated ${monYear(R.pushedAt)}`, uw = measure(upd, 12, 400);
  body += `<text x="${W - PAD}" y="${base}" text-anchor="end" font-size="12" ${fa(400)} fill="${t.fg3}">${upd}</text>`;
  let x = PAD;
  const room = W - PAD - uw - 12;
  if (R.language) {
    body += `<circle cx="${x + 4.5}" cy="${cy}" r="4.5" fill="${LANG[R.language] ?? t.fg2}"/>`;
    body += `<text x="${x + 15}" y="${base}" font-size="12" ${fa(500)} fill="${t.fg2}">${esc(R.language)}</text>`;
    x += 15 + measure(R.language, 12, 500) + 12;
  }
  for (const [name, n, strong] of [['star', R.stars, true], ['repo-forked', R.forks, false]]) {
    if (!(n > 0)) continue;
    const sz = strong ? 13 : 12, wt = strong ? 600 : 500, w = 18 + measure(String(n), sz, wt);
    if (x + w > room) break;
    body += icon(name, x, cy - 7, 14, strong ? tint : t.fg2);
    body += `<text x="${x + 18}" y="${base}" font-size="${sz}" ${fa(wt)} fill="${strong ? t.fg : t.fg2}">${n}</text>`;
    x += w + 12;
  }
  const desc = `${title}: ${blurb} ${R.language ? R.language + ', ' : ''}${R.stars} stars, ${R.forks} forks, ${upd}.`;
  body = `<g style="font-feature-settings:normal">${body}</g>`;
  return svg({ w: W, h: H, title: `Repository ${title}`, desc, body });
}

/* ---- upstream plate: one row of bubbles, biggest first, sized by merged count ---- */

function upstreamPlate(t) {
  const W = 860, H = 150, SIDE = 24, BASE = 116;
  const DMIN = 32, DMAX = 72;
  const list = [...DATA.upstream].sort((a, b) => b.count - a.count);
  const max = list[0].count;
  const dia = (u) => (max === 1 ? DMIN : DMIN + (DMAX - DMIN) * (Math.sqrt(u.count) - 1) / (Math.sqrt(max) - 1));
  const sum = list.reduce((m, u) => m + dia(u), 0);
  const gap = (W - SIDE * 2 - sum) / (list.length - 1);
  const total = `${DATA.total} merged pull requests`;
  const suffix = COPY.upstream.suffix.replace('{m}', DATA.projects);
  let body = icon('git-merge', 0, 0, 20, t.merged).replace('translate(0 0)', 'translate(0 1)');
  body += `<text x="30" y="19" font-size="18" ${fa(600)} fill="${t.fg}">${esc(total)}</text>`;
  body += `<text x="${r(30 + measure(total, 18, 600) + 10)}" y="19" font-size="15" ${fa(400)} fill="${t.fg2}">${esc(suffix)}</text>`;
  let x = SIDE;
  list.forEach((u, i) => {
    const d = dia(u), rad = d / 2, cx = x + rad, cy = BASE - rad, id = `av${i}`;
    const slot = d + gap - 4;
    body += `<g class="b" style="animation-delay:${-(i * 0.9).toFixed(1)}s;transform-origin:${r(cx)}px ${r(cy)}px"><a href="${esc(u.url)}">`;
    body += `<clipPath id="${id}"><circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad - 2)}"/></clipPath>`;
    body += `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad - 2)}" fill="${t.raise2}"/>`;
    body += `<image href="${u.avatar}" x="${r(cx - rad + 2)}" y="${r(cy - rad + 2)}" width="${r(d - 4)}" height="${r(d - 4)}" clip-path="url(#${id})"/>`;
    body += `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad - 1)}" fill="none" stroke="${t.merged}" stroke-width="1.5"/>`;
    if (u.count > 1) {
      const label = String(u.count), bw = Math.round(measure(label, 12, 600) + 12), bh = 18;
      const k = Math.SQRT1_2, bx = cx + rad * k - bw / 2, by = cy + rad * k - bh / 2;
      body += `<rect x="${r(bx)}" y="${r(by)}" width="${bw}" height="${bh}" rx="9" fill="${t.merged}" stroke="${t.raise}" stroke-width="2"/>`;
      body += `<text x="${r(bx + bw / 2)}" y="${r(by + 13)}" text-anchor="middle" font-size="12" ${fa(600)} fill="${t.base}">${label}</text>`;
    }
    body += `</a></g>`;
    body += `<text x="${r(cx)}" y="${BASE + 20}" text-anchor="middle" font-size="12" ${fa(500)} fill="${t.fg2}">${esc(fit(u.name, 12, 500, slot))}</text>`;
    x += d + gap;
  });
  const names = list.map((u) => `${u.repo} ${u.count}`).join(', ');
  const desc = `${total} ${suffix}: ${names}.`;
  body = `<style>@keyframes b{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}.b{animation:b 6s ease-in-out infinite}</style><g style="font-feature-settings:normal">${body}</g>`;
  return svg({ w: W, h: H, title: 'Merged pull requests in other projects', desc, body });
}

for (const t of THEMES) {
  for (const R of DATA.repos) write(`assets/v3/repo-${R.slug}-${t.name}.svg`, repoCard(t, R));
  write(`assets/v3/upstream-${t.name}.svg`, upstreamPlate(t));
}
// Drop plates of repos that left the top list.
const keep = new Set(DATA.repos.flatMap((R) => THEMES.map((t) => `repo-${R.slug}-${t.name}.svg`)));
for (const f of readdirSync(join(ROOT, 'assets/v3'))) {
  if (/^repo-.*-(light|dark)\.svg$/.test(f) && !keep.has(f)) { unlinkSync(join(ROOT, 'assets/v3', f)); console.log(`removed ${f}`); }
}
console.log('cards written');
