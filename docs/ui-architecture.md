# Firefox UI architecture

For a small change, start with the [editing guide](ui-editing.md) and
[UI map](ui-map.md). The [design guide](ui-design.md) defines control roles.
This page explains how the pieces fit together and who owns state.

## Entry points

The [Firefox manifest](../extension/manifest.json) targets Firefox 140+ with
Manifest V2. Sources start at [extension/src](../extension/src). Runtime paths start at `extension/dist/`.

| Firefox surface | Entry → runtime file | Responsibility |
| --- | --- | --- |
| New tab, homepage, options in a tab and control-page shortcuts | `ui/app/shell.html` → `ui/index.html`, `ui/main.ts` → `ui/main.js` | One document for Home, Sites, Temporary access, Vault and Settings. `ui/startup.ts` selects the initial route. `ui/app/setup.*` is conditional on UNINITIALIZED. Fresh curated profiles already have policy. |
| Toolbar | `ui/pages/popup/popup.{html,css,ts}` → `ui/popup.*` | Read current status, then open a known destination in the control page. No editor or policy writes. Firefox measures its initial width from content. |
| Top-level HTTP(S) document | `content/journey-indicator.ts` → `journey-indicator.js` | Passive, expiring label and clock. No interactive authority. |
| Persistent background | `background/main.ts` → `background.js` | Browser listeners, trusted message dispatch, controller, storage and effects. |

There is no Firefox sidebar. The historical `#atlas-sidebar` ID names the top
navigation. Directory menus are extension-page popovers. Controls for a
specific blocked tab enter the same access page through `?view=access&tab=…`.

## Dependency direction and updates

- [main.ts](../extension/src/ui/main.ts) composes page owners with callbacks.
  `navigate`, `app/navigation-state.ts` and `app/viewport-scroll.ts` keep the
  route, section, directory, selection, scroll and focus in history or the tab's
  session. The header, popup, Sites and Settings use the same `#vault` route.
  One mounted renderer projects the [independent changes](independent-vault.md).
  The header counts eligible changes of every kind. The bulk action captures
  just the ready site IDs on pointer or keyboard activation. A later refresh
  cannot add an ID to that gesture.
- `pages/` owns local markup, language, layout and event binding. Reusable
  `components/` take nodes, data and callbacks. They can depend on `dom.ts`
  and the presentation services they edit. They do not import page controllers.
  Static controls bind by ID or data attribute. Generated rows bind actions when
  created. Classes style the face. A style change should keep the handler intact.
- The [visible-page refresh loop](ui-stability.md) calls the application owner.
  Pages project the last acknowledged view. Update keyed children and changed
  properties in place. Keep dirty values and selection. Check request identity
  before publishing late replies, and release observers and listeners on close.
  A countdown uses supplied deadlines for display. It cannot move a deadline.
- `destinations/` owns draft data and revisioned workspace saves. Site code
  keeps the unfinished edit separate from each pending site’s frozen details. `presentation/`
  handles display records. `theme/` handles the local theme ID. The
  [bookmark owner](everyday-controls.md) serializes participating writes and
  external sync. An icon, pin, cached list or failed save grants nothing.
- Feature command → `main.ts` / `send` → Firefox messaging → [adapter](firefox-adapter.md)
  → [pure Core](architecture.md) → required repository commit → published
  view and browser effects. Keep direct status/diagnostic reads narrowly scoped.
  Launchers use `OPEN_DESTINATION` and the ordinary navigation gate. Only
  acknowledged state can represent a successful save. Preserve explicit
  confirmation and [reconciliation](firefox-storage-reliability.md) for unknown outcomes.

## Assembly and cascade

[build.mjs](../extension/build.mjs) expands relative HTML includes in the
shell and escapes `{{key}}` from `ui/ui-text.ts`. It bundles the TypeScript entry
points with esbuild. The separate popup HTML is copied literally. Both pages
load in this order.

1. `theme-startup.js` applies a closed theme ID before paint. `fonts.css` loads
   the local faces from `themes/shared/`.
2. `ui/foundation.css` combines `components/foundation.css` (defaults, layout
   patterns, notices and dialogs) then `components/controls.css` (native elements,
   variants, keyboard and pointer states).
3. `themes/{celestial,parchment,oppenheimer}.css` supply semantic properties
   for the selected root. The [theme contract](themes.md) maps artwork, fonts,
   preference failures and registry IDs.
4. `style.css` follows the explicit `styles` list in the build. Shell and feature
   styles own placement and specialized faces. Shared pickers and menus own
   their final states. Oppenheimer's scoped Home composition comes last with
   its own local player. The toolbar loads only `popup.css` at this step.

For development, `writeStyles` also writes `foundation.css.map` and
`style.css.map` with the original source text. The gallery adjusts their
relative root. Release CSS has no map references. See the
[Inspector walkthrough](ui-editing.md#trace-add-site-from-click-to-confirmation).

Within these author styles, specificity precedes source order. Keep default
button borders and fills in `:where()` alongside hover and pressed paint.
A page should change its own layout without redefining all buttons.
Use the Inspector's matched rules to remove a conflicting declaration at its
owner. Shared `!important` rules preserve hidden content and reduced motion
against more specific layout or transition rules. See
[MDN on the cascade](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascade/Cascade).

## Isolation and packaging

The indicator resets its host with inline important declarations and places
styles inside an open shadow root. It ignores pointer input. Its selectors
stay inside the shadow tree and ordinary page selectors cannot reach its
children. Website code can alter or remove that DOM. It is never a trusted
input. No application CSS is injected into the site.

Follow the [extension CSP](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_Security_Policy)
and the stricter local manifest. Use packaged scripts and listeners. Avoid
inline handlers, dynamic code evaluation and remote scripts. Keep website
markup out of the extension document.

Edit source, then build tracked `extension/dist/`. Development maps and compiled
test modules under `lib/` stay out of the runtime inventory. The
[preview](../extension/preview/README.md) consumes build output in a separate
step under `.tools/`. Its fixtures and browser probes are outside the shipped
entries. The build verifies managed data and file references.
[Release tooling](firefox-private-release.md) separately checks the closed
versioned inventory and reviewer sources. A change to runtime filenames or
assets requires reviewing both lists. Never use retained releases for build output.
