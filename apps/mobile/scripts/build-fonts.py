"""Makes assets/fonts: Manrope with Ə and ₼, which it lacks, taken from the website's small font file.

iOS and Android can't limit a font file to a few characters as CSS does, and a text field takes only one
font, so the two letters are copied into Manrope itself. Both fonts have the SIL Open Font License.

Run from the repository root, after `npm ci` and `pip install fonttools brotli`:
    python3 apps/mobile/scripts/build-fonts.py
"""

from pathlib import Path

from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[3]
EXTRA = ROOT / "apps/web/src/fonts/plus-jakarta-sans-azerbaijani.woff2"
MANROPE = ROOT / "node_modules/@expo-google-fonts/manrope"
OUTPUT = ROOT / "apps/mobile/assets/fonts"

WEIGHTS = {500: "500Medium", 600: "600SemiBold", 700: "700Bold", 800: "800ExtraBold"}
CHARACTERS = {0x018F: "uni018F", 0x20BC: "uni20BC"}


for weight, style in WEIGHTS.items():
    font = TTFont(MANROPE / style / f"Manrope_{style}.ttf")
    extra = instantiateVariableFont(TTFont(EXTRA), {"wght": weight})
    scale = font["OS/2"].sCapHeight / extra["OS/2"].sCapHeight
    extra_glyphs, extra_names = extra.getGlyphSet(), extra.getBestCmap()

    for code, name in CHARACTERS.items():
        pen = TTGlyphPen(None)
        extra_glyphs[extra_names[code]].draw(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
        glyph = pen.glyph()
        font.setGlyphOrder([*font.getGlyphOrder(), name])
        font["glyf"][name] = glyph
        glyph.recalcBounds(font["glyf"])
        font["hmtx"][name] = (round(extra_glyphs[extra_names[code]].width * scale), glyph.xMin)
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[code] = name

    OUTPUT.mkdir(parents=True, exist_ok=True)
    font.save(OUTPUT / f"Manrope_{style}.ttf")
