import { createDraftProblem } from './draft-problem.js';
import { nativeDialog } from '../../components/dialog.js';
import { isWhitelistRemoval } from '@atlas/core';
import { within, reconcileChildren, setAttribute, setProperty } from '../../dom.js';
import { assessDraft, destinationChangeSummary, reconcileDraft, unstageDestination, validateDraftCandidate } from '../../destinations/destination-draft.js';
import { renderDestinationChange } from '../../components/destination-change/destination-change.js';
import { pendingLegacy } from '../../destinations/destination-metadata.js';
import { receiptOutcome } from '../../destinations/destination-workspace.js';
import { uiText } from '../../ui-text.js';
import { vaultWait } from '../vault/vault-presentation.js';
export function createSiteReview(root, problemRoot, options, workflow, editor, view, page) {
    const element = within(root);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    const json = JSON.stringify;
    const { begin, stageRemoval, restore: restoreEditor, reveal: revealEditor } = editor;
    const { showView, notice } = page;
    const { baseline, activeReceipt } = workflow;
    let batchKey = '';
    let discardTarget = null, discarding = false;
    let reconciliation = null;
    const draftRows = new Map();
    const renderProblem = createDraftProblem(problemRoot, workflow, () => {
        reconciliation = null;
        restoreEditor();
    }, notice);
    function renderBatch(state, unfinished) {
        renderProblem();
        const { session, loadFailure, submitting, preferences, displayFailed, legacyFailed, displaying } = workflow;
        const draft = discarding ? discardTarget?.draft : session?.value.draft, receipt = session?.value.receipt;
        // Empty is a verified local presentation state, never a substitute for authority.
        const workspace = session?.loaded && !draft && (!receipt || ['DONE', 'KEPT'].includes(receipt.phase))
            && !session.unsaved && !session.failure && !session.conflict && !loadFailure ? 'empty' : 'work';
        if (element('destination-draft-panel').dataset.workspace !== workspace)
            setProperty(element('destination-draft-panel').dataset, 'workspace', workspace);
        // No draft means no candidate to assess. Do not reconstruct every committed
        // destination on every Home/Settings tick just to discard that baseline.
        const current = draft?.changes.length ? state ? baseline(state) : draft.baseline : undefined;
        const assessment = draft && current ? state ? validateDraftCandidate(draft, current, state) : assessDraft(draft, current) : null;
        let status = !session?.loaded ? session?.loadReason === 'INVALID' ? 'Atlas couldn’t read your saved edits. Your existing sites are safe.'
            : loadFailure ? 'Your saved edits are unavailable. Retry loading them.' : 'Loading your edits…'
            : session.conflict ? 'Another Atlas window saved a newer draft. Your local work is retained. Explicitly reload the shared draft before continuing.'
                : session.failure ? 'Unsaved local work. Keep this page open and retry saving; recovery is not guaranteed.'
                    : '';
        if (!state && draft)
            status += ' Your saved rules are unavailable. Keep this page open.';
        text('destination-draft-status', status);
        if (session?.loaded && view.reviewOpen && !draft?.changes.length)
            view.reviewOpen = false;
        const { reviewOpen } = view;
        setProperty(element('destination-draft-panel').dataset, 'review', String(reviewOpen));
        text('draft-review-count', `${draft?.changes.length ?? 0} ${draft?.changes.length === 1 ? 'change' : 'changes'} prepared`);
        setProperty(element('resume-reviewed-edit'), 'hidden', !unfinished || !reviewOpen);
        text('destination-draft-stale', assessment?.stale.length ? `Your saved sites changed. Review the newer values before applying your edits.` : '');
        setProperty(element('destination-draft-stale'), 'hidden', !assessment?.stale.length);
        const conflicts = assessment?.conflicts ?? [], key = json([draft?.changes, conflicts, reviewOpen, reconciliation]);
        if (key !== batchKey) {
            batchKey = key;
            const retained = new Set();
            const rows = (draft?.changes ?? []).map(change => {
                retained.add(change.id);
                let row = draftRows.get(change.id);
                if (!row) {
                    const node = document.createElement('li');
                    node.className = 'draft-item';
                    node.dataset.destinationId = change.id;
                    const content = document.createElement('div'), actions = document.createElement('div');
                    actions.className = 'actions';
                    const edit = document.createElement('button');
                    edit.type = 'button';
                    edit.className = 'size-small';
                    edit.dataset.draftAction = 'EDIT';
                    edit.addEventListener('click', () => begin(change.id));
                    const remove = document.createElement('button');
                    remove.type = 'button';
                    remove.textContent = 'Discard this edit';
                    remove.className = 'text-button destructive size-small';
                    remove.dataset.draftAction = 'REMOVE';
                    remove.addEventListener('click', () => void discardChanges(remove, change.id));
                    const removeRule = document.createElement('button');
                    removeRule.type = 'button';
                    removeRule.textContent = 'Remove site';
                    removeRule.className = 'text-button destructive size-small';
                    removeRule.dataset.draftAction = 'REMOVE_RULE';
                    removeRule.addEventListener('click', () => void stageRemoval(change.id));
                    actions.append(edit, remove, removeRule);
                    node.append(content, actions);
                    row = { node, content, edit, removeRule, key: '' };
                    draftRows.set(change.id, row);
                }
                const lines = destinationChangeSummary(change, draft.baseline.policy, assessment?.candidatePolicy ?? draft.baseline.policy);
                const shown = reviewOpen ? lines : lines.filter((line, index) => index < 3 || line.startsWith('Domain + all subdomains:') || line.startsWith('Still allowed by another saved scope:'));
                const errors = conflicts.filter(c => c.id === change.id), contentKey = json([shown, errors]);
                if (row.key !== contentKey) {
                    row.key = contentKey;
                    renderDestinationChange(row.content, change, draft.baseline.policy, assessment?.candidatePolicy ?? draft.baseline.policy);
                    row.content.append(...errors.map(c => { const p = document.createElement('p'); p.textContent = c.message; p.className = 'draft-conflict'; return p; }));
                }
                setProperty(row.edit, 'textContent', change.after ? 'Edit' : 'Restore / edit');
                setProperty(row.removeRule, 'hidden', change.after === null || change.before === null);
                return row.node;
            });
            for (const id of draftRows.keys())
                if (!retained.has(id))
                    draftRows.delete(id);
            reconcileChildren(element('destination-draft-items'), rows);
            element('destination-draft-conflicts').replaceChildren(...conflicts.map(c => { const p = document.createElement('p'); setProperty(p, 'textContent', c.message); return p; }));
            const preview = reconciliation;
            const reconciledPolicy = preview ? assessDraft(preview.draft, preview.draft.baseline).candidatePolicy ?? preview.draft.baseline.policy : null;
            element('draft-reconciliation-items').replaceChildren(...(preview?.draft.changes ?? []).map(change => {
                const li = document.createElement('li');
                setProperty(li, 'textContent', destinationChangeSummary(change, preview.draft.baseline.policy, reconciledPolicy).join('\n'));
                return li;
            }));
            text('draft-reconciliation-conflicts', preview?.conflicts.map(c => `${c.id}: ${c.message}`).join('\n') ?? '');
        }
        const locked = submitting || discarding || !state || !session?.loaded || !!session?.conflict || !!activeReceipt();
        for (const button of element('destination-draft-items').querySelectorAll('[data-draft-action]')) {
            setProperty(button, 'disabled', submitting || discarding || !!activeReceipt() || !!session?.conflict
                || button.dataset.draftAction !== 'REMOVE' && !state);
        }
        for (const id of ['continue-destination-editing', 'resume-reviewed-edit'])
            setProperty(element(id), 'disabled', discarding);
        setProperty(element('draft-reconciliation'), 'hidden', reconciliation === null);
        setProperty(element('reconcile-destination-draft'), 'disabled', locked || !assessment?.stale.length);
        setProperty(element('reconcile-destination-draft'), 'hidden', !assessment?.stale.length);
        setProperty(element('accept-draft-reconciliation'), 'disabled', locked || !reconciliation
            || assessDraft(reconciliation.draft, reconciliation.draft.baseline).conflicts.length > 0 || reconciliation.draft.editor !== null);
        setProperty(element('destination-draft-items'), 'hidden', !reviewOpen && !conflicts.length);
        const removal = !!state && !!assessment?.candidatePolicy && isWhitelistRemoval(state.policy, assessment.candidatePolicy);
        setProperty(element('submit-destination-draft'), 'disabled', locked || !!session?.unsaved || !!session?.failure || !reviewOpen || !assessment?.candidatePolicy
            || !!assessment.stale.length || !!draft?.editor || !draft?.changes.length || assessment.policyChanged && !removal && pendingLegacy(state) != null || preferences.pending !== null);
        setAttribute(element('submit-destination-draft'), 'aria-busy', String(submitting));
        text('submit-destination-draft', submitting ? 'Saving…' : removal ? 'Apply removal' : assessment?.policyChanged ? 'Submit recovered changes' : 'Save details');
        text('draft-submit-help', activeReceipt() ? 'Review the waiting change in Vault before editing.'
            : pendingLegacy(state) && !removal ? 'Finish or cancel the change already in Vault first.'
                : session?.unsaved || session?.failure ? 'Retry saving your edits before continuing.'
                    : !state ? 'Your saved rules are unavailable. Open Troubleshooting to recover them.'
                        : draft?.editor ? 'Finish or discard your unfinished edit first.' : !reviewOpen && draft?.changes.length ? 'Review your changes before applying them.'
                            : assessment?.stale.length ? 'Review the newer saved changes first.' : conflicts.length ? 'Resolve the conflicting changes above first.'
                                : removal ? 'You can apply this removal now.' + (pendingLegacy(state) ? ' The change waiting in Vault will need a new review.' : '')
                                    : assessment?.policyChanged ? `Wait ${vaultWait(state.configuration.vaultTiming.waitMs, 0).replace(' left', '')} in Vault, then confirm here.` : 'Names, categories and pins save without waiting.');
        setProperty(element('discard-destination-draft'), 'disabled', submitting || discarding || !draft || !!activeReceipt() || !!session?.conflict);
        setProperty(element('destination-receipt'), 'hidden', !receipt || ['DONE', 'KEPT'].includes(receipt.phase));
        setProperty(element('destination-draft-panel'), 'hidden', !reviewOpen && !assessment?.stale.length && !conflicts.length
            && !displayFailed && !legacyFailed && !reconciliation && !status.trim() && (!receipt || ['DONE', 'KEPT'].includes(receipt.phase)));
        const receiptPanel = element('destination-receipt');
        if (receipt && receiptPanel.dataset.phase !== receipt.phase) {
            setProperty(receiptPanel.dataset, 'phase', receipt.phase);
            setProperty(receiptPanel, 'open', !['DONE', 'KEPT'].includes(receipt.phase));
        }
        // Terminal receipts have no pending action; do not re-assess historical
        // policy on every page tick when its result cannot affect any control.
        const outcome = receipt && state && !['DONE', 'KEPT', 'RESOLVED'].includes(receipt.phase) ? receiptOutcome(receipt, state) : null;
        // A verified waiting proposal already has the Vault link above the directory.
        // Keep uncertain outcomes, unsaved work and display retries in view.
        setProperty(element('destination-draft-panel').dataset, 'pending', String(receipt?.phase === 'PROPOSED' && outcome === 'WAITING'
            && !draft && !session?.unsaved && !session?.failure && !session?.conflict && !loadFailure && !displayFailed && !legacyFailed));
        text('destination-receipt-status', !receipt ? '' : receipt.phase === 'DONE' ? 'Changes applied.'
            : receipt.phase === 'KEPT' ? 'Your saved site details were kept.'
                : receipt.phase === 'RESOLVED' ? 'The waiting change ended. Restore your edits to review them again.'
                    : outcome === 'COMMITTED' ? receipt.kind !== 'DISPLAY' ? 'Access changes are active. Site details still need saving.' : 'Site details are waiting to be saved.'
                        : outcome === 'WAITING' ? 'Waiting for confirmation in Vault.' : 'Check the saved change before trying again.');
        setProperty(element('check-draft-submission'), 'hidden', !receipt || ['DONE', 'KEPT', 'RESOLVED'].includes(receipt.phase));
        setProperty(element('retry-site-save'), 'hidden', !legacyFailed && !(receipt?.phase === 'APPLYING' || displayFailed));
        const uncorrelated = receipt?.phase === 'PREPARED' && outcome === 'UNKNOWN' && state && !pendingLegacy(state)
            && state.vaultState.nextProposalId > receipt.expectedProposalId;
        setProperty(element('restore-submitted-draft'), 'hidden', receipt?.phase !== 'RESOLVED');
        setProperty(element('keep-current-display'), 'hidden', receipt?.phase !== 'APPLYING' && !uncorrelated);
        text('keep-current-display', uncorrelated ? 'Discard these local edits' : 'Keep saved site details');
        setProperty(element('keep-current-display'), 'disabled', submitting || !!session?.unsaved || !!session?.failure || !!session?.conflict);
        setProperty(element('retry-site-save'), 'disabled', submitting || displaying || !state || !!session?.failure || !!session?.conflict);
        setProperty(element('check-draft-submission'), 'disabled', submitting || !state || !!session?.conflict);
        const receiptList = element('destination-receipt-items'), receiptKey = json(receipt);
        if (receiptList.dataset.receipt !== receiptKey) {
            setProperty(receiptList.dataset, 'receipt', receiptKey);
            receiptList.replaceChildren(...(receipt?.draft.changes ?? []).map(change => {
                const li = document.createElement('li');
                setProperty(li, 'textContent', destinationChangeSummary(change, receipt.draft.baseline.policy, receipt.candidatePolicy).join('\n'));
                return li;
            }));
        }
    }
    element('continue-destination-editing').addEventListener('click', () => {
        showView('browse');
        queueMicrotask(() => page.focusPending());
    });
    element('resume-reviewed-edit').addEventListener('click', revealEditor);
    element('submit-destination-draft').addEventListener('click', () => void workflow.submit());
    const keep = element('keep-destination-draft');
    const discard = element('confirm-discard-draft');
    const dialog = element('discard-draft-dialog');
    const confirmation = nativeDialog(dialog, () => discarding, () => {
        discardTarget = null;
        confirmation.close();
        confirmation.restoreFocus();
    });
    keep.addEventListener('click', confirmation.requestClose);
    element('discard-destination-draft').addEventListener('click', () => {
        if (!workflow.session?.value.draft || workflow.activeReceipt() || workflow.submitting || discarding || dialog.open)
            return;
        discardTarget = workflow.session.value;
        confirmation.show(element('discard-destination-draft'));
        keep.focus();
    });
    discard.addEventListener('click', () => void discardChanges(discard));
    async function discardChanges(button, id) {
        const session = workflow.session, all = id === undefined;
        const before = all ? discardTarget : session?.value;
        if (discarding || all !== !!dialog.open || !before?.draft || !session)
            return;
        if (session.value !== before || session.conflict || workflow.activeReceipt() || workflow.submitting) {
            if (all)
                confirmation.requestClose();
            notice('The draft changed. Review it again before discarding.', 'uncertain');
            return;
        }
        // setDraft publishes immediately. Keep the reviewed rows until storage answers.
        const next = all ? null : unstageDestination(before.draft, id);
        if (next?.changes.length === before.draft.changes.length)
            return;
        discardTarget = before;
        discarding = keep.disabled = button.disabled = true;
        setAttribute(button, 'aria-busy', 'true');
        const saving = session.setDraft(next), published = session.value;
        const saved = await saving;
        discarding = keep.disabled = button.disabled = false;
        setAttribute(button, 'aria-busy', null);
        discardTarget = null;
        if (all)
            confirmation.close();
        if (session.value !== published) {
            options.changed();
            return;
        }
        if (!saved) {
            session.value = before;
            restoreEditor();
            options.changed();
            notice(uiText.draftDiscardUncertain, 'uncertain');
            queueMicrotask(() => within(problemRoot)(session.conflict ? 'reload-shared-draft' : 'retry-destination-draft').focus());
            return;
        }
        reconciliation = null;
        if (next?.changes.length) {
            options.changed();
            queueMicrotask(() => element('draft-review-title').focus());
            return;
        }
        restoreEditor();
        showView('browse');
        notice(all ? uiText.draftDiscarded : '');
        queueMicrotask(page.focusBrowse);
    }
    element('reconcile-destination-draft').addEventListener('click', () => {
        void (async () => {
            const draft = workflow.session?.value.draft, state = await workflow.verifiedSnapshot();
            if (!state || !draft || workflow.session?.value.draft !== draft) {
                notice('Saved state or the draft changed while checking. Review the current draft before reconciling.', 'error');
                return;
            }
            reconciliation = reconcileDraft(draft, workflow.baseline(state));
            options.changed();
            notice('Reconciliation preview only. Review current committed values and proposed results, then explicitly accept; no authority changed.');
        })();
    });
    element('accept-draft-reconciliation').addEventListener('click', () => void (async () => {
        const reviewed = reconciliation, state = await workflow.verifiedSnapshot();
        if (!state || !workflow.session || !reviewed || reviewed !== reconciliation)
            return;
        const preview = reviewed.draft;
        if (assessDraft(preview, workflow.baseline(state)).stale.length || assessDraft(preview, workflow.baseline(state)).conflicts.length || preview.editor) {
            notice('Preview is stale or conflicting. Close the editor, resolve conflicts and review reconciliation again.', 'error');
            return;
        }
        if (await workflow.session.setDraft(preview)) {
            reconciliation = null;
            view.reviewOpen = true;
            notice('Reviewed reconciliation saved against current state. Submission still needs ordinary Vault waiting and confirmation.');
        }
    })());
    element('retry-site-save').addEventListener('click', () => void workflow.retryDisplay());
    element('check-draft-submission').addEventListener('click', () => void workflow.checkSubmission());
    element('restore-submitted-draft').addEventListener('click', () => {
        const receipt = workflow.session?.value.receipt;
        if (!workflow.session || receipt?.phase !== 'RESOLVED' || workflow.session.value.draft) {
            notice('Finish the current draft before restoring a resolved batch.');
            return;
        }
        void workflow.session.setDraft(receipt.draft);
        notice('Resolved batch restored as editable work. Review stale baselines; a revised proposal requires a full new wait.');
    });
    element('keep-current-display').addEventListener('click', () => void workflow.keepCurrentDisplay());
    return { render: renderBatch, clear: () => draftRows.clear() };
}
