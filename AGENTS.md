# AtlasCore agent instructions

## Current work and retention

Phase 2A/2B is a development change to Firefox's directory interaction and batch
editing. Follow [directory editing and batch review](docs/destination-polish.md).
Retain signed and prepared releases. Settings shows durations in exact, editable
units and uses the existing protected timing workflow. Its layout and section
ownership are documented in [Settings and navigation](docs/ui-design.md#settings-and-navigation).

Keep retained release bytes intact. Signing, submission, deployment, committing,
pushing and changes to the everyday Firefox profile require separate authorization.
Release checks cover both themes, native upgrade/restart/rollback and independent
source reproduction. Keep release notes in [version history](docs/version-history.md).

Site review and Vault belong in All Sites. Timing review belongs in Settings.
Keep one shared Vault renderer, compact summaries, stable controls and the
existing wait, confirmation, stale/conflict and failed-save boundaries.

The user-authorized clock fix is development-only. Core's OBSERVE_TIME may recover
only UNAVAILABLE/CLOCK_ROLLBACK with no pending commit, after the actual supplied
clock catches up to the same owner's in-memory and persisted floors. Use full
open/revalidation/persistence; preserve fixed deadlines and end interrupted
Journeys. No clock clamping, command replay, automatic internal-fault recovery,
profile changes or new release package. Preserve all retained release bytes.
The existing Firefox timer supplies observations; no second recovery timer.

The 0.3.2 crash follow-up localizes the exported VALIDATE_LOAD/InternalError stack
to hostname regexp validation while reading a Journey. Bounded ASCII/label checks
remove that operation without changing accepted hostnames. This is a targeted
mitigation: the user's underlying Firefox trigger has not been reproduced.
Keep full validation, fail-closed latching, explicit Recovery and all saved history;
do not prune records or add automatic internal-fault retries. This is development
only; preserve all retained releases and the preceding compass work. See
[storage reliability](docs/firefox-storage-reliability.md) for evidence and limits.

Keep both themes? compass art, colors, keyboard labels, pin targets and reduced
motion behavior. Home fits desktop zoom and scrolls on short or narrow windows.
Preserve steady pin faces and visible keyboard focus. Compare native scroll
geometry and animation timing before making performance claims. The
[theme guide](themes/README.md) covers background authoring.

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

For Firefox UI changes, consult the [markup, behavior and style ownership map](docs/ui-architecture.md).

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

## Current contracts (use these, not older milestone descriptions)

| Area | Owning contract and essential boundary |
| --- | --- |
| Policy/planner/controller | [architecture.md](docs/architecture.md), [foundation.md](docs/foundation.md): complete state validation, explicit time, commit before publication. |
| Whitelist subtraction | [whitelist-removal.md](docs/whitelist-removal.md): explicitly reviewed strict removal of existing exact/scope terms can commit without waiting. Additions, mixed batches, Blacklist and timing changes retain Vault. Pending proposals remain frozen and become stale; do not silently split batches or create a general bypass. |
| Optional subdomain scope | [whitelist-scopes.md](docs/whitelist-scopes.md): default off, explicit choice; additions use Vault. Manual Blacklist wins. Broad scope cannot bypass managed blocking; only a separate exact Whitelist entry can. Legacy rules remain exact. |
| Firefox gate | [firefox-adapter.md](docs/firefox-adapter.md): top-level navigation, actual effects, context/request generations, ordinary gated launchers. Resources are not user navigation. |
| Journey | [firefox-journey-polish.md](docs/firefox-journey-polish.md): bounded browser-attested first departure from a loaded Whitelisted root; subsequent unfamiliar steps require HTTP redirect or attested POST from the loaded current intermediate. Preserve fixed lifetime/hops/context. No provider trust. Expiry return has a renewal veto. |
| Download Intent | [firefox-downloads.md](docs/firefox-downloads.md): separate ephemeral operation with browser-attested activation and response correlation; unfamiliar HTML needs ordinary authorization. No shared Journey, permanent grant or inheritance. |
| Greylist aliases | [firefox-stabilization.md](docs/firefox-stabilization.md): explicit aliases or bounded credential-free HTTPS apex/www discovery before Start; disclose/freeze exact scope. Saved requests/grants never widen. |
| Managed blocking/defaults | [managed-policy.md](docs/managed-policy.md): pinned feed bytes verified at build/startup, Core owns precedence. Missing initialized authority is not first run. |
| Curated migration | [curated-expansion.md](docs/curated-expansion.md): user-approved one-time additive union for all installs, no device IDs; preserve custom hosts, Blacklist and settings. Current v3 excludes Wikipedia/YouTube. Frozen v2 receipts remain valid without reapplying. Previously removed entries may return only in the expressly approved initial expansion; saved permissions are never automatically removed. |
| Draft/Vault editing | [destination-polish.md](docs/destination-polish.md), [editor-reliability-0.1.19.md](docs/editor-reliability-0.1.19.md): persistent editable batches and separate frozen receipts. Preserve dirty fields, stale/conflict checks, acknowledgement-only saves and display-only retry. |
| Home and controls | [Home organization](docs/home-organization.md) owns saved category identity, order, visibility and icons. Categories and sites expose their own icon and pin actions in the directory. [Settings](docs/ui-design.md#settings-and-navigation) owns bookmark connection and named shortcuts. These presentation choices are independent of authority. |
| Everyday controls / bookmarks | [everyday-controls.md](docs/everyday-controls.md): read-only toolbar popup with closed shortcuts; stationary desktop category/search panel; optional native bookmark sync under one serialized presentation owner. Durable external-operation intent, CAS and explicit conflict review; no bookmark-based authorization. Supersedes the earlier no-popup and expanding-category layout. |
| Rendering | [ui-stability.md](docs/ui-stability.md): one visible-page refresh owner, quiet unchanged reads/setters, stable DOM identity, epoch-fenced replies and cleanup on close. [quality-pass-0.1.19.md](docs/quality-pass-0.1.19.md) owns the final owner extraction, compact editing/review, structural comparison and bounded diagnostic retention. |
| Storage/recovery | [firefox-storage-reliability.md](docs/firefox-storage-reliability.md): readonly ordinary loads; strict atomic migration/commit. One same-owner recovery only for confirmed transient LOAD/COMMIT abort, never unknown outcomes. Do not clamp clocks. The user's idle INTERNAL_ERROR trigger remains unknown; closed stage/class diagnostics are diagnosis, not a proven fix. No speculative history pruning or internal-fault auto-recovery. |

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
