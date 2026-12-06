/**
 * Hero: a sparse hand-drawn line scene that draws itself, holds, fades and loops.
 * Strokes come from scripts/scene/trace.py (centerline trace of a pen drawing) in data/hero-strokes.json.
 * Pen order: the desk scene, the lamp lights, the shadow knight on the wall, then the window.
 * SMIL drives the draw so it runs inside an <img>; the README serves a still for reduced motion.
 */
import { readFileSync } from 'node:fs';
import { DARK, LIGHT, write, ROOT } from '../v3/primer.mjs';
import { join } from 'node:path';

const D = JSON.parse(readFileSync(join(ROOT, 'data/hero-strokes.json'), 'utf8'));
const T = 14;                        // loop seconds
const PLAN = { scene: [0.2, 3.9], shadow: [4.3, 6.1], window: [6.1, 7.1] };  // pen time windows per group
const FADE = [12.0, 13.0];
const LAMP = { x: 1717, y: 425 };    // flame centre in drawing space
const r = (n) => Math.round(n * 10) / 10;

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

// crop to the drawing with a margin
const all = D.strokes.flatMap((s) => s.p);
const minX = Math.min(...all.map((p) => p[0])) - 24, maxX = Math.max(Math.max(...all.map((p) => p[0])) + 24, LAMP.x + 124);  // room for the whole lamp glow
const minY = Math.min(...all.map((p) => p[1])) - 20, maxY = Math.min(D.h, Math.max(...all.map((p) => p[1])) + 4);
const VW = r(maxX - minX), VH = r(maxY - minY);

/** Catmull-Rom through the points, as cubic Beziers. */
function path(P) {
  if (P.length === 2) return `M${P[0][0]} ${P[0][1]}L${P[1][0]} ${P[1][1]}`;
  let d = `M${P[0][0]} ${P[0][1]}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0])} ${r(c1[1])} ${r(c2[0])} ${r(c2[1])} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

// schedule: one pen per group, constant speed inside its window
const sched = [];
for (const [g, [t0, t1]] of Object.entries(PLAN)) {
  const S = D.strokes.filter((s) => s.g === g);
  const total = S.reduce((a, s) => a + s.len, 0) || 1;
  // time is shared by length, plus a small fixed share per stroke for the pen lifting between strokes
  const LIFT = 0.15, unit = (t1 - t0) / (total + LIFT * total / S.length * S.length);
  let t = t0;
  for (const s of S) { const dur = s.len * unit; sched.push({ s, a: t, b: t + dur }); t += dur + LIFT * (total / S.length) * unit; }
}
const kt = (t) => (t / T).toFixed(4);

function draw(t) {
  const ink = t.name === 'dark' ? '#e8e6e3' : '#1f1d1a';
  const shade = t.name === 'dark' ? '#8a8a8a' : '#8a857d';
  const glow = t.accent;
  const one = ({ s, a, b }) =>
    `<path d="${path(s.p)}" pathLength="1" stroke-dasharray="1 1.1" stroke-dashoffset="1.05"${s.g === 'shadow' ? ' class="sh"' : ''}><animate attributeName="stroke-dashoffset" dur="${T}s" repeatCount="indefinite" values="1.05;1.05;0;0" keyTimes="0;${kt(a)};${kt(b)};1" calcMode="linear"/><animate attributeName="opacity" dur="${T}s" repeatCount="indefinite" values="0;1" keyTimes="0;${kt(a)}" calcMode="discrete"/></path>`;
  const lit = sched.filter((x) => x.s.g !== 'shadow').map(one).join('');
  const shadow = sched.filter((x) => x.s.g === 'shadow').map(one).join('');
  const lampOn = PLAN.scene[1] - 0.1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(minX)} ${r(minY)} ${VW} ${VH}" width="${Math.round(VW / 2)}" height="${Math.round(VH / 2)}" role="img" aria-labelledby="t d">
<title id="t">Anzal and Mimi, drawn in ink</title>
<desc id="d">A hand-drawn line scene that draws itself. A young man seen from behind works at a laptop at his desk, with his cat Mimi sitting beside him looking up and an oil lamp at the end of the desk. When the lamp lights, their shadows appear on the wall as a knight in armour holding a lance and a small cat walking at his feet. A window shows the moon and stars. The drawing holds, fades and starts again.</desc>
<defs><radialGradient id="gl"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset=".5" stop-color="${glow}" stop-opacity=".16"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs>
<style>path{fill:none;stroke:${ink};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.sh{stroke:${shade}}</style>
<g>
<animate attributeName="opacity" dur="${T}s" repeatCount="indefinite" values="1;1;0;0" keyTimes="0;${kt(FADE[0])};${kt(FADE[1])};1"/>
<circle cx="${LAMP.x}" cy="${LAMP.y}" r="120" fill="url(#gl)" opacity="0"><animate attributeName="opacity" dur="${T}s" repeatCount="indefinite" values="0;0;1;.8;1;.85;1;1" keyTimes="0;${kt(lampOn)};${kt(lampOn + 0.6)};${kt(7)};${kt(8.5)};${kt(10)};${kt(11.2)};1"/></circle>
${lit}
<g><animate attributeName="opacity" dur="${T}s" repeatCount="indefinite" values="1;1;.8;1;.86;1;.9;1" keyTimes="0;${kt(7)};${kt(7.6)};${kt(8.5)};${kt(9.3)};${kt(10)};${kt(11.2)};1"/>${shadow}</g>
</g>
</svg>
`;
}
/** The still for reduced motion: every stroke drawn, the lamp lit, nothing animated. */
const still = (t) => draw(t).replace(/<animate [^>]*\/>/g, '').replace(/stroke-dashoffset="1.05"/g, 'stroke-dashoffset="0"').replace('fill="url(#gl)" opacity="0"', 'fill="url(#gl)" opacity="1"');  // stills keep every stroke visible
for (const t of [LIGHT, DARK]) {
  console.log(write(`assets/v3/hero-line-${t.name}.svg`, draw(t)), (draw(t).length / 1024).toFixed(0) + ' KB');
  console.log(write(`assets/v3/hero-line-${t.name}-still.svg`, still(t)), (still(t).length / 1024).toFixed(0) + ' KB');
}
