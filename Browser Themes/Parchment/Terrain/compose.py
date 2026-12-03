"""Arrange the existing Atlas map symbols. Use --preview for the Pillow proof."""
import argparse
from pathlib import Path
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
LIBRARY = HERE.parent / "Symbols"
SIZE = (2560, 1440)
SVG = "http://www.w3.org/2000/svg"
XLINK = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG)
ET.register_namespace("xlink", XLINK)

# Each row places a symbol by its center on the full Photoshop canvas:
# filename stem, x, y, uniform scale, clockwise degrees. Later rows draw in front.
MOUNTAINS = [
    # Western massif. The high saddle runs down from the northern headland.
    ("mountain-ridge-01", 453, 127, .76, 0),
    ("mountain-tall-02", 370, 202, .97, 0),
    ("mountain-tall-01", 302, 275, 1.12, 0),
    ("mountain-double-peak-01", 232, 366, .88, 0),
    ("mountain-round-01", 145, 429, .76, 0),
    ("foothill-01", 86, 463, .83, 0),
    ("foothill-01", 140, 580, .63, 0),
    # Eastern escarpment. Short spurs step inland and bend back to the coast.
    ("mountain-round-01", 2484, 390, .74, 0),
    ("mountain-tall-02", 2441, 461, .82, 0),
    ("mountain-ridge-01", 2364, 510, .70, 0),
    ("foothill-01", 2314, 562, .65, 0),
    ("mountain-tall-01", 2394, 630, .82, 0),
    ("mountain-double-peak-01", 2310, 685, .78, 0),
    ("mountain-round-01", 2263, 736, .67, 0),
    ("foothill-01", 2322, 769, .62, 0),
]

FORESTS = [
    # Upper firs, then a softer, broken belt on the western valley floor.
    ("tree-single-02", 339, 332, .62, 0),
    ("forest-patch-01", 390, 291, .62, 0),
    ("forest-strip-01", 132, 506, .77, 0),
    ("tree-clump-01", 200, 540, .63, 0),
    ("tree-single-01", 209, 585, .55, 0),
    # A wooded saddle separates the two eastern spurs.
    ("forest-patch-01", 2440, 561, .66, 0),
    ("tree-single-02", 2348, 582, .57, 0),
    ("tree-clump-01", 2223, 688, .56, 0),
    ("forest-strip-01", 2373, 829, .65, 0),
    ("tree-single-01", 2447, 855, .54, 0),
]

WATER = [
    # Ebb lines beside western islands and inlets, with a single offshore group.
    ("waterline-coast-02", 637, 370, .68, -45),
    ("wave-short-01", 702, 451, .68, 0),
    ("waterline-coast-01", 469, 621, .64, -24),
    ("wave-cluster-01", 577, 657, .82, 0),
    ("waterline-coast-01", 340, 1249, .81, -25),
    ("wave-short-02", 420, 1283, .66, 0),
    # A few marks in the eastern island sound; southern water stays open.
    ("waterline-coast-02", 2250, 352, .69, 8),
    ("wave-short-02", 2140, 421, .72, 0),
    ("wave-short-01", 1939, 541, .81, 0),
]


def element(tag):
    return f"{{{SVG}}}{tag}"


def layer(name, family, placements):
    root = ET.Element(element("svg"), width="2560", height="1440", viewBox="0 0 2560 1440")
    defs = ET.SubElement(root, element("defs"))
    sizes = {}
    for stem in dict.fromkeys(row[0] for row in placements):
        source = ET.parse(LIBRARY / family / (stem + ".svg")).getroot()
        sizes[stem] = (int(source.get("width")), int(source.get("height")))
        symbol = ET.SubElement(defs, element("g"), id=stem)
        for node in source.iter():
            if "id" in node.attrib:
                node.set("id", stem + "-" + node.get("id"))
        symbol.extend(source)
    for stem, x, y, scale, angle in placements:
        w, h = sizes[stem]
        transform = f"translate({x} {y}) rotate({angle}) scale({scale}) translate({-w/2:g} {-h/2:g})"
        ET.SubElement(root, element("use"), {f"{{{XLINK}}}href": "#" + stem, "transform": transform})
    ET.indent(root, space="  ")
    ET.ElementTree(root).write(HERE / f"terrain-{name}.svg", encoding="utf-8")


def preview(groups):
    from PIL import Image

    with Image.open(HERE.parent / "Coastlines" / "placement-preview.png") as coast:
        if coast.size != SIZE:
            raise ValueError("Coastline proof must match the 2560 × 1440 artboard.")
        page = coast.convert("RGBA")
    for _, _, placements in groups:
        for stem, x, y, scale, angle in placements:
            with Image.open(LIBRARY / "Previews" / (stem + ".png")) as original:
                size = tuple(round(d * scale) for d in original.size)
                mark = original.convert("RGBA").resize(size, Image.Resampling.LANCZOS)
            if angle:
                mark = mark.rotate(-angle, Image.Resampling.BICUBIC, expand=True)
            page.alpha_composite(mark, (round(x-mark.width/2), round(y-mark.height/2)))
    page.convert("RGB").save(HERE / "terrain-preview.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", action="store_true", help="also make a proof from the matching library PNGs")
    args = parser.parse_args()
    groups = [("water", "Water", WATER), ("mountains", "Mountains", MOUNTAINS), ("forests", "Woodland", FORESTS)]
    for group in groups:
        layer(*group)
    if args.preview:
        preview(groups)
