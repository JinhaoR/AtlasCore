"""Model a brush-loaded watercolor wash on a triangular piece of a drawing."""
import colorsys
import math
from xml.etree import ElementTree as ET

from .curves import measure, offset, path
from .gradients import gradient
from .variation import mix, noise, smooth


def tint(color, other, amount):
    channels = [round(mix(int(color[i:i+2], 16), int(other[i:i+2], 16), amount)) for i in (1, 3, 5)]
    return "#" + "".join(f"{c:02x}" for c in channels)


def pigment_boundary(edges, center, rng, strength):
    """The damp edge retreats by a fraction of a unit, returning to each exact join."""
    body = []
    for edge in edges:
        distances, normals = measure(edge)
        length = distances[-1]
        contact = noise(rng, length, 22)
        inset_edge = []
        for pt, normal, s in zip(edge, normals, distances):
            toward_center = (center[0]-pt[0])*normal[0] + (center[1]-pt[1])*normal[1]
            margin = (.55 + .48*contact(s)) * strength * smooth(min(s, length-s)/7)
            inset_edge.append(offset(pt, normal, math.copysign(margin, toward_center)))
        body.extend(inset_edge[:-1])
    return body


def pigment_mask(defs, name, bounds, at, rng, strength, load):
    """A continuous film, locally thinned by moisture and by lifting the brush."""
    mask = ET.SubElement(defs, "mask", id=name+"-density", maskUnits="userSpaceOnUse", **bounds)
    ET.SubElement(mask, "rect", bounds, fill="white", opacity=f"{load:.3f}")
    soft = gradient(defs, name+"-absorption", "radialGradient",
                    [(0, "black", .94), (.43, "black", .76), (.78, "black", .22), (1, "black", 0)],
                    cx=0, cy=0, r=1)
    # Each lift follows the stroke down the face. The largest lies partly
    # outside the edge so the underlying ground can meet the ink locally.
    for s, u, length, width, lift in ((.49,.18,.27,.39,.24), (.86,.77,.24,.68,.29),
                                      (.68,1.01,.12,.19,.67)):
        s += rng.uniform(-.07, .07)
        u += rng.uniform(-.12, .12)
        cx, cy = at(s, u)
        ax, ay = at(s+length, u+rng.uniform(-.09,.09))
        bx, by = at(s, u+width)
        matrix = (ax-cx, ay-cy, bx-cx, by-cy, cx, cy)
        ET.SubElement(mask, "circle", r="1", fill=soft, opacity=f"{min(1,lift*strength):.3f}",
                      transform="matrix("+" ".join(f"{v:.4f}" for v in matrix)+")")
    # A drying tuft leaves a few connected skips. Each has a diffuse margin
    # and a narrower core following the same shoulder of the brush.
    for start, run, u in ((.34,.20,.69), (.62,.21,.76), (.78,.12,.53)):
        start += rng.uniform(-.05,.05)
        spine = noise(rng, 1, .52)
        contact = noise(rng, 1, .38)
        u += rng.uniform(-.16,.16)
        for breadth, alpha in ((.060,.14), (.028,.18)):
            left, right = [], []
            for j in range(19):
                t = j/18
                s = start + t*run
                axis = u + .10*spine(t) + .11*t
                half = breadth * (.52 + .46*contact(t)) * math.sin(math.pi*t)
                left.append(at(s, axis-half))
                right.append(at(s, axis+half))
            ET.SubElement(mask, "path", d=path(left+right[::-1], True), fill="black",
                          opacity=f"{min(1,alpha*strength):.3f}")
    return f"url(#{name}-density)"


def wash(parent, name, edges, root, shoulder, tip, color, rng, strength=1, dilution=0):
    """Paint a transparent stain, a loaded wash and a narrow drying edge."""
    def at(s, u):
        return tuple(mix(tip[k], mix(root[k], shoulder[k], u), s) for k in (0, 1))

    outline = [pt for edge in edges for pt in edge[:-1]]
    center = tuple((root[k]+shoulder[k]+tip[k])/3 for k in (0, 1))
    inner = pigment_boundary(edges, center, rng, strength)
    xs, ys = zip(*outline)
    x, y = math.floor(min(xs))-1, math.floor(min(ys))-1
    bounds = {"x":str(x), "y":str(y), "width":str(math.ceil(max(xs))-x+1), "height":str(math.ceil(max(ys))-y+1)}
    defs = ET.SubElement(parent, "defs")
    clip = ET.SubElement(defs, "clipPath", id=name+"-wet-edge")
    ET.SubElement(clip, "path", d=path(inner, True))
    load = 1 - min(.40, (.047 + dilution*.095)*strength)
    mask = pigment_mask(defs, name, bounds, at, rng, strength, load)

    # Warm the local pigment slightly. Both halves use the same pigment;
    # the return plane carries more water and lets more ground through.
    rgb = [int(color[i:i+2],16)/255 for i in (1,3,5)]
    hue, lightness, saturation = colorsys.rgb_to_hls(*rgb)
    hue = (hue + rng.uniform(-.006,.006)*strength) % 1
    lightness = min(1,max(0,lightness + (.095*dilution-.035)*strength))
    channels = colorsys.hls_to_rgb(hue, lightness, saturation*(1-.09*strength))
    base = "#" + "".join(f"{round(c*255):02x}" for c in channels)
    dense = tint(base, "#342d25", .25*strength)
    dry = tint(base, "#ccb88c", .065*strength)
    start, finish = at(.09,.40), at(.95,.60)
    wash_fill = gradient(defs, name+"-flow", "linearGradient",
                         [(0,dense,1), (.31,base,1), (.69,dry,1), (1,dense,1)],
                         x1=start[0], y1=start[1], x2=finish[0], y2=finish[1])
    ET.SubElement(parent, "path", d=path(outline, True), fill=base, opacity=".16")
    painted = ET.SubElement(parent, "g", attrib={"mask":mask, "clip-path":f"url(#{name}-wet-edge)"})
    ET.SubElement(painted, "rect", bounds, fill=wash_fill)

    # Two overlapping sweeps. One continuous wet front defines each pass.
    # Its soft change of load is shared along the stroke, rather than speckled.
    for i, (start_u, breadth, alpha) in enumerate(((.30,.24,.23), (.91,.105,.48))):
        front = noise(rng, 1, .30)
        left, right = [], []
        for j in range(33):
            s = j/32
            u = start_u + .074*front(s)
            spread = breadth * (.28 + .72*math.sin(math.pi*s)**.7)
            left.append(at(s, u-spread))
            right.append(at(s, u+spread))
        deposit = gradient(defs, f"{name}-deposit-{i}", "linearGradient",
                           [(0,dense,0), (.35,dense,.42), (.72,dense,1), (1,dense,.18)],
                           x1=tip[0], y1=tip[1], x2=finish[0], y2=finish[1])
        ET.SubElement(painted, "path", d=path(left+right[::-1], True), fill=deposit,
                      opacity=f"{min(1,alpha*strength):.3f}")

    # A shallow wash dries across the grain of the stroke. Its inner film
    # grades into a narrow darker tide line at the same irregular boundary.
    for i, (start, across, end) in enumerate(((.44,.08,.72), (.79,.32,.98))):
        start += rng.uniform(-.08,.08)
        meniscus = noise(rng, 1, .40)
        front, back = [], []
        for j in range(25):
            t = j/24
            u = mix(across, end, t)
            s = start + .11*t + .022*meniscus(t)
            front.append(at(s,u))
            back.append(at(s-.115*math.sin(math.pi*t),u))
        a, b = at(start-.060,across), at(start+.09,end)
        glaze = gradient(defs, f"{name}-drying-{i}", "linearGradient",
                         [(0,base,0), (.42,dense,.08), (.79,dense,.38), (1,dense,.19)],
                         x1=a[0], y1=a[1], x2=b[0], y2=b[1])
        ET.SubElement(painted,"path",d=path(front+back[::-1],True),fill=glaze,
                      opacity=f"{min(1,strength*.76):.3f}")
