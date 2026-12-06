#!/usr/bin/env python3
"""
Builds data/fonts-site.json: the portfolio's three faces (anzalabidi.dev) as
base64 woff2 subsets plus advance widths, so plates measure text without a font
library. Source: portfolio-v2/public/fonts. Runs once locally; the result is
committed so the scheduled workflow stays pure Node.

  display500, display600, display500i   Cormorant       names, big numbers, titles
  text400, text500, text400i            Newsreader      descriptions, prose
  mono400, mono500                      JetBrains Mono  labels, dates, small data
"""
import base64, io, json, pathlib, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/Users/anzalhussainabidi/personal/portfolio-v2/public/fonts")
UNICODES = "U+0020-007E,U+00B7,U+2019,U+2026,U+00D7,U+2192,U+2022"
# key: (family, file, weight or None for static, italic)
FACES = {
    "display500":  ("Cormorant", "cormorant-normal.woff2", 500, False),
    "display600":  ("Cormorant", "cormorant-normal.woff2", 600, False),
    "display500i": ("Cormorant", "cormorant-italic.woff2", 500, True),
    "text400":     ("Newsreader", "newsreader-normal.woff2", 400, False),
    "text500":     ("Newsreader", "newsreader-normal.woff2", 500, False),
    "text400i":    ("Newsreader", "newsreader-italic.woff2", 400, True),
    "mono400":     ("JetBrains Mono", "jetbrains-mono-normal.woff2", 400, False),
    "mono500":     ("JetBrains Mono", "jetbrains-mono-normal.woff2", 500, False),
}
root = pathlib.Path(__file__).resolve().parents[2]
out = {"faces": {}, "metrics": {}, "css": {}}
for key, (fam, file, w, ital) in FACES.items():
    font = TTFont(SRC / file)
    if "fvar" in font:
        axes = {a.axisTag: a for a in font["fvar"].axes}
        font = instancer.instantiateVariableFont(font, {"wght": max(axes["wght"].minValue, min(axes["wght"].maxValue, w))})
    if fam == "Cormorant":
        # Cormorant's default figures are old-style; bake the lining ones into the cmap so
        # the plates (and the widths below) use them without any CSS feature.
        gsub = font["GSUB"].table
        feats = [f for f in gsub.FeatureList.FeatureRecord if f.FeatureTag == "lnum"]
        lookups = sorted({i for f in feats for i in f.Feature.LookupListIndex})
        cm = font.getBestCmap()
        for i in lookups:
            for st in gsub.LookupList.Lookup[i].SubTable:
                st = getattr(st, "ExtSubTable", st)
                for src, dst in getattr(st, "mapping", {}).items():
                    for cp, g in list(cm.items()):
                        if g == src and 0x30 <= cp <= 0x39:
                            for t in font["cmap"].tables:
                                if cp in t.cmap: t.cmap[cp] = dst
    opts = subset.Options(flavor="woff2", hinting=False, layout_features=["kern", "liga", "calt", "tnum"], notdef_outline=True)
    ss = subset.Subsetter(opts)
    ss.populate(unicodes=subset.parse_unicodes(UNICODES))
    ss.subset(font)
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    out["metrics"][key] = {chr(cp): round(hmtx[g][0] / upm, 4) for cp, g in cmap.items()}
    buf = io.BytesIO(); font.flavor = "woff2"; font.save(buf)
    out["faces"][key] = base64.b64encode(buf.getvalue()).decode()
    out["css"][key] = {"family": fam, "weight": w, "style": "italic" if ital else "normal"}
    print(f"  {key}: {len(buf.getvalue())} bytes, {len(cmap)} glyphs")
(root / "data" / "fonts-site.json").write_text(json.dumps(out) + "\n")
print("data/fonts-site.json written")
