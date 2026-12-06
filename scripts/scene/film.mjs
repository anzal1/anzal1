/**
 * Hero film: four engravings cut like limited animation, ~14 s loop.
 *   node scripts/scene/film.mjs   -> assets/v3/hero-film-{light,dark}.svg
 * Reads assets/film-src/{p1,p2,p3,banner}.jpg (see film-prep.mjs), embeds them
 * as base64. Timing is CSS keyframes (opacity and transform only). The line
 * boil is an feTurbulence + feDisplacementMap filter whose seed steps through
 * SMIL discrete values, 4 times a second. Reduced motion: P3 still, no boil,
 * no flicker.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const W = 1792, H = 672, T = 14;
const img = (n) => 'data:image/jpeg;base64,' + readFileSync(new URL(`assets/film-src/${n}.jpg`, ROOT)).toString('base64');
const pc = (s) => +(s / T * 100).toFixed(3);
const EPS = 0.01;   // hard cut: two keyframes 0.01% apart

// Shot times in seconds
const CUT2 = 3, CUT3 = 5, PUSH0 = 8, PUSH1 = 9.5, XF1 = 10.1, OUT1 = 12.6, XF2 = 13.4;
const BW = 1872;   // banner image width: 70 px wider than the frame, extra strip on the right

// Match cut on the castle. In P3 the window castle's keep top sits at (253,215);
// push 4x with x clamped at 0 so no paper edge shows, castle lands at (1012,200).
// In the banner the keep top is at (1501,103); scale BS puts it on the same spot.
const PS = 4, PTY = -660, BS = 2.3;
const PUSH_T = `translate(0px,${PTY}px) scale(${PS})`;
const BTX = Math.round(253 * PS - 1501 * BS), BTY = Math.round(215 * PS + PTY - 103 * BS);
const MATCH_T = `translate(${BTX}px,${BTY}px) scale(${BS})`;

const css = (reduced) => `
  svg{background:none}
  .l{transform-origin:0 0;animation-duration:${T}s;animation-iteration-count:infinite;animation-timing-function:linear}
  #p3{opacity:0;animation-name:p3,push}
  @keyframes p3{0%,${pc(CUT3) - EPS}%{opacity:0}${pc(CUT3)}%,100%{opacity:1}}
  @keyframes push{0%,${pc(PUSH0)}%{transform:translate(0px,0px) scale(1);animation-timing-function:ease-in-out}${pc(PUSH1)}%,100%{transform:${PUSH_T}}}
  #bn{opacity:0;animation-name:bn,drift}
  @keyframes bn{0%,${pc(PUSH1)}%{opacity:0}${pc(XF1)}%,100%{opacity:1}}
  @keyframes drift{0%,${pc(PUSH1)}%{transform:${MATCH_T}}${pc(XF1)}%{transform:${MATCH_T};animation-timing-function:cubic-bezier(.3,0,.25,1)}${pc(OUT1)}%,100%{transform:translate(0px,0px) scale(1)}}
  #p1{animation-name:p1}
  @keyframes p1{0%,${pc(CUT2) - EPS}%{opacity:1}${pc(CUT2)}%,${pc(XF2)}%{opacity:0}100%{opacity:1}}
  #fl{animation:flv ${T}s linear infinite}
  @keyframes flv{0%,${pc(PUSH0 - 0.35)}%{opacity:1}${pc(PUSH0)}%,${pc(XF2)}%{opacity:0}100%{opacity:1}}
  #fli{animation:fli 2.3s step-end infinite}
  @keyframes fli{0%{opacity:.5}9%{opacity:.78}17%{opacity:.42}30%{opacity:.7}38%{opacity:.55}52%{opacity:.85}61%{opacity:.46}74%{opacity:.68}86%{opacity:.52}93%{opacity:.8}}
  @media (prefers-reduced-motion:reduce){
    .l,#fl,#fli{animation:none}
    #p3{opacity:1}#p1,#bn{opacity:0}#fl{display:none}
    #boil{filter:none}
  }`;

const build = (dark) => {
  const dim = dark
    ? `<filter id="dim" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.9 0 0 0 0  0 0.86 0 0 0  0 0 0.78 0 0  0 0 0 1 0"/></filter>`
    : '';
  const seeds = '3;41;17;88;26;63';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d">
<title id="t">A man, his cat and the knight on the wall</title>
<desc id="d">A black-and-white engraving in the style of Durer. A young man seen from behind works at a laptop by an oil lamp while his black cat Mimi sits on the desk looking up. On the wall the lamp throws his shadow as an armoured knight with a lance, and the cat's shadow walks beside him. The cat steps onto the keyboard, the shadow knight looks down, then the man scratches her head and the shadow knight kneels to stroke the shadow cat. The view pushes in through the window and becomes the knight and cat walking toward a castle on a hill. Then it returns to the desk.</desc>
<style>${css()}</style>
<defs>
  <clipPath id="c"><rect width="${W}" height="${H}" rx="6"/></clipPath>
  <filter id="b" filterUnits="userSpaceOnUse" x="-20" y="-20" width="${W + 40}" height="${H + 40}">
    <feTurbulence type="fractalNoise" baseFrequency="0.018 0.022" numOctaves="2" seed="3" result="n">
      <animate attributeName="seed" calcMode="discrete" values="${seeds}" dur="1.5s" repeatCount="indefinite"/>
    </feTurbulence>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="3.4" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  ${dim}
  <radialGradient id="g"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset=".45" stop-color="#ff9a3c" stop-opacity=".22"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>
</defs>
<g clip-path="url(#c)">
  <g${dark ? ' filter="url(#dim)"' : ''}>
    <g id="boil" filter="url(#b)"><g transform="translate(${-W * 0.005} ${-H * 0.005}) scale(1.01)">
      <image href="${img('p2')}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>
      <g id="p3" class="l"><image href="${img('p3')}" width="${W}" height="${H}" preserveAspectRatio="none"/></g>
      <g id="bn" class="l"><image href="${img('banner')}" width="${BW}" height="${H}" preserveAspectRatio="none"/></g>
      <g id="p1" class="l"><image href="${img('p1')}" width="${W}" height="${H}" preserveAspectRatio="none"/></g>
    </g></g>
  </g>
  <g id="fl"><g id="fli"><ellipse cx="1530" cy="420" rx="300" ry="240" fill="url(#g)"/></g></g>
</g>
</svg>
`;
};

mkdirSync(new URL('assets/v3/', ROOT), { recursive: true });
for (const [name, dark] of [['light', false], ['dark', true]]) {
  const s = build(dark);
  writeFileSync(new URL(`assets/v3/hero-film-${name}.svg`, ROOT), s);
  console.log(name, (s.length / 1e6).toFixed(2), 'MB');
}
