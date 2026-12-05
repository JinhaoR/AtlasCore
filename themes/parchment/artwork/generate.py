"""Generate the three transparent Parchment studies. Only the standard library is needed."""
import argparse
from pathlib import Path
from xml.etree import ElementTree as ET

import cartography
import compass


HERE = Path(__file__).resolve().parent
SEED = 1492


def save_svg(path, svg):
    ET.indent(svg,space="  ")
    path.write_bytes(ET.tostring(svg,encoding="utf-8") + b"\n")


def generate(folder, seed=SEED, roughness=1.0, pigment=1.0, *, compass_only=False):
    if not 0 <= roughness <= 2 or not 0 <= pigment <= 2:
        raise ValueError("Roughness and pigment must each be between 0 and 2.")
    folder.mkdir(parents=True,exist_ok=True)
    if not compass_only:
        save_svg(folder/"corner.svg",cartography.corner(seed,roughness))
        save_svg(folder/"bearings.svg",cartography.bearings(seed,roughness))
    save_svg(folder/"compass-pair.svg",compass.pair(seed,roughness,pigment))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,default=HERE/"generated")
    parser.add_argument("--seed",type=int,default=SEED)
    parser.add_argument("--compass-only",action="store_true",help="Write only the two painted points")
    parser.add_argument("--roughness",type=float,default=1,help="Pressure and drift multiplier, 0 to 2")
    parser.add_argument("--pigment",type=float,default=1,help="Wash contrast and lifted pigment, 0 to 2")
    args = parser.parse_args()
    generate(args.out,args.seed,args.roughness,args.pigment,compass_only=args.compass_only)
    print(f"Seed {args.seed}, roughness {args.roughness:g}, pigment {args.pigment:g}: {args.out}")
