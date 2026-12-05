"""Rebuild the two photographic wheel studies with Python's standard library."""

import math
import random
from pathlib import Path


HERE = Path(__file__).resolve().parent
CREAM = "#f4e7c7"
EMBER = "#d78051"


def points_path(points):
    return "M" + " ".join(f"{x:.1f},{y:.1f}" for x, y in points)


def line(points, color, width, opacity):
    return f'<path d="{points_path(points)}" fill="none" stroke="{color}" stroke-width="{width}" opacity="{opacity}"/>'


def grain(points, color, width, opacity):
    # Short round-ended marks batch many grains into a single printable path.
    path = "".join(f"M{x:.1f},{y:.1f}h.1" for x, y in points)
    return f'<path d="{path}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" opacity="{opacity}"/>'


def write(name, title, parts):
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">', f"<title>{title}</title>", *parts, "</svg>"]
    (HERE / name).write_bytes(("\n".join(svg) + "\n").encode("utf-8"))


def orbital_width(t):
    return 256 * t**.87 * (1 - t)**.56


def orbital_lobe(rng, colors, exposure):
    _, body, light = colors
    axis = 256
    samples = [n / 110 for n in range(111)]
    top = [(axis*t, -orbital_width(t)) for t in samples]
    bottom = [(axis*t, orbital_width(t)) for t in reversed(samples)]
    parts = [f'<path d="{points_path(top + bottom)}Z" fill="url(#{exposure})"/>']

    # Broken isodensity shells in the longitudinal section of the lobe.
    for scale, start, end, side, ink, width in [
        (.98, .10, .90, -1, light, 1.05), (.98, .74, .99, 1, body, 1.4),
        (.87, .42, .93, -1, body, 1.1), (.78, .08, .68, 1, light, .8),
        (.68, .47, .95, -1, light, .8), (.45, .11, .77, -1, light, .75),
    ]:
        span = [start + i*(end-start)/70 for i in range(71)]
        pts = [(axis*scale*t, side*scale*orbital_width(t)) for t in span]
        parts.append(line(pts, ink, width, .44))

    # A denser central mass and a looser mantle give the contact print its volume.
    # The envelope shrinks to zero at the node; the two lobes share no grains there.
    for amount, color, thickness, opacity in [
        (1450, body, 2.25, .48), (870, light, 1.65, .77), (480, light, 2.55, .82),
        (270, body, 1.15, .55), (190, CREAM, 1.2, .88),
    ]:
        pts = []
        for _ in range(amount):
            t = rng.betavariate(2.4, 1.75)
            a = rng.uniform(0, 2*math.pi)
            scale = rng.uniform(.73, 1.27) if rng.random() < .18 else rng.betavariate(3.2, 1.65)
            x = 4 + axis*t*scale
            y = orbital_width(t)*math.sin(a)*scale
            # A small depth projection offsets the visible shell inside its silhouette.
            x += 13*math.cos(a)*math.sin(math.pi*t)
            if math.hypot(x, y) < 269:
                pts.append((x, y))
        parts.append(grain(pts, color, thickness, opacity))
    return parts


def cloud():
    rng = random.Random(37)
    lobes = [("warm-lobe", ("#a55334", EMBER, "#f7c18b")),
             ("cool-lobe", ("#496459", "#94b6ab", "#d4e2c6"))]
    parts = ["<defs>"]
    for exposure, (dark, body, light) in lobes:
        parts.append(f'<radialGradient id="{exposure}" cx=".56" cy=".45" r=".59"><stop stop-color="{light}" stop-opacity=".29"/><stop offset=".47" stop-color="{body}" stop-opacity=".27"/><stop offset=".83" stop-color="{dark}" stop-opacity=".22"/><stop offset="1" stop-color="{dark}" stop-opacity="0"/></radialGradient>')
    parts.extend(['</defs>', '<g transform="translate(300 300) rotate(-35)">',
                  '<circle r="266" fill="none" stroke="#baaa85" stroke-width=".8" opacity=".26" stroke-dasharray="186 22 4 265 78 8 4 180"/>',
                  '<path d="M-277 0H-208m433 0h52M0 -123V-54m0 113v61" fill="none" stroke="#d7bb85" stroke-width="1" opacity=".6" stroke-dasharray="8 5 1 4"/>',
                  '<ellipse ry="105" rx="18" fill="none" stroke="#e6c997" stroke-width="1" opacity=".43" stroke-dasharray="3 4"/>'])
    for direction, (exposure, colors) in zip([1, -1], lobes):
        parts.append(f'<g transform="scale({direction} {direction})">')
        parts.extend(orbital_lobe(rng, colors, exposure))
        parts.append("</g>")
    parts.extend(['<circle r="6.8" fill="#211f1a" stroke="#ebcc91" stroke-width="1.25"/>',
                  '<circle r="2.6" fill="#f3e5bf"/>',
                  '<path d="M-270 -4v8m540 -8v8" fill="none" stroke="#d9c6a3" stroke-width="1.2"/>', '</g>'])
    write("cloud.svg", "Electron cloud", parts)


def cubic(a, b, c, d, steps=120):
    points = []
    for i in range(steps + 1):
        t = i / steps
        s = 1 - t
        points.append(tuple(s**3*a[n] + 3*s*s*t*b[n] + 3*s*t*t*c[n] + t**3*d[n] for n in [0, 1]))
    return points


def trace(points, rng, color, width):
    parts = [line(points, color, width * 3.2, .085), line(points, color, width, .68)]
    bright, condensation = [], []
    for (x, y), (xx, yy) in zip(points, points[1:]):
        length = math.hypot(xx-x, yy-y)
        for _ in range(round(length / 1.1)):
            t = rng.random()
            px, py = x+(xx-x)*t, y+(yy-y)*t
            bright.append((px+rng.gauss(0, .49*width), py+rng.gauss(0, .49*width)))
            if rng.random() < .55:
                condensation.append((px+rng.gauss(0, 1.6*width), py+rng.gauss(0, 1.6*width)))
    parts.extend([grain(bright, color, 1.35*width, .82), grain(condensation, color, width, .46)])
    return parts


def chamber():
    rng = random.Random(1936)
    parts = ['<defs><clipPath id="window"><circle cx="300" cy="300" r="258"/></clipPath>',
             '<radialGradient id="glass" cx=".40" cy=".36" r=".68"><stop stop-color="#647166" stop-opacity=".19"/><stop offset=".7" stop-color="#495447" stop-opacity=".12"/><stop offset=".96" stop-color="#927354" stop-opacity=".17"/><stop offset="1" stop-color="#927354" stop-opacity="0"/></radialGradient></defs>',
             '<circle cx="300" cy="300" r="263" fill="url(#glass)"/>', '<g clip-path="url(#window)">']
    grains = [(rng.uniform(43, 557), rng.uniform(43, 557)) for _ in range(610)]
    parts.append(grain(grains, "#c8bb91", 1.1, .34))

    # Connected particle tracks are laid in dimmest first, as on exposed film.
    join = (425, 374)
    for a, b, c, d, color, width in [
        ((74, 575), (124, 399), (210, 170), (283, 11), "#b4c1ab", .65),
        ((21, 350), (203, 351), (431, 301), (599, 82), "#99a89a", .78),
        ((54, 53), (160, 122), (379, 265), join, "#c3cdbf", 1.1),
        (join, (449, 418), (476, 481), (489, 550), "#c3cdbf", 1.26),
        (join, (420, 345), (393, 270), (383, 222), "#e8d1a1", 1.25),
        (join, (468, 361), (517, 324), (524, 267), "#d8b27f", 1.06),
        ((200, 587), (264, 548), (335, 494), (369, 448), "#c5c6a9", .74),
        ((72, 152), (168, 138), (197, 138), (229, 154), "#b4c1ab", .72),
    ]:
        parts.extend(trace(cubic(a, b, c, d), rng, color, width))
    # A long track tightens into a curl as it crosses the plate. The small
    # centre drift and two decay rates give successive turns distinct pitch.
    coil = []
    for i in range(751):
        a = i / 750 * math.pi * 5.3
        radius = 175 * math.exp(-.132*a) + 32*math.exp(-.72*a)
        x = 318 + 27*math.exp(-.13*a) + radius*math.cos(1.86 + a)
        y = 257 - 12*math.exp(-.21*a) + radius*math.sin(1.86 + a)
        coil.append((x, y))
    x, y = coil[0]
    lead = cubic((569, 453), (503, 460), (x+83, y+55), (x, y))
    parts.extend(trace(lead[:-1] + coil, rng, "#eadfc2", 2.12))
    parts.append('</g>')
    parts.extend(['<circle cx="300" cy="300" r="261.5" stroke="#b09a73" stroke-width="1.2" fill="none" opacity=".66"/>',
                  '<circle cx="300" cy="300" r="267" stroke="#e4d3a8" stroke-width=".9" fill="none" opacity=".45" stroke-dasharray="69 4 223 18 2 15 37 151"/>'])
    # Scribed exposure registrations belong to the rim of the circular negative.
    for turn in [-68, 38, 129]:
        parts.append(f'<path transform="rotate({turn} 300 300)" d="M296 26v12m5 -12v6m4 -6v6" stroke="#d5aa74" stroke-width="1.4" opacity=".85"/>')
    write("chamber.svg", "Cloud chamber", parts)


if __name__ == "__main__":
    cloud()
    chamber()
