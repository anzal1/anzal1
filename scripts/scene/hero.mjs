/**
 * Hero v3: the lake at a finer grid (2 px cells, 430 x 150), Rose Pine light.
 *
 *   node scripts/scene/hero.mjs                         writes assets/v3/hero-{light,dark}.svg
 *   AT=night OUT=/some/dir node scripts/scene/hero.mjs  writes frames frozen at open|golden|dusk|night|dawn|noon
 *   OFFSET=30 OUT=...                                   frozen 30 s into the loop
 *
 * Rules carried over from build.mjs: whole-cell paths only (glow blooms are the
 * one off-grid thing), CSS animation of fill, opacity and transform only, moving
 * sprites step on the grid, no script, nothing external, reduced motion freezes
 * on the opening frame. New here: Bayer 4x4 dithering between sky bands, seven
 * hill and tree planes with haze, a reflected world broken by shimmer lines,
 * and a redrawn Mimi seen from behind.
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);

const CW = 2, GW = 430, GH = 150, W = GW * CW, H = GH * CW;
const DUR = 90;             // seconds per day
const N = 76;               // samples per day for keyed tracks
const NM = 100;             // samples for moving things (finer so steps stay small)
const START_OF = { light: 0.51, dark: 0.635 };   // light opens at golden hour, dark at dusk
let START = 0.51, OFFSET = 0;
const WARP = 0.55;
const warp = (f) => f - WARP * Math.sin(2 * Math.PI * f) / (2 * Math.PI);
const unwarp = (g) => { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (warp(m) < g) a = m; else b = m; } return (a + b) / 2; };
const LAKE = 92;            // first lake row
const r2 = (n) => Math.round(n * 100) / 100;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod1 = (t) => ((t % 1) + 1) % 1;

/* ------------------------------------------------------------ colour ---- */
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lin = (v) => Math.pow(v / 255, 2.2), unlin = (v) => 255 * Math.pow(Math.max(0, v), 1 / 2.2);
function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((v, i) => unlin(lin(v) + (lin(B[i]) - lin(v)) * t))); }
function mul(a, b) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((v, i) => unlin(lin(v) * lin(B[i])))); }

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/* Bayer 4x4, the ordered dither every good pixel artist reaches for */
const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const bay = (x, y) => (B4[y & 3][x & 3] + 0.5) / 16;

/* ---------------------------------------------------------- the day ---- */
/* Rose Pine. Night: base, overlay, iris and foam moonlight. Dusk: rose, gold,
   love and iris. Dawn: rose and gold over the Dawn surface tones. Noon: Dawn. */
const PAL = {
  night:     { sky: ['#0f0d19', '#161422', '#1f1d33', '#292542', '#35305a', '#443e6e'], amb: '#5f5d84', mist: '#4a4668', mistA: 0.22, stars: 1, deep: '#0c0b14', cloud: '#1c1a2c', cloudLit: '#4a4670', shim: '#9ccfd8', skyRim: '#9ccfd8' },
  predawn:   { sky: ['#191724', '#252136', '#3a3150', '#62496e', '#a2687e', '#e6a08f'], amb: '#7b6486', mist: '#8a6e86', mistA: 0.5, stars: 0.4, deep: '#0e0c15', cloud: '#2f2a42', cloudLit: '#c47a84', shim: '#ebbcba', skyRim: '#c9a0c4' },
  dawn:      { sky: ['#5f5a8c', '#8f7fb0', '#c79bb1', '#ebbcba', '#f6c177', '#fbe3bf'], amb: '#e6c1b6', mist: '#f2d4c8', mistA: 0.7, stars: 0, deep: '#1e1a2c', cloud: '#a98aa6', cloudLit: '#ffd0a4', shim: '#fff2dc', skyRim: '#f6d2b2' },
  morning:   { sky: ['#7aa2b8', '#a1c2cc', '#c9dcd8', '#f2e9e1', '#fbe9cf', '#fffaf3'], amb: '#f4e8d8', mist: '#f2ece2', mistA: 0.3, stars: 0, deep: '#2a4c5a', cloud: '#ece8e8', cloudLit: '#fffaf3', shim: '#ffffff', skyRim: '#fff0dc' },
  noon:      { sky: ['#5f9fb6', '#7fb4c4', '#a4cdd2', '#c9e0dc', '#e4ece4', '#faf4ed'], amb: '#fffaf0', mist: '#eef4f4', mistA: 0.08, stars: 0, deep: '#1f4a5a', cloud: '#f6f6f4', cloudLit: '#ffffff', shim: '#ffffff', skyRim: '#f2f8f8' },
  afternoon: { sky: ['#6c9cb4', '#8fb4c0', '#bccbc8', '#e8dcc8', '#f6dcb4', '#fdecd0'], amb: '#fbe6c8', mist: '#f4e6d0', mistA: 0.1, stars: 0, deep: '#26465a', cloud: '#f3e8da', cloudLit: '#fff0d6', shim: '#fff0d6', skyRim: '#f8e8d2' },
  golden:    { sky: ['#5e5e92', '#8c7aa4', '#cc92a6', '#ebbcba', '#f6c177', '#f9d89c'], amb: '#f6c08a', mist: '#f2c498', mistA: 0.26, stars: 0, deep: '#2a2036', cloud: '#b88aa0', cloudLit: '#ffbe78', shim: '#ffd89a', skyRim: '#f8c690' },
  sunset:    { sky: ['#2f2a52', '#5a3f6e', '#9a5780', '#eb6f92', '#f08a76', '#f6c177'], amb: '#c27a78', mist: '#d48a82', mistA: 0.3, stars: 0.05, deep: '#1c1424', cloud: '#7a4c70', cloudLit: '#f4897a', shim: '#f6b68a', skyRim: '#eb8a8a' },
  dusk:      { sky: ['#191724', '#241f3c', '#3f2f56', '#6e4272', '#b0537a', '#d7827e'], amb: '#6e5a82', mist: '#7a607e', mistA: 0.34, stars: 0.5, deep: '#100d19', cloud: '#3a2e4c', cloudLit: '#a05a7e', shim: '#e6a090', skyRim: '#c4a7e7' },
};
const KEYS = [
  [0.0, 'night'], [0.05, 'night'], [0.08, 'predawn'], [0.12, 'dawn'], [0.19, 'morning'],
  [0.28, 'noon'], [0.38, 'noon'], [0.44, 'afternoon'], [0.495, 'golden'], [0.545, 'golden'], [0.59, 'sunset'],
  [0.635, 'dusk'], [0.7, 'night'], [1.0, 'night'],
];
let LIFT = 0;   // the light file lifts the night a little so it never reads as a hole on a pale page

function pal(t) {
  t = mod1(t);
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++;
  const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1];
  const f = smooth(0, 1, (t - t0) / (t1 - t0));
  const A = PAL[a], B = PAL[b], o = {};
  for (const k of Object.keys(A)) {
    if (Array.isArray(A[k])) o[k] = A[k].map((c, j) => mix(c, B[k][j], f));
    else if (typeof A[k] === 'string') o[k] = mix(A[k], B[k], f);
    else o[k] = A[k] + (B[k] - A[k]) * f;
  }
  if (LIFT) { const n = nightness(t) * LIFT; o.sky = o.sky.map((c) => mix(c, '#5b5280', n)); o.deep = mix(o.deep, '#2a2540', n); o.amb = mix(o.amb, '#8d89b4', n); }
  return o;
}
const SKY_BANDS = 8;
function skyAt(p, f) {
  f = clamp(f) * (p.sky.length - 1);
  const j = Math.min(p.sky.length - 2, Math.floor(f));
  return mix(p.sky[j], p.sky[j + 1], f - j);
}
const horizon = (p) => mix(p.sky[4], p.sky[5], 0.6);

const SUN = { rise: 0.085, set: 0.605, x0: 50, x1: 362, y0: 92, peak: 17 };
const MOON = { rise: 0.56, set: 1.06, x0: 120, x1: 404, y0: 56, peak: 14 };
function arc(o, t) {
  let tt = t; if (tt < o.rise) tt += 1;
  const u = (tt - o.rise) / (o.set - o.rise);
  const uc = clamp(u, -0.04, 1.04);
  return { u, x: o.x0 + (o.x1 - o.x0) * uc, y: o.y0 - Math.sin(clamp(uc) * Math.PI) * (o.y0 - o.peak) + (uc < 0 || uc > 1 ? 8 : 0), up: u > 0 && u < 1 };
}
const sunElev = (t) => { const s = arc(SUN, mod1(t)); return s.up ? Math.sin(s.u * Math.PI) : 0; };
function nightness(t) { t = mod1(t); return t < 0.05 || t > 0.7 ? 1 : t < 0.11 ? 1 - smooth(0.05, 0.11, t) : t > 0.6 ? smooth(0.6, 0.7, t) : 0; }
const lowSun = (t) => { const s = arc(SUN, mod1(t)); return s.up ? Math.pow(1 - Math.sin(s.u * Math.PI), 2.2) : 0; };

/* ------------------------------------------------- keyframe tracks ---- */
const css = [];
let trackN = 0;
const cname = (n) => n.toString(36);
function track(fn, kind, { step = false, n = N } = {}) {
  const name = 'k' + cname(trackN++);
  const vals = [];
  for (let i = 0; i <= n; i++) {
    const t = START + warp(i / n);
    const v = fn(t);
    vals.push(kind === 'fill' ? `fill:${v}` : kind === 'opacity' ? `opacity:${r2(v)}` : `transform:translate(${Math.round(v[0] / CW) * CW}px,${Math.round(v[1] / CW) * CW}px)`);
  }
  vals[n] = vals[0];
  const frames = [];
  for (let i = 0; i <= n; i++) if (i === 0 || i === n || !(vals[i] === vals[i - 1] && vals[i] === vals[i + 1])) frames.push(`${r2(i / n * 100)}%{${vals[i]}}`);
  css.push(`@keyframes ${name}{${frames.join('')}}.${name}{${vals[0]};animation:${name} ${DUR}s ${step ? 'step-end' : 'linear'} ${r2(-OFFSET)}s infinite}`);
  return name;
}
function loop(frames, dur, delay = 0, timing = 'linear', stat = null) {
  const name = 'l' + cname(trackN++);
  const first = stat ?? (frames.match(/^[^{]*\{([^}]*)\}/)[1].replace(/;?animation-timing-function:[^;]*/, ''));
  css.push(`@keyframes ${name}{${frames}}.${name}{${first};animation:${name} ${dur}s ${timing} ${r2(delay - OFFSET)}s infinite}`);
  return name;
}
/** Step through states: seq is a list of state indexes, one per step. Returns the visibility class for `state`. */
function seqLoop(seq, state, dur, delay = 0) {
  const n = seq.length, fr = [];
  let prev = null;
  seq.forEach((s, i) => { const v = s === state ? 1 : 0; if (v !== prev) fr.push(`${r2(i / n * 100)}%{opacity:${v}}`); prev = v; });
  return loop(fr.join(''), dur, delay, 'step-end');
}
/** a loop-fraction for a wanted time of day */
const fracAt = (t) => unwarp(mod1(t - START));

/* ------------------------------------------------------------ paths ---- */
function cellsPath(cells) {
  const set = new Map();
  for (const [x, y] of cells) { if (x < -60 || x > GW + 60 || y < -40 || y > GH + 40) continue; (set.get(y) || set.set(y, new Set()).get(y)).add(x); }
  let d = '', px = 0, py = 0, first = true;
  for (const y of [...set.keys()].sort((a, b) => a - b)) {
    const xs = [...set.get(y)].sort((a, b) => a - b);
    for (let i = 0; i < xs.length;) {
      let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
      const X = xs[i] * CW, Y = y * CW, L = (j - i + 1) * CW;
      d += first ? `M${X} ${Y}` : `m${X - px} ${Y - py}`;
      d += `h${L}v${CW}h-${L}z`;
      px = X; py = Y; first = false; i = j + 1;
    }
  }
  return d;
}
const P = (cells, cls, extra = '') => (cells.length ? `<path d="${cellsPath(cells)}"${cls ? ` class="${cls}"` : ''}${extra}/>` : '');
function skylinePath(tops, bottom) {
  let d = `M0 ${bottom * CW}`;
  let prev = null;
  for (let x = 0; x < tops.length; x++) { const y = tops[x] * CW; if (y !== prev) { d += `V${y}`; prev = y; } d += `H${(x + 1) * CW}`; }
  return d.replace(/H(\d+)(?=H)/g, '') + `V${bottom * CW}z`;
}
const disc = (r, ox = 0, oy = 0) => { const c = []; for (let y = -Math.ceil(r) - 1; y <= Math.ceil(r) + 1; y++) for (let x = -Math.ceil(r) - 1; x <= Math.ceil(r) + 1; x++) if (Math.hypot(x + 0.5 - ox, y + 0.5 - oy) <= r) c.push([x, y]); return c; };

/* ------------------------------------------------------- the terrain ---- */
function noise1(seed) { const r = rng(seed), v = Array.from({ length: 128 }, r); return (x) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return v[i & 127] * (1 - s) + v[(i + 1) & 127] * s; }; }
const VALLEY = 338;
const MIMI_X = 228, MIMI_BASE = 122, MIMI_H = 50, MIMI_W = 50;
function ridgeTops(seed, base, amp, scale, valleyDepth, jag = 0) {
  const n1 = noise1(seed), n2 = noise1(seed + 9), n3 = noise1(seed + 19);
  const tops = [];
  for (let x = 0; x < GW; x++) {
    const h = n1(x / scale) * 0.62 + n2(x / (scale * 0.42)) * 0.28 + n3(x / (scale * 0.16)) * 0.1;
    const notch = 1 - valleyDepth * Math.exp(-Math.pow((x - VALLEY) / 34, 2));
    let y = base - amp * h * notch;
    if (jag) { const tw = (x * 0.9 + seed) % 6; y -= jag * (tw < 3 ? tw / 3 : (6 - tw) / 3) * (0.5 + n3(x / 7)); }
    tops.push(Math.min(LAKE - 1, Math.round(y)));
  }
  return tops;
}
const RIDGES = [
  { tops: ridgeTops(311, 80, 44, 62, 0.72), alb: '#9b97bd', haze: 0.64, hl: 0.18 },
  { tops: ridgeTops(97, 84, 28, 38, 0.82), alb: '#7480a8', haze: 0.5, hl: 0.2 },
  { tops: ridgeTops(5003, 88, 16, 26, 0.9, 2.4), alb: '#4f6c8c', haze: 0.38, hl: 0.22 },
];

/** a fir: tiers that step out, a pointed top, a trunk */
function conifer(cx, base, h, { tier = 3, fat = 0.42, trunk = 1 } = {}) {
  const cells = [], L = [], R = [];
  for (let k = 0; k < h; k++) {
    const t = Math.floor(k / tier), w = k % tier;
    let hw = Math.floor((k + 1) * fat) - (w === 0 && t > 0 ? 1 : 0) + (w === tier - 1 ? 1 : 0);
    if (k === 0) hw = 0;
    hw = Math.max(0, hw);
    const y = base - h + 1 + k;
    for (let x = cx - hw; x <= cx + hw; x++) cells.push([x, y]);
    L.push([cx - hw, y]); R.push([cx + hw, y]);
  }
  for (let q = 0; q < trunk; q++) cells.push([cx, base + 1 + q]);
  // the lit edge faces the sun: at sunset the sun sits near x 330, at sunrise near x 90
  const E = cx < 330 ? R : L, M = cx > 90 ? L : R;
  return { cells, L: M, R: E };
}
function treeRow(seed, base, hMin, hMax, gapMin, gapMax, opts, skip = () => false) {
  const r = rng(seed); let x = -3; const cells = [], L = [], R = [];
  while (x < GW + 4) {
    const near = Math.abs(x - VALLEY) < 22;
    let h = hMin + Math.floor(r() * (hMax - hMin + 1));
    if (near) h = Math.max(hMin - 1, Math.round(h * 0.55));
    if (!skip(x)) { const c = conifer(x, base, h, { ...opts, tier: opts.tier + (r() < 0.3 ? 1 : 0) }); cells.push(...c.cells); L.push(...c.L); R.push(...c.R); }
    x += gapMin + Math.floor(r() * (gapMax - gapMin + 1));
  }
  for (let x = 0; x < GW; x++) cells.push([x, base]);
  return { cells, L, R };
}
const TB = treeRow(5150, LAKE - 1, 7, 13, 3, 6, { tier: 3, fat: 0.4 });
const TA = treeRow(5151, LAKE - 1, 11, 20, 7, 12, { tier: 4, fat: 0.4 });
// the far point on the right: a low tongue of land with its own trees
const POINT_TOP = [];
for (let x = 0; x < GW; x++) POINT_TOP.push(x < 352 ? 999 : Math.round(110 - 6 * smooth(352, 372, x) - 3 * Math.sin((x - 352) / 11) * smooth(352, 380, x)));
const POINT = { cells: [], L: [], R: [] };
{
  for (let x = 352; x < GW; x++) for (let y = POINT_TOP[x]; y < 114; y++) POINT.cells.push([x, y]);
  const r = rng(808);
  for (let x = 358; x < GW + 3; x += 6 + Math.floor(r() * 5)) {
    const top = POINT_TOP[Math.min(GW - 1, x)], h = 16 + Math.floor(r() * 10);
    const c = conifer(x, top + 1, h, { tier: 4, fat: 0.4 }); POINT.cells.push(...c.cells); POINT.L.push(...c.L); POINT.R.push(...c.R);
  }
}
// foreground hill: a cabin rise on the left, Mimi's knoll right of centre
const FG = [];
{
  const r = rng(6161); let bump = 0;
  for (let x = 0; x < GW; x++) {
    if (x % 8 === 0) bump = Math.floor(r() * 2);
    const cabinRise = 11 * Math.exp(-Math.pow((x - 74) / 40, 2));
    const knoll = 16 * Math.exp(-Math.pow((x - 262) / 50, 2));
    let y = Math.round(139 - cabinRise - knoll + Math.sin(x / 19) * 1.6) + bump;
    const d = x < MIMI_X ? MIMI_X - x : x > MIMI_X + MIMI_W ? x - MIMI_X - MIMI_W : 0;
    if (d === 0) y = MIMI_BASE + 1; else if (d < 22) y = Math.round(MIMI_BASE + 1 + (y - MIMI_BASE - 1) * d / 22);
    FG.push(y);
  }
}
const CABIN_X = 56;

/* ------------------------------------------------------------- Mimi ---- */
/* From behind and a little side-on, sitting, 44 x 50 cells. Built from shapes
   (shoulders, haunches, a skull, two ears), then rendered to whole cells. The
   head comes in three poses (turned right, straight, turned left); the right
   ear can twitch; the tail has four poses. */
const MX = MIMI_X, MY = MIMI_BASE - MIMI_H + 1;
const OX = 14, BC = OX + 17.5;      // body offset and body centre axis
const key = (x, y) => `${x},${y}`;
function ell(S, cx, cy, rx, ry) { for (let y = Math.floor(cy - ry) - 1; y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx) - 1; x <= cx + rx + 1; x++) if (Math.pow((x + 0.5 - cx) / rx, 2) + Math.pow((y + 0.5 - cy) / ry, 2) <= 1) S.add(key(x, y)); }
function tri(S, a, b, c) {
  const minx = Math.floor(Math.min(a[0], b[0], c[0])), maxx = Math.ceil(Math.max(a[0], b[0], c[0]));
  const miny = Math.floor(Math.min(a[1], b[1], c[1])), maxy = Math.ceil(Math.max(a[1], b[1], c[1]));
  const sg = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    const p = [x + 0.5, y + 0.5], d1 = sg(p, a, b), d2 = sg(p, b, c), d3 = sg(p, c, a);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) S.add(key(x, y));
  }
}
const toCells = (S) => [...S].map((k) => k.split(',').map(Number));
const W2 = (cells) => cells.map(([x, y]) => [MX + x, MY + y]);
const mirror = (cells) => cells.map(([x, y]) => [2 * BC - 1 - x, y]);
const lerpPts = (ys, vs, y) => { let i = 0; while (i < ys.length - 2 && ys[i + 1] < y) i++; const t = clamp((y - ys[i]) / (ys[i + 1] - ys[i])); return vs[i] + (vs[i + 1] - vs[i]) * t; };
const BODY = (() => {
  const S = new Set();
  const ys = [20, 23, 29, 36, 43, 49], hw = [6.4, 7.8, 10.6, 13.2, 14.8, 15.6];
  for (let y = 20; y <= 49; y++) { const w = lerpPts(ys, hw, y + 0.5), L = Math.round(BC - w), R = Math.round(BC + w + 0.6); for (let x = L; x < R; x++) S.add(key(x, y)); }
  // haunches bulge either side; a hind foot peeks out at the bottom left
  ell(S, BC - 8.6, 43, 7.4, 6.6); ell(S, BC + 9.2, 43.5, 6.4, 6);
  for (let x = Math.round(BC - 16); x < BC - 8; x++) S.add(key(x, 49));
  return toCells(S);
})();
function headSet(pose) {
  const S = new Set(), ear = new Set(), earT = new Set(), eyes = [], whisk = [];
  const hx = pose === 'B' ? BC : BC + 2.2, cy = 13;
  ell(S, hx, cy, 11, 8.6);
  ell(S, BC, 22, 7.2, 3.4);                         // neck into shoulders
  if (pose === 'R') ell(S, hx + 9.8, cy + 2.6, 3.4, 3);
  tri(ear, [hx - 10.8, 10.5], [hx - 2.4, 5.5], [hx - 9, 0.4]);
  tri(ear, [hx + 2.4, 5.5], [hx + 10.8, 10.5], [hx + 9, 0.4]);
  tri(earT, [hx - 10.8, 10.5], [hx - 2.4, 5.5], [hx - 9, 0.4]);
  tri(earT, [hx + 2.4, 5.5], [hx + 10.8, 10.5], [hx + 13.4, 4.2]);
  const head = toCells(S), earC = toCells(ear), earTC = toCells(earT);
  if (pose === 'R') {
    const ex = Math.round(hx + 7.4);
    eyes.push([ex, 13], [ex + 1, 12], [ex + 1, 13]);
    const wx = Math.round(hx + 13.2);
    whisk.push([wx, 15], [wx + 1, 15], [wx + 2, 14], [wx + 1, 17], [wx + 2, 17]);
  }
  return { head, ear: earC, earT: earTC, eyes, whisk };
}
const HR = headSet('R'), HB = headSet('B');
const HL = {
  head: mirror(HR.head), ear: mirror(HR.ear), earT: mirror(HR.earT), eyes: mirror(HR.eyes), whisk: mirror(HR.whisk),
};
// the tail: a thick curve off the haunch along the ground, tip rising in four poses
function tailPose(lift) {
  const S = new Set();
  for (let i = 0; i <= 80; i++) {
    const s = i / 80, x = OX + 4 - 20 * s, y = 46.3 + 0.8 * Math.sin(s * 2.4) - lift * Math.pow(s, 2.1) + 1.4 * Math.sin(s * Math.PI * 1.5) * (lift > 0 ? 0 : 0.5);
    ell(S, x, y, 3.1 - 1.6 * s, 3.1 - 1.6 * s);
  }
  return toCells(S).filter(([, y]) => y <= 49);
}
const TAILS = [tailPose(0), tailPose(7), tailPose(14), tailPose(7)];

/* ------------------------------------------------------------ build ---- */
function build(theme) {
  css.length = 0; trackN = 0;
  LIFT = theme === 'light' ? 0.5 : 0;
  START = START_OF[theme];
  const L = [], defs = [];

  /* dither tile: 4 x 8 cells whose density ramps down the rows, tiled across
     the width. Painted in the colour of the band below to blend two bands. */
  {
    const t = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) if (bay(x, y) < (y + 0.5) / 8) t.push([x, y]);
    defs.push(`<path id="dt" d="${cellsPath(t)}"/>`);
    let g = ''; for (let i = 0; i < GW / 4; i++) g += `<use href="#dt" x="${i * 4 * CW}"/>`;
    defs.push(`<g id="dz">${g}</g>`);
  }

  /* sky: eight 12-row bands; the 8 rows above each seam dither into the band below */
  const BH = 12;
  const skyCls = [];
  for (let k = 0; k < SKY_BANDS; k++) skyCls.push(track((t) => skyAt(pal(t), (k + 0.35) / (SKY_BANDS - 0.4)), 'fill'));
  let sky = '';
  for (let k = 0; k < SKY_BANDS; k++) sky += `<rect y="${k * BH * CW}" width="${W}" height="${BH * CW}" class="${skyCls[k]}"/>`;
  for (let k = 1; k < SKY_BANDS; k++) sky += `<use href="#dz" y="${(k * BH - 8) * CW}" class="${skyCls[k]}"/>`;
  defs.push(`<g id="sky">${sky}</g>`);
  L.push('<use href="#sky"/>');

  /* stars: a field, a faint galaxy band, and four groups that twinkle in opacity steps */
  {
    const r = rng(4242), c = [], band = [], groups = [[], [], [], [], [], []], bigs = [];
    for (let i = 0; i < 230; i++) { const y = Math.floor(Math.pow(r(), 1.4) * 66); c.push([Math.floor(r() * GW), y]); }
    for (let i = 0; i < 36; i++) { const x = Math.floor(r() * GW), y = Math.floor(Math.pow(r(), 1.3) * 58); groups[i % 6].push([x, y]); }
    for (let i = 0; i < 6; i++) { const x = 20 + Math.floor(r() * 390), y = 4 + Math.floor(r() * 34); bigs.push([x, y], [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]); }
    const rb = rng(808);
    for (let x = 0; x < GW; x++) for (let y = 0; y < 70; y++) { const d = Math.abs(y - (62 - x * 0.16)); if (d < 8 && rb() < 0.18 * (1 - d / 8)) band.push([x, y]); }
    const op = track((t) => pal(t).stars, 'opacity');
    let tw = '';
    groups.forEach((g, i) => {
      const dur = 2.4 + i * 0.9;
      tw += P(g, loop(`0%,100%{opacity:1}30%{opacity:.55}50%{opacity:.15}72%{opacity:.7}`, r2(dur), -i * 0.7, 'step-end'), ' fill="#fdf6e8"');
    });
    const bigTw = loop('0%,100%{opacity:1}45%{opacity:.5}60%{opacity:1}', 5.5, -2, 'step-end');
    L.push(`<g class="${op}">${P(band, '', ' fill="#908caa" opacity=".18"')}${P(c, '', ' fill="#e0def4" opacity=".7"')}<g class="${bigTw}">${P(bigs.filter((_, i) => i % 5 === 0), '', ' fill="#fff8ec"')}${P(bigs.filter((_, i) => i % 5 !== 0), '', ' fill="#c4a7e7" opacity=".55"')}</g>${tw}</g>`);
  }

  /* one slow shooting star per night: a lit head and a fading tail, stepping two cells across, one down */
  {
    const p0 = fracAt(0.835) * 100, p1 = p0 + 2.4;
    const a = [300 * CW, 12 * CW], b = [400 * CW, 62 * CW];
    const mv = loop(`0%,${r2(p0)}%{transform:translate(${a[0]}px,${a[1]}px);animation-timing-function:steps(50)}${r2(p1)}%,100%{transform:translate(${b[0]}px,${b[1]}px)}`, DUR, 0, 'linear');
    const op = loop(`0%,${r2(p0)}%{opacity:0}${r2(p0 + 0.2)}%{opacity:1}${r2(p1 - 0.5)}%{opacity:.8}${r2(p1)}%,100%{opacity:0}`, DUR, 0, 'step-end');
    const tail = (n, ox) => Array.from({ length: n }, (_, i) => [-(i + 1) * 2 + ox, -(i + 1)]);
    L.push(`<g class="${op}"><g class="${mv}">${P([[0, 0], [1, 0]], '', ' fill="#fffaf0"')}${P(tail(4, 0), '', ' fill="#e0def4" opacity=".85"')}${P(tail(9, 0).slice(4).concat(tail(9, 1).slice(4)), '', ' fill="#9ccfd8" opacity=".5"')}${P(tail(14, 0).slice(9), '', ' fill="#9ccfd8" opacity=".25"')}</g></g>`);
  }

  /* moon: a crescent with a faint dark limb, a cool bloom */
  {
    const mv = track((t) => { const a = arc(MOON, mod1(t)); return [a.x * CW, a.y * CW]; }, 'move', { step: true, n: NM });
    const mo = track((t) => { const a = arc(MOON, mod1(t)); return a.up ? smooth(0, 0.05, a.u) * (1 - smooth(0.95, 1, a.u)) * (0.4 + 0.6 * Math.max(nightness(t), 0.35)) : 0; }, 'opacity');
    const A = disc(7.5), Bd = new Set(disc(6.6, 3.4, -2.6).map(([x, y]) => key(x, y)));
    const cres = A.filter(([x, y]) => !Bd.has(key(x, y)));
    const limb = A.filter(([x, y]) => Bd.has(key(x, y)));
    defs.push(`<radialGradient id="mglow"><stop offset="0" stop-color="#c4a7e7" stop-opacity=".34"/><stop offset=".35" stop-color="#9ccfd8" stop-opacity=".12"/><stop offset="1" stop-color="#9ccfd8" stop-opacity="0"/></radialGradient>`);
    defs.push(`<g id="moon" class="${mo}"><g class="${mv}"><circle r="76" cx="2" cy="2" fill="url(#mglow)"/>${P(limb, '', ' fill="#6e6a86" opacity=".2"')}${P(cres, '', ' fill="#f2ecf6"')}${P(cres.filter(([x, y]) => x < -3 && Math.abs(y) < 4 && (x + y) % 3 === 0), '', ' fill="#cfc9e0"')}${P(cres.filter(([x, y]) => x - y < -8), '', ' fill="#ffffff"')}</g></g>`);
    L.push('<use href="#moon"/>');
  }

  /* sun: two-tone disc, dithered pixel halo, copper bloom that grows near the horizon */
  {
    const mv = track((t) => { const a = arc(SUN, mod1(t)); return [a.x * CW, a.y * CW]; }, 'move', { step: true, n: NM });
    const op = track((t) => { const a = arc(SUN, mod1(t)); return a.up ? smooth(0, 0.03, a.u) * (1 - smooth(0.97, 1, a.u)) : 0; }, 'opacity');
    const col = track((t) => mix(mix('#eb6f92', '#f6c177', 0.6), '#fff3da', smooth(0.25, 0.85, sunElev(t))), 'fill');
    const colHi = track((t) => mix(mix('#f6a07a', '#ffe2a8', 0.6), '#ffffff', smooth(0.2, 0.8, sunElev(t))), 'fill');
    const warmO = track((t) => 0.25 + 0.75 * lowSun(t), 'opacity');
    defs.push(`<radialGradient id="sglow"><stop offset="0" stop-color="#fff2d6" stop-opacity=".5"/><stop offset=".25" stop-color="#ffe6bc" stop-opacity=".15"/><stop offset="1" stop-color="#ffe6bc" stop-opacity="0"/></radialGradient>`);
    defs.push(`<radialGradient id="cglow"><stop offset="0" stop-color="#f6a070" stop-opacity=".46"/><stop offset=".4" stop-color="#eb6f92" stop-opacity=".16"/><stop offset="1" stop-color="#eb6f92" stop-opacity="0"/></radialGradient>`);
    const haloOp = track((t) => { const a = arc(SUN, mod1(t)); return a.up ? 0.34 * smooth(0.45, 0.72, a.u) * (1 - smooth(0.94, 0.99, a.u)) : 0; }, 'opacity');
    const halo = [[], []];
    for (let y = -30; y <= 30; y++) for (let x = -30; x <= 30; x++) {
      const d = Math.hypot(x + 0.5, (y + 0.5) * 1.12); if (d < 8.4 || d > 29) continue;
      const k = Math.pow(1 - (d - 8.4) / 20.6, 1.7), th = bay(x + 64, y + 64);
      if (th < k * 0.8) halo[d < 15 ? 0 : 1].push([x, y]);
    }
    const hb = loop('0%,100%{opacity:.7}50%{opacity:1}', 11, -3, 'ease-in-out');
    defs.push(`<g id="sun" class="${op}"><g class="${mv}"><g class="${haloOp}"><g class="${hb}">${P(halo[0], '', ' fill="#f6c177"')}${P(halo[1], '', ' fill="#ebbcba" opacity=".65"')}</g></g><ellipse rx="210" ry="104" cx="2" cy="2" fill="url(#cglow)" class="${warmO}"/><circle r="52" cx="2" cy="2" fill="url(#sglow)"/>${P(disc(7), col)}${P(disc(4.2, -1.5, -1.5), colHi)}</g></g>`);
    L.push('<use href="#sun"/>');
  }

  /* clouds: layered, flat-bottomed, the underside catches the low sun */
  const cloudBody = track((t) => { const p = pal(t); return mix(mix(p.cloud, p.cloudLit, 0.45), skyAt(p, 0.5), 0.1); }, 'fill');
  const cloudLit = track((t) => pal(t).cloudLit, 'fill');
  const cloudOp = track((t) => 0.55 + 0.4 * (1 - nightness(t)), 'opacity');
  function cloud(seed, w, h) {
    const r = rng(seed), set = new Set();
    const puffs = [[w * 0.5, h * 0.9], [w * 0.28, h * 0.6], [w * 0.72, h * 0.7]];
    for (let i = 0; i < 4; i++) puffs.push([w * (0.15 + r() * 0.7), h * (0.4 + r() * 0.4)]);
    for (const [cx, rad] of puffs) for (let y = -Math.ceil(rad); y <= 0; y++) for (let x = Math.floor(cx - rad * 2.3); x <= cx + rad * 2.3; x++) if (Math.hypot((x - cx) / 2.3, y) <= rad) set.add(`${x},${h + y}`);
    for (let x = Math.round(w * 0.06); x < w * 0.94; x++) set.add(`${x},${h}`);
    const body = [], lit = [];
    for (const k of set) { const [x, y] = k.split(',').map(Number); (y === h || (y === h - 1 && (x + y) % 2 === 0) || (y === h - 2 && bay(x, y) < 0.2) ? lit : body).push([x, y]); }
    return { body, lit };
  }
  {
    let cl = '';
    for (const [seed, w, h, y, dur, ph] of [[3, 62, 9, 18, 170, 0.14], [11, 36, 5, 40, 130, 0.58], [29, 80, 11, 58, 120, 0.8], [41, 46, 7, 28, 150, 0.36], [53, 28, 4, 8, 190, 0.92]]) {
      const c = cloud(seed, w, h);
      const span = W + w * CW + 40;
      const mv = loop(`0%{transform:translate(${W + 20}px,${y * CW}px)}100%{transform:translate(${-w * CW - 20}px,${y * CW}px)}`, dur, -ph * dur, `steps(${Math.round(span / CW)})`, `transform:translate(${Math.round(W + 20 - (span - 20) * ph)}px,${y * CW}px)`);
      cl += `<g class="${mv}">${P(c.body, cloudBody)}${P(c.lit, cloudLit)}</g>`;
    }
    L.push(`<g class="${cloudOp}">${cl}</g>`);
  }

  /* birds: a small flock crossing at golden hour, wings stepping up and down */
  {
    const f0 = fracAt(0.485) * 100, f1 = fracAt(0.575) * 100;
    const wings = [loop('0%{opacity:1}50%{opacity:0}', 0.8, 0, 'step-end'), loop('0%{opacity:0}50%{opacity:1}', 0.8, 0, 'step-end')];
    const bc = track((t) => mix(mul('#26233a', pal(t).amb), horizon(pal(t)), 0.1), 'fill');
    const steps = Math.round((W + 80) / CW / 2);
    const mv = loop(`0%,${r2(f0)}%{transform:translate(-40px,0);animation-timing-function:steps(${steps})}${r2(f1)}%,100%{transform:translate(${W + 40}px,${-12 * CW}px)}`, DUR, 0, 'linear');
    const bo = loop(`0%,${r2(f0 - 0.1)}%{opacity:0}${r2(f0)}%,${r2(f1)}%{opacity:1}${r2(f1 + 0.1)}%,100%{opacity:0}`, DUR, 0, 'step-end');
    let fl = '';
    for (const [dx, dy, ph] of [[0, 0, 0], [-14, 5, 1], [-26, -3, 0], [-34, 7, 1], [-48, 1, 0]]) {
      const x = dx, y = 34 + dy;
      fl += `<g transform="translate(${x * CW} ${y * CW})">${P([[0, 0], [1, 1]], '')}${P([[-2, 0], [-1, 0], [2, 0], [3, 0]], wings[ph])}${P([[-3, 1], [-2, 1], [3, 1], [4, 1]], wings[1 - ph])}</g>`;
    }
    L.push(`<g class="${bo}"><g class="${mv}"><g class="${bc}">${fl}</g></g></g>`);
  }

  /* mist between planes (cells drifting one at a time) */
  const mistCol = track((t) => pal(t).mist, 'fill');
  function mistStrip(y, rows, density, seed, dur, opMul) {
    const r = rng(seed), c = [];
    for (let k = 0; k < rows; k++) {
      const edge = 1 - Math.abs(k - (rows - 1) / 2) / rows;
      let x = Math.floor(r() * 12);
      while (x < GW) {
        const lump = 0.5 + 0.5 * Math.sin(x / 19 + seed + k) * Math.sin(x / 47 + seed * 2);
        const len = 5 + Math.floor(r() * 20 * edge);
        if (r() < density * (0.4 + lump) * edge) for (let q = 0; q < len; q++) { const X = (x + q) % GW; c.push([X, y + k], [X + GW, y + k]); }
        x += len + 3 + Math.floor(r() * 12);
      }
    }
    const mv = loop(`0%{transform:translateX(0)}100%{transform:translateX(${-W}px)}`, dur, 0, `steps(${GW})`);
    const op = track((t) => Math.min(0.5, pal(t).mistA * opMul * 0.7), 'opacity');
    return `<g class="${op}"><g class="${mv}">${P(c, mistCol)}</g></g>`;
  }

  /* hills and treelines, far to near, each hazed toward the horizon */
  const planeCol = (alb, haze) => (t) => { const p = pal(t); return mix(mul(alb, p.amb), horizon(p), haze); };
  const ridgeFns = RIDGES.map((rd) => planeCol(rd.alb, rd.haze));
  const ridgeCls = ridgeFns.map((f) => track(f, 'fill'));
  const hlCls = RIDGES.map((rd, i) => track((t) => { const p = pal(t); return mix(ridgeFns[i](t), mix(p.skyRim, '#ffffff', 0.12), (rd.hl * (1 - 0.8 * nightness(t)) + 0.34 * lowSun(t))); }, 'fill'));
  const tbFn = planeCol('#355a74', 0.3), taFn = planeCol('#223f52', 0.17);
  const tbCls = track(tbFn, 'fill'), taCls = track(taFn, 'fill');
  const taRim = track((t) => { const p = pal(t); return mix(taFn(t), mix(p.skyRim, '#ffffff', 0.1), 0.5); }, 'fill');
  const rimL = track((t) => { const s = arc(SUN, mod1(t)); return s.up && s.u < 0.38 ? 0.75 * (1 - smooth(0.15, 0.38, s.u)) * smooth(0, 0.05, s.u) : 0; }, 'opacity');
  const rimR = track((t) => { const s = arc(SUN, mod1(t)); return s.up && s.u > 0.55 ? 0.85 * smooth(0.55, 0.85, s.u) * (1 - smooth(0.97, 1, s.u)) : 0; }, 'opacity');
  const moonRim = track((t) => 0.05 * nightness(t), 'opacity');
  let ridges = '';
  RIDGES.forEach((rd, i) => {
    ridges += `<path d="${skylinePath(rd.tops, LAKE)}" class="${ridgeCls[i]}"/>`;
    // ordered-dither crest light on the top three rows
    const hl = [];
    for (let x = 0; x < GW; x++) for (let d = 0; d < 2; d++) if (bay(x, rd.tops[x] + d) < [0.7, 0.3][d]) hl.push([x, rd.tops[x] + d]);
    ridges += P(hl, hlCls[i]);
    if (i === 1) ridges += mistStrip(58, 6, 0.5, 7, 260, 0.8);
    if (i === 2) ridges += mistStrip(72, 5, 0.55, 13, 190, 1);
  });
  ridges += P(TB.cells, tbCls);
  ridges += `<g class="${taCls}">${P(TA.cells, '')}</g><g class="${taRim}">${P(TA.L, rimL)}${P(TA.R, rimR)}${P(TA.L.concat(TA.R), moonRim)}</g>`;
  defs.push(`<g id="ridges">${ridges}</g>`);
  L.push('<use href="#ridges"/>');

  /* lake: the whole world above the horizon, flipped, cut into three-row strips that
     slide a cell either way out of phase, tinted darker with depth */
  const deepCls = track((t) => pal(t).deep, 'fill');
  {
    defs.push(`<clipPath id="lakeClip"><rect y="${LAKE * CW}" width="${W}" height="${H - LAKE * CW}"/></clipPath>`);
    const flip = `translate(0 ${2 * LAKE * CW}) scale(1 -1)`;
    defs.push(`<g id="refl"><g transform="${flip}"><use href="#sky"/><g opacity=".7"><use href="#sun"/><use href="#moon"/></g><use href="#ridges"/></g></g>`);
    let strips = '';
    for (let y = LAKE, k = 0; y < GH; y += 3, k++) {
      defs.push(`<clipPath id="rs${k}"><rect y="${y * CW}" width="${W}" height="${3 * CW}"/></clipPath>`);
      const sh = k < 1 ? '' : loop(`0%,100%{transform:translateX(0)}25%{transform:translateX(${CW}px)}50%{transform:translateX(0)}75%{transform:translateX(${-CW}px)}`, 4.4, -k * 0.61, 'step-end');
      strips += `<g clip-path="url(#rs${k})"><g${sh ? ` class="${sh}"` : ''}><use href="#refl"/></g></g>`;
    }
    L.push(`<g clip-path="url(#lakeClip)">${strips}`);
    // depth tint: four bands of the deep colour, dithered into each other
    const bands = [[LAKE, 0.2], [108, 0.3], [124, 0.4], [136, 0.5]];
    let tint = '';
    bands.forEach(([y, o], i) => {
      const next = bands[i + 1]; const end = next ? next[0] : GH;
      tint += `<rect y="${y * CW}" width="${W}" height="${(end - y) * CW}" class="${deepCls}" opacity="${o}"/>`;
      if (next) tint += `<use href="#dz" y="${(next[0] - 8) * CW}" class="${deepCls}" opacity="${r2((next[1] - o) / (1 - o))}"/>`;
    });
    L.push(tint + '</g>');

    // shimmer lines: horizontal runs that step sideways one cell, three groups out of phase
    const shim = track((t) => pal(t).shim, 'fill');
    const shimOp = track((t) => 0.15 + 0.5 * (1 - nightness(t)) * (0.4 + 0.6 * lowSun(t)) + 0.05 * nightness(t), 'opacity');
    const r = rng(2024);
    const groups = [[], [], []], dark = [[], []];
    for (let y = LAKE + 3; y < 134; y++) {
      const depth = (y - LAKE) / 42;
      const cnt = Math.round(1.4 + depth * 2.4);
      for (let q = 0; q < cnt; q++) {
        if (r() < 0.45) continue;
        const len = 3 + Math.floor(r() * (6 + depth * 14)), x = Math.floor(r() * GW);
        const g = Math.floor(r() * 3);
        for (let i = 0; i < len; i++) groups[g].push([x + i, y]);
        if (r() < 0.6) { const x2 = Math.floor(r() * GW), l2 = 3 + Math.floor(r() * 10); for (let i = 0; i < l2; i++) dark[Math.floor(r() * 2)].push([x2 + i, y + (r() < 0.5 ? 1 : 0)]); }
      }
    }
    const mvs = [loop(`0%,100%{transform:translateX(0)}34%{transform:translateX(${CW}px)}67%{transform:translateX(${-CW}px)}`, 3.3, 0, 'step-end'), loop(`0%,100%{transform:translateX(0)}25%{transform:translateX(${-CW}px)}60%{transform:translateX(${CW}px)}`, 4.1, -1.2, 'step-end'), loop(`0%,100%{transform:translateX(0)}40%{transform:translateX(${CW}px)}80%{transform:translateX(${2 * CW}px)}`, 5.3, -2.5, 'step-end')];
    const fl = [loop('0%,100%{opacity:1}50%{opacity:.3}', 2.7, 0, 'step-end'), loop('0%,100%{opacity:.4}50%{opacity:1}', 3.1, -1, 'step-end'), loop('0%,100%{opacity:.8}50%{opacity:.25}', 3.9, -2, 'step-end')];
    L.push(`<g clip-path="url(#lakeClip)"><g class="${deepCls}" opacity=".5">${P(dark[0], mvs[0])}${P(dark[1], mvs[1])}</g><g class="${shimOp}"><g class="${shim}">${groups.map((g, i) => `<g class="${fl[i]}">${P(g, mvs[i])}</g>`).join('')}</g></g></g>`);

    // glitter path under the sun and under the moon
    const glint = (seed, n) => { const rr = rng(seed), A = [], B = []; for (let y = LAKE + 1; y < 132; y++) { const k = y - LAKE; const half = 3 + Math.floor(k * 0.4); if (k > 4 && k % 2 === 0 && rr() < 0.5) continue; let x = -half + Math.floor(rr() * 3); while (x <= half) { const run = 1 + Math.floor(rr() * 4); for (let q = 0; q < run; q++) (rr() < 0.5 ? A : B).push([x + q, y]); x += run + 1 + Math.floor(rr() * 5); } } return [A, B]; };
    const sx = track((t) => [Math.round(arc(SUN, mod1(t)).x) * CW, 0], 'move', { step: true, n: NM });
    const sop = track((t) => { const s = arc(SUN, mod1(t)); return s.up ? (0.25 + 0.75 * lowSun(t)) * smooth(0, 0.04, s.u) * (1 - smooth(0.98, 1, s.u)) : 0; }, 'opacity');
    const scol = track((t) => mix(mix('#f6a070', '#f6c177', 0.5), '#fff4dc', smooth(0.25, 0.85, sunElev(t))), 'fill');
    const [ga, gb] = glint(31);
    const f1 = loop('0%,100%{opacity:1}50%{opacity:.25}', 1.9, 0, 'step-end'), f2 = loop('0%,100%{opacity:.25}50%{opacity:1}', 1.9, 0, 'step-end');
    L.push(`<g clip-path="url(#lakeClip)"><g class="${sop}"><g class="${sx}"><g class="${scol}">${P(ga, f1)}${P(gb, f2)}</g></g></g></g>`);
    const mx = track((t) => [Math.round(arc(MOON, mod1(t)).x) * CW, 0], 'move', { step: true, n: NM });
    const mop = track((t) => { const m = arc(MOON, mod1(t)); return m.up ? 0.7 * smooth(0, 0.05, m.u) * (1 - smooth(0.95, 1, m.u)) * Math.max(nightness(t), 0.3) : 0; }, 'opacity');
    const [ma, mb] = glint(57);
    L.push(`<g clip-path="url(#lakeClip)"><g class="${mop}"><g class="${mx}"><g fill="#e0def4">${P(ma.filter((_, i) => i % 2 === 0), f2)}${P(mb.filter((_, i) => i % 2 === 0), f1)}</g></g></g></g>`);
    L.push(mistStrip(LAKE - 2, 4, 0.5, 21, 150, 0.6));
  }

  /* the far point on the right */
  {
    const pc = track(planeCol('#1c3646', 0.1), 'fill'), pr = track((t) => { const p = pal(t); return mix(planeCol('#1c3646', 0.1)(t), mix(p.skyRim, '#ffffff', 0.1), 0.55); }, 'fill');
    L.push(`<g class="${pc}">${P(POINT.cells, '')}</g><g class="${pr}">${P(POINT.L, rimL)}${P(POINT.R, rimR)}${P(POINT.L.concat(POINT.R), moonRim)}</g>`);
    // a darker tongue of water under the point
    const sh = [];
    for (let x = 350; x < GW; x++) { sh.push([x, 114]); if ((x + 1) % 3) sh.push([x, 115]); }
    L.push(`<g class="${deepCls}" opacity=".4">${P(sh, '')}</g>`);
  }

  /* foreground: hill, crest light, grass that leans in the wind, a few flowers */
  const fgFn = (t) => mul('#2a4048', pal(t).amb);
  const fgCls = track(fgFn, 'fill');
  const fgLo = track((t) => mix(fgFn(t), pal(t).deep, 0.45), 'fill');
  const crestCls = track((t) => { const p = pal(t); return mix(mul('#6a8a58', p.amb), mul('#f6c177', p.amb), lowSun(t) * 0.55); }, 'fill');
  {
    let fg = `<path d="${skylinePath(FG, GH)}" class="${fgCls}"/>`;
    // the slope darkens toward the bottom: dithered band, then solid
    const lo = []; for (let x = 0; x < GW; x++) for (let y = FG[x] + 7; y < GH; y++) { const d = y - FG[x] - 7; if (d >= 8 || bay(x, y) < (d + 0.5) / 8) lo.push([x, y]); }
    fg += P(lo, fgLo);
    const crest = []; for (let x = 0; x < GW; x++) { if (x >= MIMI_X + 6 && x < MIMI_X + 40) continue; for (let d = 0; d < 2; d++) if (bay(x, FG[x] + d) < (d ? 0.3 : 0.75)) crest.push([x, FG[x] + d]); }
    fg += `<g opacity=".7">${P(crest, crestCls)}</g>`;
    const gr = rng(1212);
    for (let g = 0; g < 14; g++) {
      const base = [], A = [], B = [];
      const x0 = Math.floor(g * GW / 14);
      for (let x = x0; x < x0 + GW / 14; x++) {
        if ((x >= MIMI_X - 2 && x < MIMI_X + MIMI_W) || (x >= CABIN_X - 2 && x < CABIN_X + 30) || gr() > 0.46) continue;
        const y = FG[x]; base.push([x, y - 1]);
        if (gr() < 0.5) base.push([x, y - 2]);
        if (gr() < 0.6) { A.push([x, y - 3]); B.push([x + 1, y - 3]); }
      }
      const delay = -g * 0.31;
      const a = loop('0%,45%{opacity:1}47%,78%{opacity:0}80%,100%{opacity:1}', 4.2, delay, 'step-end');
      const b = loop('0%,45%{opacity:0}47%,78%{opacity:1}80%,100%{opacity:0}', 4.2, delay, 'step-end');
      fg += `<g class="${fgCls}">${P(base, '')}${P(A, a)}${P(B, b)}</g>`;
    }
    // wildflowers: love, gold, iris, rose (Rose Pine's own accents)
    const fr = rng(9090), fl = { '#eb6f92': [], '#f6c177': [], '#c4a7e7': [], '#ebbcba': [] }, cols = Object.keys(fl);
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(fr() * GW);
      if ((x >= MIMI_X - 2 && x < MIMI_X + 46) || (x >= CABIN_X - 3 && x < CABIN_X + 32)) continue;
      fl[cols[Math.floor(fr() * 4)]].push([x, FG[x] + 1 + Math.floor(fr() * 3)]);
    }
    const flo = track((t) => 0.35 + 0.65 * (1 - nightness(t) * 0.7), 'opacity');
    fg += `<g class="${flo}">${cols.map((c) => P(fl[c], '', ` fill="${c}"`)).join('')}</g>`;
    L.push(fg);
  }

  /* cabin: logs, roof, chimney and smoke all day, windows and lantern from dusk */
  {
    const cx = CABIN_X, by = Math.min(...FG.slice(cx, cx + 26)) + 1;
    const wallA = track((t) => mul('#4a3a48', pal(t).amb), 'fill');
    const wallB = track((t) => mul('#372b3a', pal(t).amb), 'fill');
    const roofC = track((t) => mul('#2d2a44', pal(t).amb), 'fill');
    const roofLit = track((t) => { const p = pal(t); return mix(mul('#2d2a44', p.amb), mix(p.skyRim, '#ffffff', 0.1), 0.45 + 0.25 * lowSun(t)); }, 'fill');
    const trim = track((t) => mul('#171421', pal(t).amb), 'fill');
    const wa = [], wb = [], roof = [], lit = [], tr = [], stone = [];
    const WL = 26, WH = 14;
    for (let y = by - WH + 1; y <= by; y++) for (let x = cx; x < cx + WL; x++) { ((y - by) % 3 === 0 ? wb : wa).push([x, y]); if (x < cx + 1 || x > cx + WL - 2) tr.push([x, y]); }
    // roof with overhang: ten rows, shingle courses, lit ridge edge
    const RT = by - WH;
    for (let k = 0; k < 10; k++) { const y = RT - k, x0 = cx - 3 + Math.round(k * 1.45), x1 = cx + WL + 2 - Math.round(k * 1.45); for (let x = x0; x <= x1; x++) { roof.push([x, y]); if (k % 3 === 2 && (x + k) % 4) tr.push([x, y]); } lit.push([x0, y], [x0 + 1, y], [x1, y]); }
    for (let x = cx - 3; x <= cx + WL + 2; x++) { roof.push([x, RT + 1]); tr.push([x, RT + 1]); }
    // chimney
    for (let y = RT - 12; y <= RT - 3; y++) for (let x = cx + 18; x < cx + 22; x++) stone.push([x, y]);
    for (let x = cx + 17; x < cx + 23; x++) stone.push([x, RT - 13]);
    const door = [], win = [], frame = [], mull = [];
    for (let y = by - 9; y <= by; y++) for (let x = cx + 4; x < cx + 9; x++) door.push([x, y]);
    for (let y = by - 10; y <= by - 4; y++) for (let x = cx + 14; x < cx + 22; x++) { const edge = x === cx + 14 || x === cx + 21 || y === by - 10 || y === by - 4; (edge ? frame : (x === cx + 17 || x === cx + 18 || y === by - 7) ? mull : win).push([x, y]); }
    const step = []; for (let x = cx + 3; x < cx + 10; x++) step.push([x, by + 1]);
    const lanternC = [[cx + 11, by - 8], [cx + 11, by - 7]];
    const logs = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 4 - r; q++) logs.push([cx + 27 + q * 2 + r, by - r * 2], [cx + 28 + q * 2 + r, by - r * 2], [cx + 27 + q * 2 + r, by - r * 2 + 1], [cx + 28 + q * 2 + r, by - r * 2 + 1]);
    const litO = track((t) => { t = mod1(t); return t > 0.6 || t < 0.115 ? smooth(0.6, 0.63, t > 0.5 ? t : 1) * (t < 0.5 ? 1 - smooth(0.1, 0.115, t) : 1) : 0; }, 'opacity');
    defs.push(`<radialGradient id="wglow"><stop offset="0" stop-color="#f6c177" stop-opacity=".5"/><stop offset=".4" stop-color="#eb6f92" stop-opacity=".14"/><stop offset="1" stop-color="#eb6f92" stop-opacity="0"/></radialGradient>`);
    const breathe = loop('0%,100%{opacity:1}50%{opacity:.84}', 9, 0, 'ease-in-out');
    let smoke = '';
    const sr = rng(66);
    for (let i = 0; i < 10; i++) {
      const sz = i % 3 === 2 ? 2 : 3, dur = 11, delay = -i * 1.1;
      const drift = 10 + Math.floor(sr() * 8);
      const mv = loop(`0%{transform:translate(0,0);opacity:0}10%{opacity:.75}35%{transform:translate(${-CW}px,${-9 * CW}px)}65%{transform:translate(${3 * CW}px,${-19 * CW}px);opacity:.5}100%{transform:translate(${drift * CW}px,${-32 * CW}px);opacity:0}`, dur, delay, 'steps(28)');
      const cells = []; for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) if (!(sz === 3 && x + y === 4)) cells.push([cx + 19 + x, RT - 15 - y]);
      smoke += P(cells, mv);
    }
    const smokeCol = track((t) => mix(mul('#c9c2d6', pal(t).amb), horizon(pal(t)), 0.3), 'fill');
    const winCx = (cx + 18) * CW, winCy = (by - 7) * CW;
    L.push(`<g class="${wallA}">${P(wa, '')}</g><g class="${wallB}">${P(wb, '')}</g><g class="${trim}">${P(tr, '')}${P(frame, '')}${P(mull, '')}</g>`
      + `<g class="${roofC}">${P(roof, '')}</g><g class="${roofLit}">${P(lit, '')}</g><g class="${stone ? trim : ''}">${P(stone, '')}</g><g class="${wallA}">${P(logs, '')}</g><g class="${trim}">${P(door, '')}${P(step, '')}</g>`
      + `<g class="${smokeCol}">${smoke}</g>`
      + `<g class="${litO}"><g class="${breathe}"><circle cx="${winCx}" cy="${winCy}" r="62" fill="url(#wglow)"/><circle cx="${(cx + 11) * CW + 1}" cy="${(by - 7) * CW}" r="22" fill="url(#wglow)"/>${P(win, '', ' fill="#f6c177"')}${P(win.filter(([x, y]) => bay(x, y) < 0.5), '', ' fill="#ffe2a8"')}${P(lanternC, '', ' fill="#f6c177"')}</g></g>`);
    void tr; void lit;
  }

  /* near conifers framing both edges, rim-lit by whichever light is low */
  {
    const pc = track((t) => mul('#14232c', pal(t).amb), 'fill'), pr = track((t) => { const p = pal(t); return mix(mul('#14232c', p.amb), mix(p.skyRim, '#ffffff', 0.12), 0.58); }, 'fill');
    const cells = [], Lr = [], Rr = [];
    for (const [x, h, tier] of [[7, 70, 5], [24, 52, 5], [-3, 44, 4], [43, 34, 4], [GW - 8, 74, 5], [GW - 26, 56, 5], [GW + 3, 48, 4], [GW - 44, 36, 4]]) {
      const c = conifer(x, FG[clamp(x, 0, GW - 1)] + 3, h, { tier, fat: 0.36, trunk: 3 }); cells.push(...c.cells); Lr.push(...c.L); Rr.push(...c.R);
    }
    L.push(`<g class="${pc}">${P(cells, '')}</g><g class="${pr}">${P(Lr, rimL)}${P(Rr, rimR)}${P(Lr.concat(Rr), moonRim)}</g>`);
  }

  /* Mimi */
  {
    const bodyC = track((t) => mix('#0c0a12', pal(t).amb, 0.012), 'fill');
    const skyRim = track((t) => mix(pal(t).skyRim, '#ffffff', 0.08), 'fill');
    const skyRimOp = track((t) => 0.4 + 0.3 * nightness(t), 'opacity');
    const frontOp = track((t) => { const s = arc(SUN, mod1(t)); return s.up && s.u > 0.55 ? 0.95 * smooth(0.55, 0.8, s.u) * (1 - smooth(0.985, 1, s.u)) : 0; }, 'opacity');
    const backOp = track((t) => { const s = arc(SUN, mod1(t)); return s.up && s.u < 0.4 ? 0.85 * (1 - smooth(0.2, 0.4, s.u)) * smooth(0, 0.03, s.u) : 0; }, 'opacity');
    const warmRim = track((t) => mix('#f6c177', '#eb8a8a', lowSun(t)), 'fill');
    const eyeGlow = (t) => { t = mod1(t); return t > 0.4 ? smooth(0.58, 0.64, t) : 1 - smooth(0.12, 0.16, t); };
    const eyeCol = track((t) => mix('#f6c177', '#fde7b0', nightness(t) * 0.6), 'fill');
    const eyeOp = track((t) => 0.15 + 0.85 * eyeGlow(t), 'opacity');
    const eyeBloom = track((t) => 0.85 * eyeGlow(t), 'opacity');
    const blink = loop('0%,88%{opacity:1}90%{opacity:.4}91.5%,95%{opacity:0}96.5%{opacity:.4}98%,100%{opacity:1}', 9, -2, 'step-end');
    defs.push(`<radialGradient id="eglow"><stop offset="0" stop-color="#f6c177" stop-opacity=".6"/><stop offset="1" stop-color="#f6c177" stop-opacity="0"/></radialGradient>`);
    const has = (cells) => { const m = new Set(cells.map(([x, y]) => key(x, y))); return (x, y) => m.has(key(x, y)); };
    const bodyW = W2(BODY);
    function part(cells, cover = []) {
      const on = has(cells.concat(cover)), top = [], front = [], back = [];
      for (const [x, y] of cells) {
        if (!on(x, y - 1)) top.push([x, y]);
        if (y < MIMI_BASE - 1) {
          if (!on(x + 1, y)) { front.push([x, y]); if (on(x - 1, y) && (x + y) % 2) front.push([x - 1, y]); }
          if (!on(x - 1, y)) { back.push([x, y]); if (on(x + 1, y) && (x + y) % 2) back.push([x + 1, y]); }
        }
      }
      return `<g class="${bodyC}">${P(cells, '')}</g><g class="${skyRimOp}">${P(top, skyRim)}</g>`
        + `<g class="${frontOp}"><g class="${warmRim}">${P(front, '')}</g></g>`
        + `<g class="${backOp}"><g class="${warmRim}">${P(back, '')}</g></g>`;
    }
    const bodyOnly = bodyW;
    // tail poses cycle
    const seq = [0, 0, 1, 2, 3, 2, 1, 0, 0, 0, 0, 1, 0];
    const tails = TAILS.map((c, i) => `<g class="${seqLoop(seq, i, 9.1, -1)}">${part(W2(c), bodyOnly)}</g>`).join('');
    // head poses: which way she looks over the day
    const target = (t) => { t = mod1(t); const s = arc(SUN, t), m = arc(MOON, t); if (s.up && s.u > 0.02 && s.u < 0.98) return s.x; if (m.up) return m.x; return null; };
    const pose = (t) => { const x = target(t); if (x == null) return 'B'; const dx = x - (MX + BC); return dx > 42 ? 'R' : dx < -42 ? 'L' : 'B'; };
    const pR = track((t) => (pose(t) === 'R' ? 1 : 0), 'opacity', { step: true, n: NM });
    const pL = track((t) => (pose(t) === 'L' ? 1 : 0), 'opacity', { step: true, n: NM });
    const pB = track((t) => (pose(t) === 'B' ? 1 : 0), 'opacity', { step: true, n: NM });
    // now and then she glances straight up (head swaps to the straight pose)
    const calm = loop('0%,76%{opacity:1}77%,92%{opacity:0}93%,100%{opacity:1}', 17, -1, 'step-end');
    const glance = loop('0%,76%{opacity:0}77%,92%{opacity:1}93%,100%{opacity:0}', 17, -1, 'step-end');
    const earUp = loop('0%,46%{opacity:1}47%,50%{opacity:0}51%,53%{opacity:1}54%,57%{opacity:0}58%,100%{opacity:1}', 11, -9, 'step-end');
    const earTw = loop('0%,46%{opacity:0}47%,50%{opacity:1}51%,53%{opacity:0}54%,57%{opacity:1}58%,100%{opacity:0}', 11, -9, 'step-end');
    const headG = (H0, withEyes) => {
      const skull = W2(H0.head), ear = W2(H0.ear), earT = W2(H0.earT);
      const eyes = W2(H0.eyes), whisk = W2(H0.whisk);
      const cover = bodyW;
      let s = part(skull, cover);
      s += `<g class="${earUp}">${part(ear, skull.concat(cover))}</g><g class="${earTw}">${part(earT, skull.concat(cover))}</g>`;
      if (withEyes && eyes.length) {
        const ec = eyes[0];
        s += `<g class="${eyeBloom}"><circle cx="${(ec[0] + 1) * CW}" cy="${(ec[1] + 0.8) * CW}" r="13" fill="url(#eglow)"/></g>`;
        s += `<g class="${eyeOp}"><g class="${eyeCol}">${P(eyes, blink)}</g></g>`;
        s += `<g class="${skyRimOp}">${P(whisk, '', ` fill="#c4a7e7"`)}</g>`;
      }
      return s;
    };
    const shadow = []; for (let x = MIMI_X + 4; x < MIMI_X + 46; x++) { shadow.push([x, MIMI_BASE + 1]); if (x > MIMI_X + 6 && x < MIMI_X + 42) shadow.push([x, MIMI_BASE + 2]); }
    L.push(`<g class="${deepCls}" opacity=".55">${P(shadow, '')}</g>`
      + `<g>${tails}${part(bodyW)}`
      + `<g class="${calm}"><g class="${pR}">${headG(HR, true)}</g><g class="${pL}">${headG(HL, true)}</g><g class="${pB}">${headG(HB, false)}</g></g>`
      + `<g class="${glance}">${headG(HB, false)}</g></g>`);
    // fur tufts: a few single cells that break the silhouette so it does not read as a stamp
    const tufts = [[OX + 11, 24], [OX + 24, 25], [OX + 6, 36], [OX + 29, 37], [OX + 1, 44], [OX + 34, 45]];
    L.push(`<g class="${bodyC}">${P(W2(tufts.map(([x, y]) => [x - 1, y])), '')}</g>`);
    // grass over her base, in front of her
    const gr = rng(777), gb = [], ga = [];
    for (let x = MIMI_X + 6; x < MIMI_X + 46; x++) if (gr() < 0.5) { gb.push([x, MIMI_BASE + 1], [x, MIMI_BASE]); if (gr() < 0.4) ga.push([x + 1, MIMI_BASE - 1]); }
    L.push(`<g class="${fgCls}">${P(gb, '')}${P(ga, '')}</g>`);
  }

  /* fireflies over the near grass, dusk into night */
  {
    const op = track((t) => { t = mod1(t); return t > 0.6 && t < 0.95 ? smooth(0.6, 0.66, t) * (1 - smooth(0.86, 0.95, t)) : 0; }, 'opacity');
    defs.push(`<radialGradient id="fglow"><stop offset="0" stop-color="#f6c177" stop-opacity=".6"/><stop offset="1" stop-color="#f6c177" stop-opacity="0"/></radialGradient>`);
    const r = rng(4040); let ff = '';
    for (let i = 0; i < 18; i++) {
      const x = 90 + Math.floor(r() * 320), y = 124 + Math.floor(r() * 18);
      if (x > MIMI_X - 4 && x < MIMI_X + 46 && y < 128) continue;
      const dx = Math.round((r() - 0.5) * 16) * CW, dy = Math.round((r() - 0.5) * 10) * CW;
      const mv = loop(`0%{transform:translate(0,0)}33%{transform:translate(${dx}px,${-dy}px)}66%{transform:translate(${-dy}px,${dx / 2}px)}100%{transform:translate(0,0)}`, r2(14 + r() * 10), r2(-r() * 20), 'ease-in-out');
      const pulse = loop('0%,100%{opacity:0}30%,55%{opacity:1}', r2(3.5 + r() * 3), r2(-r() * 6), 'ease-in-out');
      ff += `<g class="${mv}"><g class="${pulse}"><circle cx="${x * CW + 1}" cy="${y * CW + 1}" r="9" fill="url(#fglow)"/>${P([[x, y]], '', ' fill="#fbe3a6"')}</g></g>`;
    }
    L.push(`<g class="${op}">${ff}</g>`);
  }

  const line = theme === 'light' ? '#dfd5cc' : '#26233a';
  const title = 'A day at the lake, with Mimi the cat watching';
  const desc = 'An animated pixel-art landscape that runs through one full day on a slow loop. Layered blue and violet hills and dark conifers rise over a still lake that mirrors the sky. The light moves from golden hour through sunset and dusk, a crescent moon and stars at night with a shooting star, then rose and gold dawn and a clear noon. Birds cross at golden hour, clouds drift, mist slides over the water, and smoke curls from a small log cabin whose windows glow after dark. Mimi, a small black cat seen from behind, sits on the near hill swishing her tail, twitching an ear, and turning her head toward the sun or the moon, her eyes glowing softly from dusk to dawn.';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="ttl dsc">
<title id="ttl">${title}</title><desc id="dsc">${desc}</desc>
<style><![CDATA[
${css.join('\n')}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
]]></style>
<defs>${defs.join('')}<clipPath id="plate"><rect width="${W}" height="${H}" rx="8"/></clipPath></defs>
<g clip-path="url(#plate)" shape-rendering="crispEdges">${L.join('\n')}</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="8" fill="none" stroke="${line}"/>
</svg>
`;
}

const AT = { open: null, golden: 0.51, dusk: 0.635, night: 0.82, dawn: 0.11, noon: 0.33 };
const outDir = process.env.OUT ? new URL(process.env.OUT.replace(/\/?$/, '/'), new URL(`file://${process.cwd()}/`)) : new URL('assets/v3/', ROOT);
mkdirSync(outDir, { recursive: true });
for (const theme of ['dark', 'light']) {
  const at = process.env.AT;
  OFFSET = Number(process.env.OFFSET || 0);
  if (at && AT[at] != null) OFFSET = unwarp(mod1(AT[at] - START_OF[theme])) * DUR;
  const svg = build(theme);
  const suffix = process.env.OUT ? `-${at || String(OFFSET).padStart(3, '0')}` : '';
  writeFileSync(new URL(`hero-${theme}${suffix}.svg`, outDir), svg);
  if (!process.env.OUT) console.log(`hero-${theme}.svg  ${(svg.length / 1024).toFixed(1)} KB`);
}
