"""Transparent washes, edge deposits and dry-brush skips for triangular facets."""
import math
from xml.etree import ElementTree as ET

from .curves import path
from .gradients import gradient
from .variation import mix, noise


def tint(color, other, amount):
    channels = [round(mix(int(color[i:i+2], 16), int(other[i:i+2], 16), amount)) for i in (1, 3, 5)]
    return "#" + "".join(f"{c:02x}" for c in channels)


def wash(parent, name, outline, root, shoulder, tip, color, rng, strength=1):
    """s runs down from the tip; u runs across from the central fold to the edge."""
    def at(s, u):
        return tuple(mix(tip[k], mix(root[k], shoulder[k], u), s) for k in (0, 1))

    def brush(start, end, across, breadth):
        # Two cubic edges suffice for each small, tapered brush mark.
        n = noise(rng, 1, .32)
        def point(t, width):
            x, y = at(mix(start, end, t), across + breadth * (.45*n(t) + width))
            return f"{x:.2f},{y:.2f}"
        return (f"M{point(0,0)}C{point(.23,-1.3)} {point(.72,-1.15)} {point(1,0)}"
                f"C{point(.76,1.3)} {point(.29,1.15)} {point(0,0)}Z")

    defs = ET.SubElement(parent, "defs")
    edge = at(.72, 1)
    fold = at(.72, 0)
    base = tint(color, rng.choice(("#785737", "#ece0bd", "#655b48")), rng.uniform(.015,.05)*strength)
    stops = [(pos,tint(base,target,amount*strength),1) for pos,target,amount in
             [(0,"#4c3522",.42),(.28,"#ecd5a4",.14),(.72,"#d1b987",.25),(1,"#58402c",.27)]]
    wash_fill = gradient(defs,name+"-wash","linearGradient",stops,x1=fold[0],y1=fold[1],x2=edge[0],y2=edge[1])

    shape = path(outline, True)
    ET.SubElement(ET.SubElement(defs, "clipPath", id=name+"-clip"), "path", d=shape)
    mask = ET.SubElement(defs, "mask", id=name+"-skips")
    xs, ys = zip(*outline)
    x0, y0 = math.floor(min(xs)), math.floor(min(ys))
    bounds = {"x":str(x0), "y":str(y0), "width":str(math.ceil(max(xs))-x0), "height":str(math.ceil(max(ys))-y0)}
    # White keeps the wash; short dark streaks lift pigment to expose the layer below.
    ET.SubElement(mask, "rect", bounds, fill="white")
    for i in range(31):
        start = rng.uniform(.20, .92)
        end = min(.99, start+rng.uniform(.009,.049))
        across = rng.uniform(.06,.97)
        breadth = rng.uniform(.010,.027)
        alpha = rng.uniform(.23,.57) if i > 2 else .84
        ET.SubElement(mask, "path", d=brush(start,end,across,breadth), fill="black",
                      opacity=f"{min(1,alpha*strength):.3f}")

    painted = ET.SubElement(parent, "g", attrib={"mask":f"url(#{name}-skips)", "clip-path":f"url(#{name}-clip)"})
    ET.SubElement(painted, "rect", bounds, fill=wash_fill, opacity=".97")
    # Broad transparent deposits give the wash a body before individual bristle marks.
    for i,(s,u,earth) in enumerate(((.30,.4,"#543e27"),(.67,.6,"#d6b987"),(.87,.75,"#755833"))):
        x,y = at(s+rng.uniform(-.05,.05),u)
        radius = math.dist(root,tip)*rng.uniform(.14,.26)
        tone = tint(base,earth,.65)
        pool = gradient(defs,f"{name}-pool-{i}","radialGradient",
                        [(0,tone,.43*strength),(.51,tone,.25*strength),(1,tone,0)],cx=x,cy=y,r=radius)
        ET.SubElement(painted, "rect", bounds, fill=pool)
    for i in range(8):
        start = rng.uniform(.04,.40)
        across = rng.uniform(.06,.92) if i > 1 else (.025,.955)[i]
        colorant = tint(base, "#302d24", .65) if i < 4 else tint(base,"#e1c99a",.75)
        ET.SubElement(painted, "path", d=brush(start,rng.uniform(.68,1.05),across,rng.uniform(.025,.12)),
                      fill=colorant, opacity=f"{min(1,rng.uniform(.13,.25)*strength):.3f}")
