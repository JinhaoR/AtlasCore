import { within, setProperty } from '../../dom.js';
import { categorySuggestions } from '../../destinations/categories.js';
import { hasCommittedCollection } from '../../app/data-view.js';
import { samePolicy } from '../../destinations/destination-draft.js';
import { destinationPreferencesKey, pendingLegacy } from '../../destinations/destination-metadata.js';
import { renderFeedback, renderInlineFeedback } from '../../components/feedback.js';
import { destinationId } from '../../presentation/home-model.js';
import { createPendingChanges } from './pending-changes.js';
import { createSiteActions } from './site-actions.js';
import { createSiteDetails } from './site-details.js';
import { createSiteDialog } from './site-dialog.js';
import { createSiteDirectory } from './site-directory.js';
import { createSiteEditor } from './site-editor.js';
import { createSiteReview } from './site-review.js';
import { createSiteWorkflow } from './site-workflow.js';
export function initializeSites(root, options) {
    const element = within(root);
    const dialog = element('sites-editor');
    let disposed = false;
    let lastController = null;
    const display = () => options.controller()?.snapshot ?? lastController?.snapshot;
    const view = {
        selection: typeof options.initialSelection === 'string' ? options.initialSelection : options.position?.selection ?? '',
        detailVisible: options.initialView === 'detail', reviewOpen: options.initialView === 'review',
        infoOnly: false, returnToReview: false,
    };
    function showView(next, remember = true) {
        view.reviewOpen = next === 'review';
        view.detailVisible = next === 'detail';
        if (remember)
            options.viewChanged?.(next, view.selection);
        options.changed();
    }
    function notice(message, tone = 'status') {
        if (disposed)
            return;
        renderFeedback(element('site-save-feedback'), { message, tone });
        if (tone !== 'success')
            workflow.submissions.clearAcknowledgement();
        const local = element('sites-feedback');
        renderInlineFeedback(local, tone === 'status' || tone === 'success' ? message : '');
        setProperty(local, 'hidden', !local.textContent);
        options.feedback(message, tone);
    }
    function entries() { return directory.entries(); }
    const workflow = createSiteWorkflow(options, {
        notice, restoreEditor: () => editor.restore(), savingForm: () => editor.saving(), reviewOpen: () => view.reviewOpen,
        loaded() { if (view.detailVisible && !workflow.session?.value.draft?.editor)
            view.infoOnly = true; },
        displayApplied() {
            if (!root.hidden && !view.detailVisible) {
                view.reviewOpen = false;
                options.changed();
                queueMicrotask(focusSelection);
            }
        },
    });
    const editor = createSiteEditor(dialog, options, workflow, { view, showView, notice, closeDetails, getViewSnapshot: display,
        entries, search: () => directory.search(), disposed: () => disposed,
        category: () => directory.category(), });
    const siteDialog = createSiteDialog(dialog, closeDetails, editor.keepEdit);
    const details = createSiteDetails(element('site-detail'));
    const actions = createSiteActions(element('directory-actions'), options, view, { render, inspect, entries, notice,
        begin: editor.begin, stageRemoval: editor.stageRemoval, available: () => !disposed && options.canEdit() && !!workflow.snapshot(),
    });
    const directory = createSiteDirectory(root, options, workflow, view, actions, { openSite, display, render });
    const pending = createPendingChanges(element('directory-status'), openReview, editor.reveal, options, workflow);
    const review = createSiteReview(element('destination-draft-panel'), element('draft-problem'), options, workflow, editor, view, {
        showView, notice, focusPending: pending.focusReview, focusBrowse: () => element('add-site').focus(),
    });
    element('add-site').addEventListener('click', () => editor.begin());
    function openSite(id) {
        if (disposed || !options.canEdit() || !workflow.snapshot())
            return;
        const site = entries().find(entry => destinationId(entry) === id);
        if (site)
            void options.propose({ kind: 'OPEN_DESTINATION', url: `https://${site.hostname}/` });
    }
    async function openReview() {
        if (workflow.session?.value.draft?.editor && !editor.meaningful() && !await editor.clearIdleEditor())
            return;
        showView('review');
        notice('');
        queueMicrotask(() => {
            if (!view.reviewOpen) {
                focusSelection();
                return;
            }
            element('draft-review-title').focus({ preventScroll: true });
            element('destination-draft-panel').scrollTop = 0;
            const main = root.closest('main');
            if (main)
                main.scrollTop = 0;
            window.scrollTo?.({ top: 0, behavior: 'instant' });
        });
    }
    function inspect(id) {
        const tone = element('site-save-feedback').dataset.tone;
        if (tone !== 'error' && tone !== 'uncertain')
            notice('');
        view.infoOnly = true;
        view.returnToReview = false;
        view.selection = id;
        details.invalidate();
        directory.remember();
        showView('detail');
        const expected = document.activeElement;
        queueMicrotask(() => {
            if (view.detailVisible && !view.reviewOpen && document.activeElement === expected && element('site-field-error').hidden)
                focusSelection();
        });
    }
    function focusSelection() {
        if (view.reviewOpen)
            element('draft-review-title').focus({ preventScroll: true });
        else if (view.detailVisible)
            (element('site-draft').hidden ? element('site-detail') : element('site-hostname')).focus({ preventScroll: true });
        else
            directory.focusSelection();
    }
    function syncDialog() {
        const editing = workflow.session?.value.draft?.editor || editor.saving();
        const open = view.detailVisible && !!(view.selection || editing) && !view.reviewOpen && !root.hidden && !element('sites-workspace').hidden;
        siteDialog.render(open, !view.infoOnly && !!editing);
    }
    function closeDetails() {
        showView(view.returnToReview ? 'review' : 'browse');
        view.returnToReview = false;
        syncDialog();
        siteDialog.restoreFocus(() => !root.hidden && !element('sites-workspace').hidden, focusSelection);
    }
    function render(ready) {
        if (disposed)
            return;
        const controller = options.controller();
        if (controller?.status === 'READY' && controller.snapshot)
            lastController = controller;
        void workflow.legacyDisplay();
        const draft = workflow.session?.value.draft, unfinished = editor.meaningful();
        if (!root.hidden) {
            const all = directory.render(ready, controller), selected = all.find(entry => destinationId(entry) === view.selection);
            const editing = (!!draft?.editor || editor.saving()) && !view.infoOnly;
            const locked = !ready || workflow.submitting || !workflow.session?.loaded || !!workflow.session?.conflict || !!workflow.editorLocked() || !!workflow.submissions.prepared();
            setProperty(element('add-site'), 'disabled', locked);
            details.render(selected, display()?.policy, editing);
            editor.render(editing, !!selected, locked, unfinished);
            actions.render(selected, ready, locked);
            editor.setCategories(categorySuggestions([...all.map(e => e.category), ...workflow.preferences.destinations.map(e => e.category)], draft?.changes.flatMap(c => c.after ? [c.after.metadata.category] : []) ?? []));
            if (controller?.status === 'READY' && controller.snapshot && workflow.submissions.acknowledgementEnded(controller.snapshot))
                notice('');
            const vault = controller?.snapshot?.vaultState;
            pending.vaultPending(!!pendingLegacy(controller?.snapshot) || !!vault?.changes.some(c => c.kind === 'SITE' && c.confirmBy > vault.lastObservedAt));
        }
        review.render(hasCommittedCollection(controller) ? controller.snapshot : null, unfinished);
        pending.render(draft?.changes.length ?? 0, unfinished, view.reviewOpen, view.detailVisible);
        setProperty(root.dataset, 'view', view.reviewOpen ? 'review' : view.detailVisible ? 'detail' : 'browse');
        syncDialog();
    }
    function frozenReceipt(id) {
        const proposal = pendingLegacy(options.controller()?.snapshot), workspace = workflow.session?.value;
        const receipt = workspace?.parkedLegacy ?? workspace?.receipt;
        if (id !== undefined && id !== proposal?.id)
            return workflow.submissions.receipt(id);
        return receipt?.kind === 'POLICY' && proposal && (receipt.proposalId ?? receipt.expectedProposalId) === proposal.id
            && samePolicy(receipt.candidatePolicy, proposal.candidatePolicy) ? receipt : null;
    }
    window.addEventListener('storage', event => {
        if (event.key === destinationPreferencesKey || event.key === null)
            workflow.preferenceChanged();
    });
    window.addEventListener('pagehide', () => {
        disposed = true;
        workflow.dispose();
        directory.clear();
        review.clear();
    });
    return {
        render, refresh: workflow.refresh, initialized: workflow.initialized, idle: workflow.idle,
        metadata: () => workflow.preferences.destinations, session: () => workflow.session, frozenReceipt,
        directory: directory.directory, chooseCategory: directory.chooseCategory,
        editPending: (id) => editor.begin(undefined, undefined, id),
        add: (query) => editor.begin(undefined, query),
        syncFeedback(global, visible) {
            const local = element('site-save-feedback');
            setProperty(local, 'hidden', !local.textContent || !visible || !dialog.open && !global.hidden && local.textContent === global.textContent);
        },
        restoreDirectory: directory.restoreDirectory, navigation: directory.navigation, focusSelection,
        leave() { actions.close(); directory.leave(); siteDialog.close(); },
        view: () => view.reviewOpen ? 'review' : view.detailVisible ? 'detail' : 'browse',
        restoreView(value, id) {
            if (typeof id === 'string') {
                view.selection = id;
                details.invalidate();
            }
            showView(value === 'review' || value === 'detail' ? value : 'browse', false);
        },
    };
}
