# Making backgrounds for Atlas

[Oppenheimer](Oppenheimer/README.md) uses [plot.svg](Oppenheimer/assets/plot.svg)
over the near-black base in `Oppenheimer/theme.css`. The dotted grid and amber
light are shared across pages and the popup. On Home the [granular grid](Oppenheimer/layers/README.md)
covers the fallback SVG. `Oppenheimer/home.css` positions it behind the pins
and orbital.

Parchment's [approved Home](parchment/artwork/studies/bordered-home/home.webp)
uses the original 2560 × 1440 Photoshop paper. The extension loads the finished
files from `parchment/assets/`. The paper fills each page and the survey border
fits its edges. Home adds the painted compass and stationary bearings. At
1000 CSS px wide or less, Home shows the compass on paper alone. All Sites,
Greylist & Journeys, Settings and the toolbar popup keep the paper and frame.
The [artwork index](parchment/artwork/README.md) links the editable studies.

## Optional background handoff for future artwork

For a future theme background, one repeatable workspace texture and one
Home-specific illustration can be supplied separately.

| File | Suggested artboard | What to draw |
| --- | --- | --- |
| `workspace.webp` | 512 × 512 px | A seamless, opaque tile that repeats horizontally and vertically. Aim for subtle variations around the page color. Try a 3 × 3 repeat and check the joins, especially behind small text. Plan to display one tile at 256 × 256 CSS px. |
| `home.webp` | 2560 × 1440 px, landscape | One centered illustration. Export with transparency where you want the workspace tile to show through. A flattened illustration also works if it includes its own background. |

Browser zoom counts toward the compact Home breakpoint.

## Where Home covers the artwork

Import [the transparent layout guide](home-layout-guide.svg) as the top layer of
a 2560 × 1440 document at its original size. Hide it before export. The boxes
map the current development layout from a 2560 × 1440 Firefox window at 140%
zoom onto a centered, cover-scaled image. Firefox's toolbars leave a measured
1835 × 971 CSS px for the page. Coordinates below are **artboard pixels** from
the top-left, rounded for drawing.

| Element | Approximate bounds on the artboard |
| --- | --- |
| Navigation | Keep the upper right quiet, especially x 1510–2340, y 75–145. |
| Atlas wordmark | Centered around x 1280, y 265. |
| Search field | x 665–1895, y 330–400. Opening search covers more of the center below the field. |
| Compass and orbiting pins | x 840–1720, y 440–1320. Keep this whole square quiet, including the empty spaces between pins. Labels can extend beyond it. |

For the easiest composition, put your main illustrations in the **left and right
thirds**, especially around x 350–650 and x 1910–2210 at mid-height. Use soft
texture or open space in the middle. Let expendable lines or shading reach the
edges. The illustration fills the page with a centered crop, so a wide, short
window can lose the top and bottom, and a taller window can lose both sides.
Keep borders and small signatures away from the trim if they must stay visible.

The guide represents one view. At 1920 × 1080 and 100% zoom, for example, the
measured compass occupies 655 × 655 CSS px within a 1920 × 995 page. Search can
open a panel up to 440 CSS px tall, and notices can move the compass down.
Draw the wheel, pins, search field and title only on your guide layer if you need
them for composition. Firefox supplies them in the finished page. See the actual
[Parchment](../docs/screenshots/home-parchment.png) and
[Celestial](../docs/screenshots/home-celestial.png) screenshots.

## Folder handoff

```text
themes/
  parchment/
    theme.css
    paper-texture-background.psd
    artwork/             Editable studies and previews
    assets/
      paper.webp
      border.svg
      rose.svg
      bearings.svg
      mark.svg
  celestial/
    theme.css
    assets/              Instrument, orbit and brand mark
  shared/                Common fonts and licenses
  ARTWORK.md             Artist credits and licences
```

Place just your finished exports beside that theme's existing compass SVGs.
Keep your layered working file wherever you normally create art. Add any credit
or licence in `ARTWORK.md`. Those two exports and the theme name are enough
for handoff. Mention any feature that should take priority when cropping.

For integration, use the existing background properties in the theme's
`theme.css`. A future tiled variant could use these values

```css
--page-background: url("themes/parchment/workspace.webp") center / 256px 256px repeat, #f7eed7;
--page-workspace-background: var(--page-background);
--page-home-background: url("themes/parchment/home.webp") center / cover no-repeat, var(--page-background);
```

The build copies the theme's `assets/` to the Firefox bundle. Use the built URL
shown above. Build with `npm.cmd --prefix extension run build` and preview in
Settings → Appearance using an isolated temporary install. Include the new assets
in the runtime inventory when preparing the next release. See the
[theme contract](../docs/themes.md).
