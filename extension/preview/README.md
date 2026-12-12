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

| Try | What to check |
| --- | --- |
| Controls | Tab through actions. Press Space to see the button selector. Switch the notice between failure, uncertainty and loading. |
| Sites and dialogs | Press Shift+F10 on a site, move with arrows and press Escape. Try an empty website in Add site. Enable **Simulate a failed draft save**, type a website and check the warning inside the dialog. Close it, clear the checkbox, retry and resume the edit. |
| Waiting times | Enter zero, then a valid duration. Change theme and width with the field edited. Submit the proposed change to see the comparison. |
| Vault | Preview a timing change or send a site batch. Advance to ready, then confirm or advance to expiry. |

[build.mjs](build.mjs) copies the built styles and assets in the shell's load
order. [frame.js](frame.js) sizes a real viewport for media queries.
[samples.js](samples.js) mounts production fragments and renderers from the
development build. [index.html](index.html) holds the examples and their source
labels. Keep [preview.css](preview.css) limited to gallery layout.

The gallery uses the Core controller, an isolated clock, `fake-indexeddb` and
[in-memory presentation storage](memory.js). It never launches a website or
loads the Firefox adapter. Check browser integration and persistent saves in
the [temporary extension](../README.md#build-and-load).
