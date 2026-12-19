import { editorHostname, siteSearchPrefill } from '../../destinations/search-prefill.js';
import { newDestinationDraft, stageDestination } from '../../destinations/destination-draft.js';
import { categorySuggestions, canonicalCategory } from '../../destinations/categories.js';
import { renderFeedback } from '../../components/feedback.js';
import { editorFields } from './site-editor-fields.js';
import { matchesSite } from './directory-model.js';
import { commonWwwCounterpart, explicitDestinationHosts } from '../../destinations/destination-policy.js';
import { canUseSubdomainScope } from '../../destinations/subdomain-scope.js';
import { within, setAttribute, setProperty } from '../../dom.js';
function siteFieldsForReview(editor) {
    const hosts = explicitDestinationHosts(editor.hostname.trim(), commonWwwCounterpart(editor.hostname) !== null && editor.www, editor.extra);
    const name = editor.name.trim() || (editor.id === null ? hosts?.[0]?.slice(0, 100) ?? '' : '');
    if ((editor.id !== null && !name) || name.length > 100)
        return { error: { field: 'site-name', message: 'Enter a site name of 1–100 characters.' } };
    const invalidScope = editor.includeSubdomains && editor.access === 'WHITELIST' && !canUseSubdomainScope(editor.hostname);
    if (invalidScope || !explicitDestinationHosts(editor.hostname.trim(), false, '')) {
        const message = invalidScope
            ? 'For all-subdomain access, enter a registered hostname or one of its subdomains. Public and private suffixes cannot be allowed as a whole.'
            : 'Enter a website such as example.com or paste an HTTP(S) link without sign-in details.';
        return { error: { field: 'site-hostname', message } };
    }
    if (!hosts)
        return { error: { field: 'site-extra', message: 'Enter valid additional exact hostnames, separated by commas. URLs and wildcards are unsupported.' } };
    if (!editor.category.trim() || editor.category.trim().length > 64)
        return { error: { field: 'site-category', message: 'Enter a category of 1–64 characters.' } };
    return { hosts, name };
}
/** Controls and events for one editor dialog. Draft storage is owned by the shared workspace. */
export function createSiteEditor(dialog, options, workflow, page) {
    const element = within(dialog), input = (id) => element(id);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    const { notice, closeDetails, showView, view } = page;
    let pending = null;
    const savingForm = () => !!pending || workflow.submitting;
    const editorControls = editorFields(element('site-draft'), { editor: () => workflow.session?.value.draft?.editor,
        originalHosts: id => workflow.session?.value.draft?.baseline.entries.find(e => e.metadata.id === id)?.metadata.hostnames,
        policy: () => workflow.session?.value.draft?.baseline.policy, live: () => !page.disposed(),
        wait: () => page.getViewSnapshot()?.configuration.vaultTiming.waitMs });
    const { read: currentEditor, restore: restoreEditor, scope } = editorControls;
    async function saveEditor(action, next, retained) {
        const session = workflow.session;
        if (!session || savingForm())
            return false;
        // setDraft publishes synchronously. Keep the form mounted and locked even
        // when the next workspace intentionally omits the editor.
        const operation = { action };
        pending = operation;
        const saving = session.setDraft(next);
        operation.value = session.value;
        const saved = await saving;
        if (pending === operation)
            pending = null;
        if (page.disposed() || session.value !== operation.value)
            return false;
        if (!saved) {
            // Retain the editable copy for explicit local retry. Do not replay a discard.
            session.value = { ...session.value, draft: retained };
            if (retained?.editor)
                editorControls.remember(retained.editor);
            notice('Your edits could not be saved. Keep this page open and retry.', session.conflict ? 'error' : 'uncertain');
            options.changed();
            queueMicrotask(() => { if (dialog.open && !savingForm())
                element('keep-site-edit').focus(); });
        }
        return saved;
    }
    async function keepEdit() {
        if (savingForm())
            return;
        if (view.infoOnly || !workflow.session?.value.draft?.editor) {
            closeDetails();
            return;
        }
        await workflow.session.idle();
        if (page.disposed() || !view.detailVisible)
            return;
        if (workflow.session.unsaved || workflow.session.failure || workflow.session.conflict) {
            closeDetails();
            notice('Your edits are in this window. Keep it open and resolve the saving problem.', 'uncertain');
            return;
        }
        if (!meaningfulEditor() && !await clearIdleEditor())
            return;
        closeDetails();
    }
    async function clearIdleEditor() {
        const draft = workflow.session?.value.draft;
        if (!workflow.session || !draft?.editor || meaningfulEditor())
            return false;
        if (!await saveEditor('keep-site-edit', draft.changes.length ? { ...draft, editor: null } : null, draft))
            return false;
        restoreEditor();
        return true;
    }
    function persistEditor(event) {
        if (!workflow.session?.value.draft || workflow.submitting || workflow.editorLocked() || workflow.submissions.prepared() || workflow.session.conflict)
            return;
        const website = input('site-hostname');
        if (event?.target === input('site-extra') && /[:/?#@\\]/.test(input('site-extra').value)) {
            // Additional addresses accept bare hosts only. Never persist pasted URLs or credentials.
            editorControls.error.show(input('site-extra'), 'Use individual website addresses without links or sign-in details.');
            return;
        }
        if (event?.target === website && (event.type !== 'change' || /^https?:\/\//i.test(website.value))) {
            const pastedLink = /^https?:\/\//i.test(website.value) && editorHostname(website.value);
            text('site-address-note', pastedLink ? `Applies to all pages and ports on ${pastedLink}.` : '');
            setProperty(element('site-address-note'), 'hidden', !pastedLink);
        }
        if (event?.target === website && /^https?:\/\//i.test(website.value)
            && (event.type === 'change' || event.inputType !== 'insertText')) {
            const hostname = editorHostname(website.value);
            if (hostname)
                setProperty(website, 'value', hostname);
        }
        scope();
        const editor = currentEditor();
        if (!editor || /[:/?#@\\]/.test(editor.extra))
            return;
        const feedback = element('site-field-error');
        if (!feedback.hidden) {
            const { error } = siteFieldsForReview(editor);
            if (error && input(error.field).getAttribute('aria-invalid') === 'true') {
                renderFeedback(feedback, { message: error.message, tone: 'error' });
            }
            else
                editorControls.error.clear();
        }
        editorControls.remember(editor);
        workflow.session.setEditor(editor);
    }
    function initialEditor(draft, id, pendingItem) {
        const item = pendingItem ?? (id ? draft.changes.find(c => c.id === id)?.after ?? draft.baseline.entries.find(e => e.metadata.id === id) : null);
        const counterpart = commonWwwCounterpart(item?.metadata.primaryHostname ?? '');
        return { id: item?.metadata.id ?? null, name: item?.metadata.label ?? '', hostname: item?.metadata.primaryHostname ?? '',
            category: item?.metadata.category ?? page.category() ?? 'Your destinations', access: item?.classification ?? 'WHITELIST',
            www: item?.metadata.hostnames.includes(counterpart ?? '') ?? false,
            extra: item?.metadata.hostnames.filter(h => h !== item.metadata.primaryHostname && h !== counterpart).join(', ') ?? '', pinned: item?.pinned ?? false,
            ...(item?.includeSubdomains ? { includeSubdomains: true } : {}) };
    }
    function meaningfulEditor() {
        const draft = workflow.session?.value.draft, editor = draft?.editor;
        if (!draft || !editor)
            return false;
        if (editor.replaceId)
            return true;
        const initial = initialEditor(draft, editor.id ?? undefined);
        const category = editor.category.trim() || (!editor.id ? initial.category : '');
        return editor.name.trim() !== initial.name || editor.hostname.trim() !== initial.hostname
            || category !== initial.category || editor.extra.trim() !== initial.extra || editor.access !== initial.access
            || editor.www !== initial.www || editor.pinned !== initial.pinned || !!editor.includeSubdomains !== !!initial.includeSubdomains;
    }
    function begin(id, prefill, replaceId) {
        const state = options.controller()?.snapshot, session = workflow.session;
        if (!state || !options.canEdit() || !session?.loaded || workflow.submitting || workflow.editorLocked()
            || workflow.submissions.prepared() || session.conflict)
            return;
        if (session.value.draft?.editor && (meaningfulEditor() || session.failure)) {
            revealEditor();
            notice('Finish or discard your unfinished edit before starting another.');
            return;
        }
        const legacy = session.value.draft?.changes.length ? session.value.draft : null;
        if (legacy && (!id || !legacy.changes.some(c => c.id === id))) {
            notice('Finish or discard the edits recovered from the previous version first.');
            showView('review');
            return;
        }
        const draft = legacy ?? newDestinationDraft(workflow.newId(), workflow.baseline(state));
        let pendingItem;
        if (replaceId) {
            const current = state.vaultState.changes.find(c => c.id === replaceId);
            if (current?.kind !== 'SITE') {
                notice('This change is no longer pending. Check Vault.', 'error');
                return;
            }
            const saved = workflow.submissions.receipt(replaceId)?.draft.changes[0];
            const existing = draft.baseline.entries.find(e => saved ? e.metadata.id === saved.id :
                e.metadata.hostnames.some(h => current.scopeHostnames.includes(h)));
            id = existing?.metadata.id;
            pendingItem = saved?.after ?? existing;
            if (!saved) {
                const hosts = [...new Set([...current.after.whitelist, ...current.after.blacklist, ...current.after.whitelistSubdomains ?? []])];
                const host = hosts[0];
                if (host)
                    pendingItem = {
                        metadata: { id: id ?? `host:${host}`, label: existing?.metadata.label ?? host, category: existing?.metadata.category ?? 'Your destinations',
                            primaryHostname: host, hostnames: hosts },
                        classification: current.after.blacklist.includes(host) ? 'BLACKLIST' : 'WHITELIST',
                        includeSubdomains: current.after.whitelistSubdomains?.includes(host) ?? false, pinned: existing?.pinned ?? false,
                    };
            }
            if (!pendingItem) {
                notice('The site no longer exists. Cancel the change in Vault.', 'error');
                return;
            }
        }
        setProperty(element('site-address-note'), 'hidden', true);
        setProperty(element('site-addresses'), 'open', false);
        text('site-address-note', '');
        const initial = initialEditor(draft, id, pendingItem);
        const noMatches = !page.entries().some(entry => matchesSite(entry, page.search()));
        const editor = replaceId ? { ...initial, id: id ?? null, replaceId }
            : !id && (prefill !== undefined || noMatches) ? { ...initial, ...siteSearchPrefill(prefill ?? page.search()) } : initial;
        void session.setDraft({ ...draft, editor });
        restoreEditor();
        revealEditor();
        notice('');
    }
    function revealEditor() {
        if (!view.detailVisible)
            view.returnToReview = view.reviewOpen;
        view.infoOnly = false;
        setProperty(element('site-draft'), 'hidden', false);
        showView('detail');
        const expectedFocus = document.activeElement;
        queueMicrotask(() => {
            if (!view.detailVisible || view.reviewOpen || !workflow.session?.value.draft?.editor || document.activeElement !== expectedFocus || !element('site-field-error').hidden)
                return;
            const panel = element('site-draft'), top = panel.getBoundingClientRect?.().top ?? 0;
            if (top < 0 || top > window.innerHeight - 80)
                panel.scrollIntoView?.({ block: 'start' });
            input('site-hostname').focus({ preventScroll: true });
        });
    }
    async function stage() {
        const state = page.getViewSnapshot(), editor = currentEditor(), draft = workflow.session?.value.draft;
        if (!state || !editor || !draft || !workflow.session || savingForm() || !options.canEdit()
            || workflow.submitting || workflow.session.conflict || workflow.session.failure || workflow.editorLocked())
            return;
        const { hosts, name, error } = siteFieldsForReview(editor);
        if (error) {
            const field = input(error.field);
            const disclosure = field.closest('details');
            if (disclosure)
                disclosure.open = true;
            (field.closest('.columns') ?? field.closest('label'))?.after(element('site-field-error'));
            editorControls.error.show(field, error.message);
            return;
        }
        const suggestions = categorySuggestions(workflow.preferences.destinations.map(d => d.category), draft.changes.flatMap(c => c.after ? [c.after.metadata.category] : []));
        const id = editor.id ?? `host:${hosts[0]}`;
        if (!editor.id && draft.baseline.entries.some(entry => entry.metadata.id === id || entry.metadata.hostnames.includes(hosts[0]))) {
            editorControls.error.show(input('site-hostname'), 'This address is already saved. Use Edit site to change it.');
            return;
        }
        const after = { metadata: { id, label: name, category: canonicalCategory(editor.category, suggestions), primaryHostname: hosts[0], hostnames: hosts },
            classification: editor.access, pinned: input('site-pin').disabled ? false : editor.pinned,
            ...(editor.includeSubdomains && editor.access !== 'BLACKLIST' ? { includeSubdomains: true } : {}) };
        const staged = stageDestination(draft, id, after);
        if (draft.changes.length) {
            // Only a workspace recovered from an older version can hold staged rows.
            if (await saveEditor('propose-site', staged, draft)) {
                restoreEditor();
                closeDetails();
            }
            return;
        }
        if (!staged.changes.length && !editor.replaceId) {
            if (await saveEditor('propose-site', null, draft)) {
                restoreEditor();
                closeDetails();
            }
            return;
        }
        if (!staged.changes.length) {
            notice('To keep current access, cancel this change in Vault.');
            return;
        }
        // Preserve the exact submitted values even if a keyboard or autofill change
        // did not send an input event before submitting the form.
        if (JSON.stringify(draft.editor) !== JSON.stringify(editor))
            workflow.session.setEditor(editor);
        const saved = await workflow.submit(staged);
        if (saved && !page.disposed()) {
            restoreEditor();
            closeDetails();
        }
        else if (!workflow.session.value.draft?.editor)
            closeDetails();
    }
    async function stageRemoval(id) {
        const state = options.controller()?.snapshot;
        if (!state || !workflow.session?.loaded || workflow.submitting || workflow.editorLocked() || workflow.submissions.prepared() || workflow.session.conflict)
            return;
        if (workflow.session.value.draft?.editor) {
            if (meaningfulEditor()) {
                revealEditor();
                notice('Finish or discard this edit before removing a site.');
                return;
            }
            if (!await clearIdleEditor())
                return;
        }
        if (workflow.session.value.draft?.changes.length) {
            if (!view.reviewOpen) {
                showView('review');
                return;
            }
            await workflow.session.setDraft(stageDestination(workflow.session.value.draft, id, null));
            return;
        }
        const draft = newDestinationDraft(workflow.newId(), workflow.baseline(state));
        await workflow.submit(stageDestination(draft, id, null));
    }
    input('site-hostname').addEventListener('change', persistEditor);
    element('site-form').addEventListener('submit', event => { event.preventDefault(); void stage(); });
    element('cancel-site-draft').addEventListener('click', async () => {
        const draft = workflow.session?.value.draft;
        if (!draft?.editor || workflow.editorLocked() || workflow.submissions.prepared() || workflow.submitting || savingForm())
            return;
        if (!await saveEditor('cancel-site-draft', draft.changes.length ? { ...draft, editor: null } : null, draft))
            return;
        restoreEditor();
        closeDetails();
        notice('');
    });
    for (const id of ['site-name', 'site-hostname', 'site-category', 'site-block', 'site-allow', 'site-preserve', 'site-www', 'site-extra', 'site-pin', 'site-subdomains'])
        element(id).addEventListener('input', persistEditor);
    function setCategories(categories) {
        const list = element('site-categories'), key = JSON.stringify(categories);
        if (list.dataset.categories === key)
            return;
        setProperty(list.dataset, 'categories', key);
        list.replaceChildren(...categories.map(label => Object.assign(document.createElement('option'), { value: label })));
    }
    return { begin, keepEdit, reveal: revealEditor, stageRemoval, meaningful: meaningfulEditor, clearIdleEditor,
        saving: savingForm, restore: restoreEditor, setCategories,
        render(editing, selected, locked, unfinished) {
            setProperty(element('site-draft'), 'hidden', !editing);
            setProperty(element('sites-back'), 'hidden', !selected || editing);
            setProperty(element('site-selection-empty'), 'hidden', selected || editing);
            const session = workflow.session;
            const issue = workflow.submissions.prepared() && !workflow.submitting ? 'Close this edit and check its saved status in Sites.' : session?.conflict ? 'Another window has newer edits. Close this dialog to review the conflict.'
                : session?.failure === 'UNCERTAIN' ? 'Save not verified. Keep this page open. Close this dialog to check the saved edit.'
                    : session?.failure ? 'Edits could not be saved. Keep this page open. Close this dialog to retry saving.' : '';
            text('keep-edit-note', issue || (savingForm() ? 'Saving changes…' : unfinished ? 'Cancel keeps this edit for later.' : ''));
            setAttribute(element('keep-edit-note'), 'data-tone', issue ? 'uncertain' : 'status');
            for (const id of ['propose-site', 'keep-site-edit', 'cancel-site-draft'])
                setAttribute(element(id), 'aria-busy', savingForm() && (pending?.action ?? 'propose-site') === id ? 'true' : null);
            setProperty(element('propose-site'), 'disabled', locked || !!session?.failure || savingForm());
            setProperty(element('keep-site-edit'), 'disabled', savingForm());
            setProperty(element('cancel-site-draft'), 'disabled', savingForm() || workflow.submitting || !!workflow.editorLocked() || !!workflow.submissions.prepared());
            setProperty(element('cancel-site-draft'), 'hidden', !unfinished && !(savingForm() && pending?.action === 'cancel-site-draft'));
            editorControls.lock(savingForm() || workflow.submitting || !!workflow.editorLocked() || !!workflow.submissions.prepared() || !!workflow.session?.conflict);
        },
    };
}
