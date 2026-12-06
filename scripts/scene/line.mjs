/**
 * Hero film: a short looping hand-drawn film with a multiplane camera.
 * Strokes come from scripts/scene/trace.py (centerline trace of pen drawings) in data/hero-strokes.json
 * and data/hero-plant.json. Everything is SMIL, so it runs inside an <img> on GitHub with no script.
 *
 * Depth: each plane sits at its own distance from a pinhole camera. A layer at depth z projects with
 * scale f/(dist+z). Each layer is pre-compensated so the WIDE pose lands exactly on the original
 * drawing, then the camera dollies and trucks and near layers move faster than far ones.
 * Story, one camera move over T seconds: the pen draws the lamp, the flame catches, the camera pulls
 * back while the pen draws the desk, Mimi, the wall shadows and the window, the wide shot lives for a
 * moment, then the lines retract into the pen in reverse order and the camera returns to the lamp.
 * Run: node scripts/scene/line.mjs   (RIG_DEBUG=<file.svg> also writes a rig colour map)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { DARK, LIGHT, write, ROOT } from '../v3/primer.mjs';
import { join } from 'node:path';

const D = JSON.parse(readFileSync(join(ROOT, 'data/hero-strokes.json'), 'utf8'));
const PL = JSON.parse(readFileSync(join(ROOT, 'data/hero-plant.json'), 'utf8'));
const PFILL = JSON.parse(readFileSync(join(ROOT, 'data/hero-plant-fill.json'), 'utf8'));
const T = 26;
const r = (n) => Math.round(n * 10) / 10;
const num = (x, d = 2) => String(parseFloat(x.toFixed(d)));
const kt = (t) => num(t / T, 4);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const smooth = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** The source draws the wall shadow as a dashed line. Each dash traces as its own stroke, which
 *  draws on like stipple. Chain dashes whose ends nearly touch and keep heading the same way into
 *  one continuous line, so the shadow draws as smoothly as the rest. */
function joinDashes(S, GAP = 12, TURN = 0.45) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const dir = (a, b) => { const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const used = new Array(S.length).fill(false), out = [];
  // tail direction from the last few points, so one wobbly point does not steer the chain
  const tailDir = (P) => dir(P[Math.max(0, P.length - 4)], P[P.length - 1]);
  const extend = (P) => {
    for (;;) {
      const end = P[P.length - 1], td = tailDir(P);
      let best = -1, rev = false, bd = GAP;
      S.forEach((s, j) => {
        if (used[j]) return;
        for (const [q, rv] of [[s.p[0], false], [s.p[s.p.length - 1], true]]) {
          const d = dist(end, q);
          if (d >= bd) continue;
          const sp = rv ? [...s.p].reverse() : s.p;
          const nd = dir(sp[0], sp[Math.min(3, sp.length - 1)]);
          const gd = d > 1 ? dir(end, q) : nd;
          if (td[0] * nd[0] + td[1] * nd[1] < TURN || td[0] * gd[0] + td[1] * gd[1] < TURN) continue;
          best = j; rev = rv; bd = d;
        }
      });
      if (best < 0) return P;
      used[best] = true;
      P.push(...(rev ? [...S[best].p].reverse() : S[best].p));
    }
  };
  S.forEach((s, i) => {
    if (used[i]) return;
    used[i] = true;
    let P = extend([...s.p]);
    P = extend(P.reverse());
    const len = P.slice(1).reduce((a, p, k) => a + dist(P[k], p), 0);
    out.push({ g: s.g, p: P, len });
  });
  // pen order: start top-left, then the nearest loose end
  const ordered = []; let at = [0, 0];
  while (out.length) {
    let bi = 0, br = false, bd = Infinity;
    out.forEach((s, i) => { for (const [q, rv] of [[s.p[0], false], [s.p[s.p.length - 1], true]]) { const d = dist(at, q); if (d < bd) { bd = d; bi = i; br = rv; } } });
    const s = out.splice(bi, 1)[0];
    if (br) s.p.reverse();
    ordered.push(s); at = s.p[s.p.length - 1];
  }
  return ordered;
}
{
  const sh = joinDashes(D.strokes.filter((s) => s.g === 'shadow'));
  console.log(`shadow: ${D.strokes.filter((s) => s.g === 'shadow').length} dashes -> ${sh.length} lines`);
  D.strokes = [...D.strokes.filter((s) => s.g !== 'shadow'), ...sh];
}


// ---------- view: crop to the drawing with a margin (wide shot) ----------
const LAMP = { x: 1728, y: 462 };    // flame base in drawing space
const all = D.strokes.flatMap((s) => s.p);
const minX = Math.min(...all.map((p) => p[0])) - 40, maxX = Math.max(Math.max(...all.map((p) => p[0])) + 40, 1765 + 150);
const minY = Math.min(...all.map((p) => p[1])) - 20, maxY = Math.min(D.h, Math.max(...all.map((p) => p[1])) + 4);
const VW = r(maxX - minX), VH = r(maxY - minY);
const CW = [minX + VW / 2, minY + VH / 2];

// ---------- classify strokes into sets ----------
const bbox = (s) => { const x = s.p.map((p) => p[0]), y = s.p.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const inside = (s, [x0, y0, x1, y1]) => { const b = bbox(s); return b[0] >= x0 && b[1] >= y0 && b[2] <= x1 && b[3] <= y1; };
const cen = (s) => { const b = bbox(s); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
const SET = {};
let SID = 0;
const put = (name, s) => { s.set = name; s.id = SID++; (SET[name] ||= []).push(s); };
for (const s of D.strokes) {
  const c = cen(s);
  if (s.g === 'window') {
    if (inside(s, [183, 118, 218, 160])) put('star1', s);
    else if (inside(s, [68, 238, 98, 270])) put('star2', s);
    else if (inside(s, [68, 94, 134, 178])) put('moon', s);
    else put('window', s);
  } else if (s.g === 'shadow') {
    if (c[0] <= 522 && c[1] > 455) put('scat', s);
    else put('knight', s);
  } else if (inside(s, [1708, 408, 1750, 470])) put('flame', s);
  else if (inside(s, [1676, 340, 1776, 562])) put('lamp', s);
  else if (inside(s, [992, 488, 1092, 552])) put('mug', s);
  else if (inside(s, [1243, 389, 1250, 393])) put('mimiEye', s);
  else if (inside(s, [1206, 378, 1219, 390])) put('mimiEar', s);
  else if (inside(s, [1186, 354, 1282, 434])) put('mimiHead', s);
  else if (inside(s, [1096, 540, 1172, 668])) put('mimiTail', s);
  else if (inside(s, [1118, 354, 1284, 562])) put('mimiBody', s);
  else if (inside(s, [1324, 494, 1394, 554])) put('hands', s);
  else if (inside(s, [1280, 400, 1408, 562])) put('laptop', s);
  else if (inside(s, [1462, 484, 1694, 676])) put('chair', s);
  else if (c[0] < 1060 || c[0] > 1725 || (bbox(s)[3] - bbox(s)[1] <= 8 && bbox(s)[2] - bbox(s)[0] >= 100)) put('desk', s);
  else if (inside(s, [1418, 160, 1600, 312])) put('manHead', s);
  else put('man', s);
}
for (const s of PL.strokes) put('plant', s);
// extra stars on a far plane behind the window, and two thin clouds (hand-made shapes, no new traced drawing)
for (const [x, y, rr] of [[176, 96, 3.4], [224, 176, 3], [121, 229, 3.2], [206, 264, 3.6], [92, 304, 2.8], [228, 308, 3], [176, 302, 2.6], [126, 80, 2.6]])
  put('skyStars', { g: 'sky', p: [[x - rr, y], [x, y + rr]], d: `M${x - rr} ${y}L${x + rr} ${y}M${x} ${y - rr}L${x} ${y + rr}`, len: rr * 4, c: [x, y] });
const CLOUD_D = 'M12 44C-4 44 -6 26 10 24C8 10 28 2 40 12C48 -2 72 0 78 16C96 12 106 32 92 40C100 46 94 50 84 50L12 50C8 50 12 44 12 44Z';
const CLOUDS = { cloud1: { b: [28, 100], sc: 1, t0: 12.0, t1: 12.9, tx: 250, d0: 12.0, d1: 22.0, out: 22.2 }, cloud2: { b: [34, 150], sc: 0.75, t0: 13.4, t1: 14.1, tx: 330, d0: 13.4, d1: 22.5, out: 22.65 } };
for (const k of Object.keys(CLOUDS)) put(k, { g: 'sky', p: [[12, 44], [12, 50]], d: CLOUD_D, len: 300 });
console.log(Object.entries(SET).map(([k, v]) => `${k}:${v.length}`).join(' '));

if (process.env.RIG_DEBUG) {
  const col = { window: '#888', star1: '#f0f', star2: '#f0f', knight: '#0aa', scat: '#06c', scatTail: '#f80', flame: '#f00', lamp: '#c60', mug: '#080', mimiHead: '#e0e', mimiTail: '#f80', mimiBody: '#a0a', hands: '#f00', laptop: '#06f', chair: '#880', desk: '#444', manHead: '#d00', man: '#08a', plant: '#0a0' };
  const dbg = SET.plant ? '' : '';
  const body = Object.entries(SET).filter(([k]) => k !== 'plant').flatMap(([k, v]) => v.map((s) => `<path d="${path(s.p)}" stroke="${col[k]}"/>`)).join('');
  writeFileSync(process.env.RIG_DEBUG, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(minX)} ${r(minY)} ${VW} ${VH}" width="${VW}" height="${VH}"><rect x="-999" y="-999" width="9999" height="9999" fill="#fff"/><g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</g>${Object.keys(col).map((k, i) => `<text x="${minX + 10 + (i % 6) * 150}" y="${minY + 12 + Math.floor(i / 6) * 16}" font-size="13" fill="${col[k]}" font-family="sans-serif">${k}</text>`).join('')}</svg>`);
}

/** Catmull-Rom through the points, as cubic Beziers. */
function path(P) {
  if (P.length === 2) return `M${r(P[0][0])} ${r(P[0][1])}L${r(P[1][0])} ${r(P[1][1])}`;
  let d = `M${r(P[0][0])} ${r(P[0][1])}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0])} ${r(c1[1])} ${r(c2[0])} ${r(c2[1])} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d;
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
// parts in pen order: [sets, window start, window end, pen start point]
const PARTS = [
  [['lamp'], 0.4, 1.35, [1725, 350], [24.2, 25.5]],
  [['flame'], 1.35, 1.6, [1728, 462], null],
  [['man', 'manHead'], 4.25, 5.4, [1500, 165], [23.55, 23.95]],
  [['laptop', 'hands'], 5.4, 5.75, [1400, 410], [23.52, 23.64]],
  [['chair'], 5.75, 6.2, [1690, 490], [23.48, 23.56]],
  [['desk'], 6.2, 6.75, [1790, 562], [23.4, 23.52]],
  [['mimiBody', 'mimiHead', 'mimiTail', 'mimiEye', 'mimiEar'], 6.75, 7.4, [1232, 365], [23.2, 23.45]],
  [['mug'], 7.4, 7.65, [1075, 505], [23.15, 23.22]],
  [['knight'], 7.65, 9.5, [600, 97], [22.9, 23.2]],
  [['scat'], 9.5, 10.1, [522, 480], [22.85, 22.97]],
  [['window', 'moon', 'star1', 'star2'], 10.1, 11.5, [28, 52], [22.65, 22.95]],
  [['plant'], 8.25, 9.5, [260, 1000], [11.6, 12.15]],
  [['skyStars'], 12.3, 14.0, [176, 96], [22.6, 22.9]],
  [['cloud1'], CLOUDS.cloud1.t0, CLOUDS.cloud1.t1, [12, 44], null],
  [['cloud2'], CLOUDS.cloud2.t0, CLOUDS.cloud2.t1, [12, 44], null],
];
const FLAME_OUT = 25.3;
const SCHED = [];
for (const [sets, t0, t1, start, rw] of PARTS) {
  const S = penOrder(sets.flatMap((k) => SET[k] || []), start);
  const total = S.reduce((a, s) => a + s.len, 0) || 1, lift = 0.1 * total / S.length;
  const unit = (t1 - t0) / (total + lift * (S.length - 1));
  let t = t0;
  for (const s of S) {
    const dur = Math.max(0.03, s.len * unit), a = t, b = t + dur; t += dur + lift * unit;
    const x = { s, a, b };
    if (rw) { const k = (rw[1] - rw[0]) / (t1 - t0); x.r0 = rw[1] - (b - t0) * k; x.r1 = rw[1] - (a - t0) * k; }
    SCHED.push(x);
  }
}

// ---------- camera ----------
// keys: time, truck x, truck y (drawing px on the desk plane), zoom of the desk plane (1 = wide shot)
const KEYS = [
  [0, 1480, 440, 1.38], [2.3, 1480, 440, 1.38], [4.25, 1320, 400, 1.12], [5.75, 1150, 395, 1.1],
  [6.9, 980, 385, 1.1], [10.0, 560, 305, 1.16], [11.5, 330, 262, 1.24],
  [14.0, -25, 150, 2.4], [17.4, -60, 140, 2.55], [19.6, CW[0], CW[1], 1], [22.6, CW[0], CW[1], 1],
  [23.9, 1330, 420, 1.06], [25.1, 1480, 440, 1.38], [26, 1480, 440, 1.38],
];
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
function smoothCurve(f, sigma = 0.36, hz = 200) {
  const N = T * hz, v = Array.from({ length: N }, (_, i) => f(i / hz)), R = Math.ceil(sigma * hz * 4);
  const w = Array.from({ length: 2 * R + 1 }, (_, j) => Math.exp(-0.5 * ((j - R) / (sigma * hz)) ** 2)), ws = w.reduce((a, c) => a + c, 0);
  const s = v.map((_, i) => w.reduce((a, c, j) => a + c * v[((i + j - R) % N + N) % N], 0) / ws);
  return (t) => { const x = ((t * hz) % N + N) % N, i = Math.floor(x), u = x - i; return s[i] * (1 - u) + s[(i + 1) % N] * u; };
}
const KT = KEYS.map((k) => k[0]);
const cx = smoothCurve(pchip(KT, KEYS.map((k) => k[1]))), cy = smoothCurve(pchip(KT, KEYS.map((k) => k[2]))), cz = smoothCurve(pchip(KT, KEYS.map((k) => k[3])));
const DW = 1000;                        // camera distance to the desk plane at the wide shot (focal length = DW)
const ZS = { sky: 900, cloud: 700, wall: 500, motesFar: 250, desk: 0, chair: -70, motesMid: -100, motesNear: -200, plant: -300 };
function xf(z, t) {
  const Z = cz(t), g = Z * DW / (DW + Z * z), k = Z * (DW + z) / (DW + Z * z);
  return { tx: CW[0] + (CW[0] - cx(t)) * g, ty: CW[1] + (CW[1] - cy(t)) * g, k };
}

if (process.env.CAM_DUMP) writeFileSync(process.env.CAM_DUMP, JSON.stringify({ T, DW, CW, ZS, samples: Array.from({ length: 1601 }, (_, i) => { const t = i * T / 1600; return [t, cx(t), cy(t), cz(t), DW / cz(t)]; }) }));

// ---------- flicker, lamp state ----------
const FL = [[13, 0.42, 0.3], [34, 0.28, 1.9], [58, 0.2, 4.1], [21, 0.3, 2.6], [8, 0.2, 5.2]];   // cycles per T, weight, phase
const fl = (t) => { const s = FL.reduce((a, [n, w, p]) => a + w * Math.sin(2 * Math.PI * n * t / T + p), 0); return s / FL.reduce((a, f) => a + f[1], 0); };
const LIT0 = 1.6, LIT1 = 2.3, GUT0 = 24.8, GUT1 = 25.3;
const flameL = (t) => t < LIT0 ? 0.12 : t < GUT0 ? 0.12 + 0.88 * smooth(LIT0, LIT1, t) : Math.max(0.02, 1 * (1 - smooth(GUT0, GUT1, t)));
const flameA = (t) => 0.1 + 0.28 * (1 - smooth(LIT0, 2.9, t)) * (t < 8 ? 1 : 0) + 0.45 * smooth(24.4, 25.2, t);
const glowL = (t) => smooth(LIT0, 2.6, t) * (1 - smooth(24.7, 25.4, t));

// ---------- SMIL helpers (all empty in the still) ----------
let STILL = false;
const an = (attr, dur, values, keyTimes, extra = '') => STILL ? '' : `<animate attributeName="${attr}" dur="${dur}s" repeatCount="indefinite" values="${values}" keyTimes="${keyTimes}" ${extra}/>`;
const at = (type, dur, values, keyTimes, extra = '') => STILL ? '' : `<animateTransform attributeName="transform" type="${type}" dur="${dur}s" repeatCount="indefinite" values="${values}" keyTimes="${keyTimes}" ${extra}/>`;
const SPL = '0.45 0 0.55 1';
/** Samples of f over [0,T] at hz, as {values, keyTimes}. */
function sample(f, hz, fmt) {
  const N = Math.round(T * hz), v = [], k = [];
  for (let i = 0; i <= N; i++) { v.push(fmt(f(i * T / N))); k.push(num(i / N, 4)); }
  return { v: v.join(';'), k: k.join(';') };
}
/** A depth layer: translate, scale, then the drawing offset, sampled from the camera. */
function layer(name, inner, z = ZS[name]) {
  if (STILL) return `<g id="${name}">${inner}</g>`;
  const a = sample((t) => xf(z, t), 12, (o) => `${num(o.tx, 1)} ${num(o.ty, 1)}`), b = sample((t) => xf(z, t), 12, (o) => `${num(o.k, 4)}`);
  return `<g id="${name}">${at('translate', T, a.v, a.k)}<g>${at('scale', T, b.v, b.k)}<g transform="translate(${r(-CW[0])} ${r(-CW[1])})">${inner}</g></g></g>`;
}
/** A plane that sits behind or in front of the wall, drawn inside the wall layer: it gets the extra shift and
 *  scale that the pinhole camera gives it relative to the wall, so stars and clouds have parallax. */
function relPlane(z, inner) {
  if (STILL) return inner;
  const zw = ZS.wall;
  const a = sample((q) => { const s = xf(z, q), w = xf(zw, q); return `${num(CW[0] + (s.tx - w.tx) / w.k, 2)} ${num(CW[1] + (s.ty - w.ty) / w.k, 2)}`; }, 12, (v) => v);
  const c = sample((q) => `${num(xf(z, q).k / xf(zw, q).k, 4)}`, 16, (v) => v);
  return `<g>${at('translate', T, a.v, a.k)}<g>${at('scale', T, c.v, c.k)}<g transform="translate(${r(-CW[0])} ${r(-CW[1])})">${inner}</g></g></g>`;
}
/** Rotate/scale about a pivot: translate(p) <anim> translate(-p). */
const about = (p, anims, inner) => `<g transform="translate(${r(p[0])} ${r(p[1])})"><g>${anims}<g transform="translate(${r(-p[0])} ${r(-p[1])})">${inner}</g></g></g>`;

// ---------- rigs ----------
/** Bend a tail about its base: the angle grows along the tail. The swish (2 s period) is held at rest until
 *  Mimi is drawn, grows in over 0.6 s, and settles to rest again before her retraction. One d keyframe
 *  every 0.125 s across that span, rest elsewhere, on a single animate with dur = T. */
const TAIL_ON = 7.4, TAIL_OFF = 23.0;
const tailEnv = (t) => smooth(TAIL_ON, TAIL_ON + 0.6, t) * (1 - smooth(TAIL_OFF - 0.6, TAIL_OFF, t));
const TAIL_T = [0, ...Array.from({ length: Math.round((TAIL_OFF - TAIL_ON) / 0.125) + 1 }, (_, i) => TAIL_ON + i * 0.125), T];
function tailD(S, base, A) {
  const L = Math.max(...S.flatMap((s) => s.p.map((p) => dist(base, p))));
  return S.map((s) => TAIL_T.map((t) => {
    const ph = Math.sin(Math.PI * t) * tailEnv(t);
    return path(s.p.map((p) => { const sd = Math.min(1, dist(base, p) / L), th = A * ph * Math.pow(sd, 1.2), c = Math.cos(th), sn = Math.sin(th), dx = p[0] - base[0], dy = p[1] - base[1]; return [base[0] + dx * c - dy * sn, base[1] + dx * sn + dy * c]; }));
  }));
}
const tailSets = {
  mimiTail: (() => { const S = SCHED.filter((x) => x.s.set === 'mimiTail').map((x) => x.s); return { S, d: tailD(S, [1150, 548], 0.34) }; })(),
};
const schedOf = new Map(SCHED.map((x) => [x.s.id ?? x.s, x]));

function draw(t) {
  const ink = t.name === 'dark' ? '#e8e6e3' : '#1f1d1a';
  const shade = t.name === 'dark' ? '#8a8a8a' : '#8a857d';
  const glow = t.accent;
  const sched = new Map(); for (const x of SCHED) sched.set(x.s.p, x);
  const stroke = (s) => {
    const x = SCHED.find((q) => q.s.set === s.set && q.s.id === s.id);
    return x;
  };
  // each scheduled stroke becomes one path; tails get a d animation
  const pathOf = (x) => {
    const { s, a, b, r0, r1 } = x;
    const cls = s.set === 'knight' || s.set === 'scat' ? ' class="sh"' : s.set === 'plant' ? ' class="pl"' : s.set === 'skyStars' ? ' class="st"' : s.set.startsWith('cloud') ? ' class="cl"' : '';
    const tail = tailSets[s.set];
    let d = s.d || path(s.p), dAn = '';
    if (tail) {
      const ix = tail.S.findIndex((q) => q.id === s.id);
      const vals = tail.d[ix];
      d = vals[0]; dAn = an('d', T, vals.join(';'), TAIL_T.map((t) => kt(t)).join(';'), 'calcMode="linear"');
    }
    const flame = s.set === 'flame' || s.set.startsWith('cloud');
    const hide = s.set === 'flame' ? FLAME_OUT : s.set.startsWith('cloud') ? CLOUDS[s.set].out : r1;
    const offVals = flame ? '1.05;1.05;0;0' : '1.05;1.05;0;0;-1.05;-1.05';
    const offKeys = flame ? `0;${kt(a)};${kt(b)};1` : `0;${kt(a)};${kt(b)};${kt(r0)};${kt(r1)};1`;
    return `<path d="${d}" pathLength="1" stroke-dasharray="1 1.1" stroke-dashoffset="${STILL ? 0 : 1.05}"${STILL ? '' : ' opacity="0"'}${cls}>${an('stroke-dashoffset', T, offVals, offKeys, 'calcMode="linear"')}${an('opacity', T, '0;1;0', `0;${kt(a)};${kt(hide)}`, 'calcMode="discrete"')}${dAn}</path>`;
  };
  const group = (...sets) => SCHED.filter((x) => sets.includes(x.s.set)).map(pathOf).join('');

  // wall plane: window, stars, shooting star, knight and cat shadows
  const star = (name, c, per, ph) => about(c, at('scale', per, '1 1;1 1;0.4 0.4;1 1;1 1', '0;.55;.72;.9;1', `begin="${-ph}s"`), group(name));
  const comet = STILL ? '' : `<g clip-path="url(#glass)"><path d="M240 76L156 108" pathLength="1" stroke-dasharray="0.22 1.4" stroke-dashoffset="0.2" opacity="0" style="stroke-width:2.2">${an('stroke-dashoffset', T, '0.2;0.2;-0.95;-0.95', `0;${kt(16.2)};${kt(16.7)};1`)}${an('opacity', T, '0;1;0', `0;${kt(16.2)};${kt(16.71)}`, 'calcMode="discrete"')}</path></g>`;
  const sway = (inner) => {
    const sk = sample((q) => 1.7 * fl(q) * glowL(q), 16, (v) => num(v, 2)), sc = sample((q) => 1 + 0.014 * fl(q) * glowL(q), 16, (v) => `1 ${num(v, 4)}`);
    return about([660, 596], at('skewX', T, sk.v, sk.k) + '<g>' + at('scale', T, sc.v, sc.k) + '</g>', inner).replace(/<\/g><\/g>$/, '</g></g>');
  };
  const wallSway = STILL ? group('knight', 'scat') : (() => {
    const sk = sample((q) => 1.7 * fl(q) * glowL(q), 16, (v) => num(v, 2)), sc = sample((q) => 1 + 0.014 * fl(q) * glowL(q), 16, (v) => `1 ${num(v, 4)}`);
    return `<g transform="translate(660 596)"><g>${at('skewX', T, sk.v, sk.k)}<g>${at('scale', T, sc.v, sc.k)}<g transform="translate(-660 -596)">${group('knight', 'scat')}</g></g></g></g>`;
  })();
  // far plane: extra stars drawn behind the window, each twinkling; clipped to the glass
  const skyStars = STILL ? group('skyStars') : SCHED.filter((x) => x.s.set === 'skyStars').map((x, i) => about(x.s.c, at('scale', T / (6 + (i % 4)), '1 1;1 1;0.35 0.35;1 1;1 1', '0;.5;.68;.86;1', `begin="${-(i * 0.7).toFixed(1)}s"`), pathOf(x))).join('');
  // thin clouds that drift across the moon: opaque fill so they hide what is behind them
  const cloudEl = (name) => {
    if (STILL) return '';
    const C = CLOUDS[name], x = SCHED.find((q) => q.s.set === name);
    const fill = `<path d="${CLOUD_D}" style="fill:${t.base};stroke:none" opacity="0">${an('opacity', T, '0;0;1;1;0;0', `0;${kt(x.a)};${kt(x.b)};${kt(C.out - 0.05)};${kt(C.out)};1`, 'calcMode="linear"')}</path>`;
    return `<g transform="translate(${C.b[0]} ${C.b[1]}) scale(${C.sc})"><g>${at('translate', T, `0 0;0 0;${C.tx / C.sc} 0;${C.tx / C.sc} 0`, `0;${kt(C.d0)};${kt(C.d1)};1`)}${fill}${pathOf(x)}</g></g>`;
  };
  const sky = STILL ? `${skyStars}` : `<g clip-path="url(#glass)">${relPlane(ZS.sky, skyStars)}</g>`;
  const clouds = STILL ? '' : `<g clip-path="url(#glass)">${relPlane(ZS.cloud, cloudEl('cloud1') + cloudEl('cloud2'))}</g>`;
  const wall = layer('wall', `${sky}${star('star1', [200, 139], 2, 0)}${star('star2', [83, 252], T / 8, 1.1)}${group('moon')}${clouds}${group('window')}${comet}${wallSway}`);

  // desk plane
  const hs = Array.from({ length: 24 }, () => `${num((rnd() - 0.5) * 3, 1)} ${num((rnd() - 0.5) * 2.4, 1)}`);
  const hands = STILL ? group('hands', 'laptop') : `<g>${at('translate', 2, hs.join(';'), hs.map((_, i) => num(i / 24, 4)).join(';'), 'calcMode="discrete"')}${group('hands')}</g>${group('laptop')}`;
  const tilt = Array.from({ length: 9 }, (_, i) => `${num(1.4 * Math.sin(2 * Math.PI * i / 8), 2)} 1510 305`).join(';');
  const breathe = Array.from({ length: 9 }, (_, i) => `1 ${num(1 + 0.007 * Math.sin(2 * Math.PI * i / 8), 4)}`).join(';');
  const man = about([1550, 562], at('scale', T / 6, breathe, Array.from({ length: 9 }, (_, i) => num(i / 8, 3)).join(';')),
    `${group('man')}<g>${at('rotate', T / 3, tilt, Array.from({ length: 9 }, (_, i) => num(i / 8, 3)).join(';'))}${group('manHead')}</g>`);
  const headK = `0;${kt(9.6)};${kt(10.8)};${kt(19.4)};${kt(20.5)};1`, SP5 = Array(5).fill(SPL).join(';');
  const blink = about([1246.5, 391], at('scale', T, '1 1;1 1;1 .12;1 1;1 1;1 .12;1 1;1 1', `0;${kt(15.1)};${kt(15.18)};${kt(15.3)};${kt(18.7)};${kt(18.78)};${kt(18.9)};1`), group('mimiEye'));
  const ear = about([1214, 389], at('rotate', T, '0;0;-9;4;0;0;-9;4;0;0', `0;${kt(14.2)};${kt(14.26)};${kt(14.34)};${kt(14.46)};${kt(21.0)};${kt(21.06)};${kt(21.14)};${kt(21.26)};1`), group('mimiEar'));
  const head = `<g>${at('rotate', T, '0 1215 428;0 1215 428;-9 1215 428;-9 1215 428;0 1215 428;0 1215 428', headK, `calcMode="spline" keySplines="${SP5}"`)}${group('mimiHead')}${blink}${ear}</g>`;
  // steam: three wisps that slide up from the mug, different shapes and periods (all divide T)
  const steam = STILL ? '' : (() => {
    const W = [['M0 0C-7-12 7-22 0-34C-7-46 6-54 1-66', T / 5, 0, -9, 1], ['M0 0C6-10-6-24 2-36C8-48-4-58 0-72', T / 4, 1.7, 0, 1.15], ['M0 0C-5-9 6-20-1-30C-6-40 4-50-2-58', T / 6, 3.1, 10, 0.85]];
    const wisps = W.map(([d, per, ph, dx, sc]) => `<g transform="translate(${1040 + dx} 492) scale(${sc})"><path d="${d}" pathLength="1" stroke-dasharray="0.5 2" stroke-dashoffset="0.5" opacity="0" style="stroke-width:1.8;stroke:${shade}"><animate attributeName="stroke-dashoffset" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${-ph}s" values="0.5;-1" keyTimes="0;1"/><animate attributeName="opacity" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${-ph}s" values="0;.8;.8;0" keyTimes="0;.25;.7;1"/><animateTransform attributeName="transform" type="translate" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${-ph}s" values="0 0;${dx > 0 ? 3 : -3} -10"/></path></g>`).join('');
    return `<g opacity="0">${an('opacity', T, '0;1;0', `0;${kt(7.7)};${kt(23.1)}`, 'calcMode="discrete"')}${wisps}</g>`;
  })();
  const fS = sample((q) => flameL(q), 16, () => ''), fv = sample((q) => `${num(flameL(q) * (1 - 0.3 * flameA(q) * fl(q)), 3)} ${num(flameL(q) * (1 + flameA(q) * fl(q)), 3)}`, 16, (v) => v);
  const flame = about([1728, 462], at('scale', T, fv.v, fv.k), group('flame'));
  const gO = sample((q) => glowL(q) * Math.min(1, 0.9 + 0.4 * flameA(q) * fl(q)), 16, (v) => num(v, 3));
  const gS = sample((q) => (0.35 + 0.65 * glowL(q)) * (1 + 0.1 * flameA(q) * fl(q)), 16, (v) => `${num(v, 3)} ${num(v, 3)}`);
  const glowEl = `<g transform="translate(1728 440)"><g>${at('scale', T, gS.v, gS.k)}<circle r="120" fill="url(#gl)" opacity="${STILL ? 1 : 0}">${an('opacity', T, gO.v, gO.k)}</circle></g></g>`;
  const desk = layer('desk', `${glowEl}${group('desk')}${group('mug')}${steam}${man}${hands}${group('mimiBody')}${head}${group('lamp')}${flame}${mimiTailG()}`);
  function mimiTailG() { return group('mimiTail'); }
  const chair = layer('chair', group('chair'));

  // dust motes in the lamp light, three depth bins
  const lit = sample((q) => glowL(q), 10, (v) => num(v, 2));
  const mote = (z, n, per, rise, size, op) => {
    let s = '';
    const K = 12;
    for (let i = 0; i < n; i++) {
      const x = 1728 + (rnd() - 0.5) * 460, y = 440 + (rnd() - 0.2) * 260, ph = rnd() * per, dx = (rnd() - 0.5) * 16;
      if (STILL) { s += `<circle cx="${num(x, 1)}" cy="${num(y, 1)}" r="${size}" opacity="${op * 0.8}"/>`; continue; }
      // brighter where it crosses the lamp glow
      const vals = Array.from({ length: K + 1 }, (_, k) => { const u = k / K, px = x + dx * u, py = y - rise * u, d2 = (px - 1728) ** 2 + (py - 440) ** 2, trap = Math.min(1, u / 0.2, (1 - u) / 0.2); return num(Math.min(1, op * trap * (0.45 + 1.0 * Math.exp(-d2 / (2 * 110 * 110)))), 2); }).join(';');
      s += `<circle cx="${num(x, 1)}" cy="${num(y, 1)}" r="${size}" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${num(-ph, 2)}s" values="0 0;${num(dx, 1)} ${-rise}"/><animate attributeName="opacity" dur="${num(per, 3)}s" repeatCount="indefinite" begin="${num(-ph, 2)}s" values="${vals}" keyTimes="${Array.from({ length: K + 1 }, (_, k) => num(k / K, 3)).join(';')}"/></circle>`;
    }
    return `<g class="mt">${an('opacity', T, lit.v, lit.k)}${s}</g>`;
  };
  const mFar = layer('motesFar', mote(0, 6, T / 2, 70, 1.4, 0.5));
  const mMid = layer('motesMid', mote(0, 7, T / 4, 55, 1.9, 0.6));
  const mNear = layer('motesNear', mote(0, 6, T / 4, 80, 2.6, 0.55));
  const plantFill = (t) => {
    if (STILL) return '';
    const xs = SCHED.filter((x) => x.s.set === 'plant'), a = Math.min(...xs.map((x) => x.a)), bb = Math.max(...xs.map((x) => x.b)), r0 = Math.min(...xs.map((x) => x.r0)), r1 = Math.max(...xs.map((x) => x.r1));
    const d = PFILL.map((P) => `M${P.map((p) => p.join(' ')).join('L')}Z`).join('');
    return `<path d="${d}" style="fill:${t.base};stroke:${t.base};stroke-width:5" opacity="0">${an('opacity', T, '0;0;1;1;0;0', `0;${kt(a)};${kt(bb)};${kt(r0)};${kt(r1)};1`, 'calcMode="linear"')}</path>`;
  };
  const plant = layer('plant', `<g transform="translate(-591 -25) scale(.55)">${plantFill(t)}${group('plant')}</g>`);
  const lampOn = 1.8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(minX)} ${r(minY)} ${VW} ${VH}" width="${Math.round(VW / 2)}" height="${Math.round(VH / 2)}" role="img" aria-labelledby="t d">
<title id="t">Anzal and Mimi, drawn in ink</title>
<desc id="d">A hand-drawn film. A pen draws an oil lamp and the flame catches. The camera pulls back to show a young man seen from behind working at a laptop, with his cat Mimi on the desk. Their shadows appear on the wall as a knight holding a lance and a small cat, swaying with the flame. A window shows the moon, stars and thin drifting clouds, and the camera pushes in to a shooting star. Then the camera eases back out, and the lines draw back into the pen and the camera returns to the lamp.</desc>
<defs><radialGradient id="gl"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset=".5" stop-color="${glow}" stop-opacity=".16"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
<clipPath id="glass"><rect x="52" y="68" width="194" height="266"/></clipPath>
</defs>
<style>path{fill:none;stroke:${ink};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.sh{stroke:${shade}}.pl{stroke:${shade};stroke-width:6}.st{stroke-width:1.5}.cl{stroke-width:1.8}.mt circle{fill:${glow}}</style>
${wall}${mFar}${desk}${chair}${mMid}${mNear}${plant}
</svg>
`;
}
const still = (t) => { STILL = true; const s = draw(t); STILL = false; return s; };
for (const t of [LIGHT, DARK]) {
  const a = draw(t), b = still(t);
  console.log(write(`assets/v3/hero-line-${t.name}.svg`, a), (a.length / 1024).toFixed(0) + ' KB');
  console.log(write(`assets/v3/hero-line-${t.name}-still.svg`, b), (b.length / 1024).toFixed(0) + ' KB');
}
