# Atlas Firefox design guide

Use the [UI map](ui-map.md) to find a control and the [production gallery](../extension/preview/README.md)
to exercise it. [Architecture](ui-architecture.md) covers the cascade and
state boundaries. [Evidence](evidence/ui-overhaul/README.md) records the scope of testing.

## Choosing the pattern

These conventions are Atlas interpretations of the linked guidance. The
particular spacing scale, typography, artwork and sizes are project choices.
The accessibility table gives our WCAG 2.2 AA targets.

| Principle and source | What it means in Atlas | Owner | Check and exception |
| --- | --- | --- | --- |
| [Consistency and recognition](https://www.nngroup.com/articles/ten-usability-heuristics/) | Familiar actions should stay recognizable. Bind each role to the same native element and variant below. Keep the ellipsis visible beside a row, category or result. | `components/controls.css`, `components/action-menu/` | Compare the three triggers before hover, then open with the keyboard. Right-click is an additional shortcut. |
| [Hierarchy and grouping](https://www.nngroup.com/articles/principles-visual-design/) | Put the task title first and related items close together. Use `.section-heading`, `.columns`, `.actions` and `.workflow-footer`. Choose 4/8 px within a group, 12/16 between items and 24/32 between sections. | `app/shell.css`, `components/foundation.css` | Compare Sites and Vault and check wrapping. Home reserves quiet space around the pins. |
| [Scale and contrast](https://www.nngroup.com/articles/principles-visual-design/) | Use serif titles, 16 px body sans, 15 px controls, 14 px supporting copy. Reserve monospace for technical output. Wrap names and hostnames. | Foundation type tokens and `themes/shared/` | Read long labels at 200%. Pin labels can shorten inside fixed artwork when their full accessible name remains available. |
| [Action prominence and labels](https://design-system.service.gov.uk/components/button/) | Name the outcome. **Add site** opens the editor and its submit button starts that site’s wait. **Confirm** in Vault applies the change. Use one primary action for the current decision. | `ui-text.ts`, feature HTML and renderers | Read buttons without the surrounding text. The popup needs no primary action. Independent requests each need their own action. |
| [Status and recovery](https://www.nngroup.com/articles/ten-usability-heuristics/) | Explain the outcome beside the work. Disable conflicting operations while saving. Preserve input and distinguish failure, uncertain outcome and conflict. | `components/feedback.ts`, Sites editor and workflow, bookmarks | Simulate a failed save and reopen the same edit. Check the original request remains after failed cancellation. Unknown command outcomes require reconciliation. |
| [Empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/) | Explain what belongs here and the next step. An empty catalog points to Add site. A Home search miss offers Add site with a safe prefill. A directory miss suggests clearing the filter. Loading or unavailable data must never claim zero results. | `app/data-view.ts`, `pages/sites/site-directory.ts`, Access, Vault and Diagnostics renderers | Try empty, filtered, loading, rejected and recovered reads. A short Appearance panel needs only its actual settings. |
| [Minimalism and error prevention](https://www.nngroup.com/articles/ten-usability-heuristics/) | Keep the decision, changed scope and consequence visible. Use disclosures for additional addresses, subdomains and source details. | Site editor, `components/destination-change/`, Vault and Settings panels | Compare collapsed and expanded states. Never hide a blocking error, permission change or deadline behind technical details. |
| [Theming](https://carbondesignsystem.com/elements/themes/overview/) | Express meaning through shared properties such as `--hover`, `--selected`, `--focus` and `--error`. Theme files supply values. | [Theme contract](themes.md), component owners | Switch all three themes while editing. Oppenheimer has a scoped Home composition. Both compass themes keep steady pin faces. |

## Shared controls and dialogs

Default height is a 40 px minimum. Use `size-small` (32) in dense rows and
`size-large` (44) for a prominent task. Height and consequence are independent.

Choose the family from the resting appearance and purpose.

- **Blended controls** include global and Settings navigation, quiet text
  actions and the ellipsis. Change text or icon color while hovering and
  pressing. Keep the underlying page visible. An open menu may mark its
  trigger with a persistent surface.
- **Surfaced controls** include Add site, Save and confirmations. Vary an
  existing surface or border modestly. Keep bounds and label positions stable.
  Compass pins keep opaque faces and highlight the rim. Oppenheimer shortcuts
  use a faint grid-cell tint. Menu rows, results and pickers retain feedback
  across the whole target and an independent selected state.

Never underline application text, including links, held presses, selection
and forced colors. Keep dividers, input borders and focus outlines. Hover
ends on exit and press feedback ends on release. Current, selected and
expanded indicators last as long as their state. The keyboard outline stays
visible alongside them.

Preserve legible text when disabled. Use native `disabled` and guard in-flight operations in code.
Use `aria-busy` for busy actions such as bookmark sync, with nearby Working or
Saving feedback. Disable only for a real constraint such as unavailable
authority, an active save or a protected wait.

Choose emphasis by outcome. **Add site** and **Save changes** submit protected
terms directly. **Save details** applies display changes. For an explicit
removal of allowed addresses only, show exactly which addresses lose access
and what coverage remains before immediate removal.
A dialog footer shares available width among visible peers and wraps them as
needed. A single action stays intrinsic. Start destructive confirmation on Cancel. The shared [dialog](../extension/src/ui/components/dialog.ts) guards
dismissal and restores focus. A [field error](../extension/src/ui/components/field-error.ts)
belongs only to the invalid field and keeps its existing help.
An anchored popover shares its opener's modal context and closes when the
source is lost. Pickers mark the saved choice. Retain unsaved work for retry.

| Pattern | Semantics and variants | Interaction and state |
| --- | --- | --- |
| Link | Native `a[href]` for a location, including Skip to content | Tab and Enter. Use distinctive link color and weight, a clear destination and visible focus. |
| Action | Native button with an explicit type. Ordinary has a neutral surface. Use `.primary` for the decision’s commit, `.text-button` for quiet commands and `.destructive` for loss. Combine the last two for quiet discard. Size separately. | Enter or Space. Use the family's feedback and retain the action verb, including **End access** and **Cancel request**. |
| Navigation and views | Global and Settings buttons carry `aria-current="page"`. The Categories / All sites pair uses `aria-pressed`. | Tab between buttons and activate normally. Use the active color and a stable label width. Settings and directory views also use a leading edge. These are independent buttons with native keyboard behavior. |
| Field and choice | Labelled input, select, checkbox, radio group or pressed icon button. Use `.checkbox-label` to enlarge the clickable area. | Native editing, arrows and Space as appropriate. Show invalid field, associated explanation and focus. A selected icon keeps its heavier border under focus. |
| Search | Home combobox and listbox use `aria-activedescendant` and `aria-selected`. Sites needs real buttons because each result also has a menu. | Up/Down choose, Enter opens, Escape closes and returns to search. Tab out dismisses. Allow Tab into Sites actions. Retain the query. |
| [Menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/) | Named `⋯` sibling, `aria-haspopup="menu"`, `aria-expanded`, native popover and menu items | Enter, Space or Shift+F10 opens. Up/Down, Home/End move to available items. Escape restores the opener, Tab continues and outside clicks dismiss. No hover-only actions. |
| [Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Labelled native `dialog`, task content and `.actions.dialog-actions`. Small 360 px, normal 760, large 850. Shrink within the viewport and scroll inside. | Focus the task, keep Tab inside and restore the opener or a visible fallback. Escape uses the normal close safeguards, including preserving dirty site edits. Block conflicting dismissal during a save. Anchored choosers use nonmodal popovers. |
| Notice, status and disclosure | Plain text or `role="status"` for updates, alert for actionable failures. Native `details` with `summary` for extra detail. | Convey status in words. Announce phase changes and avoid reading out every clock tick. Enter or Space toggles a disclosure. A countdown never confirms anything. |

## Accessibility checks

Use [WCAG 2.2](https://www.w3.org/TR/WCAG22/) as the target. APG examples
above inform interaction choices. A passing palette test alone cannot establish
accessibility across artwork or assistive technology.

| Criterion | Rule and owner | Check and applicable limits |
| --- | --- | --- |
| [Keyboard](https://www.w3.org/TR/WCAG22/#keyboard), [names and state](https://www.w3.org/TR/WCAG22/#name-role-value) | Feature markup and shared event owners must expose a name, role and state. Use visible labels or name an icon by action and target. | Navigate without a pointer and check the accessibility tree. Use Alt + arrows for category ordering. The path-dependent input exception does not cover ordinary actions. |
| [Focus visible](https://www.w3.org/TR/WCAG22/#focus-visible), [obscuration](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum) | Controls use a 2 px focus outline. Shell, menus and dialogs keep focused controls in view. | Tab both ways past footers and open overlays, including a selected control. AA disallows entirely hiding focus behind author content. Aim for full visibility. Programmatic reading headings may omit a control ring. |
| [Text](https://www.w3.org/TR/WCAG22/#contrast-minimum) and [non-text contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast) | Theme owners target 4.5∶1 for normal text, 3∶1 for large text and 3∶1 for required control and state cues against adjacent colors. | Run `visual-contrast.test.mjs`, inspect composite backgrounds and forced colors. Inactive controls, incidental text and logos have exceptions. Unmodified browser-rendered controls have a non-text exception. |
| [Target size](https://www.w3.org/TR/WCAG22/#target-size-minimum) | Shared controls and menu triggers should fit at least a 24 × 24 CSS px square. | Measure the clickable area including an associated label. For undersized targets check the criterion's 24 px circle spacing test. Exceptions also cover equivalent controls, inline text, browser sizing and essential presentation. |
| [Reflow](https://www.w3.org/TR/WCAG22/#reflow), [text resizing](https://www.w3.org/TR/WCAG22/#resize-text) | Shell and page styles wrap and stack at 320 CSS px. Keep all tasks usable at 200% zoom. | Check document and inner widths, including errors and long domains. Allow local two-dimensional scrolling only where relationships require it, such as a diagnostics table. Text resizing excludes captions and images of text. |
| [Errors](https://www.w3.org/TR/WCAG22/#error-identification), [status messages](https://www.w3.org/TR/WCAG22/#status-messages) | Field owners name the problem in text and associate guidance. Feedback owners expose meaningful updates without stealing focus. | Submit a bad address and simulate failed or unavailable reads. Verify correction, retained values and recovery. Static help needs no live region. |

## Home

Search, visible shortcuts and the compass or orbital are the task. Avoid filling
free space with repeated directions. Keep meaningful focus, `/` for search
outside editable controls, ordinary gated site launches, explicit pin order and
the existing motion preferences. The [Home contract](home-organization.md)
and [everyday controls](everyday-controls.md) own saved presentation, category
actions, pin targets and bookmark behavior. Right-click a website pin or press
Shift+F10 to edit its shortcuts. Preserve a second entry in Advanced for
unpinned or disconnected sites. Explain deletion of synced Firefox toolbar
bookmarks before unpinning. Firefox manages folders and their contents.

## Settings and navigation

Home owns the prominent Atlas wordmark. Center **Home**, **Sites**, **Temporary
access**, **Vault** and **Settings** in that order on every page. Keep labels
beside their outline icons and use one current page. Leave room for keyboard
focus, deliberate wrapping and Parchment’s survey frame. Reserve a stable
slot for the Vault count. Count every confirmable item, including settings.
Only show and announce the count when it is positive.

Keep the canvas and related surfaces consistent across routes. Each theme
owns `--page-background` and its Home and workspace treatments in
`theme.css`. Oppenheimer derives both from `--page` in
[its palette](../themes/Oppenheimer/theme.css). Its asymmetric Home layout
and orbital stay local to Home. The Oppenheimer pin grid reveals its native
scrollbar on pointer entry or visible keyboard focus. It keeps the same width
when the pointer leaves.

Opening a category browses it. Opening a site goes through the gate. Use its
sibling menu for management. The [site editor](destination-polish.md) keeps
unfinished edits recoverable. On acknowledgement restore focus, preserve the
directory position and show a quiet deadline and **View Vault**.

Use a single Vault renderer and route for all entries. List ready items by
earliest expiry, then waiting items by earliest availability. Keep conflicts
actionable. Show actual scope, current and proposed settings, and material
consequences before confirmation. **Confirm all** captures the exact visible
set of ready site changes. Settings, bundled restoration and old batches each
require their own decision. Advancing time alone can never grant access.
When a row moves or disappears keep focus and pointer activation tied to the
intended item. Distinguish a verified empty list from loading and unavailable
states.

**Temporary access** groups intercepted sites, requests and visits. Show
exact addresses, fixed times and an appropriate request, confirmation, open,
cancel or end action. Keep retry beside the affected tab’s problem.
[Scope](firefox-stabilization.md) and [Journey
behavior](firefox-journey-polish.md) remain browser and Core decisions.

Settings has one reading column with three destinations. Its navigation sits
on the left at desktop width and above the panel on small screens. Keep the
selected panel’s heading plain. Align labels and short help on the left,
controls on the right, and stack rows when the column narrows.

- **Access & protection** opens by default. Group three Temporary access
  durations and two Vault durations under their own headings.
- **Appearance** always shows the theme. Only Oppenheimer exposes
  **Customize animation** with the existing particle, timing and color controls.
- **Advanced** uses native disclosures for Journeys, Firefox bookmark sync,
  Built-in block list, Troubleshooting and Diagnostics. Keep active Journey
  controls bound to one tab, context and Journey. Show a direct route to
  recovery even when the disclosure is closed. Keep privacy copy alongside
  scoped diagnostic export and clearing.

Show whole days, hours or minutes when evenly divisible, otherwise exact
decimal seconds. Keep the Journey step limit a positive whole number. Show
current values beside proposed ones. A changed form reveals **Discard
changes** and **Save changes**. Access and Journey forms submit independently.
Preserve a hidden edit with a return action and prevent a competing edit
until it is resolved. Saving uses the currently committed Vault wait and
window. Explain the wait and link to Vault on acknowledgement. Updating a
pending change retains the other proposed values and restarts only that
settings wait. Existing values stay in effect until confirmation.

## Online website icons

[Site marks](../extension/src/ui/components/site-mark/) use the exact hostname.
Visible items share page-local lookups. The optional display cache retains up
to 128 validated images of at most 64 KiB each for up to seven days. Reads
never extend freshness. New Firefox favicon observations can trigger refresh.

On a cache miss the UI tries the observed Firefox favicon, declared website
icons, then `/favicon.ico`. The final Google favicon lookup sends only the
hostname and size for eligible public hosts. Single-label names, IP addresses
and reserved/internal suffixes skip that service. Downloads omit credentials
and referrers, use fixed time limits and cap each response at one MiB.
Website markup stays out of Atlas. SVGs are passive images. Failure leaves
the bundled globe. No icon URL or image enters policy or diagnostics, and
an icon can never establish host equivalence or grant access.
