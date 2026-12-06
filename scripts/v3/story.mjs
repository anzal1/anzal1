/**
 * Story plates for profile v3: `career` and the five `link-*` buttons.
 * Run: node scripts/v3/story.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, SIZE, RADIUS, svg, icon, measure, fit, fa, esc, r, write } from './primer.mjs';

const COPY = JSON.parse(readFileSync(join(ROOT, 'data', 'v3-copy.json'), 'utf8'));
const MARKS = JSON.parse(readFileSync(join(ROOT, 'data', 'simple-icons.json'), 'utf8')).icons;
const mark = (slug, x, y, px, fill) => {
  if (!MARKS[slug]) throw new Error(`no simple icon ${slug}`);
  return `<g transform="translate(${r(x)} ${r(y)}) scale(${px / 24})" fill="${fill}"><path d="${MARKS[slug].path}"/></g>`;
};

/* ---------- career: 860 x auto ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (s) => { if (s === 'now') return 'now'; const [y, m] = s.split('-').map(Number); return `${MON[m - 1]} ${y}`; };

/** Greedy wrap by measured width. */
function wrapLines(text, size, face, max) {
  const out = []; let cur = '';
  for (const w of text.split(/\s+/)) {
    const n = cur ? `${cur} ${w}` : w;
    if (cur && measure(n, size, face) > max) { out.push(cur); cur = w; } else cur = n;
  }
  if (cur) out.push(cur);
  return out;
}

/** Wrap to `max` px, at most `cap` lines; the last line ends in an ellipsis at a word boundary when text is cut. */
function wrapCap(text, size, face, max, cap) {
  const ls = wrapLines(text, size, face, max);
  if (ls.length <= cap) return ls;
  const out = ls.slice(0, cap);
  const words = out[cap - 1].split(' ');
  while (words.length > 1 && measure(words.join(' ') + '…', size, face) > max) words.pop();
  out[cap - 1] = words.join(' ').replace(/[,.;:\s]+$/, '') + '…';
  return out;
}

function career(t) {
  const W = 860, PAD = 8, TRACK_Y = 12, TOP = 32, GUT = 28;
  const roles = [...COPY.career].reverse(); // oldest on the left
  const n = roles.length;
  // columns share the width by what their headings need, so no company or role name has to wrap
  const need = roles.map((R) => Math.max(measure(R.company, SIZE.emph, 600), measure(R.role, SIZE.label, 500) * 0.8, 150));
  const sum = need.reduce((a, c) => a + c, 0), spare = W - 2 * PAD - n * GUT;
  const cw = need.map((v) => spare * v / sum + GUT); // column widths including gutter
  const edge = cw.reduce((a, c, i) => (a.push(i ? a[i - 1] + cw[i - 1] : PAD), a), []); // column left edges
  const xs = edge.map((e, i) => e + (i ? GUT / 2 : 0));
  const tws = cw.map((c) => c - GUT);
  const cx = (i) => xs[i] + 5;
  let b = '';
  // track: past segments in line2, the segment into the current role fades from line2 to accent
  const gid = `g-${t.name}`;
  b += `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${r(cx(n - 2) + 6)}" y1="0" x2="${r(cx(n - 1) - 6)}" y2="0"><stop offset="0" stop-color="${t.line2}"/><stop offset="1" stop-color="${t.accent}"/></linearGradient></defs>`;
  for (let i = 1; i < n; i++) {
    const last = i === n - 1;
    b += `<line x1="${r(cx(i - 1) + 6)}" y1="${TRACK_Y}" x2="${r(cx(i) - 6)}" y2="${TRACK_Y}" stroke="${last ? `url(#${gid})` : t.line2}" stroke-width="2" stroke-linecap="round"/>`;
  }
  // header height per column (company lines, role lines), so the points share one top line
  const headEnd = roles.map((R, i) => 2 + wrapCap(R.company, SIZE.emph, 600, tws[i], 2).length * 20 + wrapCap(R.role, SIZE.label, 500, tws[i], 2).length * 17 + 1);
  const datesY = TOP + 16 + Math.max(...headEnd), pointsTop = datesY + 24;
  let H = 0;
  roles.forEach((R, i) => {
    const cur = R.to === 'now', x = xs[i];
    if (cur) {
      b += `<circle cx="${r(cx(i))}" cy="${TRACK_Y}" r="6" fill="${t.accent}" opacity="0"><animate attributeName="r" values="6;13" dur="4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".3;0" dur="4s" repeatCount="indefinite"/></circle>`;
      b += `<circle cx="${r(cx(i))}" cy="${TRACK_Y}" r="6" fill="${t.accent}"/>`;
    } else {
      b += `<circle cx="${r(cx(i))}" cy="${TRACK_Y}" r="5" fill="none" stroke="${t.fg3}" stroke-width="1.5"/>`;
    }
    let y = TOP + 16;
    for (const line of wrapCap(R.company, SIZE.emph, 600, tws[i], 2)) { b += `<text x="${r(x)}" y="${y}" font-size="${SIZE.emph}" ${fa(600)} fill="${t.fg}">${esc(line)}</text>`; y += 20; }
    y += 2;
    for (const line of wrapCap(R.role, SIZE.label, 500, tws[i], 2)) { b += `<text x="${r(x)}" y="${y}" font-size="${SIZE.label}" ${fa(500)} fill="${t.fg2}">${esc(line)}</text>`; y += 17; }
    y += 1;
    b += `<text x="${r(x)}" y="${y}" font-size="12" ${fa(500)} fill="${t.fg3}">${esc(`${when(R.from)} to ${when(R.to)}`)}</text>`;
    y = pointsTop;
    R.points.slice(0, 2).forEach((p, k) => {
      if (k) y += 8;
      for (const line of wrapCap(p, SIZE.label, 400, tws[i], 3)) { b += `<text x="${r(x)}" y="${y}" font-size="${SIZE.label}" ${fa(400)} fill="${t.fg2}">${esc(line)}</text>`; y += 18; }
    });
    H = Math.max(H, y);
  });
  H = Math.ceil(H - 2);
  for (let i = 1; i < n; i++) {
    const hx = r(edge[i]);
    b += `<line x1="${hx}" y1="${TOP}" x2="${hx}" y2="${H}" stroke="${t.line}"/>`;
  }
  const list = roles.map((R) => `${R.role} at ${R.company}, ${when(R.from)} to ${when(R.to)}`).join('; ');
  return svg({ w: W, h: H, body: b, title: 'Career', desc: `Career journey, oldest to newest from left to right: ${list}.` });
}

/* ---------- link buttons: auto x 32 ---------- */
const LINKS = {
  site: (t) => ({ label: COPY.links.site, draw: (x, y) => icon('globe', x, y, 16, t.fgMuted) }),
  writing: (t) => ({ label: COPY.links.writing, draw: (x, y) => icon('book', x, y, 16, t.fgMuted) }),
  x: (t) => ({ label: COPY.links.x, draw: (x, y) => mark('x', x, y, 16, t.fgMuted) }),
  linkedin: (t) => ({
    label: COPY.links.linkedin,
    draw: (x, y) => `<rect x="${x}" y="${y}" width="16" height="16" rx="3" fill="${t.fgMuted}"/><text x="${x + 8}" y="${y + 12.2}" text-anchor="middle" font-size="12" ${fa(600)} fill="${t.bgMuted}">in</text>`,
  }),
  email: (t) => ({ label: COPY.links.email, draw: (x, y) => icon('mail', x, y, 16, t.fgMuted) }),
};
function link(name, t) {
  const { label, draw } = LINKS[name](t);
  const lw = measure(label, SIZE.label, 500), W = Math.ceil(12 + 16 + 8 + lw + 12), H = 32;
  const body = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}" fill="${t.bgMuted}" stroke="${t.border}"/>` +
    draw(12, 8) + `<text x="36" y="20" font-size="${SIZE.label}" ${fa(500)} fill="${t.fg}">${esc(label)}</text>`;
  return svg({ w: W, h: H, body, title: label, desc: `A button linking to ${label}.` });
}

for (const t of THEMES) {
  write(`assets/v3/career-${t.name}.svg`, career(t));
  for (const n of Object.keys(LINKS)) write(`assets/v3/link-${n}-${t.name}.svg`, link(n, t));
}
console.log('story plates written');
