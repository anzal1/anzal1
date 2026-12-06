"""Centerline trace of a line drawing into ordered pen strokes (JSON).
python trace.py in.png out.json [scale]  -- needs numpy, scikit-image, pillow.
With scale > 1 the drawing is upsampled first and thresholded a little looser, so thin
anti-aliased pen lines trace as whole strokes instead of fragments; output stays in source px.
Skeletonize the ink, walk the pixel graph into polylines, simplify, and order
strokes the way a pen would travel (nearest next start within each group)."""
import sys, json, math
import numpy as np
from PIL import Image
from skimage.morphology import skeletonize

src, out = sys.argv[1], sys.argv[2]
S = int(sys.argv[3]) if len(sys.argv) > 3 else 1
im = Image.open(src).convert('L')
if S > 1: im = im.resize((im.width * S, im.height * S), Image.LANCZOS)
g = np.asarray(im, dtype=np.float32)
ink = g < (150 if S == 1 else 200)
H, W = ink.shape
sk = skeletonize(ink)
width = ink.sum() / max(sk.sum(), 1)

N8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
ys, xs = np.nonzero(sk)
pts = set(zip(ys.tolist(), xs.tolist()))
def nb(p):
    y, x = p
    return [(y + dy, x + dx) for dy, dx in N8 if (y + dy, x + dx) in pts]
deg = {p: len(nb(p)) for p in pts}
nodes = {p for p, d in deg.items() if d != 2}
seen_edges = set()
polys = []
def ek(a, b): return (a, b) if a < b else (b, a)
def walk(start, nxt):
    line = [start, nxt]; seen_edges.add(ek(start, nxt)); prev, cur = start, nxt
    while cur not in nodes:
        cand = [q for q in nb(cur) if q != prev and ek(cur, q) not in seen_edges]
        if not cand: break
        q = cand[0]; seen_edges.add(ek(cur, q)); line.append(q); prev, cur = cur, q
    return line
for n in nodes:
    for q in nb(n):
        if ek(n, q) not in seen_edges: polys.append(walk(n, q))
for p in pts:  # closed loops with no node
    for q in nb(p):
        if ek(p, q) not in seen_edges: polys.append(walk(p, q))

# chain edges through junctions: at each node pair the incident edges that continue straightest, so a
# pen line crossing or touching another stays one stroke instead of breaking at every junction
from collections import defaultdict
inc = defaultdict(list)                     # node -> [(edge index, which end)]
for i, P in enumerate(polys):
    if P[0] in nodes: inc[P[0]].append((i, 0))
    if P[-1] in nodes: inc[P[-1]].append((i, 1))
def away(i, e):
    P = polys[i] if e == 0 else polys[i][::-1]
    q = P[min(len(P) - 1, 6 * S)]; d = (q[0] - P[0][0], q[1] - P[0][1]); L = math.hypot(*d) or 1
    return (d[0] / L, d[1] / L)
link = {}
for n, ends in inc.items():
    pairs = []
    for a_ in range(len(ends)):
        for b_ in range(a_ + 1, len(ends)):
            if ends[a_][0] == ends[b_][0]: continue
            u, v = away(*ends[a_]), away(*ends[b_])
            pairs.append((u[0] * v[0] + u[1] * v[1], ends[a_], ends[b_]))
    pairs.sort()
    for dot, ea, eb in pairs:
        if dot > -0.8: break      # only near-straight continuations; corners stay stroke ends
        if ea in link or eb in link: continue
        link[ea] = eb; link[eb] = ea
used = [False] * len(polys); chained = []
for i in range(len(polys)):
    if used[i]: continue
    # walk back to a free end first, then forward
    j, e = i, 0
    seen = set()
    while (j, e) in link and (j, e) not in seen:
        seen.add((j, e)); k, ke = link[(j, e)]; j, e = k, 1 - ke
        if j == i: break
    line = []; cur, ce = j, e
    while not used[cur]:
        used[cur] = True
        P = polys[cur] if ce == 0 else polys[cur][::-1]
        line += P if not line else P[1:]
        nxt = link.get((cur, 1 - ce))
        if not nxt: break
        cur, ce = nxt[0], nxt[1]
    chained.append(line)
polys = chained

def rdp(P, eps):
    if len(P) < 3: return P
    a, b = np.array(P[0], float), np.array(P[-1], float); ab = b - a; L = np.hypot(*ab)
    if L < 1e-6:  # closed loop: split at the point farthest from the start
        i = int(np.argmax([math.dist(P[0], p) for p in P]))
        return rdp(P[:i + 1], eps)[:-1] + rdp(P[i:], eps)
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in P[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] > eps: return rdp(P[:i + 1], eps)[:-1] + rdp(P[i:], eps)
    return [P[0], P[-1]]
def length(P): return sum(math.dist(P[i], P[i + 1]) for i in range(len(P) - 1))

strokes = []
for P in polys:
    spur = deg.get(P[0], 0) == 1 or deg.get(P[-1], 0) == 1
    P = [(x / S, y / S) for y, x in P]
    # short bits between two junctions are what joins lines: keep them; drop only short loose spurs
    if length(P) < 5 and (spur or length(P) < 3): continue   # leftover junction stubs vanish under the round cap
    strokes.append(rdp(P, 0.7))

# merge strokes whose ends touch and continue smoothly (undo junction splits)
def group_of(P):
    cx = sum(p[0] for p in P) / len(P)
    return 'window' if cx < 300 else ('shadow' if cx < 880 else 'scene')
res = {'w': W // S, 'h': H // S, 'width': round(float(width) / S, 2), 'strokes': []}
for gname in ['scene', 'shadow', 'window']:
    S = [s for s in strokes if group_of(s) == gname]
    # pen order: start at the topmost-leftmost, then always the nearest next endpoint
    order = []; cur = (0, 0)
    while S:
        best, bi, rev = None, -1, False
        for i, s in enumerate(S):
            for r, e in ((False, s[0]), (True, s[-1])):
                d = math.dist(cur, e)
                if best is None or d < best: best, bi, rev = d, i, r
        s = S.pop(bi); s = s[::-1] if rev else s; order.append(s); cur = s[-1]
    for s in order:
        res['strokes'].append({'g': gname, 'p': [[round(x, 1), round(y, 1)] for x, y in s], 'len': round(length(s), 1)})
json.dump(res, open(out, 'w'))
print('strokes', len(res['strokes']), 'ink width', res['width'], 'total length', round(sum(s['len'] for s in res['strokes'])))
