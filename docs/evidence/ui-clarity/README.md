# Atlas UI clarity · Firefox development evidence

Firefox 162.0 headless on Windows, separate disposable profiles and 124 sites
in both comparison runs. Before uses the development runtime copied from `2dd93bc`.
After uses the updated build. The pairs below show the top of each page.
Dimensions are CSS pixels. The narrow window uses 200% page zoom.

| Theme | View | 1440 × 915 | 701 × 458 |
| --- | --- | --- | --- |
| Celestial | Sites · Categories | [Before](before-celestial-categories.png) · [After](after-celestial-categories.png) | [Before](before-celestial-categories-701.png) · [After](after-celestial-categories-701.png) |
| Celestial | Greylist · ready | [Before](before-celestial-ready.png) · [After](after-celestial-ready.png) | [Before](before-celestial-ready-701.png) · [After](after-celestial-ready-701.png) |
| Parchment | Sites · Categories | [Before](before-parchment-categories.png) · [After](after-parchment-categories.png) | [Before](before-parchment-categories-701.png) · [After](after-parchment-categories-701.png) |
| Parchment | Greylist · ready | [Before](before-parchment-ready.png) · [After](after-parchment-ready.png) | [Before](before-parchment-ready-701.png) · [After](after-parchment-ready-701.png) |
| Oppenheimer | Sites · Categories | [Before](before-oppenheimer-categories.png) · [After](after-oppenheimer-categories.png) | [Before](before-oppenheimer-categories-701.png) · [After](after-oppenheimer-categories-701.png) |
| Oppenheimer | Greylist · ready | [Before](before-oppenheimer-ready.png) · [After](after-oppenheimer-ready.png) | [Before](before-oppenheimer-ready-701.png) · [After](after-oppenheimer-ready-701.png) |

## Directory

All three themes gave the same measurements. At 701 × 458 the first category
moved from y = 410 to 264. Two entire tiles now fit where just 48 px of the
first row showed. At 1440 × 915 the first tile moved from y = 383 to 279 and
all 13 fit in both builds. Tiles stayed 100 px tall. The desktop All sites
list gained 98 px of visible height (509 → 607). The audit checks the top
Sites label, both local labels and clearance around the sort control.
A separate 122-site run gave the same first-row positions and list heights.
Opening all search results by keyboard focuses the labelled list with a
2 px outline. Tab reaches the first match. Category selection focuses the
visible category heading.

## Greylist and Journeys

The [waiting request before](before-waiting.png) and [after](after-waiting.png)
show when confirmation becomes available. The ready pairs show the confirmation
window and keyboard focus on Cancel request. [Active access before](before-active-access.png)
and [after](after-active-access.png) show expiry, Open site and End access.
Waiting and active use Oppenheimer at 1440 × 915. The real timer can vary by
a second between captures.

- A simulated failed cancellation reply before dispatch kept Cancel request
  enabled and focused. The request remained pending through the wait. An
  explicit cancellation at ready left no grant.
- A second local request reached ready without granting access. The same
  Cancel request button retained focus. Enter on Allow access created one
  grant. Enter on End access removed it. Focus returned to the Greylist
  heading when the focused row disappeared.
- A DOM observer on the atomic status region counted one update each for ready,
  active and ended, with none for intervening countdown ticks. Screen-reader
  speech remains unverified.
- The audit checks visible action text, timer placement and separation of
  the status and button rectangles, including ready and active at 320 px.
  The separate `reflow-ready` sample deliberately centers the action.

The Celestial [Journey before](before-journey-active.png) and
[after](after-journey-active.png) show the same synthetic login at 1280 × 1015.
**End Journey** committed the cancellation and removed intermediate access.
**Start again** returned to the root and began a fresh Journey.

## Shared controls

In the [production gallery](../../../extension/preview/README.md), compare
each action to a button of the same size and variant in **Controls**.

- In each theme, Allow access, Open site, Cancel request, End access and End
  Journey matched 21 computed properties at rest, hover, pointer down, Tab
  focus and busy (75 comparisons). Across 320, 480, 701, 760 and 1200 px,
  Access names, scopes, timers and controls cleared one another. Button
  centers passed hit tests. Preview save failure required explicit recovery.
- Nine ordinary, secondary, quiet and quiet destructive actions in Sites,
  dialogs and review matched at rest, hover, press and Tab focus (108
  comparisons). Eighteen disabled or busy checks passed. The two pending
  actions beside the title keep their existing 15 px, weight 600 type.
  Their paint, target height and focus match quiet buttons.
- In the extension the pressed primary used `--on-accent` on the border and
  `--accent` for the fill. Secondary and destructive actions kept their own
  borders and used `--selected` and `--cancel-hover`. Both navigation markers
  stayed 2 px. The menu item kept its borderless selected fill. Pressing a
  compass pin preserved its gradient and accent border with either motion
  preference. Oppenheimer pins kept the borderless orbital hover fill.

## Inspector

With source maps enabled, the [Rules link on Add site](controls-inspector.png)
opened [the original button rule](controls-source.png) at `controls.css:11`
from `foundation.css:235`. The toolbar link opened `site-directory.css:10` from
`style.css:886`. The [editing guide](../../ui-editing.md#trace-add-site-from-click-to-confirmation)
shows the two edits. Source checks verified all 31 CSS inputs. An in-memory
check of the release writer returned the plain joined CSS with no maps.

## Reproduce

After a [development build](../../ui-editing.md#run-and-inspect), run

```sh
python -B extension/scripts/firefox-e2e.py --ui-audit-only --addon-dir extension/dist
python -B extension/scripts/firefox-e2e.py --site-workflow-only --addon-dir extension/dist
python -B extension/scripts/firefox-e2e.py --journey-polish-only --addon-dir extension/dist
python -B extension/scripts/firefox_compact_home.py --greylist-controls-only --signed-baseline 0.2.8 --addon-dir extension/dist
python -B extension/scripts/firefox_compact_home.py --greylist-layout-only --signed-baseline 0.2.8 --addon-dir extension/dist
python -B extension/scripts/firefox_compact_home.py --theme-prototypes-only --signed-baseline 0.2.8 --addon-dir extension/dist
python -B themes/Oppenheimer/check_home.py --addon extension/dist
```

For the UI audit and Journey baselines, use a separate copy of the old
`extension/dist` and add `--visual-baseline`. The [audit](../../../extension/scripts/firefox_ui_audit.py)
writes viewport PNGs and `result.json` in the printed disposable directory.
The updated build passed 69 measured views. The sampled controls showed no
inner width clipping and no page had horizontal overflow in those captures.
