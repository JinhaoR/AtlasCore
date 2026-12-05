"""Export the fixed (4,3,1) material comparison. Run from any directory."""
import argparse
import base64
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from plates import INK, PAPER, font, gallery, page

SIZE, FPS, DURATION = 520, 48, 18
YAW, ELEVATION = np.deg2rad([15., 24.])
EDGE_LOW, EDGE_HIGH = .154375, .310625
FRONT_TAU, BACK_TAU, BODY_TAU = .45, .27, .009
RIGHT = np.array([np.cos(YAW), np.sin(YAW), 0])
UP = np.array([-np.sin(YAW)*np.sin(ELEVATION), np.cos(YAW)*np.sin(ELEVATION), np.cos(ELEVATION)])
EYE = np.cross(RIGHT, UP)
LABELS = ["A   ·   Orbital alone", "B   ·   Moving points", "C   ·   Short trails"]

# Semiaxes in object units, position angle, incline, signed turns per loop, start angle.
# The steep narrow ellipses cross the hub. Wider ones weave through petals or skim the rim.
ORBITS = np.array([
    (.40,.22,  76, 80,  3,  40), (.48,.28, -32, 75, -4, 195),
    (.57,.32,  11,-70,  3, 283), (.64,.38, -57, 78,  2,  94),
    (.70,.45,  59,-41, -2, 186), (.66,.52,-118, 49,  3, 329),
    (.73,.46, -18,-66,  2, 130), (.78,.50,  38, 31, -2, 262),
    (.75,.41, -79,-46,  3,  13), (.72,.51,  -7, 52, -2,  82),
    (.88,.65,  28,-31,  2, 231), (.92,.67, 109, 42, -1, 359),
    (.96,.69, -29, 25,  1,  48), (.91,.59,  68,-56, -2, 155),
])


def bake_surface(dest, shader_path=HERE / "surface.glsl"):
    source = shader_path.read_text(encoding="utf-8")
    constants = dict(EDGE_LOW=EDGE_LOW, EDGE_HIGH=EDGE_HIGH, FRONT_TAU=FRONT_TAU,
                     BACK_TAU=BACK_TAU, BODY_TAU=BODY_TAU)
    shader = "\n".join(f"#define {key} {value}" for key, value in constants.items()) + "\n" + source
    with gallery() as (client, _):
        data = page(client, f"""(() => {{
            const image = document.createElement('canvas');
            const render = sculpture(image, {json.dumps(shader)});
            const id = OrbitalFields.forms.findIndex(([l,m]) => l === 3 && m === 1);
            render(id, id, 0, {YAW}, {ELEVATION}, 720, 'original', 0);
            return image.toDataURL();
        }})()""")
    with Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))) as image:
        image.convert("RGB").save(dest)


def load_field():
    js = """
        require('./fields.js');
        const {volume, forms, size, extent} = OrbitalFields;
        const id = forms.findIndex(([l,m]) => l === 3 && m === 1);
        process.stdout.write(JSON.stringify([size,extent]) + '\\n');
        process.stdout.write(Buffer.from(volume(id)));
    """
    header, data = subprocess.check_output(["node", "-e", js], cwd=HERE.parent).split(b"\n", 1)
    size, extent = json.loads(header)
    return np.frombuffer(data, np.uint8).reshape((size,)*3).astype(np.float32)/255, extent


def particle_positions(times):
    """Return horizontal, vertical and toward-camera distances for each 3D ellipse."""
    major, minor, heading, tilt, turns, start = ORBITS.T
    phase = np.deg2rad(start) + 2*np.pi*times*turns/DURATION
    heading, tilt = np.deg2rad(heading), np.deg2rad(tilt)
    a = major * (np.cos(phase) - .055)
    b = minor * np.sin(phase)
    return np.stack((a*np.cos(heading) - b*np.cos(tilt)*np.sin(heading),
                     a*np.sin(heading) + b*np.cos(tilt)*np.cos(heading),
                     b*np.sin(tilt)), axis=-1)


def transmission(volume, extent, positions):
    """Accumulate the same two wall opacities as the shader up to each moving point."""
    xy = positions[..., :1]*RIGHT + positions[..., 1:2]*UP
    depths = np.maximum(1.18 - np.arange(116)*.0205, positions[..., 2:3])
    samples = xy[..., None, :] + depths[..., None]*EYE
    indices = (samples/(2*extent) + .5)*len(volume) - .5
    density = map_coordinates(volume, indices[..., ::-1].reshape(-1, 3).T,
                              order=1, mode="nearest").reshape(depths.shape)
    wall = np.clip((density - EDGE_LOW)/(EDGE_HIGH - EDGE_LOW), 0., 1.)
    wall *= wall*(3 - 2*wall)
    steps = np.diff(wall, axis=-1, prepend=0.)
    body = (density[..., 1:] * (-np.diff(depths, axis=-1)/.0205)).sum(axis=-1)
    return np.exp(-FRONT_TAU*steps.clip(min=0).sum(axis=-1)
                  + BACK_TAU*steps.clip(max=0).sum(axis=-1) - BODY_TAU*body)


def screen(positions):
    return (positions[..., :2]*[1., -1.]/1.09 + 1.)*(SIZE/2) - .5


def deposit(image, center, color, strength, tail=False):
    x, y = center
    radius = 4 if tail else 10
    left = max(0, int(np.floor(x)) - radius)
    top = max(0, int(np.floor(y)) - radius)
    right, bottom = min(SIZE, int(x)+radius+2), min(SIZE, int(y)+radius+2)
    yy, xx = np.ogrid[top:bottom, left:right]
    r2 = (xx - x)**2 + (yy - y)**2
    if tail:
        profile = np.exp(-r2/(2*.90**2))
    else:
        profile = .81*np.exp(-r2/(2*1.05**2)) + .23*np.exp(-r2/(2*2.7**2))
    patch = image[top:bottom, left:right]
    light = (profile*strength)[..., None]*color
    patch += (255. - patch)*light.clip(0., 1.)


def film(base, dest):
    volume, extent = load_field()
    base = np.asarray(base.resize((SIZE, SIZE), Image.Resampling.LANCZOS))
    panel_height = SIZE + 44
    sheet = Image.new("RGB", (3*SIZE, panel_height), PAPER)
    sheet.paste(Image.fromarray(base), (0, 0))
    caption = ImageDraw.Draw(sheet)
    for i, label in enumerate(LABELS):
        caption.text(((i+.5)*SIZE, SIZE+20), label, font=font(23), fill=INK, anchor="mm")

    times = np.arange(FPS*DURATION)[:, None] / FPS
    positions = particle_positions(times)
    head_xy = screen(positions)
    # Keep even the fastest trail within seven pixels at this display size.
    velocity = np.linalg.norm(screen(particle_positions(times+.001)) - head_xy, axis=-1)/.001
    trail_time = np.minimum(.095, 7/np.maximum(velocity, 1))
    # Sample actual earlier positions so each short tail follows its own curve.
    ages = np.arange(1, 7)/6
    tails = np.stack([particle_positions(times - age*trail_time) for age in ages], axis=1)
    trail_xy = screen(tails)
    head_through = transmission(volume, extent, positions)
    tail_through = np.stack([transmission(volume, extent, tails[:, j]) for j in range(len(ages))], axis=1)
    colors = np.array([(.78, .87, .96) if i % 3 == 1 else (1., .88, .66) for i in range(len(ORBITS))])

    command = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
               "-s", f"{sheet.width}x{sheet.height}", "-r", str(FPS), "-i", "-",
               "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dest)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for frame in range(len(times)):
            points = base.astype(np.float32)
            for i, color in enumerate(colors):
                deposit(points, head_xy[frame, i], color, head_through[frame, i])
            trailed = points.copy()
            for j, age in enumerate(ages):
                for i, color in enumerate(colors):
                    deposit(trailed, trail_xy[frame, j, i], color,
                            .15*(1.12-age)*tail_through[frame, j, i], tail=True)
            sheet.paste(Image.fromarray(points.round().astype(np.uint8)), (SIZE, 0))
            sheet.paste(Image.fromarray(trailed.round().astype(np.uint8)), (2*SIZE, 0))
            encoder.stdin.write(sheet.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Comparison film encoding failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--surface-only", action="store_true", help="Render just the particle-free proof")
    mode.add_argument("--film-only", action="store_true", help="Use the already baked surface")
    args = parser.parse_args()
    if not args.film_only:
        bake_surface(HERE / "orbital.png")
    if not args.surface_only:
        with tempfile.NamedTemporaryFile(dir=HERE, suffix=".mp4", delete=False) as tmp:
            target = Path(tmp.name)
        try:
            with Image.open(HERE / "orbital.png") as base:
                film(base, target)
            target.replace(HERE / "comparison.mp4")
        finally:
            target.unlink(missing_ok=True)
