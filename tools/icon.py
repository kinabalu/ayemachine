"""Build the icon SVGs from the logo font's letter A."""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont(sys.argv[1]); gs = f.getGlyphSet(); g = gs[f.getBestCmap()[ord("A")]]
b = BoundsPen(gs); g.draw(b); x0, y0, x1, y1 = b.bounds
def svg(path, share, radius):
    """Write the A centered on an orange tile, filling the given share of it."""
    s = 512 * share / max(x1 - x0, y1 - y0); p = SVGPathPen(gs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    g.draw(TransformPen(p, (s, 0, 0, -s, 256 - s * (x0 + x1) / 2, 256 + s * (y0 + y1) / 2)))
    open(path, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="{radius}" fill="#ff6b2c"/><path fill="#200a15" d="{p.getCommands()}"/></svg>\n')
svg(sys.argv[2], .8, 104); svg(sys.argv[3], .62, 0)
