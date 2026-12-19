# Start here to change the UI

On Windows, double-click [Preview Atlas.cmd](<../Preview Atlas.cmd>) to build
the working tree and open a fresh Firefox window. The preview starts on
Oppenheimer Home. Use **Settings → Appearance** to check the other themes.
Close the preview window and launch again to pick up source changes. See
[setup](../README.md#start-here-to-change-the-ui).

Find the label in the [UI map](ui-map.md). Each row gives the markup, variant,
style and handler. In Firefox Inspector, select the element, look for its ID or
`data-*` attribute, then check **Rules** and **Computed** for the declaration
that won. Force `:hover` to investigate paint. Use Tab to see actual keyboard
focus. Search source by ID and by visible text, for example
`rg -n 'add-site|addSite|Add site' extension/src/ui`.

## Where things live

```text
extension/
  manifest.json                Firefox entry points and permissions
  build.mjs                    HTML includes, stylesheet order, assets and bundles
  src/ui/
    app/                       shell, top navigation, route state and setup
    main.ts                    page wiring, refresh, navigation and command dispatch
    ui-text.ts                 {{key}} copy used by the shell and its includes
    components/
      controls.css             native buttons, fields, sizes, hover and focus
      foundation.css           type, spacing, notices, actions, dialogs and tables
      action-menu/             shared ellipsis, keyboard handling and placement
      bookmarks/               shortcut editor and sync comparison dialogs
      icon-picker/             selected icon and chooser
    pages/
      home/                    search, compass pins and pin chooser
      sites/                   directory, editor, submissions and edit recovery
      vault/                   pending changes and confirmation
      access/                  temporary requests, visits and contextual retry
      settings/panels/         individual Settings tasks
      popup/                   toolbar document, styles and shortcuts
    theme/                     stored choice and theme application
    destinations/              site data, editable drafts and receipts
    presentation/              display preferences and bookmark client
  src/{background,adapter}/    trusted Firefox messages and browser effects
  src/content/                 passive Journey label on websites
  preview/                     local gallery source, outside the shipped UI
  tests/ui/                    source-owner regression tests
themes/                        celestial, parchment, Oppenheimer and shared fonts
packages/core/src/             policy, validation and commit rules
```

Files with matching stems usually work together. `.html` describes static
structure, `.css` lays it out and `.ts` attaches events or builds repeated
items. The [development build](ui-architecture.md) maps both combined stylesheets
back to source. Click a file and line in **Rules** to open the original in
Firefox Style Editor. Save changes in the matching repository file, rebuild
and reload the temporary add-on. Release styles omit the maps.

## Trace Add site from click to confirmation

1. **Find the words.** [site-directory.html](../extension/src/ui/pages/sites/site-directory.html)
   has `<button id="add-site" type="button">{{addSite}}</button>`.
   Edit `uiText.addSite` in [ui-text.ts](../extension/src/ui/ui-text.ts).
   Search for other consumers before changing a shared key. The dialog's
   **Add site** submit button has its own label in
   [site-editor.html](../extension/src/ui/pages/sites/site-editor.html).
2. **Follow the rule.** Inspect **Add site** (`#add-site`). The `button` link
   opens [controls.css](../extension/src/ui/components/controls.css#L11).
   The adjacent `:where(button)` sets the ordinary surface and border.
   Hold the button and check **Computed** for the selected tint and accent
   border. Release to return to the hover fill. For spacing,
   select its parent `.sites-toolbar`. The link opens
   [site-directory.css](../extension/src/ui/pages/sites/site-directory.css#L10),
   where `margin: var(--space-3) 0` tightens the row on Sites alone.
3. **Find the action.** [sites-page.ts](../extension/src/ui/pages/sites/sites-page.ts)
   binds the click once inside `initializeSites`. It calls `editor.begin()`.
   [createSiteEditor](../extension/src/ui/pages/sites/site-editor.ts) owns
   `begin`, `revealEditor` and `stage`. It checks availability, retains an
   unfinished edit and uses `workflow.session.setDraft`. The native dialog
   lifecycle uses [nativeDialog](../extension/src/ui/components/dialog.ts) through
   [createSiteDialog](../extension/src/ui/pages/sites/site-dialog.ts).
4. **Follow the save.** Submitting `#site-form` validates the edit and calls
   [workflow.submit](../extension/src/ui/pages/sites/site-workflow.ts).
   [Site submissions](../extension/src/ui/pages/sites/site-submissions.ts) keeps
   the intended details for recovery. A permission addition sends `PROPOSE_SITE`
   through `options.propose` → [main.ts](../extension/src/ui/main.ts) → Firefox
   adapter and Core. On acknowledgement, keep the directory position and
   provide **View Vault**. An uncertain reply requires verification before retry.
   Keep [strict removal](whitelist-removal.md) and display-only paths separate.
5. **Check the result.** Add a second site. Confirm each wait starts on its own
   save. [Vault](../extension/src/ui/pages/vault/vault.ts) sends `CONFIRM_POLICY`
   for a row or one `CONFIRM_SITES` for the reviewed ready sites. Verify the
   header count can include ready settings while the bulk count excludes them.

## Make a small edit

Paths below start in [extension/src/ui](../extension/src/ui) unless specified.
Keep IDs, data attributes and button types intact for paint-only edits.

| Visible change | Markup or component owner | Selector, variant or token | Behavior owner | Intended scope | How to verify |
| --- | --- | --- | --- | --- | --- |
| Ordinary button surface | [controls.css](../extension/src/ui/components/controls.css), Sites and popup templates | `:where(button)` background, currently `var(--surface)` | `sites-page.ts`, `popup.ts` | Ordinary commands across routes, including Close | Compare Add site, Close and popup shortcuts. The primary submit, quiet discard, selected views and pins keep their own faces. |
| Primary hover | Same CSS, `site-editor.html`, `vault.html` | `.primary:where(:enabled:hover)` | `site-editor.ts`, `vault.ts` | Enabled primary actions only | Compare the Add site submit and a ready Confirm with Close. Hold and release. A waiting row offers no confirmation. |
| Center and wrap the five routes | `app/top-navigation.html` and [top-navigation.css](../extension/src/ui/app/top-navigation.css) | Adjust `.sidebar-nav` gaps and compact grid together. Reserve a stable space beside Vault for `#vault-ready-count`. | `app/top-navigation.ts` renders status. `main.ts` restores positions. | One header across all routes and themes | Vary the ready count in the gallery. Compare all five routes at fixed zoom and width, including a first visit to Settings. Tab through the header. Check Parchment at 2560 × 1440. |
| Blended controls | `components/controls.css` and `pages/settings/settings.css` | Use `.text-button` for quiet commands and `.line-navigation` for horizontal groups. Change ink on hover and press. | Each native button retains its handler | Keep the local view marker separate from the active route color | Hold, release, move away and Tab. Check for a clear persistent selection and a separate focus ring. No filled hover boxes or text underlines. |
| Surfaced controls | `components/controls.css` | Keep the ordinary face or choose `.primary` for the commit. Change the existing fill or border on enabled buttons. | Existing command owner | Use `.destructive` for loss. Adding `.text-button` makes it blended. | Check bounds and label placement while holding, then check disabled and busy states. |
| Shared theme background | [Oppenheimer palette](../themes/Oppenheimer/theme.css) and `app/shell.css` | Start with `--page` and `--page-background`. Follow `--page-home-background` and `--page-workspace-background` to the body. | `theme/theme.ts` selects the palette | Keep Home composition in `home.css` and shared field, card and menu colors in the palette | Compare Home with the directory, an open menu, Access and Settings. Check contrast and compact Home. |
| Sites toolbar spacing | [site-directory.html](../extension/src/ui/pages/sites/site-directory.html) and its sibling CSS | `.sites-toolbar` margin, currently `var(--space-3) 0` | `site-directory.ts` and `sites-page.ts` | Space above and below this row | Compare search and filter at desktop and 320 px. Button padding, dialog footer and Settings spacing stay put. |
| Add site label | Same template, [ui-text.ts](../extension/src/ui/ui-text.ts) | `{{addSite}}` → `uiText.addSite` | `sites-page.ts` binds `#add-site` | Directory trigger | Search for all uses, then rebuild and click. The dialog heading and submit label have separate copy. |
| Settings row layout | `pages/settings/settings.css`, `panels/waiting-times.css` | `.setting-row`, `.duration-input` and the `settings` container query | `panels/waiting-times.ts` binds both protected forms | Access & protection and Advanced → Journeys | Try exact decimal seconds. Collapse a Journey edit and return to it. Save changes once and check current values and View Vault. |
| One palette | [Parchment](../themes/parchment/theme.css) | `--control-border`, `--hover`, `--selected`, `--focus` | `theme/theme.ts` applies the saved ID | Parchment only | Run the contrast test. Check hover, selection and focus together. Switch themes with an unfinished edit and inspect the popup. |
| Find a live rule | Temporary development build, **Inspector → Rules** | Select `#add-site` or its parent, follow the source link to **Style Editor** | [build.mjs](../extension/build.mjs) records CSS sources | Original file in this checkout | Compare the declaration with the repository file. Edit there, rebuild, reload the add-on and reopen the page. Signed styles omit maps. |
| Change illustration | [Theme assets and credits](themes.md) | Follow the consuming `url()` | Home renderer | Theme-specific artwork | Edit [source artwork](screenshots/README.md#parchment-artwork) before export. Check Home at zoom, pin focus, reduced motion and asset inventory. |

[Firefox edit trials](evidence/ui-conventions/edits.md) cover the shared surface
and Sites-only margin. Use the [map](ui-map.md) for the other consumers.

### Add an ordinary control

For a compact ordinary action use a native button inside the feature's existing
`.actions` group. This example gives the Diagnostics export button an explicit non-submit type.

```html
<button type="button" id="export-diagnostics" class="size-small">{{exportJson}}</button>
```

Use the feature's `const element = within(root)` and bind once in its initializer,
as [initializeDiagnosticsPanel](../extension/src/ui/pages/settings/panels/diagnostics.ts)
does with `element('export-diagnostics').addEventListener('click', …)`.
Give a new action a distinct ID and descriptive verb. Use `type="submit"` only
for the form's submit action. Use [existing variants and states](ui-design.md)
and the existing command path. Add a gallery example when introducing a pattern.

## Run and inspect

Use Node 24 and [install locked dependencies](../extension/README.md#build-and-load)
once. From the repository root in PowerShell, run

```powershell
npm.cmd --prefix extension run build
npm.cmd --prefix extension run preview:ui
node --test extension/tests/ui/sites/site-directory.test.mjs extension/tests/ui/components/visual-contrast.test.mjs
```

Open the printed local URL in Firefox. In the [gallery](../extension/preview/README.md),
choose **Sites and dialogs**, open Add site, type, switch theme and width, and
try a failed save. Tab to actions and check Escape and focus return.
Gallery-only edits need just the preview command.

For real browser behavior use a disposable profile. At `about:debugging#/runtime/this-firefox`
choose **Load Temporary Add-on**, select `extension/dist/manifest.json` and open
a new tab. Rebuild, reload the add-on and reopen the page after source changes.
Check the edited route, toolbar, 200% zoom and an adjacent route. The
[Firefox comparison](evidence/ui-clarity/README.md) includes repeatable commands
and matched images. Use the [verification tiers](development.md#verification-tiers)
for changes spanning features. Keep the everyday profile and retained builds intact.
