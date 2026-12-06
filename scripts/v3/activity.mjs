/**
 * v3 activity plates: journey, skyline and live, redrawn in Primer.
 * Greens come from the theme's `contrib` scale, exactly the contribution
 * graph's five steps. Same data as scripts/plates.mjs, no network.
 *
 *   node scripts/v3/activity.mjs  ->  assets/v3/{journey,skyline,live}-{light,dark}.svg
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, LANG, SIZE, RADIUS, svg, icon, measure, fit, fa, esc, r, write } from './primer.mjs';

const read = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const CONTRIB = read('contributions.json');
const FEED = read('feed.json');

const W = 860;
const PAD = 24;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NA = 'n/a';
const num = (v) => (v === null || v === undefined ? NA : v.toLocaleString('en-US'));
const days = (v) => (v === null || v === undefined ? NA : `${v}d`);

/** Intensity 1..4 by quartile of the non-zero values, 0 for none (like the contribution graph). */
/** Newest essay from data/v3-posts.json (the site's own list); the RSS field in the feed lags. */
function latestPost() {
  try {
    const [p] = JSON.parse(readFileSync(join(ROOT, 'data', 'v3-posts.json'), 'utf8'));
    if (p) return { title: (p.shortTitle || p.title).slice(0, 52), at: p.date };
  } catch {}
  return FEED.latestPost;
}

function leveller(values) {
  const v = values.filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))] ?? 0;
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}

const text = (x, y, s, { size = SIZE.label, face = 500, fill, anchor } = {}) =>
  `<text x="${r(x)}" y="${r(y)}" font-size="${size}" ${fa(face)} fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;

/** Plate frame: Primer card plus a header row (icon, title, right-hand meta) over a hairline. */
function frame(t, h, iconName, title, meta) {
  return `<rect x="0.5" y="0.5" width="${W - 1}" height="${h - 1}" rx="${RADIUS}" fill="${t.bg}" stroke="${t.border}"/>
  ${icon(iconName, PAD, 16, 16, t.fgMuted)}
  ${text(PAD + 26, 31, title, { size: SIZE.h3, face: 600, fill: t.fg })}
  ${meta}
  <line x1="1" y1="48.5" x2="${W - 1}" y2="48.5" stroke="${t.border}"/>`;
}

/* ---------------------------------------------------------------- journey -- */

function journey(t) {
  const J = CONTRIB.journey;
  const H = 216, TOP = 78, BASE = 176;
  const keys = Object.keys(J.monthly).sort();
  const [y0, m0] = keys[0].split('-').map(Number);
  const now = new Date(CONTRIB.generated ?? Date.now());
  const yN = now.getUTCFullYear(), mN = now.getUTCMonth() + 1;
  const months = [];
  for (let y = y0, m = m0; y < yN || (y === yN && m <= mN); m === 12 ? (y++, m = 1) : m++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    months.push({ key, y, m, n: J.monthly[key] ?? 0 });
  }
  const peak = Math.max(1, ...months.map((x) => x.n));
  const pk = months.reduce((a, b, i) => (b.n > months[a].n ? i : a), 0);
  const level = leveller(months.map((x) => x.n));
  const colW = (W - PAD * 2) / months.length;
  const X = (i) => PAD + i * colW;
  const heightOf = (n) => (n <= 0 ? 0 : Math.max(3, Math.pow(n / peak, 0.7) * (BASE - TOP)));

  const rules = months.map((mo, i) => ({ ...mo, i })).filter((mo) => mo.m === 1).map((mo) =>
    `<line x1="${r(X(mo.i))}" y1="${TOP - 8}" x2="${r(X(mo.i))}" y2="${BASE + 6}" stroke="${t.borderMuted}"/>
  ${text(X(mo.i) + 4, BASE + 22, String(mo.y), { fill: t.fgMuted })}`).join('\n  ');

  const cols = months.map((mo, i) => {
    const h = heightOf(mo.n);
    const fill = t.contrib[level(mo.n)];
    if (!h) return `<rect x="${r(X(i))}" y="${BASE - 3}" width="${r(colW - 2)}" height="3" rx="1.5" fill="${t.contrib[0]}"/>`;
    return `<rect x="${r(X(i))}" y="${r(BASE - h)}" width="${r(colW - 2)}" height="${r(h)}" rx="2" fill="${fill}"/>`;
  }).join('\n  ');

  const peakLabel = `Peak: ${num(months[pk].n)} in ${MONTHS[months[pk].m - 1]} ${months[pk].y}`;
  const pkRight = X(pk) + colW - 2;
  const pkTop = BASE - heightOf(months[pk].n);
  const meta = `<text x="${W - PAD}" y="30" font-size="${SIZE.label}" ${fa(500)} fill="${t.fgMuted}" text-anchor="end"><tspan ${fa(600)} font-size="${SIZE.h3}" fill="${t.fg}">${num(J.allTime)}</tspan> contributions since ${esc(J.since)}</text>`;

  const body = `${frame(t, H, 'graph', 'Every month on record', meta)}
  ${rules}
  ${cols}
  ${text(Math.min(pkRight, W - PAD), pkTop - 10, peakLabel, { fill: t.fgMuted, anchor: 'end' })}`;
  return svg({
    w: W, h: H, body,
    title: `Every month on record since ${J.since}`,
    desc: `${J.allTime} contributions since ${J.since} as monthly columns; peak month ${months[pk].key} with ${months[pk].n}.`,
  });
}

/* --------------------------------------------------------------- skyline --- */

function skyline(t) {
  const wx = 14.5, wy = 2.6, dx = 6.2, dy = -3.6, HMAX = 46;
  const weeks = CONTRIB.weeks;
  const cols = weeks.length;
  const all = weeks.flat().map((d) => d.n);
  const peak = Math.max(1, ...all);
  const level = leveller(all);
  const rise = (n) => (n <= 0 ? 0 : 3 + Math.pow(n / peak, 0.6) * HMAX);

  const X0 = PAD + 2;
  // Origin of week 0, day 0: lowest Y0 that keeps the tallest bar 20 px under the header rule.
  let minTop = Infinity;
  weeks.forEach((week, c) => week.forEach((d) => { minTop = Math.min(minTop, c * wy + d.w * dy - rise(d.n)); }));
  const Y0 = 49 + 20 - minTop;
  const gridBottom = Y0 + (cols - 1) * wy + 8;
  const monthsY = gridBottom + 24;
  const statsTop = monthsY + 14;
  const H = Math.ceil(statsTop + 74);
  const px = (c, rr) => X0 + c * wx + rr * dx;
  const py = (c, rr) => Y0 + c * wy + rr * dy;
  const P = (x, y) => `${r(x)},${r(y)}`;

  const bars = [];
  for (let c = 0; c < cols; c++) for (let d = 0; d < 7; d++) {
    const n = weeks[c].find((x) => x.w === d)?.n ?? 0;
    bars.push({ c, d, n, y: py(c, d) });
  }
  bars.sort((a, b) => a.y - b.y || a.c - b.c);

  // Sides are the top colour with a black overlay: left 18 percent, right 32 percent.
  const shade = (pts, a) => `<polygon points="${pts}" fill="#000" fill-opacity="${a}"/>`;
  const out = bars.map(({ c, d, n }) => {
    const h = rise(n);
    const x0 = px(c, d), y0 = py(c, d), x1 = px(c + 1, d), y1 = py(c + 1, d);
    const x2 = px(c + 1, d + 1), y2 = py(c + 1, d + 1), x3 = px(c, d + 1), y3 = py(c, d + 1);
    if (!h) return `<polygon points="${P(x0, y0)} ${P(x1, y1)} ${P(x2, y2)} ${P(x3, y3)}" fill="${t.contrib[0]}"/>`;
    const fill = t.contrib[level(n)];
    const front = `${P(x0, y0)} ${P(x1, y1)} ${P(x1, y1 - h)} ${P(x0, y0 - h)}`;
    const side = `${P(x1, y1)} ${P(x2, y2)} ${P(x2, y2 - h)} ${P(x1, y1 - h)}`;
    const top = `${P(x0, y0 - h)} ${P(x1, y1 - h)} ${P(x2, y2 - h)} ${P(x3, y3 - h)}`;
    return `<polygon points="${front}" fill="${fill}"/>${shade(front, 0.18)}<polygon points="${side}" fill="${fill}"/>${shade(side, 0.32)}<polygon points="${top}" fill="${fill}"/>`;
  }).join('\n  ');

  let marks = '', lastM = -1, lastC = -99;
  weeks.forEach((week, c) => {
    const d = week[0]?.date;
    if (!d) return;
    const m = new Date(`${d}T00:00:00Z`).getUTCMonth();
    if (m === lastM) return;
    lastM = m;
    if (c < 1 || c - lastC < 4) return;
    lastC = c;
    marks += text(px(c, 0), monthsY, MONTHS[m], { fill: t.fgMuted });
  });

  const stats = [
    ['git-commit', 'Contributions', num(CONTRIB.total)],
    ['flame', 'Longest streak', days(CONTRIB.longest)],
    ['flame', 'Current streak', days(CONTRIB.current)],
    ['graph', 'Peak day', num(peak)],
  ];
  const cw = (W - PAD * 2) / 4;
  const statRow = stats.map(([ic, label, value], i) => {
    const x = PAD + i * cw;
    return `${icon(ic, x, statsTop + 8, 16, t.fgMuted)}${text(x + 24, statsTop + 21, label, { fill: t.fgMuted })}
  ${text(x, statsTop + 50, value, { size: SIZE.big, face: 600, fill: t.fg })}`;
  }).join('\n  ');

  const refreshed = `<text x="${W - PAD}" y="30" font-size="${SIZE.label}" ${fa(500)} fill="${t.fgMuted}" text-anchor="end">Refreshed ${esc(CONTRIB.generated ?? NA)}</text>`;
  const body = `${frame(t, H, 'git-commit', 'A year of contributions', refreshed)}
  ${out}
  ${marks}
  <line x1="1" y1="${r(statsTop - 6)}" x2="${W - 1}" y2="${r(statsTop - 6)}" stroke="${t.border}"/>
  ${statRow}`;
  return svg({
    w: W, h: H, body,
    title: 'Contribution skyline: the last twelve months in 3D',
    desc: stats.map(([, l, v]) => `${l.toUpperCase()}: ${v}`).join('. ') + '. Each day is an extruded bar on a dimetric grid; taller means more contributions.',
  });
}

/* ------------------------------------------------------------------ live --- */

function live(t) {
  const stale = new Set(FEED.stale ?? []);
  const a = FEED.activity, gh = FEED.github, site = FEED.site, post = latestPost();
  const MON = MONTHS;
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtTs = (iso) => {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return NA;
    return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} UTC`;
  };
  const monthYear = (raw) => {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? NA : `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  };

  const cells = [
    [
      { key: 'activity', ic: 'graph', label: 'Activity, 7 days', value: a ? String(a.total) : NA, spark: a?.daily },
      { key: 'activity', ic: 'flame', label: 'Current streak', value: days(FEED.streak), sub: FEED.total ? `${num(FEED.total)} in the last year` : '' },
      { key: 'github', ic: 'star', label: 'Stars earned', value: gh ? num(gh.stars) : NA, sub: 'own repos, no forks' },
      { key: 'github', ic: 'people', label: 'Followers', value: num(gh?.followers), sub: `${num(gh?.repos)} public repos` },
    ],
    [
      { key: 'activity', ic: 'flame', label: 'Longest streak', value: days(CONTRIB.longest), sub: 'this year' },
      { key: 'lastPush', ic: 'git-commit', label: 'Last push', value: FEED.lastPush ? FEED.lastPush.repo : NA, sub: FEED.lastPush ? fmtTs(FEED.lastPush.at) : '' },
      { key: 'latestPost', ic: 'book', label: 'Latest post', value: post ? monthYear(post.at) : NA, sub: post?.title ?? '' },
      { key: 'site', ic: 'globe', label: 'Portfolio', value: site ? (site.status === 200 ? 'Up' : String(site.status)) : NA, sub: site ? `${site.status}, ${site.ms} ms` : '', up: site?.status === 200 },
    ],
  ];

  const HEAD = 49, ROWH = 92, CW = W / 4, INNER = CW - 40;
  const level = leveller(a?.daily ?? []);
  let grid = '';
  cells.forEach((row, ry) => {
    const top = HEAD + ry * ROWH;
    row.forEach((c, i) => {
      const x = i * CW + PAD;
      const dim = stale.has(c.key) ? 0.55 : 1;
      let s = `<g opacity="${dim}">${icon(c.ic, x, top + 17, 16, t.fgMuted)}${text(x + 24, top + 30, c.label + (dim < 1 ? ' (cached)' : ''), { fill: t.fgMuted })}
    ${text(x, top + 60, fit(c.value, SIZE.display, 600, INNER), { size: SIZE.display, face: 600, fill: t.fg })}`;
      if (c.up) s += `<circle cx="${r(x + measure(c.value, SIZE.display, 600) + 12)}" cy="${top + 52}" r="4" fill="${t.success}"/>`;
      if (c.sub) s += text(x, top + 82, fit(c.sub, SIZE.label, 400, INNER), { size: SIZE.label, face: 400, fill: t.fgMuted });
      if (c.spark) {
        const bw = 10, gap = 4, mx = Math.max(1, ...c.spark);
        const x1 = x + INNER - (c.spark.length * (bw + gap) - gap);
        s += c.spark.map((n, k) => {
          const h = n ? Math.max(4, (n / mx) * 24) : 4;
          return `<rect x="${r(x1 + k * (bw + gap))}" y="${r(top + 62 - h)}" width="${bw}" height="${r(h)}" rx="2" fill="${t.contrib[level(n)]}"/>`;
        }).join('');
      }
      grid += s + '</g>\n  ';
    });
  });

  const langTop = HEAD + 2 * ROWH;
  let langBlock = '';
  if (gh?.languages?.length) {
    const total = gh.languages.reduce((n, l) => n + l.count, 0);
    const barY = langTop + 40, barW = W - PAD * 2;
    let cx = PAD, lx = PAD;
    const segs = [], legend = [];
    gh.languages.forEach((l) => {
      const w = (l.count / total) * barW;
      const color = LANG[l.name] ?? t.fgMuted;
      segs.push(`<rect x="${r(cx)}" y="${barY}" width="${r(w)}" height="8" fill="${color}"/><rect x="${r(cx + w - 2)}" y="${barY}" width="2" height="8" fill="${t.bg}"/>`);
      const name = l.name, pct = `${Math.round((l.count / total) * 100)}%`;
      legend.push(`<circle cx="${r(lx + 4)}" cy="${barY + 28}" r="4" fill="${color}"/>
  <text x="${r(lx + 14)}" y="${barY + 32}" font-size="${SIZE.label}" ${fa(500)} fill="${t.fgMuted}"><tspan ${fa(500)} fill="${t.fg}">${esc(name)}</tspan> ${pct}</text>`);
      lx += 14 + measure(name, SIZE.label, 500) + 4 + measure(pct, SIZE.label, 500) + 20;
      cx += w;
    });
    langBlock = `${text(PAD, langTop + 28, `Languages by repo${stale.has('github') ? ' (cached)' : ''}`, { fill: t.fgMuted })}
  <clipPath id="lc"><rect x="${PAD}" y="${barY}" width="${barW}" height="8" rx="4"/></clipPath>
  <g clip-path="url(#lc)">${segs.join('')}</g>
  ${legend.join('\n  ')}`;
  }
  const H = langTop + 100;

  // Hairlines: three verticals and two row dividers across the grid.
  const lines = [1, 2, 3].map((i) => `<line x1="${i * CW + 0.5}" y1="${HEAD + 8}" x2="${i * CW + 0.5}" y2="${HEAD + 2 * ROWH - 8}" stroke="${t.borderMuted}"/>`).join('')
    + [1, 2].map((i) => `<line x1="1" y1="${HEAD + i * ROWH + 0.5}" x2="${W - 1}" y2="${HEAD + i * ROWH + 0.5}" stroke="${t.border}"/>`).join('');

  const meta = `<text x="${W - PAD}" y="30" font-size="${SIZE.label}" ${fa(500)} fill="${t.fgMuted}" text-anchor="end">Refreshed ${esc(fmtTs(FEED.refreshedAt))}</text>`;
  // One slow loop: the header pulse icon breathes.
  const body = `${frame(t, H, 'pulse', 'Live', meta).replace(/(<g transform="translate\(24 16\)[^>]*>)/, '$1<animate attributeName="opacity" values="1;0.45;1" dur="4s" repeatCount="indefinite"/>')}
  ${lines}
  ${grid}${langBlock}`;
  const flat = cells.flat();
  return svg({
    w: W, h: H, body,
    title: 'Live dashboard',
    desc: flat.map((x) => `${x.label.toUpperCase()}: ${x.up !== undefined ? (x.up ? 'UP' : x.value) : x.value}`).join('. ') + `. Refreshed ${fmtTs(FEED.refreshedAt)}.`,
  });
}

for (const t of THEMES) {
  for (const [name, fn] of [['journey', journey], ['skyline', skyline], ['live', live]]) {
    console.log(write(`assets/v3/${name}-${t.name}.svg`, fn(t)));
  }
}
