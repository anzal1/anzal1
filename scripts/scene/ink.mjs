// Hero ink: an engraved night scene, Mimi on a rocky shore watching the moon.
// One draw function, an ink token per theme. Output: assets/v3/hero-ink-{dark,light}.svg
// Lines are hand-pulled: wobbled, pressure-varied, tapered. Every boiling layer is drawn 3 times
// with different seeds and the copies are swapped with step-end CSS at about 4.5 fps.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../assets/v3');
const W = 860, H = 300;
const HORIZON = 176, GX = 318, MX = 318, MY = 90, MR = 46;
const CATX = 664, CATY = 221, CATS = 1.4;

// ink tokens: swap the palette here, nothing else changes
export const INKS = {
  // Vesper palette: ink = secondary text grey, hi = white, acc = the one warm peach (moon, glitter)
  dark: { ink: '#a0a0a0', hi: '#ffffff', acc: '#ffc799', void: '#050608', catfill: '#050608', rim: '#ffffff', moon: 1, body: 'night' },
  light: { ink: '#4f4f4f', hi: '#171717', acc: '#b3612a', void: '#ffffff', catfill: '#171717', rim: '#fbfaf8', moon: 0.95, body: 'day' },
};

// ---------- small helpers ----------
function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n1 = (v) => {
  let s = (Math.round(v * 10) / 10).toString();
  if (s === '-0') s = '0';
  return s.replace(/^(-?)0\./, '$1.');
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WB = [0.35, 0.5, 0.65, 0.8, 1, 1.25, 1.6, 2];
const wb = (w) => WB.reduce((b, v) => (Math.abs(v - w) < Math.abs(b - w) ? v : b), WB[0]);
const noise = (rng) => {
  const f1 = 0.04 + rng() * 0.07, p1 = rng() * 6.28, f2 = 0.15 + rng() * 0.15, p2 = rng() * 6.28;
  return (s) => Math.sin(s * f1 + p1) * 0.65 + Math.sin(s * f2 + p2) * 0.35;
};

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map((i) =>
    0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
      (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
function spline(pts, closed = false, step = 2.5) {
  const n = pts.length, out = [];
  const g = (i) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const m = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < m; k++) out.push(catmull(p0, p1, p2, p3, k / m));
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
function resample(pts, step) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  if (total < 0.01) return pts.slice(0, 1);
  const n = Math.max(2, Math.round(total / step) + 1);
  const out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = (total * k) / (n - 1);
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f]);
  }
  return out;
}
function pip(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const polyD = (pts) => 'M' + pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L') + 'Z';

// ---------- layer: collects marks, groups them by colour/weight/opacity ----------
class Layer {
  constructor() { this.s = new Map(); this.f = new Map(); }
  stroke(d, c, w, o = 1) {
    const k = `${c}|${wb(w)}|${o}`;
    if (!this.s.has(k)) this.s.set(k, []);
    this.s.get(k).push(d);
  }
  poly(d, c, o = 1) {
    const k = `${c}|${o}`;
    if (!this.f.has(k)) this.f.set(k, []);
    this.f.get(k).push(d);
  }
  svg(tok) {
    let out = '';
    for (const [k, ds] of this.f) {
      const [c, o] = k.split('|');
      if (c === 'void' || c === 'catfill') out += `<path fill="${tok[c]}" d="${ds.join('')}"/>`;
    }
    for (const [k, ds] of this.s) {
      const [c, w, o] = k.split('|');
      out += `<path fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="${tok[c]}" stroke-width="${w}"${o !== '1' ? ` stroke-opacity="${o}"` : ''} d="${ds.join('')}"/>`;
    }
    for (const [k, ds] of this.f) {
      const [c, o] = k.split('|');
      if (c !== 'void' && c !== 'catfill') out += `<path fill="${tok[c]}"${o !== '1' ? ` fill-opacity="${o}"` : ''} d="${ds.join('')}"/>`;
    }
    return out;
  }
}

// a short hand-pulled dash as one quadratic
function dash(L, x1, y1, x2, y2, bow, c, w, o = 1) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const cx = mx - (dy / len) * bow, cy = my + (dx / len) * bow;
  L.stroke(`M${n1(x1)} ${n1(y1)}q${n1(cx - x1)} ${n1(cy - y1)} ${n1(dx)} ${n1(dy)}`, c, w, o);
}

// variable-width, tapered, wobbled line as a filled polygon
function taper(L, pts, wmax, c, rng, o = {}) {
  const wob = o.wob ?? 0.4, step = o.step ?? 2.6, press = o.press ?? 0.25, prof = o.prof ?? 'both';
  let line = pts.length > 2 && !o.raw ? spline(pts, false, step) : pts;
  line = resample(line, step);
  const n = line.length;
  if (n < 2) return;
  const nz = noise(rng), nw = noise(rng);
  const left = [], right = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    if (i) s += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const off = nz(s) * wob;
    const x = line[i][0] - ty * off, y = line[i][1] + tx * off;
    const t = i / (n - 1);
    let w;
    if (prof === 'both') w = wmax * (0.1 + 0.9 * Math.pow(Math.sin(Math.PI * t), 0.55));
    else if (prof === 'out') w = wmax * (1 - 0.92 * Math.pow(t, 0.8));
    else w = wmax;
    w *= 1 + press * nw(s);
    left.push([x - (-ty) * w / 2 * -1, y]);
    left[i] = [x + ty * w / 2 * -1 * -1 * -1 + 0, y - tx * w / 2 * -1 * -1 * -1 + 0];
    left[i] = [x - ty * w / 2, y + tx * w / 2];
    right.push([x + ty * w / 2, y - tx * w / 2]);
  }
  L.poly(polyD(left.concat(right.reverse())), c, o.op ?? 1);
}

// hatching clipped to a polygon, density driven, each stroke trimmed and bowed
function hatch(L, poly, o) {
  const rng = o.rng, a = (o.ang * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const rot = (x, y) => [x * ca + y * sa, -x * sa + y * ca];
  const unrot = (u, v) => [u * ca - v * sa, u * sa + v * ca];
  const rp = poly.map(([x, y]) => rot(x, y));
  let vmin = Infinity, vmax = -Infinity;
  for (const p of rp) { vmin = Math.min(vmin, p[1]); vmax = Math.max(vmax, p[1]); }
  const seg = o.seg ?? [4, 12], bow = o.bow ?? 0.6;
  for (let v = vmin + rng() * o.sp; v < vmax; v += o.sp * (0.82 + 0.36 * rng())) {
    const xs = [];
    for (let i = 0; i < rp.length; i++) {
      const [u1, v1] = rp[i], [u2, v2] = rp[(i + 1) % rp.length];
      if ((v1 <= v && v2 > v) || (v2 <= v && v1 > v)) xs.push(u1 + ((v - v1) * (u2 - u1)) / (v2 - v1));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      let u = xs[k];
      const ue = xs[k + 1];
      while (u < ue) {
        const len = seg[0] + rng() * (seg[1] - seg[0]);
        const u2 = Math.min(ue, u + len);
        const [mx, my] = unrot((u + u2) / 2, v);
        const d = o.dens(mx, my);
        if (rng() < (o.solid ? Math.min(1, d * 3) : d)) {
          const ua = u + (o.solid ? 0 : rng() * 1.1), ub = u2 - (o.solid ? 0 : rng() * 1.1);
          if (ub - ua > 1.2) {
            const j1 = (rng() - 0.5) * 0.5, j2 = (rng() - 0.5) * 0.5;
            const [x1, y1] = unrot(ua, v + j1), [x2, y2] = unrot(ub, v + j2);
            const w = (o.wmin ?? 0.4) + ((o.wmax ?? 0.8) - (o.wmin ?? 0.4)) * Math.min(1, d) * (0.7 + 0.5 * rng());
            dash(L, x1, y1, x2, y2, (rng() - 0.5) * bow * 2, typeof o.c === 'function' ? o.c(d) : o.c, w, o.op ?? 1);
          }
        }
        u = u2 + (o.solid ? (rng() < 0.07 ? 2 + rng() * 5 : 0) : rng() * 1.6);
      }
    }
  }
}

// ---------- long engraved lines: a chain of pieces whose weight swells and thins with the tone ----------
const plD = (pts) => {
  let d = 'M' + n1(pts[0][0]) + ' ' + n1(pts[0][1]);
  let px = Math.round(pts[0][0] * 10) / 10, py = Math.round(pts[0][1] * 10) / 10;
  for (let i = 1; i < pts.length; i++) {
    const x = Math.round(pts[i][0] * 10) / 10, y = Math.round(pts[i][1] * 10) / 10;
    d += 'l' + n1(x - px) + ' ' + n1(y - py);
    px = x; py = y;
  }
  return d;
};
// pts: dense polyline; o.w(x,y,i) weight (<0.28 means the line has thinned to nothing), o.c(x,y) colour
function chain(L, pts, o) {
  const m = o.seg ?? 5;
  for (let i = 0; i < pts.length - 1; i += m - 1) {
    const sub = pts.slice(i, Math.min(pts.length, i + m));
    if (sub.length < 2) continue;
    const mid = sub[sub.length >> 1];
    const w = o.w(mid[0], mid[1], i);
    if (w < 0.28) continue;
    L.stroke(plD(sub), o.c ? o.c(mid[0], mid[1]) : 'ink', Math.min(w, 1.8), o.op ?? 1);
  }
}
function interp(dense, x) {
  for (let i = 0; i < dense.length - 1; i++) {
    const [x1, y1] = dense[i], [x2, y2] = dense[i + 1];
    if (x >= x1 && x <= x2) return y1 + ((y2 - y1) * (x - x1)) / Math.max(1e-6, x2 - x1);
  }
  return null;
}

// ---------- geometry of the scene ----------
const SHORE = [[418, 300], [440, 282], [468, 264], [500, 250], [540, 241], [575, 236], [598, 232], [613, 225], [633, 219], [662, 216], [690, 218], [706, 225], [718, 233], [745, 231], [775, 225], [805, 218], [835, 211], [866, 207]];
const SHORE_D = spline(SHORE, false, 2.5);
const GROUND = SHORE_D.concat([[880, 207], [880, 310], [418, 310]]);
const gTop = (x) => interp(SHORE_D, x) ?? (x < 418 ? 320 : 207);
const RIDGE = [[-10, 172], [60, 168], [120, 161], [180, 166], [232, 158], [290, 167], [360, 170], [430, 164], [482, 156], [540, 147], [600, 141], [650, 143], [700, 133], [760, 119], [820, 112], [870, 108]];
const RIDGE_D = spline(RIDGE, false, 3);
const ridgeY = (x) => interp(RIDGE_D, x) ?? 172;
// the perch boulder: lumpy front edge under the top plane, irregular base that sits into the ground
const FRONT_D = spline([[612, 227], [624, 233], [638, 232], [653, 239], [670, 237], [688, 241], [701, 234], [716, 227]], false, 2);
const ARC_D = spline([[600, 234], [603, 243], [612, 249], [619, 257], [633, 255], [645, 262], [662, 258], [676, 263], [690, 256], [703, 252], [709, 243], [717, 234]], false, 2);
const FACE = FRONT_D.concat(ARC_D.slice().reverse());

// ---------- Mimi (local coordinates, origin at her seat; drawn at CATS) ----------
const hd = ([x, y]) => [(x + 1) * 1.25 - 1, (y + 42) * 1.25 - 42]; // head is 25% bigger around the neck
const Hs = (pts) => pts.map(hd);
const LEFT_BODY = [[-24, 2], [-27, -8], [-25, -20], [-20, -30], [-14, -37], [-10.5, -40.5]];
const LEFT = LEFT_BODY.concat(Hs([[-13, -43.5], [-15.4, -47], [-17, -51], [-14.6, -55], [-11, -57.5]]));
const RIGHT = Hs([[10.5, -57], [10, -51], [9, -46], [10, -43.5]]).concat([[10.5, -40.5], [15, -37], [21, -30], [26, -20], [27, -8], [24, 2]]);
const BOTTOM = [[24, 2], [8, 4.5], [-10, 4.5], [-24, 2]];
const EARL_O = Hs([[-11, -57.5], [-13.8, -64], [-13.2, -70.5]]);
const EARL_I = Hs([[-13.2, -70.5], [-8, -66.5], [-4, -60.5]]);
const HEADTOP = Hs([[-4, -60.5], [-1, -58.5], [3, -60]]);
const EARR_O = Hs([[3, -60], [5.8, -64.5], [8.6, -68.5]]);
const EARR_I = Hs([[8.6, -68.5], [11.2, -63], [10.5, -57]]);
const SIL = [LEFT, EARL_O, EARL_I, HEADTOP, EARR_O, EARR_I, RIGHT, BOTTOM].flatMap((p) => spline(p, false, 1.8));
const TAIL_C = spline([[21, -2], [32, 5], [46, 10], [58, 8], [64, 0], [60, -9], [51, -10]], false, 2.2);
const tailHW = (t) => 4.3 * (1 - 0.64 * Math.pow(t, 1.5)) + 0.7;
function tailEdges() {
  const A = [], B = [], n = TAIL_C.length;
  let last;
  for (let i = 0; i < n; i++) {
    const a = TAIL_C[Math.max(0, i - 1)], b = TAIL_C[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const h = tailHW(i / (n - 1));
    A.push([TAIL_C[i][0] + ty * h, TAIL_C[i][1] - tx * h]);
    B.push([TAIL_C[i][0] - ty * h, TAIL_C[i][1] + tx * h]);
    last = { c: TAIL_C[i], tx, ty, h };
  }
  const arc = [];
  for (let k = 1; k < 14; k++) { // round tip
    const th = (k / 14) * Math.PI;
    arc.push([last.c[0] + last.h * (Math.cos(th) * last.ty + Math.sin(th) * last.tx), last.c[1] + last.h * (Math.cos(th) * -last.tx + Math.sin(th) * last.ty)]);
  }
  return { A, B, arc };
}
const TAIL_E = tailEdges();
const TAIL_POLY = TAIL_E.A.concat(TAIL_E.arc, TAIL_E.B.slice().reverse());
const litBody = (x, y) => clamp(1 - (x + 27) / 44, 0, 1) * (0.7 + 0.3 * clamp(-y / 50, 0, 1));
const shift = (pts, dx, dy = 0) => pts.map(([x, y]) => [x + dx, y + dy]);
const HP = (x, y) => hd([x, y]);

function drawCat(L, T, rng, tok) {
  const day = false; // black cat in both themes
  const om = tok.body === 'day' ? 0.55 : 1;
  L.poly(polyD(SIL), 'catfill');
  T.poly(polyD(TAIL_POLY), 'catfill');
  const leftD = spline(LEFT, false, 2), leftBody = spline(LEFT_BODY, false, 2);
  const rightD = spline(RIGHT, false, 2);
  const echo = (pts, kmax, dir, c, w0, op0, gap = 2.0) => {
    for (let k = 1; k <= kmax; k++) {
      const n = pts.length, a = Math.floor(n * (0.04 + 0.03 * k)), b = n - Math.floor(n * (0.03 + 0.05 * k));
      if (b - a < 4) continue;
      taper(L, shift(pts.slice(a, b), dir * k * gap), Math.max(0.3, w0 - 0.07 * k), c, rng, { raw: true, step: 3, wob: 0.25, op: Math.max(0.3, op0 - 0.05 * k) });
    }
  };
  if (day) {
    // curved hatching that follows the form: bowed cross-contours around the back and haunches,
    // plus contour echoes, all denser on the side away from the moon
    const shade = (x, y) => Math.pow(1 - litBody(x, y), 1.1);
    for (let y = -77; y < 4; y += 2.3) {
      const xs = [];
      for (let i = 0; i < SIL.length; i++) {
        const [x1, y1] = SIL[i], [x2, y2] = SIL[(i + 1) % SIL.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = xs[k] + 1, xb = xs[k + 1] - 1;
        if (xb - xa < 5) continue;
        const pts = [], nz = noise(rng);
        for (let x = xa; x <= xb + 0.1; x += 4) { const t = (x - (xa + xb) / 2) / ((xb - xa) / 2); pts.push([x, y + 2.3 * (1 - t * t) + nz(x) * 0.25]); }
        chain(L, pts, { seg: 5, w: (x, yy) => 0.22 + 0.8 * shade(x, yy), c: () => 'ink', op: 0.95 });
      }
    }
    echo(rightD, 12, -1, 'ink', 0.85, 0.85, 1.7);
    echo(leftBody, 4, 1, 'ink', 0.8, 0.7);
  } else {
    echo(leftBody, 6, 1, 'rim', 1.1, 0.95);
    hatch(L, SIL, { rng, ang: 84, sp: 2.2, seg: [16, 30], solid: true, dens: (x, y) => 0.5 * Math.pow(litBody(x, y), 2.4), c: 'ink', wmin: 0.4, wmax: 0.7, bow: 0.4 });
  }
  // outlines: moon side heavy and white with a thin peach edge, far side quiet
  taper(L, leftD, 2.1, 'rim', rng, { wob: 0.3, raw: true, step: 2.4 });
  taper(L, shift(leftD, -1.0), 0.55, 'acc', rng, { raw: true, wob: 0.2, op: 0.9, step: 2.4 });
  taper(L, spline(EARL_O, false, 2), 1.7, 'rim', rng, { wob: 0.15, step: 2 });
  taper(L, spline(EARL_I, false, 2), 1.2, 'ink', rng, { wob: 0.15, step: 2, op: day ? 1 : 0.85 });
  taper(L, spline(HEADTOP, false, 2), 1.0, 'ink', rng, { wob: 0.15, step: 2, op: 0.85 });
  taper(L, rightD, 1.4, 'ink', rng, { wob: 0.3, raw: true, step: 2.4, op: day ? 1 : 0.75 });
  taper(L, spline(BOTTOM, false, 2), 1.3, 'ink', rng, { wob: 0.3, op: 0.8 });
  // ear tufts, cheek ruff
  taper(L, [HP(-11, -59), HP(-11.9, -64), HP(-11.7, -68)], 0.7, 'rim', rng, { wob: 0.1, step: 1.6, op: 0.9 });
  taper(L, [HP(-9.2, -59.5), HP(-9.6, -63.5), HP(-9.2, -66)], 0.5, 'rim', rng, { wob: 0.1, step: 1.6, op: 0.7 });
  for (const [a, b] of [[[-14.6, -44.5], [-18.6, -43.2]], [[-15.2, -47], [-19.4, -46.4]], [[-14.8, -49.2], [-18.2, -49.6]]]) {
    taper(L, [HP(...a), HP(...b)], 0.65, 'rim', rng, { raw: true, prof: 'out', wob: 0.1, step: 1.5, op: 0.9 });
  }
  // neck dip, shoulder line, haunch curves, spine
  taper(L, [[-13, -40.5], [-5, -38.6], [4, -38.8], [12.5, -40.5]], 0.8, 'rim', rng, { wob: 0.2, op: 0.6 * om });
  taper(L, [[-18, -32], [-7, -28.5], [6, -29], [19, -32.5]], 0.9, 'rim', rng, { wob: 0.25, op: 0.75 * om });
  taper(L, [[-26, -10], [-18.5, -17.5], [-9, -13], [-6, -2.5]], 1.2, 'rim', rng, { wob: 0.2, op: 0.95 * om });
  taper(L, [[26, -10], [18.5, -17], [10, -12.5], [8.5, -2]], 1.0, 'ink', rng, { wob: 0.2, op: 0.9 * om });
  taper(L, [[-1, -44], [-1.5, -36], [-0.5, -22], [0.3, -6]], 0.6, 'ink', rng, { wob: 0.25, op: day ? 0.8 : 0.5 });
  // whiskers and eye glint on the moon side
  taper(L, [HP(-16.5, -51.5), HP(-27, -55), HP(-38, -58.5)], 0.6, 'hi', rng, { prof: 'out', wob: 0.3, press: 0.1 });
  taper(L, [HP(-16.5, -50), HP(-28, -50.5), HP(-39, -49.5)], 0.55, 'hi', rng, { prof: 'out', wob: 0.3, press: 0.1 });
  taper(L, [HP(-15.8, -48.5), HP(-26, -45.5), HP(-35, -41.5)], 0.55, 'hi', rng, { prof: 'out', wob: 0.3, press: 0.1 });
  L.stroke(`M${n1(HP(-16.6, -50.4)[0])} ${n1(HP(-16.6, -50.4)[1])}h.1`, 'rim', 1.8);
  L.stroke(`M${n1(HP(-12.6, -51.6)[0])} ${n1(HP(-12.6, -51.6)[1])}h.1`, 'acc', 1.6);
  for (let i = 0; i < 6; i++) {
    const x = -22 + i * 8 + rng() * 3;
    dash(L, x, 5.5 + rng() * 1.5, x + 6 + rng() * 4, 5.8 + rng() * 1.5, 0.3, 'ink', 0.6, 0.8);
  }
  // tail: thick, curling around her front onto the rock, round tip
  hatch(T, TAIL_POLY, { rng, ang: 62, sp: 1.8, seg: [8, 14], solid: true, dens: () => (day ? 0.8 : 0), c: 'ink', wmin: 0.35, wmax: 0.65, bow: 0.2 });
  taper(T, TAIL_E.A, 1.7, 'rim', rng, { wob: 0.2, step: 2.2, raw: true, prof: 'out' });
  taper(T, shift(TAIL_E.A.slice(2, -4), 0, -0.9), 0.5, 'acc', rng, { raw: true, wob: 0.1, op: 0.85, step: 2.2 });
  taper(T, TAIL_E.B, 1.2, 'ink', rng, { wob: 0.2, step: 2.2, op: day ? 1 : 0.8, raw: true, prof: 'out' });
  taper(T, TAIL_E.arc, 1.0, 'ink', rng, { wob: 0.1, step: 1.6, raw: true, prof: 'flat', op: 0.9 });
}
function drawEars(L, rng, tok) {
  const day = false; // black cat in both themes
  const om = tok.body === 'day' ? 0.55 : 1;
  taper(L, spline(EARR_O, false, 2), 1.4, 'rim', rng, { wob: 0.12, step: 2 });
  taper(L, spline(EARR_I, false, 2), 1.2, 'ink', rng, { wob: 0.12, step: 2, op: day ? 1 : 0.8 });
  taper(L, [HP(5.5, -59), HP(7, -63.5), HP(8.2, -66)], 0.6, 'ink', rng, { wob: 0.1, step: 1.6, op: 0.8 });
  taper(L, [HP(7.6, -59.5), HP(8.6, -62.5)], 0.5, 'ink', rng, { wob: 0.1, step: 1.6, op: 0.6, raw: true });
}

// ---------- scene layers ----------
function drawMoon(L, rng, tok) {
  // classic engraved moon: parallel lines bowed to follow the sphere, swelling in the maria, thinning on the bright limb
  const maria = [[-13, -9, 15, 11], [9, -18, 12, 8], [15, 8, 11, 13], [-5, 18, 9, 6], [-26, 8, 8, 6]];
  const mm = (x, y) => {
    const dx = x - MX, dy = y - MY;
    let m = 0;
    for (const [bx, by, rx, ry] of maria) m = Math.max(m, Math.exp(-(((dx - bx) / rx) ** 2 + ((dy - by) / ry) ** 2)) * (1 + 0.25 * Math.sin(dx * 0.45 + dy * 0.3)));
    return clamp(m, 0, 1);
  };
  for (let dy = -MR + 1.3; dy < MR - 0.8; dy += 1.7 * (0.9 + 0.2 * rng())) {
    const half = Math.sqrt(MR * MR - dy * dy) - 0.7;
    if (half < 3) continue;
    const nz = noise(rng), pts = [];
    for (let x = -half; x <= half + 0.1; x += 4) {
      const t = x / half;
      pts.push([MX + x, MY + dy + 2.6 * (1 - t * t) * (0.45 + 0.55 * ((dy / MR + 1) / 2)) + nz(x) * 0.25]);
    }
    chain(L, pts, {
      seg: 4,
      w: (x, y) => {
        const r = Math.hypot(x - MX, y - MY) / MR;
        return (0.5 + 0.7 * mm(x, y)) * (1 - 0.4 * Math.pow(r, 4)) * tok.moon;
      },
      c: () => 'acc',
    });
  }
  const circ = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; circ.push([MX + Math.cos(a) * MR, MY + Math.sin(a) * MR]); }
  taper(L, circ, 1.3, 'acc', rng, { prof: 'flat', wob: 0.3, step: 2.4, press: 0.3 });
}
function drawHalo(L, rng, tok) {
  for (let i = 0; i < 620; i++) {
    const a = rng() * Math.PI * 2, r = MR + 3 + Math.pow(rng(), 2.1) * 52;
    const x = MX + Math.cos(a) * r, y = MY + Math.sin(a) * r;
    if (y > HORIZON - 3) continue;
    if (rng() > 0.55 * tok.moon + 0.2) continue;
    L.stroke(`M${n1(x)} ${n1(y)}h.1`, 'acc', rng() < 0.2 ? 1.25 : 0.8, rng() < 0.4 ? 0.7 : 1);
  }
}
function drawHills(L, rng, tok) {
  const night = tok.body === 'night';
  taper(L, spline([[-10, 165], [70, 158], [150, 161], [210, 154], [300, 164], [420, 161], [470, 158]], false, 3), 0.55, 'ink', rng, { wob: 0.5, op: 0.6 });
  // contour hatching parallel to the ridge: leans with the slope, heavy on the lit side in the dark file and on the shadow side in the light file
  for (let k = 1; k <= 30; k++) {
    const off = 1.6 + k * 2.1 + k * k * 0.012, nz = noise(rng), pts = [];
    for (let x = -8; x <= 868; x += 6) {
      const y = ridgeY(x) + off + nz(x) * 0.4;
      if (y < HORIZON - 0.8) pts.push([x, y]); else { chain(L, pts, hillOpt(night, off)); pts.length = 0; }
    }
    chain(L, pts, hillOpt(night, off));
  }
  taper(L, RIDGE, 0.9, 'ink', rng, { wob: 0.7, step: 3 });
  taper(L, spline([[-10, 176], [40, 172], [100, 173], [150, 176]], false, 3), 0.8, 'ink', rng, { wob: 0.4 });
  taper(L, spline([[170, 176], [230, 171], [280, 174], [330, 176]], false, 3), 0.7, 'ink', rng, { wob: 0.4, op: 0.8 });
  for (let i = 0; i < 14; i++) {
    const x = 468 + rng() * 150 + (i > 9 ? 90 : 0), y0 = ridgeY(x) + 1.5, h = 5 + rng() * 8;
    taper(L, [[x, y0], [x, y0 - h]], 0.8, 'hi', rng, { prof: 'out', raw: true, wob: 0.1 });
    for (let k = 1; k < 4; k++) {
      const yy = y0 - h + k * (h / 3.4), ww = k * 1.2 + 0.5;
      dash(L, x, yy - 1.2, x - ww, yy + 1.5, 0.1, 'ink', 0.5);
      dash(L, x, yy - 1.2, x + ww, yy + 1.5, 0.1, 'ink', 0.5, 0.7);
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = rng() * 880 - 20, len = 60 + rng() * 140, y = HORIZON - 0.3 + rng() * 1.6;
    dash(L, x, y, x + len, y + (rng() - 0.5) * 0.4, 0.4, 'ink', 0.4, 0.8);
  }
  taper(L, [[-10, HORIZON], [870, HORIZON]], 0.8, 'ink', rng, { raw: true, prof: 'flat', wob: 0.15, press: 0.5, step: 8, op: 0.9 });
}
function hillOpt(night, off) {
  return {
    seg: 5,
    w: (x) => {
      const slope = ridgeY(x + 8) - ridgeY(x - 8);
      const shade = clamp(0.5 + slope * 0.07, 0, 1); // 1 = faces away from the moon
      const lit = night ? 1 - shade : shade;
      return (0.2 + 1.0 * Math.exp(-off / 30) * (0.3 + 0.9 * lit)) * (1 - 0.72 * Math.exp(-(((x - 668) / 58) ** 2)));
    },
    c: (x) => (ridgeY(x + 8) - ridgeY(x - 8) < 0 && night ? 'hi' : 'ink'),
    op: 0.95,
  };
}
function drawWater(L, rng, tok) {
  let y = HORIZON + 2.4;
  while (y < 299) {
    const d = (y - HORIZON) / 124, nzr = noise(rng), nzw = noise(rng);
    const gw = 13 + (y - HORIZON) * 0.52, wander = Math.sin(y * 0.11) * (2 + d * 5);
    let x = -4 + rng() * 8;
    while (x < W) {
      const g0 = Math.exp(-(((x - GX - wander) / gw) ** 2));
      const len = g0 > 0.3 ? 8 + rng() * (26 - 12 * g0) : 40 + rng() * 80;
      const x2 = Math.min(W + 4, x + len), xm = (x + x2) / 2;
      const gl = Math.exp(-(((xm - GX - wander) / gw) ** 2));
      if (!(xm >= 440 && pip(GROUND, xm, y + 2)) && rng() > 0.05 + 0.4 * gl) {
        const pts = [];
        for (let px = x; px < x2 + 6; px += 8) pts.push([Math.min(px, x2), y + nzr(px) * 0.5]);
        const w = (0.36 + 0.3 * d) * (0.8 + 0.45 * nzw(xm)) + gl * (0.5 + 0.9 * d);
        L.stroke(plD(pts), gl > 0.3 ? 'acc' : 'ink', w, gl < 0.15 ? 0.8 : 1);
      }
      x = x2 + (g0 > 0.3 ? 1 + rng() * 6 : rng() < 0.25 ? 2 + rng() * 6 : 0);
    }
    y += 1.7 + d * 2.3 + rng() * 0.3;
  }
}
function drawGlitter(L, rng, tok) {
  for (let i = 0; i < 90; i++) {
    const d = Math.pow(rng(), 0.8), y = HORIZON + 3 + d * 118;
    const gw = 12 + (y - HORIZON) * 0.48;
    const x = GX + Math.sin(y * 0.11) * (2 + d * 5) + (rng() + rng() - 1) * gw * 1.0;
    const len = (6 + rng() * 14) * (1 + d);
    dash(L, x - len / 2, y, x + len / 2, y + (rng() - 0.5) * 0.4, 0.3, tok.body === 'night' && rng() < 0.45 ? 'hi' : 'acc', 0.9 + d * 0.8 + rng() * 0.3);
  }
}
function drawGround(L, rng, tok) {
  const night = tok.body === 'night';
  hatch(L, GROUND, {
    rng, ang: -3, sp: 3, seg: [18, 40], solid: true,
    dens: (x, y) => {
      if (x > 600 && x < 720 && pip(FACE, x, y)) return 0;
      const t = gTop(x), slope = gTop(x + 5) - gTop(x - 5);
      return clamp(0.85 * Math.exp(-(y - t) / 16) + 0.08 - slope * 0.035, 0, 1);
    },
    c: (d) => (d > 0.5 ? 'hi' : 'ink'), wmin: 0.35, wmax: 1.1, bow: 0.5,
  });
  taper(L, SHORE, 1.5, 'hi', rng, { wob: 0.8, step: 3, press: 0.35 });
  // the perch boulder: lumpy front edge under the top plane, broken contour lines, irregular base sunk into the ground
  taper(L, spline([[612, 227], [624, 233], [638, 232], [653, 239], [670, 237], [688, 241], [701, 234], [716, 227]], false, 3), 1.2, 'hi', rng, { wob: 0.5, step: 3 });
  const nA = ARC_D.length;
  [[0, 0.3], [0.34, 0.62], [0.68, 1]].forEach(([a, b], i) => {
    if (i === 1 && rng() < 0.5) return;
    taper(L, ARC_D.slice(Math.floor(a * nA), Math.floor(b * nA)), 1.25, 'ink', rng, { raw: true, wob: 0.5, step: 3 });
  });
  for (let k = 1; k <= 5; k++) {
    const t = k / 6, pts = [];
    for (let x = 610; x <= 716; x += 5) {
      const f = interp(FRONT_D, x), a = interp(ARC_D, x);
      if (f != null && a != null) pts.push([x, f * (1 - t) + a * t + Math.sin(x * 0.23 + k * 1.7) * 0.5]);
    }
    chain(L, pts, { seg: 4, w: (x) => (rng() < 0.28 ? 0 : 0.25 + 0.85 * (night ? clamp(1 - (x - 604) / 120, 0.1, 1) : clamp((x - 604) / 120, 0.2, 1)) * (1 - t * 0.5)), c: (x) => (x < 650 && night ? 'hi' : 'ink') });
  }
  taper(L, [[628, 241], [634, 247], [631, 254]], 0.7, 'ink', rng, { wob: 0.2, step: 2 });
  taper(L, [[668, 246], [674, 251], [672, 258]], 0.7, 'ink', rng, { wob: 0.2, step: 2 });
  taper(L, [[596, 244], [601, 251], [610, 254], [614, 250]], 0.9, 'ink', rng, { wob: 0.3, step: 2 });
  taper(L, [[712, 258], [720, 262], [730, 260], [733, 254]], 0.9, 'ink', rng, { wob: 0.3, step: 2 });
  for (const gx of [468, 520, 560, 604, 722, 770, 812]) {
    const base = gTop(gx) + 1;
    for (let b = 0; b < 5; b++) {
      const lean = (rng() - 0.5) * 9, h = 6 + rng() * 9;
      taper(L, [[gx + b * 1.4 - 3, base + 1], [gx + b * 1.4 - 3 + lean * 0.4, base - h * 0.55], [gx + b * 1.4 - 3 + lean, base - h]], 0.8, rng() < 0.6 ? 'hi' : 'ink', rng, { prof: 'out', wob: 0.1, step: 2 });
    }
  }
}
function drawPine(L, rng, x, base, top, wMax) {
  const h = base - top, lt = [], rt = [];
  const tiers = [];
  let y = top;
  while (y < base - 10) { tiers.push(y); y += 8 + rng() * 10 + (y - top) * 0.05; }
  tiers.forEach((ty) => {
    const f = (ty - top) / h;
    const tierLen = (2.5 + wMax * Math.pow(f, 0.75)) * (0.65 + 0.7 * rng());
    const tierDroop = 0.12 + rng() * 0.6;
    const tx = x + (rng() - 0.5) * 1.6;
    for (const side of [-1, 1]) {
      const sideMul = 0.6 + 0.8 * rng();
      const nb = 2 + (rng() < 0.45 ? 1 : 0) + (f > 0.5 ? 1 : 0);
      let yy = ty + rng() * 2;
      for (let j = 0; j < nb; j++) {
        yy += 2.8 + rng() * 2.6;
        if (rng() < 0.12) continue;
        const len = tierLen * sideMul * (0.5 + 0.5 * ((j + 1) / nb)) * (0.7 + 0.6 * rng());
        const droop = 1.5 + len * Math.max(0.05, tierDroop + (rng() - 0.5) * 0.4);
        const ex = tx + side * len, ey = yy + droop;
        const cx = tx + side * len * (0.4 + rng() * 0.3), cy = yy + droop * (0.05 + rng() * 0.3);
        const lit = side < 0;
        const col = lit ? 'hi' : 'ink', w = lit ? 0.95 - 0.25 * (j / nb) : 0.6, op = lit ? 1 : 0.75;
        L.stroke(`M${n1(tx)} ${n1(yy)}q${n1(cx - tx)} ${n1(cy - yy)} ${n1(ex - tx)} ${n1(ey - yy)}`, col, w, op);
        // needle strokes hanging along the bough, and a twig at the tip on some
        const nn = 2 + (rng() < 0.5 ? 1 : 0);
        for (let q = 0; q < nn; q++) {
          const t = 0.35 + 0.6 * rng(), u = 1 - t;
          const px = u * u * tx + 2 * u * t * cx + t * t * ex, py = u * u * yy + 2 * u * t * cy + t * t * ey;
          dash(L, px, py, px + side * (0.3 + rng() * 0.8), py + 2.2 + rng() * 2.4, 0.15, col, 0.42, lit ? 0.9 : 0.6);
        }
        if (rng() < 0.55) {
          const ax = ex - side * (1 + rng() * 2.4), ay = ey + 2.5 + rng() * 3;
          L.stroke(`M${n1(ex)} ${n1(ey)}q${n1((ax - ex) * 0.2)} ${n1((ay - ey) * 0.7)} ${n1(ax - ex)} ${n1(ay - ey)}`, col, w * 0.7, op);
        }
        if (j === nb - 1 && rng() < 0.85) (lit ? lt : rt).push([ex, ey + 2]);
      }
    }
  });
  taper(L, [[x + 0.3, base], [x - 0.4, (base + top) / 2], [x + 0.2, top]], 1.5, 'ink', rng, { prof: 'out', wob: 0.4, step: 4 });
  taper(L, [[x - 0.9, base], [x - 1.4, (base + top) / 2], [x - 0.9, top + 6]], 0.6, 'hi', rng, { prof: 'out', wob: 0.3, step: 4 });
  const sil = [[x, top - 1], ...lt, [x - 2, base], [x + 2, base], ...rt.reverse()];
  L.poly(polyD(sil), 'void');
}
function drawPines(L, rng) {
  drawPine(L, rng, 774, gTop(774) + 2, 112, 12);
  drawPine(L, rng, 803, gTop(803) + 2, 50, 18);
  drawPine(L, rng, 830, gTop(830) + 2, 14, 24);
  drawPine(L, rng, 851, gTop(851) + 2, 78, 7);
}

// ---------- stars (twinkle by steps, not boil) ----------
function starField(tok) {
  const rng = rngOf(77);
  const groups = [[], [], []];
  const crosses = [];
  let placed = 0, guard = 0;
  while (placed < 34 && guard++ < 3000) {
    const x = rng() * 840 + 10, y = 8 + rng() * 135;
    if (Math.hypot(x - MX, y - MY) < MR + 40) continue;
    if (x > 735 && y > 0) continue;
    if (y > ridgeY(x) - 8) continue;
    if (x > 590 && y < 40 && x < 700) continue; // shooting star lane stays clear
    if (placed < 7) crosses.push([x, y, 3 + rng() * 3]);
    else groups[placed % 3].push([x, y, rng() < 0.25]);
    placed++;
  }
  let out = '';
  groups.forEach((g, i) => {
    out += `<g class="tw tw${i}" stroke="${tok.hi}" stroke-linecap="round" fill="none">` +
      g.map(([x, y, big]) => `<path stroke-width="${big ? 1.7 : 1.15}" d="M${n1(x)} ${n1(y)}h.1"/>`).join('') + '</g>';
  });
  const L = new Layer(), r2 = rngOf(5);
  for (const [x, y, s] of crosses) {
    dash(L, x - s, y, x + s, y, 0.05, 'hi', 0.6);
    dash(L, x, y - s * 1.15, x, y + s * 1.15, 0.05, 'hi', 0.6);
    L.stroke(`M${n1(x)} ${n1(y)}h.1`, 'hi', 1.5);
  }
  out += `<g class="tw tw1">${L.svg(tok)}</g>`;
  return out;
}

// ---------- assemble ----------
const PERIOD = { water: 0.72, glit: 0.6, moon: 0.66, halo: 0.78, hills: 0.9, ground: 0.81, pines: 0.72, cat: 0.6 };

// shared: only two distinct drawings, the third boil frame re-uses the first nudged by a fraction of a pixel
function boil(id, tok, seed, gen, shared = false) {
  let out = '';
  for (let v = 0; v < 3; v++) {
    if (shared && v === 2) { out += `<use href="#${id}-a" x=".6" y="-.5" class="b ${id} ${id}2"/>`; continue; }
    const L = new Layer();
    gen(L, rngOf(seed + v * 1013), tok);
    // the id sits on a plain inner group so the <use> clone carries no boil class (else it fades itself out)
    const body = shared && v === 0 ? `<g id="${id}-a">${L.svg(tok)}</g>` : L.svg(tok);
    out += `<g class="b ${id} ${id}${v}">${body}</g>`;
  }
  return out;
}
function boilCat(tok) {
  let out = '';
  for (let v = 0; v < 3; v++) {
    const rng = rngOf(900 + v * 331);
    const B = new Layer(), T = new Layer(), E = new Layer();
    drawCat(B, T, rng, tok);
    drawEars(E, rng, tok);
    out += `<g class="b cat cat${v}"><g transform="translate(${CATX} ${CATY}) scale(${CATS})">${B.svg(tok)}<g class="tail">${T.svg(tok)}</g><g class="ear">${E.svg(tok)}</g></g></g>`;
  }
  return out;
}

function css() {
  let s = '.b{opacity:0}.cat0,.water0,.glit0,.moon0,.halo0,.hills0,.ground0,.pines0{opacity:1}.ss{opacity:0}';
  s += '.tail,.ear{transform-box:fill-box}.tail{transform-origin:2% 55%}.ear{transform-origin:50% 100%}';
  s += '@media(prefers-reduced-motion:no-preference){';
  s += '@keyframes bl{0%{opacity:1}33.34%{opacity:0}100%{opacity:0}}';
  for (const [id, p] of Object.entries(PERIOD)) {
    s += `.${id}{animation:bl ${p}s step-end infinite}.${id}1{animation-delay:-${(p * 2 / 3).toFixed(3)}s}.${id}2{animation-delay:-${(p / 3).toFixed(3)}s}`;
  }
  s += '@keyframes tw{0%{opacity:1}38%{opacity:.25}50%{opacity:1}100%{opacity:1}}';
  s += '.tw{animation:tw 4.6s step-end infinite}.tw1{animation-duration:6.1s;animation-delay:-2s}.tw2{animation-duration:5.3s;animation-delay:-3.5s}';
  s += '@keyframes tail{0%,84%{transform:rotate(0)}85%{transform:rotate(-9deg)}87%{transform:rotate(7deg)}89%{transform:rotate(-5deg)}91%{transform:rotate(3deg)}93%,100%{transform:rotate(0)}}';
  s += '.tail{animation:tail 6.5s step-end infinite}';
  s += '@keyframes ear{0%,58%{transform:rotate(0)}59%{transform:rotate(-8deg)}61%{transform:rotate(3deg)}63%,100%{transform:rotate(0)}}';
  s += '.ear{animation:ear 11s step-end infinite}';
  s += '@keyframes ss{0%,61%{opacity:0;transform:translate(0,0)}62%{opacity:0;transform:translate(0,0)}65%{opacity:1;transform:translate(-6px,2px)}86%{opacity:1;transform:translate(-132px,48px)}90%,100%{opacity:0;transform:translate(-140px,51px)}}';
  s += '.ss{animation:ss 20s linear infinite}';
  s += '}';
  return s;
}

function build(name) {
  const tok = INKS[name];
  const dTok = tok;
  const maskShapes = `<g transform="translate(${CATX} ${CATY}) scale(${CATS})" fill="#000" stroke="#000" stroke-width="2.4" stroke-linejoin="round">` +
    [SIL, TAIL_POLY].map((p) => `<path d="${polyD(p)}"/>`).join('') + '</g>';
  const groundMask = `<path fill="#000" d="${polyD(GROUND.map(([x, y]) => [x, y]))}"/>`;
  const defs = `<defs>
<mask id="occ" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${groundMask}${maskShapes}</mask>
<mask id="occc" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${maskShapes}</mask>
</defs>`;
  const ss = (() => {
    const L = new Layer(), r = rngOf(3);
    L.poly('M0 -.8L52 -19.5L0 .8Z', 'hi', 0.9);
    L.stroke('M0 0h.1', 'hi', 2.1);
    return `<g transform="translate(618 36)"><g class="ss">${L.svg(dTok)}</g></g>`;
  })();
  const bg = `<g mask="url(#occ)">` +
    starField(dTok) +
    boil('halo', dTok, 11, drawHalo) + boil('moon', dTok, 21, drawMoon) +
    boil('hills', dTok, 31, drawHills, true) + boil('water', dTok, 41, drawWater, true) + boil('glit', dTok, 51, drawGlitter) +
    ss + `</g>`;
  const fg = `<g mask="url(#occc)">${boil('ground', dTok, 61, drawGround, true)}</g>` + boilCat(dTok) + boil('pines', dTok, 71, (L, rng) => drawPines(L, rng), true);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t"><title id="t">An engraved night shore: Mimi the black cat sits on a rock and watches the moon over still water</title><style>${css()}</style>${defs}${bg}${fg}</svg>`;
  return svg;
}

if (import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of ['dark', 'light']) {
    const svg = build(name);
    const f = path.join(OUT, `hero-ink-${name}.svg`);
    fs.writeFileSync(f, svg);
    console.log(f, (svg.length / 1024).toFixed(1) + ' KB');
  }
}
export { build };
