"""Generate Parchment spike studies and proof their static SVGs on the artist's paper."""
import argparse
from math import dist
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from xml.etree import ElementTree as ET

from compass import ORIGINAL
from generate import HERE, SEED, save_svg
from whole_rose import VERSIONS, render, triangle


STUDIES = HERE / "studies"


def check_split_spikes(images, scale):
    from PIL import Image, ImageChops, ImageDraw, ImageFilter

    faces = [triangle(node.get("d", "")) for node in ET.parse(ORIGINAL).getroot()]
    long_faces = [points for points in faces if points and dist(points[-1], (300, 300)) > 200]
    assert len(long_faces) == 16  # Two original faces per long point.
    difference = ImageChops.difference(*images)
    assert difference.getbbox(), "The two renders must show different paint."
    mask = Image.new("L", difference.size)
    for points in long_faces:
        ImageDraw.Draw(mask).polygon([(x*scale, y*scale) for x, y in points], fill=255)
    # Allow antialiasing and rounding in Firefox's mask-edge blends.
    difference.paste((0, 0, 0), mask=mask.filter(ImageFilter.MaxFilter(2*scale+3)))
    assert max(high for _, high in difference.getextrema()) <= 2


def compare(study, samples):
    from PIL import Image, ImageDraw, ImageFont

    firefox = os.environ.get("FIREFOX_BINARY") or shutil.which("firefox") or r"C:\Program Files\Mozilla Firefox\firefox.exe"
    with tempfile.TemporaryDirectory(prefix="atlas-spike-proof-") as work:
        work = Path(work)
        for _, asset in samples:
            shutil.copyfile(asset, work / asset.name)
        with Image.open(HERE.parent / "paper-texture-background.psd") as paper:
            cx, cy = paper.width // 2, paper.height * 3 // 5
            paper.crop((cx-300, cy-300, cx+300, cy+300)).save(work / "paper.png")
        profile = work / "profile"
        profile.mkdir()
        (profile / "user.js").write_text('user_pref("layout.css.devPixelsPerPx","1.0");\n'
                                        'user_pref("network.proxy.type",1);\n'
                                        'user_pref("network.proxy.http","127.0.0.1");\n'
                                        'user_pref("network.proxy.http_port",9);\n'
                                        'user_pref("network.proxy.share_proxy_settings",true);\n')
        html = work / "proof.html"
        for scale in (1, 3):
            size = 600 * scale
            images = []
            for _, asset in samples:
                capture = work / f"{asset.stem}-{scale}.png"
                html.write_text(f"""<!doctype html><meta charset="utf-8"><style>
                    * {{ margin: 0 }} img {{ display: block; width: {size}px; height: {size}px;
                    background: url(paper.png) center / cover }}
                    </style><img src="{asset.name}">""", encoding="utf-8")
                result = subprocess.run([firefox, "-headless", "-no-remote", "-wait-for-browser", "-profile", str(profile),
                                         "--window-size", f"{size},{size}", "--screenshot", str(capture), html.as_uri()],
                                        check=True, timeout=60, capture_output=True)
                if not capture.is_file():
                    raise RuntimeError(f"Firefox did not write the proof. {result.stderr.decode(errors='replace')}")
                with Image.open(capture) as image:
                    assert image.size == (size, size)
                    images.append(image.convert("RGB"))
            if study == "split-spikes":
                check_split_spikes(images, scale)

            if scale == 1:
                panels = [("", (0, 0, 600, 600))]
            elif study == "brown-faces":
                panels = [("", (264, 78, 458, 212))]
            else:
                panels = [("West", (76, 268, 160, 332)), ("East", (440, 268, 524, 332)),
                          ("Northwest", (146, 144, 217, 215))]
            gap = 16
            width = max((x2-x1)*scale for _, (x1, _, x2, _) in panels)
            height = 48 + sum((y2-y1)*scale + gap + (24 if label else 0)
                              for label, (_, y1, _, y2) in panels)
            sheet = Image.new("RGB", (len(samples)*(width+gap)+gap, height), "#f6efdf")
            draw = ImageDraw.Draw(sheet)
            for i, ((name, _), image) in enumerate(zip(samples, images, strict=True)):
                x, y = gap + i*(width+gap), 48
                draw.text((x, gap), f"{name}   ·   {scale}x", font=ImageFont.load_default(size=21), fill="#483b2d")
                for label, box in panels:
                    detail = image.crop(tuple(v*scale for v in box))
                    if label:
                        draw.text((x, y), label, font=ImageFont.load_default(size=16), fill="#645440")
                        y += 24
                    sheet.paste(detail, (x, y))
                    y += detail.height + gap
            filename = f"outer-spikes-{scale}x.webp" if study == "split-spikes" else ("comparison.webp" if scale == 1 else "detail-3x.webp")
            sheet.save(STUDIES / study / filename, lossless=True, method=5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--study", choices=("brown-faces", "split-spikes"), default="split-spikes")
    parser.add_argument("--seed", type=int, default=SEED, help="Change only the placement of spike pigments")
    parser.add_argument("--svg-only", action="store_true", help="Skip the Firefox proof sheets")
    args = parser.parse_args()
    folder = STUDIES / args.study
    folder.mkdir(parents=True, exist_ok=True)
    if args.study == "brown-faces":
        samples = []
        for variant, label in VERSIONS.items():
            path = folder / (label.lower().replace(" ", "-") + ".svg")
            save_svg(path, render(variant, study=args.study, seed=args.seed))
            samples.append((label, path))
    else:
        path = folder / "outer-spikes.svg"
        save_svg(path, render("wash", study=args.study, seed=args.seed))
        samples = [("Previous wash", STUDIES / "paper-faces/wash.svg"), ("Refined wash", path)]
    if not args.svg_only:
        compare(args.study, samples)
