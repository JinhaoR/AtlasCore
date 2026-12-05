"""Set four native Firefox wheel captures on one sheet for visual review."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


HERE = Path(__file__).resolve().parent
FONTS = HERE.parents[1] / "shared/fonts"
STUDIES = (
    ("atom", "Atomic Age", "Crossed orbits and a tightly packed nucleus."),
    ("shells", "Electron shells", "Four shells with a single outer electron picked out in copper."),
    ("cloud", "Probability cloud", "Two lobes of density taper toward a shared node."),
    ("chamber", "Chamber tracks", "Curving particle trails recorded on a dark plate."),
)


def font(family, size, weight):
    face = ImageFont.truetype(str(FONTS / f"{family}-normal-latin.woff2"), size)
    face.set_variation_by_axes([weight])
    return face


def compose(captures, output):
    with Image.open(captures / "atom.png") as first:
        paper = first.convert("RGB").getpixel((0, 0))
    sheet = Image.new("RGB", (1600, 1700), paper)
    draw = ImageDraw.Draw(sheet)
    title = font("cormorant-garamond", 76, 550)
    label = font("cormorant-garamond", 48, 550)
    body = font("source-sans-3", 25, 400)
    ink, muted, rule = "#eee1c5", "#c5b7a0", "#685b48"
    draw.text((64, 87), "Oppenheimer", fill=ink, font=title, anchor="ls")
    draw.text((1536, 82), "Atlas  /  Compass studies", fill=muted, font=body, anchor="rs")
    draw.line((64, 119, 1536, 119), fill=rule, width=2)
    for index, (filename, name, description) in enumerate(STUDIES):
        x = 64 + (index % 2) * 768
        y = 144 + (index // 2) * 770
        with Image.open(captures / f"{filename}.png") as capture:
            if capture.width != capture.height:
                raise ValueError(f"{filename} needs a square wheel capture")
            wheel = capture.convert("RGB").resize((610, 610), Image.Resampling.LANCZOS)
        sheet.paste(wheel, (x + 47, y))
        draw.text((x, y + 658), name, fill=ink, font=label, anchor="ls")
        draw.text((x, y + 698), description, fill=muted, font=body, anchor="ls")
    draw.line((64, 885, 1536, 885), fill=rule)
    sheet.save(output, format="WEBP", lossless=True, method=5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", type=Path, help="directory written by native_preview.py --output-dir")
    parser.add_argument("--output", type=Path, default=HERE / "comparison.webp")
    args = parser.parse_args()
    compose(args.captures, args.output)
