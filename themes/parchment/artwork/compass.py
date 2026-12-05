"""Use two faces of the existing Aguiar rose, keeping its drawing order and pivot."""
from copy import deepcopy
from pathlib import Path
import re
from xml.etree import ElementTree as ET

from generators.curves import drift, sample
from generators.ink import stroke
from generators.pigment import wash
from generators.variation import stream


ORIGINAL = Path(__file__).resolve().parents[1] / "assets" / "rose.svg"
SVG = "{http://www.w3.org/2000/svg}"
ET.register_namespace("", SVG[1:-1])
POINTS = (("blue", (300,83), "#254e65"), ("ochre", (332.53,221.47), "#b79a58"))
CREAM = "#f2e4c4"


def original_faces(rose, tip, color):
    pair = {}
    for node in rose.findall(SVG+"path"):
        d = node.get("d", "")
        if node.get("fill") not in (color, CREAM) or any(c in d for c in "CQ"):
            continue
        values = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?",d)]
        if len(values) == 6 and tuple(values[4:]) == tip:
            pair[node.get("fill")] = (node,[tuple(values[i:i+2]) for i in (0,2,4)])
    if set(pair) != {color, CREAM} or pair[color][1][0] != pair[CREAM][1][0]:
        raise ValueError(f"The original two facets at {tip} have changed. Check the source drawing.")
    return pair[color], pair[CREAM]


def one_point(group, triangles, color, name, seed, roughness, pigment):
    edges = {}
    def edge(a,b):
        key = tuple(sorted((a,b)))
        if key not in edges:
            edges[key] = drift(sample(key,1.3),stream(seed,f"{name}/{key}"),.53*roughness,14)
        return edges[key] if key[0] == a else edges[key][::-1]

    for side,(vertices,hue) in enumerate(zip(triangles,(color,CREAM))):
        root, shoulder, tip = vertices
        outline = edge(root,shoulder)[:-1] + edge(shoulder,tip)[:-1] + edge(tip,root)[:-1]
        face = ET.SubElement(group,"g",id=f"{name}-face-{side}")
        wash(face, f"{name}-{side}",outline,root,shoulder,tip,hue,
             stream(seed,f"{name}-wash-{side}"),pigment if side == 0 else .60*pigment)
    lines = ET.SubElement(group,"g",id=name+"-keylines")
    for i,points in enumerate(edges.values()):
        stroke(lines,points,stream(seed,f"{name}-edge-{i}"),color="#4d4230",width=.95,
               opacity=.94,pressure=.30*roughness,wobble=0,wavelength=13,taper=(.9,1.3))


def pair(seed, roughness, pigment):
    rose = ET.parse(ORIGINAL).getroot()
    svg = ET.Element("svg", xmlns=SVG[1:-1], viewBox=rose.attrib["viewBox"], fill="none")
    for name,tip,color in POINTS:
        colored,light = original_faces(rose,tip,color)
        group = ET.SubElement(svg,"g",id=name+"-point")
        one_point(group,(colored[1],light[1]),color,name,seed,roughness,pigment)
    return svg


def mount_pair(rose, specimen):
    """Replace the original facets only in a disposable copy of the full rose."""
    for name,tip,color in POINTS:
        colored,light = original_faces(rose,tip,color)
        index = list(rose).index(colored[0])
        rose.remove(colored[0])
        rose.remove(light[0])
        if name == "blue":
            # The stock outer blue point has a hairline highlight above its two faces.
            highlight = rose.find(f"{SVG}path[@d='M286.14,141.61L300.00,91.00']")
            if highlight is None:
                raise ValueError("Check the original north-point highlight before mounting the proof.")
            rose.remove(highlight)
        study = specimen.find(f"{SVG}g[@id='{name}-point']")
        if study is None:
            raise ValueError(f"Missing generated point: {name}")
        rose.insert(index,deepcopy(study))
