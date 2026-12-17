# Parchment ink study

## Current Home artwork

The Firefox theme ships this composition from [assets](../assets/). The paper
is a full-size, quality-100 WebP export of the Photoshop composite. The survey
frame also appears on working pages and in the popup.

Open the [bordered Home preview](studies/bordered-home/home.webp) or the [before-and-after compass detail](studies/bordered-home/compass-comparison.webp). The [richer dry-brush compass](studies/bordered-home/saturated-brush.svg) sits on the [original Photoshop paper](../paper-texture-background.psd) inside the [survey border](studies/topographic-home/border.svg). Its four pigment swatches have higher saturation at their original hue and lightness. The open faces let the paper show through.

```powershell
python -B themes/parchment/artwork/paper_home.py --border-home
```

## Earlier topographic study

Open the [full Firefox preview with contours](studies/topographic-home/home.webp) or the [native-size northwest detail](studies/topographic-home/detail.webp). This study uses the [original paper-faces dry-brush compass](studies/paper-faces/brush.svg).

Place the [contours](studies/topographic-home/contours.svg) above the paper and the [survey border](studies/topographic-home/border.svg) above the contours. Both transparent sheets register to the full 2560 × 1440 canvas. The three landforms have separate named SVG groups. Narrow Home uses the paper alone behind its controls.

In [topography.py](topography.py), `LANDFORMS` sets the ridges, shoulders and hollows. `LEVELS` selects the heights to trace. Neighboring lines share the terrain, so a ridge can narrow to a saddle or close around a summit. Seeded pen pressure, taper and intermittent gaps control the impression of ink. The border has its own rules, graduations and corner marks.

```powershell
python -B themes/parchment/artwork/topography.py --preview
```

Omit `--preview` to regenerate just the two sheets. This offline artwork script uses NumPy and ContourPy. The native proof also uses Pillow, Firefox and the existing development build.

## Compass studies

Each folder in [studies](studies/) keeps its editable SVGs beside its previews.

| Study | Open first |
| --- | --- |
| [Paper faces](studies/paper-faces/) · dry brush selected for Home | [Three finishes on the earlier Home](studies/paper-faces/comparison.webp) |
| [Brown faces](studies/brown-faces/) · alternate palette | [Three finishes side by side](studies/brown-faces/comparison.webp) · [3× detail](studies/brown-faces/detail-3x.webp) |
| [Split spikes](studies/split-spikes/) · half, third and two-color trials | [Original and varied wash](studies/split-spikes/outer-spikes-1x.webp) |

The brown-face study keeps the original fold and painted side of all 32 points on the outer and inner stars. Blue uses `#1B384C`, green uses `#49663D`, and red uses `#A6512A`. Each opposite face takes one brown from `#655330`, `#9D7331`, `#6E4B12` and `#B69149`. Seed `1492` assigns the same brown to a given point across all three finishes. The open dial and lattice show the paper underneath.

Place [flat ink](studies/brown-faces/flat-ink.svg), [dry brush](studies/brown-faces/dry-brush.svg) or [refined wash](studies/brown-faces/refined-wash.svg) in Photoshop at 600 × 600. To regenerate this set, run the following command from the repository root. Add `--seed` followed by a number to try another arrangement, or `--svg-only` to skip the Firefox previews.

```powershell
python -B themes/parchment/artwork/spike_proof.py --study brown-faces
```

## Paint placement on the eight long points

Compare the saved wash with the [refined compass at 1×](studies/split-spikes/outer-spikes-1x.webp) and [three pairs of spikes at 3×](studies/split-spikes/outer-spikes-3x.webp). The [transparent SVG](studies/split-spikes/outer-spikes.svg) uses the original 600 × 600 artboard. Both proof sheets use the same crop of the Photoshop paper.

[The rose generator](whole_rose.py) shuffles four half-painted points, three one-third points and one two-color point. A separate seeded choice for each point sets the painted side and occasionally leaves a trace of earth or ochre on the paper. Each wash runs from the original base to the original tip. Seed `1492` puts the ochre and terracotta accent at northwest.

```powershell
python -B themes/parchment/artwork/spike_proof.py
```

Use `--seed` to try a different paint arrangement or `--svg-only` to export just the compass. The default command also draws the two compass proofs in a temporary Firefox profile.

## Three full wheels on the Photoshop paper

Open the full Home captures at **2560 × 1440** in [flat ink](studies/paper-faces/flat.webp), [dry brush](studies/paper-faces/brush.webp), or [refined wash](studies/paper-faces/wash.webp). The [side-by-side detail](studies/paper-faces/comparison.webp) shows the wheel in each version.

The preview displays the saved RGB composite from [paper-texture-background.psd](../paper-texture-background.psd) as a stationary page background. The unpainted halves of the compass points, the open bands and the hub let that paper show through. Masks stop hidden construction lines at the edges of the points and discs. The site pins retain their original faces.

The [three transparent roses](studies/paper-faces/) use the same 600 × 600 geometry. Flat ink uses the original solid pigments. Dry brush and refined wash transfer the colored side of their respective two-point studies to every colored facet. The small ornaments, colored rings and graduations sample the same pigment. All three are isolated previews.

```powershell
python -B themes/parchment/artwork/paper_home.py
python -B themes/parchment/artwork/paper_home.py --interactive wash
```

The first command recreates the SVGs and captures. For an interactive preview, choose `flat`, `brush` or `wash`.

## Two-point studies

The upper-left corner and two compass points are the artwork samples. On the wheel, look for the long blue point at north and the short ochre point immediately clockwise of north on the inner star. The original drawing supplies the surrounding rose and its hub. A separate set of fine bearings gives the eye a stationary reference during a turn.

## Compass material comparison

![Previous and refined compass points at Home size and directly rendered at three times that size](proof/compass-material.png)

The [previous pair](proof/previous-compass-pair.svg) and [refined pair](generated/compass-pair.svg) share the same 600 × 600 artboard. The previous proof used a cream return face and many short lifted marks. In the refinement, the brush carries the same pigment across both planes of a point with a more dilute wash on the return. A reusable luminance mask thins the film in connected regions. A little pigment collects along a drying edge. The ink sits above these washes in its own group.

The two SVGs are transparent. When mounting the refined north point on the rose, the preview reserves its footprint on the existing vellum so that the construction lines underneath finish at its outline. Each 3× crop in the comparison comes from a fresh SVG render in Firefox.

```powershell
python -B themes/parchment/artwork/generate.py --compass-only --seed 1492 --roughness 1 --pigment 1
python -B themes/parchment/artwork/preview.py --compare-compass
```

## Initial Home composition proof

![Native-size corner and stock versus painted compass points, with enlarged pigment details](proof/actual-size.png)

Open the native Firefox captures at [1920 × 1080](proof/home-1920x1080.png), [2560 × 1440](proof/home-2560x1440.png) or [2160 × 1350](proof/home-2160x1350.png). These are content viewport pixels at 100% zoom. [Watch the wheel turn](proof/compass-spin.webp) to see the paint travel with it while the letters stay upright. The clip plays back 49 native captures from a pointer drag, with a pause at the starting position.

## Editable layers

| Layer | Artwork and registration |
| --- | --- |
| [Corner](generated/corner.svg) | A transparent 2560 × 1440 sheet. The frame and four contours are named groups. Each contour follows the same hand-drawn hillside. The distance between neighboring contours widens and narrows along the slope. |
| [Compass points](generated/compass-pair.svg) | A transparent 600 × 600 sheet centered at (300, 300). The blue and ochre points have their own groups. Each contains two washes and its ink outlines. Place it at the same size and center as the [original rose](original-rose.svg). |
| [Stationary bearings](generated/bearings.svg) | A separate 600 × 600 sheet for the compass assembly. It carries the interrupted arcs and cardinal letters around a clear centre. In Home, the assembly is larger than the rose inside it. |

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
| Compass ink | `--roughness 1`. The 1.10-unit keyline varies by up to 36% with a 28-unit pressure wavelength. Edge drift is bounded to 0.42 units and vanishes at the original joins. More pressure also deposits denser ink. |
| Compass pigment | `--pigment 1`. The blue starts at `#254e65` and the ochre at `#b79a58`. Strength scales hue and density variation, edge retreat, lifts and deposits. In [pigment.py](generators/pigment.py), `dilution` controls the water load on each plane. The proof uses 0 on the charged side and 0.85 on the return. |

Both strength controls accept 0–2. Edit the coastline anchors and border ornaments in [cartography.py](cartography.py). [compass.py](compass.py) locates the actual facets in the original rose. The [reusable generators](generators/) handle smooth seeded variation, curve sampling, related contours, ink outlines, gradients and pigment. The washes use a darker edge, broad transparent deposits and small masked skips that let the surface underneath show through.

Firefox loads static SVG in the temporary preview. Search, navigation, pins and the drag handle come from Atlas. The only raster files here are the review captures. The [original rose credit](../../ARTWORK.md#parchment) applies to the adapted point geometry.
