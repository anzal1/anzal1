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
const REPOS = [
  ['quicky-wiki', 'https://github.com/halleylabs/quicky-wiki'],
  ['nullhawk', 'https://github.com/anzal1/nullhawk'],
  ['ai-system-design', 'https://github.com/anzal1/ai-system-design'],
  ['fasthands', 'https://github.com/halleylabs/fasthands'],
  ['agentreplay', 'https://github.com/halleylabs/agentreplay'],
  ['pact', 'https://github.com/halleylabs/pact'],
];

const scenery = `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/scenery-dark.svg">
  <img alt="Animated pixel-art landscape that runs through a full day on a loop. Mimi, a small black cat, sits on the near hill watching the sunset and the moon." src="assets/scenery-light.svg" width="860">
</picture>`;

const links = LINKS.map(([n, href]) => {
  const label = copy.links[n];
  return linked(href, `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/v3/link-${n}-dark.svg"><img alt="${label}" src="assets/v3/link-${n}-light.svg" height="32"></picture>`);
}).join('&nbsp;');

const repoRows = [];
for (let i = 0; i < REPOS.length; i += 2) {
  repoRows.push(REPOS.slice(i, i + 2).map(([n, href]) => linked(href, pic(`repo-${n}`, { width: '49%' }))).join(' '));
}

const postCards = posts.slice(0, 3).map((p) =>
  linked(p.url, pic(`post-${p.slug}`, { width: '32%', alt: `${p.title}, ${p.date}` }))).join(' ');

const md = `${scenery}

<h3 align="center">${copy.intro}</h3>

<p align="center">${links}</p>

${pic('now')}

${pic('work')}

### Open source

${repoRows.join('\n\n')}

### Upstream

${linked('https://github.com/pulls?q=is%3Apr+author%3Aanzal1+is%3Amerged+is%3Apublic', pic('upstream'))}

### Activity

${pic('journey')}

${pic('skyline')}

${pic('live')}

### Writing

${postCards}

${pic('toolkit')}
`;
writeFileSync(join(ROOT, 'README.md'), md);
console.log(`README.md: ${md.split('\n').length} lines`);
