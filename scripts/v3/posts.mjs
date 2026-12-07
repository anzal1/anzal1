/**
 * Builds data/v3-posts.json: the newest four posts on anzalabidi.dev.
 * Reads the site's RSS feed for title, date and url, then each post page's
 * og:image, and crops the cover to 560 x 300 as a JPEG under 40 KB, then re-encodes it
 * as WebP (about half the bytes at the same look) when `cwebp` is installed.
 * Resizing uses ImageMagick (`magick`, then `convert`) and falls back to the
 * macOS `sips`, so it runs in Actions and locally.
 *
 *   node scripts/v3/posts.mjs
 */
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './primer.mjs';

const SITE = 'https://anzalabidi.dev';
const COUNT = 4, W = 560, H = 300, LIMIT = 40000;

const text = async (url) => {
  const res = await fetch(url, { headers: { 'user-agent': 'anzal1-profile-refresh' } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
};
const unxml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").trim();
const tag = (s, t) => { const m = s.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? unxml(m[1]) : ''; };

const has = (bin) => { try { execFileSync(bin, ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };
const IM = ['magick', 'convert'].find(has);
const CWEBP = has('cwebp');
/** WebP from the clean crop, at the highest quality that lands under 70% of the JPEG's bytes
 *  (WebP holds up better than JPEG as quality drops); null when cwebp is missing or it never does. */
function webp(jpg, out, size) {
  if (!CWEBP) return null;
  for (let q = 82; q >= 40; q -= 6) {
    execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', jpg, '-o', out]);
    const b = readFileSync(out);
    if (b.length < size * 0.7) return b;
  }
  return null;
}

/** Crop-to-fill resize into out.jpg at the given quality (1 to 100). */
function render(src, out, q) {
  if (IM) {
    execFileSync(IM, [src + '[0]', '-resize', `${W}x${H}^`, '-gravity', 'center', '-extent', `${W}x${H}`,
      '-background', 'white', '-alpha', 'remove', '-strip', '-interlace', 'Plane', '-quality', String(q), out]);
    return;
  }
  const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', src], { encoding: 'utf8' });
  const w = +dims.match(/pixelWidth: (\d+)/)[1], h = +dims.match(/pixelHeight: (\d+)/)[1];
  const s = Math.max(W / w, H / h);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q),
    '-z', String(Math.round(h * s)), String(Math.round(w * s)), '--cropToHeightWidth', String(H), String(W), src, '--out', out], { stdio: 'ignore' });
}

const rss = await (await text(`${SITE}/rss.xml`)).text();
const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
  const link = tag(m[1], 'link');
  return { slug: link.match(/\/writing\/([^/]+)\/?$/)?.[1], title: tag(m[1], 'title'), url: link, date: new Date(tag(m[1], 'pubDate')).toISOString().slice(0, 10) };
}).filter((p) => p.slug);
items.sort((a, b) => b.date.localeCompare(a.date));

const dir = mkdtempSync(join(tmpdir(), 'v3posts-'));
const out = [];
try {
  for (const p of items.slice(0, COUNT)) {
    const html = await (await text(p.url)).text();
    const og = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)?.[1]
      ?? html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/)?.[1];
    if (!og) throw new Error(`no og:image on ${p.url}`);
    const src = join(dir, 'src');
    writeFileSync(src, Buffer.from(await (await text(new URL(og, p.url).href)).arrayBuffer()));
    const dst = join(dir, 'out.jpg');
    let buf, q;
    for (q = 86; q >= 30; q -= 4) { render(src, dst, q); buf = readFileSync(dst); if (buf.length < LIMIT) break; }
    if (buf.length >= LIMIT) throw new Error(`cover for ${p.slug} stays above ${LIMIT} bytes`);
    // Re-encode from a high-quality crop, not from the squeezed JPEG, so WebP starts from clean pixels.
    const hi = join(dir, 'hi.jpg'); render(src, hi, 94);
    const wb = webp(hi, join(dir, 'out.webp'), buf.length);
    console.log(`${p.date} ${p.slug.slice(0, 40)} cover ${buf.length} bytes jpeg q${q}${wb ? `, ${wb.length} bytes webp` : ''} (${IM ?? 'sips'})`);
    out.push({ ...p, cover: (wb ?? buf).toString('base64'), coverType: wb ? 'image/webp' : 'image/jpeg' });
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
if (out.length < COUNT) throw new Error(`only ${out.length} posts found`);
writeFileSync(join(ROOT, 'data', 'v3-posts.json'), JSON.stringify(out, null, 1) + '\n');
