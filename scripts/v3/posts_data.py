"""Builds data/v3-posts.json: the four writing cards for the v3 README.
Reads the portfolio repo (local), crops each cover to 560 x 300 and keeps it
under 40 KB as a base64 JPEG. Run once: python3 scripts/v3/posts_data.py"""
import base64, io, json, os, re
from PIL import Image

PORTFOLIO = '/Users/anzalhussainabidi/personal/portfolio-v2'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
POSTS = [
    ('who-gets-to-read-the-scrolls', 'who-gets-to-read-the-scrolls.jpg'),
    ('self-evolving-security-harness', 'self-evolving-security-harness.jpg'),
    ('postgres-from-scratch-what-to-learn-when-the-agent-writes-all-your-sql', 'postgres-from-scratch-what-to-learn-when-the-agent-writes-all-your-sql.jpg'),
    ('witness-deep-dive-building-verifiable-provenance-for-ai-agent-fleets', 'witness-deep-dive-painted.jpg'),
]
# Shortened only where the full title cannot fit two lines of the card.
SHORT = {
    'witness-deep-dive-building-verifiable-provenance-for-ai-agent-fleets': 'Witness deep dive: verifiable provenance for AI agent fleets',
}
W, H = 560, 300

def front(slug):
    for f in os.listdir(os.path.join(PORTFOLIO, 'content/posts')):
        if f.endswith(f'-{slug}.md'):
            t = open(os.path.join(PORTFOLIO, 'content/posts', f), encoding='utf8').read()
            fm = t.split('---')[1]
            g = lambda k: re.search(rf'^{k}:\s*"(.*)"\s*$', fm, re.M).group(1)
            return g('title'), g('date')[:10]
    raise SystemExit('missing ' + slug)

def cover(name):
    im = Image.open(os.path.join(PORTFOLIO, 'public/covers', name)).convert('RGB')
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    l, t = (im.width - W) // 2, (im.height - H) // 2
    im = im.crop((l, t, l + W, t + H))
    for q in range(88, 30, -4):
        b = io.BytesIO(); im.save(b, 'JPEG', quality=q, optimize=True, progressive=True)
        if b.tell() < 40000: break
    return base64.b64encode(b.getvalue()).decode(), b.tell(), q

out = []
for slug, c in POSTS:
    title, date = front(slug)
    b64, n, q = cover(c)
    print(slug[:30], n, 'bytes q', q)
    e = {'slug': slug, 'title': title, 'date': date, 'url': f'https://anzalabidi.dev/writing/{slug}/', 'cover': b64}
    if slug in SHORT: e['shortTitle'] = SHORT[slug]
    out.append(e)
out.sort(key=lambda e: e['date'], reverse=True)
json.dump(out, open(os.path.join(ROOT, 'data/v3-posts.json'), 'w'), indent=1)
