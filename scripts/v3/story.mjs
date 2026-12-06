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

function career(t) {
  const W = 860, RAIL = 8, X = 40, TX = 58, LH = 22, PGAP = 8, RGAP = 24;
  const roles = COPY.career;
  let b = '', y = 4, firstY = 0, lastY = 0;
  const nodes = [];
  roles.forEach((R, i) => {
    const cur = R.to === 'now';
    const top = y;
    const cy = top + 14;
    if (i === 0) firstY = cy;
    lastY = cy;
    const period = `${when(R.from)} to ${when(R.to)}`;
    b += `<text x="${X}" y="${top + 20}" font-size="${SIZE.h3}" ${fa(600)} fill="${t.fg}">${esc(R.company)}</text>`;
    b += `<text x="${W}" y="${top + 19}" text-anchor="end" font-size="${SIZE.label}" ${fa(500)} fill="${t.fg3}">${esc(period)}</text>`;
    b += `<text x="${X}" y="${top + 42}" font-size="${SIZE.text}" ${fa(500)} fill="${t.fg2}">${esc(R.role)}</text>`;
    let by = top + 42 + 28;
    R.points.forEach((p, k) => {
      if (k) by += LH + PGAP;
      const ls = wrapLines(p, SIZE.text, 400, W - TX);
      ls.forEach((line, j) => {
        if (j === 0) b += `<rect x="${X}" y="${by - 6}" width="10" height="2" rx="1" fill="${t.accent}"/>`;
        b += `<text x="${TX}" y="${by}" font-size="${SIZE.text}" ${fa(400)} fill="${t.fg2}">${esc(line)}</text>`;
        if (j < ls.length - 1) by += LH;
      });
    });
    nodes.push({ cy, cur });
    y = by + 8;
    if (i < roles.length - 1) {
      b += `<line x1="${X}" y1="${y + 12.5}" x2="${W}" y2="${y + 12.5}" stroke="${t.line}"/>`;
      y += RGAP + 1;
    }
  });
  const H = Math.ceil(y + 4);
  let rail = '';
  nodes.forEach((n, i) => { if (i) rail += `<line x1="${RAIL}" y1="${nodes[i - 1].cy + 10}" x2="${RAIL}" y2="${n.cy - 10}" stroke="${t.accent}" stroke-opacity=".55" stroke-width="2"/>`; });
  for (const n of nodes) {
    if (n.cur) rail += `<circle cx="${RAIL}" cy="${n.cy}" r="7" fill="${t.accent}" opacity="0"><animate attributeName="r" values="7;12" dur="4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".35;0" dur="4s" repeatCount="indefinite"/></circle>`;
    rail += n.cur
      ? `<circle cx="${RAIL}" cy="${n.cy}" r="7" fill="${t.accent}"/>`
      : `<circle cx="${RAIL}" cy="${n.cy}" r="6" fill="none" stroke="${t.accent}" stroke-width="2"/>`;
  }
  const list = roles.map((R) => `${R.role} at ${R.company}`).join('; ');
  return svg({ w: W, h: H, body: rail + b, title: 'Career', desc: `Career, newest first: ${list}.` });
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
