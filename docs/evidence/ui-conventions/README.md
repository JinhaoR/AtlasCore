# Firefox UI verification

## 0.4.5 signing candidate

The [verification record](release-0.4.5.json) covers the exact unsigned ZIP,
the staged Firefox runtime and the independent reviewer build. The ZIP checks
exercise navigation, editing, menus and the Vault. The staged Oppenheimer
check reads both camera angles from WebGL. It also checks manual rotation
past the old vertical limit and the static fallback.

In temporary Firefox profiles, run the
[upgrade and rollback check](../../development.md) with
`--addon-dir extension/release/0.4.5/addon` and each signed baseline from the
[release procedure](../../firefox-private-release.md). These tests restart the
browser with the candidate overlay and again without it. Permanent installation
of 0.4.5 requires signing.

## 0.4.4 preparation record

The [verification record](release-0.4.4.json) covers the unsigned package,
independent reviewer build and Firefox 162.0.1 checks on Windows. The [Home
captures](../../screenshots/README.md) show the final grid and centred title.
The candidate ran temporarily over each retained test baseline, including
signed 0.4.3. Restarting without the temporary extension restored the baseline.
The signed 0.4.4 XPI is now a retained upgrade baseline.

## Shared navigation in development

These are matched views from Firefox 162.0 on Windows in disposable profiles.
Compare across a row. Each row keeps the viewport and browser zoom fixed.
The development build reported 0.4.3 when these images were taken. The signed
0.4.3 package has the earlier header. These measurements predate the
[Oppenheimer grid](../../screenshots/README.md#firefox-screenshots).

| Theme and CSS viewport | Home | Sites | Greylist & Journeys | Settings |
| --- | --- | --- | --- | --- |
| Oppenheimer, 1440 × 960 at 100% | [Home](nav-oppenheimer-desktop-home.png) | [Sites](nav-oppenheimer-desktop-sites.png) | [Access](nav-oppenheimer-desktop-access.png) | [Settings](nav-oppenheimer-desktop-settings.png) |
| Parchment, 540 × 800 at 100% | [Home](nav-parchment-compact-home.png) | [Sites](nav-parchment-compact-sites.png) | [Access](nav-parchment-compact-access.png) | [Settings](nav-parchment-compact-settings.png) |
| Celestial, 720 × 480 at 200% | [Home](nav-celestial-zoom-home.png) | [Sites](nav-celestial-zoom-sites.png) | [Access](nav-celestial-zoom-access.png) | [Settings](nav-celestial-zoom-settings.png) |

[Measured geometry and pointer states](nav-development.json) cover **every**
theme and route at those three sizes and 320 × 480 at 200%. Each geometry
entry contains the button, label and icon rectangles in x, y, width, height
order. Within each viewport all twelve layouts matched exactly after local
fonts settled. The center was within 0.01 CSS px of the viewport midpoint.
Revealing either pending dot in the DOM left every rectangle
unchanged. Oppenheimer's canvas was RGB (8, 15, 24) throughout. The Parchment
frame check also ran at 1024 and 2560 pixels wide.

A first visit to Waiting times at 540 × 800 previously scrolled 125.6 CSS px
past the header. First visits now start at the page top. Saved positions and
Vault focus still use their existing paths. At 320 × 458 the [focused summary](nav-reflow-appearance.png)
fits under the wrapped header. In [forced colors](nav-forced-colors-menu.png)
only the selected local view has a side marker. The open menu, focus ring
and route diamond remain distinct.

The [appearance probe](../../../extension/scripts/firefox_appearance_conventions.py)
uses DOM activation for the route matrix and WebDriver for pointer and keyboard
checks. Pointer arrays record rest, hover, held press and release off target.
They cover all four routes, current and inactive Settings destinations and
Export JSON. Tab and Enter exercised Home, Settings and skip-to-content.
The editor and menu scenarios covered ordinary and primary buttons, quiet
discard, busy and disabled actions, expanded menus and focus return.
The 69-capture audit checked forced colors, reduced motion and keyboard reflow.
The Settings scenario passed panel geometry, keyboard, protected timing,
bookmarks and restart. Home checks passed for both compass themes and
Oppenheimer, including pin scrolling and the WebGL-disabled fallback.
The offline preview exercised its real navigation renderer with synthetic
pending states at four widths in all three themes. These observations cover
headless Firefox on this machine. They do not measure cold font paint,
other operating systems’ scrollbar preferences or screen reader speech.

Run against a fresh development build from the repository root.

```powershell
python -B extension/scripts/firefox-e2e.py --appearance-conventions-only extension/dist
python -B extension/scripts/firefox-e2e.py --ui-audit-only --addon-dir extension/dist
python -B extension/scripts/firefox-e2e.py --conventions-only extension/dist
python -B extension/scripts/firefox-e2e.py --menu-conventions-only extension/dist
python -B extension/scripts/firefox-e2e.py --site-workflow-only --addon-dir extension/dist
python -B extension/scripts/firefox-e2e.py --settings-only --addon-dir extension/dist
python -B extension/scripts/firefox_compact_home.py --theme-prototypes-only --signed-baseline 0.2.8 --addon-dir extension/dist
python -B themes/Oppenheimer/check_home.py --addon extension/dist
```

## Historical 0.4.3 candidate

The remaining sections record the earlier release comparison. Use the probes
from `78f3039` to reproduce its marker and hover checks. The [current design
guide](../../ui-design.md) supersedes those styling decisions.

The three owner examples reproduced on the retained signed 0.4.1 XPI in a fresh profile. We used the requested Kosmos workflow in the existing **Atlas** extension. No rename, permission change, signing, upload, deployment or everyday profile access occurred.

## Reported visual defects

These are Firefox 162.0 desktop captures on Windows, 100% zoom, CSS pixel ratio 1. The extension ID is `atlas-development@atlas.invalid`. The user’s own viewport, platform settings and installed bytes were not independently inspected. We compared [signed 0.4.1](appearance-signed.json) with [unsigned 0.4.3](appearance-candidate.json). The latter ran as a temporary installation of an exact copy of the release ZIP named with an XPI suffix. The unpacked development build also passed. No upgrade was needed for any of the three symptoms.

| Minimal steps and expected result | Signed 0.4.1 | 0.4.3 and owner |
| --- | --- | --- |
| Open Sites at 1440 × 960 and hover Greylist & Journeys. The artwork should stay visible and the active route should remain obvious. | [A solid rectangle behind the label](appearance-signed-celestial-routes.png). The old header rule painted the whole button on hover. | [Ink changes and the line stays under Sites](appearance-candidate-celestial-routes.png). `components/controls.css` owns `.line-navigation` for header routes and directory views. Each one keeps its native semantics and a separate keyboard ring. |
| In Parchment, open Sites at 2560 × 1440 and Tab to Sites. Atlas and the focus outline should clear the frame. | [Survey lines crossed the lettering and ring](appearance-signed-parchment-wide.png). Padding stayed at 18 px as the artwork scaled to a 38 px inset. | [The frame is clear](appearance-candidate-parchment-wide.png). `app/top-navigation.css` reserves 2.7% of viewport height plus 8 px above the controls, with a 16 px minimum. The button starts at 46.87 px and the mark at 48.57 px. |
| In Oppenheimer, save nine pins and move off the grid at 1440 × 960. The scroll indicator should be quiet at rest. | [Idle thumb](appearance-signed-oppenheimer-idle.png). The native overflow area left scrollbar paint to Firefox. Six short pins fit without overflow. | [Idle grid](appearance-candidate-oppenheimer-idle.png). `themes/Oppenheimer/home.css` changes the scrollbar color on pointer entry or visible keyboard focus. Forced colors defer to the platform. Native wheel and Tab scrolling reach the third row without moving the page or changing cell widths. |

Screenshot review covered the fill behind the hovered text, the visible frame and the idle thumb. The [automated scenario](../../../extension/scripts/firefox_appearance_conventions.py) also checks each top button’s hover bounds in all themes, marker stability, focus, frame clearance at multiple heights, six versus nine saved pins and wheel and keyboard movement. The asset and page colors remain theme-owned. Cached site icons can finish loading at different times between the two fresh installations.

## Interaction and editing evidence

- [Sites, Vault, bookmarks and failed-save recovery](workflow.md) shows actual staging, a delayed acknowledgement, explicitly injected failures, retry, a real protected wait, confirmation and reload, plus matched images.
- [Menus and persisted choices](menus.md) separates production menu operations from the test dialog that hosted an actual bound row.
- [Inspector trials](edits.md) compare a shared surface edit with one toolbar spacing change. Both were restored. [Gallery checks](gallery.md) use the built production renderers and in-memory services.
- [The edit map](../../ui-map.md) and [edit recipes](../../ui-editing.md#make-a-small-edit) give the markup, selector and handler for each change.

## What transferred from Itacan

All reference reads stayed under [Itacan/](https://github.com/Itacan-dev/obsidian-hub/tree/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan) at `c19a50c0272a647d98d3ca0eb4d96a907bbcd28b`.
The [agent notes](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/AGENTS.md), [architecture](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/architecture.md),
[editing instructions](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui.md#L470) and [living registry](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui-conventions.md)
were checked against production callers and the checks below. References to the surrounding Hub were left unresolved. There was no runnable standalone checkout with the pinned Electron dependencies available here. This is source and retained-image inspection. The live results below are for Firefox.

The older [appearance](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/phase-4f/implementation-review/appearance-dark.png),
[task](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/phase-4f/implementation-review/after/dark/task.png) and
[confirmation](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/phase-4f/implementation-review/after/dark/confirm.png)
images show a subdued alternative, distinct save and destructive actions, and visible focus.
The current [task editor](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/tasks/task-editor.js#L184) still assigns Save or Add task to the enclosing decision, checks the session and requests separate deletion confirmation. The later task property controls edit a draft. The pictures do not establish current property layout or fixed equal widths.

| Reference convention and source | Mechanism observed | Current Kosmos owner or gap | Decision | Reason and affected consumers | Verification |
| --- | --- | --- | --- | --- | --- |
| [ARCH-01–07](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/design-system.md#L11) | Common structure and styling, feature operations, complete migration and separate lab | `extension/build.mjs`, `extension/preview/samples.js` | Already adequate | Sites, Access and Vault can use the same renderers with local data | [Itacan foundation checks](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/test/design-foundation.test.mjs#L13), [desktop lab](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/test/design-lab.desktop.mjs) and [Firefox gallery](gallery.md) |
| [BUTTON-01–08](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui-conventions.md#L392) | [Native helper](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/elements.js#L102) separates operation from [paint](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/shared.css#L108). [Tasks](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/tasks/tasks.js#L55) use quiet entry. Task dialog flags its own commit. | `components/controls.css` and HTML, Access action table. Bare buttons previously looked primary. | Adapt | Neutral Add site, explicit primary staging and confirmation, quiet discard, destructive loss. Size and command hooks are independent. | [Button review](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/test/button-review.mjs), [live pointer and wait](workflow.md), [edit trials](edits.md) |
| [INPUT-01–09](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui-conventions.md#L407) and BUTTON-06 | [Field construction](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/field.js#L19) and [guarded submission](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/dialog.js#L97) let task Save fail in place. Delete starts on Cancel. | `components/field-error.ts`, `components/dialog.ts`, `foundation.css` and feature saves | Adapt | Preserve help, focus the failing input, lock before awaiting, wrap visible peers within a dialog and recover a failed discard. Firefox retains native containment. | Invalid site and bookmark, blocked repeat, 200% zoom and Cancel in [workflow](workflow.md) |
| [SEL-01–09](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui-conventions.md#L308) | [Choice update](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/choice.js#L19) takes caller state. [Importance](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/tasks/task-editor.js#L89) updates the draft, [Inbox sort](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/capture/inbox.js#L34) awaits a save. | `category-organization.ts`, `theme/theme.ts` | Adapt | These are persisted choices. Show the acknowledged value while keeping the attempted value for retry. Keep pressed views and current routes distinct. | [Failed icon save and reload](menus.md), cross-window theme retry |
| [MENU-01–07 and TIP-01–02](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui-conventions.md#L425) | [Menu](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/menu.js#L41) joins the current dialog and bounds its placement. [Inbox](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/capture/inbox.js#L146) supplies a named context and return target. | `components/action-menu/anchored-popover.ts`, action menu, icon picker and `site-actions.ts` | Adapt | One surface follows the live anchor, clears listeners and restores focus. Use actual accessible labels alongside titles. No submenu needed. | [Row invalidation, modal host, keyboard and pointer](menus.md) |
| [COL, TYPO, SPACE, BORDER](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/docs/ui-conventions.md#L277) | [Foundation roles](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/foundations.css#L15) and [theme roles](https://github.com/Itacan-dev/obsidian-hub/blob/c19a50c0272a647d98d3ca0eb4d96a907bbcd28b/Itacan/renderer/ui/themes.css#L54) separate geometry from interaction color | Foundation, theme palettes, horizontal navigation and Home | Retain roles, adapt layout | Shared ink and persistent line preserve the artwork. Every theme reserves the same frame clearance. Only Oppenheimer has a scrolling pin grid. | Real hover, focus, keyboard, scrolling, zoom and contrast checks |
| Electron, local reset permissions, project approvals and pixel prescriptions | Itacan platform and development assumptions | Existing Firefox ID, permissions, native controls and Core | Unsuitable | No reset, new framework, new approval step, palette transplant or policy change | Manifest comparison and upgrades below |

## Native coverage

All runs used headless Firefox 162.0 desktop, disposable profiles and synthetic state. [Release measurements](release-0.4.3.json) summarize the staged checks. Temporary candidate overlays used the verified `addon/` inventory. The three direct ZIP scenarios are identified separately above.

| Check | Result and boundary |
| --- | --- |
| UI audit | 69 captures covering the three themes, long addresses, the seeded 124-site catalog, keyboard navigation, Greylist deadlines, failure and retry, forced colors and reduced motion. Five shortcuts fit the 360 px popup document in each theme without horizontal overflow. |
| Sites and Vault | The staged build verified a three-site batch, navigation history, reload, cancellation and a real wait followed by explicit confirmation. The direct ZIP run separately verified failed edit and removal recovery. |
| Settings | The two compass themes kept the same panel title positions. Tested bookmark connection, named shortcuts, failed saves, conflict review, diagnostic export and clear, 60.003-second protected timing, narrow zoom and restart with the signed 0.3.4 baseline. |
| Home | The two compass checks used copies of the release folder with a first-frame probe over signed 0.2.8. They verified pin geometry and focus, rotation, reduced motion, theme changes and restart. Oppenheimer on the staged build exercised zero, six and nine pins, keyboard overflow, gated launch, camera and the WebGL-disabled fallback. |
| Upgrade overlays | Signed 0.2.8, 0.3.5, 0.4.0 and 0.4.1 each passed three Firefox restarts covering temporary upgrade, candidate restart and rollback. The checks compare policy, settings, drafts, pins, categories, shortcut pages, bookmark connection, pending proposal, access request and grant deadlines. |

## First failures and retries

- On the old submission path, delaying the first read and activating Send to Vault twice produced two reads with both Send and Discard enabled. The focused deferred test now requires one read, immediate busy state, zero proposals after a failed read, a retained staged row and one proposal after explicit retry. This did not demonstrate two committed policy changes.
- An intermediate UI run passed 89 of 90 focused tests. Correcting a field needed to restore `aria-invalid=false`. Further held-write tests exposed an enabled submit after failed autosave, conflict focus going to Retry instead of Reload, and the last staged row disappearing during removal. The fixes guard the operation and wait for acknowledgement.
- The first header probe passed a literal escape sequence to WebDriver. The next assumed six default pins. Neither run verified pin scrolling. The corrected probe sends a Tab code point, waits for the directory and saves six, then nine, synthetic pins through normal extension commands. [Menu](menus.md), [workflow](workflow.md) and [gallery](gallery.md) notes retain their earlier interruptions.
- The first unsigned build, **0.4.2**, cleared the frame by changing Parchment alone. Settings stopped at a title shift from 99.40 to 114.10 px at 1440 × 915. The compass suite reached its cross-theme pin geometry equality check and failed. Later assertions were unverified in those runs. That build is retained, withheld and superseded. The shared header now reserves identical clearance in all themes. Both original geometry checks remain in place.
- An older native control probe moved the icon picker after opening, measured before its new size settled and treated the selected Automatic button as an unselected hover target. It observed no hover and the selected fill. The probe now waits for placement and checks **both** selected and unselected hover independently. The complete rerun passed.
- The first 0.4.3 `--theme-only` run recorded one unexpected resource during a switch with zero observed child-list changes or messages. It stopped before retry and restart assertions. That probe counted nine resources at the start, compared with ten on the first successful rerun. It did not identify the resource, so the cause is unresolved. Three fresh runs of the unchanged command completed through the restart assertions. This is not a claim that the switch can never initiate a load.

## Package and reproduction

Windows, Node 24.19.0, npm 11.17.0, Python 3.12.10, web-ext 10.7.0. The source base was `0ac4a9477d7340d3d651ea8cf949fd62563fafbd` with pre-existing local release preparation. The 0.4.1 receipt matched 377 starting source files. The new source archive identifies the exact uncommitted revision tested.

| Artifact under `extension/release/` | SHA-256 |
| --- | --- |
| `0.4.1/signed/d7b2a7bba5e34ed685e3-0.4.1.xpi` | `c3814f8e0fa3b99ca42bcb036f21cdef3980c9c75c017ce115bb28ff44fe1009` |
| `0.4.2/atlas-0.4.2-unsigned.zip` (withheld) | `e555302a3c54f5f6ef8a70d5a95f9aaaf6bcf353f9146d49fb8b94eee650cd00` |
| `0.4.3/atlas-0.4.3-unsigned.zip` | `c16f8e7239577982d016b2231ffd8a94134d18c08d0a648a2ef1cc2a001e07f3` |
| `0.4.3/atlas-0.4.3-source.zip` | `c5704f89b1eedd40c66876850eb212429e1613d804732ca1e14c7c1edf6b3f26` |
| `0.4.3/release.json` | `ecdd7631476d1081de1fffec927874f8104a9ff492190f8e610b8d794f7522ee` |

The signed 0.4.1 package matched 43 runtime files byte for byte and the manifest after whitespace-only normalization, plus expected signing metadata. Firefox accepted the signature on installation. The new manifest differs only in version. All 44 candidate runtime files and 380 reviewer files matched the receipt, archive names and corresponding disk bytes. Runtime inspection found no gallery, sample fixtures, maps or map references. The 86 static page buttons and five popup buttons have explicit types. No popup shortcut has primary emphasis. Hash comparison covered all 431 previously retained files and the 47 additional files of the withheld build.

Mozilla lint reported zero errors, zero notices and the existing Android minimum-version warning for the data collection declaration. Desktop Firefox is the target. An independent offline extraction reproduced both ZIPs and the receipt byte for byte. The locked install warned about deprecated versions of `whatwg-encoding` and `eslint`. Dependencies were unchanged.

### Commands from the repository root

These are the preparation commands used, with paths relative to this checkout. Version selection and release build belong to preparation only. For later signing, follow the [existing unlisted procedure](../../firefox-private-release.md) on the prepared 0.4.3 files.

```powershell
foreach ($v in '0.2.8','0.3.4','0.3.5','0.4.0','0.4.1') { npm.cmd --prefix extension run release:verify-signed -- $v }
npm.cmd --prefix extension run release:version -- 0.4.3
npm.cmd --prefix extension run build
npm.cmd --prefix extension run preview:ui
npm.cmd --prefix packages/core run typecheck
extension/node_modules/.bin/tsc.cmd -p extension/tsconfig.json --noEmit
npm.cmd --prefix packages/core run test:built
npm.cmd --prefix extension run test:built
npm.cmd --prefix extension run release:build
npm.cmd --prefix extension run release:validate
git -c core.safecrlf=false diff --check
```

Both type checks passed. Core passed 264 tests and the extension passed 725. These cover models, controlled time, mocked browser interfaces and isolated storage. The separate native runs below cover actual browser behavior.

```powershell
python -B extension/scripts/firefox-e2e.py --appearance-conventions-only extension/release/0.4.1/signed/d7b2a7bba5e34ed685e3-0.4.1.xpi --visual-baseline
python -B extension/scripts/firefox-e2e.py --appearance-conventions-only extension/release/0.4.3/atlas-0.4.3-unsigned.zip
python -B extension/scripts/firefox-e2e.py --ui-audit-only --addon-dir extension/release/0.4.3/addon
python -B extension/scripts/firefox-e2e.py --site-workflow-only --addon-dir extension/release/0.4.3/addon
python -B extension/scripts/firefox-e2e.py --settings-only --addon-dir extension/release/0.4.3/addon
python -B extension/scripts/firefox_compact_home.py --theme-only --signed-baseline 0.2.8 --addon-dir extension/release/0.4.3/addon
python -B extension/scripts/firefox_compact_home.py --theme-prototypes-only --signed-baseline 0.2.8 --addon-dir extension/release/0.4.3/addon
python -B themes/Oppenheimer/check_home.py --addon extension/release/0.4.3/addon
foreach ($v in '0.2.8','0.3.5','0.4.0','0.4.1') {
  python -B extension/scripts/firefox-e2e.py --release-upgrade-only --release-baseline-version $v --addon-dir extension/release/0.4.3/addon
}
```

The [workflow](workflow.md) and [menus](menus.md) reports give their paired ZIP/XPI commands. For the independent build we used a new empty directory and compared hashes with the original after running the following commands.

```powershell
python -B -m zipfile -e extension/release/0.4.3/atlas-0.4.3-source.zip .tools/reviewer043-c5704f89
Push-Location .tools/reviewer043-c5704f89
npm.cmd --prefix packages/core ci --offline --no-fund --no-audit
npm.cmd --prefix extension ci --offline --no-fund --no-audit
npm.cmd --prefix extension run release:build
npm.cmd --prefix extension run release:validate
Get-FileHash extension/release/0.4.3/*.zip, extension/release/0.4.3/release.json
Pop-Location
```

## Status at the time of the 0.4.3 checks

0.4.3 was **unsigned** during these checks. A signed 0.4.3 XPI was subsequently retained and used as a 0.4.4 upgrade baseline. A permanent 0.4.3 XPI install, a normal signed 0.4.1 → signed 0.4.3 replacement with existing data, restart on that signed version and signed rollback remain unverified. Offline verification of the signed archive is separate from checking a permanent upgrade with an existing profile. No test establishes behavior on an unknown personal profile, other Firefox versions, physical assistive technology or screen-reader speech. No product decision is blocking the tested changes.
