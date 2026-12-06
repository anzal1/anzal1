"""Centerline trace of a line drawing into ordered pen strokes (JSON).
python trace.py in.png out.json  -- needs numpy, scikit-image, pillow.
Skeletonize the ink, walk the pixel graph into polylines, simplify, and order
strokes the way a pen would travel (nearest next start within each group)."""
import sys, json, math
import numpy as np
from PIL import Image
from skimage.morphology import skeletonize

src, out = sys.argv[1], sys.argv[2]
g = np.asarray(Image.open(src).convert('L'), dtype=np.float32)
ink = g < 150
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

def rdp(P, eps):
    if len(P) < 3: return P
    a, b = np.array(P[0], float), np.array(P[-1], float); ab = b - a; L = np.hypot(*ab) or 1e-9
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in P[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] > eps: return rdp(P[:i + 1], eps)[:-1] + rdp(P[i:], eps)
    return [P[0], P[-1]]
def length(P): return sum(math.dist(P[i], P[i + 1]) for i in range(len(P) - 1))

strokes = []
for P in polys:
    P = [(x, y) for y, x in P]
    if length(P) < 5: continue
    strokes.append(rdp(P, 0.7))

# merge strokes whose ends touch and continue smoothly (undo junction splits)
def group_of(P):
    cx = sum(p[0] for p in P) / len(P)
    return 'window' if cx < 300 else ('shadow' if cx < 880 else 'scene')
res = {'w': W, 'h': H, 'width': round(float(width), 2), 'strokes': []}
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
