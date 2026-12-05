"""Draw the selected Parchment Home's terrain and survey frame on transparent sheets."""
import argparse
import math
from xml.etree import ElementTree as ET

import contourpy
import numpy as np

from cartography import INK, MAP_BOX
from generate import HERE, SEED, save_svg
from generators.curves import sample
from generators.ink import stroke
from generators.variation import stream


STUDY = HERE / "studies/topographic-home"

# Each tuple describes an elliptical shoulder (or a hollow with negative relief).
# Coordinates extend past the trim. Angles follow the long axis in sheet coordinates.
LANDFORMS = {
    "northwest": ((-64, -64, 800, 640), [
        (-72, 175, 285, 173, -48, .98), (83, 33, 263, 140, -23, .81),
        (262, 78, 177, 82, -32, .75), (409, -27, 154, 68, -14, .44),
        (137, 232, 161, 67, -63, .49), (154, 111, 92, 48, -9, -.63),
        (250, 136, 78, 42, -36, .71), (277, 128, 49, 28, 14, .24),
        (333, 121, 61, 38, -40, -.26),
        (27, 253, 95, 55, 22, -.31), (65, 386, 90, 43, -30, .22),
    ]),
    "southwest": ((-64, 790, 945, 1510), [
        (-64, 1196, 279, 154, 26, 1.10), (103, 1341, 237, 130, 32, .73),
        (288, 1382, 194, 75, 12, .70), (468, 1484, 225, 109, 16, .86),
        (186, 1227, 108, 61, -22, .57), (246, 1343, 98, 36, 11, -.35),
        (241, 1196, 70, 38, 17, .29), (151, 1293, 86, 39, 15, -.31),
        (7, 1160, 115, 65, 35, -.26), (82, 1093, 113, 48, 42, .24),
    ]),
    "eastern-escarpment": ((1700, 390, 2625, 1510), [
        (2602, 836, 279, 132, -71, .90), (2512, 996, 203, 111, -36, .86),
        (2356, 1086, 201, 88, -12, .74), (2266, 1163, 130, 78, -55, .50),
        (2483, 1322, 243, 145, 78, .89), (2395, 1447, 225, 92, -27, .61),
        (2408, 1182, 148, 53, -28, -.41), (2530, 899, 83, 44, -62, -.26),
        (2144, 1146, 85, 40, 15, .26), (2235, 1093, 111, 48, -32, .67),
        (2333, 1100, 76, 52, 18, -.43), (2175, 1128, 78, 60, 8, .50),
        (2275, 1118, 46, 74, -30, -.46),
    ]),
}
LEVELS = (.13, .22, .32, .43, .55, .68, .82, .97, 1.13, 1.31, 1.50, 1.70)


def sheet():
    return ET.Element("svg", xmlns="http://www.w3.org/2000/svg", viewBox=MAP_BOX, fill="none")


def terrain_field(bounds, lobes, seed, name):
    x0, y0, x1, y1 = bounds
    xs, ys = np.arange(x0, x1+1, 4), np.arange(y0, y1+1, 4)
    x, y = np.meshgrid(xs, ys)
    rng = np.random.default_rng(stream(seed, name + "/terrain").getrandbits(64))

    def grain(span):
        # A continuous 2-D displacement field; each elevation samples different ground.
        u, v = (x-x0)/span, (y-y0)/span
        i, j = u.astype(int), v.astype(int)
        lattice = rng.uniform(-1, 1, (j.max()+2, i.max()+2))
        u, v = u-i, v-j
        u, v = u*u*(3-2*u), v*v*(3-2*v)
        return ((1-v)*((1-u)*lattice[j,i] + u*lattice[j,i+1]) +
                v*((1-u)*lattice[j+1,i] + u*lattice[j+1,i+1]))

    def displacement():
        return 48*grain(134) + 17*grain(53) + 5.2*grain(23) + 1.5*grain(10)

    xx, yy = x + displacement(), y + displacement()
    height = np.zeros_like(xx)
    for cx, cy, length, breadth, angle, rise in lobes:
        c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        dx, dy = xx-cx, yy-cy
        along, across = (c*dx+s*dy)/length, (c*dy-s*dx)/breadth
        height += rise * np.exp(-along**2 - across**2)
    height *= 1 + .048*grain(74) + .014*grain(25)
    return contourpy.contour_generator(x=xs, y=ys, z=height, name="serial", line_type="Separate")


def ink_runs(vertices, rng, primary):
    # Space pen samples by travel distance. Missing ink lifts at both ends of a break.
    distance = np.r_[0., np.cumsum(np.hypot(*np.diff(vertices, axis=0).T))]
    length = distance[-1]
    if length < 21:
        return
    travel = np.linspace(0, length, math.ceil(length/3.2)+1)
    points = np.column_stack([np.interp(travel, distance, axis) for axis in vertices.T])
    closed = np.array_equal(vertices[0], vertices[-1])
    spans = [(0, len(points))]
    if length > 130 and rng.random() < (.30 if primary else .74):
        midpoint = rng.uniform(.26, .76)*length
        half_gap = min(length*.15, rng.uniform(8, 22) if primary else rng.uniform(13, 60))
        a, b = np.searchsorted(travel, [midpoint-half_gap, midpoint+half_gap])
        if closed:
            points = np.concatenate((points[b:], points[1:a]))
            spans = [(0, len(points))]
        else:
            spans = [(0, a), (b, len(points))]
        closed = False
    for a, b in spans:
        if b-a > 3:
            yield points[a:b].tolist(), closed


def contours(seed):
    svg = sheet()
    defs = ET.SubElement(svg, "defs")
    clip = ET.SubElement(defs, "clipPath", id="printed-field")
    ET.SubElement(clip, "rect", x="36", y="36", width="2488", height="1368")
    for name, (bounds, lobes) in LANDFORMS.items():
        group = ET.SubElement(svg, "g", id=name)
        terrain = terrain_field(bounds, lobes, seed, name)
        for i, elevation in enumerate(LEVELS):
            primary = i in (2, 7, 10)
            level = ET.SubElement(group, "g", id=f"{name}-level-{i+1}")
            # A few light impressions continue out through the margin to the sheet edge.
            if i not in (0, 5):
                level.set("clip-path", "url(#printed-field)")
            for j, line in enumerate(terrain.lines(elevation)):
                key = f"{name}/{i}/{j}"
                rng = stream(seed, key)
                width = rng.uniform(1.7, 2.2) if primary else rng.uniform(.78, 1.38)
                alpha = rng.uniform(.51, .65) if primary else rng.uniform(.29, .49)
                for k, (points, closed) in enumerate(ink_runs(line, rng, primary)):
                    if all(x < 0 or y < 0 or x > 2560 or y > 1440 for x, y in points):
                        continue
                    pen = stream(seed, key + f"/ink-{k}")
                    stroke(level, points, pen, color=INK, width=width, opacity=alpha,
                           pressure=.53, wobble=.60, wavelength=pen.uniform(19, 38),
                           taper=(0, 0) if closed else (pen.uniform(7, 20), pen.uniform(10, 28)),
                           deposition=None if closed else (f"{name}-ink-{i}-{j}-{k}", .9))
            if not len(level):
                group.remove(level)
    return svg


def border(seed):
    svg = sheet()
    svg.set("preserveAspectRatio", "none")  # Keep the frame at the trim on different desktop aspect ratios.
    for side, extent in (("top", 2560), ("bottom", 2560), ("left", 1440), ("right", 1440)):
        edge = ET.SubElement(svg, "g", id=side)

        def place(t, inset):
            if side in ("top", "bottom"):
                return (t, inset if side == "top" else 1440-inset)
            return (inset if side == "left" else 2560-inset, t)

        def strength(t):
            if side == "top":
                return float(np.interp(t, [0, 890, 1480, extent], [1, .95, .34, .29]))
            if side == "right":
                return float(np.interp(t, [0, 330, 700, extent], [.29, .43, 1, 1]))
            return 1.

        for inset, width, opacity in ((23, 2.45, .90), (34, 1.04, .82)):
            name = f"{side}-{inset}"
            begin, end = inset, extent-inset
            stops = [(n/16, strength(begin+(end-begin)*n/16)) for n in range(17)]
            if side == "top" and inset == 34:
                stops = [(t, max(0., (v-.54)/.46)) for t, v in stops]
            stroke(edge, sample((place(begin, inset), place(end, inset)), 5), stream(seed, name),
                   color=INK, width=width, opacity=opacity, pressure=.26, wobble=.46,
                   wavelength=61, fade=(name+"-fade", stops))
        for i, pos in enumerate(range(78, extent-55, 24)):
            major = i % 5 == 0
            weight = strength(pos)
            if weight < .54 and (side == "top" or not major):
                continue
            length = 13 if major else (7 if i % 2 else 4.5)
            pen = stream(seed, f"{side}-tick-{i}")
            stroke(edge, sample((place(pos, 24), place(pos, 24+length+pen.uniform(-.6,.6))), 1.6),
                   pen, color=INK, width=1.38 if major else .98, opacity=.70*weight,
                   wobble=.18, pressure=.31, wavelength=8, taper=(0, 1.1))

    for name, x, y, sx, sy, alpha in (("nw",23,23,1,1,.85), ("sw",23,1417,1,-1,.85),
                                        ("se",2537,1417,-1,-1,.85), ("ne",2537,23,-1,1,.29)):
        corner = ET.SubElement(svg, "g", id="register-"+name)
        # One engraved quadrant and its short diagonal registration mark.
        arc = [(40*math.cos(math.radians(a)),40*math.sin(math.radians(a))) for a in range(0,91,3)]
        for i, (xy, width) in enumerate(((arc, 1.57), ([(0, 0), (11, 11), (23, 23)], .92),
                                          ([(23, 27), (31, 35)], .95), ([(27, 23), (35, 31)], .95))):
            points = sample([(x+sx*u, y+sy*v) for u, v in xy], 1.5)
            stroke(corner, points, stream(seed, f"corner-{name}-{i}"), color=INK, width=width,
                   opacity=alpha, wobble=.18, pressure=.24, wavelength=12)
    return svg


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--preview", action="store_true", help="Capture the dry-brush Home in isolated Firefox")
    args = parser.parse_args()
    STUDY.mkdir(parents=True, exist_ok=True)
    save_svg(STUDY/"contours.svg", contours(args.seed))
    save_svg(STUDY/"border.svg", border(args.seed))
    if args.preview:
        from paper_home import capture_topography
        capture_topography(STUDY)
