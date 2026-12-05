"""Export the static A/B proof. A is the approved particle-free still."""
from pathlib import Path
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from render import bake_surface
from plates import INK, PAPER, font


def luminous_halo(image):
    rgb = np.asarray(image, dtype=np.float32) / 255.
    luma = rgb @ np.array([.2126, .7152, .0722], dtype=np.float32)
    weight = np.clip((luma - .28) / .40, 0., 1.)
    weight = weight**2 * (3 - 2*weight)
    highlights = Image.fromarray(np.uint8(255 * rgb * weight[:, :, None]))
    near = np.asarray(highlights.filter(ImageFilter.GaussianBlur(6))) / 255.
    far = np.asarray(highlights.filter(ImageFilter.GaussianBlur(20))) / 255.
    halo = .22*near + .30*far
    return Image.fromarray(np.uint8(np.rint(255 * (rgb + (1.-rgb)*halo))))


def main():
    with tempfile.TemporaryDirectory() as work:
        raw = Path(work) / "field.png"
        bake_surface(raw, HERE / "field.glsl")
        with Image.open(raw) as image:
            proposal = luminous_halo(image)
    proposal.save(HERE / "field.png")
    with Image.open(HERE.parent / "orbital.png") as original:
        if original.size != proposal.size:
            raise ValueError("Both stills must have the same native dimensions.")
        w, h = original.size
        comparison = Image.new("RGB", (2*w, h+48), PAPER)
        comparison.paste(original, (0, 0))
        comparison.paste(proposal, (w, 0))
    draw = ImageDraw.Draw(comparison)
    for i, label in enumerate(["A   ·   Current material", "B   ·   Luminous field"]):
        draw.text(((i+.5)*w, h+23), label, font=font(23), fill=INK, anchor="mm")
    comparison.save(HERE / "comparison.png")


if __name__ == "__main__":
    main()
