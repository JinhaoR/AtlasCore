"""The upper-left map corner and a stationary compass registration study."""
import math
from xml.etree import ElementTree as ET

from generators.contours import hillside
from generators.curves import sample
from generators.ink import stroke
from generators.variation import smooth, stream


MAP_BOX = "0 0 2560 1440"
INK = "#785737"
# A shelf, a small inlet and a headland. All four contours follow this one drawing.
SHORE = ((9,427),(60,401),(95,385),(121,359),(135,321),(170,305),
         (211,308),(251,286),(270,274),(277,246),(263,221),(259,206),
         (290,189),(338,195),(370,179),(384,151),(381,125),(399,107),
         (442,99),(474,74),(489,42),(512,10))


def corner(seed, roughness):
    svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", viewBox=MAP_BOX, fill="none")
    defs = ET.SubElement(svg, "defs")
    clip = ET.SubElement(defs, "clipPath", id="inside-neatline")
    ET.SubElement(clip, "rect", x="45", y="45", width="735", height="478")
    border = ET.SubElement(svg, "g", id="frame")

    def line(owner, key, points, width, opacity, *, taper=(0,0), fade=None, wavelength=34, wobble=.52):
        return stroke(owner, points, stream(seed,key), color=INK, width=width, opacity=opacity,
                      wobble=wobble*roughness, pressure=.26*roughness, wavelength=wavelength, taper=taper, fade=fade)

    for axis, end in (("top", 820), ("left", 572)):
        for origin, width, opacity in ((31,2.1,.91),(43,1.15,.82)):
            start = origin if origin == 31 else 94
            anchors = [(start,origin),(end,origin)] if axis == "top" else [(origin,start),(origin,end)]
            name = f"{axis}-{origin}"
            line(border,name,sample(anchors),width,opacity,taper=(0,34),
                 fade=(name+"-fade",[(0,1),(.62,1),(.85,.76),(1,0)]))
        for i, pos in enumerate(range(113,end-50,18)):
            length = (9,3.8,5.6,3.8,5.6)[i % 5]
            start, finish = (pos,32),(pos,32+length)
            if axis == "left":
                start, finish = start[::-1], finish[::-1]
            alpha = .70 * smooth((end-pos)/190)
            line(border,f"{axis}-tick-{i}",sample([start,finish],1.2),1.25,alpha,
                 taper=(0,1.6),wavelength=8,wobble=.17)

    ornament = ET.SubElement(border, "g", id="corner-ornament")
    flourishes = (
        ([(43,96),(45,88),(55,85),(65,80),(76,69),(83,56),(86,46),(95,43)],1.9),
        ([(35,89),(47,85),(64,74),(77,58),(85,36)],.96),
        ([(40,38),(46,42),(53,49),(61,59),(70,68)],1.35),
        ([(65,62),(61,54),(61,46),(64,47),(66,53),(65,62)],1.04),
        ([(62,64),(55,62),(47,63),(48,66),(54,67),(62,64)],1.04),
        ([(75,76),(78,79),(84,80),(88,78),(82,76),(76,76)],.92),
        ([(76,76),(77,81),(80,88),(81,83),(80,79),(76,76)],.92),
        ([(43,52),(40,47),(39,40),(44,40),(49,43)],1.02),
    )
    for i,(anchors,width) in enumerate(flourishes):
        line(ornament,f"ornament-{i}",sample(anchors,1.1),width,.91,taper=(1,1.5),wavelength=9,wobble=.24)
    ET.SubElement(ornament,"path",d="M69 68q1-3 3-4 0 3 2 5-3 1-4 4 0-3-3-4Z",fill=INK,opacity=".85")

    contours = ET.SubElement(svg, "g", id="contours", attrib={"clip-path":"url(#inside-neatline)"})
    curves = hillside(SHORE,(16,21,30),seed,roughness)
    for i,(points,width,alpha) in enumerate(zip(curves,(1.9,1.4,1.55,1.25),(.64,.48,.45,.39))):
        # A few shoulders hold the ink. Neighbouring lines lose it at different bends.
        stops = [(0,.75),(.14,1),(.24+i*.04,.72 if i<2 else .07),(.42+i*.025,.96),
                 (.58+i*.032,.12 if i else .50),(.78+i*.022,1),(1,.57)]
        line(contours,f"shore-ink-{i}",points,width,alpha,wavelength=18+i*3,wobble=.64,
             taper=(10,18),fade=(f"contour-fade-{i}",stops))
    return svg


def bearings(seed, roughness):
    svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", viewBox="0 0 600 600", fill="none")
    ink = ET.SubElement(svg,"g",id="stationary-bearings")
    def mark(name, points, width, alpha, tail=(0,0)):
        stroke(ink,points,stream(seed,name),color=INK,width=width,opacity=alpha,
               wobble=.18*roughness,pressure=.17*roughness,wavelength=19,taper=tail)

    # Interrupted arcs keep the cardinals and pins legible. The axes pass under the rose.
    for quadrant in range(4):
        for radius, start, end, width, alpha in ((264,11,77,.95,.40),(272,23,63,.7,.25)):
            points = []
            for deg in range(start,end+1):
                angle = math.radians(deg+90*quadrant)
                points.append((300+radius*math.sin(angle),300-radius*math.cos(angle)))
            mark(f"arc-{quadrant}-{radius}",points,width,alpha,(8,13))
    for name,start,end in (("meridian",(300,31),(300,569)),("parallel",(31,300),(569,300))):
        mark(name,sample((start,end)),1,.44,(4,4))
    letters = ET.SubElement(svg,"g",id="cardinals",fill=INK,opacity=".80",
                            attrib={"text-anchor":"middle","font-family":"Georgia, serif","font-size":"13"})
    for char,x,y in (("N",300,24),("E",583,304),("S",300,585),("W",18,304)):
        ET.SubElement(letters,"text",x=str(x),y=str(y)).text=char
    return svg
