"""Regenerate the local Material Icons subset (requires fonttools[woff])."""
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
names = set()
for extension in ("html", "ts"):
    for file in (root / "src" / "app").rglob(f"*.{extension}"):
        text = file.read_text(encoding="utf-8")
        names.update(re.findall(r"<mat-icon\b[^>]*>\s*([a-z_]+)\s*</mat-icon>", text))
        # Dashboard actions pass icon names to a shared mat-icon.
        if file.name == "dashboard.component.ts":
            names.update(re.findall(r"icon: '([a-z_]+)'", text))

font = TTFont(sys.argv[1])
characters = font.getBestCmap()
glyph_to_char = {glyph: chr(code) for code, glyph in characters.items() if code < 128}
found = set()
for lookup in font["GSUB"].table.LookupList.Lookup:
    for table in lookup.SubTable:
        for first, ligatures in list(table.ligatures.items()):
            kept = []
            for ligature in ligatures:
                name = "".join(glyph_to_char.get(glyph, "?") for glyph in (first, *ligature.Component))
                if name in names:
                    kept.append(ligature)
                    found.add(name)
            if kept:
                table.ligatures[first] = kept
            else:
                del table.ligatures[first]
if names != found:
    sys.exit("Missing Material Icons: " + ", ".join(sorted(names - found)))

options = subset.Options()
options.recalc_timestamp = False
worker = subset.Subsetter(options=options)
worker.populate(text="".join(sorted(names)))
worker.subset(font)
font.flavor = "woff2"
font.save(root / "src" / "ui-icons" / "material-icons-subset.woff2")
print(f"Saved {len(found)} icons")
