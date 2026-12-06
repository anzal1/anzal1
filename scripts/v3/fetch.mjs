/**
 * Fetches the live numbers the v3 plates draw, into data/v3.json.
 * The only v3 script that touches the network: it shells out to the `gh` CLI
 * (authenticated locally, and in Actions through GH_TOKEN) and fetches org
 * avatars once so every plate afterwards draws offline.
 *
 *   node scripts/v3/fetch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './primer.mjs';

const ME = 'anzal1';
const COPY = JSON.parse(readFileSync(join(ROOT, 'data', 'v3-copy.json'), 'utf8'));

/** Owners whose merged PRs are his own, a team's, or a client's, not upstream work. */
const EXCLUDE = new Set([
  'anzal1', 'halleylabs', 'dushyantkhosla', 'BeA-Brand', 'Botfather', 'jaywcjlove', 'zed-industries', 'tensorchord',
  'elder-plinius', 'alesha-pro', 'orca-dev-projects', 'm3rashid', 'GDSC-soln-challenge', 'Nexus-Software-Solutions',
  'sparkindia1', 'punkpeye',
].map((s) => s.toLowerCase()));

const gh = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 << 20 }));

function repoInfo(full) {
  const j = gh(`repos/${full}`);
  return {
    name: j.name, owner: j.owner.login, stars: j.stargazers_count, forks: j.forks_count,
    language: j.language, html_url: j.html_url,
  };
}

/** Every merged PR he authored, paged 100 at a time (the search API caps at 1000). */
function mergedPrs() {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const j = gh(`search/issues?q=author:${ME}+is:pr+is:merged&per_page=100&page=${page}`);
    out.push(...j.items);
    if (j.items.length < 100) break;
  }
  return out;
}

async function avatar(owner) {
  const res = await fetch(`https://github.com/${owner}.png?size=64`);
  if (!res.ok) throw new Error(`avatar ${owner}: ${res.status}`);
  const type = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}

const repos = {};
for (const full of Object.keys(COPY.repos)) repos[full] = repoInfo(full);

const counts = new Map();
for (const pr of mergedPrs()) {
  const full = pr.repository_url.replace('https://api.github.com/repos/', '');
  if (EXCLUDE.has(full.split('/')[0].toLowerCase())) continue;
  counts.set(full, (counts.get(full) ?? 0) + 1);
}

const upstream = [];
for (const [full, count] of counts) {
  const [owner, name] = full.split('/');
  upstream.push({
    repo: full, owner, name, count,
    url: `https://github.com/${full}/pulls?q=is%3Apr+author%3A${ME}+is%3Amerged`,
    avatar: await avatar(owner),
  });
}
upstream.sort((a, b) => b.count - a.count || a.repo.localeCompare(b.repo));

const data = {
  repos,
  upstream,
  total: upstream.reduce((s, u) => s + u.count, 0),
  projects: upstream.length,
};
writeFileSync(join(ROOT, 'data', 'v3.json'), JSON.stringify(data, null, 1) + '\n');
console.log(`v3.json: ${Object.keys(repos).length} repos, ${data.total} merged PRs in ${data.projects} projects`);
