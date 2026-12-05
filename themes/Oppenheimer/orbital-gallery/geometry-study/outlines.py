"""Measure projected boundaries of the gallery's scalar fields, independently of its renderer."""
import json
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import affine_transform, binary_erosion

from study import HERE, LOOP_VIEW, STEPS
from plates import PAPER, INK, MUTED, font


def main():
    # Evaluate fields.js itself; a second implementation could disagree at the nodes.
    js = """
        require('./fields.js');
        const { forms, size, extent, volume } = OrbitalFields;
        process.stdout.write(JSON.stringify([size, extent]) + '\\n');
        forms.forEach((_, i) => process.stdout.write(Buffer.from(volume(i))));
    """
    metadata, raw = subprocess.check_output(["node", "-e", js], cwd=HERE.parent).split(b"\n", 1)
    size, extent = json.loads(metadata)
    volumes = np.frombuffer(raw, dtype=np.uint8).reshape(-1, size, size, size)
    yaw, pitch = np.deg2rad(LOOP_VIEW)
    right = np.array([np.cos(yaw), np.sin(yaw), 0])
    up = np.array([-np.sin(yaw)*np.sin(pitch), np.cos(yaw)*np.sin(pitch), np.cos(pitch)])
    tile = 176
    # Sample the original grid along orthographic rays. JS stores x fastest.
    scale = size * 1.09 / (extent * tile)  # sculpture.js uses ±1.09 screen units
    matrix = np.stack([-up * scale, np.cross(right, up), right * scale], axis=1)[::-1]
    center = np.array([(tile - 1) / 2, (size - 1) / 2, (tile - 1) / 2])
    offset = (size - 1) / 2 - matrix @ center
    projected = [
        affine_transform(volume.astype(np.float32) / 255, matrix, offset=offset,
                         output_shape=(tile, size, tile), order=1)
        for volume in volumes
    ]
    rows = [(2, 4, "Doublet to four"), (4, 8, "Four to collars"), (8, 7, "Collars to six"),
            (7, 2, "Six to doublet"), (1, 2, "Doublet axis swap")]
    image = Image.new("RGB", (196 + len(STEPS)*tile, 106 + len(rows)*(tile + 4) + 12), PAPER)
    draw = ImageDraw.Draw(image)
    draw.text((16, 8), "Projected density boundaries", font=font(36, True), fill=INK)
    draw.text((18, 52), "Outer envelope at 0.15 and denser regions at 0.40", font=font(17), fill=MUTED)
    for j, t in enumerate(STEPS):
        draw.text((196 + (j + .5)*tile, 89), f"{100*t:g}%", font=font(16), fill=INK, anchor="mm")
    for i, (a, b, title) in enumerate(rows):
        y = 106 + i*(tile + 4)
        draw.line((16, y, image.width - 16, y), fill="#322c31")
        draw.text((16, y + tile*.5), title, font=font(19), fill=INK, anchor="lm")
        for j, t in enumerate(STEPS):
            u = t*t*(3 - 2*t)
            maximum = ((1 - u)*projected[a] + u*projected[b]).max(axis=1)
            panel = Image.new("RGB", (tile, tile), PAPER)
            for level, color in [(.15, "#a4a2aa"), (.40, "#f3ede3")]:
                filled = maximum >= level
                border=filled & ~binary_erosion(filled)
                panel.paste(color, mask=Image.fromarray(np.uint8(border) * 255))
            image.paste(panel, (196 + j*tile, y + 2))
    image.save(HERE / "boundaries.png", optimize=True)


if __name__ == "__main__":
    main()
