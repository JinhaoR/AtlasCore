"""SVG gradients expressed in drawing units, shared by ink and pigment."""
from xml.etree import ElementTree as ET


def gradient(defs, name, kind, stops, **geometry):
    node = ET.SubElement(defs,kind,id=name,gradientUnits="userSpaceOnUse",
                         attrib={k:f"{v:.3f}" for k,v in geometry.items()})
    for position,color,alpha in stops:
        ET.SubElement(node,"stop",offset=f"{position:g}",
                      attrib={"stop-color":color,"stop-opacity":f"{alpha:.3f}"})
    return f"url(#{name})"
