import { nonnegativeInteger, positiveInteger } from "./access-state.js";
import { planAtlasOperation, readConfiguration } from "./atlas-planner.js";
import { validateAtlasSnapshot } from "./atlas-state.js";
import { hasJourneyFields, validContextId } from "./journey-state.js";
import { freezeVaultData } from "./vault-state.js";
import { isManagedBlacklist } from "./managed-blacklist.js";
import { sameAtlasData as same } from './atlas-equality.js';
function token(value) {
    return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,256}$/.test(value);
}
function readEnvelope(value) {
    if (!hasJourneyFields(value, ["schemaVersion", "storageVersion", "lastCommitId", "snapshot"])
        || value.schemaVersion !== 2 || !token(value.storageVersion)
        || (value.lastCommitId !== null && !token(value.lastCommitId)))
        return null;
    const validated = validateAtlasSnapshot(value.snapshot);
    // Validation returns an owned deeply frozen snapshot. Only this new envelope
    // needs freezing; traversing the entire snapshot again adds no protection.
    return validated.ok ? Object.freeze({ schemaVersion: 2, storageVersion: value.storageVersion,
        lastCommitId: value.lastCommitId, snapshot: validated.snapshot }) : null;
}
function readReceipt(input, commitId, resolving = false) {
    if (input === null || typeof input !== "object" || Array.isArray(input))
        return null;
    const value = input;
    if (value.type === "COMMITTED") {
        if (!hasJourneyFields(value, ["type", "commitId", "storageVersion"])
            || value.commitId !== commitId || !token(value.storageVersion))
            return null;
        return { type: "COMMITTED", commitId, storageVersion: value.storageVersion };
    }
    if (value.type !== "NOT_WRITTEN" && value.type !== "UNKNOWN"
        && !(value.type === "CONFLICT" && !resolving))
        return null;
    return hasJourneyFields(value, ["type", "commitId"]) && value.commitId === commitId
        ? { type: value.type, commitId } : null;
}
function sameEnvelope(left, right) {
    return left.storageVersion === right.storageVersion && left.lastCommitId === right.lastCommitId
        && same(left.snapshot, right.snapshot);
}
const operationNames = {
    BEGIN_NAVIGATION: true, CHECK_NAVIGATION: true, RECORD_JOURNEY_NAVIGATION: true,
    START_ACCESS: true, CONFIRM_ACCESS: true, CANCEL_ACCESS: true, END_ACCESS: true,
    START_JOURNEY: true, CANCEL_JOURNEY: true, CLOSE_JOURNEY_CONTEXT: true,
    PROPOSE_POLICY: true, PROPOSE_SETTINGS: true, REVIEW_POLICY: true,
    CONFIRM_POLICY: true, CANCEL_POLICY: true, OBSERVE_TIME: true, CHECK_DOWNLOAD: true,
    REMOVE_WHITELIST: true, PROPOSE_SITE: true, PROPOSE_RESTORE: true, CONFIRM_SITES: true,
};
function faultOperation(value) {
    try {
        const kind = value !== null && typeof value === 'object' ? value.kind : undefined;
        return typeof kind === 'string' && Object.hasOwn(operationNames, kind) ? kind : 'INVALID_OPERATION';
    }
    catch {
        return 'INVALID_OPERATION';
    }
}
function faultClass(value) {
    try {
        const name = value !== null && typeof value === 'object' ? value.name : undefined;
        switch (name) {
            case 'Error': return 'ERROR';
            case 'TypeError': return 'TYPE_ERROR';
            case 'RangeError': return 'RANGE_ERROR';
            case 'SyntaxError': return 'SYNTAX_ERROR';
            case 'InternalError': return 'INTERNAL_ERROR';
            case 'DataCloneError': return 'DATA_CLONE_ERROR';
            default: return 'OTHER';
        }
    }
    catch {
        return 'OTHER';
    }
}
/** IDs are versions. A concurrent writer may retire a pending row but cannot
 * bring it back, change its contents in place, or turn it into a legacy batch. */
function replacedProposal(next, prior) {
    const before = prior.vaultState, after = next.vaultState;
    const legacy = after.pendingProposal;
    if (legacy && legacy.id < before.nextProposalId && !same(legacy, before.pendingProposal))
        return true;
    if (!after.changes.length)
        return false;
    const known = new Map(before.changes.map(c => [c.id, c]));
    return after.changes.some(c => c.id < before.nextProposalId && !same(c, known.get(c.id)));
}
function rolledBack(next, prior) {
    return next.configurationRevision < prior.configurationRevision
        || next.policyRevision < prior.policyRevision
        || next.accessState.nextRequestId < prior.accessState.nextRequestId
        || next.vaultState.nextProposalId < prior.vaultState.nextProposalId
        || replacedProposal(next, prior)
        || next.journeyState.nextJourneyId < prior.journeyState.nextJourneyId
        || ["accessState", "vaultState", "journeyState"].some((key) => next[key].lastObservedAt < prior[key].lastObservedAt || next[key].policyRevision < prior[key].policyRevision);
}
/** One trusted owner. All domain decisions still come from the pure planner. */
export function createAtlasController(options) {
    const configuration = readConfiguration(options.configuration);
    if (configuration === null || !validContextId(options.ownerId)
        || typeof options.repository?.load !== "function" || typeof options.repository?.commit !== "function"
        || typeof options.repository?.resolveCommit !== "function" || typeof options.clock?.now !== "function"
        || (options.managedBlacklist !== undefined && typeof options.managedBlacklist !== "function")) {
        throw new TypeError("Invalid Atlas controller dependencies");
    }
    const { repository, clock, ownerId } = options;
    freezeVaultData(configuration);
    let authority = null;
    let status = "UNINITIALIZED";
    let reason = "NOT_OPEN";
    let timeFloor = 0;
    let sequence = 0;
    let pending = null;
    let resolvedCommit = null;
    let queue = Promise.resolve();
    let internalFault;
    let activeOperation = 'OPEN';
    let stage = 'START';
    let active = false, queued = 0, completed = 0;
    function setStatus(next, issue = null) {
        status = next;
        reason = issue;
    }
    function getView() {
        // Both nested records were already deeply frozen by their constructors.
        return Object.freeze({ status, reason, snapshot: authority?.snapshot ?? null,
            storageVersion: authority?.storageVersion ?? null, pendingCommitId: pending?.commitId ?? null,
            ...(internalFault === undefined ? {} : { internalFault }) });
    }
    function blocked(issue = reason ?? "NOT_READY") {
        return Object.freeze({ type: "BLOCKED", reason: issue, status, pendingCommitId: pending?.commitId ?? null });
    }
    function fault(error) {
        try {
            const snapshot = authority?.snapshot;
            internalFault = Object.freeze({ sequence: Math.min((internalFault?.sequence ?? 0) + 1, Number.MAX_SAFE_INTEGER),
                operation: activeOperation, stage, error: faultClass(error), pendingCommitId: pending?.commitId ?? null,
                stateCounts: snapshot ? Object.freeze({ journeys: snapshot.journeyState.journeys.length,
                    requests: snapshot.accessState.pendingRequests.length, grants: snapshot.accessState.grants.length }) : null });
        }
        catch { /* Observability must not replace the conservative failure path. */ }
        setStatus(pending ? "RECONCILING" : "UNAVAILABLE", pending ? "COMMIT_UNKNOWN" : "INTERNAL_ERROR");
        try {
            if (internalFault)
                options.onInternalFault?.(error, internalFault);
        }
        catch { /* Diagnostic observers cannot change failure/recovery semantics. */ }
    }
    function sampleManaged() {
        stage = 'MANAGED_POLICY';
        if (options.managedBlacklist === undefined)
            return undefined;
        try {
            const value = options.managedBlacklist();
            if (isManagedBlacklist(value))
                return value;
        }
        catch { /* Unavailable managed authority fails closed. */ }
        setStatus("UNAVAILABLE", "MANAGED_BLACKLIST_UNAVAILABLE");
        return null;
    }
    function context(snapshot, now, managed) {
        return { snapshot, now, configuration: snapshot.configuration, ...(managed === undefined ? {} : { managedBlacklist: managed }) };
    }
    function enqueue(operation, work, failed) {
        queued++;
        const next = queue.then(() => { queued--; active = true; activeOperation = operation; stage = 'START'; return work(); })
            .catch(error => { fault(error); return failed(); })
            .finally(() => { active = false; completed++; });
        queue = next.then(() => undefined);
        return next;
    }
    function sampleTime() {
        stage = 'CLOCK';
        let now;
        try {
            now = clock.now();
        }
        catch {
            setStatus("UNAVAILABLE", "CLOCK_UNAVAILABLE");
            return null;
        }
        if (!nonnegativeInteger(now)) {
            setStatus("UNAVAILABLE", "INVALID_TIME");
            return null;
        }
        const snapshot = authority?.snapshot;
        const minimum = Math.max(timeFloor, snapshot?.accessState.lastObservedAt ?? 0, snapshot?.vaultState.lastObservedAt ?? 0, snapshot?.journeyState.lastObservedAt ?? 0);
        if (now < minimum) {
            setStatus("UNAVAILABLE", "CLOCK_ROLLBACK");
            return null;
        }
        timeFloor = now;
        return now;
    }
    async function loadAuthority(expected) {
        stage = 'LOAD';
        let loaded;
        try {
            loaded = await repository.load();
        }
        catch {
            setStatus("UNAVAILABLE", "STORAGE_UNAVAILABLE");
            return false;
        }
        stage = 'VALIDATE_LOAD';
        if (hasJourneyFields(loaded, ["type", "commitId"]) && loaded.type === "UNRESOLVED" && token(loaded.commitId)) {
            pending = { commitId: loaded.commitId, expectedStorageVersion: null, snapshot: null };
            setStatus("RECONCILING", "COMMIT_UNKNOWN");
            return false;
        }
        if (hasJourneyFields(loaded, ["type"]) && loaded.type === "UNINITIALIZED") {
            setStatus(authority === null ? "UNINITIALIZED" : "UNAVAILABLE", authority === null ? "UNINITIALIZED" : "CORRUPT_STATE");
            return false;
        }
        if (hasJourneyFields(loaded, ["type"]) && loaded.type === "UNAVAILABLE") {
            setStatus("UNAVAILABLE", "STORAGE_UNAVAILABLE");
            return false;
        }
        const envelope = hasJourneyFields(loaded, ["type", "envelope"]) && loaded.type === "READY"
            ? readEnvelope(loaded.envelope) : null;
        if (envelope === null) {
            setStatus("UNAVAILABLE", "CORRUPT_STATE");
            return false;
        }
        stage = 'VERIFY_AUTHORITY';
        if (resolvedCommit !== null) {
            const proof = resolvedCommit;
            if (envelope.storageVersion === proof.priorVersion
                || (envelope.storageVersion === proof.storageVersion
                    && (envelope.lastCommitId !== proof.commitId
                        || (proof.snapshot !== null && !same(envelope.snapshot, proof.snapshot))))) {
                setStatus("UNAVAILABLE", "CORRUPT_STATE");
                return false;
            }
        }
        if (authority !== null) {
            if (rolledBack(envelope.snapshot, authority.snapshot)) {
                setStatus("UNAVAILABLE", "STORAGE_ROLLBACK");
                return false;
            }
            if (envelope.storageVersion === authority.storageVersion && !sameEnvelope(envelope, authority)) {
                setStatus("UNAVAILABLE", "CORRUPT_STATE");
                return false;
            }
        }
        authority = envelope;
        if (expected !== undefined && !sameEnvelope(envelope, expected)) {
            setStatus("RECONCILING", "AUTHORITY_CHANGED");
            return false;
        }
        resolvedCommit = null;
        return true;
    }
    async function resolvePending() {
        if (pending === null)
            return true;
        const attempt = pending;
        stage = 'RESOLVE_COMMIT';
        setStatus("RECONCILING", "COMMIT_UNKNOWN");
        let receipt;
        try {
            receipt = readReceipt(await repository.resolveCommit(attempt.commitId), attempt.commitId, true);
        }
        catch {
            return false;
        }
        if (receipt === null || receipt.type === "UNKNOWN"
            || (receipt.type === "COMMITTED" && receipt.storageVersion === attempt.expectedStorageVersion))
            return false;
        if (receipt.type === "COMMITTED") {
            resolvedCommit = { commitId: attempt.commitId, storageVersion: receipt.storageVersion,
                priorVersion: attempt.expectedStorageVersion, snapshot: attempt.snapshot };
        }
        pending = null;
        return true;
    }
    async function save(snapshot) {
        stage = 'VALIDATE_COMMIT';
        if (authority === null) {
            setStatus("UNAVAILABLE", "INTERNAL_ERROR");
            return false;
        }
        if (!positiveInteger(sequence + 1)) {
            setStatus("UNAVAILABLE", "ID_EXHAUSTED");
            return false;
        }
        const validated = validateAtlasSnapshot(snapshot);
        if (!validated.ok) {
            setStatus("UNAVAILABLE", "CORRUPT_STATE");
            return false;
        }
        const expectedStorageVersion = authority.storageVersion;
        const commitId = `${ownerId}:${++sequence}`;
        stage = 'PREPARE_COMMIT';
        const next = Object.freeze({ schemaVersion: 2, snapshot: validated.snapshot });
        pending = { commitId, expectedStorageVersion, snapshot: validated.snapshot };
        setStatus("COMMITTING");
        let receipt;
        stage = 'COMMIT';
        try {
            receipt = readReceipt(await repository.commit({ expectedStorageVersion, commitId, next }), commitId);
        }
        catch {
            receipt = null;
        }
        if (receipt === null || receipt.type === "UNKNOWN"
            || (receipt.type === "COMMITTED" && receipt.storageVersion === expectedStorageVersion)) {
            setStatus("RECONCILING", "COMMIT_UNKNOWN");
            return false;
        }
        pending = null;
        if (receipt.type === "NOT_WRITTEN") {
            setStatus("UNAVAILABLE", "WRITE_FAILED");
            return false;
        }
        if (receipt.type === "CONFLICT") {
            setStatus("RECONCILING", "STORAGE_CONFLICT");
            await loadAuthority(); // Refresh for recovery; never replay this operation.
            return false;
        }
        const committed = Object.freeze({ ...next, storageVersion: receipt.storageVersion, lastCommitId: commitId });
        authority = committed; // The receipt confirms this complete write; no candidate was published earlier.
        return loadAuthority(committed);
    }
    async function open() {
        if (status === "READY")
            return getView();
        if (!await resolvePending())
            return getView();
        setStatus("LOADING");
        if (!await loadAuthority() || authority === null)
            return getView();
        const now = sampleTime();
        if (now === null)
            return getView();
        const managed = sampleManaged();
        if (managed === null)
            return getView();
        stage = 'PLAN_RECOVERY';
        const observed = planAtlasOperation({ kind: "OBSERVE_TIME" }, context(authority.snapshot, now, managed));
        let recovery = observed.observationSnapshot;
        if (recovery === null) {
            setStatus("UNAVAILABLE", "CORRUPT_STATE");
            return getView();
        }
        for (const journey of recovery.journeyState.journeys) {
            if (journey.phase === "ENDED")
                continue;
            stage = 'PLAN_RECOVERY';
            const closed = planAtlasOperation({ kind: "CLOSE_JOURNEY_CONTEXT", journeyId: journey.id,
                contextId: journey.contextId }, context(recovery, now, managed));
            if (closed.candidateSnapshot === null) {
                setStatus("UNAVAILABLE", "CORRUPT_STATE");
                return getView();
            }
            recovery = closed.candidateSnapshot;
        }
        stage = 'COMPARE_PLAN';
        if (!same(recovery, authority.snapshot) && !await save(recovery))
            return getView();
        if (sampleTime() === null)
            return getView();
        setStatus("READY");
        return getView();
    }
    function publish(result, now) {
        stage = 'PUBLISH';
        if (authority === null)
            return blocked("NOT_READY");
        const version = { policyRevision: authority.snapshot.policyRevision,
            storageVersion: authority.storageVersion, observedAt: now };
        switch (result.type) {
            case "TRANSITION_PREPARED":
                return freezeVaultData({ type: "COMMITTED", operation: result.operation, referenceId: result.id, ...version });
            case "POLICY_COMMIT_PREPARED":
                return freezeVaultData({ type: "COMMITTED", operation: "CONFIRM_POLICY", referenceId: result.proposalId, ...version });
            default:
                return freezeVaultData({ ...result, ...version });
        }
    }
    async function handle(operation) {
        // A time observation may release only the clock latch, once the actual
        // supplied clock reaches this owner's floor. Do not poll storage while it
        // is behind, clamp time, replay commands, or retry other authority faults.
        if (status === 'UNAVAILABLE' && reason === 'CLOCK_ROLLBACK' && pending === null
            && hasJourneyFields(operation, ['kind']) && operation.kind === 'OBSERVE_TIME') {
            if (sampleTime() === null)
                return blocked();
            await open(); // Full validation/persistence; interrupted Journeys end as on explicit recovery.
        }
        if (status !== "READY")
            return blocked();
        setStatus("LOADING");
        if (!await loadAuthority() || authority === null)
            return blocked();
        const now = sampleTime();
        if (now === null)
            return blocked();
        const managed = sampleManaged();
        if (managed === null)
            return blocked();
        stage = 'PLAN';
        const plan = planAtlasOperation(operation, context(authority.snapshot, now, managed));
        const next = plan.candidateSnapshot ?? plan.observationSnapshot;
        stage = 'COMPARE_PLAN';
        if (next !== null && (plan.candidateSnapshot !== null || !same(next, authority.snapshot))) {
            if (!await save(next))
                return blocked();
        }
        const finalTime = sampleTime();
        if (finalTime === null)
            return blocked();
        setStatus("READY");
        const currentManaged = sampleManaged();
        if (currentManaged === null)
            return blocked();
        if (currentManaged !== managed)
            return blocked("REEVALUATION_REQUIRED");
        if (plan.result.type === "ASSESSMENT" && plan.result.decision.outcome === "ALLOW"
            && "expiresAt" in plan.result.decision && finalTime >= plan.result.decision.expiresAt) {
            return blocked("REEVALUATION_REQUIRED");
        }
        if (plan.result.type === 'DOWNLOAD' && plan.result.outcome !== 'DENY'
            && finalTime >= plan.result.intent.expiresAt)
            return blocked('REEVALUATION_REQUIRED');
        return publish(plan.result, now);
    }
    return Object.freeze({
        open: () => enqueue('OPEN', open, getView),
        handle: (operation) => {
            let captured;
            try {
                captured = structuredClone(operation);
            }
            catch {
                captured = null;
            }
            return enqueue(faultOperation(captured), () => handle(captured), () => blocked());
        },
        getView,
        getActivity: () => Object.freeze({ operation: activeOperation, stage, active, queued, completed }),
    });
}
