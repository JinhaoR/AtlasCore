import { renderDestinationChange } from '../../components/destination-change/destination-change.js';
import { within, setProperty } from '../../dom.js';
import { hasCommittedCollection } from '../../app/data-view.js';
import { countdown } from '../../app/presentation.js';
import { settingsCopy, timingFields, timingLabel } from '../settings/settings-model.js';
import { hasSettingsChange, matchingReview, vaultWait } from './vault-presentation.js';
export function initializeVault(root, current, send, changed, back) {
    const element = within(root);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    let vaultCompletion = '', reviewKey = '';
    element('return-to-sites').addEventListener('click', back);
    for (const [id, kind] of Object.entries({ 'confirm-policy': 'CONFIRM_POLICY', 'cancel-policy': 'CANCEL_POLICY' })) {
        element(id).addEventListener('click', () => {
            const proposalId = current()?.snapshot?.vaultState.pendingProposal?.id;
            const settingsChange = hasSettingsChange(current());
            if (proposalId !== undefined)
                void send({ kind, proposalId }).then(response => {
                    if (response?.result?.type !== 'COMMITTED')
                        return;
                    vaultCompletion = kind === 'CANCEL_POLICY' ? 'Change cancelled. Your saved rules are unchanged.'
                        : settingsChange ? 'Settings updated.' : 'Access rules updated.';
                    changed();
                });
        });
    }
    function renderReview(review, hasProposal) {
        const tone = review?.phase === 'WAITING' ? 'wait' : review?.phase === 'READY' ? 'ready' : review?.phase === 'EXPIRED' ? 'expired' : 'unavailable';
        if (element('vault-phase').dataset.tone !== tone)
            setProperty(element('vault-phase').dataset, 'tone', tone);
        text('vault-phase', review?.phase === 'WAITING' ? 'Waiting' : review?.phase === 'READY' ? 'Ready to confirm' : review?.phase === 'EXPIRED' ? 'Expired' : '');
        text('vault-summary', review ? review.phase === 'WAITING' ? 'You can leave and come back. Nothing changes until you confirm.'
            : review.phase === 'READY' ? 'Review your changes, then confirm to apply them.' : 'The confirmation window ended. Cancel this change to start again.'
            : hasProposal ? 'Checking your saved changes. Confirmation is unavailable.' : '');
        const key = JSON.stringify(review ? [review.proposalId, review.whitelist, review.blacklist, review.whitelistSubdomains, review.currentConfiguration, review.candidateConfiguration] : null);
        if (key === reviewKey)
            return;
        reviewKey = key;
        const changes = [];
        if (review)
            for (const [label, diff] of [['Allowed sites', review.whitelist], ['Blocked sites', review.blacklist]]) {
                if (diff.added.length > 0)
                    changes.push(`${label} · add: ${diff.added.join(', ')}`);
                if (diff.removed.length > 0)
                    changes.push(`${label} · remove: ${diff.removed.join(', ')}`);
            }
        if (review?.whitelistSubdomains) {
            if (review.whitelistSubdomains.added.length)
                changes.push(`Also allow all current/future subdomains at any depth · add bases: ${review.whitelistSubdomains.added.join(', ')}. Managed and manual blocking still apply to these additional descendants.`);
            if (review.whitelistSubdomains.removed.length)
                changes.push(`All-subdomain access · remove bases: ${review.whitelistSubdomains.removed.join(', ')}`);
        }
        element('vault-changes').replaceChildren(...changes.map((value) => { const li = document.createElement('li'); setProperty(li, 'textContent', value); return li; }));
        setProperty(element('vault-changes'), 'hidden', changes.length === 0);
        const rows = review?.currentConfiguration && review.candidateConfiguration ? timingFields.flatMap((field) => {
            const current = field.value(review.currentConfiguration);
            const proposed = field.value(review.candidateConfiguration);
            if (current === proposed)
                return [];
            const row = document.createElement('tr');
            for (const cell of [field.label, timingLabel(field, review.currentConfiguration), timingLabel(field, review.candidateConfiguration)]) {
                const td = document.createElement('td');
                setProperty(td, 'textContent', cell);
                row.append(td);
            }
            return [row];
        }) : [];
        element('vault-settings-rows').replaceChildren(...rows);
        setProperty(element('vault-settings-comparison'), 'hidden', rows.length === 0);
    }
    function renderReceipt(receipt) {
        const panel = element('vault-destination-review');
        setProperty(panel, 'hidden', !receipt);
        if (receipt)
            setProperty(element('vault-changes'), 'hidden', true);
        const key = receipt ? JSON.stringify(receipt) : '';
        if (panel.dataset.review === key)
            return;
        setProperty(panel.dataset, 'review', key);
        element('vault-destination-items').replaceChildren(...(receipt?.draft.changes ?? []).map(change => {
            const row = document.createElement('li');
            renderDestinationChange(row, change, receipt.draft.baseline.policy, receipt.candidatePolicy);
            return row;
        }));
    }
    function render(policyReview, policyReviewError, ready, busy, now, vaultSection, visible) {
        const controller = current();
        const proposal = controller?.snapshot?.vaultState.pendingProposal;
        text('vault-section-title', visible ? 'Proposal review' : 'Vault');
        setProperty(root, 'hidden', !visible);
        setProperty(element('vault-empty'), 'hidden', proposal != null);
        if (proposal)
            vaultCompletion = '';
        text('vault-empty', hasCommittedCollection(controller) ? vaultCompletion || 'No changes are waiting. Submit a site change or new waiting times to review them here.'
            : 'Your saved changes are unavailable. Open Troubleshooting in Settings before continuing.');
        setProperty(element('vault-panel'), 'hidden', proposal == null);
        const vaultReturn = element('return-to-sites'), vaultActions = element(proposal ? 'vault-protection-actions' : 'vault-empty-actions');
        text('return-to-sites', vaultSection === 'settings' ? 'Back to Settings' : 'Back to All Sites');
        if (vaultReturn.parentElement !== vaultActions) {
            // Keep visual order and keyboard order identical as the action moves.
            if (proposal)
                vaultActions.insertBefore(vaultReturn, element('cancel-policy'));
            else
                vaultActions.append(vaultReturn);
        }
        setProperty(element('vault-empty-actions'), 'hidden', proposal != null);
        const review = matchingReview(controller, policyReview);
        const vaultStatus = ready && review?.phase === 'READY' && now < review.confirmBy ? 'Ready to confirm'
            : review?.phase === 'WAITING' ? 'Waiting in Vault' : 'View Vault change';
        renderReview(review, proposal != null);
        text('vault-review', review
            ? `Proposal ${review.proposalId} · policy revision ${review.basePolicyRevision}\nAllowed sites additions: ${review.whitelist.added.join(', ') || '(none)'}\nAllowed sites removals: ${review.whitelist.removed.join(', ') || '(none)'}\nBlocked sites additions: ${review.blacklist.added.join(', ') || '(none)'}\nBlocked sites removals: ${review.blacklist.removed.join(', ') || '(none)'}${review.whitelistSubdomains ? `\nAll-subdomain bases added: ${review.whitelistSubdomains.added.join(', ') || '(none)'}\nAll-subdomain bases removed: ${review.whitelistSubdomains.removed.join(', ') || '(none)'}` : ''}\nClassification changes:\n${review.classifications.map((change) => `${change.hostname}: ${change.before} → ${change.after}`).join('\n') || '(none)'}${review.candidateConfiguration ? `\nCurrent settings: ${settingsCopy(review.currentConfiguration)}\nCandidate settings: ${settingsCopy(review.candidateConfiguration)}` : ''}`
            : policyReviewError ? `Core review unavailable: ${policyReviewError}. Cancel or recover before proceeding.` : 'Loading the frozen Core review…');
        text('vault-deadline', review?.phase === 'WAITING' ? vaultWait(review.readyAt, now)
            : review?.phase === 'READY' ? `Confirm within ${countdown(review.confirmBy, now)}`
                : review?.phase === 'EXPIRED' ? 'This proposal expired. Cancel it before starting a new proposal.' : '');
        const deadlineFormat = { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
        text('vault-ready-at', review?.phase === 'WAITING' ? `Ready ${new Date(review.readyAt).toLocaleString([], deadlineFormat)}`
            : review?.phase === 'READY' ? `Confirm by ${new Date(review.confirmBy).toLocaleString([], deadlineFormat)}` : review?.phase === 'EXPIRED' ? 'Confirmation expired' : proposal ? 'Review unavailable' : '');
        setProperty(element('vault-ready-at'), 'title', review
            ? `Ready at ${new Date(review.readyAt).toLocaleString()}. Confirm by ${new Date(review.confirmBy).toLocaleString()}.` : '');
        setProperty(element('confirm-policy'), 'hidden', false);
        text('confirm-policy', review?.phase === 'WAITING' ? 'Waiting…' : 'Confirm changes');
        setProperty(element('confirm-policy'), 'disabled', busy || !ready || review?.phase !== 'READY' || now >= review.confirmBy);
        setProperty(element('cancel-policy'), 'disabled', busy || !ready);
        text('vault-impact', !review ? 'Checking your saved changes before confirmation.'
            : review.invalidatesAccess ? 'Applying these rules ends current temporary access requests, grants and Journeys.'
                : 'Existing waits and access keep their original timing. The new settings apply to future activity.');
        return vaultStatus;
    }
    return { render, renderReceipt };
}
