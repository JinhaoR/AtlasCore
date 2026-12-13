# Two edits in the production Sites page

Firefox 162.0, Windows, Celestial, default zoom, 1280 × 1015 content pixels.
Each run installed a disposable copy of unpacked development 0.4.3
(`atlas-development@atlas.invalid`) in a fresh headless profile. The
[measurements](edits.json) include hashes of the restored stylesheets and
external maps. The release package excludes these development maps.

After `npm --prefix extension run build`, the trial used the mapped source
files and the CSS writer from `extension/build.mjs` inside the copy. The two
source files matched the working tree byte for byte. Each change started
from the original source. Both were undone and all four generated files
matched the initial SHA-256 values after rebuilding.

| Independent edit | Measured change | Checked boundaries |
|---|---|---|
| In `components/controls.css`, change the resting `:where(button)` background from `--surface` to `--surface-disabled` | Add site and the editor’s Close both changed from `#102735` to `#192a38` | Enabled Add to changes stayed `#d7ba7e`. Sites navigation stayed transparent. Toolbar margin stayed 12 px. |
| In `pages/sites/site-directory.css`, change the vertical `.sites-toolbar` margin from `--space-3` to `--space-5` | The toolbar’s top margin went from 12 to 24 px | The directory view switch kept its 8 px gap. All four sampled button backgrounds stayed unchanged. |

On the restored copy, Firefox Inspector’s Rules view linked Add site to
[`controls.css:19`](controls-inspector.png) and the toolbar to
`site-directory.css:10`. Clicking each source link opened Style Editor
at the corresponding selector. The [toolbar capture](site-directory-source.png)
shows the selected line. The probe checked the original path, cursor line
and text on each click. All sampled styles returned to their initial values.
The trial profiles and runtime copies were removed.
