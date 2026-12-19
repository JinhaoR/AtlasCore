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
| Navigation in Controls | Try each destination, then change **Pending change** between Sites, Settings and None. The hollow diamond follows the route. The solid dot follows pending work. Check that the labels stay put. This example only changes the header. |
| Controls | Compare ordinary Cancel, primary Save pages, quiet Edit and destructive Clear log. Compare the normal and compact sizes. Hold the pointer down to compare surfaced feedback and blended ink changes. Tab and press Space to see the selector. Switch the notice between failure, uncertainty and loading. |
| Access | Compare the four countdowns. Advance one second or jump to the next deadline, then explicitly allow, cancel or end access. Toggle **Show busy actions**. Choose **Fail the next save**, try an action and **Recover saved state**. Recovery ends the interrupted Journey and leaves the failed action unapplied. |
| Sites and dialogs | Press Shift+F10 on a site, move with arrows and press Escape. Try an empty website in Add site. Enable **Simulate a failed draft save**, type a website and check the warning inside the dialog. Close it, clear the checkbox, retry and resume the edit. Try discarding after a save failure. The failed edit stays available. |
| Waiting times | Enter zero, then a valid duration. Change theme and width with the field edited. Submit the proposed change to see the comparison. |
| Vault | Preview a timing change or send a site batch. Advance to ready, then confirm or advance to expiry. |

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
