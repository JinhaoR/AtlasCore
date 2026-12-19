# Oppenheimer

On Windows, double-click [Preview Atlas.cmd](<../../Preview Atlas.cmd>) in
the repository root to build the extension and open Oppenheimer Home in a
temporary Firefox profile. Close the preview window to discard the session.
See [setup](../../README.md#start-here-to-change-the-ui).

The development build and both previews centre Atlas over the search field.
For the [Home study and comparisons](layers/README.md), double-click
[Preview Layers.cmd](<Preview Layers.cmd>) here. Try camera, lighting and search
independently on the real Home with six sample pins. **B** compares your selection
with the original and **H** hides or restores the controls. Only this launcher stages
the study panel and presets.

The [particle-field player](orbital-gallery/particle-field/README.md)
turns once every 36 seconds of playback while tilting ±5° over a 32-second cycle.
Drag or use the arrow keys for unlimited full turns on either axis. Automatic motion
resumes from the released angle. Focus the orbital to pause with Space. Double-click
or press Home to reset the view and tilt phase. Reduced motion keeps the camera and particles
still. Only a WebGL failure or context loss displays the bundled fallback.
Home starts with the live Polar doublet and prepares later shapes in small
[pieces between frames](orbital-gallery/particle-field/README.md#how-the-grains-move-between-forms).

Appearance saves particle count, hold and morph times, and three palette colours
on this installation. [sequence.js](orbital-gallery/particle-field/sequence.js)
holds the shared defaults and full palette. [home.js](home.js) attaches the
player to Home. Its turn and tilt periods, framing, grain size, exposure and bloom are set at the top
of that file. [appearance.js](appearance.js) supplies the initial Home inks and
reads the user's saved colours.

[home.css](home.css) sets the 41/59 desktop split, grid row height and responsive
breakpoints. The shared Home pins fill three columns without divider lines and scroll vertically
after two rows. At 760 CSS pixels the controls stack above the orbital. At 420
pixels the pins use two columns and three rows. Home reserves these rows from
first paint, even with fewer pins. The live field and verified pins fade in
independently over 180 ms. The orbital fade starts on the frame after WebGL
initialization. Keyboard focus and reduced motion skip the fade.
[theme.css](theme.css) owns the shared near-black base, warm control surfaces
and interface colours.
[plot.svg](assets/plot.svg) adds the amber corner light and dotted lattice
on the other pages and popup and is the fallback on Home. Its 154 CSS px squares stay anchored
to the bottom centre as the viewport changes. The [adjustable study](background-preview/README.md)
lets you inspect the background on its own.

To check the built Home in a temporary offline Firefox profile, run this from
the repository root. The first command checks layout, scrolling, pin actions,
camera controls and fallback. The second delays each Home read independently
and checks positions and fades from the first frame, empty and populated grids, failed
reads and retry, reduced motion and disabled WebGL.

```powershell
python -B themes/Oppenheimer/check_home.py --addon extension/dist
python -B themes/Oppenheimer/check_startup.py --addon extension/dist
```

## Earlier studies

[Compare moving particles inside the first six-petal Luminous Field](orbital-gallery/six-petal/internal-particles/index.html). The original material is on the left. The right-hand view keeps its clear boundary while points move inside each petal.

The [static six-petal material comparison](orbital-gallery/six-petal/material/comparison.png)
shows the current surface beside the proposed luminous field. The
[earlier motion comparison](orbital-gallery/six-petal/index.html) shows the
translucent orbital alone, with moving points, and with short trails. The
[orbital sculpture gallery](orbital-gallery/index.html) contains the ten forms
and the [earlier field materials](orbital-gallery/material-comparison.mp4).

The [earlier shape playground](shape-study/README.md) explores superpositions.

Open the [earlier Home centerpiece](quantum/README.md) to rotate the live
quantum cloud. The [Home capture](quantum/home.webp) shows the artwork framed
by six site pins. The [comparison](quantum/evolution.webp) follows the toroidal
and axial candidates through one cycle from the same camera angle.

The [earlier compass studies](compass/README.md) compare four static SVG
directions on the original spinning wheel.
