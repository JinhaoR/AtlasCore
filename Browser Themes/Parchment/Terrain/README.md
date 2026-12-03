# Parchment terrain study

Open [the combined proof](terrain-preview.png) to review the placement on the existing coastlines. The tall western peaks descend toward a broadleaf valley. The smaller eastern spurs bend around a wooded saddle. The northwest plain is reserved for a settlement, the sea off the western range for the dragon, and the lower-right water for a sea creature or ship.

In the 2560 × 1440 Photoshop document, **Place Embedded** each SVG above the coastlines. Use the same artboard scale and center as the coastline layers. From bottom to top, the proof uses [water](terrain-water.svg), [mountains](terrain-mountains.svg) and [forests](terrain-forests.svg). Each SVG carries its own symbol definitions and can be moved independently.

To change an individual placement, edit the corresponding row near the top of [compose.py](compose.py). Coordinates give the symbol's center in full-canvas pixels from the upper left. The remaining values set its uniform scale and clockwise rotation. Run `python compose.py --preview` from this folder to regenerate the layers and the proof. The SVGs use the original vector paths. The optional PNG proof uses Pillow and the matching library PNGs, so fine antialiasing can differ slightly from Photoshop.
