"""Variable-pressure ink as editable, filled SVG outlines."""
from xml.etree import ElementTree as ET

from .curves import drift, measure, offset, path
from .gradients import gradient
from .variation import noise, smooth


def stroke(parent, points, rng, *, color, width, opacity=1, pressure=.23,
           wobble=.3, wavelength=25, taper=(0, 0), fade=None):
    points = drift(points, rng, wobble, wavelength) if wobble else points
    distances, normals = measure(points)
    length = distances[-1]
    slow = noise(rng, length, wavelength)
    quick = noise(rng, length, wavelength / 4)
    left, right = [], []
    for p, n, s in zip(points, normals, distances):
        weight = 1 + pressure * (.8*slow(s) + .2*quick(s))
        for remaining, tail in ((s, taper[0]), (length-s, taper[1])):
            if tail:
                weight *= .04 + .96*smooth(remaining/tail)
        radius = width * weight / 2
        left.append(offset(p, n, radius))
        right.append(offset(p, n, -radius))
    fill = color
    if fade:
        # A local opacity profile follows the overall sweep of this pen stroke.
        name, stops = fade
        a, b = points[0], points[-1]
        defs = ET.SubElement(parent, "defs")
        fill = gradient(defs,name,"linearGradient",[(t,color,alpha) for t,alpha in stops],
                        x1=a[0],y1=a[1],x2=b[0],y2=b[1])
    return ET.SubElement(parent, "path", d=path(left + right[::-1], True), fill=fill, opacity=f"{opacity:.3f}")
