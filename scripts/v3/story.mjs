/**
 * Story plates for profile v3: `now`, `work` and the five `link-*` buttons.
 * Run: node scripts/v3/story.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, SIZE, RADIUS, svg, icon, measure, fit, esc, r, write } from './primer.mjs';

const COPY = JSON.parse(readFileSync(join(ROOT, 'data', 'v3-copy.json'), 'utf8'));
const MARKS = JSON.parse(readFileSync(join(ROOT, 'data', 'simple-icons.json'), 'utf8')).icons;
const mark = (slug, x, y, px, fill) => {
  if (!MARKS[slug]) throw new Error(`no simple icon ${slug}`);
  return `<g transform="translate(${r(x)} ${r(y)}) scale(${px / 24})" fill="${fill}"><path d="${MARKS[slug].path}"/></g>`;
};

/* ---------- now: 860 x 240 ---------- */
function now(t) {
  const W = 860, H = 240;
  const gx = 24, gy = 28, pitch = 32; // 6 x 5 grid of 16 px icons, 16 px gaps
  const gridR = gx + 6 * pitch - 16, gridCx = gx + (6 * pitch - 16) / 2;
  const cardW = 196, cardH = 56, cardX = (W - cardW) / 2, cardY = 100 - cardH / 2;
  const mx = 776, models = ['anthropic', 'googlegemini', 'ollama'];
  const rowsY = models.map((_, i) => 100 + (i - (models.length - 1) / 2) * 44);
  const labelY = 206;
  let b = '';
  // grid
  for (let row = 0; row < 5; row++) for (let c = 0; c < 6; c++) b += icon('mortar-board', gx + c * pitch, gy + row * pitch, 16, t.fgMuted);
  const paths = [];
  const leftEnd = cardX, rightStart = cardX + cardW;
  for (let row = 0; row < 5; row++) {
    const y0 = gy + row * pitch + 8, y1 = 100 + (row - 2) * 10;
    const x0 = gridR + 8, m = (x0 + leftEnd) / 2;
    paths.push({ d: `M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${leftEnd} ${y1}`, begin: row * 0.45 });
  }
  models.forEach((_, i) => {
    const y0 = 100 + (i - 1.5) * 10, y1 = rowsY[i], x1 = mx - 12, m = (rightStart + x1) / 2;
    paths.push({ d: `M${rightStart} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}`, begin: 2.2 + i * 0.45 });
  });
  for (const p of paths) b += `<path d="${p.d}" fill="none" stroke="${t.border}" stroke-width="1"/>`;
  // gateway card
  b += `<rect x="${cardX + 0.5}" y="${cardY + 0.5}" width="${cardW - 1}" height="${cardH - 1}" rx="${RADIUS}" fill="${t.bg}" stroke="${t.border}"/>`;
  const label = COPY.now.gateway, lw = measure(label, SIZE.body, 600);
  const cw = 24 + 8 + lw, cx0 = cardX + (cardW - cw) / 2;
  b += icon('shield-check', cx0, 100 - 12, 24, t.accent);
  b += `<text x="${r(cx0 + 32)}" y="105" font-size="${SIZE.body}" font-weight="600" fill="${t.fg}">${esc(label)}</text>`;
  // model marks
  models.forEach((s, i) => { b += mark(s, mx, rowsY[i] - 12, 24, t.fgMuted); });
  // labels
  b += `<text x="${r(gridCx)}" y="${labelY}" text-anchor="middle" font-size="${SIZE.meta}" font-weight="500" fill="${t.fgMuted}">${esc(COPY.now.left)}</text>`;
  b += `<text x="${mx + 12}" y="${labelY}" text-anchor="middle" font-size="${SIZE.meta}" font-weight="500" fill="${t.fgMuted}">${esc(COPY.now.right)}</text>`;
  // one slow staggered loop: a dot per line, 4 s each
  const total = 4;
  for (const p of paths) {
    b += `<circle r="2" fill="${t.accent}" opacity="0"><animateMotion dur="${total}s" begin="${p.begin}s" repeatCount="indefinite" path="${p.d}" keyPoints="0;1;1" keyTimes="0;0.6;1" calcMode="linear"/>` +
      `<animate attributeName="opacity" dur="${total}s" begin="${p.begin}s" repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.08;0.52;0.6;1"/></circle>`;
  }
  return svg({
    w: W, h: H, body: b,
    title: 'What Anzal builds at GUS',
    desc: `A grid of 30 university icons connects through one AI gateway to ${models.length} model providers: Anthropic, Gemini and Ollama.`,
  });
}

/* ---------- work: 860 x 160 ---------- */
const NOW = { y: 2026, m: 12 + 5 / 30 }; // 2026-12-06 as month 12.17
const mi = (s) => { if (s === 'now') return (NOW.y - 2021) * 12 + NOW.m - 11; const [y, m] = s.split('-').map(Number); return (y - 2021) * 12 + m - 11; };
const ROLES = [
  ['DevDynamics', 'Software Development Intern', '2021-11', '2023-02'],
  ['BeA Brand', 'Software Development Intern', '2023-02', '2024-06'],
  ['Zomato', 'Software Development Engineer', '2024-06', '2025-10'],
  ['Kenverse', 'Senior Software Engineer, Team Lead', '2025-11', '2026-08'],
  ['Global University Systems', 'Lead Forward Deployed Engineer', '2026-08', 'now'],
];
function work(t) {
  const W = 860, H = 160, x0 = 24, x1 = 836, ty = 70, th = 8;
  const total = mi('now');
  const X = (mo) => x0 + (mo / total) * (x1 - x0);
  let b = '';
  const slots = []; // [x0, x1] taken per side
  const taken = { up: [], down: [] };
  ROLES.forEach(([co, role, s, e], i) => {
    const a = X(mi(s)) + (i ? 1 : 0), z = X(mi(e)) - (i < ROLES.length - 1 ? 1 : 0);
    const cur = e === 'now';
    b += `<rect x="${r(a)}" y="${ty}" width="${r(z - a)}" height="${th}" rx="4" fill="${cur ? t.accent : t.border}"/>`;
    const side = i % 2 === 0 ? 'up' : 'down';
    const cw = measure(co, SIZE.body, 600);
    let rl = role;
    const maxRole = side === 'up' && cur ? 260 : 300;
    rl = fit(role, SIZE.meta, 400, maxRole);
    const w = Math.max(cw, measure(rl, SIZE.meta, 400));
    let lx = a, anchor = 'start';
    if (lx + w > W - 24) { lx = z; anchor = 'end'; }
    const box = anchor === 'start' ? [lx, lx + w] : [lx - w, lx];
    for (const o of taken[side]) if (box[0] < o[1] + 16 && box[1] > o[0] - 16) throw new Error(`label collision ${co}`);
    taken[side].push(box);
    const cy = side === 'up' ? ty - 36 : ty + th + 40, ry = cy + 18;
    b += `<text x="${r(lx)}" y="${cy}" text-anchor="${anchor}" font-size="${SIZE.body}" font-weight="600" fill="${t.fg}">${esc(co)}</text>`;
    b += `<text x="${r(lx)}" y="${ry}" text-anchor="${anchor}" font-size="${SIZE.meta}" fill="${t.fgMuted}">${esc(rl)}</text>`;
    if (cur) {
      const px = z - 8, py = ty + th / 2;
      b += `<circle cx="${r(px)}" cy="${py}" r="3" fill="none" stroke="${t.bg}" stroke-width="1"><animate attributeName="r" values="2;7" dur="3.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.9;0" dur="3.5s" repeatCount="indefinite"/></circle>`;
      b += `<circle cx="${r(px)}" cy="${py}" r="2" fill="${t.bg}"/>`;
    }
  });
  // year ticks: Jan 2022 to Jan 2026, under the track
  for (let y = 2022; y <= 2026; y++) {
    const mo = (y - 2021) * 12 + 1 - 11, tx = X(mo);
    b += `<line x1="${r(tx)}" y1="${ty + th + 2}" x2="${r(tx)}" y2="${ty + th + 7}" stroke="${t.border}"/>`;
    b += `<text x="${r(tx + 4)}" y="${ty + th + 18}" font-size="${SIZE.meta}" fill="${t.fgMuted}">${y}</text>`;
  }
  return svg({
    w: W, h: H, body: b,
    title: 'Work history',
    desc: 'A timeline from November 2021 to now across five roles: DevDynamics, BeA Brand, Zomato, Kenverse and Global University Systems, where he is Lead Forward Deployed Engineer.',
  });
}

/* ---------- link buttons: auto x 32 ---------- */
const LINKS = {
  site: (t) => ({ label: COPY.links.site, draw: (x, y) => icon('globe', x, y, 16, t.fgMuted) }),
  writing: (t) => ({ label: COPY.links.writing, draw: (x, y) => icon('book', x, y, 16, t.fgMuted) }),
  x: (t) => ({ label: COPY.links.x, draw: (x, y) => mark('x', x, y, 16, t.fgMuted) }),
  linkedin: (t) => ({
    label: COPY.links.linkedin,
    draw: (x, y) => `<rect x="${x}" y="${y}" width="16" height="16" rx="3" fill="${t.fgMuted}"/><text x="${x + 8}" y="${y + 12.2}" text-anchor="middle" font-size="11" font-weight="600" fill="${t.bgMuted}">in</text>`,
  }),
  email: (t) => ({ label: COPY.links.email, draw: (x, y) => icon('mail', x, y, 16, t.fgMuted) }),
};
function link(name, t) {
  const { label, draw } = LINKS[name](t);
  const lw = measure(label, SIZE.body, 500), W = Math.ceil(12 + 16 + 8 + lw + 12), H = 32;
  const body = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${RADIUS}" fill="${t.bgMuted}" stroke="${t.border}"/>` +
    draw(12, 8) + `<text x="36" y="20.5" font-size="${SIZE.body}" font-weight="500" fill="${t.fg}">${esc(label)}</text>`;
  return svg({ w: W, h: H, body, title: label, desc: `A button linking to ${label}.` });
}

for (const t of THEMES) {
  write(`assets/v3/now-${t.name}.svg`, now(t));
  write(`assets/v3/work-${t.name}.svg`, work(t));
  for (const n of Object.keys(LINKS)) write(`assets/v3/link-${n}-${t.name}.svg`, link(n, t));
}
console.log('story plates written');
