#!/usr/bin/env python3
"""
Builds data/fonts-mona.json: Mona Sans, GitHub's own UI face, as base64 woff2
subsets pinned to the three weights the v3 plates use, plus advance widths so
the generators can measure text without a font library. Runs once locally; the
result is committed so the scheduled workflow stays pure Node.

  Mona Sans  400  body, descriptions
  Mona Sans  500  labels, numbers
  Mona Sans  600  titles, repo names
"""
import base64, io, json, pathlib, re, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

UA = {"User-Agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/126 Safari/537.36"}
UNICODES = "U+0020-007E,U+00B7,U+2019,U+2026,U+00D7,U+2192,U+2605,U+2022"
WEIGHTS = [400, 500, 600]

root = pathlib.Path(__file__).resolve().parents[2]
def fetch(w):
    css = urllib.request.urlopen(urllib.request.Request(
        f"https://fonts.googleapis.com/css2?family=Mona+Sans:wght@{w}&display=swap", headers=UA)).read().decode()
    url = next(re.search(r"url\((https://[^)]+\.woff2)\)", b).group(1)
               for b in css.split("@font-face")[1:] if "U+0000-00FF" in b)
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA)).read()

out = {"family": "Mona Sans", "faces": {}, "metrics": {}}
for w in WEIGHTS:
    raw = fetch(w)
    font = TTFont(io.BytesIO(raw))
    if "fvar" in font:
        font = instancer.instantiateVariableFont(font, {"wght": w})
    opts = subset.Options(flavor="woff2", hinting=False,
                          layout_features=["kern", "liga", "calt", "tnum"], notdef_outline=True)
    ss = subset.Subsetter(opts)
    ss.populate(unicodes=subset.parse_unicodes(UNICODES))
    ss.subset(font)
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    out["metrics"][str(w)] = {chr(cp): round(hmtx[g][0] / upm, 4) for cp, g in cmap.items()}
    buf = io.BytesIO(); font.flavor = "woff2"; font.save(buf)
    out["faces"][str(w)] = base64.b64encode(buf.getvalue()).decode()
    print(f"  Mona Sans {w}: {len(raw)} -> {len(buf.getvalue())} bytes, {len(cmap)} glyphs")

(root / "data" / "fonts-mona.json").write_text(json.dumps(out) + "\n")
print("data/fonts-mona.json written")
