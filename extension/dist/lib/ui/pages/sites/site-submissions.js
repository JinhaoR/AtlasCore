import { vaultChangeStatus } from '@atlas/core';
import { samePolicy } from '../../destinations/destination-draft.js';
import { changeHosts, siteOutcome, siteTerms } from '../../destinations/pending-sites.js';
export function waitText(ms) {
    for (const [amount, unit] of [[86400000, 'day'], [3600000, 'hour'], [60000, 'minute'], [1000, 'second'], [1, 'millisecond']]) {
        if (ms % amount === 0)
            return `${ms / amount} ${unit}${ms === amount ? '' : 's'}`;
    }
    return '';
}
function deadline(time) {
    return new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
/** Each attempt is durably recorded before sending. Only an acknowledged
 * proposal or verified recovery can release the editor for another site. */
export function siteSubmissions(options, owner) {
    const { notice } = owner;
    const items = () => owner.session()?.value.sites ?? [];
    const prepared = () => items().find(i => i.phase === 'PREPARED');
    const failed = () => items().find(i => i.phase === 'APPLYING');
    let settling = false;
    async function replace(session, item, next, close = false) {
        const sites = items().filter(i => i.submissionId !== item.submissionId &&
            !(close && item.replaceId && i.proposalId === item.replaceId));
        if (next)
            sites.push(next);
        const before = session.value;
        const writing = session.set({ ...before, version: 2, sites, draft: close ? null : before.draft });
        const attempted = session.value;
        if (await writing)
            return true;
        // A failed acknowledgement must never clear the form or advertise success.
        if (attempted === session.value) {
            session.value = before;
            if (settling && session.conflict && !before.draft) {
                // Another window won this claim. Adopt its saved receipt without
                // applying the same details here. Never replace a live editor.
                await session.load();
            }
        }
        return false;
    }
    let acknowledged = null;
    function success(item, proposal, duplicate = false) {
        acknowledged = proposal.id;
        const name = item.change.after?.metadata.label ?? item.change.before.metadata.label;
        notice(`${name} ${duplicate ? 'is already in' : item.replaceId ? 'updated in' : 'added to'} Vault. Confirm from ${deadline(proposal.readyAt)}.`, 'success');
    }
    async function submit(session, draft, candidate, state) {
        const change = draft.changes[0], hosts = changeHosts(change), replaceId = session.value.draft?.editor?.replaceId;
        const previous = draft.baseline.metadata.find(m => m.id === change.id) ?? null;
        const item = { submissionId: owner.newId(), proposalId: null, phase: 'PREPARED', change, previous,
            before: siteTerms(state.policy, hosts), after: siteTerms(candidate, hosts), ...(replaceId ? { replaceId } : {}) };
        const pending = state.vaultState.changes.filter(c => c.kind !== 'SETTINGS').filter(c => c.kind === 'SITE');
        const target = pending.find(c => c.id === replaceId);
        if (replaceId && (!target || vaultChangeStatus(target, state, state.vaultState.lastObservedAt) === 'EXPIRED')) {
            notice('That change has ended. Check Vault before trying again.', 'error');
            return false;
        }
        const identical = pending.find(c => !options.vaultConflicts?.().includes(c.id) && c.scopeHostnames.length === hosts.length && c.scopeHostnames.every(h => hosts.includes(h))
            && samePolicy(siteTerms(c.after, hosts), item.after) && samePolicy(siteTerms(c.before, hosts), item.before)
            && ['WAITING', 'READY'].includes(vaultChangeStatus(c, state, state.vaultState.lastObservedAt)));
        if (identical && (!replaceId || replaceId === identical.id)) {
            // Only a deliberate Edit from Vault may replace saved display details.
            const { replaceId: _prior, ...details } = item;
            const saved = replaceId && identical.submissionId
                ? await replace(session, item, { ...details, submissionId: identical.submissionId, proposalId: identical.id, phase: 'PROPOSED' }, true)
                : await replace(session, item, null, true);
            if (saved)
                success(item, identical, true);
            return saved;
        }
        if (items().length >= 512) {
            notice('Finish pending changes or retry saving site details before adding more sites.', 'error');
            return false;
        }
        if (!await replace(session, item, item)) {
            notice('Atlas couldn’t save your edits. Keep this window open and retry.', 'error');
            return false;
        }
        let response;
        try {
            response = await options.propose({ kind: 'PROPOSE_SITE', basePolicyRevision: state.policyRevision, candidatePolicy: candidate,
                scopeHostnames: hosts, submissionId: item.submissionId, ...(replaceId ? { replaceId } : {}) });
        }
        catch { /* The command may have committed. Verify before another attempt. */ }
        const result = response?.result, current = response?.view?.controller;
        if (result?.type === 'COMMITTED' && current?.status === 'READY' && current.snapshot) {
            const match = siteOutcome(item, current.snapshot);
            if (match.type === 'WAITING') {
                if (!await replace(session, item, { ...item, proposalId: match.id, phase: 'PROPOSED' }, true)) {
                    notice('The change is in Vault. Retry saving its name, category and pin in Sites.', 'uncertain');
                    return false;
                }
                success(item, match.proposal);
                return true;
            }
        }
        if (result?.type === 'REJECTED' || result?.type === 'BLOCKED' && result.status === 'READY'
            || response?.error === 'POLICY_DRAFT_STALE') {
            await replace(session, item, null);
            notice(result && 'reason' in result && result.reason === 'PROPOSAL_CONFLICT'
                ? 'Another pending change covers these addresses. Edit or cancel that change in Vault first.'
                : result && 'reason' in result && result.reason === 'VAULT_FULL'
                    ? 'Vault is full. Finish some changes before adding another.'
                    : 'This change could not be saved. Check your saved sites and try again.', 'error');
        }
        else
            notice('Atlas couldn’t verify the save. Close this edit and check its status in Sites before trying again.', 'uncertain');
        return false;
    }
    async function check() {
        const item = prepared(), session = owner.session();
        if (!session || !item || settling || session.conflict || session.unsaved || session.failure)
            return;
        settling = true;
        options.changed();
        try {
            const response = await options.propose({ kind: 'RECOVER' });
            const controller = response?.view?.controller;
            if (controller?.status !== 'READY' || !controller.snapshot) {
                notice('The save is still unverified. Recover saved rules in Settings and try again.', 'uncertain');
                return;
            }
            const result = siteOutcome(item, controller.snapshot);
            if (result.type === 'WAITING' || result.type === 'COMMITTED' || result.type === 'CONFLICT') {
                if (await replace(session, item, { ...item, proposalId: result.id, phase: 'PROPOSED' }, true)) {
                    if (result.type === 'WAITING')
                        success(item, result.proposal);
                    else
                        notice('Access was confirmed. Atlas will check the accompanying site details.');
                }
            }
            else if (await replace(session, item, null)) {
                notice('No matching change is pending. Your edits are available to resume.');
            }
        }
        catch {
            notice('Atlas couldn’t check the save. Try again.', 'uncertain');
        }
        finally {
            settling = false;
            options.changed();
        }
    }
    async function settle(state, retry, keep = false) {
        const session = owner.session();
        if (!session || settling || session.unsaved || session.failure || session.conflict || !items().length)
            return;
        settling = true;
        try {
            for (const item of retry ? [retry] : items()) {
                if (item.phase === 'PREPARED' || item.phase === 'APPLYING' && !retry)
                    continue;
                const latest = retry ? await owner.verify() : state;
                if (!latest || session.failure || session.conflict || session.unsaved)
                    return;
                const outcome = siteOutcome(item, latest);
                if (outcome.type === 'WAITING' || outcome.type === 'UNVERIFIED')
                    continue;
                if (outcome.type === 'RESOLVED' || keep) {
                    await replace(session, item, null);
                    continue;
                }
                // CAS-claim this item before any external write. A restart during that
                // write requires an explicit retry. Other committed rows still settle.
                const claim = { ...item, phase: 'APPLYING' };
                if (!await replace(session, item, claim))
                    return;
                const verified = retry ? latest : await owner.verify();
                if (!verified || siteOutcome(item, verified).type !== 'COMMITTED') {
                    notice('The saved rules changed. Check this site before retrying its details.', 'error');
                    continue;
                }
                if (await owner.saveDetails(claim) && await replace(session, claim, null) && retry)
                    notice('Site details saved.', 'success');
            }
        }
        finally {
            settling = false;
        }
    }
    return { submit, prepared, failed, check, settle,
        clearAcknowledgement() { acknowledged = null; },
        acknowledgementEnded(state) {
            return acknowledged !== null && !state.vaultState.changes.some(c => c.id === acknowledged && c.confirmBy > state.vaultState.lastObservedAt);
        },
        receipt(id) {
            const item = items().find(i => i.proposalId === id);
            return item ? { draft: { changes: [item.change] }, candidatePolicy: item.after } : null;
        },
        get busy() { return settling; }, };
}
