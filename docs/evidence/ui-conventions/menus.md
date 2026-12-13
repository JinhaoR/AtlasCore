# Directory menus and category icons

The [Firefox scenario](../../../extension/scripts/firefox_menu_conventions.py)
used fresh disposable profiles with the seeded directory on Windows, headless
Firefox 162.0, extension ID `atlas-development@atlas.invalid`. The start view was
Celestial at 100%, 1280 × 1015. No upgrade or prior profile data was required.
The [signed 0.4.1 XPI](menus-signed.json) reproduced the problems. The rebuilt
[unpacked development folder](menus-development.json) and [unsigned 0.4.3
ZIP](menus-candidate.json) passed the same checks. Both 0.4.3 installs were
temporary and used the working tree based on `0ac4a9477d7340d3d651ea8cf949fd62563fafbd`.
The package reports record the exact SHA-256 values. The disposable profiles
and runtime copies were removed after each run.

The earlier 0.4.2 trial passed the menu checks but failed separate
[cross-theme geometry checks](README.md). That build was withheld.

| Action | Signed 0.4.1 | Repair verified in 0.4.3 |
|---|---|---|
| In Sites → Categories, save Code for University, fail the next icon write, choose Brain and reopen | [The tile showed Code but the picker marked Brain](icon-signed.png). The picker preferred the draft. | [Both show Code](icon-candidate.png). `category-organization.ts` reads the acknowledged icon. Retry category icons saves Brain and it remains selected after page reload. |
| Press Tab in the picker | Focus stayed among the icon choices. | `anchored-popover.ts` closes the panel and lets Firefox advance once from the opener to the next category. Escape returns to the opener. |
| In All sites, open the first row menu and scroll the list, or remove that row by applying the Blocked filter under the menu | [The menu outlived its source](filtered-signed.png). Its fixed position was set only on open. | The menu closes on source movement during scroll or removal. [Search receives focus in the empty view](filtered-candidate.png). Observers and scroll listeners end on close. |
| Put a bound row in a modal dialog and open its menu with Enter | The menu stayed outside the modal’s active subtree. Edit site could not receive focus and Tab missed the next dialog control. | The same popover opens inside the modal. Edit site receives focus, Tab reaches the following button and Escape leaves the dialog open. |
| In each theme, hover and click the row trigger twice, then reopen and hold Remove site | Hover and expansion shared a fill. A second click reopened the menu. Holding Remove site looked like hover. | The native invoker toggles on repeat. Expansion has its own fill and inset border. Held removal changes fill. Releasing outside avoids dispatching removal. |

The script injects one exception on the presentation store’s
`category-icons-v1` write. The initial save and retry use real IndexedDB.
The filter handler runs programmatically to model a refresh without an outside
click. A test dialog hosts an existing row for the modal case. The shipped
directory itself is outside a dialog. Neither fixture identifies the cause of
an owner’s installation issue.

The extended development run first stopped at `celestialExpanded`. With the
pointer still over the expanded trigger, the hover rule won and both fills
were `rgb(27, 49, 66)`. Two exploratory traces queried a row or controller
before startup completed. Waiting for both let the trace show native dismissal
before a second trigger click reopened the menu. After lowering hover specificity and
setting `popoverTargetElement`, the complete runs covered these checks in
Celestial, Parchment and Oppenheimer. Existing End, arrow wrapping, Escape and
outside dismissal continued to work. At 200% in Oppenheimer (360 × 458), End
reached the last icon and the picker stayed inside the viewport.

Run from the root after a development build. The baseline option records
failed expectations without stopping at the first one.

```powershell
python -B extension/scripts/firefox-e2e.py --menu-conventions-only extension/release/0.4.1/signed/d7b2a7bba5e34ed685e3-0.4.1.xpi --visual-baseline
python -B extension/scripts/firefox-e2e.py --menu-conventions-only extension/dist
python -B extension/scripts/firefox-e2e.py --menu-conventions-only extension/release/0.4.3/atlas-0.4.3-unsigned.zip
node --test extension/tests/ui/sites/site-directory.test.mjs extension/tests/ui/components/category-icons.test.mjs
```
