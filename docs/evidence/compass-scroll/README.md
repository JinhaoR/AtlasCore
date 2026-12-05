# Home compass scroll bounds

Development follow-up, 2026-11-17. All retained releases, including prepared
0.3.3, are unchanged. No everyday Firefox profile was opened or modified.

## Reproduction and fix

The user's symptom is reproduced in native Firefox 160.0: the compass remains
visually stationary, but rotation changes the scrollable bounds of Home's old
fixed-height inner pane. The browser includes transformed rectangular bounds in
overflow calculations ([CSS transforms specification](https://www.w3.org/TR/css-transforms-1/#transform-rendering)).
The retained 0.3.3 runtime showed these ranges during a full rotation:

| Requested window / zoom | Actual CSS viewport | Inner pane height | Inner scroll height, before | Document scroll height, after |
| --- | --- | --- | --- | --- |
| 2560 x 1440 / 140% | 1835 x 971 | 888 | 901–1022 | 971, constant |
| 1920 x 1080 / 100% | 1920 x 995 | 912 | 916–1039 | 995, constant |
| 1488 x 1143 / 150% | 992 x 705 | Natural page flow | Document: 726–753 | 726, constant |

The final runtime change is shared application CSS only:

- Remove Home's obsolete fixed-height inner scroll pane. Real content determines
  page height; short windows and long notices use ordinary document scrolling.
- Clip decorative overflow at Home's naturally growing main content boundary.
  A non-scrollable element's internal `scrollHeight` can still vary; the document's
  scroll range stays constant and there is no inner scrollbar to move.
- Reserve 340 CSS pixels rather than 300 for navigation, wordmark, search and
  padding when sizing the desktop compass. Preserve the existing minimum/maximum
  scale and small-screen layout.

Compass markup, rotation transforms, animation scheduling, pin identities, theme
assets, Core and persistence are unchanged. All Sites and Settings retain their
existing scroll owners. Rebuilding also refreshed previously stale tracked
`dist/ui/main.js` and its map from the already-existing `hasSettingsChange` source;
this follow-up makes no TypeScript changes.

## Validation

- `npm.cmd --prefix extension run build`: passed, including Core and extension
  TypeScript compilation and bundling.
- `npm.cmd --prefix extension run test:built`: all **702** tests passed.
- [Native baseline](baseline.json) and [final candidate](candidate.json): both
  themes at 100%, 125%, 140%, 150% and 200%, including narrow windows; 24 angles
  per window, upright pin geometry and unobstructed hit targets.
- Three actual pointer drags: candidate page and main scroll positions stay at
  zero, with no scroll events. Baseline scrollbar ranges vary; one baseline drag
  also clamps the existing scroll position.
- Native keyboard focus and a 100-character pin label remain visible. PageDown
  scrolls the narrow page. An expanded synthetic notice grows the document to
  1600 CSS pixels and the final pin controls remain reachable.
- Existing feedback checks pass in both themes: opaque hover faces, no drag-only
  outline, keyboard focus, reduced motion, and unavailable/failed-read feedback.
- Policy/configuration and their revisions remain unchanged across the native
  checks. Settings and All Sites still use `overflow-y: auto`; Home uses `clip`.

Both Home captures at 140% zoom are in the [image gallery](../../screenshots/README.md).
The [archived compass check](https://github.com/JinhaoR/AtlasCore/tree/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/compass-scroll) includes the before, keyboard-focus and narrow views.

## Performance and limits

The separate [timing comparison](performance.json) reuses the existing compass
frame sampler, with three actual pointer drags per runtime at 2560 x 1440 / 140%.
The retained baseline ran first, then the final build, with no simultaneous native
fixtures. Unlike the geometry test, this sampler performs no per-frame layout reads.

| Runtime | Median frame interval across the three runs | 95th-percentile interval |
| --- | --- | --- |
| Retained 0.3.3 | 12.10–12.12 ms | 18.22–20.84 ms |
| Final development build | 11.86–12.12 ms | 18.22–18.90 ms |

These samples show similar timings, not a demonstrated speedup. Both runtimes
make zero per-pin style writes during animation. A preliminary implementation
that clipped the SVG locally had substantially worse timing samples and was
discarded; the final change preserves the original renderer.

Changing scroll bounds can entail browser work and visible jitter, but this test
does not establish how much it affected the user's physical display. Headless
synthetic input and rAF intervals are not GPU utilization or hardware FPS
measurements. This presentation defect does not establish the cause of earlier
background crashes. Physical trackpad and assistive-technology behavior were not
retested. Existing long-label overlap between adjacent pins is unchanged.

Core behavior, restart/rollback and release reproduction were not rerun for this
CSS-only follow-up. The earlier release evidence remains separate. No new package,
signing, submission or live installation was performed.

## Reproduction and retention

See the [development commands](../../development.md). The fixture copies the
chosen runtime into its own disposable directory; synthetic presentation data and
failure injection never enter production bundles.

[Integrity](integrity.json) confirms all 241 protected release, Core source and
theme files match their pre-task SHA-256 values. [Cleanup](cleanup.json) records
removal of this task's identified disposable profiles and runtime copies after
checking their paths, reparse points and running processes. Sanitized measurements are retained here.
