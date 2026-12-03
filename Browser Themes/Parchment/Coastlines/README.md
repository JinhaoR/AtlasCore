# Parchment coastlines

Open [the placement preview](placement-preview.png) to see the three layers
together on ivory. Each SVG and its matching transparent PNG use a 2560 × 1440
canvas. In Photoshop, use **File → Place Embedded** for each SVG and align all
three artboards to the center of your 2560 × 1440 document at the same scale.
The preview shows where the shores should meet the canvas edges. Keep the layers
as separate Smart Objects to reposition or recolor them individually.

| Layer | Contents |
| --- | --- |
| [Left shore](coastline-left.svg) | The upper headland, narrow western inlets and lower point |
| [Right shore](coastline-right.svg) | The stepped eastern shore and broad southeastern bay |
| [Islands](coastline-islands.svg) | Five individually shaped islands and twelve smaller rocks from the sketch |

## Generate a variation

From this folder, run the following to write a variation into a new directory.
SVG generation requires only Python 3.10 or later. Add `--previews` to render
the three transparent PNGs and the ivory placement preview with Pillow.

```powershell
python generate.py --out variation --seed 1703 --roughness 0.8 --detail 3
```

The delivered version uses seed **1492**, roughness **1**, detail **4**, and
secondary shorelines. Running `python generate.py --previews` with those
defaults regenerates the files beside the script.

## Draw the large shapes, generate the small ones

The points at the top of [generate.py](generate.py) follow the shoreline in
[the original sketch](../coastline-sketch.png). Two rounds of corner cutting
soften those points into a continuous shore. The script then samples the line
every two artboard pixels and shifts it sideways in several directions using
smooth, seeded noise. Broad shifts bend bays and headlands. Shorter shifts add
nicks to the ink line. The strength varies along the shore so quiet stretches
alternate with rougher ones. Short, lighter strokes echo selected seaward bends.

- **Move a bay or cape** by editing `LEFT` or `RIGHT`. The anchors are on a
  half-size sketch, so moving a point 10 units shifts it about 20 artboard
  pixels. Edit `ISLANDS` for larger islands and `REEFS` for the small rocks.
- **Change the character** with `--seed`. Increase `--roughness` for deeper
  indentations or decrease it for calmer shores. Its range is 0–2.
- **Simplify the line** with `--detail 2` or `3`. The four available scales
  run from broad bends to fine grain. Small islands use smaller displacements.
- **Tune the ink** with `INK`, `PALE` and `STROKE` at the top of the script.
  Use `--no-shorelines` to export only the primary ink.
