# Atlas UI overhaul · Firefox development evidence

Work started on a clean `4f530fe` with Node 24.19.0 on Windows. The untouched
development tree built and passed 264 Core and 709 extension tests. Windows
sandbox traversal initially blocked esbuild. The same build passed with
ordinary filesystem access. No baseline test failures.

## Decisions and observed issues

The [design guide](../../ui-design.md) records the source-backed choices.
Keep native controls, feature folders, the existing Firefox adapter, one Vault
and one refresh loop. First exercise shared button treatments and Greylist,
then apply the rules to the other pages. Keep the existing seven Settings
tasks, gated launchers, sibling management menus, entry points and review
boundaries. Appearance also hosts orbital controls. Spare space on Home
protects the artwork and pin targets.

| Surface and reproduction | Observed impact and cause | Owner and remedy | Verification |
| --- | --- | --- | --- |
| Hover a site, Discard this edit or Request access | Explicit underline rules made commands resemble links. Button defaults, specialized faces and competing variants each painted hover differently. No separate universal glow reproduced. | `components/controls.css` owns native states. Use fill for actions, accent text for a launcher, a line for current navigation and a distinct focus ring. | Firefox computed hover styles, menu focus and gallery. Discard changed from underline to destructive fill. |
| Find row management without hovering | A reserved 32 × 32 ellipsis had opacity zero. | `components/action-menu/` keeps a visible named button and positions one shared popover. | Opacity 1 at rest. Keyboard open, arrows, Escape and hit test after return. |
| Home and Sites suggestions | Tab out left suggestions covering the next task. Up from the Sites input skipped the last result. The first dismissal fix hid the icon picker’s opener. | Home keeps focus in the combobox. `site-directory.ts` moves focus among real buttons, including the menu, then dismisses on exit. | Native Up, Tab, Escape, menu and picker return, and query retention. |
| Browse 124 sites, then resize | Desktop main grew to 3,822 px of content. Intermediate flex containers did not constrain the list. At 701 px the brand crowded the navigation into three lines. | `app/` and `pages/sites/` give the list a bounded desktop pane, let navigation wrap as a group and reserve wider category labels. | Desktop main now 832 px content in 832 px. List scrolls 3,537 px in 509 px. Check 421, 701 and 801 px too. |
| Greylist ready at 320 px, long hostname in Add site | The action group forced 25 px horizontal overflow. An unbroken domain ran past the dialog even with no page overflow. | `access.css` wraps actions. Shared label/help rules and `site-editor.css` allow long text to wrap. Hide an identical second hostname. | Before and after below. Native audit checks inner clipping separately from document overflow. |
| Empty access, filtered directory, Diagnostics, Vault | Generic empty lines, empty table headings or missing next steps obscured the difference between no data and no verified response. | Local renderers and `app/data-view.ts` distinguish loading, empty, no match and unavailable data. | Native empty and no-match views. Fixture tests cover failed read, recovery with identical data and retained search. |
| Draft and bookmark saves | A failed draft save could leave reassuring close copy. Bookmark comparisons and saves needed explicit in-flight locks and a stable focus destination. | Site editor reports unsaved work. Bookmark owners guard repeated actions, label fields and return focus. | Simulated failures, retry, preserved inputs, dialog tests and real Firefox connection/restart. |
| Parchment on selected surfaces | Calculated token contrast was 4.45∶1 for muted text and 2.83∶1 for a control border. | Darken only Parchment's `--muted` and `--control-border`. | New ratios 4.81∶1 and 3.15∶1. Contrast tests cover all three palettes, excluding artwork composites. |
| Issues caught during migration | A saved offset put the Vault heading offscreen at 320 px. A viewport-relative popup could stay 16 px wide during Firefox sizing. | `main.ts` reveals the still-focused heading after restoration. `popup.css` supplies intrinsic width. | Visible heading and Settings return. Real popups measured 360 px in all themes. |

Source review also found that the skip link targeted the fragment used for
routing. Its click now focuses main without replacing the active route.
The native check activates it with Enter on All sites. A parser-time CSS rule
keeps Home hidden during direct entry into other routes while the main script
loads. No first-paint timing improvement is claimed.

## Matched captures

Fresh curated catalog, Firefox 162.0 headless, disposable profiles. Home and
directory use real extension data. The ready request uses a local test host.
The editor uses two 63-character labels and an example domain. The viewport
is measured in CSS pixels. Narrow runs use 200% page zoom. Compare layout
and interactions, allowing for different site icon fetch times and countdowns.

| Same task and viewport | Baseline | Updated |
| --- | --- | --- |
| Parchment · first site hovered · 1440 × 915 | [Before](before-parchment-sites.png) | [After](after-parchment-sites.png) |
| Celestial · empty Greylist and Journeys · 1440 × 915 | [Before](before-celestial-access.png) | [After](after-celestial-access.png) |
| Oppenheimer · category navigation · 701 × 458 | [Before](before-sites-701.png) | [After](after-sites-701.png) |
| Oppenheimer · ready to allow · 320 × 458 | [Before](before-reflow-ready.png) | [After](after-reflow-ready.png) |
| Oppenheimer · long address · 320 × 458 | [Before](before-reflow-host.png) | [After](after-reflow-host.png) |

## Verification matrix

Run the [development build](../../ui-editing.md#run-and-inspect) once per
revision. For native checks use `python -B extension/scripts/firefox-e2e.py`
with the indicated option and `--addon-dir extension/dist`. The
[audit](../../../extension/scripts/firefox_ui_audit.py) writes PNGs and a
measurement summary in the printed disposable directory. For a comparison,
point the same harness at a separate copy of the baseline development runtime
and add `--visual-baseline`. That mode records the old behavior without applying
the new pass criteria.

| Risk | Coverage and result |
| --- | --- |
| Native layout, keyboard and actions | `--ui-audit-only` passed 58 measured views. All three themes at desktop across Home, Access, directory, menus, all Settings panels including Vault and actual toolbar popups. Zero document overflow and no flagged clipped controls in final samples. Five enabled popup targets per theme met 24 px. Selected focus and forced-colors menu focus had visible 2 px outlines. Reduced-motion mode removed button transitions. |
| Reflow and errors | Same audit at 200% included narrow navigation, search, validation, long address/scope, expanded name and category, review, Settings, Vault and a real request and wait. A synthetic failed cancellation reply before dispatch preserved the pending request. Explicit cancellation after ready succeeded without granting access. |
| Policy and persistence | `--site-workflow-only` passed three additions in one batch, opening another site, unfinished work across reload, history, picker and menu focus, hover in three themes, actual waiting, explicit confirmation and cancellation. `--settings-only` passed exact timing review, bookmark connection and shortcuts, diagnostics export/clear, keyboard and Firefox restart. |
| Compass motion and art | `python -B extension/scripts/firefox_compact_home.py --theme-prototypes-only --signed-baseline 0.2.8` passed Celestial and Parchment pin targeting, keyboard focus, normal and reduced-motion pointer feedback, theme artwork and first frame after restart in a separate profile. |
| Oppenheimer Home | `python -B themes/Oppenheimer/check_home.py --addon extension/dist` passed empty, six and nine pins, keyboard overflow, gated launch, camera, animation, pause, reduced motion, theme changes and WebGL-disabled fallback. Measured 1484 × 937, 1264 × 639 and 376 × 621. |
| Website boundary | `--ui-stability-indicator-only` passed 60 seconds on a local Journey. The shadow host and label stayed stable and the fixed deadline held. |
| Gallery | [Preview](../../../extension/preview/README.md) passed 48 Firefox combinations across four sections, three themes and 1200/760/480/320 px. Checked keyboard, menu, icon picker, retained edits, validation, failure/retry, timing, site proposal, ready, confirmation, expiry, cancellation and reset. Core uses a controlled clock with isolated data. |
| Regression and runtime | Both TypeScript checks, build, 264 Core and 715 extension tests passed. `verify-bundle.mjs`, manifest and CSP validation and the exact 44-file runtime inventory passed on development output excluding maps and test modules. Web-ext lint found zero errors and the existing Android 140 data-collection-key warning. Desktop Firefox is the target. |

## Cleanup and limits

Removed 52 net obsolete text entries (225 → 173, including five named
replacements), one unused chevron sprite symbol, the hidden duplicate page
header, redundant state overrides and the old compact sizing alias. Checked
shell includes, copy references, imports, URL and runtime paths, manifest,
build and package lists, icon and theme registries, generated IDs, tests,
preview and maintained docs. All remaining copy keys have consumers.
Retained the Parchment PSD and [editable artwork](../../../themes/parchment/artwork/README.md),
font licences and credits. The [orbital sources](../../../extension/scripts/oppenheimer-sources.mjs)
include code shared with the gallery studies. Other Oppenheimer studies stay
as authoring references because their independent use cannot be ruled out.
Only finished assets and the selected player enter the runtime.
Generated output was rebuilt. No dependency, policy, storage schema, release
or everyday profile changed.

Fresh setup was already seeded, so the conditional setup form had source and
build coverage only. Popup activation used Firefox's popup API followed by
a DOM click. Direct popup keyboard input, screen readers, complete WCAG
conformance, hardware rendering performance and other Firefox versions
remain unverified. Synthetic failures establish UI behavior only. No signing,
release build, upgrade/rollback qualification or reviewer reproduction was run.
