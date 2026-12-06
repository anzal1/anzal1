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

/** Owners whose public repos are shown in the top list. */
const OWNERS = [['users', ME], ['orgs', 'halleylabs']];
const TOP = 6;

/** Most starred public, non-fork, non-archived repos of him and halleylabs. Stars desc, then last push. */
function topRepos() {
  const all = [];
  for (const [kind, who] of OWNERS) {
    const q = kind === 'users' ? 'type=owner' : 'type=public';
    const list = JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp', `${kind}/${who}/repos?${q}&per_page=100`], { encoding: 'utf8', maxBuffer: 64 << 20 })).flat();
    all.push(...list);
  }
  const ok = all.filter((j) => !j.private && !j.fork && !j.archived && !j.disabled && j.full_name.toLowerCase() !== `${ME}/${ME}`);
  ok.sort((a, b) => b.stargazers_count - a.stargazers_count || Date.parse(b.pushed_at) - Date.parse(a.pushed_at));
  const top = ok.slice(0, TOP).map((j) => ({
    owner: j.owner.login, name: j.name, url: j.html_url,
    description: COPY.repos?.[j.full_name] ?? j.description ?? '',
    stars: j.stargazers_count, forks: j.forks_count, language: j.language, pushedAt: j.pushed_at,
  }));
  // Plate file slug: the repo name, with the owner in front only when two names collide.
  for (const r of top) r.slug = top.filter((o) => o.name === r.name).length > 1 ? `${r.owner}-${r.name}` : r.name;
  return top;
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

const repos = topRepos();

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
console.log(`v3.json: ${repos.length} repos (${repos.map((r) => `${r.name} ${r.stars}`).join(', ')}), ${data.total} merged PRs in ${data.projects} projects`);
