"""Export an A/B excerpt from the live study at its native resolution."""
import base64
import io
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from plates import INK, PAPER, font, gallery, page


if __name__ == "__main__":
    with Image.open(HERE / "original.png") as original:
        width, height = original.size
        sheet = Image.new("RGB", (2*width, height+42), PAPER)
        sheet.paste(original)
    labels = ImageDraw.Draw(sheet)
    for i, label in enumerate(["A   ·   First Luminous Field", "B   ·   Moving particles"]):
        labels.text(((i+.5)*width, height+19), label, font=font(22), fill=INK, anchor="mm")

    command = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s",
               f"{sheet.width}x{sheet.height}", "-r", "30", "-i", "-", "-c:v", "libx264",
               "-crf", "13", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(HERE / "comparison.mp4")]
    with gallery() as (client, _):
        client.call("WebDriver:Navigate", url=(HERE / "index.html").as_uri()+"#paused")
        ready = client.script("""
            const done=arguments[arguments.length-1];
            Promise.all(Array.from(document.images, image=>image.decode())).then(()=>done(true),()=>done(false));
        """, asynchronous=True)
        if not ready or page(client, "playing || trails.checked"):
            raise RuntimeError("The study must be paused on B before export")
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            for frame in range(240):
                step = "advance(),advance()," if frame else ""
                png = page(client, f"({step}paint(),canvas.toDataURL())")
                with Image.open(io.BytesIO(base64.b64decode(png.split(",")[1]))) as still:
                    sheet.paste(still, (width, 0))
                encoder.stdin.write(sheet.tobytes())
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("Could not encode the moving-particle comparison")
