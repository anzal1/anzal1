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
import { ROOT, THEMES, LANG, SIZE, RADIUS, PX, WIDE, TILE, tiersFor, tierCss, measure, fit, fa, icon, esc, r, svg, write } from './primer.mjs';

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

/** Split a repo name over two lines at a hyphen when it will not fit one line; else cut with an ellipsis. */
function wrapName(name, size, weight, max) {
  if (measure(name, size, weight) <= max) return [name];
  let best = null;
  for (let i = 0; i < name.length - 1; i++) {
    if (name[i] !== '-') continue;
    const a = name.slice(0, i + 1), b = name.slice(i + 1);
    const w = Math.max(measure(a, size, weight), measure(b, size, weight));
    if (w <= max && (!best || w < best.w)) best = { w, l: [a, b] };
  }
  return best ? best.l : [fit(name, size, weight, max)];
}
const SHORT = { TypeScript: 'TS', JavaScript: 'JS' };

/** Star count and language on one line, as wide as `maxW` allows: full language, short language, none. */
function footer(t, R, tint, maxW) {
  const star = R.stars > 0 ? { w: 18 + measure(String(R.stars), 13, 600) } : null;
  const gap = 12;
  const width = (lang) => (star ? star.w : 0) + (star && lang ? gap : 0) + (lang ? 15 + measure(lang, 12, 500) : 0);
  let lang = R.language || null;
  if (lang && width(lang) > maxW && SHORT[lang]) lang = SHORT[lang];
  if (lang && width(lang) > maxW) lang = null;
  const w = width(lang);
  return {
    w,
    draw(x, cy) {
      const base = cy + 4.5;
      let g = '';
      if (star) {
        g += icon('star', x, cy - 7, 14, tint) + `<text x="${r(x + 18)}" y="${r(base)}" font-size="13" ${fa(600)} fill="${t.fg}">${R.stars}</text>`;
        x += star.w + gap;
      }
      if (lang) {
        g += `<circle cx="${r(x + 4.5)}" cy="${r(cy)}" r="4.5" fill="${LANG[R.language] ?? t.fg2}"/>`;
        g += `<text x="${r(x + 15)}" y="${r(base)}" font-size="12" ${fa(500)} fill="${t.fg2}">${esc(lang)}</text>`;
      }
      return g;
    },
  };
}

/** A narrower tier of the repo tile, drawn in rendered px at its narrowest width and scaled to the viewBox. */
function repoTier(t, R, tier, c) {
  const k = tier.k, pw = 280 / k, ph = 140 / k, name = tier.name, lay = tier.layout;
  const pad = lay === 'M' ? 12 : lay === 'S' ? 8 : 6;
  const inner = pw - pad * 2, top = 2, area = ph - top;
  const cid = `${c.id}-${name}`;
  let g = `<rect x=".5" y=".5" width="${r(pw - 1)}" height="${r(ph - 1)}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>`;
  g += `<rect x="0" y="0" width="${r(pw)}" height="2" fill="${c.tint}" clip-path="url(#${cid})"/>`;
  const T = (x, cy, size, wt, fill, str, anchor) => `<text x="${r(x)}" y="${r(cy + size * 0.36)}" ${anchor ? `text-anchor="${anchor}" ` : ''}font-size="${size}" ${fa(wt)} fill="${fill}">${esc(str)}</text>`;
  const center = (h) => top + (area - h) / 2;
  if (lay === 'M') {
    const desc = fit(c.blurb, 13, 400, inner), ft = footer(t, R, c.tint, inner);
    const y = center(18 + 4 + 16 + 10 + 14);
    g += T(pad, y + 9, 15, 600, t.fg, fit(R.name, 15, 600, inner));
    g += T(pad, y + 22 + 8, 13, 400, t.fg2, desc);
    g += ft.draw(pad, y + 18 + 4 + 16 + 10 + 7);
  } else if (lay === 'S') {
    const nm = wrapName(R.name, 13, 600, inner), lh = nm.length > 1 ? 15 : 16, gap = nm.length > 1 ? 3 : 8;
    const y = center(lh * nm.length + gap + 14);
    nm.forEach((l, i) => { g += T(pad, y + lh * i + lh / 2, 13, 600, t.fg, l); });
    g += footer(t, R, c.tint, inner).draw(pad, y + lh * nm.length + gap + 7);
  } else {
    const nm = wrapName(R.name, 12, 600, inner), two = nm.length > 1, lh = two ? 13 : 14;
    const sw = R.stars > 0 ? 18 + measure(String(R.stars), 13, 600) : 0;
    const star = (x0, cy) => icon('star', x0, cy - 7, 14, c.tint) + `<text x="${r(x0 + 18)}" y="${r(cy + 4.5)}" font-size="13" ${fa(600)} fill="${t.fg}">${R.stars}</text>`;
    if (!two) {
      const y = center(lh + (sw ? 4 + 14 : 0));
      g += T(pw / 2, y + lh / 2, 12, 600, t.fg, nm[0], 'middle');
      if (sw) g += star((pw - sw) / 2, y + lh + 4 + 7);
    } else {
      // two-line name: the star and count follow the last line, as one centred block, if they fit
      const last = measure(nm[1], 12, 600), inline = sw && last + 6 + sw <= inner;
      const y = center(lh * 2);
      g += T(pw / 2, y + lh / 2, 12, 600, t.fg, nm[0], 'middle');
      if (inline) {
        const x0 = (pw - (last + 6 + sw)) / 2;
        g += T(x0, y + lh * 1.5, 12, 600, t.fg, nm[1]) + star(x0 + last + 6, y + lh * 1.5);
      } else g += T(pw / 2, y + lh * 1.5, 12, 600, t.fg, nm[1], 'middle');
    }
  }
  return `<g class="t-${name}" transform="scale(${r(k * 1000) / 1000})">${g}</g>`;
}

function repoCard(t, R) {
  const copy = COPY.repos[`${R.owner}/${R.name}`];
  const blurb = clean(copy || R.description || R.name);
  const W = 280, H = 140, PAD = 16, tint = tintOf(t, R);
  const foreign = R.owner !== 'anzal1';
  const title = foreign ? `${R.owner}/${R.name}` : R.name;
  const lines = wrapWords(blurb, 13, 400, W - PAD * 2, 2);
  const id = `k-${R.slug}-${t.name}`, tx = PAD + 32 + 12, tw = W - PAD - tx;
  const tiers = tiersFor(W, TILE);
  const clips = tiers.map((tr) => `<clipPath id="${id}${tr.name === 'L' ? '' : '-' + tr.name}"><rect x=".5" y=".5" width="${r(W / tr.k - 1)}" height="${r(H / tr.k - 1)}" rx="${RADIUS}"/></clipPath>`).join('');
  let body = `<defs>${clips}</defs>${tierCss(TILE)}<g class="t-L">`;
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
  body += `</g>`;
  for (const tr of tiers.slice(1)) body += repoTier(t, R, tr, { id, tint, blurb });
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
  const dia = (u, lo = DMIN, hi = DMAX) => (max === 1 ? lo : lo + (hi - lo) * (Math.sqrt(u.count) - 1) / (Math.sqrt(max) - 1));
  const sum = list.reduce((m, u) => m + dia(u), 0);
  const gap = (W - SIDE * 2 - sum) / (list.length - 1);
  const total = `${DATA.total} merged pull requests`;
  const suffix = COPY.upstream.suffix.replace('{m}', DATA.projects);
  // Each avatar is embedded once, in a 100 unit box, and placed with <use> by every tier.
  let defs = `<clipPath id="ac"><circle cx="50" cy="50" r="50"/></clipPath>`;
  list.forEach((u, i) => { defs += `<image id="ai${i}" width="100" height="100" href="${u.avatar}" clip-path="url(#ac)"/>`; });
  const place = (i, x, y, d) => `<use href="#ai${i}" transform="translate(${r(x)} ${r(y)}) scale(${r(d / 100 * 1000) / 1000})"/>`;
  const ring = (cx, cy, rad) => `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad)}" fill="none" stroke="${t.merged}" stroke-width="1.5"/>`;

  let body = `<defs>${defs}</defs>${tierCss(WIDE)}<g class="t-L">`;
  body += icon('git-merge', 0, 0, 20, t.merged).replace('translate(0 0)', 'translate(0 1)');
  body += `<text x="30" y="19" font-size="18" ${fa(600)} fill="${t.fg}">${esc(total)}</text>`;
  body += `<text x="${r(30 + measure(total, 18, 600) + 10)}" y="19" font-size="15" ${fa(400)} fill="${t.fg2}">${esc(suffix)}</text>`;
  let x = SIDE;
  list.forEach((u, i) => {
    const d = dia(u), rad = d / 2, cx = x + rad, cy = BASE - rad;
    const slot = d + gap - 4;
    body += `<g class="b" style="animation-delay:${-(i * 0.9).toFixed(1)}s;transform-origin:${r(cx)}px ${r(cy)}px"><a href="${esc(u.url)}">`;
    body += `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad - 2)}" fill="${t.raise2}"/>`;
    body += place(i, cx - rad + 2, cy - rad + 2, d - 4);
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
  body += `</g>`;

  /* Narrower tiers: headline on top, a row of the top projects' avatars below, in rendered px. */
  const spec = {
    M: { side: 12, mi: 16, tp: 15, sp: 13, head: 20, gap: 8, lo: 24, hi: 34, over: 4, minGap: 10, badge: true },
    S: { side: 12, mi: 16, tp: 15, sp: 13, head: 18, gap: 6, lo: 24, hi: 24, over: 0, minGap: 12, badge: false },
    XS: { side: 8, mi: 14, tp: 12, sp: 12, head: 14, gap: 4, lo: 20, hi: 20, over: 0, minGap: 10, badge: false },
  };
  for (const tier of tiersFor(W, WIDE).slice(1)) {
    const c = spec[tier.layout], k = tier.k, pw = W / k, ph = H / k, avail = pw - c.side * 2;
    // headline: icon, total, suffix; the suffix goes when it will not fit
    const tw = measure(total, c.tp, 600), sw = measure(suffix, c.sp, 400);
    const withSuffix = c.mi + 6 + tw + 8 + sw <= avail;
    const rowH = c.hi + c.over;
    const y0 = (ph - (c.head + c.gap + rowH)) / 2, hy = y0 + c.head / 2, ry = y0 + c.head + c.gap;
    let g = icon('git-merge', c.side, hy - c.mi / 2, c.mi, t.merged);
    g += `<text x="${r(c.side + c.mi + 6)}" y="${r(hy + c.tp * 0.36)}" font-size="${c.tp}" ${fa(600)} fill="${t.fg}">${esc(total)}</text>`;
    if (withSuffix) g += `<text x="${r(c.side + c.mi + 6 + tw + 8)}" y="${r(hy + c.sp * 0.36)}" font-size="${c.sp}" ${fa(400)} fill="${t.fg2}">${esc(suffix)}</text>`;
    const items = list.map((u, i) => {
      const d = c.badge ? dia(u, c.lo, c.hi) : c.lo;
      const cw = !c.badge && u.count > 1 ? 4 + measure(String(u.count), 12, 600) : 0;
      return { u, i, d, cw, w: d + cw };
    });
    let n = items.length;
    const gapFor = (m) => (avail - items.slice(0, m).reduce((a, it) => a + it.w, 0)) / (m - 1);
    while (n > 3 && gapFor(n) < c.minGap) n--;
    const gp = gapFor(n);
    let x = c.side;
    items.slice(0, n).forEach((it) => {
      const { u, i, d } = it, rad = d / 2, cx = x + rad;
      const cy = c.badge ? ry + c.hi - rad : ry + c.hi / 2;
      g += `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad - 2)}" fill="${t.raise2}"/>` + place(i, cx - rad + 2, cy - rad + 2, d - 4) + ring(cx, cy, rad - 1);
      if (c.badge && u.count > 1) {
        const label = String(u.count), bw = Math.round(measure(label, 12, 600) + 10), bh = 16, q = Math.SQRT1_2;
        const bx = cx + rad * q - bw / 2, by = cy + rad * q - bh / 2;
        g += `<rect x="${r(bx)}" y="${r(by)}" width="${bw}" height="${bh}" rx="8" fill="${t.merged}" stroke="${t.raise}" stroke-width="2"/>`;
        g += `<text x="${r(bx + bw / 2)}" y="${r(by + 8 + 12 * 0.36)}" text-anchor="middle" font-size="12" ${fa(600)} fill="${t.base}">${label}</text>`;
      }
      if (it.cw) g += `<text x="${r(x + d + 4)}" y="${r(cy + 12 * 0.36)}" font-size="12" ${fa(600)} fill="${t.fg}">${u.count}</text>`;
      x += it.w + gp;
    });
    body += `<g class="t-${tier.name}" transform="scale(${r(k * 1000) / 1000})">${g}</g>`;
  }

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
