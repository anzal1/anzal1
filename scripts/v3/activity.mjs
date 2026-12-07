/**
 * v3 pulse plate: an isometric "contribution city", 860 x 340. One block per day of the
 * last 52 weeks on a 53 x 7 grid, height by that day's count (sqrt-scaled against the real max), top face in the contrib ramp by quartile, side faces darker shades of
 * the same colour. Under it, four plain stats. Same data as before, no network.
 *
 *   node scripts/v3/activity.mjs  ->  assets/v3/pulse-{light,dark}.svg
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, SIZE, RADIUS, svg, fa, esc, r, measure, write, PX, WIDE, tiersFor, tierCss } from './primer.mjs';

const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const CONTRIB = read('contributions.json');
const FEED = read('feed.json');

const W = 860, H = 292;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NA = 'n/a';
const num = (v) => (v === null || v === undefined ? NA : v.toLocaleString('en-US'));
const shortDate = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;

/** Intensity 1..4 by quartile of the non-zero values, 0 for none (like the contribution graph). */
function leveller(values) {
  const v = values.filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))] ?? 0;
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}

/** Scale a #rrggbb colour's channels by k (k < 1 darkens), giving a side-face shade of the same hue. */
function shade(hexColour, k) {
  const c = [1, 3, 5].map((i) => Math.round(parseInt(hexColour.slice(i, i + 2), 16) * k));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

const text = (x, y, s, { size = SIZE.label, face = 500, fill, anchor } = {}) =>
  `<text x="${r(x)}" y="${r(y)}" font-size="${size}" ${fa(face)} fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;

// ---- data
const days = CONTRIB.weeks.flat().sort((a, b) => a.date.localeCompare(b.date));
const COLS = Math.ceil(days.length / 7);
const MAXN = Math.max(1, ...days.map((d) => d.n));
const BEST = days.reduce((b, d) => (d.n > b.n ? d : b), days[0]);
const level = leveller(days.map((d) => d.n));
// grid cell of a day: column = week, row = weekday (Sunday first, as in the data)
const first = days[0];
const cellOf = (d, idx) => ({ i: Math.floor((idx + first.w) / 7), j: d.w ?? (idx + first.w) % 7 });

/** Narrow tiers (M, S, XS). All layout is in rendered px, converted with tier.u(). */
function narrow(t, bbox, total, tallest) {
  const TIERS = tiersFor(W, WIDE);
  const gh = FEED.github ?? {};
  const J = CONTRIB.journey;
  const FG = { fg: t.fg, fg2: t.fg2 };
  const rep = (A, ru, v) => v;
  return TIERS.slice(1).map((tr) => {
    const u = tr.u;
    const Hp = H / tr.k, Wp = W / tr.k; // plate in px at this tier's narrowest width
    const T = (x, y, s, { px = PX.body, face = 400, fill = t.fg, anchor } = {}) =>
      `<text x="${r(u(x))}" y="${r(u(y))}" font-size="${r(u(px))}" ${fa(face)} fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;
    // city placed so its bbox fills a px box (mild vertical stretch allowed)
    const place = (bx, by, bw, bh, lo = 1, hi = 1) => {
      let sx = bw / bbox.w, sy = bh / bbox.h;
      sy = Math.min(Math.max(sy, sx * lo), sx * hi);
      if (sy * bbox.h > bh) { sy = bh / bbox.h; sx = Math.min(sx, sy / lo); }
      const w = sx * bbox.w, h = sy * bbox.h;
      const x = bx + (bw - w) / 2, y = by + (bh - h) / 2;
      return `<use href="#city" transform="translate(${r(u(x) - sx * bbox.x * tr.k)} ${r(u(y) - sy * bbox.y * tr.k)}) scale(${r(sx * tr.k)} ${r(sy * tr.k)})"/>`;
    };
    const pad = tr.layout === 'M' ? (tr.name === 'M2' ? 20 : 16) : tr.layout === 'S' ? 12 : 10;
    const inner = Wp - 2 * pad;
    // headline: the total, then the suffix at the largest size that fits
    const tw = measure(total, PX.display, 600, { tnum: true });
    const sufs = ['contributions in the last year', 'contributions last year', 'contributions'];
    let suf = sufs[2], sp = PX.body;
    for (const [s, p] of [[sufs[0], PX.title], [sufs[0], PX.body], [sufs[1], PX.body], [sufs[2], PX.body]]) {
      if (tw + 6 + measure(s, p, 400, { tnum: true }) <= inner) { suf = s; sp = p; break; }
    }
    const base = pad + 17;
    let out = T(pad, base, total, { px: PX.display, face: 600 }) + T(pad + tw + 6, base, suf, { px: sp, fill: t.fg2 });
    const pair = (x, y, label, value, anchor = 'start', vpx = PX.meta) => {
      const lw = measure(label + ' ', vpx, 400, { tnum: true }), vw = measure(value, vpx, 600, { tnum: true });
      const x0 = anchor === 'start' ? x : anchor === 'end' ? x - lw - vw : x - (lw + vw) / 2;
      return T(x0, y, label, { px: vpx, fill: t.fg2 }) + T(x0 + lw, y, value, { px: vpx, face: 600 });
    };
    const best = `${num(BEST.n)}, ${shortDate(BEST.date)}`;
    if (tr.layout === 'M') {
      // legend on the headline row
      const SW = 10, G = 3, legW = 5 * SW + 4 * G, moreW = measure('More', PX.meta, 400);
      const lr = Wp - pad, sx0 = lr - moreW - 6 - legW;
      out += T(sx0 - 6, base, 'Less', { px: PX.meta, fill: t.fg2, anchor: 'end' });
      out += t.contrib.map((c, k) => `<rect x="${r(u(sx0 + k * (SW + G)))}" y="${r(u(base - SW))}" width="${r(u(SW))}" height="${r(u(SW))}" rx="${r(u(2))}" fill="${c}" stroke="${t.line2}" stroke-opacity="0.45" stroke-width="${r(u(0.5))}"/>`).join('');
      out += T(lr, base, 'More', { px: PX.meta, fill: t.fg2, anchor: 'end' });
      const vb = Hp - pad, dy = vb - 34; // stats value baseline leaves the same pad as the top
      out += place(pad, base + 10, inner, dy - 8 - (base + 10));
      out += `<line x1="${r(u(pad))}" y1="${r(u(dy))}" x2="${r(u(Wp - pad))}" y2="${r(u(dy))}" stroke="${t.line}" stroke-width="${r(u(1))}"/>`;
      const stats = [['All time', num(J.allTime)], ['Longest streak', `${CONTRIB.longest} days`], ['Stars earned', num(gh.stars)], ['Followers', num(gh.followers)]];
      const cw = inner / 4;
      stats.forEach(([l, v], k) => { out += T(pad + k * cw, vb - 18, l, { px: PX.meta, fill: t.fg2 }) + T(pad + k * cw, vb, v, { px: PX.title, face: 600 }); });
    } else if (tr.layout === 'S') {
      out += place(pad, 40, inner, 56);
      const y = Hp - pad;
      const items = [['All time', num(J.allTime)], ['Streak', `${CONTRIB.longest} days`], ['Best day', best]];
      const wd = items.map(([l, v]) => measure(l + ' ', PX.meta, 400, { tnum: true }) + measure(v, PX.meta, 600, { tnum: true }));
      const col = inner / 3;
      if (wd.every((w) => w + 16 <= col)) items.forEach(([l, v], k) => { out += pair(pad + k * col, y, l, v); });
      else out += pair(pad, y, 'All time', num(J.allTime)) + pair(Wp - pad, y, 'Longest streak', `${CONTRIB.longest} days`, 'end');
    } else {
      out += place(pad, 32, inner, 36);
      const y = Hp - pad + 2;
      out += pair(pad, y, 'All time', num(J.allTime)) + pair(Wp - pad, y, 'Longest streak', `${CONTRIB.longest} days`, 'end');
    }
    return `<g class="t-${tr.name}">${out}</g>`;
  }).join('\n  ');
}

function pulse(t) {
  // ---- projection: weeks run to the right (and a touch down), weekdays toward the viewer
  const AX = 13.6, AY = 0, BX = 7, BY = 6.6, ZMAX = 86;
  const widthPx = COLS * AX + 7 * BX;
  const OX = (W - widthPx) / 2 + 7 * BX, OY = 152;
  const P = (i, j, z = 0) => [OX + i * AX - j * BX, OY + i * AY + j * BY - z];
  const poly = (pts, fill, extra = '') => `<polygon points="${pts.map((p) => p.map(r).join(',')).join(' ')}" fill="${fill}"${extra}/>`;
  const INS = 0.07;

  const blocks = days.map((d, idx) => {
    const { i, j } = cellOf(d, idx);
    const lv = level(d.n);
    const z = d.n > 0 ? Math.max(3, Math.sqrt(d.n / MAXN) * ZMAX) : 0;
    return { d, i, j, lv, z };
  }).sort((a, b) => (a.i + a.j) - (b.i + b.j) || a.j - b.j);

  let tops = '';
  let clip = '';
  let towers = '';
  let tallest = null;
  for (const b of blocks) {
    const { i, j, lv, z } = b;
    const x0 = i + INS, x1 = i + 1 - INS, y0 = j + INS, y1 = j + 1 - INS;
    const col = t.contrib[lv];
    const top = [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
    if (lv === 0) {
      tops += poly(top, col, ` stroke="${t.line2}" stroke-opacity="0.45" stroke-width="0.5"`);
      continue;
    }
    towers += poly([P(x0, y1, z), P(x1, y1, z), P(x1, y1, 0), P(x0, y1, 0)], shade(col, 0.78));
    towers += poly([P(x1, y0, z), P(x1, y1, z), P(x1, y1, 0), P(x1, y0, 0)], shade(col, 0.6));
    towers += poly(top, col);
    clip += `<polygon points="${top.map((p) => p.map(r).join(',')).join(' ')}"/>`;
    if (b.d === BEST) tallest = { x: (P(x0, y0, z)[0] + P(x1, y1, z)[0]) / 2, y: (P(x0, y0, z)[1] + P(x1, y1, z)[1]) / 2 };
  }
  // flat tiles first sit under the towers because they are in the same depth-sorted pass
  // (they are drawn in order above), so merge in one pass instead
  let city = '';
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  for (const b of blocks) {
    const { i, j, lv, z } = b;
    const x0 = i + INS, x1 = i + 1 - INS, y0 = j + INS, y1 = j + 1 - INS;
    const col = t.contrib[lv];
    const top = [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
    for (const [px, py] of [...top, P(x1, y1, 0)]) { bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px); by0 = Math.min(by0, py); by1 = Math.max(by1, py); }
    if (lv === 0) { city += poly(top, col, ` stroke="${t.line2}" stroke-opacity="0.45" stroke-width="0.5"`); continue; }
    city += poly([P(x0, y1, z), P(x1, y1, z), P(x1, y1, 0), P(x0, y1, 0)], shade(col, 0.78));
    city += poly([P(x1, y0, z), P(x1, y1, z), P(x1, y1, 0), P(x1, y0, 0)], shade(col, 0.6));
    city += poly(top, col);
  }

  // ---- edge labels: months along the front edge, Mon / Wed / Fri on the left edge
  let months = '';
  let lastM = -1;
  days.forEach((d, idx) => {
    const m = Number(d.date.slice(5, 7));
    const { i } = cellOf(d, idx);
    if (m === lastM || d.date.slice(8, 10) > '07') return; // label the week holding the 1st
    if (i > COLS - 3) return;
    lastM = m;
    const [x, y] = P(i + 0.5, 7);
    months += text(x, y + 16, MONTHS[m - 1], { fill: t.fg3, anchor: 'middle' });
  });
  let wk = '';
  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([s, j]) => {
    const [x, y] = P(0, j + 0.5);
    wk += text(x - 14, y + 4.5, s, { fill: t.fg3, anchor: 'end' });
  });

  // ---- leader to the tallest tower
  const lblY = 62;
  const bestLbl = `Best day, ${num(BEST.n)} on ${shortDate(BEST.date)}`;
  const bw = measure(bestLbl, SIZE.label, 500, { tnum: true });
  const lx = Math.min(Math.max(tallest.x, 32 + bw / 2), W - 32 - bw / 2);
  const leader = `<line x1="${r(tallest.x)}" y1="${r(tallest.y)}" x2="${r(tallest.x)}" y2="${lblY + 7}" stroke="${t.fg3}" stroke-width="1"/>
  <circle cx="${r(tallest.x)}" cy="${r(tallest.y)}" r="3" fill="${t.fg}" stroke="${t.raise}" stroke-width="1.5"/>
  ${text(lx, lblY, bestLbl, { fill: t.fg, anchor: 'middle' })}`;

  // ---- title and legend
  const total = num(CONTRIB.total);
  const tw = measure(total, 24, 600, { tnum: true });
  const title = `${text(32, 40, total, { size: 24, face: 600, fill: t.fg })}
  ${text(32 + tw + 7, 40, 'contributions in the last year', { size: 15, face: 400, fill: t.fg2 })}`;
  const SWATCH = 11, GAP = 3;
  const legW = 5 * SWATCH + 4 * GAP;
  const moreW = measure('More', SIZE.label, 500);
  const lessW = measure('Less', SIZE.label, 500);
  const lgR = W - 32;
  const sx0 = lgR - moreW - 7 - legW;
  const legend = `${text(sx0 - 7, 38, 'Less', { fill: t.fg2, anchor: 'end' })}
  ${t.contrib.map((c, k) => `<rect x="${r(sx0 + k * (SWATCH + GAP))}" y="28" width="${SWATCH}" height="${SWATCH}" rx="2" fill="${c}" stroke="${t.line2}" stroke-opacity="0.45" stroke-width="0.5"/>`).join('')}
  ${text(lgR, 38, 'More', { fill: t.fg2, anchor: 'end' })}`;

  // ---- stats
  const gh = FEED.github ?? {};
  const J = CONTRIB.journey;
  const stats = [
    [`All time since ${J.since}`, num(J.allTime)],
    ['Longest streak', `${CONTRIB.longest} days`],
    ['Stars earned', num(gh.stars)],
    ['Followers', num(gh.followers)],
  ];
  const colW = (W - 64) / 4;
  const grid = `<line x1="32" y1="226" x2="${W - 32}" y2="226" stroke="${t.line}" stroke-width="1"/>
  ` + stats.map(([l, v], k) => {
    const x = 32 + k * colW;
    return `${text(x, 248, l, { fill: t.fg2 })}
  ${text(x, 276, v, { size: 22, face: 600, fill: t.fg })}`;
  }).join('\n  ');

  // ---- one slow motion: a soft light band crosses the tops left to right
  const band = 130;
  const sweep = `<defs>
  <clipPath id="tops">${clip}</clipPath>
  <linearGradient id="lt" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${t.name === 'dark' ? t.fg : t.base}" stop-opacity="0"/><stop offset="0.5" stop-color="${t.name === 'dark' ? t.fg : t.base}" stop-opacity="0.34"/><stop offset="1" stop-color="${t.name === 'dark' ? t.fg : t.base}" stop-opacity="0"/></linearGradient>
  </defs>
  <g clip-path="url(#tops)"><rect class="sw" x="${-band}" y="50" width="${band}" height="150" fill="url(#lt)"/></g>`;
  const travel = W + band;
  const css = `<style>.sw{animation:cross 8s ease-in-out infinite}@keyframes cross{0%{transform:translateX(0)}70%,100%{transform:translateX(${travel}px)}}</style>`;

  const bbox = { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 };
  const cityUse = `<use href="#city"/>`;
  const L = `<g class="t-L">
  ${title}
  ${legend}
  ${cityUse}
  ${sweep}
  ${wk}
  ${months}
  ${leader}
  ${grid}
  </g>`;
  const body = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>
  ${css}
  ${tierCss(WIDE)}
  <defs><g id="city">${city}</g></defs>
  ${L}
  ${narrow(t, bbox, num(CONTRIB.total), tallest)}`;
  return svg({
    w: W, h: H, body,
    title: 'Contribution city',
    desc: `${total} contributions in the last year, drawn as an isometric city with one block per day; the best day was ${num(BEST.n)} contributions on ${shortDate(BEST.date)}. ${num(J.allTime)} contributions since ${J.since}, longest streak ${CONTRIB.longest} days, ${num(gh.stars)} stars earned, ${num(gh.followers)} followers.`,
  });
}

for (const t of THEMES) console.log(write(`assets/v3/pulse-${t.name}.svg`, pulse(t)));
