# Independent Vault changes

This development contract replaces the single pending proposal and routine
pre-submission review for site edits. It preserves the [strict removal
exception](whitelist-removal.md#core-boundary), [explicit scopes](whitelist-scopes.md)
and [controller publication boundary](architecture.md#ownership-and-publication).
A name, category, shortcut, icon, pin or local recovery record cannot grant access.

## What starts a wait

A successful Add site submits one protected change and keeps the user in place.
The committed policy remains active. Several sites can wait at once. The
confirmation screen shows the exact consequences, including additional
addresses, changed scope and affected built-in block list exceptions.
Changing only presentation does not start or reset a wait.

Core takes explicit owner time. At submission it freezes the **current**
Vault timing, creation time, `readyAt = createdAt + waitMs` and
`confirmBy = readyAt + confirmationWindowMs`. The timer begins with the
submitted transition, which requires an acknowledged save before publication.
The same rule applies to reducing the wait itself. A future configuration
change applies to new submissions only.

| Time in Core | Result |
| --- | --- |
| `now < readyAt` | Waiting. |
| `readyAt <= now < confirmBy` | Ready if all preconditions still hold. |
| `confirmBy <= now` | Expired. Confirmation fails. No cleanup action is needed. |

Closing Firefox consumes elapsed time. The existing observation and clock
rollback rules still govern every command. There is no second timer or automatic
confirmation. Presentation omits expired rows. Core may retain their immutable
records until the next successful submission, which drops expired entries before
checking capacity. An expired ID cannot be edited into another wait.

## Commands and identity

[The planner](../packages/core/src/atlas-planner.ts) accepts closed command
shapes. [Vault operations](../packages/core/src/vault-operations.ts) derive the
write set from the validated authority. The extension supplies intent and the
revision the person edited. Only the trusted owner supplies time and authority.

| Command | Required intent and effect |
| --- | --- |
| `PROPOSE_SITE` | A complete candidate policy and its `basePolicyRevision`. The editor also sends all `scopeHostnames` for one logical site and a local `submissionId`. Every changed term must belong to that scope. |
| `PROPOSE_SETTINGS` | A candidate configuration and its `baseConfigurationRevision`. One independent settings change can be pending. |
| `PROPOSE_RESTORE` | The trusted adapter computes an additive candidate and its base policy revision from the current policy and bundled terms. It has a separate confirmation. |
| `REMOVE_WHITELIST` | A strict subtraction of existing exact or scoped allowed terms after explicit review. Block changes, replacement scopes, additions and mixed edits do not qualify. |
| `REVIEW_POLICY` | Read-only review of one proposal ID. |
| `CANCEL_POLICY` | Consume only this ID without changing authority. |
| `CONFIRM_POLICY` | Confirm a single ready ID. |
| `CONFIRM_SITES` | Confirm precisely the nonempty list of distinct ready site IDs in `proposalIds`. No candidate, deadline or dynamic selection predicate is accepted. |

Every item uses the common monotonic `nextProposalId` counter. **An ID is
also a version.** A protected site or settings edit supplies its `replaceId`
and receives a new ID and a fresh wait in the same commit that removes the
old item. No failure can leave half of this replacement applied. Repeating
identical intent points to the original ID, preserving its dates and receipt.
The controller rejects an external rewrite or resurrection of a previously
observed ID, including across storage version changes. New counters and
revisions must remain safe integers.

## Applying only the intended effect

[Vault change validation](../packages/core/src/vault-changes.ts) requires
canonical before and after terms for the site's explicit addresses. These
include unchanged addresses that belong to the same edit. Core also records
the surrounding ancestor scopes, descendant exceptions and managed exceptions
relevant to the decision. It compares exact terms, not only their effective
allow or deny outcome. For example, an exact allowance under an existing
parent scope can override a built-in block. A broad scope alone cannot.
Manual blocks retain precedence.

A shared explicit address or intersection with a pending subdomain scope
requires resolution. A conflicting submission fails without modifying its
predecessor. A committed removal that changes a pending item's baseline leaves
that item inspectable and cancellable. Replacing the conflicted terms requires
a new wait. An unrelated policy revision does not disturb the item's dates.

At activation the caller freezes the IDs actually offered for that action.
Core checks the ID list, kinds, uniqueness, time, coverage, managed exceptions
and current preconditions against one validated snapshot. Only ordinary sites
are eligible for bulk. A waiting site that becomes ready later cannot join.
A cancellation, replacement, expiry or conflict on **any** selected ID rejects
the entire selection. The observation checkpoint may still advance time.

A successful site confirmation replaces only the selected addresses on the
latest policy. Core validates the combined result, consumes exactly the selected
IDs and advances the policy revision once. Prior requests and grants become
stale and active Journeys end under the existing revision rules. Current
settings and unselected changes survive. Settings confirmation changes only
configuration and its revision. It cannot reinstall a previous policy or
renew the dates of prior requests.

The controller saves one complete candidate against the latest storage
version, reloads it and verifies authority before publishing success. A stale
write never retries automatically. A lost acknowledgement blocks publication
until the repository resolves that commit ID. A new explicit action is needed
after a definite failure. The controller never replays the original command.

## Display receipts and bounds

`vaultState.changes` contains at most 256 records, with at most 4,096 addresses
per stored list and 32,768 hostname occurrences across the collection. A new
submission beyond the budget fails without evicting live work. A separate
`applied` log retains the latest 1,024 committed independent IDs in commit
order, their resulting policy/configuration revisions and any opaque site
submission IDs. Multiple rows in one commit share revisions. The ID order can
decrease when a person confirms B before A.

The Firefox editor persists the submission ID before sending a site change.
A matching pending item or applied receipt supports recovery after a lost
response. A guessed next ID cannot identify a submission. Display-only retries
must verify the corresponding successful change and relevant current details.
A missing or evicted receipt is insufficient proof to apply metadata or replay
a policy operation. Cancellation and expiry produce no applied receipt.

## Upgrade paths and limits

The repository envelope stays at `schemaVersion: 2`. The nested Vault now
requires `schema: 2`, `changes` and `applied`, in addition to the five prior
fields. [Core migration](../packages/core/src/atlas-state.ts) accepts only
closed, recognized prior shapes. The Firefox repository rereads inside an
atomic write transaction and uses a fresh storage version before publication.

- A version 1 envelope first acquires the previous installation's protected
  configuration and zero configuration revision under the existing migration.
- A version 2 envelope from 0.4.5 has a five-field Vault without a nested
  version. The migration adds the nested marker and empty collections.
  Active policy, configuration, access and Journey records, counters, original
  proposal IDs, timestamps and last applied legacy marker are preserved.
- The legacy `pendingProposal` remains one separately confirmable whole batch.
  It cannot join bulk confirmation or be split. Both original revision guards
  apply, so a stale batch stays stale. Legacy `PROPOSE_POLICY` and unversioned
  `PROPOSE_SETTINGS` still use this compatibility slot. The prior
  `lastApplied` ordering rule applies only within this slot.
- A malformed state, partial new shape or unknown schema fails validation.
  Initialized storage cannot become a fresh installation. Presentation,
  bookmarks, pins, curated receipts and recovery history have independent
  owners. Migration grants no permission, submits no draft and restarts no wait.
- Older releases expect a closed five-field Vault and cannot read this newer
  representation. Downgrade requires a separate compatible backup. Never strip
  the new fields or reset initialized data. [Portable backups](firefox-backup.md)
  still carry selected policy and settings for explicit restoration, without
  any runtime authority, pending changes or applied evidence.

[Direct editing and display recovery](destination-polish.md#presentation-persistence-and-upgrade)
describe how the Firefox workspace pairs per-site receipts with these IDs.
See the [native gallery](evidence/independent-vault/README.md) for examples
and the isolated browser commands.

[Fake-clock and repository tests](../packages/core/tests/independent-vault.test.mjs)
exercise the 09:00, 09:05 and 09:10 sequence, out-of-order restart, conflict,
expiry, managed exceptions, identity, migration and acknowledgement boundaries.
They use synthetic state and do not establish native storage durability.
