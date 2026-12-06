/**
 * Draws the GitHub-native cards from data/v3.json (run fetch.mjs first):
 *
 *   assets/v3/repo-<name>-<theme>.svg   a pinned-repository card, 424 x 112
 *   assets/v3/upstream-<theme>.svg      merged pull requests by project, 860 wide
 *
 * Offline: numbers and avatars are read from the data file, text from
 * data/v3-copy.json, tokens and fonts from primer.mjs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, LANG, SIZE, RADIUS, measure, fit, icon, esc, r, svg, write } from './primer.mjs';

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

/* ---- pinned repo card ---- */

function repoCard(t, full, blurb) {
  const R = DATA.repos[full];
  const W = 424, H = 112, PAD = 16;
  const title = R.owner === 'anzal1' ? R.name : `${R.owner}/${R.name}`;
  const lines = wrap(blurb, SIZE.meta, 400, W - PAD * 2, 2);
  let body = `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}" fill="${t.bg}" stroke="${t.border}"/>`;
  body += icon('repo', PAD, PAD, 16, t.fgMuted);
  body += `<text x="${PAD + 24}" y="29" font-size="${SIZE.body}" font-weight="600" fill="${t.accent}">${esc(fit(title, SIZE.body, 600, W - PAD * 2 - 24))}</text>`;
  lines.forEach((l, i) => {
    body += `<text x="${PAD}" y="${52 + i * 18}" font-size="${SIZE.meta}" fill="${t.fgMuted}">${esc(l)}</text>`;
  });
  // bottom row: language, stars, forks, all on one centre line
  const cy = 91, base = cy + 4;
  let x = PAD;
  if (R.language) {
    body += `<circle cx="${x + 6}" cy="${cy}" r="6" fill="${LANG[R.language] ?? t.fgMuted}"/>`;
    body += `<text x="${x + 18}" y="${base}" font-size="${SIZE.meta}" fill="${t.fgMuted}">${esc(R.language)}</text>`;
    x += 18 + measure(R.language, SIZE.meta) + 16;
  }
  for (const [name, n] of [['star', R.stars], ['repo-forked', R.forks]]) {
    if (name === 'repo-forked' && !(n > 0)) continue;
    if (name === 'star' && !(n > 0)) continue;
    body += icon(name, x, cy - 8, 16, t.fgMuted);
    body += `<text x="${x + 20}" y="${base}" font-size="${SIZE.meta}" fill="${t.fgMuted}">${n}</text>`;
    x += 20 + measure(String(n), SIZE.meta) + 16;
  }
  const desc = `${title}: ${blurb} ${R.language ? R.language + ', ' : ''}${R.stars} stars, ${R.forks} forks.`;
  body = `<g style="font-feature-settings:normal">${body}</g>`; // measure() assumes proportional digits
  return svg({ w: W, h: H, title: `Repository ${title}`, desc, body });
}

/* ---- upstream plate ---- */

function upstreamPlate(t) {
  const W = 860, COLS = 4, GAP = 16, TW = (W - GAP * (COLS - 1)) / COLS, TH = 64, PAD = 16;
  const list = DATA.upstream;
  const rows = Math.ceil(list.length / COLS);
  const top = 40;
  const H = top + rows * TH + (rows - 1) * GAP + 1;
  const total = `${DATA.total} merged pull requests`;
  const suffix = COPY.upstream.suffix.replace('{m}', DATA.projects);
  let body = icon('git-merge', 0, 0, 16, t.done);
  body += `<text x="24" y="14" font-size="${SIZE.title}" font-weight="600" fill="${t.fg}">${esc(total)}</text>`;
  body += `<text x="${r(24 + measure(total, SIZE.title, 600) + 8)}" y="14" font-size="${SIZE.title}" fill="${t.fgMuted}">${esc(suffix)}</text>`;
  list.forEach((u, i) => {
    const x = (i % COLS) * (TW + GAP), y = top + Math.floor(i / COLS) * (TH + GAP);
    const cid = `av${i}`;
    const countW = measure(String(u.count), SIZE.body, 500);
    const tx = x + PAD + 32 + 12, right = x + TW - PAD;
    const inner = right - tx;
    body += `<a href="${esc(u.url)}">`;
    body += `<rect x="${x + .5}" y="${y + .5}" width="${TW - 1}" height="${TH - 1}" rx="${RADIUS}" fill="${t.bg}" stroke="${t.border}"/>`;
    body += `<clipPath id="${cid}"><circle cx="${x + PAD + 16}" cy="${y + 32}" r="16"/></clipPath>`;
    body += `<image href="${u.avatar}" x="${x + PAD}" y="${y + 16}" width="32" height="32" clip-path="url(#${cid})"/>`;
    body += `<circle cx="${x + PAD + 16}" cy="${y + 32}" r="16" fill="none" stroke="${t.border}"/>`;
    body += `<text x="${tx}" y="${y + 27}" font-size="${SIZE.meta}" fill="${t.fgMuted}">${esc(fit(u.owner + '/', SIZE.meta, 400, inner))}</text>`;
    const cw = 16 + 6 + countW;
    body += `<text x="${tx}" y="${y + 46}" font-size="${SIZE.body}" font-weight="600" fill="${t.fg}">${esc(fit(u.name, SIZE.body, 600, inner - cw - 8))}</text>`;
    body += icon('git-merge', right - cw, y + 34, 16, t.done);
    body += `<text x="${r(right - cw + 22)}" y="${y + 46}" font-size="${SIZE.body}" font-weight="500" fill="${t.done}">${u.count}</text>`;
    body += `</a>`;
  });
  const desc = `${total} ${suffix}, led by ${list[0].repo} with ${list[0].count}.`;
  body = `<g style="font-feature-settings:normal">${body}</g>`;
  return svg({ w: W, h: H, title: 'Merged pull requests in other projects', desc, body });
}

for (const t of THEMES) {
  for (const [full, blurb] of Object.entries(COPY.repos)) {
    write(`assets/v3/repo-${full.split('/')[1]}-${t.name}.svg`, repoCard(t, full, blurb));
  }
  write(`assets/v3/upstream-${t.name}.svg`, upstreamPlate(t));
}
console.log('cards written');
