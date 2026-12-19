import { evaluate, isWhitelistRemoval } from '@atlas/core';
import { siteSubmissions, waitText } from './site-submissions.js';
import { unpinWarning } from '../../components/bookmarks/unpin-warning.js';
import { changeHosts, siteTerms } from '../../destinations/pending-sites.js';
import { assessDraft, draftBaseline, reconcileDraft, samePolicy, validateDraftCandidate } from '../../destinations/destination-draft.js';
import { openDraftRepository } from '../../destinations/draft-storage.js';
import { DestinationWorkspaceSession, receiptOutcome } from '../../destinations/destination-workspace.js';
import { pendingLegacy, destinationPreferencesKey, emptyDestinationPreferences, readDestinationPreferences, reconcileDestinationPreferences, replaceDestinationMetadata } from '../../destinations/destination-metadata.js';
import { savePresentation } from '../../presentation/presentation-storage.js';
import { pinnedDestinations } from '../../presentation/home-model.js';
const json = JSON.stringify;
/** Serializes direct submissions, historical batches and display completion.
 * The workspace session owns durable edits; the adapter owns all authority. */
export function createSiteWorkflow(options, view) {
    const { notice, restoreEditor } = view;
    const newId = options.newId ?? (() => crypto.randomUUID()), owner = newId();
    let preferences = emptyDestinationPreferences(), preferencesAvailable = true, session = null;
    preferences = readPreferences();
    let loadFailure = false, submitting = false, displayFailed = false, legacyFailed = false, disposed = false;
    let refreshing = null, displaying = null;
    let lastPresentationSave = 'SAVED';
    const drafts = options.drafts ?? openDraftRepository();
    const initialized = drafts.then(async (repository) => {
        if (disposed) {
            repository.close();
            return;
        }
        session = new DestinationWorkspaceSession(repository, options.changed);
        loadFailure = !await session.load();
        view.loaded();
        restoreEditor();
        options.changed();
    }).catch(() => { loadFailure = true; options.changed(); });
    function readPreferences() {
        try {
            const saved = readDestinationPreferences(JSON.parse(localStorage.getItem(destinationPreferencesKey) ?? 'null'));
            preferencesAvailable = true;
            return saved;
        }
        catch {
            preferencesAvailable = false;
            return preferences;
        }
    }
    const snapshot = () => options.controller()?.status === 'READY' ? options.controller()?.snapshot : null;
    const verifiedSnapshot = async () => {
        if (!options.verify)
            return snapshot();
        try {
            const latest = await options.verify();
            return latest?.status === 'READY' ? latest.snapshot : null;
        }
        catch {
            return null;
        }
    };
    const baseline = (state) => draftBaseline(state, preferences, options.pins());
    const activeReceipt = () => session?.value.receipt && !['DONE', 'KEPT', 'RESOLVED'].includes(session.value.receipt.phase) ? session.value.receipt : null;
    // Only a verified waiting batch may temporarily give way to a direct save.
    const editorLocked = () => {
        const receipt = activeReceipt(), state = snapshot();
        return !!receipt && !(receipt.kind === 'POLICY' && receipt.phase === 'PROPOSED' && state
            && receiptOutcome(receipt, state) === 'WAITING');
    };
    const submissions = siteSubmissions(options, {
        session: () => session, newId, notice, verify: verifiedSnapshot,
        saveDetails(item) { return writeDetails([item.change], item.previous ? [item.previous] : [], true); },
    });
    async function submit(direct) {
        if (submitting || !session?.loaded)
            return false;
        // Lock the reviewed batch before any asynchronous check, including the first read.
        const original = session.value.draft;
        let draft = direct ?? original;
        submitting = true;
        options.changed();
        try {
            await session.idle();
            const state = await verifiedSnapshot();
            if (disposed)
                return false;
            if (session.value.draft !== original) {
                notice('Your edits changed. Review them again before continuing.', 'error');
                return false;
            }
            preferences = readPreferences();
            if (!state) {
                notice('Atlas couldn’t check your saved sites. Recover your rules in Troubleshooting, then review your edits again.', 'error');
                return false;
            }
            if (!options.canEdit() || !preferencesAvailable || !direct && !view.reviewOpen() || !draft || draft.editor || !draft.changes.length || session.unsaved || session.failure || session.conflict || (direct ? editorLocked() : activeReceipt())) {
                notice('Finish saving your edits and resolve any conflicting changes before continuing.', 'error');
                return false;
            }
            const current = baseline(state);
            let assessment = direct ? assessDraft(draft, current) : validateDraftCandidate(draft, current, state);
            // A confirmation can arrive while a different site is being typed. Carry
            // the edit forward only when its saved details, pin and scope still match.
            if (direct && assessment.stale.length && draft.changes.length === 1) {
                const change = draft.changes[0], hosts = changeHosts(change), prior = draft.baseline;
                const related = (host) => hosts.some(h => h.endsWith('.' + host) || host.endsWith('.' + h));
                const affected = [...hosts, ...[prior.policy, current.policy].flatMap(policy => [...policy.whitelist, ...policy.blacklist, ...policy.whitelistSubdomains ?? []].filter(related))];
                if (samePolicy(siteTerms(prior.policy, affected), siteTerms(current.policy, affected))
                    && json(prior.metadata.find(m => m.id === change.id)) === json(current.metadata.find(m => m.id === change.id))) {
                    const reconciled = reconcileDraft(draft, current);
                    if (!reconciled.conflicts.length) {
                        draft = reconciled.draft;
                        assessment = assessDraft(draft, current);
                    }
                }
            }
            if (!assessment.candidatePolicy || assessment.stale.length || assessment.conflicts.length) {
                notice(assessment.conflicts[0]?.message ?? 'Your saved sites changed. Close this edit to check them before continuing.', 'error');
                return false;
            }
            const removal = isWhitelistRemoval(state.policy, assessment.candidatePolicy);
            if (direct) {
                const change = draft.changes[0], replacing = !!original?.editor?.replaceId;
                if (draft.changes.length !== 1 || !change || submissions.prepared() || submissions.busy)
                    return false;
                const warning = change.before?.pinned && !change.after?.pinned ? unpinWarning(change.id) : '';
                if (replacing && (!assessment.policyChanged || removal)) {
                    notice('Cancel this change in Vault before removing an active rule or keeping current access.', 'error');
                    return false;
                }
                if (removal) {
                    const removed = state.policy.whitelist.filter(h => !assessment.candidatePolicy.whitelist.includes(h));
                    const scopes = state.policy.whitelistSubdomains?.filter(h => !assessment.candidatePolicy.whitelistSubdomains?.includes(h)) ?? [];
                    const remaining = [...new Set([...removed, ...scopes])].filter(h => evaluate(h, assessment.candidatePolicy).outcome === 'ALLOW');
                    const terms = [...removed, ...scopes.map(h => h + ' and all subdomains')].join(', ');
                    const effect = remaining.length ? 'Still allowed by another saved rule: ' + remaining.join(', ') + '.' : 'Future visits require temporary access unless blocked or allowed by another rule.';
                    if (!window.confirm([`Remove from Allowed sites now? ${terms}.`, effect, 'This ends current temporary access, requests and Journeys.', warning].filter(Boolean).join('\n')))
                        return false;
                }
                else if (warning && !window.confirm(warning + ' Continue?'))
                    return false;
                if (assessment.policyChanged && !removal) {
                    if (!change.after && !window.confirm(`Remove ${change.before.metadata.hostnames.join(', ')} in Vault? Confirm after ${waitText(state.configuration.vaultTiming.waitMs)}. Built-in blocks still apply.`))
                        return false;
                    return await submissions.submit(session, draft, assessment.candidatePolicy, state);
                }
            }
            if (assessment.policyChanged && !removal && pendingLegacy(state) || preferences.pending) {
                notice('Finish the waiting change or retry saving its details first.');
                return false;
            }
            const receipt = { kind: removal ? 'REMOVAL' : assessment.policyChanged ? 'POLICY' : 'DISPLAY', draft: structuredClone(draft), candidatePolicy: assessment.candidatePolicy,
                expectedProposalId: state.vaultState.nextProposalId, proposalId: null, baseConfigurationRevision: state.configurationRevision, phase: 'PREPARED', owner: null };
            const prior = session.value, waiting = activeReceipt();
            // Independent protected changes returned above. Preserve the acknowledged
            // batch through direct display/removal saves, even across a crash.
            const next = waiting ? { ...prior, version: 2, sites: prior.sites ?? [], parkedLegacy: waiting, receipt }
                : { ...prior, receipt };
            if (!await session.set(next)) {
                session.value = prior;
                notice('Atlas couldn’t save your edits. Retry saving before continuing.', 'error');
                return false;
            }
            const latest = await verifiedSnapshot();
            preferences = readPreferences();
            if (!latest || !preferencesAvailable || assessDraft(draft, baseline(latest)).stale.length) {
                await session.set({ ...session.value, receipt: { ...receipt, phase: 'RESOLVED' } });
                notice(!latest || !preferencesAvailable ? 'Atlas couldn’t check your saved sites. Recover your rules in Troubleshooting, then review your edits again.'
                    : 'Your saved sites changed in another window. Review the newer values first.', 'error');
                return false;
            }
            if (!assessment.policyChanged) {
                if (!await session.set({ ...session.value, draft: null, receipt: { ...receipt, phase: 'PROPOSED' } }))
                    return false;
                await applyDisplay(false);
                return activeReceipt()?.draft.id !== receipt.draft.id;
            }
            let response;
            try {
                response = await options.propose({ kind: removal ? 'REMOVE_WHITELIST' : 'PROPOSE_POLICY', candidatePolicy: receipt.candidatePolicy, basePolicyRevision: draft.baseline.policyRevision });
            }
            catch { /* Preserve uncertain intent. */ }
            const proposal = pendingLegacy(response?.view?.controller?.snapshot);
            const committed = response?.view?.controller;
            if (removal && response?.result?.type === 'COMMITTED' && response.result.operation === 'REMOVE_WHITELIST'
                && committed?.status === 'READY' && committed.snapshot && receiptOutcome(receipt, committed.snapshot) === 'COMMITTED') {
                if (await session.set({ ...session.value, draft: null, receipt: { ...receipt, phase: 'PROPOSED' } }))
                    await applyDisplay(false);
                return activeReceipt()?.draft.id !== receipt.draft.id;
            }
            else if (!removal && response?.result?.type === 'COMMITTED' && proposal && samePolicy(proposal.candidatePolicy, receipt.candidatePolicy)) {
                await session.set({ ...session.value, draft: null, receipt: { ...receipt, phase: 'PROPOSED', proposalId: proposal.id } });
                restoreEditor();
                notice('Saved in Vault. Nothing changes until you confirm.', 'success');
                options.vault();
            }
            else if (response?.result?.type === 'REJECTED' || !removal && response?.result?.type === 'BLOCKED' && response.result.reason !== 'COMMIT_UNKNOWN'
                && response.result.status !== 'RECONCILING' || response?.error === 'POLICY_DRAFT_STALE') {
                await session.set({ ...session.value, receipt: { ...receipt, phase: 'RESOLVED' } });
                notice('The change couldn’t be applied. Your edits are saved for review.', 'error');
            }
            else
                notice('Atlas couldn’t tell whether the change was saved. Check its status before trying again.', 'uncertain');
            return false;
        }
        finally {
            submitting = false;
            options.changed();
        }
    }
    /** Settle Core first. Never repeat Propose or Confirm to repair presentation. */
    async function checkSubmission() {
        if (!session || submitting)
            return;
        submitting = true;
        options.changed();
        try {
            const response = await options.propose({ kind: 'RECOVER' });
            const state = response?.view?.controller?.status === 'READY' ? response.view.controller.snapshot : null, receipt = activeReceipt();
            if (!state || !receipt) {
                notice('Saved authority is still unavailable. Frozen submission intent is preserved.', 'uncertain');
                return;
            }
            const outcome = receiptOutcome(receipt, state);
            if (outcome === 'WAITING' || outcome === 'COMMITTED') {
                await session.set({ ...session.value, draft: session.value.draft?.id === receipt.draft.id ? null : session.value.draft,
                    receipt: { ...receipt, proposalId: receipt.kind === 'REMOVAL' ? null : receipt.proposalId ?? receipt.expectedProposalId, phase: 'PROPOSED', owner: null } }, true);
                notice(outcome === 'WAITING' ? 'Existing saved proposal found. Review it in Vault; no second proposal was created.' : 'Policy committed and is active. Retry only accompanying display details.', 'success');
            }
            else if (outcome === 'RESOLVED' || receipt.kind === 'REMOVAL' || receipt.proposalId !== null || state.vaultState.nextProposalId === receipt.expectedProposalId) {
                await session.set({ ...session.value, draft: session.value.draft ?? (session.value.parkedLegacy ? null : receipt.draft), receipt: { ...receipt, phase: 'RESOLVED', owner: null } }, true);
                notice('No matching active proposal or commit remains. Editable batch restored for explicit review; no permission or new wait was created.');
            }
            else
                notice('Submission cannot be correlated with current authority. Keep frozen intent and inspect Vault before proceeding.', 'uncertain');
        }
        finally {
            submitting = false;
            options.changed();
        }
    }
    async function keepCurrentDisplay() {
        const receipt = activeReceipt();
        if (!session || !receipt || submitting || session.unsaved || session.failure || session.conflict)
            return;
        const uncertainIntent = receipt.phase === 'PREPARED';
        const state = await verifiedSnapshot();
        const canDiscardIntent = uncertainIntent && state && receiptOutcome(receipt, state) === 'UNKNOWN'
            && !pendingLegacy(state) && state.vaultState.nextProposalId > receipt.expectedProposalId;
        if (receipt.phase !== 'APPLYING' && !canDiscardIntent)
            return;
        const prompt = uncertainIntent
            ? 'Discard this uncorrelated local batch and its remaining display terms? Its historical outcome cannot be established. Current saved policy and display details remain. No proposal will be sent, confirmed or cancelled.'
            : 'Keep saved site details and discard this batch’s remaining display edits? Current access rules will remain active.';
        if (!window.confirm(prompt))
            return;
        submitting = true;
        options.changed();
        try {
            if (uncertainIntent) {
                // Recovery settles any outstanding Core write before local intent can be
                // abandoned. No pending proposal may be hidden by this action.
                const response = await options.propose({ kind: 'RECOVER' });
                const verified = response?.view?.controller?.status === 'READY' ? response.view.controller.snapshot : null;
                if (!verified || pendingLegacy(verified) || receiptOutcome(receipt, verified) !== 'UNKNOWN'
                    || verified.vaultState.nextProposalId <= receipt.expectedProposalId) {
                    notice('Saved authority is unsettled or a proposal remains. Frozen local intent is preserved; check its outcome and review Vault.', 'uncertain');
                    return;
                }
            }
            const saved = await session.set({ ...session.value, receipt: { ...receipt, phase: 'KEPT', owner: null },
                draft: uncertainIntent && session.value.draft?.id === receipt.draft.id ? null : session.value.draft });
            if (!saved) {
                notice('Local discard could not be verified as saved. Retry local storage; saved authority is unchanged.', 'uncertain');
                return;
            }
            displayFailed = false;
            restoreEditor();
            notice(uncertainIntent ? 'Uncorrelated local batch discarded. Current saved policy and display details kept; no policy command was repeated.'
                : 'Remaining display edits discarded. Current saved policy and display details kept.', 'success');
        }
        finally {
            submitting = false;
            options.changed();
        }
    }
    function savePreferences(value) {
        const outcome = lastPresentationSave = savePresentation(() => localStorage, destinationPreferencesKey, json(value));
        if (outcome === 'SAVED') {
            preferences = value;
            return true;
        }
        notice(outcome === 'FAILED' ? 'The display save failed. Retry only display details; saved policy is preserved.' : 'The display save outcome could not be verified. Retry only display details; saved policy is preserved.', outcome === 'FAILED' ? 'error' : 'uncertain');
        return false;
    }
    function applyDisplay(explicit) {
        if (displaying)
            return displaying;
        displaying = applyVerifiedDisplay(explicit).finally(() => { displaying = null; options.changed(); });
        options.changed();
        return displaying;
    }
    async function applyVerifiedDisplay(explicit) {
        const state = explicit ? await verifiedSnapshot() : snapshot(), receipt = activeReceipt();
        if (!session || !state || !receipt || session.conflict || session.unsaved || session.failure || displayFailed && !explicit)
            return;
        if (receiptOutcome(receipt, state) !== 'COMMITTED' || receipt.phase === 'APPLYING' && !explicit)
            return;
        const claimed = { ...receipt, phase: 'APPLYING', owner };
        if (!await session.set({ ...session.value, receipt: claimed }))
            return;
        const latest = await verifiedSnapshot();
        if (!latest || receiptOutcome(receipt, latest) !== 'COMMITTED') {
            displayFailed = true;
            notice('Authority changed during display preparation. Frozen details are retained; verify saved state before retrying.', 'error');
            return;
        }
        displayFailed = true;
        if (!await writeDetails(receipt.draft.changes, receipt.draft.baseline.metadata, receipt.kind !== 'DISPLAY'))
            return;
        if (!await session.set({ ...session.value, receipt: { ...claimed, phase: 'DONE', owner: null }, draft: session.value.draft?.id === receipt.draft.id ? null : session.value.draft })) {
            notice('Display details and pins saved. Completion receipt could not be verified; retry only display cleanup.', 'uncertain');
            return;
        }
        displayFailed = false;
        restoreEditor();
        options.changed();
        notice(receipt.kind === 'REMOVAL' ? 'Allowed sites removals applied without a cooldown. Display details and pins are saved.' : receipt.kind === 'POLICY' ? 'Complete batch policy committed. Accompanying display details and pins are saved.' : 'Display details and pins saved. Exact access rules are unchanged.', 'success');
        if (receipt.kind !== 'POLICY' && !session.value.draft?.editor)
            view.displayApplied();
    }
    async function writeDetails(changes, metadata, protectedChange) {
        const current = readPreferences();
        if (!preferencesAvailable) {
            notice('The display save outcome could not be verified because storage is unavailable. Frozen terms are preserved for retry; saved policy is unaffected.', 'uncertain');
            return false;
        }
        let destinations = current.destinations;
        for (const change of changes) {
            const before = metadata.find(item => item.id === change.id) ?? null;
            const saved = destinations.find(item => item.id === change.id) ?? null, after = change.after?.metadata ?? null;
            if (json(saved) !== json(before) && json(saved) !== json(after)
                || after && destinations.some(item => item.id !== change.id && item.hostnames.some(host => after.hostnames.includes(host)))) {
                notice('Policy is preserved, but another page changed these display details. Retry cannot overwrite them. Review the conflicting site or keep current display details.', 'error');
                return false;
            }
            destinations = replaceDestinationMetadata(destinations, after, change.id);
        }
        if (!savePreferences({ ...current, destinations })) {
            notice(protectedChange ? 'Access changes are active. Retry saving the site details and pins.'
                : 'Display details could not be verified as saved. Frozen values are preserved for explicit retry; exact access rules are unchanged.', lastPresentationSave === 'FAILED' ? 'error' : 'uncertain');
            return false;
        }
        for (const change of changes) {
            const after = change.after, hosts = [...new Set([...(change.before?.metadata.hostnames ?? []), ...(after?.metadata.hostnames ?? [])])];
            const savedPin = pinnedDestinations([{ id: change.id, label: '', category: '', hostname: hosts[0], hostnames: hosts }], options.pins()).length > 0;
            if (savedPin !== (change.before?.pinned ?? false) && savedPin !== (after?.pinned ?? false)) {
                notice('A pin changed elsewhere. Review it before retrying display details.', 'error');
                return false;
            }
            if (savedPin === (after?.pinned ?? false))
                continue;
            const warning = savedPin ? unpinWarning(change.id) : '';
            if (warning && !window.confirm(warning + ' Continue?')) {
                notice('The site details were saved. The pin was kept. Choose Keep current details or retry later.', 'uncertain');
                return false;
            }
            let result;
            try {
                result = await options.pin(change.id, after?.pinned ?? false, hosts);
            }
            catch {
                result = 'UNCERTAIN';
            }
            if (result !== 'SAVED') {
                notice(protectedChange ? 'Access changes are active. Site details were saved. Retry saving pins.'
                    : 'Display details saved, but pins could not be verified. Retry the remaining display save; exact access rules are unchanged.', result === 'FAILED' ? 'error' : 'uncertain');
                return false;
            }
        }
        return true;
    }
    let legacyApplying = false;
    async function legacyDisplay() {
        const state = snapshot();
        if (!state || !preferences.pending || legacyFailed || activeReceipt() || legacyApplying)
            return;
        const pending = preferences.pending, result = reconcileDestinationPreferences(preferences, state);
        if (result.preferences === preferences)
            return;
        const hosts = pending.destination?.hostnames ?? preferences.destinations.find(d => d.id === pending.removedId)?.hostnames ?? [];
        legacyApplying = true;
        try {
            if (!savePreferences(result.pinChange ? { ...result.preferences, pending } : result.preferences)
                || result.pinChange && (await options.pin(result.pinChange.id, result.pinChange.pinned, hosts) !== 'SAVED' || !savePreferences(result.preferences))) {
                legacyFailed = true;
                notice('Saved legacy policy is preserved. Retry only accompanying display details.', 'error');
            }
            else {
                notice(result.pinChange ? 'Policy committed. Accompanying display details and pins saved.' : 'Resolved pending display terms cleared.', 'success');
                options.changed();
            }
        }
        finally {
            legacyApplying = false;
        }
    }
    function refresh() {
        if (refreshing)
            return refreshing;
        if (disposed || !session?.loaded || submitting)
            return Promise.resolve();
        refreshing = session.refresh().then(async () => {
            if (disposed || submitting)
                return;
            if (!view.savingForm())
                restoreEditor();
            const receipt = activeReceipt(), current = snapshot();
            if (receipt && current && !session.unsaved && !session.failure && !session.conflict) {
                const outcome = receiptOutcome(receipt, current);
                if (outcome === 'COMMITTED' && receipt.phase === 'PROPOSED')
                    await applyDisplay(false);
                else if (outcome === 'RESOLVED' && (receipt.phase === 'PROPOSED'
                    || receipt.phase === 'PREPARED' && receipt.kind === 'POLICY')) {
                    await session.set({ ...session.value, receipt: { ...receipt, phase: 'RESOLVED' } });
                }
            }
            if (!disposed && !submitting && current)
                await submissions.settle(current);
        }).finally(() => { refreshing = null; });
        return refreshing;
    }
    async function retryDraft() {
        if (!session) {
            try {
                const repository = await openDraftRepository();
                if (disposed) {
                    repository.close();
                    return;
                }
                session = new DestinationWorkspaceSession(repository, options.changed);
            }
            catch {
                notice('Draft storage still cannot be opened. No policy command was sent.', 'error');
                return;
            }
        }
        if (!session.loaded)
            loadFailure = !await session.load();
        else
            await session.retry();
        restoreEditor();
        options.changed();
        if (!loadFailure && !session.failure && !session.unsaved && !session.conflict)
            notice('Local draft saved.', 'success');
    }
    async function discardDamagedDraft() {
        if (!session || session.loadReason !== 'INVALID' || !window.confirm('Discard damaged local draft and display receipt data? These unsaved cosmetic terms will be lost. Active policy, pending Vault proposals and committed display details will remain.'))
            return;
        if (!await session.repository.discardInvalid?.()) {
            notice('Draft recovery did not discard data. Retry loading; a newer valid draft may have been saved elsewhere.', 'error');
            return;
        }
        loadFailure = !await session.load();
        restoreEditor();
        notice('Damaged local draft data discarded. Active policy and saved display details are unchanged.');
    }
    function preferenceChanged() {
        const before = json([preferences, preferencesAvailable]);
        preferences = readPreferences();
        if (before !== json([preferences, preferencesAvailable]))
            options.changed();
    }
    return {
        newId, submissions, initialized, snapshot, baseline, verifiedSnapshot, activeReceipt, editorLocked, submit, refresh, legacyDisplay,
        checkSubmission, keepCurrentDisplay, preferenceChanged, retryDraft, discardDamagedDraft,
        get session() { return session; },
        get preferences() { return preferences; },
        get submitting() { return submitting; },
        get displayFailed() { return displayFailed; },
        get legacyFailed() { return legacyFailed; },
        get displaying() { return displaying !== null; },
        get loadFailure() { return loadFailure; },
        async retryDisplay() {
            if (legacyFailed) {
                legacyFailed = false;
                await legacyDisplay();
            }
            else
                await applyDisplay(true);
            options.changed();
        },
        async idle() { await initialized; await refreshing; await displaying; await session?.idle(); },
        dispose() {
            disposed = true;
            // Preserve queued durable edits while the page releases its repository.
            void initialized.then(() => session?.idle()).finally(() => session?.repository.close());
        },
    };
}
