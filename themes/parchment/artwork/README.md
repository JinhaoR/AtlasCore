# Parchment ink study

The upper-left corner and two compass points are the artwork samples. On the wheel, look for the long blue point at north and the short ochre point immediately clockwise of north on the inner star. The original drawing supplies the surrounding rose and its hub. A separate set of fine bearings gives the eye a stationary reference during a turn.

![Native-size corner and stock versus painted compass points, with enlarged pigment details](proof/actual-size.png)

Open the native Firefox captures at [1920 × 1080](proof/home-1920x1080.png), [2560 × 1440](proof/home-2560x1440.png) or [2160 × 1350](proof/home-2160x1350.png). These are content viewport pixels at 100% zoom. [Watch the wheel turn](proof/compass-spin.webp) to see the paint travel with it while the letters stay upright. The clip plays back 49 native captures from a pointer drag, with a pause at the starting position.

## Editable layers

| Layer | Artwork and registration |
| --- | --- |
| [Corner](generated/corner.svg) | A transparent 2560 × 1440 sheet. The frame and four contours are named groups. Each contour follows the same hand-drawn hillside. The distance between neighboring contours widens and narrows along the slope. |
| [Compass points](generated/compass-pair.svg) | A transparent 600 × 600 sheet centered at (300, 300). The blue and ochre points have their own groups. Each contains two washes and its ink outlines. Place it at the same size and center as the [existing rose](../assets/rose.svg). |
| [Stationary bearings](generated/bearings.svg) | A separate 600 × 600 sheet for the compass assembly. It carries the interrupted arcs, crosshair and cardinal letters. In Home, the assembly is larger than the rose inside it. |

Photoshop can place the SVGs as separate Smart Objects with **File → Place Embedded**. For the Home document, use the [layout guide](../../home-layout-guide.svg) to locate the live interface. The SVGs contain transparent areas for your paper. The proof uses the existing flat Parchment background.

## Regenerate and try it

From the repository root, using Python and an existing Atlas development build:

```powershell
python -B themes/parchment/artwork/generate.py
python -B themes/parchment/artwork/preview.py --interactive
```

The second command opens the real Home in a temporary offline Firefox profile. Spin the wheel or resize the window. Press Enter in the terminal to close the preview. The tool copies the development extension into a temporary directory, substitutes the two points in their original drawing order, and assigns the corner and bearings to the existing theme properties. It removes the temporary profile and extension copy on exit. The six pins are local fixtures and use Atlas’s fallback marks.

Run `preview.py` without `--interactive` to recreate the PNGs and animated WebP. Pillow is used only for those captures and crops. The SVG generator uses the Python standard library. To compare a variation, pass a separate directory to `generate.py --out` and the same directory to `preview.py --generated`. Pass `--out` to the preview command for a separate set of captures.

## What to adjust

| Setting | Published proof |
| --- | --- |
| Seed | `1492`. Each named feature gets its own random stream. |
| Ink | `--roughness 1`. Border and side ink use `#785737`. The four contour widths are 1.90, 1.40, 1.55 and 1.25 units before pressure variation. Nominal gaps are 16, 21 and 30 units. |
| Compass | `--pigment 1`. The blue starts at `#254e65` and the ochre at `#b79a58`. The 0.95-unit keyline varies by up to 30%. Edge drift tapers to zero at the original joins. |

Both strength controls accept 0–2. Edit the coastline anchors and border ornaments in [cartography.py](cartography.py). [compass.py](compass.py) locates the actual facets in the original rose. The [reusable generators](generators/) handle smooth seeded variation, curve sampling, related contours, ink outlines, gradients and pigment. The washes use a darker edge, broad transparent deposits and small masked skips that let the surface underneath show through.

Firefox loads static SVG in the temporary preview. Search, navigation, pins and the drag handle come from Atlas. The only raster files here are the review captures. The [original rose credit](../../ARTWORK.md#parchment) applies to the adapted point geometry.
