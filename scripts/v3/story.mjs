/**
 * Story plates for profile v3: `career` and the five `link-*` buttons.
 * Run: node scripts/v3/story.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, THEMES, SIZE, RADIUS, PX, WIDE, tiersFor, tierCss, svg, icon, measure, fit, fa, esc, r, write } from './primer.mjs';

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
    if (cur && measure(n, size, face, { tnum: true }) > max) { out.push(cur); cur = w; } else cur = n;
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
  while (words.length > 1 && measure(words.join(' ') + '…', size, face, { tnum: true }) > max) words.pop();
  out[cap - 1] = words.join(' ').replace(/[,.;:\s]+$/, '') + '…';
  return out;
}

function span(from, to) {
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to === 'now' ? [2026, 12] : to.split('-').map(Number);
  const mo = Math.max(1, (y2 - y1) * 12 + m2 - m1);
  const y = Math.floor(mo / 12), m = mo % 12;
  return [y ? `${y} yr` : '', m ? `${m} mo` : ''].filter(Boolean).join(' ');
}
const initials = (s) => { const w = s.split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map((x) => x[0]).join('').slice(0, 3) : s.slice(0, 2)).toUpperCase(); };

function career(t) {
  const W = 860, RX = 28, CX = 60, CW = W - 8 - CX, PADC = 20, GAP = 16, TOP = 8;
  const roles = COPY.career; // newest first
  const inner = CW - 2 * PADC;
  const gid = `g-${t.name}`, clip = (i) => `c${i}-${t.name}`;
  let defs = '', cards = '', rail = '';
  const nodes = [];
  let y = TOP;
  roles.forEach((R, i) => {
    const cur = R.to === 'now', x0 = CX + PADC, y0 = y + PADC;
    const dur = span(R.from, R.to), dates = `${when(R.from)} to ${when(R.to)}`;
    const durW = measure(dur, 12, 500, { tnum: true }) + 20;
    const about = wrapLines(R.about, 14, 400, inner);
    const pts = R.points.slice(0, 2).map((p) => wrapLines(p, 14, 400, inner - 24));
    let b = '';
    // header
    const tint = cur ? t.accent : t.fg3;
    b += `<rect x="${x0}" y="${y0}" width="40" height="40" rx="10" fill="${tint}" fill-opacity="${cur ? 0.18 : 0.14}" stroke="${tint}" stroke-opacity=".35"/>`;
    b += `<text x="${x0 + 20}" y="${y0 + 25}" text-anchor="middle" font-size="${initials(R.company).length > 2 ? 13 : 15}" ${fa(600)} fill="${cur ? t.accent : t.fg2}">${esc(initials(R.company))}</text>`;
    b += `<text x="${x0 + 52}" y="${y0 + 17}" font-size="18" ${fa(600)} fill="${t.fg}">${esc(fit(R.company, 18, 600, inner - 52 - 130))}</text>`;
    b += `<text x="${x0 + 52}" y="${y0 + 36}" font-size="14" ${fa(500)} fill="${t.fg2}">${esc(R.role)}</text>`;
    const rx = x0 + inner;
    b += `<text x="${rx}" y="${y0 + 13}" text-anchor="end" font-size="13" ${fa(500)} fill="${t.fg3}">${esc(dates)}</text>`;
    b += `<rect x="${r(rx - durW + 0.5)}" y="${y0 + 20.5}" width="${r(durW - 1)}" height="19" rx="9.5" fill="${t.raise2}" stroke="${t.line}"/>`;
    b += `<text x="${r(rx - durW / 2)}" y="${y0 + 34}" text-anchor="middle" font-size="12" ${fa(500)} fill="${t.fg2}">${esc(dur)}</text>`;
    // about
    let ty = y0 + 40 + 28;
    for (const l of about) { b += `<text x="${x0}" y="${ty}" font-size="14" ${fa(400)} fill="${t.fg2}">${esc(l)}</text>`; ty += 21; }
    // points
    ty += 12;
    pts.forEach((ls, k) => {
      if (k) ty += 8;
      b += icon('check-circle-fill', x0, ty - 12.5, 16, t.accent);
      for (const l of ls) { b += `<text x="${x0 + 24}" y="${ty}" font-size="14" ${fa(400)} fill="${t.fg}">${esc(l)}</text>`; ty += 21; }
    });
    // tags
    const tagTop = ty - 21 + 12 + 12;
    let tx = x0;
    for (const g of R.tags.slice(0, 4)) {
      const pw = measure(g, 12, 500) + 24;
      b += `<rect x="${r(tx + 0.5)}" y="${tagTop + 0.5}" width="${r(pw - 1)}" height="23" rx="10" fill="${t.raise2}" stroke="${t.line}"/>`;
      b += `<text x="${r(tx + pw / 2)}" y="${tagTop + 16}" text-anchor="middle" font-size="12" ${fa(500)} fill="${t.fg2}">${esc(g)}</text>`;
      tx += pw + 8;
    }
    const ch = tagTop + 24 + PADC - y;
    defs += `<clipPath id="${clip(i)}"><rect x="${CX}" y="${y}" width="${CW}" height="${ch}" rx="${RADIUS}"/></clipPath>`;
    cards += `<rect x="${CX + 0.5}" y="${y + 0.5}" width="${CW - 1}" height="${ch - 1}" rx="${RADIUS}" fill="${t.raise}" stroke="${t.line}"/>`;
    if (cur) cards += `<rect x="${CX}" y="${y}" width="2" height="${ch}" fill="${t.accent}" clip-path="url(#${clip(i)})"/>`;
    cards += b;
    nodes.push({ cy: y0 + 20, cur });
    y += ch + GAP;
  });
  const H = Math.ceil(y - GAP + TOP);
  defs += `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${nodes[0].cy - 7}"><stop offset="0" stop-color="${t.line2}" stop-opacity="0"/><stop offset="1" stop-color="${t.accent}"/></linearGradient>`;
  rail += `<line x1="${RX}" y1="0" x2="${RX}" y2="${nodes[0].cy - 7}" stroke="url(#${gid})" stroke-width="2"/>`;
  nodes.forEach((nd, i) => {
    if (i) rail += `<line x1="${RX}" y1="${nodes[i - 1].cy + 7}" x2="${RX}" y2="${nd.cy - 7}" stroke="${t.line2}" stroke-width="2"/>`;
  });
  nodes.forEach((nd) => {
    if (nd.cur) {
      rail += `<circle cx="${RX}" cy="${nd.cy}" r="6" fill="${t.accent}" opacity="0"><animate attributeName="r" values="6;14" dur="4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".3;0" dur="4s" repeatCount="indefinite"/></circle>`;
      rail += `<circle cx="${RX}" cy="${nd.cy}" r="6" fill="${t.accent}"/>`;
    } else rail += `<circle cx="${RX}" cy="${nd.cy}" r="5" fill="${t.base}" stroke="${t.fg3}" stroke-width="1.5"/>`;
    rail += `<line x1="${RX + 8}" y1="${nd.cy}" x2="${CX}" y2="${nd.cy}" stroke="${t.line2}" stroke-width="1.5"/>`;
  });
  const list = roles.map((R) => `${R.role} at ${R.company}, ${when(R.from)} to ${when(R.to)}`).join('; ');
  // narrower tiers: same roles, same height, type on the shared px scale
  let tdefs = '', tbody = '';
  for (const tier of tiersFor(W, WIDE).slice(1)) {
    const o = careerTier(t, tier, H, roles);
    tdefs += o.defs; tbody += `<g class="t-${tier.name}"><g transform="scale(${tier.k})">${o.body}</g></g>`;
  }
  return svg({ w: W, h: H, body: `${tierCss(WIDE)}<defs>${defs}${tdefs}</defs><g class="t-L">${rail}${cards}</g>${tbody}`, title: 'Career', desc: `Career timeline, newest first from top to bottom: ${list}.` });
}

/** One narrower career tier, drawn in rendered px (the caller scales by tier.k). Four equal cards fill the
 *  full height; each card's content is centred in it. XS: three lines. S: badge, three lines with duration.
 *  M: badge, dates and duration, one result line, tags. */
function careerTier(t, tier, H, roles) {
  const N = tier.layout, Wp = 860 / tier.k, Hp = H / tier.k;
  const C = { M: { rx: 14, cx: 34, top: 4, gap: 10, rad: 6, pad: 14 }, S: { rx: 11, cx: 28, top: 4, gap: 8, rad: 6, pad: 12 }, XS: { rx: 8, cx: 22, top: 3, gap: 8, rad: 5, pad: 10 } }[N];
  const cw = Wp - 2 - C.cx, ch = (Hp - 2 * C.top - 3 * C.gap) / 4;
  const gid = `g-${t.name}-${tier.name}`;
  let defs = '', cards = '', rail = '';
  const T = (x, y, size, face, fill, text, extra = '') => `<text x="${r(x)}" y="${r(y)}" font-size="${size}" ${fa(face)} fill="${fill}" ${extra}>${esc(text)}</text>`;
  const nodes = [];
  roles.forEach((R, i) => {
    const cur = R.to === 'now', y = C.top + i * (ch + C.gap), x0 = C.cx + C.pad, xr = C.cx + cw - C.pad;
    const dur = span(R.from, R.to), dates = `${when(R.from)} to ${when(R.to)}`;
    const tint = cur ? t.accent : t.fg3;
    const id = `c${i}-${t.name}-${tier.name}`;
    defs += `<clipPath id="${id}"><rect x="${C.cx}" y="${r(y)}" width="${r(cw)}" height="${r(ch)}" rx="${C.rad}"/></clipPath>`;
    cards += `<rect x="${C.cx + 0.5}" y="${r(y + 0.5)}" width="${r(cw - 1)}" height="${r(ch - 1)}" rx="${C.rad}" fill="${t.raise}" stroke="${t.line}"/>`;
    if (cur) cards += `<rect x="${C.cx}" y="${r(y)}" width="2" height="${r(ch)}" fill="${t.accent}" clip-path="url(#${id})"/>`;
    let cy, tx = x0;
    const badge = (size, by) => {
      const f = initials(R.company).length > 2 ? 12 : 13;
      cards += `<rect x="${x0}" y="${r(by)}" width="${size}" height="${size}" rx="${size > 32 ? 9 : 8}" fill="${tint}" fill-opacity="${cur ? 0.18 : 0.14}" stroke="${tint}" stroke-opacity=".35"/>`;
      cards += T(x0 + size / 2, by + size / 2 + f * 0.36, f, 600, cur ? t.accent : t.fg2, initials(R.company), 'text-anchor="middle"');
    };
    if (N === 'M') {
      // stack: header 36, about (up to 2 lines), result lines, tags; richest set that leaves 10 px padding, centred
      const aw = xr - x0, aboutL = wrapCap(R.about, PX.body, 400, aw, 2);
      const plan = (nAbout, nRes) => {
        let c = 36; const o = { ab: [], res: [] };
        if (nAbout) { c += 8; o.ab = nAbout; o.abY = c + 11; c += 16 * nAbout.length; }
        for (let i = 0; i < nRes; i++) { c += 6; o.res.push(c + 14); c += 20; }
        c += 8; o.gy = c; o.bh = c + 21; return o;
      };
      let pl = [plan(aboutL, 2), plan(aboutL, 1), plan(null, 1)].find((o) => o.bh <= ch - 20) ?? plan(null, 1);
      const y0 = y + (ch - pl.bh) / 2;
      badge(36, y0); tx = x0 + 36 + 12;
      cards += T(tx, y0 + 14, PX.title, 600, t.fg, R.company);
      cards += T(tx, y0 + 32, PX.body, 500, t.fg2, R.role);
      const durW = measure(dur, PX.meta, 500, { tnum: true }) + 16;
      cards += T(xr, y0 + 12, PX.meta, 500, cur ? t.accent : t.fg3, dates, 'text-anchor="end"');
      cards += `<rect x="${r(xr - durW + 0.5)}" y="${r(y0 + 19.5)}" width="${r(durW - 1)}" height="18" rx="9" fill="${t.raise2}" stroke="${t.line}"/>`;
      cards += T(xr - durW / 2, y0 + 32.6, PX.meta, 500, t.fg2, dur, 'text-anchor="middle"');
      pl.ab.forEach((l, i) => { cards += T(x0, y0 + pl.abY + i * 16, PX.body, 400, t.fg2, l); });
      pl.res.forEach((py0, i) => {
        const py = y0 + py0;
        cards += icon('check-circle-fill', x0, py - 11.5, 14, t.accent);
        cards += T(x0 + 22, py, PX.body, 400, t.fg, wrapCap(R.points[i], PX.body, 400, xr - x0 - 22, 1)[0]);
      });
      let gx = x0; const gy = y0 + pl.gy;
      for (const g of R.tags.slice(0, 4)) {
        const pw = measure(g, PX.meta, 500) + 20;
        if (gx + pw > xr + 0.5) break;
        cards += `<rect x="${r(gx + 0.5)}" y="${r(gy + 0.5)}" width="${r(pw - 1)}" height="21" rx="10.5" fill="${t.raise2}" stroke="${t.line}"/>`;
        cards += T(gx + pw / 2, gy + 14.8, PX.meta, 500, t.fg2, g, 'text-anchor="middle"');
        gx += pw + 6;
      }
      cy = y0 + 18;
    } else {
      // three lines centred: cap top of line 1 to descender of line 3
      const lh = [0, 18, 35], bh = 10.5 + 35 + 3, b1 = y + (ch - bh) / 2 + 10.5;
      if (N === 'S') { badge(36, y + (ch - 36) / 2); tx = x0 + 36 + 12; }
      const mw = xr - tx;
      cards += T(tx, b1, PX.title, 600, t.fg, fit(R.company, PX.title, 600, mw));
      cards += T(tx, b1 + lh[1], PX.body, 500, t.fg2, fit(R.role, PX.body, 500, mw));
      cards += T(tx, b1 + lh[2], PX.meta, 500, cur ? t.accent : t.fg3, N === 'S' ? `${dates}  ·  ${dur}` : dates);
      cy = y + ch / 2;
    }
    nodes.push({ cy, cur });
  });
  const nr = N === 'M' ? 6 : 5;
  defs += `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${r(nodes[0].cy - nr - 1)}"><stop offset="0" stop-color="${t.line2}" stop-opacity="0"/><stop offset="1" stop-color="${t.accent}"/></linearGradient>`;
  rail += `<line x1="${C.rx}" y1="0" x2="${C.rx}" y2="${r(nodes[0].cy - nr - 1)}" stroke="url(#${gid})" stroke-width="1.5"/>`;
  nodes.forEach((nd, i) => {
    if (i) rail += `<line x1="${C.rx}" y1="${r(nodes[i - 1].cy + nr + 1)}" x2="${C.rx}" y2="${r(nd.cy - nr - 1)}" stroke="${t.line2}" stroke-width="1.5"/>`;
  });
  nodes.forEach((nd) => {
    if (nd.cur) {
      rail += `<circle cx="${C.rx}" cy="${r(nd.cy)}" r="${nr}" fill="${t.accent}" opacity="0"><animate attributeName="r" values="${nr};${nr * 2.2}" dur="4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".3;0" dur="4s" repeatCount="indefinite"/></circle>`;
      rail += `<circle cx="${C.rx}" cy="${r(nd.cy)}" r="${nr}" fill="${t.accent}"/>`;
    } else rail += `<circle cx="${C.rx}" cy="${r(nd.cy)}" r="${nr - 1}" fill="${t.base}" stroke="${t.fg3}" stroke-width="1.5"/>`;
    rail += `<line x1="${C.rx + nr + 2}" y1="${r(nd.cy)}" x2="${C.cx}" y2="${r(nd.cy)}" stroke="${t.line2}" stroke-width="1.25"/>`;
  });
  return { defs, body: rail + cards };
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
