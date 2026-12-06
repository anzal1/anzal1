/**
 * Writes README.md from the v3 plates. Words stay in data/v3-copy.json; the
 * README itself is pictures, links and alt text.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './primer.mjs';

const json = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const copy = json('data/v3-copy.json');
const posts = json('data/v3-posts.json');
const desc = (name) => {
  const s = readFileSync(join(ROOT, `assets/v3/${name}-light.svg`), 'utf8');
  return (s.match(/<desc id="d">([^<]*)</) || [])[1] || name;
};

const pic = (name, { width = '860', alt = desc(name), base = 'assets/v3' } = {}) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}/${name}-dark.svg"><img alt="${alt}" src="${base}/${name}-light.svg" width="${width}"></picture>`;
const linked = (href, inner) => `<a href="${href}">${inner}</a>`;

const LINKS = [
  ['site', 'https://anzalabidi.dev'],
  ['writing', 'https://anzalabidi.dev/writing/'],
  ['x', 'https://x.com/AnzalAbidi'],
  ['linkedin', 'https://www.linkedin.com/in/anzal-husain-abidi-740a40204/'],
  ['email', 'mailto:anzalabidi@gmail.com'],
];
const REPOS = json('data/v3.json').repos;

const HERO_ALT = 'A hand-drawn line scene that draws itself. Anzal works at his laptop late at night with his cat Mimi beside him looking up. When the oil lamp lights, their shadows on the wall become a knight holding a lance and a small cat at his feet. A window shows the moon and stars.';
const scenery = `<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="assets/v3/hero-line-dark-still.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/v3/hero-line-light-still.svg">
  <source media="(prefers-color-scheme: dark)" srcset="assets/v3/hero-line-dark.svg">
  <img alt="${HERO_ALT}" src="assets/v3/hero-line-light.svg" width="860">
</picture>`;

const links = LINKS.map(([n, href]) => {
  const label = copy.links[n];
  return linked(href, `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/v3/link-${n}-dark.svg"><img alt="${label}" src="assets/v3/link-${n}-light.svg" height="32"></picture>`);
}).join('&nbsp;');

const repoRows = [];
for (let i = 0; i < REPOS.length; i += 3) {
  repoRows.push(`<p align="center">${REPOS.slice(i, i + 3).map((R) => linked(R.url, pic(`repo-${R.slug}`, { width: '32%', alt: `${R.owner}/${R.name}, ${R.stars} stars` }))).join(' ')}</p>`);
}

const postCards = `<p align="center">${posts.slice(0, 3).map((p) =>
  linked(p.url, pic(`post-${p.slug}`, { width: '32%', alt: `${p.title}, ${p.date}` }))).join(' ')}</p>`;

const intro = copy.intro ? `<h3 align="center">${copy.intro}</h3>\n\n` : '';

const md = `${scenery}

${intro}<p align="center">${links}</p>

${repoRows.join('\n')}

${pic('career')}

${linked('https://github.com/pulls?q=is%3Apr+author%3Aanzal1+is%3Amerged+is%3Apublic', pic('upstream'))}

${pic('pulse')}

${postCards}
`;
writeFileSync(join(ROOT, 'README.md'), md);
console.log(`README.md: ${md.split('\n').length} lines`);
