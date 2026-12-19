# Oppenheimer Home study

In File Explorer, open `themes\Oppenheimer` and double-click
[Preview Layers.cmd](<../Preview Layers.cmd>). It rebuilds Atlas and opens the real
Home with six sample pins in a temporary offline Firefox profile. Close the window
to discard the session. [Preview Atlas.cmd](<../../../Preview Atlas.cmd>) in the
repository root still opens the ordinary build.

## Try it

Open **Home study** at bottom left if it starts collapsed. The opening mix is
**Dual · 36 s**, **Subtle** and **Precision instrument**. Each selector changes one
thing. The grid stays at its current settings throughout a comparison.

- **B** shows the original 96-second yaw, Current light and Current search.
  Press it again to restore your mix. Changing a selector while viewing the
  original starts a new mix from that baseline.
- **H** hides or restores the panel. B still works in clean view. Both keys
  type normally in search. Click outside the field to use the shortcuts.
- Use **Pause** or focus the orbital and press **Space**. Compare light treatments
  in the same frame. Drag or use arrow keys to rotate. **Home** or a double-click
  resets the camera and its idle phase. Reduced motion keeps playback still.
- Try typing `github`, then use the arrow keys and **Escape** in the real search
  field. All four treatments keep its original dimensions and results.

[Open the offline comparison page](captures/home-study/index.html) in Firefox
for the full-page pairs and [22-second motion comparison](captures/home-study/motion.mp4).
Choose a group, then click a view or use the arrow keys outside the menu.
The stills share the same starting pose. The mid-morph group uses 20 seconds
into the sequence, halfway from Four petals to Axial crown.

The clip compares the three cameras with Subtle light and the three lights
with Two axes. Each frame uses the same Firefox WebGL particle buffer for
all three views. It shows the field on the theme base colour at 24 fps with
two 1/48-second simulation steps per frame, cutting between selected passages.
Use the full-size PNGs or the live preview to inspect individual dots.
The separate motion check below runs the normal animation clock.

In Firefox 162.0.1, the initial doublet, the 20-second morph and the
30-second petal overlap all stayed within 0.7% of Current's mean image
luma on Subtle. At the opening pose, pixels with luma of at least 180
increased from 231 to 328, compared with 560 on Incandescent. These are
8-bit screenshot measurements over the same 748 × 748 region at (627, 121)
on the 1440 × 900 page, including its background. They describe the sampled
frames only. The comparison page includes the opening and mid-morph sets.

## What changes

[preview.js](preview.js) sets up the disposable controls before
[home.js](../home.js) attaches the existing [player](../orbital-gallery/particle-field/player.js).
The regular Home and **Dual · 36 s** use the same camera. It combines a
36-second revolution with a ±5° elevation cycle lasting 32 seconds. Yaw · 96 s
and Yaw · 48 s keep elevation fixed for comparison. Drag or use arrows to turn
through either pole as many times as you like. Dragging freezes the automatic
camera while the particles flow. Tilt resumes from the released angle.

The [point shader](../orbital-gallery/particle-field/renderer.js) hashes each
grain's ID into dim, luminous and highlight bands, roughly 75%, 23% and 2%.
Local density attenuates contrast at the edges. The three strengths are
0, 0.58 and 1. Grain scale stays at 0.72, exposure at 2.05 and bloom at 0.065.
[home.css](../home.css) scopes the optional search treatments to the Home form.
Only the preview sets its `data-treatment` attribute. There is no saved preference.

For review, the extra pitch reveals more of the spindle's central opening.
The faster turn separates the petals within a single hold. Subtle keeps
blue and copper distinct where the petals overlap. Incandescent makes the
brightest grains more conspicuous. The precision field has a clear hit area
without repeating the pill shape. Lighting and search remain preview choices.

## Adjust the material

Open **Adjust grid** within Home study. Uncheck **Show grid** to see
the fallback SVG. **Reset grid** restores the starting values. To keep adjustments,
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
and Python 3 with Pillow. From the repository root, build once and run
the desired command.

```powershell
npm.cmd --prefix extension run build
python -B themes/Oppenheimer/preview_layers.py
python -B themes/Oppenheimer/preview_layers.py --capture .tools/layers-review
python -B themes/Oppenheimer/check_study.py .tools/layers-motion
python -B themes/Oppenheimer/check_home.py --addon extension/dist
```

- `--capture` uses reduced motion for matched full-page pairs at 1440 × 900,
  1060 × 680 and 540 × 1080, the search and lighting variants and a grid detail.
  The original images retain the `-grid` suffix. The study pairs use `-study`.
  This command produces opening stills only.
- [check_study.py](../check_study.py) checks controls and search including a
  scrollable 540 × 800 window. A separate motion-enabled session samples both
  axes over a full 42-second cycle, saves one frame per second and tests rates,
  drag, pause, resets and leaving Home. Use `--controls-only` for the first pass.
- [check_home.py](../check_home.py) independently verifies the ordinary Home
  including its 36-second turn, tilt, unrestricted rotation and WebGL fallback.
