"""Cut the embedded Mona Sans faces down to the characters one plate draws.

Every plate used to carry the full Latin subset of each weight it uses (about
15 KB of woff2 per face, already compressed, so gzip cannot help). A link pill
that says "X" carried 15 KB of font. This keeps only the glyphs the plate's
text needs, with the same layout features the base subset keeps.

stdin:  {"faces": {"400": "<base64 woff2>", ...}, "text": "every character drawn"}
stdout: {"400": "<base64 woff2>", ...}
Needs fontTools and brotli (pip install fonttools brotli).
"""
import base64, io, json, sys

from fontTools import subset
from fontTools.ttLib import TTFont

job = json.load(sys.stdin)
text = job["text"] + " "
out = {}
for weight, b64 in job["faces"].items():
    font = TTFont(io.BytesIO(base64.b64decode(b64)))
    opts = subset.Options(flavor="woff2", hinting=False,
                          layout_features=["kern", "liga", "calt", "tnum"], notdef_outline=True)
    ss = subset.Subsetter(opts)
    ss.populate(text=text)
    ss.subset(font)
    buf = io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    out[weight] = base64.b64encode(buf.getvalue()).decode()
json.dump(out, sys.stdout)
