import { renderInlineFeedback } from '../feedback.js';
import { presentationCommand, presentationView } from '../../presentation/presentation-client.js';
import { setAttribute, setProperty, within } from '../../dom.js';
export function initializeBookmarkSync(dialog, connection, warning, changed) {
    const el = within(dialog), warningElement = within(warning);
    let busy = false, comparisonToken = null, trigger = null;
    const feedback = el('bookmark-sync-feedback');
    const labels = { NONE: 'Bookmarks are connected.', CONFLICT: 'Changes overlap. Compare both copies before continuing.', ROOT_MISSING: 'Bookmark connection needs to be reconnected.', PERMISSION: 'Firefox bookmark permission is off. Reconnect to resume.', STORAGE: 'Bookmark sync could not finish. Your saved access rules are unchanged.', UNSUPPORTED: 'Some bookmarks exceed supported limits. Review the folder before retrying.', DUPLICATE: 'Two folders identify the same site. Combine them in Firefox, then retry.' };
    function render() {
        const state = presentationView()?.sync;
        const message = state?.enabled ? labels[state.issue] : 'Connect your Firefox toolbar and Atlas pins.';
        renderInlineFeedback(el('bookmark-sync-status'), busy ? 'Working…' : message, !busy && state?.enabled && state.issue !== 'NONE' ? 'uncertain' : null);
        setProperty(warning, 'hidden', true);
        const connected = state?.enabled && state.scope === 'toolbar';
        setProperty(connection, 'disabled', busy);
        setProperty(connection, 'textContent', busy && !dialog.open ? 'Connecting bookmarks…'
            : connected && state.issue !== 'NONE' ? 'Bookmarks need attention' : connected ? 'Manage bookmark connection' : 'Connect Firefox bookmarks');
        setProperty(connection, 'title', connected ? 'Manage bookmark connection' : 'Sync toolbar bookmarks and Atlas pins. Unpinning deletes the synchronized toolbar bookmarks; folders are untouched.');
        setProperty(el('grant-bookmark-permission'), 'hidden', !!state?.enabled && state.scope === 'toolbar' && state.issue !== 'PERMISSION' && state.issue !== 'ROOT_MISSING');
        setProperty(el('sync-ongoing-warnings'), 'textContent', state?.warnings.join(' ') ?? '');
        setProperty(warningElement('bookmark-sync-warning-text'), 'textContent', state?.issue === 'NONE' && state.warnings.length ? 'Some Firefox entries are not included in Atlas shortcuts.' : message);
        setProperty(el('disconnect-bookmark-sync'), 'hidden', !state?.enabled);
        setProperty(el('compare-bookmark-sync'), 'hidden', state?.issue !== 'CONFLICT');
        setProperty(el('retry-bookmark-sync'), 'hidden', !state?.enabled || state.issue === 'NONE' || state.issue === 'CONFLICT' || state.issue === 'ROOT_MISSING');
        for (const button of dialog.querySelectorAll('button')) {
            setProperty(button, 'disabled', busy || !!button.dataset.syncSide && !comparisonToken);
        }
    }
    function showGroups(container, groups) {
        container.replaceChildren(...groups.map(g => {
            const li = document.createElement('li'), title = document.createElement('strong'), list = document.createElement('ul');
            title.textContent = `${g.label}${g.pinned ? '' : ' · unpinned'}`;
            for (const p of g.pages) {
                const item = document.createElement('li');
                item.textContent = `${p.label} — ${p.url}`;
                list.append(item);
            }
            li.append(title, list);
            return li;
        }));
    }
    async function action(button, work) {
        if (busy)
            return;
        busy = true;
        setAttribute(button, 'aria-busy', 'true');
        renderInlineFeedback(feedback, '');
        render();
        try {
            await work();
            changed();
        }
        catch {
            open();
            renderInlineFeedback(feedback, 'Could not complete bookmark sync. Your edits and access rules are preserved. Retry, or reconnect if the folder changed.', 'error');
        }
        finally {
            busy = false;
            setAttribute(button, 'aria-busy', null);
            render();
            if (document.activeElement === document.body) {
                (dialog.open ? el('bookmark-sync-heading') : trigger)?.focus();
            }
        }
    }
    function open() {
        // A failed operation inside the dialog must keep its original outside opener.
        if (!dialog.open) {
            dialog.hidden = false;
            dialog.showModal();
        }
        el('bookmark-sync-heading').focus();
        render();
    }
    function close() {
        if (busy)
            return;
        dialog.close();
        dialog.hidden = true;
        comparisonToken = null;
        el('sync-comparison').hidden = true;
        renderInlineFeedback(feedback, '');
        trigger?.focus();
    }
    function connect(button) {
        if (busy)
            return;
        const bookmarks = { permissions: ['bookmarks'] };
        // Firefox grants required permissions at installation. Optional permission
        // requests must start in this click gesture.
        const permission = browser.runtime.getManifest().permissions?.includes('bookmarks')
            ? browser.permissions.contains(bookmarks) : browser.permissions.request(bookmarks);
        void action(button, async () => {
            if (!await permission) {
                open();
                renderInlineFeedback(feedback, 'Bookmark permission was not granted. Your Atlas pins are unchanged.', 'error');
                return;
            }
            await presentationCommand({ kind: 'SYNC_TOOLBAR' });
            if (presentationView()?.sync.issue !== 'NONE')
                open();
        });
    }
    for (const source of [connection, warningElement('open-bookmark-sync')])
        source.addEventListener('click', () => {
            if (busy)
                return;
            trigger = source;
            const state = presentationView()?.sync;
            if (state?.enabled && state.scope === 'toolbar')
                open();
            else
                connect(source);
        });
    el('close-bookmark-sync').addEventListener('click', close);
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    const grant = el('grant-bookmark-permission');
    grant.addEventListener('click', () => connect(grant));
    function onAction(id, work) {
        const button = el(id);
        button.addEventListener('click', () => void action(button, work));
    }
    onAction('disconnect-bookmark-sync', async () => {
        await presentationCommand({ kind: 'SYNC_DISABLE' });
        renderInlineFeedback(feedback, 'Disconnected. Both copies remain saved.');
    });
    onAction('retry-bookmark-sync', async () => { await presentationCommand({ kind: 'SYNC_RETRY' }); });
    onAction('compare-bookmark-sync', async () => {
        const r = await presentationCommand({ kind: 'SYNC_COMPARE' });
        comparisonToken = r.comparison.token;
        showGroups(el('sync-local-groups'), r.comparison.local);
        showGroups(el('sync-remote-groups'), r.comparison.remote);
        el('sync-comparison').hidden = false;
        el('sync-comparison-heading').focus();
    });
    for (const b of dialog.querySelectorAll('[data-sync-side]'))
        b.addEventListener('click', () => void action(b, async () => {
            await presentationCommand({ kind: 'SYNC_RESOLVE', side: b.dataset.syncSide, token: comparisonToken });
            comparisonToken = null;
            el('sync-comparison').hidden = true;
        }));
    return { render };
}
