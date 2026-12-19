# AtlasCore agent instructions

## Development and retention

Preserve every signed and prepared release byte. Signing, submission, deployment,
committing, pushing and everyday Firefox profile changes each require separate
authorization. Release checks cover all applicable themes, native upgrade,
restart and rollback, and independent source reproduction. Keep release notes
in [version history](docs/version-history.md).

Keep [direct site editing](docs/destination-polish.md) in Sites,
[bulk confirmation](docs/independent-vault.md) in Vault and [exact editable timing](docs/ui-design.md#settings-and-navigation)
in Settings. Keep one shared Vault renderer, compact summaries, stable controls,
waits, confirmation, stale/conflict checks and failed-save recovery.

Clock and crash work remains development-only. No new package or profile changes.
Only OBSERVE_TIME may recover UNAVAILABLE/CLOCK_ROLLBACK with no pending commit,
once the actual supplied clock reaches the same owner's memory and persisted
floors. Use the existing Firefox observation timer, full open, revalidation and
persistence. Preserve fixed deadlines and end interrupted Journeys. No second
timer, clamping, command replay or automatic internal-fault recovery.
Retain the bounded hostname checks, accepted language, full validation,
fail-closed latch, explicit Recovery and all history. The 0.3.2 Firefox trigger
remains unproven. See [storage reliability](docs/firefox-storage-reliability.md).

## Start here

Read [README.md](README.md) for current status and commands, and the requirements
in [foundation.md](docs/foundation.md). Then read the owning contract and relevant
architecture/acceptance sections for the change. Use the task map in
[development.md](docs/development.md) to find them. Read
[lessons-from-zenith.md](docs/lessons-from-zenith.md) when touching enforcement,
correlation or persistence. Use the [image gallery](docs/screenshots/README.md)
for current screenshots and the location of editable artwork.

Current user instructions supersede historical guidance. Keep important decisions
in the owning repository document; do not depend on conversation memory. Identify
conflicting current contracts before changing behavior. Resolve only blocking
product questions, and never request renewed approval for an already approved rule.

## Firefox UI changes

1. Find the owner and consumers in the [UI map](docs/ui-map.md) and [architecture](docs/ui-architecture.md).
   Follow the [editing guide](docs/ui-editing.md). Reuse a [control and variant](docs/ui-design.md)
   or explain the exception.
2. Verify the affected workflow and theme in Firefox. Preserve both compass themes'
   art, colors, keyboard labels, pin targets, steady faces, focus and reduced motion.
   Keep Home usable at desktop zoom and scrollable on short or narrow windows.
   Compare native geometry and animation timing before performance claims.
3. Update the map when ownership changes. Update the guide and [production preview](extension/preview/README.md)
   for new patterns. [Theme artwork](themes/README.md) lives outside the UI package.

From the root, build once with `npm --prefix extension run build`, then use
`node --test extension/tests/ui/sites/site-directory.test.mjs` or the matching
test and `npm --prefix extension run preview:ui`. Follow the verification tiers below.

## Invariants

- AtlasCore decides; adapters execute. Keep one pure TypeScript Core package and
  one Firefox adapter. Core contains no browser, UI, filesystem, networking or
  real-clock calls. It does not implement TLS, OAuth, cookies or authentication.
- Preserve default Greylist, manual Blacklist precedence, explicit confirmation,
  fixed deadlines, scoped grants, current revisions and successful persistence.
  Invalid/unavailable authority fails closed; never initialize over damaged state.
- Keep website-origin data outside privileged commands. A library import, claimed
  origin or cached UI collection is not authority. All frontends use Core decisions.
- A candidate or pure domain success is not a committed policy. Keep atomic CAS,
  unknown-outcome reconciliation and explicit confirmation; never auto-replay it.
- Presentation metadata, pins, usage, Home layout and draft previews never grant
  permission. Failed saves retain unsaved work and truthful recovery feedback.
- Exact hostnames remain the default. No implicit apex/www equivalence, wildcard
  rules, provider trust, supporting-domain database, learned relationships,
  Context Whitelist or link inheritance. Electron remains deferred.
- Do not copy Zenith code. Do not add workflow frameworks, UI frameworks,
  unrelated packages or dependencies without a demonstrated need.
- Never log credentials, cookies, tokens, private profiles or credential URLs.
  Diagnostics use closed codes and bounded hostname-only navigation history.

## Current contracts

Use these owners over historical milestones.

- [Core](docs/architecture.md) validates complete state with explicit time before commit and publication.
- [Strict Whitelist removal](docs/whitelist-removal.md) alone may skip waiting after explicit review of existing exact or scoped terms. No batch splitting. Additions, mixed changes, Blacklist and timing stay protected. Frozen proposals become stale.
- [Subdomains](docs/whitelist-scopes.md) default off. Require explicit choice and Vault for additions. Legacy terms stay exact. Only separate exact Whitelist entries can override managed blocking. Manual Blacklist wins.
- [Firefox gate](docs/firefox-adapter.md) covers top-level navigation, real effects and context/request generations. Gate launchers and distinguish resources from navigation.
- [Journey](docs/firefox-journey-polish.md) requires bounded browser-attested departure from a loaded Whitelisted root. Later unfamiliar steps require HTTP redirect or attested POST from the loaded current intermediate. Preserve fixed lifetime, hops, context and expiry-return renewal veto.
- [Download Intent](docs/firefox-downloads.md) is ephemeral and separate from Journey. Require browser-attested activation and response correlation. Unfamiliar HTML needs ordinary authorization. No permanent grant or inheritance.
- [Greylist aliases](docs/firefox-stabilization.md) require explicit aliases or bounded credential-free HTTPS apex/www discovery before Start. Disclose and freeze exact scope. Never widen saved requests/grants.
- [Managed policy](docs/managed-policy.md) verifies pinned feeds at build and startup. Core owns precedence. Missing initialized authority never counts as first run.
- [Curated migration](docs/curated-expansion.md) allows one approved additive union for all installs without device IDs. Preserve custom hosts, Blacklist and settings. V3 excludes Wikipedia/YouTube. Accept frozen v2 receipts without reapplying. Only the approved initial expansion may restore removed entries. Never auto-remove permissions.
- [Editor reliability](docs/editor-reliability-0.1.19.md) keeps unfinished edits separate from frozen receipts. Preserve dirty fields, acknowledgement-only saves and display-only retries.
- [Home organization](docs/home-organization.md) owns saved category identity, order, visibility and icons. Keep icon and pin actions in the directory, bookmark connection and named shortcuts in Settings.
- [Everyday controls](docs/everyday-controls.md) require a read-only popup with closed shortcuts and stationary desktop category/search panel. Keep optional bookmark sync under one serialized presentation owner with durable external intent, CAS and explicit conflict review. Bookmarks grant nothing.
- [Rendering](docs/ui-stability.md) requires one visible-page refresh owner, quiet unchanged reads/setters, stable nodes, epoch-fenced replies and cleanup. Keep [compact review, structural comparison and bounded diagnostics](docs/quality-pass-0.1.19.md).
- [Storage](docs/firefox-storage-reliability.md) uses readonly loads and strict atomic migration/commit. Allow one same-owner recovery only for confirmed transient LOAD/COMMIT abort. Exclude unknown outcomes. Closed stage/class diagnostics do not establish the idle INTERNAL_ERROR cause.

## Release boundaries

Preserve extension ID `atlas-development@atlas.invalid`. Release tooling stays
outside Core. [firefox-private-release.md](docs/firefox-private-release.md) owns
packaging, reviewer-source reproduction and offline verification. Never rebuild
or resubmit a signed version to repair verification. Keep strict runtime hashes
and the existing limited signing-metadata/manifest-formatting exceptions.
The retained signed 0.2.8 is the native upgrade baseline; prepared 0.3.0 is not
the later development tree. Older native historical scenarios require an
explicit externally retained baseline, not a silent substitute.
[firefox-backup.md](docs/firefox-backup.md) and
[windows-deployment.md](docs/windows-deployment.md) own migration/deployment.
Live deployment needs separate authorization; tests use isolated synthetic state.

## Working method and evidence

1. State the bounded result and responsible layer. Inspect before editing.
2. Reproduce and measure performance defects before claiming an optimization.
3. Make the smallest supported change; avoid speculative refactors/caches.
4. Test behavior with fake time/isolated storage, including affected failure paths.
5. Follow the verification tiers in [development.md](docs/development.md). Build
   once per code revision; focused tests during iteration, full regressions for a
   completed cross-subsystem pass/release. Do not weaken release checks.
6. Browser claims require native evidence. Separate unit, mocked adapter, native,
   historical and unverified observations. Synthetic faults do not prove user causes.
7. Review the diff, preserve unrelated work, update the owning document and report
   results/limits. Avoid duplicating whole contracts or old test counts everywhere.
8. After retaining sanitized results, remove only this task's identified disposable
   profiles/runtime copies. Never broadly delete `.tools` or other sessions' work.
