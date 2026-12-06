/**
 * One-off prep for film.mjs: turns the four engraving PNGs into 1792x672 JPEGs
 * (quality 72) in assets/film-src/. The banner is banner-ext.png (8:3 crop of
 * the X banner, extended on the right so the zoomed match cut shows no paper edge).
 *   node scripts/scene/film-prep.mjs [dir-with-pngs]
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const sharp = createRequire('/Users/anzalhussainabidi/personal/portfolio-v2/package.json')('sharp');
const SRC = process.argv[2] || '/private/tmp/claude-502/s/360977951555/scratchpad/film';
const OUT = new URL('../../assets/film-src/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const jobs = [['a2', 'p1'], ['p2b', 'p2'], ['p3', 'p3']];
for (const [i, o] of jobs)
  await sharp(`${SRC}/${i}.png`).resize(1792, 672).jpeg({ quality: 72, mozjpeg: true }).toFile(`${OUT}${o}.jpg`);
// Banner: the 8:3 crop of style.png, redrawn 70 px wider on the right (banner-ext.png, 1872x672)
await sharp(`${SRC}/banner-ext.png`).jpeg({ quality: 72, mozjpeg: true }).toFile(`${OUT}banner.jpg`);
