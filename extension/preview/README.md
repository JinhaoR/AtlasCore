# Atlas UI reference

From the repository root, build once after changes to the extension, then generate the preview.

```powershell
npm.cmd --prefix extension run build
npm.cmd --prefix extension run preview:ui
```

Open the printed file URL in Firefox. The output lives in `.tools/ui-preview/`.
Re-run just the second command after editing the gallery. Reload the page to
see the new build. Theme and width switches preserve edits. **Reset examples**
discards the entire in-memory session.

For the full Home composition, open [Preview Atlas.cmd](<../../Preview Atlas.cmd>).
The [Oppenheimer layer preview](../../themes/Oppenheimer/layers/README.md)
adds six sample pins, camera, light and search comparisons, and controls for the granular grid.

| Try | What to check |
| --- | --- |
| Navigation in Controls | Try each of the five destinations. Change the ready count. The current label changes color, and the number beside Vault appears only when there is something to confirm. Check that the labels stay put. This example only changes the header. |
| Controls | Compare ordinary Cancel, primary Save pages, quiet Edit and destructive Clear log. Compare the normal and compact sizes. Hold the pointer down to compare surfaced feedback and blended ink changes. Tab and press Space to see the selector. Switch the notice between failure, uncertainty and loading. |
| Access | Compare waiting, ready and active visits. Advance one second or jump to the next deadline, then explicitly allow, cancel or end access. Toggle **Show busy actions**. Choose **Fail the next save**, try an action and **Recover saved state**. Recovery leaves the failed action unapplied. |
| Sites and dialogs | Press Shift+F10 on a site, move with arrows and press Escape. Try an empty website in Add site. Enable **Simulate a failed draft save**, type a website and check the warning inside the dialog. Close it, clear the checkbox, retry and resume the edit. Try discarding after a save failure. The failed edit stays available. |
| Access & protection | Enter zero, then an exact duration. Switch theme and width. Open Journeys and check that one edit is active at a time. Save changes, follow View Vault and inspect the protected values before confirmation. |
| Vault | Add two sites separately in Sites. Follow View Vault, preview a timing change and advance the clock. Confirm all (2) applies the sites together. Confirm the settings separately or advance to expiry. |

[build.mjs](build.mjs) copies built styles and assets in the shell's load order
and adjusts the CSS maps for the gallery's location. [frame.js](frame.js)
sizes a real viewport for media queries.
[samples.js](samples.js) mounts production fragments and renderers from the
development build. [access.js](access.js) feeds the production Access renderer
and adapter summary from a separate controller so its clock and simulated
write failure leave Vault and Sites untouched. [index.html](index.html) holds
the examples and source labels. Keep [preview.css](preview.css) limited to
gallery layout.

The gallery uses the Core controller, an isolated clock, `fake-indexeddb` and
[in-memory presentation storage](memory.js). It never launches a website or
starts the Firefox background page. Check browser integration and persistent
saves in the [temporary extension](../README.md#build-and-load).
