# Atlas Core foundation

**Current development contract.** [Independent Vault changes](independent-vault.md)
supersede the single pending proposal in D10 and routine batch submission in
Milestone B. Each site starts its own fixed wait on successful submission.
The user confirms individually or confirms the exact ready site selection
atomically. Settings and bundled restoration have separate confirmations.
The older milestones below document the original decisions.


Status: Milestones 1 through 3, D11 Journeys, and D13 aggregate planning implement pure domain logic. D14 adds a controller with repository/clock ports. D15 authorizes the first Firefox adapter and transactional repository; its scope and evidence are tracked in the adapter document. Context Whitelist and broader models remain deferred.

**Optional scope decision (2026-10-29, development 0.1.19):** The user explicitly
requests a selectable domain-and-all-subdomains Whitelist permission through
Vault. This narrowly supersedes the earlier exact-only restriction for selected
terms; existing entries, aliases, defaults and temporary grants remain exact.
The user confirms that additional descendants retain managed blocking unless
separately exactly Whitelisted; manual Blacklist always wins. No automatic
promotion or organization inference. [whitelist-scopes.md](whitelist-scopes.md)
owns the policy field, broad future-namespace risk, review and compatibility.

**D30 settled direction (2026-10-04):** Firefox presents destinations/services while Core keeps exact-host authority. Sites policy changes use existing Vault; display metadata and local ranking carry no permissions. Journey timeout returns the owning tab to its recorded trusted origin under current policy, without automatic Journey renewal. Optional apex/www terms are disclosed in new/edit drafts and never migrate into saved policy silently. See [destination-polish.md](destination-polish.md) for the contract and evidence.

**D31 settled direction (2026-10-04):** The user removes desktop sidebar expansion and requests a permanent icon rail. Home category previews adapt to available width, stay one row tall and show at most five destinations; explicit Show all may reveal more rows. Cards keep their height. This changes presentation only; policy, ranking and pins retain their existing rules. [ui-design.md](ui-design.md) owns the behavior and browser evidence.

## How to read status labels

The user-authorized [final 0.1.19 quality pass](quality-pass-0.1.19.md) keeps
authorization/history semantics unchanged. Its diagnostic retention is bounded
presentation data, never recovery authority. Structural comparison and immutable
wrapper reuse do not replace complete validation or persistence acknowledgement.
The original intermittent runtime exception remains unidentified.

**Requirements** describe the user's requested product and its essential correctness properties. **Decisions already made** record explicit direction or clarification. **Proposed architecture** records recommendations that still need adoption. **Open questions** identify behavior that must not be guessed during implementation.

An assistant recommendation is not user approval. Historical Zenith behavior does not resolve an Atlas open question. Later decisions should update this document with their date, rationale and effect on tests.

## Requirements

### R1. Intentional access

The starting point is default-deny visible access. Users deliberately choose their ordinary destinations beforehand. A Ulysses contract introduces time and explicit reconsideration between an impulse and exceptional access or a lasting change to restrictions.

This is not a general-purpose focus toggle that immediately disables the access model.

### R2. Three site classes

- **Whitelist:** durable permission for ordinary access under the rule's defined scope.
- **Blacklist (`Policy.blacklist`):** explicit/manual exclusion that overrides Whitelist membership, temporary grants, and Journey authorization for actions governed by Atlas. D17's separately managed upstream data follows the [managed policy contract](managed-policy.md); it is not inserted into this list.
- **Greylist:** the remainder, including unknown sites. It need not be a stored list.

The scope of a site rule must be explicit and consistent. Hostname matching must not use arbitrary substring comparisons. Blacklist precedence does not imply that every background connection is submitted to Atlas.

### R3. Temporary access is not durable permission

Ordinary intentional Greylist access requires an explicit start, a cooldown and a later explicit confirmation. Time passing alone must not grant access. An Access Grant has a defined scope and expiry, does not reclassify the site, and cannot override the Blacklist. D11, narrowed by D18, separately authorizes bounded Journey access to intermediate destinations while attempting to reach a Pure Whitelist root; it creates no Access Grant.

Closing a prompt or restarting a frontend must not let the user skip the required wait or replay an already consumed confirmation. D9 adopts fixed grant expiry across reload; actual durable restart protection still requires storage integration.

### R4. Vault protects commitments

The **Vault** is the concept governing protected changes to durable access rules. It is not a website-password store. Proposing or previewing a change does not apply it. The previous policy remains active until the required wait, explicit confirmation, and successful atomic commit complete.

Changes must be reviewed as concrete consequences. Changing the proposal must not reuse a confirmation for different contents. A proposed reduction to a protective delay must not take effect early enough to bypass the delay already protecting that change.

The user-authorized [Whitelist-removal rule](whitelist-removal.md) permits strict
Whitelist subtractions after explicit review and successful atomic persistence,
without a cooldown. Additions, mixed policy batches, Blacklist and timing changes
retain Vault. Existing frozen proposals are never silently changed.

### R5. A browser-independent decision engine

Core answers: given a requested action, policy, access state and time, what should happen? Outcomes include allow, deny, wait and require confirmation. These are semantic outcomes; exact API names are proposed separately.

Core must be testable without a graphical application or browser. It knows no tabs, windows, browser events, HTML, JavaScript execution APIs or authentication-provider protocols.

### R6. Normal browsing remains browser functionality

Atlas controls intentional visible access. An authorized website's ordinary background requests are not failures merely because their destinations are absent from the Whitelist.

The browser engine and websites handle JavaScript, cookies, origin isolation, TLS and normal authentication. The interface maintains a safe integration with that engine. Atlas Core does not reproduce those mechanisms.

### R7. Pure Whitelist accessibility

Pure Whitelist destinations must be usable when reaching them requires intermediate domains. D11 replaces the former catalog requirement with a temporary Journey bound to a root destination, one context, a fixed deadline, and a hop limit. A global supporting-domain database is excluded; Atlas does not maintain internet dependency knowledge.

Blacklist still overrides every governed navigation. Under D18, unfamiliar intermediate hosts can receive bounded Journey authorization only with trusted continuation evidence, without becoming trusted or changing policy. This authorizes a limited attempt, not a claim that a host is necessary or safe. Context Whitelist, learned relationships, trust graphs, and link inheritance remain deferred.

### R8. Reliable state and explanations

Invalid or unavailable authorization state must not result in an allow fallback. Damaged initialized storage must not silently become an unrestricted fresh installation. An operation must not be reported as committed before its required persistence succeeds.

The interface needs stable decision reasons and the relevant deadlines. Presentation state does not supply authorization. Browser data and Atlas policy data have distinct lifecycles; clearing cookies must not become a cooldown or Vault reset.

### R9. Keep the new project small

Build a fresh application-independent core using Zenith as a source of lessons. Do not migrate its implementation directly. Additional systems must solve an agreed Atlas requirement rather than reproduce historical machinery.

## Decisions already made

**Clock catch-up (2026-11-15):** The user requests a fix for CLOCK_ROLLBACK.
Keep the backward-time guard, but let OBSERVE_TIME recover that single latch after
the actual clock reaches the owner's in-memory and persisted floors. Full
authority validation and acknowledged persistence still precede READY. No clock
clamping, deadline changes, confirmation replay or internal-fault auto-recovery.
This supersedes manual-only clock recovery in earlier investigation notes; see
[storage reliability](firefox-storage-reliability.md).

**0.1.18 idle INTERNAL_ERROR (2026-10-30):** New evidence shows an unavailable
controller with no failed commits while the user left a page untouched. This
narrows the failure class but does not identify the exception or prove that a
download/arrival caused it. Development 0.1.19 retains closed internal fault
diagnostics across Recovery; it does not change permission, retry eligibility or
unknown-outcome rules. [The owning investigation](firefox-storage-reliability.md)
distinguishes fault injection from the still-unknown original trigger.

**0.1.17 idle recurrence (2026-10-29):** Correct the separately reproduced
readonly LOAD-abort recovery gap in the Firefox adapter, with the same owner,
single-attempt and no-replay boundaries. Retain the last controller interruption
across Recovery so non-storage causes remain diagnosable. The actual reported
trigger is unknown. Clock rollback and unknown outcomes stay closed; no clock or
Core semantics change. See [storage reliability](firefox-storage-reliability.md).

**0.1.18 correction and audit (2026-10-29):** Omit both YouTube defaults from the
same pending curated migration, without removing existing saved permissions or
changing other catalog hosts. The [performance audit](performance-audit-0.1.18.md)
owns measured display/lifecycle fixes. Display grouping cannot supply authority;
preserve fresh Core validation, acknowledged writes and all existing recovery.

**Curated expansion (2026-10-29):** The user explicitly approves the fixed academic
and infrastructure catalog for fresh installations and a one-time additive upgrade
for all existing installations, without installation identifiers. Previously
removed curated entries may return unless Blacklisted; the current default-Greylist
model remains unchanged. Preserve custom Whitelist entries and configuration,
store one atomic receipt, and retain normal policy-revision invalidation. The
[owning contract](curated-expansion.md) supersedes the earlier declined exception.

**Daily-use storage reliability (2026-10-21):** Fix 0.1.16's latched unavailable
state after a transient aborted write in the Firefox storage/adapter layer.
The [owning contract](firefox-storage-reliability.md) specifies readonly loads,
strict migration/commits, safe diagnostics and one bounded use of the existing
Core recovery API. This cannot replay confirmation, reset state, extend deadlines
or auto-resolve an unknown outcome. Core semantics, profiles and signed releases
remain unchanged; no release or deployment is performed by this fix.

**0.1.16 release preparation (2026-10-13):** The user authorizes packaging the
completed UI stability fixes for a future signed update. The
[release guide](firefox-private-release.md#0116-release-candidate) owns validation
and in-place update instructions. Core semantics, permissions, storage formats,
installed profiles and signed 0.1.13–0.1.15 assets remain unchanged. This authorizes
unsigned preparation; Mozilla submission and installation are separate actions.

**Local Windows deployment (2026-10-12):** The user authorizes reusable deployment
tooling and isolated testing, with no live installation changes. The
[deployment contract](windows-deployment.md) reuses offline signed-release
verification, preserves identity/data/policy, and requires hash-checked atomic
replacement after standard UAC. Signing and actual deployment remain separate
explicit user operations.

**Release preparation (2026-10-12):** After Milestone D, the user authorizes
packaging the existing 0.1.15 version for signing and a future in-place update.
The [release guide](firefox-private-release.md#0115-release-candidate) owns source/
runtime verification and update instructions. This lifts the packaging deferral
for 0.1.15 only. Signed 0.1.14, installed profiles and enterprise policies remain
unchanged; signing and submission are separate user actions.

**Milestone D (2026-10-12):** The user authorizes visual consistency and targeted
accessibility repairs through the existing Firefox UI. The
[visual contract](visual-polish.md) owns tokens, rendered comparisons and evidence.
All A/B/C workflows, storage formats, Core semantics and release boundaries remain.
This supersedes the prior visual-polish deferral; signing and packaging are deferred.

**Milestone C (2026-10-12):** The user authorizes Home category order, visibility,
collapse, current access links and targeted Sites navigation improvements. The
[Home contract](home-organization.md) owns presentation storage/migration and
concurrency. This supersedes the Home deferral in Milestone B; visual redesign
remains deferred. Core, releases and browser enterprise policies are unchanged.

**Downloads (2026-10-12):** The user authorizes a narrowly bounded Download Intent
from an authorized page, including correlated new-tab and HTTP redirect paths.
The [download contract](firefox-downloads.md) owns response-before-display checks,
fixed lifetime, replay/restart invalidation and unsupported mechanisms. This
extends Q12's download coverage only as documented; Journey is not inherited.

**Milestone A (2026-10-11):** The user authorizes focused UI reliability repairs,
with no authorization or release changes. [The reliability contract](ui-reliability.md)
owns presentation acknowledgment/retry, exact search intent, unavailable versus empty
state and trustworthy feedback. Batch drafts and category redesign remain deferred.

**Milestone B (2026-10-11):** The user now authorizes unified destination editing,
persistent local batch drafts, one existing Vault proposal for a complete candidate,
destination-oriented review, explicit stale-draft reconciliation and consistent
category identity. [The destination contract](destination-polish.md#milestone-b-destination-batch-drafts)
owns these extension-only changes. This supersedes the earlier batch deferral,
preserves Milestone A's reliability, and changes no authorization semantics or
installed/signed artifacts. Milestone C subsequently authorizes Home organization;
general visual redesign remains deferred.

D32 adds [private Firefox release packaging](firefox-private-release.md) around the
existing adapter. Identity is retained; unlisted signing is separately authorized.
Packaging changes no access semantics, protected settings or storage migrations.
Portable restores use existing Vault confirmation, not imported runtime authority.

| ID | Decision | Basis |
| --- | --- | --- |
| D1 | Atlas Core is a fresh project; Zenith is a lessons source. | Explicit user direction. |
| D2 | The intended consumers include Firefox and Electron, with future interfaces possible. | Explicit user direction; neither adapter is the first Core deliverable. |
| D3 | Visible intentional access is the boundary; universal network egress control is excluded. | Repeated user clarification. |
| D4 | Supporting domains are hidden from the normal site list but may appear during controlled login redirects or popups. | User explicitly selected: "Hidden from the site list; permit controlled login steps (recommended)". |
| D5 | Core must not implement an authentication system. | Explicit new-project exclusion; cooldown and confirmation are the basic friction. |
| D6 | The original handover contained documentation only. | Historical status on 2026-09-24; superseded by D7 for implementation status. |
| D7 | Implement Milestone 1 as one pure TypeScript package: models, normalization, validation, evaluation, and tests. | Explicit user direction on 2026-09-26. No browser or state-changing workflows authorized in this milestone. |
| D8 | Use exact normalized hostname matching, without automatic aliases or parent/subdomain permissions. | User selected hostname-based matching and limited initial URL handling on 2026-09-26. The bounded input contract below records implementation choices within that scope. |
| D9 | Adopt the Greylist workflow for Milestone 2: explicit Start, frozen wait and confirmation window, explicit Confirm, scoped grants with fixed expiry, cancellation, and revision invalidation. Implement pure transitions with explicit time only. | User approved the workflow design and requested implementation on 2026-09-26. One live request or grant per hostname; elapsed supplied time counts across reload. No persistence, browser, Vault, or supporting implementation is authorized in this milestone. |
| D10 | Adopt the Vault workflow for Milestone 3: one frozen pending proposal, review, explicit confirmation preparation, a complete commit candidate, cancellation, expiry, and staleness on any policy revision change. User-managed Whitelist/Blacklist additions and removals use the same positive configured wait and bounded confirmation window. Editing requires cancellation and a new wait; reload preserves deadlines; a definite failed write requires fresh explicit confirmation. | User requested implementation of the approved design on 2026-09-26. Pure TypeScript domain logic only. Candidate generation does not activate policy or acknowledge persistence; production durations, the coordinator, storage, and adapters remain outside this milestone. |
| D11 | Add a pure Journey module for Pure Whitelist accessibility. Allow unfamiliar intermediate top-level destinations inside one active, context-bound attempt, subject to Blacklist, a fixed deadline, hop limit, and current policy revision. No policy entries or grants are created. | User requested documentation followed by Core-only implementation on 2026-09-28, including allowed intermediate navigation tests. This adopts the proposed bounded exception without a supporting-domain database. Browser integration, Context Whitelist, learned relationships, and link inheritance are excluded. |
| D12 | Design the framework-independent integration boundary before any browser adapter: public API, responsibilities, operations/results, state ownership, persistence, and failures. | User requested architecture documentation on 2026-09-28. This is a design task; proposed facade/controller/port contracts are not implemented or automatically adopted as final API. Core must remain independent of platform APIs, browser storage, cookies, and authentication. |
| D13 | Implement the aggregate Atlas snapshot, complete validation, and pure operation planner combining Policy, Access, Vault, and Journey under the documented precedence. | User authorized this Core-only milestone on 2026-09-29. Explicit time and trusted domain context; no storage, real clock, controller, browser events, or adapters. The bounded public contract is recorded in the architecture before coding. |
| D14 | Implement a framework-independent controller over D13 with repository/clock interfaces, serialized operations, commit-before-publication, and recovery tests using fake storage. | User authorized this next milestone on 2026-09-29. Browser integration, UI, real storage backends, and browser-event correlation remain excluded. |

**D15 (2026-09-30):** The user authorized a minimal Firefox WebExtension consuming the existing Core package, including extension storage, top-level navigation, Journey paths, development UI, and adapter/native testing. The [Firefox adapter contract](firefox-adapter.md) records the architecture before coding. It narrows Q10 to explicit one-time setup, selects the first Q12 frontend/entry points, and documents the request execution protocol adopted over D14. Production timing, comprehensive browser coverage, and general recovery remain open. Earlier milestones' browser exclusions remain historical scope limits.

D4 records presentation intent for intermediate domains. D11/D18 supply their current Journey authorization without a catalog. Permitting an intermediate page never gives its code privileged access to Atlas commands.

**D16 (2026-09-30):** The user authorized improvement of the Firefox prototype interface, normal browsing interactions, bounded diagnostics, and public real-website checks. The [adapter document](firefox-adapter.md#prototype-interface-and-diagnostics-d16) owns these extension-only refinements. Core rules remain unchanged; Context Whitelist and authentication/provider databases remain excluded.

**D17 (2026-10-01):** The user authorized curated service defaults with explicit aliases and a separately managed, efficient StevenBlack deny list. Manual Blacklist still overrides Whitelist; explicit Whitelist overrides only managed deny data. The [managed policy contract](managed-policy.md) owns precedence, compilation, cache/refresh, offline bootstrap, and tests. No global apex/`www` equivalence or wildcard matching is introduced.

**D18 (2026-10-01):** For first-run stabilization the user approved automatic Whitelist Journey initiation regardless of navigation origin, unfamiliar-host continuation restricted to correlated HTTP redirect chains, and completion on destination document arrival. This narrows D11's broad bounded exception and supersedes D15's explicit-UI-only initiation. Cross-host links/forms without redirect evidence use normal policy, with D22's later exception for the first loaded-root departure. The user also approved one frozen Greylist request/grant for a service's explicitly declared equivalent aliases, listed before confirmation. Core retains exact-host matching, one wait/confirmation/commit and fixed expiry; there is no global `www` pairing. The [Journey/access architecture](architecture.md) owns these semantics; [stabilization findings](firefox-stabilization.md) record causes, evidence and deferred requirements.

**D19 (2026-10-01):** The user accepts D18's genuine correlated HTTP redirect exception and its documented residual risk from a deliberately Whitelisted server. Atlas prevents easy impulsive escape; it does not promise an adversarial boundary against a determined owner or malicious Whitelisted website. Journey remains stable unless actual use produces a reproducible failure or demonstrated practical bypass. Productization adds per-tab Journey presentation, local active-destination search, protected timing configuration through Vault, and a homepage/settings structure. The [productization contract](productization.md) owns the implementation plan and settings/migration semantics. No authentication inference, transit graphs, learned infrastructure or AUTH_CONTINUATION is authorized.

**D20 (2026-10-01):** The reference-guided Firefox interface adds a calm sidebar, destination cards, explicit local pins and clearer Settings/Vault review. Pins organize effective active destinations and carry no authorization. The [interface document](ui-design.md) owns presentation behavior and evidence. D18/D19 domain semantics, exact-host scope and persistence-before-permission remain unchanged.

**D21 (2026-10-02):** Concrete dogfooding authorizes stronger Journey visibility and explicit recovery after interruption. The adapter projects saved Journey state into a passive per-tab indicator and offers root retry from verified ended records. Retry enters the ordinary navigation gate with fresh Core terms; it never resumes an intermediate or revives an ended attempt. The [reproduction and recovery contract](firefox-journey-recovery.md) owns findings, browser limitations and evidence. D18 and Core semantics remain unchanged.

**D22 (2026-10-02):** Further dogfooding authorizes fixing reproducible Firefox arrival/request races and retry sequencing. Matched browser arrivals retain their saved request provenance across immediate page actions; superseded publication cannot discard a root completion. Observed root arrival completes the browser launch watchdog; retry waits for actual old-content removal. After clarifying Canvas Login's blocked `app.kth.se` target, the user explicitly approved one direct departure from an actually loaded Pure Whitelist page to start a bounded Journey. Core revalidates that source; this first departure consumes a hop, and later unfamiliar steps still require HTTP redirect correlation. Typed navigation remains ordinary policy. This supersedes D18's denial of that first page-origin departure, including page-driven actions whose authentication purpose cannot be proven. The [Journey polishing report](firefox-journey-polish.md) owns the narrow contract, evidence and remaining public-site gaps. No policy, grant or schema changes occur; fixed deadlines, Blacklist precedence, context isolation and expiry enforcement remain in force.

**D23 (2026-10-02):** The user requested a code analysis and cleanup across logic, structure and UI. The [review report](https://github.com/JinhaoR/AtlasCore/blob/1e74f0e16ab5b08b4e7a6c310cc93440c53d5cd5/docs/code-review.md) records concrete browser-source, repository-lifecycle and presentation fixes. Core contracts, protected settings, existing saved authority and D22 Journey authorization remain in force; this pass introduces no trust model or dependency.

**D24 (2026-10-02):** The user requested Firefox UI simplification, removal of duplicate Settings navigation, a clean minimized sidebar and further interaction polish. The [UI contract](ui-design.md) owns two primary destinations, secondary disclosures, local layout preferences and keyboard behavior. Core, browser enforcement and authoritative storage remain unchanged.

**D25 (2026-10-02):** Ladok dogfooding reported a post-phone-authentication block with a saved `UNRELATED_NAVIGATION` end reason. A synthetic cross-domain POST reproduces it before expiry. The user explicitly approved bounded POST continuations from the currently loaded Journey page, keeping the same context, fixed deadline, hop limit and Blacklist checks. This narrowly extends D18/D22's later-step HTTP-only restriction. A page can POST to an unrelated destination; origin/method evidence does not prove authentication purpose. No provider database, permanent trust, grants or body inspection are introduced. The [Journey contract](firefox-journey-polish.md#bounded-post-continuations-d25) owns the browser evidence, Core continuation and validation.

**D26 (2026-10-03):** Amazon Greylist dogfooding exposed an apex-only grant followed by a canonical `www.amazon.se` redirect. Apply D18's approved explicit-equivalent scope to Greylist services outside the curated Whitelist: a separate adapter declaration covers `amazon.se` and `www.amazon.se` without changing policy. Both hosts are listed before Start and frozen into one request/grant. No global alias inference or automatic widening of saved records is introduced. The [stabilization report](firefox-stabilization.md#d26-greylist-canonical-entry-aliases-2026-10-03) owns the implementation and evidence.

**D27 (2026-10-03):** The user requested a Home overview of active temporary Greylist access with remaining time, and their current Whitelist bundled for friend testing and pushed to Git. The supplied 51 exact hostnames and empty Blacklist match the existing curated preset. Fresh development repositories automatically initialize that policy through the existing atomic adapter repository; saved or damaged authority is never replaced. This supersedes first-run setup for this development slice only. Temporary-access presentation uses current Core plans over committed grants; it creates no permissions. [UI design](https://github.com/JinhaoR/AtlasCore/blob/4f530fe9b9ad3bf2761ef70d94258bcc1bb38a24/docs/ui-design.md#temporary-access-overview-d27) and [managed policy](managed-policy.md#curated-services) own these changes. Core semantics and future onboarding remain unchanged.

**D28 (2026-10-03):** Goodreads reproduces the undeclared canonical-host mismatch after a successful Greylist confirmation. The user approved request-time discovery of a real public apex/`www` HTTP redirect before a new request starts. The adapter discloses both exact hosts and freezes them through the existing scope API for one wait/confirmation/grant. This narrowly supersedes D26's exclusion of live discovery; arbitrary redirects, global equivalence and widening saved terms remain excluded. [The stabilization contract](firefox-stabilization.md#d28-greylist-request-time-scope-preparation-2026-10-03) owns discovery boundaries, failure handling and evidence. Core semantics remain unchanged.

The 0.1.9 follow-up derives HTTPS discovery for standard HTTP entries of the same hostname, closing a reproduced preparation gap while keeping the original browsing origin and exact-host authorization unchanged. The owning D28 contract records tests and limits.

## Milestone 1 input contract

Recorded 2026-09-26 to keep the first evaluator small and explicit:

- `SiteTarget` contains one `hostname` string. `Policy` contains only `whitelist` and `blacklist`, both required arrays of bare hostname strings. An explicitly supplied pair of empty lists makes all valid targets Greylist; missing or malformed lists never become empty defaults.
- Requested targets may be bare ASCII hostnames, absolute HTTP(S) URLs, or `SiteTarget` data objects. A `SiteTarget.hostname` must be a bare hostname. Policy entries cannot be URLs or host-and-port strings.
- Normalize surrounding whitespace, ASCII letter case, and one terminal DNS root dot. Match the resulting complete hostname, with no substring matching, `www` pairing, wildcards, or implicit subdomains. Requests and policy entries use the same hostname normalization.
- A hostname permission applies across accepted HTTP(S) schemes, ports, paths, queries, and fragments. Those URL components do not become policy scope or appear in decisions.
- Reject malformed names, URL userinfo, unsupported schemes, relative URLs, Unicode hostname input, and IP literals/shorthand. Ordinary ASCII DNS labels, including valid ASCII `xn--` representations, are accepted; automatic conversion of Unicode input and additional URL forms are deferred.
- Validate every policy entry before deciding access. Reject an entire malformed policy and unsupported policy fields; do not keep a permissive subset. Return `DENY` with a stable invalid-input reason. A valid Blacklist match overrides Whitelist membership. Otherwise return `ALLOW` for Whitelist and `GREYLIST` for the remainder.
- Both public functions consume plain data. The evaluator copies normalized values and does not mutate inputs, read time, or retain state. A `GREYLIST` decision does not authorize access or start a cooldown.

Development uses npm, TypeScript 6.0.3, and Node.js 24's built-in test runner. The package emits ES2022 JavaScript modules and declarations, uses the standard `URL` parser for accepted URL syntax, and has no runtime dependencies. Only Node.js 24.12.0 has been exercised so far; future frontend/runtime compatibility requires its own tests. These are routine tooling choices under D7, not browser integration decisions.

### Milestone 2 contract and limits

- A Greylist grant overlays authorization without changing `Policy` or the result of policy-only `evaluate`. `evaluateAccess` applies current policy and the temporal overlay through the same core rules.
- Start is the initial deliberate action. No automatic grant occurs at readiness; only Confirm may consume a pending request and create a grant, together in one candidate state. The full [workflow contract](architecture.md#greylist-workflow-milestone-2) owns deadline and transition details.
- Configuration supplies positive integer wait, confirmation-window, and grant durations. Terms are frozen at Start; production values are not selected by this milestone.
- The trusted caller supplies current policy, a nondecreasing policy revision, the latest complete access state, and explicit integer time. Every policy edit must advance its revision. Any mismatch invalidates existing pending requests and grants; newer Whitelist rules can still authorize ordinary access.
- All valid-context results return a fresh `nextState`, including rejected commands. Evaluations and rejections advance only time/revision observation metadata; they never create grants or alter request/grant records. Callers must retain this state to prevent an observed expiry from becoming usable after a backward time input. This is a pure state contract, not a real-clock or persistence implementation.
- IDs come from a monotonic counter inside the state. Reload must preserve that counter, consumed/cancelled request removal, timestamps, and observation metadata. Invalid state never invokes fresh initialization automatically.
- Domain transition success means a complete candidate state was computed. A later coordinator must atomically commit it before durable success or newly granted access is exposed. Real crash/retry/concurrency guarantees, physical clock validation/recovery, and detection of whole-snapshot rollback are outside Milestone 2 evidence.

## Architectural separation

| Layer | Owns | Does not own |
| --- | --- | --- |
| Browser/interface | Translate platform actions, identify trusted context, present decisions, execute or cancel actions, manage existing displayed content. | Independent Whitelist, grant or Vault decisions. |
| Atlas Core | Classification, protected transitions, scope/expiry checks, policy decisions and state-validation rules. | Rendering, browser interception, provider login, network filtering or platform storage calls. |
| Shared Core controller (D14) | One authoritative state owner, serialized planner operations, and commit-before-publication through injected ports. | Platform event mapping, native browser objects, UI, or concrete storage APIs. |
| Storage implementation | Load, commit and recover data according to an explicit contract; platform-specific durability and concurrency. | Permission decisions or inventing recovery policy. |
| Browser engine and website | Normal web execution, sessions, transport security, authentication protocols and origin enforcement. | Atlas's Ulysses contract. |

The proposed [integration boundary](architecture.md#framework-independent-integration-boundary) specifies one trusted owner per policy instance and distinguishes pure plans, committed authority, and browser effects. The host constructs this owner and supplies persistence, time, and trusted event mapping. A library cannot defend itself from a malicious caller running with full host privileges.

## Deliberately outside Core

- Network request filtering, DNS rules, WebSocket filtering, gateways, proxies or OS firewall enforcement.
- TLS/certificate handling, cookie inspection, session-token storage, OAuth/SAML flows or provider-specific login detection.
- Browser capability implementation, file dialogs, adblocking, extension installation or browser profile management.
- UI design, tab/window lifecycles, page scripting, browser event handlers and browser launch configuration.
- Full service dependency graphs, ownership/attribution graphs, reference-counted removal, automatic dependency discovery or remote catalog updates.
- A cloud account system, cross-application synchronization, kiosk enforcement or prevention of deliberate removal by the device owner.

uBlock and similar tools are separate content-filtering components, not substitutes for the browser engine's security or safe host integration. A small Core does not certify a future browser adapter for primary-account use.

## Proposed architecture

P1 (one TypeScript Core package) and P2 (exact normalized host matching) are adopted through D7/D8. P3's pure evaluation/transitions, P5's fixed-expiry lifetime across reload, and P8's grant invalidation are adopted through D9. P6's Vault workflow is adopted through D10. D13/D14 add aggregate planning and commit coordination; D15 adds a narrow Firefox adapter and backend. Broader orchestration proposals remain separate from that implemented scope.

| ID | Remaining proposal or implementation work | Why |
| --- | --- | --- |
| P3 | D13/D14 implement aggregate validation, planning, and shared commit coordination. D15 implements Firefox request correlation; the generic runtime ledger remains proposed. | Keep all adapters on the same decisions and publish authority only after required commits. |
| P4 | Superseded for the current scope by D11's bounded Journey. Broader supporting-context design is deferred. | Solve Pure Whitelist accessibility first. |
| P5 | D15 persists active grants and waits and tests a real background reload without renewing their deadlines. Physical crash/power-loss durability remains untested. | Preserve fixed deadlines and distinguish tested restart behavior from stronger durability claims. |
| P7 | D14 separates schema, storage and policy revisions. D15 supplies transactional IndexedDB and reconciliation receipts with separate backend evidence. | Make compatibility and state races explicit. |
| P8 | Invalidate Journeys on any policy revision change under D11. | Keep runtime authorization tied to current commitments. |
| P9 | Withdrawn by D11. No supporting-domain database is required or authorized. | Avoid maintaining global dependency knowledge. |

Detailed recommendations belong in [architecture.md](architecture.md), not in the requirements above.

The [Milestone 2 Greylist workflow](architecture.md#greylist-workflow-milestone-2) records the adopted domain behavior and the future persistence obligations separately. D9 resolves G01's initial-confirmation wording: explicit Start is that initial action.

The [Milestone 3 Vault workflow](architecture.md#vault-workflow-milestone-3) owns the adopted proposal, review, confirmation-preparation, cancellation, and revision contract. `prepareVaultCommit` returns its candidate while retaining active policy and the pending proposal in ordinary context state. D13 wraps the complete aggregate; D14 coordinates publication after a verified atomic commit. Domain tests model candidate adoption, and controller tests exercise fake repository behavior; neither proves a production backend's durability.

The [Journey contract](architecture.md#journey-workflow) owns the D11 runtime model, navigation boundaries, and implementation choices. Existing policy classification, access grants, and Vault APIs keep their meanings. Pure Whitelist is the existing `Policy.whitelist`, subject to Blacklist precedence.

The [aggregate planner contract](architecture.md#aggregate-planner-d13) owns D13's pure operations and distinction between observations and proposed transitions. The [controller contract](architecture.md#atlas-controller-d14) owns D14's implemented repository/clock ports, serialized handling, and recovery protocol. The broader [integration design](architecture.md#framework-independent-integration-boundary) retains future runtime correlation and adapter obligations. These preserve hostname-wide grants, per-context Journeys, and existing policy semantics. Real durability remains unverified.

## Open questions

| ID | Question | Resolve before |
| --- | --- | --- |
| Q1 | Resolved for Milestone 1 by D7. D15 exercises Firefox 157.0; other frontend/runtime versions need their own validation. | Revisit when selecting another adapter/runtime. |
| Q2 | Resolved for the initial evaluator by D8 and the input contract above. D17/D18 add explicitly declared service aliases while retaining exact-host evaluation. Unicode input, IP targets, inferred aliases, and additional URL forms remain deferred. | Resolve before extending supported target forms or scope. |
| Q3 | Resolved: retain original fixed expiry across reload, with supplied elapsed time counting while closed. D15 tests real background reload; physical crash durability remains untested. | Further backend lifecycle testing. |
| Q4 | D11/D18 authorize unfamiliar intermediates only with trusted continuation evidence in an active Journey bound to one top-level context. D15 uses one fresh context per Firefox tab, without popup inheritance; embedded documents are outside the gate. | Broader mapping requires explicit future scope. |
| Q5 | Catalog activation is superseded by D11. Context Whitelist and other broader models are deferred. | A future explicit request; no catalog work is planned. |
| Q6 | Greylist/Vault timing and Journey lifetime/hop limits are explicit positive configuration frozen at creation. Expiry is exclusive. Which production values and protective minimums should be used? | Production configuration; fixture values are not defaults. |
| Q7 | Resolved by D10 for user-managed policy: Whitelist/Blacklist additions and removals, including tighter changes, use the same protected flow. D17 separately resolves managed StevenBlack data with explicit Whitelist exceptions; other external mandatory-list semantics remain undecided. | Other future mandatory-list features. Historical Zenith rules do not supply authority. |
| Q8 | Any newer policy revision invalidates pending requests, grants, Vault proposals, and Journeys. Proposals are not rebased and Journeys are not restarted. | Validate future integration against this rule. |
| Q9 | D15 injects the host wall clock and persists Core checkpoints. Clock rollback fails closed. Trusted-time recovery and detection of whole-state rollback remain open; there is no time server. | Stronger production clock/recovery requirements. |
| Q10 | D15 adopts explicit one-time setup in an empty repository and blocks corrupt/missing initialized records. D19 explicitly migrates known valid schema-1 snapshots atomically. Broader backup/recovery and future migrations remain open; no destructive reset UI is provided. | Recovery or schema evolution. |
| Q11 | Which audit events are useful, how long are they retained, and how can they be removed without resetting policy? | Persisted history. |
| Q12 | D15 selects Firefox and exposed top-level HTTP(S) navigation, with later observation of retained/restored content. The 0.1.15 [Download Intent contract](firefox-downloads.md) adds only correlated activated top-level GET/file responses. Protected/internal pages, private browsing, other download mechanisms, non-HTTP schemes and embedded content remain outside the slice. | Broader browser coverage or another frontend. |
| Q13 | Resolved by D19/D22/D25: bounded HTTP redirects and destination-arrival completion, one browser-attested loaded-root departure, and bounded intermediate POST continuations. Later unfamiliar GETs stay under ordinary policy. | Revisit only for a reproducible failure or practical bypass during actual use. |

Resolve the questions that block the current small milestone, document the answer and test it. Optional future features remain deferred.

## Terminology and limits

D29 (2026-10-03) repairs distribution and adapter startup without changing authorization: preserve pinned managed-feed bytes through Git checkout, verify the shipped bundle, and retry failed startup explicitly with safe stage diagnostics. Recovery of an existing controller retains its authority, clock and uncertain-commit guards. The approved 51-host development preset still applies only to genuinely empty repositories. The [managed-policy contract](managed-policy.md#distribution-and-startup-recovery-d29) owns the details.

Use Whitelist, Blacklist, Greylist, Access Grant, Policy Change and Vault consistently. Greylist is a default classification; a grant is not a temporary Whitelist entry. "Sphere" was a Zenith presentation term and need not become a Core type or stored state.

Policy state means the user's Atlas commitments, not whether the user is logged into a website. Core cannot infer login success or authentication intent from a hostname or a page message.

Sharing a library does not share storage between Firefox and Electron. A decision engine cannot itself cancel a browser event, erase an authenticated page, establish trustworthy external time or prevent its host from ignoring a decision. These limits are explicit, not reasons to add unrelated infrastructure.
