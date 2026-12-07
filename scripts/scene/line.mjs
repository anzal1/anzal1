/**
 * Hero film: a looping hand-drawn film with a multiplane camera, in pen and faint pastel washes.
 * Strokes come from scripts/scene/trace.py (centerline trace of the approved pen drawing) in
 * data/hero2-strokes.json. Everything is SMIL, so it runs inside an <img> on GitHub with no script.
 *
 * The room holds two lives: at right the engineer at work (desk, laptop, second monitor, home server,
 * shelf, Mimi, the lamp), at left the knight and the football lover (a framed plate of the knight
 * riding with his cat, a ball, boots, a scarf on the window latch).
 *
 * Depth: each plane sits at its own distance from a pinhole camera. A layer at depth z projects with
 * scale f/(dist+z). Each layer is pre-compensated so the WIDE pose lands exactly on the drawing, then
 * the camera dollies and trucks and near layers move faster than far ones.
 * Journey (T s): the lamp lights, pull back over the man, Mimi and the mug, drift left across the
 * maker corner, close and slow on the plate as it engraves itself, down to the ball, boots and scarf,
 * the window and a shooting star, the wide shot lives, then the lines retract into the lamp, which
 * never leaves, so no frame of the loop is empty.
 * Run: node scripts/scene/line.mjs   (RIG_DEBUG=<file.svg> also writes a rig colour map)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { DARK, LIGHT, write, ROOT } from '../v3/primer.mjs';
import { join } from 'node:path';

const D = JSON.parse(readFileSync(join(ROOT, 'data/hero2-strokes.json'), 'utf8'));
D.strokes = D.strokes.filter((s) => s.len >= 2);
const T = 30;
const r = (n) => Math.round(n * 10) / 10;
const num = (x, d = 2) => String(parseFloat(x.toFixed(d)));
const kt = (t) => num(t / T, 4);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const smooth = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- view: crop to the drawing with a margin (wide shot) ----------
const LAMP = { x: 1728, y: 462 };    // flame base in drawing space
const all = D.strokes.flatMap((s) => s.p);
const minX = Math.min(...all.map((p) => p[0])) - 40, maxX = Math.max(Math.max(...all.map((p) => p[0])) + 40, 1765 + 150);
const minY = Math.min(...all.map((p) => p[1])) - 20, maxY = Math.min(D.h, Math.max(...all.map((p) => p[1])) + 4);
const VW = r(maxX - minX), VH = r(maxY - minY);
const CW = [minX + VW / 2, minY + VH / 2];

const bbox = (s) => { const x = s.p.map((p) => p[0]), y = s.p.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const inside = (s, [x0, y0, x1, y1]) => { const b = bbox(s); return b[0] >= x0 && b[1] >= y0 && b[2] <= x1 && b[3] <= y1; };
// the shelf's inner right upright runs straight on into the server cable in the drawing: cut it where the cable leaves
D.strokes = D.strokes.flatMap((s) => {
  const xs = s.p.map((p) => p[0]);
  if (!(Math.min(...xs) > 990 && Math.min(...xs) < 1000 && Math.max(...xs) > 1100)) return [s];
  const i = s.p.findIndex((p, k) => k > 0 && p[1] >= 388 && p[0] < 1000);
  const A = s.p.slice(0, i + 1), B = s.p.slice(i), L = (P) => P.slice(1).reduce((a, p, k) => a + dist(P[k], p), 0);
  return [{ ...s, p: A, len: L(A) }, { ...s, p: B, len: L(B) }];
});
// the monitor's right edge runs on into Mimi's head where she sits in front of it: cut where it crosses x = 1204
D.strokes = D.strokes.flatMap((s) => {
  const out = []; let cur = [s.p[0]];
  for (let i = 1; i < s.p.length; i++) {
    const a = s.p[i - 1], b = s.p[i], inMon = (p) => p[0] >= 1058 && p[0] <= 1204 && p[1] >= 322 && p[1] <= 450;
    cur.push(b);
    if (inMon(a) !== inMon(b) && i < s.p.length - 1) { out.push(cur); cur = [b]; }
  }
  out.push(cur);
  const L = (P) => P.slice(1).reduce((q, p, k) => q + dist(P[k], p), 0);
  return out.filter((P) => P.length > 1).map((P) => ({ ...s, p: P, len: L(P) }));
});
// Mimi's back outline runs on into her tail over the desk edge: cut where it crosses the desk top so the tail swishes alone
D.strokes = D.strokes.flatMap((s) => {
  if (!inside(s, [1096, 354, 1290, 668])) return [s];
  const L = (P) => P.slice(1).reduce((q, p, k) => q + dist(P[k], p), 0), out = []; let cur = [s.p[0]];
  for (let k = 1; k < s.p.length; k++) { cur.push(s.p[k]); if ((s.p[k - 1][1] < 556) !== (s.p[k][1] < 556) && k < s.p.length - 1) { out.push(cur); cur = [s.p[k]]; } }
  out.push(cur);
  return out.filter((P) => P.length > 1).map((P) => ({ ...s, p: P, len: L(P) }));
});
// ---------- classify strokes into sets ----------
const cen = (s) => { const b = bbox(s); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
const SET = {};
let SID = 0;
const put = (name, s) => { s.set = name; s.id = SID++; (SET[name] ||= []).push(s); };
for (const s of D.strokes) {
  const c = cen(s), b = bbox(s), w = b[2] - b[0], h = b[3] - b[1];
  // left half: the other life
  if (inside(s, [183, 118, 218, 160])) put('star1', s);
  else if (inside(s, [68, 238, 98, 270])) put('star2', s);
  else if (inside(s, [68, 94, 134, 178])) put('moon', s);
  else if (inside(s, [132, 298, 256, 575]) && w < 100) put('scarf', s);
  else if (inside(s, [10, 40, 290, 370])) put('window', s);
  else if (inside(s, [330, 520, 450, 660])) put('ball', s);
  else if (inside(s, [430, 540, 710, 660])) put('boots', s);
  else if (inside(s, [330, 25, 762, 476])) put(inside(s, [353, 100, 728, 452]) && w < 250 && h < 250 && !((w < 5 || h < 5) && (b[0] < 366 || b[2] > 716 || b[3] > 442 || b[1] < 110)) ? 'plateArt' : 'plateFrame', s);
  // right half: the engineer
  else if (inside(s, [1080, 348, 1170, 412]) && h < 4) put('code', s);
  else if (inside(s, [840, 335, 962, 392])) put('server', s);
  else if (b[0] >= 940 && b[2] <= 1118 && b[1] >= 340 && b[3] <= 540 && !inside(s, [1058, 325, 1205, 450]) && !(b[0] > 1100 && b[3] > 500)) put('cable', s);
  else if (inside(s, [828, 70, 996, 292]) && w < 150 && h < 150) put('plant', s);
  else if (inside(s, [800, 35, 1018, 630])) put('shelf', s);
  else if (inside(s, [1090, 60, 1410, 250])) put('wallFrames', s);
  else if (inside(s, [1708, 408, 1750, 470])) put('flame', s);
  else if (inside(s, [1676, 340, 1776, 562])) put('lamp', s);
  else if (inside(s, [1015, 488, 1092, 552])) put('mug', s);
  else if (inside(s, [1078, 438, 1132, 548]) || (inside(s, [1078, 512, 1152, 545]) && bbox(s)[3] - bbox(s)[1] < 6) || inside(s, [1058, 322, 1204, 452])) put('monitor', s);
  else if (inside(s, [1243, 389, 1250, 393])) put('mimiEye', s);
  else if (inside(s, [1206, 378, 1219, 390])) put('mimiEar', s);
  else if (inside(s, [1186, 354, 1282, 434])) put('mimiHead', s);
  else if (inside(s, [1096, 540, 1172, 668])) put('mimiTail', s);
  else if (inside(s, [1118, 354, 1284, 562])) put('mimiBody', s);
  else if (inside(s, [1058, 322, 1210, 548])) put('monitor', s);
  else if (inside(s, [1110, 340, 1310, 566]) && c[0] < 1280) put('mimiBody', s);
  else if (inside(s, [1324, 494, 1394, 554])) put('hands', s);
  else if (inside(s, [1280, 400, 1408, 562])) put('laptop', s);
  else if (inside(s, [1462, 484, 1694, 676])) put('chair', s);
  else if (c[0] < 1060 || c[0] > 1725 || (h <= 8 && w >= 100)) put('desk', s);
  else if (inside(s, [1418, 160, 1600, 312])) put('manHead', s);
  else put('man', s);
}
// far stars behind the window glass, and two thin clouds (hand-made shapes, no new traced drawing)
for (const [x, y, rr] of [[176, 96, 3.4], [224, 176, 3], [121, 229, 3.2], [206, 264, 3.6], [92, 304, 2.8], [228, 308, 3], [126, 80, 2.6]])
  put('skyStars', { g: 'sky', p: [[x - rr, y], [x, y + rr]], d: `M${x - rr} ${y}L${x + rr} ${y}M${x} ${y - rr}L${x} ${y + rr}`, len: rr * 4, c: [x, y] });
const CLOUD_D = 'M12 44C-4 44 -6 26 10 24C8 10 28 2 40 12C48 -2 72 0 78 16C96 12 106 32 92 40C100 46 94 50 84 50L12 50C8 50 12 44 12 44Z';
const CLOUDS = { cloud1: { b: [28, 100], sc: 1, t0: 18.9, t1: 19.7, tx: 230, d0: 18.9, d1: 26.5, out: 26.6 }, cloud2: { b: [34, 150], sc: 0.75, t0: 19.6, t1: 20.2, tx: 300, d0: 19.6, d1: 26.6, out: 26.65 } };
for (const k of Object.keys(CLOUDS)) put(k, { g: 'sky', p: [[12, 44], [12, 50]], d: CLOUD_D, len: 300 });
// trace noise: straight-edged things get a firm simplification so their runs become true lines; the rest a light one
const STRAIGHT = new Set(['window', 'plateFrame', 'shelf', 'server', 'monitor', 'wallFrames', 'desk', 'laptop']);
for (const [k, v] of Object.entries(SET)) for (const s of v) if (!s.d) s.p = rdp(s.p, STRAIGHT.has(k) ? 1.5 : k === 'plateArt' ? 0.6 : 0.8);
// the plate frame's corner rings trace as small knots: drop them
// the plate frame's thin bevel lines trace in broken pieces, so the frame is redrawn from the source's measured
// edges: outer moulding, inner edge, and the four mitres. The traced hanging wire above it is kept.
SET.plateFrame = SET.plateFrame.filter((s) => bbox(s)[1] < 84);
{
  const O = [343, 87, 735, 460.5], I = [355.5, 98.5, 722.5, 448.5];
  const rect = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  const L = (P) => P.slice(1).reduce((q, p, k) => q + dist(P[k], p), 0);
  for (const P of [rect(O), rect(I), [[O[0], O[1]], [I[0], I[1]]], [[O[2], O[1]], [I[2], I[1]]], [[O[2], O[3]], [I[2], I[3]]], [[O[0], O[3]], [I[0], I[3]]]])
    put('plateFrame', { g: 'scene', p: P, len: L(P) });
}
console.log(Object.entries(SET).map(([k, v]) => `${k}:${v.length}`).join(' '));
if (process.env.SET_DUMP) writeFileSync(process.env.SET_DUMP, JSON.stringify(Object.fromEntries(Object.entries(SET).map(([k, v]) => [k, v.map((s) => bbox(s).map(Math.round))]))));

/** Catmull-Rom through the points, as cubic Beziers, with two guards that keep pen lines crisp:
 *  a turn sharper than about 50 degrees is a corner (zero tangent, so the corner stays square), and a
 *  handle never reaches past half of the shorter neighbouring segment (so long straight runs next to a
 *  short one do not bulge). */
function path(P) {
  if (P.length < 2) return '';
  if (P.length === 2) return `M${r(P[0][0])} ${r(P[0][1])}L${r(P[1][0])} ${r(P[1][1])}`;
  const n = P.length, seg = (i) => dist(P[i], P[i + 1]);
  const m = P.map((p, i) => {
    if (i === 0) return [P[1][0] - p[0], P[1][1] - p[1]];
    if (i === n - 1) return [p[0] - P[n - 2][0], p[1] - P[n - 2][1]];
    const u = [p[0] - P[i - 1][0], p[1] - P[i - 1][1]], v = [P[i + 1][0] - p[0], P[i + 1][1] - p[1]];
    const cos = (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1);
    if (cos < 0.64) return [0, 0];
    let t = [(P[i + 1][0] - P[i - 1][0]) / 2, (P[i + 1][1] - P[i - 1][1]) / 2];
    const L = Math.hypot(...t), cap = 1.5 * Math.min(seg(i - 1), seg(i));
    if (L > cap) t = [t[0] * cap / L, t[1] * cap / L];
    return t;
  });
  let d = `M${r(P[0][0])} ${r(P[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const p1 = P[i], p2 = P[i + 1];
    if (!m[i][0] && !m[i][1] && !m[i + 1][0] && !m[i + 1][1]) { d += `L${r(p2[0])} ${r(p2[1])}`; continue; }
    d += `C${r(p1[0] + m[i][0] / 3)} ${r(p1[1] + m[i][1] / 3)} ${r(p2[0] - m[i + 1][0] / 3)} ${r(p2[1] - m[i + 1][1] / 3)} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d;
}
/** Douglas-Peucker: drop points within eps of the chord, so trace noise on straight runs becomes a line. */
function rdp(P, eps) {
  if (P.length < 3) return P;
  const a = P[0], b = P[P.length - 1], L = dist(a, b);
  if (L < 1e-6) { let fi = 1; P.forEach((p, i) => { if (dist(a, p) > dist(a, P[fi])) fi = i; }); return [...rdp(P.slice(0, fi + 1), eps).slice(0, -1), ...rdp(P.slice(fi), eps)]; }
  let bi = 0, bd = -1;
  for (let i = 1; i < P.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (P[i][1] - a[1]) - (b[1] - a[1]) * (P[i][0] - a[0])) / L; if (d > bd) { bd = d; bi = i; } }
  return bd > eps ? [...rdp(P.slice(0, bi + 1), eps).slice(0, -1), ...rdp(P.slice(bi), eps)] : [a, b];
}

if (process.env.RIG_DEBUG) {
  const col = { window: '#888', moon: '#555', star1: '#f0f', star2: '#f0f', scarf: '#e60', plateFrame: '#000', plateArt: '#b6f', ball: '#0a0', boots: '#06c', shelf: '#963', plant: '#2b2', server: '#f00', cable: '#f80', monitor: '#06f', code: '#0cc', wallFrames: '#a80', desk: '#444', mug: '#080', lamp: '#c60', flame: '#f00', man: '#08a', manHead: '#d00', hands: '#f0a', laptop: '#00a', mimiBody: '#a0a', mimiHead: '#e0e', mimiTail: '#f80', mimiEye: '#000', mimiEar: '#0f0', chair: '#880' };
  const body = Object.entries(SET).filter(([k]) => col[k]).flatMap(([k, v]) => v.map((s) => `<path d="${path(s.p)}" stroke="${col[k]}"/>`)).join('');
  writeFileSync(process.env.RIG_DEBUG, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(minX)} ${r(minY)} ${VW} ${VH}" width="${VW}" height="${VH}"><rect x="-999" y="-999" width="9999" height="9999" fill="#fff"/><g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</g>${Object.keys(col).map((k, i) => `<text x="${minX + 10 + (i % 10) * 120}" y="${maxY - 40 + Math.floor(i / 10) * 14}" font-size="13" fill="${col[k]}" font-family="sans-serif">${k}</text>`).join('')}</svg>`);
}

// ---------- pen schedule ----------
/** Greedy pen order from a start point: nearest loose end next, orient the stroke to start there. */
function penOrder(S, start) {
  const left = S.map((s) => ({ ...s, p: [...s.p] })), out = []; let at = start;
  while (left.length) {
    let bi = 0, br = false, bd = Infinity;
    left.forEach((s, i) => { for (const [q, rv] of [[s.p[0], false], [s.p[s.p.length - 1], true]]) { const d = dist(at, q); if (d < bd) { bd = d; bi = i; br = rv; } } });
    const s = left.splice(bi, 1)[0];
    if (br) s.p.reverse();
    out.push(s); at = s.p[s.p.length - 1];
  }
  return out;
}
// parts in pen order: [sets, draw start, draw end, pen start point]
const PARTS = [
  [['lamp'], 0.4, 1.35, [1725, 350]],
  [['flame'], 1.35, 1.6, [1728, 462]],
  [['man', 'manHead'], 3.4, 4.6, [1500, 165]],
  [['laptop', 'hands'], 4.6, 4.95, [1400, 410]],
  [['chair'], 4.95, 5.4, [1690, 490]],
  [['desk'], 5.4, 5.95, [1790, 562]],
  [['mimiBody', 'mimiHead', 'mimiTail', 'mimiEye', 'mimiEar'], 5.95, 6.6, [1232, 365]],
  [['mug'], 6.6, 6.85, [1075, 505]],
  [['monitor'], 7.0, 7.6, [1200, 330]],
  [['wallFrames'], 7.6, 8.3, [1400, 150]],
  [['server'], 8.3, 8.75, [950, 350]],
  [['cable'], 8.75, 9.15, [955, 365]],
  [['shelf'], 9.15, 10.2, [1005, 625]],
  [['plant'], 10.2, 10.7, [875, 160]],
  [['plateFrame'], 11.0, 11.8, [527, 40]],
  [['plateArt'], 11.8, 15.6, [400, 128]],
  [['ball'], 16.4, 16.8, [445, 590]],
  [['boots'], 16.8, 17.4, [470, 600]],
  [['scarf'], 17.5, 17.95, [150, 312]],
  [['window', 'moon', 'star1', 'star2'], 17.95, 19.0, [270, 345]],
  [['skyStars'], 19.0, 19.9, [176, 96]],
  [['cloud1'], CLOUDS.cloud1.t0, CLOUDS.cloud1.t1, [12, 44]],
  [['cloud2'], CLOUDS.cloud2.t0, CLOUDS.cloud2.t1, [12, 44]],
];
// retraction: everything rewinds in reverse draw order over [R0, R1], the lamp last, then the flame gutters
const R0 = 26.6, R1 = 28.6, D0 = 0.4, D1 = 19.9;
const rT = (t) => R1 - (Math.min(t, D1) - D0) / (D1 - D0) * (R1 - R0);
const FLAME_OUT = 28.9;
const KEEP = new Set(['lamp', 'flame']);
const NOJOIN = new Set(['mimiTail', 'boots', 'skyStars', 'cloud1', 'cloud2', 'mimiEye', 'flame']);
const SCHED = [];
for (const [sets, t0, t1, start] of PARTS) {
  const pool = sets.flatMap((k) => SET[k] || []);
  let S0;
  if (sets[0] === 'plateArt') { const lg = penOrder(pool.filter((s) => s.len >= 30), start); S0 = [...lg, ...penOrder(pool.filter((s) => s.len < 30), start)]; }
  else S0 = penOrder(pool, start);
  const S = [];
  // rejoin strokes the trace split at junctions: the pen keeps going when the next stroke starts where this one ended
  for (const s of S0) {
    const pv = S[S.length - 1];
    if (pv && pv.set === s.set && !NOJOIN.has(s.set) && dist(pv.p[pv.p.length - 1], s.p[0]) < 3) { pv.p = [...pv.p, ...s.p.slice(1)]; pv.len += s.len; }
    else S.push({ ...s, p: [...s.p] });
  }
  const total = S.reduce((a, s) => a + s.len, 0) || 1, lift = 0.1 * total / S.length;
  const unit = (t1 - t0) / (total + lift * (S.length - 1));
  let t = t0;
  for (const s of S) {
    const dur = Math.max(0.03, s.len * unit), a = t, b = t + dur; t += dur + lift * unit;
    SCHED.push({ s, a, b, r0: rT(b), r1: rT(a) });
  }
}
const span = (sets) => { const xs = SCHED.filter((x) => sets.includes(x.s.set)); return { a: Math.min(...xs.map((x) => x.a)), b: Math.max(...xs.map((x) => x.b)), r0: Math.min(...xs.map((x) => x.r0)), r1: Math.max(...xs.map((x) => x.r1)) }; };

// ---------- camera ----------
const DW = 1000;                        // camera distance to the desk plane at the wide shot (focal length = DW)
const ZS = { sky: 900, cloud: 700, wall: 380, shelf: 90, motesFar: 120, desk: 0, near: -70, motesMid: -100, motesNear: -200 };
// keys: time, plane, x, y on that plane to centre, zoom of the desk plane (1 = wide shot)
const onPlane = (z, x, y) => [CW[0] + (x - CW[0]) * (DW + z) / DW, CW[1] + (y - CW[1]) * (DW + z) / DW];
const K = [
  [0, 0, 1480, 440, 1.38], [2.3, 0, 1480, 440, 1.38], [4.4, 0, 1340, 410, 1.13], [6.3, 0, 1180, 395, 1.12],
  [8.4, 'shelf', 1010, 330, 1.2], [10.0, 'shelf', 905, 285, 1.24],
  [12.0, 'wall', 545, 270, 1.62], [15.5, 'wall', 520, 282, 1.72],
  [16.9, 'near', 480, 580, 1.42], [17.4, 'near', 470, 580, 1.42], [18.2, 'wall', 250, 330, 1.5], [19.3, 'wall', 160, 220, 1.8], [21.1, 'wall', 150, 205, 2.0],
  [23.4, 0, CW[0], CW[1], 1], [26.6, 0, CW[0], CW[1], 1],
  [27.9, 0, 1330, 420, 1.06], [29.1, 0, 1480, 440, 1.38], [30, 0, 1480, 440, 1.38],
].map(([t, pl, x, y, z]) => { const [px, py] = onPlane(typeof pl === 'string' ? ZS[pl] : pl, x, y); return [t, px, py, z]; });
/** Monotone cubic (Fritsch-Carlson): no overshoot, zero speed at holds and at both ends. */
function pchip(ts, vs) {
  const n = ts.length, h = [], del = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = ts[i + 1] - ts[i]; del[i] = (vs[i + 1] - vs[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) if (del[i - 1] * del[i] > 0) { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / del[i - 1] + w2 / del[i]); }
  return (t) => {
    let i = 0; while (i < n - 2 && t > ts[i + 1]) i++;
    const u = (t - ts[i]) / h[i], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h[i] * m[i + 1];
  };
}
/** Smooth a curve with a periodic gaussian so speed has no corners; the loop seam stays at rest. */
function smoothCurve(f, sigma = 0.4, hz = 200) {
  const N = T * hz, v = Array.from({ length: N }, (_, i) => f(i / hz)), R = Math.ceil(sigma * hz * 4);
  const w = Array.from({ length: 2 * R + 1 }, (_, j) => Math.exp(-0.5 * ((j - R) / (sigma * hz)) ** 2)), ws = w.reduce((a, c) => a + c, 0);
  const s = v.map((_, i) => w.reduce((a, c, j) => a + c * v[((i + j - R) % N + N) % N], 0) / ws);
  return (t) => { const x = ((t * hz) % N + N) % N, i = Math.floor(x), u = x - i; return s[i] * (1 - u) + s[(i + 1) % N] * u; };
}
const KT = K.map((k) => k[0]);
const cx = smoothCurve(pchip(KT, K.map((k) => k[1]))), cy = smoothCurve(pchip(KT, K.map((k) => k[2]))), cz = smoothCurve(pchip(KT, K.map((k) => k[3])));
function xf(z, t) {
  const Z = cz(t), g = Z * DW / (DW + Z * z), k = Z * (DW + z) / (DW + Z * z);
  return { tx: CW[0] + (CW[0] - cx(t)) * g, ty: CW[1] + (CW[1] - cy(t)) * g, k };
}
if (process.env.CAM_DUMP) writeFileSync(process.env.CAM_DUMP, JSON.stringify({ T, DW, CW, ZS, VW, VH, samples: Array.from({ length: 1601 }, (_, i) => { const t = i * T / 1600; return [t, cx(t), cy(t), cz(t)]; }) }));

// ---------- flicker, lamp state ----------
const FL = [[13, 0.42, 0.3], [34, 0.28, 1.9], [58, 0.2, 4.1], [21, 0.3, 2.6], [8, 0.2, 5.2]];   // cycles per T, weight, phase
const fl = (t) => { const s = FL.reduce((a, [n, w, p]) => a + w * Math.sin(2 * Math.PI * n * t / T + p), 0); return s / FL.reduce((a, f) => a + f[1], 0); };
const LIT0 = 1.6, LIT1 = 2.3, GUT0 = 28.4, GUT1 = 28.9;
const flameL = (t) => t < LIT0 ? 0.12 : t < GUT0 ? 0.12 + 0.88 * smooth(LIT0, LIT1, t) : 0.12 + 0.88 * (1 - smooth(GUT0, GUT1, t));
const flameA = (t) => 0.1 + 0.28 * (1 - smooth(LIT0, 2.9, t)) * (t < 8 ? 1 : 0) + 0.45 * smooth(28.0, 28.8, t);
const glowL = (t) => smooth(LIT0, 2.6, t) * (1 - smooth(28.3, 29.0, t));

// ---------- SMIL helpers (all empty in the still) ----------
let STILL = false;
const an = (attr, dur, values, keyTimes, extra = '') => STILL ? '' : `<animate attributeName="${attr}" dur="${num(dur, 3)}s" repeatCount="indefinite" values="${values}" keyTimes="${keyTimes}" ${extra}/>`;
const at = (type, dur, values, keyTimes, extra = '') => STILL ? '' : `<animateTransform attributeName="transform" type="${type}" dur="${num(dur, 3)}s" repeatCount="indefinite" values="${values}" keyTimes="${keyTimes}" ${extra}/>`;
const SPL = '0.45 0 0.55 1';
/** Samples of f over [0,T] at hz, as {values, keyTimes}. */
function sample(f, hz, fmt) {
  const N = Math.round(T * hz), v = [], k = [];
  for (let i = 0; i <= N; i++) { v.push(fmt(f(i * T / N))); k.push(num(i / N, 4)); }
  return { v: v.join(';'), k: k.join(';') };
}
/** sample(), then drop every keyframe the straight line between its neighbours already lands
 *  within `tol` of (each number in the formatted value, compared as written). Holds collapse to
 *  two keyframes and smooth stretches to a few, so the file shrinks and the motion does not change. */
function sampleS(f, hz, fmt, tol) {
  const N = Math.round(T * hz), out = [], vec = [];
  for (let i = 0; i <= N; i++) { const s = String(fmt(f(i * T / N))); out.push(s); vec.push(s.split(/[\s,]+/).map(Number)); }
  const keep = new Set([0, N]);
  const split = (a, b) => {
    let worst = 1, wi = -1;
    for (let i = a + 1; i < b; i++) {
      const u = (i - a) / (b - a);
      for (let d = 0; d < vec[i].length; d++) { const e = Math.abs(vec[i][d] - (vec[a][d] + (vec[b][d] - vec[a][d]) * u)) / tol; if (e > worst) { worst = e; wi = i; } }
    }
    if (wi >= 0) { keep.add(wi); split(a, wi); split(wi, b); }
  };
  split(0, N);
  const idx = [...keep].sort((x, y) => x - y);
  return { v: idx.map((i) => out[i]).join(';'), k: idx.map((i) => num(i / N, 4)).join(';') };
}
/** A depth layer: translate, scale, then the drawing offset, sampled from the camera. */
function layer(name, inner, z = ZS[name]) {
  if (STILL) return `<g id="${name}">${inner}</g>`;
  const a = sampleS((t) => xf(z, t), 12, (o) => `${num(o.tx, 1)} ${num(o.ty, 1)}`, 0.15), b = sampleS((t) => xf(z, t), 12, (o) => `${num(o.k, 4)}`, 0.00015);
  return `<g id="${name}">${at('translate', T, a.v, a.k)}<g>${at('scale', T, b.v, b.k)}<g transform="translate(${r(-CW[0])} ${r(-CW[1])})">${inner}</g></g></g>`;
}
/** A plane behind the wall, drawn inside the wall layer, with the extra parallax the pinhole gives it. */
function relPlane(z, inner) {
  if (STILL) return inner;
  const zw = ZS.wall;
  const a = sampleS((q) => { const s = xf(z, q), w = xf(zw, q); return `${num(CW[0] + (s.tx - w.tx) / w.k, 2)} ${num(CW[1] + (s.ty - w.ty) / w.k, 2)}`; }, 12, (v) => v, 0.1);
  const c = sampleS((q) => `${num(xf(z, q).k / xf(zw, q).k, 4)}`, 16, (v) => v, 0.00015);
  return `<g>${at('translate', T, a.v, a.k)}<g>${at('scale', T, c.v, c.k)}<g transform="translate(${r(-CW[0])} ${r(-CW[1])})">${inner}</g></g></g>`;
}
/** Rotate/scale about a pivot: translate(p) <anim> translate(-p). */
const about = (p, anims, inner) => `<g transform="translate(${r(p[0])} ${r(p[1])})"><g>${anims}<g transform="translate(${r(-p[0])} ${r(-p[1])})">${inner}</g></g></g>`;

// ---------- rigs ----------
/** Bend strokes about a base: the angle grows with distance from the base. One d keyframe every step
 *  across [on, off], rest elsewhere, on a single animate with dur = T. */
function bendRig(S, base, A, on, off, phase, step = 0.125, fall = 1.2) {
  const env = (t) => smooth(on, on + 0.6, t) * (1 - smooth(off - 0.6, off, t));
  const TT = [0, ...Array.from({ length: Math.round((off - on) / step) + 1 }, (_, i) => on + i * step), T];
  const L = Math.max(...S.flatMap((s) => s.p.map((p) => dist(base, p))));
  return { T: TT, d: S.map((s) => TT.map((t) => {
    const ph = phase(t) * env(t);
    return path(s.p.map((p) => { const sd = Math.min(1, dist(base, p) / L), th = A * ph * Math.pow(sd, fall), c = Math.cos(th), sn = Math.sin(th), dx = p[0] - base[0], dy = p[1] - base[1]; return [base[0] + dx * c - dy * sn, base[1] + dx * sn + dy * c]; }));
  })) };
}
const SCH = (set) => SCHED.filter((x) => x.s.set === set).map((x) => x.s);
const mimiS = span(['mimiBody']), scarfS = span(['scarf']);
const RIGS = {
  mimiTail: { S: SCH('mimiTail'), ...bendRig(SCH('mimiTail'), [1150, 548], 0.34, mimiS.b + 0.3, mimiS.r0 - 0.2, (t) => Math.sin(Math.PI * t)) },

};

// ---------- pastel washes ----------
/** A ragged watercolour bloom: a few lobes plus edge noise, seeded. */
function blob(cxp, cyp, rx, ry, sd) {
  let s = sd; const rn = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const N = 22, lob = 2 + Math.floor(rn() * 3), ph = rn() * 6.28, P = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI, k = 1 + 0.16 * Math.sin(lob * a + ph) + 0.1 * (rn() - 0.5) + (rn() < 0.12 ? 0.18 : 0);
    P.push([cxp + Math.cos(a) * rx * k, cyp + Math.sin(a) * ry * k]);
  }
  P.push(P[0], P[1], P[2]);
  return path(P).replace(/^M[^C]+/, (m) => m) + 'Z';
}
// [name, sets it blooms with, centre, radii, colour key, seed]
const WASH = [
  ['lamp', ['lamp'], [1726, 452], [120, 105], 'peach', 3],
  ['desk', ['desk'], [1300, 590], [330, 55], 'sand', 5],
  ['mimi', ['mimiBody'], [1198, 552], [88, 17], 'peach', 11],
  ['monitor', ['monitor'], [1135, 390], [80, 60], 'blue', 13],
  ['shelf', ['shelf'], [905, 420], [90, 220], 'sage', 17],
  ['plant', ['plant'], [910, 170], [80, 80], 'sage', 19],
  ['plate', ['plateArt'], [545, 285], [200, 170], 'lilac', 23],
  ['plate2', ['plateArt'], [470, 380], [110, 60], 'rose', 29],
  ['ball', ['ball', 'boots'], [500, 600], [190, 50], 'peach', 31],
  ['scarf', ['scarf'], [190, 430], [45, 115], 'rose', 37],
  ['window', ['window'], [148, 200], [125, 150], 'blue', 41],
];
const PAL = {
  dark: { op: 0.12, peach: '#ffc7a0', sand: '#e6d3b0', sage: '#b4d6b4', blue: '#a9c4ec', lilac: '#c9b5ec', rose: '#efb4c4' },
  light: { op: 0.16, peach: '#f0a678', sand: '#d9bf8f', sage: '#8fbf92', blue: '#8fb0de', lilac: '#b39ce0', rose: '#e39bb0' },
};

function draw(t) {
  const ink = t.name === 'dark' ? '#e8e6e3' : '#1f1d1a';
  const shade = t.name === 'dark' ? '#9a958e' : '#8a857d';
  const glow = t.accent, data = t.data, pal = PAL[t.name];
  const pathOf = (x, cls0 = '') => {
    const { s, a, b, r0, r1 } = x;
    // the lamp and its ember never leave, so the loop never passes through an empty frame:
    // the room draws out of the lamp and rewinds back into it
    if (KEEP.has(s.set)) return `<path d="${s.d || path(s.p)}"/>`;
    const cls = cls0 || (s.set === 'plateArt' ? ' class="pa"' : s.set === 'skyStars' ? ' class="st"' : s.set.startsWith('cloud') ? ' class="cl"' : s.set === 'code' ? ' class="cd"' : '');
    const rig = RIGS[s.set];
    let d = s.d || path(s.p), dAn = '';
    if (rig) {
      const vals = rig.d[rig.S.findIndex((q) => q.id === s.id)];
      d = vals[0]; dAn = an('d', T, vals.join(';'), rig.T.map((q) => kt(q)).join(';'));
    }
    const once = s.set === 'flame' || s.set.startsWith('cloud');
    const hide = s.set === 'flame' ? FLAME_OUT : s.set.startsWith('cloud') ? CLOUDS[s.set].out : r1;
    const offVals = once ? '1.05;1.05;0;0' : '1.05;1.05;0;0;-1.05;-1.05';
    const offKeys = once ? `0;${kt(a)};${kt(b)};1` : `0;${kt(a)};${kt(b)};${kt(r0)};${kt(r1)};1`;
    return `<path d="${d}" pathLength="1" stroke-dasharray="1 1.1" stroke-dashoffset="${STILL ? 0 : 1.05}"${STILL ? '' : ' opacity="0"'}${cls}>${an('stroke-dashoffset', T, offVals, offKeys)}${an('opacity', T, '0;1;0', `0;${kt(a)};${kt(hide)}`, 'calcMode="discrete"')}${dAn}</path>`;
  };
  const group = (...sets) => SCHED.filter((x) => sets.includes(x.s.set)).map((x) => pathOf(x)).join('');
  /** visible from a to hide, discrete, for overlays tied to a part */
  const vis = (a, hide, inner) => STILL ? inner : `<g opacity="0">${an('opacity', T, '0;1;0', `0;${kt(a)};${kt(hide)}`, 'calcMode="discrete"')}${inner}</g>`;

  // washes: bloom in (90 to 100 percent, opacity up) as the object draws, recede before its lines retract
  const washes = {};
  for (const [name, sets, c, rr, colk, sd] of WASH) {
    const S = span(sets), a = S.a + 0.15, b = Math.max(S.b, a + 0.9), out0 = S.r0 - 0.5, out1 = S.r0;
    const fill = `url(#w-${name})`;
    const body = `<path d="${blob(c[0], c[1], rr[0], rr[1], sd)}" style="fill:${fill};stroke:none"/><path d="${blob(c[0] + rr[0] * 0.18, c[1] - rr[1] * 0.12, rr[0] * 0.62, rr[1] * 0.6, sd + 101)}" style="fill:${fill};stroke:none" opacity=".7"/>`;
    const breathe = name === 'lamp' && !STILL ? (() => { const g = sample((q) => `${num(1 + 0.05 * fl(q) * glowL(q), 3)} ${num(1 + 0.05 * fl(q) * glowL(q), 3)}`, 8, (v) => v); return at('scale', T, g.v, g.k, 'additive="sum"'); })() : '';
    if (name === 'lamp' && !STILL) { washes[name] = `<g opacity="${pal.op}">${about(c, breathe, body)}</g>`; continue; }
    washes[name] = STILL ? `<g opacity="${pal.op}">${body}</g>` : `<g opacity="0">${an('opacity', T, `0;0;${pal.op};${pal.op};0;0`, `0;${kt(a)};${kt(b)};${kt(out0)};${kt(out1)};1`, `calcMode="spline" keySplines="${Array(5).fill(SPL).join(';')}"`)}${about(c, at('scale', T, '.9 .9;.9 .9;1 1;1 1;.96 .96;.9 .9', `0;${kt(a)};${kt(b)};${kt(out0)};${kt(out1)};1`) + breathe, body)}</g>`;
  }
  const washDefs = WASH.map(([name, , c, rr, colk]) => `<radialGradient id="w-${name}" gradientUnits="userSpaceOnUse" cx="${c[0]}" cy="${c[1]}" r="${Math.max(...rr) * 1.15}" gradientTransform="translate(${c[0]} ${c[1]}) scale(${num(rr[0] / Math.max(...rr), 3)} ${num(rr[1] / Math.max(...rr), 3)}) translate(${-c[0]} ${-c[1]})"><stop offset="0" stop-color="${pal[colk]}"/><stop offset=".5" stop-color="${pal[colk]}" stop-opacity=".8"/><stop offset=".78" stop-color="${pal[colk]}" stop-opacity=".3"/><stop offset=".92" stop-color="${pal[colk]}" stop-opacity=".1"/><stop offset="1" stop-color="${pal[colk]}" stop-opacity="0"/></radialGradient>`).join('');
  const W = (...n) => n.map((k) => washes[k]).join('');

  // ---- wall plane: window, sky, plate, wall frames, scarf ----
  const star = (name, c, per, ph) => about(c, at('scale', per, '1 1;1 1;0.4 0.4;1 1;1 1', '0;.55;.72;.9;1', `begin="${-ph}s"`), group(name));
  const comet = STILL ? '' : `<g clip-path="url(#glass)"><path d="M240 76L156 108" pathLength="1" stroke-dasharray="0.22 1.4" stroke-dashoffset="0.2" opacity="0" style="stroke-width:2.2">${an('stroke-dashoffset', T, '0.2;0.2;-0.95;-0.95', `0;${kt(20.6)};${kt(21.1)};1`)}${an('opacity', T, '0;1;0', `0;${kt(20.6)};${kt(21.11)}`, 'calcMode="discrete"')}</path></g>`;
  const skyStars = STILL ? group('skyStars') : SCHED.filter((x) => x.s.set === 'skyStars').map((x, i) => about(x.s.c, at('scale', T / (6 + (i % 4)), '1 1;1 1;0.35 0.35;1 1;1 1', '0;.5;.68;.86;1', `begin="${-(i * 0.7).toFixed(1)}s"`), pathOf(x))).join('');
  const cloudEl = (name) => {
    if (STILL) return '';
    const C = CLOUDS[name], x = SCHED.find((q) => q.s.set === name);
    const fill = `<path d="${CLOUD_D}" style="fill:${t.base};stroke:none" opacity="0">${an('opacity', T, '0;0;1;1;0;0', `0;${kt(x.a)};${kt(x.b)};${kt(C.out - 0.05)};${kt(C.out)};1`)}</path>`;
    return `<g transform="translate(${C.b[0]} ${C.b[1]}) scale(${C.sc})"><g>${at('translate', T, `0 0;0 0;${C.tx / C.sc} 0;${C.tx / C.sc} 0`, `0;${kt(C.d0)};${kt(C.d1)};1`)}${fill}${pathOf(x)}</g></g>`;
  };
  const sky = STILL ? skyStars : `<g clip-path="url(#glass)">${relPlane(ZS.sky, skyStars)}</g>`;
  const clouds = STILL ? '' : `<g clip-path="url(#glass)">${relPlane(ZS.cloud, cloudEl('cloud1') + cloudEl('cloud2'))}</g>`;
  const scarfG = STILL ? group('scarf') : (() => {
    const on = scarfS.b + 0.2, off = scarfS.r0 - 0.1, env = (q) => smooth(on, on + 0.6, q) * (1 - smooth(off - 0.6, off, q));
    const lift = (q) => env(q) * Math.pow(Math.max(0, Math.sin(2 * Math.PI * q / 5)), 2);
    const sk = sample((q) => -5 * lift(q), 6, (v) => num(v, 2)), sc = sample((q) => `1 ${num(1 - 0.025 * lift(q), 4)}`, 6, (v) => v);
    return `<g transform="translate(168 318)"><g>${at('skewX', T, sk.v, sk.k)}<g>${at('scale', T, sc.v, sc.k)}<g transform="translate(-168 -318)">${group('scarf')}</g></g></g></g>`;
  })();
  const wall = layer('wall', `${W('window', 'plate', 'plate2', 'scarf')}${sky}${star('star1', [200, 139], 2, 0)}${star('star2', [83, 252], T / 8, 1.1)}${group('moon')}${clouds}${group('window')}${comet}${group('plateFrame', 'plateArt', 'wallFrames')}${scarfG}`);

  // ---- shelf plane: shelf, plant (sways), server with blinking status lights, cable ----
  const plantSw = about([878, 162], at('rotate', T / 5, '0;1.6;0;-1.2;0', '0;.25;.5;.75;1', `calcMode="spline" keySplines="${Array(4).fill(SPL).join(';')}"`), group('plant'));
  const srv = span(['server']);
  const LEDS = [[881, 356], [900, 354], [916, 358], [928, 355]];
  const pat = ['1;.15;1;1;.15;1', '1;1;.2;1;1;1', '.2;1;1;.2;1;1', '1;1;1;.15;1;.2'];
  const leds = LEDS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.6" class="led" opacity="1">${an('opacity', T / 10, pat[i], '0;.18;.36;.55;.74;1', 'calcMode="discrete"')}</circle><circle cx="${x}" cy="${y}" r="3.4" class="ring"/>`).join('');
  const sh = span(['shelf']);
  const [ox0, oy0, ox1, oy1] = (() => { const B = SET.shelf.map(bbox); return [Math.min(...B.map((b) => b[0])), Math.min(...B.map((b) => b[1])), Math.max(...B.map((b) => b[2])), Math.max(...B.map((b) => b[3]))]; })();
  const occ = STILL ? '' : `<path d="M${r(ox0)} ${r(oy0)}H${r(ox1)}V${r(oy1)}H${r(ox0)}Z" style="fill:${t.base};stroke:none" opacity="0">${an('opacity', T, '0;0;1;1;0;0', `0;${kt(sh.a)};${kt(sh.b)};${kt(sh.r0)};${kt(sh.r1)};1`)}</path>`;
  const shelf = layer('shelf', `${occ}${W('shelf', 'plant')}${group('shelf')}${plantSw}${group('server', 'cable')}${vis(srv.b, srv.r1, leds)}`);

  // ---- desk plane ----
  const hs = Array.from({ length: 24 }, () => `${num((rnd() - 0.5) * 3, 1)} ${num((rnd() - 0.5) * 2.4, 1)}`);
  const hands = STILL ? group('hands', 'laptop') : `<g>${at('translate', 2, hs.join(';'), hs.map((_, i) => num(i / 24, 4)).join(';'), 'calcMode="discrete"')}${group('hands')}</g>${group('laptop')}`;
  const nine = Array.from({ length: 9 }, (_, i) => num(i / 8, 3)).join(';');
  const tilt = Array.from({ length: 9 }, (_, i) => `${num(1.4 * Math.sin(2 * Math.PI * i / 8), 2)} 1510 305`).join(';');
  const breathe = Array.from({ length: 9 }, (_, i) => `1 ${num(1 + 0.007 * Math.sin(2 * Math.PI * i / 8), 4)}`).join(';');
  const man = about([1550, 562], at('scale', T / 6, breathe, nine), `${group('man')}<g>${at('rotate', T / 3, tilt, nine)}${group('manHead')}</g>`);
  const headK = `0;${kt(8.6)};${kt(9.8)};${kt(21.8)};${kt(22.9)};1`, SP5 = Array(5).fill(SPL).join(';');
  const blink = about([1246.5, 391], at('scale', T, '1 1;1 1;1 .12;1 1;1 1;1 .12;1 1;1 1', `0;${kt(13.1)};${kt(13.18)};${kt(13.3)};${kt(24.1)};${kt(24.18)};${kt(24.3)};1`), group('mimiEye'));
  const ear = about([1214, 389], at('rotate', T, '0;0;-9;4;0;0;-9;4;0;0', `0;${kt(12.2)};${kt(12.26)};${kt(12.34)};${kt(12.46)};${kt(23.0)};${kt(23.06)};${kt(23.14)};${kt(23.26)};1`), group('mimiEar'));
  const head = `<g>${at('rotate', T, '0 1215 428;0 1215 428;-9 1215 428;-9 1215 428;0 1215 428;0 1215 428', headK, `calcMode="spline" keySplines="${SP5}"`)}${group('mimiHead')}${blink}${ear}</g>`;
  const steam = STILL ? '' : (() => {
    const Wp = [['M0 0C-7-12 7-22 0-34C-7-46 6-54 1-66', T / 5, 0, -9, 1], ['M0 0C6-10-6-24 2-36C8-48-4-58 0-72', T / 4, 1.7, 0, 1.15], ['M0 0C-5-9 6-20-1-30C-6-40 4-50-2-58', T / 6, 3.1, 10, 0.85]];
    const wisps = Wp.map(([d, per, ph, dx, sc]) => `<g transform="translate(${1048 + dx} 494) scale(${sc})"><path d="${d}" pathLength="1" stroke-dasharray="0.5 2" stroke-dashoffset="0.5" opacity="0" style="stroke-width:1.8;stroke:${shade}"><animate attributeName="stroke-dashoffset" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${-ph}s" values="0.5;-1" keyTimes="0;1"/><animate attributeName="opacity" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${-ph}s" values="0;.8;.8;0" keyTimes="0;.25;.7;1"/><animateTransform attributeName="transform" type="translate" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${-ph}s" values="0 0;${dx > 0 ? 3 : -3} -10"/></path></g>`).join('');
    const m = span(['mug']);
    return vis(m.b, m.r0, wisps);
  })();
  // code on the second monitor: lines type on in step with his hands and scroll up, clipped to the screen
  const mon = span(['monitor']);
  const code = (() => {
    const N = 15, LH = 9, per = 1, X = 1084, Y = 352;
    let s2 = 3; const rn = () => ((s2 = (s2 * 48271) % 2147483647) / 2147483647);
    const lines = Array.from({ length: N }, (_, i) => ({ ind: [0, 0, 6, 6, 12, 6, 0][Math.floor(rn() * 7)], w: 14 + rn() * 58 }));
    const row = (l, i, off, live) => {
      const y = Y + (i + off) * LH, x0 = X + l.ind;
      const k0 = (i % N) / N, k1 = Math.min(1, k0 + 0.8 / N);
      if (!live || STILL) return `<path d="M${num(x0, 1)} ${y}h${num(l.w, 1)}" class="cd"/>`;
      const dash = an('stroke-dashoffset', N * per, '1;1;0;0', `0;${num(k0, 4)};${num(k1, 4)};1`);
      return `<path d="M${num(x0, 1)} ${y}h${num(l.w, 1)}" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" class="cd">${dash}</path>`;
    };
    // a static copy one page above so the scroll wraps seamlessly; each live line types on at the cursor row
    const rows = lines.map((l, i) => row(l, i, -N, false) + row(l, i, 0, true)).join('');
    const steps = Array.from({ length: N + 1 }, (_, i) => `0 ${-(i * LH) + 6 * LH}`);
    const scroll = at('translate', N * per, steps.join(';'), steps.map((_, i) => num(i / N, 4)).join(';'), 'calcMode="discrete"');
    return `<g clip-path="url(#screen)"><g transform="translate(0 0)"><g>${scroll}${rows}</g></g></g>`;
  })();
  const fv = sample((q) => `${num(flameL(q) * (1 - 0.3 * flameA(q) * fl(q)), 3)} ${num(flameL(q) * (1 + flameA(q) * fl(q)), 3)}`, 16, (v) => v);
  const flame = about([1728, 462], at('scale', T, fv.v, fv.k), group('flame'));
  const gO = sample((q) => glowL(q) * Math.min(1, 0.9 + 0.4 * flameA(q) * fl(q)), 16, (v) => num(v, 3));
  const gS = sample((q) => (0.35 + 0.65 * glowL(q)) * (1 + 0.1 * flameA(q) * fl(q)), 16, (v) => `${num(v, 3)} ${num(v, 3)}`);
  const glowEl = `<g transform="translate(1728 440)"><g>${at('scale', T, gS.v, gS.k)}<circle r="120" fill="url(#gl)" opacity="${STILL ? 1 : 0}">${an('opacity', T, gO.v, gO.k)}</circle></g></g>`;
  const desk = layer('desk', `${W('desk', 'mimi', 'monitor', 'lamp')}${glowEl}${group('desk', 'monitor')}${vis(mon.b, mon.r0, code)}${group('mug')}${steam}${man}${hands}${group('mimiBody')}${head}${group('lamp')}${flame}${group('mimiTail')}`);

  // ---- near plane: chair, ball (rolls once in the hold and settles), boots (a lace twitches) ----
  const SP4 = `calcMode="spline" keySplines="${Array(4).fill(SPL).join(';')}"`, RK = `0;${kt(23.6)};${kt(24.5)};${kt(24.9)};1`;
  const ballRoll = STILL ? group('ball') : `<g transform="translate(392 592)"><g>${at('translate', T, '0 0;0 0;7 0;6 0;6 0', RK, SP4)}<g>${at('rotate', T, '0;0;16;14;14', RK, SP4)}<g transform="translate(-392 -592)">${group('ball')}</g></g></g></g>`;
  const laceS = SCHED.filter((x) => x.s.set === 'boots' && bbox(x.s)[1] > 615), bootRest = SCHED.filter((x) => x.s.set === 'boots' && bbox(x.s)[1] <= 615);
  const lace = about([530, 628], at('rotate', T, '0;0;-4;2;0;0;-3;0;0', `0;${kt(24.0)};${kt(24.12)};${kt(24.28)};${kt(24.5)};${kt(25.7)};${kt(25.82)};${kt(26.05)};1`), laceS.map((x) => pathOf(x)).join(''));
  const near = layer('near', `${W('ball')}${group('chair')}${ballRoll}${bootRest.map((x) => pathOf(x)).join('')}${lace}`);

  // dust motes in the lamp light, three depth bins
  const lit = sampleS((q) => glowL(q), 10, (v) => num(v, 2), 0.006);
  const mote = (n, per, rise, size, op) => {
    let s = '';
    const KK = 12;
    for (let i = 0; i < n; i++) {
      const x = 1728 + (rnd() - 0.5) * 460, y = 440 + (rnd() - 0.2) * 260, ph = rnd() * per, dx = (rnd() - 0.5) * 16;
      if (STILL) { s += `<circle cx="${num(x, 1)}" cy="${num(y, 1)}" r="${size}" opacity="${op * 0.8}"/>`; continue; }
      const vals = Array.from({ length: KK + 1 }, (_, k) => { const u = k / KK, px = x + dx * u, py = y - rise * u, d2 = (px - 1728) ** 2 + (py - 440) ** 2, trap = Math.min(1, u / 0.2, (1 - u) / 0.2); return num(Math.min(1, op * trap * (0.45 + Math.exp(-d2 / (2 * 110 * 110)))), 2); }).join(';');
      s += `<circle cx="${num(x, 1)}" cy="${num(y, 1)}" r="${size}" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${num(-ph, 2)}s" values="0 0;${num(dx, 1)} ${-rise}"/><animate attributeName="opacity" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${num(-ph, 2)}s" values="${vals}" keyTimes="${Array.from({ length: KK + 1 }, (_, k) => num(k / KK, 3)).join(';')}"/></circle>`;
    }
    return `<g class="mt">${an('opacity', T, lit.v, lit.k)}${s}</g>`;
  };
  const mFar = layer('motesFar', mote(6, T / 2, 70, 1.4, 0.5));
  const mMid = layer('motesMid', mote(7, T / 5, 55, 1.9, 0.6));
  const mNear = layer('motesNear', mote(5, T / 5, 80, 2.6, 0.55));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(minX)} ${r(minY)} ${VW} ${VH}" width="${Math.round(VW / 2)}" height="${Math.round(VH / 2)}" role="img" aria-labelledby="t d">
<title id="t">Anzal and Mimi, drawn in ink</title>
<desc id="d">A hand-drawn film in pen with faint pastel washes. An oil lamp glows low in the dark and its flame catches. The camera pulls back to a young man seen from behind at a laptop, his cat Mimi on the desk, a mug, a second monitor where code appears as he types, a small home server with blinking lights and a bookshelf with a plant. It drifts left to a framed engraving of a knight riding with a small cat, which draws itself in like a plate being engraved, then down to a football and a pair of boots, a striped scarf on the window latch, and the window with the moon, clouds and a shooting star. The room lives for a moment, then the lines draw back into the lamp.</desc>
<defs><radialGradient id="gl"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset=".5" stop-color="${glow}" stop-opacity=".16"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>${washDefs}
<clipPath id="glass"><rect x="52" y="68" width="194" height="266"/></clipPath><clipPath id="screen"><rect x="1072" y="340" width="122" height="84"/></clipPath>
</defs>
<style>path{fill:none;stroke:${ink};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.pa{stroke:${shade};stroke-width:1.7}.st{stroke-width:1.5}.cl{stroke-width:1.8}.cd{stroke:${shade};stroke-width:2.2}.mt circle{fill:${glow}}.led{fill:${data}}.ring{fill:none;stroke:${ink};stroke-width:1.2}</style>
${STILL ? '' : '<g id="film">'}${wall}${shelf}${mFar}${desk}${near}${mMid}${mNear}${STILL ? '' : '</g>'}${STILL ? '' : '<!--STILL-->'}
</svg>
`;
}
const still = (t) => { STILL = true; const s = draw(t); STILL = false; return s; };
// Reduced motion lives inside the film itself. GitHub's signed-in <themed-picture>
// rewrites any <source> whose media mentions prefers-color-scheme, which drops a
// combined "reduced-motion and dark" query and made the still win for everyone.
// So the README picks only light or dark, and each film carries its own still
// frame that a prefers-reduced-motion media query swaps in.
const embedStill = (film, stillSvg) => {
  const body = stillSvg.slice(stillSvg.indexOf('</style>') + 8, stillSvg.lastIndexOf('</svg>')).trim()
    .replace(/<g id="[^"]*">/g, '<g>');
  const css = '<style>#still{display:none}@media (prefers-reduced-motion: reduce){#film{display:none}#still{display:inline}}</style>';
  return film.replace('<!--STILL-->', `${css}<g id="still">${body}</g>`);
};
for (const t of [LIGHT, DARK]) {
  const b = still(t), a = embedStill(draw(t), b);
  console.log(write(`assets/v3/hero-line-${t.name}.svg`, a), (a.length / 1024).toFixed(0) + ' KB');
  console.log(write(`assets/v3/hero-line-${t.name}-still.svg`, b), (b.length / 1024).toFixed(0) + ' KB');
}
