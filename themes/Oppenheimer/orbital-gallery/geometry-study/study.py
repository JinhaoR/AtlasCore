"""Photograph fixed views of the existing gallery. All choices here are study-only."""
import argparse
from itertools import combinations
import math
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from plates import PAPER, INK, MUTED, font, gallery, grid, page, photograph

# Degrees of yaw and elevation in the gallery's object space, in catalog order.
VIEWS = [(0,0), (0,14), (15,24), (15,24), (0,14), (40,82),
         (0,14), (15,24), (20,30), (0,62)]
LOOP_VIEW = (12, 22)
PROPOSAL = [2, 4, 8, 7]
STEPS = [0, .25, .375, .5, .625, .75, 1]
SIZES = [582, 370]  # Oppenheimer Home footprint at 1536×1024 and 1100×720, rounded.


def shot(client, a, b, t, angle, size, cycle=0):
    radians = [math.radians(degrees) for degrees in angle]
    return photograph(client, a, b, t, radians, size, "field", cycle)


def views(client, dest, names, forms, size):
    gap, caption = 12, 64
    image = Image.new("RGB", (2*size + 3*gap, 5*(size + caption) + gap), PAPER)
    draw = ImageDraw.Draw(image)
    for i, angle in enumerate(VIEWS):
        x = gap + (i % 2)*(size + gap)
        y = gap + (i // 2)*(size + caption)
        image.paste(shot(client, i, i, 0, angle, size), (x, y))
        degree, order = forms[i]
        draw.text((x+8, y+size+4), f"{names[i]}   (4, {degree}, {order})", font=font(26, True), fill=INK)
        draw.text((x+8, y+size+33), f"Yaw {angle[0]}°   ·   elevation {angle[1]}°", font=font(16), fill=MUTED)
    image.save(dest, quality=95, method=5)


def strips(client, dest, names):
    pairs = list(zip(PROPOSAL, PROPOSAL[1:] + PROPOSAL[:1]))
    groups = [("Proposed loop", pairs), ("Alternate handoff", [(4, 7)]),
              ("Leave out of the loop", [(1, 2), (0, 7), (8, 9)])]
    cell, label_width = 176, 192
    width = label_width + len(STEPS)*cell + 16
    height = sum(64 + len(rows)*(cell + 5) for _, rows in groups) + 12
    image = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(image)
    y = 8
    for title, rows in groups:
        draw.text((16, y), title, font=font(28, True), fill=INK)
        for j, t in enumerate(STEPS):
            draw.text((label_width + (j+.5)*cell, y+44), f"{100*t:g}%", font=font(16), fill=MUTED, anchor="mm")
        y += 56
        for a, b in rows:
            draw.line((16, y-2, width-16, y-2), fill="#322c31")
            draw.text((16, y+cell*.4), names[a], font=font(24, True), fill=INK)
            draw.text((16, y+cell*.4+31), "to " + names[b], font=font(18), fill=MUTED)
            for j, t in enumerate(STEPS):
                frame = shot(client, a, b, t, LOOP_VIEW, SIZES[0])
                image.paste(frame.resize((cell, cell), Image.Resampling.LANCZOS), (label_width+j*cell, y))
            y += cell + 5
        y += 8
    image.save(dest, quality=95, method=5)


def movie(client, dest):
    size = SIZES[0]
    # Match the existing 30 fps export clock, including the held and closing frames.
    hold_frames, move_frames = 45, 18
    frames_per_beat = hold_frames + move_frames
    frames_per_loop = len(PROPOSAL) * frames_per_beat
    command = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size}x{size}",
               "-r", "30", "-i", "-", "-c:v", "libx264", "-crf", "13", "-pix_fmt", "yuv420p",
               "-movflags", "+faststart", str(dest)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for index, a in enumerate(PROPOSAL):
            b = PROPOSAL[(index + 1) % len(PROPOSAL)]
            for frame in range(frames_per_beat):
                t = max(0, (frame + 1 - hold_frames) / move_frames)
                phase = (index*frames_per_beat + frame) / frames_per_loop
                encoder.stdin.write(shot(client, a, b, t, LOOP_VIEW, size, phase).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Could not encode the sequence study.")


def audition(client, dest, names):
    angles = [(0, 0), (0, 14), (15, 24), (20, 30), (25, 42), (0, 62), (50, 58),
              (72, 20), (90, 0), (112, -22), (-28, -28), (40, 82)]
    times = (0, .18, .33, .5, .67, .82, 1)
    views = [(name, "", [(i, i, 0, angle) for angle in angles]) for i, name in enumerate(names)]
    pairs = [(names[a], "to " + names[b], [(a, b, t, (20, 30)) for t in times])
             for a, b in combinations(range(len(names)), 2)]
    for title, columns, rows in [
        ("orientations", [f"{y}° / {p}°" for y, p in angles], views),
        ("pairs", [f"{100*t:g}%" for t in times], pairs),
    ]:
        for start in range(0, len(rows), 5):
            grid(client, dest/f"{title}-{start+1}.webp", title.capitalize(), columns,
                 rows[start:start+5], 128, capture=shot)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audit", type=Path, help="Write the orientation and all-pair screening sheets here")
    args = parser.parse_args()
    with gallery() as (client, _):
        names, forms = page(client, "[names,OrbitalFields.forms]")
        if args.audit:
            args.audit.mkdir(parents=True, exist_ok=True)
            audition(client, args.audit, names)
        else:
            for size in SIZES:
                views(client, HERE/f"views-{size}.webp", names, forms, size)
            strips(client, HERE/"handoffs.webp", names)
            movie(client, HERE/"proposed-loop.mp4")
