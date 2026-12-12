# Oppenheimer

Preview the real Home in a temporary Firefox profile. From the repository root run

```powershell
npm.cmd --prefix extension run build
.\extension\node_modules\.bin\web-ext.cmd run --source-dir .\extension\dist --start-url about:newtab
```

Complete first-run setup, choose **Settings → Appearance → Oppenheimer**, then
open **Home**. Home uses the [particle-field player](orbital-gallery/particle-field/README.md).
Drag the orbital or focus it and use the arrow keys. Double-click or press Home
to reset the view. Space pauses motion.

Appearance saves particle count, hold and morph times, and three palette colours
on this installation. [sequence.js](orbital-gallery/particle-field/sequence.js)
holds the shared defaults and full palette. [home.js](home.js) attaches the
player to Home. Its framing, grain size, exposure and bloom are set at the top
of that file. [appearance.js](appearance.js) supplies the initial Home inks and
reads the user's saved colours.

[home.css](home.css) sets the 41/59 desktop split, grid row height and responsive
breakpoints. The shared Home pin buttons fill three columns and scroll vertically
after two rows. At 760 CSS pixels the controls stack above the orbital. At 420
pixels the pins use two columns and three rows. [theme.css](theme.css) owns
the navy background, edge tracks and interface colours.

To check the built Home in a temporary offline Firefox profile, run this from
the repository root. The command captures desktop, short laptop, narrow and scrolled views
with sample pins and locally cached Atlas icons.

```powershell
python themes/Oppenheimer/check_home.py --screenshot docs/screenshots/home-oppenheimer.png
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
