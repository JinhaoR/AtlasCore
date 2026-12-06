"""Bake the two still plates using the camera and glow of first-field.mp4."""
import base64
import io
import json
from pathlib import Path
import sys

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from plates import gallery, page


if __name__ == "__main__":
    source = (HERE / "first-field.glsl").read_text(encoding="utf-8")
    with gallery() as (client, _):
        for prefix, filename in [("", "original.png"), ("#define INTERNAL_POINTS\n", "base.png")]:
            data = page(client, f"""(() => {{
                const plate = document.createElement('canvas');
                const render = sculpture(plate, 'firstLuminousField();', {json.dumps(prefix + source)});
                const form = OrbitalFields.forms.findIndex(([l,m]) => l === 3 && m === 1);
                render(form, form, 0, ...angles[1], 480, 'first-field', .25);
                return plate.toDataURL();
            }})()""")
            with Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))) as image:
                image.convert("RGB").save(HERE / filename)
