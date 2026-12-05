"""Transfer the two recorded material studies to the painted areas of the Aguiar rose."""
from copy import deepcopy
import colorsys
import re
from xml.etree import ElementTree as ET

from compass import ORIGINAL, CREAM, SVG, original_faces
from generate import HERE, SEED
from generators.curves import sample
from generators.ink import stroke
from generators.variation import stream


VERSIONS = {"flat": "Flat ink", "brush": "Dry brush", "wash": "Refined wash"}
BLUE, GOLD = "#254e65", "#b79a58"
PIGMENTS = (BLUE, GOLD, "#526c50", "#a84f38")
BROWNS = ("#655330", "#9d7331", "#6e4b12", "#b69149")
BROWN_STUDY_INKS = {BLUE: "#1b384c", "#526c50": "#49663d", "#a84f38": "#a6512a"}


def triangle(d):
    if not re.fullmatch(r"M[-.\d, ]+L[-.\d, ]+Z", d):
        return None
    values = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", d)]
    return list(zip(values[::2], values[1::2])) if len(values) == 6 else None


def matrix(points, inverse=False):
    """Map the unit triangle onto the three original vertices, or back."""
    (x,y), (u,v), (s,t) = points
    a,b,c,d = u-x, v-y, s-x, t-y
    if inverse:
        det = a*d-b*c
        a,b,c,d = d/det, -b/det, -c/det, a/det
        x,y = -a*x-c*y, -b*x-d*y
    return "matrix(" + " ".join(f"{n:.9g}" for n in (a,b,c,d,x,y)) + ")"


def shift_pigment(color, source, target):
    """Translate the dye while preserving the original study's warm lifts and dark deposits."""
    def rgb(value):
        return [int(value[i:i+2],16) for i in (1,3,5)]
    start, finish, sample_color = rgb(source), rgb(target), rgb(color)
    def mixture(neutral):
        delta = [b-a for a,b in zip(start,neutral)]
        amount = sum((p-a)*d for p,a,d in zip(sample_color,start,delta)) / sum(d*d for d in delta)
        amount = min(1,max(0,amount))
        residual = [p-a-amount*d for p,a,d in zip(sample_color,start,delta)]
        return sum(r*r for r in residual), amount, neutral, residual

    _, amount, neutral, residual = min(mixture(rgb(n)) for n in ("#eedcb4","#44382a"))
    channels = [a+(b-a)*amount+.35*r for a,b,r in zip(finish,neutral,residual)]
    return "#" + "".join(f"{max(0,min(255,round(c))):02x}" for c in channels)


def saturated_dry_brush():
    """Increase chroma within the four paint swatches of the selected dry-brush SVG."""
    rose = ET.parse(HERE/"studies/paper-faces/brush.svg").getroot()
    defs = rose.find(SVG+"defs")
    for pigment in PIGMENTS:
        swatch = defs.find(f"{SVG}g[@id='p{pigment[1:]}']")
        for node in swatch.iter():
            for key in ("fill", "stop-color"):
                color = node.get(key, "")
                if not re.fullmatch(r"#[\da-fA-F]{6}", color):
                    continue
                rgb = (int(color[i:i+2], 16)/255 for i in (1, 3, 5))
                hue, lightness, sat = colorsys.rgb_to_hls(*rgb)
                # Leave neutrals neutral and taper the boost as a pigment approaches full saturation.
                richer = sat + .90*sat*(1-sat)
                channels = colorsys.hls_to_rgb(hue, lightness, richer)
                node.set(key, "#" + "".join(f"{round(c*255):02x}" for c in channels))
    return rose


def materials(defs, source, variant, pigments):
    """Keep the original masks, brush marks and gradients in vector form."""
    file = HERE/"proof/previous-compass-pair.svg" if variant=="brush" else HERE/"generated/compass-pair.svg"
    study = ET.parse(file).getroot()
    for color in pigments:
        warm = color == GOLD or color in BROWNS
        name, tip, original_color = ("ochre",(332.53,221.47),GOLD) if warm else ("blue",(300,83),BLUE)
        (_, vertices), _ = original_faces(source, tip, original_color)
        swatch = deepcopy(study.find(f".//{SVG}g[@id='{name}-face-0']"))
        prefix = "p"+color[1:]
        for node in swatch.iter():
            for key, value in list(node.attrib.items()):
                if key == "id":
                    node.set(key, prefix+"-"+value)
                elif value.startswith("url(#"):
                    node.set(key, "url(#"+prefix+"-"+value[5:])
                elif color!=original_color and key in ("fill","stop-color") and re.fullmatch(r"#[a-fA-F0-9]{6}",value):
                    node.set(key, shift_pigment(value,original_color,color))
        paint = ET.SubElement(defs, "g", id=prefix, transform=matrix(vertices, inverse=True))
        paint.append(swatch)
        if color in BROWNS:
            continue  # These pigments are used only on triangular faces.
        # Curved ornaments and fine bands take an interior sample of the same paint.
        # User-space units also work for horizontal and vertical single-stroke ticks.
        tile = ET.SubElement(defs, "pattern", id=prefix+"-tile", patternUnits="userSpaceOnUse",
                             width="49",height="63",viewBox=".09 .12 .39 .38",preserveAspectRatio="none")
        ET.SubElement(tile, "use", href="#"+prefix)


def reserve(defs, layer_name, silhouettes):
    """Knock hidden underdrawing out of the lower layer without laying down paper-colored ink."""
    mask = ET.SubElement(defs,"mask",id=layer_name+"-reserve",maskUnits="userSpaceOnUse",
                         x="0",y="0",width="600",height="600")
    ET.SubElement(mask,"rect",width="600",height="600",fill="white")
    for shape in silhouettes:
        cut = deepcopy(shape)
        cut.set("fill","black")
        cut.set("stroke","none")
        mask.append(cut)
    return "url(#"+mask.get("id")+")"


def spike_paint(outer_faces, seed):
    """Lay the recorded washes along the original folds of the eight long points."""
    long_points = []
    for front, back in zip(outer_faces[::2], outer_faces[1::2], strict=True):
        if front.get("fill") in (BLUE, PIGMENTS[3]):  # Cardinal and intercardinal points.
            left, right = (triangle(face.get("d")) for face in (front, back))
            if back.get("fill") != CREAM or left[::2] != right[::2]:
                raise ValueError("Check the shared fold of the outer compass point.")
            long_points.append((front, left, right))

    # Keep one accent around the ring. The seed places it and its quieter neighbours.
    patterns = ["half"] * 4 + ["third"] * 3 + ["split"]
    stream(seed, "outer-spike-patterns").shuffle(patterns)
    paint = {}
    for (front, left, right), pattern in zip(long_points, patterns, strict=True):
        root, _, tip = left
        rng = stream(seed, "outer-spike/" + str(tip))
        if rng.random() < .5:
            left, right = right, left
        strokes = []

        def band(face, start, end, dye, opacity=1):
            # A band runs from two positions on the existing base to the same tip.
            # Stamp the original wet edge and deposits, including at the new division.
            def at(t):
                return tuple(a + t * (b-a) for a, b in zip(root, face[1]))
            strokes.append(([at(start), at(end), tip], dye, opacity))

        color = front.get("fill")
        inset = 0 if pattern == "half" else rng.uniform(.28, .38)
        band(left, inset, 1, color)
        paper_end = 1
        if pattern == "split":
            paper_end = rng.uniform(.40, .52)
            companion = rng.choice((GOLD, PIGMENTS[2])) if color == BLUE else GOLD
            band(right, paper_end, 1, companion, .76)
        # A trace of ochre or earth on occasional return faces lets the PSD grain read.
        if rng.random() < .45:
            dye, opacity = rng.choice(((GOLD, .13), (PIGMENTS[3], .07)))
            band(right, 0, paper_end, dye, opacity)
        paint[front] = strokes
    return paint


def brown_faces(source, seed, variant):
    """Match real folds by root and tip. The loose triangles on the dial have no mate."""
    fronts = {}
    paired_paint = {}
    for node in source:
        points = triangle(node.get("d", ""))
        for attr in ("fill", "stroke"):
            color = node.get(attr)
            if color in BROWN_STUDY_INKS:
                node.set(attr, BROWN_STUDY_INKS[color])
        if not points:
            continue
        fold = points[0], points[2]
        if node.get("fill") != CREAM:
            fronts[fold] = node, points
        elif fold in fronts:
            front, front_points = fronts.pop(fold)
            brown = stream(seed, f"brown-face/{fold}").choice(BROWNS)
            if variant == "flat":
                node.set("fill", brown)
            else:
                # Lay both washes down before the renderer draws the shared ink ridge.
                paired_paint[front] = [(front_points, front.get("fill"), 1), (points, brown, 1)]
    return paired_paint


def render(variant, *, study="paper-faces", seed=SEED):
    if variant not in VERSIONS:
        raise ValueError(variant)
    source = ET.parse(ORIGINAL).getroot()
    result = ET.Element(SVG+"svg",viewBox=source.get("viewBox"),fill="none")
    defs = ET.SubElement(result,"defs")
    pigments = PIGMENTS
    if study == "brown-faces":
        pigments = tuple(BROWN_STUDY_INKS.get(color, color) for color in PIGMENTS) + BROWNS
    elif study != "paper-faces" and (study != "split-spikes" or variant != "wash"):
        raise ValueError(f"Unsupported study and material: {study}, {variant}")
    if variant!="flat":
        materials(defs,source,variant,pigments)
    middle = source.find(f"{SVG}circle[@r='151']")
    hub = source.find(f"{SVG}circle[@r='29']")
    crest = next(n for n in source if n.get("d","").startswith("M300 30C"))
    outer_faces = [n for n in list(source)[:list(source).index(middle)] if triangle(n.get("d",""))]
    varied = {}
    if study == "split-spikes":
        varied = spike_paint(outer_faces, seed)
    elif study == "brown-faces":
        varied = brown_faces(source, seed, variant)
    grids = ET.SubElement(result,"g",id="lattice",mask=reserve(defs,"lattice",[*outer_faces,middle,crest]))
    outer = ET.SubElement(result,"g",id="outer-star",mask=reserve(defs,"outer",[middle,crest]))
    inner = ET.SubElement(result,"g",id="inner-star",mask=reserve(defs,"inner",[hub]))
    center = ET.SubElement(result,"g",id="hub-and-north-mark")
    owner = grids
    inked = set()
    for node in source:
        if node.tag==SVG+"defs":
            continue
        if node is outer_faces[0]:
            owner = outer
        elif node is middle:
            owner = inner
        elif node is hub:
            owner = center
        fill, line = node.get("fill"), node.get("stroke")
        if line==CREAM and fill=="none":
            continue
        points = triangle(node.get("d",""))
        if points and variant!="flat":
            if node in varied:
                # Put both faces below their original, shared ink outline.
                for vertices, dye, opacity in varied[node]:
                    paint = ET.SubElement(owner,"use",href="#p"+dye[1:],transform=matrix(vertices))
                    if opacity != 1:
                        paint.set("opacity",str(opacity))
            elif fill in pigments:
                ET.SubElement(owner,"use",href="#p"+fill[1:],transform=matrix(points))
            for a,b in zip(points,points[1:]+points[:1]):
                key = tuple(sorted((a,b)))
                if key in inked:
                    continue
                inked.add(key)
                refined = variant=="wash"
                stroke(owner,sample(key,1.8),stream(SEED,str(key)),color="#55412b" if refined else "#4d4230",
                       width=float(node.get("stroke-width"))*(1.3 if refined else 1.15),
                       pressure=.36 if refined else .30, wavelength=28 if refined else 13,
                       wobble=.30, taper=(.7,1.5),
                       deposition=(f"pen-{len(inked)}",1) if refined else None)
            continue
        piece = deepcopy(node)
        if fill in (CREAM,"url(#vellum)"):
            piece.set("fill","none")
        for attr in ("fill","stroke"):
            color = piece.get(attr)
            if variant!="flat" and color in pigments:
                piece.set(attr,"url(#p"+color[1:]+"-tile)")
        owner.append(piece)
    return result
