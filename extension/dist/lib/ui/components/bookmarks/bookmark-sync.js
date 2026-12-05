import { renderInlineFeedback } from '../feedback.js';
import { presentationCommand, presentationView } from '../../presentation/presentation-client.js';
import { setProperty, within } from '../../dom.js';
export function initializeBookmarkSync(dialog, connection, warning, changed) {
    const el = within(dialog), warningElement = within(warning);
    let busy = false, comparisonToken = null, trigger = null;
    const labels = { NONE: 'Bookmarks are connected.', CONFLICT: 'Changes overlap. Compare both copies before continuing.', ROOT_MISSING: 'Bookmark connection needs to be reconnected.', PERMISSION: 'Firefox bookmark permission is off. Reconnect to resume.', STORAGE: 'Bookmark sync could not finish. Your saved access rules are unchanged.', UNSUPPORTED: 'Some bookmarks exceed supported limits. Review the folder before retrying.', DUPLICATE: 'Two folders identify the same site. Combine them in Firefox, then retry.' };
    function render() {
        const state = presentationView()?.sync;
        const message = state?.enabled ? labels[state.issue] : 'Connect your Firefox toolbar and Atlas pins.';
        renderInlineFeedback(el('bookmark-sync-status'), message, state?.enabled && state.issue !== 'NONE' ? 'uncertain' : null);
        setProperty(warning, 'hidden', true);
        const connected = state?.enabled && state.scope === 'toolbar';
        setProperty(connection, 'textContent', connected && state.issue !== 'NONE' ? 'Bookmarks need attention' : connected ? 'Manage bookmark connection' : 'Connect Firefox bookmarks');
        setProperty(connection, 'title', connected ? 'Manage bookmark connection' : 'Sync toolbar bookmarks and Atlas pins. Unpinning deletes the synchronized toolbar bookmarks; folders are untouched.');
        setProperty(el('grant-bookmark-permission'), 'hidden', !!state?.enabled && state.scope === 'toolbar' && state.issue !== 'PERMISSION' && state.issue !== 'ROOT_MISSING');
        setProperty(el('sync-ongoing-warnings'), 'textContent', state?.warnings.join(' ') ?? '');
        setProperty(warningElement('bookmark-sync-warning-text'), 'textContent', state?.issue === 'NONE' && state.warnings.length ? 'Some Firefox entries are not included in Atlas shortcuts.' : message);
        setProperty(el('disconnect-bookmark-sync'), 'hidden', !state?.enabled);
        setProperty(el('compare-bookmark-sync'), 'hidden', state?.issue !== 'CONFLICT');
        setProperty(el('retry-bookmark-sync'), 'hidden', !state?.enabled || state.issue === 'NONE' || state.issue === 'CONFLICT' || state.issue === 'ROOT_MISSING');
        for (const b of dialog.querySelectorAll('button'))
            setProperty(b, 'disabled', busy);
        for (const b of dialog.querySelectorAll('[data-sync-side]'))
            setProperty(b, 'disabled', busy || !comparisonToken);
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
    async function action(work) { if (busy)
        return; busy = true; render(); renderInlineFeedback(el('bookmark-sync-feedback'), ''); try {
        await work();
        changed();
    }
    catch {
        open();
        renderInlineFeedback(el('bookmark-sync-feedback'), 'Could not complete bookmark sync. Your edits and access rules are preserved. Retry, or reconnect if the folder changed.', 'error');
    }
    finally {
        busy = false;
        render();
    } }
    function open() { trigger = document.activeElement; dialog.hidden = false; dialog.showModal(); el('bookmark-sync-heading').focus(); render(); }
    function close() { if (busy)
        return; dialog.close(); dialog.hidden = true; comparisonToken = null; el('sync-comparison').hidden = true; trigger?.focus({ preventScroll: true }); }
    function connect() {
        const bookmarks = { permissions: ['bookmarks'] };
        // Firefox grants required permissions at installation. Optional permission
        // requests must start in this click gesture.
        const permission = browser.runtime.getManifest().permissions?.includes('bookmarks')
            ? browser.permissions.contains(bookmarks) : browser.permissions.request(bookmarks);
        void action(async () => {
            if (!await permission) {
                open();
                renderInlineFeedback(el('bookmark-sync-feedback'), 'Bookmark permission was not granted. Your Atlas pins are unchanged.', 'error');
                return;
            }
            await presentationCommand({ kind: 'SYNC_TOOLBAR' });
            if (presentationView()?.sync.issue !== 'NONE')
                open();
        });
    }
    for (const trigger of [connection, warningElement('open-bookmark-sync')])
        trigger.addEventListener('click', () => {
            const state = presentationView()?.sync;
            if (state?.enabled && state.scope === 'toolbar')
                open();
            else
                connect();
        });
    el('close-bookmark-sync').addEventListener('click', close);
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    el('grant-bookmark-permission').addEventListener('click', connect);
    el('disconnect-bookmark-sync').addEventListener('click', () => void action(async () => { await presentationCommand({ kind: 'SYNC_DISABLE' }); renderInlineFeedback(el('bookmark-sync-feedback'), 'Disconnected. Both copies remain saved.'); }));
    el('retry-bookmark-sync').addEventListener('click', () => void action(async () => { await presentationCommand({ kind: 'SYNC_RETRY' }); }));
    el('compare-bookmark-sync').addEventListener('click', () => void action(async () => {
        const r = await presentationCommand({ kind: 'SYNC_COMPARE' });
        comparisonToken = r.comparison.token;
        showGroups(el('sync-local-groups'), r.comparison.local);
        showGroups(el('sync-remote-groups'), r.comparison.remote);
        el('sync-comparison').hidden = false;
    }));
    for (const b of dialog.querySelectorAll('[data-sync-side]'))
        b.addEventListener('click', () => void action(async () => {
            await presentationCommand({ kind: 'SYNC_RESOLVE', side: b.dataset.syncSide, token: comparisonToken });
            comparisonToken = null;
            el('sync-comparison').hidden = true;
        }));
    return { render };
}
