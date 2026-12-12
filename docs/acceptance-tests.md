# Atlas Core acceptance scenarios

## Home motion and access overview

Run `compass-motion.test.mjs` against the built extension. Verify angle unwrapping,
sample-frequency/radius independence, reversals, paused release, coarsened pointer
timestamps, speed limits and frame-rate-independent friction. Native
`python extension/scripts/firefox_compact_home.py --home-motion-only --signed-baseline 0.2.6`
checks the ring gesture, matching compass/pin rotation, upright logos, settling,
Escape, reduced motion and activation after dragging. `--home-motion-baseline
--addon-dir <checkpoint-runtime>` records the previous presentation separately.

Home must have no Current tab access control or implicit selected-tab Journey
strip. Opening a pin must not choose Home's access context; explicit request
links still select their exact owner. Greylist pending/grant rows fit two at
desktop width, scroll beyond that without changing the surrounding geometry, and
show the count next to their heading. Journeys remain separate and visible even
if their context was previously selected. Unavailable authority keeps its truthful
message and disables actions. Check normal, short, narrow and 125–200% zoomed
Firefox windows without horizontal overflow. Existing policy, configuration,
access terms, pin order, bookmarks and layout remain unchanged.

See [evidence and fixture limitations](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/home-motion/README.md). Native
status/launch replies in this focused layout fixture are injected only into the
test control page; they do not establish new authorization behavior.

## Browser navigation failure recovery

For a selected context whose Firefox navigation fails before a request, show a
navigation error and explicit site-home retry instead of “Choose a tab.” Retry
uses the existing gate: unknown hosts remain Greylist, Blacklist wins, and allowed
hosts or valid existing grants can proceed. No retry creates or renews a grant,
widens apex/www scope, changes saved policy/settings or substitutes another tab.
An expired grant returns to Greylist; a newer gate result wins over an older
launch rejection. Unavailable authority and failed document removal keep actions
disabled. Diagnostics contain closed failure codes, never raw browser errors or
private URL parts. [Evidence](evidence/navigation-failure/README.md).

Run `navigation-failure.test.mjs` against the built extension, and native
`python extension/scripts/firefox_compact_home.py --navigation-failure-only
--signed-baseline 0.2.6` in disposable Firefox. The native fault is injected;
the HTTP retry, Core decisions and explicit wait/confirmation are real.

## Everyday interaction refinement

[Evidence](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/ux-toolbar-refinement/README.md) covers cursor-following
category drag/insertion before save, cancellation, ring dragging with bounded
friction, reduced motion, icon-picker keyboard focus, Vault inside Settings and
quiet empty drafts. Check native zoom and internal scrolling without horizontal
overflow or changes to saved order/authority.

Toolbar synchronization connects with one permission action and no initial
preview. Only direct supported toolbar bookmarks participate; folders and their
contents remain untouched. Verify additive connection, duplicates, exact URLs,
both directions of editing/order, explicit unpin deletion, repin, folder moves,
permission loss, dirty-editor conflicts, failed journal persistence, uncertain
native creation and restart. Bookmark membership never authorizes navigation.
Legacy folder records remain readable; older builds cannot read toolbar records.

## Direct Home category grid

[Current contract and evidence](home-organization.md#current-home-category-grid-2026-11-10):
all visible nonempty categories render in one scroll pane; native drag and Alt +
arrows save order without opening sites. Escape/outside release cancel. Settings
provides visibility and local icon picking, with acknowledged saves, failure retry
and cross-page CAS conflict protection. Verify reload/restart, hidden and empty
preferences, legacy history fallback, custom categories, 30-category overflow,
125–200% zoom, unchanged pins/authority and quiet idle rendering. The directory,
address form and customization modal are intentionally replaced.

## Compact Home presentation

See [the current compact Home contract](compact-home.md). Bookmark validation and
atomic presentation CAS tests cover exact URLs, credential/scheme rejection, order,
parent lifecycle, failed/uncertain writes, conflict review and restart. Category
inspection must never write saved visibility/collapse or confer authorization.
Native `firefox_compact_home.py` covers 0/1/6/8/10/overflow pins, hover/keyboard,
rotation cancellation, conflicting control pages, failed saves, browser zoom,
actual gated bookmark navigation and existing Greylist confirmation/deadlines.
`--extras-only` covers long page lists, unavailable/duplicate icons and 30 crowded
categories. Screenshots and sanitized measurements are in `evidence/compact-home`.
No synthetic fault result establishes a fix for the historical INTERNAL_ERROR.

## Post-0.2.1 rendering regression

See [the engineering review](ui-engineering-review.md). Verify batch evaluation
matches individual decisions for invalid input, Blacklist collisions and scopes,
without mutation or retained authority. Directory outcomes must change with the
policy even when metadata and row identity stay the same. Filters must not reuse
an old Whitelist classification after Blacklisting.

In isolated Firefox, compare the checkpoint and development build: directory
row contents remain inside content-sized tracks at narrow widths and 125/150/200%
zoom; long labels and thirty categories scroll without overlap. Saved hidden
categories must not flash as visible defaults during reload. Pending initial
reads use status/placeholder feedback; failed queries still show recovery and
disable browsing actions. Retry, layout-save failures, restart, pin ordering,
entry-point selection and stale-reply fences retain their existing behavior.
Repeated category/section visits must preserve icon nodes and avoid refetching
unchanged icons. Test-only probes are confined to disposable runtime copies.

## Firefox Home/new-tab integration (0.2.1)

Use [the experiment's native fixture and report](firefox-home-newtab-poc.md).
Verify relative URLs across generated profiles, Ctrl+T/+ address-bar typing after
Firefox's first-use notice, Home/new-window actions, full restart with restore
on/off, policy-managed fresh install and signed-baseline upgrade. Pinned launches
must still reach the ordinary gate; Blacklist/Greylist denials must prevent the
local server request and create no grants. Ordinary build/release manifests must
use only the two approved bare relative paths, with no new permissions.
Distinguish stable temporary-overlay evidence from persistent
unsigned Nightly tests and future signed-update confirmation behavior.

## Startup and viewport repair (0.2.1)

Use the [owning repair report](startup-layout-0.2.1.md) and retained native evidence.
Compare first tab, reopen, restart, view navigation and category revisit separately.
The initial shell must paint without optional assets; delayed first-view evidence
must show truthful loading and reserved geometry. Repeated icons retain nodes and
use the bounded optional asset cache without permission inputs. Corruption, expiry,
quota failure and private-context disabling retain fallback behavior.

Crowded categories and pins must scroll inside desktop workspaces, leaving the
introduction and category controls fixed. Editor, complete review, Vault and Settings
content remain keyboard reachable. Small/short/125/150/200% zoom layouts must fall
back to normal flow without horizontal overflow. The Home dialog remains bounded,
keeps Close and feedback visible, prevents underlying focus, supports Escape and
preserves category/scroll/draft context. Save failure retains requested changes;
retry and two-page CAS conflicts must keep acknowledged persistence semantics.
Signed 0.2.0 upgrade/restart/rollback must preserve policy, settings, pins, categories,
drafts and original request/grant/proposal deadlines. Prior releases stay unchanged.

## Visual redesign (0.2.0)

The [management-workspace pass](management-ux-0.2.0.md) must preserve an unfinished
editor while switching directory/review, with review restored after asynchronous
draft loading on reload. Errors and retry controls remain outside collapsed
review; unknown save outcomes must not claim success or a definite failed write.
Display-only saves use their existing acknowledgement path. A complete batch
retains one frozen Vault wait and explicit confirmation. Settings section changes
preserve edited fields, and Diagnostics works even if GET_VIEW fails. Native
checks cover these paths, exact scopes, narrow Back navigation, keyboard/zoom,
existing CAS conflicts/restart, and the full ordered pin overflow.

The [second-pass refinement](visual-refinement-0.2.0.md) additionally verifies
category Back/Forward/reload without layout writes, workspace filtering without
altering collapse preferences, locally bundled fonts/licences/hashes, shared lazy
directory icons and matched 1586 × 992 screenshots of all principal surfaces.

The [visual report](visual-redesign-0.2.0.md) owns the surface inventory and native
evidence. Preserve saved pin order, all categories and exact entry points across
the static compass, overflow grid and narrow layout. Category shortcuts reuse
nodes, follow saved category identity/order and do not expand or persist layout
changes. Existing category controls, Sites/editor/draft/Vault, access summaries,
recovery and diagnostics retain their behavior. Verify real Firefox widths and
zoom, many pins, long labels, missing favicon fallback, keyboard/focus/caret,
failed saves and reload/restart. Compare idle DOM mutations, writes and navigation
timings with the preserved pre-change runtime. Assert readable token contrast;
do not equate those checks with complete accessibility certification. Runtime
authority, permissions, storage, asset providers and background work must remain
unchanged. Fixtures and fault injection must stay outside the shipped bundle.

## Final quality pass (0.1.19)

The [owning report](quality-pass-0.1.19.md) records matched measurements and limits.
Required regressions preserve every authoritative field during structural
comparison, nested snapshot immutability and full repository validation. A tab
read rejected after a recorded context closure must retire its obsolete arrival;
a read failure in a live context must remain visible and remove unverified content.
Diagnostic persistence must sanitize and bound data, survive background restart,
make no healthy-idle writes, coalesce bursts and report failed retention without
changing authority. UI checks cover one active editor, reversible staged review,
preserved durable drafts/caret, and obsolete diagnostic replies. Native fixtures
exercise real Vault/Greylist waits, restart, failed local saves, keyboard/zoom and
extended accumulated-history/tab-lifecycle behavior. No fault injection proves
the cause of the user's unreproduced intermittent exception.

## Focused runtime reliability investigation (0.1.19)

The [owning analysis](firefox-storage-reliability.md#focused-0119-reliability-investigation-2026-10-30)
distinguishes semantic denials, caught controller faults, pending storage,
adapter/background exceptions and process crashes. Required regressions:

- A throwing diagnostic observer cannot change the conservative controller result,
  consume pending work or replay a confirmation.
- Queue progress remains readable during held storage; completion stays serialized.
- Runtime records are bounded/deduplicated; export includes only allowlisted
  classes and exact own-background numeric locations, never raw stack/message/URLs.
- Failed view projection is separately reported and does not turn healthy Core
  into INTERNAL_ERROR. Presentation never supplies replacement authority.
- Native `--long-reliability-only`: synthetic expired/stale Access history and
  2,500 ended Journeys, five-minute real idle loop, repeated Whitelist navigation,
  actual held IndexedDB transaction, concurrent tab close, UI lifetimes and a new
  background owner. No stale permission, unexplained fault or persistent queue.
- Native `--internal-fault-only`: injected controller exceptions record precise
  safe locations; explicit Recovery preserves policy and original frozen terms;
  actual background unhandled rejections are reported independently.
- Existing `--storage-reliability-only`, controller, repository, conflict and
  unknown-write cases remain required. None of these injections establishes the
  cause of the user's actual intermittent exception or a physical Firefox crash.

See `docs/evidence/reliability-investigation-0.1.19.json` for executed results and
limitations. No everyday profile, release installation or signing is involved.

The [0.1.19 engineering review](engineering-review-0.1.19.md) adds parity checks
between history-heavy summaries and individual Core decisions, including invalid
expired records and rollback. Native evidence covers empty-workspace work counts,
truthful unavailable Home copy, 60-item drafts, repeated page lifecycles, UI races
and explicit internal-fault recovery. Authorization/persistence regressions remain
required; see [verification tiers](development.md) for scoped iteration commands.

## Immediate Whitelist removal (2026-10-30)

Current verification passes **239 Core / 507 extension tests**, both typechecks
and build. [The removal contract](whitelist-removal.md) and
[evidence](evidence/whitelist-removal-0.1.19.json) cover strict Core-validated
subtractions, review without waiting, stale/concurrent and persistence failures,
frozen pending proposals, no automatic replay and no authority from receipts.
Native Firefox159 verifies immediate exact/alias removal, retained-content
withdrawal, two full restarts, real mixed-batch waiting and scope addition/removal.
Additions, Blacklist changes and mixed batches retain Vault; old frozen proposals
are not silently converted to immediate changes.

## Idle internal-fault diagnosis (2026-10-30)

**229 Core and 490 extension tests pass**; both TypeScript checks and the build
pass. [The owning investigation](firefox-storage-reliability.md) and
[evidence](evidence/firefox-internal-fault-0.1.19.json) distinguish the unidentified
user trigger from deliberately injected exceptions. Native Firefox 159.0 compares
preserved 0.1.18/current 0.1.19 with two idle errors, real saved grants/proposals,
zero failed commits, actual content removal, explicit Recovery and unchanged
policy/deadlines. Only current code retains operation/stage/class diagnostics.
Unit tests cover hostile getters/privacy, fresh-open faults, no automatic retry,
queued confirmation rejection, unresolved commit identity and stale-cause
exclusion. Recording diagnostics never changes authority or recovery eligibility.

## Destination editor follow-up and optional scopes (0.1.19)

The [editor report](editor-reliability-0.1.19.md) and
[scope contract](whitelist-scopes.md) own the current requirements. Verification
passes **222 Core and 486 extension tests**, both TypeScript checks and the normal
development build. Existing exact policies and runtime workflows keep their
original semantics; only deliberately selected long-term scopes extend matching.

- An untouched/restored Add form can switch to a selected committed destination.
  Meaningful raw input/options, save failures and conflicts cannot be discarded.
  Review previews staged terms with an open editor, but Submit cannot include
  unstaged fields or skip acknowledged persistence/current Core validation.
- Bursts save the newest raw editor with bounded queued writes. Stage/receipt
  barriers remain ordered; stale callbacks cannot overwrite newer work. Terminal
  receipts keep storage validation without unused outcome checks during display.
  Unchanged policy contents do not trigger full preset-coverage recomputation.
- Exact Whitelist remains the default. A selected primary-root scope covers only
  its DNS-label subtree, including future descendants. Core/Vault tests cover
  normalization, spoofed suffixes, malformed state, current revisions, immutable
  review, successful atomic commit, failed/unknown outcomes and no implicit grants.
  Manual Blacklist wins. Broad matches retain managed denial; only a separately
  exact Whitelist term retains the existing managed exception. Firefox selection
  rejects bare public/private suffixes with its existing PSL.
- Fresh defaults omit all four Wikipedia hosts. Frozen v2 migration receipts
  remain accepted without reapplication; v3 applies only to fresh/unmigrated
  installations. Existing saved Wikipedia permissions and display identities,
  custom hosts, restrictions, settings, pins and old drafts/receipts survive.

Native Firefox **159.0**, in disposable profiles with controlled HTTP/DNS and real
Vault waits, verifies scope opt-in, precommit denial, nested navigation, manual
denial before HTTP, unrelated-host denial, background restart and protected scope
removal. Separate real process upgrades from signed 0.1.17 and 0.1.18 each survive
two full restarts; the .18 case retains an authentic saved draft and DONE Wikipedia
receipt while preserving later removals and reporting stale terms truthfully.
The 12-check storage suite retains transient recovery, conservative persistent/
quota/clock failure handling and original grant/proposal deadlines.

Matched instrumented before/after editor results are recorded in
[sanitized evidence](evidence/editor-reliability-0.1.19.json). These synthetic
samples do not establish daily-profile latency, a week-long heap leak, macOS
behavior or new authenticated website compatibility. No ordinary profile,
enterprise policy, extension identity or signed 0.1.13-0.1.18 artifact is modified.

## 0.1.17 idle recurrence follow-up (2026-10-29)

Development 0.1.18 passes **204 Core/430 extension tests**, both type checks and
the build. Fourteen additional [storage regressions](firefox-storage-reliability.md)
cover bounded readonly-abort recovery, no confirmation replay or renewed grants,
post-commit verification, damaged-state diagnostics, getter isolation and the
last controller reason surviving explicit Recovery. The signed 0.1.17 native
baseline reproduces a read latch with zero failed commits; the corrected native
suite also covers existing write/quota/Blacklist behavior and a synthetic clock
interruption whose historical reason remains after recovery. This proves tested
mechanisms, not the user's lost original error. Core clocks/authorization remain
unchanged; installed profiles and signed artifacts are not edited.

## 0.1.18 draft performance and rendering audit (2026-10-29)

[Matched native evidence](performance-audit-0.1.18.md) covers 60 mixed staged
changes, rapid edits, eight removals, 30 section switches, 30-second idle review
and six view close/reopen cycles. Exact saved text and all surviving draft terms
are verified without policy changes or implicit Vault submission. Keyed row
regressions check retained controls and current targets; lifecycle tests check
late-open disposal and save draining before close. No persistence debounce or
authorization cache. The existing native batch, UI stability, storage-recovery
and migration suites remain separate enforcement/durability evidence.

The baseline already had zero idle element creation; no spontaneous idle flicker
or week-long leak is claimed fixed. Function timings are inclusive wall times,
and process snapshots are not retained heap measurements. See the owning audit
and numeric evidence for comparisons, limits and quiescent-memory results.

## Curated expansion and additive upgrade (2026-10-29)

Development 0.1.18 expands the preset from 51 to 298 exact hosts across 123
services, omitting only the two YouTube defaults before release. Existing saved
YouTube permissions remain untouched. **204 Core and 416 extension tests** pass,
including 18 migration regressions and catalog/display/lifecycle checks; both TypeScript checks and
the development build pass. Coverage includes extra user hosts, manual/managed
denial, one policy revision, retained configuration/workflow timestamps, concurrent
connections, CAS fencing, aborted writes/retry, atomic fresh initialization,
corrupt state/markers, restart/idempotence and subsequent deliberate removal.

Isolated Firefox 159.0 upgrades the preserved signed 0.1.17 baseline using real
Vault waits. Four groups and two complete process restarts verify that 248
candidates are added, 49 are already present and one manually Blacklisted host is
skipped, while two custom hosts, pins and modified timing survive. Old pending
requests/proposals remain frozen and reject confirmation through ordinary Core
revision checks. A subsequent Vault removal stays removed after restart. These
counts belong to the synthetic fixture, not an inspection of the user's policy.

The fresh-install native scenario independently verifies 298 hosts at revision
zero without setup or copied runtime state, then real Greylist wait/confirmation,
saved grant/countdown/focus, 500px layout, unavailable-state handling, background
reload and expiry at the original deadline. Its older 51-host/empty-row fixture
assumptions were updated to the current catalog and established Milestone C UI.

[Catalog and public-host evidence](evidence/curated-hosts-2026-10.json) separates
anonymous HTTP responses, automated-request blocks and unavailable probes. It
includes current teaching references without claiming authenticated compatibility.
[The migration contract](curated-expansion.md) makes accepted reintroduction and
normal workflow invalidation explicit. Installed profiles, signed artifacts and
enterprise policies are not edited; Core semantics and exact matching are unchanged.

## 0.1.17 storage reliability release preparation (2026-10-26)

The reviewed storage fix passes **204 Core and 391 extension tests**, both
TypeScript checks and the development/release builds. The unsigned candidate
passes integrity validation and Mozilla lint (zero errors, one existing Android
warning). A fresh reviewer-source extraction with offline lockfile installs
reproduces both archives byte for byte.

Isolated Firefox 158.0.1 tests the staged 0.1.17 runtime: seven storage recovery
groups, nine batch/Vault groups with three full process restarts, and nine
UI/Journey interaction groups. All 76 preserved release files across signed
0.1.13-0.1.16 and all 23 Core source files keep their pre-preparation hashes.
All four older signed XPIs verify offline. No exceptional Whitelist migration,
Mozilla submission, normal-profile or enterprise-policy change is included.

[Release notes](version-history.md#v0-1-17) explain the outage and implemented solution;
[package evidence](version-history.md#v0-1-17) records exact checks and
hashes. This is isolated synthetic evidence, not a week-long production test or
proof of recovery from every storage failure. Original failure-code uncertainty
and receipt-retention limits remain documented in the storage report.

## Daily-use storage reliability (2026-10-21)

The [storage report](firefox-storage-reliability.md) and
[evidence record](evidence/firefox-storage-reliability.json) distinguish the
reproduced 0.1.16 unavailable latch from the original, unrecorded Firefox error.
Core **204/204** and extension **391/391** tests pass without skips, including
17 new storage regressions. Both TypeScript checks and the development build pass.
Core source, identity, permissions and storage formats are unchanged.

Isolated Firefox **158.0.1** reproduces the old failure with one native transaction
abort. The repaired seven-group native fixture covers readonly loads, recovery
before Whitelist page replacement, original grant/Vault timestamps, one bounded
attempt under persistent failure, explicit Recovery, quota diagnostics and
Blacklist enforcement. Its three-tab five-second sample records 60 write
transactions before and 16 after; these are sampled counts, not a storage-capacity
or CPU benchmark. The existing nine-group batch/Vault suite passes with three
full Firefox restarts. Real checkpoint writes and reconciliation receipts remain;
physical crash/disk-error durability and receipt compaction are not certified.
The existing nine native UI/Journey interaction groups also pass, including the
60-second passive indicator, unchanged controls/drafts and one refresh timer.
All 76 preserved 0.1.13–0.1.16 release files retain their hashes and the four signed
XPIs verify offline. No installed profile, signing or deployment change occurred.

## Release candidate evidence (0.1.16)

Prepared 2026-10-13 following user authorization. The
[release notes](version-history.md#v0-1-16) and [package evidence](version-history.md#v0-1-16)
record the final artifacts, exact-source reproduction and staged-runtime checks.
Core **204/204** and extension **374/374** tests pass without skips, including
23 release regressions and the UI stability tests. Both TypeScript checks and
the development/release builds pass. Manifest semantics change only the version;
identity, permissions, Core source and storage formats stay unchanged. All 57
preserved 0.1.13–0.1.15 files retain their hashes and all three signed XPIs pass
read-only offline verification. No signing, submission, installation or live
Firefox configuration change is performed.

The 14-file runtime and 148-file reviewer archive validate. A fresh source-only
extraction with locked offline installs reproduces both archive hashes exactly.
Native Firefox 157.0.1 passes nine interaction groups against staged 0.1.16,
including one-timer retry, retained drafts/entry points, real toolbar reuse and
a 60-second passive Journey display with unchanged deadline. Lint reports zero
errors, zero notices and the existing Android warning. Earlier Home/batch/restart
and five-window idle evidence belongs to the separate development stability pass.

## Development UI stability evidence

The [rendering report](ui-stability.md) owns the before/after native measurements,
idle and interactive regressions, timer ownership and conservative failure cases.
Its probes use disposable profiles and synthetic sites; signed release artifacts
and installed Firefox configuration are outside this development pass.

Status: Milestones 1 through 3 and D11 Journeys have pure domain evidence; D13/D14 add planner/controller evidence. D15 adds mocked Firefox, emulated IndexedDB, and an isolated native browser scenario. The tables distinguish these levels from remaining coverage and durability questions.

## Isolated Windows deployment evidence

[The deployment guide](windows-deployment.md#tests) records 35 native PowerShell
regressions against isolated installation directories and preserved signed
releases. They cover policy/identity/version refusal, UAC handoff and cancellation,
backups, hashing, atomic replacement, failure recovery, actual process interruption
and read-only `-WhatIf`. All 204 Core and 352 extension tests remain passing.
Interactive UAC, the live protected installation, PowerShell 7 and Firefox
activation are separate checks; no live deployment was performed.

## Release candidate evidence (0.1.15)

Prepared 2026-10-12 following user authorization to package the completed work.
The [release notes](version-history.md#v0-1-15) and [package evidence](version-history.md#v0-1-15)
record the unsigned/runtime/source hashes and supported limits. Core 204 and
extension 352 tests pass, including 23 packaging/signing-verifier regressions;
both TypeScript checks and build/integrity validation pass. The 14-file runtime
and 142-file reviewer archive validate, and an isolated extraction with locked
offline installs reproduces both archive hashes exactly.

Native Firefox 157.0.1 tests the actual staged `extension/release/0.1.15/addon`:
Home organization/migration/restart 14 groups, persistent batch/Vault/restart
9 groups and download completion/withholding 17 scenarios all pass. The download
fixture selects a staged runtime and adds observation instrumentation only to a
disposable copy. A setup race was fixed by retaining the same READY observation
instead of issuing another query during normal housekeeping; no production
authorization check or wait/confirmation assertion changed.

Only the manifest version differs semantically from 0.1.14. ID, permissions,
authority schema and saved policy/settings/destination/draft compatibility remain.
All 19 preserved 0.1.14 files retain their original hashes and its signed XPI
verifies offline. No Mozilla submission/signing, installed-profile or enterprise-
policy change occurred. The candidate is ready for unlisted signing; permanent
0.1.15 installation and daily real-account upgrade checks await the signed XPI.

## Visual consistency evidence (Milestone D)

Verified 2026-10-12: the [visual report](visual-polish.md) owns the shared tokens,
rendered assessment, implementation files and exact before/after screenshot paths.
Core **204/204** and extension **352/352** tests pass without skips, including
[ten visual/interaction regressions](../extension/tests/visual-polish.test.mjs).
Both TypeScript checks, the development build, bundle integrity and read-only
offline verification of signed 0.1.14 pass.

Native Firefox **157.0.1** passes eight visual check groups with 43 baseline and
56 final screenshots and 69 final layout observations. Matching captures cover
Home, customization, Sites, editor, ten-item batch review, frozen Vault, Settings,
Greylist, grants, Journey/recovery, errors and unavailable authority. Widths
500/768/1080/1440/1800px and actual 125/150/200% zoom have no page overflow;
launchers retain fixed height, no overlapping pin/entry-point controls and the
five-column maximum. Five/fifteen/thirty categories and long labels/scopes are
included. Sampled operational text is at least 13px and 5.18:1 contrast; compact
targets are at least 24×24px; sampled enabled control boundaries exceed 3:1.
Keyboard focus, inline error associations, retained work and reduced motion pass.
[Final visual evidence](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/milestone-d/after/result.json).

Retained native A/B/C, coherence, destination, Journey/authentication, Journey retry,
navigation and download suites pass 99 groups/scenarios using disposable profiles.
[Regression summary](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/milestone-d/regressions.json) records each suite.
Core authorization, adapter gating, draft/Vault semantics, storage schemas,
Milestone C organization and all access deadlines remain unchanged. There is no
extension ID/version change, installed-profile or enterprise-policy access,
signing or submission. Signed 0.1.14 retains its original verified hash.

These observations support the named workflows and sampled accessibility
improvements. Dedicated screen-reader, physical high-density display, OS forced
colors, every Firefox version and physical power-loss tests remain unverified;
full WCAG conformance is not claimed. Long launcher labels intentionally truncate
with accessible names; large reviews scroll vertically at high zoom.

## Home organization evidence (Milestone C)

Verified 2026-10-12: the [Home contract](home-organization.md) owns persistent order,
visibility, complete collapse, migration, presentation-only CAS writes and navigation.
The focused [Home tests](../extension/tests/home-organization.test.mjs) complement
the retained pin/search, UI reliability, batch, grant and Journey regressions.
The final development build passes **204 Core tests and 342 extension tests**,
including **34 new Home/navigation regressions**, with no skips. Both TypeScript
checks and distribution integrity verification pass.

| Required coverage | Automated and native evidence |
| --- | --- |
| 1–4: migration, order, reload/restart | Legacy visible ordering and stored revision/model tests; real UI reload and complete Firefox restart |
| 5–10: hide/restore, complete collapse, search/pins | Hidden categories retain Sites/search/exact targets and pin order; distinct persisted visibility/collapse; real Home controls |
| 11–15: empty, rename/edit, new and canonical categories | Retained unused records, safe complete-membership rename, partial-move isolation, case/spacing normalization, deterministic visible additions and usage rerenders |
| 16–21: save, failure, retry, concurrency, authority | Emulated and native transactional CAS, definite/uncertain failures, read reconciliation, two live pages racing writes, explicit conflict recovery and unchanged Core snapshots |
| 22–28: pins, targeting, rerenders and Sites/Vault | Existing pin order/exact entry-point tests plus native stable headings/cards, selected row/scroll, existing persistent editor, sidebar/Back/reload/Vault return and committed display metadata |
| 29–34: pending/grant/Journey and unavailable states | Core-derived WAIT/readiness projection, expired/invalid omission, unchanged grant deadlines and owning contexts; real pending request → existing explicit confirmation → saved grant and Journey links; no Home-created permission |

Native Firefox **157.0.1** passes **14 Milestone C check groups** with synthetic
sites in a disposable profile. Populated Home scales from five to fifteen to thirty
categories. Four actual widths (500/800/1280/1800 px) and actual 125/150/200% zoom
have no horizontal overflow, at most five columns and fixed-height cards. Keyboard
Move up works and retains category focus through persistence. A failed transaction
leaves the acknowledged Home unchanged and preserves an explicitly retryable local
arrangement. Competing Atlas pages cannot silently overwrite each other's revisions.
The retained native suites also pass: UI reliability (6 groups), destination batch
(9), coherence (6), destination polish (5), Journey/authentication (16), baseline
browsing (12), and downloads (17 scenarios). All runs use disposable profiles.

[Sanitized evidence](evidence/firefox-home-organization-milestone-c.json) records the
final test totals and retained native regressions. The signed 0.1.14 XPI verifies
offline with unchanged SHA-256
`88b699c0b23542228cee490f3cc046abeebf326ef94e3fe4560bb21cf79f5ff1`.
No installed profile, enterprise policy, extension identity/version, signing,
submission or publication change occurs in this milestone. Core semantics, batch
draft/Vault rules and all existing access deadlines/scope remain intact.

These tests establish the named synthetic workflows, not physical power-loss
durability, every Firefox version, complete screen-reader conformance or viewports
below the tested 500px width. Unsaved presentation arrangements remain at risk if
their page is lost before persistence succeeds. Milestone D was outside this
milestone; its subsequent evidence is recorded above.

## Bounded download evidence (development 0.1.15)

Verified 2026-10-12: **204 Core and 308 extension tests pass**, both typechecks and
the development build. The [Download Intent contract](firefox-downloads.md) owns
the models, browser evidence, security tradeoff and supported mechanisms. Intents
create no policy changes, Access Grants or shared Journeys; snapshot schema remains
unchanged. [13 Core regressions](../packages/core/tests/download.test.mjs) and
[21 adapter regressions](../extension/tests/download.test.mjs) cover allow/deny,
expiry, nonrenewal, consumed/replayed stages, context isolation, stale/foreign
correlation, source/revision changes, restart and definite/conflicted/unknown writes.

Native Firefox **157.0.1** completes direct, new-tab redirected, delayed and activated
JavaScript file responses. Blob behavior remains unchanged. Downloaded HTML
attachments execute no remote scripts. Unfamiliar webpages/interstitials and
claimed-download HTML cannot commit or execute; MIME-only files lack sufficient
proof. Explicit Blacklist blocks server contact; five redirects exhaust the budget.
Pending downloads are withheld after expiry, policy change, source closure and
background restart. Native completion and synthetic file bytes are checked.

The preserved 0.1.14 staging reproduces the new-tab failure without altering its
release files. Existing native Greylist/Vault/restart, authentication Journey,
Milestone A and Milestone B tests remain passing. [Sanitized evidence](evidence/firefox-downloads-0.1.15.json)
separates those runs from the observer-only signal investigation. Signed 0.1.14
still verifies offline; development 0.1.15 is neither signed nor published.
This evidence does not establish universal download coverage, zero network contact,
file safety, every Firefox version or post-handoff transfer revocation.

## Destination batch evidence (Milestone B)

Verified 2026-10-11: **191 Core and 287 extension tests pass**, with **42 new batch
regressions** and all 19 Milestone A UI regressions retained. Both TypeScript checks,
the development build, bundle verification and offline verification of the original
signed 0.1.13 package pass. Core source and authority semantics remain unchanged.

The [batch contract](destination-polish.md#milestone-b-destination-batch-drafts)
owns the models, persistence, submission protocol, category compatibility and
failure handling. [Executable tests](../extension/tests/destination-batch.test.mjs)
cover desired-state edits, exact counterpart scopes, ownership conflicts, invalid
baselines, draft persistence and CAS conflicts, stale reconciliation, one complete
Vault cycle, early/expired/replayed confirmation, pending-proposal preservation,
unknown submission outcomes and explicit local discard of uncorrelated history
after verified recovery, display-only saves, partial metadata/pin/receipt
failures, legacy receipts and categories, and managed-denial precedence. A delayed
shared refresh was reproduced restoring discarded work or reporting a false
conflict after its own write; its regression now preserves the newer local state.

Native Firefox **157.0.1** passes nine batch check groups, six Milestone A check
groups and five destination-polish check groups in disposable profiles.
[Sanitized results](evidence/firefox-destination-batch-milestone-b.json) separate
these runs. The batch scenario stages three Whitelist additions, two Blacklist
additions, one removal and a name/category/pin edit before one unchanged Vault
wait. It checks UI close/reopen, three full Firefox process restarts, frozen review,
whole-policy commit and replay rejection, failed display recovery without another
policy command, stale reconciliation, two-page shared-draft conflict and an actual
failed draft transaction. The final restart retains committed metadata/pins and a
separate unsubmitted draft. An injected lost response followed by another proposal
ID advancement is explicitly discarded after verified Recovery, with no repeated
policy command or confirmation. Existing narrow Home/Sites and Journey renewal guards
remain passing.

[Local draft preview](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/atlas-draft-milestone-b.png) and
[frozen review preview](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/atlas-vault-review-milestone-b.png) contain synthetic
destinations. No failing or skipped automated tests remain. These scenarios do not
establish physical power-loss durability, full assistive-technology coverage or
authenticated remote-site compatibility. Unsaved work remains at risk if storage
fails and its page is then lost. The normal profile, installed extension, enterprise
policies, signed artifacts, identity and version were preserved; no Mozilla signing
or submission occurred.

## UI reliability evidence (Milestone A)

Verified 2026-10-11: **191 Core tests and 245 extension tests pass**, including
19 new focused UI regressions. Both TypeScript checks, the normal development build,
distribution verification and offline verification of the unchanged signed 0.1.13
XPI pass. Core source and authorization expectations are unchanged.

The [reliability contract](ui-reliability.md) records the confirmed F03/F06/F07/F09
causes, repaired files, compatibility and remaining limits.
[Sanitized results](evidence/firefox-ui-reliability-milestone-a.json) record Firefox
157.0.1: six Milestone A, six coherence, five destination and eleven productization
check groups pass in disposable profiles. They cover rendered storage failures and
explicit retry, policy/display partial success, exact and partial search through the
ordinary adapter gate, stale/unavailable versus verified empty collections, proposal
and commit feedback, focus, saved preferences, migration and restart. Existing
Journey expiry and renewal guards remain passing.

The browser tests caught and corrected a partial-host search regression. The pin
success assertion now checks polite acknowledgment; the restart test waits for the
rendered verified list. Page-local write-failure injection is isolated from other
Atlas pages, with cross-page recovery separately covered by automated handler tests.
There are no remaining failed or skipped tests in these final runs.

Inspected previews: [unavailable Home](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/atlas-ui-unavailable-milestone-a.png)
and [preserved failed draft](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/atlas-ui-draft-milestone-a.png). These use fixture
data. Initial Home failure is tested by the pure presentation model; native Home
failure occurs after a verified load. Physical disk failure, complete screen-reader
testing and authenticated remote website completion remain unverified.

## Requirements

Tests must prove domain behavior without a browser. Use explicit fixture state, adding an injectable clock and isolated storage when the behavior needs them. Do not wait for real cooldowns, use live accounts, export browser profiles or depend on public websites for Core tests.

The requirements and unresolved semantics are defined in [foundation.md](foundation.md). A scenario marked **conditional** depends on a proposed design or open question. Resolve that choice before making the corresponding test authoritative.

## Decisions already made

Test intentional access and protected policy transitions. Do not create a Core test asserting that every connection to a non-Whitelisted host is prevented. That would restore the rejected firewall interpretation.

Historical Zenith test results are evidence about Zenith only. Reimplement useful scenarios against Atlas's public behavior rather than copying tests that assume WPF, WebView2 or old storage formats.

## Proposed architecture for tests

Keep tests beside the package that owns the behavior. Start with table-driven examples and fake dependencies. Add a reusable storage contract suite when there is a real storage implementation; add browser conformance tests only when an adapter exists.

Use fictional destinations such as `mail.example`, `identity.example` and `blocked.example`. For each state-changing test, check the returned outcome, resulting state and persisted state where applicable. Verify rejected operations leave authoritative state unchanged.

## Milestone 1 evidence

Tests run against the compiled public API with Node's built-in test runner. Build/type-check commands and the current result count are recorded in the root README. These Milestone 1 tests do not exercise storage or adapters.

| Scenario | Implemented evidence |
| --- | --- |
| C01 | `evaluate.test.mjs`: `a whitelisted domain returns ALLOW`. |
| C02 (policy lists) | `a blacklisted domain returns DENY`; `blacklist overrides whitelist after normalization`. Grant precedence is covered by Milestone 2 below; supporting cases remain deferred. |
| C03 | `an unknown domain returns GREYLIST`. No access workflow is started. |
| C04 | `evaluation is deterministic for identical requests and policy`; `evaluation does not mutate policy state or the requested target`. |
| C05 | Malformed target/policy tables and whole-policy rejection when a Blacklist entry is invalid. |
| C06 (initial Q2 contract) | `target.test.mjs` normalization/rejection cases plus evaluator tests for normalization symmetry and exact hostname scope. Unsupported forms are rejected, not claimed as implemented compatibility. |

Test files: [evaluate.test.mjs](../packages/core/tests/evaluate.test.mjs), [target.test.mjs](../packages/core/tests/target.test.mjs).

## Milestone 2 evidence

[access.test.mjs](../packages/core/tests/access.test.mjs) adds 25 tests using explicit time and isolated snapshots. These test pure decisions/transitions and serialization round trips, not actual storage or browser behavior.

| Scenario | Implemented evidence |
| --- | --- |
| G01 | Start produces a waiting request without a grant; repeated Start retains its ID, deadlines, and frozen terms. |
| G02 | Before readiness returns WAIT; at readiness returns REQUIRE_CONFIRMATION. Elapsed time never creates permission. |
| G03 | Confirmation returns request removal and one exact-host grant in the same next state. Policy-only evaluation remains GREYLIST. |
| G04 | Early, late, missing, invalid, cancelled, and consumed IDs reject confirmation. New starts after cancellation/expiry require the full wait and a new ID. |
| G05 / C02 | Grant validity is tested at issuance, before expiry, and exactly at expiry. Current Blacklist overrides grants and Whitelist; policy revision changes invalidate overlays. |
| G06 | Reloaded pending/grant/cancelled/consumed state preserves timestamps and ID allocation. Original deadlines apply to supplied elapsed time. |
| G07 (domain only) | A complete candidate transition consumes the request once; confirming against its resulting state cannot renew the grant. Real commit failure, lost acknowledgement, and concurrent-writer guarantees remain untested. |
| C04/C05 / P04 (domain only) | Determinism, immutable inputs, malformed state/configuration, arithmetic overflow, ID exhaustion, and time/revision rollback against retained observation metadata. Actual clock manipulation and durable recovery are untested. |

All supported timestamps, durations, IDs, and revisions are validated as safe integers. The tests distinguish unchanged workflow records from updated observation metadata on rejected commands. No production duration is inferred from fixture timing.

## Milestone 3 evidence

[vault.test.mjs](../packages/core/tests/vault.test.mjs) adds 22 passing tests for the adopted D10 workflow with explicit fixture times and isolated snapshots. Commit success/failure is simulated by adopting or discarding the complete candidate. There is no storage or coordinator implementation in this milestone; these tests cannot establish durable or concurrent commit behavior.

| Scenario | Domain coverage |
| --- | --- |
| V01 | Proposal creation freezes copied policy and deadlines; repeated review leaves all state unchanged. Creation, review, waiting, and confirmation preparation do not change active policy. |
| V02 | Frozen returned records cannot be edited; another candidate cannot replace a pending proposal; malformed batches and stale revisions fail closed. Cancel consumes the ID; a new proposal requires a new ID and full wait. |
| V03 | Explicit ready confirmation prepares one complete replacement snapshot. Discarding it leaves policy unchanged; adopting it increases the revision once and consumes the proposal. Duplicate confirmation against that resulting state cannot commit again. |
| V04 (current scope) | All user-managed Whitelist/Blacklist additions and removals use the same configured wait. Early and expired confirmation fail; timing remains separate from hostname lists. D19 protects timing configuration through the same Vault slot and old active wait/window. |
| V05 | The candidate preserves the latest access records, counters, and deadlines while advancing the observed policy revision. Existing requests/grants become stale only when the candidate is adopted. Classification summaries respect Blacklist precedence. |
| V06 / C04 / C05 | No password/authentication dependency; deterministic results, no input mutation, copied/frozen outputs, and validation of supplied state/time/revisions. |

Review is read-only and returns no observation state. Other valid-context transitions return a checkpoint even on rejection, without changing proposal contents or permissions. Retry after a simulated definite failed write requires fresh explicit preparation within the frozen window. Real failed/conflicted/unknown commits, malicious website messages, and persistence across process exit still require integration evidence.

### Classification and evaluation

| ID | Scenario | Expected result / status |
| --- | --- | --- |
| C01 | A matching Whitelist rule governs the requested action. | Allow unless an applicable Blacklist rule takes precedence. |
| C02 | A host matches Blacklist and Whitelist, or Blacklist and an active grant. | Deny. Supporting metadata must not override this result. |
| C03 | No applicable rule or grant exists. | Greylist outcome requiring the deliberate access flow; no implicit permission. |
| C04 | Evaluate the same request repeatedly against identical state and time. | Identical decision; no new grants, cooldowns or policy mutations. |
| C05 | Authorization state or request input is malformed or unsupported. | Explicit failure/denial; no permissive fallback or partially accepted policy. |
| C06 | Matching encounters case, trailing dots, IDNs, IP addresses, ports, schemes, lookalike hosts, subdomains and `www`. | **Conditional on Q2.** Encode the chosen normalization and scope once. A similarly named host must never pass because of substring matching. Do not silently assume Apex/`www` equivalence. |

### Greylist and grants

| ID | Scenario | Expected result / status |
| --- | --- | --- |
| G01 | Begin an eligible Greylist request through explicit Start (the initial deliberate action under D9). | A scoped pending request exists with the correct start/deadline; no active grant yet. Repeated submission cannot shorten the wait. |
| G02 | Evaluate just before and at the cooldown deadline. | Before: wait. At readiness: explicit final confirmation is still required. Production duration and confirmation expiry depend on Q6. |
| G03 | Confirm a ready request successfully. | Exactly one valid scoped grant is created. A fresh evaluation allows its intended destination. Unrelated hosts remain Greylisted. |
| G04 | Confirm early, with the wrong request, after consumption, or after applicable expiry. | No new grant. Invalid state has a defined recovery outcome without skipping the wait. Confirmation-expiry details depend on Q6. |
| G05 | Evaluate at a grant's expiry boundary or after a new applicable Blacklist rule. | The expired or Blacklisted grant cannot authorize access. The adapter separately handles already displayed content. |
| G06 | Reload a pending wait after frontend closure or background suspension. | It cannot become a new shorter wait or an automatically confirmed grant. D9/Q3 retains grant expiry across reload; actual process/storage persistence requires later integration tests. |
| G07 | Final confirmation cannot be durably committed, is submitted twice, or races with a policy change. | No uncommitted grant is exposed as success; at most one transition is consumed. Revalidate current policy. Retry behavior must follow the chosen storage contract. |

### Vault and protected state

| ID | Scenario | Expected result / status |
| --- | --- | --- |
| V01 | Stage valid changes, preview them and wait. | Preview represents the actual pending contents. Existing policy remains authoritative until required confirmation and successful commit. |
| V02 | Alter a pending proposal after review, confirm a stale proposal, or submit a batch containing invalid entries. | No confirmation is applied to different contents and no unintended partial batch is committed. D10 requires explicit cancellation and a new full wait to replace contents. |
| V03 | Confirm a ready valid proposal. | Intended policy changes commit together; unrelated policy remains unchanged. Duplicate confirmation cannot apply a second transition. |
| V04 | Propose shortening protective delays. | The new value cannot bypass the protection governing that very change. Timing-policy edits are unsupported in Milestone 3. D10 uses the same protected flow for all current Whitelist/Blacklist edits, including removal and tighter restrictions; production durations remain Q6. |
| V05 | Policy changes while grants or waits exist. | Blacklist precedence always holds. D9/D10/Q8 invalidates pending requests, grants, and proposals on policy revision changes. Pure Vault candidates include that revision change; real atomic commits and future supporting contexts still need implementation/tests. |
| V06 | Use the baseline cooldown-and-confirmation flow. | No invented mandatory password or external authentication dependency. If optional additional friction is later approved, test it separately without disabling the baseline protections. |

### Journey evidence (D11)

The former catalog scenarios S01-S05 are superseded for the current scope. [journey.test.mjs](../packages/core/tests/journey.test.mjs) adds 23 passing domain tests using explicit time and isolated snapshots.

| ID | Scenario | Implemented evidence |
| --- | --- | --- |
| J01 | Start from Pure Whitelist; initial root document arrival completes under D18. | Root validation, frozen terms, initial arrival/reload, repeat-Start rejection without renewal. |
| J02 | Navigate through unfamiliar intermediates under one deadline. | Attested intermediate ALLOW, host/path/reload behavior, fixed expiry, repeated crossings, no policy or grant changes. |
| J03 | Return to the root. | Speculative evaluation does not complete; recording exact root arrival after departure ends authorization. Subdomains are distinct. |
| J04 | Expire or exceed the hop limit. | Exclusive deadline, current intermediate loses permission, observation without navigation, allowed root return at the cap, attempted extra hop ends the Journey. |
| J05 | Cancel or close a context. | Terminal state survives serialization; explicit fresh Start allocates a new ID; old commands cannot select it. |
| J06 | Policy changes or becomes invalid. | Stale revision, rollback, removed/Blacklisted root, and whole invalid policy terminate authorization. Repairing policy does not revive a consumed Journey. |
| J07 | Blacklist and context boundaries. | Blacklist overrides Whitelist/Journey authorization; two contexts retain separate terms and cannot use each other's IDs. |
| J08 | Malformed data, replayed observations, or speculative permission. | Invalid state fails closed even for Whitelisted targets; unsafe numbers/identifiers reject; recording rechecks time and policy; deterministic nonmutation and copied/frozen state. |

These serialization tests demonstrate retained timestamps and terminal state, not actual process restoration. Browser context provenance, event ordering, displayed-content removal, popup/frame handling, real persistence, and login compatibility require separate adapter evidence. D13/D14 now compose Journey and grant decisions with complete-state validation; D15/D16's browser evidence is recorded below.

### Time, persistence and privacy

| ID | Scenario | Expected result / status |
| --- | --- | --- |
| P01 | Load an existing state whose schema, entries or relationships are invalid. | Report a recoverable problem without treating corruption as a fresh unrestricted installation. Initialization and recovery behavior are **conditional on Q10**. |
| P02 | Fail a write before commit, interrupt a commit, or lose its acknowledgement. | No partially written policy is published. Reload authoritative storage before reporting an uncertain operation as committed or retrying it. Verify the implementation's documented atomicity and durability limits. |
| P03 | Two callers change the same stored revision. | One writer or an enforced concurrency contract prevents silent lost updates. A fake repository alone does not prove the real backend provides this property. |
| P04 | Move time forward, detect rollback, suspend/restart, or change the local timezone. | Deterministic results follow the selected Q9 rules. Do not mistake local monotonic time for a clock that survives restart, or claim protection against all device-clock tampering. |
| P05 | Clear browser cookies/cache or optional Atlas audit history. | Those operations do not erase grants' constraints, pending cooldowns or Vault protections. Browser-data wiring is a later adapter test. |
| P06 | Record decisions involving a URL with sensitive parameters. | Persist only approved minimal audit data; no passwords, tokens, request bodies, cookies or complete authentication URLs. Audit scope and retention depend on Q11. |

## Integration boundary test plan

Status: D13 implements domain composition; D14 implements commit coordination against a fake repository. D15 adds the narrow Firefox protocol. Evidence is separated below; the broader [integration design](architecture.md#framework-independent-integration-boundary) still contains proposed APIs.

| ID | Scenario | Required evidence |
| --- | --- | --- |
| I01 | A Whitelisted target or valid grant is evaluated while another aggregate component is malformed. | Complete-state validation blocks ALLOW; choosing a different module cannot bypass the error. |
| I02 | Several valid authorization bases coexist, including Blacklist, a grant, and a Journey. | Common precedence, stable reasons, unchanged grant scope, and Journey bookkeeping independent of the selected ALLOW basis. |
| I03 | Two contexts share policy and a hostname grant but only one has a Journey. | Grant scope stays hostname-wide; mismatched Journey IDs/context bindings cannot borrow authority. |
| I04 | Access confirmation or Vault confirmation reaches the repository. | No committed result or new permission before successful atomic save; request/proposal consumption and all related state are included together. |
| I05 | Access/Journey activity changes while a Vault proposal waits. | Final aggregate candidate uses latest records, advances policy once, and invalidates Journeys with that revision without losing state. |
| I06 | Definite failure, conflict, or acknowledgement loss. | Distinct results; no optimistic success or automatic confirmation replay; unknown outcomes block until settled. Missing later markers are not proof of failure. |
| I07 | Time passes during a slow commit; an observation checkpoint write fails. | Expired permission is never released, deadlines are not renewed, and required checkpoint failure cannot fall back to ALLOW. |
| I08 | CHECK, ADOPT, and ARRIVED occur separately; execution then fails. | An ALLOW assessment cannot execute; checks do not consume hops or complete returns. Adoption accounts for intermediate budget; only matching actual root arrival completes. Failure does not refund time or silently replay navigation. |
| I09 | Duplicate, superseded, wrong-context, or late reports arrive. | One current action per context; no double counting, revival, or completion of a newer attempt by an old report. |
| I10 | Policy commits or a deadline expires while content remains open. | Semantic recheck requirements identify affected contexts; the controller does not claim a browser effect occurred merely by emitting a notice. |
| I11 | Restart loads valid grants and old Journey records but no proven browser bindings. | Original grants/waits/deadlines survive; old Journeys end for lost bindings before authority is published; no implicit fresh initialization. |
| I12 | UI review or an untrusted-shaped request tries to replace state, timing, or frozen proposal contents. | Read-only review remains read-only; unsupported fields reject. Actual caller isolation still requires separate host/adapter tests. |
| I13 | Retained content is rechecked while an adopted navigation is pending. | Rechecking known displayed content does not invent a navigation or extra hop. Unexplained target changes require reconciliation. |
| I14 | An ALLOW response is queued while policy changes, its deadline passes, or its context closes. | Stale permission cannot execute; the host must obtain a fresh decision or cancel the action. |

### Aggregate planner evidence (D13)

[atlas.test.mjs](../packages/core/tests/atlas.test.mjs) adds 28 passing tests with fake snapshots and explicit time. Combined with prior modules, the suite has 117 passing tests. No repository or browser is used.

| Scope | Evidence |
| --- | --- |
| I01 | Missing/malformed aggregate components block Whitelist/grant assessments and otherwise ready Access/Vault confirmations. Revision, record, and timestamp relationships are checked without initialization or silent repair. |
| I02 | Blacklist wins; Whitelist precedes grants, then Journeys. Waiting/readiness alone never grants access. Expired grants may fall back to independently active Journeys. Journey budget/return bookkeeping still occurs under grant/Whitelist ALLOW. |
| I03 | Contexts cannot borrow or omit a live Journey binding; grants keep hostname-wide scope. Two Journeys retain independent cancellation, hops, and deadlines. Trusted browser binding is not tested. |
| I04/I05 (candidate only) | Access confirmation combines request removal and grant creation. Vault confirmation combines policy/revision/proposal consumption with latest access records and invalidated Journeys. Observation snapshots retain old authority; discarding a candidate models no adoption. No durable commit is tested. |
| I08 (domain primitive only) | Checks do not record hops or complete root returns. Explicit Journey records do, including independent authorization. The future CHECK/ADOPT/ARRIVED correlation protocol remains unimplemented. |
| I12 (data only) | Review returns no state transition. Closed command shapes reject injected time, state, timing, and replacement confirmation contents. Proposal copies remain frozen. Caller isolation remains an adapter obligation. |
| Time and purity | Global rollback checks use all three observation timestamps. Tests cover expiry, stale revisions, cancellation, duplicate confirmation, deterministic nonmutation, frozen detached outputs, and serialized deadline preservation. Serialization is not restart-binding or durability evidence. |

These D13 tests alone do not establish I06-I07, I09-I11, or I13-I14. D14 adds the narrower controller evidence below.

### Controller evidence (D14)

[controller.test.mjs](../packages/core/tests/controller.test.mjs) adds 27 passing tests, bringing the suite to 144. Its [fake repository](../packages/core/tests/support/fake-repository.mjs) models atomic compare-and-swap, delayed acknowledgements, write failures, conflicts, unknown outcomes, and restart fencing. These tests establish the controller protocol, not a production backend's durability.

| Scope | Implemented evidence |
| --- | --- |
| I01 / P01 | Open is required. Missing/corrupt envelopes and invalid aggregate data block operation without fallback initialization, including otherwise Whitelisted targets. |
| I04 / G07 / V03 | Delayed confirmation exposes no uncommitted grant. Access consumption and Vault policy changes are published only after verified saves. Duplicate confirmation cannot renew/reapply changes. |
| I06 / P02 | Definite failures, conflicts, and unknown outcomes are distinct. Recovery never replays confirmation. Applied and not-written unknown attempts remain blocked until resolved; thrown/malformed/mismatched receipts fail closed. Later markers are not proof of failure, and contradictory recovery data is rejected. |
| P03 | Concurrent calls execute in order; queued work after failure remains blocked. Two owners racing one version cannot silently overwrite the winner. Real backend concurrency remains unverified. |
| I07 / P04 | Failed checkpoints block Whitelist assessments. Time floors survive failures in the current owner. Slow saves withhold expired grant/Journey ALLOW; post-save rollback blocks responses without pretending the saved transition was undone. |
| I11 (library restart) | A new controller discovers in-flight/unsettled attempts through load fencing. Settled restart preserves wait/grant/proposal deadlines and consumes lost Journey bindings before READY. Failure to save startup housekeeping blocks readiness. No browser binding restoration is implemented. |
| I12 | Review saves nothing. Configuration, queued operations, views, and responses cannot mutate owner state. Load/clock/resolve failures preserve the queue for explicit recovery. |

D14 alone does not establish I08-I10, I13, or I14's browser obligations. D15 binds fresh controller assessments to held requests after required recording; its evidence follows. Generic DECISION/ADOPT APIs remain proposed. Physical storage crash/power-loss guarantees still require separate evidence.

## Firefox adapter evidence (D15)

Verified on 2026-09-30 with Node.js 24.12.0, TypeScript 6.0.3, and Firefox 157.0 on Windows. Core remains unchanged with 144 passing tests. The extension adds 27 passing tests: 20 adapter scenarios using the real Core with fake Firefox/time, and seven repository scenarios using IndexedDB emulation. Build and type checks pass. [Architecture and limitations](firefox-adapter.md), [commands and loading](../extension/README.md).

| Evidence | What it establishes |
| --- | --- |
| [Adapter tests](../extension/tests/adapter.test.mjs) | Top-level-only gating, Whitelist/Blacklist behavior, Greylist Start/wait/explicit confirmation/expiry, immutable policy, fixed Journey paths and return bookkeeping, isolated/reused tab contexts, cancellation/expiry/hop limits, failed/unknown saves, superseded requests, and rejected website-shaped messages. |
| Adapter lifecycle tests | Unmatched history/arrival loses Journey binding; failed or hung content replacement never reports success; late initial blank-page events cannot end a new Journey; missing arrival callbacks cannot retain expired authorization; pending navigation checks do not invent hops; browser-state and unexpected listener failures fail conservatively. |
| [Repository tests](../extension/tests/repository.test.mjs) | Version-checked writes across connections, read barriers, rollback after a partial transaction attempt, receipts surviving later commits, duplicate attempt rejection, reopening, invalid candidate rejection, unavailable storage, and no setup over missing initialized authority. These use `fake-indexeddb`, not disk-failure simulation. |
| [Native scenario](../extension/scripts/firefox-e2e.py) | Loads the built manifest in an isolated Firefox profile, submits the real setup form, opens synthetic root/provider/identity documents, follows an HTTP redirect through the root without completing early, and completes on actual root arrival. The fixed deadline, unchanged policy, and absence of grants are asserted before testing the separate Access flow. |
| Native denial and Access | After Journey return, an intermediate is Greylist and the UI replaces the denied page. The independent local server sees no denied `/after` request. A real development cooldown, early-confirmation rejection, explicit confirmation, duplicate rejection, and fresh permitted navigation work through the extension bridge. No real authentication or sensitive POST body is used. |
| Native backend/reload | Real extension-origin IndexedDB serves the controller. `runtime.reload()` closes UI pages; a fresh UI observes recovered state. Pending/grant timestamps remain identical, policy remains unchanged, and the old active Journey ends for lost binding. This is a background/add-on reload test, not a physical power-loss or full temporary-add-on uninstall test. |

Native runs exposed an ordering difference absent from the initial mocks: initial `about:blank` arrival can be delivered after the HTTP request is already held. The adapter now preserves the newer request; a regression test covers both pre-request and post-request blank-page arrival. Native tests also exercise the bound timer wrappers used to replace denied content.

No fixture establishes real Ladok/provider compatibility, complete history/BFCache enforcement before display, every popup/download/scheme, private browsing, protected Firefox pages, interactions with other extensions, or crash/power-loss durability. Cookie/cache clearing and receipt compaction remain untested. Development timing values are not production settings. Reports and screenshots stay in ignored `.tools/` and contain only synthetic fixture state.

## Firefox prototype evidence (D16)

On 2026-09-30, Core still has 144 passing tests and no source/API changes. The extension has **34 passing tests**: 25 adapter scenarios, two presentation boundary checks, and seven repository scenarios. Build and type checks pass. No dependencies were added for this iteration.

- [Prototype tests](../extension/tests/prototype.test.mjs) cover read-only inspection during a pending commit without exposing a grant candidate; explicit Confirm and open; failed saves, closed/changed tabs, and duplicate confirmations preventing navigation; rejected Journey cleanup; toolbar reuse; bounded and detached diagnostics; hostname-only redirect observations; and rejection of inherited command keys.
- [Presentation tests](../extension/tests/presentation.test.mjs) verify that a zero countdown cannot turn WAIT into permission and that a closed tab selection never falls back to another context.
- The [native Firefox scenario](../extension/scripts/firefox-e2e.py) passes on Firefox 157.0 with real IndexedDB and actual UI request/confirmation buttons. It checks visible countdowns, focus retention, diagnostic rows, closed-tab selection, the existing Journey path/HTTP redirect, independent server evidence of withholding, and saved timestamps after background reload.
- A native rerun initially found confirmation still disabled while Core had already returned REQUIRE_CONFIRMATION. The UI now revisits COMMITTING/LOADING views after 100 ms, avoiding a fixed polling interval that can coincide with background saves. The updated native scenario passes; pending saves still disable actions. Read-only UI inspection does not request Core transitions or cause writes.
- [Public-site evidence](firefox-real-sites.md) records Google, Microsoft, ORCID, KTH Canvas, and partial Ladok checks. Active intermediates returned to Greylist on cancellation. No policy edits or grants occurred. Full authenticated flows and Ladok institution selection remain unverified.

The latest passing local native run is `.tools/firefox-e2e-ktyjcz_7/`, including the waiting-page screenshot. Synthetic profiles/logs stay local for debugging. Public-site profiles are deleted; their reports contain only sanitized data. Existing D15 coverage and durability limitations still apply.

## Curated defaults and managed Blacklist evidence (D17)

On 2026-10-01, **152 Core tests** and **50 extension tests** pass, together with both packages' type checks and builds. No dependency was added. The [managed policy contract](managed-policy.md) owns source selection, precedence, feed validation, refresh semantics, and the follow-up preset upgrade for existing profiles.

| Evidence | What it establishes |
| --- | --- |
| [Core managed tests](../packages/core/tests/managed-blacklist.test.mjs), 8 cases | Manual Blacklist → Whitelist → managed denial → grants/Journey → Greylist; managed denial prevents Access start/confirmation and Journey recording; invalid compiled authority fails closed; input mutation cannot change a compiled set; controller fences authority changes during saves. |
| Large synthetic dataset in that suite | Compile 200,000 domains once, then run 2,000 complete navigation plans with zero subsequent source-array reads. One local run compiled in 216 ms and planned in 42 ms; these are observations, not portable performance promises. |
| [Preset tests](../extension/tests/presets.test.mjs), 4 cases | All 50 requested exact hosts allow; each of 31 services occurs once; aliases require explicit declaration; distinct entry points stay distinct; Google Search, unspecified Canvas roots, and login infrastructure are excluded. The real bundled list denies representative managed domains while retaining all curated Whitelist exceptions. |
| [Managed feed tests](../extension/tests/managed-feed.test.mjs), 7 cases | Defensive parsing; failed/truncated/malformed updates preserve last good data; daily attempts coalesce and retain throttling across restart; activation follows atomic cache success and host publication; notification failure does not undo activation; corrupt cache uses the verified bundle; emulated IndexedDB retains complete metadata. |
| Additional [adapter case](../extension/tests/adapter.test.mjs) | Real Core/controller decisions cancel a managed Journey intermediate and reject its Access request. Feed publication waits behind a navigation awaiting persistence; subsequent requests use the new set. |
| [Native Firefox scenario](../extension/scripts/firefox-e2e.py), Firefox 157.0 | Curated setup saves 50 defaults plus one synthetic destination; managed data is active; a native managed navigation is denied and cannot start Access; restart loads the cached list and retains the refresh attempt time. Existing Journey/redirect, explicit confirmation, focus, diagnostics, tab closure, and saved workflow timestamps also pass. |

The offline snapshot has 163,850 supported names; six underscore-bearing upstream names are skipped and visible in status. Source/version/digest and upstream notices accompany the snapshot. A native managed denial is observed at the adapter gate; independent server evidence of withholding remains the synthetic post-Journey request check. These tests do not establish complete authenticated service compatibility, every upstream classification, exhaustive browser coverage, or physical power-loss durability.

The user reported that reload retained an older Whitelist. The extension now offers an explicit preset proposal under Policy & recovery. Four [upgrade tests](../extension/tests/preset-upgrade.test.mjs) verify frozen additions and preservation of custom entries/manual Blacklist, no change on review/readiness, cancellation/expiry, failed commits, duplicate confirmation, website rejection, and restart retaining the proposal. Core logic is unchanged. Native Firefox 157.0 also passes `firefox-e2e.py --existing-policy`: initialize an older policy, reload, observe that it remains active, review/wait/confirm through actual Vault controls, then verify saved additions and the ordinary browsing/restart scenario. The local passing artifact is `.tools/firefox-e2e-wipyitxm/`; no normal user profile was read or changed.

## Later browser conformance tests

These are integration obligations for the selected adapter, not reasons to add browser types to Core or build both frontends now. First resolve Q12: which actions does that frontend actually promise to govern?

1. Exercise each governed entry point: direct opening, redirects, popups, history/restore and applicable embedded documents. Compare decisions with the same Core fixtures. A root-document hook alone is not proof of frame coverage.
2. Test allowed destinations and ordinary login continuation as positive cases. A sign-in page loading is not proof that a complete authenticated session works. Use dedicated test accounts only where necessary.
3. Test a successful Greylist flow through actual opening. Distinguish grant creation, attempted navigation, redirect classification and visible rendering. Keep the original intended destination in adapter state without persisting credential-bearing URLs in Core.
4. Verify expired/revoked access is actually removed from the governed visible context. Failed, cancelled, hung or crashed removal must not be reported as successful while content remains active. Concrete recovery is platform-specific.
5. Where the adapter claims to cancel a denied redirect before submission, independently observe a test server, including method/body-preserving redirects. An error page alone is not evidence that a request body was withheld. Do not turn this into a universal no-network-contact guarantee.
6. Verify process/background suspension does not reset waits or create confirmation. Test the selected grant-session semantics explicitly.
7. Verify page messages cannot mutate policy, supply authoritative time/context, or call privileged host functions. Shared Core code does not itself protect an unsafe adapter bridge.
8. Verify Journey intermediates remain temporary and context-bound, can be displayed during the attempt, and never become ordinary policy entries. Test actual removal of their authorization on root return, expiry, cancellation, or context loss.

Browser permission prompts, chooser behavior, storage isolation and safe runtime configuration remain adapter/engine concerns. Review them when integrating a browser; do not import every historical Zenith capability restriction into the initial Core acceptance suite.

## Open questions and evidence

For each adopted conditional scenario, record the resolved foundation question and test name. Report Core unit tests, real-storage tests and native/browser tests separately. List untested adapter behaviors explicitly rather than implying that passing Core tests proves email-account safety.

## First-run stabilization evidence (D18)

On 2026-10-01, 158 Core and 56 extension tests pass with builds and type checks. No dependencies were added. New [Core regressions](../packages/core/tests/stabilization.test.mjs) cover BEGIN vs CHECK, evidence-scoped continuation, typed unrelated targets, destination arrival, frozen exact alias scope, replay/expiry, invalid/overlapping scopes and managed denial. Existing Journey tests retain their failure/security scenarios and now supply explicit redirect facts where continuation is intended; the former initial-arrival expectation is changed under the approved D18 lifecycle.

[Adapter regressions](../extension/tests/stabilization.test.mjs) exercise all navigation origins, mismatched redirect targets, reused request IDs, cross-host links, one Overleaf alias request/grant and failed persistence. Presentation tests retain timer-zero and unavailable-authority cases and cover transient verified housekeeping.

Native Firefox 157.0 passed ordinary/new-tab and actual URL-bar navigation, correlated provider chains including a root redirect without arrival, unrelated typed-target cancellation, root completion, real UI wait/confirm/replay, countdown DOM MutationObserver checks, focus/row retention, managed denial, context closure and IndexedDB restart. Both normal (`.tools/firefox-e2e-0_ak0mv5`) and existing-policy (`.tools/firefox-e2e-1ap60efi`) runs passed; the latter includes the actual Vault upgrade controls across reload. The local server independently received no denied fixture destination request. Bookmark/link event shapes are covered in adapter tests; native checks presently use ordinary new-tab and real URL-bar entry rather than clicking a Firefox bookmark widget.

A public credential-free HEAD check observed Overleaf's 308 apex-to-www redirect and a final 200. This verifies the reported canonical-host mismatch; it is not an authenticated service test. D16 public-provider results above are historical broad-Journey evidence and do not certify D18 strict compatibility. Current live checks are recorded separately in the real-site report.

## Authentication/navigation investigation evidence (2026-10-01)

The [focused report](firefox-auth-investigation.md) records all 21 requested mechanism profiles, A-J fixtures, eight public entry services, continuation alternatives and threat cases. Authorization semantics remain unchanged. Core still passes 158 tests; extension tests now pass 60 with four added observer tests for sanitization, correlation, private-channel rejection and bounded/reset logging. Both builds and type checks pass.

Native Firefox 157.0 passes 34 enforcing fixture characterizations and 34 observer-only comparisons, including real saved-bookmark navigation, clicked/timed JavaScript, forms, popups, iframe promotion, history and explicit canonical hosts. Enforcing assertions include withheld server requests, fixed deadlines, terminal reasons, unchanged policy and no grants. Observer-only completion does not establish Atlas authorization. Safe event/decision sequences are in [the retained evidence](evidence/firefox-auth-157.json).

Public probes use no accounts and stop at credential controls or public discovery. Microsoft/Outlook document-driven provider GETs are Greylisted after root commit; Canvas's intermediate same-host POST plus correlated redirects reaches KTH's form. A malicious whitelisted server's unrelated genuine HTTP redirect is currently allowed: the report explicitly identifies this residual risk for human review. Authenticated returns, long native loops, per-mechanism restart and simultaneous authentication chains remain outside this pass's evidence.

## Productization evidence (D19)

The [D19 contract](productization.md) owns protected configuration, explicit migration and the accepted Journey trust decision.

- `packages/core/tests/settings.test.mjs`: old Vault wait/window, frozen proposal, read-only review, early/expired/stale confirmation, cancellation, duplicate prevention, protected configuration validation, existing/new runtime terms, atomic controller success, failed/conflicted/unknown saves, restart and revision/clock rollback.
- `extension/tests/productization.test.mjs`: effective White search, labels/aliases, Blacklist exclusion, ordinary navigation opening, owning-tab label/countdown, stable publication, arrival reset, cancellation/expiry/unavailable authority and unsupported restart bindings; private settings command boundary.
- `extension/tests/repository.test.mjs`: schema-1 migration in the fenced atomic transaction, preserved proposal terms and receipts, multi-connection serialization, stale pre-migration CAS, aborted migration and corrupt/missing configuration.
- `python extension/scripts/firefox-e2e.py --productization`: native per-tab toolbar state, keyboard search through the real gate, actual redirect completion, cancellation/expiry/restart, Home/Settings reachability, real IndexedDB migration and settings wait/explicit commit/restart. Existing normal and `--existing-policy` scenarios are retained.

Record final counts/native results in [productization.md](productization.md#evidence). Public/authenticated provider availability and physical crash/power-loss durability remain separate gaps.

## Interface refinement evidence (D20)

The [interface document](ui-design.md) records the reference-guided layout, local pins and unchanged authorization boundary. `extension/tests/home-model.test.mjs` tests Blacklist/removed-host exclusion from pins, stable explicit service identity, distinct active entry points and malformed preference fallback. Native productization checks additionally cover actual sidebar section navigation, persisted pins/restart, simulated presentation-save failure, category expansion, search shortcuts outside editable fields, retained card/focus nodes, narrow viewport overflow and readable frozen timing review. Existing ordinary gate, badge, settings commit, migration and restart assertions remain active.

## Journey interruption and visibility evidence (D21)

The [reproduction and recovery report](firefox-journey-recovery.md) records the pre-fix hidden toolbar placement, ended Journey/history trap, adapter-only retry, read-only content display and browser limitations. Seven `extension/tests/journey-recovery.test.mjs` scenarios cover context-scoped presentation, typed Google denial, history, fresh IDs/current settings, stale redirect evidence, duplicate actions, failed/unknown commits, root removal/Blacklist, and website command rejection. Native `firefox-e2e.py --journey-retry-only` tests actual Home cards/search, root retry, address-bar Google denial, stable countdown nodes, form noninterference, document transitions, completion and reload. The focused public Canvas retry probe stops at credential controls. Full results and limits are owned by the linked report.

## Journey lifecycle polishing evidence (D22)

The subsequent [D23 coherence review](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/code-review.md) adds internal-page source retirement, blocked-open cleanup and exact settings presentation tests. Its totals are **185 Core and 119 extension tests**. Native cleanup, Journey and productization scenarios pass on final extension 0.1.3; historical milestone counts below retain their original dates.

The [D24 interface cleanup](https://github.com/JinhaoR/AtlasCore/blob/4f530fe9b9ad3bf2761ef70d94258bcc1bb38a24/docs/ui-design.md#firefox-interface-cleanup-d24) adds native presentation checks for minimized navigation, keyboard activation, saved layout, unavailable preference storage, Settings disclosures and focus after pin/Vault actions. Extension 0.1.4 retains **119 passing extension tests** and unchanged Core rules; current browser evidence is recorded in the UI document.

The user approved [D25 bounded POST continuations](firefox-journey-polish.md#bounded-post-continuations-d25) after Ladok's post-phone-authentication block reported `UNRELATED_NAVIGATION`. Required evidence covers exact origin/context/current-document scope, initial and ended attempts, fixed deadlines, hop limits, current policy, denial precedence, commit failure/conflict/uncertainty, immediate auto-submission and unchanged policy/grants. Later unfamiliar GETs remain blocked. Native fixtures use no account or credentials; real Ladok return remains a separate manual compatibility check.

The [D22 report](firefox-journey-polish.md) records deterministic and native failure evidence separately. Sixteen `extension/tests/journey-polish.test.mjs` scenarios cover delayed/immediate arrival, root completion before Login, restored arrivals, stale callbacks, failed/unknown saves, expiry, removal-before-retry, cached root watchdogs, same-tab retry and retention of the blocked destination during removal. Fourteen `extension/tests/root-departure.test.mjs` scenarios and sixteen new Core tests cover the approved ROOT_DEPARTURE exception, origin/context/current-policy scope, fixed terms, one consumed hop, persistence-before-release and safe supersession. Final totals: **185 Core and 114 extension tests passed**, with builds and type checks. Native `firefox-e2e.py --journey-polish-only` also passes direct GET/POST/script Login chains, immediate same-host POST, repeated typed Google/re-entry, cancellation/restart, context isolation, later unrelated-link withholding and a slow root arrival. D22 narrowly supersedes D18 for the first departure; later unfamiliar hops retain strict HTTP evidence.

## Responsive Home and permanent rail evidence (D31)

Extension **0.1.12** passes typecheck/build and **203 extension tests**. Native Firefox 157.0 passes the destination-polish and productization scenarios with permanent rail reload/restart checks, ignored old preferences, accessible navigation, resizing without rebuilding cards, fixed height and one preview row capped at five. Actual viewport samples range from 500px/two cards to 2100px/five cards. Pin focus, search, migration, settings and authority checks remain active. [The owning UI report](https://github.com/JinhaoR/AtlasCore/blob/4f530fe9b9ad3bf2761ef70d94258bcc1bb38a24/docs/ui-design.md#permanent-rail-and-responsive-rows-d31) records commands and limits; [sanitized evidence](evidence/firefox-responsive-home-d31.json) records measurements. Core semantics and authority schemas are unchanged.

## Destination and timeout polishing evidence (D30)

Extension **0.1.11** passes **191 Core and 203 extension tests**, both builds and typechecks. Core authorization semantics are unchanged. `extension/tests/destination-polish.test.mjs` covers explicit PSL-aware apex/www terms, exact policy candidates, frozen/malformed metadata, unchanged-policy display edits, stable alias/pin identity, decay and excluded launches. `extension/tests/journey-timeout.test.mjs` covers persisted expiry, origin return, no synthetic renewal, current denial, failed/conflicting/unknown saves, stale or closed contexts, browser-attested fresh arrival and stale policy drafts.

Native Firefox 157.0 passes `firefox-e2e.py --destination-polish-only`: real Sites controls, Vault wait/freeze/cancel/commit, Journey lifetime persistence, display-write failure, restart, HTTP/JavaScript/meta-refresh renewal denial, genuine address-bar arrival, compact cards, saved rail and focused narrow-screen details. Baseline, productization, Journey-polish and coherence native regressions also pass. [The owning report](destination-polish.md#validation-results) records exact commands and limits; [sanitized evidence](evidence/firefox-destination-polish-d30.json) records observations. No real-account authentication was performed.

## Private release evidence (D32)

**2026-10-10 follow-up:** **191 Core and 226 extension tests pass**, including 23
release regressions. The existing Mozilla-signed 0.1.13 XPI passes read-only offline
verification against preserved unsigned/source archives, receipt and staged files.
Thirteen runtime files match exact SHA-256; manifest JSON tokens match after removing
only whitespace outside strings. Tests reject altered manifest values/string spaces,
duplicate keys, ordinary runtime edits/removals/additions, unknown/incomplete signing
metadata, unsafe/duplicate ZIP names, directory payloads and changed original hashes.
Only web-ext's `.amo-upload-uuid` is tolerated in post-sign staging, never in packages
or pre-sign validation. [Comparison evidence](evidence/firefox-signed-verification-d32.json)
records every entry's uncompressed hash. No actual signing was rerun.

Ordinary Firefox 157.0.1 rejects the unsigned package and accepts that same downloaded
XPI as permanently installed with signature enforcement enabled, then retains its
enabled signed state across a full process restart. The isolated test uses automated
Addon installation; it does not exercise the manual Add-ons menu, the user's profile
or real-account browsing. [Sanitized result](evidence/firefox-signed-install-d32.json).

D32: **191 Core and 215 extension tests pass** with both typechecks. Twelve release tests
cover identity/privacy, versions/paths, package/lock alignment, credential-free
registry URLs, runtime assets, deterministic archives and
tamper rejection, signed metadata boundaries, fixed unlisted channel, disabled
config/environment overrides, missing credentials, failed validation and duplicate
submission. Signing tests use fake executors; none contact Mozilla. Local lint has
zero errors and one Android warning. Native desktop Firefox 157.0.1 temporarily
loads the release and passes existing friend-prototype checks: 51-host setup, real
IndexedDB, confirmed grant/countdown, failure, background reload and fixed expiry.
Signing and permanent installation remain untested. See the
[release guide](firefox-private-release.md).

The reviewer archive is rebuilt from a fresh extraction and lockfile installs;
source and unsigned archive SHA-256 hashes match. Reversible CLI fixtures confirm
rejection of changed runtime bytes and an unexpected `.env` entry, followed by
successful restored validation. [Native result](evidence/firefox-private-release-d32.json)
contains only synthetic test observations.

## Distribution and startup recovery evidence (D29)

Extension **0.1.10** passes **191 Core and 190 extension tests**, build and both typechecks. `extension/tests/distribution.test.mjs` verifies source/shipped digests, complete current manifest assets, Windows Git checkout filters through the real managed manager, and rejection of converted/incomplete packages. `extension/tests/startup-recovery.test.mjs` covers stage-specific failures, closed connections, withheld navigation, successful and concurrent recovery, existing-controller clock fences, retained custom/empty policy, damaged authority, safe errors and website message rejection. Existing uncertain-commit adapter tests remain active.

Native Firefox 157.0 runs `firefox-distribution.py` in fresh profiles against a real package clone with `core.autocrlf=true`. Healthy first use verifies managed data and automatically commits 51 Whitelist hosts with fresh revision and no copied runtime permissions. A separate deliberately converted bundle fails before policy initialization, reports `BUNDLED_BLACKLIST_INVALID`, remains failed on premature Recovery, and successfully retries through the actual UI after asset repair. Both scenarios preserve policy through repeated Recovery and background reload and show destination cards. [Sanitized evidence](evidence/firefox-distribution-d29.json) records these observations. This reproduces a portability defect matching the reported symptoms; the friend's exact Firefox/storage environment was not independently inspected. Older checkout repair instructions are in the [extension guide](../extension/README.md#repairing-an-older-windows-checkout).

## Greylist request preparation evidence (D28)

The HTTP entry follow-up in **0.1.9** passes **180 extension tests** and **191 Core tests**, builds and both typechecks. It exercises the exact Amazon → Drive → HTTP Goodreads sequence, HTTPS-only preparation for HTTP inputs, fixed scope/expiry, and current manual/managed denial. Native Firefox confirms an actual HTTP first navigation and HTTPS discovery, then one explicit cycle releases the canonical site. [The owning contract](firefox-stabilization.md#d28-results) records the separate versioned evidence and conservative fallback limits.

Extension **0.1.8** fixes Goodreads' reproduced canonical-host mismatch by preparing an observed apex/`www` scope before Start. **191 Core and 177 extension tests pass**, with builds and typechecks. New tests cover discovery correlation/failure/cleanup, disclosed frozen scopes, idempotent Start, current denial checks, stale/foreign contexts, operation ordering, persistence failures, cancellation/expiry, legacy records, restart and display selection by authoritative request ID. Core semantics are unchanged.

Native Firefox 157 reproduces the 0.1.7 failure, verifies response-header feasibility, and passes actual 0.1.8 UI scenarios for Goodreads and Amazon with one wait, one confirmation and one fixed-expiry grant. Policy stays unchanged and no Journey is created. [The owning contract and sanitized evidence](firefox-stabilization.md#d28-results) distinguish these public homepage checks from authenticated compatibility. Unrelated/login redirects and failed discovery retain exact-host behavior.

## Friend prototype and temporary-access evidence (D27)

Extension **0.1.7** automatically initializes genuinely empty development installations with the user's supplied **51 exact Whitelist hosts** and empty manual Blacklist. The set matches the existing reviewed preset; policy revision, counters and runtime state are fresh. Reload preserves existing custom or empty policies, and unavailable/damaged initialized authority cannot trigger a default-policy replacement.

Five `extension/tests/bootstrap.test.mjs` tests cover first-run save/READY publication, preserved existing/empty policy, concurrent first runs and idempotent reload, failed initialization writes, and unavailable/malformed authority. Eight `extension/tests/temporary-access.test.mjs` tests cover saved grants across contexts, grouped aliases, pending/ready/Journey exclusion, exact expiry without renewal, current manual/managed/Whitelist decisions, revision staleness, complete invalid state and rollback, persistence failure, and stable verified housekeeping. Totals: **191 Core and 150 extension tests passed**, with build and type checks. Core semantics are unchanged by D27.

Native Firefox 157.0 passes `firefox-e2e.py --friend-prototype-only`: a fresh profile receives 51 hosts at revision zero without setup or copied runtime state; synthetic policy is then prepared through real Vault waiting/confirmation. A Greylist request appears only after explicit saved confirmation, its Home countdown advances without recreating the row or stealing focus, a 500-pixel window fits, unavailable UI transport hides access claims, background reload preserves policy and the grant's original deadline, and real expiry removes both the row and retained page. The test uses only synthetic local sites and no credentials. [Sanitized evidence](evidence/firefox-friend-prototype-d27.json) records the observations.

## Greylist canonical alias evidence (D26)

Extension **0.1.6** applies the existing approved explicit-alias scope to Amazon Sweden outside the Whitelist preset. A credential-free HEAD observed HTTP 301 from `amazon.se` to `www.amazon.se` on 2026-10-03. The new single-cycle regression failed against the old adapter's apex-only request and passes with the explicit declaration.

Seven `extension/tests/access-aliases.test.mjs` tests exercise the real controller and repository with fake browser events/time: one-cycle redirect; unchanged classification and no inferred aliases; www initiation and shared frozen request; manual/managed denial of either alias; failed/conflicted/unknown confirmation saves; legacy singleton scope preservation; restart and expiry. They also reject premature/duplicate confirmation, unrelated subdomains, lookalikes and other country domains. Existing Overleaf and preset tests pass. Totals: **191 Core and 137 extension tests passed**, with package builds and both type checks.

Native Firefox 157.0 ran `firefox-greylist-alias.py` separately from each Amazon entry hostname in fresh profiles. The real UI listed both exact hosts before Start, required the cooldown, and needed one explicit Confirm click to display `www.amazon.se` with `ACTIVE_GRANT`. Each run retained one fixed-expiry grant, consumed its pending request, rejected premature/duplicate confirmation, preserved policy and created no Journey. The apex run also observed the actual HTTP redirect. [Sanitized evidence](evidence/firefox-greylist-alias-d26.json) records the observations. This is a public navigation authorization check; no shopping, credentials or authenticated flow was tested. Undeclared alias pairs still require separate explicit scopes, and older saved records never widen on reload.
## Development: category declutter and explicit end of access

See [native evidence](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/home-declutter/README.md). Open a populated category:
all sites are present, the result region scrolls, and no Show all/fewer control or
layout-preference write occurs. Select a new local icon, reload, and verify picker
keyboard access at 125–200% zoom. During wheel motion, hover alone cannot open a
chooser or flash labels; explicit activation and cancellation remain available.

Start/wait/confirm a Greylist request, then End access. Its complete alias grant
is removed only after commit; affected open tabs and released delayed responses
are blocked. Check unrelated grants, allowed sites, policy and settings are
preserved. Test wrong/expired/stale IDs, duplicate end/confirmation, failed,
conflicting and unknown writes, and restart. A later request starts a full wait.
Website-origin and read-only popup messages cannot issue END_ACCESS. Embedded
challenge scripts/frames remain resources; top-level denial still applies.

### Home simplification / folder mirror (development)

- Required bookmark consent connects once through the journaled toolbar merge;
  explicit disconnect and unresolved conflicts survive restart.
- Native folders/children are never synchronization mutation targets; supported
  exact nested URLs display with path labels and remain gated on launch. Icons
  survive restart and reject stale concurrent writes. Overflow uses one folder.
- Home legacy access links show the original context's request in the Greylist
  strip. Waiting cancels; readiness alone grants nothing; Allow explicitly commits;
  End terminates only the identified grant. Unavailable/expired state cannot act.
- Single-column categories preserve preferences; one-row access overflow scrolls.
  The [archived Home checks](https://github.com/JinhaoR/AtlasCore/tree/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/evidence/home-simplification)
  include keyboard and zoom results and headless motion measurements.

## Bundled visual themes (development)

- Default appearance matches the pre-extraction checkpoint; layout, pin geometry,
  navigation and Core rules do not depend on the theme.
- A bundled light palette covers main UI, forms, popovers, compass and access
  states without component-specific application branches.
- Selection saves only a closed presentation ID; failed/uncertain writes retain
  work and the last acknowledged appearance. Cross-page updates use native
  storage events. First-frame startup and full restart restore the saved theme.
- Switching retains search, dirty editor/caret and pin nodes without fetching
  icons, issuing background commands or adding a refresh loop.
- Local fonts/licences, tested text/focus contrast, narrow windows and zoom remain
  verified. See [contract](themes.md) and [evidence](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/repository-cleanup.md#themes).
