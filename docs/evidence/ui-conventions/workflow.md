# Site editing and recovery in Firefox

Firefox 162.0 headless on Windows, fresh profiles, `atlas-development@atlas.invalid`.
[Package hashes and measured outcomes](workflow-results.json) cover the normal
signed 0.4.1 install with no overlay and the temporary install of a byte-identical
copy of the unsigned 0.4.3 release ZIP named `candidate.xpi`. Neither reproduction
required an upgrade. No everyday profile was used.

The earlier 0.4.2 package also passed this workflow. A separate layout check
found that a Parchment-only header inset shifted Settings titles and Home pins.
The comparison below uses the replacement 0.4.3 package with the shared inset.

## Reproduce

From the repository root, with the two retained artifacts, run

```sh
python -B extension/scripts/firefox-e2e.py --conventions-only extension/release/0.4.1/signed/d7b2a7bba5e34ed685e3-0.4.1.xpi --visual-baseline
python -B extension/scripts/firefox-e2e.py --conventions-only extension/release/0.4.3/atlas-0.4.3-unsigned.zip
```

The [workflow](../../../extension/scripts/firefox_conventions.py) saves viewport
PNGs and computed values under the printed disposable directory. Baseline mode
records the old behavior. The candidate must satisfy the new checks.
Desktop captures use 1280 × 915 CSS px at 100% in Oppenheimer unless marked.

## Observations and checks

| Action | Signed 0.4.1 | Candidate 0.4.3 |
| --- | --- | --- |
| Add site, abort the autosave for `retry.example`, then Discard this edit | [The dialog disappeared](workflow-signed-discard.png). Despite the retention message, Retry offered no Resume edit. | [The edit remains open](workflow-candidate-discard.png). Close, Retry, reload and Resume edit restored the hostname. Staging and Save details were disabled during failure. |
| Hold the acknowledgement of Add to changes, repeat it and press Escape | [Dimmed buttons](workflow-signed-pending-stage.png) and saving text | [Distinct busy action](workflow-candidate-pending-stage.png) with `aria-busy`, dashed inset and progress cursor. Both builds kept the dialog and wrote once. |
| Review one staged change and abort Remove from draft | [Review vanished](workflow-signed-failed-removal.png) even though the removal failed. | [The row stays in review](workflow-candidate-failed-removal.png). Removal was busy and disabled at the write. Retry received focus and kept the row. |
| Settings → Bookmarks & shortcuts → Named shortcuts, add a blank page, Save pages | [Generic warning, focus on Save](workflow-signed-invalid-shortcut.png) | [Focus on Name](workflow-candidate-invalid-shortcut.png) with a linked field error. |
| Tab from Add site to selected Categories in Celestial | [Add site used the same gold as a commit](workflow-signed-celestial-sites.png) | [Ordinary Add site, visible selection and focus](workflow-candidate-celestial-sites.png) |
| Expand Advanced addresses with two 63-character labels. Tab to Add to changes in Parchment at 360 × 458, 200% zoom. | [Uneven wrap](workflow-signed-narrow-editor.png) | [Stacked actions](workflow-candidate-narrow-editor.png). Both builds showed the focused action, passed its center hit test and had zero dialog width overflow. |

The storage probes abort a specific IndexedDB workspace transaction or delay
delivery of its completion callback in the test page. This models a failure
or lag. It does not identify a cause on the owner's machine. The first signed
discard and shortcut failures are retained above. The harness re-entered the
lost hostname on 0.4.1 to continue testing.

Both packages staged the entry, edited its name in Review and sent one change
to Vault. Reload preserved the pending proposal and deadlines. The actual
30-second wait left the policy unchanged. Enter on Confirm applied the candidate
once. A further reload verified the policy revision and the name Reading room.
On 0.4.3, Discard all changes initially focused Cancel. Enter and Escape each
kept the draft. A failed confirmed discard left it available for retry. A fresh
explicit confirmation cleared it without changing policy.

## Source and style checks

The 0.4.1 reviewer sources for the site editor, fields, review, workspace,
bookmark editor and shared controls matched `0ac4a94` byte for byte. The same
0.4.3 files and the new field error helper matched the tested working tree.
The old editor and review published a cleared draft before persistence.
`pages/sites/site-editor.ts` and `site-review.ts` now retain the editable value
through failure. An invalid Website previously described four fields with one
error. `components/field-error.ts` now associates it with Website alone and
serves the bookmark editor too. These are DOM and focus checks. Speech was
not tested.

Native pointer probes measured rest, hover and held activation on Add site,
Close, Discard this edit, Add to changes and selected Categories in each theme.
The 0.4.3 candidate showed a transparent selected view with a bottom edge,
temporary text decoration on press and a 2 px keyboard focus outline.
[Current navigation](README.md#shared-navigation-in-development) replaces
that treatment with a leading marker and plain text throughout. In Celestial, Add site moved from `#d7ba7e` to `#102735` at
rest. Add to changes kept `#d7ba7e`. Send to Vault and Save pages matched the
primary role in Oppenheimer. The screenshots supplement those measurements.

During harness development one check returned a callback through Marionette
and two attempts read a counter from the wrong script scope. The corrected
probe tests for the callback and shares a counter object. One separate signed
run timed out before the UI loaded. Its cause is unknown. Fresh runs completed
both commands through the final assertions. Signed 0.4.3 installation and
upgrade remain untested.
