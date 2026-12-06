/**
 * v3 pulse plate: one 860 x 300 card. Left, a radial year ring (365 days as thin
 * radial bars, contrib ramp by quartile); right, six stats and a monthly sparkline
 * since 2021. Same data as before (contributions.json, feed.json), no network.
 *
 *   node scripts/v3/activity.mjs  ->  assets/v3/pulse-{light,dark}.svg
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, SIZE, RADIUS, svg, fa, esc, r, write } from './primer.mjs';

const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const CONTRIB = read('contributions.json');
const BEST = Math.max(0, ...CONTRIB.weeks.flatMap((w) => (w.days || w.contributionDays || w).map((d) => d.n ?? d.count ?? 0)));
const FEED = read('feed.json');

const W = 860, H = 300;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NA = 'n/a';
const num = (v) => (v === null || v === undefined ? NA : v.toLocaleString('en-US'));

/** Intensity 1..4 by quartile of the non-zero values, 0 for none (like the contribution graph). */
function leveller(values) {
  const v = values.filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))] ?? 0;
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}

const text = (x, y, s, { size = SIZE.label, face = 500, fill, anchor } = {}) =>
  `<text x="${r(x)}" y="${r(y)}" font-size="${size}" ${fa(face)} fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;

function pulse(t) {
  // ---- ring
  const days = CONTRIB.weeks.flat().sort((a, b) => a.date.localeCompare(b.date)).slice(-365);
  const N = days.length;
  const CX = 168, CY = 150, R0 = 76, LEN = [0, 9, 18, 28, 40], LBL = 137;
  const level = leveller(days.map((d) => d.n));
  const ang = (i) => ((i + 0.5) / N) * Math.PI * 2 - Math.PI / 2;
  const pt = (a, rad) => [CX + Math.cos(a) * rad, CY + Math.sin(a) * rad];
  const total = days.reduce((n, d) => n + d.n, 0);

  let ring = `<circle cx="${CX}" cy="${CY}" r="${R0}" fill="none" stroke="${t.line}" stroke-width="1"/>`;
  days.forEach((d, i) => {
    const a = ang(i), lv = level(d.n);
    if (!lv) {
      const [x, y] = pt(a, R0);
      ring += `<circle cx="${r(x)}" cy="${r(y)}" r="0.7" fill="${t.line2}"/>`;
    } else {
      const [x1, y1] = pt(a, R0 + 3), [x2, y2] = pt(a, R0 + 3 + LEN[lv]);
      ring += `<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}" stroke="${t.contrib[lv]}" stroke-width="1.5" stroke-linecap="round"/>`;
    }
  });
  let marks = '';
  days.forEach((d, i) => {
    if (!d.date.endsWith('-01')) return;
    const [x, y] = pt(ang(i), LBL);
    marks += `<text x="${r(x)}" y="${r(y)}" font-size="${SIZE.label}" ${fa(500)} fill="${t.fg3}" text-anchor="middle" dominant-baseline="central">${MONTHS[Number(d.date.slice(5, 7)) - 1]}</text>`;
  });
  const [tx, ty] = pt(ang(N - 1), R0 - 9);
  const today = `<circle cx="${r(tx)}" cy="${r(ty)}" r="3.5" fill="${t.iris}"/>`;
  // one slow loop: a soft arc travels once around inside the ring
  const arcA = (40 * Math.PI) / 180, rr = R0 - 16;
  const [ax, ay] = pt(-Math.PI / 2, rr), [bx, by] = pt(-Math.PI / 2 + arcA, rr);
  const sweep = `<path class="sw" d="M${r(ax)} ${r(ay)} A${rr} ${rr} 0 0 1 ${r(bx)} ${r(by)}" fill="none" stroke="${t.iris}" stroke-opacity="0.5" stroke-width="2" stroke-linecap="round"/>`;
  const center = `${text(CX, CY + 6, num(CONTRIB.total), { size: SIZE.big, face: 600, fill: t.fg, anchor: 'middle' })}
  ${text(CX, CY + 28, 'in the last year', { fill: t.fg2, anchor: 'middle' })}`;

  // ---- stats
  const gh = FEED.github ?? {};
  const J = CONTRIB.journey;
  const stats = [
    [num(J.allTime), `contributions since ${J.since}`],
    [`${CONTRIB.longest}d`, 'longest streak'],
    [num(BEST), 'best day'],
    [num(gh.stars), 'stars earned'],
    [num(gh.followers), 'followers'],
    [FEED.lastPush?.repo ?? NA, 'last push'],
  ];
  const GX = 344, CW = 178, TOP = 50, RH = 68;
  const grid = stats.map(([v, l], i) => {
    const x = GX + (i % 3) * CW, y = TOP + Math.floor(i / 3) * RH;
    return `${text(x, y + 30, v, { size: SIZE.display, face: 600, fill: t.fg })}
  ${text(x, y + 50, l, { fill: t.fg2 })}`;
  }).join('\n  ');

  // ---- sparkline, monthly since 2021
  const keys = Object.keys(J.monthly).sort();
  const vals = keys.map((k) => J.monthly[k]);
  const lv = leveller(vals), mx = Math.max(1, ...vals);
  const SW = 492, SY = 246, SH = 40, gap = 1.5, bw = (SW - gap * (vals.length - 1)) / vals.length;
  const bars = vals.map((n, i) => {
    const h = n ? Math.max(3, Math.pow(n / mx, 0.8) * SH) : 2;
    return `<rect x="${r(GX + i * (bw + gap))}" y="${r(SY - h)}" width="${r(bw)}" height="${r(h)}" rx="1" fill="${n ? t.contrib[lv(n)] : t.line2}"/>`;
  }).join('');
  const spark = `${bars}
  ${text(GX, SY + 20, keys[0].slice(0, 4), { fill: t.fg3 })}
  ${text(GX + SW, SY + 20, keys.at(-1).slice(0, 4), { fill: t.fg3, anchor: 'end' })}`;

  const css = `<style>.sw{transform-origin:${CX}px ${CY}px;animation:orbit 18s linear infinite}@keyframes orbit{to{transform:rotate(360deg)}}</style>`;
  const body = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>
  ${css}
  ${ring}
  ${marks}
  ${sweep}
  ${today}
  ${center}
  ${grid}
  ${spark}`;
  return svg({
    w: W, h: H, body,
    title: 'Activity pulse',
    desc: `${num(CONTRIB.total)} contributions in the last year and ${num(J.allTime)} since ${J.since}; longest streak ${CONTRIB.longest} days, best day ${num(BEST)} contributions, ${num(gh.stars)} stars, ${num(gh.followers)} followers, last push to ${FEED.lastPush?.repo ?? NA}.`,
  });
}

for (const t of THEMES) console.log(write(`assets/v3/pulse-${t.name}.svg`, pulse(t)));
