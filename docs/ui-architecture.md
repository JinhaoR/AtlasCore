# Where to edit the Firefox UI

Start in [extension/src/ui](../extension/src/ui). Look under the page where the element appears. A feature's HTML contains its fixed markup, its TypeScript creates dynamic children and handles events, and its CSS owns layout, interaction states and responsive rules. For example, the directory creates each site row in [site-row.ts](../extension/src/ui/pages/sites/site-row.ts) and styles it in the adjoining [site-row.css](../extension/src/ui/pages/sites/site-row.css).

## Application map

```text
extension/src/ui/
  main.ts                   connects pages, routes, commands and the visible-page refresh
  app/                      shell, top navigation, setup, history and refresh lifecycle
  pages/
    home/                   Home composition, search, compass and pin chooser
    sites/                  directory, categories, rows, details, editor and batch review
    access/                 Greylist and Journeys
    settings/               section navigation and individual panels
    vault/                  the single review of a frozen change, mounted in Sites or Settings
    popup/                  read-only Firefox toolbar popup
  components/               native control foundation and shared visible components
  destinations/             site catalog, address input, draft, metadata and workspace
  presentation/             category layout, bookmarks, pins and their existing storage clients
  theme/                    preference, legacy value handling and theme application
  assets/                   packaged extension marks
  startup.ts                first-paint route
  theme-startup.ts          first-paint theme
  ui-text.ts                static interface strings inserted at build time
```

[main.ts](../extension/src/ui/main.ts) mounts page owners, routes a command to the adapter and distributes its acknowledged view. One refresh loop drives the visible page. Each owner receives its root and holds its own fixed controls, rendered rows, or dialog state. Cross-page links pass actions or explicit mounting points. The existing destination workspace owns saved drafts. The Firefox bookmark owner serializes bookmark operations. Core still evaluates access, deadlines and confirmation. See the [rendering contract](ui-stability.md) and [directory editing contract](destination-polish.md).

## Component map

Paths below are relative to `extension/src/ui/`. Within an owner folder, names with several suffixes refer to files with the same basename. The test column names files under [extension/tests/ui](../extension/tests/ui) or an existing native Firefox scenario.

| What you see | Markup and behavior | Styles | Where to verify |
| --- | --- | --- | --- |
| Top navigation, brand and pending dots | [app/top-navigation.html](../extension/src/ui/app/top-navigation.html) and [TypeScript](../extension/src/ui/app/top-navigation.ts). `main.ts` owns the route | `app/top-navigation.css` | `app/startup-shell`, native Sites and Settings |
| Skip link, page frame and global feedback | `app/shell.html` and `main.ts`. `components/feedback.ts` presents command outcomes | `app/shell.css` for layout, page heading type and breakpoints, plus `components/foundation.css` for feedback | `app/viewport-scroll`, `app/ui-reliability`, `app/visual-polish` |
| First-run form and preset preview | [app/setup.html](../extension/src/ui/app/setup.html) and [TypeScript](../extension/src/ui/app/setup.ts) | `app/setup.css`, foundation | startup and curated-upgrade tests |
| Home title and collection status | [pages/home/home.html](../extension/src/ui/pages/home/home.html) and [TypeScript](../extension/src/ui/pages/home/home.ts) | `pages/home/home.css` | `home/home-model`, `app/ui-stability` |
| Home search and suggestions | [pages/home/search.html](../extension/src/ui/pages/home/search.html) and [TypeScript](../extension/src/ui/pages/home/search.ts) open sites through the ordinary navigation gate | `pages/home/search.css` owns the Home field. `components/search-results.ts` and its CSS own the site label, hostname and option treatment shared with directory search. | `home/home-organization`, native Home |
| Compass, pins and chooser | [pages/home/compass.html](../extension/src/ui/pages/home/compass.html) and [TypeScript](../extension/src/ui/pages/home/compass.ts), `compass-motion.ts`, `pin-chooser.html/.ts` | adjoining `compass.css` and `pin-chooser.css` | `home/compass-motion`, `home/pin-status`, native compass scroll |
| Website marks and Atlas icons | `components/site-mark/site-mark.ts` owns the observed images and cache lifecycle. [components/icon/icon.html](../extension/src/ui/components/icon/icon.html) and [TypeScript](../extension/src/ui/components/icon/icon.ts) own the sprite and SVG builder | adjoining `site-mark.css` and `icon.css` | `components/website-icons`, `components/website-icon-cache` |
| Categories, All Sites hierarchy and directory search | [pages/sites/site-directory.html](../extension/src/ui/pages/sites/site-directory.html) and [TypeScript](../extension/src/ui/pages/sites/site-directory.ts), `directory-model.ts`. `category-grid.ts` builds category tiles, `category-organization.ts` handles layout, ordering and icons | `site-directory.css`, `category-grid.css`, shared search results | `sites/site-directory`, `sites/category-grid`, native Sites |
| Openable site row | `pages/sites/site-row.ts` builds the open and menu targets. `site-directory.ts` supplies the actions | `pages/sites/site-row.css` | `sites/site-directory`, `app/management-navigation`, native Sites |
| Site and category menus | [pages/sites/site-actions.html](../extension/src/ui/pages/sites/site-actions.html) and [TypeScript](../extension/src/ui/pages/sites/site-actions.ts) own available commands. `components/action-menu/action-menu.ts` owns invocation, keyboard movement, dismissal and focus return | `components/action-menu/action-menu.css` | native Sites keyboard and context-menu workflow |
| Site details and Add/Edit Site | [pages/sites/site-dialog.html](../extension/src/ui/pages/sites/site-dialog.html) and [TypeScript](../extension/src/ui/pages/sites/site-dialog.ts) handle the native dialog. `site-details.html/.ts` and `site-editor.html/.ts` own their contents. `site-editor-fields.ts` binds native fields and validation | `site-details.css`, `site-editor.css`, foundation | `sites/editor-navigation`, `sites/subdomain-editor`, `sites/editor-persistence` |
| Resume edit, pending count and review | [pages/sites/pending-changes.html](../extension/src/ui/pages/sites/pending-changes.html) and [TypeScript](../extension/src/ui/pages/sites/pending-changes.ts), `site-review.html/.ts`. `site-workflow.ts` coordinates the existing workspace | `pending-changes.css`, `site-review.css` | `sites/destination-batch`, native three-site workflow |
| Draft recovery | [pages/sites/draft-problem.html](../extension/src/ui/pages/sites/draft-problem.html) and [TypeScript](../extension/src/ui/pages/sites/draft-problem.ts). `site-workflow.ts` owns the retry operations | adjoining `draft-problem.css`, foundation feedback and actions | `sites/editor-persistence`, `app/ui-reliability` |
| Change comparison in Review and Vault | `components/destination-change/destination-change.ts` builds site comparisons. `pages/vault/vault.html` and `vault.ts` own the timing comparison. | `destination-change.css` owns the site summary. The shared `change-comparison` table in `components/foundation.css` also styles the timing table in Vault. | `app/management-navigation`, `sites/destination-batch` |
| Waiting in Vault and confirmation | [pages/vault/vault.html](../extension/src/ui/pages/vault/vault.html) and [TypeScript](../extension/src/ui/pages/vault/vault.ts) render the same element in either host. `vault-presentation.ts` formats the existing review | `pages/vault/vault.css` | `app/ui-stability`, `sites/destination-batch`, native Settings and Sites |
| Greylist and Journey rows | [pages/access/access.html](../extension/src/ui/pages/access/access.html) and [TypeScript](../extension/src/ui/pages/access/access.ts). `home-access.ts` projects the current adapter view | `pages/access/access.css` | `access/greylist-journeys`, native Greylist controls |
| Settings sidebar and section headings | `pages/settings/settings.html`, `settings-navigation.html/.ts`. `settings-page.ts` connects the panels | `pages/settings/settings.css` | `app/management-navigation`, native Settings |
| Waiting times | [pages/settings/panels/waiting-times.html](../extension/src/ui/pages/settings/panels/waiting-times.html) and [TypeScript](../extension/src/ui/pages/settings/panels/waiting-times.ts) and `pages/settings/settings-model.ts` | `components/foundation.css` owns fields. `panels/waiting-times.css` lays out each duration and its unit. | `settings/settings-model`, native Settings |
| Appearance | `pages/settings/panels/appearance.html`. `theme/theme.ts` applies preferences to the control page and popup | `components/foundation.css` owns the field. The selected theme supplies its palette. | `components/themes`, native Settings |
| Bookmarks and shortcuts | `pages/settings/panels/bookmarks-shortcuts.html` and `settings-page.ts` own the Settings shortcut opener. It uses the same editor session as the Home pin chooser. [components/bookmarks/bookmark-editor.html](../extension/src/ui/components/bookmarks/bookmark-editor.html) and [TypeScript](../extension/src/ui/components/bookmarks/bookmark-editor.ts) and `bookmark-sync.html/.ts` own the dialogs and their commands. | adjoining `bookmark-editor.css` and `bookmark-sync.css` | `home/home-bookmarks`, `extension/tests/bookmark-sync.test.mjs`, native bookmark workflow |
| Category icon picker | `components/icon-picker/icon-picker.ts` creates and controls the keyboard grid | `components/icon-picker/icon-picker.css` | `components/category-icons`, native Sites |
| Built-in block list, troubleshooting and diagnostics | `pages/settings/panels/{managed-blocking,troubleshooting,diagnostics}.html/.ts` | Settings panels. `panels/diagnostics.css` owns the event table | `settings/diagnostics-panel`, `settings/preset-coverage`, native Settings |
| Toolbar popup | [pages/popup/popup.html](../extension/src/ui/pages/popup/popup.html) and [TypeScript](../extension/src/ui/pages/popup/popup.ts) read status and delegates navigation | `pages/popup/popup.css`, foundation | `extension/tests/toolbar.test.mjs`, native toolbar |
| Journey indicator on a website | [content/journey-indicator.ts](../extension/src/content/journey-indicator.ts) owns the passive indicator, its shadow DOM and its isolated styling | Inline in that same content script | Journey display tests |

## Common edits

| Change | Edit here |
| --- | --- |
| Site row hover background | [site-row.css](../extension/src/ui/pages/sites/site-row.css), the hover/focus-visible rule. Each theme can supply `--site-row-hover-weight`. |
| Make the Add Site form's primary button smaller | Change `size-large` on `#propose-site` in [site-editor.html](../extension/src/ui/pages/sites/site-editor.html). The directory's Add Site opener lives in `site-directory.html`. |
| Settings sidebar active state | The `[aria-current="page"]` rule in [settings.css](../extension/src/ui/pages/settings/settings.css). |
| Category icon picker border | The popover border in [icon-picker.css](../extension/src/ui/components/icon-picker/icon-picker.css). |
| Contextual menu spacing | Panel padding and item spacing in [action-menu.css](../extension/src/ui/components/action-menu/action-menu.css). |
| Parchment background | [Parchment theme.css](../themes/parchment/theme.css) and `themes/parchment/assets/`. The [background guide](../themes/README.md) specifies `workspace.webp` and `home.webp`. |
| Celestial background | [Celestial theme.css](../themes/celestial/theme.css) and `themes/celestial/assets/`, using the same two export names. |
| Oppenheimer orbital and background | [Home composition](../themes/Oppenheimer/home.css) places the shared shortcut grid beside the camera on desktop and above it on narrow screens. [Home behavior](../themes/Oppenheimer/home.js) frames and mounts the player. [Appearance](../themes/Oppenheimer/appearance.js) saves its settings, and [theme.css](../themes/Oppenheimer/theme.css) owns the navy background and edge tracks. |
| Vault waiting state | [vault.ts](../extension/src/ui/pages/vault/vault.ts) chooses the visible status. [vault.html](../extension/src/ui/pages/vault/vault.html) and [vault.css](../extension/src/ui/pages/vault/vault.css) own its structure and appearance. |
| Settings section heading type | The `.settings-card > summary, #settings #vault-heading` rule in [settings.css](../extension/src/ui/pages/settings/settings.css). |

## Shared conventions

Review and Vault own their action markup and handlers. The `workflow-footer` class in `components/foundation.css` owns the divider, spacing and narrow wrapping. The `workflow-title` class in `app/shell.css` sizes their standalone headings.

Use the native element and the existing [foundation stylesheet](../extension/src/ui/components/foundation.css) for buttons, fields, labels, checkboxes, dialog geometry, disclosures, dividers, feedback, focus and disabled states. Buttons default to primary. `secondary`, `text-button` and `destructive` express consequence. `size-small`, the normal default and `size-large` give 32, 40 and 44 px controls. Dialog widths are 360, 760 and 850 px. Duration inputs combine an ordinary numeric field with a unit select. The canonical spacing steps are 4, 8, 12, 16, 24 and 32 px. Status with an operation outcome uses [feedback.ts](../extension/src/ui/components/feedback.ts). The directory's pending actions, a Vault deadline and a transient failure each retain their own meaning and accessible labels.

The [shell](../extension/src/ui/app/shell.html) includes static fragments from these owners. The [build](../extension/build.mjs) expands relative includes, substitutes escaped interface strings and concatenates the explicitly listed owner styles. Firefox receives a complete HTML document and the existing stylesheet URLs before first paint. If you add an owner stylesheet, add it to the build list. Edit existing controls in their feature folder. Run the [development build and relevant tests](development.md#verification-tiers) to regenerate `extension/dist/`.

## What changed in the ownership pass

| Former source | Previous size | Current editing surface |
| --- | ---: | --- |
| `sites.ts` | 956 lines | The 153-line `sites-page.ts` connects the directory, dialog, editor, review and workflow. The openable row has 47 lines of TypeScript and 55 lines of CSS. |
| `main.ts` | 707 lines | The 320-line coordinator mounts pages and owns routing, refresh, command replies and focus across pages. |
| `assets/index.html` | 331 lines | A 40-line shell includes fixed markup from owners beside the corresponding TypeScript. |
| `assets/style.css` | 786 lines | The build joins 28 owner stylesheets into the existing runtime URL. The native control foundation is also shared with the popup. |

Firefox comparisons covered four screens at three window sizes in Parchment and Celestial. The [Add Site comparison](screenshots/ui-ownership-form.png) shows the shared form label weight and spacing. The [bookmark dialog comparison](screenshots/ui-ownership.png) shows its narrower footer. At a 520 px viewport the footer's scroll width went from 494 to 486 px, matching its 486 px container. The sampled popup styles matched the baseline.
