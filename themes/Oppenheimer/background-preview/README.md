# Oppenheimer dotted-grid study

This standalone study is the reference for Oppenheimer’s background. The
extension uses [plot.svg](../assets/plot.svg) over the base colour in
[theme.css](../theme.css). The sliders only affect this study. To change
the extension, update the static artwork and compare it with the study at
the same window size.

Open [index.html](index.html) directly in Firefox. All files are local.
No install, build or server is needed.

## Review

Open **Adjust background** in the top right. Use the sliders or focus one
and press the arrow keys. **Reset** restores the starting values.
**H** hides or shows the entire panel. **Esc** returns to the collapsed
panel. Open [index.html#clean](index.html#clean) to start with the controls
hidden. Changes last only until reload.

Clean Firefox captures at the default settings

- [997 × 446, matching the reference dimensions](background-997x446.png)
- [800 × 540](background-800x540.png)
- [1440 × 900](background-1440x900.png)
- [1920 × 1080](background-1920x1080.png)

## Tune the starting values

Edit `BACKGROUND_DEFAULTS` at the top of [background.js](background.js)
and reload the page.

| Setting | Default | Effect |
| --- | ---: | --- |
| `cell` | 154 px | Square side. Use multiples of 11 from 99 to 253 so each interval is a whole CSS pixel count. |
| `dots` | 11% | Opacity of the ordinary edge dots. |
| `junctions` | 19% | Opacity of each larger intersection and its halo. |
| `glow` | 31% | Strength of the diffuse amber light below the grid. |
| `fade` | 100% | Height of the bottom-anchored visibility mask relative to the window. Increase to reveal more grid toward the top. |

[background.css](background.css) supplies the near-black base, two soft
corner lights, a broad lower glow and the grid mask. The repeating SVG in
`createPlotSurface` uses a cross with one junction at its centre. Both rows
skip that point. Each edge has 11 equal intervals, giving 14 px spacing at
the default size. The tile boundaries fall between dots. Resizing changes
how many cells fit while preserving their dimensions.

The renderer uses only `background.js`, `background.css` and an empty
`.plot-surface` element. [preview.js](preview.js) and [preview.css](preview.css)
handle the adjustment panel separately.

## Checks

Inspected the local file offline in headless Firefox 162.0 on Windows at
100% zoom. Checked horizontal and vertical spacing across tile seams,
empty interiors, brighter junctions, resizing, each slider, keyboard and
pointer controls, and the clean view. Reset reproduced the default capture
pixel for pixel. The faintest dots may look different on a physical display.
