# Offline gallery in Firefox 162.0

Windows, development 0.4.3, default zoom, 1280 × 1015 CSS pixels, with
1280 × 950 available to the examples. From the repository root, after the
development build, run `npm.cmd --prefix extension run preview:ui` and open
the printed file URL. The [gallery guide](../../../extension/preview/README.md)
describes the interactive fixtures.

Three disposable headless profiles exercised that file via `python -B -`
with inline probes using `Marionette` and `wait_for` from
`extension/scripts/firefox-e2e.py`. The probes used DOM click and input events
and WebDriver key actions. The page loaded no HTTP(S) resources. The fixtures
use in-memory storage. Installed extension and restart checks are separate.

| Action | Observed result |
|---|---|
| In Sites and dialogs, enable simulated failure, add a site, enter a hostname and discard this edit | Celestial, Parchment and Oppenheimer kept the field value. Both save actions were disabled, form submission stayed blocked and focus moved to Close. Escape, clearing the failure, Retry and Resume reopened the typed value. |
| Stage with Enter and review. Open Discard all changes and press Enter. Then simulate a failed explicit discard. | Enter activated Cancel and returned focus to the opener. The failed discard kept the reviewed change and focused Retry. Clearing the fault and retrying retained the change. A separate confirmed discard returned to Add site. The single-row removal also retained the row on failure. |
| Switch widths and themes while editing | No horizontal overflow in the editor or page at 320, 480, 760 px or fit width across all three themes. Text selection survived theme and width changes. Center hit tests after scrolling reached Discard, Close and Add to changes. |
| Switch themes with Your sites visible | The heading stayed at the top of the Sites section across all three themes. Its top was 330.1 CSS px from the example document origin at 320 px wide and 227.8 px at 1280 px wide. The gallery omits the application shell and Home pins. Their placement needs separate extension checks. |
| Focus each enabled specimen and press Space | All nine reported the expected button selectors. Disabled and busy samples were inert. Tab to ordinary Cancel showed a 2 px focus outline. Only the invalid website field described its error. |

The six production stylesheets matched the development files byte for byte.
Both external CSS maps differed only in their source root and all 31 source
paths resolved. No `preview.css` selector directly matched a button, input,
select, textarea, dialog or menu item in the example frame across the five
panels. At rest, ordinary Close and primary Add to changes matched their
specimens in fill, ink, top border, font size and weight, minimum height
and padding. Minimum heights were 40 and 44 px respectively.

During the earlier 0.4.2 check, a sandboxed launch lost its browsing context
before navigation and a subsequent comparison identified a newer stylesheet.
Regeneration required running esbuild outside the sandbox after a directory
access error. The 0.4.3 probes used freshly regenerated files. An initial
heading selector found the hidden Access heading. The repeat measurement
required a visible `#sites-section .directory-intro h1`. All temporary
profiles were removed.

| Generated file | SHA-256 |
|---|---|
| `index.html` | `445f5a1e7bee64f656f8a85882551021a263ba8367842736df41f89cbccfb1b5` |
| `samples.js` | `55837b2e6e21069ad4b21b2dffc3f067deae9c3457a864c214d8a10472baf734` |
| `foundation.css` | `760ff62583c0eef988e9f2ac94e7568e3a6673334dee791bf5ab642fa1c0ab38` |
| `style.css` | `05399cc085234177a64b3d309d36196b6d821d607e5803de70d7aeb20e2fed27` |
