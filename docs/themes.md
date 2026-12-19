# Bundled themes

Themes own their visual values and artwork. Oppenheimer also owns an interactive Home visual. Core owns policy and authorization;
Firefox owns shared DOM, layout, components, interaction, navigation and theme
preference application. The root [`themes/`](../themes/README.md) tree makes that
ownership explicit without changing runtime paths or appearance.

## Source and runtime map

| Repository source | Firefox runtime output |
| --- | --- |
| `extension/src/ui/components/{foundation,controls}.css` | `ui/foundation.css` (shared sizes, typography and native controls) |
| `themes/shared/fonts.css`, `fonts/` | `ui/fonts.css`, `ui/fonts/` (including licences and source hashes) |
| `themes/celestial/theme.css`, `assets/` | `ui/themes/celestial.css`, `ui/themes/celestial/` |
| `themes/parchment/theme.css`, `assets/` | `ui/themes/parchment.css`, `ui/themes/parchment/` |
| `themes/Oppenheimer/theme.css`, `assets/`, Home, layer and particle-field sources | `ui/themes/oppenheimer.css`, `ui/themes/oppenheimer/{plot.svg,still.webp,home.js}`; Home rules join `ui/style.css` |
| `themes/ARTWORK.md` | `ui/themes/ARTWORK.md` |

`extension/build.mjs` uses the existing closed IDs in `ui/theme/theme.ts`. It replaces
only the generated theme asset subtree on build, preventing retired assets from
lingering. HTML still links bundled styles before visual content, with the same
synchronous `theme-startup.js` entry. No runtime discovery, remote code, plugin
registry, component duplication or dependency is introduced.

The [UI ownership map](ui-map.md) locates each component's markup, behavior,
responsive rules and interaction states. `pages/popup/popup.css` owns
popup layout and consumes the same visual values/fonts. `ui/ui-text.ts` owns
selector labels and save/read failure copy. The six local font faces are shared
across themes and retain their original bytes/licences.

## Contract

The theme stylesheets supply the palettes and artwork. The shared foundation supplies common values. Main roles:

| Role | Properties |
| --- | --- |
| Page and text | `--page`, `--page-background`, `--ink`, `--muted`, `--link` |
| Surfaces and interaction | `--surface`, `--surface-disabled`, `--surface-quiet` (categories and Greylist summaries), `--hover`, `--selected`, `--accent`, `--accent-muted`, `--accent-hover`, `--on-accent`, `--focus` |
| Borders | `--border`, `--border-soft`, `--control-border`, `--border-width` |
| Semantic state | `--success*`, `--warning*`, `--error*`, `--unavailable*`; `--access-wait-*`, `--access-active-*`, `--cancel-*` |
| Type | `--font-title`, `--font-body`, `--font-mono`, `--font-search`, `--search-font-style`, `--search-font-weight`, `--text-*`, `--weight-*`, `--heading-*`, `--wordmark-spacing` |
| Shape/elevation | `--radius`, `--radius-card`, `--window-radius`, `--control-radius`, `--radius-panel`, `--radius-search`, `--backdrop`, `--popover-shadow`, `--floating-shadow`, `--category-shadow`, `--search-shadow`, `--search-surface` |
| Icons and pins | `--icon-surface`, `--icon-border`, `--pin-surface`, `--pin-ink`, `--pin-border`, `--pin-border-width`, `--pin-shadow` |
| Compass | `--compass-ring`, `--compass-ring-width`, `--compass-ring-dash`, `--compass-tick`, `--compass-tick-length`, `--compass-tick-dash`, `--compass-rose`, `--compass-rose-secondary`, `--compass-rose-outline`, `--compass-cardinal`, `--compass-font`, `--compass-weight`, `--compass-text-size`, `--compass-opacity` |
| Decoration | `--page-background` accepts a static background, with `--page-attachment` controlling its scroll treatment. Optional `--page-home-background` and `--page-workspace-background` use the existing body page identity for separate artwork composition. Narrow Home uses the quieter workspace treatment. `--compass-decoration` accepts a local static image/gradient behind the existing compass; `--compass-artwork` paints inside the existing rotating SVG box; `--brand-artwork` optionally replaces the brand image's visual content. None changes hit targets or layout. |

Shared components consume these values. Palette files use variable declarations
under `:root[data-theme="id"]`. Oppenheimer's scoped Home layout and appearance
controls live separately in `themes/Oppenheimer/home.css`. All definitions
ship with the extension. Stored values are a closed ID, never CSS or a resource URL.
There is no remote theme code, arbitrary user CSS, inheritance graph, event bus,
new dependency, timer or dynamic script loading.

App-owned: DOM, pin count/positions/hit targets, angle/physics, responsive sizes,
scroll regions, ordering/visibility, search/editor/dialog state, deadlines,
confirmation, error wording and disabled controls. Small fonts used in dense
special-purpose controls remain app-sized; the shared family still changes.
Preserve semantic words/icons as well as status colors. Verify contrast after any
palette/font change; the current tests are not accessibility certification.

Website favicons retain their provider colors and existing fetching lifecycle.
Compass pin faces keep the same opaque `--pin-surface` when hovered. Shared CSS
uses a border highlight and excludes backgrounds from pin transitions. Dragging
does not add an outline; keyboard focus indicators remain visible. Disabled
authority and temporary busy-state styling keep their existing meanings.
Home and the toolbar popup can substitute bundled artwork for the local
Atlas logo. The shared navigation contains only the four destinations.
Browser chrome, native popup dimensions
and the small indicator injected into websites are outside the control-page
contract. The content indicator remains self-contained so website CSS cannot
alter it. They are not alternate application layouts.

## Add a bundled theme

1. Keep each palette and its local artwork in its repository theme folder.
2. Use shared control and dialog sizes from the UI foundation. Theme styling
   supplies colors, materials, fonts and local artwork.
3. Theme IDs, the Appearance selector and the stylesheets linked in the control
   page and toolbar popup must agree. Build copies each selected theme folder.
4. Run build, theme/font/contrast tests and native switching/screenshots, including
   forms, Greylist states, popup, dirty editor, narrow windows, zoom and restart.
   Fonts/backgrounds must not clip controls or obscure status.
5. Include the new theme's source assets and version-specific runtime inventory
   in `scripts/release.mjs` when preparing an authorized release. Version 0.3.1
   packages both themes with a strict 39-file inventory; 0.2.8 and 0.3.0 retain
   their frozen 27-file inventories.

## Preference and failures

Settings → Appearance offers Parchment, Celestial and Oppenheimer. A fresh profile uses Celestial.
On read, the retired light-test choice maps to Parchment and the retired default
maps to Celestial. Reading a legacy choice never writes to the profile. For theme selection, only
`atlas-theme-v1` in extension-origin `localStorage` is written. The existing
`savePresentation` helper acknowledges writes or reconciles a thrown write.
On a failed or uncertain save, the selector and page keep the last verified
theme. The retry button names the unsaved choice. A native `storage` event rereads the latest
saved scalar across open control pages/popups. Last acknowledged write wins;
unsaved local selection is retained and explicitly retryable after another window
changes the saved value. Unrelated records and authority are never written.

Startup reads the preference once before visual content. Unknown/missing IDs use
Celestial; an unavailable read uses Celestial and exposes the read failure in
Appearance. Subsequent failed reads retain the last verified appearance. The
module updates only the root attribute and its selector/feedback. Oppenheimer Home
places the shared pins in a native scrolling grid without divider lines beside the orbital. The compass
themes retain their ring capacity and More button. The visible
orbital uses the same WebGL player as the standalone study. Home turns the
camera once per 36 seconds of playback and varies elevation by ±5° over a
32-second cycle. Dragging suspends both automatic axes while the particles flow.
Drag and arrow controls support repeated full turns on either axis. Home or
a double-click resets the view and tilt phase. Space pauses the camera and particles. Offscreen and
background views pause. Reduced motion keeps a static view, with a bundled still
available if WebGL is unavailable. Oppenheimer-specific settings use a separate
local presentation preference, `atlas-oppenheimer-v1`.
Listeners are removed on page hide. Theme selection survives a normal Firefox
restart and is included in a closed-profile backup; portable policy export and
Firefox bookmark sync do not carry it. Removing this key resets appearance only.

## Current visuals and background handoff

Celestial keeps its midnight blue palette, brass compass and orbit. Parchment
uses the artist's parchment paper and a survey border across its pages and
toolbar popup. Desktop Home adds the saturated dry-brush rose and stationary
bearings. The arcs and cardinal letters leave the centre clear so lines never
show through the rose. At widths of 1000 CSS px or less, Home keeps the paper and rose.

[Oppenheimer](../themes/Oppenheimer/theme.css) shares the near-black
`--page` (#0d0705), warm control surfaces and [dotted grid](../themes/Oppenheimer/assets/plot.svg)
across Home, Sites, Greylist & Journeys, Settings and the toolbar popup.
The grid stays fixed as pages scroll. Its lighting scales with the viewport
while the dots remain 14 CSS px apart. Home centres the Atlas wordmark over the search field
and draws a [granular grid](../themes/Oppenheimer/layers/README.md) over the fallback SVG. The
orbital's radial background softens the grain behind both its live and still
views. Only Preview Layers adds the adjustment controls.

The [theme folder guide](../themes/README.md) describes the source artwork,
shipped assets and background properties. The build copies the finished assets.

[ARTWORK.md](../themes/ARTWORK.md) retains credits only for artwork still used.
The font licences and source hashes stay in `themes/shared/fonts/`.

## Evidence and limits

[Firefox captures](screenshots/README.md) show the grid on Home and Sites.

### Oppenheimer Home startup and playback

In [delayed-read checks](../themes/Oppenheimer/check_startup.py) with six
pins, the 0.4.5 search field moved 99 CSS px at 1440 × 900. On a 390 × 860
stacked layout the orbital moved 240 px. Reserving the visible rows reduced
both movements to zero. Frame samples showed the pins and orbital fading into their final positions.
Reduced motion skipped both fades. The still image appeared only with WebGL
disabled. A failed read can still expand the page to show recovery controls.

In temporary copies of 0.4.5 and the development build on Windows Firefox
162.0.1 at 1440 × 900, the median time per orbital preparation callback fell
from 20 ms to 2 ms across three reloads. This spreads the work over more callbacks.
In a 24-second foreground run with 31 fixture pins the median of the longest
animation callback gaps overlapping each `GET_VIEW` reply and the next 10 ms
fell from 13 ms to 7 ms. With six pins in a 46-second headless run the median
was 7 ms in both builds. Both comparisons exclude the first two seconds.
These are JavaScript timings on one machine. Physical presentation and
performance in an everyday profile can differ.

### Earlier measurements

Before the corner tracks were removed, headless Firefox 162.0.1 on Windows
recorded the following startup times. The median time from reload to the
first animation callback after attaching the live orbital changed from 632 ms
to 417 ms in the development build and from 1,077 ms to 533 ms in Preview Layers.
Each median uses three reloads of an instrumented temporary copy with six fixture
pins at 1440 × 900, WebGL enabled and motion on. The original build used the
SVG alone and the earlier preview included the wave. One intermediate preview
run timed out waiting for the orbital. The final runs completed. This measures
local startup on one machine and excludes Firefox launch.

The earlier SVG background at 1440 × 900 in Firefox 162.0, measured with
page content hidden, matched the [study](../themes/Oppenheimer/background-preview/background-1440x900.png)
within two levels per 8-bit colour channel.

[Cleanup and validation](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/repository-cleanup.md) records this simplification.
The existing native theme harness checks switching, saved preferences, compass
interaction, theme backgrounds, narrow windows and restart. Historical artwork
screenshots were deliberately removed; they are not a current acceptance target.

Contrast tests cover selected pairs, not complete accessibility certification.
Native headless checks are not physical-display/FPS or screen-reader testing.
The historical intermittent INTERNAL_ERROR remains unresolved and outside this pass.
