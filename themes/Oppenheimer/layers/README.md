# Oppenheimer Home artwork

Double-click [Preview Atlas.cmd](<../../../Preview Atlas.cmd>) for the ordinary
development build. [Preview Layers.cmd](<../Preview Layers.cmd>) opens that Home
with six sample pins and an adjustment panel in an offline temporary Firefox
profile. Both launchers rebuild the extension. Closing the window discards
the preview session.

[Desktop at 1440 × 900](../../../docs/screenshots/oppenheimer-centered.png) ·
[Smaller window at 1060 × 680](../../../docs/screenshots/oppenheimer-centered-small.png) ·
[Earlier wave study](captures/material/desktop-both.png)

## Adjust the material

Open **Adjust grid** at the bottom right. Uncheck **Show grid** to see
the fallback SVG. **H** hides or restores the panel outside text fields
and menus. **Reset** restores the starting values. To keep adjustments,
edit `settings` in [dotted-grid.js](dotted-grid.js) and relaunch.

- **Grain size** and **Density** set the size and number of deposits.
  **Contrast** controls how strongly they stand out. **Variation** changes
  local differences in exposure.
- **Core light** adjusts the central mark. **Halo** sets the strength of the
  nearby light separately. Only **Halo extent** changes its radius at a given
  scale. Try zero Halo with Core light at 100% to see the exposed line alone.
- **Opacity** fades the whole layer. **Across** and **Down** move it in CSS
  pixels. **Scale** changes the drawing size. On Grid these three geometry
  controls move and resize the lattice while the surface still covers Home.

## Source owners

- [dotted-grid.js](dotted-grid.js) keeps the 154 px squares, 14 px pitch,
  bottom-centre anchor and corner light of the [original grid](../background-preview/README.md).
  Its grain uses a seamless 448 CSS px tile. The lattice and corner lighting
  span the viewport. The radial fade in [theme.css](../theme.css) follows
  `#orbital-center` even when the orbital moves below the pins.
- [home-art.js](home-art.js) draws the grid on an inert canvas and redraws only
  on a size or settings change. [deposition.js](deposition.js) supplies the
  drawing helpers. Only Preview Layers loads [the controls](preview.js).
- The [particle tracks](upper-particle-tracks.js) and [wave study](lower-wavefunction.js)
  remain editable for future designs. Neither loads in Home or either preview.
  The wave represents Re ψ(x) for a Gaussian wavepacket.

## Reproduce

Use the [Atlas build setup](../../../extension/README.md#build-and-load)
and Python 3 with Pillow. After a build, run either command from the repository
root. The second saves both window sizes and a magnified view of the grid. It uses reduced motion for a consistent pose.

```powershell
python -B themes/Oppenheimer/preview_layers.py
python -B themes/Oppenheimer/preview_layers.py --capture .tools/layers-review
```
